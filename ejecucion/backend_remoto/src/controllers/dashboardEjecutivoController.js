const pool = require('../config/postgresPool');
const { calcularSubtotalLinea } = require('../utils/lineaCobroUnico');
const { UNIDADES_CANON, parseNumStrict, normalizarUnidadCanon } = require('../services/motorValorizacionService');
const { generarWorkbookDataWarehouseBI } = require('../services/biDataWarehouseService');

const normPat = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const normNombre = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();

const contarDiasHabiles = (desdeStr, hastaStr) => {
  const ini = new Date(`${desdeStr}T00:00:00`);
  const fin = new Date(`${hastaStr}T00:00:00`);
  if (isNaN(ini.getTime()) || isNaN(fin.getTime()) || ini > fin) return 22;
  let habiles = 0;
  const cur = new Date(ini);
  let guard = 0;
  while (cur <= fin && guard < 1500) {
    const day = cur.getDay();
    if (day !== 0 && day !== 6) habiles++;
    cur.setDate(cur.getDate() + 1);
    guard++;
  }
  return Math.max(1, habiles);
};

const contarDiasCalendario = (desdeStr, hastaStr) => {
  const ini = new Date(`${desdeStr}T00:00:00`);
  const fin = new Date(`${hastaStr}T00:00:00`);
  if (isNaN(ini.getTime()) || isNaN(fin.getTime()) || ini > fin) return 30;
  return Math.max(1, Math.round((fin - ini) / (1000 * 60 * 60 * 24)) + 1);
};

const calcularMontoCotizadoProyecto = (p) => {
  const jf = p.json_field || {};
  const crm = jf.crm_v1 || {};
  const ej = jf.ejecucion_v1 || {};
  const lineas = crm.lineas_servicio || ej.snapshot_comercial?.lines || [];
  let sum = 0;
  if (Array.isArray(lineas) && lineas.length > 0) {
    for (const l of lineas) sum += Number(calcularSubtotalLinea(l) || 0);
  }
  if (sum <= 0) sum = Number(crm.totales?.neto || crm.monto_neto || 0);
  return Math.round(sum);
};

const calcularDevengadoLineaEquipo = (eq, lineas, infoRep, montoComprometidoPry) => {
  const patClean = normPat(eq?.patente);
  let lineaEquipo = lineas.find((l) => {
    const patL = normPat(l.patente || l.equipo || '');
    return patClean && patL && (patL.includes(patClean) || patClean.includes(patL));
  });
  if (!lineaEquipo && eq) {
    const catEq = String(eq.tipo_equipo || eq.nombre_categoria || '').toUpperCase().trim();
    lineaEquipo = lineas.find((l) => {
      const t = String(l.tipo || l.categoria || '').toUpperCase().trim();
      return t && catEq && (t.includes(catEq) || catEq.includes(t));
    });
  }
  if (!lineaEquipo && lineas.length === 1) lineaEquipo = lineas[0];

  let dev = 0;
  if (lineaEquipo) {
    const valUnit = parseNumStrict(
      lineaEquipo.valorUnitario ?? lineaEquipo.precio_unitario ?? lineaEquipo.valor_unitario ?? lineaEquipo.tarifa
    ) ?? 0;
    const cantCotizada = Math.max(1, parseNumStrict(lineaEquipo.cantidad) ?? 1);
    const horasRep = Math.max(0, parseNumStrict(infoRep?.horas) ?? 0);
    const countRep = Math.max(0, parseNumStrict(infoRep?.count) ?? 0);
    const unidadCanon = normalizarUnidadCanon(lineaEquipo.unidad || lineaEquipo.unidad_cobro || '', lineaEquipo);

    if (unidadCanon === UNIDADES_CANON.VALOR_FIJO) {
      dev = valUnit * cantCotizada;
    } else if (unidadCanon === UNIDADES_CANON.VALOR_FIJO_DIARIO) {
      dev = valUnit * countRep;
    } else if (unidadCanon === UNIDADES_CANON.VALOR_FIJO_MENSUAL) {
      const cantMeses = Math.max(1, parseNumStrict(lineaEquipo.periodos_mensuales ?? lineaEquipo.cantidad_meses ?? lineaEquipo.cantidad) ?? 1);
      dev = valUnit * cantMeses;
    } else if (unidadCanon === UNIDADES_CANON.HORA_EFECTIVA || unidadCanon === UNIDADES_CANON.HRS_DIA_MIN) {
      dev = valUnit * horasRep;
    } else if (unidadCanon === UNIDADES_CANON.HRS_MES_MIN) {
      const bolsaRaw = parseNumStrict(
        lineaEquipo.pisoMinimo ?? lineaEquipo.piso_minimo ?? lineaEquipo.horas_minimas ?? lineaEquipo.cantidad_horas
      );
      const horasBase = Math.max(1, (bolsaRaw !== null && bolsaRaw > 0) ? bolsaRaw : 180);
      dev = valUnit > 500000 ? ((valUnit / horasBase) * horasRep) : (valUnit * horasRep);
    } else if (
      unidadCanon === UNIDADES_CANON.TRASLADO_IDA ||
      unidadCanon === UNIDADES_CANON.TRASLADO_VUELTA ||
      unidadCanon === UNIDADES_CANON.TRASLADO_IDA_VUELTA
    ) {
      dev = valUnit * cantCotizada;
    } else if (valUnit > 0 && valUnit <= 350000) {
      dev = valUnit * horasRep;
    } else if (valUnit > 350000 && valUnit <= 3000000 && countRep > 0) {
      dev = valUnit * countRep;
    } else {
      const montoBase = valUnit * cantCotizada;
      const horasBase = Math.max(cantCotizada > 1 ? cantCotizada * 8 : 180, 1);
      dev = (montoBase / horasBase) * horasRep;
    }
  }
  if (montoComprometidoPry > 0 && dev > montoComprometidoPry) dev = montoComprometidoPry;
  return Math.round(dev);
};

