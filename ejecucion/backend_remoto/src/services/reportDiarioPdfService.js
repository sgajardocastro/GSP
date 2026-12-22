/**
 * reportDiarioPdfService.js
 * Servicio de Generación de PDF Oficial del Report Diario Digital de Operaciones
 * Ecosistema: Grúas San Pablo (GSP) / LeanGlobal Platform
 * Incluye doble firma: Firma Mandante en Faena con GPS + Firma Electrónica Simple (FES) del Analista con PIN y Hash SHA-256.
 */

const path = require('path');
const fs = require('fs');
const os = require('os');
const zlib = require('zlib');
const { exec, execFileSync } = require('child_process');
const { v4: uuidv4 } = require('uuid');
const { PDFDocument } = require('pdf-lib');
const db = require('../config/dbConfig');
const { STORAGE_ROOT, resolveStoragePath } = require('../config/storageConfig');
const {
  getModoClasificador,
  resolverPrincipalYModalidadOT,
  registrarShadowDiff
} = require('./clasificadorLineasComercialesService');
const {
  UNIDADES_CANON,
  UNIDADES_NO_HORARIAS_CANON,
  parseNumStrict,
  normalizarUnidadCanon
} = require('./motorValorizacionService');

function decodificarStringPdf(rawStr) {
  if (!rawStr) return '';
  return rawStr
    .replace(/\\([0-7]{1,3})/g, (_, oct) => String.fromCharCode(parseInt(oct, 8)))
    .replace(/\\n/g, '\n')
    .replace(/\\r/g, '\r')
    .replace(/\\t/g, ' ')
    .replace(/\\([()\\])/g, '$1')
    .trim();
}

function extraerTokensDeBufferPdf(pdfBuffer) {
  if (!pdfBuffer) return [];
  const buf = Buffer.isBuffer(pdfBuffer) ? pdfBuffer : Buffer.from(pdfBuffer);
  let pos = 0;
  const tokens = [];

  while ((pos = buf.indexOf('stream', pos)) !== -1) {
    let start = pos + 6;
    if (buf[start] === 13 && buf[start + 1] === 10) start += 2;
    else if (buf[start] === 10 || buf[start] === 13) start += 1;

    const end = buf.indexOf('endstream', start);
    if (end === -1) break;

    let slice = buf.slice(start, end);
    while (slice.length > 0 && (slice[slice.length - 1] === 10 || slice[slice.length - 1] === 13)) {
      slice = slice.slice(0, -1);
    }

    try {
      const inf = zlib.inflateSync(slice).toString('latin1');
      if (!inf.startsWith('%!PS-AdobeFont') && (inf.includes('Tj') || inf.includes('TJ'))) {
        const matches = [...inf.matchAll(/\((?:\\.|[^\\)])*\)/g)];
        for (const m of matches) {
          const decoded = decodificarStringPdf(m[0].slice(1, -1));
          if (decoded) tokens.push(decoded);
        }
      }
    } catch (_) {
      // Ignorar streams de imágenes o fuentes no FlateDecode
    }
    pos = end + 9;
  }

  return tokens;
}

function extraerTextoLegiblePdf(pdfBuffer, diskPath = null) {
  const tokens = extraerTokensDeBufferPdf(pdfBuffer);
  let text = tokens.join(' ');

  if (text.trim().length < 20 && diskPath && fs.existsSync(diskPath)) {
    try {
      const out = execFileSync('pdftotext', [diskPath, '-'], { timeout: 4000, encoding: 'utf8' });
      if (out) text = `${text} ${out}`.trim();
    } catch (_) {}
  }

  if (text.trim().length < 20 && pdfBuffer) {
    try {
      const rawLatin = (Buffer.isBuffer(pdfBuffer) ? pdfBuffer : Buffer.from(pdfBuffer)).toString('latin1');
      const rawMatches = [...rawLatin.matchAll(/\((?:\\.|[^\\)]){4,}\)/g)];
      if (rawMatches.length > 0) {
        text = `${text} ${rawMatches.map(m => decodificarStringPdf(m[0].slice(1, -1))).join(' ')}`.trim();
      }
    } catch (_) {}
  }

  return text;
}

/**
 * Candado Duro Anti-Draft Loop (REQ-1198 / INV-12):
 * Bloquea cualquier PDF que corresponda a un Report Diario generado por el sistema
 * (borrador sin FES, folio/OT/fecha discordante o re-subida duplicada de la hoja digital).
 */
function esBorradorReportObsoleto(fileRow = {}, pdfBuffer = null, reporte = null, proyecto = null, diskPath = null, options = {}) {
  const tipoDoc = String(fileRow?.tipo_doc || '').toUpperCase();
  const nomOrig = String(fileRow?.name_doc_orig || '').trim();
  const nomInt = String(fileRow?.name_doc_interno || '').trim();
  const autorizadoExplicito = Boolean(options?.autorizadoExplicito);
  const esArchivoSistemaReport =
    tipoDoc === 'REPORT_DIARIO' ||
    /^Report_Diario_/i.test(nomOrig) ||
    /^Report_Diario_/i.test(nomInt);

  if (reporte?.id_doc_pdf && fileRow?.id_doc && Number(fileRow.id_doc) === Number(reporte.id_doc_pdf) && esArchivoSistemaReport) {
    console.warn('[ANTI-DRAFT-LOCK] Anexo bloqueado por bucle recursivo (id_doc_pdf activo):', {
      id_doc: fileRow?.id_doc || null,
      nombre: nomOrig || nomInt || 'sin_nombre',
      motivo: 'MISMO_ID_DOC_PDF_ACTIVO'
    });
    return true;
  }

  if (!autorizadoExplicito && (
    tipoDoc === 'REPORT_DIARIO' ||
    /^Report_Diario_/i.test(nomOrig) ||
    /^Report_Diario_/i.test(nomInt)
  )) {
    console.warn('[ANTI-DRAFT-LOCK] Anexo bloqueado por pureza documental:', {
      id_doc: fileRow?.id_doc || null,
      nombre: nomOrig || nomInt || 'sin_nombre',
      motivo: 'TIPO_O_NOMBRE_REPORT_DIARIO'
    });
    return true;
  }

  const texto = extraerTextoLegiblePdf(pdfBuffer, diskPath);
  if (!texto || texto.trim().length === 0) {
    return false;
  }

  const norm = texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const esHojaReportSistema =
    /Report\s+Diario\s+Digital/i.test(norm) ||
    /FOLIO:\s*REP-/i.test(norm) ||
    /Liquidacion\s+de\s+Jornada\s+y\s+Tiempos\s+de\s+Servicio/i.test(norm) ||
    /CERTIFICACION\s+DIGITAL\s+ANALISTA\s+PMO/i.test(norm);

  if (esHojaReportSistema) {
    const tieneFesValido = /FES-REP-\d+/i.test(norm);
    const dicePendiente = /Pendiente\s+de\s+Validaci[oó]n|PENDIENTE\s+VALIDACI[OÓ]N|Pendiente\s+de\s+Auditor[ií]a|REGISTRO\s+OPERATIVO\s+DE\s+FAENA/i.test(norm);
    const codiOt = String(proyecto?.codi_proyecto || reporte?.codi_proyecto || '').trim();
    const otDiscordante = Boolean(codiOt && !norm.toUpperCase().includes(codiOt.toUpperCase()));
    const diaCorr = reporte?.dia_correlativo ? `D${reporte.dia_correlativo}` : null;
    const diaDiscordante = Boolean(diaCorr && /FOLIO:\s*REP-/i.test(norm) && !new RegExp(`REP-[A-Z0-9-]+-${diaCorr}\\b`, 'i').test(norm));

    if (!tieneFesValido || dicePendiente) {
      console.warn('[ANTI-DRAFT-LOCK] Anexo bloqueado por pureza documental:', {
        id_doc: fileRow?.id_doc || null,
        nombre: nomOrig || nomInt || 'sin_nombre',
        motivo: 'BORRADOR_REPORT_SISTEMA_SIN_FES'
      });
      return true;
    }

    if (otDiscordante || diaDiscordante) {
      console.warn('[ANTI-DRAFT-LOCK] Anexo bloqueado por pureza documental:', {
        id_doc: fileRow?.id_doc || null,
        nombre: nomOrig || nomInt || 'sin_nombre',
        motivo: 'REPORT_SISTEMA_OT_O_DIA_DISCORDANTE'
      });
      return true;
    }

    if (!autorizadoExplicito) {
      console.warn('[ANTI-DRAFT-LOCK] Anexo bloqueado por pureza documental:', {
        id_doc: fileRow?.id_doc || null,
        nombre: nomOrig || nomInt || 'sin_nombre',
        motivo: 'RE_SUBIDA_DUPLICADA_HOJA_DIGITAL_REPORT'
      });
      return true;
    }
  }

  return false;
}

