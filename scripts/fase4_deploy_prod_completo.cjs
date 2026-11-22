// FASE 4: Respaldo total de PROD (pg_dump + backend + frontend), deploy frontend PROD y verificacion en vivo.
// El deploy de backend + backfill se ejecuta con scripts/fase3_deploy_backend.cjs prod.
const { NodeSSH } = require('../ejecucion/backend_remoto/node_modules/node-ssh');
const fs = require('fs');
const path = require('path');

const mode = process.argv[2]; // 'backup' | 'frontend' | 'verify'
const ssh = new NodeSSH();
const DIST_PROD = path.join(__dirname, '../ejecucion/frontend/dist_prod');

async function run(c, label) {
  const r = await ssh.execCommand(c);
  if (label) console.log(`[${label}] code=${r.code}\n${(r.stdout || '').trim()}${r.stderr ? '\n[stderr] ' + r.stderr.trim() : ''}`);
  return r;
}

(async () => {
  await ssh.connect({
    host: '138.255.103.18',
    username: 'root',
    password: process.env.SSH_PASSWORD || 'lgbl2025.',
    port: 1295
  });

  const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 12);

  if (mode === 'backup') {
    await run(`su - postgres -c "pg_dump -d postgres -n sch_leangsp_prod -f /tmp/prod_schema_backup_${stamp}.sql" && ls -lh /tmp/prod_schema_backup_${stamp}.sql`, '1 pg_dump sch_leangsp_prod');
    await run(`tar -czf /home/nodeadmin/respaldo_frontend_prod_${stamp}.tgz -C /var/www/html lg-gsp-prod && ls -lh /home/nodeadmin/respaldo_frontend_prod_${stamp}.tgz`, '2 respaldo frontend PROD');
  } else if (mode === 'frontend') {
    const idxHtml = fs.readFileSync(path.join(DIST_PROD, 'index.html'), 'utf8');
    if (idxHtml.includes('/lg-gsp-dev/')) {
      throw new Error('BLOQUEADO: dist_prod/index.html apunta a /lg-gsp-dev/');
    }
    if (!idxHtml.includes('/lg-gsp-prod/')) {
      throw new Error('BLOQUEADO: dist_prod/index.html NO contiene /lg-gsp-prod/');
    }
    const bundleMatch = idxHtml.match(/assets\/index-[^"]+\.js/);
    console.log('Verificacion dist_prod OK. Bundle:', bundleMatch ? bundleMatch[0] : 'desconocido');

    // Subir a carpeta staging y swappear limpio para evitar archivos viejos mezclados
    const stageDir = `/tmp/lg-gsp-prod-stage-${stamp}`;
    await run(`rm -rf ${stageDir} && mkdir -p ${stageDir}`, '1 crear staging');
    const ok = await ssh.putDirectory(DIST_PROD, stageDir, { recursive: true, concurrency: 5 });
    if (!ok) throw new Error('Error subiendo dist_prod por SFTP');
    await run(`rm -rf /var/www/html/lg-gsp-prod/* && cp -r ${stageDir}/* /var/www/html/lg-gsp-prod/ && chown -R nginx:nginx /var/www/html/lg-gsp-prod && chmod -R 755 /var/www/html/lg-gsp-prod && rm -rf ${stageDir}`, '2 publicar frontend PROD');
    await run(`grep -o 'assets/index-[^"]*\\.js' /var/www/html/lg-gsp-prod/index.html`, '3 bundle publicado en PROD');
  } else if (mode === 'verify') {
    await run(`curl -s -o /dev/null -w 'HTTP %{http_code}\n' -m 15 https://servidor.leanglobal.cl/lg-gsp-prod/`, '1 URL publica PROD');
    await run(`curl -s -m 15 https://servidor.leanglobal.cl/lg-gsp-prod/ | grep -o 'assets/index-[^"]*\\.js'`, '2 bundle vivo PROD');
    await run(`for u in "/api/auth/roles" "/api/operaciones/its/107" "/api/operaciones/report/contexto/107" "/api/operaciones/report/edp/resumen/107" "/api/proyectos/107/asignaciones/resumen" "/api/proyectos/118/asignaciones/resumen"; do code=$(curl -s -o /dev/null -w '%{http_code}' -m 15 "http://127.0.0.1:3016$u"); echo "$code  $u"; done`, '3 endpoints 3016');
    await run(`curl -s -m 15 http://127.0.0.1:3016/api/proyectos/107/asignaciones/resumen | head -c 400; echo`, '4 resumen P107');
    const sqlChk = `SELECT 'PROD lote 20261121' k, count(*) FROM sch_leangsp_prod.tpry_rel_persona WHERE json_field->'backfill_id_equipo'->>'lote'='20261121' UNION ALL SELECT 'PROD nulos restantes', count(*) FROM sch_leangsp_prod.tpry_rel_persona WHERE id_equipo IS NULL;`;
    await run(`su - postgres -c "psql -d postgres -c \\"${sqlChk}\\""`, '5 BD PROD estado');
    await run(`su - nodeadmin -c "pm2 ls --no-color" | grep -E "lean-services-gsp-prod"`, '6 PM2 ID 13');
    await run(`su - nodeadmin -c "pm2 logs 13 --lines 10 --nostream --err" 2>&1 | tail -10`, '7 logs error PM2 13');
  } else {
    throw new Error('Modo invalido: usar backup | frontend | verify');
  }

  ssh.dispose();
})().catch(e => {
  console.error(e);
  process.exit(1);
});
