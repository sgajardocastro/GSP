const { NodeSSH } = require('../ejecucion/backend_remoto/node_modules/node-ssh');
const fs = require('fs');
const path = require('path');

const DIST_DEV = path.join(__dirname, '../ejecucion/frontend/dist_dev');
const ssh = new NodeSSH();

async function run(c, label) {
  const r = await ssh.execCommand(c);
  if (label) console.log(`[${label}] code=${r.code}\n${(r.stdout || '').trim()}${r.stderr ? '\n[stderr] ' + r.stderr.trim() : ''}`);
  return r;
}

(async () => {
  const idxHtml = fs.readFileSync(path.join(DIST_DEV, 'index.html'), 'utf8');
  if (idxHtml.includes('/lg-gsp-prod/')) throw new Error('BLOQUEADO: dist_dev apunta a /lg-gsp-prod/');
  if (!idxHtml.includes('/lg-gsp-dev/')) throw new Error('BLOQUEADO: dist_dev NO contiene /lg-gsp-dev/');
  const bundleMatch = idxHtml.match(/assets\/index-[^"]+\.js/);
  console.log('Verificacion dist_dev OK. Bundle:', bundleMatch ? bundleMatch[0] : 'desconocido');

  await ssh.connect({
    host: '138.255.103.18',
    username: 'root',
    password: process.env.SSH_PASSWORD || 'lgbl2025.',
    port: 1295
  });

  const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 12);
  const stageDir = `/tmp/lg-gsp-dev-stage-${stamp}`;
  await run(`rm -rf ${stageDir} && mkdir -p ${stageDir}`, '1 crear staging');
  const ok = await ssh.putDirectory(DIST_DEV, stageDir, { recursive: true, concurrency: 5 });
  if (!ok) throw new Error('Error subiendo dist_dev por SFTP');

  await run(`rm -rf /var/www/html/lg-gsp-dev/* && cp -r ${stageDir}/* /var/www/html/lg-gsp-dev/ && chown -R nginx:nginx /var/www/html/lg-gsp-dev && chmod -R 755 /var/www/html/lg-gsp-dev && rm -rf ${stageDir}`, '2 publicar frontend DEV');

  await run(`curl -s -o /dev/null -w 'HTTP %{http_code}\n' -m 15 https://servidor.leanglobal.cl/lg-gsp-dev/`, '3 URL publica DEV');
  await run(`curl -s -m 15 https://servidor.leanglobal.cl/lg-gsp-dev/ | grep -o 'assets/index-[^"]*\\.js'`, '4 bundle vivo DEV');
  await run(`curl -s -o /dev/null -w 'HTTP %{http_code}\n' -m 15 "http://127.0.0.1:3006/api/mantenimiento/flota/radar?id_empresa=9"`, '5 API DEV /mantenimiento/flota/radar');

  ssh.dispose();
})().catch(e => {
  console.error(e);
  process.exit(1);
});
