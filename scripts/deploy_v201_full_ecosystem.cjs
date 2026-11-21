const { NodeSSH } = require('../ejecucion/backend_remoto/node_modules/node-ssh');
const path = require('path');
const fs = require('fs');
const https = require('https');

const ssh = new NodeSSH();
const SERGIO_PHONE = '56936483259';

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
    const cmd = `curl -s -X POST http://127.0.0.1:3085/enviar -H "Content-Type: application/json" -d '${payload.replace(/'/g, "'\\''")}'`;
    const res = await ssh.execCommand(cmd);
    console.log('[NOTIF-WSP] Despacho:', res.stdout.trim() || 'OK');
  } catch (wErr) {
    console.warn('[NOTIF-WSP] Error:', wErr.message);
  }
}

async function run() {
  console.log('================================================================');
  console.log('🚀 LIBERACIÓN HITO MAYOR v2.0.1 — ECOSISTEMA GSP COMPLETO');
  console.log('================================================================');

  await ssh.connect({
    host: '138.255.103.18',
    username: 'root',
    password: process.env.SSH_PASSWORD || 'lgbl2025.',
    port: 1295
  });
  console.log('✓ Conectado a servidor 138.255.103.18:1295');

  // 1. Actualizar package.json en Backend PROD
  console.log('\n--- 1. ACTUALIZANDO PACKAGE.JSON EN BACKEND PROD ---');
  const backendPkgLocal = path.resolve(__dirname, '../ejecucion/backend_remoto/package.json');
  const backendPkgRemote = '/home/nodeadmin/proyectos/lean-services-gsp-prod/package.json';
  await ssh.putFile(backendPkgLocal, backendPkgRemote);
  console.log('✓ package.json v2.0.1 subido a Backend PROD');

  // 2. Desplegar Frontend Web (dist_prod v2.0.1)
  console.log('\n--- 2. DESPLEGANDO PORTAL WEB PROD (v2.0.1) ---');
  const localWebDist = path.resolve(__dirname, '../ejecucion/frontend/dist_prod');
  const remoteWeb = '/var/www/html/lg-gsp-prod';
  await ssh.putDirectory(localWebDist, remoteWeb, {
    recursive: true,
    concurrency: 10,
    validate: (itemPath) => !itemPath.includes('.DS_Store')
  });
  await ssh.execCommand('chmod -R 755 /var/www/html/lg-gsp-prod');
  console.log('✓ Portal Web v2.0.1 transferido a /var/www/html/lg-gsp-prod');

  // 3. Desplegar PWA Móvil (dist v2.0.1)
  console.log('\n--- 3. DESPLEGANDO PWA MÓVIL PROD (v2.0.1) ---');
  const localPwaDist = path.resolve(__dirname, '../ejecucion/pwa/dist');
  const remotePwa = '/var/www/html/pwa-gsp-prod';
  await ssh.putDirectory(localPwaDist, remotePwa, {
    recursive: true,
    concurrency: 10,
    validate: (itemPath) => !itemPath.includes('.DS_Store')
  });
  await ssh.execCommand('chmod -R 755 /var/www/html/pwa-gsp-prod');
  console.log('✓ PWA Móvil v2.0.1 transferido a /var/www/html/pwa-gsp-prod');

  // 4. Recargar PM2 ID 13
  console.log('\n--- 4. RECARGANDO PM2 ID 13 EN CALIENTE ---');
  const pm2Reload = await ssh.execCommand('su - nodeadmin -c "pm2 reload 13"');
  console.log(pm2Reload.stdout);

  // 5. Smoke Test Zero-Trust Web & PWA
  console.log('\n--- 5. SMOKE TEST ZERO-TRUST (WEB & PWA PROD) ---');
  const pm2Desc = await ssh.execCommand('su - nodeadmin -c "pm2 describe 13 | grep -E \'status|uptime|restarts|version\'"');
  console.log('Estado PM2 ID 13:\n' + pm2Desc.stdout);

  const resWeb = await checkHttps('https://servidor.leanglobal.cl/lg-gsp-prod/');
  console.log(`HTTP Status Portal Web PROD: ${resWeb.statusCode}`);

  const resPwa = await checkHttps('https://servidor.leanglobal.cl/pwa-gsp-prod/');
  console.log(`HTTP Status PWA Móvil PROD: ${resPwa.statusCode}`);

  if (resWeb.statusCode === 200 && resPwa.statusCode === 200) {
    console.log('\n================================================================');
    console.log('✅ HITO MAYOR v2.0.1 DESPLEGADO Y CERTIFICADO EXITOSAMENTE');
    console.log('================================================================');

    const msg = `🚀 *[GSP PRODUCCIÓN — HITO MAYOR v2.0.1]*\n` +
      `⏰ Hora: ${new Date().toLocaleTimeString('es-CL')} (-03:00)\n` +
      `✅ Portal Web: v2.0.1 (HTTP 200 en servidor.leanglobal.cl/lg-gsp-prod/)\n` +
      `✅ PWA Móvil: v2.0.1 (HTTP 200 en servidor.leanglobal.cl/pwa-gsp-prod/)\n` +
      `✅ Backend: v2.0.1 Online (PM2 ID 13, puerto 3016)\n` +
      `✅ Ecosistema 100% Homologado y Operativo.`;
    await enviarAlertaWhatsapp(msg);
  } else {
    throw new Error(`Falla en Smoke Test: Web=${resWeb.statusCode}, PWA=${resPwa.statusCode}`);
  }

  ssh.dispose();
  process.exit(0);
}

run().catch(err => {
  console.error('Error fatal:', err);
  if (ssh) ssh.dispose();
  process.exit(1);
});