async function resolverFotoComoDataUri(fotoRaw, dbConn = db) {
  if (!fotoRaw) return null;
  const str = String(fotoRaw).trim();
  if (str.startsWith('data:image/')) return str;

  const matchId = str.match(/(?:\/storage\/(?:view|download)|\/archivo\/ver)\/(\d+)/i) || (str.match(/^\d+$/) ? [null, str] : null);
  if (matchId && matchId[1]) {
    try {
      const idDoc = parseInt(matchId[1], 10);
      const fRes = await dbConn.query('SELECT id_doc, mimetype, name_doc_orig, name_doc_interno, path_doc FROM tfmg_file WHERE id_doc = $1', [idDoc]);
      if (fRes.rows.length > 0) {
        const fRow = fRes.rows[0];
        const candNames = [fRow.name_doc_interno, fRow.name_doc_orig].filter(Boolean);
        let diskPath = '';
        for (const nm of candNames) {
          const p1 = resolveStoragePath(fRow.path_doc || '', nm);
          if (p1 && fs.existsSync(p1) && fs.statSync(p1).isFile()) {
            diskPath = p1;
            break;
          }
          const p2 = path.join('/u05/LeanDocs', fRow.path_doc || '', nm);
          if (fs.existsSync(p2) && fs.statSync(p2).isFile()) {
            diskPath = p2;
            break;
          }
          const p3 = path.join(STORAGE_ROOT, String(fRow.path_doc || '').replace(/^gsp\/?/i, ''), nm);
          if (fs.existsSync(p3) && fs.statSync(p3).isFile()) {
            diskPath = p3;
            break;
          }
        }
        if (diskPath && fs.existsSync(diskPath) && fs.statSync(diskPath).isFile()) {
          const buf = fs.readFileSync(diskPath);
          const mime = String(fRow.mimetype || fRow.mime_type || '').toLowerCase();
          const ext = path.extname(fRow.name_doc_interno || fRow.name_doc_orig || '').toLowerCase();
          const imgMime = mime.startsWith('image/') ? mime : (ext === '.png' ? 'image/png' : (ext === '.webp' ? 'image/webp' : 'image/jpeg'));
          return `data:${imgMime};base64,${buf.toString('base64')}`;
        }
      }
    } catch (_) {}
  }

  if (fs.existsSync(str) && fs.statSync(str).isFile()) {
    try {
      const buf = fs.readFileSync(str);
      const ext = path.extname(str).toLowerCase();
      const imgMime = ext === '.png' ? 'image/png' : (ext === '.webp' ? 'image/webp' : 'image/jpeg');
      return `data:${imgMime};base64,${buf.toString('base64')}`;
    } catch (_) {}
  }
  return null;
}

function formatDateCL(dateStr) {
  if (!dateStr) return 'N/A';
  try {
    if (typeof dateStr === 'string') {
      const m = dateStr.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
      if (m) return `${m[3]}/${m[2]}/${m[1]}`;
    }
    const d = dateStr instanceof Date ? dateStr : new Date(dateStr);
    if (isNaN(d.getTime())) return String(dateStr);
    if (d.getUTCHours() === 0 && d.getUTCMinutes() === 0 && d.getUTCSeconds() === 0) {
      return `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${d.getUTCFullYear()}`;
    }
    return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
  } catch (e) {
    return String(dateStr);
  }
}

function formatTime(dateStr, def = '08:00') {
  if (!dateStr) return def;
  try {
    const s = String(dateStr).trim();
    if (/^\d{2}:\d{2}$/.test(s)) return s;
    const d = new Date(s);
    if (isNaN(d.getTime())) return def;
    return d.toLocaleTimeString('es-CL', {
      timeZone: 'America/Santiago',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    });
  } catch (e) {
    return def;
  }
}

function formatearRutChileno(raw) {
  const clean = String(raw || '').replace(/[^0-9kK]/g, '').toUpperCase();
  if (clean.length < 2) return raw || '52.004.162-1';
  const body = clean.slice(0, -1);
  const dv = clean.slice(-1);
  return body.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + '-' + dv;
}

async function resolverEmpresaEmisoraReport(params, reportResuelto, dbConn) {
  const proy = params?.proyecto || {};
  let idEmpresa = Number(proy.id_empresa || reportResuelto?.id_empresa || 0) || null;
  const idProy = Number(reportResuelto?.id_proyecto || proy.id_proyecto || 0) || null;
  if (!idEmpresa && idProy && dbConn) {
    try {
      const pRes = await dbConn.query('SELECT id_empresa FROM tpry_proyecto WHERE id_proyecto = $1', [idProy]);
      idEmpresa = Number(pRes.rows[0]?.id_empresa || 0) || null;
    } catch (_) {}
  }
  if (!idEmpresa) idEmpresa = 9;
  let empRow = null;
  if (dbConn) {
    try {
      const eRes = await dbConn.query(
        'SELECT id_empresa, name_empresa, razon_social, rut_empresa, giro, direccion, direccion_facturacion, logo_empresa FROM tpar_empresas WHERE id_empresa = $1',
        [idEmpresa]
      );
      empRow = eRes.rows[0] || null;
    } catch (_) {}
  }
  const razon = empRow?.razon_social || proy.empresa_razon_social || empRow?.name_empresa || 'LUIS OMAR GHISELLINI JARA ARRENDAMIENTO DE MAQUINARIAS Y VEHICULOS MOTORIZADOS EN GENERAL E.I.R.L.';
  const rut = formatearRutChileno(empRow?.rut_empresa || proy.empresa_rut || '52004162-1');
  const direccion = empRow?.direccion || empRow?.direccion_facturacion || proy.empresa_direccion || 'BOTROLHUE KM 9.5 HIJUELA 24 CAMINO LABRANZA';
  const giro = empRow?.giro || proy.empresa_giro || 'ARRIENDO DE MAQUINARIAS';
  const logoFile = empRow?.logo_empresa || proy.empresa_logo || 'logo-sanpablo.png';
  return { id_empresa: idEmpresa, razon_social: razon, rut, direccion, giro, logo_file: logoFile };
}

function formatDateTimeCL(dateStr) {
  if (!dateStr) return 'N/A';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return String(dateStr);
    const dateFormatted = d.toLocaleDateString('es-CL', {
      timeZone: 'America/Santiago',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    });
    const timeFormatted = d.toLocaleTimeString('es-CL', {
      timeZone: 'America/Santiago',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    });
    return `${dateFormatted} ${timeFormatted}`;
  } catch (e) {
    return String(dateStr);
  }
}

/**
 * Maquetación HTML del documento oficial del Report Diario
 */
