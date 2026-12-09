/**
 * clasificadorLineasComercialesService.js
 *
 * Única Fuente de Verdad (SSOT) para clasificación jerárquica de líneas comerciales
 * usando el vocabulario SPEC-129 (RAIZ, PERSONAL, ACCESORIO, TRASLADO, OTROS,
 * HIJO_COMERCIAL, APOYO_OPERATIVO) y códigos de unidad cerrados.
 *
 * Referencia: REQ-1219 (Etapa 1 Estándar), SPEC-016, SPEC-088, SPEC-046, SPEC-038, SPEC-129.
 */

'use strict';

const {
  normalizarUnidad,
  calcularSubtotalNodo,
  clasificarLineaNegocio,
  esCompatibleFamiliaEquipo
} = require('./motorValorizacionService');

const UNIDAD_A_CODIGO = Object.freeze({
  'Horas Diarias Minimas': 'HRS_DIA_MIN',
  'Horas Mes Minimas': 'HRS_MES_MIN',
  'Hora Efectiva': 'HORA_EFECTIVA',
  'Valor Fijo': 'VALOR_FIJO',
  'Valor Fijo Diario': 'VALOR_FIJO_DIARIO',
  'Valor Fijo Semanal': 'VALOR_FIJO_SEMANAL',
  'Valor Fijo Mensual': 'VALOR_FIJO_MENSUAL',
  'Traslado Ida': 'TRASLADO_IDA',
  'Traslado Vuelta': 'TRASLADO_RETORNO',
  'Traslado Ida/Vuelta': 'TRASLADO_IDA_VUELTA',
  'Tarifa por Km': 'TARIFA_KM'
});

function getModoClasificador() {
  const raw = String(process.env.MODO_CLASIFICADOR_LINEAS || 'ACTIVE').trim().toUpperCase();
  if (raw === 'ACTIVE' || raw === 'ACTIVO') return 'ACTIVE';
  if (raw === 'OFF' || raw === 'LEGACY') return 'OFF';
  return 'SHADOW';
}

