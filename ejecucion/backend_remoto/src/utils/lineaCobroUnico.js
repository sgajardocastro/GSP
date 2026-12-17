/**
 * lineaCobroUnico.js
 * Módulo Canónico de Gobernanza de Líneas de Cobro Único (SPEC-128 / Rule 15)
 * Ecosistema: Grúas San Pablo (GSP) / LeanGlobal Platform
 * 
 * Regla de Oro Constitucional:
 * Toda línea de "Valor Fijo" (Suma Alzada) o "TRASLADOS" (Ida, Retorno, Ida/Vuelta)
 * es un cobro único e indivisible. La cantidad siempre es 1 y el subtotal es 1 × valorUnitario.
 * Queda terminantemente prohibido multiplicar por cantidad o particionar en mitades arbitrarias.
 */

function normalizarTextoUnidad(val) {
  return String(val || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/_/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function contienePalabraPeriodicaOHoraria(txt) {
  if (!txt) return false;
  return (
    txt.includes('DIARI') ||
    /\bDIA(S)?\b/.test(txt) ||
    txt.includes('JORNADA') ||
    txt.includes('TURNO') ||
    txt.includes('MENSUAL') ||
    /\bMES(ES)?\b/.test(txt) ||
    txt.includes('SEMAN') ||
    txt.includes('CANON') ||
    txt.includes('HORA') ||
    /\bHRS?\b/.test(txt) ||
    txt.includes('MINIMA')
  );
}

function esUnidadValorFijoDiario(u) {
  const txt = normalizarTextoUnidad(u);
  if (!txt) return false;
  if (txt.includes('HORA') || /\bHRS?\b/.test(txt) || txt.includes('MINIMA')) return false;
  if (txt.includes('MENSUAL') || /\bMES(ES)?\b/.test(txt) || txt.includes('SEMAN')) return false;
  return (
    txt.includes('DIARI') ||
    /\bDIA(S)?\b/.test(txt) ||
    txt.includes('JORNADA') ||
    txt.includes('TURNO')
  );
}

function esUnidadValorFijoMensual(u) {
  const txt = normalizarTextoUnidad(u);
  if (!txt) return false;
  if (txt.includes('HORA') || /\bHRS?\b/.test(txt) || txt.includes('MINIMA') || txt.includes('BOLSA')) return false;
  return (
    txt.includes('MENSUAL') ||
    /\bMES(ES)?\b/.test(txt) ||
    txt.includes('CANON')
  );
}

function esUnidadHoraEfectiva(u) {
  const txt = normalizarTextoUnidad(u);
  if (!txt) return false;
  return (
    txt === 'HORA EFECTIVA' ||
    txt === 'HORAS EFECTIVAS' ||
    ((txt.includes('HORA') || /\bHRS?\b/.test(txt)) && (txt.includes('EFECTIVA') || txt.includes('REAL')))
  );
}

function esUnidadCobroUnico(u) {
  const txt = normalizarTextoUnidad(u);
  if (!txt) return false;
  if (contienePalabraPeriodicaOHoraria(txt)) return false;
  return (
    txt.includes('TRASLADO') ||
    txt.includes('FLETE') ||
    txt.includes('FIJO') ||
    txt.includes('ALZADA') ||
    txt === 'GLOBAL' ||
    txt === 'GL' ||
    txt === 'SERVICIO' ||
    txt === 'HITO' ||
    txt.includes('CERRADO')
  );
}

function esUnidadNoHoraria(u) {
  const txt = normalizarTextoUnidad(u);
  if (!txt) return false;
  if (txt.includes('HORA') || /\bHRS?\b/.test(txt) || txt.includes('MINIMA') || txt.includes('BOLSA')) return false;
  return (
    esUnidadValorFijoDiario(txt) ||
    esUnidadValorFijoMensual(txt) ||
    esUnidadCobroUnico(txt) ||
    txt.includes('SEMAN')
  );
}

function isLineaCobroUnico(linea) {
  if (!linea || typeof linea !== 'object') return false;
  const unidad = normalizarTextoUnidad(linea.unidad || linea.unidad_cobro || linea.unidad_medida || linea.um || '');
  const tipo = normalizarTextoUnidad(linea.tipo || linea.categoria || '');
  const desc = normalizarTextoUnidad(linea.descripcion || linea.concepto || '');
  const subcat = normalizarTextoUnidad(linea.subcategoria || '');

  // Evaluar primero si la unidad es periódica u horaria: jamás debe caer en cobro único cantidad 1.
  if (contienePalabraPeriodicaOHoraria(unidad)) {
    return false;
  }

  const esTraslado =
    tipo === 'TRASLADOS' ||
    tipo.includes('TRASLADO') ||
    tipo.includes('FLETE') ||
    unidad.startsWith('TRASLADO') ||
    unidad.includes('FLETE') ||
    subcat.includes('FLETE') ||
    desc.includes('TRASLADO') ||
    desc.includes('FLETE');

  if (esTraslado) return true;

  if (!unidad && contienePalabraPeriodicaOHoraria(`${tipo} ${desc}`)) {
    return false;
  }

  const esFijo =
    unidad.includes('FIJO') ||
    unidad.includes('ALZADA') ||
    unidad === 'GLOBAL' ||
    unidad === 'GL' ||
    tipo.includes('FIJO') ||
    desc.includes('VALOR FIJO') ||
    desc.includes('SUMA ALZADA');

  return Boolean(esFijo);
}

function normalizarLineaCobroUnico(linea) {
  if (!linea || typeof linea !== 'object') return linea;
  if (!isLineaCobroUnico(linea)) return linea;

  const valUnitRaw = linea.valorUnitario !== undefined
    ? linea.valorUnitario
    : (linea.valor_unitario !== undefined ? linea.valor_unitario : (linea.precio_unitario ?? linea.tarifa ?? 0));
  const valUnit = Number(valUnitRaw) || 0;

  return {
    ...linea,
    cantidad: 1,
    cantidad_dias: null,
    cantidad_meses: null,
    cantidad_horas: null,
    pisoMinimo: 0,
    valorUnitario: valUnit,
    valor_unitario: valUnit,
    subtotal: valUnit,
    subtotal_calculado: valUnit
  };
}

function parseNumStrictUtil(val) {
  if (val === undefined || val === null) return null;
  if (typeof val === 'string' && val.trim() === '') return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

function calcularSubtotalLinea(linea, ctx = {}) {
  if (!linea || typeof linea !== 'object') return 0;
  const valUnitRaw = linea.valorUnitario !== undefined
    ? linea.valorUnitario
    : (linea.valor_unitario !== undefined ? linea.valor_unitario : (linea.precio_unitario ?? linea.tarifa ?? 0));
  const valUnit = Number(valUnitRaw) || 0;

  if (isLineaCobroUnico(linea)) {
    return Math.round(valUnit);
  }

  if (ctx.diasFaena === undefined && ctx.totalHorasFacturables === undefined) {
    const { calcularSubtotalNodo } = require('../services/motorValorizacionService');
    return calcularSubtotalNodo(linea);
  }

  const unidad = normalizarTextoUnidad(linea.unidad || linea.unidad_cobro || '');
  const cant = parseNumStrictUtil(linea.cantidad) ?? 1;

  if (unidad.includes('MES') || unidad.includes('MENSUAL') || unidad.includes('BOLSA')) {
    const mesesRaw = parseNumStrictUtil(linea.cantidad_meses ?? linea.periodos_mensuales ?? cant);
    const meses = Math.max(0, mesesRaw !== null ? mesesRaw : 1);
    if (!unidad.includes('HORA') && !/\bHRS?\b/.test(unidad) && !unidad.includes('MINIMA') && !unidad.includes('BOLSA')) {
      return Math.round(valUnit * meses);
    }
    const hrsMes = Math.max(0, parseNumStrictUtil(linea.cantidad_horas ?? linea.pisoMinimo ?? linea.horas_minimas) ?? 180);
    const hrs = ctx.totalHorasFacturables !== undefined && ctx.totalHorasFacturables !== null
      ? Math.max(hrsMes * meses, Number(ctx.totalHorasFacturables))
      : (hrsMes * meses);
    return Math.round(valUnit * hrs);
  }

  if (esUnidadValorFijoDiario(unidad)) {
    const diasCtx = parseNumStrictUtil(ctx.diasFaena);
    const diasLin = parseNumStrictUtil(linea.cantidad_dias ?? cant);
    const dias = Math.max(0, diasCtx !== null ? diasCtx : (diasLin !== null ? diasLin : 1));
    return Math.round(valUnit * dias);
  }

  if (esUnidadHoraEfectiva(unidad)) {
    const hrsCtx = parseNumStrictUtil(ctx.totalHorasFacturables);
    const hrsBase = Math.max(0, parseNumStrictUtil(linea.cantidad_horas ?? linea.cantidad) ?? 0);
    const hrs = hrsCtx !== null ? Math.max(0, hrsCtx) : hrsBase;
    return Math.round(valUnit * hrs);
  }

  if (unidad.includes('HORA') || /\bHRS?\b/.test(unidad) || unidad.includes('MINIMA')) {
    const dias = Math.max(1, parseNumStrictUtil(linea.cantidad_dias ?? cant) ?? 1);
    const pisoLin = parseNumStrictUtil(linea.cantidad_horas ?? linea.pisoMinimo ?? linea.horas_minimas);
    const hrsBase = Math.max(0, pisoLin !== null ? pisoLin : 8) * dias;
    const hrsCtx = parseNumStrictUtil(ctx.totalHorasFacturables);
    const hrs = hrsCtx !== null ? Math.max(0, hrsCtx) : hrsBase;
    return Math.round(valUnit * hrs);
  }

  return Math.round(valUnit * cant);
}

module.exports = {
  isLineaCobroUnico,
  normalizarLineaCobroUnico,
  calcularSubtotalLinea,
  esUnidadCobroUnico,
  esUnidadValorFijoDiario,
  esUnidadValorFijoMensual,
  esUnidadHoraEfectiva,
  esUnidadNoHoraria
};
