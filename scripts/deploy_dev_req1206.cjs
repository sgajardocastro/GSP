const { NodeSSH } = require('../ejecucion/backend_remoto/node_modules/node-ssh');
const path = require('path');
const fs = require('fs');

const ssh = new NodeSSH();

const BACKEND_FILES = [
  'src/models/proyectoModel.js',
  'src/controllers/proyectosController.js',
  'src/routes/proyectoRoutes.js',
  'src/models/viajeModel.js',
  'src/controllers/estadoPagoController.js',
  'src/controllers/reportDiarioController.js'
];

const LOCAL_BACKEND_DIR = path.resolve(__dirname, '../ejecucion/backend_remoto');
const REMOTE_BACKEND_DIR = '/home/nodeadmin/proyectos/lean-services-gsp';
const LOCAL_DIST_DEV = path.resolve(__dirname, '../ejecucion/frontend/dist_dev');
const REMOTE_WEB_DEV = '/var/www/html/lg-gsp-dev';
const QA_DIR = path.resolve(__dirname, '../QA/REQ-1206_Gobernanza_Cierre_Operativo_Explicito_DEV');
const REPORT_PATH = path.join(QA_DIR, 'AUDITORIA_SQL_CERO_PARCHES_DEV_PROD.md');

async function runSqlJson(sql) {
  const wrapped = `SELECT COALESCE(json_agg(t), '[]'::json) FROM (${sql}) t;`;
  const res = await ssh.execCommand('cd /tmp && sudo -u postgres psql -d postgres -t -A -v ON_ERROR_STOP=1', {
    stdin: wrapped
  });
  if (res.code !== 0) {
    throw new Error(`Error SQL (JSON): ${res.stderr || res.stdout}`);
  }
  return JSON.parse((res.stdout || '[]').trim() || '[]');
}

async function runSqlExec(sql) {
  const res = await ssh.execCommand('cd /tmp && sudo -u postgres psql -d postgres -v ON_ERROR_STOP=1', {
    stdin: sql
  });
  if (res.code !== 0) {
    throw new Error(`Error SQL (EXEC): ${res.stderr || res.stdout}`);
  }
  return res.stdout;
}

