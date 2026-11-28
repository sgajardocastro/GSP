const { NodeSSH } = require('../ejecucion/backend_remoto/node_modules/node-ssh');

const ssh = new NodeSSH();

async function main() {
  console.log('=== [REQ-1203] BATCH REPAIR EDPs CON FILA 1.00 GL EN sch_leangsp_prod ===');
  await ssh.connect({
    host: '138.255.103.18',
    username: 'root',
    password: process.env.SSH_PASSWORD || 'lgbl2025.',
    port: 1295
  });

  const remoteBatchJs = `
    require('dotenv').config();
    const db = require('./src/config/dbConfig');
    const edpCtrl = require('./src/controllers/estadoPagoController');

    (async () => {
      const edps = await db.query(\`
        SELECT DISTINCT e.id_edp, e.id_proyecto, e.numero_edp, p.codi_proyecto
        FROM tedp_estado_pago e
        JOIN tedp_estado_pago_detalle d ON d.id_edp = e.id_edp
        JOIN tpry_proyecto p ON p.id_proyecto = e.id_proyecto
        WHERE d.concepto ILIKE '%Servicio Operacional y Arriendo de Grúa según liquidación aprobada%'
          AND COALESCE((e.snapshot_conciliacion_json->>'edicion_manual_lineas')::boolean, false) = false
        ORDER BY e.id_edp ASC
      \`);
      console.log('Total EDPs con fila sintetica encontrados en PROD:', edps.rows.length);

      let okCount = 0;
      for (const row of edps.rows) {
        try {
          const req = {
            params: { id_proyecto: row.id_proyecto },
            query: { id_edp: row.id_edp },
            user: { id_user: 1 }
          };
          let statusCode = 200;
          let body = null;
          const res = {
            status(s) { statusCode = s; return this; },
            json(j) { body = j; return this; },
            send(html) { body = html; return this; },
            setHeader() {}
          };
          await edpCtrl.generarPdfEdp(req, res);
          console.log('✓ EDP ' + row.numero_edp + ' (' + row.codi_proyecto + ') -> status: ' + statusCode);
          okCount++;
        } catch (err) {
          console.error('Error en EDP ' + row.numero_edp + ':', err.message);
        }
      }
      console.log('Batch repair finalizado. Total reparados:', okCount);

      // Comprobar cuantos quedan
      const rem = await db.query(\`
        SELECT COUNT(DISTINCT e.id_edp) AS restantes
        FROM tedp_estado_pago e
        JOIN tedp_estado_pago_detalle d ON d.id_edp = e.id_edp
        WHERE d.concepto ILIKE '%Servicio Operacional y Arriendo de Grúa según liquidación aprobada%'
          AND COALESCE((e.snapshot_conciliacion_json->>'edicion_manual_lineas')::boolean, false) = false
      \`);
      console.log('Total EDPs con fila sintetica restantes en PROD:', rem.rows[0].restantes);

      process.exit(0);
    })().catch(e => { console.error('ERROR FATAL:', e); process.exit(1); });
  `;

  await ssh.execCommand(`cat << 'EOF' > /home/nodeadmin/proyectos/lean-services-gsp-prod/_batch_repair.cjs\n${remoteBatchJs}\nEOF`);
  const rRes = await ssh.execCommand('su - nodeadmin -c "cd /home/nodeadmin/proyectos/lean-services-gsp-prod && node _batch_repair.cjs && rm -f _batch_repair.cjs"');
  console.log('[BATCH REPAIR STDOUT]:\n', rRes.stdout);
  if (rRes.stderr) console.log('[BATCH REPAIR STDERR]:\n', rRes.stderr);

  ssh.dispose();
}

main().catch(err => {
  console.error(err);
  ssh.dispose();
  process.exit(1);
});
