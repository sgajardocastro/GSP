const { NodeSSH } = require('../../ejecucion/backend_remoto/node_modules/node-ssh');

(async () => {
  const ssh = new NodeSSH();
  await ssh.connect({ host: '138.255.103.18', port: 1295, username: 'root', password: process.env.SSH_PASSWORD || 'lgbl2025.' });
  const r = await ssh.execCommand('cd /tmp && sudo -u postgres psql -d postgres -t -A', {
    stdin: "SELECT id_proyecto, json_field->'crm_v1'->'lineas_servicio' FROM sch_leangsp.tpry_proyecto WHERE id_proyecto IN (176, 178);"
  });
  console.log(r.stdout);
  ssh.dispose();
})().catch(e => { console.error(e); process.exit(1); });