function buildReportDiarioHtml(data) {
  const report = data.report || data.reporte || {};
  const { proyecto, validacionUrl } = data;
  const excluirAnexos = Boolean(data?.excluirAnexos);
  const codigoFes = data.codigoFes || report.codigo_validacion_fes || null;
  const validador = data.validador || (
    (report.validador_nombre || report.val_nombre || report.id_user_validador)
      ? {
          nombre_completo: report.validador_nombre || null,
          name_frst: report.val_nombre || report.validador_nombre || 'Control de Gestión',
          apellido_pat: report.val_apellido ?? '',
          rut: report.validador_rut || report.val_rut || ''
        }
      : null
  );

  const codiOT = report.codi_proyecto || proyecto?.codi_proyecto || `GSP-OT-${report.id_proyecto}`;
  const diaNum = report.dia_correlativo || 1;
  const folioCanonico = report.folio_report || `REP-${codiOT}-D${diaNum}`;
  const fechaServicio = formatDateCL(report.fecha_reporte || new Date());
  const horaInicio = formatTime(report.fecha_inicio_servicio, '08:00');
  const horaTermino = formatTime(report.fecha_termino_servicio, '18:00');
  const colacionNum = parseNumStrict(report.horas_colacion);
  const horasColacion = (colacionNum !== null ? colacionNum : 1.0).toFixed(1);
  const colacionTexto = Number(horasColacion) > 0 ? `${horasColacion} hrs` : '0 hrs';
  const horasOperadasNum = parseNumStrict(report.horas_operadas) ?? 0;
  const horasOperadas = horasOperadasNum.toFixed(1);
  const jfProy = proyecto?.json_field ? (typeof proyecto.json_field === 'string' ? JSON.parse(proyecto.json_field) : proyecto.json_field) : {};
  const crmV1 = jfProy.crm_v1 || {};
  let lineasCrm = Array.isArray(crmV1.lineas_operativas_vigentes) && crmV1.lineas_operativas_vigentes.length > 0
    ? crmV1.lineas_operativas_vigentes
    : (Array.isArray(crmV1.lineas_servicio) && crmV1.lineas_servicio.length > 0 ? crmV1.lineas_servicio : []);
  if (lineasCrm.length === 0 && Array.isArray(crmV1.cotizaciones_historicas)) {
    const cots = crmV1.cotizaciones_historicas.filter(c => c && (Array.isArray(c.eventos_envio) || c.evento_envio || c.lineas_snapshot)).sort((a,b) => Number(b.version||0) - Number(a.version||0));
    if (cots.length > 0 && Array.isArray(cots[0].lineas_snapshot)) {
      lineasCrm = cots[0].lineas_snapshot;
    }
  }
  if (lineasCrm.length === 0) {
    lineasCrm = Array.isArray(jfProy.lineas_servicio) ? jfProy.lineas_servicio : (Array.isArray(jfProy.items_cotizacion) ? jfProy.items_cotizacion : []);
  }
  const lineaMensual = lineasCrm.find(l => {
    const u = String(l?.unidad || '').toUpperCase();
    const d = String(l?.descripcion || '').toUpperCase();
    const sub = String(l?.subcategoria || '').toUpperCase();
    return u.includes('MES') || d.includes('MES') || sub.includes('MES') || Number(l?.pisoMinimo || 0) >= 100 || Number(l?.cantidad_horas || 0) >= 100;
  });
  const lineaValorFijo = lineasCrm.find(l => {
    const u = String(l?.unidad || '').toUpperCase();
    const d = String(l?.descripcion || '').toUpperCase();
    return u.includes('FIJO') || u.includes('GLOBAL') || u.includes('SUMA ALZADA') || d.includes('VALOR FIJO');
  });
  const legacyEsValorFijo = Boolean(lineaValorFijo) ||
    String(report.unidad_cobro || '').toUpperCase().includes('FIJO') ||
    String(report.unidad_cobro || '').toUpperCase().includes('GLOBAL') ||
    String(jfProy.crm_v1?.cotizacion?.unidad || '').toUpperCase().includes('FIJO') ||
    String(jfProy.crm_v1?.snapshot_comercial?.unidad || '').toUpperCase().includes('FIJO');

  const legacyEsContratoMensual = !legacyEsValorFijo && (Boolean(lineaMensual) || String(report.unidad_cobro || '').toUpperCase().includes('MES'));
  const modoClsPdf = getModoClasificador();
  const equiposRelPdf = Array.isArray(data?.equiposRelacionales) ? data.equiposRelacionales : (Array.isArray(report?.equiposRelacionales) ? report.equiposRelacionales : []);
  const ssotPdf = resolverPrincipalYModalidadOT(jfProy, report.id_equipo, equiposRelPdf);
  if (modoClsPdf === 'SHADOW') {
    registrarShadowDiff('reportDiarioPdfService', report.id_proyecto, { legacyEsValorFijo, legacyEsContratoMensual }, { esValorFijo: ssotPdf.esValorFijo, esMensual: ssotPdf.esMensual });
  }
  const tieneLineasJfPdf = lineasCrm.length > 0 || Boolean(jfProy?.crm_v1?.cotizacion?.unidad || jfProy?.crm_v1?.snapshot_comercial?.unidad || jfProy?.crm_v1?.es_valor_fijo);
  const repUnidadUpper = String(report.unidad_cobro || '').trim().toUpperCase();
  const codRepPdf = repUnidadUpper === 'SOLO_TRASLADO'
    ? UNIDADES_CANON.TRASLADO_IDA_VUELTA
    : (report.unidad_cobro ? normalizarUnidadCanon(report.unidad_cobro, { pisoMinimo: report.horas_minimas }) : null);
  const codPdf = (tieneLineasJfPdf && modoClsPdf === 'ACTIVE' && ssotPdf?.unidadCanon)
    ? ssotPdf.unidadCanon
    : ((codRepPdf && codRepPdf !== UNIDADES_CANON.OTRO)
        ? codRepPdf
        : (modoClsPdf === 'ACTIVE' && ssotPdf?.unidadCanon
            ? ssotPdf.unidadCanon
            : (legacyEsValorFijo ? UNIDADES_CANON.VALOR_FIJO : (legacyEsContratoMensual ? UNIDADES_CANON.HRS_MES_MIN : UNIDADES_CANON.HRS_DIA_MIN))));

  const esValorFijo = codPdf === UNIDADES_CANON.VALOR_FIJO;
  const esValorFijoDiario = codPdf === UNIDADES_CANON.VALOR_FIJO_DIARIO;
  const esValorFijoMensual = codPdf === UNIDADES_CANON.VALOR_FIJO_MENSUAL;
  const esSoloTrasladoPdf = UNIDADES_NO_HORARIAS_CANON.includes(codPdf) && !esValorFijo && !esValorFijoDiario && !esValorFijoMensual;
  const esNoHorariaPdf = esValorFijo || esValorFijoDiario || esValorFijoMensual || esSoloTrasladoPdf;
  const esHoraEfectiva = codPdf === UNIDADES_CANON.HORA_EFECTIVA;
  const esContratoMensual = codPdf === UNIDADES_CANON.HRS_MES_MIN;
  const horasMinimasMes = (modoClsPdf === 'ACTIVE' && ssotPdf.horasMinimasMes)
    ? ssotPdf.horasMinimasMes
    : (lineaMensual ? (parseNumStrict(lineaMensual.cantidad_horas ?? lineaMensual.pisoMinimo) ?? 180) : 180);

  const horasMinimasRawInput = parseNumStrict(report.horas_minimas) ?? parseNumStrict(report.horas_minimas_pactadas);
  const rawMinimas = (esNoHorariaPdf || esHoraEfectiva || esContratoMensual)
    ? 0.0
    : (horasMinimasRawInput !== null ? horasMinimasRawInput : 8.0);
  const esSinMinimoDiario = rawMinimas <= 0 || esContratoMensual || esHoraEfectiva || esNoHorariaPdf;
  const horasMinimas = rawMinimas.toFixed(1);
  const ajHFact = report.ajustes_analista?.valores_ajustados?.horas_facturables ?? report.horas_facturables;
  const ajHFactNum = parseNumStrict(ajHFact);
  const repHFactNum = parseNumStrict(report.horas_facturables);
  const horasFacturablesNum = esNoHorariaPdf
    ? 0
    : (ajHFactNum !== null ? ajHFactNum : (repHFactNum !== null ? repHFactNum : horasOperadasNum));
  const horasFacturables = horasFacturablesNum.toFixed(1);
  const horasSobretiempoNum = (esNoHorariaPdf || esHoraEfectiva || esContratoMensual || rawMinimas <= 0)
    ? 0
    : (parseNumStrict(report.horas_sobretiempo) ?? Math.max(0, horasFacturablesNum - rawMinimas));
  const horasSobretiempo = horasSobretiempoNum.toFixed(1);

  let glosaPisoHtml = '';
  let celdaPisoHtml = '';
  let tituloColumnaTotal = 'Total Facturable';
  let valorColumnaTotal = `${horasFacturables} hrs`;
  let subtituloColumnaTotal = 'Para Estado Pago';
  let celdaSobretiempoHtml = '';

  if (esValorFijo) {
    glosaPisoHtml = `<strong style="color: #047857;">Sin mínimo diario (Modalidad: Valor Fijo — Suma alzada pactada en OT)</strong>`;
    celdaPisoHtml = `<strong>Valor Fijo</strong><span class="metric-sub">Suma Alzada OT</span>`;
    tituloColumnaTotal = 'Horas Operadas';
    valorColumnaTotal = `${horasOperadas} hrs`;
    subtituloColumnaTotal = 'Respaldo Técnico';
    celdaSobretiempoHtml = `<strong>No aplica</strong><span class="metric-sub">Modalidad Valor Fijo</span>`;
  } else if (esValorFijoDiario) {
    glosaPisoHtml = `<strong style="color: #047857;">Sin mínimo horario (Modalidad: Valor Fijo Diario — Jornada pactada en OT)</strong>`;
    celdaPisoHtml = `<strong>Valor Fijo Diario</strong><span class="metric-sub">Tarifa por Jornada</span>`;
    tituloColumnaTotal = 'Horas Operadas';
    valorColumnaTotal = `${horasOperadas} hrs`;
    subtituloColumnaTotal = 'Respaldo Técnico';
    celdaSobretiempoHtml = `<strong>No aplica</strong><span class="metric-sub">Modalidad Diaria</span>`;
  } else if (esValorFijoMensual) {
    glosaPisoHtml = `<strong style="color: #047857;">Sin mínimo horario (Modalidad: Valor Fijo Mensual — Canon mensual pactado en OT)</strong>`;
    celdaPisoHtml = `<strong>Valor Fijo Mensual</strong><span class="metric-sub">Canon Mensual OT</span>`;
    tituloColumnaTotal = 'Horas Operadas';
    valorColumnaTotal = `${horasOperadas} hrs`;
    subtituloColumnaTotal = 'Respaldo Técnico';
    celdaSobretiempoHtml = `<strong>No aplica</strong><span class="metric-sub">Modalidad Mensual</span>`;
  } else if (esSoloTrasladoPdf) {
    glosaPisoHtml = `<strong style="color: #047857;">Sin mínimo horario (Modalidad: Traslado / Flete — Tarifa fija pactada en OT)</strong>`;
    celdaPisoHtml = `<strong>Traslado / Flete</strong><span class="metric-sub">Tarifa Fija OT</span>`;
    tituloColumnaTotal = 'Horas Operadas';
    valorColumnaTotal = `${horasOperadas} hrs`;
    subtituloColumnaTotal = 'Respaldo Técnico';
    celdaSobretiempoHtml = `<strong>No aplica</strong><span class="metric-sub">Modalidad Traslado</span>`;
  } else if (esHoraEfectiva) {
    glosaPisoHtml = `<strong style="color: #047857;">Sin mínimo diario (Modalidad: Hora Efectiva — Cobro por hora real trabajada)</strong>`;
    celdaPisoHtml = `<strong>Hora Efectiva</strong><span class="metric-sub">Sin piso mínimo</span>`;
    celdaSobretiempoHtml = `<strong>No aplica</strong><span class="metric-sub">Hora Efectiva</span>`;
  } else if (esContratoMensual || esSinMinimoDiario) {
    glosaPisoHtml = `<strong style="color: #047857;">Sin mínimo diario (Modalidad Mensual ${esContratoMensual ? `— ${horasMinimasMes} hrs/mes pactadas en OT` : ''})</strong>`;
    celdaPisoHtml = `<strong>Sin mín. diario</strong><span class="metric-sub">Acumula mensual</span>`;
    celdaSobretiempoHtml = `${horasSobretiempoNum > 0 ? `<strong style="color:#b45309;">+${horasSobretiempo} hrs</strong>` : '0.0 hrs'}<span class="metric-sub">Excedente base</span>`;
  } else {
    glosaPisoHtml = `<strong style="color: #047857;">${horasMinimas} hrs base</strong> (según OT formal)`;
    celdaPisoHtml = `${horasMinimas} hrs<span class="metric-sub">Base pactada</span>`;
    celdaSobretiempoHtml = `${horasSobretiempoNum > 0 ? `<strong style="color:#b45309;">+${horasSobretiempo} hrs</strong>` : '0.0 hrs'}<span class="metric-sub">Excedente base</span>`;
  }

  const horoIni = report.horometro_inicio !== null && report.horometro_inicio !== undefined && String(report.horometro_inicio) !== '' ? Number(report.horometro_inicio).toFixed(1) : '---';
  const horoFin = report.horometro_termino !== null && report.horometro_termino !== undefined && String(report.horometro_termino) !== '' ? Number(report.horometro_termino).toFixed(1) : '---';
  const deltaHoro = (report.horometro_inicio !== null && report.horometro_inicio !== undefined && report.horometro_termino !== null && report.horometro_termino !== undefined && Number(report.horometro_termino) >= Number(report.horometro_inicio))
    ? (Number(report.horometro_termino || 0) - Number(report.horometro_inicio || 0)).toFixed(1)
    : '---';

  const odoIni = report.odometro_inicio !== null && report.odometro_inicio !== undefined && String(report.odometro_inicio) !== '' ? Number(report.odometro_inicio).toFixed(0) : '---';
  const odoFin = report.odometro_termino !== null && report.odometro_termino !== undefined && String(report.odometro_termino) !== '' ? Number(report.odometro_termino).toFixed(0) : '---';
  const deltaOdo = (report.odometro_inicio !== null && report.odometro_inicio !== undefined && report.odometro_termino !== null && report.odometro_termino !== undefined && Number(report.odometro_termino) >= Number(report.odometro_inicio))
    ? (Number(report.odometro_termino || 0) - Number(report.odometro_inicio || 0)).toFixed(0)
    : '---';

  const horoSuperIni = report.horometro_superestructura_ini !== null && report.horometro_superestructura_ini !== undefined && String(report.horometro_superestructura_ini) !== '' ? Number(report.horometro_superestructura_ini).toFixed(1) : '---';
  const horoSuperFin = report.horometro_superestructura_fin !== null && report.horometro_superestructura_fin !== undefined && String(report.horometro_superestructura_fin) !== '' ? Number(report.horometro_superestructura_fin).toFixed(1) : '---';
  const deltaHoroSuper = (report.horometro_superestructura_ini !== null && report.horometro_superestructura_ini !== undefined && report.horometro_superestructura_fin !== null && report.horometro_superestructura_fin !== undefined && Number(report.horometro_superestructura_fin) >= Number(report.horometro_superestructura_ini))
    ? (Number(report.horometro_superestructura_fin) - Number(report.horometro_superestructura_ini)).toFixed(1)
    : '---';

  const folioFisico = report.folio_fisico ? String(report.folio_fisico).trim().toUpperCase() : '';

  const clienteNombre = report.cliente_nombre_empresa || proyecto?.cliente_nombre || 'CLIENTE MANDANTE';
  const clienteRut = report.cliente_rut_empresa || proyecto?.cliente_rut || '---';
  const obraNombre = report.obra_nombre || proyecto?.obra_nombre || 'FAENA PRINCIPAL';
  const obraDireccion = report.obra_direccion || proyecto?.obra_direccion || 'Terreno en Faena';

  const equipoPatente = report.equipo_patente || report.patente || 'S/P';
  const equipoModelo = report.equipo_modelo || report.modelo || 'Grúa Móvil Telescópica';
  const operadorNombre = `${report.op_nombre || ''} ${report.op_apellido || ''}`.trim() || report.operador_nombre || 'Operador en Terreno';
  const riggerDesdeJoin = `${report.rig_nombre || ''} ${report.rig_apellido || ''}`.trim();
  const riggerNombre = riggerDesdeJoin || (report.rigger_nombre && report.rigger_nombre !== 'Rigger' ? String(report.rigger_nombre).trim() : '');

  const fechaValidacionStr = formatDateTimeCL(report.fecha_validacion || report.fecha_firma_fes || new Date());
  const nombreAnalista = (
    validador?.nombre_completo ||
    report.validador_nombre ||
    `${validador?.name_frst || report.val_nombre || 'Analista'} ${validador?.apellido_pat ?? report.val_apellido ?? 'Control de Gestión'}`
  ).trim();
  const rutAnalista = validador?.rut || report.validador_rut || report.val_rut || '16.890.123-K';

  const obsClienteRaw = report.observaciones_cliente || report.obs_cliente || report.ajustes_analista?.observaciones_cliente || report.ajustes_analista?.valores_ajustados?.observaciones_cliente || '';
  const obsCliente = typeof obsClienteRaw === 'string' ? obsClienteRaw.trim() : '';

  const empInfo = data.empresaInfo || {};
  const empRazonSocial = empInfo.razon_social || proyecto?.empresa_razon_social || 'LUIS OMAR GHISELLINI JARA ARRENDAMIENTO DE MAQUINARIAS Y VEHICULOS MOTORIZADOS EN GENERAL E.I.R.L.';
  const empRut = empInfo.rut || proyecto?.empresa_rut || '52.004.162-1';
  const empDireccion = empInfo.direccion || proyecto?.empresa_direccion || 'BOTROLHUE KM 9.5 HIJUELA 24 CAMINO LABRANZA';
  const empGiro = empInfo.giro || proyecto?.empresa_giro || 'ARRIENDO DE MAQUINARIAS';
  const empLogoFile = empInfo.logo_file || proyecto?.empresa_logo || 'logo-sanpablo.png';

  // Buscar logo corporativo dinámico según empresa emisora
  let logoBase64 = '';
  try {
    const candidatePaths = [
      path.join(__dirname, '../../public', empLogoFile),
      path.join('/var/www/html/lg-gsp-prod', empLogoFile),
      path.join('/var/www/html/lg-gsp-dev', empLogoFile),
      path.join(__dirname, '../../../frontend/public', empLogoFile),
      path.join(__dirname, '../../public/logo-sanpablo.png'),
      path.join(__dirname, '../../../frontend/public/logo-sanpablo.png'),
      path.join(process.cwd(), '../frontend/public/logo-sanpablo.png')
    ];
    for (const p of candidatePaths) {
      if (fs.existsSync(p)) {
        const fileBuf = fs.readFileSync(p);
        logoBase64 = `data:image/png;base64,${fileBuf.toString('base64')}`;
        break;
      }
    }
  } catch (e) {}

  // Tabla de auditoría interna suprimida del PDF oficial del cliente
  const tablaAuditoriaHtml = '';

  // Firma Mandante Canvas o Contingencia Terreno
  const ajustesRep = typeof report.ajustes_analista === 'string'
    ? (() => { try { return JSON.parse(report.ajustes_analista); } catch (_) { return {}; } })()
    : (report.ajustes_analista || {});
  const esContingencia = Boolean(report.contingencia_sin_firma || ajustesRep.contingencia_sin_firma);
  const motivoContingencia = String(report.motivo_sin_firma_cliente || ajustesRep.motivo_sin_firma_cliente || '').trim();

  const firmaMandanteImg = report.cliente_firma_canvas_base64
    ? `<img src="${report.cliente_firma_canvas_base64}" style="max-height: 70px; max-width: 220px; object-fit: contain; margin: 0 auto; display: block;" alt="Firma Mandante" />`
    : (esContingencia
        ? `<div style="color: #92400e; background: #fffbeb; border: 1px dashed #f59e0b; border-radius: 4px; padding: 6px 8px; font-size: 9px; font-weight: 700; text-align: center; line-height: 1.3;">CONTINGENCIA TERRENO — SIN FIRMA PRESENCIAL MANDANTE<br><span style="font-weight: 400; color: #78350f;">Motivo: ${motivoContingencia || 'Registrado en terreno por operador'}</span></div>`
        : `<div style="color: #94a3b8; font-style: italic; font-size: 11px; padding-top: 25px;">Firma registrada digitalmente en tablet de terreno</div>`);

  const gpsTexto = (report.latitud_inicio_servicio && report.longitud_inicio_servicio)
    ? `📍 GPS: Lat ${Number(report.latitud_inicio_servicio).toFixed(4)}, Lon ${Number(report.longitud_inicio_servicio).toFixed(4)} (±${Number(report.accuracy_firma || 15).toFixed(0)}m)`
    : `📍 GPS: Capturado y sellado en faena`;

  return `
  <!DOCTYPE html>
  <html lang="es">
  <head>
    <meta charset="UTF-8">
    <title>Report Diario Digital — ${codiOT} Día ${diaNum}</title>
    <style>
      @page {
        size: A4 portrait;
        margin: 8mm 10mm 10mm 10mm;
      }
      * {
        box-sizing: border-box;
        margin: 0;
        padding: 0;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      }
      body {
        color: #1e293b;
        background: #ffffff;
        font-size: 11px;
        line-height: 1.35;
      }
      .header-table {
        width: 100%;
        border-collapse: collapse;
        margin-bottom: 8px;
        border-bottom: 2px solid #0f172a;
        padding-bottom: 6px;
      }
      .logo-col {
        width: 160px;
        vertical-align: middle;
      }
      .logo-img {
        max-width: 140px;
        max-height: 55px;
        object-fit: contain;
      }
      .company-col {
        vertical-align: middle;
        text-align: left;
        padding-left: 10px;
      }
      .company-name {
        font-size: 14px;
        font-weight: 800;
        color: #0f172a;
        letter-spacing: 0.5px;
        text-transform: uppercase;
      }
      .company-sub {
        font-size: 9px;
        color: #475569;
        margin-top: 1px;
      }
      .folio-col {
        width: 210px;
        vertical-align: middle;
        text-align: right;
      }
      .badge-doc {
        display: inline-block;
        background: #0f172a;
        color: #f8fafc;
        font-size: 10px;
        font-weight: 700;
        padding: 4px 8px;
        border-radius: 4px;
        text-transform: uppercase;
        letter-spacing: 0.5px;
        margin-bottom: 3px;
      }
      .folio-number {
        font-family: "Courier New", Courier, monospace;
        font-size: 13px;
        font-weight: 800;
        color: #d97706;
      }
      .section-header {
        background: #f1f5f9;
        border-left: 3px solid #d97706;
        padding: 4px 8px;
        font-size: 10.5px;
        font-weight: 800;
        text-transform: uppercase;
        color: #0f172a;
        letter-spacing: 0.5px;
        margin-top: 8px;
        margin-bottom: 4px;
      }
      .grid-table {
        width: 100%;
        border-collapse: collapse;
        margin-bottom: 6px;
      }
      .grid-table td {
        padding: 4px 6px;
        border: 1px solid #cbd5e1;
        font-size: 10px;
        vertical-align: middle;
      }
      .lbl {
        background: #f8fafc;
        font-weight: 700;
        color: #475569;
        width: 20%;
        text-transform: uppercase;
        font-size: 9px;
      }
      .val {
        width: 30%;
        color: #0f172a;
        font-weight: 600;
      }
      .metrics-grid {
        width: 100%;
        border-collapse: collapse;
        margin-bottom: 8px;
        text-align: center;
      }
      .metrics-grid th {
        background: #0f172a;
        color: #f8fafc;
        font-size: 9px;
        font-weight: 700;
        text-transform: uppercase;
        padding: 5px 4px;
        border: 1px solid #0f172a;
      }
      .metrics-grid td {
        border: 1px solid #cbd5e1;
        padding: 6px 4px;
        font-size: 11px;
      }
      .metric-highlight {
        font-size: 13px;
        font-weight: 800;
        color: #047857;
        font-family: monospace;
      }
      .metric-sub {
        font-size: 8.5px;
        color: #64748b;
        display: block;
        margin-top: 1px;
      }
      .obs-box {
        background: #f8fafc;
        border: 1px solid #cbd5e1;
        border-radius: 4px;
        padding: 6px 8px;
        font-size: 10px;
        color: #334155;
        min-height: 38px;
        margin-bottom: 8px;
      }
      .audit-box {
        background: #fefce8;
        border: 1px solid #fde047;
        border-radius: 5px;
        padding: 6px 8px;
        margin: 6px 0;
      }
      .audit-title {
        font-size: 10px;
        font-weight: 800;
        color: #854d0e;
        text-transform: uppercase;
        margin-bottom: 4px;
      }
      .audit-table {
        width: 100%;
        border-collapse: collapse;
        font-size: 9.5px;
        margin-bottom: 4px;
      }
      .audit-table th {
        background: #fef08a;
        padding: 3px 6px;
        text-align: left;
        border: 1px solid #facc15;
        color: #713f12;
      }
      .audit-table td {
        padding: 3px 6px;
        border: 1px solid #fef08a;
        color: #1e293b;
      }
      .strikethrough {
        text-decoration: line-through;
        color: #dc2626;
        font-family: monospace;
      }
      .text-emerald {
        color: #059669;
        font-family: monospace;
      }
      .audit-obs {
        font-size: 9.5px;
        color: #713f12;
        font-style: italic;
      }
      .signatures-table {
        width: 100%;
        border-collapse: collapse;
        margin-top: 10px;
      }
      .sig-card {
        width: 49%;
        border: 1px solid #94a3b8;
        border-radius: 6px;
        padding: 8px;
        vertical-align: top;
      }
      .sig-header {
        font-size: 9.5px;
        font-weight: 800;
        text-transform: uppercase;
        border-bottom: 1px solid #cbd5e1;
        padding-bottom: 4px;
        margin-bottom: 6px;
        display: flex;
        justify-content: space-between;
      }
      .sig-canvas-zone {
        height: 75px;
        background: #f8fafc;
        border: 1px dashed #cbd5e1;
        border-radius: 4px;
        display: flex;
        align-items: center;
        justify-content: center;
        margin-bottom: 6px;
      }
      .fes-seal-zone {
        height: 75px;
        background: #f0fdf4;
        border: 1px solid #86efac;
        border-radius: 4px;
        padding: 5px;
        margin-bottom: 6px;
        text-align: center;
      }
      .fes-stamp {
        font-size: 11px;
        font-weight: 800;
        color: #166534;
        text-transform: uppercase;
        letter-spacing: 0.5px;
      }
      .fes-code {
        font-family: "Courier New", Courier, monospace;
        font-size: 9px;
        font-weight: 700;
        color: #0f172a;
        margin-top: 2px;
      }
      .fes-legend {
        font-size: 8px;
        color: #15803d;
        margin-top: 2px;
      }
      .sig-data {
        font-size: 9px;
        color: #334155;
        line-height: 1.3;
      }
      .footer-legal {
        margin-top: 12px;
        padding-top: 6px;
        border-top: 1px solid #cbd5e1;
        text-align: center;
        font-size: 8px;
        color: #64748b;
        line-height: 1.3;
      }
    </style>
  </head>
  <body>

    <!-- 1. MEMBRETE OFICIAL GSP -->
    <table class="header-table">
      <tr>
        <td class="logo-col">
          ${logoBase64 ? `<img src="${logoBase64}" class="logo-img" alt="${empRazonSocial}" />` : `<div style="font-weight:900; font-size:14px; color:#d97706;">${empRazonSocial}</div>`}
        </td>
        <td class="company-col">
          <div class="company-name">${empRazonSocial}</div>
          <div class="company-sub">RUT: ${empRut} • ${empDireccion}</div>
          <div class="company-sub">Giro: ${empGiro}</div>
          <div class="company-sub">Temuco, Chile • Fono: +56 9 9443 7725</div>
        </td>
        <td class="folio-col">
          <div class="badge-doc">Report Diario Digital</div>
          <div class="folio-number">FOLIO: ${folioCanonico}</div>
          ${folioFisico ? `<div style="font-size: 10px; font-weight: 800; color: #b45309; font-family: 'Courier New', Courier, monospace; margin-top: 2px;">FOLIO FÍSICO: ${folioFisico}</div>` : ''}
          <div style="font-size: 9px; color: #475569; margin-top: 2px;">Fecha Emisión: <strong>${fechaServicio}</strong></div>
        </td>
      </tr>
    </table>

    <!-- 2. ANTECEDENTES DEL SERVICIO Y MANDANTE -->
    <div class="section-header">1. Antecedentes de la Orden de Trabajo & Faena</div>
    <table class="grid-table">
      <tr>
        <td class="lbl">Orden de Trabajo (OT):</td>
        <td class="val" style="color: #b45309; font-family: monospace; font-size: 11px;">${codiOT}</td>
        <td class="lbl">Fecha de Operación:</td>
        <td class="val">${fechaServicio} (Día Correlativo ${diaNum})</td>
      </tr>
      <tr>
        <td class="lbl">Cliente Mandante:</td>
        <td class="val"><strong>${clienteNombre}</strong></td>
        <td class="lbl">RUT Cliente:</td>
        <td class="val">${clienteRut}</td>
      </tr>
      <tr>
        <td class="lbl">Obra / Faena:</td>
        <td class="val">${obraNombre}</td>
        <td class="lbl">Ubicación / Dirección:</td>
        <td class="val">${obraDireccion}</td>
      </tr>
    </table>

    <!-- 3. FLOTA Y RECURSOS ASIGNADOS -->
    <div class="section-header">2. Recursos Operacionales & Flota Asignada</div>
    <table class="grid-table">
      <tr>
        <td class="lbl">Grúa Móvil / Patente:</td>
        <td class="val"><strong style="font-family: monospace; font-size: 11px;">${equipoPatente}</strong> (${equipoModelo})</td>
        <td class="lbl">Operador Responsable:</td>
        <td class="val">${operadorNombre}</td>
      </tr>
      <tr>
        ${riggerNombre ? `
        <td class="lbl">Rigger / Asistente:</td>
        <td class="val">${riggerNombre}</td>
        <td class="lbl">${esNoHorariaPdf || esHoraEfectiva ? 'Modalidad Contractual:' : 'Piso Mínimo Contractual:'}</td>
        <td class="val">${glosaPisoHtml}</td>
        ` : `
        <td class="lbl">${esNoHorariaPdf || esHoraEfectiva ? 'Modalidad Contractual:' : 'Piso Mínimo Contractual:'}</td>
        <td class="val" colspan="3">${glosaPisoHtml}</td>
        `}
      </tr>
    </table>

    <!-- 4. CONTROL DE TIEMPOS Y JORNADA -->
    <div class="section-header">3. Liquidación de Jornada y Tiempos de Servicio</div>
    <table class="metrics-grid">
      <thead>
        <tr>
          <th>Horario Inicio Faena</th>
          <th>Horario Término Faena</th>
          <th>Colación</th>
          <th>${esNoHorariaPdf || esHoraEfectiva ? 'Modalidad OT' : 'Piso Mínimo OT'}</th>
          <th style="background: #047857;">${tituloColumnaTotal}</th>
          <th>Sobretiempo</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td><strong>${horaInicio}</strong></td>
          <td><strong>${horaTermino}</strong></td>
          <td><strong>${colacionTexto}</strong><span class="metric-sub">${Number(horasColacion) > 0 ? `${horasColacion} hrs colación` : 'Sin colación'}</span></td>
          <td>${celdaPisoHtml}</td>
          <td style="background: #ecfdf5;"><span class="metric-highlight">${valorColumnaTotal}</span><span class="metric-sub">${subtituloColumnaTotal}</span></td>
          <td>${celdaSobretiempoHtml}</td>
        </tr>
      </tbody>
    </table>

    <!-- 5. MANIOBRA Y OBSERVACIONES (DEV-08: Se omite sección metrológica de horómetros/odómetros en PDF cliente) -->
    <div class="section-header">4. Detalle de Maniobras de Izaje & Observaciones</div>
    <div class="obs-box">
      <strong>Maniobras Realizadas en Faena:</strong><br>
      ${report.observacion_trabajo || 'Servicio de izaje y maniobras operacionales de grúa móvil según plan de trabajo convenido.'}
      ${obsCliente ? `<div style="margin-top: 8px; padding-top: 6px; border-top: 1px dashed #cbd5e1;"><strong style="color: #0369a1;">Observaciones para el Mandante / Control de Gestión:</strong><br>${obsCliente.replace(/\n/g, '<br>')}</div>` : ''}
      ${report.notas_mecanicas_gsp ? `<br><br><span style="color:#b45309;"><strong>Notas Mecánicas / Taller GSP:</strong> ${report.notas_mecanicas_gsp}</span>` : ''}
    </div>

    <!-- 6. DOBLE FIRMA: MANDANTE EN TERRENO + FES ANALISTA CON PIN -->
    <table class="signatures-table">
      <tr>
        <!-- FIRMA MANDANTE -->
        <td class="sig-card" style="margin-right: 2%;">
          <div class="sig-header">
            <span style="color: #0f172a;">RECEPCIÓN CONFORME MANDANTE</span>
            <span style="color: #047857; font-size: 8.5px;">FAENA TERRENO</span>
          </div>
          <div class="sig-canvas-zone">
            ${firmaMandanteImg}
          </div>
          <div class="sig-data">
            <strong>Nombre:</strong> ${report.cliente_nombre || 'Supervisor Mandante'}<br>
            <strong>RUT:</strong> ${report.cliente_rut || '---'} • <strong>Cargo:</strong> ${report.cliente_cargo || 'Receptor en Faena'}<br>
            <span style="font-size: 8px; color: #64748b;">${gpsTexto}</span><br>
            <span style="font-size: 8px; color: #64748b;">Sello Digital: Touchscreen Faena • ${fechaServicio}</span>
          </div>
        </td>

        <!-- ESPACIO -->
        <td style="width: 2%;"></td>

        <!-- FIRMA ELECTRÓNICA SIMPLE (FES) ANALISTA -->
        <td class="sig-card">
          <div class="sig-header">
            <span style="color: ${codigoFes ? '#166534' : '#b45309'};">${codigoFes ? 'CERTIFICACIÓN DIGITAL ANALISTA PMO' : 'CONTROL OPERACIONAL GSP'}</span>
            <span style="color: ${codigoFes ? '#166534' : '#b45309'}; font-size: 8.5px;">${codigoFes ? 'CONTROL GESTIÓN' : 'EMISIÓN EN FAENA'}</span>
          </div>
          <div class="fes-seal-zone" style="height: auto; min-height: 75px;">
            <div class="fes-stamp">${codigoFes ? '🔒 FIRMA ELECTRÓNICA SIMPLE (FES)' : '📋 REGISTRO OPERATIVO DE FAENA'}</div>
            <div class="fes-code">${folioCanonico}</div>
            ${codigoFes ? `<div style="font-size: 8px; font-weight: 700; color: #166534; font-family: 'Courier New', Courier, monospace; margin-top: 1px;">Sello FES: ${codigoFes}</div>` : ''}
            <div class="fes-legend">${codigoFes ? 'Validado con Clave Secreta PIN y Trazabilidad Criptográfica SHA-256' : 'Registrado en faena con firma táctil mandante y georreferencia GPS'}</div>
          </div>
          <div class="sig-data">
            <strong>Analista:</strong> ${codigoFes ? nombreAnalista : 'Pendiente de Auditoría'}<br>
            <strong>RUT:</strong> ${codigoFes ? rutAnalista : '---'} • <strong>Área:</strong> Control Operacional GSP<br>
            <strong>Fecha/Hora Validación:</strong> ${codigoFes ? fechaValidacionStr : 'En revisión PMO'}<br>
            <span style="font-size: 8px; color: ${codigoFes ? '#166534' : '#64748b'};">${codigoFes ? 'Certificado conforme a Ley N° 19.799 sobre Documentos Electrónicos' : 'Copia operativa emitida en terreno'}</span>
          </div>
        </td>
      </tr>
    </table>

    <!-- 8. PIE DE PÁGINA Y TRAZABILIDAD -->
    <div class="footer-legal">
      Este documento es una copia oficial generada y archivada en el Dossier Operacional del Proyecto ${codiOT} en la plataforma LeanGlobal / ${empRazonSocial}.<br>
      Verificación de validez y descarga oficial en: <strong>${validacionUrl || ((process.env.APP_ENV === 'prod') ? 'https://servidor.leanglobal.cl/lg-gsp-prod/validador-doc' : 'https://servidor.leanglobal.cl/lg-gsp-dev/validador-doc')}</strong>
    </div>

    <!-- 9. ANEXOS DOCUMENTALES E IMÁGENES ADJUNTAS (REQ-1107 / REQ-1198) -->
    ${!excluirAnexos && Array.isArray(data.anexosImagenes) && data.anexosImagenes.length > 0 ? data.anexosImagenes.map((anx, idx) => `
      <div style="page-break-before: always; padding-top: 6px;">
        <div class="section-header">ANEXO #${idx + 1}: ${anx.titulo || 'DOCUMENTO / EVIDENCIA ADJUNTA'} — ${codiOT} (DÍA ${diaNum})</div>
        <div style="border: 1px solid #cbd5e1; border-radius: 6px; padding: 10px; text-align: center; background: #f8fafc; margin-top: 8px;">
          <img src="${anx.dataUri}" style="max-width: 100%; max-height: 235mm; object-fit: contain; display: block; margin: 0 auto;" />
        </div>
      </div>
    `).join('') : ''}

  </body>
  </html>
  `;
}

