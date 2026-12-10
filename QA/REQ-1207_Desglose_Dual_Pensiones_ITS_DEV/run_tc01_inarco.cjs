const { NodeSSH } = require('../../ejecucion/backend_remoto/node_modules/node-ssh');
const crypto = require('crypto');
const jwt = require('../../ejecucion/backend_remoto/node_modules/jsonwebtoken');
const fs = require('fs');
const path = require('path');

const DEV_JWT_SECRET = 'una_clave_super_segura_para_firma_gsp';
const DEV_JWT_ENCRYPT_SECRET = 'otra_clave_distinta_para_cifrado_gsp';

function encryptToken(token, secret) {
  const cipher = crypto.createCipheriv(
    'aes-256-cbc',
    crypto.scryptSync(secret, 'salt', 32),
    Buffer.alloc(16, 0)
  );
  let encrypted = cipher.update(token, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  return encrypted;
}

function buildAuthToken(userPayload) {
  const signed = jwt.sign(userPayload, DEV_JWT_SECRET, { expiresIn: '24h' });
  return encryptToken(signed, DEV_JWT_ENCRYPT_SECRET);
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(`ASERCION FALLIDA: ${message}`);
  }
}

async function main() {
  console.log('=== [QA-REQ1207] EJECUTANDO TC-01: PENSION 100% REEMBOLSABLE MANDANTE (OT 35 / INARCO / OC-994) ===');

  const ssh = new NodeSSH();
  await ssh.connect({
    host: '138.255.103.18',
    port: 1295,
    username: 'root',
    password: process.env.SSH_PASSWORD || 'lgbl2025.'
  });

  const token = buildAuthToken({
    id_user: 3,
    email: 'jponce@arriendosanpablo.cl',
    name_frst: 'Jorge',
    apellido_pat: 'Ponce',
    id_empresa: 9,
    roles: ['Admin', 'COORD', 'GSP_PROG', 'GSP_CONTA', 'GSP_APROB', 'ADM_COM']
  });

  async function query(sql) {
    const wrapped = `SELECT COALESCE(json_agg(t), '[]'::json) FROM (${sql.trim().replace(/;+\s*$/, '')}) t;`;
    const res = await ssh.execCommand('cd /tmp && sudo -u postgres psql -d postgres -t -A -v ON_ERROR_STOP=1', {
      stdin: wrapped
    });
    if (res.code !== 0) {
      throw new Error(`SQL Error: ${res.stderr || res.stdout}\nSQL: ${sql}`);
    }
    return JSON.parse((res.stdout || '[]').trim() || '[]');
  }

  async function callApi(method, pathUrl, body = null) {
    const tmpLocal = path.join(__dirname, `tmp_body_${Date.now()}.json`);
    const tmpRemote = `/tmp/qa_req1207_body_${Date.now()}.json`;
    let curlCmd = '';
    if (body) {
      fs.writeFileSync(tmpLocal, JSON.stringify(body), 'utf8');
      await ssh.putFile(tmpLocal, tmpRemote);
      fs.unlinkSync(tmpLocal);
      curlCmd = `curl -s -w "\\n%{http_code}" -X ${method} -H "Authorization: Bearer ${token}" -H "Content-Type: application/json" -d @${tmpRemote} "http://127.0.0.1:3006${pathUrl}" && rm -f ${tmpRemote}`;
    } else {
      curlCmd = `curl -s -w "\\n%{http_code}" -X ${method} -H "Authorization: Bearer ${token}" "http://127.0.0.1:3006${pathUrl}"`;
    }
    const res = await ssh.execCommand(curlCmd);
    const lines = res.stdout.trim().split('\n');
    const httpCode = parseInt(lines[lines.length - 1], 10);
    const rawBody = lines.slice(0, lines.length - 1).join('\n');
    if (httpCode < 200 || httpCode >= 300) {
      throw new Error(`Error API ${method} ${pathUrl} [HTTP ${httpCode}]: ${rawBody || res.stderr}`);
    }
    return JSON.parse(rawBody);
  }

  // 1. Consultar estado inicial API GET /api/operaciones/its/35
  console.log('[1/5] Consultando GET /api/operaciones/its/35 en DEV...');
  const itsInit = await callApi('GET', '/api/operaciones/its/35');
  assert(itsInit.success === true, 'GET /api/operaciones/its/35 no retornó success: true');
  assert(itsInit.data?.proyecto?.id_proyecto === 35, 'id_proyecto no es 35');
  assert(itsInit.data?.proyecto?.codi_proyecto === 'GSP-2611-00006', 'codi_proyecto no es GSP-2611-00006');
  
  const crmPen = itsInit.data.crm_pensiones;
  console.log('CRM Pensiones:', crmPen);
  assert(String(crmPen.alojamiento_costeado).toUpperCase() === 'CLIENTE', 'Alojamiento no es CLIENTE en CRM');
  assert(String(crmPen.almuerzo_costeado).toUpperCase() === 'CLIENTE', 'Almuerzo no es CLIENTE en CRM');
  assert(String(crmPen.cena_costeado).toUpperCase() === 'CLIENTE', 'Cena no es CLIENTE en CRM');

  // Obtener fechas de los 20 reportes
  const repRows = await query(`
    SELECT ra.id_reporte_avance, ra.dia_correlativo, TO_CHAR(ra.fecha_reporte, 'YYYY-MM-DD') AS fecha
    FROM sch_leangsp.tedp_reporte_avance ra
    WHERE ra.id_proyecto = 35 AND COALESCE(ra.estado_reporte, '') != 'ANULADO'
    ORDER BY ra.fecha_reporte ASC;
  `);
  console.log(`Encontrados ${repRows.length} reportes en OT 35 para construir las 40 filas de pensión.`);
  assert(repRows.length === 20, `Se esperaban 20 reportes, se obtuvieron ${repRows.length}`);

  // Construir 40 registros de pensión (20 para JOSE SOTO y 20 para ALFONSO MALDONADO)
  // Monto: almuerzo 15000, cena 15000, alojamiento 40000 = $70.000 diario por persona.
  // 40 x $70.000 = $2.800.000 total.
  const pensiones40 = [];
  for (const r of repRows) {
    pensiones40.push({
      id_costo_item: null,
      categoria: 'PENSIONES',
      fecha: r.fecha,
      id_personal: 100,
      nombre_personal: 'JOSE SOTO',
      id_equipo: 42,
      patente: 'TLXF.37-9',
      numero_oc: 'OC-994',
      concepto_detalle: 'Pensión faena Inarco Trenes',
      tipo_calculo: 'DESGLOSE_PENSION',
      monto_desayuno: 0,
      monto_almuerzo: 15000,
      monto_cena: 15000,
      monto_alojamiento: 40000,
      monto_traslado: 0,
      monto_total: 0,
      monto_total_gsp: 0,
      monto_total_cliente: 70000,
      monto_egreso_terreno: 70000
    });
    pensiones40.push({
      id_costo_item: null,
      categoria: 'PENSIONES',
      fecha: r.fecha,
      id_personal: 21,
      nombre_personal: 'ALFONSO MALDONADO',
      id_equipo: 42,
      patente: 'TLXF.37-9',
      numero_oc: 'OC-994',
      concepto_detalle: 'Pensión faena Inarco Trenes',
      tipo_calculo: 'DESGLOSE_PENSION',
      monto_desayuno: 0,
      monto_almuerzo: 15000,
      monto_cena: 15000,
      monto_alojamiento: 40000,
      monto_traslado: 0,
      monto_total: 0,
      monto_total_gsp: 0,
      monto_total_cliente: 70000,
      monto_egreso_terreno: 70000
    });
  }
  assert(pensiones40.length === 40, `Se esperaban 40 filas, hay ${pensiones40.length}`);

  // 2. Preparar payload para POST /api/operaciones/its/guardar
  console.log('[2/5] Enviando POST /api/operaciones/its/guardar en DEV con 40 filas de pensión...');
  const cabeceraGuardar = {
    id_its: itsInit.data?.its?.id_its || null,
    folio_its: 'ITS-GSP-2611-00006-001',
    tipo_contexto: 'RURAL',
    horas_minimas_pactadas: 8,
    valor_hora_pactado: 55000,
    valor_flete_pactado: 0,
    total_horas_report: 160,
    total_ingresos_horas: 8800000,
    total_ingresos_fletes: 0,
    total_ingresos_facturables: 8800000,
    total_costos_operacionales: 0,
    utilidad_bruta: 8800000,
    margen_porcentaje: 100,
    plantilla_tipo: 'RURAL',
    observaciones: 'Certificación QA REQ-1207: Desglose Dual Pensiones Inarco OC-994'
  };

  const costosGuardar = {
    ...(itsInit.data.costos || {}),
    pensiones: pensiones40
  };

  const payloadGuardar = {
    id_proyecto: 35,
    cabecera: cabeceraGuardar,
    jornadas: itsInit.data.jornadas || [],
    costos: costosGuardar
  };

  const respGuardar = await callApi('POST', '/api/operaciones/its/guardar', payloadGuardar);
  assert(respGuardar.success === true, `Fallo guardar ITS: ${JSON.stringify(respGuardar)}`);
  const idItsSaved = respGuardar.id_its || respGuardar.data?.id_its;
  console.log(`ITS Guardado con éxito. id_its = ${idItsSaved}`);

  // 3. Verificación de Caja Blanca en Base de Datos sch_leangsp
  console.log('[3/5] Verificación de Caja Blanca en PostgreSQL sch_leangsp...');
  const itsDb = await query(`
    SELECT id_its, id_proyecto, folio_its, estado_its,
           total_costos_operacionales, total_ingresos_facturables,
           utilidad_bruta, margen_porcentaje
    FROM sch_leangsp.tits_informe_termino
    WHERE id_its = ${idItsSaved};
  `);
  console.log('Cabecera ITS en BD:', JSON.stringify(itsDb[0], null, 2));

  // INV-PEN-01: El costo operacional debe ser 0 en pensiones
  const penDb = await query(`
    SELECT count(*) as total_filas,
           SUM(COALESCE(monto_total, 0)) as suma_monto_total_gsp,
           SUM(COALESCE(monto_almuerzo, 0) + COALESCE(monto_cena, 0) + COALESCE(monto_alojamiento, 0)) as suma_egreso_terreno,
           STRING_AGG(DISTINCT numero_oc, ', ') as ocs,
           STRING_AGG(DISTINCT nombre_personal, ', ') as personas
    FROM sch_leangsp.tits_costo_operacional
    WHERE id_its = ${idItsSaved} AND UPPER(categoria) = 'PENSIONES';
  `);
  console.log('Pensiones en BD:', JSON.stringify(penDb[0], null, 2));

  assert(Number(penDb[0].total_filas) === 40, `Esperaba 40 filas en BD, hay ${penDb[0].total_filas}`);
  assert(Number(penDb[0].suma_monto_total_gsp) === 0, `INV-PEN-01 violada: suma_monto_total_gsp en BD debe ser 0, obtuvo ${penDb[0].suma_monto_total_gsp}`);
  assert(Number(penDb[0].suma_egreso_terreno) === 2800000, `Egreso de terreno debe ser 2.800.000, obtuvo ${penDb[0].suma_egreso_terreno}`);
  assert(penDb[0].ocs.includes('OC-994'), 'OC-994 no encontrada en BD');
  assert(penDb[0].personas.includes('JOSE SOTO'), 'JOSE SOTO no encontrado en BD');
  assert(penDb[0].personas.includes('ALFONSO MALDONADO'), 'ALFONSO MALDONADO no encontrado en BD');

  // Verificar auditoría en concepto_detalle
  const auditSample = await query(`
    SELECT concepto_detalle FROM sch_leangsp.tits_costo_operacional
    WHERE id_its = ${idItsSaved} AND UPPER(categoria) = 'PENSIONES'
    LIMIT 1;
  `);
  console.log('Muestra concepto_detalle con metadata AUDIT:', auditSample[0].concepto_detalle);
  assert(auditSample[0].concepto_detalle.includes('<!--AUDIT:'), 'Falta etiqueta <!--AUDIT: en concepto_detalle');
  assert(auditSample[0].concepto_detalle.includes('"monto_total_gsp":0'), 'Falta monto_total_gsp:0 en AUDIT');
  assert(auditSample[0].concepto_detalle.includes('"monto_total_cliente":70000'), 'Falta monto_total_cliente:70000 en AUDIT');

  // 4. Recargar API GET /api/operaciones/its/35
  console.log('[4/5] Verificando recarga de API GET /api/operaciones/its/35...');
  const itsReload = await callApi('GET', '/api/operaciones/its/35');
  assert(itsReload.success === true, 'Fallo reload GET /api/operaciones/its/35');
  const resPen = itsReload.data?.resumen_pensiones;
  console.log('Resumen Pensiones API:', JSON.stringify(resPen, null, 2));
  assert(resPen.total_gsp === 0, `resumen_pensiones.total_gsp debe ser 0, obtuvo ${resPen.total_gsp}`);
  assert(resPen.total_mandante_reembolsable === 2800000, `resumen_pensiones.total_mandante_reembolsable debe ser 2800000, obtuvo ${resPen.total_mandante_reembolsable}`);
  assert(resPen.total_egreso_terreno === 2800000, `resumen_pensiones.total_egreso_terreno debe ser 2800000, obtuvo ${resPen.total_egreso_terreno}`);
  assert(resPen.ocs.includes('OC-994'), 'resumen_pensiones.ocs debe contener OC-994');

  // 5. Descargar y auditar PDF oficial GET /api/operaciones/its/35/pdf
  console.log('[5/5] Descargando y auditando PDF oficial GET /api/operaciones/its/35/pdf...');
  const tmpPdf = `/tmp/its_35_${Date.now()}.pdf`;
  const tmpTxt = `${tmpPdf}.txt`;
  const pdfCurl = `curl -s -f -H "Authorization: Bearer ${token}" "http://127.0.0.1:3006/api/operaciones/its/35/pdf" -o ${tmpPdf} && pdftotext -layout ${tmpPdf} ${tmpTxt} && cat ${tmpTxt}`;
  const pdfRes = await ssh.execCommand(pdfCurl);
  assert(pdfRes.code === 0, `Error generando PDF: ${pdfRes.stderr || pdfRes.stdout}`);
  const pdfText = pdfRes.stdout;

  // Guardar copia local del PDF y su texto
  const localPdfPath = path.join(__dirname, 'evidencia', 'TC01_ITS_OT35_Inarco_OC994.pdf');
  const localTxtPath = path.join(__dirname, 'evidencia', 'TC01_ITS_OT35_Inarco_OC994.txt');
  await ssh.getFile(localPdfPath, tmpPdf);
  fs.writeFileSync(localTxtPath, pdfText, 'utf8');
  await ssh.execCommand(`rm -f ${tmpPdf} ${tmpTxt}`);
  console.log(`PDF y texto guardados en ${localPdfPath} y ${localTxtPath}`);

  // Aserciones sobre el contenido textual del PDF
  console.log('Verificando aserciones en texto del PDF...');
  
  // a) Bloque "PENSIONES Y ALOJAMIENTO FAENA" NO fue suprimido
  assert(pdfText.includes('PENSIONES Y ALOJAMIENTO FAENA') || pdfText.includes('PENSIONES Y ALOJAMIENTO'), 'PDF no contiene el bloque PENSIONES Y ALOJAMIENTO FAENA');
  console.log('✓ Bloque PENSIONES Y ALOJAMIENTO FAENA presente');

  // b) Contiene OC-994, JOSE SOTO y ALFONSO MALDONADO
  assert(pdfText.includes('OC-994'), 'PDF no contiene la Orden de Compra OC-994');
  assert(pdfText.includes('JOSE SOTO'), 'PDF no contiene a JOSE SOTO');
  assert(pdfText.includes('ALFONSO MALDONADO'), 'PDF no contiene a ALFONSO MALDONADO');
  console.log('✓ OC-994, JOSE SOTO y ALFONSO MALDONADO presentes en la grilla del PDF');

  // c) Columna Costo GSP ($) totaliza $0 y Mandante ($) totaliza $2.800.000
  assert(pdfText.includes('$0') || pdfText.includes('$ 0'), 'PDF no muestra $0 en Costo GSP');
  assert(pdfText.includes('2.800.000'), 'PDF no muestra $2.800.000 en reembolsable mandante');
  console.log('✓ Sumatorias $0 Costo GSP y $2.800.000 Mandante presentes');

  // d) Resumen Financiero B
  assert(pdfText.includes('Pensiones y Alojamiento (Cargo GSP)') || pdfText.includes('Pensiones y Alojamiento:'), 'Falta fila de pensiones en Cuadro B');
  assert(pdfText.includes('Pensiones a Reembolsar Mandante') || pdfText.includes('reembolsar mandante') || pdfText.includes('Pensiones a Reembolsar Mandante (OC-994)'), 'Falta sub-fila ↳ Pensiones a Reembolsar Mandante');
  console.log('✓ Fila y sub-fila de reembolso en Resumen Financiero B verificadas');

  // e) Totalización de desembolsos
  assert(pdfText.includes('GASTOS REEMBOLSABLES MANDANTE') || pdfText.includes('GASTOS REEMBOLSABLES'), 'Falta fila GASTOS REEMBOLSABLES MANDANTE');
  assert(pdfText.includes('TOTAL EGRESOS DESEMBOLSADOS TERRENO'), 'Falta fila TOTAL EGRESOS DESEMBOLSADOS TERRENO');
  console.log('✓ Conciliación de desembolsos passthrough verificada en PDF');

  console.log('=== TC-01: 100% EXITOSO Y CERTIFICADO CON CERO CONFIANZA ===');

  ssh.dispose();
  return {
    id_its: idItsSaved,
    id_proyecto: 35,
    folio_its: 'ITS-GSP-2611-00006-001',
    total_filas: 40,
    costo_gsp: 0,
    reembolsable_mandante: 2800000,
    egreso_terreno: 2800000,
    oc: 'OC-994',
    personas: ['JOSE SOTO', 'ALFONSO MALDONADO']
  };
}

main().catch(err => {
  console.error('ERROR EN TC-01:', err);
  process.exit(1);
});
