const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const estadoPagoModel = require('../models/estadoPagoModel');
const edpPdfService = require('../services/edpPdfService');
const { parsearFacturaDtePdf, parsearOrdenCompraPdf } = require('../services/dtePdfParserService');
const { resolveStoragePath, STORAGE_ROOT, buildStoragePath } = require('../config/storageConfig');
const config = require('../config/config');
const ArchivoModel = require('../models/archivoModel');
const db = require('../config/postgresPool');
const notificacionService = require('../services/notificacionService');
const { isLineaCobroUnico, calcularSubtotalLinea } = require('../utils/lineaCobroUnico');
const {
  UNIDADES_CANON,
  UNIDADES_NO_HORARIAS_CANON,
  parseNumStrict,
  normalizarUnidadCanon,
  resolverReglaComercialProyecto,
  conciliarEdpProyectoCanonica,
  calcularLiquidacionProyecto,
  esProyectoRental,
  calcularDiasCalendarioUtc,
  calcularSubtotalNodo,
  normalizarUnidad
} = require('../services/motorValorizacionService');
const { getModoClasificador, resolverPrincipalYModalidadOT } = require('../services/clasificadorLineasComercialesService');
const { obtenerTarifasDesdeBD, resolverTarifaPorCotizacion } = require('../services/tarifasOperadorService');
const { decryptToken, verificarUsuarioJwtRequest } = require('../middleware/authMiddleware');
const { evaluarPilaresREF } = require('../services/refBibliotecaService');
const { registrarHitoProceso } = require('../services/biDataWarehouseService');

function parseBoolStrict(val, def = false) {
  if (val === undefined || val === null) return def;
  if (typeof val === 'boolean') return val;
  if (typeof val === 'number') return val !== 0;
  const s = String(val).trim().toLowerCase();
  if (s === 'true' || s === '1' || s === 'yes' || s === 'si') return true;
  if (s === 'false' || s === '0' || s === 'no' || s === '') return false;
  return Boolean(val);
}

/**
 * SPEC-038 INV-EDP-28: Determina si un EDP ya cuenta con Firma Hito 1 FES vigente
 * (por lo tanto sus líneas, montos, snapshot y PDF oficial son inmutables).
 */
function esEdpSelladoFes(edp) {
  if (!edp) return false;
  const est = String(edp.estado_edp || 'BORRADOR').toUpperCase();
  return Boolean(edp.id_user_firma_1) && !['BORRADOR', 'OBSERVADO_CONTABILIDAD', 'ANULADO'].includes(est);
}

function extraerEnteroDiasEdp(val) {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'object') {
    return extraerEnteroDiasEdp(val.total_dias ?? val.dias ?? val.dias_liquidados);
  }
  const n = Number(val);
  return Number.isFinite(n) ? Math.max(0, Math.round(n)) : null;
}

function resolverDiasOverrideEdp(edp) {
  if (!edp || edp.dias_respaldados_override === null || edp.dias_respaldados_override === undefined) return null;
  if (String(edp.dias_respaldados_override).trim() === '') return null;
  const n = Number(edp.dias_respaldados_override);
  return Number.isFinite(n) ? Math.max(0, Math.round(n)) : null;
}

async function sincronizarDiasEdpTrasEdicion(dbOrClient, idEdp, { hasDiasOverride, diasOverrideVal, fechaIni, fechaFin }) {
  if (!hasDiasOverride) return null;
  const repMeta = await dbOrClient.query(
    `SELECT COUNT(*)::int AS cnt,
            COUNT(DISTINCT TO_CHAR(r.fecha_reporte, 'YYYY-MM-DD'))::int AS dias_unicos
     FROM tedp_estado_pago_reporte pr
     JOIN tedp_reporte_avance r ON r.id_reporte_avance = pr.id_reporte_avance
     WHERE pr.id_edp = $1
       AND COALESCE(r.estado_reporte, '') != 'ANULADO'
       AND COALESCE(r.es_reporte_interno, false) = false;`,
    [idEdp]
  );
  const cntReps = Number(repMeta.rows[0]?.cnt || 0);
  const diasUnicosReps = Number(repMeta.rows[0]?.dias_unicos || 0);

  if (diasOverrideVal !== null) {
    const syncRes = await dbOrClient.query(
      `UPDATE tedp_estado_pago
       SET dias_liquidados = to_jsonb($1::int),
           dias_arriendo_cobrados = CASE WHEN $2::int = 0 THEN $1::numeric ELSE dias_arriendo_cobrados END
       WHERE id_edp = $3
       RETURNING dias_liquidados, dias_arriendo_cobrados;`,
      [diasOverrideVal, cntReps, idEdp]
    );
    return syncRes.rows[0] || null;
  }

  const diasAuto = cntReps === 0
    ? ((fechaIni && fechaFin) ? calcularDiasCalendarioUtc(fechaIni, fechaFin) : 1)
    : Math.max(diasUnicosReps, 1);
  const syncRes = await dbOrClient.query(
    `UPDATE tedp_estado_pago
     SET dias_liquidados = to_jsonb($1::int),
         dias_arriendo_cobrados = CASE WHEN $2::int = 0 THEN $1::numeric ELSE NULL END
     WHERE id_edp = $3
     RETURNING dias_liquidados, dias_arriendo_cobrados;`,
    [diasAuto, cntReps, idEdp]
  );
  return syncRes.rows[0] || null;
}

function obtenerAppEnvStorage() {
  return (config.dbSchema === 'sch_leangsp_prod' || process.env.APP_ENV === 'prod') ? 'prod' : 'dev';
}

function sanitizarSinBase64(val) {
  if (val === null || val === undefined) return val;
  if (typeof val === 'string') {
    return val.trim().startsWith('data:image/') ? null : val;
  }
  if (Array.isArray(val)) return val.map(sanitizarSinBase64);
  if (typeof val === 'object' && !(val instanceof Date)) {
    const out = {};
    for (const [k, v] of Object.entries(val)) {
      if (k === 'cliente_firma_canvas_base64' || k.endsWith('_base64')) continue;
      if (typeof v === 'string' && v.trim().startsWith('data:image/')) continue;
      out[k] = sanitizarSinBase64(v);
    }
    return out;
  }
  return val;
}

function construirSnapshotConciliacionJson(edpData) {
  const proySan = sanitizarSinBase64({ ...(edpData.proyecto || {}) });
  const repsSan = Array.isArray(edpData.reports) ? edpData.reports.map(r => sanitizarSinBase64(r)) : [];
  const detsSan = Array.isArray(edpData.detalles_adicionales) ? edpData.detalles_adicionales.map(d => sanitizarSinBase64(d)) : [];
  return {
    version_snapshot: 'INV-EDP-28-v1',
    congelado_en: new Date().toISOString(),
    es_rental: Boolean(edpData.es_rental),
    modalidad: edpData.modalidad || 'HORAS',
    resumen_operativo_edp: edpData.resumen_operativo_edp || null,
    periodo_rental: edpData.periodo_rental || null,
    cuadro_acumulativo: edpData.cuadro_acumulativo || null,
    edp_resumen: sanitizarSinBase64(edpData.edp || {}),
    proyecto: proySan,
    detalles_adicionales: detsSan,
    reports: repsSan,
    ordenes_compra: sanitizarSinBase64(edpData.ordenes_compra || []),
    oc_mandante: sanitizarSinBase64(edpData.oc_mandante || null),
    requiere_oc: Boolean(edpData.edp_flujo_v1?.requiere_oc)
  };
}

async function guardarPdfEdpEnStorage(pdfBuffer, { id_edp, numero_edp, codi_proyecto, id_user }) {
  const appEnv = obtenerAppEnvStorage();
  const dirRel = buildStoragePath('GSP', 'reportes', appEnv);
  const dirAbs = path.join(STORAGE_ROOT, dirRel);
  await fs.promises.mkdir(dirAbs, { recursive: true });
  const nameInterno = `${crypto.randomUUID()}.pdf`;
  const destAbs = path.join(dirAbs, nameInterno);
  await fs.promises.writeFile(destAbs, pdfBuffer);
  const nameOrig = `EDP_${numero_edp || id_edp}_${codi_proyecto || 'GSP'}.pdf`.replace(/[^a-zA-Z0-9_.-]/g, '_');
  const archivoModelInst = new ArchivoModel();
  const fRow = await archivoModelInst.insertarTfmgFile(
    'EDP_OFICIAL',
    'application/pdf',
    nameOrig,
    nameInterno,
    dirRel,
    Number(id_user) || 1,
    'ACTIVO'
  );
  return Number(fRow.id_doc);
}

async function servirPdfInmutableDesdeStorage(res, dbConn, idDocPdf, filenameFallback) {
  if (!idDocPdf) return false;
  try {
    const fRes = await dbConn.query(
      `SELECT id_doc, path_doc, name_doc_interno, name_doc_orig, mimetype FROM tfmg_file WHERE id_doc = $1 LIMIT 1;`,
      [Number(idDocPdf)]
    );
    if (fRes.rows.length === 0) return false;
    const fRow = fRes.rows[0];
    const absPath = resolveStoragePath(fRow.path_doc || '', fRow.name_doc_interno);
    if (!absPath || !fs.existsSync(absPath)) return false;
    const pdfBuffer = await fs.promises.readFile(absPath);
    const fname = filenameFallback || fRow.name_doc_orig || `EDP_${idDocPdf}.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${fname}"`);
    res.setHeader('Content-Length', pdfBuffer.length);
    res.setHeader('X-EDP-Immutable-Doc', String(idDocPdf));
    res.end(pdfBuffer);
    return true;
  } catch (err) {
    console.warn('[EDP_IMMUTABLE_READ] Error leyendo PDF desde LG-Storage:', err.message);
    return false;
  }
}

async function reconstruirEdpDataDesdeCongelado(idEdp, dbConn, { excluirAnexosOverride = undefined } = {}) {
  const edpRes = await dbConn.query(
    `SELECT e.*, p.codi_proyecto, p.nombre_proyecto, p.fecha_plan_ini, p.fecha_plan_fin, p.json_field AS proy_json,
            TO_CHAR(e.fecha_emision, 'YYYY-MM-DD') AS fecha_emision_iso,
            TO_CHAR(e.fecha_corte_inicio, 'YYYY-MM-DD') AS fecha_corte_inicio_iso,
            TO_CHAR(e.fecha_corte_fin, 'YYYY-MM-DD') AS fecha_corte_fin_iso,
            COALESCE(c.razon_social, c.name_empresa, p.json_field->'crm_v1'->>'cliente_nombre', p.json_field->'datos_generales'->>'cliente_nombre') AS cliente_nombre,
            COALESCE(c.rut_empresa, p.json_field->'crm_v1'->>'cliente_rut', p.json_field->'datos_generales'->>'cliente_rut') AS cliente_rut,
            COALESCE(em.razon_social, em.name_empresa, 'ARRIENDO DE GRÚAS SAN PABLO SPA') AS empresa_razon_social,
            COALESCE(em.rut_empresa, '76.849.230-1') AS empresa_rut,
            COALESCE(em.giro, 'Arriendo de Maquinarias y Grúas') AS empresa_giro,
            COALESCE(em.direccion, em.direccion_facturacion, 'Panamericana Norte #1020') AS empresa_direccion,
            COALESCE(em.logo_empresa, 'logo-sanpablo.png') AS empresa_logo,
            u1.name_frst AS u1_name, u1.apellido_pat AS u1_apellido, u1.email AS u1_email, u1.rut AS u1_rut,
            u2.name_frst AS u2_name, u2.apellido_pat AS u2_apellido, u2.email AS u2_email, u2.rut AS u2_rut,
            ud.name_frst AS ud_name, ud.apellido_pat AS ud_apellido, ud.email AS ud_email
     FROM tedp_estado_pago e
     JOIN tpry_proyecto p ON e.id_proyecto = p.id_proyecto
     LEFT JOIN tpar_empresas c ON p.id_empresa_cliente = c.id_empresa
     LEFT JOIN tpar_empresas em ON p.id_empresa = em.id_empresa
     LEFT JOIN tsec_users u1 ON e.id_user_firma_1 = u1.id_user
     LEFT JOIN tsec_users u2 ON e.id_user_firma_2 = u2.id_user
     LEFT JOIN tsec_users ud ON e.id_user_devolucion = ud.id_user
     WHERE e.id_edp = $1;`,
    [Number(idEdp)]
  );
  if (edpRes.rows.length === 0) {
    const err = new Error('Estado de Pago no encontrado para reconstrucción.');
    err.statusCode = 404;
    throw err;
  }
  const edp = edpRes.rows[0];
  const [detRes, dteRes, puenteRes, itsRes] = await Promise.all([
    dbConn.query(`SELECT * FROM tedp_estado_pago_detalle WHERE id_edp = $1 ORDER BY orden_linea ASC, id_edp_detalle ASC;`, [edp.id_edp]),
    dbConn.query(`SELECT * FROM tedp_factura_dte WHERE id_edp = $1 ORDER BY id_factura_dte ASC;`, [edp.id_edp]),
    dbConn.query(`SELECT id_reporte_avance FROM tedp_estado_pago_reporte WHERE id_edp = $1;`, [edp.id_edp]),
    dbConn.query(`SELECT folio_its FROM tits_informe_termino WHERE id_proyecto = $1 ORDER BY version DESC, id_its DESC LIMIT 1;`, [edp.id_proyecto])
  ]);
  const detallesPersistidos = detRes.rows || [];
  const facturasEdpRel = dteRes.rows || [];
  const repsPuenteIds = new Set((puenteRes.rows || []).map(x => Number(x.id_reporte_avance)));
  const folioIts = itsRes.rows[0]?.folio_its || null;

  const snap = (edp.snapshot_conciliacion_json && typeof edp.snapshot_conciliacion_json === 'object' && edp.snapshot_conciliacion_json.edp_resumen)
    ? edp.snapshot_conciliacion_json
    : null;

  if (!snap && detallesPersistidos.length === 0) {
    const err = new Error(`El EDP ${edp.numero_edp} firmado no posee detalle persistido ni snapshot congelado para reconstruir el PDF sin recalcular.`);
    err.statusCode = 409;
    err.code = 'EDP_HISTORICO_SIN_DETALLE';
    throw err;
  }

  const jf = typeof edp.proy_json === 'string' ? JSON.parse(edp.proy_json || '{}') : (edp.proy_json || {});
  const crmV1 = jf.crm_v1 || {};
  const foliosDteRel = facturasEdpRel.length > 0
    ? facturasEdpRel.map(f => f.folio_dte).filter(Boolean).join(', ')
    : (edp.folio_factura_erp || null);
  const sumaNetoDtePdf = facturasEdpRel.reduce((acc, f) => acc + Math.round(Number(f.monto_neto || 0)), 0);
  const naturalezaEdpPdf = String(edp.naturaleza_edp || 'DE_COBRO').toUpperCase() === 'INFORMATIVO' ? 'INFORMATIVO' : 'DE_COBRO';
  const esInformativoPdf = naturalezaEdpPdf === 'INFORMATIVO';
  const excluirAnexos = excluirAnexosOverride !== undefined
    ? Boolean(excluirAnexosOverride)
    : (edp.incluir_anexos_dossier === false);

  const ordenesCompra = snap?.ordenes_compra || crmV1.ordenes_compra || jf.ordenes_compra || [];
  const ocPrincipal = snap?.oc_mandante || jf.oc_v1 || ordenesCompra[0] || null;
  const requiereOcPdf = snap ? Boolean(snap.requiere_oc) : Boolean(crmV1.requiere_oc_hes ?? jf.datos_generales?.requiere_oc_hes ?? false);
  const tieneOcPdf = Boolean(ocPrincipal?.numero_oc || ordenesCompra.length > 0);

  const edpFlujoPdf = reconstruirFlujoEdpRelacional(edp, {
    requiereOc: requiereOcPdf,
    tieneOc: tieneOcPdf,
    foliosOverride: foliosDteRel,
    sumaNetoDte: sumaNetoDtePdf,
    cntDte: facturasEdpRel.length
  });
  const facturaDtePdf = (!esInformativoPdf && foliosDteRel)
    ? {
        factura_numero: foliosDteRel,
        fecha_facturacion: facturasEdpRel[facturasEdpRel.length - 1]?.fecha_emision || edp.fecha_facturacion_erp || null,
        monto_facturado_neto: sumaNetoDtePdf,
        cantidad_facturas: facturasEdpRel.length
      }
    : null;

  if (snap) {
    const detallesFinales = detallesPersistidos.length > 0 ? detallesPersistidos : (snap.detalles_adicionales || []);
    const edpConsolidado = {
      ...(snap.edp_resumen || {}),
      id_edp: edp.id_edp,
      numero_edp: edp.numero_edp,
      estado_edp: edp.estado_edp,
      folio_factura_erp: foliosDteRel || edp.folio_factura_erp || null,
      incluir_anexos_dossier: edp.incluir_anexos_dossier !== false
    };
    const descuentoMonto = Number(edpConsolidado.descuento_tesoreria ?? edp.descuento_tesoreria ?? 0);
    return {
      edp,
      proyectoCod: edp.codi_proyecto,
      edpData: {
        edp: edpConsolidado,
        es_rental: Boolean(snap.es_rental),
        modalidad: snap.modalidad || 'HORAS',
        resumen_operativo_edp: snap.resumen_operativo_edp || null,
        periodo_rental: snap.periodo_rental || null,
        cuadro_acumulativo: snap.cuadro_acumulativo || null,
        excluirAnexos,
        db: dbConn,
        proyecto: {
          ...(snap.proyecto || {}),
          empresa_razon_social: edp.empresa_razon_social || snap.proyecto?.empresa_razon_social,
          empresa_rut: edp.empresa_rut || snap.proyecto?.empresa_rut,
          empresa_giro: edp.empresa_giro || snap.proyecto?.empresa_giro,
          empresa_direccion: edp.empresa_direccion || snap.proyecto?.empresa_direccion,
          empresa_logo: edp.empresa_logo || snap.proyecto?.empresa_logo
        },
        reports: Array.isArray(snap.reports) ? snap.reports : [],
        detalles_adicionales: detallesFinales,
        descuento_tesoreria: descuentoMonto > 0 ? { monto: descuentoMonto, motivo: edp.motivo_descuento || '' } : null,
        firma_comercial: edp.firma_3_comercial || jf.edp_firma_comercial || null,
        edp_flujo_v1: edpFlujoPdf,
        ordenes_compra: ordenesCompra,
        oc_mandante: ocPrincipal,
        factura_dte: facturaDtePdf
      }
    };
  }

  // Fallback histórico (solo si no existe snapshot_conciliacion_json pero SÍ existen filas en tedp_estado_pago_detalle):
  // Reconstruye reportes vinculados y cabecera sin llamar jamás a conciliarEdpProyectoCanonica / crm_v1.
  let reports = [];
  try {
    const repRes = await dbConn.query(`
      SELECT r.*,
             TO_CHAR(r.fecha_reporte, 'YYYY-MM-DD') AS fecha_reporte_iso,
             to_char(r.fecha_inicio_servicio AT TIME ZONE 'America/Santiago', 'HH24:MI') AS hora_inicio,
             to_char(r.fecha_termino_servicio AT TIME ZONE 'America/Santiago', 'HH24:MI') AS hora_termino,
             e.patente, e.modelo, e.marca, e.tipo_equipo,
             COALESCE(u_op.name_frst || ' ' || u_op.apellido_pat, 'Operador') AS operador_nombre,
             COALESCE(NULLIF(TRIM(COALESCE(u_rig.name_frst, '') || ' ' || COALESCE(u_rig.apellido_pat, '')), ''), '') AS rigger_nombre,
             COALESCE(NULLIF(TRIM(COALESCE(u_val.name_frst, '') || ' ' || COALESCE(u_val.apellido_pat, '')), ''), 'Yiara Mendoza — Control de Gestión') AS validador_nombre,
             u_val.rut AS validador_rut, u_val.email AS validador_email,
             u_val.name_frst AS val_nombre, u_val.apellido_pat AS val_apellido
      FROM tedp_reporte_avance r
      LEFT JOIN tequ_equipo e ON r.id_equipo = e.id_equipo
      LEFT JOIN tsec_users u_op ON r.id_user_operador = u_op.id_user
      LEFT JOIN tsec_users u_rig ON r.id_user_rigger = u_rig.id_user
      LEFT JOIN tsec_users u_val ON r.id_user_validador = u_val.id_user
      WHERE r.id_proyecto = $1
        AND COALESCE(r.estado_reporte, '') != 'ANULADO'
      ORDER BY r.fecha_reporte ASC, r.dia_correlativo ASC;
    `, [edp.id_proyecto]);
    reports = (repRes.rows || [])
      .filter(r => Number(r.id_edp) === Number(edp.id_edp) || repsPuenteIds.has(Number(r.id_reporte_avance)))
      .map(r => ({
        ...r,
        equipo_patente: r.patente || 'S/P',
        equipo_modelo: r.modelo || 'Grúa',
        equipo_marca: r.marca || '',
        equipo_tipo: r.tipo_equipo || ''
      }));
  } catch (_) {
    reports = [];
  }

  const descuentoMonto = Math.max(0, Math.round(Number(edp.descuento_tesoreria || 0)));
  const totalNetoFinal = Math.round(Number(edp.monto_neto || 0));
  const subtotalBase = Math.round(Number(edp.monto_subtotal_base || (totalNetoFinal + descuentoMonto)));
  const totalIvaFinal = Math.round(Number(edp.monto_iva || Math.round(totalNetoFinal * 0.19)));
  const totalBrutoFinal = Math.round(Number(edp.monto_total || (totalNetoFinal + totalIvaFinal)));
  const esRentalHist = esProyectoRental({ json_field: jf });
  const resumenOperativoHist = construirResumenOperativoEdp({
    edp: { ...edp, edicion_manual_lineas: true },
    esRental: esRentalHist,
    modalidad: esRentalHist ? 'RENTAL' : 'HORAS',
    reglaComercial: resolverReglaComercialProyecto(jf, null, []),
    detalles: detallesPersistidos,
    reports,
    proyecto: { json_field: jf, horas_mes_minimas: Number(parseNumStrict(crmV1.horas_mes_minimas) ?? 0) }
  });
  const hoyIso = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Santiago' });
  const diasOverrideHist = resolverDiasOverrideEdp(edp);
  const diasLiqHist = extraerEnteroDiasEdp(edp.dias_liquidados);
  const diasArriendoHist = extraerEnteroDiasEdp(edp.dias_arriendo_cobrados);
  const edpConsolidadoHist = {
    id_edp: edp.id_edp,
    numero_edp: edp.numero_edp,
    correlativo_edp: edp.correlativo_edp || 1,
    naturaleza_edp: naturalezaEdpPdf,
    tipo_emision: edp.tipo_emision || 'CIERRE_MENSUAL',
    folio_its: folioIts,
    fecha_emision: edp.fecha_emision_iso || hoyIso,
    fecha_corte_inicio: edp.fecha_corte_inicio_iso || reports[0]?.fecha_reporte_iso || hoyIso,
    fecha_corte_fin: edp.fecha_corte_fin_iso || reports[reports.length - 1]?.fecha_reporte_iso || hoyIso,
    dias_totales: diasOverrideHist !== null
      ? diasOverrideHist
      : (reports.length > 0 ? reports.length : Math.max(diasArriendoHist ?? diasLiqHist ?? 1, 1)),
    dias_respaldados_override: diasOverrideHist,
    edicion_manual_lineas: Boolean(edp.edicion_manual_lineas),
    horas_facturables_override: edp.horas_facturables_override ?? null,
    horas_sobretiempo_override: edp.horas_sobretiempo_override ?? null,
    monto_sobretiempo_override: edp.monto_sobretiempo_override ?? null,
    dias_arriendo_cobrados: diasOverrideHist !== null ? diasOverrideHist : (edp.dias_arriendo_cobrados ?? null),
    dias_liquidados: diasOverrideHist !== null ? diasOverrideHist : (diasLiqHist ?? edp.dias_liquidados ?? null),
    horas_facturables_totales: resumenOperativoHist.horas_totales_cobradas,
    horas_sobretiempo_totales: resumenOperativoHist.horas_st_cobradas,
    monto_subtotal_base: subtotalBase,
    monto_acumulado_obra_neto: Number(edp.monto_acumulado_obra_neto || subtotalBase),
    monto_descuento_edp_anteriores: Number(edp.monto_descuento_edp_anteriores || 0),
    descuento_tesoreria: descuentoMonto,
    monto_neto: totalNetoFinal,
    monto_iva: totalIvaFinal,
    monto_total: totalBrutoFinal,
    folio_factura_erp: foliosDteRel,
    estado_edp: edp.estado_edp,
    observaciones: edp.observaciones || null,
    motivo_excepcion: edp.motivo_excepcion || null,
    incluir_traslado: edp.incluir_traslado !== undefined ? Boolean(edp.incluir_traslado) : true,
    incluir_anexos_dossier: edp.incluir_anexos_dossier !== false
  };

  return {
    edp,
    proyectoCod: edp.codi_proyecto,
    edpData: {
      edp: edpConsolidadoHist,
      es_rental: esRentalHist,
      modalidad: esRentalHist ? 'RENTAL' : 'HORAS',
      resumen_operativo_edp: resumenOperativoHist,
      periodo_rental: null,
      cuadro_acumulativo: null,
      excluirAnexos,
      db: dbConn,
      proyecto: {
        id_proyecto: edp.id_proyecto,
        codi_proyecto: edp.codi_proyecto,
        folio_its: folioIts,
        cliente_nombre: edp.cliente_nombre || 'Cliente Mandante',
        cliente_rut: edp.cliente_rut || 'S/R',
        obra_nombre: crmV1.obra_nombre || jf.obra_nombre || edp.nombre_proyecto || 'Faena Principal',
        obra_direccion: crmV1.obra_direccion || jf.obra_direccion || crmV1.direccion_faena || 'En Faena',
        obra_comuna: crmV1.obra_comuna || '',
        contacto_nombre: crmV1.contacto_nombre || jf.datos_generales?.contacto_nombre || 'Administración de Obra',
        forma_pago: edpPdfService.formatearCondicionPagoCrm(crmV1, jf),
        vendedor_nombre: crmV1.vendedor_nombre || jf.vendedor_nombre || 'Ejecutivo Comercial',
        vendedor_email: crmV1.vendedor_email || '',
        empresa_razon_social: edp.empresa_razon_social,
        empresa_rut: edp.empresa_rut,
        empresa_giro: edp.empresa_giro,
        empresa_direccion: edp.empresa_direccion,
        empresa_logo: edp.empresa_logo,
        horas_mes_minimas: Number(parseNumStrict(crmV1.horas_mes_minimas) ?? 0)
      },
      reports,
      detalles_adicionales: detallesPersistidos,
      descuento_tesoreria: descuentoMonto > 0 ? { monto: descuentoMonto, motivo: edp.motivo_descuento || '' } : null,
      firma_comercial: edp.firma_3_comercial || jf.edp_firma_comercial || null,
      edp_flujo_v1: edpFlujoPdf,
      ordenes_compra: ordenesCompra,
      oc_mandante: ocPrincipal,
      factura_dte: facturaDtePdf
    }
  };
}

async function regenerarPdfSelladoDesdeCongelado(idEdp, idUserExec, dbConn) {
  const { edp, proyectoCod, edpData } = await reconstruirEdpDataDesdeCongelado(idEdp, dbConn);
  const pdfBuffer = await edpPdfService.generarPdfEdpBuffer(edpData);
  const newDocId = await guardarPdfEdpEnStorage(pdfBuffer, {
    id_edp: edp.id_edp,
    numero_edp: edp.numero_edp,
    codi_proyecto: proyectoCod,
    id_user: idUserExec
  });
  await dbConn.query(
    `UPDATE tedp_estado_pago SET id_doc_pdf_edp = $1 WHERE id_edp = $2;`,
    [newDocId, edp.id_edp]
  );
  return { id_doc_pdf_edp: newDocId, pdfBuffer };
}

async function congelarYSellarHito1({ targetEdp, id_proyecto, usuario, codigoFes, obsPaso1, esInformativo, requiereOc, tieneOc, dbConn }) {
  const [detRes, dteRes, puenteRes] = await Promise.all([
    dbConn.query(`SELECT * FROM tedp_estado_pago_detalle WHERE id_edp = $1 ORDER BY orden_linea ASC, id_edp_detalle ASC;`, [targetEdp.id_edp]),
    dbConn.query(`SELECT * FROM tedp_factura_dte WHERE id_edp = $1 ORDER BY id_factura_dte ASC;`, [targetEdp.id_edp]),
    dbConn.query(`SELECT id_reporte_avance FROM tedp_estado_pago_reporte WHERE id_edp = $1;`, [targetEdp.id_edp])
  ]);
  const detallesPersistidos = detRes.rows || [];
  const facturasEdpRel = dteRes.rows || [];
  const repsPuenteIds = new Set((puenteRes.rows || []).map(x => Number(x.id_reporte_avance)));

  const dinRes = await construirEdpDataDinamicoParaBorrador({
    edp: targetEdp,
    idProyecto: id_proyecto,
    detallesPersistidos,
    facturasEdpRel,
    repsPuenteIds,
    excluirAnexosQuery: undefined,
    dbConn
  });
  if (dinRes.notFound) {
    throw new Error('Proyecto no encontrado al congelar Hito 1 FES del EDP.');
  }

  // Asegurar que tedp_estado_pago_detalle quede poblado antes de sellar
  const detallesFinales = dinRes.edpData.detalles_adicionales || [];
  if (detallesPersistidos.length === 0 && detallesFinales.length > 0) {
    let ord = 1;
    for (const it of detallesFinales) {
      const cantNum = extraerCantidadLineaDetalle(it);
      await dbConn.query(
        `INSERT INTO tedp_estado_pago_detalle (
          id_edp, orden_linea, tipo_item, id_equipo, concepto, subtitulo, unidad_cobro, cantidad, precio_unitario, monto_subtotal, subtotal_manual
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11);`,
        [
          targetEdp.id_edp,
          ord++,
          String(it.tipo_item || it.tipo || 'EQUIPO').slice(0, 40),
          it.id_equipo ? Number(it.id_equipo) : null,
          String(it.concepto || it.descripcion || 'Servicio de Izaje').slice(0, 255),
          it.subtitulo ? String(it.subtitulo) : null,
          normalizarUnidadCobroDb20(it.unidad_cobro || it.unidad || 'Horas'),
          cantNum,
          parseNumStrict(it.precio_unitario ?? it.valorUnitario) ?? 0,
          Math.round(Number(it.monto_subtotal || 0)),
          Boolean(it.subtotal_manual)
        ]
      );
    }
  }

  // Estampar vista previa de Hito 1 en el flujo del PDF que se va a sellar
  const estadoHito1 = esInformativo ? 'EMITIDO_INFORMATIVO' : 'EN_CONTABILIDAD';
  const pasoHito1 = esInformativo ? 1 : 2;
  const edpConFirma1Preview = {
    ...targetEdp,
    estado_edp: estadoHito1,
    paso_actual: pasoHito1,
    id_user_firma_1: usuario.id_user,
    fecha_firma_1: new Date(),
    codigo_fes_1: codigoFes,
    obs_firma_1: obsPaso1,
    u1_name: usuario.name_frst,
    u1_apellido: usuario.apellido_pat,
    u1_email: usuario.email,
    u1_rut: usuario.rut
  };
  dinRes.edpData.edp = {
    ...dinRes.edpData.edp,
    estado_edp: estadoHito1,
    paso_actual: pasoHito1
  };
  dinRes.edpData.edp_flujo_v1 = reconstruirFlujoEdpRelacional(edpConFirma1Preview, {
    requiereOc,
    tieneOc,
    foliosOverride: dinRes.edpData.edp?.folio_factura_erp || null,
    sumaNetoDte: facturasEdpRel.reduce((a, f) => a + Math.round(Number(f.monto_neto || 0)), 0),
    cntDte: facturasEdpRel.length
  });

  const pdfBuffer = await edpPdfService.generarPdfEdpBuffer(dinRes.edpData);
  const idDocPdf = await guardarPdfEdpEnStorage(pdfBuffer, {
    id_edp: targetEdp.id_edp,
    numero_edp: targetEdp.numero_edp,
    codi_proyecto: dinRes.proyecto?.codi_proyecto,
    id_user: usuario.id_user
  });
  const snapshotJson = construirSnapshotConciliacionJson(dinRes.edpData);

  return {
    snapshotJson,
    idDocPdf,
    subtotalBase: dinRes.subtotalBase,
    totalNetoFinal: dinRes.totalNetoFinal,
    totalIvaFinal: dinRes.totalIvaFinal,
    totalBrutoFinal: dinRes.totalBrutoFinal
  };
}

async function resolverUsuarioSolicitantePdf(req, dbConn) {
  return verificarUsuarioJwtRequest(req, dbConn || db, { permitirQueryToken: true });
}

const ADMIN_ROLE_NAMES_EDP_STRICT = new Set(['ADMIN', 'SUPER_ADMIN', 'ADMINISTRADOR', 'GSP_ADMIN']);

function esUsuarioSoloAdminReversa(authUser) {
  if (!authUser || !authUser.id_user) return false;
  if (Array.isArray(authUser.rolesIds) && authUser.rolesIds.some((id) => Number(id) === 1)) {
    return true;
  }
  if (Array.isArray(authUser.rolesNames)) {
    return authUser.rolesNames.some((rn) => ADMIN_ROLE_NAMES_EDP_STRICT.has(String(rn || '').trim().toUpperCase()));
  }
  return false;
}

async function verificarPinFesContraHash(pinOrHashInput, storedHash) {
  const input = String(pinOrHashInput || '').trim();
  const stored = String(storedHash || '').trim();
  if (!input || !stored) return false;

  const esPinCrudo4 = /^\d{4}$/.test(input);
  const inputSha256 = esPinCrudo4
    ? crypto.createHash('sha256').update(input).digest('hex')
    : input.toLowerCase();

  if (/^[0-9a-f]{64}$/i.test(stored)) {
    if (!/^[0-9a-f]{64}$/i.test(inputSha256)) return false;
    const a = Buffer.from(inputSha256.toLowerCase(), 'utf8');
    const b = Buffer.from(stored.toLowerCase(), 'utf8');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }

  if (/^\$2[aby]\$/i.test(stored)) {
    return esPinCrudo4 ? bcrypt.compare(input, stored) : false;
  }

  if (/^\d{4}$/.test(stored)) {
    const storedSha = crypto.createHash('sha256').update(stored).digest('hex');
    return input === stored || inputSha256 === storedSha;
  }

  return input.toLowerCase() === stored.toLowerCase();
}

exports.registrarPingDesplazamiento = async (req, res) => {
  try {
    const data = await estadoPagoModel.registrarPingDesplazamiento(req.body);
    res.status(201).json({ message: "Ping de desplazamiento registrado", data });
  } catch (error) {
    console.error("[DESPLAZAMIENTO] Error al registrar ping:", error);
    res.status(500).json({ message: "Error al registrar ping de desplazamiento", error: error.message });
  }
};

exports.crearReporteDiario = async (req, res) => {
  try {
    const data = await estadoPagoModel.crearReporteDiario(req.body);
    res.status(201).json({ message: "Reporte diario registrado exitosamente", data });
  } catch (error) {
    console.error("[REPORTE_DIARIO] Error al crear reporte diario:", error);
    res.status(500).json({ message: "Error al crear reporte diario", error: error.message });
  }
};

exports.getReportesDiariosPorProyecto = async (req, res) => {
  try {
    const { id } = req.params;
    const data = await estadoPagoModel.getReportesDiariosPorProyecto(id);
    res.status(200).json(data);
  } catch (error) {
    console.error("[REPORTE_DIARIO] Error obteniendo reportes:", error);
    res.status(500).json({ message: "Error al obtener reportes diarios", error: error.message });
  }
};

function normalizarFechaCorteIso(val) {
  if (!val) return null;
  if (val instanceof Date && !isNaN(val.getTime())) {
    if (val.getUTCHours() === 0 && val.getUTCMinutes() === 0 && val.getUTCSeconds() === 0) {
      return val.toISOString().slice(0, 10);
    }
    const santiagoIso = val.toLocaleDateString('en-CA', { timeZone: 'America/Santiago' });
    if (/^\d{4}-\d{2}-\d{2}$/.test(santiagoIso)) return santiagoIso;
    return val.toISOString().slice(0, 10);
  }
  const s = String(val).trim().slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null;
}

/**
 * Normaliza cualquier unidad de cobro a un texto limpio <= 20 caracteres para tedp_estado_pago_detalle.unidad_cobro (VARCHAR(20)).
 */
function normalizarUnidadCobroDb20(uRaw) {
  const s = String(uRaw || 'Horas').trim();
  if (!s) return 'Horas';
  const uUp = s.toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
  if (uUp === 'HORA EFECTIVA' || uUp === 'HORAS EFECTIVAS') return 'Hora Efectiva';
  if (uUp === 'HRS DIA' || uUp === 'HRS DIA MIN' || uUp.includes('HORAS DIARIAS MIN') || uUp.includes('HORAS DIA MIN')) return 'Horas Dia Minimas';
  if (uUp === 'HRS MES' || uUp === 'HRS MES MIN' || uUp.includes('HORAS MES MIN')) return 'Horas Mes Minimas';
  if (uUp === 'VALOR FIJO DIARIO' || uUp === 'FIJO DIARIO' || uUp === 'DIARIO') return 'Valor Fijo Diario';
  if (uUp === 'VALOR FIJO MENSUAL' || uUp === 'FIJO MENSUAL' || uUp === 'MENSUAL') return 'Valor Fijo Mensual';
  if (uUp === 'VALOR FIJO' || uUp === 'SUMA ALZADA') return 'Valor Fijo';
  if (uUp === 'TRASLADO IDA VUELTA' || uUp.includes('TRASLADO IDA/VUELTA') || uUp.includes('IDA Y VUELTA')) return 'Traslado Ida/Vuelta';
  if (uUp === 'TRASLADO VUELTA' || uUp.includes('TRASLADO RETORNO')) return 'Traslado Vuelta';
  if (uUp === 'TRASLADO IDA') return 'Traslado Ida';
  if (s.length <= 20) return s;
  const cod = normalizarUnidadCanon(s);
  switch (cod) {
    case UNIDADES_CANON.HORA_EFECTIVA: return 'Hora Efectiva';
    case UNIDADES_CANON.HRS_DIA_MIN: return 'Horas Dia Minimas';
    case UNIDADES_CANON.HRS_MES_MIN: return 'Horas Mes Minimas';
    case UNIDADES_CANON.VALOR_FIJO_DIARIO: return 'Valor Fijo Diario';
    case UNIDADES_CANON.VALOR_FIJO_MENSUAL: return 'Valor Fijo Mensual';
    case UNIDADES_CANON.VALOR_FIJO: return 'Valor Fijo';
    case UNIDADES_CANON.TRASLADO_IDA_VUELTA: return 'Traslado Ida/Vuelta';
    case UNIDADES_CANON.TRASLADO_IDA: return 'Traslado Ida';
    case UNIDADES_CANON.TRASLADO_VUELTA: return 'Traslado Vuelta';
    default: return s.slice(0, 20).trim();
  }
}

function esLineaDetalleHorariaEdp(it) {
  if (!it || typeof it !== 'object') return false;
  const rawU = String(it.unidad_cobro || it.unidad || it.unidad_mostrar || '').trim();
  const uUp = rawU.toUpperCase();
  if (!rawU || uUp === 'GL' || uUp.includes('FIJO') || uUp.includes('ALZADA') || uUp.includes('TRASLADO') || uUp.includes('FLETE')) {
    return false;
  }
  const cod = normalizarUnidadCanon(rawU, it);
  return cod === UNIDADES_CANON.HORA_EFECTIVA || cod === UNIDADES_CANON.HRS_DIA_MIN || cod === UNIDADES_CANON.HRS_MES_MIN;
}

function extraerCantidadLineaDetalle(it) {
  if (!it || typeof it !== 'object') return 1;
  if (typeof it.cantidad === 'string' && /^\s*\d+(?:[.,]\d+)?\s*hrs?\s*$/i.test(it.cantidad)) {
    const m = it.cantidad.trim().match(/^-?\d+(?:[.,]\d+)?/);
    const n = m ? parseFloat(m[0].replace(',', '.')) : NaN;
    if (!Number.isNaN(n) && n >= 0) return n;
  }
  if (esLineaDetalleHorariaEdp(it) && typeof it.horas_aplicadas === 'number' && !Number.isNaN(it.horas_aplicadas) && it.horas_aplicadas >= 0) {
    return it.horas_aplicadas;
  }
  const cantNum = parseNumStrict(it.cantidad_numerica);
  if (cantNum !== null && cantNum >= 0) return cantNum;
  if (typeof it.cantidad === 'number' && !Number.isNaN(it.cantidad) && it.cantidad >= 0) return it.cantidad;
  if (it.cantidad !== undefined && it.cantidad !== null) {
    const m = String(it.cantidad).trim().match(/^-?\d+(?:[.,]\d+)?/);
    const n = m ? parseFloat(m[0].replace(',', '.')) : NaN;
    if (!Number.isNaN(n) && n >= 0) return n;
  }
  return 1;
}

/**
 * Construye el contrato canónico resumen_operativo_edp (SPEC-038 §18.2 / REQ-1258)
 * asegurando cuadratura 1:1 entre Web, BD y PDF Oficial.
 */
function construirResumenOperativoEdp({
  edp = null,
  esRental = false,
  modalidad = '',
  reglaComercial = null,
  detalles = [],
  reports = [],
  proyecto = null
} = {}) {
  const reportsValidos = (Array.isArray(reports) ? reports : []).filter(
    r => r && r.es_reporte_interno !== true && String(r.estado_reporte || '').toUpperCase() !== 'ANULADO'
  );
  const horasOperadasTerreno = Number(
    reportsValidos.reduce((acc, r) => acc + Math.max(0, parseNumStrict(r.horas_operadas) ?? 0), 0).toFixed(1)
  );

  const lineas = Array.isArray(detalles) ? detalles : [];
  const lineasHorarias = lineas.filter(esLineaDetalleHorariaEdp);
  const regla = reglaComercial || (proyecto?.json_field ? resolverReglaComercialProyecto(proyecto.json_field) : null);

  const esMixtoConHoras = !esRental && (
    lineas.length > 0
      ? lineasHorarias.length > 0
      : Boolean(regla?.tieneLineaHoraria || regla?.cobraPorHora)
  );

  let modoKpi = 'NO_HORARIO';
  if (esRental) {
    modoKpi = 'RENTAL';
  } else if (esMixtoConHoras) {
    modoKpi = 'HORARIO';
  }

  const modUpper = String(modalidad || '').trim().toUpperCase();
  const unidadPrincipalCanon = regla?.unidadCobro || '';

  let etiquetaModalidad = 'VALOR FIJO / SUMA ALZADA';
  if (modoKpi === 'RENTAL') {
    etiquetaModalidad = 'ARRIENDO RENTAL';
  } else if (modoKpi === 'NO_HORARIO') {
    const tieneDiario = modUpper === 'VALOR_FIJO_DIARIO' ||
      unidadPrincipalCanon === UNIDADES_CANON.VALOR_FIJO_DIARIO ||
      lineas.some(l => normalizarUnidadCanon(l?.unidad_cobro || l?.unidad || l?.unidad_mostrar, l) === UNIDADES_CANON.VALOR_FIJO_DIARIO);
    const tieneMensual = modUpper === 'VALOR_FIJO_MENSUAL' ||
      unidadPrincipalCanon === UNIDADES_CANON.VALOR_FIJO_MENSUAL ||
      lineas.some(l => normalizarUnidadCanon(l?.unidad_cobro || l?.unidad || l?.unidad_mostrar, l) === UNIDADES_CANON.VALOR_FIJO_MENSUAL);
    if (tieneDiario) etiquetaModalidad = 'VALOR FIJO DIARIO';
    else if (tieneMensual) etiquetaModalidad = 'VALOR FIJO MENSUAL';
    else etiquetaModalidad = 'VALOR FIJO / SUMA ALZADA';
  } else {
    const tieneBolsaMes = modUpper === 'HRS_MES' ||
      modUpper === 'BOLSA_MENSUAL' ||
      unidadPrincipalCanon === UNIDADES_CANON.HRS_MES_MIN ||
      lineasHorarias.some(l => normalizarUnidadCanon(l?.unidad_cobro || l?.unidad || l?.unidad_mostrar, l) === UNIDADES_CANON.HRS_MES_MIN);
    const esHoraEfectiva = modUpper === 'HORA_EFECTIVA' ||
      unidadPrincipalCanon === UNIDADES_CANON.HORA_EFECTIVA ||
      (modUpper !== 'POR_HORA' &&
        unidadPrincipalCanon !== UNIDADES_CANON.HRS_DIA_MIN &&
        lineasHorarias.length > 0 &&
        lineasHorarias.every(l =>
          normalizarUnidadCanon(l?.unidad_cobro || l?.unidad || l?.unidad_mostrar, l) === UNIDADES_CANON.HORA_EFECTIVA &&
          !(parseNumStrict(l?.pisoMinimo ?? l?.piso_minimo ?? l?.horas_minimas) > 0) &&
          !(parseNumStrict(regla?.pisoHorasDia) > 0)
        ));
    if (tieneBolsaMes) etiquetaModalidad = 'BOLSA MENSUAL';
    else if (esHoraEfectiva) etiquetaModalidad = 'HORA EFECTIVA';
    else etiquetaModalidad = 'TARIFA HORARIA';
  }

  let horasTotalesCobradas = 0;
  let horasStCobradas = 0;
  let horasBaseCobradas = 0;

  if (modoKpi === 'HORARIO') {
    const hrsFactOvr = parseNumStrict(edp?.horas_facturables_override);
    const hrsStOvr = parseNumStrict(edp?.horas_sobretiempo_override);
    const esEdManual = Boolean(edp?.edicion_manual_lineas === true);

    if (hrsFactOvr !== null) {
      horasTotalesCobradas = Math.max(0, Number(hrsFactOvr.toFixed(2)));
    } else if (lineasHorarias.length > 0) {
      const sumaHrsLineas = lineasHorarias.reduce((acc, it) => acc + Math.max(0, extraerCantidadLineaDetalle(it)), 0);
      horasTotalesCobradas = Math.max(0, Number(sumaHrsLineas.toFixed(2)));
    } else {
      const hEdp = parseNumStrict(edp?.horas_facturables_totales);
      if (hEdp !== null) {
        horasTotalesCobradas = Math.max(0, Number(hEdp.toFixed(2)));
      } else {
        const sumReps = reportsValidos.reduce((acc, r) => {
          const codR = normalizarUnidadCanon(r.unidad_cobro || '');
          if (UNIDADES_NO_HORARIAS_CANON.includes(codR)) return acc;
          const hf = parseNumStrict(r.horas_facturables);
          return acc + Math.max(0, hf ?? 0);
        }, 0);
        horasTotalesCobradas = Math.max(0, Number(sumReps.toFixed(2)));
      }
    }

    if (hrsStOvr !== null) {
      horasStCobradas = Math.max(0, Number(hrsStOvr.toFixed(2)));
    } else if (hrsFactOvr !== null || esEdManual) {
      horasStCobradas = 0;
    } else if (etiquetaModalidad === 'BOLSA MENSUAL') {
      const bolsaMes = Math.max(0, parseNumStrict(proyecto?.horas_mes_minimas ?? regla?.horasMesMinimas ?? edp?.horas_mes_minimas) ?? 0);
      horasStCobradas = (bolsaMes > 0 && horasTotalesCobradas > bolsaMes)
        ? Number((horasTotalesCobradas - bolsaMes).toFixed(2))
        : 0;
    } else if (etiquetaModalidad === 'HORA EFECTIVA') {
      horasStCobradas = 0;
    } else {
      const sumStReps = reportsValidos.reduce((acc, r) => {
        const codR = normalizarUnidadCanon(r.unidad_cobro || '');
        if (UNIDADES_NO_HORARIAS_CANON.includes(codR)) return acc;
        return acc + Math.max(0, parseNumStrict(r.horas_sobretiempo) ?? 0);
      }, 0);
      horasStCobradas = Math.min(horasTotalesCobradas, Number(sumStReps.toFixed(2)));
    }

    horasBaseCobradas = Math.max(0, Number((horasTotalesCobradas - horasStCobradas).toFixed(2)));
  }

  return {
    modo_kpi: modoKpi,
    etiqueta_modalidad: etiquetaModalidad,
    es_mixto_con_horas: esMixtoConHoras,
    horas_operadas_terreno: horasOperadasTerreno,
    horas_base_cobradas: horasBaseCobradas,
    horas_st_cobradas: horasStCobradas,
    horas_totales_cobradas: horasTotalesCobradas
  };
}

exports.normalizarUnidadCobroDb20 = normalizarUnidadCobroDb20;
exports.esLineaDetalleHorariaEdp = esLineaDetalleHorariaEdp;
exports.extraerCantidadLineaDetalle = extraerCantidadLineaDetalle;
exports.construirResumenOperativoEdp = construirResumenOperativoEdp;

/**
 * Detecta si las filas persistidas en tedp_estado_pago_detalle corresponden a una glosa sintética genérica 1.00 GL
 * heredada que no debe pisar el desglose horario/comercial real (SPEC-038 INV-EDP-14).
 */
function esDetallePlaceholderGenerico(rows = [], montoNetoEdp = null, tieneEdicionManual = false) {
  if (!Array.isArray(rows) || rows.length === 0) return false;
  return rows.some(r => {
    const concepto = String(r?.concepto || '').trim();
    const conceptoLow = concepto.toLowerCase();
    const esGlosaSintetica =
      conceptoLow.includes('servicio operacional y arriendo de grúa según liquidación aprobada') ||
      conceptoLow.includes('servicio operacional y arriendo de grua segun liquidacion aprobada');
    if (esGlosaSintetica) return true;

    if (!tieneEdicionManual && rows.length === 1) {
      const unidad = String(r?.unidad_cobro || r?.unidad || '').trim().toUpperCase();
      const cant = Number(parseFloat(String(r?.cantidad ?? 0).replace(',', '.')) || 0);
      const precio = Math.round(Number(r?.precio_unitario || 0));
      const sub = Math.round(Number(r?.monto_subtotal || 0));
      const netoRef = montoNetoEdp !== null && montoNetoEdp !== undefined ? Math.round(Number(montoNetoEdp)) : sub;
      if (unidad === 'GL' && Math.abs(cant - 1) < 0.01 && precio > 0 && (precio === sub || (netoRef > 0 && precio === netoRef))) {
        return true;
      }
    }
    return false;
  });
}

async function validarPermisoEdicionEdp(req, idUserParam = null) {
  let idUser = idUserParam ? Number(idUserParam) : (req.user?.id_user ? Number(req.user.id_user) : null);
  if (!idUser) {
    const sol = await resolverUsuarioSolicitantePdf(req, db);
    if (sol?.id_user) idUser = Number(sol.id_user);
  }
  if (!idUser) {
    return { status: 400, message: 'id_user es requerido' };
  }

  const uRes = await db.query(`
    SELECT u.id_user, u.name_frst, u.apellido_pat, u.email, ur.id_rol, r.name_rol
    FROM tsec_users u
    LEFT JOIN tsec_user_roles ur ON u.id_user = ur.id_user
    LEFT JOIN tsec_roles r ON ur.id_rol = r.id_rol
    WHERE u.id_user = $1;
  `, [idUser]);

  if (uRes.rows.length === 0) {
    return { status: 404, message: 'Usuario no encontrado' };
  }

  const usuario = uRes.rows[0];
  const nombreCompleto = `${usuario.name_frst || ''} ${usuario.apellido_pat || ''}`.toLowerCase();
  const email = (usuario.email || '').toLowerCase();

  const tieneRolAdmin = uRes.rows.some(r => Number(r.id_rol) === 1 || (r.name_rol || '').toUpperCase().includes('ADMIN'));
  const tieneRolConta = uRes.rows.some(r => Number(r.id_rol) === 33 || (r.name_rol || '').toUpperCase().includes('CONTA') || (r.name_rol || '').toUpperCase().includes('TESOR'));
  const tieneRolPmoOpe = uRes.rows.some(r => [6, 31, 32, 35].includes(Number(r.id_rol)) || (r.name_rol || '').toUpperCase().includes('PMO') || (r.name_rol || '').toUpperCase().includes('GESTION') || (r.name_rol || '').toUpperCase().includes('OPERAC'));
  const esEmailAdmin = email.includes('sgajardo') || email.includes('admin');
  const esPamela = nombreCompleto.includes('pamela') || email.includes('pamela');
  const esYiaraOJorge = email.includes('controlflota') || email.includes('jponce') || Number(usuario.id_user) === 65;

  const esHabilitado = tieneRolAdmin || tieneRolConta || tieneRolPmoOpe || esEmailAdmin || esPamela || esYiaraOJorge;
  if (!esHabilitado) {
    return {
      status: 403,
      message: 'Acceso Denegado: Solo Pamela (Gerente de Tesorería), Yiara Mendoza (Control de Gestión), Jorge Ponce, Operaciones o Administradores pueden modificar el EDP.'
    };
  }

  return {
    ok: true,
    usuario,
    tieneRolAdmin,
    esEmailAdmin
  };
}

const APROBADORES_CONTA_IDS = new Set([1, 2, 3, 4, 55, 61]);
const APROBADORES_CONTA_EMAILS = new Set([
  'mseguel@arriendosanpablo.cl',
  'psandoval@arriendosanpablo.cl',
  'sgajardoc@gmail.com',
  'omar.ghiselini@arriendosanpablo.cl',
  'jponce@arriendosanpablo.cl',
  'lguser@arriendosanpablo.cl'
]);

/**
 * Segregación de Funciones (SoD) para Aprobación Formal FES y Devolución de Contabilidad (INV-EDP-20).
 * Deniega explícitamente perfiles operativos de facturación (ej. crain@arriendosanpablo.cl, bmartinez@arriendosanpablo.cl).
 */
function esUsuarioAprobadorContabilidad(userCtx) {
  if (!userCtx) return false;
  const idUser = Number(userCtx.id_user || 0);
  const email = String(userCtx.email || '').trim().toLowerCase();
  const rolesIds = Array.isArray(userCtx.rolesIds)
    ? userCtx.rolesIds.map(r => Number(r)).filter(Boolean)
    : [];

  if (rolesIds.includes(1)) return true;
  if (idUser && APROBADORES_CONTA_IDS.has(idUser)) return true;
  if (email && APROBADORES_CONTA_EMAILS.has(email)) return true;
  return false;
}

/**
 * Calcula `aprobado_contabilidad` y `subestado_contabilidad` ortogonal según SPEC-038 §10.2 (INV-EDP-20),
 * preservando compatibilidad de solo lectura para EDPs históricos migrados sin firmas FES previas.
 */
function calcularSubestadoContabilidadEdp(edpRow, sumaNetoDte = null, cntDte = null) {
  if (!edpRow) {
    return {
      aprobado_contabilidad: false,
      subestado_contabilidad: 'PENDIENTE_REVISION_Y_FACTURA'
    };
  }

  const estadoEdp = String(edpRow.estado_edp || edpRow.estado || '').toUpperCase();
  const tieneFirma2 = Boolean(edpRow.id_user_firma_2 || edpRow.firma_2_contabilidad);
  const esHistoricoMigradoConforme = Boolean(
    !edpRow.id_user_firma_1 &&
    !edpRow.id_user_firma_2 &&
    !edpRow.firma_2_contabilidad &&
    estadoEdp === 'FACTURADO_CONFORME'
  );
  const aprobadoContabilidad = tieneFirma2 || esHistoricoMigradoConforme;

  if (esHistoricoMigradoConforme || (aprobadoContabilidad && estadoEdp === 'FACTURADO_CONFORME')) {
    return {
      aprobado_contabilidad: true,
      subestado_contabilidad: 'FACTURADO_Y_APROBADO_CONFORME'
    };
  }

  const sumaNeto = sumaNetoDte !== null && sumaNetoDte !== undefined
    ? Math.round(Number(sumaNetoDte || 0))
    : Math.round(Number(edpRow.monto_facturado_edp ?? 0));

  const cantidadDte = cntDte !== null && cntDte !== undefined
    ? Number(cntDte || 0)
    : Number(
        edpRow.facturas_count ??
        edpRow.cnt_dte ??
        (Array.isArray(edpRow.facturas_dte) ? edpRow.facturas_dte.length : (sumaNeto > 0 ? 1 : 0))
      );

  const montoNetoEdp = Math.round(Number(edpRow.monto_neto ?? edpRow.monto_edp_neto ?? 0));
  const cubreMonto = cantidadDte > 0 && (
    (montoNetoEdp > 0 && sumaNeto >= montoNetoEdp) ||
    (montoNetoEdp === 0 && sumaNeto > 0)
  );

  if (estadoEdp === 'FACTURACION_PARCIAL' || (cantidadDte > 0 && !cubreMonto && estadoEdp !== 'FACTURADO_CONFORME')) {
    return {
      aprobado_contabilidad: aprobadoContabilidad,
      subestado_contabilidad: aprobadoContabilidad
        ? 'FACTURACION_PARCIAL_APROBADA'
        : 'FACTURACION_PARCIAL_SIN_APROBAR'
    };
  }

  if (cantidadDte > 0 && cubreMonto) {
    return {
      aprobado_contabilidad: aprobadoContabilidad,
      subestado_contabilidad: aprobadoContabilidad
        ? 'FACTURADO_Y_APROBADO_CONFORME'
        : 'FACTURA_CARGADA_PENDIENTE_APROBACION'
    };
  }

  if (aprobadoContabilidad) {
    return {
      aprobado_contabilidad: true,
      subestado_contabilidad: 'APROBADO_CONTA_PENDIENTE_FACTURA'
    };
  }

  return {
    aprobado_contabilidad: false,
    subestado_contabilidad: 'PENDIENTE_REVISION_Y_FACTURA'
  };
}

exports.esUsuarioAprobadorContabilidad = esUsuarioAprobadorContabilidad;
exports.calcularSubestadoContabilidadEdp = calcularSubestadoContabilidadEdp;

function reconstruirFlujoEdpRelacional(edpRow, { requiereOc = false, tieneOc = false, foliosOverride = null, sumaNetoDte = null, cntDte = null } = {}) {
  if (!edpRow) return null;

  const folios = foliosOverride !== null && foliosOverride !== undefined
    ? foliosOverride
    : (edpRow.folio_factura_erp || null);

  let firma1Rel = null;
  if (edpRow.id_user_firma_1) {
    const nomF1 = `${edpRow.u1_name || ''} ${edpRow.u1_apellido || ''}`.trim() || edpRow.u1_email || `Usuario #${edpRow.id_user_firma_1}`;
    firma1Rel = {
      paso: 1,
      id_user: Number(edpRow.id_user_firma_1),
      nombre_firmante: nomF1,
      rut_firmante: edpRow.u1_rut || '',
      email_firmante: edpRow.u1_email || '',
      cargo: 'Control de Gestión / Analista Operativo',
      codigo_fes: edpRow.codigo_fes_1 || null,
      fecha_firma: edpRow.fecha_firma_1 || edpRow.fecha_emision || null,
      observaciones: edpRow.obs_firma_1 || null
    };
  } else if (edpRow.firma_1_analista && edpRow.estado_edp !== 'OBSERVADO_CONTABILIDAD') {
    firma1Rel = typeof edpRow.firma_1_analista === 'string'
      ? (() => { try { return JSON.parse(edpRow.firma_1_analista); } catch (_) { return null; } })()
      : edpRow.firma_1_analista;
  }

  let firma2Rel = null;
  if (edpRow.id_user_firma_2) {
    const nomF2 = `${edpRow.u2_name || ''} ${edpRow.u2_apellido || ''}`.trim() || edpRow.u2_email || `Usuario #${edpRow.id_user_firma_2}`;
    firma2Rel = {
      paso: 2,
      id_user: Number(edpRow.id_user_firma_2),
      nombre_firmante: nomF2,
      rut_firmante: edpRow.u2_rut || '',
      email_firmante: edpRow.u2_email || '',
      cargo: 'Contabilidad y Facturación',
      codigo_fes: edpRow.codigo_fes_2 || null,
      fecha_firma: edpRow.fecha_firma_2 || edpRow.fecha_facturacion_erp || null,
      observaciones: edpRow.obs_firma_2 || null,
      factura_numero: folios
    };
  } else if (edpRow.firma_2_contabilidad) {
    firma2Rel = typeof edpRow.firma_2_contabilidad === 'string'
      ? (() => { try { return JSON.parse(edpRow.firma_2_contabilidad); } catch (_) { return null; } })()
      : edpRow.firma_2_contabilidad;
  }

  let obsDevolucionRel = null;
  if (edpRow.estado_edp === 'OBSERVADO_CONTABILIDAD' || edpRow.motivo_devolucion) {
    const nomDev = `${edpRow.ud_name || ''} ${edpRow.ud_apellido || ''}`.trim() || edpRow.ud_email || 'Contabilidad';
    obsDevolucionRel = {
      id_user: edpRow.id_user_devolucion ? Number(edpRow.id_user_devolucion) : null,
      nombre_usuario: nomDev,
      email_usuario: edpRow.ud_email || '',
      fecha: edpRow.fecha_devolucion || null,
      motivo: edpRow.motivo_devolucion || ''
    };
  }

  const esInformativo = String(edpRow.naturaleza_edp || 'DE_COBRO').toUpperCase() === 'INFORMATIVO';
  const edpValidado = Boolean(firma2Rel || firma1Rel);
  const habFacturar = Boolean(!esInformativo && edpValidado && (!requiereOc || tieneOc));
  const { aprobado_contabilidad, subestado_contabilidad } = calcularSubestadoContabilidadEdp(edpRow, sumaNetoDte, cntDte);

  return {
    id_edp_activo: edpRow.id_edp,
    numero_edp: edpRow.numero_edp,
    correlativo_edp: edpRow.correlativo_edp,
    tipo_emision: edpRow.tipo_emision,
    naturaleza_edp: esInformativo ? 'INFORMATIVO' : 'DE_COBRO',
    estado: edpRow.estado_edp || 'BORRADOR',
    paso_actual: Number(edpRow.paso_actual || 1),
    monto_edp_neto: Number(edpRow.monto_neto || 0),
    requiere_oc: Boolean(requiereOc),
    tiene_oc: Boolean(tieneOc),
    habilitado_facturar: habFacturar,
    estado_facturacion_inmediata: esInformativo
      ? 'NO_FACTURABLE_INFORMATIVO'
      : (habFacturar ? 'HABILITADO_FACTURAR' : 'ESPERANDO_OC_CLIENTE'),
    aprobado_contabilidad,
    subestado_contabilidad,
    firma_1_analista: firma1Rel,
    firma_2_contabilidad: firma2Rel,
    firma_3_comercial: edpRow.firma_3_comercial || null,
    observacion_devolucion: obsDevolucionRel,
    copia_cliente: edpRow.copia_cliente_enviada
      ? {
          enviado: true,
          email: edpRow.email_cliente_copia || null,
          motivo: 'ENVIADO',
          fecha: edpRow.fecha_firma_1 || null
        }
      : null
  };
}

async function obtenerEdpConFirmantesPorId(dbConn, idEdp) {
  const res = await dbConn.query(`
    SELECT e.*,
           u1.name_frst AS u1_name, u1.apellido_pat AS u1_apellido, u1.email AS u1_email, u1.rut AS u1_rut,
           u2.name_frst AS u2_name, u2.apellido_pat AS u2_apellido, u2.email AS u2_email, u2.rut AS u2_rut,
           ud.name_frst AS ud_name, ud.apellido_pat AS ud_apellido, ud.email AS ud_email,
           COALESCE((SELECT SUM(d2.monto_neto) FROM tedp_factura_dte d2 WHERE d2.id_edp = e.id_edp), 0) AS monto_facturado_edp,
           COALESCE((SELECT COUNT(*) FROM tedp_factura_dte d3 WHERE d3.id_edp = e.id_edp), 0)::int AS facturas_count
    FROM tedp_estado_pago e
    LEFT JOIN tsec_users u1 ON e.id_user_firma_1 = u1.id_user
    LEFT JOIN tsec_users u2 ON e.id_user_firma_2 = u2.id_user
    LEFT JOIN tsec_users ud ON e.id_user_devolucion = ud.id_user
    WHERE e.id_edp = $1;
  `, [idEdp]);
  return res.rows[0] || null;
}

// Emisión de nuevo corte / estado de pago parcial, cierre o informativo 100% Relacional (SPEC-141)
exports.emitirCorteEdp = async (req, res) => {
  let client = null;
  try {
    const {
      id_proyecto,
      tipo_emision = 'CIERRE_MENSUAL',
      naturaleza_edp = 'DE_COBRO',
      fecha_corte_inicio: fIniReq = null,
      fecha_corte_fin: fFinReq = null,
      reportes_ids = [],
      excepcion_piso_minimo = false,
      motivo_excepcion = null,
      observaciones = '',
      cerrar_ot_al_facturar,
      incluir_traslado = true,
      dias_arriendo_cobrados = null
    } = req.body;

    const incluirAnexosDossier = req.body.incluir_anexos_dossier !== undefined
      ? parseBoolStrict(req.body.incluir_anexos_dossier, true)
      : (req.body.excluir_anexos !== undefined ? !parseBoolStrict(req.body.excluir_anexos, false) : true);

    const idProy = Number(id_proyecto);
    if (!idProy) {
      return res.status(400).json({ success: false, message: 'id_proyecto es requerido y debe ser numérico' });
    }

    const esInformativo = String(naturaleza_edp || 'DE_COBRO').toUpperCase() === 'INFORMATIVO';
    const naturalezaCanon = esInformativo ? 'INFORMATIVO' : 'DE_COBRO';

    const fIniClean = normalizarFechaCorteIso(fIniReq);
    const fFinClean = normalizarFechaCorteIso(fFinReq);
    if (fIniReq && !fIniClean) {
      return res.status(400).json({ success: false, message: 'Formato inválido para fecha_corte_inicio (use YYYY-MM-DD).' });
    }
    if (fFinReq && !fFinClean) {
      return res.status(400).json({ success: false, message: 'Formato inválido para fecha_corte_fin (use YYYY-MM-DD).' });
    }
    if (fIniClean && fFinClean && fFinClean < fIniClean) {
      return res.status(400).json({
        success: false,
        message: 'La fecha de término del corte (fecha_corte_fin) no puede ser anterior a la fecha de inicio (fecha_corte_inicio).'
      });
    }

    const idsReportesNum = Array.isArray(reportes_ids)
      ? [...new Set(reportes_ids.map(Number).filter(n => !isNaN(n) && n > 0))]
      : [];

    let esProyRental = false;
    if (idsReportesNum.length === 0) {
      const prjRentalRes = await db.query(
        'SELECT id_proyecto, json_field FROM tpry_proyecto WHERE id_proyecto = $1',
        [idProy]
      );
      if (prjRentalRes.rows.length === 0) {
        return res.status(404).json({ success: false, message: `Proyecto #${idProy} no encontrado.` });
      }
      esProyRental = esProyectoRental(prjRentalRes.rows[0]);
      if (!esProyRental) {
        return res.status(400).json({ success: false, message: 'Debe seleccionar al menos un reporte diario para emitir el Estado de Pago.' });
      }
      if (!fIniClean || !fFinClean) {
        return res.status(400).json({
          success: false,
          message: 'Para emitir un Estado de Pago en modalidad RENTAL sin reports debe indicar fecha_corte_inicio y fecha_corte_fin válidos (YYYY-MM-DD).'
        });
      }
    }

    const diasArriendoNum = (dias_arriendo_cobrados !== null && dias_arriendo_cobrados !== undefined && dias_arriendo_cobrados !== '')
      ? Number(dias_arriendo_cobrados)
      : null;
    if (diasArriendoNum !== null && (isNaN(diasArriendoNum) || diasArriendoNum <= 0)) {
      return res.status(400).json({ success: false, message: 'dias_arriendo_cobrados debe ser un número mayor a 0.' });
    }

    if (!esInformativo && tipo_emision === 'TERMINO_ANTICIPADO' && (!motivo_excepcion || String(motivo_excepcion).trim().length < 10)) {
      return res.status(400).json({
        success: false,
        message: 'Para emisión por Término Anticipado debe ingresar una justificación comercial de al menos 10 caracteres.'
      });
    }

    client = await db.connect();
    await client.query('BEGIN');

    // 1. Validar que los reportes pertenezcan al proyecto y no estén en JORNADA_EN_CURSO sin término
    //    El bloqueo 409 CONFLICTO_EDP aplica ÚNICAMENTE cuando !esInformativo (SPEC-141 INV-EDP-2)
    let repCheck = { rows: [] };
    if (idsReportesNum.length > 0) {
      repCheck = await client.query(`
        SELECT 
          r.id_reporte_avance, r.id_proyecto, r.id_edp, r.estado_reporte, r.estado_jornada, r.fecha_termino_servicio,
          r.horas_operadas, r.horas_facturables, r.horas_sobretiempo,
          edp.numero_edp, edp.estado_edp
        FROM tedp_reporte_avance r
        LEFT JOIN tedp_estado_pago edp ON r.id_edp = edp.id_edp
        WHERE r.id_reporte_avance = ANY($1::bigint[])
        FOR UPDATE OF r;
      `, [idsReportesNum]);

      if (repCheck.rows.length !== idsReportesNum.length) {
        await client.query('ROLLBACK');
        return res.status(400).json({ success: false, message: 'Uno o más reportes seleccionados no existen en el sistema.' });
      }

      for (const r of repCheck.rows) {
        if (Number(r.id_proyecto) !== idProy) {
          await client.query('ROLLBACK');
          return res.status(400).json({ success: false, message: `El reporte #${r.id_reporte_avance} pertenece a otro proyecto.` });
        }
        if (r.estado_reporte === 'ANULADO') {
          await client.query('ROLLBACK');
          return res.status(400).json({ success: false, message: `El reporte #${r.id_reporte_avance} se encuentra anulado.` });
        }
        if (r.estado_jornada === 'JORNADA_EN_CURSO' && !r.fecha_termino_servicio) {
          await client.query('ROLLBACK');
          return res.status(400).json({
            success: false,
            message: `El reporte #${r.id_reporte_avance} se encuentra con jornada en curso sin término registrado.`
          });
        }
        if (!esInformativo && r.id_edp && r.estado_edp && r.estado_edp !== 'ANULADO') {
          await client.query('ROLLBACK');
          return res.status(409).json({
            success: false,
            message: `CONFLICTO_EDP: El reporte #${r.id_reporte_avance} ya está asignado al Estado de Pago ${r.numero_edp} (Estado: ${r.estado_edp}).`
          });
        }
      }
    }

    // 2. Numeración diferenciada por naturaleza (SPEC-141)
    let nextCorr = 1;
    let numeroEdp = '';
    if (esInformativo) {
      const corrRes = await client.query(`
        SELECT COALESCE(MAX(correlativo_edp), 0) + 1 AS next_corr
        FROM tedp_estado_pago
        WHERE id_proyecto = $1
          AND naturaleza_edp = 'INFORMATIVO'
          AND COALESCE(estado_edp, '') != 'ANULADO';
      `, [idProy]);
      nextCorr = Number(corrRes.rows[0]?.next_corr || 1);
      numeroEdp = `EDP-INFO-${String(idProy).padStart(3, '0')}-${String(nextCorr).padStart(2, '0')}`;
    } else {
      const corrRes = await client.query(`
        SELECT COALESCE(MAX(correlativo_edp), 0) + 1 AS next_corr
        FROM tedp_estado_pago
        WHERE id_proyecto = $1
          AND COALESCE(naturaleza_edp, 'DE_COBRO') = 'DE_COBRO'
          AND COALESCE(estado_edp, '') != 'ANULADO';
      `, [idProy]);
      nextCorr = Number(corrRes.rows[0]?.next_corr || 1);
      numeroEdp = `EDP-${String(idProy).padStart(3, '0')}-${String(nextCorr).padStart(2, '0')}`;
    }

    // 3. Determinar regla cerrar_ot_al_facturar (REQ-1206: desacoplado por defecto; solo true si es TERMINO_ANTICIPADO o explícito)
    const autoCerrarOt = esInformativo
      ? false
      : (cerrar_ot_al_facturar !== undefined && cerrar_ot_al_facturar !== null
          ? parseBoolStrict(cerrar_ot_al_facturar, false)
          : (tipo_emision === 'TERMINO_ANTICIPADO'));

    // 4. Obtener EDPs de cobro anteriores para calcular saldos acumulados (solo aplica a CIERRE_MENSUAL)
    let edpsAnteriores = [];
    const esCierreMensual = !esInformativo && String(tipo_emision || '').toUpperCase() === 'CIERRE_MENSUAL';
    if (esCierreMensual) {
      const edpsPrevRes = await client.query(`
        SELECT id_edp, numero_edp, correlativo_edp, tipo_emision, monto_neto, fecha_corte_inicio, fecha_corte_fin, folio_factura_erp, estado_edp
        FROM tedp_estado_pago
        WHERE id_proyecto = $1
          AND COALESCE(naturaleza_edp, 'DE_COBRO') = 'DE_COBRO'
          AND estado_edp IN ('FACTURADO_CONFORME', 'FACTURACION_PARCIAL', 'EN_CONTABILIDAD')
        ORDER BY correlativo_edp ASC;
      `, [idProy]);
      edpsAnteriores = edpsPrevRes.rows || [];
    }
    const montoDescuentoEdpAnteriores = esCierreMensual
      ? edpsAnteriores.reduce((acc, e) => acc + Number(e.monto_neto || 0), 0)
      : 0;

    // 5. Calcular liquidación canónica para este corte (usa pool db fuera de la transacción de escritura para que try/catch internos no aborten BEGIN...COMMIT)
    const liquidacion = await calcularLiquidacionProyecto(idProy, db, {
      reportesIdsSeleccionados: idsReportesNum,
      modoEdp: esInformativo ? (tipo_emision || 'PARCIAL_AVANCE') : tipo_emision,
      naturalezaEdp: naturalezaCanon,
      excepcionPisoMinimo: tipo_emision === 'TERMINO_ANTICIPADO' || Boolean(excepcion_piso_minimo),
      motivoExcepcion: motivo_excepcion || '',
      incluirTraslado: incluir_traslado !== undefined ? Boolean(incluir_traslado) : true,
      fechaCorteInicio: fIniClean,
      fechaCorteFin: fFinClean,
      diasArriendoCobrados: diasArriendoNum
    });

    const resFin = liquidacion.resumen_financiero || {};
    const subtotalBase = Number(resFin.subtotal_base || liquidacion.subtotal_base || 0);
    const montoNeto = Number(resFin.monto_neto ?? liquidacion.monto_neto ?? 0);
    const montoIva = Number(resFin.monto_iva ?? liquidacion.monto_iva ?? Math.round(montoNeto * 0.19));
    const montoTotal = Number(resFin.monto_total ?? liquidacion.monto_total ?? (montoNeto + montoIva));
    const montoAcumuladoObra = esCierreMensual
      ? Number(resFin.monto_acumulado_obra_neto || (montoNeto + montoDescuentoEdpAnteriores))
      : montoNeto;
    const horasPeriodo = Number(resFin.total_horas_facturables || 0);

    // Rango de fechas del corte (INV-EDP-1: fecha_corte_fin >= fecha_corte_inicio)
    let fechaIniRep = null;
    let fechaFinRep = null;
    if (idsReportesNum.length > 0) {
      const fRes = await client.query(`
        SELECT TO_CHAR(MIN(fecha_reporte), 'YYYY-MM-DD') AS f_ini,
               TO_CHAR(MAX(fecha_reporte), 'YYYY-MM-DD') AS f_fin
        FROM tedp_reporte_avance
        WHERE id_reporte_avance = ANY($1::bigint[]);
      `, [idsReportesNum]);
      fechaIniRep = fRes.rows[0]?.f_ini || null;
      fechaFinRep = fRes.rows[0]?.f_fin || null;
    }
    const hoyIso = new Date().toISOString().slice(0, 10);
    const fechaCorteInicio = fIniClean || fechaIniRep || hoyIso;
    const fechaCorteFin = fFinClean || fechaFinRep || fechaCorteInicio;
    if (fechaCorteFin < fechaCorteInicio) {
      await client.query('ROLLBACK');
      return res.status(400).json({
        success: false,
        message: 'La fecha de término del corte no puede ser anterior a la fecha de inicio.'
      });
    }

    const diasCalendarioCorte = calcularDiasCalendarioUtc(fechaCorteInicio, fechaCorteFin);
    const diasLiquidados = idsReportesNum.length > 0
      ? idsReportesNum.length
      : (diasArriendoNum !== null ? diasArriendoNum : diasCalendarioCorte);
    const diasArriendoCobradosPersist = idsReportesNum.length === 0 ? diasLiquidados : null;

    const estadoEdpInicial = esInformativo ? 'EMITIDO_INFORMATIVO' : 'BORRADOR';

    // 6. Insertar en tedp_estado_pago (100% Relacional: NULL en columnas JSON legacy)
    const insertEdpSql = `
      INSERT INTO tedp_estado_pago (
        id_proyecto, numero_edp, correlativo_edp, tipo_emision, naturaleza_edp, cerrar_ot_al_facturar,
        excepcion_piso_minimo, motivo_excepcion, fecha_emision, fecha_corte_inicio, fecha_corte_fin,
        monto_subtotal_base, monto_neto, monto_iva, monto_total,
        horas_periodo, horas_acumuladas_fecha, monto_acumulado_obra_neto, monto_descuento_edp_anteriores,
        edps_anteriores_json, dias_liquidados, dias_arriendo_cobrados, estado_edp, paso_actual,
        snapshot_conciliacion_json, flujo_fes_json, observaciones, incluir_traslado, incluir_anexos_dossier
      ) VALUES (
        $1, $2, $3, $4, $5, $6,
        $7, $8, CURRENT_DATE, $9, $10,
        $11, $12, $13, $14,
        $15, $15, $16, $17,
        NULL, $18, $19, $20, 1,
        NULL, NULL, $21, $22, $23
      ) RETURNING *;
    `;
    let edpInsertRes;
    await client.query('SAVEPOINT sp_edp_anex');
    try {
      edpInsertRes = await client.query(insertEdpSql, [
        idProy, numeroEdp, nextCorr, tipo_emision, naturalezaCanon, autoCerrarOt,
        Boolean(excepcion_piso_minimo), motivo_excepcion || null, fechaCorteInicio, fechaCorteFin,
        subtotalBase, montoNeto, montoIva, montoTotal,
        horasPeriodo, montoAcumuladoObra, montoDescuentoEdpAnteriores,
        Math.round(diasLiquidados), diasArriendoCobradosPersist, estadoEdpInicial,
        observaciones ? String(observaciones).trim() : null,
        incluir_traslado !== undefined ? Boolean(incluir_traslado) : true,
        incluirAnexosDossier
      ]);
      await client.query('RELEASE SAVEPOINT sp_edp_anex');
    } catch (errIns) {
      await client.query('ROLLBACK TO SAVEPOINT sp_edp_anex');
      if (String(errIns.message || '').includes('incluir_anexos_dossier')) {
        edpInsertRes = await client.query(`
          INSERT INTO tedp_estado_pago (
            id_proyecto, numero_edp, correlativo_edp, tipo_emision, naturaleza_edp, cerrar_ot_al_facturar,
            excepcion_piso_minimo, motivo_excepcion, fecha_emision, fecha_corte_inicio, fecha_corte_fin,
            monto_subtotal_base, monto_neto, monto_iva, monto_total,
            horas_periodo, horas_acumuladas_fecha, monto_acumulado_obra_neto, monto_descuento_edp_anteriores,
            edps_anteriores_json, dias_liquidados, dias_arriendo_cobrados, estado_edp, paso_actual,
            snapshot_conciliacion_json, flujo_fes_json, observaciones, incluir_traslado
          ) VALUES (
            $1, $2, $3, $4, $5, $6,
            $7, $8, CURRENT_DATE, $9, $10,
            $11, $12, $13, $14,
            $15, $15, $16, $17,
            NULL, $18, $19, $20, 1,
            NULL, NULL, $21, $22
          ) RETURNING *;
        `, [
          idProy, numeroEdp, nextCorr, tipo_emision, naturalezaCanon, autoCerrarOt,
          Boolean(excepcion_piso_minimo), motivo_excepcion || null, fechaCorteInicio, fechaCorteFin,
          subtotalBase, montoNeto, montoIva, montoTotal,
          horasPeriodo, montoAcumuladoObra, montoDescuentoEdpAnteriores,
          Math.round(diasLiquidados), diasArriendoCobradosPersist, estadoEdpInicial,
          observaciones ? String(observaciones).trim() : null,
          incluir_traslado !== undefined ? Boolean(incluir_traslado) : true
        ]);
      } else {
        throw errIns;
      }
    }
    const nuevoEdp = edpInsertRes.rows[0];

    // 7. Insertar detalle de ítems en tedp_estado_pago_detalle
    const lineasDetalle = Array.isArray(liquidacion.detalles_pdf) && liquidacion.detalles_pdf.length > 0
      ? liquidacion.detalles_pdf
      : liquidacion.lineas_conciliadas || [];
    let ordenIdx = 1;
    for (const it of lineasDetalle) {
      const cantNum = extraerCantidadLineaDetalle(it);

      const precioUnit = parseNumStrict(it.precio_unitario ?? it.tarifa_unitaria) ?? 0;
      const montoSub = (it.monto_subtotal !== undefined && it.monto_subtotal !== null && !isNaN(Number(it.monto_subtotal)))
        ? Math.round(Number(it.monto_subtotal))
        : ((it.subtotal !== undefined && it.subtotal !== null && !isNaN(Number(it.subtotal)))
            ? Math.round(Number(it.subtotal))
            : Math.round(cantNum * precioUnit));

      await client.query(`
        INSERT INTO tedp_estado_pago_detalle (
          id_edp, orden_linea, concepto, subtitulo, unidad_cobro, cantidad, precio_unitario, monto_subtotal
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8);
      `, [
        nuevoEdp.id_edp,
        ordenIdx++,
        String(it.concepto || it.descripcion || 'Servicio Operativo').slice(0, 255),
        it.subtitulo ? String(it.subtitulo) : null,
        normalizarUnidadCobroDb20(it.unidad_cobro || it.unidad || 'Horas'),
        cantNum,
        precioUnit,
        montoSub
      ]);
    }

    // 8. INV-EDP-2: Registrar trazabilidad N:M completa en tedp_estado_pago_reporte
    const jornadasMap = new Map(
      (Array.isArray(liquidacion.detalle_jornadas) ? liquidacion.detalle_jornadas : [])
        .map(j => [Number(j.id_reporte_avance), j])
    );
    for (const r of repCheck.rows) {
      const jSnap = jornadasMap.get(Number(r.id_reporte_avance)) || null;
      await client.query(`
        INSERT INTO tedp_estado_pago_reporte (
          id_edp, id_reporte_avance, horas_operadas_snap, horas_facturables_snap, horas_sobretiempo_snap,
          tarifa_hora_aplicada, subtotal_jornada_neto
        ) VALUES ($1, $2, $3, $4, $5, $6, $7)
        ON CONFLICT (id_edp, id_reporte_avance) DO NOTHING;
      `, [
        nuevoEdp.id_edp,
        r.id_reporte_avance,
        Number(r.horas_operadas || 0),
        Number(r.horas_facturables || 0),
        Number(r.horas_sobretiempo || 0),
        Math.round(Number(jSnap?.tarifa_hora || 0)),
        Math.round(Number(jSnap?.subtotal_neto || 0))
      ]);
    }

    // 9. Vincular id_edp en tedp_reporte_avance SOLO SI ES DE COBRO (INV-EDP-2)
    if (!esInformativo) {
      await client.query(`
        UPDATE tedp_reporte_avance
        SET id_edp = $1
        WHERE id_reporte_avance = ANY($2::bigint[]);
      `, [nuevoEdp.id_edp, idsReportesNum]);

      // Limpiar borrador pre-emisión edp_ajustes_v1 si existiera de versiones previas
      await client.query(`
        UPDATE tpry_proyecto
        SET json_field = COALESCE(json_field, '{}'::jsonb) - 'edp_ajustes_v1'
        WHERE id_proyecto = $1;
      `, [idProy]);
    }

    await client.query('COMMIT');
    return res.status(201).json({
      success: true,
      message: esInformativo
        ? `Corte informativo ${nuevoEdp.numero_edp} emitido exitosamente (jornadas permanecen libres para cobro).`
        : `Corte ${nuevoEdp.numero_edp} emitido exitosamente en BORRADOR.`,
      data: nuevoEdp,
      resumen: liquidacion
    });
  } catch (error) {
    if (client) {
      try { await client.query('ROLLBACK'); } catch (_) {}
    }
    console.error('[EDP_EMITIR_CORTE] Error:', error);
    return res.status(500).json({ success: false, message: 'Error al emitir corte de Estado de Pago', error: error.message });
  } finally {
    if (client) client.release();
  }
};

// Anular Estado de Pago (Borrador, Observado o Informativo sin DTEs activos) y liberar reportes diarios (SPEC-141)
exports.anularBorradorEdp = async (req, res) => {
  let client = null;
  try {
    const idEdp = Number(req.params.id_edp);
    const { motivo_anulacion = 'Anulación solicitada desde Control de Gestión', id_user = null } = req.body || {};
    if (!idEdp) {
      return res.status(400).json({ success: false, message: 'id_edp es requerido y debe ser numérico' });
    }

    client = await db.connect();
    await client.query('BEGIN');

    const edpRes = await client.query(`
      SELECT * FROM tedp_estado_pago
      WHERE id_edp = $1
      FOR UPDATE;
    `, [idEdp]);

    if (edpRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ success: false, message: 'Estado de Pago no encontrado' });
    }

    const edp = edpRes.rows[0];
    if (edp.estado_edp === 'ANULADO') {
      await client.query('ROLLBACK');
      return res.status(400).json({ success: false, message: 'El Estado de Pago ya se encuentra anulado.' });
    }

    // Verificar en tedp_factura_dte que no existan facturas activas asociadas a este id_edp
    const dteCountRes = await client.query(
      'SELECT COUNT(*)::int AS total_dtes FROM tedp_factura_dte WHERE id_edp = $1',
      [idEdp]
    );
    const totalDtesActivas = Number(dteCountRes.rows[0]?.total_dtes || 0);

    if (totalDtesActivas > 0 || edp.estado_edp === 'FACTURADO_CONFORME') {
      await client.query('ROLLBACK');
      return res.status(403).json({
        success: false,
        message: 'No se puede anular un Estado de Pago que posee Facturas DTE registradas o ya ha sido facturado conforme.'
      });
    }

    // 1. Liberar los reportes vinculados (si era DE_COBRO)
    const repLibRes = await client.query(`
      UPDATE tedp_reporte_avance
      SET id_edp = NULL
      WHERE id_edp = $1
      RETURNING id_reporte_avance;
    `, [idEdp]);
    const reportesLiberados = repLibRes.rows.map(r => r.id_reporte_avance);

    // 2. Marcar EDP como ANULADO (100% Relacional: cero escritura en tpry_proyecto.json_field)
    await client.query(`
      UPDATE tedp_estado_pago
      SET estado_edp = 'ANULADO',
          anulado_por = $2,
          fecha_anulacion = NOW(),
          motivo_anulacion = $3
      WHERE id_edp = $1;
    `, [idEdp, id_user, motivo_anulacion]);

    await client.query('COMMIT');
    return res.status(200).json({
      success: true,
      message: edp.naturaleza_edp === 'INFORMATIVO'
        ? `Estado de Pago Informativo ${edp.numero_edp} anulado con éxito.`
        : `Estado de Pago ${edp.numero_edp} anulado con éxito. Se liberaron ${reportesLiberados.length} días para nuevos cortes.`,
      reportes_liberados: reportesLiberados
    });
  } catch (error) {
    if (client) {
      try { await client.query('ROLLBACK'); } catch (_) {}
    }
    console.error('[EDP_ANULAR_BORRADOR] Error:', error);
    return res.status(500).json({ success: false, message: 'Error al anular Estado de Pago', error: error.message });
  } finally {
    if (client) client.release();
  }
};

exports.crearEstadoPago = async (req, res) => {
  try {
    const data = await estadoPagoModel.crearEstadoPago(req.body);
    res.status(201).json({ success: true, message: "Estado de Pago generado exitosamente", data });
  } catch (error) {
    console.error("[EDP] Error al crear estado de pago:", error);
    res.status(500).json({ success: false, message: "Error al generar estado de pago", error: error.message });
  }
};

exports.getEstadosPagoPorProyecto = async (req, res) => {
  try {
    const { id_proyecto } = req.params;
    const idProy = id_proyecto || req.params.id;

    // 1. Obtener EDPs ya emitidos (asegurando incluir_anexos_dossier)
    let edps = await estadoPagoModel.getEstadosPagoPorProyecto(idProy);
    try {
      const anexRes = await db.query(
        `SELECT id_edp, COALESCE(incluir_anexos_dossier, true) AS incluir_anexos_dossier
         FROM tedp_estado_pago
         WHERE id_proyecto = $1 AND COALESCE(estado_edp, '') != 'ANULADO'`,
        [idProy]
      );
      const anexMap = new Map((anexRes.rows || []).map(r => [Number(r.id_edp), r.incluir_anexos_dossier !== false]));
      const dtesProjRes = await db.query(
        `SELECT id_factura_dte, id_edp, folio_dte, fecha_emision, monto_neto, monto_iva, monto_total, archivo_url
         FROM tedp_factura_dte
         WHERE id_proyecto = $1
         ORDER BY id_factura_dte ASC`,
        [idProy]
      ).catch(() => ({ rows: [] }));
      const dtesPorEdpMap = new Map();
      for (const d of (dtesProjRes.rows || [])) {
        const eid = Number(d.id_edp || 0);
        if (!dtesPorEdpMap.has(eid)) dtesPorEdpMap.set(eid, []);
        dtesPorEdpMap.get(eid).push(d);
      }
      edps = (edps || []).map(e => ({
        ...e,
        incluir_anexos_dossier: anexMap.has(Number(e.id_edp)) ? anexMap.get(Number(e.id_edp)) : (e.incluir_anexos_dossier !== false),
        facturas_dte: dtesPorEdpMap.get(Number(e.id_edp)) || []
      }));
    } catch (_) {
      edps = (edps || []).map(e => ({ ...e, incluir_anexos_dossier: e.incluir_anexos_dossier !== false }));
    }

    // 2. Obtener reportes validados no asociados a ningún EDP aún (disponibles para liquidar)
    const repSql = `
      SELECT r.*, 
             to_char(r.fecha_inicio_servicio AT TIME ZONE 'America/Santiago', 'HH24:MI') AS hora_inicio,
             to_char(r.fecha_termino_servicio AT TIME ZONE 'America/Santiago', 'HH24:MI') AS hora_termino,
             e.patente, e.modelo, e.marca,
             COALESCE(u_op.name_frst || ' ' || u_op.apellido_pat, 'Operador') AS operador_nombre,
             COALESCE(u_rig.name_frst || ' ' || u_rig.apellido_pat, 'Rigger') AS rigger_nombre
      FROM tedp_reporte_avance r
      LEFT JOIN tequ_equipo e ON r.id_equipo = e.id_equipo
      LEFT JOIN tsec_users u_op ON r.id_user_operador = u_op.id_user
      LEFT JOIN tsec_users u_rig ON r.id_user_rigger = u_rig.id_user
      WHERE r.id_proyecto = $1
      ORDER BY r.fecha_reporte ASC, r.dia_correlativo ASC;
    `;
    const repRes = await db.query(repSql, [idProy]);
    const todosReportes = repRes.rows;

    const reportesDisponibles = todosReportes.filter(r => !r.id_edp);
    const reportesLiquidados = todosReportes.filter(r => !!r.id_edp);

    res.status(200).json({
      success: true,
      data: {
        estados_pago: edps,
        reportes_disponibles: reportesDisponibles,
        reportes_liquidados: reportesLiquidados,
        total_reportes: todosReportes.length
      }
    });
  } catch (error) {
    console.error("[EDP] Error obteniendo estados de pago:", error);
    res.status(500).json({ success: false, message: "Error al obtener estados de pago", error: error.message });
  }
};

// Generación y descarga del PDF Oficial del EDP (Soporta ID de EDP o ID de Proyecto) — Motor wkhtmltopdf (SPEC-141 100% Relacional)
exports.generarPdfEdp = async (req, res) => {
  try {
    const queryIdEdp = req.query?.id_edp ? Number(req.query.id_edp) : null;
    const isByProyecto = Boolean(req.params.id_proyecto) && !queryIdEdp;
    const paramId = queryIdEdp || req.params.id_proyecto || req.params.id_edp || req.params.id;

    let edp = null;
    let idProyecto = null;
    let reports = [];
    let detalles_adicionales = [];
    let detallesPersistidos = [];
    let facturasEdpRel = [];
    let repsPuenteIds = new Set();

    // 1. Buscar en tedp_estado_pago con JOIN a tsec_users para reconstrucción relacional de firmas 1 y 2
    try {
      const edpRes = await db.query(
        isByProyecto
          ? `SELECT e.*, p.codi_proyecto, p.json_field AS proy_json,
                    TO_CHAR(e.fecha_emision, 'YYYY-MM-DD') AS fecha_emision_iso,
                    TO_CHAR(e.fecha_corte_inicio, 'YYYY-MM-DD') AS fecha_corte_inicio_iso,
                    TO_CHAR(e.fecha_corte_fin, 'YYYY-MM-DD') AS fecha_corte_fin_iso,
                    u1.name_frst AS u1_name, u1.apellido_pat AS u1_apellido, u1.email AS u1_email, u1.rut AS u1_rut,
                    u2.name_frst AS u2_name, u2.apellido_pat AS u2_apellido, u2.email AS u2_email, u2.rut AS u2_rut,
                    ud.name_frst AS ud_name, ud.apellido_pat AS ud_apellido, ud.email AS ud_email
             FROM tedp_estado_pago e
             JOIN tpry_proyecto p ON e.id_proyecto = p.id_proyecto
             LEFT JOIN tsec_users u1 ON e.id_user_firma_1 = u1.id_user
             LEFT JOIN tsec_users u2 ON e.id_user_firma_2 = u2.id_user
             LEFT JOIN tsec_users ud ON e.id_user_devolucion = ud.id_user
             WHERE e.id_proyecto = $1 AND COALESCE(e.estado_edp, '') != 'ANULADO'
             ORDER BY
               CASE WHEN COALESCE(e.naturaleza_edp, 'DE_COBRO') = 'DE_COBRO' THEN 0 ELSE 1 END ASC,
               e.id_edp DESC
             LIMIT 1;`
          : `SELECT e.*, p.codi_proyecto, p.json_field AS proy_json,
                    TO_CHAR(e.fecha_emision, 'YYYY-MM-DD') AS fecha_emision_iso,
                    TO_CHAR(e.fecha_corte_inicio, 'YYYY-MM-DD') AS fecha_corte_inicio_iso,
                    TO_CHAR(e.fecha_corte_fin, 'YYYY-MM-DD') AS fecha_corte_fin_iso,
                    u1.name_frst AS u1_name, u1.apellido_pat AS u1_apellido, u1.email AS u1_email, u1.rut AS u1_rut,
                    u2.name_frst AS u2_name, u2.apellido_pat AS u2_apellido, u2.email AS u2_email, u2.rut AS u2_rut,
                    ud.name_frst AS ud_name, ud.apellido_pat AS ud_apellido, ud.email AS ud_email
             FROM tedp_estado_pago e
             JOIN tpry_proyecto p ON e.id_proyecto = p.id_proyecto
             LEFT JOIN tsec_users u1 ON e.id_user_firma_1 = u1.id_user
             LEFT JOIN tsec_users u2 ON e.id_user_firma_2 = u2.id_user
             LEFT JOIN tsec_users ud ON e.id_user_devolucion = ud.id_user
             WHERE e.id_edp = $1;`,
        [paramId]
      );

      if (edpRes.rows.length > 0) {
        edp = edpRes.rows[0];
        idProyecto = edp.id_proyecto;

        const [detRes, dteRes, puenteRes] = await Promise.all([
          db.query(
            `SELECT * FROM tedp_estado_pago_detalle WHERE id_edp = $1 ORDER BY orden_linea ASC, id_edp_detalle ASC;`,
            [edp.id_edp]
          ),
          db.query(
            `SELECT * FROM tedp_factura_dte WHERE id_edp = $1 ORDER BY id_factura_dte ASC;`,
            [edp.id_edp]
          ),
          db.query(
            `SELECT id_reporte_avance FROM tedp_estado_pago_reporte WHERE id_edp = $1;`,
            [edp.id_edp]
          )
        ]);
        detallesPersistidos = detRes.rows || [];
        detalles_adicionales = detRes.rows || [];
        facturasEdpRel = dteRes.rows || [];
        repsPuenteIds = new Set((puenteRes.rows || []).map(x => Number(x.id_reporte_avance)));
      } else {
        idProyecto = paramId;
      }
    } catch (eEdpTable) {
      idProyecto = paramId;
    }

    // REQ-1200 / INV-EDP-12 Opción B: Candado Estricto Pre-Hito 1 FES (Fail-Closed para todos, incluido ADMIN y COMERCIAL)
    const tieneVisacionHito1 = Boolean(
      edp &&
      edp.id_user_firma_1 &&
      String(edp.estado_edp || 'BORRADOR').toUpperCase() !== 'BORRADOR'
    );
    if (!tieneVisacionHito1) {
      const esPreviewBorrador =
        String(req.query?.preview_borrador || '').trim() === '1' ||
        String(req.query?.preview_borrador || '').trim().toLowerCase() === 'true';
      const solicitante = await resolverUsuarioSolicitantePdf(req, db);
      if (esPreviewBorrador && !solicitante && req._jwtAuthError) {
        return res.status(401).json({
          success: false,
          code: req._jwtAuthError,
          error: 'Tu sesión ha expirado. Inicia sesión nuevamente para continuar.',
          message: 'Tu sesión ha expirado. Inicia sesión nuevamente para continuar.'
        });
      }
      const rolesIds = solicitante?.rolesIds || [];
      const rolesNames = solicitante?.rolesNames || [];
      const emailSol = solicitante?.email || '';
      const uidSol = Number(solicitante?.id_user || 0);

      const esControlGestion = Boolean(
        solicitante && (
          uidSol === 65 ||
          rolesIds.some(rid => [31, 32, 35].includes(rid)) ||
          rolesNames.some(rn => ['GSP_PROG', 'PMO', 'CONTROL', 'GESTION'].some(k => rn.includes(k))) ||
          emailSol.includes('controlflota@')
        )
      );
      const esContabilidadTesoreria = Boolean(
        solicitante && (
          rolesIds.some(rid => [6, 33].includes(rid)) ||
          rolesNames.some(rn => ['GSP_CONTA', 'CONTA', 'TESOR'].some(k => rn.includes(k))) ||
          ['mseguel@', 'pamela', 'crain@', 'bmartinez@'].some(em => emailSol.includes(em))
        )
      );

      if (!esPreviewBorrador || !(esControlGestion || esContabilidadTesoreria)) {
        return res.status(403).json({
          success: false,
          code: 'EDP_NO_VISADO',
          error: 'EDP pendiente de Firma FES por Control de Gestión',
          message: 'EDP pendiente de Firma FES por Control de Gestión'
        });
      }
    }

    // SPEC-038 INV-EDP-28: Lectura estrictamente inmutable para todo EDP firmado con Hito 1 FES
    if (esEdpSelladoFes(edp)) {
      const filenameSellado = `EDP_${edp.numero_edp}_${edp.codi_proyecto || 'GSP'}.pdf`;
      if (edp.id_doc_pdf_edp) {
        const servido = await servirPdfInmutableDesdeStorage(res, db, edp.id_doc_pdf_edp, filenameSellado);
        if (servido) return;
      }
      try {
        const { pdfBuffer } = await regenerarPdfSelladoDesdeCongelado(edp.id_edp, 1, db);
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `inline; filename="${filenameSellado}"`);
        res.setHeader('Content-Length', pdfBuffer.length);
        return res.end(pdfBuffer);
      } catch (errFrozen) {
        const status = errFrozen.statusCode || 500;
        return res.status(status).json({
          success: false,
          code: errFrozen.code || 'EDP_PDF_CONGELADO_ERROR',
          message: errFrozen.message || 'No se pudo reconstruir el PDF inmutable del EDP firmado.'
        });
      }
    }

    const dinRes = await construirEdpDataDinamicoParaBorrador({
      edp,
      idProyecto,
      detallesPersistidos,
      facturasEdpRel,
      repsPuenteIds,
      excluirAnexosQuery: req.query.excluir_anexos,
      dbConn: db
    });
    if (dinRes.notFound) {
      return res.status(404).json({ success: false, message: 'Proyecto no encontrado para generar EDP' });
    }

    // 7. Generar buffer PDF con wkhtmltopdf (0% Puppeteer)
    const pdfBuffer = await edpPdfService.generarPdfEdpBuffer(dinRes.edpData);

    // 8. Transmitir archivo PDF
    const filename = `EDP_${dinRes.edpData.edp.numero_edp}_${dinRes.proyecto.codi_proyecto || 'GSP'}.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
    res.setHeader('Content-Length', pdfBuffer.length);
    return res.end(pdfBuffer);

  } catch (error) {
    console.error("[EDP_PDF] Error generando PDF de estado de pago:", error);
    res.status(500).json({ success: false, message: "Error al generar PDF del Estado de Pago", error: error.message });
  }
};

async function construirEdpDataDinamicoParaBorrador({
  edp,
  idProyecto,
  detallesPersistidos = [],
  facturasEdpRel = [],
  repsPuenteIds = new Set(),
  excluirAnexosQuery = undefined,
  dbConn = db
}) {
    let reports = [];
    let detalles_adicionales = [...detallesPersistidos];

    // 2. Obtener datos completos del Proyecto, Cliente Mandante y Empresa Emisora
    const proyRes = await dbConn.query(`
      SELECT p.*, 
             COALESCE(c.razon_social, c.name_empresa, p.json_field->'crm_v1'->>'cliente_nombre', p.json_field->'datos_generales'->>'cliente_nombre') AS cliente_nombre,
             COALESCE(c.rut_empresa, p.json_field->'crm_v1'->>'cliente_rut', p.json_field->'datos_generales'->>'cliente_rut') AS cliente_rut,
             COALESCE(em.razon_social, em.name_empresa, 'ARRIENDO DE GRÚAS SAN PABLO SPA') AS empresa_razon_social,
             COALESCE(em.rut_empresa, '76.849.230-1') AS empresa_rut,
             COALESCE(em.giro, 'Arriendo de Maquinarias y Grúas') AS empresa_giro,
             COALESCE(em.direccion, em.direccion_facturacion, 'Panamericana Norte #1020') AS empresa_direccion,
             COALESCE(em.logo_empresa, 'logo-sanpablo.png') AS empresa_logo
      FROM tpry_proyecto p
      LEFT JOIN tpar_empresas c ON p.id_empresa_cliente = c.id_empresa
      LEFT JOIN tpar_empresas em ON p.id_empresa = em.id_empresa
      WHERE p.id_proyecto = $1;
    `, [idProyecto]);

    if (proyRes.rows.length === 0) {
      return { notFound: true };
    }
    const proyecto = proyRes.rows[0];
    const jf = typeof proyecto.json_field === 'string' ? JSON.parse(proyecto.json_field || '{}') : (proyecto.json_field || {});
    const crmV1 = jf.crm_v1 || {};

    // 3. Obtener ITS oficial del proyecto si existe (fuente conciliada de ingresos y horas)
    let itsRow = null;
    let itsJornadas = [];
    try {
      const itsRes = await db.query(`
        SELECT * FROM tits_informe_termino
        WHERE id_proyecto = $1
        ORDER BY version DESC, id_its DESC LIMIT 1;
      `, [idProyecto]);
      if (itsRes.rows.length > 0) {
        itsRow = itsRes.rows[0];
        const jRes = await db.query(`
          SELECT j.*,
                 COALESCE(eq.tipo_equipo, '') AS tipo_equipo,
                 COALESCE(eq.modelo, j.tipo_servicio, '') AS equipo_modelo
          FROM tits_jornada_detalle j
          LEFT JOIN tequ_equipo eq ON (j.id_equipo IS NOT NULL AND eq.id_equipo = j.id_equipo)
          WHERE j.id_its = $1 AND COALESCE(j.es_oculta, false) = false
          ORDER BY j.orden ASC, j.fecha ASC;
        `, [itsRow.id_its]);
        itsJornadas = jRes.rows;
      }
    } catch (_) {}

    // 4. Obtener Reports Diarios del proyecto (excluyendo ANULADO) y equipos relacionales
    try {
      const repRes = await db.query(`
        SELECT r.*,
               TO_CHAR(r.fecha_reporte, 'YYYY-MM-DD') AS fecha_reporte_iso,
               to_char(r.fecha_inicio_servicio AT TIME ZONE 'America/Santiago', 'HH24:MI') AS hora_inicio,
               to_char(r.fecha_termino_servicio AT TIME ZONE 'America/Santiago', 'HH24:MI') AS hora_termino,
               e.patente, e.modelo, e.marca, e.tipo_equipo,
               COALESCE(u_op.name_frst || ' ' || u_op.apellido_pat, 'Operador') AS operador_nombre,
               u_op.name_frst AS op_nombre,
               u_op.apellido_pat AS op_apellido,
               COALESCE(NULLIF(TRIM(COALESCE(u_rig.name_frst, '') || ' ' || COALESCE(u_rig.apellido_pat, '')), ''), '') AS rigger_nombre,
               u_rig.name_frst AS rig_nombre,
               u_rig.apellido_pat AS rig_apellido,
               COALESCE(NULLIF(TRIM(COALESCE(u_val.name_frst, '') || ' ' || COALESCE(u_val.apellido_pat, '')), ''), 'Yiara Mendoza — Control de Gestión') AS validador_nombre,
               u_val.rut AS validador_rut,
               u_val.email AS validador_email,
               u_val.name_frst AS val_nombre,
               u_val.apellido_pat AS val_apellido
        FROM tedp_reporte_avance r
        LEFT JOIN tequ_equipo e ON r.id_equipo = e.id_equipo
        LEFT JOIN tsec_users u_op ON r.id_user_operador = u_op.id_user
        LEFT JOIN tsec_users u_rig ON r.id_user_rigger = u_rig.id_user
        LEFT JOIN tsec_users u_val ON r.id_user_validador = u_val.id_user
        WHERE r.id_proyecto = $1
          AND COALESCE(r.estado_reporte, '') != 'ANULADO'
        ORDER BY r.fecha_reporte ASC, r.dia_correlativo ASC;
      `, [idProyecto]);
      reports = repRes.rows || [];
      const dlo = (jf && (jf.dias_laborales_override || (jf.ejecucion_v1 && jf.ejecucion_v1.dias_laborales_override))) || {};
      reports = reports.filter(function(r) {
        var fStr = r.fecha_reporte ? (typeof r.fecha_reporte === 'string' ? r.fecha_reporte.slice(0, 10) : new Date(r.fecha_reporte).toISOString().slice(0, 10)) : '';
        if (fStr && dlo[fStr] === false) {
          return false;
        }
        return true;
      });
    } catch (_) {
      reports = [];
    }

    let equiposRelacionales = [];
    try {
      const eqRelRes = await db.query(`
        SELECT re.*,
               to_char(re.fecha_plan_ini AT TIME ZONE 'America/Santiago', 'YYYY-MM-DD') AS fecha_ini_cl,
               to_char(re.fecha_plan_fin AT TIME ZONE 'America/Santiago', 'YYYY-MM-DD') AS fecha_fin_cl,
               e.patente, e.tipo_equipo, e.modelo
        FROM tpry_rel_equipo re
        LEFT JOIN tequ_equipo e ON re.id_equipo = e.id_equipo
        WHERE re.id_proyecto = $1
          AND COALESCE(re.activo, true) = true
        ORDER BY re.fecha_plan_ini ASC NULLS LAST, re.id_rel_equipo ASC;
      `, [idProyecto]);
      equiposRelacionales = eqRelRes.rows || [];
    } catch (_) {}

    // Si no hay reports en tedp_reporte_avance pero sí jornadas en ITS (y no es un EDP segmentado), usarlas como respaldo
    if (reports.length === 0 && itsJornadas.length > 0 && !edp?.id_edp) {
      const dloIts = (jf && (jf.dias_laborales_override || (jf.ejecucion_v1 && jf.ejecucion_v1.dias_laborales_override))) || {};
      const itsJornadasFiltradas = itsJornadas.filter(function(j) {
        var fStr = j.fecha ? (typeof j.fecha === 'string' ? j.fecha.slice(0, 10) : new Date(j.fecha).toISOString().slice(0, 10)) : '';
        if (fStr && dloIts[fStr] === false) return false;
        return true;
      });
      reports = itsJornadasFiltradas.map((j, idx) => ({
        id_equipo: j.id_equipo || null,
        dia_correlativo: j.orden || (idx + 1),
        fecha_reporte: j.fecha,
        patente: j.patente || 'GRÚA',
        modelo: j.equipo_modelo || j.tipo_servicio || 'Servicio Izaje',
        tipo_equipo: j.tipo_equipo || '',
        operador_nombre: 'Operador Asignado',
        rigger_nombre: '',
        hora_inicio: j.hora_llegada || j.hora_salida || '08:00',
        hora_termino: j.hora_termino || '18:00',
        horas_operadas: Number(j.horas_report || 0),
        horas_facturables: Number(j.horas_report || 0),
        horas_sobretiempo: 0,
        horometro_inicio: j.horometro_inicio || '-',
        horometro_termino: j.horometro_termino || '-',
        cliente_nombre: j.cliente_nombre || 'Recepción en Faena',
        cliente_cargo: j.cliente_cargo || 'Mandante'
      }));
    }

    // 5. Motor Único Canónico (Visor Web = Contabilidad = PDF al centavo)
    const snapLines = crmV1.lineas_operativas_vigentes || crmV1.lineas_servicio || jf.snapshot_comercial?.lines || jf.lines || [];
    const ajustesTesoreria = null;
    const descuentoMotivo = edp?.motivo_descuento || '';

    let viajes = [];
    try {
      const vjRes = await db.query(`
        SELECT 
          ld.id_log_desplazamiento, ld.id_proyecto, ld.id_equipo, ld.tipo_trayecto, ld.estado_trayecto,
          ld.fecha_salida_patio, ld.fecha_llegada_faena, ld.fecha_salida_faena, ld.fecha_llegada_patio
        FROM tequ_log_desplazamiento ld
        WHERE ld.id_proyecto = $1
        ORDER BY ld.id_log_desplazamiento ASC;
      `, [idProyecto]);
      viajes = vjRes.rows || [];
    } catch (_) {}

    // Parámetros acumulativos de corte 100% relacionales (SPEC-141)
    const naturalezaEdpPdf = String(edp?.naturaleza_edp || 'DE_COBRO').toUpperCase() === 'INFORMATIVO' ? 'INFORMATIVO' : 'DE_COBRO';
    const esInformativoPdf = naturalezaEdpPdf === 'INFORMATIVO';
    const modoEdp = edp?.tipo_emision || 'CIERRE_MENSUAL';
    const excepcionPisoMinimo = Boolean(edp?.excepcion_piso_minimo);
    const motivoExcepcion = edp?.motivo_excepcion || '';
    let edpsAnteriores = [];
    let fletesCobradosAnteriores = [];

    if (!esInformativoPdf && edp?.id_edp) {
      try {
        const prevRes = await db.query(`
          SELECT id_edp, numero_edp, correlativo_edp, tipo_emision, monto_neto, fecha_corte_inicio, fecha_corte_fin, folio_factura_erp, estado_edp
          FROM tedp_estado_pago
          WHERE id_proyecto = $1
            AND COALESCE(naturaleza_edp, 'DE_COBRO') = 'DE_COBRO'
            AND (correlativo_edp < $2 OR (correlativo_edp = $2 AND id_edp < $3))
            AND estado_edp IN ('FACTURADO_CONFORME', 'FACTURACION_PARCIAL', 'EN_CONTABILIDAD')
          ORDER BY correlativo_edp ASC, id_edp ASC;
        `, [idProyecto, Number(edp.correlativo_edp || 1), edp.id_edp]);
        edpsAnteriores = prevRes.rows || [];

        const prevEdpIds = edpsAnteriores.map(e => Number(e.id_edp)).filter(Boolean);
        if (prevEdpIds.length > 0) {
          const flRes = await db.query(`
            SELECT id_edp, concepto, monto_subtotal
            FROM tedp_estado_pago_detalle
            WHERE id_edp = ANY($1::bigint[])
              AND (concepto ILIKE '%flete%' OR concepto ILIKE '%traslado%');
          `, [prevEdpIds]);
          fletesCobradosAnteriores = flRes.rows || [];
        }
      } catch (_) {}
    }

    const montoDescuentoEdpAnteriores = esInformativoPdf
      ? 0
      : (Number(edp?.monto_descuento_edp_anteriores || 0) ||
          edpsAnteriores.reduce((acc, e) => acc + Number(e.monto_neto || 0), 0));

    // Filtrar reportes circunscritos estrictamente a este id_edp (incluyendo tabla puente N:M para INFORMATIVO)
    if (edp?.id_edp) {
      reports = reports.filter(r =>
        Number(r.id_edp) === Number(edp.id_edp) ||
        repsPuenteIds.has(Number(r.id_reporte_avance))
      );
    }

    const buscarHorasMinimasParaReporte = (r) => {
      const hm = parseNumStrict(r.horas_minimas);
      if (hm !== null && hm >= 0) {
        return hm;
      }
      const codRep = normalizarUnidadCanon(r.unidad_cobro || '');
      if (UNIDADES_NO_HORARIAS_CANON.includes(codRep) || codRep === UNIDADES_CANON.HORA_EFECTIVA || codRep === UNIDADES_CANON.HRS_MES_MIN) {
        return 0;
      }
      if (getModoClasificador() === 'ACTIVE') {
        return resolverPrincipalYModalidadOT(jf, r.id_equipo, equiposRelacionales).horasMinimas;
      }
      const reglaFallback = resolverReglaComercialProyecto(jf, r.id_equipo, equiposRelacionales);
      return reglaFallback.unidadCobro === UNIDADES_CANON.HRS_DIA_MIN ? reglaFallback.pisoHorasDia : 0;
    };

    reports = reports.map(r => {
      const hMinPactadas = buscarHorasMinimasParaReporte(r);
      return {
        ...r,
        codigo_validacion_fes: r.codigo_validacion_fes || null,
        fecha_validacion: r.fecha_validacion || r.fecha_firma_fes || null,
        validador_nombre: r.validador_nombre || 'Yiara Mendoza — Control de Gestión',
        validador_rut: r.validador_rut || '',
        validador_email: r.validador_email || '',
        val_nombre: r.val_nombre || null,
        val_apellido: r.val_apellido || '',
        equipo_patente: r.patente || r.equipo_patente || 'S/P',
        equipo_modelo: r.modelo || r.equipo_modelo || 'Grúa',
        equipo_marca: r.marca || '',
        equipo_tipo: r.tipo_equipo || '',
        horas_minimas_pactadas: hMinPactadas,
        horas_minimas: (r.horas_minimas !== undefined && r.horas_minimas !== null) ? r.horas_minimas : hMinPactadas
      };
    });

    const esRentalProyPdf = esProyectoRental(proyecto, snapLines);
    const fCorteIniPdf = edp?.fecha_corte_inicio_iso || normalizarFechaCorteIso(edp?.fecha_corte_inicio) || null;
    const fCorteFinPdf = edp?.fecha_corte_fin_iso || normalizarFechaCorteIso(edp?.fecha_corte_fin) || null;
    const diasOverridePdf = resolverDiasOverrideEdp(edp);
    const diasArriendoEdpPdf = diasOverridePdf !== null
      ? diasOverridePdf
      : ((edp?.dias_arriendo_cobrados !== undefined && edp?.dias_arriendo_cobrados !== null)
          ? Number(edp.dias_arriendo_cobrados)
          : null);

    const conciliacion = conciliarEdpProyectoCanonica({
      lineasRaw: snapLines,
      reports,
      itsRow,
      itsJornadas,
      equiposRelacionales,
      ajustesTesoreria,
      registrosViaje: viajes,
      modoEdp,
      excepcionPisoMinimo,
      motivoExcepcion,
      edpsAnteriores,
      montoDescuentoEdpAnteriores,
      esCorteSegmentado: Boolean(edp?.id_edp),
      naturalezaEdp: naturalezaEdpPdf,
      fletesCobradosAnteriores,
      incluirTraslado: edp?.incluir_traslado !== undefined ? Boolean(edp.incluir_traslado) : true,
      esProyectoRentalFlag: esRentalProyPdf,
      fechaCorteInicio: fCorteIniPdf,
      fechaCorteFin: fCorteFinPdf,
      diasArriendoCobrados: diasArriendoEdpPdf
    });

    const totalHorasFact = conciliacion.total_horas_facturables;
    const descuentoMonto = conciliacion.descuento_monto;
    let subtotalBase = conciliacion.subtotal_base;
    let totalNetoFinal = conciliacion.monto_neto;
    let totalIvaFinal = conciliacion.monto_iva;
    let totalBrutoFinal = conciliacion.monto_total;

    const foliosDteRel = facturasEdpRel.length > 0
      ? facturasEdpRel.map(f => f.folio_dte).filter(Boolean).join(', ')
      : (edp?.folio_factura_erp || null);

    const tieneFacturaDte = facturasEdpRel.length > 0 || Boolean(edp?.folio_factura_erp);
    const edpCerradoFacturado = Boolean(
      edp && (String(edp.estado_edp || '').toUpperCase() === 'FACTURADO_CONFORME' || tieneFacturaDte)
    );
    const sumaDetallesPers = detallesPersistidos.reduce((acc, d) => acc + Number(d.monto_subtotal || 0), 0);
    const tieneEdicionManual = Boolean(
      edp?.edicion_manual_lineas === true ||
      edp?.snapshot_conciliacion_json?.edicion_manual_lineas === true
    );
    const esPlaceholderPers = !tieneEdicionManual && esDetallePlaceholderGenerico(detallesPersistidos, edp?.monto_neto, tieneEdicionManual);
    const detallesPersCuadranConEdp = !esPlaceholderPers && (
      ((edpCerradoFacturado || tieneEdicionManual) && detallesPersistidos.length > 0 && Number(edp?.monto_neto) > 0) ||
      (detallesPersistidos.length > 0 && Number(edp?.monto_neto) > 0 &&
      Math.round(sumaDetallesPers - descuentoMonto) === Math.round(Number(edp.monto_neto)) &&
      (conciliacion.monto_neto === 0 || Math.round(Number(edp.monto_neto)) === conciliacion.monto_neto))
    );

    if (detallesPersCuadranConEdp) {
      detalles_adicionales = (esRentalProyPdf && !tieneEdicionManual && Array.isArray(conciliacion.detalles_pdf) && conciliacion.detalles_pdf.length === detallesPersistidos.length)
        ? detallesPersistidos.map((dp, i) => ({
            ...dp,
            cantidad: conciliacion.detalles_pdf[i]?.cantidad || dp.cantidad
          }))
        : detallesPersistidos;
      totalNetoFinal = Math.round(Number(edp.monto_neto));
      subtotalBase = Math.round(totalNetoFinal + descuentoMonto);
      totalIvaFinal = Math.round(totalNetoFinal * 0.19);
      totalBrutoFinal = totalNetoFinal + totalIvaFinal;
    } else if (esPlaceholderPers && Array.isArray(conciliacion.detalles_pdf) && conciliacion.detalles_pdf.length > 0) {
      let detallesReparados = conciliacion.detalles_pdf;
      const netoEdpObj = Number(edp?.monto_neto || 0);
      const netoConc = Number(conciliacion.monto_neto || 0);
      if (edpCerradoFacturado && netoEdpObj > 0 && netoConc > 0 && Math.round(netoConc) !== Math.round(netoEdpObj)) {
        const subObjetivo = Math.round(netoEdpObj + descuentoMonto);
        const sumConcBase = detallesReparados.reduce((acc, d) => acc + Number(d.monto_subtotal || 0), 0);
        if (sumConcBase > 0 && Math.round(sumConcBase) !== subObjetivo) {
          const factor = subObjetivo / sumConcBase;
          let acum = 0;
          detallesReparados = detallesReparados.map((d, idx) => {
            if (idx === detallesReparados.length - 1) {
              const subRest = Math.max(0, subObjetivo - acum);
              const cantN = Number(d.cantidad_numerica ?? parseFloat(String(d.cantidad ?? 1).replace(',', '.'))) || 1;
              return {
                ...d,
                monto_subtotal: subRest,
                precio_unitario: cantN > 0 ? Math.round(subRest / cantN) : subRest
              };
            }
            const subAj = Math.round(Number(d.monto_subtotal || 0) * factor);
            acum += subAj;
            const cantN = Number(d.cantidad_numerica ?? parseFloat(String(d.cantidad ?? 1).replace(',', '.'))) || 1;
            return {
              ...d,
              monto_subtotal: subAj,
              precio_unitario: cantN > 0 ? Math.round(subAj / cantN) : subAj
            };
          });
        }
      }
      detalles_adicionales = detallesReparados;
      if (edpCerradoFacturado && netoEdpObj > 0) {
        totalNetoFinal = Math.round(netoEdpObj);
        subtotalBase = Math.round(totalNetoFinal + descuentoMonto);
        totalIvaFinal = Math.round(totalNetoFinal * 0.19);
        totalBrutoFinal = totalNetoFinal + totalIvaFinal;
      }

      // Auto-reparar tedp_estado_pago_detalle reemplazando la fila sintética por las líneas reales
      if (edp?.id_edp) {
        try {
          await db.query(`DELETE FROM tedp_estado_pago_detalle WHERE id_edp = $1;`, [edp.id_edp]);
          let ordRep = 1;
          for (const it of detallesReparados) {
            const cantNum = extraerCantidadLineaDetalle(it);
            await db.query(`
              INSERT INTO tedp_estado_pago_detalle (
                id_edp, orden_linea, concepto, subtitulo, unidad_cobro, cantidad, precio_unitario, monto_subtotal
              ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8);
            `, [
              edp.id_edp,
              ordRep++,
              String(it.concepto || 'Servicio de Izaje').slice(0, 255),
              it.subtitulo ? String(it.subtitulo) : null,
              normalizarUnidadCobroDb20(it.unidad_cobro || it.unidad || 'Horas'),
              cantNum,
              parseNumStrict(it.precio_unitario) ?? 0,
              Math.round(Number(it.monto_subtotal || 0))
            ]);
          }
        } catch (errRep) {
          console.warn('[EDP_AUTO_REPARACION_DETALLE] Advertencia:', errRep.message);
        }
      }
    } else {
      detalles_adicionales = conciliacion.detalles_pdf;
    }

    if (subtotalBase === 0 && edp?.monto_neto) {
      subtotalBase = Number(edp.monto_neto);
      totalNetoFinal = Math.max(0, Math.round(subtotalBase - descuentoMonto));
      totalIvaFinal = Math.round(totalNetoFinal * 0.19);
      totalBrutoFinal = totalNetoFinal + totalIvaFinal;
    }

    const fInicio = reports[0]?.fecha_reporte || crmV1.fecha_inicio || jf.datos_generales?.fecha_inicio || proyecto.fecha_plan_ini || new Date().toLocaleDateString('en-CA', { timeZone: 'America/Santiago' });
    const fFin = reports[reports.length - 1]?.fecha_reporte || crmV1.fecha_termino || jf.datos_generales?.fecha_termino || proyecto.fecha_plan_fin || fInicio;
    const hoySantiagoIso = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Santiago' });

    const horasManualesPdf = tieneEdicionManual && Array.isArray(detalles_adicionales)
      ? Number(detalles_adicionales.reduce((acc, it) => {
          const u = String(it?.unidad_cobro || it?.unidad || '').toUpperCase();
          const esHr = (u.includes('HORA') || u.includes('HRS')) && !['TRASLADO', 'FLETE', 'FIJO', 'ALZADA'].some(k => u.includes(k));
          if (!esHr) return acc;
          const rawC = it?.cantidad_numerica !== undefined && it?.cantidad_numerica !== null
            ? Number(it.cantidad_numerica)
            : parseFloat(String(it?.cantidad ?? 0).replace(',', '.'));
          return acc + (Number.isNaN(rawC) ? 0 : rawC);
        }, 0).toFixed(2))
      : null;
    const tieneHorasOvrPdf = edp?.horas_facturables_override !== null &&
      edp?.horas_facturables_override !== undefined &&
      String(edp.horas_facturables_override).trim() !== '' &&
      !Number.isNaN(Number(edp.horas_facturables_override));

    const horasMesMinimasPdf = Number(
      parseNumStrict(crmV1.horas_mes_minimas) ??
      (Array.isArray(crmV1.lineas_servicio)
        ? (() => {
            const linMes = crmV1.lineas_servicio.find(l => normalizarUnidadCanon(l?.unidad || l?.unidad_cobro || l?.unidad_medida, l) === UNIDADES_CANON.HRS_MES_MIN);
            return linMes ? (parseNumStrict(linMes.pisoMinimo ?? linMes.piso_minimo ?? linMes.horas_minimas ?? linMes.cantidad_horas) ?? 0) : 0;
          })()
        : 0)
    );
    const reglaComercialPdf = resolverReglaComercialProyecto(jf, null, equiposRelacionales);
    const resumenOperativoEdp = construirResumenOperativoEdp({
      edp: {
        ...(edp || {}),
        tipo_emision: edp?.tipo_emision || modoEdp,
        edicion_manual_lineas: Boolean(tieneEdicionManual),
        horas_facturables_totales: totalHorasFact,
        horas_mes_minimas: horasMesMinimasPdf
      },
      esRental: Boolean(esRentalProyPdf),
      modalidad: conciliacion.modalidad,
      reglaComercial: reglaComercialPdf,
      detalles: detalles_adicionales,
      reports,
      proyecto: { json_field: jf, horas_mes_minimas: horasMesMinimasPdf }
    });

    const edpConsolidado = {
      id_edp: edp?.id_edp || 1,
      numero_edp: edp?.numero_edp || `EDP-${String(proyecto.id_proyecto).padStart(3, '0')}`,
      correlativo_edp: edp?.correlativo_edp || 1,
      naturaleza_edp: naturalezaEdpPdf,
      tipo_emision: edp?.tipo_emision || modoEdp,
      folio_its: itsRow?.folio_its || null,
      fecha_emision: edp?.fecha_emision_iso || normalizarFechaCorteIso(edp?.fecha_emision) || hoySantiagoIso,
      fecha_corte_inicio: edp?.fecha_corte_inicio_iso || normalizarFechaCorteIso(edp?.fecha_corte_inicio) || normalizarFechaCorteIso(fInicio) || fInicio,
      fecha_corte_fin: edp?.fecha_corte_fin_iso || normalizarFechaCorteIso(edp?.fecha_corte_fin) || normalizarFechaCorteIso(fFin) || fFin,
      dias_totales: diasOverridePdf !== null
        ? diasOverridePdf
        : (reports.length > 0 ? reports.length : Math.max(extraerEnteroDiasEdp(edp?.dias_arriendo_cobrados) ?? extraerEnteroDiasEdp(edp?.dias_liquidados) ?? 1, 1)),
      dias_respaldados_override: diasOverridePdf,
      edicion_manual_lineas: Boolean(tieneEdicionManual),
      horas_facturables_override: edp?.horas_facturables_override ?? null,
      horas_sobretiempo_override: edp?.horas_sobretiempo_override ?? null,
      monto_sobretiempo_override: edp?.monto_sobretiempo_override ?? null,
      dias_arriendo_cobrados: diasOverridePdf !== null ? diasOverridePdf : (edp?.dias_arriendo_cobrados ?? null),
      dias_liquidados: diasOverridePdf !== null ? diasOverridePdf : (extraerEnteroDiasEdp(edp?.dias_liquidados) ?? edp?.dias_liquidados ?? null),
      horas_facturables_totales: resumenOperativoEdp.horas_totales_cobradas,
      horas_sobretiempo_totales: resumenOperativoEdp.horas_st_cobradas,
      monto_subtotal_base: subtotalBase,
      monto_acumulado_obra_neto: conciliacion.monto_acumulado_obra_neto || subtotalBase,
      monto_descuento_edp_anteriores: montoDescuentoEdpAnteriores,
      edps_anteriores_json: edpsAnteriores,
      cuadro_acumulativo: conciliacion.cuadro_acumulativo,
      descuento_tesoreria: descuentoMonto,
      monto_neto: totalNetoFinal,
      monto_iva: totalIvaFinal,
      monto_total: totalBrutoFinal,
      folio_factura_erp: foliosDteRel || edp?.folio_factura_erp || null,
      estado_edp: edp?.estado_edp || (itsRow?.estado_its === 'CONCLUIDO' ? 'EMITIDO' : 'BORRADOR'),
      observaciones: edp?.observaciones || null,
      motivo_excepcion: edp?.motivo_excepcion || null,
      incluir_traslado: edp?.incluir_traslado !== undefined ? Boolean(edp.incluir_traslado) : true,
      incluir_anexos_dossier: edp?.incluir_anexos_dossier !== false
    };

    const requiereOcPdf = Boolean(crmV1.requiere_oc_hes ?? jf.datos_generales?.requiere_oc_hes ?? false);
    const ordenesCompra = crmV1.ordenes_compra || jf.ordenes_compra || [];
    const ocPrincipal = jf.oc_v1 || ordenesCompra[0] || null;
    const tieneOcPdf = Boolean(ocPrincipal?.numero_oc || ordenesCompra.length > 0);
    const sumaNetoDtePdf = facturasEdpRel.reduce((acc, f) => acc + Math.round(Number(f.monto_neto || 0)), 0);

    // Reconstruir firmas 1 y 2 y facturas 100% desde las tablas relacionales
    const edpFlujoPdf = edp
      ? reconstruirFlujoEdpRelacional(edp, {
          requiereOc: requiereOcPdf,
          tieneOc: tieneOcPdf,
          foliosOverride: foliosDteRel,
          sumaNetoDte: sumaNetoDtePdf,
          cntDte: facturasEdpRel.length
        })
      : null;

    const facturaDtePdf = (!esInformativoPdf && foliosDteRel)
      ? {
          factura_numero: foliosDteRel,
          fecha_facturacion: facturasEdpRel[facturasEdpRel.length - 1]?.fecha_emision || edp?.fecha_facturacion_erp || null,
          monto_facturado_neto: facturasEdpRel.reduce((acc, f) => acc + Math.round(Number(f.monto_neto || 0)), 0),
          cantidad_facturas: facturasEdpRel.length
        }
      : null;

    const excluirAnexos = excluirAnexosQuery !== undefined
      ? (String(excluirAnexosQuery).toLowerCase() !== 'false' && String(excluirAnexosQuery) !== '0')
      : (edp?.incluir_anexos_dossier === false);

    // 6. Compilar datos para el PDF con wkhtmltopdf
    const edpData = {
      edp: edpConsolidado,
      es_rental: Boolean(esRentalProyPdf),
      modalidad: conciliacion.modalidad,
      resumen_operativo_edp: resumenOperativoEdp,
      periodo_rental: conciliacion.periodo_rental || null,
      cuadro_acumulativo: conciliacion.cuadro_acumulativo,
      excluirAnexos,
      db: dbConn,
      proyecto: {
        id_proyecto: proyecto.id_proyecto,
        codi_proyecto: proyecto.codi_proyecto,
        folio_its: itsRow?.folio_its || null,
        cliente_nombre: proyecto.cliente_nombre || 'Cliente Mandante',
        cliente_rut: proyecto.cliente_rut || 'S/R',
        obra_nombre: crmV1.obra_nombre || jf.obra_nombre || proyecto.nombre_proyecto || 'Faena Principal',
        obra_direccion: crmV1.obra_direccion || jf.obra_direccion || crmV1.direccion_faena || 'En Faena',
        obra_comuna: crmV1.obra_comuna || '',
        contacto_nombre: crmV1.contacto_nombre || jf.datos_generales?.contacto_nombre || 'Administración de Obra',
        forma_pago: edpPdfService.formatearCondicionPagoCrm(crmV1, jf),
        vendedor_nombre: crmV1.vendedor_nombre || jf.vendedor_nombre || jf.cotizaciones_historicas?.[0]?.evento_envio?.usuario_envio || 'Ejecutivo Comercial',
        vendedor_email: crmV1.vendedor_email || '',
        empresa_razon_social: proyecto.empresa_razon_social,
        empresa_rut: proyecto.empresa_rut,
        empresa_giro: proyecto.empresa_giro,
        empresa_direccion: proyecto.empresa_direccion,
        empresa_logo: proyecto.empresa_logo,
        horas_mes_minimas: horasMesMinimasPdf
      },
      reports,
      detalles_adicionales,
      descuento_tesoreria: descuentoMonto > 0 ? { monto: descuentoMonto, motivo: descuentoMotivo } : null,
      firma_comercial: edp?.firma_3_comercial || jf.edp_firma_comercial || null,
      edp_flujo_v1: edpFlujoPdf,
      ordenes_compra: ordenesCompra,
      oc_mandante: ocPrincipal,
      factura_dte: facturaDtePdf
    };

    return {
      notFound: false,
      proyecto,
      edpData,
      totalNetoFinal,
      subtotalBase,
      totalIvaFinal,
      totalBrutoFinal
    };
}

// Actualizar estado del EDP (Aprobado HES, Facturado, etc.) — 100% Relacional sin mutar json_field
exports.actualizarEstadoEdp = async (req, res) => {
  try {
    const { id_edp } = req.params;
    const { estado_edp, hes_oc_numero, factura_numero, fecha_facturacion, observaciones } = req.body;

    const curEstRes = await db.query('SELECT id_edp, estado_edp, id_user_firma_1 FROM tedp_estado_pago WHERE id_edp = $1;', [id_edp]);
    if (curEstRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: "EDP no encontrado" });
    }
    if (esEdpSelladoFes(curEstRes.rows[0])) {
      return res.status(409).json({
        success: false,
        code: 'EDP_FIRMADO_INMUTABLE',
        message: 'No se puede editar manualmente un EDP firmado con FES Hito 1. Use el flujo de firma/devolución o reversa.'
      });
    }

    const sql = `
      UPDATE tedp_estado_pago
      SET estado_edp = COALESCE($1, estado_edp),
          hes_oc_numero = COALESCE($2, hes_oc_numero),
          factura_numero = COALESCE($3, factura_numero),
          fecha_facturacion = COALESCE($4, fecha_facturacion),
          observaciones = COALESCE($5, observaciones)
      WHERE id_edp = $6
      RETURNING *;
    `;
    const r = await db.query(sql, [estado_edp, hes_oc_numero, factura_numero, fecha_facturacion, observaciones, id_edp]);

    if (r.rows.length === 0) {
      return res.status(404).json({ success: false, message: "EDP no encontrado" });
    }

    const edpActualizado = r.rows[0];

    if (estado_edp === 'FACTURADO' && edpActualizado.cerrar_ot_al_facturar !== false) {
      const [pryChk, libRes] = await Promise.all([
        db.query(`SELECT id_proyecto_estado FROM tpry_proyecto WHERE id_proyecto = $1`, [edpActualizado.id_proyecto]),
        db.query(
          `SELECT COUNT(*)::int AS libres FROM tedp_reporte_avance WHERE id_proyecto = $1 AND id_edp IS NULL AND COALESCE(estado_reporte, '') != 'ANULADO' AND COALESCE(es_reporte_interno, false) = false`,
          [edpActualizado.id_proyecto]
        )
      ]);
      if (Number(pryChk.rows[0]?.id_proyecto_estado || 0) >= 6 && Number(libRes.rows[0]?.libres || 0) === 0) {
        await db.query(`UPDATE tpry_proyecto SET id_proyecto_estado = 7 WHERE id_proyecto = $1;`, [edpActualizado.id_proyecto]);
      }
    }

    res.status(200).json({
      success: true,
      message: "Estado de Pago actualizado exitosamente",
      data: edpActualizado
    });
  } catch (error) {
    console.error("[EDP] Error actualizando estado de EDP:", error);
    res.status(500).json({ success: false, message: "Error al actualizar estado de pago", error: error.message });
  }
};

exports.actualizarConfigDossierEdp = async (req, res) => {
  try {
    const idEdp = Number(req.params.id_edp);
    if (!idEdp) {
      return res.status(400).json({ success: false, message: 'id_edp es requerido y debe ser numérico.' });
    }
    const { incluir_anexos_dossier, excluir_anexos } = req.body || {};
    if (incluir_anexos_dossier === undefined && excluir_anexos === undefined) {
      return res.status(400).json({ success: false, message: 'Debe indicar incluir_anexos_dossier o excluir_anexos.' });
    }

    const incluirFinal = incluir_anexos_dossier !== undefined
      ? parseBoolStrict(incluir_anexos_dossier, false)
      : !parseBoolStrict(excluir_anexos, true);

    const checkRes = await db.query(
      'SELECT id_edp, estado_edp, id_user_firma_1, id_user_firma_2, codigo_fes_2 FROM tedp_estado_pago WHERE id_edp = $1;',
      [idEdp]
    );
    if (checkRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Estado de Pago no encontrado.' });
    }
    const edpRow = checkRes.rows[0];
    if (esEdpSelladoFes(edpRow)) {
      return res.status(409).json({
        success: false,
        code: 'EDP_FIRMADO_INMUTABLE',
        message: 'No se puede modificar la configuración del dossier: el EDP ya cuenta con Firma Hito 1 FES y es inmutable.'
      });
    }

    const updRes = await db.query(
      `UPDATE tedp_estado_pago
       SET incluir_anexos_dossier = $1,
           id_doc_pdf_edp = NULL
       WHERE id_edp = $2
       RETURNING id_edp, incluir_anexos_dossier;`,
      [incluirFinal, idEdp]
    );

    return res.status(200).json({
      success: true,
      message: incluirFinal
        ? 'Configuración de dossier actualizada: anexos habilitados en PDF.'
        : 'Configuración de dossier actualizada: PDF limpio (1 plana oficial por Report Diario).',
      data: updRes.rows[0]
    });
  } catch (error) {
    console.error('[EDP_CONFIG_DOSSIER] Error:', error);
    return res.status(500).json({ success: false, message: 'Error al actualizar configuración del dossier EDP', error: error.message });
  }
};

exports.actualizarObservacionesEdp = async (req, res) => {
  try {
    const { id_edp } = req.params;
    const { observaciones } = req.body;
    const curObsRes = await db.query('SELECT id_edp, estado_edp, id_user_firma_1 FROM tedp_estado_pago WHERE id_edp = $1;', [id_edp]);
    if (curObsRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'EDP no encontrado' });
    }
    if (esEdpSelladoFes(curObsRes.rows[0])) {
      return res.status(409).json({
        success: false,
        code: 'EDP_FIRMADO_INMUTABLE',
        message: 'No se pueden modificar observaciones de un EDP firmado con FES Hito 1.'
      });
    }
    const obsLimpia = (observaciones !== undefined && observaciones !== null) ? String(observaciones).trim() : null;
    const r = await db.query(`
      UPDATE tedp_estado_pago
      SET observaciones = $1,
          id_doc_pdf_edp = NULL
      WHERE id_edp = $2
      RETURNING id_edp, numero_edp, observaciones, estado_edp;
    `, [obsLimpia, id_edp]);

    if (r.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'EDP no encontrado o cerrado en Facturado Conforme' });
    }

    res.status(200).json({
      success: true,
      message: 'Observaciones del Estado de Pago actualizadas exitosamente',
      data: r.rows[0]
    });
  } catch (error) {
    console.error('[EDP] Error actualizando observaciones de EDP:', error);
    res.status(500).json({ success: false, message: 'Error al actualizar observaciones', error: error.message });
  }
};

exports.adjuntarFacturaErp = async (req, res) => {
  try {
    const { id } = req.params;
    const data = await estadoPagoModel.adjuntarFacturaErp(id, req.body);
    res.status(200).json({ message: "Factura ERP anexada exitosamente", data });
  } catch (error) {
    console.error("[EDP] Error anexando factura ERP:", error);
    res.status(500).json({ message: "Error al anexar factura ERP", error: error.message });
  }
};

exports.imputarCostoServicio = async (req, res) => {
  try {
    const data = await estadoPagoModel.imputarCostoServicio(req.body);
    res.status(201).json({ message: "Costo operacional registrado exitosamente", data });
  } catch (error) {
    console.error("[EDP] Error al imputar costo operacional:", error);
    res.status(500).json({ message: "Error al imputar costo operacional", error: error.message });
  }
};

exports.getVisor360Proyecto = async (req, res) => {
  try {
    const { id } = req.params;
    const data = await estadoPagoModel.getVisor360Proyecto(id);
    res.status(200).json(data);
  } catch (error) {
    console.error("[EDP] Error obteniendo Visor 360:", error);
    res.status(500).json({ message: "Error al obtener Visor 360 de proyecto", error: error.message });
  }
};

// 7.5 Edición Gobernada de Fechas en Carátula EDP (SPEC-038 INV-EDP-15)
exports.actualizarFechasEdp = async (req, res) => {
  try {
    const idEdp = Number(req.params.id_edp);
    if (!idEdp) {
      return res.status(400).json({ success: false, message: 'id_edp es requerido y debe ser numérico.' });
    }

    const perm = await validarPermisoEdicionEdp(req, req.body?.id_user);
    if (!perm.ok) {
      return res.status(perm.status).json({ success: false, message: perm.message });
    }

    const {
      fecha_emision, fecha_corte_inicio, fecha_corte_fin,
      dias_respaldados_override, horas_facturables_override, horas_sobretiempo_override
    } = req.body || {};
    const fEmiIso = fecha_emision ? normalizarFechaCorteIso(fecha_emision) : null;
    const fIniIso = fecha_corte_inicio ? normalizarFechaCorteIso(fecha_corte_inicio) : null;
    const fFinIso = fecha_corte_fin ? normalizarFechaCorteIso(fecha_corte_fin) : null;
    const hasDiasOverride = dias_respaldados_override !== undefined;
    const diasOverrideVal = (!hasDiasOverride || dias_respaldados_override === null || dias_respaldados_override === '')
      ? null
      : Math.max(0, Math.round(Number(dias_respaldados_override)));
    if (hasDiasOverride && diasOverrideVal !== null && Number.isNaN(diasOverrideVal)) {
      return res.status(400).json({ success: false, message: 'dias_respaldados_override debe ser un número entero válido o null.' });
    }
    const hasHorasFactOvr = horas_facturables_override !== undefined;
    const horasFactOvrVal = (!hasHorasFactOvr || horas_facturables_override === null || String(horas_facturables_override).trim() === '')
      ? null
      : Math.max(0, Number(Number(String(horas_facturables_override).replace(',', '.')).toFixed(2)));
    if (hasHorasFactOvr && horasFactOvrVal !== null && Number.isNaN(horasFactOvrVal)) {
      return res.status(400).json({ success: false, message: 'horas_facturables_override debe ser numérico válido o null.' });
    }
    const hasHorasStOvr = horas_sobretiempo_override !== undefined;
    const horasStOvrVal = (!hasHorasStOvr || horas_sobretiempo_override === null || String(horas_sobretiempo_override).trim() === '')
      ? null
      : Math.max(0, Number(Number(String(horas_sobretiempo_override).replace(',', '.')).toFixed(2)));
    if (hasHorasStOvr && horasStOvrVal !== null && Number.isNaN(horasStOvrVal)) {
      return res.status(400).json({ success: false, message: 'horas_sobretiempo_override debe ser numérico válido o null.' });
    }

    if (fecha_emision && !fEmiIso) {
      return res.status(400).json({ success: false, message: 'Formato inválido para fecha_emision (use YYYY-MM-DD).' });
    }
    if (fecha_corte_inicio && !fIniIso) {
      return res.status(400).json({ success: false, message: 'Formato inválido para fecha_corte_inicio (use YYYY-MM-DD).' });
    }
    if (fecha_corte_fin && !fFinIso) {
      return res.status(400).json({ success: false, message: 'Formato inválido para fecha_corte_fin (use YYYY-MM-DD).' });
    }

    const curRes = await db.query(
      `SELECT id_edp, estado_edp, id_user_firma_1,
              TO_CHAR(fecha_emision, 'YYYY-MM-DD') AS fecha_emision_iso,
              TO_CHAR(fecha_corte_inicio, 'YYYY-MM-DD') AS fecha_corte_inicio_iso,
              TO_CHAR(fecha_corte_fin, 'YYYY-MM-DD') AS fecha_corte_fin_iso
       FROM tedp_estado_pago
       WHERE id_edp = $1;`,
      [idEdp]
    );
    if (curRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Estado de Pago no encontrado.' });
    }
    const edpCur = curRes.rows[0];
    if (esEdpSelladoFes(edpCur)) {
      return res.status(409).json({
        success: false,
        code: 'EDP_FIRMADO_INMUTABLE',
        message: 'No se pueden modificar fechas ni overrides de un Estado de Pago firmado con FES Hito 1.'
      });
    }

    const finalIni = fIniIso || edpCur.fecha_corte_inicio_iso;
    const finalFin = fFinIso || edpCur.fecha_corte_fin_iso;
    if (finalIni && finalFin && finalFin < finalIni) {
      return res.status(400).json({
        success: false,
        message: 'La fecha de término del corte (fecha_corte_fin) debe ser mayor o igual a la fecha de inicio (fecha_corte_inicio).'
      });
    }

    const updRes = await db.query(
      `UPDATE tedp_estado_pago
       SET fecha_emision = COALESCE($1::date, fecha_emision),
           fecha_corte_inicio = COALESCE($2::date, fecha_corte_inicio),
           fecha_corte_fin = COALESCE($3::date, fecha_corte_fin),
           dias_respaldados_override = CASE WHEN $5::boolean THEN $6::integer ELSE dias_respaldados_override END,
           horas_facturables_override = CASE WHEN $7::boolean THEN $8::numeric ELSE horas_facturables_override END,
           horas_sobretiempo_override = CASE WHEN $9::boolean THEN $10::numeric ELSE horas_sobretiempo_override END,
           id_doc_pdf_edp = NULL
       WHERE id_edp = $4
       RETURNING id_edp, numero_edp,
                 TO_CHAR(fecha_emision, 'YYYY-MM-DD') AS fecha_emision,
                 TO_CHAR(fecha_corte_inicio, 'YYYY-MM-DD') AS fecha_corte_inicio,
                 TO_CHAR(fecha_corte_fin, 'YYYY-MM-DD') AS fecha_corte_fin,
                 dias_respaldados_override,
                 horas_facturables_override,
                 horas_sobretiempo_override,
                 estado_edp;`,
      [fEmiIso, fIniIso, fFinIso, idEdp, hasDiasOverride, diasOverrideVal, hasHorasFactOvr, horasFactOvrVal, hasHorasStOvr, horasStOvrVal]
    );

    const syncDias = await sincronizarDiasEdpTrasEdicion(db, idEdp, {
      hasDiasOverride,
      diasOverrideVal,
      fechaIni: finalIni,
      fechaFin: finalFin
    });

    return res.status(200).json({
      success: true,
      message: 'Fechas de carátula EDP actualizadas exitosamente.',
      data: {
        ...updRes.rows[0],
        ...(syncDias ? { dias_liquidados: syncDias.dias_liquidados, dias_arriendo_cobrados: syncDias.dias_arriendo_cobrados } : {})
      }
    });
  } catch (error) {
    console.error('[EDP_FECHAS] Error actualizando fechas del EDP:', error);
    return res.status(500).json({ success: false, message: 'Error al actualizar fechas del EDP', error: error.message });
  }
};

// Helper Transaccional 100% Relacional (SPEC-038 INV-EDP-21): crea o recupera el BORRADOR en tedp_estado_pago sin JSON en tpry_proyecto
async function asegurarEdpBorradorRelacional(dbOrClient, idProyecto, params = {}) {
  const idProy = Number(idProyecto);
  const existenteRes = await dbOrClient.query(
    `SELECT *,
            TO_CHAR(fecha_emision, 'YYYY-MM-DD') AS fecha_emision_iso,
            TO_CHAR(fecha_corte_inicio, 'YYYY-MM-DD') AS fecha_corte_inicio_iso,
            TO_CHAR(fecha_corte_fin, 'YYYY-MM-DD') AS fecha_corte_fin_iso
     FROM tedp_estado_pago
     WHERE id_proyecto = $1
       AND COALESCE(naturaleza_edp, 'DE_COBRO') = 'DE_COBRO'
       AND estado_edp IN ('BORRADOR', 'OBSERVADO_CONTABILIDAD')
     ORDER BY correlativo_edp DESC, id_edp DESC
     LIMIT 1`,
    [idProy]
  );
  if (existenteRes.rows.length > 0) {
    return existenteRes.rows[0];
  }

  const corrRes = await dbOrClient.query(
    `SELECT COALESCE(MAX(correlativo_edp), 0) + 1 AS next_corr
     FROM tedp_estado_pago
     WHERE id_proyecto = $1
       AND COALESCE(naturaleza_edp, 'DE_COBRO') = 'DE_COBRO'
       AND COALESCE(estado_edp, '') != 'ANULADO'`,
    [idProy]
  );
  const nextCorr = Number(corrRes.rows[0]?.next_corr || 1);
  const numeroEdp = `EDP-${String(idProy).padStart(3, '0')}-${String(nextCorr).padStart(2, '0')}`;

  const repRes = await dbOrClient.query(
    `SELECT id_reporte_avance, TO_CHAR(fecha_reporte, 'YYYY-MM-DD') AS fecha_iso,
            horas_operadas, horas_facturables, horas_sobretiempo
     FROM tedp_reporte_avance
     WHERE id_proyecto = $1
       AND id_edp IS NULL
       AND COALESCE(estado_reporte, '') != 'ANULADO'
       AND COALESCE(es_reporte_interno, false) = false
       AND NOT (COALESCE(estado_reporte, '') = 'CERRADO_POR_DEFECTO' AND COALESCE(horas_facturables, 0) <= 0)
     ORDER BY fecha_reporte ASC, id_reporte_avance ASC`,
    [idProy]
  );
  const reps = repRes.rows || [];
  const repIds = reps.map(r => Number(r.id_reporte_avance));
  const fechasUnicas = new Set(reps.map(r => r.fecha_iso).filter(Boolean));
  const hoyIso = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Santiago' });
  const fEmi = params.fecha_emision || hoyIso;
  const fIni = params.fecha_corte_inicio || reps[0]?.fecha_iso || hoyIso;
  const fFin = params.fecha_corte_fin || reps[reps.length - 1]?.fecha_iso || fIni;

  const liq = await calcularLiquidacionProyecto(idProy, db, {
    reportesIdsSeleccionados: repIds,
    modoEdp: 'CIERRE_MENSUAL',
    naturalezaEdp: 'DE_COBRO',
    fechaCorteInicio: fIni,
    fechaCorteFin: fFin
  });
  const resFin = liq.resumen_financiero || {};
  const subBase = Number(resFin.subtotal_base || liq.subtotal_base || 0);
  const neto = Number(resFin.monto_neto ?? liq.monto_neto ?? 0);
  const iva = Number(resFin.monto_iva ?? liq.monto_iva ?? Math.round(neto * 0.19));
  const tot = Number(resFin.monto_total ?? liq.monto_total ?? (neto + iva));
  const horasPer = Number(resFin.total_horas_facturables || 0);

  const insRes = await dbOrClient.query(
    `INSERT INTO tedp_estado_pago (
       id_proyecto, numero_edp, correlativo_edp, tipo_emision, naturaleza_edp, cerrar_ot_al_facturar,
       fecha_emision, fecha_corte_inicio, fecha_corte_fin,
       monto_subtotal_base, monto_neto, monto_iva, monto_total,
       horas_periodo, horas_acumuladas_fecha, dias_liquidados,
       estado_edp, paso_actual, edicion_manual_lineas,
       edps_anteriores_json, snapshot_conciliacion_json, flujo_fes_json
     ) VALUES (
       $1, $2, $3, 'CIERRE_MENSUAL', 'DE_COBRO', false,
       $4::date, $5::date, $6::date,
       $7, $8, $9, $10,
       $11, $11, to_jsonb($12::int),
       'BORRADOR', 1, false,
       NULL, NULL, NULL
     )
     RETURNING *,
               TO_CHAR(fecha_emision, 'YYYY-MM-DD') AS fecha_emision_iso,
               TO_CHAR(fecha_corte_inicio, 'YYYY-MM-DD') AS fecha_corte_inicio_iso,
               TO_CHAR(fecha_corte_fin, 'YYYY-MM-DD') AS fecha_corte_fin_iso`,
    [idProy, numeroEdp, nextCorr, fEmi, fIni, fFin, subBase, neto, iva, tot, horasPer, fechasUnicas.size]
  );
  const nuevoEdp = insRes.rows[0];

  const lineasDet = Array.isArray(liq.detalles_pdf) && liq.detalles_pdf.length > 0
    ? liq.detalles_pdf
    : (liq.lineas_conciliadas || []);
  let ord = 1;
  for (const it of lineasDet) {
    const cantN = extraerCantidadLineaDetalle(it);
    const valU = parseNumStrict(it.precio_unitario ?? it.valorUnitario) ?? 0;
    const subN = Math.round(parseNumStrict(it.monto_subtotal) ?? (cantN * valU));
    await dbOrClient.query(
      `INSERT INTO tedp_estado_pago_detalle (
         id_edp, orden_linea, concepto, subtitulo, unidad_cobro, cantidad, precio_unitario, monto_subtotal, tipo_item
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [
        nuevoEdp.id_edp,
        ord++,
        String(it.concepto || it.descripcion || 'Servicio Operativo').slice(0, 255),
        it.subtitulo ? String(it.subtitulo) : null,
        normalizarUnidadCobroDb20(it.unidad_cobro || it.unidad || 'Horas'),
        cantN,
        valU,
        subN,
        String(it.tipo || it.tipo_item || 'EQUIPO').slice(0, 50)
      ]
    );
  }

  for (const r of reps) {
    await dbOrClient.query(
      `INSERT INTO tedp_estado_pago_reporte (
         id_edp, id_reporte_avance, horas_operadas_snap, horas_facturables_snap, horas_sobretiempo_snap
       ) VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (id_edp, id_reporte_avance) DO NOTHING`,
      [nuevoEdp.id_edp, r.id_reporte_avance, Number(r.horas_operadas || 0), Number(r.horas_facturables || 0), Number(r.horas_sobretiempo || 0)]
    );
  }
  if (repIds.length > 0) {
    await dbOrClient.query(
      `UPDATE tedp_reporte_avance SET id_edp = $1 WHERE id_reporte_avance = ANY($2::bigint[])`,
      [nuevoEdp.id_edp, repIds]
    );
  }
  return nuevoEdp;
}

// 8. Guardar Ajustes de Tarifas y Descuentos 100% Relacional (Spec 38 INV-EDP-21)
exports.guardarAjustesTesoreria = async (req, res) => {
  let client;
  try {
    const {
      id_proyecto, id_edp, id_user, lineas_ajustadas, descuento_global, motivo_ajuste,
      fecha_emision, fecha_corte_inicio, fecha_corte_fin, observaciones, dias_respaldados_override,
      horas_facturables_override, horas_sobretiempo_override, monto_sobretiempo_override
    } = req.body;
    if (!id_proyecto || !id_user) {
      return res.status(400).json({ success: false, message: 'id_proyecto e id_user son requeridos' });
    }

    const perm = await validarPermisoEdicionEdp(req, id_user);
    if (!perm.ok) {
      return res.status(perm.status).json({ success: false, message: perm.message });
    }
    const { usuario, tieneRolAdmin, esEmailAdmin } = perm;

    const fEmiIso = fecha_emision ? normalizarFechaCorteIso(fecha_emision) : null;
    const fIniIso = fecha_corte_inicio ? normalizarFechaCorteIso(fecha_corte_inicio) : null;
    const fFinIso = fecha_corte_fin ? normalizarFechaCorteIso(fecha_corte_fin) : null;
    if ((fecha_emision && !fEmiIso) || (fecha_corte_inicio && !fIniIso) || (fecha_corte_fin && !fFinIso)) {
      return res.status(400).json({ success: false, message: 'Formato inválido en fechas de carátula (use YYYY-MM-DD).' });
    }
    if (fIniIso && fFinIso && fFinIso < fIniIso) {
      return res.status(400).json({
        success: false,
        message: 'La fecha de término del corte (fecha_corte_fin) no puede ser anterior a la fecha de inicio (fecha_corte_inicio).'
      });
    }

    const hasDiasOverride = dias_respaldados_override !== undefined;
    const diasOverrideVal = (!hasDiasOverride || dias_respaldados_override === null || dias_respaldados_override === '')
      ? null
      : Math.max(0, Math.round(Number(dias_respaldados_override)));
    if (hasDiasOverride && diasOverrideVal !== null && Number.isNaN(diasOverrideVal)) {
      return res.status(400).json({ success: false, message: 'dias_respaldados_override debe ser un entero válido o null.' });
    }

    const hasHorasFactOvr = horas_facturables_override !== undefined;
    const horasFactOvrVal = (!hasHorasFactOvr || horas_facturables_override === null || String(horas_facturables_override).trim() === '')
      ? null
      : Math.max(0, Number(Number(String(horas_facturables_override).replace(',', '.')).toFixed(2)));
    if (hasHorasFactOvr && horasFactOvrVal !== null && Number.isNaN(horasFactOvrVal)) {
      return res.status(400).json({ success: false, message: 'horas_facturables_override debe ser numérico válido o null.' });
    }

    const hasHorasStOvr = horas_sobretiempo_override !== undefined;
    const horasStOvrVal = (!hasHorasStOvr || horas_sobretiempo_override === null || String(horas_sobretiempo_override).trim() === '')
      ? null
      : Math.max(0, Number(Number(String(horas_sobretiempo_override).replace(',', '.')).toFixed(2)));
    if (hasHorasStOvr && horasStOvrVal !== null && Number.isNaN(horasStOvrVal)) {
      return res.status(400).json({ success: false, message: 'horas_sobretiempo_override debe ser numérico válido o null.' });
    }

    const hasMontoStOvr = monto_sobretiempo_override !== undefined;
    const montoStOvrVal = (!hasMontoStOvr || monto_sobretiempo_override === null || String(monto_sobretiempo_override).trim() === '')
      ? null
      : Math.max(0, Math.round(Number(monto_sobretiempo_override)));
    if (hasMontoStOvr && montoStOvrVal !== null && Number.isNaN(montoStOvrVal)) {
      return res.status(400).json({ success: false, message: 'monto_sobretiempo_override debe ser numérico válido o null.' });
    }

    const hasDescuento = descuento_global !== undefined;
    const descuentoNum = Math.max(0, Number(descuento_global) || 0);
    const motivoLimpio = motivo_ajuste || 'Ajuste operacional de Tesorería/Administración';

    const ajusteRegistro = {
      id_edp: id_edp ? Number(id_edp) : null,
      id_user_ajuste: usuario.id_user,
      nombre_ajuste: `${usuario.name_frst || ''} ${usuario.apellido_pat || ''}`.trim(),
      rol_ajuste: tieneRolAdmin || esEmailAdmin ? 'Administrador del Sistema' : 'Gerencia de Tesorería',
      fecha_ajuste: new Date().toISOString(),
      motivo_ajuste: motivoLimpio,
      descuento_global: descuentoNum,
      descuento_tesoreria: descuentoNum,
      fecha_emision: fEmiIso || null,
      fecha_corte_inicio: fIniIso || null,
      fecha_corte_fin: fFinIso || null
    };

    client = await db.connect();
    await client.query('BEGIN');

    const targetEdpRes = id_edp
      ? await client.query(
          `SELECT id_edp, id_proyecto, numero_edp, monto_subtotal_base, monto_neto, descuento_tesoreria, estado_edp, id_user_firma_1,
                  COALESCE(edicion_manual_lineas, false) AS edicion_manual_lineas,
                  TO_CHAR(fecha_corte_inicio, 'YYYY-MM-DD') AS fecha_corte_inicio_iso,
                  TO_CHAR(fecha_corte_fin, 'YYYY-MM-DD') AS fecha_corte_fin_iso
             FROM tedp_estado_pago
            WHERE id_edp = $1 AND id_proyecto = $2`,
          [Number(id_edp), Number(id_proyecto)]
        )
      : await client.query(
          `SELECT id_edp, id_proyecto, numero_edp, monto_subtotal_base, monto_neto, descuento_tesoreria, estado_edp, id_user_firma_1,
                  COALESCE(edicion_manual_lineas, false) AS edicion_manual_lineas,
                  TO_CHAR(fecha_corte_inicio, 'YYYY-MM-DD') AS fecha_corte_inicio_iso,
                  TO_CHAR(fecha_corte_fin, 'YYYY-MM-DD') AS fecha_corte_fin_iso
             FROM tedp_estado_pago
            WHERE id_proyecto = $1
              AND COALESCE(estado_edp, '') NOT IN ('ANULADO', 'FACTURADO_CONFORME')
            ORDER BY id_edp DESC
            LIMIT 1`,
          [Number(id_proyecto)]
        );

    let edpRow = targetEdpRes.rows[0] || null;
    if (!edpRow) {
      edpRow = await asegurarEdpBorradorRelacional(client, id_proyecto, {
        fecha_emision: fEmiIso,
        fecha_corte_inicio: fIniIso,
        fecha_corte_fin: fFinIso
      });
    }

    if (esEdpSelladoFes(edpRow)) {
      await client.query('ROLLBACK');
      return res.status(409).json({
        success: false,
        code: 'EDP_FIRMADO_INMUTABLE',
        message: 'No se puede modificar un Estado de Pago firmado con FES Hito 1. Debe ser devuelto por Contabilidad o reversado.'
      });
    }

    const finalIni = fIniIso || edpRow.fecha_corte_inicio_iso;
    const finalFin = fFinIso || edpRow.fecha_corte_fin_iso;
    if (finalIni && finalFin && finalFin < finalIni) {
      await client.query('ROLLBACK');
      return res.status(400).json({
        success: false,
        message: 'La fecha de término del corte (fecha_corte_fin) no puede ser anterior a la fecha de inicio (fecha_corte_inicio).'
      });
    }

    const traeLineas = Array.isArray(lineas_ajustadas) && lineas_ajustadas.length > 0;
    let sumLineas = 0;
    if (traeLineas) {
      await client.query(`DELETE FROM tedp_estado_pago_detalle WHERE id_edp = $1`, [edpRow.id_edp]);
      let ordIdx = 1;
      for (const l of lineas_ajustadas) {
        const rawCant = (l.cantidad !== undefined && l.cantidad !== null && String(l.cantidad).trim() !== '')
          ? Number(String(l.cantidad).replace(',', '.'))
          : 1;
        const cant = Number.isNaN(rawCant) ? 1 : Math.max(0, rawCant);
        const valU = Number(l.valorUnitario ?? l.valor_unitario ?? l.precio_unitario ?? 0) || 0;
        const rawUnidad = String(l.unidad || l.unidad_cobro || l.unidad_medida || 'GL').trim();
        const unidadStr = normalizarUnidadCobroDb20(rawUnidad);
        // SPEC-038 INV-EDP-26: En edición manual de líneas, si subtotal_manual es true se respeta el monto_subtotal digitado;
        // en caso contrario es siempre Math.round(cant * valU), sin exclusiones por nombre de unidad.
        const esSubManual = Boolean(l.subtotal_manual || l._subtotalManual);
        const sub = (esSubManual && l.monto_subtotal !== undefined && l.monto_subtotal !== null && !Number.isNaN(Number(l.monto_subtotal)))
          ? Math.round(Number(l.monto_subtotal))
          : Math.round(cant * valU);
        sumLineas += sub;
        await client.query(`
          INSERT INTO tedp_estado_pago_detalle (
            id_edp, orden_linea, concepto, subtitulo, unidad_cobro, cantidad,
            precio_unitario, monto_subtotal, tipo_item, subtotal_manual
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
        `, [
          edpRow.id_edp,
          ordIdx++,
          String(l.descripcion || l.concepto || l.subcategoria || l.tipo || 'Línea de servicio').slice(0, 255),
          l.glosa_adicional || l.subtitulo || null,
          unidadStr,
          cant,
          valU,
          sub,
          String(l.tipo || l.tipo_item || l.categoria_linea || 'EQUIPO').slice(0, 50),
          esSubManual
        ]);
      }
    }

    const subtotalBase = traeLineas
      ? sumLineas
      : (Number(edpRow.monto_subtotal_base) > 0 ? Number(edpRow.monto_subtotal_base) : (Number(edpRow.monto_neto || 0) + Number(edpRow.descuento_tesoreria || 0)));
    const descuentoEfectivo = hasDescuento ? descuentoNum : Number(edpRow.descuento_tesoreria || 0);
    const nuevoNeto = Math.max(0, Math.round(subtotalBase - descuentoEfectivo));
    const nuevoIva = Math.round(nuevoNeto * 0.19);
    const nuevoTotal = nuevoNeto + nuevoIva;
    const nuevoFlagManual = traeLineas ? true : Boolean(edpRow.edicion_manual_lineas);
    const hasObs = observaciones !== undefined;
    const obsVal = hasObs ? (String(observaciones).trim() || null) : null;

    await client.query(
      `UPDATE tedp_estado_pago
          SET monto_subtotal_base = $1,
              descuento_tesoreria = $2,
              motivo_descuento = CASE WHEN $3::boolean THEN $4 ELSE motivo_descuento END,
              id_user_ajuste_tesoreria = $5,
              monto_neto = $6,
              monto_iva = $7,
              monto_total = $8,
              edicion_manual_lineas = $9,
              snapshot_conciliacion_json = NULL,
              id_doc_pdf_edp = NULL,
              fecha_emision = COALESCE($10::date, fecha_emision),
              fecha_corte_inicio = COALESCE($11::date, fecha_corte_inicio),
              fecha_corte_fin = COALESCE($12::date, fecha_corte_fin),
              observaciones = CASE WHEN $13::boolean THEN $14 ELSE observaciones END,
              dias_respaldados_override = CASE WHEN $15::boolean THEN $16::integer ELSE dias_respaldados_override END,
              horas_facturables_override = CASE WHEN $18::boolean THEN $19::numeric ELSE horas_facturables_override END,
              horas_sobretiempo_override = CASE WHEN $20::boolean THEN $21::numeric ELSE horas_sobretiempo_override END,
              monto_sobretiempo_override = CASE WHEN $22::boolean THEN $23::numeric ELSE monto_sobretiempo_override END
        WHERE id_edp = $17`,
      [
        subtotalBase, descuentoEfectivo, Boolean(motivo_ajuste), motivoLimpio, Number(usuario.id_user),
        nuevoNeto, nuevoIva, nuevoTotal, nuevoFlagManual,
        fEmiIso, fIniIso, fFinIso,
        hasObs, obsVal,
        hasDiasOverride, diasOverrideVal,
        edpRow.id_edp,
        hasHorasFactOvr, horasFactOvrVal,
        hasHorasStOvr, horasStOvrVal,
        hasMontoStOvr, montoStOvrVal
      ]
    );
    const syncDiasAj = await sincronizarDiasEdpTrasEdicion(client, edpRow.id_edp, {
      hasDiasOverride,
      diasOverrideVal,
      fechaIni: finalIni,
      fechaFin: finalFin
    });
    await client.query(
      `UPDATE tpry_proyecto
          SET json_field = COALESCE(json_field, '{}'::jsonb) - 'edp_ajustes_v1'
        WHERE id_proyecto = $1`,
      [Number(id_proyecto)]
    );

    await client.query('COMMIT');

    ajusteRegistro.id_edp = edpRow.id_edp;
    ajusteRegistro.numero_edp = edpRow.numero_edp;
    ajusteRegistro.edicion_manual_lineas = nuevoFlagManual;
    if (syncDiasAj) {
      ajusteRegistro.dias_liquidados = syncDiasAj.dias_liquidados;
      ajusteRegistro.dias_arriendo_cobrados = syncDiasAj.dias_arriendo_cobrados;
    }

    res.status(200).json({
      success: true,
      message: `Ajustes guardados exitosamente por ${ajusteRegistro.nombre_ajuste} (${ajusteRegistro.rol_ajuste})`,
      data: ajusteRegistro
    });
  } catch (error) {
    if (client) { try { await client.query('ROLLBACK'); } catch (_) {} }
    console.error('[EDP_TESORERIA] Error guardando ajustes:', error);
    res.status(500).json({ success: false, message: 'Error interno guardando ajustes de tesorería', error: error.message });
  } finally {
    if (client) client.release();
  }
};

// 8.0.1 Actualizar jornadas seleccionadas de un EDP en BORRADOR / OBSERVADO_CONTABILIDAD (SPEC-038 INV-EDP-21)
exports.actualizarJornadasBorradorEdp = async (req, res) => {
  let client;
  try {
    const idEdp = Number(req.params.id_edp);
    const { reportes_ids, id_user } = req.body || {};
    if (!idEdp || !Array.isArray(reportes_ids)) {
      return res.status(400).json({ success: false, message: 'id_edp y reportes_ids (array) son requeridos.' });
    }
    const perm = await validarPermisoEdicionEdp(req, id_user);
    if (!perm.ok) {
      return res.status(perm.status).json({ success: false, message: perm.message });
    }

    const idsClean = [...new Set(reportes_ids.map(Number).filter(n => !isNaN(n) && n > 0))];
    client = await db.connect();
    await client.query('BEGIN');

    const edpRes = await client.query(`SELECT * FROM tedp_estado_pago WHERE id_edp = $1 FOR UPDATE`, [idEdp]);
    if (edpRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ success: false, message: 'Estado de Pago no encontrado.' });
    }
    const edp = edpRes.rows[0];
    if (!['BORRADOR', 'OBSERVADO_CONTABILIDAD'].includes(String(edp.estado_edp || '').toUpperCase()) || edp.id_user_firma_1) {
      await client.query('ROLLBACK');
      return res.status(409).json({
        success: false,
        message: 'Solo se pueden modificar las jornadas de un EDP en BORRADOR u OBSERVADO_CONTABILIDAD sin firma Hito 1.'
      });
    }

    let repsRows = [];
    if (idsClean.length > 0) {
      const rCheck = await client.query(
        `SELECT id_reporte_avance, id_proyecto, id_edp, estado_reporte,
                TO_CHAR(fecha_reporte, 'YYYY-MM-DD') AS fecha_iso,
                horas_operadas, horas_facturables, horas_sobretiempo
         FROM tedp_reporte_avance
         WHERE id_reporte_avance = ANY($1::bigint[])`,
        [idsClean]
      );
      if (rCheck.rows.length !== idsClean.length) {
        await client.query('ROLLBACK');
        return res.status(404).json({ success: false, message: 'Uno o más reportes seleccionados no existen.' });
      }
      const ajeno = rCheck.rows.find(r =>
        Number(r.id_proyecto) !== Number(edp.id_proyecto) ||
        r.estado_reporte === 'ANULADO' ||
        (r.id_edp && Number(r.id_edp) !== idEdp && String(edp.naturaleza_edp || 'DE_COBRO') === 'DE_COBRO')
      );
      if (ajeno) {
        await client.query('ROLLBACK');
        return res.status(409).json({
          success: false,
          message: `El reporte #${ajeno.id_reporte_avance} pertenece a otro proyecto, está anulado o ya está asignado a otro EDP.`
        });
      }
      repsRows = rCheck.rows;
    }

    await client.query(`UPDATE tedp_reporte_avance SET id_edp = NULL WHERE id_edp = $1`, [idEdp]);
    await client.query(`DELETE FROM tedp_estado_pago_reporte WHERE id_edp = $1`, [idEdp]);

    for (const r of repsRows) {
      await client.query(
        `INSERT INTO tedp_estado_pago_reporte (
           id_edp, id_reporte_avance, horas_operadas_snap, horas_facturables_snap, horas_sobretiempo_snap
         ) VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (id_edp, id_reporte_avance) DO NOTHING`,
        [idEdp, r.id_reporte_avance, Number(r.horas_operadas || 0), Number(r.horas_facturables || 0), Number(r.horas_sobretiempo || 0)]
      );
    }
    if (idsClean.length > 0 && String(edp.naturaleza_edp || 'DE_COBRO') === 'DE_COBRO') {
      await client.query(`UPDATE tedp_reporte_avance SET id_edp = $1 WHERE id_reporte_avance = ANY($2::bigint[])`, [idEdp, idsClean]);
    }

    const fechasUnicas = new Set(repsRows.map(r => r.fecha_iso).filter(Boolean));
    const horasPer = repsRows.reduce((acc, r) => acc + Number(r.horas_facturables || 0), 0);

    if (!edp.edicion_manual_lineas) {
      const liq = await calcularLiquidacionProyecto(edp.id_proyecto, db, {
        reportesIdsSeleccionados: idsClean,
        modoEdp: edp.tipo_emision || 'CIERRE_MENSUAL',
        naturalezaEdp: edp.naturaleza_edp || 'DE_COBRO',
        excepcionPisoMinimo: Boolean(edp.excepcion_piso_minimo),
        motivoExcepcion: edp.motivo_excepcion || '',
        incluirTraslado: edp.incluir_traslado !== undefined ? Boolean(edp.incluir_traslado) : true
      });
      const resFin = liq.resumen_financiero || {};
      const subBase = Number(resFin.subtotal_base || liq.subtotal_base || 0);
      const neto = Math.max(0, Math.round(subBase - Number(edp.descuento_tesoreria || 0)));
      const iva = Math.round(neto * 0.19);
      const tot = neto + iva;

      await client.query(`DELETE FROM tedp_estado_pago_detalle WHERE id_edp = $1`, [idEdp]);
      const lineasDet = Array.isArray(liq.detalles_pdf) && liq.detalles_pdf.length > 0 ? liq.detalles_pdf : (liq.lineas_conciliadas || []);
      let ord = 1;
      for (const it of lineasDet) {
        const cantN = extraerCantidadLineaDetalle(it);
        const valU = parseNumStrict(it.precio_unitario ?? it.valorUnitario) ?? 0;
        const subN = Math.round(parseNumStrict(it.monto_subtotal) ?? (cantN * valU));
        await client.query(
          `INSERT INTO tedp_estado_pago_detalle (
             id_edp, orden_linea, concepto, subtitulo, unidad_cobro, cantidad, precio_unitario, monto_subtotal, tipo_item
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
          [
            idEdp, ord++,
            String(it.concepto || it.descripcion || 'Servicio Operativo').slice(0, 255),
            it.subtitulo ? String(it.subtitulo) : null,
            normalizarUnidadCobroDb20(it.unidad_cobro || it.unidad || 'Horas'),
            cantN, valU, subN,
            String(it.tipo || it.tipo_item || 'EQUIPO').slice(0, 50)
          ]
        );
      }
      await client.query(
        `UPDATE tedp_estado_pago
         SET horas_periodo = $1,
             horas_acumuladas_fecha = $1,
             dias_liquidados = to_jsonb($2::int),
             monto_subtotal_base = $3,
             monto_neto = $4,
             monto_iva = $5,
             monto_total = $6,
             id_doc_pdf_edp = NULL
         WHERE id_edp = $7`,
        [horasPer, fechasUnicas.size, subBase, neto, iva, tot, idEdp]
      );
    } else {
      await client.query(
        `UPDATE tedp_estado_pago
         SET horas_periodo = $1,
             horas_acumuladas_fecha = $1,
             dias_liquidados = to_jsonb($2::int),
             id_doc_pdf_edp = NULL
         WHERE id_edp = $3`,
        [horasPer, fechasUnicas.size, idEdp]
      );
    }

    await client.query('COMMIT');
    return res.status(200).json({
      success: true,
      message: `Jornadas del borrador actualizadas (${idsClean.length} reportes / ${fechasUnicas.size} días).`,
      data: { id_edp: idEdp, reportes_ids: idsClean, dias_unicos: fechasUnicas.size }
    });
  } catch (error) {
    if (client) { try { await client.query('ROLLBACK'); } catch (_) {} }
    console.error('[EDP_JORNADAS] Error actualizando jornadas del borrador:', error);
    return res.status(500).json({ success: false, message: 'Error al actualizar jornadas del EDP', error: error.message });
  } finally {
    if (client) client.release();
  }
};

// 8.0.2 Restaurar líneas de un EDP desde la Cotización vigente (SPEC-038 INV-EDP-21)
exports.restaurarLineasCotizacionEdp = async (req, res) => {
  let client;
  try {
    const idEdp = Number(req.params.id_edp);
    if (!idEdp) {
      return res.status(400).json({ success: false, message: 'id_edp es requerido.' });
    }
    const perm = await validarPermisoEdicionEdp(req, req.body?.id_user || req.query?.id_user);
    if (!perm.ok) {
      return res.status(perm.status).json({ success: false, message: perm.message });
    }

    client = await db.connect();
    await client.query('BEGIN');
    const edpRes = await client.query(`SELECT * FROM tedp_estado_pago WHERE id_edp = $1 FOR UPDATE`, [idEdp]);
    if (edpRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ success: false, message: 'Estado de Pago no encontrado.' });
    }
    const edp = edpRes.rows[0];
    if (esEdpSelladoFes(edp)) {
      await client.query('ROLLBACK');
      return res.status(409).json({
        success: false,
        code: 'EDP_FIRMADO_INMUTABLE',
        message: 'No se puede restaurar un EDP firmado con FES Hito 1.'
      });
    }

    await client.query(
      `UPDATE tedp_estado_pago
       SET edicion_manual_lineas = false,
           horas_facturables_override = NULL,
           horas_sobretiempo_override = NULL,
           monto_sobretiempo_override = NULL,
           snapshot_conciliacion_json = NULL,
           id_doc_pdf_edp = NULL
       WHERE id_edp = $1`,
      [idEdp]
    );
    await client.query('COMMIT');

    const liq = await calcularLiquidacionProyecto(edp.id_proyecto, db, { idEdp });
    const resFin = liq.resumen_financiero || {};
    const subBase = Number(resFin.subtotal_base || liq.subtotal_base || 0);
    const desc = Number(edp.descuento_tesoreria || 0);
    const neto = Math.max(0, Math.round(subBase - desc));
    const iva = Math.round(neto * 0.19);
    const tot = neto + iva;

    const lineasDet = Array.isArray(liq.detalles_pdf) && liq.detalles_pdf.length > 0 ? liq.detalles_pdf : (liq.lineas_conciliadas || []);
    await db.query(`DELETE FROM tedp_estado_pago_detalle WHERE id_edp = $1`, [idEdp]);
    let ord = 1;
    for (const it of lineasDet) {
      const cantN = extraerCantidadLineaDetalle(it);
      const valU = parseNumStrict(it.precio_unitario ?? it.valorUnitario) ?? 0;
      const subN = Math.round(parseNumStrict(it.monto_subtotal) ?? (cantN * valU));
      await db.query(
        `INSERT INTO tedp_estado_pago_detalle (
           id_edp, orden_linea, concepto, subtitulo, unidad_cobro, cantidad, precio_unitario, monto_subtotal, tipo_item
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [
          idEdp, ord++,
          String(it.concepto || it.descripcion || 'Servicio Operativo').slice(0, 255),
          it.subtitulo ? String(it.subtitulo) : null,
          normalizarUnidadCobroDb20(it.unidad_cobro || it.unidad || 'Horas'),
          cantN, valU, subN,
          String(it.tipo || it.tipo_item || 'EQUIPO').slice(0, 50)
        ]
      );
    }
    await db.query(
      `UPDATE tedp_estado_pago
       SET monto_subtotal_base = $1,
           monto_neto = $2,
           monto_iva = $3,
           monto_total = $4,
           id_doc_pdf_edp = NULL
       WHERE id_edp = $5`,
      [subBase, neto, iva, tot, idEdp]
    );

    return res.status(200).json({
      success: true,
      message: 'Líneas del Estado de Pago restauradas desde la cotización vigente.',
      data: { id_edp: idEdp, monto_neto: neto, lineas: lineasDet.length }
    });
  } catch (error) {
    if (client) { try { await client.query('ROLLBACK'); } catch (_) {} }
    console.error('[EDP_RESTAURAR] Error restaurando líneas desde cotización:', error);
    return res.status(500).json({ success: false, message: 'Error al restaurar líneas desde cotización', error: error.message });
  } finally {
    if (client) client.release();
  }
};

// 8.1. Requerimiento de Cambio / RFC de EDP (Spec 59 / REQ-037)
exports.solicitarModificacionEDP = async (req, res) => {
  try {
    const { id_proyecto, id_edp, id_user, tipo_modificacion, descripcion, monto_estimado } = req.body;
    if (!id_proyecto || !id_user || !descripcion) {
      return res.status(400).json({ success: false, message: 'id_proyecto, id_user y descripcion son obligatorios' });
    }

    // 1. Obtener datos del proyecto
    const pRes = await db.query(`
      SELECT p.id_proyecto, p.codi_proyecto, p.nombre_proyecto, p.json_field,
             COALESCE(clt.razon_social, clt.name_empresa, 'Cliente Mandante') AS cliente_nombre
      FROM tpry_proyecto p
      LEFT JOIN tpar_empresas clt ON p.id_empresa_cliente = clt.id_empresa
      WHERE p.id_proyecto = $1;
    `, [id_proyecto]);

    if (pRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Proyecto no encontrado' });
    }
    const proyecto = pRes.rows[0];

    // 2. Obtener datos del solicitante
    const uRes = await db.query(`
      SELECT u.id_user, u.name_frst, u.apellido_pat, u.email, r.name_rol
      FROM tsec_users u
      LEFT JOIN tsec_user_roles ur ON u.id_user = ur.id_user
      LEFT JOIN tsec_roles r ON ur.id_rol = r.id_rol
      WHERE u.id_user = $1
      LIMIT 1;
    `, [id_user]);

    const solicitante = uRes.rows[0] || { name_frst: 'Usuario', email: '', name_rol: 'Operaciones' };
    const nombreSolicitante = `${solicitante.name_frst || ''} ${solicitante.apellido_pat || ''}`.trim() || 'Colaborador';
    const rolSolicitante = solicitante.name_rol || 'Analista PMO / Operaciones';

    const nuevaSolicitud = {
      id_solicitud: 'RFC-' + Date.now(),
      id_edp: id_edp ? Number(id_edp) : null,
      id_user_solicitante: Number(id_user),
      nombre_solicitante: nombreSolicitante,
      email_solicitante: solicitante.email,
      rol_solicitante: rolSolicitante,
      fecha_solicitud: new Date().toISOString(),
      tipo_modificacion: tipo_modificacion || 'Ajuste de Tarifa / Valor',
      descripcion: descripcion.trim(),
      monto_estimado: monto_estimado ? Number(monto_estimado) : null,
      estado: 'PENDIENTE'
    };

    // 3. Persistir en json_field del proyecto
    const jsonActual = proyecto.json_field || {};
    const listaSolicitudes = Array.isArray(jsonActual.edp_solicitudes_ajuste) ? jsonActual.edp_solicitudes_ajuste : [];
    listaSolicitudes.unshift(nuevaSolicitud);
    jsonActual.edp_solicitudes_ajuste = listaSolicitudes;

    await db.query(`
      UPDATE tpry_proyecto
      SET json_field = $1
      WHERE id_proyecto = $2;
    `, [JSON.stringify(jsonActual), id_proyecto]);

    // 4. Preparar notificación omnicanal con Deep Link (leanglobal_notification_standard)
    const codi = proyecto.codi_proyecto || `OT-${id_proyecto}`;
    const cliente = proyecto.cliente_nombre;

    // Obtener destinatarios autorizados para modificar EDP (Admin y Tesorería)
    let destinatarios = [];
    try {
      const adminTesoRes = await db.query(`
        SELECT DISTINCT u.id_user, u.email, u.movil as telefono, 
               TRIM(u.name_frst || ' ' || COALESCE(u.apellido_pat, '')) as nombre
        FROM tsec_users u
        LEFT JOIN tsec_user_roles ur ON u.id_user = ur.id_user
        WHERE (ur.id_rol IN (1, 6) OR u.email IN ('sgajardoc@gmail.com', 'mseguel@arriendosanpablo.cl'))
          AND COALESCE(u.activo, true) = true
          AND u.email IS NOT NULL;
      `);
      destinatarios = adminTesoRes.rows;
    } catch (dbErr) {
      console.warn('[RFC-NOTIF] Error consultando usuarios destino, usando fallback:', dbErr.message);
    }

    if (!destinatarios || destinatarios.length === 0) {
      destinatarios = [
        { nombre: 'Sergio Gajardo', email: 'sgajardoc@gmail.com', telefono: '56936483259' },
        { nombre: 'Maritza Seguel', email: 'mseguel@arriendosanpablo.cl', telefono: '56976959126' }
      ];
    }

    // Intentar despachar notificaciones sin bloquear la respuesta si algún canal externo tarda
    for (const dest of destinatarios) {
      try {
        await notificacionService.despacharNotificacion({
          evento: 'EDP_SOLICITUD_MODIFICACION',
          canales: ['EMAIL', 'WHATSAPP'],
          destinatario: {
            nombre: dest.nombre,
            email: dest.email,
            telefono: dest.telefono
          },
          deepLink: {
            tipoApp: 'WEB',
            ruta: 'torre',
            params: {
              id_proyecto: id_proyecto,
              ...(id_edp ? { id_edp: Number(id_edp) } : {}),
              subtab: 'pendientes_edp',
              accion: 'caratula'
            }
          },
          emailData: {
            asunto: `[Solicitud Modificación EDP] ${codi} - ${cliente} (${nombreSolicitante})`,
            titulo: `Solicitud de Modificación en EDP`,
            subtitulo: `El usuario ${nombreSolicitante} (${rolSolicitante}) ha solicitado una modificación en el Estado de Pago de la orden ${codi}.`,
            contenido: `
              <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #f8fafc;">
                <div style="margin-bottom: 12px; font-size: 14px; line-height: 1.5;">
                  <strong style="color: #38bdf8; font-weight: 700; display: inline-block; min-width: 170px;">Orden de Trabajo:</strong>
                  <span style="color: #ffffff; font-weight: 600; font-family: monospace;">${codi}</span>
                </div>
                <div style="margin-bottom: 12px; font-size: 14px; line-height: 1.5;">
                  <strong style="color: #38bdf8; font-weight: 700; display: inline-block; min-width: 170px;">Cliente Mandante:</strong>
                  <span style="color: #ffffff; font-weight: 600;">${cliente}</span>
                </div>
                <div style="margin-bottom: 12px; font-size: 14px; line-height: 1.5;">
                  <strong style="color: #38bdf8; font-weight: 700; display: inline-block; min-width: 170px;">Solicitante:</strong>
                  <span style="color: #ffffff; font-weight: 600;">${nombreSolicitante} <span style="color: #94a3b8; font-weight: normal;">(${rolSolicitante})</span></span>
                </div>
                <div style="margin-bottom: 12px; font-size: 14px; line-height: 1.5;">
                  <strong style="color: #38bdf8; font-weight: 700; display: inline-block; min-width: 170px;">Tipo de Modificación:</strong>
                  <span style="color: #fbbf24; font-weight: 700; background: rgba(251, 191, 36, 0.15); padding: 2px 8px; border-radius: 4px; border: 1px solid rgba(251, 191, 36, 0.3);">${nuevaSolicitud.tipo_modificacion}</span>
                </div>
                <div style="margin-bottom: 12px; font-size: 14px; line-height: 1.5;">
                  <strong style="color: #38bdf8; font-weight: 700; display: inline-block; min-width: 170px;">Detalle / Justificación:</strong>
                  <div style="color: #f1f5f9; background: rgba(255, 255, 255, 0.05); padding: 8px 12px; border-radius: 6px; margin-top: 6px; border-left: 3px solid #38bdf8; font-size: 13.5px; line-height: 1.4;">${nuevaSolicitud.descripcion}</div>
                </div>
                ${nuevaSolicitud.monto_estimado ? `
                <div style="margin-bottom: 12px; font-size: 14px; line-height: 1.5;">
                  <strong style="color: #38bdf8; font-weight: 700; display: inline-block; min-width: 170px;">Monto Estimado:</strong>
                  <span style="color: #34d399; font-weight: 700; font-family: monospace; font-size: 15px;">$${Number(nuevaSolicitud.monto_estimado).toLocaleString('es-CL')}</span>
                </div>
                ` : ''}
                <p style="margin-top: 20px; color: #94a3b8; font-size: 13px; line-height: 1.5; border-top: 1px solid rgba(255, 255, 255, 0.1); padding-top: 15px;">
                  Haz clic en el botón inferior para abrir directamente la Carátula de EDP y gestionar los cambios requeridos.
                </p>
              </div>
            `,
            botonTexto: 'ABRIR CARÁTULA Y AJUSTAR EDP'
          },
          wspData: {
            mensaje: `🔔 *Grúas San Pablo — Solicitud de Modificación de EDP*\n\n` +
                     `📌 *OT:* ${codi} — ${cliente}\n` +
                     `👤 *Solicitante:* ${nombreSolicitante} (${rolSolicitante})\n` +
                     `🏷️ *Tipo:* ${nuevaSolicitud.tipo_modificacion}\n` +
                     `📝 *Detalle:* ${nuevaSolicitud.descripcion}\n` +
                     (nuevaSolicitud.monto_estimado ? `💰 *Monto Estimado:* $${Number(nuevaSolicitud.monto_estimado).toLocaleString('es-CL')}\n\n` : `\n`) +
                     `📲 *Gestionar en Torre de Control:*`
          }
        });
      } catch (eNotif) {
        console.warn(`[EDP_RFC] Error notificando a ${dest.email}:`, eNotif.message);
      }
    }

    res.status(200).json({
      success: true,
      message: 'Solicitud de modificación enviada exitosamente a Tesorería y Administración',
      solicitud: nuevaSolicitud,
      solicitudes: listaSolicitudes
    });
  } catch (error) {
    console.error('[EDP_RFC] Error al solicitar modificación:', error);
    res.status(500).json({ success: false, message: 'Error interno al procesar solicitud de modificación', error: error.message });
  }
};

// 8.2. Resolver / Aplicar / Descartar Solicitud de Modificación (Spec 59 / REQ-037)
exports.resolverSolicitudModificacionEDP = async (req, res) => {
  try {
    const { id_proyecto, id_solicitud, id_user, accion, comentario_resolucion } = req.body;
    if (!id_proyecto || !id_solicitud || !id_user || !accion) {
      return res.status(400).json({ success: false, message: 'id_proyecto, id_solicitud, id_user y accion son requeridos' });
    }

    const uRes = await db.query(`
      SELECT u.id_user, u.name_frst, u.apellido_pat, u.email, ur.id_rol, r.name_rol
      FROM tsec_users u
      LEFT JOIN tsec_user_roles ur ON u.id_user = ur.id_user
      LEFT JOIN tsec_roles r ON ur.id_rol = r.id_rol
      WHERE u.id_user = $1;
    `, [id_user]);

    if (uRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Usuario no encontrado' });
    }

    const usuario = uRes.rows[0];
    const email = (usuario.email || '').toLowerCase();
    const nombreCompleto = `${usuario.name_frst || ''} ${usuario.apellido_pat || ''}`.toLowerCase();
    const tieneRolAdmin = uRes.rows.some(r => Number(r.id_rol) === 1 || (r.name_rol || '').toUpperCase().includes('ADMIN'));
    const tieneRolConta = uRes.rows.some(r => Number(r.id_rol) === 33 || (r.name_rol || '').toUpperCase().includes('CONTA') || (r.name_rol || '').toUpperCase().includes('TESOR'));
    const esEmailAdmin = email.includes('sgajardo') || email.includes('admin');
    const esPamela = nombreCompleto.includes('pamela') || email.includes('pamela');

    if (!(tieneRolAdmin || tieneRolConta || esEmailAdmin || esPamela)) {
      return res.status(403).json({ success: false, message: 'Solo Tesorería o Administración pueden resolver solicitudes de modificación' });
    }

    const pRes = await db.query(`SELECT json_field FROM tpry_proyecto WHERE id_proyecto = $1`, [id_proyecto]);
    if (pRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Proyecto no encontrado' });
    }

    const jsonField = pRes.rows[0].json_field || {};
    const solicitudes = Array.isArray(jsonField.edp_solicitudes_ajuste) ? jsonField.edp_solicitudes_ajuste : [];
    const idx = solicitudes.findIndex(s => s.id_solicitud === id_solicitud);
    if (idx === -1) {
      return res.status(404).json({ success: false, message: 'Solicitud no encontrada en el proyecto' });
    }

    solicitudes[idx].estado = accion.toUpperCase(); // 'APLICADA' | 'DESCARTADA'
    solicitudes[idx].resuelto_por = `${usuario.name_frst || ''} ${usuario.apellido_pat || ''}`.trim();
    solicitudes[idx].fecha_resolucion = new Date().toISOString();
    solicitudes[idx].comentario_resolucion = comentario_resolucion || '';

    jsonField.edp_solicitudes_ajuste = solicitudes;

    await db.query(`UPDATE tpry_proyecto SET json_field = $1 WHERE id_proyecto = $2`, [JSON.stringify(jsonField), id_proyecto]);

    res.status(200).json({
      success: true,
      message: `Solicitud marcada como ${accion.toUpperCase()}`,
      solicitudes
    });
  } catch (error) {
    console.error('[EDP_RFC] Error al resolver solicitud:', error);
    res.status(500).json({ success: false, message: 'Error interno al resolver solicitud', error: error.message });
  }
};

// 9. Firma FES y Despacho Condicional del Comercial (Spec 57 / REQ-028)
exports.firmarComercialEdp = async (req, res) => {
  try {
    const {
      id_proyecto,
      id_user,
      pass_fes,
      es_pago_anticipado,
      observaciones
    } = req.body;

    if (!id_proyecto || !id_user || !pass_fes) {
      return res.status(400).json({ success: false, message: 'id_proyecto, id_user y pass_fes son requeridos' });
    }

    // 1. Validar usuario y PIN FES
    const uRes = await db.query(`
      SELECT id_user, name_frst, apellido_pat, email, rut, pass_hash_fes
      FROM tsec_users
      WHERE id_user = $1;
    `, [id_user]);

    if (uRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Usuario comercial no encontrado' });
    }

    const usuario = uRes.rows[0];
    if (!usuario.pass_hash_fes) {
      return res.status(400).json({ success: false, message: 'El usuario comercial no tiene PIN FES enrolado' });
    }

    if (String(pass_fes).trim().toLowerCase() !== String(usuario.pass_hash_fes).trim().toLowerCase()) {
      return res.status(401).json({ success: false, message: 'PIN de firma FES incorrecto' });
    }

    // 2. Obtener datos de la OT y Mandante
    const proyRes = await db.query(`
      SELECT p.*,
             COALESCE(c.razon_social, c.name_empresa, p.json_field->'crm_v1'->>'cliente_nombre', 'Cliente Mandante') AS cliente_nombre,
             COALESCE(c.rut_empresa, p.json_field->'crm_v1'->>'cliente_rut', '') AS cliente_rut,
             COALESCE(p.json_field->'crm_v1'->>'contacto_email', p.json_field->>'cliente_email', '') AS cliente_email
      FROM tpry_proyecto p
      LEFT JOIN tpar_empresas c ON p.id_empresa_cliente = c.id_empresa
      WHERE p.id_proyecto = $1;
    `, [id_proyecto]);

    if (proyRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Proyecto no encontrado' });
    }
    const proyecto = proyRes.rows[0];

    // 3. Generar código criptográfico FES
    const timestamp = Date.now().toString(36).toUpperCase();
    const codigoFes = `FES-EDP-${id_proyecto}-${usuario.id_user}-${timestamp}`;

    const firmaComercial = {
      id_user: usuario.id_user,
      nombre_firmante: `${usuario.name_frst || ''} ${usuario.apellido_pat || ''}`.trim(),
      rut_firmante: usuario.rut || '',
      email_firmante: usuario.email || '',
      codigo_fes: codigoFes,
      fecha_firma: new Date().toISOString(),
      observaciones: observaciones || 'Aprobado y emitido por Comercial',
      es_pago_anticipado: !!es_pago_anticipado,
      estado_despacho: es_pago_anticipado ? 'INTERNO_PAGO_PREVIO' : 'DESPACHADO_CLIENTE'
    };

    // 4. Guardar firma en tpry_proyecto.json_field.edp_firma_comercial
    await db.query(`
      UPDATE tpry_proyecto
      SET json_field = jsonb_set(
        COALESCE(json_field, '{}'::jsonb),
        '{edp_firma_comercial}',
        $1::jsonb,
        true
      )
      WHERE id_proyecto = $2;
    `, [JSON.stringify(firmaComercial), id_proyecto]);

    // 5. Bifurcación Condicional de Notificaciones
    const baseUrl = process.env.APP_BASE_URL || 'https://servidor.leanglobal.cl';
    const envPrefix = (process.env.APP_ENV === 'prod') ? '/lg-gsp-prod' : '/lg-gsp-dev';
    const edpPdfUrl = `${baseUrl}${envPrefix}/api/operaciones/edp/proyecto/${id_proyecto}/pdf`;

    const ccInstitucionales = [
      'omar.ghiselini@arriendosanpablo.cl',
      'mseguel@arriendosanpablo.cl',
      'logistica@arriendosanpablo.cl',
      'j.poncenavarrete@gmail.com'
    ];

    if (es_pago_anticipado) {
      // Mandante ya pagó: NO enviar cobro al cliente, sólo notificar internamente
      try {
        for (const ccEmail of ccInstitucionales) {
          notificacionService.despacharEmailSmtp({
            para: ccEmail,
            asunto: `[GSP] 📄 EDP Interno Emitido: ${proyecto.codi_proyecto} - ${proyecto.cliente_nombre} (Pago Previo)`,
            titulo: `Estado de Pago Interno: ${proyecto.codi_proyecto}`,
            subtitulo: `Servicio con Pago Previo / Contado — Visado por Comercial (${firmaComercial.nombre_firmante})`,
            contenido: `<p>El Ejecutivo Comercial <strong>${firmaComercial.nombre_firmante}</strong> ha firmado el Estado de Pago para el proyecto <strong>${proyecto.codi_proyecto}</strong>.</p>
            <div style="background:#064e3b15; border:1px solid #05966940; border-radius:8px; padding:12px; margin:12px 0; color:#a7f3d0;">
              🏦 <strong>Condición Contado / Pago Previo:</strong> El cliente ya efectuó el pago. Este EDP es para respaldo administrativo interno y Facturación DTE. No se emite cobro al mandante.
            </div>
            <ul>
              <li><strong>Mandante:</strong> ${proyecto.cliente_nombre}</li>
              <li><strong>Código FES:</strong> ${codigoFes}</li>
              <li><strong>Fecha Firma:</strong> ${new Date().toLocaleDateString('es-CL')}</li>
            </ul>`,
            botonTexto: 'VER DOSSIER EDP',
            botonUrl: edpPdfUrl
          }).catch(e => console.warn('[EDP Mail Interno]', e.message));
        }
      } catch (errM) {
        console.warn('[EDP] Error notificando EDP interno:', errM.message);
      }
    } else {
      // Condición Crédito: Se envía formalmente al Cliente Mandante con copia a GG, Contabilidad y Operaciones
      const emailCliente = proyecto.cliente_email;
      if (emailCliente) {
        try {
          notificacionService.despacharEmailSmtp({
            para: emailCliente,
            cc: ccInstitucionales.join(', '),
            asunto: `[Grúas San Pablo] Estado de Pago Oficial — Servicio ${proyecto.codi_proyecto}`,
            titulo: `Estado de Pago Oficial: ${proyecto.codi_proyecto}`,
            subtitulo: `Emitido y firmado por Comercial (${firmaComercial.nombre_firmante})`,
            contenido: `<p>Estimado Cliente Mandante (<strong>${proyecto.cliente_nombre}</strong>),</p>
            <p>Junto con saludar, adjuntamos la Carátula Oficial y Dossier de Estado de Pago correspondiente a los servicios de izaje prestados para la obra/faena <strong>${proyecto.nombre_proyecto || 'Faena en Terreno'}</strong>.</p>
            <div style="background:#1e293b; border:1px solid #475569; border-radius:8px; padding:12px; margin:12px 0; color:#e2e8f0;">
              📄 <strong>Firma Electrónica Simple (FES):</strong> Este documento ha sido certificado digitalmente por el Comercial bajo el código <code>${codigoFes}</code> respaldado con georreferenciación y firmas de terreno.
            </div>
            <p>Agradecemos tramitar la correspondiente Orden de Compra (OC / HES) o visto bueno para la emisión de la Factura DTE.</p>`,
            botonTexto: 'DESCARGAR DOSSIER EDP OFICIAL',
            botonUrl: edpPdfUrl
          }).catch(e => console.warn('[EDP Mail Cliente]', e.message));
        } catch (errC) {
          console.warn('[EDP] Error despachando correo al mandante:', errC.message);
        }
      }
    }

    res.status(200).json({
      success: true,
      message: es_pago_anticipado 
        ? 'EDP visado exitosamente como expediente interno (Pago Previo).' 
        : 'EDP firmado y despachado exitosamente al cliente con copia institucional.',
      codigo_fes: codigoFes,
      firma: firmaComercial
    });
  } catch (error) {
    console.error('[EDP_FIRMA_COMERCIAL] Error:', error);
    res.status(500).json({ success: false, message: 'Error al firmar y despachar EDP', error: error.message });
  }
};

// 9.B Circuito de 2 Hitos / Firmas FES del Estado de Pago 100% Relacional (SPEC-127 / SPEC-141)
exports.firmarPasoEdp = async (req, res) => {
  try {
    const {
      id_proyecto,
      id_user,
      paso, // 1: Control de Gestión (Yiara), 2: Contabilidad y Facturación (Maritza Seguel)
      accion = 'FIRMAR', // 'FIRMAR' | 'DEVOLVER'
      pass_fes,
      observaciones,
      monto_edp_neto,
      enviar_copia_cliente,
      email_cliente_copia,
      forzar_cierre_edp = false
    } = req.body;

    const authUser = await resolverUsuarioSolicitantePdf(req, db);
    const effectiveUserId = authUser?.id_user ? Number(authUser.id_user) : (id_user ? Number(id_user) : null);

    if (!id_proyecto || !effectiveUserId || !paso) {
      return res.status(400).json({ success: false, message: 'id_proyecto, id_user y paso son requeridos' });
    }

    const pasoNum = Number(paso);
    if (![1, 2, 3].includes(pasoNum)) {
      return res.status(400).json({ success: false, message: 'Paso inválido. Debe ser 1 (Control de Gestión) o 2 (Contabilidad y Facturación).' });
    }

    // 1. Obtener usuario firmante / ejecutor (sin permitir suplantación si viene JWT válido)
    const uRes = await db.query(`
      SELECT u.id_user, u.name_frst, u.apellido_pat, u.email, u.rut, u.pass_hash_fes,
             ur.id_rol, r.name_rol
      FROM tsec_users u
      LEFT JOIN tsec_user_roles ur ON u.id_user = ur.id_user
      LEFT JOIN tsec_roles r ON ur.id_rol = r.id_rol AND (r.activo IS NULL OR r.activo = true)
      WHERE u.id_user = $1;
    `, [effectiveUserId]);

    if (uRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Usuario no encontrado' });
    }
    const usuario = uRes.rows[0];
    const nombreUsuario = `${usuario.name_frst || ''} ${usuario.apellido_pat || ''}`.trim() || usuario.email;
    const rolesIds = authUser?.rolesIds?.length
      ? authUser.rolesIds
      : [...new Set(uRes.rows.map(x => Number(x.id_rol)).filter(Boolean))];
    const rolesNames = authUser?.rolesNames?.length
      ? authUser.rolesNames
      : [...new Set(uRes.rows.map(x => String(x.name_rol || '').toUpperCase()).filter(Boolean))];
    const userCtx = {
      id_user: Number(usuario.id_user),
      email: String(usuario.email || '').trim().toLowerCase(),
      rolesIds,
      rolesNames
    };

    // Compuerta SoD Fail-Closed (INV-EDP-20): Hito 2 / Devolución exclusivo de Jefatura Contabilidad o Administración
    if ((pasoNum === 2 || pasoNum === 3 || accion === 'DEVOLVER') && !esUsuarioAprobadorContabilidad(userCtx)) {
      return res.status(403).json({
        success: false,
        code: 'SEGREGACION_FUNCIONES_CONTA',
        message: 'Segregación de Funciones: Su usuario está habilitado para la gestión de Facturas DTE, pero la Aprobación Formal FES o Devolución de Contabilidad corresponde exclusivamente a Jefatura de Contabilidad (Maritza Seguel) o Administración.'
      });
    }

    // Si la acción es FIRMAR, validar PIN FES
    if (accion !== 'DEVOLVER') {
      if (!pass_fes) {
        return res.status(400).json({ success: false, message: 'El PIN FES es obligatorio para firmar el Estado de Pago' });
      }
      if (!usuario.pass_hash_fes) {
        return res.status(400).json({ success: false, message: 'El usuario no tiene PIN FES enrolado' });
      }
      if (String(pass_fes).trim().toLowerCase() !== String(usuario.pass_hash_fes).trim().toLowerCase()) {
        return res.status(401).json({ success: false, message: 'PIN de firma FES incorrecto' });
      }
    } else {
      if (!observaciones || !String(observaciones).trim()) {
        return res.status(400).json({ success: false, message: 'Debe indicar las observaciones para devolver el EDP a Control de Gestión' });
      }
    }

    // 2. Obtener proyecto y datos del cliente / responsable comercial
    const proyRes = await db.query(`
      SELECT p.*,
             COALESCE(c.razon_social, c.name_empresa, p.json_field->'crm_v1'->>'cliente_nombre', 'Cliente Mandante') AS cliente_nombre,
             COALESCE(c.rut_empresa, p.json_field->'crm_v1'->>'cliente_rut', '') AS cliente_rut,
             COALESCE(p.json_field->'crm_v1'->>'contacto_email', p.json_field->>'cliente_email', '') AS cliente_email,
             u_crea.email AS creador_email,
             COALESCE(u_crea.name_frst || ' ' || u_crea.apellido_pat, '') AS creador_nombre,
             u_jefe.email AS jefe_email,
             COALESCE(u_jefe.name_frst || ' ' || u_jefe.apellido_pat, '') AS jefe_nombre
      FROM tpry_proyecto p
      LEFT JOIN tpar_empresas c ON p.id_empresa_cliente = c.id_empresa
      LEFT JOIN tsec_users u_crea ON p.id_usuario_creacion = u_crea.id_user
      LEFT JOIN tsec_users u_jefe ON p.id_usuario_jefe_proyecto = u_jefe.id_user
      WHERE p.id_proyecto = $1;
    `, [id_proyecto]);

    if (proyRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Proyecto no encontrado' });
    }
    const proyecto = proyRes.rows[0];
    const jf = typeof proyecto.json_field === 'string' ? JSON.parse(proyecto.json_field || '{}') : (proyecto.json_field || {});
    const crmV1 = jf.crm_v1 || {};

    // 3. Resolver dinámicamente correos institucionales desde tsec_users
    const idComercialRef = Number(crmV1.id_ejecutivo_comercial || proyecto.id_usuario_creacion || proyecto.id_usuario_jefe_proyecto || 0);
    const destDbRes = await db.query(`
      SELECT id_user, name_frst, apellido_pat, email
      FROM tsec_users
      WHERE id_user IN (2, 3, 17, 61, 65, 88, $1)
         OR email ILIKE 'mseguel@%'
         OR email ILIKE 'omar.ghiselini@%'
         OR email ILIKE 'jponce@%'
         OR email ILIKE 'logistica@%'
         OR email ILIKE 'controlflota@%'
         OR email ILIKE 'crain@%';
    `, [idComercialRef]);

    const findEmailByUser = (targetId, emailPrefix, fallbackEmail) => {
      const byId = destDbRes.rows.find(r => Number(r.id_user) === Number(targetId) && r.email && r.email.includes('@'));
      if (byId) return String(byId.email).trim().toLowerCase();
      if (emailPrefix) {
        const byMail = destDbRes.rows.find(r => String(r.email || '').toLowerCase().startsWith(emailPrefix.toLowerCase()));
        if (byMail) return String(byMail.email).trim().toLowerCase();
      }
      return fallbackEmail;
    };

    const emailMaritza = findEmailByUser(61, 'mseguel@', 'mseguel@arriendosanpablo.cl');
    const emailOmar = findEmailByUser(2, 'omar.ghiselini@', 'omar.ghiselini@arriendosanpablo.cl');
    const emailJonathan = findEmailByUser(17, 'logistica@', 'logistica@arriendosanpablo.cl');
    const emailJorge = findEmailByUser(3, 'jponce@', 'jponce@arriendosanpablo.cl');
    const emailYiara = findEmailByUser(65, 'controlflota@', 'controlflota@arriendosanpablo.cl');
    const emailCatalina = findEmailByUser(88, 'crain@', 'crain@arriendosanpablo.cl');

    const rowComercial = idComercialRef > 0 ? destDbRes.rows.find(r => Number(r.id_user) === idComercialRef && r.email) : null;
    const emailComercialResp = String(
      crmV1.vendedor_email ||
      rowComercial?.email ||
      proyecto.creador_email ||
      proyecto.jefe_email ||
      emailOmar
    ).trim().toLowerCase();
    const nombreComercialResp = crmV1.vendedor_nombre ||
      (rowComercial ? `${rowComercial.name_frst || ''} ${rowComercial.apellido_pat || ''}`.trim() : '') ||
      proyecto.creador_nombre?.trim() ||
      'Ejecutivo Comercial';

    // Evaluar condición de OC / HES y disponibilidad actual de OC
    const requiereOc = Boolean(crmV1.requiere_oc_hes ?? jf.datos_generales?.requiere_oc_hes ?? false);
    const ordenesCompra = Array.isArray(jf.ordenes_compra)
      ? jf.ordenes_compra
      : (Array.isArray(crmV1.ordenes_compra) ? crmV1.ordenes_compra : []);
    const tieneOc = ordenesCompra.length > 0 || Boolean(jf.oc_v1?.numero_oc);

    // 4. Resolver EDP objetivo en tedp_estado_pago (SPEC-141)
    let targetEdp = null;
    if (req.body.id_edp) {
      const edpTargetRes = await db.query(
        'SELECT * FROM tedp_estado_pago WHERE id_edp = $1',
        [Number(req.body.id_edp)]
      );
      if (edpTargetRes.rows.length === 0) {
        return res.status(404).json({ success: false, message: 'Estado de Pago no encontrado.' });
      }
      targetEdp = edpTargetRes.rows[0];
      if (targetEdp.estado_edp === 'ANULADO') {
        return res.status(400).json({ success: false, message: 'No se puede operar sobre un Estado de Pago anulado.' });
      }
    } else {
      const edpActivoRes = await db.query(
        `SELECT * FROM tedp_estado_pago
         WHERE id_proyecto = $1 AND COALESCE(estado_edp, '') != 'ANULADO'
         ORDER BY
           CASE WHEN COALESCE(naturaleza_edp, 'DE_COBRO') = 'DE_COBRO' AND estado_edp IN ('BORRADOR', 'OBSERVADO_CONTABILIDAD', 'EN_CONTABILIDAD', 'FACTURACION_PARCIAL') THEN 0
                WHEN COALESCE(naturaleza_edp, 'DE_COBRO') = 'DE_COBRO' THEN 1
                ELSE 2 END ASC,
           correlativo_edp DESC,
           id_edp DESC
         LIMIT 1`,
        [id_proyecto]
      );
      if (edpActivoRes.rows.length > 0) {
        targetEdp = edpActivoRes.rows[0];
      } else {
        // Auto-materializar EDP-01 relacional si la OT no tenía corte formal previo
        const corrRes = await db.query(
          `SELECT COALESCE(MAX(correlativo_edp), 0) + 1 AS next_corr
           FROM tedp_estado_pago
           WHERE id_proyecto = $1
             AND COALESCE(naturaleza_edp, 'DE_COBRO') = 'DE_COBRO'
             AND COALESCE(estado_edp, '') != 'ANULADO'`,
          [id_proyecto]
        );
        const nextCorr = Number(corrRes.rows[0]?.next_corr || 1);
        const numEdp = `EDP-${String(id_proyecto).padStart(3, '0')}-${String(nextCorr).padStart(2, '0')}`;

        const repDisponibles = await db.query(
          `SELECT id_reporte_avance, fecha_reporte, horas_operadas, horas_facturables, horas_sobretiempo
           FROM tedp_reporte_avance
           WHERE id_proyecto = $1
             AND id_edp IS NULL
             AND COALESCE(estado_reporte, '') != 'ANULADO'
             AND COALESCE(es_reporte_interno, false) = false
             AND NOT (COALESCE(estado_reporte, '') = 'CERRADO_POR_DEFECTO' AND COALESCE(horas_facturables, 0) <= 0)
           ORDER BY fecha_reporte ASC`,
          [id_proyecto]
        );
        const repIds = repDisponibles.rows.map(r => r.id_reporte_avance);
        const fIniAuto = repDisponibles.rows[0]?.fecha_reporte || new Date().toISOString().slice(0, 10);
        const fFinAuto = repDisponibles.rows[repDisponibles.rows.length - 1]?.fecha_reporte || fIniAuto;

        const autoLiq = await calcularLiquidacionProyecto(id_proyecto, db, {
          reportesIdsSeleccionados: repIds,
          modoEdp: 'CIERRE_MENSUAL',
          naturalezaEdp: 'DE_COBRO'
        });
        const autoResFin = autoLiq.resumen_financiero || {};
        const autoNeto = Number(autoResFin.monto_neto ?? autoLiq.monto_neto ?? 0);
        const autoSub = Number(autoResFin.subtotal_base ?? autoLiq.subtotal_base ?? autoNeto);
        const autoIva = Number(autoResFin.monto_iva ?? autoLiq.monto_iva ?? Math.round(autoNeto * 0.19));
        const autoTotal = Number(autoResFin.monto_total ?? autoLiq.monto_total ?? (autoNeto + autoIva));

        const incluirAnexosAuto = req.body.incluir_anexos_dossier !== undefined
          ? parseBoolStrict(req.body.incluir_anexos_dossier, true)
          : (req.body.excluir_anexos !== undefined ? !parseBoolStrict(req.body.excluir_anexos, false) : true);

        let insEdp;
        try {
          insEdp = await db.query(`
            INSERT INTO tedp_estado_pago (
              id_proyecto, numero_edp, correlativo_edp, tipo_emision, naturaleza_edp, cerrar_ot_al_facturar,
              fecha_emision, fecha_corte_inicio, fecha_corte_fin,
              monto_subtotal_base, monto_neto, monto_iva, monto_total,
              dias_liquidados, estado_edp, paso_actual,
              edps_anteriores_json, snapshot_conciliacion_json, flujo_fes_json, incluir_anexos_dossier
            ) VALUES (
              $1, $2, $3, 'CIERRE_MENSUAL', 'DE_COBRO', false,
              CURRENT_DATE, $4, $5,
              $6, $7, $8, $9,
              $10, 'BORRADOR', 1,
              NULL, NULL, NULL, $11
            ) RETURNING *;
          `, [id_proyecto, numEdp, nextCorr, fIniAuto, fFinAuto, autoSub, autoNeto, autoIva, autoTotal, repIds.length, incluirAnexosAuto]);
        } catch (errAuto) {
          if (String(errAuto.message || '').includes('incluir_anexos_dossier')) {
            insEdp = await db.query(`
              INSERT INTO tedp_estado_pago (
                id_proyecto, numero_edp, correlativo_edp, tipo_emision, naturaleza_edp, cerrar_ot_al_facturar,
                fecha_emision, fecha_corte_inicio, fecha_corte_fin,
                monto_subtotal_base, monto_neto, monto_iva, monto_total,
                dias_liquidados, estado_edp, paso_actual,
                edps_anteriores_json, snapshot_conciliacion_json, flujo_fes_json
              ) VALUES (
                $1, $2, $3, 'CIERRE_MENSUAL', 'DE_COBRO', false,
                CURRENT_DATE, $4, $5,
                $6, $7, $8, $9,
                $10, 'BORRADOR', 1,
                NULL, NULL, NULL
              ) RETURNING *;
            `, [id_proyecto, numEdp, nextCorr, fIniAuto, fFinAuto, autoSub, autoNeto, autoIva, autoTotal, repIds.length]);
          } else {
            throw errAuto;
          }
        }
        targetEdp = insEdp.rows[0];

        if (repIds.length > 0) {
          for (const r of repDisponibles.rows) {
            await db.query(`
              INSERT INTO tedp_estado_pago_reporte (
                id_edp, id_reporte_avance, horas_operadas_snap, horas_facturables_snap, horas_sobretiempo_snap
              ) VALUES ($1, $2, $3, $4, $5)
              ON CONFLICT (id_edp, id_reporte_avance) DO NOTHING;
            `, [targetEdp.id_edp, r.id_reporte_avance, Number(r.horas_operadas || 0), Number(r.horas_facturables || 0), Number(r.horas_sobretiempo || 0)]);
          }
          await db.query(
            'UPDATE tedp_reporte_avance SET id_edp = $1 WHERE id_reporte_avance = ANY($2::bigint[])',
            [targetEdp.id_edp, repIds]
          );
        }

        const autoLineas = Array.isArray(autoLiq.detalles_pdf) && autoLiq.detalles_pdf.length > 0
          ? autoLiq.detalles_pdf
          : (autoLiq.lineas_conciliadas || []);
        let ordAuto = 1;
        for (const it of autoLineas) {
          await db.query(
            `INSERT INTO tedp_estado_pago_detalle (
              id_edp, orden_linea, tipo_item, id_equipo, concepto, subtitulo, unidad_cobro, cantidad, precio_unitario, monto_subtotal, subtotal_manual
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11);`,
            [
              targetEdp.id_edp,
              ordAuto++,
              String(it.tipo_item || it.tipo || 'EQUIPO').slice(0, 40),
              it.id_equipo ? Number(it.id_equipo) : null,
              String(it.concepto || it.descripcion || 'Servicio de Izaje').slice(0, 255),
              it.subtitulo ? String(it.subtitulo) : null,
              normalizarUnidadCobroDb20(it.unidad_cobro || it.unidad || 'Horas'),
              extraerCantidadLineaDetalle(it),
              parseNumStrict(it.precio_unitario ?? it.valorUnitario) ?? 0,
              Math.round(Number(it.monto_subtotal || 0)),
              Boolean(it.subtotal_manual)
            ]
          );
        }
      }
    }

    const esInformativo = String(targetEdp.naturaleza_edp || 'DE_COBRO').toUpperCase() === 'INFORMATIVO';

    // Candado SPEC-141 INV-EDP-2: Un EDP Informativo NO es facturable ni pasa a Contabilidad
    if (esInformativo && (pasoNum >= 2 || accion === 'DEVOLVER')) {
      return res.status(400).json({
        success: false,
        message: 'Un EDP Informativo no es facturable ni pasa a Contabilidad'
      });
    }

    // Compuerta Hito 1 Previo (INV-EDP-20): Contabilidad solo aprueba o devuelve si existe firma Hito 1
    if ((pasoNum === 2 || pasoNum === 3 || accion === 'DEVOLVER') && !Boolean(targetEdp.id_user_firma_1 || targetEdp.firma_1_analista)) {
      return res.status(409).json({
        success: false,
        code: 'FALTA_FIRMA_HITO_1',
        message: 'El Estado de Pago debe contar primero con la firma FES de Control de Gestión (Hito 1) antes de ser aprobado o devuelto por Contabilidad.'
      });
    }

    const timestamp = Date.now().toString(36).toUpperCase();
    const codigoFes = `FES-EDP-P${pasoNum}-${targetEdp.id_edp}-${usuario.id_user}-${timestamp}`;
    const ahoraIso = new Date().toISOString();

    const { BASE_URL_WEB } = notificacionService.getBaseUrls();
    const edpPdfUrl = `${BASE_URL_WEB}/api/operaciones/edp/${targetEdp.id_edp}/pdf`;
    const deepLinkContabilidadUrl = notificacionService.construirDeepLink({
      tipoApp: 'WEB',
      ruta: 'torre',
      params: { view: 'contabilidad', id_proyecto, id_edp: targetEdp.id_edp, accion: 'caratula' }
    });
    const deepLinkPmoAnalistaUrl = notificacionService.construirDeepLink({
      tipoApp: 'WEB',
      ruta: 'torre',
      params: { view: 'pmo', id_proyecto, id_edp: targetEdp.id_edp, accion: 'caratula' }
    });

    // CASO DEVOLUCIÓN (DE_COBRO: Contabilidad devuelve a Control de Gestión con observaciones)
    if (accion === 'DEVOLVER') {
      const cntDteDevRes = await db.query(
        'SELECT COUNT(*)::int AS cnt FROM tedp_factura_dte WHERE id_edp = $1',
        [targetEdp.id_edp]
      );
      if (Number(cntDteDevRes.rows[0]?.cnt || 0) > 0) {
        return res.status(409).json({
          success: false,
          code: 'EDP_CON_FACTURAS_ACTIVAS',
          message: 'Debe desvincular primero la(s) Factura(s) DTE cargadas antes de devolver el EDP a Control de Gestión.'
        });
      }

      let emailFirmantePrevio = null;
      if (targetEdp.id_user_firma_1) {
        const uPrev = await db.query('SELECT email FROM tsec_users WHERE id_user = $1', [targetEdp.id_user_firma_1]);
        emailFirmantePrevio = uPrev.rows[0]?.email || null;
      } else if (targetEdp.firma_1_analista?.email_firmante) {
        emailFirmantePrevio = targetEdp.firma_1_analista.email_firmante;
      }

      const motivoLimpio = String(observaciones).trim();
      await db.query(
        `UPDATE tedp_estado_pago
         SET estado_edp = 'OBSERVADO_CONTABILIDAD',
             paso_actual = 1,
             id_user_devolucion = $1,
             fecha_devolucion = NOW(),
             motivo_devolucion = $2,
             id_user_firma_1 = NULL,
             fecha_firma_1 = NULL,
             codigo_fes_1 = NULL,
             obs_firma_1 = NULL,
             firma_1_analista = NULL,
             id_user_firma_2 = NULL,
             fecha_firma_2 = NULL,
             codigo_fes_2 = NULL,
             obs_firma_2 = NULL,
             firma_2_contabilidad = NULL,
             id_doc_pdf_edp = NULL,
             snapshot_conciliacion_json = NULL,
             flujo_fes_json = NULL
         WHERE id_edp = $3`,
        [usuario.id_user, motivoLimpio, targetEdp.id_edp]
      );

      const edpRefrescado = await obtenerEdpConFirmantesPorId(db, targetEdp.id_edp);
      const flujoRelacional = reconstruirFlujoEdpRelacional(edpRefrescado, { requiereOc, tieneOc });

      const paraDevolucionSet = new Set([emailYiara]);
      if (emailFirmantePrevio && emailFirmantePrevio.includes('@')) {
        paraDevolucionSet.add(String(emailFirmantePrevio).trim().toLowerCase());
      }
      const ccDevolucionList = [emailMaritza, emailJonathan, emailJorge]
        .filter(Boolean)
        .filter((em, i, arr) => arr.indexOf(em) === i && !paraDevolucionSet.has(em));

      notificacionService.despacharEmailSmtp({
        para: Array.from(paraDevolucionSet),
        cc: ccDevolucionList,
        asunto: `[GSP] ⚠️ EDP ${targetEdp.numero_edp} Devuelto con Observaciones por Contabilidad: ${proyecto.codi_proyecto} — ${proyecto.cliente_nombre}`,
        titulo: `EDP Observado por Contabilidad: ${targetEdp.numero_edp} (${proyecto.codi_proyecto})`,
        subtitulo: `Devuelto por ${nombreUsuario} para corrección y re-firma en Control de Gestión`,
        contenido: `<p>El área de <strong>Contabilidad (${nombreUsuario})</strong> ha revisado el Estado de Pago <strong>${targetEdp.numero_edp}</strong> del servicio <strong>${proyecto.codi_proyecto}</strong> (Cliente: <strong>${proyecto.cliente_nombre}</strong>) y lo ha devuelto a <strong>Control de Gestión</strong> con la siguiente observación:</p>
        <div style="background:#450a0a; border:1px solid #dc2626; border-radius:8px; padding:14px; margin:14px 0; color:#fecaca;">
          <strong>📝 Observación de Contabilidad:</strong><br/>
          ${motivoLimpio}
        </div>
        <p>Por favor abra directamente el Estado de Pago desde el botón inferior, ajuste los antecedentes observados y vuelva a emitir la firma FES de Control de Gestión.</p>`,
        botonTexto: 'ABRIR EDP OBSERVADO PARA CORREGIR',
        botonUrl: deepLinkPmoAnalistaUrl
      }).catch(e => console.warn('[EDP Mail Devolución]', e.message));

      return res.status(200).json({
        success: true,
        message: `EDP ${targetEdp.numero_edp} devuelto a Control de Gestión con observaciones.`,
        edp_flujo_v1: flujoRelacional
      });
    }

    // CASO FIRMA FES PASO 1 (Control de Gestión)
    if (pasoNum === 1) {
      if (esEdpSelladoFes(targetEdp)) {
        return res.status(409).json({
          success: false,
          code: 'EDP_FIRMADO_INMUTABLE',
          message: `El EDP ${targetEdp.numero_edp} ya cuenta con Firma FES Hito 1 y es inmutable. Para modificarlo debe ser devuelto por Contabilidad o reversado.`
        });
      }

      const obsPaso1 = observaciones
        ? String(observaciones).trim()
        : (esInformativo
            ? 'Estado de Avance Informativo visado por Control de Gestión'
            : 'Validado y firmado en Paso 1 (Control de Gestión)');

      const enviarCopiaCli = Boolean(enviar_copia_cliente !== false && enviar_copia_cliente !== 'false');
      const emailCliDestino = String(email_cliente_copia || proyecto.cliente_email || '').trim().toLowerCase();
      const copiaClienteValida = enviarCopiaCli && Boolean(emailCliDestino && emailCliDestino.includes('@'));

      const selloHito1 = await congelarYSellarHito1({
        targetEdp,
        id_proyecto,
        usuario,
        codigoFes,
        obsPaso1,
        esInformativo,
        requiereOc,
        tieneOc,
        dbConn: db
      });

      const montoNetoMostrar = Number(monto_edp_neto !== undefined ? monto_edp_neto : (selloHito1.totalNetoFinal || targetEdp.monto_neto)) || 0;
      const montoEdpFmt = montoNetoMostrar > 0
        ? `$${Math.round(montoNetoMostrar).toLocaleString('es-CL')} + IVA`
        : 'Según liquidación en PDF adjunto';

      if (esInformativo) {
        // MODO INFORMATIVO: se mantiene en EMITIDO_INFORMATIVO (paso_actual = 1), SIN derivar ni notificar a Contabilidad
        await db.query(
          `UPDATE tedp_estado_pago
           SET estado_edp = 'EMITIDO_INFORMATIVO',
               paso_actual = 1,
               id_user_firma_1 = $1,
               fecha_firma_1 = NOW(),
               codigo_fes_1 = $2,
               obs_firma_1 = $3,
               copia_cliente_enviada = $4,
               email_cliente_copia = $5,
               fecha_envio_cliente = CASE WHEN $4 THEN NOW() ELSE fecha_envio_cliente END,
               id_user_envio_cliente = CASE WHEN $4 THEN $1 ELSE id_user_envio_cliente END,
               id_user_devolucion = NULL,
               fecha_devolucion = NULL,
               motivo_devolucion = NULL,
               firma_1_analista = NULL,
               flujo_fes_json = NULL,
               snapshot_conciliacion_json = $7::jsonb,
               id_doc_pdf_edp = $8,
               monto_subtotal_base = CASE WHEN COALESCE(monto_neto, 0) = 0 THEN $9 ELSE monto_subtotal_base END,
               monto_neto = CASE WHEN COALESCE(monto_neto, 0) = 0 THEN $10 ELSE monto_neto END,
               monto_iva = CASE WHEN COALESCE(monto_neto, 0) = 0 THEN $11 ELSE monto_iva END,
               monto_total = CASE WHEN COALESCE(monto_neto, 0) = 0 THEN $12 ELSE monto_total END
           WHERE id_edp = $6`,
          [
            usuario.id_user,
            codigoFes,
            obsPaso1,
            copiaClienteValida,
            copiaClienteValida ? emailCliDestino : null,
            targetEdp.id_edp,
            JSON.stringify(selloHito1.snapshotJson),
            selloHito1.idDocPdf,
            selloHito1.subtotalBase,
            selloHito1.totalNetoFinal,
            selloHito1.totalIvaFinal,
            selloHito1.totalBrutoFinal
          ]
        );

        const edpRefrescado = await obtenerEdpConFirmantesPorId(db, targetEdp.id_edp);
        const flujoRelacional = reconstruirFlujoEdpRelacional(edpRefrescado, { requiereOc, tieneOc });

        if (copiaClienteValida) {
          notificacionService.despacharEmailSmtp({
            para: emailCliDestino,
            cc: [emailComercialResp, emailYiara].filter(em => em && em.includes('@') && em !== emailCliDestino),
            asunto: `[Grúas San Pablo] Estado de Avance Informativo ${targetEdp.numero_edp} — ${proyecto.codi_proyecto} (${proyecto.cliente_nombre})`,
            titulo: `Estado de Avance Informativo: ${targetEdp.numero_edp}`,
            subtitulo: `OT ${proyecto.codi_proyecto} — Documento de Control Operacional (No constituye cobro)`,
            contenido: `<p>Estimado Cliente Mandante (<strong>${proyecto.cliente_nombre}</strong>):</p>
            <p>Adjuntamos el enlace de descarga del <strong>Estado de Avance Informativo (${targetEdp.numero_edp})</strong> correspondiente a las jornadas operativas registradas en la Orden de Trabajo <strong>${proyecto.codi_proyecto}</strong>.</p>
            <div style="background:#0f172a; border:1px solid #0284c7; border-radius:8px; padding:14px; margin:14px 0; color:#e2e8f0;">
              <p style="margin:4px 0; color:#7dd3fc;"><strong>Naturaleza:</strong> INFORMATIVO (Control de avance de obra — No constituye cobro ni factura DTE)</p>
              <p style="margin:4px 0;"><strong>Cliente Mandante:</strong> ${proyecto.cliente_nombre}</p>
              <p style="margin:4px 0;"><strong>Obra / Faena:</strong> ${crmV1.obra_nombre || proyecto.nombre_proyecto || 'Faena'}</p>
              <p style="margin:4px 0;"><strong>Valorización Referencial Período:</strong> <span style="color:#fbbf24; font-weight:bold;">${montoEdpFmt}</span></p>
              <p style="margin:4px 0;"><strong>Código FES de Certificación:</strong> <code>${codigoFes}</code></p>
            </div>`,
            botonTexto: 'VER / DESCARGAR AVANCE INFORMATIVO (PDF)',
            botonUrl: edpPdfUrl
          }).catch(e => console.warn('[EDP Informativo Mail Cliente Error]', e.message));
        }

        return res.status(200).json({
          success: true,
          message: copiaClienteValida
            ? `EDP Informativo ${targetEdp.numero_edp} firmado con FES y enviado al cliente (${emailCliDestino}). No pasa a Contabilidad.`
            : `EDP Informativo ${targetEdp.numero_edp} firmado con FES como respaldo referencial. No pasa a Contabilidad.`,
          codigo_fes: codigoFes,
          edp_flujo_v1: flujoRelacional
        });
      }

      // MODO DE_COBRO: Pasa a EN_CONTABILIDAD (paso_actual = 2)
      await db.query(
        `UPDATE tedp_estado_pago
         SET estado_edp = 'EN_CONTABILIDAD',
             paso_actual = 2,
             id_user_firma_1 = $1,
             fecha_firma_1 = NOW(),
             codigo_fes_1 = $2,
             obs_firma_1 = $3,
             copia_cliente_enviada = $4,
             email_cliente_copia = $5,
             fecha_envio_cliente = CASE WHEN $4 THEN NOW() ELSE fecha_envio_cliente END,
             id_user_envio_cliente = CASE WHEN $4 THEN $1 ELSE id_user_envio_cliente END,
             id_user_devolucion = NULL,
             fecha_devolucion = NULL,
             motivo_devolucion = NULL,
             firma_1_analista = NULL,
             flujo_fes_json = NULL,
             snapshot_conciliacion_json = $7::jsonb,
             id_doc_pdf_edp = $8,
             monto_subtotal_base = CASE WHEN COALESCE(monto_neto, 0) = 0 THEN $9 ELSE monto_subtotal_base END,
             monto_neto = CASE WHEN COALESCE(monto_neto, 0) = 0 THEN $10 ELSE monto_neto END,
             monto_iva = CASE WHEN COALESCE(monto_neto, 0) = 0 THEN $11 ELSE monto_iva END,
             monto_total = CASE WHEN COALESCE(monto_neto, 0) = 0 THEN $12 ELSE monto_total END
         WHERE id_edp = $6`,
        [
          usuario.id_user,
          codigoFes,
          obsPaso1,
          copiaClienteValida,
          copiaClienteValida ? emailCliDestino : null,
          targetEdp.id_edp,
          JSON.stringify(selloHito1.snapshotJson),
          selloHito1.idDocPdf,
          selloHito1.subtotalBase,
          selloHito1.totalNetoFinal,
          selloHito1.totalIvaFinal,
          selloHito1.totalBrutoFinal
        ]
      );

      const edpRefrescado = await obtenerEdpConFirmantesPorId(db, targetEdp.id_edp);
      const flujoRelacional = reconstruirFlujoEdpRelacional(edpRefrescado, { requiereOc, tieneOc });

      const badgeOcHtml = !requiereOc
        ? `<span style="background:#065f46; color:#a7f3d0; padding:4px 8px; border-radius:4px; font-weight:bold;">NO REQUIERE OC (Facturación Directa Habilitada)</span>`
        : (tieneOc
          ? `<span style="background:#065f46; color:#a7f3d0; padding:4px 8px; border-radius:4px; font-weight:bold;">REQUIERE OC — OC YA CARGADA (#${jf.oc_v1?.numero_oc || ordenesCompra[0]?.numero_oc})</span>`
          : `<span style="background:#78350f; color:#fde68a; padding:4px 8px; border-radius:4px; font-weight:bold;">REQUIERE OC — PENDIENTE RECEPCIÓN DE OC DEL CLIENTE</span>`);

      // 1. Despacho Oficial a Contabilidad e Interesados Internos
      const paraPaso1 = [emailMaritza, emailComercialResp, emailOmar, emailJonathan, emailJorge]
        .filter(em => em && em.includes('@'))
        .map(em => em.trim().toLowerCase())
        .filter((em, idx, arr) => arr.indexOf(em) === idx);

      const emailFirmantePaso1 = (usuario.email && usuario.email.includes('@'))
        ? String(usuario.email).trim().toLowerCase()
        : emailYiara;
      const ccPaso1 = [emailYiara, emailFirmantePaso1]
        .filter(em => em && em.includes('@'))
        .map(em => em.trim().toLowerCase())
        .filter((em, idx, arr) => arr.indexOf(em) === idx && !paraPaso1.includes(em));

      notificacionService.despacharEmailSmtp({
        para: paraPaso1,
        cc: ccPaso1,
        asunto: `[GSP] 📑 EDP Firmado ${targetEdp.numero_edp} (${proyecto.codi_proyecto}) — En Contabilidad para Facturación Laudus (${proyecto.cliente_nombre})`,
        titulo: `Estado de Pago Firmado: ${targetEdp.numero_edp} (${proyecto.codi_proyecto})`,
        subtitulo: `Emitido por ${nombreUsuario} (Control de Gestión) — Etapa Actual: Contabilidad (Maritza Seguel)`,
        contenido: `<p><strong>Control de Gestión (${nombreUsuario})</strong> ha validado los Reports Diarios y ha firmado el <strong>Estado de Pago ${targetEdp.numero_edp}</strong> del servicio <strong>${proyecto.codi_proyecto}</strong> con código FES <code>${codigoFes}</code>, quedando en etapa de <strong>Contabilidad (Maritza Seguel)</strong>.</p>
        <div style="background:#0f172a; border:1px solid #334155; border-radius:8px; padding:14px; margin:14px 0; color:#e2e8f0;">
          <p style="margin:4px 0;"><strong>Folio EDP:</strong> ${targetEdp.numero_edp}</p>
          <p style="margin:4px 0;"><strong>Cliente Mandante:</strong> ${proyecto.cliente_nombre} (${proyecto.cliente_rut || 'S/R'})</p>
          <p style="margin:4px 0;"><strong>Obra / Faena:</strong> ${crmV1.obra_nombre || proyecto.nombre_proyecto || 'Faena'}</p>
          <p style="margin:4px 0;"><strong>Responsable Comercial:</strong> ${nombreComercialResp} (${emailComercialResp})</p>
          <p style="margin:4px 0;"><strong>Monto Neto EDP:</strong> <span style="color:#fbbf24; font-weight:bold;">${montoEdpFmt}</span></p>
          ${observaciones ? `<p style="margin:4px 0;"><strong>Nota Control de Gestión:</strong> ${String(observaciones).trim()}</p>` : ''}
          <p style="margin:8px 0 4px 0;"><strong>Condición de Orden de Compra:</strong> ${badgeOcHtml}</p>
          ${copiaClienteValida ? `<p style="margin:4px 0; color:#34d399;"><strong>Copia al Cliente:</strong> Remitido formalmente a ${emailCliDestino}</p>` : '<p style="margin:4px 0; color:#94a3b8;"><strong>Copia al Cliente:</strong> No remitido (Omitido o casilla no especificada)</p>'}
        </div>
        <div style="background:#064e3b; border:1px solid #10b981; border-radius:8px; padding:12px 14px; margin:14px 0; color:#ecfdf5; font-size:13px;">
          <strong>🧾 Gestión Contabilidad (Maritza Seguel):</strong> Use el botón azul principal inferior para abrir directamente este EDP (#${targetEdp.id_edp}) en la plataforma, subir el PDF de la factura emitida en <strong>Laudus</strong> y firmar su carga (o devolverlo con observaciones a Control de Gestión si corresponde).
        </div>
        <div style="text-align:center; margin:18px 0 6px 0;">
          <a href="${edpPdfUrl}" target="_blank" style="display:inline-block; background:#1e293b; color:#38bdf8 !important; font-weight:700; font-size:13px; text-decoration:none; padding:12px 24px; border-radius:8px; border:1px solid #38bdf8; text-transform:uppercase; letter-spacing:0.5px;">📄 VER / DESCARGAR PDF DEL ESTADO DE PAGO FIRMADO</a>
        </div>`,
        botonTexto: 'ABRIR EDP EN CONTABILIDAD PARA FACTURAR',
        botonUrl: deepLinkContabilidadUrl
      }).catch(e => console.warn('[EDP Mail Paso 1 -> Contabilidad y Áreas]', e.message));

      // 2. Despacho Opcional y Formal al Cliente Mandante (Copia Oficial FES)
      if (copiaClienteValida) {
        notificacionService.despacharEmailSmtp({
          para: emailCliDestino,
          cc: [emailComercialResp, emailMaritza].filter(em => em && em.includes('@') && em !== emailCliDestino),
          asunto: `[Grúas San Pablo] Estado de Pago Formal ${targetEdp.numero_edp} — ${proyecto.codi_proyecto} (${proyecto.cliente_nombre})`,
          titulo: `Estado de Pago Oficial: ${targetEdp.numero_edp} (${proyecto.codi_proyecto})`,
          subtitulo: `Emisión Oficial y Certificación Operativa — Mandante: ${proyecto.cliente_nombre}`,
          contenido: `<p>Estimado Cliente Mandante (<strong>${proyecto.cliente_nombre}</strong>):</p>
          <p>Le informamos que el área de <strong>Control de Gestión de Grúas San Pablo</strong> ha finalizado la validación técnica y consolidación de los reports operativos correspondientes al Estado de Pago <strong>${targetEdp.numero_edp}</strong> de la Orden de Trabajo <strong>${proyecto.codi_proyecto}</strong>.</p>
          <div style="background:#0f172a; border:1px solid #334155; border-radius:8px; padding:14px; margin:14px 0; color:#e2e8f0;">
            <p style="margin:4px 0;"><strong>Folio EDP:</strong> ${targetEdp.numero_edp}</p>
            <p style="margin:4px 0;"><strong>Cliente Mandante:</strong> ${proyecto.cliente_nombre}</p>
            <p style="margin:4px 0;"><strong>Obra / Faena:</strong> ${crmV1.obra_nombre || proyecto.nombre_proyecto || 'Faena'}</p>
            <p style="margin:4px 0;"><strong>Monto Neto Liquidado:</strong> <span style="color:#fbbf24; font-weight:bold;">${montoEdpFmt}</span></p>
            <p style="margin:4px 0;"><strong>Código FES de Certificación:</strong> <code>${codigoFes}</code></p>
            <p style="margin:4px 0;"><strong>Fecha de Certificación:</strong> ${new Date().toLocaleDateString('es-CL')}</p>
          </div>
          <p>Adjuntamos el enlace para revisar y descargar directamente la carátula oficial y el documento PDF del Estado de Pago:</p>`,
          botonTexto: 'DESCARGAR ESTADO DE PAGO OFICIAL (PDF)',
          botonUrl: edpPdfUrl
        }).then(() => {
          console.log(`[EDP Mail Paso 1 -> Mandante] Copia enviada con éxito a ${emailCliDestino}`);
        }).catch(e => console.warn('[EDP Mail Paso 1 -> Mandante Error]', e.message));
      }

      return res.status(200).json({
        success: true,
        message: `EDP ${targetEdp.numero_edp} firmado por Control de Gestión y derivado a Contabilidad (Maritza Seguel).`,
        codigo_fes: codigoFes,
        edp_flujo_v1: flujoRelacional
      });
    }

    // CASO FIRMA FES PASO 2 (Contabilidad y Facturación — Orden Libre Ortogonal INV-EDP-20)
    if (pasoNum === 2 || pasoNum === 3) {
      const dteRes = await db.query(
        'SELECT * FROM tedp_factura_dte WHERE id_edp = $1 ORDER BY id_factura_dte ASC',
        [targetEdp.id_edp]
      );
      const facturasEdp = dteRes.rows || [];

      const sumaNetoDte = facturasEdp.reduce((acc, f) => acc + Math.round(Number(f.monto_neto || 0)), 0);
      const montoNetoTarget = Math.round(Number(targetEdp.monto_neto || 0));
      const folioPrincipal = facturasEdp.length > 0
        ? facturasEdp.map(f => f.folio_dte).filter(Boolean).join(', ')
        : (targetEdp.folio_factura_erp || null);
      const obsPaso2 = observaciones ? String(observaciones).trim() : 'Validado y firmado en Paso 2 (Contabilidad y Facturación)';

      let nuevoEstadoEdp = 'EN_CONTABILIDAD';
      let nuevoPasoEdp = 2;
      if (facturasEdp.length === 0) {
        nuevoEstadoEdp = 'EN_CONTABILIDAD';
        nuevoPasoEdp = 2;
      } else if (sumaNetoDte >= montoNetoTarget || forzar_cierre_edp === true) {
        nuevoEstadoEdp = 'FACTURADO_CONFORME';
        nuevoPasoEdp = 3;
      } else {
        nuevoEstadoEdp = 'FACTURACION_PARCIAL';
        nuevoPasoEdp = 2;
      }

      await db.query(
        `UPDATE tedp_estado_pago
         SET estado_edp = $1,
             paso_actual = $2,
             folio_factura_erp = $3,
             fecha_facturacion_erp = CASE WHEN $8 > 0 THEN COALESCE(fecha_facturacion_erp, CURRENT_DATE) ELSE fecha_facturacion_erp END,
             id_user_firma_2 = $4,
             fecha_firma_2 = NOW(),
             codigo_fes_2 = $5,
             obs_firma_2 = $6,
             firma_2_contabilidad = NULL,
             flujo_fes_json = NULL
         WHERE id_edp = $7`,
        [
          nuevoEstadoEdp,
          nuevoPasoEdp,
          folioPrincipal,
          usuario.id_user,
          codigoFes,
          obsPaso2,
          targetEdp.id_edp,
          facturasEdp.length
        ]
      );

      try {
        await regenerarPdfSelladoDesdeCongelado(targetEdp.id_edp, usuario.id_user, db);
      } catch (errPdfHito2) {
        console.warn('[EDP_HITO2_PDF_REGEN] Advertencia regenerando PDF sellado:', errPdfHito2.message);
      }

      // Si aún no hay DTE cargado, avisar a Facturación (Catalina Rain) para emitir y cargar factura en Laudus
      if (facturasEdp.length === 0) {
        notificacionService.despacharEmailSmtp({
          para: emailCatalina,
          cc: [emailMaritza].filter(em => em && em.includes('@') && em !== emailCatalina),
          asunto: `[GSP] 🔏 EDP ${targetEdp.numero_edp} Aprobado por Contabilidad (${proyecto.codi_proyecto}) — Listo para Facturar en Laudus`,
          titulo: `EDP Aprobado con Firma FES: ${targetEdp.numero_edp} (${proyecto.codi_proyecto})`,
          subtitulo: `Aprobado por ${nombreUsuario} — Habilitado para emisión y carga de Factura DTE`,
          contenido: `<p>Estimada <strong>Catalina Rain</strong>:</p>
          <p>Contabilidad (<strong>${nombreUsuario}</strong>) ha aprobado formalmente con Firma FES (<code>${codigoFes}</code>) el Estado de Pago <strong>${targetEdp.numero_edp}</strong> de la Orden de Trabajo <strong>${proyecto.codi_proyecto}</strong> (Cliente: <strong>${proyecto.cliente_nombre}</strong>).</p>
          <div style="background:#0f172a; border:1px solid #334155; border-radius:8px; padding:14px; margin:14px 0; color:#e2e8f0;">
            <p style="margin:4px 0;"><strong>Folio EDP:</strong> ${targetEdp.numero_edp}</p>
            <p style="margin:4px 0;"><strong>Monto Neto EDP:</strong> $${montoNetoTarget.toLocaleString('es-CL')} + IVA</p>
            <p style="margin:4px 0;"><strong>Código FES Contabilidad:</strong> <code>${codigoFes}</code></p>
          </div>
          <p>Ya puede proceder a emitir la Factura DTE en <strong>Laudus</strong> y cargar el PDF en el módulo de Contabilidad.</p>`,
          botonTexto: 'CARGAR FACTURA DTE EN CONTABILIDAD',
          botonUrl: deepLinkContabilidadUrl
        }).catch(e => console.warn('[EDP Mail Paso 2 -> Catalina]', e.message));
      }

      // REQ-1256 (Cero cierres autónomos): Un EDP facturado NUNCA cierra una OT que siga en Ejecución (< 6).
      // Solo promueve 6 -> 7 si Yiara ya cerró operativamente (>= 6), 0 reports libres, 0 EDPs pendientes y 0 ITS abiertos.
      if (nuevoEstadoEdp === 'FACTURADO_CONFORME') {
        const prjEstRes = await db.query(
          'SELECT id_proyecto_estado, json_field FROM tpry_proyecto WHERE id_proyecto = $1',
          [id_proyecto]
        );
        const proyectoActual = prjEstRes.rows[0] || {};
        const habilitadoCerrarOt = Number(proyectoActual.id_proyecto_estado || 0) >= 6;

        if (habilitadoCerrarOt) {
          const [libRes, pendEdpRes, itsAbiertosRes] = await Promise.all([
            db.query(
              `SELECT COUNT(*)::int AS libres
               FROM tedp_reporte_avance
               WHERE id_proyecto = $1
                 AND id_edp IS NULL
                 AND COALESCE(estado_reporte, '') != 'ANULADO'
                 AND COALESCE(es_reporte_interno, false) = false`,
              [id_proyecto]
            ),
            db.query(
              `SELECT COUNT(*)::int AS pendientes
               FROM tedp_estado_pago
               WHERE id_proyecto = $1
                 AND id_edp != $2
                 AND COALESCE(estado_edp, '') IN ('BORRADOR', 'EN_CONTABILIDAD', 'FACTURACION_PARCIAL', 'OBSERVADO_CONTABILIDAD')`,
              [id_proyecto, targetEdp.id_edp]
            ),
            db.query(
              `SELECT COUNT(*)::int AS abiertos
               FROM tits_informe_termino
               WHERE id_proyecto = $1
                 AND UPPER(COALESCE(estado_its, '')) IN ('BORRADOR', 'EN_CORRECCION', 'EN_REVISION_OPERACIONES', 'EN_REVISION_CONTABILIDAD')`,
              [id_proyecto]
            )
          ]);
          if (
            Number(libRes.rows[0]?.libres || 0) === 0 &&
            Number(pendEdpRes.rows[0]?.pendientes || 0) === 0 &&
            Number(itsAbiertosRes.rows[0]?.abiertos || 0) === 0
          ) {
            await db.query('UPDATE tpry_proyecto SET id_proyecto_estado = 7 WHERE id_proyecto = $1', [id_proyecto]);
          }
        }
      }

      const edpRefrescado = await obtenerEdpConFirmantesPorId(db, targetEdp.id_edp);
      const flujoRelacional = reconstruirFlujoEdpRelacional(edpRefrescado, {
        requiereOc,
        tieneOc,
        foliosOverride: folioPrincipal,
        sumaNetoDte,
        cntDte: facturasEdp.length
      });

      const firmaContabilidad = {
        paso: 2,
        id_user: usuario.id_user,
        nombre_firmante: nombreUsuario,
        rut_firmante: usuario.rut || '',
        email_firmante: usuario.email || '',
        cargo: 'Contabilidad y Facturación',
        codigo_fes: codigoFes,
        fecha_firma: ahoraIso,
        observaciones: obsPaso2,
        factura_numero: folioPrincipal
      };

      const msgPaso2 = facturasEdp.length === 0
        ? `Aprobación Formal FES de Contabilidad registrada por ${nombreUsuario} para ${targetEdp.numero_edp}. Pendiente emisión y carga de Factura DTE en Laudus.`
        : (nuevoEstadoEdp === 'FACTURADO_CONFORME'
            ? `Carga de Factura Laudus (#${folioPrincipal}) certificada conforme con Firma FES por Contabilidad (${nombreUsuario}).`
            : `Factura Laudus (#${folioPrincipal}) certificada en Facturación Parcial ($${sumaNetoDte.toLocaleString('es-CL')} de $${montoNetoTarget.toLocaleString('es-CL')}) por Contabilidad (${nombreUsuario}).`);

      return res.status(200).json({
        success: true,
        message: msgPaso2,
        codigo_fes: codigoFes,
        estado_edp: nuevoEstadoEdp,
        aprobado_contabilidad: flujoRelacional?.aprobado_contabilidad ?? true,
        subestado_contabilidad: flujoRelacional?.subestado_contabilidad ?? null,
        firma: firmaContabilidad,
        edp_flujo_v1: flujoRelacional
      });
    }
  } catch (error) {
    console.error('[EDP_FIRMAR_PASO] Error:', error);
    res.status(500).json({ success: false, message: 'Error al procesar paso de firma del EDP', error: error.message });
  }
};

// 11.0 Visor inline de PDF de Factura DTE almacenado en disco
// REQ-1216 (SPEC-038 §13): Despacho / Reenvío formal de EDP visado al Cliente Mandante (Control de Gestión / Admin / Comercial Titular)
exports.despacharEdpCliente = async (req, res) => {
  try {
    const idEdp = Number(req.params.id_edp);
    if (!idEdp || idEdp <= 0) {
      return res.status(400).json({ success: false, message: 'id_edp inválido' });
    }

    const solicitante = await resolverUsuarioSolicitantePdf(req, db);
    if (!solicitante) {
      return res.status(401).json({
        success: false,
        code: req._jwtAuthError || 'TOKEN_EXPIRADO',
        message: 'Tu sesión ha expirado. Inicia sesión nuevamente para continuar.'
      });
    }

    const edpRes = await db.query(`
      SELECT e.*, p.codi_proyecto, p.nombre_proyecto, p.id_usuario_creacion, p.json_field,
             COALESCE(clt.razon_social, clt.name_empresa, p.json_field->'crm_v1'->>'cliente_nombre', 'Cliente Mandante') AS cliente_nombre,
             COALESCE(NULLIF(p.json_field->'crm_v1'->>'contacto_email', ''), NULLIF(p.json_field->'crm_v1'->>'cliente_email', ''), '') AS cliente_email_default,
             COALESCE(u_crea.email, '') AS creador_email
      FROM tedp_estado_pago e
      JOIN tpry_proyecto p ON e.id_proyecto = p.id_proyecto
      LEFT JOIN tpar_empresas clt ON p.id_empresa_cliente = clt.id_empresa
      LEFT JOIN tsec_users u_crea ON p.id_usuario_creacion = u_crea.id_user
      WHERE e.id_edp = $1
      LIMIT 1
    `, [idEdp]);

    if (edpRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Estado de Pago no encontrado.' });
    }

    const edp = edpRes.rows[0];
    if (String(edp.estado_edp || '').toUpperCase() === 'ANULADO') {
      return res.status(404).json({ success: false, message: 'El Estado de Pago se encuentra anulado.' });
    }

    const visadoHito1 = Boolean(
      edp.id_user_firma_1 ||
      ['EN_CONTABILIDAD', 'FACTURACION_PARCIAL', 'FACTURADO_CONFORME', 'EMITIDO_INFORMATIVO'].includes(String(edp.estado_edp || '').toUpperCase())
    );
    if (!visadoHito1) {
      return res.status(403).json({
        success: false,
        code: 'BORRADOR_NO_VISADO',
        message: 'Candado INV-EDP-12: El EDP aún está en revisión de Control de Gestión (sin firma Hito 1) y no puede ser enviado al cliente.'
      });
    }

    const jf = typeof edp.json_field === 'string' ? JSON.parse(edp.json_field || '{}') : (edp.json_field || {});
    const crmV1 = jf.crm_v1 || {};
    const rolesNames = solicitante.rolesNames || [];
    const rolesIds = solicitante.rolesIds || [];
    const emailSol = String(solicitante.email || '').toLowerCase();
    const uidSol = Number(solicitante.id_user);

    const esGlobal = Boolean(
      rolesIds.includes(1) ||
      rolesNames.some(r => ['ADMIN', 'ADM_COM', 'GSP_PROG', 'GSP_APROB', 'GSP_CONTA'].includes(r) || r.includes('ADMIN') || r.includes('PMO') || r.includes('CONTROL')) ||
      [1, 19, 46, 55, 65].includes(uidSol) ||
      ['sgajardo', 'controlflota@', 'jponce@', 'omar.ghiselini@'].some(e => emailSol.includes(e))
    );
    const idVendedor = Number(crmV1.id_vendedor || edp.id_usuario_creacion || 0);
    const emailVendedor = String(crmV1.vendedor_email || edp.creador_email || '').trim().toLowerCase();
    const esTitularComercial =
      Number(edp.id_usuario_creacion) === uidSol ||
      (idVendedor > 0 && idVendedor === uidSol) ||
      (emailSol && emailVendedor && emailSol === emailVendedor);

    if (!esGlobal && !esTitularComercial) {
      return res.status(403).json({
        success: false,
        code: 'ACCESO_DENEGADO',
        message: 'Acceso denegado: solo el Ejecutivo Comercial titular de la OT, Gerencia Comercial, Control de Gestión o Administración pueden despachar este EDP.'
      });
    }

    const emailDestino = String(req.body?.email_destino || edp.email_cliente_copia || edp.cliente_email_default || '').trim().toLowerCase();
    if (!emailDestino || !emailDestino.includes('@')) {
      return res.status(400).json({
        success: false,
        code: 'EMAIL_INVALIDO',
        message: 'Debe especificar un correo electrónico válido para el cliente mandante.'
      });
    }

    const mensajeAdicional = String(req.body?.mensaje_adicional || '').trim();
    const { BASE_URL_WEB } = notificacionService.getBaseUrls();
    const edpPdfUrl = `${BASE_URL_WEB}/api/operaciones/edp/${edp.id_edp}/pdf`;
    const montoNetoFmt = `$${Math.round(Number(edp.monto_neto || 0)).toLocaleString('es-CL')} + IVA`;
    const nombreRemitente = `${solicitante.name_frst || ''} ${solicitante.apellido_pat || ''}`.trim() || solicitante.email;
    const ccLista = ['controlflota@arriendosanpablo.cl', emailVendedor, emailSol]
      .filter(em => em && em.includes('@') && em !== emailDestino)
      .filter((em, idx, arr) => arr.indexOf(em) === idx);

    await notificacionService.despacharEmailSmtp({
      para: emailDestino,
      cc: ccLista,
      asunto: `[Grúas San Pablo] Estado de Pago Formal ${edp.numero_edp} — ${edp.codi_proyecto} (${edp.cliente_nombre})`,
      titulo: `Estado de Pago Oficial: ${edp.numero_edp} (${edp.codi_proyecto})`,
      subtitulo: `Despacho Oficial al Mandante — ${edp.cliente_nombre}`,
      contenido: `<p>Estimado Cliente Mandante (<strong>${edp.cliente_nombre}</strong>):</p>
      <p>Le remitimos el enlace oficial del <strong>Estado de Pago ${edp.numero_edp}</strong> correspondiente a la Orden de Trabajo <strong>${edp.codi_proyecto}</strong>, despachado por <strong>${nombreRemitente}</strong>.</p>
      ${mensajeAdicional ? `<p style="background:#1e293b; border-left:3px solid #f59e0b; padding:10px 12px; color:#f8fafc;">${mensajeAdicional}</p>` : ''}
      <div style="background:#0f172a; border:1px solid #334155; border-radius:8px; padding:14px; margin:14px 0; color:#e2e8f0;">
        <p style="margin:4px 0;"><strong>Folio EDP:</strong> ${edp.numero_edp}</p>
        <p style="margin:4px 0;"><strong>Cliente Mandante:</strong> ${edp.cliente_nombre}</p>
        <p style="margin:4px 0;"><strong>Obra / Faena:</strong> ${crmV1.obra_nombre || edp.nombre_proyecto || 'Faena'}</p>
        <p style="margin:4px 0;"><strong>Monto Neto Liquidado:</strong> <span style="color:#fbbf24; font-weight:bold;">${montoNetoFmt}</span></p>
        ${edp.codigo_fes_1 ? `<p style="margin:4px 0;"><strong>Código FES Certificación:</strong> <code>${edp.codigo_fes_1}</code></p>` : ''}
      </div>`,
      botonTexto: 'VER / DESCARGAR ESTADO DE PAGO (PDF)',
      botonUrl: edpPdfUrl
    }).catch(e => console.warn('[DESPACHAR_EDP_CLIENTE] Aviso SMTP:', e.message));

    const upd = await db.query(`
      UPDATE tedp_estado_pago
      SET copia_cliente_enviada = true,
          email_cliente_copia = $1,
          fecha_envio_cliente = NOW(),
          id_user_envio_cliente = $2
      WHERE id_edp = $3
      RETURNING id_edp, copia_cliente_enviada, email_cliente_copia, fecha_envio_cliente, id_user_envio_cliente
    `, [emailDestino, uidSol, edp.id_edp]);

    return res.status(200).json({
      success: true,
      message: `EDP ${edp.numero_edp} despachado formalmente a ${emailDestino}.`,
      ...upd.rows[0]
    });
  } catch (err) {
    console.error('[DESPACHAR_EDP_CLIENTE] Error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
};

exports.verPdfFacturaDte = async (req, res) => {
  try {
    const safeName = path.basename(String(req.params.filename || '').trim());
    if (!safeName || !safeName.toLowerCase().endsWith('.pdf')) {
      return res.status(400).json({ success: false, message: 'Nombre de archivo PDF inválido.' });
    }
    const fullPath = path.join(__dirname, '../../uploads/dte_facturas', safeName);
    if (!fs.existsSync(fullPath)) {
      return res.status(404).json({ success: false, message: 'Archivo PDF de factura DTE no encontrado.' });
    }
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${safeName}"`);
    return res.sendFile(path.resolve(fullPath));
  } catch (error) {
    console.error('[VER_DTE_PDF] Error:', error);
    return res.status(500).json({ success: false, message: 'Error al servir PDF de factura DTE', error: error.message });
  }
};

// 11.0b Visor inline de PDF de Orden de Compra del cliente almacenado en disco
exports.verPdfOcCliente = async (req, res) => {
  try {
    const safeName = path.basename(String(req.params.filename || '').trim());
    if (!safeName || !safeName.toLowerCase().endsWith('.pdf')) {
      return res.status(400).json({ success: false, message: 'Nombre de archivo PDF inválido.' });
    }
    const fullPath = path.join(__dirname, '../../uploads/oc_clientes', safeName);
    if (!fs.existsSync(fullPath)) {
      return res.status(404).json({ success: false, message: 'Archivo PDF de Orden de Compra no encontrado.' });
    }
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${safeName}"`);
    return res.sendFile(path.resolve(fullPath));
  } catch (error) {
    console.error('[VER_OC_PDF] Error:', error);
    return res.status(500).json({ success: false, message: 'Error al servir PDF de OC', error: error.message });
  }
};

// 11.0c Lector automático de PDF de Orden de Compra + Alerta de RUT distinto
exports.parsearOcPdfEndpoint = async (req, res) => {
  try {
    let pdfBuffer = null;
    let nombreOriginal = req.body?.nombre_archivo || 'orden_compra.pdf';
    const idProyecto = req.body?.id_proyecto || req.query?.id_proyecto || null;

    if (req.files && (req.files.archivo || req.files.file)) {
      const f = req.files.archivo || req.files.file;
      pdfBuffer = f.data;
      nombreOriginal = f.name || nombreOriginal;
    } else if (req.body && req.body.pdf_base64) {
      const rawB64 = String(req.body.pdf_base64).replace(/^data:application\/pdf;base64,/i, '');
      pdfBuffer = Buffer.from(rawB64, 'base64');
    }

    if (!pdfBuffer || pdfBuffer.length < 50) {
      return res.status(400).json({
        success: false,
        message: 'No se recibió un archivo PDF válido para analizar.'
      });
    }

    let archivoUrl = null;
    try {
      const uploadDir = path.join(__dirname, '../../uploads/oc_clientes');
      if (!fs.existsSync(uploadDir)) {
        fs.mkdirSync(uploadDir, { recursive: true });
      }
      const safeProy = String(idProyecto || 'PRY').replace(/[^a-zA-Z0-9_-]/g, '');
      const fileName = `OC_${safeProy}_${Date.now()}.pdf`;
      fs.writeFileSync(path.join(uploadDir, fileName), pdfBuffer);
      archivoUrl = `/api/operaciones/edp/oc-pdf/${fileName}`;
    } catch (eStorage) {
      console.warn('[OC_PDF_STORAGE] No se pudo persistir copia física:', eStorage.message);
    }

    const parsed = await parsearOrdenCompraPdf(pdfBuffer);

    let rutClienteOt = '';
    let rutDiscrepante = false;
    let detalleAlertaRut = null;

    if (idProyecto) {
      try {
        const pRes = await db.query(`
          SELECT COALESCE(c.rut_empresa, p.json_field->'crm_v1'->>'cliente_rut', '') AS cliente_rut,
                 COALESCE(c.razon_social, c.name_empresa, p.json_field->'crm_v1'->>'cliente_nombre', '') AS cliente_nombre
          FROM tpry_proyecto p
          LEFT JOIN tpar_empresas c ON p.id_empresa_cliente = c.id_empresa
          WHERE p.id_proyecto = $1
        `, [idProyecto]);
        if (pRes.rows.length > 0) {
          rutClienteOt = String(pRes.rows[0].cliente_rut || '').trim();
          const limpiarRut = r => String(r || '').replace(/[^0-9kK]/g, '').toUpperCase();
          const rutOtClean = limpiarRut(rutClienteOt);
          const detectados = Array.isArray(parsed.ruts_cliente_detectados) ? parsed.ruts_cliente_detectados : [];
          if (detectados.length > 0 && rutOtClean) {
            const coincide = detectados.some(r => limpiarRut(r) === rutOtClean);
            if (!coincide) {
              rutDiscrepante = true;
              detalleAlertaRut = `El PDF de la OC indica RUT ${parsed.rut_emisor_oc}, distinto al RUT del cliente de la OT (${rutClienteOt}).`;
            }
          }
        }
      } catch (eDb) {
        console.warn('[PARSEAR_OC_PDF] Error verificando RUT de OT:', eDb.message);
      }
    }

    return res.status(200).json({
      success: true,
      data: {
        ...parsed,
        rut_cliente_ot: rutClienteOt || null,
        rut_discrepante: rutDiscrepante,
        detalle_alerta_rut: detalleAlertaRut,
        archivo_url: archivoUrl,
        nombre_archivo: nombreOriginal
      }
    });
  } catch (error) {
    console.error('[PARSEAR_OC_PDF] Error:', error);
    return res.status(500).json({
      success: false,
      message: 'Error al reconocer PDF de Orden de Compra',
      error: error.message
    });
  }
};

// 11.A Reconocimiento Automático de Facturas PDF (Laudus ERP / Portal SII) (Spec 101 / REQ-1070)
exports.parsearFacturaDtePdfEndpoint = async (req, res) => {
  try {
    let pdfBuffer = null;
    let nombreOriginal = req.body?.nombre_archivo || 'factura_dte.pdf';

    if (req.files && (req.files.archivo || req.files.file)) {
      const f = req.files.archivo || req.files.file;
      pdfBuffer = f.data;
      nombreOriginal = f.name || nombreOriginal;
    } else if (req.body && req.body.pdf_base64) {
      const rawB64 = String(req.body.pdf_base64).replace(/^data:application\/pdf;base64,/i, '');
      pdfBuffer = Buffer.from(rawB64, 'base64');
    }

    if (!pdfBuffer || pdfBuffer.length < 50) {
      return res.status(400).json({
        success: false,
        message: 'No se recibió un archivo PDF válido para analizar.'
      });
    }

    const parsed = parsearFacturaDtePdf(pdfBuffer);

    // Guardar copia física del PDF en /uploads/dte_facturas/
    let archivoUrl = null;
    try {
      const uploadDir = path.join(__dirname, '../../uploads/dte_facturas');
      if (!fs.existsSync(uploadDir)) {
        fs.mkdirSync(uploadDir, { recursive: true });
      }
      const safeFolio = (parsed.folio_dte || Date.now()).toString().replace(/[^a-zA-Z0-9_-]/g, '');
      const safeEmp = (parsed.id_empresa_emisora || 'GSP');
      const fileName = `DTE_${safeEmp}_${safeFolio}_${Date.now()}.pdf`;
      fs.writeFileSync(path.join(uploadDir, fileName), pdfBuffer);
      archivoUrl = `/api/operaciones/edp/dte-pdf/${fileName}`;
    } catch (eStorage) {
      console.warn('[DTE_PDF_STORAGE] No se pudo persistir copia física:', eStorage.message);
    }

    return res.status(200).json({
      success: true,
      data: {
        ...parsed,
        nombre_archivo: nombreOriginal,
        archivo_url: archivoUrl
      }
    });
  } catch (error) {
    console.error('[PARSEAR_DTE_PDF] Error:', error);
    return res.status(500).json({
      success: false,
      message: 'Error al reconocer factura PDF',
      error: error.message
    });
  }
};

// 11.B Guardar Soporte Documental 100% Relacional para DTEs (OC en proyecto, Facturas DTE en tedp_factura_dte por id_edp) (SPEC-141)
exports.guardarSoporteDocumentalEDP = async (req, res) => {
  try {
    const id_proyecto = req.params.id_proyecto || req.body.id_proyecto;
    const { id_user, oc, factura, declarar_facturado } = req.body;
    if (!id_proyecto) {
      return res.status(400).json({ success: false, message: 'id_proyecto es requerido' });
    }

    const pRes = await db.query(`
      SELECT p.id_proyecto, p.codi_proyecto, p.nombre_proyecto, p.json_field, p.id_proyecto_estado, p.id_usuario_creacion,
             COALESCE(c.razon_social, c.name_empresa, p.json_field->'crm_v1'->>'cliente_nombre', 'Cliente Mandante') AS cliente_nombre,
             COALESCE(c.rut_empresa, p.json_field->'crm_v1'->>'cliente_rut', '') AS cliente_rut,
             COALESCE(u_crea.email, '') AS creador_email,
             COALESCE(TRIM(COALESCE(u_crea.name_frst, '') || ' ' || COALESCE(u_crea.apellido_pat, '')), '') AS creador_nombre
      FROM tpry_proyecto p
      LEFT JOIN tpar_empresas c ON p.id_empresa_cliente = c.id_empresa
      LEFT JOIN tsec_users u_crea ON p.id_usuario_creacion = u_crea.id_user
      WHERE p.id_proyecto = $1
    `, [id_proyecto]);
    if (pRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Proyecto no encontrado' });
    }

    const proyecto = pRes.rows[0];
    const jsonField = typeof proyecto.json_field === 'string' ? JSON.parse(proyecto.json_field || '{}') : (proyecto.json_field || {});
    let nuevoEstado = proyecto.id_proyecto_estado;

    // Obtener datos del usuario que registra el documento (Comercial / Contabilidad)
    const authUser = await resolverUsuarioSolicitantePdf(req, db);
    const effectiveUserId = authUser?.id_user ? Number(authUser.id_user) : (id_user ? Number(id_user) : null);

    let nombreRegistrador = 'Ejecutivo Comercial / Contabilidad GSP';
    let emailRegistrador = '';
    if (authUser) {
      nombreRegistrador = `${authUser.name_frst || ''} ${authUser.apellido_pat || ''}`.trim() || authUser.email || nombreRegistrador;
      emailRegistrador = authUser.email || '';
    } else if (effectiveUserId) {
      try {
        const uRes = await db.query('SELECT name_frst, apellido_pat, email FROM tsec_users WHERE id_user = $1', [effectiveUserId]);
        if (uRes.rows.length > 0) {
          nombreRegistrador = `${uRes.rows[0].name_frst || ''} ${uRes.rows[0].apellido_pat || ''}`.trim() || uRes.rows[0].email;
          emailRegistrador = uRes.rows[0].email || '';
        }
      } catch (_) {}
    }

    let ocRecienRegistrada = null;
    let dteRecienRegistrado = null;
    let targetEdpFinal = null;
    let facturasEdpRel = [];
    let liquidacionResp = null;
    let pendienteAprobacionContaDte = false;

    // 1. Procesar OC (subida por Comercial, Administración o extraída desde el PDF DTE)
    //    SOLO escribe ordenes_compra / oc_v1 en tpry_proyecto.json_field (CERO edp_flujo_v1)
    if (oc && (oc.numero_oc || oc.asumido_sin_oc)) {
      const ahoraIso = new Date().toISOString();
      const ocArchivoUrl = oc.archivo_url || oc.archivo?.url || (oc.archivo?.id_doc ? `/api/archivo/ver/${oc.archivo.id_doc}` : null);
      let rutEmisorOc = oc.rut_emisor_oc || null;
      let rutDiscrepanteOc = Boolean(oc.rut_discrepante);
      let detalleAlertaRutOc = oc.detalle_alerta_rut || null;

      if (!rutEmisorOc && !oc.asumido_sin_oc && (oc.archivo?.id_doc || ocArchivoUrl)) {
        try {
          let fullOcPdfPath = null;
          if (ocArchivoUrl && ocArchivoUrl.includes('/oc-pdf/')) {
            const candidate = path.join(__dirname, '../../uploads/oc_clientes', path.basename(ocArchivoUrl));
            if (fs.existsSync(candidate)) fullOcPdfPath = candidate;
          }
          let idDocLookup = oc.archivo?.id_doc || null;
          if (!idDocLookup && ocArchivoUrl && ocArchivoUrl.includes('/api/archivo/ver/')) {
            idDocLookup = ocArchivoUrl.split('/api/archivo/ver/').pop();
          }
          if (!fullOcPdfPath && idDocLookup) {
            const fRes = await db.query(
              'SELECT * FROM tfmg_file WHERE id_doc::text = $1 OR name_doc_interno = $1 LIMIT 1',
              [String(idDocLookup).replace(/\.[^/.]+$/, '')]
            );
            const fRow = fRes.rows[0];
            if (fRow) {
              const candNames = [fRow.name_doc_interno, fRow.name_doc_orig].filter(Boolean);
              for (const nm of candNames) {
                const p1 = resolveStoragePath(fRow.path_doc || '', nm);
                if (p1 && fs.existsSync(p1) && fs.statSync(p1).isFile()) {
                  fullOcPdfPath = p1;
                  break;
                }
                const cleanSub = String(fRow.path_doc || '').replace(/^gsp\/?/i, '');
                const p2 = path.join(STORAGE_ROOT, cleanSub, nm);
                if (fs.existsSync(p2) && fs.statSync(p2).isFile()) {
                  fullOcPdfPath = p2;
                  break;
                }
              }
            }
          }
          if (fullOcPdfPath && fs.existsSync(fullOcPdfPath)) {
            const ocBuf = fs.readFileSync(fullOcPdfPath);
            if (ocBuf.length >= 50 && ocBuf.slice(0, 4).toString() === '%PDF') {
              const parsedOc = await parsearOrdenCompraPdf(ocBuf);
              rutEmisorOc = parsedOc.rut_emisor_oc || null;
              const limpiarRut = r => String(r || '').replace(/[^0-9kK]/g, '').toUpperCase();
              const rutOtClean = limpiarRut(proyecto.cliente_rut);
              const detectados = Array.isArray(parsedOc.ruts_cliente_detectados) ? parsedOc.ruts_cliente_detectados : [];
              if (detectados.length > 0 && rutOtClean && !detectados.some(r => limpiarRut(r) === rutOtClean)) {
                rutDiscrepanteOc = true;
                detalleAlertaRutOc = `El PDF de la OC indica RUT ${parsedOc.rut_emisor_oc}, distinto al RUT del cliente de la OT (${proyecto.cliente_rut}).`;
              }
            }
          }
        } catch (eAutoOc) {
          console.warn('[OC_AUTO_PARSE] Aviso en respaldo de lectura OC:', eAutoOc.message);
        }
      }

      const ocRegistro = {
        id: oc.id || 'oc-' + Date.now(),
        numero_oc: oc.asumido_sin_oc ? 'S/OC - ASUME EDP' : (oc.numero_oc || '').trim(),
        fecha_emision: oc.fecha_emision || ahoraIso.split('T')[0],
        monto_neto: Number(oc.monto_neto) || 0,
        centro_costo: oc.centro_costo || '',
        archivo: oc.archivo || null,
        archivo_url: ocArchivoUrl,
        rut_emisor_oc: rutEmisorOc,
        rut_discrepante: rutDiscrepanteOc,
        detalle_alerta_rut: detalleAlertaRutOc,
        observaciones: oc.observaciones || (oc.asumido_sin_oc ? 'Cliente sin OC formal. Se asume monto íntegro del EDP' : ''),
        asumido_sin_oc: Boolean(oc.asumido_sin_oc),
        registrado_por: effectiveUserId || null,
        registrado_por_nombre: nombreRegistrador,
        registrado_por_email: emailRegistrador,
        fecha_registro: ahoraIso
      };

      const ordenesCompra = Array.isArray(jsonField.ordenes_compra)
        ? jsonField.ordenes_compra
        : (Array.isArray(jsonField.crm_v1?.ordenes_compra) ? [...jsonField.crm_v1.ordenes_compra] : []);

      const idx = ordenesCompra.findIndex(o => o.numero_oc === ocRegistro.numero_oc || o.id === ocRegistro.id);
      if (idx >= 0) {
        ordenesCompra[idx] = { ...ordenesCompra[idx], ...ocRegistro };
      } else {
        ordenesCompra.unshift(ocRegistro);
      }
      jsonField.ordenes_compra = ordenesCompra;
      jsonField.oc_v1 = ocRegistro;
      if (!jsonField.crm_v1) jsonField.crm_v1 = {};
      jsonField.crm_v1.ordenes_compra = ordenesCompra;

      ocRecienRegistrada = ocRegistro;
      await registrarHitoProceso(db, {
        id_proyecto,
        codigo_hito: 'OC_CLIENTE_CARGADA',
        id_user: effectiveUserId || null,
        metadatos: {
          numero_oc: ocRegistro.numero_oc,
          monto_neto: ocRegistro.monto_neto,
          asumido_sin_oc: ocRegistro.asumido_sin_oc
        }
      });
    }

    // 1.5. REQ-1208 / INV-EDP-13: Soporte para Cierre Administrativo por Servicio Interno / Compensación Contable
    const modalidadRecibida = req.body.modalidad_facturacion || req.body.factura?.modalidad_facturacion;
    if (modalidadRecibida === 'SERVICIO_INTERNO') {
      const motivoComp = String(req.body.motivo_compensacion || req.body.observaciones || '').trim();
      if (!motivoComp || motivoComp.length < 5) {
        return res.status(400).json({
          success: false,
          message: 'Debe ingresar un motivo o glosa de compensación interna válido (mínimo 5 caracteres).'
        });
      }

      // Buscar o resolver EDP objetivo
      const requestedIdEdp = req.body.id_edp || null;
      let targetEdp = null;

      if (requestedIdEdp) {
        const edpRes = await db.query('SELECT * FROM tedp_estado_pago WHERE id_edp = $1', [Number(requestedIdEdp)]);
        if (edpRes.rows.length > 0) targetEdp = edpRes.rows[0];
      }
      if (!targetEdp) {
        const edpActRes = await db.query(
          `SELECT * FROM tedp_estado_pago
           WHERE id_proyecto = $1 AND COALESCE(estado_edp, '') != 'ANULADO'
           ORDER BY
             CASE WHEN estado_edp IN ('EN_CONTABILIDAD', 'FACTURACION_PARCIAL', 'BORRADOR') THEN 0 ELSE 1 END ASC,
             correlativo_edp DESC,
             id_edp DESC
           LIMIT 1`,
          [id_proyecto]
        );
        if (edpActRes.rows.length > 0) {
          targetEdp = edpActRes.rows[0];
        }
      }

      const ahoraIso = new Date().toISOString();
      const glosaInterna = `[SERVICIO INTERNO COMPENSADO]: ${motivoComp} (Registrado por: ${nombreRegistrador} el ${ahoraIso.split('T')[0]})`;

      if (targetEdp) {
        // Actualizar EDP existente
        await db.query(`
          UPDATE tedp_estado_pago
          SET estado_edp = 'CERRADO_INTERNO',
              paso_actual = 3,
              folio_factura_erp = 'SERVICIO INTERNO',
              fecha_facturacion_erp = CURRENT_DATE,
              motivo_devolucion = $1,
              observaciones = CASE
                WHEN observaciones IS NULL OR TRIM(observaciones) = '' THEN $1
                ELSE observaciones || E'\n' || $1
              END
          WHERE id_edp = $2;
        `, [glosaInterna, targetEdp.id_edp]);
        targetEdpFinal = targetEdp;
      } else {
        // Crear EDP administrativo para sellar el servicio
        const maxCorrRes = await db.query(
          'SELECT COALESCE(MAX(correlativo_edp), 0) + 1 AS next_corr FROM tedp_estado_pago WHERE id_proyecto = $1',
          [id_proyecto]
        );
        const nextCorr = maxCorrRes.rows[0]?.next_corr || 1;
        const insEdp = await db.query(`
          INSERT INTO tedp_estado_pago (
            id_proyecto, correlativo_edp, numero_edp, fecha_corte_inicio, fecha_corte_fin,
            estado_edp, paso_actual, naturaleza_edp, tipo_emision, folio_factura_erp,
            fecha_facturacion_erp, observaciones, motivo_devolucion
          ) VALUES (
            $1, $2, $3, CURRENT_DATE, CURRENT_DATE,
            'CERRADO_INTERNO', 3,
            'DE_COBRO', 'CIERRE_TOTAL', 'SERVICIO INTERNO', CURRENT_DATE,
            $4, $4
          ) RETURNING *;
        `, [
          id_proyecto,
          nextCorr,
          `EDP-${String(id_proyecto).padStart(3, '0')}-${String(nextCorr).padStart(2, '0')}`,
          glosaInterna
        ]);
        targetEdpFinal = insEdp.rows[0];
      }

      // Vincular todos los reportes libres de la OT a este EDP para que libres = 0
      if (targetEdpFinal?.id_edp) {
        await db.query(`
          UPDATE tedp_reporte_avance
          SET id_edp = $1
          WHERE id_proyecto = $2 AND id_edp IS NULL AND COALESCE(estado_reporte, '') != 'ANULADO';
        `, [targetEdpFinal.id_edp, id_proyecto]);
      }

      // REQ-1256: Solo promover a Estado 7 si la OT ya estaba cerrada operativamente (>= 6) por Control de Gestión
      const pendEdpRes = await db.query(
        `SELECT COUNT(*)::int AS pendientes
         FROM tedp_estado_pago
         WHERE id_proyecto = $1
           AND id_edp != $2
           AND COALESCE(estado_edp, '') IN ('BORRADOR', 'EN_CONTABILIDAD', 'FACTURACION_PARCIAL', 'OBSERVADO_CONTABILIDAD')`,
        [id_proyecto, targetEdpFinal?.id_edp || 0]
      );
      if (Number(proyecto.id_proyecto_estado || 0) >= 6 && Number(pendEdpRes.rows[0]?.pendientes || 0) === 0) {
        nuevoEstado = 7;
      }

      if (nuevoEstado !== proyecto.id_proyecto_estado) {
        await db.query(
          'UPDATE tpry_proyecto SET id_proyecto_estado = $1, fecha_modificacion = NOW() WHERE id_proyecto = $2',
          [nuevoEstado, id_proyecto]
        );
      }

      return res.json({
        success: true,
        message: 'Servicio liquidado y cerrado como Servicio Interno Compensado.',
        data: {
          id_proyecto,
          id_edp: targetEdpFinal?.id_edp,
          estado_edp: 'CERRADO_INTERNO',
          id_proyecto_estado: nuevoEstado,
          motivo_compensacion: motivoComp
        }
      });
    }

    // 2. Procesar Factura DTE 100% Relacional en tedp_factura_dte (CERO escritura JSON en proyecto)
    if (factura && (factura.factura_numero || factura.folio_dte)) {
      const requestedIdEdp = req.body.id_edp || factura.id_edp || null;
      let targetEdp = null;

      if (requestedIdEdp) {
        const edpRes = await db.query('SELECT * FROM tedp_estado_pago WHERE id_edp = $1', [Number(requestedIdEdp)]);
        if (edpRes.rows.length === 0) {
          return res.status(404).json({ success: false, message: 'Estado de Pago objetivo no encontrado.' });
        }
        targetEdp = edpRes.rows[0];
        if (Number(targetEdp.id_proyecto) !== Number(id_proyecto)) {
          return res.status(400).json({
            success: false,
            code: 'EDP_PROYECTO_MISMATCH',
            message: 'El Estado de Pago seleccionado no pertenece a esta Orden de Trabajo.'
          });
        }
        if (targetEdp.estado_edp === 'ANULADO') {
          return res.status(400).json({ success: false, message: 'No se puede asociar Factura DTE a un Estado de Pago anulado.' });
        }
        if (String(targetEdp.naturaleza_edp || 'DE_COBRO').toUpperCase() === 'INFORMATIVO') {
          return res.status(400).json({
            success: false,
            message: 'Rechazo Contable: Un EDP Informativo no es facturable ni admite registro de Facturas DTE.'
          });
        }
      } else {
        const activosCountRes = await db.query(
          `SELECT COUNT(*)::int AS total
           FROM tedp_estado_pago
           WHERE id_proyecto = $1
             AND COALESCE(estado_edp, '') NOT IN ('ANULADO', 'EMITIDO_INFORMATIVO', 'CERRADO_INTERNO', 'FACTURADO_CONFORME')
             AND COALESCE(naturaleza_edp, 'DE_COBRO') = 'DE_COBRO'`,
          [id_proyecto]
        );
        if (Number(activosCountRes.rows[0]?.total || 0) >= 2) {
          return res.status(400).json({
            success: false,
            code: 'EDP_DESTINO_REQUERIDO',
            message: 'Este servicio posee múltiples Estados de Pago activos. Debe seleccionar explícitamente a qué EDP se asocia la factura DTE.'
          });
        }

        const edpActRes = await db.query(
          `SELECT * FROM tedp_estado_pago
           WHERE id_proyecto = $1
             AND COALESCE(estado_edp, '') NOT IN ('ANULADO', 'EMITIDO_INFORMATIVO')
             AND COALESCE(naturaleza_edp, 'DE_COBRO') = 'DE_COBRO'
           ORDER BY
             CASE WHEN estado_edp IN ('EN_CONTABILIDAD', 'FACTURACION_PARCIAL', 'BORRADOR') THEN 0 ELSE 1 END ASC,
             correlativo_edp DESC,
             id_edp DESC
           LIMIT 1`,
          [id_proyecto]
        );
        if (edpActRes.rows.length > 0) {
          targetEdp = edpActRes.rows[0];
        } else {
          // Verificar si sólo tenía un EDP informativo para dar mensaje explícito
          const checkInfoRes = await db.query(
            `SELECT id_edp FROM tedp_estado_pago WHERE id_proyecto = $1 AND naturaleza_edp = 'INFORMATIVO' AND COALESCE(estado_edp, '') != 'ANULADO' LIMIT 1`,
            [id_proyecto]
          );
          if (checkInfoRes.rows.length > 0) {
            return res.status(400).json({
              success: false,
              message: 'Rechazo Contable: Este servicio sólo cuenta con un EDP Informativo (no facturable). Emita un EDP de Cobro antes de asociar Facturas DTE.'
            });
          }
          return res.status(400).json({
            success: false,
            message: 'Debe emitir un Estado de Pago de Cobro antes de registrar una Factura DTE.'
          });
        }
      }

      const RUTS_HOLDING_CLEAN = {
        '520041621': { id: 9, nombre: 'Grúas San Pablo' },
        '762095343': { id: 7, nombre: 'Bestmaq' },
        '762185768': { id: 8, nombre: 'Logística del Sur' },
        '782545353': { id: 11, nombre: 'Royal Rental' }
      };

      const limpiarRutKey = r => String(r || '').replace(/[^0-9kK]/g, '').toUpperCase();

      // Validación 1 (R-2 Fail-Closed): Emisor debe pertenecer al Holding GSP
      const rutEmisorLimpio = limpiarRutKey(factura.rut_emisor);
      if (!rutEmisorLimpio || !RUTS_HOLDING_CLEAN[rutEmisorLimpio]) {
        return res.status(400).json({
          success: false,
          message: `Rechazo Contable: El emisor de la factura (${factura.empresa_facturadora || 'Desconocido'}, RUT ${factura.rut_emisor || 'No especificado'}) no pertenece al holding autorizado (Grúas San Pablo, Bestmaq, Logística del Sur, Royal Rental).`
        });
      }

      // Validación 2 (R-1 Fail-Closed): Calce Mandante Receptor Obligatorio
      const rutReceptorLimpio = limpiarRutKey(factura.cliente_receptor_rut);
      const rutClienteOtLimpio = limpiarRutKey(proyecto.cliente_rut);
      if (!rutReceptorLimpio || !rutClienteOtLimpio || rutReceptorLimpio !== rutClienteOtLimpio) {
        return res.status(400).json({
          success: false,
          message: `Rechazo Contable: La factura N° ${factura.folio_dte || factura.factura_numero} está emitida al RUT ${factura.cliente_receptor_rut || 'Desconocido'} (${factura.cliente_receptor_nombre || 'Desconocido'}), pero este servicio corresponde al cliente ${proyecto.cliente_nombre} (RUT ${proyecto.cliente_rut || 'No definido'}). No se permite asociar DTEs incongruentes o de clientes ajenos.`
        });
      }

      const folioLimpio = String(factura.folio_dte || factura.factura_numero || '').replace(/\./g, '').trim();
      const fechaEmi = factura.fecha_emision || factura.fecha_facturacion || new Date().toISOString().split('T')[0];
      const neto = Math.round(Number(factura.monto_neto) || 0);
      const exento = Math.round(Number(factura.monto_exento) || 0);
      const iva = factura.monto_iva !== undefined ? Math.round(Number(factura.monto_iva)) : Math.round(neto * 0.19);
      const total = factura.monto_total !== undefined
        ? Math.round(Number(factura.monto_total))
        : (factura.monto_bruto !== undefined ? Math.round(Number(factura.monto_bruto)) : (neto + exento + iva));

      const modalidad = factura.modalidad_facturacion || (declarar_facturado ? 'CIERRE_TOTAL' : 'PARCIAL_CUOTA');
      const archivoUrlDte = factura.archivo_url || factura.archivo?.url || null;
      const nombreArchDte = factura.nombre_archivo || factura.archivo?.nombre || null;
      const empresaFact = factura.empresa_facturadora || RUTS_HOLDING_CLEAN[rutEmisorLimpio]?.nombre || 'Grúas San Pablo';
      const rutEmisorFmt = factura.rut_emisor || '52.004.162-1';
      const rutRecFmt = factura.cliente_receptor_rut || proyecto.cliente_rut;
      const nomRecFmt = factura.cliente_receptor_nombre || proyecto.cliente_nombre;
      const formatoDet = factura.formato_detectado || 'LAUDUS';
      const obsDte = factura.observaciones || '';

      // Upsert relacional evitando duplicar mismo id_edp + folio_dte
      const existDteRes = await db.query(
        'SELECT id_factura_dte FROM tedp_factura_dte WHERE id_edp = $1 AND folio_dte = $2 LIMIT 1',
        [targetEdp.id_edp, folioLimpio]
      );

      if (existDteRes.rows.length > 0) {
        await db.query(`
          UPDATE tedp_factura_dte
          SET rut_emisor = $1,
              razon_social_emisor = $2,
              rut_receptor = $3,
              razon_social_receptor = $4,
              fecha_emision = $5,
              fecha_vencimiento = $6,
              monto_neto = $7,
              monto_iva = $8,
              monto_total = $9,
              archivo_url = COALESCE($10, archivo_url),
              nombre_archivo = COALESCE($11, nombre_archivo),
              formato_detectado = $12,
              observaciones = $13,
              registrado_por = COALESCE($14, registrado_por)
          WHERE id_factura_dte = $15;
        `, [
          rutEmisorFmt, empresaFact, rutRecFmt, nomRecFmt, fechaEmi, factura.fecha_vencimiento || null,
          neto, iva, total, archivoUrlDte, nombreArchDte, formatoDet, obsDte, effectiveUserId || null,
          existDteRes.rows[0].id_factura_dte
        ]);
      } else {
        await db.query(`
          INSERT INTO tedp_factura_dte (
            id_edp, id_proyecto, folio_dte, tipo_dte, rut_emisor, razon_social_emisor,
            rut_receptor, razon_social_receptor, fecha_emision, fecha_vencimiento,
            monto_neto, monto_iva, monto_total, archivo_url, nombre_archivo, formato_detectado, observaciones, registrado_por
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18);
        `, [
          targetEdp.id_edp, id_proyecto, folioLimpio, 33, rutEmisorFmt, empresaFact,
          rutRecFmt, nomRecFmt, fechaEmi, factura.fecha_vencimiento || null,
          neto, iva, total, archivoUrlDte, nombreArchDte, formatoDet, obsDte, effectiveUserId || null
        ]);
      }

      const dteListRes = await db.query(
        'SELECT * FROM tedp_factura_dte WHERE id_edp = $1 ORDER BY id_factura_dte ASC',
        [targetEdp.id_edp]
      );
      facturasEdpRel = dteListRes.rows || [];

      const sumaNetoEdp = facturasEdpRel.reduce((acc, f) => acc + Math.round(Number(f.monto_neto || 0)), 0);
      const sumaIvaEdp = facturasEdpRel.reduce((acc, f) => acc + Math.round(Number(f.monto_iva || 0)), 0);
      const sumaTotalEdp = facturasEdpRel.reduce((acc, f) => acc + Math.round(Number(f.monto_total || 0)), 0);
      const foliosConcatenados = facturasEdpRel.map(f => f.folio_dte).filter(Boolean).join(', ');
      const ultDteRow = facturasEdpRel[facturasEdpRel.length - 1] || null;

      // REGLA DE ORO (INV-EDP-20): Prohibido declarar FACTURADO_CONFORME ni cerrar OT sin firma FES de Contabilidad (Maritza Seguel)
      const tieneAprobacionConta = Boolean(targetEdp.id_user_firma_2 || targetEdp.firma_2_contabilidad);
      pendienteAprobacionContaDte = !tieneAprobacionConta;
      const montoNetoEdp = Math.round(Number(targetEdp.monto_neto || 0));
      const cubreMontoEdp = (montoNetoEdp > 0 && sumaNetoEdp >= montoNetoEdp) || Boolean(declarar_facturado || modalidad === 'CIERRE_TOTAL');

      let nuevoEstadoEdp = 'EN_CONTABILIDAD';
      let nuevoPasoEdp = 2;
      if (tieneAprobacionConta && cubreMontoEdp) {
        nuevoEstadoEdp = 'FACTURADO_CONFORME';
        nuevoPasoEdp = 3;
      } else if (!cubreMontoEdp && sumaNetoEdp > 0) {
        nuevoEstadoEdp = 'FACTURACION_PARCIAL';
        nuevoPasoEdp = 2;
      } else {
        nuevoEstadoEdp = 'EN_CONTABILIDAD';
        nuevoPasoEdp = 2;
      }

      const updEdpRes = await db.query(`
        UPDATE tedp_estado_pago
        SET estado_edp = $1,
            paso_actual = $2,
            folio_factura_erp = $3,
            fecha_facturacion_erp = $4,
            archivo_factura_pdf_path = COALESCE($5, archivo_factura_pdf_path),
            facturas_dte = NULL
        WHERE id_edp = $6
        RETURNING *;
      `, [
        nuevoEstadoEdp,
        nuevoPasoEdp,
        foliosConcatenados || folioLimpio,
        ultDteRow?.fecha_emision || fechaEmi,
        ultDteRow?.archivo_url || archivoUrlDte,
        targetEdp.id_edp
      ]);
      targetEdpFinal = updEdpRes.rows[0] || targetEdp;

      // Q1=B: Si ya tenía Firma Hito 2 FES, regenerar nuevo PDF inmutable estampando el folio DTE sobre el snapshot congelado
      if (Boolean(targetEdpFinal.id_user_firma_2) && esEdpSelladoFes(targetEdpFinal)) {
        try {
          await regenerarPdfSelladoDesdeCongelado(targetEdpFinal.id_edp, req.user?.id_user || 1, db);
        } catch (errDtePdf) {
          console.warn('[EDP_DTE_PDF_STAMP] Advertencia estampando DTE sobre snapshot:', errDtePdf.message);
        }
      }

      // REQ-1256 (Cero cierres autónomos): Solo promover 6 -> 7 si Yiara ya cerró operativamente (>= 6),
      // 0 reportes comerciales libres, 0 EDPs pendientes y 0 ITS abiertos.
      if (nuevoEstadoEdp === 'FACTURADO_CONFORME') {
        const prjEstRes = await db.query(
          'SELECT id_proyecto_estado, json_field FROM tpry_proyecto WHERE id_proyecto = $1',
          [id_proyecto]
        );
        const proyectoActual = prjEstRes.rows[0] || {};
        const habilitadoCerrarOt = Number(proyectoActual.id_proyecto_estado || 0) >= 6;

        if (habilitadoCerrarOt) {
          const [libRes, pendEdpRes, itsAbiertosRes] = await Promise.all([
            db.query(
              `SELECT COUNT(*)::int AS libres
               FROM tedp_reporte_avance
               WHERE id_proyecto = $1 AND id_edp IS NULL AND COALESCE(estado_reporte, '') != 'ANULADO'
                 AND COALESCE(es_reporte_interno, false) = false`,
              [id_proyecto]
            ),
            db.query(
              `SELECT COUNT(*)::int AS pendientes
               FROM tedp_estado_pago
               WHERE id_proyecto = $1
                 AND id_edp != $2
                 AND COALESCE(estado_edp, '') IN ('BORRADOR', 'EN_CONTABILIDAD', 'FACTURACION_PARCIAL', 'OBSERVADO_CONTABILIDAD')`,
              [id_proyecto, targetEdp.id_edp]
            ),
            db.query(
              `SELECT COUNT(*)::int AS abiertos
               FROM tits_informe_termino
               WHERE id_proyecto = $1
                 AND UPPER(COALESCE(estado_its, '')) IN ('BORRADOR', 'EN_CORRECCION', 'EN_REVISION_OPERACIONES', 'EN_REVISION_CONTABILIDAD')`,
              [id_proyecto]
            )
          ]);
          if (
            Number(libRes.rows[0]?.libres || 0) === 0 &&
            Number(pendEdpRes.rows[0]?.pendientes || 0) === 0 &&
            Number(itsAbiertosRes.rows[0]?.abiertos || 0) === 0
          ) {
            nuevoEstado = 7;
          }
        }
      }

      dteRecienRegistrado = {
        folio_dte: folioLimpio,
        empresa_facturadora: empresaFact,
        fecha_emision: fechaEmi,
        monto_neto: neto,
        monto_iva: iva,
        monto_total: total,
        numero_oc_referenciada: factura.numero_oc_referenciada || factura.numero_oc_principal || (oc && oc.numero_oc) || jsonField.oc_v1?.numero_oc || null,
        archivo_url: archivoUrlDte,
        nombre_archivo: nombreArchDte,
        fecha_registro: new Date().toISOString()
      };

      liquidacionResp = {
        id_edp: targetEdp.id_edp,
        hes_oc_numero: dteRecienRegistrado.numero_oc_referenciada || 'S/OC - ASUME EDP',
        factura_numero: foliosConcatenados,
        fecha_facturacion: ultDteRow?.fecha_emision || fechaEmi,
        monto_facturado_neto: sumaNetoEdp,
        monto_facturado_iva: sumaIvaEdp,
        monto_facturado_bruto: sumaTotalEdp,
        cantidad_facturas: facturasEdpRel.length,
        estado_financiero: nuevoEstadoEdp
      };
    }

    // Persistir cambios en tpry_proyecto:
    // - json_field SOLO se actualiza si se registró una OC (cero escritura de liquidacion_v1, liquidacion_guardada, facturas_dte ni edp_flujo_v1)
    if (ocRecienRegistrada) {
      await db.query(
        'UPDATE tpry_proyecto SET id_proyecto_estado = $1, json_field = $2 WHERE id_proyecto = $3',
        [nuevoEstado, JSON.stringify(jsonField), id_proyecto]
      );
    } else if (nuevoEstado !== proyecto.id_proyecto_estado) {
      await db.query(
        'UPDATE tpry_proyecto SET id_proyecto_estado = $1 WHERE id_proyecto = $2',
        [nuevoEstado, id_proyecto]
      );
    }

    // Consultar estado relacional del EDP para notificaciones y respuesta
    let edpRelActual = null;
    if (targetEdpFinal?.id_edp || req.body.id_edp) {
      edpRelActual = await obtenerEdpConFirmantesPorId(db, targetEdpFinal?.id_edp || Number(req.body.id_edp));
    } else {
      const ultEdpRel = await db.query(
        `SELECT id_edp FROM tedp_estado_pago WHERE id_proyecto = $1 AND COALESCE(estado_edp, '') != 'ANULADO' ORDER BY correlativo_edp DESC, id_edp DESC LIMIT 1`,
        [id_proyecto]
      );
      if (ultEdpRel.rows[0]?.id_edp) {
        edpRelActual = await obtenerEdpConFirmantesPorId(db, ultEdpRel.rows[0].id_edp);
      }
    }
    if (edpRelActual && facturasEdpRel.length === 0) {
      const dRes = await db.query('SELECT * FROM tedp_factura_dte WHERE id_edp = $1 ORDER BY id_factura_dte ASC', [edpRelActual.id_edp]);
      facturasEdpRel = dRes.rows || [];
    }

    const sumaNetoRelResp = facturasEdpRel.reduce((acc, f) => acc + Math.round(Number(f.monto_neto || 0)), 0);
    const crmProy = jsonField.crm_v1 || {};
    const requiereOcActual = Boolean(crmProy.requiere_oc_hes ?? jsonField.datos_generales?.requiere_oc_hes ?? false);
    const tieneOcActual = Boolean((jsonField.ordenes_compra && jsonField.ordenes_compra.length > 0) || jsonField.oc_v1?.numero_oc);
    const flujoRelResp = edpRelActual
      ? reconstruirFlujoEdpRelacional(edpRelActual, {
          requiereOc: requiereOcActual,
          tieneOc: tieneOcActual,
          sumaNetoDte: sumaNetoRelResp,
          cntDte: facturasEdpRel.length
        })
      : null;

    // 3. Si se registró una Orden de Compra, enviar Constancia Formal y Copia del Documento a Contabilidad
    if (ocRecienRegistrada) {
      const baseUrl = process.env.APP_BASE_URL || 'https://servidor.leanglobal.cl';
      const envPrefix = (process.env.APP_ENV === 'prod') ? '/lg-gsp-prod' : '/lg-gsp-dev';
      const edpPdfUrl = edpRelActual?.id_edp
        ? `${baseUrl}${envPrefix}/api/operaciones/edp/${edpRelActual.id_edp}/pdf`
        : `${baseUrl}${envPrefix}/api/operaciones/edp/proyecto/${id_proyecto}/pdf`;
      const edpYaListo = Boolean(flujoRelResp?.firma_2_contabilidad || flujoRelResp?.firma_1_analista);
      const fechaHoraFmt = new Date(ocRecienRegistrada.fecha_registro).toLocaleString('es-CL', { timeZone: 'America/Santiago' });

      const ccList = ['omar.ghiselini@arriendosanpablo.cl', 'logistica@arriendosanpablo.cl'];
      if (emailRegistrador && !ccList.includes(emailRegistrador)) ccList.push(emailRegistrador);

      notificacionService.despacharEmailSmtp({
        para: 'mseguel@arriendosanpablo.cl',
        cc: ccList.join(', '),
        asunto: `[GSP] 📎 Constancia de Recepción OC #${ocRecienRegistrada.numero_oc} — ${proyecto.codi_proyecto} (${proyecto.cliente_nombre})`,
        titulo: `Constancia de Recepción de Orden de Compra: ${proyecto.codi_proyecto}`,
        subtitulo: `Registrada por ${nombreRegistrador} el ${fechaHoraFmt}`,
        contenido: `<p>Se deja constancia formal en el sistema de que <strong>${nombreRegistrador}</strong> ha cargado la <strong>Orden de Compra (OC / HES)</strong> del cliente para el servicio <strong>${proyecto.codi_proyecto}</strong>, remitiendo copia a Contabilidad:</p>
        <div style="background:#0f172a; border:1px solid #334155; border-radius:8px; padding:14px; margin:14px 0; color:#e2e8f0;">
          <p style="margin:4px 0;"><strong>Cliente Mandante:</strong> ${proyecto.cliente_nombre} (${proyecto.cliente_rut || 'S/R'})</p>
          <p style="margin:4px 0;"><strong>N° Orden de Compra / HES:</strong> <span style="color:#38bdf8; font-weight:bold;">${ocRecienRegistrada.numero_oc}</span></p>
          <p style="margin:4px 0;"><strong>Fecha Emisión OC:</strong> ${ocRecienRegistrada.fecha_emision}</p>
          <p style="margin:4px 0;"><strong>Monto Neto OC:</strong> $${Number(ocRecienRegistrada.monto_neto || 0).toLocaleString('es-CL')}</p>
          <p style="margin:4px 0;"><strong>Archivo Adjunto:</strong> ${ocRecienRegistrada.archivo?.nombre || 'Respaldo registrado en sistema'}</p>
          <p style="margin:4px 0;"><strong>Registrado por:</strong> ${nombreRegistrador} (${fechaHoraFmt})</p>
          ${ocRecienRegistrada.observaciones ? `<p style="margin:4px 0;"><strong>Observaciones:</strong> ${ocRecienRegistrada.observaciones}</p>` : ''}
        </div>
        ${ocRecienRegistrada.rut_discrepante ? `
        <div style="background:#78350f; border:2px solid #f59e0b; border-radius:8px; padding:12px; margin:12px 0; color:#fef3c7;">
          <strong>ALERTA DE RUT DIFERENTE EN OC:</strong> ${ocRecienRegistrada.detalle_alerta_rut || ('RUT detectado: ' + (ocRecienRegistrada.rut_emisor_oc || 'N/A'))}
        </div>` : ''}
        ${edpYaListo ? `
        <div style="background:#064e3b; border:1px solid #10b981; border-radius:8px; padding:12px; margin:12px 0; color:#ecfdf5;">
          🟢 <strong>LISTO PARA FACTURAR INMEDIATAMENTE:</strong> El Estado de Pago de este servicio ya cuenta con validación en sistema y ahora dispone de su Orden de Compra respaldada. Contabilidad puede emitir la Factura DTE de inmediato.
        </div>` : `
        <div style="background:#1e293b; border:1px solid #475569; border-radius:8px; padding:12px; margin:12px 0; color:#cbd5e1;">
          ℹ️ La Orden de Compra ya quedó resguardada en el expediente digital de la OT. Apenas Control de Gestión y Contabilidad validen el EDP, el servicio quedará habilitado para facturar de inmediato.
        </div>`}`,
        botonTexto: 'VER CARÁTULA Y DOSSIER EDP',
        botonUrl: edpPdfUrl
      }).catch(e => console.warn('[EDP Mail Constancia OC]', e.message));
    }

    // 4. Si se registró una Factura DTE:
    //    a) Si falta aprobación FES Contabilidad, notificar a Maritza Seguel con Deep Link directo a Carátula
    //    b) Notificar al Ejecutivo Comercial con PDF adjunto
    if (dteRecienRegistrado) {
      const baseUrl = process.env.APP_BASE_URL || 'https://servidor.leanglobal.cl';
      const envPrefix = (process.env.APP_ENV === 'prod' || process.env.DB_SCHEMA === 'sch_leangsp_prod') ? '/lg-gsp-prod' : '/lg-gsp-dev';
      const vendedorEmail = String(jsonField.crm_v1?.vendedor_email || jsonField.vendedor_email || proyecto.creador_email || '').trim();
      const vendedorNombre = jsonField.crm_v1?.vendedor_nombre || jsonField.vendedor_nombre || proyecto.creador_nombre || 'Ejecutivo Comercial';

      let attachments = [];
      let botonUrl = edpRelActual?.id_edp
        ? `${baseUrl}${envPrefix}/api/operaciones/edp/${edpRelActual.id_edp}/pdf`
        : `${baseUrl}${envPrefix}/api/operaciones/edp/proyecto/${id_proyecto}/pdf`;
      const rawArchUrl = String(dteRecienRegistrado.archivo_url || '').trim();
      const pdfFileName = rawArchUrl ? path.basename(rawArchUrl) : '';
      if (pdfFileName && pdfFileName.toLowerCase().endsWith('.pdf')) {
        botonUrl = `${baseUrl}${envPrefix}/api/operaciones/edp/dte-pdf/${pdfFileName}`;
        const fullPdfPath = path.join(__dirname, '../../uploads/dte_facturas', pdfFileName);
        if (fs.existsSync(fullPdfPath)) {
          attachments = [{
            filename: dteRecienRegistrado.nombre_archivo || (`Factura_${dteRecienRegistrado.folio_dte}.pdf`),
            path: fullPdfPath,
            contentType: 'application/pdf'
          }];
        }
      }

      if (pendienteAprobacionContaDte && targetEdpFinal?.id_edp) {
        const deepLinkAprobConta = notificacionService.construirDeepLink({
          tipoApp: 'WEB',
          ruta: 'torre',
          params: { view: 'contabilidad', id_proyecto, id_edp: targetEdpFinal.id_edp, accion: 'caratula' }
        });
        notificacionService.despacharEmailSmtp({
          para: 'mseguel@arriendosanpablo.cl',
          cc: (emailRegistrador && emailRegistrador !== 'mseguel@arriendosanpablo.cl') ? emailRegistrador : undefined,
          asunto: `[GSP] 🔏 Factura DTE #${dteRecienRegistrado.folio_dte} Cargada en ${targetEdpFinal.numero_edp} (${proyecto.codi_proyecto}) — Pendiente Aprobación FES`,
          titulo: `Pendiente Aprobación Formal FES en Contabilidad: ${targetEdpFinal.numero_edp}`,
          subtitulo: `${nombreRegistrador} cargó Factura DTE #${dteRecienRegistrado.folio_dte} (${proyecto.codi_proyecto})`,
          contenido: `<p>Estimada <strong>Maritza Seguel</strong>:</p>
          <p><strong>${nombreRegistrador}</strong> cargó la Factura DTE <strong>#${dteRecienRegistrado.folio_dte}</strong> en el Estado de Pago <strong>${targetEdpFinal.numero_edp}</strong> de la Orden de Trabajo <strong>${proyecto.codi_proyecto}</strong> (Cliente: <strong>${proyecto.cliente_nombre}</strong>).</p>
          <div style="background:#0f172a; border:1px solid #f59e0b; border-radius:8px; padding:14px; margin:14px 0; color:#e2e8f0;">
            <p style="margin:4px 0;"><strong>Folio DTE Cargado:</strong> <span style="color:#fbbf24; font-weight:bold;">#${dteRecienRegistrado.folio_dte}</span></p>
            <p style="margin:4px 0;"><strong>Estado de Pago:</strong> ${targetEdpFinal.numero_edp}</p>
            <p style="margin:4px 0;"><strong>Monto Neto DTE:</strong> $${Number(dteRecienRegistrado.monto_neto || 0).toLocaleString('es-CL')}</p>
            <p style="margin:4px 0;"><strong>Estado Actual:</strong> Pendiente su <strong>Aprobación Formal FES en Contabilidad</strong></p>
          </div>
          <p>Ingrese directamente al módulo de Contabilidad mediante el botón inferior para revisar la carátula y estampar su Firma FES de aprobación.</p>`,
          botonTexto: 'REVISAR Y APROBAR EDP CON FIRMA FES',
          botonUrl: deepLinkAprobConta
        }).catch(e => console.warn('[EDP Mail Pendiente Aprobación Conta]', e.message));
      }

      if (vendedorEmail && vendedorEmail.includes('@')) {
        const fechaHoraDteFmt = new Date(dteRecienRegistrado.fecha_registro || Date.now()).toLocaleString('es-CL', { timeZone: 'America/Santiago' });
        notificacionService.despacharEmailSmtp({
          para: vendedorEmail,
          cc: (emailRegistrador && emailRegistrador !== vendedorEmail) ? emailRegistrador : undefined,
          asunto: `[GSP] Factura DTE #${dteRecienRegistrado.folio_dte} Emitida — ${proyecto.codi_proyecto} (${proyecto.cliente_nombre})`,
          titulo: `Factura DTE #${dteRecienRegistrado.folio_dte} Emitida: ${proyecto.codi_proyecto}`,
          subtitulo: `Registrada por ${nombreRegistrador} para ${vendedorNombre} (${fechaHoraDteFmt})`,
          contenido: `<p>Estimado/a <strong>${vendedorNombre}</strong>, Contabilidad ha emitido y registrado la siguiente <strong>Factura DTE</strong> para el servicio <strong>${proyecto.codi_proyecto}</strong>:</p>
          <div style="background:#0f172a; border:1px solid #334155; border-radius:8px; padding:14px; margin:14px 0; color:#e2e8f0;">
            <p style="margin:4px 0;"><strong>Folio DTE:</strong> <span style="color:#38bdf8; font-weight:bold;">#${dteRecienRegistrado.folio_dte}</span></p>
            <p style="margin:4px 0;"><strong>Estado de Pago:</strong> ${edpRelActual?.numero_edp || '-'}</p>
            <p style="margin:4px 0;"><strong>Empresa Emisora:</strong> ${dteRecienRegistrado.empresa_facturadora || 'Grúas San Pablo'}</p>
            <p style="margin:4px 0;"><strong>Cliente Mandante:</strong> ${proyecto.cliente_nombre} (${proyecto.cliente_rut || 'S/R'})</p>
            <p style="margin:4px 0;"><strong>Fecha Emisión:</strong> ${dteRecienRegistrado.fecha_emision || '-'}</p>
            <p style="margin:4px 0;"><strong>Monto Neto:</strong> $${Number(dteRecienRegistrado.monto_neto || 0).toLocaleString('es-CL')}</p>
            <p style="margin:4px 0;"><strong>IVA (19%):</strong> $${Number(dteRecienRegistrado.monto_iva || 0).toLocaleString('es-CL')}</p>
            <p style="margin:4px 0;"><strong>Total Bruto:</strong> <strong style="color:#10b981;">$${Number(dteRecienRegistrado.monto_total || 0).toLocaleString('es-CL')}</strong></p>
            <p style="margin:4px 0;"><strong>OC Referenciada:</strong> ${dteRecienRegistrado.numero_oc_referenciada || 'S/OC'}</p>
          </div>`,
          botonTexto: 'VER FACTURA DTE (PDF)',
          botonUrl,
          attachments
        }).catch(e => console.warn('[EDP Mail Factura DTE]', e.message));
      }
    }

    const montoNetoEdpResp = Math.round(Number(edpRelActual?.monto_neto || 0));
    const estadoEdpFinalResp = edpRelActual?.estado_edp || null;
    const mensajeRespuestaSoporte = factura
      ? (estadoEdpFinalResp === 'FACTURADO_CONFORME'
          ? `Factura DTE #${dteRecienRegistrado?.folio_dte || ''} registrada y Estado de Pago declarado Facturado Conforme (con Aprobación FES de Contabilidad).`
          : `Factura DTE #${dteRecienRegistrado?.folio_dte || ''} registrada exitosamente en ${edpRelActual?.numero_edp || 'EDP'}. Queda pendiente la Aprobación Formal FES de Contabilidad (Maritza Seguel).`)
      : (ocRecienRegistrada
          ? `Orden de Compra #${ocRecienRegistrada.numero_oc} registrada y enviada con constancia a Contabilidad.`
          : 'Soporte documental guardado exitosamente');

    res.status(200).json({
      success: true,
      message: mensajeRespuestaSoporte,
      data: {
        id_proyecto,
        id_edp: edpRelActual?.id_edp || null,
        estado_edp: estadoEdpFinalResp,
        aprobado_contabilidad: flujoRelResp?.aprobado_contabilidad ?? false,
        subestado_contabilidad: flujoRelResp?.subestado_contabilidad ?? null,
        id_proyecto_estado: nuevoEstado,
        oc: jsonField.oc_v1 || null,
        ordenes_compra: jsonField.ordenes_compra || [],
        facturas_dte: facturasEdpRel,
        monto_facturado_edp: sumaNetoRelResp,
        saldo_pendiente_edp: Math.max(0, montoNetoEdpResp - sumaNetoRelResp),
        edp_flujo_v1: flujoRelResp,
        liquidacion: liquidacionResp
      }
    });
  } catch (error) {
    console.error('[EDP_SOPORTE_DOC] Error al guardar soporte documental:', error);
    res.status(500).json({ success: false, message: 'Error interno al guardar soporte documental', error: error.message });
  }
};

// 11.C Eliminar una Factura DTE individual asociada a un id_edp en tedp_factura_dte (SPEC-141)
//      Ruta: DELETE /api/operaciones/edp/:id_edp/dte/:id_factura_dte
exports.eliminarFacturaDteEdp = async (req, res) => {
  try {
    const idEdp = Number(req.params.id_edp);
    const idFacturaDte = Number(req.params.id_factura_dte);
    if (!idEdp || !idFacturaDte) {
      return res.status(400).json({ success: false, message: 'id_edp e id_factura_dte son requeridos y deben ser numéricos.' });
    }

    const edpRes = await db.query('SELECT * FROM tedp_estado_pago WHERE id_edp = $1', [idEdp]);
    if (edpRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Estado de Pago no encontrado.' });
    }
    const edp = edpRes.rows[0];
    const esEdpCerradoConFirma2 = edp.estado_edp === 'FACTURADO_CONFORME' && Boolean(edp.id_user_firma_2 || edp.firma_2_contabilidad);
    let adminDesvinculoCtx = null;

    // DEV-17 / INV-EDP-25: Si el EDP ya está cerrado en FACTURADO_CONFORME con Firma 2 FES,
    // SOLO ADMIN puede desvincular una Factura DTE (ej. tras Nota de Crédito) exigiendo Motivo + PIN FES.
    if (esEdpCerradoConFirma2) {
      const authUser = await verificarUsuarioJwtRequest(req, db);
      if (!authUser) {
        return res.status(401).json({
          success: false,
          code: req._jwtAuthError || 'NO_AUTENTICADO',
          message: 'Tu sesión ha expirado o no es válida. Inicia sesión nuevamente para continuar.'
        });
      }
      if (!esUsuarioSoloAdminReversa(authUser)) {
        return res.status(403).json({
          success: false,
          code: 'SOLO_ADMIN_AUTORIZADO',
          message: 'No se puede eliminar una Factura DTE de un Estado de Pago ya cerrado y firmado con PIN FES por Contabilidad. Solo un Administrador puede desvincularla con PIN FES.'
        });
      }

      const motivoDesv = String(req.body?.motivo || req.query?.motivo || '').trim();
      const passFesDesv = String(req.body?.pass_fes || req.body?.pass_hash_fes || req.query?.pass_fes || '').trim();
      if (motivoDesv.length < 10) {
        return res.status(400).json({
          success: false,
          code: 'MOTIVO_OBLIGATORIO',
          message: 'Debe indicar el motivo o N° de Nota de Crédito (mínimo 10 caracteres) para desvincular la Factura DTE.'
        });
      }
      if (!passFesDesv) {
        return res.status(401).json({
          success: false,
          code: 'PIN_FES_INCORRECTO',
          message: 'Debe ingresar su PIN FES de 4 dígitos para desvincular la Factura DTE.'
        });
      }

      const adminPinRes = await db.query(
        'SELECT id_user, name_frst, apellido_pat, email, pass_hash_fes FROM tsec_users WHERE id_user = $1',
        [authUser.id_user]
      );
      const adminPinRow = adminPinRes.rows[0] || {};
      const hashEnrolado = adminPinRow.pass_hash_fes;
      const nombreAdminDesv = `${adminPinRow.name_frst || ''} ${adminPinRow.apellido_pat || ''}`.trim() || adminPinRow.email || authUser.nombre_usuario || `ID #${authUser.id_user}`;
      const emailAdminDesv = adminPinRow.email || authUser.email || 'sin correo';
      if (!hashEnrolado) {
        return res.status(400).json({
          success: false,
          code: 'SIN_PIN_FES',
          message: `La cuenta activa ${nombreAdminDesv} (${emailAdminDesv}) no tiene un PIN FES enrolado.`
        });
      }
      const pinValidoDesv = await verificarPinFesContraHash(passFesDesv, hashEnrolado);
      if (!pinValidoDesv) {
        return res.status(401).json({
          success: false,
          code: 'PIN_INVALIDO',
          message: `PIN de firma FES incorrecto para la sesión activa de ${nombreAdminDesv} (${emailAdminDesv}). Verifique el PIN enrolado en esta cuenta.`
        });
      }

      adminDesvinculoCtx = {
        authUser,
        motivo: motivoDesv,
        codigo_fes: `FES-REV-DTE-${idEdp}-${idFacturaDte}-${authUser.id_user}-${Date.now().toString(36).toUpperCase()}`
      };
    }

    const delRes = await db.query(
      'DELETE FROM tedp_factura_dte WHERE id_factura_dte = $1 AND id_edp = $2 RETURNING *',
      [idFacturaDte, idEdp]
    );
    if (delRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Factura DTE no encontrada en este Estado de Pago.' });
    }
    const facturaEliminada = delRes.rows[0];

    const remRes = await db.query(
      'SELECT * FROM tedp_factura_dte WHERE id_edp = $1 ORDER BY id_factura_dte ASC',
      [idEdp]
    );
    const facturasRemanentes = remRes.rows || [];
    const sumaNeto = facturasRemanentes.reduce((acc, f) => acc + Math.round(Number(f.monto_neto || 0)), 0);
    const montoNetoEdp = Math.round(Number(edp.monto_neto || 0));

    let nuevoFolio = null;
    let nuevaFechaFact = null;
    let nuevoArchPdf = null;
    let nuevoEstadoEdp = 'EN_CONTABILIDAD';
    let nuevoPaso = 2;

    if (facturasRemanentes.length === 0) {
      if (edp.id_user_firma_1 || edp.id_user_firma_2) {
        nuevoEstadoEdp = 'EN_CONTABILIDAD';
        nuevoPaso = 2;
      } else {
        nuevoEstadoEdp = 'BORRADOR';
        nuevoPaso = 1;
      }
    } else {
      nuevoFolio = facturasRemanentes.map(f => f.folio_dte).filter(Boolean).join(', ');
      const ult = facturasRemanentes[facturasRemanentes.length - 1];
      nuevaFechaFact = ult?.fecha_emision || null;
      nuevoArchPdf = ult?.archivo_url || null;
      if (montoNetoEdp > 0 && sumaNeto >= montoNetoEdp && Boolean(edp.id_user_firma_2)) {
        nuevoEstadoEdp = 'FACTURADO_CONFORME';
        nuevoPaso = 3;
      } else if (montoNetoEdp > 0 && sumaNeto >= montoNetoEdp) {
        nuevoEstadoEdp = 'EN_CONTABILIDAD';
        nuevoPaso = 2;
      } else {
        nuevoEstadoEdp = 'FACTURACION_PARCIAL';
        nuevoPaso = 2;
      }
    }

    await db.query(
      `UPDATE tedp_estado_pago
       SET folio_factura_erp = $1,
           fecha_facturacion_erp = $2,
           archivo_factura_pdf_path = $3,
           estado_edp = $4,
           paso_actual = $5,
           facturas_dte = NULL
       WHERE id_edp = $6`,
      [nuevoFolio, nuevaFechaFact, nuevoArchPdf, nuevoEstadoEdp, nuevoPaso, idEdp]
    );

    if (Boolean(edp.id_user_firma_2)) {
      try {
        await regenerarPdfSelladoDesdeCongelado(idEdp, req.user?.id_user || 1, db);
      } catch (errDelDtePdf) {
        console.warn('[EDP_DEL_DTE_PDF_STAMP] Advertencia actualizando PDF sellado tras eliminar DTE:', errDelDtePdf.message);
      }
    }

    if (nuevoEstadoEdp !== 'FACTURADO_CONFORME') {
      await db.query(
        `UPDATE tpry_proyecto
         SET id_proyecto_estado = CASE WHEN id_proyecto_estado = 7 THEN 6 ELSE id_proyecto_estado END,
             archivado_biblioteca = false
         WHERE id_proyecto = $1
           AND (id_proyecto_estado = 7 OR COALESCE(archivado_biblioteca, false) = true)`,
        [edp.id_proyecto]
      );
    }

    if (adminDesvinculoCtx) {
      try {
        const snapDte = {
          factura_desvinculada: facturaEliminada,
          edp_numero: edp.numero_edp,
          monto_neto_edp: montoNetoEdp,
          facturas_remanentes_count: facturasRemanentes.length,
          id_user_firma_1: edp.id_user_firma_1 || null,
          codigo_fes_1: edp.codigo_fes_1 || null,
          id_user_firma_2: edp.id_user_firma_2 || null,
          codigo_fes_2: edp.codigo_fes_2 || null
        };
        const logDteIns = await db.query(
          `INSERT INTO tcfg_reversa_documento_log (
             tipo_documento, id_proyecto, id_its, id_edp, folio_documento,
             nivel_reversa, estado_anterior, estado_nuevo, motivo,
             id_user_ejecutor, nombre_ejecutor, email_ejecutor, codigo_fes_reversa, snapshot_firmas_prev
           ) VALUES (
             'EDP_DTE', $1, NULL, $2, $3,
             'DESVINCULAR_DTE_CERRADO', $4, $5, $6,
             $7, $8, $9, $10, $11::jsonb
           ) RETURNING id_reversa`,
          [
            edp.id_proyecto,
            idEdp,
            `${edp.numero_edp || `EDP-${idEdp}`} / DTE ${facturaEliminada?.folio_dte || idFacturaDte}`,
            edp.estado_edp || 'FACTURADO_CONFORME',
            nuevoEstadoEdp,
            adminDesvinculoCtx.motivo,
            adminDesvinculoCtx.authUser.id_user,
            adminDesvinculoCtx.authUser.nombre_usuario,
            adminDesvinculoCtx.authUser.email || null,
            adminDesvinculoCtx.codigo_fes,
            JSON.stringify(snapDte)
          ]
        );
        const idRevDte = logDteIns.rows[0]?.id_reversa;

        const proyInfoRes = await db.query(
          `SELECT p.codi_proyecto, COALESCE(c.razon_social, c.name_empresa, 'Cliente') AS cliente_nombre
           FROM tpry_proyecto p
           LEFT JOIN tpar_empresas c ON p.id_empresa_cliente = c.id_empresa
           WHERE p.id_proyecto = $1`,
          [edp.id_proyecto]
        );
        const pInfo = proyInfoRes.rows[0] || { codi_proyecto: `OT-${edp.id_proyecto}`, cliente_nombre: 'Cliente' };

        const destDteRes = await db.query(
          `SELECT DISTINCT LOWER(TRIM(u.email)) AS email
           FROM tsec_users u
           LEFT JOIN tsec_user_roles ur ON u.id_user = ur.id_user
           WHERE COALESCE(u.activo, true) = true
             AND u.email IS NOT NULL
             AND u.email LIKE '%@%'
             AND (
               u.id_user IN (61, 65, 88, $1, $2)
               OR ur.id_rol IN (6, 33)
               OR u.email ILIKE 'controlflota@%'
               OR u.email ILIKE 'mseguel@%'
               OR u.email ILIKE 'crain@%'
             )`,
          [Number(edp.id_user_firma_1 || 0), Number(edp.id_user_firma_2 || 0)]
        );
        const paraSetDte = new Set(['controlflota@arriendosanpablo.cl', 'mseguel@arriendosanpablo.cl']);
        for (const r of destDteRes.rows || []) {
          if (r.email && r.email.includes('@')) paraSetDte.add(r.email);
        }
        const ccDte = adminDesvinculoCtx.authUser.email && !paraSetDte.has(adminDesvinculoCtx.authUser.email)
          ? [adminDesvinculoCtx.authUser.email]
          : [];
        const deepLinkEdp = notificacionService.construirDeepLink({
          tipoApp: 'WEB',
          ruta: 'torre',
          params: { view: 'contabilidad', id_proyecto: edp.id_proyecto, id_edp: idEdp, accion: 'caratula' }
        });

        const mailDteRes = await notificacionService.despacharEmailSmtp({
          para: Array.from(paraSetDte),
          cc: ccDte,
          asunto: `[GSP REVERSA FES] Factura DTE ${facturaEliminada?.folio_dte || ''} desvinculada de ${edp.numero_edp} (${pInfo.codi_proyecto})`,
          titulo: `Factura DTE Desvinculada con PIN FES: ${edp.numero_edp}`,
          subtitulo: `Ejecutado por Administrador: ${adminDesvinculoCtx.authUser.nombre_usuario}`,
          contenido: `
            <p>Se ha desvinculado de forma controlada la Factura DTE <strong>N° ${facturaEliminada?.folio_dte || idFacturaDte}</strong> del Estado de Pago <strong>${edp.numero_edp}</strong> (${pInfo.codi_proyecto} — ${pInfo.cliente_nombre}).</p>
            <div style="background:#fef3c7; border-left:4px solid #d97706; padding:12px; margin:14px 0; color:#78350f;">
              <strong>Transición EDP:</strong> ${edp.estado_edp} &rarr; ${nuevoEstadoEdp}<br/>
              <strong>Código FES:</strong> ${adminDesvinculoCtx.codigo_fes}<br/>
              <strong>Motivo / Nota de Crédito:</strong> ${adminDesvinculoCtx.motivo}
            </div>
            <p>El EDP ahora permite cargar la factura corregida o ejecutar su reversión controlada.</p>
          `,
          botonTexto: 'ABRIR CARÁTULA EDP',
          botonUrl: deepLinkEdp
        });

        if (idRevDte) {
          await db.query(
            'UPDATE tcfg_reversa_documento_log SET notificacion_correo_ok = $1, destinatarios_correo = $2 WHERE id_reversa = $3',
            [Boolean(mailDteRes?.success), Array.from(paraSetDte).join(', '), idRevDte]
          ).catch(() => {});
        }
      } catch (auditErr) {
        console.warn('[ELIMINAR_DTE_EDP_REL] Advertencia auditando/notificando desvínculo FES:', auditErr.message);
      }
    }

    const { aprobado_contabilidad, subestado_contabilidad } = calcularSubestadoContabilidadEdp(
      { ...edp, estado_edp: nuevoEstadoEdp },
      sumaNeto,
      facturasRemanentes.length
    );

    return res.status(200).json({
      success: true,
      message: 'Factura DTE eliminada exitosamente del Estado de Pago.',
      data: {
        id_edp: idEdp,
        estado_edp: nuevoEstadoEdp,
        aprobado_contabilidad,
        subestado_contabilidad,
        folio_factura_erp: nuevoFolio,
        monto_facturado_edp: sumaNeto,
        saldo_pendiente_edp: Math.max(0, montoNetoEdp - sumaNeto),
        facturas_dte: facturasRemanentes
      }
    });
  } catch (error) {
    console.error('[ELIMINAR_DTE_EDP_REL] Error:', error);
    return res.status(500).json({ success: false, message: 'Error al eliminar factura DTE del Estado de Pago', error: error.message });
  }
};

// Wrapper retrocompatible por id_proyecto -> delega relacionalmente en tedp_factura_dte sin escribir JSON
exports.eliminarFacturaDteEDP = async (req, res) => {
  try {
    const { id_proyecto, id_dte } = req.params;
    const dteLookup = await db.query(
      `SELECT id_factura_dte, id_edp
       FROM tedp_factura_dte
       WHERE id_proyecto = $1
         AND (id_factura_dte::text = $2 OR folio_dte = $2)
       ORDER BY id_factura_dte DESC LIMIT 1`,
      [id_proyecto, String(id_dte)]
    );
    if (dteLookup.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Factura DTE no encontrada.' });
    }
    req.params.id_edp = String(dteLookup.rows[0].id_edp);
    req.params.id_factura_dte = String(dteLookup.rows[0].id_factura_dte);
    return exports.eliminarFacturaDteEdp(req, res);
  } catch (error) {
    console.error('[ELIMINAR_DTE_EDP_WRAPPER] Error:', error);
    return res.status(500).json({ success: false, message: 'Error al eliminar factura DTE', error: error.message });
  }
};

// 12. Perspectiva Contabilidad: Embudo Financiero E2E, Matriz de Calce por Proceso, Horas Personal y Ventas por Equipo (Spec 100 / REQ-1069)
exports.getPerspectivaContabilidad = async (req, res) => {
  try {
    const { id_empresa, _id_empresa, fecha_desde, fecha_hasta, incluir_archivados } = req.query;
    const rawEmp = id_empresa !== undefined && id_empresa !== '' ? id_empresa : _id_empresa;
    const empFilter = (rawEmp && rawEmp !== 'TODAS' && Number(rawEmp) > 0) ? Number(rawEmp) : null;
    const excluirArchivados = String(incluir_archivados || '').trim().toLowerCase() === 'false';
    let fechaDesde = /^\d{4}-\d{2}-\d{2}$/.test(String(fecha_desde || '')) ? String(fecha_desde) : null;
    let fechaHasta = /^\d{4}-\d{2}-\d{2}$/.test(String(fecha_hasta || '')) ? String(fecha_hasta) : null;
    if (fechaDesde && fechaHasta && fechaDesde > fechaHasta) {
      [fechaDesde, fechaHasta] = [fechaHasta, fechaDesde];
    }
    const tieneFiltroFecha = Boolean(fechaDesde || fechaHasta);
    const toIsoChile = (val) => {
      if (!val) return null;
      if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val.trim())) {
        return val.trim();
      }
      const d = val instanceof Date ? val : new Date(val);
      if (isNaN(d.getTime())) return null;
      const iso = d.toLocaleDateString('en-CA', { timeZone: 'America/Santiago' });
      return /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso : null;
    };

    // Resolver perfil RBAC del solicitante (REQ-1216)
    const solicitanteRbac = await resolverUsuarioSolicitantePdf(req, db);
    const rolesSolicitante = Array.isArray(solicitanteRbac?.rolesNames) ? solicitanteRbac.rolesNames : [];
    const rolesIdsSolicitante = Array.isArray(solicitanteRbac?.rolesIds) ? solicitanteRbac.rolesIds : [];
    const emailSolicitante = String(solicitanteRbac?.email || '').toLowerCase();
    const uidSolicitante = Number(solicitanteRbac?.id_user || 0);
    const esAdminOControlGlobal = Boolean(
      rolesIdsSolicitante.includes(1) ||
      rolesSolicitante.some(r => ['ADMIN', 'COORD', 'GSP_PROG', 'GSP_APROB', 'GSP_CONTA'].includes(r) || r.includes('ADMIN') || r.includes('PMO') || r.includes('CONTA') || r.includes('TESOR')) ||
      [1, 19, 46, 55, 65].includes(uidSolicitante) ||
      ['sgajardo', 'controlflota@', 'mseguel@', 'pamela', 'jponce@', 'omar.ghiselini@'].some(e => emailSolicitante.includes(e))
    );
    const esAdmCom = rolesSolicitante.some(r => r === 'ADM_COM');
    const esComercialRestringido = Boolean(solicitanteRbac && !esAdminOControlGlobal && !esAdmCom && rolesSolicitante.includes('COMERCIAL'));
    const esSoloComercialOAdmCom = Boolean(solicitanteRbac && !esAdminOControlGlobal && (esAdmCom || rolesSolicitante.includes('COMERCIAL')));

    // 1. Obtener todos los proyectos comerciales adjudicados / en ejecución / cerrados (id_proyecto_estado >= 3)
    const proyRes = await db.query(`
      SELECT
        p.*,
        COALESCE(clt.razon_social, clt.name_empresa, p.json_field->'crm_v1'->>'cliente_nombre', p.json_field->>'cliente_nombre', 'Cliente Comercial') AS cliente_nombre,
        COALESCE(clt.rut_empresa, p.json_field->'crm_v1'->>'cliente_rut', '') AS cliente_rut,
        COALESCE(NULLIF(p.json_field->'crm_v1'->>'contacto_email', ''), NULLIF(p.json_field->'crm_v1'->>'cliente_email', ''), '') AS cliente_email_bd,
        COALESCE(u_crea.email, '') AS creador_email,
        its.id_its,
        its.folio_its,
        its.estado_its,
        its.id_flow AS its_id_flow,
        its.id_user_elaborado AS its_id_user_elaborado,
        its.id_user_aprobado AS its_id_user_aprobado,
        its.id_user_recibido AS its_id_user_recibido,
        its.codigo_validacion_fes AS its_codigo_validacion_fes,
        CASE WHEN its.id_flow IS NOT NULL THEN (
          SELECT COUNT(*)::int FROM tflw_flow_steps fs WHERE fs.id_flow = its.id_flow AND fs.estado = 'APROBADO'
        ) ELSE NULL END AS its_pasos_aprobados,
        COALESCE(its.total_ingresos_facturables, 0) AS its_ingresos_neto,
        COALESCE(its.total_costos_operacionales, 0) AS its_costos_operacionales,
        COALESCE(its.utilidad_bruta, 0) AS its_utilidad_bruta,
        COALESCE(its.margen_porcentaje, 0) AS its_margen_pct,
        TO_CHAR(COALESCE(p.fecha_plan_ini, p.fecha_creacion) AT TIME ZONE 'America/Santiago', 'YYYY-MM-DD') AS fecha_ref_iso,
        TO_CHAR(its.fecha_creacion AT TIME ZONE 'America/Santiago', 'YYYY-MM-DD') AS its_fecha_iso
      FROM tpry_proyecto p
      LEFT JOIN tpar_empresas clt ON p.id_empresa_cliente = clt.id_empresa
      LEFT JOIN tsec_users u_crea ON p.id_usuario_creacion = u_crea.id_user
      LEFT JOIN LATERAL (
        SELECT i.*
        FROM tits_informe_termino i
        WHERE i.id_proyecto = p.id_proyecto
        ORDER BY i.id_its DESC
        LIMIT 1
      ) its ON TRUE
      WHERE p.id_proyecto_estado >= 3
        AND p.id_proyecto_estado < 99
        AND COALESCE(NULLIF(TRIM(p.json_field->>'motivo_desestimacion'), ''), '') = ''
        AND COALESCE(NULLIF(TRIM(p.json_field->'crm_v1'->>'motivo_desestimacion'), ''), '') = ''
        AND COALESCE(NULLIF(TRIM(p.json_field->'crm_v1'->>'razon_no_asignada'), ''), '') = ''
      ORDER BY p.id_proyecto DESC;
    `);

    // 2. Obtener todos los reports diarios con operador, rigger y equipo
    const repsRes = await db.query(`
      SELECT
        ra.id_reporte_avance,
        ra.id_proyecto,
        ra.id_edp,
        ra.id_log_desplazamiento,
        ra.id_equipo,
        ra.id_user_operador,
        ra.id_user_rigger,
        TO_CHAR(ra.fecha_reporte, 'YYYY-MM-DD') AS fecha_reporte_fmt,
        ra.fecha_reporte,
        ra.fecha_inicio_servicio,
        ra.fecha_termino_servicio,
        ra.fecha_registro,
        TO_CHAR(ra.fecha_inicio_servicio AT TIME ZONE 'America/Santiago', 'HH24:MI:SS') AS hora_inicio_cl,
        TO_CHAR(ra.fecha_termino_servicio AT TIME ZONE 'America/Santiago', 'HH24:MI:SS') AS hora_termino_cl,
        COALESCE(ra.horas_operadas, 0) AS horas_operadas,
        COALESCE(ra.horas_facturables, 0) AS horas_facturables,
        COALESCE(ra.horas_sobretiempo, 0) AS horas_sobretiempo,
        COALESCE(ra.horas_minimas, 8) AS horas_minimas,
        COALESCE(ra.horas_colacion, 0) AS horas_colacion,
        COALESCE(ra.horas_standby, 0) AS horas_standby,
        ra.unidad_cobro,
        COALESCE(ra.incluye_flete_independiente, false) AS incluye_flete_independiente,
        ra.estado_reporte,
        ra.estado_jornada,
        ra.codigo_validacion_fes,
        ra.ajustes_analista,
        ra.id_doc_pdf,
        ra.dia_correlativo AS folio_correlativo,
        ra.folio_fisico,
        ra.horometro_inicio,
        ra.horometro_termino,
        ra.odometro_inicio,
        ra.odometro_termino,
        ra.horometro_superestructura_ini,
        ra.horometro_superestructura_fin,
        ra.cliente_nombre AS receptor_faena,
        COALESCE(e.patente, 'S/P') AS equipo_patente,
        COALESCE(NULLIF(TRIM(COALESCE(e.marca, '') || ' ' || COALESCE(e.modelo, '')), ''), e.modelo, 'Equipo Izaje') AS equipo_nombre,
        COALESCE(e.modelo, '') AS equipo_modelo,
        COALESCE(e.marca, '') AS equipo_marca,
        COALESCE(e.tipo_equipo, 'GRUA') AS equipo_tipo,
        COALESCE(e.horometro_grua_acumulado, 0) AS equipo_horo_grua,
        COALESCE(e.horometro_chasis_acumulado, 0) AS equipo_horo_chasis,
        COALESCE(e.odometro_acumulado, 0) AS equipo_odometro,
        COALESCE(e.capacidad_maxima, 0) AS equipo_capacidad_ton,
        COALESCE(NULLIF(REGEXP_REPLACE(TRIM(CONCAT_WS(' ', u_op.name_frst, u_op.apellido_pat, u_op.apellido_mat)), '\\s+', ' ', 'g'), ''), u_op.email, 'Operador') AS operador_nombre,
        COALESCE(u_op.rut, '') AS operador_rut,
        COALESCE(u_op.email, '') AS operador_email,
        CASE WHEN ra.id_user_rigger IS NOT NULL THEN COALESCE(NULLIF(REGEXP_REPLACE(TRIM(CONCAT_WS(' ', u_rig.name_frst, u_rig.apellido_pat, u_rig.apellido_mat)), '\\s+', ' ', 'g'), ''), u_rig.email, 'Rigger') ELSE NULL END AS rigger_nombre,
        COALESCE(u_rig.rut, '') AS rigger_rut,
        COALESCE(u_rig.email, '') AS rigger_email
      FROM tedp_reporte_avance ra
      LEFT JOIN tequ_equipo e ON ra.id_equipo = e.id_equipo
      LEFT JOIN tsec_users u_op ON ra.id_user_operador = u_op.id_user
      LEFT JOIN tsec_users u_rig ON ra.id_user_rigger = u_rig.id_user
      WHERE ra.estado_reporte != 'JORNADA_EN_CURSO'
        AND COALESCE(ra.estado_reporte, '') != 'ANULADO'
        AND COALESCE(ra.es_reporte_interno, false) = false
        AND NOT (ra.fecha_termino_servicio IS NULL AND COALESCE(ra.horas_operadas, 0) <= 0 AND COALESCE(ra.horas_facturables, 0) <= 0)
        AND ($1::date IS NULL OR ra.fecha_reporte::date >= $1::date)
        AND ($2::date IS NULL OR ra.fecha_reporte::date <= $2::date)
      ORDER BY ra.fecha_reporte DESC, ra.id_reporte_avance DESC;
    `, [fechaDesde, fechaHasta]);

    const equiposRelPorProyecto = new Map();
    try {
      const eqRelAllRes = await db.query(`
        SELECT re.id_rel_equipo, re.id_proyecto, re.id_equipo, re.rol_equipo, re.estado_real, re.seccion_asignacion,
               re.uid_linea_comercial, re.rol_nodo,
               re.fecha_plan_ini::text AS fecha_plan_ini,
               re.fecha_plan_fin::text AS fecha_plan_fin,
               re.horas_plan,
               re.json_field,
               to_char(re.fecha_plan_ini AT TIME ZONE 'America/Santiago', 'YYYY-MM-DD') AS fecha_ini_cl,
               to_char(re.fecha_plan_fin AT TIME ZONE 'America/Santiago', 'YYYY-MM-DD') AS fecha_fin_cl,
               eq.patente, eq.tipo_equipo, eq.modelo
        FROM tpry_rel_equipo re
        LEFT JOIN tequ_equipo eq ON re.id_equipo = eq.id_equipo
        WHERE COALESCE(re.activo, true) = true
          AND COALESCE(re.estado_real, 'PROGRAMADO') != 'CANCELADO'
          AND (
            COALESCE(re.estado_real, 'PROGRAMADO') != 'REEMPLAZADO'
            OR COALESCE((re.json_field->>'es_relevo_maquina')::boolean, false) = true
            OR EXISTS (SELECT 1 FROM tedp_reporte_avance ra WHERE ra.id_proyecto = re.id_proyecto AND ra.id_equipo = re.id_equipo AND COALESCE(ra.estado_reporte, '') != 'ANULADO')
          )
        ORDER BY CASE WHEN re.seccion_asignacion = 'PRINCIPAL' THEN 0 ELSE 1 END, re.id_rel_equipo ASC;
      `);
      for (const row of eqRelAllRes.rows) {
        if (!equiposRelPorProyecto.has(row.id_proyecto)) {
          equiposRelPorProyecto.set(row.id_proyecto, []);
        }
        equiposRelPorProyecto.get(row.id_proyecto).push(row);
      }
    } catch (_) {}

    const personasPorProyecto = new Map();
    try {
      const perRelAllRes = await db.query(`
        SELECT rp.id_rel_persona, rp.id_proyecto, rp.id_user, rp.id_equipo, rp.orden_turno,
               rp.rol_asignado, rp.estado_real,
               rp.fecha_plan_ini::text AS fecha_plan_ini,
               rp.fecha_plan_fin::text AS fecha_plan_fin,
               rp.horas_plan, rp.json_field,
               TRIM(COALESCE(u.name_frst, '') || ' ' || COALESCE(u.name_sec, '') || ' ' || COALESCE(u.apellido_pat, '') || ' ' || COALESCE(u.apellido_mat, '')) AS nombre_completo,
               COALESCE(u.rut, '') AS rut,
               COALESCE(u.json_data->>'cargo', rp.rol_asignado, 'OPERADOR') AS cargo
        FROM tpry_rel_persona rp
        JOIN tsec_users u ON rp.id_user = u.id_user
        WHERE COALESCE(rp.activo, true) = true
          AND COALESCE(rp.estado_real, 'PROGRAMADO') NOT IN ('CANCELADO', 'REEMPLAZADO')
        ORDER BY rp.id_rel_persona ASC;
      `);
      for (const row of perRelAllRes.rows) {
        if (!personasPorProyecto.has(row.id_proyecto)) {
          personasPorProyecto.set(row.id_proyecto, []);
        }
        personasPorProyecto.get(row.id_proyecto).push({
          id_rel_persona: row.id_rel_persona,
          id_proyecto: row.id_proyecto,
          id_user: row.id_user,
          id_equipo: row.id_equipo,
          orden_turno: row.orden_turno,
          rol_asignado: row.rol_asignado,
          fecha_plan_ini: row.fecha_plan_ini,
          fecha_plan_fin: row.fecha_plan_fin,
          horas_plan: row.horas_plan,
          json_field: row.json_field,
          nombre_completo: String(row.nombre_completo || '').replace(/\s+/g, ' ').trim(),
          rut: row.rut || '',
          cargo: String(row.cargo || 'OPERADOR').toUpperCase(),
          rol: String(row.rol_asignado || 'OPERADOR').toUpperCase()
        });
      }
    } catch (errPer) {
      console.warn('[CONTABILIDAD] Advertencia consultando tpry_rel_persona:', errPer.message);
    }

    const jornadasPorItsMap = new Map();
    try {
      const jAllRes = await db.query(`
        SELECT j.*,
               COALESCE(eq.tipo_equipo, '') AS tipo_equipo,
               COALESCE(eq.modelo, j.tipo_servicio, '') AS equipo_modelo
        FROM tits_jornada_detalle j
        LEFT JOIN tequ_equipo eq ON (j.id_equipo IS NOT NULL AND eq.id_equipo = j.id_equipo)
        WHERE COALESCE(j.es_oculta, false) = false
          AND ($1::date IS NULL OR j.fecha::date >= $1::date)
          AND ($2::date IS NULL OR j.fecha::date <= $2::date)
        ORDER BY j.orden ASC, j.fecha ASC;
      `, [fechaDesde, fechaHasta]);
      for (const jr of jAllRes.rows) {
        if (tieneFiltroFecha) {
          const jIso = normalizarFechaCorteIso(jr.fecha);
          if (!jIso) continue;
          if (fechaDesde && jIso < fechaDesde) continue;
          if (fechaHasta && jIso > fechaHasta) continue;
        }
        if (!jornadasPorItsMap.has(jr.id_its)) jornadasPorItsMap.set(jr.id_its, []);
        jornadasPorItsMap.get(jr.id_its).push(jr);
      }
    } catch (_) {}

    // PLAN DE CONTINGENCIA: Desconexión de tabla congelada tpry_linea_servicio para preservar modelo comercial vigente de PROD
    const lineasBdPorProyecto = new Map();

    // 2.b Catálogo Canónico de Tarifas Operador (SSOT: tarifasOperadorService + tpar_tarifa_operador)
    const catalogoTarifasOp = await obtenerTarifasDesdeBD(db);

    function resolverValorHoraOperadorSSOT(lineas = [], rep = {}, eqRel = []) {
      const clsEq = rep.id_equipo ? resolverPrincipalYModalidadOT(jfCache(rep), rep.id_equipo, eqRel) : null;
      const lineasTarget = clsEq?.lineaPrincipal ? [clsEq.lineaPrincipal] : lineas;
      const resT = resolverTarifaPorCotizacion(
        lineasTarget,
        {
          tipo_equipo: rep.equipo_tipo || 'Grúa',
          equipo_modelo: rep.equipo_modelo || rep.equipo_nombre || '',
          capacidad_maxima: rep.equipo_capacidad_ton || 0
        },
        catalogoTarifasOp
      );
      return Number(resT?.valor_hora || 5000);
    }
    function jfCache(rep) {
      return rep?.proyecto_json || {};
    }

    // 2.c Obtener Movimientos de Salida de Bodega (tinv_movimiento + tmnt_ot_repuesto) para Reporte Salidas Bodega
    const salidasKardexRes = await db.query(`
      SELECT
        m.id_movimiento,
        TO_CHAR(m.fecha_movimiento, 'YYYY-MM-DD') AS fecha_fmt,
        EXTRACT(MONTH FROM m.fecha_movimiento)::int AS mes_num,
        m.tipo_movimiento,
        m.documento_tipo,
        m.documento_folio,
        m.cantidad,
        COALESCE(m.costo_unitario_pmp, p.costo_pmp_vigente, 0) AS precio_unitario,
        ROUND(COALESCE(m.cantidad, 0) * COALESCE(m.costo_unitario_pmp, p.costo_pmp_vigente, 0)) AS costo_total,
        COALESCE(p.codigo_legado, p.sku, 'S/C') AS codigo,
        COALESCE(p.nombre, 'Insumo / Repuesto') AS producto,
        COALESCE(p.familia, 'GENERAL') AS familia,
        COALESCE(NULLIF(m.usuario_registro, ''), TRIM(CONCAT(u_reg.name_frst, ' ', COALESCE(u_reg.apellido_pat, ''))), u_reg.email, 'Taller / Bodega') AS retira,
        m.observaciones,
        COALESCE(m.id_empresa, 9) AS id_empresa
      FROM tinv_movimiento m
      JOIN tinv_producto p ON m.id_producto = p.id_producto
      LEFT JOIN tsec_users u_reg ON u_reg.id_user = m.id_usuario
      WHERE m.tipo_movimiento IN ('SALIDA_OT', 'CONSUMO', 'AJUSTE_NEGATIVO')
        AND ($1::date IS NULL OR (m.fecha_movimiento AT TIME ZONE 'America/Santiago')::date >= $1::date)
        AND ($2::date IS NULL OR (m.fecha_movimiento AT TIME ZONE 'America/Santiago')::date <= $2::date)
      ORDER BY m.fecha_movimiento DESC, m.id_movimiento DESC;
    `, [fechaDesde, fechaHasta]).catch(() => ({ rows: [] }));

    const salidasOtRepRes = await db.query(`
      SELECT
        r.id_ot_repuesto,
        ot.numero_ot,
        TO_CHAR(COALESCE(ot.fecha_creacion, NOW()), 'YYYY-MM-DD') AS fecha_fmt,
        EXTRACT(MONTH FROM COALESCE(ot.fecha_creacion, NOW()))::int AS mes_num,
        COALESCE(p.codigo_legado, p.sku, 'REP-' || r.id_ot_repuesto) AS codigo,
        COALESCE(r.descripcion_material, p.nombre, 'Repuesto OT') AS producto,
        COALESCE(p.familia, 'REPUESTOS') AS familia,
        r.cantidad,
        COALESCE(r.costo_unitario, p.costo_pmp_vigente, 0) AS precio_unitario,
        COALESCE(r.costo_total, ROUND(COALESCE(r.cantidad, 0) * COALESCE(r.costo_unitario, p.costo_pmp_vigente, 0))) AS costo_total,
        COALESCE(eq.patente, ot.numero_ot, 'TALLER') AS centro_costo,
        COALESCE(eq.tipo_equipo, 'MAQUINARIA') AS tipo_equipo,
        COALESCE(TRIM(CONCAT(u_tec.name_frst, ' ', COALESCE(u_tec.apellido_pat, ''))), 'Mecánico Taller') AS retira,
        COALESCE(r.id_empresa, 9) AS id_empresa,
        r.estado
      FROM tmnt_ot_repuesto r
      JOIN tmnt_ot ot ON ot.id_ot = r.id_ot
      LEFT JOIN tequ_equipo eq ON eq.id_equipo = ot.id_equipo
      LEFT JOIN tinv_producto p ON p.id_producto = r.id_producto
      LEFT JOIN tsec_users u_tec ON u_tec.id_user = ot.id_usuario_responsable
      WHERE COALESCE(r.estado, 'ACTIVO') != 'DEVUELTO'
        AND ($1::date IS NULL OR (COALESCE(ot.fecha_creacion, NOW()) AT TIME ZONE 'America/Santiago')::date >= $1::date)
        AND ($2::date IS NULL OR (COALESCE(ot.fecha_creacion, NOW()) AT TIME ZONE 'America/Santiago')::date <= $2::date)
      ORDER BY r.id_ot_repuesto DESC;
    `, [fechaDesde, fechaHasta]).catch(() => ({ rows: [] }));

    // 3. Obtener catálogo de equipos asignados a proyectos (tpry_rel_equipo + tequ_equipo)
    const relEqRes = await db.query(`
      SELECT
        re.id_proyecto,
        re.id_equipo,
        COALESCE(e.patente, 'S/P') AS patente,
        COALESCE(NULLIF(TRIM(COALESCE(e.marca, '') || ' ' || COALESCE(e.modelo, '')), ''), e.modelo, 'Equipo') AS nombre_equipo,
        COALESCE(e.modelo, '') AS modelo,
        COALESCE(e.tipo_equipo, 'GRUA') AS tipo_equipo,
        0 AS capacidad_ton
      FROM tpry_rel_equipo re
      INNER JOIN tequ_equipo e ON re.id_equipo = e.id_equipo
      WHERE COALESCE(re.activo, true) = true
        AND COALESCE(re.estado_real, 'PROGRAMADO') NOT IN ('CANCELADO', 'REEMPLAZADO');
    `).catch(() => ({ rows: [] }));

    // 4. Obtener costos de viáticos / alimentación / pensiones en ITS por proyecto
    const costosItsRes = await db.query(`
      SELECT
        its.id_proyecto,
        ci.categoria_costo,
        ci.descripcion_item,
        COALESCE(ci.monto_total, 0) AS monto_total,
        ci.metadatos_json
      FROM tits_costo_item ci
      INNER JOIN tits_informe_termino its ON ci.id_its = its.id_its;
    `).catch(() => ({ rows: [] }));

    // 5. Obtener OCs de Proveedores (Costos) asociadas a cada OT
    const ocsProvRes = await db.query(`
      SELECT
        oc.id_oc,
        oc.id_proyecto,
        oc.folio_oc,
        COALESCE(oc.proveedor_nombre, 'Proveedor') AS proveedor_nombre,
        COALESCE(oc.proveedor_rut, '') AS proveedor_rut,
        COALESCE(oc.monto_neto, 0) AS monto_neto,
        COALESCE(oc.monto_total, 0) AS monto_total,
        COALESCE(oc.estado_oc, 'EMITIDA') AS estado_oc,
        TO_CHAR(oc.fecha_emision, 'YYYY-MM-DD') AS fecha_emision_fmt
      FROM tcmp_orden_compra oc
      WHERE oc.id_proyecto IS NOT NULL
      ORDER BY oc.id_oc DESC;
    `).catch(() => ({ rows: [] }));

    const ocsProvPorProyecto = new Map();
    for (const oc of ocsProvRes.rows) {
      if (!ocsProvPorProyecto.has(oc.id_proyecto)) {
        ocsProvPorProyecto.set(oc.id_proyecto, []);
      }
      ocsProvPorProyecto.get(oc.id_proyecto).push(oc);
    }

    // 5.a Cargar todos los EDPs DE_COBRO activos (excluyendo INFORMATIVO y ANULADO) y sus Facturas DTE relacionales (SPEC-141)
    const edpsBdRes = await db.query(`
      SELECT 
        e.id_edp, e.id_proyecto, e.numero_edp, e.correlativo_edp, e.tipo_emision,
        COALESCE(e.naturaleza_edp, 'DE_COBRO') AS naturaleza_edp,
        e.cerrar_ot_al_facturar, e.excepcion_piso_minimo, e.motivo_excepcion,
        e.monto_neto, e.monto_total, e.monto_acumulado_obra_neto, e.monto_descuento_edp_anteriores,
        e.fecha_corte_inicio, e.fecha_corte_fin, e.folio_factura_erp, e.estado_edp, e.paso_actual,
        e.id_user_firma_1, e.fecha_firma_1, e.codigo_fes_1, e.obs_firma_1,
        e.copia_cliente_enviada, e.email_cliente_copia, e.fecha_envio_cliente, e.id_user_envio_cliente,
        e.id_user_firma_2, e.fecha_firma_2, e.codigo_fes_2, e.obs_firma_2,
        e.id_user_devolucion, e.fecha_devolucion, e.motivo_devolucion,
        e.firma_1_analista, e.firma_2_contabilidad, e.firma_3_comercial, e.observaciones,
        u1.name_frst AS u1_name, u1.apellido_pat AS u1_apellido, u1.email AS u1_email, u1.rut AS u1_rut,
        u2.name_frst AS u2_name, u2.apellido_pat AS u2_apellido, u2.email AS u2_email, u2.rut AS u2_rut,
        ud.name_frst AS ud_name, ud.apellido_pat AS ud_apellido, ud.email AS ud_email,
        COALESCE((SELECT SUM(d2.monto_neto) FROM tedp_factura_dte d2 WHERE d2.id_edp = e.id_edp), 0) AS monto_facturado_edp,
        GREATEST(0, COALESCE(e.monto_neto, 0) - COALESCE((SELECT SUM(d3.monto_neto) FROM tedp_factura_dte d3 WHERE d3.id_edp = e.id_edp), 0)) AS saldo_pendiente_edp,
        (SELECT COUNT(*)::int FROM tedp_factura_dte d4 WHERE d4.id_edp = e.id_edp) AS total_dtes_edp,
        (
          ($1::date IS NULL OR (COALESCE(e.fecha_corte_fin, e.fecha_emision) AT TIME ZONE 'America/Santiago')::date >= $1::date)
          AND ($2::date IS NULL OR (COALESCE(e.fecha_corte_fin, e.fecha_emision) AT TIME ZONE 'America/Santiago')::date <= $2::date)
        ) AS edp_en_periodo,
        COUNT(r.id_reporte_avance) AS total_reportes_agrupados
      FROM tedp_estado_pago e
      LEFT JOIN tedp_reporte_avance r ON e.id_edp = r.id_edp AND COALESCE(r.estado_reporte, '') != 'ANULADO'
      LEFT JOIN tsec_users u1 ON e.id_user_firma_1 = u1.id_user
      LEFT JOIN tsec_users u2 ON e.id_user_firma_2 = u2.id_user
      LEFT JOIN tsec_users ud ON e.id_user_devolucion = ud.id_user
      WHERE COALESCE(e.estado_edp, '') NOT IN ('ANULADO', 'EMITIDO_INFORMATIVO')
        AND COALESCE(e.naturaleza_edp, 'DE_COBRO') = 'DE_COBRO'
        AND (
          (
            ($1::date IS NULL OR (COALESCE(e.fecha_corte_fin, e.fecha_emision) AT TIME ZONE 'America/Santiago')::date >= $1::date)
            AND ($2::date IS NULL OR (COALESCE(e.fecha_corte_fin, e.fecha_emision) AT TIME ZONE 'America/Santiago')::date <= $2::date)
          )
          OR EXISTS (
            SELECT 1 FROM tedp_factura_dte df
            WHERE df.id_edp = e.id_edp
              AND df.fecha_emision IS NOT NULL
              AND ($1::date IS NULL OR df.fecha_emision::date >= $1::date)
              AND ($2::date IS NULL OR df.fecha_emision::date <= $2::date)
          )
        )
      GROUP BY e.id_edp, u1.id_user, u2.id_user, ud.id_user
      ORDER BY e.correlativo_edp ASC, e.id_edp ASC;
    `, [fechaDesde, fechaHasta]).catch(() => ({ rows: [] }));

    const edpsPorProyecto = new Map();
    for (const edp of edpsBdRes.rows) {
      const edpNorm = {
        ...edp,
        monto_facturado_edp: Math.round(Number(edp.monto_facturado_edp || 0)),
        saldo_pendiente_edp: Math.round(Number(edp.saldo_pendiente_edp || 0)),
        total_dtes_edp: Number(edp.total_dtes_edp || 0),
        edp_en_periodo: edp.edp_en_periodo !== false
      };
      if (!edpsPorProyecto.has(edp.id_proyecto)) {
        edpsPorProyecto.set(edp.id_proyecto, []);
      }
      edpsPorProyecto.get(edp.id_proyecto).push(edpNorm);
    }

    const dtesBdRes = await db.query(`
      SELECT d.*, e.numero_edp,
             NULLIF(TRIM(COALESCE(u_reg.name_frst, '') || ' ' || COALESCE(u_reg.apellido_pat, '')), '') AS u_reg_nombre,
             u_reg.email AS u_reg_email,
             (
               ($1::date IS NULL AND $2::date IS NULL) OR (
                 d.fecha_emision IS NOT NULL
                 AND ($1::date IS NULL OR d.fecha_emision::date >= $1::date)
                 AND ($2::date IS NULL OR d.fecha_emision::date <= $2::date)
               )
             ) AS dte_en_periodo
      FROM tedp_factura_dte d
      JOIN tedp_estado_pago e ON d.id_edp = e.id_edp
      LEFT JOIN tsec_users u_reg ON d.registrado_por = u_reg.id_user
      WHERE COALESCE(e.estado_edp, '') NOT IN ('ANULADO', 'EMITIDO_INFORMATIVO')
        AND COALESCE(e.naturaleza_edp, 'DE_COBRO') = 'DE_COBRO'
        AND (
          (($1::date IS NULL AND $2::date IS NULL) OR (
            d.fecha_emision IS NOT NULL
            AND ($1::date IS NULL OR d.fecha_emision::date >= $1::date)
            AND ($2::date IS NULL OR d.fecha_emision::date <= $2::date)
          ))
          OR (
            ($1::date IS NULL OR (COALESCE(e.fecha_corte_fin, e.fecha_emision) AT TIME ZONE 'America/Santiago')::date >= $1::date)
            AND ($2::date IS NULL OR (COALESCE(e.fecha_corte_fin, e.fecha_emision) AT TIME ZONE 'America/Santiago')::date <= $2::date)
          )
        )
      ORDER BY d.id_factura_dte ASC;
    `, [fechaDesde, fechaHasta]).catch(() => ({ rows: [] }));

    const normalizarUrlDte = (u) => {
      const s = String(u || '').trim();
      if (!s) return null;
      if (s.startsWith('/uploads/dte_facturas/')) {
        return '/api/operaciones/edp/dte-pdf/' + path.basename(s);
      }
      return s;
    };

    const dtesPorProyecto = new Map();
    const dtesPorEdp = new Map();
    for (const dte of dtesBdRes.rows) {
      const dteNorm = {
        ...dte,
        id_dte: dte.id_factura_dte,
        id_edp: dte.id_edp ? Number(dte.id_edp) : null,
        numero_edp: dte.numero_edp || null,
        registrado_por_nombre: dte.u_reg_nombre || dte.u_reg_email || null,
        monto_neto: Math.round(Number(dte.monto_neto || 0)),
        monto_iva: Math.round(Number(dte.monto_iva || 0)),
        monto_total: Math.round(Number(dte.monto_total || 0)),
        archivo_url: normalizarUrlDte(dte.archivo_url),
        dte_en_periodo: dte.dte_en_periodo !== false
      };
      if (!dtesPorProyecto.has(dte.id_proyecto)) {
        dtesPorProyecto.set(dte.id_proyecto, []);
      }
      dtesPorProyecto.get(dte.id_proyecto).push(dteNorm);
      if (dteNorm.id_edp) {
        if (!dtesPorEdp.has(dteNorm.id_edp)) {
          dtesPorEdp.set(dteNorm.id_edp, []);
        }
        dtesPorEdp.get(dteNorm.id_edp).push(dteNorm);
      }
    }

    // Indexar reports por proyecto (incluyendo jornadas en curso comerciales para evaluación estricta REF)
    const enCursoPorProyecto = new Map();
    const enCursoRes = await db.query(`
      SELECT id_proyecto, COUNT(*)::int AS cnt
      FROM tedp_reporte_avance
      WHERE COALESCE(estado_reporte, '') != 'ANULADO'
        AND COALESCE(es_reporte_interno, false) = false
        AND (UPPER(COALESCE(estado_reporte, '')) = 'JORNADA_EN_CURSO' OR UPPER(COALESCE(estado_jornada, '')) = 'JORNADA_EN_CURSO')
      GROUP BY id_proyecto
    `).catch(() => ({ rows: [] }));
    for (const rowEc of enCursoRes.rows) {
      enCursoPorProyecto.set(Number(rowEc.id_proyecto), Number(rowEc.cnt || 0));
    }

    const reportsPorProyecto = new Map();
    for (const r of repsRes.rows) {
      if (!reportsPorProyecto.has(r.id_proyecto)) {
        reportsPorProyecto.set(r.id_proyecto, []);
      }
      reportsPorProyecto.get(r.id_proyecto).push(r);
    }

    // Indexar equipos asignados por proyecto
    const equiposPorProyecto = new Map();
    for (const eq of relEqRes.rows) {
      if (!equiposPorProyecto.has(eq.id_proyecto)) {
        equiposPorProyecto.set(eq.id_proyecto, []);
      }
      equiposPorProyecto.get(eq.id_proyecto).push(eq);
    }

    // Indexar viáticos y combustible por proyecto
    const viaticosPorProyecto = new Map();
    const combustiblePorProyecto = new Map();

    // 5.b Obtener viajes / desplazamientos (tequ_log_desplazamiento + tequ_log_desplazamiento_rrhh) para desglose Horas Flete y Planilla SERVICIOS
    const despPorProyecto = new Map();
    const despPorId = new Map();
    let tarifaHoraChoferBase = 7000;
    try {
      const tarRes = await db.query(`
        SELECT valor_hora
        FROM tpar_tarifa_operador
        WHERE activo = TRUE
          AND (UPPER(COALESCE(categoria_equipo, '')) LIKE '%TRACTO%'
            OR UPPER(COALESCE(categoria_equipo, '')) LIKE '%CAMA BAJA%'
            OR UPPER(COALESCE(categoria_equipo, '')) LIKE '%CHOFER%')
        ORDER BY id_tarifa_operador ASC
        LIMIT 1;
      `);
      if (tarRes.rows[0]?.valor_hora && Number(tarRes.rows[0].valor_hora) > 0) {
        tarifaHoraChoferBase = Number(tarRes.rows[0].valor_hora);
      }
    } catch (_) {}
    try {
      const despRes = await db.query(`
        SELECT
          d.id_log_desplazamiento,
          d.id_proyecto,
          d.id_equipo,
          d.patente,
          d.tipo_trayecto,
          d.fecha_salida_patio,
          d.fecha_llegada_faena,
          d.fecha_salida_faena,
          d.fecha_llegada_patio,
          TO_CHAR(COALESCE(ext.fecha_operativa, (COALESCE(ext.fecha_salida_efectiva, d.fecha_salida_patio, d.fecha_llegada_faena, d.fecha_programada, d.fecha_registro) AT TIME ZONE 'America/Santiago')::date), 'YYYY-MM-DD') AS fecha_viaje_fmt,
          d.km_inicial,
          d.km_final,
          d.horometro_inicial,
          d.horometro_final,
          d.horometro_grua_inicial,
          d.id_user_chofer,
          d.estado_trayecto,
          d.combustible_salida,
          d.combustible_llegada,
          d.fecha_registro,
          ext.id_viaje_padre,
          COALESCE(ext.orden_tramo, 1) AS orden_tramo,
          COALESCE(ext.origen_registro, 'GPS_PWA') AS origen_registro,
          ext.fecha_operativa,
          ext.fecha_salida_efectiva,
          ext.fecha_llegada_efectiva,
          COALESCE(ext.colacion_minutos, 0) AS colacion_minutos,
          ext.horas_viaje_reales,
          ext.horas_viaje_pagar,
          COALESCE(ext.es_madrugada_nocturno, FALSE) AS es_madrugada_nocturno,
          ext.origen_nombre,
          ext.destino_nombre,
          ext.folio_fisico,
          ext.id_doc_respaldo,
          ext.obs_rrhh,
          COALESCE(ext.validado_rrhh, FALSE) AS validado_rrhh,
          ext.id_user_validador_rrhh,
          ext.fecha_validacion_rrhh,
          ext.codigo_fes_rrhh,
          ext.valor_hora_chofer,
          ext.viatico_monto_clp,
          COALESCE(ext.anulado, FALSE) AS anulado,
          REGEXP_REPLACE(TRIM(CONCAT_WS(' ', u_ch.name_frst, u_ch.apellido_pat, u_ch.apellido_mat)), '\\s+', ' ', 'g') AS chofer_nombre_db,
          u_ch.rut AS chofer_rut_db,
          e_ch.patente AS equipo_patente_db,
          e_ch.tipo_equipo AS equipo_tipo_db,
          e_ch.modelo AS equipo_modelo_db
        FROM tequ_log_desplazamiento d
        LEFT JOIN tequ_log_desplazamiento_rrhh ext ON ext.id_log_desplazamiento = d.id_log_desplazamiento
        LEFT JOIN tsec_users u_ch ON u_ch.id_user = d.id_user_chofer
        LEFT JOIN tequ_equipo e_ch ON e_ch.id_equipo = d.id_equipo
        WHERE COALESCE(ext.anulado, FALSE) = FALSE
          AND UPPER(COALESCE(d.estado_trayecto, '')) <> 'ANULADO'
        ORDER BY COALESCE(ext.fecha_operativa, (COALESCE(ext.fecha_salida_efectiva, d.fecha_salida_patio, d.fecha_llegada_faena, d.fecha_programada, d.fecha_registro) AT TIME ZONE 'America/Santiago')::date) ASC,
                 COALESCE(ext.orden_tramo, 1) ASC,
                 d.id_log_desplazamiento ASC;
      `);
      for (const d of despRes.rows) {
        despPorId.set(String(d.id_log_desplazamiento), d);
        if (d.id_proyecto !== null && d.id_proyecto !== undefined) {
          if (!despPorProyecto.has(d.id_proyecto)) despPorProyecto.set(d.id_proyecto, []);
          despPorProyecto.get(d.id_proyecto).push(d);
        }
      }
    } catch (errDesp) {
      console.error('[PerspectivaContabilidad] Error cargando tequ_log_desplazamiento (+ _rrhh):', errDesp.message);
    }
    for (const c of costosItsRes.rows) {
      const cat = String(c.categoria_costo || '').toUpperCase();
      if (cat.includes('PENSION') || cat.includes('ALIMENTA') || cat.includes('VIATICO') || cat.includes('ALOJAMIENTO')) {
        viaticosPorProyecto.set(c.id_proyecto, (viaticosPorProyecto.get(c.id_proyecto) || 0) + Number(c.monto_total || 0));
      }
      if (cat.includes('COMBUSTIBLE') || cat.includes('PETROLEO')) {
        if (!combustiblePorProyecto.has(c.id_proyecto)) {
          combustiblePorProyecto.set(c.id_proyecto, []);
        }
        combustiblePorProyecto.get(c.id_proyecto).push(c);
      }
    }

    const EMPRESAS_HOLDING = {
      9: 'Grúas San Pablo',
      7: 'Bestmaq',
      8: 'Logística del Sur',
      11: 'Royal Rental'
    };
    const RUTS_HOLDING = {
      9: '76.143.620-1',
      7: '76.209.534-3',
      8: '76.218.576-8',
      11: '78.254.535-3'
    };

    const procesos = [];
    let kpiComprometidoNeto = 0;
    let kpiComprometidoOts = 0;
    let kpiDevengadoNeto = 0;
    let kpiDevengadoReports = 0;
    let kpiDevengadoHoras = 0;
    let kpiCerradoItsNeto = 0;
    let kpiCerradoItsCostos = 0;
    let kpiCerradoItsCount = 0;
    let kpiEmitidoEdpNeto = 0;
    let kpiEmitidoEdpCount = 0;
    let kpiListosFacturarNeto = 0;
    let kpiListosFacturarCount = 0;
    let kpiFacturadoNeto = 0;
    let kpiFacturadoBruto = 0;
    let kpiFacturadoCount = 0;

    // Mapas para Submenú 2 (Horas Operadores/Riggers), Submenú 3 (Ventas por Grúa/Equipo), Submenú 4 (Combustible) y Planilla SERVICIOS
    const mapaTrabajadores = new Map();
    const buildWorkerIdentityKey = (idUser, rut, nombre) => {
      if (idUser !== null && idUser !== undefined && String(idUser).trim() !== '' && Number(idUser) > 0) {
        return `U-${Number(idUser)}`;
      }
      const rutClean = String(rut || '').toUpperCase().replace(/[^0-9K]/g, '');
      if (rutClean && rutClean !== 'SR' && rutClean.length >= 7) {
        return `R-${rutClean}`;
      }
      const nomClean = String(nombre || 'TRABAJADOR').trim().toUpperCase().replace(/\s+/g, ' ');
      return `N-${nomClean}`;
    };
    const mergeRolLabel = (rolActual, nuevoRol) => {
      const partes = String(rolActual || '').split('/').map(s => s.trim()).filter(Boolean);
      const n = String(nuevoRol || '').trim().toUpperCase();
      if (n && !partes.includes(n)) partes.push(n);
      return partes.join(' / ') || 'OPERADOR';
    };
    const detalleJornadasPersonal = [];
    const hojaViaticos = [];
    const hojaServicios = [];
    const mapaEquipos = new Map();
    const detalleAsignacionesEquipo = [];
    const mapaCombustibleVehiculos = new Map();
    const detalleCargasCombustible = [];

    for (const p of proyRes.rows) {
      const jf = typeof p.json_field === 'string' ? JSON.parse(p.json_field || '{}') : (p.json_field || {});
      const crmV1 = jf.crm_v1 || {};
      const codi = String(p.codi_proyecto || '');

      // Excluir movimientos internos y archivados en Biblioteca cuando se solicita exclusión estricta (Seguimiento Comercial / Matriz PMO)
      const esInterno = Boolean(
        crmV1.es_requerimiento_interno ||
        jf.es_interno ||
        codi.startsWith('INT-')
      );
      if (esInterno) continue;
      if (excluirArchivados && Boolean(p.archivado_biblioteca)) continue;

      const empId = Number(p.id_empresa || crmV1.id_empresa_emisora || 9);
      if (empFilter && empFilter !== empId) {
        continue;
      }

      const idVendedorPry = Number(crmV1.id_vendedor || p.id_usuario_creacion || 0) || null;
      const vendedorEmailPry = String(crmV1.vendedor_email || p.creador_email || '').trim().toLowerCase();
      if (esComercialRestringido) {
        const esMiCartera =
          Number(p.id_usuario_creacion) === uidSolicitante ||
          (idVendedorPry && idVendedorPry === uidSolicitante) ||
          (emailSolicitante && vendedorEmailPry && vendedorEmailPry === emailSolicitante);
        if (!esMiCartera) continue;
      }

      const dloPry = (jf && (jf.dias_laborales_override || (jf.ejecucion_v1 && jf.ejecucion_v1.dias_laborales_override))) || {};
      const repsProyectoRaw = reportsPorProyecto.get(p.id_proyecto) || [];
      const repsProyecto = repsProyectoRaw.filter(function(r) {
        var fStr = r.fecha_reporte ? (typeof r.fecha_reporte === 'string' ? r.fecha_reporte.slice(0, 10) : new Date(r.fecha_reporte).toISOString().slice(0, 10)) : (r.fecha_reporte_fmt || '');
        if (fStr && dloPry[fStr] === false) {
          return false;
        }
        return true;
      });
      const fechaRefIso = p.fecha_ref_iso || toIsoChile(p.fecha_plan_ini) || toIsoChile(p.fecha_creacion);
      const esDelPeriodoComercial = !tieneFiltroFecha || Boolean(
        fechaRefIso &&
        (!fechaDesde || fechaRefIso >= fechaDesde) &&
        (!fechaHasta || fechaRefIso <= fechaHasta)
      );
      const itsEstadoNorm = String(p.estado_its || '').toUpperCase();
      const itsEnPeriodo = Boolean(p.id_its) && itsEstadoNorm !== 'ANULADO' && (
        !tieneFiltroFecha || Boolean(
          p.its_fecha_iso &&
          (!fechaDesde || p.its_fecha_iso >= fechaDesde) &&
          (!fechaHasta || p.its_fecha_iso <= fechaHasta)
        )
      );
      const edpsProyectoPre = edpsPorProyecto.get(p.id_proyecto) || [];
      const dtesProyectoPre = dtesPorProyecto.get(p.id_proyecto) || [];
      const tieneEdpEnPeriodo = !tieneFiltroFecha || edpsProyectoPre.some(e => e.edp_en_periodo !== false);
      const tieneDteEnPeriodo = !tieneFiltroFecha || dtesProyectoPre.some(d => d.dte_en_periodo !== false);
      const tieneViajesEnPeriodo = (despPorProyecto.get(p.id_proyecto) || []).some(d => {
        if (!tieneFiltroFecha) return true;
        if (!d.fecha_viaje_fmt) return false;
        if (fechaDesde && d.fecha_viaje_fmt < fechaDesde) return false;
        if (fechaHasta && d.fecha_viaje_fmt > fechaHasta) return false;
        return true;
      });
      const enPeriodo = !tieneFiltroFecha ||
        esDelPeriodoComercial ||
        repsProyecto.length > 0 ||
        itsEnPeriodo ||
        tieneEdpEnPeriodo ||
        tieneDteEnPeriodo ||
        tieneViajesEnPeriodo;
      if (!enPeriodo) continue;

      const empresaCorto = EMPRESAS_HOLDING[empId] || p.empresa_emisora_nombre || 'Grúas San Pablo';
      const vendedorNombre = crmV1.vendedor_nombre || jf.vendedor_nombre || 'Comercial GSP';
      const obraNombre = crmV1.obra_nombre || jf.obra_nombre || p.nombre_proyecto || 'Faena';
      const distanciaKm = Number(crmV1.distancia_km ?? crmV1.snapshot_comercial?.distancia_km ?? 0);

      // 1. Calcular Monto Comprometido (Cotización Ganada / Líneas de Servicio)
      const lineasBdPry = lineasBdPorProyecto.get(p.id_proyecto) || [];
      const lineas = lineasBdPry.length > 0
        ? lineasBdPry
        : (crmV1.lineas_operativas_vigentes || crmV1.lineas_servicio || jf.snapshot_comercial?.lines || jf.lines || []);
      let montoLineasCotizadas = 0;
      let montoEquiposCotizado = 0;
      let montoFleteCotizado = 0;
      let montoOtrosCotizado = 0;

      let tieneLineaHoraria = false;
      for (const l of lineas) {
        if (l.is_linea_base === false) continue;
        const uNorm = normalizarUnidad(l.unidad || l.unidad_cobro, l);
        if (['Hora Efectiva', 'Horas Diarias Minimas', 'Horas Mes Minimas'].includes(uNorm)) {
          tieneLineaHoraria = true;
        }
        const sub = calcularSubtotalNodo(l);
        montoLineasCotizadas += sub;

        const tipoUpper = String(l.tipo || '').toUpperCase();
        const subcatUpper = String(l.subcategoria || '').toUpperCase();
        if (tipoUpper === 'TRASLADOS' || subcatUpper.includes('FLETE') || subcatUpper.includes('CAMA BAJA')) {
          montoFleteCotizado += sub;
        } else if (['GRUAS TELESCOPICAS', 'GRUA HORQUILLA', 'MANIPULADOR TELESCOPICO', 'CAMION PLUMA', 'CAMIONES', 'ALZAHOMBRES / PLATAFORMAS'].includes(tipoUpper)) {
          montoEquiposCotizado += sub;
        } else {
          montoOtrosCotizado += sub;
        }
      }

      const netoCrm = Number(crmV1.totales?.neto || jf.totales?.neto || 0);
      const itsIngresosNeto = Number(p.its_ingresos_neto || 0);
      const ordenesCompra = Array.isArray(jf.ordenes_compra)
        ? jf.ordenes_compra
        : (Array.isArray(crmV1.ordenes_compra) ? crmV1.ordenes_compra : []);
      const montoOcNeto = ordenesCompra.reduce((acc, o) => acc + (Number(o.monto_neto) || 0), 0) || Number(jf.oc_v1?.monto_neto || 0);

      // Valor oficial cotizado desde el Motor Único (SPEC-130); solo usar netoCrm/ITS como fallback si no existen líneas
      let montoComprometido = montoLineasCotizadas > 0 ? Math.round(montoLineasCotizadas) : 0;
      if (montoOcNeto > 0 && montoComprometido < montoOcNeto) {
        montoComprometido = Math.round(montoOcNeto);
      }
      if (montoComprometido === 0 && netoCrm > 0) {
        montoComprometido = Math.round(netoCrm);
      }
      if (montoComprometido === 0 && itsIngresosNeto > 0) {
        montoComprometido = Math.round(itsIngresosNeto);
      }

      // 2. Calcular Devengado por Reports Diarios
      const totalReports = repsProyecto.length;
      const reportsValidados = repsProyecto.filter(r => r.estado_reporte === 'VALIDADO_ANALISTA').length;
      const reportsPendientes = repsProyecto.filter(r => r.estado_reporte !== 'VALIDADO_ANALISTA').length;

      let horasOperadasPry = 0;
      let horasFacturablesPry = 0;
      let horasSobretiempoPry = 0;
      for (const r of repsProyecto) {
        const codRepBi = normalizarUnidadCanon(r.unidad_cobro || '');
        const esRepNoHorBi = UNIDADES_NO_HORARIAS_CANON.includes(codRepBi);
        const hfBi = parseNumStrict(r.horas_facturables);
        const hoBi = Math.max(0, parseNumStrict(r.horas_operadas) ?? 0);
        const hstBi = Math.max(0, parseNumStrict(r.horas_sobretiempo) ?? 0);
        horasOperadasPry += hoBi;
        horasFacturablesPry += esRepNoHorBi ? 0 : (hfBi !== null ? Math.max(0, hfBi) : hoBi);
        horasSobretiempoPry += esRepNoHorBi ? 0 : hstBi;
      }

      const jornadasItsPryRaw = p.id_its ? (jornadasPorItsMap.get(p.id_its) || []) : [];
      const jornadasItsPry = (!tieneFiltroFecha || totalReports > 0 || itsEnPeriodo)
        ? jornadasItsPryRaw
        : [];
      const itsRowParaConc = (!tieneFiltroFecha || itsEnPeriodo) && p.id_its
        ? { id_its: p.id_its, estado_its: p.estado_its, total_ingresos_facturables: p.its_ingresos_neto }
        : null;
      const concPry = conciliarEdpProyectoCanonica({
        lineasRaw: lineas,
        reports: repsProyecto,
        itsRow: itsRowParaConc,
        itsJornadas: jornadasItsPry,
        equiposRelacionales: equiposRelPorProyecto.get(p.id_proyecto) || [],
        ajustesTesoreria: null,
        esProyectoRentalFlag: esProyectoRental(p, lineas)
      });

      let montoDevengadoReports = 0;
      if (totalReports > 0 || jornadasItsPry.length > 0) {
        montoDevengadoReports = concPry.subtotal_base > 0
          ? concPry.subtotal_base
          : ((!tieneFiltroFecha || itsEnPeriodo) && itsIngresosNeto > 0 ? Math.round(itsIngresosNeto) : (totalReports > 0 ? montoComprometido : 0));
      } else if ((!tieneFiltroFecha || itsEnPeriodo) && p.id_proyecto_estado >= 6 && itsIngresosNeto > 0) {
        montoDevengadoReports = Math.round(itsIngresosNeto);
      }

      if (montoOcNeto > 0 && totalReports > 0 && montoDevengadoReports < montoOcNeto) {
        montoDevengadoReports = Math.round(montoOcNeto);
      }

      // Tope al comprometido únicamente en contratos 100% Suma Alzada (sin líneas horarias que devenguen sobretiempo real)
      const tieneOverrideTesoreria = (edpsPorProyecto.get(p.id_proyecto) || []).some(e => Boolean(e.edicion_manual_lineas));
      if (!tieneOverrideTesoreria && !tieneLineaHoraria && montoComprometido > 0 && montoDevengadoReports > montoComprometido) {
        montoDevengadoReports = montoComprometido;
      }

      // 3. Cerrado en ITS (Gestión Interna)
      const tieneIts = tieneFiltroFecha ? itsEnPeriodo : Boolean(p.id_its);
      const itsCerrado = p.estado_its === 'CONCLUIDO' || p.estado_its === 'EN_REVISION_CONTABILIDAD' || p.estado_its === 'EN_REVISION_OPERACIONES';
      const rawItsNeto = itsIngresosNeto > 0 ? Math.round(itsIngresosNeto) : (montoDevengadoReports > 0 ? montoDevengadoReports : 0);
      const montoItsNeto = tieneIts
        ? ((!tieneOverrideTesoreria && !tieneLineaHoraria && montoComprometido > 0 && rawItsNeto > montoComprometido)
            ? montoComprometido
            : (rawItsNeto > 0 ? rawItsNeto : montoComprometido))
        : 0;
      const montoItsCostos = tieneIts ? Math.round(Number(p.its_costos_operacionales || 0)) : 0;
      const margenItsPct = Number(p.its_margen_pct || (montoItsNeto > 0 ? (((montoItsNeto - montoItsCostos) / montoItsNeto) * 100).toFixed(1) : 0));

      // 4. Estado de Pago (EDP) 100% Relacional (SPEC-141: excluye INFORMATIVO y no lee llaves EDP de json_field)
      const requiereOcHes = Boolean(crmV1.requiere_oc_hes ?? jf.datos_generales?.requiere_oc_hes ?? false);
      const tieneOc = ordenesCompra.length > 0 || Boolean(jf.oc_v1?.numero_oc);
      const numeroOc = jf.oc_v1?.numero_oc || ordenesCompra[0]?.numero_oc || null;

      const edpsProyectoRaw = edpsPorProyecto.get(p.id_proyecto) || [];
      const edpsProyectoLista = edpsProyectoRaw.map(e => {
        const dtesEdp = (dtesPorEdp.get(Number(e.id_edp)) || []).map(f => ({
          ...f,
          empresa_facturadora: f.razon_social_emisor || empresaCorto,
          cliente_receptor_rut: f.rut_receptor,
          cliente_receptor_nombre: f.razon_social_receptor
        }));
        const sumaDtesEdp = dtesEdp.reduce((acc, f) => acc + Math.round(Number(f.monto_neto || 0)), 0);
        const sumaDtesAcumEdp = Math.max(sumaDtesEdp, Math.round(Number(e.monto_facturado_edp || 0)));
        const cntDtesAcumEdp = Math.max(dtesEdp.length, Number(e.total_dtes_edp || 0));
        const montoNetoE = Math.round(Number(e.monto_neto || 0));
        const tieneFolioLegacySinDte = cntDtesAcumEdp === 0 && Boolean(e.folio_factura_erp) && e.folio_factura_erp !== 'SERVICIO INTERNO' && e.estado_edp === 'FACTURADO_CONFORME';
        const montoFacturadoEdp = e.estado_edp === 'CERRADO_INTERNO'
          ? 0
          : (sumaDtesAcumEdp > 0 ? sumaDtesAcumEdp : (tieneFolioLegacySinDte ? montoNetoE : 0));
        const saldoPendienteEdp = e.estado_edp === 'CERRADO_INTERNO'
          ? 0
          : Math.max(0, montoNetoE - montoFacturadoEdp);
        const flujoE = reconstruirFlujoEdpRelacional(e, {
          requiereOc: requiereOcHes,
          tieneOc,
          sumaNetoDte: sumaDtesAcumEdp,
          cntDte: cntDtesAcumEdp
        });
        const {
          aprobado_contabilidad: aprobadoContabilidadEdp,
          subestado_contabilidad: subestadoContabilidadEdp
        } = calcularSubestadoContabilidadEdp(e, sumaDtesAcumEdp, cntDtesAcumEdp);
        const visadoHito1 = Boolean(
          e.id_user_firma_1 ||
          flujoE?.firma_1_analista ||
          ['EN_CONTABILIDAD', 'FACTURACION_PARCIAL', 'FACTURADO_CONFORME'].includes(e.estado_edp)
        );
        const habilitadoFacturarEdp = Boolean(
          e.estado_edp !== 'CERRADO_INTERNO' &&
          !['OBSERVADO_CONTABILIDAD', 'DEVUELTO_CONTABILIDAD'].includes(e.estado_edp) &&
          (e.estado_edp !== 'FACTURADO_CONFORME' || saldoPendienteEdp > 0) &&
          (!requiereOcHes || tieneOc)
        );
        return {
          ...e,
          monto_neto: montoNetoE,
          monto_iva: Math.round(montoNetoE * 0.19),
          monto_total: Math.round(Number(e.monto_total || Math.round(montoNetoE * 1.19))),
          total_reportes_agrupados: Number(e.total_reportes_agrupados || 0),
          monto_facturado_edp: montoFacturadoEdp,
          saldo_pendiente_edp: saldoPendienteEdp,
          facturas_dte: dtesEdp,
          facturas_count: cntDtesAcumEdp,
          total_dtes_edp: cntDtesAcumEdp,
          edp_en_periodo: e.edp_en_periodo !== false,
          aprobado_contabilidad: aprobadoContabilidadEdp,
          subestado_contabilidad: subestadoContabilidadEdp,
          firma_1_analista: flujoE?.firma_1_analista || null,
          firma_2_contabilidad: flujoE?.firma_2_contabilidad || null,
          observacion_devolucion: flujoE?.observacion_devolucion || null,
          visado_hito_1: visadoHito1,
          habilitado_facturar_edp: habilitadoFacturarEdp
        };
      });
      const edpsMapById = new Map(edpsProyectoLista.map(e => [Number(e.id_edp), e]));

      const edpPendienteConta = edpsProyectoLista.find(e => e.estado_edp === 'EN_CONTABILIDAD' || e.estado_edp === 'FACTURACION_PARCIAL');
      const edpPrincipalRel = edpPendienteConta || edpsProyectoLista[edpsProyectoLista.length - 1] || null;

      const facturasDteLista = (dtesPorProyecto.get(p.id_proyecto) || []).map(f => ({
        ...f,
        id_dte: f.id_factura_dte,
        empresa_facturadora: f.razon_social_emisor || empresaCorto,
        cliente_receptor_rut: f.rut_receptor,
        cliente_receptor_nombre: f.razon_social_receptor,
        monto_neto: Math.round(Number(f.monto_neto || 0)),
        monto_iva: Math.round(Number(f.monto_iva || 0)),
        monto_total: Math.round(Number(f.monto_total || 0)),
        archivo_url: normalizarUrlDte(f.archivo_url)
      }));

      const edpFlujo = edpPrincipalRel
        ? reconstruirFlujoEdpRelacional(edpPrincipalRel, {
            requiereOc: requiereOcHes,
            tieneOc,
            sumaNetoDte: edpPrincipalRel.monto_facturado_edp,
            cntDte: edpPrincipalRel.facturas_count
          })
        : null;

      const tieneEdpCerradoInterno = edpsProyectoLista.some(e => e.estado_edp === 'CERRADO_INTERNO');
      const todosEdpCerradoInterno = edpsProyectoLista.length > 0 && edpsProyectoLista.every(e => e.estado_edp === 'CERRADO_INTERNO');
      const tieneFacturasEmitidas = facturasDteLista.length > 0 || edpsProyectoLista.some(e => Boolean(e.folio_factura_erp) && e.folio_factura_erp !== 'SERVICIO INTERNO' && e.estado_edp !== 'CERRADO_INTERNO');

      const f1Analista = edpFlujo?.firma_1_analista || null;
      const f2Contabilidad = edpFlujo?.firma_2_contabilidad || null;
      const f3Comercial = edpFlujo?.firma_3_comercial || jf.edp_firma_comercial || null;

      const edpEmitido = tieneFiltroFecha
        ? Boolean(edpsProyectoLista.length > 0 || tieneFacturasEmitidas)
        : Boolean(edpsProyectoLista.length > 0 || f1Analista || f2Contabilidad || f3Comercial || tieneFacturasEmitidas || p.estado_its === 'CONCLUIDO');
      const edpLiberado = tieneFiltroFecha
        ? Boolean(totalReports > 0 || edpEmitido || tieneFacturasEmitidas)
        : Boolean(totalReports > 0 || edpEmitido || tieneFacturasEmitidas || p.estado_its === 'CONCLUIDO');

      // Monto EDP de referencia: cuando el EDP NO está cerrado/facturado con DTE, prevalece el motor canónico vivo
      const descuentoTesoreria = Number(edpPrincipalRel?.descuento_tesoreria || 0);
      const baseEdpCalculado = Math.max(0, (montoDevengadoReports > 0 ? montoDevengadoReports : montoComprometido) - descuentoTesoreria);
      const edpCerradoConDte = Boolean(tieneFacturasEmitidas || p.id_proyecto_estado === 7 || edpFlujo?.estado === 'FACTURADO_CONFORME' || tieneEdpCerradoInterno);
      const montoEdpReferencia = (edpCerradoConDte && Number(edpFlujo?.monto_edp_neto || 0) > 0)
        ? Math.round(Number(edpFlujo.monto_edp_neto))
        : Math.round(baseEdpCalculado);
      let montoEdpEmitido = edpEmitido ? montoEdpReferencia : 0;

      const edpsCount = edpsProyectoLista.length;
      const edpsFacturadosCount = edpsProyectoLista.filter(
        e => (e.estado_edp === 'FACTURADO_CONFORME' && e.aprobado_contabilidad) || e.estado_edp === 'CERRADO_INTERNO'
      ).length;
      const edpsPendientesFacturarCount = edpsProyectoLista.filter(
        e => !((e.estado_edp === 'FACTURADO_CONFORME' && e.aprobado_contabilidad) || e.estado_edp === 'CERRADO_INTERNO')
      ).length;
      const todosEdpsAprobadosConta = edpsProyectoLista.length > 0 && edpsProyectoLista.every(
        e => e.aprobado_contabilidad || e.estado_edp === 'CERRADO_INTERNO'
      );
      const edpsPendientesAprobacionContaCount = edpsProyectoLista.filter(
        e => e.estado_edp !== 'CERRADO_INTERNO' && !e.aprobado_contabilidad && (e.visado_hito_1 || e.facturas_count > 0)
      ).length;
      const saldoExigibleInmediato = edpsProyectoLista
        .filter(e => e.habilitado_facturar_edp && e.visado_hito_1)
        .reduce((acc, e) => acc + e.saldo_pendiente_edp, 0);
      const edpsFolios = edpsProyectoLista.map(e => e.numero_edp).filter(Boolean);

      if (edpsProyectoLista.length > 0) {
        const sumaEdpsNeto = edpsProyectoLista.reduce((acc, e) => acc + Number(e.monto_neto || 0), 0);
        if (sumaEdpsNeto > 0) {
          montoEdpEmitido = Math.round(sumaEdpsNeto);
        }
      }

      // 5. Facturado DTE (Suma acumulada de todas las facturas DTE relacionales del servicio + legacy por EDP)
      const sumaNetoDtes = facturasDteLista.reduce((acc, f) => acc + (Number(f.monto_neto) || 0), 0);
      const sumaIvaDtes = facturasDteLista.reduce((acc, f) => acc + (Number(f.monto_iva) || 0), 0);
      const sumaTotalDtes = facturasDteLista.reduce((acc, f) => acc + (Number(f.monto_total) || 0), 0);

      const montoFacturadoNeto = edpsProyectoLista.length > 0
        ? (todosEdpCerradoInterno ? 0 : edpsProyectoLista.reduce((acc, e) => acc + e.monto_facturado_edp, 0))
        : (tieneEdpCerradoInterno
          ? 0
          : (sumaNetoDtes > 0 ? Math.round(sumaNetoDtes) : (tieneFacturasEmitidas ? Math.round(montoEdpReferencia) : 0)));
      const netoLegacyAdicional = Math.max(0, montoFacturadoNeto - Math.round(sumaNetoDtes));
      const montoFacturadoIva = todosEdpCerradoInterno
        ? 0
        : (sumaIvaDtes > 0
          ? Math.round(sumaIvaDtes) + Math.round(netoLegacyAdicional * 0.19)
          : Math.round(montoFacturadoNeto * 0.19));
      const montoFacturadoBruto = todosEdpCerradoInterno
        ? 0
        : (sumaTotalDtes > 0
          ? Math.round(sumaTotalDtes) + Math.round(netoLegacyAdicional * 1.19)
          : (montoFacturadoNeto > 0 ? Math.round(montoFacturadoNeto * 1.19) : 0));

      const facturaNumero = todosEdpCerradoInterno
        ? 'SERVICIO INTERNO'
        : (facturasDteLista.length > 0
            ? facturasDteLista.map(f => f.folio_dte).join(', ')
            : (edpsProyectoLista.map(e => e.folio_factura_erp).filter(Boolean).join(', ') || null));
      const fechaFacturacion = facturasDteLista.length > 0
        ? facturasDteLista[facturasDteLista.length - 1].fecha_emision
        : (edpsProyectoLista[edpsProyectoLista.length - 1]?.fecha_facturacion_erp || null);

      // Calce y Saldo Pendiente
      const montoBaseComparacion = montoEdpEmitido > 0 ? montoEdpEmitido : (montoDevengadoReports > 0 ? montoDevengadoReports : montoComprometido);
      const variacionEdpVsCotizado = montoBaseComparacion - montoComprometido;
      const variacionPct = montoComprometido > 0
        ? Number(((variacionEdpVsCotizado / montoComprometido) * 100).toFixed(1))
        : 0;
      let saldoPendienteFacturar = edpsProyectoLista.length > 0
        ? edpsProyectoLista.reduce((acc, e) => acc + e.saldo_pendiente_edp, 0)
        : (tieneEdpCerradoInterno ? 0 : Math.max(0, montoBaseComparacion - montoFacturadoNeto));

      const tieneEdpParcialPendiente = edpsProyectoLista.some(e => e.estado_edp === 'FACTURACION_PARCIAL' || e.estado_edp === 'EN_CONTABILIDAD');
      const todosEdpsFacturados = edpsProyectoLista.length > 0 && edpsProyectoLista.every(
        e => (e.estado_edp === 'FACTURADO_CONFORME' && e.aprobado_contabilidad) || e.estado_edp === 'CERRADO_INTERNO'
      );
      const reportsLibresCount = repsProyecto.filter(r => !r.id_edp).length;
      const esCierreTotalFacturado = Boolean(
        (tieneFacturasEmitidas || todosEdpCerradoInterno) &&
        !tieneEdpParcialPendiente &&
        todosEdpsAprobadosConta === true &&
        (p.id_proyecto_estado === 7 || todosEdpsFacturados || saldoPendienteFacturar === 0)
      );
      const esFacturacionParcial = Boolean(tieneFacturasEmitidas && !esCierreTotalFacturado && !todosEdpCerradoInterno);
      const facturado = tieneFacturasEmitidas || todosEdpCerradoInterno;
      const esDevueltoConObs = ['DEVUELTO_CONTABILIDAD', 'OBSERVADO_CONTABILIDAD'].includes(edpFlujo?.estado);
      const habilitadoFacturar = Boolean(!esCierreTotalFacturado && !todosEdpCerradoInterno && !esDevueltoConObs && edpLiberado && (!requiereOcHes || tieneOc));

      // Estado / Semáforo Contable
      const esProyRentalCont = esProyectoRental(p, lineas);
      let semaforoContable = 'ADJUDICADO_SIN_REPORTS';
      let semaforoLabel = 'Adjudicado (Sin Reports)';
      if (todosEdpCerradoInterno) {
        semaforoContable = 'SERVICIO_INTERNO';
        semaforoLabel = 'Servicio Interno (Compensado $0)';
      } else if (saldoPendienteFacturar <= 0 && tieneFacturasEmitidas && !todosEdpsAprobadosConta) {
        semaforoContable = 'PENDIENTE_APROBACION_CONTA';
        semaforoLabel = 'Factura DTE Cargada — Pendiente Aprobación FES Contabilidad (Maritza)';
      } else if (edpsProyectoLista.length > 1 && todosEdpsFacturados && Number(p.id_proyecto_estado) >= 6 && reportsLibresCount === 0) {
        semaforoContable = 'FACTURADO';
        semaforoLabel = `100% Facturado (${edpsCount} EDPs · ${facturasDteLista.length || edpsFacturadosCount} DTE)`;
      } else if (edpsProyectoLista.length > 1 && todosEdpsFacturados && (Number(p.id_proyecto_estado) === 5 || reportsLibresCount > 0)) {
        semaforoContable = 'FACTURACION_PARCIAL';
        semaforoLabel = `Cortes Emitidos Facturados (${edpsFacturadosCount}/${edpsCount} EDPs) · Continúa en Faena`;
      } else if (edpsProyectoLista.length > 1 && edpsFacturadosCount > 0 && edpsPendientesFacturarCount > 0) {
        semaforoContable = 'FACTURACION_PARCIAL';
        semaforoLabel = `Multi-EDP: ${edpsFacturadosCount}/${edpsCount} Facturados · Saldo EDP $${saldoPendienteFacturar.toLocaleString('es-CL')}`;
      } else if (esCierreTotalFacturado) {
        semaforoContable = 'FACTURADO';
        semaforoLabel = `100% Facturado (${facturasDteLista.length || 1} DTE: #${facturaNumero || 'OK'})`;
      } else if (esFacturacionParcial) {
        semaforoContable = 'FACTURACION_PARCIAL';
        semaforoLabel = `Facturación Parcial (${facturasDteLista.length} DTE · Saldo ${ '$' + saldoPendienteFacturar.toLocaleString('es-CL') })`;
      } else if (esDevueltoConObs) {
        semaforoContable = 'DEVUELTO_OBS';
        semaforoLabel = 'Devuelto con Obs. a Control Gestión';
      } else if (habilitadoFacturar) {
        semaforoContable = 'LISTO_FACTURAR';
        semaforoLabel = 'Listo para Facturar Inmediato';
      } else if (edpLiberado && requiereOcHes && !tieneOc) {
        semaforoContable = 'FALTA_OC';
        semaforoLabel = 'EDP Liberado — Esperando OC Cliente';
      } else if (edpEmitido) {
        semaforoContable = 'EN_CIRCUITO_EDP';
        semaforoLabel = 'En Circuito de Firmas EDP';
      } else if (totalReports > 0) {
        semaforoContable = 'DEVENGANDO_FAENA';
        semaforoLabel = 'Devengando en Terreno (Con Reports)';
      } else if (esProyRentalCont && Number(p.id_proyecto_estado) === 5) {
        semaforoContable = 'EN_ARRIENDO_RENTAL';
        semaforoLabel = 'En Arriendo Rental Activo';
      }

      // Acumular KPIs Globales (atribución estricta al período por hito cuando fecha_desde/fecha_hasta están activos)
      if (esDelPeriodoComercial) {
        kpiComprometidoNeto += montoComprometido;
        kpiComprometidoOts += 1;
      }
      if (totalReports > 0 || montoDevengadoReports > 0) {
        kpiDevengadoNeto += montoDevengadoReports;
        kpiDevengadoReports += totalReports;
        kpiDevengadoHoras += horasFacturablesPry;
      }
      if (tieneIts && montoItsNeto > 0) {
        kpiCerradoItsNeto += montoItsNeto;
        kpiCerradoItsCostos += montoItsCostos;
        kpiCerradoItsCount += 1;
      }
      const edpsEnPeriodoLista = tieneFiltroFecha
        ? edpsProyectoLista.filter(e => e.edp_en_periodo !== false)
        : edpsProyectoLista;
      const edpEnPeriodoFlag = tieneFiltroFecha ? edpsEnPeriodoLista.length > 0 : edpEmitido;
      const montoEdpPeriodo = tieneFiltroFecha
        ? Math.round(edpsEnPeriodoLista.reduce((acc, e) => acc + Number(e.monto_neto || 0), 0))
        : montoEdpEmitido;

      const facturasEnPeriodoLista = tieneFiltroFecha
        ? facturasDteLista.filter(f => f.dte_en_periodo !== false)
        : facturasDteLista;
      const facturasPeriodoCount = tieneFiltroFecha
        ? facturasEnPeriodoLista.length
        : Math.max(facturado && !todosEdpCerradoInterno ? 1 : 0, facturasDteLista.length);
      const dteEnPeriodoFlag = !tieneFiltroFecha || facturasPeriodoCount > 0;
      const montoFacturadoPeriodoNeto = tieneFiltroFecha
        ? (todosEdpCerradoInterno ? 0 : Math.round(facturasEnPeriodoLista.reduce((acc, f) => acc + (Number(f.monto_neto) || 0), 0)))
        : montoFacturadoNeto;
      const montoFacturadoPeriodoBruto = tieneFiltroFecha
        ? (todosEdpCerradoInterno ? 0 : Math.round(facturasEnPeriodoLista.reduce((acc, f) => acc + (Number(f.monto_total) || 0), 0)))
        : montoFacturadoBruto;

      if (edpEnPeriodoFlag && montoEdpPeriodo > 0) {
        kpiEmitidoEdpNeto += montoEdpPeriodo;
        kpiEmitidoEdpCount += 1;
      }
      if (habilitadoFacturar) {
        kpiListosFacturarNeto += saldoPendienteFacturar > 0 ? saldoPendienteFacturar : montoEdpReferencia;
        kpiListosFacturarCount += 1;
      }
      if (facturado && !tieneEdpCerradoInterno && dteEnPeriodoFlag) {
        kpiFacturadoNeto += montoFacturadoPeriodoNeto;
        kpiFacturadoBruto += montoFacturadoPeriodoBruto;
        kpiFacturadoCount += Math.max(1, facturasPeriodoCount);
      }

      const fechasRepsProyecto = repsProyecto.map(r => r.fecha_reporte_fmt).filter(Boolean).sort();
      const primerReportFecha = fechasRepsProyecto.length > 0 ? fechasRepsProyecto[0] : null;
      const ultimoReportFecha = fechasRepsProyecto.length > 0 ? fechasRepsProyecto[fechasRepsProyecto.length - 1] : null;

      const ocPrincipalObj = jf.oc_v1 || ordenesCompra[0] || null;
      const ocArchivoRaw = jf.oc_v1?.archivo_url || jf.oc_v1?.archivo?.url || ordenesCompra[0]?.archivo_url || ordenesCompra[0]?.archivo?.url || (ordenesCompra[0]?.archivo?.id_doc ? `/api/archivo/ver/${ordenesCompra[0].archivo.id_doc}` : null) || (jf.oc_v1?.archivo?.id_doc ? `/api/archivo/ver/${jf.oc_v1.archivo.id_doc}` : null);

      const eqRelLista = equiposRelPorProyecto.get(p.id_proyecto) || [];
      const personasLista = personasPorProyecto.get(p.id_proyecto) || [];
      const equipoPrincipalPatente = eqRelLista[0]?.patente || repsProyecto[0]?.equipo_patente || 'S/P';
      const opTerminadaFlag = Boolean(
        Number(p.id_proyecto_estado) >= 6 ||
        jf?.ejecucion_v1?.cierre_operativo?.cerrado === true
      );
      const enFaenaFlag = Boolean(
        !opTerminadaFlag && (
          totalReports > 0 ||
          jf?.ejecucion_v1?.viaje_iniciado ||
          jf?.ejecucion_v1?.preparacion_salida?.preparacion_finalizada ||
          edpsProyectoLista.length > 0
        )
      );
      const faseOperativa = opTerminadaFlag ? 'TERMINADA' : (enFaenaFlag ? 'EN_FAENA' : 'EN_PREPARACION');

      const edpsVisadosDeCobro = edpsProyectoLista.filter(e => e.visado_hito_1 && e.estado_edp !== 'CERRADO_INTERNO');
      const edpVisadoAlguno = edpsVisadosDeCobro.length > 0 || edpsProyectoLista.some(e => e.estado_edp === 'CERRADO_INTERNO');
      const edpEntregadoCliente = edpsVisadosDeCobro.length > 0
        ? edpsVisadosDeCobro.every(e => Boolean(e.copia_cliente_enviada))
        : Boolean(edpPrincipalRel?.copia_cliente_enviada || f3Comercial);

      const hoyUtcMs = Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate());
      const calcDiasDesde = (fInput) => {
        if (!fInput) return 0;
        const iso = normalizarFechaCorteIso(fInput);
        if (!iso) return 0;
        const parts = iso.split('-').map(Number);
        if (parts.length !== 3 || parts.some(Number.isNaN)) return 0;
        const tMs = Date.UTC(parts[0], parts[1] - 1, parts[2]);
        return Math.max(0, Math.floor((hoyUtcMs - tMs) / 86400000));
      };

      const diasSinEdp = (faseOperativa === 'TERMINADA' && !edpVisadoAlguno && !todosEdpCerradoInterno)
        ? calcDiasDesde(ultimoReportFecha || p.fecha_plan_fin || p.fecha_creacion)
        : 0;
      const edpSinEnviar = edpsVisadosDeCobro.find(e => !e.copia_cliente_enviada && e.saldo_pendiente_edp > 0);
      const diasEdpSinEnviar = (edpSinEnviar && !facturado)
        ? calcDiasDesde(edpSinEnviar.fecha_firma_1 || edpSinEnviar.fecha_emision)
        : 0;
      const diasEsperandoOc = (requiereOcHes && !tieneOc && !facturado)
        ? calcDiasDesde(edpPrincipalRel?.fecha_firma_1 || ultimoReportFecha || p.fecha_plan_ini || p.fecha_creacion)
        : 0;

      const enCursoCountPry = enCursoPorProyecto.get(Number(p.id_proyecto)) || 0;
      const repsParaRef = enCursoCountPry > 0
        ? [...repsProyecto, ...Array.from({ length: enCursoCountPry }, () => ({ estado_reporte: 'JORNADA_EN_CURSO', estado_jornada: 'JORNADA_EN_CURSO', es_reporte_interno: false }))]
        : repsProyecto;
      const refEval = evaluarPilaresREF({
        id_proyecto_estado: p.id_proyecto_estado,
        cierre_operativo_cerrado: jf?.ejecucion_v1?.cierre_operativo?.cerrado === true,
        es_rental: esProyRentalCont,
        reports: repsParaRef,
        its: p.id_its ? {
          id_its: p.id_its,
          estado_its: p.estado_its,
          id_user_elaborado: p.its_id_user_elaborado,
          id_user_aprobado: p.its_id_user_aprobado,
          id_user_recibido: p.its_id_user_recibido,
          codigo_validacion_fes: p.its_codigo_validacion_fes
        } : null,
        its_pasos_aprobados: p.its_pasos_aprobados,
        edps: edpsProyectoLista,
        dtes: facturasDteLista
      });
      const pilarReportsOk = refEval.reports_ok;
      const pilarItsOk = refEval.its_ok;
      const pilarEdpOk = refEval.edp_ok;
      const pilarFacturaOk = refEval.factura_ok;
      const pilaresTotalCumplidos = refEval.total_cumplidos;

      procesos.push({
        id_proyecto: p.id_proyecto,
        codi_proyecto: p.codi_proyecto || `OT-${p.id_proyecto}`,
        nombre_proyecto: p.nombre_proyecto || obraNombre,
        obra_nombre: obraNombre,
        obra_direccion: crmV1.obra_direccion || jf.obra_direccion || crmV1.direccion_faena || obraNombre || '',
        tripulacion_ot: personasLista,
        id_proyecto_estado: p.id_proyecto_estado,
        id_empresa: empId,
        empresa_emisora: empresaCorto,
        cliente_nombre: p.cliente_nombre,
        cliente_rut: p.cliente_rut,
        cliente_email: String(p.cliente_email_bd || '').trim().toLowerCase(),
        id_vendedor: idVendedorPry,
        vendedor_nombre: vendedorNombre,
        vendedor_email: vendedorEmailPry,
        equipo_principal_patente: equipoPrincipalPatente,
        equipos_patentes: Array.from(new Set(eqRelLista.map(e => e.patente).filter(Boolean))),
        equipos_asignados_resumen: eqRelLista.map(e => ({
          id_rel_equipo: e.id_rel_equipo,
          id_equipo: e.id_equipo,
          patente: e.patente,
          seccion_asignacion: e.seccion_asignacion,
          rol_equipo: e.rol_equipo,
          modalidad_traslado: e.json_field?.modalidad_traslado || null,
          fecha_plan_ini: e.fecha_plan_ini ? String(e.fecha_plan_ini).slice(0, 10) : null,
          fecha_plan_fin: e.fecha_plan_fin ? String(e.fecha_plan_fin).slice(0, 10) : null,
          horas_plan: e.horas_plan != null ? Number(e.horas_plan) : null
        })),
        personas_asignadas_resumen: personasLista.map(pe => ({
          id_user: pe.id_user,
          nombre: pe.nombre_completo || pe.nombre,
          rol_asignado: pe.rol_asignado,
          id_equipo: pe.id_equipo,
          fecha_plan_ini: pe.fecha_plan_ini ? String(pe.fecha_plan_ini).slice(0, 10) : null,
          fecha_plan_fin: pe.fecha_plan_fin ? String(pe.fecha_plan_fin).slice(0, 10) : null,
          horas_plan: pe.horas_plan != null ? Number(pe.horas_plan) : null
        })),
        fase_operativa: faseOperativa,
        distancia_km: distanciaKm,
        fecha_inicio: toIsoChile(p.fecha_plan_ini) || primerReportFecha || toIsoChile(p.fecha_creacion),
        fecha_creacion: toIsoChile(p.fecha_creacion),
        fecha_termino: toIsoChile(p.fecha_plan_fin) || ultimoReportFecha || null,
        // 1. Comprometido
        es_del_periodo_comercial: esDelPeriodoComercial,
        its_en_periodo: tieneIts,
        monto_comprometido: montoComprometido,
        monto_comprometido_periodo: esDelPeriodoComercial ? montoComprometido : 0,
        requiere_oc_hes: requiereOcHes,
        tiene_oc: tieneOc,
        numero_oc: numeroOc,
        monto_oc_neto: montoOcNeto,
        ordenes_compra: ordenesCompra,
        oc_archivo: ocArchivoRaw,
        oc_rut_emisor: ocPrincipalObj?.rut_emisor_oc || null,
        oc_rut_discrepante: Boolean(ocPrincipalObj?.rut_discrepante),
        oc_alerta_rut: ocPrincipalObj?.detalle_alerta_rut || null,
        ocs_proveedor: ocsProvPorProyecto.get(p.id_proyecto) || [],
        // 2. Devengado (Reports)
        total_reports: totalReports,
        reports_validados: reportsValidados,
        reports_pendientes: reportsPendientes,
        horas_operadas: Number(horasOperadasPry.toFixed(1)),
        horas_facturables: Number(horasFacturablesPry.toFixed(1)),
        horas_sobretiempo: Number(horasSobretiempoPry.toFixed(1)),
        monto_devengado_reports: montoDevengadoReports,
        reports_lista: repsProyecto.map(r => {
          const codRepList = normalizarUnidadCanon(r.unidad_cobro || '');
          const esNoHorList = UNIDADES_NO_HORARIAS_CANON.includes(codRepList);
          const hfList = parseNumStrict(r.horas_facturables);
          const hoList = Math.max(0, parseNumStrict(r.horas_operadas) ?? 0);
          return {
            id_reporte_avance: r.id_reporte_avance,
            fecha: r.fecha_reporte_fmt,
            operador: r.operador_nombre,
            rigger: r.rigger_nombre,
            equipo_patente: r.equipo_patente,
            equipo_modelo: r.equipo_modelo || r.equipo_nombre,
            horas_operadas: hoList,
            horas_facturables: esNoHorList ? 0 : (hfList !== null ? Math.max(0, hfList) : hoList),
            horas_sobretiempo: esNoHorList ? 0 : Math.max(0, parseNumStrict(r.horas_sobretiempo) ?? 0),
            estado_reporte: r.estado_reporte
          };
        }),
        // 3. ITS (Gestión Interna — oculta costos salariales a roles comerciales)
        id_its: p.id_its || null,
        folio_its: p.folio_its || null,
        estado_its: p.estado_its || 'SIN_ITS',
        monto_its_neto: montoItsNeto,
        monto_its_costos: esSoloComercialOAdmCom ? null : montoItsCostos,
        margen_its_pct: esSoloComercialOAdmCom ? null : margenItsPct,
        // 4. EDP (Prefactura Comercial y 3 Firmas FES)
        edp_emitido: edpEmitido,
        edp_visado_alguno: edpVisadoAlguno,
        edp_entregado_cliente: edpEntregadoCliente,
        fecha_envio_cliente: edpPrincipalRel?.fecha_envio_cliente || null,
        email_cliente_copia: edpPrincipalRel?.email_cliente_copia || null,
        dias_sin_edp: diasSinEdp,
        dias_edp_sin_enviar: diasEdpSinEnviar,
        dias_esperando_oc: diasEsperandoOc,
        archivado_biblioteca: Boolean(p.archivado_biblioteca),
        fecha_archivo_biblioteca: p.fecha_archivo_biblioteca || null,
        pilares_biblioteca: {
          reports_ok: pilarReportsOk,
          its_ok: pilarItsOk,
          edp_ok: pilarEdpOk,
          factura_ok: pilarFacturaOk,
          total_cumplidos: pilaresTotalCumplidos,
          listo_archivar: pilaresTotalCumplidos === 4,
          faltantes: refEval.faltantes,
          detalle: refEval.detalle
        },
        edp_estado: tieneEdpCerradoInterno ? 'CERRADO_INTERNO' : (edpFlujo?.estado || (esCierreTotalFacturado ? 'FACTURADO_CONFORME' : (edpEmitido ? 'EMITIDO' : 'PENDIENTE'))),
        edp_paso_actual: edpFlujo?.paso_actual || 1,
        firma_1_analista: f1Analista,
        firma_2_contabilidad: f2Contabilidad,
        firma_3_comercial: f3Comercial,
        observacion_devolucion: edpFlujo?.observacion_devolucion || null,
        monto_edp_neto: montoEdpEmitido,
        monto_edp_referencia: montoEdpReferencia,
        edp_en_periodo: edpEnPeriodoFlag,
        monto_edp_periodo: montoEdpPeriodo,
        dte_en_periodo: dteEnPeriodoFlag,
        monto_facturado_periodo: montoFacturadoPeriodoNeto,
        facturas_periodo_count: facturasPeriodoCount,
        habilitado_facturar: habilitadoFacturar,
        edps_count: edpsCount,
        edps_facturados_count: edpsFacturadosCount,
        edps_pendientes_facturar_count: edpsPendientesFacturarCount,
        todos_edps_aprobados_conta: todosEdpsAprobadosConta,
        edps_pendientes_aprobacion_conta_count: edpsPendientesAprobacionContaCount,
        saldo_exigible_inmediato: saldoExigibleInmediato,
        edps_folios: edpsFolios,
        estados_pago_lista: edpsProyectoLista,
        estados_pago: edpsProyectoLista,
        edp_pendiente_conta: edpPendienteConta || null,
        // 5. Facturado DTE (Multi-Factura) & Calce
        facturado,
        facturacion_parcial: esFacturacionParcial,
        facturas_count: facturasDteLista.length,
        facturas_dte: facturasDteLista,
        factura_numero: facturaNumero,
        fecha_facturacion: fechaFacturacion,
        monto_facturado_neto: montoFacturadoNeto,
        monto_facturado_iva: montoFacturadoIva,
        monto_facturado_bruto: montoFacturadoBruto,
        saldo_pendiente_facturar: saldoPendienteFacturar,
        variacion_edp_vs_cotizado: variacionEdpVsCotizado,
        variacion_pct: variacionPct,
        semaforo_contable: semaforoContable,
        semaforo_label: semaforoLabel
      });

      // =========================================================================
      // POBLAR SUBMENÚ 2: HORAS DE OPERADORES Y RIGGERS (Formato Horas Operadores.xlsx + ITS Validado)
      // =========================================================================
      const viaticoPryTotal = viaticosPorProyecto.get(p.id_proyecto) || 0;
      const viaticoPorReport = totalReports > 0 ? Math.round(viaticoPryTotal / totalReports) : 0;

      // Resolver referencia comercial de la OT sin división arbitraria / 9
      const clsContabilidadOt = resolverPrincipalYModalidadOT(jf, null, eqRelLista);
      const lineaEqPrincipalCont = clsContabilidadOt?.lineaPrincipal || lineas.find(l => {
        const tipoUpper = String(l.tipo || '').toUpperCase();
        return ['GRUAS TELESCOPICAS', 'GRUA HORQUILLA', 'MANIPULADOR TELESCOPICO', 'CAMION PLUMA', 'ALZAHOMBRES / PLATAFORMAS'].includes(tipoUpper);
      }) || null;
      const unidadCanonOtCont = lineaEqPrincipalCont
        ? normalizarUnidadCanon(lineaEqPrincipalCont.unidad || lineaEqPrincipalCont.unidad_cobro || '', lineaEqPrincipalCont)
        : (clsContabilidadOt?.unidadCanon || UNIDADES_CANON.OTRO);
      const valUnitPrincipalCont = parseNumStrict(
        lineaEqPrincipalCont?.valorUnitario ?? lineaEqPrincipalCont?.precio_unitario ?? lineaEqPrincipalCont?.valor_unitario ?? lineaEqPrincipalCont?.tarifa
      ) ?? 0;

      let valorHoraServicioOt = 0;
      if ([UNIDADES_CANON.HORA_EFECTIVA, UNIDADES_CANON.HRS_DIA_MIN, UNIDADES_CANON.HRS_MES_MIN].includes(unidadCanonOtCont) && valUnitPrincipalCont > 0) {
        valorHoraServicioOt = Math.round(valUnitPrincipalCont);
      } else if (unidadCanonOtCont === UNIDADES_CANON.VALOR_FIJO_DIARIO && valUnitPrincipalCont > 0) {
        valorHoraServicioOt = Math.round(valUnitPrincipalCont);
      }
      if (valorHoraServicioOt === 0 && horasFacturablesPry > 0 && montoDevengadoReports > 0 && !UNIDADES_NO_HORARIAS_CANON.includes(unidadCanonOtCont)) {
        valorHoraServicioOt = Math.round(montoDevengadoReports / horasFacturablesPry);
      }

      const itsValidadoFlag = Boolean(p.estado_its === 'CONCLUIDO' || p.estado_its === 'APROBADO');
      const despProyecto = despPorProyecto.get(p.id_proyecto) || [];
      const buscarViajeParaReport = (rep) => {
        if (rep.id_log_desplazamiento && despPorId.has(String(rep.id_log_desplazamiento))) {
          const vDirecto = despPorId.get(String(rep.id_log_desplazamiento));
          if (vDirecto && vDirecto.origen_registro !== 'WEB_PMO') return vDirecto;
        }
        const fRep = rep.fecha_reporte_fmt;
        const candidatos = despProyecto.filter(d => {
          if (d.origen_registro === 'WEB_PMO') return false;
          const mismoDia = d.fecha_viaje_fmt === fRep;
          const mismoEquipo = rep.id_equipo && d.id_equipo && Number(d.id_equipo) === Number(rep.id_equipo);
          const mismoChofer = rep.id_user_operador && d.id_user_chofer && Number(rep.id_user_operador) === Number(d.id_user_chofer);
          return mismoDia && (mismoEquipo || mismoChofer);
        });
        if (candidatos.length > 0) return candidatos[0];
        return despProyecto.find(d => d.origen_registro !== 'WEB_PMO' && d.fecha_viaje_fmt === fRep) || null;
      };

      const calcularHorasFleteViaje = (viaje) => {
        if (!viaje) return 0;
        if (viaje.horas_viaje_pagar !== null && viaje.horas_viaje_pagar !== undefined && Number.isFinite(Number(viaje.horas_viaje_pagar))) {
          return Math.max(0, Number(Number(viaje.horas_viaje_pagar).toFixed(2)));
        }
        if (viaje.horas_viaje_reales !== null && viaje.horas_viaje_reales !== undefined && Number.isFinite(Number(viaje.horas_viaje_reales))) {
          return Math.max(0, Number(Number(viaje.horas_viaje_reales).toFixed(2)));
        }
        if (viaje.fecha_salida_efectiva && viaje.fecha_llegada_efectiva) {
          const msEf = new Date(viaje.fecha_llegada_efectiva).getTime() - new Date(viaje.fecha_salida_efectiva).getTime();
          if (msEf > 0) {
            const colMin = Number(viaje.colacion_minutos || 0);
            const msNeto = Math.max(0, msEf - colMin * 60000);
            return Number((msNeto / 3600000).toFixed(2));
          }
        }
        let msFlete = 0;
        if (viaje.fecha_salida_patio && viaje.fecha_llegada_faena) {
          const d1 = new Date(viaje.fecha_llegada_faena).getTime() - new Date(viaje.fecha_salida_patio).getTime();
          if (d1 > 0) msFlete += d1;
        }
        if (viaje.fecha_salida_faena && viaje.fecha_llegada_patio) {
          const d2 = new Date(viaje.fecha_llegada_patio).getTime() - new Date(viaje.fecha_salida_faena).getTime();
          if (d2 > 0) msFlete += d2;
        }
        return msFlete > 0 ? Number((msFlete / 3600000).toFixed(2)) : 0;
      };

      const formatHhMmSsFromMs = (ms) => {
        const totalSec = Math.max(0, Math.round(ms / 1000));
        const hh = Math.floor(totalSec / 3600);
        const mm = Math.floor((totalSec % 3600) / 60);
        const ss = totalSec % 60;
        return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
      };

      const formatHoraCl = (ts) => {
        if (!ts) return '';
        const d = new Date(ts);
        if (isNaN(d.getTime())) return '';
        return d.toLocaleTimeString('es-CL', { timeZone: 'America/Santiago', hour: '2-digit', minute: '2-digit', hour12: false });
      };

      const formatFechaHoraCl = (ts, fallbackDate = '') => {
        if (ts) {
          const d = new Date(ts);
          if (!isNaN(d.getTime())) {
            const f = d.toLocaleDateString('en-CA', { timeZone: 'America/Santiago' });
            const h = d.toLocaleTimeString('es-CL', { timeZone: 'America/Santiago', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
            return `${f} ${h}`;
          }
        }
        return fallbackDate ? `${fallbackDate} 00:00:00` : '';
      };

      const repsFiltradosPry = repsProyecto.filter(rep => {
        if (fechaDesde && rep.fecha_reporte_fmt && rep.fecha_reporte_fmt < fechaDesde) return false;
        if (fechaHasta && rep.fecha_reporte_fmt && rep.fecha_reporte_fmt > fechaHasta) return false;
        if (rep.estado_jornada === 'JORNADA_EN_CURSO' && !rep.fecha_termino_servicio) return false;
        if (rep.estado_reporte === 'ANULADO') return false;
        return true;
      });

      // Determinar qué único report cronológico recibe el montoFleteCotizado de la OT (sin duplicar entre días)
      let reportIdFleteComercial = null;
      if (montoFleteCotizado > 0 && repsFiltradosPry.length > 0) {
        const repsCrono = [...repsFiltradosPry].reverse();
        for (const rCand of repsCrono) {
          const liqCand = rCand.ajustes_analista?.liquidacion_personal_dia || null;
          const vCand = buscarViajeParaReport(rCand);
          const regCand = String(crmV1.regimen_operacional || crmV1.tipo_contexto || liqCand?.regimen || '').toUpperCase();
          const esRuralCand = regCand.includes('RURAL') || montoFleteCotizado > 0 || Boolean(rCand.incluye_flete_independiente);
          const hrsFCand = (liqCand?.horas_flete_pagar !== undefined && liqCand?.horas_flete_pagar !== null)
            ? Number(liqCand.horas_flete_pagar)
            : (esRuralCand ? calcularHorasFleteViaje(vCand) : 0);
          if (hrsFCand > 0) {
            reportIdFleteComercial = rCand.id_reporte_avance;
            break;
          }
        }
      }

      const diasAsistidosContSet = new Set(repsFiltradosPry.map(r => r.fecha_reporte_fmt).filter(Boolean));
      const diasAsistidosContPry = Math.max(1, diasAsistidosContSet.size || repsFiltradosPry.length);
      const fechasEqValorFijoDiarioVistas = new Set();
      const usedViajeGpsIds = new Set();

      for (const rep of repsFiltradosPry) {
        const liqRep = rep.ajustes_analista?.liquidacion_personal_dia || null;
        const reportValidadoFlag = Boolean(rep.estado_reporte === 'VALIDADO_ANALISTA' || liqRep?.validado_rrhh);
        const reportValidadoLabel = reportValidadoFlag ? 'SÍ' : 'NO';
        const viajeDia = buscarViajeParaReport(rep);
        if (viajeDia && viajeDia.origen_registro !== 'WEB_PMO' && viajeDia.id_log_desplazamiento) {
          usedViajeGpsIds.add(Number(viajeDia.id_log_desplazamiento));
        }

        const hrsMaqReales = Number(rep.horas_operadas || 0);
        // Cálculo salarial RRHH intacto: exclusivamente ventana horaria / horas_operadas
        const hrsMaqPagar = (liqRep?.horas_faena_pagar !== undefined && liqRep?.horas_faena_pagar !== null)
          ? Number(liqRep.horas_faena_pagar)
          : Number(rep.horas_operadas || 0);

        const regimenPry = String(crmV1.regimen_operacional || crmV1.tipo_contexto || liqRep?.regimen || '').toUpperCase();
        const esRuralOTraslado = regimenPry.includes('RURAL') || montoFleteCotizado > 0 || Boolean(rep.incluye_flete_independiente);
        const hrsFletePagar = (liqRep?.horas_flete_pagar !== undefined && liqRep?.horas_flete_pagar !== null)
          ? Number(liqRep.horas_flete_pagar)
          : (esRuralOTraslado ? calcularHorasFleteViaje(viajeDia) : 0);

        const hrsTotal = Number((hrsMaqPagar + hrsFletePagar).toFixed(1));
        const hrsSt = Number(rep.horas_sobretiempo || 0);
        const hrsNorm = Math.max(0, Number((hrsMaqPagar - hrsSt).toFixed(1)));
        const valorHoraOpDia = liqRep?.precio_unitario !== undefined && Number(liqRep.precio_unitario) > 0
          ? Number(liqRep.precio_unitario)
          : resolverValorHoraOperadorSSOT(lineas, { ...rep, proyecto_json: jf }, eqRelLista);

        // Referencia comercial del día según unidadCanon (sin dividir / 9 ni multiplicar canon mensual/diario por horas)
        const clsRepCont = rep.id_equipo ? resolverPrincipalYModalidadOT(jf, rep.id_equipo, eqRelLista) : clsContabilidadOt;
        const lineaRepCont = clsRepCont?.lineaPrincipal || lineaEqPrincipalCont;
        const unidadCanonRepCont = (rep.unidad_cobro && String(rep.unidad_cobro).trim())
          ? normalizarUnidadCanon(rep.unidad_cobro, lineaRepCont || {})
          : (clsRepCont?.unidadCanon || unidadCanonOtCont);
        const valUnitRepCont = parseNumStrict(
          lineaRepCont?.valorUnitario ?? lineaRepCont?.precio_unitario ?? lineaRepCont?.valor_unitario ?? lineaRepCont?.tarifa
        ) ?? valUnitPrincipalCont;

        let valorHoraServicioDia = valorHoraServicioOt;
        let totalServicioMaqDia = 0;

        if (unidadCanonRepCont === UNIDADES_CANON.VALOR_FIJO_DIARIO) {
          const keyDiaEq = `${rep.id_equipo || rep.equipo_patente || 'EQ'}::${rep.fecha_reporte_fmt || rep.id_reporte_avance}`;
          valorHoraServicioDia = Math.round(valUnitRepCont);
          if (!fechasEqValorFijoDiarioVistas.has(keyDiaEq)) {
            fechasEqValorFijoDiarioVistas.add(keyDiaEq);
            totalServicioMaqDia = Math.round(valUnitRepCont);
          } else {
            totalServicioMaqDia = 0;
          }
        } else if (unidadCanonRepCont === UNIDADES_CANON.VALOR_FIJO || unidadCanonRepCont === UNIDADES_CANON.VALOR_FIJO_MENSUAL) {
          const cantCanon = Math.max(1, parseNumStrict(lineaRepCont?.periodos_mensuales ?? lineaRepCont?.cantidad_meses ?? lineaRepCont?.cantidad) ?? 1);
          const canonProrrateadoDia = Math.round((valUnitRepCont * cantCanon) / diasAsistidosContPry);
          valorHoraServicioDia = canonProrrateadoDia;
          totalServicioMaqDia = canonProrrateadoDia;
        } else if ([UNIDADES_CANON.HORA_EFECTIVA, UNIDADES_CANON.HRS_DIA_MIN, UNIDADES_CANON.HRS_MES_MIN].includes(unidadCanonRepCont)) {
          const hfRepRaw = parseNumStrict(rep.horas_facturables);
          const esRelevoIntradiaMismoDia = repsFiltradosPry.filter(x => x.fecha_reporte_fmt && x.fecha_reporte_fmt === rep.fecha_reporte_fmt).length > 1;
          const hrsFacturablesDia = esRelevoIntradiaMismoDia
            ? Math.max(0, parseNumStrict(rep.horas_operadas) ?? 0)
            : (hfRepRaw !== null ? Math.max(0, hfRepRaw) : Math.max(0, parseNumStrict(rep.horas_operadas) ?? 0));
          valorHoraServicioDia = Math.round(valUnitRepCont > 0 ? valUnitRepCont : valorHoraServicioOt);
          totalServicioMaqDia = Math.round(hrsFacturablesDia * valorHoraServicioDia);
        } else {
          valorHoraServicioDia = valorHoraServicioOt;
          totalServicioMaqDia = Math.round(hrsMaqPagar * valorHoraServicioOt);
        }
        const montoFleteDiaCliente = (rep.id_reporte_avance === reportIdFleteComercial && montoFleteCotizado > 0)
          ? Math.round(montoFleteCotizado)
          : 0;
        const totalOperadorMaqDia = (liqRep?.monto_faena_total !== undefined && liqRep?.monto_faena_total !== null)
          ? Math.round(Number(liqRep.monto_faena_total))
          : Math.round(hrsMaqPagar * valorHoraOpDia);
        const totalOperadorFleteDia = (liqRep?.monto_flete_total !== undefined && liqRep?.monto_flete_total !== null)
          ? Math.round(Number(liqRep.monto_flete_total))
          : Math.round(hrsFletePagar * valorHoraOpDia);

        const hrsDoblesOp = (liqRep?.horas_dobles_operador !== undefined && liqRep?.horas_dobles_operador !== null)
          ? Math.max(0, Number(liqRep.horas_dobles_operador))
          : 0;
        const totalOperadorDoblesDia = (liqRep?.monto_dobles_total !== undefined && liqRep?.monto_dobles_total !== null)
          ? Math.round(Number(liqRep.monto_dobles_total))
          : Math.round(hrsDoblesOp * valorHoraOpDia);

        const viaticoOpDia = (liqRep?.monto_viatico_operador !== undefined && liqRep?.monto_viatico_operador !== null)
          ? Math.round(Number(liqRep.monto_viatico_operador))
          : (viaticoPorReport > 0
              ? viaticoPorReport
              : (hrsTotal >= 8 ? Math.min(18000, 7000 + Math.floor(hrsTotal - 8) * 1000) : 0));
        const repsMismaFechaDia = repsFiltradosPry.filter(x => x.fecha_reporte_fmt && x.fecha_reporte_fmt === rep.fecha_reporte_fmt);
        let sufijoTramoFolio = '';
        if (repsMismaFechaDia.length > 1) {
          const ordenadosDia = [...repsMismaFechaDia].sort((a, b) => {
            const ta = a.fecha_inicio_servicio ? new Date(a.fecha_inicio_servicio).getTime() : 0;
            const tb = b.fecha_inicio_servicio ? new Date(b.fecha_inicio_servicio).getTime() : 0;
            return ta !== tb ? ta - tb : Number(a.id_reporte_avance || 0) - Number(b.id_reporte_avance || 0);
          });
          const idxTramo = ordenadosDia.findIndex(x => Number(x.id_reporte_avance) === Number(rep.id_reporte_avance));
          if (idxTramo >= 0) sufijoTramoFolio = `-T${idxTramo + 1}`;
        }
        const reportFolio = rep.folio_correlativo
          ? `REP-${p.codi_proyecto || ('OT-' + p.id_proyecto)}-D${rep.folio_correlativo}${sufijoTramoFolio}`
          : String(rep.id_reporte_avance);

        // Calcular horas_reales puerta a puerta HH:MM:SS para Planilla SERVICIOS y Viáticos
        let horasRealesStr = '00:00:00';
        if (viajeDia?.fecha_salida_patio && viajeDia?.fecha_llegada_patio) {
          const msPuerta = new Date(viajeDia.fecha_llegada_patio).getTime() - new Date(viajeDia.fecha_salida_patio).getTime();
          if (msPuerta > 0) horasRealesStr = formatHhMmSsFromMs(msPuerta);
        }
        if (horasRealesStr === '00:00:00' && rep.fecha_inicio_servicio && rep.fecha_termino_servicio) {
          const msRep = new Date(rep.fecha_termino_servicio).getTime() - new Date(rep.fecha_inicio_servicio).getTime();
          if (msRep > 0) horasRealesStr = formatHhMmSsFromMs(msRep);
        }
        if (horasRealesStr === '00:00:00' && Number(liqRep?.horas_efectivas_viatico || 0) > 0) {
          horasRealesStr = formatHhMmSsFromMs(Number(liqRep.horas_efectivas_viatico) * 3600000);
        }
        if (horasRealesStr === '00:00:00' && hrsTotal > 0) {
          horasRealesStr = formatHhMmSsFromMs(hrsTotal * 3600000);
        }

        // [REQ-1205] Fórmula canónica de Horas Viático: Hora Término Faena - Hora Llegada Faena - Tiempo Colación
        let msFaena = 0;
        if (rep.fecha_inicio_servicio && rep.fecha_termino_servicio) {
          const tIni = new Date(rep.fecha_inicio_servicio).getTime();
          const tFin = new Date(rep.fecha_termino_servicio).getTime();
          if (tFin > tIni) msFaena = tFin - tIni;
        } else if (viajeDia?.fecha_llegada_faena && viajeDia?.fecha_salida_faena) {
          const tIni = new Date(viajeDia.fecha_llegada_faena).getTime();
          const tFin = new Date(viajeDia.fecha_salida_faena).getTime();
          if (tFin > tIni) msFaena = tFin - tIni;
        }
        if (msFaena === 0) {
          const hIniStr = (rep.hora_inicio_cl ? rep.hora_inicio_cl.slice(0, 5) : '') || liqRep?.hora_inicio;
          const hFinStr = (rep.hora_termino_cl ? rep.hora_termino_cl.slice(0, 5) : '') || liqRep?.hora_termino;
          if (hIniStr && hFinStr) {
            const [h1, m1] = hIniStr.split(':').map(Number);
            const [h2, m2] = hFinStr.split(':').map(Number);
            if (!isNaN(h1) && !isNaN(m1) && !isNaN(h2) && !isNaN(m2)) {
              let mins = (h2 * 60 + m2) - (h1 * 60 + m1);
              if (mins < 0) mins += 24 * 60;
              msFaena = mins * 60 * 1000;
            }
          }
        }
        if (msFaena === 0 && hrsMaqReales > 0) {
          msFaena = hrsMaqReales * 3600000;
        }

        const colacionHoras = Number(liqRep?.horas_colacion ?? (liqRep?.tiempo_colacion_minutos !== undefined && liqRep?.tiempo_colacion_minutos !== null ? Number(liqRep.tiempo_colacion_minutos) / 60 : (rep.horas_colacion ?? 0)));
        const msColacion = Math.max(0, colacionHoras * 3600000);
        const msViaticoNeto = Math.max(0, msFaena - msColacion);
        const horasViaticoNum = Number((msViaticoNeto / 3600000).toFixed(1));
        const horasViaticoStr = formatHhMmSsFromMs(msViaticoNeto);

        // [REQ-1205] Resolver Riggers asociados a la faena (desde tedp_reporte_avance o asignación tpry_rel_persona)
        const riggersOt = (personasPorProyecto.get(p.id_proyecto) || [])
          .filter(per => per.rol.includes('RIGGER') || per.cargo.includes('RIGGER'));
        const riggerNombreEfectivo = rep.rigger_nombre || (riggersOt.length > 0 ? riggersOt.map(r => r.nombre_completo).join(', ') : '');

        let facturaReport = '';
        let reportFacturadoFlag = false;
        if (edpsProyectoLista.length > 0) {
          if (rep.id_edp && edpsMapById.has(Number(rep.id_edp))) {
            const edpRep = edpsMapById.get(Number(rep.id_edp));
            if (edpRep.estado_edp !== 'CERRADO_INTERNO') {
              const foliosEdpRep = (edpRep.facturas_dte || []).map(f => f.folio_dte).filter(Boolean).join(', ');
              const folioLegacyRep = (edpRep.folio_factura_erp && edpRep.folio_factura_erp !== 'SERVICIO INTERNO') ? edpRep.folio_factura_erp : '';
              facturaReport = foliosEdpRep || folioLegacyRep || '';
              reportFacturadoFlag = Boolean(facturaReport || edpRep.estado_edp === 'FACTURADO_CONFORME');
            }
          }
        } else if (facturado && !tieneEdpCerradoInterno) {
          facturaReport = facturaNumero || '';
          reportFacturadoFlag = Boolean(facturaReport);
        }

        const buildServicioSabanaRow = ({ tipoLineaSabana, valorLinea, valorViaticoSabana = 'N/A', horasLinea, valorHoraLinea, valorTraslLinea = 0, valorHoraOpLinea = 0, valorHoraExtraLinea = 0, horasExtraLinea = 0 }) => {
          const kmIniVal = Number(viajeDia?.km_inicial ?? rep.odometro_inicio ?? 0);
          const kmFinVal = Number(viajeDia?.km_final ?? rep.odometro_termino ?? 0);
          const kmRecorridos = kmFinVal > kmIniVal ? Number((kmFinVal - kmIniVal).toFixed(1)) : distanciaKm;
          const horoIniVal = Number(rep.horometro_inicio ?? viajeDia?.horometro_inicial ?? 0);
          const horoFinVal = Number(rep.horometro_termino ?? viajeDia?.horometro_final ?? 0);
          return {
            fecha: rep.fecha_reporte_fmt || '',
            orden: p.codi_proyecto || `OT-${p.id_proyecto}`,
            nombreclie: p.cliente_nombre || '',
            chofer: String(rep.operador_nombre || 'OPERADOR').trim().toUpperCase(),
            horasalida: formatHoraCl(viajeDia?.fecha_salida_patio) || liqRep?.hora_salida || '',
            kmsalida: kmIniVal,
            horosalida: Number(viajeDia?.horometro_inicial ?? horoIniVal),
            nivelcsali: viajeDia?.combustible_salida || '',
            horallegad: formatHoraCl(viajeDia?.fecha_llegada_faena) || (rep.hora_inicio_cl ? rep.hora_inicio_cl.slice(0, 5) : '') || liqRep?.hora_inicio || '',
            kmllegad: Number(viajeDia?.km_final ?? kmIniVal),
            horollegad: Number(viajeDia?.horometro_final ?? horoIniVal),
            horatermi: formatHoraCl(viajeDia?.fecha_salida_faena) || (rep.hora_termino_cl ? rep.hora_termino_cl.slice(0, 5) : '') || liqRep?.hora_termino || '',
            kmtermi: Number(rep.odometro_termino ?? viajeDia?.km_final ?? 0),
            horotermi: horoFinVal,
            horallegap: formatHoraCl(viajeDia?.fecha_llegada_patio) || liqRep?.hora_retorno || '',
            kmllegap: kmFinVal,
            horollegap: Number(viajeDia?.horometro_final ?? horoFinVal),
            'Horas reales': horasRealesStr,
            'Horas Viático': horasViaticoStr,
            'Valor Viático': valorViaticoSabana,
            Valor: valorViaticoSabana,
            usuario: rep.operador_email || vendedorNombre || 'Sistema GSP',
            fechacrea: formatFechaHoraCl(rep.fecha_registro, rep.fecha_reporte_fmt),
            tipo: tipoLineaSabana,
            vehiculo: rep.equipo_tipo || 'GRUA',
            patente: rep.equipo_patente || 'S/P',
            valorhorao: valorHoraOpLinea,
            accesorio: '',
            daccesorio: '',
            rigger: riggerNombreEfectivo,
            reports: reportFolio,
            folio_fisico: rep.folio_fisico || '',
            inicial: horoIniVal,
            final: horoFinVal,
            horas: horasLinea,
            valorhora: valorHoraLinea,
            kminicial: kmIniVal,
            kmfinal: kmFinVal,
            kilometros: kmRecorridos,
            valortrasl: valorTraslLinea,
            totahxv: valorLinea,
            facturado: facturaReport || 'N',
            vxkm: (distanciaKm > 0 && tipoLineaSabana === 'Flete' && valorTraslLinea > 0) ? Math.round(valorTraslLinea / distanciaKm) : 0,
            valorhorae: valorHoraExtraLinea,
            horaextras: horasExtraLinea,
            esta: reportFacturadoFlag ? 'F' : (reportValidadoFlag ? 'V' : 'P')
          };
        };

        // Registrar Operador (1ª línea Hora Máquina + 2ª línea independiente Hora Flete si hrsFletePagar > 0)
        if (rep.id_user_operador || rep.operador_nombre) {
          const opKey = buildWorkerIdentityKey(rep.id_user_operador, rep.operador_rut, rep.operador_nombre);
          if (!mapaTrabajadores.has(opKey)) {
            mapaTrabajadores.set(opKey, {
              key: opKey,
              id_user: rep.id_user_operador || null,
              nombre_completo: rep.operador_nombre || 'Operador',
              rut: rep.operador_rut || 'S/R',
              email: rep.operador_email || '',
              rol: 'OPERADOR',
              empresa_holding: empresaCorto,
              ots_set: new Set(),
              fechas_set: new Set(),
              reports_count: 0,
              horas_normales: 0,
              horas_sobretiempo: 0,
              horas_maquina: 0,
              horas_flete: 0,
              horas_dobles: 0,
              horas_totales: 0,
              horas_maq_totales: 0,
              valor_hora_operador_ref: valorHoraOpDia,
              total_servicio_clp: 0,
              total_operador_clp: 0,
              monto_maquina_operador_clp: 0,
              monto_flete_operador_clp: 0,
              monto_dobles_operador_clp: 0,
              viaticos_clp: 0,
              reports_validados_count: 0,
              its_validados_count: 0
            });
          }
          const tOp = mapaTrabajadores.get(opKey);
          tOp.ots_set.add(p.codi_proyecto || `OT-${p.id_proyecto}`);
          if (rep.fecha_reporte_fmt) tOp.fechas_set.add(rep.fecha_reporte_fmt);
          tOp.reports_count += 1;
          tOp.horas_normales = Number((tOp.horas_normales + hrsNorm).toFixed(1));
          tOp.horas_sobretiempo = Number((tOp.horas_sobretiempo + hrsSt).toFixed(1));
          tOp.horas_maquina = Number((tOp.horas_maquina + hrsMaqPagar).toFixed(1));
          tOp.horas_flete = Number((tOp.horas_flete + hrsFletePagar).toFixed(1));
          tOp.horas_totales = Number((tOp.horas_maquina + tOp.horas_flete).toFixed(1));
          tOp.horas_maq_totales = Number((tOp.horas_maq_totales + hrsMaqPagar).toFixed(1));
          if (valorHoraOpDia > 0) tOp.valor_hora_operador_ref = valorHoraOpDia;
          tOp.total_servicio_clp += (totalServicioMaqDia + montoFleteDiaCliente);
          tOp.monto_maquina_operador_clp += totalOperadorMaqDia;
          tOp.monto_flete_operador_clp += totalOperadorFleteDia;
          tOp.horas_dobles = Number(((tOp.horas_dobles || 0) + hrsDoblesOp).toFixed(1));
          tOp.monto_dobles_operador_clp = (tOp.monto_dobles_operador_clp || 0) + totalOperadorDoblesDia;
          tOp.total_operador_clp += (totalOperadorMaqDia + totalOperadorFleteDia + totalOperadorDoblesDia);
          tOp.viaticos_clp += viaticoOpDia;
          if (reportValidadoFlag) {
            tOp.reports_validados_count += 1;
            tOp.its_validados_count += 1;
          }

          // 1ª fila: Hora Máquina
          detalleJornadasPersonal.push({
            id_reporte: rep.id_reporte_avance,
            tipo_linea: 'HORA_MAQUINA',
            tipo_linea_label: 'Hora Máquina',
            orden: p.codi_proyecto || `OT-${p.id_proyecto}`,
            codi_proyecto: p.codi_proyecto || `OT-${p.id_proyecto}`,
            fecha: rep.fecha_reporte_fmt || '',
            vehiculo: rep.equipo_tipo || 'GRUA',
            patente: rep.equipo_patente || 'S/P',
            equipo_patente: rep.equipo_patente || 'S/P',
            equipo_modelo: rep.equipo_modelo || rep.equipo_nombre,
            valor_hora_operador: valorHoraOpDia,
            cliente_nombre: p.cliente_nombre,
            vendedor_nombre: vendedorNombre,
            report_nro: reportFolio,
            folio_fisico: rep.folio_fisico || null,
            valor_hora_servicio: valorHoraServicioDia,
            horas: hrsMaqPagar,
            horas_maq: hrsMaqPagar,
            horas_maq_reales: hrsMaqReales,
            horas_flete: 0,
            horas_dobles: hrsDoblesOp,
            horas_normales: hrsNorm,
            horas_sobretiempo: hrsSt,
            horas_totales: hrsMaqPagar,
            total_servicio: totalServicioMaqDia,
            total_operador: totalOperadorMaqDia + totalOperadorDoblesDia,
            factura_nro: facturaReport,
            report_validado: reportValidadoFlag,
            report_validado_label: reportValidadoLabel,
            its_validado: reportValidadoFlag,
            its_validado_label: reportValidadoLabel,
            validado_fes: reportValidadoFlag,
            codigo_fes: rep.codigo_validacion_fes || liqRep?.codigo_fes || null,
            hora_inicio: rep.hora_inicio_cl ? String(rep.hora_inicio_cl).slice(0, 5) : (liqRep?.hora_inicio || ''),
            hora_termino: rep.hora_termino_cl ? String(rep.hora_termino_cl).slice(0, 5) : (liqRep?.hora_termino || ''),
            estado_its: p.estado_its || 'SIN_ITS',
            id_user: rep.id_user_operador ? Number(rep.id_user_operador) : null,
            trabajador: rep.operador_nombre || 'Operador',
            rut: rep.operador_rut || 'S/R',
            rol: 'OPERADOR',
            empresa_emisora: empresaCorto,
            estado_reporte: rep.estado_reporte,
            horas_viatico: horasViaticoNum,
            horas_viatico_str: horasViaticoStr,
            valor_viatico: viaticoOpDia,
            viatico_estimado_clp: viaticoOpDia
          });

          // Hoja Viáticos (SERVICIOS 10-2026.xlsx -> Hoja1)
          hojaViaticos.push({
            chofer: String(rep.operador_nombre || 'OPERADOR').trim().toUpperCase(),
            nombreclie: p.cliente_nombre || '',
            orden: p.codi_proyecto || `OT-${p.id_proyecto}`,
            fecha: rep.fecha_reporte_fmt || '',
            horas_reales: horasRealesStr,
            horas_viatico: horasViaticoStr,
            horas_viatico_num: horasViaticoNum,
            valor_viatico: viaticoOpDia > 0 ? viaticoOpDia : 'N/A',
            rigger: riggerNombreEfectivo,
            empresa_emisora: empresaCorto
          });

          // Hoja Servicios -> Fila 'Hora'
          hojaServicios.push(buildServicioSabanaRow({
            tipoLineaSabana: 'Hora',
            valorLinea: totalServicioMaqDia,
            valorViaticoSabana: viaticoOpDia > 0 ? viaticoOpDia : 'N/A',
            horasLinea: hrsMaqPagar,
            valorHoraLinea: valorHoraServicioDia,
            valorTraslLinea: 0,
            valorHoraOpLinea: valorHoraOpDia,
            valorHoraExtraLinea: valorHoraServicioDia,
            horasExtraLinea: hrsSt
          }));

          // 2ª fila separada: Hora Flete (si hay horas de flete > 0)
          if (hrsFletePagar > 0) {
            detalleJornadasPersonal.push({
              id_reporte: rep.id_reporte_avance,
              tipo_linea: 'HORA_FLETE',
              tipo_linea_label: 'Hora Flete',
              orden: p.codi_proyecto || `OT-${p.id_proyecto}`,
              codi_proyecto: p.codi_proyecto || `OT-${p.id_proyecto}`,
              fecha: rep.fecha_reporte_fmt || '',
              vehiculo: rep.equipo_tipo || 'GRUA',
              patente: rep.equipo_patente || 'S/P',
              equipo_patente: rep.equipo_patente || 'S/P',
              equipo_modelo: rep.equipo_modelo || rep.equipo_nombre,
              valor_hora_operador: valorHoraOpDia,
              cliente_nombre: p.cliente_nombre,
              vendedor_nombre: vendedorNombre,
              report_nro: reportFolio,
              valor_hora_servicio: montoFleteDiaCliente,
              horas: hrsFletePagar,
              horas_maq: 0,
              horas_maq_reales: 0,
              horas_flete: hrsFletePagar,
              horas_dobles: 0,
              horas_normales: hrsFletePagar,
              horas_sobretiempo: 0,
              horas_totales: hrsFletePagar,
              total_servicio: montoFleteDiaCliente,
              total_operador: totalOperadorFleteDia,
              factura_nro: facturaReport,
              report_validado: reportValidadoFlag,
              report_validado_label: reportValidadoLabel,
              its_validado: reportValidadoFlag,
              its_validado_label: reportValidadoLabel,
              validado_fes: reportValidadoFlag,
              codigo_fes: rep.codigo_validacion_fes || liqRep?.codigo_fes || null,
              hora_inicio: rep.hora_inicio_cl ? String(rep.hora_inicio_cl).slice(0, 5) : (liqRep?.hora_inicio || ''),
              hora_termino: rep.hora_termino_cl ? String(rep.hora_termino_cl).slice(0, 5) : (liqRep?.hora_termino || ''),
              estado_its: p.estado_its || 'SIN_ITS',
              id_user: rep.id_user_operador ? Number(rep.id_user_operador) : null,
              trabajador: rep.operador_nombre || 'Operador',
              rut: rep.operador_rut || 'S/R',
              rol: 'OPERADOR',
              empresa_emisora: empresaCorto,
              estado_reporte: rep.estado_reporte,
              viatico_estimado_clp: 0
            });

            hojaServicios.push(buildServicioSabanaRow({
              tipoLineaSabana: 'Flete',
              valorLinea: montoFleteDiaCliente,
              horasLinea: hrsFletePagar,
              valorHoraLinea: montoFleteDiaCliente,
              valorTraslLinea: montoFleteDiaCliente,
              valorHoraOpLinea: valorHoraOpDia,
              valorHoraExtraLinea: 0,
              horasExtraLinea: 0
            }));
          }
        }

        // [REQ-1205] Registrar Rigger si participó en el report O si está asignado en tpry_rel_persona para esta OT
        const listaRiggersAProcesar = [];
        if (rep.id_user_rigger && rep.rigger_nombre) {
          listaRiggersAProcesar.push({
            id_user: rep.id_user_rigger,
            nombre_completo: rep.rigger_nombre,
            rut: rep.rigger_rut || 'S/R',
            email: rep.rigger_email || ''
          });
        } else if (riggersOt.length > 0) {
          for (const rot of riggersOt) {
            listaRiggersAProcesar.push({
              id_user: rot.id_user,
              nombre_completo: rot.nombre_completo,
              rut: rot.rut || 'S/R',
              email: ''
            });
          }
        }

        for (const rigInfo of listaRiggersAProcesar) {
          const rigKey = buildWorkerIdentityKey(rigInfo.id_user, rigInfo.rut, rigInfo.nombre_completo);
          const hrsRiggerDia = liqRep?.horas_totales_rigger !== undefined && liqRep?.horas_totales_rigger !== null
            ? Number(liqRep.horas_totales_rigger)
            : hrsMaqPagar;
          const viaticoRigDia = liqRep?.monto_viatico_rigger !== undefined && liqRep?.monto_viatico_rigger !== null
            ? Math.round(Number(liqRep.monto_viatico_rigger))
            : (hrsRiggerDia >= 8 ? Math.min(18000, 7000 + Math.floor(hrsRiggerDia - 8) * 1000) : 0);

          if (!mapaTrabajadores.has(rigKey)) {
            mapaTrabajadores.set(rigKey, {
              key: rigKey,
              id_user: rigInfo.id_user,
              nombre_completo: rigInfo.nombre_completo,
              rut: rigInfo.rut || 'S/R',
              email: rigInfo.email || '',
              rol: 'RIGGER',
              empresa_holding: empresaCorto,
              ots_set: new Set(),
              fechas_set: new Set(),
              reports_count: 0,
              horas_normales: 0,
              horas_sobretiempo: 0,
              horas_maquina: 0,
              horas_flete: 0,
              horas_totales: 0,
              horas_maq_totales: 0,
              valor_hora_operador_ref: 0,
              total_servicio_clp: 0,
              total_operador_clp: 0,
              monto_maquina_operador_clp: 0,
              monto_flete_operador_clp: 0,
              viaticos_clp: 0,
              reports_validados_count: 0,
              its_validados_count: 0
            });
          }
          const tRig = mapaTrabajadores.get(rigKey);
          tRig.ots_set.add(p.codi_proyecto || `OT-${p.id_proyecto}`);
          if (rep.fecha_reporte_fmt) tRig.fechas_set.add(rep.fecha_reporte_fmt);
          tRig.reports_count += 1;
          tRig.horas_normales = Number((tRig.horas_normales + hrsNorm).toFixed(1));
          tRig.horas_sobretiempo = Number((tRig.horas_sobretiempo + hrsSt).toFixed(1));
          tRig.horas_totales = Number((tRig.horas_totales + hrsRiggerDia).toFixed(1));
          tRig.total_servicio_clp += totalServicioMaqDia;
          tRig.viaticos_clp += viaticoRigDia;
          if (reportValidadoFlag) {
            tRig.reports_validados_count += 1;
            tRig.its_validados_count += 1;
          }

          detalleJornadasPersonal.push({
            id_reporte: rep.id_reporte_avance,
            tipo_linea: 'FIJO_RIGGER',
            tipo_linea_label: 'Fijo / Rigger',
            orden: p.codi_proyecto || `OT-${p.id_proyecto}`,
            codi_proyecto: p.codi_proyecto || `OT-${p.id_proyecto}`,
            fecha: rep.fecha_reporte_fmt || '',
            vehiculo: rep.equipo_tipo || 'GRUA',
            patente: rep.equipo_patente || 'S/P',
            equipo_patente: rep.equipo_patente || 'S/P',
            equipo_modelo: rep.equipo_modelo || rep.equipo_nombre,
            valor_hora_operador: 0,
            cliente_nombre: p.cliente_nombre,
            vendedor_nombre: vendedorNombre,
            report_nro: reportFolio,
            folio_fisico: rep.folio_fisico || null,
            valor_hora_servicio: valorHoraServicioDia,
            horas: hrsRiggerDia,
            horas_maq: 0,
            horas_maq_reales: 0,
            horas_flete: 0,
            horas_normales: hrsNorm,
            horas_sobretiempo: hrsSt,
            horas_totales: hrsRiggerDia,
            horas_viatico: horasViaticoNum,
            horas_viatico_str: horasViaticoStr,
            valor_viatico: viaticoRigDia,
            total_servicio: totalServicioMaqDia,
            total_operador: 0,
            factura_nro: facturaReport,
            report_validado: reportValidadoFlag,
            report_validado_label: reportValidadoLabel,
            its_validado: reportValidadoFlag,
            its_validado_label: reportValidadoLabel,
            validado_fes: reportValidadoFlag,
            codigo_fes: rep.codigo_validacion_fes || liqRep?.codigo_fes || null,
            hora_inicio: rep.hora_inicio_cl ? String(rep.hora_inicio_cl).slice(0, 5) : (liqRep?.hora_inicio || ''),
            hora_termino: rep.hora_termino_cl ? String(rep.hora_termino_cl).slice(0, 5) : (liqRep?.hora_termino || ''),
            estado_its: p.estado_its || 'SIN_ITS',
            id_user: rigInfo.id_user ? Number(rigInfo.id_user) : null,
            trabajador: rigInfo.nombre_completo,
            rut: rigInfo.rut || 'S/R',
            rol: 'RIGGER',
            empresa_emisora: empresaCorto,
            estado_reporte: rep.estado_reporte,
            viatico_estimado_clp: viaticoRigDia
          });

          hojaServicios.push(buildServicioSabanaRow({
            tipoLineaSabana: 'Fijo',
            valorLinea: 0,
            valorViaticoSabana: viaticoRigDia > 0 ? viaticoRigDia : 'N/A',
            horasLinea: hrsRiggerDia,
            valorHoraLinea: 0,
            valorTraslLinea: 0,
            valorHoraOpLinea: 0,
            valorHoraExtraLinea: 0,
            horasExtraLinea: 0
          }));
        }
      }

      // =========================================================================
      // [REQ-1205 / REQ-1273] INCORPORACIÓN DE CHÓFERES, TRAMOS Y TRASLADOS RRHH
      // Pass 1: Todos los viajes/tramos independientes (tequ_log_desplazamiento +
      //         tequ_log_desplazamiento_rrhh) 1..N por día, sin contaminar EDP.
      // Pass 2: Fallback SSOT relacional (tpry_rel_persona / tpry_rel_equipo)
      //         solo para choferes sin viaje en Pass 1 y sin clonar horas_plan.
      // =========================================================================
      const personasPry = personasPorProyecto.get(p.id_proyecto) || [];
      const choferesAsignados = personasPry.filter(per => {
        const r = String(per.rol || per.cargo || '').toUpperCase();
        return r.includes('CHOFER') || r.includes('CONDUCTOR') || r.includes('CAMIONERO');
      });
      const equiposRelPry = equiposRelPorProyecto.get(p.id_proyecto) || [];
      const choferesConViajeEmitido = new Set();

      const emitirFilaJornadaViajeRrhh = ({
        idUser, nombreCompleto, rut, viaje, fechaJornada, hrsFleteChofer,
        patenteChofer, vehiculoChofer, modeloChofer, tarifaHora, viaticoDia,
        validadoRrhh, codigoFesRrhh, esMadrugada, folioFisico, idDocRespaldo, obsRrhh
      }) => {
        const hrsNum = Number(Number(hrsFleteChofer || 0).toFixed(2));
        const tarifaNum = Number(tarifaHora || tarifaHoraChoferBase || 7000);
        const viaticoNum = (viaticoDia !== null && viaticoDia !== undefined) ? Number(viaticoDia) : (hrsNum > 0 ? 15000 : 0);
        const horasRealesChoferStr = formatHhMmSsFromMs(hrsNum * 3600000);
        const chofKey = buildWorkerIdentityKey(idUser, rut, nombreCompleto);
        const esValidado = Boolean(validadoRrhh);
        const reportNroViaje = viaje?.id_log_desplazamiento
          ? (Number(viaje.orden_tramo || 1) > 1 || viaje.id_viaje_padre
              ? `VIA-${viaje.id_viaje_padre || viaje.id_log_desplazamiento}-T${viaje.orden_tramo || 1}`
              : `VIA-${viaje.id_log_desplazamiento}`)
          : (p.codi_proyecto || `OT-${p.id_proyecto}`);
        const tsInicio = viaje?.fecha_salida_efectiva || viaje?.fecha_salida_patio || null;
        const tsTermino = viaje?.fecha_llegada_efectiva || viaje?.fecha_llegada_patio || viaje?.fecha_llegada_faena || null;
        const horaIniStr = tsInicio ? formatHoraCl(tsInicio) : '';
        const horaFinStr = tsTermino ? formatHoraCl(tsTermino) : '';

        if (!mapaTrabajadores.has(chofKey)) {
          mapaTrabajadores.set(chofKey, {
            key: chofKey,
            id_user: idUser,
            nombre_completo: nombreCompleto,
            rut: rut || 'S/R',
            email: '',
            rol: 'CHOFER',
            empresa_holding: empresaCorto,
            ots_set: new Set(),
            fechas_set: new Set(),
            reports_count: 0,
            horas_normales: 0,
            horas_sobretiempo: 0,
            horas_maquina: 0,
            horas_flete: 0,
            horas_totales: 0,
            horas_maq_totales: 0,
            valor_hora_operador_ref: tarifaNum,
            total_servicio_clp: 0,
            total_operador_clp: 0,
            monto_maquina_operador_clp: 0,
            monto_flete_operador_clp: 0,
            viaticos_clp: 0,
            reports_validados_count: 0,
            its_validados_count: 0
          });
        }
        const tChof = mapaTrabajadores.get(chofKey);
        tChof.rol = mergeRolLabel(tChof.rol, 'CHOFER');
        tChof.ots_set.add(p.codi_proyecto || `OT-${p.id_proyecto}`);
        if (fechaJornada) tChof.fechas_set.add(fechaJornada);
        tChof.reports_count += 1;
        tChof.horas_flete = Number((tChof.horas_flete + hrsNum).toFixed(2));
        tChof.horas_totales = Number((tChof.horas_totales + hrsNum).toFixed(2));
        tChof.monto_flete_operador_clp += Math.round(hrsNum * tarifaNum);
        tChof.total_operador_clp += Math.round(hrsNum * tarifaNum);
        tChof.viaticos_clp += viaticoNum;
        if (esValidado) tChof.reports_validados_count += 1;
        if (itsValidadoFlag) tChof.its_validados_count += 1;

        detalleJornadasPersonal.push({
          id_reporte: null,
          id_log_desplazamiento: viaje?.id_log_desplazamiento || null,
          id_proyecto: p.id_proyecto,
          id_equipo: viaje?.id_equipo || null,
          id_user: idUser ? Number(idUser) : null,
          id_user_chofer: idUser || null,
          orden_tramo: Number(viaje?.orden_tramo || 1),
          id_viaje_padre: viaje?.id_viaje_padre || null,
          origen_registro: viaje?.origen_registro || 'SSOT_RELACIONAL',
          tipo_linea: 'HORA_FLETE',
          tipo_linea_label: esMadrugada ? 'Hora Flete / Madrugada' : 'Hora Flete / Traslado',
          orden: p.codi_proyecto || `OT-${p.id_proyecto}`,
          codi_proyecto: p.codi_proyecto || `OT-${p.id_proyecto}`,
          fecha: fechaJornada,
          vehiculo: vehiculoChofer,
          patente: patenteChofer,
          equipo_patente: patenteChofer,
          equipo_modelo: modeloChofer,
          valor_hora_operador: tarifaNum,
          cliente_nombre: p.cliente_nombre,
          vendedor_nombre: vendedorNombre,
          report_nro: reportNroViaje,
          folio_fisico: folioFisico || null,
          id_doc_respaldo: idDocRespaldo || null,
          obs_rrhh: obsRrhh || '',
          valor_hora_servicio: 0,
          horas: hrsNum,
          horas_maq: 0,
          horas_maq_reales: 0,
          horas_flete: hrsNum,
          horas_normales: hrsNum,
          horas_sobretiempo: 0,
          horas_totales: hrsNum,
          horas_viatico: hrsNum,
          horas_viatico_str: horasRealesChoferStr,
          valor_viatico: viaticoNum,
          total_servicio: 0,
          total_operador: Math.round(hrsNum * tarifaNum),
          factura_nro: facturaNumero || '',
          report_validado: esValidado,
          report_validado_label: esValidado ? 'SÍ' : 'NO',
          validado_rrhh: esValidado,
          its_validado: itsValidadoFlag,
          its_validado_label: itsValidadoFlag ? 'SÍ' : 'NO',
          validado_fes: esValidado,
          codigo_fes: codigoFesRrhh || null,
          es_madrugada_nocturno: Boolean(esMadrugada),
          hora_inicio: horaIniStr,
          hora_termino: horaFinStr,
          colacion_minutos: Number(viaje?.colacion_minutos || 0),
          estado_its: p.estado_its || 'SIN_ITS',
          trabajador: nombreCompleto,
          rut: rut || 'S/R',
          rol: 'CHOFER',
          empresa_emisora: empresaCorto,
          estado_reporte: esValidado ? 'VALIDADO_RRHH' : 'PENDIENTE_RRHH',
          viatico_estimado_clp: viaticoNum
        });

        hojaViaticos.push({
          chofer: String(nombreCompleto || '').toUpperCase(),
          nombreclie: p.cliente_nombre || '',
          orden: p.codi_proyecto || `OT-${p.id_proyecto}`,
          fecha: fechaJornada,
          horas_reales: horasRealesChoferStr,
          horas_viatico: horasRealesChoferStr,
          horas_viatico_num: hrsNum,
          valor_viatico: viaticoNum,
          rigger: '',
          empresa_emisora: empresaCorto
        });

        hojaServicios.push({
          fecha: fechaJornada,
          orden: p.codi_proyecto || `OT-${p.id_proyecto}`,
          nombreclie: p.cliente_nombre || '',
          chofer: String(nombreCompleto || '').toUpperCase(),
          horasalida: horaIniStr,
          kmsalida: Number(viaje?.km_inicial || 0),
          horosalida: Number(viaje?.horometro_inicial || 0),
          nivelcsali: viaje?.combustible_salida || '',
          horallegad: viaje?.fecha_llegada_faena ? formatHoraCl(viaje.fecha_llegada_faena) : '',
          kmllegad: Number(viaje?.km_final || viaje?.km_inicial || 0),
          horollegad: Number(viaje?.horometro_final || viaje?.horometro_inicial || 0),
          horatermi: viaje?.fecha_salida_faena ? formatHoraCl(viaje.fecha_salida_faena) : '',
          kmtermi: Number(viaje?.km_final || 0),
          horotermi: Number(viaje?.horometro_final || 0),
          horallegap: horaFinStr,
          kmllegap: Number(viaje?.km_final || 0),
          horollegap: Number(viaje?.horometro_final || 0),
          'Horas reales': horasRealesChoferStr,
          'Horas Viático': horasRealesChoferStr,
          'Valor Viático': viaticoNum,
          Valor: viaticoNum,
          usuario: 'Sistema GSP',
          fechacrea: formatFechaHoraCl(p.fecha_creacion, fechaJornada),
          tipo: esMadrugada ? 'Flete Madrugada' : 'Flete',
          vehiculo: vehiculoChofer,
          patente: patenteChofer,
          valorhorao: tarifaNum,
          accesorio: '',
          daccesorio: '',
          rigger: '',
          reports: reportNroViaje,
          inicial: Number(viaje?.horometro_inicial || 0),
          final: Number(viaje?.horometro_final || 0),
          horas: hrsNum,
          valorhora: 0,
          kminicial: Number(viaje?.km_inicial || 0),
          kmfinal: Number(viaje?.km_final || 0),
          kilometros: Number(viaje?.km_final && viaje?.km_inicial ? (viaje.km_final - viaje.km_inicial) : 0),
          valortrasl: 0,
          totahxv: 0,
          facturado: facturaNumero || 'N',
          vxkm: 0,
          valorhorae: 0,
          horaextras: 0,
          esta: esValidado ? 'V' : 'P'
        });
      };

      // Pass 1: Todos los viajes independientes de tequ_log_desplazamiento (+ _rrhh)
      for (const v of despProyecto) {
        if (usedViajeGpsIds.has(Number(v.id_log_desplazamiento))) continue;
        const hrsViaje = calcularHorasFleteViaje(v);
        const esTramoPmo = v.origen_registro === 'WEB_PMO' || v.origen_registro === 'PWA_V2';
        if (!esTramoPmo && (v.fecha_salida_patio == null || hrsViaje <= 0)) continue;

        const fViaje = v.fecha_viaje_fmt || (v.fecha_registro ? formatFechaHoraCl(v.fecha_registro).slice(0, 10) : '');
        if (fechaDesde && fViaje && fViaje < fechaDesde) continue;
        if (fechaHasta && fViaje && fViaje > fechaHasta) continue;

        const chofMatch = v.id_user_chofer
          ? personasPry.find(per => Number(per.id_user) === Number(v.id_user_chofer))
          : null;
        const eqViajeRel = v.id_equipo
          ? equiposRelPry.find(eq => Number(eq.id_equipo) === Number(v.id_equipo))
          : null;

        const idUserEmit = v.id_user_chofer || chofMatch?.id_user || null;
        const nombreEmit = chofMatch?.nombre_completo || v.chofer_nombre_db || 'SIN CHOFER ASIGNADO';
        const rutEmit = chofMatch?.rut || v.chofer_rut_db || 'S/R';
        const patenteEmit = eqViajeRel?.patente || v.equipo_patente_db || v.patente || '-';
        const vehiculoEmit = eqViajeRel?.tipo_equipo || v.equipo_tipo_db || 'TRACTOCAMION';
        const modeloEmit = eqViajeRel?.modelo || eqViajeRel?.rol_equipo || v.equipo_modelo_db || 'TRACTO / CAMA BAJA';

        usedViajeGpsIds.add(Number(v.id_log_desplazamiento));
        if (idUserEmit) choferesConViajeEmitido.add(Number(idUserEmit));

        emitirFilaJornadaViajeRrhh({
          idUser: idUserEmit,
          nombreCompleto: nombreEmit,
          rut: rutEmit,
          viaje: v,
          fechaJornada: fViaje,
          hrsFleteChofer: hrsViaje,
          patenteChofer: patenteEmit,
          vehiculoChofer: vehiculoEmit,
          modeloChofer: modeloEmit,
          tarifaHora: Number(v.valor_hora_chofer || tarifaHoraChoferBase || 7000),
          viaticoDia: (v.viatico_monto_clp !== null && v.viatico_monto_clp !== undefined) ? Number(v.viatico_monto_clp) : (hrsViaje > 0 ? 15000 : 0),
          validadoRrhh: Boolean(v.validado_rrhh),
          codigoFesRrhh: v.codigo_fes_rrhh || null,
          esMadrugada: Boolean(v.es_madrugada_nocturno),
          folioFisico: v.folio_fisico || null,
          idDocRespaldo: v.id_doc_respaldo || null,
          obsRrhh: v.obs_rrhh || ''
        });
      }

      // Pass 2: Fallback SSOT Relacional para choferes sin viaje registrado en Pass 1
      for (const chof of choferesAsignados) {
        if (choferesConViajeEmitido.has(Number(chof.id_user))) continue;

        const relEqChofer = (chof.json_field?.id_rel_equipo
          ? equiposRelPry.find(eq => Number(eq.id_rel_equipo) === Number(chof.json_field.id_rel_equipo))
          : null)
          || (chof.id_equipo ? equiposRelPry.find(eq => Number(eq.id_equipo) === Number(chof.id_equipo)) : null);

        const fIni = String(chof.fecha_plan_ini || relEqChofer?.fecha_plan_ini || '').slice(0, 10);
        const fFin = String(chof.fecha_plan_fin || relEqChofer?.fecha_plan_fin || fIni).slice(0, 10);
        const patenteRel = relEqChofer?.patente || '-';
        const vehiculoRel = relEqChofer?.tipo_equipo || 'TRACTOCAMION';
        const modeloRel = relEqChofer?.modelo || relEqChofer?.rol_equipo || 'TRACTO / CAMA BAJA';
        const modalidad = chof.json_field?.modalidad_traslado || relEqChofer?.json_field?.modalidad_traslado || 'IDA_VUELTA';

        let fechasTramo = [];
        if (modalidad === 'SOLO_IDA') {
          fechasTramo = [fIni].filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d));
        } else if (modalidad === 'SOLO_RETORNO') {
          const fRet = fFin || fIni;
          fechasTramo = [fRet].filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d));
        } else if (/^\d{4}-\d{2}-\d{2}$/.test(fIni) && /^\d{4}-\d{2}-\d{2}$/.test(fFin) && fFin > fIni) {
          fechasTramo = [fIni, fFin];
        } else if (/^\d{4}-\d{2}-\d{2}$/.test(fIni)) {
          fechasTramo = [fIni];
        }

        const hPlanRaw = (chof.horas_plan !== null && chof.horas_plan !== undefined)
          ? Number(chof.horas_plan)
          : ((relEqChofer?.horas_plan !== null && relEqChofer?.horas_plan !== undefined) ? Number(relEqChofer.horas_plan) : 0);
        const hPlanTotal = Number.isFinite(hPlanRaw) ? hPlanRaw : 0;
        const hPlanPorFecha = fechasTramo.length > 1
          ? Number((hPlanTotal / fechasTramo.length).toFixed(2))
          : hPlanTotal;

        for (const fTramo of fechasTramo) {
          if (fechaDesde && fTramo < fechaDesde) continue;
          if (fechaHasta && fTramo > fechaHasta) continue;
          emitirFilaJornadaViajeRrhh({
            idUser: chof.id_user,
            nombreCompleto: chof.nombre_completo,
            rut: chof.rut || 'S/R',
            viaje: null,
            fechaJornada: fTramo,
            hrsFleteChofer: hPlanPorFecha,
            patenteChofer: patenteRel,
            vehiculoChofer: vehiculoRel,
            modeloChofer: modeloRel,
            tarifaHora: tarifaHoraChoferBase || 7000,
            viaticoDia: hPlanPorFecha > 0 ? 15000 : 0,
            validadoRrhh: false,
            codigoFesRrhh: null,
            esMadrugada: false,
            folioFisico: null,
            idDocRespaldo: null,
            obsRrhh: ''
          });
        }
      }

      // =========================================================================
      // POBLAR SUBMENÚ 4: COMBUSTIBLE Y RENDIMIENTO DE FLOTA (Combustible Enero 2026.xlsx)
      // =========================================================================
      const itemsCombPry = combustiblePorProyecto.get(p.id_proyecto) || [];
      const montoCombPryTotal = itemsCombPry.reduce((acc, c) => acc + Number(c.monto_total || 0), 0);
      const montoCombPorReport = totalReports > 0 ? Math.round(montoCombPryTotal / totalReports) : montoCombPryTotal;
      const metaComb0 = itemsCombPry[0]?.metadatos_json
        ? (typeof itemsCombPry[0].metadatos_json === 'string' ? JSON.parse(itemsCombPry[0].metadatos_json || '{}') : itemsCombPry[0].metadatos_json)
        : {};

      for (const rep of repsProyecto) {
        const hrsIni = Number(rep.horometro_inicio || 0);
        const hrsFin = Number(rep.horometro_termino || 0);
        const totalHrsHoro = hrsFin > hrsIni
          ? Number((hrsFin - hrsIni).toFixed(1))
          : (parseNumStrict(rep.horas_operadas) ?? parseNumStrict(rep.horas_facturables) ?? 0);
        const tieneSuperRep = rep.horometro_superestructura_ini !== null && rep.horometro_superestructura_ini !== undefined &&
                              rep.horometro_superestructura_fin !== null && rep.horometro_superestructura_fin !== undefined;
        const hrsGIni = tieneSuperRep ? Number(rep.horometro_superestructura_ini) : Number(rep.equipo_horo_grua || 0);
        const hrsGFin = tieneSuperRep ? Number(rep.horometro_superestructura_fin) : Number((hrsGIni + totalHrsHoro).toFixed(1));
        const kmIni = Number(rep.equipo_odometro || 0);
        const kmFin = distanciaKm > 0 ? Number((kmIni + distanciaKm).toFixed(1)) : kmIni;
        const totalKm = Number((kmFin - kmIni).toFixed(1));

        const litrosCarga = Number(metaComb0.litros || 0);
        const precioLitro = Number(metaComb0.precio_litro || (litrosCarga > 0 && montoCombPorReport > 0 ? Math.round(montoCombPorReport / litrosCarga) : 0));
        const guiaComb = metaComb0.guia || metaComb0.nro_guia || 'S/G (Sin Captura)';
        const llenadoCon = litrosCarga > 0 ? (metaComb0.llenado_con || 'ESTANQUE / SURTIDOR') : 'SIN REGISTRO EN TERRENO';
        const rendiKm = litrosCarga > 0 && totalKm > 0 ? Number((totalKm / litrosCarga).toFixed(2)) : 0;
        const rendiHrs = litrosCarga > 0 && totalHrsHoro > 0 ? Number((litrosCarga / totalHrsHoro).toFixed(2)) : 0;
        const rendiHrsG = rendiHrs;
        const patComb = rep.equipo_patente || 'S/P';
        const tipoVehComb = rep.equipo_tipo || 'GRUA';
        const combKey = `${tipoVehComb}::${patComb}`;

        if (!mapaCombustibleVehiculos.has(combKey)) {
          mapaCombustibleVehiculos.set(combKey, {
            key: combKey,
            tipo_vehiculo: tipoVehComb,
            patente: patComb,
            modelo: rep.equipo_modelo || rep.equipo_nombre || '',
            marca: rep.equipo_marca || '',
            empresa_holding: empresaCorto,
            cargas_count: 0,
            suma_litros: 0,
            suma_total_clp: 0,
            total_horas: 0,
            total_km: 0
          });
        }
        const mComb = mapaCombustibleVehiculos.get(combKey);
        mComb.cargas_count += 1;
        mComb.suma_litros = Number((mComb.suma_litros + litrosCarga).toFixed(1));
        mComb.suma_total_clp += montoCombPorReport;
        mComb.total_horas = Number((mComb.total_horas + totalHrsHoro).toFixed(1));
        mComb.total_km = Number((mComb.total_km + totalKm).toFixed(1));

        detalleCargasCombustible.push({
          id_reporte: rep.id_reporte_avance,
          codi_proyecto: p.codi_proyecto || `OT-${p.id_proyecto}`,
          fecha: rep.fecha_reporte_fmt || '',
          guia: guiaComb,
          llenado_con: llenadoCon,
          litros: litrosCarga,
          precio: precioLitro,
          hrs_inicial: hrsIni,
          hrs_final: hrsFin,
          total_horas: totalHrsHoro,
          km_inicial: kmIni,
          km_final: kmFin,
          total_km: totalKm,
          hrs_g_inicial: hrsGIni,
          hrs_g_final: hrsGFin,
          total_hrs_g: totalHrsHoro,
          total_clp: montoCombPorReport,
          rendi_km: rendiKm,
          rendi_hrs: rendiHrs,
          rendi_hrs_g: rendiHrsG,
          patente: patComb,
          tipo_vehiculo: tipoVehComb,
          modelo: rep.equipo_modelo || rep.equipo_nombre || '',
          marca: rep.equipo_marca || '',
          anio: '',
          operador: rep.operador_nombre || 'Operador',
          nro_interno: rep.id_equipo ? `EQ-${rep.id_equipo}` : '',
          sucursal: 'CASA MATRIZ',
          // RESOLUCIÓN DE FONDO (REQ-1131 / SPEC-119): Formato horario real en zona horaria America/Santiago sin forzar 18:00
          fecha_ingreso: (() => {
            const tsRaw = rep.fecha_registro || rep.fecha_termino_servicio || rep.fecha_inicio_servicio;
            if (tsRaw) {
              try {
                const d = new Date(tsRaw);
                if (!isNaN(d.getTime())) {
                  const fechaPart = d.toLocaleDateString('en-CA', { timeZone: 'America/Santiago' });
                  const horaPart = d.toLocaleTimeString('es-CL', { timeZone: 'America/Santiago', hour: '2-digit', minute: '2-digit', hour12: false });
                  return `${fechaPart} ${horaPart}`;
                }
              } catch (_) {}
            }
            return rep.fecha_reporte_fmt ? `${rep.fecha_reporte_fmt} ${rep.hora_termino || '08:00'}` : '';
          })(),
          rut_empresa: RUTS_HOLDING[empId] || '76.143.620-1',
          empresa_emisora: empresaCorto,
          estado_captura: litrosCarga > 0
            ? 'CAPTURADO'
            : (montoCombPorReport > 0 ? 'MONTO ITS SIN LITROS/GUÍA' : 'SIN CAPTURA DE COMBUSTIBLE')
        });
      }

      // =========================================================================
      // POBLAR SUBMENÚ 3: VENTAS Y RENDIMIENTO POR GRÚA / EQUIPO
      // =========================================================================
      // Identificar equipos del proyecto (desde reports o desde asignación OT)
      const equiposParticipantes = new Map();
      for (const rep of repsProyecto) {
        const eqKey = rep.id_equipo ? `EQ-${rep.id_equipo}` : `PAT-${rep.equipo_patente}`;
        if (!equiposParticipantes.has(eqKey)) {
          equiposParticipantes.set(eqKey, {
            id_equipo: rep.id_equipo,
            patente: rep.equipo_patente || 'S/P',
            nombre_equipo: rep.equipo_nombre || 'Grúa',
            modelo: rep.equipo_modelo || '',
            tipo_equipo: rep.equipo_tipo || 'GRUA',
            capacidad_ton: rep.equipo_capacidad_ton || 0,
            dias_reports: 0,
            horas_operadas: 0,
            horas_facturables: 0
          });
        }
        const ep = equiposParticipantes.get(eqKey);
        const codRepEqBi = normalizarUnidadCanon(rep.unidad_cobro || '');
        const esRepEqNoHorBi = UNIDADES_NO_HORARIAS_CANON.includes(codRepEqBi);
        const hfEqBi = parseNumStrict(rep.horas_facturables);
        const hoEqBi = Math.max(0, parseNumStrict(rep.horas_operadas) ?? 0);
        ep.dias_reports += 1;
        ep.horas_operadas += hoEqBi;
        ep.horas_facturables += esRepEqNoHorBi ? 0 : (hfEqBi !== null ? Math.max(0, hfEqBi) : hoEqBi);
      }

      // [REQ-1205] Incorporar todos los equipos asignados en tpry_rel_equipo aunque ya existan equipos con reports
      const relEqs = (equiposRelPorProyecto.get(p.id_proyecto) || []).concat(equiposPorProyecto.get(p.id_proyecto) || []);
      for (const re of relEqs) {
        if (!re || !re.id_equipo) continue;
        const eqKey = `EQ-${re.id_equipo}`;
        if (!equiposParticipantes.has(eqKey)) {
          equiposParticipantes.set(eqKey, {
            id_equipo: re.id_equipo,
            patente: re.patente || 'S/P',
            nombre_equipo: re.nombre_equipo || re.modelo || re.tipo_equipo || 'Equipo',
            modelo: re.modelo || '',
            tipo_equipo: re.tipo_equipo || 'TRANSPORTE',
            capacidad_ton: re.capacidad_ton || 0,
            dias_reports: 0,
            horas_operadas: 0,
            horas_facturables: 0
          });
        }
      }

      const numEquiposPry = Math.max(1, equiposParticipantes.size);
      for (const [eqKey, eqData] of equiposParticipantes.entries()) {
        // Prorrateo proporcional por horas o por cantidad de equipos en la OT
        const factorPeso = horasFacturablesPry > 0 && eqData.horas_facturables > 0
          ? (eqData.horas_facturables / horasFacturablesPry)
          : (1 / numEquiposPry);

        const ventaCompEq = Math.round((esDelPeriodoComercial ? montoComprometido : 0) * factorPeso);
        const ventaDevEq = Math.round(montoDevengadoReports * factorPeso);
        const ventaEdpEq = Math.round(montoEdpEmitido * factorPeso);
        const ventaFactEq = Math.round(montoFacturadoNeto * factorPeso);
        const costoItsEq = Math.round(montoItsCostos * factorPeso);

        if (!mapaEquipos.has(eqKey)) {
          mapaEquipos.set(eqKey, {
            key: eqKey,
            id_equipo: eqData.id_equipo,
            patente: eqData.patente,
            nombre_equipo: eqData.nombre_equipo,
            modelo: eqData.modelo,
            tipo_equipo: eqData.tipo_equipo,
            capacidad_ton: eqData.capacidad_ton,
            empresa_holding: empresaCorto,
            ots_set: new Set(),
            dias_operados: 0,
            horas_operadas: 0,
            horas_facturables: 0,
            venta_comprometida_neto: 0,
            venta_devengada_neto: 0,
            venta_edp_neto: 0,
            venta_facturada_neto: 0,
            costos_directos_its: 0
          });
        }

        const mEq = mapaEquipos.get(eqKey);
        mEq.ots_set.add(p.codi_proyecto || `OT-${p.id_proyecto}`);
        mEq.dias_operados += eqData.dias_reports;
        mEq.horas_operadas = Number((mEq.horas_operadas + eqData.horas_operadas).toFixed(1));
        mEq.horas_facturables = Number((mEq.horas_facturables + eqData.horas_facturables).toFixed(1));
        mEq.venta_comprometida_neto += ventaCompEq;
        mEq.venta_devengada_neto += ventaDevEq;
        mEq.venta_edp_neto += ventaEdpEq;
        mEq.venta_facturada_neto += ventaFactEq;
        mEq.costos_directos_its += costoItsEq;

        detalleAsignacionesEquipo.push({
          patente: eqData.patente,
          nombre_equipo: eqData.nombre_equipo,
          modelo: eqData.modelo,
          tipo_equipo: eqData.tipo_equipo,
          codi_proyecto: p.codi_proyecto || `OT-${p.id_proyecto}`,
          cliente_nombre: p.cliente_nombre,
          empresa_emisora: empresaCorto,
          dias_reports: eqData.dias_reports,
          horas_facturables: Number(eqData.horas_facturables.toFixed(1)),
          venta_comprometida_neto: ventaCompEq,
          venta_devengada_neto: ventaDevEq,
          venta_edp_neto: ventaEdpEq,
          venta_facturada_neto: ventaFactEq,
          costos_directos_its: costoItsEq,
          estado_contable: semaforoLabel
        });
      }
    }

    const resumenTrabajadores = Array.from(mapaTrabajadores.values()).map(t => ({
      key: t.key,
      id_user: t.id_user,
      nombre_completo: t.nombre_completo,
      rut: t.rut,
      email: t.email,
      rol: t.rol,
      empresa_holding: t.empresa_holding,
      ots_count: t.ots_set.size,
      ots_lista: Array.from(t.ots_set).join(', '),
      dias_trabajados: t.fechas_set.size,
      reports_count: t.reports_count,
      horas_normales: t.horas_normales,
      horas_sobretiempo: t.horas_sobretiempo,
      horas_maquina: t.horas_maquina,
      horas_flete: t.horas_flete,
      horas_totales: t.horas_totales,
      horas_maq_totales: t.horas_maq_totales,
      valor_hora_operador_ref: t.valor_hora_operador_ref,
      total_servicio_clp: t.total_servicio_clp,
      total_operador_clp: t.total_operador_clp,
      monto_maquina_operador_clp: t.monto_maquina_operador_clp,
      monto_flete_operador_clp: t.monto_flete_operador_clp,
      viaticos_clp: t.viaticos_clp,
      reports_validados_count: t.reports_validados_count,
      report_validado_label: t.reports_validados_count === t.reports_count && t.reports_count > 0 ? 'SÍ' : (t.reports_validados_count > 0 ? 'PARCIAL' : 'NO'),
      its_validados_count: t.reports_validados_count,
      its_validado_label: t.reports_validados_count === t.reports_count && t.reports_count > 0 ? 'SÍ' : (t.reports_validados_count > 0 ? 'PARCIAL' : 'NO')
    })).sort((a, b) => b.horas_totales - a.horas_totales);

    hojaViaticos.sort((a, b) =>
      String(a.chofer || '').localeCompare(String(b.chofer || '')) ||
      String(a.nombreclie || '').localeCompare(String(b.nombreclie || '')) ||
      String(a.orden || '').localeCompare(String(b.orden || '')) ||
      String(a.fecha || '').localeCompare(String(b.fecha || ''))
    );

    const resumenEquipos = Array.from(mapaEquipos.values()).map(eq => {
      const ingresoRef = eq.venta_edp_neto > 0
        ? eq.venta_edp_neto
        : (eq.venta_devengada_neto > 0 ? eq.venta_devengada_neto : eq.venta_comprometida_neto);
      const margenClp = ingresoRef - eq.costos_directos_its;
      const margenPct = ingresoRef > 0 ? Number(((margenClp / ingresoRef) * 100).toFixed(1)) : 0;
      return {
        key: eq.key,
        id_equipo: eq.id_equipo,
        patente: eq.patente,
        nombre_equipo: eq.nombre_equipo,
        modelo: eq.modelo,
        tipo_equipo: eq.tipo_equipo,
        capacidad_ton: eq.capacidad_ton,
        empresa_holding: eq.empresa_holding,
        ots_atendidas: eq.ots_set.size,
        ots_lista: Array.from(eq.ots_set).join(', '),
        dias_operados: eq.dias_operados,
        horas_operadas: eq.horas_operadas,
        horas_facturables: eq.horas_facturables,
        venta_comprometida_neto: eq.venta_comprometida_neto,
        venta_devengada_neto: eq.venta_devengada_neto,
        venta_edp_neto: eq.venta_edp_neto,
        venta_facturada_neto: eq.venta_facturada_neto,
        costos_directos_its: eq.costos_directos_its,
        margen_contribucion_clp: margenClp,
        margen_contribucion_pct: margenPct
      };
    }).sort((a, b) => b.venta_comprometida_neto - a.venta_comprometida_neto);

    // =========================================================================
    // CONSOLIDAR SUBMENÚ 4: COMBUSTIBLE Y RENDIMIENTO (Hoja2 + sistema)
    // =========================================================================
    const resumenCombustibleVehiculos = Array.from(mapaCombustibleVehiculos.values())
      .sort((a, b) => a.tipo_vehiculo.localeCompare(b.tipo_vehiculo) || a.patente.localeCompare(b.patente));

    // =========================================================================
    // CONSOLIDAR SUBMENÚ 5: SALIDAS DE BODEGA Y CENTROS DE COSTOS (Hoja2 + Sistema)
    // =========================================================================
    const MESES_ES = {
      '01': 'ENERO', '02': 'FEBRERO', '03': 'MARZO', '04': 'ABRIL',
      '05': 'MAYO', '06': 'JUNIO', '07': 'JULIO', '08': 'AGOSTO',
      '09': 'SEPTIEMBRE', '10': 'OCTUBRE', '11': 'NOVIEMBRE', '12': 'DICIEMBRE'
    };

    const CUENTAS_CONTABLES_CANONICAS = [
      'Activo',
      'Galpon Puerto Montt',
      'Gastos de Oficina',
      'Implementos Seguridad',
      'Mant. Maquinarias',
      'Mant. Vehiculos',
      'Mantencion Edificio',
      'Obra en Construccion',
      'Sin Parametrizar (Pendiente Plan de Cuentas)'
    ];

    const mapaCuentasBodega = new Map();
    for (const cta of CUENTAS_CONTABLES_CANONICAS) {
      mapaCuentasBodega.set(cta, {
        cuenta_contable: cta,
        enero: 0,
        febrero: 0,
        marzo: 0,
        otros_meses: 0,
        total_general: 0,
        movimientos_count: 0
      });
    }

    const detalleSalidasBodega = [];
    const filasRawBodega = [
      ...(salidasKardexRes.rows || []).map(r => ({ ...r, origen: 'KARDEX_BODEGA' })),
      ...(salidasOtRepRes.rows || []).map(r => ({ ...r, origen: 'OT_MANTENCION' }))
    ];

    for (const r of filasRawBodega) {
      const fechaStr = r.fecha_fmt || '';
      const mesNum = fechaStr.slice(5, 7);
      const mesNombre = MESES_ES[mesNum] || 'OTRO';
      const cant = Number(r.cantidad || 0);
      const precioUnit = Math.round(Number(r.precio_unitario || 0));
      const totalFila = Math.round(Number(r.total || (cant * precioUnit) || 0));

      // Inferencia inicial o marcación explícita de falta de parametrización de Centro de Costos / Cuenta Contable
      const catUpper = String(r.categoria || '').toUpperCase();
      let cuentaSugerida = 'Sin Parametrizar (Pendiente Plan de Cuentas)';
      if (catUpper.includes('EPP') || catUpper.includes('SEGURIDAD')) {
        cuentaSugerida = 'Implementos Seguridad';
      } else if (r.origen === 'OT_MANTENCION' || catUpper.includes('REPUESTO') || catUpper.includes('FILTRO') || catUpper.includes('LUBRICANTE') || catUpper.includes('HIDRAULIC')) {
        cuentaSugerida = 'Mant. Maquinarias';
      } else if (catUpper.includes('OFICINA') || catUpper.includes('ASEO')) {
        cuentaSugerida = 'Gastos de Oficina';
      }

      const centroCostoStr = r.equipo_patente && r.equipo_patente !== 'SIN ASIGNAR'
        ? `${r.equipo_patente} (Pendiente C. Costo Contable)`
        : 'SIN CENTRO DE COSTO (Pendiente Parametrizar)';

      if (!mapaCuentasBodega.has(cuentaSugerida)) {
        mapaCuentasBodega.set(cuentaSugerida, {
          cuenta_contable: cuentaSugerida,
          enero: 0,
          febrero: 0,
          marzo: 0,
          otros_meses: 0,
          total_general: 0,
          movimientos_count: 0
        });
      }
      const mCta = mapaCuentasBodega.get(cuentaSugerida);
      if (mesNum === '01') mCta.enero += totalFila;
      else if (mesNum === '02') mCta.febrero += totalFila;
      else if (mesNum === '03') mCta.marzo += totalFila;
      else mCta.otros_meses += totalFila;
      mCta.total_general += totalFila;
      mCta.movimientos_count += 1;

      detalleSalidasBodega.push({
        id_movimiento: r.id_movimiento,
        codigo: r.codigo || 'S/C',
        producto: r.producto || 'Ítem de Bodega',
        fecha: fechaStr,
        mes: mesNombre,
        detalle: r.detalle || 'SALIDA POR CONSUMO',
        nro_dcto: String(r.nro_dcto || r.id_movimiento),
        cantidad: cant,
        precio_unitario: precioUnit,
        total: totalFila,
        centro_costo: centroCostoStr,
        empresa: 'Grúas San Pablo',
        cuenta_contable: cuentaSugerida,
        retira: r.retira || 'SIN REGISTRO RETIRA',
        origen_registro: r.origen,
        estado_parametrizacion: 'PENDIENTE_CATALOGO_CC_Y_CUENTAS'
      });
    }

    const resumenCuentasBodega = Array.from(mapaCuentasBodega.values());

    // =========================================================================
    // CONSOLIDAR SUBMENÚ 6: RH — ANEXOS DE CONTRATO POR CAMBIO DE OBRA (REQ-1094)
    // =========================================================================
    let anexosRhList = [];
    let padronTrabajadoresRh = [];
    try {
      const [anexosData, padronData] = await Promise.all([
        obtenerAnexosContratoRH(db),
        obtenerPadronTrabajadoresRH(db)
      ]);
      anexosRhList = anexosData;
      padronTrabajadoresRh = padronData;
    } catch (errRh) {
      console.warn('[PERSPECTIVA_CONTABILIDAD] Aviso cargando datos RH:', errRh.message);
    }

    const baseExigibleFacturar = Math.max(kpiDevengadoNeto, kpiEmitidoEdpNeto);
    const brechaPorFacturarNeto = Math.max(0, baseExigibleFacturar - kpiFacturadoNeto);

    // 7. Requerimientos en Etapa de Cotización / Preventa (id_proyecto_estado IN (1, 2)) separados del flujo EDP (REQ-1234)
    const cotRes = await db.query(`
      SELECT
        p.id_proyecto,
        p.codi_proyecto,
        p.nombre_proyecto,
        p.id_proyecto_estado,
        p.id_empresa,
        p.id_usuario_creacion,
        p.fecha_creacion,
        p.fecha_plan_ini,
        p.fecha_plan_fin,
        p.json_field,
        COALESCE(clt.razon_social, clt.name_empresa, p.json_field->'crm_v1'->>'cliente_nombre', p.json_field->>'cliente_nombre', 'Cliente Comercial') AS cliente_nombre,
        COALESCE(clt.rut_empresa, p.json_field->'crm_v1'->>'cliente_rut', '') AS cliente_rut,
        COALESCE(u_crea.email, '') AS creador_email,
        COALESCE(NULLIF(TRIM(COALESCE(u_crea.name_frst, '') || ' ' || COALESCE(u_crea.apellido_pat, '')), ''), u_crea.email, 'Comercial GSP') AS creador_nombre
      FROM tpry_proyecto p
      LEFT JOIN tpar_empresas clt ON p.id_empresa_cliente = clt.id_empresa
      LEFT JOIN tsec_users u_crea ON p.id_usuario_creacion = u_crea.id_user
      WHERE p.id_proyecto_estado IN (1, 2)
        AND COALESCE(p.archivado_biblioteca, false) = false
        AND COALESCE(NULLIF(TRIM(p.json_field->>'motivo_desestimacion'), ''), '') = ''
        AND COALESCE(NULLIF(TRIM(p.json_field->'crm_v1'->>'motivo_desestimacion'), ''), '') = ''
        AND COALESCE(NULLIF(TRIM(p.json_field->'crm_v1'->>'razon_no_asignada'), ''), '') = ''
      ORDER BY p.id_proyecto DESC;
    `).catch(() => ({ rows: [] }));

    const cotizaciones = [];
    let cotRegistradasCount = 0;
    let cotCotizandoCount = 0;
    let cotEnviadasCount = 0;
    let cotPendientesEnvioCount = 0;
    let cotMontoNetoTotal = 0;

    for (const c of (cotRes.rows || [])) {
      const jfC = typeof c.json_field === 'string' ? (() => { try { return JSON.parse(c.json_field || '{}'); } catch (_) { return {}; } })() : (c.json_field || {});
      const crmC = jfC.crm_v1 || {};
      const codC = String(c.codi_proyecto || '');
      const esInternoC = Boolean(crmC.es_requerimiento_interno || jfC.es_interno || codC.startsWith('INT-'));
      if (esInternoC) continue;

      const empIdC = Number(c.id_empresa || crmC.id_empresa_emisora || 9);
      if (empFilter && empFilter !== empIdC) continue;

      const idVendedorC = Number(crmC.id_vendedor || c.id_usuario_creacion || 0) || null;
      const vendedorEmailC = String(crmC.vendedor_email || c.creador_email || '').trim().toLowerCase();
      if (esComercialRestringido) {
        const esMiCarteraC =
          Number(c.id_usuario_creacion) === uidSolicitante ||
          (idVendedorC && idVendedorC === uidSolicitante) ||
          (emailSolicitante && vendedorEmailC && vendedorEmailC === emailSolicitante);
        if (!esMiCarteraC) continue;
      }

      const fechaRefCIso = toIsoChile(c.fecha_plan_ini) || toIsoChile(c.fecha_creacion);
      if (fechaDesde && (!fechaRefCIso || fechaRefCIso < fechaDesde)) continue;
      if (fechaHasta && (!fechaRefCIso || fechaRefCIso > fechaHasta)) continue;

      const lineasC = Array.isArray(crmC.lineas_servicio) ? crmC.lineas_servicio : (Array.isArray(jfC.lines) ? jfC.lines : []);
      let montoCotNeto = 0;
      for (const l of lineasC) {
        if (l && l.is_linea_base !== false) {
          montoCotNeto += calcularSubtotalNodo(l);
        }
      }
      montoCotNeto = montoCotNeto > 0 ? Math.round(montoCotNeto) : Math.round(Number(crmC.totales?.neto || crmC.total_neto || jfC.totales?.neto || 0));

      const histC = Array.isArray(crmC.cotizaciones_historicas) ? crmC.cotizaciones_historicas : [];
      const enviadaC = histC.some(h => (Array.isArray(h?.eventos_envio) && h.eventos_envio.length > 0) || Boolean(h?.evento_envio));
      const ultimoEnvioObj = histC
        .flatMap(h => Array.isArray(h?.eventos_envio) ? h.eventos_envio : (h?.evento_envio ? [h.evento_envio] : []))
        .filter(Boolean)
        .sort((a, b) => String(b.fecha_envio || '').localeCompare(String(a.fecha_envio || '')))[0] || null;

      if (Number(c.id_proyecto_estado) === 1) cotRegistradasCount += 1;
      else cotCotizandoCount += 1;
      if (enviadaC) cotEnviadasCount += 1;
      else cotPendientesEnvioCount += 1;
      cotMontoNetoTotal += montoCotNeto;

      cotizaciones.push({
        id_proyecto: c.id_proyecto,
        codi_proyecto: codC || `COT-${c.id_proyecto}`,
        nombre_proyecto: c.nombre_proyecto || crmC.obra_nombre || 'Oportunidad Comercial',
        obra_nombre: crmC.obra_nombre || jfC.obra_nombre || c.nombre_proyecto || 'Por definir',
        id_proyecto_estado: Number(c.id_proyecto_estado),
        estado_label: Number(c.id_proyecto_estado) === 1 ? 'Oportunidad Registrada' : 'En Cotización',
        id_empresa: empIdC,
        empresa_emisora: EMPRESAS_HOLDING[empIdC] || 'Grúas San Pablo',
        cliente_nombre: c.cliente_nombre,
        cliente_rut: c.cliente_rut,
        id_vendedor: idVendedorC,
        vendedor_nombre: crmC.vendedor_nombre || jfC.vendedor_nombre || c.creador_nombre || 'Comercial GSP',
        vendedor_email: vendedorEmailC,
        familia_servicio: crmC.familia_servicio || lineasC[0]?.subcategoria || lineasC[0]?.tipo || 'Por definir',
        fecha_creacion: toIsoChile(c.fecha_creacion),
        fecha_inicio: toIsoChile(c.fecha_plan_ini),
        fecha_termino: toIsoChile(c.fecha_plan_fin),
        monto_cotizado_neto: montoCotNeto,
        versiones_count: histC.length,
        cotizacion_enviada: enviadaC,
        ultima_fecha_envio: ultimoEnvioObj?.fecha_envio ? String(ultimoEnvioObj.fecha_envio).slice(0, 10) : null
      });
    }

    return res.status(200).json({
      success: true,
      data: {
        kpis: {
          comprometido_neto: kpiComprometidoNeto,
          comprometido_ots: kpiComprometidoOts,
          devengado_neto: kpiDevengadoNeto,
          devengado_reports: kpiDevengadoReports,
          devengado_horas: Number(kpiDevengadoHoras.toFixed(1)),
          cerrado_its_neto: kpiCerradoItsNeto,
          cerrado_its_costos: esSoloComercialOAdmCom ? null : kpiCerradoItsCostos,
          cerrado_its_count: kpiCerradoItsCount,
          emitido_edp_neto: kpiEmitidoEdpNeto,
          emitido_edp_count: kpiEmitidoEdpCount,
          listos_facturar_neto: kpiListosFacturarNeto,
          listos_facturar_count: kpiListosFacturarCount,
          facturado_neto: kpiFacturadoNeto,
          facturado_bruto: kpiFacturadoBruto,
          facturado_count: kpiFacturadoCount,
          brecha_por_facturar_neto: brechaPorFacturarNeto
        },
        procesos,
        cotizaciones,
        kpis_cotizaciones: {
          total_count: cotizaciones.length,
          registradas_count: cotRegistradasCount,
          cotizando_count: cotCotizandoCount,
          enviadas_count: cotEnviadasCount,
          pendientes_envio_count: cotPendientesEnvioCount,
          monto_cotizado_neto: cotMontoNetoTotal
        },
        horas_personal: esSoloComercialOAdmCom
          ? { resumen_trabajadores: [], detalle_jornadas: [] }
          : { resumen_trabajadores: resumenTrabajadores, detalle_jornadas: detalleJornadasPersonal },
        ventas_equipos: esSoloComercialOAdmCom
          ? { resumen_equipos: [], detalle_asignaciones: [] }
          : { resumen_equipos: resumenEquipos, detalle_asignaciones: detalleAsignacionesEquipo },
        combustible_flota: esSoloComercialOAdmCom
          ? { aviso_estructura: '', resumen_vehiculos: [], detalle_cargas: [] }
          : {
              aviso_estructura: 'Estructura homologada con Combustible Enero 2026.xlsx (Hoja2 y sistema). La captura de Guía, Surtidor y Litros en terreno aún no se encuentra activa en la PWA/Web, por lo que se exponen los horómetros/odómetros de reports y los montos de combustible registrados en ITS.',
              resumen_vehiculos: resumenCombustibleVehiculos,
              detalle_cargas: detalleCargasCombustible
            },
        salidas_bodega: esSoloComercialOAdmCom
          ? { aviso_estructura: '', resumen_cuentas: [], detalle_salidas: [] }
          : {
              aviso_estructura: 'Estructura homologada con Salidas bodega enero - marzo 2026.xlsx (Hoja2 y Sistema). Actualmente la base de datos no dispone del maestro de Centros de Costos ni del clasificador de Cuentas Contables en el Kardex de Bodega (tinv_movimiento), ni existen consumos registrados en el período.',
              resumen_cuentas: resumenCuentasBodega,
              detalle_salidas: detalleSalidasBodega
            },
        rh_anexos: esSoloComercialOAdmCom
          ? { anexos: [], padron_trabajadores: [] }
          : { anexos: anexosRhList, padron_trabajadores: padronTrabajadoresRh },
        servicios_sabana: esSoloComercialOAdmCom
          ? { hoja_viaticos: [], hoja_servicios: [] }
          : { hoja_viaticos: hojaViaticos, hoja_servicios: hojaServicios }
      }
    });
  } catch (error) {
    console.error('[PERSPECTIVA_CONTABILIDAD] Error:', error);
    res.status(500).json({
      success: false,
      message: 'Error al consolidar Perspectiva Contabilidad',
      error: error.message
    });
  }
};

// 13. Descargar PDF Oficial de la Cotización Comercial para Perspectiva Contabilidad
exports.descargarPdfCotizacionProyecto = async (req, res) => {
  try {
    const { id_proyecto } = req.params;
    if (!id_proyecto) return res.status(400).send('id_proyecto es requerido');

    const pRes = await db.query('SELECT id_proyecto, codi_proyecto, json_field FROM tpry_proyecto WHERE id_proyecto = $1', [id_proyecto]);
    if (pRes.rows.length === 0) return res.status(404).send('Proyecto no encontrado');

    const proyecto = pRes.rows[0];
    const jf = typeof proyecto.json_field === 'string' ? JSON.parse(proyecto.json_field || '{}') : (proyecto.json_field || {});
    const crm = jf.crm_v1 || {};
    const hist = Array.isArray(crm.cotizaciones_historicas) ? crm.cotizaciones_historicas : [];
    const vigentes = hist
      .filter(c => c && (c.estado_vigencia === 'ENVIADA_VIGENTE' || c.estado === 'ENVIADA_VIGENTE'))
      .sort((a, b) => Number(b.version || 0) - Number(a.version || 0));
    let cotizVig = null;
    if (vigentes.length > 0) {
      cotizVig = vigentes[0];
    } else if (hist.length > 0) {
      const enviadas = hist
        .filter(c => c && (c.estado_vigencia || c.estado || '') !== 'BORRADOR_NO_ENVIADO')
        .sort((a, b) => Number(b?.version || 0) - Number(a?.version || 0));
      const ordenadas = [...hist].sort((a, b) => Number(b?.version || 0) - Number(a?.version || 0));
      cotizVig = enviadas.length > 0 ? enviadas[0] : ordenadas[0];
    } else {
      cotizVig = crm.cotizacion || crm.cotizacion_v1 || null;
    }

    let idDoc = cotizVig?.id_doc || cotizVig?.id_doc_pdf;
    if (!idDoc && cotizVig?.url && cotizVig.url.includes('/api/archivo/ver/')) {
      idDoc = cotizVig.url.split('/api/archivo/ver/').pop();
    }

    const archivoController = require('./archivoController');

    if (idDoc) {
      if (cotizVig?.nombre_archivo) {
        const safeCotName = String(cotizVig.nombre_archivo).replace(/[^a-zA-Z0-9._-]/g, '_');
        res.setHeader('Content-Disposition', `inline; filename="${safeCotName}"`);
      }
      req.params.id = String(idDoc);
      return await archivoController.verArchivoById(req, res);
    }

    const proyectoModel = require('../models/proyectoModel');
    const pModel = new proyectoModel();
    const result = await pModel.generarCotizacionVersion(id_proyecto, crm.total_neto || 0);
    const nuevoIdDoc = result?.cotizacion?.id_doc;
    if (nuevoIdDoc) {
      req.params.id = String(nuevoIdDoc);
      return await archivoController.verArchivoById(req, res);
    }

    return res.status(404).send('No se encontró archivo de cotización para este proyecto.');
  } catch (err) {
    console.error('[descargarPdfCotizacionProyecto] Error:', err);
    return res.status(500).send('Error interno al obtener PDF de cotización: ' + err.message);
  }
};

// ============================================================================
// 14. SUBMENÚ 6. RH — GENERADOR DE ANEXOS DE CONTRATO DE TRABAJO (CAMBIO DE OBRA)
//     MULTI-EMPRESA Y PERSISTENCIA DUAL (SEGMENTO RH + BIBLIOTECA DE PERSONAS)
//     Especificación: .agents/specs/105_reportes_contabilidad_horas_combustible_y_bodega_spec.md (§3, REQ-1094)
// ============================================================================
const os = require('os');
const { exec } = require('child_process');

const EMPRESAS_HERMANAS_ANEXO = {
  9: {
    id_empresa: 9,
    nombre_corto: 'Grúas San Pablo',
    razon_social: 'LUIS OMAR GHISELLINI JARA EIRL',
    rut: '52.004.162-1',
    domicilio: 'Lugar Botrolhue KM. 9,5 camino Labranza, ciudad de Temuco',
    logo_file: 'logo-sanpablo.png',
    color_acento: '#D97706'
  },
  7: {
    id_empresa: 7,
    nombre_corto: 'Bestmaq',
    razon_social: 'SOCIEDAD COMERCIALIZADORA BESTMAQ LIMITADA',
    rut: '76.209.534-3',
    domicilio: 'Lugar Botrolhue KM. 9,5 camino Labranza, ciudad de Temuco',
    logo_file: 'logo-bestmaq.png',
    color_acento: '#EA580C'
  },
  8: {
    id_empresa: 8,
    nombre_corto: 'Logística del Sur',
    razon_social: 'SOCIEDAD DE TRANSPORTES LOGISTICA DEL SUR LIMITADA',
    rut: '76.218.576-8',
    domicilio: 'Lugar Botrolhue KM. 9,5 camino Labranza, ciudad de Temuco',
    logo_file: 'logo-logistica.png',
    color_acento: '#0284C7'
  },
  11: {
    id_empresa: 11,
    nombre_corto: 'Royal Rental',
    razon_social: 'ARRIENDO ROYAL RENTAL LIMITADA',
    rut: '78.254.535-3',
    domicilio: 'Lugar Botrolhue KM. 9,5 camino Labranza, ciudad de Temuco',
    logo_file: 'logo-royal.png',
    color_acento: '#7C3AED'
  }
};

function resolveLogoBase64Anexo(logoName = 'logo-sanpablo.png') {
  try {
    const candidates = [
      path.join(process.cwd(), 'public', logoName),
      path.join('/home/nodeadmin/proyectos/lean-services-gsp-prod/public', logoName),
      path.join('/home/nodeadmin/proyectos/lean-services-gsp/public', logoName),
      path.join(__dirname, '../../../frontend/public', logoName),
      path.join(__dirname, '../../../frontend/public/logo-sanpablo.png')
    ];
    for (const p of candidates) {
      if (fs.existsSync(p)) {
        const ext = path.extname(p).replace('.', '').toLowerCase();
        const mime = ext === 'svg' ? 'image/svg+xml' : `image/${ext || 'png'}`;
        const buf = fs.readFileSync(p);
        return `data:${mime};base64,${buf.toString('base64')}`;
      }
    }
  } catch (err) {
    console.warn('[ANEXO-RH] Error cargando logo Base64:', err.message);
  }
  return '';
}

function formatDateGuionCL(dateStr) {
  if (!dateStr) return '—';
  const s = String(dateStr).trim();
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  return s;
}

function escapeHtmlAnexo(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function asegurarTipoCertificadoAnexoObra(dbConn) {
  const nombreCanonic = 'Anexo de Contrato de Trabajo (Cambio de Obra)';
  const resExist = await dbConn.query(
    `SELECT id_tipo_certificado_persona 
     FROM tsec_tipos_certificado_persona 
     WHERE UPPER(nombre_tipo) LIKE '%ANEXO%CAMBIO DE OBRA%' 
     ORDER BY id_tipo_certificado_persona ASC LIMIT 1`
  );
  if (resExist.rows.length > 0) {
    return resExist.rows[0].id_tipo_certificado_persona;
  }
  try {
    const insRes = await dbConn.query(
      `INSERT INTO tsec_tipos_certificado_persona (nombre_tipo, obligatorio, es_empresa_dependiente)
       VALUES ($1, false, true)
       RETURNING id_tipo_certificado_persona`,
      [nombreCanonic]
    );
    return insRes.rows[0].id_tipo_certificado_persona;
  } catch (err) {
    if (err.code === '23505') {
      console.warn('[ANEXO-RH] Secuencia tsec_tipos_certificado_persona desfasada (23505). Resincronizando...');
      await dbConn.query("SELECT setval(pg_get_serial_sequence('tsec_tipos_certificado_persona', 'id_tipo_certificado_persona'), COALESCE((SELECT MAX(id_tipo_certificado_persona) FROM tsec_tipos_certificado_persona), 0) + 1, false)");
      const insRetry = await dbConn.query(
        `INSERT INTO tsec_tipos_certificado_persona (nombre_tipo, obligatorio, es_empresa_dependiente)
         VALUES ($1, false, true)
         RETURNING id_tipo_certificado_persona`,
        [nombreCanonic]
      );
      return insRetry.rows[0].id_tipo_certificado_persona;
    }
    throw err;
  }
}

async function obtenerPadronTrabajadoresRH(dbConn) {
  const sql = `
    SELECT 
      u.id_user,
      TRIM(COALESCE(u.name_frst, '') || ' ' || COALESCE(u.name_sec, '') || ' ' || COALESCE(u.apellido_pat, '') || ' ' || COALESCE(u.apellido_mat, '')) AS nombre_completo,
      COALESCE(u.rut, '') AS rut,
      COALESCE(NULLIF(TRIM(u.json_data->>'cargo'), ''), 'OPERADOR DE GRÚA') AS cargo,
      COALESCE(u.email, '') AS email,
      COALESCE(u.id_empresa, 9) AS id_empresa
    FROM tsec_users u
    WHERE COALESCE(u.activo, true) = true
      AND TRIM(COALESCE(u.name_frst, '') || ' ' || COALESCE(u.apellido_pat, '')) <> ''
    ORDER BY u.name_frst ASC, u.apellido_pat ASC;
  `;
  const { rows } = await dbConn.query(sql);
  return rows.map(r => ({
    id_user: r.id_user,
    nombre_completo: String(r.nombre_completo || '').replace(/\s+/g, ' ').trim(),
    rut: r.rut || '',
    cargo: String(r.cargo || 'OPERADOR DE GRÚA').toUpperCase(),
    email: r.email || '',
    id_empresa: Number(r.id_empresa || 9)
  }));
}

async function obtenerAnexosContratoRH(dbConn) {
  const sql = `
    SELECT 
      cp.id_certificado_persona AS id_cert,
      cp.id_user,
      cp.id_tipo_certificado_persona,
      tp.nombre_tipo,
      COALESCE(cp.id_empresa, 9) AS id_empresa_empleadora,
      emp.name_empresa AS empresa_nombre_bd,
      to_char(cp.fecha_emision, 'YYYY-MM-DD') AS fecha_emision,
      to_char(cp.fecha_vencimiento, 'YYYY-MM-DD') AS fecha_hasta,
      cp.id_doc,
      cp.observaciones,
      TRIM(COALESCE(u.name_frst, '') || ' ' || COALESCE(u.name_sec, '') || ' ' || COALESCE(u.apellido_pat, '') || ' ' || COALESCE(u.apellido_mat, '')) AS trabajador_nombre_bd,
      COALESCE(u.rut, '') AS trabajador_rut_bd,
      COALESCE(u.json_data->>'cargo', 'OPERADOR') AS trabajador_cargo_bd,
      f.path_doc,
      f.name_doc_orig,
      f.name_doc_interno,
      to_char(f.fecha_creacion AT TIME ZONE 'America/Santiago', 'YYYY-MM-DD HH24:MI') AS creado_en
    FROM tsec_certificados_persona cp
    JOIN tsec_tipos_certificado_persona tp ON cp.id_tipo_certificado_persona = tp.id_tipo_certificado_persona
    LEFT JOIN tsec_users u ON cp.id_user = u.id_user
    LEFT JOIN tpar_empresas emp ON cp.id_empresa = emp.id_empresa
    LEFT JOIN tfmg_file f ON cp.id_doc = f.id_doc
    WHERE (
      UPPER(tp.nombre_tipo) LIKE '%ANEXO%CAMBIO DE OBRA%'
      OR UPPER(COALESCE(cp.observaciones, '')) LIKE 'ANEXO CAMBIO DE OBRA%'
    )
    ORDER BY cp.id_certificado_persona DESC;
  `;
  const { rows } = await dbConn.query(sql);
  return rows.map(r => {
    const idEmp = Number(r.id_empresa_empleadora || 9);
    const empCat = EMPRESAS_HERMANAS_ANEXO[idEmp] || EMPRESAS_HERMANAS_ANEXO[9];
    let meta = {};
    const resolvedPdf = (r.path_doc && r.name_doc_interno && !String(r.path_doc).endsWith('.pdf'))
      ? resolveStoragePath(r.path_doc, r.name_doc_interno)
      : r.path_doc;

    const candidateMetaPaths = [];
    if (resolvedPdf) {
      candidateMetaPaths.push(`${resolvedPdf}.meta.json`);
    }
    if (r.name_doc_interno) {
      candidateMetaPaths.push(path.join('/u05/LeanDocs/anexos_contrato', `${r.name_doc_interno}.meta.json`));
      candidateMetaPaths.push(path.join(os.tmpdir(), 'LeanDocs_anexos_contrato', `${r.name_doc_interno}.meta.json`));
    }

    for (const metaPath of candidateMetaPaths) {
      try {
        if (fs.existsSync(metaPath)) {
          meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
          if (meta && Object.keys(meta).length > 0) break;
        }
      } catch (_) {}
    }

    return {
      id_cert: r.id_cert,
      id_user: r.id_user,
      id_doc: r.id_doc,
      folio_anexo: meta.folio_anexo || `ANX-${String(r.id_cert).padStart(4, '0')}`,
      id_empresa_empleadora: idEmp,
      empresa_empleadora_nombre: meta.empresa_empleadora_nombre || empCat.nombre_corto,
      empresa_empleadora_razon_social: meta.empresa_empleadora_razon_social || empCat.razon_social,
      empresa_empleadora_rut: meta.empresa_empleadora_rut || empCat.rut,
      empresa_empleadora_domicilio: meta.empresa_empleadora_domicilio || empCat.domicilio,
      ciudad_emision: meta.ciudad_emision || 'Temuco',
      fecha_emision: meta.fecha_emision || r.fecha_emision || '',
      fecha_hasta: meta.fecha_hasta || r.fecha_hasta || '',
      trabajador_nombre: meta.trabajador_nombre || String(r.trabajador_nombre_bd || '').replace(/\s+/g, ' ').trim(),
      trabajador_rut: meta.trabajador_rut || r.trabajador_rut_bd || '',
      trabajador_cargo: meta.trabajador_cargo || r.trabajador_cargo_bd || 'OPERADOR',
      id_proyecto: meta.id_proyecto || null,
      codi_proyecto: meta.codi_proyecto || '',
      proyecto_obra: meta.proyecto_obra || '',
      empresa_cliente: meta.empresa_cliente || '',
      rut_cliente: meta.rut_cliente || '',
      ubicacion_obra: meta.ubicacion_obra || '',
      observaciones: r.observaciones || '',
      creado_en: r.creado_en || r.fecha_emision || '',
      url_pdf: r.id_doc ? `/api/archivo/ver/${r.id_doc}` : null
    };
  });
}

function buildAnexoContratoTrabajoHtml(meta) {
  const idEmp = Number(meta.id_empresa_empleadora || 9);
  const empInfo = EMPRESAS_HERMANAS_ANEXO[idEmp] || EMPRESAS_HERMANAS_ANEXO[9];
  const logoSrc = resolveLogoBase64Anexo(empInfo.logo_file);

  const razonSocialEmp = escapeHtmlAnexo(meta.empresa_empleadora_razon_social || empInfo.razon_social);
  const rutEmp = escapeHtmlAnexo(meta.empresa_empleadora_rut || empInfo.rut);
  const domicilioEmp = escapeHtmlAnexo(meta.empresa_empleadora_domicilio || empInfo.domicilio);
  const nombreCortoEmp = escapeHtmlAnexo(meta.empresa_empleadora_nombre || empInfo.nombre_corto);

  const ciudadEmision = escapeHtmlAnexo(meta.ciudad_emision || 'Temuco');
  const fechaEmisionFmt = escapeHtmlAnexo(formatDateGuionCL(meta.fecha_emision));
  const fechaHastaFmt = escapeHtmlAnexo(formatDateGuionCL(meta.fecha_hasta));

  const trabajadorNombre = escapeHtmlAnexo(meta.trabajador_nombre || '');
  const trabajadorRut = escapeHtmlAnexo(meta.trabajador_rut || '');
  const trabajadorCargo = escapeHtmlAnexo(meta.trabajador_cargo || '');

  const proyectoObra = escapeHtmlAnexo(meta.proyecto_obra || '');
  const empresaCliente = escapeHtmlAnexo(meta.empresa_cliente || '');
  const rutCliente = escapeHtmlAnexo(meta.rut_cliente || 'S/R');
  const ubicacionObra = escapeHtmlAnexo(meta.ubicacion_obra || '');
  const folioAnexo = escapeHtmlAnexo(meta.folio_anexo || 'ANX-OFICIAL');

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <title>Anexo Contrato de Trabajo - Cambio de Obra</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 14mm 16mm 14mm 16mm;
    }
    * {
      box-sizing: border-box;
      font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif;
    }
    body {
      margin: 0;
      padding: 0;
      color: #1e293b;
      font-size: 11pt;
      line-height: 1.55;
      background: #ffffff;
    }
    .page-frame {
      border: 1px solid #cbd5e1;
      border-top: 5px solid ${empInfo.color_acento};
      padding: 22px 26px 26px 26px;
      min-height: 960px;
      position: relative;
    }
    .header-table {
      width: 100%;
      border-collapse: collapse;
      border-bottom: 2px solid #e2e8f0;
      padding-bottom: 12px;
      margin-bottom: 22px;
    }
    .header-table td {
      vertical-align: middle;
      padding-bottom: 12px;
    }
    .logo-img {
      max-height: 54px;
      max-width: 165px;
      object-fit: contain;
    }
    .emp-block {
      font-size: 8.5pt;
      color: #475569;
      line-height: 1.35;
    }
    .emp-block strong {
      color: #0f172a;
      font-size: 9.5pt;
      display: block;
      margin-bottom: 2px;
    }
    .page-meta {
      text-align: right;
      font-size: 8.5pt;
      color: #475569;
      line-height: 1.4;
    }
    .folio-pill {
      display: inline-block;
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      color: #0f172a;
      font-weight: 700;
      padding: 3px 9px;
      border-radius: 4px;
      font-size: 8.5pt;
      margin-top: 3px;
    }
    .title-box {
      text-align: center;
      margin: 18px 0 24px 0;
      padding: 12px 16px;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 6px;
    }
    .title-main {
      font-size: 14pt;
      font-weight: 800;
      color: #0f172a;
      letter-spacing: 0.6px;
      text-transform: uppercase;
      margin: 0;
      text-decoration: underline;
    }
    .title-sub {
      font-size: 11.5pt;
      font-weight: 700;
      color: #334155;
      letter-spacing: 0.5px;
      text-transform: uppercase;
      margin: 4px 0 0 0;
      text-decoration: underline;
    }
    .legal-paragraph {
      text-align: justify;
      margin-bottom: 16px;
      font-size: 10.8pt;
      color: #1e293b;
    }
    .clause-box {
      margin-bottom: 14px;
      padding: 10px 14px;
      background: #ffffff;
      border-left: 3.5px solid ${empInfo.color_acento};
      border-top: 1px solid #f1f5f9;
      border-right: 1px solid #f1f5f9;
      border-bottom: 1px solid #f1f5f9;
      text-align: justify;
      font-size: 10.6pt;
    }
    .clause-title {
      font-weight: 800;
      color: #0f172a;
      text-decoration: underline;
    }
    .summary-table {
      width: 100%;
      border-collapse: collapse;
      margin: 18px 0 22px 0;
      font-size: 9.2pt;
    }
    .summary-table th {
      background: #f1f5f9;
      color: #334155;
      text-align: left;
      padding: 6px 10px;
      border: 1px solid #cbd5e1;
      font-weight: 700;
      text-transform: uppercase;
      font-size: 8pt;
      width: 24%;
    }
    .summary-table td {
      padding: 6px 10px;
      border: 1px solid #cbd5e1;
      color: #0f172a;
      font-weight: 600;
      width: 26%;
    }
    .signatures-table {
      width: 100%;
      border-collapse: collapse;
      margin-top: 85px;
    }
    .signatures-table td {
      width: 50%;
      text-align: center;
      vertical-align: top;
      padding: 0 24px;
    }
    .sig-line {
      border-top: 1.5px solid #0f172a;
      width: 82%;
      margin: 0 auto 8px auto;
    }
    .sig-role {
      font-weight: 800;
      font-size: 10pt;
      color: #0f172a;
      letter-spacing: 0.4px;
    }
    .sig-name {
      font-size: 9pt;
      color: #334155;
      margin-top: 2px;
    }
    .sig-rut {
      font-size: 9.5pt;
      font-weight: 700;
      color: #0f172a;
      margin-top: 2px;
    }
    .footer-note {
      margin-top: 40px;
      padding-top: 10px;
      border-top: 1px solid #e2e8f0;
      font-size: 7.8pt;
      color: #64748b;
      text-align: center;
    }
  </style>
</head>
<body>
  <div class="page-frame">
    <table class="header-table">
      <tr>
        <td style="width: 28%;">
          ${logoSrc ? `<img src="${logoSrc}" class="logo-img" alt="Logo Empresa" />` : `<div style="font-weight:900;font-size:14pt;color:#0f172a;">${nombreCortoEmp}</div>`}
        </td>
        <td style="width: 47%;">
          <div class="emp-block">
            <strong>${razonSocialEmp}</strong>
            RUT: ${rutEmp}<br/>
            ${domicilioEmp}
          </div>
        </td>
        <td style="width: 25%;" class="page-meta">
          <div><strong>Página 1 de 1</strong></div>
          <div>Fecha: ${fechaEmisionFmt}</div>
          <div class="folio-pill">${folioAnexo}</div>
        </td>
      </tr>
    </table>

    <div class="title-box">
      <h1 class="title-main">ANEXO CONTRATO DE TRABAJO</h1>
      <h2 class="title-sub">CAMBIO DE OBRA</h2>
    </div>

    <p class="legal-paragraph">
      En <strong>${ciudadEmision}</strong>, a <strong>${fechaEmisionFmt}</strong>, entre:
      <strong>${razonSocialEmp}</strong> Rut, <strong>${rutEmp}</strong> con domicilio comercial en
      ${domicilioEmp} y don: <strong>${trabajadorNombre}</strong> Rut, <strong>${trabajadorRut}</strong>
      para cuyos efectos las partes convienen denominarse, respectivamente,
      <strong>EMPLEADOR Y TRABAJADOR</strong>, acuerdan lo siguiente.
    </p>

    <div class="clause-box">
      <span class="clause-title">PRIMERO:</span>
      En virtud de lo dispuesto por los artículos 11 y 12 del Código del Trabajo, las partes desean modificar el sitio o recinto de trabajo en los siguientes términos:
      <br/><br/>
      Que, a contar de esta fecha, el trabajador se desempeñará como <strong>${trabajadorCargo}</strong>
      en el Proyecto <strong>${proyectoObra}</strong> encargada por la Empresa
      <strong>${empresaCliente}</strong>${rutCliente && rutCliente !== 'S/R' ? ` Rut, <strong>${rutCliente}</strong>` : ''}
      ubicada en <strong>${ubicacionObra}</strong> hasta el <strong>${fechaHastaFmt}</strong>.
    </div>

    <table class="summary-table">
      <tr>
        <th>Trabajador</th>
        <td>${trabajadorNombre}</td>
        <th>RUT Trabajador</th>
        <td>${trabajadorRut}</td>
      </tr>
      <tr>
        <th>Cargo / Función</th>
        <td>${trabajadorCargo}</td>
        <th>Empleador</th>
        <td>${nombreCortoEmp} (${rutEmp})</td>
      </tr>
      <tr>
        <th>Proyecto / Obra</th>
        <td>${proyectoObra}</td>
        <th>Empresa Cliente</th>
        <td>${empresaCliente}${rutCliente && rutCliente !== 'S/R' ? ` (${rutCliente})` : ''}</td>
      </tr>
      <tr>
        <th>Ubicación Obra</th>
        <td>${ubicacionObra}</td>
        <th>Vigencia Destinación</th>
        <td>Desde ${fechaEmisionFmt} hasta ${fechaHastaFmt}</td>
      </tr>
    </table>

    <div class="clause-box">
      <span class="clause-title">SEGUNDO:</span>
      El presente anexo se entiende que forma parte del contrato de trabajo, para todos los efectos legales.
    </div>

    <div class="clause-box">
      <span class="clause-title">TERCERO:</span>
      En todo lo no modificado en el presente anexo, el contrato de trabajo habido entre las partes, se mantiene sin alteración.
    </div>

    <div class="clause-box">
      <span class="clause-title">CUARTO:</span>
      El presente anexo se extiende y se firma en dos (2) ejemplares, declarando el trabajador, haber recibido en este acto un (1) ejemplar de él.
    </div>

    <table class="signatures-table">
      <tr>
        <td>
          <div class="sig-line"></div>
          <div class="sig-role">TRABAJADOR</div>
          <div class="sig-name">${trabajadorNombre}</div>
          <div class="sig-rut">${trabajadorRut}</div>
        </td>
        <td>
          <div class="sig-line"></div>
          <div class="sig-role">EMPRESA</div>
          <div class="sig-name">${razonSocialEmp}</div>
          <div class="sig-rut">${rutEmp}</div>
        </td>
      </tr>
    </table>

    <div class="footer-note">
      Documento oficial generado en Módulo Contabilidad &amp; Recursos Humanos (${nombreCortoEmp}) y archivado en Biblioteca Documental de Personas.
    </div>
  </div>
</body>
</html>`;
}

async function compilarAnexoPdfWkhtmltopdf(htmlContent, outPdfPath) {
  const tmpHtmlPath = path.join(os.tmpdir(), `anexo_rh_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.html`);
  fs.writeFileSync(tmpHtmlPath, htmlContent, 'utf8');
  try {
    await new Promise((resolve, reject) => {
      const isWin = process.platform === 'win32';
      const cmd = isWin
        ? `wkhtmltopdf --enable-local-file-access --load-error-handling ignore --load-media-error-handling ignore --page-size A4 --orientation Portrait --margin-top 10mm --margin-bottom 10mm --margin-left 10mm --margin-right 10mm "${tmpHtmlPath}" "${outPdfPath}"`
        : `xvfb-run -a --server-args="-screen 0 794x1123x24" wkhtmltopdf --enable-local-file-access --load-error-handling ignore --load-media-error-handling ignore --page-size A4 --orientation Portrait --margin-top 10mm --margin-bottom 10mm --margin-left 10mm --margin-right 10mm "${tmpHtmlPath}" "${outPdfPath}"`;

      exec(cmd, { timeout: 30000 }, (error, stdout, stderr) => {
        if (error && !fs.existsSync(outPdfPath)) {
          console.error('[ANEXO-RH wkhtmltopdf] Error:', error.message, stderr);
          return reject(new Error('Fallo al compilar Anexo de Contrato con wkhtmltopdf: ' + error.message));
        }
        resolve();
      });
    });
  } finally {
    try { if (fs.existsSync(tmpHtmlPath)) fs.unlinkSync(tmpHtmlPath); } catch (_) {}
  }
}

exports.listarAnexosContratoRH = async (req, res) => {
  try {
    const [anexos, padron_trabajadores] = await Promise.all([
      obtenerAnexosContratoRH(db),
      obtenerPadronTrabajadoresRH(db)
    ]);
    return res.status(200).json({
      success: true,
      data: {
        anexos,
        padron_trabajadores
      }
    });
  } catch (error) {
    console.error('[ANEXO-RH] Error listando anexos:', error);
    return res.status(500).json({
      success: false,
      message: 'Error al listar anexos de contrato RH',
      error: error.message
    });
  }
};

exports.generarAnexoContratoRH = async (req, res) => {
  try {
    const {
      id_empresa_empleadora = 9,
      ciudad_emision = 'Temuco',
      fecha_emision,
      id_user,
      trabajador_nombre,
      trabajador_rut,
      trabajador_cargo,
      id_proyecto,
      codi_proyecto,
      proyecto_obra,
      empresa_cliente,
      rut_cliente,
      ubicacion_obra,
      fecha_hasta
    } = req.body || {};

    if (!trabajador_nombre || !trabajador_rut || !trabajador_cargo || !proyecto_obra || !empresa_cliente || !ubicacion_obra) {
      return res.status(400).json({
        success: false,
        message: 'Todos los datos del trabajador (Nombre, RUT, Cargo) y de la obra destino (Proyecto, Empresa Cliente, Ubicación) son obligatorios.'
      });
    }

    const idEmp = Number(id_empresa_empleadora || 9);
    const empCat = EMPRESAS_HERMANAS_ANEXO[idEmp] || EMPRESAS_HERMANAS_ANEXO[9];
    const fechaEmisionIso = (fecha_emision && /^\d{4}-\d{2}-\d{2}/.test(String(fecha_emision)))
      ? String(fecha_emision).slice(0, 10)
      : new Date().toISOString().slice(0, 10);
    const fechaHastaIso = (fecha_hasta && /^\d{4}-\d{2}-\d{2}/.test(String(fecha_hasta)))
      ? String(fecha_hasta).slice(0, 10)
      : fechaEmisionIso;

    // 1. Resolver o crear trabajador en tsec_users para garantizar vínculo en Biblioteca de Personas
    let targetUserId = id_user ? Number(id_user) : null;
    const cleanRut = String(trabajador_rut || '').replace(/[^0-9kK]/g, '').toUpperCase();
    const rutDb = cleanRut.length >= 2
      ? (cleanRut.slice(0, -1) + '-' + cleanRut.slice(-1)).slice(0, 10)
      : cleanRut.slice(0, 10);

    if (!targetUserId && cleanRut) {
      const existRes = await db.query(
        `SELECT id_user FROM tsec_users
         WHERE UPPER(REGEXP_REPLACE(COALESCE(rut, ''), '[^0-9kK]', '', 'g')) = $1
         ORDER BY (activo IS TRUE) DESC, COALESCE(flag_proc_enrol, false) ASC, id_user ASC
         LIMIT 1`,
        [cleanRut]
      );
      if (existRes.rows.length > 0) {
        targetUserId = existRes.rows[0].id_user;
      }
    }

    if (!targetUserId) {
      const partes = String(trabajador_nombre).trim().split(/\s+/);
      const nameFrst = (partes[0] || 'TRABAJADOR').slice(0, 50);
      const apellidoPat = (partes.slice(1).join(' ') || 'GSP').slice(0, 50);
      const emailGen = `rh.${cleanRut.toLowerCase() || Date.now()}@arriendosanpablo.cl`;
      const jsonData = {
        cargo: String(trabajador_cargo).trim().toUpperCase(),
        rut_formateado: rutDb,
        origen_registro: 'ANEXO_CONTRATO_RH',
        fecha_registro: new Date().toISOString()
      };
      const insUser = await db.query(
        `INSERT INTO tsec_users (
           name_frst, apellido_pat, rut, email, id_empresa, activo, flag_proc_enrol, codi_user, json_data, fecha_creacion, fecha_actualizacion
         ) VALUES ($1, $2, $3, $4, $5, true, false, $4, $6, NOW(), NOW())
         RETURNING id_user`,
        [nameFrst, apellidoPat, rutDb, emailGen, idEmp, JSON.stringify(jsonData)]
      );
      targetUserId = insUser.rows[0].id_user;
    } else {
      // Actualizar cargo en json_data si estaba vacío o modificado
      await db.query(
        `UPDATE tsec_users 
         SET json_data = (COALESCE(json_data::jsonb, '{}'::jsonb) || jsonb_build_object('cargo', $2::text))::json,
             fecha_actualizacion = NOW()
         WHERE id_user = $1`,
        [targetUserId, String(trabajador_cargo).trim().toUpperCase()]
      );
    }

    // 2. Asegurar Tipo de Certificado en tsec_tipos_certificado_persona (con auto-recuperación 23505)
    const idTipoCert = await asegurarTipoCertificadoAnexoObra(db);

    // 3. Preparar directorio de almacenamiento bajo estándar leanglobal_file_storage_standard
    const relStorageDir = buildStoragePath('GSP', 'anexos_contrato');
    const baseDocsDir = fs.existsSync(STORAGE_ROOT)
      ? path.join(STORAGE_ROOT, relStorageDir)
      : path.join(os.tmpdir(), 'LeanDocs', relStorageDir);
    if (!fs.existsSync(baseDocsDir)) {
      fs.mkdirSync(baseDocsDir, { recursive: true });
    }

    const stamp = Date.now();
    const safeRut = cleanRut || 'SINRUT';
    const internalFileName = `Anexo_Cambio_Obra_${safeRut}_${stamp}.pdf`;
    const fullPdfPath = path.join(baseDocsDir, internalFileName);
    const displayFileName = `Anexo Cambio de Obra — ${String(proyecto_obra).trim()} (${String(empresa_cliente).trim()}) — Cargo: ${String(trabajador_cargo).trim()}.pdf`.slice(0, 240);

    const metaPayload = {
      id_empresa_empleadora: idEmp,
      empresa_empleadora_nombre: empCat.nombre_corto,
      empresa_empleadora_razon_social: empCat.razon_social,
      empresa_empleadora_rut: empCat.rut,
      empresa_empleadora_domicilio: empCat.domicilio,
      ciudad_emision: String(ciudad_emision || 'Temuco').trim(),
      fecha_emision: fechaEmisionIso,
      fecha_hasta: fechaHastaIso,
      id_user: targetUserId,
      trabajador_nombre: String(trabajador_nombre).trim().toUpperCase(),
      trabajador_rut: String(trabajador_rut).trim(),
      trabajador_cargo: String(trabajador_cargo).trim().toUpperCase(),
      id_proyecto: id_proyecto || null,
      codi_proyecto: codi_proyecto || '',
      proyecto_obra: String(proyecto_obra).trim().toUpperCase(),
      empresa_cliente: String(empresa_cliente).trim().toUpperCase(),
      rut_cliente: String(rut_cliente || '').trim(),
      ubicacion_obra: String(ubicacion_obra).trim()
    };

    // 4. Generar PDF con wkhtmltopdf
    const htmlContent = buildAnexoContratoTrabajoHtml(metaPayload);
    await compilarAnexoPdfWkhtmltopdf(htmlContent, fullPdfPath);

    // 5. Persistir en tfmg_file (con protección 23505 y path_doc relativo)
    const archivoModel = new ArchivoModel();
    let fileRow;
    try {
      fileRow = await archivoModel.insertarTfmgFile(
        'ANEXO_CONTRATO_RH',
        'application/pdf',
        displayFileName,
        internalFileName,
        relStorageDir,
        req.user?.id_user || targetUserId,
        'ACTIVO'
      );
    } catch (err) {
      if (err.code === '23505') {
        console.warn('[ANEXO-RH] Secuencia tfmg_file desfasada (23505). Resincronizando...');
        await db.query("SELECT setval(pg_get_serial_sequence('tfmg_file', 'id_doc'), COALESCE((SELECT MAX(id_doc) FROM tfmg_file), 0) + 1, false)");
        fileRow = await archivoModel.insertarTfmgFile(
          'ANEXO_CONTRATO_RH',
          'application/pdf',
          displayFileName,
          internalFileName,
          relStorageDir,
          req.user?.id_user || targetUserId,
          'ACTIVO'
        );
      } else {
        throw err;
      }
    }
    const idDoc = fileRow?.id_doc;

    // 6. Vincular en tsec_certificados_persona (con auto-recuperación 23505)
    let idCert;
    try {
      const certIns = await db.query(
        `INSERT INTO tsec_certificados_persona (
           id_user, id_tipo_certificado_persona, fecha_emision, fecha_vencimiento, id_doc, observaciones, id_empresa
         ) VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING id_certificado_persona AS id_cert`,
        [
          targetUserId,
          idTipoCert,
          fechaEmisionIso,
          fechaHastaIso,
          idDoc,
          displayFileName,
          idEmp
        ]
      );
      idCert = certIns.rows[0].id_cert;
    } catch (err) {
      if (err.code === '23505') {
        console.warn('[ANEXO-RH] Secuencia tsec_certificados_persona desfasada (23505). Resincronizando...');
        await db.query("SELECT setval(pg_get_serial_sequence('tsec_certificados_persona', 'id_certificado_persona'), COALESCE((SELECT MAX(id_certificado_persona) FROM tsec_certificados_persona), 0) + 1, false)");
        const certRetry = await db.query(
          `INSERT INTO tsec_certificados_persona (
             id_user, id_tipo_certificado_persona, fecha_emision, fecha_vencimiento, id_doc, observaciones, id_empresa
           ) VALUES ($1, $2, $3, $4, $5, $6, $7)
           RETURNING id_certificado_persona AS id_cert`,
          [
            targetUserId,
            idTipoCert,
            fechaEmisionIso,
            fechaHastaIso,
            idDoc,
            displayFileName,
            idEmp
          ]
        );
        idCert = certRetry.rows[0].id_cert;
      } else {
        throw err;
      }
    }
    metaPayload.id_cert = idCert;
    metaPayload.id_doc = idDoc;
    metaPayload.folio_anexo = `ANX-${String(idCert).padStart(4, '0')}`;

    // Re-compilar con el folio definitivo ANX-XXXX y guardar JSON de metadatos junto al PDF
    const htmlFinal = buildAnexoContratoTrabajoHtml(metaPayload);
    await compilarAnexoPdfWkhtmltopdf(htmlFinal, fullPdfPath);
    fs.writeFileSync(`${fullPdfPath}.meta.json`, JSON.stringify(metaPayload, null, 2), 'utf8');

    await db.query('UPDATE tsec_users SET fecha_actualizacion = NOW() WHERE id_user = $1', [targetUserId]);

    const anexosActualizados = await obtenerAnexosContratoRH(db);

    return res.status(201).json({
      success: true,
      message: 'Anexo de Contrato generado y archivado en Biblioteca de Personas y en RH exitosamente.',
      data: {
        anexo: {
          ...metaPayload,
          url_pdf: `/api/archivo/ver/${idDoc}`
        },
        anexos: anexosActualizados
      }
    });
  } catch (error) {
    console.error('[ANEXO-RH] Error generando anexo de contrato:', error);
    return res.status(500).json({
      success: false,
      message: 'Error al generar el Anexo de Contrato de Trabajo',
      error: error.message
    });
  }
};

exports.eliminarAnexoContratoRH = async (req, res) => {
  try {
    const { id_cert } = req.params;
    if (!id_cert) {
      return res.status(400).json({ success: false, message: 'id_cert es requerido' });
    }

    // Traer información del archivo para eliminar físicamente si corresponde
    const certQuery = await db.query(
      `SELECT cp.id_doc, f.path_doc, f.name_doc_interno
       FROM tsec_certificados_persona cp
       LEFT JOIN tfmg_file f ON cp.id_doc = f.id_doc
       WHERE cp.id_certificado_persona = $1`,
      [id_cert]
    );

    if (certQuery.rows.length > 0) {
      const docRow = certQuery.rows[0];
      if (docRow.path_doc && docRow.name_doc_interno) {
        try {
          const resolvedFile = (String(docRow.path_doc).endsWith('.pdf'))
            ? docRow.path_doc
            : resolveStoragePath(docRow.path_doc, docRow.name_doc_interno);
          if (resolvedFile && fs.existsSync(resolvedFile)) {
            fs.unlinkSync(resolvedFile);
          }
          if (resolvedFile) {
            const metaPath = `${resolvedFile}.meta.json`;
            if (fs.existsSync(metaPath)) {
              fs.unlinkSync(metaPath);
            }
          }
        } catch (unlinkErr) {
          console.warn('[ANEXO-RH] No se pudo borrar archivo físico de anexo (ignorado):', unlinkErr.message);
        }
      }

      if (docRow.id_doc) {
        await db.query('DELETE FROM tfmg_file WHERE id_doc = $1', [docRow.id_doc]).catch(() => {});
      }
    }

    await db.query('DELETE FROM tsec_certificados_persona WHERE id_certificado_persona = $1', [id_cert]);
    const anexos = await obtenerAnexosContratoRH(db);
    return res.status(200).json({
      success: true,
      message: 'Anexo eliminado correctamente',
      data: { anexos }
    });
  } catch (error) {
    console.error('[ANEXO-RH] Error eliminando anexo:', error);
    return res.status(500).json({
      success: false,
      message: 'Error al eliminar anexo de contrato',
      error: error.message
    });
  }
};

// ============================================================================
// 13. Reversión Controlada y Auditable de EDP (DEV-17 / SPEC-038 §16 — INV-EDP-25)
//     Ruta: POST /api/operaciones/edp/:id_edp/reversar
// ============================================================================
exports.reversarEdp = async (req, res) => {
  const client = await db.connect();
  let txStarted = false;
  try {
    const authUser = await verificarUsuarioJwtRequest(req, client);
    if (!authUser) {
      return res.status(401).json({
        success: false,
        code: req._jwtAuthError || 'NO_AUTENTICADO',
        message: 'Tu sesión ha expirado o no es válida. Inicia sesión nuevamente para continuar.'
      });
    }
    if (!esUsuarioSoloAdminReversa(authUser)) {
      return res.status(403).json({
        success: false,
        code: 'SOLO_ADMIN_AUTORIZADO',
        message: 'Permiso denegado: únicamente el perfil Administrador está autorizado para reversar un Estado de Pago.'
      });
    }

    const idEdp = Number(req.params.id_edp || req.body?.id_edp || 0);
    const modoReversa = String(req.body?.modo_reversa || 'A_BORRADOR').trim().toUpperCase();
    const motivoLimpio = String(req.body?.motivo || '').trim();
    const passFes = String(req.body?.pass_fes || req.body?.pass_hash_fes || '').trim();

    if (!idEdp || Number.isNaN(idEdp) || idEdp <= 0) {
      return res.status(400).json({ success: false, code: 'EDP_NO_ENCONTRADO', message: 'id_edp inválido.' });
    }
    if (!['A_BORRADOR', 'QUITAR_APROBACION_CONTA'].includes(modoReversa)) {
      return res.status(400).json({
        success: false,
        code: 'MODO_REVERSA_INVALIDO',
        message: 'modo_reversa inválido. Valores permitidos: A_BORRADOR | QUITAR_APROBACION_CONTA.'
      });
    }
    if (motivoLimpio.length < 10) {
      return res.status(400).json({
        success: false,
        code: 'MOTIVO_OBLIGATORIO',
        message: 'Debe ingresar un motivo obligatorio para la reversión (mínimo 10 caracteres).'
      });
    }
    if (!passFes) {
      return res.status(401).json({
        success: false,
        code: 'PIN_FES_INCORRECTO',
        message: 'Debe ingresar su PIN FES de 4 dígitos.'
      });
    }

    await client.query('BEGIN');
    txStarted = true;

    const uPinRes = await client.query(
      'SELECT id_user, name_frst, apellido_pat, email, pass_hash_fes FROM tsec_users WHERE id_user = $1',
      [authUser.id_user]
    );
    const adminEdpRow = uPinRes.rows[0] || {};
    const hashAdmin = adminEdpRow.pass_hash_fes;
    const nombreAdminEdp = `${adminEdpRow.name_frst || ''} ${adminEdpRow.apellido_pat || ''}`.trim() || adminEdpRow.email || authUser.nombre_usuario || `ID #${authUser.id_user}`;
    const emailAdminEdp = adminEdpRow.email || authUser.email || 'sin correo';
    if (!hashAdmin) {
      await client.query('ROLLBACK');
      txStarted = false;
      return res.status(400).json({
        success: false,
        code: 'SIN_PIN_FES',
        message: `La cuenta activa ${nombreAdminEdp} (${emailAdminEdp}) no tiene un PIN FES enrolado.`
      });
    }
    const pinValidoEdp = await verificarPinFesContraHash(passFes, hashAdmin);
    if (!pinValidoEdp) {
      await client.query('ROLLBACK');
      txStarted = false;
      return res.status(401).json({
        success: false,
        code: 'PIN_INVALIDO',
        message: `PIN de firma FES incorrecto para la sesión activa de ${nombreAdminEdp} (${emailAdminEdp}). Verifique el PIN enrolado en esta cuenta.`
      });
    }

    const edpLockRes = await client.query(
      'SELECT * FROM tedp_estado_pago WHERE id_edp = $1 FOR UPDATE',
      [idEdp]
    );
    if (edpLockRes.rows.length === 0) {
      await client.query('ROLLBACK');
      txStarted = false;
      return res.status(404).json({
        success: false,
        code: 'EDP_NO_ENCONTRADO',
        message: 'Estado de Pago no encontrado.'
      });
    }
    const edpPrev = edpLockRes.rows[0];
    const estadoAnterior = String(edpPrev.estado_edp || 'BORRADOR').toUpperCase();

    if (['BORRADOR', 'ANULADO'].includes(estadoAnterior)) {
      await client.query('ROLLBACK');
      txStarted = false;
      return res.status(409).json({
        success: false,
        code: 'EDP_YA_EN_BORRADOR',
        message: `El EDP ${edpPrev.numero_edp} ya se encuentra en estado ${estadoAnterior} y no requiere reversión.`
      });
    }

    // Candado Tributario Estricto: CERO reversa si existen Facturas DTE asociadas
    const dteCntRes = await client.query(
      'SELECT COUNT(*)::int AS cnt FROM tedp_factura_dte WHERE id_edp = $1',
      [idEdp]
    );
    const totalDtes = Number(dteCntRes.rows[0]?.cnt || 0);
    const folioErpTrim = String(edpPrev.folio_factura_erp || '').trim();
    const tieneFolioErpCerrado = estadoAnterior === 'FACTURADO_CONFORME' && Boolean(folioErpTrim && folioErpTrim.toUpperCase() !== 'SERVICIO INTERNO');

    if (totalDtes > 0 || tieneFolioErpCerrado) {
      await client.query('ROLLBACK');
      txStarted = false;
      return res.status(409).json({
        success: false,
        code: 'CANDADO_TRIBUTARIO_DTE_ACTIVO',
        message: `Candado Tributario Activo: el EDP ${edpPrev.numero_edp} tiene Factura(s) DTE asociada(s). Debe desvincular primero la factura (previa verificación contable / Nota de Crédito) antes de reversar el EDP.`
      });
    }

    const edpEnriqPrev = await obtenerEdpConFirmantesPorId(client, idEdp);
    const tieneFirma2 = Boolean(edpPrev.id_user_firma_2 || edpPrev.firma_2_contabilidad);

    if (modoReversa === 'QUITAR_APROBACION_CONTA' && !tieneFirma2) {
      await client.query('ROLLBACK');
      txStarted = false;
      return res.status(409).json({
        success: false,
        code: 'EDP_SIN_FIRMA_CONTABILIDAD',
        message: 'Este EDP aún no posee firma de aprobación de Contabilidad (Firma 2); solo puede reversarse a BORRADOR.'
      });
    }

    const snapshotFirmasPrev = {
      modo_reversa: modoReversa,
      monto_subtotal_base: Number(edpPrev.monto_subtotal_base || 0),
      monto_neto: Number(edpPrev.monto_neto || 0),
      monto_iva: Number(edpPrev.monto_iva || 0),
      monto_total: Number(edpPrev.monto_total || 0),
      naturaleza_edp: edpPrev.naturaleza_edp || 'DE_COBRO',
      firma_1: edpEnriqPrev?.id_user_firma_1
        ? {
            id_user: Number(edpEnriqPrev.id_user_firma_1),
            nombre: `${edpEnriqPrev.u1_name || ''} ${edpEnriqPrev.u1_apellido || ''}`.trim() || edpEnriqPrev.u1_email,
            rut: edpEnriqPrev.u1_rut || null,
            email: edpEnriqPrev.u1_email || null,
            codigo_fes: edpEnriqPrev.codigo_fes_1 || null,
            fecha_firma: edpEnriqPrev.fecha_firma_1 || null,
            observaciones: edpEnriqPrev.obs_firma_1 || null
          }
        : (edpPrev.firma_1_analista || null),
      firma_2: edpEnriqPrev?.id_user_firma_2
        ? {
            id_user: Number(edpEnriqPrev.id_user_firma_2),
            nombre: `${edpEnriqPrev.u2_name || ''} ${edpEnriqPrev.u2_apellido || ''}`.trim() || edpEnriqPrev.u2_email,
            rut: edpEnriqPrev.u2_rut || null,
            email: edpEnriqPrev.u2_email || null,
            codigo_fes: edpEnriqPrev.codigo_fes_2 || null,
            fecha_firma: edpEnriqPrev.fecha_firma_2 || null,
            observaciones: edpEnriqPrev.obs_firma_2 || null
          }
        : (edpPrev.firma_2_contabilidad || null)
    };

    let estadoNuevo = 'BORRADOR';
    let nivelReversa = 'EDP_CONTA_A_BORRADOR';

    if (modoReversa === 'QUITAR_APROBACION_CONTA') {
      estadoNuevo = 'EN_CONTABILIDAD';
      nivelReversa = 'EDP_QUITAR_APROBACION_CONTA';
      await client.query(
        `UPDATE tedp_estado_pago
         SET estado_edp = 'EN_CONTABILIDAD',
             paso_actual = 2,
             id_user_firma_2 = NULL,
             fecha_firma_2 = NULL,
             codigo_fes_2 = NULL,
             obs_firma_2 = NULL,
             firma_2_contabilidad = NULL,
             folio_factura_erp = NULL,
             fecha_facturacion_erp = NULL,
             archivo_factura_pdf_path = NULL,
             id_doc_pdf_edp = NULL,
             flujo_fes_json = NULL
         WHERE id_edp = $1`,
        [idEdp]
      );
    } else {
      estadoNuevo = 'BORRADOR';
      nivelReversa = tieneFirma2 ? 'EDP_APROBADO_A_BORRADOR' : 'EDP_CONTA_A_BORRADOR';
      await client.query(
        `UPDATE tedp_estado_pago
         SET estado_edp = 'BORRADOR',
             paso_actual = 1,
             id_user_devolucion = $1,
             fecha_devolucion = NOW(),
             motivo_devolucion = $2,
             id_user_firma_1 = NULL,
             fecha_firma_1 = NULL,
             codigo_fes_1 = NULL,
             obs_firma_1 = NULL,
             firma_1_analista = NULL,
             id_user_firma_2 = NULL,
             fecha_firma_2 = NULL,
             codigo_fes_2 = NULL,
             obs_firma_2 = NULL,
             firma_2_contabilidad = NULL,
             folio_factura_erp = NULL,
             fecha_facturacion_erp = NULL,
             archivo_factura_pdf_path = NULL,
             id_doc_pdf_edp = NULL,
             snapshot_conciliacion_json = NULL,
             flujo_fes_json = NULL
         WHERE id_edp = $3`,
        [authUser.id_user, `[REVERSA ADMIN] ${motivoLimpio}`, idEdp]
      );
    }

    await client.query(
      `UPDATE tpry_proyecto
       SET id_proyecto_estado = CASE WHEN id_proyecto_estado = 7 THEN 6 ELSE id_proyecto_estado END,
           archivado_biblioteca = false
       WHERE id_proyecto = $1
         AND (id_proyecto_estado = 7 OR COALESCE(archivado_biblioteca, false) = true)`,
      [edpPrev.id_proyecto]
    );

    const codigoFesReversa = `FES-REV-EDP-${idEdp}-${authUser.id_user}-${Date.now().toString(36).toUpperCase()}`;
    const logInsRes = await client.query(
      `INSERT INTO tcfg_reversa_documento_log (
         tipo_documento, id_proyecto, id_its, id_edp, folio_documento,
         nivel_reversa, estado_anterior, estado_nuevo, motivo,
         id_user_ejecutor, nombre_ejecutor, email_ejecutor, codigo_fes_reversa, snapshot_firmas_prev
       ) VALUES (
         'EDP', $1, NULL, $2, $3,
         $4, $5, $6, $7,
         $8, $9, $10, $11, $12::jsonb
       ) RETURNING id_reversa`,
      [
        edpPrev.id_proyecto,
        idEdp,
        edpPrev.numero_edp || `EDP-${idEdp}`,
        nivelReversa,
        estadoAnterior,
        estadoNuevo,
        motivoLimpio,
        authUser.id_user,
        authUser.nombre_usuario,
        authUser.email || null,
        codigoFesReversa,
        JSON.stringify(snapshotFirmasPrev)
      ]
    );
    const idReversaLog = logInsRes.rows[0]?.id_reversa;

    const proyRes = await client.query(
      `SELECT p.id_proyecto, p.codi_proyecto, p.nombre_proyecto, p.json_field,
              COALESCE(c.razon_social, c.name_empresa, 'Cliente') AS cliente_nombre
       FROM tpry_proyecto p
       LEFT JOIN tpar_empresas c ON p.id_empresa_cliente = c.id_empresa
       WHERE p.id_proyecto = $1`,
      [edpPrev.id_proyecto]
    );
    const proyecto = proyRes.rows[0] || { id_proyecto: edpPrev.id_proyecto, codi_proyecto: `OT-${edpPrev.id_proyecto}`, cliente_nombre: 'Cliente', json_field: {} };
    const jfProy = typeof proyecto.json_field === 'string' ? JSON.parse(proyecto.json_field || '{}') : (proyecto.json_field || {});
    const requiereOc = Boolean(jfProy?.crm_v1?.requiere_oc_hes || jfProy?.requiere_oc_hes);
    const ocsArr = Array.isArray(jfProy?.ordenes_compra_cliente) ? jfProy.ordenes_compra_cliente : [];
    const tieneOc = ocsArr.length > 0 || Boolean(jfProy?.crm_v1?.numero_oc || edpPrev.hes_oc_numero);

    const edpRefrescado = await obtenerEdpConFirmantesPorId(client, idEdp);
    const flujoRelacional = reconstruirFlujoEdpRelacional(edpRefrescado, { requiereOc, tieneOc, sumaNetoDte: 0, cntDte: 0 });

    const destRes = await client.query(
      `SELECT DISTINCT LOWER(TRIM(u.email)) AS email
       FROM tsec_users u
       LEFT JOIN tsec_user_roles ur ON u.id_user = ur.id_user
       WHERE COALESCE(u.activo, true) = true
         AND u.email IS NOT NULL
         AND u.email LIKE '%@%'
         AND (
           u.id_user IN (61, 65, 88, $1, $2)
           OR ur.id_rol IN (6, 33)
           OR u.email ILIKE 'controlflota@%'
           OR u.email ILIKE 'mseguel@%'
           OR u.email ILIKE 'crain@%'
         )`,
      [Number(edpPrev.id_user_firma_1 || 0), Number(edpPrev.id_user_firma_2 || 0)]
    );

    await client.query('COMMIT');
    txStarted = false;

    if (modoReversa === 'QUITAR_APROBACION_CONTA') {
      try {
        await regenerarPdfSelladoDesdeCongelado(idEdp, authUser.id_user, db);
      } catch (errRevPdf) {
        console.warn('[EDP_REVERSA_PDF] Advertencia regenerando PDF Hito 1 tras quitar aprobación contable:', errRevPdf.message);
      }
    }

    // Notificación exclusiva SOLO CORREO (PROHIBIDO WhatsApp)
    try {
      const paraSet = new Set(['controlflota@arriendosanpablo.cl', 'mseguel@arriendosanpablo.cl']);
      for (const r of destRes.rows || []) {
        if (r.email && r.email.includes('@')) paraSet.add(r.email);
      }
      const ccList = authUser.email && authUser.email.includes('@') && !paraSet.has(authUser.email)
        ? [authUser.email]
        : [];
      const deepLinkUrl = notificacionService.construirDeepLink({
        tipoApp: 'WEB',
        ruta: 'torre',
        params: {
          view: estadoNuevo === 'BORRADOR' ? 'pmo' : 'contabilidad',
          id_proyecto: edpPrev.id_proyecto,
          id_edp: idEdp,
          accion: 'caratula'
        }
      });

      const mailRes = await notificacionService.despacharEmailSmtp({
        para: Array.from(paraSet),
        cc: ccList,
        asunto: `[GSP REVERSA FES] EDP ${edpPrev.numero_edp} reversado a ${estadoNuevo} (${proyecto.codi_proyecto})`,
        titulo: `Estado de Pago Reversado: ${edpPrev.numero_edp}`,
        subtitulo: `Ejecutado con PIN FES por Administrador: ${authUser.nombre_usuario}`,
        contenido: `
          <p>El Estado de Pago <strong>${edpPrev.numero_edp}</strong> de la OT <strong>${proyecto.codi_proyecto}</strong> (Cliente: <strong>${proyecto.cliente_nombre}</strong>) ha sido reversado de forma controlada.</p>
          <div style="background:#fef3c7; border-left:4px solid #d97706; padding:12px; margin:14px 0; color:#78350f;">
            <strong>Transición:</strong> ${estadoAnterior} &rarr; ${estadoNuevo}<br/>
            <strong>Modo de Reversa:</strong> ${modoReversa === 'QUITAR_APROBACION_CONTA' ? 'Quitar solo aprobación de Contabilidad (conserva Firma 1)' : 'Devolver completo a BORRADOR'}<br/>
            <strong>Código FES Reversa:</strong> ${codigoFesReversa}<br/>
            <strong>Motivo:</strong> ${motivoLimpio}
          </div>
          <p>${estadoNuevo === 'BORRADOR'
            ? 'Control de Gestión puede editar líneas, fechas o jornadas del borrador (o anularlo liberando los Reports) y volver a emitirlo.'
            : 'Contabilidad puede revisar nuevamente el EDP, devolverlo a Control de Gestión o volver a aprobarlo con Firma 2 FES.'}</p>
        `,
        botonTexto: 'ABRIR CARÁTULA EDP',
        botonUrl: deepLinkUrl
      });

      if (idReversaLog) {
        await db.query(
          'UPDATE tcfg_reversa_documento_log SET notificacion_correo_ok = $1, destinatarios_correo = $2 WHERE id_reversa = $3',
          [Boolean(mailRes?.success), Array.from(paraSet).join(', '), idReversaLog]
        ).catch(() => {});
      }
    } catch (mailErr) {
      console.warn('[EDP Reversa Mail] Advertencia enviando correo:', mailErr.message);
    }

    return res.status(200).json({
      success: true,
      message: `EDP ${edpPrev.numero_edp} reversado a ${estadoNuevo} exitosamente.`,
      data: {
        id_edp: idEdp,
        numero_edp: edpPrev.numero_edp,
        estado_anterior: estadoAnterior,
        estado_nuevo: estadoNuevo,
        modo_reversa: modoReversa,
        nivel_reversa: nivelReversa,
        codigo_fes_reversa: codigoFesReversa,
        edp_flujo_v1: flujoRelacional
      }
    });
  } catch (error) {
    if (txStarted) {
      await client.query('ROLLBACK').catch(() => {});
    }
    console.error('[EDP_REVERSA] Error en reversarEdp:', error);
    return res.status(500).json({
      success: false,
      message: 'Error interno al reversar el Estado de Pago',
      error: error.message
    });
  } finally {
    client.release();
  }
};