exports.getDashboardEjecutivo = async (req, res) => {
  try {
    const hoy = new Date();
    const yyyy = hoy.getFullYear();
    const mm = String(hoy.getMonth() + 1).padStart(2, '0');
    const dd = String(hoy.getDate()).padStart(2, '0');
    const hoyStr = `${yyyy}-${mm}-${dd}`;
    const inicioMesStr = `${yyyy}-${mm}-01`;

    const desdeRaw = String(req.query.desde || '').trim();
    const hastaRaw = String(req.query.hasta || '').trim();
    const todo = String(req.query.todo || '') === 'true';
    const desdeValido = /^\d{4}-\d{2}-\d{2}$/.test(desdeRaw) ? desdeRaw : null;
    const hastaValido = /^\d{4}-\d{2}-\d{2}$/.test(hastaRaw) ? hastaRaw : null;

    let desde;
    let hasta;
    if (!desdeValido && !hastaValido) {
      desde = todo ? '2020-01-01' : inicioMesStr;
      hasta = hoyStr;
    } else if (desdeValido && !hastaValido) {
      desde = desdeValido;
      hasta = desdeValido > hoyStr ? desdeValido : hoyStr;
    } else if (!desdeValido && hastaValido) {
      desde = '2020-01-01';
      hasta = hastaValido;
    } else {
      desde = desdeValido;
      hasta = hastaValido;
    }
    if (desde > hasta) {
      [desde, hasta] = [hasta, desde];
    }
    const incluirInternos = String(req.query.incluir_internos || 'false') === 'true';
    const idEmpresaParam = req.query.id_empresa && req.query.id_empresa !== 'TODAS' ? Number(req.query.id_empresa) : null;

    const diasHabilesPeriodo = contarDiasHabiles(desde, hasta);
    const diasCalendarioPeriodo = contarDiasCalendario(desde, hasta);

    const [proysRes, usersRes, eqRes, repsRes, itsRes, costosItsRes, mntRes, dtesRes, edpsRes] = await Promise.all([
      pool.query(`
        SELECT p.id_proyecto, p.codi_proyecto, p.nombre_proyecto, p.id_empresa, p.id_proyecto_estado,
               p.id_usuario_creacion, p.id_usuario_jefe_proyecto, p.es_interno,
               COALESCE(p.archivado_biblioteca, false) AS archivado_biblioteca,
               to_char(COALESCE(p.fecha_plan_ini, p.fecha_creacion) AT TIME ZONE 'America/Santiago', 'YYYY-MM-DD') AS fecha_ref,
               to_char(p.fecha_creacion AT TIME ZONE 'America/Santiago', 'YYYY-MM-DD') AS fecha_creacion,
               p.json_field
        FROM tpry_proyecto p
        WHERE ($1::int IS NULL OR p.id_empresa = $1)
      `, [idEmpresaParam]),
      pool.query(`
        SELECT id_user, trim(coalesce(name_frst,'') || ' ' || coalesce(apellido_pat,'')) AS nombre, email
        FROM tsec_users
      `),
      pool.query(`
        SELECT e.id_equipo, e.patente, e.codigo_interno, e.marca, e.modelo, e.tipo_equipo,
               e.estado, e.id_empresa, e.json_data
        FROM tequ_equipo e
        WHERE COALESCE(e.estado, '') NOT IN ('BAJA', 'INACTIVO', 'ELIMINADO')
          AND ($1::int IS NULL OR e.id_empresa = $1)
        ORDER BY e.tipo_equipo NULLS LAST, e.patente ASC
      `, [idEmpresaParam]),
      pool.query(`
        SELECT r.id_reporte_avance, r.id_proyecto, r.id_equipo, r.id_edp, r.fecha_reporte::date AS fecha_reporte,
               COALESCE(r.horas_facturables, r.horas_operadas, 0)::numeric AS horas_fact,
               COALESCE(r.horas_operadas, 0)::numeric AS horas_op,
               COALESCE(r.horas_sobretiempo, 0)::numeric AS horas_st,
               COALESCE(r.horas_standby_cliente, 0)::numeric AS standby_cli,
               COALESCE(r.horas_standby_gsp, 0)::numeric AS standby_gsp,
               r.estado_reporte,
               er.estado_edp AS rep_edp_estado
        FROM tedp_reporte_avance r
        LEFT JOIN tedp_estado_pago er ON r.id_edp = er.id_edp
        WHERE COALESCE(r.estado_reporte, '') NOT IN ('ANULADO', 'JORNADA_EN_CURSO')
          AND COALESCE(r.es_reporte_interno, false) = false
          AND r.fecha_reporte::date BETWEEN $1::date AND $2::date
      `, [desde, hasta]),
      pool.query(`
        SELECT DISTINCT ON (id_proyecto)
               id_its, id_proyecto, version, estado_its,
               COALESCE(total_ingresos_facturables, 0)::numeric AS total_ingresos,
               COALESCE(total_costos_operacionales, 0)::numeric AS total_costos,
               COALESCE(utilidad_bruta, 0)::numeric AS utilidad_bruta,
               (fecha_creacion AT TIME ZONE 'America/Santiago')::date AS fecha_creacion,
               EXISTS (
                 SELECT 1 FROM tedp_reporte_avance rp_prev
                 WHERE rp_prev.id_proyecto = tits_informe_termino.id_proyecto
                   AND COALESCE(rp_prev.estado_reporte, '') NOT IN ('ANULADO', 'JORNADA_EN_CURSO')
                   AND rp_prev.fecha_reporte::date < $1::date
               ) AS tiene_reports_previos
        FROM tits_informe_termino
        WHERE COALESCE(estado_its, '') != 'ANULADO'
          AND (fecha_creacion AT TIME ZONE 'America/Santiago')::date BETWEEN $1::date AND $2::date
        ORDER BY id_proyecto, version DESC, id_its DESC
      `, [desde, hasta]),
      pool.query(`
        SELECT c.id_equipo, c.patente, c.categoria,
               COALESCE(c.monto_total, 0)::numeric AS monto_total,
               c.fecha::date AS fecha,
               it.id_proyecto
        FROM tits_costo_operacional c
        JOIN tits_informe_termino it ON it.id_its = c.id_its
        WHERE COALESCE(it.estado_its, '') != 'ANULADO'
          AND COALESCE(c.fecha, (it.fecha_creacion AT TIME ZONE 'America/Santiago')::date) BETWEEN $1::date AND $2::date
      `, [desde, hasta]),
      pool.query(`
        SELECT ot.id_ot, ot.id_equipo, (ot.fecha_creacion AT TIME ZONE 'America/Santiago')::date AS fecha_ot,
               COALESCE(ot.costo_total_calculado, 0)::numeric AS costo_ot_cab,
               COALESCE((SELECT SUM(COALESCE(r.costo_total, 0)) FROM tmnt_ot_repuesto r WHERE r.id_ot = ot.id_ot), 0)::numeric AS costo_rep,
               COALESCE((SELECT SUM(COALESCE(s.costo, 0)) FROM tmnt_ot_servicio_ext s WHERE s.id_ot = ot.id_ot), 0)::numeric AS costo_srv,
               COALESCE((SELECT SUM(COALESCE(h.costo_calculado, 0)) FROM tmnt_ot_hh h WHERE h.id_ot = ot.id_ot), 0)::numeric AS costo_hh
        FROM tmnt_ot ot
        WHERE COALESCE(ot.estado, '') != 'ANULADA'
          AND (ot.fecha_creacion AT TIME ZONE 'America/Santiago')::date BETWEEN $1::date AND $2::date
          AND ($3::int IS NULL OR ot.id_empresa = $3)
      `, [desde, hasta, idEmpresaParam]),
      pool.query(`
        SELECT d.id_factura_dte, d.id_proyecto, d.id_edp, d.folio_dte,
               COALESCE(d.monto_neto, 0)::numeric AS monto_neto,
               d.fecha_emision::date AS fecha_emision
        FROM tedp_factura_dte d
        WHERE d.fecha_emision IS NOT NULL
          AND d.fecha_emision::date BETWEEN $1::date AND $2::date
      `, [desde, hasta]),
      pool.query(`
        SELECT e.id_edp, e.id_proyecto, e.numero_edp, e.estado_edp, e.folio_factura_erp,
               COALESCE(e.monto_neto, 0)::numeric AS monto_neto,
               COALESCE((SELECT SUM(COALESCE(d2.monto_neto, 0)) FROM tedp_factura_dte d2 WHERE d2.id_edp = e.id_edp), 0)::numeric AS monto_facturado_dte_edp,
               (SELECT COUNT(*)::int FROM tedp_factura_dte d3 WHERE d3.id_edp = e.id_edp) AS dtes_edp_count,
               (COALESCE(e.fecha_corte_fin, e.fecha_emision) AT TIME ZONE 'America/Santiago')::date AS fecha_edp
        FROM tedp_estado_pago e
        WHERE COALESCE(e.estado_edp, '') NOT IN ('ANULADO', 'EMITIDO_INFORMATIVO')
          AND COALESCE(e.naturaleza_edp, 'DE_COBRO') = 'DE_COBRO'
          AND (COALESCE(e.fecha_corte_fin, e.fecha_emision) AT TIME ZONE 'America/Santiago')::date BETWEEN $1::date AND $2::date
      `, [desde, hasta])
    ]);

    const usersMap = new Map(usersRes.rows.map((u) => [Number(u.id_user), u]));
    const eqMap = new Map(eqRes.rows.map((e) => [Number(e.id_equipo), e]));
    const eqByPat = new Map(eqRes.rows.filter((e) => e.patente).map((e) => [normPat(e.patente), Number(e.id_equipo)]));
    const itsByProj = new Map(itsRes.rows.map((i) => [Number(i.id_proyecto), i]));
    const proysMap = new Map(proysRes.rows.map((p) => [Number(p.id_proyecto), p]));

    const dtesByProj = new Map();
    for (const d of dtesRes.rows) {
      const pid = Number(d.id_proyecto);
      if (!dtesByProj.has(pid)) dtesByProj.set(pid, []);
      dtesByProj.get(pid).push(d);
    }

    const edpsByProj = new Map();
    for (const e of edpsRes.rows) {
      const pid = Number(e.id_proyecto);
      if (!edpsByProj.has(pid)) edpsByProj.set(pid, []);
      edpsByProj.get(pid).push(e);
    }

    // Agrupar reports por proyecto y por equipo (respetando incluirInternos y filtro id_empresa)
    const repsByProj = new Map();
    const repsByEq = new Map();
    for (const r of repsRes.rows) {
      const pid = Number(r.id_proyecto);
      const proyRef = proysMap.get(pid);
      if (!proyRef) continue;
      const esInternoRep = Boolean(proyRef.es_interno) || String(proyRef.codi_proyecto || '').toUpperCase().startsWith('INT-');
      if (!incluirInternos && esInternoRep) continue;

      if (!repsByProj.has(pid)) repsByProj.set(pid, []);
      repsByProj.get(pid).push(r);

      const eid = Number(r.id_equipo || 0);
      if (eid) {
        if (!repsByEq.has(eid)) repsByEq.set(eid, []);
        repsByEq.get(eid).push(r);
      }
    }

    // ─── PERSPECTIVA 1: EMBUDO POR EJECUTIVO COMERCIAL ───
    const comercialesMap = new Map();
    const getComercial = (key, nombre) => {
      if (!comercialesMap.has(key)) {
        comercialesMap.set(key, {
          ejecutivo_key: key,
          ejecutivo_nombre: nombre,
          cotizaciones_count: 0,
          monto_cotizado_neto: 0,
          ventas_count: 0,
          monto_vendido_neto: 0,
          reports_count: 0,
          horas_reportadas: 0,
          monto_devengado_neto: 0,
          its_count: 0,
          monto_its_neto: 0,
          edp_count: 0,
          monto_edp_neto: 0,
          facturas_count: 0,
          monto_facturado_neto: 0,
          pendiente_facturar_total_neto: 0,
          pendiente_facturar_total_count: 0,
          pendiente_listo_facturar_neto: 0,
          pendiente_listo_facturar_count: 0,
          pendiente_espera_oc_neto: 0,
          pendiente_espera_oc_count: 0
        });
      }
      return comercialesMap.get(key);
    };

    for (const p of proysRes.rows) {
      const esInterno = Boolean(p.es_interno) || String(p.codi_proyecto || '').toUpperCase().startsWith('INT-');
      if (!incluirInternos && esInterno) continue;

      const fechaRef = p.fecha_ref ? String(p.fecha_ref).slice(0, 10) : null;
      const esDelPeriodoComercial = Boolean(fechaRef && fechaRef >= desde && fechaRef <= hasta);
      const repsP = repsByProj.get(Number(p.id_proyecto)) || [];
      const its = itsByProj.get(Number(p.id_proyecto)) || null;
      const dtesP = dtesByProj.get(Number(p.id_proyecto)) || [];
      const edpsP = edpsByProj.get(Number(p.id_proyecto)) || [];
      const enPeriodo = esDelPeriodoComercial || repsP.length > 0 || Boolean(its) || dtesP.length > 0 || edpsP.length > 0;
      if (!enPeriodo) continue;

      const jf = p.json_field || {};
      const crm = jf.crm_v1 || {};
      const idVend = Number(crm.id_vendedor || 0);
      const nomVend = String(crm.vendedor_nombre || '').trim();
      const creadorObj = usersMap.get(Number(p.id_usuario_creacion));

      let ejNombre = 'Sin Ejecutivo Asignado';
      if (idVend && usersMap.has(idVend)) {
        ejNombre = usersMap.get(idVend).nombre || nomVend || `Ejecutivo #${idVend}`;
      } else if (nomVend) {
        ejNombre = nomVend;
      } else if (creadorObj && creadorObj.nombre) {
        ejNombre = creadorObj.nombre;
      }
      ejNombre = ejNombre.replace(/\s+/g, ' ').trim();
      const ejKey = normNombre(ejNombre) || 'SIN_ASIGNAR';

      const row = getComercial(ejKey, ejNombre);
      const st = Number(p.id_proyecto_estado || 0);
      const esCancelado = st >= 99 || (st === 6 && Boolean(crm.motivo_desestimacion || jf.motivo_desestimacion));
      const montoCot = calcularMontoCotizadoProyecto(p);

      if (esDelPeriodoComercial) {
        row.cotizaciones_count += 1;
        row.monto_cotizado_neto += montoCot;

        const esVenta = st >= 3 && !esCancelado;
        if (esVenta) {
          row.ventas_count += 1;
          row.monto_vendido_neto += montoCot;
        }
      }

      // Reports y Devengado del proyecto en el período (cuadrado con producción por equipo)
      let hrsP = 0;
      const repsPorEqP = new Map();
      for (const r of repsP) {
        const hf = Number(r.horas_fact || 0);
        hrsP += hf;
        const eid = Number(r.id_equipo || 0);
        if (!repsPorEqP.has(eid)) repsPorEqP.set(eid, { count: 0, horas: 0 });
        const acc = repsPorEqP.get(eid);
        acc.count += 1;
        acc.horas += hf;
      }
      row.reports_count += repsP.length;
      row.horas_reportadas += hrsP;

      let devengadoP = 0;
      if (repsP.length > 0) {
        const lineas = crm.lineas_servicio || jf.ejecucion_v1?.snapshot_comercial?.lines || [];
        const lineasNoTraslado = lineas.filter((l) => !/TRASLADO|FLETE/i.test(`${l.tipo || ''} ${l.categoria || ''} ${l.unidad || ''}`));
        const lineasEval = lineasNoTraslado.length > 0 ? lineasNoTraslado : lineas;
        for (const [eid, infoRep] of repsPorEqP.entries()) {
          const eqObj = eqMap.get(eid) || null;
          devengadoP += calcularDevengadoLineaEquipo(eqObj, lineasEval, infoRep, montoCot);
        }
        if (montoCot > 0 && devengadoP > montoCot) devengadoP = montoCot;
      } else if (its && !its.tiene_reports_previos && Number(its.total_ingresos) > 0) {
        devengadoP = Math.round(Number(its.total_ingresos));
      }
      row.monto_devengado_neto += devengadoP;

      if (its) {
        row.its_count += 1;
        row.monto_its_neto += Math.round(Number(its.total_ingresos || devengadoP || 0));
      }

      const montoFact = dtesP.reduce((acc, f) => acc + Number(f.monto_neto || 0), 0);
      const montoEdp = edpsP.reduce((acc, e) => acc + Number(e.monto_neto || 0), 0);

      if (edpsP.length > 0) {
        row.edp_count += edpsP.length;
        row.monto_edp_neto += Math.round(montoEdp);
      }

      if (dtesP.length > 0) {
        row.facturas_count += dtesP.length;
        row.monto_facturado_neto += Math.round(montoFact);
      }

      // Apertura de Pendiente por Facturar en el período [desde, hasta] (DEV-19 / REQ-1242)
      const esDesestimado = esCancelado || Boolean(crm.motivo_desestimacion || jf.motivo_desestimacion || crm.razon_no_asignada);
      if (st >= 3 && !esDesestimado && !Boolean(p.archivado_biblioteca)) {
        const ordenesCompra = Array.isArray(jf.ordenes_compra)
          ? jf.ordenes_compra
          : (Array.isArray(crm.ordenes_compra) ? crm.ordenes_compra : []);
        const requiereOcHes = Boolean(crm.requiere_oc_hes ?? jf.datos_generales?.requiere_oc_hes ?? false);
        const tieneOc = ordenesCompra.length > 0 || Boolean(jf.oc_v1?.numero_oc);

        let saldoPendienteP = 0;
        if (edpsP.length > 0) {
          const todosCerradoInterno = edpsP.every((e) => e.estado_edp === 'CERRADO_INTERNO');
          const edpsCobrables = edpsP.filter(
            (e) => !['CERRADO_INTERNO', 'DEVUELTO_CONTABILIDAD', 'OBSERVADO_CONTABILIDAD'].includes(String(e.estado_edp || ''))
          );
          if (!todosCerradoInterno && edpsCobrables.length > 0) {
            for (const e of edpsCobrables) {
              const montoNetoE = Math.round(Number(e.monto_neto || 0));
              const sumaDtesE = Math.round(Number(e.monto_facturado_dte_edp || 0));
              const cntDtesE = Number(e.dtes_edp_count || 0);
              const tieneFolioLegacySinDte =
                cntDtesE === 0 &&
                Boolean(e.folio_factura_erp) &&
                e.folio_factura_erp !== 'SERVICIO INTERNO' &&
                e.estado_edp === 'FACTURADO_CONFORME';
              const facturadoE = sumaDtesE > 0 ? sumaDtesE : (tieneFolioLegacySinDte ? montoNetoE : 0);
              saldoPendienteP += Math.max(0, montoNetoE - facturadoE);
            }
            if (edpsCobrables.every((e) => Number(e.dtes_edp_count || 0) === 0 && !e.folio_factura_erp) && montoFact > 0) {
              saldoPendienteP = Math.max(0, saldoPendienteP - Math.round(montoFact));
            }
          }
        } else if (st !== 7) {
          const repsNoFacturados = repsP.filter(
            (r) => !['FACTURADO_CONFORME', 'CERRADO_INTERNO'].includes(String(r.rep_edp_estado || ''))
          );
          if (repsNoFacturados.length > 0 || Boolean(its)) {
            const montoItsBase = its ? Math.round(Number(its.total_ingresos || devengadoP || 0)) : 0;
            const baseLiberadaP = montoItsBase > 0 ? montoItsBase : devengadoP;
            saldoPendienteP = Math.max(0, baseLiberadaP - Math.round(montoFact));
          }
        }

        if (saldoPendienteP > 0) {
          row.pendiente_facturar_total_neto += saldoPendienteP;
          row.pendiente_facturar_total_count += 1;
          if (requiereOcHes && !tieneOc) {
            row.pendiente_espera_oc_neto += saldoPendienteP;
            row.pendiente_espera_oc_count += 1;
          } else {
            row.pendiente_listo_facturar_neto += saldoPendienteP;
            row.pendiente_listo_facturar_count += 1;
          }
        }
      }
    }

    const comerciales = Array.from(comercialesMap.values())
      .map((c) => ({
        ...c,
        horas_reportadas: Number(c.horas_reportadas.toFixed(1)),
        ratio_cierre_pct: c.cotizaciones_count > 0 ? Number(((c.ventas_count / c.cotizaciones_count) * 100).toFixed(1)) : 0,
        ratio_monto_pct: c.monto_cotizado_neto > 0 ? Number(((c.monto_vendido_neto / c.monto_cotizado_neto) * 100).toFixed(1)) : 0,
        ratio_facturado_pct: c.monto_vendido_neto > 0 ? Number(((c.monto_facturado_neto / c.monto_vendido_neto) * 100).toFixed(1)) : 0,
        pendiente_listo_facturar_pct: c.pendiente_facturar_total_neto > 0
          ? Number(((c.pendiente_listo_facturar_neto / c.pendiente_facturar_total_neto) * 100).toFixed(1))
          : 0,
        pendiente_espera_oc_pct: c.pendiente_facturar_total_neto > 0
          ? Number(((c.pendiente_espera_oc_neto / c.pendiente_facturar_total_neto) * 100).toFixed(1))
          : 0
      }))
      .sort((a, b) => b.monto_vendido_neto - a.monto_vendido_neto);

    const totalesComercial = comerciales.reduce(
      (t, c) => {
        t.cotizaciones_count += c.cotizaciones_count;
        t.monto_cotizado_neto += c.monto_cotizado_neto;
        t.ventas_count += c.ventas_count;
        t.monto_vendido_neto += c.monto_vendido_neto;
        t.reports_count += c.reports_count;
        t.horas_reportadas += c.horas_reportadas;
        t.monto_devengado_neto += c.monto_devengado_neto;
        t.its_count += c.its_count;
        t.monto_its_neto += c.monto_its_neto;
        t.edp_count += c.edp_count;
        t.monto_edp_neto += c.monto_edp_neto;
        t.facturas_count += c.facturas_count;
        t.monto_facturado_neto += c.monto_facturado_neto;
        t.pendiente_facturar_total_neto += c.pendiente_facturar_total_neto;
        t.pendiente_facturar_total_count += c.pendiente_facturar_total_count;
        t.pendiente_listo_facturar_neto += c.pendiente_listo_facturar_neto;
        t.pendiente_listo_facturar_count += c.pendiente_listo_facturar_count;
        t.pendiente_espera_oc_neto += c.pendiente_espera_oc_neto;
        t.pendiente_espera_oc_count += c.pendiente_espera_oc_count;
        return t;
      },
      {
        cotizaciones_count: 0, monto_cotizado_neto: 0, ventas_count: 0, monto_vendido_neto: 0,
        reports_count: 0, horas_reportadas: 0, monto_devengado_neto: 0,
        its_count: 0, monto_its_neto: 0, edp_count: 0, monto_edp_neto: 0,
        facturas_count: 0, monto_facturado_neto: 0,
        pendiente_facturar_total_neto: 0, pendiente_facturar_total_count: 0,
        pendiente_listo_facturar_neto: 0, pendiente_listo_facturar_count: 0,
        pendiente_espera_oc_neto: 0, pendiente_espera_oc_count: 0
      }
    );
    totalesComercial.horas_reportadas = Number(totalesComercial.horas_reportadas.toFixed(1));
    totalesComercial.ratio_cierre_pct = totalesComercial.cotizaciones_count > 0 ? Number(((totalesComercial.ventas_count / totalesComercial.cotizaciones_count) * 100).toFixed(1)) : 0;
    totalesComercial.ratio_monto_pct = totalesComercial.monto_cotizado_neto > 0 ? Number(((totalesComercial.monto_vendido_neto / totalesComercial.monto_cotizado_neto) * 100).toFixed(1)) : 0;
    totalesComercial.ratio_facturado_pct = totalesComercial.monto_vendido_neto > 0 ? Number(((totalesComercial.monto_facturado_neto / totalesComercial.monto_vendido_neto) * 100).toFixed(1)) : 0;
    totalesComercial.pendiente_listo_facturar_pct = totalesComercial.pendiente_facturar_total_neto > 0
      ? Number(((totalesComercial.pendiente_listo_facturar_neto / totalesComercial.pendiente_facturar_total_neto) * 100).toFixed(1))
      : 0;
    totalesComercial.pendiente_espera_oc_pct = totalesComercial.pendiente_facturar_total_neto > 0
      ? Number(((totalesComercial.pendiente_espera_oc_neto / totalesComercial.pendiente_facturar_total_neto) * 100).toFixed(1))
      : 0;

    const pendienteFacturarResumen = {
      total_neto: totalesComercial.pendiente_facturar_total_neto,
      total_count: totalesComercial.pendiente_facturar_total_count,
      listo_facturar: {
        key: 'LISTO_FACTURAR',
        label: 'Listo para Facturar',
        monto_neto: totalesComercial.pendiente_listo_facturar_neto,
        count: totalesComercial.pendiente_listo_facturar_count,
        pct: totalesComercial.pendiente_listo_facturar_pct
      },
      esperando_oc: {
        key: 'ESPERANDO_OC',
        label: 'A la Espera de Orden de Compra',
        monto_neto: totalesComercial.pendiente_espera_oc_neto,
        count: totalesComercial.pendiente_espera_oc_count,
        pct: totalesComercial.pendiente_espera_oc_pct
      },
      categorias: [
        {
          key: 'LISTO_FACTURAR',
          label: 'Listo para Facturar',
          monto_neto: totalesComercial.pendiente_listo_facturar_neto,
          count: totalesComercial.pendiente_listo_facturar_count,
          pct: totalesComercial.pendiente_listo_facturar_pct
        },
        {
          key: 'ESPERANDO_OC',
          label: 'A la Espera de Orden de Compra',
          monto_neto: totalesComercial.pendiente_espera_oc_neto,
          count: totalesComercial.pendiente_espera_oc_count,
          pct: totalesComercial.pendiente_espera_oc_pct
        }
      ]
    };

    // ─── PERSPECTIVA 2: PRODUCCIÓN, UTILIZACIÓN Y COSTO POR EQUIPO ───
    const costoOpByEq = new Map();
    for (const c of costosItsRes.rows) {
      let eid = Number(c.id_equipo || 0);
      if (!eid && c.patente) eid = eqByPat.get(normPat(c.patente)) || 0;
      if (!eid) continue;
      costoOpByEq.set(eid, (costoOpByEq.get(eid) || 0) + Number(c.monto_total || 0));
    }

    const costoMntByEq = new Map();
    for (const m of mntRes.rows) {
      const eid = Number(m.id_equipo || 0);
      if (!eid) continue;
      const detalle = Number(m.costo_rep || 0) + Number(m.costo_srv || 0) + Number(m.costo_hh || 0);
      const monto = detalle > 0 ? detalle : Number(m.costo_ot_cab || 0);
      costoMntByEq.set(eid, (costoMntByEq.get(eid) || 0) + monto);
    }

    const equipos = eqRes.rows.map((e) => {
      const eid = Number(e.id_equipo);
      const repsEq = repsByEq.get(eid) || [];
      const diasSet = new Set();
      let horasFact = 0;
      let horasOp = 0;
      let horasSt = 0;
      let standbyCli = 0;
      let standbyGsp = 0;
      const repsPorPry = new Map();

      for (const r of repsEq) {
        if (r.fecha_reporte) diasSet.add(new Date(r.fecha_reporte).toISOString().slice(0, 10));
        const hf = Number(r.horas_fact || 0);
        const ho = Number(r.horas_op || 0);
        const hst = Number(r.horas_st || 0);
        const sbc = Number(r.standby_cli || 0);
        const sbg = Number(r.standby_gsp || 0);
        horasFact += hf;
        horasOp += ho;
        horasSt += hst;
        standbyCli += sbc;
        standbyGsp += sbg;
        const pid = Number(r.id_proyecto);
        if (!repsPorPry.has(pid)) repsPorPry.set(pid, { count: 0, horas: 0 });
        const acc = repsPorPry.get(pid);
        acc.count += 1;
        acc.horas += hf;
      }

      let produccionNeta = 0;
      for (const [pid, infoRep] of repsPorPry.entries()) {
        const proy = proysMap.get(pid);
        if (!proy) continue;
        const esInternoFlota = Boolean(proy.es_interno) || String(proy.codi_proyecto || '').toUpperCase().startsWith('INT-');
        if (!incluirInternos && esInternoFlota) continue;
        const jf = proy.json_field || {};
        const crm = jf.crm_v1 || {};
        const lineas = crm.lineas_servicio || jf.ejecucion_v1?.snapshot_comercial?.lines || [];
        const montoPry = calcularMontoCotizadoProyecto(proy);
        produccionNeta += calcularDevengadoLineaEquipo(e, lineas, infoRep, montoPry);
      }

      const jd = e.json_data && typeof e.json_data === 'object' ? e.json_data : {};
      const costoFijoMensual = Math.round(Number(jd.costo_fijo_mensual || 0));
      const costoFijoPeriodo = Math.round(costoFijoMensual * (diasCalendarioPeriodo / 30));
      const costoOperacional = Math.round(costoOpByEq.get(eid) || 0);
      const costoMantenimiento = Math.round(costoMntByEq.get(eid) || 0);
      const costoTotal = costoOperacional + costoMantenimiento + costoFijoPeriodo;
      const margenNeto = produccionNeta - costoTotal;
      const margenPct = produccionNeta > 0 ? Number(((margenNeto / produccionNeta) * 100).toFixed(1)) : (costoTotal > 0 ? -100 : 0);
      const diasTrabajados = diasSet.size;
      const utilizacionPct = Math.min(100, Number(((diasTrabajados / diasHabilesPeriodo) * 100).toFixed(1)));

      const productividadHora = horasFact > 0 ? Math.round(produccionNeta / horasFact) : 0;
      const costoHora = horasFact > 0 ? Math.round(costoTotal / horasFact) : 0;
      const margenHora = productividadHora - costoHora;
      const produccionDia = diasTrabajados > 0 ? Math.round(produccionNeta / diasTrabajados) : 0;
      const horasPorDia = diasTrabajados > 0 ? Number((horasFact / diasTrabajados).toFixed(1)) : 0;
      const factorEficienciaCobroPct = horasOp > 0 ? Number(((horasFact / horasOp) * 100).toFixed(1)) : (horasFact > 0 ? 100 : 0);

      return {
        id_equipo: eid,
        patente: e.patente || 'S/P',
        codigo_interno: e.codigo_interno || '',
        nombre_equipo: `${e.marca || ''} ${e.modelo || ''}`.trim() || e.codigo_interno || e.tipo_equipo || 'Equipo',
        categoria: e.tipo_equipo || 'OTROS',
        estado: e.estado || 'DISPONIBLE',
        dias_trabajados: diasTrabajados,
        reports_count: repsEq.length,
        horas_facturables: Number(horasFact.toFixed(1)),
        horas_operadas: Number(horasOp.toFixed(1)),
        horas_sobretiempo: Number(horasSt.toFixed(1)),
        horas_standby_cliente: Number(standbyCli.toFixed(1)),
        horas_standby_gsp: Number(standbyGsp.toFixed(1)),
        factor_eficiencia_cobro_pct: factorEficienciaCobroPct,
        utilizacion_pct: utilizacionPct,
        produccion_neta: Math.round(produccionNeta),
        costo_operacional: costoOperacional,
        costo_mantenimiento: costoMantenimiento,
        costo_fijo_mensual: costoFijoMensual,
        costo_fijo_periodo: costoFijoPeriodo,
        costo_total: costoTotal,
        margen_neto: Math.round(margenNeto),
        margen_pct: margenPct,
        productividad_hora: productividadHora,
        costo_hora: costoHora,
        margen_hora: margenHora,
        produccion_dia: produccionDia,
        horas_por_dia: horasPorDia
      };
    }).sort((a, b) => b.produccion_neta - a.produccion_neta || b.costo_total - a.costo_total);

    const totalesFlota = equipos.reduce(
      (t, eq) => {
        t.total_equipos += 1;
        if (eq.dias_trabajados > 0) t.equipos_activos += 1;
        t.produccion_neta += eq.produccion_neta;
        t.costo_operacional += eq.costo_operacional;
        t.costo_mantenimiento += eq.costo_mantenimiento;
        t.costo_fijo_periodo += eq.costo_fijo_periodo;
        t.costo_total += eq.costo_total;
        t.horas_facturables += eq.horas_facturables;
        t.horas_operadas += eq.horas_operadas;
        t.horas_sobretiempo += eq.horas_sobretiempo;
        t.horas_standby_cliente += eq.horas_standby_cliente;
        t.horas_standby_gsp += eq.horas_standby_gsp;
        t.suma_dias_trabajados += eq.dias_trabajados;
        t.suma_utilizacion += eq.utilizacion_pct;
        return t;
      },
      {
        total_equipos: 0, equipos_activos: 0, produccion_neta: 0,
        costo_operacional: 0, costo_mantenimiento: 0, costo_fijo_periodo: 0,
        costo_total: 0, horas_facturables: 0, horas_operadas: 0,
        horas_sobretiempo: 0, horas_standby_cliente: 0, horas_standby_gsp: 0,
        suma_dias_trabajados: 0, suma_utilizacion: 0
      }
    );
    totalesFlota.horas_facturables = Number(totalesFlota.horas_facturables.toFixed(1));
    totalesFlota.horas_operadas = Number(totalesFlota.horas_operadas.toFixed(1));
    totalesFlota.horas_sobretiempo = Number(totalesFlota.horas_sobretiempo.toFixed(1));
    totalesFlota.horas_standby_cliente = Number(totalesFlota.horas_standby_cliente.toFixed(1));
    totalesFlota.horas_standby_gsp = Number(totalesFlota.horas_standby_gsp.toFixed(1));
    totalesFlota.margen_neto = totalesFlota.produccion_neta - totalesFlota.costo_total;
    totalesFlota.margen_pct = totalesFlota.produccion_neta > 0 ? Number(((totalesFlota.margen_neto / totalesFlota.produccion_neta) * 100).toFixed(1)) : 0;
    totalesFlota.utilizacion_promedio_pct = totalesFlota.total_equipos > 0 ? Number((totalesFlota.suma_utilizacion / totalesFlota.total_equipos).toFixed(1)) : 0;
    totalesFlota.productividad_hora_promedio = totalesFlota.horas_facturables > 0 ? Math.round(totalesFlota.produccion_neta / totalesFlota.horas_facturables) : 0;
    totalesFlota.costo_hora_promedio = totalesFlota.horas_facturables > 0 ? Math.round(totalesFlota.costo_total / totalesFlota.horas_facturables) : 0;
    totalesFlota.margen_hora_promedio = totalesFlota.productividad_hora_promedio - totalesFlota.costo_hora_promedio;
    totalesFlota.produccion_dia_promedio = totalesFlota.suma_dias_trabajados > 0 ? Math.round(totalesFlota.produccion_neta / totalesFlota.suma_dias_trabajados) : 0;
    totalesFlota.horas_dia_promedio = totalesFlota.suma_dias_trabajados > 0 ? Number((totalesFlota.horas_facturables / totalesFlota.suma_dias_trabajados).toFixed(1)) : 0;
    totalesFlota.factor_eficiencia_cobro_pct = totalesFlota.horas_operadas > 0 ? Number(((totalesFlota.horas_facturables / totalesFlota.horas_operadas) * 100).toFixed(1)) : 0;
    delete totalesFlota.suma_utilizacion;
    delete totalesFlota.suma_dias_trabajados;

    return res.status(200).json({
      success: true,
      periodo: { desde, hasta, dias_habiles: diasHabilesPeriodo, dias_calendario: diasCalendarioPeriodo, incluir_internos: incluirInternos },
      comercial: { totales: totalesComercial, pendiente_facturar: pendienteFacturarResumen, ejecutivos: comerciales },
      flota: { totales: totalesFlota, equipos }
    });
  } catch (error) {
    console.error('[DASHBOARD-EJECUTIVO] Error:', error);
    return res.status(500).json({ success: false, message: 'Error generando dashboard ejecutivo', error: error.message });
  }
};

