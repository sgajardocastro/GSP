const { NodeSSH } = require('../ejecucion/backend_remoto/node_modules/node-ssh');
const fs = require('fs');
const path = require('path');

const DIST_PWA = path.join(__dirname, '../ejecucion/pwa/dist');
const ssh = new NodeSSH();

async function run(c, label) {
  const r = await ssh.execCommand(c);
  if (label) console.log(`[${label}] code=${r.code}\n${(r.stdout || '').trim()}${r.stderr ? '\n[stderr] ' + r.stderr.trim() : ''}`);
  return r;
}

(async () => {
  const idxHtml = fs.readFileSync(path.join(DIST_PWA, 'index.html'), 'utf8');
  if (idxHtml.includes('/pwa-gsp-dev/')) throw new Error('BLOQUEADO: pwa/dist/index.html apunta a /pwa-gsp-dev/');
  if (!idxHtml.includes('/pwa-gsp-prod/')) throw new Error('BLOQUEADO: pwa/dist/index.html NO contiene /pwa-gsp-prod/');
  const appMatch = idxHtml.match(/js\/app\.[^"]+\.js/);
  console.log('Verificacion dist PWA OK. App bundle:', appMatch ? appMatch[0] : 'desconocido');

  await ssh.connect({
    host: '138.255.103.18',
    username: 'root',
    password: process.env.SSH_PASSWORD || 'lgbl2025.',
    port: 1295
  });

  const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 12);
  await run(`tar -czf /home/nodeadmin/respaldo_pwa_prod_${stamp}.tgz -C /var/www/html pwa-gsp-prod && ls -lh /home/nodeadmin/respaldo_pwa_prod_${stamp}.tgz`, '1 respaldo PWA PROD');

  const stageDir = `/tmp/pwa-gsp-prod-stage-${stamp}`;
  await run(`rm -rf ${stageDir} && mkdir -p ${stageDir}`, '2 crear staging');
  const ok = await ssh.putDirectory(DIST_PWA, stageDir, { recursive: true, concurrency: 5 });
  if (!ok) throw new Error('Error subiendo pwa/dist por SFTP');

  await run(`rm -rf /var/www/html/pwa-gsp-prod/* && cp -r ${stageDir}/* /var/www/html/pwa-gsp-prod/ && chown -R nginx:nginx /var/www/html/pwa-gsp-prod && chmod -R 755 /var/www/html/pwa-gsp-prod && rm -rf ${stageDir}`, '3 publicar PWA PROD');

  await run(`curl -s -o /dev/null -w 'HTTP %{http_code}\n' -m 15 https://servidor.leanglobal.cl/pwa-gsp-prod/`, '4 URL publica PWA PROD');
  await run(`app=$(grep -o 'js/app\\.[^"]*\\.js' /var/www/html/pwa-gsp-prod/index.html | head -1); echo "bundle=$app"; grep -oE '2\\.0\\.[0-9]+|1\\.0\\.[0-9]+' "/var/www/html/pwa-gsp-prod/$app" | sort -u | head -10`, '5 bundle y version en PROD');

  ssh.dispose();
})().catch(e => {
  console.error(e);
  process.exit(1);
});
