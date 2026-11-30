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

  // 1. Check if there are any records with OC-994 in sch_leangsp
  console.log('--- 1. BUSQUEDA EN tits_costo_operacional ---');
  const costos = await query(`
    SELECT * FROM sch_leangsp.tits_costo_operacional
    WHERE numero_oc LIKE '%994%' OR concepto_detalle LIKE '%994%' OR concepto_detalle LIKE '%SOTO%' OR concepto_detalle LIKE '%MALDONADO%'
  `);
  console.log('Resultados tits_costo_operacional:', costos.length, JSON.stringify(costos, null, 2));

  console.log('--- 2. BUSQUEDA EN tedp_reporte_avance PARA id_proyecto = 35 ---');
  const reports = await query(`
    SELECT id_reporte_avance, dia_correlativo, fecha_reporte, estado_reporte, cliente_nombre,
           op_nombre, rig_nombre
    FROM (
      SELECT ra.*, uop.name_frst as op_nombre, urig.name_frst as rig_nombre
      FROM sch_leangsp.tedp_reporte_avance ra
      LEFT JOIN sch_leangsp.tsec_users uop ON ra.id_user_operador = uop.id_user
      LEFT JOIN sch_leangsp.tsec_users urig ON ra.id_user_rigger = urig.id_user
      WHERE ra.id_proyecto = 35
    ) t
    ORDER BY dia_correlativo ASC
  `);
  console.log('Reports en OT 35:', reports.length);

  console.log('--- 3. BUSQUEDA EN tcom_orden_compra O TABLAS DE COMPRAS ---');
  const tables = await query(`
    SELECT table_name FROM information_schema.tables WHERE table_schema = 'sch_leangsp' AND table_name LIKE '%compra%' OR table_name LIKE '%oc%'
  `);
  console.log('Tablas compras/oc:', tables);

  console.log('--- 4. BUSQUEDA DE PROYECTO 35 EN tits_informe_termino ---');
  const itsAll = await query(`
    SELECT * FROM sch_leangsp.tits_informe_termino WHERE id_proyecto = 35
  `);
  console.log('ITS para id_proyecto 35:', itsAll);

  console.log('--- 5. CHECK EN BACKEND LOCAL O SCRIPTS DE SOPORTE ---');

  ssh.dispose();
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
