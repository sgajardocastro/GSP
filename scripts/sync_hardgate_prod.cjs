const { NodeSSH } = require('../ejecucion/backend_remoto/node_modules/node-ssh');
const ssh = new NodeSSH();

async function run() {
  await ssh.connect({
    host: '138.255.103.18',
    username: 'root',
    password: process.env.SSH_PASSWORD || 'lgbl2025.',
    port: 1295
  });

  const syncScript = `
    require('dotenv').config();
    const db = require('./src/config/dbConfig');

    (async () => {
      console.log('Sincronizando Hard Gate en PROD...');
      await db.query(\`
        SET search_path TO sch_leangsp_prod;

        INSERT INTO sch_leangsp_prod.tcfg_backlog (codigo_req, nombre_requerimiento, descripcion, prioridad, fecha_implementacion, solicitado_por, estado, creado_por)
        VALUES (
          'REQ-1205',
          'Sábanas Integrales de Contabilidad y RRHH, Inclusión 100% Dotación Chóferes/Riggers y Viáticos',
          'Inclusión relacional de riggers asignados sin id_user_rigger en reportes, chóferes de tracto/cama baja y flota logística, fórmula canónica de viáticos (Término - Llegada - Colación) y nuevas columnas en exportación.',
          'Alta',
          CURRENT_DATE,
          'Jorge Ponce',
          'Producción',
          'Sergio Gajardo'
        )
        ON CONFLICT (codigo_req) DO UPDATE
        SET estado = 'Producción',
            fecha_implementacion = CURRENT_DATE,
            updated_at = NOW();

        INSERT INTO sch_leangsp_prod.tcfg_releases (version, fecha_release, titulo, tipo_release, descripcion_impacto, requerimientos_asociados, publicado_por)
        VALUES (
          'v2.0.9',
          CURRENT_DATE,
          'Estandarización Sábanas Contabilidad, Riggers, Chóferes y Viáticos',
          'Minor',
          'Completitud relacional de dotación operativa (riggers y chóferes) en sábanas contables y cálculo canónico de horas viático.',
          '["REQ-1205"]'::jsonb,
          'Sergio Gajardo'
        )
        ON CONFLICT (version) DO UPDATE
        SET fecha_release = CURRENT_DATE,
            descripcion_impacto = 'Completitud relacional de dotación operativa (riggers y chóferes) en sábanas contables y cálculo canónico de horas viático.';
      \`);

      const rRel = await db.query("SELECT version, fecha_release, titulo, requerimientos_asociados FROM sch_leangsp_prod.tcfg_releases WHERE version = 'v2.0.9'");
      console.log('✓ Release registrado en PROD:', rRel.rows[0]);

      const rReq = await db.query("SELECT codigo_req, nombre_requerimiento, estado FROM sch_leangsp_prod.tcfg_backlog WHERE codigo_req = 'REQ-1205'");
      console.log('✓ Backlog registrado en PROD:', rReq.rows[0]);

      process.exit(0);
    })().catch(e => { console.error('Error:', e); process.exit(1); });
  `;

  await ssh.execCommand(`cat << 'EOF' > /home/nodeadmin/proyectos/lean-services-gsp-prod/_sync_hardgate_prod.cjs\n${syncScript}\nEOF`);
  const res = await ssh.execCommand('su - nodeadmin -c "cd /home/nodeadmin/proyectos/lean-services-gsp-prod && node _sync_hardgate_prod.cjs && rm -f _sync_hardgate_prod.cjs"');
  console.log(res.stdout);
  if (res.stderr) console.error(res.stderr);

  ssh.dispose();
}

run().catch(console.error);
