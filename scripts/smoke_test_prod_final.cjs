const { NodeSSH } = require('../ejecucion/backend_remoto/node_modules/node-ssh');
const ssh = new NodeSSH();

async function run() {
  await ssh.connect({
    host: '138.255.103.18',
    username: 'root',
    password: process.env.SSH_PASSWORD || 'lgbl2025.',
    port: 1295
  });

  const r1 = await ssh.execCommand("su - nodeadmin -c 'pm2 status 13 --no-color'");
  console.log('PM2 13 status:\n', r1.stdout);

  const r2 = await ssh.execCommand("curl -s -o /dev/null -w 'HTTP %{http_code}\n' https://servidor.leanglobal.cl/lg-gsp-prod/");
  console.log('Web PROD:\n', r2.stdout);

  const r3 = await ssh.execCommand("curl -s http://127.0.0.1:3016/api/auth/roles | head -c 100");
  console.log('API PROD (3016):\n', r3.stdout);

  ssh.dispose();
}

run().catch(console.error);
