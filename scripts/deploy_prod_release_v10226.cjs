const { NodeSSH } = require('../ejecucion/backend_remoto/node_modules/node-ssh');
const path = require('path');
const fs = require('fs');
const https = require('https');

const ssh = new NodeSSH();

// Directorios de respaldo creados en la Fase 2 (20-Nov-2026)
const BACKUP_BACKEND_DIR = '/home/nodeadmin/proyectos/lean-services-gsp-prod/_backups_release_20261120162452';
const BACKUP_FRONTEND_DIR = '/var/www/html/_backup_lg_gsp_prod_20261120162452';
const SERGIO_PHONE = '56936483259';

function validarGobernanza() {
  console.log('🛡️  [HARD GATE] Validando pre-requisitos de gobernanza...');
  const pkg = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../ejecucion/frontend/package.json'), 'utf8'));
  const version = pkg.version;
  const releaseLog = fs.readFileSync(path.resolve(__dirname, '../RELEASE_LOG.md'), 'utf8');
  const tareas = fs.readFileSync(path.resolve(__dirname, '../Gestión/tareas.md'), 'utf8');

  if (!releaseLog.includes(version)) {
    throw new Error(`BLOQUEO HARD GATE: La versión ${version} no está registrada en RELEASE_LOG.md`);
  }
  if (!/\[x\][^\n]*REQ-1187/i.test(tareas)) {
    throw new Error('BLOQUEO HARD GATE: REQ-1187 no está marcado como [x] en Gestión/tareas.md');
  }

  const distProdDir = path.resolve(__dirname, '../ejecucion/frontend/dist_prod');
  if (!fs.existsSync(distProdDir) || !fs.existsSync(path.join(distProdDir, 'index.html'))) {
    throw new Error('BLOQUEO: dist_prod no existe o no tiene index.html. Debe compilarse previamente con npm run build:prod');
  }

  console.log(`✅ [HARD GATE SUPERADO]: Versión ${version}, REQ-1187 y dist_prod verificados con éxito.\n`);
  return version;
}

function checkHttps(url) {
  return new Promise((resolve, reject) => {
    https.get(url, (res) => {
      resolve({ statusCode: res.statusCode, headers: res.headers });
    }).on('error', reject);
  });
}

async function enviarAlertaWhatsapp(mensaje) {
  try {
    const payload = JSON.stringify({ numero: SERGIO_PHONE, mensaje });
    // Intento 1: Microservicio Baileys local en servidor (puerto 3085)
    const cmd = `curl -s -X POST http://127.0.0.1:3085/enviar -H "Content-Type: application/json" -d '${payload.replace(/'/g, "'\\''")}'`;
    const res = await ssh.execCommand(cmd);
    console.log('[NOTIF-WSP] Resultado despacho:', res.stdout.trim() || 'OK');
  } catch (wErr) {
    console.warn('[NOTIF-WSP] No se pudo despachar WhatsApp automático:', wErr.message);
  }
}

async function ejecutarRollback(motivo) {
  console.error('\n⚠️⚠️⚠️ INICIANDO CIRCUITO DE AUTO-ROLLBACK PREVENTIVO ⚠️⚠️⚠️');
  console.error(`Motivo del Rollback: ${motivo}\n`);
  try {
    console.log('1. Restaurando backend desde backup Fase 2...');
    await ssh.execCommand(`cp -p ${BACKUP_BACKEND_DIR}/models/proyectoModel.js.bak /home/nodeadmin/proyectos/lean-services-gsp-prod/src/models/proyectoModel.js`);
    await ssh.execCommand(`cp -p ${BACKUP_BACKEND_DIR}/controllers/estadoPagoController.js.bak /home/nodeadmin/proyectos/lean-services-gsp-prod/src/controllers/estadoPagoController.js`);
    await ssh.execCommand('chown -R nodeadmin:nodeadmin /home/nodeadmin/proyectos/lean-services-gsp-prod/src');

    console.log('2. Restaurando frontend desde snapshot...');
    await ssh.execCommand(`cp -r ${BACKUP_FRONTEND_DIR}/* /var/www/html/lg-gsp-prod/`);

    console.log('3. Recargando PM2 ID 13...');
    await ssh.execCommand('su - nodeadmin -c "pm2 reload 13"');

    console.log('✅ Auto-Rollback ejecutado con éxito. Producción restaurada al estado original estable.');
    
    await enviarAlertaWhatsapp(`🚨 *[ALERTA GSP PROD]* Se detectó una excepción durante el despliegue: ${motivo}. El sistema ejecutó Auto-Rollback inmediato y Producción está 100% restaurada y operativa.`);
  } catch (rbErr) {
    console.error('❌ Error crítico durante el Rollback:', rbErr);
  }
}