function normalizarTexto(val) {
  return String(val || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .trim();
}

function normalizarCodUnidad(unidadRaw) {
  const canon = normalizarUnidad(unidadRaw);
  return UNIDAD_A_CODIGO[canon] || 'HRS_DIA_MIN';
}

function esLineaRiggerFantasma(l) {
  if (!l || typeof l !== 'object') return false;
  const tipo = normalizarTexto(l.tipo || l.categoria);
  const sub = normalizarTexto(l.subcategoria);
  const desc = normalizarTexto(l.descripcion || l.concepto);
  const esPer = tipo.includes('PERSONAL') || sub.includes('RIGGER') || desc.includes('RIGGER');
  const val = Number(l.valorUnitario ?? l.valor_unitario ?? l.precio_unitario ?? l.tarifa ?? l.subtotal ?? 0);
  return esPer && val <= 0;
}

function obtenerLineasVigentesOT(jsonField = {}) {
  const jf = typeof jsonField === 'string' ? (() => { try { return JSON.parse(jsonField || '{}'); } catch (_) { return {}; } })() : (jsonField || {});
  const crm = jf.crm_v1 || {};
  if (Array.isArray(crm.lineas_operativas_vigentes) && crm.lineas_operativas_vigentes.length > 0) {
    return crm.lineas_operativas_vigentes.filter(l => !esLineaRiggerFantasma(l));
  }
  const cots = Array.isArray(crm.cotizaciones_historicas) ? crm.cotizaciones_historicas : [];
  const enviadas = cots
    .filter(c => (c && Array.isArray(c.eventos_envio) && c.eventos_envio.length > 0) || Boolean(c && c.evento_envio))
    .sort((a, b) => Number(b.version || 0) - Number(a.version || 0));
  if (enviadas.length > 0 && Array.isArray(enviadas[0].lineas_snapshot) && enviadas[0].lineas_snapshot.length > 0) {
    return enviadas[0].lineas_snapshot.filter(l => !esLineaRiggerFantasma(l));
  }
  const raw =
    (Array.isArray(crm.lineas_servicio) && crm.lineas_servicio.length > 0 && crm.lineas_servicio) ||
    (Array.isArray(crm.lineas) && crm.lineas.length > 0 && crm.lineas) ||
    (Array.isArray(crm.snapshot_comercial?.lines) && crm.snapshot_comercial.lines.length > 0 && crm.snapshot_comercial.lines) ||
    (Array.isArray(jf.comercial_v1?.servicios) && jf.comercial_v1.servicios.length > 0 && jf.comercial_v1.servicios) ||
    (Array.isArray(jf.cotizacion_v1?.servicios) && jf.cotizacion_v1.servicios.length > 0 && jf.cotizacion_v1.servicios) ||
    (Array.isArray(jf.lineas_servicio) && jf.lineas_servicio.length > 0 && jf.lineas_servicio) ||
    (Array.isArray(jf.lineas) && jf.lineas) ||
    [];
  return raw.filter(l => !esLineaRiggerFantasma(l));
}

function esMaquinariaPesada(tipo, sub, desc) {
  const txt = `${tipo} ${sub} ${desc}`;
  return (
    tipo.includes('GRUA') ||
    tipo.includes('CAMION') ||
    tipo.includes('HORQUILLA') ||
    tipo.includes('MANIPULADOR') ||
    tipo.includes('MAQUINARIA') ||
    tipo.includes('PLATAFORMA') ||
    tipo.includes('RENTAL') ||
    sub.includes('GRUA') ||
    sub.includes('PLUMA') ||
    sub.includes('HORQUILLA') ||
    sub.includes('MANIPULADOR') ||
    txt.includes('TELESCOPIC')
  );
}

/**
 * Clasifica una línea comercial según la jerarquía SPEC-129.
 */
function clasificarLineaComercial(l = {}) {
  if (!l || typeof l !== 'object') {
    return { rol_nodo: 'OTROS', cod_unidad: 'VALOR_FIJO', es_principal_operativo: false, subtotal_comercial: 0 };
  }

  const tipo = normalizarTexto(l.tipo || l.categoria);
  const sub = normalizarTexto(l.subcategoria);
  const desc = normalizarTexto(l.descripcion || l.concepto || l.glosa || l.detalle);
  const rolExplicito = normalizarTexto(l.rol_nodo || l.rol_arbol);
  const unidRaw = l.unidad || l.unidad_cobro || l.unidad_medida || l.tipo_unidad || l.um || '';
  const codUnidad = normalizarCodUnidad(unidRaw);
  const unidadCanonica = normalizarUnidad(unidRaw);
  const { lineaNegocio } = clasificarLineaNegocio(l);
  const valUnit = Number(l.valorUnitario ?? l.valor_unitario ?? l.precio_unitario ?? l.tarifa ?? 0) || 0;
  const subtotal = calcularSubtotalNodo(l);

  const uid = String(l._uid || '');
  if (l.es_apoyo_operativo === true || rolExplicito === 'APOYO_OPERATIVO' || ((l.is_linea_base === false || uid.startsWith('rel-eq-') || uid.startsWith('op-')) && valUnit <= 0)) {
    return {
      rol_nodo: 'APOYO_OPERATIVO',
      linea_negocio: lineaNegocio,
      cod_unidad: codUnidad,
      unidad_canonica: unidadCanonica,
      es_principal_operativo: false,
      es_traslado: false,
      es_personal: false,
      es_accesorio_u_otros: false,
      es_valor_fijo_unitario: false,
      subtotal_comercial: 0
    };
  }

  // 1. Traslado / Flete
  const esMaq = esMaquinariaPesada(tipo, sub, desc);
  const esTraslado =
    rolExplicito === 'TRASLADO' ||
    tipo === 'TRASLADOS' ||
    tipo.includes('TRASLADO') ||
    tipo.includes('FLETE') ||
    codUnidad.startsWith('TRASLADO_') ||
    (!esMaq && (sub.includes('FLETE') || sub.includes('CAMA BAJA') || desc.includes('FLETE') || desc.includes('TRASLADO')));

  if (esTraslado) {
    return {
      rol_nodo: 'TRASLADO',
      linea_negocio: lineaNegocio,
      cod_unidad: codUnidad,
      unidad_canonica: unidadCanonica,
      es_principal_operativo: false,
      es_traslado: true,
      es_personal: false,
      es_accesorio_u_otros: false,
      es_valor_fijo_unitario: true,
      subtotal_comercial: subtotal
    };
  }

  // 2. Personal Certificado
  const esPersonal =
    rolExplicito === 'PERSONAL' ||
    tipo.includes('PERSONAL') ||
    tipo.includes('MANO DE OBRA') ||
    (!esMaq && (sub.includes('RIGGER') || sub.includes('PREVENCIONISTA') || sub.includes('SUPERVISOR') || desc.includes('RIGGER') || desc.includes('PREVENCIONISTA')));

  if (esPersonal) {
    return {
      rol_nodo: 'PERSONAL',
      linea_negocio: lineaNegocio,
      cod_unidad: codUnidad,
      unidad_canonica: unidadCanonica,
      es_principal_operativo: false,
      es_traslado: false,
      es_personal: true,
      es_accesorio_u_otros: false,
      es_valor_fijo_unitario: codUnidad === 'VALOR_FIJO',
      subtotal_comercial: subtotal
    };
  }

  // 3. Accesorios y Otros Cargos (Canastillo, Balancín, Estudios, Permisos, Otros, Vehículos Livianos de apoyo)
  const esAccesorioUOtros =
    ['ACCESORIO', 'OTROS', 'HIJO_COMERCIAL', 'LIQUIDACION_ACTA'].includes(rolExplicito) ||
    Boolean(l.id_linea_servicio_padre) ||
    ['OTROS', 'OTRO', 'ACCESORIOS', 'ACCESORIO', 'VEHICULOS LIVIANOS', 'VEHICULO LIVIANO'].includes(tipo) ||
    (!esMaq && (
      sub.includes('CANASTILLO') || desc.includes('CANASTILLO') ||
      sub.includes('BALANCIN') || desc.includes('BALANCIN') ||
      sub.includes('ACCESORIO') || desc.includes('ESTUDIO') ||
      desc.includes('PERMISO') || sub.includes('FURGON') || desc.includes('FURGON') ||
      sub.includes('CAMIONETA') || desc.includes('CAMIONETA') || desc.includes('ESCOLTA')
    ));

  if (esAccesorioUOtros) {
    const rolFinal = (tipo.includes('OTRO') || rolExplicito === 'OTROS') ? 'OTROS' : 'ACCESORIO';
    return {
      rol_nodo: rolFinal,
      linea_negocio: lineaNegocio,
      cod_unidad: codUnidad,
      unidad_canonica: unidadCanonica,
      es_principal_operativo: false,
      es_traslado: false,
      es_personal: false,
      es_accesorio_u_otros: true,
      es_valor_fijo_unitario: codUnidad === 'VALOR_FIJO',
      subtotal_comercial: subtotal
    };
  }

  // 4. Elemento Principal Operativo (RAIZ)
  return {
    rol_nodo: 'RAIZ',
    linea_negocio: lineaNegocio,
    cod_unidad: codUnidad,
    unidad_canonica: unidadCanonica,
    es_principal_operativo: true,
    es_traslado: false,
    es_personal: false,
    es_accesorio_u_otros: false,
    es_valor_fijo_unitario: codUnidad === 'VALOR_FIJO',
    subtotal_comercial: subtotal
  };
}

/**
 * Resuelve el elemento principal (RAIZ) y su modalidad de cobro para Report Diario / Control en Vivo.
 */
function resolverPrincipalYModalidadOT(jsonField = {}, targetIdEquipo = null, equiposRelacionales = []) {
  const jf = typeof jsonField === 'string' ? (() => { try { return JSON.parse(jsonField || '{}'); } catch (_) { return {}; } })() : (jsonField || {});
  const lineas = obtenerLineasVigentesOT(jf);
  const clasificadas = lineas.map(l => ({ linea: l, info: clasificarLineaComercial(l) }));
  const principales = clasificadas.filter(x => x.info.es_principal_operativo);

  const eqIdNum = Number(targetIdEquipo || 0);
  let elegida = null;

  // Prioridad 1 (SSOT Relacional): Match determinista por uid_linea_comercial en tpry_rel_equipo
  if (eqIdNum > 0 && Array.isArray(equiposRelacionales) && equiposRelacionales.length > 0) {
    const relMatches = equiposRelacionales.filter(r => Number((r && r.id_equipo) || 0) === eqIdNum && r && r.uid_linea_comercial);
    const relSorted = [
      ...relMatches.filter(r => String(r.estado_real || 'PROGRAMADO').toUpperCase() !== 'REEMPLAZADO'),
      ...relMatches.filter(r => String(r.estado_real || 'PROGRAMADO').toUpperCase() === 'REEMPLAZADO')
    ];
    if (relSorted.length > 0) {
      const uidTarget = String(relSorted[0].uid_linea_comercial).trim();
      elegida = principales.find(x => String(x.linea._uid || x.linea.uid_linea_comercial || '').trim() === uidTarget)
        || clasificadas.find(x => x.info.rol_nodo !== 'APOYO_OPERATIVO' && String(x.linea._uid || x.linea.uid_linea_comercial || '').trim() === uidTarget)
        || null;
    }
  }

  // Prioridad 2: Match por equipo_asignado_id en línea comercial
  if (!elegida && eqIdNum > 0) {
    elegida = principales.find(x => Number(x.linea.equipo_asignado_id || x.linea.id_equipo || 0) === eqIdNum) || null;
  }

  // Prioridad 3: Compatibilidad por familia/tonelaje desde equiposRelacionales
  if (!elegida && eqIdNum > 0 && Array.isArray(equiposRelacionales) && typeof esCompatibleFamiliaEquipo === 'function') {
    const eqRow = equiposRelacionales.find(r => Number((r && r.id_equipo) || 0) === eqIdNum);
    if (eqRow && (eqRow.tipo_equipo || eqRow.modelo)) {
      elegida = principales.find(x => esCompatibleFamiliaEquipo(x.linea, eqRow)) || null;
    }
  }

  // Prioridad 4: Primer elemento principal operativo (fallback legacy)
  if (!elegida && principales.length > 0) {
    elegida = principales[0];
  }

  if (elegida) {
    const { cod_unidad } = elegida.info;
    const l = elegida.linea;
    if (cod_unidad === 'VALOR_FIJO') {
      return {
        lineaPrincipal: l,
        clasificacion: elegida.info,
        modalidadCobro: 'VALOR_FIJO',
        esValorFijo: true,
        esMensual: false,
        horasMinimas: 0.0
      };
    }
    if (cod_unidad === 'HRS_MES_MIN' || cod_unidad === 'VALOR_FIJO_MENSUAL') {
      const bolsa = Number(l.pisoMinimo ?? l.piso_minimo ?? l.horas_minimas ?? l.cantidad_horas ?? 180) || 180;
      return {
        lineaPrincipal: l,
        clasificacion: elegida.info,
        modalidadCobro: 'HRS_MES',
        esValorFijo: false,
        esMensual: true,
        horasMinimas: 0.0,
        horasMinimasMes: bolsa
      };
    }
    const pmRaw = l.pisoMinimo ?? l.piso_minimo ?? l.horas_minimas ?? l.cantidad_horas;
    const pmNum = (pmRaw !== undefined && pmRaw !== null && String(pmRaw).trim() !== '' && !Number.isNaN(Number(pmRaw)))
      ? Number(pmRaw)
      : null;
    const horasMin = (pmNum !== null && pmNum >= 0 && pmNum <= 24) ? pmNum : 8.0;
    return {
      lineaPrincipal: l,
      clasificacion: elegida.info,
      modalidadCobro: 'HRS_DIA',
      esValorFijo: false,
      esMensual: false,
      horasMinimas: horasMin
    };
  }

  // Fallback si no hay líneas RAIZ (ej. Solo Traslado o Solo Valor Fijo legacy en cabecera)
  const crm = jf.crm_v1 || {};
  const unidadCabecera = normalizarCodUnidad(
    crm.cotizacion?.unidad || crm.snapshot_comercial?.unidad || jf.unidad_cobro || jf.ejecucion_v1?.servicio?.unidad_cobro || ''
  );
  if (crm.es_valor_fijo === true || unidadCabecera === 'VALOR_FIJO') {
    return { lineaPrincipal: null, clasificacion: null, modalidadCobro: 'VALOR_FIJO', esValorFijo: true, esMensual: false, horasMinimas: 0.0 };
  }
  const pmCab = jf.ejecucion_v1?.servicio?.horas_minimas ?? jf.horas_minimas ?? crm.pisoMinimo;
  const horasMin = (pmCab !== undefined && pmCab !== null && !Number.isNaN(Number(pmCab))) ? Number(pmCab) : 8.0;
  return { lineaPrincipal: null, clasificacion: null, modalidadCobro: 'HRS_DIA', esValorFijo: false, esMensual: false, horasMinimas: horasMin };
}

/**
 * Resume parámetros comerciales para ITS y sincronización EDP manteniendo separación estricta:
 * Valor Fijo del Principal vs Adicionales Fijos (Rigger, Canastillo, Otros) vs Fletes.
 */
function resumirParametrosComercialesOT(jsonField = {}) {
  const jf = typeof jsonField === 'string' ? (() => { try { return JSON.parse(jsonField || '{}'); } catch (_) { return {}; } })() : (jsonField || {});
  const lineas = obtenerLineasVigentesOT(jf);
  const clasificadas = lineas.map(l => ({ linea: l, info: clasificarLineaComercial(l) }));

  let valorHoraPrincipal = 0;
  let horasMinimasPrincipal = 8.0;
  let valorFijoPrincipal = 0;
  let esValorFijoPrincipal = false;
  let esMensualOT = false;
  let valorAdicionalesFijos = 0;
  const lineasAdicionalesFijas = [];
  const lineasSecundariasVariables = [];
  let valorFlete = 0;
  let unidadFlete = '';
  let tieneTraslado = false;
  let ventaNetaProyectada = 0;

  const principales = clasificadas.filter(x => x.info.es_principal_operativo);
  const principal = principales[0] || null;

  for (const { linea: l, info } of clasificadas) {
    if (info.rol_nodo === 'APOYO_OPERATIVO') continue;
    const sub = info.subtotal_comercial;
    ventaNetaProyectada += sub;
    const precio = Number(l.valorUnitario ?? l.valor_unitario ?? l.precio_unitario ?? l.tarifa ?? 0) || 0;

    if (info.es_traslado) {
      tieneTraslado = true;
      valorFlete += (sub > 0 ? sub : precio);
      if (!unidadFlete && l.unidad) unidadFlete = String(l.unidad).toUpperCase().trim();
      continue;
    }

    if (info.es_principal_operativo) {
      if (info.cod_unidad === 'VALOR_FIJO') {
        esValorFijoPrincipal = true;
        valorFijoPrincipal += (sub > 0 ? sub : precio);
      } else {
        if (info.cod_unidad === 'HRS_MES_MIN' || info.cod_unidad === 'VALOR_FIJO_MENSUAL') {
          esMensualOT = true;
        }
        if (valorHoraPrincipal === 0 && precio > 0) {
          valorHoraPrincipal = precio;
        }
        const pm = Number(l.pisoMinimo ?? l.piso_minimo ?? l.horas_minimas ?? l.cantidad_horas ?? 0);
        if (pm > 0) horasMinimasPrincipal = pm;
      }
      continue;
    }

    // Líneas secundarias (PERSONAL, ACCESORIO, OTROS)
    if (info.cod_unidad === 'VALOR_FIJO' || (!['HRS_DIA_MIN', 'HRS_MES_MIN', 'HORA_EFECTIVA', 'VALOR_FIJO_DIARIO', 'VALOR_FIJO_MENSUAL'].includes(info.cod_unidad) && sub > 0)) {
      const montoLinea = sub > 0 ? sub : precio;
      if (montoLinea > 0) {
        valorAdicionalesFijos += montoLinea;
        lineasAdicionalesFijas.push({
          descripcion: String(l.descripcion || l.concepto || l.subcategoria || l.tipo || 'Adicional Valor Fijo').trim(),
          subtitulo: String(l.subcategoria || '').trim(),
          tipo: String(l.tipo || l.categoria || info.rol_nodo).trim(),
          rol_nodo: info.rol_nodo,
          unidad: l.unidad || 'Valor Fijo',
          cantidad: 1,
          valorUnitario: montoLinea,
          monto_subtotal: montoLinea
        });
      }
    } else if (['HRS_DIA_MIN', 'HRS_MES_MIN', 'HORA_EFECTIVA', 'VALOR_FIJO_DIARIO', 'VALOR_FIJO_MENSUAL'].includes(info.cod_unidad) && (precio > 0 || sub > 0)) {
      const montoSub = sub > 0 ? sub : precio;
      lineasSecundariasVariables.push({
        descripcion: String(l.descripcion || l.concepto || l.subcategoria || l.tipo || 'Servicio Variable').trim(),
        subtitulo: String(l.subcategoria || '').trim(),
        tipo: String(l.tipo || l.categoria || info.rol_nodo).trim(),
        rol_nodo: info.rol_nodo,
        cod_unidad: info.cod_unidad,
        unidad: l.unidad || info.unidad_canonica,
        cantidad: Number(l.cantidad || l.cantidad_dias || l.cantidad_horas || 1) || 1,
        valorUnitario: precio,
        monto_subtotal: montoSub
      });
    }
  }

  const esSoloTraslado = tieneTraslado && principales.length === 0 && valorAdicionalesFijos === 0 && lineasSecundariasVariables.length === 0;
  if (principales.length === 0 && !esSoloTraslado) {
    valorHoraPrincipal = 0;
    horasMinimasPrincipal = 0;
  }
  if (esValorFijoPrincipal || esSoloTraslado) {
    valorHoraPrincipal = 0;
    horasMinimasPrincipal = 0;
  }

  return {
    esValorFijoPrincipal,
    esMensualOT,
    esSoloTraslado,
    sinMaquinaRaiz: principales.length === 0,
    valorHoraPrincipal,
    horasMinimasPrincipal,
    valorFijoPrincipal,
    valorAdicionalesFijos,
    lineasAdicionalesFijas,
    lineasSecundariasVariables,
    valorFlete,
    unidadFlete,
    ventaNetaProyectada,
    lineasEquiposComerciales: principales.map(x => x.linea)
  };
}

function registrarShadowDiff(modulo, idProyecto, legacySnapshot, ssotSnapshot) {
  try {
    const legStr = JSON.stringify(legacySnapshot);
    const ssotStr = JSON.stringify(ssotSnapshot);
    if (legStr !== ssotStr) {
      console.warn(`[SHADOW-DIFF][${modulo}][OT=${idProyecto}] legacy=${legStr} ssot=${ssotStr}`);
      return true;
    }
  } catch (_) {}
  return false;
}

module.exports = {
  getModoClasificador,
  normalizarCodUnidad,
  obtenerLineasVigentesOT,
  clasificarLineaComercial,
  resolverPrincipalYModalidadOT,
  resumirParametrosComercialesOT,
  registrarShadowDiff
};