/**
 * Compila y genera el buffer del PDF oficial del Report Diario con wkhtmltopdf (0% Puppeteer)
 */
async function resolverAnexosDelReporte(data) {
  const anexosImagenes = Array.isArray(data.anexosImagenes) ? [...data.anexosImagenes] : [];
  const anexosPdfs = Array.isArray(data.anexosPdfs) ? [...data.anexosPdfs] : [];
  const rep = data.report || data.reporte || {};
  const dbConn = data.db || db;

  // SPEC-098 v1.1.0 / REQ-1147: Leer configuración de privacidad del analista (Control de Gestión)
  const ajustes = typeof rep.ajustes_analista === 'string'
    ? (() => { try { return JSON.parse(rep.ajustes_analista); } catch (_) { return {}; } })()
    : (rep.ajustes_analista || {});
  const privacidad = data.privacidad_pdf || ajustes.privacidad_pdf || {};

  // 1. Fotos capturadas en terreno (inicio / término de horómetro o tablero)
  // INV-PRIV-01: Por defecto excluidas del PDF del mandante; solo se incluyen si el analista lo autoriza explícitamente (true)
  const incluirFotoIni = privacidad.incluir_foto_inicio === true;
  const incluirFotoFin = privacidad.incluir_foto_termino === true;

  if (incluirFotoIni) {
    const fotoIniRaw = rep.foto_tablero_inicio || rep.id_doc_foto_inicio || rep.foto_horometro_inicio || rep.foto_horometro || null;
    const fotoIni = await resolverFotoComoDataUri(fotoIniRaw, dbConn);
    if (fotoIni) {
      anexosImagenes.push({ titulo: 'FOTOGRAFÍA TABLERO / HORÓMETRO INICIO EN TERRENO', dataUri: fotoIni });
    }
  }

  if (incluirFotoFin) {
    const fotoFinRaw = rep.foto_tablero_termino || rep.id_doc_foto_termino || rep.foto_horometro || null;
    const fotoFin = await resolverFotoComoDataUri(fotoFinRaw, dbConn);
    if (fotoFin) {
      anexosImagenes.push({ titulo: 'FOTOGRAFÍA TABLERO / HORÓMETRO TÉRMINO EN TERRENO', dataUri: fotoFin });
    }
  }

  // 2. Documentos y fotografías autorizadas por el analista en docs_incluidos_pdf + respaldo firmado
  const idsAProcesar = new Set();
  const idsAutorizadosExplicito = new Set();
  if (Array.isArray(privacidad.docs_incluidos_pdf)) {
    privacidad.docs_incluidos_pdf.forEach(id => {
      const num = Number(id);
      if (num && !isNaN(num)) {
        idsAProcesar.add(num);
        idsAutorizadosExplicito.add(num);
      }
    });
  }
  if (data.idDocEvidencia) {
    const num = Number(data.idDocEvidencia);
    if (num && !isNaN(num)) {
      idsAProcesar.add(num);
      idsAutorizadosExplicito.add(num);
    }
  }
  if (ajustes.id_doc_evidencia) {
    const num = Number(ajustes.id_doc_evidencia);
    if (num && !isNaN(num)) {
      idsAProcesar.add(num);
      idsAutorizadosExplicito.add(num);
    }
  }
  if (rep.id_file_respaldo_firmado) {
    const num = Number(rep.id_file_respaldo_firmado);
    if (num && !isNaN(num)) idsAProcesar.add(num);
  }

  for (const idDoc of idsAProcesar) {
    try {
      const fRes = await dbConn.query('SELECT id_doc, mimetype, name_doc_orig, name_doc_interno, path_doc, tipo_doc FROM tfmg_file WHERE id_doc = $1', [idDoc]);
      if (fRes.rows.length > 0) {
        const fRow = fRes.rows[0];
        const esAutorizadoExp = idsAutorizadosExplicito.has(Number(idDoc));
        const tipoRow = String(fRow.tipo_doc || '').toUpperCase();
        const nomOrigRow = String(fRow.name_doc_orig || '').trim();
        const nomIntRow = String(fRow.name_doc_interno || '').trim();
        const esArchivoSistemaReport =
          tipoRow === 'REPORT_DIARIO' ||
          /^Report_Diario_/i.test(nomOrigRow) ||
          /^Report_Diario_/i.test(nomIntRow);

        if (rep.id_doc_pdf && Number(fRow.id_doc) === Number(rep.id_doc_pdf) && esArchivoSistemaReport) {
          console.warn('[ANTI-DRAFT-LOCK] Anexo bloqueado por bucle recursivo (id_doc_pdf activo):', {
            id_doc: fRow.id_doc,
            nombre: fRow.name_doc_orig || fRow.name_doc_interno,
            motivo: 'MISMO_ID_DOC_PDF_ACTIVO'
          });
          continue;
        }
        if (!esAutorizadoExp && (fRow.tipo_doc === 'REPORT_DIARIO' || /^Report_Diario_/i.test(String(fRow.name_doc_orig || '')) || /^Report_Diario_/i.test(String(fRow.name_doc_interno || '')))) {
          console.warn('[ANTI-DRAFT-LOCK] Anexo bloqueado por pureza documental:', {
            id_doc: fRow.id_doc,
            nombre: fRow.name_doc_orig || fRow.name_doc_interno,
            motivo: 'REPORT_DIARIO_EXCLUIDO'
          });
          continue;
        }

        const diskPath = resolveStoragePath(fRow.path_doc || '', fRow.name_doc_interno);
        if (diskPath && fs.existsSync(diskPath) && fs.statSync(diskPath).isFile()) {
          const buf = fs.readFileSync(diskPath);
          const mime = String(fRow.mimetype || fRow.mime_type || '').toLowerCase();
          const ext = path.extname(fRow.name_doc_interno || fRow.name_doc_orig || '').toLowerCase();
          if (mime.includes('pdf') || ext === '.pdf') {
            if (esBorradorReportObsoleto(fRow, buf, rep, data.proyecto, diskPath, { autorizadoExplicito: esAutorizadoExp })) {
              continue;
            }
            anexosPdfs.push(buf);
          } else if (mime.startsWith('image/') || ['.jpg', '.jpeg', '.png', '.webp'].includes(ext)) {
            const imgMime = mime.startsWith('image/') ? mime : (ext === '.png' ? 'image/png' : 'image/jpeg');
            anexosImagenes.push({
              titulo: `DOCUMENTO ADJUNTO (${fRow.name_doc_orig || fRow.name_doc_interno || 'Anexo'})`,
              dataUri: `data:${imgMime};base64,${buf.toString('base64')}`
            });
          }
        }
      }
    } catch (errAnx) {
      console.warn(`[REQ-1107] Aviso resolviendo anexo de reporte ID ${idDoc}:`, errAnx.message);
    }
  }

  return { anexosImagenes, anexosPdfs };
}

