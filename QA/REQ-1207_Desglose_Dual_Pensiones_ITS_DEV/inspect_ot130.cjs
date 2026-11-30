const { NodeSSH } = require('../../ejecucion/backend_remoto/node_modules/node-ssh');

async function main() {
  const ssh = new NodeSSH();
  await ssh.connect({
    host: '138.255.103.18',
    port: 1295,
    username: 'root',
    password: process.env.SSH_PASSWORD || 'lgbl2025.'
  });

  async function query(sql) {
    const wrapped = `SELECT COALESCE(json_agg(t), '[]'::json) FROM (${sql.trim().replace(/;+\s*$/, '')}) t;`;
    const res = await ssh.execCommand('cd /tmp && sudo -u postgres psql -d postgres -t -A -v ON_ERROR_STOP=1', {
      stdin: wrapped
    });
    if (res.code !== 0) {
      throw new Error(`SQL Error: ${res.stderr || res.stdout}`);
    }
    return JSON.parse((res.stdout || '[]').trim() || '[]');
  }

  const p130 = await query(`
    SELECT p.id_proyecto, p.codi_proyecto,
           p.json_field->'crm_v1'->'pensiones' as crm_pensiones,
           it.id_its, it.folio_its, it.total_costos_operacionales
    FROM sch_leangsp.tpry_proyecto p
    JOIN sch_leangsp.tits_informe_termino it ON it.id_proyecto = p.id_proyecto
    WHERE p.id_proyecto = 130
  `);
  console.log('OT 130:', JSON.stringify(p130, null, 2));
  const c130 = await query(`SELECT * FROM sch_leangsp.tits_costo_operacional WHERE id_its = ${p130[0]?.id_its || 0}`);
  console.log('Costos OT 130:', JSON.stringify(c130, null, 2));

  ssh.dispose();
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
