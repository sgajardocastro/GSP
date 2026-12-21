/**
 * motorValorizacionService.js
 * 
 * MOTOR ÚNICO Y CANÓNICO DE VALORIZACIÓN, CONCILIACIÓN Y LIQUIDACIÓN FINANCIERA E2E
 * Ecosistema: Grúas San Pablo (GSP) / LeanGlobal Platform
 * Especificación Canónica: SPEC-130 (.agents/specs/130_remediacion_relacional_y_motor_unico_valorizacion_e2e_spec.md)
 * Precedentes Constitucionales: SPEC-128, SPEC-129, Minuta de Reunión Técnica 11-Nov-2026
 * 
 * PRINCIPIO ARQUITECTÓNICO INQUEBRANTABLE:
 * Este módulo es la ÚNICA FUENTE DE VERDAD MATEMÁTICA para el cálculo de cotizaciones comerciales,
 * ordenes de trabajo, devengo operativo en terreno (ITS) y liquidación de estados de pago (EDP).
 * Queda terminantemente prohibido reimplementar fórmulas matemáticas en controladores, vistas o PDFs.
 */

'use strict';

// -----------------------------------------------------------------------------
// CONSTANTES Y DOMINIOS CANÓNICOS
// -----------------------------------------------------------------------------

const LINEAS_NEGOCIO = Object.freeze(['IZAJE', 'RENTAL', 'TRANSPORTE', 'PROFESIONAL', 'INTERNAS']);
const TIPOS_OT = Object.freeze(['OT-MANIOBRA', 'OT-RENTAL', 'OT-FLETE', 'OT-STAFF', 'OT-INTERNA']);
const ROLES_NODO = Object.freeze(['RAIZ', 'HIJO_COMERCIAL', 'APOYO_OPERATIVO', 'ACCESORIO', 'PERSONAL', 'TRASLADO', 'OTROS', 'LIQUIDACION_ACTA']);

const UNIDADES_CANON = Object.freeze({
  HORA_EFECTIVA: 'HORA_EFECTIVA',
  HRS_DIA_MIN: 'HRS_DIA_MIN',
  HRS_MES_MIN: 'HRS_MES_MIN',
  VALOR_FIJO: 'VALOR_FIJO',
  VALOR_FIJO_DIARIO: 'VALOR_FIJO_DIARIO',
  VALOR_FIJO_MENSUAL: 'VALOR_FIJO_MENSUAL',
  TRASLADO_IDA: 'TRASLADO_IDA',
  TRASLADO_VUELTA: 'TRASLADO_VUELTA',
  TRASLADO_IDA_VUELTA: 'TRASLADO_IDA_VUELTA',
  OTRO: 'OTRO'
});

const UNIDADES_CANON_LIST = Object.freeze(Object.values(UNIDADES_CANON));

const UNIDADES_NO_HORARIAS_CANON = Object.freeze([
  UNIDADES_CANON.VALOR_FIJO,
  UNIDADES_CANON.VALOR_FIJO_DIARIO,
  UNIDADES_CANON.VALOR_FIJO_MENSUAL,
  UNIDADES_CANON.TRASLADO_IDA,
  UNIDADES_CANON.TRASLADO_VUELTA,
  UNIDADES_CANON.TRASLADO_IDA_VUELTA
]);