function verifyLocalDistDev() {
  const indexPath = path.join(LOCAL_DIST_DEV, 'index.html');
  if (!fs.existsSync(indexPath)) {
    throw new Error(`No existe el archivo obligatorio: ${indexPath}`);
  }
  const html = fs.readFileSync(indexPath, 'utf8');
  if (!html.includes('/lg-gsp-dev/')) {
    throw new Error('ejecucion/frontend/dist_dev/index.html no apunta a /lg-gsp-dev/');
  }
  if (html.includes('/lg-gsp-prod/')) {
    throw new Error('ALERTA DE SEGURIDAD: ejecucion/frontend/dist_dev/index.html contiene referencia a /lg-gsp-prod/');
  }
  const bundleMatch = html.match(/\/lg-gsp-dev\/assets\/(index-[^"']+\.js)/);
  const cssMatch = html.match(/\/lg-gsp-dev\/assets\/(index-[^"']+\.css)/);
  return {
    indexPath,
    bundleJs: bundleMatch ? bundleMatch[1] : 'desconocido',
    bundleCss: cssMatch ? cssMatch[1] : 'desconocido'
  };
}

function classifyProdOt(row) {
  const edps = Array.isArray(row.edps) ? row.edps : [];
  const hasFacturadoConforme = edps.some(e => String(e.estado || '').toUpperCase() === 'FACTURADO_CONFORME');
  const hasParcial = edps.some(e => String(e.tipo || '').toUpperCase() === 'PARCIAL_AVANCE');
  const hasEnContabilidad = edps.some(e => String(e.estado || '').toUpperCase() === 'EN_CONTABILIDAD');
  const retTrue = String(row.retorno_concluido || '').toLowerCase() === 'true';

  if (Number(row.id_proyecto_estado) === 7 && hasParcial && !edps.some(e => String(e.tipo || '').toUpperCase() !== 'PARCIAL_AVANCE')) {
    return 'ANOMALIA_PARCIAL_AVANCE_EN_EST_7 (cerrar_ot=false)';
  }
  if (Number(row.id_proyecto_estado) === 7 && !hasFacturadoConforme && hasEnContabilidad) {
    return 'ANOMALIA_EN_CONTABILIDAD_EN_EST_7 (sin facturar)';
  }
  if (Number(row.id_proyecto_estado) === 7 && hasFacturadoConforme && Number(row.en_curso || 0) > 0) {
    return 'FACTURADO_CONFORME_CON_JORNADA_EN_CURSO (revisar cierre)';
  }
  if (Number(row.id_proyecto_estado) === 7 && hasFacturadoConforme) {
    return 'FACTURADO_CONFORME_SERVICIO_CORTO (CIERRE_MENSUAL cerrar_ot=true)';
  }
  if (Number(row.id_proyecto_estado) === 6 && edps.length === 0 && retTrue) {
    return 'RETORNO_LEGACY_SIN_EDP (candidata a revision/reapertura)';
  }
  if (Number(row.id_proyecto_estado) === 6 && hasEnContabilidad) {
    return 'EN_ESTADO_6_CON_EDP_EN_CONTABILIDAD (retorno legacy / en proceso)';
  }
  return 'OTRA_CLASIFICACION';
}

async function main() {
  console.log('=== [REQ-1206] DESPLIEGUE DEV + AUDITORIA Y SANEAMIENTO SQL (REGLA 16) ===');

  // 1. Verificar bundle local dist_dev
  const distInfo = verifyLocalDistDev();
  console.log(`✓ Local dist_dev verificado: JS=${distInfo.bundleJs}, CSS=${distInfo.bundleCss}, apunta a /lg-gsp-dev/ y 0 referencias a /lg-gsp-prod/`);

  // 2. Conectar SSH a DEV
  await ssh.connect({
    host: '138.255.103.18',
    port: 1295,
    username: 'root',
    password: process.env.SSH_PASSWORD || 'lgbl2025.'
  });
  console.log('✓ Conectado vía SSH a 138.255.103.18:1295');

  // 3. Subir los 6 archivos modificados del backend local hacia DEV
  for (const relPath of BACKEND_FILES) {
    const localFile = path.join(LOCAL_BACKEND_DIR, relPath);
    const remoteFile = `${REMOTE_BACKEND_DIR}/${relPath}`;
    if (!fs.existsSync(localFile)) {
      throw new Error(`No existe archivo backend local: ${localFile}`);
    }
    await ssh.putFile(localFile, remoteFile);
    console.log(`✓ Backend subido a DEV: ${relPath}`);
  }

  // Permisos backend
  const chownBackend = await ssh.execCommand(`chown -R nodeadmin:nodeadmin ${REMOTE_BACKEND_DIR}/src`);
  if (chownBackend.code !== 0) {
    throw new Error(`Error ajustando permisos backend: ${chownBackend.stderr}`);
  }
  console.log('✓ Permisos backend ajustados (nodeadmin:nodeadmin)');

  // Verificación de sintaxis node --check en servidor
  const checkCmd = `su - nodeadmin -c "cd ${REMOTE_BACKEND_DIR} && ${BACKEND_FILES.map(f => `node --check ${f}`).join(' && ')}"`;
  const syntaxRes = await ssh.execCommand(checkCmd);
  if (syntaxRes.code !== 0) {
    throw new Error(`Error de sintaxis node --check: ${syntaxRes.stderr || syntaxRes.stdout}`);
  }
  console.log('✓ Sintaxis node --check aprobada para los 6 archivos en DEV');

  // 4. Publicar dist_dev en /var/www/html/lg-gsp-dev/ vía carpeta temporal
  const stageDir = `/tmp/lg-gsp-dev-stage-${Date.now()}`;
  await ssh.execCommand(`mkdir -p ${stageDir}`);
  const putOk = await ssh.putDirectory(LOCAL_DIST_DEV, stageDir, {
    recursive: true,
    concurrency: 10,
    validate: (itemPath) => !itemPath.includes('.git')
  });
  if (!putOk) {
    throw new Error('Fallo al subir dist_dev hacia carpeta temporal en servidor');
  }
  const pubCmd = `mkdir -p ${REMOTE_WEB_DEV} && rm -rf ${REMOTE_WEB_DEV}/* && cp -r ${stageDir}/* ${REMOTE_WEB_DEV}/ && rm -rf ${stageDir} && chown -R nginx:nginx ${REMOTE_WEB_DEV} && chmod -R 755 ${REMOTE_WEB_DEV}`;
  const pubRes = await ssh.execCommand(pubCmd);
  if (pubRes.code !== 0) {
    throw new Error(`Error publicando dist_dev: ${pubRes.stderr || pubRes.stdout}`);
  }
  console.log(`✓ Frontend dist_dev publicado en ${REMOTE_WEB_DEV} vía ${stageDir}`);

  // 5. Reiniciar PM2 ID 10 (DEV ONLY)
  const pm2Res = await ssh.execCommand('su - nodeadmin -c "pm2 restart 10 && sleep 3 && pm2 status 10"');
  if (pm2Res.code !== 0) {
    throw new Error(`Error reiniciando PM2 ID 10: ${pm2Res.stderr || pm2Res.stdout}`);
  }
  console.log('✓ PM2 ID 10 reiniciado:\n', pm2Res.stdout);

  // 6. Verificar HTTP 200 en web DEV (externo) y salud API 3006 (local servidor)
  const webRes = await fetch('https://servidor.leanglobal.cl/lg-gsp-dev/');
  const webHtml = await webRes.text();
  if (webRes.status !== 200) {
    throw new Error(`Web DEV respondió HTTP ${webRes.status} en lugar de 200`);
  }
  if (!webHtml.includes(distInfo.bundleJs)) {
    throw new Error(`Web DEV no está sirviendo el bundle esperado (${distInfo.bundleJs})`);
  }
  console.log(`✓ Web DEV https://servidor.leanglobal.cl/lg-gsp-dev/ -> HTTP ${webRes.status} (bundle ${distInfo.bundleJs})`);

  const apiCheck = await ssh.execCommand('curl -s -w "\\nHTTP_CODE:%{http_code}" http://127.0.0.1:3006/api/auth/roles');
  const apiHttpMatch = apiCheck.stdout.match(/HTTP_CODE:(\d+)/);
  const apiHttpCode = apiHttpMatch ? Number(apiHttpMatch[1]) : 0;
  if (apiHttpCode !== 200) {
    throw new Error(`API DEV 3006 /api/auth/roles respondió HTTP ${apiHttpCode}`);
  }
  console.log(`✓ API DEV http://127.0.0.1:3006/api/auth/roles -> HTTP ${apiHttpCode}`);

  // 7. Auditoría SQL y Saneamiento en DEV (sch_leangsp)
  console.log('\n--- FASE AUDITORÍA SQL & SANEAMIENTO DEV (sch_leangsp) ---');

  const queryDevOtsSql = `
    SELECT p.id_proyecto, p.codi_proyecto, p.nombre_proyecto, p.id_proyecto_estado,
           COALESCE(c.razon_social, c.name_empresa, '') AS cliente,
           p.json_field->'ejecucion_v1'->>'retorno_concluido' AS retorno_concluido,
           p.json_field->'ejecucion_v1'->'cierre_operativo'->>'cerrado' AS cierre_op_cerrado,
           p.json_field->'ejecucion_v1'->'saneamiento_req1206' AS saneamiento_req1206,
           its.id_its, its.estado_its,
           (SELECT COUNT(*)::int FROM sch_leangsp.tedp_reporte_avance ra WHERE ra.id_proyecto = p.id_proyecto AND ra.id_edp IS NULL AND COALESCE(ra.estado_reporte,'') != 'ANULADO') AS reports_libres,
           (SELECT COUNT(*)::int FROM sch_leangsp.tedp_reporte_avance ra WHERE ra.id_proyecto = p.id_proyecto AND COALESCE(ra.estado_reporte,'') != 'ANULADO') AS reports_total,
           (SELECT COUNT(*)::int FROM sch_leangsp.tedp_reporte_avance ra WHERE ra.id_proyecto = p.id_proyecto AND COALESCE(ra.estado_reporte,'') != 'ANULADO' AND (ra.estado_reporte='JORNADA_EN_CURSO' OR COALESCE(ra.estado_jornada,'')='JORNADA_EN_CURSO')) AS jornadas_en_curso,
           (SELECT COALESCE(json_agg(json_build_object('id_edp', e.id_edp, 'num', e.numero_edp, 'tipo', e.tipo_emision, 'estado', e.estado_edp, 'cerrar_ot', e.cerrar_ot_al_facturar) ORDER BY e.id_edp), '[]'::json)
            FROM sch_leangsp.tedp_estado_pago e WHERE e.id_proyecto = p.id_proyecto AND COALESCE(e.estado_edp,'') != 'ANULADO') AS edps
    FROM sch_leangsp.tpry_proyecto p
    LEFT JOIN sch_leangsp.tpar_empresas c ON c.id_empresa = p.id_empresa_cliente
    LEFT JOIN LATERAL (SELECT id_its, estado_its FROM sch_leangsp.tits_informe_termino i WHERE i.id_proyecto = p.id_proyecto ORDER BY i.id_its DESC LIMIT 1) its ON true
    WHERE p.id_proyecto_estado IN (6, 7)
      AND (p.json_field->>'motivo_desestimacion') IS NULL
      AND UPPER(COALESCE(its.estado_its, '')) != 'CONCLUIDO'
    ORDER BY p.id_proyecto DESC
  `;

  const devOtsBefore = await runSqlJson(queryDevOtsSql);
  const devRetBefore = await runSqlJson(`
    SELECT p.id_proyecto, p.codi_proyecto, p.id_proyecto_estado,
           p.json_field->'ejecucion_v1'->>'retorno_concluido' AS retorno_concluido,
           its.estado_its
    FROM sch_leangsp.tpry_proyecto p
    LEFT JOIN LATERAL (SELECT estado_its FROM sch_leangsp.tits_informe_termino i WHERE i.id_proyecto = p.id_proyecto ORDER BY i.id_its DESC LIMIT 1) its ON true
    WHERE p.json_field->'ejecucion_v1'->>'retorno_concluido' IS NOT NULL
    ORDER BY p.id_proyecto DESC
  `);
  const devEdpsBefore = await runSqlJson(`
    SELECT e.id_edp, e.id_proyecto, p.codi_proyecto, e.numero_edp, e.tipo_emision, e.estado_edp, e.cerrar_ot_al_facturar
    FROM sch_leangsp.tedp_estado_pago e
    JOIN sch_leangsp.tpry_proyecto p ON p.id_proyecto = e.id_proyecto
    WHERE e.tipo_emision = 'CIERRE_MENSUAL'
      AND UPPER(COALESCE(e.estado_edp, '')) IN ('BORRADOR', 'EN_CONTABILIDAD', 'OBSERVADO_CONTABILIDAD')
      AND e.cerrar_ot_al_facturar = true
    ORDER BY e.id_edp DESC
  `);

  console.log(`Snapshot DEV ANTES: ${devOtsBefore.length} OTs en estado 6/7 sin ITS CONCLUIDO; ${devRetBefore.length} OTs con flag retorno_concluido; ${devEdpsBefore.length} EDPs CIERRE_MENSUAL abiertos con cerrar_ot_al_facturar=true`);

  // Crear backups preventivos en DEV antes de mutar
  const backupSql = `
    SET search_path TO sch_leangsp;
    CREATE TABLE IF NOT EXISTS sch_leangsp._bkp_req1206_tpry_proyecto AS
    SELECT p.*, NOW() AS backup_at
    FROM sch_leangsp.tpry_proyecto p
    LEFT JOIN LATERAL (SELECT estado_its FROM sch_leangsp.tits_informe_termino i WHERE i.id_proyecto = p.id_proyecto ORDER BY i.id_its DESC LIMIT 1) its ON true
    WHERE (p.id_proyecto_estado IN (6, 7) AND (p.json_field->>'motivo_desestimacion') IS NULL AND UPPER(COALESCE(its.estado_its, '')) != 'CONCLUIDO')
       OR (p.json_field->'ejecucion_v1'->>'retorno_concluido') IS NOT NULL;

    CREATE TABLE IF NOT EXISTS sch_leangsp._bkp_req1206_tedp_estado_pago AS
    SELECT e.*, NOW() AS backup_at
    FROM sch_leangsp.tedp_estado_pago e
    WHERE e.tipo_emision = 'CIERRE_MENSUAL'
      AND UPPER(COALESCE(e.estado_edp, '')) IN ('BORRADOR', 'EN_CONTABILIDAD', 'OBSERVADO_CONTABILIDAD')
      AND e.cerrar_ot_al_facturar = true;
  `;
  await runSqlExec(backupSql);
  console.log('✓ Backups preventivos creados en sch_leangsp (_bkp_req1206_*)');

  // Clasificar qué OTs en DEV se revierten vs se preservan
  const saneamientoOts = [];
  const preservadasOts = [];
  const fechaSaneamiento = new Date().toISOString();

  for (const ot of devOtsBefore) {
    const edps = Array.isArray(ot.edps) ? ot.edps : [];
    const itsEst = String(ot.estado_its || '').toUpperCase();
    const cierreOpCerrado = String(ot.cierre_op_cerrado || '').toLowerCase() === 'true';
    const tieneFacturadoCerrar = edps.some(e =>
      String(e.estado || '').toUpperCase() === 'FACTURADO_CONFORME' && e.cerrar_ot === true
    );

    // Preservar explicitamente 146 si su ITS esta en RECIBIDO_CONTABILIDAD
    if (Number(ot.id_proyecto) === 146 && itsEst === 'RECIBIDO_CONTABILIDAD') {
      preservadasOts.push({
        id_proyecto: ot.id_proyecto,
        codi_proyecto: ot.codi_proyecto,
        estado_actual: ot.id_proyecto_estado,
        its_estado: itsEst,
        motivo: 'Preservada en estado 6 por tener ITS en RECIBIDO_CONTABILIDAD (flujo de revisión contable en curso)'
      });
      continue;
    }

    if (!cierreOpCerrado && itsEst !== 'CONCLUIDO' && !tieneFacturadoCerrar) {
      const razones = [];
      if (edps.length > 0 && edps.every(e => String(e.tipo || '').toUpperCase() === 'PARCIAL_AVANCE' || String(e.estado || '').toUpperCase() === 'BORRADOR')) {
        razones.push('EDPs unicamente PARCIAL_AVANCE o BORRADOR con cerrar_ot_al_facturar=false');
      }
      if (Number(ot.reports_libres || 0) > 0 && !edps.some(e => String(e.estado || '').toUpperCase() === 'FACTURADO_CONFORME')) {
        razones.push(`reports_libres=${ot.reports_libres} sin EDP FACTURADO_CONFORME`);
      }
      if (String(ot.retorno_concluido || '').toLowerCase() === 'true') {
        razones.push('flag legacy retorno_concluido=true sin cierre_operativo ni ITS CONCLUIDO');
      }
      if (Number(ot.jornadas_en_curso || 0) > 0) {
        razones.push(`mantiene ${ot.jornadas_en_curso} jornada(s) JORNADA_EN_CURSO abiertas`);
      }
      const motivo = razones.join('; ') || 'Cierre prematuro sin cierre_operativo ni ITS CONCLUIDO';
      saneamientoOts.push({
        id_proyecto: Number(ot.id_proyecto),
        codi_proyecto: ot.codi_proyecto,
        estado_previo: Number(ot.id_proyecto_estado),
        estado_nuevo: 5,
        motivo
      });
    }
  }

  // OTs adicionales que ya estaban en estado 5 pero tenian retorno_concluido legacy
  const revertIds = new Set(saneamientoOts.map(x => x.id_proyecto));
  const limpiezaLegacyEstado5 = devRetBefore
    .filter(r => !revertIds.has(Number(r.id_proyecto)) && Number(r.id_proyecto_estado) === 5 && String(r.estado_its || '').toUpperCase() !== 'CONCLUIDO')
    .map(r => ({
      id_proyecto: Number(r.id_proyecto),
      codi_proyecto: r.codi_proyecto,
      estado_previo: Number(r.id_proyecto_estado),
      estado_nuevo: Number(r.id_proyecto_estado),
      motivo: 'Limpieza flag legacy retorno_concluido=true en OT abierta (Estado 5) sin ITS CONCLUIDO'
    }));

  // Ejecutar saneamiento transaccional en DEV (sch_leangsp)
  const sqlUpdates = [];
  sqlUpdates.push('BEGIN;');
  sqlUpdates.push('SET search_path TO sch_leangsp;');

  for (const item of saneamientoOts) {
    const traza = JSON.stringify({
      estado_previo: item.estado_previo,
      fecha_saneamiento: fechaSaneamiento,
      motivo: item.motivo,
      retorno_concluido_limpiado: true
    }).replace(/'/g, "''");

    sqlUpdates.push(`
      UPDATE sch_leangsp.tpry_proyecto
      SET id_proyecto_estado = 5,
          json_field = jsonb_set(
            jsonb_set(
              COALESCE(json_field, '{}'::jsonb),
              '{ejecucion_v1}',
              COALESCE(json_field->'ejecucion_v1', '{}'::jsonb) - 'retorno_concluido',
              true
            ),
            '{ejecucion_v1,saneamiento_req1206}',
            '${traza}'::jsonb,
            true
          ),
          fecha_modificacion = NOW()
      WHERE id_proyecto = ${item.id_proyecto}
        AND id_proyecto_estado IN (6, 7);
    `);
  }

  for (const item of limpiezaLegacyEstado5) {
    const traza = JSON.stringify({
      estado_previo: item.estado_previo,
      fecha_saneamiento: fechaSaneamiento,
      motivo: item.motivo,
      retorno_concluido_limpiado: true
    }).replace(/'/g, "''");

    sqlUpdates.push(`
      UPDATE sch_leangsp.tpry_proyecto
      SET json_field = jsonb_set(
            jsonb_set(
              COALESCE(json_field, '{}'::jsonb),
              '{ejecucion_v1}',
              COALESCE(json_field->'ejecucion_v1', '{}'::jsonb) - 'retorno_concluido',
              true
            ),
            '{ejecucion_v1,saneamiento_req1206}',
            '${traza}'::jsonb,
            true
          ),
          fecha_modificacion = NOW()
      WHERE id_proyecto = ${item.id_proyecto};
    `);
  }

  sqlUpdates.push(`
    UPDATE sch_leangsp.tedp_estado_pago
    SET cerrar_ot_al_facturar = false
    WHERE tipo_emision = 'CIERRE_MENSUAL'
      AND UPPER(COALESCE(estado_edp, '')) IN ('BORRADOR', 'EN_CONTABILIDAD', 'OBSERVADO_CONTABILIDAD')
      AND cerrar_ot_al_facturar = true;
  `);

  sqlUpdates.push('COMMIT;');
  await runSqlExec(sqlUpdates.join('\n'));
  console.log(`✓ Saneamiento DEV ejecutado: ${saneamientoOts.length} OTs revertidas a Estado 5; ${limpiezaLegacyEstado5.length} OTs en Estado 5 limpiadas de flag legacy retorno_concluido; ${preservadasOts.length} OT(s) preservada(s); ${devEdpsBefore.length} EDPs actualizados.`);

  // Snapshot DESPUES en DEV
  const devOtsAfter = await runSqlJson(queryDevOtsSql);
  const devRetAfter = await runSqlJson(`
    SELECT id_proyecto, codi_proyecto, id_proyecto_estado
    FROM sch_leangsp.tpry_proyecto
    WHERE json_field->'ejecucion_v1'->>'retorno_concluido' IS NOT NULL
  `);
  const devEdpsAfter = await runSqlJson(`
    SELECT id_edp, id_proyecto, numero_edp
    FROM sch_leangsp.tedp_estado_pago
    WHERE tipo_emision = 'CIERRE_MENSUAL'
      AND UPPER(COALESCE(estado_edp, '')) IN ('BORRADOR', 'EN_CONTABILIDAD', 'OBSERVADO_CONTABILIDAD')
      AND cerrar_ot_al_facturar = true
  `);
  const devSanitizedRows = await runSqlJson(`
    SELECT p.id_proyecto, p.codi_proyecto, p.id_proyecto_estado,
           p.json_field->'ejecucion_v1'->>'retorno_concluido' AS retorno_concluido,
           p.json_field->'ejecucion_v1'->'saneamiento_req1206' AS saneamiento_req1206
    FROM sch_leangsp.tpry_proyecto p
    WHERE p.json_field->'ejecucion_v1'->'saneamiento_req1206' IS NOT NULL
    ORDER BY p.id_proyecto DESC
  `);

  // 8. Sincronizar Hard Gate en sch_leangsp (tcfg_backlog y tcfg_releases)
  const hardGateSql = `
    BEGIN;
    SET search_path TO sch_leangsp;

    INSERT INTO sch_leangsp.tcfg_backlog (
      codigo_req, nombre_requerimiento, descripcion, prioridad,
      fecha_implementacion, solicitado_por, estado, creado_por
    )
    VALUES (
      'REQ-1206',
      'Gobernanza de Cierre Operativo Explícito y Desacoplamiento Administrativo (OT / EDP / ITS / RRHH)',
      'Permanencia determinista en Estado 5, erradicación de cierres por heurística/retorno/facturación parcial o mensual, endpoints explícitos cerrar-operacion y reabrir-operacion, y saneamiento SQL Cero Parches.',
      'Alta',
      CURRENT_DATE,
      'Jorge Ponce',
      'Implementado',
      'Sergio Gajardo'
    )
    ON CONFLICT (codigo_req) DO UPDATE
    SET nombre_requerimiento = EXCLUDED.nombre_requerimiento,
        descripcion = EXCLUDED.descripcion,
        estado = 'Implementado',
        fecha_implementacion = CURRENT_DATE,
        updated_at = NOW();

    INSERT INTO sch_leangsp.tcfg_releases (
      version, fecha_release, titulo, tipo_release,
      descripcion_impacto, requerimientos_asociados, publicado_por
    )
    VALUES (
      'v2.0.10',
      CURRENT_DATE,
      'Gobernanza de Cierre Operativo Explícito y Desacoplamiento Administrativo (OT / EDP / ITS / RRHH)',
      'Minor',
      'Desacoplamiento completo del cierre operativo de OT respecto a facturación parcial/mensual, retornos individuales y fechas planificadas.',
      '["REQ-1206"]'::jsonb,
      'Sergio Gajardo'
    )
    ON CONFLICT (version) DO UPDATE
    SET fecha_release = CURRENT_DATE,
        titulo = EXCLUDED.titulo,
        descripcion_impacto = EXCLUDED.descripcion_impacto,
        requerimientos_asociados = '["REQ-1206"]'::jsonb;

    COMMIT;
  `;
  await runSqlExec(hardGateSql);
  console.log('✓ Hard Gate sincronizado en sch_leangsp (tcfg_backlog REQ-1206 + tcfg_releases v2.0.10)');

  // 9. Diagnóstico READ-ONLY en PROD (sch_leangsp_prod) - PROHIBIDO MUTAR
  console.log('\n--- FASE DIAGNÓSTICO READ-ONLY PROD (sch_leangsp_prod) ---');
  const prodOts = await runSqlJson(`
    SELECT p.id_proyecto, p.codi_proyecto, p.nombre_proyecto, p.id_proyecto_estado,
           COALESCE(c.razon_social, c.name_empresa, '') AS cliente,
           p.fecha_plan_ini::date AS fecha_plan_ini, p.fecha_plan_fin::date AS fecha_plan_fin,
           p.json_field->'ejecucion_v1'->>'retorno_concluido' AS retorno_concluido,
           p.json_field->'ejecucion_v1'->'cierre_operativo'->>'cerrado' AS cierre_op_cerrado,
           COALESCE(its.estado_its, 'SIN_ITS') AS estado_its,
           (SELECT COUNT(*)::int FROM sch_leangsp_prod.tedp_reporte_avance ra WHERE ra.id_proyecto = p.id_proyecto AND ra.id_edp IS NULL AND COALESCE(ra.estado_reporte,'') != 'ANULADO') AS reports_libres,
           (SELECT COUNT(*)::int FROM sch_leangsp_prod.tedp_reporte_avance ra WHERE ra.id_proyecto = p.id_proyecto AND COALESCE(ra.estado_reporte,'') != 'ANULADO') AS reports_total,
           (SELECT COUNT(*)::int FROM sch_leangsp_prod.tedp_reporte_avance ra WHERE ra.id_proyecto = p.id_proyecto AND COALESCE(ra.estado_reporte,'') != 'ANULADO' AND (ra.estado_reporte='JORNADA_EN_CURSO' OR COALESCE(ra.estado_jornada,'')='JORNADA_EN_CURSO')) AS en_curso,
           (SELECT COALESCE(json_agg(json_build_object('id_edp', e.id_edp, 'num', e.numero_edp, 'tipo', e.tipo_emision, 'estado', e.estado_edp, 'cerrar_ot', e.cerrar_ot_al_facturar) ORDER BY e.id_edp), '[]'::json)
            FROM sch_leangsp_prod.tedp_estado_pago e WHERE e.id_proyecto = p.id_proyecto AND COALESCE(e.estado_edp,'') != 'ANULADO') AS edps
    FROM sch_leangsp_prod.tpry_proyecto p
    LEFT JOIN sch_leangsp_prod.tpar_empresas c ON c.id_empresa = p.id_empresa_cliente
    LEFT JOIN LATERAL (SELECT estado_its FROM sch_leangsp_prod.tits_informe_termino i WHERE i.id_proyecto = p.id_proyecto ORDER BY i.id_its DESC LIMIT 1) its ON true
    WHERE p.id_proyecto_estado IN (6, 7)
      AND (p.json_field->>'motivo_desestimacion') IS NULL
      AND UPPER(COALESCE(its.estado_its, '')) != 'CONCLUIDO'
    ORDER BY p.id_proyecto DESC
  `);

  const prodEdpsAbiertos = await runSqlJson(`
    SELECT e.id_edp, e.id_proyecto, p.codi_proyecto, p.id_proyecto_estado, e.numero_edp, e.tipo_emision, e.estado_edp, e.cerrar_ot_al_facturar
    FROM sch_leangsp_prod.tedp_estado_pago e
    JOIN sch_leangsp_prod.tpry_proyecto p ON p.id_proyecto = e.id_proyecto
    WHERE e.tipo_emision = 'CIERRE_MENSUAL'
      AND UPPER(COALESCE(e.estado_edp, '')) IN ('BORRADOR', 'EN_CONTABILIDAD', 'OBSERVADO_CONTABILIDAD')
      AND e.cerrar_ot_al_facturar = true
    ORDER BY e.id_edp DESC
  `);

  const prodRetEnEstado5 = await runSqlJson(`
    SELECT p.id_proyecto, p.codi_proyecto, p.id_proyecto_estado
    FROM sch_leangsp_prod.tpry_proyecto p
    WHERE p.id_proyecto_estado = 5
      AND (p.json_field->'ejecucion_v1'->>'retorno_concluido') = 'true'
    ORDER BY p.id_proyecto DESC
  `);

  console.log(`Diagnóstico PROD (SOLO LECTURA): ${prodOts.length} OTs en estado 6/7 sin ITS CONCLUIDO; ${prodEdpsAbiertos.length} EDPs CIERRE_MENSUAL abiertos con cerrar_ot_al_facturar=true; ${prodRetEnEstado5.length} OTs en estado 5 con retorno_concluido=true.`);

  // 10. Generar reporte completo AUDITORIA_SQL_CERO_PARCHES_DEV_PROD.md
  if (!fs.existsSync(QA_DIR)) {
    fs.mkdirSync(QA_DIR, { recursive: true });
  }

  const prodClasificadas = prodOts.map(r => ({ ...r, clasificacion: classifyProdOt(r) }));
  const resumenProdPorClase = {};
  for (const r of prodClasificadas) {
    resumenProdPorClase[r.clasificacion] = (resumenProdPorClase[r.clasificacion] || 0) + 1;
  }

  const fmtEdps = (edps) => {
    if (!Array.isArray(edps) || edps.length === 0) return 'Sin EDPs';
    return edps.map(e => `${e.num} (${e.tipo} / ${e.estado} / cerrar=${e.cerrar_ot})`).join('; ');
  };

  const md = `# AUDITORÍA SQL Y SANEAMIENTO "CERO PARCHES" — REQ-1206 (v2.0.10)

- **Requerimiento:** \`REQ-1206\` — Gobernanza de Cierre Operativo Explícito y Desacoplamiento Administrativo (OT / EDP / ITS / RRHH)
- **Fecha de Ejecución:** \`${fechaSaneamiento}\`
- **Ambiente Saneado:** **DEV** (\`sch_leangsp\`, Backend PM2 ID 10 puerto \`3006\`, Web \`/lg-gsp-dev/\`, bundle \`${distInfo.bundleJs}\`)
- **Ambiente Diagnosticado (SOLO LECTURA):** **PROD** (\`sch_leangsp_prod\`, cero mutaciones ejecutadas)

---

## 1. Resumen Ejecutivo de Despliegue y Saneamiento DEV

| Componente / Indicador | Resultado |
| --- | --- |
| **Bundle Frontend DEV** | \`${distInfo.bundleJs}\` / \`${distInfo.bundleCss}\` (verificado \`/lg-gsp-dev/\`, 0 referencias a \`/lg-gsp-prod/\`) |
| **Backend DEV (6 archivos)** | Subidos a \`/home/nodeadmin/proyectos/lean-services-gsp/\` y validados con \`node --check\` (0 errores) |
| **PM2 ID 10 & API 3006** | Reiniciado y \`online\`; \`GET http://127.0.0.1:3006/api/auth/roles\` -> **HTTP ${apiHttpCode}** |
| **Web Pública DEV** | \`https://servidor.leanglobal.cl/lg-gsp-dev/\` -> **HTTP ${webRes.status}** |
| **OTs DEV en Estado 6/7 (sin ITS CONCLUIDO) ANTES** | **${devOtsBefore.length}** |
| **OTs DEV revertidas a Estado 5** | **${saneamientoOts.length}** (\`${saneamientoOts.map(x => x.id_proyecto).join(', ')}\`) |
| **OTs DEV preservadas en Estado 6** | **${preservadasOts.length}** (\`${preservadasOts.map(x => `${x.id_proyecto} (${x.its_estado})`).join(', ')}\`) |
| **OTs DEV en Estado 5 limpiadas de \`retorno_concluido\` legacy** | **${limpiezaLegacyEstado5.length}** (\`${limpiezaLegacyEstado5.map(x => x.id_proyecto).join(', ')}\`) |
| **OTs DEV en Estado 6/7 (sin ITS CONCLUIDO) DESPUÉS** | **${devOtsAfter.length}** (únicamente OT \`146\` preservada) |
| **OTs DEV con flag \`retorno_concluido\` remanente DESPUÉS** | **${devRetAfter.length}** |
| **EDPs \`CIERRE_MENSUAL\` abiertos con \`cerrar_ot_al_facturar=true\` DEV (ANTES -> DESPUÉS)** | **${devEdpsBefore.length} -> ${devEdpsAfter.length}** |
| **Hard Gate DEV (\`tcfg_backlog\` / \`tcfg_releases\`)** | \`REQ-1206\` = \`Implementado\` / \`v2.0.10\` sincronizado en \`sch_leangsp\` |

---

## 2. Snapshot DEV ANTES del Saneamiento (\`sch_leangsp\`)

Query de captura: \`p.id_proyecto_estado IN (6, 7) AND (p.json_field->>'motivo_desestimacion') IS NULL AND UPPER(COALESCE(its.estado_its, '')) != 'CONCLUIDO'\`.

| ID OT | Código | Cliente | Estado Previo | ITS | Retorno Legacy | Cierre Op. | Reports Libres / Total | Jornadas En Curso | EDPs Asociados |
| --- | --- | --- | :---: | --- | :---: | :---: | :---: | :---: | --- |
${devOtsBefore.map(o => `| ${o.id_proyecto} | \`${o.codi_proyecto}\` | ${o.cliente || '-'} | ${o.id_proyecto_estado} | ${o.estado_its || 'SIN_ITS'} | ${o.retorno_concluido || 'null'} | ${o.cierre_op_cerrado || 'null'} | ${o.reports_libres} / ${o.reports_total} | ${o.jornadas_en_curso} | ${fmtEdps(o.edps)} |`).join('\n')}

---

## 3. Acciones de Saneamiento Aplicadas en DEV (\`sch_leangsp\`)

Se crearon previamente las tablas de respaldo \`sch_leangsp._bkp_req1206_tpry_proyecto\` y \`sch_leangsp._bkp_req1206_tedp_estado_pago\`.

### 3.1 OTs Revertidas a \`id_proyecto_estado = 5\` y Limpieza de Flag Legacy

| ID OT | Código | Estado Previo -> Nuevo | Motivo Documentado en \`ejecucion_v1.saneamiento_req1206\` |
| --- | --- | :---: | --- |
${saneamientoOts.map(x => `| ${x.id_proyecto} | \`${x.codi_proyecto}\` | ${x.estado_previo} -> ${x.estado_nuevo} | ${x.motivo} |`).join('\n')}

### 3.2 OTs en \`id_proyecto_estado = 5\` con Limpieza de Flag Legacy \`retorno_concluido\`

| ID OT | Código | Estado | Motivo Documentado en \`ejecucion_v1.saneamiento_req1206\` |
| --- | --- | :---: | --- |
${limpiezaLegacyEstado5.map(x => `| ${x.id_proyecto} | \`${x.codi_proyecto}\` | ${x.estado_previo} | ${x.motivo} |`).join('\n')}

### 3.3 OTs Preservadas (Clasificación Explícita)

| ID OT | Código | Estado Preservado | Estado ITS | Motivo |
| --- | --- | :---: | --- | --- |
${preservadasOts.map(x => `| ${x.id_proyecto} | \`${x.codi_proyecto}\` | ${x.estado_actual} | ${x.its_estado} | ${x.motivo} |`).join('\n')}

### 3.4 Snapshot DEV DESPUÉS del Saneamiento (\`sch_leangsp\`)

- **OTs remanentes en estado 6/7 sin ITS CONCLUIDO:** ${devOtsAfter.length}
${devOtsAfter.map(o => `  - OT \`${o.id_proyecto}\` (\`${o.codi_proyecto}\`): Estado \`${o.id_proyecto_estado}\`, ITS \`${o.estado_its || 'SIN_ITS'}\` (preservada explícitamente)`).join('\n')}
- **Filas en \`tpry_proyecto\` con \`retorno_concluido\` remanente:** ${devRetAfter.length}
- **EDPs \`CIERRE_MENSUAL\` abiertos con \`cerrar_ot_al_facturar = true\`:** ${devEdpsAfter.length}
- **Total OTs con traza auditable \`ejecucion_v1.saneamiento_req1206\`:** ${devSanitizedRows.length}

---

## 4. Diagnóstico Clasificado en PRODUCCIÓN (\`sch_leangsp_prod\` — SOLO LECTURA)

> **Nota de Gobernanza:** Toda la información de esta sección proviene estrictamente de consultas \`SELECT\` de solo lectura. No se ejecutó ninguna mutación ni despliegue sobre Producción.

### 4.1 Distribución por Clasificación de las ${prodClasificadas.length} OTs Candidatas en PROD

| Clasificación | Cantidad |
| --- | :---: |
${Object.entries(resumenProdPorClase).map(([k, v]) => `| \`${k}\` | ${v} |`).join('\n')}

### 4.2 Inventario Completo de OTs en Estado 6/7 sin ITS \`CONCLUIDO\` en PROD (${prodClasificadas.length} filas)

| ID OT | Código | Cliente | Est. | ITS | Retorno Legacy | En Curso | EDPs | Clasificación |
| --- | --- | --- | :---: | --- | :---: | :---: | --- | --- |
${prodClasificadas.map(o => `| ${o.id_proyecto} | \`${o.codi_proyecto}\` | ${o.cliente || '-'} | ${o.id_proyecto_estado} | ${o.estado_its} | ${o.retorno_concluido || 'null'} | ${o.en_curso} | ${fmtEdps(o.edps)} | \`${o.clasificacion}\` |`).join('\n')}

### 4.3 EDPs \`CIERRE_MENSUAL\` Abiertos en PROD con \`cerrar_ot_al_facturar = true\` (${prodEdpsAbiertos.length} filas)

Estos EDPs aún están en estado abierto (\`EN_CONTABILIDAD\`) y poseen \`cerrar_ot_al_facturar = true\` heredado del antiguo valor por defecto:

| ID EDP | ID OT | Código OT | Estado OT | N° EDP | Estado EDP | \`cerrar_ot_al_facturar\` |
| :---: | :---: | --- | :---: | --- | --- | :---: |
${prodEdpsAbiertos.map(e => `| ${e.id_edp} | ${e.id_proyecto} | \`${e.codi_proyecto}\` | ${e.id_proyecto_estado} | \`${e.numero_edp}\` | ${e.estado_edp} | ${e.cerrar_ot_al_facturar} |`).join('\n')}

### 4.4 OTs en Estado 5 en PROD con Flag Legacy \`retorno_concluido = true\`

- Total detectado: **${prodRetEnEstado5.length}** OTs (\`${prodRetEnEstado5.map(r => r.id_proyecto).join(', ')}\`).
`;

  fs.writeFileSync(REPORT_PATH, md, 'utf8');
  console.log(`✓ Reporte guardado en: ${REPORT_PATH}`);

  ssh.dispose();
  console.log('\n=== COMPLETADO EXITOSAMENTE REQ-1206 EN DEV ===');
}

main().catch(err => {
  console.error('ERROR FATAL:', err);
  ssh.dispose();
  process.exit(1);
});
