const pool = require('../config/postgresPool');
const itsPdfService = require('../services/itsPdfService');
const { isLineaCobroUnico, normalizarLineaCobroUnico } = require('../utils/lineaCobroUnico');
const { esCompatibleFamiliaEquipo, calcularLiquidacionProyecto, esProyectoRental, calcularSubtotalNodo } = require('../services/motorValorizacionService');
const {
  getModoClasificador,
  resumirParametrosComercialesOT,
  registrarShadowDiff,
  normalizarCodUnidad
} = require('../services/clasificadorLineasComercialesService');
const {
  resolverTarifaOperador,
  resolverTarifaTraslado,
  obtenerTarifasDesdeBD,
  resolverTarifaPorCotizacion,
  calcularLiquidacionHorasDia,
  calcularViaticoAlimentacionDia
} = require('../services/tarifasOperadorService');
const MessageModel = require('../models/messageModel');
const notificacionService = require('../services/notificacionService');
const viajeModel = require('../models/viajeModel');
const { verificarUsuarioJwtRequest } = require('../middleware/authMiddleware');
const crypto = require('crypto');
const messageModel = new MessageModel();

const ADMIN_ROLE_NAMES_STRICT = new Set(['ADMIN', 'SUPER_ADMIN', 'ADMINISTRADOR', 'GSP_ADMIN']);

function esUsuarioSoloAdmin(authUser) {
  if (!authUser || !authUser.id_user) return false;
  if (Array.isArray(authUser.rolesIds) && authUser.rolesIds.some((id) => Number(id) === 1)) {
    return true;
  }
  if (Array.isArray(authUser.rolesNames)) {
    return authUser.rolesNames.some((rn) => ADMIN_ROLE_NAMES_STRICT.has(String(rn || '').trim().toUpperCase()));
  }
  return false;
}

const bcrypt = require('bcryptjs');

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

/**
 * Detecta si una línea comercial corresponde a un Rigger/Personal fantasma con tarifa <= 0
 */

function esJornadaTraslado(j) {
  if (!j || typeof j !== 'object') return false;
  const ts = String(j.tipo_servicio || '').trim();
  if (ts === 'Registro de Viaje') return false;
  const tsLow = ts.toLowerCase();
  const nr = String(j.numero_report || '').trim().toUpperCase();
  return tsLow.includes('flete') || tsLow.includes('traslado') || nr === 'TRASLADO' || nr.startsWith('FLE-');
}

function esLineaRiggerFantasma(l) {
  if (!l || typeof l !== 'object') return false;
  const tipo = String(l.tipo || l.categoria || '').toUpperCase();
  const subcat = String(l.subcategoria || '').toUpperCase();
  const desc = String(l.descripcion || l.concepto || '').toUpperCase();
  const esPersonalRigger = tipo.includes('PERSONAL') || subcat.includes('RIGGER') || desc.includes('RIGGER');
  const valor = Number(l.valorUnitario || l.valor_unitario || l.precio_unitario || l.subtotal || 0);
  return esPersonalRigger && valor <= 0;
}

/**
 * Valida si un string corresponde a un hash hexadecimal de token
 */
function esHashHex(str) {
  return typeof str === 'string' && /^[0-9a-fA-F]{12,64}$/.test(str);
}

/**
 * Normaliza el folio del Report Diario en ITS al formato único canónico REP-{OT}-D{Día} (SPEC-046 §10.1 / SPEC-088 INV-13).
 * Preserva prefijos VJ-... / VIAJE-... únicamente cuando es un registro de viaje puro sin report diario.
 */
function normalizarFolioReportCanonico({
  numero_report,
  codi_proyecto,
  id_proyecto,
  dia_correlativo,
  id_reporte_avance,
  tipo_servicio,
  orden,
  idx = 0
} = {}) {
  const rawNum = String(numero_report || '').trim();
  const tsStr = String(tipo_servicio || '').trim();
  const esViajePuro = !id_reporte_avance && (
    tsStr === 'Registro de Viaje' ||
    rawNum.toUpperCase().startsWith('VJ-') ||
    rawNum.toUpperCase().startsWith('VIAJE-')
  );
  if (esViajePuro) {
    return rawNum || `VJ-${codi_proyecto || id_proyecto}-${idx + 1}`;
  }
  const esTrasladoSinRep = !id_reporte_avance && !dia_correlativo && esJornadaTraslado({ tipo_servicio: tsStr, numero_report: rawNum });
  if (esTrasladoSinRep) {
    return rawNum || 'TRASLADO';
  }
  const otCode = codi_proyecto || `OT-${id_proyecto}`;
  const diaNum = Number(dia_correlativo || orden || (idx + 1)) || (idx + 1);
  if (
    id_reporte_avance ||
    dia_correlativo ||
    rawNum.startsWith('REG-') ||
    rawNum.startsWith('DOC-FIS-') ||
    esHashHex(rawNum) ||
    /^REP-\d+-\d+$/.test(rawNum) ||
    !rawNum
  ) {
    return `REP-${otCode}-D${diaNum}`;
  }
  return rawNum;
}

/**
 * Helper puro de cálculo de desglose contable dual de pensiones (SPEC-046 §11 / REQ-1207 / INV-PEN-01..05).
 * Clasifica cada concepto en Costo Propio GSP o Gasto Reembolsable Mandante según crmPensiones.
 */
function calcularDesgloseFilaPension(row, crmPensiones) {
  const crm = crmPensiones || {};
  const esMandante = (tipo) => ['CLIENTE', 'MANDANTE'].includes(String(crm[`${tipo}_costeado`] || '').trim().toUpperCase());

  const des = Number(row.monto_desayuno ?? row.desayuno ?? 0);
  const alm = Number(row.monto_almuerzo ?? row.almuerzo ?? 0);
  const cen = Number(row.monto_cena ?? row.cena ?? 0);
  const alo = Number(row.monto_alojamiento ?? row.alojamiento ?? 0);
  const tra = Number(row.monto_traslado ?? row.traslado ?? 0);
  const sumItems = des + alm + cen + alo + tra;

  let gsp = 0;
  let cliente = 0;

  if (sumItems > 0) {
    if (esMandante('desayuno')) cliente += des; else gsp += des;
    if (esMandante('almuerzo')) cliente += alm; else gsp += alm;
    if (esMandante('cena')) cliente += cen; else gsp += cen;
    if (esMandante('alojamiento')) cliente += alo; else gsp += alo;
    if (esMandante('traslado')) cliente += tra; else gsp += tra;
  } else {
    // Caso MONTO_DIRECTO o sin desglose individual
    const montoDirecto = Number(row.monto_total ?? row.monto ?? row.precio_unitario ?? 0);
    const keys = ['desayuno', 'almuerzo', 'cena', 'alojamiento', 'traslado'];
    const costeadas = keys.map(k => String(crm[`${k}_costeado`] || '').trim().toUpperCase()).filter(Boolean);
    const todasMandante = costeadas.length > 0 && costeadas.every(c => c === 'CLIENTE' || c === 'MANDANTE');
    if (todasMandante) {
      cliente = montoDirecto;
    } else {
      gsp = montoDirecto;
    }
  }

  const egreso = gsp + cliente;
  return {
    monto_total_gsp: Math.round(gsp),
    monto_total_cliente: Math.round(cliente),
    monto_egreso_terreno: Math.round(egreso)
  };
}

/**
 * Sincroniza transaccionalmente los ajustes RRHH/Viáticos firmados en Report Diario hacia un ITS abierto (SPEC-046 §10.2).
 */
async function sincronizarLiquidacionReportEnIts(dbClient, id_proyecto, reportRow, liqDia) {
  const client = dbClient || pool;
  const idProy = Number(id_proyecto);
  if (!idProy || !reportRow || !liqDia) {
    return { synced: false, reason: 'INVALID_ARGS' };
  }

  const itsRes = await client.query(`
    SELECT id_its, estado_its, total_ingresos_facturables
    FROM tits_informe_termino
    WHERE id_proyecto = $1
    ORDER BY version DESC, id_its DESC
    LIMIT 1;
  `, [idProy]);

  if (itsRes.rows.length === 0) {
    return { synced: false, reason: 'NO_ITS' };
  }

  const its = itsRes.rows[0];
  const estadoUpper = String(its.estado_its || '').trim().toUpperCase();
  if (['CONCLUIDO', 'APROBADO', 'RECIBIDO_CONTABILIDAD'].includes(estadoUpper)) {
    return { synced: false, locked: true };
  }

  const fechaIso = reportRow.fecha_reporte instanceof Date
    ? reportRow.fecha_reporte.toISOString().slice(0, 10)
    : String(reportRow.fecha_reporte || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fechaIso)) {
    return { synced: false, reason: 'INVALID_FECHA' };
  }

  const proyRes = await client.query(`SELECT json_field FROM tpry_proyecto WHERE id_proyecto = $1;`, [idProy]);
  const jf = proyRes.rows[0]?.json_field || {};
  const crmPensiones = jf?.crm_v1?.pensiones || jf?.crm_v1?.snapshot_comercial?.pensiones || {};
  const valsAlim = [crmPensiones.desayuno_costeado, crmPensiones.almuerzo_costeado, crmPensiones.cena_costeado]
    .map(v => String(v || '').trim().toUpperCase())
    .filter(Boolean);
  const alimentacionCargoGsp = valsAlim.length === 0
    ? true
    : valsAlim.some(v => v === 'SAN_PABLO' || v === 'GSP');

  let patenteEq = String(reportRow.patente || liqDia.patente || '').trim();
  const idEquipo = reportRow.id_equipo || liqDia.id_equipo || null;
  if ((!patenteEq || patenteEq === 'S/P') && idEquipo) {
    const eqRes = await client.query(`SELECT patente FROM tequ_equipo WHERE id_equipo = $1;`, [idEquipo]);
    if (eqRes.rows[0]?.patente) patenteEq = eqRes.rows[0].patente;
  }

  const idOperador = liqDia.id_user_operador || reportRow.id_user_operador || null;
  let nombreOperador = String(liqDia.operador_nombre || reportRow.operador_nombre || '').trim();
  if (!nombreOperador && idOperador) {
    const uOp = await client.query(`SELECT name_frst, apellido_pat FROM tsec_users WHERE id_user = $1;`, [idOperador]);
    if (uOp.rows[0]) nombreOperador = `${uOp.rows[0].name_frst || ''} ${uOp.rows[0].apellido_pat || ''}`.trim();
  }

  const idRigger = liqDia.id_user_rigger || reportRow.id_user_rigger || null;
  let nombreRigger = String(liqDia.rigger_nombre || reportRow.rigger_nombre || '').trim();
  if (!nombreRigger && idRigger) {
    const uRig = await client.query(`SELECT name_frst, apellido_pat FROM tsec_users WHERE id_user = $1;`, [idRigger]);
    if (uRig.rows[0]) nombreRigger = `${uRig.rows[0].name_frst || ''} ${uRig.rows[0].apellido_pat || ''}`.trim();
  }

  const costosExistRes = await client.query(`
    SELECT id_costo_item, categoria, id_personal, nombre_personal, patente, concepto_detalle,
           monto_desayuno, monto_almuerzo, monto_cena, monto_alojamiento, monto_traslado, monto_total
    FROM tits_costo_operacional
    WHERE id_its = $1
      AND TO_CHAR(fecha, 'YYYY-MM-DD') = $2
    ORDER BY id_costo_item ASC;
  `, [its.id_its, fechaIso]);
  const costosDia = costosExistRes.rows || [];

  const normTxt = (s) => String(s || '').replace(/\s+/g, ' ').trim().toUpperCase();
  const normPat = (p) => String(p || '').replace(/[^A-Z0-9]/gi, '').toUpperCase();
  const matchPersona = (row, idPer, nomPer, allowPatFallback = false) => {
    if (idPer && row.id_personal && Number(row.id_personal) === Number(idPer)) return true;
    if (nomPer && row.nombre_personal && normTxt(row.nombre_personal) === normTxt(nomPer)) return true;
    if (allowPatFallback && patenteEq && row.patente && normPat(row.patente) === normPat(patenteEq)) return true;
    return false;
  };

  // a) Sincronizar COSTO_HORA_OPERADOR
  const cantHorasOp = Number(liqDia.horas_totales_pagar || 0);
  const precioUnitOp = Number(liqDia.precio_unitario || 0);
  const montoTotalOp = Math.round(Number(liqDia.monto_total_hora_operador || 0));

  const rowHoraOp = costosDia.find(r =>
    String(r.categoria || '').toUpperCase() === 'COSTO_HORA_OPERADOR' &&
    matchPersona(r, idOperador, nombreOperador, true)
  );
  const tieneSegmentadosIts = !rowHoraOp && (await client.query(`
    SELECT 1 FROM tits_costo_operacional
    WHERE id_its = $1 AND UPPER(categoria) = 'COSTO_HORA_OPERADOR' AND concepto_detalle LIKE '%"tramo_operador"%'
    LIMIT 1;
  `, [its.id_its])).rows.length > 0;

  if (rowHoraOp) {
    let conceptoUpd = String(rowHoraOp.concepto_detalle || `Liquidación Diaria Operador (${fechaIso})`);
    const auditMatch = conceptoUpd.match(/<!--AUDIT:(.*?)-->/);
    if (auditMatch && auditMatch[1]) {
      try {
        const auditObj = JSON.parse(auditMatch[1]);
        auditObj.horas_faena_pagar = Number(liqDia.horas_faena_pagar ?? auditObj.horas_faena_pagar ?? cantHorasOp);
        auditObj.horas_flete_pagar = Number(liqDia.horas_flete_pagar ?? auditObj.horas_flete_pagar ?? 0);
        auditObj.tarifa_modificada = Boolean(liqDia.tarifa_modificada ?? auditObj.tarifa_modificada);
        auditObj.modificado_por = liqDia.nombre_validador_rrhh || auditObj.modificado_por || 'RRHH Report Diario';
        auditObj.vb_validado = true;
        conceptoUpd = conceptoUpd.replace(/<!--AUDIT:.*?-->/g, '').trim() + ` <!--AUDIT:${JSON.stringify(auditObj)}-->`;
      } catch (_) {}
    }
    await client.query(`
      UPDATE tits_costo_operacional
      SET cantidad_unidades = $1,
          precio_unitario = $2,
          monto_total = $3,
          concepto_detalle = $4,
          id_personal = COALESCE(id_personal, $5),
          nombre_personal = COALESCE(NULLIF(nombre_personal, ''), $6)
      WHERE id_costo_item = $7;
    `, [cantHorasOp, precioUnitOp, montoTotalOp, conceptoUpd, idOperador, nombreOperador || null, rowHoraOp.id_costo_item]);
  } else if (montoTotalOp > 0 && !tieneSegmentadosIts) {
    const auditObj = {
      rol_personal: 'OPERADOR',
      horas_faena_pagar: Number(liqDia.horas_faena_pagar ?? cantHorasOp),
      horas_flete_pagar: Number(liqDia.horas_flete_pagar ?? 0),
      tarifa_modificada: Boolean(liqDia.tarifa_modificada),
      modificado_por: liqDia.nombre_validador_rrhh || 'RRHH Report Diario',
      vb_validado: true
    };
    const conceptoIns = `Liquidación Diaria Operador (${fechaIso}) <!--AUDIT:${JSON.stringify(auditObj)}-->`;
    await client.query(`
      INSERT INTO tits_costo_operacional (
        id_its, categoria, fecha, id_personal, nombre_personal,
        id_equipo, patente, concepto_detalle, tipo_calculo,
        cantidad_unidades, precio_unitario, monto_total,
        monto_desayuno, monto_almuerzo, monto_cena, monto_alojamiento, monto_traslado
      ) VALUES (
        $1, 'COSTO_HORA_OPERADOR', $2, $3, $4,
        $5, $6, $7, 'HORA_OPERADOR',
        $8, $9, $10,
        0, 0, 0, 0, 0
      );
    `, [its.id_its, fechaIso, idOperador, nombreOperador || 'OPERADOR', idEquipo, patenteEq || null, conceptoIns, cantHorasOp, precioUnitOp, montoTotalOp]);
  }

  // b) Sincronizar PENSIONES / Alimentación (Operador y Rigger) cuando es costeada por GSP
  const personasViat = [
    {
      rol: 'OPERADOR',
      idPer: idOperador,
      nomPer: nombreOperador || 'OPERADOR',
      montoViat: Math.round(Number(liqDia.monto_viatico_operador || 0))
    }
  ];
  if (liqDia.tiene_rigger) {
    personasViat.push({
      rol: 'RIGGER',
      idPer: idRigger,
      nomPer: nombreRigger || 'RIGGER',
      montoViat: Math.round(Number(liqDia.monto_viatico_rigger || 0))
    });
  }

  for (const pv of personasViat) {
    const rowsAlimOp = costosDia.filter(r =>
      ['PENSIONES', 'ALIMENTACION', 'VIATICOS_ALIMENTACION'].includes(String(r.categoria || '').toUpperCase()) &&
      matchPersona(r, pv.idPer, pv.nomPer, pv.rol === 'OPERADOR')
    );

    if (rowsAlimOp.length > 0 && alimentacionCargoGsp) {
      for (const rAlim of rowsAlimOp) {
        const catUp = String(rAlim.categoria || '').toUpperCase();
        if (catUp === 'PENSIONES') {
          const des = Number(rAlim.monto_desayuno || 0);
          const alm = Number(rAlim.monto_almuerzo || 0);
          const cen = Number(rAlim.monto_cena || 0);
          const alj = Number(rAlim.monto_alojamiento || 0);
          const tra = Number(rAlim.monto_traslado || 0);
          const sumComidas = des + alm + cen;
          let nDes = des;
          let nAlm = alm;
          let nCen = cen;
          if (sumComidas > 0) {
            nDes = Math.round((des / sumComidas) * pv.montoViat);
            nAlm = Math.round((alm / sumComidas) * pv.montoViat);
            nCen = Math.max(0, pv.montoViat - nDes - nAlm);
          } else {
            nDes = 0;
            nAlm = pv.montoViat;
            nCen = 0;
          }
          const desgPen = calcularDesgloseFilaPension({
            monto_desayuno: nDes,
            monto_almuerzo: nAlm,
            monto_cena: nCen,
            monto_alojamiento: alj,
            monto_traslado: tra
          }, crmPensiones);
          await client.query(`
            UPDATE tits_costo_operacional
            SET monto_desayuno = $1,
                monto_almuerzo = $2,
                monto_cena = $3,
                monto_total = $4
            WHERE id_costo_item = $5;
          `, [nDes, nAlm, nCen, desgPen.monto_total_gsp, rAlim.id_costo_item]);
        } else {
          await client.query(`
            UPDATE tits_costo_operacional
            SET precio_unitario = $1,
                monto_total = $1
            WHERE id_costo_item = $2;
          `, [pv.montoViat, rAlim.id_costo_item]);
        }
      }
    } else if (rowsAlimOp.length === 0 && pv.montoViat > 0 && alimentacionCargoGsp) {
      const desgPen = calcularDesgloseFilaPension({
        monto_desayuno: 0,
        monto_almuerzo: pv.montoViat,
        monto_cena: 0,
        monto_alojamiento: 0,
        monto_traslado: 0
      }, crmPensiones);
      await client.query(`
        INSERT INTO tits_costo_operacional (
          id_its, categoria, fecha, id_personal, nombre_personal,
          id_equipo, patente, concepto_detalle, tipo_calculo,
          cantidad_unidades, precio_unitario, monto_total,
          monto_desayuno, monto_almuerzo, monto_cena, monto_alojamiento, monto_traslado
        ) VALUES (
          $1, 'PENSIONES', $2, $3, $4,
          $5, $6, $7, 'DESGLOSE_PENSION',
          1, $8, $9,
          0, $8, 0, 0, 0
        );
      `, [its.id_its, fechaIso, pv.idPer, pv.nomPer, idEquipo, patenteEq || null, `Viático Alimentación (${pv.rol}) — Report Diario`, pv.montoViat, desgPen.monto_total_gsp]);
    }
  }

  // Recalcular totales globales en tits_informe_termino
  const sumRes = await client.query(`
    SELECT COALESCE(SUM(monto_total), 0) AS total_costos
    FROM tits_costo_operacional
    WHERE id_its = $1;
  `, [its.id_its]);
  const totalCostos = Math.round(Number(sumRes.rows[0]?.total_costos || 0));
  const totalIngresos = Number(its.total_ingresos_facturables || 0);
  const utilidadBruta = totalIngresos - totalCostos;
  const margenPct = totalIngresos > 0 ? Number(((utilidadBruta / totalIngresos) * 100).toFixed(2)) : 0;

  await client.query(`
    UPDATE tits_informe_termino
    SET total_costos_operacionales = $1,
        utilidad_bruta = $2,
        margen_porcentaje = $3,
        fecha_actualizacion = CURRENT_TIMESTAMP
    WHERE id_its = $4;
  `, [totalCostos, utilidadBruta, margenPct, its.id_its]);

  return {
    synced: true,
    id_its: its.id_its,
    total_costos_operacionales: totalCostos,
    utilidad_bruta: utilidadBruta,
    margen_porcentaje: margenPct
  };
}

/**
 * Construye las filas diarias precalculadas por persona (Operador y Rigger)
 * para las pestañas "Hora Operador" y "Viático Alimentación" según SPEC-078.
 * Preserva las ediciones y validaciones (V°B°) realizadas por Control de Gestión (Yiara).
 */
function construirPropuestaPersonalDiaria({
  movimientosDiarios = [],
  lineasComerciales = [],
  catalogoTarifas = [],
  tipoContexto = 'URBANO',
  horasMinimas = 8,
  idIts = null,
  prevHoraOperador = [],
  prevAlimentacion = []
}) {
  const eqFallback = movimientosDiarios[0] || {};
  const infoTarifaComercial = resolverTarifaPorCotizacion(lineasComerciales, eqFallback, catalogoTarifas);
  const tarifaComercialOperador = infoTarifaComercial.valor_hora;

  const nuevosHoraOperador = [];
  const nuevosAlimentacion = [];

  // Filtrar registros previos que correspondan a filas diarias reales (descartar agrupados legacy o JORGE PONCE fallback)
  const prevHoraValidos = (prevHoraOperador || []).filter(c => {
    const det = String(c.concepto_detalle || '');
    const esAgrupadoLegacy = det === 'Horas Operador Estándar Faena' || det === 'Horas Operador Traslado / Movilización';
    return !esAgrupadoLegacy || c.tarifa_modificada === true;
  });

  movimientosDiarios.forEach(mov => {
    const liq = calcularLiquidacionHorasDia({
      hora_salida: mov.hora_salida,
      hora_llegada: mov.hora_llegada,
      hora_inicio: mov.hora_inicio,
      hora_termino: mov.hora_termino,
      hora_retorno: mov.hora_retorno,
      colacion_minutos: mov.colacion_minutos,
      horas_reales_report: mov.horas_reales_report,
      regimen: tipoContexto,
      horas_minimas: horasMinimas
    });

    const viat = calcularViaticoAlimentacionDia({
      condicion_dia: mov.condicion_dia,
      hora_salida: mov.hora_salida,
      hora_llegada: mov.hora_llegada,
      hora_inicio: mov.hora_inicio,
      hora_termino: mov.hora_termino,
      hora_retorno: mov.hora_retorno,
      colacion_minutos: mov.colacion_minutos,
      horas_reales_fallback: mov.horas_reales_report
    });

    const personasDia = [];
    if (mov.id_user_operador || mov.nombre_operador) {
      personasDia.push({
        id_personal: mov.id_user_operador || null,
        nombre_personal: mov.nombre_operador || 'OPERADOR S/N',
        rol_personal: 'OPERADOR'
      });
    }
    if (mov.id_user_rigger || mov.nombre_rigger) {
      personasDia.push({
        id_personal: mov.id_user_rigger || null,
        nombre_personal: mov.nombre_rigger || 'RIGGER S/N',
        rol_personal: 'RIGGER'
      });
    }

    personasDia.forEach(pers => {
      // Evitar duplicar a la misma persona/rol en la misma fecha y equipo
      const yaRegistradoDia = nuevosHoraOperador.some(n =>
        n.fecha === mov.fecha &&
        n.rol_personal === pers.rol_personal &&
        ((pers.id_personal && n.id_personal && Number(n.id_personal) === Number(pers.id_personal)) ||
         (n.nombre_personal && pers.nombre_personal && n.nombre_personal.toUpperCase() === pers.nombre_personal.toUpperCase()))
      );
      if (yaRegistradoDia) return;

      const esRigger = pers.rol_personal === 'RIGGER';
      const liqRep = mov.liquidacion_report || null;
      const infoTarifaMov = (!esRigger && mov.id_equipo && Array.isArray(mov.lineas_comerciales_equipo) && mov.lineas_comerciales_equipo.length > 0)
        ? resolverTarifaPorCotizacion(mov.lineas_comerciales_equipo, mov, catalogoTarifas)
        : infoTarifaComercial;
      const tarifaSug = esRigger ? 0 : (liqRep?.tarifa_sugerida || infoTarifaMov.valor_hora);

      // Buscar si ya existía fila guardada para esta fecha + persona + rol
      const matchPrevHora = prevHoraValidos.find(p =>
        p.fecha === mov.fecha &&
        ((pers.id_personal && Number(p.id_personal) === Number(pers.id_personal)) ||
         (p.nombre_personal && p.nombre_personal.toUpperCase() === pers.nombre_personal.toUpperCase())) &&
        (!p.rol_personal || p.rol_personal === pers.rol_personal)
      );

      // SPEC-106 / REQ-1117: Priorizar ediciones explícitas en ITS (fueModificadaHoraIts), luego valores verificados en Report Diario (liqRep)
      const tieneLiqRep = Boolean(liqRep);
      const fueModificadaHoraIts = Boolean(matchPrevHora && matchPrevHora.tarifa_modificada === true);
      const fueModificadaHora = Boolean(fueModificadaHoraIts || (!esRigger && liqRep?.tarifa_modificada === true));

      const precioAplicado = esRigger
        ? 0
        : (fueModificadaHoraIts && matchPrevHora.precio_unitario !== undefined && matchPrevHora.precio_unitario !== null
            ? parseFloat(matchPrevHora.precio_unitario)
            : (tieneLiqRep && Number(liqRep.precio_unitario) > 0 ? Number(liqRep.precio_unitario) : tarifaSug));

      const hrsFaenaDia = fueModificadaHoraIts && matchPrevHora.horas_faena_pagar !== undefined
        ? Number(matchPrevHora.horas_faena_pagar)
        : (esRigger
            ? (tieneLiqRep && liqRep.horas_totales_rigger !== undefined ? Number(liqRep.horas_totales_rigger) : liq.horas_faena_pagar)
            : (tieneLiqRep && liqRep.horas_faena_pagar !== undefined ? Number(liqRep.horas_faena_pagar) : liq.horas_faena_pagar));
      const hrsFleteDia = fueModificadaHoraIts && matchPrevHora.horas_flete_pagar !== undefined
        ? Number(matchPrevHora.horas_flete_pagar)
        : (esRigger
            ? 0
            : (tieneLiqRep && liqRep.horas_flete_pagar !== undefined ? Number(liqRep.horas_flete_pagar) : liq.horas_flete_pagar));

      const hrsTotalesPagar = fueModificadaHoraIts && parseFloat(matchPrevHora.cantidad_unidades) >= 0
        ? parseFloat(matchPrevHora.cantidad_unidades)
        : (esRigger
            ? (tieneLiqRep && liqRep.horas_totales_rigger !== undefined ? Number(liqRep.horas_totales_rigger) : liq.horas_totales_pagar)
            : (tieneLiqRep && liqRep.horas_totales_pagar !== undefined ? Number(liqRep.horas_totales_pagar) : liq.horas_totales_pagar));
      const montoTotalHora = esRigger ? 0 : Math.round(hrsTotalesPagar * precioAplicado);

      nuevosHoraOperador.push({
        id_costo_item: matchPrevHora?.id_costo_item || null,
        id_its: idIts,
        id_reporte_avance: mov.id_reporte_avance || null,
        report_validado: mov.estado_reporte === 'VALIDADO_ANALISTA' || Boolean(liqRep?.validado_rrhh),
        categoria: 'COSTO_HORA_OPERADOR',
        fecha: mov.fecha,
        id_personal: pers.id_personal,
        nombre_personal: pers.nombre_personal,
        rol_personal: pers.rol_personal,
        id_equipo: mov.id_equipo || null,
        patente: mov.patente || '',
        equipo_modelo: mov.equipo_modelo || '',
        glosa_comercial: infoTarifaComercial.glosa_comercial,
        toneladas_comercial: infoTarifaComercial.toneladas_comercial,
        numero_oc: matchPrevHora?.numero_oc || null,
        concepto_detalle: esRigger
          ? `Registro Horas Rigger (${mov.fecha}) — Traspasado desde Report Diario`
          : `Liquidación Diaria Operador (${mov.fecha}) — Cotizado: ${infoTarifaComercial.glosa_comercial}`,
        tipo_calculo: 'HORA_OPERADOR',
        hora_salida: (fueModificadaHoraIts && matchPrevHora?.hora_salida) || mov.hora_salida || matchPrevHora?.hora_salida || null,
        hora_llegada: (fueModificadaHoraIts && matchPrevHora?.hora_llegada) || mov.hora_llegada || matchPrevHora?.hora_llegada || null,
        hora_termino: (fueModificadaHoraIts && matchPrevHora?.hora_termino) || mov.hora_termino || matchPrevHora?.hora_termino || null,
        hora_retorno: (fueModificadaHoraIts && matchPrevHora?.hora_retorno) || mov.hora_retorno || matchPrevHora?.hora_retorno || null,
        colacion_minutos: mov.colacion_minutos,
        colacion_horas: liq.colacion_horas,
        horas_reales_equipo: liq.horas_reales_equipo,
        horas_standby_gsp: mov.horas_standby_gsp,
        horas_standby_cliente: mov.horas_standby_cliente,
        horas_faena_pagar: hrsFaenaDia,
        horas_flete_pagar: hrsFleteDia,
        cantidad_unidades: hrsTotalesPagar,
        precio_unitario: precioAplicado,
        monto_total: montoTotalHora,
        tarifa_sugerida: tarifaSug,
        tarifa_no_aplica: esRigger,
        tarifa_modificada: fueModificadaHora,
        modificado_por: fueModificadaHora ? (liqRep?.nombre_validador_rrhh || matchPrevHora?.modificado_por || 'Yara') : null,
        vb_validado: matchPrevHora?.vb_validado !== undefined ? Boolean(matchPrevHora.vb_validado) : true,
        monto_desayuno: 0,
        monto_almuerzo: 0,
        monto_cena: 0,
        monto_alojamiento: 0,
        monto_traslado: 0,
        tipo_estanque: null,
        archivo_comprobante_url: null
      });

      // Fila diaria precalculada de Viático Alimentación (Operador y Rigger)
      const matchPrevAlim = (prevAlimentacion || []).find(a =>
        a.fecha === mov.fecha &&
        ((pers.id_personal && Number(a.id_personal) === Number(pers.id_personal)) ||
         (a.nombre_personal && a.nombre_personal.toUpperCase() === pers.nombre_personal.toUpperCase())) &&
        (!a.rol_personal || a.rol_personal === pers.rol_personal)
      );

      const fueModificadoViatIts = Boolean(matchPrevAlim && matchPrevAlim.tarifa_modificada === true);
      const viatRepMonto = esRigger ? liqRep?.monto_viatico_rigger : liqRep?.monto_viatico_operador;
      const viatRepMod = esRigger ? Boolean(liqRep?.viatico_rigger_modificado) : Boolean(liqRep?.viatico_modificado);
      const fueModificadoViat = Boolean(fueModificadoViatIts || viatRepMod);

      // RESOLUCIÓN DE FONDO (REQ-1128 / SPEC-117): Si es Rigger y el monto en liqRep venía en 0 sin modificar, recomputar con escala tabular viat.monto_viatico
      const montoViatAplicado = fueModificadoViatIts
        ? parseFloat(matchPrevAlim.monto_total || 0)
        : (tieneLiqRep && viatRepMonto !== undefined && viatRepMonto !== null && (esRigger ? (viatRepMod || Number(viatRepMonto) > 0) : true)
            ? Number(viatRepMonto)
            : viat.monto_viatico);

      const etiquetasCondicion = {
        IDA_Y_REGRESO: 'Ida y Regreso en el Día',
        SALIDA_OBRA: 'Salida a Obra (Queda en Faena)',
        PERMANENCIA_OBRA: 'Permanencia en Obra',
        RETORNO_PLANTA: 'Retorno desde Obra a Planta'
      };

      nuevosAlimentacion.push({
        id_costo_item: matchPrevAlim?.id_costo_item || null,
        id_its: idIts,
        id_reporte_avance: mov.id_reporte_avance || null,
        report_validado: mov.estado_reporte === 'VALIDADO_ANALISTA' || Boolean(liqRep?.validado_rrhh),
        categoria: 'ALIMENTACION',
        fecha: mov.fecha,
        id_personal: pers.id_personal,
        nombre_personal: pers.nombre_personal,
        rol_personal: pers.rol_personal,
        id_equipo: mov.id_equipo || null,
        patente: mov.patente || '',
        equipo_modelo: mov.equipo_modelo || '',
        numero_oc: matchPrevAlim?.numero_oc || null,
        condicion_dia: viat.condicion_dia,
        condicion_label: matchPrevAlim?.condicion_label || matchPrevAlim?.concepto_detalle || etiquetasCondicion[viat.condicion_dia] || viat.condicion_dia,
        desde: viat.desde,
        hasta: viat.hasta,
        colacion_horas: viat.colacion_horas,
        horas_efectivas: viat.horas_efectivas,
        horas_redondeadas: viat.horas_redondeadas,
        concepto_detalle: matchPrevAlim?.concepto_detalle || matchPrevAlim?.condicion_label || `${etiquetasCondicion[viat.condicion_dia] || viat.condicion_dia} (${viat.desde} a ${viat.hasta}, Col: ${viat.colacion_horas}h -> ${viat.horas_redondeadas}h ef.)`,
        tipo_calculo: 'MONTO_DIRECTO',
        cantidad_unidades: viat.horas_redondeadas,
        precio_unitario: montoViatAplicado,
        monto_total: montoViatAplicado,
        tarifa_sugerida: viat.monto_viatico,
        tarifa_modificada: fueModificadoViat,
        modificado_por: fueModificadoViat ? (liqRep?.nombre_validador_rrhh || matchPrevAlim?.modificado_por || 'Yara') : null,
        vb_validado: matchPrevAlim?.vb_validado !== undefined ? Boolean(matchPrevAlim.vb_validado) : true,
        monto_desayuno: 0,
        monto_almuerzo: 0,
        monto_cena: 0,
        monto_alojamiento: 0,
        monto_traslado: 0,
        tipo_estanque: null,
        archivo_comprobante_url: null
      });
    });
  });

  // Conservar ítems manuales extra que Yiara haya agregado manualmente en fechas/personas adicionales
  (prevHoraOperador || []).forEach(h => {
    if (!h.tarifa_modificada && h.id_reporte_avance) return;
    const yaExiste = nuevosHoraOperador.some(n =>
      n.fecha === h.fecha &&
      (!h.rol_personal || n.rol_personal === h.rol_personal) &&
      ((n.id_personal && h.id_personal && Number(n.id_personal) === Number(h.id_personal)) ||
       (n.nombre_personal && h.nombre_personal && n.nombre_personal.toUpperCase() === h.nombre_personal.toUpperCase()))
    );
    if (!yaExiste && h.nombre_personal) {
      nuevosHoraOperador.push(h);
    }
  });

  (prevAlimentacion || []).forEach(a => {
    if (!a.tarifa_modificada) return;
    const yaExiste = nuevosAlimentacion.some(n =>
      n.fecha === a.fecha &&
      ((n.id_personal && a.id_personal && Number(n.id_personal) === Number(a.id_personal)) ||
       (n.nombre_personal && a.nombre_personal && n.nombre_personal.toUpperCase() === a.nombre_personal.toUpperCase()))
    );
    if (!yaExiste && a.nombre_personal) {
      nuevosAlimentacion.push(a);
    }
  });

  return {
    costo_hora_operador: nuevosHoraOperador,
    alimentacion: nuevosAlimentacion
  };
}

/**
 * REQ-1260: Segmenta la propuesta de Costo Valor Hora Operador en 2 líneas por período
 * por cada combinación (operador/rigger, patente):
 *   1) Flete / Traslado (desde traslados reales en tequ_log_desplazamiento o horas_flete_pagar)
 *   2) Horas Report (desde horas de faena reportadas en el período)
 */
function construirPropuestaPersonalSegmentada({
  costoHoraDiario = [],
  viajesRows = [],
  fechaInicio = null,
  fechaFin = null,
  idIts = null
}) {
  const toMinHHMM = (hhmm) => {
    if (!hhmm || !/^\d{2}:\d{2}$/.test(String(hhmm).trim())) return null;
    const [h, m] = String(hhmm).trim().split(':').map(Number);
    return h * 60 + m;
  };
  const diffHorasTramo = (ini, fin) => {
    const m1 = toMinHHMM(ini);
    const m2 = toMinHHMM(fin);
    if (m1 === null || m2 === null) return 0;
    let d = m2 - m1;
    if (d < 0) d += 24 * 60;
    return Number((d / 60).toFixed(2));
  };

  // Calcular horas reales de traslado declaradas en tequ_log_desplazamiento por (id_user_chofer / patente)
  const calcHorasViajesGrupo = (idPersonal, nombrePersonal, patenteNorm) => {
    let totalHrs = 0;
    (viajesRows || []).forEach(v => {
      const vPat = String(v.patente || '').replace(/[^A-Z0-9]/gi, '').toUpperCase();
      const vNom = `${v.chofer_nombre || ''} ${v.chofer_apellido || ''}`.replace(/\s+/g, ' ').trim().toUpperCase();
      const coincidePat = patenteNorm && vPat && patenteNorm === vPat;
      const coincideChofer = (idPersonal && v.id_user_chofer && Number(idPersonal) === Number(v.id_user_chofer)) ||
        (nombrePersonal && vNom && nombrePersonal.toUpperCase() === vNom);
      if (!coincidePat && !coincideChofer) return;
      totalHrs += diffHorasTramo(v.hora_salida_patio, v.hora_llegada_faena);
      totalHrs += diffHorasTramo(v.hora_salida_faena, v.hora_llegada_patio);
    });
    return Number(totalHrs.toFixed(2));
  };

  const grupos = new Map();
  (costoHoraDiario || []).forEach(item => {
    const persKey = item.id_personal ? `U_${item.id_personal}` : `N_${String(item.nombre_personal || '').trim().toUpperCase()}`;
    const patNorm = String(item.patente || '').replace(/[^A-Z0-9]/gi, '').toUpperCase();
    const rolKey = String(item.rol_personal || 'OPERADOR').toUpperCase();
    const key = `${persKey}__${rolKey}__${patNorm}`;

    if (!grupos.has(key)) {
      grupos.set(key, {
        base: item,
        patNorm,
        esRigger: rolKey === 'RIGGER' || item.tarifa_no_aplica === true,
        horasFaena: 0,
        horasFleteReport: 0,
        fechas: [],
        tarifa: Number(item.precio_unitario || 0),
        tarifaSugerida: Number(item.tarifa_sugerida || item.precio_unitario || 0),
        tarifaModificada: Boolean(item.tarifa_modificada),
        modificadoPor: item.modificado_por || null,
        reportValidado: Boolean(item.report_validado),
        vbValidado: item.vb_validado !== undefined ? Boolean(item.vb_validado) : true
      });
    }
    const g = grupos.get(key);
    const hrsFleteItem = Number(item.horas_flete_pagar || 0);
    const hrsTotItem = Number(item.cantidad_unidades || 0);
    const hrsFaenaItem = item.horas_faena_pagar !== undefined && item.horas_faena_pagar !== null
      ? Number(item.horas_faena_pagar)
      : Math.max(0, hrsTotItem - hrsFleteItem);
    g.horasFaena += hrsFaenaItem;
    g.horasFleteReport += hrsFleteItem;
    if (item.fecha) g.fechas.push(String(item.fecha).slice(0, 10));
    if (Number(item.precio_unitario || 0) > 0 && g.tarifa === 0) g.tarifa = Number(item.precio_unitario);
    if (item.tarifa_modificada) g.tarifaModificada = true;
    if (item.report_validado) g.reportValidado = true;
  });

  const resultado = [];
  for (const g of grupos.values()) {
    const b = g.base;
    const fechasOrd = g.fechas.filter(Boolean).sort();
    const fRef = fechaFin || fechasOrd[fechasOrd.length - 1] || fechaInicio || fechasOrd[0] || new Date().toISOString().slice(0, 10);
    const fDesde = fechaInicio || fechasOrd[0] || fRef;
    const fHasta = fechaFin || fechasOrd[fechasOrd.length - 1] || fRef;
    const rangoLabel = fDesde === fHasta ? fDesde : `${fDesde} a ${fHasta}`;

    const hrsViajesLog = g.esRigger ? 0 : calcHorasViajesGrupo(b.id_personal, b.nombre_personal, g.patNorm);
    const hrsFleteFinal = Number((g.horasFleteReport > 0 ? g.horasFleteReport : hrsViajesLog).toFixed(2));
    const hrsReportFinal = Number(g.horasFaena.toFixed(2));
    const tarifaFinal = g.esRigger ? 0 : Number(g.tarifa || 0);

    // Línea 1: Flete / Traslado
    resultado.push({
      id_costo_item: null,
      id_its: idIts,
      id_reporte_avance: b.id_reporte_avance || null,
      report_validado: g.reportValidado,
      categoria: 'COSTO_HORA_OPERADOR',
      tramo_operador: 'FLETE',
      fecha: fRef,
      id_personal: b.id_personal || null,
      nombre_personal: b.nombre_personal || 'OPERADOR S/N',
      rol_personal: b.rol_personal || 'OPERADOR',
      id_equipo: b.id_equipo || null,
      patente: b.patente || '',
      equipo_modelo: b.equipo_modelo || '',
      glosa_comercial: b.glosa_comercial || '',
      toneladas_comercial: b.toneladas_comercial || 0,
      numero_oc: null,
      concepto_detalle: `Flete / Traslado (${rangoLabel})`,
      tipo_calculo: 'HORA_OPERADOR',
      horas_faena_pagar: 0,
      horas_flete_pagar: hrsFleteFinal,
      cantidad_unidades: hrsFleteFinal,
      precio_unitario: tarifaFinal,
      monto_total: g.esRigger ? 0 : Math.round(hrsFleteFinal * tarifaFinal),
      tarifa_sugerida: g.esRigger ? 0 : g.tarifaSugerida,
      tarifa_no_aplica: g.esRigger,
      tarifa_modificada: g.tarifaModificada,
      modificado_por: g.modificadoPor,
      vb_validado: g.vbValidado,
      monto_desayuno: 0,
      monto_almuerzo: 0,
      monto_cena: 0,
      monto_alojamiento: 0,
      monto_traslado: 0,
      tipo_estanque: null,
      archivo_comprobante_url: null
    });

    // Línea 2: Horas Report
    resultado.push({
      id_costo_item: null,
      id_its: idIts,
      id_reporte_avance: b.id_reporte_avance || null,
      report_validado: g.reportValidado,
      categoria: 'COSTO_HORA_OPERADOR',
      tramo_operador: 'REPORT',
      fecha: fRef,
      id_personal: b.id_personal || null,
      nombre_personal: b.nombre_personal || 'OPERADOR S/N',
      rol_personal: b.rol_personal || 'OPERADOR',
      id_equipo: b.id_equipo || null,
      patente: b.patente || '',
      equipo_modelo: b.equipo_modelo || '',
      glosa_comercial: b.glosa_comercial || '',
      toneladas_comercial: b.toneladas_comercial || 0,
      numero_oc: null,
      concepto_detalle: `Horas Report (${rangoLabel})`,
      tipo_calculo: 'HORA_OPERADOR',
      horas_faena_pagar: hrsReportFinal,
      horas_flete_pagar: 0,
      cantidad_unidades: hrsReportFinal,
      precio_unitario: tarifaFinal,
      monto_total: g.esRigger ? 0 : Math.round(hrsReportFinal * tarifaFinal),
      tarifa_sugerida: g.esRigger ? 0 : g.tarifaSugerida,
      tarifa_no_aplica: g.esRigger,
      tarifa_modificada: g.tarifaModificada,
      modificado_por: g.modificadoPor,
      vb_validado: g.vbValidado,
      monto_desayuno: 0,
      monto_almuerzo: 0,
      monto_cena: 0,
      monto_alojamiento: 0,
      monto_traslado: 0,
      tipo_estanque: null,
      archivo_comprobante_url: null
    });
  }

  return resultado;
}

/**
 * itsController.js
 * Controlador para la liquidación relacional del Informe de Término de Servicio (ITS)
 * Gobernado por Spec 46 (.agents/specs/46_informe_termino_servicio_its_spec.md)
 */
// REQ-1267: Evaluación centralizada de RBAC, exclusión de SECRETARIA (38) y Segregación de Funciones (SoD) en ITS
async function evaluarPermisoFirmaPasoITS(conn, { idUser, orden, its, paso1UserId }) {
  const uid = Number(idUser || 0);
  if (!uid) {
    return {
      permitido: false,
      code: 'NO_AUTENTICADO',
      motivo: 'Autenticación requerida para firmar o devolver este paso del ITS.'
    };
  }
  if (Number(orden) === 1) {
    return { permitido: true, code: null, motivo: null };
  }

  const rolRes = await conn.query(
    `SELECT ur.id_rol
     FROM tsec_user_roles ur
     WHERE ur.id_user = $1;`,
    [uid]
  );
  const rolesIds = rolRes.rows.map(r => Number(r.id_rol));
  const esAdmin = rolesIds.includes(1);
  const esSecretaria = rolesIds.includes(38) && !esAdmin;

  if (Number(orden) === 2) {
    if (esSecretaria) {
      return {
        permitido: false,
        code: 'ROL_SECRETARIA_EXCLUIDO',
        motivo: 'Su perfil de Secretaría no está autorizado para aprobar o devolver el Paso 2 (V°B° Jefatura de Operaciones).'
      };
    }
    if (!esAdmin && !rolesIds.includes(32)) {
      return {
        permitido: false,
        code: 'ROL_NO_AUTORIZADO_PASO',
        motivo: 'Su perfil no tiene rol de Jefatura de Operaciones / Aprobador ITS (GSP_APROB) para firmar o devolver el Paso 2.'
      };
    }
    const idElab = Number(its?.id_user_elaborado || 0);
    const idPaso1 = Number(paso1UserId || 0);
    if (!esAdmin && ((idElab > 0 && uid === idElab) || (idPaso1 > 0 && uid === idPaso1))) {
      return {
        permitido: false,
        code: 'SOD_MISMO_FIRMANTE',
        motivo: 'Segregación de funciones (SoD): quien elaboró o firmó el Paso 1 no puede aprobar ni devolver el Paso 2.'
      };
    }
    return { permitido: true, code: null, motivo: null };
  }

  if (Number(orden) === 3) {
    if (!esAdmin && !rolesIds.includes(33)) {
      return {
        permitido: false,
        code: 'ROL_NO_AUTORIZADO_PASO',
        motivo: 'Su perfil no tiene autorización de Contabilidad (GSP_CONTA) para firmar o devolver el Paso 3.'
      };
    }
    return { permitido: true, code: null, motivo: null };
  }

  return {
    permitido: false,
    code: 'PASO_INVALIDO',
    motivo: `Paso ${orden} no habilitado para firma.`
  };
}

const itsController = {
  // 1. Obtener contexto completo del ITS (Cabecera, Jornadas y Costos 8 categorías)
  async getITS(req, res) {
    try {
      const { id_proyecto } = req.params;
      if (!id_proyecto) {
        return res.status(400).json({ success: false, message: 'id_proyecto es requerido' });
      }

      // 1.1 Obtener datos del proyecto
      const proyRes = await pool.query(`
        SELECT 
          p.id_proyecto,
          p.codi_proyecto,
          p.nombre_proyecto,
          p.id_proyecto_estado,
          p.id_empresa,
          p.json_field,
          COALESCE(clt.razon_social, clt.name_empresa, p.json_field->'crm_v1'->>'cliente_nombre', p.json_field->'crm_v1'->>'contacto_nombre', p.json_field->>'cliente_nombre', 'Cliente') AS cliente_nombre,
          COALESCE(clt.rut_empresa, p.json_field->'crm_v1'->>'cliente_rut', p.json_field->>'cliente_rut', '') AS cliente_rut,
          emp.id_empresa AS empresa_id,
          COALESCE(emp.razon_social, emp.name_empresa, 'SAN PABLO') AS empresa_razon_social,
          COALESCE(emp.name_empresa, emp.razon_social, 'SAN PABLO') AS empresa_nombre_fantasia,
          COALESCE(emp.rut_empresa, '52004162-1') AS empresa_rut,
          COALESCE(emp.giro, 'Arriendo de Maquinarias y Grúas') AS empresa_giro,
          COALESCE(emp.direccion, emp.direccion_facturacion, 'Panamericana Norte #1020') AS empresa_direccion,
          COALESCE(emp.fono_contacto, '+56 9 9842 1094') AS empresa_fono,
          COALESCE(emp.logo_empresa, 'logo-sanpablo.png') AS empresa_logo,
          COALESCE(emp.name_empresa, emp.razon_social, 'Grúas San Pablo SpA') AS empresa_facturacion,
          COALESCE(p.json_field->'crm_v1'->>'obra_nombre', p.json_field->>'obra_nombre', p.nombre_proyecto) AS obra_nombre,
          COALESCE(p.json_field->'crm_v1'->>'obra_ciudad', p.json_field->>'obra_ciudad', 'Santiago') AS obra_ciudad
        FROM tpry_proyecto p
        LEFT JOIN tpar_empresas clt ON p.id_empresa_cliente = clt.id_empresa
        LEFT JOIN tpar_empresas emp ON p.id_empresa = emp.id_empresa
        WHERE p.id_proyecto = $1;
      `, [id_proyecto]);

      if (proyRes.rows.length === 0) {
        return res.status(404).json({ success: false, message: 'Proyecto no encontrado' });
      }
      const proyecto = proyRes.rows[0];

      // 1.2 Parámetros comerciales de CRM (PLAN DE CONTINGENCIA: Desconexión de tabla congelada tpry_linea_servicio)
      const crmV1 = proyecto.json_field?.crm_v1 || {};
      const lineasRaw = crmV1.lineas_operativas_vigentes || crmV1.lineas_servicio || crmV1.snapshot_comercial?.lines || proyecto.json_field?.comercial_v1?.servicios || proyecto.json_field?.cotizacion_v1?.servicios || [];
      const lineas = (lineasRaw || []).filter(l => !esLineaRiggerFantasma(l));
      let valorHoraPactado = 0;
      let valorFijoPactado = 0;
      let valorAdicionalesFijosPactados = 0;
      let lineasAdicionalesFijas = [];
      let valorFletePactado = 0;
      let unidadFletePactado = '';
      let horasMinimas = 8.0;
      let esValorFijoComercial = Boolean(crmV1.es_valor_fijo);
      let tieneLineaPorHora = false;
      let tieneLineaTraslado = false;
      let ventaNetaProyectadaComercial = 0;

      lineas.forEach(l => {
        const tipo = (l.tipo || l.categoria || '').toUpperCase().trim();
        const desc = (l.descripcion || l.concepto || '').toUpperCase();
        const unid = (l.unidad || l.unidad_cobro || '').toUpperCase().trim();
        const subcat = (l.subcategoria || '').toUpperCase();
        const precio = parseFloat(l.valorUnitario || l.precio_unitario || l.valor_unitario || l.tarifa || 0);
        const sub = calcularSubtotalNodo(l);
        ventaNetaProyectadaComercial += sub;

        const esLineaTraslado = tipo === 'TRASLADOS' || tipo.includes('TRASLADO') || tipo.includes('FLETE') || unid.includes('FLETE') || unid.includes('TRASLADO') || (tipo === '' && (desc.includes('FLETE') || desc.includes('TRASLADO') || subcat.includes('FLETE') || subcat.includes('CAMA BAJA')));

        if (esLineaTraslado) {
          tieneLineaTraslado = true;
          valorFletePactado += (sub > 0 ? sub : precio);
          if (!unidadFletePactado && unid) unidadFletePactado = unid;
        } else {
          const esPeriodico = unid.includes('DIARI') || unid === 'DIA' || unid === 'DÍA' || unid.includes('MES') || unid.includes('MENSUAL') || unid.includes('SEMAN');
          const esFijo = !esPeriodico && (unid.includes('FIJO') || unid.includes('SUMA ALZADA') || tipo.includes('FIJO') || desc.includes('VALOR FIJO'));
          if (esFijo) {
            const rolUpper = String(l.rol_nodo || '').toUpperCase();
            const esSecundaria = Boolean(
              l.id_linea_servicio_padre ||
              ['OTROS', 'ACCESORIO', 'HIJO_COMERCIAL', 'PERSONAL'].includes(rolUpper) ||
              tipo.includes('PERSONAL') ||
              desc.includes('RIGGER') ||
              subcat.includes('RIGGER')
            );
            if (esSecundaria) {
              valorAdicionalesFijosPactados += (precio > 0 ? precio : sub);
            } else {
              esValorFijoComercial = true;
              valorFijoPactado += (precio > 0 ? precio : sub);
            }
          } else if (precio > 0 && unid.includes('HORA')) {
            tieneLineaPorHora = true;
            if (valorHoraPactado === 0) valorHoraPactado = precio;
            if (parseFloat(l.pisoMinimo || l.piso_minimo || l.horas_minimas || l.cantidad_horas) > 0) {
              horasMinimas = parseFloat(l.pisoMinimo || l.piso_minimo || l.horas_minimas || l.cantidad_horas);
            }
          } else if (precio > 0 && valorHoraPactado === 0 && !esValorFijoComercial) {
            valorHoraPactado = precio;
            if (parseFloat(l.pisoMinimo || l.piso_minimo || l.horas_minimas || l.cantidad_horas) > 0) {
              horasMinimas = parseFloat(l.pisoMinimo || l.piso_minimo || l.horas_minimas || l.cantidad_horas);
            }
          }
        }
      });

      if (tieneLineaPorHora) {
        esValorFijoComercial = false;
        if (valorFijoPactado > 0) {
          valorAdicionalesFijosPactados += valorFijoPactado;
          valorFijoPactado = 0;
        }
      } else if (esValorFijoComercial && valorAdicionalesFijosPactados > 0) {
        valorFijoPactado += valorAdicionalesFijosPactados;
        valorAdicionalesFijosPactados = 0;
      }

      let esSoloTraslado = tieneLineaTraslado && !tieneLineaPorHora && !esValorFijoComercial && valorFijoPactado === 0 && valorAdicionalesFijosPactados === 0;

      if ((esValorFijoComercial && !tieneLineaPorHora) || esSoloTraslado) {
        valorHoraPactado = 0;
        horasMinimas = 0;
      }

      const modoClsIts = getModoClasificador();
      const ssotIts = resumirParametrosComercialesOT(proyecto.json_field || {});
      if (modoClsIts === 'SHADOW') {
        registrarShadowDiff('itsController.resumenComercial', id_proyecto,
          { esValorFijoComercial, valorFijoPactado, valorAdicionalesFijosPactados, valorHoraPactado, horasMinimas, valorFletePactado },
          { esValorFijoPrincipal: ssotIts.esValorFijoPrincipal, valorFijoPrincipal: ssotIts.valorFijoPrincipal, valorAdicionalesFijos: ssotIts.valorAdicionalesFijos, valorHoraPrincipal: ssotIts.valorHoraPrincipal, horasMinimasPrincipal: ssotIts.horasMinimasPrincipal, valorFlete: ssotIts.valorFlete }
        );
      }
      if (modoClsIts === 'ACTIVE') {
        esValorFijoComercial = ssotIts.esValorFijoPrincipal;
        tieneLineaPorHora = !ssotIts.esValorFijoPrincipal && !ssotIts.esSoloTraslado;
        esSoloTraslado = ssotIts.esSoloTraslado;
        valorHoraPactado = ssotIts.valorHoraPrincipal;
        horasMinimas = ssotIts.horasMinimasPrincipal;
        valorFijoPactado = ssotIts.valorFijoPrincipal;
        valorAdicionalesFijosPactados = ssotIts.valorAdicionalesFijos;
        lineasAdicionalesFijas = ssotIts.lineasAdicionalesFijas;
        valorFletePactado = ssotIts.valorFlete;
        unidadFletePactado = ssotIts.unidadFlete;
        ventaNetaProyectadaComercial = ssotIts.ventaNetaProyectada;
      }

      // Helper por equipo para resolver su línea comercial exacta en faenas multimáquina (sin aplastar tarifas)
      const lineasEquiposComerciales = (modoClsIts === 'ACTIVE' && ssotIts.lineasEquiposComerciales.length > 0)
        ? ssotIts.lineasEquiposComerciales
        : lineas.filter(l => {
        const t = String(l.tipo || l.categoria || '').toUpperCase();
        const s = String(l.subcategoria || '').toUpperCase();
        const d = String(l.descripcion || l.concepto || '').toUpperCase();
        const u = String(l.unidad || l.unidad_cobro || '').toUpperCase();
        const esTr = t === 'TRASLADOS' || t.includes('TRASLADO') || t.includes('FLETE') || u.includes('TRASLADO') || u.includes('FLETE') || s.includes('FLETE');
        const esPer = t.includes('PERSONAL') || s.includes('RIGGER') || d.includes('RIGGER');
        return !esTr && !esPer;
      });
      const relTodosEquiposRes = await pool.query(`
        SELECT re.*
        FROM tpry_rel_equipo re
        WHERE re.id_proyecto = $1 AND COALESCE(re.estado_real, 'PROGRAMADO') != 'CANCELADO'
        ORDER BY CASE WHEN COALESCE(re.estado_real, 'PROGRAMADO') = 'REEMPLAZADO' THEN 1 ELSE 0 END, re.id_rel_equipo DESC
      `, [id_proyecto]).catch(() => ({ rows: [] }));
      const uidPorEquipoItsMap = new Map();
      (relTodosEquiposRes.rows || []).forEach(relRow => {
        const eid = Number(relRow.id_equipo || 0);
        const uid = relRow.uid_linea_comercial ? String(relRow.uid_linea_comercial).trim() : '';
        if (eid > 0 && uid && !uidPorEquipoItsMap.has(eid)) {
          uidPorEquipoItsMap.set(eid, uid);
        }
      });

      const resolverLineaEquipoComercial = (idEquipo, tipoEquipo = '', modeloEquipo = '', opts = {}) => {
        const eqIdNum = Number(idEquipo || 0);
        const usedSet = opts?.usedLineIdx instanceof Set ? opts.usedLineIdx : null;
        const isAvailable = (i) => !usedSet || !usedSet.has(i);
        const pick = (idx) => {
          if (idx < 0) return null;
          if (usedSet) usedSet.add(idx);
          return lineasEquiposComerciales[idx];
        };

        // Prioridad 1 (SSOT Relacional): Match determinista por uid_linea_comercial
        if (eqIdNum > 0 && uidPorEquipoItsMap.has(eqIdNum)) {
          const uidBuscado = uidPorEquipoItsMap.get(eqIdNum);
          const idxUid = lineasEquiposComerciales.findIndex((l, i) => isAvailable(i) && String(l._uid || l.uid_linea_comercial || '').trim() === uidBuscado);
          if (idxUid >= 0) return pick(idxUid);
        }
        const eqInfo = { id_equipo: eqIdNum, tipo_equipo: tipoEquipo, modelo: modeloEquipo };
        if (eqIdNum > 0) {
          const idxId = lineasEquiposComerciales.findIndex((l, i) =>
            isAvailable(i) &&
            Number(l.equipo_asignado_id || l.id_equipo || l.id_equipo_sugerido || 0) === eqIdNum &&
            esCompatibleFamiliaEquipo(l, eqInfo)
          );
          if (idxId >= 0) return pick(idxId);
        }
        // Prioridad 3: Match por tarifa real de jornada cuando existen múltiples líneas de la misma familia
        const tarifaRef = Number(opts?.tarifaRef || 0);
        if (tarifaRef > 0) {
          const idxTarifa = lineasEquiposComerciales.findIndex((l, i) => {
            if (!isAvailable(i) || !esCompatibleFamiliaEquipo(l, eqInfo)) return false;
            const valLin = Number(l.valorUnitario || l.precio_unitario || l.valor_unitario || 0);
            return valLin > 0 && Math.abs(valLin - tarifaRef) < 1;
          });
          if (idxTarifa >= 0) return pick(idxTarifa);
        }
        const idxCompatible = lineasEquiposComerciales.findIndex((l, i) => isAvailable(i) && esCompatibleFamiliaEquipo(l, eqInfo));
        if (idxCompatible >= 0) return pick(idxCompatible);
        const idxLibre = lineasEquiposComerciales.findIndex((_, i) => isAvailable(i));
        if (idxLibre >= 0) return pick(idxLibre);
        return lineasEquiposComerciales[0] || null;
      };

      const esFleteSoloIdaComercial = (unidadFletePactado === 'TRASLADO IDA');
      const esFleteSoloRetornoComercial = (unidadFletePactado === 'TRASLADO RETORNO');

      const distanciaKmComercial = parseFloat(crmV1.distancia_km ?? crmV1.snapshot_comercial?.distancia_km) || (crmV1.incluye_flete ? 35 : 0);
      const tipoContexto = (
        proyecto.json_field?.ejecucion_v1?.regimen_operacional ||
        crmV1.regimen_operacional ||
        crmV1.tipo_contexto ||
        (distanciaKmComercial > 30 ? 'RURAL' : 'URBANO')
      ).toUpperCase();
      proyecto.distancia_km = distanciaKmComercial;
      proyecto.crm_pensiones = crmV1.pensiones || crmV1.snapshot_comercial?.pensiones || {};

      // 1.2.1 Cargar catálogo oficial desde tabla PostgreSQL tpar_tarifa_operador
      const catalogoTarifas = await obtenerTarifasDesdeBD(pool);

      // Consultar todos los reports diarios de terreno desde tedp_reporte_avance con respaldos
      const repRes = await pool.query(`
        SELECT 
          ra.id_reporte_avance,
          ra.dia_correlativo,
          TO_CHAR(ra.fecha_reporte, 'YYYY-MM-DD') AS fecha_reporte_fmt,
          ra.fecha_reporte,
          ra.horas_operadas,
          ra.horas_facturables,
          ra.horas_colacion,
          COALESCE(ra.horas_standby_cliente, 0) AS horas_standby_cliente,
          COALESCE(ra.horas_standby_gsp, 0) AS horas_standby_gsp,
          ra.token_report,
          ra.estado_reporte,
          ra.cliente_nombre,
          ra.cliente_cargo,
          ra.cliente_firma_canvas_base64,
          ra.codigo_validacion_fes,
          ra.accuracy_firma,
          ra.latitud_inicio_servicio,
          ra.longitud_inicio_servicio,
          ra.horometro_inicio,
          ra.horometro_termino,
          ra.odometro_inicio,
          ra.odometro_termino,
          ra.id_doc_pdf,
          ra.ajustes_analista,
          ra.id_user_operador,
          ra.id_user_rigger,
          COALESCE(uop.name_frst, '') AS op_nombre,
          COALESCE(uop.apellido_pat, '') AS op_apellido,
          COALESCE(urig.name_frst, '') AS rig_nombre,
          COALESCE(urig.apellido_pat, '') AS rig_apellido,
          COALESCE(e.patente, 'S/P') AS patente,
          COALESCE(e.modelo, '') AS equipo_modelo,
          COALESCE(e.tipo_equipo, 'Grúa') AS tipo_equipo,
          COALESCE(e.capacidad_maxima, 0) AS capacidad_maxima,
          COALESCE(e.unidad_capacidad, 'T') AS unidad_capacidad,
          COALESCE(e.id_equipo, ra.id_equipo) AS id_equipo,
          TO_CHAR(ra.fecha_inicio_servicio, 'HH24:MI') AS hora_inicio,
          TO_CHAR(ra.fecha_termino_servicio, 'HH24:MI') AS hora_termino
        FROM tedp_reporte_avance ra
        LEFT JOIN tequ_equipo e ON ra.id_equipo = e.id_equipo
        LEFT JOIN tsec_users uop ON ra.id_user_operador = uop.id_user
        LEFT JOIN tsec_users urig ON ra.id_user_rigger = urig.id_user
        WHERE ra.id_proyecto = $1
          AND COALESCE(ra.estado_reporte, '') != 'ANULADO'
          AND COALESCE(ra.es_reporte_interno, false) = false
        ORDER BY ra.fecha_reporte ASC, ra.id_reporte_avance ASC;
      `, [id_proyecto]);

      // Consultar todos los registros de viaje reales desde tequ_log_desplazamiento
      const viajesRes = await pool.query(`
        SELECT
          ld.id_log_desplazamiento,
          ld.id_proyecto,
          ld.id_equipo,
          ld.id_user_chofer,
          COALESCE(ld.patente, e.patente, '') AS patente,
          COALESCE(e.modelo, '') AS equipo_modelo,
          e.id_subcategoria,
          COALESCE(e.tipo_equipo, 'Grúa') AS tipo_equipo,
          COALESCE(e.capacidad_maxima, 0) AS capacidad_maxima,
          COALESCE(uch.name_frst, '') AS chofer_nombre,
          COALESCE(uch.apellido_pat, '') AS chofer_apellido,
          ld.tipo_trayecto,
          COALESCE(ld.obs_termino, '') AS comentario_viaje,
          TO_CHAR(COALESCE(ld.fecha_salida_patio, ld.fecha_llegada_faena, ld.fecha_salida_faena, ld.fecha_llegada_patio, ld.fecha_programada), 'YYYY-MM-DD') AS fecha_viaje_fmt,
          TO_CHAR(ld.fecha_salida_patio, 'HH24:MI') AS hora_salida_patio,
          TO_CHAR(ld.fecha_llegada_faena, 'HH24:MI') AS hora_llegada_faena,
          TO_CHAR(ld.fecha_salida_faena, 'HH24:MI') AS hora_salida_faena,
          TO_CHAR(ld.fecha_llegada_patio, 'HH24:MI') AS hora_llegada_patio
        FROM tequ_log_desplazamiento ld
        LEFT JOIN tequ_equipo e ON ld.id_equipo = e.id_equipo
        LEFT JOIN tsec_users uch ON ld.id_user_chofer = uch.id_user
        WHERE ld.id_proyecto = $1
          AND COALESCE(ld.estado_trayecto, 'CONFIRMADO') NOT IN ('CANCELADO', 'ANULADO')
          AND (ld.fecha_salida_patio IS NOT NULL OR (ld.km_inicial IS NOT NULL AND ld.km_inicial > 0) OR ld.fecha_salida_faena IS NOT NULL)
        ORDER BY COALESCE(ld.fecha_salida_patio, ld.fecha_programada) ASC, ld.id_log_desplazamiento ASC;
      `, [id_proyecto]);

      // Consolidar movimientos diarios (Registro de Viaje + Report Diario) por fecha y equipo
      const movimientosDiarios = [];
      const viajesRows = viajesRes.rows || [];
      const rawReportsRows = repRes.rows || [];

      // Consultar personal y equipos asignados al proyecto
      const eqAsigRes = await pool.query(`
        SELECT 
          re.*,
          re.id_equipo,
          e.patente,
          e.modelo,
          e.id_subcategoria,
          COALESCE(e.tipo_equipo, 'Grúa') AS tipo_equipo,
          COALESCE(e.capacidad_maxima, 0) AS capacidad_maxima,
          COALESCE(e.unidad_capacidad, 'T') AS unidad_capacidad,
          re.rol_equipo
        FROM tpry_rel_equipo re
        JOIN tequ_equipo e ON re.id_equipo = e.id_equipo
        WHERE re.id_proyecto = $1
          AND COALESCE(re.estado_real, 'PROGRAMADO') != 'CANCELADO'
          AND (
            COALESCE(re.estado_real, 'PROGRAMADO') != 'REEMPLAZADO'
            OR COALESCE((re.json_field->>'es_relevo_maquina')::boolean, false) = true
          );
      `, [id_proyecto]);

      const perAsigRes = await pool.query(`
        SELECT DISTINCT ON (rp.id_user)
          rp.id_user,
          u.name_frst,
          u.apellido_pat,
          u.email,
          rp.rol_asignado AS rol_personal
        FROM tpry_rel_persona rp
        JOIN tsec_users u ON rp.id_user = u.id_user
        WHERE rp.id_proyecto = $1
          AND COALESCE(rp.estado_real, 'PROGRAMADO') NOT IN ('CANCELADO', 'REEMPLAZADO')
        ORDER BY rp.id_user, rp.id_rel_persona DESC;
      `, [id_proyecto]);

      // SPEC-136: Personal activo proviene de la tabla relacional, de viajes reales y de reportes.
      // Erradicación de ejTrip desde json_field (tripulacion_asignada) para evitar resurrección de dotaciones obsoletas.
      const allPersonalIds = new Set();
      (perAsigRes.rows || []).forEach(p => allPersonalIds.add(Number(p.id_user)));
      (viajesRows || []).forEach(v => {
        if (v.id_user_chofer) allPersonalIds.add(Number(v.id_user_chofer));
      });
      (repRes.rows || []).forEach(r => {
        if (r.id_user_operador) allPersonalIds.add(Number(r.id_user_operador));
        if (r.id_user_rigger) allPersonalIds.add(Number(r.id_user_rigger));
      });

      const idList = Array.from(allPersonalIds).filter(Boolean);
      const usersDbMap = new Map();
      if (idList.length > 0) {
        const uRes = await pool.query(`
          SELECT id_user, name_frst, apellido_pat, email
          FROM tsec_users
          WHERE id_user = ANY($1);
        `, [idList]);
        uRes.rows.forEach(u => usersDbMap.set(Number(u.id_user), u));
      }

      const personalMap = new Map();
      (perAsigRes.rows || []).forEach(p => {
        personalMap.set(Number(p.id_user), {
          id_user: Number(p.id_user),
          name_frst: p.name_frst || '',
          apellido_pat: p.apellido_pat || '',
          email: p.email || '',
          rol_personal: p.rol_personal || 'Personal Operacional'
        });
      });
      (viajesRows || []).forEach(v => {
        const uid = Number(v.id_user_chofer);
        if (uid) {
          const uDb = usersDbMap.get(uid);
          const existing = personalMap.get(uid) || {};
          personalMap.set(uid, {
            id_user: uid,
            name_frst: existing.name_frst || uDb?.name_frst || v.chofer_nombre || '',
            apellido_pat: existing.apellido_pat || uDb?.apellido_pat || v.chofer_apellido || '',
            email: existing.email || uDb?.email || '',
            rol_personal: existing.rol_personal || 'Conductor Tracto Camión'
          });
        }
      });
      (repRes.rows || []).forEach(r => {
        if (r.id_user_operador) {
          const uid = Number(r.id_user_operador);
          const uDb = usersDbMap.get(uid);
          const existing = personalMap.get(uid) || {};
          personalMap.set(uid, {
            id_user: uid,
            name_frst: uDb?.name_frst || existing.name_frst || r.op_nombre || '',
            apellido_pat: uDb?.apellido_pat || existing.apellido_pat || r.op_apellido || '',
            email: uDb?.email || existing.email || '',
            rol_personal: 'Operador Grúa'
          });
        }
        if (r.id_user_rigger) {
          const uid = Number(r.id_user_rigger);
          const uDb = usersDbMap.get(uid);
          const existing = personalMap.get(uid) || {};
          personalMap.set(uid, {
            id_user: uid,
            name_frst: uDb?.name_frst || existing.name_frst || r.rig_nombre || '',
            apellido_pat: uDb?.apellido_pat || existing.apellido_pat || r.rig_apellido || '',
            email: uDb?.email || existing.email || '',
            rol_personal: 'Rigger'
          });
        }
      });

      let personalAsignado = Array.from(personalMap.values()).map(p => {
        const rolUpper = String(p.rol_personal || '').toUpperCase();
        if (rolUpper.includes('RIGGER')) {
          p.rol_personal = 'Rigger';
        }
        return p;
      });

      // Incorporar personal_manual_v1 (deduplicado por id_user o nombre normalizado uppercase)
      const normNombreUpper = (n) => String(n || '').replace(/\s+/g, ' ').trim().toUpperCase();
      const personalManualSources = [
        ...(Array.isArray(proyecto.json_field?.personal_manual_v1) ? proyecto.json_field.personal_manual_v1 : []),
        ...(Array.isArray(proyecto.json_field?.ejecucion_v1?.personal_manual_v1) ? proyecto.json_field.ejecucion_v1.personal_manual_v1 : []),
        ...(Array.isArray(proyecto.json_field?.operaciones_v1?.personal_manual_v1) ? proyecto.json_field.operaciones_v1.personal_manual_v1 : [])
      ];
      personalManualSources.forEach(pm => {
        if (!pm || pm.activo === false) return;
        const nomManual = String(pm.nombre_completo || `${pm.name_frst || pm.nombre || ''} ${pm.apellido_pat || pm.apellido || ''}`).replace(/\s+/g, ' ').trim();
        if (!nomManual) return;
        const uidManual = pm.id_user ? Number(pm.id_user) : null;
        const nomNorm = normNombreUpper(nomManual);
        const yaExiste = personalAsignado.some(p =>
          (uidManual && p.id_user && Number(p.id_user) === uidManual) ||
          normNombreUpper(`${p.name_frst || ''} ${p.apellido_pat || ''}`) === nomNorm
        );
        if (!yaExiste) {
          personalAsignado.push({
            id_user: uidManual,
            name_frst: pm.name_frst || pm.nombre || nomManual,
            apellido_pat: pm.apellido_pat || pm.apellido || '',
            email: pm.email || '',
            rol_personal: pm.rol_personal || pm.cargo || 'Personal Operacional'
          });
        }
      });

      // Filtrar reports evidentemente incompletos/inválidos (sin hora_termino, 0 hrs operadas y 0 hrs facturables)
      // SPEC-128: En servicios de Valor Fijo / Cobro Único, los reports son respaldo de ejecución y no se descartan por tener 0 horas
      const esReportIncompleto = (r) => {
        if (esValorFijoComercial || valorFijoPactado > 0) return false;
        const hrsOp = parseFloat(r.horas_operadas || 0);
        const hrsFact = parseFloat(r.horas_facturables || 0);
        const hTerm = r.hora_termino || r.ajustes_analista?.hora_termino || r.ajustes_analista?.valores_ajustados?.hora_termino || null;
        return !hTerm && hrsOp <= 0 && hrsFact <= 0;
      };
      const idsReportsIncompletos = new Set(
        rawReportsRows.filter(r => esReportIncompleto(r)).map(r => Number(r.id_reporte_avance))
      );
      const reportsRows = rawReportsRows.filter(r => !idsReportsIncompletos.has(Number(r.id_reporte_avance)));

      const resolverTiemposViaje = (fechaFmt, idEq, pat, idxDia, totalDias) => {
        const normPat = s => String(s || '').replace(/[^A-Z0-9]/gi, '').toUpperCase();
        const vEquipo = viajesRows.filter(v =>
          (idEq && v.id_equipo && Number(v.id_equipo) === Number(idEq)) ||
          (pat && v.patente && normPat(v.patente) === normPat(pat)) ||
          viajesRows.length === 1
        );
        const vDia = vEquipo.filter(v => v.fecha_viaje_fmt === fechaFmt);
        const ida = vDia.find(v => v.hora_salida_patio || v.hora_llegada_faena) ||
          (idxDia === 0 ? vEquipo.find(v => v.tipo_trayecto === 'IDA' || v.tipo_trayecto === 'IDA_Y_VUELTA' || v.hora_salida_patio) : null);
        const ret = vDia.find(v => v.hora_llegada_patio || v.hora_salida_faena) ||
          (idxDia === totalDias - 1 ? [...vEquipo].reverse().find(v => v.tipo_trayecto === 'RETORNO' || v.tipo_trayecto === 'IDA_Y_VUELTA' || v.hora_llegada_patio) : null);
        return { ida, ret };
      };

      const ejecV1 = proyecto.json_field?.ejecucion_v1 || {};

      reportsRows.forEach((r, idx) => {
        const fechaFmt = r.fecha_reporte_fmt || (r.fecha_reporte ? new Date(r.fecha_reporte).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10));
        const { ida, ret } = resolverTiemposViaje(fechaFmt, r.id_equipo, r.patente, idx, reportsRows.length);
        const aj = r.ajustes_analista || {};
        const valAj = aj.valores_ajustados || {};
        const liqDia = aj.liquidacion_personal_dia || {};
        const ovDiaEq = proyecto.json_field?.control_vivo_overrides?.[fechaFmt]?.[String(r.id_equipo)]
                     || proyecto.json_field?.control_vivo_overrides?.[fechaFmt]?.[r.id_equipo]
                     || proyecto.json_field?.control_vivo_overrides?.[fechaFmt]?.['TODOS']
                     || {};

        const horaSalida = valAj.hora_salida_base || valAj.hora_salida || aj.hora_salida || ovDiaEq.SALIDA_BASE?.hora_real || ida?.hora_salida_patio || liqDia.hora_salida || (tipoContexto === 'URBANO' ? (valAj.hora_inicio || r.hora_inicio) : null) || null;
        const horaLlegada = valAj.hora_inicio || valAj.hora_llegada_obra || aj.hora_llegada || aj.hora_inicio || ovDiaEq.REPORT_INICIO?.hora_real || ovDiaEq.LLEGADA_FAENA?.hora_real || ida?.hora_llegada_faena || r.hora_inicio || null;
        const horaInicio = valAj.hora_inicio || aj.hora_inicio || r.hora_inicio || ovDiaEq.REPORT_INICIO?.hora_real || ida?.hora_llegada_faena || null;
        const horaTermino = valAj.hora_termino || aj.hora_termino || r.hora_termino || ovDiaEq.REPORT_TERMINO?.hora_real || ret?.hora_salida_faena || null;
        const horaRetorno = valAj.hora_llegada_base || valAj.hora_retorno || aj.hora_retorno || ovDiaEq.LLEGADA_BASE?.hora_real || ret?.hora_llegada_patio || ovDiaEq.VIAJE_RETORNO?.hora_real || ret?.hora_salida_faena || (liqDia.hora_retorno && liqDia.hora_retorno !== horaTermino ? liqDia.hora_retorno : null) || null;
        const colacionSource = valAj.horas_colacion !== undefined && valAj.horas_colacion !== null ? valAj.horas_colacion : r.horas_colacion;
        const colacionMin = colacionSource !== null && colacionSource !== undefined
          ? Math.round(parseFloat(colacionSource) * 60)
          : 0;

        const horaIniServicio = (tipoContexto === 'URBANO') ? (horaSalida || horaLlegada) : (horaLlegada || horaSalida);
        let horasRealesCalculadas = parseFloat(valAj.horas_operadas || r.horas_operadas || 0);
        if (horaIniServicio && horaTermino && /^\d{2}:\d{2}$/.test(horaIniServicio) && /^\d{2}:\d{2}$/.test(horaTermino)) {
          const [hI, mI] = horaIniServicio.split(':').map(Number);
          const [hF, mF] = horaTermino.split(':').map(Number);
          let diffMins = (hF * 60 + mF) - (hI * 60 + mI) - colacionMin;
          if (diffMins < 0) diffMins += 24 * 60;
          if (diffMins > 0) {
            horasRealesCalculadas = Number((diffMins / 60).toFixed(2));
          }
        }

        let condicionDia = 'IDA_Y_REGRESO';
        if (reportsRows.length > 1) {
          if (idx === 0 && !horaRetorno) condicionDia = 'SALIDA_OBRA';
          else if (idx === reportsRows.length - 1 && horaRetorno) condicionDia = 'RETORNO_PLANTA';
          else if (!horaSalida && !horaRetorno) condicionDia = 'PERMANENCIA_OBRA';
        }

        const esMismoRiggerComoOp = Boolean(r.id_user_rigger && r.id_user_operador && Number(r.id_user_operador) === Number(r.id_user_rigger));

        movimientosDiarios.push({
          id_reporte_avance: r.id_reporte_avance,
          fecha: fechaFmt,
          id_equipo: r.id_equipo,
          patente: r.patente !== 'S/P' ? r.patente : (ida?.patente || ''),
          equipo_modelo: r.equipo_modelo || ida?.equipo_modelo || '',
          tipo_equipo: r.tipo_equipo || ida?.tipo_equipo || 'Grúa',
          capacidad_maxima: r.capacidad_maxima || ida?.capacidad_maxima || 0,
          hora_salida: horaSalida,
          hora_llegada: horaLlegada,
          hora_inicio: horaInicio,
          hora_termino: horaTermino,
          hora_retorno: horaRetorno,
          colacion_minutos: colacionMin,
          horas_reales_report: horasRealesCalculadas,
          horas_standby_gsp: parseFloat(r.horas_standby_gsp || 0),
          horas_standby_cliente: parseFloat(r.horas_standby_cliente || 0),
          condicion_dia: condicionDia,
          id_user_operador: esMismoRiggerComoOp ? null : (r.id_user_operador || ida?.id_user_chofer || null),
          nombre_operador: esMismoRiggerComoOp ? '' : (`${r.op_nombre || ''} ${r.op_apellido || ''}`.trim().toUpperCase() || `${ida?.chofer_nombre || ''} ${ida?.chofer_apellido || ''}`.trim().toUpperCase() || ''),
          // PLAN DE CONTINGENCIA: Resolución de Rigger desde tedp_reporte_avance o tabla relacional tpry_rel_persona (cero JSON)
          id_user_rigger: (() => {
            if (r.id_user_rigger) return r.id_user_rigger;
            const rRig = (perAsigRes.rows || []).find(m => String(m.rol_asignado || '').toUpperCase().includes('RIGGER'));
            return rRig?.id_user ? Number(rRig.id_user) : null;
          })(),
          nombre_rigger: (() => {
            const nomDirecto = `${r.rig_nombre || ''} ${r.rig_apellido || ''}`.trim().toUpperCase();
            if (nomDirecto) return nomDirecto;
            const rRig = (perAsigRes.rows || []).find(m => String(m.rol_asignado || '').toUpperCase().includes('RIGGER'));
            const uInfo = rRig ? usersDbMap.get(Number(rRig.id_user)) : null;
            return uInfo ? `${uInfo.name_frst || ''} ${uInfo.apellido_pat || ''}`.trim().toUpperCase() : '';
          })(),
          estado_reporte: r.estado_reporte || null,
          liquidacion_report: r.ajustes_analista?.liquidacion_personal_dia || null
        });
      });

      // Helper para descartar semirremolques, ramplas o plataformas sin motor
      const esAccesorioSinMotor = (eq) => {
        if (!eq) return false;
        const subId = Number(eq.id_subcategoria);
        const mod = String(eq.modelo || eq.equipo_modelo || '').toUpperCase();
        const tipo = String(eq.tipo_equipo || '').toUpperCase();
        return subId === 84 || mod.includes('SR 3M') || mod.includes('SEMIREMOLQUE') || mod.includes('SEMI-REMOLQUE') || tipo.includes('RAMPLA') || tipo.includes('PLATAFORMA') || tipo.includes('SEMIRREMOLQUE');
      };

      // Si existen días con Registro de Viaje sin Report Diario en esa fecha, consolidarlos también
      viajesRows.forEach(v => {
        if (!v.fecha_viaje_fmt) return;
        if (esAccesorioSinMotor(v)) return; // Excluir ramplas/semirremolques accesorios sin motor

        // SPEC-125 / SPEC-022: Si el equipo fue cancelado o reemplazado en la OT, no generar jornada huérfana en ITS
        if (v.id_equipo) {
          const eqAsignado = (eqAsigRes.rows || []).some(e => Number(e.id_equipo) === Number(v.id_equipo));
          if (!eqAsignado) return;
        }

        const yaConsolidado = movimientosDiarios.some(m => m.fecha === v.fecha_viaje_fmt && m.id_equipo && v.id_equipo && Number(m.id_equipo) === Number(v.id_equipo));
        if (!yaConsolidado) {
          let hrsViajeCalc = 0;
          const hSalV = v.hora_salida_patio || '13:00';
          const hTerV = v.hora_salida_faena || v.hora_llegada_faena || '15:40';
          if (hSalV && hTerV) {
            const [hI, mI] = hSalV.split(':').map(Number);
            const [hF, mF] = hTerV.split(':').map(Number);
            let diff = (hF * 60 + mF) - (hI * 60 + mI);
            if (diff < 0) diff += 24 * 60;
            hrsViajeCalc = Number((diff / 60).toFixed(2));
          }

          const nomChofer = (v.chofer_nombre ? `${v.chofer_nombre} ${v.chofer_apellido || ''}`.trim().toUpperCase() : '') || '';

          movimientosDiarios.push({
            id_reporte_avance: null,
            fecha: v.fecha_viaje_fmt,
            id_equipo: v.id_equipo,
            patente: v.patente || '',
            equipo_modelo: v.equipo_modelo || '',
            tipo_equipo: v.tipo_equipo || 'Tracto Camión',
            capacidad_maxima: v.capacidad_maxima || 0,
            hora_salida: v.hora_salida_patio || null,
            hora_llegada: v.hora_llegada_faena || null,
            hora_inicio: v.hora_llegada_faena || null,
            hora_termino: v.hora_salida_faena || null,
            hora_retorno: v.hora_llegada_patio || null,
            colacion_minutos: 0,
            horas_reales_report: hrsViajeCalc || 2.63,
            horas_standby_gsp: 0,
            horas_standby_cliente: 0,
            condicion_dia: v.hora_salida_patio && v.hora_llegada_patio ? 'IDA_Y_REGRESO' : (v.hora_salida_patio ? 'SALIDA_OBRA' : 'RETORNO_PLANTA'),
            id_user_chofer: v.id_user_chofer || null,
            nombre_chofer: nomChofer,
            id_user_operador: v.id_user_chofer || null,
            nombre_operador: nomChofer,
            id_user_rigger: null,
            nombre_rigger: ''
          });
        }
      });

      // 1.3 Buscar si ya existe cabecera de ITS relacional (multi-ciclo REQ-1256)
      const idItsQuery = req.query?.id_its ? Number(req.query.id_its) : null;
      let itsCiclosList = [];
      try {
        const ciclosRes = await pool.query(`
          SELECT id_its, folio_its, version, estado_its,
                 COALESCE(modalidad_cierre, 'PARCIAL_MENSUAL') AS modalidad_cierre,
                 COALESCE(ciclo_correlativo, 1) AS ciclo_correlativo,
                 to_char(periodo_inicio, 'YYYY-MM-DD') AS periodo_inicio,
                 to_char(periodo_fin, 'YYYY-MM-DD') AS periodo_fin,
                 COALESCE(es_consolidado_mensual, false) AS es_consolidado_mensual,
                 total_ingresos_facturables, total_costos_operacionales
          FROM tits_informe_termino
          WHERE id_proyecto = $1
          ORDER BY COALESCE(ciclo_correlativo, 1) ASC, id_its ASC;
        `, [id_proyecto]);
        itsCiclosList = ciclosRes.rows || [];
      } catch (_) {
        const ciclosFallback = await pool.query(`
          SELECT id_its, folio_its, version, estado_its,
                 total_ingresos_facturables, total_costos_operacionales
          FROM tits_informe_termino
          WHERE id_proyecto = $1
          ORDER BY id_its ASC;
        `, [id_proyecto]);
        itsCiclosList = (ciclosFallback.rows || []).map((c, idx) => ({
          ...c,
          modalidad_cierre: 'PARCIAL_MENSUAL',
          ciclo_correlativo: idx + 1,
          periodo_inicio: null,
          periodo_fin: null,
          es_consolidado_mensual: false
        }));
      }

      const itsRes = idItsQuery
        ? await pool.query(`
            SELECT * FROM tits_informe_termino
            WHERE id_proyecto = $1 AND id_its = $2
            LIMIT 1;
          `, [id_proyecto, idItsQuery])
        : await pool.query(`
            SELECT * FROM tits_informe_termino
            WHERE id_proyecto = $1
            ORDER BY
              CASE WHEN UPPER(COALESCE(estado_its, '')) IN ('BORRADOR', 'EN_CORRECCION', 'EN_REVISION_OPERACIONES', 'EN_REVISION_CONTABILIDAD') THEN 0 ELSE 1 END ASC,
              id_its DESC
            LIMIT 1;
          `, [id_proyecto]);

      let its = null;
      let jornadas = [];
      let costos = {
        alimentacion: [],
        peajes: [],
        pensiones: [],
        personal_externo: [],
        feriados: [],
        subcontratacion_flete: [],
        gastos_extraordinarios: [],
        costo_hora_operador: [],
        combustible: [],
        movilizacion: []
      };

      let jorRes = null;
      let cosRes = null;
      if (itsRes.rows.length > 0) {
        // ITS YA EXISTE EN BASE DE DATOS
        its = itsRes.rows[0];

        // Cargar jornadas relacionales con respaldos de firma de terreno y GPS
        jorRes = await pool.query(`
          SELECT 
            jd.id_jornada,
            jd.id_its,
            jd.id_reporte_avance,
            ra.dia_correlativo,
            TO_CHAR(jd.fecha, 'YYYY-MM-DD') AS fecha,
            jd.numero_ot,
            jd.id_equipo,
            jd.patente,
            jd.tipo_servicio,
            jd.hora_salida,
            jd.hora_llegada,
            jd.hora_termino,
            jd.hora_retorno,
            jd.colacion_minutos,
            jd.horas_reales,
            jd.horas_report,
            COALESCE(jd.tarifa_hora, $2) AS tarifa_hora,
            COALESCE(jd.subtotal, (jd.horas_report * COALESCE(jd.tarifa_hora, $2))) AS subtotal,
            jd.numero_report,
            jd.es_oculta,
            jd.vb_conciliado,
            jd.orden,
            ra.cliente_firma_canvas_base64,
            ra.cliente_nombre,
            ra.cliente_cargo,
            ra.codigo_validacion_fes,
            ra.accuracy_firma,
            ra.latitud_inicio_servicio,
            ra.longitud_inicio_servicio,
            ra.horometro_inicio,
            ra.horometro_termino,
            ra.odometro_inicio,
            ra.odometro_termino,
            ra.id_doc_pdf,
            ra.ajustes_analista,
            CASE 
              WHEN ra.cliente_firma_canvas_base64 IS NOT NULL OR ra.codigo_validacion_fes IS NOT NULL THEN 'DIGITAL_FES' 
              WHEN ra.id_doc_pdf IS NOT NULL OR ra.ajustes_analista->>'regularizado_manual' = 'true' THEN 'FISICO_MANUAL' 
              ELSE 'PENDIENTE' 
            END AS tipo_respaldo,
            CASE 
              WHEN ra.id_doc_pdf IS NOT NULL THEN ('/api/v1/storage/view/' || ra.id_doc_pdf) 
              ELSE NULL 
            END AS url_comprobante,
            COALESCE(e.modelo, '') AS equipo_modelo
          FROM tits_jornada_detalle jd
          LEFT JOIN tedp_reporte_avance ra ON jd.id_reporte_avance = ra.id_reporte_avance
          LEFT JOIN tequ_equipo e ON jd.id_equipo = e.id_equipo
          WHERE jd.id_its = $1
          ORDER BY jd.orden ASC, jd.fecha ASC, jd.id_jornada ASC;
        `, [its.id_its, its.valor_hora_pactado || valorHoraPactado]);
        const sinJornadasPersistidas = jorRes.rows.length === 0;
        jornadas = [...jorRes.rows];
        const lockedReportIdsCiclos = new Set();
        if (itsCiclosList.length > 1 && String(its.modalidad_cierre || '').toUpperCase() !== 'MENSUAL') {
          const lockedCiclosRes = await pool.query(`
            SELECT DISTINCT jd.id_reporte_avance
            FROM tits_jornada_detalle jd
            JOIN tits_informe_termino i ON jd.id_its = i.id_its
            WHERE i.id_proyecto = $1
              AND i.id_its <> $2
              AND jd.id_reporte_avance IS NOT NULL
              AND UPPER(COALESCE(i.estado_its, '')) IN ('EN_REVISION_OPERACIONES', 'EN_REVISION_CONTABILIDAD', 'CONCLUIDO', 'APROBADO', 'RECIBIDO_CONTABILIDAD')
          `, [id_proyecto, its.id_its]);
          lockedCiclosRes.rows.forEach(r => lockedReportIdsCiclos.add(Number(r.id_reporte_avance)));
        }

        // Enriquecer respaldos de firma de terreno (cliente_firma_canvas_base64) cuando id_reporte_avance quedó nulo en tits_jornada_detalle
        if (Array.isArray(repRes.rows) && repRes.rows.length > 0) {
          const usedReportIds = new Set(jornadas.map(j => j.id_reporte_avance).filter(Boolean).map(Number));
          jornadas.forEach((j, idx) => {
            if (!j.cliente_firma_canvas_base64) {
              let matchRep = repRes.rows.find(r => j.id_reporte_avance && Number(r.id_reporte_avance) === Number(j.id_reporte_avance));
              if (!matchRep && j.numero_report) {
                matchRep = repRes.rows.find(r => r.token_report && (r.token_report === j.numero_report || r.token_report.startsWith(j.numero_report)));
              }
              if (!matchRep && j.fecha) {
                matchRep = repRes.rows.find(r => !usedReportIds.has(Number(r.id_reporte_avance)) && r.fecha_reporte_fmt === j.fecha);
              }
              if (!matchRep && repRes.rows[idx] && !usedReportIds.has(Number(repRes.rows[idx].id_reporte_avance))) {
                matchRep = repRes.rows[idx];
              }
              if (matchRep) {
                usedReportIds.add(Number(matchRep.id_reporte_avance));
                j.id_reporte_avance = j.id_reporte_avance || matchRep.id_reporte_avance;
                j.dia_correlativo = j.dia_correlativo || matchRep.dia_correlativo;
                j.cliente_firma_canvas_base64 = matchRep.cliente_firma_canvas_base64 || j.cliente_firma_canvas_base64;
                j.cliente_nombre = j.cliente_nombre || matchRep.cliente_nombre;
                j.cliente_cargo = j.cliente_cargo || matchRep.cliente_cargo;
                j.codigo_validacion_fes = j.codigo_validacion_fes || matchRep.codigo_validacion_fes;
                j.accuracy_firma = j.accuracy_firma || matchRep.accuracy_firma;
                j.horometro_inicio = j.horometro_inicio || matchRep.horometro_inicio;
                j.horometro_termino = j.horometro_termino || matchRep.horometro_termino;
                if (matchRep.cliente_firma_canvas_base64 || matchRep.codigo_validacion_fes) {
                  j.tipo_respaldo = 'DIGITAL_FES';
                }
              }
            }
            j.numero_report = normalizarFolioReportCanonico({
              numero_report: j.numero_report,
              codi_proyecto: proyecto.codi_proyecto,
              id_proyecto,
              dia_correlativo: j.dia_correlativo,
              id_reporte_avance: j.id_reporte_avance,
              tipo_servicio: j.tipo_servicio,
              orden: j.orden,
              idx
            });
          });
        }

        // Enriquecer respaldos de viajes (tipo_trayecto y comentario_viaje) para jornadas de viaje
        jornadas.forEach(j => {
          if (j.tipo_servicio === 'Registro de Viaje' || String(j.tipo_servicio || '').toLowerCase().includes('viaje')) {
            const normP = (j.patente || '').replace(/[^A-Z0-9]/gi, '').toUpperCase();
            const vMatch = viajesRows.find(v => {
              const vPat = (v.patente || '').replace(/[^A-Z0-9]/gi, '').toUpperCase();
              return (normP && vPat && normP === vPat) ||
                (v.id_log_desplazamiento && j.numero_report && j.numero_report.includes(String(v.id_log_desplazamiento)));
            });
            if (vMatch) {
              j.tipo_viaje = j.tipo_viaje || vMatch.tipo_trayecto || 'IDA_Y_RETORNO';
              j.comentario_viaje = j.comentario_viaje || vMatch.comentario_viaje || vMatch.obs_termino || '';
              if (!j.conductor_nombre && vMatch.chofer_nombre) {
                j.conductor_nombre = `${vMatch.chofer_nombre} ${vMatch.chofer_apellido || ''}`.trim().toUpperCase();
              }
            } else {
              j.tipo_viaje = j.tipo_viaje || 'IDA_Y_RETORNO';
              j.comentario_viaje = j.comentario_viaje || '';
            }
          }
        });

        // REQ-1202 (Camino B): Hidratar metadata de edición libre (glosas personalizadas por fila)
        const edicionLibreMeta = its.categorias_sin_costo?.edicion_libre_v1;
        if (edicionLibreMeta?.glosas_filas) {
          jornadas.forEach((j, idx) => {
            const glosa = edicionLibreMeta.glosas_filas[j.id_jornada] ||
              edicionLibreMeta.glosas_filas[j.orden] ||
              edicionLibreMeta.glosas_filas[idx + 1] ||
              edicionLibreMeta.glosas_filas[String(j.orden)] ||
              edicionLibreMeta.glosas_filas[String(idx + 1)];
            if (glosa) {
              j.glosa_fila = glosa;
            }
          });
        }
        if (edicionLibreMeta?.conductores) {
          jornadas.forEach((j, idx) => {
            const cond = edicionLibreMeta.conductores[j.id_jornada] ||
              edicionLibreMeta.conductores[j.orden] ||
              edicionLibreMeta.conductores[idx + 1] ||
              edicionLibreMeta.conductores[String(j.orden)] ||
              edicionLibreMeta.conductores[String(idx + 1)] ||
              (j.patente && edicionLibreMeta.conductores[j.patente]);
            if (cond) {
              j.conductor_nombre = cond;
            }
          });
        }

        // Cargar costos relacionales con fechas formateadas en YYYY-MM-DD
        cosRes = await pool.query(`
          SELECT 
            id_costo_item,
            id_its,
            categoria,
            TO_CHAR(fecha, 'YYYY-MM-DD') AS fecha,
            id_personal,
            nombre_personal,
            id_equipo,
            patente,
            numero_oc,
            concepto_detalle,
            tipo_calculo,
            cantidad_unidades,
            precio_unitario,
            monto_total,
            monto_desayuno,
            monto_almuerzo,
            monto_cena,
            monto_alojamiento,
            monto_traslado,
            id_archivo_comprobante,
            fecha_registro,
            tipo_estanque,
            archivo_comprobante_url
          FROM tits_costo_operacional
          WHERE id_its = $1
          ORDER BY fecha ASC, id_costo_item ASC;
        `, [its.id_its]);

        const extraerAuditMeta = (c) => {
          if (c.concepto_detalle && c.concepto_detalle.includes('<!--AUDIT:')) {
            try {
              const match = c.concepto_detalle.match(/<!--AUDIT:(.*?)-->/);
              if (match && match[1]) {
                const auditInfo = JSON.parse(match[1]);
                Object.assign(c, auditInfo);
                c.tarifa_modificada = Boolean(auditInfo.tarifa_modificada);
                c.modificado_por = auditInfo.modificado_por || (c.tarifa_modificada ? 'Yara' : null);
                c.concepto_detalle = c.concepto_detalle.replace(/\s*<!--AUDIT:.*?-->/g, '').trim();
              }
            } catch (e) {
              console.warn('Error parsing audit metadata from concepto_detalle:', e.message);
            }
          }
          const catUpper = String(c.categoria || '').toUpperCase();
          if (catUpper === 'MOVILIZACION') {
            if (!c.tipo_movilizacion && c.concepto_detalle && c.concepto_detalle.includes(' — ')) {
              const partes = c.concepto_detalle.split(' — ');
              c.tipo_movilizacion = partes[0]?.trim() || 'UBER / TAXI';
              c.ruta_detalle = partes.slice(1).join(' — ').trim() || '';
            } else if (!c.tipo_movilizacion) {
              c.tipo_movilizacion = c.concepto_detalle || 'UBER / TAXI';
              c.ruta_detalle = c.ruta_detalle || '';
            }
            if (c.ruta_detalle && !c.tipo_movilizacion.includes(c.ruta_detalle) && !c.concepto_detalle.includes(c.ruta_detalle)) {
              c.concepto_detalle = `${c.tipo_movilizacion} — ${c.ruta_detalle}`;
            }
          } else if (catUpper === 'ALIMENTACION' || catUpper === 'VIATICOS_ALIMENTACION') {
            c.condicion_label = c.condicion_label || c.concepto_detalle || 'Viático Alimentación';
          }

          const glosaLimpia = c.concepto_detalle || c.detalle || c.concepto || c.glosa || c.descripcion || '';
          if (!c.concepto_detalle && glosaLimpia) c.concepto_detalle = glosaLimpia;
          if (!c.detalle && glosaLimpia) c.detalle = glosaLimpia;
          if (!c.concepto && glosaLimpia) c.concepto = glosaLimpia;
          if (!c.glosa && glosaLimpia) c.glosa = glosaLimpia;
          if (!c.descripcion && glosaLimpia) c.descripcion = glosaLimpia;
          return c;
        };

        cosRes.rows.forEach(c => {
          const itemLimpio = extraerAuditMeta(c);
          const catKey = c.categoria.toLowerCase();
          if (catKey === 'alimentacion' || catKey === 'viaticos_alimentacion') {
            costos.alimentacion.push(itemLimpio);
          }
          else if (catKey === 'peajes') costos.peajes.push(itemLimpio);
          else if (catKey === 'pensiones') costos.pensiones.push(itemLimpio);
          else if (catKey === 'personal_externo') costos.personal_externo.push(itemLimpio);
          else if (catKey === 'feriados') costos.feriados.push(itemLimpio);
          else if (catKey === 'subcontrato_flete') costos.subcontratacion_flete.push(itemLimpio);
          else if (catKey === 'gastos_extra') costos.gastos_extraordinarios.push(itemLimpio);
          else if (catKey === 'costo_hora_operador') {
            costos.costo_hora_operador.push(itemLimpio);
          }
          else if (catKey === 'combustible') costos.combustible.push(itemLimpio);
          else if (catKey === 'movilizacion') costos.movilizacion.push(itemLimpio);
        });

        // Conciliación reactiva para ITS editable (BORRADOR, BORRADOR_INCREMENTAL o EN_CORRECCION)
        if (['BORRADOR', 'BORRADOR_INCREMENTAL', 'EN_CORRECCION'].includes(String(its.estado_its || '').toUpperCase())) {
          const yaGuardadoEnBD = Boolean(its.fecha_actualizacion || (jorRes && jorRes.rows && jorRes.rows.length > 0));
          // 1. Asegurar flete pactado desde propuesta comercial CRM solo si no fue establecido o guardado previamente
          if (!yaGuardadoEnBD && valorFletePactado > 0 && (!its.valor_flete_pactado || parseFloat(its.valor_flete_pactado) === 0)) {
            its.valor_flete_pactado = valorFletePactado;
            its.total_ingresos_fletes = valorFletePactado;
          }
          if (!yaGuardadoEnBD && valorHoraPactado > 0 && (!its.valor_hora_pactado || parseFloat(its.valor_hora_pactado) === 0)) {
            its.valor_hora_pactado = valorHoraPactado;
          }

          // 2. Conciliar reportes diarios de terreno con tiempos reales de viaje y report (solo si el ITS no ha sido guardado por el analista)
          if (!yaGuardadoEnBD) {
            jornadas = jornadas.filter(j => {
              if (j.id_reporte_avance && idsReportsIncompletos.has(Number(j.id_reporte_avance))) return false;
              const esFlete = j.tipo_servicio && j.tipo_servicio.toLowerCase().includes('flete');
              if (!esFlete && !j.hora_termino && parseFloat(j.horas_reales || 0) <= 0 && parseFloat(j.horas_report || 0) <= 0) return false;
              return true;
            });
          }

          reportsRows.forEach((r, idx) => {
            if (lockedReportIdsCiclos.has(Number(r.id_reporte_avance))) return;
            const existing = jornadas.find(j => j.id_reporte_avance && parseInt(j.id_reporte_avance) === parseInt(r.id_reporte_avance));
            const movMatch = movimientosDiarios.find(m => m.id_reporte_avance && Number(m.id_reporte_avance) === Number(r.id_reporte_avance)) || movimientosDiarios[idx];
            const tieneDoc = Boolean(r.id_doc_pdf || r.ajustes_analista?.evidencia_fisica_adjunta);
            const esReg = r.estado_reporte === 'REGULARIZADO_MANUAL' || r.ajustes_analista?.regularizado_manual;
            const tipoResp = tieneDoc || esReg 
              ? 'FISICO_MANUAL' 
              : ((r.codigo_validacion_fes || r.cliente_firma_canvas_base64) ? 'DIGITAL_FES' : 'PENDIENTE');
            const numRep = (r.token_report && r.token_report.startsWith('REG-'))
              ? r.token_report 
              : (tieneDoc ? `DOC-FIS-${r.id_reporte_avance}` : `REP-${id_proyecto}-${r.id_reporte_avance || (idx + 1)}`);

            const esMensualOT = lineas.some(l => String(l?.unidad || '').toUpperCase().includes('MES'));
            if (existing) {
              if (r.estado_reporte === 'VALIDADO_ANALISTA') {
                existing.vb_conciliado = true;
                const hrs = esMensualOT ? parseFloat(r.horas_operadas || 0) : parseFloat(r.horas_facturables || r.horas_operadas || 0);
                if (!yaGuardadoEnBD && hrs > 0) existing.horas_report = hrs;
              }
              // Preservar tiempos guardados por analista en la web; solo hidratar si están vacíos
              if (movMatch) {
                const origIni = r.ajustes_analista?.valores_originales?.hora_inicio;
                const origFin = r.ajustes_analista?.valores_originales?.hora_termino;
                if (!existing.hora_salida || existing.hora_salida === '08:00') existing.hora_salida = movMatch.hora_salida;
                if (!existing.hora_llegada || existing.hora_llegada === '08:30' || (origIni && existing.hora_llegada === origIni)) {
                  existing.hora_llegada = movMatch.hora_llegada;
                }
                if (!existing.hora_termino || existing.hora_termino === '18:00' || (origFin && existing.hora_termino === origFin)) {
                  existing.hora_termino = movMatch.hora_termino;
                }
                if (!existing.hora_retorno || existing.hora_retorno === '19:00') existing.hora_retorno = movMatch.hora_retorno;
                if (!existing.horas_reales || parseFloat(existing.horas_reales) === 0) {
                  if (movMatch.horas_reales_report > 0) existing.horas_reales = movMatch.horas_reales_report;
                }
                if (existing.colacion_minutos === null || existing.colacion_minutos === undefined) existing.colacion_minutos = movMatch.colacion_minutos;
                if (!existing.horas_standby_gsp) existing.horas_standby_gsp = movMatch.horas_standby_gsp;
                if (!existing.horas_standby_cliente) existing.horas_standby_cliente = movMatch.horas_standby_cliente;
              }
              const lEqExist = resolverLineaEquipoComercial(r.id_equipo, r.tipo_equipo, r.equipo_modelo);
              const tarEqExist = Number(lEqExist?.valorUnitario || lEqExist?.precio_unitario || lEqExist?.valor_unitario || 0);
              if (!existing.tarifa_hora || parseFloat(existing.tarifa_hora) === 0) {
                existing.tarifa_hora = tarEqExist > 0 ? tarEqExist : parseFloat(its.valor_hora_pactado || valorHoraPactado || 0);
              }
              if (existing.subtotal === null || existing.subtotal === undefined || !yaGuardadoEnBD) {
                existing.subtotal = parseFloat(existing.horas_report || 0) * parseFloat(existing.tarifa_hora || 0);
              }
              if (!existing.cliente_firma_canvas_base64 && r.cliente_firma_canvas_base64) existing.cliente_firma_canvas_base64 = r.cliente_firma_canvas_base64;
              if (r.codigo_validacion_fes) existing.codigo_validacion_fes = r.codigo_validacion_fes;
              if (r.cliente_nombre) existing.cliente_nombre = r.cliente_nombre;
              if (r.cliente_cargo) existing.cliente_cargo = r.cliente_cargo;
              if (!existing.patente || existing.patente === 'S/P') existing.patente = r.patente;
              if (!existing.equipo_modelo) existing.equipo_modelo = r.equipo_modelo;
              if (existing.fecha && typeof existing.fecha === 'string' && existing.fecha.includes('T')) {
                existing.fecha = existing.fecha.split('T')[0];
              }
              if (r.id_doc_pdf) {
                existing.id_doc_pdf = r.id_doc_pdf;
                existing.url_comprobante = `/api/v1/storage/view/${r.id_doc_pdf}`;
              }
              if (tipoResp) existing.tipo_respaldo = tipoResp;
            } else if (!its || !its.id_its || sinJornadasPersistidas) {
              // Incorporar reporte que ingresó a terreno solo en creación inicial del ITS (evita resucitar filas eliminadas por el usuario)
              let tipoServicioFila = 'Hora';
              const lEqNew = resolverLineaEquipoComercial(r.id_equipo, r.tipo_equipo, r.equipo_modelo);
              const tarEqNew = Number(lEqNew?.valorUnitario || lEqNew?.precio_unitario || lEqNew?.valor_unitario || 0);
              let tarifa = tarEqNew > 0 ? tarEqNew : parseFloat(its.valor_hora_pactado || valorHoraPactado || 0);
              let subtotalJornada = 0;
              let hrsFact = parseFloat(r.horas_facturables || r.horas_operadas || ((its.horas_minimas_pactadas !== null && its.horas_minimas_pactadas !== undefined) ? Number(its.horas_minimas_pactadas) : horasMinimas));

              if (esSoloTraslado) {
                tipoServicioFila = esFleteSoloRetornoComercial ? 'Flete Solo Retorno' : (esFleteSoloIdaComercial ? 'Flete Solo Ida' : 'Flete Solo Ida');
                const montoTramo = esFleteSoloIdaComercial || esFleteSoloRetornoComercial ? Math.round(valorFletePactado) : Math.round(valorFletePactado / (reportsRows.length > 1 ? 2 : 1));
                tarifa = montoTramo;
                subtotalJornada = montoTramo;
                hrsFact = 1.0;
              } else if (esValorFijoComercial) {
                tipoServicioFila = 'Valor Fijo';
                tarifa = 0;
                subtotalJornada = (jornadas.length === 0 ? valorFijoPactado : 0);
                hrsFact = (parseFloat(r.horas_operadas || 0) > 0 ? parseFloat(r.horas_operadas) : 1.0);
              } else if (lEqNew && normalizarCodUnidad(lEqNew.unidad || lEqNew.unidad_cobro || '') === 'VALOR_FIJO') {
                const uidLineaNew = String(lEqNew._uid || lEqNew.uid_linea_comercial || `eq-${r.id_equipo}`).trim();
                const yaExisteEnJornadas = jornadas.some(jn => jn._uid_linea === uidLineaNew);
                const precioFijoNew = Number(lEqNew.subtotal ?? lEqNew.valorUnitario ?? lEqNew.valor_unitario ?? lEqNew.precio_unitario ?? 0);
                tipoServicioFila = 'Valor Fijo';
                tarifa = 0;
                subtotalJornada = yaExisteEnJornadas ? 0 : precioFijoNew;
                hrsFact = (parseFloat(r.horas_operadas || 0) > 0 ? parseFloat(r.horas_operadas) : 1.0);
              } else if (esMensualOT) {
                hrsFact = parseFloat(r.horas_operadas || 0);
                subtotalJornada = hrsFact * tarifa;
              } else {
                subtotalJornada = hrsFact * tarifa;
              }

              jornadas.push({
                id_jornada: null,
                id_its: its.id_its,
                id_reporte_avance: r.id_reporte_avance,
                dia_correlativo: r.dia_correlativo || (idx + 1),
                fecha: r.fecha_reporte_fmt || (r.fecha_reporte ? new Date(r.fecha_reporte).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10)),
                numero_ot: proyecto.codi_proyecto || `OT-${proyecto.id_proyecto}`,
                id_equipo: r.id_equipo,
                patente: r.patente !== 'S/P' ? r.patente : (movMatch?.patente || (r.id_equipo ? '' : 'PERSONAL')),
                equipo_modelo: r.equipo_modelo || movMatch?.equipo_modelo || (r.id_equipo ? '' : 'Servicio Rigger Certificado'),
                tipo_servicio: tipoServicioFila,
                hora_salida: movMatch ? movMatch.hora_salida : r.hora_inicio,
                hora_llegada: movMatch ? movMatch.hora_llegada : r.hora_inicio,
                hora_termino: movMatch ? movMatch.hora_termino : r.hora_termino,
                hora_retorno: movMatch ? movMatch.hora_retorno : null,
                colacion_minutos: movMatch ? movMatch.colacion_minutos : (r.horas_colacion !== null && r.horas_colacion !== undefined ? Math.round(parseFloat(r.horas_colacion) * 60) : 0),
                horas_standby_gsp: movMatch ? movMatch.horas_standby_gsp : parseFloat(r.horas_standby_gsp || 0),
                horas_standby_cliente: movMatch ? movMatch.horas_standby_cliente : parseFloat(r.horas_standby_cliente || 0),
                horas_reales: movMatch && movMatch.horas_reales_report > 0 ? movMatch.horas_reales_report : parseFloat(r.horas_operadas || 0),
                horas_report: hrsFact,
                tarifa_hora: tarifa,
                subtotal: subtotalJornada,
                numero_report: numRep,
                tipo_respaldo: tipoResp,
                id_doc_pdf: r.id_doc_pdf,
                url_comprobante: r.id_doc_pdf ? `/api/v1/storage/view/${r.id_doc_pdf}` : null,
                es_oculta: false,
                vb_conciliado: r.estado_reporte === 'VALIDADO_ANALISTA',
                cliente_firma_canvas_base64: r.cliente_firma_canvas_base64,
                cliente_nombre: r.cliente_nombre,
                cliente_cargo: r.cliente_cargo,
                codigo_validacion_fes: r.codigo_validacion_fes,
                accuracy_firma: r.accuracy_firma,
                latitud_inicio_servicio: r.latitud_inicio_servicio,
                longitud_inicio_servicio: r.longitud_inicio_servicio,
                horometro_inicio: r.horometro_inicio,
                horometro_termino: r.horometro_termino,
                orden: jornadas.length + 1
              });
            }
          });

          const snapSsotGuardado = its.categorias_sin_costo?.snapshot_comercial_ssot || null;
          const valorFijoPrincEfectivo = esValorFijoComercial
            ? (valorFijoPactado > 0 ? valorFijoPactado : Number(snapSsotGuardado?.valor_fijo_principal || 0))
            : 0;
          const valorAdicFijosEfectivo = valorAdicionalesFijosPactados > 0
            ? valorAdicionalesFijosPactados
            : Number(snapSsotGuardado?.valor_adicionales_fijos || 0);
          const lineasAdicEfectivas = (Array.isArray(lineasAdicionalesFijas) && lineasAdicionalesFijas.length > 0)
            ? lineasAdicionalesFijas
            : (Array.isArray(snapSsotGuardado?.lineas_adicionales_fijas) ? snapSsotGuardado.lineas_adicionales_fijas : []);

          its.valor_fijo_principal = valorFijoPrincEfectivo;
          its.valor_adicionales_fijos = valorAdicFijosEfectivo;
          its.lineas_adicionales_fijas = lineasAdicEfectivas;
          its.lineas_secundarias_variables = ssotIts.lineasSecundariasVariables || [];

          if (tieneLineaPorHora) {
            its.es_valor_fijo = false;
            if (valorAdicFijosEfectivo > 0) {
              its.valor_fijo_pactado = valorAdicFijosEfectivo;
            }
          } else if (esValorFijoComercial || its.es_valor_fijo || valorFijoPrincEfectivo > 0 || snapSsotGuardado?.es_valor_fijo) {
            its.es_valor_fijo = true;
            const fijoBasePrinc = valorFijoPrincEfectivo > 0
              ? valorFijoPrincEfectivo
              : Math.max(0, parseFloat(its.valor_fijo_pactado || its.valor_fijo || 0) - valorAdicFijosEfectivo);
            its.valor_fijo_principal = fijoBasePrinc;
            its.valor_fijo_pactado = fijoBasePrinc + valorAdicFijosEfectivo;
            if (parseFloat(its.horas_minimas_pactadas || 0) === 1 && Math.abs(parseFloat(its.valor_hora_pactado || 0) - fijoBasePrinc) < 1) {
              its.horas_minimas_pactadas = 0;
              its.valor_hora_pactado = 0;
            }
            // REQ-1202: No resetear subtotales a 0 si el ITS ya fue guardado o tiene edición libre activa
            if (!yaGuardadoEnBD && !its.categorias_sin_costo?.edicion_libre_v1) {
              let fijadoPrimero = false;
              jornadas.forEach(j => {
                const esFlete = j.tipo_servicio && j.tipo_servicio.toLowerCase().includes('flete');
                const esViaje = j.tipo_servicio === 'Registro de Viaje';
                if (!esFlete && !esViaje) {
                  j.tipo_servicio = 'Valor Fijo';
                  j.tarifa_hora = 0;
                  const hReal = parseFloat(j.horas_reales || 0);
                  if (hReal > 0) j.horas_report = hReal;
                  if (!fijadoPrimero) {
                    j.subtotal = fijoBasePrinc;
                    fijadoPrimero = true;
                  } else {
                    j.subtotal = 0;
                  }
                }
              });
            }
          }

          // Incorporar registros de viaje (Control de Flota) solo en creación inicial del ITS (evita resucitar eliminados)
          if ((!its || !its.id_its || sinJornadasPersistidas) && lockedReportIdsCiclos.size === 0) {
            const patentesEnJornadas = new Set(jornadas.map(j => (j.patente || '').replace(/[^A-Z0-9]/gi, '').toUpperCase()));
            viajesRows.forEach(v => {
              if (esAccesorioSinMotor(v)) return; // Excluir semirremolques/ramplas accesorios sin motor
              const normP = (v.patente || '').replace(/[^A-Z0-9]/gi, '').toUpperCase();
              if (!normP || patentesEnJornadas.has(normP)) return;

              // Evitar duplicar tracto camión si ya está un tracto camión en jornadas
              const esTracto = String(v.equipo_modelo || '').toUpperCase().includes('TRACTO') || String(v.tipo_equipo || '').toUpperCase().includes('TRACTO') || String(v.tipo_equipo || '').toUpperCase().includes('CAMION');
              const yaTieneTracto = Array.from(patentesEnJornadas).some(p => {
                const jMatch = jornadas.find(j => (j.patente || '').replace(/[^A-Z0-9]/gi, '').toUpperCase() === p);
                return jMatch && (String(jMatch.equipo_modelo || '').toUpperCase().includes('TRACTO') || String(jMatch.tipo_servicio || '').toUpperCase().includes('VIAJE'));
              });
              if (esTracto && yaTieneTracto) return;

              patentesEnJornadas.add(normP);
              const [hSalH, hSalM] = (v.hora_salida_patio || '13:00').split(':').map(Number);
              const [hTerH, hTerM] = (v.hora_salida_faena || v.hora_llegada_faena || '16:03').split(':').map(Number);
              let diffMin = (hTerH * 60 + hTerM) - (hSalH * 60 + hSalM);
              if (diffMin < 0) diffMin += 24 * 60;
              const hrsCalc = Number((diffMin / 60).toFixed(2)) || 2.63;

              let choferNom = [v.chofer_nombre, v.chofer_apellido].filter(Boolean).join(' ').trim();
              if (!choferNom && v.id_user_chofer && usersDbMap.has(Number(v.id_user_chofer))) {
                const u = usersDbMap.get(Number(v.id_user_chofer));
                choferNom = [u.name_frst, u.apellido_pat].filter(Boolean).join(' ').trim();
              }
              if (!choferNom && Array.isArray(personalAsignado)) {
                const pCh = personalAsignado.find(p => {
                  const rol = String(p.rol_personal || '').toUpperCase();
                  return rol.includes('CONDUCTOR') || rol.includes('CHOFER') || rol.includes('CAMA BAJA') || rol.includes('TRACTO');
                });
                if (pCh) choferNom = [pCh.name_frst, pCh.apellido_pat].filter(Boolean).join(' ').trim();
              }
              const nombreChoferCompleto = (choferNom || 'CONDUCTOR GSP').toUpperCase();

              jornadas.push({
                id_jornada: null,
                id_its: its.id_its,
                id_reporte_avance: null,
                fecha: v.fecha_viaje_fmt || (jornadas[0] && jornadas[0].fecha) || '2026-11-04',
                numero_ot: proyecto.codi_proyecto || `OT-${proyecto.id_proyecto}`,
                id_equipo: v.id_equipo || null,
                patente: v.patente || '',
                equipo_modelo: v.equipo_modelo || 'Tracto Camión de Apoyo',
                conductor_nombre: nombreChoferCompleto,
                tipo_servicio: 'Registro de Viaje',
                tipo_viaje: v.tipo_trayecto || 'IDA_Y_RETORNO',
                comentario_viaje: v.comentario_viaje || v.obs_termino || '',
                hora_salida: v.hora_salida_patio || '13:00',
                hora_llegada: v.hora_llegada_faena || '13:42',
                hora_termino: v.hora_salida_faena || '16:03',
                hora_retorno: v.hora_llegada_patio || '16:41',
                colacion_minutos: 0,
                horas_standby_gsp: 0,
                horas_standby_cliente: 0,
                horas_reales: hrsCalc,
                horas_report: hrsCalc,
                tarifa_hora: 0,
                subtotal: 0,
                numero_report: `VIAJE-${id_proyecto}-${v.id_log_desplazamiento || (jornadas.length + 1)}`,
                tipo_respaldo: 'REGISTRO_VIAJE',
                id_doc_pdf: null,
                url_comprobante: null,
                es_oculta: false,
                vb_conciliado: true,
                orden: jornadas.length + 1
              });
            });
          }

          jornadas.forEach((j, idx) => {
            const normP = (j.patente || '').replace(/[^A-Z0-9]/gi, '').toUpperCase();
            if (!j.conductor_nombre && !j.operador_nombre) {
              const rMatch = (repRes.rows || []).find(r =>
                (j.id_reporte_avance && Number(r.id_reporte_avance) === Number(j.id_reporte_avance)) ||
                ((r.patente || '').replace(/[^A-Z0-9]/gi, '').toUpperCase() === normP || (r.id_equipo && j.id_equipo && Number(r.id_equipo) === Number(j.id_equipo)))
              );
              if (rMatch) {
                j.dia_correlativo = j.dia_correlativo || rMatch.dia_correlativo;
                if (rMatch.op_nombre || rMatch.id_user_operador) {
                  j.operador_nombre = [rMatch.op_nombre, rMatch.op_apellido].filter(Boolean).join(' ').trim();
                }
              }
              const vMatch = (viajesRows || []).find(v => (v.patente || '').replace(/[^A-Z0-9]/gi, '').toUpperCase() === normP || (v.id_equipo && j.id_equipo && Number(v.id_equipo) === Number(j.id_equipo)));
              if (vMatch && (vMatch.chofer_nombre || vMatch.id_user_chofer)) {
                j.conductor_nombre = [vMatch.chofer_nombre, vMatch.chofer_apellido].filter(Boolean).join(' ').trim();
              }
              if (!j.operador_nombre && !j.conductor_nombre && Array.isArray(personalAsignado)) {
                const pOp = personalAsignado.find(p => String(p.rol_personal || '').toUpperCase().includes('OPERADOR'));
                if (pOp) j.operador_nombre = [pOp.name_frst, pOp.apellido_pat].filter(Boolean).join(' ').trim();
                const pCh = personalAsignado.find(p => {
                  const rol = String(p.rol_personal || '').toUpperCase();
                  return rol.includes('CONDUCTOR') || rol.includes('CHOFER') || rol.includes('CAMA BAJA') || rol.includes('TRACTO');
                });
                if (pCh) j.conductor_nombre = [pCh.name_frst, pCh.apellido_pat].filter(Boolean).join(' ').trim();
              }
            }
            j.numero_report = normalizarFolioReportCanonico({
              numero_report: j.numero_report,
              codi_proyecto: proyecto.codi_proyecto,
              id_proyecto,
              dia_correlativo: j.dia_correlativo,
              id_reporte_avance: j.id_reporte_avance,
              tipo_servicio: j.tipo_servicio,
              orden: j.orden,
              idx
            });
          });

          if (edicionLibreMeta?.conductores) {
            jornadas.forEach((j, idx) => {
              const cond = edicionLibreMeta.conductores[j.id_jornada] ||
                edicionLibreMeta.conductores[j.orden] ||
                edicionLibreMeta.conductores[idx + 1] ||
                edicionLibreMeta.conductores[String(j.orden)] ||
                edicionLibreMeta.conductores[String(idx + 1)] ||
                (j.patente && edicionLibreMeta.conductores[j.patente]);
              if (cond) {
                j.conductor_nombre = cond;
              }
            });
          }

          // 3. Incorporar filas de traslado físico en la tabla solo cuando el tramo exista realmente
          const tieneViajeIdaReal = viajesRows.some(v => v.tipo_trayecto === 'IDA' || v.tipo_trayecto === 'IDA_Y_VUELTA' || Boolean(v.hora_salida_patio || v.hora_llegada_faena)) || movimientosDiarios.length > 0;
          const tieneViajeRetornoReal = viajesRows.some(v => v.tipo_trayecto === 'RETORNO' || v.tipo_trayecto === 'IDA_Y_VUELTA' || Boolean(v.hora_salida_faena || v.hora_llegada_patio)) || movimientosDiarios.some(m => Boolean(m.hora_retorno));
          // Filtrar cualquier Flete Solo Retorno autogenerado si el viaje de retorno aún no se ha ejecutado (NUNCA en ITS ya guardado por analista)
          if (!yaGuardadoEnBD && !tieneViajeRetornoReal) {
            jornadas = jornadas.filter(j => !(j.numero_report === 'FLE-RET' || (j.tipo_servicio && j.tipo_servicio.toLowerCase().includes('retorno') && !j.id_reporte_avance)));
          }
          if (!yaGuardadoEnBD && esFleteSoloIdaComercial && valorFletePactado > 0) {
            jornadas.forEach(j => {
              if ((j.numero_report === 'FLE-IDA' || (j.tipo_servicio && j.tipo_servicio.toLowerCase().includes('ida'))) && Math.round(parseFloat(j.subtotal || 0)) === Math.round(valorFletePactado / 2)) {
                j.tarifa_hora = Math.round(valorFletePactado);
                j.subtotal = Math.round(valorFletePactado);
              }
            });
          }
          // SPEC-128: El traslado comercial no se divide en mitades sintéticas. Se presenta como fila única de traslado pactado
          const tieneFleteIda = jornadas.some(j => j.tipo_servicio && (j.tipo_servicio.toLowerCase().includes('traslado') || j.tipo_servicio.toLowerCase().includes('flete')));

          if (!yaGuardadoEnBD && !tieneFleteIda && valorFletePactado > 0 && tieneViajeIdaReal && (!its || !its.id_its || sinJornadasPersistidas) && lockedReportIdsCiclos.size === 0) {
            const montoTraslado = Math.round(valorFletePactado);
            const movIda = movimientosDiarios[0];
            const fechaIda = movIda?.fecha || repRes.rows[0]?.fecha_reporte_fmt || new Date().toISOString().slice(0, 10);
            jornadas.unshift({
              id_jornada: null,
              id_its: its.id_its,
              id_reporte_avance: null,
              fecha: fechaIda,
              numero_ot: proyecto.codi_proyecto || `OT-${proyecto.id_proyecto}`,
              id_equipo: movIda?.id_equipo || repRes.rows[0]?.id_equipo || null,
              patente: movIda?.patente || repRes.rows[0]?.patente || '',
              equipo_modelo: movIda?.equipo_modelo || repRes.rows[0]?.equipo_modelo || '',
              tipo_servicio: unidadFletePactado || 'TRASLADO IDA/VUELTA',
              hora_salida: movIda?.hora_salida || null,
              hora_llegada: movIda?.hora_llegada || null,
              hora_termino: null,
              hora_retorno: null,
              colacion_minutos: 0,
              horas_reales: 1.0,
              horas_report: 1.0,
              tarifa_hora: montoTraslado,
              subtotal: montoTraslado,
              numero_report: 'TRASLADO',
              es_oculta: false,
              vb_conciliado: true,
              orden: 0
            });
          }

          // 4. Consolidar día a día Hora Operador (Operador + Rigger) y Viático Alimentación según SPEC-078
          const movsPendientesPersonal = lockedReportIdsCiclos.size > 0
            ? movimientosDiarios.filter(m => !m.id_reporte_avance || !lockedReportIdsCiclos.has(Number(m.id_reporte_avance)))
            : movimientosDiarios;
          if (movsPendientesPersonal.length > 0) {
            const yaGuardoCostosUsuario = Boolean(
              its.categorias_sin_costo?.costos_guardados_usuario ||
              (cosRes.rows && cosRes.rows.some(r => ['ALIMENTACION', 'VIATICOS_ALIMENTACION', 'COSTO_HORA_OPERADOR'].includes(r.categoria?.toUpperCase())))
            );

            if (!yaGuardoCostosUsuario) {
              const propPersonal = construirPropuestaPersonalDiaria({
                movimientosDiarios: movsPendientesPersonal,
                lineasComerciales: lineas,
                catalogoTarifas,
                tipoContexto,
                horasMinimas: its.horas_minimas_pactadas || horasMinimas,
                idIts: its.id_its,
                prevHoraOperador: costos.costo_hora_operador,
                prevAlimentacion: costos.alimentacion
              });
              costos.costo_hora_operador = construirPropuestaPersonalSegmentada({
                costoHoraDiario: propPersonal.costo_hora_operador,
                viajesRows,
                fechaInicio: its.periodo_inicio ? String(its.periodo_inicio).slice(0, 10) : null,
                fechaFin: its.periodo_fin ? String(its.periodo_fin).slice(0, 10) : null,
                idIts: its.id_its
              });
              if (!its.categorias_sin_costo?.alimentacion) {
                costos.alimentacion = propPersonal.alimentacion;
              }
            }
          }

          // 5. Recalcular totales reactivos en cabecera
          const sumHrsGrua = jornadas
            .filter(j => !j.es_oculta && !esJornadaTraslado(j) && j.tipo_servicio !== 'Registro de Viaje')
            .reduce((acc, j) => acc + (parseFloat(j.horas_report) || 0), 0);

          const sumIngresosHoras = its.es_valor_fijo
            ? (parseFloat(its.valor_fijo_pactado || valorFijoPactado || 0))
            : jornadas
                .filter(j => !j.es_oculta && !esJornadaTraslado(j) && j.tipo_servicio !== 'Registro de Viaje')
                .reduce((acc, j) => {
                  const s = (j.subtotal !== undefined && j.subtotal !== null && !isNaN(Number(j.subtotal)))
                    ? Number(j.subtotal)
                    : ((Number(j.horas_report) || 0) * (Number(j.tarifa_hora) || Number(its.valor_hora_pactado) || 0));
                  return acc + s;
                }, 0);

          const sumIngresosFletes = jornadas
            .filter(j => !j.es_oculta && esJornadaTraslado(j))
            .reduce((acc, j) => {
              const s = (j.subtotal !== undefined && j.subtotal !== null && !isNaN(Number(j.subtotal)))
                ? Number(j.subtotal)
                : (Number(j.tarifa_hora) || 0);
              return acc + s;
            }, 0);

          // REQ-1202: Respetar 3 buckets financieros ingresados en edición libre si existen
          if (edicionLibreMeta && edicionLibreMeta.total_ingresos_facturables !== undefined) {
            its.total_horas_report = sumHrsGrua;
            its.total_ingresos_horas = Number(edicionLibreMeta.total_ingresos_horas) || 0;
            its.total_ingresos_fletes = Number(edicionLibreMeta.total_ingresos_fletes) || 0;
            its.valor_fijo_pactado = Number(edicionLibreMeta.total_ingresos_fijo) || 0;
            its.total_ingresos_facturables = Number(edicionLibreMeta.total_ingresos_facturables) || (its.total_ingresos_horas + its.valor_fijo_pactado + its.total_ingresos_fletes);
            its.unidad_flete_pactado = unidadFletePactado;
            its.venta_neta_proyectada_comercial = ventaNetaProyectadaComercial;
          } else {
            its.total_horas_report = sumHrsGrua;
            const baseFijoPrincipal = its.es_valor_fijo ? Number(its.valor_fijo_principal || valorFijoPrincEfectivo || 0) : 0;
            const horasOFijoPrincipal = its.es_valor_fijo
              ? (sumIngresosHoras > 0 ? Math.min(sumIngresosHoras, baseFijoPrincipal || sumIngresosHoras) : baseFijoPrincipal)
              : sumIngresosHoras;
            its.total_ingresos_horas = horasOFijoPrincipal;
            its.total_ingresos_fletes = sumIngresosFletes > 0 ? sumIngresosFletes : parseFloat(its.valor_flete_pactado || valorFletePactado || 0);
            its.valor_flete_pactado = (its.valor_flete_pactado !== null && its.valor_flete_pactado !== undefined && !isNaN(parseFloat(its.valor_flete_pactado)) && parseFloat(its.valor_flete_pactado) > 0)
              ? parseFloat(its.valor_flete_pactado)
              : (valorFletePactado > 0 ? valorFletePactado : 0);
            its.unidad_flete_pactado = unidadFletePactado;
            its.venta_neta_proyectada_comercial = ventaNetaProyectadaComercial;
            its.es_valor_fijo = Boolean(its.es_valor_fijo);
            its.valor_fijo_principal = baseFijoPrincipal;
            its.valor_adicionales_fijos = valorAdicFijosEfectivo;
            its.valor_fijo_pactado = baseFijoPrincipal + valorAdicFijosEfectivo;
            its.lineas_adicionales_fijas = lineasAdicEfectivas;
            its.lineas_secundarias_variables = ssotIts.lineasSecundariasVariables || [];
            const adicionalesYaEnJornadas = jornadas
              .filter(j => !j.es_oculta && !esJornadaTraslado(j) && j.tipo_servicio !== 'Registro de Viaje' && (
                String(j.patente || '').toUpperCase() === 'PERSONAL' ||
                (!its.es_valor_fijo && String(j.tipo_servicio || '').toUpperCase().includes('FIJO')) ||
                String(j.tipo_servicio || '').toUpperCase().includes('PERSONAL') ||
                String(j.tipo_servicio || '').toUpperCase().includes('RIGGER') ||
                String(j.equipo_modelo || '').toUpperCase().includes('RIGGER')
              ))
              .reduce((acc, j) => acc + (parseFloat(j.subtotal) || 0), 0);
            const adicionalesFijosIts = Math.max(0, Number(valorAdicFijosEfectivo || 0) - adicionalesYaEnJornadas);
            its.total_ingresos_facturables = its.total_ingresos_horas + adicionalesFijosIts + its.total_ingresos_fletes;
          }

          // Costos totales de las categorías
          let sumCostos = 0;
          Object.keys(costos).forEach(cat => {
            (costos[cat] || []).forEach(item => {
              sumCostos += parseFloat(item.monto_total || 0);
            });
          });
          its.total_costos_operacionales = sumCostos;
          its.utilidad_bruta = its.total_ingresos_facturables - its.total_costos_operacionales;
          if (its.total_ingresos_facturables > 0) {
            its.margen_porcentaje = (its.utilidad_bruta / its.total_ingresos_facturables) * 100;
          }
        } else {
          // ITS sellado / en revisión / aprobado / concluido: hidratar metadatos SSOT sin alterar montos persistidos
          const snapSsotSellado = its.categorias_sin_costo?.snapshot_comercial_ssot || null;
          const esFijoSellado = (snapSsotSellado && snapSsotSellado.es_valor_fijo !== undefined)
            ? Boolean(snapSsotSellado.es_valor_fijo)
            : Boolean(esValorFijoComercial);
          const fijoPrincipalSellado = (snapSsotSellado && snapSsotSellado.valor_fijo_principal !== undefined)
            ? Number(snapSsotSellado.valor_fijo_principal || 0)
            : (esFijoSellado ? Number(valorFijoPactado || 0) : 0);
          const adicFijosSellado = (snapSsotSellado && snapSsotSellado.valor_adicionales_fijos !== undefined)
            ? Number(snapSsotSellado.valor_adicionales_fijos || 0)
            : Number(valorAdicionalesFijosPactados || 0);
          const fijoPactadoSellado = (snapSsotSellado && snapSsotSellado.valor_fijo_pactado !== undefined)
            ? Number(snapSsotSellado.valor_fijo_pactado || 0)
            : (fijoPrincipalSellado + adicFijosSellado);
          const lineasAdicSellado = (Array.isArray(snapSsotSellado?.lineas_adicionales_fijas) && snapSsotSellado.lineas_adicionales_fijas.length > 0)
            ? snapSsotSellado.lineas_adicionales_fijas
            : lineasAdicionalesFijas;

          its.es_valor_fijo = esFijoSellado;
          its.valor_fijo_principal = fijoPrincipalSellado;
          its.valor_adicionales_fijos = adicFijosSellado;
          its.valor_fijo_pactado = fijoPactadoSellado;
          its.lineas_adicionales_fijas = lineasAdicSellado;
          its.lineas_secundarias_variables = ssotIts.lineasSecundariasVariables || [];
          its.unidad_flete_pactado = its.unidad_flete_pactado || unidadFletePactado;
          its.venta_neta_proyectada_comercial = its.venta_neta_proyectada_comercial || ventaNetaProyectadaComercial;
        }
      } else {
        // AUTO-INICIALIZAR ITS CANDIDATO (Borrador inicial relacional)
        const folioSugerido = `ITS-${proyecto.codi_proyecto || proyecto.id_proyecto}-001`;

        its = {
          id_its: null,
          id_proyecto: proyecto.id_proyecto,
          folio_its: folioSugerido,
          version: 1,
          tipo_contexto: tipoContexto,
          horas_minimas_pactadas: (esValorFijoComercial || esSoloTraslado) ? 0 : horasMinimas,
          valor_hora_pactado: (esValorFijoComercial || esSoloTraslado) ? 0 : valorHoraPactado,
          valor_fijo_principal: esValorFijoComercial ? valorFijoPactado : 0,
          valor_fijo_pactado: (esValorFijoComercial ? valorFijoPactado : 0) + valorAdicionalesFijosPactados,
          valor_adicionales_fijos: valorAdicionalesFijosPactados,
          lineas_adicionales_fijas: lineasAdicionalesFijas,
          lineas_secundarias_variables: ssotIts.lineasSecundariasVariables || [],
          es_valor_fijo: esValorFijoComercial,
          valor_flete_pactado: valorFletePactado,
          unidad_flete_pactado: unidadFletePactado,
          venta_neta_proyectada_comercial: ventaNetaProyectadaComercial,
          total_horas_report: 0,
          total_ingresos_horas: esValorFijoComercial ? valorFijoPactado : 0,
          total_ingresos_fletes: valorFletePactado,
          total_ingresos_facturables: (esValorFijoComercial ? valorFijoPactado : 0) + valorAdicionalesFijosPactados + valorFletePactado,
          total_costos_operacionales: 0,
          utilidad_bruta: (esValorFijoComercial ? valorFijoPactado : 0) + valorAdicionalesFijosPactados + valorFletePactado,
          margen_porcentaje: ((esValorFijoComercial ? valorFijoPactado : 0) + valorAdicionalesFijosPactados + valorFletePactado) > 0 ? 100 : 0,
          plantilla_tipo: tipoContexto,
          observaciones: '',
          categorias_sin_costo: {},
          estado_its: 'BORRADOR'
        };

        let ordenIdx = 1;
        let sumHrs = 0;
        let sumIngresos = 0;
        const fijosPorLineaAplicadosSet = new Set();
        reportsRows.forEach((r, idx) => {
          const movMatch = movimientosDiarios.find(m => m.id_reporte_avance && Number(m.id_reporte_avance) === Number(r.id_reporte_avance)) || movimientosDiarios[idx];
          const hReal = movMatch && movMatch.horas_reales_report > 0 ? movMatch.horas_reales_report : parseFloat(r.horas_operadas || 0);
          const lEqInit = resolverLineaEquipoComercial(r.id_equipo, r.tipo_equipo, r.equipo_modelo);
          const tarEqInit = Number(lEqInit?.valorUnitario || lEqInit?.precio_unitario || lEqInit?.valor_unitario || 0);
          const codUnidadEqInit = lEqInit ? normalizarCodUnidad(lEqInit.unidad || lEqInit.unidad_cobro || '') : '';
          const esLineaFijaIndividual = !esValorFijoComercial && !esSoloTraslado && codUnidadEqInit === 'VALOR_FIJO';
          let tipoServicioJor = 'Hora';
          let tarifaJor = tarEqInit > 0 ? tarEqInit : valorHoraPactado;
          let subtotalFila = 0;
          let hrsFact = parseFloat(r.horas_facturables || r.horas_operadas || horasMinimas);

          if (esSoloTraslado) {
            tipoServicioJor = esFleteSoloRetornoComercial ? 'Flete Solo Retorno' : (esFleteSoloIdaComercial ? 'Flete Solo Ida' : 'Flete Solo Ida');
            const montoTramo = esFleteSoloIdaComercial || esFleteSoloRetornoComercial ? Math.round(valorFletePactado) : Math.round(valorFletePactado / (reportsRows.length > 1 ? 2 : 1));
            tarifaJor = montoTramo;
            subtotalFila = montoTramo;
            hrsFact = 1.0;
          } else if (esValorFijoComercial) {
            tipoServicioJor = 'Valor Fijo';
            tarifaJor = 0;
            subtotalFila = (idx === 0 ? valorFijoPactado : 0);
            hrsFact = (hReal > 0 ? hReal : 1.0);
          } else if (esLineaFijaIndividual) {
            const uidLineaEq = String(lEqInit._uid || lEqInit.uid_linea_comercial || `eq-${r.id_equipo || idx}`).trim();
            const precioFijoLineaEq = Number(lEqInit.subtotal ?? lEqInit.valorUnitario ?? lEqInit.valor_unitario ?? lEqInit.precio_unitario ?? 0);
            tipoServicioJor = 'Valor Fijo';
            tarifaJor = 0;
            hrsFact = (hReal > 0 ? hReal : 1.0);
            if (!fijosPorLineaAplicadosSet.has(uidLineaEq)) {
              subtotalFila = precioFijoLineaEq;
              fijosPorLineaAplicadosSet.add(uidLineaEq);
            } else {
              subtotalFila = 0;
            }
          } else {
            subtotalFila = hrsFact * tarifaJor;
          }

          if (!esValorFijoComercial && !esSoloTraslado) {
            if (!esLineaFijaIndividual) sumHrs += hrsFact;
            sumIngresos += subtotalFila;
          }

          const tieneDoc = Boolean(r.id_doc_pdf || r.ajustes_analista?.evidencia_fisica_adjunta);
          const esReg = r.estado_reporte === 'REGULARIZADO_MANUAL' || r.ajustes_analista?.regularizado_manual;
          const tipoResp = tieneDoc || esReg 
            ? 'FISICO_MANUAL' 
            : ((r.codigo_validacion_fes || r.cliente_firma_canvas_base64) ? 'DIGITAL_FES' : 'PENDIENTE');
          const numRep = normalizarFolioReportCanonico({
            numero_report: r.token_report,
            codi_proyecto: proyecto.codi_proyecto,
            id_proyecto,
            dia_correlativo: r.dia_correlativo || (idx + 1),
            id_reporte_avance: r.id_reporte_avance,
            idx
          });

          jornadas.push({
            id_jornada: null,
            id_its: null,
            id_reporte_avance: r.id_reporte_avance,
            dia_correlativo: r.dia_correlativo || (idx + 1),
            fecha: r.fecha_reporte_fmt || (r.fecha_reporte ? new Date(r.fecha_reporte).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10)),
            numero_ot: proyecto.codi_proyecto || `OT-${proyecto.id_proyecto}`,
            id_equipo: r.id_equipo,
            patente: r.patente !== 'S/P' ? r.patente : (movMatch?.patente || (r.id_equipo ? '' : 'PERSONAL')),
            equipo_modelo: r.equipo_modelo || movMatch?.equipo_modelo || (r.id_equipo ? '' : 'Servicio Rigger Certificado'),
            tipo_servicio: tipoServicioJor,
            hora_salida: movMatch ? movMatch.hora_salida : r.hora_inicio,
            hora_llegada: movMatch ? movMatch.hora_llegada : r.hora_inicio,
            hora_termino: movMatch ? movMatch.hora_termino : r.hora_termino,
            hora_retorno: movMatch ? movMatch.hora_retorno : null,
            colacion_minutos: movMatch ? movMatch.colacion_minutos : (r.horas_colacion !== null && r.horas_colacion !== undefined ? Math.round(parseFloat(r.horas_colacion) * 60) : 0),
            horas_standby_gsp: movMatch ? movMatch.horas_standby_gsp : parseFloat(r.horas_standby_gsp || 0),
            horas_standby_cliente: movMatch ? movMatch.horas_standby_cliente : parseFloat(r.horas_standby_cliente || 0),
            horas_reales: hReal,
            horas_report: hrsFact,
            tarifa_hora: tarifaJor,
            subtotal: subtotalFila,
            numero_report: numRep,
            tipo_respaldo: tipoResp,
            id_doc_pdf: r.id_doc_pdf,
            url_comprobante: r.id_doc_pdf ? `/api/v1/storage/view/${r.id_doc_pdf}` : null,
            es_oculta: false,
            vb_conciliado: r.estado_reporte === 'VALIDADO_ANALISTA',
            cliente_firma_canvas_base64: r.cliente_firma_canvas_base64,
            cliente_nombre: r.cliente_nombre,
            cliente_cargo: r.cliente_cargo,
            codigo_validacion_fes: r.codigo_validacion_fes,
            accuracy_firma: r.accuracy_firma,
            latitud_inicio_servicio: r.latitud_inicio_servicio,
            longitud_inicio_servicio: r.longitud_inicio_servicio,
            horometro_inicio: r.horometro_inicio,
            horometro_termino: r.horometro_termino,
            orden: ordenIdx++
          });
        });
        if (esValorFijoComercial) sumIngresos = valorFijoPactado;

        // Incorporar registros de viaje (Control de Flota) que no tengan fila en jornadas
        const patentesEnJornadasInit = new Set(jornadas.map(j => (j.patente || '').replace(/[^A-Z0-9]/gi, '').toUpperCase()));
        viajesRows.forEach(v => {
          if (esAccesorioSinMotor(v)) return; // Excluir semirremolques/ramplas accesorios sin motor
          const normP = (v.patente || '').replace(/[^A-Z0-9]/gi, '').toUpperCase();
          if (normP && !patentesEnJornadasInit.has(normP)) {
            patentesEnJornadasInit.add(normP);
            const [hSalH, hSalM] = (v.hora_salida_patio || '13:00').split(':').map(Number);
            const [hTerH, hTerM] = (v.hora_salida_faena || v.hora_llegada_faena || '16:03').split(':').map(Number);
            let diffMin = (hTerH * 60 + hTerM) - (hSalH * 60 + hSalM);
            if (diffMin < 0) diffMin += 24 * 60;
            const hrsCalc = Number((diffMin / 60).toFixed(2)) || 2.63;

            let choferNom = [v.chofer_nombre, v.chofer_apellido].filter(Boolean).join(' ').trim();
            if (!choferNom && v.id_user_chofer && usersDbMap.has(Number(v.id_user_chofer))) {
              const u = usersDbMap.get(Number(v.id_user_chofer));
              choferNom = [u.name_frst, u.apellido_pat].filter(Boolean).join(' ').trim();
            }
            if (!choferNom && Array.isArray(personalAsignado)) {
              const pCh = personalAsignado.find(p => {
                const rol = String(p.rol_personal || '').toUpperCase();
                return rol.includes('CONDUCTOR') || rol.includes('CHOFER') || rol.includes('CAMA BAJA') || rol.includes('TRACTO');
              });
              if (pCh) choferNom = [pCh.name_frst, pCh.apellido_pat].filter(Boolean).join(' ').trim();
            }
            const nombreChoferCompleto = (choferNom || 'CONDUCTOR GSP').toUpperCase();

            jornadas.push({
              id_jornada: null,
              id_its: null,
              id_reporte_avance: null,
              fecha: v.fecha_viaje_fmt || (jornadas[0] && jornadas[0].fecha) || '2026-11-04',
              numero_ot: proyecto.codi_proyecto || `OT-${proyecto.id_proyecto}`,
              id_equipo: v.id_equipo || null,
              patente: v.patente || '',
              equipo_modelo: v.equipo_modelo || 'Tracto Camión de Apoyo',
              conductor_nombre: nombreChoferCompleto,
              tipo_servicio: 'Registro de Viaje',
              tipo_viaje: v.tipo_trayecto || 'IDA_Y_RETORNO',
              comentario_viaje: v.comentario_viaje || v.obs_termino || '',
              hora_salida: v.hora_salida_patio || '13:00',
              hora_llegada: v.hora_llegada_faena || '13:42',
              hora_termino: v.hora_salida_faena || '16:03',
              hora_retorno: v.hora_llegada_patio || '16:41',
              colacion_minutos: 0,
              horas_standby_gsp: 0,
              horas_standby_cliente: 0,
              horas_reales: hrsCalc,
              horas_report: hrsCalc,
              tarifa_hora: 0,
              subtotal: 0,
              numero_report: `VIAJE-${id_proyecto}-${v.id_log_desplazamiento || (jornadas.length + 1)}`,
              tipo_respaldo: 'REGISTRO_VIAJE',
              id_doc_pdf: null,
              url_comprobante: null,
              es_oculta: false,
              vb_conciliado: true,
              orden: ordenIdx++
            });
          }
        });

        jornadas.forEach((j, idx) => {
          const normP = (j.patente || '').replace(/[^A-Z0-9]/gi, '').toUpperCase();
          if (!j.conductor_nombre && !j.operador_nombre) {
            const rMatch = (repRes.rows || []).find(r => (r.patente || '').replace(/[^A-Z0-9]/gi, '').toUpperCase() === normP || (r.id_equipo && j.id_equipo && Number(r.id_equipo) === Number(j.id_equipo)));
            if (rMatch && (rMatch.op_nombre || rMatch.id_user_operador)) {
              j.operador_nombre = [rMatch.op_nombre, rMatch.op_apellido].filter(Boolean).join(' ').trim();
            }
            const vMatch = (viajesRows || []).find(v => (v.patente || '').replace(/[^A-Z0-9]/gi, '').toUpperCase() === normP || (v.id_equipo && j.id_equipo && Number(v.id_equipo) === Number(j.id_equipo)));
            if (vMatch && (vMatch.chofer_nombre || vMatch.id_user_chofer)) {
              j.conductor_nombre = [vMatch.chofer_nombre, vMatch.chofer_apellido].filter(Boolean).join(' ').trim();
            }
            if (!j.operador_nombre && !j.conductor_nombre && Array.isArray(personalAsignado)) {
              const pOp = personalAsignado.find(p => String(p.rol_personal || '').toUpperCase().includes('OPERADOR'));
              if (pOp) j.operador_nombre = [pOp.name_frst, pOp.apellido_pat].filter(Boolean).join(' ').trim();
              const pCh = personalAsignado.find(p => {
                const rol = String(p.rol_personal || '').toUpperCase();
                return rol.includes('CONDUCTOR') || rol.includes('CHOFER') || rol.includes('CAMA BAJA') || rol.includes('TRACTO');
              });
              if (pCh) j.conductor_nombre = [pCh.name_frst, pCh.apellido_pat].filter(Boolean).join(' ').trim();
            }
          }
        });

        // 3. Incorporar fletes iniciales según tramos realmente ejecutados si valorFletePactado > 0
        // SPEC-128: El traslado pactado es un cobro único e indivisible, no se particiona en mitades
        const tieneViajeIdaReal = viajesRows.some(v => v.tipo_trayecto === 'IDA' || v.tipo_trayecto === 'IDA_Y_VUELTA' || Boolean(v.hora_salida_patio || v.hora_llegada_faena)) || movimientosDiarios.length > 0 || repRes.rows.length > 0;
        if (valorFletePactado > 0) {
          const montoTraslado = Math.round(valorFletePactado);
          const movIda = movimientosDiarios[0];
          const primerRep = repRes.rows[0];

          const tieneFleteYa = jornadas.some(j => j.tipo_servicio && (j.tipo_servicio.toLowerCase().includes('traslado') || j.tipo_servicio.toLowerCase().includes('flete')));
          if (tieneViajeIdaReal && !tieneFleteYa) {
            jornadas.unshift({
              id_jornada: null,
              id_its: null,
              id_reporte_avance: null,
              fecha: movIda?.fecha || primerRep?.fecha_reporte_fmt || new Date().toISOString().slice(0, 10),
              numero_ot: proyecto.codi_proyecto || `OT-${proyecto.id_proyecto}`,
              id_equipo: movIda?.id_equipo || primerRep?.id_equipo || null,
              patente: movIda?.patente || primerRep?.patente || '',
              equipo_modelo: movIda?.equipo_modelo || primerRep?.equipo_modelo || '',
              tipo_servicio: unidadFletePactado || 'TRASLADO IDA/VUELTA',
              hora_salida: movIda?.hora_salida || null,
              hora_llegada: movIda?.hora_llegada || null,
              hora_termino: null,
              hora_retorno: null,
              colacion_minutos: 0,
              horas_reales: 1.0,
              horas_report: 1.0,
              tarifa_hora: montoTraslado,
              subtotal: montoTraslado,
              numero_report: 'TRASLADO',
              es_oculta: false,
              vb_conciliado: true,
              orden: 0
            });
          }
        }

        // Precalcular Hora Operador segmentado (Flete / Traslado + Horas Report) y Viático Alimentación
        if (movimientosDiarios.length > 0) {
          const propPersonal = construirPropuestaPersonalDiaria({
            movimientosDiarios,
            lineasComerciales: lineas,
            catalogoTarifas,
            tipoContexto,
            horasMinimas,
            idIts: null,
            prevHoraOperador: [],
            prevAlimentacion: []
          });
          costos.costo_hora_operador = construirPropuestaPersonalSegmentada({
            costoHoraDiario: propPersonal.costo_hora_operador,
            viajesRows,
            fechaInicio: its.periodo_inicio ? String(its.periodo_inicio).slice(0, 10) : null,
            fechaFin: its.periodo_fin ? String(its.periodo_fin).slice(0, 10) : null,
            idIts: null
          });
          costos.alimentacion = propPersonal.alimentacion;
        }

        // Actualizar totales calculados iniciales
        const sumCostoOp = costos.costo_hora_operador.reduce((acc, c) => acc + (parseFloat(c.monto_total) || 0), 0);
        const sumCostoAlim = costos.alimentacion.reduce((acc, c) => acc + (parseFloat(c.monto_total) || 0), 0);
        const sumFletesJor = jornadas
          .filter(j => !j.es_oculta && esJornadaTraslado(j))
          .reduce((acc, j) => acc + (parseFloat(j.subtotal) || 0), 0);
        its.total_horas_report = sumHrs;
        its.total_ingresos_horas = esValorFijoComercial ? valorFijoPactado : sumIngresos;
        its.total_ingresos_fletes = sumFletesJor > 0 ? sumFletesJor : valorFletePactado;
        const adicionalesYaEnJornadasInit = jornadas
          .filter(j => !j.es_oculta && !esJornadaTraslado(j) && j.tipo_servicio !== 'Registro de Viaje' && (
            String(j.patente || '').toUpperCase() === 'PERSONAL' ||
            (!esValorFijoComercial && String(j.tipo_servicio || '').toUpperCase().includes('FIJO')) ||
            String(j.tipo_servicio || '').toUpperCase().includes('PERSONAL') ||
            String(j.tipo_servicio || '').toUpperCase().includes('RIGGER') ||
            String(j.equipo_modelo || '').toUpperCase().includes('RIGGER')
          ))
          .reduce((acc, j) => acc + (parseFloat(j.subtotal) || 0), 0);
        const adicionalesFijosInit = Math.max(0, Number(valorAdicionalesFijosPactados || 0) - adicionalesYaEnJornadasInit);
        its.total_ingresos_facturables = its.total_ingresos_horas + adicionalesFijosInit + its.total_ingresos_fletes;
        its.total_costos_operacionales = sumCostoOp + sumCostoAlim;
        its.utilidad_bruta = its.total_ingresos_facturables - its.total_costos_operacionales;
        its.margen_porcentaje = its.total_ingresos_facturables > 0 ? (its.utilidad_bruta / its.total_ingresos_facturables) * 100 : 0;
      }

      // 1.2.1 Sincronizar cargas de combustible registradas en PWA / Convoy (tedp_costos_servicio)
      const fuelRes = await pool.query(`
        SELECT 
          cs.id_costo,
          cs.id_proyecto,
          cs.monto_costo,
          cs.litros_combustible,
          cs.kilometraje_odometro,
          cs.horometro_odometro,
          cs.numero_comprobante,
          cs.archivo_comprobante_path,
          cs.foto_tablero_path,
          cs.observacion,
          cs.fecha_registro,
          cs.tipo_estanque,
          cs.id_autorizacion_copec,
          COALESCE(ld.patente, 'S/P') AS patente,
          ld.id_equipo
        FROM tedp_costos_servicio cs
        LEFT JOIN tequ_log_desplazamiento ld ON cs.id_log_desplazamiento = ld.id_log_desplazamiento
        WHERE (cs.id_proyecto = $1 OR ld.id_proyecto = $1) AND cs.categoria_costo = 'COMBUSTIBLE'
        ORDER BY cs.fecha_registro ASC;
      `, [id_proyecto]);

      fuelRes.rows.forEach(f => {
        const lts = parseFloat(f.litros_combustible || 0);
        const mto = parseFloat(f.monto_costo || 0);
        const numRef = (f.numero_comprobante || f.id_autorizacion_copec || '').trim();
        const voucherUrl = f.archivo_comprobante_path || f.foto_tablero_path || '';

        // Verificar si esta carga ya existe en costos.combustible (por comprobante/autorizacion o voucher)
        const yaExiste = costos.combustible.some(c => 
          (numRef && c.numero_oc && c.numero_oc.trim() === numRef) ||
          (voucherUrl && c.archivo_comprobante_url && c.archivo_comprobante_url.trim() === voucherUrl.trim())
        );

        const yaGuardoCostosUsuario = Boolean(
          its?.categorias_sin_costo?.costos_guardados_usuario ||
          (cosRes && cosRes.rows && cosRes.rows.length > 0)
        );

        if (!yaExiste && !yaGuardoCostosUsuario) {
          costos.combustible.push({
            id_costo_item: null,
            id_its: its ? its.id_its : null,
            categoria: 'COMBUSTIBLE',
            fecha: f.fecha_registro ? f.fecha_registro.toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10),
            id_equipo: f.id_equipo || null,
            patente: f.patente || 'S/P',
            numero_oc: numRef,
            concepto_detalle: `Carga Combustible PWA ${f.tipo_estanque ? `(${f.tipo_estanque})` : ''} - Odómetro: ${f.kilometraje_odometro || '-'} km`.trim(),
            tipo_calculo: 'MONTO_DIRECTO',
            cantidad_unidades: lts > 0 ? lts : 1,
            precio_unitario: lts > 0 && mto > 0 ? Math.round(mto / lts) : mto,
            monto_total: mto,
            monto_desayuno: 0,
            monto_almuerzo: 0,
            monto_cena: 0,
            monto_alojamiento: 0,
            monto_traslado: 0,
            tipo_estanque: f.tipo_estanque || 'PRINCIPAL_CHASIS',
            litros: lts,
            archivo_comprobante_url: voucherUrl,
            origen_registro: 'PWA_CONVOY'
          });
        }
      });

      // 1.3 Asignación de tripulación y equipos (para cabecera visual y PDF)
      let equiposAsignados = [];
      const equiposMap = new Map();

      // 1. Equipos con Report Diario (Grúas)
      (reportsRows || []).forEach(r => {
        if (!r.id_equipo && (!r.patente || r.patente === 'S/P')) return;
        const idKey = String(r.id_equipo || r.patente);
        if (!equiposMap.has(idKey)) {
          equiposMap.set(idKey, {
            id_equipo: r.id_equipo || null,
            patente: r.patente !== 'S/P' ? r.patente : '',
            modelo: r.equipo_modelo || '',
            tipo_equipo: r.tipo_equipo || 'Grúa Telescópica',
            capacidad_maxima: r.capacidad_maxima || 0,
            unidad_capacidad: 'T',
            rol_equipo: 'Principal'
          });
        }
      });

      // 2. Equipos con Registro de Viaje motorizado efectivo (Tracto Camiones / Camiones de Apoyo / Fletes reales)
      (viajesRows || []).forEach(v => {
        if (esAccesorioSinMotor(v)) return;
        // Solo considerar si el viaje efectivamente ocurrió (salida de patio o kilometraje real)
        const viajeEfectivo = Boolean(v.fecha_salida_patio || (v.km_inicial && Number(v.km_inicial) > 0) || v.fecha_salida_faena);
        if (!viajeEfectivo) return;

        // SPEC-125 / SPEC-022: Si el equipo fue reemplazado o cancelado en la OT, excluir de la cabecera del ITS
        if (v.id_equipo) {
          const eqAsignado = (eqAsigRes.rows || []).some(e => Number(e.id_equipo) === Number(v.id_equipo));
          const tieneReport = (reportsRows || []).some(r => Number(r.id_equipo) === Number(v.id_equipo));
          if (!eqAsignado && !tieneReport) return;
        }

        const idKey = String(v.id_equipo || v.patente);
        if (!equiposMap.has(idKey)) {
          equiposMap.set(idKey, {
            id_equipo: v.id_equipo || null,
            patente: v.patente || '',
            modelo: v.equipo_modelo || 'Tracto Camión de Apoyo',
            tipo_equipo: v.tipo_equipo || 'Tracto Camión',
            capacidad_maxima: v.capacidad_maxima || 0,
            unidad_capacidad: 'T',
            rol_equipo: 'Transporte y Apoyo'
          });
        }
      });

      // Si no hubiese ni reports ni viajes (ITS borrador previo a faena), fallback a equipos motorizados de la OT
      if (equiposMap.size === 0) {
        (eqAsigRes.rows || []).forEach(e => {
          if (esAccesorioSinMotor(e)) return;
          const idEq = e.id_equipo || e.patente;
          equiposMap.set(String(idEq), { ...e });
        });
      }

      // SPEC-136: Eliminado fallback a proyecto.json_field.operaciones_v1 para evitar resurrección de equipos obsoletos.

      // Incorporar personal_manual_v1 almacenado en cabecera ITS (categorias_sin_costo) si existe
      const personalManualIts = Array.isArray(its?.categorias_sin_costo?.personal_manual_v1)
        ? its.categorias_sin_costo.personal_manual_v1
        : [];
      personalManualIts.forEach(pm => {
        if (!pm || pm.activo === false) return;
        const nomManual = String(pm.nombre_completo || `${pm.name_frst || pm.nombre || ''} ${pm.apellido_pat || pm.apellido || ''}`).replace(/\s+/g, ' ').trim();
        if (!nomManual) return;
        const uidManual = pm.id_user ? Number(pm.id_user) : null;
        const nomNorm = normNombreUpper(nomManual);
        const yaExiste = personalAsignado.some(p =>
          (uidManual && p.id_user && Number(p.id_user) === uidManual) ||
          normNombreUpper(`${p.name_frst || ''} ${p.apellido_pat || ''}`) === nomNorm
        );
        if (!yaExiste) {
          personalAsignado.push({
            id_user: uidManual,
            name_frst: pm.name_frst || pm.nombre || nomManual,
            apellido_pat: pm.apellido_pat || pm.apellido || '',
            email: pm.email || '',
            rol_personal: pm.rol_personal || pm.cargo || 'Personal Operacional'
          });
        }
      });

      const equiposArr = Array.from(equiposMap.values());
      const esTipoGrua = (eqObj) => String(eqObj?.tipo_equipo || '').toUpperCase().includes('GRÚA') || String(eqObj?.tipo_equipo || '').toUpperCase().includes('GRUA');
      const esTipoTransporte = (eqObj) => String(eqObj?.tipo_equipo || '').toUpperCase().includes('TRACTO') || String(eqObj?.tipo_equipo || '').toUpperCase().includes('CAMION');
      const countEquiposGrua = equiposArr.filter(esTipoGrua).length;
      const countEquiposTrans = equiposArr.filter(esTipoTransporte).length;
      const personasImpresasKeys = new Set();

      const registrarPersonaEnLista = (lista, vistosSet, { id_user = null, nombre = '', cargo = '' }) => {
        const cleanNom = String(nombre || '').replace(/\s+/g, ' ').trim();
        if (!cleanNom) return;
        const nomNorm = normNombreUpper(cleanNom);
        const uKey = id_user ? `U_${Number(id_user)}` : null;
        const nKey = `N_${nomNorm}`;
        if ((uKey && vistosSet.has(uKey)) || vistosSet.has(nKey)) return;
        if (uKey) {
          vistosSet.add(uKey);
          personasImpresasKeys.add(uKey);
        }
        vistosSet.add(nKey);
        personasImpresasKeys.add(nKey);
        lista.push({ id_user: id_user ? Number(id_user) : null, nombre: cleanNom, cargo });
      };

      const usedLineIdxCabecera = new Set();
      equiposAsignados = equiposArr.map(eq => {
        const normP = (eq.patente || '').replace(/[^A-Z0-9]/gi, '').toUpperCase();
        const matchEquipo = (item) =>
          (normP && (item.patente || '').replace(/[^A-Z0-9]/gi, '').toUpperCase() === normP) ||
          (item.id_equipo && eq.id_equipo && Number(item.id_equipo) === Number(eq.id_equipo));

        const operadoresList = [];
        const conductoresList = [];
        const riggersList = [];
        const vistosEq = new Set();

        // 1. Recolectar TODOS los operadores y riggers desde reportsRows (tedp_reporte_avance)
        const rMatches = (reportsRows || []).filter(matchEquipo);
        rMatches.forEach(r => {
          const opNom = `${r.op_nombre || ''} ${r.op_apellido || ''}`.trim();
          if (opNom) registrarPersonaEnLista(operadoresList, vistosEq, { id_user: r.id_user_operador, nombre: opNom, cargo: 'Operador Grúa' });
          const rigNom = `${r.rig_nombre || ''} ${r.rig_apellido || ''}`.trim();
          if (rigNom) registrarPersonaEnLista(riggersList, vistosEq, { id_user: r.id_user_rigger, nombre: rigNom, cargo: 'Rigger' });
        });

        // 2. Recolectar TODOS los conductores desde viajesRows (tequ_log_desplazamiento)
        const vMatches = (viajesRows || []).filter(matchEquipo);
        vMatches.forEach(v => {
          const condNom = `${v.chofer_nombre || ''} ${v.chofer_apellido || ''}`.trim();
          if (condNom) registrarPersonaEnLista(conductoresList, vistosEq, { id_user: v.id_user_chofer, nombre: condNom, cargo: 'Conductor Tracto Camión' });
        });

        // 3. Recolectar desde jornadas ITS (ediciones manuales o jornadas cargadas)
        const jMatches = (jornadas || []).filter(j => !esJornadaTraslado(j) && matchEquipo(j));
        jMatches.forEach(j => {
          if (j.operador_nombre) {
            registrarPersonaEnLista(operadoresList, vistosEq, { nombre: j.operador_nombre, cargo: 'Operador Grúa' });
          }
          if (j.conductor_nombre) {
            registrarPersonaEnLista(conductoresList, vistosEq, { nombre: j.conductor_nombre, cargo: 'Conductor Tracto Camión' });
          }
        });

        // 4. Recolectar TODOS los tripulantes compatibles desde personalAsignado (tpry_rel_persona + personal_manual_v1)
        const esGrua = esTipoGrua(eq);
        const esTransporte = esTipoTransporte(eq);

        if (esGrua) {
          if (operadoresList.length === 0 || countEquiposGrua <= 1) {
            personalAsignado
              .filter(p => String(p.rol_personal || '').toUpperCase().includes('OPERADOR'))
              .forEach(pOp => {
                const nom = `${pOp.name_frst || ''} ${pOp.apellido_pat || ''}`.trim();
                registrarPersonaEnLista(operadoresList, vistosEq, { id_user: pOp.id_user, nombre: nom, cargo: 'Operador Grúa' });
              });
          }
          if (riggersList.length === 0 || countEquiposGrua <= 1) {
            personalAsignado
              .filter(p => String(p.rol_personal || '').toUpperCase().includes('RIGGER'))
              .forEach(pRig => {
                const nom = `${pRig.name_frst || ''} ${pRig.apellido_pat || ''}`.trim();
                registrarPersonaEnLista(riggersList, vistosEq, { id_user: pRig.id_user, nombre: nom, cargo: 'Rigger' });
              });
          }
        } else if (esTransporte) {
          if (conductoresList.length === 0 || countEquiposTrans <= 1) {
            personalAsignado
              .filter(p => {
                const rol = String(p.rol_personal || '').toUpperCase();
                return rol.includes('CONDUCTOR') || rol.includes('CHOFER') || rol.includes('CAMA BAJA') || rol.includes('TRACTO');
              })
              .forEach(pCond => {
                const nom = `${pCond.name_frst || ''} ${pCond.apellido_pat || ''}`.trim();
                registrarPersonaEnLista(conductoresList, vistosEq, { id_user: pCond.id_user, nombre: nom, cargo: 'Conductor Tracto Camión' });
              });
          }
          if (riggersList.length === 0) {
            personalAsignado
              .filter(p => String(p.rol_personal || '').toUpperCase().includes('RIGGER'))
              .forEach(pRig => {
                const nom = `${pRig.name_frst || ''} ${pRig.apellido_pat || ''}`.trim();
                registrarPersonaEnLista(riggersList, vistosEq, { id_user: pRig.id_user, nombre: nom, cargo: 'Rigger' });
              });
          }
        }

        const operadorNombre = operadoresList.map(x => x.nombre).join(', ');
        const conductorNombre = conductoresList.map(x => x.nombre).join(', ');
        const riggerNombre = riggersList.map(x => x.nombre).join(', ');

        const tripPartes = [];
        operadoresList.forEach(p => tripPartes.push(`${p.nombre} (${p.cargo})`));
        if (!esGrua) {
          conductoresList.forEach(p => {
            if (!operadoresList.some(op => normNombreUpper(op.nombre) === normNombreUpper(p.nombre))) {
              tripPartes.push(`${p.nombre} (${p.cargo})`);
            }
          });
        }
        riggersList.forEach(p => tripPartes.push(`${p.nombre} (${p.cargo})`));

        const jorEqMatch = (jornadas || []).find(j => !esJornadaTraslado(j) && j.tipo_servicio !== 'Registro de Viaje' && (
          (eq.id_equipo && j.id_equipo && Number(j.id_equipo) === Number(eq.id_equipo)) ||
          (normP && (j.patente || '').replace(/[^A-Z0-9]/gi, '').toUpperCase() === normP)
        ));
        const lineaComercialEq = resolverLineaEquipoComercial(eq.id_equipo, eq.tipo_equipo, eq.modelo, {
          usedLineIdx: (!esTransporte || esGrua) ? usedLineIdxCabecera : null,
          tarifaRef: Number(jorEqMatch?.tarifa_hora || 0)
        });
        const esOperativoReal = Boolean(
          (reportsRows || []).some(r => (eq.id_equipo && r.id_equipo && Number(r.id_equipo) === Number(eq.id_equipo)) || (normP && (r.patente || '').replace(/[^A-Z0-9]/gi, '').toUpperCase() === normP)) ||
          (lineaComercialEq && Number(lineaComercialEq.equipo_asignado_id || lineaComercialEq.id_equipo || 0) === Number(eq.id_equipo)) ||
          esGrua ||
          String(eq.tipo_equipo || '').toUpperCase().includes('HORQUILLA') ||
          String(eq.tipo_equipo || '').toUpperCase().includes('MANIPULADOR') ||
          String(eq.tipo_equipo || '').toUpperCase().includes('PLUMA')
        );
        const unidEqUpper = String(lineaComercialEq?.unidad || lineaComercialEq?.unidad_cobro || '').toUpperCase();
        const esHorasMesEq = unidEqUpper.includes('MES') && (unidEqUpper.includes('HORA') || unidEqUpper.includes('MINIMA') || unidEqUpper.includes('MÍNIMA') || unidEqUpper.includes('BOLSA'));
        const esValorFijoMensualEq = !esHorasMesEq && (unidEqUpper.includes('MES') || (tipoContexto === 'MENSUAL' && !lineaComercialEq));
        const esMensualEq = esHorasMesEq || esValorFijoMensualEq || tipoContexto === 'MENSUAL';
        const esDiarioEq = !esMensualEq && !unidEqUpper.includes('HORA') && !unidEqUpper.includes('MINIMA') && (unidEqUpper.includes('DIARI') || unidEqUpper === 'DIA' || unidEqUpper === 'DÍA');
        const esFijoEq = Boolean(its?.es_valor_fijo) || (!esMensualEq && !esDiarioEq && unidEqUpper.includes('FIJO'));
        const hrsMinEq = Number(
          lineaComercialEq?.pisoMinimo ??
          lineaComercialEq?.piso_minimo ??
          lineaComercialEq?.horas_minimas ??
          lineaComercialEq?.cantidad_horas ??
          (its?.horas_minimas_pactadas > 0 ? its.horas_minimas_pactadas : horasMinimas) ??
          (esHorasMesEq ? 180 : 8)
        );
        const horasMinimasStr = esOperativoReal
          ? (esFijoEq
              ? 'NO APLICA (VALOR FIJO)'
              : (esHorasMesEq
                  ? `${hrsMinEq || 180} HORAS MENSUALES`
                  : (esValorFijoMensualEq
                      ? 'MODALIDAD MENSUAL (BASE 30D)'
                      : (esDiarioEq ? 'MODALIDAD RENTAL DIARIO' : `${hrsMinEq} HORAS DIARIAS`))))
          : 'NO APLICA';
        const valorHoraEq = esOperativoReal
          ? Number(lineaComercialEq?.valorUnitario || lineaComercialEq?.precio_unitario || lineaComercialEq?.valor_unitario || jorEqMatch?.tarifa_hora || its?.valor_hora_pactado || valorHoraPactado || 0)
          : 0;
        const glosaComercialEq = lineaComercialEq?.descripcion || lineaComercialEq?.subcategoria || (esOperativoReal ? (proyecto?.glosa_servicio || proyecto?.nombre_proyecto || '') : 'TRANSPORTE Y APOYO OPERACIONAL');

        return {
          ...eq,
          operador_nombre: operadorNombre,
          conductor_nombre: conductorNombre,
          rigger_nombre: riggerNombre,
          tripulacion_str: tripPartes.join(', ') || 'Personal GSP Asignado',
          horas_minimas: horasMinimasStr,
          valor_hora: valorHoraEq,
          glosa_comercial: glosaComercialEq,
          es_equipo_operativo: esOperativoReal
        };
      });

      // Regla Cero Huérfanos (INV-ITS-TRIPULACION-COMPLETA): toda persona activa en personalAsignado debe quedar impresa en el equipo principal (o dotación general)
      const huerfanosPersonal = [];
      personalAsignado.forEach(p => {
        const nom = `${p.name_frst || ''} ${p.apellido_pat || ''}`.replace(/\s+/g, ' ').trim();
        if (!nom) return;
        const uKey = p.id_user ? `U_${Number(p.id_user)}` : null;
        const nKey = `N_${normNombreUpper(nom)}`;
        if ((uKey && personasImpresasKeys.has(uKey)) || personasImpresasKeys.has(nKey)) return;
        if (uKey) personasImpresasKeys.add(uKey);
        personasImpresasKeys.add(nKey);
        const cargoStr = p.rol_personal || 'Personal Operacional';
        huerfanosPersonal.push({ nombre: nom, cargo: cargoStr, label: `${nom} (${cargoStr})` });
      });

      if (huerfanosPersonal.length > 0) {
        const eqPrincipal = equiposAsignados.find(e => e.es_equipo_operativo) || equiposAsignados[0];
        if (eqPrincipal) {
          const baseTrip = eqPrincipal.tripulacion_str && eqPrincipal.tripulacion_str !== 'Personal GSP Asignado'
            ? eqPrincipal.tripulacion_str
            : '';
          eqPrincipal.tripulacion_str = [baseTrip, ...huerfanosPersonal.map(h => h.label)].filter(Boolean).join(', ');
        } else {
          equiposAsignados.push({
            id_equipo: null,
            patente: 'PERSONAL',
            modelo: 'DOTACIÓN GENERAL DE FAENA',
            tipo_equipo: 'PERSONAL',
            capacidad_maxima: 0,
            unidad_capacidad: '',
            rol_equipo: 'Dotación General',
            operador_nombre: huerfanosPersonal.map(h => h.nombre).join(', '),
            conductor_nombre: '',
            rigger_nombre: '',
            tripulacion_str: huerfanosPersonal.map(h => h.label).join(', '),
            horas_minimas: 'NO APLICA',
            valor_hora: 0,
            glosa_comercial: proyecto?.glosa_servicio || proyecto?.nombre_proyecto || 'DOTACIÓN GENERAL DE FAENA',
            es_equipo_operativo: false
          });
        }
      }

      // REQ-1124: Normalizar formato HH:mm y calcular HRS SERVICIO (según régimen URBANO/RURAL) y HRS VIÁTICOS (universal SALIDA -> RETORNO)
      const regimenContextoFinal = (its && its.tipo_contexto) ? its.tipo_contexto : (tipoContexto || 'URBANO');
      (jornadas || []).forEach(j => {
        if (j.hora_salida) j.hora_salida = String(j.hora_salida).slice(0, 5);
        if (j.hora_llegada) j.hora_llegada = String(j.hora_llegada).slice(0, 5);
        if (j.hora_termino) j.hora_termino = String(j.hora_termino).slice(0, 5);
        if (j.hora_retorno) j.hora_retorno = String(j.hora_retorno).slice(0, 5);
        const colMin = j.colacion_minutos !== null && j.colacion_minutos !== undefined ? Number(j.colacion_minutos) : 0;
        j.colacion_minutos = colMin;
        const esFlete = j.tipo_servicio && String(j.tipo_servicio).toLowerCase().includes('flete');
        if (!esFlete) {
          const hIniServ = (regimenContextoFinal === 'URBANO') ? (j.hora_salida || j.hora_llegada) : (j.hora_llegada || j.hora_salida);
          if (hIniServ && j.hora_termino && /^\d{2}:\d{2}$/.test(hIniServ) && /^\d{2}:\d{2}$/.test(j.hora_termino)) {
            const [hI, mI] = hIniServ.split(':').map(Number);
            const [hF, mF] = j.hora_termino.split(':').map(Number);
            let diffM = (hF * 60 + mF) - (hI * 60 + mI) - colMin;
            if (diffM < 0) diffM += 24 * 60;
            if (j.horas_reales === undefined || j.horas_reales === null || Number(j.horas_reales) === 0) {
              j.horas_reales = Math.max(0, Number((diffM / 60).toFixed(2)));
            }
          }
        }

        // REQ Jorge Ponce: Recomendación universal de horas de viático basada en tiempo total de desplazamiento (Salida a Retorno - Colación)
        const hIniViat = j.hora_salida || j.hora_llegada;
        const hFinViat = j.hora_retorno || j.hora_termino || j.hora_llegada;
        if (hIniViat && hFinViat && /^\d{2}:\d{2}$/.test(hIniViat) && /^\d{2}:\d{2}$/.test(hFinViat)) {
          const [hIv, mIv] = hIniViat.split(':').map(Number);
          const [hFv, mFv] = hFinViat.split(':').map(Number);
          let diffMv = (hFv * 60 + mFv) - (hIv * 60 + mIv) - colMin;
          if (diffMv < 0) diffMv += 24 * 60;
          j.horas_viaticos = Math.max(0, Number((diffMv / 60).toFixed(2)));
        } else {
          j.horas_viaticos = 0;
        }
      });

      // 1.4 Motor Canónico SSOT (Sincronización Matemática 1:1 con EDP y Motor Central)
      let liquidacion = null;
      try {
        liquidacion = await calcularLiquidacionProyecto(id_proyecto, pool);
        if (liquidacion && liquidacion.resumen_financiero) {
          its.modalidad = liquidacion.modalidad;
          its.es_rental = Boolean(liquidacion.es_rental);
          its.periodo_rental = liquidacion.periodo_rental || null;
          const jornadasComercialesExistentes = (jornadas || []).filter(
            j => !j.es_oculta && !esJornadaTraslado(j) && j.tipo_servicio !== 'Registro de Viaje'
          );
          const esItsSellado = Boolean(its.id_its && !['BORRADOR', 'BORRADOR_INCREMENTAL', 'EN_CORRECCION'].includes(String(its.estado_its || '').toUpperCase()));
          const esItsGuardadoEnBD = Boolean(esItsSellado || its.fecha_actualizacion || (Array.isArray(jornadas) && jornadas.length > 0));
          if (its.es_rental && jornadasComercialesExistentes.length === 0) {
            const edpsComerciales = (liquidacion.edps_existentes || []).filter(
              e => String(e.naturaleza_edp || 'DE_COBRO').toUpperCase() !== 'INFORMATIVO' && String(e.estado_edp || '').toUpperCase() !== 'ANULADO'
            );
            const eqPrincipal = (Array.isArray(equiposAsignados) ? equiposAsignados : [])[0] || null;
            const patRental = eqPrincipal?.patente || 'RENTAL';
            const idEqRental = eqPrincipal?.id_equipo || null;
            const modRental = eqPrincipal?.modelo || eqPrincipal?.tipo_equipo || 'Plataforma / Equipo Rental';
            const fIniPer = liquidacion.periodo_rental?.fecha_inicio || new Date().toISOString().slice(0, 10);
            const fFinPer = liquidacion.periodo_rental?.fecha_fin || fIniPer;
            const diasPer = Number(liquidacion.periodo_rental?.dias_cobrados || 1);
            const sumFleteExistenteJornadas = (jornadas || [])
              .filter(j => !j.es_oculta && esJornadaTraslado(j))
              .reduce((acc, j) => acc + Math.round(Number(j.subtotal || 0)), 0);

            if (edpsComerciales.length > 0) {
              const idsEdpsCom = edpsComerciales.map(e => Number(e.id_edp)).filter(Boolean);
              const fletesPorEdpMap = new Map();
              if (idsEdpsCom.length > 0) {
                const detEdpRes = await pool.query(
                  `SELECT id_edp, concepto, unidad_cobro, monto_subtotal FROM tedp_estado_pago_detalle WHERE id_edp = ANY($1::bigint[])`,
                  [idsEdpsCom]
                );
                for (const dRow of detEdpRes.rows) {
                  const cUp = String(dRow.concepto || '').toUpperCase();
                  const uUp = String(dRow.unidad_cobro || '').toUpperCase();
                  if (cUp.includes('TRASLADO') || cUp.includes('FLETE') || uUp.includes('TRASLADO') || uUp.includes('FLETE')) {
                    const prev = fletesPorEdpMap.get(Number(dRow.id_edp)) || 0;
                    fletesPorEdpMap.set(Number(dRow.id_edp), prev + Math.round(Number(dRow.monto_subtotal || 0)));
                  }
                }
              }

              let sumEqRental = 0;
              let totalFleteEdps = 0;
              edpsComerciales.forEach((edpItem, idxEdp) => {
                const diasEdp = Number(edpItem.dias_arriendo_cobrados || edpItem.dias_liquidados || diasPer || 1);
                const fleteEnEsteEdp = fletesPorEdpMap.get(Number(edpItem.id_edp)) || 0;
                totalFleteEdps += fleteEnEsteEdp;
                const montoEdp = Math.max(0, Math.round(Number(edpItem.monto_neto || 0)) - fleteEnEsteEdp);
                sumEqRental += montoEdp;
                const fIniEdpStr = edpItem.fecha_corte_inicio
                  ? (typeof edpItem.fecha_corte_inicio === 'string' ? edpItem.fecha_corte_inicio.slice(0, 10) : new Date(edpItem.fecha_corte_inicio).toISOString().slice(0, 10))
                  : fIniPer;
                const fFinEdpStr = edpItem.fecha_corte_fin
                  ? (typeof edpItem.fecha_corte_fin === 'string' ? edpItem.fecha_corte_fin.slice(0, 10) : new Date(edpItem.fecha_corte_fin).toISOString().slice(0, 10))
                  : fFinPer;
                jornadas.push({
                  id_jornada: null,
                  id_reporte_avance: null,
                  fecha: fIniEdpStr,
                  fecha_inicio: fIniEdpStr,
                  fecha_fin: fFinEdpStr,
                  numero_ot: proyecto.codi_proyecto || `OT-${id_proyecto}`,
                  id_equipo: idEqRental,
                  patente: patRental,
                  equipo_modelo: modRental,
                  tipo_servicio: 'Arriendo Corrido RENTAL',
                  hora_salida: '00:00',
                  hora_llegada: '00:00',
                  hora_termino: '23:59',
                  hora_retorno: '23:59',
                  colacion_minutos: 0,
                  horas_reales: diasEdp,
                  horas_report: diasEdp,
                  tarifa_hora: diasEdp > 0 ? Math.round(montoEdp / diasEdp) : montoEdp,
                  subtotal: montoEdp,
                  numero_report: edpItem.numero_edp || `CORTE-${idxEdp + 1}`,
                  glosa_fila: `Arriendo Corrido ${fIniEdpStr} al ${fFinEdpStr} (${diasEdp} días)`,
                  es_arriendo_rental: true,
                  es_oculta: false,
                  vb_conciliado: true,
                  orden: jornadas.length + 1
                });
              });
              const sumFleteRental = sumFleteExistenteJornadas > 0 ? sumFleteExistenteJornadas : totalFleteEdps;
              const edicionLibreRental = its?.categorias_sin_costo?._edicion_libre_meta || null;
              if (!edicionLibreRental || edicionLibreRental.total_ingresos_facturables === undefined) {
                its.total_horas_report = edpsComerciales.reduce((a, e) => a + Number(e.dias_arriendo_cobrados || e.dias_liquidados || 0), 0);
                its.total_ingresos_horas = sumEqRental;
                its.total_ingresos_fletes = sumFleteRental;
                its.total_ingresos_facturables = sumEqRental + sumFleteRental;
                its.utilidad_bruta = its.total_ingresos_facturables - (its.total_costos_operacionales || 0);
                its.margen_porcentaje = its.total_ingresos_facturables > 0
                  ? Number(((its.utilidad_bruta / its.total_ingresos_facturables) * 100).toFixed(1))
                  : 0;
              }
            } else {
              const lineasConc = Array.isArray(liquidacion.lineas_conciliadas) ? liquidacion.lineas_conciliadas : [];
              lineasConc.forEach((lc, idxLc) => {
                const subLc = Math.round(Number(lc.subtotal_calculado || 0));
                if (subLc <= 0) return;
                const esTrasl = String(lc.unidad_mostrar || lc.unidad || '').toUpperCase().includes('TRASLADO') ||
                  String(lc.tipo || lc.categoria || '').toUpperCase().includes('TRASLADO');
                if (esTrasl && sumFleteExistenteJornadas > 0) return;
                jornadas.push({
                  id_jornada: null,
                  id_reporte_avance: null,
                  fecha: fIniPer,
                  fecha_inicio: fIniPer,
                  fecha_fin: fFinPer,
                  numero_ot: proyecto.codi_proyecto || `OT-${id_proyecto}`,
                  id_equipo: lc.equipo_asignado_id || idEqRental,
                  patente: esTrasl ? 'TRASLADO' : patRental,
                  equipo_modelo: lc.descripcion || lc.subcategoria || modRental,
                  tipo_servicio: esTrasl ? 'Traslado' : 'Arriendo Corrido RENTAL',
                  hora_salida: '00:00',
                  hora_llegada: '00:00',
                  hora_termino: '23:59',
                  hora_retorno: '23:59',
                  colacion_minutos: 0,
                  horas_reales: esTrasl ? 1 : diasPer,
                  horas_report: esTrasl ? 1 : diasPer,
                  tarifa_hora: Number(lc.valor_unitario_aplicado || subLc),
                  subtotal: subLc,
                  numero_report: esTrasl ? `TRASLADO-${idxLc + 1}` : `RENTAL-${diasPer}D`,
                  glosa_fila: esTrasl
                    ? (lc.descripcion || 'Traslado / Flete RENTAL')
                    : `Arriendo Corrido ${fIniPer} al ${fFinPer} (${lc.cantidad_mostrar || `${diasPer} días`})`,
                  es_arriendo_rental: !esTrasl,
                  es_oculta: false,
                  vb_conciliado: true,
                  orden: jornadas.length + 1
                });
              });
              const edicionLibreRental = its?.categorias_sin_costo?._edicion_libre_meta || null;
              if (!edicionLibreRental || edicionLibreRental.total_ingresos_facturables === undefined) {
                its.total_horas_report = diasPer;
                its.total_ingresos_horas = liquidacion.resumen_financiero.subtotal_equipos_neto;
                its.total_ingresos_fletes = liquidacion.resumen_financiero.subtotal_fletes_neto;
                its.total_ingresos_facturables = liquidacion.resumen_financiero.total_neto;
                its.utilidad_bruta = its.total_ingresos_facturables - (its.total_costos_operacionales || 0);
                its.margen_porcentaje = its.total_ingresos_facturables > 0
                  ? Number(((its.utilidad_bruta / its.total_ingresos_facturables) * 100).toFixed(1))
                  : 0;
              }
            }
          } else if (!esItsGuardadoEnBD) {
            its.total_horas_report = liquidacion.resumen_financiero.total_horas_facturables;
            its.total_ingresos_horas = liquidacion.resumen_financiero.subtotal_equipos_neto;
            its.total_ingresos_fletes = liquidacion.resumen_financiero.subtotal_fletes_neto;
            its.total_ingresos_facturables = liquidacion.resumen_financiero.total_neto;
            its.utilidad_bruta = its.total_ingresos_facturables - (its.total_costos_operacionales || 0);
            its.margen_porcentaje = its.total_ingresos_facturables > 0
              ? Number(((its.utilidad_bruta / its.total_ingresos_facturables) * 100).toFixed(1))
              : 0;
          }
        }
      } catch (errLiq) {
        console.warn('[ITS] Advertencia al calcular liquidación canónica:', errLiq.message);
      }

      // Hidratación dual de pensiones en tiempo de lectura (REQ-1207 / INV-PEN-01..05)
      const crmPensionesProyecto = proyecto.json_field?.crm_v1?.pensiones || proyecto.json_field?.crm_v1?.snapshot_comercial?.pensiones || {};
      let totPenGsp = 0;
      let totPenMandante = 0;
      let totPenEgreso = 0;
      const ocsPensionesSet = new Set();

      costos.pensiones = (costos.pensiones || []).map(pItem => {
        const desg = calcularDesgloseFilaPension(pItem, crmPensionesProyecto);
        pItem.monto_total_gsp = desg.monto_total_gsp;
        pItem.monto_total_cliente = desg.monto_total_cliente;
        pItem.monto_egreso_terreno = desg.monto_egreso_terreno;
        pItem.monto_total = desg.monto_total_gsp; // INV-PEN-01: Costo puro GSP

        totPenGsp += desg.monto_total_gsp;
        totPenMandante += desg.monto_total_cliente;
        totPenEgreso += desg.monto_egreso_terreno;
        const ocItem = (pItem.numero_oc || '').trim();
        if (ocItem) ocsPensionesSet.add(ocItem);
        return pItem;
      });

      const resumenPensiones = {
        total_gsp: totPenGsp,
        total_mandante_reembolsable: totPenMandante,
        total_egreso_terreno: totPenEgreso,
        ocs: Array.from(ocsPensionesSet).join(', ')
      };

      let flotaEquipos = [];
      try {
        const flotaRes = await pool.query(`
          SELECT id_equipo, patente, modelo, marca, tipo_equipo, estado
          FROM tequ_equipo
          WHERE patente IS NOT NULL AND TRIM(patente) <> ''
          ORDER BY patente ASC;
        `);
        flotaEquipos = flotaRes.rows || [];
      } catch (flotaErr) {
        console.warn('[ITS] Advertencia consultando flota tequ_equipo:', flotaErr.message);
      }

      return res.status(200).json({
        success: true,
        data: {
          proyecto,
          its,
          its_ciclos: itsCiclosList,
          jornadas,
          costos,
          crm_pensiones: crmPensionesProyecto,
          resumen_pensiones: resumenPensiones,
          flota_equipos: flotaEquipos,
          asignaciones: {
            equipos: equiposAsignados,
            personal: personalAsignado
          },
          modalidad: liquidacion?.modalidad || its.modalidad,
          resumen_financiero: liquidacion?.resumen_financiero || null,
          detalle_jornadas: liquidacion?.detalle_jornadas || [],
          detalle_traslados: liquidacion?.detalle_traslados || []
        }
      });
    } catch (error) {
      console.error('[ITS] Error al obtener contexto:', error);
      return res.status(500).json({ success: false, message: 'Error interno al consultar ITS', error: error.message });
    }
  },

  // 2. Guardar ITS en base de datos relacional (Transacción atómica)
  async guardarITS(req, res) {
    const client = await pool.connect();
    try {
      const { cabecera, jornadas, costos } = req.body;
      const id_proyecto = req.body.id_proyecto || cabecera?.id_proyecto;

      if (!id_proyecto || !cabecera) {
        return res.status(400).json({ success: false, message: 'id_proyecto y cabecera son obligatorios' });
      }

      await client.query('BEGIN');

      // 2.1 Upsert en tits_informe_termino (multi-ciclo REQ-1256)
      const cabeceraSinIdIts = !cabecera.id_its;
      let idIts = cabecera.id_its ? Number(cabecera.id_its) : null;
      if (!idIts) {
        const existCheck = await client.query(`
          SELECT id_its FROM tits_informe_termino 
          WHERE (id_proyecto = $1 AND UPPER(COALESCE(estado_its, 'BORRADOR')) IN ('BORRADOR', 'EN_CORRECCION'))
             OR (folio_its = $2 AND folio_its IS NOT NULL AND folio_its != '')
          ORDER BY id_its DESC LIMIT 1
        `, [id_proyecto, cabecera.folio_its || '']);
        if (existCheck.rows.length > 0) {
          idIts = existCheck.rows[0].id_its;
        }
      }
      const categoriasSinCostoObj = {
        ...(cabecera.categorias_sin_costo || {}),
        costos_guardados_usuario: true,
        snapshot_comercial_ssot: {
          es_valor_fijo: Boolean(cabecera.es_valor_fijo),
          valor_fijo_principal: Number(cabecera.valor_fijo_principal || 0),
          valor_adicionales_fijos: Number(cabecera.valor_adicionales_fijos || 0),
          valor_fijo_pactado: Number(cabecera.valor_fijo_pactado || 0),
          lineas_adicionales_fijas: Array.isArray(cabecera.lineas_adicionales_fijas) ? cabecera.lineas_adicionales_fijas : []
        }
      };
      // REQ-1202: Persistir payload de edición libre v1 (glosas, conductores y buckets)
      if (!categoriasSinCostoObj.edicion_libre_v1) categoriasSinCostoObj.edicion_libre_v1 = {};
      if (req.body.edicion_libre_v1 || cabecera.edicion_libre_v1) {
        Object.assign(categoriasSinCostoObj.edicion_libre_v1, req.body.edicion_libre_v1 || cabecera.edicion_libre_v1);
      }
      if (!categoriasSinCostoObj.edicion_libre_v1.glosas_filas) categoriasSinCostoObj.edicion_libre_v1.glosas_filas = {};
      if (!categoriasSinCostoObj.edicion_libre_v1.conductores) categoriasSinCostoObj.edicion_libre_v1.conductores = {};

      if (Array.isArray(jornadas)) {
        jornadas.forEach((j, idx) => {
          const oIdx = idx + 1;
          if (j.glosa_fila) {
            categoriasSinCostoObj.edicion_libre_v1.glosas_filas[oIdx] = j.glosa_fila;
            if (j.id_jornada) categoriasSinCostoObj.edicion_libre_v1.glosas_filas[j.id_jornada] = j.glosa_fila;
          }
          if (j.conductor_nombre) {
            categoriasSinCostoObj.edicion_libre_v1.conductores[oIdx] = j.conductor_nombre;
            if (j.id_jornada) categoriasSinCostoObj.edicion_libre_v1.conductores[j.id_jornada] = j.conductor_nombre;
            if (j.patente) categoriasSinCostoObj.edicion_libre_v1.conductores[j.patente] = j.conductor_nombre;
          }
        });
      }

      const modRaw = String(cabecera.modalidad_cierre || 'PARCIAL_MENSUAL').toUpperCase();
      const modalidadCierreNorm = ['PARCIAL', 'MENSUAL', 'PARCIAL_MENSUAL', 'DEFINITIVO'].includes(modRaw)
        ? modRaw
        : 'PARCIAL_MENSUAL';
      const periodoIniNorm = cabecera.periodo_inicio ? String(cabecera.periodo_inicio).slice(0, 10) : null;
      const periodoFinNorm = cabecera.periodo_fin ? String(cabecera.periodo_fin).slice(0, 10) : null;
      const esConsolidadoMensual = Boolean(cabecera.es_consolidado_mensual || modalidadCierreNorm === 'MENSUAL');

      if (idIts) {
        const curItsStateRes = await client.query(
          'SELECT estado_its FROM tits_informe_termino WHERE id_its = $1 FOR UPDATE',
          [idIts]
        );
        const curEstadoUpper = String(curItsStateRes.rows[0]?.estado_its || '').toUpperCase();
        if (['CONCLUIDO', 'APROBADO', 'RECIBIDO_CONTABILIDAD'].includes(curEstadoUpper)) {
          await client.query('ROLLBACK');
          return res.status(409).json({
            success: false,
            code: 'ITS_CONCLUIDO_INMUTABLE',
            message: 'El ITS se encuentra cerrado con sus 3 firmas FES. Para modificarlo, un Administrador debe ejecutar primero la Reversión Controlada FES.'
          });
        }

        // Candado anti-vaciado (REQ-1266): impedir sobrescritura con estado inicial vacío
        const prevCountsRes = await client.query(`
          SELECT
            (SELECT COUNT(*)::int FROM tits_jornada_detalle WHERE id_its = $1) AS prev_jor,
            (SELECT COUNT(*)::int FROM tits_costo_operacional WHERE id_its = $1) AS prev_cos
        `, [idIts]);
        const prevJor = Number(prevCountsRes.rows[0]?.prev_jor || 0);
        const prevCos = Number(prevCountsRes.rows[0]?.prev_cos || 0);
        const incomingJor = Array.isArray(jornadas) ? jornadas.length : 0;
        const incomingCos = costos && typeof costos === 'object'
          ? Object.values(costos).reduce((acc, arr) => acc + (Array.isArray(arr) ? arr.length : 0), 0)
          : 0;
        const confirmarVaciado = req.body?.confirmar_vaciado === true;
        if (!confirmarVaciado && ((cabeceraSinIdIts && (prevJor > 0 || prevCos > 0)) || ((prevJor > 1 || prevCos > 0) && incomingJor === 0 && incomingCos === 0))) {
          await client.query('ROLLBACK');
          return res.status(409).json({
            success: false,
            code: 'GUARDADO_VACIO_BLOQUEADO',
            message: 'Se bloqueó un guardado en blanco sobre un ITS con datos previos. Recargue el ITS antes de guardar.'
          });
        }

        await client.query('SAVEPOINT sp_upd_its_meta');
        try {
          await client.query(`
            UPDATE tits_informe_termino SET
              tipo_contexto = $1,
              horas_minimas_pactadas = $2,
              valor_hora_pactado = $3,
              valor_flete_pactado = $4,
              total_horas_report = $5,
              total_ingresos_horas = $6,
              total_ingresos_fletes = $7,
              total_ingresos_facturables = $8,
              total_costos_operacionales = $9,
              utilidad_bruta = $10,
              margen_porcentaje = $11,
              plantilla_tipo = $12,
              observaciones = $13,
              categorias_sin_costo = $14,
              modalidad_cierre = $15,
              periodo_inicio = $16::date,
              periodo_fin = $17::date,
              es_consolidado_mensual = $18,
              fecha_actualizacion = CURRENT_TIMESTAMP
            WHERE id_its = $19;
          `, [
            cabecera.tipo_contexto || 'URBANO',
            cabecera.horas_minimas_pactadas || 0,
            cabecera.valor_hora_pactado || 0,
            cabecera.valor_flete_pactado || 0,
            cabecera.total_horas_report || 0,
            cabecera.total_ingresos_horas || 0,
            cabecera.total_ingresos_fletes || 0,
            cabecera.total_ingresos_facturables || 0,
            cabecera.total_costos_operacionales || 0,
            cabecera.utilidad_bruta || 0,
            cabecera.margen_porcentaje || 0,
            cabecera.plantilla_tipo || 'URBANO',
            cabecera.observaciones || '',
            JSON.stringify(categoriasSinCostoObj),
            modalidadCierreNorm,
            periodoIniNorm,
            periodoFinNorm,
            esConsolidadoMensual,
            idIts
          ]);
          await client.query('RELEASE SAVEPOINT sp_upd_its_meta');
        } catch (eMeta) {
          await client.query('ROLLBACK TO SAVEPOINT sp_upd_its_meta');
          await client.query(`
            UPDATE tits_informe_termino SET
              tipo_contexto = $1, horas_minimas_pactadas = $2, valor_hora_pactado = $3, valor_flete_pactado = $4,
              total_horas_report = $5, total_ingresos_horas = $6, total_ingresos_fletes = $7,
              total_ingresos_facturables = $8, total_costos_operacionales = $9, utilidad_bruta = $10,
              margen_porcentaje = $11, plantilla_tipo = $12, observaciones = $13, categorias_sin_costo = $14,
              fecha_actualizacion = CURRENT_TIMESTAMP
            WHERE id_its = $15;
          `, [
            cabecera.tipo_contexto || 'URBANO', cabecera.horas_minimas_pactadas || 0, cabecera.valor_hora_pactado || 0,
            cabecera.valor_flete_pactado || 0, cabecera.total_horas_report || 0, cabecera.total_ingresos_horas || 0,
            cabecera.total_ingresos_fletes || 0, cabecera.total_ingresos_facturables || 0, cabecera.total_costos_operacionales || 0,
            cabecera.utilidad_bruta || 0, cabecera.margen_porcentaje || 0, cabecera.plantilla_tipo || 'URBANO',
            cabecera.observaciones || '', JSON.stringify(categoriasSinCostoObj), idIts
          ]);
        }
      } else {
        const insRes = await client.query(`
          INSERT INTO tits_informe_termino (
            id_proyecto, folio_its, version, tipo_contexto,
            horas_minimas_pactadas, valor_hora_pactado, valor_flete_pactado,
            total_horas_report, total_ingresos_horas, total_ingresos_fletes,
            total_ingresos_facturables, total_costos_operacionales,
            utilidad_bruta, margen_porcentaje, plantilla_tipo, observaciones, categorias_sin_costo, estado_its
          ) VALUES (
            $1, $2, 1, $3,
            $4, $5, $6,
            $7, $8, $9,
            $10, $11,
            $12, $13, $14, $15, $16, 'BORRADOR'
          )
          RETURNING id_its;
        `, [
          id_proyecto,
          cabecera.folio_its || `ITS-${id_proyecto}-001`,
          cabecera.tipo_contexto || 'URBANO',
          cabecera.horas_minimas_pactadas || 0,
          cabecera.valor_hora_pactado || 0,
          cabecera.valor_flete_pactado || 0,
          cabecera.total_horas_report || 0,
          cabecera.total_ingresos_horas || 0,
          cabecera.total_ingresos_fletes || 0,
          cabecera.total_ingresos_facturables || 0,
          cabecera.total_costos_operacionales || 0,
          cabecera.utilidad_bruta || 0,
          cabecera.margen_porcentaje || 0,
          cabecera.plantilla_tipo || 'URBANO',
          cabecera.observaciones || '',
          JSON.stringify(categoriasSinCostoObj)
        ]);
        idIts = insRes.rows[0].id_its;
      }

      // 2.2 Sincronizar Jornadas (Delete + Insert para idempotencia limpia)
      await client.query('DELETE FROM tits_jornada_detalle WHERE id_its = $1', [idIts]);

      if (Array.isArray(jornadas) && jornadas.length > 0) {
        const proyCodRes = await client.query(`SELECT codi_proyecto FROM tpry_proyecto WHERE id_proyecto = $1;`, [id_proyecto]);
        const codiProyGuardar = proyCodRes.rows[0]?.codi_proyecto || `OT-${id_proyecto}`;
        const repDiaRes = await client.query(
          `SELECT id_reporte_avance, dia_correlativo FROM tedp_reporte_avance WHERE id_proyecto = $1;`,
          [id_proyecto]
        );
        const repDiaMap = new Map((repDiaRes.rows || []).map(r => [Number(r.id_reporte_avance), r.dia_correlativo]));

        if (!categoriasSinCostoObj.edicion_libre_v1) categoriasSinCostoObj.edicion_libre_v1 = {};
        if (!categoriasSinCostoObj.edicion_libre_v1.glosas_filas) categoriasSinCostoObj.edicion_libre_v1.glosas_filas = {};
        if (!categoriasSinCostoObj.edicion_libre_v1.conductores) categoriasSinCostoObj.edicion_libre_v1.conductores = {};
        let oIdx = 1;
        for (const j of jornadas) {
          if (j.glosa_fila) {
            categoriasSinCostoObj.edicion_libre_v1.glosas_filas[oIdx] = j.glosa_fila;
            if (j.id_jornada) {
              categoriasSinCostoObj.edicion_libre_v1.glosas_filas[j.id_jornada] = j.glosa_fila;
            }
          }
          if (j.conductor_nombre) {
            categoriasSinCostoObj.edicion_libre_v1.conductores[oIdx] = j.conductor_nombre;
            if (j.id_jornada) {
              categoriasSinCostoObj.edicion_libre_v1.conductores[j.id_jornada] = j.conductor_nombre;
            }
            if (j.patente) {
              categoriasSinCostoObj.edicion_libre_v1.conductores[j.patente] = j.conductor_nombre;
            }
          }
          const tarifa = parseFloat(j.tarifa_hora !== undefined && j.tarifa_hora !== null ? j.tarifa_hora : (cabecera.valor_hora_pactado || 0));
          const subtotal = parseFloat(j.subtotal !== undefined && j.subtotal !== null ? j.subtotal : ((j.horas_report || 0) * tarifa));
          let tipoServicioFila = String(j.tipo_servicio || 'Hora').trim();
          const tsUpper = tipoServicioFila.toUpperCase();
          if (tsUpper.includes('RENTAL') || tsUpper.includes('ARRIENDO CORRIDO')) {
            tipoServicioFila = 'Arriendo Corrido RENTAL';
          } else if (tsUpper.includes('FIJO') && !tsUpper.includes('FLETE')) {
            tipoServicioFila = tsUpper.includes('DIARIO') ? 'Valor Fijo Diario' : (tsUpper.includes('MENSUAL') ? 'Valor Fijo Mensual' : 'Valor Fijo');
          } else if (tsUpper.includes('VIAJE') || tsUpper.includes('PING')) {
            tipoServicioFila = 'Registro de Viaje';
          } else if (tsUpper.includes('VISITA')) {
            tipoServicioFila = 'Visita Terreno';
          } else if (tsUpper.includes('MENSUAL')) {
            tipoServicioFila = 'Mensual';
          } else if (tsUpper.includes('INTERNO')) {
            tipoServicioFila = 'Interno';
          } else if (tsUpper.includes('FLETE') || tsUpper.includes('TRASLADO')) {
            if (tsUpper.includes('SOLO IDA') || tsUpper.includes('SOLO_IDA')) {
              tipoServicioFila = 'Flete Solo Ida';
            } else if (tsUpper.includes('SOLO RETORNO') || tsUpper.includes('SOLO_RETORNO') || tsUpper.includes('SOLO VUELTA')) {
              tipoServicioFila = 'Flete Solo Retorno';
            } else if (tsUpper.includes('RETORNO') || tsUpper.includes('VUELTA') || tsUpper.includes('IDA/VUELTA') || tsUpper.includes('IDA Y VUELTA')) {
              tipoServicioFila = 'Flete Ida y Retorno';
            } else {
              tipoServicioFila = 'Traslado';
            }
          } else if (!['Hora', 'Mensual', 'Fijo', 'Valor Fijo', 'Valor Fijo Diario', 'Valor Fijo Mensual', 'Valor Fijo / Jornada', 'Arriendo Corrido RENTAL', 'Registro de Viaje', 'Traslado', 'Flete Ida y Retorno', 'Flete Solo Ida', 'Flete Solo Retorno', 'Visita Terreno', 'Interno'].includes(tipoServicioFila)) {
            tipoServicioFila = 'Hora';
          }
          const diaCorrGuardar = j.dia_correlativo || (j.id_reporte_avance ? repDiaMap.get(Number(j.id_reporte_avance)) : null);
          const numRepGuardar = normalizarFolioReportCanonico({
            numero_report: j.numero_report,
            codi_proyecto: codiProyGuardar,
            id_proyecto,
            dia_correlativo: diaCorrGuardar,
            id_reporte_avance: j.id_reporte_avance,
            tipo_servicio: tipoServicioFila,
            orden: j.orden || oIdx,
            idx: oIdx - 1
          });
          await client.query(`
            INSERT INTO tits_jornada_detalle (
              id_its, id_reporte_avance, fecha, numero_ot, id_equipo, patente,
              tipo_servicio, hora_salida, hora_llegada, hora_termino, hora_retorno,
              colacion_minutos, horas_reales, horas_report, tarifa_hora, subtotal, numero_report,
              es_oculta, vb_conciliado, orden
            ) VALUES (
              $1, $2, $3, $4, $5, $6,
              $7, $8, $9, $10, $11,
              $12, $13, $14, $15, $16, $17,
              $18, $19, $20
            );
          `, [
            idIts,
            j.id_reporte_avance || null,
            j.fecha,
            j.numero_ot || codiProyGuardar || `OT-${id_proyecto}`,
            j.id_equipo || null,
            j.patente || 'S/P',
            tipoServicioFila,
            j.hora_salida || null,
            j.hora_llegada || null,
            j.hora_termino || null,
            j.hora_retorno || null,
            (j.colacion_minutos !== null && j.colacion_minutos !== undefined ? Number(j.colacion_minutos) : 0),
            j.horas_reales || 0,
            j.horas_report || 0,
            tarifa,
            subtotal,
            numRepGuardar || null,
            j.es_oculta === true,
            j.vb_conciliado === true,
            oIdx++
          ]);
        }
      }

      // 2.3 Sincronizar Costos Operacionales en las 9 categorías oficiales
      await client.query('DELETE FROM tits_costo_operacional WHERE id_its = $1', [idIts]);

      // Consultar condiciones comerciales CRM para auditoría dual de pensiones (REQ-1207 / INV-PEN-01..05)
      const proySnapRes = await client.query('SELECT json_field FROM tpry_proyecto WHERE id_proyecto = $1', [id_proyecto]);
      const jfProy = proySnapRes.rows[0]?.json_field || {};
      const crmPensionesGuardar = jfProy.crm_v1?.pensiones || jfProy.crm_v1?.snapshot_comercial?.pensiones || {};

      if (costos && typeof costos === 'object') {
        const catMapping = [
          { key: 'alimentacion', dbCat: 'ALIMENTACION', calc: 'MONTO_DIRECTO' },
          { key: 'peajes', dbCat: 'PEAJES', calc: 'MONTO_DIRECTO' },
          { key: 'pensiones', dbCat: 'PENSIONES', calc: 'DESGLOSE_PENSION' },
          { key: 'personal_externo', dbCat: 'PERSONAL_EXTERNO', calc: 'MONTO_DIRECTO' },
          { key: 'feriados', dbCat: 'FERIADOS', calc: 'MONTO_DIRECTO' },
          { key: 'subcontratacion_flete', dbCat: 'SUBCONTRATO_FLETE', calc: 'MONTO_DIRECTO' },
          { key: 'gastos_extraordinarios', dbCat: 'GASTOS_EXTRA', calc: 'MONTO_DIRECTO' },
          { key: 'costo_hora_operador', dbCat: 'COSTO_HORA_OPERADOR', calc: 'HORA_OPERADOR' },
          { key: 'combustible', dbCat: 'COMBUSTIBLE', calc: 'MONTO_DIRECTO' },
          { key: 'movilizacion', dbCat: 'MOVILIZACION', calc: 'MONTO_DIRECTO' }
        ];

        for (const map of catMapping) {
          const items = costos[map.key] || [];
          if (Array.isArray(items)) {
            for (const item of items) {
              let montoTot = parseFloat(item.monto_total || item.monto || item.total || 0);
              let conceptoFinal = item.concepto_detalle || item.detalle || item.concepto || item.glosa || item.descripcion || 'Gasto operacional';

              // Para pensiones, costo_hora_operador y alimentacion, persistir desglose diario y trazabilidad de auditoría
              if (map.key === 'pensiones') {
                const desgPen = calcularDesgloseFilaPension(item, crmPensionesGuardar);
                montoTot = desgPen.monto_total_gsp; // INV-PEN-01: Costo imputable a GSP
                conceptoFinal = (item.concepto_detalle || item.concepto || item.detalle || 'Gasto operacional').replace(/\s*<!--AUDIT:.*?-->/g, '').trim();
                const auditPayloadPension = {
                  monto_total_gsp: desgPen.monto_total_gsp,
                  monto_total_cliente: desgPen.monto_total_cliente,
                  monto_egreso_terreno: desgPen.monto_egreso_terreno
                };
                conceptoFinal += ` <!--AUDIT:${JSON.stringify(auditPayloadPension)}-->`;
              } else if (map.key === 'costo_hora_operador' || map.key === 'alimentacion') {
                const precio = parseFloat(item.precio_unitario || item.valor_hora || item.monto_total || item.monto || 0);
                const sugerida = parseFloat(item.tarifa_sugerida || 0);
                const fueModificada = item.tarifa_modificada === true || (sugerida > 0 && Math.abs(precio - sugerida) > 0.01);

                conceptoFinal = (item.concepto_detalle || item.condicion_label || item.concepto || item.detalle || (map.key === 'alimentacion' ? 'Viático Alimentación' : 'Gasto operacional')).replace(/\s*<!--AUDIT:.*?-->/g, '').trim();

                const auditPayload = {
                  rol_personal: item.rol_personal || 'Operador',
                  tramo_operador: item.tramo_operador || null,
                  tarifa_no_aplica: item.tarifa_no_aplica === true,
                  categoria_tarifa: item.categoria_tarifa || null,
                  hora_salida: item.hora_salida || null,
                  hora_llegada: item.hora_llegada || null,
                  hora_termino: item.hora_termino || null,
                  hora_retorno: item.hora_retorno || null,
                  colacion_minutos: item.colacion_minutos ?? null,
                  colacion_horas: item.colacion_horas ?? null,
                  horas_reales_equipo: item.horas_reales_equipo ?? null,
                  horas_standby_gsp: item.horas_standby_gsp ?? 0,
                  horas_standby_cliente: item.horas_standby_cliente ?? 0,
                  horas_faena_pagar: item.horas_faena_pagar ?? null,
                  horas_flete_pagar: item.horas_flete_pagar ?? 0,
                  condicion_dia: item.condicion_dia || null,
                  condicion_label: item.condicion_label || conceptoFinal,
                  concepto_editado: true,
                  desde: item.desde || null,
                  hasta: item.hasta || null,
                  horas_efectivas: item.horas_efectivas ?? null,
                  horas_redondeadas: item.horas_redondeadas ?? null,
                  aplica_viatico: item.aplica_viatico,
                  vb_validado: item.vb_validado === true,
                  tarifa_sugerida: sugerida || precio,
                  tarifa_modificada: fueModificada,
                  modificado_por: fueModificada ? (item.modificado_por || 'Control de Gestión') : null
                };
                conceptoFinal += ` <!--AUDIT:${JSON.stringify(auditPayload)}-->`;
              } else if (map.key === 'movilizacion') {
                const tipoMov = (item.tipo_movilizacion || item.concepto_detalle || item.concepto || 'UBER / TAXI').replace(/\s*<!--AUDIT:.*?-->/g, '').trim();
                const rutaDet = (item.ruta_detalle || item.glosa || item.detalle || '').trim();
                conceptoFinal = (rutaDet && !tipoMov.includes(rutaDet)) ? `${tipoMov} — ${rutaDet}` : (tipoMov || rutaDet || 'Movilización');

                const auditPayloadMovil = {
                  tipo_movilizacion: tipoMov,
                  ruta_detalle: rutaDet
                };
                conceptoFinal += ` <!--AUDIT:${JSON.stringify(auditPayloadMovil)}-->`;
              }

              await client.query(`
                INSERT INTO tits_costo_operacional (
                  id_its, categoria, fecha, id_personal, nombre_personal,
                  id_equipo, patente, numero_oc, concepto_detalle,
                  tipo_calculo, cantidad_unidades, precio_unitario, monto_total,
                  monto_desayuno, monto_almuerzo, monto_cena, monto_alojamiento, monto_traslado,
                  id_archivo_comprobante, tipo_estanque, archivo_comprobante_url
                ) VALUES (
                  $1, $2, $3, $4, $5,
                  $6, $7, $8, $9,
                  $10, $11, $12, $13,
                  $14, $15, $16, $17, $18,
                  $19, $20, $21
                );
              `, [
                idIts,
                map.dbCat,
                item.fecha || new Date(),
                item.id_personal || null,
                item.nombre_personal || item.personal || '',
                item.id_equipo || null,
                item.patente || null,
                item.numero_oc || item.numero_comprobante || null,
                conceptoFinal,
                map.calc,
                item.cantidad_unidades || item.horas_report || item.litros || 1,
                item.precio_unitario || item.valor_hora || 0,
                montoTot,
                item.monto_desayuno || 0,
                item.monto_almuerzo || 0,
                item.monto_cena || 0,
                item.monto_alojamiento || 0,
                item.monto_traslado || 0,
                item.id_archivo_comprobante || null,
                item.tipo_estanque || (map.dbCat === 'COMBUSTIBLE' ? 'PRINCIPAL_CHASIS' : null),
                item.archivo_comprobante_url || item.url_comprobante || item.foto_voucher || null
              ]);
            }
          }
        }
      }

      // Recalcular y consolidar total_costos_operacionales puro GSP en tits_informe_termino (INV-PEN-01)
      const sumCostosRes = await client.query(`
        SELECT COALESCE(SUM(monto_total), 0) AS total_costos
        FROM tits_costo_operacional
        WHERE id_its = $1;
      `, [idIts]);
      const totCostosCalculado = Math.round(Number(sumCostosRes.rows[0]?.total_costos || 0));
      const totIngresos = Number(cabecera.total_ingresos_facturables || 0);
      const utBruta = totIngresos - totCostosCalculado;
      const mgPct = totIngresos > 0 ? Number(((utBruta / totIngresos) * 100).toFixed(2)) : 0;

      await client.query(`
        UPDATE tits_informe_termino
        SET total_costos_operacionales = $1,
            utilidad_bruta = $2,
            margen_porcentaje = $3
        WHERE id_its = $4;
      `, [totCostosCalculado, utBruta, mgPct, idIts]);

      await client.query('COMMIT');

      return res.status(200).json({
        success: true,
        message: 'ITS guardado exitosamente en base de datos relacional',
        id_its: idIts,
        folio_its: cabecera.folio_its
      });
    } catch (error) {
      await client.query('ROLLBACK');
      console.error('[ITS] Error al guardar transaccionalmente:', error);
      return res.status(500).json({ success: false, message: 'Error interno al guardar ITS', error: error.message });
    } finally {
      client.release();
    }
  },

  // 3. Previsualización en vivo o descarga del PDF ITS
  async getPreviewPdf(req, res) {
    try {
      const { id_proyecto } = req.params;
      if (!id_proyecto) {
        return res.status(400).json({ success: false, message: 'id_proyecto es requerido' });
      }

      let itsData = null;
      const mockRes = {
        statusCode: 200,
        status(c) { this.statusCode = c; return this; },
        json(data) { itsData = data; return this; }
      };
      await itsController.getITS({ params: { id_proyecto }, query: req.query || {} }, mockRes);

      if (!itsData || !itsData.success) {
        return res.status(404).json({ success: false, message: 'No se encontraron datos para generar PDF de ITS' });
      }

      const { proyecto, its, jornadas, costos } = itsData.data;

      // Cargar firmas FES si existe flujo
      let firmas = { paso1: null, paso2: null, paso3: null };
      if (its?.id_flow) {
        const sigRes = await pool.query(`
          SELECT 
            st.flow_tmpl_step_orden,
            st.estado AS estado_paso,
            st.flow_step_obs,
            st.fecha_event AS fecha_creacion,
            u.id_user,
            COALESCE(u.name_frst || ' ' || u.apellido_pat, 'Usuario') AS nombre_usuario,
            u.rut,
            r.name_rol AS rol_nom,
            f.id_fes,
            f.codigo_validacion,
            f.fecha_firma,
            f.aprueba_rechaza
          FROM tflw_flow_steps st
          LEFT JOIN tfes_signatures f ON st.id_fes = f.id_fes
          LEFT JOIN tsec_users u ON COALESCE(f.id_user, st.id_user) = u.id_user
          LEFT JOIN tsec_roles r ON st.id_rol = r.id_rol
          WHERE st.id_flow = $1
          ORDER BY st.flow_tmpl_step_orden ASC;
        `, [its.id_flow]);

        sigRes.rows.forEach(r => {
          if (r.flow_tmpl_step_orden === 1) firmas.paso1 = r;
          else if (r.flow_tmpl_step_orden === 2) firmas.paso2 = r;
          else if (r.flow_tmpl_step_orden === 3) firmas.paso3 = r;
        });
      }

      // Cargar trazabilidad histórica completa de firmas, aprobaciones y rechazos FES
      try {
        const histFesRes = await pool.query(`
          SELECT 
            f.id_fes,
            f.aprueba_rechaza,
            f.observaciones,
            f.fecha_firma,
            f.codigo_validacion,
            COALESCE(u.name_frst || ' ' || u.apellido_pat, 'Usuario') AS nombre_usuario,
            CASE WHEN f.aprueba_rechaza = 'REVERSA' THEN 'Administrador' ELSE COALESCE(r.name_rol, 'Operaciones') END AS rol_nom,
            m.motivo_rechazo
          FROM tfes_signatures f
          LEFT JOIN tsec_users u ON f.id_user = u.id_user
          LEFT JOIN tflw_flow_steps st ON f.id_flow_stp = st.id_flow_stp
          LEFT JOIN tsec_roles r ON st.id_rol = r.id_rol
          LEFT JOIN tflw_motivo_rechazo m ON f.id_motivo_rechazo = m.id_motivo_rechazo
          WHERE f.id_flow = $1
          ORDER BY f.id_fes ASC;
        `, [its?.id_flow || 0]);

        firmas.historialEventos = histFesRes.rows;
      } catch (e) {
        console.warn('[ITS] Error cargando historial tfes_signatures:', e.message);
        firmas.historialEventos = [];
      }

      const pdfBuf = await itsPdfService.generarPdfITS({
        its,
        proyecto,
        jornadas,
        costos,
        crm_pensiones: itsData.data?.crm_pensiones || proyecto.json_field?.crm_v1?.pensiones || proyecto.json_field?.crm_v1?.snapshot_comercial?.pensiones || {},
        resumen_pensiones: itsData.data?.resumen_pensiones || null,
        firmas,
        asignaciones: itsData.data?.asignaciones || {},
        validacionUrl: `${process.env.APP_BASE_URL || 'https://servidor.leanglobal.cl'}/${(process.env.APP_ENV === 'prod') ? 'lg-gsp-prod' : 'lg-gsp-dev'}/validador-doc`
      });

      const buffer = Buffer.isBuffer(pdfBuf) ? pdfBuf : Buffer.from(pdfBuf);

      if (req.query.format === 'base64') {
        return res.status(200).json({
          success: true,
          pdfBase64: `data:application/pdf;base64,${buffer.toString('base64')}`
        });
      }

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Length', buffer.length);
      res.setHeader('Content-Disposition', `inline; filename="${its?.folio_its || 'ITS'}.pdf"`);
      return res.end(buffer);
    } catch (error) {
      console.error('[ITS] Error generando preview PDF:', error);
      return res.status(500).json({ success: false, message: 'Error interno generando PDF', error: error.message });
    }
  },

  // 3.1 Compilación de PDF de ITS en servidor con wkhtmltopdf (Estándar Canónico de Cotizaciones)
  async compilarPdfHtml(req, res) {
    try {
      const {
        htmlContent,
        folio = 'ITS-0209',
        numero_cotizacion = 'SN',
        modulo = 'ITS-TRANSICION',
        tenant_code = 'GSP',
        app_env = 'dev'
      } = req.body;

      if (!htmlContent) {
        return res.status(400).json({ success: false, message: 'htmlContent es requerido' });
      }

      const { buildStoragePath, STORAGE_ROOT } = require('../config/storageConfig');
      const archivoModel = require('../models/archivoModel');
      const { exec } = require('child_process');
      const { v4: uuidv4 } = require('uuid');
      const fs = require('fs');
      const path = require('path');

      const path_relativo = buildStoragePath(tenant_code, modulo, app_env);
      const targetDir = path.join(STORAGE_ROOT, path_relativo);
      if (!fs.existsSync(targetDir)) {
        fs.mkdirSync(targetDir, { recursive: true });
      }

      const uuid = uuidv4();
      const fileName = `${uuid}.pdf`;
      const filepath = path.join(targetDir, fileName);
      const tempHtmlPath = path.join(targetDir, `${uuid}_temp.html`);
      fs.writeFileSync(tempHtmlPath, htmlContent, 'utf8');

      await new Promise((resolve, reject) => {
        const cmd = `xvfb-run --server-args="-screen 0 794x1123x24" wkhtmltopdf --enable-local-file-access --load-error-handling ignore --load-media-error-handling ignore --page-size A4 --orientation Portrait --margin-top 8mm --margin-bottom 8mm --margin-left 8mm --margin-right 8mm "${tempHtmlPath}" "${filepath}"`;
        exec(cmd, (error, stdout, stderr) => {
          try {
            if (fs.existsSync(tempHtmlPath)) fs.unlinkSync(tempHtmlPath);
          } catch (e) {}

          if (error && !fs.existsSync(filepath)) {
            console.error('[ITS wkhtmltopdf] Error:', error, stderr);
            return reject(new Error('Fallo al compilar con wkhtmltopdf: ' + error.message));
          }
          resolve();
        });
      });

      const archivoM = new archivoModel();
      const doc = await archivoM.insertarTfmgFile(
        'ITS-TRANSICION',
        'application/pdf',
        `${folio}_COT_${numero_cotizacion}.pdf`,
        fileName,
        path_relativo,
        req.body.id_user || null,
        'EMITIDO'
      );

      return res.status(200).json({
        success: true,
        data: {
          id_doc: doc.id_doc,
          path_relativo: doc.path_doc,
          name_doc_interno: doc.name_doc_interno,
          name_doc_orig: doc.name_doc_orig,
          url_view: `/api/v1/storage/view/${doc.id_doc}`
        }
      });
    } catch (err) {
      console.error('[ITS compilarPdfHtml] Error:', err);
      return res.status(500).json({ success: false, message: err.message });
    }
  },

  // 3.2 Listar historial de ITS Transición (Bandeja unificada persistente)
  async listarItsTransicion(req, res) {
    try {
      const result = await pool.query(`
        SELECT 
          th.id_transicion,
          th.folio_its,
          th.numero_cotizacion,
          th.version,
          th.cliente_nombre,
          th.cliente_rut,
          th.empresa_facturacion,
          th.ejecutivo_comercial,
          th.ciudad_obra,
          TO_CHAR(th.fecha_inicio, 'YYYY-MM-DD') AS fecha_inicio,
          TO_CHAR(th.fecha_termino, 'YYYY-MM-DD') AS fecha_termino,
          th.total_venta,
          th.total_costos,
          th.utilidad_bruta,
          th.margen,
          th.estado,
          th.id_doc,
          th.data_json,
          th.fecha_guardado,
          th.fecha_actualizacion,
          th.firmas_fes,
          th.historial_observaciones,
          th.id_usuario_elaborador,
          th.id_usuario_verificador,
          th.id_usuario_aprobador,
          COALESCE(TRIM(u_elab.name_frst || ' ' || COALESCE(u_elab.apellido_pat, '')), th.data_json->>'nombre_elaborador', 'Operaciones') AS nombre_elaborador,
          COALESCE(TRIM(u_verif.name_frst || ' ' || COALESCE(u_verif.apellido_pat, '')), th.data_json->>'nombre_verificador') AS nombre_verificador,
          COALESCE(TRIM(u_aprob.name_frst || ' ' || COALESCE(u_aprob.apellido_pat, '')), th.data_json->>'nombre_aprobador') AS nombre_aprobador,
          f.name_doc_orig,
          f.name_doc_interno,
          f.path_doc,
          CASE 
            WHEN th.id_doc IS NOT NULL THEN ('/api/v1/storage/view/' || th.id_doc) 
            ELSE NULL 
          END AS url_view
        FROM tits_transicion_historial th
        LEFT JOIN tsec_users u_elab ON th.id_usuario_elaborador = u_elab.id_user
        LEFT JOIN tsec_users u_verif ON th.id_usuario_verificador = u_verif.id_user
        LEFT JOIN tsec_users u_aprob ON th.id_usuario_aprobador = u_aprob.id_user
        LEFT JOIN tfmg_file f ON th.id_doc = f.id_doc
        ORDER BY th.fecha_actualizacion DESC, th.id_transicion DESC;
      `);

      return res.status(200).json({
        success: true,
        data: result.rows
      });
    } catch (err) {
      console.error('[ITS listarItsTransicion] Error:', err);
      return res.status(500).json({ success: false, message: 'Error al listar historial de ITS transición', error: err.message });
    }
  },

  // 3.3 Guardar o actualizar registro de ITS Transición (Borrador, Emitido, Aprobado)
  async guardarItsTransicion(req, res) {
    try {
      const {
        folio_its,
        numero_cotizacion,
        version = 1,
        cliente_nombre,
        cliente_rut,
        empresa_facturacion,
        ejecutivo_comercial,
        ciudad_obra,
        fecha_inicio,
        fecha_termino,
        total_venta = 0,
        total_costos = 0,
        utilidad_bruta = 0,
        margen = 0,
        estado = 'BORRADOR',
        id_doc = null,
        data_json = {},
        firmas_fes = null,
        historial_observaciones = null,
        id_usuario_elaborador = null,
        id_usuario_verificador = null,
        id_usuario_aprobador = null
      } = req.body;

      // Preservar nombre legible del elaborador en data_json para trazabilidad inmediata
      if (req.body.nombre_elaborador && data_json) {
        data_json.nombre_elaborador = req.body.nombre_elaborador;
      }

      if (!folio_its || !numero_cotizacion) {
        return res.status(400).json({ success: false, message: 'folio_its y numero_cotizacion son obligatorios' });
      }

      // Sanitizar y validar existencia de id_doc en tfmg_file para prevenir violación de FK (23503)
      let validIdDoc = null;
      if (id_doc && estado !== 'BORRADOR') {
        const docCheck = await pool.query('SELECT id_doc FROM tfmg_file WHERE id_doc = $1', [parseInt(id_doc)]);
        if (docCheck.rows.length > 0) {
          validIdDoc = parseInt(id_doc);
        } else {
          console.warn(`[ITS guardarItsTransicion] id_doc (${id_doc}) no existe en tfmg_file. Se asigna null.`);
        }
      }

      const upsertQuery = `
        INSERT INTO tits_transicion_historial (
          folio_its,
          numero_cotizacion,
          version,
          cliente_nombre,
          cliente_rut,
          empresa_facturacion,
          ejecutivo_comercial,
          ciudad_obra,
          fecha_inicio,
          fecha_termino,
          total_venta,
          total_costos,
          utilidad_bruta,
          margen,
          estado,
          id_doc,
          data_json,
          firmas_fes,
          historial_observaciones,
          id_usuario_elaborador,
          id_usuario_verificador,
          id_usuario_aprobador,
          fecha_actualizacion
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8,
          $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, CURRENT_TIMESTAMP
        )
        ON CONFLICT (folio_its, version) DO UPDATE SET
          numero_cotizacion = EXCLUDED.numero_cotizacion,
          cliente_nombre = EXCLUDED.cliente_nombre,
          cliente_rut = EXCLUDED.cliente_rut,
          empresa_facturacion = EXCLUDED.empresa_facturacion,
          ejecutivo_comercial = EXCLUDED.ejecutivo_comercial,
          ciudad_obra = EXCLUDED.ciudad_obra,
          fecha_inicio = EXCLUDED.fecha_inicio,
          fecha_termino = EXCLUDED.fecha_termino,
          total_venta = EXCLUDED.total_venta,
          total_costos = EXCLUDED.total_costos,
          utilidad_bruta = EXCLUDED.utilidad_bruta,
          margen = EXCLUDED.margen,
          estado = EXCLUDED.estado,
          id_doc = COALESCE(EXCLUDED.id_doc, tits_transicion_historial.id_doc),
          data_json = EXCLUDED.data_json,
          firmas_fes = COALESCE(EXCLUDED.firmas_fes, tits_transicion_historial.firmas_fes),
          historial_observaciones = COALESCE(EXCLUDED.historial_observaciones, tits_transicion_historial.historial_observaciones),
          id_usuario_elaborador = COALESCE(EXCLUDED.id_usuario_elaborador, tits_transicion_historial.id_usuario_elaborador),
          id_usuario_verificador = COALESCE(EXCLUDED.id_usuario_verificador, tits_transicion_historial.id_usuario_verificador),
          id_usuario_aprobador = COALESCE(EXCLUDED.id_usuario_aprobador, tits_transicion_historial.id_usuario_aprobador),
          fecha_actualizacion = CURRENT_TIMESTAMP
        RETURNING *;
      `;

      const vals = [
        folio_its,
        String(numero_cotizacion),
        parseInt(version) || 1,
        cliente_nombre || '',
        cliente_rut || '',
        empresa_facturacion || 'BESTMAQ',
        ejecutivo_comercial || '',
        ciudad_obra || '',
        fecha_inicio || null,
        fecha_termino || null,
        parseFloat(total_venta) || 0,
        parseFloat(total_costos) || 0,
        parseFloat(utilidad_bruta) || 0,
        isFinite(parseFloat(margen)) ? parseFloat(margen) : 0,
        estado || 'BORRADOR',
        validIdDoc,
        data_json || {},
        firmas_fes ? JSON.stringify(firmas_fes) : null,
        historial_observaciones ? JSON.stringify(historial_observaciones) : null,
        id_usuario_elaborador ? parseInt(id_usuario_elaborador) : null,
        id_usuario_verificador ? parseInt(id_usuario_verificador) : null,
        id_usuario_aprobador ? parseInt(id_usuario_aprobador) : null
      ];

      const result = await pool.query(upsertQuery, vals);

      return res.status(200).json({
        success: true,
        message: 'ITS Transición guardado exitosamente',
        data: result.rows[0]
      });
    } catch (err) {
      console.error('[ITS guardarItsTransicion] Error:', err);
      return res.status(500).json({ success: false, message: 'Error al guardar ITS transición', error: err.message });
    }
  },

  // 3.4 Firmar Elaborador (Rol Secretaria o Analista) -> Pasa a PENDIENTE_VERIFICACION
  async firmarElaboradorItsTransicion(req, res) {
    try {
      const { id_transicion, payload_actualizado } = req.body;
      if (!id_transicion) {
        return res.status(400).json({ success: false, message: 'id_transicion es requerido' });
      }

      const userId = req.body.id_user || req.body.id_usuario || req.user?.id_user || null;
      const rutFirmante = req.body.firmante_rut;
      const pinFes = req.body.pin_fes || req.body.pin_hash || req.body.pin;

      let userRes;
      if (userId) {
        userRes = await pool.query(`
          SELECT u.id_user, u.email, u.name_frst, u.apellido_pat, u.rut, u.pass_hash_fes, u.json_data,
                 COALESCE(r.name_rol, 'SECRETARIA') AS name_rol
          FROM tsec_users u
          LEFT JOIN tsec_user_roles ur ON u.id_user = ur.id_user
          LEFT JOIN tsec_roles r ON ur.id_rol = r.id_rol
          WHERE u.id_user = $1
          LIMIT 1;
        `, [userId]);
      }

      if ((!userRes || userRes.rows.length === 0) && rutFirmante) {
        const rutLimpio = String(rutFirmante).replace(/[^0-9kK]/g, '').toUpperCase();
        userRes = await pool.query(`
          SELECT u.id_user, u.email, u.name_frst, u.apellido_pat, u.rut, u.pass_hash_fes, u.json_data,
                 COALESCE(r.name_rol, 'SECRETARIA') AS name_rol
          FROM tsec_users u
          LEFT JOIN tsec_user_roles ur ON u.id_user = ur.id_user
          LEFT JOIN tsec_roles r ON ur.id_rol = r.id_rol
          WHERE REPLACE(REPLACE(u.rut, '.', ''), '-', '') ILIKE $1
          LIMIT 1;
        `, [rutLimpio]);
      }

      if (!userRes || userRes.rows.length === 0) {
        userRes = await pool.query(`
          SELECT u.id_user, u.email, u.name_frst, u.apellido_pat, u.rut, u.pass_hash_fes, u.json_data,
                 COALESCE(r.name_rol, 'SECRETARIA') AS name_rol
          FROM tsec_users u
          LEFT JOIN tsec_user_roles ur ON u.id_user = ur.id_user
          LEFT JOIN tsec_roles r ON ur.id_rol = r.id_rol
          WHERE u.email ILIKE '%yiara%' OR u.name_frst ILIKE '%yiara%' OR u.id_user = 65
          LIMIT 1;
        `);
      }

      if (!userRes || userRes.rows.length === 0) {
        return res.status(404).json({ success: false, message: 'Usuario no encontrado' });
      }
      const usuario = userRes.rows[0];

      if (pinFes) {
        if (!usuario.pass_hash_fes) {
          return res.status(400).json({ success: false, message: 'El usuario no tiene un PIN de firma FES enrolado en su cuenta.' });
        }
        const pinHash = String(pinFes).length === 64 ? pinFes : crypto.createHash('sha256').update(String(pinFes)).digest('hex');
        if (usuario.pass_hash_fes.toLowerCase() !== pinHash.toLowerCase()) {
          return res.status(401).json({ success: false, message: 'PIN FES incorrecto' });
        }
      }

      const itsRes = await pool.query(`SELECT * FROM tits_transicion_historial WHERE id_transicion = $1;`, [id_transicion]);
      if (itsRes.rows.length === 0) {
        return res.status(404).json({ success: false, message: 'Registro de ITS Transición no encontrado' });
      }
      const its = itsRes.rows[0];

      const uuidFes = crypto.randomUUID().replace(/-/g, '').slice(0, 8).toUpperCase();
      const codigoFes = `FES-GSP-ELAB-${uuidFes}`;
      const nombreCompleto = `${usuario.name_frst || ''} ${usuario.apellido_pat || ''}`.trim() || usuario.email;
      const cargo = (usuario.json_data && usuario.json_data.cargo) || (usuario.name_rol === 'GSP_PROG' ? 'Analista de Operaciones' : 'Secretaria de Operaciones');

      const firmaElab = {
        id_usuario: usuario.id_user,
        nombre: nombreCompleto,
        rut: usuario.rut || '',
        cargo: cargo,
        rol: usuario.name_rol || 'ELABORADOR',
        codigo_fes: codigoFes,
        timestamp: new Date().toISOString(),
        ip: req.ip || req.headers['x-forwarded-for'] || '127.0.0.1'
      };

      const firmasActuales = (its.firmas_fes && typeof its.firmas_fes === 'object') ? its.firmas_fes : {};
      firmasActuales.elaborador = firmaElab;

      let updateSql = `
        UPDATE tits_transicion_historial SET
          estado = 'PENDIENTE_VERIFICACION',
          firmas_fes = $1::jsonb,
          id_usuario_elaborador = $2,
          fecha_actualizacion = CURRENT_TIMESTAMP
      `;
      const updateVals = [JSON.stringify(firmasActuales), usuario.id_user];

      if (payload_actualizado && typeof payload_actualizado === 'object') {
        if (payload_actualizado.total_venta !== undefined) {
          updateSql += `, total_venta = $${updateVals.length + 1}`;
          updateVals.push(parseFloat(payload_actualizado.total_venta) || 0);
        }
        if (payload_actualizado.total_costos !== undefined) {
          updateSql += `, total_costos = $${updateVals.length + 1}`;
          updateVals.push(parseFloat(payload_actualizado.total_costos) || 0);
        }
        if (payload_actualizado.utilidad_bruta !== undefined) {
          updateSql += `, utilidad_bruta = $${updateVals.length + 1}`;
          updateVals.push(parseFloat(payload_actualizado.utilidad_bruta) || 0);
        }
        if (payload_actualizado.margen !== undefined) {
          updateSql += `, margen = $${updateVals.length + 1}`;
          updateVals.push(parseFloat(payload_actualizado.margen) || 0);
        }
        if (payload_actualizado.data_json) {
          updateSql += `, data_json = $${updateVals.length + 1}`;
          updateVals.push(JSON.stringify(payload_actualizado.data_json));
        }
      }

      updateSql += ` WHERE id_transicion = $${updateVals.length + 1} RETURNING *;`;
      updateVals.push(id_transicion);

      const updRes = await pool.query(updateSql, updateVals);
      const itsActualizado = updRes.rows[0];

      // Notificación Omnicanal a Rol ADMINISTRADOR + Analista Control de Gestión (Yiara Mendoza)
      try {
        const adminUsers = await pool.query(`
          SELECT DISTINCT u.id_user, u.email, u.movil as fono, u.name_frst, u.apellido_pat
          FROM tsec_users u
          LEFT JOIN tsec_user_roles ur ON u.id_user = ur.id_user
          LEFT JOIN tsec_roles r ON ur.id_rol = r.id_rol
          WHERE (
            r.name_rol IN ('Admin', 'ADMINISTRADOR', 'GSP_ADMIN')
            OR u.id_user = 65
            OR LOWER(u.email) = 'ymendoza@arriendosanpablo.cl'
          ) AND COALESCE(u.activo, true) = true;
        `);

        for (const adm of adminUsers.rows) {
          const nombreAdm = `${adm.name_frst || ''} ${adm.apellido_pat || ''}`.trim() || 'Administrador';
          const wspMsg = `📋 *GRÚAS SAN PABLO — Verificación Operativa Requerida*\n\n¡Hola ${nombreAdm}! El informe *${itsActualizado.folio_its}* (Cotización #${itsActualizado.numero_cotizacion}) ha sido elaborado y firmado por *${nombreCompleto}* (${cargo}).\n\n🏢 *Cliente:* ${itsActualizado.cliente_nombre || 'N/A'}\n💰 *Venta Neta:* $${Number(itsActualizado.total_venta || 0).toLocaleString('es-CL')} CLP\n📊 *Margen:* ${itsActualizado.margen || 0}%\n\n📲 *Revisa, edita o visa con tu PIN FES aquí:*`;

          await notificacionService.despacharNotificacion({
            evento: 'ITS_TRANSICION_PENDIENTE_VERIFICACION',
            canales: adm.fono ? ['EMAIL', 'WHATSAPP'] : ['EMAIL'],
            destinatario: {
              nombre: nombreAdm,
              email: adm.email,
              telefono: adm.fono
            },
            deepLink: {
              tipoApp: 'WEB',
              ruta: 'its-transicion',
              params: { folio: itsActualizado.folio_its, cot: itsActualizado.numero_cotizacion, id: itsActualizado.id_transicion }
            },
            emailData: {
              asunto: `Verificación Operativa Requerida: ITS ${itsActualizado.folio_its} - ${itsActualizado.cliente_nombre || ''}`,
              titulo: `Verificación Operativa de ITS Requerida`,
              subtitulo: `Elaborado por ${nombreCompleto} (${cargo})`,
              contenido: `<p>Se ha completado la liquidación de transición para la cotización <strong>#${itsActualizado.numero_cotizacion}</strong> (${itsActualizado.cliente_nombre || ''}).</p><p>Venta Total: <strong>$${Number(itsActualizado.total_venta || 0).toLocaleString('es-CL')} CLP</strong><br>Margen Operacional: <strong>${itsActualizado.margen || 0}%</strong></p>`,
              botonTexto: `Revisar y Validar ITS`
            },
            wspData: { mensaje: wspMsg }
          });
        }
      } catch (errNotif) {
        console.warn('[ITS firmarElaborador] Error despachando notificaciones:', errNotif.message);
      }

      return res.status(200).json({
        success: true,
        message: 'Firma FES de elaboración registrada exitosamente. Enviado a Verificación.',
        data: itsActualizado
      });
    } catch (err) {
      console.error('[ITS firmarElaboradorItsTransicion] Error:', err);
      return res.status(500).json({ success: false, message: 'Error procesando firma de elaboración', error: err.message });
    }
  },

  // 3.5 Devolver con Observaciones (Administrador o Contabilidad)
  async devolverItsTransicion(req, res) {
    try {
      const { id_transicion, motivo, observaciones, id_user } = req.body;
      if (!id_transicion || !observaciones || String(observaciones).trim().length < 5) {
        return res.status(400).json({ success: false, message: 'id_transicion y observaciones (mín. 5 caracteres) son requeridos' });
      }

      const itsRes = await pool.query(`SELECT * FROM tits_transicion_historial WHERE id_transicion = $1;`, [id_transicion]);
      if (itsRes.rows.length === 0) {
        return res.status(404).json({ success: false, message: 'Registro no encontrado' });
      }
      const its = itsRes.rows[0];

      const userId = id_user || 1;
      const userRes = await pool.query(`
        SELECT u.id_user, u.email, u.name_frst, u.apellido_pat, r.name_rol
        FROM tsec_users u
        LEFT JOIN tsec_user_roles ur ON u.id_user = ur.id_user
        LEFT JOIN tsec_roles r ON ur.id_rol = r.id_rol
        WHERE u.id_user = $1 LIMIT 1;
      `, [userId]);
      const usuario = userRes.rows[0] || { id_user: userId, name_frst: 'Usuario', email: 'sistema' };
      const nombreUsuario = `${usuario.name_frst || ''} ${usuario.apellido_pat || ''}`.trim() || usuario.email;

      let nuevoEstado = 'OBSERVADO_ADMIN';
      let rolDevuelve = 'ADMINISTRADOR';
      if (its.estado === 'PENDIENTE_CONTABILIDAD') {
        nuevoEstado = 'OBSERVADO_CONTABILIDAD';
        rolDevuelve = 'CONTABILIDAD';
      }

      const obsEntry = {
        id_devolucion: Date.now(),
        etapa: its.estado,
        estado_origen: its.estado,
        estado_destino: nuevoEstado,
        id_usuario: usuario.id_user,
        nombre_usuario: nombreUsuario,
        rol: rolDevuelve,
        motivo: motivo || 'Observaciones en liquidación',
        observaciones: String(observaciones).trim(),
        fecha: new Date().toISOString()
      };

      const obsHist = Array.isArray(its.historial_observaciones) ? its.historial_observaciones : [];
      obsHist.push(obsEntry);

      const updRes = await pool.query(`
        UPDATE tits_transicion_historial SET
          estado = $1,
          historial_observaciones = $2::jsonb,
          fecha_actualizacion = CURRENT_TIMESTAMP
        WHERE id_transicion = $3
        RETURNING *;
      `, [nuevoEstado, JSON.stringify(obsHist), id_transicion]);

      const itsActualizado = updRes.rows[0];

      // Notificar al Elaborador
      try {
        const elabId = its.id_usuario_elaborador || 65;
        const elabRes = await pool.query(`SELECT email, movil as fono, name_frst, apellido_pat FROM tsec_users WHERE id_user = $1;`, [elabId]);
        if (elabRes.rows.length > 0) {
          const elab = elabRes.rows[0];
          const nombreElab = `${elab.name_frst || ''} ${elab.apellido_pat || ''}`.trim() || 'Elaborador';
          const wspMsg = `⚠️ *GRÚAS SAN PABLO — ITS Observado / Devuelto*\n\n¡Hola ${nombreElab}! El informe *${its.folio_its}* (Cotización #${its.numero_cotizacion}) fue devuelto por *${nombreUsuario}* (${rolDevuelve}).\n\n📌 *Motivo:* ${obsEntry.motivo}\n📝 *Observaciones:* ${obsEntry.observaciones}\n\n📲 *Ingresa a corregir y reenviar aquí:*`;

          await notificacionService.despacharNotificacion({
            evento: 'ITS_TRANSICION_OBSERVADO',
            canales: elab.fono ? ['EMAIL', 'WHATSAPP'] : ['EMAIL'],
            destinatario: {
              nombre: nombreElab,
              email: elab.email,
              telefono: elab.fono
            },
            deepLink: {
              tipoApp: 'WEB',
              ruta: 'its-transicion',
              params: { folio: its.folio_its, cot: its.numero_cotizacion, id: its.id_transicion }
            },
            emailData: {
              asunto: `⚠️ ITS Observado: ${its.folio_its} - Cotización #${its.numero_cotizacion}`,
              titulo: `Informe Devuelto con Observaciones`,
              subtitulo: `Devuelto por ${nombreUsuario} (${rolDevuelve})`,
              contenido: `<p>El informe de término de servicio <strong>${its.folio_its}</strong> requiere correcciones antes de continuar el flujo.</p><p style="background: #fef3c7; border-left: 4px solid #f59e0b; padding: 10px;"><strong>Motivo:</strong> ${obsEntry.motivo}<br><strong>Observaciones:</strong> ${obsEntry.observaciones}</p>`,
              botonTexto: `Corregir ITS en Plataforma`
            },
            wspData: { mensaje: wspMsg }
          });
        }
      } catch (errNotif) {
        console.warn('[ITS devolver] Error despachando notificaciones:', errNotif.message);
      }

      return res.status(200).json({
        success: true,
        message: `Informe devuelto con éxito a estado ${nuevoEstado}`,
        data: itsActualizado
      });
    } catch (err) {
      console.error('[ITS devolverItsTransicion] Error:', err);
      return res.status(500).json({ success: false, message: 'Error al devolver informe', error: err.message });
    }
  },

  // 3.6 Validar Administrador (Rol Administrador) -> Pasa a PENDIENTE_CONTABILIDAD
  async validarAdminItsTransicion(req, res) {
    try {
      const { id_transicion, payload_actualizado } = req.body;
      if (!id_transicion) {
        return res.status(400).json({ success: false, message: 'id_transicion es requerido' });
      }

      const userId = req.body.id_user || req.body.id_usuario || req.user?.id_user || null;
      const rutFirmante = req.body.firmante_rut;
      const pinFes = req.body.pin_fes || req.body.pin_hash || req.body.pin;

      let userRes;
      if (userId) {
        userRes = await pool.query(`
          SELECT u.id_user, u.email, u.name_frst, u.apellido_pat, u.rut, u.pass_hash_fes, u.json_data, r.name_rol
          FROM tsec_users u
          LEFT JOIN tsec_user_roles ur ON u.id_user = ur.id_user
          LEFT JOIN tsec_roles r ON ur.id_rol = r.id_rol
          WHERE u.id_user = $1 LIMIT 1;
        `, [userId]);
      }

      if ((!userRes || userRes.rows.length === 0) && rutFirmante) {
        const rutLimpio = String(rutFirmante).replace(/[^0-9kK]/g, '').toUpperCase();
        userRes = await pool.query(`
          SELECT u.id_user, u.email, u.name_frst, u.apellido_pat, u.rut, u.pass_hash_fes, u.json_data, r.name_rol
          FROM tsec_users u
          LEFT JOIN tsec_user_roles ur ON u.id_user = ur.id_user
          LEFT JOIN tsec_roles r ON ur.id_rol = r.id_rol
          WHERE REPLACE(REPLACE(u.rut, '.', ''), '-', '') ILIKE $1 LIMIT 1;
        `, [rutLimpio]);
      }

      if (!userRes || userRes.rows.length === 0) {
        userRes = await pool.query(`
          SELECT u.id_user, u.email, u.name_frst, u.apellido_pat, u.rut, u.pass_hash_fes, u.json_data, r.name_rol
          FROM tsec_users u
          LEFT JOIN tsec_user_roles ur ON u.id_user = ur.id_user
          LEFT JOIN tsec_roles r ON ur.id_rol = r.id_rol
          WHERE u.email ILIKE '%jponce%' OR u.email ILIKE '%admin%' OR u.name_frst ILIKE '%jorge%' OR u.id_user = 3
          LIMIT 1;
        `);
      }

      if (!userRes || userRes.rows.length === 0) {
        return res.status(404).json({ success: false, message: 'Usuario no encontrado' });
      }
      const usuario = userRes.rows[0];

      if (pinFes) {
        if (!usuario.pass_hash_fes) {
          return res.status(400).json({ success: false, message: 'El usuario no tiene un PIN de firma FES enrolado en su cuenta.' });
        }
        const pinHash = String(pinFes).length === 64 ? pinFes : crypto.createHash('sha256').update(String(pinFes)).digest('hex');
        if (usuario.pass_hash_fes.toLowerCase() !== pinHash.toLowerCase()) {
          return res.status(401).json({ success: false, message: 'PIN FES de Administrador incorrecto' });
        }
      }

      const itsRes = await pool.query(`SELECT * FROM tits_transicion_historial WHERE id_transicion = $1;`, [id_transicion]);
      if (itsRes.rows.length === 0) {
        return res.status(404).json({ success: false, message: 'Registro no encontrado' });
      }
      const its = itsRes.rows[0];

      const uuidFes = crypto.randomUUID().replace(/-/g, '').slice(0, 8).toUpperCase();
      const codigoFes = `FES-GSP-VERIF-${uuidFes}`;
      const nombreCompleto = `${usuario.name_frst || ''} ${usuario.apellido_pat || ''}`.trim() || usuario.email;

      const firmaVerif = {
        id_usuario: usuario.id_user,
        nombre: nombreCompleto,
        rut: usuario.rut || '',
        cargo: (usuario.json_data && usuario.json_data.cargo) || 'Administrador',
        rol: 'ADMINISTRADOR',
        codigo_fes: codigoFes,
        timestamp: new Date().toISOString(),
        ip: req.ip || req.headers['x-forwarded-for'] || '127.0.0.1'
      };

      const firmasActuales = (its.firmas_fes && typeof its.firmas_fes === 'object') ? its.firmas_fes : {};
      firmasActuales.verificador = firmaVerif;

      let updateSql = `
        UPDATE tits_transicion_historial SET
          estado = 'PENDIENTE_CONTABILIDAD',
          firmas_fes = $1::jsonb,
          id_usuario_verificador = $2,
          fecha_actualizacion = CURRENT_TIMESTAMP
      `;
      const updateVals = [JSON.stringify(firmasActuales), usuario.id_user];

      if (payload_actualizado && typeof payload_actualizado === 'object') {
        if (payload_actualizado.total_venta !== undefined) {
          updateSql += `, total_venta = $${updateVals.length + 1}`;
          updateVals.push(parseFloat(payload_actualizado.total_venta) || 0);
        }
        if (payload_actualizado.total_costos !== undefined) {
          updateSql += `, total_costos = $${updateVals.length + 1}`;
          updateVals.push(parseFloat(payload_actualizado.total_costos) || 0);
        }
        if (payload_actualizado.utilidad_bruta !== undefined) {
          updateSql += `, utilidad_bruta = $${updateVals.length + 1}`;
          updateVals.push(parseFloat(payload_actualizado.utilidad_bruta) || 0);
        }
        if (payload_actualizado.margen !== undefined) {
          updateSql += `, margen = $${updateVals.length + 1}`;
          updateVals.push(parseFloat(payload_actualizado.margen) || 0);
        }
        if (payload_actualizado.data_json) {
          updateSql += `, data_json = $${updateVals.length + 1}`;
          updateVals.push(JSON.stringify(payload_actualizado.data_json));
        }
      }

      updateSql += ` WHERE id_transicion = $${updateVals.length + 1} RETURNING *;`;
      updateVals.push(id_transicion);

      const updRes = await pool.query(updateSql, updateVals);
      const itsActualizado = updRes.rows[0];

      // Notificar a CONTABILIDAD
      try {
        const contaUsers = await pool.query(`
          SELECT DISTINCT u.id_user, u.email, u.movil as fono, u.name_frst, u.apellido_pat
          FROM tsec_users u
          JOIN tsec_user_roles ur ON u.id_user = ur.id_user
          JOIN tsec_roles r ON ur.id_rol = r.id_rol
          WHERE r.name_rol IN ('GSP_CONTA', 'CONTABILIDAD') AND COALESCE(u.activo, true) = true;
        `);

        for (const cnt of contaUsers.rows) {
          const nombreCnt = `${cnt.name_frst || ''} ${cnt.apellido_pat || ''}`.trim() || 'Contabilidad';
          const wspMsg = `💰 *GRÚAS SAN PABLO — V°B° Contable de ITS Requerido*\n\n¡Hola ${nombreCnt}! El Administrador *${nombreCompleto}* ha verificado el informe *${itsActualizado.folio_its}* (Cotización #${itsActualizado.numero_cotizacion}).\n\n🏢 *Cliente:* ${itsActualizado.cliente_nombre || 'N/A'}\n💰 *Venta Neta:* $${Number(itsActualizado.total_venta || 0).toLocaleString('es-CL')} CLP\n📊 *Margen:* ${itsActualizado.margen || 0}%\n\n📲 *Revisa y aprueba con tu PIN FES aquí:*`;

          await notificacionService.despacharNotificacion({
            evento: 'ITS_TRANSICION_PENDIENTE_CONTABILIDAD',
            canales: cnt.fono ? ['EMAIL', 'WHATSAPP'] : ['EMAIL'],
            destinatario: {
              nombre: nombreCnt,
              email: cnt.email,
              telefono: cnt.fono
            },
            deepLink: {
              tipoApp: 'WEB',
              ruta: 'its-transicion',
              params: { folio: itsActualizado.folio_its, cot: itsActualizado.numero_cotizacion, id: itsActualizado.id_transicion }
            },
            emailData: {
              asunto: `V°B° Contable Requerido: ITS ${itsActualizado.folio_its} - ${itsActualizado.cliente_nombre || ''}`,
              titulo: `V°B° Contable de ITS Requerido`,
              subtitulo: `Verificado por ${nombreCompleto} (Administrador)`,
              contenido: `<p>El informe <strong>${itsActualizado.folio_its}</strong> cuenta con V°B° Operativo del Administrador y se encuentra a la espera de aprobación contable.</p><p>Venta Total: <strong>$${Number(itsActualizado.total_venta || 0).toLocaleString('es-CL')} CLP</strong><br>Margen: <strong>${itsActualizado.margen || 0}%</strong></p>`,
              botonTexto: `Revisar y Aprobar ITS`
            },
            wspData: { mensaje: wspMsg }
          });
        }
      } catch (errNotif) {
        console.warn('[ITS validarAdmin] Error despachando notificaciones:', errNotif.message);
      }

      return res.status(200).json({
        success: true,
        message: 'Validación de administración registrada exitosamente. Enviado a Contabilidad.',
        data: itsActualizado
      });
    } catch (err) {
      console.error('[ITS validarAdminItsTransicion] Error:', err);
      return res.status(500).json({ success: false, message: 'Error procesando validación', error: err.message });
    }
  },

  // 3.7 Aprobar Contabilidad (Rol Contabilidad) -> Pasa a APROBADO
  async aprobarContabilidadItsTransicion(req, res) {
    try {
      const { id_transicion, payload_actualizado, id_doc } = req.body;
      if (!id_transicion) {
        return res.status(400).json({ success: false, message: 'id_transicion es requerido' });
      }

      const userId = req.body.id_user || req.body.id_usuario || req.user?.id_user || null;
      const rutFirmante = req.body.firmante_rut;
      const pinFes = req.body.pin_fes || req.body.pin_hash || req.body.pin;
      let userRes;
      if (userId) {
        userRes = await pool.query(`
          SELECT u.id_user, u.email, u.name_frst, u.apellido_pat, u.rut, u.pass_hash_fes, u.json_data, r.name_rol
          FROM tsec_users u
          LEFT JOIN tsec_user_roles ur ON u.id_user = ur.id_user
          LEFT JOIN tsec_roles r ON ur.id_rol = r.id_rol
          WHERE u.id_user = $1 LIMIT 1;
        `, [userId]);
      }

      if ((!userRes || userRes.rows.length === 0) && rutFirmante) {
        const rutLimpio = String(rutFirmante).replace(/[^0-9kK]/g, '').toUpperCase();
        userRes = await pool.query(`
          SELECT u.id_user, u.email, u.name_frst, u.apellido_pat, u.rut, u.pass_hash_fes, u.json_data, r.name_rol
          FROM tsec_users u
          LEFT JOIN tsec_user_roles ur ON u.id_user = ur.id_user
          LEFT JOIN tsec_roles r ON ur.id_rol = r.id_rol
          WHERE REPLACE(REPLACE(u.rut, '.', ''), '-', '') ILIKE $1 LIMIT 1;
        `, [rutLimpio]);
      }

      if (!userRes || userRes.rows.length === 0) {
        userRes = await pool.query(`
          SELECT u.id_user, u.email, u.name_frst, u.apellido_pat, u.rut, u.pass_hash_fes, u.json_data, r.name_rol
          FROM tsec_users u
          LEFT JOIN tsec_user_roles ur ON u.id_user = ur.id_user
          LEFT JOIN tsec_roles r ON ur.id_rol = r.id_rol
          WHERE u.email ILIKE '%maritza%' OR u.email ILIKE '%conta%' OR u.name_frst ILIKE '%maritza%' OR r.name_rol IN ('GSP_CONTA', 'CONTABILIDAD')
          LIMIT 1;
        `);
      }

      if (!userRes || userRes.rows.length === 0) {
        return res.status(404).json({ success: false, message: 'Usuario no encontrado' });
      }
      const usuario = userRes.rows[0];

      if (pin_fes) {
        if (!usuario.pass_hash_fes) {
          return res.status(400).json({ success: false, message: 'El usuario no tiene un PIN de firma FES enrolado en su cuenta.' });
        }
        const pinHash = String(pin_fes).length === 64 ? pin_fes : crypto.createHash('sha256').update(String(pin_fes)).digest('hex');
        if (usuario.pass_hash_fes.toLowerCase() !== pinHash.toLowerCase()) {
          return res.status(401).json({ success: false, message: 'PIN FES de Contabilidad incorrecto' });
        }
      }

      const itsRes = await pool.query(`SELECT * FROM tits_transicion_historial WHERE id_transicion = $1;`, [id_transicion]);
      if (itsRes.rows.length === 0) {
        return res.status(404).json({ success: false, message: 'Registro no encontrado' });
      }
      const its = itsRes.rows[0];

      const uuidFes = crypto.randomUUID().replace(/-/g, '').slice(0, 8).toUpperCase();
      const codigoFes = `FES-GSP-APROB-${uuidFes}`;
      const nombreCompleto = `${usuario.name_frst || ''} ${usuario.apellido_pat || ''}`.trim() || usuario.email;

      const firmaAprob = {
        id_usuario: usuario.id_user,
        nombre: nombreCompleto,
        rut: usuario.rut || '',
        cargo: (usuario.json_data && usuario.json_data.cargo) || 'Jefa de Contabilidad',
        rol: 'CONTABILIDAD',
        codigo_fes: codigoFes,
        timestamp: new Date().toISOString(),
        ip: req.ip || req.headers['x-forwarded-for'] || '127.0.0.1'
      };

      const firmasActuales = (its.firmas_fes && typeof its.firmas_fes === 'object') ? its.firmas_fes : {};
      firmasActuales.aprobador = firmaAprob;

      let updateSql = `
        UPDATE tits_transicion_historial SET
          estado = 'APROBADO',
          firmas_fes = $1::jsonb,
          id_usuario_aprobador = $2,
          fecha_actualizacion = CURRENT_TIMESTAMP
      `;
      const updateVals = [JSON.stringify(firmasActuales), usuario.id_user];

      if (id_doc) {
        updateSql += `, id_doc = $${updateVals.length + 1}`;
        updateVals.push(parseInt(id_doc));
      }

      if (payload_actualizado && typeof payload_actualizado === 'object') {
        if (payload_actualizado.total_venta !== undefined) {
          updateSql += `, total_venta = $${updateVals.length + 1}`;
          updateVals.push(parseFloat(payload_actualizado.total_venta) || 0);
        }
        if (payload_actualizado.total_costos !== undefined) {
          updateSql += `, total_costos = $${updateVals.length + 1}`;
          updateVals.push(parseFloat(payload_actualizado.total_costos) || 0);
        }
        if (payload_actualizado.utilidad_bruta !== undefined) {
          updateSql += `, utilidad_bruta = $${updateVals.length + 1}`;
          updateVals.push(parseFloat(payload_actualizado.utilidad_bruta) || 0);
        }
        if (payload_actualizado.margen !== undefined) {
          updateSql += `, margen = $${updateVals.length + 1}`;
          updateVals.push(parseFloat(payload_actualizado.margen) || 0);
        }
        if (payload_actualizado.data_json) {
          updateSql += `, data_json = $${updateVals.length + 1}`;
          updateVals.push(JSON.stringify(payload_actualizado.data_json));
        }
      }

      updateSql += ` WHERE id_transicion = $${updateVals.length + 1} RETURNING *;`;
      updateVals.push(id_transicion);

      const updRes = await pool.query(updateSql, updateVals);
      const itsActualizado = updRes.rows[0];

      // Notificar a todos los actores: Elaborador, Administrador y Contabilidad
      try {
        const destUsers = await pool.query(`
          SELECT DISTINCT u.email, u.movil as fono, u.name_frst, u.apellido_pat
          FROM tsec_users u
          WHERE u.id_user IN ($1, $2, $3) OR u.email IN ('mseguel@arriendosanpablo.cl', 'controlflota@arriendosanpablo.cl')
        `, [itsActualizado.id_usuario_elaborador || 65, itsActualizado.id_usuario_verificador || 2, usuario.id_user]);

        for (const dst of destUsers.rows) {
          const wspMsg = `🎉 *GRÚAS SAN PABLO — ITS Aprobado y Sellado FES Definitivo*\n\nEl informe *${itsActualizado.folio_its}* (Cotización #${itsActualizado.numero_cotizacion}) ha sido *APROBADO* por Contabilidad (*${nombreCompleto}*).\n\n🏢 *Cliente:* ${itsActualizado.cliente_nombre || 'N/A'}\n💰 *Venta Neta:* $${Number(itsActualizado.total_venta || 0).toLocaleString('es-CL')} CLP\n📊 *Margen:* ${itsActualizado.margen || 0}%\n\n📄 *El informe ha quedado devengado y disponible para facturación:*`;

          await notificacionService.despacharNotificacion({
            evento: 'ITS_TRANSICION_APROBADO_FINAL',
            canales: dst.fono ? ['EMAIL', 'WHATSAPP'] : ['EMAIL'],
            destinatario: {
              nombre: `${dst.name_frst || ''} ${dst.apellido_pat || ''}`.trim() || 'Colaborador GSP',
              email: dst.email,
              telefono: dst.fono
            },
            deepLink: {
              tipoApp: 'WEB',
              ruta: 'its-transicion',
              params: { folio: itsActualizado.folio_its, cot: itsActualizado.numero_cotizacion, id: itsActualizado.id_transicion }
            },
            emailData: {
              asunto: `✅ ITS Aprobado Conforme: ${itsActualizado.folio_its} - ${itsActualizado.cliente_nombre || ''}`,
              titulo: `ITS Aprobado y Sellado FES Conforme`,
              subtitulo: `Aprobado por ${nombreCompleto} (Contabilidad)`,
              contenido: `<p>El informe de término de servicio <strong>${itsActualizado.folio_its}</strong> ha completado su circuito de triple firma FES y ha sido aprobado para facturación.</p><p>Venta Neta: <strong>$${Number(itsActualizado.total_venta || 0).toLocaleString('es-CL')} CLP</strong><br>Margen: <strong>${itsActualizado.margen || 0}%</strong></p>`,
              botonTexto: `Ver ITS y Descargar PDF`
            },
            wspData: { mensaje: wspMsg }
          });
        }
      } catch (errNotif) {
        console.warn('[ITS aprobarContabilidad] Error despachando notificaciones:', errNotif.message);
      }

      return res.status(200).json({
        success: true,
        message: 'ITS Aprobado formalmente por Contabilidad. Circuito FES Concluido.',
        data: itsActualizado
      });
    } catch (err) {
      console.error('[ITS aprobarContabilidadItsTransicion] Error:', err);
      return res.status(500).json({ success: false, message: 'Error aprobando ITS', error: err.message });
    }
  },

  // 3.8 Obtener planillas activas de GeraldSoft para precarga persistente (SPEC-068)
  async obtenerPlanillasActivas(req, res) {
    try {
      const result = await pool.query(`
        SELECT DISTINCT ON (tipo_planilla)
          p.id_planilla,
          p.tipo_planilla,
          p.nombre_archivo,
          p.total_registros,
          p.fecha_carga,
          p.data_json,
          p.id_usuario,
          p.modo_carga,
          p.registros_nuevos,
          p.registros_actualizados,
          COALESCE(u.name_frst || ' ' || COALESCE(u.apellido_pat, ''), u.email, 'Usuario') AS usuario_nombre
        FROM tits_geraldsoft_planillas p
        LEFT JOIN tsec_users u ON p.id_usuario = u.id_user
        WHERE p.activo = true
        ORDER BY p.tipo_planilla, p.fecha_carga DESC;
      `);

      const controles = result.rows.find(r => r.tipo_planilla === 'CONTROLES') || null;
      const ordenes = result.rows.find(r => r.tipo_planilla === 'ORDENES') || null;

      return res.status(200).json({
        success: true,
        controles,
        ordenes
      });
    } catch (err) {
      console.error('[ITS obtenerPlanillasActivas] Error:', err);
      return res.status(500).json({ success: false, message: 'Error al obtener planillas activas', error: err.message });
    }
  },

  // 3.9 Subir y persistir planilla GeraldSoft en el servidor con soporte incremental (SPEC-068 / SPEC-070)
  async subirPlanillaPersistente(req, res) {
    try {
      const { tipo_planilla, nombre_archivo, data_json, id_user, modo = 'incremental' } = req.body;
      if (!tipo_planilla || !nombre_archivo || !data_json) {
        return res.status(400).json({ success: false, message: 'tipo_planilla, nombre_archivo y data_json son requeridos' });
      }

      let datosFinales = Array.isArray(data_json) ? data_json : [];
      let regsNuevos = 0;
      let regsActualizados = 0;

      if (modo === 'incremental') {
        const prevRes = await pool.query(`
          SELECT id_planilla, data_json, total_registros
          FROM tits_geraldsoft_planillas
          WHERE tipo_planilla = $1 AND activo = true
          ORDER BY fecha_carga DESC
          LIMIT 1;
        `, [tipo_planilla]);

        if (prevRes.rows.length > 0 && Array.isArray(prevRes.rows[0].data_json) && prevRes.rows[0].data_json.length > 0) {
          const prevList = prevRes.rows[0].data_json;
          const mapaPrev = new Map();

          const generarClave = (r) => {
            if (tipo_planilla === 'CONTROLES') {
              const cot = String(r.cotizacion || r.COTIZACION || '').trim();
              const ot = String(r.orden || r.ORDEN || '').trim();
              const fecha = String(r.fecha || r.FECHA || r.__EMPTY || r.FECHA_SERVICIO || '').trim();
              const pat = String(r.patente || r.PATENTE || '').trim();
              const item = String(r.item || r.ITEM || r.nro_control || r.__EMPTY_1 || '').trim();
              return `${cot}_${ot}_${fecha}_${pat}_${item}`.toLowerCase();
            } else {
              const ot = String(r.ORDEN || r.orden || '').trim();
              const cot = String(r['Nro Cotizacion'] || r.cotizacion || '').trim();
              return `${ot}_${cot}`.toLowerCase();
            }
          };

          prevList.forEach((r, idx) => {
            const k = generarClave(r);
            mapaPrev.set(k, { item: r, idx });
          });

          datosFinales = [...prevList];

          data_json.forEach((nuevo) => {
            const k = generarClave(nuevo);
            if (mapaPrev.has(k)) {
              const targetIdx = mapaPrev.get(k).idx;
              datosFinales[targetIdx] = { ...datosFinales[targetIdx], ...nuevo };
              regsActualizados++;
            } else {
              datosFinales.push(nuevo);
              mapaPrev.set(k, { item: nuevo, idx: datosFinales.length - 1 });
              regsNuevos++;
            }
          });
        } else {
          regsNuevos = datosFinales.length;
        }
      } else {
        regsNuevos = datosFinales.length;
      }

      // 1. Marcar registros anteriores del mismo tipo como inactivos
      await pool.query(`
        UPDATE tits_geraldsoft_planillas SET activo = false WHERE tipo_planilla = $1;
      `, [tipo_planilla]);

      // 2. Insertar nueva versión activa consolidada
      const totalRegs = datosFinales.length;
      const insRes = await pool.query(`
        INSERT INTO tits_geraldsoft_planillas (
          tipo_planilla, nombre_archivo, total_registros, data_json, id_usuario, activo, modo_carga, registros_nuevos, registros_actualizados
        ) VALUES ($1, $2, $3, $4::jsonb, $5, true, $6, $7, $8)
        RETURNING id_planilla, tipo_planilla, nombre_archivo, total_registros, fecha_carga, modo_carga, registros_nuevos, registros_actualizados;
      `, [
        tipo_planilla,
        nombre_archivo,
        totalRegs,
        JSON.stringify(datosFinales),
        id_user ? parseInt(id_user) : null,
        modo.toUpperCase(),
        regsNuevos,
        regsActualizados
      ]);

      return res.status(200).json({
        success: true,
        message: `Planilla ${tipo_planilla} guardada y consolidada exitosamente (${modo.toUpperCase()})`,
        data: insRes.rows[0],
        estadisticas: {
          total_anterior: datosFinales.length - regsNuevos,
          total_actual: totalRegs,
          nuevos: regsNuevos,
          actualizados: regsActualizados
        }
      });
    } catch (err) {
      console.error('[ITS subirPlanillaPersistente] Error:', err);
      return res.status(500).json({ success: false, message: 'Error al persistir planilla', error: err.message });
    }
  },

  // 3.10 Obtener historial de cargas de planillas GeraldSoft (SPEC-070)
  async obtenerHistorialPlanillas(req, res) {
    try {
      const result = await pool.query(`
        SELECT 
          p.id_planilla,
          p.tipo_planilla,
          p.nombre_archivo,
          p.total_registros,
          p.fecha_carga,
          p.activo,
          p.modo_carga,
          p.registros_nuevos,
          p.registros_actualizados,
          COALESCE(u.name_frst || ' ' || COALESCE(u.apellido_pat, ''), u.email, 'Usuario') AS usuario_nombre
        FROM tits_geraldsoft_planillas p
        LEFT JOIN tsec_users u ON p.id_usuario = u.id_user
        ORDER BY p.fecha_carga DESC
        LIMIT 20;
      `);
      return res.status(200).json({ success: true, data: result.rows });
    } catch (err) {
      console.error('[ITS obtenerHistorialPlanillas] Error:', err);
      return res.status(500).json({ success: false, message: 'Error al obtener historial', error: err.message });
    }
  },

  // 4. Obtener estado del flujo FES y catálogo de rechazos
  async getFlujoITS(req, res) {
    try {
      const { id_proyecto } = req.params;
      const authUser = await verificarUsuarioJwtRequest(req, pool);
      const id_user_resuelto = authUser?.id_user || null;
      if (!id_proyecto) {
        return res.status(400).json({ success: false, message: 'id_proyecto es requerido' });
      }

      const id_its_query = req.query.id_its ? Number(req.query.id_its) : null;
      const itsRes = id_its_query
        ? await pool.query(`
            SELECT id_its, folio_its, id_flow, estado_its, id_user_elaborado, id_user_aprobado, id_user_recibido
            FROM tits_informe_termino
            WHERE id_proyecto = $1 AND id_its = $2 LIMIT 1;
          `, [id_proyecto, id_its_query])
        : await pool.query(`
            SELECT id_its, folio_its, id_flow, estado_its, id_user_elaborado, id_user_aprobado, id_user_recibido
            FROM tits_informe_termino
            WHERE id_proyecto = $1
            ORDER BY
              CASE WHEN UPPER(COALESCE(estado_its, '')) IN ('BORRADOR', 'EN_CORRECCION', 'EN_REVISION_OPERACIONES', 'EN_REVISION_CONTABILIDAD') THEN 0 ELSE 1 END ASC,
              id_its DESC
            LIMIT 1;
          `, [id_proyecto]);

      const its = itsRes.rows[0] || null;
      let idFlow = its?.id_flow || null;

      if (!its) {
        const motivosRes = await pool.query(`
          SELECT id_motivo_rechazo, motivo_rechazo 
          FROM tflw_motivo_rechazo 
          ORDER BY id_motivo_rechazo ASC;
        `);
        return res.status(200).json({
          success: true,
          data: {
            its: null,
            id_flow: null,
            estado_its: 'BORRADOR',
            pasos: [
              { orden: 1, nombre_paso: '1. Elaboración & Liquidación Técnica', estado: 'PENDIENTE', rol_nom: 'Analista de Operaciones' },
              { orden: 2, nombre_paso: '2. V°B° Jefatura de Operaciones', estado: 'EN ESPERA', rol_nom: 'Jefe de Operaciones' },
              { orden: 3, nombre_paso: '3. Recepción Conforme Contabilidad', estado: 'EN ESPERA', rol_nom: 'Contabilidad y Finanzas' }
            ],
            puede_firmar: Boolean(id_user_resuelto),
            motivo_bloqueo_firma: id_user_resuelto ? null : 'Sesión no autenticada para firmar.',
            motivos_rechazo: motivosRes.rows
          }
        });
      }

      // Si el ITS existe pero aún no tiene flujo instanciado, instanciar Template 90
      if (its && !idFlow) {
        const flowIns = await pool.query(`
          INSERT INTO tflw_flows (id_flow_tmpl, flow_tmpl_fase, fecha_creacion, fecha_inicio)
          VALUES (90, 'EN PROCESO', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
          RETURNING id_flow;
        `);
        idFlow = flowIns.rows[0].id_flow;

        const tmplSteps = await pool.query(`
          SELECT * FROM tflw_template_steps 
          WHERE id_flow_tmpl = 90 
          ORDER BY flow_tmpl_step_orden ASC;
        `);

        for (const ts of tmplSteps.rows) {
          const stEstado = ts.flow_tmpl_step_orden === 1 ? 'PENDIENTE' : 'EN ESPERA';
          await pool.query(`
            INSERT INTO tflw_flow_steps (
              id_flow, id_flow_tmpl_step, flow_tmpl_step_orden, flow_tmpl_step_fase, estado, id_rol, flag_flow_fin, flag_equipo, flow_step_event
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, false, 'CREADO');
          `, [idFlow, ts.id_flow_tmpl_step, ts.flow_tmpl_step_orden, ts.flow_tmpl_step_fase, stEstado, ts.id_rol, ts.flag_flow_fin]);
        }

        await pool.query(`
          UPDATE tits_informe_termino 
          SET id_flow = $1, fecha_actualizacion = CURRENT_TIMESTAMP 
          WHERE id_its = $2;
        `, [idFlow, its.id_its]);
      }

      let pasos = [];

      if (idFlow) {
        const pasosRes = await pool.query(`
          SELECT 
            st.id_flow_stp,
            st.id_flow,
            st.flow_tmpl_step_orden AS orden,
            COALESCE(ts.flow_tmpl_step_name, st.flow_tmpl_step_fase) AS nombre_paso,
            st.estado,
            st.flow_step_obs AS observaciones,
            st.id_user,
            COALESCE(u.name_frst || ' ' || u.apellido_pat, '') AS nombre_usuario,
            u.rut,
            r.name_rol AS rol_nom,
            st.id_fes,
            f.codigo_validacion,
            f.fecha_firma,
            f.aprueba_rechaza,
            m.motivo_rechazo
          FROM tflw_flow_steps st
          LEFT JOIN tflw_template_steps ts ON st.id_flow_tmpl_step = ts.id_flow_tmpl_step
          LEFT JOIN tfes_signatures f ON st.id_fes = f.id_fes
          LEFT JOIN tsec_users u ON COALESCE(f.id_user, st.id_user) = u.id_user
          LEFT JOIN tsec_roles r ON st.id_rol = r.id_rol
          LEFT JOIN tflw_motivo_rechazo m ON st.id_motivo_rechazo = m.id_motivo_rechazo
          WHERE st.id_flow = $1
          ORDER BY st.flow_tmpl_step_orden ASC;
        `, [idFlow]);
        pasos = pasosRes.rows;
      }

      // Determinar si el usuario autenticado puede firmar el paso pendiente (fail-closed)
      let puedeFirmar = false;
      let motivoBloqueoFirma = null;
      const pasoPendiente = pasos.find(p => p.estado === 'PENDIENTE');
      const paso1 = pasos.find(p => Number(p.orden) === 1);
      if (pasoPendiente) {
        const evalPerm = await evaluarPermisoFirmaPasoITS(pool, {
          idUser: id_user_resuelto,
          orden: pasoPendiente.orden,
          its,
          paso1UserId: paso1?.id_user || null
        });
        puedeFirmar = evalPerm.permitido;
        motivoBloqueoFirma = evalPerm.motivo;
      }

      const motivosRes = await pool.query(`
        SELECT id_motivo_rechazo, motivo_rechazo 
        FROM tflw_motivo_rechazo 
        ORDER BY id_motivo_rechazo ASC;
      `);

      let historialReversas = [];
      if (its?.id_its) {
        try {
          const revRes = await pool.query(
            `SELECT id_reversa, tipo_documento, id_proyecto, id_its, id_edp, folio_documento,
                    nivel_reversa, estado_anterior, estado_nuevo, motivo, id_user_ejecutor,
                    nombre_ejecutor, email_ejecutor, codigo_fes_reversa, snapshot_firmas_prev,
                    notificacion_correo_ok, destinatarios_correo, created_at
             FROM tcfg_reversa_documento_log
             WHERE id_its = $1 AND tipo_documento = 'ITS'
             ORDER BY created_at DESC`,
            [its.id_its]
          );
          historialReversas = revRes.rows || [];
        } catch (revErr) {
          console.warn('[ITS] Advertencia consultando tcfg_reversa_documento_log:', revErr.message);
        }
      }

      let resumenEdpReversa = {
        tiene_edp_activo: false,
        edps_activos: [],
        bloqueado_por_dte: false
      };
      try {
        const edpsProyRes = await pool.query(
          `SELECT e.id_edp, e.numero_edp, e.estado_edp, e.naturaleza_edp, e.monto_neto,
                  e.folio_factura_erp, e.id_user_firma_1, e.id_user_firma_2,
                  COALESCE((SELECT COUNT(*) FROM tedp_factura_dte d WHERE d.id_edp = e.id_edp), 0)::int AS dte_count
           FROM tedp_estado_pago e
           WHERE e.id_proyecto = $1
             AND COALESCE(e.estado_edp, '') <> 'ANULADO'
             AND COALESCE(e.naturaleza_edp, 'DE_COBRO') = 'DE_COBRO'
           ORDER BY e.correlativo_edp DESC, e.id_edp DESC`,
          [id_proyecto]
        );
        const edpsRows = edpsProyRes.rows || [];
        const bloqueadoDte = edpsRows.some((e) => {
          const cnt = Number(e.dte_count || 0);
          const folioHist = String(e.folio_factura_erp || '').trim();
          const tieneFolioCerrado = e.estado_edp === 'FACTURADO_CONFORME' && Boolean(folioHist && folioHist.toUpperCase() !== 'SERVICIO INTERNO');
          return cnt > 0 || tieneFolioCerrado;
        });
        resumenEdpReversa = {
          tiene_edp_activo: edpsRows.length > 0,
          edps_activos: edpsRows.map((e) => ({
            id_edp: Number(e.id_edp),
            numero_edp: e.numero_edp,
            estado_edp: e.estado_edp,
            monto_neto: Number(e.monto_neto || 0),
            dte_count: Number(e.dte_count || 0),
            folio_factura_erp: e.folio_factura_erp || null
          })),
          bloqueado_por_dte: bloqueadoDte
        };
      } catch (edpRevErr) {
        console.warn('[ITS] Advertencia consultando resumen_edp_reversa:', edpRevErr.message);
      }

      return res.status(200).json({
        success: true,
        data: {
          its,
          id_flow: idFlow,
          estado_its: its?.estado_its || 'BORRADOR',
          pasos,
          puede_firmar: puedeFirmar,
          motivo_bloqueo_firma: motivoBloqueoFirma,
          motivos_rechazo: motivosRes.rows,
          historial_reversas: historialReversas,
          resumen_edp_reversa: resumenEdpReversa
        }
      });
    } catch (error) {
      console.error('[ITS] Error consultando flujo ITS:', error);
      return res.status(500).json({ success: false, message: 'Error interno consultando flujo', error: error.message });
    }
  },

  // 5. Firma o rechazo electrónico FES con PIN
  async firmarFesITS(req, res) {
    const client = await pool.connect();
    try {
      const authUser = await verificarUsuarioJwtRequest(req, client);
      if (!authUser) {
        return res.status(401).json({
          success: false,
          code: 'NO_AUTENTICADO',
          message: 'Autenticación JWT requerida para firmar o devolver el ITS.'
        });
      }

      const { id_proyecto, aprueba_rechaza, id_motivo_rechazo, observaciones } = req.body;
      let id_its = req.body.id_its;
      const id_user = authUser.id_user;
      const pass_fes = req.body.pass_hash_fes || req.body.pass_fes;

      if (!id_its && id_proyecto) {
        const findIts = await client.query(`
          SELECT id_its FROM tits_informe_termino
          WHERE id_proyecto = $1
          ORDER BY
            CASE WHEN UPPER(COALESCE(estado_its, '')) IN ('BORRADOR', 'EN_CORRECCION', 'EN_REVISION_OPERACIONES', 'EN_REVISION_CONTABILIDAD') THEN 0 ELSE 1 END ASC,
            id_its DESC
          LIMIT 1
        `, [id_proyecto]);
        if (findIts.rows.length > 0) id_its = findIts.rows[0].id_its;
      }

      if (!id_proyecto || !id_user || !pass_fes || !aprueba_rechaza) {
        return res.status(400).json({ success: false, message: 'Datos incompletos para procesar firma FES' });
      }

      await client.query('BEGIN');

      // 1. Validar usuario y PIN FES
      const userRes = await client.query(`
        SELECT id_user, name_frst, apellido_pat, email, pass_hash_fes 
        FROM tsec_users 
        WHERE id_user = $1;
      `, [id_user]);

      if (userRes.rows.length === 0) {
        await client.query('ROLLBACK');
        return res.status(404).json({ success: false, message: 'Usuario no encontrado' });
      }

      const usuario = userRes.rows[0];
      if (!usuario.pass_hash_fes) {
        await client.query('ROLLBACK');
        return res.status(400).json({ success: false, message: 'El usuario no tiene un PIN FES enrolado' });
      }

      if (pass_fes !== usuario.pass_hash_fes) {
        await client.query('ROLLBACK');
        return res.status(401).json({ success: false, message: 'PIN de firma FES incorrecto' });
      }

      // 2. Obtener ITS
      const itsRes = await client.query(`
        SELECT * FROM tits_informe_termino 
        WHERE id_its = $1 FOR UPDATE;
      `, [id_its]);

      if (itsRes.rows.length === 0) {
        await client.query('ROLLBACK');
        return res.status(404).json({ success: false, message: 'Informe ITS no encontrado' });
      }
      let its = itsRes.rows[0];

      // 3. Si no tiene flujo instanciado, instanciar Template 90
      let idFlow = its.id_flow;
      if (!idFlow) {
        const flowIns = await client.query(`
          INSERT INTO tflw_flows (id_flow_tmpl, flow_tmpl_fase, fecha_creacion, fecha_inicio)
          VALUES (90, 'EN PROCESO', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
          RETURNING id_flow;
        `);
        idFlow = flowIns.rows[0].id_flow;

        const tmplSteps = await client.query(`
          SELECT * FROM tflw_template_steps 
          WHERE id_flow_tmpl = 90 
          ORDER BY flow_tmpl_step_orden ASC;
        `);

        for (const ts of tmplSteps.rows) {
          const stEstado = ts.flow_tmpl_step_orden === 1 ? 'PENDIENTE' : 'EN ESPERA';
          const stUser = ts.flow_tmpl_step_orden === 1 ? id_user : null;
          await client.query(`
            INSERT INTO tflw_flow_steps (
              id_flow, id_flow_tmpl_step, flow_tmpl_step_orden, flow_tmpl_step_fase, estado, id_rol, id_user, flag_flow_fin, flag_equipo, flow_step_event
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, false, 'CREADO');
          `, [idFlow, ts.id_flow_tmpl_step, ts.flow_tmpl_step_orden, ts.flow_tmpl_step_fase, stEstado, ts.id_rol, stUser, ts.flag_flow_fin]);
        }

        await client.query(`
          UPDATE tits_informe_termino 
          SET id_flow = $1, fecha_actualizacion = CURRENT_TIMESTAMP 
          WHERE id_its = $2;
        `, [idFlow, id_its]);
      }

      // 4. Buscar el paso actual en estado PENDIENTE
      const pasoPendRes = await client.query(`
        SELECT * FROM tflw_flow_steps 
        WHERE id_flow = $1 AND estado = 'PENDIENTE' 
        ORDER BY flow_tmpl_step_orden ASC LIMIT 1 
        FOR UPDATE;
      `, [idFlow]);

      if (pasoPendRes.rows.length === 0) {
        await client.query('ROLLBACK');
        return res.status(400).json({ success: false, message: 'No hay pasos pendientes de aprobación para este ITS' });
      }

      const pasoActual = pasoPendRes.rows[0];
      const orden = pasoActual.flow_tmpl_step_orden;

      // REQ-1267: Validación simétrica en servidor (RBAC estricto [1, 32] / [1, 33], exclusión SECRETARIA 38 y SoD Paso 1 != Paso 2)
      const paso1Res = await client.query(`
        SELECT st.id_user, f.id_user AS id_user_fes
        FROM tflw_flow_steps st
        LEFT JOIN tfes_signatures f ON st.id_fes = f.id_fes
        WHERE st.id_flow = $1 AND st.flow_tmpl_step_orden = 1
        LIMIT 1;
      `, [idFlow]);
      const paso1UserId = paso1Res.rows[0]?.id_user_fes || paso1Res.rows[0]?.id_user || null;

      const evalPerm = await evaluarPermisoFirmaPasoITS(client, {
        idUser: id_user,
        orden,
        its,
        paso1UserId
      });
      if (!evalPerm.permitido) {
        await client.query('ROLLBACK');
        return res.status(403).json({
          success: false,
          code: evalPerm.code,
          message: evalPerm.motivo
        });
      }

      const uuidValidacion = crypto.randomUUID();
      const codigoValidacionFmt = `FES-ITS-${id_its}-${orden}-${uuidValidacion.replace(/-/g, '').slice(0, 8).toUpperCase()}`;

      // 5. Procesar según APRUEBA o RECHAZA
      if (aprueba_rechaza === 'APRUEBA') {
        const fesIns = await client.query(`
          INSERT INTO tfes_signatures (
            id_flow_stp, id_flow, id_user, codigo_validacion, observaciones, aprueba_rechaza, metodo_autenticacion, fecha_firma
          ) VALUES ($1, $2, $3, $4, $5, 'APRUEBA', 'PIN_FES_OTP', CURRENT_TIMESTAMP)
          RETURNING id_fes;
        `, [pasoActual.id_flow_stp, idFlow, id_user, uuidValidacion, observaciones || 'Aprobado conforme']);
        const idFes = fesIns.rows[0].id_fes;

        await client.query(`
          UPDATE tflw_flow_steps SET
            estado = 'APROBADO',
            id_fes = $1,
            flow_step_obs = $2,
            id_user = $3,
            flow_step_event = 'APROBADO',
            fecha_event = CURRENT_TIMESTAMP
          WHERE id_flow_stp = $4;
        `, [idFes, observaciones || 'Aprobado', id_user, pasoActual.id_flow_stp]);

        let nuevoEstadoIts = '';

        if (orden === 1) {
          nuevoEstadoIts = 'EN_REVISION_OPERACIONES';
          await client.query(`
            UPDATE tflw_flow_steps SET estado = 'PENDIENTE'
            WHERE id_flow = $1 AND flow_tmpl_step_orden = 2;
          `, [idFlow]);
          await client.query(`
            UPDATE tflw_flow_steps SET estado = 'EN ESPERA', id_fes = NULL
            WHERE id_flow = $1 AND flow_tmpl_step_orden > 2 AND estado = 'RECHAZADO';
          `, [idFlow]);

          await client.query(`
            UPDATE tits_informe_termino SET
              estado_its = $1,
              id_user_elaborado = $2,
              fecha_elaborado = CURRENT_TIMESTAMP,
              codigo_validacion_fes = $3,
              fecha_actualizacion = CURRENT_TIMESTAMP
            WHERE id_its = $4;
          `, [nuevoEstadoIts, id_user, codigoValidacionFmt, id_its]);

          // Notificar a Jefatura de Operaciones + Analista (Yiara Mendoza) + Gerencia
          try {
            const destRes = await client.query(`
              SELECT DISTINCT u.id_user, u.email, u.movil as fono, u.name_frst, u.apellido_pat 
              FROM tsec_users u
              LEFT JOIN tsec_user_roles ur ON u.id_user = ur.id_user
              WHERE (
                ur.id_rol = 32
                OR u.id_user IN (57, 19, 65)
                OR LOWER(u.email) = 'ymendoza@arriendosanpablo.cl'
              ) AND COALESCE(u.activo, true) = true;
            `);

            for (const d of destRes.rows) {
              const nombreJefe = `${d.name_frst || ''} ${d.apellido_pat || ''}`.trim() || 'Jefatura de Operaciones';
              const wspMsg = `📋 *Grúas San Pablo — V°B° de ITS Requerido*\n\n¡Hola ${nombreJefe}! El Analista ${usuario.name_frst} ${usuario.apellido_pat || ''} ha completado la liquidación del servicio:\n\n📄 *Folio ITS:* ${its.folio_its}\n🏢 *Proyecto:* N° ${id_proyecto}\n💰 *Venta Neta:* $${Number(its.total_ingresos_facturables || 0).toLocaleString('es-CL')}\n📊 *Margen:* ${its.margen_porcentaje || 0}%\n\n📲 *Revisa y visa con tu PIN FES aquí:*`;

              await notificacionService.despacharNotificacion({
                evento: 'ITS_ELABORADO_VB_JEFATURA',
                canales: d.fono ? ['EMAIL', 'WHATSAPP'] : ['EMAIL'],
                destinatario: {
                  nombre: nombreJefe,
                  email: d.email,
                  telefono: d.fono
                },
                deepLink: {
                  tipoApp: 'WEB',
                  ruta: 'crm',
                  params: { id_proyecto, subtab: 'liquidacion', paso: 'its' }
                },
                emailData: {
                  asunto: `[GSP] V°B° Requerido: ${its.folio_its} (Proyecto #${id_proyecto})`,
                  titulo: `ITS Elaborado y Listo para V°B°: ${its.folio_its}`,
                  subtitulo: `El Analista ${usuario.name_frst} ${usuario.apellido_pat || ''} ha completado la liquidación`,
                  contenido: `<p>El Informe de Término de Servicio <strong>${its.folio_its}</strong> para el proyecto <strong>#${id_proyecto}</strong> ha sido liquidado y firmado. Requiere la revisión técnica y V°B° de Operaciones con PIN FES para avanzar a Contabilidad.</p>
                  <ul>
                    <li><strong>Venta Neta Facturable:</strong> $${Number(its.total_ingresos_facturables || 0).toLocaleString('es-CL')} CLP</li>
                    <li><strong>Costos Directos:</strong> $${Number(its.total_costos_operacionales || 0).toLocaleString('es-CL')} CLP</li>
                    <li><strong>Margen Operacional:</strong> ${its.margen_porcentaje || 0}%</li>
                  </ul>`,
                  botonTexto: 'VER Y REVISAR ITS'
                },
                wspData: {
                  mensaje: wspMsg
                }
              });
            }

            // Confirmación al Analista
            if (usuario.email && !destRes.rows.some(r => r.email === usuario.email)) {
              notificacionService.despacharEmailSmtp({
                para: usuario.email,
                asunto: `[GSP] Confirmación: Has elaborado el ITS ${its.folio_its}`,
                titulo: `ITS ${its.folio_its} Enviado a Revisión`,
                subtitulo: `Tu liquidación fue firmada y enviada a Jefatura de Operaciones`,
                contenido: `<p>Has firmado exitosamente el ITS <strong>${its.folio_its}</strong>. Jefatura de Operaciones ha sido notificada para su aprobación.</p>`,
                botonTexto: 'VER ESTADO',
                botonUrl: notificacionService.construirDeepLink({
                  tipoApp: 'WEB',
                  ruta: 'crm',
                  params: { id_proyecto, subtab: 'liquidacion', paso: 'its' }
                })
              }).catch(e => console.warn('[ITS Mail] Error confirmando analista:', e.message));
            }
          } catch (eMail) {
            console.warn('[ITS Mail] Error notificando paso 1:', eMail.message);
          }

        } else if (orden === 2) {
          nuevoEstadoIts = 'EN_REVISION_CONTABILIDAD';
          await client.query(`
            UPDATE tflw_flow_steps SET estado = 'PENDIENTE'
            WHERE id_flow = $1 AND flow_tmpl_step_orden = 3;
          `, [idFlow]);

          await client.query(`
            UPDATE tits_informe_termino SET
              estado_its = $1,
              id_user_aprobado = $2,
              fecha_aprobado = CURRENT_TIMESTAMP,
              codigo_validacion_fes = $3,
              fecha_actualizacion = CURRENT_TIMESTAMP
            WHERE id_its = $4;
          `, [nuevoEstadoIts, id_user, codigoValidacionFmt, id_its]);

          // Sincronizar estado en tpry_proyecto: Actualizar snapshot its_v1 (concluido: false) sin elevar id_proyecto_estado antes de conclusión definitiva
          await client.query(`
            UPDATE tpry_proyecto SET
              json_field = jsonb_set(
                jsonb_set(
                  COALESCE(json_field, '{}'::jsonb),
                  '{its_v1}',
                  $1::jsonb
                ),
                '{estado_its}',
                to_jsonb($2::text)
              )
            WHERE id_proyecto = $3;
          `, [
            JSON.stringify({ id_its, folio_its: its.folio_its, estado: nuevoEstadoIts, concluido: false, fecha_aprobado_operaciones: new Date().toISOString() }),
            nuevoEstadoIts,
            id_proyecto
          ]);

          // Notificar a Contabilidad (Maritza) + Analista + Gerencia
          try {
            const destRes = await client.query(`
              SELECT DISTINCT u.id_user, u.email, u.movil as fono, u.name_frst, u.apellido_pat 
              FROM tsec_users u
              LEFT JOIN tsec_user_roles ur ON u.id_user = ur.id_user
              WHERE (ur.id_rol = 33 OR u.id_user IN (61, 19)) AND COALESCE(u.activo, true) = true;
            `);

            for (const d of destRes.rows) {
              const nombreContable = `${d.name_frst || ''} ${d.apellido_pat || ''}`.trim() || 'Contabilidad';
              const wspMsg = `💼 *Grúas San Pablo — Recepción Contable Requerida*\n\n¡Hola ${nombreContable}! El Informe de Término de Servicio cuenta con V°B° de Operaciones (${usuario.name_frst} ${usuario.apellido_pat || ''}):\n\n📄 *Folio ITS:* ${its.folio_its}\n🏢 *Proyecto:* N° ${id_proyecto}\n\n📲 *Confirma la recepción contable aquí:*`;

              await notificacionService.despacharNotificacion({
                evento: 'ITS_APROBADO_CONTABILIDAD',
                canales: d.fono ? ['EMAIL', 'WHATSAPP'] : ['EMAIL'],
                destinatario: {
                  nombre: nombreContable,
                  email: d.email,
                  telefono: d.fono
                },
                deepLink: {
                  tipoApp: 'WEB',
                  ruta: 'crm',
                  params: { id_proyecto, subtab: 'liquidacion', paso: 'its' }
                },
                emailData: {
                  asunto: `[GSP] Recepción Contable Requerida: ${its.folio_its}`,
                  titulo: `ITS Aprobado por Jefatura: ${its.folio_its}`,
                  subtitulo: `Visado por ${usuario.name_frst} ${usuario.apellido_pat || ''} — Listo para recepción contable`,
                  contenido: `<p>El Informe <strong>${its.folio_its}</strong> cuenta con V°B° conforme de Operaciones. Por favor confirma la recepción contable para autorizar el Estado de Pago y Facturación.</p>
                  <ul>
                    <li><strong>Monto a Facturar:</strong> $${Number(its.total_ingresos_facturables || 0).toLocaleString('es-CL')} CLP</li>
                    <li><strong>Margen Final:</strong> ${its.margen_porcentaje || 0}%</li>
                  </ul>`,
                  botonTexto: 'REVISAR CONTABILIDAD'
                },
                wspData: {
                  mensaje: wspMsg
                }
              });
            }

            // Notificar al Analista que elaboró
            if (its.id_user_elaborado && its.id_user_elaborado !== id_user) {
              const analistaUser = await client.query('SELECT email, name_frst FROM tsec_users WHERE id_user = $1', [its.id_user_elaborado]);
              if (analistaUser.rows.length > 0 && analistaUser.rows[0].email) {
                notificacionService.despacharEmailSmtp({
                  para: analistaUser.rows[0].email,
                  asunto: `[GSP] ✅ ITS ${its.folio_its} Aprobado por Operaciones`,
                  titulo: `ITS ${its.folio_its} Aprobado`,
                  subtitulo: `Visado conforme por Jefatura de Operaciones`,
                  contenido: `<p>El ITS que elaboraste para el proyecto #${id_proyecto} ha sido aprobado por Jefatura y pasó a Contabilidad.</p>`,
                  botonTexto: 'VER ESTADO',
                  botonUrl: notificacionService.construirDeepLink({
                    tipoApp: 'WEB',
                    ruta: 'crm',
                    params: { id_proyecto, subtab: 'liquidacion', paso: 'edp' }
                  })
                }).catch(e => console.warn('[ITS Mail] Error notificando analista paso 2:', e.message));
              }
            }
          } catch (eMail) {
            console.warn('[ITS Mail] Error notificando paso 2:', eMail.message);
          }

        } else if (orden === 3) {
          nuevoEstadoIts = 'CONCLUIDO';
          await client.query(`
            UPDATE tflw_flows SET flow_tmpl_fase = 'FINALIZADO', fecha_cierre = CURRENT_TIMESTAMP WHERE id_flow = $1;
          `, [idFlow]);

          await client.query(`
            UPDATE tits_informe_termino SET
              estado_its = $1,
              id_user_recibido = $2,
              fecha_recibido = CURRENT_TIMESTAMP,
              codigo_validacion_fes = $3,
              fecha_actualizacion = CURRENT_TIMESTAMP
            WHERE id_its = $4;
          `, [nuevoEstadoIts, id_user, codigoValidacionFmt, id_its]);

          // REQ-1256 (Opción B - Cero cierres autónomos): Ningún ITS cierra operativamente la OT (5 -> 6) ni cierra viajes.
          // El cierre operativo lo ejecuta exclusivamente Control de Gestión (Yiara) / Admin con el botón verde.
          const modalidadIts = String(its.modalidad_cierre || 'PARCIAL_MENSUAL').toUpperCase();
          await client.query(`
            UPDATE tpry_proyecto SET
              json_field = jsonb_set(
                jsonb_set(
                  COALESCE(json_field, '{}'::jsonb),
                  '{its_v1}',
                  $1::jsonb
                ),
                '{estado_its}',
                to_jsonb($2::text)
              )
            WHERE id_proyecto = $3;
          `, [
            JSON.stringify({
              id_its,
              folio_its: its.folio_its,
              estado: nuevoEstadoIts,
              modalidad_cierre: modalidadIts,
              concluido: true,
              fecha_recibido_contabilidad: new Date().toISOString()
            }),
            nuevoEstadoIts,
            id_proyecto
          ]);

          // REQ-1266: No abrir automáticamente ciclo -002 al concluir Paso 3; el usuario lo abre explícitamente con "+ Nuevo Ciclo ITS".

          // Notificar únicamente a los 4 roles canónicos definidos:
          // 1. Analista elaborador (its.id_user_elaborado)
          // 2. Jefatura que visó (its.id_user_aprobado / logistica@arriendosanpablo.cl)
          // 3. Contabilidad (usuario firmante / mseguel@arriendosanpablo.cl)
          // 4. Comercial dueño de la OT (proyecto.id_usuario_creacion)
          try {
            const destRes = await client.query(`
              SELECT DISTINCT u.id_user, u.email, u.movil as fono, u.name_frst, u.apellido_pat 
              FROM tsec_users u
              WHERE (
                u.id_user IN (
                  SELECT UNNEST(ARRAY[
                    $1::integer,
                    $2::integer,
                    $3::integer,
                    (SELECT id_usuario_creacion FROM tpry_proyecto WHERE id_proyecto = $4)
                  ])
                )
                OR u.email IN ('mseguel@arriendosanpablo.cl', 'logistica@arriendosanpablo.cl')
              )
              AND COALESCE(u.activo, true) = true
              AND u.email IS NOT NULL;
            `, [its.id_user_elaborado || null, its.id_user_aprobado || null, id_user || null, id_proyecto]);

            for (const d of destRes.rows) {
              const nombreDest = `${d.name_frst || ''} ${d.apellido_pat || ''}`.trim() || 'Equipo GSP';
              const wspMsg = `🎉 *Grúas San Pablo — ITS Concluido y EDP Autorizado*\n\n¡Hola ${nombreDest}! El Informe de Término de Servicio ha sido recibido conforme por Contabilidad (${usuario.name_frst} ${usuario.apellido_pat || ''}):\n\n📄 *Folio ITS:* ${its.folio_its}\n🏢 *Proyecto:* N° ${id_proyecto}\n💰 *Monto Autorizado:* $${Number(its.total_ingresos_facturables || 0).toLocaleString('es-CL')} CLP\n\n🔓 *El Estado de Pago (EDP) ha sido liberado para cobro y facturación:*`;

              await notificacionService.despacharNotificacion({
                evento: 'ITS_CONCLUIDO_EDP_AUTORIZADO',
                canales: d.fono ? ['EMAIL', 'WHATSAPP'] : ['EMAIL'],
                destinatario: {
                  nombre: nombreDest,
                  email: d.email,
                  telefono: d.fono
                },
                deepLink: {
                  tipoApp: 'WEB',
                  ruta: 'crm',
                  params: { id_proyecto, subtab: 'liquidacion', paso: 'edp' }
                },
                emailData: {
                  asunto: `[GSP] 🎉 ITS Concluido y EDP Desbloqueado: ${its.folio_its}`,
                  titulo: `Liquidación Concluida Conforme: ${its.folio_its}`,
                  subtitulo: `Recibido por Contabilidad (${usuario.name_frst} ${usuario.apellido_pat || ''}) — Listo para Facturar`,
                  contenido: `<p>El circuito de firmas del Informe de Término de Servicio <strong>${its.folio_its}</strong> ha concluido exitosamente.</p>
                  <div style="background: #064e3b15; border: 1px solid #05966940; border-radius: 8px; padding: 12px; margin: 12px 0; color: #a7f3d0;">
                    🔓 <strong>Candado Criptográfico Liberado:</strong> La Carátula Oficial de Estado de Pago (EDP) ha sido desbloqueada para envío al cliente y emisión de Factura DTE.
                  </div>
                  <ul>
                    <li><strong>Venta Neta:</strong> $${Number(its.total_ingresos_facturables || 0).toLocaleString('es-CL')} CLP</li>
                    <li><strong>Utilidad Bruta:</strong> $${Number(its.utilidad_bruta || 0).toLocaleString('es-CL')} CLP</li>
                    <li><strong>Margen Operacional:</strong> ${its.margen_porcentaje || 0}%</li>
                  </ul>`,
                  botonTexto: 'VER EDP Y FACTURAR'
                },
                wspData: {
                  mensaje: wspMsg
                }
              });
            }
          } catch (eMail) {
            console.warn('[ITS Mail] Error notificando conclusión paso 3:', eMail.message);
          }
        }

        await client.query('COMMIT');
        return res.status(200).json({
          success: true,
          message: `Paso ${orden} aprobado exitosamente mediante FES`,
          estado_its: nuevoEstadoIts,
          codigo_validacion: codigoValidacionFmt
        });

      } else if (aprueba_rechaza === 'RECHAZA') {
        if (!id_motivo_rechazo || !observaciones || !observaciones.trim()) {
          await client.query('ROLLBACK');
          return res.status(400).json({
            success: false,
            message: 'Para rechazar el ITS es obligatorio indicar el motivo de rechazo y detallar las observaciones.'
          });
        }

        const fesIns = await client.query(`
          INSERT INTO tfes_signatures (
            id_flow_stp, id_flow, id_user, codigo_validacion, observaciones, aprueba_rechaza, id_motivo_rechazo, metodo_autenticacion, fecha_firma
          ) VALUES ($1, $2, $3, $4, $5, 'RECHAZA', $6, 'PIN_FES_OTP', CURRENT_TIMESTAMP)
          RETURNING id_fes;
        `, [pasoActual.id_flow_stp, idFlow, id_user, uuidValidacion, observaciones, id_motivo_rechazo]);
        const idFes = fesIns.rows[0].id_fes;

        await client.query(`
          UPDATE tflw_flow_steps SET
            estado = 'RECHAZADO',
            id_fes = $1,
            id_motivo_rechazo = $2,
            flow_step_obs = $3,
            id_user = $4,
            flow_step_event = 'RECHAZADO',
            fecha_event = CURRENT_TIMESTAMP
          WHERE id_flow_stp = $5;
        `, [idFes, id_motivo_rechazo, observaciones, id_user, pasoActual.id_flow_stp]);

        await client.query(`
          UPDATE tits_informe_termino SET
            estado_its = 'EN_CORRECCION',
            fecha_actualizacion = CURRENT_TIMESTAMP
          WHERE id_its = $1;
        `, [id_its]);

        // Sincronizar estado en tpry_proyecto (estado_its = 'EN_CORRECCION', its_v1.concluido = false) para evitar estados fantasma
        await client.query(`
          UPDATE tpry_proyecto SET
            json_field = jsonb_set(
              jsonb_set(
                COALESCE(json_field, '{}'::jsonb),
                '{its_v1}',
                jsonb_build_object(
                  'id_its', $1::integer,
                  'folio_its', $2::text,
                  'estado', 'EN_CORRECCION',
                  'concluido', false,
                  'fecha_rechazo', CURRENT_TIMESTAMP
                )
              ),
              '{estado_its}',
              to_jsonb('EN_CORRECCION'::text)
            )
          WHERE id_proyecto = $3;
        `, [id_its, its.folio_its, id_proyecto]);

        // Reabrir Paso 1 para el analista
        await client.query(`
          UPDATE tflw_flow_steps SET estado = 'PENDIENTE', id_fes = NULL
          WHERE id_flow = $1 AND flow_tmpl_step_orden = 1;
        `, [idFlow]);

        // Resetear otros pasos a EN ESPERA
        await client.query(`
          UPDATE tflw_flow_steps SET estado = 'EN ESPERA', id_fes = NULL
          WHERE id_flow = $1 AND flow_tmpl_step_orden > 1 AND id_flow_stp <> $2;
        `, [idFlow, pasoActual.id_flow_stp]);

        // Despachar alerta omnicanal al Analista para corrección
        try {
          const analistaRes = await client.query(`
            SELECT u.id_user, u.email, u.movil as fono, u.name_frst, u.apellido_pat, m.motivo_rechazo
            FROM tits_informe_termino its
            JOIN tsec_users u ON its.id_user_elaborado = u.id_user
            LEFT JOIN tflw_motivo_rechazo m ON m.id_motivo_rechazo = $1
            WHERE its.id_its = $2;
          `, [id_motivo_rechazo, id_its]);

          if (analistaRes.rows.length > 0) {
            const an = analistaRes.rows[0];
            const nombreAnalista = `${an.name_frst || ''} ${an.apellido_pat || ''}`.trim() || 'Analista Operativo';
            const causalRechazo = an.motivo_rechazo || 'Inconsistencia detectada';
            const wspMsg = `⚠️ *Grúas San Pablo — ITS Devuelto para Corrección*\n\n¡Hola ${nombreAnalista}! El Informe de Término de Servicio fue rechazado por ${usuario.name_frst} ${usuario.apellido_pat || ''}:\n\n📄 *Folio ITS:* ${its.folio_its}\n🚫 *Causal:* ${causalRechazo}\n💬 *Observaciones:* ${observaciones}\n\n📲 *Ingresa a corregir el ITS aquí:*`;

            await notificacionService.despacharNotificacion({
              evento: 'ITS_RECHAZADO_CORRECCION',
              canales: an.fono ? ['EMAIL', 'WHATSAPP'] : ['EMAIL'],
              destinatario: {
                nombre: nombreAnalista,
                email: an.email,
                telefono: an.fono
              },
              deepLink: {
                tipoApp: 'WEB',
                ruta: 'crm',
                params: { id_proyecto, subtab: 'liquidacion', paso: 'its' }
              },
              emailData: {
                asunto: `[GSP ALERTA] ITS Devuelto para Corrección: ${its.folio_its}`,
                titulo: `⚠️ ITS Rechazado: ${its.folio_its}`,
                subtitulo: `Rechazado por ${usuario.name_frst} ${usuario.apellido_pat || ''}`,
                contenido: `
                  <p>El Informe de Término de Servicio <strong>${its.folio_its}</strong> ha sido devuelto para corrección.</p>
                  <div style="background: rgba(225, 29, 72, 0.1); border-left: 4px solid #e11d48; padding: 12px; margin: 15px 0;">
                    <strong>Causal:</strong> ${causalRechazo}<br>
                    <strong>Observaciones:</strong> ${observaciones}
                  </div>
                  <p>Por favor ingresa a la plataforma para ajustar las jornadas o costos directos y reemitir el documento.</p>
                `,
                botonTexto: 'SUBSANAR ITS EN PLATAFORMA'
              },
              wspData: {
                mensaje: wspMsg
              }
            });
          }
        } catch (eMail) {
          console.warn('[ITS Mail] Error notificando rechazo:', eMail.message);
        }

        await client.query('COMMIT');
        return res.status(200).json({
          success: true,
          message: 'ITS rechazado y retornado al analista operativo para corrección',
          estado_its: 'EN_CORRECCION'
        });
      } else {
        await client.query('ROLLBACK');
        return res.status(400).json({ success: false, message: 'Acción de firma no reconocida' });
      }

    } catch (error) {
      await client.query('ROLLBACK');
      console.error('[ITS] Error en firmarFesITS:', error);
      return res.status(500).json({ success: false, message: 'Error interno en firma FES', error: error.message });
    } finally {
      client.release();
    }
  },

  // Fallback compatibilidad previa
  async firmarPasoITS(req, res) {
    return itsController.firmarFesITS(req, res);
  },

  // 6. Reversión controlada y auditable de ITS Concluido (DEV-17 / SPEC-046 §15 — SOLO ADMIN + PIN FES)
  async reversarITS(req, res) {
    const client = await pool.connect();
    let txStarted = false;
    try {
      const authUser = await verificarUsuarioJwtRequest(req, client);
      if (!authUser) {
        return res.status(401).json({
          success: false,
          code: 'NO_AUTENTICADO',
          message: 'Autenticación JWT requerida para ejecutar una reversión controlada.'
        });
      }
      if (!esUsuarioSoloAdmin(authUser)) {
        return res.status(403).json({
          success: false,
          code: 'SOLO_ADMIN_AUTORIZADO',
          message: 'Permiso denegado: únicamente el perfil Administrador está autorizado para reversar un ITS cerrado.'
        });
      }

      const idProyectoParam = Number(req.params.id_proyecto || req.body?.id_proyecto || 0);
      const idItsBody = req.body?.id_its ? Number(req.body.id_its) : null;
      const motivoLimpio = String(req.body?.motivo || '').trim();
      const passFes = String(req.body?.pass_fes || req.body?.pass_hash_fes || '').trim();
      const afectarEdp = Boolean(req.body?.afectar_edp === true || req.body?.afectar_edp === 'true');
      const idEdpTarget = req.body?.id_edp ? Number(req.body.id_edp) : null;

      if (motivoLimpio.length < 10) {
        return res.status(400).json({
          success: false,
          code: 'MOTIVO_OBLIGATORIO',
          message: 'Debe ingresar un motivo detallado de reversión (mínimo 10 caracteres).'
        });
      }
      if (!passFes) {
        return res.status(401).json({
          success: false,
          code: 'PIN_FES_INCORRECTO',
          message: 'Debe ingresar su PIN FES de 4 dígitos para autorizar la reversión.'
        });
      }

      await client.query('BEGIN');
      txStarted = true;

      const userRes = await client.query(
        'SELECT id_user, name_frst, apellido_pat, email, rut, pass_hash_fes FROM tsec_users WHERE id_user = $1',
        [authUser.id_user]
      );
      if (userRes.rows.length === 0) {
        await client.query('ROLLBACK');
        txStarted = false;
        return res.status(401).json({ success: false, code: 'NO_AUTENTICADO', message: 'Usuario ejecutor no encontrado.' });
      }
      const adminRow = userRes.rows[0];
      const nombreAdminFes = `${adminRow.name_frst || ''} ${adminRow.apellido_pat || ''}`.trim() || adminRow.email || `ID #${authUser.id_user}`;
      const emailAdminFes = adminRow.email || authUser.email || 'sin correo';
      if (!adminRow.pass_hash_fes) {
        await client.query('ROLLBACK');
        txStarted = false;
        return res.status(400).json({
          success: false,
          code: 'SIN_PIN_FES',
          message: `La cuenta activa ${nombreAdminFes} (${emailAdminFes}) no tiene un PIN FES enrolado. Enrole su PIN de 4 dígitos en Mi Perfil / Enrolamiento FES.`
        });
      }
      const pinValidoFes = await verificarPinFesContraHash(passFes, adminRow.pass_hash_fes);
      if (!pinValidoFes) {
        await client.query('ROLLBACK');
        txStarted = false;
        return res.status(401).json({
          success: false,
          code: 'PIN_INVALIDO',
          message: `PIN de firma FES incorrecto para la sesión activa de ${nombreAdminFes} (${emailAdminFes}). Verifique el PIN enrolado en esta cuenta.`
        });
      }

      let itsQueryRes;
      if (idItsBody) {
        itsQueryRes = await client.query(
          'SELECT * FROM tits_informe_termino WHERE id_its = $1 FOR UPDATE',
          [idItsBody]
        );
      } else if (idProyectoParam > 0) {
        itsQueryRes = await client.query(
          'SELECT * FROM tits_informe_termino WHERE id_proyecto = $1 ORDER BY id_its DESC LIMIT 1 FOR UPDATE',
          [idProyectoParam]
        );
      } else {
        await client.query('ROLLBACK');
        txStarted = false;
        return res.status(400).json({ success: false, code: 'ITS_NO_ENCONTRADO', message: 'Debe especificar id_proyecto o id_its.' });
      }

      if (!itsQueryRes || itsQueryRes.rows.length === 0) {
        await client.query('ROLLBACK');
        txStarted = false;
        return res.status(404).json({
          success: false,
          code: 'ITS_NO_ENCONTRADO',
          message: 'Informe de Término de Servicio (ITS) no encontrado.'
        });
      }

      const its = itsQueryRes.rows[0];
      const idProyecto = Number(its.id_proyecto);
      const estadoAnterior = String(its.estado_its || '').toUpperCase();
      if (!['CONCLUIDO', 'APROBADO', 'RECIBIDO_CONTABILIDAD'].includes(estadoAnterior)) {
        await client.query('ROLLBACK');
        txStarted = false;
        return res.status(409).json({
          success: false,
          code: 'ITS_NO_CONCLUIDO',
          message: `La reversión controlada solo aplica a un ITS Concluido (estado actual: ${its.estado_its}).`
        });
      }

      const proyRes = await client.query(
        `SELECT p.id_proyecto, p.codi_proyecto, p.nombre_proyecto, p.id_proyecto_estado,
                COALESCE(p.archivado_biblioteca, false) AS archivado_biblioteca,
                COALESCE(clt.razon_social, clt.name_empresa, 'Cliente') AS cliente_nombre
         FROM tpry_proyecto p
         LEFT JOIN tpar_empresas clt ON p.id_empresa_cliente = clt.id_empresa
         WHERE p.id_proyecto = $1
         FOR UPDATE OF p`,
        [idProyecto]
      );
      const proyecto = proyRes.rows[0] || { id_proyecto: idProyecto, codi_proyecto: `OT-${idProyecto}`, cliente_nombre: 'Cliente' };

      const edpsReversados = [];
      if (afectarEdp) {
        const edpsCheckRes = await client.query(
          `SELECT e.*,
                  u1.name_frst AS u1_name, u1.apellido_pat AS u1_apellido, u1.email AS u1_email, u1.rut AS u1_rut,
                  u2.name_frst AS u2_name, u2.apellido_pat AS u2_apellido, u2.email AS u2_email, u2.rut AS u2_rut,
                  COALESCE((SELECT COUNT(*) FROM tedp_factura_dte d WHERE d.id_edp = e.id_edp), 0)::int AS dte_count
           FROM tedp_estado_pago e
           LEFT JOIN tsec_users u1 ON e.id_user_firma_1 = u1.id_user
           LEFT JOIN tsec_users u2 ON e.id_user_firma_2 = u2.id_user
           WHERE e.id_proyecto = $1
             AND COALESCE(e.estado_edp, '') <> 'ANULADO'
             AND COALESCE(e.naturaleza_edp, 'DE_COBRO') = 'DE_COBRO'
             AND ($2::bigint IS NULL OR e.id_edp = $2::bigint)
           ORDER BY e.correlativo_edp DESC, e.id_edp DESC
           FOR UPDATE OF e`,
          [idProyecto, idEdpTarget]
        );

        const edpConDte = edpsCheckRes.rows.find((e) => {
          const cnt = Number(e.dte_count || 0);
          const folioHist = String(e.folio_factura_erp || '').trim();
          const tieneFolioCerrado = e.estado_edp === 'FACTURADO_CONFORME' && Boolean(folioHist && folioHist.toUpperCase() !== 'SERVICIO INTERNO');
          return cnt > 0 || tieneFolioCerrado;
        });

        if (edpConDte) {
          await client.query('ROLLBACK');
          txStarted = false;
          return res.status(409).json({
            success: false,
            code: 'EDP_CON_FACTURA_DTE',
            message: `Bloqueo por Candado Tributario: el EDP ${edpConDte.numero_edp} posee Factura DTE asociada. Desvincule primero la factura en el EDP o ejecute la reversa solo para costos internos.`
          });
        }

        for (const edpRow of edpsCheckRes.rows) {
          const estEdpPrev = String(edpRow.estado_edp || 'BORRADOR').toUpperCase();
          if (estEdpPrev === 'BORRADOR') continue;

          const codigoFesEdp = `FES-REV-EDP-${edpRow.id_edp}-${authUser.id_user}-${Date.now().toString(36).toUpperCase()}`;
          const snapEdp = {
            origen: 'CASCADE_REVERSA_ITS',
            id_its: Number(its.id_its),
            folio_its: its.folio_its,
            monto_neto: Number(edpRow.monto_neto || 0),
            monto_iva: Number(edpRow.monto_iva || 0),
            monto_total: Number(edpRow.monto_total || 0),
            firma_1: edpRow.id_user_firma_1
              ? {
                  id_user: Number(edpRow.id_user_firma_1),
                  nombre: `${edpRow.u1_name || ''} ${edpRow.u1_apellido || ''}`.trim() || edpRow.u1_email,
                  rut: edpRow.u1_rut || null,
                  email: edpRow.u1_email || null,
                  codigo_fes: edpRow.codigo_fes_1 || null,
                  fecha_firma: edpRow.fecha_firma_1 || null,
                  observaciones: edpRow.obs_firma_1 || null
                }
              : (edpRow.firma_1_analista || null),
            firma_2: edpRow.id_user_firma_2
              ? {
                  id_user: Number(edpRow.id_user_firma_2),
                  nombre: `${edpRow.u2_name || ''} ${edpRow.u2_apellido || ''}`.trim() || edpRow.u2_email,
                  rut: edpRow.u2_rut || null,
                  email: edpRow.u2_email || null,
                  codigo_fes: edpRow.codigo_fes_2 || null,
                  fecha_firma: edpRow.fecha_firma_2 || null,
                  observaciones: edpRow.obs_firma_2 || null
                }
              : (edpRow.firma_2_contabilidad || null)
          };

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
                 flujo_fes_json = NULL
             WHERE id_edp = $3`,
            [authUser.id_user, `[REVERSA ADMIN DESDE ITS] ${motivoLimpio}`, edpRow.id_edp]
          );

          await client.query(
            `INSERT INTO tcfg_reversa_documento_log (
               tipo_documento, id_proyecto, id_its, id_edp, folio_documento,
               nivel_reversa, estado_anterior, estado_nuevo, motivo,
               id_user_ejecutor, nombre_ejecutor, email_ejecutor, codigo_fes_reversa, snapshot_firmas_prev
             ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'BORRADOR', $8, $9, $10, $11, $12, $13::jsonb)`,
            [
              'EDP',
              idProyecto,
              its.id_its,
              edpRow.id_edp,
              edpRow.numero_edp || `EDP-${edpRow.id_edp}`,
              'ITS_CASCADE_EDP_A_BORRADOR',
              estEdpPrev,
              motivoLimpio,
              authUser.id_user,
              authUser.nombre_usuario,
              authUser.email || null,
              codigoFesEdp,
              JSON.stringify(snapEdp)
            ]
          );

          edpsReversados.push({
            id_edp: Number(edpRow.id_edp),
            numero_edp: edpRow.numero_edp,
            estado_anterior: estEdpPrev,
            estado_nuevo: 'BORRADOR'
          });
        }

        if (edpsReversados.length > 0 && Number(proyecto.id_proyecto_estado) === 7) {
          await client.query(
            'UPDATE tpry_proyecto SET id_proyecto_estado = 6 WHERE id_proyecto = $1 AND id_proyecto_estado = 7',
            [idProyecto]
          );
        }
      }

      // Capturar snapshot inmutable de las firmas FES previas del ITS
      let firmasPreviasFlow = [];
      let idFlow = its.id_flow;
      if (idFlow) {
        const prevSigRes = await client.query(
          `SELECT f.id_fes, f.id_flow_stp, f.id_user, f.codigo_validacion, f.fecha_firma,
                  f.aprueba_rechaza, f.observaciones, f.metodo_autenticacion,
                  st.flow_tmpl_step_orden AS paso_orden,
                  COALESCE(u.name_frst || ' ' || u.apellido_pat, u.email) AS nombre_firmante,
                  u.email AS email_firmante, u.rut AS rut_firmante
           FROM tfes_signatures f
           LEFT JOIN tflw_flow_steps st ON f.id_flow_stp = st.id_flow_stp
           LEFT JOIN tsec_users u ON f.id_user = u.id_user
           WHERE f.id_flow = $1
           ORDER BY f.id_fes ASC`,
          [idFlow]
        );
        firmasPreviasFlow = prevSigRes.rows || [];
      } else {
        const flowIns = await client.query(
          `INSERT INTO tflw_flows (id_survey, id_flow_tmpl, flow_tmpl_fase, fecha_creacion, fecha_inicio)
           VALUES ($1, 90, 'EN PROCESO', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
           RETURNING id_flow`,
          [its.id_its]
        );
        idFlow = flowIns.rows[0].id_flow;
        const tmplSteps = await client.query(
          'SELECT * FROM tflw_template_steps WHERE id_flow_tmpl = 90 ORDER BY flow_tmpl_step_orden ASC'
        );
        for (const st of tmplSteps.rows) {
          await client.query(
            `INSERT INTO tflw_flow_steps (
               id_flow, id_flow_tmpl_step, flow_tmpl_step_orden, flow_tmpl_step_fase,
               id_rol, flow_step_event, estado, flag_flow_fin
             ) VALUES ($1, $2, $3, $4, $5, 'FIRMA_ITS', $6, $7)`,
            [
              idFlow,
              st.id_flow_tmpl_step,
              st.flow_tmpl_step_orden,
              st.flow_tmpl_step_fase,
              st.id_rol,
              st.flow_tmpl_step_orden === 1 ? 'PENDIENTE' : 'EN ESPERA',
              st.flag_flow_fin
            ]
          );
        }
      }

      // Insertar evento REVERSA en tfes_signatures SIN borrar ninguna firma histórica previa
      const uuidReversaFes = crypto.randomUUID();
      await client.query(
        `INSERT INTO tfes_signatures (
           id_flow_stp, id_flow, id_user, codigo_validacion, observaciones,
           aprueba_rechaza, metodo_autenticacion, estado_firma, fecha_firma
         ) VALUES (NULL, $1, $2, $3, $4, 'REVERSA', 'PIN_FES_ADMIN', 'Reversado', CURRENT_TIMESTAMP)`,
        [idFlow, authUser.id_user, uuidReversaFes, `[REVERSA ADMIN] ${motivoLimpio}`]
      );

      // Reabrir flujo tflw_flows y reiniciar pasos 1 -> 2 -> 3 en tflw_flow_steps
      await client.query(
        `UPDATE tflw_flows
         SET flow_tmpl_fase = 'EN PROCESO',
             fecha_cierre = NULL
         WHERE id_flow = $1`,
        [idFlow]
      );

      await client.query(
        `UPDATE tflw_flow_steps
         SET estado = CASE WHEN flow_tmpl_step_orden = 1 THEN 'PENDIENTE' ELSE 'EN ESPERA' END,
             id_fes = NULL,
             id_motivo_rechazo = NULL,
             flow_step_obs = CASE WHEN flow_tmpl_step_orden = 1 THEN $2 ELSE NULL END,
             fecha_event = CURRENT_TIMESTAMP
         WHERE id_flow = $1`,
        [idFlow, `[REVERSA ADMIN] ${motivoLimpio}`]
      );

      const nuevaVersion = Number(its.version || 1) + 1;
      await client.query(
        `UPDATE tits_informe_termino
         SET estado_its = 'EN_CORRECCION',
             id_flow = $1,
             version = $2,
             id_user_elaborado = NULL,
             fecha_elaborado = NULL,
             id_user_aprobado = NULL,
             fecha_aprobado = NULL,
             id_user_recibido = NULL,
             fecha_recibido = NULL,
             codigo_validacion_fes = NULL,
             fecha_actualizacion = CURRENT_TIMESTAMP
         WHERE id_its = $3`,
        [idFlow, nuevaVersion, its.id_its]
      );

      if (Boolean(proyecto.archivado_biblioteca)) {
        await client.query(
          'UPDATE tpry_proyecto SET archivado_biblioteca = false WHERE id_proyecto = $1',
          [idProyecto]
        );
      }

      const codigoFesReversa = `FES-REV-ITS-${its.id_its}-${authUser.id_user}-${Date.now().toString(36).toUpperCase()}`;
      const snapshotItsPrev = {
        version_anterior: Number(its.version || 1),
        version_nueva: nuevaVersion,
        afectar_edp: afectarEdp,
        edps_reversados: edpsReversados,
        uuid_fes_signature: uuidReversaFes,
        cabecera_firmas_prev: {
          id_user_elaborado: its.id_user_elaborado || null,
          fecha_elaborado: its.fecha_elaborado || null,
          id_user_aprobado: its.id_user_aprobado || null,
          fecha_aprobado: its.fecha_aprobado || null,
          id_user_recibido: its.id_user_recibido || null,
          fecha_recibido: its.fecha_recibido || null,
          codigo_validacion_fes: its.codigo_validacion_fes || null
        },
        totales_prev: {
          total_ingresos_facturables: Number(its.total_ingresos_facturables || 0),
          total_costos_operacionales: Number(its.total_costos_operacionales || 0),
          utilidad_bruta: Number(its.utilidad_bruta || 0),
          margen_porcentaje: Number(its.margen_porcentaje || 0)
        },
        firmas_fes_flow: firmasPreviasFlow
      };

      const logInsRes = await client.query(
        `INSERT INTO tcfg_reversa_documento_log (
           tipo_documento, id_proyecto, id_its, id_edp, folio_documento,
           nivel_reversa, estado_anterior, estado_nuevo, motivo,
           id_user_ejecutor, nombre_ejecutor, email_ejecutor, codigo_fes_reversa, snapshot_firmas_prev
         ) VALUES (
           'ITS', $1, $2, NULL, $3,
           $4, $5, 'EN_CORRECCION', $6,
           $7, $8, $9, $10, $11::jsonb
         ) RETURNING id_reversa`,
        [
          idProyecto,
          its.id_its,
          its.folio_its || `ITS-${its.id_its}`,
          afectarEdp ? 'ITS_A_CORRECCION_CON_EDP' : 'ITS_A_CORRECCION_COSTOS_INTERNOS',
          estadoAnterior,
          motivoLimpio,
          authUser.id_user,
          authUser.nombre_usuario,
          authUser.email || null,
          codigoFesReversa,
          JSON.stringify(snapshotItsPrev)
        ]
      );
      const idReversaLog = logInsRes.rows[0]?.id_reversa;

      // Resolver destinatarios de correo (Control de Gestión + Contabilidad) antes de cerrar conexión
      const idsPrevios = [61, 65, 88, its.id_user_elaborado, its.id_user_recibido]
        .map((n) => Number(n))
        .filter((n) => !Number.isNaN(n) && n > 0);
      const destRes = await client.query(
        `SELECT DISTINCT LOWER(TRIM(u.email)) AS email
         FROM tsec_users u
         LEFT JOIN tsec_user_roles ur ON u.id_user = ur.id_user
         WHERE COALESCE(u.activo, true) = true
           AND u.email IS NOT NULL
           AND u.email LIKE '%@%'
           AND (
             u.id_user = ANY($1::int[])
             OR ur.id_rol IN (6, 33)
             OR u.email ILIKE 'controlflota@%'
             OR u.email ILIKE 'mseguel@%'
             OR u.email ILIKE 'crain@%'
           )`,
        [idsPrevios]
      );

      await client.query('COMMIT');
      txStarted = false;

      // Notificación exclusiva SOLO CORREO (PROHIBIDO WhatsApp)
      try {
        const paraSet = new Set([
          'controlflota@arriendosanpablo.cl',
          'mseguel@arriendosanpablo.cl'
        ]);
        for (const r of destRes.rows || []) {
          if (r.email && r.email.includes('@')) paraSet.add(r.email);
        }
        const ccList = authUser.email && authUser.email.includes('@') && !paraSet.has(authUser.email)
          ? [authUser.email]
          : [];
        const deepLinkIts = notificacionService.construirDeepLink({
          tipoApp: 'WEB',
          ruta: 'crm',
          params: { id_proyecto: idProyecto, subtab: 'liquidacion', paso: 'its' }
        });

        const mailRes = await notificacionService.despacharEmailSmtp({
          para: Array.from(paraSet),
          cc: ccList,
          asunto: `[GSP REVERSA FES] ITS ${its.folio_its} reabierto a Corrección (${proyecto.codi_proyecto})`,
          titulo: `ITS Reversado a Corrección: ${its.folio_its}`,
          subtitulo: `Ejecutado con PIN FES por Administrador: ${authUser.nombre_usuario}`,
          contenido: `
            <p>El Informe de Término de Servicio <strong>${its.folio_its}</strong> de la OT <strong>${proyecto.codi_proyecto}</strong> (Cliente: <strong>${proyecto.cliente_nombre}</strong>) ha sido reversado de forma controlada para ajuste y re-firma.</p>
            <div style="background:#fef3c7; border-left:4px solid #d97706; padding:12px; margin:14px 0; color:#78350f;">
              <strong>Transición:</strong> ${estadoAnterior} &rarr; EN_CORRECCION (Versión v${nuevaVersion})<br/>
              <strong>Alcance EDP:</strong> ${afectarEdp ? `Reabrió EDP(s) a BORRADOR (${edpsReversados.map((e) => e.numero_edp).join(', ') || 'Sin EDP activo'})` : 'Solo Costos Internos (EDP intacto)'}<br/>
              <strong>Código FES Reversa:</strong> ${codigoFesReversa}<br/>
              <strong>Motivo:</strong> ${motivoLimpio}
            </div>
            <p>Control de Gestión puede ingresar a editar los costos/antecedentes del ITS y reiniciar el circuito de 3 firmas FES.</p>
          `,
          botonTexto: 'ABRIR ITS EN CORRECCIÓN',
          botonUrl: deepLinkIts
        });

        if (idReversaLog) {
          await pool.query(
            `UPDATE tcfg_reversa_documento_log
             SET notificacion_correo_ok = $1,
                 destinatarios_correo = $2
             WHERE id_reversa = $3`,
            [Boolean(mailRes?.success), Array.from(paraSet).join(', '), idReversaLog]
          ).catch(() => {});
        }
      } catch (mailErr) {
        console.warn('[ITS Reversa Mail] Error enviando notificación correo:', mailErr.message);
      }

      return res.status(200).json({
        success: true,
        message: `ITS ${its.folio_its} reversado a EN_CORRECCION exitosamente.`,
        data: {
          id_its: Number(its.id_its),
          folio_its: its.folio_its,
          version: nuevaVersion,
          estado_anterior: estadoAnterior,
          estado_nuevo: 'EN_CORRECCION',
          codigo_fes_reversa: codigoFesReversa,
          edps_reversados: edpsReversados
        }
      });
    } catch (error) {
      if (txStarted) {
        await client.query('ROLLBACK').catch(() => {});
      }
      console.error('[ITS] Error en reversarITS:', error);
      return res.status(500).json({
        success: false,
        message: 'Error interno al reversar el ITS',
        error: error.message
      });
    } finally {
      client.release();
    }
  },

  // 6. Abrir manualmente un nuevo ciclo ITS en BORRADOR (REQ-1256)
  async abrirNuevoCicloIts(req, res) {
    const client = await pool.connect();
    try {
      const idProyecto = Number(req.params.id_proyecto || req.body?.id_proyecto);
      if (!idProyecto) {
        return res.status(400).json({ success: false, message: 'id_proyecto es requerido' });
      }
      await client.query('BEGIN');
      const openRes = await client.query(`
        SELECT id_its, folio_its, estado_its
        FROM tits_informe_termino
        WHERE id_proyecto = $1
          AND UPPER(COALESCE(estado_its, '')) IN ('BORRADOR', 'EN_CORRECCION', 'EN_REVISION_OPERACIONES', 'EN_REVISION_CONTABILIDAD')
        ORDER BY id_its DESC LIMIT 1
      `, [idProyecto]);
      if (openRes.rows.length > 0) {
        await client.query('COMMIT');
        return res.status(200).json({
          success: true,
          reutilizado: true,
          data: openRes.rows[0],
          message: `Ya existe un ciclo ITS abierto (${openRes.rows[0].folio_its}).`
        });
      }

      const [cntRes, prevRes, proyRes] = await Promise.all([
        client.query(`SELECT COUNT(*)::int AS total FROM tits_informe_termino WHERE id_proyecto = $1`, [idProyecto]),
        client.query(`SELECT * FROM tits_informe_termino WHERE id_proyecto = $1 ORDER BY id_its DESC LIMIT 1`, [idProyecto]),
        client.query(`SELECT codi_proyecto FROM tpry_proyecto WHERE id_proyecto = $1`, [idProyecto])
      ]);
      const nextNum = Number(cntRes.rows[0]?.total || 0) + 1;
      const prev = prevRes.rows[0] || {};
      const codOt = proyRes.rows[0]?.codi_proyecto || idProyecto;
      const nextFolio = `ITS-${codOt}-${String(nextNum).padStart(3, '0')}`;
      const modReq = String(req.body?.modalidad_cierre || 'PARCIAL_MENSUAL').toUpperCase();
      const modClean = ['PARCIAL', 'MENSUAL', 'PARCIAL_MENSUAL', 'DEFINITIVO'].includes(modReq) ? modReq : 'PARCIAL_MENSUAL';

      let insRes;
      await client.query('SAVEPOINT sp_ins_nuevo_ciclo');
      try {
        insRes = await client.query(`
          INSERT INTO tits_informe_termino (
            id_proyecto, folio_its, version, tipo_contexto,
            horas_minimas_pactadas, valor_hora_pactado, valor_flete_pactado,
            plantilla_tipo, estado_its, modalidad_cierre, ciclo_correlativo,
            periodo_inicio, periodo_fin, es_consolidado_mensual
          ) VALUES (
            $1, $2, 1, $3, $4, $5, $6, $7, 'BORRADOR', $8, $9, $10::date, $11::date, $12
          )
          RETURNING *;
        `, [
          idProyecto,
          nextFolio,
          prev.tipo_contexto || 'URBANO',
          prev.horas_minimas_pactadas || 8,
          prev.valor_hora_pactado || 0,
          prev.valor_flete_pactado || 0,
          prev.plantilla_tipo || 'URBANO',
          modClean,
          nextNum,
          req.body?.periodo_inicio ? String(req.body.periodo_inicio).slice(0, 10) : null,
          req.body?.periodo_fin ? String(req.body.periodo_fin).slice(0, 10) : null,
          modClean === 'MENSUAL'
        ]);
        await client.query('RELEASE SAVEPOINT sp_ins_nuevo_ciclo');
      } catch (_) {
        await client.query('ROLLBACK TO SAVEPOINT sp_ins_nuevo_ciclo');
        insRes = await client.query(`
          INSERT INTO tits_informe_termino (
            id_proyecto, folio_its, version, tipo_contexto,
            horas_minimas_pactadas, valor_hora_pactado, valor_flete_pactado,
            plantilla_tipo, estado_its
          ) VALUES (
            $1, $2, 1, $3, $4, $5, $6, $7, 'BORRADOR'
          )
          RETURNING *;
        `, [
          idProyecto,
          nextFolio,
          prev.tipo_contexto || 'URBANO',
          prev.horas_minimas_pactadas || 8,
          prev.valor_hora_pactado || 0,
          prev.valor_flete_pactado || 0,
          prev.plantilla_tipo || 'URBANO'
        ]);
      }

      await client.query('COMMIT');
      return res.status(201).json({
        success: true,
        reutilizado: false,
        data: insRes.rows[0],
        message: `Nuevo ciclo ${nextFolio} abierto en Borrador.`
      });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      console.error('[ITS] Error abriendo nuevo ciclo:', error);
      return res.status(500).json({ success: false, message: 'Error abriendo nuevo ciclo ITS', error: error.message });
    } finally {
      client.release();
    }
  },

  // 7. Recalcular e incorporar nuevos Reports en ITS Borrador / En Corrección (REQ-1256)
  async recalcularItsBorrador(req, res) {
    const client = await pool.connect();
    try {
      const idProyecto = Number(req.params.id_proyecto || req.body?.id_proyecto);
      if (!idProyecto) {
        return res.status(400).json({ success: false, message: 'id_proyecto es requerido' });
      }
      await client.query('BEGIN');

      const idItsReq = req.body?.id_its ? Number(req.body.id_its) : null;
      const itsRes = idItsReq
        ? await client.query(`SELECT * FROM tits_informe_termino WHERE id_proyecto = $1 AND id_its = $2 FOR UPDATE`, [idProyecto, idItsReq])
        : await client.query(`
            SELECT * FROM tits_informe_termino
            WHERE id_proyecto = $1
            ORDER BY CASE WHEN UPPER(COALESCE(estado_its,'')) IN ('BORRADOR','EN_CORRECCION') THEN 0 ELSE 1 END ASC, id_its DESC
            LIMIT 1 FOR UPDATE
          `, [idProyecto]);

      if (itsRes.rows.length === 0) {
        await client.query('ROLLBACK');
        return res.status(404).json({ success: false, message: 'No existe un ITS para recalcular en esta OT.' });
      }

      const its = itsRes.rows[0];
      const estUpper = String(its.estado_its || 'BORRADOR').toUpperCase();
      if (!['BORRADOR', 'EN_CORRECCION'].includes(estUpper)) {
        await client.query('ROLLBACK');
        return res.status(409).json({
          success: false,
          codigo: 'ITS_INMUTABLE_NO_RECALCULABLE',
          message: `El ITS ${its.folio_its} está en estado ${estUpper} y es inmutable. Solo se pueden recalcular borradores o ITS en corrección.`
        });
      }

      const modRaw = String(req.body?.modalidad_cierre || its.modalidad_cierre || 'PARCIAL_MENSUAL').toUpperCase();
      const modClean = ['PARCIAL', 'MENSUAL', 'PARCIAL_MENSUAL', 'DEFINITIVO'].includes(modRaw) ? modRaw : 'PARCIAL_MENSUAL';
      const pIni = req.body?.periodo_inicio ? String(req.body.periodo_inicio).slice(0, 10) : (its.periodo_inicio ? new Date(its.periodo_inicio).toISOString().slice(0, 10) : null);
      const pFin = req.body?.periodo_fin ? String(req.body.periodo_fin).slice(0, 10) : (its.periodo_fin ? new Date(its.periodo_fin).toISOString().slice(0, 10) : null);

      // Reports ya presentes en ESTE ITS
      const existingDetRes = await client.query(
        `SELECT id_reporte_avance, orden FROM tits_jornada_detalle WHERE id_its = $1`,
        [its.id_its]
      );
      const yaEnEsteIts = new Set(existingDetRes.rows.map(r => Number(r.id_reporte_avance)).filter(Boolean));
      let nextOrden = existingDetRes.rows.reduce((mx, r) => Math.max(mx, Number(r.orden || 0)), 0) + 1;

      // Reports ya cerrados en OTROS ITS cerrados (salvo consolidación mensual explícita)
      const lockedSet = new Set();
      if (modClean !== 'MENSUAL') {
        const lockedRes = await client.query(`
          SELECT DISTINCT jd.id_reporte_avance
          FROM tits_jornada_detalle jd
          JOIN tits_informe_termino i ON jd.id_its = i.id_its
          WHERE i.id_proyecto = $1
            AND i.id_its != $2
            AND jd.id_reporte_avance IS NOT NULL
            AND UPPER(COALESCE(i.estado_its, '')) IN ('EN_REVISION_OPERACIONES', 'EN_REVISION_CONTABILIDAD', 'CONCLUIDO', 'APROBADO', 'RECIBIDO_CONTABILIDAD')
        `, [idProyecto, its.id_its]);
        lockedRes.rows.forEach(r => lockedSet.add(Number(r.id_reporte_avance)));
      }

      const [proyRes, repsRes] = await Promise.all([
        client.query(`SELECT codi_proyecto FROM tpry_proyecto WHERE id_proyecto = $1`, [idProyecto]),
        client.query(`
          SELECT ra.id_reporte_avance, to_char(ra.fecha_reporte, 'YYYY-MM-DD') AS fecha_iso,
                 ra.id_equipo, ra.dia_correlativo, ra.unidad_cobro,
                 ra.horas_operadas, ra.horas_facturables, ra.horas_colacion,
                 to_char(ra.fecha_inicio_servicio AT TIME ZONE 'America/Santiago', 'HH24:MI') AS h_ini,
                 to_char(ra.fecha_termino_servicio AT TIME ZONE 'America/Santiago', 'HH24:MI') AS h_fin,
                 COALESCE(eq.patente, 'S/P') AS patente
          FROM tedp_reporte_avance ra
          LEFT JOIN tequ_equipo eq ON ra.id_equipo = eq.id_equipo
          WHERE ra.id_proyecto = $1
            AND COALESCE(ra.estado_reporte, '') NOT IN ('ANULADO', 'JORNADA_EN_CURSO')
            AND COALESCE(ra.es_reporte_interno, false) = false
            AND ($2::date IS NULL OR ra.fecha_reporte::date >= $2::date)
            AND ($3::date IS NULL OR ra.fecha_reporte::date <= $3::date)
          ORDER BY ra.fecha_reporte ASC, ra.dia_correlativo ASC, ra.id_reporte_avance ASC
        `, [idProyecto, pIni, pFin])
      ]);

      const codiOt = proyRes.rows[0]?.codi_proyecto || `OT-${idProyecto}`;
      let incorporadas = 0;

      for (const r of repsRes.rows) {
        const repId = Number(r.id_reporte_avance);
        if (yaEnEsteIts.has(repId) || lockedSet.has(repId)) continue;

        const uRaw = String(r.unidad_cobro || '').toUpperCase();
        const tipoServ = uRaw.includes('FIJO')
          ? 'Fijo'
          : (uRaw.includes('MES') || uRaw.includes('MENSUAL') ? 'Mensual' : 'Hora');
        const colMin = Math.round(Number(r.horas_colacion || 0) * 60);
        const hReal = Number(r.horas_operadas || 0);
        const hRep = Number(r.horas_facturables || hReal || 0);
        const folioRep = `${codiOt}-R${String(r.dia_correlativo || repId).padStart(2, '0')}`;

        await client.query(`
          INSERT INTO tits_jornada_detalle (
            id_its, id_reporte_avance, fecha, numero_ot, id_equipo, patente,
            tipo_servicio, hora_llegada, hora_termino, colacion_minutos,
            horas_reales, horas_report, numero_report, es_oculta, vb_conciliado, orden
          ) VALUES (
            $1, $2, $3::date, $4, $5, $6,
            $7, $8::time, $9::time, $10,
            $11, $12, $13, false, true, $14
          )
        `, [
          its.id_its, repId, r.fecha_iso, codiOt, r.id_equipo || null, r.patente || 'S/P',
          tipoServ, r.h_ini || null, r.h_fin || null, colMin,
          hReal, hRep, folioRep, nextOrden++
        ]);
        incorporadas++;
      }

      await client.query('SAVEPOINT sp_recalc_meta');
      try {
        await client.query(`
          UPDATE tits_informe_termino
          SET modalidad_cierre = $1,
              periodo_inicio = $2::date,
              periodo_fin = $3::date,
              es_consolidado_mensual = $4,
              fecha_actualizacion = CURRENT_TIMESTAMP
          WHERE id_its = $5
        `, [modClean, pIni, pFin, modClean === 'MENSUAL', its.id_its]);
        await client.query('RELEASE SAVEPOINT sp_recalc_meta');
      } catch (_) {
        await client.query('ROLLBACK TO SAVEPOINT sp_recalc_meta');
      }

      await client.query('COMMIT');
      return res.status(200).json({
        success: true,
        data: {
          id_its: its.id_its,
          folio_its: its.folio_its,
          jornadas_incorporadas: incorporadas
        },
        message: incorporadas > 0
          ? `Recálculo completado: se incorporaron ${incorporadas} jornada(s) nueva(s) en ${its.folio_its}.`
          : `Recálculo completado: ${its.folio_its} ya contenía todas las jornadas elegibles del período.`
      });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      console.error('[ITS] Error recalculando borrador:', error);
      return res.status(500).json({ success: false, message: 'Error recalculando ITS', error: error.message });
    } finally {
      client.release();
    }
  },

  sincronizarLiquidacionReportEnIts
};

module.exports = itsController;
