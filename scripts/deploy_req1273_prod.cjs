'use strict';

/**
 * Script de Despliegue PROD — REQ-1273 (Frontend v2.0.64 / Backend v2.0.64)
 * Ambiente: PRODUCCIÓN (sch_leangsp_prod, /home/nodeadmin/proyectos/lean-services-gsp-prod, PM2 ID 13, /var/www/html/lg-gsp-prod/)
 * Autorizado explícitamente por el usuario tras certificación QA DEV 10/10 PASA.
 */

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const { NodeSSH } = require(path.resolve(__dirname, '../ejecucion/backend_remoto/node_modules/node-ssh'));

const TARGET_FE_VERSION = '2.0.64';
const TARGET_BE_VERSION = '2.0.64';
const REQUIRED_REQ = 'REQ-1273';

const rootDir = path.resolve(__dirname, '..');
const localDistProd = path.join(rootDir, 'ejecucion/frontend/dist_prod');

const BACKEND_FILES = [
  'src/controllers/reportDiarioController.js',
  'src/models/viajeModel.js',
  'src/controllers/viajeController.js',
  'src/routes/viajeRoutes.js',
  'src/controllers/controlVivoController.js',
  'src/controllers/estadoPagoController.js',
  'package.json'
];

function validarHardGateLocal() {
  console.log(`[HARD GATE PROD] Validando gobernanza local para v${TARGET_FE_VERSION}...`);
  const fePkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'ejecucion/frontend/package.json'), 'utf8'));
  const bePkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'ejecucion/backend_remoto/package.json'), 'utf8'));
  if (fePkg.version !== TARGET_FE_VERSION || bePkg.version !== TARGET_BE_VERSION) {
    throw new Error(`Versiones inconsistentes: frontend=${fePkg.version}, backend=${bePkg.version}`);
  }
  const relText = fs.readFileSync(path.join(rootDir, 'RELEASE_LOG.md'), 'utf8');
  if (!relText.includes(`Versión ${TARGET_FE_VERSION}`) || !relText.includes(REQUIRED_REQ)) {
    throw new Error(`RELEASE_LOG.md no contiene bloque válido para Versión ${TARGET_FE_VERSION} y ${REQUIRED_REQ}`);
  }
  const tareasText = fs.readFileSync(path.join(rootDir, 'Gestión/tareas.md'), 'utf8');
  if (!new RegExp(`\\[x\\][^\\n]*\\[${REQUIRED_REQ}\\]`, 'i').test(tareasText)) {
    throw new Error(`Gestión/tareas.md no tiene [${REQUIRED_REQ}] marcado como [x]`);
  }
  const idxHtmlPath = path.join(localDistProd, 'index.html');
  if (!fs.existsSync(idxHtmlPath)) throw new Error('No existe dist_prod/index.html');
  const idxHtml = fs.readFileSync(idxHtmlPath, 'utf8');
  if (idxHtml.includes('/lg-gsp-dev/')) throw new Error('BLOQUEADO: dist_prod apunta a /lg-gsp-dev/');
  if (!idxHtml.includes('/lg-gsp-prod/')) throw new Error('BLOQUEADO: dist_prod NO contiene /lg-gsp-prod/');
  console.log('✓ Hard Gate Local PROD SUPERADO');
}

