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

  const reports = await query(`
    SELECT ra.id_reporte_avance, ra.dia_correlativo, ra.fecha_reporte,
           ra.id_user_operador, uop.name_frst || ' ' || uop.apellido_pat as operador,
           ra.id_user_rigger, urig.name_frst || ' ' || urig.apellido_pat as rigger,
           ra.ajustes_analista
    FROM sch_leangsp.tedp_reporte_avance ra
    LEFT JOIN sch_leangsp.tsec_users uop ON ra.id_user_operador = uop.id_user
    LEFT JOIN sch_leangsp.tsec_users urig ON ra.id_user_rigger = urig.id_user
    WHERE ra.id_proyecto = 35
    ORDER BY ra.dia_correlativo ASC
  `);
  console.log('Reports OT 35:', JSON.stringify(reports, null, 2));

  ssh.dispose();
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
