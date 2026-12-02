const { NodeSSH } = require('../../ejecucion/backend_remoto/node_modules/node-ssh');
const crypto = require('crypto');
const jwt = require('../../ejecucion/backend_remoto/node_modules/jsonwebtoken');
const fs = require('fs');
const path = require('path');

const QA_DIR = __dirname;
const EVIDENCIA_DIR = path.join(QA_DIR, 'evidencia');

const DEV_JWT_SECRET = 'una_clave_super_segura_para_firma_gsp';
const DEV_JWT_ENCRYPT_SECRET = 'otra_clave_distinta_para_cifrado_gsp';

function buildAuthToken(userPayload) {
  const signed = jwt.sign(userPayload, DEV_JWT_SECRET, { expiresIn: '24h' });
  const cipher = crypto.createCipheriv(
    'aes-256-cbc',
    crypto.scryptSync(DEV_JWT_ENCRYPT_SECRET, 'salt', 32),
    Buffer.alloc(16, 0)
  );
  let encrypted = cipher.update(signed, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  return encrypted;
}

function assert(cond, msg) {
  if (!cond) throw new Error(`ASERCION FALLIDA: ${msg}`);
}

const ssh = new NodeSSH();

// SOLO SELECT permitido para auditoría de Caja Blanca (Cero INSERT/UPDATE/DELETE)
async function runSqlSelect(sql) {
  const trimmed = sql.trim().replace(/;+\s*$/, '');
  if (!/^(SELECT|WITH)\b/i.test(trimmed)) {
    throw new Error('POLITICA CERO TRAMPAS: Solo se permiten consultas SELECT en BD.');
  }
  const wrapped = `SELECT COALESCE(json_agg(t), '[]'::json) FROM (${trimmed}) t;`;
  const res = await ssh.execCommand('cd /tmp && sudo -u postgres psql -d postgres -t -A -v ON_ERROR_STOP=1', {
    stdin: wrapped
  });
  if (res.code !== 0) {
    throw new Error(`Error SQL SELECT: ${res.stderr || res.stdout}\nSQL: ${sql}`);
  }
  return JSON.parse((res.stdout || '[]').trim() || '[]');
}

async function callDevApi(method, apiPath, { token = null, body = null } = {}) {
  const payloadJson = JSON.stringify({
    method,
    url: `http://127.0.0.1:3006${apiPath}`,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body !== null ? { 'Content-Type': 'application/json' } : {})
    },
    body: body !== null ? JSON.stringify(body) : null
  });
  const b64 = Buffer.from(payloadJson, 'utf8').toString('base64');
  const script = `
    const http = require('http');
    const reqCfg = JSON.parse(Buffer.from('${b64}', 'base64').toString('utf8'));
    const u = new URL(reqCfg.url);
    const req = http.request({
      hostname: u.hostname,
      port: u.port,
      path: u.pathname + u.search,
      method: reqCfg.method,
      headers: reqCfg.headers
    }, (resp) => {
      const chunks = [];
      resp.on('data', c => chunks.push(c));
      resp.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        let json = null;
        try { json = JSON.parse(text); } catch (_) {}
        console.log(JSON.stringify({ status: resp.statusCode, ok: resp.statusCode >= 200 && resp.statusCode < 300, json, rawText: json ? null : text.slice(0, 1200) }));
      });
    });
    req.on('error', e => { console.error(e); process.exit(1); });
    if (reqCfg.body) req.write(reqCfg.body);
    req.end();
  `;
  const res = await ssh.execCommand('/home/nodeadmin/.nvm/versions/node/v16.20.2/bin/node -', { stdin: script });
  if (res.code !== 0) {
    throw new Error(`Error HTTP ${method} ${apiPath}: ${res.stderr || res.stdout}`);
  }
  return JSON.parse(res.stdout.trim());
}

