const path = require('path');
const { Pool } = require(path.resolve(__dirname, '../../ejecucion/backend_remoto/node_modules/pg'));

const pool = new Pool({
  connectionString: 'postgresql://usr_leangsp:usr_gsp_123@servidor.leanglobal.cl:5432/postgres'
});

(async () => {
  try {
    await pool.query('SET search_path TO sch_leangsp, public');
    const gruas = await pool.query(`
      SELECT id_equipo, patente, marca, modelo, tipo_equipo, estado
      FROM tequ_equipo
      WHERE estado = 'OPERATIVO' AND tipo_equipo ILIKE '%GRUA%'
      ORDER BY id_equipo LIMIT 10
    `);
    console.log('GRUAS:', JSON.stringify(gruas.rows, null, 2));

    const ops = await pool.query(`
      SELECT u.id_user, u.email, u.rut, u.name_frst, u.apellido_pat, array_agg(r.name_rol) as roles
      FROM tsec_users u
      JOIN tsec_user_roles ur ON u.id_user = ur.id_user
      JOIN tsec_roles r ON ur.id_rol = r.id_rol
      WHERE u.activo = true AND r.name_rol = 'GSP_EJEC'
      GROUP BY u.id_user, u.email, u.rut, u.name_frst, u.apellido_pat
      ORDER BY u.id_user LIMIT 10
    `);
    console.log('OPERADORES:', JSON.stringify(ops.rows, null, 2));

    const clientes = await pool.query(`
      SELECT id_empresa, nomb_empresa, rut_empresa
      FROM tsec_empresas
      ORDER BY id_empresa LIMIT 10
    `).catch(async () => {
      const tables = await pool.query(`SELECT table_name FROM information_schema.tables WHERE table_schema='sch_leangsp' AND table_name LIKE '%empr%' OR table_name LIKE '%cli%'`);
      return { rows: tables.rows };
    });
    console.log('CLIENTES/TABLES:', JSON.stringify(clientes.rows, null, 2));

    const rel = await pool.query(`SELECT * FROM tcfg_releases ORDER BY id_release DESC LIMIT 5`).catch(e => ({ rows: [e.message] }));
    console.log('RELEASES:', JSON.stringify(rel.rows, null, 2));
  } finally {
    await pool.end();
  }
})();
