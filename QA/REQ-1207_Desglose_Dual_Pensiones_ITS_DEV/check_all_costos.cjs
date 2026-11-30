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

  const catCounts = await query(`
    SELECT categoria, count(*), sum(monto_total) as suma_monto
    FROM sch_leangsp.tits_costo_operacional
    GROUP BY categoria
  `);
  console.log('Categorías en tits_costo_operacional:', catCounts);

  const itsWithCosts = await query(`
    SELECT c.id_its, it.id_proyecto, it.folio_its, c.categoria, count(*) as items, sum(c.monto_total) as total
    FROM sch_leangsp.tits_costo_operacional c
    JOIN sch_leangsp.tits_informe_termino it ON it.id_its = c.id_its
    GROUP BY c.id_its, it.id_proyecto, it.folio_its, c.categoria
    ORDER BY c.id_its DESC
  `);
  console.log('ITS con costos:', JSON.stringify(itsWithCosts, null, 2));

  ssh.dispose();
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
