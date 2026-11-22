const { NodeSSH } = require('../ejecucion/backend_remoto/node_modules/node-ssh');
const path = require('path');
const ssh = new NodeSSH();

(async () => {
  await ssh.connect({
    host: '138.255.103.18',
    username: 'root',
    password: process.env.SSH_PASSWORD || 'lgbl2025.',
    port: 1295
  });

  const localFile = path.join(__dirname, '../ejecucion/backend_remoto/src/controllers/estadoPagoController.js');
  for (const [env, dir, pm2Id, port] of [
    ['PROD', '/home/nodeadmin/proyectos/lean-services-gsp-prod', 13, 3016],
    ['DEV', '/home/nodeadmin/proyectos/lean-services-gsp', 10, 3006]
  ]) {
    const dest = `${dir}/src/controllers/estadoPagoController.js`;
    await ssh.putFile(localFile, dest);
    await ssh.execCommand(`chown nodeadmin:nodeadmin ${dest}`);
    const chk = await ssh.execCommand(`su - nodeadmin -c "node --check ${dest}" 2>&1`);
    console.log(`[${env} check]`, chk.stdout.trim(), chk.stderr.trim());
    if (chk.code !== 0) throw new Error(`Syntax error en ${env}`);
    const rel = await ssh.execCommand(`su - nodeadmin -c "pm2 reload ${pm2Id}" | tail -2`);
    console.log(`[${env} reload]`, rel.stdout.trim());
    const h = await ssh.execCommand(`sleep 2; curl -s -o /dev/null -w '%{http_code}' -m 10 http://127.0.0.1:${port}/api/operaciones/edp/anexos-contrato`);
    console.log(`[${env} salud anexos-contrato] HTTP`, h.stdout.trim());
  }

  ssh.dispose();
})().catch(e => {
  console.error(e);
  process.exit(1);
});