async function deploy() {
  validarHardGateLocal();

  const ddlSql = fs.readFileSync(path.join(rootDir, 'ejecucion/bd/20261223_dev_multi_viajes_rrhh_spec105.sql'), 'utf8');
  const datafixSql = fs.readFileSync(path.join(rootDir, 'ejecucion/bd/20261223_prod_datafix_sup20261223_02.sql'), 'utf8');

  const ssh = new NodeSSH();
  const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 12);
  const tarLocal = path.join(rootDir, `dist_prod_req1273_${stamp}.tar.gz`);

  try {
    await ssh.connect({
      host: '138.255.103.18',
      username: 'root',
      password: process.env.SSH_PASSWORD || 'lgbl2025.',
      port: 1295
    });

    console.log('\n[1/5] Respaldos preventivos en servidor PROD...');
    await ssh.execCommand(`tar -czf /home/nodeadmin/respaldo_frontend_prod_${stamp}.tgz -C /var/www/html lg-gsp-prod`);
    await ssh.execCommand(`tar -czf /home/nodeadmin/respaldo_backend_prod_${stamp}.tgz -C /home/nodeadmin/proyectos lean-services-gsp-prod`);
    console.log(`✓ Respaldos creados: respaldo_*_prod_${stamp}.tgz`);

    console.log('\n[2/5] Ejecutando migración DDL + datafix seguro + gobernanza en sch_leangsp_prod...');
    const remoteSqlRunner = `/tmp/migrate_prod_req1273_${stamp}.cjs`;
    const localSqlRunner = path.join(rootDir, `tmp_migrate_prod_req1273_${stamp}.cjs`);
    const runnerCode = `
      const fs = require('fs');
      require('/home/nodeadmin/proyectos/lean-services-gsp-prod/node_modules/dotenv').config({ path: '/home/nodeadmin/proyectos/lean-services-gsp-prod/.env' });
      const { Pool } = require('/home/nodeadmin/proyectos/lean-services-gsp-prod/node_modules/pg');
      const pool = new Pool({ host: process.env.DB_HOST, port: +(process.env.DB_PORT||5432), database: process.env.DB_NAME, user: process.env.DB_USER, password: process.env.DB_PASSWORD });
      (async () => {
        const client = await pool.connect();
        try {
          if (process.env.DB_SCHEMA !== 'sch_leangsp_prod') {
            throw new Error('Esquema inesperado: ' + process.env.DB_SCHEMA);
          }
          await client.query('SET search_path TO ' + process.env.DB_SCHEMA + ', public');

          // A. DDL + backfill + tarifa
          const ddl = fs.readFileSync('/tmp/ddl_req1273_${stamp}.sql', 'utf8');
          await client.query(ddl);
          const extCnt = await client.query('SELECT COUNT(*)::int AS cnt FROM tequ_log_desplazamiento_rrhh');
          const tar = await client.query("SELECT id_tarifa_operador, categoria_equipo, valor_hora FROM tpar_tarifa_operador WHERE UPPER(categoria_equipo) LIKE '%TRACTO%'");
          console.log('DDL_OK ext_rows=' + extCnt.rows[0].cnt + ' tarifa=' + JSON.stringify(tar.rows));

          // B. Datafix SUP-20261223-02 (con backup previo y solo grupos libres)
          const dfx = fs.readFileSync('/tmp/dfx_req1273_${stamp}.sql', 'utf8');
          await client.query(dfx);
          const desord = await client.query("SELECT COUNT(*)::int AS cnt FROM (SELECT ra.id_proyecto, COALESCE(ra.id_equipo,0) eq, ra.dia_correlativo, ROW_NUMBER() OVER (PARTITION BY ra.id_proyecto, COALESCE(ra.id_equipo,0) ORDER BY ra.fecha_reporte::date ASC, ra.id_reporte_avance ASC) exp FROM tedp_reporte_avance ra WHERE COALESCE(ra.estado_reporte,'')<>'ANULADO' AND (ra.token_report IS NULL OR ra.token_report NOT LIKE 'FLT-%')) t WHERE t.dia_correlativo <> t.exp");
          console.log('DATAFIX_OK desordenados_restantes=' + desord.rows[0].cnt);

          // C. Sincronización tcfg_backlog y tcfg_releases
          const exBl = await client.query("SELECT id FROM tcfg_backlog WHERE codigo_req = 'REQ-1273'");
          if (exBl.rows.length === 0) {
            await client.query(\`
              INSERT INTO tcfg_backlog (codigo_req, nombre_requerimiento, descripcion, prioridad, fecha_registro, fecha_implementacion, solicitado_por, estado, creado_por)
              VALUES ('REQ-1273', 'Fase 1 Integridad Reports/Correlativos + Fase 2 Multi-Viajes, Madrugada y Traslados RRHH', 'Despliegue certificado en DEV 10/10 PASA (v2.0.64).', 'Alta', CURRENT_DATE, CURRENT_DATE, 'Sergio Gajardo', 'Producción', 'Antigravity')
            \`);
          } else {
            await client.query("UPDATE tcfg_backlog SET estado = 'Producción', fecha_implementacion = CURRENT_DATE, updated_at = NOW() WHERE codigo_req = 'REQ-1273'");
          }
          const exRel = await client.query("SELECT id FROM tcfg_releases WHERE version = '2.0.64'");
          if (exRel.rows.length === 0) {
            await client.query(\`
              INSERT INTO tcfg_releases (version, fecha_release, titulo, requerimientos_asociados)
              VALUES ('2.0.64', CURRENT_DATE, 'Portal Web GSP y Backend API - Integridad Reports + Multi-Viajes Madrugada RRHH (PROD)', $1::jsonb)
            \`, [JSON.stringify(['REQ-1273'])]);
          }
          console.log('GOV_SYNC_OK');
        } finally {
          client.release();
          await pool.end();
        }
      })().catch(e => { console.error('DB_ERR:', e.message); process.exit(1); });
    `;
    const localDdl = path.join(rootDir, `tmp_ddl_req1273_${stamp}.sql`);
    const localDfx = path.join(rootDir, `tmp_dfx_req1273_${stamp}.sql`);
    fs.writeFileSync(localDdl, ddlSql, 'utf8');
    fs.writeFileSync(localDfx, datafixSql, 'utf8');
    fs.writeFileSync(localSqlRunner, runnerCode, 'utf8');

    await ssh.putFile(localDdl, `/tmp/ddl_req1273_${stamp}.sql`);
    await ssh.putFile(localDfx, `/tmp/dfx_req1273_${stamp}.sql`);
    await ssh.putFile(localSqlRunner, remoteSqlRunner);
    fs.unlinkSync(localDdl);
    fs.unlinkSync(localDfx);
    fs.unlinkSync(localSqlRunner);

    const dbRes = await ssh.execCommand(`su - nodeadmin -c "node ${remoteSqlRunner}" && rm -f /tmp/ddl_req1273_${stamp}.sql /tmp/dfx_req1273_${stamp}.sql ${remoteSqlRunner}`);
    console.log(dbRes.stdout.trim());
    if (dbRes.code !== 0) {
      throw new Error('Error migración BD PROD: ' + (dbRes.stderr || dbRes.stdout));
    }

    console.log('\n[3/5] Subiendo backend PROD (/home/nodeadmin/proyectos/lean-services-gsp-prod/)...');
    for (const rel of BACKEND_FILES) {
      const localFile = path.join(rootDir, 'ejecucion/backend_remoto', rel);
      const remoteFile = `/home/nodeadmin/proyectos/lean-services-gsp-prod/${rel}`;
      await ssh.putFile(localFile, remoteFile);
      console.log(`  -> ${rel}`);
    }
    await ssh.execCommand('chown -R nodeadmin:nodeadmin /home/nodeadmin/proyectos/lean-services-gsp-prod/src /home/nodeadmin/proyectos/lean-services-gsp-prod/package.json');
    const jsFiles = BACKEND_FILES.filter(f => f.endsWith('.js')).join(' ');
    const chk = await ssh.execCommand(`su - nodeadmin -c "cd /home/nodeadmin/proyectos/lean-services-gsp-prod && node --check ${jsFiles}"`);
    if (chk.code !== 0) throw new Error('Error node --check en PROD: ' + (chk.stderr || chk.stdout));
    console.log('✓ node --check PROD SUPERADO');

    console.log('\n[4/5] Reiniciando PM2 ID 13 (lean-services-gsp-prod) y verificando estabilidad...');
    const p1 = await ssh.execCommand('su - nodeadmin -c "pm2 restart 13 --update-env && sleep 4 && pm2 jlist | node -e \\"const a=JSON.parse(require(\'fs\').readFileSync(0,\'utf8\'));const p=a.find(x=>x.pm_id===13);console.log(JSON.stringify({id:p.pm_id,status:p.pm2_env.status,pid:p.pid,restarts:p.pm2_env.restart_time,uptime_s:Math.round((Date.now()-p.pm2_env.pm_uptime)/1000),ver:p.pm2_env.version}));\\""');
    console.log('PM2_13_CHECK_1:', p1.stdout.trim());
    const p2 = await ssh.execCommand('sleep 4 && su - nodeadmin -c "pm2 jlist | node -e \\"const a=JSON.parse(require(\'fs\').readFileSync(0,\'utf8\'));const p=a.find(x=>x.pm_id===13);console.log(JSON.stringify({id:p.pm_id,status:p.pm2_env.status,pid:p.pid,restarts:p.pm2_env.restart_time,uptime_s:Math.round((Date.now()-p.pm2_env.pm_uptime)/1000)}));\\""');
    console.log('PM2_13_CHECK_2:', p2.stdout.trim());

    console.log('\n[5/5] Empaquetando y publicando dist_prod en /var/www/html/lg-gsp-prod/...');
    execSync(`tar -czf "${tarLocal}" -C "${localDistProd}" .`);
    await ssh.putFile(tarLocal, `/tmp/dist_prod_req1273_${stamp}.tar.gz`);
    const extRes = await ssh.execCommand(`rm -rf /var/www/html/lg-gsp-prod/* && tar -xzf /tmp/dist_prod_req1273_${stamp}.tar.gz -C /var/www/html/lg-gsp-prod/ && chown -R nginx:nginx /var/www/html/lg-gsp-prod/ && chmod -R 755 /var/www/html/lg-gsp-prod/ && rm -f /tmp/dist_prod_req1273_${stamp}.tar.gz`);
    if (extRes.code !== 0) throw new Error('Error publicando dist_prod: ' + (extRes.stderr || extRes.stdout));
    if (fs.existsSync(tarLocal)) fs.unlinkSync(tarLocal);

    const webCode = (await ssh.execCommand('curl -s -o /dev/null -w "%{http_code}" https://servidor.leanglobal.cl/lg-gsp-prod/')).stdout.trim();
    const bundle = (await ssh.execCommand('grep -o \'assets/index-[^"]*\\.js\' /var/www/html/lg-gsp-prod/index.html')).stdout.trim();
    console.log(`✓ PROD Web=${webCode} Bundle=${bundle}`);
    if (webCode !== '200') throw new Error(`HTTP PROD != 200: ${webCode}`);

    console.log('\n✅ DESPLIEGUE PROD REQ-1273 (v2.0.64) COMPLETADO');
  } finally {
    ssh.dispose();
    if (fs.existsSync(tarLocal)) {
      try { fs.unlinkSync(tarLocal); } catch (_) {}
    }
  }
}

deploy().catch(err => {
  console.error('\n❌ ERROR DEPLOY PROD REQ-1273:', err.message);
  process.exit(1);
});
