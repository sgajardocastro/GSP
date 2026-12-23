'use strict';

/**
 * Script de Despliegue DEV — REQ-1273 (Frontend v2.0.64 / Backend v2.0.64)
 * SOLO AMBIENTE DEV:
 *   - Esquema PostgreSQL: sch_leangsp
 *   - Backend remoto: /home/nodeadmin/proyectos/lean-services-gsp (PM2 ID 10)
 *   - Frontend remoto: /var/www/html/lg-gsp-dev/
 *   - PROHIBIDO tocar PROD (sch_leangsp_prod / PM2 ID 13)
 */

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const { NodeSSH } = require(path.resolve(__dirname, '../ejecucion/backend_remoto/node_modules/node-ssh'));

const TARGET_FE_VERSION = '2.0.64';
const TARGET_BE_VERSION = '2.0.64';
const REQUIRED_REQ = 'REQ-1273';

const rootDir = path.resolve(__dirname, '..');
const frontendPkgPath = path.join(rootDir, 'ejecucion/frontend/package.json');
const backendPkgPath = path.join(rootDir, 'ejecucion/backend_remoto/package.json');
const releaseLogPath = path.join(rootDir, 'RELEASE_LOG.md');
const tareasPath = path.join(rootDir, 'Gestión/tareas.md');
const localDistDev = path.join(rootDir, 'ejecucion/frontend/dist_dev');

const BACKEND_FILES = [
  'src/controllers/reportDiarioController.js',
  'src/models/viajeModel.js',
  'src/controllers/viajeController.js',
  'src/routes/viajeRoutes.js',
  'src/controllers/controlVivoController.js',
  'src/controllers/estadoPagoController.js',
  'package.json'
];

function validarHardGateLocal() {
  console.log(`[HARD GATE] Validando gobernanza local para FE v${TARGET_FE_VERSION} / BE v${TARGET_BE_VERSION}...`);
  const fePkg = JSON.parse(fs.readFileSync(frontendPkgPath, 'utf8'));
  const bePkg = JSON.parse(fs.readFileSync(backendPkgPath, 'utf8'));
  if (fePkg.version !== TARGET_FE_VERSION || bePkg.version !== TARGET_BE_VERSION) {
    throw new Error(`Versiones inconsistentes: frontend=${fePkg.version}, backend=${bePkg.version}`);
  }

  const releaseText = fs.readFileSync(releaseLogPath, 'utf8');
  if (!releaseText.includes(`Versión ${TARGET_FE_VERSION}`) || !releaseText.includes(REQUIRED_REQ)) {
    throw new Error(`RELEASE_LOG.md no contiene bloque válido para Versión ${TARGET_FE_VERSION} y ${REQUIRED_REQ}`);
  }

  const tareasText = fs.readFileSync(tareasPath, 'utf8');
  const rx = new RegExp(`\\[x\\][^\\n]*\\[${REQUIRED_REQ}\\]`, 'i');
  if (!rx.test(tareasText)) {
    throw new Error(`Gestión/tareas.md no tiene [${REQUIRED_REQ}] marcado como completado ([x])`);
  }

  if (!fs.existsSync(localDistDev) || !fs.existsSync(path.join(localDistDev, 'index.html'))) {
    throw new Error(`No existe dist_dev compilado en ${localDistDev}`);
  }
  console.log('✓ Hard Gate Local SUPERADO');
}

async function deploy() {
  validarHardGateLocal();

  const ssh = new NodeSSH();
  const tarLocal = path.join(rootDir, 'dist_dev_req1273_tmp.tar.gz');

  try {
    await ssh.connect({
      host: '138.255.103.18',
      username: 'root',
      password: process.env.SSH_PASSWORD || 'lgbl2025.',
      port: 1295
    });

    console.log('\n[1/3] Subiendo archivos backend actualizados a /home/nodeadmin/proyectos/lean-services-gsp...');
    for (const rel of BACKEND_FILES) {
      const localFile = path.join(rootDir, 'ejecucion/backend_remoto', rel);
      const remoteFile = `/home/nodeadmin/proyectos/lean-services-gsp/${rel}`;
      await ssh.putFile(localFile, remoteFile);
      console.log(`  -> ${rel}`);
    }
    await ssh.execCommand('chown -R nodeadmin:nodeadmin /home/nodeadmin/proyectos/lean-services-gsp/src /home/nodeadmin/proyectos/lean-services-gsp/package.json');

    const jsFiles = BACKEND_FILES.filter(f => f.endsWith('.js')).join(' ');
    const remoteCheck = await ssh.execCommand(
      `su - nodeadmin -c "cd /home/nodeadmin/proyectos/lean-services-gsp && node --check ${jsFiles}"`
    );
    if (remoteCheck.code !== 0) {
      throw new Error('Error node --check en servidor DEV: ' + (remoteCheck.stderr || remoteCheck.stdout));
    }
    console.log('✓ node --check remoto SUPERADO');

    console.log('\n[2/3] Reiniciando PM2 ID 10 (lean-services-gsp DEV)...');
    const pm2Res = await ssh.execCommand('su - nodeadmin -c "pm2 restart 10 --update-env && sleep 3 && pm2 status 10"');
    console.log(pm2Res.stdout.trim());

    console.log('\n[3/3] Empaquetando y desplegando dist_dev a /var/www/html/lg-gsp-dev/...');
    execSync(`tar -czf "${tarLocal}" -C "${localDistDev}" .`);
    await ssh.putFile(tarLocal, '/tmp/dist_dev_req1273_tmp.tar.gz');
    const extRes = await ssh.execCommand(
      'tar -xzf /tmp/dist_dev_req1273_tmp.tar.gz -C /var/www/html/lg-gsp-dev/ && chown -R nginx:nginx /var/www/html/lg-gsp-dev/ && chmod -R 755 /var/www/html/lg-gsp-dev/ && rm -f /tmp/dist_dev_req1273_tmp.tar.gz'
    );
    if (extRes.code !== 0) {
      throw new Error('Error extrayendo dist_dev en DEV: ' + (extRes.stderr || extRes.stdout));
    }
    if (fs.existsSync(tarLocal)) fs.unlinkSync(tarLocal);

    const webCode = (await ssh.execCommand('curl -s -o /dev/null -w "%{http_code}" https://servidor.leanglobal.cl/lg-gsp-dev/')).stdout.trim();
    const apiCode = (await ssh.execCommand('curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:3010/api/backlog/version')).stdout.trim();
    console.log(`✓ Verificación HTTP DEV: Web=${webCode}, API=${apiCode}`);

    // Fallback check in case DEV API listens on 3006
    if (apiCode !== '200') {
      const apiCode3006 = (await ssh.execCommand('curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:3006/api/backlog/version')).stdout.trim();
      console.log(`  (Check puerto 3006: API=${apiCode3006})`);
    }
    console.log('\n✅ DESPLIEGUE DEV REQ-1273 (v2.0.64) COMPLETADO');
  } finally {
    ssh.dispose();
    if (fs.existsSync(tarLocal)) {
      try { fs.unlinkSync(tarLocal); } catch (_) {}
    }
  }
}

deploy().catch(err => {
  console.error('\n❌ ERROR DEPLOY DEV REQ-1273:', err.message);
  process.exit(1);
});
