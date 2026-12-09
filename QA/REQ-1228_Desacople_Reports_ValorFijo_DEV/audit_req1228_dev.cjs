'use strict';

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const BACKEND_ROOT = path.resolve(__dirname, '../../ejecucion/backend_remoto');
const { Client } = require(path.join(BACKEND_ROOT, 'node_modules/pg'));
const clasificador = require(path.join(BACKEND_ROOT, 'src/services/clasificadorLineasComercialesService'));
const motor = require(path.join(BACKEND_ROOT, 'src/services/motorValorizacionService'));
const reportPdfService = require(path.join(BACKEND_ROOT, 'src/services/reportDiarioPdfService'));
const edpPdfService = require(path.join(BACKEND_ROOT, 'src/services/edpPdfService'));
const tarifasOp = require(path.join(BACKEND_ROOT, 'src/services/tarifasOperadorService'));

const DB_URI = 'postgresql://usr_leangsp:usr_gsp_123@servidor.leanglobal.cl:5432/postgres';
const DEV_BASE = 'https://servidor.leanglobal.cl/lg-gsp-dev';

const MIXED_REGRESSION_OTS = [
  { id_proyecto: 214, codigo: 'GSP-2612-00124', desc: 'Mixta Grua 9h $100k + Flete $200k + Rigger Fijo $80k' },
  { id_proyecto: 186, codigo: 'GSP-2612-00105', desc: 'Mixta Grua 10h $295k + Flete $4.49M + Rigger Fijo $200k' },
  { id_proyecto: 132, codigo: 'GSP-2611-00070', desc: 'Mixta Grua 9h $110k + Flete $1.1M + Rigger Fijo $60k' },
  { id_proyecto: 35,  codigo: 'GSP-2611-00006', desc: 'Mensual 170h $70k + Rigger Fijo $1.2M + Flete $1.5M' }
];

async function fetchJson(url, options = {}) {
  const res = await fetch(url, options);
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch (_) {
    json = { raw: text.slice(0, 400) };
  }
  return { status: res.status, ok: res.ok, json };
}

async function fetchBinary(url) {
  const res = await fetch(url);
  const ab = await res.arrayBuffer();
  const buf = Buffer.from(ab);
  return {
    status: res.status,
    ok: res.ok,
    contentType: res.headers.get('content-type') || '',
    bytes: buf.length,
    isPdfHeader: buf.slice(0, 5).toString('ascii') === '%PDF-',
    buf
  };
}