async function generarPdfReportDiario(params = {}) {
  const excluirAnexos = Boolean(params?.excluirAnexos);
  const dbConn = params?.db || db;
  let reportResuelto = params.report || params.reporte || {};
  if (!reportResuelto.cliente_firma_canvas_base64 && reportResuelto.id_doc_firma_cliente) {
    const firmaDataUri = await resolverFotoComoDataUri(reportResuelto.id_doc_firma_cliente, dbConn);
    if (firmaDataUri) {
      reportResuelto = { ...reportResuelto, cliente_firma_canvas_base64: firmaDataUri };
    }
  }
  let equiposRelacionales = Array.isArray(params.equiposRelacionales) ? params.equiposRelacionales : null;
  if (!equiposRelacionales && reportResuelto?.id_proyecto && reportResuelto?.id_equipo && dbConn?.query) {
    try {
      const relRes = await dbConn.query(
        `SELECT re.*, e.tipo_equipo, e.modelo
         FROM tpry_rel_equipo re
         LEFT JOIN tequ_equipo e ON re.id_equipo = e.id_equipo
         WHERE re.id_proyecto = $1 AND COALESCE(re.estado_real, 'PROGRAMADO') != 'CANCELADO'
         ORDER BY CASE WHEN COALESCE(re.estado_real, 'PROGRAMADO') = 'REEMPLAZADO' THEN 1 ELSE 0 END, re.id_rel_equipo DESC`,
        [reportResuelto.id_proyecto]
      );
      equiposRelacionales = relRes.rows || [];
    } catch (_) {
      equiposRelacionales = [];
    }
  }
  const empresaInfo = await resolverEmpresaEmisoraReport(params, reportResuelto, dbConn);
  const dataConFirma = { ...params, report: reportResuelto, reporte: reportResuelto, empresaInfo, equiposRelacionales: equiposRelacionales || [], excluirAnexos };
  const { anexosImagenes, anexosPdfs } = excluirAnexos
    ? { anexosImagenes: [], anexosPdfs: [] }
    : await resolverAnexosDelReporte(dataConFirma);
  const htmlContent = buildReportDiarioHtml({ ...dataConFirma, anexosImagenes, excluirAnexos });
  const uuid = uuidv4();
  const tmpDir = os.tmpdir();
  const tempHtmlPath = path.join(tmpDir, `rep_${uuid}.html`);
  const tempPdfPath = path.join(tmpDir, `rep_${uuid}.pdf`);

  fs.writeFileSync(tempHtmlPath, htmlContent, 'utf8');

  try {
    await new Promise((resolve, reject) => {
      const isWin = process.platform === 'win32';
      const cmd = isWin
        ? `wkhtmltopdf --enable-local-file-access --load-error-handling ignore --load-media-error-handling ignore --page-size A4 --orientation Portrait --margin-top 8mm --margin-bottom 8mm --margin-left 8mm --margin-right 8mm "${tempHtmlPath}" "${tempPdfPath}"`
        : `xvfb-run -a --server-args="-screen 0 794x1123x24" wkhtmltopdf --enable-local-file-access --load-error-handling ignore --load-media-error-handling ignore --page-size A4 --orientation Portrait --margin-top 8mm --margin-bottom 8mm --margin-left 8mm --margin-right 8mm "${tempHtmlPath}" "${tempPdfPath}"`;

      exec(cmd, { timeout: 30000 }, (error, stdout, stderr) => {
        if (error && !fs.existsSync(tempPdfPath)) {
          console.error('[ReportDiario wkhtmltopdf] Error:', error.message, stderr);
          return reject(new Error('Fallo al compilar Report Diario con wkhtmltopdf: ' + error.message));
        }
        resolve();
      });
    });

    let finalBuffer = fs.readFileSync(tempPdfPath);

    // REQ-1107 / REQ-1198: Si existen documentos PDF adjuntos (y excluirAnexos === false), fusionar sus páginas al final del PDF oficial
    if (!excluirAnexos && anexosPdfs.length > 0) {
      try {
        const mainDoc = await PDFDocument.load(finalBuffer);
        for (const pdfBuf of anexosPdfs) {
          const annexDoc = await PDFDocument.load(pdfBuf);
          const copiedPages = await mainDoc.copyPages(annexDoc, annexDoc.getPageIndices());
          copiedPages.forEach(p => mainDoc.addPage(p));
        }
        finalBuffer = Buffer.from(await mainDoc.save());
      } catch (mergeErr) {
        console.warn('[REQ-1107] Aviso fusionando PDF anexo al final del reporte:', mergeErr.message);
      }
    }

    return finalBuffer;
  } finally {
    try { if (fs.existsSync(tempHtmlPath)) fs.unlinkSync(tempHtmlPath); } catch (_) {}
    try { if (fs.existsSync(tempPdfPath)) fs.unlinkSync(tempPdfPath); } catch (_) {}
  }
}

module.exports = {
  generarPdfReportDiario,
  buildReportDiarioHtml,
  resolverFotoComoDataUri,
  esBorradorReportObsoleto
};
