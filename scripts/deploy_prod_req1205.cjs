const { NodeSSH } = require('../ejecucion/backend_remoto/node_modules/node-ssh');
const fs = require('fs');
const path = require('path');

const DIST_PROD = path.join(__dirname, '../ejecucion/frontend/dist_prod');
const ssh = new NodeSSH();

async function run(c, label) {
  const r = await ssh.execCommand(c);
  if (label) console.log(`[${label}] code=${r.code}\n${(r.stdout || '').trim()}${r.stderr ? '\n[stderr] ' + r.stderr.trim() : ''}`);
  return r;
}

(async () => {
  console.log('=== [REQ-1205 v2.0.9] DESPLIEGUE A PRODUCCIÓN ===');

  // 1. Verificación local dist_prod
  if (!fs.existsSync(DIST_PROD)) throw new Error('No existe la carpeta dist_prod. Ejecute build primero.');
  const idxHtml = fs.readFileSync(path.join(DIST_PROD, 'index.html'), 'utf8');
  if (idxHtml.includes('/lg-gsp-dev/')) throw new Error('BLOQUEADO: dist_prod apunta a /lg-gsp-dev/');
  if (!idxHtml.includes('/lg-gsp-prod/')) throw new Error('BLOQUEADO: dist_prod NO contiene /lg-gsp-prod/');
  const bundleMatch = idxHtml.match(/assets\/index-[^"]+\.js/);
  console.log('1. Verificación dist_prod OK. Bundle:', bundleMatch ? bundleMatch[0] : 'desconocido');

  // 2. Conexión SSH
  await ssh.connect({
    host: '138.255.103.18',
    username: 'root',
    password: process.env.SSH_PASSWORD || 'lgbl2025.',
    port: 1295
  });
  console.log('2. Conectado a servidor SSH.');

  const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 12);

  // 3. Respaldo previo de Frontend PROD y Backend PROD
  console.log('3. Creando respaldos preventivos en servidor...');
  await run(`tar -czf /home/nodeadmin/respaldo_frontend_prod_${stamp}.tgz -C /var/www/html lg-gsp-prod && ls -lh /home/nodeadmin/respaldo_frontend_prod_${stamp}.tgz`, 'Respaldo Frontend');
  await run(`tar -czf /home/nodeadmin/respaldo_backend_prod_${stamp}.tgz -C /home/nodeadmin/proyectos lean-services-gsp-prod && ls -lh /home/nodeadmin/respaldo_backend_prod_${stamp}.tgz`, 'Respaldo Backend');

  // 4. Despliegue de Frontend PROD
  console.log('4. Publicando Frontend PROD en /var/www/html/lg-gsp-prod/...');
  const stageDir = `/tmp/lg-gsp-prod-stage-${stamp}`;
  await run(`rm -rf ${stageDir} && mkdir -p ${stageDir}`, 'Crear staging frontend');
  const okFt = await ssh.putDirectory(DIST_PROD, stageDir, { recursive: true, concurrency: 5 });
  if (!okFt) throw new Error('Error subiendo dist_prod vía SFTP');

  await run(`rm -rf /var/www/html/lg-gsp-prod/* && cp -r ${stageDir}/* /var/www/html/lg-gsp-prod/ && chown -R nginx:nginx /var/www/html/lg-gsp-prod && chmod -R 755 /var/www/html/lg-gsp-prod && rm -rf ${stageDir}`, 'Publicar frontend PROD');
  await run(`grep -o 'assets/index-[^"]*\\.js' /var/www/html/lg-gsp-prod/index.html`, 'Bundle publicado en PROD');

  // 5. Despliegue de Backend PROD
  console.log('5. Actualizando archivos modificados de Backend PROD (/home/nodeadmin/proyectos/lean-services-gsp-prod/)...');
  const backendSrc = path.join(__dirname, '../ejecucion/backend_remoto');
  const filesToUpload = [
    'src/controllers/estadoPagoController.js',
    'src/controllers/asignacionRecursosController.js',
    'src/controllers/reportDiarioController.js'
  ];

  for (const relFile of filesToUpload) {
    const localPath = path.join(backendSrc, relFile);
    const remotePath = path.posix.join('/home/nodeadmin/proyectos/lean-services-gsp-prod', relFile);
    if (fs.existsSync(localPath)) {
      console.log(`Subiendo: ${relFile} -> ${remotePath}`);
      await ssh.putFile(localPath, remotePath);
    } else {
      console.warn(`Archivo local no encontrado: ${localPath}`);
    }
  }

  await run(`chown -R nodeadmin:nodeadmin /home/nodeadmin/proyectos/lean-services-gsp-prod/src`, 'Permisos backend PROD');

  // 6. Chequeo sintáctico en servidor con usuario nodeadmin
  console.log('6. Verificación sintáctica en servidor PROD...');
  const chkSyntax = await run(`su - nodeadmin -c "cd /home/nodeadmin/proyectos/lean-services-gsp-prod && node --check src/controllers/estadoPagoController.js && node --check src/controllers/asignacionRecursosController.js && node --check src/controllers/reportDiarioController.js"`, 'Sintaxis Node.js PROD');
  if (chkSyntax.code !== 0) {
    throw new Error('Fallo de sintaxis en backend PROD. Abortando reinicio.');
  }

  // 7. Reinicio de PM2 ID 13 (lean-services-gsp-prod)
  console.log('7. Reiniciando servicio PM2 ID 13...');
  await run(`su - nodeadmin -c "pm2 restart 13 && sleep 3 && pm2 status 13"`, 'Reinicio PM2 13');

  // Esperar 3 segundos para arranque
  await new Promise(r => setTimeout(r, 3000));

  // 8. Sincronizar Hard Gate en BD PROD (sch_leangsp_prod)
  console.log('8. Sincronizando Hard Gate en sch_leangsp_prod...');
  const sqlSync = `
    SET search_path TO sch_leangsp_prod;
    INSERT INTO sch_leangsp_prod.tcfg_backlog (codigo_req, nombre_requerimiento, descripcion, prioridad, fecha_implementacion, solicitado_por, estado, creado_por)
    VALUES (
      'REQ-1205',
      'Sábanas Integrales de Contabilidad y RRHH, Inclusión 100% Dotación Chóferes/Riggers y Viáticos',
      'Inclusión relacional de riggers asignados sin id_user_rigger en reportes, chóferes de tracto/cama baja y flota logística, fórmula canónica de viáticos (Término - Llegada - Colación) y nuevas columnas en exportación.',
      'Alta',
      CURRENT_DATE,
      'Jorge Ponce',
      'Producción',
      'Sergio Gajardo'
    )
    ON CONFLICT (codigo_req) DO UPDATE
    SET estado = 'Producción',
        fecha_implementacion = CURRENT_DATE,
        updated_at = NOW();

    INSERT INTO sch_leangsp_prod.tcfg_releases (version, fecha_release, titulo, tipo_release, descripcion_impacto, requerimientos_asociados, publicado_por)
    VALUES (
      'v2.0.9',
      CURRENT_DATE,
      'Estandarización Sábanas Contabilidad, Riggers, Chóferes y Viáticos',
      'Minor',
      'Completitud relacional de dotación operativa (riggers y chóferes) en sábanas contables y cálculo canónico de horas viático.',
      '["REQ-1205"]'::jsonb,
      'Sergio Gajardo'
    )
    ON CONFLICT (version) DO UPDATE
    SET fecha_release = CURRENT_DATE,
        descripcion_impacto = 'Completitud relacional de dotación operativa (riggers y chóferes) en sábanas contables y cálculo canónico de horas viático.';
  `;
  await run(`su - postgres -c "psql -d postgres -c \\"${sqlSync.replace(/\n/g, ' ')}\\""`, 'Sincronizar Hard Gate PROD');

  // 9. Verificaciones en vivo
  console.log('\n=== VERIFICACIÓN DETERMINISTA EN PROD ===');
  await run(`su - nodeadmin -c "pm2 ls --no-color" | grep -E "lean-services-gsp-prod|ID|name"`, 'PM2 Status PROD');
  await run(`curl -s -o /dev/null -w 'HTTP %{http_code}\n' -m 15 https://servidor.leanglobal.cl/lg-gsp-prod/`, 'URL pública Web PROD');
  await run(`curl -s -m 15 https://servidor.leanglobal.cl/lg-gsp-prod/ | grep -o 'assets/index-[^"]*\\.js'`, 'Bundle público Web PROD');
  await run(`curl -s -m 10 http://127.0.0.1:3016/api/auth/roles | head -c 200; echo`, 'Salud API PROD (3016)');

  // 10. Test en vivo de endpoint contabilidad en PROD
  const testProdScript = `
    require('dotenv').config();
    const edpCtrl = require('./src/controllers/estadoPagoController');

    (async () => {
      let resultado = null;
      const fakeReq = { query: { id_empresa: 'TODAS', fecha_desde: '', fecha_hasta: '' } };
      const fakeRes = {
        status: (code) => ({ json: (d) => { resultado = { code, d }; return d; } }),
        json: (d) => { resultado = { code: 200, d }; return d; }
      };
      await edpCtrl.getPerspectivaContabilidad(fakeReq, fakeRes);
      if (!resultado || resultado.code !== 200) {
        console.error('ERROR en getPerspectivaContabilidad PROD:', resultado);
        process.exit(1);
      }
      const data = resultado.d.data;
      const serv = data.servicios_sabana?.hoja_servicios || [];
      const viat = data.servicios_sabana?.hoja_viaticos || [];
      const jorn = data.horas_personal?.detalle_jornadas || [];
      console.log('✓ PROD getPerspectivaContabilidad OK:', {
        hoja_servicios: serv.length,
        hoja_viaticos: viat.length,
        detalle_jornadas: jorn.length
      });
      process.exit(0);
    })().catch(e => { console.error('Error prueba PROD:', e); process.exit(1); });
  `;
  await ssh.execCommand(`cat << 'EOF' > /home/nodeadmin/proyectos/lean-services-gsp-prod/_test_prod_req1205.cjs\n${testProdScript}\nEOF`);
  const testProdExec = await run(`su - nodeadmin -c "cd /home/nodeadmin/proyectos/lean-services-gsp-prod && node _test_prod_req1205.cjs && rm -f _test_prod_req1205.cjs"`, 'Verificación de Endpoint en PROD');

  ssh.dispose();
  if (testProdExec.code !== 0) {
    throw new Error('Fallo la verificación de endpoint en PROD');
  }
  console.log('\n=== DESPLIEGUE A PRODUCCIÓN FINALIZADO CON ÉXITO ===');
})().catch(err => {
  console.error('ERROR EN DESPLIEGUE PROD:', err);
  ssh.dispose();
  process.exit(1);
});