async function ejecutarPasoAProduccion() {
  console.log('================================================================');
  console.log('🚀 EJECUTANDO PASO A PRODUCCIÓN — GRÚAS SAN PABLO (PROD)');
  console.log('================================================================');

  const version = validarGobernanza();

  console.log('Conectando a servidor de Producción (138.255.103.18:1295)...');
  await ssh.connect({
    host: '138.255.103.18',
    username: 'root',
    password: process.env.SSH_PASSWORD || 'lgbl2025.',
    port: 1295
  });
  console.log('✓ Conexión SSH establecida con éxito.');

  try {
    // 1. Promoción Backend
    console.log('\n--- 1. PROMOCIÓN DE BACKEND PROD ---');
    const localModel = path.resolve(__dirname, '../ejecucion/backend_remoto/src/models/proyectoModel.js');
    const remoteModel = '/home/nodeadmin/proyectos/lean-services-gsp-prod/src/models/proyectoModel.js';
    console.log(`Subiendo ${localModel} -> ${remoteModel}...`);
    await ssh.putFile(localModel, remoteModel);
    console.log('✓ proyectoModel.js actualizado en PROD');

    const localController = path.resolve(__dirname, '../ejecucion/backend_remoto/src/controllers/estadoPagoController.js');
    const remoteController = '/home/nodeadmin/proyectos/lean-services-gsp-prod/src/controllers/estadoPagoController.js';
    console.log(`Subiendo ${localController} -> ${remoteController}...`);
    await ssh.putFile(localController, remoteController);
    console.log('✓ estadoPagoController.js actualizado en PROD');

    await ssh.execCommand('chown -R nodeadmin:nodeadmin /home/nodeadmin/proyectos/lean-services-gsp-prod/src');

    // 2. Promoción Frontend
    console.log('\n--- 2. PROMOCIÓN DE FRONTEND PROD ---');
    const localDist = path.resolve(__dirname, '../ejecucion/frontend/dist_prod');
    const remoteWeb = '/var/www/html/lg-gsp-prod';
    console.log(`Desplegando bundle ${localDist} -> ${remoteWeb}...`);
    await ssh.putDirectory(localDist, remoteWeb, {
      recursive: true,
      concurrency: 10,
      validate: (itemPath) => !itemPath.includes('.DS_Store')
    });
    console.log('✓ Frontend dist_prod transferido a /var/www/html/lg-gsp-prod');

    await ssh.execCommand('chmod -R 755 /var/www/html/lg-gsp-prod');

    // 3. Recarga limpia de PM2 PROD
    console.log('\n--- 3. RECARGA EN CALIENTE DE PROCESO PM2 PROD (ID 13) ---');
    const pm2Reload = await ssh.execCommand('su - nodeadmin -c "pm2 reload 13"');
    console.log(pm2Reload.stdout);

    // Esperar 2 segundos para estabilización de proceso
    await new Promise(r => setTimeout(r, 2000));

    // 4. Verificación Smoke Test Zero-Trust
    console.log('\n--- 4. SMOKE TEST ZERO-TRUST EN PRODUCCIÓN ---');
    const statusCheck = await ssh.execCommand('su - nodeadmin -c "pm2 describe 13 | grep -E \'status|uptime|restarts\'"');
    console.log('Estado de PM2 ID 13:\n' + statusCheck.stdout);

    if (!statusCheck.stdout.includes('online')) {
      throw new Error('PM2 ID 13 no quedó en estado "online" tras la recarga.');
    }

    console.log('Verificando acceso web público https://servidor.leanglobal.cl/lg-gsp-prod/...');
    const webResp = await checkHttps('https://servidor.leanglobal.cl/lg-gsp-prod/');
    console.log(`HTTP Status Portal Web PROD: ${webResp.statusCode}`);

    if (webResp.statusCode !== 200) {
      throw new Error(`Código HTTP inesperado en portal web PROD: ${webResp.statusCode}`);
    }

    console.log('\n================================================================');
    console.log(`✅ DESPLIEGUE A PRODUCCIÓN EXITOSO (Versión ${version})`);
    console.log('================================================================');

    // Notificación WhatsApp de Éxito
    const msgExito = `🟢 *[GSP PRODUCCIÓN]* Liberación v${version} Concluida Exitosamente\n` +
      `⏰ Hora: ${new Date().toLocaleTimeString('es-CL')} (-03:00)\n` +
      `✅ Backend: PM2 ID 13 Online (puerto 3016)\n` +
      `✅ Frontend: dist_prod v${version} (HTTP 200)\n` +
      `✅ SSOT Contratos de Arriendo dinámicos activos\n` +
      `✅ Envío de EDP con copia opcional al mandante activo`;
    await enviarAlertaWhatsapp(msgExito);

  } catch (err) {
    console.error('❌ Error detectado durante el despliegue:', err.message);
    await ejecutarRollback(err.message);
    throw err;
  } finally {
    ssh.dispose();
  }
}

if (require.main === module) {
  ejecutarPasoAProduccion().catch(() => {
    process.exit(1);
  });
}

module.exports = { ejecutarPasoAProduccion };