exports.actualizarCostoFijoEquipo = async (req, res) => {
  try {
    const idEquipo = Number(req.params.id_equipo);
    const costo = Number(req.body?.costo_fijo_mensual);
    if (!idEquipo || Number.isNaN(costo) || costo < 0) {
      return res.status(400).json({ success: false, message: 'id_equipo y costo_fijo_mensual (>= 0) son requeridos' });
    }
    const { rows } = await pool.query(
      `UPDATE tequ_equipo
       SET json_data = COALESCE(json_data, '{}'::jsonb) || jsonb_build_object('costo_fijo_mensual', $2::numeric)
       WHERE id_equipo = $1
       RETURNING id_equipo, patente, (json_data->>'costo_fijo_mensual')::numeric AS costo_fijo_mensual`,
      [idEquipo, Math.round(costo)]
    );
    if (rows.length === 0) return res.status(404).json({ success: false, message: 'Equipo no encontrado' });
    return res.status(200).json({ success: true, data: rows[0] });
  } catch (error) {
    console.error('[DASHBOARD-COSTO-FIJO] Error:', error);
    return res.status(500).json({ success: false, message: 'Error actualizando costo fijo', error: error.message });
  }
};

exports.exportarDataWarehouseBIExcel = async (req, res) => {
  try {
    const idEmpresaParam = req.query.id_empresa && req.query.id_empresa !== 'TODAS' ? Number(req.query.id_empresa) : null;
    const incluirInternos = String(req.query.incluir_internos || 'false') === 'true';
    const alcance = String(req.query.alcance || 'historico').toLowerCase() === 'periodo' ? 'periodo' : 'historico';
    const desde = req.query.desde ? String(req.query.desde) : null;
    const hasta = req.query.hasta ? String(req.query.hasta) : null;

    const { buffer, filename } = await generarWorkbookDataWarehouseBI({
      id_empresa: idEmpresaParam,
      incluir_internos: incluirInternos,
      alcance,
      desde,
      hasta
    });

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition');
    return res.status(200).send(buffer);
  } catch (error) {
    console.error('[DASHBOARD-EXPORTAR-BI-EXCEL] Error:', error);
    return res.status(500).json({
      success: false,
      message: 'Error generando exportación Excel Data Warehouse BI',
      error: error.message
    });
  }
};
