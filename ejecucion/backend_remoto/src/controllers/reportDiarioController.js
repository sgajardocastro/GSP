const db = require('../config/dbConfig');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const notificacionService = require('../services/notificacionService');
const { generarPdfReportDiario, esBorradorReportObsoleto } = require('../services/reportDiarioPdfService');
const { isLineaCobroUnico, calcularSubtotalLinea } = require('../utils/lineaCobroUnico');
const { conciliarEdpProyectoCanonica, calcularLiquidacionProyecto } = require('../services/motorValorizacionService');
const { formatearCondicionPagoCrm } = require('../services/edpPdfService');
const { calcularSubestadoContabilidadEdp } = require('./estadoPagoController');
const { buildStoragePath, resolveStoragePath, STORAGE_ROOT } = require('../config/storageConfig');
const { config } = require('../config/config');
const {
  getModoClasificador,
  resolverPrincipalYModalidadOT,
  registrarShadowDiff
} = require('../services/clasificadorLineasComercialesService');

function resolverUrlFotoReport(rawVal, idDocFallback) {
  const isProdEnv =
    process.env.APP_ENV === 'prod' ||
    process.env.NODE_ENV === 'production' ||
    process.env.DB_SCHEMA === 'sch_leangsp_prod' ||
    (config && config.dbSchema === 'sch_leangsp_prod');
  const envPrefix = isProdEnv ? '/lg-gsp-prod' : '/lg-gsp-dev';
  const baseOrigin = (process.env.APP_BASE_URL || 'https://servidor.leanglobal.cl').replace(/\/$/, '');

  const raw = rawVal ? String(rawVal).trim() : '';
  if (raw) {
    if (raw.startsWith('data:') || raw.startsWith('blob:')) return raw;
    let out = raw;
    if (out.startsWith('/api/')) {
      out = `${baseOrigin}${envPrefix}${out}`;
    } else if (out.startsWith('https://servidor.leanglobal.cl/api/')) {
      out = `${baseOrigin}${envPrefix}/api/${out.slice('https://servidor.leanglobal.cl/api/'.length)}`;
    } else if (out.startsWith('http://servidor.leanglobal.cl/api/')) {
      out = `${baseOrigin}${envPrefix}/api/${out.slice('http://servidor.leanglobal.cl/api/'.length)}`;
    }
    return out.replace(/\/api\/api\//g, '/api/');
  }
  if (idDocFallback && Number(idDocFallback) > 0) {
    return `${baseOrigin}${envPrefix}/api/v1/storage/view/${Number(idDocFallback)}`;
  }
  return null;
}

// SPEC-088 §6.11 (REQ-1235): Normalización y validación estricta de Folio Físico (máx. 7 caracteres)
function normalizarFolioFisico(rawVal) {
  if (rawVal === undefined) return { provided: false, valid: true, value: null };
  if (rawVal === null) return { provided: true, valid: true, value: null };
  const clean = String(rawVal).trim().toUpperCase();
  if (!clean) return { provided: true, valid: true, value: null };
  if (clean.length > 7) {
    return { provided: true, valid: false, value: clean, error: 'El Folio Físico no puede exceder los 7 caracteres.' };
  }
  return { provided: true, valid: true, value: clean };
}

function parseNumNullable(rawVal) {
  if (rawVal === undefined || rawVal === null) return null;
  const s = String(rawVal).trim();
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

// SPEC-088 §6.20 (INV-18 / SUP-20261230-02): Homologación nominal oficial a 3 partes normalizadas
function formatearNombreUsuario3Partes(nameFrst, apellidoPat, apellidoMat, fallback = '') {
  const parts = [nameFrst, apellidoPat, apellidoMat]
    .map(v => (v !== undefined && v !== null ? String(v).trim() : ''))
    .filter(Boolean);
  const joined = parts.join(' ').replace(/\s+/g, ' ').trim();
  return joined || fallback;
}

function normalizarFotosReportRow(r) {
  if (!r || typeof r !== 'object') return r;
  return {
    ...r,
    foto_tablero_inicio: resolverUrlFotoReport(r.foto_tablero_inicio, r.id_doc_foto_inicio),
    foto_tablero_termino: resolverUrlFotoReport(r.foto_tablero_termino, r.id_doc_foto_termino),
    foto_horometro: resolverUrlFotoReport(r.foto_horometro, r.id_doc_foto_termino || r.id_doc_foto_inicio),
    foto_odometro_inicio: resolverUrlFotoReport(r.foto_odometro_inicio, r.id_doc_foto_odometro_inicio),
    foto_odometro_termino: resolverUrlFotoReport(r.foto_odometro_termino, r.id_doc_foto_odometro_termino)
  };
}
const archivoModel = require('../models/archivoModel');
const slaAuditorService = require('../services/slaAuditorService');
const viajeModel = require('../models/viajeModel');
const {
  obtenerTarifasDesdeBD,
  resolverTarifaPorCotizacion,
  calcularDiferenciaHoras,
  calcularLiquidacionHorasDia,
  calcularViaticoAlimentacionDia
} = require('../services/tarifasOperadorService');

// --- REQ-1100 / SPEC-016 §19.4: RESOLUCIÓN UNIFICADA DE PISO MÍNIMO CONTRACTUAL DESDE LA COTIZACIÓN ENVIADA VIGENTE ---
function obtenerLineasOperativasVigentes(jsonField = {}) {
  const jf = typeof jsonField === 'string' ? JSON.parse(jsonField || '{}') : (jsonField || {});
  const crmV1 = jf.crm_v1 || {};
  if (Array.isArray(crmV1.lineas_operativas_vigentes) && crmV1.lineas_operativas_vigentes.length > 0) {
    return crmV1.lineas_operativas_vigentes;
  }
  const cots = Array.isArray(crmV1.cotizaciones_historicas) ? crmV1.cotizaciones_historicas : [];
  const enviadas = cots
    .filter(c => (c && Array.isArray(c.eventos_envio) && c.eventos_envio.length > 0) || Boolean(c && c.evento_envio))
    .sort((a, b) => Number(b.version || 0) - Number(a.version || 0));
  if (enviadas.length > 0 && Array.isArray(enviadas[0].lineas_snapshot) && enviadas[0].lineas_snapshot.length > 0) {
    return enviadas[0].lineas_snapshot;
  }
  if (Array.isArray(crmV1.lineas_servicio) && crmV1.lineas_servicio.length > 0) return crmV1.lineas_servicio;
  if (Array.isArray(crmV1.lineas) && crmV1.lineas.length > 0) return crmV1.lineas;
  if (Array.isArray(crmV1.snapshot_comercial?.lines) && crmV1.snapshot_comercial.lines.length > 0) return crmV1.snapshot_comercial.lines;
  return Array.isArray(jf.lineas_servicio) ? jf.lineas_servicio : (Array.isArray(jf.lineas) ? jf.lineas : []);
}

function esLineaEquipoReport(l) {
  if (!l || typeof l !== 'object') return false;
  const cat = String(l.tipo || l.categoria || '').toUpperCase();
  const sub = String(l.subcategoria || l.descripcion || l.glosa || '').toUpperCase();
  if (cat.includes('PERSONAL') || sub.includes('RIGGER')) return false;
  if (cat.includes('TRASLADO') || cat.includes('FLETE') || sub.includes('TRASLADO') || sub.includes('FLETE')) return false;
  return true;
}

function esUnidadFijaReport(l) {
  if (!l || typeof l !== 'object') return false;
  const u = String(l.unidad || l.unidad_medida || l.um || '').toUpperCase();
  if (u.includes('HORA') || u.includes('MINIMA') || u.includes('DIARI') || u === 'DIA' || u === 'DÍA' || u.includes('MES') || u.includes('SEMAN')) {
    return false;
  }
  const d = String(l.descripcion || l.glosa || l.detalle || '').toUpperCase();
  return u.includes('FIJO') || u.includes('GLOBAL') || u.includes('SUMA ALZADA') || u.includes('ALZADA') || d.includes('VALOR FIJO') || d.includes('SUMA ALZADA');
}

function esModalidadValorFijoOT(jsonField = {}, targetIdEquipo = null, equiposRel = []) {
  let legacyVal = false;
  try {
    const jf = typeof jsonField === 'string' ? JSON.parse(jsonField || '{}') : (jsonField || {});
    const lineas = obtenerLineasOperativasVigentes(jf);
    const eqIdNum = Number(targetIdEquipo || 0);

    const lineaEquipo = eqIdNum > 0
      ? lineas.find(l => l && esLineaEquipoReport(l) && (Number(l.equipo_asignado_id) === eqIdNum || Number(l.id_equipo) === eqIdNum))
      : null;

    if (lineaEquipo) {
      legacyVal = esUnidadFijaReport(lineaEquipo);
    } else {
      const lineasEquipo = lineas.filter(esLineaEquipoReport);
      if (lineasEquipo.length > 0) {
        const tieneEquipoPorHora = lineasEquipo.some(l => {
          const u = String(l.unidad || l.unidad_medida || l.um || '').toUpperCase();
          return u.includes('HORA') || u.includes('MINIMA') || u.includes('MES');
        });
        if (tieneEquipoPorHora) legacyVal = false;
        else if (lineasEquipo.some(esUnidadFijaReport)) legacyVal = true;
      }
      if (!legacyVal && lineasEquipo.length === 0) {
        const crm = jf.crm_v1 || {};
        const cotiz = crm.cotizacion || {};
        const snap = crm.snapshot_comercial || {};
        const ejec = jf.ejecucion_v1 || {};
        const serv = ejec.servicio || {};
        const crmUnidad = String(cotiz.unidad || snap.unidad || jf.unidad_cobro || serv.unidad_cobro || '').toUpperCase();
        if (crmUnidad.includes('FIJO') || crmUnidad.includes('GLOBAL') || crmUnidad.includes('SUMA ALZADA')) {
          legacyVal = true;
        }
      }
    }

    const modo = getModoClasificador();
    const ssot = resolverPrincipalYModalidadOT(jf, targetIdEquipo, equiposRel);
    if (modo === 'SHADOW') {
      registrarShadowDiff('reportDiario.esModalidadValorFijoOT', targetIdEquipo || 'OT', { legacyVal }, { ssotVal: ssot.esValorFijo });
      return legacyVal;
    }
    if (modo === 'ACTIVE') return ssot.esValorFijo;
  } catch (e) {
    console.warn('[SPEC-088] Error en esModalidadValorFijoOT:', e.message);
  }
  return legacyVal;
}

function resolverModalidadCobroOT(jsonField = {}, targetIdEquipo = null, equiposRel = []) {
  let legacyMod = 'HRS_DIA';
  try {
    const jf = typeof jsonField === 'string' ? JSON.parse(jsonField || '{}') : (jsonField || {});
    const modo = getModoClasificador();
    const ssot = resolverPrincipalYModalidadOT(jf, targetIdEquipo, equiposRel);
    if (modo === 'ACTIVE') return ssot.modalidadCobro;

    if (esModalidadValorFijoOT(jf, targetIdEquipo, equiposRel)) {
      legacyMod = 'VALOR_FIJO';
    } else {
      const lineas = obtenerLineasOperativasVigentes(jf);
      const eqIdNum = Number(targetIdEquipo || 0);
      const lineaEquipo = eqIdNum > 0
        ? lineas.find(l => l && (Number(l.equipo_asignado_id) === eqIdNum || Number(l.id_equipo) === eqIdNum))
        : null;
      const esUnidadMensual = lineaEquipo
        ? String(lineaEquipo?.unidad || '').toUpperCase().includes('MES')
        : lineas.some(l => String(l?.unidad || '').toUpperCase().includes('MES'));
      if (esUnidadMensual) legacyMod = 'HRS_MES';
    }
    if (modo === 'SHADOW') {
      registrarShadowDiff('reportDiario.resolverModalidadCobroOT', targetIdEquipo || 'OT', { legacyMod }, { ssotMod: ssot.modalidadCobro });
    }
  } catch (e) {
    console.warn('[SPEC-088] Error en resolverModalidadCobroOT:', e.message);
  }
  return legacyMod;
}

function resolverPisoMinimoContractualOT(jsonField = {}, targetIdEquipo = null, equiposRel = []) {
  let legacyPiso = 8.0;
  try {
    const jf = typeof jsonField === 'string' ? JSON.parse(jsonField || '{}') : (jsonField || {});
    const modo = getModoClasificador();
    const ssot = resolverPrincipalYModalidadOT(jf, targetIdEquipo, equiposRel);
    if (modo === 'ACTIVE') return ssot.horasMinimas;

    if (esModalidadValorFijoOT(jf, targetIdEquipo, equiposRel)) {
      legacyPiso = 0.0;
    } else {
      const lineas = obtenerLineasOperativasVigentes(jf);
      const eqIdNum = Number(targetIdEquipo || 0);
      let lineaEquipo = eqIdNum > 0
        ? lineas.find(l => l && (Number(l.equipo_asignado_id) === eqIdNum || Number(l.id_equipo) === eqIdNum))
        : null;
      if (!lineaEquipo) {
        lineaEquipo = lineas.find(l => {
          if (!l) return false;
          const t = String(l.tipo || '').toUpperCase();
          return (t.includes('GRUA') || t.includes('GRÚA') || t.includes('CAMION') || t.includes('CAMIÓN') || t.includes('MAQUINARIA'));
        });
      }
      if (!lineaEquipo) {
        lineaEquipo = lineas.find(l => l && (Number(l.pisoMinimo || l.cantidad_horas || 0) > 0 || String(l.unidad || '').toUpperCase().includes('MES')));
      }
      const esUnidadMensual = lineaEquipo
        ? String(lineaEquipo?.unidad || '').toUpperCase().includes('MES')
        : lineas.some(l => String(l?.unidad || '').toUpperCase().includes('MES'));
      if (esUnidadMensual) {
        legacyPiso = 0.0;
      } else if (lineaEquipo && lineaEquipo.pisoMinimo !== undefined && lineaEquipo.pisoMinimo !== null && Number(lineaEquipo.pisoMinimo) >= 0 && Number(lineaEquipo.pisoMinimo) <= 24) {
        legacyPiso = Number(lineaEquipo.pisoMinimo);
      } else if (lineaEquipo && lineaEquipo.cantidad_horas && Number(lineaEquipo.cantidad_horas) > 0 && Number(lineaEquipo.cantidad_horas) <= 24) {
        legacyPiso = Number(lineaEquipo.cantidad_horas);
      } else if (jf.ejecucion_v1?.servicio?.horas_minimas !== undefined && jf.ejecucion_v1?.servicio?.horas_minimas !== null && Number(jf.ejecucion_v1.servicio.horas_minimas) >= 0) {
        legacyPiso = Number(jf.ejecucion_v1.servicio.horas_minimas);
      } else if (jf.horas_minimas !== undefined && jf.horas_minimas !== null && Number(jf.horas_minimas) >= 0) {
        legacyPiso = Number(jf.horas_minimas);
      }
    }
    if (modo === 'SHADOW') {
      registrarShadowDiff('reportDiario.resolverPisoMinimoContractualOT', targetIdEquipo || 'OT', { legacyPiso }, { ssotPiso: ssot.horasMinimas });
    }
  } catch (e) {
    console.warn('[REQ-1100] Error en resolverPisoMinimoContractualOT:', e.message);
  }
  return legacyPiso;
}

async function cargarEquiposRelacionalesOT(dbConn, idProyecto) {
  if (!dbConn || !idProyecto) return [];
  try {
    const res = await dbConn.query(
      `SELECT re.*, e.tipo_equipo, e.modelo
       FROM tpry_rel_equipo re
       LEFT JOIN tequ_equipo e ON re.id_equipo = e.id_equipo
       WHERE re.id_proyecto = $1 AND COALESCE(re.estado_real, 'PROGRAMADO') != 'CANCELADO'
       ORDER BY CASE WHEN COALESCE(re.estado_real, 'PROGRAMADO') = 'REEMPLAZADO' THEN 1 ELSE 0 END, re.id_rel_equipo DESC`,
      [idProyecto]
    );
    return res.rows || [];
  } catch (_) {
    return [];
  }
}

// --- SPEC-106 / REQ-1081: LIQUIDACIÓN DIARIA DE PERSONAL Y VIÁTICOS EN EL REPORT DIARIO ---
function construirLiquidacionPersonalDiaReport({
  rep = {},
  proyectoJson = {},
  viajesProyecto = [],
  catalogoTarifas = []
}) {
  const jf = typeof proyectoJson === 'string' ? JSON.parse(proyectoJson || '{}') : (proyectoJson || {});
  const crmV1 = jf.crm_v1 || {};
  const ejecV1 = jf.ejecucion_v1 || {};

  const distanciaKm = parseFloat(
    crmV1.distancia_km ??
    crmV1.snapshot_comercial?.distancia_km ??
    ejecV1.servicio?.distancia_km ??
    jf.distancia_km ??
    0
  ) || 0;

  const regimenExplicito = String(
    ejecV1.regimen_operacional ||
    crmV1.regimen_operacional ||
    crmV1.tipo_contexto ||
    jf.tipo_contexto ||
    ''
  ).toUpperCase();
  const regimen = (regimenExplicito === 'RURAL' || regimenExplicito === 'URBANO')
    ? regimenExplicito
    : (distanciaKm > 30 ? 'RURAL' : 'URBANO');

  const lineasComerciales = crmV1.lineas_operativas_vigentes || crmV1.lineas_servicio || jf.snapshot_comercial?.lines || jf.lineas_servicio || [];
  const eqRelParaTarifa = Array.isArray(rep.equipos_relacionales) ? rep.equipos_relacionales : [];
  const resComTarifa = rep.id_equipo
    ? resolverPrincipalYModalidadOT(jf, rep.id_equipo, eqRelParaTarifa)
    : null;
  const lineasParaTarifa = resComTarifa?.lineaPrincipal ? [resComTarifa.lineaPrincipal] : lineasComerciales;
  const infoTarifa = resolverTarifaPorCotizacion(
    lineasParaTarifa,
    {
      tipo_equipo: rep.equipo_tipo || 'Grúa',
      equipo_modelo: rep.equipo_modelo || '',
      capacidad_maxima: rep.equipo_capacidad || 0
    },
    catalogoTarifas
  );

  const fmtHHMM = (ts) => {
    if (!ts) return null;
    if (typeof ts === 'string' && /^\d{2}:\d{2}$/.test(ts.trim())) return ts.trim();
    try {
      const d = new Date(ts);
      if (!isNaN(d.getTime())) {
        return d.toLocaleTimeString('es-CL', { timeZone: 'America/Santiago', hour: '2-digit', minute: '2-digit', hour12: false });
      }
    } catch (_) {}
    return null;
  };
  const fmtYYYYMMDD = (ts) => {
    if (!ts) return '';
    if (typeof ts === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(ts.trim())) return ts.trim();
    try {
      const d = new Date(ts);
      if (!isNaN(d.getTime())) {
        return d.toLocaleDateString('en-CA', { timeZone: 'America/Santiago' });
      }
    } catch (_) {}
    return String(ts).slice(0, 10);
  };

  const fechaStr = rep.fecha_reporte_fmt || fmtYYYYMMDD(rep.fecha_reporte);
  const viajesNorm = (viajesProyecto || []).map(v => ({
    ...v,
    fecha_viaje_fmt: v.fecha_viaje_fmt || fmtYYYYMMDD(v.fecha_salida_patio || v.fecha_llegada_faena || v.fecha_salida_faena || v.fecha_llegada_patio || v.fecha_programada || v.fecha_registro),
    hora_salida_patio: v.hora_salida_patio || fmtHHMM(v.fecha_salida_patio),
    hora_llegada_faena: v.hora_llegada_faena || fmtHHMM(v.fecha_llegada_faena),
    hora_salida_faena: v.hora_salida_faena || fmtHHMM(v.fecha_salida_faena),
    hora_llegada_patio: v.hora_llegada_patio || fmtHHMM(v.fecha_llegada_patio)
  }));
  const viajesDia = viajesNorm.filter(v => {
    if (v.fecha_viaje_fmt !== fechaStr) return false;
    if (rep.id_equipo && v.id_equipo && Number(v.id_equipo) !== Number(rep.id_equipo)) return false;
    return true;
  });

  const ida = viajesDia.find(v => v.hora_salida_patio) || viajesDia.find(v => v.tipo_trayecto === 'IDA' || v.tipo_trayecto === 'IDA_Y_VUELTA') || viajesDia[0] || null;
  const ret = [...viajesDia].reverse().find(v => v.hora_llegada_patio) || [...viajesDia].reverse().find(v => v.tipo_trayecto === 'RETORNO' || v.tipo_trayecto === 'IDA_Y_VUELTA') || null;

  const valAj = rep.ajustes_analista?.valores_ajustados || {};
  const horaInicio = valAj.hora_inicio || rep.hora_inicio || fmtHHMM(rep.fecha_inicio_servicio) || '08:00';
  const horaTermino = valAj.hora_termino || rep.hora_termino || fmtHHMM(rep.fecha_termino_servicio) || '18:00';
  const horaSalida = ida?.hora_salida_patio || rep.hora_salida_patio || horaInicio;
  const horaLlegada = ida?.hora_llegada_faena || horaInicio;
  const horaRetorno = ret?.hora_llegada_patio || rep.hora_llegada_patio || horaTermino;

  let condicionDia = 'IDA_Y_REGRESO';
  if (ida?.hora_salida_patio && ret?.hora_llegada_patio) {
    condicionDia = 'IDA_Y_REGRESO';
  } else if (ida?.hora_salida_patio && !ret?.hora_llegada_patio) {
    condicionDia = 'SALIDA_OBRA';
  } else if (!ida?.hora_salida_patio && ret?.hora_llegada_patio) {
    condicionDia = 'RETORNO_PLANTA';
  } else if (regimen === 'RURAL' && Number(rep.dia_correlativo || 1) > 1) {
    condicionDia = 'PERMANENCIA_OBRA';
  }

  // RESOLUCIÓN DE FONDO (CERO PARCHES): Preservar estrictamente 0 colación si fue definido así
  const colacionHoras = (valAj.horas_colacion !== undefined && valAj.horas_colacion !== null && !isNaN(Number(valAj.horas_colacion)))
    ? Number(valAj.horas_colacion)
    : (rep.horas_colacion !== undefined && rep.horas_colacion !== null && !isNaN(Number(rep.horas_colacion))
        ? Number(rep.horas_colacion)
        : 0.0);
  const colacionMin = Math.round(colacionHoras * 60);
  const horasMinimas = Number(rep.horas_minimas || 8.0);
  const horasRealesReport = Number(valAj.horas_operadas ?? rep.horas_operadas ?? 0);

  const liqCalc = calcularLiquidacionHorasDia({
    hora_salida: horaSalida,
    hora_llegada: horaLlegada,
    hora_inicio: horaInicio,
    hora_termino: horaTermino,
    hora_retorno: horaRetorno,
    colacion_minutos: colacionMin,
    horas_reales_report: horasRealesReport,
    regimen,
    horas_minimas: horasMinimas
  });

  const viatCalc = calcularViaticoAlimentacionDia({
    condicion_dia: condicionDia,
    hora_salida: horaSalida,
    hora_llegada: horaLlegada,
    hora_inicio: horaInicio,
    hora_termino: horaTermino,
    hora_retorno: horaRetorno,
    colacion_minutos: colacionMin,
    horas_reales_fallback: horasRealesReport
  });

  const etiquetasCondicion = {
    IDA_Y_REGRESO: 'Ida y Regreso en el Día',
    SALIDA_OBRA: 'Salida a Obra (Queda en Faena)',
    PERMANENCIA_OBRA: 'Permanencia en Obra',
    RETORNO_PLANTA: 'Retorno desde Obra a Planta'
  };

  const prevLiq = rep.ajustes_analista?.liquidacion_personal_dia || null;

  // RESOLUCIÓN DE FONDO (SPEC-088 INV-18): Las columnas relacionales son la ÚNICA fuente de verdad (SSOT)
  const operadorIdRel = rep.id_user_operador !== undefined && rep.id_user_operador !== null
    ? (isNaN(Number(rep.id_user_operador)) ? rep.id_user_operador : Number(rep.id_user_operador))
    : null;
  const operadorNomRel = operadorIdRel
    ? (rep.operador_nombre || formatearNombreUsuario3Partes(rep.op_nombre, rep.op_apellido, rep.op_apellido_mat, 'Operador'))
    : null;

  const riggerId = rep.id_user_rigger !== undefined && rep.id_user_rigger !== null
    ? rep.id_user_rigger
    : (rep.rigger_asignado_id || null);
  const riggerNom = riggerId
    ? (rep.rigger_nombre || formatearNombreUsuario3Partes(rep.rig_nombre, rep.rig_apellido, rep.rig_apellido_mat, 'Rigger'))
    : null;

  const tieneRigger = Boolean(riggerId);

  const tarifaSugerida = Number(infoTarifa.valor_hora || 5000);
  const horasFaenaSugeridas = Number(liqCalc.horas_faena_pagar || 0);
  const horasFleteSugeridas = Number(liqCalc.horas_flete_pagar || 0);
  const horasTotalesSugeridas = Number(liqCalc.horas_totales_pagar || 0);
  const viaticoSugerido = Number(viatCalc.monto_viatico || 0);

  const horasFaenaPagar = prevLiq?.horas_faena_pagar !== undefined ? Number(prevLiq.horas_faena_pagar) : horasFaenaSugeridas;
  const horasFletePagar = prevLiq?.horas_flete_pagar !== undefined ? Number(prevLiq.horas_flete_pagar) : horasFleteSugeridas;
  const horasDoblesOperador = prevLiq?.horas_dobles_operador !== undefined && prevLiq?.horas_dobles_operador !== null
    ? Math.max(0, Number(prevLiq.horas_dobles_operador))
    : 0;
  const horasTotalesPagar = prevLiq?.horas_totales_pagar !== undefined
    ? Number(prevLiq.horas_totales_pagar)
    : Number((horasFaenaPagar + horasFletePagar).toFixed(2));
  const precioUnitario = prevLiq?.precio_unitario !== undefined ? Number(prevLiq.precio_unitario) : tarifaSugerida;
  const montoTotalHoraOperador = Math.round(horasTotalesPagar * precioUnitario);

  const montoViaticoOperador = prevLiq?.monto_viatico_operador !== undefined
    ? Number(prevLiq.monto_viatico_operador)
    : viaticoSugerido;
  const horasTotalesRigger = tieneRigger
    ? (prevLiq?.horas_totales_rigger !== undefined ? Number(prevLiq.horas_totales_rigger) : horasTotalesPagar)
    : 0;
  const viaticoRiggerModificado = Boolean(prevLiq?.viatico_rigger_modificado);
  const montoViaticoRigger = tieneRigger
    ? (viaticoRiggerModificado && prevLiq?.monto_viatico_rigger !== undefined
        ? Number(prevLiq.monto_viatico_rigger)
        : viaticoSugerido)
    : 0;

  const tarifaModificada = Boolean(prevLiq?.tarifa_modificada || Math.abs(precioUnitario - tarifaSugerida) > 1);
  const horasModificadas = Boolean(prevLiq?.horas_modificadas || Math.abs(horasTotalesPagar - horasTotalesSugeridas) > 0.05);
  const viaticoModificado = Boolean(
    prevLiq?.viatico_modificado ||
    Math.abs(montoViaticoOperador - viaticoSugerido) > 1 ||
    (tieneRigger && Math.abs(montoViaticoRigger - viaticoSugerido) > 1)
  );

  return {
    regimen,
    distancia_km: distanciaKm,
    glosa_comercial: infoTarifa.glosa_comercial || 'Según Cotización',
    toneladas_comercial: infoTarifa.toneladas_comercial || 0,
    hora_salida: prevLiq?.hora_salida || horaSalida,
    hora_llegada: prevLiq?.hora_llegada || horaLlegada,
    hora_inicio: horaInicio,
    hora_termino: horaTermino,
    hora_retorno: prevLiq?.hora_retorno || horaRetorno,
    colacion_horas: colacionHoras,
    condicion_dia: prevLiq?.condicion_dia || viatCalc.condicion_dia,
    condicion_label: etiquetasCondicion[prevLiq?.condicion_dia || viatCalc.condicion_dia] || 'Jornada Diaria',
    desde_viatico: viatCalc.desde,
    hasta_viatico: viatCalc.hasta,
    horas_efectivas_viatico: viatCalc.horas_efectivas,
    horas_redondeadas_viatico: viatCalc.horas_redondeadas,
    // Sugeridos por sistema
    horas_faena_sugeridas: horasFaenaSugeridas,
    horas_flete_sugeridas: horasFleteSugeridas,
    horas_totales_sugeridas: horasTotalesSugeridas,
    tarifa_sugerida: tarifaSugerida,
    viatico_sugerido: viaticoSugerido,
    // Aplicados / Validados para Operador (SSOT Relacional)
    id_user_operador: operadorIdRel,
    operador_nombre: operadorNomRel,
    horas_faena_pagar: horasFaenaPagar,
    horas_flete_pagar: horasFletePagar,
    horas_dobles_operador: horasDoblesOperador,
    horas_totales_pagar: horasTotalesPagar,
    precio_unitario: precioUnitario,
    monto_faena_total: Math.round(horasFaenaPagar * precioUnitario),
    monto_flete_total: Math.round(horasFletePagar * precioUnitario),
    monto_dobles_total: Math.round(horasDoblesOperador * precioUnitario),
    monto_total_hora_operador: montoTotalHoraOperador,
    monto_viatico_operador: montoViaticoOperador,
    total_dia_operador: montoTotalHoraOperador + montoViaticoOperador,
    // Aplicados / Validados para Rigger
    tiene_rigger: tieneRigger,
    id_user_rigger: riggerId ? (isNaN(Number(riggerId)) ? riggerId : Number(riggerId)) : null,
    rigger_nombre: riggerNom,
    horas_totales_rigger: horasTotalesRigger,
    monto_viatico_rigger: montoViaticoRigger,
    monto_viatico_sugerido_rigger: tieneRigger ? viaticoSugerido : 0,
    viatico_rigger_modificado: viaticoRiggerModificado,
    // Estado y Auditoría
    tarifa_modificada: tarifaModificada,
    horas_modificadas: horasModificadas,
    viatico_modificado: viaticoModificado,
    validado_rrhh: Boolean(prevLiq?.validado_rrhh || rep.estado_reporte === 'VALIDADO_ANALISTA'),
    modificado_por: prevLiq?.modificado_por || null,
    fecha_validacion_rrhh: prevLiq?.fecha_validacion_rrhh || rep.fecha_validacion || null
  };
}

// --- SPEC 63 / REQ-042: CÓMPUTO DETERMINISTA DE CUOTA Y DÍAS HÁBILES ---
function calcularCupoDiasHabiles(proyecto, maxDiaHistorico = 0) {
  if (!proyecto) return Math.max(1, maxDiaHistorico);
  const jf = proyecto.json_field || {};
  const ejec = jf.ejecucion_v1 || {};
  const crm = jf.crm_v1 || {};
  
  const diasPlanDiario = Array.isArray(ejec.plan_diario) ? ejec.plan_diario.length : 0;

  const lines = crm.lineas_servicio || jf.lineas_servicio || [];
  const lineWithDates = lines.find(l => l.fecha_plan_ini && l.fecha_plan_fin);
  const fechaIni = ejec.fecha_salida_plan || proyecto.fecha_plan_ini || lineWithDates?.fecha_plan_ini || crm.fecha_hora_inicio;
  const fechaFin = ejec.fecha_fin_plan || proyecto.fecha_plan_fin || lineWithDates?.fecha_plan_fin || crm.fecha_hora_termino;

  let diasPorRango = 0;
  if (fechaIni && fechaFin) {
    const sIni = String(fechaIni).split('T')[0];
    const sFin = String(fechaFin).split('T')[0];
    const dIni = new Date(sIni + 'T00:00:00');
    const dFin = new Date(sFin + 'T00:00:00');
    if (!isNaN(dIni.getTime()) && !isNaN(dFin.getTime()) && dFin >= dIni) {
      const diffCal = Math.round((dFin - dIni) / 86400000) + 1;
      diasPorRango = Math.max(1, diffCal);
    }
  }

  let totalDias = Math.max(1, diasPlanDiario, diasPorRango, Number(proyecto.duracion_plan || 0));
  for (const l of lines) {
    const d = Number(l.cantidad_dias || l.duracion_dias || l.dias || 0);
    const m = Number(l.cantidad_meses || 0) * 30;
    let dPlanLinea = 0;
    if (l.fecha_plan_ini && l.fecha_plan_fin) {
      const d1 = new Date(String(l.fecha_plan_ini).split('T')[0] + 'T00:00:00');
      const d2 = new Date(String(l.fecha_plan_fin).split('T')[0] + 'T00:00:00');
      if (!isNaN(d1.getTime()) && !isNaN(d2.getTime()) && d2 >= d1) {
        dPlanLinea = Math.round((d2 - d1) / 86400000) + 1;
      }
    }
    totalDias = Math.max(totalDias, d, m, dPlanLinea);
  }
  return Math.max(1, totalDias, maxDiaHistorico);
}

async function getReportesConsumidosOT(id_proyecto, dbClient) {
  const q = `
    SELECT COUNT(*) AS total
    FROM tedp_reporte_avance
    WHERE id_proyecto = $1
      AND estado_reporte != 'JORNADA_EN_CURSO'
      AND COALESCE(estado_reporte, '') != 'ANULADO'
      AND (token_report IS NULL OR token_report NOT LIKE 'FLT-%')
  `;
  const res = await dbClient.query(q, [id_proyecto]);
  return parseInt(res.rows[0]?.total || '0', 10);
}

// --- SPEC-088 / REQ-1060 / REQ-1203: IDENTIDAD CANÓNICA, ROLLOVER 12H Y SINCRONIZACIÓN ITS ---
// Fecha local operativa (America/Santiago) en formato YYYY-MM-DD (INV-7)
function fechaHoyChile() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Santiago' });
}

function construirFolioReportCanonico(codiProyecto, idProyecto, diaCorrelativo, ordenTramo = null, totalTramosDia = 1) {
  const base = `REP-${codiProyecto || ('OT-' + idProyecto)}-D${diaCorrelativo || 1}`;
  if (Number(totalTramosDia) > 1 && Number(ordenTramo) >= 1) {
    return `${base}-T${Number(ordenTramo)}`;
  }
  return base;
}

function asignarFoliosConTramosIntradia(rows = []) {
  if (!Array.isArray(rows) || rows.length === 0) return rows;
  const grupos = new Map();
  for (const r of rows) {
    if (!r || String(r.estado_reporte || '').toUpperCase() === 'ANULADO') continue;
    const fIso = r.fecha_reporte_iso || normalizarFechaIso(r.fecha_reporte) || '';
    if (!fIso) continue;
    const key = `${r.id_proyecto || 0}::${fIso}`;
    if (!grupos.has(key)) grupos.set(key, []);
    grupos.get(key).push(r);
  }
  for (const arr of grupos.values()) {
    arr.sort((a, b) => {
      const ta = a.fecha_inicio_servicio ? new Date(a.fecha_inicio_servicio).getTime() : 0;
      const tb = b.fecha_inicio_servicio ? new Date(b.fecha_inicio_servicio).getTime() : 0;
      if (ta !== tb) return ta - tb;
      return Number(a.id_reporte_avance || 0) - Number(b.id_reporte_avance || 0);
    });
    const total = arr.length;
    arr.forEach((r, idx) => {
      const ord = idx + 1;
      r.orden_tramo_dia = ord;
      r.total_tramos_dia = total;
      r.folio_report = construirFolioReportCanonico(r.codi_proyecto, r.id_proyecto, r.dia_correlativo, ord, total);
    });
  }
  return rows;
}

/**
 * SPEC-088 §6.17 (SUP-20261223-02 / REQ-1273): Renumeración cronológica segura 1..N por (id_proyecto, COALESCE(id_equipo, 0)).
 * Inmutabilidad Contable: jamás modifica dia_correlativo ni id_doc_pdf de reports asociados a un EDP no anulado.
 */
async function reenumerarCronologicoProyectoEquipo(dbConn, { id_proyecto, id_equipo = null, codi_proyecto = null } = {}) {
  if (!id_proyecto) return { updated: [], skipped_edp_locked: 0 };
  const ownClient = typeof dbConn.release !== 'function';
  const client = ownClient ? await dbConn.connect() : dbConn;
  try {
    if (ownClient) await client.query('BEGIN');

    let codi = codi_proyecto;
    if (!codi) {
      const pRes = await client.query('SELECT codi_proyecto FROM tpry_proyecto WHERE id_proyecto = $1', [id_proyecto]);
      codi = pRes.rows[0]?.codi_proyecto || `OT-${id_proyecto}`;
    }

    const rowsRes = await client.query(
      `SELECT r.id_reporte_avance,
              COALESCE(r.id_equipo, 0) AS eq_key,
              r.dia_correlativo,
              to_char(r.fecha_reporte::date, 'YYYY-MM-DD') AS fecha_iso,
              (
                r.id_edp IS NOT NULL
                OR EXISTS (
                  SELECT 1
                  FROM tedp_estado_pago_reporte epr
                  JOIN tedp_estado_pago ep ON ep.id_edp = epr.id_edp
                  WHERE epr.id_reporte_avance = r.id_reporte_avance
                    AND COALESCE(ep.estado_edp, '') <> 'ANULADO'
                )
              ) AS bloqueado_edp
       FROM tedp_reporte_avance r
       WHERE r.id_proyecto = $1
         AND ($2::int IS NULL OR COALESCE(r.id_equipo, 0) = COALESCE($2::int, 0))
         AND COALESCE(r.estado_reporte, '') <> 'ANULADO'
         AND (r.token_report IS NULL OR r.token_report NOT LIKE 'FLT-%')
       ORDER BY COALESCE(r.id_equipo, 0) ASC, r.fecha_reporte::date ASC, r.id_reporte_avance ASC
       FOR UPDATE OF r`,
      [id_proyecto, id_equipo !== undefined && id_equipo !== null ? Number(id_equipo) : null]
    );

    const porEquipo = new Map();
    for (const r of rowsRes.rows) {
      const k = Number(r.eq_key || 0);
      if (!porEquipo.has(k)) porEquipo.set(k, []);
      porEquipo.get(k).push(r);
    }

    const cambios = [];
    let skippedEdp = 0;

    for (const lista of porEquipo.values()) {
      const ocupadosEdp = new Set();
      for (const r of lista) {
        if (r.bloqueado_edp) {
          skippedEdp++;
          ocupadosEdp.add(Number(r.dia_correlativo));
        }
      }

      let cursor = 1;
      for (const r of lista) {
        if (r.bloqueado_edp) continue;
        while (ocupadosEdp.has(cursor)) cursor++;
        const nuevoDia = cursor;
        cursor++;
        if (Number(r.dia_correlativo) !== nuevoDia) {
          cambios.push({
            id_reporte_avance: Number(r.id_reporte_avance),
            dia_anterior: Number(r.dia_correlativo),
            nuevo_correlativo: nuevoDia,
            fecha_reporte_iso: r.fecha_iso
          });
        }
      }
    }

    if (cambios.length > 0) {
      const idsCambios = cambios.map(c => c.id_reporte_avance);
      await client.query(
        `UPDATE tedp_reporte_avance
         SET dia_correlativo = -id_reporte_avance
         WHERE id_reporte_avance = ANY($1::bigint[])`,
        [idsCambios]
      );

      for (const c of cambios) {
        await client.query(
          `UPDATE tedp_reporte_avance
           SET dia_correlativo = $1,
               id_doc_pdf = NULL
           WHERE id_reporte_avance = $2`,
          [c.nuevo_correlativo, c.id_reporte_avance]
        );
        const folioRen = construirFolioReportCanonico(codi, id_proyecto, c.nuevo_correlativo);
        await client.query(
          `UPDATE tits_jornada_detalle jd
           SET fecha = $1::date,
               numero_report = $2
           FROM tits_informe_termino i
           WHERE jd.id_its = i.id_its
             AND i.id_proyecto = $3
             AND UPPER(COALESCE(i.estado_its, 'BORRADOR')) NOT IN ('CONCLUIDO', 'APROBADO', 'RECIBIDO_CONTABILIDAD')
             AND jd.id_reporte_avance = $4`,
          [c.fecha_reporte_iso, folioRen, id_proyecto, c.id_reporte_avance]
        );
      }
    }

    if (ownClient) await client.query('COMMIT');
    return { updated: cambios, skipped_edp_locked: skippedEdp };
  } catch (err) {
    if (ownClient) await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    if (ownClient) client.release();
  }
}

function normalizarFechaIso(val) {
  if (!val) return '';
  if (typeof val === 'string') {
    const m = val.trim().match(/^(\d{4}-\d{2}-\d{2})/);
    if (m) return m[1];
  }
  try {
    const d = val instanceof Date ? val : new Date(val);
    if (!isNaN(d.getTime())) {
      if (d.getUTCHours() === 0 && d.getUTCMinutes() === 0 && d.getUTCSeconds() === 0) {
        return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
      }
      return d.toLocaleDateString('en-CA', { timeZone: 'America/Santiago' });
    }
  } catch (_) {}
  return '';
}

function sumarDiasIso(fechaIso, dias = 1) {
  const [y, m, d] = String(fechaIso).slice(0, 10).split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  dt.setUTCDate(dt.getUTCDate() + dias);
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

function construirTimestampsJornada(fechaBase, horaInicio, horaTermino) {
  const fBase = String(fechaBase).slice(0, 10);
  const hIni = horaInicio ? String(horaInicio).trim().slice(0, 5) : null;
  const hFin = horaTermino ? String(horaTermino).trim().slice(0, 5) : null;
  const tsIni = hIni ? `${fBase} ${hIni}:00` : null;
  let tsFin = null;
  let cruzaMedianoche = false;
  if (hFin) {
    let fFin = fBase;
    if (hIni && /^\d{2}:\d{2}$/.test(hIni) && /^\d{2}:\d{2}$/.test(hFin)) {
      const [ih, im] = hIni.split(':').map(Number);
      const [fh, fm] = hFin.split(':').map(Number);
      if ((fh * 60 + fm) < (ih * 60 + im)) {
        fFin = sumarDiasIso(fBase, 1);
        cruzaMedianoche = true;
      }
    }
    tsFin = `${fFin} ${hFin}:00`;
  }
  return { fecha_inicio_servicio: tsIni, fecha_termino_servicio: tsFin, cruza_medianoche: cruzaMedianoche };
}

function _buildConceptoCostoConAudit(conceptoActual, fallbackText, auditUpdates = {}) {
  let base = String(conceptoActual || fallbackText || '').trim();
  let auditObj = {};
  const m = base.match(/<!--AUDIT:(.*?)-->/);
  if (m && m[1]) {
    try { auditObj = JSON.parse(m[1]); } catch (_) {}
    base = base.replace(/\s*<!--AUDIT:.*?-->/g, '').trim();
  }
  const nextAudit = { ...auditObj, ...auditUpdates };
  return `${base || fallbackText} <!--AUDIT:${JSON.stringify(nextAudit)}-->`;
}

function _extraerAuditCosto(conceptoActual) {
  if (!conceptoActual || typeof conceptoActual !== 'string') return {};
  const m = conceptoActual.match(/<!--AUDIT:(.*?)-->/);
  if (!m || !m[1]) return {};
  try { return JSON.parse(m[1]); } catch (_) { return {}; }
}

function _buildGlosaViaticoDetallada(liq, fallback = 'Viático Alimentación') {
  const cond = String(liq?.condicion_label || '').trim();
  const desde = String(liq?.desde_viatico || liq?.hora_inicio || '').trim();
  const hasta = String(liq?.hasta_viatico || liq?.hora_termino || '').trim();
  const col = liq?.colacion_horas !== undefined && liq?.colacion_horas !== null ? Number(liq.colacion_horas) : 1;
  const hrsEf = liq?.horas_redondeadas_viatico !== undefined && liq?.horas_redondeadas_viatico !== null
    ? Number(liq.horas_redondeadas_viatico)
    : Number(liq?.horas_efectivas_viatico || 0);
  if (cond && desde && hasta) {
    return `${cond} (${desde} a ${hasta}, Col: ${col}h -> ${hrsEf}h ef.)`;
  }
  return cond || fallback;
}

function _normalizarBaseGlosaViatico(conceptoActual, glosaDetallada) {
  const raw = String(conceptoActual || '').trim();
  const sinAudit = raw.replace(/\s*<!--AUDIT:.*?-->/g, '').trim();
  if (!sinAudit || /^vi[aá]tico\s+alimentaci[oó]n(\s+rigger)?$/i.test(sinAudit)) {
    const auditMatch = raw.match(/<!--AUDIT:.*?-->/);
    return auditMatch ? `${glosaDetallada} ${auditMatch[0]}` : glosaDetallada;
  }
  return conceptoActual;
}

/**
 * Sincroniza liquidación RRHH del Report Diario hacia el ITS abierto de la OT (SPEC-088 INV-14 / REQ-1203)
 */
async function sincronizarLiquidacionReportEnIts(dbClient, {
  id_proyecto,
  fecha_reporte,
  id_reporte_avance = null,
  liqFinal,
  nombreValidador = 'Control de Gestión',
  repMeta = {},
  prevOperador = null,
  prevRigger = null
}) {
  if (!id_proyecto || !liqFinal) return { synced: false, reason: 'PARAMETROS_INCOMPLETOS' };

  const itsRes = await dbClient.query(
    `SELECT id_its, estado_its, total_ingresos_facturables
     FROM tits_informe_termino
     WHERE id_proyecto = $1
       AND UPPER(COALESCE(estado_its, 'BORRADOR')) NOT IN ('CONCLUIDO', 'APROBADO', 'RECIBIDO_CONTABILIDAD')
     ORDER BY id_its DESC
     LIMIT 1`,
    [id_proyecto]
  );
  if (itsRes.rows.length === 0) return { synced: false, reason: 'SIN_ITS_ABIERTO' };

  const its = itsRes.rows[0];
  const estadoIts = String(its.estado_its || '').toUpperCase();

  const fechaStr = normalizarFechaIso(fecha_reporte);
  if (!fechaStr) return { synced: false, reason: 'SIN_FECHA' };

  const costosRes = await dbClient.query(
    `SELECT id_costo_item, categoria, fecha, id_personal, nombre_personal, concepto_detalle,
            cantidad_unidades, precio_unitario, monto_total
     FROM tits_costo_operacional
     WHERE id_its = $1
     ORDER BY id_costo_item ASC`,
    [its.id_its]
  );

  const allRows = costosRes.rows || [];
  let updatedRows = 0;

  const coincidePersona = (row, idPers, nomPers, rolEsperado = null) => {
    const audit = _extraerAuditCosto(row.concepto_detalle);
    const rolAudit = String(audit.rol_personal || '').toUpperCase();
    if (rolEsperado && rolAudit && rolAudit !== rolEsperado.toUpperCase()) return false;
    if (rolEsperado === 'OPERADOR' && rolAudit === 'RIGGER') return false;
    if (idPers && row.id_personal && Number(row.id_personal) === Number(idPers)) return true;
    const n1 = String(row.nombre_personal || '').trim().toUpperCase();
    const n2 = String(nomPers || '').trim().toUpperCase();
    if (n1 && n2 && n1 === n2) return true;
    return false;
  };

  const rowsFecha = allRows.filter(r => normalizarFechaIso(r.fecha) === fechaStr);

  // 1. Operador: COSTO_HORA_OPERADOR (incluye fallback al operador previo si fue corregido en RRHH/PMO)
  let opHoraRows = rowsFecha.filter(r =>
    String(r.categoria || '').toUpperCase() === 'COSTO_HORA_OPERADOR' &&
    coincidePersona(r, liqFinal.id_user_operador, liqFinal.operador_nombre, 'OPERADOR')
  );
  if (opHoraRows.length === 0 && prevOperador && (prevOperador.id_user || prevOperador.nombre)) {
    opHoraRows = rowsFecha.filter(r =>
      String(r.categoria || '').toUpperCase() === 'COSTO_HORA_OPERADOR' &&
      coincidePersona(r, prevOperador.id_user, prevOperador.nombre, 'OPERADOR')
    );
  }
  for (const row of opHoraRows) {
    const auditPrev = _extraerAuditCosto(row.concepto_detalle);
    const tramoOp = String(auditPrev.tramo_operador || '').trim().toUpperCase();
    const esTramoFlete = tramoOp === 'FLETE';
    const esTramoReport = tramoOp === 'REPORT';

    const horasFleteVal = Number(liqFinal.horas_flete_pagar || 0);
    const horasFaenaVal = Number(liqFinal.horas_faena_pagar || 0);
    const precioUnit = Number(liqFinal.precio_unitario || 0);

    const cantTarget = esTramoFlete
      ? horasFleteVal
      : (esTramoReport ? horasFaenaVal : Number(liqFinal.horas_totales_pagar || 0));
    const montoTarget = Math.round(cantTarget * precioUnit);
    const labelDefault = esTramoFlete
      ? `Flete / Traslado (${fechaStr})`
      : (esTramoReport ? `Horas Report (${fechaStr})` : `Liquidación Diaria Operador (${fechaStr})`);

    const nuevoConcepto = _buildConceptoCostoConAudit(
      row.concepto_detalle,
      labelDefault,
      {
        rol_personal: 'Operador',
        ...(tramoOp ? { tramo_operador: tramoOp } : {}),
        horas_faena_pagar: esTramoFlete ? 0 : (esTramoReport ? horasFaenaVal : liqFinal.horas_faena_pagar),
        horas_flete_pagar: esTramoFlete ? horasFleteVal : (esTramoReport ? 0 : liqFinal.horas_flete_pagar),
        tarifa_sugerida: liqFinal.tarifa_sugerida,
        tarifa_modificada: liqFinal.tarifa_modificada,
        modificado_por: nombreValidador,
        vb_validado: true
      }
    );
    await dbClient.query(
      `UPDATE tits_costo_operacional
       SET cantidad_unidades = $1,
           precio_unitario = $2,
           monto_total = $3,
           concepto_detalle = $4,
           id_personal = COALESCE($5, id_personal),
           nombre_personal = COALESCE(NULLIF($6, ''), nombre_personal)
       WHERE id_costo_item = $7`,
      [
        cantTarget,
        precioUnit,
        montoTarget,
        nuevoConcepto,
        liqFinal.id_user_operador || null,
        liqFinal.operador_nombre || '',
        row.id_costo_item
      ]
    );
    updatedRows++;
  }

  // 2. Operador: Viático Alimentación (ALIMENTACION / VIATICOS_ALIMENTACION / PENSIONES alimentación)
  let opViatRows = rowsFecha.filter(r => {
    const cat = String(r.categoria || '').toUpperCase();
    const esCatViat = cat === 'ALIMENTACION' || cat === 'VIATICOS_ALIMENTACION' ||
      (cat === 'PENSIONES' && /aliment|vi[aá]tico/i.test(String(r.concepto_detalle || '')));
    return esCatViat && coincidePersona(r, liqFinal.id_user_operador, liqFinal.operador_nombre, 'OPERADOR');
  });
  if (opViatRows.length === 0 && prevOperador && (prevOperador.id_user || prevOperador.nombre)) {
    opViatRows = rowsFecha.filter(r => {
      const cat = String(r.categoria || '').toUpperCase();
      const esCatViat = cat === 'ALIMENTACION' || cat === 'VIATICOS_ALIMENTACION' ||
        (cat === 'PENSIONES' && /aliment|vi[aá]tico/i.test(String(r.concepto_detalle || '')));
      return esCatViat && coincidePersona(r, prevOperador.id_user, prevOperador.nombre, 'OPERADOR');
    });
  }
  const glosaViaticoOp = _buildGlosaViaticoDetallada(liqFinal, 'Viático Alimentación');
  for (const row of opViatRows) {
    const nuevoConcepto = _buildConceptoCostoConAudit(
      _normalizarBaseGlosaViatico(row.concepto_detalle, glosaViaticoOp),
      glosaViaticoOp,
      {
        rol_personal: 'Operador',
        tarifa_sugerida: liqFinal.monto_viatico_sugerido_operador,
        tarifa_modificada: liqFinal.viatico_modificado,
        modificado_por: nombreValidador,
        vb_validado: true
      }
    );
    await dbClient.query(
      `UPDATE tits_costo_operacional
       SET precio_unitario = $1,
           monto_total = $2,
           concepto_detalle = $3,
           id_personal = COALESCE($4, id_personal),
           nombre_personal = COALESCE(NULLIF($5, ''), nombre_personal)
       WHERE id_costo_item = $6`,
      [
        liqFinal.monto_viatico_operador,
        liqFinal.monto_viatico_operador,
        nuevoConcepto,
        liqFinal.id_user_operador || null,
        liqFinal.operador_nombre || '',
        row.id_costo_item
      ]
    );
    updatedRows++;
  }

  // 3. Rigger (si existe)
  if (liqFinal.tiene_rigger) {
    let rigHoraRows = rowsFecha.filter(r =>
      String(r.categoria || '').toUpperCase() === 'COSTO_HORA_OPERADOR' &&
      coincidePersona(r, liqFinal.id_user_rigger, liqFinal.rigger_nombre, 'RIGGER')
    );
    if (rigHoraRows.length === 0 && prevRigger && (prevRigger.id_user || prevRigger.nombre)) {
      rigHoraRows = rowsFecha.filter(r =>
        String(r.categoria || '').toUpperCase() === 'COSTO_HORA_OPERADOR' &&
        coincidePersona(r, prevRigger.id_user, prevRigger.nombre, 'RIGGER')
      );
    }
    for (const row of rigHoraRows) {
      const auditRigPrev = _extraerAuditCosto(row.concepto_detalle);
      const tramoRig = String(auditRigPrev.tramo_operador || '').trim().toUpperCase();
      const esRigFlete = tramoRig === 'FLETE';
      const esRigReport = tramoRig === 'REPORT';
      const cantRigTarget = esRigFlete ? 0 : liqFinal.horas_totales_rigger;
      const labelRigDefault = esRigFlete
        ? `Flete / Traslado (${fechaStr})`
        : (esRigReport ? `Horas Report (${fechaStr})` : `Registro Horas Rigger (${fechaStr})`);
      const nuevoConcepto = _buildConceptoCostoConAudit(
        row.concepto_detalle,
        labelRigDefault,
        {
          rol_personal: 'Rigger',
          ...(tramoRig ? { tramo_operador: tramoRig } : {}),
          tarifa_no_aplica: true,
          horas_faena_pagar: esRigFlete ? 0 : liqFinal.horas_totales_rigger,
          horas_flete_pagar: 0,
          modificado_por: nombreValidador,
          vb_validado: true
        }
      );
      await dbClient.query(
        `UPDATE tits_costo_operacional
         SET cantidad_unidades = $1,
             precio_unitario = 0,
             monto_total = 0,
             concepto_detalle = $2,
             id_personal = COALESCE($3, id_personal),
             nombre_personal = COALESCE(NULLIF($4, ''), nombre_personal)
         WHERE id_costo_item = $5`,
        [cantRigTarget, nuevoConcepto, liqFinal.id_user_rigger || null, liqFinal.rigger_nombre || '', row.id_costo_item]
      );
      updatedRows++;
    }

    let rigViatRows = rowsFecha.filter(r => {
      const cat = String(r.categoria || '').toUpperCase();
      const esCatViat = cat === 'ALIMENTACION' || cat === 'VIATICOS_ALIMENTACION' ||
        (cat === 'PENSIONES' && /aliment|vi[aá]tico/i.test(String(r.concepto_detalle || '')));
      return esCatViat && coincidePersona(r, liqFinal.id_user_rigger, liqFinal.rigger_nombre, 'RIGGER');
    });
    if (rigViatRows.length === 0 && prevRigger && (prevRigger.id_user || prevRigger.nombre)) {
      rigViatRows = rowsFecha.filter(r => {
        const cat = String(r.categoria || '').toUpperCase();
        const esCatViat = cat === 'ALIMENTACION' || cat === 'VIATICOS_ALIMENTACION' ||
          (cat === 'PENSIONES' && /aliment|vi[aá]tico/i.test(String(r.concepto_detalle || '')));
        return esCatViat && coincidePersona(r, prevRigger.id_user, prevRigger.nombre, 'RIGGER');
      });
    }
    const glosaViaticoRig = _buildGlosaViaticoDetallada(liqFinal, 'Viático Alimentación Rigger');
    for (const row of rigViatRows) {
      const nuevoConcepto = _buildConceptoCostoConAudit(
        _normalizarBaseGlosaViatico(row.concepto_detalle, glosaViaticoRig),
        glosaViaticoRig,
        {
          rol_personal: 'Rigger',
          tarifa_sugerida: liqFinal.monto_viatico_sugerido_rigger,
          tarifa_modificada: liqFinal.viatico_rigger_modificado,
          modificado_por: nombreValidador,
          vb_validado: true
        }
      );
      await dbClient.query(
        `UPDATE tits_costo_operacional
         SET precio_unitario = $1,
             monto_total = $2,
             concepto_detalle = $3,
             id_personal = COALESCE($4, id_personal),
             nombre_personal = COALESCE(NULLIF($5, ''), nombre_personal)
         WHERE id_costo_item = $6`,
        [
          liqFinal.monto_viatico_rigger,
          liqFinal.monto_viatico_rigger,
          nuevoConcepto,
          liqFinal.id_user_rigger || null,
          liqFinal.rigger_nombre || '',
          row.id_costo_item
        ]
      );
      updatedRows++;
    }
  }

  // Si el ITS ya tenía filas guardadas en tits_costo_operacional pero faltaba la fila del día, insertarla (excepto si usa filas segmentadas del período REQ-1260)
  const usaSegmentacionPeriodo = allRows.some(r =>
    String(r.categoria || '').toUpperCase() === 'COSTO_HORA_OPERADOR' &&
    String(r.concepto_detalle || '').includes('"tramo_operador"')
  );
  if (allRows.length > 0 && opHoraRows.length === 0 && !usaSegmentacionPeriodo) {
    const conceptoOpH = _buildConceptoCostoConAudit(
      `Liquidación Diaria Operador (${fechaStr})`,
      `Liquidación Diaria Operador (${fechaStr})`,
      {
        rol_personal: 'Operador',
        horas_faena_pagar: liqFinal.horas_faena_pagar,
        horas_flete_pagar: liqFinal.horas_flete_pagar,
        tarifa_sugerida: liqFinal.tarifa_sugerida,
        tarifa_modificada: liqFinal.tarifa_modificada,
        modificado_por: nombreValidador,
        vb_validado: true
      }
    );
    await dbClient.query(
      `INSERT INTO tits_costo_operacional (
         id_its, categoria, fecha, id_personal, nombre_personal, id_equipo, patente,
         concepto_detalle, tipo_calculo, cantidad_unidades, precio_unitario, monto_total
       ) VALUES ($1, 'COSTO_HORA_OPERADOR', $2::date, $3, $4, $5, $6, $7, 'HORA_OPERADOR', $8, $9, $10)`,
      [
        its.id_its,
        fechaStr,
        liqFinal.id_user_operador || null,
        liqFinal.operador_nombre || 'Operador',
        repMeta.id_equipo || null,
        repMeta.equipo_patente || null,
        conceptoOpH,
        liqFinal.horas_totales_pagar,
        liqFinal.precio_unitario,
        liqFinal.monto_total_hora_operador
      ]
    );
    updatedRows++;
  }

  if (allRows.length > 0 && opViatRows.length === 0) {
    const conceptoOpV = _buildConceptoCostoConAudit(
      glosaViaticoOp,
      glosaViaticoOp,
      {
        rol_personal: 'Operador',
        tarifa_sugerida: liqFinal.monto_viatico_sugerido_operador,
        tarifa_modificada: liqFinal.viatico_modificado,
        modificado_por: nombreValidador,
        vb_validado: true
      }
    );
    await dbClient.query(
      `INSERT INTO tits_costo_operacional (
         id_its, categoria, fecha, id_personal, nombre_personal, id_equipo, patente,
         concepto_detalle, tipo_calculo, cantidad_unidades, precio_unitario, monto_total
       ) VALUES ($1, 'ALIMENTACION', $2::date, $3, $4, $5, $6, $7, 'MONTO_DIRECTO', 1, $8, $8)`,
      [
        its.id_its,
        fechaStr,
        liqFinal.id_user_operador || null,
        liqFinal.operador_nombre || 'Operador',
        repMeta.id_equipo || null,
        repMeta.equipo_patente || null,
        conceptoOpV,
        liqFinal.monto_viatico_operador
      ]
    );
    updatedRows++;
  }

  // Recalcular totales en tits_informe_termino si tiene costos persistidos
  if (allRows.length > 0 || updatedRows > 0) {
    const sumRes = await dbClient.query(
      `SELECT COALESCE(SUM(monto_total), 0)::numeric AS sum_costos
       FROM tits_costo_operacional
       WHERE id_its = $1`,
      [its.id_its]
    );
    const totalCostos = parseFloat(sumRes.rows[0]?.sum_costos || 0);
    const totalIngresos = parseFloat(its.total_ingresos_facturables || 0);
    const utilidadBruta = totalIngresos - totalCostos;
    const margenPct = totalIngresos > 0 ? (utilidadBruta / totalIngresos) * 100 : 0;

    await dbClient.query(
      `UPDATE tits_informe_termino
       SET total_costos_operacionales = $1,
           utilidad_bruta = $2,
           margen_porcentaje = $3,
           fecha_actualizacion = CURRENT_TIMESTAMP
       WHERE id_its = $4`,
      [totalCostos, utilidadBruta, Number(margenPct.toFixed(2)), its.id_its]
    );
  } else {
    await dbClient.query(
      `UPDATE tits_informe_termino SET fecha_actualizacion = CURRENT_TIMESTAMP WHERE id_its = $1`,
      [its.id_its]
    );
  }

  return { synced: true, id_its: its.id_its, estado_its: estadoIts, updated_rows: updatedRows };
}

/**
 * Rollover Automático por Tope de Turno de 12 Horas y Días Previos sin Reporte (SPEC-088 INV-16 / REQ-1203)
 * Regla A: < 12h desde inicio permanece 100% abierto (protege turnos nocturnos).
 * Regla B: >= 12h desde inicio se cierra en CERRADO_POR_DEFECTO.
 * Regla C: Días operativos previos (< hoy) sin registro y sin turno nocturno activo < 12h se insertan en CERRADO_POR_DEFECTO.
 */
async function ejecutarRolloverJornadasProyecto(dbClient, id_proyecto) {
  if (!id_proyecto) return { cerradas_12h: 0, dias_omitidos_insertados: 0 };
  let cerradas12h = 0;
  let diasOmitidosInsertados = 0;

  // Regla B: Cerrar jornadas en curso que llevan >= 12.0 horas desde inicio
  const expiradasRes = await dbClient.query(
    `SELECT r.id_reporte_avance, r.id_proyecto, r.id_equipo, r.dia_correlativo,
            r.fecha_reporte, r.fecha_inicio_servicio, r.fecha_termino_servicio,
            r.fecha_registro, r.horas_colacion, r.horas_minimas, r.horas_operadas,
            r.ajustes_analista, p.json_field AS proyecto_json
     FROM tedp_reporte_avance r
     JOIN tpry_proyecto p ON r.id_proyecto = p.id_proyecto
     WHERE r.id_proyecto = $1
       AND r.estado_reporte = 'JORNADA_EN_CURSO'
       AND (r.token_report IS NULL OR r.token_report NOT LIKE 'FLT-%')
       AND EXTRACT(EPOCH FROM (NOW() - COALESCE(r.fecha_inicio_servicio, r.fecha_registro))) / 3600.0 >= 12.0`,
    [id_proyecto]
  );

  const eqRelRollover = await cargarEquiposRelacionalesOT(dbClient, id_proyecto);
  for (const r of expiradasRes.rows) {
    try {
      const jf = typeof r.proyecto_json === 'string' ? JSON.parse(r.proyecto_json || '{}') : (r.proyecto_json || {});
      const modCobro = resolverModalidadCobroOT(jf, r.id_equipo, eqRelRollover);
      const horasMinRaw = resolverPisoMinimoContractualOT(jf, r.id_equipo, eqRelRollover);
      const horasMin = modCobro === 'VALOR_FIJO' ? 0 : horasMinRaw;
      const colacion = (r.horas_colacion !== null && r.horas_colacion !== undefined && !isNaN(Number(r.horas_colacion)))
        ? Number(r.horas_colacion)
        : 1.0;

      let horasOp = Number(r.horas_operadas || 0);
      if (horasOp <= 0) {
        if (r.fecha_termino_servicio && (r.fecha_inicio_servicio || r.fecha_registro)) {
          const msIni = new Date(r.fecha_inicio_servicio || r.fecha_registro).getTime();
          const msFin = new Date(r.fecha_termino_servicio).getTime();
          const spanHrs = !isNaN(msIni) && !isNaN(msFin) && msFin > msIni ? (msFin - msIni) / 3600000 : 9.0;
          horasOp = Math.max(0, Number((spanHrs - colacion).toFixed(2)));
        } else {
          horasOp = Math.max(0, Number((9.0 - colacion).toFixed(2)));
        }
      }

      const horasFact = modCobro === 'VALOR_FIJO'
        ? 0
        : (horasMin <= 0 ? horasOp : Math.max(horasOp, horasMin));
      const horasSobretiempo = (modCobro === 'VALOR_FIJO' || horasMin <= 0)
        ? 0
        : Math.max(0, Number((horasFact - horasMin).toFixed(2)));

      const prevAj = typeof r.ajustes_analista === 'string'
        ? (() => { try { return JSON.parse(r.ajustes_analista || '{}'); } catch (_) { return {}; } })()
        : (r.ajustes_analista && typeof r.ajustes_analista === 'object' ? r.ajustes_analista : {});

      const nuevoAj = {
        ...prevAj,
        cierre_automatico_sistema: true,
        motivo_cierre_auto: 'TOPE_TURNO_12H',
        sin_firma_mandante: true,
        requiere_revision_pmo: true,
        fecha_cierre_auto: new Date().toISOString()
      };

      await dbClient.query(
        `UPDATE tedp_reporte_avance
         SET estado_reporte = 'CERRADO_POR_DEFECTO',
             estado_jornada = 'CONCLUIDO',
             fecha_termino_servicio = COALESCE(fecha_termino_servicio, COALESCE(fecha_inicio_servicio, fecha_registro) + INTERVAL '9 hours'),
             horas_operadas = $1,
             horas_facturables = $2,
             horas_sobretiempo = $3,
             horas_minimas = $4,
             unidad_cobro = $5,
             ajustes_analista = $6::jsonb
         WHERE id_reporte_avance = $7
           AND estado_reporte = 'JORNADA_EN_CURSO'`,
        [horasOp, horasFact, horasSobretiempo, horasMin, modCobro, JSON.stringify(nuevoAj), r.id_reporte_avance]
      );
      cerradas12h++;
    } catch (errRow) {
      console.warn(`[ROLLOVER-12H] Aviso cerrando jornada ${r.id_reporte_avance}:`, errRow.message);
    }
  }

  // Regla C: Días operativos previos (< hoy) con 0 registros en PWA en OTs activas multi-día
  const proyRes = await dbClient.query(
    `SELECT id_proyecto, codi_proyecto, id_proyecto_estado, fecha_plan_ini, fecha_plan_fin, json_field
     FROM tpry_proyecto
     WHERE id_proyecto = $1
       AND id_proyecto_estado IN (4, 5)
       AND (json_field->'ejecucion_v1'->>'retorno_concluido')::boolean IS DISTINCT FROM true`,
    [id_proyecto]
  );
  if (proyRes.rows.length === 0) {
    return { cerradas_12h: cerradas12h, dias_omitidos_insertados: diasOmitidosInsertados };
  }

  const proy = proyRes.rows[0];
  const jf = typeof proy.json_field === 'string' ? JSON.parse(proy.json_field || '{}') : (proy.json_field || {});
  const ejec = jf.ejecucion_v1 || {};
  const diasLaboralesOverride = jf.dias_laborales_override || ejec.dias_laborales_override || {};
  const planDiarioFechas = new Set(
    (Array.isArray(ejec.plan_diario) ? ejec.plan_diario : [])
      .map(d => String(d?.fecha || '').slice(0, 10))
      .filter(f => /^\d{4}-\d{2}-\d{2}$/.test(f))
  );

  const hoy = fechaHoyChile();
  const ayer = sumarDiasIso(hoy, -1);
  const hace14 = sumarDiasIso(hoy, -14);

  const eqRes = await dbClient.query(
    `SELECT re.id_equipo,
            re.rol_equipo,
            re.seccion_asignacion,
            re.genera_report_diario,
            to_char(re.fecha_plan_ini AT TIME ZONE 'America/Santiago', 'YYYY-MM-DD') AS fecha_ini_cl,
            to_char(re.fecha_plan_fin AT TIME ZONE 'America/Santiago', 'YYYY-MM-DD') AS fecha_fin_cl
     FROM tpry_rel_equipo re
     WHERE re.id_proyecto = $1
       AND COALESCE(re.activo, true) = true
       AND COALESCE(re.estado_real, 'PROGRAMADO') NOT IN ('CANCELADO', 'REEMPLAZADO')`,
    [id_proyecto]
  );

  const equiposOperativos = eqRes.rows.filter(eq =>
    eq.genera_report_diario !== false &&
    String(eq.seccion_asignacion || '').toUpperCase() !== 'TRASLADO_AUXILIAR' &&
    !/(CAMA\s*BAJA|TRACTO|CAMIONETA|FLETE|TRASLADO|ESCOLTA)/i.test(String(eq.rol_equipo || ''))
  );
  if (equiposOperativos.length === 0) {
    return { cerradas_12h: cerradas12h, dias_omitidos_insertados: diasOmitidosInsertados };
  }

  // Verificar turnos nocturnos activos (< 12h) para no interferir con ellos
  const activasRes = await dbClient.query(
    `SELECT id_equipo
     FROM tedp_reporte_avance
     WHERE id_proyecto = $1
       AND estado_reporte = 'JORNADA_EN_CURSO'
       AND (token_report IS NULL OR token_report NOT LIKE 'FLT-%')`,
    [id_proyecto]
  );
  const equiposConTurnoActivo = new Set(activasRes.rows.map(x => Number(x.id_equipo || 0)));

  const repsExistRes = await dbClient.query(
    `SELECT id_equipo, dia_correlativo, to_char(fecha_reporte, 'YYYY-MM-DD') AS fecha_str, id_user_operador
     FROM tedp_reporte_avance
     WHERE id_proyecto = $1
       AND COALESCE(estado_reporte, '') != 'ANULADO'
       AND (token_report IS NULL OR token_report NOT LIKE 'FLT-%')`,
    [id_proyecto]
  );

  for (const eq of equiposOperativos) {
    const idEq = Number(eq.id_equipo);
    if (!idEq || equiposConTurnoActivo.has(idEq)) continue;

    const fIniEq = eq.fecha_ini_cl ||
      (ejec.fecha_salida_plan ? String(ejec.fecha_salida_plan).slice(0, 10) : null) ||
      (proy.fecha_plan_ini ? normalizarFechaIso(proy.fecha_plan_ini) : null) ||
      (planDiarioFechas.size > 0 ? [...planDiarioFechas].sort()[0] : null);

    if (!fIniEq) continue;

    const fFinEq = eq.fecha_fin_cl ||
      (ejec.fecha_fin_plan ? String(ejec.fecha_fin_plan).slice(0, 10) : null) ||
      (proy.fecha_plan_fin ? normalizarFechaIso(proy.fecha_plan_fin) : null);

    const desde = fIniEq > hace14 ? fIniEq : hace14;
    const hasta = (fFinEq && fFinEq < ayer) ? fFinEq : ayer;

    const fechasCandidatasSet = new Set();
    if (desde <= hasta) {
      let cur = desde;
      let guard = 0;
      while (cur <= hasta && guard < 20) {
        let esOperativo = false;
        if (Object.prototype.hasOwnProperty.call(diasLaboralesOverride, cur)) {
          esOperativo = Boolean(diasLaboralesOverride[cur]);
        } else if (planDiarioFechas.has(cur)) {
          esOperativo = true;
        } else {
          const dow = new Date(`${cur}T12:00:00Z`).getUTCDay();
          esOperativo = dow >= 1 && dow <= 5;
        }
        if (esOperativo) fechasCandidatasSet.add(cur);
        cur = sumarDiasIso(cur, 1);
        guard++;
      }
    }
    for (const pdF of planDiarioFechas) {
      if (pdF < hoy && pdF >= hace14 && pdF >= fIniEq && (!fFinEq || pdF <= fFinEq)) {
        if (!Object.prototype.hasOwnProperty.call(diasLaboralesOverride, pdF) || Boolean(diasLaboralesOverride[pdF])) {
          fechasCandidatasSet.add(pdF);
        }
      }
    }

    const repsEq = repsExistRes.rows.filter(r => Number(r.id_equipo) === idEq);
    const fechasConReport = new Set(repsEq.map(r => r.fecha_str).filter(Boolean));
    const fechasFaltantes = [...fechasCandidatasSet].filter(f => !fechasConReport.has(f)).sort();

    if (fechasFaltantes.length === 0) continue;

    let idOp = repsEq.find(r => r.id_user_operador)?.id_user_operador || null;
    if (!idOp) {
      const perOp = await dbClient.query(
        `SELECT id_user FROM tpry_rel_persona
         WHERE id_proyecto = $1
           AND (id_equipo = $2 OR id_equipo IS NULL)
           AND COALESCE(estado_real, 'PROGRAMADO') NOT IN ('CANCELADO', 'REEMPLAZADO')
           AND (UPPER(COALESCE(rol_asignado, '')) LIKE '%OPERADOR%' OR UPPER(COALESCE(rol_asignado, '')) LIKE '%CHOFER%')
           AND UPPER(COALESCE(rol_asignado, '')) NOT LIKE '%RIGGER%'
         ORDER BY CASE WHEN id_equipo = $2 THEN 0 ELSE 1 END ASC, COALESCE(orden_turno, 1) ASC, id_rel_persona DESC
         LIMIT 1`,
        [id_proyecto, idEq]
      );
      idOp = perOp.rows[0]?.id_user || null;
    }
    if (!idOp) {
      const despOp = await dbClient.query(
        `SELECT id_user_chofer FROM tequ_log_desplazamiento
         WHERE id_proyecto = $1 AND (id_equipo = $2 OR id_equipo IS NULL) AND id_user_chofer IS NOT NULL
         ORDER BY id_log_desplazamiento DESC LIMIT 1`,
        [id_proyecto, idEq]
      );
      idOp = despOp.rows[0]?.id_user_chofer || null;
    }
    if (!idOp) continue;

    let maxDiaEq = repsEq.reduce((m, r) => Math.max(m, Number(r.dia_correlativo || 0)), 0);
    const modCobro = resolverModalidadCobroOT(jf, idEq, eqRelRollover);
    const horasMin = modCobro === 'VALOR_FIJO' ? 0 : resolverPisoMinimoContractualOT(jf, idEq, eqRelRollover);

    for (const fDia of fechasFaltantes) {
      maxDiaEq++;
      const tokenAuto = `REP-${proy.codi_proyecto || id_proyecto}-D${maxDiaEq}-${idEq}-${fDia}`;
      const ajAuto = {
        cierre_automatico_sistema: true,
        omitido_en_terreno: true,
        requiere_revision_pmo: true,
        fecha_cierre_auto: new Date().toISOString()
      };
      try {
        const insAuto = await dbClient.query(
          `INSERT INTO tedp_reporte_avance (
             id_proyecto, id_equipo, id_user_operador, dia_correlativo, fecha_reporte,
             unidad_cobro, horas_operadas, horas_facturables, horas_sobretiempo, horas_colacion, horas_minimas,
             observacion_trabajo, token_report, estado_reporte, estado_jornada, ajustes_analista, fecha_registro
           )
           SELECT $1, $2, $3, $4, $5::date,
                  $6, 0, 0, 0, 0, $7,
                  'Día cerrado por defecto sin registro en terreno — Pendiente revisión PMO',
                  $8, 'CERRADO_POR_DEFECTO', 'SIN_REPORTE_TERRENO', $9::jsonb, CURRENT_TIMESTAMP
           WHERE NOT EXISTS (
             SELECT 1 FROM tedp_reporte_avance ex
             WHERE ex.id_proyecto = $1
               AND ex.id_equipo = $2
               AND ex.fecha_reporte::date = $5::date
               AND COALESCE(ex.estado_reporte, '') != 'ANULADO'
               AND (ex.token_report IS NULL OR ex.token_report NOT LIKE 'FLT-%')
           )
           RETURNING id_reporte_avance`,
          [id_proyecto, idEq, idOp, maxDiaEq, fDia, modCobro, horasMin, tokenAuto, JSON.stringify(ajAuto)]
        );
        if (insAuto.rows.length > 0) diasOmitidosInsertados++;
      } catch (errInsAuto) {
        console.warn(`[ROLLOVER-OMITIDO] OT ${id_proyecto} eq ${idEq} fecha ${fDia}:`, errInsAuto.message);
      }
    }
  }

  if (diasOmitidosInsertados > 0) {
    try {
      await reenumerarCronologicoProyectoEquipo(dbClient, {
        id_proyecto,
        codi_proyecto: proy.codi_proyecto
      });
    } catch (errReenumRoll) {
      console.warn(`[ROLLOVER-REENUM] OT ${id_proyecto}:`, errReenumRoll.message);
    }
  }

  return { cerradas_12h: cerradas12h, dias_omitidos_insertados: diasOmitidosInsertados };
}

async function ejecutarRolloverJornadasGlobal() {
  const proyRes = await db.query(`
    SELECT DISTINCT p.id_proyecto
    FROM tpry_proyecto p
    WHERE (
      p.id_proyecto_estado IN (4, 5)
      AND (p.json_field->'ejecucion_v1'->>'retorno_concluido')::boolean IS DISTINCT FROM true
    ) OR EXISTS (
      SELECT 1 FROM tedp_reporte_avance r
      WHERE r.id_proyecto = p.id_proyecto
        AND r.estado_reporte = 'JORNADA_EN_CURSO'
        AND (r.token_report IS NULL OR r.token_report NOT LIKE 'FLT-%')
        AND EXTRACT(EPOCH FROM (NOW() - COALESCE(r.fecha_inicio_servicio, r.fecha_registro))) / 3600.0 >= 12.0
    )
  `);

  let totalCerradas = 0;
  let totalOmitidos = 0;
  for (const row of proyRes.rows) {
    try {
      const r = await ejecutarRolloverJornadasProyecto(db, row.id_proyecto);
      totalCerradas += r.cerradas_12h || 0;
      totalOmitidos += r.dias_omitidos_insertados || 0;
    } catch (errProy) {
      console.warn(`[ROLLOVER-GLOBAL] Error en OT ${row.id_proyecto}:`, errProy.message);
    }
  }
  if (totalCerradas > 0 || totalOmitidos > 0) {
    console.log(`[WORKER-ROLLOVER] Procesado: ${totalCerradas} jornada(s) >=12h cerradas, ${totalOmitidos} día(s) omitidos registrados.`);
  }
  return { total_proyectos: proyRes.rows.length, cerradas_12h: totalCerradas, dias_omitidos_insertados: totalOmitidos };
}

async function _despacharCopiaMandante({
  id,
  rep,
  idDocPdf,
  urlPdfView,
  pdfBuffer,
  horasFacturables,
  codigoFes,
  enviarEmail = false,
  enviarWhatsapp = false,
  clienteEmail = '',
  clienteTelefono = '',
  usuarioEjecutor = 'Control de Gestión'
}) {
  const crmJson = rep.proyecto_json?.crm_v1 || {};
  const emailClienteRaw = (clienteEmail || rep.cliente_email || crmJson.contacto_obj?.correo || crmJson.contacto_email || crmJson.cliente_email || '').trim();
  const telClienteRaw = (clienteTelefono || rep.cliente_telefono || crmJson.contacto_obj?.telefono || crmJson.representante_telefono || crmJson.telefono_contacto || '').trim();
  const codiOT = rep.codi_proyecto || `OT-${rep.id_proyecto}`;
  const diaNum = rep.dia_correlativo || 1;
  const folioCanonico = construirFolioReportCanonico(rep.codi_proyecto, rep.id_proyecto, diaNum);
  const fechaIso = normalizarFechaIso(rep.fecha_reporte);
  const fechaFormat = fechaIso ? fechaIso.split('-').reverse().join('/') : 'Hoy';
  const baseUrlApp = process.env.APP_BASE_URL || 'https://servidor.leanglobal.cl';
  const envPrefix = (process.env.APP_ENV === 'prod') ? '/lg-gsp-prod' : '/lg-gsp-dev';
  const linkPdfCompleto = idDocPdf ? `${baseUrlApp}${envPrefix}/api/archivo/ver/${idDocPdf}` : (urlPdfView ? `${baseUrlApp}${envPrefix}${urlPdfView}` : '');

  const esValorFijoDespacho = String(rep.unidad_cobro || '').toUpperCase() === 'VALOR_FIJO';
  const horasOperadasFmt = Number(rep.horas_operadas || 0).toFixed(1);

  const resultado = {
    enviado_cliente: false,
    email: null,
    whatsapp: null,
    fecha_despacho: new Date().toISOString(),
    ejecutado_por: usuarioEjecutor
  };

  if (enviarEmail && emailClienteRaw) {
    const emailsDest = emailClienteRaw.split(',').map(e => e.trim()).filter(e => e && e.includes('@'));
    const enviosEmail = [];
    for (const emailDest of emailsDest) {
      try {
        const resMail = await notificacionService.despacharEmailSmtp({
          para: emailDest,
          asunto: `[GSP] Copia Oficial Report Diario de Faena — ${folioCanonico}`,
          titulo: `Report Diario Oficial de Faena: ${codiOT}`,
          subtitulo: `${folioCanonico} — Validado y Certificado por Control de Gestión`,
          contenido: `
            <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; line-height: 1.5; color: #334155;">
              <p style="font-size: 14px; margin-bottom: 12px;">
                Estimado(a) Cliente:<br/>
                Adjunto a este correo remitimos la copia oficial digital del <strong>Report Diario de Faena</strong> correspondiente al servicio prestado por <strong>Grúas San Pablo S.A.</strong>
              </p>
              <ul style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px 24px; font-size: 13px; list-style-type: none; margin: 0 0 16px 0;">
                <li style="margin-bottom: 4px;">📌 <strong>Folio Report:</strong> <span style="font-family: monospace; color: #0284c7; font-weight: bold;">${folioCanonico}</span></li>
                <li style="margin-bottom: 4px;">🏢 <strong>Obra / Faena:</strong> ${rep.obra_nombre || 'Faena'}</li>
                <li style="margin-bottom: 4px;">🚚 <strong>Equipo:</strong> ${rep.equipo_patente || 'S/P'} (${rep.equipo_modelo || ''})</li>
                <li style="margin-bottom: 4px;">📅 <strong>Fecha Faena:</strong> ${fechaFormat} (Día ${diaNum})</li>
                <li style="margin-bottom: 4px;">${esValorFijoDespacho ? `📋 <strong>Modalidad Cobro:</strong> <strong style="color: #10b981;">Valor Fijo (Suma Alzada · ${horasOperadasFmt} hrs operadas)</strong>` : `⏱️ <strong>Horas Facturables Validadas:</strong> <strong style="color: #10b981;">${horasFacturables} hrs</strong>`}</li>
                <li style="margin-bottom: 4px;">🔒 <strong>Certificación FES:</strong> <span style="font-family: monospace; color: #166534;">${codigoFes || folioCanonico}</span></li>
              </ul>
              <p style="font-size: 12px; color: #64748b; margin-top: 16px;">
                Este documento cuenta con validez legal y trazabilidad de acuerdo a los estándares de certificación de Grúas San Pablo S.A.
              </p>
            </div>
          `,
          botonTexto: 'DESCARGAR REPORTE PDF',
          botonUrl: linkPdfCompleto,
          attachments: pdfBuffer ? [{
            filename: `Report_Diario_${codiOT}_D${diaNum}.pdf`,
            content: pdfBuffer
          }] : []
        });
        enviosEmail.push({ destinatario: emailDest, exitoso: Boolean(resMail?.success), ...resMail, fecha: new Date().toISOString() });
        if (typeof notificacionService.registrarLogAuditoria === 'function') {
          await notificacionService.registrarLogAuditoria({
            evento: 'REPORT_DIARIO_MANDANTE_EMAIL',
            canal: 'EMAIL',
            destinatario: emailDest,
            payload: { codiOT, folioCanonico, diaNum, linkPdfCompleto, id_reporte_avance: id },
            resultado: resMail
          });
        }
      } catch (errEmailSingle) {
        console.warn(`[NOTIF-REPORT-CLIENTE] Error enviando correo a ${emailDest}:`, errEmailSingle.message);
        enviosEmail.push({ destinatario: emailDest, exitoso: false, error: errEmailSingle.message, fecha: new Date().toISOString() });
      }
    }
    resultado.email = {
      solicitado: true,
      destinatarios: emailClienteRaw,
      envios: enviosEmail,
      exitoso: enviosEmail.some(e => e.exitoso),
      fecha: new Date().toISOString(),
      usuario: usuarioEjecutor
    };
  }

  if (enviarWhatsapp && telClienteRaw) {
    const telE164 = notificacionService.normalizarTelefono(telClienteRaw);
    if (telE164) {
      const mensajeWsp = `Estimado(a) Cliente:\nGrúas San Pablo le informa que ha sido validado el Report Diario Oficial de su servicio:\n\n📋 Folio: ${folioCanonico}\n🏢 Obra: ${rep.obra_nombre || 'Faena'}\n🚚 Equipo: ${rep.equipo_patente || 'S/P'} (${rep.equipo_modelo || ''})\n📅 Fecha: ${fechaFormat} (Día ${diaNum})\n${esValorFijoDespacho ? `📋 Modalidad Cobro: Valor Fijo (Suma Alzada · ${horasOperadasFmt} hrs operadas)` : `⏱️ Horas Facturables: ${horasFacturables} hrs`}\n\nPuede descargar su copia oficial certificada en el siguiente enlace:\n${linkPdfCompleto}\n\nAtentamente,\nControl de Gestión — Grúas San Pablo S.A.`;
      try {
        const resWsp = await notificacionService.despacharWhatsAppHttp({
          telefono: telE164,
          mensaje: mensajeWsp
        });
        resultado.whatsapp = {
          solicitado: true,
          telefono: telE164,
          exitoso: Boolean(resWsp?.success),
          fecha: new Date().toISOString(),
          usuario: usuarioEjecutor,
          ...resWsp
        };
        if (typeof notificacionService.registrarLogAuditoria === 'function') {
          await notificacionService.registrarLogAuditoria({
            evento: 'REPORT_DIARIO_MANDANTE_WHATSAPP',
            canal: 'WHATSAPP',
            destinatario: telE164,
            payload: { codiOT, folioCanonico, diaNum, linkPdfCompleto, id_reporte_avance: id },
            resultado: resWsp
          });
        }
      } catch (errWspSingle) {
        console.warn(`[NOTIF-REPORT-CLIENTE] Error enviando WhatsApp a ${telE164}:`, errWspSingle.message);
        resultado.whatsapp = {
          solicitado: true,
          telefono: telE164,
          exitoso: false,
          error: errWspSingle.message,
          fecha: new Date().toISOString(),
          usuario: usuarioEjecutor
        };
      }
    }
  }

  resultado.enviado_cliente = Boolean(resultado.email || resultado.whatsapp);
  return resultado;
}

// Resolvedor ÚNICO de jornada activa (INV-1, INV-2, INV-3). Usado por contexto, pendientes, inicio y guardar.
async function resolverJornadaActiva(dbClient, id_proyecto, { id_reporte_avance = null, id_equipo = null, id_user = null, equipos_validos = null } = {}) {
  const hoy = fechaHoyChile();
  const selectCols = `
    ra.*,
    to_char(ra.fecha_reporte, 'YYYY-MM-DD') AS fecha_reporte_str,
    to_char(ra.fecha_inicio_servicio AT TIME ZONE 'America/Santiago', 'HH24:MI') AS hora_inicio_str
  `;
  const marcar = (j) => (j ? { ...j, es_dia_anterior: Boolean(j.fecha_reporte_str && j.fecha_reporte_str < hoy) } : null);

  // 1. Identidad explícita por id_reporte_avance
  if (id_reporte_avance) {
    const byId = await dbClient.query(
      `SELECT ${selectCols} FROM tedp_reporte_avance ra
       WHERE ra.id_reporte_avance = $1 AND ra.id_proyecto = $2 AND ra.estado_reporte = 'JORNADA_EN_CURSO'
         AND COALESCE(ra.estado_reporte, '') != 'ANULADO'`,
      [id_reporte_avance, id_proyecto]
    );
    if (byId.rows.length > 0) {
      return { jornada: marcar(byId.rows[0]), abiertas: [marcar(byId.rows[0])], huerfanos: [] };
    }
  }

  // 2. Todas las jornadas abiertas de la OT, descartando huérfanos confirmados (INV-2)
  const abRes = await dbClient.query(
    `SELECT ${selectCols},
       EXISTS (
         SELECT 1 FROM tedp_reporte_avance c
         WHERE c.id_proyecto = ra.id_proyecto
           AND c.id_reporte_avance <> ra.id_reporte_avance
           AND c.estado_reporte <> 'JORNADA_EN_CURSO'
           AND COALESCE(c.estado_reporte, '') != 'ANULADO'
           AND c.fecha_reporte = ra.fecha_reporte
           AND (c.id_equipo = ra.id_equipo OR ra.id_equipo IS NULL)
           AND (c.token_report IS NULL OR c.token_report NOT LIKE 'FLT-%')
       ) AS tiene_cierre_mismo_dia
     FROM tedp_reporte_avance ra
     WHERE ra.id_proyecto = $1 AND ra.estado_reporte = 'JORNADA_EN_CURSO'
       AND COALESCE(ra.estado_reporte, '') != 'ANULADO'
     ORDER BY ra.id_reporte_avance DESC`,
    [id_proyecto]
  );
  const abiertas = [];
  const huerfanos = [];
  for (const r of abRes.rows) {
    if (r.fecha_reporte_str && r.fecha_reporte_str < hoy && r.tiene_cierre_mismo_dia) {
      huerfanos.push(r);
      console.warn(`[REQ-1060][HUERFANO] Jornada ${r.id_reporte_avance} (OT ${id_proyecto}, eq ${r.id_equipo}, ${r.fecha_reporte_str}) ignorada: ya existe reporte cerrado ese día.`);
    } else {
      abiertas.push(marcar(r));
    }
  }
  if (abiertas.length === 0) return { jornada: null, abiertas, huerfanos };

  // 3. Selección determinista
  //    a) coincidencia exacta de equipo; b) única jornada del operador; c) única jornada de la OT SOLO si el
  //    equipo solicitado no es un equipo válido de la OT (p.ej. vino del viaje del chofer). En OTs multi-grúa,
  //    una grúa válida sin jornada propia NO toma la jornada de otra grúa.
  if (id_equipo) {
    const m = abiertas.find(a => Number(a.id_equipo) === Number(id_equipo));
    if (m) return { jornada: m, abiertas, huerfanos };
  }
  if (id_user) {
    const delUser = abiertas.filter(a => Number(a.id_user_operador) === Number(id_user));
    if (delUser.length === 1) return { jornada: delUser[0], abiertas, huerfanos };
  }
  const equipoEsValido = Boolean(id_equipo) && Array.isArray(equipos_validos) &&
    equipos_validos.map(Number).includes(Number(id_equipo));
  if (!equipoEsValido && abiertas.length === 1) return { jornada: abiertas[0], abiertas, huerfanos };
  return { jornada: null, abiertas, huerfanos };
}

const reportDiarioController = {
  // 1. Obtener contexto y datos precargados para emitir Report Diario (PWA)
  async getReportContexto(req, res) {
    try {
      const { id_proyecto } = req.params;
      const { id_equipo } = req.query; // Soporte para contexto por equipo específico (Spec 35)

      if (!id_proyecto) {
        return res.status(400).json({ error: 'id_proyecto es requerido' });
      }

      // SPEC-088 INV-16 / REQ-1203: Rollover automático de jornadas >= 12h y días previos omitidos
      try {
        await ejecutarRolloverJornadasProyecto(db, id_proyecto);
      } catch (rollErr) {
        console.warn('[ROLLOVER-CONTEXTO] Aviso:', rollErr.message);
      }

      // 1.1 Consultar datos del proyecto / OT con Razón Social real del cliente (tpar_empresas)
      const proySql = `
        SELECT 
          p.id_proyecto,
          p.codi_proyecto,
          p.nombre_proyecto,
          p.id_proyecto_estado,
          p.json_field,
          COALESCE(clt.razon_social, clt.name_empresa, p.json_field->>'cliente_nombre', p.json_field->'ejecucion_v1'->'cliente'->>'razon_social', 'Cliente Mandante') AS cliente_nombre,
          COALESCE(clt.rut_empresa, p.json_field->>'cliente_rut', p.json_field->'ejecucion_v1'->'cliente'->>'rut', '') AS cliente_rut,
          COALESCE(p.json_field->>'obra_nombre', p.json_field->'crm_v1'->>'obra_nombre', p.json_field->'ejecucion_v1'->'cliente'->>'obra', p.nombre_proyecto) AS obra_nombre,
          COALESCE(p.json_field->>'obra_direccion', p.json_field->'crm_v1'->>'obra_direccion', p.json_field->'ejecucion_v1'->'cliente'->>'direccion_faena', 'Faena en Terreno') AS obra_direccion
        FROM tpry_proyecto p
        LEFT JOIN tpar_empresas clt ON p.id_empresa_cliente = clt.id_empresa
        WHERE p.id_proyecto = $1;
      `;
      const proyRes = await db.query(proySql, [id_proyecto]);
      if (proyRes.rows.length === 0) {
        return res.status(404).json({ error: 'Proyecto no encontrado' });
      }
      const proyecto = proyRes.rows[0];

      // 1.2 Consultar equipos asignados (DEDUPLICADOS por id_equipo) con su micro-estado operacional (Spec 35)
      const eqSql = `
        SELECT DISTINCT ON (re.id_equipo)
          re.id_rel_equipo,
          re.id_equipo,
          re.rol_equipo,
          e.patente,
          e.modelo,
          e.marca,
          COALESCE(e.tipo_equipo, 'GRUAS TELESCOPICAS') AS tipo_equipo,
          COALESCE((e.json_data->>'horometro')::numeric, 0) AS horometro_base,
          COALESCE(v.estado_trayecto, 'ARRIBADO') AS estado_operativo,
          v.token_viaje,
          v.km_inicial,
          v.km_final,
          v.horometro_inicial AS horometro_viaje_salida,
          v.horometro_final AS horometro_viaje_llegada,
          v.horometro_grua_inicial AS horometro_grua_llegada,
          to_char(re.fecha_plan_ini AT TIME ZONE 'America/Santiago', 'YYYY-MM-DD') AS fecha_ini_cl,
          to_char(re.fecha_plan_fin AT TIME ZONE 'America/Santiago', 'YYYY-MM-DD') AS fecha_fin_cl
        FROM tpry_rel_equipo re
        JOIN tequ_equipo e ON re.id_equipo = e.id_equipo
        LEFT JOIN LATERAL (
          SELECT estado_trayecto, token_viaje, km_inicial, km_final, horometro_inicial, horometro_final, horometro_grua_inicial
          FROM tequ_log_desplazamiento
          WHERE id_proyecto = re.id_proyecto AND id_equipo = re.id_equipo
          ORDER BY id_log_desplazamiento DESC
          LIMIT 1
        ) v ON TRUE
        WHERE re.id_proyecto = $1
          AND COALESCE(re.activo, true) = true
          AND COALESCE(re.estado_real, 'PROGRAMADO') != 'CANCELADO'
          AND (
            COALESCE(re.estado_real, 'PROGRAMADO') != 'REEMPLAZADO'
            OR COALESCE((re.json_field->>'es_relevo_maquina')::boolean, false) = true
          )
        ORDER BY re.id_equipo, re.id_rel_equipo DESC;
      `;
      const eqRes = await db.query(eqSql, [id_proyecto]);
      let equipos = eqRes.rows;
      if (equipos.length > 1) {
        // SPEC-088 INV-11: Control estricto de periodo de asignación por fecha_reporte o fecha solicitada
        const fechaRef = (req.query.fecha || req.query.fecha_reporte || '').trim() || new Date(Date.now() - 3 * 3600 * 1000).toISOString().slice(0, 10);
        const vigentesFecha = equipos.filter(eq =>
          (!eq.fecha_ini_cl || fechaRef >= eq.fecha_ini_cl) &&
          (!eq.fecha_fin_cl || fechaRef <= eq.fecha_fin_cl)
        );
        if (vigentesFecha.length > 0) equipos = vigentesFecha;
      }

      // SPEC-136: Erradicación total de fallbacks a json_field (crm_v1 / ejecucion_v1).
      // La flota operativa se rige única y exclusivamente por tpry_rel_equipo relacional.

      // 1.3 Consultar personal / tripulación asignada (DEDUPLICADA por id_user y equipo, proyectando fechas de turno)
      const perSql = `
        SELECT * FROM (
          SELECT DISTINCT ON (rp.id_user, COALESCE(rp.id_equipo, 0))
            rp.id_rel_persona,
            rp.id_user,
            rp.id_equipo,
            rp.rol_asignado,
            rp.orden_turno,
            to_char(rp.fecha_plan_ini AT TIME ZONE 'America/Santiago', 'YYYY-MM-DD') AS fecha_plan_ini,
            to_char(rp.fecha_plan_fin AT TIME ZONE 'America/Santiago', 'YYYY-MM-DD') AS fecha_plan_fin,
            u.name_frst,
            u.apellido_pat,
            u.apellido_mat,
            u.email,
            u.rut
          FROM tpry_rel_persona rp
          JOIN tsec_users u ON rp.id_user = u.id_user
          WHERE rp.id_proyecto = $1
            AND COALESCE(rp.estado_real, 'PROGRAMADO') NOT IN ('CANCELADO', 'REEMPLAZADO')
          ORDER BY rp.id_user, COALESCE(rp.id_equipo, 0), rp.id_rel_persona DESC
        ) sub
        ORDER BY sub.id_rel_persona ASC;
      `;
      const perRes = await db.query(perSql, [id_proyecto]);
      let personas = perRes.rows;

      // SPEC-144 INV-REP-RELEVO-01 & INV-REP-RELEVO-02:
      // Priorizar en el orden de personas al operador conectado en sesión (id_user) o al que tenga turno vigente según fecha_reporte
      const idUserReq = req.query.id_user ? parseInt(req.query.id_user, 10) : (req.user?.id_user || null);
      const fechaReporteRef = (req.query.fecha_reporte || req.query.fecha || '').trim() || new Date(Date.now() - 3 * 3600 * 1000).toISOString().slice(0, 10);
      if (personas.length > 1) {
        personas.sort((a, b) => {
          const aEsOp = String(a.rol_asignado || '').toUpperCase().includes('OPERADOR') || String(a.rol_asignado || '').toUpperCase().includes('CHOFER');
          const bEsOp = String(b.rol_asignado || '').toUpperCase().includes('OPERADOR') || String(b.rol_asignado || '').toUpperCase().includes('CHOFER');
          
          // 1. Prioridad 1: Coincidencia con usuario logueado en la PWA si es operador
          const aEsUser = idUserReq && Number(a.id_user) === idUserReq && aEsOp;
          const bEsUser = idUserReq && Number(b.id_user) === idUserReq && bEsOp;
          if (aEsUser && !bEsUser) return -1;
          if (!aEsUser && bEsUser) return 1;

          // 2. Prioridad 2: Vigencia de turno para la fecha del report
          const aEnFecha = aEsOp && (!a.fecha_plan_ini || fechaReporteRef >= a.fecha_plan_ini) && (!a.fecha_plan_fin || fechaReporteRef <= a.fecha_plan_fin);
          const bEnFecha = bEsOp && (!b.fecha_plan_ini || fechaReporteRef >= b.fecha_plan_ini) && (!b.fecha_plan_fin || fechaReporteRef <= b.fecha_plan_fin);
          if (aEnFecha && !bEnFecha) return -1;
          if (!aEnFecha && bEnFecha) return 1;

          // 3. Prioridad 3: Menor orden de turno (titular 1 primero)
          const ordA = Number(a.orden_turno || 1);
          const ordB = Number(b.orden_turno || 1);
          if (ordA !== ordB) return ordA - ordB;

          return a.id_rel_persona - b.id_rel_persona;
        });
      }

      // Fallback 1: Si no hay personas asignadas en tpry_rel_persona, buscar en tequ_log_desplazamiento
      if (personas.length === 0) {
        const viajeChoferRes = await db.query(`
          SELECT DISTINCT ON (u.id_user)
            1 AS id_rel_persona,
            u.id_user,
            'OPERADOR' AS rol_asignado,
            u.name_frst,
            u.apellido_pat,
            u.apellido_mat,
            u.email,
            u.rut
          FROM tequ_log_desplazamiento d
          JOIN tsec_users u ON d.id_user_chofer = u.id_user
          WHERE d.id_proyecto = $1
          ORDER BY u.id_user, d.id_log_desplazamiento DESC
        `, [id_proyecto]);
        if (viajeChoferRes.rows.length > 0) {
          personas = viajeChoferRes.rows;
        }
      }

      // 1.3.B SPEC-136: Vinculación determinista Equipo <-> Operador desde tequ_log_desplazamiento (Cero JSON)
      const eqToUserMap = new Map();
      const userToEqMap = new Map();
      const registrarVinculoEqUser = (idEqRaw, idUserRaw) => {
        const eqN = Number(idEqRaw);
        const usN = Number(idUserRaw);
        if (!eqN || !usN) return;
        if (!eqToUserMap.has(eqN)) eqToUserMap.set(eqN, usN);
        if (!userToEqMap.has(usN)) userToEqMap.set(usN, eqN);
      };

      try {
        const despRes = await db.query(`
          SELECT id_equipo, id_user_chofer
          FROM tequ_log_desplazamiento
          WHERE id_proyecto = $1 AND id_equipo IS NOT NULL AND id_user_chofer IS NOT NULL
          ORDER BY id_log_desplazamiento DESC
        `, [id_proyecto]);
        despRes.rows.forEach(d => registrarVinculoEqUser(d.id_equipo, d.id_user_chofer));
      } catch (errDesp) {
        console.warn('[getReportContexto] Error consultando tequ_log_desplazamiento:', errDesp.message);
      }

      personas = personas.map(p => {
        const nombreCompleto = [p.name_frst, p.apellido_pat, p.apellido_mat].filter(Boolean).join(' ').trim();
        const idEqVinc = userToEqMap.get(Number(p.id_user)) || null;
        return {
          ...p,
          nombre_completo: nombreCompleto || p.email || `Usuario #${p.id_user}`,
          rol: p.rol_asignado || 'OPERADOR',
          id_equipo: idEqVinc
        };
      });

      equipos = equipos.map(eq => {
        const idUsVinc = eqToUserMap.get(Number(eq.id_equipo)) || null;
        const perMatch = idUsVinc ? personas.find(p => Number(p.id_user) === Number(idUsVinc)) : null;
        return {
          ...eq,
          id_user_operador: idUsVinc,
          operador_nombre: perMatch?.nombre_completo || null
        };
      });

      // 1.4 Consultar reports ya emitidos para esta OT
      const repSql = `
        SELECT 
          id_reporte_avance,
          id_equipo,
          dia_correlativo,
          fecha_reporte,
          folio_fisico,
          horometro_inicio,
          horometro_termino,
          horometro_superestructura_ini,
          horometro_superestructura_fin,
          horas_operadas,
          horas_facturables,
          horas_sobretiempo,
          estado_reporte,
          cliente_nombre,
          fecha_registro,
          token_report
        FROM tedp_reporte_avance
        WHERE id_proyecto = $1
          AND COALESCE(estado_reporte, '') != 'ANULADO'
          AND (token_report IS NULL OR token_report NOT LIKE 'FLT-%')
        ORDER BY fecha_reporte ASC, dia_correlativo ASC, id_reporte_avance ASC;
      `;
      const repRes = await db.query(repSql, [id_proyecto]);
      const reports = repRes.rows;

      // 1.5 REQ-1060 / SPEC-088: Resolución CANÓNICA de jornada activa y equipo (INV-3, INV-4)
      const idUserSolicitante = req.query.id_user ? parseInt(req.query.id_user, 10) : null;
      const idEquipoDeUsuario = idUserSolicitante ? (userToEqMap.get(idUserSolicitante) || null) : null;
      const idEquipoSolicitado = id_equipo ? parseInt(id_equipo, 10) : idEquipoDeUsuario;
      const { jornada: jornadaResuelta, abiertas: jornadasAbiertas } = await resolverJornadaActiva(db, id_proyecto, {
        id_reporte_avance: req.query.id_reporte_avance ? parseInt(req.query.id_reporte_avance, 10) : null,
        id_equipo: idEquipoSolicitado,
        id_user: idUserSolicitante,
        equipos_validos: equipos.map(e => Number(e.id_equipo))
      });
      let jornadaActiva = jornadaResuelta;

      let targetIdEquipo = null;
      if (idEquipoSolicitado && equipos.some(e => Number(e.id_equipo) === idEquipoSolicitado)) {
        targetIdEquipo = idEquipoSolicitado;
        if (jornadaActiva && jornadaActiva.id_equipo && Number(jornadaActiva.id_equipo) !== targetIdEquipo && equipos.length > 1) {
          jornadaActiva = null;
        }
      } else if (jornadaActiva && jornadaActiva.id_equipo) {
        targetIdEquipo = Number(jornadaActiva.id_equipo);
      } else if (idEquipoDeUsuario && equipos.some(e => Number(e.id_equipo) === idEquipoDeUsuario)) {
        targetIdEquipo = idEquipoDeUsuario;
      } else if (equipos.length > 0) {
        targetIdEquipo = Number(equipos[0].id_equipo);
      }
      // Si la jornada abierta usa un equipo fuera de la lista de la OT, se agrega para que la UI lo muestre
      if (targetIdEquipo && !equipos.some(e => Number(e.id_equipo) === targetIdEquipo)) {
        const extraEq = await db.query(
          `SELECT id_equipo, patente, modelo, marca, COALESCE(tipo_equipo, 'GRUAS TELESCOPICAS') AS tipo_equipo, COALESCE((json_data->>'horometro')::numeric, 0) AS horometro_base, 'ARRIBADO' AS estado_operativo FROM tequ_equipo WHERE id_equipo = $1`,
          [targetIdEquipo]
        );
        if (extraEq.rows.length > 0) equipos.push(extraEq.rows[0]);
      }
      const equipoCorregido = Boolean(idEquipoSolicitado && targetIdEquipo && idEquipoSolicitado !== targetIdEquipo);
      if (equipoCorregido) {
        console.warn(`[REQ-1060][EQUIPO_CORREGIDO] OT ${id_proyecto}: solicitado ${idEquipoSolicitado} -> canónico ${targetIdEquipo} (jornada ${jornadaActiva?.id_reporte_avance || 'ninguna'})`);
      }

      const reportsDelEquipo = targetIdEquipo ? reports.filter(r => Number(r.id_equipo) === targetIdEquipo && r.estado_reporte !== 'JORNADA_EN_CURSO') : reports.filter(r => r.estado_reporte !== 'JORNADA_EN_CURSO');

      let diaSugerido = 1;
      let horometroSugerido = null;
      let odometroSugerido = null;

      if (reportsDelEquipo.length > 0) {
        const maxDia = Math.max(...reportsDelEquipo.map(r => Number(r.dia_correlativo) || 0), reportsDelEquipo.length);
        diaSugerido = maxDia + 1;
        const ultimoReport = reportsDelEquipo[reportsDelEquipo.length - 1];
        if (ultimoReport.horometro_termino) {
          horometroSugerido = Number(ultimoReport.horometro_termino);
        }
        if (ultimoReport.odometro_termino) {
          odometroSugerido = Number(ultimoReport.odometro_termino);
        }
      } else if (targetIdEquipo) {
        const eqMatch = equipos.find(e => Number(e.id_equipo) === targetIdEquipo);
        if (eqMatch) {
          if (eqMatch.horometro_grua_llegada) {
            horometroSugerido = Number(eqMatch.horometro_grua_llegada);
          } else if (eqMatch.horometro_viaje_llegada || eqMatch.horometro_viaje_salida) {
            horometroSugerido = Number(eqMatch.horometro_viaje_llegada || eqMatch.horometro_viaje_salida);
          } else if (eqMatch.horometro_base) {
            horometroSugerido = Number(eqMatch.horometro_base);
          }
          if (eqMatch.km_final || eqMatch.km_inicial) {
            odometroSugerido = Number(eqMatch.km_final || eqMatch.km_inicial);
          }
        }
      }

      // Horas mínimas contractuales configuradas en la propuesta / OT (REQ-1100: cotización enviada vigente)
      const eqRelCtx = await cargarEquiposRelacionalesOT(db, id_proyecto);
      const modalidadCobro = resolverModalidadCobroOT(proyecto.json_field || {}, targetIdEquipo, eqRelCtx);
      let horasMinimas = modalidadCobro === 'VALOR_FIJO' ? 0 : resolverPisoMinimoContractualOT(proyecto.json_field || {}, targetIdEquipo, eqRelCtx);

      // Sincronizar jornada en curso si tenía un piso antiguo o unidad incorrecta
      if (jornadaActiva && (Number(jornadaActiva.horas_minimas) !== Number(horasMinimas) || (modalidadCobro === 'VALOR_FIJO' && (jornadaActiva.unidad_cobro !== 'VALOR_FIJO' || Number(jornadaActiva.horas_facturables || 0) !== 0 || Number(jornadaActiva.horas_sobretiempo || 0) !== 0)))) {
        jornadaActiva.horas_minimas = horasMinimas;
        jornadaActiva.unidad_cobro = modalidadCobro;
        if (modalidadCobro === 'VALOR_FIJO') {
          jornadaActiva.horas_facturables = 0;
          jornadaActiva.horas_sobretiempo = 0;
          await db.query('UPDATE tedp_reporte_avance SET horas_minimas = 0, unidad_cobro = $1, horas_facturables = 0, horas_sobretiempo = 0 WHERE id_reporte_avance = $2', [modalidadCobro, jornadaActiva.id_reporte_avance]);
        } else {
          await db.query('UPDATE tedp_reporte_avance SET horas_minimas = $1, unidad_cobro = $2 WHERE id_reporte_avance = $3', [horasMinimas, modalidadCobro, jornadaActiva.id_reporte_avance]);
        }
      }

      // Calcular total de días autorizados de la OT (Spec 63 / REQ-042)
      const maxDiaHistorico = reportsDelEquipo.reduce((m, r) => Math.max(m, Number(r.dia_correlativo || 0)), 0);
      const totalDiasOT = calcularCupoDiasHabiles(proyecto, maxDiaHistorico);

      // Reports de faena que consumen cuota (excluyendo FLETE y jornadas en curso)
      const cantReportesTerminados = reportsDelEquipo.filter(r => 
        r.estado_reporte !== 'JORNADA_EN_CURSO' &&
        (!r.token_report || !r.token_report.startsWith('FLT-'))
      ).length;
      const servicioConcluido = cantReportesTerminados >= totalDiasOT;

      res.json({
        success: true,
        data: {
          proyecto,
          equipos,
          id_equipo_seleccionado: targetIdEquipo,
          id_equipo_solicitado: idEquipoSolicitado,
          equipo_corregido: equipoCorregido,
          jornadas_abiertas: (jornadasAbiertas || []).map(a => ({
            id_reporte_avance: a.id_reporte_avance,
            folio_report: construirFolioReportCanonico(proyecto.codi_proyecto, id_proyecto, a.dia_correlativo),
            id_equipo: a.id_equipo,
            id_user_operador: a.id_user_operador,
            fecha_reporte_str: a.fecha_reporte_str,
            hora_inicio_str: a.hora_inicio_str,
            es_dia_anterior: a.es_dia_anterior
          })),
          fecha_hoy: fechaHoyChile(),
          personas: personas,
          reports: reports.map(r => ({
            ...r,
            folio_report: construirFolioReportCanonico(proyecto.codi_proyecto, id_proyecto, r.dia_correlativo)
          })),
          reports_equipo: reportsDelEquipo.map(r => ({
            ...r,
            folio_report: construirFolioReportCanonico(proyecto.codi_proyecto, id_proyecto, r.dia_correlativo)
          })),
          dia_sugerido: diaSugerido,
          horometro_sugerido: null,
          odometro_sugerido: odometroSugerido,
          horas_minimas: horasMinimas,
          jornada_activa: jornadaActiva
            ? normalizarFotosReportRow({
                ...jornadaActiva,
                folio_report: construirFolioReportCanonico(proyecto.codi_proyecto, id_proyecto, jornadaActiva.dia_correlativo)
              })
            : null,
          total_dias: totalDiasOT,
          dias_reportados: cantReportesTerminados,
          servicio_concluido: servicioConcluido,
          es_ultimo_dia: diaSugerido >= totalDiasOT
        }
      });
    } catch (err) {
      console.error('Error al obtener contexto de report diario:', err);
      res.status(500).json({ error: err.message });
    }
  },

  // 1.B Registrar Inicio de Jornada (Momento 1: Control de Flota - Interno GSP)
  async guardarInicioJornada(req, res) {
    try {
      const {
        id_proyecto,
        id_equipo,
        id_user_operador,
        id_user_rigger,
        dia_correlativo,
        fecha_reporte,
        hora_inicio,
        horometro_inicio,
        horometro_superestructura_ini,
        odometro_inicio,
        folio_fisico,
        foto_tablero_inicio,
        foto_odometro_inicio,
        id_doc_foto_inicio,
        id_doc_foto_odometro_inicio
      } = req.body;

      const folioNormIni = normalizarFolioFisico(folio_fisico);
      if (!folioNormIni.valid) {
        return res.status(400).json({ success: false, error: folioNormIni.error });
      }
      const horoSuperIniVal = parseNumNullable(horometro_superestructura_ini ?? req.body.horometro_superestructura_inicio);

      const idDocFotoIni = id_doc_foto_inicio ? Number(id_doc_foto_inicio) || null : null;
      const idDocOdoIni = id_doc_foto_odometro_inicio ? Number(id_doc_foto_odometro_inicio) || null : null;
      const fotoTableroIniFinal = resolverUrlFotoReport(foto_tablero_inicio, idDocFotoIni) || null;
      const fotoOdometroIniFinal = resolverUrlFotoReport(foto_odometro_inicio, idDocOdoIni) || null;

      if (!id_proyecto || !fecha_reporte || !id_user_operador) {
        return res.status(400).json({ error: 'id_proyecto, fecha_reporte y id_user_operador son requeridos' });
      }
      // REQ-1060 / INV-4: la jornada SIEMPRE se guarda con un equipo explícito (sin equipo nunca sería recuperable)
      if (!id_equipo) {
        return res.status(400).json({
          success: false,
          codigo: 'EQUIPO_REQUERIDO',
          error: 'La OT no tiene una grúa asignada para registrar la jornada. Contacte a Control de Gestión.'
        });
      }

      // SPEC-088 INV-16 / REQ-1203: Ejecutar rollover 12h antes de evaluar jornada abierta
      try {
        await ejecutarRolloverJornadasProyecto(db, id_proyecto);
      } catch (rollErr) {
        console.warn('[ROLLOVER-INICIO] Aviso:', rollErr.message);
      }

      const fechaBase = fecha_reporte.split('T')[0];
      const fecha_inicio_servicio = hora_inicio ? `${fechaBase} ${hora_inicio}:00` : null;

      // Resolver modalidad y pisoMinimo contractual del Estructurador Comercial de la OT (REQ-1100 / SPEC-088)
      let horasMinimasOT = 8.0;
      let modalidadCobroOT = 'HRS_DIA';
      try {
        const pryRes = await db.query('SELECT json_field FROM tpry_proyecto WHERE id_proyecto = $1', [id_proyecto]);
        if (pryRes.rows.length > 0) {
          const eqRelIni = await cargarEquiposRelacionalesOT(db, id_proyecto);
          modalidadCobroOT = resolverModalidadCobroOT(pryRes.rows[0].json_field || {}, id_equipo, eqRelIni);
          horasMinimasOT = modalidadCobroOT === 'VALOR_FIJO' ? 0.0 : resolverPisoMinimoContractualOT(pryRes.rows[0].json_field || {}, id_equipo, eqRelIni);
        }
      } catch (e) {
        console.warn('Error resolviendo pisoMinimo en guardarInicioJornada:', e.message);
      }

      const deviceTs = req.body.device_timestamp ? new Date(req.body.device_timestamp) : null;

      // REQ-1476 / SPEC-006 v1.5: Validación incremental de horómetro y odómetro al inicio de jornada
      if (id_equipo && (horometro_inicio !== undefined && horometro_inicio !== null && horometro_inicio !== '')) {
        const eqAcumRes = await db.query(
          `SELECT COALESCE(horometro_grua_acumulado, 0) AS h_grua, COALESCE(odometro_acumulado, 0) AS odo,
                  (SELECT MAX(horometro_termino) FROM tedp_reporte_avance WHERE id_equipo = $1 AND horometro_termino IS NOT NULL AND COALESCE(estado_reporte, '') != 'ANULADO') AS max_rep_horo
           FROM tequ_equipo WHERE id_equipo = $1`,
          [id_equipo]
        );
        if (eqAcumRes.rows.length > 0) {
          const rowAcum = eqAcumRes.rows[0];
          const minHoro = Math.max(Number(rowAcum.h_grua || 0), Number(rowAcum.max_rep_horo || 0));
          if (minHoro > 0 && Number(horometro_inicio) < minHoro) {
            console.warn(`[REQ-1185] Horómetro inicio (${horometro_inicio} hrs) menor al acumulado (${minHoro} hrs) para equipo ${id_equipo}. Restricción deshabilitada por contingencia.`);
          }
          // REQ-1143 / SPEC-006 v1.6: Deshabilitación temporal de validación incremental de odómetro al inicio
          if (odometro_inicio !== undefined && odometro_inicio !== null && odometro_inicio !== '' && Number(rowAcum.odo) > 0 && Number(odometro_inicio) < Number(rowAcum.odo)) {
            console.warn(`[REQ-1143] Odómetro inicio (${odometro_inicio} km) menor al acumulado (${rowAcum.odo} km) para equipo ${id_equipo}. Se permite registro temporalmente.`);
          }
        }
      }

      // REQ-1060 / SPEC-088 INV-16: Resolver jornada abierta sin bloqueo matinal 409
      const forzarNuevaJornada = req.body.forzar_nueva_jornada === true || req.body.forzar_nueva_jornada === 'true';
      const { jornada: jornadaExistente } = await resolverJornadaActiva(db, id_proyecto, {
        id_equipo,
        id_user: id_user_operador
      });
      if (jornadaExistente && Number(jornadaExistente.id_equipo) !== Number(id_equipo)) {
        console.warn(`[REQ-1060][INICIO] OT ${id_proyecto}: jornada ${jornadaExistente.id_reporte_avance} abierta con eq ${jornadaExistente.id_equipo}, inicio solicitado con eq ${id_equipo}.`);
        if (Number(jornadaExistente.id_user_operador) === Number(id_user_operador)) {
          return res.status(409).json({
            success: false,
            codigo: 'JORNADA_ABIERTA_OTRO_EQUIPO',
            id_reporte_avance: jornadaExistente.id_reporte_avance,
            id_equipo: jornadaExistente.id_equipo,
            fecha_reporte: jornadaExistente.fecha_reporte_str,
            error: `Ya tiene una jornada abierta en esta OT (registro ${jornadaExistente.id_reporte_avance}, ${jornadaExistente.fecha_reporte_str}). Vuelva a abrir el Report para registrar su término.`
          });
        }
      }
      const existRes = { rows: [] };
      if (jornadaExistente && Number(jornadaExistente.id_equipo) === Number(id_equipo)) {
        if (forzarNuevaJornada) {
          const prevAj = typeof jornadaExistente.ajustes_analista === 'string'
            ? (() => { try { return JSON.parse(jornadaExistente.ajustes_analista || '{}'); } catch (_) { return {}; } })()
            : (jornadaExistente.ajustes_analista && typeof jornadaExistente.ajustes_analista === 'object' ? jornadaExistente.ajustes_analista : {});
          const ajCierreVol = {
            ...prevAj,
            cierre_automatico_sistema: true,
            motivo_cierre_auto: 'AVANCE_VOLUNTARIO_TERRENO',
            sin_firma_mandante: true,
            requiere_revision_pmo: true,
            fecha_cierre_auto: new Date().toISOString()
          };
          await db.query(
            `UPDATE tedp_reporte_avance
             SET estado_reporte = 'CERRADO_POR_DEFECTO',
                 estado_jornada = 'CONCLUIDO',
                 fecha_termino_servicio = COALESCE(fecha_termino_servicio, CURRENT_TIMESTAMP),
                 horas_facturables = CASE WHEN $3 = 'VALOR_FIJO' THEN 0 ELSE horas_facturables END,
                 horas_sobretiempo = CASE WHEN $3 = 'VALOR_FIJO' THEN 0 ELSE horas_sobretiempo END,
                 horas_minimas = CASE WHEN $3 = 'VALOR_FIJO' THEN 0 ELSE horas_minimas END,
                 unidad_cobro = CASE WHEN $3 = 'VALOR_FIJO' THEN 'VALOR_FIJO' ELSE unidad_cobro END,
                 ajustes_analista = $1::jsonb
             WHERE id_reporte_avance = $2`,
            [JSON.stringify(ajCierreVol), jornadaExistente.id_reporte_avance, modalidadCobroOT]
          );
        } else {
          existRes.rows.push({ id_reporte_avance: jornadaExistente.id_reporte_avance });
        }
      }

      let reportRow;
      if (existRes.rows.length > 0) {
        const updateSql = `
          UPDATE tedp_reporte_avance SET
            id_user_operador = $18,
            id_user_rigger = $1,
            dia_correlativo = COALESCE($2, dia_correlativo),
            fecha_reporte = $3,
            fecha_inicio_servicio = $4,
            horometro_inicio = $5,
            odometro_inicio = $6,
            horometro_superestructura_ini = COALESCE($15, horometro_superestructura_ini),
            folio_fisico = CASE WHEN $16::boolean THEN $17 ELSE folio_fisico END,
            foto_tablero_inicio = COALESCE($7, foto_tablero_inicio),
            foto_odometro_inicio = COALESCE($8, foto_odometro_inicio),
            horas_minimas = $9,
            unidad_cobro = $10,
            horas_facturables = CASE WHEN $10 = 'VALOR_FIJO' THEN 0 ELSE horas_facturables END,
            horas_sobretiempo = CASE WHEN $10 = 'VALOR_FIJO' THEN 0 ELSE horas_sobretiempo END,
            device_timestamp = COALESCE($11, device_timestamp),
            id_doc_foto_inicio = COALESCE($12, id_doc_foto_inicio),
            id_doc_foto_odometro_inicio = COALESCE($13, id_doc_foto_odometro_inicio),
            estado_jornada = 'JORNADA_EN_CURSO'
          WHERE id_reporte_avance = $14
          RETURNING *;
        `;
        const upRes = await db.query(updateSql, [
          id_user_rigger || null,
          dia_correlativo || null,
          fecha_reporte,
          fecha_inicio_servicio,
          horometro_inicio || null,
          odometro_inicio || null,
          fotoTableroIniFinal,
          fotoOdometroIniFinal,
          horasMinimasOT,
          modalidadCobroOT,
          deviceTs,
          idDocFotoIni,
          idDocOdoIni,
          existRes.rows[0].id_reporte_avance,
          horoSuperIniVal,
          folioNormIni.provided,
          folioNormIni.value,
          id_user_operador
        ]);
        reportRow = upRes.rows[0];
      } else {
        // Validación estricta de cuota fail-closed (Spec 63 / REQ-042)
        const proyCupo = await db.query('SELECT json_field, fecha_plan_ini, fecha_plan_fin FROM tpry_proyecto WHERE id_proyecto = $1', [id_proyecto]);
        if (proyCupo.rows.length === 0) {
          return res.status(404).json({ error: 'Proyecto no encontrado para validar cuota operacional' });
        }
        const totalDiasPermitidos = calcularCupoDiasHabiles(proyCupo.rows[0]);
        const reportesConsumidos = await getReportesConsumidosOT(id_proyecto, db);
        if (reportesConsumidos >= totalDiasPermitidos) {
          console.warn(`[FAIL-OPEN SPEC-133] OT ${id_proyecto} sobrepasando días cotizados (${reportesConsumidos}/${totalDiasPermitidos}). Se autoriza emisión de jornada adicional para captura de firma mandante.`);
        }

        // Asegurar dia_correlativo libre de colisiones tras posible rollover previo
        let diaCorrelativoInsert = Number(dia_correlativo) || 1;
        const diaCheckRes = await db.query(
          `SELECT COALESCE(MAX(dia_correlativo), 0) AS max_d,
                  BOOL_OR(dia_correlativo = $3) AS ya_existe
           FROM tedp_reporte_avance
           WHERE id_proyecto = $1
             AND id_equipo = $2
             AND COALESCE(estado_reporte, '') != 'ANULADO'
             AND (token_report IS NULL OR token_report NOT LIKE 'FLT-%')`,
          [id_proyecto, id_equipo, diaCorrelativoInsert]
        );
        if (diaCheckRes.rows[0]?.ya_existe) {
          diaCorrelativoInsert = Number(diaCheckRes.rows[0].max_d || 0) + 1;
        }

        const token_report = crypto.randomBytes(24).toString('hex');
        const insertSql = `
          INSERT INTO tedp_reporte_avance (
            id_proyecto,
            id_equipo,
            id_user_operador,
            id_user_rigger,
            dia_correlativo,
            fecha_reporte,
            unidad_cobro,
            fecha_inicio_servicio,
            horometro_inicio,
            odometro_inicio,
            horometro_superestructura_ini,
            folio_fisico,
            foto_tablero_inicio,
            foto_odometro_inicio,
            id_doc_foto_inicio,
            id_doc_foto_odometro_inicio,
            token_report,
            horas_minimas,
            horas_facturables,
            horas_sobretiempo,
            device_timestamp,
            estado_reporte,
            estado_jornada,
            fecha_registro
          ) VALUES (
            $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $18, $19, $11, $12, $13, $14, $15, $16, 0, 0, $17, 'JORNADA_EN_CURSO', 'JORNADA_EN_CURSO', CURRENT_TIMESTAMP
          ) RETURNING *;
        `;
        const inRes = await db.query(insertSql, [
          id_proyecto,
          id_equipo || null,
          id_user_operador,
          id_user_rigger || null,
          diaCorrelativoInsert,
          fecha_reporte,
          modalidadCobroOT,
          fecha_inicio_servicio,
          horometro_inicio || null,
          odometro_inicio || null,
          fotoTableroIniFinal,
          fotoOdometroIniFinal,
          idDocFotoIni,
          idDocOdoIni,
          token_report,
          horasMinimasOT,
          deviceTs,
          horoSuperIniVal,
          folioNormIni.value
        ]);
        reportRow = inRes.rows[0];
      }

      if (id_equipo && (horometro_inicio || odometro_inicio || horoSuperIniVal !== null)) {
        await db.query(
          `UPDATE tequ_equipo
           SET horometro_chasis_acumulado = GREATEST(COALESCE(horometro_chasis_acumulado, 0), COALESCE($1::numeric, 0)),
               horometro_grua_acumulado = GREATEST(COALESCE(horometro_grua_acumulado, 0), COALESCE($2::numeric, 0)),
               odometro_acumulado = GREATEST(COALESCE(odometro_acumulado, 0), COALESCE($3::numeric, 0)),
               fecha_ultima_lectura = CURRENT_TIMESTAMP,
               fuente_ultima_lectura = 'REPORT_INICIO'
           WHERE id_equipo = $4`,
          [parseNumNullable(horometro_inicio) || 0, horoSuperIniVal || 0, parseNumNullable(odometro_inicio) || 0, id_equipo]
        ).catch(() => {});
      }

      res.json({
        success: true,
        message: 'Inicio de Jornada registrado exitosamente en Control de Flota',
        data: reportRow
      });
    } catch (err) {
      console.error('Error al registrar inicio de jornada:', err);
      res.status(500).json({ error: err.message });
    }
  },

  // 2. Obtener todos los reports de un proyecto (Torre de Control)
  async getReportsPorProyecto(req, res) {
    try {
      const { id_proyecto } = req.params;
      if (!id_proyecto) {
        return res.status(400).json({ error: 'id_proyecto es requerido' });
      }

      // SPEC-088 INV-16 / REQ-1203: Rollover automático de jornadas >= 12h y días previos omitidos
      try {
        await ejecutarRolloverJornadasProyecto(db, id_proyecto);
      } catch (rollErr) {
        console.warn('[ROLLOVER-CONTEXTO] Aviso:', rollErr.message);
      }

      const sql = `
        SELECT 
          r.id_reporte_avance,
          r.id_proyecto,
          r.id_edp,
          r.id_equipo,
          r.id_user_operador,
          r.id_user_rigger,
          r.id_user_validador,
          r.dia_correlativo,
          r.fecha_reporte,
          to_char(r.fecha_reporte, 'YYYY-MM-DD') AS fecha_reporte_iso,
          r.unidad_cobro,
          r.incluye_flete_independiente,
          r.fecha_inicio_servicio,
          r.fecha_termino_servicio,
          to_char(r.fecha_inicio_servicio AT TIME ZONE 'America/Santiago', 'HH24:MI') AS hora_inicio,
          to_char(r.fecha_termino_servicio AT TIME ZONE 'America/Santiago', 'HH24:MI') AS hora_termino,
          r.ajustes_analista,
          r.latitud_inicio_servicio,
          r.longitud_inicio_servicio,
          r.latitud_termino_servicio,
          r.longitud_termino_servicio,
          r.horas_operadas,
          r.horas_standby,
          r.horas_standby_cliente,
          r.horas_standby_gsp,
          r.motivo_standby,
          r.horas_colacion,
          r.horas_minimas,
          r.horas_facturables,
          r.horas_sobretiempo,
          r.folio_fisico,
          r.horometro_inicio,
          r.horometro_termino,
          r.odometro_inicio,
          r.odometro_termino,
          r.horometro_superestructura_ini,
          r.horometro_superestructura_fin,
          r.foto_tablero_inicio,
          r.foto_tablero_termino,
          r.foto_odometro_inicio,
          r.foto_odometro_termino,
          r.foto_horometro,
          r.id_doc_foto_inicio,
          r.id_doc_foto_termino,
          r.id_doc_foto_odometro_inicio,
          r.id_doc_foto_odometro_termino,
          r.id_doc_firma_cliente,
          r.notas_mecanicas_gsp,
          r.observacion_trabajo,
          r.cliente_nombre,
          r.cliente_rut,
          r.cliente_cargo,
          r.cliente_firma_canvas_base64,
          r.token_report,
          r.estado_reporte,
          r.estado_jornada,
          r.fecha_registro,
          r.fecha_validacion,
          r.fecha_firma_fes,
          r.codigo_validacion_fes,
          r.id_doc_pdf,
          r.obs_validador,
          e.patente AS equipo_patente,
          e.modelo AS equipo_modelo,
          COALESCE(e.capacidad_maxima, 0) AS equipo_capacidad,
          COALESCE(e.tipo_equipo, 'Grúa') AS equipo_tipo,
          COALESCE(NULLIF(REGEXP_REPLACE(TRIM(CONCAT_WS(' ', u_op.name_frst, u_op.apellido_pat, u_op.apellido_mat)), '\\s+', ' ', 'g'), ''), u_op.email, 'Operador') AS operador_nombre,
          CASE WHEN r.id_user_rigger IS NOT NULL THEN COALESCE(NULLIF(REGEXP_REPLACE(TRIM(CONCAT_WS(' ', u_rig.name_frst, u_rig.apellido_pat, u_rig.apellido_mat)), '\\s+', ' ', 'g'), ''), u_rig.email, 'Rigger') ELSE NULL END AS rigger_nombre,
          COALESCE(NULLIF(TRIM(COALESCE(u_val.name_frst, '') || ' ' || COALESCE(u_val.apellido_pat, '')), ''), 'Analista GSP') AS validador_nombre,
          p.codi_proyecto,
          COALESCE(p.json_field->'crm_v1'->>'obra_nombre', p.json_field->>'obra_nombre', p.nombre_proyecto, 'Faena') AS obra_nombre,
          p.json_field AS proyecto_json,
          COALESCE(p.json_field->'crm_v1'->'contacto_obj'->>'correo', p.json_field->'crm_v1'->>'contacto_email', p.json_field->'crm_v1'->>'cliente_email', p.json_field->>'cliente_email', '') AS cliente_email,
          COALESCE(p.json_field->'crm_v1'->'contacto_obj'->>'telefono', p.json_field->'crm_v1'->>'representante_telefono', p.json_field->'crm_v1'->>'telefono_contacto', p.json_field->'cliente'->>'telefono', '') AS cliente_telefono,
          edp.numero_edp,
          edp.estado_edp,
          edp.tipo_emision AS tipo_emision_edp,
          edp.correlativo_edp,
          edp.folio_factura_erp,
          (
            SELECT COALESCE(
              json_agg(
                json_build_object(
                  'id_edp', ei.id_edp,
                  'numero_edp', ei.numero_edp,
                  'estado_edp', ei.estado_edp,
                  'fecha_emision', ei.fecha_emision
                )
                ORDER BY ei.correlativo_edp ASC, ei.id_edp ASC
              ),
              '[]'::json
            )
            FROM tedp_estado_pago_reporte epr
            JOIN tedp_estado_pago ei ON epr.id_edp = ei.id_edp
            WHERE epr.id_reporte_avance = r.id_reporte_avance
              AND ei.naturaleza_edp = 'INFORMATIVO'
              AND COALESCE(ei.estado_edp, '') != 'ANULADO'
          ) AS edps_informativos,
          CASE WHEN edp.id_edp IS NOT NULL AND COALESCE(edp.estado_edp, '') != 'ANULADO' THEN edp.id_edp ELSE NULL END AS edp_id_activo,
          CASE 
            WHEN (edp.id_edp IS NOT NULL AND COALESCE(edp.estado_edp, '') != 'ANULADO' AND UPPER(COALESCE(edp.naturaleza_edp, 'DE_COBRO')) = 'DE_COBRO')
              OR EXISTS (
                SELECT 1 FROM tedp_estado_pago_reporte epr_b
                JOIN tedp_estado_pago ei_b ON epr_b.id_edp = ei_b.id_edp
                WHERE epr_b.id_reporte_avance = r.id_reporte_avance
                  AND COALESCE(ei_b.estado_edp, '') != 'ANULADO'
                  AND UPPER(COALESCE(ei_b.naturaleza_edp, 'DE_COBRO')) = 'DE_COBRO'
              ) THEN true
            ELSE false
          END AS bloqueado_por_edp,
          its_rel.estado_its AS estado_its_proyecto
        FROM tedp_reporte_avance r
        JOIN tpry_proyecto p ON r.id_proyecto = p.id_proyecto
        LEFT JOIN tpar_empresas clt ON p.id_empresa_cliente = clt.id_empresa
        LEFT JOIN tequ_equipo e ON r.id_equipo = e.id_equipo
        LEFT JOIN tsec_users u_op ON r.id_user_operador = u_op.id_user
        LEFT JOIN tsec_users u_rig ON r.id_user_rigger = u_rig.id_user
        LEFT JOIN tsec_users u_val ON r.id_user_validador = u_val.id_user
        LEFT JOIN tedp_estado_pago edp ON r.id_edp = edp.id_edp
        LEFT JOIN LATERAL (
          SELECT i.id_its, i.folio_its, i.estado_its
          FROM tits_jornada_detalle jd
          INNER JOIN tits_informe_termino i ON jd.id_its = i.id_its
          WHERE jd.id_reporte_avance = r.id_reporte_avance
            AND UPPER(COALESCE(i.estado_its, '')) IN ('EN_REVISION_OPERACIONES', 'EN_REVISION_CONTABILIDAD', 'CONCLUIDO', 'APROBADO', 'RECIBIDO_CONTABILIDAD')
          ORDER BY i.id_its DESC
          LIMIT 1
        ) its_rel ON TRUE
        WHERE r.id_proyecto = $1
          AND COALESCE(r.estado_reporte, '') != 'ANULADO'
        ORDER BY r.fecha_reporte ASC, r.dia_correlativo ASC;
      `;
      const [result, viajesRes, catalogoTarifas, eqRelProy] = await Promise.all([
        db.query(sql, [id_proyecto]),
        db.query('SELECT * FROM tequ_log_desplazamiento WHERE id_proyecto = $1 ORDER BY id_log_desplazamiento ASC', [id_proyecto]),
        obtenerTarifasDesdeBD(),
        cargarEquiposRelacionalesOT(db, id_proyecto)
      ]);
      const viajesProyecto = viajesRes.rows || [];
      const rowsEnriquecidos = asignarFoliosConTramosIntradia(result.rows.map(r => {
        const { proyecto_json, estado_its_proyecto, ...rest } = r;
        const fIso = r.fecha_reporte_iso || (r.fecha_reporte ? new Date(r.fecha_reporte).toISOString().split('T')[0] : '');
        const docsFecha = Array.isArray(proyecto_json?.documentos_por_dia?.[fIso]) ? proyecto_json.documentos_por_dia[fIso] : [];
        const docsRep = Array.isArray(r.ajustes_analista?.documentos_dia) ? r.ajustes_analista.documentos_dia : [];
        const vistos = new Set();
        const documentosDia = [];
        for (const d of [...docsFecha, ...docsRep]) {
          if (!d) continue;
          const k = d.id_doc ? `id:${d.id_doc}` : `nm:${d.nombre_archivo || d.titulo}`;
          if (!vistos.has(k)) {
            vistos.add(k);
            documentosDia.push(d);
          }
        }
        const estadoItsNorm = String(estado_its_proyecto || '').toUpperCase();
        return normalizarFotosReportRow({
          ...rest,
          folio_report: construirFolioReportCanonico(r.codi_proyecto, r.id_proyecto, r.dia_correlativo),
          estado_its: estado_its_proyecto || null,
          bloqueado_costos_its: ['CONCLUIDO', 'APROBADO', 'RECIBIDO_CONTABILIDAD'].includes(estadoItsNorm),
          requiere_revision_pmo: r.estado_reporte === 'CERRADO_POR_DEFECTO' || Boolean(r.ajustes_analista?.requiere_revision_pmo),
          documentos_dia: documentosDia,
          liquidacion_personal_dia: construirLiquidacionPersonalDiaReport({
            rep: { ...r, equipos_relacionales: eqRelProy },
            proyectoJson: proyecto_json,
            viajesProyecto,
            catalogoTarifas
          })
        });
      }));
      res.json({ success: true, data: rowsEnriquecidos });
    } catch (err) {
      console.error('Error al obtener reports de proyecto:', err);
      res.status(500).json({ error: err.message });
    }
  },

  // 2.1 Obtener bandeja consolidada de pendientes para el Analista de Control de Gestión (PMO)
  async getPendientesAnalista(req, res) {
    try {
      // 1. Reports de terreno (pendientes primero, luego validados recientes)
      const repsQuery = `
        SELECT 
          ra.id_reporte_avance,
          ra.id_proyecto,
          ra.id_equipo,
          ra.id_user_operador,
          ra.id_user_rigger,
          ra.dia_correlativo,
          ra.fecha_reporte,
          ra.fecha_inicio_servicio,
          ra.fecha_termino_servicio,
          to_char(ra.fecha_inicio_servicio AT TIME ZONE 'America/Santiago', 'HH24:MI') AS hora_inicio,
          to_char(ra.fecha_termino_servicio AT TIME ZONE 'America/Santiago', 'HH24:MI') AS hora_termino,
          ra.horas_operadas,
          ra.horas_facturables,
          ra.horas_minimas,
          ra.horas_colacion,
          ra.folio_fisico,
          ra.horometro_inicio,
          ra.horometro_termino,
          ra.odometro_inicio,
          ra.odometro_termino,
          ra.horometro_superestructura_ini,
          ra.horometro_superestructura_fin,
          ra.foto_horometro,
          ra.foto_tablero_inicio,
          ra.foto_tablero_termino,
          ra.id_doc_foto_inicio,
          ra.id_doc_foto_termino,
          ra.id_doc_foto_odometro_inicio,
          ra.id_doc_foto_odometro_termino,
          ra.id_doc_firma_cliente,
          ra.cliente_nombre,
          ra.cliente_rut,
          ra.cliente_cargo,
          ra.cliente_firma_canvas_base64,
          ra.latitud_inicio_servicio,
          ra.longitud_inicio_servicio,
          ra.accuracy_firma,
          ra.estado_reporte,
          ra.fecha_registro,
          ra.fecha_validacion,
          ra.fecha_firma_fes,
          ra.codigo_validacion_fes,
          ra.id_doc_pdf,
          ra.obs_validador,
          ra.observacion_trabajo,
          ra.notas_mecanicas_gsp,
          ra.ajustes_analista,
          p.codi_proyecto,
          p.json_field AS proyecto_json,
          COALESCE(p.json_field->'crm_v1'->'contacto_obj'->>'correo', p.json_field->'crm_v1'->>'contacto_email', p.json_field->'crm_v1'->>'cliente_email', p.json_field->>'cliente_email', '') AS cliente_email,
          COALESCE(p.json_field->'crm_v1'->'contacto_obj'->>'telefono', p.json_field->'crm_v1'->>'representante_telefono', p.json_field->'crm_v1'->>'telefono_contacto', p.json_field->'cliente'->>'telefono', '') AS cliente_telefono,
          COALESCE(p.nombre_proyecto, 'Servicio') AS nombre_proyecto,
          COALESCE(clt.razon_social, clt.name_empresa, p.json_field->'crm_v1'->>'cliente_nombre', 'Cliente') AS cliente_nombre,
          COALESCE(p.json_field->'crm_v1'->>'obra_nombre', p.json_field->>'obra_nombre', 'Faena') AS obra_nombre,
          COALESCE(e.patente, 'S/P') AS equipo_patente,
          COALESCE(e.modelo, '') AS equipo_modelo,
          COALESCE(e.capacidad_maxima, 0) AS equipo_capacidad,
          COALESCE(e.tipo_equipo, 'Grúa') AS equipo_tipo,
          COALESCE(NULLIF(REGEXP_REPLACE(TRIM(CONCAT_WS(' ', u_op.name_frst, u_op.apellido_pat, u_op.apellido_mat)), '\\s+', ' ', 'g'), ''), u_op.email, 'Operador') AS operador_nombre,
          CASE WHEN ra.id_user_rigger IS NOT NULL THEN COALESCE(NULLIF(REGEXP_REPLACE(TRIM(CONCAT_WS(' ', u_rig.name_frst, u_rig.apellido_pat, u_rig.apellido_mat)), '\\s+', ' ', 'g'), ''), u_rig.email, 'Rigger') ELSE NULL END AS rigger_nombre,
          COALESCE(NULLIF(TRIM(COALESCE(u_val.name_frst, '') || ' ' || COALESCE(u_val.apellido_pat, '')), ''), 'Analista GSP') AS validador_nombre,
          ra.id_edp,
          edp.numero_edp,
          edp.estado_edp,
          edp.tipo_emision AS tipo_emision_edp,
          edp.correlativo_edp,
          CASE WHEN edp.id_edp IS NOT NULL AND COALESCE(edp.estado_edp, '') != 'ANULADO' THEN edp.id_edp ELSE NULL END AS edp_id_activo,
          CASE 
            WHEN (edp.id_edp IS NOT NULL AND COALESCE(edp.estado_edp, '') != 'ANULADO' AND UPPER(COALESCE(edp.naturaleza_edp, 'DE_COBRO')) = 'DE_COBRO')
              OR EXISTS (
                SELECT 1 FROM tedp_estado_pago_reporte epr_b
                JOIN tedp_estado_pago ei_b ON epr_b.id_edp = ei_b.id_edp
                WHERE epr_b.id_reporte_avance = ra.id_reporte_avance
                  AND COALESCE(ei_b.estado_edp, '') != 'ANULADO'
                  AND UPPER(COALESCE(ei_b.naturaleza_edp, 'DE_COBRO')) = 'DE_COBRO'
              ) THEN true
            ELSE false
          END AS bloqueado_por_edp,
          its_rel.estado_its AS estado_its_proyecto
        FROM tedp_reporte_avance ra
        LEFT JOIN tpry_proyecto p ON ra.id_proyecto = p.id_proyecto
        LEFT JOIN tpar_empresas clt ON p.id_empresa_cliente = clt.id_empresa
        LEFT JOIN tequ_equipo e ON ra.id_equipo = e.id_equipo
        LEFT JOIN tsec_users u_op ON ra.id_user_operador = u_op.id_user
        LEFT JOIN tsec_users u_rig ON ra.id_user_rigger = u_rig.id_user
        LEFT JOIN tsec_users u_val ON ra.id_user_validador = u_val.id_user
        LEFT JOIN tedp_estado_pago edp ON ra.id_edp = edp.id_edp
        LEFT JOIN LATERAL (
          SELECT i.id_its, i.folio_its, i.estado_its
          FROM tits_jornada_detalle jd
          INNER JOIN tits_informe_termino i ON jd.id_its = i.id_its
          WHERE jd.id_reporte_avance = ra.id_reporte_avance
            AND UPPER(COALESCE(i.estado_its, '')) IN ('EN_REVISION_OPERACIONES', 'EN_REVISION_CONTABILIDAD', 'CONCLUIDO', 'APROBADO', 'RECIBIDO_CONTABILIDAD')
          ORDER BY i.id_its DESC
          LIMIT 1
        ) its_rel ON TRUE
        WHERE COALESCE(ra.estado_reporte, '') != 'ANULADO'
          AND (ra.token_report IS NULL OR ra.token_report NOT LIKE 'FLT-%')
          AND COALESCE(p.archivado_biblioteca, false) = false
          AND COALESCE(p.id_proyecto_estado, 1) < 99
          AND COALESCE(NULLIF(TRIM(p.json_field->>'motivo_desestimacion'), ''), '') = ''
          AND COALESCE(NULLIF(TRIM(p.json_field->'crm_v1'->>'razon_no_asignada'), ''), '') = ''
        ORDER BY 
          CASE WHEN ra.estado_reporte IN ('PENDIENTE_VALIDACION', 'CERRADO_POR_DEFECTO') THEN 0 ELSE 1 END,
          ra.fecha_reporte DESC,
          ra.id_reporte_avance DESC
        LIMIT 50;
      `;
      const [repsRes, catalogoTarifas] = await Promise.all([
        db.query(repsQuery),
        obtenerTarifasDesdeBD()
      ]);

      const pryIds = [...new Set(repsRes.rows.map(r => r.id_proyecto).filter(Boolean))];
      const viajesPorProyecto = {};
      if (pryIds.length > 0) {
        const vRes = await db.query(
          'SELECT * FROM tequ_log_desplazamiento WHERE id_proyecto = ANY($1::int[]) ORDER BY id_log_desplazamiento ASC',
          [pryIds]
        );
        for (const v of vRes.rows) {
          if (!viajesPorProyecto[v.id_proyecto]) viajesPorProyecto[v.id_proyecto] = [];
          viajesPorProyecto[v.id_proyecto].push(v);
        }
      }

      const reportsEnriquecidos = asignarFoliosConTramosIntradia(repsRes.rows.map(r => {
        const { proyecto_json, estado_its_proyecto, ...rest } = r;
        const estadoItsNorm = String(estado_its_proyecto || '').toUpperCase();
        return normalizarFotosReportRow({
          ...rest,
          folio_report: construirFolioReportCanonico(r.codi_proyecto, r.id_proyecto, r.dia_correlativo),
          estado_its: estado_its_proyecto || null,
          bloqueado_costos_its: ['CONCLUIDO', 'APROBADO', 'RECIBIDO_CONTABILIDAD'].includes(estadoItsNorm),
          requiere_revision_pmo: r.estado_reporte === 'CERRADO_POR_DEFECTO' || Boolean(r.ajustes_analista?.requiere_revision_pmo),
          liquidacion_personal_dia: construirLiquidacionPersonalDiaReport({
            rep: r,
            proyectoJson: proyecto_json,
            viajesProyecto: viajesPorProyecto[r.id_proyecto] || [],
            catalogoTarifas
          })
        });
      }));

      // 2. OTs en ejecución o terminadas con su estado de EDP (independiente de ITS) y Liquidación
      const otsQuery = `
        SELECT 
          p.id_proyecto,
          p.codi_proyecto,
          p.nombre_proyecto,
          p.id_proyecto_estado,
          p.json_field,
          COALESCE(clt.razon_social, clt.name_empresa, p.json_field->'crm_v1'->>'cliente_nombre', 'Cliente') AS cliente_nombre,
          COALESCE(p.json_field->'crm_v1'->>'obra_nombre', p.json_field->>'obra_nombre', 'Faena') AS obra_nombre,
          its.id_its,
          its.folio_its,
          its.estado_its,
          COALESCE(its.total_ingresos_facturables, 0) AS total_ingresos_facturables,
          COALESCE(its.total_costos_operacionales, 0) AS total_costos_operacionales,
          COALESCE(its.utilidad_bruta, 0) AS utilidad_bruta,
          COALESCE(its.margen_porcentaje, 0) AS margen_porcentaje,
          COUNT(ra.id_reporte_avance) FILTER (WHERE ra.estado_reporte = 'VALIDADO_ANALISTA') AS reports_validados,
          COUNT(ra.id_reporte_avance) FILTER (WHERE ra.estado_reporte = 'PENDIENTE_VALIDACION') AS reports_pendientes,
          COUNT(ra.id_reporte_avance) AS total_reports
        FROM tpry_proyecto p
        LEFT JOIN tpar_empresas clt ON p.id_empresa_cliente = clt.id_empresa
        LEFT JOIN LATERAL (
          SELECT id_its, folio_its, estado_its, total_ingresos_facturables, total_costos_operacionales, utilidad_bruta, margen_porcentaje
          FROM tits_informe_termino
          WHERE id_proyecto = p.id_proyecto
          ORDER BY id_its DESC
          LIMIT 1
        ) its ON TRUE
        LEFT JOIN tedp_reporte_avance ra ON p.id_proyecto = ra.id_proyecto
          AND COALESCE(ra.estado_reporte, '') != 'ANULADO'
          AND (ra.token_report IS NULL OR ra.token_report NOT LIKE 'FLT-%')
        WHERE p.id_proyecto_estado >= 4
          AND p.id_proyecto_estado < 99
          AND COALESCE(p.archivado_biblioteca, false) = false
          AND COALESCE(NULLIF(TRIM(p.json_field->>'motivo_desestimacion'), ''), '') = ''
          AND COALESCE(NULLIF(TRIM(p.json_field->'crm_v1'->>'motivo_desestimacion'), ''), '') = ''
          AND COALESCE(NULLIF(TRIM(p.json_field->'crm_v1'->>'razon_no_asignada'), ''), '') = ''
          AND (
            UPPER(COALESCE(its.estado_its, '')) IN ('CONCLUIDO', 'APROBADO', 'EN_REVISION_OPERACIONES', 'EN_REVISION_CONTABILIDAD')
            OR p.id_proyecto_estado >= 6
            OR (p.json_field->'ejecucion_v1'->>'retorno_concluido')::boolean = true
            OR (
              COALESCE(p.fecha_plan_fin, (p.json_field->'crm_v1'->>'fecha_plan_fin')::timestamptz, (p.json_field->'ejecucion_v1'->>'fecha_fin_plan')::timestamptz) IS NOT NULL
              AND COALESCE(p.fecha_plan_fin, (p.json_field->'crm_v1'->>'fecha_plan_fin')::timestamptz, (p.json_field->'ejecucion_v1'->>'fecha_fin_plan')::timestamptz) <= CURRENT_TIMESTAMP
            )
            OR (p.id_proyecto_estado >= 5 AND EXISTS (
              SELECT 1 FROM tedp_reporte_avance ra_chk
              WHERE ra_chk.id_proyecto = p.id_proyecto
                AND COALESCE(ra_chk.estado_reporte, '') != 'ANULADO'
            ))
            OR (p.id_proyecto_estado >= 5 AND EXISTS (
              SELECT 1 FROM tedp_estado_pago edp_chk
              WHERE edp_chk.id_proyecto = p.id_proyecto
                AND COALESCE(edp_chk.estado_edp, '') != 'ANULADO'
            ))
          )
        GROUP BY p.id_proyecto, p.codi_proyecto, p.nombre_proyecto, p.id_proyecto_estado, clt.razon_social, clt.name_empresa, p.json_field, its.id_its, its.folio_its, its.estado_its, its.total_ingresos_facturables, its.total_costos_operacionales, its.utilidad_bruta, its.margen_porcentaje
        ORDER BY p.id_proyecto DESC
        LIMIT 300;
      `;
      const otsRes = await db.query(otsQuery);
      const otIdsList = otsRes.rows.map(o => Number(o.id_proyecto)).filter(Boolean);
      const edpPorOtMap = new Map();
      if (otIdsList.length > 0) {
        const edpOtsRes = await db.query(`
          SELECT e.id_edp, e.id_proyecto, e.numero_edp, e.estado_edp, e.paso_actual,
                 e.id_user_firma_1, e.codigo_fes_1, e.fecha_firma_1, e.firma_1_analista,
                 e.id_user_firma_2, e.codigo_fes_2, e.fecha_firma_2, e.firma_2_contabilidad,
                 e.folio_factura_erp
          FROM tedp_estado_pago e
          WHERE e.id_proyecto = ANY($1::int[])
            AND COALESCE(e.estado_edp, '') != 'ANULADO'
            AND COALESCE(e.naturaleza_edp, 'DE_COBRO') != 'INFORMATIVO'
          ORDER BY e.correlativo_edp DESC, e.id_edp DESC;
        `, [otIdsList]);
        for (const er of edpOtsRes.rows) {
          if (!edpPorOtMap.has(er.id_proyecto)) {
            edpPorOtMap.set(er.id_proyecto, er);
          }
        }
      }

      const otsEnriquecidas = otsRes.rows.map(o => {
        const jf = typeof o.json_field === 'string' ? JSON.parse(o.json_field || '{}') : (o.json_field || {});
        const crmV1 = jf.crm_v1 || {};
        const edpRel = edpPorOtMap.get(o.id_proyecto) || null;
        const f1Rel = edpRel ? (edpRel.id_user_firma_1 ? { id_user: edpRel.id_user_firma_1, codigo_fes: edpRel.codigo_fes_1, fecha_firma: edpRel.fecha_firma_1 } : (edpRel.firma_1_analista || null)) : null;
        const f2Rel = edpRel ? (edpRel.id_user_firma_2 ? { id_user: edpRel.id_user_firma_2, codigo_fes: edpRel.codigo_fes_2, fecha_firma: edpRel.fecha_firma_2 } : (edpRel.firma_2_contabilidad || null)) : null;
        const edpFlujo = edpRel
          ? {
              id_edp_activo: edpRel.id_edp,
              numero_edp: edpRel.numero_edp,
              estado: edpRel.estado_edp,
              paso_actual: edpRel.paso_actual || 1,
              firma_1_analista: f1Rel,
              firma_2_contabilidad: f2Rel
            }
          : null;
        const requiereOc = Boolean(crmV1.requiere_oc_hes ?? jf.datos_generales?.requiere_oc_hes ?? false);
        const ocs = Array.isArray(jf.ordenes_compra)
          ? jf.ordenes_compra
          : (Array.isArray(crmV1.ordenes_compra) ? crmV1.ordenes_compra : []);
        const tieneOc = ocs.length > 0 || Boolean(jf.oc_v1?.numero_oc);
        const numeroOcPrincipal = jf.oc_v1?.numero_oc || ocs[0]?.numero_oc || null;
        const montoTotalOcs = ocs.reduce((acc, item) => acc + (Number(item.monto_neto) || 0), 0) || Number(jf.oc_v1?.monto_neto || 0);
        const edpValidado = Boolean(edpFlujo?.firma_2_contabilidad || edpFlujo?.firma_1_analista);
        const habilitadoFacturar = Boolean(edpValidado && (!requiereOc || tieneOc));
        const montoCotizadoNeto = Number(crmV1.total_neto || jf.snapshot_comercial?.total_neto || o.total_ingresos_facturables || 0);

        return {
          ...o,
          total_ingresos_facturables: Number(o.total_ingresos_facturables) > 0 ? Number(o.total_ingresos_facturables) : montoCotizadoNeto,
          edp_flujo_v1: edpFlujo,
          id_user_firma_1: edpRel?.id_user_firma_1 || null,
          estado_edp: edpRel?.estado_edp || 'BORRADOR',
          requiere_oc_hes: requiereOc,
          tiene_oc: tieneOc,
          numero_oc_principal: numeroOcPrincipal,
          monto_total_ocs: montoTotalOcs,
          ordenes_compra: ocs,
          factura_numero: edpRel?.folio_factura_erp || null,
          habilitado_facturar: habilitadoFacturar
        };
      });

      // 3. Métricas y KPIs consolidados (EDP desacoplado de ITS)
      const pendientesVal = repsRes.rows.filter(r => ['PENDIENTE_VALIDACION', 'CERRADO_POR_DEFECTO'].includes(r.estado_reporte)).length;
      const conAjustes = repsRes.rows.filter(r => r.ajustes_analista?.modificado).length;
      const otsSinIts = otsEnriquecidas.filter(o => !o.id_its || o.estado_its === 'BORRADOR').length;
      const itsEnAprobacion = otsEnriquecidas.filter(o => ['EN_REVISION_OPERACIONES', 'EN_REVISION_CONTABILIDAD'].includes(o.estado_its)).length;
      const edpListoFacturar = otsEnriquecidas.filter(o => o.habilitado_facturar || o.estado_its === 'CONCLUIDO' || o.edp_flujo_v1?.firma_1_analista).length;

      res.json({
        success: true,
        data: {
          kpis: {
            reports_pendientes: pendientesVal,
            reports_con_ajustes: conAjustes,
            ots_sin_its: otsSinIts,
            its_en_aprobacion: itsEnAprobacion,
            edp_listos_facturar: edpListoFacturar
          },
          reports: reportsEnriquecidos,
          ots_liquidacion: otsEnriquecidas
        }
      });
    } catch (err) {
      console.error('Error al obtener pendientes del analista:', err);
      res.status(500).json({ error: err.message });
    }
  },

  // 2.2 Obtener reports pendientes y concluidos para el operador en PWA (Spec 57 / REQ-025)
  async getReportsPendientesUsuario(req, res) {
    try {
      const id_user = req.user?.id_user || req.query.id_user;
      if (!id_user) {
        return res.status(400).json({ error: 'id_user es requerido' });
      }

      const sql = `
        SELECT DISTINCT
          p.id_proyecto,
          p.codi_proyecto,
          p.nombre_proyecto,
          p.id_proyecto_estado,
          p.json_field,
          COALESCE(clt.razon_social, clt.name_empresa, p.json_field->>'cliente_nombre', 'Cliente Mandante') AS cliente_nombre,
          COALESCE(p.json_field->>'obra_nombre', p.json_field->'crm_v1'->>'obra_nombre', 'Faena') AS obra_nombre,
          COALESCE(p.json_field->>'obra_direccion', p.json_field->'crm_v1'->>'obra_direccion', 'Faena') AS obra_direccion,
          v.id_equipo,
          v.patente,
          v.estado_trayecto
        FROM tpry_proyecto p
        LEFT JOIN tpar_empresas clt ON p.id_empresa_cliente = clt.id_empresa
        LEFT JOIN tequ_log_desplazamiento v ON p.id_proyecto = v.id_proyecto AND v.id_user_chofer = $1
        WHERE (
          -- 1. Asignacion vigente en tabla relacional tpry_rel_persona
          EXISTS (
            SELECT 1 
            FROM tpry_rel_persona rp
            WHERE rp.id_proyecto = p.id_proyecto
              AND rp.id_user = $1
              AND rp.estado_real = 'PROGRAMADO'
              AND (
                (rp.fecha_plan_ini IS NULL AND rp.fecha_plan_fin IS NULL)
                OR CURRENT_DATE BETWEEN rp.fecha_plan_ini::date AND rp.fecha_plan_fin::date
              )
          )
          -- 2. Traslado de equipo activo asignado como chofer
          OR EXISTS (
            SELECT 1
            FROM tequ_log_desplazamiento d
            WHERE d.id_proyecto = p.id_proyecto
              AND d.id_user_chofer = $1
              AND d.estado_trayecto IN ('INICIADO', 'EN_TRAYECTO')
          )
          -- 3. Jornada en curso iniciada por este operador
          OR EXISTS (
            SELECT 1
            FROM tedp_reporte_avance ra
            WHERE ra.id_proyecto = p.id_proyecto
              AND ra.id_user_operador = $1
              AND ra.estado_jornada = 'INICIADA'
              AND ra.estado_reporte = 'JORNADA_EN_CURSO'
              AND COALESCE(ra.estado_reporte, '') != 'ANULADO'
          )
        )
        AND (
          p.id_proyecto_estado IN (4, 5)
          OR (
            p.id_proyecto_estado = 6
            AND EXISTS (
              SELECT 1 FROM tedp_reporte_avance ra_open
              WHERE ra_open.id_proyecto = p.id_proyecto
                AND COALESCE(ra_open.estado_reporte, '') != 'ANULADO'
                AND (ra_open.estado_reporte = 'JORNADA_EN_CURSO' OR COALESCE(ra_open.estado_jornada, '') = 'JORNADA_EN_CURSO')
            )
          )
        )
        ORDER BY p.id_proyecto DESC;
      `;
      const resProy = await db.query(sql, [id_user]);

      const hoyStr = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Santiago' });
      const pendientes = [];
      const concluidos = [];
      const proyectosVistos = new Set(); // REQ-1060: una sola fila por OT (el LEFT JOIN a viajes puede duplicar)

      for (const r of resProy.rows) {
        if (proyectosVistos.has(Number(r.id_proyecto))) continue;
        proyectosVistos.add(Number(r.id_proyecto));

        // SPEC-088 INV-16 / REQ-1203: Rollover automático por tope 12h y días previos omitidos
        try {
          await ejecutarRolloverJornadasProyecto(db, r.id_proyecto);
        } catch (rollErr) {
          console.warn('[ROLLOVER-PENDIENTES] Aviso:', rollErr.message);
        }
        const jf = r.json_field || {};
        const crm = jf.crm_v1 || {};
        const lines = crm.lineas_servicio || [];

        // Consultar reportes existentes para la OT que consumen cuota (excluyendo FLETE)
        const repRes = await db.query(
          `SELECT id_reporte_avance, dia_correlativo, fecha_reporte, estado_reporte, estado_jornada
           FROM tedp_reporte_avance
           WHERE id_proyecto = $1 
             AND estado_reporte != 'JORNADA_EN_CURSO'
             AND COALESCE(estado_reporte, '') != 'ANULADO'
             AND (token_report IS NULL OR token_report NOT LIKE 'FLT-%')
           ORDER BY dia_correlativo ASC`,
          [r.id_proyecto]
        );
        const reportes = repRes.rows;
        const cantReportes = reportes.length;
        const maxDiaReport = reportes.reduce((m, x) => Math.max(m, Number(x.dia_correlativo || 0)), 0);

        // Calcular total de días autorizados de la OT (Spec 63 / REQ-042)
        const totalDias = calcularCupoDiasHabiles(r, maxDiaReport);

        // Verificar si hoy ya fue reportado
        const reportadoHoy = reportes.some(x => {
          if (!x.fecha_reporte) return false;
          const f = new Date(x.fecha_reporte).toLocaleDateString('en-CA', { timeZone: 'America/Santiago' });
          return f === hoyStr;
        });

        // Resolver primero el equipo específicamente asignado a este id_user en la OT (SSOT Relacional tpry_rel_persona)
        const ejec = jf.ejecucion_v1 || {};
        const trip = Array.isArray(ejec.tripulacion_asignada) ? ejec.tripulacion_asignada : [];
        const extras = Array.isArray(ejec.equipos_extra) ? ejec.equipos_extra : [];
        const inspPatio = ejec.preparacion_salida?.inspecciones_patio || {};
        const uidNum = Number(id_user);

        let idEquipoUsuario = null;
        try {
          const relEqRes = await db.query(
            `SELECT id_equipo FROM tpry_rel_persona
             WHERE id_proyecto = $1 AND id_user = $2
               AND COALESCE(estado_real, 'PROGRAMADO') NOT IN ('CANCELADO', 'REEMPLAZADO')
               AND id_equipo IS NOT NULL
             ORDER BY orden_turno ASC LIMIT 1`,
            [r.id_proyecto, uidNum]
          );
          if (relEqRes.rows.length > 0 && relEqRes.rows[0].id_equipo) {
            idEquipoUsuario = Number(relEqRes.rows[0].id_equipo);
          }
        } catch (_) {}

        if (!idEquipoUsuario) {
          const lineaUser = lines.find(l => Number(l.operador_asignado_id || l.chofer_asignado_id) === uidNum && Number(l.equipo_asignado_id || l.id_equipo));
          if (lineaUser) {
            idEquipoUsuario = Number(lineaUser.equipo_asignado_id || lineaUser.id_equipo);
          }
        }
        if (!idEquipoUsuario) {
          const tripUser = trip.find(t => Number(t.id_user) === uidNum && Number(t.equipo_asignado_id || t.id_equipo));
          if (tripUser) idEquipoUsuario = Number(tripUser.equipo_asignado_id || tripUser.id_equipo);
        }
        if (!idEquipoUsuario) {
          const extraUser = extras.find(ex => Number(ex.chofer_id || ex.operador_id || ex.id_user) === uidNum && Number(ex.id_equipo || ex.equipo_asignado_id));
          if (extraUser) idEquipoUsuario = Number(extraUser.id_equipo || extraUser.equipo_asignado_id);
        }
        if (!idEquipoUsuario) {
          for (const [kEq, vObj] of Object.entries(inspPatio)) {
            if (Number(vObj?.operador_id) === uidNum && Number(kEq)) {
              idEquipoUsuario = Number(kEq);
              break;
            }
          }
        }
        if (!idEquipoUsuario && Number(ejec.operador_id) === uidNum && Number(ejec.equipo_id)) {
          idEquipoUsuario = Number(ejec.equipo_id);
        }
        if (!idEquipoUsuario && r.id_equipo) {
          idEquipoUsuario = Number(r.id_equipo);
        }

        // REQ-1060 / SPEC-088: Jornada activa con el resolvedor canónico (mismo criterio que la vista del Report)
        let { jornada: jornadaCanon } = await resolverJornadaActiva(db, r.id_proyecto, { id_user: uidNum, id_equipo: idEquipoUsuario });
        // En OTs multi-grúa, la jornada de OTRO operador o de OTRO equipo no se le presenta a este usuario como propia
        if (jornadaCanon) {
          const esOtroOperador = jornadaCanon.id_user_operador && Number(jornadaCanon.id_user_operador) !== uidNum;
          const esOtroEquipo = idEquipoUsuario && jornadaCanon.id_equipo && Number(jornadaCanon.id_equipo) !== idEquipoUsuario;
          if (esOtroOperador || esOtroEquipo) {
            const cntEq = await db.query('SELECT COUNT(DISTINCT id_equipo) AS n FROM tpry_rel_equipo WHERE id_proyecto = $1', [r.id_proyecto]);
            if (Number(cntEq.rows[0]?.n || 0) > 1 || esOtroEquipo) jornadaCanon = null;
          }
        }
        const jornadaEnCurso = Boolean(jornadaCanon);

        // REQ-1060 / INV-4: equipo canónico = jornada abierta propia > equipo asignado al usuario > tpry_rel_equipo > línea CRM
        let idEquipo = null;
        let patente = null;
        if (jornadaCanon?.id_equipo) {
          idEquipo = Number(jornadaCanon.id_equipo);
        } else if (idEquipoUsuario) {
          idEquipo = idEquipoUsuario;
        } else {
          const relEqRes = await db.query(
            `SELECT re.id_equipo
             FROM tpry_rel_equipo re
             WHERE re.id_proyecto = $1
               AND COALESCE(re.activo, true) = true
               AND COALESCE(re.estado_real, 'PROGRAMADO') != 'CANCELADO'
             ORDER BY
               CASE
                 WHEN (CURRENT_TIMESTAMP AT TIME ZONE 'America/Santiago')::date
                      BETWEEN COALESCE((re.fecha_plan_ini AT TIME ZONE 'America/Santiago')::date, '1900-01-01'::date)
                          AND COALESCE((re.fecha_plan_fin AT TIME ZONE 'America/Santiago')::date, '2999-12-31'::date)
                 THEN 0 ELSE 1
               END ASC,
               CASE WHEN COALESCE(re.estado_real, 'PROGRAMADO') = 'REEMPLAZADO' THEN 1 ELSE 0 END ASC,
               re.fecha_plan_ini DESC NULLS LAST,
               re.id_rel_equipo DESC
             LIMIT 1`,
            [r.id_proyecto]
          );
          if (relEqRes.rows.length > 0) {
            idEquipo = Number(relEqRes.rows[0].id_equipo);
          } else {
            const firstCrane = lines.find(l => (l.tipo || '').toUpperCase().includes('GRUA') && l.equipo_asignado_id);
            if (firstCrane?.equipo_asignado_id) {
              idEquipo = Number(firstCrane.equipo_asignado_id);
            }
          }
        }
        if (idEquipo && !patente) {
          const eqRes = await db.query('SELECT patente FROM tequ_equipo WHERE id_equipo = $1', [idEquipo]);
          if (eqRes.rows.length > 0) patente = eqRes.rows[0].patente;
        }
        const jEnCursoRes = { rows: jornadaCanon ? [{
          id_reporte_avance: jornadaCanon.id_reporte_avance,
          id_equipo: jornadaCanon.id_equipo,
          dia_correlativo: jornadaCanon.dia_correlativo,
          fecha_inicio_servicio: jornadaCanon.fecha_inicio_servicio,
          fecha_reporte_str: jornadaCanon.fecha_reporte_str,
          hora_inicio_str: jornadaCanon.hora_inicio_str,
          es_dia_anterior: jornadaCanon.es_dia_anterior,
          horometro_inicio: jornadaCanon.horometro_inicio
        }] : [] };

        const item = {
          id_proyecto: r.id_proyecto,
          codi_proyecto: r.codi_proyecto,
          nombre_proyecto: r.nombre_proyecto,
          cliente_nombre: r.cliente_nombre,
          obra_nombre: r.obra_nombre,
          obra_direccion: r.obra_direccion,
          id_equipo: idEquipo,
          patente: patente || 'S/P',
          total_dias: totalDias,
          dias_reportados: cantReportes,
          dia_a_reportar: cantReportes + 1,
          reportado_hoy: reportadoHoy,
          jornada_en_curso: jornadaEnCurso,
          jornada_datos: jornadaEnCurso ? jEnCursoRes.rows[0] : null,
          id_reporte_avance_activo: jornadaEnCurso ? jEnCursoRes.rows[0].id_reporte_avance : null,
          estado_trayecto: r.estado_trayecto || 'ARRIBADO'
        };

        // REQ-1145: Si el operador no tiene jornada abierta y sus turnos asignados ya expiraron,
        // clasificar como conclusión de turno y no inyectar en pendientes.
        let turnoExpirado = false;
        if (!jornadaEnCurso) {
          const turnosDelUsuario = [];
          for (const l of lines) {
            if (Array.isArray(l.turnos_operadores)) {
              for (const to of l.turnos_operadores) {
                if (Number(to.id_user) === uidNum && to.fecha_fin) {
                  turnosDelUsuario.push(to);
                }
              }
            }
          }
          if (turnosDelUsuario.length > 0) {
            const tieneTurnoVigenteOFuturo = turnosDelUsuario.some(to => String(to.fecha_fin) >= hoyStr);
            if (!tieneTurnoVigenteOFuturo) {
              turnoExpirado = true;
            }
          }
        }

        if (jornadaEnCurso) {
          item.puede_reportar = true;
          item.motivo = 'JORNADA_EN_CURSO';
          const horaIniStr = jEnCursoRes.rows[0].hora_inicio_str || '08:00';
          item.mensaje = jEnCursoRes.rows[0].es_dia_anterior
            ? `Jornada del ${jEnCursoRes.rows[0].fecha_reporte_str} SIN CERRAR (iniciada ${horaIniStr}). Registre su término y firma con mandante.`
            : `Jornada en curso (iniciada ${horaIniStr}). Pendiente registrar término y firmar report con mandante.`;
          pendientes.push(item);
        } else if (turnoExpirado) {
          item.puede_reportar = false;
          item.motivo = 'TURNO_FINALIZADO';
          item.mensaje = `Turno concluido. Relevado en faena (${cantReportes} de ${totalDias} días globales).`;
          concluidos.push(item);
        } else if (cantReportes >= totalDias) {
          item.puede_reportar = true;
          item.es_dia_adicional = true;
          item.motivo = 'PENDIENTE';
          item.mensaje = `Jornada adicional autorizada en faena (Día ${cantReportes + 1} de ${totalDias} cotizados).`;
          pendientes.push(item);
        } else if (reportadoHoy) {
          item.puede_reportar = false;
          item.motivo = 'AL_DIA_HOY';
          item.mensaje = `Jornada de hoy reportada conforme. Siguiente reporte: Día ${cantReportes + 1} mañana.`;
          concluidos.push(item);
        } else {
          item.puede_reportar = true;
          item.motivo = 'PENDIENTE';
          item.mensaje = `Pendiente Reporte: Día ${cantReportes + 1} de ${totalDias}.`;
          pendientes.push(item);
        }
      }

      res.json({
        success: true,
        pendientes,
        concluidos,
        total_pendientes: pendientes.length,
        total_concluidos: concluidos.length
      });
    } catch (err) {
      console.error('Error al obtener reports pendientes del usuario:', err);
      res.status(500).json({ error: err.message });
    }
  },

  // 3. Guardar y Sellar Report Diario emitido desde PWA (Momento 2 + Report Mandante)
  async guardarReportDiario(req, res) {
    try {
      let {
        id_reporte_avance,
        id_proyecto,
        id_equipo,
        id_user_operador,
        id_user_rigger,
        dia_correlativo,
        fecha_reporte,
        hora_inicio,
        hora_termino,
        horas_colacion,
        horas_operadas,
        horas_minimas,
        horas_facturables,
        horas_sobretiempo,
        horometro_inicio,
        horometro_termino,
        odometro_inicio,
        odometro_termino,
        horometro_superestructura_ini,
        horometro_superestructura_fin,
        folio_fisico,
        foto_tablero_inicio,
        foto_tablero_termino,
        foto_odometro_inicio,
        foto_odometro_termino,
        foto_horometro,
        notas_mecanicas_gsp,
        observacion_trabajo,
        cliente_nombre,
        cliente_rut,
        cliente_cargo,
        cliente_firma_canvas_base64,
        latitud_inicio_servicio,
        longitud_inicio_servicio,
        accuracy_firma,
        horas_standby_cliente,
        horas_standby_gsp,
        motivo_standby,
        id_doc_foto_inicio,
        id_doc_foto_termino,
        id_doc_foto_odometro_inicio,
        id_doc_foto_odometro_termino,
        id_doc_firma_cliente,
        contingencia_sin_firma,
        motivo_sin_firma_cliente
      } = req.body;

      // Normalización de campos alias desde Hoja de Ruta móvil
      dia_correlativo = dia_correlativo || req.body.dia || 1;
      fecha_reporte = fecha_reporte || req.body.fecha || fechaHoyChile(); // REQ-1060 / INV-7: fecha local Chile
      horometro_termino = horometro_termino !== undefined ? horometro_termino : req.body.horometro_final;
      odometro_termino = odometro_termino !== undefined ? odometro_termino : req.body.odometro_final;
      const folioNormGuardar = normalizarFolioFisico(folio_fisico);
      if (!folioNormGuardar.valid) {
        return res.status(400).json({ success: false, error: folioNormGuardar.error });
      }
      const horoSuperIniGuardar = parseNumNullable(horometro_superestructura_ini ?? req.body.horometro_superestructura_inicio);
      const horoSuperFinGuardar = parseNumNullable(horometro_superestructura_fin ?? req.body.horometro_superestructura_termino);
      cliente_nombre = cliente_nombre || req.body.mandante_nombre || 'Supervisor Mandante';
      cliente_rut = cliente_rut || req.body.mandante_rut || '';
      cliente_cargo = cliente_cargo || req.body.mandante_cargo || 'ITO Mandante';
      cliente_firma_canvas_base64 = cliente_firma_canvas_base64 || req.body.firma_mandante;
      observacion_trabajo = observacion_trabajo || req.body.maniobra_detalle || '';
      horas_operadas = horas_operadas !== undefined ? horas_operadas : (req.body.horas_efectivas || 0);
      horas_standby_cliente = Number(horas_standby_cliente || req.body.horas_standby || 0);
      horas_standby_gsp = Number(horas_standby_gsp || 0);
      motivo_standby = motivo_standby || req.body.motivo_standby || null;
      if (horas_colacion === undefined && req.body.colacion_minutos !== undefined) {
        horas_colacion = Number((Number(req.body.colacion_minutos) / 60).toFixed(2));
      }
      if (!latitud_inicio_servicio && req.body.gps_sellado?.latitud) {
        latitud_inicio_servicio = req.body.gps_sellado.latitud;
        longitud_inicio_servicio = req.body.gps_sellado.longitud;
      }

      // Si falta id_proyecto o id_user_operador, resolver por token_viaje
      const tokenViajeRef = req.body.token_viaje || req.params?.token;
      if ((!id_proyecto || !id_user_operador || !id_equipo) && tokenViajeRef) {
        try {
          const vRes = await db.query(
            'SELECT id_proyecto, id_equipo, id_user_chofer FROM tequ_log_desplazamiento WHERE token_viaje = $1 LIMIT 1',
            [tokenViajeRef]
          );
          if (vRes.rows.length > 0) {
            id_proyecto = id_proyecto || vRes.rows[0].id_proyecto;
            id_equipo = id_equipo || vRes.rows[0].id_equipo;
            id_user_operador = id_user_operador || vRes.rows[0].id_user_chofer;
          }
        } catch (tokErr) {
          console.warn('[Report] Error resolviendo contexto por token_viaje:', tokErr.message);
        }
      }
      // REQ-1060 / INV-8: sin operador "por defecto" (antes || 55). Si no se puede resolver, se rechaza.
      if (!id_proyecto || !fecha_reporte || !id_user_operador) {
        return res.status(400).json({
          success: false,
          codigo: 'OPERADOR_REQUERIDO',
          error: 'id_proyecto, fecha_reporte y id_user_operador son obligatorios (no se asigna operador por defecto)'
        });
      }

      // REQ-1060 / INV-5: si no viene id_reporte_avance, ADOPTAR la jornada abierta de la OT/equipo (nunca duplicar)
      if (!id_reporte_avance) {
        try {
          const { jornada: jAdoptar } = await resolverJornadaActiva(db, id_proyecto, {
            id_equipo: id_equipo || null,
            id_user: id_user_operador
          });
          const mismaFecha = jAdoptar && jAdoptar.fecha_reporte_str === String(fecha_reporte).split('T')[0];
          if (jAdoptar && mismaFecha && (!id_equipo || Number(jAdoptar.id_equipo) === Number(id_equipo) || Number(jAdoptar.id_user_operador) === Number(id_user_operador))) {
            id_reporte_avance = jAdoptar.id_reporte_avance;
            id_equipo = jAdoptar.id_equipo || id_equipo;
            console.warn(`[REQ-1060][ADOPCION] OT ${id_proyecto}: /report/guardar sin id_reporte_avance adopta jornada abierta ${id_reporte_avance} (eq ${id_equipo}).`);
          }
        } catch (adErr) {
          console.error('[REQ-1060][ADOPCION] Error resolviendo jornada abierta:', adErr.message);
        }
      }

      const deviceTs = req.body.device_timestamp ? new Date(req.body.device_timestamp) : null;

      // Validación estricta de cuota de días autorizados fail-closed (Spec 63 / REQ-042)
      let codiProyectoGuardar = null;
      try {
        const proyDiasRes = await db.query(
          'SELECT codi_proyecto, json_field, fecha_plan_ini, fecha_plan_fin FROM tpry_proyecto WHERE id_proyecto = $1',
          [id_proyecto]
        );
        if (proyDiasRes.rows.length > 0) {
          codiProyectoGuardar = proyDiasRes.rows[0].codi_proyecto;
          const totalDiasPermitidos = calcularCupoDiasHabiles(proyDiasRes.rows[0]);
          const totalExistentes = await getReportesConsumidosOT(id_proyecto, db);

          let esNuevoConsumo = true;
          if (id_reporte_avance) {
            const checkActual = await db.query(
              'SELECT estado_reporte FROM tedp_reporte_avance WHERE id_reporte_avance = $1',
              [id_reporte_avance]
            );
            if (checkActual.rows.length > 0 && checkActual.rows[0].estado_reporte !== 'JORNADA_EN_CURSO') {
              esNuevoConsumo = false; // Ya consumía cuota previamente
            }
          }

          if (esNuevoConsumo && totalExistentes >= totalDiasPermitidos) {
            console.warn(`[FAIL-OPEN SPEC-133] Guardado de reporte adicional autorizado para OT ${id_proyecto} (${totalExistentes + 1} jornadas sobre ${totalDiasPermitidos} cotizadas).`);
          }
        }
      } catch (checkErr) {
        console.error('[Candado FAIL-CLOSED] Error comprobando cuota de días:', checkErr.message);
        return res.status(500).json({
          success: false,
          error: 'Error de validación de cuota operacional: ' + checkErr.message
        });
      }

      const esReporteInterno = Boolean(
        req.body.es_reporte_interno === true ||
        String(req.body.es_reporte_interno || '').toLowerCase() === 'true'
      );
      const esContingencia = (contingencia_sin_firma === true || contingencia_sin_firma === 'true');
      const motivoContingenciaTrim = String(motivo_sin_firma_cliente || '').trim() || 'Cliente ausente al cierre de faena';
      let ajustesContingencia = null;

      if (esReporteInterno) {
        ajustesContingencia = {
          es_reporte_interno: true,
          sin_firma_mandante: true,
          fecha_registro_interno: new Date().toISOString()
        };
      } else if (esContingencia) {
        const glosaContingencia = `[CONTINGENCIA TERRENO - SIN FIRMA PRESENCIAL MANDANTE: ${motivoContingenciaTrim}]`;
        if (!String(observacion_trabajo || '').includes(glosaContingencia)) {
          observacion_trabajo = observacion_trabajo
            ? `${String(observacion_trabajo).trim()}\n${glosaContingencia}`
            : glosaContingencia;
        }
        ajustesContingencia = {
          contingencia_sin_firma: true,
          motivo_sin_firma_cliente: motivoContingenciaTrim,
          fecha_contingencia: new Date().toISOString()
        };
      } else {
        if (!cliente_firma_canvas_base64 && !id_doc_firma_cliente) {
          return res.status(400).json({ error: 'La firma manual del mandante es obligatoria para emitir el report' });
        }

        if (id_doc_firma_cliente && !cliente_firma_canvas_base64) {
          try {
            const idDocFirmaNum = parseInt(id_doc_firma_cliente, 10);
            if (idDocFirmaNum > 0) {
              const fRes = await db.query(
                'SELECT id_doc, mimetype, name_doc_orig, name_doc_interno, path_doc FROM tfmg_file WHERE id_doc = $1',
                [idDocFirmaNum]
              );
              if (fRes.rows.length > 0) {
                const fRow = fRes.rows[0];
                const diskPath = resolveStoragePath(fRow.path_doc || '', fRow.name_doc_interno)
                  || path.join(STORAGE_ROOT, fRow.path_doc || '', fRow.name_doc_interno || '');
                if (diskPath && fs.existsSync(diskPath) && fs.statSync(diskPath).isFile()) {
                  const buf = fs.readFileSync(diskPath);
                  const mimeRaw = String(fRow.mimetype || '').toLowerCase();
                  const ext = path.extname(fRow.name_doc_interno || fRow.name_doc_orig || '').toLowerCase();
                  const imgMime = mimeRaw.startsWith('image/') ? mimeRaw : (ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' : 'image/png');
                  cliente_firma_canvas_base64 = `data:${imgMime};base64,${buf.toString('base64')}`;
                }
              }
            }
          } catch (firmaResolveErr) {
            console.warn('[Report] Aviso resolviendo id_doc_firma_cliente a base64:', firmaResolveErr.message);
          }
        }
      }

      const fotoHorometroFinal = foto_tablero_termino || foto_tablero_inicio || foto_horometro || null;

      const fechaBase = fecha_reporte.split('T')[0];
      hora_inicio = hora_inicio || req.body.hora_inicio || '08:00';
      hora_termino = hora_termino || req.body.hora_termino || '18:00';

      const {
        fecha_inicio_servicio,
        fecha_termino_servicio,
        cruza_medianoche: cruzaMedianocheGuardar
      } = construirTimestampsJornada(fechaBase, hora_inicio, hora_termino);

      // Si cruzó medianoche y horas_operadas no se informó o vino <= 0, calcularla con +24h
      if (cruzaMedianocheGuardar && (!horas_operadas || Number(horas_operadas) <= 0)) {
        const spanNoct = calcularDiferenciaHoras(hora_inicio, hora_termino);
        const colHrsNoct = (horas_colacion !== undefined && horas_colacion !== null && !isNaN(Number(horas_colacion))) ? Number(horas_colacion) : 0;
        horas_operadas = Math.max(0, Number((spanNoct - colHrsNoct).toFixed(2)));
      }

      // Garantizar coherencia contractual del piso mínimo (lineas_servicio de la OT según Estructurador)
      let regimenOperacionalOT = 'URBANO';
      let eqRelGuardar = [];
      try {
        eqRelGuardar = await cargarEquiposRelacionalesOT(db, id_proyecto);
        const pryRes = await db.query('SELECT json_field FROM tpry_proyecto WHERE id_proyecto = $1', [id_proyecto]);
        if (pryRes.rows.length > 0) {
          const jfProy = pryRes.rows[0].json_field || {};
          const distKmOT = Number(jfProy.crm_v1?.distancia_km ?? jfProy.ejecucion_v1?.servicio?.distancia_km ?? jfProy.distancia_km ?? 0);
          const regExpOT = String(
            jfProy.ejecucion_v1?.regimen_operacional ||
            jfProy.crm_v1?.regimen_operacional ||
            jfProy.crm_v1?.tipo_contexto ||
            ''
          ).toUpperCase();
          regimenOperacionalOT = (regExpOT === 'RURAL' || regExpOT === 'URBANO')
            ? regExpOT
            : (distKmOT > 30 ? 'RURAL' : 'URBANO');

          horas_minimas = resolverPisoMinimoContractualOT(jfProy, id_equipo, eqRelGuardar);
        }
      } catch (e) {
        console.warn('Error resolviendo pisoMinimo en guardarReportDiario:', e.message);
      }

      let modalidadCobroOT = 'HRS_DIA';
      try {
        const pryResMod = await db.query('SELECT json_field FROM tpry_proyecto WHERE id_proyecto = $1', [id_proyecto]);
        if (pryResMod.rows.length > 0) {
          modalidadCobroOT = resolverModalidadCobroOT(pryResMod.rows[0].json_field || {}, id_equipo, eqRelGuardar);
        }
      } catch (e) {
        console.warn('Error resolviendo modalidadCobro en guardarReportDiario:', e.message);
      }

      if (modalidadCobroOT === 'VALOR_FIJO' || modalidadCobroOT === 'HRS_MES') {
        horas_minimas = 0.0;
      } else {
        horas_minimas = (horas_minimas !== undefined && horas_minimas !== null && String(horas_minimas).trim() !== '' && !Number.isNaN(Number(horas_minimas)))
          ? Number(horas_minimas)
          : 8.0;
      }

      const unidad_cobro = modalidadCobroOT;

      // Si se enviaron tiempos de salida/llegada de patio en el payload, sincronizar en tequ_log_desplazamiento para trazabilidad integral (Report + ITS + RRHH)
      if (req.body.hora_salida_patio || req.body.hora_llegada_patio) {
        try {
          const tsSalidaPatio = req.body.hora_salida_patio ? `${fechaBase} ${req.body.hora_salida_patio}:00` : null;
          const tsLlegadaFaena = (req.body.hora_llegada_faena || hora_inicio) ? `${fechaBase} ${req.body.hora_llegada_faena || hora_inicio}:00` : null;
          const tsSalidaFaena = (req.body.hora_salida_faena || hora_termino) ? `${fechaBase} ${req.body.hora_salida_faena || hora_termino}:00` : null;
          const tsLlegadaPatio = req.body.hora_llegada_patio ? `${fechaBase} ${req.body.hora_llegada_patio}:00` : null;
          const exViaje = await db.query(
            `SELECT d.id_log_desplazamiento
             FROM tequ_log_desplazamiento d
             LEFT JOIN tequ_log_desplazamiento_rrhh ext ON ext.id_log_desplazamiento = d.id_log_desplazamiento
             WHERE d.id_proyecto = $1
               AND TO_CHAR(COALESCE(d.fecha_salida_patio, d.fecha_llegada_faena, d.fecha_programada, d.fecha_registro) AT TIME ZONE 'America/Santiago', 'YYYY-MM-DD') = $2
               AND ($3::int IS NULL OR d.id_equipo = $3)
               AND COALESCE(ext.origen_registro, 'PWA_V1') NOT IN ('WEB_PMO', 'PWA_V2')
               AND COALESCE(ext.anulado, false) = false
             ORDER BY d.id_log_desplazamiento ASC LIMIT 1`,
            [id_proyecto, fechaBase, id_equipo || null]
          );
          if (exViaje.rows.length > 0) {
            await db.query(
              `UPDATE tequ_log_desplazamiento SET
                 fecha_salida_patio = COALESCE($1::timestamptz, fecha_salida_patio),
                 fecha_llegada_faena = COALESCE($2::timestamptz, fecha_llegada_faena),
                 fecha_salida_faena = COALESCE($3::timestamptz, fecha_salida_faena),
                 fecha_llegada_patio = COALESCE($4::timestamptz, fecha_llegada_patio),
                 tipo_trayecto = 'IDA_Y_VUELTA',
                 estado_trayecto = 'FINALIZADO'
               WHERE id_log_desplazamiento = $5`,
              [tsSalidaPatio, tsLlegadaFaena, tsSalidaFaena, tsLlegadaPatio, exViaje.rows[0].id_log_desplazamiento]
            );
          } else {
            await db.query(
              `INSERT INTO tequ_log_desplazamiento (
                 id_proyecto, id_equipo, id_user_chofer, tipo_trayecto, estado_trayecto,
                 fecha_salida_patio, fecha_llegada_faena, fecha_salida_faena, fecha_llegada_patio, fecha_programada
               ) VALUES ($1, $2, $3, 'IDA_Y_VUELTA', 'FINALIZADO', $4::timestamptz, $5::timestamptz, $6::timestamptz, $7::timestamptz, $4::timestamptz)`,
              [id_proyecto, id_equipo || null, id_user_operador || null, tsSalidaPatio, tsLlegadaFaena, tsSalidaFaena, tsLlegadaPatio]
            );
          }
        } catch (errSyncViaje) {
          console.warn('Aviso sincronizando tequ_log_desplazamiento en guardarReportDiario:', errSyncViaje.message);
        }
      }

      // Política Urbana: se cobra al cliente desde la salida de la base hasta el término del servicio
      let horasCobroClienteBase = Number(horas_operadas || 0);
      if (regimenOperacionalOT === 'URBANO' && hora_termino) {
        let horaSalidaBase = req.body.hora_salida_patio || null;
        if (!horaSalidaBase) {
          try {
            const idaRes = await db.query(
              `SELECT TO_CHAR(fecha_salida_patio AT TIME ZONE 'America/Santiago', 'HH24:MI') AS hora_salida_patio
               FROM tequ_log_desplazamiento
               WHERE id_proyecto = $1
                 AND TO_CHAR(COALESCE(fecha_salida_patio, fecha_llegada_faena, fecha_programada, fecha_registro) AT TIME ZONE 'America/Santiago', 'YYYY-MM-DD') = $2
                 AND ($3::int IS NULL OR id_equipo = $3)
                 AND fecha_salida_patio IS NOT NULL
               ORDER BY id_log_desplazamiento ASC LIMIT 1`,
              [id_proyecto, fechaBase, id_equipo || null]
            );
            horaSalidaBase = idaRes.rows[0]?.hora_salida_patio || null;
          } catch (errUrb) {
            console.warn('Aviso calculando span urbano cliente desde salida base:', errUrb.message);
          }
        }
        if (horaSalidaBase) {
          const spanUrbanoCliente = calcularDiferenciaHoras(horaSalidaBase, hora_termino);
          const colHrs = (horas_colacion !== undefined && horas_colacion !== null && !isNaN(Number(horas_colacion)))
            ? Number(horas_colacion)
            : 0.0;
          if (spanUrbanoCliente > 0) {
            horasCobroClienteBase = Math.max(0, Number((spanUrbanoCliente - colHrs - horas_standby_gsp).toFixed(2)));
          }
        }
      }

      // Recalcular sobretiempo y facturables con base contractual fidedigna (incluyendo Standby Cliente)
      if (modalidadCobroOT === 'VALOR_FIJO') {
        horas_minimas = 0.0;
        horas_sobretiempo = 0;
        horas_facturables = 0;
      } else if (horas_operadas !== undefined && Number(horas_operadas) >= 0) {
        const totalComputable = Math.max(Number(horas_operadas), horasCobroClienteBase) + horas_standby_cliente;
        if (horas_minimas <= 0) {
          horas_sobretiempo = 0;
          horas_facturables = Number(totalComputable.toFixed(1));
        } else {
          horas_sobretiempo = Number(Math.max(0, totalComputable - horas_minimas).toFixed(1));
          horas_facturables = Number(Math.max(totalComputable, horas_minimas).toFixed(1));
        }
      }

      let reportGuardado;

      // REQ-1185: Restricción incremental de horómetro deshabilitada por contingencia
      if (horometro_inicio !== undefined && horometro_inicio !== null && horometro_termino !== undefined && horometro_termino !== null) {
        if (Number(horometro_termino) < Number(horometro_inicio)) {
          console.warn(`[REQ-1185] Horómetro final (${horometro_termino} hrs) menor al inicial (${horometro_inicio} hrs) en reporte ${id_reporte_avance || 'nuevo'}. Restricción deshabilitada.`);
        }
      }
      // REQ-1143 / SPEC-006 v1.6: Deshabilitación temporal de validación incremental de odómetro al cierre
      if (odometro_inicio !== undefined && odometro_inicio !== null && odometro_termino !== undefined && odometro_termino !== null) {
        if (Number(odometro_termino) < Number(odometro_inicio)) {
          console.warn(`[REQ-1143] Odómetro final (${odometro_termino} km) menor al inicial (${odometro_inicio} km) en reporte ${id_reporte_avance || 'nuevo'}. Se permite registro temporalmente.`);
        }
      }

      // SPEC-142 (P1-4): Compuerta anti-duplicados en origen por (id_proyecto, id_equipo, fecha_reporte)
      if (!id_reporte_avance && id_proyecto && fechaBase && req.body.forzar_segundo_turno !== true) {
        const dupCheck = await db.query(
          `SELECT id_reporte_avance, estado_reporte, id_edp
           FROM tedp_reporte_avance
           WHERE id_proyecto = $1
             AND COALESCE(id_equipo, 0) = COALESCE($2::int, 0)
             AND fecha_reporte::date = $3::date
             AND COALESCE(estado_reporte, '') != 'ANULADO'
             AND (token_report IS NULL OR token_report NOT LIKE 'FLT-%')
           ORDER BY
             CASE WHEN estado_reporte = 'VALIDADO_ANALISTA' THEN 1 ELSE 2 END ASC,
             id_reporte_avance ASC
           LIMIT 1`,
          [id_proyecto, id_equipo || null, fechaBase]
        );
        if (dupCheck.rows.length > 0) {
          const existente = dupCheck.rows[0];
          if (existente.estado_reporte === 'VALIDADO_ANALISTA' || existente.id_edp) {
            const fullEx = await db.query('SELECT * FROM tedp_reporte_avance WHERE id_reporte_avance = $1', [existente.id_reporte_avance]);
            return res.status(200).json({
              success: true,
              duplicate_prevented: true,
              message: `Ya existe un reporte validado/liquidado (#${existente.id_reporte_avance}) para la fecha ${fechaBase}. Se evitó duplicidad.`,
              data: fullEx.rows[0]
            });
          }
          id_reporte_avance = existente.id_reporte_avance;
        }
      }

      if (id_reporte_avance) {
        // Candado duro de inmutabilidad EDP (SPEC-139 / REQ-1190)
        const checkEdpLock = await db.query(`
          SELECT r.id_reporte_avance, r.id_edp, edp.numero_edp, edp.estado_edp
          FROM tedp_reporte_avance r
          LEFT JOIN tedp_estado_pago edp ON r.id_edp = edp.id_edp
          WHERE r.id_reporte_avance = $1;
        `, [id_reporte_avance]);
        if (checkEdpLock.rows.length > 0 && checkEdpLock.rows[0].id_edp) {
          const edpActivo = checkEdpLock.rows[0];
          if (['BORRADOR', 'OBSERVADO_CONTABILIDAD', 'EN_CONTABILIDAD', 'FACTURACION_PARCIAL', 'FACTURADO_CONFORME'].includes(edpActivo.estado_edp)) {
            return res.status(409).json({
              success: false,
              error: `INMUTABILIDAD_EDP: Este reporte se encuentra liquidado en el Estado de Pago ${edpActivo.numero_edp || ('EDP #' + edpActivo.id_edp)} y no puede ser modificado. Para editarlo, anule el borrador del EDP en Control de Gestión.`
            });
          }
        }

        // Actualizar el registro existente de Momento 1
        const updateSql = `
          UPDATE tedp_reporte_avance SET
            id_equipo = $1,
            id_user_operador = $2,
            id_user_rigger = $3,
            dia_correlativo = $4,
            fecha_reporte = $5,
            unidad_cobro = $6,
            fecha_inicio_servicio = $7,
            fecha_termino_servicio = $8,
            latitud_inicio_servicio = $9,
            longitud_inicio_servicio = $10,
            accuracy_firma = $11,
            horas_operadas = $12,
            horas_colacion = $13,
            horas_minimas = $14,
            horas_facturables = $15,
            horas_sobretiempo = $16,
            horometro_inicio = $17,
            horometro_termino = $18,
            odometro_inicio = COALESCE($19, odometro_inicio),
            odometro_termino = $20,
            horometro_superestructura_ini = COALESCE($46, horometro_superestructura_ini),
            horometro_superestructura_fin = COALESCE($47, horometro_superestructura_fin),
            folio_fisico = CASE WHEN $48::boolean THEN $49 ELSE folio_fisico END,
            foto_tablero_inicio = COALESCE($21, foto_tablero_inicio),
            foto_tablero_termino = $22,
            foto_odometro_inicio = COALESCE($23, foto_odometro_inicio),
            foto_odometro_termino = $24,
            foto_horometro = $25,
            notas_mecanicas_gsp = $26,
            observacion_trabajo = $27,
            cliente_nombre = $28,
            cliente_rut = $29,
            cliente_cargo = $30,
            cliente_firma_canvas_base64 = $31,
            horas_standby = $32,
            horas_standby_cliente = $33,
            horas_standby_gsp = $34,
            motivo_standby = $35,
            fecha_transmision_termino = CURRENT_TIMESTAMP,
            device_timestamp = COALESCE($36, device_timestamp),
            id_doc_foto_inicio = COALESCE($37, id_doc_foto_inicio),
            id_doc_foto_termino = COALESCE($38, id_doc_foto_termino),
            id_doc_foto_odometro_inicio = COALESCE($39, id_doc_foto_odometro_inicio),
            id_doc_foto_odometro_termino = COALESCE($40, id_doc_foto_odometro_termino),
            id_doc_firma_cliente = COALESCE($41, id_doc_firma_cliente),
            ajustes_analista = CASE WHEN $42::jsonb IS NOT NULL THEN COALESCE(ajustes_analista, '{}'::jsonb) || $42::jsonb ELSE ajustes_analista END,
            estado_reporte = $44,
            es_reporte_interno = $45,
            estado_jornada = 'FINALIZADA'
          WHERE id_reporte_avance = $43
          RETURNING *;
        `;
        const upRes = await db.query(updateSql, [
          id_equipo || null,
          id_user_operador,
          id_user_rigger || null,
          dia_correlativo || 1,
          fecha_reporte,
          unidad_cobro,
          fecha_inicio_servicio,
          fecha_termino_servicio,
          latitud_inicio_servicio || null,
          longitud_inicio_servicio || null,
          accuracy_firma || null,
          horas_operadas || 0,
          (horas_colacion !== undefined && horas_colacion !== null && !isNaN(Number(horas_colacion))) ? Number(horas_colacion) : 0,
          horas_minimas,
          horas_facturables || 0,
          horas_sobretiempo || 0,
          horometro_inicio || null,
          horometro_termino || null,
          odometro_inicio || null,
          odometro_termino || null,
          foto_tablero_inicio || null,
          foto_tablero_termino || null,
          foto_odometro_inicio || null,
          foto_odometro_termino || null,
          fotoHorometroFinal,
          notas_mecanicas_gsp || '',
          observacion_trabajo || '',
          cliente_nombre || 'Supervisor Mandante',
          cliente_rut || '',
          cliente_cargo || 'Receptor en Obra',
          cliente_firma_canvas_base64 || null,
          horas_standby_cliente,
          horas_standby_cliente,
          horas_standby_gsp,
          motivo_standby,
          deviceTs,
          id_doc_foto_inicio || null,
          id_doc_foto_termino || null,
          id_doc_foto_odometro_inicio || null,
          id_doc_foto_odometro_termino || null,
          id_doc_firma_cliente || null,
          ajustesContingencia ? JSON.stringify(ajustesContingencia) : null,
          id_reporte_avance,
          esReporteInterno ? 'REGISTRO_INTERNO' : 'PENDIENTE_VALIDACION',
          esReporteInterno,
          horoSuperIniGuardar,
          horoSuperFinGuardar,
          folioNormGuardar.provided,
          folioNormGuardar.value
        ]);
        reportGuardado = upRes.rows[0];
      } else {
        // Inserción directa en un solo paso
        const token_report = crypto.randomBytes(24).toString('hex');
        const insertSql = `
          INSERT INTO tedp_reporte_avance (
            id_proyecto,
            id_equipo,
            id_user_operador,
            id_user_rigger,
            dia_correlativo,
            fecha_reporte,
            unidad_cobro,
            fecha_inicio_servicio,
            fecha_termino_servicio,
            latitud_inicio_servicio,
            longitud_inicio_servicio,
            accuracy_firma,
            horas_operadas,
            horas_colacion,
            horas_minimas,
            horas_facturables,
            horas_sobretiempo,
            horometro_inicio,
            horometro_termino,
            odometro_inicio,
            odometro_termino,
            horometro_superestructura_ini,
            horometro_superestructura_fin,
            folio_fisico,
            foto_tablero_inicio,
            foto_tablero_termino,
            foto_odometro_inicio,
            foto_odometro_termino,
            foto_horometro,
            notas_mecanicas_gsp,
            observacion_trabajo,
            cliente_nombre,
            cliente_rut,
            cliente_cargo,
            cliente_firma_canvas_base64,
            horas_standby,
            horas_standby_cliente,
            horas_standby_gsp,
            motivo_standby,
            token_report,
            device_timestamp,
            id_doc_foto_inicio,
            id_doc_foto_termino,
            id_doc_foto_odometro_inicio,
            id_doc_foto_odometro_termino,
            id_doc_firma_cliente,
            ajustes_analista,
            fecha_transmision_termino,
            estado_reporte,
            es_reporte_interno,
            estado_jornada,
            fecha_registro
          ) VALUES (
            $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $47, $48, $49, $22, $23, $24, $25, $26, $27, $28, $29, $30, $31, $32, $33, $34, $35, $36, $37, $38, $39, $40, $41, $42, $43, $44, CURRENT_TIMESTAMP, $45, $46, 'FINALIZADA', CURRENT_TIMESTAMP
          )
          RETURNING *;
        `;

        const inRes = await db.query(insertSql, [
          id_proyecto,
          id_equipo || null,
          id_user_operador,
          id_user_rigger || null,
          dia_correlativo || 1,
          fecha_reporte,
          unidad_cobro,
          fecha_inicio_servicio,
          fecha_termino_servicio,
          latitud_inicio_servicio || null,
          longitud_inicio_servicio || null,
          accuracy_firma || null,
          horas_operadas || 0,
          (horas_colacion !== undefined && horas_colacion !== null && !isNaN(Number(horas_colacion))) ? Number(horas_colacion) : 0,
          horas_minimas,
          horas_facturables || 0,
          horas_sobretiempo || 0,
          horometro_inicio || null,
          horometro_termino || null,
          odometro_inicio || null,
          odometro_termino || null,
          foto_tablero_inicio || null,
          foto_tablero_termino || null,
          foto_odometro_inicio || null,
          foto_odometro_termino || null,
          fotoHorometroFinal,
          notas_mecanicas_gsp || '',
          observacion_trabajo || '',
          cliente_nombre || 'Supervisor Mandante',
          cliente_rut || '',
          cliente_cargo || 'Receptor en Obra',
          cliente_firma_canvas_base64 || null,
          horas_standby_cliente,
          horas_standby_cliente,
          horas_standby_gsp,
          motivo_standby,
          token_report,
          deviceTs,
          id_doc_foto_inicio || null,
          id_doc_foto_termino || null,
          id_doc_foto_odometro_inicio || null,
          id_doc_foto_odometro_termino || null,
          id_doc_firma_cliente || null,
          ajustesContingencia ? JSON.stringify(ajustesContingencia) : null,
          esReporteInterno ? 'REGISTRO_INTERNO' : 'PENDIENTE_VALIDACION',
          esReporteInterno,
          horoSuperIniGuardar,
          horoSuperFinGuardar,
          folioNormGuardar.value
        ]);
        reportGuardado = inRes.rows[0];
      }

      // Actualizar acumulados del equipo (Chasis, Superestructura/Grúa y Odómetro)
      if (id_equipo && (horometro_termino || odometro_termino || horoSuperFinGuardar !== null)) {
        try {
          await db.query(
            `UPDATE tequ_equipo
             SET json_data = CASE WHEN $5::numeric IS NOT NULL THEN jsonb_set(COALESCE(json_data, '{}'::jsonb), '{horometro}', $1::text::jsonb) ELSE json_data END,
                 horometro_chasis_acumulado = GREATEST(COALESCE(horometro_chasis_acumulado, 0), COALESCE($2::numeric, 0)),
                 horometro_grua_acumulado = GREATEST(COALESCE(horometro_grua_acumulado, 0), COALESCE($5::numeric, 0)),
                 odometro_acumulado = GREATEST(COALESCE(odometro_acumulado, 0), COALESCE($3::numeric, 0)),
                 fecha_ultima_lectura = CURRENT_TIMESTAMP,
                 fuente_ultima_lectura = 'REPORT_CIERRE'
             WHERE id_equipo = $4`,
            [
              JSON.stringify(horoSuperFinGuardar ?? horometro_termino ?? 0),
              parseNumNullable(horometro_termino) || 0,
              parseNumNullable(odometro_termino) || 0,
              id_equipo,
              horoSuperFinGuardar
            ]
          );
        } catch (e) {
          console.warn('No se pudo actualizar horómetro del equipo:', e.message);
        }
      }

      // REQ-988: Detección del Último Report para activar automáticamente la Hoja de Ruta de RETORNO
      let esUltimoReport = false;
      let viajeRetorno = null;

      try {
        const proyCheckRes = await db.query(
          'SELECT id_proyecto, codi_proyecto, json_field, fecha_plan_ini, fecha_plan_fin FROM tpry_proyecto WHERE id_proyecto = $1',
          [id_proyecto]
        );
        if (proyCheckRes.rows.length > 0) {
          const proyRow = proyCheckRes.rows[0];
          const totalDiasPermitidos = calcularCupoDiasHabiles(proyRow);
          const totalConsumidos = await getReportesConsumidosOT(id_proyecto, db);

          if (Number(dia_correlativo) >= Number(totalDiasPermitidos) || totalConsumidos >= totalDiasPermitidos) {
            esUltimoReport = true;
            viajeRetorno = await viajeModel.crearViajeRetorno({
              id_proyecto,
              id_equipo,
              id_user_chofer: id_user_operador,
              patente: null
            });
            console.log(`[REQ-988] Último Report detectado en OT ${proyRow.codi_proyecto}. Hoja de Ruta de RETORNO activada: ${viajeRetorno.token_viaje}`);
          }
        }
      } catch (errRetorno) {
        console.warn('[REQ-988] Error verificando/creando viaje de retorno:', errRetorno.message);
      }

      // [NIVEL 1 - SPEC-098] Compilar y archivar inmediatamente el PDF oficial de faena al cerrar la jornada
      if (reportGuardado && (cliente_firma_canvas_base64 || id_doc_firma_cliente || esContingencia || horas_operadas)) {
        try {
          const proyRes = await db.query(
            `SELECT p.id_proyecto, p.codi_proyecto, p.nombre_proyecto, p.json_field,
                    COALESCE(clt.name_empresa, clt.razon_social, p.json_field->'crm_v1'->'cliente'->>'razon_social', 'CLIENTE MANDANTE') AS cliente_nombre,
                    COALESCE(clt.rut_empresa, p.json_field->'crm_v1'->'cliente'->>'rut', 'S/R') AS cliente_rut,
                    COALESCE(p.json_field->>'obra_nombre', p.json_field->'crm_v1'->>'obra_nombre', p.json_field->'ejecucion_v1'->'cliente'->>'obra', p.nombre_proyecto) AS obra_nombre,
                    COALESCE(p.json_field->>'obra_direccion', p.json_field->'crm_v1'->>'obra_direccion', p.json_field->'ejecucion_v1'->'cliente'->>'direccion_faena', 'Faena en Terreno') AS obra_direccion
             FROM tpry_proyecto p
             LEFT JOIN tpar_empresas clt ON clt.id_empresa = p.id_empresa_cliente
             WHERE p.id_proyecto = $1`,
            [id_proyecto]
          );
          const proyRow = proyRes.rows[0] || {};
          const eqRes = await db.query('SELECT patente, modelo FROM tequ_equipo WHERE id_equipo = $1', [id_equipo]);
          const opRes = await db.query('SELECT name_frst, apellido_pat FROM tsec_users WHERE id_user = $1', [id_user_operador]);
          const rigRes = id_user_rigger ? await db.query('SELECT name_frst, apellido_pat FROM tsec_users WHERE id_user = $1', [id_user_rigger]) : { rows: [] };

          const pdfBuffer = await generarPdfReportDiario({
            report: {
              ...reportGuardado,
              id_reporte_avance: reportGuardado.id_reporte_avance,
              equipo_patente: eqRes.rows[0]?.patente || 'S/P',
              equipo_modelo: eqRes.rows[0]?.modelo || 'Grúa',
              op_nombre: opRes.rows[0]?.name_frst || '',
              op_apellido: opRes.rows[0]?.apellido_pat || '',
              rig_nombre: rigRes.rows[0]?.name_frst || null,
              rig_apellido: rigRes.rows[0]?.apellido_pat || null,
              cliente_nombre: cliente_nombre || proyRow.cliente_nombre,
              cliente_rut: cliente_rut || proyRow.cliente_rut,
              cliente_cargo: cliente_cargo || 'Receptor en Faena',
              cliente_firma_canvas_base64: cliente_firma_canvas_base64 || reportGuardado.cliente_firma_canvas_base64 || null,
              id_doc_firma_cliente: id_doc_firma_cliente || reportGuardado.id_doc_firma_cliente || null,
              contingencia_sin_firma: esContingencia,
              motivo_sin_firma_cliente: motivoContingenciaTrim || null,
              fecha_reporte: fecha_reporte || reportGuardado.fecha_reporte,
              fecha_inicio_servicio: hora_inicio || reportGuardado.fecha_inicio_servicio,
              fecha_termino_servicio: hora_termino || reportGuardado.fecha_termino_servicio
            },
            proyecto: {
              codi_proyecto: proyRow.codi_proyecto || `OT-${id_proyecto}`,
              cliente_nombre: proyRow.cliente_nombre,
              cliente_rut: proyRow.cliente_rut,
              obra_nombre: proyRow.obra_nombre,
              obra_direccion: proyRow.obra_direccion
            },
            validador: null,
            codigoFes: null
          });

          const path_relativo = buildStoragePath('GSP', 'reports');
          const targetDir = path.join(STORAGE_ROOT, path_relativo);
          if (!fs.existsSync(targetDir)) fs.mkdirSync(targetDir, { recursive: true });

          const fileName = `Report_Diario_OT_${proyRow.codi_proyecto || id_proyecto}_D${dia_correlativo || 1}_${Date.now()}.pdf`;
          const filePath = path.join(targetDir, fileName);
          fs.writeFileSync(filePath, pdfBuffer);

          const archivoM = new archivoModel();
          const docFile = await archivoM.insertarTfmgFile(
            'REPORT_DIARIO',
            'application/pdf',
            `Report_Diario_OT_${proyRow.codi_proyecto || id_proyecto}_D${dia_correlativo || 1}.pdf`,
            fileName,
            path_relativo,
            id_user_operador || 1,
            'A'
          );

          if (docFile?.id_doc) {
            await db.query('UPDATE tedp_reporte_avance SET id_doc_pdf = $1 WHERE id_reporte_avance = $2', [
              docFile.id_doc,
              reportGuardado.id_reporte_avance
            ]);
            reportGuardado.id_doc_pdf = docFile.id_doc;
          }
        } catch (pdfFaenaErr) {
          console.warn('[ReportDiario] Warning generando PDF en guardado de faena:', pdfFaenaErr.message);
        }
      }

      const folioGuardado = construirFolioReportCanonico(codiProyectoGuardar, id_proyecto, reportGuardado.dia_correlativo);
      reportGuardado.folio_report = folioGuardado;

      res.status(201).json({
        success: true,
        message: 'Report Diario guardado y firmado exitosamente',
        folio_report: folioGuardado,
        data: reportGuardado,
        es_ultimo_report: esUltimoReport,
        token_viaje_retorno: viajeRetorno?.token_viaje || null,
        id_log_desplazamiento_retorno: viajeRetorno?.id_log_desplazamiento || null
      });
    } catch (err) {
      console.error('Error al guardar report diario:', err);
      res.status(500).json({ error: err.message });
    }
  },

  // 4. Validar Report Diario (Analista en Torre de Control) — Con PIN FES, Doble Candado EDP/ITS, PDF Oficial y Despacho Opt-In
  async validarReportDiario(req, res) {
    try {
      const { id } = req.params;
      const { id_user_validador, obs_validador, ajustes } = req.body;

      if (!id) {
        return res.status(400).json({ error: 'id_reporte_avance es requerido' });
      }

      // DEV-07 / REQ-1235: Guardado administrativo directo de Folio Físico (metadata trazable RRHH, no altera horas ni montos EDP)
      if (req.body.solo_folio_fisico === true) {
        const folioNormSolo = normalizarFolioFisico(req.body.folio_fisico ?? ajustes?.folio_fisico ?? '');
        if (!folioNormSolo.valid) {
          return res.status(400).json({ success: false, error: folioNormSolo.error });
        }
        const repSoloRes = await db.query(
          `SELECT r.id_reporte_avance, r.id_proyecto, r.dia_correlativo, r.folio_fisico, r.ajustes_analista, p.codi_proyecto
           FROM tedp_reporte_avance r
           LEFT JOIN tpry_proyecto p ON r.id_proyecto = p.id_proyecto
           WHERE r.id_reporte_avance = $1`,
          [id]
        );
        if (repSoloRes.rows.length === 0) {
          return res.status(404).json({ success: false, error: 'Report no encontrado' });
        }
        const repSolo = repSoloRes.rows[0];
        const prevAjSolo = typeof repSolo.ajustes_analista === 'string'
          ? (() => { try { return JSON.parse(repSolo.ajustes_analista || '{}'); } catch (_) { return {}; } })()
          : (repSolo.ajustes_analista && typeof repSolo.ajustes_analista === 'object' ? repSolo.ajustes_analista : {});
        const histFolio = Array.isArray(prevAjSolo.historial_folio_fisico) ? [...prevAjSolo.historial_folio_fisico] : [];
        const userLog = req.user?.name_frst ? `${req.user.name_frst} ${req.user.apellido_pat || ''}`.trim() : (req.user?.email || 'Control Gestión');
        histFolio.push({
          fecha: new Date().toISOString(),
          id_user: Number(id_user_validador || req.user?.id_user || 0) || null,
          usuario: userLog,
          folio_anterior: repSolo.folio_fisico || null,
          folio_nuevo: folioNormSolo.value
        });
        const ajSolo = {
          ...prevAjSolo,
          folio_fisico: folioNormSolo.value,
          historial_folio_fisico: histFolio
        };
        const upSolo = await db.query(
          `UPDATE tedp_reporte_avance
           SET folio_fisico = $1,
               ajustes_analista = $2::jsonb,
               id_doc_pdf = NULL
           WHERE id_reporte_avance = $3
           RETURNING *`,
          [folioNormSolo.value, JSON.stringify(ajSolo), id]
        );
        const rowSolo = upSolo.rows[0];
        rowSolo.folio_report = construirFolioReportCanonico(repSolo.codi_proyecto, repSolo.id_proyecto, rowSolo.dia_correlativo);
        return res.json({
          success: true,
          modo: 'SOLO_FOLIO_FISICO',
          message: 'Folio Físico actualizado exitosamente.',
          data: rowSolo
        });
      }

      // 4.1 Resolver un validador válido en tsec_users
      let validValidadorId = Number(id_user_validador || req.user?.id_user || 10);
      const uCheck = await db.query('SELECT id_user FROM tsec_users WHERE id_user = $1', [validValidadorId]);
      if (uCheck.rows.length > 0) {
        validValidadorId = uCheck.rows[0].id_user;
      }

      // 4.2 Validar PIN FES del Analista (Firma Electrónica Simple)
      const pinRaw = (req.body.pin || req.body.pass_fes) ? String(req.body.pin || req.body.pass_fes).trim() : '';
      const pinHash = (req.body.pin_hash || req.body.pass_hash_fes || '').trim();

      if (!pinHash && !pinRaw) {
        return res.status(400).json({ error: 'El PIN de 4 dígitos para Firma Electrónica Simple (FES) es obligatorio.' });
      }

      const validadorUserRes = await db.query(
        'SELECT id_user, name_frst, apellido_pat, rut, email, pass_hash_fes FROM tsec_users WHERE id_user = $1',
        [validValidadorId]
      );
      if (validadorUserRes.rows.length === 0) {
        return res.status(404).json({ error: 'Usuario validador no encontrado en el sistema.' });
      }
      const validadorUser = validadorUserRes.rows[0];

      const computedHash = pinHash || crypto.createHash('sha256').update(pinRaw.toLowerCase()).digest('hex');

      if (!validadorUser.pass_hash_fes) {
        return res.status(400).json({ error: 'El usuario no tiene un PIN de firma FES enrolado en su cuenta.' });
      }

      if (computedHash.toLowerCase() !== validadorUser.pass_hash_fes.toLowerCase()) {
        return res.status(401).json({ error: 'PIN de Firma Electrónica Simple (FES) incorrecto.' });
      }

      // 4.3 Consultar report actual con detalles de proyecto, equipo, operador, rigger y mandante
      const repQuery = `
        SELECT 
          r.*,
          to_char(r.fecha_reporte, 'YYYY-MM-DD') AS fecha_reporte_iso,
          to_char(r.fecha_inicio_servicio AT TIME ZONE 'America/Santiago', 'HH24:MI') AS hora_inicio,
          to_char(r.fecha_termino_servicio AT TIME ZONE 'America/Santiago', 'HH24:MI') AS hora_termino,
          p.codi_proyecto,
          p.json_field as proyecto_json,
          COALESCE(p.nombre_proyecto, 'Servicio de Izaje') as nombre_proyecto,
          COALESCE(clt.razon_social, clt.name_empresa, r.cliente_nombre, 'Cliente Mandante') as cliente_nombre_empresa,
          COALESCE(clt.rut_empresa, r.cliente_rut, '') as cliente_rut_empresa,
          COALESCE(p.json_field->'crm_v1'->>'obra_nombre', p.json_field->>'obra_nombre', 'Faena') as obra_nombre,
          COALESCE(p.json_field->'crm_v1'->>'obra_direccion', p.json_field->>'obra_direccion', 'Terreno en Faena') as obra_direccion,
          COALESCE(p.json_field->'crm_v1'->'contacto_obj'->>'correo', p.json_field->'crm_v1'->>'contacto_email', p.json_field->'crm_v1'->>'cliente_email', p.json_field->>'cliente_email', '') as cliente_email,
          COALESCE(p.json_field->'crm_v1'->'contacto_obj'->>'telefono', p.json_field->'crm_v1'->>'representante_telefono', p.json_field->'crm_v1'->>'telefono_contacto', p.json_field->'cliente'->>'telefono', '') as cliente_telefono,
          COALESCE(e.patente, 'S/P') as equipo_patente,
          COALESCE(e.modelo, '') as equipo_modelo,
          u_op.name_frst as op_nombre,
          u_op.apellido_pat as op_apellido,
          u_op.apellido_mat as op_apellido_mat,
          u_op.email as op_email,
          u_rig.name_frst as rig_nombre,
          u_rig.apellido_pat as rig_apellido,
          u_rig.apellido_mat as rig_apellido_mat,
          u_val.name_frst as val_nombre,
          u_val.apellido_pat as val_apellido,
          u_val.rut as val_rut,
          u_val.email as val_email
        FROM tedp_reporte_avance r
        LEFT JOIN tpry_proyecto p ON r.id_proyecto = p.id_proyecto
        LEFT JOIN tpar_empresas clt ON p.id_empresa_cliente = clt.id_empresa
        LEFT JOIN tequ_equipo e ON r.id_equipo = e.id_equipo
        LEFT JOIN tsec_users u_op ON r.id_user_operador = u_op.id_user
        LEFT JOIN tsec_users u_rig ON r.id_user_rigger = u_rig.id_user
        LEFT JOIN tsec_users u_val ON u_val.id_user = $1
        WHERE r.id_reporte_avance = $2
      `;
      const repRes = await db.query(repQuery, [validValidadorId, id]);

      if (repRes.rows.length === 0) {
        return res.status(404).json({ error: 'Report no encontrado' });
      }

      const rep = repRes.rows[0];

      // 4.3.B SPEC-088 INV-14 / REQ-1203: Evaluación independiente de Doble Candado (EDP Comercial vs ITS Costos)
      const edpLockRes = await db.query(`
        SELECT ep.id_edp, ep.numero_edp, ep.estado_edp, ep.naturaleza_edp
        FROM (
          SELECT e1.id_edp, e1.numero_edp, e1.estado_edp, COALESCE(e1.naturaleza_edp, 'DE_COBRO') AS naturaleza_edp, 1 AS prioridad
          FROM tedp_estado_pago e1
          WHERE e1.id_edp = $1
            AND COALESCE(e1.estado_edp, '') != 'ANULADO'
            AND UPPER(COALESCE(e1.naturaleza_edp, 'DE_COBRO')) = 'DE_COBRO'
          UNION ALL
          SELECT e2.id_edp, e2.numero_edp, e2.estado_edp, COALESCE(e2.naturaleza_edp, 'DE_COBRO') AS naturaleza_edp, 2 AS prioridad
          FROM tedp_estado_pago_reporte epr
          JOIN tedp_estado_pago e2 ON epr.id_edp = e2.id_edp
          WHERE epr.id_reporte_avance = $2
            AND COALESCE(e2.estado_edp, '') != 'ANULADO'
            AND UPPER(COALESCE(e2.naturaleza_edp, 'DE_COBRO')) = 'DE_COBRO'
        ) ep
        ORDER BY ep.prioridad ASC, ep.id_edp DESC
        LIMIT 1
      `, [rep.id_edp || null, id]);
      const edpActivoRow = edpLockRes.rows[0] || null;
      const candadoComercialEdp = Boolean(edpActivoRow);

      const itsLockRes = await db.query(
        `SELECT i.id_its, i.folio_its, i.estado_its
         FROM tits_jornada_detalle jd
         INNER JOIN tits_informe_termino i ON jd.id_its = i.id_its
         WHERE jd.id_reporte_avance = $1
           AND UPPER(COALESCE(i.estado_its, '')) IN ('CONCLUIDO', 'APROBADO', 'RECIBIDO_CONTABILIDAD')
         ORDER BY i.id_its DESC
         LIMIT 1`,
        [Number(id)]
      );
      const itsProyectoRow = itsLockRes.rows[0] || null;
      const estadoItsProyecto = String(itsProyectoRow?.estado_its || '').toUpperCase();
      // candadoCostosIts = true SOLO cuando el ITS fue sellado por Contabilidad; no bloquea RRHH para perfiles autorizados (REQ-1268)
      const candadoCostosIts = Boolean(itsProyectoRow);

      // 4.4 Evaluar si el analista realizó ajustes comerciales o de fecha (INV-15)
      let huboAjustes = false;
      let nuevoHorasOperadas = parseFloat(rep.horas_operadas || 0);
      let nuevoHorasFacturables = parseFloat(rep.horas_facturables || nuevoHorasOperadas);
      let nuevoHorasColacion = (rep.horas_colacion !== undefined && rep.horas_colacion !== null && !isNaN(parseFloat(rep.horas_colacion)))
        ? parseFloat(rep.horas_colacion)
        : 0.0;
      let nuevoHorometroInicio = parseFloat(rep.horometro_inicio || 0);
      let nuevoHorometroTermino = parseFloat(rep.horometro_termino || 0);
      let nuevoOdometroInicio = parseFloat(rep.odometro_inicio || 0);
      let nuevoOdometroTermino = parseFloat(rep.odometro_termino || 0);
      let nuevoHoroSuperIni = parseNumNullable(rep.horometro_superestructura_ini);
      let nuevoHoroSuperFin = parseNumNullable(rep.horometro_superestructura_fin);
      let nuevoFolioFisico = rep.folio_fisico ? String(rep.folio_fisico).trim().toUpperCase() : null;
      let nuevaFechaInicio = rep.fecha_inicio_servicio;
      let nuevaFechaTermino = rep.fecha_termino_servicio;
      let nuevoSobretiempo = parseFloat(rep.horas_sobretiempo || 0);
      let nuevoIdOperador = rep.id_user_operador ? Number(rep.id_user_operador) : null;
      let nuevoIdRigger = rep.id_user_rigger ? Number(rep.id_user_rigger) : null;
      let nuevoIdEquipo = rep.id_equipo ? Number(rep.id_equipo) : null;
      let nuevoEquipoPatente = rep.equipo_patente || '';
      let nuevoEquipoModelo = rep.equipo_modelo || '';
      let nuevoOpNombre = rep.op_nombre || '';
      let nuevoOpApellido = rep.op_apellido || '';
      let nuevoOpApellidoMat = rep.op_apellido_mat || '';
      let nuevoOpEmail = rep.op_email || '';
      let nuevoRigNombre = rep.rig_nombre || '';
      let nuevoRigApellido = rep.rig_apellido || '';
      let nuevoRigApellidoMat = rep.rig_apellido_mat || '';
      let payloadAjustes = rep.ajustes_analista || null;

      const origFechaReporte = rep.fecha_reporte_iso || normalizarFechaIso(rep.fecha_reporte) || fechaHoyChile();
      let nuevaFechaReporte = origFechaReporte;

      const obsCliReq = req.body.observaciones_cliente !== undefined 
        ? req.body.observaciones_cliente 
        : (req.body.obs_cliente !== undefined ? req.body.obs_cliente : (ajustes && typeof ajustes === 'object' ? (ajustes.observaciones_cliente !== undefined ? ajustes.observaciones_cliente : (ajustes.obs_cliente ?? null)) : null));
      const origObsCliente = rep.observaciones_cliente || rep.ajustes_analista?.observaciones_cliente || '';
      const difObsCliente = obsCliReq !== null && String(obsCliReq).trim() !== String(origObsCliente).trim();

      const parseHHMM = (val, def) => {
        if (!val) return def;
        try {
          const s = String(val).trim();
          if (/^\d{2}:\d{2}$/.test(s)) return s;
          const d = new Date(val);
          if (!isNaN(d.getTime())) {
            return d.toLocaleTimeString('es-CL', {
              timeZone: 'America/Santiago',
              hour: '2-digit',
              minute: '2-digit',
              hour12: false
            });
          }
        } catch (e) {}
        return def;
      };

      const origHInicio = rep.hora_inicio || parseHHMM(rep.fecha_inicio_servicio, '08:00');
      const origHTermino = rep.hora_termino || parseHHMM(rep.fecha_termino_servicio, '18:00');

      let hInicio = null;
      let hTermino = null;
      let hCol = null;
      let horoIni = null;
      let horoFin = null;
      let odoIni = null;
      let odoFin = null;
      let horoSuperIni = undefined;
      let horoSuperFin = undefined;
      let folioFisicoReq = { provided: false, valid: true, value: null };
      let hFact = null;
      let hOper = null;
      let reqOpId = null;
      let reqEqId = null;
      let reqRigId = null;
      let difFechaReporte = false;
      let difHInicio = false;
      let difHTermino = false;
      let difCol = false;
      let difHoroIni = false;
      let difHoroFin = false;
      let difOdoIni = false;
      let difOdoFin = false;
      let difHoroSuperIni = false;
      let difHoroSuperFin = false;
      let difFolioFisico = false;
      let difFact = false;
      let difOper = false;
      let difOperador = false;
      let difRigger = false;
      let difEquipo = false;

      if (ajustes && typeof ajustes === 'object') {
        const reqFechaRepRaw = ajustes.fecha_reporte ? String(ajustes.fecha_reporte).trim().slice(0, 10) : null;
        if (reqFechaRepRaw && /^\d{4}-\d{2}-\d{2}$/.test(reqFechaRepRaw) && !isNaN(new Date(`${reqFechaRepRaw}T12:00:00Z`).getTime())) {
          difFechaReporte = reqFechaRepRaw !== origFechaReporte;
          if (difFechaReporte) nuevaFechaReporte = reqFechaRepRaw;
        }
        hInicio = ajustes.hora_inicio || null;
        hTermino = ajustes.hora_termino || null;
        hCol = ajustes.horas_colacion !== undefined && ajustes.horas_colacion !== null ? parseFloat(ajustes.horas_colacion) : null;
        horoIni = ajustes.horometro_inicio !== undefined && ajustes.horometro_inicio !== null ? parseFloat(ajustes.horometro_inicio) : null;
        horoFin = ajustes.horometro_termino !== undefined && ajustes.horometro_termino !== null ? parseFloat(ajustes.horometro_termino) : null;
        odoIni = ajustes.odometro_inicio !== undefined && ajustes.odometro_inicio !== null ? parseFloat(ajustes.odometro_inicio) : null;
        odoFin = ajustes.odometro_termino !== undefined && ajustes.odometro_termino !== null ? parseFloat(ajustes.odometro_termino) : null;
        if (Object.prototype.hasOwnProperty.call(ajustes, 'horometro_superestructura_ini')) {
          horoSuperIni = parseNumNullable(ajustes.horometro_superestructura_ini);
        }
        if (Object.prototype.hasOwnProperty.call(ajustes, 'horometro_superestructura_fin')) {
          horoSuperFin = parseNumNullable(ajustes.horometro_superestructura_fin);
        }
        if (Object.prototype.hasOwnProperty.call(ajustes, 'folio_fisico') || Object.prototype.hasOwnProperty.call(req.body, 'folio_fisico')) {
          folioFisicoReq = normalizarFolioFisico(
            Object.prototype.hasOwnProperty.call(ajustes, 'folio_fisico') ? ajustes.folio_fisico : req.body.folio_fisico
          );
          if (!folioFisicoReq.valid) {
            return res.status(400).json({ success: false, error: folioFisicoReq.error });
          }
        }
        hFact = ajustes.horas_facturables !== undefined && ajustes.horas_facturables !== null ? parseFloat(ajustes.horas_facturables) : null;
        hOper = ajustes.horas_operadas !== undefined && ajustes.horas_operadas !== null ? parseFloat(ajustes.horas_operadas) : null;
        reqOpId = ajustes.id_user_operador !== undefined && ajustes.id_user_operador !== null && ajustes.id_user_operador !== ''
          ? Number(ajustes.id_user_operador)
          : null;
        reqEqId = ajustes.id_equipo !== undefined && ajustes.id_equipo !== null && ajustes.id_equipo !== ''
          ? Number(ajustes.id_equipo)
          : null;
        difEquipo = reqEqId !== null && reqEqId > 0 && reqEqId !== nuevoIdEquipo;
        const tieneAjusteRigger = Object.prototype.hasOwnProperty.call(ajustes, 'id_user_rigger');
        reqRigId = tieneAjusteRigger && ajustes.id_user_rigger !== null && ajustes.id_user_rigger !== ''
          ? Number(ajustes.id_user_rigger)
          : null;

        difHInicio = Boolean(hInicio && hInicio !== origHInicio);
        difHTermino = Boolean(hTermino && hTermino !== origHTermino);
        difCol = hCol !== null && Math.abs(hCol - nuevoHorasColacion) > 0.01;
        difHoroIni = horoIni !== null && Math.abs(horoIni - nuevoHorometroInicio) > 0.01;
        difHoroFin = horoFin !== null && Math.abs(horoFin - nuevoHorometroTermino) > 0.01;
        difOdoIni = odoIni !== null && Math.abs(odoIni - nuevoOdometroInicio) > 0.1;
        difOdoFin = odoFin !== null && Math.abs(odoFin - nuevoOdometroTermino) > 0.1;
        difHoroSuperIni = horoSuperIni !== undefined && horoSuperIni !== nuevoHoroSuperIni && (horoSuperIni === null || nuevoHoroSuperIni === null || Math.abs(horoSuperIni - nuevoHoroSuperIni) > 0.01);
        difHoroSuperFin = horoSuperFin !== undefined && horoSuperFin !== nuevoHoroSuperFin && (horoSuperFin === null || nuevoHoroSuperFin === null || Math.abs(horoSuperFin - nuevoHoroSuperFin) > 0.01);
        difFolioFisico = folioFisicoReq.provided && folioFisicoReq.value !== nuevoFolioFisico;
        difFact = hFact !== null && Math.abs(hFact - nuevoHorasFacturables) > 0.01;
        difOper = hOper !== null && Math.abs(hOper - nuevoHorasOperadas) > 0.01;
        difOperador = reqOpId !== null && reqOpId !== nuevoIdOperador;
        difRigger = tieneAjusteRigger && reqRigId !== nuevoIdRigger;
      } else if (Object.prototype.hasOwnProperty.call(req.body, 'folio_fisico')) {
        folioFisicoReq = normalizarFolioFisico(req.body.folio_fisico);
        if (!folioFisicoReq.valid) {
          return res.status(400).json({ success: false, error: folioFisicoReq.error });
        }
        difFolioFisico = folioFisicoReq.provided && folioFisicoReq.value !== nuevoFolioFisico;
      }

      const hayAjustesComerciales = Boolean(
        difFechaReporte || difHInicio || difHTermino || difCol || difHoroIni || difHoroFin ||
        difOdoIni || difOdoFin || difHoroSuperIni || difHoroSuperFin || difFolioFisico ||
        difFact || difOper || difEquipo || difObsCliente
      );
      const reqLiq = req.body.liquidacion_personal_dia || ajustes?.liquidacion_personal_dia || null;

      // Permitir corregir Operador/Rigger también desde solo_liquidacion_rrhh sin tocar datos comerciales del EDP
      if (req.body.solo_liquidacion_rrhh === true || (candadoComercialEdp === true && !hayAjustesComerciales)) {
        const rawOpSolo = reqLiq?.id_user_operador !== undefined ? reqLiq.id_user_operador : req.body.id_user_operador;
        if (!difOperador && rawOpSolo !== undefined && rawOpSolo !== null && rawOpSolo !== '') {
          reqOpId = Number(rawOpSolo);
          difOperador = reqOpId !== nuevoIdOperador;
        }
        const tieneRigBody = reqLiq && Object.prototype.hasOwnProperty.call(reqLiq, 'id_user_rigger')
          ? true
          : Object.prototype.hasOwnProperty.call(req.body, 'id_user_rigger');
        if (!difRigger && tieneRigBody) {
          const rawRigSolo = reqLiq && Object.prototype.hasOwnProperty.call(reqLiq, 'id_user_rigger')
            ? reqLiq.id_user_rigger
            : req.body.id_user_rigger;
          reqRigId = (rawRigSolo !== null && rawRigSolo !== undefined && rawRigSolo !== '') ? Number(rawRigSolo) : null;
          difRigger = reqRigId !== nuevoIdRigger;
        }
      }
      const hayAjustesTripulacion = Boolean(difOperador || difRigger);
      const esSoloLiquidacionRrhh = req.body.solo_liquidacion_rrhh === true ||
        (candadoComercialEdp === true && (Boolean(reqLiq) || hayAjustesTripulacion) && !hayAjustesComerciales);

      // Bloqueo comercial por EDP si intenta modificar campos comerciales del cliente
      if (candadoComercialEdp && !esSoloLiquidacionRrhh) {
        return res.status(409).json({
          success: false,
          codigo: 'INMUTABILIDAD_COMERCIAL_EDP',
          error: `INMUTABILIDAD_COMERCIAL_EDP: Este reporte se encuentra liquidado en el Estado de Pago ${edpActivoRow.numero_edp || ('#' + edpActivoRow.id_edp)} (Estado: ${edpActivoRow.estado_edp}) y sus datos comerciales no pueden ser modificados.`
        });
      }

      // Evaluar si hubo cambios en liquidación RRHH
      const prevLiqActual = rep.ajustes_analista?.liquidacion_personal_dia || null;
      const cambioLiquidacionRrhh = Boolean(reqLiq) && (
        !prevLiqActual ||
        (reqLiq.horas_faena_pagar !== undefined && Math.abs(Number(reqLiq.horas_faena_pagar) - Number(prevLiqActual.horas_faena_pagar || 0)) > 0.01) ||
        (reqLiq.horas_flete_pagar !== undefined && Math.abs(Number(reqLiq.horas_flete_pagar) - Number(prevLiqActual.horas_flete_pagar || 0)) > 0.01) ||
        (reqLiq.horas_dobles_operador !== undefined && Math.abs(Number(reqLiq.horas_dobles_operador) - Number(prevLiqActual.horas_dobles_operador || 0)) > 0.01) ||
        (reqLiq.horas_totales_pagar !== undefined && Math.abs(Number(reqLiq.horas_totales_pagar) - Number(prevLiqActual.horas_totales_pagar || 0)) > 0.01) ||
        (reqLiq.precio_unitario !== undefined && Math.abs(Number(reqLiq.precio_unitario) - Number(prevLiqActual.precio_unitario || 0)) > 1) ||
        (reqLiq.monto_viatico_operador !== undefined && Math.abs(Number(reqLiq.monto_viatico_operador) - Number(prevLiqActual.monto_viatico_operador || 0)) > 1) ||
        (reqLiq.horas_totales_rigger !== undefined && Math.abs(Number(reqLiq.horas_totales_rigger) - Number(prevLiqActual.horas_totales_rigger || 0)) > 0.01) ||
        (reqLiq.monto_viatico_rigger !== undefined && Math.abs(Number(reqLiq.monto_viatico_rigger) - Number(prevLiqActual.monto_viatico_rigger || 0)) > 1)
      );

      // REQ-1268: Perfiles autorizados (Admin y GSP_APROB / Control de Gestión Yiara; excluido GSP_PROG)
      // pueden modificar liquidación RRHH y Operador/Rigger con PIN FES incluso si el ITS ya fue concluido por Contabilidad.
      if (candadoCostosIts && (cambioLiquidacionRrhh || hayAjustesTripulacion || esSoloLiquidacionRrhh)) {
        const rolesValRes = await db.query(
          `SELECT r.name_rol
           FROM tsec_user_roles ur
           JOIN tsec_roles r ON ur.id_rol = r.id_rol
           WHERE ur.id_user = $1`,
          [validValidadorId]
        );
        const rolesValidador = rolesValRes.rows.map(r => String(r.name_rol || '').trim().toUpperCase());
        const esAdminVal = rolesValidador.some(r => ['ADMIN', 'ADMINISTRADOR', 'GSP_ADMIN'].includes(r));
        const esAprobadorCg = rolesValidador.includes('GSP_APROB');
        const esYiara = String(validadorUser.email || '').trim().toLowerCase() === 'controlflota@arriendosanpablo.cl';
        if (!esAdminVal && !esAprobadorCg && !esYiara) {
          return res.status(403).json({
            success: false,
            codigo: 'FORBIDDEN_RRHH_FES',
            error: 'FORBIDDEN_RRHH_FES: Solo Control de Gestión (GSP_APROB) o Administración pueden editar liquidación RRHH y tripulación cuando el ITS ya fue concluido por Contabilidad.'
          });
        }
      }

      const prevOperadorMeta = {
        id_user: rep.id_user_operador ? Number(rep.id_user_operador) : null,
        nombre: formatearNombreUsuario3Partes(rep.op_nombre, rep.op_apellido, rep.op_apellido_mat, '') || null
      };
      const prevRiggerMeta = {
        id_user: rep.id_user_rigger ? Number(rep.id_user_rigger) : null,
        nombre: rep.id_user_rigger ? (formatearNombreUsuario3Partes(rep.rig_nombre, rep.rig_apellido, rep.rig_apellido_mat, '') || null) : null
      };

      // Resolver Operador y Rigger desde tsec_users tanto en validación completa como en SOLO_LIQUIDACION_RRHH
      if (difOperador && reqOpId) {
        const uOpRes = await db.query('SELECT id_user, name_frst, apellido_pat, apellido_mat, email FROM tsec_users WHERE id_user = $1', [reqOpId]);
        if (uOpRes.rows.length > 0) {
          nuevoIdOperador = uOpRes.rows[0].id_user;
          nuevoOpNombre = uOpRes.rows[0].name_frst || '';
          nuevoOpApellido = uOpRes.rows[0].apellido_pat || '';
          nuevoOpApellidoMat = uOpRes.rows[0].apellido_mat || '';
          nuevoOpEmail = uOpRes.rows[0].email || '';
        }
      }
      if (difRigger) {
        if (reqRigId) {
          const uRigRes = await db.query('SELECT id_user, name_frst, apellido_pat, apellido_mat FROM tsec_users WHERE id_user = $1', [reqRigId]);
          if (uRigRes.rows.length > 0) {
            nuevoIdRigger = uRigRes.rows[0].id_user;
            nuevoRigNombre = uRigRes.rows[0].name_frst || '';
            nuevoRigApellido = uRigRes.rows[0].apellido_pat || '';
            nuevoRigApellidoMat = uRigRes.rows[0].apellido_mat || '';
          }
        } else {
          nuevoIdRigger = null;
          nuevoRigNombre = '';
          nuevoRigApellido = '';
          nuevoRigApellidoMat = '';
        }
      }

      if (!esSoloLiquidacionRrhh && (hayAjustesComerciales || hayAjustesTripulacion)) {
        huboAjustes = true;

        const fechaBase = nuevaFechaReporte || origFechaReporte || fechaHoyChile();
        if (difFechaReporte || difHInicio || difHTermino) {
          const tsCalc = construirTimestampsJornada(fechaBase, hInicio || origHInicio, hTermino || origHTermino);
          if (tsCalc.fecha_inicio_servicio) nuevaFechaInicio = tsCalc.fecha_inicio_servicio;
          if (tsCalc.fecha_termino_servicio) nuevaFechaTermino = tsCalc.fecha_termino_servicio;
        }

        const origOperadorNombre = formatearNombreUsuario3Partes(rep.op_nombre, rep.op_apellido, rep.op_apellido_mat, 'Sin Operador');
        const origRiggerNombre = rep.id_user_rigger ? formatearNombreUsuario3Partes(rep.rig_nombre, rep.rig_apellido, rep.rig_apellido_mat, 'Rigger') : 'Sin Rigger';
        const origEquipoPatente = rep.equipo_patente || 'S/P';
        const origEquipoModelo = rep.equipo_modelo || '';

        if (difEquipo && reqEqId) {
          const uEqRes = await db.query('SELECT id_equipo, patente, modelo, marca FROM tequ_equipo WHERE id_equipo = $1', [reqEqId]);
          if (uEqRes.rows.length > 0) {
            nuevoIdEquipo = uEqRes.rows[0].id_equipo;
            nuevoEquipoPatente = uEqRes.rows[0].patente || '';
            nuevoEquipoModelo = uEqRes.rows[0].modelo || '';
            const relCheck = await db.query(
              'SELECT id_rel_equipo FROM tpry_rel_equipo WHERE id_proyecto = $1 AND id_equipo = $2',
              [rep.id_proyecto, nuevoIdEquipo]
            );
            if (relCheck.rows.length === 0) {
              await db.query(
                `INSERT INTO tpry_rel_equipo (id_proyecto, id_equipo, fecha_plan_ini, fecha_plan_fin, estado_real, activo)
                 SELECT
                   p.id_proyecto,
                   $2,
                   COALESCE(p.fecha_plan_ini, CURRENT_TIMESTAMP),
                   COALESCE(p.fecha_plan_fin, CURRENT_TIMESTAMP + INTERVAL '10 hours'),
                   'CONFIRMADO',
                   true
                 FROM tpry_proyecto p
                 WHERE p.id_proyecto = $1`,
                [rep.id_proyecto, nuevoIdEquipo]
              );
            }
          }
        }

        const ajustadoOperadorNombre = formatearNombreUsuario3Partes(nuevoOpNombre, nuevoOpApellido, nuevoOpApellidoMat, 'Sin Operador');
        const ajustadoRiggerNombre = nuevoIdRigger ? formatearNombreUsuario3Partes(nuevoRigNombre, nuevoRigApellido, nuevoRigApellidoMat, 'Rigger') : 'Sin Rigger';

        payloadAjustes = {
          modificado: true,
          fecha_ajuste: new Date().toISOString(),
          id_user_analista: validValidadorId,
          nombre_analista: `${validadorUser.name_frst} ${validadorUser.apellido_pat || ''}`.trim(),
          observaciones_cliente: obsCliReq !== null ? String(obsCliReq).trim() : origObsCliente,
          valores_originales: {
            fecha_reporte: origFechaReporte,
            hora_inicio: origHInicio,
            hora_termino: origHTermino,
            horas_operadas: nuevoHorasOperadas,
            horas_facturables: nuevoHorasFacturables,
            horas_colacion: nuevoHorasColacion,
            horometro_inicio: nuevoHorometroInicio,
            horometro_termino: nuevoHorometroTermino,
            odometro_inicio: nuevoOdometroInicio,
            odometro_termino: nuevoOdometroTermino,
            horometro_superestructura_ini: nuevoHoroSuperIni,
            horometro_superestructura_fin: nuevoHoroSuperFin,
            folio_fisico: nuevoFolioFisico,
            id_user_operador: rep.id_user_operador ? Number(rep.id_user_operador) : null,
            operador_nombre: origOperadorNombre,
            id_user_rigger: rep.id_user_rigger ? Number(rep.id_user_rigger) : null,
            rigger_nombre: origRiggerNombre,
            id_equipo: rep.id_equipo ? Number(rep.id_equipo) : null,
            equipo_patente: origEquipoPatente,
            equipo_modelo: origEquipoModelo,
            observaciones_cliente: origObsCliente
          },
          valores_ajustados: {
            fecha_reporte: nuevaFechaReporte,
            hora_inicio: hInicio || origHInicio,
            hora_termino: hTermino || origHTermino,
            horas_operadas: hOper !== null ? hOper : nuevoHorasOperadas,
            horas_facturables: hFact !== null ? hFact : nuevoHorasFacturables,
            horas_colacion: hCol !== null ? hCol : nuevoHorasColacion,
            horometro_inicio: horoIni !== null ? horoIni : nuevoHorometroInicio,
            horometro_termino: horoFin !== null ? horoFin : nuevoHorometroTermino,
            odometro_inicio: odoIni !== null ? odoIni : nuevoOdometroInicio,
            odometro_termino: odoFin !== null ? odoFin : nuevoOdometroTermino,
            horometro_superestructura_ini: horoSuperIni !== undefined ? horoSuperIni : nuevoHoroSuperIni,
            horometro_superestructura_fin: horoSuperFin !== undefined ? horoSuperFin : nuevoHoroSuperFin,
            folio_fisico: folioFisicoReq.provided ? folioFisicoReq.value : nuevoFolioFisico,
            id_user_operador: nuevoIdOperador,
            operador_nombre: ajustadoOperadorNombre,
            id_user_rigger: nuevoIdRigger,
            rigger_nombre: ajustadoRiggerNombre,
            id_equipo: nuevoIdEquipo,
            equipo_patente: nuevoEquipoPatente,
            equipo_modelo: nuevoEquipoModelo,
            observaciones_cliente: obsCliReq !== null ? String(obsCliReq).trim() : origObsCliente
          },
          observacion_ajuste: obs_validador || 'Ajustes validados por Control de Gestión'
        };

        if (hFact !== null) nuevoHorasFacturables = hFact;
        if (hOper !== null) nuevoHorasOperadas = hOper;
        if (hCol !== null) nuevoHorasColacion = hCol;
        if (horoIni !== null) nuevoHorometroInicio = horoIni;
        if (horoFin !== null) nuevoHorometroTermino = horoFin;
        if (odoIni !== null) nuevoOdometroInicio = odoIni;
        if (odoFin !== null) nuevoOdometroTermino = odoFin;
        if (horoSuperIni !== undefined) nuevoHoroSuperIni = horoSuperIni;
        if (horoSuperFin !== undefined) nuevoHoroSuperFin = horoSuperFin;
        if (folioFisicoReq.provided) nuevoFolioFisico = folioFisicoReq.value;

        const baseMin = (rep.horas_minimas !== undefined && rep.horas_minimas !== null && String(rep.horas_minimas).trim() !== '')
          ? parseFloat(rep.horas_minimas)
          : 4.0;
        nuevoSobretiempo = baseMin > 0 ? Math.max(0, nuevoHorasFacturables - baseMin) : 0;
      }

      // 4.4.B SPEC-106: Calcular y persistir Liquidación Diaria de Personal y Viáticos (RRHH / Control de Gestión)
      const [viajesResVal, catalogoTarifasVal] = await Promise.all([
        db.query('SELECT * FROM tequ_log_desplazamiento WHERE id_proyecto = $1 ORDER BY id_log_desplazamiento ASC', [rep.id_proyecto]),
        obtenerTarifasDesdeBD()
      ]);
      const liqBase = construirLiquidacionPersonalDiaReport({
        rep: {
          ...rep,
          fecha_reporte_fmt: nuevaFechaReporte,
          id_user_operador: nuevoIdOperador,
          operador_nombre: formatearNombreUsuario3Partes(nuevoOpNombre, nuevoOpApellido, nuevoOpApellidoMat, nuevoOpEmail || 'Operador'),
          id_user_rigger: nuevoIdRigger,
          rigger_nombre: nuevoIdRigger ? (formatearNombreUsuario3Partes(nuevoRigNombre, nuevoRigApellido, nuevoRigApellidoMat, 'Rigger') || null) : null,
          horas_operadas: nuevoHorasOperadas,
          horas_facturables: nuevoHorasFacturables,
          horas_colacion: nuevoHorasColacion,
          fecha_inicio_servicio: nuevaFechaInicio,
          fecha_termino_servicio: nuevaFechaTermino,
          ajustes_analista: null
        },
        proyectoJson: rep.proyecto_json,
        viajesProyecto: viajesResVal.rows || [],
        catalogoTarifas: catalogoTarifasVal
      });

      const horasFaenaFinal = reqLiq?.horas_faena_pagar !== undefined && reqLiq?.horas_faena_pagar !== null
        ? Number(reqLiq.horas_faena_pagar)
        : Number(liqBase.horas_faena_pagar || 0);
      const horasFleteFinal = reqLiq?.horas_flete_pagar !== undefined && reqLiq?.horas_flete_pagar !== null
        ? Number(reqLiq.horas_flete_pagar)
        : Number(liqBase.horas_flete_pagar || 0);
      const horasTotalesFinal = Number((horasFaenaFinal + horasFleteFinal).toFixed(2));
      const horasDoblesFinal = reqLiq?.horas_dobles_operador !== undefined && reqLiq?.horas_dobles_operador !== null
        ? Math.max(0, Number(reqLiq.horas_dobles_operador))
        : Number(liqBase.horas_dobles_operador || 0);
      const precioUnitarioFinal = reqLiq?.precio_unitario !== undefined && reqLiq?.precio_unitario !== null
        ? Math.round(Number(reqLiq.precio_unitario))
        : Math.round(Number(liqBase.precio_unitario || 0));
      const tarifaModificada = Math.abs(precioUnitarioFinal - Number(liqBase.tarifa_sugerida || 0)) > 1;
      const montoTotalHoraOpFinal = Math.round(horasTotalesFinal * precioUnitarioFinal);
      const montoDoblesOpFinal = Math.round(horasDoblesFinal * precioUnitarioFinal);

      const viaticoSugeridoBase = Math.round(Number(liqBase.viatico_sugerido || 0));
      const montoViaticoOpFinal = reqLiq?.monto_viatico_operador !== undefined && reqLiq?.monto_viatico_operador !== null
        ? Math.round(Number(reqLiq.monto_viatico_operador))
        : viaticoSugeridoBase;
      const viaticoModificado = Math.abs(montoViaticoOpFinal - viaticoSugeridoBase) > 1;

      const tieneRiggerFinal = Boolean(nuevoIdRigger);
      const horasTotalesRiggerFinal = tieneRiggerFinal
        ? (reqLiq?.horas_totales_rigger !== undefined && reqLiq?.horas_totales_rigger !== null
            ? Number(reqLiq.horas_totales_rigger)
            : horasTotalesFinal)
        : 0;
      const viaticoSugeridoRigger = tieneRiggerFinal ? viaticoSugeridoBase : 0;
      const montoViaticoRiggerFinal = tieneRiggerFinal
        ? (reqLiq?.monto_viatico_rigger !== undefined && reqLiq?.monto_viatico_rigger !== null
            ? Math.round(Number(reqLiq.monto_viatico_rigger))
            : viaticoSugeridoRigger)
        : 0;
      const viaticoRiggerModificado = tieneRiggerFinal
        ? Math.abs(montoViaticoRiggerFinal - viaticoSugeridoRigger) > 1
        : false;

      const liqFinal = {
        ...liqBase,
        id_user_operador: nuevoIdOperador,
        operador_nombre: nuevoIdOperador ? formatearNombreUsuario3Partes(nuevoOpNombre, nuevoOpApellido, nuevoOpApellidoMat, nuevoOpEmail || 'Operador') : null,
        id_user_rigger: nuevoIdRigger,
        rigger_nombre: tieneRiggerFinal ? formatearNombreUsuario3Partes(nuevoRigNombre, nuevoRigApellido, nuevoRigApellidoMat, 'Rigger') : null,
        tiene_rigger: tieneRiggerFinal,
        horas_faena_pagar: horasFaenaFinal,
        horas_flete_pagar: horasFleteFinal,
        horas_dobles_operador: horasDoblesFinal,
        horas_totales_pagar: horasTotalesFinal,
        precio_unitario: precioUnitarioFinal,
        tarifa_modificada: tarifaModificada,
        monto_faena_total: Math.round(horasFaenaFinal * precioUnitarioFinal),
        monto_flete_total: Math.round(horasFleteFinal * precioUnitarioFinal),
        monto_dobles_total: montoDoblesOpFinal,
        monto_total_hora_operador: montoTotalHoraOpFinal,
        monto_viatico_sugerido_operador: viaticoSugeridoBase,
        monto_viatico_operador: montoViaticoOpFinal,
        viatico_modificado: viaticoModificado,
        horas_totales_rigger: horasTotalesRiggerFinal,
        monto_viatico_sugerido_rigger: viaticoSugeridoRigger,
        monto_viatico_rigger: montoViaticoRiggerFinal,
        viatico_rigger_modificado: viaticoRiggerModificado,
        validado_rrhh: true,
        fecha_validacion_rrhh: new Date().toISOString(),
        id_user_validador_rrhh: validValidadorId,
        nombre_validador_rrhh: `${validadorUser.name_frst} ${validadorUser.apellido_pat || ''}`.trim()
      };

      // 4.4.C RAMA SOLO LIQUIDACIÓN RRHH (EDP bloqueado o edición exclusiva RRHH/Operador con PIN FES) — SPEC-088 INV-14 / REQ-1268
      if (esSoloLiquidacionRrhh) {
        const codigoFesRrhh = `FES-RRHH-${id}-${Date.now().toString(36).toUpperCase()}`;
        const prevAj = typeof rep.ajustes_analista === 'string'
          ? (() => { try { return JSON.parse(rep.ajustes_analista || '{}'); } catch (_) { return {}; } })()
          : (rep.ajustes_analista && typeof rep.ajustes_analista === 'object' ? rep.ajustes_analista : {});
        const histRrhh = Array.isArray(prevAj.historial_rrhh_fes) ? [...prevAj.historial_rrhh_fes] : [];
        histRrhh.push({
          codigo_fes_rrhh: codigoFesRrhh,
          fecha: new Date().toISOString(),
          id_user_validador: validValidadorId,
          validador: liqFinal.nombre_validador_rrhh,
          operador_previo: prevOperadorMeta,
          operador_nuevo: { id_user: nuevoIdOperador, nombre: liqFinal.operador_nombre },
          rigger_previo: prevRiggerMeta,
          rigger_nuevo: { id_user: nuevoIdRigger, nombre: liqFinal.rigger_nombre },
          its_sellado_contabilidad: candadoCostosIts,
          valores_previos: prevAj.liquidacion_personal_dia || null,
          valores_nuevos: liqFinal
        });
        const prevValAj = (prevAj.valores_ajustados && typeof prevAj.valores_ajustados === 'object')
          ? {
              ...prevAj.valores_ajustados,
              id_user_operador: nuevoIdOperador,
              operador_nombre: liqFinal.operador_nombre || prevAj.valores_ajustados.operador_nombre || 'Sin Operador',
              id_user_rigger: nuevoIdRigger,
              rigger_nombre: nuevoIdRigger ? (liqFinal.rigger_nombre || 'Rigger') : 'Sin Rigger'
            }
          : prevAj.valores_ajustados;
        const nuevoAjRrhh = {
          ...prevAj,
          ...(prevValAj ? { valores_ajustados: prevValAj } : {}),
          modificado: Boolean(prevAj.modificado || tarifaModificada || viaticoModificado || viaticoRiggerModificado || cambioLiquidacionRrhh || hayAjustesTripulacion),
          liquidacion_personal_dia: { ...liqFinal, codigo_fes_rrhh: codigoFesRrhh },
          historial_rrhh_fes: histRrhh
        };

        const clientRrhh = await db.connect();
        let reportRrhhActualizado = null;
        let syncItsRes = { synced: false, reason: candadoCostosIts ? 'ITS_CONCLUIDO_SELLADO' : 'SIN_ITS_ABIERTO' };
        try {
          await clientRrhh.query('BEGIN');
          const upRrhhRes = await clientRrhh.query(
            `UPDATE tedp_reporte_avance
             SET ajustes_analista = $1::jsonb,
                 id_user_operador = $2,
                 id_user_rigger = $3
             WHERE id_reporte_avance = $4
             RETURNING *`,
            [JSON.stringify(nuevoAjRrhh), nuevoIdOperador, nuevoIdRigger, id]
          );
          reportRrhhActualizado = upRrhhRes.rows[0];
          if (!candadoCostosIts) {
            syncItsRes = await sincronizarLiquidacionReportEnIts(clientRrhh, {
              id_proyecto: rep.id_proyecto,
              fecha_reporte: origFechaReporte,
              id_reporte_avance: Number(id),
              liqFinal,
              nombreValidador: liqFinal.nombre_validador_rrhh,
              repMeta: rep,
              prevOperador: prevOperadorMeta,
              prevRigger: prevRiggerMeta
            });
          }
          await clientRrhh.query('COMMIT');
        } catch (rrhhTxErr) {
          await clientRrhh.query('ROLLBACK').catch(() => {});
          throw rrhhTxErr;
        } finally {
          clientRrhh.release();
        }

        reportRrhhActualizado.folio_report = construirFolioReportCanonico(rep.codi_proyecto, rep.id_proyecto, reportRrhhActualizado.dia_correlativo);
        reportRrhhActualizado.operador_nombre = liqFinal.operador_nombre;
        reportRrhhActualizado.rigger_nombre = liqFinal.rigger_nombre;
        reportRrhhActualizado.estado_its = estadoItsProyecto || null;
        reportRrhhActualizado.bloqueado_costos_its = candadoCostosIts;
        reportRrhhActualizado.liquidacion_personal_dia = nuevoAjRrhh.liquidacion_personal_dia;

        return res.json({
          success: true,
          modo: 'SOLO_LIQUIDACION_RRHH',
          codigo_fes_rrhh: codigoFesRrhh,
          its_sincronizado: Boolean(syncItsRes?.synced),
          motivo_its: syncItsRes?.reason || null,
          message: candadoCostosIts
            ? 'Liquidación RRHH y tripulación guardadas con PIN FES. El ITS concluido por Contabilidad y el EDP comercial permanecieron intactos.'
            : 'Liquidación RRHH/ITS guardada y sellada con PIN FES sin alterar el cobro comercial del EDP.',
          data: reportRrhhActualizado
        });
      }

      // SPEC-098 v1.1.0 / REQ-1147: Filtro de privacidad de fotos y anexos para PDF de cliente
      const reqPrivacidad = req.body.privacidad_pdf || (ajustes && ajustes.privacidad_pdf) || null;
      const privacidadFinal = {
        incluir_foto_inicio: reqPrivacidad ? reqPrivacidad.incluir_foto_inicio === true : false,
        incluir_foto_termino: reqPrivacidad ? reqPrivacidad.incluir_foto_termino === true : false,
        docs_incluidos_pdf: Array.isArray(reqPrivacidad?.docs_incluidos_pdf)
          ? reqPrivacidad.docs_incluidos_pdf.map(Number)
          : []
      };

      const finalObsCliente = (obsCliReq !== null && obsCliReq !== undefined)
        ? String(obsCliReq).trim()
        : (payloadAjustes?.observaciones_cliente || rep.ajustes_analista?.observaciones_cliente || rep.observaciones_cliente || '');

      const prevAjNorm = typeof rep.ajustes_analista === 'string'
        ? (() => { try { return JSON.parse(rep.ajustes_analista || '{}'); } catch (_) { return {}; } })()
        : (rep.ajustes_analista && typeof rep.ajustes_analista === 'object' ? rep.ajustes_analista : {});

      payloadAjustes = {
        ...prevAjNorm,
        ...(payloadAjustes && typeof payloadAjustes === 'object' ? payloadAjustes : {}),
        observaciones_cliente: finalObsCliente,
        modificado: Boolean(huboAjustes || payloadAjustes?.modificado || tarifaModificada || viaticoModificado || viaticoRiggerModificado),
        requiere_revision_pmo: false,
        privacidad_pdf: privacidadFinal,
        liquidacion_personal_dia: liqFinal
      };

      // Código de certificación digital FES
      const codigoFes = `FES-REP-${id}-${Date.now().toString(36).toUpperCase()}`;

      // SPEC-088 INV-9 / REQ-1219: Resolver modalidad y restaurar bidireccionalmente reports contaminados
      let modalidadCobroOT = 'HRS_DIA';
      let pisoContractualOT = null;
      try {
        const pryResMod = await db.query('SELECT json_field FROM tpry_proyecto WHERE id_proyecto = $1', [rep.id_proyecto]);
        if (pryResMod.rows.length > 0) {
          const jfMod = pryResMod.rows[0].json_field || {};
          const eqRelVal = await cargarEquiposRelacionalesOT(db, rep.id_proyecto);
          modalidadCobroOT = resolverModalidadCobroOT(jfMod, nuevoIdEquipo || rep.id_equipo, eqRelVal);
          pisoContractualOT = resolverPisoMinimoContractualOT(jfMod, nuevoIdEquipo || rep.id_equipo, eqRelVal);
        }
      } catch (e) {
        console.warn('Error resolviendo modalidadCobro en validarReportDiario:', e.message);
      }
      if (modalidadCobroOT === 'VALOR_FIJO') {
        nuevoHorasFacturables = 0;
        nuevoSobretiempo = 0;
        if (payloadAjustes?.valores_ajustados && typeof payloadAjustes.valores_ajustados === 'object') {
          payloadAjustes.valores_ajustados.horas_facturables = 0;
        }
      }

      const debeRestaurarModalidad = getModoClasificador() === 'ACTIVE' && String(rep.unidad_cobro || '').toUpperCase() === 'VALOR_FIJO' && modalidadCobroOT !== 'VALOR_FIJO';
      if (debeRestaurarModalidad) {
        const pisoRest = Number(pisoContractualOT || 0);
        const opNum = Number(nuevoHorasOperadas || 0);
        const factReqExplicito = req.body.horas_facturables !== undefined && req.body.horas_facturables !== null && Number(req.body.horas_facturables) !== Number(rep.horas_facturables || 0);
        if (!factReqExplicito) {
          nuevoHorasFacturables = pisoRest > 0 ? Math.max(pisoRest, opNum) : opNum;
        }
        nuevoSobretiempo = pisoRest > 0 ? Math.max(0, Number((opNum - pisoRest).toFixed(2))) : 0;
      }

      // 4.5 Actualizar en BD el estado, fecha_reporte (INV-15) y firma FES
      const requiereReenum = Boolean(difFechaReporte || difEquipo);
      const updateSql = `
        UPDATE tedp_reporte_avance
        SET 
          estado_reporte = 'VALIDADO_ANALISTA',
          id_user_validador = $1,
          fecha_validacion = CURRENT_TIMESTAMP,
          fecha_firma_fes = CURRENT_TIMESTAMP,
          codigo_validacion_fes = $2,
          obs_validador = $3,
          horas_operadas = $4,
          horas_facturables = CASE WHEN $18 = 'VALOR_FIJO' THEN 0.00 ELSE $5 END,
          horas_colacion = $6,
          horometro_inicio = $7,
          horometro_termino = $8,
          odometro_inicio = $9,
          odometro_termino = $10,
          horometro_superestructura_ini = $22,
          horometro_superestructura_fin = $23,
          folio_fisico = $24,
          fecha_inicio_servicio = $11,
          fecha_termino_servicio = $12,
          horas_sobretiempo = CASE WHEN $18 = 'VALOR_FIJO' THEN 0.00 ELSE $13 END,
          ajustes_analista = $14,
          id_user_operador = $15,
          id_user_rigger = $16,
          id_equipo = COALESCE($17, id_equipo),
          horas_minimas = CASE WHEN $18 = 'VALOR_FIJO' THEN 0.00 WHEN ${debeRestaurarModalidad ? 'true' : 'false'} THEN ${Number(pisoContractualOT || 0).toFixed(2)} ELSE horas_minimas END,
          unidad_cobro = CASE WHEN $18 = 'VALOR_FIJO' THEN 'VALOR_FIJO' WHEN ${debeRestaurarModalidad ? 'true' : 'false'} THEN $18 ELSE unidad_cobro END,
          fecha_reporte = COALESCE($20::date, fecha_reporte),
          dia_correlativo = CASE WHEN $21::boolean THEN dia_correlativo ELSE dia_correlativo END
        WHERE id_reporte_avance = $19
        RETURNING *;
      `;

      const result = await db.query(updateSql, [
        validValidadorId,
        codigoFes,
        obs_validador || (huboAjustes ? 'Report validado con ajustes por Analista de Operaciones' : 'Report diario validado conforme por Analista de Operaciones'),
        nuevoHorasOperadas,
        nuevoHorasFacturables,
        nuevoHorasColacion,
        nuevoHorometroInicio,
        nuevoHorometroTermino,
        nuevoOdometroInicio,
        nuevoOdometroTermino,
        nuevaFechaInicio,
        nuevaFechaTermino,
        nuevoSobretiempo,
        payloadAjustes ? JSON.stringify(payloadAjustes) : null,
        nuevoIdOperador,
        nuevoIdRigger,
        nuevoIdEquipo,
        modalidadCobroOT,
        id,
        nuevaFechaReporte,
        requiereReenum,
        nuevoHoroSuperIni,
        nuevoHoroSuperFin,
        nuevoFolioFisico
      ]);

      const reportActualizado = result.rows[0];

      // Sincronizar acumulados de equipo en tequ_equipo (Chasis vs Superestructura)
      if (nuevoIdEquipo && (nuevoHorometroTermino > 0 || nuevoOdometroTermino > 0 || (nuevoHoroSuperFin !== null && nuevoHoroSuperFin > 0))) {
        await db.query(
          `UPDATE tequ_equipo
           SET horometro_chasis_acumulado = GREATEST(COALESCE(horometro_chasis_acumulado, 0), COALESCE($1::numeric, 0)),
               horometro_grua_acumulado = GREATEST(COALESCE(horometro_grua_acumulado, 0), COALESCE($2::numeric, 0)),
               odometro_acumulado = GREATEST(COALESCE(odometro_acumulado, 0), COALESCE($3::numeric, 0)),
               fecha_ultima_lectura = CURRENT_TIMESTAMP,
               fuente_ultima_lectura = 'REPORT_VALIDACION'
           WHERE id_equipo = $4`,
          [nuevoHorometroTermino || 0, nuevoHoroSuperFin || 0, nuevoOdometroTermino || 0, nuevoIdEquipo]
        ).catch(() => {});
      }

      // 4.5.B Reenumeración segura 1..N si cambió fecha_reporte o equipo (SPEC-088 INV-15 / §6.17)
      if (requiereReenum) {
        await reenumerarCronologicoProyectoEquipo(db, {
          id_proyecto: rep.id_proyecto,
          codi_proyecto: rep.codi_proyecto
        });
        const selfDiaRes = await db.query(
          'SELECT dia_correlativo FROM tedp_reporte_avance WHERE id_reporte_avance = $1',
          [id]
        );
        if (selfDiaRes.rows[0]) {
          reportActualizado.dia_correlativo = selfDiaRes.rows[0].dia_correlativo;
          rep.dia_correlativo = selfDiaRes.rows[0].dia_correlativo;
        }
      }

      rep.fecha_reporte = reportActualizado.fecha_reporte;
      rep.equipo_patente = nuevoEquipoPatente || rep.equipo_patente;
      rep.equipo_modelo = nuevoEquipoModelo || rep.equipo_modelo;

      // Sincronizar liquidación RRHH hacia ITS abierto si existe (no modifica ITS concluido)
      if (!candadoCostosIts) {
        try {
          await sincronizarLiquidacionReportEnIts(db, {
            id_proyecto: rep.id_proyecto,
            fecha_reporte: nuevaFechaReporte,
            id_reporte_avance: Number(id),
            liqFinal,
            nombreValidador: liqFinal.nombre_validador_rrhh,
            repMeta: rep,
            prevOperador: prevOperadorMeta,
            prevRigger: prevRiggerMeta
          });
        } catch (errItsSync) {
          console.warn('[ITS-SYNC] Aviso sincronizando liquidación tras validación:', errItsSync.message);
        }
      }

      reportActualizado.folio_report = construirFolioReportCanonico(rep.codi_proyecto, rep.id_proyecto, reportActualizado.dia_correlativo);
      reportActualizado.equipo_patente = nuevoEquipoPatente || rep.equipo_patente;
      reportActualizado.equipo_modelo = nuevoEquipoModelo || rep.equipo_modelo;
      reportActualizado.operador_nombre = nuevoIdOperador ? formatearNombreUsuario3Partes(nuevoOpNombre, nuevoOpApellido, nuevoOpApellidoMat, nuevoOpEmail || 'Operador') : null;
      reportActualizado.rigger_nombre = nuevoIdRigger ? formatearNombreUsuario3Partes(nuevoRigNombre, nuevoRigApellido, nuevoRigApellidoMat, 'Rigger') : null;
      reportActualizado.liquidacion_personal_dia = liqFinal;
      reportActualizado.privacidad_pdf = privacidadFinal;
      reportActualizado.observaciones_cliente = finalObsCliente;

      // 4.6 Generar PDF Oficial del Report Diario con Doble Firma (Mandante GPS + FES Analista)
      let idDocPdf = null;
      let urlPdfView = '';
      let urlPdfDownload = '';
      let pdfBuffer = null;

      try {
        pdfBuffer = await generarPdfReportDiario({
          report: {
            ...rep,
            ...reportActualizado,
            observaciones_cliente: finalObsCliente,
            equipo_patente: rep.equipo_patente,
            equipo_modelo: rep.equipo_modelo,
            op_nombre: nuevoOpNombre,
            op_apellido: nuevoOpApellido,
            rig_nombre: nuevoIdRigger ? nuevoRigNombre : null,
            rig_apellido: nuevoIdRigger ? nuevoRigApellido : null,
            val_nombre: validadorUser.name_frst,
            val_apellido: validadorUser.apellido_pat,
            val_rut: validadorUser.rut,
            ajustes_analista: payloadAjustes
          },
          privacidad_pdf: privacidadFinal,
          proyecto: {
            codi_proyecto: rep.codi_proyecto,
            cliente_nombre: rep.cliente_nombre_empresa || rep.cliente_nombre,
            cliente_rut: rep.cliente_rut_empresa || rep.cliente_rut,
            obra_nombre: rep.obra_nombre,
            obra_direccion: rep.obra_direccion
          },
          validador: validadorUser,
          codigoFes,
          validacionUrl: `${process.env.APP_BASE_URL || 'https://servidor.leanglobal.cl'}/${(process.env.APP_ENV === 'prod') ? 'lg-gsp-prod' : 'lg-gsp-dev'}/validador-doc`
        });

        // 4.7 Guardar archivo siguiendo leanglobal_file_storage_standard
        const path_relativo = buildStoragePath('GSP', 'reports');
        const targetDir = path.join(STORAGE_ROOT, path_relativo);
        if (!fs.existsSync(targetDir)) {
          fs.mkdirSync(targetDir, { recursive: true });
        }

        const fileName = `Report_Diario_OT_${rep.codi_proyecto || rep.id_proyecto}_D${reportActualizado.dia_correlativo || 1}_${Date.now()}.pdf`;
        const filePath = path.join(targetDir, fileName);
        fs.writeFileSync(filePath, pdfBuffer);

        // Guardar metadatos en tfmg_file
        const archivoM = new archivoModel();
        const docFile = await archivoM.insertarTfmgFile(
          'REPORT_DIARIO',
          'application/pdf',
          `Report_Diario_OT_${rep.codi_proyecto || rep.id_proyecto}_D${reportActualizado.dia_correlativo || 1}.pdf`,
          fileName,
          path_relativo,
          validValidadorId,
          'A'
        );

        idDocPdf = docFile.id_doc;
        urlPdfView = `/api/v1/storage/view/${idDocPdf}`;
        urlPdfDownload = `/api/v1/storage/download/${idDocPdf}`;

        // Asociar id_doc_pdf a tedp_reporte_avance
        await db.query(
          'UPDATE tedp_reporte_avance SET id_doc_pdf = $1 WHERE id_reporte_avance = $2',
          [idDocPdf, id]
        );
        reportActualizado.id_doc_pdf = idDocPdf;
        reportActualizado.codigo_validacion_fes = codigoFes;

        // 4.8 Adjuntar documento al Dossier del Proyecto en tpry_proyecto (json_field.ejecucion_v1.dossier_documentos)
        try {
          const pryDocRes = await db.query('SELECT json_field FROM tpry_proyecto WHERE id_proyecto = $1', [rep.id_proyecto]);
          if (pryDocRes.rows.length > 0) {
            const jf = pryDocRes.rows[0].json_field || {};
            if (!jf.ejecucion_v1) jf.ejecucion_v1 = {};
            if (!Array.isArray(jf.ejecucion_v1.dossier_documentos)) jf.ejecucion_v1.dossier_documentos = [];

            const docDossierItem = {
              id_doc: idDocPdf,
              tipo_documento: 'REPORT_DIARIO',
              categoria: 'REPORTES_OPERACIONALES',
              nombre: `Report Diario Digital — Día ${reportActualizado.dia_correlativo || 1}`,
              folio: construirFolioReportCanonico(rep.codi_proyecto, rep.id_proyecto, reportActualizado.dia_correlativo),
              fecha_emision: new Date().toISOString(),
              fecha_servicio: reportActualizado.fecha_reporte,
              id_reporte_avance: Number(id),
              dia_correlativo: reportActualizado.dia_correlativo || 1,
              codigo_fes: codigoFes,
              firmado_por: `${validadorUser.name_frst} ${validadorUser.apellido_pat || ''}`.trim(),
              url_view: urlPdfView,
              url_download: urlPdfDownload
            };

            jf.ejecucion_v1.dossier_documentos = jf.ejecucion_v1.dossier_documentos.filter(
              d => Number(d.id_reporte_avance) !== Number(id)
            );
            jf.ejecucion_v1.dossier_documentos.unshift(docDossierItem);

            await db.query('UPDATE tpry_proyecto SET json_field = $1 WHERE id_proyecto = $2', [jf, rep.id_proyecto]);
          }
        } catch (dosErr) {
          console.warn('[DOSSIER] Error adjuntando report a dossier de proyecto:', dosErr.message);
        }
      } catch (errPdf) {
        console.error('[PDF-REPORT] Error al compilar o almacenar PDF del report diario:', errPdf);
      }

      // 4.9 Notificación interna por CORREO con enlace de descarga del PDF y sello FES
      try {
        const nombreAnalista = `${validadorUser.name_frst} ${validadorUser.apellido_pat || ''}`.trim() || 'Control de Gestión';
        const nombreOperador = `${nuevoOpNombre || rep.op_nombre || ''} ${nuevoOpApellido || rep.op_apellido || ''}`.trim() || 'Operador en Terreno';
        const diaNum = reportActualizado.dia_correlativo || 1;
        const codiOT = rep.codi_proyecto || `OT-${rep.id_proyecto}`;
        const fechaFormat = nuevaFechaReporte ? nuevaFechaReporte.split('-').reverse().join('/') : 'Hoy';

        const asunto = huboAjustes
          ? `[GSP] ⚠️ Report Diario Validado CON AJUSTES — ${codiOT} (Día ${diaNum})`
          : `[GSP] ✅ Report Diario Validado Conforme — ${codiOT} (Día ${diaNum})`;

        let tablaHtml = '';
        if (huboAjustes && payloadAjustes?.valores_originales) {
          const orig = payloadAjustes.valores_originales;
          const ajus = payloadAjustes.valores_ajustados;
          tablaHtml = `
            <div style="margin: 18px 0; background: #0f172a; border-radius: 8px; border: 1px solid #334155; overflow: hidden;">
              <div style="background: #1e293b; padding: 10px 14px; font-weight: bold; color: #f59e0b; font-size: 13px; text-transform: uppercase;">
                🔍 Auditoría de Modificaciones de Terreno
              </div>
              <table style="width: 100%; border-collapse: collapse; font-size: 13px; text-align: left; color: #cbd5e1;">
                <thead>
                  <tr style="border-bottom: 1px solid #334155; background: #0b1120;">
                    <th style="padding: 8px 12px;">Concepto</th>
                    <th style="padding: 8px 12px; text-align: center;">Reportado en Terreno</th>
                    <th style="padding: 8px 12px; text-align: center;">Validado por Analista</th>
                  </tr>
                </thead>
                <tbody>
                  <tr style="border-bottom: 1px solid #1e293b;">
                    <td style="padding: 8px 12px;">${modalidadCobroOT === 'VALOR_FIJO' ? 'Modalidad de Cobro' : 'Horas Facturables'}</td>
                    <td style="padding: 8px 12px; text-align: center;"><span style="color: #ef4444; text-decoration: line-through; font-family: monospace;">${modalidadCobroOT === 'VALOR_FIJO' ? 'Valor Fijo' : `${orig.horas_facturables} hrs`}</span></td>
                    <td style="padding: 8px 12px; text-align: center;"><strong style="color: #10b981; font-family: monospace; font-size: 14px;">${modalidadCobroOT === 'VALOR_FIJO' ? 'Valor Fijo (Suma Alzada)' : `${ajus.horas_facturables} hrs`}</strong></td>
                  </tr>
                  <tr style="border-bottom: 1px solid #1e293b;">
                    <td style="padding: 8px 12px;">Horas Efectivas Operadas</td>
                    <td style="padding: 8px 12px; text-align: center;"><span style="color: #ef4444; text-decoration: line-through; font-family: monospace;">${orig.horas_operadas} hrs</span></td>
                    <td style="padding: 8px 12px; text-align: center;"><strong style="color: #10b981; font-family: monospace; font-size: 14px;">${ajus.horas_operadas} hrs</strong></td>
                  </tr>
                  <tr style="border-bottom: 1px solid #1e293b;">
                    <td style="padding: 8px 12px;">Colación</td>
                    <td style="padding: 8px 12px; text-align: center;"><span style="color: #ef4444; text-decoration: line-through; font-family: monospace;">${orig.horas_colacion} hrs</span></td>
                    <td style="padding: 8px 12px; text-align: center;"><strong style="color: #10b981; font-family: monospace;">${ajus.horas_colacion} hrs</strong></td>
                  </tr>
                  <tr>
                    <td style="padding: 8px 12px;">Horómetro de Chasis</td>
                    <td style="padding: 8px 12px; text-align: center;"><span style="color: #ef4444; text-decoration: line-through; font-family: monospace;">${orig.horometro_inicio} ➔ ${orig.horometro_termino}</span></td>
                    <td style="padding: 8px 12px; text-align: center;"><strong style="color: #10b981; font-family: monospace;">${ajus.horometro_inicio} ➔ ${ajus.horometro_termino}</strong></td>
                  </tr>
                  <tr>
                    <td style="padding: 8px 12px;">Odómetro de Chasis</td>
                    <td style="padding: 8px 12px; text-align: center;"><span style="color: #ef4444; text-decoration: line-through; font-family: monospace;">${orig.odometro_inicio || 0} ➔ ${orig.odometro_termino || 0} km</span></td>
                    <td style="padding: 8px 12px; text-align: center;"><strong style="color: #10b981; font-family: monospace;">${ajus.odometro_inicio || 0} ➔ ${ajus.odometro_termino || 0} km</strong></td>
                  </tr>
                  <tr>
                    <td style="padding: 8px 12px;">Horómetro de Superestructura</td>
                    <td style="padding: 8px 12px; text-align: center;"><span style="color: #ef4444; text-decoration: line-through; font-family: monospace;">${orig.horometro_superestructura_ini ?? '---'} ➔ ${orig.horometro_superestructura_fin ?? '---'}</span></td>
                    <td style="padding: 8px 12px; text-align: center;"><strong style="color: #10b981; font-family: monospace;">${ajus.horometro_superestructura_ini ?? '---'} ➔ ${ajus.horometro_superestructura_fin ?? '---'}</strong></td>
                  </tr>
                </tbody>
              </table>
            </div>
          `;
        } else {
          tablaHtml = `
            <div style="margin: 16px 0; background: #064e3b15; border: 1px solid #05966940; border-radius: 8px; padding: 12px 16px; color: #a7f3d0; font-size: 13px;">
              ✅ <strong>Validación Conforme:</strong> ${modalidadCobroOT === 'VALOR_FIJO' ? `Modalidad Valor Fijo (Suma Alzada · <strong>${nuevoHorasOperadas} hrs operadas</strong> para respaldo técnico y RRHH)` : `Las horas reportadas (<strong>${nuevoHorasFacturables} hrs</strong>)`} y horómetros corresponden exactamente a lo registrado en terreno sin discrepancias.
            </div>
          `;
        }

        const baseUrlApp = process.env.APP_BASE_URL || 'https://servidor.leanglobal.cl';
        const envPrefix = (process.env.APP_ENV === 'prod') ? '/lg-gsp-prod' : '/lg-gsp-dev';
        const linkPdfCompleto = idDocPdf ? `${baseUrlApp}${envPrefix}/api/archivo/ver/${idDocPdf}` : (urlPdfView ? `${baseUrlApp}${envPrefix}${urlPdfView}` : '');

        const contenidoMail = `
          <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; line-height: 1.5; color: #334155;">
            <p style="font-size: 14px; margin-bottom: 12px;">
              El Analista de Control de Gestión <strong>${nombreAnalista}</strong> ha validado y firmado electrónicamente con su clave PIN el report diario de faena:
            </p>
            <ul style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px 24px; font-size: 13px; list-style-type: none; margin: 0 0 16px 0;">
              <li style="margin-bottom: 4px;">📌 <strong>Folio Report:</strong> <span style="font-family: monospace; color: #0284c7; font-weight: bold;">${reportActualizado.folio_report}</span>${reportActualizado.folio_fisico ? ` • <strong>Folio Físico:</strong> <span style="font-family: monospace; color: #b45309; font-weight: bold;">${reportActualizado.folio_fisico}</span>` : ''}</li>
              <li style="margin-bottom: 4px;">🏢 <strong>Faena / Obra:</strong> ${rep.obra_nombre}</li>
              <li style="margin-bottom: 4px;">🚚 <strong>Grúa / Patente:</strong> ${rep.equipo_patente} (${rep.equipo_modelo})</li>
              <li style="margin-bottom: 4px;">👷 <strong>Operador:</strong> ${nombreOperador}</li>
              <li style="margin-bottom: 4px;">📅 <strong>Fecha Faena:</strong> ${fechaFormat} (Día ${diaNum})</li>
              <li style="margin-bottom: 4px;">🔒 <strong>Código FES Analista:</strong> <span style="font-family: monospace; color: #166534; font-weight: bold;">${codigoFes}</span></li>
            </ul>

            ${tablaHtml}

            ${linkPdfCompleto ? `
              <div style="margin: 22px 0; text-align: center; background: #f0fdf4; border: 1px solid #86efac; border-radius: 8px; padding: 16px;">
                <div style="font-size: 11px; font-weight: bold; color: #166534; text-transform: uppercase; margin-bottom: 4px;">
                  📄 Documento Oficial Adjuntado al Dossier del Proyecto
                </div>
                <div style="font-size: 12px; color: #15803d; margin-bottom: 12px;">
                  El PDF oficial incluye la firma en pantalla y coordenadas GPS del cliente en terreno más la firma electrónica (FES) del analista.
                </div>
                <a href="${linkPdfCompleto}" target="_blank" style="background: #047857; color: #ffffff; padding: 12px 24px; border-radius: 8px; font-weight: bold; font-size: 13px; text-decoration: none; display: inline-block; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);">
                  DESCARGAR REPORT DIARIO DIGITAL OFICIAL (PDF)
                </a>
              </div>
            ` : ''}

            <div style="background: #fefce8; border-left: 4px solid #eab308; padding: 12px; margin: 16px 0; border-radius: 4px;">
              <strong style="color: #854d0e; font-size: 12px; text-transform: uppercase;">Observaciones del Analista:</strong>
              <p style="margin: 4px 0 0 0; color: #713f12; font-size: 13px;">
                "${obs_validador || (huboAjustes ? 'Ajustes aplicados conforme a auditoría de telemetría.' : 'Aprobado sin observaciones.')}"
              </p>
            </div>
          </div>
        `;

        const destinatariosSet = new Set(['logistica@arriendosanpablo.cl', 'j.poncenavarrete@gmail.com']);
        if (validadorUser.email) destinatariosSet.add(validadorUser.email);
        if (nuevoOpEmail && nuevoOpEmail.includes('@')) destinatariosSet.add(nuevoOpEmail);

        for (const emailDest of destinatariosSet) {
          notificacionService.despacharEmailSmtp({
            para: emailDest,
            asunto: asunto,
            titulo: huboAjustes ? `Report Validado con Ajustes: ${codiOT}` : `Report Validado Conforme: ${codiOT}`,
            subtitulo: `Día ${diaNum} — Validado con PIN FES por ${nombreAnalista}`,
            contenido: contenidoMail,
            botonTexto: 'VER EN TORRE DE CONTROL',
            botonUrl: notificacionService.construirDeepLink({
              tipoApp: 'WEB',
              ruta: 'crm',
              params: { id_proyecto: rep.id_proyecto, subtab: 'reports' }
            })
          }).catch(e => console.warn(`[NOTIF-REPORT] Error enviando a ${emailDest}:`, e.message));
        }
      } catch (errNotif) {
        console.warn('[NOTIF-REPORT] Aviso: Fallo en envío de correo de validación:', errNotif.message);
      }

      // 4.9.1 Despacho Omnicanal Discrecional Opt-In Estricto al Mandante (SPEC-140 v2.0 / REQ-1203)
      let resultadoDespachoCliente = {
        enviado_cliente: false,
        email: null,
        whatsapp: null
      };

      try {
        const enviarEmailCliente = req.body.enviar_email_cliente === true ||
          (req.body.enviar_email_cliente === undefined && req.body.enviar_copia_cliente === true && req.body.canal_legacy_explicito === true);
        const enviarWspCliente = req.body.enviar_wsp_cliente === true ||
          (req.body.enviar_wsp_cliente === undefined && req.body.enviar_copia_cliente === true && req.body.canal_legacy_explicito === true);

        if (enviarEmailCliente || enviarWspCliente) {
          resultadoDespachoCliente = await _despacharCopiaMandante({
            id,
            rep: { ...rep, ...reportActualizado },
            idDocPdf,
            urlPdfView,
            pdfBuffer,
            horasFacturables: nuevoHorasFacturables,
            codigoFes,
            enviarEmail: enviarEmailCliente,
            enviarWhatsapp: enviarWspCliente,
            clienteEmail: req.body.cliente_email || '',
            clienteTelefono: req.body.cliente_telefono || '',
            usuarioEjecutor: `${validadorUser.name_frst} ${validadorUser.apellido_pat || ''}`.trim() || 'Control de Gestión'
          });

          if (resultadoDespachoCliente.email || resultadoDespachoCliente.whatsapp) {
            payloadAjustes = {
              ...(payloadAjustes || {}),
              despacho_mandante: resultadoDespachoCliente
            };
            await db.query(
              'UPDATE tedp_reporte_avance SET ajustes_analista = $1 WHERE id_reporte_avance = $2',
              [JSON.stringify(payloadAjustes), id]
            );
            reportActualizado.ajustes_analista = payloadAjustes;
          }
        }
      } catch (errCli) {
        console.warn('[NOTIF-REPORT-CLIENTE] Aviso: Error en bloque de despacho a mandante:', errCli.message);
      }

      res.json({
        success: true,
        message: huboAjustes 
          ? 'Report diario validado con firma electrónica FES y ajustes del Analista' 
          : 'Report diario validado y firmado electrónicamente con éxito',
        hubo_ajustes: huboAjustes,
        folio_report: reportActualizado.folio_report,
        codigo_fes: codigoFes,
        id_doc_pdf: idDocPdf,
        url_pdf_view: urlPdfView,
        url_pdf_download: urlPdfDownload,
        despacho_mandante: resultadoDespachoCliente,
        data: reportActualizado
      });
    } catch (err) {
      console.error('Error al validar report diario:', err);
      res.status(500).json({ error: err.message });
    }
  },

  // 4.B Despacho Manual Diferido de Copia Oficial al Cliente Mandante (SPEC-140 v2.0 / REQ-1203)
  async despacharCopiaClienteReport(req, res) {
    try {
      const { id } = req.params;
      const { enviar_email, enviar_whatsapp, cliente_email, cliente_telefono } = req.body || {};

      if (!id) {
        return res.status(400).json({ success: false, error: 'id_reporte_avance es requerido' });
      }
      if (enviar_email !== true && enviar_whatsapp !== true) {
        return res.status(400).json({
          success: false,
          error: 'Debe habilitar explícitamente al menos un canal (enviar_email o enviar_whatsapp).'
        });
      }

      const repRes = await db.query(`
        SELECT 
          r.*,
          to_char(r.fecha_reporte, 'YYYY-MM-DD') AS fecha_reporte_iso,
          p.codi_proyecto,
          p.json_field as proyecto_json,
          COALESCE(p.nombre_proyecto, 'Servicio de Izaje') as nombre_proyecto,
          COALESCE(clt.razon_social, clt.name_empresa, r.cliente_nombre, 'Cliente Mandante') as cliente_nombre_empresa,
          COALESCE(clt.rut_empresa, r.cliente_rut, '') as cliente_rut_empresa,
          COALESCE(p.json_field->'crm_v1'->>'obra_nombre', p.json_field->>'obra_nombre', 'Faena') as obra_nombre,
          COALESCE(p.json_field->'crm_v1'->>'obra_direccion', p.json_field->>'obra_direccion', 'Terreno en Faena') as obra_direccion,
          COALESCE(p.json_field->'crm_v1'->'contacto_obj'->>'correo', p.json_field->'crm_v1'->>'contacto_email', p.json_field->'crm_v1'->>'cliente_email', p.json_field->>'cliente_email', '') as cliente_email,
          COALESCE(p.json_field->'crm_v1'->'contacto_obj'->>'telefono', p.json_field->'crm_v1'->>'representante_telefono', p.json_field->'crm_v1'->>'telefono_contacto', p.json_field->'cliente'->>'telefono', '') as cliente_telefono,
          COALESCE(e.patente, 'S/P') as equipo_patente,
          COALESCE(e.modelo, '') as equipo_modelo,
          u_op.name_frst as op_nombre,
          u_op.apellido_pat as op_apellido,
          u_rig.name_frst as rig_nombre,
          u_rig.apellido_pat as rig_apellido,
          u_val.name_frst as val_nombre,
          u_val.apellido_pat as val_apellido,
          u_val.rut as val_rut
        FROM tedp_reporte_avance r
        LEFT JOIN tpry_proyecto p ON r.id_proyecto = p.id_proyecto
        LEFT JOIN tpar_empresas clt ON p.id_empresa_cliente = clt.id_empresa
        LEFT JOIN tequ_equipo e ON r.id_equipo = e.id_equipo
        LEFT JOIN tsec_users u_op ON r.id_user_operador = u_op.id_user
        LEFT JOIN tsec_users u_rig ON r.id_user_rigger = u_rig.id_user
        LEFT JOIN tsec_users u_val ON r.id_user_validador = u_val.id_user
        WHERE r.id_reporte_avance = $1
      `, [id]);

      if (repRes.rows.length === 0) {
        return res.status(404).json({ success: false, error: 'Report no encontrado' });
      }

      const rep = repRes.rows[0];
      let idDocPdf = rep.id_doc_pdf || null;
      let pdfBuffer = null;

      if (idDocPdf) {
        try {
          const fRes = await db.query('SELECT name_doc_interno, name_doc_orig, path_doc FROM tfmg_file WHERE id_doc = $1', [idDocPdf]);
          if (fRes.rows.length > 0) {
            const fRow = fRes.rows[0];
            const candNames = [fRow.name_doc_interno, fRow.name_doc_orig].filter(Boolean);
            for (const nm of candNames) {
              const p1 = resolveStoragePath(fRow.path_doc || '', nm);
              const p2 = path.join(STORAGE_ROOT, fRow.path_doc || '', nm);
              if (p1 && fs.existsSync(p1) && fs.statSync(p1).isFile()) {
                pdfBuffer = fs.readFileSync(p1);
                break;
              }
              if (fs.existsSync(p2) && fs.statSync(p2).isFile()) {
                pdfBuffer = fs.readFileSync(p2);
                break;
              }
            }
          }
        } catch (errDisk) {
          console.warn('[despacharCopiaClienteReport] Error leyendo PDF existente en disco:', errDisk.message);
        }
      }

      // Si no tiene PDF en disco, compilarlo sin alterar firma FES existente
      if (!pdfBuffer) {
        const ajRep = typeof rep.ajustes_analista === 'string'
          ? (() => { try { return JSON.parse(rep.ajustes_analista || '{}'); } catch (_) { return {}; } })()
          : (rep.ajustes_analista || {});
        const valUserObj = rep.val_nombre
          ? { name_frst: rep.val_nombre, apellido_pat: rep.val_apellido || '', rut: rep.val_rut || '' }
          : null;
        pdfBuffer = await generarPdfReportDiario({
          report: rep,
          privacidad_pdf: ajRep.privacidad_pdf || null,
          proyecto: {
            codi_proyecto: rep.codi_proyecto,
            cliente_nombre: rep.cliente_nombre_empresa || rep.cliente_nombre,
            cliente_rut: rep.cliente_rut_empresa || rep.cliente_rut,
            obra_nombre: rep.obra_nombre,
            obra_direccion: rep.obra_direccion
          },
          validador: valUserObj,
          codigoFes: rep.codigo_validacion_fes || null,
          validacionUrl: `${process.env.APP_BASE_URL || 'https://servidor.leanglobal.cl'}/${(process.env.APP_ENV === 'prod') ? 'lg-gsp-prod' : 'lg-gsp-dev'}/validador-doc`
        });

        const path_relativo = buildStoragePath('GSP', 'reports');
        const targetDir = path.join(STORAGE_ROOT, path_relativo);
        if (!fs.existsSync(targetDir)) fs.mkdirSync(targetDir, { recursive: true });
        const fileName = `Report_Diario_OT_${rep.codi_proyecto || rep.id_proyecto}_D${rep.dia_correlativo || 1}_${Date.now()}.pdf`;
        fs.writeFileSync(path.join(targetDir, fileName), pdfBuffer);
        const archivoM = new archivoModel();
        const docFile = await archivoM.insertarTfmgFile(
          'REPORT_DIARIO',
          'application/pdf',
          `Report_Diario_OT_${rep.codi_proyecto || rep.id_proyecto}_D${rep.dia_correlativo || 1}.pdf`,
          fileName,
          path_relativo,
          req.user?.id_user || rep.id_user_validador || 1,
          'A'
        );
        if (docFile?.id_doc) {
          idDocPdf = docFile.id_doc;
          await db.query('UPDATE tedp_reporte_avance SET id_doc_pdf = $1 WHERE id_reporte_avance = $2', [idDocPdf, id]);
        }
      }

      const urlPdfView = idDocPdf ? `/api/v1/storage/view/${idDocPdf}` : '';
      const usuarioEjecutor = req.user?.name_frst
        ? `${req.user.name_frst} ${req.user.apellido_pat || ''}`.trim()
        : (req.user?.email || 'Control de Gestión');

      const despachoActual = await _despacharCopiaMandante({
        id,
        rep,
        idDocPdf,
        urlPdfView,
        pdfBuffer,
        horasFacturables: Number(rep.horas_facturables || rep.horas_operadas || 0).toFixed(1),
        codigoFes: rep.codigo_validacion_fes || null,
        enviarEmail: enviar_email === true,
        enviarWhatsapp: enviar_whatsapp === true,
        clienteEmail: cliente_email || '',
        clienteTelefono: cliente_telefono || '',
        usuarioEjecutor
      });

      const prevAj = typeof rep.ajustes_analista === 'string'
        ? (() => { try { return JSON.parse(rep.ajustes_analista || '{}'); } catch (_) { return {}; } })()
        : (rep.ajustes_analista && typeof rep.ajustes_analista === 'object' ? rep.ajustes_analista : {});
      const prevDesp = prevAj.despacho_mandante || {};
      const historialEnvios = Array.isArray(prevDesp.historial_envios) ? [...prevDesp.historial_envios] : [];
      historialEnvios.push({
        fecha: despachoActual.fecha_despacho,
        ejecutado_por: usuarioEjecutor,
        email: despachoActual.email,
        whatsapp: despachoActual.whatsapp
      });

      const despachoConsolidado = {
        enviado_cliente: Boolean(despachoActual.email || despachoActual.whatsapp || prevDesp.enviado_cliente),
        email: despachoActual.email || prevDesp.email || null,
        whatsapp: despachoActual.whatsapp || prevDesp.whatsapp || null,
        ultimo_envio_fecha: despachoActual.fecha_despacho,
        ultimo_envio_por: usuarioEjecutor,
        historial_envios: historialEnvios
      };

      const nuevoAj = {
        ...prevAj,
        despacho_mandante: despachoConsolidado
      };

      await db.query(
        'UPDATE tedp_reporte_avance SET ajustes_analista = $1::jsonb WHERE id_reporte_avance = $2',
        [JSON.stringify(nuevoAj), id]
      );

      return res.json({
        success: true,
        folio_report: construirFolioReportCanonico(rep.codi_proyecto, rep.id_proyecto, rep.dia_correlativo),
        id_doc_pdf: idDocPdf,
        despacho_mandante: despachoConsolidado
      });
    } catch (err) {
      console.error('[despacharCopiaClienteReport] Error:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
  },

  // 5. Obtener Resumen y Conciliación Financiera para Estado de Pago (EDP) (Spec 38 / SPEC-139 / SPEC-141)
  async getResumenEDP(req, res) {
    try {
      const { id_proyecto } = req.params;
      if (!id_proyecto) {
        return res.status(400).json({ error: 'id_proyecto es requerido' });
      }

      const options = {};
      if (req.query.id_edp) {
        options.idEdp = Number(req.query.id_edp);
      } else {
        // Resolver automáticamente el EDP activo más reciente de la OT antes de calcular (preferir DE_COBRO activo)
        const preEdpRes = await db.query(`
          SELECT id_edp, estado_edp, COALESCE(naturaleza_edp, 'DE_COBRO') AS naturaleza_edp
          FROM tedp_estado_pago
          WHERE id_proyecto = $1 AND COALESCE(estado_edp, '') != 'ANULADO'
          ORDER BY correlativo_edp DESC, id_edp DESC;
        `, [id_proyecto]);
        if (preEdpRes.rows.length > 0) {
          const activo = preEdpRes.rows.find(e =>
            e.naturaleza_edp !== 'INFORMATIVO' &&
            ['BORRADOR', 'EN_CONTABILIDAD', 'OBSERVADO_CONTABILIDAD', 'FACTURACION_PARCIAL'].includes(e.estado_edp)
          ) || preEdpRes.rows.find(e => e.naturaleza_edp !== 'INFORMATIVO') || preEdpRes.rows[0];
          if (activo) {
            options.idEdp = Number(activo.id_edp);
          }
        }
      }
      if (req.query.modo_edp) options.modoEdp = req.query.modo_edp;
      if (req.query.excepcion_piso_minimo !== undefined) {
        options.excepcionPisoMinimo = req.query.excepcion_piso_minimo === 'true' || req.query.excepcion_piso_minimo === true;
      }
      if (req.query.reportes_ids) {
        options.reportesIdsSeleccionados = String(req.query.reportes_ids).split(',').map(n => Number(n.trim())).filter(n => !isNaN(n) && n > 0);
      }
      if (req.query.incluir_traslado !== undefined) {
        options.incluirTraslado = req.query.incluir_traslado === 'true' || req.query.incluir_traslado === true;
      }
      if (req.query.fecha_corte_inicio) options.fechaCorteInicio = req.query.fecha_corte_inicio;
      if (req.query.fecha_corte_fin) options.fechaCorteFin = req.query.fecha_corte_fin;
      if (req.query.dias_arriendo_cobrados !== undefined && req.query.dias_arriendo_cobrados !== '') {
        options.diasArriendoCobrados = Number(req.query.dias_arriendo_cobrados);
      }

      // 5.1 Motor Único Canónico SSOT (Cálculo Backend Único)
      const liquidacion = await calcularLiquidacionProyecto(id_proyecto, db, options);

      // 5.2 Datos del proyecto y flujo EDP
      const proySql = `
        SELECT 
          p.id_proyecto,
          p.codi_proyecto,
          p.nombre_proyecto,
          p.id_proyecto_estado,
          p.id_empresa,
          p.json_field,
          COALESCE(clt.razon_social, clt.name_empresa, 'Cliente Mandante') AS cliente_nombre,
          COALESCE(clt.rut_empresa, '') AS cliente_rut,
          COALESCE(p.json_field->>'obra_nombre', p.json_field->'crm_v1'->>'obra_nombre', p.nombre_proyecto) AS obra_nombre,
          COALESCE(p.json_field->>'obra_direccion', p.json_field->'crm_v1'->>'obra_direccion', 'Faena en Terreno') AS obra_direccion
        FROM tpry_proyecto p
        LEFT JOIN tpar_empresas clt ON p.id_empresa_cliente = clt.id_empresa
        WHERE p.id_proyecto = $1;
      `;
      const proyRes = await db.query(proySql, [id_proyecto]);
      if (proyRes.rows.length === 0) {
        return res.status(404).json({ error: 'Proyecto no encontrado' });
      }
      const proyecto = proyRes.rows[0];

      // 5.3 Obtener lista 100% relacional de EDPs activos del proyecto con firmantes y saldos DTE (SPEC-141 & INV-EDP-26)
      const buildEdpsQuery = (conColAnexos, conColsHorasOverride = true) => `
        SELECT 
          e.id_edp, e.id_proyecto, e.numero_edp, e.correlativo_edp, e.tipo_emision,
          COALESCE(e.naturaleza_edp, 'DE_COBRO') AS naturaleza_edp,
          COALESCE(e.es_pago_anticipado, false) AS es_pago_anticipado,
          e.cerrar_ot_al_facturar, e.excepcion_piso_minimo, e.motivo_excepcion,
          e.incluir_traslado,
          ${conColAnexos ? 'COALESCE(e.incluir_anexos_dossier, true) AS incluir_anexos_dossier,' : 'true AS incluir_anexos_dossier,'}
          e.observaciones,
          COALESCE(e.edicion_manual_lineas, false) AS edicion_manual_lineas,
          e.dias_respaldados_override,
          e.dias_arriendo_cobrados,
          e.dias_liquidados,
          ${conColsHorasOverride
            ? 'e.horas_facturables_override, e.horas_sobretiempo_override, e.monto_sobretiempo_override,'
            : 'NULL::numeric AS horas_facturables_override, NULL::numeric AS horas_sobretiempo_override, NULL::numeric AS monto_sobretiempo_override,'}
          TO_CHAR(e.fecha_emision, 'YYYY-MM-DD') AS fecha_emision_iso,
          TO_CHAR(e.fecha_corte_inicio, 'YYYY-MM-DD') AS fecha_corte_inicio_iso,
          TO_CHAR(e.fecha_corte_fin, 'YYYY-MM-DD') AS fecha_corte_fin_iso,
          e.fecha_emision, e.fecha_corte_inicio, e.fecha_corte_fin,
          e.monto_subtotal_base, e.descuento_tesoreria, e.motivo_descuento,
          e.monto_neto, e.monto_iva, e.monto_total,
          e.monto_acumulado_obra_neto, e.monto_descuento_edp_anteriores,
          e.folio_factura_erp, e.fecha_facturacion_erp, e.archivo_factura_pdf_path,
          e.estado_edp, e.paso_actual,
          e.firma_1_analista, e.firma_2_contabilidad, e.firma_3_comercial,
          e.id_user_firma_1, e.fecha_firma_1, e.codigo_fes_1, e.obs_firma_1,
          e.copia_cliente_enviada, e.email_cliente_copia,
          e.id_user_firma_2, e.fecha_firma_2, e.codigo_fes_2, e.obs_firma_2,
          e.id_user_devolucion, e.fecha_devolucion, e.motivo_devolucion,
          e.id_doc_pdf_edp,
          u1.name_frst AS u1_name, u1.apellido_pat AS u1_apellido, u1.email AS u1_email, u1.rut AS u1_rut,
          u2.name_frst AS u2_name, u2.apellido_pat AS u2_apellido, u2.email AS u2_email, u2.rut AS u2_rut,
          ud.name_frst AS ud_name, ud.apellido_pat AS ud_apellido, ud.email AS ud_email,
          COALESCE((SELECT SUM(d2.monto_neto) FROM tedp_factura_dte d2 WHERE d2.id_edp = e.id_edp), 0) AS monto_facturado_edp,
          COALESCE((SELECT COUNT(*) FROM tedp_factura_dte d4 WHERE d4.id_edp = e.id_edp), 0)::int AS facturas_count,
          GREATEST(
            0,
            COALESCE(e.monto_neto, 0) - COALESCE((SELECT SUM(d3.monto_neto) FROM tedp_factura_dte d3 WHERE d3.id_edp = e.id_edp), 0)
          ) AS saldo_pendiente_edp,
          (
            SELECT COALESCE(array_agg(rep_id), ARRAY[]::bigint[])
            FROM (
              SELECT r.id_reporte_avance AS rep_id
              FROM tedp_reporte_avance r
              WHERE r.id_edp = e.id_edp AND COALESCE(r.estado_reporte, '') != 'ANULADO'
              UNION
              SELECT epr.id_reporte_avance AS rep_id
              FROM tedp_estado_pago_reporte epr
              WHERE epr.id_edp = e.id_edp
            ) u
          ) AS reportes_ids,
          (
            SELECT COUNT(DISTINCT rep_id)
            FROM (
              SELECT r.id_reporte_avance AS rep_id
              FROM tedp_reporte_avance r
              WHERE r.id_edp = e.id_edp AND COALESCE(r.estado_reporte, '') != 'ANULADO'
              UNION
              SELECT epr.id_reporte_avance AS rep_id
              FROM tedp_estado_pago_reporte epr
              WHERE epr.id_edp = e.id_edp
            ) u
          ) AS total_reportes_agrupados
        FROM tedp_estado_pago e
        LEFT JOIN tsec_users u1 ON e.id_user_firma_1 = u1.id_user
        LEFT JOIN tsec_users u2 ON e.id_user_firma_2 = u2.id_user
        LEFT JOIN tsec_users ud ON e.id_user_devolucion = ud.id_user
        WHERE e.id_proyecto = $1 AND COALESCE(e.estado_edp, '') != 'ANULADO'
        ORDER BY e.correlativo_edp ASC, e.id_edp ASC;
      `;
      let edpsRes;
      try {
        edpsRes = await db.query(buildEdpsQuery(true, true), [id_proyecto]);
      } catch (errEdpsQ) {
        const msgQ = String(errEdpsQ.message || '');
        if (msgQ.includes('horas_facturables_override') || msgQ.includes('horas_sobretiempo_override')) {
          edpsRes = await db.query(buildEdpsQuery(true, false), [id_proyecto]);
        } else if (msgQ.includes('incluir_anexos_dossier')) {
          edpsRes = await db.query(buildEdpsQuery(false, false), [id_proyecto]);
        } else {
          throw errEdpsQ;
        }
      }

      const estadosPago = (edpsRes.rows || []).map(row => {
        const montoFact = Number(row.monto_facturado_edp || 0);
        const cntDteRow = Number(row.facturas_count || 0);
        const { aprobado_contabilidad, subestado_contabilidad } = calcularSubestadoContabilidadEdp(row, montoFact, cntDteRow);
        return {
          ...row,
          monto_facturado_edp: montoFact,
          saldo_pendiente_edp: Number(row.saldo_pendiente_edp || 0),
          facturas_count: cntDteRow,
          aprobado_contabilidad,
          subestado_contabilidad
        };
      });

      const edpActivo = options.idEdp
        ? estadosPago.find(e => Number(e.id_edp) === Number(options.idEdp)) || null
        : (
            estadosPago.find(e =>
              e.naturaleza_edp !== 'INFORMATIVO' &&
              ['BORRADOR', 'EN_CONTABILIDAD', 'OBSERVADO_CONTABILIDAD', 'FACTURACION_PARCIAL'].includes(e.estado_edp)
            ) ||
            [...estadosPago].reverse().find(e => e.naturaleza_edp !== 'INFORMATIVO') ||
            estadosPago[estadosPago.length - 1] ||
            null
          );

      const normalizarUrlDteRel = (u) => {
        const s = String(u || '').trim();
        if (!s) return null;
        if (s.startsWith('/uploads/dte_facturas/')) {
          return '/api/operaciones/edp/dte-pdf/' + path.basename(s);
        }
        return s;
      };

      // Facturas DTE estrictamente desde tedp_factura_dte para edpActivo.id_edp (NUNCA jfProy.facturas_dte)
      let facturasDteActivas = [];
      if (edpActivo?.id_edp) {
        try {
          const dteRes = await db.query(
            `SELECT d.*,
                    NULLIF(TRIM(COALESCE(u_reg.name_frst, '') || ' ' || COALESCE(u_reg.apellido_pat, '')), '') AS u_reg_nombre,
                    u_reg.email AS u_reg_email
             FROM tedp_factura_dte d
             LEFT JOIN tsec_users u_reg ON d.registrado_por = u_reg.id_user
             WHERE d.id_edp = $1
             ORDER BY d.id_factura_dte ASC`,
            [edpActivo.id_edp]
          );
          facturasDteActivas = (dteRes.rows || []).map(f => ({
            ...f,
            registrado_por_nombre: f.u_reg_nombre || f.u_reg_email || null,
            monto_neto: Math.round(Number(f.monto_neto || 0)),
            monto_iva: Math.round(Number(f.monto_iva || 0)),
            monto_total: Math.round(Number(f.monto_total || 0)),
            archivo_url: normalizarUrlDteRel(f.archivo_url)
          }));
        } catch (_) {}
      }

      const repCountRes = await db.query(`
        SELECT 
          COUNT(CASE WHEN id_edp IS NULL THEN 1 END) AS disponibles,
          COUNT(CASE WHEN id_edp IS NOT NULL THEN 1 END) AS liquidados
        FROM tedp_reporte_avance
        WHERE id_proyecto = $1 AND COALESCE(estado_reporte, '') != 'ANULADO'
          AND COALESCE(es_reporte_interno, false) = false;
      `, [id_proyecto]);
      const reportesDisponiblesCount = Number(repCountRes.rows[0]?.disponibles || 0);
      const reportesLiquidadosCount = Number(repCountRes.rows[0]?.liquidados || 0);

      const jfProyRaw = typeof proyecto.json_field === 'string'
        ? JSON.parse(proyecto.json_field || '{}')
        : (proyecto.json_field || {});
      // Sanear copias en memoria para impedir contaminación desde llaves legacy de EDP en json_field
      const {
        edp_ajustes_v1: _depEdpAjustes,
        edp_flujo_v1: _depEdpFlujo,
        liquidacion_v1: _depLiqV1,
        liquidacion_guardada: _depLiqGuardada,
        facturas_dte: _depFacturasDte,
        ...jfProy
      } = jfProyRaw;

      let reportesCandidatosCorte = [];
      try {
        const candRes = await db.query(`
          SELECT r.id_reporte_avance, r.dia_correlativo,
                 TO_CHAR(r.fecha_reporte, 'YYYY-MM-DD') AS fecha_reporte,
                 r.estado_reporte, r.horas_facturables, r.id_edp,
                 COALESCE(eq.patente, 'S/P') AS equipo_patente
          FROM tedp_reporte_avance r
          LEFT JOIN tequ_equipo eq ON r.id_equipo = eq.id_equipo
          WHERE r.id_proyecto = $1
            AND COALESCE(r.estado_reporte, '') != 'ANULADO'
            AND COALESCE(r.es_reporte_interno, false) = false
            AND (r.id_edp IS NULL OR ($2::bigint IS NOT NULL AND r.id_edp = $2::bigint))
          ORDER BY r.fecha_reporte ASC, r.dia_correlativo ASC, r.id_reporte_avance ASC;
        `, [id_proyecto, edpActivo?.id_edp || null]);
        reportesCandidatosCorte = candRes.rows || [];
      } catch (_) {}

      const crmV1Proy = jfProy.crm_v1 || {};
      const requiereOc = Boolean(crmV1Proy.requiere_oc_hes ?? jfProy.datos_generales?.requiere_oc_hes ?? false);
      const ocsProy = Array.isArray(jfProy.ordenes_compra)
        ? jfProy.ordenes_compra
        : (Array.isArray(crmV1Proy.ordenes_compra) ? crmV1Proy.ordenes_compra : []);
      const tieneOc = ocsProy.length > 0 || Boolean(jfProy.oc_v1?.numero_oc);

      const foliosEdpActivo = facturasDteActivas.length > 0
        ? facturasDteActivas.map(f => f.folio_dte).filter(Boolean).join(', ')
        : (edpActivo?.folio_factura_erp || null);

      const montoFacturadoEdp = facturasDteActivas.reduce((acc, f) => acc + Math.round(Number(f.monto_neto || 0)), 0);
      const montoNetoRefEdp = Number(edpActivo?.monto_neto ?? liquidacion.resumen_financiero?.total_neto ?? 0);
      const saldoPendienteEdp = Math.max(0, Math.round(montoNetoRefEdp - montoFacturadoEdp));

      // Reconstruir edp_flujo_v1 100% desde la fila relacional edpActivo + joins a tsec_users
      let edpFlujo = null;
      if (edpActivo) {
        let firma1Rel = null;
        if (edpActivo.id_user_firma_1) {
          const nomF1 = `${edpActivo.u1_name || ''} ${edpActivo.u1_apellido || ''}`.trim() || edpActivo.u1_email || `Usuario #${edpActivo.id_user_firma_1}`;
          firma1Rel = {
            paso: 1,
            id_user: Number(edpActivo.id_user_firma_1),
            nombre_firmante: nomF1,
            rut_firmante: edpActivo.u1_rut || '',
            email_firmante: edpActivo.u1_email || '',
            cargo: 'Control de Gestión / Analista Operativo',
            codigo_fes: edpActivo.codigo_fes_1 || null,
            fecha_firma: edpActivo.fecha_firma_1 || edpActivo.fecha_emision || null,
            observaciones: edpActivo.obs_firma_1 || null
          };
        } else if (edpActivo.firma_1_analista && edpActivo.estado_edp !== 'OBSERVADO_CONTABILIDAD') {
          // Fallback exclusivo para los 18 EDPs históricos migrados sin id_user_firma_1
          firma1Rel = typeof edpActivo.firma_1_analista === 'string'
            ? (() => { try { return JSON.parse(edpActivo.firma_1_analista); } catch (_) { return null; } })()
            : edpActivo.firma_1_analista;
        }

        let firma2Rel = null;
        if (edpActivo.id_user_firma_2) {
          const nomF2 = `${edpActivo.u2_name || ''} ${edpActivo.u2_apellido || ''}`.trim() || edpActivo.u2_email || `Usuario #${edpActivo.id_user_firma_2}`;
          firma2Rel = {
            paso: 2,
            id_user: Number(edpActivo.id_user_firma_2),
            nombre_firmante: nomF2,
            rut_firmante: edpActivo.u2_rut || '',
            email_firmante: edpActivo.u2_email || '',
            cargo: 'Contabilidad y Facturación',
            codigo_fes: edpActivo.codigo_fes_2 || null,
            fecha_firma: edpActivo.fecha_firma_2 || edpActivo.fecha_facturacion_erp || null,
            observaciones: edpActivo.obs_firma_2 || null,
            factura_numero: foliosEdpActivo
          };
        } else if (edpActivo.firma_2_contabilidad) {
          firma2Rel = typeof edpActivo.firma_2_contabilidad === 'string'
            ? (() => { try { return JSON.parse(edpActivo.firma_2_contabilidad); } catch (_) { return null; } })()
            : edpActivo.firma_2_contabilidad;
        }

        let obsDevolucionRel = null;
        if (edpActivo.estado_edp === 'OBSERVADO_CONTABILIDAD' || edpActivo.motivo_devolucion) {
          const nomDev = `${edpActivo.ud_name || ''} ${edpActivo.ud_apellido || ''}`.trim() || edpActivo.ud_email || 'Contabilidad';
          obsDevolucionRel = {
            id_user: edpActivo.id_user_devolucion ? Number(edpActivo.id_user_devolucion) : null,
            nombre_usuario: nomDev,
            email_usuario: edpActivo.ud_email || '',
            fecha: edpActivo.fecha_devolucion || null,
            motivo: edpActivo.motivo_devolucion || ''
          };
        }

        const esInfoActivo = (edpActivo.naturaleza_edp || 'DE_COBRO') === 'INFORMATIVO';
        const edpValidado = Boolean(firma2Rel || firma1Rel);
        const habFacturar = Boolean(!esInfoActivo && edpValidado && (!requiereOc || tieneOc));
        const {
          aprobado_contabilidad: aprobadoContabFlujo,
          subestado_contabilidad: subestadoContabFlujo
        } = calcularSubestadoContabilidadEdp(edpActivo, montoFacturadoEdp, facturasDteActivas.length);

        edpFlujo = {
          id_edp_activo: edpActivo.id_edp,
          numero_edp: edpActivo.numero_edp,
          correlativo_edp: edpActivo.correlativo_edp,
          tipo_emision: edpActivo.tipo_emision,
          naturaleza_edp: edpActivo.naturaleza_edp || 'DE_COBRO',
          estado: edpActivo.estado_edp || 'BORRADOR',
          paso_actual: Number(edpActivo.paso_actual || 1),
          monto_edp_neto: Number(edpActivo.monto_neto || 0),
          requiere_oc: requiereOc,
          tiene_oc: tieneOc,
          habilitado_facturar: habFacturar,
          estado_facturacion_inmediata: esInfoActivo
            ? 'NO_FACTURABLE_INFORMATIVO'
            : (habFacturar ? 'HABILITADO_FACTURAR' : 'ESPERANDO_OC_CLIENTE'),
          aprobado_contabilidad: aprobadoContabFlujo,
          subestado_contabilidad: subestadoContabFlujo,
          firma_1_analista: firma1Rel,
          firma_2_contabilidad: firma2Rel,
          firma_3_comercial: edpActivo.firma_3_comercial || null,
          observacion_devolucion: obsDevolucionRel,
          copia_cliente: edpActivo.copia_cliente_enviada
            ? {
                enviado: true,
                email: edpActivo.email_cliente_copia || null,
                motivo: 'ENVIADO',
                fecha: edpActivo.fecha_firma_1 || null
              }
            : null
        };
      }

      const {
        aprobado_contabilidad: aprobadoContabilidadActivo,
        subestado_contabilidad: subestadoContabilidadActivo
      } = edpActivo
        ? calcularSubestadoContabilidadEdp(edpActivo, montoFacturadoEdp, facturasDteActivas.length)
        : { aprobado_contabilidad: false, subestado_contabilidad: 'PENDIENTE_REVISION_Y_FACTURA' };

      const habilitadoFacturar = Boolean(edpFlujo?.habilitado_facturar);

      // liquidacion_guardada construida estrictamente desde facturasDteActivas de este id_edp (null si tiene 0 facturas)
      const ultDte = facturasDteActivas.length > 0 ? facturasDteActivas[facturasDteActivas.length - 1] : null;
      const liquidacionGuardada = facturasDteActivas.length > 0
        ? {
            id_edp: edpActivo.id_edp,
            hes_oc_numero: jfProy.oc_v1?.numero_oc || ocsProy[0]?.numero_oc || 'S/OC - ASUME EDP',
            factura_numero: foliosEdpActivo,
            fecha_facturacion: ultDte?.fecha_emision || edpActivo?.fecha_facturacion_erp || null,
            monto_facturado_neto: montoFacturadoEdp,
            monto_facturado_iva: facturasDteActivas.reduce((acc, f) => acc + Math.round(Number(f.monto_iva || 0)), 0),
            monto_facturado_bruto: facturasDteActivas.reduce((acc, f) => acc + Math.round(Number(f.monto_total || 0)), 0),
            cantidad_facturas: facturasDteActivas.length,
            observaciones_facturacion: ultDte?.observaciones || edpActivo?.obs_firma_2 || '',
            archivo_factura: ultDte?.archivo_url
              ? {
                  url: ultDte.archivo_url,
                  nombre: ultDte.nombre_archivo || `Factura_${ultDte.folio_dte}.pdf`
                }
              : null,
            estado_financiero: (edpActivo?.estado_edp === 'FACTURADO_CONFORME' && aprobadoContabilidadActivo)
              ? 'FACTURADO_CONFORME'
              : (edpActivo?.estado_edp === 'FACTURACION_PARCIAL' ? 'FACTURACION_PARCIAL' : (edpActivo?.estado_edp || 'EN_CONTABILIDAD'))
          }
        : null;

      let historialReversasEdp = [];
      try {
        const revEdpRes = await db.query(
          `SELECT id_reversa, tipo_documento, id_proyecto, id_its, id_edp, folio_documento,
                  nivel_reversa, estado_anterior, estado_nuevo, motivo, id_user_ejecutor,
                  nombre_ejecutor, email_ejecutor, codigo_fes_reversa, snapshot_firmas_prev,
                  notificacion_correo_ok, destinatarios_correo, created_at
           FROM tcfg_reversa_documento_log
           WHERE id_proyecto = $1
             AND tipo_documento IN ('EDP', 'EDP_DTE')
             AND ($2::bigint IS NULL OR id_edp = $2::bigint OR id_edp IS NULL)
           ORDER BY created_at DESC`,
          [proyecto.id_proyecto, edpActivo?.id_edp ? Number(edpActivo.id_edp) : null]
        );
        historialReversasEdp = revEdpRes.rows || [];
      } catch (revEdpErr) {
        console.warn('[EDP] Advertencia consultando historial_reversas:', revEdpErr.message);
      }

      res.json({
        success: true,
        data: {
          id_proyecto: proyecto.id_proyecto,
          id_edp: edpActivo?.id_edp || null,
          historial_reversas: historialReversasEdp,
          numero_edp: edpActivo?.numero_edp || null,
          correlativo_edp: edpActivo?.correlativo_edp || null,
          tipo_emision: edpActivo?.tipo_emision || liquidacion.modo_edp || null,
          naturaleza_edp: edpActivo?.naturaleza_edp || 'DE_COBRO',
          estado_edp: edpActivo?.estado_edp || 'BORRADOR',
          aprobado_contabilidad: aprobadoContabilidadActivo,
          subestado_contabilidad: subestadoContabilidadActivo,
          es_facturado: Boolean(edpActivo?.estado_edp === 'FACTURADO_CONFORME' && aprobadoContabilidadActivo),
          incluir_anexos_dossier: edpActivo ? edpActivo.incluir_anexos_dossier !== false : true,
          edicion_manual_lineas: Boolean(edpActivo?.edicion_manual_lineas),
          observaciones: edpActivo?.observaciones || null,
          dias_respaldados_override: edpActivo?.dias_respaldados_override ?? null,
          dias_arriendo_cobrados: edpActivo?.dias_arriendo_cobrados ?? null,
          horas_facturables_override: edpActivo?.horas_facturables_override ?? null,
          horas_sobretiempo_override: edpActivo?.horas_sobretiempo_override ?? null,
          monto_sobretiempo_override: edpActivo?.monto_sobretiempo_override ?? null,
          fecha_emision: edpActivo?.fecha_emision_iso || edpActivo?.fecha_emision || null,
          fecha_corte_inicio: edpActivo?.fecha_corte_inicio_iso || edpActivo?.fecha_corte_inicio || null,
          fecha_corte_fin: edpActivo?.fecha_corte_fin_iso || edpActivo?.fecha_corte_fin || null,
          monto_facturado_edp: montoFacturadoEdp,
          saldo_pendiente_edp: saldoPendienteEdp,
          edps_anteriores_json: liquidacion.cuadro_acumulativo?.edps_anteriores || [],
          modalidad: liquidacion.modalidad,
          es_rental: Boolean(liquidacion.es_rental),
          periodo_rental: liquidacion.periodo_rental || null,
          estados_pago: estadosPago,
          edp_activo: edpActivo,
          facturas_dte: facturasDteActivas,
          cuadro_acumulativo: liquidacion.cuadro_acumulativo || liquidacion.resumen_financiero?.cuadro_acumulativo || null,
          reportes_disponibles_count: reportesDisponiblesCount,
          reportes_liquidados_count: reportesLiquidadosCount,
          reportes_candidatos_corte: reportesCandidatosCorte,
          proyecto: {
            id_proyecto: proyecto.id_proyecto,
            codi_proyecto: proyecto.codi_proyecto,
            nombre_proyecto: proyecto.nombre_proyecto,
            id_proyecto_estado: proyecto.id_proyecto_estado,
            id_empresa: proyecto.id_empresa,
            cliente_nombre: proyecto.cliente_nombre,
            cliente_rut: proyecto.cliente_rut,
            obra_nombre: proyecto.obra_nombre,
            obra_direccion: proyecto.obra_direccion,
            forma_pago: formatearCondicionPagoCrm(crmV1Proy, jfProy),
            json_field: jfProy
          },
          edp_flujo_v1: edpFlujo,
          requiere_oc_hes: requiereOc,
          tiene_oc: tieneOc,
          ordenes_compra: ocsProy,
          habilitado_facturar: habilitadoFacturar,
          lineas_cotizadas: liquidacion.lineas_conciliadas,
          reports_validados: liquidacion.detalle_jornadas,
          detalle_jornadas: liquidacion.detalle_jornadas,
          detalle_traslados: liquidacion.detalle_traslados,
          resumen_financiero: liquidacion.resumen_financiero,
          detalles_pdf: liquidacion.detalles_pdf,
          liquidacion_guardada: liquidacionGuardada
        }
      });
    } catch (err) {
      console.error('Error al obtener resumen de EDP:', err);
      res.status(500).json({ error: err.message });
    }
  },

  // 5.1 Simulación rápida de opciones de corte EDP (SPEC-139 / REQ-1190)
  async simularOpcionesCorte(req, res) {
    try {
      const { id_proyecto, reportes_ids, incluir_traslado } = req.body || {};
      if (!id_proyecto) {
        return res.status(400).json({ success: false, message: 'id_proyecto es requerido' });
      }

      let repIds = [];
      if (Array.isArray(reportes_ids)) {
        repIds = reportes_ids.map(n => Number(n)).filter(n => !isNaN(n) && n > 0);
      } else if (typeof reportes_ids === 'string' && reportes_ids.trim()) {
        repIds = reportes_ids.split(',').map(n => Number(n.trim())).filter(n => !isNaN(n) && n > 0);
      }

      const incTraslado = incluir_traslado !== undefined ? Boolean(incluir_traslado) : true;

      const extraerResumenOpcion = (liq) => {
        const rf = liq?.resumen_financiero || {};
        return {
          monto_subtotal: Number(rf.subtotal_base ?? rf.monto_subtotal ?? 0),
          monto_acumulado_obra_neto: Number(rf.monto_acumulado_obra_neto ?? rf.subtotal_base ?? 0),
          monto_descuento_edp_anteriores: Number(rf.monto_descuento_edp_anteriores ?? 0),
          descuento_tesoreria: Number(rf.descuento_tesoreria ?? 0),
          monto_neto: Number(rf.monto_neto ?? rf.total_neto ?? 0),
          monto_iva: Number(rf.monto_iva ?? rf.iva_19 ?? 0),
          monto_total: Number(rf.monto_total ?? rf.total_bruto ?? 0),
          total_horas: Number(rf.horas_facturables_totales ?? 0),
          horas_sobretiempo: Number(rf.horas_sobretiempo_totales ?? 0),
          dias_totales: Number(rf.dias_totales ?? 0),
          modalidad: liq?.modalidad || null
        };
      };

      const [liqParcial, liqMensual, liqAnticipado] = await Promise.all([
        calcularLiquidacionProyecto(id_proyecto, db, {
          reportesIdsSeleccionados: repIds,
          modoEdp: 'PARCIAL_AVANCE',
          incluirTraslado: incTraslado
        }),
        calcularLiquidacionProyecto(id_proyecto, db, {
          reportesIdsSeleccionados: repIds,
          modoEdp: 'CIERRE_MENSUAL',
          incluirTraslado: incTraslado
        }),
        calcularLiquidacionProyecto(id_proyecto, db, {
          reportesIdsSeleccionados: repIds,
          modoEdp: 'TERMINO_ANTICIPADO',
          excepcionPisoMinimo: true,
          incluirTraslado: incTraslado
        })
      ]);

      return res.json({
        success: true,
        id_proyecto: Number(id_proyecto),
        total_reportes_evaluados: repIds.length,
        data: {
          PARCIAL_AVANCE: extraerResumenOpcion(liqParcial),
          CIERRE_MENSUAL: extraerResumenOpcion(liqMensual),
          TERMINO_ANTICIPADO: extraerResumenOpcion(liqAnticipado)
        }
      });
    } catch (err) {
      console.error('[EDP Simular Opciones] Error:', err);
      return res.status(500).json({
        success: false,
        message: 'Error al simular opciones de corte EDP: ' + err.message
      });
    }
  },

  // 6. Registrar Facturación y Cerrar Servicio OT (Spec 38)
  async cerrarFacturacion(req, res) {
    try {
      const { 
        id_proyecto, 
        hes_oc_numero, 
        factura_numero, 
        fecha_facturacion, 
        monto_facturado_neto,
        monto_facturado_bruto,
        observaciones_facturacion,
        id_user_cierre
      } = req.body;

      if (!id_proyecto) {
        return res.status(400).json({ error: 'id_proyecto es requerido' });
      }

      const liquidacionData = {
        hes_oc_numero: hes_oc_numero || '',
        factura_numero: factura_numero || '',
        fecha_facturacion: fecha_facturacion || new Date().toISOString().split('T')[0],
        monto_facturado_neto: Number(monto_facturado_neto) || 0,
        monto_facturado_bruto: Number(monto_facturado_bruto) || 0,
        observaciones_facturacion: observaciones_facturacion || '',
        id_user_cierre: id_user_cierre || null,
        fecha_cierre: new Date().toISOString(),
        estado_financiero: 'FACTURADO_CONFORME'
      };

      // REQ-1256: Prohibir salto directo Estado 5 -> 7 desde facturación si Control de Gestión no cerró operativamente la OT
      const curPry = await db.query('SELECT id_proyecto_estado FROM tpry_proyecto WHERE id_proyecto = $1', [id_proyecto]);
      if (curPry.rows.length === 0) {
        return res.status(404).json({ error: 'Proyecto no encontrado' });
      }
      if (Number(curPry.rows[0].id_proyecto_estado || 0) < 6) {
        return res.status(409).json({
          success: false,
          codigo: 'OT_EN_EJECUCION_SIN_CIERRE_OPERATIVO',
          error: 'No se puede cerrar la OT a Facturado (Estado 7) mientras siga en Ejecución (Estado 5). Control de Gestión debe finalizar el servicio primero.'
        });
      }

      const updateSql = `
        UPDATE tpry_proyecto
        SET id_proyecto_estado = 7
        WHERE id_proyecto = $1
        RETURNING id_proyecto, codi_proyecto, id_proyecto_estado, json_field;
      `;

      const result = await db.query(updateSql, [id_proyecto]);

      if (result.rows.length === 0) {
        return res.status(404).json({ error: 'Proyecto no encontrado' });
      }

      res.json({
        success: true,
        message: 'OT declarada Facturada y Concluida exitosamente',
        data: result.rows[0]
      });
    } catch (err) {
      console.error('Error al cerrar facturación de OT:', err);
      res.status(500).json({ error: err.message });
    }
  },

  // 7. Auditar Incumplimientos de SLA de Validación PMO (Spec 57 / REQ-026)
  async auditarSLA(req, res) {
    try {
      const auditoria = await slaAuditorService.auditarIncumplimientosSLA();
      res.json({ success: true, data: auditoria });
    } catch (err) {
      console.error('[SLA] Error al auditar SLA:', err);
      res.status(500).json({ success: false, error: err.message });
    }
  },

  // 8. Ejecutar Alertas de SLA WhatsApp y Email (Yiara y Jorge) (Spec 57 / REQ-026)
  async ejecutarAlertasSLA(req, res) {
    try {
      const forzar = req.body?.forzar === true || req.query?.forzar === 'true';
      const resultado = await slaAuditorService.ejecutarAlertasSLA(forzar);
      res.json(resultado);
    } catch (err) {
      console.error('[SLA] Error al ejecutar alertas de SLA:', err);
      res.status(500).json({ success: false, error: err.message });
    }
  },

  // 9. Normalización de Evidencias Físicas: Adjuntar documento escaneado/foto firmado por mandante
  async adjuntarRespaldoFisico(req, res) {
    try {
      const { id } = req.params;
      const { id_doc, notas_evidencia, id_user } = req.body || {};

      if (!id) {
        return res.status(400).json({ success: false, error: 'id_reporte_avance es requerido' });
      }

      // 1. Obtener reporte existente
      const repRes = await db.query(`
        SELECT r.*, p.codi_proyecto
        FROM tedp_reporte_avance r
        JOIN tpry_proyecto p ON r.id_proyecto = p.id_proyecto
        WHERE r.id_reporte_avance = $1
      `, [id]);

      if (repRes.rows.length === 0) {
        return res.status(404).json({ success: false, error: 'Reporte no encontrado' });
      }
      const rep = repRes.rows[0];

      // Candado duro de inmutabilidad EDP (SPEC-139 / REQ-1190)
      if (rep.id_edp) {
        const edpCheck = await db.query(`
          SELECT id_edp, numero_edp, estado_edp 
          FROM tedp_estado_pago 
          WHERE id_edp = $1 AND COALESCE(estado_edp, '') != 'ANULADO';
        `, [rep.id_edp]);
        if (edpCheck.rows.length > 0 && ['BORRADOR', 'OBSERVADO_CONTABILIDAD', 'EN_CONTABILIDAD', 'FACTURACION_PARCIAL', 'FACTURADO_CONFORME'].includes(edpCheck.rows[0].estado_edp)) {
          return res.status(409).json({
            success: false,
            error: `INMUTABILIDAD_EDP: Este reporte se encuentra liquidado en el Estado de Pago ${edpCheck.rows[0].numero_edp} (Estado: ${edpCheck.rows[0].estado_edp}) y no puede ser modificado. Para editarlo, anule el borrador del EDP en Control de Gestión.`
          });
        }
      }

      let idDocFinal = id_doc ? parseInt(id_doc, 10) : null;
      let archivoInfo = null;
      const idUserValidador = id_user || req.user?.id_user || 55;

      // 2. Si se subió un archivo físico
      const uploadedFile = req.files?.archivo || req.files?.file;
      if (uploadedFile) {
        const mimeUp = String(uploadedFile.mimetype || '').toLowerCase();
        const extUp = path.extname(uploadedFile.name || '').toLowerCase();
        if (mimeUp.includes('pdf') || extUp === '.pdf') {
          let bufCheck = uploadedFile.data || null;
          if (!bufCheck && uploadedFile.tempFilePath && fs.existsSync(uploadedFile.tempFilePath)) {
            bufCheck = fs.readFileSync(uploadedFile.tempFilePath);
          }
          if (esBorradorReportObsoleto({ name_doc_orig: uploadedFile.name, mimetype: uploadedFile.mimetype }, bufCheck, rep, { codi_proyecto: rep.codi_proyecto }, uploadedFile.tempFilePath || null)) {
            return res.status(400).json({
              success: false,
              code: 'RESPALDO_INVALIDO_BORRADOR_SISTEMA',
              error: 'No se permite adjuntar un PDF borrador o duplicado de Report Diario emitido por el sistema. Adjunte únicamente el respaldo físico escaneado, guía firmada o fotografía.'
            });
          }
        }

        const path_relativo = buildStoragePath('GSP', 'reports');
        const targetDir = path.join(STORAGE_ROOT, path_relativo);
        if (!fs.existsSync(targetDir)) {
          fs.mkdirSync(targetDir, { recursive: true });
        }

        const ext = path.extname(uploadedFile.name) || '.pdf';
        const fileName = `Respaldo_Fisico_OT_${rep.codi_proyecto || rep.id_proyecto}_D${rep.dia_correlativo || 1}_${Date.now()}${ext}`;
        const filePath = path.join(targetDir, fileName);

        if (uploadedFile.mv) {
          await uploadedFile.mv(filePath);
        } else if (uploadedFile.data) {
          fs.writeFileSync(filePath, uploadedFile.data);
        }

        const archivoM = new archivoModel();
        const docFile = await archivoM.insertarTfmgFile(
          'REPORT_FISICO_RESPALDO',
          uploadedFile.mimetype || 'application/pdf',
          uploadedFile.name || fileName,
          fileName,
          path_relativo,
          idUserValidador,
          'A'
        );
        idDocFinal = docFile.id_doc;
        archivoInfo = docFile;
      } else if (idDocFinal) {
        const docExistRes = await db.query('SELECT id_doc, mimetype, name_doc_orig, name_doc_interno, path_doc, tipo_doc FROM tfmg_file WHERE id_doc = $1', [idDocFinal]);
        if (docExistRes.rows.length > 0) {
          const fRowCheck = docExistRes.rows[0];
          const mimeEx = String(fRowCheck.mimetype || '').toLowerCase();
          const extEx = path.extname(fRowCheck.name_doc_interno || fRowCheck.name_doc_orig || '').toLowerCase();
          if (mimeEx.includes('pdf') || extEx === '.pdf') {
            const diskCheck = resolveStoragePath(fRowCheck.path_doc || '', fRowCheck.name_doc_interno);
            const bufCheck = (diskCheck && fs.existsSync(diskCheck)) ? fs.readFileSync(diskCheck) : null;
            if (esBorradorReportObsoleto(fRowCheck, bufCheck, rep, { codi_proyecto: rep.codi_proyecto }, diskCheck)) {
              return res.status(400).json({
                success: false,
                code: 'RESPALDO_INVALIDO_BORRADOR_SISTEMA',
                error: 'El documento indicado corresponde a un PDF borrador o duplicado de Report Diario emitido por el sistema. Adjunte únicamente un respaldo físico escaneado, guía firmada o fotografía.'
              });
            }
          }
        }
      }

      if (!idDocFinal) {
        return res.status(400).json({ success: false, error: 'Debe adjuntar un archivo (PDF/imagen) o indicar id_doc' });
      }

      // 3. Actualizar tedp_reporte_avance a VALIDADO_ANALISTA con respaldo físico
      const nowIso = new Date().toISOString();
      const ajustesActuales = typeof rep.ajustes_analista === 'object' && rep.ajustes_analista !== null ? rep.ajustes_analista : {};
      const privActual = typeof ajustesActuales.privacidad_pdf === 'object' && ajustesActuales.privacidad_pdf !== null ? ajustesActuales.privacidad_pdf : {};
      const docsIncPrev = Array.isArray(privActual.docs_incluidos_pdf) ? privActual.docs_incluidos_pdf.map(Number).filter(Boolean) : [];
      if (idDocFinal && !docsIncPrev.includes(Number(idDocFinal))) docsIncPrev.push(Number(idDocFinal));
      const nuevosAjustes = {
        ...ajustesActuales,
        evidencia_fisica_adjunta: true,
        requiere_evidencia_fisica: false,
        fecha_evidencia_adjuntada: nowIso,
        id_doc_evidencia: idDocFinal,
        privacidad_pdf: {
          incluir_foto_inicio: privActual.incluir_foto_inicio === true,
          incluir_foto_termino: privActual.incluir_foto_termino === true,
          docs_incluidos_pdf: docsIncPrev
        },
        usuario_adjunto: req.user?.name_frst ? `${req.user.name_frst} ${req.user.apellido_pat || ''}`.trim() : (req.user?.email || 'Control Gestión'),
        notas_evidencia: notas_evidencia || 'Respaldo físico digitalizado y verificado conforme'
      };

      // REQ-1107 / SPEC-088 §6.9: Compilar el PDF oficial del Reporte Diario integrando automáticamente el anexo; nunca guardar el adjunto crudo en id_doc_pdf si falla la compilación
      let idDocPdfOficialConAnexo = null;
      try {
        const proyResPdf = await db.query(
          `SELECT p.id_proyecto, p.codi_proyecto, p.nombre_proyecto, p.json_field,
                  COALESCE(clt.name_empresa, clt.razon_social, p.json_field->'crm_v1'->'cliente'->>'razon_social', 'CLIENTE MANDANTE') AS cliente_nombre,
                  COALESCE(clt.rut_empresa, p.json_field->'crm_v1'->'cliente'->>'rut', 'S/R') AS cliente_rut,
                  COALESCE(p.json_field->>'obra_nombre', p.json_field->'crm_v1'->>'obra_nombre', p.json_field->'ejecucion_v1'->'cliente'->>'obra', p.nombre_proyecto) AS obra_nombre,
                  COALESCE(p.json_field->>'obra_direccion', p.json_field->'crm_v1'->>'obra_direccion', p.json_field->'ejecucion_v1'->'cliente'->>'direccion_faena', 'Faena en Terreno') AS obra_direccion
           FROM tpry_proyecto p
           LEFT JOIN tpar_empresas clt ON clt.id_empresa = p.id_empresa_cliente
           WHERE p.id_proyecto = $1`,
          [rep.id_proyecto]
        );
        const proyRowPdf = proyResPdf.rows[0] || {};
        const eqResPdf = rep.id_equipo ? await db.query('SELECT patente, modelo FROM tequ_equipo WHERE id_equipo = $1', [rep.id_equipo]) : { rows: [] };
        const opResPdf = rep.id_user_operador ? await db.query('SELECT name_frst, apellido_pat FROM tsec_users WHERE id_user = $1', [rep.id_user_operador]) : { rows: [] };
        const rigResPdf = rep.id_user_rigger ? await db.query('SELECT name_frst, apellido_pat FROM tsec_users WHERE id_user = $1', [rep.id_user_rigger]) : { rows: [] };

        const pdfBufferIntegrado = await generarPdfReportDiario({
          report: {
            ...rep,
            ajustes_analista: nuevosAjustes,
            equipo_patente: eqResPdf.rows[0]?.patente || 'S/P',
            equipo_modelo: eqResPdf.rows[0]?.modelo || 'Grúa',
            op_nombre: opResPdf.rows[0]?.name_frst || '',
            op_apellido: opResPdf.rows[0]?.apellido_pat || '',
            rig_nombre: rigResPdf.rows[0]?.name_frst || null,
            rig_apellido: rigResPdf.rows[0]?.apellido_pat || null
          },
          proyecto: {
            codi_proyecto: proyRowPdf.codi_proyecto || `OT-${rep.id_proyecto}`,
            cliente_nombre: proyRowPdf.cliente_nombre,
            cliente_rut: proyRowPdf.cliente_rut,
            obra_nombre: proyRowPdf.obra_nombre,
            obra_direccion: proyRowPdf.obra_direccion
          },
          idDocEvidencia: idDocFinal,
          privacidad_pdf: nuevosAjustes.privacidad_pdf,
          validador: { name_frst: nuevosAjustes.usuario_adjunto || 'Control Gestión', apellido_pat: '' },
          codigoFes: rep.codigo_validacion_fes || `FES-ANX-${id}`
        });

        const pathRelPdf = buildStoragePath('GSP', 'reports');
        const targetDirPdf = path.join(STORAGE_ROOT, pathRelPdf);
        if (!fs.existsSync(targetDirPdf)) fs.mkdirSync(targetDirPdf, { recursive: true });
        const fileNamePdf = `Report_Diario_OT_${proyRowPdf.codi_proyecto || rep.id_proyecto}_D${rep.dia_correlativo || 1}_${Date.now()}.pdf`;
        fs.writeFileSync(path.join(targetDirPdf, fileNamePdf), pdfBufferIntegrado);

        const archivoMPdf = new archivoModel();
        const docFilePdf = await archivoMPdf.insertarTfmgFile(
          'REPORT_DIARIO',
          'application/pdf',
          `Report_Diario_OT_${proyRowPdf.codi_proyecto || rep.id_proyecto}_D${rep.dia_correlativo || 1}.pdf`,
          fileNamePdf,
          pathRelPdf,
          idUserValidador,
          'A'
        );
        if (docFilePdf?.id_doc) {
          idDocPdfOficialConAnexo = docFilePdf.id_doc;
        }
      } catch (errCompAnexo) {
        console.warn('[REQ-1107] Aviso compilando PDF oficial con anexo integrado:', errCompAnexo.message);
      }

      const codigoFesAnx = rep.codigo_validacion_fes || `FES-ANX-${id}`;
      const upRes = await db.query(`
        UPDATE tedp_reporte_avance
        SET id_doc_pdf = $1,
            estado_reporte = 'VALIDADO_ANALISTA',
            estado_jornada = 'CONCLUIDO',
            fecha_validacion = COALESCE(fecha_validacion, CURRENT_TIMESTAMP),
            fecha_firma_fes = COALESCE(fecha_firma_fes, CURRENT_TIMESTAMP),
            codigo_validacion_fes = COALESCE(codigo_validacion_fes, $6),
            id_user_validador = COALESCE(id_user_validador, $2),
            obs_validador = COALESCE(obs_validador, $3),
            ajustes_analista = $4
        WHERE id_reporte_avance = $5
        RETURNING *;
      `, [
        idDocPdfOficialConAnexo,
        idUserValidador,
        notas_evidencia || 'Validado mediante respaldo físico escaneado',
        JSON.stringify(nuevosAjustes),
        id,
        codigoFesAnx
      ]);

      const repActualizado = upRes.rows[0];

      // 4. Registrar en dossier_documentos de la OT
      try {
        const proyRes = await db.query('SELECT json_field FROM tpry_proyecto WHERE id_proyecto = $1', [rep.id_proyecto]);
        if (proyRes.rows.length > 0) {
          const jf = proyRes.rows[0].json_field || {};
          if (!jf.ejecucion_v1) jf.ejecucion_v1 = {};
          if (!Array.isArray(jf.ejecucion_v1.dossier_documentos)) jf.ejecucion_v1.dossier_documentos = [];
          jf.ejecucion_v1.dossier_documentos.push({
            id_doc: idDocFinal,
            tipo_documento: 'REPORT_FISICO_RESPALDO',
            titulo: `Respaldo Físico Reporte Día ${rep.dia_correlativo || 1} (OT ${rep.codi_proyecto || rep.id_proyecto})`,
            nombre_archivo: archivoInfo?.name_doc_orig || `Respaldo_D${rep.dia_correlativo}.pdf`,
            url_vista: `/api/v1/storage/view/${idDocFinal}`,
            url_descarga: `/api/v1/storage/download/${idDocFinal}`,
            fecha_adjunto: nowIso
          });
          await db.query('UPDATE tpry_proyecto SET json_field = $1 WHERE id_proyecto = $2', [JSON.stringify(jf), rep.id_proyecto]);
        }
      } catch (errDossier) {
        console.warn('[Dossier] No se pudo agregar al dossier:', errDossier.message);
      }

      res.json({
        success: true,
        message: 'Respaldo físico adjuntado y reporte validado exitosamente',
        data: repActualizado
      });
    } catch (err) {
      console.error('[Adjuntar Respaldo] Error:', err);
      res.status(500).json({ success: false, error: err.message });
    }
  },

  // 10. Regularización Directa Manual de Reporte Físico (Pestaña 6 o API)
  async regularizarReporteManual(req, res) {
    try {
      const {
        id_proyecto,
        id_equipo,
        id_user_operador,
        dia_correlativo,
        fecha_reporte,
        hora_inicio,
        hora_termino,
        horas_colacion,
        horas_minimas,
        horometro_inicio,
        horometro_termino,
        odometro_inicio,
        odometro_termino,
        horometro_superestructura_ini,
        horometro_superestructura_fin,
        folio_fisico,
        cliente_nombre,
        cliente_cargo,
        observacion_trabajo,
        motivo
      } = req.body || {};

      const folioNormReg = normalizarFolioFisico(folio_fisico);
      if (!folioNormReg.valid) {
        return res.status(400).json({ success: false, error: folioNormReg.error });
      }
      const horoSuperIniReg = parseNumNullable(horometro_superestructura_ini);
      const horoSuperFinReg = parseNumNullable(horometro_superestructura_fin);

      if (!id_proyecto || !fecha_reporte) {
        return res.status(400).json({ success: false, error: 'id_proyecto y fecha_reporte son requeridos' });
      }

      // Validar proyecto
      const pRes = await db.query('SELECT id_proyecto, codi_proyecto, json_field FROM tpry_proyecto WHERE id_proyecto = $1', [id_proyecto]);
      if (pRes.rows.length === 0) {
        return res.status(404).json({ success: false, error: 'Proyecto no encontrado' });
      }
      const proyecto = pRes.rows[0];

      // Determinar equipo, operador y rigger (REQ-1090: soporte nativo para servicios Solo Personal / Rigger sin maquinaria)
      let finalEqId = parseInt(id_equipo, 10) || null;
      if (!finalEqId) {
        // Vigencia temporal por fecha_reporte en tpry_rel_equipo (incluye tramos históricos válidos antes de un relevo)
        const eqRes = await db.query(`
          SELECT re.id_equipo 
          FROM tpry_rel_equipo re
          WHERE re.id_proyecto = $1 
            AND COALESCE(re.activo, true) = true
            AND COALESCE(re.estado_real, 'PROGRAMADO') != 'CANCELADO'
            AND (
              (re.fecha_plan_ini IS NOT NULL AND re.fecha_plan_fin IS NOT NULL
               AND $2::date BETWEEN (re.fecha_plan_ini AT TIME ZONE 'America/Santiago')::date
                                AND (re.fecha_plan_fin AT TIME ZONE 'America/Santiago')::date)
              OR (re.fecha_plan_ini IS NOT NULL AND re.fecha_plan_fin IS NULL
                  AND $2::date >= (re.fecha_plan_ini AT TIME ZONE 'America/Santiago')::date)
              OR (re.fecha_plan_ini IS NULL AND COALESCE(re.estado_real, 'PROGRAMADO') != 'REEMPLAZADO')
            )
          ORDER BY
            CASE WHEN re.fecha_plan_ini IS NOT NULL THEN 0 ELSE 1 END ASC,
            re.fecha_plan_ini DESC NULLS LAST,
            re.id_rel_equipo DESC 
          LIMIT 1
        `, [id_proyecto, fecha_reporte]);
        finalEqId = eqRes.rows[0]?.id_equipo || null;
        if (!finalEqId) {
          const fallbackEq = await db.query(`
            SELECT id_equipo FROM tpry_rel_equipo 
            WHERE id_proyecto = $1
              AND COALESCE(activo, true) = true
              AND COALESCE(estado_real, 'PROGRAMADO') NOT IN ('CANCELADO', 'REEMPLAZADO')
            ORDER BY fecha_plan_ini DESC NULLS LAST, id_rel_equipo DESC LIMIT 1
          `, [id_proyecto]);
          finalEqId = fallbackEq.rows[0]?.id_equipo || null;
        }
      }

      if (finalEqId) {
        const linkCheck = await db.query(
          `SELECT id_rel_equipo FROM tpry_rel_equipo WHERE id_proyecto = $1 AND id_equipo = $2`,
          [id_proyecto, finalEqId]
        );
        if (linkCheck.rows.length === 0) {
          const fechaPlanRef = `${fecha_reporte || new Date().toISOString().slice(0, 10)} 08:00:00`;
          await db.query(
            `INSERT INTO tpry_rel_equipo (id_proyecto, id_equipo, fecha_plan_ini, fecha_plan_fin, estado_real, activo)
             SELECT
               p.id_proyecto,
               $2,
               COALESCE(p.fecha_plan_ini, $3::timestamp),
               COALESCE(p.fecha_plan_fin, $3::timestamp + INTERVAL '10 hours'),
               'CONFIRMADO',
               true
             FROM tpry_proyecto p
             WHERE p.id_proyecto = $1`,
            [id_proyecto, finalEqId, fechaPlanRef]
          );
        }
      }

      const rigRes = await db.query(`
        SELECT u.id_user FROM tpry_rel_persona rp
        JOIN tsec_users u ON rp.id_user = u.id_user
        WHERE rp.id_proyecto = $1 AND UPPER(rp.rol_asignado) LIKE '%RIGGER%'
          AND COALESCE(rp.activo, true) = true
          AND COALESCE(rp.estado_real, 'PROGRAMADO') NOT IN ('CANCELADO', 'REEMPLAZADO')
        ORDER BY rp.id_rel_persona DESC
        LIMIT 1
      `, [id_proyecto]);
      const finalRiggerId = rigRes.rows[0]?.id_user || null;

      // DEV-04: Resolución robusta de id_user_operador (acepta 'SIN_OPERADOR', Especialista Terreno, Chofer o NULL legítimo en Valor Fijo)
      const opRaw = id_user_operador !== undefined && id_user_operador !== null ? String(id_user_operador).trim() : '';
      const esSinOperadorExplicito = opRaw.toUpperCase() === 'SIN_OPERADOR';
      let finalOpId = (!esSinOperadorExplicito && opRaw !== '') ? (parseInt(opRaw, 10) || null) : null;
      if (!finalOpId && !esSinOperadorExplicito) {
        const uRes = await db.query(`
          SELECT u.id_user
          FROM tpry_rel_persona rp
          JOIN tsec_users u ON rp.id_user = u.id_user
          WHERE rp.id_proyecto = $1
            AND COALESCE(rp.activo, true) = true
            AND COALESCE(rp.estado_real, 'PROGRAMADO') NOT IN ('CANCELADO', 'REEMPLAZADO')
            AND UPPER(COALESCE(rp.rol_asignado, '')) NOT LIKE '%RIGGER%'
          ORDER BY
            CASE
              WHEN UPPER(COALESCE(rp.rol_asignado, '')) LIKE '%OPERADOR%' THEN 0
              WHEN UPPER(COALESCE(rp.rol_asignado, '')) LIKE '%CHOFER%'
                OR UPPER(COALESCE(rp.rol_asignado, '')) LIKE '%CONDUCTOR%' THEN 1
              WHEN UPPER(COALESCE(rp.rol_asignado, '')) LIKE '%ESPECIALISTA%' THEN 2
              ELSE 3
            END ASC,
            rp.id_rel_persona DESC
          LIMIT 1
        `, [id_proyecto]);
        finalOpId = uRes.rows[0]?.id_user || null;

        if (!finalOpId) {
          const despOpRes = await db.query(`
            SELECT id_user_chofer
            FROM tequ_log_desplazamiento
            WHERE id_proyecto = $1 AND id_user_chofer IS NOT NULL
            ORDER BY id_desplazamiento DESC
            LIMIT 1
          `, [id_proyecto]);
          finalOpId = despOpRes.rows[0]?.id_user_chofer || null;
        }

        if (!finalOpId) {
          const prevOpRes = await db.query(`
            SELECT id_user_operador
            FROM tedp_reporte_avance
            WHERE id_proyecto = $1
              AND id_user_operador IS NOT NULL
              AND COALESCE(estado_reporte, '') != 'ANULADO'
            ORDER BY id_reporte_avance DESC
            LIMIT 1
          `, [id_proyecto]);
          finalOpId = prevOpRes.rows[0]?.id_user_operador || finalRiggerId || null;
        }
      }

      // Determinar correlativo inicial libre de colisión con uq_tedp_proyecto_dia_equipo (se reenumera 1..N al final)
      let diaCorr = parseInt(dia_correlativo, 10) || 0;
      const maxD = await db.query(
        `SELECT COALESCE(MAX(dia_correlativo), 0) + 1 AS next_d,
                BOOL_OR(dia_correlativo = $3) AS colisiona
         FROM tedp_reporte_avance
         WHERE id_proyecto = $1
           AND COALESCE(id_equipo, 0) = COALESCE($2::int, 0)
           AND COALESCE(estado_reporte, '') != 'ANULADO'`,
        [id_proyecto, finalEqId, diaCorr]
      );
      if (!diaCorr || maxD.rows[0]?.colisiona) {
        diaCorr = parseInt(maxD.rows[0]?.next_d || 1, 10);
      }

      // Procesar archivo si viene adjunto en la misma solicitud
      let idDocFinal = null;
      const uploadedFile = req.files?.archivo || req.files?.file;
      if (uploadedFile) {
        const path_relativo = buildStoragePath('GSP', 'reports');
        const targetDir = path.join(STORAGE_ROOT, path_relativo);
        if (!fs.existsSync(targetDir)) {
          fs.mkdirSync(targetDir, { recursive: true });
        }
        const ext = path.extname(uploadedFile.name) || '.pdf';
        const fileName = `Respaldo_Fisico_OT_${proyecto.codi_proyecto || proyecto.id_proyecto}_D${diaCorr}_${Date.now()}${ext}`;
        const filePath = path.join(targetDir, fileName);

        if (uploadedFile.mv) {
          await uploadedFile.mv(filePath);
        } else if (uploadedFile.data) {
          fs.writeFileSync(filePath, uploadedFile.data);
        }

        const archivoM = new archivoModel();
        const docFile = await archivoM.insertarTfmgFile(
          'REPORT_FISICO_RESPALDO',
          uploadedFile.mimetype || 'application/pdf',
          uploadedFile.name || fileName,
          fileName,
          path_relativo,
          req.user?.id_user || 55,
          'A'
        );
        idDocFinal = docFile.id_doc;
      }

      const tieneDoc = Boolean(idDocFinal);
      // Determinar si es solo inicio de jornada (sin hora_termino explícita o sin horómetro de término ni respaldo físico)
      const tieneTerminoReal = Boolean(
        tieneDoc ||
        (horometro_termino !== undefined && horometro_termino !== null && String(horometro_termino).trim() !== '') ||
        (hora_termino && String(hora_termino).trim() !== '' && (String(hora_termino).trim() !== '18:00' || Boolean(hora_inicio && String(hora_inicio).trim() !== '08:00')))
      );

      const hIni = hora_inicio || '08:00';
      const { fecha_inicio_servicio: tsIni, fecha_termino_servicio: tsFin } = construirTimestampsJornada(
        fecha_reporte,
        hIni,
        tieneTerminoReal ? (hora_termino || '18:00') : null
      );

      let diffMin = tsFin ? (new Date(tsFin) - new Date(tsIni)) / 60000 : 0;
      if (tsFin && diffMin < 0) diffMin += 24 * 60;
      diffMin = Math.max(0, diffMin);
      const colac = tieneTerminoReal
        ? ((horas_colacion !== undefined && horas_colacion !== null && !isNaN(parseFloat(horas_colacion)))
            ? parseFloat(horas_colacion)
            : 0.0)
        : 0;
      const operadas = tieneTerminoReal ? Math.max(0, parseFloat(((diffMin - colac * 60) / 60).toFixed(2))) : 0;
      const eqRelReg = await cargarEquiposRelacionalesOT(db, id_proyecto);
      const modalidadCobroAdmin = resolverModalidadCobroOT(proyecto?.json_field || {}, finalEqId, eqRelReg);
      const pisoContractualOT = resolverPisoMinimoContractualOT(proyecto?.json_field || {}, finalEqId, eqRelReg);
      const minimas = modalidadCobroAdmin === 'VALOR_FIJO'
        ? 0.0
        : ((horas_minimas !== undefined && horas_minimas !== null && String(horas_minimas).trim() !== '' && !isNaN(Number(horas_minimas)))
            ? parseFloat(horas_minimas)
            : (pisoContractualOT !== undefined && pisoContractualOT !== null ? parseFloat(pisoContractualOT) : 8.0));
      const unidadRegularizacion = modalidadCobroAdmin === 'VALOR_FIJO' ? 'VALOR_FIJO' : ((minimas === 0 || pisoContractualOT === 0) ? 'HRS_MES' : 'HRS_DIA');
      const facturables = (modalidadCobroAdmin === 'VALOR_FIJO' || !tieneTerminoReal) ? 0 : (minimas > 0 ? Math.max(operadas, minimas) : operadas);
      const sobretiempo = tieneTerminoReal ? ((modalidadCobroAdmin === 'VALOR_FIJO' || minimas === 0) ? 0 : Math.max(0, parseFloat((operadas - minimas).toFixed(2)))) : 0;

      const estadoReporte = !tieneTerminoReal
        ? 'JORNADA_EN_CURSO'
        : (tieneDoc ? 'VALIDADO_ANALISTA' : 'REGULARIZADO_MANUAL');
      const estadoJornada = !tieneTerminoReal ? 'JORNADA_EN_CURSO' : 'CONCLUIDO';
      const tokenReport = `REP-${proyecto.codi_proyecto || id_proyecto}-D${diaCorr}-${finalEqId || 0}-${Date.now().toString().slice(-4)}`;

      const ajustesAnalista = {
        origen: 'REGULARIZACION_MANUAL_PMO',
        regularizado_manual: true,
        solo_inicio_jornada: !tieneTerminoReal,
        requiere_evidencia_fisica: !tieneDoc,
        evidencia_fisica_adjunta: tieneDoc,
        id_doc_evidencia: idDocFinal,
        modificado_por: req.user?.name_frst ? `${req.user.name_frst} ${req.user.apellido_pat || ''}`.trim() : (req.user?.email || 'Control Gestión'),
        fecha_regularizacion: new Date().toISOString(),
        motivo: motivo || (!tieneTerminoReal ? 'Apertura manual de inicio de jornada' : 'Carga manual directa de reporte físico')
      };

      // SPEC-136 + SPEC-088 §6.17: COMPUERTA DE UNICIDAD POR (PROYECTO, EQUIPO, FECHA_REPORTE):
      const existingRepRes = await db.query(`
        SELECT id_reporte_avance, id_edp, dia_correlativo, estado_reporte, ajustes_analista
        FROM tedp_reporte_avance
        WHERE id_proyecto = $1
          AND fecha_reporte::date = $2::date
          AND COALESCE(id_equipo, 0) = COALESCE($3::int, 0)
          AND COALESCE(estado_reporte, '') != 'ANULADO'
          AND (token_report IS NULL OR token_report NOT LIKE 'FLT-%')
        ORDER BY CASE WHEN estado_reporte = 'VALIDADO_ANALISTA' THEN 0 ELSE 1 END ASC, id_reporte_avance ASC
        LIMIT 1
      `, [id_proyecto, fecha_reporte, finalEqId]);

      if (existingRepRes.rows.length > 0) {
        const repExistente = existingRepRes.rows[0];

        // Candado duro de inmutabilidad EDP (SPEC-139 / SPEC-142 / REQ-1190)
        const edpCheck = await db.query(`
          SELECT ep.id_edp, ep.numero_edp, ep.estado_edp
          FROM (
            SELECT e1.id_edp, e1.numero_edp, e1.estado_edp, 1 AS prioridad
            FROM tedp_estado_pago e1
            WHERE e1.id_edp = $1 AND COALESCE(e1.estado_edp, '') != 'ANULADO'
            UNION ALL
            SELECT ei.id_edp, ei.numero_edp, ei.estado_edp,
                   CASE WHEN UPPER(COALESCE(ei.naturaleza_edp, 'DE_COBRO')) = 'DE_COBRO' THEN 1 ELSE 2 END AS prioridad
            FROM tedp_estado_pago_reporte epr
            JOIN tedp_estado_pago ei ON epr.id_edp = ei.id_edp
            WHERE epr.id_reporte_avance = $2 AND COALESCE(ei.estado_edp, '') != 'ANULADO'
          ) ep
          ORDER BY ep.prioridad ASC, ep.id_edp DESC
          LIMIT 1;
        `, [repExistente.id_edp || null, repExistente.id_reporte_avance]);
        if (edpCheck.rows.length > 0) {
          const numEdp = edpCheck.rows[0].numero_edp || ('#' + edpCheck.rows[0].id_edp);
          const estEdp = edpCheck.rows[0].estado_edp || 'ACTIVO';
          return res.status(409).json({
            success: false,
            error: `INMUTABILIDAD_EDP: Este reporte se encuentra liquidado en el Estado de Pago ${numEdp} (Estado: ${estEdp}) y no puede ser modificado. Para editarlo, anule el borrador del EDP en Control de Gestión.`
          });
        }
        const ajExistente = typeof repExistente.ajustes_analista === 'string'
          ? JSON.parse(repExistente.ajustes_analista || '{}')
          : (repExistente.ajustes_analista || {});
        const privEx = typeof ajExistente.privacidad_pdf === 'object' && ajExistente.privacidad_pdf !== null ? ajExistente.privacidad_pdf : {};
        const docsIncReg = Array.isArray(privEx.docs_incluidos_pdf) ? privEx.docs_incluidos_pdf.map(Number).filter(Boolean) : [];
        if (idDocFinal && !docsIncReg.includes(Number(idDocFinal))) docsIncReg.push(Number(idDocFinal));
        const ajConsolidado = {
          ...ajExistente,
          ...ajustesAnalista,
          origen_anterior: ajExistente.origen || 'TERRENO',
          regularizado_manual: true,
          evidencia_fisica_adjunta: tieneDoc || ajExistente.evidencia_fisica_adjunta || false,
          id_doc_evidencia: idDocFinal || ajExistente.id_doc_evidencia || null,
          privacidad_pdf: {
            incluir_foto_inicio: privEx.incluir_foto_inicio === true,
            incluir_foto_termino: privEx.incluir_foto_termino === true,
            docs_incluidos_pdf: docsIncReg
          },
          documentos_dia: [
            ...(Array.isArray(ajExistente.documentos_dia) ? ajExistente.documentos_dia : []),
            ...(idDocFinal ? [{ id_doc: idDocFinal, fecha: new Date().toISOString(), tipo: 'RESPALDO_FISICO' }] : [])
          ]
        };

        const updSql = `
          UPDATE tedp_reporte_avance SET
            id_equipo = COALESCE($1, id_equipo),
            id_user_operador = CASE WHEN $29::boolean THEN NULL ELSE COALESCE($2, id_user_operador) END,
            id_user_rigger = COALESCE($3, id_user_rigger),
            horas_operadas = CASE WHEN $4 > 0 THEN $4 ELSE horas_operadas END,
            horas_facturables = CASE WHEN $20 = 'VALOR_FIJO' THEN 0 WHEN $5 > 0 THEN $5 ELSE horas_facturables END,
            horas_sobretiempo = CASE WHEN $20 = 'VALOR_FIJO' THEN 0 WHEN $6 >= 0 THEN $6 ELSE horas_sobretiempo END,
            horas_colacion = COALESCE($7, horas_colacion),
            horometro_inicio = COALESCE($8, horometro_inicio),
            horometro_termino = COALESCE($9, horometro_termino),
            odometro_inicio = COALESCE($10, odometro_inicio),
            odometro_termino = COALESCE($11, odometro_termino),
            horometro_superestructura_ini = COALESCE($22, horometro_superestructura_ini),
            horometro_superestructura_fin = COALESCE($23, horometro_superestructura_fin),
            folio_fisico = CASE WHEN $24::boolean THEN $25 ELSE folio_fisico END,
            fecha_reporte = COALESCE($26::date, fecha_reporte),
            fecha_inicio_servicio = COALESCE($27::timestamptz, fecha_inicio_servicio),
            fecha_termino_servicio = COALESCE($28::timestamptz, fecha_termino_servicio),
            cliente_nombre = COALESCE($12, cliente_nombre),
            cliente_cargo = COALESCE($13, cliente_cargo),
            observacion_trabajo = COALESCE($14, observacion_trabajo),
            estado_reporte = CASE WHEN estado_reporte = 'VALIDADO_ANALISTA' THEN 'VALIDADO_ANALISTA' ELSE $15 END,
            estado_jornada = COALESCE($16, estado_jornada),
            ajustes_analista = $17,
            fecha_validacion = COALESCE(fecha_validacion, $18),
            horas_minimas = COALESCE($19, horas_minimas),
            unidad_cobro = COALESCE($20, unidad_cobro),
            id_doc_pdf = NULL
          WHERE id_reporte_avance = $21
          RETURNING *;
        `;
        const updRes = await db.query(updSql, [
          finalEqId,
          finalOpId,
          finalRiggerId,
          operadas,
          facturables,
          sobretiempo,
          colac,
          parseNumNullable(horometro_inicio),
          tieneTerminoReal ? parseNumNullable(horometro_termino) : null,
          parseNumNullable(odometro_inicio),
          tieneTerminoReal ? parseNumNullable(odometro_termino) : null,
          cliente_nombre || null,
          cliente_cargo || null,
          observacion_trabajo || null,
          estadoReporte,
          estadoJornada,
          JSON.stringify(ajConsolidado),
          tieneDoc ? new Date().toISOString() : null,
          minimas,
          unidadRegularizacion,
          repExistente.id_reporte_avance,
          horoSuperIniReg,
          tieneTerminoReal ? horoSuperFinReg : null,
          folioNormReg.provided,
          folioNormReg.value,
          fecha_reporte || null,
          tsIni || null,
          tsFin || null,
          esSinOperadorExplicito
        ]);

        await reenumerarCronologicoProyectoEquipo(db, {
          id_proyecto,
          id_equipo: finalEqId,
          codi_proyecto: proyecto.codi_proyecto
        });
        const updFinalRes = await db.query(
          'SELECT * FROM tedp_reporte_avance WHERE id_reporte_avance = $1',
          [repExistente.id_reporte_avance]
        );
        const updFinalRow = updFinalRes.rows[0] || updRes.rows[0];
        const folioUpd = construirFolioReportCanonico(proyecto.codi_proyecto, id_proyecto, updFinalRow.dia_correlativo);
        return res.status(200).json({
          success: true,
          action: 'UPDATED',
          folio_report: folioUpd,
          message: `Día ${updFinalRow.dia_correlativo} regularizado exitosamente sobre reporte existente #${repExistente.id_reporte_avance}`,
          data: { ...updFinalRow, folio_report: folioUpd }
        });
      }

      const insSql = `
        INSERT INTO tedp_reporte_avance (
          id_proyecto,
          id_equipo,
          id_user_operador,
          id_user_rigger,
          dia_correlativo,
          fecha_reporte,
          unidad_cobro,
          fecha_inicio_servicio,
          fecha_termino_servicio,
          horas_operadas,
          horas_facturables,
          horas_sobretiempo,
          horas_colacion,
          horas_minimas,
          horometro_inicio,
          horometro_termino,
          odometro_inicio,
          odometro_termino,
          horometro_superestructura_ini,
          horometro_superestructura_fin,
          folio_fisico,
          cliente_nombre,
          cliente_cargo,
          observacion_trabajo,
          token_report,
          estado_reporte,
          estado_jornada,
          id_doc_pdf,
          ajustes_analista,
          fecha_registro,
          fecha_validacion
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $28, $29, $30, $19, $20, $21, $22, $23, $24, $25, $26, CURRENT_TIMESTAMP, $27
        ) RETURNING *;
      `;

      const result = await db.query(insSql, [
        id_proyecto,
        finalEqId,
        finalOpId,
        finalRiggerId,
        diaCorr,
        fecha_reporte,
        unidadRegularizacion,
        tsIni,
        tsFin,
        operadas,
        facturables,
        sobretiempo,
        colac,
        minimas,
        parseNumNullable(horometro_inicio),
        tieneTerminoReal ? parseNumNullable(horometro_termino) : null,
        parseNumNullable(odometro_inicio),
        tieneTerminoReal ? parseNumNullable(odometro_termino) : null,
        cliente_nombre || 'Cliente Mandante',
        cliente_cargo || 'Supervisor Faena',
        observacion_trabajo || (!tieneTerminoReal ? 'Inicio de jornada registrado por Control de Gestión' : 'Reporte regularizado físicamente'),
        tokenReport,
        estadoReporte,
        estadoJornada,
        idDocFinal,
        JSON.stringify(ajustesAnalista),
        tieneDoc ? new Date().toISOString() : null,
        horoSuperIniReg,
        tieneTerminoReal ? horoSuperFinReg : null,
        folioNormReg.value
      ]);

      await reenumerarCronologicoProyectoEquipo(db, {
        id_proyecto,
        id_equipo: finalEqId,
        codi_proyecto: proyecto.codi_proyecto
      });
      const insFinalRes = await db.query(
        'SELECT * FROM tedp_reporte_avance WHERE id_reporte_avance = $1',
        [result.rows[0].id_reporte_avance]
      );
      const insFinalRow = insFinalRes.rows[0] || result.rows[0];
      const folioIns = construirFolioReportCanonico(proyecto.codi_proyecto, id_proyecto, insFinalRow.dia_correlativo);
      res.status(201).json({
        success: true,
        folio_report: folioIns,
        message: 'Reporte diario regularizado exitosamente',
        data: { ...insFinalRow, folio_report: folioIns }
      });
    } catch (err) {
      console.error('[Regularizar Reporte Manual] Error:', err);
      res.status(500).json({ success: false, error: err.message });
    }
  },

  /**
   * 16. Rectificación Retroactiva de Operador y Rigger desde Asignación de Recursos (SPEC-077 / REQ-1043)
   * POST /api/operaciones/report/proyecto/:id_proyecto/rectificar-tripulacion
   */
  async rectificarTripulacionProyecto(req, res) {
    try {
      const { id_proyecto } = req.params;
      const {
        id_equipo,
        id_user_operador_nuevo,
        id_user_rigger_nuevo,
        Alcance,
        fecha_desde,
        fecha_hasta,
        id_user_autor,
        motivo_rectificacion
      } = req.body;

      if (!id_proyecto || (!id_user_operador_nuevo && id_user_rigger_nuevo === undefined)) {
        return res.status(400).json({ success: false, error: 'Se requiere id_proyecto y al menos un operador o rigger a rectificar.' });
      }

      let opInfo = null;
      if (id_user_operador_nuevo) {
        const uRes = await db.query(`SELECT id_user, name_frst, apellido_pat, apellido_mat, activo FROM tsec_users WHERE id_user = $1`, [id_user_operador_nuevo]);
        if (uRes.rows.length > 0) {
          if (uRes.rows[0].activo === false) {
            return res.status(400).json({ success: false, error: 'El operador seleccionado se encuentra INACTIVO y no puede ser asignado.' });
          }
          opInfo = {
            id_user: uRes.rows[0].id_user,
            user_name: uRes.rows[0].name_frst,
            user_lastname: uRes.rows[0].apellido_pat,
            user_lastname_mat: uRes.rows[0].apellido_mat
          };
        }
      }
      let rigInfo = null;
      if (id_user_rigger_nuevo) {
        const rRes = await db.query(`SELECT id_user, name_frst, apellido_pat, apellido_mat, activo FROM tsec_users WHERE id_user = $1`, [id_user_rigger_nuevo]);
        if (rRes.rows.length > 0) {
          if (rRes.rows[0].activo === false) {
            return res.status(400).json({ success: false, error: 'El rigger seleccionado se encuentra INACTIVO y no puede ser asignado.' });
          }
          rigInfo = {
            id_user: rRes.rows[0].id_user,
            user_name: rRes.rows[0].name_frst,
            user_lastname: rRes.rows[0].apellido_pat,
            user_lastname_mat: rRes.rows[0].apellido_mat
          };
        }
      }

      const params = [id_proyecto];
      let whereClause = `ra.id_proyecto = $1`;
      if (id_equipo) {
        params.push(id_equipo);
        whereClause += ` AND ra.id_equipo = $${params.length}`;
      }
      if (Alcance === 'RANGO_FECHAS' && fecha_desde && fecha_hasta) {
        params.push(fecha_desde, fecha_hasta);
        whereClause += ` AND ra.fecha_reporte::date BETWEEN $${params.length - 1}::date AND $${params.length}::date`;
      } else if (Alcance === 'PENDIENTES') {
        whereClause += ` AND ra.estado_reporte != 'VALIDADO_ANALISTA'`;
      }

      const repsRes = await db.query(`
        SELECT ra.*,
               eq.codigo_interno, eq.patente, eq.marca, eq.modelo, eq.capacidad_maxima AS capacidad_ton,
               u.name_frst as op_nombre, u.apellido_pat as op_apellido, u.apellido_mat as op_apellido_mat, u.email as op_email,
               ur.name_frst as rig_nombre, ur.apellido_pat as rig_apellido, ur.apellido_mat as rig_apellido_mat,
               val.name_frst as val_nombre, val.apellido_pat as val_apellido, val.email as val_email,
               p.nombre_proyecto, p.codi_proyecto as codigo_proyecto, p.json_field as pry_json,
               cli.razon_social as cliente_razon_social, cli.rut_empresa as cliente_rut
        FROM tedp_reporte_avance ra
        LEFT JOIN tequ_equipo eq ON ra.id_equipo = eq.id_equipo
        LEFT JOIN tsec_users u ON ra.id_user_operador = u.id_user
        LEFT JOIN tsec_users ur ON ra.id_user_rigger = ur.id_user
        LEFT JOIN tsec_users val ON ra.id_user_validador = val.id_user
        LEFT JOIN tpry_proyecto p ON ra.id_proyecto = p.id_proyecto
        LEFT JOIN tpar_empresas cli ON p.id_empresa_cliente = cli.id_empresa
        WHERE ${whereClause}
        ORDER BY ra.fecha_reporte ASC, ra.id_reporte_avance ASC
      `, params);

      let reportesActualizados = 0;
      let pdfsRegenerados = 0;

      for (const rep of repsRes.rows) {
        const finalOpId = id_user_operador_nuevo ? Number(id_user_operador_nuevo) : rep.id_user_operador;
        const finalRigId = id_user_rigger_nuevo !== undefined ? (id_user_rigger_nuevo ? Number(id_user_rigger_nuevo) : null) : rep.id_user_rigger;

        const prevAjustes = typeof rep.ajustes_analista === 'object' && rep.ajustes_analista !== null ? rep.ajustes_analista : {};
        const prevOriginales = prevAjustes.valores_originales || {
          id_user_operador: rep.id_user_operador,
          operador_nombre: `${rep.op_nombre || ''} ${rep.op_apellido || ''}`.trim() || null,
          id_user_rigger: rep.id_user_rigger || null,
          rigger_nombre: rep.rig_nombre ? `${rep.rig_nombre || ''} ${rep.rig_apellido || ''}`.trim() : null
        };

        const nuevoOpNombre = opInfo ? opInfo.user_name : rep.op_nombre;
        const nuevoOpApellido = opInfo ? opInfo.user_lastname : rep.op_apellido;
        const nuevoOpApellidoMat = opInfo ? opInfo.user_lastname_mat : rep.op_apellido_mat;
        const nuevoRigNombre = id_user_rigger_nuevo !== undefined ? (rigInfo ? rigInfo.user_name : null) : rep.rig_nombre;
        const nuevoRigApellido = id_user_rigger_nuevo !== undefined ? (rigInfo ? rigInfo.user_lastname : null) : rep.rig_apellido;
        const nuevoRigApellidoMat = id_user_rigger_nuevo !== undefined ? (rigInfo ? rigInfo.user_lastname_mat : null) : rep.rig_apellido_mat;

        const nuevoAjustes = {
          ...prevAjustes,
          fecha_rectificacion_tripulacion: new Date().toISOString(),
          id_user_rectificador: id_user_autor || null,
          motivo_rectificacion_tripulacion: motivo_rectificacion || 'Rectificación de Operador/Rigger desde Asignación de Recursos OT',
          valores_originales: {
            ...prevOriginales,
            id_user_operador: prevOriginales.id_user_operador ?? rep.id_user_operador,
            operador_nombre: prevOriginales.operador_nombre ?? (formatearNombreUsuario3Partes(rep.op_nombre, rep.op_apellido, rep.op_apellido_mat, '') || null),
            id_user_rigger: prevOriginales.id_user_rigger !== undefined ? prevOriginales.id_user_rigger : (rep.id_user_rigger || null),
            rigger_nombre: prevOriginales.rigger_nombre !== undefined ? prevOriginales.rigger_nombre : (rep.rig_nombre ? (formatearNombreUsuario3Partes(rep.rig_nombre, rep.rig_apellido, rep.rig_apellido_mat, '') || null) : null)
          },
          valores_ajustados: {
            ...(prevAjustes.valores_ajustados || {}),
            id_user_operador: finalOpId,
            operador_nombre: formatearNombreUsuario3Partes(nuevoOpNombre, nuevoOpApellido, nuevoOpApellidoMat, '') || null,
            id_user_rigger: finalRigId,
            rigger_nombre: nuevoRigNombre ? (formatearNombreUsuario3Partes(nuevoRigNombre, nuevoRigApellido, nuevoRigApellidoMat, '') || null) : null
          }
        };

        let idDocPdf = rep.id_doc_pdf;
        if (rep.estado_reporte === 'VALIDADO_ANALISTA') {
          try {
            const pryJson = rep.pry_json || {};
            const comV1 = pryJson.comercial_v1 || {};
            const pdfData = {
              ...rep,
              id_user_operador: finalOpId,
              id_user_rigger: finalRigId,
              op_nombre: nuevoOpNombre,
              op_apellido: nuevoOpApellido,
              rig_nombre: nuevoRigNombre,
              rig_apellido: nuevoRigApellido,
              ajustes_analista: nuevoAjustes,
              id_user_validador_interno: rep.id_user_validador_interno || id_user_autor,
              val_nombre: rep.val_nombre || 'Control Gestión',
              val_apellido: rep.val_apellido || 'GSP',
              val_email: rep.val_email || '',
              fecha_validacion_interna: rep.fecha_validacion_interna || new Date().toISOString(),
              comercial_faena: comV1.faena || pryJson.direccion_faena || rep.nombre_proyecto,
              comercial_Modalidad: comV1.Modalidad_tarifa || 'Por Hora'
            };

            const pdfGen = await generarPdfReportDiario(pdfData);
            if (pdfGen && pdfGen.filePath) {
              const docRes = await db.query(`
                INSERT INTO tdoc_documento (
                  nombre_archivo, ruta_almacenamiento, mime_type, tamano_bytes,
                  id_user_creador, origen_cargado
                ) VALUES ($1, $2, 'application/pdf', $3, $4, 'SISTEMA_FES')
                RETURNING id_documento
              `, [pdfGen.fileName, pdfGen.filePath, pdfGen.sizeBytes, id_user_autor || rep.id_user_validador_interno || 1]);
              idDocPdf = docRes.rows[0].id_documento;
              pdfsRegenerados++;

              await db.query(`
                INSERT INTO trel_documento (id_documento, tabla_rel, id_registro_rel, tipo_relacion)
                VALUES ($1, 'tpry_proyecto', $2, 'REPORT_DIARIO_FIRMADO')
              `, [idDocPdf, rep.id_proyecto]);
            }
          } catch (pdfErr) {
            console.error('[Rectificar Tripulación] Error regenerando PDF reporte', rep.id_reporte_avance, pdfErr);
          }
        }

        await db.query(`
          UPDATE tedp_reporte_avance
          SET id_user_operador = $1,
              id_user_rigger = $2,
              ajustes_analista = $3::jsonb,
              id_doc_pdf = $4
          WHERE id_reporte_avance = $5
        `, [finalOpId, finalRigId, JSON.stringify(nuevoAjustes), idDocPdf, rep.id_reporte_avance]);

        reportesActualizados++;
      }

      // Sincronizar también desplazamientos si se rectificó el operador
      let despachosActualizados = 0;
      if (id_user_operador_nuevo) {
        try {
          const despParams = [id_user_operador_nuevo, id_proyecto];
          let despWhere = `id_proyecto = $2`;
          if (id_equipo) {
            despParams.push(id_equipo);
            despWhere += ` AND id_equipo = $3`;
          }
          const despRes = await db.query(`
            UPDATE tequ_log_desplazamiento
            SET id_user_chofer = $1
            WHERE ${despWhere}
          `, despParams);
          despachosActualizados = despRes.rowCount || 0;
        } catch (_) {}
      }

      return res.json({
        success: true,
        message: `Tripulación rectificada en ${reportesActualizados} reporte(s) (${pdfsRegenerados} PDFs regenerados) y ${despachosActualizados} registro(s) de despacho.`,
        data: {
          reportes_actualizados: reportesActualizados,
          pdfs_regenerados: pdfsRegenerados,
          despachos_actualizados: despachosActualizados
        }
      });
    } catch (err) {
      console.error('[rectificarTripulacionProyecto] Error:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
  },

  // [SPEC-098 / REQ-1198] Streaming de PDF con Auto-Reparación y Soporte ?excluir_anexos=true|false
  async obtenerPdfReportDiario(req, res) {
    try {
      const { id } = req.params;
      const excluirAnexos = req.query?.excluir_anexos !== undefined
        ? (String(req.query.excluir_anexos).toLowerCase() !== 'false' && String(req.query.excluir_anexos) !== '0')
        : false;

      const repRes = await db.query('SELECT * FROM tedp_reporte_avance WHERE id_reporte_avance = $1', [id]);
      if (repRes.rows.length === 0) {
        return res.status(404).send('Reporte diario no encontrado');
      }
      const rep = repRes.rows[0];

      // Si ya tiene PDF oficial compilado (y no se pidió regenerar limpio con excluir_anexos=true), servirlo directamente
      const idEvidenciaBruta = rep.ajustes_analista?.id_doc_evidencia || null;
      if (!excluirAnexos && rep.id_doc_pdf && Number(rep.id_doc_pdf) !== Number(idEvidenciaBruta)) {
        req.params.id = rep.id_doc_pdf;
        const archivoController = require('./archivoController');
        return archivoController.verArchivoById(req, res);
      }

      // Compilar al vuelo (con o sin anexos según ?excluir_anexos)
      const proyRes = await db.query(
        `SELECT p.id_proyecto, p.codi_proyecto, p.nombre_proyecto, p.json_field,
                COALESCE(clt.name_empresa, clt.razon_social, p.json_field->'crm_v1'->'cliente'->>'razon_social', 'CLIENTE MANDANTE') AS cliente_nombre,
                COALESCE(clt.rut_empresa, p.json_field->'crm_v1'->'cliente'->>'rut', 'S/R') AS cliente_rut,
                COALESCE(p.json_field->>'obra_nombre', p.json_field->'crm_v1'->>'obra_nombre', p.json_field->'ejecucion_v1'->'cliente'->>'obra', p.nombre_proyecto) AS obra_nombre,
                COALESCE(p.json_field->>'obra_direccion', p.json_field->'crm_v1'->>'obra_direccion', p.json_field->'ejecucion_v1'->'cliente'->>'direccion_faena', 'Faena en Terreno') AS obra_direccion
         FROM tpry_proyecto p
         LEFT JOIN tpar_empresas clt ON clt.id_empresa = p.id_empresa_cliente
         WHERE p.id_proyecto = $1`,
        [rep.id_proyecto]
      );
      const proyRow = proyRes.rows[0] || {};
      const eqRes = await db.query('SELECT patente, modelo FROM tequ_equipo WHERE id_equipo = $1', [rep.id_equipo]);
      const opRes = await db.query('SELECT name_frst, apellido_pat FROM tsec_users WHERE id_user = $1', [rep.id_user_operador]);
      const rigRes = rep.id_user_rigger ? await db.query('SELECT name_frst, apellido_pat FROM tsec_users WHERE id_user = $1', [rep.id_user_rigger]) : { rows: [] };
      const valRes = rep.id_user_validador ? await db.query('SELECT name_frst, apellido_pat, rut FROM tsec_users WHERE id_user = $1', [rep.id_user_validador]) : { rows: [] };
      const valUser = valRes.rows[0] || (rep.estado_reporte === 'VALIDADO_ANALISTA' ? { name_frst: rep.validador_nombre || 'Analista PMO', apellido_pat: '' } : null);

      const pdfBuffer = await generarPdfReportDiario({
        report: {
          ...rep,
          equipo_patente: eqRes.rows[0]?.patente || 'S/P',
          equipo_modelo: eqRes.rows[0]?.modelo || 'Grúa',
          op_nombre: opRes.rows[0]?.name_frst || '',
          op_apellido: opRes.rows[0]?.apellido_pat || '',
          rig_nombre: rigRes.rows[0]?.name_frst || null,
          rig_apellido: rigRes.rows[0]?.apellido_pat || null
        },
        proyecto: {
          codi_proyecto: proyRow.codi_proyecto || `OT-${rep.id_proyecto}`,
          cliente_nombre: proyRow.cliente_nombre,
          cliente_rut: proyRow.cliente_rut,
          obra_nombre: proyRow.obra_nombre,
          obra_direccion: proyRow.obra_direccion
        },
        validador: valUser,
        codigoFes: rep.codigo_validacion_fes || null,
        excluirAnexos
      });

      // Auto-reparar en base de datos solo cuando se compila el PDF completo estándar (sin excluir_anexos)
      if (!excluirAnexos) {
        try {
          const path_relativo = buildStoragePath('GSP', 'reports');
          const targetDir = path.join(STORAGE_ROOT, path_relativo);
          if (!fs.existsSync(targetDir)) fs.mkdirSync(targetDir, { recursive: true });
          const fileName = `Report_Diario_OT_${proyRow.codi_proyecto || rep.id_proyecto}_D${rep.dia_correlativo || 1}_${Date.now()}.pdf`;
          const filePath = path.join(targetDir, fileName);
          fs.writeFileSync(filePath, pdfBuffer);

          const archivoM = new archivoModel();
          const docFile = await archivoM.insertarTfmgFile(
            'REPORT_DIARIO',
            'application/pdf',
            `Report_Diario_OT_${proyRow.codi_proyecto || rep.id_proyecto}_D${rep.dia_correlativo || 1}.pdf`,
            fileName,
            path_relativo,
            rep.id_user_operador || 1,
            'A'
          );
          if (docFile?.id_doc) {
            await db.query('UPDATE tedp_reporte_avance SET id_doc_pdf = $1 WHERE id_reporte_avance = $2', [docFile.id_doc, id]);
          }
        } catch (saveErr) {
          console.warn('[SPEC-098] Auto-reparación storage warning:', saveErr.message);
        }
      }

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `inline; filename="Report_Diario_${proyRow.codi_proyecto || rep.id_proyecto}_D${rep.dia_correlativo || 1}.pdf"`);
      return res.send(pdfBuffer);
    } catch (err) {
      console.error('Error al obtener/compilar PDF dinámico de report:', err);
      res.status(500).send('Error generando PDF: ' + err.message);
    }
  },

  // 17. Iniciar Retorno Autónomo Idempotente desde PWA (sin exigir cierre ni firma del report)
  async iniciarRetornoAutonomo(req, res) {
    try {
      let { id_proyecto, id_equipo, id_user_chofer } = req.body || {};
      if (!id_proyecto) {
        return res.status(400).json({ success: false, error: 'id_proyecto es requerido' });
      }

      id_user_chofer = id_user_chofer || req.user?.id_user || null;

      if (!id_equipo) {
        try {
          const eqRes = await db.query(
            `SELECT id_equipo FROM tpry_rel_equipo
             WHERE id_proyecto = $1 AND COALESCE(estado_real, 'PROGRAMADO') NOT IN ('CANCELADO', 'REEMPLAZADO')
             ORDER BY id_rel_equipo ASC LIMIT 1`,
            [id_proyecto]
          );
          id_equipo = eqRes.rows[0]?.id_equipo || null;
        } catch (_) {}
        if (!id_equipo) {
          const despEq = await db.query(
            `SELECT id_equipo FROM tequ_log_desplazamiento WHERE id_proyecto = $1 AND id_equipo IS NOT NULL ORDER BY id_log_desplazamiento DESC LIMIT 1`,
            [id_proyecto]
          ).catch(() => ({ rows: [] }));
          id_equipo = despEq.rows[0]?.id_equipo || null;
        }
      }

      if (!id_user_chofer) {
        try {
          const perRes = await db.query(
            `SELECT id_user FROM tpry_rel_persona
             WHERE id_proyecto = $1
               AND COALESCE(estado_real, 'PROGRAMADO') NOT IN ('CANCELADO', 'REEMPLAZADO')
               AND (UPPER(rol_asignado) LIKE '%OPERADOR%' OR UPPER(rol_asignado) LIKE '%CHOFER%' OR UPPER(rol_asignado) LIKE '%CONDUCTOR%')
             ORDER BY id_rel_persona DESC LIMIT 1`,
            [id_proyecto]
          );
          id_user_chofer = perRes.rows[0]?.id_user || null;
        } catch (_) {}
        if (!id_user_chofer) {
          const despUs = await db.query(
            `SELECT id_user_chofer FROM tequ_log_desplazamiento WHERE id_proyecto = $1 AND id_user_chofer IS NOT NULL ORDER BY id_log_desplazamiento DESC LIMIT 1`,
            [id_proyecto]
          ).catch(() => ({ rows: [] }));
          id_user_chofer = despUs.rows[0]?.id_user_chofer || null;
        }
      }

      const existingRes = await db.query(
        `SELECT * FROM tequ_log_desplazamiento
         WHERE id_proyecto = $1
           AND ($2::int IS NULL OR id_equipo = $2::int)
           AND tipo_trayecto = 'RETORNO'
           AND COALESCE(estado_trayecto, 'ASIGNADO') NOT IN ('ANULADO', 'CANCELADO', 'FINALIZADO')
         ORDER BY id_log_desplazamiento DESC
         LIMIT 1`,
        [id_proyecto, id_equipo || null]
      );

      let viaje = existingRes.rows[0] || null;
      if (!viaje) {
        viaje = await viajeModel.crearViajeRetorno({
          id_proyecto,
          id_equipo: id_equipo || null,
          id_user_chofer: id_user_chofer || null,
          patente: null
        });
      }

      return res.status(200).json({
        success: true,
        token_viaje: viaje.token_viaje,
        data: viaje
      });
    } catch (err) {
      console.error('[RetornoAutonomo] Error:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
  },

  // SPEC-142: Anulación directa de report con Firma FES obligatoria y reenumeración 1..N con candado EDP
  anularReportDiario: async (req, res) => {
    const idReporte = parseInt(req.params.id, 10);
    const motivo = String(req.body?.motivo || '').trim();
    const rawPin = req.body?.pin ? String(req.body.pin).trim() : '';
    const rawHash = String(req.body?.pass_fes || req.body?.pin_hash || req.body?.pass_hash_fes || '').trim();
    const targetUserId = Number(req.body?.id_user || req.user?.id_user || 10);
    const isoNow = new Date().toISOString();

    if (!idReporte || isNaN(idReporte)) {
      return res.status(400).json({ success: false, message: 'ID de reporte inválido' });
    }
    if (motivo.length < 5) {
      return res.status(400).json({ success: false, message: 'Debe indicar un motivo de anulación válido (mínimo 5 caracteres).' });
    }
    if (!rawPin && !rawHash) {
      return res.status(400).json({ success: false, message: 'El PIN de 4 dígitos para Firma Electrónica Simple (FES) es obligatorio para anular un report.' });
    }

    const client = await db.connect();
    try {
      await client.query('BEGIN');

      // 0. Validar usuario firmante y PIN FES (SHA-256)
      const uRes = await client.query(
        'SELECT id_user, name_frst, apellido_pat, rut, email, pass_hash_fes FROM tsec_users WHERE id_user = $1',
        [targetUserId]
      );
      if (uRes.rows.length === 0) {
        await client.query('ROLLBACK');
        return res.status(404).json({ success: false, message: 'Usuario firmante no encontrado.' });
      }
      const firmante = uRes.rows[0];
      if (!firmante.pass_hash_fes) {
        await client.query('ROLLBACK');
        return res.status(400).json({ success: false, message: 'El usuario no tiene un PIN FES enrolado en su cuenta.' });
      }
      const computedHash = /^[a-f0-9]{64}$/i.test(rawHash)
        ? rawHash.toLowerCase()
        : crypto.createHash('sha256').update((rawPin || rawHash).toLowerCase()).digest('hex');
      if (computedHash !== String(firmante.pass_hash_fes).toLowerCase()) {
        await client.query('ROLLBACK');
        return res.status(401).json({ success: false, message: 'PIN de Firma Electrónica Simple (FES) incorrecto.' });
      }

      const nombreFirmante = `${firmante.name_frst || ''} ${firmante.apellido_pat || ''}`.trim() || firmante.email || 'Control Gestión';
      const shortSig = crypto.createHash('sha256').update(`${idReporte}|${firmante.id_user}|${isoNow}|${motivo}`).digest('hex').slice(0, 8).toUpperCase();
      const codigoFes = `FES-ANUL-${idReporte}-${shortSig}`;

      // 1. Verificar existencia del report
      const repRes = await client.query(
        `SELECT id_reporte_avance, id_proyecto, id_equipo, dia_correlativo, fecha_reporte, estado_reporte, horas_operadas, id_edp
         FROM tedp_reporte_avance
         WHERE id_reporte_avance = $1
         FOR UPDATE`,
        [idReporte]
      );

      if (repRes.rows.length === 0) {
        await client.query('ROLLBACK');
        return res.status(404).json({ success: false, message: 'Reporte no encontrado' });
      }

      const rep = repRes.rows[0];

      if (rep.estado_reporte === 'ANULADO') {
        await client.query('ROLLBACK');
        return res.status(400).json({ success: false, message: 'El reporte ya se encuentra anulado' });
      }

      // 2. Validar candado contable EDP (DE_COBRO e INFORMATIVO no anulados)
      const edpCheck = await client.query(`
        SELECT ep.id_edp, ep.numero_edp, ep.estado_edp, ep.naturaleza_edp
        FROM (
          SELECT e1.id_edp, e1.numero_edp, e1.estado_edp, e1.naturaleza_edp, 1 AS prioridad
          FROM tedp_estado_pago e1
          WHERE e1.id_edp = $1 AND COALESCE(e1.estado_edp, '') != 'ANULADO'
          UNION ALL
          SELECT ei.id_edp, ei.numero_edp, ei.estado_edp, ei.naturaleza_edp,
                 CASE WHEN UPPER(COALESCE(ei.naturaleza_edp, 'DE_COBRO')) = 'DE_COBRO' THEN 1 ELSE 2 END AS prioridad
          FROM tedp_estado_pago_reporte epr
          JOIN tedp_estado_pago ei ON epr.id_edp = ei.id_edp
          WHERE epr.id_reporte_avance = $2 AND COALESCE(ei.estado_edp, '') != 'ANULADO'
        ) ep
        ORDER BY ep.prioridad ASC, ep.id_edp DESC
        LIMIT 1;
      `, [rep.id_edp || null, idReporte]);

      if (edpCheck.rows.length > 0) {
        await client.query('ROLLBACK');
        const edpBloq = edpCheck.rows[0];
        const numEdp = edpBloq.numero_edp || ('#' + edpBloq.id_edp);
        const estEdp = edpBloq.estado_edp || 'ACTIVO';
        const msg = `Inmutabilidad EDP: El reporte está vinculado al Estado de Pago ${numEdp} (Estado: ${estEdp}). No se permite anular un reporte que forme parte de un Estado de Pago activo. Anule previamente el borrador del EDP en CRM.`;
        return res.status(409).json({
          success: false,
          codigo: 'BLOQUEADO_POR_EDP',
          numero_edp: numEdp,
          estado_edp: estEdp,
          message: msg,
          error: msg
        });
      }

      // 3. Archivar con estado_reporte = 'ANULADO', estado_jornada = 'ANULADO' + auditoría forense FES en ajustes_analista.anulacion_pmo
      await client.query(`
        UPDATE tedp_reporte_avance
        SET estado_reporte = 'ANULADO',
            estado_jornada = 'ANULADO',
            dia_correlativo = NULL,
            ajustes_analista = COALESCE(ajustes_analista, '{}'::jsonb) || jsonb_build_object(
              'anulacion_pmo', jsonb_build_object(
                'anulado_por', $1::text,
                'id_user', $2::integer,
                'rut_firmante', $6::text,
                'email_firmante', $7::text,
                'fecha_anulacion', $3::text,
                'motivo', $4::text,
                'horas_operadas_previas', COALESCE(horas_operadas, 0),
                'estado_previo', estado_reporte,
                'dia_correlativo_previo', dia_correlativo,
                'fes_anulacion', jsonb_build_object(
                  'codigo_fes', $8::text,
                  'metodo', 'PIN_SHA256',
                  'fecha_firma', $3::text
                )
              )
            )
        WHERE id_reporte_avance = $5
      `, [
        nombreFirmante,
        firmante.id_user,
        isoNow,
        motivo,
        idReporte,
        firmante.rut || '',
        firmante.email || '',
        codigoFes
      ]);

      // 4. Limpiar filas huérfanas en tits_jornada_detalle si el ITS está en borrador/corrección
      await client.query(`
        DELETE FROM tits_jornada_detalle jd
        USING tits_informe_termino i
        WHERE jd.id_its = i.id_its
          AND i.id_proyecto = $1
          AND UPPER(COALESCE(i.estado_its, 'BORRADOR')) IN ('BORRADOR', 'BORRADOR_INCREMENTAL', 'EN_CORRECCION')
          AND jd.id_reporte_avance = $2
      `, [rep.id_proyecto, idReporte]);

      // Desfase temporal a valores negativos para garantizar cero colisiones con uq_tedp_proyecto_dia_equipo
      await client.query(`
        UPDATE tedp_reporte_avance
        SET dia_correlativo = -id_reporte_avance
        WHERE id_proyecto = $1
          AND COALESCE(estado_reporte, '') != 'ANULADO'
          AND (token_report IS NULL OR token_report NOT LIKE 'FLT-%')
      `, [rep.id_proyecto]);

      // 5. Reenumeración 1..N sobre los reports activos restantes de la OT
      const reenumRes = await client.query(`
        WITH renum AS (
          SELECT id_reporte_avance,
                 ROW_NUMBER() OVER (
                   PARTITION BY COALESCE(id_equipo, 0)
                   ORDER BY fecha_reporte::date ASC, id_reporte_avance ASC
                 ) AS nuevo_correlativo
          FROM tedp_reporte_avance
          WHERE id_proyecto = $1
            AND COALESCE(estado_reporte, '') != 'ANULADO'
            AND (token_report IS NULL OR token_report NOT LIKE 'FLT-%')
        )
        UPDATE tedp_reporte_avance r
        SET dia_correlativo = renum.nuevo_correlativo
        FROM renum
        WHERE r.id_reporte_avance = renum.id_reporte_avance
        RETURNING r.id_reporte_avance, r.id_equipo, r.dia_correlativo, r.fecha_reporte
      `, [rep.id_proyecto]);

      // Verificar si quedan otros reports activos en la misma fecha (ej. duplicado saneado manteniendo día laboral PMO)
      const activeSameDay = await client.query(
        `SELECT COUNT(*)::int AS cnt
         FROM tedp_reporte_avance
         WHERE id_proyecto = $1
           AND fecha_reporte::date = $2::date
           AND COALESCE(estado_reporte, '') != 'ANULADO'
           AND (token_report IS NULL OR token_report NOT LIKE 'FLT-%')`,
        [rep.id_proyecto, rep.fecha_reporte]
      );

      await client.query('COMMIT');

      return res.status(200).json({
        success: true,
        message: `Reporte #${idReporte} (Día ${rep.dia_correlativo}) anulado y certificado con FES (${codigoFes}). Correlativos reenumerados.`,
        data: {
          id_reporte_avance: idReporte,
          id_proyecto: rep.id_proyecto,
          codigo_fes: codigoFes,
          dia_aun_tiene_reports_activos: (activeSameDay.rows[0]?.cnt || 0) > 0,
          reports_reenumerados: reenumRes.rows
        }
      });
    } catch (err) {
      await client.query('ROLLBACK');
      console.error('[anularReportDiario] Error:', err);
      return res.status(500).json({ success: false, error: err.message });
    } finally {
      client.release();
    }
  }
};

reportDiarioController.esModalidadValorFijoOT = esModalidadValorFijoOT;
reportDiarioController.resolverModalidadCobroOT = resolverModalidadCobroOT;
reportDiarioController.resolverPisoMinimoContractualOT = resolverPisoMinimoContractualOT;
reportDiarioController.construirFolioReportCanonico = construirFolioReportCanonico;
reportDiarioController.ejecutarRolloverJornadasProyecto = ejecutarRolloverJornadasProyecto;
reportDiarioController.ejecutarRolloverJornadasGlobal = ejecutarRolloverJornadasGlobal;
reportDiarioController.sincronizarLiquidacionReportEnIts = sincronizarLiquidacionReportEnIts;



// 11. Bandeja PWA V2: Ventana de 4 dias (Hoy + N dias atras) con empresa holding, vigencia y CERRADO_WEB (SPEC-130 §2.1)
reportDiarioController.getServiciosVentanaPwaV2 = async function(req, res) {
    try {
      const id_user = Number(req.user?.id_user || req.query.id_user || 0);
      if (!id_user) {
        return res.status(400).json({ success: false, error: 'id_user es requerido' });
      }
      const diasAtras = Math.min(7, Math.max(1, Number(req.query.dias_atras || 3)));

      const sql = `
        SELECT DISTINCT ON (p.id_proyecto)
          p.id_proyecto,
          p.codi_proyecto,
          p.nombre_proyecto,
          p.id_empresa,
          p.id_empresa_cliente,
          p.id_proyecto_estado,
          p.fecha_plan_ini,
          p.fecha_plan_fin,
          p.token_visita,
          p.estado_solicitud_visita,
          p.json_field,
          COALESCE(emp.name_empresa, 'Grúas San Pablo') AS empresa_holding,
          COALESCE(clt.razon_social, clt.name_empresa, p.json_field->>'cliente_nombre', 'Cliente Mandante') AS cliente_nombre,
          COALESCE(clt.rut_empresa, p.json_field->'crm_v1'->'cliente'->>'rut', '') AS cliente_rut,
          COALESCE(p.json_field->>'obra_nombre', p.json_field->'crm_v1'->>'obra_nombre', p.nombre_proyecto, 'Faena') AS faena_nombre,
          COALESCE(
            p.json_field->>'obra_direccion',
            p.json_field->'crm_v1'->>'obra_direccion',
            p.json_field->'crm_v1'->'siteVisit'->>'obra_direccion',
            p.json_field->'ejecucion_v1'->'cliente'->>'direccion_faena',
            'Faena Operacional'
          ) AS obra_direccion,
          rp.rol_asignado,
          rp.fecha_plan_ini::date AS rp_ini,
          rp.fecha_plan_fin::date AS rp_fin,
          rp.id_equipo AS rp_equipo,
          u.name_frst AS op_nombre,
          u.apellido_pat AS op_apellido,
          eq.id_equipo,
          eq.patente,
          eq.marca,
          eq.modelo,
          eq.tipo_equipo,
          COALESCE(eq.odometro_acumulado, 0) AS odometro_acumulado,
          COALESCE(eq.horometro_chasis_acumulado, 0) AS horometro_chasis_acumulado,
          COALESCE(eq.horometro_grua_acumulado, 0) AS horometro_grua_acumulado
        FROM tpry_proyecto p
        JOIN tpry_rel_persona rp ON rp.id_proyecto = p.id_proyecto AND rp.id_user = $1
        LEFT JOIN tsec_users u ON u.id_user = rp.id_user
        LEFT JOIN tpar_empresas clt ON p.id_empresa_cliente = clt.id_empresa
        LEFT JOIN tpar_empresas emp ON p.id_empresa = emp.id_empresa
        LEFT JOIN tpry_rel_equipo re ON re.id_proyecto = p.id_proyecto AND re.activo = true
        LEFT JOIN tequ_equipo eq ON eq.id_equipo = COALESCE(rp.id_equipo, re.id_equipo)
        WHERE p.id_proyecto_estado IN (4, 5, 6)
          AND rp.estado_real = 'PROGRAMADO'
          AND (
            (rp.fecha_plan_ini IS NULL AND rp.fecha_plan_fin IS NULL)
            OR (
              rp.fecha_plan_ini::date <= CURRENT_DATE
              AND rp.fecha_plan_fin::date >= (CURRENT_DATE - ($2::int * INTERVAL '1 day'))::date
            )
          )
        ORDER BY p.id_proyecto DESC, re.id_rel_equipo ASC
      `;

      const { rows: rowsOperativas } = await db.query(sql, [id_user, diasAtras]);

      // Incluir tambien oportunidades en Preventa Comercial (estados 1, 2, 3) con Visita a Terreno (Template 80) asignada a este usuario (SPEC-132 §B.2)
      const sqlPreventaVisitas = `
        SELECT DISTINCT ON (p.id_proyecto)
          p.id_proyecto,
          p.codi_proyecto,
          p.nombre_proyecto,
          p.id_empresa,
          p.id_empresa_cliente,
          p.id_proyecto_estado,
          p.fecha_plan_ini,
          p.fecha_plan_fin,
          p.token_visita,
          p.estado_solicitud_visita,
          p.json_field,
          COALESCE(emp.name_empresa, 'Grúas San Pablo') AS empresa_holding,
          COALESCE(clt.razon_social, clt.name_empresa, p.json_field->>'cliente_nombre', 'Cliente Mandante') AS cliente_nombre,
          COALESCE(clt.rut_empresa, p.json_field->'crm_v1'->'cliente'->>'rut', '') AS cliente_rut,
          COALESCE(p.json_field->>'obra_nombre', p.json_field->'crm_v1'->>'obra_nombre', p.nombre_proyecto, 'Faena Preventa') AS faena_nombre,
          COALESCE(
            p.json_field->>'obra_direccion',
            p.json_field->'crm_v1'->>'obra_direccion',
            p.json_field->'crm_v1'->'siteVisit'->>'obra_direccion',
            'Faena en Evaluación Técnica'
          ) AS obra_direccion,
          'INSPECTOR VISITA TÉCNICA'::text AS rol_asignado,
          CURRENT_DATE AS rp_ini,
          CURRENT_DATE AS rp_fin,
          NULL::int AS rp_equipo,
          u.name_frst AS op_nombre,
          u.apellido_pat AS op_apellido,
          NULL::int AS id_equipo,
          'POR ASIGNAR'::text AS patente,
          ''::text AS marca,
          'Evaluación Preventa'::text AS modelo,
          'Visita Técnica'::text AS tipo_equipo,
          0::numeric AS odometro_acumulado,
          0::numeric AS horometro_chasis_acumulado,
          0::numeric AS horometro_grua_acumulado,
          true AS es_preventa_visita
        FROM tsrv_survey s
        JOIN tpry_proyecto p ON p.id_proyecto = s.id_proyecto
        LEFT JOIN tsec_users u ON u.id_user = $1
        LEFT JOIN tpar_empresas clt ON p.id_empresa_cliente = clt.id_empresa
        LEFT JOIN tpar_empresas emp ON p.id_empresa = emp.id_empresa
        WHERE s.id_template = 80
          AND COALESCE(s.estado_srv, '') <> 'CANCELADO'
          AND p.id_proyecto_estado IN (1, 2, 3)
          AND (
            s.id_user = $1
            OR (
              COALESCE(s.estado_srv, '') NOT IN ('VERIFICACION', 'APROBADO', 'TERMINADO', 'EJECUTADO')
              AND s.id_user_creacion = $1
            )
          )
        ORDER BY p.id_proyecto DESC, s.id_survey DESC
      `;
      const { rows: rowsPreventa } = await db.query(sqlPreventaVisitas, [id_user]).catch(() => ({ rows: [] }));

      const seenPry = new Set(rowsOperativas.map(r => Number(r.id_proyecto)));
      const rows = [
        ...rowsOperativas,
        ...rowsPreventa.filter(r => !seenPry.has(Number(r.id_proyecto)))
      ];
      const proyectoIds = rows.map(r => Number(r.id_proyecto));

      const reportsByPry = {};
      const viajeByPry = {};
      const viajeEstadoByPry = {};
      const cargasCountByPry = {};
      const visitaByPry = {};
      const astByPry = {};
      const actaByPry = {};
      const planIzajeByPry = {};
      const riggerByPry = {};

      if (proyectoIds.length > 0) {
        const [repRes, vRes, combRes, visRes, astRes, actaRes, planRes, rigRes] = await Promise.all([
          db.query(`
            SELECT id_reporte_avance, id_proyecto, to_char(fecha_reporte::date, 'YYYY-MM-DD') AS fecha_ymd,
                   estado_reporte, estado_jornada, ajustes_analista
            FROM tedp_reporte_avance
            WHERE id_proyecto = ANY($1)
              AND (token_report IS NULL OR token_report NOT LIKE 'FLT-%')
              AND fecha_reporte::date >= (CURRENT_DATE - ($2::int * INTERVAL '1 day'))::date
              AND fecha_reporte::date <= CURRENT_DATE
            ORDER BY id_reporte_avance DESC
          `, [proyectoIds, diasAtras]),
          db.query(`
            SELECT id_proyecto, token_viaje, tipo_trayecto, estado_trayecto,
                   fecha_salida_patio, fecha_salida_faena, fecha_llegada_faena, fecha_llegada_patio,
                   km_inicial, km_final, horometro_inicial, horometro_final, fecha_registro
            FROM tequ_log_desplazamiento
            WHERE id_proyecto = ANY($1)
            ORDER BY id_log_desplazamiento DESC
          `, [proyectoIds]).catch(() => ({ rows: [] })),
          db.query(`
            SELECT id_proyecto, COUNT(*)::int AS cnt
            FROM tedp_costos_servicio
            WHERE id_proyecto = ANY($1) AND categoria_costo = 'COMBUSTIBLE'
            GROUP BY id_proyecto
          `, [proyectoIds]).catch(() => ({ rows: [] })),
          db.query(`
            SELECT DISTINCT ON (id_proyecto) id_proyecto, id_survey, estado_srv, id_user
            FROM tsrv_survey
            WHERE id_proyecto = ANY($1) AND id_template = 80 AND COALESCE(estado_srv, '') <> 'CANCELADO'
            ORDER BY id_proyecto, CASE WHEN id_user = $2 THEN 0 ELSE 1 END, id_survey DESC
          `, [proyectoIds, id_user]).catch(() => ({ rows: [] })),
          db.query(`
            SELECT DISTINCT ON (id_proyecto) id_proyecto, id_survey, estado_srv, fecha_ejec_fin
            FROM tsrv_survey
            WHERE id_proyecto = ANY($1)
              AND id_template = 77
              AND COALESCE(estado_srv, '') <> 'CANCELADO'
              AND (
                fecha_ejec_fin::date = CURRENT_DATE
                OR fecha_plan_ini::date = CURRENT_DATE
                OR created::date = CURRENT_DATE
              )
            ORDER BY id_proyecto, id_survey DESC
          `, [proyectoIds]).catch(() => ({ rows: [] })),
          db.query(`
            SELECT DISTINCT ON (id_proyecto) id_proyecto, id_acta, folio_acta, numero_contrato, estado,
                   id_file_pdf_entrega, id_file_pdf_final, horometro_in, combustible_in
            FROM tope_acta_plataforma
            WHERE id_proyecto = ANY($1)
            ORDER BY id_proyecto, id_acta DESC
          `, [proyectoIds]).catch(() => ({ rows: [] })),
          db.query(`
            SELECT DISTINCT ON (id_proyecto) id_proyecto, id_plan_izaje, folio_plan, estado, id_file_pdf
            FROM tope_plan_izaje
            WHERE id_proyecto = ANY($1)
            ORDER BY id_proyecto, id_plan_izaje DESC
          `, [proyectoIds]).catch(() => ({ rows: [] })),
          db.query(`
            SELECT DISTINCT ON (rp.id_proyecto) rp.id_proyecto, rp.id_user,
                   TRIM(COALESCE(u.name_frst, '') || ' ' || COALESCE(u.apellido_pat, '')) AS rigger_nombre
            FROM tpry_rel_persona rp
            LEFT JOIN tsec_users u ON u.id_user = rp.id_user
            WHERE rp.id_proyecto = ANY($1) AND rp.estado_real = 'PROGRAMADO' AND rp.rol_asignado ILIKE '%RIGGER%'
            ORDER BY rp.id_proyecto, rp.id_rel_persona ASC
          `, [proyectoIds]).catch(() => ({ rows: [] }))
        ]);

        for (const r of repRes.rows) {
          const pid = Number(r.id_proyecto);
          reportsByPry[pid] = reportsByPry[pid] || {};
          if (reportsByPry[pid][r.fecha_ymd]) continue;

          const aj = r.ajustes_analista || {};
          const esWeb =
            r.estado_reporte === 'VALIDADO_ANALISTA' ||
            r.estado_reporte === 'REGULARIZADO_MANUAL' ||
            aj.origen === 'REGULARIZACION_MANUAL_PMO' ||
            Boolean(aj.regularizado_manual);

          let estado = 'ENVIADO_APP';
          if (esWeb) estado = 'CERRADO_WEB';
          else if (r.estado_reporte === 'JORNADA_EN_CURSO') estado = 'EN_CURSO';

          reportsByPry[pid][r.fecha_ymd] = {
            estado,
            origen_web: esWeb,
            id_reporte_avance: r.id_reporte_avance
          };
        }

        for (const v of vRes.rows) {
          const pid = Number(v.id_proyecto);
          if (!viajeByPry[pid] && v.token_viaje) viajeByPry[pid] = v.token_viaje;
          if (!viajeEstadoByPry[pid]) {
            viajeEstadoByPry[pid] = { ultimo_inicio: null, ultimo_termino: null };
          }
          const fIni = v.tipo_trayecto === 'RETORNO' ? v.fecha_salida_faena : v.fecha_salida_patio;
          const fFin = v.tipo_trayecto === 'RETORNO' ? v.fecha_llegada_patio : v.fecha_llegada_faena;
          if (!viajeEstadoByPry[pid].ultimo_inicio && (fIni || v.km_inicial !== null)) {
            viajeEstadoByPry[pid].ultimo_inicio = {
              tipo_trayecto: v.tipo_trayecto || 'IDA',
              fecha: fIni || v.fecha_registro,
              km_inicial: v.km_inicial !== null ? Number(v.km_inicial) : null,
              horometro_inicial: v.horometro_inicial !== null ? Number(v.horometro_inicial) : null
            };
          }
          if (!viajeEstadoByPry[pid].ultimo_termino && (fFin || ['ARRIBADO', 'LLEGADO', 'CONCLUIDO'].includes(String(v.estado_trayecto || '').toUpperCase()))) {
            viajeEstadoByPry[pid].ultimo_termino = {
              destino: v.tipo_trayecto === 'RETORNO' ? 'PATIO_GSP' : 'FAENA_CLIENTE',
              fecha: fFin || v.fecha_registro,
              km_final: v.km_final !== null ? Number(v.km_final) : null,
              horometro_final: v.horometro_final !== null ? Number(v.horometro_final) : null
            };
          }
        }

        for (const c of combRes.rows) cargasCountByPry[Number(c.id_proyecto)] = Number(c.cnt || 0);
        for (const vis of visRes.rows) visitaByPry[Number(vis.id_proyecto)] = vis;
        for (const a of astRes.rows) astByPry[Number(a.id_proyecto)] = a;
        for (const ac of actaRes.rows) actaByPry[Number(ac.id_proyecto)] = ac;
        for (const pl of planRes.rows) planIzajeByPry[Number(pl.id_proyecto)] = pl;
        for (const rg of rigRes.rows) riggerByPry[Number(rg.id_proyecto)] = rg;
      }

      // Cargar templates_seed (77 AST, 79 Patio y 80 Visita a Terreno) para disponibilidad 100% offline
      const tplRes = await db.query(
        'SELECT id_template, name_template_srv, codi_template_srv, body_seed FROM tsrv_templates WHERE id_template IN (77, 79, 80)'
      ).catch(() => ({ rows: [] }));
      const tplAst = tplRes.rows.find(t => Number(t.id_template) === 77) || null;
      const tplPatio = tplRes.rows.find(t => Number(t.id_template) === 79) || null;
      const tplVis = tplRes.rows.find(t => Number(t.id_template) === 80) || null;

      const ots = rows.map(r => {
        const jf = r.json_field || {};
        const fDesde = r.rp_ini || r.fecha_plan_ini;
        const fHasta = r.rp_fin || r.fecha_plan_fin;
        const eqId = r.id_equipo || r.rp_equipo || null;
        const eqName = [r.tipo_equipo, r.marca, r.modelo].filter(Boolean).join(' · ') || 'Equipo de Izaje';
        const opName = [r.op_nombre, r.op_apellido].filter(Boolean).join(' ').trim() || 'Operador';
        const pid = Number(r.id_proyecto);
        const repMap = reportsByPry[pid] || {};
        const activeRep = Object.values(repMap).find(x => x.estado === 'EN_CURSO');

        // 1. Visita a Terreno (solo si existe tsrv_survey tpl 80 no cancelado)
        const visitaRow = visitaByPry[pid] || null;
        const tieneVisitaTerreno = Boolean(visitaRow);
        const visitaCerrada = Boolean(
          visitaRow && ['VERIFICACION', 'APROBADO', 'TERMINADO', 'EJECUTADO'].includes(String(visitaRow.estado_srv || '').toUpperCase())
        );

        // 2. Actas de Entrega y Retiro (solo por pre-asignación real en Operaciones / tope_acta_plataforma)
        const actaRow = actaByPry[pid] || null;
        const lineasSrv = Array.isArray(jf.crm_v1?.lineas_servicio) ? jf.crm_v1.lineas_servicio : [];
        const tieneLineaRentalSinOperador = Boolean(eqId) && lineasSrv.some(l => {
          if (!l) return false;
          const desc = String(l.descripcion || l.tipo || '').toUpperCase();
          const esPlataforma = /PLATAFORMA ELEVADORA|TIJERA|ARTICULADA|ALZAHOMBRE|MANLIFT/.test(desc);
          return String(l.linea_servicio || '').toUpperCase() === 'RENTAL' || l.sin_operador === true || esPlataforma;
        });
        const esAsignacionActa = Boolean(
          jf.operaciones_v1?.requiere_acta_entrega === true ||
          jf.operaciones_v1?.requiere_acta_entrega === 'true' ||
          jf.ejecucion_v1?.acta_plataforma_360 ||
          actaRow ||
          tieneLineaRentalSinOperador
        );
        const tieneActaEntrega = esAsignacionActa;
        const actaEntregaCerrada = Boolean(
          actaRow && ['ENTREGADA', 'EMITIDA_ENTREGA', 'RECIBIDA_CONFORME', 'CERRADA_FINAL'].includes(String(actaRow.estado || '').toUpperCase())
        );
        const tieneActaRetiro = Boolean(
          esAsignacionActa && (actaEntregaCerrada || jf.operaciones_v1?.requiere_acta_retiro === true)
        );
        const actaRetiroCerrada = Boolean(
          actaRow && ['RECIBIDA_CONFORME', 'CERRADA_FINAL'].includes(String(actaRow.estado || '').toUpperCase())
        );

        // 3. AST hoy (tpl 77)
        const astRow = astByPry[pid] || null;
        const astCompletado = Boolean(
          astRow && (
            Boolean(astRow.fecha_ejec_fin) ||
            ['VERIFICACION', 'APROBADO', 'TERMINADO', 'EJECUTADO'].includes(String(astRow.estado_srv || '').toUpperCase())
          )
        );

        // 4. Plan de Izaje
        const planRow = planIzajeByPry[pid] || null;
        const planFirmado = Boolean(
          planRow && ['FIRMADO', 'APROBADO', 'EMITIDO'].includes(String(planRow.estado || '').toUpperCase())
        );

        const vEstado = viajeEstadoByPry[pid] || { ultimo_inicio: null, ultimo_termino: null };
        const rigRow = riggerByPry[pid] || null;

        return {
          id_proyecto: pid,
          codi_proyecto: r.codi_proyecto,
          id_empresa: r.id_empresa,
          id_proyecto_estado: r.id_proyecto_estado ? Number(r.id_proyecto_estado) : 5,
          es_preventa_visita: Boolean(r.es_preventa_visita),
          empresa_holding: r.empresa_holding,
          id_empresa_cliente: r.id_empresa_cliente || null,
          cliente_nombre: r.cliente_nombre,
          cliente_rut: r.cliente_rut || '',
          faena_nombre: r.faena_nombre,
          obra_direccion: r.obra_direccion,
          operador_nombre: opName,
          id_user_operador: id_user,
          id_user_rigger: rigRow ? Number(rigRow.id_user) : null,
          rigger_nombre: rigRow?.rigger_nombre || null,
          rol_operador: r.rol_asignado || 'OPERADOR',
          id_equipo: eqId,
          equipo_nombre: eqName,
          tipo_equipo: r.tipo_equipo || null,
          patente: r.patente || 'S/P',
          odometro_acumulado: Number(r.odometro_acumulado || 0),
          horometro_chasis_acumulado: Number(r.horometro_chasis_acumulado || 0),
          horometro_grua_acumulado: Number(r.horometro_grua_acumulado || 0),
          horas_minimas: resolverPisoMinimoContractualOT(jf, eqId),
          numero_contrato: actaRow?.numero_contrato || jf.ejecucion_v1?.numero_contrato || jf.crm_v1?.numero_contrato || null,
          fecha_desde: fDesde ? new Date(fDesde).toISOString().slice(0, 10) : null,
          fecha_hasta: fHasta ? new Date(fHasta).toISOString().slice(0, 10) : null,
          horario: '08:00 - 17:30 hrs',
          token_viaje: viajeByPry[pid] || null,
          viaje_estado: {
            ultimo_inicio: vEstado.ultimo_inicio,
            ultimo_termino: vEstado.ultimo_termino,
            cargas_combustible_count: cargasCountByPry[pid] || 0
          },
          id_reporte_avance_activo: activeRep ? activeRep.id_reporte_avance : null,
          tiene_visita_terreno: tieneVisitaTerreno,
          id_survey_visita: visitaRow ? Number(visitaRow.id_survey) : null,
          visita_cerrada: visitaCerrada,
          tiene_acta_entrega: tieneActaEntrega,
          acta_entrega_cerrada: actaEntregaCerrada,
          tiene_acta_retiro: tieneActaRetiro,
          acta_retiro_cerrada: actaRetiroCerrada,
          acta_resumen: actaRow ? {
            id_acta: actaRow.id_acta,
            folio_acta: actaRow.folio_acta,
            numero_contrato: actaRow.numero_contrato,
            estado: actaRow.estado,
            horometro_in: actaRow.horometro_in,
            combustible_in: actaRow.combustible_in,
            url_pdf_entrega: actaRow.id_file_pdf_entrega ? `/api/archivo/ver/${actaRow.id_file_pdf_entrega}` : null,
            url_pdf_final: actaRow.id_file_pdf_final ? `/api/archivo/ver/${actaRow.id_file_pdf_final}` : null
          } : null,
          plan_izaje_resumen: {
            firmado: planFirmado,
            folio_plan: planRow?.folio_plan || null,
            url_pdf: planRow?.id_file_pdf ? `/api/archivo/ver/${planRow.id_file_pdf}` : null
          },
          ast_hoy: {
            completado: astCompletado,
            id_survey: astRow ? Number(astRow.id_survey) : null
          },
          reports_ventana: repMap
        };
      });

      return res.json({
        success: true,
        ots,
        templates_seed: {
          ast_77: tplAst ? tplAst.body_seed : null,
          patio_79: tplPatio ? tplPatio.body_seed : null,
          visita_80: tplVis ? tplVis.body_seed : null
        }
      });
    } catch (err) {
      console.error('[PWA-V2] Error en getServiciosVentanaPwaV2:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
  };

  // 12. PWA V2: Endpoint Unificado Idempotente de Report Diario (PARCIAL_INICIO | COMPLETO_CIERRE) (SPEC-130 §2.3)
reportDiarioController.guardarReportUnificadoPwaV2 = async function(req, res) {
    try {
      const {
        client_uuid,
        modo_guardado = 'COMPLETO_CIERRE',
        id_proyecto,
        id_equipo,
        id_user_operador,
        id_user_rigger,
        fecha_reporte,
        hora_inicio,
        hora_termino,
        horas_colacion,
        horas_operadas,
        horas_standby_cliente,
        horas_standby_gsp,
        motivo_standby,
        horometro_inicio,
        horometro_termino,
        odometro_inicio,
        odometro_termino,
        id_doc_foto_inicio,
        id_doc_foto_termino,
        id_doc_foto_odometro_inicio,
        id_doc_foto_odometro_termino,
        id_doc_firma_cliente,
        foto_tablero_inicio,
        foto_tablero_termino,
        cliente_firma_canvas_base64,
        observacion_trabajo,
        notas_mecanicas_gsp,
        cliente_nombre,
        cliente_rut,
        cliente_cargo,
        contingencia_sin_firma,
        motivo_sin_firma_cliente,
        latitud_inicio_servicio,
        longitud_inicio_servicio,
        device_timestamp
      } = req.body;

      const opId = Number(id_user_operador || req.user?.id_user || 0);
      const pryId = Number(id_proyecto || 0);
      const fechaBase = String(fecha_reporte || fechaHoyChile()).split('T')[0];

      if (!pryId || !opId) {
        return res.status(400).json({ success: false, error: 'id_proyecto e id_user_operador son requeridos' });
      }

      // 1. Bloqueo duro si ya está CERRADO_WEB (retorna 200 para limpiar Outbox sin ciclar)
      const webCheckRes = await db.query(
        `SELECT id_reporte_avance, estado_reporte, ajustes_analista
         FROM tedp_reporte_avance
         WHERE id_proyecto = $1
           AND fecha_reporte::date = $2::date
           AND (token_report IS NULL OR token_report NOT LIKE 'FLT-%')
         ORDER BY id_reporte_avance DESC`,
        [pryId, fechaBase]
      );

      for (const row of webCheckRes.rows) {
        const aj = row.ajustes_analista || {};
        const esWeb =
          row.estado_reporte === 'VALIDADO_ANALISTA' ||
          row.estado_reporte === 'REGULARIZADO_MANUAL' ||
          aj.origen === 'REGULARIZACION_MANUAL_PMO' ||
          Boolean(aj.regularizado_manual);
        if (esWeb) {
          return res.status(200).json({
            success: true,
            ignored_web_closed: true,
            message: 'Report ya cerrado desde Web por Control de Gestión'
          });
        }
      }

      // 2. Upsert natural por (id_proyecto, COALESCE(id_equipo, 0), fecha_reporte::date)
      const eqId = id_equipo ? Number(id_equipo) : null;
      const existingRes = await db.query(
        `SELECT * FROM tedp_reporte_avance
         WHERE id_proyecto = $1
           AND COALESCE(id_equipo, 0) = COALESCE($2::int, 0)
           AND fecha_reporte::date = $3::date
           AND (token_report IS NULL OR token_report NOT LIKE 'FLT-%')
         ORDER BY id_reporte_avance DESC LIMIT 1`,
        [pryId, eqId, fechaBase]
      );
      const existing = existingRes.rows[0] || null;

      const cleanUuid = String(client_uuid || crypto.randomBytes(10).toString('hex')).replace(/[^a-zA-Z0-9]/g, '');
      const tokenReport = 'RPTV2-' + cleanUuid.slice(0, 18);
      const deviceTs = device_timestamp ? new Date(device_timestamp) : new Date();
      const fotoIniPath = id_doc_foto_inicio ? `/api/v1/storage/view/${Number(id_doc_foto_inicio)}` : (foto_tablero_inicio || null);
      const fotoFinPath = id_doc_foto_termino ? `/api/v1/storage/view/${Number(id_doc_foto_termino)}` : (foto_tablero_termino || null);
      const tsInicio = hora_inicio ? `${fechaBase} ${hora_inicio}:00` : `${fechaBase} 08:00:00`;

      // 3. MODO PARCIAL_INICIO (Jamás bloquea por 409 JORNADA_ANTERIOR_ABIERTA)
      if (String(modo_guardado).toUpperCase() === 'PARCIAL_INICIO') {
        if (existing && (existing.estado_jornada === 'FINALIZADA' || ['FIRMADO_CLIENTE', 'PENDIENTE_VALIDACION', 'PENDIENTE_REVISION'].includes(existing.estado_reporte))) {
          return res.status(200).json({ success: true, already_closed: true, data: existing });
        }

        if (existing) {
          const upParcial = await db.query(
            `UPDATE tedp_reporte_avance
             SET id_user_operador = $9,
                 id_user_rigger = COALESCE($10, id_user_rigger),
                 fecha_inicio_servicio = COALESCE($1::timestamptz, fecha_inicio_servicio),
                 horometro_inicio = COALESCE($2, horometro_inicio),
                 odometro_inicio = COALESCE($3, odometro_inicio),
                 id_doc_foto_inicio = COALESCE($4, id_doc_foto_inicio),
                 foto_tablero_inicio = COALESCE($5, foto_tablero_inicio),
                 id_doc_foto_odometro_inicio = COALESCE($6, id_doc_foto_odometro_inicio),
                 device_timestamp = COALESCE($7, device_timestamp)
             WHERE id_reporte_avance = $8
             RETURNING *`,
            [
              tsInicio,
              horometro_inicio ?? null,
              odometro_inicio ?? null,
              id_doc_foto_inicio ? Number(id_doc_foto_inicio) : null,
              fotoIniPath,
              id_doc_foto_odometro_inicio ? Number(id_doc_foto_odometro_inicio) : null,
              deviceTs,
              existing.id_reporte_avance,
              opId,
              id_user_rigger ? Number(id_user_rigger) : null
            ]
          );
          return res.status(200).json({ success: true, modo_guardado: 'PARCIAL_INICIO', data: upParcial.rows[0] });
        }

        const nextDiaParcialRes = await db.query(
          `SELECT COALESCE(MAX(dia_correlativo), 0) + 1 AS next_dia FROM tedp_reporte_avance WHERE id_proyecto = $1 AND COALESCE(id_equipo, 0) = COALESCE($2, 0)`,
          [pryId, eqId]
        );
        const nextDiaParcial = Number(nextDiaParcialRes.rows[0]?.next_dia || 1);

        const insParcial = await db.query(
          `INSERT INTO tedp_reporte_avance (
             id_proyecto, id_equipo, id_user_operador, id_user_rigger,
             dia_correlativo, fecha_reporte, unidad_cobro,
             fecha_inicio_servicio, horometro_inicio, odometro_inicio,
             id_doc_foto_inicio, foto_tablero_inicio, id_doc_foto_odometro_inicio,
             latitud_inicio_servicio, longitud_inicio_servicio,
             token_report, device_timestamp, estado_reporte, estado_jornada, fecha_registro
           ) VALUES (
             $1, $2, $3, $4,
             $16, $5::date, 'HRS_DIA',
             $6::timestamptz, $7, $8,
             $9, $10, $11,
             $12, $13,
             $14, $15, 'JORNADA_EN_CURSO', 'EN_CURSO', CURRENT_TIMESTAMP
           ) RETURNING *`,
          [
            pryId,
            eqId,
            opId,
            id_user_rigger ? Number(id_user_rigger) : null,
            fechaBase,
            tsInicio,
            horometro_inicio ?? null,
            odometro_inicio ?? null,
            id_doc_foto_inicio ? Number(id_doc_foto_inicio) : null,
            fotoIniPath,
            id_doc_foto_odometro_inicio ? Number(id_doc_foto_odometro_inicio) : null,
            latitud_inicio_servicio ?? null,
            longitud_inicio_servicio ?? null,
            tokenReport,
            deviceTs,
            nextDiaParcial
          ]
        );
        return res.status(200).json({ success: true, modo_guardado: 'PARCIAL_INICIO', data: insParcial.rows[0] });
      }

      // 4. MODO COMPLETO_CIERRE
      let horasMinimas = 8.0;
      try {
        const pryRes = await db.query('SELECT json_field FROM tpry_proyecto WHERE id_proyecto = $1', [pryId]);
        if (pryRes.rows.length > 0) {
          horasMinimas = resolverPisoMinimoContractualOT(pryRes.rows[0].json_field || {}, eqId);
        }
      } catch (_) {}

      const hColacion = Number(horas_colacion || 0);
      const hStandbyCliente = Number(horas_standby_cliente || 0);
      const hStandbyGsp = Number(horas_standby_gsp || 0);
      const hOperadas = horas_operadas !== undefined && horas_operadas !== null
        ? Number(horas_operadas)
        : Math.max(0, calcularDiferenciaHoras(hora_inicio || '08:00', hora_termino || '18:00') - hColacion - hStandbyGsp);

      const totalComputable = hOperadas + hStandbyCliente;
      const hSobretiempo = horasMinimas <= 0 ? 0 : Number(Math.max(0, totalComputable - horasMinimas).toFixed(1));
      const hFacturables = horasMinimas <= 0 ? Number(totalComputable.toFixed(1)) : Number(Math.max(totalComputable, horasMinimas).toFixed(1));
      const tsTermino = hora_termino ? `${fechaBase} ${hora_termino}:00` : `${fechaBase} 18:00:00`;

      const esContingencia = Boolean(contingencia_sin_firma);
      const estadoReporteFinal = esContingencia ? 'PENDIENTE_REVISION' : 'FIRMADO_CLIENTE';

      // Hidratar firma si viene id_doc_firma_cliente sin base64
      let firmaBase64Final = cliente_firma_canvas_base64 || null;
      if (!firmaBase64Final && id_doc_firma_cliente) {
        try {
          const { resolveStoragePath } = require('../config/storageConfig');
          const fRes = await db.query('SELECT path_doc, name_doc_interno, name_doc_orig FROM tfmg_file WHERE id_doc = $1', [Number(id_doc_firma_cliente)]);
          if (fRes.rows[0]) {
            const fullP = resolveStoragePath(fRes.rows[0].path_doc, fRes.rows[0].name_doc_interno || fRes.rows[0].name_doc_orig);
            if (fs.existsSync(fullP)) {
              firmaBase64Final = 'data:image/png;base64,' + fs.readFileSync(fullP).toString('base64');
            }
          }
        } catch (_) {}
      }

      const ajUpdate = esContingencia
        ? { ...(existing?.ajustes_analista || {}), contingencia_sin_firma: true, motivo_sin_firma_cliente: motivo_sin_firma_cliente || '' }
        : (existing?.ajustes_analista || {});

      let reportGuardado;
      if (existing) {
        const upFull = await db.query(
          `UPDATE tedp_reporte_avance
           SET id_user_operador = $1,
               id_user_rigger = COALESCE($2, id_user_rigger),
               fecha_inicio_servicio = COALESCE($3::timestamptz, fecha_inicio_servicio),
               fecha_termino_servicio = $4::timestamptz,
               horas_operadas = $5,
               horas_colacion = $6,
               horas_minimas = $7,
               horas_facturables = $8,
               horas_sobretiempo = $9,
               horas_standby = $10,
               horas_standby_cliente = $10,
               horas_standby_gsp = $11,
               motivo_standby = $12,
               horometro_inicio = COALESCE($13, horometro_inicio),
               horometro_termino = $14,
               odometro_inicio = COALESCE($15, odometro_inicio),
               odometro_termino = $16,
               id_doc_foto_inicio = COALESCE($17, id_doc_foto_inicio),
               id_doc_foto_termino = COALESCE($18, id_doc_foto_termino),
               id_doc_foto_odometro_inicio = COALESCE($19, id_doc_foto_odometro_inicio),
               id_doc_foto_odometro_termino = COALESCE($20, id_doc_foto_odometro_termino),
               id_doc_firma_cliente = COALESCE($21, id_doc_firma_cliente),
               foto_tablero_inicio = COALESCE($22, foto_tablero_inicio),
               foto_tablero_termino = COALESCE($23, foto_tablero_termino),
               foto_horometro = COALESCE($23, $22, foto_horometro),
               observacion_trabajo = $24,
               notas_mecanicas_gsp = $25,
               cliente_nombre = $26,
               cliente_rut = $27,
               cliente_cargo = $28,
               cliente_firma_canvas_base64 = COALESCE($29, cliente_firma_canvas_base64),
               ajustes_analista = $30::jsonb,
               fecha_transmision_termino = CURRENT_TIMESTAMP,
               device_timestamp = COALESCE($31, device_timestamp),
               estado_reporte = $32,
               estado_jornada = 'FINALIZADA'
           WHERE id_reporte_avance = $33
           RETURNING *`,
          [
            opId,
            id_user_rigger ? Number(id_user_rigger) : null,
            tsInicio,
            tsTermino,
            hOperadas,
            hColacion,
            horasMinimas,
            hFacturables,
            hSobretiempo,
            hStandbyCliente,
            hStandbyGsp,
            motivo_standby || null,
            horometro_inicio ?? null,
            horometro_termino ?? null,
            odometro_inicio ?? null,
            odometro_termino ?? null,
            id_doc_foto_inicio ? Number(id_doc_foto_inicio) : null,
            id_doc_foto_termino ? Number(id_doc_foto_termino) : null,
            id_doc_foto_odometro_inicio ? Number(id_doc_foto_odometro_inicio) : null,
            id_doc_foto_odometro_termino ? Number(id_doc_foto_odometro_termino) : null,
            id_doc_firma_cliente ? Number(id_doc_firma_cliente) : null,
            fotoIniPath,
            fotoFinPath,
            observacion_trabajo || '',
            notas_mecanicas_gsp || '',
            cliente_nombre || (esContingencia ? 'Contingencia sin firma' : 'Supervisor Mandante'),
            cliente_rut || '',
            cliente_cargo || 'Receptor en Obra',
            firmaBase64Final,
            JSON.stringify(ajUpdate),
            deviceTs,
            estadoReporteFinal,
            existing.id_reporte_avance
          ]
        );
        reportGuardado = upFull.rows[0];
      } else {
        const nextDiaFullRes = await db.query(
          `SELECT COALESCE(MAX(dia_correlativo), 0) + 1 AS next_dia FROM tedp_reporte_avance WHERE id_proyecto = $1 AND COALESCE(id_equipo, 0) = COALESCE($2, 0)`,
          [pryId, eqId]
        );
        const nextDiaFull = Number(nextDiaFullRes.rows[0]?.next_dia || 1);

        const insFull = await db.query(
          `INSERT INTO tedp_reporte_avance (
             id_proyecto, id_equipo, id_user_operador, id_user_rigger,
             dia_correlativo, fecha_reporte, unidad_cobro,
             fecha_inicio_servicio, fecha_termino_servicio,
             latitud_inicio_servicio, longitud_inicio_servicio,
             horas_operadas, horas_colacion, horas_minimas, horas_facturables, horas_sobretiempo,
             horas_standby, horas_standby_cliente, horas_standby_gsp, motivo_standby,
             horometro_inicio, horometro_termino, odometro_inicio, odometro_termino,
             id_doc_foto_inicio, id_doc_foto_termino, id_doc_foto_odometro_inicio, id_doc_foto_odometro_termino, id_doc_firma_cliente,
             foto_tablero_inicio, foto_tablero_termino, foto_horometro,
             observacion_trabajo, notas_mecanicas_gsp,
             cliente_nombre, cliente_rut, cliente_cargo, cliente_firma_canvas_base64,
             ajustes_analista, token_report, device_timestamp, fecha_transmision_termino,
             estado_reporte, estado_jornada, fecha_registro
           ) VALUES (
             $1, $2, $3, $4,
             $39, $5::date, 'HRS_DIA',
             $6::timestamptz, $7::timestamptz,
             $8, $9,
             $10, $11, $12, $13, $14,
             $15, $15, $16, $17,
             $18, $19, $20, $21,
             $22, $23, $24, $25, $26,
             $27, $28, COALESCE($28, $27),
             $29, $30,
             $31, $32, $33, $34,
             $35::jsonb, $36, $37, CURRENT_TIMESTAMP,
             $38, 'FINALIZADA', CURRENT_TIMESTAMP
           ) RETURNING *`,
          [
            pryId,
            eqId,
            opId,
            id_user_rigger ? Number(id_user_rigger) : null,
            fechaBase,
            tsInicio,
            tsTermino,
            latitud_inicio_servicio ?? null,
            longitud_inicio_servicio ?? null,
            hOperadas,
            hColacion,
            horasMinimas,
            hFacturables,
            hSobretiempo,
            hStandbyCliente,
            hStandbyGsp,
            motivo_standby || null,
            horometro_inicio ?? null,
            horometro_termino ?? null,
            odometro_inicio ?? null,
            odometro_termino ?? null,
            id_doc_foto_inicio ? Number(id_doc_foto_inicio) : null,
            id_doc_foto_termino ? Number(id_doc_foto_termino) : null,
            id_doc_foto_odometro_inicio ? Number(id_doc_foto_odometro_inicio) : null,
            id_doc_foto_odometro_termino ? Number(id_doc_foto_odometro_termino) : null,
            id_doc_firma_cliente ? Number(id_doc_firma_cliente) : null,
            fotoIniPath,
            fotoFinPath,
            observacion_trabajo || '',
            notas_mecanicas_gsp || '',
            cliente_nombre || (esContingencia ? 'Contingencia sin firma' : 'Supervisor Mandante'),
            cliente_rut || '',
            cliente_cargo || 'Receptor en Obra',
            firmaBase64Final,
            JSON.stringify(ajUpdate),
            tokenReport,
            deviceTs,
            estadoReporteFinal,
            nextDiaFull
          ]
        );
        reportGuardado = insFull.rows[0];
      }

      if (eqId && (horometro_termino || odometro_termino)) {
        try {
          await db.query(
            `UPDATE tequ_equipo
             SET horometro_grua_acumulado = GREATEST(COALESCE(horometro_grua_acumulado, 0), COALESCE($1::numeric, 0)),
                 odometro_acumulado = GREATEST(COALESCE(odometro_acumulado, 0), COALESCE($2::numeric, 0)),
                 fecha_ultima_lectura = CURRENT_TIMESTAMP,
                 fuente_ultima_lectura = 'PWA_V2_REPORT'
             WHERE id_equipo = $3`,
            [horometro_termino || 0, odometro_termino || 0, eqId]
          );
        } catch (eqErr) {
          console.warn('[PWA-V2] Aviso actualizando equipo en report unificado:', eqErr.message);
        }
      }

      return res.status(200).json({
        success: true,
        modo_guardado: 'COMPLETO_CIERRE',
        data: reportGuardado
      });
    } catch (err) {
      console.error('[PWA-V2] Error en guardarReportUnificadoPwaV2:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
  }
;


module.exports = reportDiarioController;

