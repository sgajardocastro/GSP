const path = require('path');
const { Client } = require(path.resolve(__dirname, '../ejecucion/backend_remoto/node_modules/pg'));

async function main() {
  const c = new Client({
    user: 'usr_leangsp',
    password: 'usr_gsp_123',
    host: 'servidor.leanglobal.cl',
    database: 'postgres',
    port: 5432
  });
  await c.connect();

  const dupEq = await c.query(`
    SELECT id_proyecto, id_equipo, count(*) 
    FROM sch_leangsp.tpry_rel_equipo 
    GROUP BY id_proyecto, id_equipo 
    HAVING count(*) > 1;
  `);
  console.log('Duplicates in tpry_rel_equipo:', dupEq.rows);

  const dupPer = await c.query(`
    SELECT id_proyecto, id_user, COALESCE(id_equipo, 0) as id_equipo, orden_turno, count(*) 
    FROM sch_leangsp.tpry_rel_persona 
    GROUP BY id_proyecto, id_user, COALESCE(id_equipo, 0), orden_turno 
    HAVING count(*) > 1;
  `);
  console.log('Duplicates in tpry_rel_persona:', dupPer.rows);

  await c.end();
}
main().catch(err => {
  console.error(err);
  process.exit(1);
});