async function downloadAndExtractPdf(apiPath, token, localName) {
  const remotePdfTmp = `/tmp/qa_req1209_${localName}.pdf`;
  const remoteTxtTmp = `/tmp/qa_req1209_${localName}.txt`;
  const dlRes = await ssh.execCommand(`
    curl -s -f -w "\\nHTTP:%{http_code}" -H "Authorization: Bearer ${token}" "http://127.0.0.1:3006${apiPath}" -o ${remotePdfTmp} && \
    pdftotext -layout ${remotePdfTmp} ${remoteTxtTmp}
  `);
  if (dlRes.code !== 0) {
    throw new Error(`Error descargando PDF ${apiPath}: ${dlRes.stderr || dlRes.stdout}`);
  }
  const localPdf = path.join(EVIDENCIA_DIR, `${localName}.pdf`);
  const localTxt = path.join(EVIDENCIA_DIR, `${localName}.txt`);
  await ssh.getFile(localPdf, remotePdfTmp);
  await ssh.getFile(localTxt, remoteTxtTmp);
  await ssh.execCommand(`rm -f ${remotePdfTmp} ${remoteTxtTmp}`);
  return fs.readFileSync(localTxt, 'utf8');
}

async function main() {
  if (!fs.existsSync(EVIDENCIA_DIR)) fs.mkdirSync(EVIDENCIA_DIR, { recursive: true });

  await ssh.connect({
    host: '138.255.103.18',
    port: 1295,
    username: 'root',
    password: process.env.SSH_PASSWORD || 'lgbl2025.'
  });

  const tokenAdmin = buildAuthToken({
    id_user: 3,
    email: 'jponce@arriendosanpablo.cl',
    name_frst: 'Jorge',
    apellido_pat: 'Ponce',
    id_empresa: 9,
    roles: ['Admin', 'COORD', 'GSP_PROG', 'GSP_CONTA', 'GSP_APROB', 'ADM_COM']
  });
  const tokenAnalista = buildAuthToken({
    id_user: 65,
    email: 'controlflota@arriendosanpablo.cl',
    name_frst: 'Yiara',
    apellido_pat: 'Mendoza',
    id_empresa: 9,
    roles: ['GSP_EJEC', 'GSP_PROG', 'COORD', 'Admin']
  });
  const tokenConta = buildAuthToken({
    id_user: 61,
    email: 'mseguel@arriendosanpablo.cl',
    name_frst: 'Maritza',
    apellido_pat: 'Seguel',
    id_empresa: 9,
    roles: ['GSP_CONTA', 'USR-CONSENT', 'Admin']
  });

  const usersFes = await runSqlSelect(`
    SELECT id_user, pass_hash_fes FROM sch_leangsp.tsec_users WHERE id_user IN (3, 61, 65)
  `);
  const fesByUser = Object.fromEntries(usersFes.map(u => [Number(u.id_user), u.pass_hash_fes]));

  const evidencia = {
    fecha_ejecucion: new Date().toISOString(),
    ambiente: 'DEV (lg-gsp-dev / sch_leangsp)',
    tc01: {},
    tc02: {},
    tc03: {}
  };

  // =========================================================================
  // TC-01: Rental Diario Sin Operador (Cobro Corrido Sin Reports E2E)
  // =========================================================================
  console.log('\n=== [TC-01] Creando Cotización RENTAL Diario Sin Operador vía API ===');
  const tc01Create = await callDevApi('POST', '/api/proyectos/preventa', {
    token: tokenAdmin,
    body: {
      nombre_proyecto: '[QA-REQ1209 - TC01] Rental Diario Sin Operador',
      objetivo_proyecto: 'Certificación QA REQ-1209 TC-01: 7 días x $90.000 + Traslado $200.000 = $830.000 Neto',
      fecha_plan_ini: '2026-11-10',
      fecha_plan_fin: '2026-11-16',
      duracion_plan: 7,
      id_empresa: 9,
      id_empresa_cliente: 15,
      json_field: {
        crm_v1: {
          categoria_servicio: 'RENTAL',
          linea_servicio: 'RENTAL',
          sin_operador: true,
          moneda: 'CLP',
          obra_nombre: '[QA-REQ1209 - TC01] Obra Rental Diario 7d',
          obra_direccion: 'Av. Industrial 1200, Lampa',
          obra_ciudad: 'LAMPA',
          distancia_km: 22,
          requiere_oc_hes: false,
          regimen_operacional: 'URBANO',
          id_vendedor: 3,
          vendedor_email: 'jponce@arriendosanpablo.cl',
          vendedor_nombre: 'Jorge Ponce',
          tipo_pago: 'Crédito 30 Días',
          condicion_servicio: 'programado',
          validez_dias: 10,
          monto_neto: 830000,
          lineas_servicio: [
            {
              id: 1,
              tipo: 'RENTAL',
              subcategoria: 'PLATAFORMA / ALZAHOMBRE RENTAL',
              descripcion: 'Arriendo Plataforma Articulada JLG 450AJ Sin Operador',
              unidad: 'Valor Fijo Diario',
              cantidad: 1,
              cantidad_dias: 7,
              dias: 7,
              valorUnitario: 90000,
              subtotal: 630000,
              sin_operador: true
            },
            {
              id: 2,
              tipo: 'TRASLADO',
              subcategoria: 'TRASLADO IDA/VUELTA',
              descripcion: 'Traslado Ida y Vuelta Plataforma a Faena',
              unidad: 'Valor Fijo',
              cantidad: 1,
              valorUnitario: 200000,
              subtotal: 200000
            }
          ]
        }
      }
    }
  });
  assert(tc01Create.ok, `TC-01 createProyectoPreventa falló: ${JSON.stringify(tc01Create)}`);
  const idTC01 = Number(tc01Create.json.proyecto.id_proyecto);
  const codTC01 = tc01Create.json.proyecto.codi_proyecto;
  console.log(`TC-01 creado: id_proyecto=${idTC01}, codi_proyecto=${codTC01}`);

  // 1.2 Generar PDF Cotización y validar subtotal $630.000
  const tc01GenCot = await callDevApi('POST', `/api/proyectos/${idTC01}/generar-cotizacion`, {
    token: tokenAdmin,
    body: { monto: 830000 }
  });
  assert(tc01GenCot.ok, `TC-01 generar-cotizacion falló: ${JSON.stringify(tc01GenCot)}`);
  const cotPdfUrl = tc01GenCot.json.cotizacion.url;
  const cotPdfText = await downloadAndExtractPdf(cotPdfUrl, tokenAdmin, 'tc01_cotizacion');
  const cotNorm = cotPdfText.replace(/\s+/g, ' ');
  assert(cotNorm.includes('630.000'), `TC-01 PDF Cotización no muestra subtotal 630.000! Texto: ${cotNorm.slice(0, 600)}`);
  assert(cotNorm.includes('830.000'), `TC-01 PDF Cotización no muestra total 830.000!`);
  console.log('TC-01 PDF Cotización OK: contiene 630.000 y 830.000');

  // 1.3 Pasar a OT y confirmar asignación de equipo sin operador titular -> Estado 5
  const tc01GenOt = await callDevApi('POST', `/api/proyectos/${idTC01}/generar-ot`, {
    token: tokenAdmin,
    body: {}
  });
  assert(tc01GenOt.ok, `TC-01 generar-ot falló: ${JSON.stringify(tc01GenOt)}`);

  const tc01Asig = await callDevApi('PUT', `/api/proyectos/${idTC01}/asignaciones/operativa`, {
    token: tokenAdmin,
    body: {
      equipos_principales: [
        {
          id_equipo: 95,
          rol_equipo: 'Equipo Rental Principal',
          sin_operador: true,
          fecha_plan_ini: '2026-11-10',
          fecha_plan_fin: '2026-11-16'
        }
      ],
      equipos_auxiliares: [],
      especialistas: [],
      fecha_salida_plan: '2026-11-10',
      fecha_fin_plan: '2026-11-16',
      confirmar_ot: true
    }
  });
  assert(tc01Asig.ok, `TC-01 asignaciones/operativa falló: ${JSON.stringify(tc01Asig)}`);

  const dbTC01Estado5 = await runSqlSelect(`SELECT id_proyecto, id_proyecto_estado FROM sch_leangsp.tpry_proyecto WHERE id_proyecto = ${idTC01}`);
  assert(Number(dbTC01Estado5[0].id_proyecto_estado) === 5, `TC-01 esperaba Estado 5, obtuvo ${dbTC01Estado5[0].id_proyecto_estado}`);

  const pcTC01 = await callDevApi('GET', '/api/operaciones/edp/perspectiva-contabilidad', { token: tokenConta });
  assert(pcTC01.ok, `perspectiva-contabilidad falló: ${JSON.stringify(pcTC01)}`);
  const rowPC01 = (pcTC01.json?.data?.procesos || []).find(p => Number(p.id_proyecto) === idTC01);
  assert(rowPC01, `TC-01 no aparece en perspectiva-contabilidad`);
  assert(rowPC01.semaforo_contable === 'EN_ARRIENDO_RENTAL', `TC-01 semaforo_contable esperado EN_ARRIENDO_RENTAL, obtuvo ${rowPC01.semaforo_contable}`);
  console.log('TC-01 Estado 5 + EN_ARRIENDO_RENTAL verificado OK');

  // 1.4 Emitir EDP con 0 reports diarios (7 días x $90.000 + $200.000 traslado = $830.000)
  const tc01Edp = await callDevApi('POST', '/api/operaciones/edp/emitir-corte', {
    token: tokenAnalista,
    body: {
      id_proyecto: idTC01,
      tipo_emision: 'CIERRE_MENSUAL',
      naturaleza_edp: 'DE_COBRO',
      fecha_corte_inicio: '2026-11-10',
      fecha_corte_fin: '2026-11-16',
      dias_arriendo_cobrados: 7,
      reportes_ids: [],
      incluir_traslado: true,
      cerrar_ot_al_facturar: false,
      observaciones: '[QA-REQ1209 TC-01] Arriendo corrido 7 días sin operador + traslado'
    }
  });
  assert(tc01Edp.ok, `TC-01 emitir-corte falló (${tc01Edp.status}): ${JSON.stringify(tc01Edp)}`);
  const edpTC01 = tc01Edp.json.data || tc01Edp.json.edp;
  const idEdpTC01 = Number(edpTC01.id_edp);
  assert(Number(edpTC01.monto_neto) === 830000, `TC-01 monto_neto esperado 830000, obtuvo ${edpTC01.monto_neto}`);
  assert(Number(edpTC01.monto_iva) === 157700, `TC-01 monto_iva esperado 157700, obtuvo ${edpTC01.monto_iva}`);
  assert(Number(edpTC01.monto_total) === 987700, `TC-01 monto_total esperado 987700, obtuvo ${edpTC01.monto_total}`);

  const dbEdpTC01 = await runSqlSelect(`SELECT id_edp, numero_edp, monto_neto, monto_iva, monto_total, dias_arriendo_cobrados, estado_edp FROM sch_leangsp.tedp_estado_pago WHERE id_edp = ${idEdpTC01}`);
  assert(Number(dbEdpTC01[0].dias_arriendo_cobrados) === 7, `TC-01 dias_arriendo_cobrados BD esperado 7, obtuvo ${dbEdpTC01[0].dias_arriendo_cobrados}`);

  const edpPdfText1 = await downloadAndExtractPdf(`/api/operaciones/edp/${idEdpTC01}/pdf`, tokenAnalista, 'tc01_edp');
  const edpNorm1 = edpPdfText1.replace(/\s+/g, ' ').toUpperCase();
  assert(edpNorm1.includes('PERÍODO DE ARRIENDO CORRIDO') || edpNorm1.includes('PERIODO DE ARRIENDO CORRIDO'), `TC-01 PDF EDP no muestra cuadro Período de Arriendo Corrido`);
  assert(!edpNorm1.includes('OPERADOR NO ASIGNADO') && !edpNorm1.includes('SIN JORNADAS REGISTRADAS'), `TC-01 PDF EDP muestra tabla vacía de jornadas!`);
  console.log('TC-01 EDP 0 reports ($830.000 + IVA = $987.700) y PDF EDP verificados OK');

  // 1.5 Cerrar operación -> Estado 6, ITS hidratado $830.000 + PDF ITS, visar EDP y registrar DTE -> Estado 7
  const tc01CerrarOp = await callDevApi('POST', `/api/proyectos/${idTC01}/cerrar-operacion`, {
    token: tokenAnalista,
    body: { observaciones: 'Cierre operacional TC-01 Rental Diario' }
  });
  assert(tc01CerrarOp.ok, `TC-01 cerrar-operacion falló (${tc01CerrarOp.status}): ${JSON.stringify(tc01CerrarOp)}`);

  const tc01ItsGet = await callDevApi('GET', `/api/operaciones/its/${idTC01}`, { token: tokenAnalista });
  assert(tc01ItsGet.ok, `TC-01 GET ITS falló: ${JSON.stringify(tc01ItsGet)}`);
  const itsData1 = tc01ItsGet.json.data || tc01ItsGet.json;
  const totalIngIts1 = Number(itsData1.its?.total_ingresos_facturables ?? itsData1.cabecera?.total_ingresos ?? itsData1.total_ingresos ?? itsData1.resumen?.total_ingresos ?? 0);
  assert(totalIngIts1 === 830000, `TC-01 ITS total_ingresos esperado 830000, obtuvo ${totalIngIts1}`);

  const tc01ItsSave = await callDevApi('POST', '/api/operaciones/its/guardar', {
    token: tokenAnalista,
    body: {
      id_proyecto: idTC01,
      cabecera: {
        ...(itsData1.its || itsData1.cabecera || {}),
        id_proyecto: idTC01,
        total_ingresos_facturables: totalIngIts1,
        observaciones: '[QA-REQ1209 TC-01] ITS Rental Diario 7d sin reports'
      },
      jornadas: itsData1.jornadas || [],
      costos: itsData1.costos || []
    }
  });
  assert(tc01ItsSave.ok, `TC-01 POST ITS guardar falló: ${JSON.stringify(tc01ItsSave)}`);

  const itsPdfText1 = await downloadAndExtractPdf(`/api/operaciones/its/preview-pdf/${idTC01}`, tokenAnalista, 'tc01_its');
  assert(itsPdfText1.replace(/\s+/g, ' ').includes('830.000'), `TC-01 PDF ITS no muestra 830.000`);

  const tc01Firma1 = await callDevApi('POST', '/api/operaciones/edp/firmar-paso', {
    token: tokenAnalista,
    body: {
      id_proyecto: idTC01,
      id_user: 65,
      paso: 1,
      accion: 'FIRMAR',
      pass_fes: fesByUser[65],
      observaciones: 'V°B° Control de Gestión TC-01'
    }
  });
  assert(tc01Firma1.ok, `TC-01 firmar-paso 1 falló: ${JSON.stringify(tc01Firma1)}`);

  const tc01Dte = await callDevApi('POST', `/api/operaciones/edp/proyecto/${idTC01}/soporte-documental`, {
    token: tokenConta,
    body: {
      id_proyecto: idTC01,
      id_user: 61,
      declarar_facturado: true,
      factura: {
        folio_dte: `9912091`,
        fecha_emision: '2026-11-17',
        rut_emisor: '52.004.162-1',
        empresa_facturadora: 'Grúas San Pablo',
        cliente_receptor_rut: '91440000-7',
        cliente_receptor_nombre: 'FORESTAL MININCO S.A.',
        monto_neto: 830000,
        monto_iva: 157700,
        monto_total: 987700,
        modalidad_facturacion: 'CIERRE_TOTAL',
        observaciones: 'Facturación DTE TC-01 Rental Diario'
      }
    }
  });
  assert(tc01Dte.ok, `TC-01 soporte-documental DTE falló: ${JSON.stringify(tc01Dte)}`);

  const dbTC01Final = await runSqlSelect(`SELECT id_proyecto, id_proyecto_estado FROM sch_leangsp.tpry_proyecto WHERE id_proyecto = ${idTC01}`);
  assert(Number(dbTC01Final[0].id_proyecto_estado) === 7, `TC-01 esperaba Estado 7 tras DTE, obtuvo ${dbTC01Final[0].id_proyecto_estado}`);
  console.log('TC-01 COMPLETADO 100% -> Estado 7 Facturado OK');

  evidencia.tc01 = {
    id_proyecto: idTC01,
    codi_proyecto: codTC01,
    id_edp: idEdpTC01,
    edp_neto: Number(edpTC01.monto_neto),
    edp_iva: Number(edpTC01.monto_iva),
    edp_total: Number(edpTC01.monto_total),
    dias_arriendo_cobrados: Number(dbEdpTC01[0].dias_arriendo_cobrados),
    its_total_ingresos: totalIngIts1,
    estado_final: Number(dbTC01Final[0].id_proyecto_estado)
  };

  // =========================================================================
  // TC-02: Rental Mensual + Extensión Proporcional Base 30 Días (38 días en 2 Cortes)
  // =========================================================================
  console.log('\n=== [TC-02] Creando Cotización RENTAL Mensual ($1.500.000/mes) ===');
  const tc02Create = await callDevApi('POST', '/api/proyectos/preventa', {
    token: tokenAdmin,
    body: {
      nombre_proyecto: '[QA-REQ1209 - TC02] Rental Mensual 38 Días Multi-Corte',
      objetivo_proyecto: 'Certificación QA REQ-1209 TC-02: 1 mes x $1.500.000 + extensión 8 días ($400.000) = $1.900.000',
      fecha_plan_ini: '2026-11-01',
      fecha_plan_fin: '2026-12-08',
      duracion_plan: 38,
      id_empresa: 9,
      id_empresa_cliente: 15,
      json_field: {
        crm_v1: {
          categoria_servicio: 'RENTAL',
          linea_servicio: 'RENTAL',
          sin_operador: true,
          moneda: 'CLP',
          obra_nombre: '[QA-REQ1209 - TC02] Obra Rental Mensual 38d',
          obra_direccion: 'Parque Enea, Pudahuel',
          obra_ciudad: 'PUDAHUEL',
          distancia_km: 18,
          requiere_oc_hes: false,
          regimen_operacional: 'URBANO',
          id_vendedor: 3,
          vendedor_email: 'jponce@arriendosanpablo.cl',
          vendedor_nombre: 'Jorge Ponce',
          tipo_pago: 'Crédito 30 Días',
          condicion_servicio: 'programado',
          validez_dias: 10,
          monto_neto: 1500000,
          lineas_servicio: [
            {
              id: 1,
              tipo: 'RENTAL',
              subcategoria: 'PLATAFORMA / ALZAHOMBRE RENTAL',
              descripcion: 'Arriendo Mensual Plataforma JLG 450AJ Sin Operador (Base 30 días)',
              unidad: 'Valor Fijo Mensual',
              cantidad: 1,
              valorUnitario: 1500000,
              subtotal: 1500000,
              sin_operador: true
            }
          ]
        }
      }
    }
  });
  assert(tc02Create.ok, `TC-02 createProyectoPreventa falló: ${JSON.stringify(tc02Create)}`);
  const idTC02 = Number(tc02Create.json.proyecto.id_proyecto);
  const codTC02 = tc02Create.json.proyecto.codi_proyecto;
  console.log(`TC-02 creado: id_proyecto=${idTC02}, codi_proyecto=${codTC02}`);

  assert((await callDevApi('POST', `/api/proyectos/${idTC02}/generar-cotizacion`, { token: tokenAdmin, body: { monto: 1500000 } })).ok, 'TC-02 generar-cotizacion falló');
  assert((await callDevApi('POST', `/api/proyectos/${idTC02}/generar-ot`, { token: tokenAdmin, body: {} })).ok, 'TC-02 generar-ot falló');
  assert((await callDevApi('PUT', `/api/proyectos/${idTC02}/asignaciones/operativa`, {
    token: tokenAdmin,
    body: {
      equipos_principales: [
        {
          id_equipo: 96,
          rol_equipo: 'Equipo Rental Principal',
          sin_operador: true,
          fecha_plan_ini: '2026-11-01',
          fecha_plan_fin: '2026-12-08'
        }
      ],
      equipos_auxiliares: [],
      especialistas: [],
      fecha_salida_plan: '2026-11-01',
      fecha_fin_plan: '2026-12-08',
      confirmar_ot: true
    }
  })).ok, 'TC-02 asignaciones/operativa falló');

  // Corte 1: Primeros 30 días (2026-11-01 a 2026-11-30) -> $1.500.000
  const tc02Edp1 = await callDevApi('POST', '/api/operaciones/edp/emitir-corte', {
    token: tokenAnalista,
    body: {
      id_proyecto: idTC02,
      tipo_emision: 'PARCIAL_AVANCE',
      naturaleza_edp: 'DE_COBRO',
      fecha_corte_inicio: '2026-11-01',
      fecha_corte_fin: '2026-11-30',
      dias_arriendo_cobrados: 30,
      reportes_ids: [],
      incluir_traslado: false,
      cerrar_ot_al_facturar: false,
      observaciones: '[QA-REQ1209 TC-02] Corte 1 Mensual 30 días'
    }
  });
  assert(tc02Edp1.ok, `TC-02 Corte 1 falló: ${JSON.stringify(tc02Edp1)}`);
  const edpTC02_1 = tc02Edp1.json.data || tc02Edp1.json.edp;
  assert(Number(edpTC02_1.monto_neto) === 1500000, `TC-02 Corte 1 monto_neto esperado 1500000, obtuvo ${edpTC02_1.monto_neto}`);

  assert((await callDevApi('POST', '/api/operaciones/edp/firmar-paso', {
    token: tokenAnalista,
    body: { id_proyecto: idTC02, id_user: 65, paso: 1, accion: 'FIRMAR', pass_fes: fesByUser[65], observaciones: 'V°B° Corte 1 Mensual' }
  })).ok, 'TC-02 firmar-paso 1 falló');

  const tc02Dte1 = await callDevApi('POST', `/api/operaciones/edp/proyecto/${idTC02}/soporte-documental`, {
    token: tokenConta,
    body: {
      id_proyecto: idTC02,
      id_user: 61,
      declarar_facturado: true,
      modalidad_facturacion: 'ARRIENDO_MENSUAL',
      factura: {
        folio_dte: '9912092',
        fecha_emision: '2026-12-01',
        rut_emisor: '52.004.162-1',
        empresa_facturadora: 'Grúas San Pablo',
        cliente_receptor_rut: '91440000-7',
        cliente_receptor_nombre: 'FORESTAL MININCO S.A.',
        monto_neto: 1500000,
        monto_iva: 285000,
        monto_total: 1785000,
        modalidad_facturacion: 'ARRIENDO_MENSUAL',
        observaciones: 'Facturación Corte 1 Mensual (OT sigue activa en Estado 5)'
      }
    }
  });
  assert(tc02Dte1.ok, `TC-02 DTE Corte 1 falló: ${JSON.stringify(tc02Dte1)}`);

  const dbTC02PostC1 = await runSqlSelect(`SELECT id_proyecto_estado FROM sch_leangsp.tpry_proyecto WHERE id_proyecto = ${idTC02}`);
  assert(Number(dbTC02PostC1[0].id_proyecto_estado) === 5, `TC-02 tras Corte 1 ARRIENDO_MENSUAL esperaba Estado 5, obtuvo ${dbTC02PostC1[0].id_proyecto_estado}`);
  console.log('TC-02 Corte 1 ($1.500.000) facturado y OT permanece activa en Estado 5 OK');

  // Corte 2: Extensión 8 días (2026-12-01 a 2026-12-08) -> $400.000
  const tc02Edp2 = await callDevApi('POST', '/api/operaciones/edp/emitir-corte', {
    token: tokenAnalista,
    body: {
      id_proyecto: idTC02,
      tipo_emision: 'PARCIAL_AVANCE',
      naturaleza_edp: 'DE_COBRO',
      fecha_corte_inicio: '2026-12-01',
      fecha_corte_fin: '2026-12-08',
      dias_arriendo_cobrados: 8,
      reportes_ids: [],
      incluir_traslado: false,
      cerrar_ot_al_facturar: false,
      observaciones: '[QA-REQ1209 TC-02] Corte 2 Extensión 8 días proporcionales'
    }
  });
  assert(tc02Edp2.ok, `TC-02 Corte 2 falló: ${JSON.stringify(tc02Edp2)}`);
  const edpTC02_2 = tc02Edp2.json.data || tc02Edp2.json.edp;
  assert(Number(edpTC02_2.monto_neto) === 400000, `TC-02 Corte 2 monto_neto esperado 400000, obtuvo ${edpTC02_2.monto_neto}`);

  // Verificar ITS hidrata $1.900.000 acumulado (38 días)
  const tc02ItsGet = await callDevApi('GET', `/api/operaciones/its/${idTC02}`, { token: tokenAnalista });
  assert(tc02ItsGet.ok, `TC-02 GET ITS falló: ${JSON.stringify(tc02ItsGet)}`);
  const itsData2 = tc02ItsGet.json.data || tc02ItsGet.json;
  const totalIngIts2 = Number(itsData2.its?.total_ingresos_facturables ?? itsData2.cabecera?.total_ingresos ?? itsData2.total_ingresos ?? itsData2.resumen?.total_ingresos ?? 0);
  assert(totalIngIts2 === 1900000, `TC-02 ITS total_ingresos esperado 1900000, obtuvo ${totalIngIts2}`);
  console.log('TC-02 Corte 2 ($400.000) e ITS acumulado ($1.900.000) verificados OK');

  // =========================================================================
  // TC-03: Reporte Interno Administrativo Opcional (es_reporte_interno = true)
  // =========================================================================
  console.log('\n=== [TC-03] Registrando Reporte Interno Administrativo sobre TC-02 (Estado 5) ===');
  const tc03Rep = await callDevApi('POST', '/api/operaciones/report/guardar', {
    token: tokenAnalista,
    body: {
      id_proyecto: idTC02,
      id_equipo: 96,
      id_user_operador: 8,
      fecha_reporte: '2026-12-02',
      es_reporte_interno: true,
      hora_inicio: '09:00',
      hora_termino: '11:00',
      horas_operadas: 2,
      observacion_trabajo: '[QA-REQ1209 TC-03] Inspección interna de plataforma en obra sin cargo al cliente'
    }
  });
  assert(tc03Rep.ok, `TC-03 report/guardar interno falló (${tc03Rep.status}): ${JSON.stringify(tc03Rep)}`);
  const idRepTC03 = Number(tc03Rep.json.id_reporte_avance || tc03Rep.json.data?.id_reporte_avance || tc03Rep.json.report?.id_reporte_avance);
  assert(idRepTC03 > 0, `TC-03 no devolvió id_reporte_avance válido: ${JSON.stringify(tc03Rep.json)}`);

  const dbRepTC03 = await runSqlSelect(`SELECT id_reporte_avance, es_reporte_interno, estado_reporte, monto_devengado_dia FROM sch_leangsp.tedp_reporte_avance WHERE id_reporte_avance = ${idRepTC03}`);
  assert(dbRepTC03[0].es_reporte_interno === true, `TC-03 es_reporte_interno esperado true, obtuvo ${dbRepTC03[0].es_reporte_interno}`);
  assert(dbRepTC03[0].estado_reporte === 'REGISTRO_INTERNO', `TC-03 estado_reporte esperado REGISTRO_INTERNO, obtuvo ${dbRepTC03[0].estado_reporte}`);

  // Verificar que NO aparece en PDF EDP del cliente (Corte 2) ni bloquea cerrarOperacionProyecto
  const edpPdfText2 = await downloadAndExtractPdf(`/api/operaciones/edp/${edpTC02_2.id_edp}/pdf`, tokenAnalista, 'tc02_edp2');
  assert(!edpPdfText2.includes('Inspección interna de plataforma en obra'), `TC-03 Reporte Interno apareció en PDF EDP del cliente!`);

  const tc03Cerrar = await callDevApi('POST', `/api/proyectos/${idTC02}/cerrar-operacion`, {
    token: tokenAnalista,
    body: { observaciones: 'Cierre operacional TC-02/TC-03 sin bloqueo por reporte interno' }
  });
  assert(tc03Cerrar.ok, `TC-03 cerrar-operacion fue bloqueado (${tc03Cerrar.status}): ${JSON.stringify(tc03Cerrar)}`);
  console.log('TC-03 Reporte Interno (REGISTRO_INTERNO, excluido de EDP PDF y cero bloqueo de cierre) OK');

  evidencia.tc02 = {
    id_proyecto: idTC02,
    codi_proyecto: codTC02,
    corte1_id_edp: Number(edpTC02_1.id_edp),
    corte1_neto: Number(edpTC02_1.monto_neto),
    estado_tras_corte1: Number(dbTC02PostC1[0].id_proyecto_estado),
    corte2_id_edp: Number(edpTC02_2.id_edp),
    corte2_neto: Number(edpTC02_2.monto_neto),
    acumulado_neto: Number(edpTC02_1.monto_neto) + Number(edpTC02_2.monto_neto),
    its_total_ingresos: totalIngIts2
  };
  evidencia.tc03 = {
    id_proyecto: idTC02,
    id_reporte_avance: idRepTC03,
    es_reporte_interno: dbRepTC03[0].es_reporte_interno,
    estado_reporte: dbRepTC03[0].estado_reporte,
    cierre_operacion_status: tc03Cerrar.status
  };

  fs.writeFileSync(path.join(QA_DIR, 'qa_req1209_state.json'), JSON.stringify(evidencia, null, 2), 'utf8');
  console.log('\n=== E2E API + BD (TC-01, TC-02, TC-03) 100% EXITOSO ===');
  ssh.dispose();
}

main().catch(e => {
  console.error('\n[ERROR FATAL QA]', e);
  process.exit(1);
});
