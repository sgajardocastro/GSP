/**
 * SUITE DE CERTIFICACIÓN QA END-TO-END ZERO-TRUST — REQ-1203 (DEV)
 * Estabilización Operaciones, ITS Multi-Operador, EDP Desglose/Auto-Reparación,
 * Folio Canónico Único, Doble Candado Independiente (EDP vs ITS), Edición de Fechas,
 * Rollover 12h + Turnos Nocturnos y Despacho Opt-In al Mandante.
 *
 * Ambiente Exclusivo: DEV (https://servidor.leanglobal.cl/lg-gsp-dev/ | sch_leangsp | PM2 ID 10)
 * Política de Datos Testigo: CERO TEARDOWN EN DEV (todos los escenarios quedan vivos para inspección humana)
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT_DIR = path.resolve(__dirname, '../..');
const { Pool } = require(path.join(ROOT_DIR, 'ejecucion/backend_remoto/node_modules/pg'));
const jwt = require(path.join(ROOT_DIR, 'ejecucion/backend_remoto/node_modules/jsonwebtoken'));
const { NodeSSH } = require(path.join(ROOT_DIR, 'ejecucion/backend_remoto/node_modules/node-ssh'));

const API_BASE = 'https://servidor.leanglobal.cl/lg-gsp-dev/api';
const WEB_BASE = 'https://servidor.leanglobal.cl/lg-gsp-dev';
const QA_DIR = __dirname;
const EVIDENCIA_DIR = path.join(QA_DIR, 'evidencia');
const RESULTS_FILE = path.join(QA_DIR, 'qa_certification_results.json');

if (!fs.existsSync(EVIDENCIA_DIR)) fs.mkdirSync(EVIDENCIA_DIR, { recursive: true });

const DB_CONFIG = {
  user: 'usr_leangsp',
  host: 'servidor.leanglobal.cl',
  database: 'postgres',
  password: process.env.DB_PASSWORD || 'usr_gsp_123',
  port: 5432,
  connectionTimeoutMillis: 10000
};

const SSH_CONFIG = {
  host: '138.255.103.18',
  port: 1295,
  username: 'root',
  password: process.env.SSH_PASSWORD || 'lgbl2025.'
};

function encryptToken(token, secret) {
  const cipher = crypto.createCipheriv('aes-256-cbc', crypto.scryptSync(secret, 'salt', 32), Buffer.alloc(16, 0));
  return cipher.update(token, 'utf8', 'hex') + cipher.final('hex');
}

function getSantiagoDates() {
  const fmt = (d) => new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Santiago',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(d);
  const now = new Date();
  const hoy = fmt(now);
  const ayer = fmt(new Date(now.getTime() - 24 * 3600 * 1000));
  return { hoy, ayer };
}

async function apiJson(method, endpoint, token, body = null) {
  try {
    const res = await fetch(`${API_BASE}${endpoint}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      body: body !== null ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(30000)
    });
    const text = await res.text();
    let data = text;
    try { data = JSON.parse(text); } catch (_) {}
    return { status: res.status, data };
  } catch (err) {
    return { status: 504, data: { error: err.message } };
  }
}

async function apiBinary(endpoint, token) {
  const res = await fetch(`${API_BASE}${endpoint}`, {
    method: 'GET',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    signal: AbortSignal.timeout(60000)
  });
  const arrBuf = await res.arrayBuffer();
  return {
    status: res.status,
    buffer: Buffer.from(arrBuf),
    contentType: res.headers.get('content-type') || ''
  };
}

async function extractPdfTextRemote(ssh, pdfBuffer, localPdfName) {
  const localPdfPath = path.join(EVIDENCIA_DIR, localPdfName);
  fs.writeFileSync(localPdfPath, pdfBuffer);
  const remoteTmp = `/tmp/qa_req1203_${Date.now()}_${localPdfName}`;
  await ssh.putFile(localPdfPath, remoteTmp);
  const res = await ssh.execCommand(`pdftotext -layout "${remoteTmp}" - && rm -f "${remoteTmp}"`);
  if (res.code !== 0 && !res.stdout) {
    throw new Error(`pdftotext fallo en ${localPdfName}: ${res.stderr}`);
  }
  fs.writeFileSync(path.join(EVIDENCIA_DIR, `${localPdfName}.txt`), res.stdout, 'utf8');
  return res.stdout;
}

function buildProyectoJson({ obraNombre, descripcion, valorUnitario = 85000, pisoMinimo = 9, regimen = 'URBANO', idEquipo = 36, idOperador = 32, idRigger = 102 }) {
  const lineaGrua = {
    tipo: 'GRUAS TELESCOPICAS',
    subcategoria: 'GRUA 50 TON',
    descripcion,
    unidad: 'Horas Diarias Minimas',
    cantidad: 1,
    pisoMinimo,
    cantidad_horas: pisoMinimo,
    cantidad_dias: 2,
    valorUnitario,
    valor_unitario: valorUnitario,
    equipo_asignado_id: idEquipo,
    operador_asignado_id: idOperador,
    ...(idRigger ? { rigger_asignado_id: idRigger } : {})
  };
  return {
    crm_v1: {
      moneda: 'CLP',
      tipo_pago: 'credito',
      regimen_operacional: regimen,
      tipo_contexto: regimen,
      regimen_operacional_confirmado: true,
      distancia_km: regimen === 'RURAL' ? 45 : 15,
      obra_nombre: obraNombre,
      obra_direccion: 'Parque Industrial Temuco S/N',
      obra_ciudad: 'TEMUCO',
      contacto_obj: {
        nombre: 'Contacto Mandante QA',
        correo: 'cliente.qa@test.cl',
        telefono: '+56912345678'
      },
      contacto_correo: 'cliente.qa@test.cl',
      contacto_nombre: 'Contacto Mandante QA',
      contacto_telefono: '+56912345678',
      vendedor_nombre: 'Wilson Navarrete',
      vendedor_email: 'wnavarrete@arriendosanpablo.cl',
      lineas_servicio: [lineaGrua],
      lineas_operativas_vigentes: [lineaGrua],
      snapshot_comercial: {
        lines: [lineaGrua],
        obra_nombre: obraNombre,
        obra_direccion: 'Parque Industrial Temuco S/N'
      },
      pensiones: {
        desayuno_costeado: 'SAN_PABLO',
        almuerzo_costeado: 'SAN_PABLO',
        cena_costeado: 'SAN_PABLO',
        alojamiento_costeado: 'SAN_PABLO',
        traslado_costeado: 'SAN_PABLO',
        alimentacion_costeado: 'SAN_PABLO'
      }
    },
    ejecucion_v1: {
      regimen_operacional: regimen,
      equipos_asignados: [{ id_equipo: idEquipo, patente: 'CCCB.38-1', modelo: 'LTM-1055' }]
    }
  };
}

async function main() {
  const pool = new Pool(DB_CONFIG);
  const ssh = new NodeSSH();
  await ssh.connect(SSH_CONFIG);
  await pool.query('SET search_path TO sch_leangsp, public');

  const { hoy, ayer } = getSantiagoDates();

  const report = {
    requerimiento: 'REQ-1203',
    ambiente: 'DEV',
    esquema_bd: 'sch_leangsp',
    api_base: API_BASE,
    web_base: WEB_BASE,
    fecha_ejecucion: new Date().toISOString(),
    pm2: {},
    aserciones: [],
    casos_testigo: [],
    sql_evidencia: {},
    cuadraturas: {},
    screenshots: []
  };

  let failCount = 0;
  function assertCheck(code, description, passed, detail) {
    const ok = Boolean(passed);
    report.aserciones.push({ code, description, passed: ok, detail });
    console.log(`${ok ? '[PASS]' : '[FAIL]'} ${code} - ${description} -> ${JSON.stringify(detail)}`);
    if (!ok) failCount++;
  }

  try {
    // 0. Verificar PM2 DEV (ID 10) vs PROD (ID 13) y obtener JWT DEV
    const pm2Raw = await ssh.execCommand("su - nodeadmin -c 'pm2 jlist'");
    const pm2List = JSON.parse(pm2Raw.stdout.match(/\[[\s\S]*\]/)[0]);
    const pm2DevBefore = pm2List.find(p => p.pm_id === 10);
    const pm2ProdBefore = pm2List.find(p => p.pm_id === 13);
    report.pm2.before = {
      dev_id_10: { status: pm2DevBefore?.pm2_env?.status, version: pm2DevBefore?.pm2_env?.version, uptime: pm2DevBefore?.pm2_env?.pm_uptime },
      prod_id_13: { status: pm2ProdBefore?.pm2_env?.status, version: pm2ProdBefore?.pm2_env?.version, uptime: pm2ProdBefore?.pm2_env?.pm_uptime }
    };

    assertCheck(
      'PRE-01-ENV-ISOLATION',
      'Backend DEV activo en PM2 ID 10 y PROD PM2 ID 13 intacto',
      pm2DevBefore?.pm2_env?.status === 'online' && pm2ProdBefore?.pm2_env?.status === 'online',
      report.pm2.before
    );

    const envRes = await ssh.execCommand('grep -E "^(JWT_SECRET|JWT_ENCRYPT_SECRET)=" /home/nodeadmin/proyectos/lean-services-gsp/.env');
    const envMap = {};
    for (const line of envRes.stdout.split(/\r?\n/)) {
      const idx = line.indexOf('=');
      if (idx > 0) envMap[line.slice(0, idx).trim()] = line.slice(idx + 1).trim().replace(/^['"]|['"]$/g, '');
    }

    const adminRow = (await pool.query(`
      SELECT u.id_user, u.rut, u.email, u.name_frst, u.apellido_pat, u.id_empresa, u.flag_proc_enrol,
             COALESCE((SELECT array_agg(r.name_rol) FROM sch_leangsp.tsec_user_roles ur JOIN sch_leangsp.tsec_roles r ON ur.id_rol = r.id_rol WHERE ur.id_user = u.id_user), ARRAY['Admin']) AS roles
      FROM sch_leangsp.tsec_users u
      WHERE u.id_user = 55
    `)).rows[0];

    const rawJwt = jwt.sign({
      rut: adminRow.rut,
      email: adminRow.email,
      nombre: `${adminRow.name_frst} ${adminRow.apellido_pat}`.trim(),
      id_user: adminRow.id_user,
      id_empresa: adminRow.id_empresa,
      flag_proc_enrol: adminRow.flag_proc_enrol,
      roles: adminRow.roles
    }, envMap.JWT_SECRET, { expiresIn: '2h' });
    const devToken = encryptToken(rawJwt, envMap.JWT_ENCRYPT_SECRET);

    // Limpiar únicamente ejecuciones previas de esta suite QA-REQ1203 para idempotencia
    const oldQaProys = await pool.query(`
      SELECT id_proyecto FROM sch_leangsp.tpry_proyecto
      WHERE codi_proyecto LIKE 'QA-REQ1203-%' OR nombre_proyecto LIKE '[QA-REQ1203%'
    `);
    if (oldQaProys.rows.length > 0) {
      const oldIds = oldQaProys.rows.map(r => r.id_proyecto);
      await pool.query('DELETE FROM sch_leangsp.tedp_estado_pago_reporte WHERE id_reporte_avance IN (SELECT id_reporte_avance FROM sch_leangsp.tedp_reporte_avance WHERE id_proyecto = ANY($1::int[]))', [oldIds]).catch(() => {});
      await pool.query('DELETE FROM sch_leangsp.tedp_estado_pago WHERE id_proyecto = ANY($1::int[])', [oldIds]).catch(() => {});
      await pool.query('DELETE FROM sch_leangsp.tits_informe_termino WHERE id_proyecto = ANY($1::int[])', [oldIds]).catch(() => {});
      await pool.query('DELETE FROM sch_leangsp.tedp_reporte_avance WHERE id_proyecto = ANY($1::int[])', [oldIds]).catch(() => {});
      await pool.query('DELETE FROM sch_leangsp.tpry_rel_persona WHERE id_proyecto = ANY($1::int[])', [oldIds]).catch(() => {});
      await pool.query('DELETE FROM sch_leangsp.tpry_rel_equipo WHERE id_proyecto = ANY($1::int[])', [oldIds]).catch(() => {});
      await pool.query('DELETE FROM sch_leangsp.tpry_proyecto WHERE id_proyecto = ANY($1::int[])', [oldIds]).catch(() => {});
    }

    // =========================================================================
    // CREACIÓN DE 4 CASOS TESTIGO VIVOS EN DEV (sch_leangsp)
    // =========================================================================
    // Proyecto 1: Escenario 1 (con codi_proyecto formato canónico GSP-2611-91201 para que no sea renumerado en mitad del flujo)
    const p1Json = buildProyectoJson({
      obraNombre: '[QA-REQ1203 - ESCENARIO 1] ARRIENDO GRUA 50 TON MULTI-OPERADOR & EDP/ITS',
      descripcion: 'HORAS MINIMAS DIARIAS GRUA 50 TONELADAS SIN RIGGER',
      valorUnitario: 85000,
      pisoMinimo: 9,
      regimen: 'URBANO',
      idEquipo: 36,
      idOperador: 32,
      idRigger: 102
    });
    const p1Res = await pool.query(`
      INSERT INTO sch_leangsp.tpry_proyecto (
        nombre_proyecto, codi_proyecto, id_proyecto_estado, id_empresa, id_empresa_cliente,
        id_usuario_creacion, fecha_plan_ini, fecha_plan_fin, fecha_creacion, json_field
      ) VALUES (
        $1, 'GSP-2611-91201', 6, 9, 15,
        55, '2026-11-24', '2026-11-28', CURRENT_DATE, $2::jsonb
      ) RETURNING id_proyecto, codi_proyecto, nombre_proyecto
    `, ['[QA-REQ1203 - ESCENARIO 1] ARRIENDO GRUA 50 TON MULTI-OPERADOR & EDP/ITS', JSON.stringify(p1Json)]);
    const idProy1 = p1Res.rows[0].id_proyecto;
    const codiProy1 = p1Res.rows[0].codi_proyecto;

    await pool.query(`
      INSERT INTO sch_leangsp.tpry_rel_equipo (
        id_proyecto, id_equipo, rol_equipo, fecha_plan_ini, fecha_plan_fin, estado_real, activo, genera_report_diario
      ) VALUES ($1, 36, 'Grúa Principal', '2026-11-24 08:00:00-03', '2026-11-28 18:00:00-03', 'CONFIRMADO', true, true)
    `, [idProy1]);

    await pool.query(`
      INSERT INTO sch_leangsp.tpry_rel_persona (
        id_proyecto, id_user, rol_asignado, fecha_plan_ini, fecha_plan_fin, estado_real, activo, id_equipo, orden_turno
      ) VALUES
        ($1, 32,  'OPERADOR', '2026-11-24 08:00:00-03', '2026-11-28 18:00:00-03', 'PROGRAMADO', true, 36, 1),
        ($1, 94,  'OPERADOR', '2026-11-24 08:00:00-03', '2026-11-28 18:00:00-03', 'PROGRAMADO', true, 36, 2),
        ($1, 102, 'RIGGER',   '2026-11-24 08:00:00-03', '2026-11-28 18:00:00-03', 'PROGRAMADO', true, 36, 3)
    `, [idProy1]);

    const rep1Ins = await pool.query(`
      INSERT INTO sch_leangsp.tedp_reporte_avance (
        id_proyecto, id_equipo, id_user_operador, id_user_rigger, dia_correlativo,
        fecha_reporte, unidad_cobro, fecha_inicio_servicio, fecha_termino_servicio,
        horas_operadas, horas_colacion, horas_minimas, horas_facturables, horas_sobretiempo,
        observacion_trabajo, cliente_nombre, cliente_rut, cliente_cargo,
        estado_reporte, estado_jornada, horometro_inicio, horometro_termino,
        ajustes_analista
      ) VALUES (
        $1, 36, 32, 102, 1,
        '2026-11-26', 'HRS_DIA', '2026-11-26 08:00:00-03', '2026-11-26 18:00:00-03',
        9.0, 1.0, 9.0, 9.0, 0.0,
        'Maniobra de izaje industrial LTM-1055 (Escenario 1 QA-REQ1203)', 'Supervisor Mandante QA', '91440000-7', 'ITO Obra',
        'PENDIENTE_VALIDACION', 'CONCLUIDO', 1200, 1209,
        '{"contingencia_sin_firma": true, "motivo_sin_firma_cliente": "Caso testigo QA"}'::jsonb
      ) RETURNING id_reporte_avance
    `, [idProy1]);
    const idRep1 = rep1Ins.rows[0].id_reporte_avance;

    // =========================================================================
    // TC-05a + TC-07a: VALIDACIÓN REPORT DIARIO CON EDICIÓN DE FECHA Y OPT-IN FALSE
    // =========================================================================
    const logBeforeRes = await pool.query('SELECT COALESCE(MAX(id_notification), 0) AS max_id FROM sch_leangsp.tnot_notification_log').catch(() => ({ rows: [{ max_id: 0 }] }));
    const maxNotifBefore = Number(logBeforeRes.rows[0]?.max_id || 0);

    const val1Res = await apiJson('POST', `/operaciones/report/${idRep1}/validar`, devToken, {
      id_user_validador: 55,
      pin: '1234',
      obs_validador: 'Validación inicial QA-REQ1203 con ajuste fecha_reporte a 2026-11-25 y Opt-In cliente false',
      ajustes: {
        fecha_reporte: '2026-11-25'
      }
    });

    const rep1SqlAfterVal = (await pool.query(`
      SELECT id_reporte_avance, to_char(fecha_reporte, 'YYYY-MM-DD') AS fecha_iso, dia_correlativo,
             horas_facturables, id_doc_pdf, codigo_validacion_fes, ajustes_analista
      FROM sch_leangsp.tedp_reporte_avance WHERE id_reporte_avance = $1
    `, [idRep1])).rows[0];

    const despApiDefault = val1Res.data?.despacho_mandante || {};
    const notifsAfterVal = (await pool.query(`
      SELECT id_notification, canal, destinatario, asunto
      FROM sch_leangsp.tnot_notification_log
      WHERE id_notification > $1 AND (destinatario ILIKE '%cliente.qa@test.cl%' OR asunto ILIKE '%${codiProy1}%')
    `, [maxNotifBefore]).catch(() => ({ rows: [] }))).rows;

    const rep1PdfBin = await apiBinary(`/operaciones/report/${idRep1}/pdf`, devToken);
    const rep1PdfTxt = rep1PdfBin.status === 200 ? await extractPdfTextRemote(ssh, rep1PdfBin.buffer, 'tc03_tc05a_report_esc1.pdf') : '';

    assertCheck(
      'TC-05A-FECHA-REPORT',
      'Edición gobernada de fecha_reporte en Report Diario (2026-11-26 -> 2026-11-25), reenumeración día=1 y PDF impreso 25/11/2026',
      val1Res.status === 200 &&
      rep1SqlAfterVal.fecha_iso === '2026-11-25' &&
      Number(rep1SqlAfterVal.dia_correlativo) === 1 &&
      rep1PdfTxt.includes('25/11/2026'),
      {
        http_status: val1Res.status,
        fecha_bd: rep1SqlAfterVal?.fecha_iso,
        dia_correlativo: rep1SqlAfterVal?.dia_correlativo,
        pdf_contiene_25_11_2026: rep1PdfTxt.includes('25/11/2026')
      }
    );

    assertCheck(
      'TC-07A-OPTIN-DEFAULT-FALSE',
      'Validación sin flags de cliente retorna despacho_mandante.enviado_cliente === false (email: null, whatsapp: null) y cero envíos externos',
      val1Res.status === 200 &&
      despApiDefault.enviado_cliente === false &&
      despApiDefault.email === null &&
      despApiDefault.whatsapp === null &&
      notifsAfterVal.length === 0,
      {
        despacho_mandante_api: despApiDefault,
        notifs_cliente_disparadas: notifsAfterVal.length
      }
    );

    // =========================================================================
    // TC-07b: ENVÍO MANUAL DIFERIDO SOLO EMAIL (WHATSAPP FALSE)
    // =========================================================================
    const despManualRes = await apiJson('POST', `/operaciones/report/${idRep1}/despachar-cliente`, devToken, {
      enviar_email: true,
      enviar_whatsapp: false,
      cliente_email: 'cliente.qa@test.cl'
    });
    const despManualObj = despManualRes.data?.despacho_mandante || {};

    assertCheck(
      'TC-07B-DESPACHO-DIFERIDO',
      'Despacho manual diferido (enviar_email: true, enviar_whatsapp: false) ejecuta Email sandbox DEV (sgajardoc@gmail.com) y WhatsApp null',
      despManualRes.status === 200 &&
      despManualObj.enviado_cliente === true &&
      despManualObj.email?.solicitado === true &&
      despManualObj.email?.exitoso === true &&
      despManualObj.email?.envios?.[0]?.res?.sandbox_dev_redirected_to === 'sgajardoc@gmail.com' &&
      despManualObj.whatsapp === null,
      {
        http_status: despManualRes.status,
        sandbox_redirect: despManualObj.email?.envios?.[0]?.res?.sandbox_dev_redirected_to,
        email_exitoso: despManualObj.email?.exitoso,
        whatsapp_result: despManualObj.whatsapp
      }
    );

    // =========================================================================
    // TC-01 & TC-03: ITS MULTI-OPERADOR (3 PERSONAS) + FOLIO CANÓNICO ÚNICO
    // =========================================================================
    const itsInitRes = await apiJson('GET', `/operaciones/its/${idProy1}`, devToken);
    const itsData = itsInitRes.data?.data || {};
    const asignPersonal = itsData.asignaciones?.personal || [];
    const asignNombresUpper = asignPersonal.map(p => `${p.name_frst || ''} ${p.apellido_pat || ''}`.trim().toUpperCase());

    const itsSaveRes = await apiJson('POST', '/operaciones/its/guardar', devToken, {
      id_proyecto: idProy1,
      cabecera: itsData.its,
      jornadas: itsData.jornadas,
      costos: itsData.costos
    });

    const itsReloadRes = await apiJson('GET', `/operaciones/its/${idProy1}`, devToken);
    const itsReloadData = itsReloadRes.data?.data || {};

    // Comprobar ruta documentada en itsRoutes.js (/proyecto/:id/pdf y /preview-pdf/:id) + alias /:id/pdf
    const itsPdfAliasCheck = await apiBinary(`/operaciones/its/${idProy1}/pdf`, devToken);
    const itsPdfBin = await apiBinary(`/operaciones/its/proyecto/${idProy1}/pdf`, devToken);
    const itsPdfTxt = itsPdfBin.status === 200 ? await extractPdfTextRemote(ssh, itsPdfBin.buffer, 'tc01_its_esc1.pdf') : '';
    const itsPdfUpper = itsPdfTxt.toUpperCase();

    const hasHardy = itsPdfUpper.includes('HARDY CARES');
    const hasOsvaldo = itsPdfUpper.includes('OSVALDO') && itsPdfUpper.includes('BALBOA');
    const hasDiego = itsPdfUpper.includes('DIEGO OPAZO');

    assertCheck(
      'TC-01-ITS-MULTI-OPERADOR',
      'Paridad 1:1 Personal Asignado (3 personas: Hardy Cares, Osvaldo Balboa, Diego Opazo) en API ITS y PDF Oficial ITS Sección 1 (/proyecto/:id/pdf)',
      itsInitRes.status === 200 &&
      itsSaveRes.status === 200 &&
      asignPersonal.length === 3 &&
      itsPdfBin.status === 200 &&
      hasHardy && hasOsvaldo && hasDiego,
      {
        api_personal_count: asignPersonal.length,
        api_personal_names: asignNombresUpper,
        pdf_proyecto_status: itsPdfBin.status,
        pdf_alias_id_pdf_status: itsPdfAliasCheck.status,
        pdf_has_hardy: hasHardy,
        pdf_has_osvaldo_balboa: hasOsvaldo,
        pdf_has_diego_opazo: hasDiego
      }
    );

    assertCheck(
      'TC-01B-RUTA-ALIAS-ITS-PDF',
      'Ruta alias GET /api/operaciones/its/:id_proyecto/pdf responde HTTP 200 OK con buffer PDF válido',
      itsPdfAliasCheck.status === 200 && itsPdfAliasCheck.buffer.length > 10000,
      { route_tested: `/api/operaciones/its/${idProy1}/pdf`, http_status: itsPdfAliasCheck.status, buffer_length: itsPdfAliasCheck.buffer.length }
    );

    // TC-03: Folio Canónico Único REP-{codi_proyecto}-D1 en los 4 puntos
    const folioEsperado = `REP-${codiProy1}-D1`;
    const repsProy1Res = await apiJson('GET', `/operaciones/report/proyecto/${idProy1}`, devToken);
    const folioListApi = repsProy1Res.data?.reports?.[0]?.folio_report || repsProy1Res.data?.data?.[0]?.folio_report || '';
    const folioItsApi = itsReloadData.jornadas?.[0]?.numero_report || '';

    const folioOccurrencesPdf = (rep1PdfTxt.match(new RegExp(folioEsperado.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&'), 'g')) || []).length;
    const hasHeaderFolio = rep1PdfTxt.includes(`FOLIO: ${folioEsperado}`);
    const hasLegacyFolio = rep1PdfTxt.includes('REP-OPERATIVO-') || rep1PdfTxt.includes('REG-') || folioItsApi.startsWith('REG-');

    assertCheck(
      'TC-03-FOLIO-CANONICO-UNICO',
      `Folio canónico único ${folioEsperado} idéntico en API Reports, API ITS, Header PDF y Pie PDF (0 legacy)`,
      folioListApi === folioEsperado &&
      folioItsApi === folioEsperado &&
      hasHeaderFolio &&
      folioOccurrencesPdf >= 2 &&
      !hasLegacyFolio,
      {
        folio_esperado: folioEsperado,
        api_report_proyecto: folioListApi,
        api_its_numero_report: folioItsApi,
        pdf_header_folio: hasHeaderFolio,
        pdf_total_ocurrencias: folioOccurrencesPdf,
        tiene_legacy_rep_operativo_o_reg: hasLegacyFolio
      }
    );

    // =========================================================================
    // TC-02a & TC-02b: DESGLOSE HORARIO/GLOSA EN EDP + AUTO-REPARACIÓN DE 1.00 GL
    // =========================================================================
    const edpEmitRes = await apiJson('POST', '/operaciones/edp/emitir-corte', devToken, {
      id_proyecto: idProy1,
      tipo_emision: 'PARCIAL_AVANCE',
      naturaleza_edp: 'DE_COBRO',
      reportes_ids: [idRep1],
      incluir_traslado: false,
      observaciones: '[QA-REQ1203 - ESCENARIO 1] Corte Avance Parcial Grúa 50 TON (9.0 hrs x $85.000 = $765.000)',
      id_user: 55
    });
    const edp1 = edpEmitRes.data?.data || {};
    const idEdp1 = edp1.id_edp;

    const detEdp1Sql = (await pool.query(`
      SELECT id_edp_detalle, orden_linea, concepto, subtitulo, unidad_cobro, cantidad, precio_unitario, monto_subtotal
      FROM sch_leangsp.tedp_estado_pago_detalle
      WHERE id_edp = $1
      ORDER BY orden_linea ASC
    `, [idEdp1])).rows;

    const edp1PdfBin = await apiBinary(`/operaciones/edp/${idEdp1}/pdf`, devToken);
    const edp1PdfTxt = edp1PdfBin.status === 200 ? await extractPdfTextRemote(ssh, edp1PdfBin.buffer, 'tc02a_edp_esc1.pdf') : '';

    const det0 = detEdp1Sql[0] || {};
    assertCheck(
      'TC-02A-EDP-DESGLOSE-COMERCIAL',
      'EDP emitido persiste desglose horario real en BD y PDF (concepto, subtítulo, Horas, 9.0 hrs, $ 85.000, $ 765.000)',
      edpEmitRes.status === 201 &&
      detEdp1Sql.length === 1 &&
      String(det0.concepto || '').includes('GRUA 50 TON') &&
      String(det0.subtitulo || '').includes('HORAS MINIMAS DIARIAS GRUA 50 TONELADAS SIN RIGGER') &&
      String(det0.unidad_cobro || '').toUpperCase().includes('HORA') &&
      Math.abs(Number(det0.cantidad) - 9) < 0.01 &&
      Number(det0.precio_unitario) === 85000 &&
      Number(det0.monto_subtotal) === 765000 &&
      edp1PdfTxt.includes('GRUA 50 TON') &&
      edp1PdfTxt.includes('HORAS MINIMAS DIARIAS GRUA 50 TONELADAS SIN RIGGER') &&
      edp1PdfTxt.includes('9.0 hrs') &&
      edp1PdfTxt.includes('$85.000') &&
      edp1PdfTxt.includes('$765.000'),
      {
        http_status: edpEmitRes.status,
        id_edp: idEdp1,
        numero_edp: edp1.numero_edp,
        detalle_bd: det0,
        pdf_ok: edp1PdfTxt.includes('9.0 hrs') && edp1PdfTxt.includes('$85.000') && edp1PdfTxt.includes('$765.000')
      }
    );

    // TC-02b: Prueba adversaria de regresión
    await pool.query('DELETE FROM sch_leangsp.tedp_estado_pago_detalle WHERE id_edp = $1', [idEdp1]);
    await pool.query(`
      INSERT INTO sch_leangsp.tedp_estado_pago_detalle (
        id_edp, orden_linea, concepto, subtitulo, unidad_cobro, cantidad, precio_unitario, monto_subtotal
      ) VALUES (
        $1, 1, 'Servicio Operacional y Arriendo de Grúa según liquidación aprobada', NULL, 'GL', 1.00, 765000, 765000
      )
    `, [idEdp1]);

    const edp1RepairedPdfBin = await apiBinary(`/operaciones/edp/${idEdp1}/pdf`, devToken);
    const edp1RepairedPdfTxt = edp1RepairedPdfBin.status === 200 ? await extractPdfTextRemote(ssh, edp1RepairedPdfBin.buffer, 'tc02b_edp_repaired_esc1.pdf') : '';

    const detEdp1AfterRepairSql = (await pool.query(`
      SELECT id_edp_detalle, orden_linea, concepto, subtitulo, unidad_cobro, cantidad, precio_unitario, monto_subtotal
      FROM sch_leangsp.tedp_estado_pago_detalle
      WHERE id_edp = $1
      ORDER BY orden_linea ASC
    `, [idEdp1])).rows;
    const detRep0 = detEdp1AfterRepairSql[0] || {};

    assertCheck(
      'TC-02B-AUTO-REPARACION-GL',
      'Prueba adversaria: fila sintética 1.00 GL es auto-reparada en BD y PDF imprime Horas | 9.0 hrs | $85.000',
      edp1RepairedPdfBin.status === 200 &&
      detEdp1AfterRepairSql.length === 1 &&
      !String(detRep0.concepto || '').includes('Servicio Operacional y Arriendo') &&
      String(detRep0.unidad_cobro || '').toUpperCase().includes('HORA') &&
      Math.abs(Number(detRep0.cantidad) - 9) < 0.01 &&
      Number(detRep0.precio_unitario) === 85000 &&
      edp1RepairedPdfTxt.includes('9.0 hrs') &&
      edp1RepairedPdfTxt.includes('$85.000') &&
      !edp1RepairedPdfTxt.includes('Servicio Operacional y Arriendo'),
      {
        detalle_reparado_bd: detRep0,
        pdf_tiene_9_hrs: edp1RepairedPdfTxt.includes('9.0 hrs'),
        pdf_tiene_placeholder: edp1RepairedPdfTxt.includes('Servicio Operacional y Arriendo')
      }
    );

    // =========================================================================
    // TC-05b: EDICIÓN GOBERNADA DE FECHAS EN CARÁTULA EDP
    // =========================================================================
    const edpFechaNegRes = await apiJson('PUT', `/operaciones/edp/${idEdp1}/fechas`, devToken, {
      id_user: 55,
      fecha_emision: '2026-11-28',
      fecha_corte_inicio: '2026-11-26',
      fecha_corte_fin: '2026-11-20'
    });

    const edpFechaPosRes = await apiJson('PUT', `/operaciones/edp/${idEdp1}/fechas`, devToken, {
      id_user: 55,
      fecha_emision: '2026-11-28',
      fecha_corte_inicio: '2026-11-24',
      fecha_corte_fin: '2026-11-25'
    });

    const edp1FechasSql = (await pool.query(`
      SELECT TO_CHAR(fecha_emision, 'YYYY-MM-DD') AS fecha_emision,
             TO_CHAR(fecha_corte_inicio, 'YYYY-MM-DD') AS fecha_corte_inicio,
             TO_CHAR(fecha_corte_fin, 'YYYY-MM-DD') AS fecha_corte_fin
      FROM sch_leangsp.tedp_estado_pago WHERE id_edp = $1
    `, [idEdp1])).rows[0];

    const edp1DatesPdfBin = await apiBinary(`/operaciones/edp/${idEdp1}/pdf`, devToken);
    const edp1DatesPdfTxt = edp1DatesPdfBin.status === 200 ? await extractPdfTextRemote(ssh, edp1DatesPdfBin.buffer, 'tc05b_edp_dates_esc1.pdf') : '';

    assertCheck(
      'TC-05B-FECHAS-EDP',
      'Edición de fechas EDP: rechaza HTTP 400 si fin < inicio, acepta HTTP 200 válidas y refleja DD/MM/YYYY exacto en BD y PDF',
      edpFechaNegRes.status === 400 &&
      edpFechaPosRes.status === 200 &&
      edp1FechasSql.fecha_emision === '2026-11-28' &&
      edp1FechasSql.fecha_corte_inicio === '2026-11-24' &&
      edp1FechasSql.fecha_corte_fin === '2026-11-25' &&
      edp1DatesPdfTxt.includes('28/11/2026') &&
      edp1DatesPdfTxt.includes('24/11/2026 al 25/11/2026'),
      {
        neg_http_status: edpFechaNegRes.status,
        pos_http_status: edpFechaPosRes.status,
        pos_error_body: edpFechaPosRes.data,
        fechas_bd: edp1FechasSql,
        pdf_contiene_28_11_2026: edp1DatesPdfTxt.includes('28/11/2026'),
        pdf_contiene_periodo_exacto: edp1DatesPdfTxt.includes('24/11/2026 al 25/11/2026')
      }
    );

    // =========================================================================
    // TC-04a & TC-04b: DOBLE CANDADO INDEPENDIENTE (EDP BLOQUEA COMERCIAL, PERMITE RRHH + SYNC ITS)
    // =========================================================================
    const rep1BeforeLock = (await pool.query(
      'SELECT horas_facturables, id_doc_pdf FROM sch_leangsp.tedp_reporte_avance WHERE id_reporte_avance = $1',
      [idRep1]
    )).rows[0];

    const tc04aRes = await apiJson('POST', `/operaciones/report/${idRep1}/validar`, devToken, {
      id_user_validador: 55,
      pin: '1234',
      ajustes: {
        horas_facturables: 12,
        hora_termino: '21:00'
      }
    });

    assertCheck(
      'TC-04A-CANDADO-COMERCIAL-409',
      'Negative Path Comercial: intentar modificar horas_facturables/hora_termino con EDP activo retorna HTTP 409 INMUTABILIDAD_COMERCIAL_EDP',
      tc04aRes.status === 409 && tc04aRes.data?.codigo === 'INMUTABILIDAD_COMERCIAL_EDP',
      { http_status: tc04aRes.status, body: tc04aRes.data }
    );

    const tc04bRes = await apiJson('POST', `/operaciones/report/${idRep1}/validar`, devToken, {
      id_user_validador: 55,
      pin: '1234',
      solo_liquidacion_rrhh: true,
      liquidacion_personal_dia: {
        horas_faena_pagar: 9,
        horas_flete_pagar: 1,
        horas_totales_pagar: 10,
        precio_unitario: 6000,
        monto_total_hora_operador: 60000,
        monto_viatico_operador: 10000,
        monto_viatico_rigger: 10000
      }
    });

    const rep1AfterRrhh = (await pool.query(
      'SELECT horas_facturables, id_doc_pdf, ajustes_analista FROM sch_leangsp.tedp_reporte_avance WHERE id_reporte_avance = $1',
      [idRep1]
    )).rows[0];

    const itsCabAfterSync = (await pool.query(
      'SELECT id_its, folio_its, estado_its, total_costos_operacionales, utilidad_bruta, margen_porcentaje FROM sch_leangsp.tits_informe_termino WHERE id_proyecto = $1',
      [idProy1]
    )).rows[0];

    const itsCostosAfterSync = (await pool.query(`
      SELECT id_costo_item, categoria, TO_CHAR(fecha, 'YYYY-MM-DD') AS fecha, nombre_personal, cantidad_unidades, precio_unitario, monto_total
      FROM sch_leangsp.tits_costo_operacional
      WHERE id_its = $1
      ORDER BY id_costo_item ASC
    `, [itsCabAfterSync.id_its])).rows;

    const opCostoRow = itsCostosAfterSync.find(c => c.categoria === 'COSTO_HORA_OPERADOR' && Number(c.monto_total) === 60000);
    const opViatRow = itsCostosAfterSync.find(c => ['ALIMENTACION', 'VIATICOS_ALIMENTACION', 'PENSIONES'].includes(c.categoria) && String(c.nombre_personal || '').toUpperCase().includes('HARDY') && Number(c.monto_total) === 10000);
    const rigViatRow = itsCostosAfterSync.find(c => ['ALIMENTACION', 'VIATICOS_ALIMENTACION', 'PENSIONES'].includes(c.categoria) && String(c.nombre_personal || '').toUpperCase().includes('DIEGO') && Number(c.monto_total) === 10000);
    const sumCostosIts = itsCostosAfterSync.reduce((acc, c) => acc + Number(c.monto_total || 0), 0);

    assertCheck(
      'TC-04B-RRHH-SYNC-ITS',
      'Positive Path RRHH/Viáticos sobre Report liquidado en EDP: HTTP 200 OK, preserva horas_facturables/id_doc_pdf y actualiza tits_costo_operacional + total_costos_operacionales',
      tc04bRes.status === 200 &&
      Number(rep1AfterRrhh.horas_facturables) === Number(rep1BeforeLock.horas_facturables) &&
      Number(rep1AfterRrhh.id_doc_pdf) === Number(rep1BeforeLock.id_doc_pdf) &&
      Boolean(opCostoRow) &&
      Boolean(opViatRow) &&
      Boolean(rigViatRow) &&
      Math.abs(Number(itsCabAfterSync.total_costos_operacionales) - sumCostosIts) < 0.01 &&
      Number(itsCabAfterSync.total_costos_operacionales) === 80000,
      {
        http_status: tc04bRes.status,
        horas_fact_intactas: `${rep1BeforeLock.horas_facturables} -> ${rep1AfterRrhh.horas_facturables}`,
        id_doc_pdf_intacto: `${rep1BeforeLock.id_doc_pdf} -> ${rep1AfterRrhh.id_doc_pdf}`,
        op_costo: opCostoRow,
        op_viatico: opViatRow,
        rig_viatico: rigViatRow,
        its_total_costos: Number(itsCabAfterSync.total_costos_operacionales),
        sum_costos_bd: sumCostosIts
      }
    );

    // =========================================================================
    // ESCENARIO 2 + TC-04c: ITS CERRADO EN 'RECIBIDO_CONTABILIDAD' -> HTTP 409 INMUTABILIDAD_COSTOS_ITS
    // =========================================================================
    const p2Json = buildProyectoJson({
      obraNombre: '[QA-REQ1203 - ESCENARIO 2] ITS CERRADO CONTABILIDAD — CANDADO COSTOS',
      descripcion: 'HORAS MINIMAS DIARIAS GRUA 50 TONELADAS SIN RIGGER',
      valorUnitario: 85000,
      pisoMinimo: 9,
      regimen: 'URBANO',
      idEquipo: 36,
      idOperador: 32,
      idRigger: 102
    });
    const p2Res = await pool.query(`
      INSERT INTO sch_leangsp.tpry_proyecto (
        nombre_proyecto, codi_proyecto, id_proyecto_estado, id_empresa, id_empresa_cliente,
        id_usuario_creacion, fecha_plan_ini, fecha_plan_fin, fecha_creacion, json_field
      ) VALUES (
        $1, 'GSP-2611-91202', 6, 9, 15,
        55, '2026-11-25', '2026-11-28', CURRENT_DATE, $2::jsonb
      ) RETURNING id_proyecto, codi_proyecto, nombre_proyecto
    `, ['[QA-REQ1203 - ESCENARIO 2] ITS CERRADO CONTABILIDAD — CANDADO COSTOS', JSON.stringify(p2Json)]);
    const idProy2 = p2Res.rows[0].id_proyecto;

    await pool.query(`
      INSERT INTO sch_leangsp.tpry_rel_equipo (
        id_proyecto, id_equipo, rol_equipo, fecha_plan_ini, fecha_plan_fin, estado_real, activo, genera_report_diario
      ) VALUES ($1, 36, 'Grúa Principal', '2026-11-25 08:00:00-03', '2026-11-28 18:00:00-03', 'CONFIRMADO', true, true)
    `, [idProy2]);
    await pool.query(`
      INSERT INTO sch_leangsp.tpry_rel_persona (
        id_proyecto, id_user, rol_asignado, fecha_plan_ini, fecha_plan_fin, estado_real, activo, id_equipo, orden_turno
      ) VALUES
        ($1, 32,  'OPERADOR', '2026-11-25 08:00:00-03', '2026-11-28 18:00:00-03', 'PROGRAMADO', true, 36, 1),
        ($1, 102, 'RIGGER',   '2026-11-25 08:00:00-03', '2026-11-28 18:00:00-03', 'PROGRAMADO', true, 36, 2)
    `, [idProy2]);

    const rep2Ins = await pool.query(`
      INSERT INTO sch_leangsp.tedp_reporte_avance (
        id_proyecto, id_equipo, id_user_operador, id_user_rigger, dia_correlativo,
        fecha_reporte, unidad_cobro, fecha_inicio_servicio, fecha_termino_servicio,
        horas_operadas, horas_colacion, horas_minimas, horas_facturables, horas_sobretiempo,
        observacion_trabajo, cliente_nombre, cliente_rut, cliente_cargo,
        estado_reporte, estado_jornada, horometro_inicio, horometro_termino,
        ajustes_analista
      ) VALUES (
        $1, 36, 32, 102, 1,
        '2026-11-25', 'HRS_DIA', '2026-11-25 08:00:00-03', '2026-11-25 18:00:00-03',
        9.0, 1.0, 9.0, 9.0, 0.0,
        'Faena Escenario 2 QA-REQ1203 (ITS cerrado Contabilidad)', 'Supervisor Mandante QA', '91440000-7', 'ITO Obra',
        'PENDIENTE_VALIDACION', 'CONCLUIDO', 1300, 1309,
        '{"contingencia_sin_firma": true, "motivo_sin_firma_cliente": "Caso testigo QA Esc 2"}'::jsonb
      ) RETURNING id_reporte_avance
    `, [idProy2]);
    const idRep2 = rep2Ins.rows[0].id_reporte_avance;

    await apiJson('POST', `/operaciones/report/${idRep2}/validar`, devToken, { id_user_validador: 55, pin: '1234' });
    const its2Init = await apiJson('GET', `/operaciones/its/${idProy2}`, devToken);
    const its2Data = its2Init.data?.data || {};
    const its2SaveRes = await apiJson('POST', '/operaciones/its/guardar', devToken, {
      id_proyecto: idProy2,
      cabecera: its2Data.its,
      jornadas: its2Data.jornadas,
      costos: its2Data.costos
    });
    if (its2SaveRes.status !== 200) {
      throw new Error(`Fallo guardando ITS Escenario 2: ${JSON.stringify(its2SaveRes)}`);
    }

    await pool.query(`
      UPDATE sch_leangsp.tits_informe_termino
      SET estado_its = 'RECIBIDO_CONTABILIDAD', id_user_recibido = 61, fecha_recibido = CURRENT_TIMESTAMP
      WHERE id_proyecto = $1
    `, [idProy2]);

    const its2CheckRow = (await pool.query(
      'SELECT id_its, folio_its, estado_its FROM sch_leangsp.tits_informe_termino WHERE id_proyecto = $1',
      [idProy2]
    )).rows[0];

    const edp2EmitRes = await apiJson('POST', '/operaciones/edp/emitir-corte', devToken, {
      id_proyecto: idProy2,
      tipo_emision: 'PARCIAL_AVANCE',
      naturaleza_edp: 'DE_COBRO',
      reportes_ids: [idRep2],
      incluir_traslado: false,
      observaciones: '[QA-REQ1203 - ESCENARIO 2] EDP con ITS cerrado RECIBIDO_CONTABILIDAD',
      id_user: 55
    });
    const edp2 = edp2EmitRes.data?.data || {};

    const tc04cRes = await apiJson('POST', `/operaciones/report/${idRep2}/validar`, devToken, {
      id_user_validador: 55,
      pin: '1234',
      solo_liquidacion_rrhh: true,
      liquidacion_personal_dia: {
        horas_faena_pagar: 9,
        horas_flete_pagar: 2,
        horas_totales_pagar: 11,
        precio_unitario: 6500,
        monto_total_hora_operador: 71500,
        monto_viatico_operador: 15000,
        monto_viatico_rigger: 15000
      }
    });

    assertCheck(
      'TC-04C-ITS-CERRADO-409',
      'Negative Path ITS Cerrado (RECIBIDO_CONTABILIDAD): intentar modificar liquidacion_personal_dia responde HTTP 409 INMUTABILIDAD_COSTOS_ITS',
      its2CheckRow?.estado_its === 'RECIBIDO_CONTABILIDAD' &&
      tc04cRes.status === 409 &&
      tc04cRes.data?.codigo === 'INMUTABILIDAD_COSTOS_ITS',
      { estado_its_bd: its2CheckRow?.estado_its, http_status: tc04cRes.status, body: tc04cRes.data }
    );

    // =========================================================================
    // ESCENARIO 3 + TC-06a: TURNO NOCTURNO ACTIVO < 12H + CIERRE 21:00 -> 08:00 (10.0 HRS)
    // =========================================================================
    const p3Json = buildProyectoJson({
      obraNombre: '[QA-REQ1203 - ESCENARIO 3] TURNO NOCTURNO ACTIVO < 12H (21:00 -> 08:00)',
      descripcion: 'HORAS MINIMAS DIARIAS GRUA 50 TONELADAS SIN RIGGER',
      valorUnitario: 85000,
      pisoMinimo: 9,
      regimen: 'URBANO',
      idEquipo: 36,
      idOperador: 32,
      idRigger: null
    });
    const p3Res = await pool.query(`
      INSERT INTO sch_leangsp.tpry_proyecto (
        nombre_proyecto, codi_proyecto, id_proyecto_estado, id_empresa, id_empresa_cliente,
        id_usuario_creacion, fecha_plan_ini, fecha_plan_fin, fecha_creacion, json_field
      ) VALUES (
        $1, 'GSP-2611-91203', 5, 9, 15,
        55, $2::date, $3::date, CURRENT_DATE, $4::jsonb
      ) RETURNING id_proyecto, codi_proyecto
    `, ['[QA-REQ1203 - ESCENARIO 3] TURNO NOCTURNO ACTIVO < 12H (21:00 -> 08:00)', ayer, hoy, JSON.stringify(p3Json)]);
    const idProy3 = p3Res.rows[0].id_proyecto;

    await pool.query(`
      INSERT INTO sch_leangsp.tpry_rel_equipo (
        id_proyecto, id_equipo, rol_equipo, fecha_plan_ini, fecha_plan_fin, estado_real, activo, genera_report_diario
      ) VALUES ($1, 36, 'Grúa Principal', $2::date, $3::date, 'CONFIRMADO', true, true)
    `, [idProy3, ayer, hoy]);
    await pool.query(`
      INSERT INTO sch_leangsp.tpry_rel_persona (
        id_proyecto, id_user, rol_asignado, fecha_plan_ini, fecha_plan_fin, estado_real, activo, id_equipo, orden_turno
      ) VALUES ($1, 32, 'OPERADOR', $2::date, $3::date, 'PROGRAMADO', true, 36, 1)
    `, [idProy3, ayer, hoy]);

    const rep3Ins = await pool.query(`
      INSERT INTO sch_leangsp.tedp_reporte_avance (
        id_proyecto, id_equipo, id_user_operador, dia_correlativo,
        fecha_reporte, unidad_cobro, fecha_inicio_servicio,
        estado_reporte, estado_jornada, horas_minimas
      ) VALUES (
        $1, 36, 32, 1,
        $2::date, 'HRS_DIA', NOW() - INTERVAL '4 hours',
        'JORNADA_EN_CURSO', 'INICIADA', 9.0
      ) RETURNING id_reporte_avance
    `, [idProy3, ayer]);
    const idRep3 = rep3Ins.rows[0].id_reporte_avance;

    const ctx3Res = await apiJson('GET', `/operaciones/report/contexto/${idProy3}?id_equipo=36&id_user=32`, devToken);
    const jActiva3 = ctx3Res.data?.jornada_activa || ctx3Res.data?.data?.jornada_activa || null;

    const guardarNoctRes = await apiJson('POST', '/operaciones/report/guardar', devToken, {
      id_reporte_avance: idRep3,
      id_proyecto: idProy3,
      id_equipo: 36,
      id_user_operador: 32,
      fecha_reporte: ayer,
      hora_inicio: '21:00',
      hora_termino: '08:00',
      horas_colacion: 1,
      horas_operadas: 0,
      contingencia_sin_firma: true,
      motivo_sin_firma_cliente: 'QA Turno Nocturno 21:00 a 08:00 (+1 día)',
      observacion_trabajo: 'Turno nocturno con cruce de medianoche'
    });

    const rep3SqlAfter = (await pool.query(`
      SELECT estado_reporte, estado_jornada, horas_operadas, horas_facturables,
             to_char(fecha_inicio_servicio AT TIME ZONE 'America/Santiago', 'YYYY-MM-DD HH24:MI') AS ini_cl,
             to_char(fecha_termino_servicio AT TIME ZONE 'America/Santiago', 'YYYY-MM-DD HH24:MI') AS fin_cl
      FROM sch_leangsp.tedp_reporte_avance WHERE id_reporte_avance = $1
    `, [idRep3])).rows[0];

    assertCheck(
      'TC-06A-NOCTURNO-MENOR-12H',
      'Turno nocturno < 12h no se cierra en contexto y al cerrar 21:00->08:00 (1h colación) calcula horas_operadas = 10.0 (+1 día)',
      ctx3Res.status === 200 &&
      jActiva3 && Number(jActiva3.id_reporte_avance) === Number(idRep3) &&
      jActiva3.estado_reporte === 'JORNADA_EN_CURSO' &&
      (guardarNoctRes.status === 200 || guardarNoctRes.status === 201) &&
      Number(rep3SqlAfter.horas_operadas) === 10 &&
      rep3SqlAfter.fin_cl.endsWith('08:00'),
      {
        contexto_jornada_abierta_id: jActiva3?.id_reporte_avance,
        contexto_estado: jActiva3?.estado_reporte,
        guardar_status: guardarNoctRes.status,
        horas_operadas_bd: Number(rep3SqlAfter.horas_operadas),
        horas_facturables_bd: Number(rep3SqlAfter.horas_facturables),
        ini_cl: rep3SqlAfter.ini_cl,
        fin_cl: rep3SqlAfter.fin_cl
      }
    );

    // =========================================================================
    // ESCENARIO 4 + TC-06b: TURNO OLVIDADO >= 12H -> AUTO-CIERRE TOPE_TURNO_12H + NUEVO INICIO 200 OK
    // =========================================================================
    const p4Json = buildProyectoJson({
      obraNombre: '[QA-REQ1203 - ESCENARIO ROLLOVER] TURNO OLVIDADO >= 12H',
      descripcion: 'HORAS MINIMAS DIARIAS GRUA 50 TONELADAS SIN RIGGER',
      valorUnitario: 85000,
      pisoMinimo: 9,
      regimen: 'URBANO',
      idEquipo: 36,
      idOperador: 32,
      idRigger: null
    });
    const p4Res = await pool.query(`
      INSERT INTO sch_leangsp.tpry_proyecto (
        nombre_proyecto, codi_proyecto, id_proyecto_estado, id_empresa, id_empresa_cliente,
        id_usuario_creacion, fecha_plan_ini, fecha_plan_fin, fecha_creacion, json_field
      ) VALUES (
        $1, 'GSP-2611-91204', 5, 9, 15,
        55, $2::date, $3::date, CURRENT_DATE, $4::jsonb
      ) RETURNING id_proyecto, codi_proyecto
    `, ['[QA-REQ1203 - ESCENARIO ROLLOVER]', ayer, hoy, JSON.stringify(p4Json)]);
    const idProy4 = p4Res.rows[0].id_proyecto;

    await pool.query(`
      INSERT INTO sch_leangsp.tpry_rel_equipo (
        id_proyecto, id_equipo, rol_equipo, fecha_plan_ini, fecha_plan_fin, estado_real, activo, genera_report_diario
      ) VALUES ($1, 36, 'Grúa Principal', $2::date, $3::date, 'CONFIRMADO', true, true)
    `, [idProy4, ayer, hoy]);
    await pool.query(`
      INSERT INTO sch_leangsp.tpry_rel_persona (
        id_proyecto, id_user, rol_asignado, fecha_plan_ini, fecha_plan_fin, estado_real, activo, id_equipo, orden_turno
      ) VALUES ($1, 32, 'OPERADOR', $2::date, $3::date, 'PROGRAMADO', true, 36, 1)
    `, [idProy4, ayer, hoy]);

    const rep4OldIns = await pool.query(`
      INSERT INTO sch_leangsp.tedp_reporte_avance (
        id_proyecto, id_equipo, id_user_operador, dia_correlativo,
        fecha_reporte, unidad_cobro, fecha_inicio_servicio,
        estado_reporte, estado_jornada, horas_minimas
      ) VALUES (
        $1, 36, 32, 1,
        $2::date, 'HRS_DIA', NOW() - INTERVAL '13 hours',
        'JORNADA_EN_CURSO', 'INICIADA', 9.0
      ) RETURNING id_reporte_avance
    `, [idProy4, ayer]);
    const idRep4Old = rep4OldIns.rows[0].id_reporte_avance;

    const inicioHoyRes = await apiJson('POST', '/operaciones/report/inicio-jornada', devToken, {
      id_proyecto: idProy4,
      id_equipo: 36,
      id_user_operador: 32,
      fecha_reporte: hoy,
      hora_inicio: '08:00',
      horometro_inicio: 1500
    });

    const rep4OldSql = (await pool.query(`
      SELECT id_reporte_avance, estado_reporte, estado_jornada, ajustes_analista
      FROM sch_leangsp.tedp_reporte_avance WHERE id_reporte_avance = $1
    `, [idRep4Old])).rows[0];

    const rep4NewSql = (await pool.query(`
      SELECT id_reporte_avance, to_char(fecha_reporte, 'YYYY-MM-DD') AS fecha_iso, estado_reporte, dia_correlativo
      FROM sch_leangsp.tedp_reporte_avance
      WHERE id_proyecto = $1 AND id_reporte_avance != $2
      ORDER BY id_reporte_avance DESC LIMIT 1
    `, [idProy4, idRep4Old])).rows[0];

    assertCheck(
      'TC-06B-ROLLOVER-12H',
      'Jornada olvidada >= 12h se auto-cierra en CERRADO_POR_DEFECTO (TOPE_TURNO_12H) y abre nueva jornada de hoy con HTTP 200 OK (cero 409)',
      (inicioHoyRes.status === 200 || inicioHoyRes.status === 201) &&
      rep4OldSql.estado_reporte === 'CERRADO_POR_DEFECTO' &&
      rep4OldSql.ajustes_analista?.motivo_cierre_auto === 'TOPE_TURNO_12H' &&
      rep4NewSql &&
      rep4NewSql.estado_reporte === 'JORNADA_EN_CURSO' &&
      rep4NewSql.fecha_iso === hoy,
      {
        inicio_hoy_status: inicioHoyRes.status,
        old_estado: rep4OldSql.estado_reporte,
        old_motivo: rep4OldSql.ajustes_analista?.motivo_cierre_auto,
        new_id: rep4NewSql?.id_reporte_avance,
        new_fecha: rep4NewSql?.fecha_iso,
        new_estado: rep4NewSql?.estado_reporte
      }
    );

    // =========================================================================
    // CAPTURAS VISUALES REALES CON PUPPETEER CONTRA WEB DEV (1536x960)
    // =========================================================================
    const puppeteerUrl = 'file:///' + path.join(ROOT_DIR, 'front', 'node_modules', 'puppeteer', 'lib', 'puppeteer', 'puppeteer.js').replace(/\\/g, '/');
    const puppeteerMod = await import(puppeteerUrl);
    const puppeteer = puppeteerMod.default || puppeteerMod;
    const candidatePaths = [
      'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
      'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
      'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
      'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'
    ];
    const executablePath = candidatePaths.find(p => fs.existsSync(p));
    const browser = await puppeteer.launch({
      headless: 'new',
      executablePath,
      defaultViewport: { width: 1536, height: 960 },
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--ignore-certificate-errors']
    });
    const page = await browser.newPage();
    page.on('dialog', async (d) => { try { await d.accept(); } catch (_) {} });

    await page.goto(`${WEB_BASE}/login`, { waitUntil: 'networkidle2', timeout: 60000 });
    await page.evaluate((token, u) => {
      localStorage.setItem('token', token);
      localStorage.setItem('user', JSON.stringify({
        id_user: u.id_user,
        name_frst: u.name_frst,
        apellido_pat: u.apellido_pat,
        email: u.email,
        roles: u.roles
      }));
    }, devToken, adminRow);

    async function takeShot(fileName, description) {
      const filePath = path.join(EVIDENCIA_DIR, fileName);
      await page.screenshot({ path: filePath, fullPage: false });
      report.screenshots.push({ fileName, path: filePath, description });
      console.log(`[SCREENSHOT] ${fileName}: ${description}`);
    }

    // 1. Escenario 1: Modal Visor Report (Doble Candado RRHH + Despacho)
    await page.goto(`${WEB_BASE}/crm?id_proyecto=${idProy1}`, { waitUntil: 'networkidle2', timeout: 60000 });
    await new Promise(r => setTimeout(r, 3500));
    await page.evaluate(() => {
      const b = Array.from(document.querySelectorAll('button')).find(el => (el.textContent || '').includes('Reportes Diarios de Izaje'));
      if (b) b.click();
    });
    await new Promise(r => setTimeout(r, 2500));
    await page.evaluate(() => {
      const b = Array.from(document.querySelectorAll('button')).find(el => {
        const t = (el.textContent || '').trim();
        return t.includes('Ver / Validar') || t.includes('Ver Report') || t.includes('Auditar');
      });
      if (b) b.click();
    });
    await new Promise(r => setTimeout(r, 2500));
    await takeShot('01_escenario1_visor_report_doble_candado_rrhh.png', 'Modal Visor Report Escenario 1: Secciones 1-2 bloqueadas por EDP, Sección 3 RRHH/Viáticos abierta y badge Copia Mandante');

    // 2. Escenario 1: Subtab 7 -> Modal Carátula EDP (Paso 2)
    await page.goto(`${WEB_BASE}/crm?id_proyecto=${idProy1}`, { waitUntil: 'networkidle2', timeout: 60000 });
    await new Promise(r => setTimeout(r, 3000));
    await page.evaluate(() => {
      const b = Array.from(document.querySelectorAll('button')).find(el => (el.textContent || '').includes('Valorización, ITS & Facturación'));
      if (b) b.click();
    });
    await new Promise(r => setTimeout(r, 2500));
    await page.evaluate(() => {
      const bPaso2 = Array.from(document.querySelectorAll('button')).find(el => (el.textContent || '').includes('EDP Mandante'));
      if (bPaso2) bPaso2.click();
    });
    await new Promise(r => setTimeout(r, 1500));
    await page.evaluate(() => {
      const bCar = Array.from(document.querySelectorAll('button')).find(el => (el.textContent || '').includes('Abrir Carátula EDP'));
      if (bCar) bCar.click();
    });
    await new Promise(r => setTimeout(r, 3000));
    await takeShot('02_escenario1_caratula_edp_desglose_y_fechas.png', 'Modal Carátula EDP Escenario 1: Desglose horario GRUAS TELESCOPICAS - GRUA 50 TON (9.0 hrs x $85.000 = $765.000)');

    // 3. Escenario 1: Modal ITS (Paso 1) -> Dotación Multi-Operador + Costos RRHH
    await page.goto(`${WEB_BASE}/crm?id_proyecto=${idProy1}`, { waitUntil: 'networkidle2', timeout: 60000 });
    await new Promise(r => setTimeout(r, 3000));
    await page.evaluate(() => {
      const b = Array.from(document.querySelectorAll('button')).find(el => (el.textContent || '').includes('Valorización, ITS & Facturación'));
      if (b) b.click();
    });
    await new Promise(r => setTimeout(r, 2500));
    await page.evaluate(() => {
      const bIts = Array.from(document.querySelectorAll('button')).find(el => (el.textContent || '').includes('ITS (Costos & Margen)'));
      if (bIts) bIts.click();
    });
    await new Promise(r => setTimeout(r, 2000));
    await takeShot('03_escenario1_modal_its_dotacion_y_costos.png', 'Vista ITS Escenario 1: 3 personas asignadas (Hardy Cares, Osvaldo Balboa, Diego Opazo) y costos RRHH sincronizados ($80.000)');

    // 4. Escenario 2: Visor Report con ITS Cerrado en RECIBIDO_CONTABILIDAD
    await page.goto(`${WEB_BASE}/crm?id_proyecto=${idProy2}`, { waitUntil: 'networkidle2', timeout: 60000 });
    await new Promise(r => setTimeout(r, 3000));
    await page.evaluate(() => {
      const b = Array.from(document.querySelectorAll('button')).find(el => (el.textContent || '').includes('Reportes Diarios de Izaje'));
      if (b) b.click();
    });
    await new Promise(r => setTimeout(r, 2500));
    await page.evaluate(() => {
      const b = Array.from(document.querySelectorAll('button')).find(el => {
        const t = (el.textContent || '').trim();
        return t.includes('Ver / Validar') || t.includes('Ver Report') || t.includes('Auditar');
      });
      if (b) b.click();
    });
    await new Promise(r => setTimeout(r, 2500));
    await takeShot('04_escenario2_visor_report_its_cerrado.png', 'Modal Visor Report Escenario 2: Candado doble cerrado (EDP + ITS en RECIBIDO_CONTABILIDAD)');

    // 5. Escenario 4 (Rollover 12h): Lista Reports scrolled to rows
    await page.goto(`${WEB_BASE}/crm?id_proyecto=${idProy4}`, { waitUntil: 'networkidle2', timeout: 60000 });
    await new Promise(r => setTimeout(r, 3000));
    await page.evaluate(() => {
      const b = Array.from(document.querySelectorAll('button')).find(el => (el.textContent || '').includes('Reportes Diarios de Izaje'));
      if (b) b.click();
    });
    await new Promise(r => setTimeout(r, 2500));
    await page.evaluate(() => {
      const tbl = document.querySelector('table');
      if (tbl) tbl.scrollIntoView({ behavior: 'instant', block: 'center' });
    });
    await new Promise(r => setTimeout(r, 800));
    await takeShot('05_escenario4_rollover_12h_y_nueva_jornada.png', 'Escenario Rollover 12h: jornada previa auto-cerrada en CERRADO_POR_DEFECTO y nueva jornada de hoy abierta');

    // 6. Previsualización PDF ITS dentro de ModalITS (botón Previsualizar)
    await page.goto(`${WEB_BASE}/crm?id_proyecto=${idProy1}`, { waitUntil: 'networkidle2', timeout: 60000 });
    await new Promise(r => setTimeout(r, 3000));
    await page.evaluate(() => {
      const b = Array.from(document.querySelectorAll('button')).find(el => (el.textContent || '').includes('Valorización, ITS & Facturación'));
      if (b) b.click();
    });
    await new Promise(r => setTimeout(r, 2000));
    await page.evaluate(() => {
      const bPrev = Array.from(document.querySelectorAll('button')).find(el => (el.textContent || '').includes('Previsualizar'));
      if (bPrev) bPrev.click();
    });
    await new Promise(r => setTimeout(r, 4500));
    await takeShot('06_pdf_oficial_its_3_personas_dev.png', 'Previsualizador PDF Oficial ITS en Web DEV mostrando dotación multi-operador y folio canónico');

    await browser.close();

    assertCheck(
      'UI-PUPPETEER-EVIDENCE',
      'Capturas visuales reales en DEV (6 PNGs en evidencia/) generadas sin errores',
      report.screenshots.length === 6 && report.screenshots.every(s => fs.existsSync(s.path) && fs.statSync(s.path).size > 5000),
      { total_screenshots: report.screenshots.length }
    );

    // =========================================================================
    // VERIFICACIÓN FINAL PM2 PROD INTACTO & VOLCADO SQL / CUADRATURAS
    // =========================================================================
    const pm2AfterRaw = await ssh.execCommand("su - nodeadmin -c 'pm2 jlist'");
    const pm2AfterList = JSON.parse(pm2AfterRaw.stdout.match(/\[[\s\S]*\]/)[0]);
    const pm2ProdAfter = pm2AfterList.find(p => p.pm_id === 13);
    report.pm2.after = {
      prod_id_13: { status: pm2ProdAfter?.pm2_env?.status, version: pm2ProdAfter?.pm2_env?.version, uptime: pm2ProdAfter?.pm2_env?.pm_uptime }
    };
    assertCheck(
      'POST-PROD-CANDADO',
      'Producción (PM2 ID 13) permaneció intacta sin reinicios ni alteraciones durante toda la auditoría',
      pm2ProdAfter?.pm2_env?.pm_uptime === pm2ProdBefore?.pm2_env?.pm_uptime,
      { uptime_before: pm2ProdBefore?.pm2_env?.pm_uptime, uptime_after: pm2ProdAfter?.pm2_env?.pm_uptime }
    );

    report.casos_testigo = [
      {
        escenario: 'Escenario 1: Grúa 50T Multi-Operador (3 personas), Desglose EDP, Folio Único, Doble Candado Abierto y Despacho Opt-In',
        folio: codiProy1,
        id_proyecto: idProy1,
        id_reporte_avance: idRep1,
        id_edp: idEdp1,
        numero_edp: edp1.numero_edp,
        id_its: itsCabAfterSync.id_its,
        folio_its: itsCabAfterSync.folio_its,
        estado_dev: 'EDP BORRADOR | ITS BORRADOR abierto ($80.000 costos RRHH) | Report VALIDADO_ANALISTA',
        url_dev: `${WEB_BASE}/crm?id_proyecto=${idProy1}`
      },
      {
        escenario: 'Escenario 2: ITS Cerrado Contabilidad (RECIBIDO_CONTABILIDAD) — Candado Costos ITS HTTP 409',
        folio: p2Res.rows[0].codi_proyecto,
        id_proyecto: idProy2,
        id_reporte_avance: idRep2,
        id_edp: edp2.id_edp,
        numero_edp: edp2.numero_edp,
        id_its: its2CheckRow.id_its,
        folio_its: its2CheckRow.folio_its,
        estado_dev: 'EDP BORRADOR | ITS RECIBIDO_CONTABILIDAD | Report bloqueado comercial y RRHH',
        url_dev: `${WEB_BASE}/crm?id_proyecto=${idProy2}`
      },
      {
        escenario: 'Escenario 3: Turno Nocturno < 12h protegido y cerrado 21:00 -> 08:00 (10.0 hrs)',
        folio: p3Res.rows[0].codi_proyecto,
        id_proyecto: idProy3,
        id_reporte_avance: idRep3,
        estado_dev: 'Report cerrado en CONCLUIDO / PENDIENTE_VALIDACION con 10.0 hrs operadas',
        url_dev: `${WEB_BASE}/crm?id_proyecto=${idProy3}`
      },
      {
        escenario: 'Escenario 4: [QA-REQ1203 - ESCENARIO ROLLOVER] Turno olvidado >= 12h auto-cerrado (TOPE_TURNO_12H) + nueva jornada hoy',
        folio: p4Res.rows[0].codi_proyecto,
        id_proyecto: idProy4,
        id_reporte_old: idRep4Old,
        id_reporte_new: rep4NewSql?.id_reporte_avance,
        estado_dev: 'Día previo CERRADO_POR_DEFECTO (TOPE_TURNO_12H) + Hoy JORNADA_EN_CURSO',
        url_dev: `${WEB_BASE}/crm?id_proyecto=${idProy4}`
      }
    ];

    report.sql_evidencia = {
      escenario_1_report: rep1AfterRrhh,
      escenario_1_edp_detalle_reparado: detEdp1AfterRepairSql,
      escenario_1_edp_fechas: edp1FechasSql,
      escenario_1_its_cabecera: itsCabAfterSync,
      escenario_1_its_costos: itsCostosAfterSync,
      escenario_2_its_cabecera: its2CheckRow,
      escenario_3_nocturno: rep3SqlAfter,
      escenario_4_rollover_old: rep4OldSql,
      escenario_4_rollover_new: rep4NewSql
    };

    report.cuadraturas = {
      edp_escenario_1: {
        horas_facturables: 9.0,
        tarifa_unitaria: 85000,
        neto_esperado: 765000,
        neto_obtenido: Number(detRep0.monto_subtotal),
        iva_19: Math.round(765000 * 0.19),
        total_bruto: 765000 + Math.round(765000 * 0.19)
      },
      rrhh_its_escenario_1: {
        horas_faena: 9,
        horas_flete: 1,
        horas_totales_operador: 10,
        tarifa_hora_operador: 6000,
        monto_hora_operador: 60000,
        viatico_operador: 10000,
        viatico_rigger: 10000,
        total_costos_esperado: 80000,
        total_costos_bd_its: Number(itsCabAfterSync.total_costos_operacionales),
        utilidad_bruta_its: Number(itsCabAfterSync.utilidad_bruta),
        margen_pct_its: Number(itsCabAfterSync.margen_porcentaje)
      }
    };

    fs.writeFileSync(RESULTS_FILE, JSON.stringify(report, null, 2), 'utf8');
    console.log('================================================================');
    console.log(`RESUMEN QA REQ-1203 (DEV): ${report.aserciones.filter(a => a.passed).length}/${report.aserciones.length} PASAN | FALLOS: ${failCount}`);
    console.log('================================================================');
  } finally {
    await pool.end().catch(() => {});
    ssh.dispose();
  }

  if (failCount > 0) process.exit(1);
}

main().catch((err) => {
  console.error('Error fatal en QA REQ-1203:', err);
  process.exit(1);
});
