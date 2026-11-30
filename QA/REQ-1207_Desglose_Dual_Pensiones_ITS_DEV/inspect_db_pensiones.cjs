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

  console.log('--- 0. COLUMNAS DE tits_costo_operacional ---');
  const colsCostos = await query(`
    SELECT column_name, data_type
    FROM information_schema.columns
    WHERE table_schema = 'sch_leangsp' AND table_name = 'tits_costo_operacional'
    ORDER BY ordinal_position
  `);
  console.log('Columnas Costo:', colsCostos.map(c => c.column_name).join(', '));

  console.log('--- 1. AUDITORIA DE OT 35 (INARCO) ---');
  const ot35 = await query(`
    SELECT p.id_proyecto, p.codi_proyecto,
           p.json_field->'crm_v1'->'pensiones' as crm_pensiones
    FROM sch_leangsp.tpry_proyecto p
    WHERE p.id_proyecto = 35
  `);
  console.log('OT 35 Proyecto:', JSON.stringify(ot35, null, 2));

  const its35 = await query(`
    SELECT it.*
    FROM sch_leangsp.tits_informe_termino it
    WHERE it.id_proyecto = 35
  `);
  console.log('OT 35 ITS:', JSON.stringify(its35, null, 2));

  console.log('--- 2. COSTOS EN tits_costo_operacional ---');
  const allIts = await query(`
    SELECT it.id_its, it.id_proyecto, it.folio_its, it.estado_its
    FROM sch_leangsp.tits_informe_termino it
    ORDER BY it.id_its DESC
    LIMIT 10
  `);
  console.log('Últimos 10 ITS:', JSON.stringify(allIts, null, 2));

  console.log('--- 4. ESTADO DE BACKLOG Y RELEASES EN sch_leangsp ---');
  const backlog = await query(`
    SELECT * FROM sch_leangsp.tcfg_backlog WHERE codigo_req = 'REQ-1207'
  `);
  console.log('tcfg_backlog REQ-1207:', JSON.stringify(backlog, null, 2));

  const release = await query(`
    SELECT * FROM sch_leangsp.tcfg_releases WHERE version LIKE '%2.0.11%'
  `);
  console.log('tcfg_releases 2.0.11:', JSON.stringify(release, null, 2));

  ssh.dispose();
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
