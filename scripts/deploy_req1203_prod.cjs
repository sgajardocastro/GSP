const { NodeSSH } = require('../ejecucion/backend_remoto/node_modules/node-ssh');
const path = require('path');
const https = require('https');

const ssh = new NodeSSH();

function checkHttps(url) {
  return new Promise((resolve, reject) => {
    https.get(url, (res) => {
      resolve({ statusCode: res.statusCode, headers: res.headers });
    }).on('error', reject);
  });
}

async function main() {
  console.log('================================================================');
  console.log('🚀 [REQ-1203] DESPLIEGUE OFICIAL A PRODUCCIÓN — v2.0.8 (GSP)');
  console.log('================================================================');

  await ssh.connect({
    host: '138.255.103.18',
    username: 'root',
    password: process.env.SSH_PASSWORD || 'lgbl2025.',
    port: 1295
  });
  console.log('✓ Conectado a servidor SSH 138.255.103.18:1295');

  // 1. Verificar estado actual de PM2 ID 13 (PROD)
  const pm2CheckRaw = await ssh.execCommand("su - nodeadmin -c 'pm2 describe 13 | grep -E \"status|version|uptime|pm_id\"'");
  console.log('[ESTADO PREVIO PM2 ID 13]:\n', pm2CheckRaw.stdout);

  // 2. DDL y Backups Preventivos en sch_leangsp_prod
  console.log('\n--- 2. APLICANDO DDL Y SANEAMIENTO PREVENTIVO EN sch_leangsp_prod ---');
  const sqlPrep = `
    SET search_path TO sch_leangsp_prod;
    ALTER TABLE sch_leangsp_prod.tedp_estado_pago_detalle ADD COLUMN IF NOT EXISTS subtitulo TEXT;

    CREATE TABLE IF NOT EXISTS sch_leangsp_prod._bkp_req1203_edp_detalle AS
    SELECT d.*, NOW() AS backup_at
    FROM sch_leangsp_prod.tedp_estado_pago_detalle d
    WHERE d.concepto ILIKE '%Servicio Operacional y Arriendo de Grúa según liquidación aprobada%';

    CREATE TABLE IF NOT EXISTS sch_leangsp_prod._bkp_req1203_its_jornadas AS
    SELECT j.*, NOW() AS backup_at
    FROM sch_leangsp_prod.tits_jornada_detalle j
    WHERE j.numero_report LIKE 'REG-%' OR j.numero_report LIKE 'DOC-FIS-%' OR j.numero_report LIKE 'REP-OPERATIVO-%';

    -- Normalizar numero_report en sch_leangsp_prod.tits_jornada_detalle hacia REP-{OT}-D{Día}
    UPDATE sch_leangsp_prod.tits_jornada_detalle j
    SET numero_report = 'REP-' || COALESCE(p.codi_proyecto, 'OT-' || i.id_proyecto::text) || '-D' || COALESCE(
      (SELECT ra.dia_correlativo FROM sch_leangsp_prod.tedp_reporte_avance ra WHERE ra.id_reporte_avance = j.id_reporte_avance),
      j.orden,
      1
    )::text
    FROM sch_leangsp_prod.tits_informe_termino i
    JOIN sch_leangsp_prod.tpry_proyecto p ON p.id_proyecto = i.id_proyecto
    WHERE j.id_its = i.id_its
      AND (
        j.numero_report LIKE 'REG-%'
        OR j.numero_report LIKE 'DOC-FIS-%'
        OR j.numero_report LIKE 'REP-OPERATIVO-%'
        OR (j.id_reporte_avance IS NOT NULL AND (j.numero_report IS NULL OR j.numero_report NOT LIKE ('REP-' || COALESCE(p.codi_proyecto, '') || '-D%')))
      );
  `;
  const prepRes = await ssh.execCommand(`cd /tmp && sudo -u postgres psql -d postgres -v ON_ERROR_STOP=1`, { stdin: sqlPrep });
  console.log('[SQL PREP PROD STDOUT]:', prepRes.stdout);
  if (prepRes.stderr) console.log('[SQL PREP PROD STDERR]:', prepRes.stderr);
  if (prepRes.code !== 0) {
    throw new Error('Fallo en DDL sch_leangsp_prod: ' + prepRes.stderr);
  }

  // 3. Subir los 12 archivos Backend + package.json a PROD (/home/nodeadmin/proyectos/lean-services-gsp-prod)
  console.log('\n--- 3. SUBIENDO ARCHIVOS BACKEND A PRODUCCIÓN (lean-services-gsp-prod) ---');
  const backendFiles = [
    'package.json',
    'index.js',
    'src/controllers/itsController.js',
    'src/services/itsPdfService.js',
    'src/services/motorValorizacionService.js',
    'src/controllers/estadoPagoController.js',
    'src/services/edpPdfService.js',
    'src/routes/estadoPagoRoutes.js',
    'src/controllers/reportDiarioController.js',
    'src/services/reportDiarioPdfService.js',
    'src/controllers/controlVivoController.js',
    'src/routes/reportDiarioRoutes.js',
    'src/routes/itsRoutes.js'
  ];

  for (const rel of backendFiles) {
    const localPath = path.resolve(__dirname, '../ejecucion/backend_remoto', rel);
    const remotePath = `/home/nodeadmin/proyectos/lean-services-gsp-prod/${rel}`;
    await ssh.putFile(localPath, remotePath);
    console.log(`✓ Subido a PROD: ${rel}`);
  }
  await ssh.execCommand('chown -R nodeadmin:nodeadmin /home/nodeadmin/proyectos/lean-services-gsp-prod/src /home/nodeadmin/proyectos/lean-services-gsp-prod/index.js /home/nodeadmin/proyectos/lean-services-gsp-prod/package.json');

  // 4. Saneamiento en caliente de EDPs con fila sintética 1.00 GL en sch_leangsp_prod
  console.log('\n--- 4. EJECUTANDO SANEAMIENTO HISTÓRICO DE EDPs 1.00 GL EN sch_leangsp_prod ---');
  const remoteRemediateJs = `
    require('dotenv').config();
    const db = require('./src/config/dbConfig');
    const { calcularLiquidacionProyecto } = require('./src/services/motorValorizacionService');
    const reportCtrl = require('./src/controllers/reportDiarioController');

    (async () => {
      console.log('--- Auditando EDPs con fila placeholder 1.00 GL en sch_leangsp_prod ---');
      const aff = await db.query(\`
        SELECT DISTINCT e.id_edp, e.id_proyecto, e.numero_edp, e.estado_edp, e.monto_neto, e.descuento_tesoreria, e.tipo_emision, e.incluir_traslado, p.codi_proyecto
        FROM tedp_estado_pago e
        JOIN tedp_estado_pago_detalle d ON d.id_edp = e.id_edp
        JOIN tpry_proyecto p ON p.id_proyecto = e.id_proyecto
        WHERE d.concepto ILIKE '%Servicio Operacional y Arriendo de Grúa según liquidación aprobada%'
          AND COALESCE((e.snapshot_conciliacion_json->>'edicion_manual_lineas')::boolean, false) = false
        ORDER BY e.id_edp ASC
      \`);
      console.log('Total EDPs placeholder encontrados en PROD:', aff.rows.length);

      let reparados = 0;
      for (const edp of aff.rows) {
        try {
          const repReps = await db.query(\`
            SELECT id_reporte_avance FROM tedp_estado_pago_reporte WHERE id_edp = $1 ORDER BY id_reporte_avance ASC
          \`, [edp.id_edp]);
          const reportesIds = repReps.rows.map(r => r.id_reporte_avance);

          if (!reportesIds.length) {
            console.log('EDP ' + edp.numero_edp + ' sin reportes vinculados, omitiendo');
            continue;
          }

          const liq = await calcularLiquidacionProyecto(edp.id_proyecto, reportesIds, edp.incluir_traslado !== false);
          const lineasCobro = (liq.lineas_detalle || []).filter(l => Number(l.monto_total || 0) > 0);

          if (!lineasCobro.length) {
            console.log('EDP ' + edp.numero_edp + ' sin lineas de cobro recalculadas, omitiendo');
            continue;
          }

          await db.query('BEGIN');
          await db.query('DELETE FROM tedp_estado_pago_detalle WHERE id_edp = $1', [edp.id_edp]);

          let ord = 1;
          for (const lin of lineasCobro) {
            const subtitulo = lin.subtitulo || (lin.descripcion ? lin.descripcion.trim() : null);
            await db.query(\`
              INSERT INTO tedp_estado_pago_detalle (
                id_edp, orden_linea, concepto, subtitulo, unidad_cobro, cantidad, precio_unitario, monto_subtotal
              ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
            \`, [
              edp.id_edp,
              ord++,
              lin.concepto || lin.descripcion || 'Servicio de Izaje',
              subtitulo,
              lin.unidad || 'Horas',
              Number(lin.cantidad_horas || lin.cantidad || 1),
              Number(lin.tarifa_unitaria || lin.precio_unitario || 0),
              Number(lin.monto_total || 0)
            ]);
          }

          const sumRes = await db.query(\`
            SELECT COALESCE(SUM(monto_subtotal), 0) AS subtotal_lineas FROM tedp_estado_pago_detalle WHERE id_edp = $1
          \`, [edp.id_edp]);
          const subtotalBase = Math.round(Number(sumRes.rows[0].subtotal_lineas));
          const descuentoNum = Math.max(0, Math.round(Number(edp.descuento_tesoreria || 0)));
          const nuevoNeto = Math.max(0, subtotalBase - descuentoNum);
          const nuevoIva = Math.round(nuevoNeto * 0.19);
          const nuevoTotal = nuevoNeto + nuevoIva;

          await db.query(\`
            UPDATE tedp_estado_pago
            SET monto_neto = $1, monto_iva = $2, monto_total = $3
            WHERE id_edp = $4
          \`, [nuevoNeto, nuevoIva, nuevoTotal, edp.id_edp]);

          await db.query('COMMIT');
          reparados++;
          console.log('✓ Reparado EDP ' + edp.numero_edp + ' (' + edp.codi_proyecto + '): ' + lineasCobro.length + ' lineas');
        } catch (errEdp) {
          await db.query('ROLLBACK');
          console.error('Error reparando EDP ' + edp.numero_edp + ':', errEdp.message);
        }
      }
      console.log('Saneamiento EDPs completado en PROD. Total reparados:', reparados);

      // Ejecutar rollover inicial 12h en PROD
      if (typeof reportCtrl.ejecutarRolloverJornadasGlobal === 'function') {
        const rollRes = await reportCtrl.ejecutarRolloverJornadasGlobal();
        console.log('Rollover inicial 12h ejecutado en PROD:', JSON.stringify(rollRes));
      }
      process.exit(0);
    })().catch(e => { console.error('ERROR REMEDIACION PROD:', e); process.exit(1); });
  `;

  await ssh.execCommand(`cat << 'EOF' > /home/nodeadmin/proyectos/lean-services-gsp-prod/_remediate_req1203_prod.cjs\n${remoteRemediateJs}\nEOF`);
  const remExec = await ssh.execCommand(`su - nodeadmin -c "cd /home/nodeadmin/proyectos/lean-services-gsp-prod && node _remediate_req1203_prod.cjs && rm -f _remediate_req1203_prod.cjs"`);
  console.log('[REMEDIACION PROD STDOUT]:\n', remExec.stdout);
  if (remExec.stderr) console.log('[REMEDIACION PROD STDERR]:\n', remExec.stderr);
  if (remExec.code !== 0) {
    throw new Error('Fallo en script de remediación PROD');
  }

  // 5. Reiniciar PM2 ID 13 (PROD)
  console.log('\n--- 5. REINICIANDO PM2 ID 13 (lean-services-gsp-prod) ---');
  const pm2Restart = await ssh.execCommand('su - nodeadmin -c "pm2 restart 13 && sleep 3 && pm2 status 13"');
  console.log('[PM2 ID 13 STATUS]:\n', pm2Restart.stdout);

  // 6. Desplegar Portal Web PROD (dist_prod -> /var/www/html/lg-gsp-prod y /var/www/html/lg-gsp)
  console.log('\n--- 6. DESPLEGANDO PORTAL WEB A PRODUCCIÓN ---');
  const localWebDist = path.resolve(__dirname, '../ejecucion/frontend/dist_prod');
  const wwwWebDirs = ['/var/www/html/lg-gsp-prod'];
  const checkLgGsp = await ssh.execCommand('[ -d /var/www/html/lg-gsp ] && echo EXISTS || echo NO');
  if (checkLgGsp.stdout.includes('EXISTS')) wwwWebDirs.push('/var/www/html/lg-gsp');

  for (const dir of wwwWebDirs) {
    console.log(`Sincronizando Frontend Web PROD -> ${dir} ...`);
    await ssh.putDirectory(localWebDist, dir, {
      recursive: true,
      concurrency: 10,
      validate: (p) => !p.includes('.git')
    });
    await ssh.execCommand(`chmod -R 755 ${dir}`);
    console.log(`✓ Frontend Web PROD sincronizado en ${dir}`);
  }

  // 7. Desplegar PWA Móvil PROD (dist -> /var/www/html/pwa-gsp-prod y /var/www/html/pwa-gsp)
  console.log('\n--- 7. DESPLEGANDO PWA MÓVIL A PRODUCCIÓN ---');
  const localPwaDist = path.resolve(__dirname, '../ejecucion/pwa/dist');
  const wwwPwaDirs = ['/var/www/html/pwa-gsp-prod'];
  const checkPwaGsp = await ssh.execCommand('[ -d /var/www/html/pwa-gsp ] && echo EXISTS || echo NO');
  if (checkPwaGsp.stdout.includes('EXISTS')) wwwPwaDirs.push('/var/www/html/pwa-gsp');
  const checkLgPwa = await ssh.execCommand('[ -d /var/www/html/lg-pwa-gsp-prod ] && echo EXISTS || echo NO');
  if (checkLgPwa.stdout.includes('EXISTS')) wwwPwaDirs.push('/var/www/html/lg-pwa-gsp-prod');

  for (const dir of wwwPwaDirs) {
    console.log(`Sincronizando PWA Móvil PROD -> ${dir} ...`);
    await ssh.putDirectory(localPwaDist, dir, {
      recursive: true,
      concurrency: 10,
      validate: (p) => !p.includes('.git')
    });
    await ssh.execCommand(`chmod -R 755 ${dir}`);
    console.log(`✓ PWA Móvil PROD sincronizada en ${dir}`);
  }

  // 8. Sincronizar Hard Gate en sch_leangsp_prod (tcfg_backlog y tcfg_releases)
  console.log('\n--- 8. ACTUALIZANDO HARD GATE EN BASE DE DATOS PRODUCCIÓN ---');
  const sqlHardGate = `
    SET search_path TO sch_leangsp_prod;
    INSERT INTO sch_leangsp_prod.tcfg_backlog (codigo_req, nombre_requerimiento, descripcion, prioridad, fecha_implementacion, solicitado_por, estado, creado_por)
    VALUES (
      'REQ-1203',
      'Estabilización Integral Post-Feedback Operaciones: Personal PDF ITS, Glosas EDP, Folio Único, Doble Candado RRHH, Fechas, Rollover 12h y Opt-In',
      'Paridad 1:1 personal ITS PDF, restauración desglose horario/glosas EDP + saneamiento 1.00 GL, folio canónico REP-{OT}-D{Día}, doble candado EDP vs ITS, edición de fechas en Report y EDP, rollover 12h nocturno en PWA y despacho Opt-In separado.',
      'Critica',
      CURRENT_DATE,
      'Jorge Ponce / Alfonso Porperrello',
      'PRODUCCION',
      'Sergio Gajardo'
    )
    ON CONFLICT (codigo_req) DO UPDATE
    SET estado = 'PRODUCCION',
        fecha_implementacion = CURRENT_DATE,
        updated_at = NOW();

    INSERT INTO sch_leangsp_prod.tcfg_releases (version, fecha_release, titulo, tipo_release, descripcion_impacto, requerimientos_asociados, publicado_por)
    VALUES (
      'v2.0.8',
      CURRENT_DATE,
      'Ecosistema GSP v2.0.8: Paridad Personal ITS, Desglose Comercial EDP, Folio Único, Doble Candado RRHH, Edición Fechas, Rollover 12h y Despacho Opt-In',
      'Feature',
      'Estabilización integral de los 7 puntos operacionales y financieros reportados en marcha blanca productiva.',
      '["REQ-1203"]'::jsonb,
      'Sergio Gajardo'
    )
    ON CONFLICT (version) DO UPDATE
    SET fecha_release = CURRENT_DATE,
        titulo = EXCLUDED.titulo,
        descripcion_impacto = EXCLUDED.descripcion_impacto,
        requerimientos_asociados = EXCLUDED.requerimientos_asociados,
        publicado_por = EXCLUDED.publicado_por;
  `;
  const hgRes = await ssh.execCommand(`cd /tmp && sudo -u postgres psql -d postgres -v ON_ERROR_STOP=1`, { stdin: sqlHardGate });
  console.log('[HARD GATE PROD STDOUT]:', hgRes.stdout);
  if (hgRes.stderr) console.log('[HARD GATE PROD STDERR]:', hgRes.stderr);
  if (hgRes.code !== 0) {
    throw new Error('Fallo al actualizar Hard Gate en sch_leangsp_prod: ' + hgRes.stderr);
  }

  // 9. Verificación de Salud Smoke Test en Producción
  console.log('\n--- 9. VERIFICACIÓN FINAL SMOKE TEST EN PRODUCCIÓN ---');
  const resWeb = await checkHttps('https://servidor.leanglobal.cl/lg-gsp-prod/');
  console.log(`HTTP Status Portal Web PROD: ${resWeb.statusCode}`);

  const resPwa = await checkHttps('https://servidor.leanglobal.cl/pwa-gsp-prod/');
  console.log(`HTTP Status PWA Móvil PROD: ${resPwa.statusCode}`);

  const pm2Logs = await ssh.execCommand('su - nodeadmin -c "pm2 logs 13 --lines 20 --nostream"');
  console.log('[LOGS FINALES PM2 ID 13]:\n', pm2Logs.stdout);

  ssh.dispose();

  if (resWeb.statusCode === 200 && resPwa.statusCode === 200) {
    console.log('================================================================');
    console.log('✅ REQ-1203 DESPLEGADO EXITOSAMENTE A PRODUCCIÓN (v2.0.8)');
    console.log('================================================================');
  } else {
    throw new Error(`Smoke Test fallo: Web=${resWeb.statusCode}, PWA=${resPwa.statusCode}`);
  }
}

main().catch(err => {
  console.error('Error fatal en despliegue a PROD:', err);
  ssh.dispose();
  process.exit(1);
});