function extractTextFromHtml(html) {
  return String(html || '')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

async function resolveActiveEdpId(client, idProyecto) {
  const res = await client.query(`
    SELECT id_edp, estado_edp, COALESCE(naturaleza_edp, 'DE_COBRO') AS naturaleza_edp
    FROM tedp_estado_pago
    WHERE id_proyecto = $1 AND COALESCE(estado_edp, '') != 'ANULADO'
    ORDER BY correlativo_edp DESC, id_edp DESC
  `, [idProyecto]);
  if (res.rows.length === 0) return null;
  const activo = res.rows.find(e =>
    e.naturaleza_edp !== 'INFORMATIVO' &&
    ['BORRADOR', 'EN_CONTABILIDAD', 'OBSERVADO_CONTABILIDAD', 'FACTURACION_PARCIAL'].includes(e.estado_edp)
  ) || res.rows.find(e => e.naturaleza_edp !== 'INFORMATIVO') || res.rows[0];
  return activo ? Number(activo.id_edp) : null;
}

async function buildReportHtmlForRow(client, rep) {
  const proyRes = await client.query(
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
  const eqRes = rep.id_equipo ? await client.query('SELECT patente, modelo FROM tequ_equipo WHERE id_equipo = $1', [rep.id_equipo]) : { rows: [] };
  const opRes = rep.id_user_operador ? await client.query('SELECT name_frst, apellido_pat FROM tsec_users WHERE id_user = $1', [rep.id_user_operador]) : { rows: [] };
  const rigRes = rep.id_user_rigger ? await client.query('SELECT name_frst, apellido_pat FROM tsec_users WHERE id_user = $1', [rep.id_user_rigger]) : { rows: [] };
  const valRes = rep.id_user_validador ? await client.query('SELECT name_frst, apellido_pat, rut FROM tsec_users WHERE id_user = $1', [rep.id_user_validador]) : { rows: [] };
  const valUser = valRes.rows[0] || (rep.estado_reporte === 'VALIDADO_ANALISTA' ? { name_frst: rep.validador_nombre || 'Analista PMO', apellido_pat: '' } : null);

  return reportPdfService.buildReportDiarioHtml({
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
      id_proyecto: proyRow.id_proyecto,
      codi_proyecto: proyRow.codi_proyecto || `OT-${rep.id_proyecto}`,
      cliente_nombre: proyRow.cliente_nombre,
      cliente_rut: proyRow.cliente_rut,
      obra_nombre: proyRow.obra_nombre,
      obra_direccion: proyRow.obra_direccion,
      json_field: proyRow.json_field
    },
    validador: valUser,
    codigoFes: rep.codigo_validacion_fes || null,
    excluirAnexos: true
  });
}

async function main() {
  const client = new Client({ connectionString: DB_URI });
  await client.connect();
  await client.query('SET search_path TO sch_leangsp, public');
  const poolShim = { query: (sql, params) => client.query(sql, params) };

  const out = {
    timestamp: new Date().toISOString(),
    environment: 'DEV ONLY (sch_leangsp / https://servidor.leanglobal.cl/lg-gsp-dev)',
    req: 'REQ-1228',
    version: '2.0.25',
    spec: 'SPEC-088 INV-10',
    checks: {}
  };

  try {
    // 1. Unit tests
    const unitTestPath = path.join(BACKEND_ROOT, 'src/utils/__tests__/clasificadorLineasComerciales.test.js');
    const unitOut = execFileSync('node', [unitTestPath], { encoding: 'utf8' }).trim();
    out.checks.unit_tests = {
      script: 'ejecucion/backend_remoto/src/utils/__tests__/clasificadorLineasComerciales.test.js',
      output: unitOut,
      pass: unitOut.includes('ALL ASSERTIONS PASSED')
    };

    // 2. Hard Gate & DEV Web HTTP 200
    const webRes = await fetch(`${DEV_BASE}/`);
    const webHtml = await webRes.text();
    const distDevPath = path.resolve(__dirname, '../../ejecucion/frontend/dist_dev/index.html');
    const localDistHtml = fs.existsSync(distDevPath) ? fs.readFileSync(distDevPath, 'utf8') : '';
    const backlogRes = await client.query(`SELECT * FROM tcfg_backlog WHERE codigo_req = 'REQ-1228'`);
    const releaseRes = await client.query(`SELECT * FROM tcfg_releases WHERE version = '2.0.25'`);
    const bRow = backlogRes.rows[0] || null;
    const rRow = releaseRes.rows[0] || null;

    out.checks.hard_gate_and_dev_web = {
      dev_web_url: `${DEV_BASE}/`,
      dev_web_status: webRes.status,
      dev_web_matches_dist_dev: Boolean(localDistHtml && webHtml.trim() === localDistHtml.trim()),
      tcfg_backlog: bRow,
      tcfg_releases: rRow,
      pass: Boolean(
        webRes.status === 200 &&
        bRow &&
        bRow.estado === 'Implementado' &&
        rRow &&
        rRow.version === '2.0.25' &&
        Array.isArray(rRow.requerimientos_asociados) &&
        rRow.requerimientos_asociados.includes('REQ-1228')
      )
    };

    // 3. White-box DB & API check across ALL VALOR_FIJO OTs in sch_leangsp
    const allProys = (await client.query(`
      SELECT id_proyecto, codi_proyecto, nombre_proyecto, id_proyecto_estado, json_field
      FROM tpry_proyecto
      ORDER BY id_proyecto ASC
    `)).rows;

    const valorFijoProys = [];
    for (const p of allProys) {
      const jf = p.json_field || {};
      const mod = clasificador.resolverPrincipalYModalidadOT(jf);
      if (mod.esValorFijo) {
        valorFijoProys.push({ proyecto: p, mod, resumen: clasificador.resumirParametrosComercialesOT(jf) });
      }
    }

    const valorFijoReportsAudit = [];
    const activeUnlockedFailures = [];
    let totalActiveUnlockedCompliant = 0;
    let totalActiveUnlockedReports = 0;

    for (const item of valorFijoProys) {
      const p = item.proyecto;
      const reps = (await client.query(`
        SELECT id_reporte_avance, id_proyecto, id_edp, dia_correlativo, fecha_reporte,
               estado_reporte, es_reporte_interno, unidad_cobro,
               horas_minimas, horas_operadas, horas_facturables, horas_sobretiempo,
               horas_colacion, id_equipo, id_user_operador, id_user_rigger,
               id_user_validador, codigo_validacion_fes, fecha_inicio_servicio, fecha_termino_servicio,
               horometro_inicio, horometro_termino, id_doc_pdf, ajustes_analista
        FROM tedp_reporte_avance
        WHERE id_proyecto = $1
        ORDER BY id_reporte_avance ASC
      `, [p.id_proyecto])).rows;

      const edps = (await client.query(`
        SELECT id_edp, numero_edp, estado_edp, monto_neto, naturaleza_edp, tipo_emision
        FROM tedp_estado_pago
        WHERE id_proyecto = $1
        ORDER BY id_edp ASC
      `, [p.id_proyecto])).rows;

      const hasLockedEdp = edps.some(e => String(e.estado_edp || '').toUpperCase() === 'FACTURADO_CONFORME');
      const reportsSummary = [];

      for (const r of reps) {
        const isAnulado = String(r.estado_reporte || '').toUpperCase() === 'ANULADO';
        const isInterno = Boolean(r.es_reporte_interno);
        const isActiveUnlocked = !isAnulado && !isInterno && !hasLockedEdp;

        const okValorFijo = (
          r.unidad_cobro === 'VALOR_FIJO' &&
          Number(r.horas_minimas) === 0 &&
          Number(r.horas_facturables) === 0 &&
          Number(r.horas_sobretiempo) === 0
        );

        if (isActiveUnlocked) {
          totalActiveUnlockedReports++;
          if (okValorFijo) totalActiveUnlockedCompliant++;
          else {
            activeUnlockedFailures.push({
              id_proyecto: p.id_proyecto,
              codi_proyecto: p.codi_proyecto,
              id_reporte_avance: r.id_reporte_avance,
              id_edp: r.id_edp,
              estado_reporte: r.estado_reporte,
              unidad_cobro: r.unidad_cobro,
              horas_minimas: Number(r.horas_minimas),
              horas_operadas: Number(r.horas_operadas),
              horas_facturables: Number(r.horas_facturables),
              horas_sobretiempo: Number(r.horas_sobretiempo),
              edps_ot: edps.map(e => `${e.numero_edp}:${e.estado_edp}`)
            });
          }
        }

        reportsSummary.push({
          id_reporte_avance: r.id_reporte_avance,
          dia_correlativo: r.dia_correlativo,
          fecha_reporte: r.fecha_reporte ? new Date(r.fecha_reporte).toISOString().slice(0, 10) : null,
          estado_reporte: r.estado_reporte,
          es_reporte_interno: isInterno,
          unidad_cobro: r.unidad_cobro,
          horas_minimas: Number(r.horas_minimas),
          horas_operadas: Number(r.horas_operadas),
          horas_facturables: Number(r.horas_facturables),
          horas_sobretiempo: Number(r.horas_sobretiempo),
          has_locked_edp: hasLockedEdp,
          active_unlocked_compliant: isActiveUnlocked ? okValorFijo : null
        });
      }

      if (reps.length > 0 || [200, 224].includes(p.id_proyecto)) {
        valorFijoReportsAudit.push({
          id_proyecto: p.id_proyecto,
          codi_proyecto: p.codi_proyecto,
          nombre_proyecto: p.nombre_proyecto,
          id_proyecto_estado: p.id_proyecto_estado,
          modalidad_ssot: item.mod.modalidadCobro,
          valor_fijo_principal: item.resumen.valorFijoPrincipal,
          valor_adicionales_fijos: item.resumen.valorAdicionalesFijos,
          valor_flete: item.resumen.valorFlete,
          venta_neta_proyectada: item.resumen.ventaNetaProyectada,
          edps,
          has_locked_edp: hasLockedEdp,
          reports: reportsSummary
        });
      }
    }

    // Specific spot-checks on #317, #315, #19, #259, #368
    const targetIds = [317, 315, 19, 259, 368];
    const targetRepsRows = (await client.query(`
      SELECT r.*, p.codi_proyecto, p.nombre_proyecto, p.json_field
      FROM tedp_reporte_avance r
      JOIN tpry_proyecto p ON p.id_proyecto = r.id_proyecto
      WHERE r.id_reporte_avance = ANY($1::int[])
      ORDER BY r.id_reporte_avance ASC
    `, [targetIds])).rows;

    const spotChecks = {};
    for (const r of targetRepsRows) {
      const edpsProy = (await client.query(`SELECT id_edp, numero_edp, estado_edp FROM tedp_estado_pago WHERE id_proyecto = $1 ORDER BY id_edp ASC`, [r.id_proyecto])).rows;
      const mod = clasificador.resolverPrincipalYModalidadOT(r.json_field || {});
      spotChecks[`rep_${r.id_reporte_avance}`] = {
        id_reporte_avance: r.id_reporte_avance,
        id_proyecto: r.id_proyecto,
        codi_proyecto: r.codi_proyecto,
        modalidad_ot: mod.modalidadCobro,
        estado_reporte: r.estado_reporte,
        es_reporte_interno: Boolean(r.es_reporte_interno),
        unidad_cobro: r.unidad_cobro,
        horas_minimas: Number(r.horas_minimas),
        horas_operadas: Number(r.horas_operadas),
        horas_facturables: Number(r.horas_facturables),
        horas_sobretiempo: Number(r.horas_sobretiempo),
        edps_proyecto: edpsProy
      };
    }

    // Live API checks for OT 200 and OT 224 (and OT 62 to check motor shield on un-migrated DB rows)
    const api200Ctx = await fetchJson(`${DEV_BASE}/api/operaciones/report/contexto/200`);
    const api200Reps = await fetchJson(`${DEV_BASE}/api/operaciones/report/proyecto/200`);
    const api200Edp = await fetchJson(`${DEV_BASE}/api/operaciones/edp/proyecto/200/resumen`);
    const api224Ctx = await fetchJson(`${DEV_BASE}/api/operaciones/report/contexto/224`);
    const api224Reps = await fetchJson(`${DEV_BASE}/api/operaciones/report/proyecto/224`);
    const api224Edp = await fetchJson(`${DEV_BASE}/api/operaciones/edp/proyecto/224/resumen`);
    const api62Edp = await fetchJson(`${DEV_BASE}/api/operaciones/edp/proyecto/62/resumen`);

    const rep317 = spotChecks.rep_317;
    const rep19 = spotChecks.rep_19;
    const rep259 = spotChecks.rep_259;
    const rep368 = spotChecks.rep_368;

    const spotPass = Boolean(
      rep317 && rep317.unidad_cobro === 'VALOR_FIJO' && rep317.horas_minimas === 0 && rep317.horas_facturables === 0 && rep317.horas_sobretiempo === 0 && Number(rep317.horas_operadas.toFixed(2)) === 1.70 &&
      rep19 && rep19.unidad_cobro === 'VALOR_FIJO' && rep19.horas_minimas === 0 && rep19.horas_facturables === 0 && rep19.horas_sobretiempo === 0 && Number(rep19.horas_operadas.toFixed(2)) === 9.00 &&
      rep259 && rep259.unidad_cobro === 'VALOR_FIJO' && rep259.horas_minimas === 0 && rep259.horas_facturables === 0 && rep259.horas_sobretiempo === 0 && Number(rep259.horas_operadas.toFixed(2)) === 1.10 &&
      rep368 && rep368.unidad_cobro === 'VALOR_FIJO' && rep368.horas_minimas === 0 && rep368.horas_facturables === 0 && rep368.horas_sobretiempo === 0 && Number(rep368.horas_operadas.toFixed(2)) === 1.00
    );

    out.checks.valor_fijo_db_and_api = {
      total_valor_fijo_ots_in_db: valorFijoProys.length,
      total_active_unlocked_reports: totalActiveUnlockedReports,
      total_active_unlocked_compliant: totalActiveUnlockedCompliant,
      active_unlocked_failures_count: activeUnlockedFailures.length,
      active_unlocked_failures: activeUnlockedFailures,
      spot_checks_pass: spotPass,
      spot_checks: spotChecks,
      live_api_ot200: {
        contexto_status: api200Ctx.status,
        contexto_horas_minimas: api200Ctx.json?.data?.horas_minimas ?? api200Ctx.json?.horas_minimas,
        reports_status: api200Reps.status,
        reports_317_from_api: (api200Reps.json?.data || api200Reps.json?.reports || []).find(r => Number(r.id_reporte_avance) === 317) ? {
          unidad_cobro: (api200Reps.json?.data || api200Reps.json?.reports || []).find(r => Number(r.id_reporte_avance) === 317).unidad_cobro,
          horas_minimas: Number((api200Reps.json?.data || api200Reps.json?.reports || []).find(r => Number(r.id_reporte_avance) === 317).horas_minimas),
          horas_operadas: Number((api200Reps.json?.data || api200Reps.json?.reports || []).find(r => Number(r.id_reporte_avance) === 317).horas_operadas),
          horas_facturables: Number((api200Reps.json?.data || api200Reps.json?.reports || []).find(r => Number(r.id_reporte_avance) === 317).horas_facturables),
          horas_sobretiempo: Number((api200Reps.json?.data || api200Reps.json?.reports || []).find(r => Number(r.id_reporte_avance) === 317).horas_sobretiempo)
        } : null,
        edp_resumen_status: api200Edp.status,
        edp_resumen_modalidad: api200Edp.json?.data?.modalidad || null,
        edp_resumen_total_horas_facturables: api200Edp.json?.data?.resumen_financiero?.total_horas_facturables ?? null,
        edp_resumen_total_neto: api200Edp.json?.data?.resumen_financiero?.total_neto ?? null
      },
      live_api_ot224: {
        contexto_status: api224Ctx.status,
        contexto_horas_minimas: api224Ctx.json?.data?.horas_minimas ?? api224Ctx.json?.horas_minimas,
        reports_status: api224Reps.status,
        edp_resumen_status: api224Edp.status,
        edp_resumen_modalidad: api224Edp.json?.data?.modalidad || null,
        edp_resumen_total_horas_facturables: api224Edp.json?.data?.resumen_financiero?.total_horas_facturables ?? null,
        edp_resumen_total_neto: api224Edp.json?.data?.resumen_financiero?.total_neto ?? null
      },
      live_api_ot62_motor_shield: {
        edp_resumen_status: api62Edp.status,
        edp_resumen_modalidad: api62Edp.json?.data?.modalidad || null,
        edp_resumen_total_horas_facturables: api62Edp.json?.data?.resumen_financiero?.total_horas_facturables ?? null,
        edp_resumen_total_horas_operadas: api62Edp.json?.data?.resumen_financiero?.total_horas_operadas ?? null,
        edp_resumen_total_neto: api62Edp.json?.data?.resumen_financiero?.total_neto ?? null
      },
      valor_fijo_ots_with_reports_or_witness: valorFijoReportsAudit,
      pass: activeUnlockedFailures.length === 0 && spotPass && api200Edp.status === 200 && api224Edp.status === 200
    };

    // 4. RRHH Immunity Verification on OT 200 (#317)
    const api200Its = await fetchJson(`${DEV_BASE}/api/operaciones/its/200`);
    const edp200ActiveId = await resolveActiveEdpId(client, 200);
    const motor200 = await motor.calcularLiquidacionProyecto(200, poolShim, edp200ActiveId ? { idEdp: edp200ActiveId } : {});

    const its200Data = api200Its.json?.data || {};
    const its200Jornadas = its200Data.jornadas || [];
    const its200Costos = its200Data.costos || {};
    const rep317Full = targetRepsRows.find(r => Number(r.id_reporte_avance) === 317);
    const liqPersonalDb317 = rep317Full?.ajustes_analista?.liquidacion_personal_dia || null;
    const opCostItems = Array.isArray(its200Costos.costo_hora_operador) ? its200Costos.costo_hora_operador : [];
    const viaticoItems = Array.isArray(its200Costos.alimentacion) ? its200Costos.alimentacion : [];
    const totalCostoOpIts200 = opCostItems.reduce((acc, c) => acc + Number(c.monto_total || 0), 0);
    const totalViaticoIts200 = viaticoItems.reduce((acc, c) => acc + Number(c.monto_total || 0), 0);

    const eq317 = rep317Full?.id_equipo ? (await client.query(`SELECT tipo_equipo, modelo, capacidad_maxima FROM tequ_equipo WHERE id_equipo = $1`, [rep317Full.id_equipo])).rows[0] : {};
    const catTarifas = await tarifasOp.obtenerTarifasDesdeBD(poolShim);
    const infoTarifa200 = tarifasOp.resolverTarifaPorCotizacion(
      rep317Full?.json_field?.crm_v1?.lineas_servicio || [],
      { tipo_equipo: eq317?.tipo_equipo || 'Grúa', equipo_modelo: eq317?.modelo || '', capacidad_maxima: eq317?.capacidad_maxima || 0 },
      catTarifas
    );
    const rrhhCalcHoras317 = tarifasOp.calcularLiquidacionHorasDia({
      hora_salida: '08:00',
      hora_llegada: '08:00',
      hora_inicio: '08:00',
      hora_termino: '09:42',
      hora_retorno: '09:42',
      colacion_minutos: Math.round(Number(rep317Full?.horas_colacion || 0) * 60),
      horas_reales_report: Number(rep317Full?.horas_operadas || 0),
      regimen: (rep317Full?.json_field?.ejecucion_v1?.regimen_operacional || rep317Full?.json_field?.crm_v1?.regimen_operacional || 'URBANO'),
      horas_minimas: 8
    });

    out.checks.rrhh_immunity_ot200 = {
      api_its_200_status: api200Its.status,
      its_cabecera: {
        id_its: its200Data.its?.id_its ?? null,
        estado_its: its200Data.its?.estado_its ?? null,
        es_valor_fijo: its200Data.its?.es_valor_fijo ?? null,
        valor_fijo_principal: its200Data.its?.valor_fijo_principal ?? null,
        total_ingresos_facturables: Number(its200Data.its?.total_ingresos_facturables || 0),
        total_costos_operacionales: Number(its200Data.its?.total_costos_operacionales || 0)
      },
      its_jornadas_stored: its200Jornadas.map(j => ({
        id_jornada: j.id_jornada,
        id_reporte_avance: j.id_reporte_avance,
        tipo_servicio: j.tipo_servicio,
        horas_reales: Number(j.horas_reales ?? 0),
        horas_report: Number(j.horas_report ?? 0),
        tarifa_hora: Number(j.tarifa_hora ?? 0),
        subtotal: Number(j.subtotal ?? 0)
      })),
      costos_rrhh_its200: {
        total_costo_operador_clp: totalCostoOpIts200,
        total_viatico_alimentacion_clp: totalViaticoIts200,
        costo_hora_operador: opCostItems.map(c => ({
          id_costo_item: c.id_costo_item,
          nombre_personal: c.nombre_personal,
          cantidad_unidades: Number(c.cantidad_unidades),
          precio_unitario: Number(c.precio_unitario),
          monto_total: Number(c.monto_total),
          horas_reales_equipo: c.horas_reales_equipo,
          horas_faena_pagar: c.horas_faena_pagar
        })),
        alimentacion_viaticos: viaticoItems.map(c => ({
          id_costo_item: c.id_costo_item,
          nombre_personal: c.nombre_personal,
          monto_total: Number(c.monto_total),
          horas_efectivas: c.horas_efectivas,
          concepto_detalle: c.concepto_detalle
        }))
      },
      db_rep317_liquidacion_personal_dia: liqPersonalDb317 ? {
        operador_nombre: liqPersonalDb317.operador_nombre,
        regimen: liqPersonalDb317.regimen,
        horas_faena_sugeridas: liqPersonalDb317.horas_faena_sugeridas,
        horas_faena_pagar: liqPersonalDb317.horas_faena_pagar,
        precio_unitario: liqPersonalDb317.precio_unitario,
        monto_total_hora_operador: liqPersonalDb317.monto_total_hora_operador,
        monto_viatico_operador: liqPersonalDb317.monto_viatico_operador,
        validado_rrhh: liqPersonalDb317.validado_rrhh
      } : null,
      tarifas_operador_recalc_from_1_7h: {
        info_tarifa: infoTarifa200,
        rrhh_calc_horas_317: rrhhCalcHoras317,
        expected_monto_1_7h_clp: Math.round(rrhhCalcHoras317.horas_totales_pagar * infoTarifa200.valor_hora)
      },
      motor_calcularLiquidacionProyecto_200_idEdp: {
        id_edp: edp200ActiveId,
        modalidad: motor200.modalidad,
        total_horas_operadas: motor200.resumen_financiero.total_horas_operadas,
        total_horas_facturables: motor200.resumen_financiero.total_horas_facturables,
        subtotal_equipos_neto: motor200.resumen_financiero.subtotal_equipos_neto,
        subtotal_base: motor200.resumen_financiero.subtotal_base,
        total_neto: motor200.resumen_financiero.total_neto
      },
      pass: Boolean(
        api200Its.status === 200 &&
        Number(its200Data.its?.total_ingresos_facturables) === 600000 &&
        opCostItems.length > 0 &&
        totalCostoOpIts200 === 25000 &&
        totalViaticoIts200 === 3000 &&
        liqPersonalDb317?.validado_rrhh === true &&
        liqPersonalDb317?.monto_total_hora_operador === 25000 &&
        liqPersonalDb317?.monto_viatico_operador === 3000 &&
        Math.abs(rrhhCalcHoras317.horas_totales_pagar - 1.7) < 0.01 &&
        motor200.modalidad === 'VALOR_FIJO' &&
        motor200.resumen_financiero.total_horas_facturables === 0 &&
        Math.abs(motor200.resumen_financiero.total_horas_operadas - 1.7) < 0.01 &&
        motor200.resumen_financiero.total_neto === 600000
      )
    };

    // 5. Report PDF & EDP PDF HTML verification
    const reportPdfChecks = {};
    for (const r of targetRepsRows) {
      if (Number(r.id_reporte_avance) === 315) continue;
      const html = await buildReportHtmlForRow(client, r);
      const txt = extractTextFromHtml(html);
      const countTotalFacturable = (txt.match(/Total Facturable/gi) || []).length;
      const countParaEstadoPago = (txt.match(/Para Estado Pago/gi) || []).length;
      const hasHorasOperadas = /Horas Operadas/i.test(txt);
      const hasRespaldoTecnico = /Respaldo Técnico/i.test(txt);
      const expectedHrsStr = `${Number(r.horas_operadas).toFixed(1)} hrs`;
      reportPdfChecks[`rep_${r.id_reporte_avance}`] = {
        id_reporte_avance: r.id_reporte_avance,
        id_proyecto: r.id_proyecto,
        expected_horas_operadas_str: expectedHrsStr,
        contains_expected_horas_operadas_str: txt.includes(expectedHrsStr),
        occurrences_Total_Facturable: countTotalFacturable,
        occurrences_Para_Estado_Pago: countParaEstadoPago,
        has_Horas_Operadas: hasHorasOperadas,
        has_Respaldo_Tecnico: hasRespaldoTecnico,
        pass: countTotalFacturable === 0 && countParaEstadoPago === 0 && hasHorasOperadas && hasRespaldoTecnico && txt.includes(expectedHrsStr)
      };
    }

    const liveRep317Pdf = await fetchBinary(`${DEV_BASE}/api/operaciones/report/317/pdf?excluir_anexos=true`);
    const p200Row = (await client.query(`
      SELECT p.*, clt.name_empresa AS cliente_nombre, clt.rut_empresa AS cliente_rut
      FROM tpry_proyecto p
      LEFT JOIN tpar_empresas clt ON clt.id_empresa = p.id_empresa_cliente
      WHERE p.id_proyecto = 200
    `)).rows[0];
    const edp200Row = (await client.query(`SELECT * FROM tedp_estado_pago WHERE id_proyecto = 200 ORDER BY id_edp DESC LIMIT 1`)).rows[0];
    const edp200Html = edpPdfService.buildEdpHtml({
      edp: {
        ...edp200Row,
        monto_neto: motor200.resumen_financiero.total_neto,
        monto_subtotal_base: motor200.resumen_financiero.subtotal_base,
        horas_facturables_totales: motor200.resumen_financiero.total_horas_facturables
      },
      proyecto: {
        ...p200Row,
        cliente_nombre: p200Row.cliente_nombre || p200Row.json_field?.crm_v1?.cliente?.razon_social || 'FINNING',
        cliente_rut: p200Row.cliente_rut || p200Row.json_field?.crm_v1?.cliente?.rut || 'S/R'
      },
      reports: motor200.detalle_jornadas,
      detalles_adicionales: motor200.detalles_pdf,
      omitirAnexoResumenHtml: true
    });
    const edp200Txt = extractTextFromHtml(edp200Html);
    const edp200HasValorFijoSumaAlzada = edp200Txt.includes('VALOR FIJO / SUMA ALZADA');
    const edp200CountDesgloseHoras = (edp200Txt.match(/Desglose Horas/gi) || []).length;

    const liveEdp200Pdf = await fetchBinary(`${DEV_BASE}/api/operaciones/edp/proyecto/200/pdf?excluir_anexos=true`);

    out.checks.pdf_verification = {
      report_html_checks: reportPdfChecks,
      live_report_317_pdf: {
        url: `${DEV_BASE}/api/operaciones/report/317/pdf?excluir_anexos=true`,
        status: liveRep317Pdf.status,
        content_type: liveRep317Pdf.contentType,
        bytes: liveRep317Pdf.bytes,
        is_pdf_header: liveRep317Pdf.isPdfHeader
      },
      edp_200_html_check: {
        has_VALOR_FIJO_SUMA_ALZADA: edp200HasValorFijoSumaAlzada,
        occurrences_Desglose_Horas: edp200CountDesgloseHoras,
        pass: edp200HasValorFijoSumaAlzada && edp200CountDesgloseHoras === 0
      },
      live_edp_200_pdf: {
        url: `${DEV_BASE}/api/operaciones/edp/proyecto/200/pdf?excluir_anexos=true`,
        status: liveEdp200Pdf.status,
        content_type: liveEdp200Pdf.contentType,
        bytes: liveEdp200Pdf.bytes,
        is_pdf_header: liveEdp200Pdf.isPdfHeader
      },
      pass: Boolean(
        Object.values(reportPdfChecks).every(c => c.pass) &&
        liveRep317Pdf.status === 200 &&
        liveRep317Pdf.isPdfHeader &&
        liveRep317Pdf.bytes > 10000 &&
        edp200HasValorFijoSumaAlzada &&
        edp200CountDesgloseHoras === 0 &&
        liveEdp200Pdf.status === 200 &&
        liveEdp200Pdf.isPdfHeader &&
        liveEdp200Pdf.bytes > 10000
      )
    };

    // 6. Zero Regression Check on Etapa 1 Mixed Hourly/Monthly OTs (214, 186, 132, 35)
    const regressionResults = [];
    for (const w of MIXED_REGRESSION_OTS) {
      const pRow = (await client.query(`SELECT id_proyecto, codi_proyecto, nombre_proyecto, json_field FROM tpry_proyecto WHERE id_proyecto = $1`, [w.id_proyecto])).rows[0];
      const mod = clasificador.resolverPrincipalYModalidadOT(pRow?.json_field || {});
      const edpActiveId = await resolveActiveEdpId(client, w.id_proyecto);
      const liq = await motor.calcularLiquidacionProyecto(w.id_proyecto, poolShim, edpActiveId ? { idEdp: edpActiveId } : {});
      const edpApi = await fetchJson(`${DEV_BASE}/api/operaciones/edp/proyecto/${w.id_proyecto}/resumen`);
      const itsApi = await fetchJson(`${DEV_BASE}/api/operaciones/its/${w.id_proyecto}`);
      const activeReps = (await client.query(`
        SELECT * FROM tedp_reporte_avance
        WHERE id_proyecto = $1 AND COALESCE(estado_reporte,'') != 'ANULADO' AND COALESCE(es_reporte_interno, false) = false
        ORDER BY id_reporte_avance ASC
      `, [w.id_proyecto])).rows;

      let repHtmlOk = true;
      let repHtmlSample = null;
      if (activeReps.length > 0) {
        const html = await buildReportHtmlForRow(client, activeReps[0]);
        const txt = extractTextFromHtml(html);
        const isMensual = mod.modalidadCobro === 'HRS_MES';
        repHtmlOk = txt.includes('Total Facturable') && txt.includes('Para Estado Pago') && !txt.includes('Respaldo Técnico');
        repHtmlSample = {
          id_reporte_avance: activeReps[0].id_reporte_avance,
          unidad_cobro: activeReps[0].unidad_cobro,
          horas_operadas: Number(activeReps[0].horas_operadas),
          horas_facturables: Number(activeReps[0].horas_facturables),
          has_Total_Facturable: txt.includes('Total Facturable'),
          has_Para_Estado_Pago: txt.includes('Para Estado Pago'),
          is_mensual: isMensual
        };
      }

      const apiNeto = Number(edpApi.json?.data?.resumen_financiero?.total_neto ?? 0);
      const apiHrsFact = Number(edpApi.json?.data?.resumen_financiero?.total_horas_facturables ?? 0);

      regressionResults.push({
        id_proyecto: w.id_proyecto,
        codi_proyecto: pRow?.codi_proyecto || w.codigo,
        desc: w.desc,
        edp_active_id: edpActiveId,
        modalidad_ssot: mod.modalidadCobro,
        es_valor_fijo: mod.esValorFijo,
        motor_modalidad: liq.modalidad,
        motor_total_horas_facturables: liq.resumen_financiero.total_horas_facturables,
        motor_total_neto: liq.resumen_financiero.total_neto,
        api_edp_status: edpApi.status,
        api_edp_total_horas_facturables: apiHrsFact,
        api_edp_total_neto: apiNeto,
        api_its_status: itsApi.status,
        active_reports_count: activeReps.length,
        rep_html_sample: repHtmlSample,
        pass: Boolean(
          mod.esValorFijo === false &&
          liq.resumen_financiero.total_horas_facturables > 0 &&
          liq.resumen_financiero.total_neto > 0 &&
          edpApi.status === 200 &&
          itsApi.status === 200 &&
          Math.abs(apiNeto - liq.resumen_financiero.total_neto) < 1 &&
          Math.abs(apiHrsFact - liq.resumen_financiero.total_horas_facturables) < 0.01 &&
          repHtmlOk
        )
      });
    }

    out.checks.etapa1_mixed_hourly_regression = {
      ots: regressionResults,
      pass: regressionResults.every(r => r.pass)
    };

    out.overall_pass = Boolean(
      out.checks.unit_tests.pass &&
      out.checks.hard_gate_and_dev_web.pass &&
      out.checks.valor_fijo_db_and_api.pass &&
      out.checks.rrhh_immunity_ot200.pass &&
      out.checks.pdf_verification.pass &&
      out.checks.etapa1_mixed_hourly_regression.pass
    );
  } finally {
    await client.end();
  }

  const outPath = path.resolve(__dirname, 'audit_output.json');
  fs.writeFileSync(outPath, JSON.stringify(out, null, 2), 'utf8');
  console.log('AUDIT_COMPLETE ->', outPath);
  console.log('OVERALL_PASS:', out.overall_pass);
  process.exit(0);
}

main().catch(err => {
  console.error('AUDIT_FATAL:', err);
  process.exit(1);
});