function parseNumStrict(val) {
  if (val === undefined || val === null) return null;
  if (typeof val === 'string' && val.trim() === '') return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

// Las 10 Unidades Canónicas Limpias (SPEC-130)
const GRUPO_A_COBRO_UNICO = Object.freeze([
  'Valor Fijo',
  'Traslado Ida',
  'Traslado Vuelta',
  'Traslado Ida/Vuelta'
]);

const GRUPO_B_TIEMPO = Object.freeze([
  'Hora Efectiva',
  'Horas Diarias Minimas',
  'Horas Mes Minimas',
  'Valor Fijo Diario',
  'Valor Fijo Semanal',
  'Valor Fijo Mensual'
]);

const UNIDADES_CANONICAS = Object.freeze([...GRUPO_A_COBRO_UNICO, ...GRUPO_B_TIEMPO]);

// -----------------------------------------------------------------------------
// 1. NORMALIZACIÓN DETERMINISTA DE UNIDAD DE COBRO
// -----------------------------------------------------------------------------

function normalizarTextoUnidadCanon(u) {
  return String(u || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/_/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Normaliza cualquier texto de unidad a uno de los 10 códigos canónicos <= 20 chars (`UNIDADES_CANON`).
 * Respeta el contexto de la línea (`pisoMinimo` / `horas_minimas`) para desambiguar etiquetas legacy `'Horas'`.
 * @param {string} rawUnidad
 * @param {object} [contextoLinea]
 * @returns {string}
 */
function normalizarUnidadCanon(rawUnidad, contextoLinea = {}) {
  const ctx = (contextoLinea && typeof contextoLinea === 'object') ? contextoLinea : {};
  const pisoCtx = parseNumStrict(ctx.pisoMinimo ?? ctx.piso_minimo ?? ctx.horas_minimas ?? ctx.piso_minimo_horas);
  const exactRaw = String(rawUnidad || '').trim().toUpperCase();

  // Atajos exactos para códigos canónicos ya persistidos
  if (exactRaw === 'HORA_EFECTIVA') return UNIDADES_CANON.HORA_EFECTIVA;
  if (exactRaw === 'HRS_DIA_MIN' || exactRaw === 'HRS_DIA') return UNIDADES_CANON.HRS_DIA_MIN;
  if (exactRaw === 'HRS_MES_MIN' || exactRaw === 'HRS_MES') return UNIDADES_CANON.HRS_MES_MIN;
  if (exactRaw === 'VALOR_FIJO') return UNIDADES_CANON.VALOR_FIJO;
  if (exactRaw === 'VALOR_FIJO_DIARIO') return UNIDADES_CANON.VALOR_FIJO_DIARIO;
  if (exactRaw === 'VALOR_FIJO_MENSUAL') return UNIDADES_CANON.VALOR_FIJO_MENSUAL;
  if (exactRaw === 'TRASLADO_IDA') return UNIDADES_CANON.TRASLADO_IDA;
  if (exactRaw === 'TRASLADO_VUELTA' || exactRaw === 'TRASLADO_RETORNO') return UNIDADES_CANON.TRASLADO_VUELTA;
  if (exactRaw === 'TRASLADO_IDA_VUELTA') return UNIDADES_CANON.TRASLADO_IDA_VUELTA;
  if (exactRaw === 'OTRO') return UNIDADES_CANON.OTRO;

  const raw = normalizarTextoUnidadCanon(rawUnidad);
  if (!raw) {
    if (pisoCtx !== null && pisoCtx > 0) return UNIDADES_CANON.HRS_DIA_MIN;
    return UNIDADES_CANON.OTRO;
  }

  // 1. Traslados / Fletes
  const tieneIda = /\bIDA\b/.test(raw);
  const tieneVuelta = raw.includes('VUELTA') || raw.includes('RETORNO');
  if (raw.includes('IDA/VUELTA') || raw.includes('IDA Y VUELTA') || raw.includes('REDONDO') || (tieneIda && tieneVuelta)) {
    return UNIDADES_CANON.TRASLADO_IDA_VUELTA;
  }
  if (tieneVuelta && !tieneIda) return UNIDADES_CANON.TRASLADO_VUELTA;
  if (tieneIda && !tieneVuelta) return UNIDADES_CANON.TRASLADO_IDA;
  if (raw.startsWith('TRASLADO') || raw.startsWith('FLETE') || raw === 'VIAJE') {
    return UNIDADES_CANON.TRASLADO_IDA_VUELTA;
  }

  const tieneHora = raw.includes('HORA') || /\bHRS?\b/.test(raw) || /\b\d+H\b/.test(raw);
  const tieneMes = raw.includes('MENSUAL') || /\bMES(ES)?\b/.test(raw);
  const tieneDiario = raw.includes('DIARI') || /\bDIA(S)?\b/.test(raw) || raw.includes('JORNADA') || raw.includes('TURNO');
  const tieneMin = raw.includes('MINIMA') || raw.includes('MINIMO') || /\bMIN\b/.test(raw) || raw.includes('PISO');

  // 2. Horas Mes Mínimas (Bolsa Mensual)
  if (
    raw === 'HORAS MES MINIMAS' ||
    raw === 'HRS MES' ||
    raw === 'HRS MES MIN' ||
    raw.includes('BOLSA') ||
    (tieneHora && tieneMes)
  ) {
    return UNIDADES_CANON.HRS_MES_MIN;
  }

  // 3. Hora Efectiva (sin piso diario)
  if (
    raw === 'HORA EFECTIVA' ||
    raw === 'HORAS EFECTIVAS' ||
    (tieneHora && (raw.includes('EFECTIVA') || raw.includes('REAL')))
  ) {
    return UNIDADES_CANON.HORA_EFECTIVA;
  }

  // 4. Horas Día Mínimas
  if (
    raw === 'HORAS DIA MINIMAS' ||
    raw === 'HORAS DIARIAS MINIMAS' ||
    raw === 'HRS DIA' ||
    raw === 'HRS DIA MIN' ||
    (tieneMin && (tieneHora || tieneDiario)) ||
    (tieneHora && tieneDiario)
  ) {
    return UNIDADES_CANON.HRS_DIA_MIN;
  }

  // 5. Texto legacy ambiguo ('HORA', 'HORAS', 'HR', 'HRS', 'POR HORA')
  if (raw === 'HORA' || raw === 'HORAS' || raw === 'HR' || raw === 'HRS' || raw === 'POR HORA' || tieneHora) {
    return (pisoCtx !== null && pisoCtx > 0) ? UNIDADES_CANON.HRS_DIA_MIN : UNIDADES_CANON.HORA_EFECTIVA;
  }

  // 6. Valor Fijo Diario (evaluar ANTES de Valor Fijo genérico)
  if (
    raw === 'VALOR FIJO DIARIO' ||
    raw === 'FIJO DIARIO' ||
    raw === 'TARIFA DIARIA' ||
    raw === 'DIARIO' ||
    raw === 'POR DIA' ||
    raw === 'JORNADA' ||
    raw === 'TURNO' ||
    tieneDiario
  ) {
    return UNIDADES_CANON.VALOR_FIJO_DIARIO;
  }

  // 7. Valor Fijo Mensual (sin 'HORA'/'HRS', evaluar ANTES de Valor Fijo genérico)
  if (
    raw === 'VALOR FIJO MENSUAL' ||
    raw === 'FIJO MENSUAL' ||
    raw === 'TARIFA MENSUAL' ||
    raw === 'CANON MENSUAL' ||
    raw === 'ARRIENDO MENSUAL' ||
    raw === 'MENSUAL' ||
    tieneMes ||
    raw.includes('CANON')
  ) {
    return UNIDADES_CANON.VALOR_FIJO_MENSUAL;
  }

  // 8. Valor Fijo (solo tras descartar DIARIO y MENSUAL)
  if (
    raw.includes('VALOR FIJO') ||
    raw === 'FIJO' ||
    raw.includes('SUMA ALZADA') ||
    raw.includes('ALZADA') ||
    raw === 'GLOBAL' ||
    raw === 'GL' ||
    raw === 'SERVICIO' ||
    raw.includes('CERRADO') ||
    raw === 'HITO'
  ) {
    return UNIDADES_CANON.VALOR_FIJO;
  }

  return UNIDADES_CANON.OTRO;
}

function mapearUnidadCanonAModalidadMotor(unidadCanon) {
  switch (unidadCanon) {
    case UNIDADES_CANON.VALOR_FIJO_DIARIO: return 'VALOR_FIJO_DIARIO';
    case UNIDADES_CANON.VALOR_FIJO_MENSUAL: return 'VALOR_FIJO_MENSUAL';
    case UNIDADES_CANON.HORA_EFECTIVA: return 'HORA_EFECTIVA';
    case UNIDADES_CANON.HRS_DIA_MIN: return 'POR_HORA';
    case UNIDADES_CANON.HRS_MES_MIN: return 'MENSUAL';
    case UNIDADES_CANON.VALOR_FIJO: return 'VALOR_FIJO';
    case UNIDADES_CANON.TRASLADO_IDA:
    case UNIDADES_CANON.TRASLADO_VUELTA:
    case UNIDADES_CANON.TRASLADO_IDA_VUELTA:
      return 'FLETE';
    default:
      return 'OTRO';
  }
}

/**
 * Normaliza cualquier texto legacy o variación tipográfica a una de las 10 unidades de display canónicas.
 * @param {string} u - Cadena de texto de entrada representando la unidad.
 * @param {object} [contextoLinea] - Contexto opcional (`pisoMinimo` / `horas_minimas`) para desambiguar `'Horas'`.
 * @returns {string} Unidad canónica limpia.
 */
function normalizarUnidad(u, contextoLinea = {}) {
  if (!u || typeof u !== 'string') {
    return 'Horas Diarias Minimas';
  }

  const raw = normalizarTextoUnidadCanon(u);

  if (raw.includes('TARIFA POR KM') || raw.includes('POR KM') || raw === 'KM' || raw.includes('$/KM')) {
    return 'Tarifa por Km';
  }
  if (raw.includes('SEMAN')) {
    return 'Valor Fijo Semanal';
  }

  const canon = normalizarUnidadCanon(u, contextoLinea);
  switch (canon) {
    case UNIDADES_CANON.VALOR_FIJO: return 'Valor Fijo';
    case UNIDADES_CANON.TRASLADO_IDA: return 'Traslado Ida';
    case UNIDADES_CANON.TRASLADO_VUELTA: return 'Traslado Vuelta';
    case UNIDADES_CANON.TRASLADO_IDA_VUELTA: return 'Traslado Ida/Vuelta';
    case UNIDADES_CANON.HORA_EFECTIVA: return 'Hora Efectiva';
    case UNIDADES_CANON.HRS_DIA_MIN: return 'Horas Diarias Minimas';
    case UNIDADES_CANON.HRS_MES_MIN: return 'Horas Mes Minimas';
    case UNIDADES_CANON.VALOR_FIJO_DIARIO: return 'Valor Fijo Diario';
    case UNIDADES_CANON.VALOR_FIJO_MENSUAL: return 'Valor Fijo Mensual';
    default: return 'Horas Diarias Minimas';
  }
}

/**
 * Normaliza la línea de negocio y tipo de OT a partir de metadatos del servicio.
 * @param {object} item - Objeto descriptivo del servicio.
 * @returns {{ lineaNegocio: string, tipoOt: string }}
 */
function clasificarLineaNegocio(item = {}) {
  const mk = (lineaNegocio, tipoOt) => ({
    lineaNegocio,
    tipoOt,
    linea_negocio: lineaNegocio,
    tipo_ot: tipoOt
  });
  const linExplicita = String(item.linea_negocio || item.linea_servicio || '').trim().toUpperCase();
  if (linExplicita === 'INTERNAS' || String(item.tipo_ot || '').trim().toUpperCase() === 'OT-INTERNA') {
    return mk('INTERNAS', 'OT-INTERNA');
  }
  if (linExplicita === 'RENTAL' || item.sin_operador === true) {
    return mk('RENTAL', 'OT-RENTAL');
  }
  if (linExplicita === 'TRANSPORTE') {
    return mk('TRANSPORTE', 'OT-FLETE');
  }
  if (linExplicita === 'PROFESIONAL') {
    return mk('PROFESIONAL', 'OT-STAFF');
  }
  if (linExplicita === 'IZAJE') {
    return mk('IZAJE', 'OT-MANIOBRA');
  }

  const desc = String(item.descripcion || item.concepto || item.tipo || '').toUpperCase();
  const subcat = String(item.subcategoria || '').toUpperCase();
  const raw = `${desc} ${subcat}`;

  if (raw.includes('MOVIMIENTO INTERNO') || raw.includes('OT-INTERNA') || raw.includes('TRASLADO INTERNO')) {
    return mk('INTERNAS', 'OT-INTERNA');
  }
  if (raw.includes('TIJERA') || raw.includes('PLATAFORMA') || raw.includes('BRAZO ARTIC') || raw.includes('ALZA HOMBRE') || raw.includes('RENTAL') || raw.includes('DRY LEASE')) {
    return mk('RENTAL', 'OT-RENTAL');
  }
  if (raw.includes('CAMA BAJA') || raw.includes('RAMPLA') || raw.includes('FLETE PURO') || raw.includes('TRANSPORTE') || raw.includes('LOGISTICA DEL SUR')) {
    return mk('TRANSPORTE', 'OT-FLETE');
  }
  if (raw.includes('RIGGER') || raw.includes('SUPERVISOR') || raw.includes('APR') || raw.includes('PREVENCION') || raw.includes('PLAN DE IZAJE') || raw.includes('ESTUDIO RIGGING') || raw.includes('MEMORIA')) {
    return mk('PROFESIONAL', 'OT-STAFF');
  }

  // Default constitucional: IZAJE (Grúas telescópicas, camiones pluma, horquillas y manipuladores)
  return mk('IZAJE', 'OT-MANIOBRA');
}

/**
 * Valida deterministamente si un nodo cumple la Matriz Maestra SPEC-129 y bloquea las 9 combinaciones descartadas.
 * @param {object} nodo - Configuración de la línea de servicio.
 * @returns {{ valido: boolean, codigo?: string, motivo?: string }}
 */
function validarReglaMatrizSpec129(nodo = {}) {
  if (!nodo || typeof nodo !== 'object') {
    return { valido: false, codigo: 'NODO_INVALIDO', motivo: 'Nodo de servicio vacío o inválido.', mensaje: 'Nodo de servicio vacío o inválido.' };
  }

  const lnExplicit = String(nodo.lineaNegocio || nodo.linea_negocio || nodo.linea_servicio || '').trim().toUpperCase();
  const modExplicit = String(nodo.modalidadCobro || nodo.modalidad || '').trim().toUpperCase();
  const { lineaNegocio: lnInferred } = clasificarLineaNegocio(nodo);
  const lineaNegocio = (lnExplicit === 'SOLO_TRASLADO' || modExplicit === 'SOLO_TRASLADO')
    ? 'SOLO_TRASLADO'
    : (lnExplicit || lnInferred);

  const rawUnit = nodo.unidadCanon || nodo.unidad || nodo.unidad_cobro || nodo.modalidadCobro || '';
  const unidadDisplay = normalizarUnidad(rawUnit, nodo);
  const unidadCanon = normalizarUnidadCanon(rawUnit, nodo);
  const rol = String(nodo.rol_nodo || (nodo.id_linea_servicio_padre ? 'HIJO_COMERCIAL' : 'RAIZ')).trim().toUpperCase();
  const texto = `${nodo.subcategoria || ''} ${nodo.descripcion || ''} ${nodo.concepto || ''}`
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase();

  const fail = (codigo, msg) => ({ valido: false, codigo, motivo: msg, mensaje: msg });

  // 1.4 / 2.2 / 4.5: Valor Fijo Semanal descartado transversalmente
  if (unidadDisplay === 'Valor Fijo Semanal' || normalizarTextoUnidadCanon(rawUnit).includes('SEMAN')) {
    return fail('DESCARTADO_SEMANAL', 'Modalidad Valor Fijo Semanal descartada en SPEC-129 (1.4 / 2.2 / 4.5).');
  }

  // 3.2: Tarifa por Km descartada
  if (unidadDisplay === 'Tarifa por Km' || normalizarTextoUnidadCanon(rawUnit).includes('KM')) {
    return fail('DESCARTADO_3_2_KM', 'Modalidad Tarifa por Km descartada en SPEC-129 (3.2).');
  }

  // RENTAL: Prohibido cobrar con unidades horarias (HORA_EFECTIVA, HRS_DIA_MIN, HRS_MES_MIN)
  if (lineaNegocio === 'RENTAL' && [UNIDADES_CANON.HORA_EFECTIVA, UNIDADES_CANON.HRS_DIA_MIN, UNIDADES_CANON.HRS_MES_MIN].includes(unidadCanon)) {
    const cod = unidadCanon === UNIDADES_CANON.HRS_MES_MIN ? 'DESCARTADO_2_4' : 'RENTAL_UNIDAD_HORARIA';
    return fail(cod, `Modalidad ${unidadCanon} no permitida en RENTAL sin operador (SPEC-129); utilice Valor Fijo Diario, Valor Fijo Mensual o Valor Fijo.`);
  }

  // SOLO_TRASLADO (y raíz TRANSPORTE): Prohibido cobrar por horas o mensual
  if (
    (lineaNegocio === 'SOLO_TRASLADO' || (lineaNegocio === 'TRANSPORTE' && rol === 'RAIZ')) &&
    [UNIDADES_CANON.HORA_EFECTIVA, UNIDADES_CANON.HRS_DIA_MIN, UNIDADES_CANON.HRS_MES_MIN, UNIDADES_CANON.VALOR_FIJO_MENSUAL].includes(unidadCanon)
  ) {
    return fail('SOLO_TRASLADO_UNIDAD_INVALIDA', `Modalidad ${unidadCanon} no permitida en Solo Traslado / Flete (SPEC-129); utilice Traslado Ida, Traslado Vuelta, Traslado Ida y Vuelta o Valor Fijo.`);
  }

  // 1.6: Izaje Raíz a Valor Fijo Mensual descartado (debe usar Bolsa Mensual Flexible 1.5.M)
  if (lineaNegocio === 'IZAJE' && rol === 'RAIZ' && unidadCanon === UNIDADES_CANON.VALOR_FIJO_MENSUAL) {
    return fail('DESCARTADO_1_6', 'Valor Fijo Mensual descartado en raíz de Izaje (SPEC-129 1.6); utilice Horas Mes Mínimas (1.5.M).');
  }

  // 3.5: Sobreestadía en Transporte por Hora Efectiva descartada
  if (lineaNegocio === 'TRANSPORTE' && rol !== 'RAIZ' && unidadCanon === UNIDADES_CANON.HORA_EFECTIVA) {
    return fail('DESCARTADO_3_5', 'Sobreestadía en planta por Hora Efectiva descartada en Transporte (SPEC-129 3.5).');
  }

  // 4.3: Profesional Raíz por Horas Diarias Mínimas descartado
  if (lineaNegocio === 'PROFESIONAL' && rol === 'RAIZ' && unidadCanon === UNIDADES_CANON.HRS_DIA_MIN) {
    return fail('DESCARTADO_4_3', 'Horas Diarias Mínimas descartado en Servicios Profesionales (SPEC-129 4.3).');
  }

  // 4.7: Estudio de Rigging / Memoria de Cálculo como servicio raíz independiente descartado
  if (lineaNegocio === 'PROFESIONAL' && rol === 'RAIZ' && (texto.includes('ESTUDIO DE RIGGING') || texto.includes('ESTUDIO RIGGING') || texto.includes('MEMORIA DE CALCULO'))) {
    return fail('DESCARTADO_4_7', 'Estudio de Rigging independiente descartado como raíz (SPEC-129 4.7); utilice Accesorio 1.10.M o pestaña Otros 4.8.M.');
  }

  return { valido: true };
}

// -----------------------------------------------------------------------------
// 2. CÁLCULO PURO DE SUBTOTAL POR NODO
// -----------------------------------------------------------------------------

/**
 * Calcula el subtotal financiero neto de un nodo de servicio de manera determinista.
 * @param {object} nodo - Configuración de la línea de servicio.
 * @returns {number} Subtotal en Moneda Nacional CLP (entero redondeado).
 */
function calcularSubtotalNodo(nodo = {}) {
  if (!nodo || typeof nodo !== 'object') {
    return 0;
  }

  // Regla SPEC-129 (5.0): Movimientos internos de flota tienen valor comercial estrictamente $0.
  if (String(nodo.linea_negocio || nodo.linea_servicio || '').toUpperCase() === 'INTERNAS' ||
      String(nodo.tipo_ot || '').toUpperCase() === 'OT-INTERNA') {
    return 0;
  }

  // Regla Constitucional de Inclusión y Apoyo:
  // Si está incluido en tarifa ($0) o es apoyo interno operativo sin tarifa comercial, su subtotal comercial es $0.
  if (nodo.incluido_en_tarifa === true || nodo.incluido === true) {
    return 0;
  }
  if (nodo.es_apoyo_operativo === true && !nodo.valor_unitario && !nodo.valorUnitario) {
    return 0;
  }

  const unidad = normalizarUnidad(nodo.unidad || nodo.unidad_cobro, nodo);
  const valUnitRaw = nodo.valor_unitario !== undefined ? nodo.valor_unitario :
    (nodo.valorUnitario !== undefined ? nodo.valorUnitario :
    (nodo.precio_unitario !== undefined ? nodo.precio_unitario :
    (nodo.tarifa ?? 0)));
  const valorUnitario = Math.max(0, Number(valUnitRaw) || 0);

  // GRUPO A: Cobros Únicos (Invariante SPEC-128: cantidad = 1 fijo, piso_horas = 0)
  if (GRUPO_A_COBRO_UNICO.includes(unidad)) {
    return Math.round(valorUnitario);
  }

  // GRUPO B: Tiempo y Período
  if (unidad === 'Horas Diarias Minimas') {
    const dias = Math.max(0, parseNumStrict(nodo.cantidad_dias ?? nodo.cantidad) ?? 1);
    const pisoRaw = parseNumStrict(nodo.cantidad_horas ?? nodo.piso_minimo_horas ?? nodo.pisoMinimo ?? nodo.horas_minimas);
    const horasMinimas = Math.max(0, pisoRaw !== null ? pisoRaw : 8);
    return Math.round(dias * horasMinimas * valorUnitario);
  }

  if (unidad === 'Horas Mes Minimas') {
    const meses = Math.max(0, parseNumStrict(nodo.cantidad_meses ?? nodo.cantidad) ?? 1);
    const bolsaRaw = parseNumStrict(nodo.cantidad_horas ?? nodo.piso_minimo_horas ?? nodo.pisoMinimo ?? nodo.horas_minimas);
    const bolsaHoras = Math.max(0, bolsaRaw !== null ? bolsaRaw : 180);
    return Math.round(meses * bolsaHoras * valorUnitario);
  }

  if (unidad === 'Hora Efectiva') {
    const hrsRaw = parseNumStrict(nodo.cantidad_horas ?? nodo.cantidad);
    const horas = Math.max(0, hrsRaw !== null ? hrsRaw : 1);
    return Math.round(horas * valorUnitario);
  }

  if (unidad === 'Valor Fijo Diario') {
    const diasRaw = parseNumStrict(nodo.cantidad_dias ?? nodo.cantidad);
    const dias = Math.max(0, diasRaw !== null ? diasRaw : 1);
    return Math.round(dias * valorUnitario);
  }

  if (unidad === 'Valor Fijo Semanal') {
    const semRaw = parseNumStrict(nodo.cantidad_semanas ?? nodo.cantidad);
    const semanas = Math.max(0, semRaw !== null ? semRaw : 1);
    return Math.round(semanas * valorUnitario);
  }

  if (unidad === 'Valor Fijo Mensual') {
    const mesRaw = parseNumStrict(nodo.cantidad_meses ?? nodo.periodos_mensuales ?? nodo.cantidad);
    const meses = Math.max(0, mesRaw !== null ? mesRaw : 1);
    return Math.round(meses * valorUnitario);
  }

  // Fallback multiplicador simple
  const cant = Math.max(0, parseNumStrict(nodo.cantidad) ?? 1);
  return Math.round(cant * valorUnitario);
}

// -----------------------------------------------------------------------------
// 3. VALORIZACIÓN COMPLETA DE ÁRBOL DE COTIZACIÓN
// -----------------------------------------------------------------------------

/**
 * Valida y valoriza un árbol completo de líneas de servicio para una cotización comercial.
 * Garantiza detección de ciclos, invariantes de negocio y consolidación por línea.
 * @param {Array<object>} servicios - Arreglo de nodos de servicio.
 * @returns {object} Resumen financiero y nodos saneados.
 */
function valorizarArbolCotizacion(servicios = []) {
  if (!Array.isArray(servicios)) {
    return {
      totalNeto: 0,
      subtotalServicios: 0,
      resumenPorLinea: { IZAJE: 0, RENTAL: 0, TRANSPORTE: 0, PROFESIONAL: 0, INTERNAS: 0 },
      nodosNormalizados: [],
      esValido: false,
      errores: ['El parámetro servicios debe ser un arreglo.']
    };
  }

  const errores = [];
  const nodosNormalizados = [];
  const idsVistos = new Set();
  const resumenPorLinea = { IZAJE: 0, RENTAL: 0, TRANSPORTE: 0, PROFESIONAL: 0, INTERNAS: 0 };
  let totalNeto = 0;

  for (let idx = 0; idx < servicios.length; idx++) {
    const raw = servicios[idx] || {};
    const idNodo = raw.id_linea_servicio || raw.id || (idx + 1);
    const idPadre = raw.id_linea_servicio_padre || raw.parentId || null;

    // Validación de No Auto-Dependencia
    if (idPadre !== null && String(idPadre) === String(idNodo)) {
      errores.push(`El nodo #${idNodo} posee una auto-dependencia cíclica consigo mismo.`);
    }

    idsVistos.add(idNodo);

    const unidad = normalizarUnidad(raw.unidad || raw.unidad_cobro);
    const { lineaNegocio, tipoOt } = clasificarLineaNegocio(raw);
    const subtotal = calcularSubtotalNodo({ ...raw, linea_negocio: raw.linea_negocio || lineaNegocio, tipo_ot: raw.tipo_ot || tipoOt, unidad });

    const esGrupoA = GRUPO_A_COBRO_UNICO.includes(unidad);
    const nodoNormalizado = {
      id_linea_servicio: idNodo,
      id_servicio: raw.id_servicio || null,
      id_linea_servicio_padre: idPadre,
      id_categoria: raw.id_categoria ? Number(raw.id_categoria) : null,
      id_subcategoria: raw.id_subcategoria ? Number(raw.id_subcategoria) : null,
      id_equipo_sugerido: raw.id_equipo_sugerido ? Number(raw.id_equipo_sugerido) : null,
      descripcion: String(raw.descripcion || raw.concepto || `Línea de Servicio #${idx + 1}`).trim(),
      subcategoria: raw.subcategoria || null,
      linea_negocio: raw.linea_negocio || lineaNegocio,
      tipo_ot: raw.tipo_ot || tipoOt,
      rol_nodo: raw.rol_nodo || (idx === 0 && !idPadre ? 'RAIZ' : (unidad.startsWith('Traslado') ? 'TRASLADO' : 'HIJO_COMERCIAL')),
      unidad: unidad,
      cantidad: esGrupoA ? 1 : (Number(raw.cantidad) || 1),
      cantidad_dias: esGrupoA ? null : (raw.cantidad_dias ? Number(raw.cantidad_dias) : null),
      cantidad_horas: esGrupoA ? null : (raw.cantidad_horas ? Number(raw.cantidad_horas) : null),
      cantidad_meses: esGrupoA ? null : (raw.cantidad_meses ? Number(raw.cantidad_meses) : null),
      piso_minimo_horas: esGrupoA ? 0 : (Number(raw.piso_minimo_horas || raw.pisoMinimo || 0)),
      valor_unitario: Number(raw.valor_unitario !== undefined ? raw.valor_unitario : (raw.valorUnitario || raw.tarifa || 0)) || 0,
      subtotal: subtotal,
      incluido_en_tarifa: Boolean(raw.incluido_en_tarifa || raw.incluido),
      es_apoyo_operativo: Boolean(raw.es_apoyo_operativo)
    };

    // Validar padres inexistentes si están referenciados
    if (idPadre !== null && !idsVistos.has(idPadre) && !servicios.some(s => (s.id_linea_servicio || s.id) === idPadre)) {
      errores.push(`El nodo #${idNodo} referencia un padre #${idPadre} inexistente en el árbol.`);
    }

    nodosNormalizados.push(nodoNormalizado);

    // Sumar a la línea de negocio correspondiente
    if (resumenPorLinea[nodoNormalizado.linea_negocio] !== undefined) {
      resumenPorLinea[nodoNormalizado.linea_negocio] += subtotal;
    } else {
      resumenPorLinea.IZAJE += subtotal;
    }

    totalNeto += subtotal;
  }

  return {
    totalNeto: Math.round(totalNeto),
    subtotalServicios: Math.round(totalNeto),
    resumenPorLinea,
    nodosNormalizados,
    esValido: errores.length === 0,
    errores
  };
}

// -----------------------------------------------------------------------------
// 4. CONCILIACIÓN DEVENGADO PROYECTO E2E (ITS / TERRENO)
// -----------------------------------------------------------------------------

function calcularDiasInclusiveActa(fechaEntrega, fechaRetiro) {
  if (!fechaEntrega || !fechaRetiro) return 0;
  const d1 = new Date(fechaEntrega);
  const d2 = new Date(fechaRetiro);
  if (Number.isNaN(d1.getTime()) || Number.isNaN(d2.getTime())) return 0;
  const diffMs = d2.getTime() - d1.getTime();
  return Math.max(1, Math.floor(diffMs / (1000 * 60 * 60 * 24)) + 1);
}

/**
 * Concilia de manera pura el presupuesto comercial vs. la ejecución física en terreno (Reports, Viajes, Actas).
 * @param {number|string} idProyecto - Identificador del proyecto/OT.
 * @param {object} params - Parámetros de ejecución.
 * @returns {object} Conciliación de devengo línea a línea y desviaciones.
 */
function conciliarDevengadoProyectoE2E(idProyecto, params = {}) {
  const lineasServicio = Array.isArray(params.lineasServicio) ? params.lineasServicio : [];
  const reportesAvance = Array.isArray(params.reportesAvance) ? params.reportesAvance : [];
  const registrosViaje = Array.isArray(params.registrosViaje) ? params.registrosViaje : [];
  const actasRental = Array.isArray(params.actasRental) ? params.actasRental : [];
  const costosSubcontratoIts = Array.isArray(params.costosSubcontratoIts) ? params.costosSubcontratoIts : [];

  let totalPresupuestadoNeto = 0;
  let totalDevengadoNeto = 0;
  const lineasConciliadas = [];
  const hayEjecucionGlobalProyecto = reportesAvance.length > 0 || actasRental.length > 0 || registrosViaje.length > 0;

  for (const linea of lineasServicio) {
    const unidad = normalizarUnidad(linea.unidad || linea.unidad_cobro);
    const { lineaNegocio, tipoOt } = clasificarLineaNegocio(linea);
    const lineaNegUpper = String(linea.linea_negocio || lineaNegocio).toUpperCase();
    const rolUpper = String(linea.rol_nodo || (linea.id_linea_servicio_padre ? 'HIJO_COMERCIAL' : 'RAIZ')).toUpperCase();
    const presupuestado = calcularSubtotalNodo({ ...linea, linea_negocio: lineaNegUpper, unidad });
    totalPresupuestadoNeto += presupuestado;

    const idLinea = linea.id_linea_servicio !== undefined ? linea.id_linea_servicio : (linea.id || linea.id_linea || null);
    const idPadre = linea.id_linea_servicio_padre || linea.parentId || null;
    const idSrv = linea.id_servicio || null;

    // Filtrado estricto por clave foránea (SPEC-130)
    const reportesTienenFk = reportesAvance.some(r => r.id_linea_servicio !== undefined && r.id_linea_servicio !== null);
    const reportesParaLinea = reportesTienenFk
      ? reportesAvance.filter(r => String(r.id_linea_servicio) === String(idLinea))
      : (reportesAvance.some(r => r.id_servicio !== undefined && r.id_servicio !== null)
          ? reportesAvance.filter(r => String(r.id_servicio) === String(idSrv))
          : reportesAvance);

    const reportesPadre = (idPadre !== null && reportesTienenFk)
      ? reportesAvance.filter(r => String(r.id_linea_servicio) === String(idPadre))
      : [];

    const viajesTienenFk = registrosViaje.some(v => v.id_linea_servicio !== undefined && v.id_linea_servicio !== null);
    const viajesParaLinea = viajesTienenFk
      ? registrosViaje.filter(v => String(v.id_linea_servicio) === String(idLinea))
      : (registrosViaje.some(v => v.id_servicio !== undefined && v.id_servicio !== null)
          ? registrosViaje.filter(v => String(v.id_servicio) === String(idSrv))
          : registrosViaje);

    const actasTienenFk = actasRental.some(a => a.id_linea_servicio !== undefined && a.id_linea_servicio !== null);
    const actasParaLinea = actasTienenFk
      ? actasRental.filter(a => String(a.id_linea_servicio) === String(idLinea))
      : (actasRental.some(a => a.id_servicio !== undefined && a.id_servicio !== null)
          ? actasRental.filter(a => String(a.id_servicio) === String(idSrv))
          : actasRental);

    const valorUnitario = Number(linea.valor_unitario !== undefined ? linea.valor_unitario : (linea.valorUnitario || linea.tarifa || 0)) || 0;
    let devengado = 0;
    const evidencias = [];

    if (lineaNegUpper === 'INTERNAS' || String(linea.tipo_ot || tipoOt).toUpperCase() === 'OT-INTERNA') {
      devengado = 0;
      evidencias.push('Movimiento interno de flota (SPEC-129 5.0: $0 comercial / $0 EDP)');
    } else if (linea.incluido_en_tarifa === true || linea.incluido === true || linea.es_apoyo_operativo === true) {
      devengado = 0;
      evidencias.push('Línea incluida o de apoyo operativo interno ($0 comercial)');
    } else if (unidad === 'Valor Fijo') {
      // Invariante SPEC-128 / Caso Plaenge / Caso Barthou / Caso Pocuro (hijos 'OTROS'/'ACCESORIO'):
      const esRamaSecundaria = Boolean(idPadre !== null || ['OTROS', 'ACCESORIO', 'HIJO_COMERCIAL'].includes(rolUpper));
      const hayEjecucion = reportesParaLinea.length > 0 || actasParaLinea.length > 0 || viajesParaLinea.length > 0 || (esRamaSecundaria && hayEjecucionGlobalProyecto);
      devengado = hayEjecucion ? valorUnitario : 0;
      evidencias.push(hayEjecucion ? 'Valor Fijo devengado 100% por ejecución registrada' : 'Pendiente de inicio en terreno');
    } else if (unidad === 'Traslado Ida' || unidad === 'Traslado Vuelta' || unidad === 'Traslado Ida/Vuelta') {
      if (hayEjecucionGlobalProyecto || valorUnitario > 0) {
        const cantPactada = Math.max(1, Number(linea.cantidad || 1) || 1);
        devengado = Math.round(cantPactada * valorUnitario);
        evidencias.push('Traslado devengado 100% comercial pactado (INV-EDP-11)');
      } else {
        devengado = 0;
        evidencias.push('Traslado pendiente de ejecución');
      }
    } else if (unidad === 'Horas Diarias Minimas') {
      const pisoRaw = parseNumStrict(linea.piso_minimo_horas ?? linea.pisoMinimo ?? linea.horas_minimas);
      const pisoDiario = pisoRaw !== null ? Math.max(0, pisoRaw) : 8;
      let totalHorasDevengadas = 0;

      if (reportesParaLinea.length > 0) {
        for (const rep of reportesParaLinea) {
          const hrsReport = parseNumStrict(rep.total_horas_facturables ?? rep.horas_facturables ?? rep.horas_reales ?? rep.horas_operadas ?? rep.horas) ?? pisoDiario;
          const hrsJornada = Math.max(hrsReport, pisoDiario);
          totalHorasDevengadas += hrsJornada;
          evidencias.push(`Reporte #${rep.id_reporte_avance || rep.fecha_reporte}: ${hrsReport}h efectivas -> ${hrsJornada}h facturables con piso ${pisoDiario}h`);
        }
        devengado = Math.round(totalHorasDevengadas * valorUnitario);
      } else {
        devengado = 0;
        evidencias.push('Sin reportes diarios registrados');
      }
    } else if (unidad === 'Hora Efectiva') {
      const fuenteReportes = (reportesParaLinea.length === 0 && reportesPadre.length > 0) ? reportesPadre : reportesParaLinea;
      let totalHorasEfectivas = 0;
      for (const rep of fuenteReportes) {
        const hrs = Math.max(0, parseNumStrict(rep.total_horas_facturables ?? rep.horas_facturables ?? rep.horas_reales ?? rep.horas_operadas ?? rep.horas) ?? 0);
        totalHorasEfectivas += hrs;
      }
      devengado = Math.round(totalHorasEfectivas * valorUnitario);
      evidencias.push(`Total horas efectivas registradas: ${totalHorasEfectivas}h`);
    } else if (unidad === 'Horas Mes Minimas') {
      const bolsaRaw = parseNumStrict(linea.piso_minimo_horas ?? linea.pisoMinimo ?? linea.horas_minimas);
      const bolsa = bolsaRaw !== null ? Math.max(0, bolsaRaw) : 180;
      let totalHorasMes = 0;
      for (const rep of reportesParaLinea) {
        totalHorasMes += Math.max(0, parseNumStrict(rep.horas_reales ?? rep.horas_operadas ?? rep.total_horas_facturables ?? rep.horas_facturables) ?? 0);
      }
      const horasFacturables = Math.max(bolsa, totalHorasMes);
      devengado = Math.round(horasFacturables * valorUnitario);
      evidencias.push(`Corte bolsa mes: ${totalHorasMes}h acumuladas vs ${bolsa}h mínimas -> ${horasFacturables}h facturables`);
    } else if (unidad === 'Valor Fijo Diario') {
      // Regla SPEC-129 (2.1.M Rental Diario por Acta 360° vs 1.3 / 4.2 / 1.10.M Accesorio heredando jornadas del padre)
      if (lineaNegUpper === 'RENTAL' || actasParaLinea.length > 0) {
        if (actasParaLinea.length > 0) {
          const acta = actasParaLinea[0];
          const diasActa = Math.max(0, Number(acta.dias_arriendo_reales || acta.dias_totales || calcularDiasInclusiveActa(acta.fecha_entrega, acta.fecha_retiro) || 0));
          devengado = Math.round(diasActa * valorUnitario);
          evidencias.push(`Acta Rental 360°: ${diasActa} día(s) efectivos de arriendo`);
        } else {
          devengado = 0;
          evidencias.push('Rental pendiente de Acta 360°');
        }
      } else {
        const fuenteDias = (reportesParaLinea.length === 0 && reportesPadre.length > 0) ? reportesPadre : reportesParaLinea;
        const fechasUnicas = new Set();
        let sinFecha = 0;
        for (const r of fuenteDias) {
          const fIso = r?.fecha_reporte instanceof Date
            ? r.fecha_reporte.toISOString().slice(0, 10)
            : String(r?.fecha_reporte || '').slice(0, 10);
          if (/^\d{4}-\d{2}-\d{2}$/.test(fIso)) fechasUnicas.add(fIso);
          else sinFecha += 1;
        }
        const diasReportados = Math.max(0, fechasUnicas.size + sinFecha);
        devengado = Math.round(diasReportados * valorUnitario);
        evidencias.push(`${diasReportados} jornada(s) diaria(s) respaldada(s)`);
      }
    } else if (unidad === 'Valor Fijo Semanal') {
      const diasReportados = Math.max(0, reportesParaLinea.length);
      const semanas = Math.ceil(diasReportados / 7) || (diasReportados > 0 ? 1 : 0);
      devengado = Math.round(semanas * valorUnitario);
      evidencias.push(`${diasReportados} día(s) -> ${semanas} semana(s) devengada(s)`);
    } else if (unidad === 'Valor Fijo Mensual') {
      if (actasParaLinea.length > 0) {
        const acta = actasParaLinea[0];
        const diasFaena = Number(acta.dias_arriendo_reales || acta.dias_totales || 30);
        devengado = Math.round((diasFaena / 30) * valorUnitario);
        evidencias.push(`Acta Rental: ${diasFaena} días en obra -> pro-rata (${diasFaena}/30)`);
      } else {
        const diasReportados = Math.min(30, reportesParaLinea.length || 30);
        devengado = Math.round((diasReportados / 30) * valorUnitario);
        evidencias.push(`Devengo mensual pro-rata ${diasReportados}/30 días`);
      }
    } else {
      devengado = presupuestado;
      evidencias.push('Devengo estándar aplicado');
    }

    totalDevengadoNeto += devengado;

    lineasConciliadas.push({
      id_linea_servicio: idLinea,
      id_linea_servicio_padre: idPadre,
      id_servicio: idSrv,
      id_categoria: linea.id_categoria ? Number(linea.id_categoria) : null,
      id_subcategoria: linea.id_subcategoria ? Number(linea.id_subcategoria) : null,
      id_equipo_sugerido: linea.id_equipo_sugerido ? Number(linea.id_equipo_sugerido) : null,
      descripcion: linea.descripcion,
      linea_negocio: lineaNegUpper,
      tipo_ot: linea.tipo_ot || tipoOt,
      rol_nodo: rolUpper,
      unidad: unidad,
      valor_unitario: valorUnitario,
      presupuestadoNeto: presupuestado,
      devengadoNeto: devengado,
      desviacion: devengado - presupuestado,
      evidenciasVinculadas: evidencias,
      estadoConciliacion: devengado > 0 ? 'DEVENGADO' : 'PENDIENTE'
    });

    // Regla SPEC-129 (2.7.M): Liquidación de Diésel Faltante ($/L editable) y Daños con Evidencia Fotográfica al Retiro Rental
    if (lineaNegUpper === 'RENTAL' && rolUpper === 'RAIZ' && actasParaLinea.length > 0) {
      for (const acta of actasParaLinea) {
        const litrosFaltantes = Math.max(0, Number(acta.litros_diesel_faltantes || 0));
        const valorLitro = Math.max(0, Number(acta.valor_litro_diesel || 0));
        if (litrosFaltantes > 0 && valorLitro > 0) {
          const montoDiesel = Math.round(litrosFaltantes * valorLitro);
          totalDevengadoNeto += montoDiesel;
          lineasConciliadas.push({
            id_linea_servicio: `acta_diesel_${acta.id_acta || idLinea}`,
            id_linea_servicio_padre: idLinea,
            descripcion: `Reposición Combustible Diésel (${litrosFaltantes} L × $${valorLitro}/L)`,
            linea_negocio: 'RENTAL',
            tipo_ot: 'OT-RENTAL',
            rol_nodo: 'LIQUIDACION_ACTA',
            unidad: 'Valor Fijo',
            valor_unitario: montoDiesel,
            presupuestadoNeto: 0,
            devengadoNeto: montoDiesel,
            desviacion: montoDiesel,
            evidenciasVinculadas: ['Acta 360° Retiro — Diferencia de combustible'],
            estadoConciliacion: 'DEVENGADO'
          });
        }

        const danos = Array.isArray(acta.cargos_danos) ? acta.cargos_danos : [];
        for (let dIdx = 0; dIdx < danos.length; dIdx++) {
          const dano = danos[dIdx] || {};
          const montoDano = Math.max(0, Math.round(Number(dano.monto || 0)));
          if (montoDano > 0 && dano.tiene_evidencia_fotografica === true) {
            totalDevengadoNeto += montoDano;
            lineasConciliadas.push({
              id_linea_servicio: `acta_dano_${acta.id_acta || idLinea}_${dIdx + 1}`,
              id_linea_servicio_padre: idLinea,
              descripcion: dano.descripcion || `Cargo por Daño en Acta Retiro #${dIdx + 1}`,
              linea_negocio: 'RENTAL',
              tipo_ot: 'OT-RENTAL',
              rol_nodo: 'LIQUIDACION_ACTA',
              unidad: 'Valor Fijo',
              valor_unitario: montoDano,
              presupuestadoNeto: 0,
              devengadoNeto: montoDano,
              desviacion: montoDano,
              evidenciasVinculadas: ['Acta 360° Retiro — Respaldo fotográfico verificado'],
              estadoConciliacion: 'DEVENGADO'
            });
          }
        }
      }
    }
  }

  // Regla SPEC-129 (1.8.M / 1.11.M / 2.5.M / 2.6.M): Los fletes o camiones subcontratados (OC) figuran en ITS como costo, JAMÁS en EDP.
  const totalCostosSubcontratoIts = costosSubcontratoIts.reduce((acc, c) => acc + Math.max(0, Math.round(Number(c?.monto_costo || 0))), 0);

  return {
    idProyecto: Number(idProyecto),
    totalPresupuestadoNeto: Math.round(totalPresupuestadoNeto),
    totalDevengadoNeto: Math.round(totalDevengadoNeto),
    desviacionNeto: Math.round(totalDevengadoNeto - totalPresupuestadoNeto),
    totalCostosSubcontratoIts,
    lineasConciliadas
  };
}

// -----------------------------------------------------------------------------
// 5. LIQUIDACIÓN DE ESTADO DE PAGO EN 2 HITOS (OPERACIONES -> CONTABILIDAD)
// -----------------------------------------------------------------------------

/**
 * Liquida formalmente un Estado de Pago respetando el circuito de 2 hitos inmutables,
 * consolidación de traslado único en Rental (2.5.M/2.6.M) y overrides manuales de Control de Gestión (Acuerdo #6).
 */
function liquidarEstadoPago2Hitos(params = {}) {
  const lineasConciliadas = Array.isArray(params.lineasConciliadas) ? params.lineasConciliadas : [];
  const ajustesManualesEdp = (params.ajustesManualesEdp && typeof params.ajustesManualesEdp === 'object') ? params.ajustesManualesEdp : {};
  const otrosItemsManuales = Array.isArray(params.otrosItemsManuales) ? params.otrosItemsManuales : [];
  const consolidarTrasladosRental = params.consolidarTrasladosRental !== undefined
    ? Boolean(params.consolidarTrasladosRental)
    : lineasConciliadas.some(l => String(l?.linea_negocio || '').toUpperCase() === 'RENTAL');
  const hito1Operaciones = Boolean(params.hito1OperacionesAprobado);
  const hito2Contabilidad = Boolean(params.hito2ContabilidadAprobado);
  const tasaIva = Number(params.tasaIva !== undefined ? params.tasaIva : 0.19);
  const retencionPorcentaje = Number(params.retencionGarantiaPorcentaje || 0);

  if (!hito1Operaciones) {
    return {
      montoNetoValidado: 0,
      montoIva: 0,
      montoRetencion: 0,
      montoTotalFacturable: 0,
      estadoHitos: {
        hito1: { aprobado: false, etiqueta: 'PENDIENTE_APROBACION_OPERACIONES' },
        hito2: { aprobado: false, etiqueta: 'BLOQUEADO_POR_HITO_1' }
      },
      lineasFacturables: [],
      esFacturable: false,
      mensaje: 'El EDP no puede liquidarse ni emitir DTE sin la aprobación previa de Operaciones (Hito 1).'
    };
  }

  let montoNetoValidado = 0;
  const lineasFacturables = [];
  let acumuladoTrasladoRental = 0;
  let plantillaTrasladoRental = null;

  for (const lin of lineasConciliadas) {
    if (String(lin.linea_negocio || '').toUpperCase() === 'INTERNAS') {
      continue;
    }

    const key = lin.id_linea_servicio !== undefined && lin.id_linea_servicio !== null ? String(lin.id_linea_servicio) : null;
    const ajuste = key && ajustesManualesEdp[key] ? ajustesManualesEdp[key] : null;
    let neto = Math.round(Number(lin.devengadoNeto || 0));
    let descripcionFinal = lin.descripcion;

    if (ajuste) {
      if (ajuste.glosa) descripcionFinal = String(ajuste.glosa).trim();
      const vu = ajuste.valor_unitario !== undefined ? Number(ajuste.valor_unitario) : Number(lin.valor_unitario || 0);
      if (ajuste.monto_neto !== undefined) {
        neto = Math.round(Number(ajuste.monto_neto));
      } else if (ajuste.cantidad_horas !== undefined) {
        neto = Math.round(Number(ajuste.cantidad_horas) * vu);
      } else if (ajuste.cantidad !== undefined) {
        neto = Math.round(Number(ajuste.cantidad) * vu);
      }
    }

    const esTrasladoRental = consolidarTrasladosRental &&
      String(lin.linea_negocio || '').toUpperCase() === 'RENTAL' &&
      String(lin.rol_nodo || '').toUpperCase() === 'TRASLADO';

    if (esTrasladoRental) {
      acumuladoTrasladoRental += Math.max(0, neto);
      if (!plantillaTrasladoRental) plantillaTrasladoRental = lin;
      continue;
    }

    if (neto > 0) {
      montoNetoValidado += neto;
      lineasFacturables.push({
        ...lin,
        descripcion: descripcionFinal,
        montoNetoFacturable: neto
      });
    }
  }

  if (plantillaTrasladoRental && acumuladoTrasladoRental > 0) {
    const montoTrasladoFinal = ajustesManualesEdp.TRASLADO_RENTAL_CONSOLIDADO?.monto_neto !== undefined
      ? Math.round(Number(ajustesManualesEdp.TRASLADO_RENTAL_CONSOLIDADO.monto_neto))
      : acumuladoTrasladoRental;
    if (montoTrasladoFinal > 0) {
      montoNetoValidado += montoTrasladoFinal;
      lineasFacturables.push({
        ...plantillaTrasladoRental,
        id_linea_servicio: 'TRASLADO_RENTAL_CONSOLIDADO',
        descripcion: ajustesManualesEdp.TRASLADO_RENTAL_CONSOLIDADO?.glosa || 'Flete / Traslado',
        rol_nodo: 'TRASLADO',
        unidad: 'Traslado Ida/Vuelta',
        cantidad: 1,
        devengadoNeto: montoTrasladoFinal,
        montoNetoFacturable: montoTrasladoFinal
      });
    }
  }

  for (let oIdx = 0; oIdx < otrosItemsManuales.length; oIdx++) {
    const otro = otrosItemsManuales[oIdx] || {};
    const netoOtro = Math.max(0, Math.round(Number(otro.monto_neto || otro.valor || 0)));
    if (netoOtro > 0) {
      montoNetoValidado += netoOtro;
      lineasFacturables.push({
        id_linea_servicio: `otros_manual_${oIdx + 1}`,
        descripcion: String(otro.descripcion || otro.glosa || `Adicional #${oIdx + 1}`).trim(),
        rol_nodo: 'OTROS',
        unidad: 'Valor Fijo',
        cantidad: 1,
        devengadoNeto: netoOtro,
        montoNetoFacturable: netoOtro
      });
    }
  }

  const montoIva = Math.round(montoNetoValidado * tasaIva);
  const montoRetencion = Math.round(montoNetoValidado * retencionPorcentaje);
  const montoTotalFacturable = montoNetoValidado + montoIva - montoRetencion;

  return {
    montoNetoValidado,
    montoIva,
    montoRetencion,
    montoTotalFacturable,
    estadoHitos: {
      hito1: { aprobado: true, etiqueta: 'APROBADO_OPERACIONES' },
      hito2: {
        aprobado: hito2Contabilidad,
        etiqueta: hito2Contabilidad ? 'APROBADO_CONTABILIDAD_EMISION_DTE' : 'PENDIENTE_REVISION_CONTABILIDAD'
      }
    },
    lineasFacturables,
    esFacturable: hito1Operaciones && hito2Contabilidad,
    mensaje: hito2Contabilidad 
      ? 'EDP completamente validado en ambos hitos. Listo para emisión de DTE en Laudus / SII.'
      : 'EDP con VB técnico de Operaciones. En espera de VB financiero de Contabilidad.'
  };
}

// -----------------------------------------------------------------------------
// 6. CONCILIACIÓN CANÓNICA ÚNICA DE EDP (VISOR WEB = CONTABILIDAD = PDF)
// -----------------------------------------------------------------------------

function esLineaRiggerFantasmaEdp(l) {
  if (!l || typeof l !== 'object') return false;
  const tipo = String(l.tipo || l.categoria || '').toUpperCase();
  const sub = String(l.subcategoria || '').toUpperCase();
  const desc = String(l.descripcion || l.concepto || '').toUpperCase();
  const esPersonalRigger = tipo.includes('PERSONAL') || sub.includes('RIGGER') || desc.includes('RIGGER');
  const val = Number(l.valorUnitario ?? l.valor_unitario ?? l.precio_unitario ?? l.tarifa ?? l.subtotal ?? 0);
  return esPersonalRigger && val <= 0;
}

function esLineaOperativaNoComercialEdp(l) {
  if (!l || typeof l !== 'object') return false;
  const valUnit = Number(l.valorUnitario ?? l.valor_unitario ?? l.precio_unitario ?? l.tarifa ?? l.subtotal ?? 0);
  const uid = String(l._uid || '');
  const isBase = l.is_linea_base;
  if ((isBase === false || uid.startsWith('rel-eq-') || uid.startsWith('op-')) && valUnit <= 0) {
    return true;
  }
  return false;
}

function esLineaTrasladoEdp(l) {
  if (!l || typeof l !== 'object') return false;
  const { clasificarLineaComercial, getModoClasificador } = require('./clasificadorLineasComercialesService');
  if (getModoClasificador() === 'ACTIVE') {
    return clasificarLineaComercial(l).es_traslado;
  }
  const tipo = String(l.tipo || l.categoria || '').toUpperCase();
  const sub = String(l.subcategoria || '').toUpperCase();
  const desc = String(l.descripcion || l.concepto || '').toUpperCase();
  const unid = String(l.unidad || l.unidad_cobro || '').toUpperCase();
  return (
    tipo === 'TRASLADOS' ||
    tipo.includes('TRASLADO') ||
    tipo.includes('FLETE') ||
    unid.startsWith('TRASLADO') ||
    unid.includes('TRASLADO') ||
    unid.includes('FLETE') ||
    sub.includes('FLETE') ||
    desc.includes('FLETE') ||
    desc.includes('TRASLADO')
  );
}

function esLineaEquipoEdp(l) {
  if (!l || typeof l !== 'object') return false;
  const { clasificarLineaComercial, getModoClasificador } = require('./clasificadorLineasComercialesService');
  if (getModoClasificador() === 'ACTIVE') {
    return clasificarLineaComercial(l).es_principal_operativo;
  }
  if (esLineaTrasladoEdp(l)) return false;
  const tipo = String(l.tipo || l.categoria || '').toUpperCase();
  const sub = String(l.subcategoria || '').toUpperCase();
  const desc = String(l.descripcion || l.concepto || '').toUpperCase();
  if (tipo.includes('PERSONAL') || sub.includes('RIGGER') || desc.includes('RIGGER')) return false;
  if (
    tipo.includes('GRUA') ||
    tipo.includes('GRÚA') ||
    tipo.includes('HORQUILLA') ||
    tipo.includes('MANIPULADOR') ||
    tipo.includes('CAMION') ||
    tipo.includes('ALZAHOMBRE') ||
    tipo.includes('PLATAFORMA') ||
    tipo.includes('MAQUINARIA') ||
    tipo.includes('RENTAL') ||
    sub.includes('GRUA') ||
    sub.includes('GRÚA') ||
    sub.includes('HORQUILLA') ||
    sub.includes('MANIPULADOR') ||
    sub.includes('CAMION') ||
    sub.includes('PLUMA') ||
    sub.includes('TIJERA') ||
    sub.includes('BRAZO') ||
    desc.includes('TIJERA') ||
    desc.includes('PLATAFORMA') ||
    desc.includes('ALZA HOMBRE')
  ) {
    return true;
  }
  return Boolean(l.equipo_asignado_id || l.id_equipo || l.id_equipo_sugerido);
}

/**
 * Detección canónica de línea RENTAL (sin operador).
 * @param {object} l - Línea comercial o de servicio.
 * @returns {boolean}
 */
function esLineaRental(l = {}) {
  if (!l || typeof l !== 'object') return false;
  const tipoCat = String(l.tipo || l.categoria || '').trim().toUpperCase();
  const linServ = String(l.linea_servicio || l.linea_negocio || '').trim().toUpperCase();
  const sinOp = l.sin_operador === true || String(l.sin_operador || '').toLowerCase() === 'true';
  return (
    tipoCat === 'RENTAL' ||
    tipoCat === 'PLATAFORMAS' ||
    tipoCat.includes('RENTAL') ||
    sinOp ||
    linServ === 'RENTAL'
  );
}

/**
 * Detección canónica de proyecto RENTAL (sin operador).
 * @param {object} proyectoOrCrmV1 - Fila de proyecto (con json_field) o bloque crm_v1.
 * @param {Array} [lineasRaw] - Líneas comerciales opcionales.
 * @returns {boolean}
 */
function esProyectoRental(proyectoOrCrmV1 = {}, lineasRaw = null) {
  const jf = proyectoOrCrmV1?.json_field || {};
  const crmV1 = proyectoOrCrmV1?.crm_v1 || jf.crm_v1 || proyectoOrCrmV1 || {};
  const catServ = String(crmV1.categoria_servicio || '').trim().toUpperCase();
  const linServ = String(crmV1.linea_servicio || '').trim().toUpperCase();
  const sinOp = crmV1.sin_operador === true || String(crmV1.sin_operador || '').toLowerCase() === 'true';
  if (catServ === 'RENTAL' || linServ === 'RENTAL' || sinOp) {
    return true;
  }
  const lineas = Array.isArray(lineasRaw)
    ? lineasRaw
    : (crmV1.lineas_operativas_vigentes || crmV1.lineas_servicio || jf.snapshot_comercial?.lines || jf.lines || []);
  const lineasMaq = (Array.isArray(lineas) ? lineas : []).filter(
    l => !esLineaRiggerFantasmaEdp(l) && !esLineaOperativaNoComercialEdp(l) && !esLineaTrasladoEdp(l) && esLineaEquipoEdp(l)
  );
  return lineasMaq.length > 0 && lineasMaq.every(esLineaRental);
}

function calcularDiasCalendarioUtc(fIni, fFin) {
  if (!fIni || !fFin) return 1;
  const m1 = String(fIni).slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const m2 = String(fFin).slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m1 || !m2) return 1;
  const utc1 = Date.UTC(Number(m1[1]), Number(m1[2]) - 1, Number(m1[3]));
  const utc2 = Date.UTC(Number(m2[1]), Number(m2[2]) - 1, Number(m2[3]));
  return Math.max(1, Math.round((utc2 - utc1) / 86400000) + 1);
}

function clasificarFamiliaMaquina(texto = '') {
  const txt = String(texto || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
  if (!txt.trim()) return 'DESCONOCIDA';
  if (txt.includes('HORQUILLA')) return 'HORQUILLA';
  if (txt.includes('MANIPULADOR')) return 'MANIPULADOR';
  if (txt.includes('PLUMA')) return 'CAMION_PLUMA';
  if (txt.includes('ALZAHOMBRE') || txt.includes('PLATAFORMA') || txt.includes('TIJERA') || txt.includes('BRAZO')) return 'PLATAFORMA';
  if (txt.includes('TRACTO') || txt.includes('CAMA BAJA') || txt.includes('RAMPLA')) return 'TRANSPORTE';
  if (
    txt.includes('GRUA') ||
    txt.includes('TELESCOPIC') ||
    txt.includes('LIEBHERR') ||
    txt.includes('GROVE') ||
    txt.includes('TEREX') ||
    txt.includes('TADANO') ||
    txt.includes('DEMAG') ||
    txt.includes('XCMG') ||
    txt.includes('SANY') ||
    txt.includes('FAUN') ||
    txt.includes('KOBELCO') ||
    txt.includes('LINK-BELT')
  ) {
    return 'GRUA_TELESCOPICA';
  }
  return 'DESCONOCIDA';
}

/**
 * Valida compatibilidad semántica entre una línea comercial y un equipo real de tequ_equipo
 * para evitar emparejamientos invertidos provenientes de JSON legacy contaminado.
 */
function esCompatibleFamiliaEquipo(linea = {}, equipo = {}) {
  if (!linea || !equipo) return true;
  const famLinea = clasificarFamiliaMaquina(`${linea.tipo || ''} ${linea.categoria || ''} ${linea.subcategoria || ''} ${linea.descripcion || ''}`);
  const famEq = clasificarFamiliaMaquina(`${equipo.tipo_equipo || ''} ${equipo.modelo || ''} ${equipo.subcategoria || ''} ${equipo.rol_equipo || ''}`);
  if (famLinea === 'DESCONOCIDA' || famEq === 'DESCONOCIDA') return true;
  return famLinea === famEq;
}

/**
 * Única fuente de verdad para liquidar líneas de un EDP (Web, Contabilidad y PDF).
 * Agrupa horas facturables y días desde reports reales por id_equipo, evitando sumar horas
 * globales a cada máquina en faenas multimáquina, y complementa máquinas faltantes desde itsJornadas.
 */
function conciliarEdpProyectoCanonica({
  lineasRaw = [],
  reports = [],
  itsRow = null,
  itsJornadas = [],
  equiposRelacionales = [],
  ajustesTesoreria = null,
  registrosViaje = [],
  modoEdp = 'CIERRE_MENSUAL',
  excepcionPisoMinimo = false,
  motivoExcepcion = '',
  reportsPeriodoActual = null,
  edpsAnteriores = [],
  montoDescuentoEdpAnteriores = 0,
  esCorteSegmentado = false,
  naturalezaEdp = 'DE_COBRO',
  fletesCobradosAnteriores = [],
  incluirTraslado = true,
  esProyectoRentalFlag = false,
  fechaCorteInicio = null,
  fechaCorteFin = null,
  diasArriendoCobrados = null
} = {}) {
  const lineasFiltradas = (Array.isArray(lineasRaw) ? lineasRaw : []).filter(
    l => !esLineaRiggerFantasmaEdp(l) && !esLineaOperativaNoComercialEdp(l)
  );
  const reportsActivos = (Array.isArray(reports) ? reports : []).filter(
    r => String(r?.estado_reporte || '').toUpperCase() !== 'ANULADO' && r?.es_reporte_interno !== true
  );
  const jornadasItsActivas = (Array.isArray(itsJornadas) ? itsJornadas : []).filter(j => {
    if (!j || j.es_oculta === true) return false;
    const ts = String(j.tipo_servicio || '').trim();
    const tsLow = ts.toLowerCase();
    const nr = String(j.numero_report || '').trim().toUpperCase();
    const pat = String(j.patente || '').trim().toUpperCase();
    if (ts === 'Registro de Viaje') return false;
    if (tsLow.includes('flete') || tsLow.includes('traslado') || nr === 'TRASLADO' || nr.startsWith('FLE-')) return false;
    if (pat === 'PERSONAL') return false;
    return true;
  });

  const normPat = (p) => String(p || '').replace(/[^A-Z0-9]/gi, '').toUpperCase();

  // Determinar Modalidad del Proyecto (Regla 2: Inmunidad del Rigger / Personal Secundario)
  const lineasEqList = lineasFiltradas.filter(esLineaEquipoEdp);
  const lineasTrList = lineasFiltradas.filter(esLineaTrasladoEdp);
  const codigosEqList = lineasEqList.map(l => normalizarUnidadCanon(l.unidad || l.unidad_cobro, l));
  const tieneHorariaDiaEq = codigosEqList.includes(UNIDADES_CANON.HRS_DIA_MIN);
  const tieneHoraEfectivaEq = codigosEqList.includes(UNIDADES_CANON.HORA_EFECTIVA);
  const tieneBolsaMesEq = codigosEqList.includes(UNIDADES_CANON.HRS_MES_MIN);
  const tienePorHora = tieneHorariaDiaEq || tieneHoraEfectivaEq || tieneBolsaMesEq;
  const tieneValorFijoEq = codigosEqList.includes(UNIDADES_CANON.VALOR_FIJO);
  const tieneValorFijoDiarioEq = codigosEqList.includes(UNIDADES_CANON.VALOR_FIJO_DIARIO);
  const tieneValorFijoMensualEq = codigosEqList.includes(UNIDADES_CANON.VALOR_FIJO_MENSUAL);

  let modalidad = 'POR_HORA';
  if (lineasEqList.length === 0 && lineasTrList.length > 0) {
    modalidad = 'SOLO_TRASLADO';
  } else if (!tienePorHora && tieneValorFijoEq && !tieneValorFijoDiarioEq && !tieneValorFijoMensualEq) {
    modalidad = 'VALOR_FIJO';
  } else if (!tienePorHora && tieneValorFijoDiarioEq && !tieneValorFijoMensualEq && !tieneValorFijoEq) {
    modalidad = 'VALOR_FIJO_DIARIO';
  } else if (!tienePorHora && tieneValorFijoMensualEq && !tieneValorFijoDiarioEq && !tieneValorFijoEq) {
    modalidad = 'VALOR_FIJO_MENSUAL';
  } else if (!tienePorHora && (tieneValorFijoEq || tieneValorFijoDiarioEq || tieneValorFijoMensualEq)) {
    modalidad = tieneValorFijoEq ? 'VALOR_FIJO' : (tieneValorFijoDiarioEq ? 'VALOR_FIJO_DIARIO' : 'VALOR_FIJO_MENSUAL');
  } else if (tienePorHora && tieneHoraEfectivaEq && !tieneHorariaDiaEq && !tieneBolsaMesEq) {
    modalidad = 'HORA_EFECTIVA';
  } else if (tienePorHora && tieneBolsaMesEq && !tieneHorariaDiaEq && !tieneHoraEfectivaEq) {
    modalidad = 'HRS_MES';
  }

  const esModalidadNoHorariaProyecto = [
    'VALOR_FIJO',
    'VALOR_FIJO_DIARIO',
    'VALOR_FIJO_MENSUAL',
    'SOLO_TRASLADO'
  ].includes(modalidad);

  // Desplazamientos y Viajes (referencia operativa de trayecto; fletes se liquidan al 100% comercial pactado INV-EDP-11)
  const hayReportesEnFaena = reportsActivos.length > 0 || jornadasItsActivas.length > 0;
  const viajesList = Array.isArray(registrosViaje) ? registrosViaje : [];
  const viajesIda = viajesList.filter(v => String(v.tipo_trayecto || '').toUpperCase() === 'IDA');
  const viajesRetorno = viajesList.filter(v => String(v.tipo_trayecto || '').toUpperCase() === 'RETORNO');

  const idaArribada = hayReportesEnFaena || viajesIda.some(v => 
    v.fecha_llegada_faena !== null || ['ARRIBADO', 'CONCLUIDO', 'LLEGADO'].includes(String(v.estado_trayecto || '').toUpperCase())
  );
  const retornoConcluido = viajesRetorno.some(v => 
    v.fecha_llegada_patio !== null || ['CONCLUIDO', 'LLEGADO_PATIO'].includes(String(v.estado_trayecto || '').toUpperCase())
  );

  // 1. Agrupar horas facturables, sobretiempo y días por id_equipo real desde reports activos
  const extraerFechaIsoRep = (r) => {
    if (!r || !r.fecha_reporte) return '';
    if (r.fecha_reporte instanceof Date && !Number.isNaN(r.fecha_reporte.getTime())) {
      return r.fecha_reporte.toISOString().slice(0, 10);
    }
    const m = String(r.fecha_reporte).trim().match(/^(\d{4}-\d{2}-\d{2})/);
    return m ? m[1] : '';
  };

  let totalHorasFacturables = 0;
  let totalSobretiempo = 0;
  let totalHorasOperadas = 0;
  let tuvoOverrideExplicitoHoras = false;
  const horasPorEquipoMap = new Map();
  const eqCatalogoById = new Map();
  const fechasUnicasGlobalSet = new Set();
  let sinFechaGlobalCount = 0;

  for (const r of reportsActivos) {
    const hIni = Number(r.horometro_inicio) || 0;
    const hFin = Number(r.horometro_termino) || 0;
    const diffHoro = (hFin > hIni) ? Number((hFin - hIni).toFixed(1)) : 0;
    const horasHoroValidas = (diffHoro > 0 && diffHoro <= 24);
    const efectivas = horasHoroValidas ? diffHoro : (parseNumStrict(r.horas_operadas) ?? 0);

    const codUnidadRep = normalizarUnidadCanon(r.unidad_cobro || '');
    const esRepNoHorario = esModalidadNoHorariaProyecto || UNIDADES_NO_HORARIAS_CANON.includes(codUnidadRep);
    const hFactExplicit = parseNumStrict(r.horas_facturables);
    if (hFactExplicit !== null) tuvoOverrideExplicitoHoras = true;
    const hFact = esRepNoHorario
      ? 0
      : (hFactExplicit !== null ? Math.max(0, hFactExplicit) : Math.max(0, parseNumStrict(r.horas_operadas) ?? efectivas));
    const hST = esRepNoHorario ? 0 : Math.max(0, parseNumStrict(r.horas_sobretiempo) ?? 0);

    totalHorasOperadas += efectivas;
    totalHorasFacturables += hFact;
    totalSobretiempo += hST;

    const fIsoGlobal = extraerFechaIsoRep(r);
    if (fIsoGlobal) fechasUnicasGlobalSet.add(fIsoGlobal);
    else sinFechaGlobalCount += 1;

    const eqId = Number(r.id_equipo || 0);
    if (eqId > 0) {
      const prev = horasPorEquipoMap.get(eqId) || { horas_fact: 0, horas_op: 0, st: 0, dias: 0, fechasSet: new Set(), sinFecha: 0, tuvoExplicit: false };
      prev.horas_fact += hFact;
      prev.horas_op += efectivas;
      prev.st += hST;
      if (hFactExplicit !== null) prev.tuvoExplicit = true;
      if (fIsoGlobal) prev.fechasSet.add(fIsoGlobal);
      else prev.sinFecha += 1;
      prev.dias = prev.fechasSet.size + prev.sinFecha;
      horasPorEquipoMap.set(eqId, prev);
      if (!eqCatalogoById.has(eqId)) {
        eqCatalogoById.set(eqId, {
          id_equipo: eqId,
          patente: r.patente || r.equipo_patente || '',
          tipo_equipo: r.tipo_equipo || r.equipo_tipo || '',
          modelo: r.modelo || r.equipo_modelo || ''
        });
      }
    }
  }

  // 1.B Agrupar horas por id_equipo y patente desde itsJornadas activas (complemento para máquinas sin report diario)
  const horasPorEquipoItsMap = new Map();
  const horasPorPatenteItsMap = new Map();
  for (const j of jornadasItsActivas) {
    const hIts = Number(j.horas_report || 0) || 0;
    const eqIdJ = Number(j.id_equipo || 0);
    const patJ = normPat(j.patente);
    if (eqIdJ > 0) {
      const prev = horasPorEquipoItsMap.get(eqIdJ) || { horas_fact: 0, dias: 0 };
      prev.horas_fact += hIts;
      prev.dias += 1;
      horasPorEquipoItsMap.set(eqIdJ, prev);
      if (!eqCatalogoById.has(eqIdJ)) {
        eqCatalogoById.set(eqIdJ, {
          id_equipo: eqIdJ,
          patente: j.patente || '',
          tipo_equipo: j.tipo_equipo || '',
          modelo: j.equipo_modelo || ''
        });
      }
    }
    if (patJ) {
      const prevP = horasPorPatenteItsMap.get(patJ) || { horas_fact: 0, dias: 0 };
      prevP.horas_fact += hIts;
      prevP.dias += 1;
      horasPorPatenteItsMap.set(patJ, prevP);
    }
  }

  if (!esModalidadNoHorariaProyecto && !tuvoOverrideExplicitoHoras && reportsActivos.length === 0 && totalHorasFacturables === 0 && Number(itsRow?.total_horas_report) > 0) {
    totalHorasFacturables = Number(itsRow.total_horas_report);
  }

  // 2. Mapear equipos relacionales activos vs reemplazados
  const eqRelList = Array.isArray(equiposRelacionales) ? equiposRelacionales : [];
  eqRelList.forEach(e => {
    const eid = Number(e?.id_equipo || 0);
    if (eid > 0) eqCatalogoById.set(eid, { ...(eqCatalogoById.get(eid) || {}), ...e });
  });

  const noCanceladosRel = eqRelList.filter(e => String(e?.estado_real || 'PROGRAMADO').toUpperCase() !== 'CANCELADO' && e?.activo !== false);
  const activosRel = eqRelList.filter(e => !['CANCELADO', 'REEMPLAZADO'].includes(String(e?.estado_real || 'PROGRAMADO').toUpperCase()) && e?.activo !== false);
  const activosIds = new Set(activosRel.map(e => Number(e.id_equipo)).filter(Boolean));
  const reemplazadosIds = new Set(
    eqRelList
      .filter(e => String(e?.estado_real || '').toUpperCase() === 'REEMPLAZADO')
      .map(e => Number(e.id_equipo))
      .filter(Boolean)
  );

  const lineasEquipo = lineasFiltradas.filter(esLineaEquipoEdp);
  const esMultiEquipo = lineasEquipo.length > 1 || horasPorEquipoMap.size > 1 || horasPorPatenteItsMap.size > 1 || activosRel.length > 1;
  const eqIdsReclamados = new Set();

  // Mapa determinista SSOT por uid_linea_comercial (incluyendo REEMPLAZADO para relevo I14)
  const equiposIdsPorUidLinea = new Map();
  const uidLineaPorEquipoId = new Map();
  noCanceladosRel.forEach(e => {
    const eid = Number(e.id_equipo || 0);
    const uid = e.uid_linea_comercial ? String(e.uid_linea_comercial).trim() : '';
    if (eid > 0 && uid) {
      if (!equiposIdsPorUidLinea.has(uid)) equiposIdsPorUidLinea.set(uid, []);
      const arr = equiposIdsPorUidLinea.get(uid);
      if (!arr.includes(eid)) arr.push(eid);
      if (!uidLineaPorEquipoId.has(eid) || !reemplazadosIds.has(eid)) {
        uidLineaPorEquipoId.set(eid, uid);
      }
    }
  });
  const uidsPresentesEnLineas = new Set(
    lineasEquipo.map(le => String(le._uid || le.uid_linea_comercial || '').trim()).filter(Boolean)
  );

  const obtenerDatosConsolidadosPorUidLinea = (lUid) => {
    if (!lUid || !equiposIdsPorUidLinea.has(lUid)) return null;
    const eqIds = equiposIdsPorUidLinea.get(lUid) || [];
    if (eqIds.length === 0) return null;
    eqIds.forEach(id => eqIdsReclamados.add(id));
    if (eqIds.length === 1) {
      const eid = eqIds[0];
      return {
        eqIdPrincipal: eid,
        equiposRelevoIds: [],
        datosEq: horasPorEquipoMap.get(eid) || null,
        datosIts: horasPorEquipoItsMap.get(eid) || null
      };
    }
    const eqIdPrincipal = eqIds.find(id => !reemplazadosIds.has(id)) || eqIds[eqIds.length - 1];
    const setIds = new Set(eqIds);
    const lineaUidObj = lineasEquipo.find(le => String(le._uid || le.uid_linea_comercial || '').trim() === lUid) || null;
    const pisoLineaUid = parseNumStrict(lineaUidObj?.pisoMinimo ?? lineaUidObj?.piso_minimo ?? lineaUidObj?.horas_minimas ?? lineaUidObj?.cantidad_horas) ?? 0;
    const codLineaUid = lineaUidObj ? normalizarUnidadCanon(lineaUidObj.unidad || lineaUidObj.unidad_cobro || '', lineaUidObj) : '';
    const esLineaHrsDiaUid = codLineaUid === UNIDADES_CANON.HRS_DIA_MIN;

    let sumH = 0;
    let sumOp = 0;
    let sumSt = 0;
    let sumDias = 0;
    let tuvoExplicitUid = false;
    const fechasContadas = new Set();
    const repsPorFechaUid = new Map();

    for (const r of reportsActivos) {
      const eid = Number(r.id_equipo || 0);
      if (setIds.has(eid)) {
        const fIso = extraerFechaIsoRep(r);
        if (fIso) {
          if (!repsPorFechaUid.has(fIso)) repsPorFechaUid.set(fIso, []);
          repsPorFechaUid.get(fIso).push(r);
        } else {
          const codRepRel = normalizarUnidadCanon(r.unidad_cobro || '');
          const esRepNoHorarioRel = esModalidadNoHorariaProyecto || UNIDADES_NO_HORARIAS_CANON.includes(codRepRel);
          const hFactExpRel = parseNumStrict(r.horas_facturables);
          if (hFactExpRel !== null) tuvoExplicitUid = true;
          const hFact = esRepNoHorarioRel ? 0 : Math.max(0, hFactExpRel !== null ? hFactExpRel : (parseNumStrict(r.horas_operadas) ?? 0));
          const hOp = Math.max(0, parseNumStrict(r.horas_operadas) ?? 0);
          const hST = esRepNoHorarioRel ? 0 : Math.max(0, parseNumStrict(r.horas_sobretiempo) ?? 0);
          sumH += hFact;
          sumOp += hOp;
          sumSt += hST;
          sumDias += 1;
        }
      }
    }

    for (const [fIso, repsDia] of repsPorFechaUid.entries()) {
      fechasContadas.add(fIso);
      if (repsDia.length === 1) {
        const r = repsDia[0];
        const codRepRel = normalizarUnidadCanon(r.unidad_cobro || '');
        const esRepNoHorarioRel = esModalidadNoHorariaProyecto || UNIDADES_NO_HORARIAS_CANON.includes(codRepRel);
        const hFactExpRel = parseNumStrict(r.horas_facturables);
        if (hFactExpRel !== null) tuvoExplicitUid = true;
        const hFact = esRepNoHorarioRel ? 0 : Math.max(0, hFactExpRel !== null ? hFactExpRel : (parseNumStrict(r.horas_operadas) ?? 0));
        const hOp = Math.max(0, parseNumStrict(r.horas_operadas) ?? 0);
        const hST = esRepNoHorarioRel ? 0 : Math.max(0, parseNumStrict(r.horas_sobretiempo) ?? 0);
        sumH += hFact;
        sumOp += hOp;
        sumSt += hST;
      } else {
        // Relevo intradía en la misma fecha y línea comercial: consolidar horas reales y aplicar piso mínimo 1 sola vez al día
        let opDia = 0;
        let esNoHorarioDia = esModalidadNoHorariaProyecto;
        let pisoDia = pisoLineaUid;
        for (const r of repsDia) {
          const codRepRel = normalizarUnidadCanon(r.unidad_cobro || '');
          if (UNIDADES_NO_HORARIAS_CANON.includes(codRepRel)) esNoHorarioDia = true;
          opDia += Math.max(0, parseNumStrict(r.horas_operadas) ?? 0);
          if (!pisoDia) {
            const pRep = parseNumStrict(r.horas_minimas);
            if (pRep && pRep > 0) pisoDia = pRep;
          }
        }
        tuvoExplicitUid = true;
        if (esNoHorarioDia) {
          sumOp += opDia;
        } else {
          const aplicarPiso = (esLineaHrsDiaUid || pisoDia > 0) ? pisoDia : 0;
          const factDia = aplicarPiso > 0 ? Math.max(aplicarPiso, opDia) : opDia;
          const stDia = aplicarPiso > 0 ? Math.max(0, opDia - aplicarPiso) : 0;
          sumH += factDia;
          sumOp += opDia;
          sumSt += stDia;
        }
      }
    }
    const totalDiasUid = fechasContadas.size > 0 ? fechasContadas.size + sumDias : sumDias;
    const datosEq = (sumH > 0 || sumOp > 0 || totalDiasUid > 0)
      ? { horas_fact: sumH, horas_op: sumOp, st: sumSt, dias: totalDiasUid, tuvoExplicit: tuvoExplicitUid }
      : null;

    let sumItsH = 0;
    const fechasItsUidSet = new Set();
    let sumItsSinFecha = 0;
    for (const j of jornadasItsActivas) {
      const jeid = Number(j.id_equipo || 0);
      if (jeid > 0 && setIds.has(jeid)) {
        sumItsH += Number(j.horas_report || 0) || 0;
        const jIso = j.fecha instanceof Date
          ? j.fecha.toISOString().slice(0, 10)
          : String(j.fecha || '').slice(0, 10);
        if (jIso) fechasItsUidSet.add(jIso);
        else sumItsSinFecha += 1;
      }
    }
    const sumItsDias = fechasItsUidSet.size > 0 ? fechasItsUidSet.size + sumItsSinFecha : sumItsSinFecha;
    const datosIts = (sumItsH > 0 || sumItsDias > 0)
      ? { horas_fact: sumItsH, dias: sumItsDias }
      : null;

    return {
      eqIdPrincipal,
      equiposRelevoIds: eqIds,
      datosEq,
      datosIts
    };
  };

  // Detectar relevo secuencial de máquina por vigencia de fechas dentro de una única línea comercial de equipo
  let esRelevoSecuencialUnicaLinea = false;
  let datosRelevoConsolidado = null;
  let datosItsRelevoConsolidado = null;
  let equiposRelevoIds = [];

  if (lineasEquipo.length === 1 && (horasPorEquipoMap.size > 1 || noCanceladosRel.length > 1 || horasPorPatenteItsMap.size > 1)) {
    const unicaLineaEq = lineasEquipo[0];
    const eqIdsCandidatos = [...new Set([
      ...noCanceladosRel.map(e => Number(e.id_equipo)).filter(Boolean),
      ...[...horasPorEquipoMap.keys()].filter(Boolean)
    ])];

    const todosCompatiblesFamilia = eqIdsCandidatos.length > 0 && eqIdsCandidatos.every(eid => {
      const info = eqCatalogoById.get(eid);
      return !info || esCompatibleFamiliaEquipo(unicaLineaEq, info);
    });

    const relPrincipalesConFechas = noCanceladosRel.filter(e =>
      String(e?.seccion_asignacion || 'PRINCIPAL').toUpperCase() === 'PRINCIPAL' && (e.fecha_ini_cl || e.fecha_fin_cl)
    );
    const sinSolapamientoTramosRel = relPrincipalesConFechas.length > 1 && relPrincipalesConFechas.every((cur, idx) => {
      if (idx === 0) return true;
      const prev = relPrincipalesConFechas[idx - 1];
      return Boolean(prev.fecha_fin_cl && cur.fecha_ini_cl && prev.fecha_fin_cl < cur.fecha_ini_cl);
    });

    const equiposPorFechaReport = new Map();
    for (const r of reportsActivos) {
      const fIso = r.fecha_reporte instanceof Date
        ? r.fecha_reporte.toISOString().slice(0, 10)
        : String(r.fecha_reporte || '').slice(0, 10);
      const eid = Number(r.id_equipo || 0);
      if (fIso && eid > 0) {
        if (!equiposPorFechaReport.has(fIso)) equiposPorFechaReport.set(fIso, new Set());
        equiposPorFechaReport.get(fIso).add(eid);
      }
    }
    const sinSolapamientoFechasReports = equiposPorFechaReport.size > 0 &&
      [...equiposPorFechaReport.values()].every(setIds => setIds.size <= 1);

    if (todosCompatiblesFamilia || sinSolapamientoTramosRel || sinSolapamientoFechasReports) {
      esRelevoSecuencialUnicaLinea = true;
      equiposRelevoIds = eqIdsCandidatos.filter(eid => {
        const info = eqCatalogoById.get(eid);
        return sinSolapamientoTramosRel || !info || esCompatibleFamiliaEquipo(unicaLineaEq, info);
      });
      const setRelevo = new Set(equiposRelevoIds);
      let sumH = 0;
      let sumOp = 0;
      let sumSt = 0;
      let sumDias = 0;
      let tuvoExplicitRel = false;
      const fechasContadas = new Set();
      for (const r of reportsActivos) {
        const eid = Number(r.id_equipo || 0);
        if (eid === 0 || setRelevo.has(eid)) {
          const codRepRel = normalizarUnidadCanon(r.unidad_cobro || '');
          const esRepNoHorarioRel = esModalidadNoHorariaProyecto || UNIDADES_NO_HORARIAS_CANON.includes(codRepRel);
          const hFactExpRel = parseNumStrict(r.horas_facturables);
          if (hFactExpRel !== null) tuvoExplicitRel = true;
          const hFact = esRepNoHorarioRel ? 0 : Math.max(0, hFactExpRel !== null ? hFactExpRel : (parseNumStrict(r.horas_operadas) ?? 0));
          const hOp = Math.max(0, parseNumStrict(r.horas_operadas) ?? 0);
          const hST = esRepNoHorarioRel ? 0 : Math.max(0, parseNumStrict(r.horas_sobretiempo) ?? 0);
          sumH += hFact;
          sumOp += hOp;
          sumSt += hST;
          const fIso = extraerFechaIsoRep(r);
          if (fIso) fechasContadas.add(fIso);
          else sumDias += 1;
        }
      }
      const totalDiasRelevo = fechasContadas.size > 0 ? fechasContadas.size + sumDias : sumDias;
      if (sumH > 0 || sumOp > 0 || totalDiasRelevo > 0) {
        datosRelevoConsolidado = { horas_fact: sumH, horas_op: sumOp, st: sumSt, dias: totalDiasRelevo, tuvoExplicit: tuvoExplicitRel };
      }

      if (jornadasItsActivas.length > 0) {
        let sumItsH = 0;
        let sumItsDias = 0;
        for (const j of jornadasItsActivas) {
          if (esCompatibleFamiliaEquipo(unicaLineaEq, j)) {
            sumItsH += Number(j.horas_report || 0) || 0;
            sumItsDias += 1;
          }
        }
        if (sumItsH > 0 || sumItsDias > 0) {
          datosItsRelevoConsolidado = { horas_fact: sumItsH, dias: sumItsDias };
        }
      }
    }
  }

  const resolverEquipoParaLinea = (l) => {
    const lUid = String(l._uid || l.uid_linea_comercial || '').trim();
    // Prioridad 0 (Determinista SSOT): Match directo por uid_linea_comercial
    if (lUid && equiposIdsPorUidLinea.has(lUid)) {
      const idsUid = equiposIdsPorUidLinea.get(lUid);
      const activoUid = idsUid.find(id => !reemplazadosIds.has(id)) || idsUid[0];
      if (activoUid > 0) {
        idsUid.forEach(id => eqIdsReclamados.add(id));
        return activoUid;
      }
    }

    const esReclamadoPorOtraLinea = (eid, uidProp) => {
      const uidBound = String(uidProp || uidLineaPorEquipoId.get(Number(eid || 0)) || '').trim();
      return Boolean(uidBound && uidBound !== lUid && uidsPresentesEnLineas.has(uidBound));
    };

    const rawId = Number(l.equipo_asignado_id || l.id_equipo || l.id_equipo_sugerido || 0);
    if (rawId > 0 && !reemplazadosIds.has(rawId) && !esReclamadoPorOtraLinea(rawId) && (horasPorEquipoMap.has(rawId) || horasPorEquipoItsMap.has(rawId) || activosIds.size === 0 || activosIds.has(rawId))) {
      const eqInfoRaw = eqCatalogoById.get(rawId);
      if (!eqInfoRaw || esCompatibleFamiliaEquipo(l, eqInfoRaw)) {
        eqIdsReclamados.add(rawId);
        return rawId;
      }
    }

    // Buscar entre equipos relacionales activos no reclamados aún ni vinculados a otra línea comercial, validando compatibilidad semántica de familia
    const candidatos = activosRel.filter(e => !eqIdsReclamados.has(Number(e.id_equipo)) && !esReclamadoPorOtraLinea(e.id_equipo, e.uid_linea_comercial));
    if (candidatos.length > 0) {
      let match =
        candidatos.find(e => esCompatibleFamiliaEquipo(l, e) && (horasPorEquipoMap.has(Number(e.id_equipo)) || horasPorEquipoItsMap.has(Number(e.id_equipo)))) ||
        candidatos.find(e => esCompatibleFamiliaEquipo(l, e)) ||
        candidatos.find(e => horasPorEquipoMap.has(Number(e.id_equipo)) || horasPorEquipoItsMap.has(Number(e.id_equipo))) ||
        candidatos[0];

      if (match && Number(match.id_equipo) > 0) {
        eqIdsReclamados.add(Number(match.id_equipo));
        return Number(match.id_equipo);
      }
    }

    // Buscar en catálogo de reportes / jornadas ITS por compatibilidad semántica
    for (const [eid, info] of eqCatalogoById.entries()) {
      if (!eqIdsReclamados.has(eid) && !reemplazadosIds.has(eid) && !esReclamadoPorOtraLinea(eid) && esCompatibleFamiliaEquipo(l, info)) {
        eqIdsReclamados.add(eid);
        return eid;
      }
    }

    // Último recurso: claves no reclamadas en horasPorEquipoMap o horasPorEquipoItsMap
    for (const k of [...horasPorEquipoMap.keys(), ...horasPorEquipoItsMap.keys()]) {
      if (!eqIdsReclamados.has(k) && !reemplazadosIds.has(k) && !esReclamadoPorOtraLinea(k)) {
        eqIdsReclamados.add(k);
        return k;
      }
    }
    return rawId > 0 && !reemplazadosIds.has(rawId) && !esReclamadoPorOtraLinea(rawId) ? rawId : 0;
  };

  const buscarDatosItsParaEquipo = (l, eqIdResuelto) => {
    if (eqIdResuelto > 0 && horasPorEquipoItsMap.has(eqIdResuelto)) {
      return horasPorEquipoItsMap.get(eqIdResuelto);
    }
    const eqInfo = eqIdResuelto > 0 ? eqCatalogoById.get(eqIdResuelto) : null;
    const patEq = normPat(eqInfo?.patente);
    if (patEq && horasPorPatenteItsMap.has(patEq)) {
      return horasPorPatenteItsMap.get(patEq);
    }
    // Buscar jornada ITS cuya familia coincida con la línea si no tenía id_equipo ni patente en catálogo
    for (const j of jornadasItsActivas) {
      if (esCompatibleFamiliaEquipo(l, j)) {
        const pj = normPat(j.patente);
        if (pj && horasPorPatenteItsMap.has(pj)) {
          return horasPorPatenteItsMap.get(pj);
        }
      }
    }
    return null;
  };

  const tarifasEditadas = ajustesTesoreria?.tarifas_editadas || {};
  const diasFaenaGlobal = Math.max(1, fechasUnicasGlobalSet.size + sinFechaGlobalCount);

  let subtotalBase = 0;
  let subtotalEquiposNeto = 0;
  let subtotalFletesNeto = 0;
  let subtotalAdicionalesNeto = 0;

  const lineas_conciliadas = [];
  const detalles_pdf = [];
  const detalle_traslados = [];

  const esItsValidado = ['EN_REVISION_OPERACIONES', 'EN_REVISION_CONTABILIDAD', 'CONCLUIDO', 'APROBADO'].includes(
    String(itsRow?.estado_its || '').toUpperCase()
  );
  let sumaHorasEquiposConciliadas = 0;

  if (lineasFiltradas.length > 0) {
    lineasFiltradas.forEach((l, idx) => {
      const valUnit = tarifasEditadas[idx] !== undefined
        ? Number(tarifasEditadas[idx])
        : Number(l.valorUnitario ?? l.precio_unitario ?? l.valor_unitario ?? l.tarifa ?? 0);
      const cant = Number(l.cantidad || 1) || 1;

      const unidRaw = String(l.unidad || l.unidad_cobro || '').trim();
      const unidU = unidRaw.toUpperCase();
      const codUnidadLinea = normalizarUnidadCanon(unidRaw, l);

      const esTraslado = esLineaTrasladoEdp(l);
      const esBolsaMes = codUnidadLinea === UNIDADES_CANON.HRS_MES_MIN;
      const esValorFijoMensualLinea = codUnidadLinea === UNIDADES_CANON.VALOR_FIJO_MENSUAL;
      const esMensual = esBolsaMes || esValorFijoMensualLinea;
      const esDiario = codUnidadLinea === UNIDADES_CANON.VALOR_FIJO_DIARIO;
      const esValorFijoPlano = !esTraslado && !esMensual && !esDiario && codUnidadLinea === UNIDADES_CANON.VALOR_FIJO;
      const esLineaEq = esLineaEquipoEdp(l);

      let sub = 0;
      let cantMostrar = cant;
      let cantidadNumericaExplicit = null;
      let unidadMostrar = unidRaw || 'GL';
      let horasAplicadas = 0;
      let eqIdResuelto = null;
      let infoUidLinea = null;
      const lUidLinea = String(l._uid || l.uid_linea_comercial || '').trim();

      if (esTraslado) {
        // INV-EDP-11: Fletes y Traslados -> 100% Comercial Pactado (sin corte 50/50 ni dependencia de marcas GPS)
        const cantPactada = Math.max(1, Number(l.cantidad || 1) || 1);
        const pactadoFlete = Math.round(valUnit * cantPactada);

        let devengadoFlete = 0;
        let cantFlete = 0;
        let estadoFlete = '0% (NO INCLUIDO EN ESTE CORTE)';

        if (incluirTraslado === false) {
          devengadoFlete = 0;
          cantFlete = 0;
          estadoFlete = '0% (NO INCLUIDO EN ESTE CORTE)';
        } else {
          devengadoFlete = pactadoFlete;
          cantFlete = cantPactada;
          estadoFlete = '100% (PACTADO COMERCIAL)';
        }

        // INV-EDP-4: Deducción de flete previo si ya fue cobrado en un corte anterior
        const fleteYaCobrado = Array.isArray(fletesCobradosAnteriores)
          ? fletesCobradosAnteriores.reduce((acc, f) => acc + (Number(f.monto_subtotal) || 0), 0)
          : 0;

        if (fleteYaCobrado > 0 && (modoEdp === 'PARCIAL_AVANCE' || esCorteSegmentado)) {
          devengadoFlete = Math.max(0, devengadoFlete - fleteYaCobrado);
          if (devengadoFlete === 0) {
            estadoFlete = '0% (COBRADO EN CORTE ANTERIOR)';
            cantFlete = 0;
          }
        }

        sub = devengadoFlete;
        cantMostrar = String(cantFlete);
        unidadMostrar = unidRaw || 'Traslado Ida/Vuelta';
        subtotalFletesNeto += sub;

        detalle_traslados.push({
          concepto: l.descripcion || 'Traslado de Equipo',
          pactado: pactadoFlete,
          devengado: devengadoFlete,
          estado_devengado: estadoFlete,
          ida_arribada: idaArribada,
          retorno_concluido: retornoConcluido
        });
      } else if (esValorFijoPlano) {
        // Regla 1: Cobro único indivisible (Valor Fijo / Personal Secundario) -> cantidad = 1, subtotal = valUnit
        eqIdResuelto = esLineaEq ? resolverEquipoParaLinea(l) : null;
        infoUidLinea = esLineaEq ? obtenerDatosConsolidadosPorUidLinea(lUidLinea) : null;
        const esLineaOProyRental = Boolean(esProyectoRentalFlag || esLineaRental(l));
        const hayEjecucion = reportsActivos.length > 0 || jornadasItsActivas.length > 0 || Boolean(itsRow) || idaArribada || retornoConcluido || (esLineaOProyRental && Boolean(fechaCorteInicio && fechaCorteFin));
        sub = hayEjecucion ? valUnit : 0;
        cantMostrar = 1;
        unidadMostrar = unidRaw || 'Valor Fijo';
        if (esLineaEq) {
          subtotalEquiposNeto += sub;
        } else {
          subtotalAdicionalesNeto += sub;
        }
      } else if (esMensual) {
        const esLineaOProyRental = Boolean(esProyectoRentalFlag || esLineaRental(l));
        const esBolsa = unidU.includes('HORA');
        if (esLineaOProyRental && !esBolsa && reportsActivos.length === 0 && jornadasItsActivas.length === 0) {
          const diasCalRental = (fechaCorteInicio && fechaCorteFin)
            ? calcularDiasCalendarioUtc(fechaCorteInicio, fechaCorteFin)
            : Math.max(1, Number(l.cantidad_dias || (cant * 30) || 30));
          const tieneDiasExplicitos = diasArriendoCobrados !== null && diasArriendoCobrados !== undefined && Number(diasArriendoCobrados) > 0;
          const D = tieneDiasExplicitos ? Number(diasArriendoCobrados) : diasCalRental;
          const mesesComp = Math.floor(D / 30);
          const diasExt = Number((D - mesesComp * 30).toFixed(2));
          if (D < 30 && !excepcionPisoMinimo && !tieneDiasExplicitos && !(fechaCorteInicio && fechaCorteFin)) {
            sub = valUnit;
            cantidadNumericaExplicit = 1;
            cantMostrar = `1 mes (Piso mín. 30d / ${D}d)`;
          } else {
            sub = (mesesComp * valUnit) + Math.round(diasExt * (valUnit / 30));
            cantidadNumericaExplicit = Number((D / 30).toFixed(4));
            if (mesesComp >= 1 && diasExt === 0) {
              cantMostrar = `${mesesComp} mes(es) (${D}d)`;
            } else if (mesesComp >= 1 && diasExt > 0) {
              cantMostrar = `${mesesComp} mes (30d) + ${diasExt}d prop./30`;
            } else {
              cantMostrar = `${D}/30 días (Prop. Base 30d)`;
            }
          }
          unidadMostrar = 'Valor Fijo Mensual';
          subtotalEquiposNeto += sub;
        } else {
          const mesesRaw = esBolsaMes
            ? parseNumStrict(l.periodos_mensuales ?? l.cantidad_meses)
            : parseNumStrict(l.periodos_mensuales ?? l.cantidad_meses ?? cant);
          const meses = Math.max(0, mesesRaw !== null ? mesesRaw : 1);
          eqIdResuelto = esLineaEq ? resolverEquipoParaLinea(l) : null;
          infoUidLinea = esLineaEq ? obtenerDatosConsolidadosPorUidLinea(lUidLinea) : null;
          const datosEq = (esLineaEq && infoUidLinea && infoUidLinea.equiposRelevoIds.length > 1)
            ? infoUidLinea.datosEq
            : ((esLineaEq && esRelevoSecuencialUnicaLinea && datosRelevoConsolidado)
                ? datosRelevoConsolidado
                : (eqIdResuelto ? horasPorEquipoMap.get(eqIdResuelto) : null));
          const datosIts = esLineaEq
            ? ((infoUidLinea && infoUidLinea.equiposRelevoIds.length > 1)
                ? infoUidLinea.datosIts
                : ((esRelevoSecuencialUnicaLinea && datosItsRelevoConsolidado) ? datosItsRelevoConsolidado : buscarDatosItsParaEquipo(l, eqIdResuelto)))
            : null;
          const horasEq = datosEq
            ? datosEq.horas_fact
            : (datosIts ? datosIts.horas_fact : (esMultiEquipo ? 0 : totalHorasFacturables));

          if (esBolsaMes) {
            const pisoPositivo = parseNumStrict(l.pisoMinimo ?? l.piso_minimo);
            const cantBolsaFallback = (parseNumStrict(l.cantidad) !== null && Number(l.cantidad) > 12) ? Number(l.cantidad) : null;
            const bolsaMes = Math.max(0, parseNumStrict(
              l.horas_mes_minimas ?? l.horasMinimas ?? ((pisoPositivo !== null && pisoPositivo > 0) ? pisoPositivo : null) ?? l.horas_minimas ?? l.cantidad_horas ?? cantBolsaFallback
            ) ?? 180);
            const bolsaTotal = bolsaMes * meses;
            const sinPisoMensual = (modoEdp === 'PARCIAL_AVANCE' || modoEdp === 'TERMINO_ANTICIPADO' || Boolean(excepcionPisoMinimo));
            if (sinPisoMensual) {
              const horasFacturablesBolsa = horasEq;
              cantMostrar = `${horasFacturablesBolsa.toFixed(1)} hrs`;
              horasAplicadas = horasFacturablesBolsa;
              sub = Math.round(horasFacturablesBolsa * valUnit);
            } else {
              const horasFacturablesBolsa = Math.max(bolsaTotal, horasEq);
              cantMostrar = `${horasFacturablesBolsa.toFixed(1)} hrs`;
              horasAplicadas = horasFacturablesBolsa;
              sub = Math.round(horasFacturablesBolsa * valUnit);
            }
            unidadMostrar = 'Horas';
            sumaHorasEquiposConciliadas += horasAplicadas;
          } else {
            const bolsaMes = Math.max(0, parseNumStrict(l.pisoMinimo ?? l.piso_minimo ?? l.horas_minimas ?? l.cantidad_horas) ?? 0);
            const tarifaExtraMes = Math.max(0, parseNumStrict(l.tarifa_hora_extra) ?? 0);
            const horasOpEq = datosEq ? datosEq.horas_op : horasEq;
            const extraHoras = (bolsaMes > 0 && tarifaExtraMes > 0 && horasOpEq > bolsaMes)
              ? (horasOpEq - bolsaMes) * tarifaExtraMes
              : 0;
            sub = Math.round((valUnit * meses) + extraHoras);
            cantMostrar = meses;
            cantidadNumericaExplicit = meses;
            horasAplicadas = 0;
            unidadMostrar = unidRaw || 'Valor Fijo Mensual';
          }
          if (esLineaEq) {
            subtotalEquiposNeto += sub;
          } else {
            subtotalAdicionalesNeto += sub;
          }
        }
      } else if (esDiario) {
        const esLineaOProyRental = Boolean(esProyectoRentalFlag || esLineaRental(l));
        if (esLineaOProyRental && reportsActivos.length === 0 && jornadasItsActivas.length === 0) {
          const diasCalRental = (fechaCorteInicio && fechaCorteFin)
            ? calcularDiasCalendarioUtc(fechaCorteInicio, fechaCorteFin)
            : Math.max(1, Number(l.cantidad_dias || cant || 1));
          const tieneDiasExplicitos = diasArriendoCobrados !== null && diasArriendoCobrados !== undefined && Number(diasArriendoCobrados) > 0;
          const D = tieneDiasExplicitos ? Number(diasArriendoCobrados) : diasCalRental;
          sub = Math.round(D * valUnit);
          cantidadNumericaExplicit = D;
          cantMostrar = `${D} días corridos`;
          unidadMostrar = 'Valor Fijo Diario';
          if (esLineaEq) {
            subtotalEquiposNeto += sub;
          } else {
            subtotalAdicionalesNeto += sub;
          }
        } else {
          eqIdResuelto = esLineaEq ? resolverEquipoParaLinea(l) : null;
          infoUidLinea = esLineaEq ? obtenerDatosConsolidadosPorUidLinea(lUidLinea) : null;
          const datosEq = (esLineaEq && infoUidLinea && infoUidLinea.equiposRelevoIds.length > 1)
            ? infoUidLinea.datosEq
            : ((esLineaEq && esRelevoSecuencialUnicaLinea && datosRelevoConsolidado)
                ? datosRelevoConsolidado
                : (eqIdResuelto ? horasPorEquipoMap.get(eqIdResuelto) : null));
          const datosIts = esLineaEq
            ? ((infoUidLinea && infoUidLinea.equiposRelevoIds.length > 1)
                ? infoUidLinea.datosIts
                : ((esRelevoSecuencialUnicaLinea && datosItsRelevoConsolidado) ? datosItsRelevoConsolidado : buscarDatosItsParaEquipo(l, eqIdResuelto)))
            : null;
          let diasEquipo = 0;
          if (datosEq && datosEq.dias > 0) {
            diasEquipo = (esItsValidado && datosIts && datosIts.dias > datosEq.dias) ? datosIts.dias : datosEq.dias;
          } else if (datosIts && datosIts.dias > 0) {
            diasEquipo = datosIts.dias;
          } else if (reportsActivos.length > 0 && !esMultiEquipo) {
            diasEquipo = diasFaenaGlobal;
          } else if (reportsActivos.length === 0 && jornadasItsActivas.length === 0) {
            diasEquipo = Math.max(1, Number(l.cantidad_dias || cant || 1));
          }
          sub = diasEquipo * valUnit;
          cantidadNumericaExplicit = diasEquipo;
          cantMostrar = `${diasEquipo} d`;
          unidadMostrar = unidRaw || 'Diario';
          if (esLineaEq) {
            subtotalEquiposNeto += sub;
          } else {
            subtotalAdicionalesNeto += sub;
          }
        }
      } else if (esLineaEq || unidU.includes('HORA') || unidU.includes('MINIMA')) {
        eqIdResuelto = esLineaEq ? resolverEquipoParaLinea(l) : null;
        infoUidLinea = esLineaEq ? obtenerDatosConsolidadosPorUidLinea(lUidLinea) : null;
        const datosEq = (esLineaEq && infoUidLinea && infoUidLinea.equiposRelevoIds.length > 1)
          ? infoUidLinea.datosEq
          : ((esLineaEq && esRelevoSecuencialUnicaLinea && datosRelevoConsolidado)
              ? datosRelevoConsolidado
              : (eqIdResuelto ? horasPorEquipoMap.get(eqIdResuelto) : null));
        const datosIts = esLineaEq
          ? ((infoUidLinea && infoUidLinea.equiposRelevoIds.length > 1)
              ? infoUidLinea.datosIts
              : ((esRelevoSecuencialUnicaLinea && datosItsRelevoConsolidado) ? datosItsRelevoConsolidado : buscarDatosItsParaEquipo(l, eqIdResuelto)))
          : null;

        const esSegmentado = Boolean(esCorteSegmentado || modoEdp === 'PARCIAL_AVANCE');
        let hrsAplicar = 0;
        if (datosEq && (datosEq.horas_fact > 0 || datosEq.dias > 0)) {
          hrsAplicar = (!datosEq.tuvoExplicit && !esSegmentado && esItsValidado && datosIts && datosIts.horas_fact > datosEq.horas_fact)
            ? datosIts.horas_fact
            : datosEq.horas_fact;
        } else if (!esSegmentado && datosIts && datosIts.horas_fact > 0) {
          hrsAplicar = datosIts.horas_fact;
        } else if (reportsActivos.length === 0 && jornadasItsActivas.length === 0) {
          if (!esSegmentado && Number(itsRow?.total_horas_report) > 0 && !esMultiEquipo) {
            hrsAplicar = Number(itsRow.total_horas_report);
          } else if (codUnidadLinea === UNIDADES_CANON.HORA_EFECTIVA) {
            hrsAplicar = Math.max(0, parseNumStrict(l.cantidad_horas ?? l.cantidad) ?? 0);
          } else {
            const pisoCot = Math.max(0, parseNumStrict(l.pisoMinimo ?? l.piso_minimo ?? l.horas_minimas ?? l.cantidad_horas) ?? 8);
            const diasCot = Math.max(0, parseNumStrict(l.cantidad_dias ?? cant) ?? 1);
            hrsAplicar = pisoCot * diasCot;
          }
        } else if (!esMultiEquipo && horasPorEquipoMap.size === 0 && totalHorasFacturables > 0) {
          hrsAplicar = totalHorasFacturables;
        } else if (!esMultiEquipo && totalHorasFacturables > 0) {
          hrsAplicar = totalHorasFacturables;
        }

        sub = Math.round(hrsAplicar * valUnit);
        horasAplicadas = hrsAplicar;
        sumaHorasEquiposConciliadas += hrsAplicar;
        cantMostrar = `${hrsAplicar.toFixed(1)} hrs`;
        unidadMostrar = 'Horas';
        subtotalEquiposNeto += sub;
      } else {
        sub = Number(l.subtotal_calculado || l.subtotal || (valUnit * cant));
        subtotalAdicionalesNeto += sub;
      }

      if (esTraslado && (incluirTraslado === false || sub === 0) && lineasFiltradas.length > 1) {
        return;
      }

      const subRedondeado = Math.round(sub);
      subtotalBase += subRedondeado;

      const relevoIdsLinea = (esLineaEq && infoUidLinea && infoUidLinea.equiposRelevoIds.length > 1)
        ? infoUidLinea.equiposRelevoIds
        : (esLineaEq && esRelevoSecuencialUnicaLinea && equiposRelevoIds.length > 1 ? equiposRelevoIds : []);

      lineas_conciliadas.push({
        ...l,
        equipo_asignado_id: eqIdResuelto || l.equipo_asignado_id || null,
        ...(relevoIdsLinea.length > 1 ? { equipos_relevo_ids: relevoIdsLinea } : {}),
        cantidad: esValorFijoPlano ? 1 : (esMensual ? Number(l.cantidad_meses || cant || 1) : cant),
        cantidad_mostrar: cantMostrar,
        unidad_mostrar: unidadMostrar,
        valor_unitario_aplicado: valUnit,
        horas_aplicadas: horasAplicadas,
        subtotal_calculado: subRedondeado
      });

      const conceptoLinea = (l.tipo || l.categoria || l.subcategoria)
        ? `${l.tipo || l.categoria || 'Servicio'}${l.subcategoria ? ' — ' + l.subcategoria : ''}`
        : (l.concepto || l.descripcion || 'Servicio de Izaje');
      detalles_pdf.push({
        concepto: conceptoLinea,
        subtitulo: l.descripcion || '',
        unidad_cobro: unidadMostrar,
        cantidad: cantMostrar,
        cantidad_numerica: cantidadNumericaExplicit !== null ? Number(cantidadNumericaExplicit) : (horasAplicadas > 0 ? Number(horasAplicadas) : (esValorFijoPlano ? 1 : cant)),
        precio_unitario: valUnit,
        monto_subtotal: subRedondeado
      });
    });

    const montoST = (ajustesTesoreria?.sobretiempo_override !== null && ajustesTesoreria?.sobretiempo_override !== undefined)
      ? Number(ajustesTesoreria.sobretiempo_override)
      : 0;
    if (montoST > 0) {
      const stRed = Math.round(montoST);
      subtotalBase += stRed;
      detalles_pdf.push({
        concepto: 'Recargo Horas Sobretiempo / Extensión de Jornada',
        subtitulo: 'Ajuste de sobretiempo autorizado por Tesorería',
        unidad_cobro: 'GL',
        cantidad: 1,
        precio_unitario: stRed,
        monto_subtotal: stRed
      });
    }
  } else if (itsRow && Number(itsRow.total_ingresos_facturables) > 0) {
    subtotalBase = Math.round(Number(itsRow.total_ingresos_facturables));
    const ingHoras = Number(itsRow.total_ingresos_horas || 0);
    const ingFlete = Number(itsRow.total_ingresos_fletes || itsRow.valor_flete_pactado || 0);
    const ingAdicionales = Math.max(0, subtotalBase - Math.round(ingHoras) - Math.round(ingFlete));

    if (ingHoras > 0) {
      subtotalEquiposNeto = Math.round(ingHoras);
      detalles_pdf.push({
        concepto: 'Servicio de Arriendo Operativo de Grúa en Faena',
        subtitulo: `Conciliado según Informe de Término de Servicio ${itsRow.folio_its || ''}`,
        unidad_cobro: 'Horas',
        cantidad: `${totalHorasFacturables.toFixed(1)} hrs`,
        precio_unitario: Number(itsRow.valor_hora_pactado || 0),
        monto_subtotal: Math.round(ingHoras)
      });
    }
    if (ingAdicionales > 0) {
      subtotalAdicionalesNeto += ingAdicionales;
      detalles_pdf.push({
        concepto: 'Servicios Adicionales / Valor Fijo Pactado',
        subtitulo: `Conciliado según Informe de Término de Servicio ${itsRow.folio_its || ''}`,
        unidad_cobro: 'Valor Fijo',
        cantidad: 1,
        precio_unitario: ingAdicionales,
        monto_subtotal: ingAdicionales
      });
    }
    if (ingFlete > 0) {
      subtotalFletesNeto = Math.round(ingFlete);
      detalles_pdf.push({
        concepto: 'Servicio de Traslado / Movilización y Desmovilización (Flete)',
        subtitulo: 'Cargo logístico pactado en cotización',
        unidad_cobro: 'GL',
        cantidad: 1,
        precio_unitario: Math.round(ingFlete),
        monto_subtotal: Math.round(ingFlete)
      });
    }
    if (detalles_pdf.length === 0) {
      detalles_pdf.push({
        concepto: 'Servicio Integral de Izaje y Maquinaria',
        subtitulo: `Conciliado según ${itsRow.folio_its || 'ITS'}`,
        unidad_cobro: 'GL',
        cantidad: 1,
        precio_unitario: subtotalBase,
        monto_subtotal: subtotalBase
      });
    }
  }

  // SPEC-038 INV-EDP-19: Si existen líneas ajustadas pre-emisión en edp_ajustes_v1, prevalecen como fuente única para Web y PDF
  let horasAjustadasOverride = null;
  if (Array.isArray(ajustesTesoreria?.lineas_ajustadas) && ajustesTesoreria.lineas_ajustadas.length > 0) {
    lineas_conciliadas.length = 0;
    detalles_pdf.length = 0;
    subtotalBase = 0;
    subtotalEquiposNeto = 0;
    subtotalFletesNeto = 0;
    subtotalAdicionalesNeto = 0;
    let sumaHorasAj = 0;

    for (const la of ajustesTesoreria.lineas_ajustadas) {
      const valU = Math.round(Number(la.valorUnitario ?? la.valor_unitario ?? la.precio_unitario ?? 0) || 0);
      const cantN = Number(la.cantidad ?? 1);
      const subN = Math.round(Number(la.monto_subtotal ?? la.subtotal_calculado ?? (cantN * valU)) || 0);
      const unidStr = String(la.unidad || la.unidad_cobro || 'GL').trim();
      const unidUp = unidStr.toUpperCase();
      const tipoUp = String(la.tipo || la.categoria || 'EQUIPO').toUpperCase();
      const esHoraAj = unidUp.includes('HORA');
      if (esHoraAj && cantN > 0) sumaHorasAj += cantN;

      subtotalBase += subN;
      if (tipoUp.includes('TRASLADO') || unidUp.includes('TRASLADO') || unidUp.includes('FLETE')) {
        subtotalFletesNeto += subN;
      } else if (tipoUp.includes('GRUA') || tipoUp.includes('GRÚA') || tipoUp.includes('EQUIPO') || tipoUp.includes('CAMION') || tipoUp.includes('PLATAFORMA')) {
        subtotalEquiposNeto += subN;
      } else {
        subtotalAdicionalesNeto += subN;
      }

      lineas_conciliadas.push({
        ...la,
        unidad: unidStr,
        cantidad: cantN,
        valorUnitario: valU,
        valor_unitario_aplicado: valU,
        monto_subtotal: subN,
        subtotal_calculado: subN
      });
      detalles_pdf.push({
        concepto: String(la.descripcion || la.concepto || 'Servicio').trim(),
        subtitulo: String(la.subtitulo || '').trim(),
        unidad_cobro: unidStr,
        cantidad: esHoraAj ? `${Number(cantN).toFixed(1).replace(/\.0$/, '')} hrs` : cantN,
        cantidad_numerica: cantN,
        precio_unitario: valU,
        monto_subtotal: subN
      });
    }
    if (sumaHorasAj > 0) {
      horasAjustadasOverride = Number(sumaHorasAj.toFixed(1));
    }
  }

  // Detalle Jornadas de Izaje
  const { clasificarLineaComercial } = require('./clasificadorLineasComercialesService');
  const tarifaPrincipal = lineasEqList[0] ? Number(lineasEqList[0].valor_unitario || lineasEqList[0].tarifa || lineasEqList[0].precio_unitario || 0) : 0;
  const horasMinimasPrincipal = (() => {
    if (!lineasEqList[0]) return lineasFiltradas.length > 0 ? 0 : 8;
    const l0 = lineasEqList[0];
    const cls0 = clasificarLineaComercial(l0);
    if (['HRS_MES_MIN', 'HORA_EFECTIVA', 'VALOR_FIJO', 'VALOR_FIJO_MENSUAL', 'VALOR_FIJO_DIARIO'].includes(cls0.cod_unidad)) {
      return 0;
    }
    const rawPiso = l0.piso_minimo_horas ?? l0.pisoMinimo ?? l0.horas_minimas;
    if (rawPiso !== undefined && rawPiso !== null && String(rawPiso).trim() !== '' && !Number.isNaN(Number(rawPiso))) {
      return Math.max(0, Number(rawPiso));
    }
    return cls0.cod_unidad === 'HRS_DIA_MIN' ? 8 : 0;
  })();

  const detalle_jornadas = reportsActivos.map((r, idx) => {
    const hIni = Number(r.horometro_inicio) || 0;
    const hFin = Number(r.horometro_termino) || 0;
    const diffHoro = (hFin > hIni) ? Number((hFin - hIni).toFixed(1)) : 0;
    const horasHoroValidas = (diffHoro > 0 && diffHoro <= 24);
    const efectivas = horasHoroValidas ? diffHoro : (parseNumStrict(r.horas_operadas) ?? 0);

    const codUnidadRepDet = normalizarUnidadCanon(r.unidad_cobro || '');
    const esRepNoHorarioDet = esModalidadNoHorariaProyecto || UNIDADES_NO_HORARIAS_CANON.includes(codUnidadRepDet);
    const factExplicitDet = parseNumStrict(r.horas_facturables);
    const fact = esRepNoHorarioDet
      ? 0
      : (factExplicitDet !== null ? Math.max(0, factExplicitDet) : Math.max(0, parseNumStrict(r.horas_operadas) ?? (efectivas || horasMinimasPrincipal)));
    const stExplicitDet = parseNumStrict(r.horas_sobretiempo);
    const st = esRepNoHorarioDet
      ? 0
      : (horasMinimasPrincipal > 0
          ? (stExplicitDet !== null ? Math.max(0, stExplicitDet) : Math.max(0, efectivas - horasMinimasPrincipal))
          : Math.max(0, stExplicitDet ?? 0));

    const eqId = Number(r.id_equipo || 0);
    const eqMatch = lineas_conciliadas.find(lc =>
      (Number(lc.equipo_asignado_id) === eqId || (Array.isArray(lc.equipos_relevo_ids) && lc.equipos_relevo_ids.includes(eqId))) &&
      esLineaEquipoEdp(lc)
    );
    const tarHora = eqMatch ? Number(eqMatch.valor_unitario_aplicado || 0) : tarifaPrincipal;
    const subFila = esRepNoHorarioDet ? 0 : Math.round(fact * tarHora);

    return {
      ...r,
      dia: r.dia_correlativo || (idx + 1),
      dia_correlativo: r.dia_correlativo || (idx + 1),
      fecha: r.fecha_reporte ? new Date(r.fecha_reporte).toISOString().split('T')[0] : '',
      fecha_reporte: r.fecha_reporte,
      patente: r.patente || r.equipo_patente || 'S/P',
      modelo_equipo: r.equipo_modelo || r.modelo || 'Grúa',
      horas_operadas: Number(efectivas.toFixed(1)),
      horas_efectivas: Number(efectivas.toFixed(1)),
      horas_minimas: horasMinimasPrincipal,
      horas_facturables: Number(fact.toFixed(1)),
      horas_sobretiempo: Number(st.toFixed(1)),
      tarifa_hora: tarHora,
      subtotal_neto: subFila
    };
  });

  const descuentoMonto = Math.max(0, Math.round(Number(ajustesTesoreria?.descuento_tesoreria ?? ajustesTesoreria?.descuento_global ?? 0)));
  const montoST = (ajustesTesoreria?.sobretiempo_override !== null && ajustesTesoreria?.sobretiempo_override !== undefined)
    ? Number(ajustesTesoreria.sobretiempo_override)
    : 0;

  // Cuadro acumulativo multi-EDP (SPEC-139 / REQ-1190)
  const montoDescuentoEdpsPrevios = Math.max(
    0,
    Math.round(
      Number(montoDescuentoEdpAnteriores || 0) ||
      (Array.isArray(edpsAnteriores) ? edpsAnteriores.reduce((acc, e) => acc + Number(e.monto_neto || 0), 0) : 0)
    )
  );
  let subtotalBaseAcumulado = Math.round(subtotalBase);
  let montoNetoLiquidado = 0;

  if (modoEdp === 'PARCIAL_AVANCE') {
    // En avance parcial sobre reportes seleccionados, subtotalBase corresponde al neto de este corte
    montoNetoLiquidado = Math.max(0, Math.round(subtotalBase - descuentoMonto));
    // El acumulado de obra a la fecha es lo previo facturado + lo de este corte
    subtotalBaseAcumulado = montoNetoLiquidado + montoDescuentoEdpsPrevios;
  } else {
    // En cierre mensual o global con bolsa mínima, subtotalBase representa el total acumulado de la obra
    montoNetoLiquidado = Math.max(0, Math.round(subtotalBaseAcumulado - descuentoMonto - montoDescuentoEdpsPrevios));
  }

  const montoIvaLiquidado = Math.round(montoNetoLiquidado * 0.19);
  const montoTotalLiquidado = montoNetoLiquidado + montoIvaLiquidado;

  const horasFactConsolidado = horasAjustadasOverride !== null
    ? horasAjustadasOverride
    : (esModalidadNoHorariaProyecto ? 0 : Math.max(totalHorasFacturables, sumaHorasEquiposConciliadas));
  const totalSobretiempoConsolidado = esModalidadNoHorariaProyecto ? 0 : totalSobretiempo;

  const cuadroAcumulativo = {
    modo_edp: modoEdp,
    es_edp_parcial: modoEdp === 'PARCIAL_AVANCE',
    excepcion_piso_minimo: Boolean(excepcionPisoMinimo),
    motivo_excepcion: motivoExcepcion || null,
    monto_acumulado_obra_neto: subtotalBaseAcumulado,
    monto_descuento_edp_anteriores: montoDescuentoEdpsPrevios,
    edps_anteriores: edpsAnteriores || [],
    tiene_edps_anteriores: montoDescuentoEdpsPrevios > 0 || (Array.isArray(edpsAnteriores) && edpsAnteriores.length > 0),
    liquido_neto_edp: montoNetoLiquidado,
    iva_19: montoIvaLiquidado,
    total_bruto: montoTotalLiquidado
  };

  const diasRentalTotales = (esProyectoRentalFlag && reportsActivos.length === 0)
    ? ((diasArriendoCobrados !== null && diasArriendoCobrados !== undefined && Number(diasArriendoCobrados) > 0)
        ? Number(diasArriendoCobrados)
        : ((fechaCorteInicio && fechaCorteFin) ? calcularDiasCalendarioUtc(fechaCorteInicio, fechaCorteFin) : Math.max(reportsActivos.length, 1)))
    : Math.max(reportsActivos.length, 1);

  const resumen_financiero = {
    total_horas_operadas: Number(totalHorasOperadas.toFixed(1)),
    total_horas_facturables: Number(horasFactConsolidado.toFixed(1)),
    total_horas_sobretiempo: Number(totalSobretiempoConsolidado.toFixed(1)),
    subtotal_equipos_neto: subtotalEquiposNeto,
    subtotal_fletes_neto: subtotalFletesNeto,
    subtotal_adicionales_neto: subtotalAdicionalesNeto,
    monto_sobretiempo_neto: montoST,
    descuento_tesoreria: descuentoMonto,
    subtotal_base: subtotalBaseAcumulado,
    monto_acumulado_obra_neto: subtotalBaseAcumulado,
    monto_descuento_edp_anteriores: montoDescuentoEdpsPrevios,
    edps_anteriores: edpsAnteriores || [],
    total_neto: montoNetoLiquidado,
    monto_neto: montoNetoLiquidado,
    iva_19: montoIvaLiquidado,
    monto_iva: montoIvaLiquidado,
    total_bruto: montoTotalLiquidado,
    monto_total: montoTotalLiquidado,
    cuadro_acumulativo: cuadroAcumulativo,
    // Compatibilidad retroactiva con vistas
    monto_equipos_neto: subtotalEquiposNeto,
    monto_flete_neto: subtotalFletesNeto,
    monto_otros_neto: subtotalAdicionalesNeto,
    dias_totales: diasRentalTotales,
    horas_facturables_totales: Number(horasFactConsolidado.toFixed(1)),
    horas_sobretiempo_totales: Number(totalSobretiempoConsolidado.toFixed(1))
  };

  return {
    modalidad,
    resumen_financiero,
    detalle_jornadas,
    detalle_traslados,
    lineas_conciliadas,
    detalles_pdf,
    subtotal_base: subtotalBaseAcumulado,
    descuento_monto: descuentoMonto,
    monto_acumulado_obra_neto: subtotalBaseAcumulado,
    monto_descuento_edp_anteriores: montoDescuentoEdpsPrevios,
    edps_anteriores: edpsAnteriores || [],
    monto_neto: montoNetoLiquidado,
    monto_iva: montoIvaLiquidado,
    monto_total: montoTotalLiquidado,
    cuadro_acumulativo: cuadroAcumulativo,
    total_horas_facturables: Number(horasFactConsolidado.toFixed(1)),
    total_sobretiempo: Number(totalSobretiempoConsolidado.toFixed(1))
  };
}

// -----------------------------------------------------------------------------
// 7. CALCULO UNIFICADO CANONICO DE LIQUIDACION PROYECTO (ITS, EDP, WEB, PDF)
// -----------------------------------------------------------------------------

/**
 * CALCULO UNIFICADO CANONICO DE LIQUIDACION PROYECTO (ITS, EDP, WEB, PDF)
 * SSOT único en Backend para Estado de Pago e Informe de Término de Servicio.
 * Aplica las 4 Reglas Constitucionales de Negocio:
 * 1. Invariante de Cobro Único y Fletes (Regla 50/50).
 * 2. Inmunidad del Rigger / Personal Secundario (No degrada grúa por hora a Valor Fijo).
 * 3. Liquidación de Jornadas de Izaje (Horómetros reales, pisos contractuales, sobretiempos).
 * 4. Matemática Financiera Legal Chile (CLP entero, Neto, IVA 19%, Total Bruto).
 * 
 * @param {number|string} idProyecto - Identificador del proyecto.
 * @param {object} dbPool - Pool o cliente PostgreSQL.
 * @param {object} [options] - Parámetros u overrides opcionales (ej. ajustesTesoreria).
 * @returns {Promise<object>} Estructura canónica unificada.
 */
async function calcularLiquidacionProyecto(idProyecto, dbPool, options = {}) {
  const idProy = Number(idProyecto);
  if (!idProy || isNaN(idProy)) {
    throw new Error('id_proyecto es requerido y debe ser numérico');
  }

  const pRes = await dbPool.query(`
    SELECT 
      p.id_proyecto, p.codi_proyecto, p.nombre_proyecto, p.id_proyecto_estado, p.id_empresa, p.json_field,
      p.fecha_plan_ini, p.fecha_plan_fin,
      COALESCE(clt.razon_social, clt.name_empresa, p.json_field->'crm_v1'->>'cliente_nombre', 'Cliente Mandante') AS cliente_nombre,
      COALESCE(clt.rut_empresa, p.json_field->'crm_v1'->>'cliente_rut', '') AS cliente_rut,
      COALESCE(p.json_field->'crm_v1'->>'obra_nombre', p.json_field->>'obra_nombre', p.nombre_proyecto) AS obra_nombre,
      COALESCE(p.json_field->'crm_v1'->>'obra_direccion', p.json_field->>'obra_direccion', 'En Faena') AS obra_direccion
    FROM tpry_proyecto p
    LEFT JOIN tpar_empresas clt ON p.id_empresa_cliente = clt.id_empresa
    WHERE p.id_proyecto = $1;
  `, [idProy]);

  if (pRes.rows.length === 0) {
    throw new Error(`Proyecto #${idProy} no encontrado`);
  }
  const proyecto = pRes.rows[0];
  const jf = proyecto.json_field || {};
  const crmV1 = jf.crm_v1 || {};

  // PLAN DE CONTINGENCIA: Desconexión de tabla congelada tpry_linea_servicio para preservar modelo comercial vigente de PROD
  const lineasRaw = crmV1.lineas_operativas_vigentes || crmV1.lineas_servicio || jf.snapshot_comercial?.lines || jf.lines || [];
  const esProyRental = esProyectoRental(proyecto, lineasRaw);

  let actaRow = null;
  if (esProyRental) {
    try {
      const actaRes = await dbPool.query(`
        SELECT
          to_char(fecha_entrega AT TIME ZONE 'America/Santiago', 'YYYY-MM-DD') AS fecha_entrega,
          to_char(fecha_retiro AT TIME ZONE 'America/Santiago', 'YYYY-MM-DD') AS fecha_retiro
        FROM tope_acta_plataforma
        WHERE id_proyecto = $1
        ORDER BY id_acta DESC
        LIMIT 1;
      `, [idProy]);
      actaRow = actaRes.rows[0] || null;
    } catch (_) {}
  }

  let equiposRelacionales = [];
  try {
    const eqRelRes = await dbPool.query(`
      SELECT re.*,
             to_char(re.fecha_plan_ini AT TIME ZONE 'America/Santiago', 'YYYY-MM-DD') AS fecha_ini_cl,
             to_char(re.fecha_plan_fin AT TIME ZONE 'America/Santiago', 'YYYY-MM-DD') AS fecha_fin_cl,
             e.patente, e.tipo_equipo, e.modelo
      FROM tpry_rel_equipo re
      LEFT JOIN tequ_equipo e ON re.id_equipo = e.id_equipo
      WHERE re.id_proyecto = $1
        AND COALESCE(re.activo, true) = true
      ORDER BY re.fecha_plan_ini ASC NULLS LAST, re.id_rel_equipo ASC;
    `, [idProy]);
    equiposRelacionales = eqRelRes.rows || [];
  } catch (_) {}

  const repRes = await dbPool.query(`
    SELECT 
      r.id_reporte_avance, r.id_proyecto, r.id_edp, r.id_equipo, r.dia_correlativo, r.fecha_reporte,
      r.horas_operadas, r.horas_facturables, r.horas_sobretiempo,
      r.horometro_inicio, r.horometro_termino,
      r.cliente_nombre, r.cliente_cargo, r.estado_reporte,
      r.cliente_firma_canvas_base64, r.id_doc_firma_cliente, r.token_report, r.codigo_validacion_fes,
      r.fecha_inicio_servicio, r.fecha_termino_servicio, r.ajustes_analista,
      COALESCE(r.es_reporte_interno, false) AS es_reporte_interno,
      COALESCE(e.patente, 'S/P') AS patente,
      COALESCE(e.modelo, 'Grúa') AS equipo_modelo,
      COALESCE(e.tipo_equipo, 'Grúa') AS tipo_equipo
    FROM tedp_reporte_avance r
    LEFT JOIN tequ_equipo e ON r.id_equipo = e.id_equipo
    WHERE r.id_proyecto = $1 AND COALESCE(r.estado_reporte, '') != 'ANULADO'
      AND COALESCE(r.es_reporte_interno, false) = false
    ORDER BY r.fecha_reporte ASC, r.dia_correlativo ASC, r.id_reporte_avance ASC;
  `, [idProy]);
  const reports = repRes.rows || [];

  let viajes = [];
  try {
    const vjRes = await dbPool.query(`
      SELECT 
        ld.id_log_desplazamiento, ld.id_proyecto, ld.id_equipo, ld.tipo_trayecto, ld.estado_trayecto,
        ld.fecha_salida_patio, ld.fecha_llegada_faena, ld.fecha_salida_faena, ld.fecha_llegada_patio
      FROM tequ_log_desplazamiento ld
      WHERE ld.id_proyecto = $1
      ORDER BY ld.id_log_desplazamiento ASC;
    `, [idProy]);
    viajes = vjRes.rows || [];
  } catch (_) {}

  let itsRow = null;
  let itsJornadas = [];
  try {
    const itsRes = await dbPool.query(`
      SELECT * FROM tits_informe_termino WHERE id_proyecto = $1 ORDER BY version DESC, id_its DESC LIMIT 1;
    `, [idProy]);
    if (itsRes.rows.length > 0) {
      itsRow = itsRes.rows[0];
      const jRes = await dbPool.query(`
        SELECT j.*,
               COALESCE(eq.tipo_equipo, '') AS tipo_equipo,
               COALESCE(eq.modelo, j.tipo_servicio, '') AS equipo_modelo
        FROM tits_jornada_detalle j
        LEFT JOIN tequ_equipo eq ON (j.id_equipo IS NOT NULL AND eq.id_equipo = j.id_equipo)
        WHERE j.id_its = $1 AND COALESCE(j.es_oculta, false) = false
        ORDER BY j.orden ASC, j.fecha ASC;
      `, [itsRow.id_its]);
      itsJornadas = jRes.rows || [];

      // Incorporar jornadas operativas de ITS que no se registraron en tedp_reporte_avance
      const existingRepIds = new Set(reports.map(r => Number(r.id_reporte_avance)).filter(Boolean));
      const existingFechasEquipos = new Set(reports.map(r => `${r.fecha_reporte ? new Date(r.fecha_reporte).toISOString().split('T')[0] : ''}_${r.id_equipo || ''}`));
      itsJornadas.forEach((j, idx) => {
        const isTraslado = esJornadaTraslado(j) || (j.tipo_servicio && j.tipo_servicio.toLowerCase().includes('flete'));
        const isViaje = j.tipo_servicio === 'Registro de Viaje';
        const isRiggerPersonal = String(j.patente || '').toUpperCase() === 'PERSONAL' || String(j.tipo_servicio || '').toUpperCase().includes('RIGGER');
        const fStr = j.fecha ? new Date(j.fecha).toISOString().split('T')[0] : '';
        const fKey = `${fStr}_${j.id_equipo || ''}`;
        if (!isTraslado && !isViaje && !isRiggerPersonal) {
          if ((j.id_reporte_avance && !existingRepIds.has(Number(j.id_reporte_avance))) || (!j.id_reporte_avance && !existingFechasEquipos.has(fKey))) {
            reports.push({
              id_reporte_avance: j.id_reporte_avance || (1000 + idx + 1),
              id_equipo: j.id_equipo || null,
              dia_correlativo: j.orden || (reports.length + 1),
              fecha_reporte: j.fecha,
              horas_operadas: Number(j.horas_report || 0),
              horas_facturables: Number(j.horas_report || 0),
              horas_sobretiempo: 0,
              horometro_inicio: j.horometro_inicio || 0,
              horometro_termino: j.horometro_termino || 0,
              cliente_nombre: j.cliente_nombre || 'Supervisor Mandante',
              cliente_cargo: j.cliente_cargo || 'ITO',
              estado_reporte: 'VALIDADO_ANALISTA',
              patente: j.patente || 'GRÚA',
              equipo_modelo: j.equipo_modelo || j.tipo_servicio || 'Grúa',
              tipo_equipo: j.tipo_equipo || ''
            });
            if (j.id_reporte_avance) existingRepIds.add(Number(j.id_reporte_avance));
            existingFechasEquipos.add(fKey);
          }
        }
      });
    }
  } catch (_) {}

  let edpsExistentes = [];
  try {
    const edpRes = await dbPool.query(`
      SELECT 
        e.id_edp, e.id_proyecto, e.numero_edp, e.correlativo_edp, e.tipo_emision,
        e.cerrar_ot_al_facturar, e.excepcion_piso_minimo, e.motivo_excepcion,
        e.monto_subtotal_base, e.descuento_tesoreria, e.motivo_descuento,
        e.monto_neto, e.monto_total, e.monto_acumulado_obra_neto, e.monto_descuento_edp_anteriores,
        e.edps_anteriores_json, e.fecha_corte_inicio, e.fecha_corte_fin, e.dias_arriendo_cobrados,
        e.folio_factura_erp, e.estado_edp, e.id_user_firma_1, e.incluir_traslado, e.snapshot_conciliacion_json,
        COALESCE(e.edicion_manual_lineas, false) AS edicion_manual_lineas,
        e.dias_respaldados_override,
        e.horas_facturables_override,
        e.horas_sobretiempo_override,
        e.monto_sobretiempo_override,
        COALESCE(e.incluir_anexos_dossier, true) AS incluir_anexos_dossier
      FROM tedp_estado_pago e
      WHERE e.id_proyecto = $1 AND COALESCE(e.estado_edp, '') != 'ANULADO'
      ORDER BY e.correlativo_edp ASC, e.id_edp ASC;
    `, [idProy]);
    edpsExistentes = edpRes.rows || [];
  } catch (_) {
    try {
      const edpResMid = await dbPool.query(`
        SELECT 
          e.id_edp, e.id_proyecto, e.numero_edp, e.correlativo_edp, e.tipo_emision,
          e.cerrar_ot_al_facturar, e.excepcion_piso_minimo, e.motivo_excepcion,
          e.monto_subtotal_base, e.descuento_tesoreria, e.motivo_descuento,
          e.monto_neto, e.monto_total, e.monto_acumulado_obra_neto, e.monto_descuento_edp_anteriores,
          e.edps_anteriores_json, e.fecha_corte_inicio, e.fecha_corte_fin, e.dias_arriendo_cobrados,
          e.folio_factura_erp, e.estado_edp, e.id_user_firma_1, e.incluir_traslado, e.snapshot_conciliacion_json,
          COALESCE(e.edicion_manual_lineas, false) AS edicion_manual_lineas,
          e.dias_respaldados_override,
          NULL::numeric AS horas_facturables_override,
          NULL::numeric AS horas_sobretiempo_override,
          NULL::numeric AS monto_sobretiempo_override,
          COALESCE(e.incluir_anexos_dossier, true) AS incluir_anexos_dossier
        FROM tedp_estado_pago e
        WHERE e.id_proyecto = $1 AND COALESCE(e.estado_edp, '') != 'ANULADO'
        ORDER BY e.correlativo_edp ASC, e.id_edp ASC;
      `, [idProy]);
      edpsExistentes = edpResMid.rows || [];
    } catch (_2) {
      try {
        const edpResFallback = await dbPool.query(`
          SELECT 
            e.id_edp, e.id_proyecto, e.numero_edp, e.correlativo_edp, e.tipo_emision,
            e.cerrar_ot_al_facturar, e.excepcion_piso_minimo, e.motivo_excepcion,
            e.monto_subtotal_base, e.descuento_tesoreria, e.motivo_descuento,
            e.monto_neto, e.monto_total, e.monto_acumulado_obra_neto, e.monto_descuento_edp_anteriores,
            e.edps_anteriores_json, e.fecha_corte_inicio, e.fecha_corte_fin, e.dias_arriendo_cobrados,
            e.folio_factura_erp, e.estado_edp, e.id_user_firma_1, e.incluir_traslado, e.snapshot_conciliacion_json,
            false AS edicion_manual_lineas,
            NULL::integer AS dias_respaldados_override,
            NULL::numeric AS horas_facturables_override,
            NULL::numeric AS horas_sobretiempo_override,
            NULL::numeric AS monto_sobretiempo_override,
            true AS incluir_anexos_dossier
          FROM tedp_estado_pago e
          WHERE e.id_proyecto = $1 AND COALESCE(e.estado_edp, '') != 'ANULADO'
          ORDER BY e.correlativo_edp ASC, e.id_edp ASC;
        `, [idProy]);
        edpsExistentes = edpResFallback.rows || [];
      } catch (_3) {}
    }
  }

  let modoEdp = options.modoEdp || 'CIERRE_MENSUAL';
  let excepcionPisoMinimo = Boolean(options.excepcionPisoMinimo);
  let motivoExcepcion = options.motivoExcepcion || '';
  let edpsAnteriores = [];
  let montoDescuentoEdpAnteriores = 0;
  let targetEdp = null;

  if (options.idEdp) {
    const foundEdp = edpsExistentes.find(e => Number(e.id_edp) === Number(options.idEdp));
    if (foundEdp) {
      targetEdp = foundEdp;
      modoEdp = foundEdp.tipo_emision || modoEdp;
      excepcionPisoMinimo = foundEdp.excepcion_piso_minimo !== undefined ? Boolean(foundEdp.excepcion_piso_minimo) : excepcionPisoMinimo;
      motivoExcepcion = foundEdp.motivo_excepcion || motivoExcepcion;
      if (modoEdp === 'PARCIAL_AVANCE') {
        edpsAnteriores = [];
        montoDescuentoEdpAnteriores = 0;
      } else {
        edpsAnteriores = edpsExistentes.filter(e =>
          (Number(e.correlativo_edp) < Number(foundEdp.correlativo_edp) || Number(e.id_edp) < Number(foundEdp.id_edp)) &&
          ['FACTURADO_CONFORME', 'EN_CONTABILIDAD'].includes(e.estado_edp)
        );
        montoDescuentoEdpAnteriores = Number(foundEdp.monto_descuento_edp_anteriores) ||
          edpsAnteriores.reduce((acc, e) => acc + Number(e.monto_neto || 0), 0);
      }
    }
  } else if (modoEdp === 'PARCIAL_AVANCE') {
    // INV-EDP-09: Los cortes de avance parcial no descuentan facturación de EDPs anteriores
    edpsAnteriores = [];
    montoDescuentoEdpAnteriores = 0;
  } else if (options.reportesIdsSeleccionados && Array.isArray(options.reportesIdsSeleccionados)) {
    edpsAnteriores = edpsExistentes.filter(e => ['FACTURADO_CONFORME', 'EN_CONTABILIDAD'].includes(e.estado_edp));
    montoDescuentoEdpAnteriores = edpsAnteriores.reduce((acc, e) => acc + Number(e.monto_neto || 0), 0);
  } else {
    edpsAnteriores = edpsExistentes.filter(e => ['FACTURADO_CONFORME', 'EN_CONTABILIDAD'].includes(e.estado_edp));
    montoDescuentoEdpAnteriores = edpsAnteriores.reduce((acc, e) => acc + Number(e.monto_neto || 0), 0);
  }

  // INV-EDP-4: Obtener fletes cobrados en cortes anteriores para evitar duplicidad de cobro en cortes parciales
  let fletesCobradosAnteriores = [];
  if (edpsAnteriores.length > 0) {
    try {
      const prevEdpIds = edpsAnteriores.map(e => Number(e.id_edp)).filter(Boolean);
      if (prevEdpIds.length > 0) {
        const flRes = await dbPool.query(`
          SELECT id_edp, concepto, monto_subtotal
          FROM tedp_estado_pago_detalle
          WHERE id_edp = ANY($1::bigint[])
            AND (concepto ILIKE '%flete%' OR concepto ILIKE '%traslado%');
        `, [prevEdpIds]);
        fletesCobradosAnteriores = flRes.rows || [];
      }
    } catch (_) {}
  }

  // Filtrado de reportes si se especifica idEdp o reportesIdsSeleccionados
  let reportsParaConciliar = reports;
  if (options.idEdp && targetEdp) {
    let repsPuenteIds = new Set();
    try {
      const pRes = await dbPool.query(
        `SELECT id_reporte_avance FROM tedp_estado_pago_reporte WHERE id_edp = $1`,
        [targetEdp.id_edp]
      );
      repsPuenteIds = new Set((pRes.rows || []).map(x => Number(x.id_reporte_avance)));
    } catch (_) {}

    // INV-EDP-1 & INV-EDP-2: Circunscrito estrictamente a los días del EDP (sin fallback a toda la OT)
    reportsParaConciliar = reports.filter(r => 
      Number(r.id_edp) === Number(targetEdp.id_edp) || repsPuenteIds.has(Number(r.id_reporte_avance))
    );
  } else if (options.reportesIdsSeleccionados && Array.isArray(options.reportesIdsSeleccionados)) {
    const idSet = new Set(options.reportesIdsSeleccionados.map(Number));
    reportsParaConciliar = reports.filter(r => idSet.has(Number(r.id_reporte_avance)));
  }

  const ajustesTesoreria = options.ajustesTesoreria || null;

  // SPEC-038 INV-EDP-14, INV-EDP-21 & INV-EDP-28: Leer líneas persistidas de tedp_estado_pago_detalle cuando exista
  // edicion_manual_lineas === true O cuando el EDP ya esté sellado con Firma Hito 1 FES (inmutable);
  // ignorar filas sintéticas placeholder ('Servicio Operacional y Arriendo de Grúa según liquidación aprobada').
  let detallesPersistidosManuales = [];
  const tieneEdicionManualTarget = Boolean(
    targetEdp?.edicion_manual_lineas === true ||
    targetEdp?.snapshot_conciliacion_json?.edicion_manual_lineas === true
  );
  const targetEdpSelladoFes = Boolean(
    targetEdp?.id_user_firma_1 &&
    !['BORRADOR', 'OBSERVADO_CONTABILIDAD', 'ANULADO'].includes(String(targetEdp?.estado_edp || 'BORRADOR').toUpperCase())
  );
  if (targetEdp?.id_edp) {
    try {
      const detPersRes = await dbPool.query(
        `SELECT * FROM tedp_estado_pago_detalle WHERE id_edp = $1 ORDER BY orden_linea ASC, id_edp_detalle ASC;`,
        [targetEdp.id_edp]
      );
      const rawDetPers = detPersRes.rows || [];
      const esPlaceholderRow = (r) => {
        const cLow = String(r?.concepto || '').toLowerCase();
        return cLow.includes('servicio operacional y arriendo de grúa según liquidación aprobada') ||
          cLow.includes('servicio operacional y arriendo de grua segun liquidacion aprobada');
      };
      const detSinPlaceholder = tieneEdicionManualTarget
        ? rawDetPers
        : rawDetPers.filter(r => !esPlaceholderRow(r));
      if ((tieneEdicionManualTarget || targetEdpSelladoFes) && detSinPlaceholder.length > 0) {
        detallesPersistidosManuales = detSinPlaceholder;
      }
    } catch (_) {}
  }

  const toIsoDateRental = (v) => {
    if (!v) return null;
    if (v instanceof Date && !isNaN(v.getTime())) return v.toISOString().slice(0, 10);
    const m = String(v).trim().match(/^(\d{4}-\d{2}-\d{2})/);
    return m ? m[1] : null;
  };
  const fIniRental =
    toIsoDateRental(options.fechaCorteInicio) ||
    toIsoDateRental(targetEdp?.fecha_corte_inicio) ||
    toIsoDateRental(actaRow?.fecha_entrega) ||
    toIsoDateRental(crmV1.fecha_hora_inicio) ||
    toIsoDateRental(proyecto.fecha_plan_ini) ||
    new Date().toISOString().slice(0, 10);
  const fFinRental =
    toIsoDateRental(options.fechaCorteFin) ||
    toIsoDateRental(targetEdp?.fecha_corte_fin) ||
    toIsoDateRental(actaRow?.fecha_retiro) ||
    toIsoDateRental(crmV1.fecha_hora_termino) ||
    toIsoDateRental(proyecto.fecha_plan_fin) ||
    fIniRental;
  const diasCalRental = calcularDiasCalendarioUtc(fIniRental, fFinRental);
  const diasOverrideMotor = (
    targetEdp?.dias_respaldados_override !== null &&
    targetEdp?.dias_respaldados_override !== undefined &&
    String(targetEdp.dias_respaldados_override).trim() !== '' &&
    !Number.isNaN(Number(targetEdp.dias_respaldados_override))
  )
    ? Math.max(0, Math.round(Number(targetEdp.dias_respaldados_override)))
    : null;
  const diasCobradosOpt = (options.diasArriendoCobrados !== null && options.diasArriendoCobrados !== undefined && Number(options.diasArriendoCobrados) > 0)
    ? Number(options.diasArriendoCobrados)
    : (diasOverrideMotor !== null
        ? diasOverrideMotor
        : ((targetEdp?.dias_arriendo_cobrados !== null && targetEdp?.dias_arriendo_cobrados !== undefined && Number(targetEdp.dias_arriendo_cobrados) > 0)
            ? Number(targetEdp.dias_arriendo_cobrados)
            : null));
  const diasCobradosEfectivos = diasCobradosOpt !== null ? diasCobradosOpt : diasCalRental;

  const conciliacion = conciliarEdpProyectoCanonica({
    lineasRaw,
    reports: reportsParaConciliar,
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
    esCorteSegmentado: Boolean(options.idEdp || options.reportesIdsSeleccionados || options.esCorteSegmentado),
    naturalezaEdp: targetEdp?.naturaleza_edp || options.naturalezaEdp || 'DE_COBRO',
    fletesCobradosAnteriores,
    incluirTraslado: options.incluirTraslado !== undefined
      ? Boolean(options.incluirTraslado)
      : (targetEdp?.incluir_traslado !== undefined ? Boolean(targetEdp.incluir_traslado) : true),
    esProyectoRentalFlag: esProyRental,
    fechaCorteInicio: fIniRental,
    fechaCorteFin: fFinRental,
    diasArriendoCobrados: diasCobradosOpt
  });

  const esUnidadHorariaManualEdp = (uRaw) => {
    const u = String(uRaw || '').toUpperCase();
    return (u.includes('HORA') || u.includes('HRS')) &&
      !['TRASLADO', 'FLETE', 'FIJO', 'ALZADA'].some(k => u.includes(k));
  };

  if (detallesPersistidosManuales.length > 0) {
    let sumaHorasManuales = 0;
    const detallesManualPdf = detallesPersistidosManuales.map(d => {
      const unid = String(d.unidad_cobro || 'Horas').trim();
      const rawCant = d.cantidad !== undefined && d.cantidad !== null ? parseFloat(String(d.cantidad).replace(',', '.')) : 1;
      const cantNum = Number.isNaN(rawCant) ? 0 : Number(rawCant);
      const esHrs = esUnidadHorariaManualEdp(unid);
      if (esHrs) {
        sumaHorasManuales += cantNum;
      }
      return {
        concepto: d.concepto || 'Servicio de Izaje',
        subtitulo: d.subtitulo || '',
        unidad_cobro: unid,
        cantidad: esHrs ? `${cantNum.toFixed(1)} hrs` : cantNum,
        cantidad_numerica: cantNum,
        precio_unitario: Number(d.precio_unitario || 0),
        monto_subtotal: Math.round(Number(d.monto_subtotal || 0)),
        subtotal_manual: Boolean(d.subtotal_manual)
      };
    });
    const subtotalManual = detallesManualPdf.reduce((acc, d) => acc + Number(d.monto_subtotal || 0), 0);
    const descManual = Math.max(0, Math.round(Number(targetEdp?.descuento_tesoreria ?? conciliacion.descuento_monto ?? 0)));
    const netoManual = Math.max(0, subtotalManual - descManual);
    const ivaManual = Math.round(netoManual * 0.19);
    const totalManual = netoManual + ivaManual;
    const horasManualConsolidado = Number(sumaHorasManuales.toFixed(2));
    conciliacion.detalles_pdf = detallesManualPdf;
    conciliacion.lineas_conciliadas = detallesPersistidosManuales.map((d, idx) => {
      const unid = String(d.unidad_cobro || 'Horas').trim();
      const rawCant = d.cantidad !== undefined && d.cantidad !== null ? parseFloat(String(d.cantidad).replace(',', '.')) : 1;
      const cantNum = Number.isNaN(rawCant) ? 0 : Number(rawCant);
      const valU = Number(d.precio_unitario || 0);
      const sub = Math.round(Number(d.monto_subtotal || 0));
      const esSubMan = Boolean(d.subtotal_manual);
      return {
        orden_linea: d.orden_linea || (idx + 1),
        tipo: d.tipo_item || 'EQUIPO',
        concepto: d.concepto || 'Servicio de Izaje',
        descripcion: d.concepto || 'Servicio de Izaje',
        subtitulo: d.subtitulo || '',
        unidad: unid,
        unidad_cobro: unid,
        cantidad: cantNum,
        valorUnitario: valU,
        valor_unitario: valU,
        valor_unitario_aplicado: valU,
        precio_unitario: valU,
        monto_subtotal: sub,
        subtotal_calculado: sub,
        subtotal_manual: esSubMan,
        _subtotalManual: esSubMan,
        _edicionManualRelacional: true
      };
    });
    if (targetEdpSelladoFes && targetEdp?.snapshot_conciliacion_json?.modalidad) {
      conciliacion.modalidad = targetEdp.snapshot_conciliacion_json.modalidad;
    }
    conciliacion.resumen_financiero.subtotal_base = subtotalManual;
    conciliacion.resumen_financiero.descuento_tesoreria = descManual;
    conciliacion.resumen_financiero.total_neto = netoManual;
    conciliacion.resumen_financiero.monto_neto = netoManual;
    conciliacion.resumen_financiero.iva_19 = ivaManual;
    conciliacion.resumen_financiero.monto_iva = ivaManual;
    conciliacion.resumen_financiero.total_bruto = totalManual;
    conciliacion.resumen_financiero.monto_total = totalManual;
    conciliacion.resumen_financiero.horas_facturables_totales = horasManualConsolidado;
    conciliacion.resumen_financiero.total_horas_facturables = horasManualConsolidado;
    conciliacion.resumen_financiero.horas_sobretiempo_totales = 0;
    conciliacion.resumen_financiero.total_horas_sobretiempo = 0;
    conciliacion.resumen_financiero.monto_sobretiempo_neto = 0;
  }

  if (
    targetEdp?.horas_facturables_override !== null &&
    targetEdp?.horas_facturables_override !== undefined &&
    String(targetEdp.horas_facturables_override).trim() !== '' &&
    !Number.isNaN(Number(targetEdp.horas_facturables_override))
  ) {
    const hrsOvr = Math.max(0, Number(Number(targetEdp.horas_facturables_override).toFixed(2)));
    conciliacion.resumen_financiero.horas_facturables_totales = hrsOvr;
    conciliacion.resumen_financiero.total_horas_facturables = hrsOvr;
  }
  if (
    targetEdp?.horas_sobretiempo_override !== null &&
    targetEdp?.horas_sobretiempo_override !== undefined &&
    String(targetEdp.horas_sobretiempo_override).trim() !== '' &&
    !Number.isNaN(Number(targetEdp.horas_sobretiempo_override))
  ) {
    const stOvr = Math.max(0, Number(Number(targetEdp.horas_sobretiempo_override).toFixed(2)));
    conciliacion.resumen_financiero.horas_sobretiempo_totales = stOvr;
    conciliacion.resumen_financiero.total_horas_sobretiempo = stOvr;
  }
  if (
    targetEdp?.monto_sobretiempo_override !== null &&
    targetEdp?.monto_sobretiempo_override !== undefined &&
    String(targetEdp.monto_sobretiempo_override).trim() !== '' &&
    !Number.isNaN(Number(targetEdp.monto_sobretiempo_override))
  ) {
    conciliacion.resumen_financiero.monto_sobretiempo_neto = Math.max(0, Math.round(Number(targetEdp.monto_sobretiempo_override)));
  }

  if (
    targetEdp?.dias_respaldados_override !== null &&
    targetEdp?.dias_respaldados_override !== undefined &&
    String(targetEdp.dias_respaldados_override).trim() !== '' &&
    !Number.isNaN(Number(targetEdp.dias_respaldados_override))
  ) {
    conciliacion.resumen_financiero.dias_totales = Math.max(0, Math.round(Number(targetEdp.dias_respaldados_override)));
  }

  return {
    id_proyecto: idProy,
    codi_proyecto: proyecto.codi_proyecto,
    modalidad: conciliacion.modalidad,
    es_rental: Boolean(esProyRental),
    periodo_rental: {
      fecha_inicio: fIniRental,
      fecha_fin: fFinRental,
      dias_calendario: diasCalRental,
      dias_cobrados: diasOverrideMotor !== null ? diasOverrideMotor : diasCobradosEfectivos
    },
    resumen_financiero: conciliacion.resumen_financiero,
    detalle_jornadas: conciliacion.detalle_jornadas,
    detalle_traslados: conciliacion.detalle_traslados,
    lineas_conciliadas: conciliacion.lineas_conciliadas,
    detalles_pdf: conciliacion.detalles_pdf,
    cuadro_acumulativo: conciliacion.cuadro_acumulativo,
    edps_existentes: edpsExistentes,
    edp_activo: targetEdp,
    proyecto: {
      id_proyecto: proyecto.id_proyecto,
      codi_proyecto: proyecto.codi_proyecto,
      nombre_proyecto: proyecto.nombre_proyecto,
      cliente_nombre: proyecto.cliente_nombre,
      cliente_rut: proyecto.cliente_rut,
      obra_nombre: proyecto.obra_nombre,
      obra_direccion: proyecto.obra_direccion
    }
  };
}

// -----------------------------------------------------------------------------
// 8. REGLA COMERCIAL, CÁLCULO DE JORNADA Y VALORIZACIÓN SSOT (REQ-1258)
// -----------------------------------------------------------------------------

/**
 * Resuelve la regla comercial canónica de una OT o proyecto sin inventar pisos 8.0 / 180.
 */
function resolverReglaComercialProyecto(proyectoOrJsonField = {}, targetIdEquipo = null, equiposRelacionales = []) {
  const { clasificarLineasProyecto } = require('./clasificadorLineasComercialesService');
  const clsPry = clasificarLineasProyecto(proyectoOrJsonField, targetIdEquipo, equiposRelacionales);
  return {
    unidadCobro: clsPry.unidadCanon,
    modalidadPrincipal: clsPry.modalidadPrincipal,
    cobraPorHora: clsPry.cobraPorHoraPrincipal,
    tieneLineaHoraria: clsPry.tieneLineaHoraria,
    pisoHorasDia: clsPry.pisoHorasDia,
    horasMesMinimas: clsPry.horasMesMinimas,
    esNoHoraria: !clsPry.cobraPorHoraPrincipal,
    esRental: clsPry.esRental,
    esSoloRigger: clsPry.esSoloRigger,
    esSoloTraslado: clsPry.esSoloTraslado,
    lineaNegocio: clsPry.lineaNegocio,
    lineaPrincipal: clsPry.lineaPrincipal
  };
}

/**
 * Calcula horas operadas, facturables, sobretiempo y piso aplicado para una jornada diaria
 * respetando modalidades no horarias (`VALOR_FIJO*`), `HORA_EFECTIVA` y override explícito `0`.
 */
function calcularHorasJornada(params = {}) {
  const totalComputable = Math.max(0, parseNumStrict(params.totalComputable ?? params.horasOperadas ?? params.horas_operadas) ?? 0);
  const pisoParam = parseNumStrict(params.pisoHorasDia ?? params.pisoMinimo ?? params.horas_minimas);
  const unidadRaw = params.unidadCobro ?? params.unidad ?? (params.esValorFijo ? UNIDADES_CANON.VALOR_FIJO : '');
  const unidadCobro = normalizarUnidadCanon(unidadRaw, { pisoMinimo: pisoParam });
  const override = parseNumStrict(params.horasFacturablesOverride ?? params.horas_facturables_override);

  // Modalidades no horarias (incluye traslados): 0 horas facturables, preservando horas operadas
  if (UNIDADES_NO_HORARIAS_CANON.includes(unidadCobro)) {
    return {
      unidadCobro,
      horasOperadas: Number(totalComputable.toFixed(2)),
      horasFacturables: 0,
      horasSobretiempo: 0,
      pisoAplicado: 0
    };
  }

  // Hora Efectiva: cobra exactamente lo operado (o override explícito, incluido 0), sin piso ni sobretiempo automático
  if (unidadCobro === UNIDADES_CANON.HORA_EFECTIVA) {
    const hrsFact = override !== null ? Math.max(0, override) : totalComputable;
    return {
      unidadCobro,
      horasOperadas: Number(totalComputable.toFixed(2)),
      horasFacturables: Number(hrsFact.toFixed(2)),
      horasSobretiempo: 0,
      pisoAplicado: 0
    };
  }

  // Bolsa Mensual (HRS_MES_MIN): en report diario no aplica piso diario
  if (unidadCobro === UNIDADES_CANON.HRS_MES_MIN) {
    const hrsFact = override !== null ? Math.max(0, override) : totalComputable;
    return {
      unidadCobro,
      horasOperadas: Number(totalComputable.toFixed(2)),
      horasFacturables: Number(hrsFact.toFixed(2)),
      horasSobretiempo: 0,
      pisoAplicado: 0
    };
  }

  // Horas Diarias Mínimas (HRS_DIA_MIN)
  const pisoAplicado = pisoParam !== null ? Math.max(0, pisoParam) : 8.0;
  const hrsFact = override !== null ? Math.max(0, override) : Math.max(totalComputable, pisoAplicado);
  const horasSobretiempo = (pisoAplicado > 0 && hrsFact > pisoAplicado)
    ? Number((hrsFact - pisoAplicado).toFixed(2))
    : 0;

  return {
    unidadCobro,
    horasOperadas: Number(totalComputable.toFixed(2)),
    horasFacturables: Number(hrsFact.toFixed(2)),
    horasSobretiempo,
    pisoAplicado
  };
}

/**
 * Valoriza deterministamente un proyecto completo (modo preventivo o ejecución real con reports/actas)
 * garantizando consistencia matemática para VALOR_FIJO_DIARIO, VALOR_FIJO_MENSUAL, HORA_EFECTIVA y SOLO_TRASLADO.
 */
function valorizarProyecto(params = {}) {
  const proyectoOrJf = params.proyecto || params.json_field || params.jsonField || { crm_v1: { lineas_operativas_vigentes: params.lineasRaw || params.lineasServicio || [] } };
  const regla = resolverReglaComercialProyecto(proyectoOrJf, params.targetIdEquipo || null, params.equiposRelacionales || []);
  const lineasRaw = Array.isArray(params.lineasRaw)
    ? params.lineasRaw
    : (Array.isArray(params.lineasServicio)
        ? params.lineasServicio
        : (proyectoOrJf?.json_field?.crm_v1?.lineas_operativas_vigentes || proyectoOrJf?.crm_v1?.lineas_operativas_vigentes || []));

  const esRentalFlag = params.esRental !== undefined
    ? Boolean(params.esRental)
    : (params.esProyectoRentalFlag !== undefined ? Boolean(params.esProyectoRentalFlag) : regla.esRental);

  const excepcionPiso = Boolean(params.excepcionPisoMinimo || params.prorrateo_30 || params.prorrateo30);

  // Si se pasa periodosMensuales explícito para servicio mensual con operador, respetarlo en copia de líneas
  const lineasAjustadasInput = lineasRaw.map((l) => {
    const cod = normalizarUnidadCanon(l?.unidad || l?.unidad_cobro, l);
    if (cod === UNIDADES_CANON.VALOR_FIJO_MENSUAL && !esRentalFlag && params.periodosMensuales !== undefined && params.periodosMensuales !== null) {
      return { ...l, periodos_mensuales: Number(params.periodosMensuales) };
    }
    return l;
  });

  const conc = conciliarEdpProyectoCanonica({
    ...params,
    lineasRaw: lineasAjustadasInput,
    esProyectoRentalFlag: esRentalFlag,
    excepcionPisoMinimo: excepcionPiso
  });

  const lineasValorizadas = conc.lineas_conciliadas.map((lc) => {
    const codUnidad = normalizarUnidadCanon(lc.unidad || lc.unidad_cobro, lc);
    const cantNum = parseNumStrict(lc.cantidad_numerica) ?? parseNumStrict(lc.cantidad) ?? 1;
    return {
      ...lc,
      unidadCanon: codUnidad,
      tarifaUnitaria: Number(lc.valor_unitario_aplicado ?? lc.valorUnitario ?? lc.valor_unitario ?? 0),
      subtotal: Number(lc.subtotal_calculado ?? 0),
      cantidadAplicada: cantNum
    };
  });

  return {
    ...conc,
    reglaComercial: regla,
    unidadCobro: regla.unidadCobro,
    modalidadPrincipal: regla.modalidadPrincipal,
    cobraPorHora: regla.cobraPorHora,
    tieneLineaHoraria: regla.tieneLineaHoraria,
    lineas: lineasValorizadas,
    totalNeto: conc.resumen_financiero.total_neto,
    subtotalEquipos: conc.resumen_financiero.subtotal_equipos_neto,
    subtotalFletes: conc.resumen_financiero.subtotal_fletes_neto,
    subtotalAdicionales: conc.resumen_financiero.subtotal_adicionales_neto,
    totalHorasOperadas: conc.resumen_financiero.total_horas_operadas,
    totalHorasFacturables: conc.resumen_financiero.total_horas_facturables,
    totalHorasSobretiempo: conc.resumen_financiero.total_horas_sobretiempo
  };
}

// -----------------------------------------------------------------------------
// EXPORTACIÓN CANÓNICA
// -----------------------------------------------------------------------------

module.exports = {
  // Constantes de Dominio
  LINEAS_NEGOCIO,
  TIPOS_OT,
  ROLES_NODO,
  GRUPO_A_COBRO_UNICO,
  GRUPO_B_TIEMPO,
  UNIDADES_CANONICAS,
  UNIDADES_CANON,
  UNIDADES_CANON_LIST,
  UNIDADES_NO_HORARIAS_CANON,

  // Funciones Puras del Motor
  parseNumStrict,
  normalizarUnidad,
  normalizarUnidadCanon,
  mapearUnidadCanonAModalidadMotor,
  clasificarLineaNegocio,
  validarReglaMatrizSpec129,
  calcularSubtotalNodo,
  valorizarArbolCotizacion,
  conciliarDevengadoProyectoE2E,
  liquidarEstadoPago2Hitos,
  conciliarEdpProyectoCanonica,
  calcularLiquidacionProyecto,
  resolverReglaComercialProyecto,
  calcularHorasJornada,
  valorizarProyecto,
  esCompatibleFamiliaEquipo,
  clasificarFamiliaMaquina,
  esLineaRental,
  esProyectoRental,
  esLineaEquipoEdp,
  esLineaTrasladoEdp,
  calcularDiasCalendarioUtc
};
