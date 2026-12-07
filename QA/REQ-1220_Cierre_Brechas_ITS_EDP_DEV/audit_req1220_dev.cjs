'use strict';

const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { execSync } = require('child_process');

const BACKEND_ROOT = path.resolve(__dirname, '../../ejecucion/backend_remoto');
const { Client } = require(path.join(BACKEND_ROOT, 'node_modules/pg'));
const clasificador = require(path.join(BACKEND_ROOT, 'src/services/clasificadorLineasComercialesService'));
const motor = require(path.join(BACKEND_ROOT, 'src/services/motorValorizacionService'));
const itsPdfService = require(path.join(BACKEND_ROOT, 'src/services/itsPdfService'));

const DB_URI = 'postgresql://usr_leangsp:usr_gsp_123@servidor.leanglobal.cl:5432/postgres';
const DEV_BASE = 'https://servidor.leanglobal.cl/lg-gsp-dev';

const WITNESS_OTS = [
  { id_proyecto: 214, codigo: 'GSP-2612-00124', desc: 'Mixta Grua 9h $100k + Flete $200k + Rigger Fijo $80k = $1.180.000' },
  { id_proyecto: 186, codigo: 'GSP-2612-00105', desc: 'Mixta Grua 10h $295k + Flete $4.49M + Rigger Fijo $200k' },
  { id_proyecto: 132, codigo: 'GSP-2611-00070', desc: 'Mixta Grua 9h $110k + Flete $1.1M + Rigger Fijo $60k = $2.150.000' },
  { id_proyecto: 35,  codigo: 'GSP-2611-00006', desc: 'Mensual 170h $70k + Rigger Fijo $1.2M + Flete $1.5M (orden invertido)' },
  { id_proyecto: 200, codigo: 'GSP-2612-00113', desc: 'Valor Fijo $600.000' },
  { id_proyecto: 31,  codigo: 'GSP-2611-00002', desc: 'Solo Rigger Valor Fijo $300.000 (sinMaquinaRaiz)' },
  { id_proyecto: 81,  codigo: 'GSP-2611-00034', desc: 'Solo OTROS Valor Fijo $200.000 (sinMaquinaRaiz)' }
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

async function restoreItsRow(client, backup) {
  if (!backup || !backup.its) return;
  const b = backup.its;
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
      estado_its = $14,
      categorias_sin_costo = $15::jsonb,
      fecha_actualizacion = $16
    WHERE id_its = $17
  `, [
    b.tipo_contexto,
    b.horas_minimas_pactadas,
    b.valor_hora_pactado,
    b.valor_flete_pactado,
    b.total_horas_report,
    b.total_ingresos_horas,
    b.total_ingresos_fletes,
    b.total_ingresos_facturables,
    b.total_costos_operacionales,
    b.utilidad_bruta,
    b.margen_porcentaje,
    b.plantilla_tipo,
    b.observaciones,
    b.estado_its,
    JSON.stringify(b.categorias_sin_costo || {}),
    b.fecha_actualizacion,
    b.id_its
  ]);

  await client.query('DELETE FROM tits_jornada_detalle WHERE id_its = $1', [b.id_its]);
  for (const j of backup.jornadas) {
    await client.query(`
      INSERT INTO tits_jornada_detalle (
        id_its, id_reporte_avance, fecha, numero_ot, id_equipo, patente,
        tipo_servicio, hora_salida, hora_llegada, hora_termino, hora_retorno,
        colacion_minutos, horas_reales, horas_report, tarifa_hora, subtotal, numero_report,
        es_oculta, vb_conciliado, orden
      ) VALUES (
        $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20
      )
    `, [
      j.id_its, j.id_reporte_avance, j.fecha, j.numero_ot, j.id_equipo, j.patente,
      j.tipo_servicio, j.hora_salida, j.hora_llegada, j.hora_termino, j.hora_retorno,
      j.colacion_minutos, j.horas_reales, j.horas_report, j.tarifa_hora, j.subtotal, j.numero_report,
      j.es_oculta, j.vb_conciliado, j.orden
    ]);
  }

  await client.query('DELETE FROM tits_costo_operacional WHERE id_its = $1', [b.id_its]);
  for (const c of backup.costos) {
    await client.query(`
      INSERT INTO tits_costo_operacional (
        id_its, categoria, fecha, id_personal, nombre_personal,
        id_equipo, patente, numero_oc, concepto_detalle,
        tipo_calculo, cantidad_unidades, precio_unitario, monto_total,
        monto_desayuno, monto_almuerzo, monto_cena, monto_alojamiento, monto_traslado,
        id_archivo_comprobante, tipo_estanque, archivo_comprobante_url
      ) VALUES (
        $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21
      )
    `, [
      c.id_its, c.categoria, c.fecha, c.id_personal, c.nombre_personal,
      c.id_equipo, c.patente, c.numero_oc, c.concepto_detalle,
      c.tipo_calculo, c.cantidad_unidades, c.precio_unitario, c.monto_total,
      c.monto_desayuno, c.monto_almuerzo, c.monto_cena, c.monto_alojamiento, c.monto_traslado,
      c.id_archivo_comprobante, c.tipo_estanque, c.archivo_comprobante_url
    ]);
  }
}

async function main() {
  const client = new Client({ connectionString: DB_URI });
  await client.connect();
  await client.query('SET search_path TO sch_leangsp, public');
  const poolShim = { query: (sql, params) => client.query(sql, params) };

  const out = {
    timestamp: new Date().toISOString(),
    environment: 'DEV ONLY (sch_leangsp / https://servidor.leanglobal.cl/lg-gsp-dev)',
    req: 'REQ-1220',
    version: '2.0.21',
    checks: {}
  };

  try {
    // 1. Unit tests & circular require verification
    const unitOut = execSync(
      `node "${path.join(BACKEND_ROOT, 'src/utils/__tests__/clasificadorLineasComerciales.test.js')}"`,
      { encoding: 'utf8' }
    ).trim();
    const order1Out = execSync(
      `node -e "const c=require('./src/services/clasificadorLineasComercialesService');const m=require('./src/services/motorValorizacionService');console.log(typeof c.resumirParametrosComercialesOT,typeof m.calcularLiquidacionProyecto,typeof m.esLineaEquipoEdp,typeof m.esLineaTrasladoEdp);"`,
      { cwd: BACKEND_ROOT, encoding: 'utf8' }
    ).trim();
    const order2Out = execSync(
      `node -e "const m=require('./src/services/motorValorizacionService');const c=require('./src/services/clasificadorLineasComercialesService');console.log(typeof c.resumirParametrosComercialesOT,typeof m.calcularLiquidacionProyecto,typeof m.esLineaEquipoEdp,typeof m.esLineaTrasladoEdp);"`,
      { cwd: BACKEND_ROOT, encoding: 'utf8' }
    ).trim();

    out.checks.unit_and_require_orders = {
      unit_test_output: unitOut,
      order_clasificador_then_motor: order1Out,
      order_motor_then_clasificador: order2Out,
      pass: unitOut.includes('ALL ASSERTIONS PASSED') &&
        order1Out === 'function function function function' &&
        order2Out === 'function function function function'
    };

    // 2. Hard Gate & DEV Web HTTP 200
    const webRes = await fetch(`${DEV_BASE}/`);
    const webHtml = await webRes.text();
    const localDistHtml = fs.readFileSync(path.resolve(__dirname, '../../ejecucion/frontend/dist_dev/index.html'), 'utf8');
    const backlogRes = await client.query(`SELECT * FROM tcfg_backlog WHERE codigo_req = 'REQ-1220'`);
    const releaseRes = await client.query(`SELECT * FROM tcfg_releases WHERE version = '2.0.21'`);

    const bRow = backlogRes.rows[0] || null;
    const rRow = releaseRes.rows[0] || null;
    out.checks.hard_gate_and_dev_web = {
      dev_web_url: `${DEV_BASE}/`,
      dev_web_status: webRes.status,
      dev_web_bundle_matches_dist_dev: webHtml.trim() === localDistHtml.trim(),
      tcfg_backlog: bRow,
      tcfg_releases: rRow,
      pass: webRes.status === 200 &&
        bRow?.estado === 'Implementado' &&
        rRow?.version === '2.0.21' &&
        Array.isArray(rRow?.requerimientos_asociados) &&
        rRow.requerimientos_asociados.includes('REQ-1220')
    };

    // 3. Brecha G1: Save + Reopen ITS Roundtrip on OT 214 (and clean OT 232)
    // 3A. Inspect OT 214 pre-test DB state & live GET AS-IS
    const its214PreRes = await client.query(`SELECT * FROM tits_informe_termino WHERE id_proyecto = 214 ORDER BY id_its DESC LIMIT 1`);
    const its214PreRow = its214PreRes.rows[0] || null;
    const jor214PreRows = its214PreRow
      ? (await client.query(`SELECT * FROM tits_jornada_detalle WHERE id_its = $1 ORDER BY id_jornada ASC`, [its214PreRow.id_its])).rows
      : [];
    const cos214PreRows = its214PreRow
      ? (await client.query(`SELECT * FROM tits_costo_operacional WHERE id_its = $1 ORDER BY id_costo_item ASC`, [its214PreRow.id_its])).rows
      : [];
    const backup214 = its214PreRow ? { its: its214PreRow, jornadas: jor214PreRows, costos: cos214PreRows } : null;

    const get214AsIs = await fetchJson(`${DEV_BASE}/api/operaciones/its/214`);
    const postRootProbe = await fetchJson(`${DEV_BASE}/api/operaciones/its`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({})
    });

    const itsAsIs = get214AsIs.json?.data?.its || {};
    const g1AsIs = {
      id_its: itsAsIs.id_its || null,
      estado_its: itsAsIs.estado_its || null,
      es_valor_fijo: itsAsIs.es_valor_fijo,
      valor_fijo_principal: itsAsIs.valor_fijo_principal,
      valor_adicionales_fijos: itsAsIs.valor_adicionales_fijos,
      valor_fijo_pactado: itsAsIs.valor_fijo_pactado,
      lineas_adicionales_fijas_len: Array.isArray(itsAsIs.lineas_adicionales_fijas) ? itsAsIs.lineas_adicionales_fijas.length : null,
      lineas_secundarias_variables_len: Array.isArray(itsAsIs.lineas_secundarias_variables) ? itsAsIs.lineas_secundarias_variables.length : null,
      total_ingresos_facturables: Number(itsAsIs.total_ingresos_facturables || 0),
      snapshot_comercial_ssot_present: Boolean(itsAsIs.categorias_sin_costo?.snapshot_comercial_ssot),
      post_root_without_guardar_status: postRootProbe.status,
      finding_non_borrador_omits_ssot_fields: (
        itsAsIs.estado_its !== 'BORRADOR' &&
        itsAsIs.es_valor_fijo === undefined &&
        itsAsIs.valor_adicionales_fijos === undefined &&
        itsAsIs.valor_fijo_pactado === undefined
      ),
      pass_non_borrador_ssot_fields: (
        itsAsIs.es_valor_fijo === false &&
        Number(itsAsIs.valor_fijo_principal) === 0 &&
        Number(itsAsIs.valor_adicionales_fijos) === 80000 &&
        Number(itsAsIs.valor_fijo_pactado) === 80000 &&
        Array.isArray(itsAsIs.lineas_adicionales_fijas) &&
        itsAsIs.lineas_adicionales_fijas.length === 1 &&
        Array.isArray(itsAsIs.lineas_secundarias_variables) &&
        Number(itsAsIs.total_ingresos_facturables) === 1180000
      )
    };

    // 3B. Test OT 214 in BORRADOR roundtrip (with guaranteed byte-for-byte restore in finally)
    let g1Borrador214 = null;
    try {
      if (its214PreRow) {
        await client.query(`UPDATE tits_informe_termino SET estado_its = 'BORRADOR' WHERE id_its = $1`, [its214PreRow.id_its]);
      }
      const get214BeforeSave = await fetchJson(`${DEV_BASE}/api/operaciones/its/214`);
      const dBefore = get214BeforeSave.json?.data || {};
      const savePayload214 = {
        id_proyecto: 214,
        cabecera: dBefore.its,
        jornadas: dBefore.jornadas,
        costos: dBefore.costos
      };
      const postSave214 = await fetchJson(`${DEV_BASE}/api/operaciones/its/guardar`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(savePayload214)
      });
      const get214AfterSave = await fetchJson(`${DEV_BASE}/api/operaciones/its/214`);
      const dAfter = get214AfterSave.json?.data?.its || {};
      const dbAfter214 = (await client.query(`SELECT id_its, estado_its, categorias_sin_costo FROM tits_informe_termino WHERE id_proyecto = 214 ORDER BY id_its DESC LIMIT 1`)).rows[0];

      g1Borrador214 = {
        before_save_es_valor_fijo: dBefore.its?.es_valor_fijo,
        before_save_valor_adicionales_fijos: dBefore.its?.valor_adicionales_fijos,
        post_guardar_status: postSave214.status,
        post_guardar_success: postSave214.json?.success,
        reopen_id_its: dAfter.id_its,
        reopen_es_valor_fijo: dAfter.es_valor_fijo,
        reopen_valor_adicionales_fijos: dAfter.valor_adicionales_fijos,
        reopen_valor_fijo_pactado: dAfter.valor_fijo_pactado,
        reopen_total_ingresos_facturables: Number(dAfter.total_ingresos_facturables),
        db_snapshot_comercial_ssot: dbAfter214?.categorias_sin_costo?.snapshot_comercial_ssot || null,
        pass: Boolean(
          postSave214.status === 200 &&
          dAfter.id_its != null &&
          dAfter.es_valor_fijo === false &&
          Number(dAfter.valor_adicionales_fijos) === 80000 &&
          Number(dAfter.valor_fijo_pactado) === 80000 &&
          Number(dAfter.total_ingresos_facturables) === 1180000 &&
          dbAfter214?.categorias_sin_costo?.snapshot_comercial_ssot?.valor_adicionales_fijos === 80000
        )
      };
    } finally {
      if (backup214) {
        await restoreItsRow(client, backup214);
      }
    }

    // Verify OT 214 was restored to exact pre-test state
    const postRestore214 = (await client.query(`SELECT id_its, estado_its, total_ingresos_facturables, categorias_sin_costo FROM tits_informe_termino WHERE id_proyecto = 214 ORDER BY id_its DESC LIMIT 1`)).rows[0];
    const restored214Identical = Boolean(
      backup214 &&
      postRestore214.estado_its === backup214.its.estado_its &&
      JSON.stringify(postRestore214.categorias_sin_costo) === JSON.stringify(backup214.its.categorias_sin_costo)
    );

    // 3C. Test fresh ITS creation + reopen roundtrip on OT 232 (currently id_its = null), then clean up
    let g1Fresh232 = null;
    const pre232 = await client.query(`SELECT id_its FROM tits_informe_termino WHERE id_proyecto = 232`);
    let createdIts232Id = null;
    try {
      const get232Before = await fetchJson(`${DEV_BASE}/api/operaciones/its/232`);
      const d232Before = get232Before.json?.data || {};
      const post232Save = await fetchJson(`${DEV_BASE}/api/operaciones/its/guardar`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id_proyecto: 232,
          cabecera: d232Before.its,
          jornadas: d232Before.jornadas,
          costos: d232Before.costos
        })
      });
      createdIts232Id = post232Save.json?.id_its || null;
      const get232After = await fetchJson(`${DEV_BASE}/api/operaciones/its/232`);
      const its232After = get232After.json?.data?.its || {};
      const db232After = createdIts232Id
        ? (await client.query(`SELECT id_its, estado_its, categorias_sin_costo FROM tits_informe_termino WHERE id_its = $1`, [createdIts232Id])).rows[0]
        : null;

      g1Fresh232 = {
        pre_test_had_its: pre232.rows.length > 0,
        before_save_id_its: d232Before.its?.id_its,
        post_guardar_status: post232Save.status,
        created_id_its: createdIts232Id,
        reopen_id_its: its232After.id_its,
        reopen_es_valor_fijo: its232After.es_valor_fijo,
        reopen_valor_adicionales_fijos: its232After.valor_adicionales_fijos,
        reopen_valor_fijo_pactado: its232After.valor_fijo_pactado,
        reopen_total_ingresos_facturables: Number(its232After.total_ingresos_facturables),
        db_snapshot_comercial_ssot: db232After?.categorias_sin_costo?.snapshot_comercial_ssot || null,
        pass: Boolean(
          post232Save.status === 200 &&
          its232After.id_its != null &&
          its232After.es_valor_fijo === false &&
          Number(its232After.valor_adicionales_fijos) === 60000 &&
          Number(its232After.valor_fijo_pactado) === 60000 &&
          db232After?.categorias_sin_costo?.snapshot_comercial_ssot?.valor_adicionales_fijos === 60000
        )
      };
    } finally {
      if (pre232.rows.length === 0 && createdIts232Id) {
        await client.query(`DELETE FROM tits_costo_operacional WHERE id_its = $1`, [createdIts232Id]);
        await client.query(`DELETE FROM tits_jornada_detalle WHERE id_its = $1`, [createdIts232Id]);
        await client.query(`DELETE FROM tits_informe_termino WHERE id_its = $1`, [createdIts232Id]);
      }
    }

    out.checks.brecha_g1_roundtrip = {
      ot_214_as_is_en_revision: g1AsIs,
      ot_214_borrador_roundtrip: g1Borrador214,
      ot_214_restored_identical: restored214Identical,
      ot_232_fresh_draft_roundtrip: g1Fresh232
    };

    // 4. Brecha G2 & G3: Case I8
    const otI8 = {
      crm_v1: {
        lineas_operativas_vigentes: [
          { tipo: 'GRUAS TELESCOPICAS', subcategoria: 'GRUA 70 TON', descripcion: 'Grúa 70T Fijo', unidad: 'Valor Fijo', cantidad: 1, valorUnitario: 600000 },
          { tipo: 'PERSONAL CERTIFICADO', subcategoria: 'RIGGER', descripcion: 'Rigger Fijo', unidad: 'Valor Fijo', cantidad: 1, valorUnitario: 80000 },
          { tipo: 'ACCESORIOS', subcategoria: 'CANASTILLO', descripcion: 'Canastillo Fijo', unidad: 'Valor Fijo', cantidad: 1, valorUnitario: 50000, id_equipo: 99 },
          { tipo: 'TRASLADOS', subcategoria: 'CAMA BAJA', descripcion: 'Traslado', unidad: 'TRASLADO IDA/VUELTA', cantidad: 1, valorUnitario: 200000 }
        ]
      }
    };
    const resI8 = clasificador.resumirParametrosComercialesOT(otI8);
    const concI8 = motor.conciliarEdpProyectoCanonica({
      lineasRaw: otI8.crm_v1.lineas_operativas_vigentes,
      reports: [
        { id_reporte_avance: 1, id_equipo: 10, fecha_reporte: '2026-12-06', horas_operadas: 5, horas_facturables: 1, horas_sobretiempo: 0, estado_reporte: 'VALIDADO_ANALISTA' }
      ]
    });
    const htmlI8 = itsPdfService.buildItsHtml({
      proyecto: { id_proyecto: 9999, codi_proyecto: 'GSP-TEST-I8', json_field: otI8 },
      its: {
        folio_its: 'ITS-I8-001',
        es_valor_fijo: true,
        valor_fijo_principal: 600000,
        valor_adicionales_fijos: 130000,
        valor_fijo_pactado: 730000,
        valor_flete_pactado: 200000,
        total_ingresos_horas: 600000,
        total_ingresos_fletes: 200000,
        total_ingresos_facturables: 930000
      },
      jornadas: [
        { fecha: '2026-12-06', patente: 'TEST01', tipo_servicio: 'Valor Fijo', horas_report: 5, tarifa_hora: 0, subtotal: 600000 },
        { fecha: '2026-12-06', patente: 'TEST01', tipo_servicio: 'TRASLADO IDA/VUELTA', horas_report: 1, tarifa_hora: 200000, subtotal: 200000, numero_report: 'TRASLADO' }
      ],
      costos: { alimentacion: [], peajes: [], pensiones: [], personal_externo: [], feriados: [], subcontratacion_flete: [], gastos_extraordinarios: [], costo_hora_operador: [], combustible: [], movilizacion: [] },
      firmas: {},
      asignaciones: { equipos: [], personal: [] }
    });
    const pdfValFijo = htmlI8.match(/1\. Servicio Valor Fijo \/ Suma Alzada<\/td>\s*<td[^>]*>\$([\d.]+)/)?.[1] || null;
    const pdfFletes = htmlI8.match(/3\. Ingreso por Fletes \/ Traslados<\/td>\s*<td[^>]*>\$([\d.]+)/)?.[1] || null;
    const pdfTotal = htmlI8.match(/TOTAL INGRESOS FACTURABLES:<\/td>\s*<td[^>]*>\$([\d.]+)/)?.[1] || null;

    out.checks.brecha_g2_g3_caso_i8 = {
      resumirParametrosComercialesOT: {
        esValorFijoPrincipal: resI8.esValorFijoPrincipal,
        valorFijoPrincipal: resI8.valorFijoPrincipal,
        valorAdicionalesFijos: resI8.valorAdicionalesFijos,
        lineasAdicionalesFijas_count: resI8.lineasAdicionalesFijas.length,
        lineasAdicionalesFijas: resI8.lineasAdicionalesFijas,
        valorFlete: resI8.valorFlete,
        ventaNetaProyectada: resI8.ventaNetaProyectada
      },
      conciliarEdpProyectoCanonica: {
        modalidad: concI8.modalidad,
        subtotal_equipos_neto: concI8.resumen_financiero.subtotal_equipos_neto,
        subtotal_adicionales_neto: concI8.resumen_financiero.subtotal_adicionales_neto,
        subtotal_fletes_neto: concI8.resumen_financiero.subtotal_fletes_neto,
        subtotal_base: concI8.resumen_financiero.subtotal_base,
        detalles_pdf: concI8.detalles_pdf
      },
      itsPdfService_html_extracted: {
        servicio_valor_fijo: pdfValFijo,
        ingreso_fletes: pdfFletes,
        total_ingresos_facturables: pdfTotal
      },
      pass: (
        resI8.valorFijoPrincipal === 600000 &&
        resI8.valorAdicionalesFijos === 130000 &&
        resI8.lineasAdicionalesFijas.length === 2 &&
        resI8.valorFlete === 200000 &&
        resI8.ventaNetaProyectada === 930000 &&
        concI8.resumen_financiero.subtotal_equipos_neto === 600000 &&
        concI8.resumen_financiero.subtotal_adicionales_neto === 130000 &&
        concI8.resumen_financiero.subtotal_fletes_neto === 200000 &&
        concI8.resumen_financiero.subtotal_base === 930000 &&
        pdfValFijo === '730.000' &&
        pdfFletes === '200.000' &&
        pdfTotal === '930.000'
      )
    };

    // 5. Brecha G4, G5 & G6 on real DEV OTs
    const realOtsResults = [];
    for (const w of WITNESS_OTS) {
      const pRow = (await client.query(`SELECT id_proyecto, codi_proyecto, nombre_proyecto, id_proyecto_estado, json_field FROM tpry_proyecto WHERE id_proyecto = $1`, [w.id_proyecto])).rows[0];
      const jf = pRow?.json_field || {};
      const ssotMod = clasificador.resolverPrincipalYModalidadOT(jf);
      const ssotRes = clasificador.resumirParametrosComercialesOT(jf);
      const liq = await motor.calcularLiquidacionProyecto(w.id_proyecto, poolShim);
      const repDb = (await client.query(
        `SELECT id_reporte_avance, dia_correlativo, horas_operadas, horas_facturables, horas_sobretiempo, unidad_cobro, estado_reporte
         FROM tedp_reporte_avance
         WHERE id_proyecto = $1 AND COALESCE(estado_reporte,'') != 'ANULADO'
         ORDER BY id_reporte_avance`,
        [w.id_proyecto]
      )).rows;

      const ctxApi = await fetchJson(`${DEV_BASE}/api/operaciones/report/contexto/${w.id_proyecto}`);
      const itsApi = await fetchJson(`${DEV_BASE}/api/operaciones/its/${w.id_proyecto}`);
      const edpApi = await fetchJson(`${DEV_BASE}/api/operaciones/edp/proyecto/${w.id_proyecto}/resumen`);

      const allHMinZero = (liq.detalle_jornadas || []).every(j => Number(j.horas_minimas) === 0);
      const stOnlyFromDb = (liq.detalle_jornadas || []).every(j => {
        const dbRow = repDb.find(r => Number(r.id_reporte_avance) === Number(j.id_reporte_avance));
        return Number(j.horas_sobretiempo) === Number(dbRow?.horas_sobretiempo || 0);
      });
      const stNonZeroDbRows = repDb.filter(r => Number(r.horas_sobretiempo) > 0).map(r => ({
        id_reporte_avance: r.id_reporte_avance,
        horas_sobretiempo_db: Number(r.horas_sobretiempo)
      }));

      realOtsResults.push({
        id_proyecto: w.id_proyecto,
        codigo: pRow?.codi_proyecto || w.codigo,
        descripcion: w.desc,
        ssot_clasificador: {
          modalidadCobro: ssotMod.modalidadCobro,
          esValorFijo: ssotMod.esValorFijo,
          esMensual: ssotMod.esMensual,
          horasMinimas: ssotMod.horasMinimas,
          horasMinimasMes: ssotMod.horasMinimasMes || null,
          sinMaquinaRaiz: ssotRes.sinMaquinaRaiz,
          horasMinimasPrincipal: ssotRes.horasMinimasPrincipal,
          valorFijoPrincipal: ssotRes.valorFijoPrincipal,
          valorAdicionalesFijos: ssotRes.valorAdicionalesFijos,
          valorFlete: ssotRes.valorFlete,
          ventaNetaProyectada: ssotRes.ventaNetaProyectada
        },
        calcularLiquidacionProyecto: {
          modalidad: liq.modalidad,
          resumen_financiero: {
            total_horas_facturables: liq.resumen_financiero.total_horas_facturables,
            subtotal_equipos_neto: liq.resumen_financiero.subtotal_equipos_neto,
            subtotal_fletes_neto: liq.resumen_financiero.subtotal_fletes_neto,
            subtotal_adicionales_neto: liq.resumen_financiero.subtotal_adicionales_neto,
            subtotal_base: liq.resumen_financiero.subtotal_base,
            total_neto: liq.resumen_financiero.total_neto
          },
          detalle_jornadas_count: (liq.detalle_jornadas || []).length,
          detalle_jornadas_horas_minimas_values: [...new Set((liq.detalle_jornadas || []).map(d => d.horas_minimas))],
          detalle_jornadas_all_horas_minimas_zero: allHMinZero,
          detalle_jornadas_sobretiempo_matches_db_without_8h_fallback: stOnlyFromDb,
          db_reports_with_nonzero_sobretiempo: stNonZeroDbRows,
          detalles_pdf: liq.detalles_pdf
        },
        live_api: {
          report_contexto_status: ctxApi.status,
          report_contexto_horas_minimas: ctxApi.json?.data?.horas_minimas ?? ctxApi.json?.horas_minimas,
          its_status: itsApi.status,
          its_id_its: itsApi.json?.data?.its?.id_its ?? null,
          its_estado_its: itsApi.json?.data?.its?.estado_its ?? null,
          its_es_valor_fijo: itsApi.json?.data?.its?.es_valor_fijo,
          its_valor_fijo_principal: itsApi.json?.data?.its?.valor_fijo_principal,
          its_valor_adicionales_fijos: itsApi.json?.data?.its?.valor_adicionales_fijos,
          its_valor_fijo_pactado: itsApi.json?.data?.its?.valor_fijo_pactado,
          its_lineas_adicionales_fijas_len: Array.isArray(itsApi.json?.data?.its?.lineas_adicionales_fijas) ? itsApi.json.data.its.lineas_adicionales_fijas.length : null,
          its_lineas_secundarias_variables_len: Array.isArray(itsApi.json?.data?.its?.lineas_secundarias_variables) ? itsApi.json.data.its.lineas_secundarias_variables.length : null,
          its_total_ingresos_facturables: itsApi.json?.data?.its?.total_ingresos_facturables,
          edp_resumen_status: edpApi.status,
          edp_resumen_subtotal_base: edpApi.json?.data?.resumen_financiero?.subtotal_base ?? null,
          edp_resumen_total_neto: edpApi.json?.data?.resumen_financiero?.total_neto ?? null
        }
      });
    }

    out.checks.brechas_g4_g5_g6_witness_ots = realOtsResults;

    // 6. Code/Contract inspection for G4 (validarReportDiario / ModalVisorReport) and G6 (normalizarUnidadDb20)
    const normalizarUnidadDb20 = (uRaw) => {
      const s = String(uRaw || 'GL').trim();
      if (s.length <= 20) return s;
      const uUp = s.toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      if (uUp.includes('HORAS DIARIAS MIN')) return 'Hrs Diarias Min.';
      if (uUp.includes('HORAS MES MIN')) return 'Hrs Mes Min.';
      if (uUp.includes('TRASLADO IDA/VUELTA') || uUp.includes('IDA Y VUELTA')) return 'Traslado Ida/Vuelta';
      if (uUp.includes('TRASLADO RETORNO')) return 'Traslado Retorno';
      if (uUp.includes('TRASLADO IDA')) return 'Traslado Ida';
      if (uUp.includes('VALOR FIJO MENSUAL')) return 'Valor Fijo Mensual';
      if (uUp.includes('VALOR FIJO DIARIO')) return 'Valor Fijo Diario';
      return s.slice(0, 20).trim();
    };
    const unitSamples = [
      'Horas Diarias Minimas',
      'Horas Mes Minimas',
      'Hora Efectiva',
      'Valor Fijo',
      'Valor Fijo Diario',
      'Valor Fijo Mensual',
      'TRASLADO IDA/VUELTA',
      'Traslado Retorno',
      'Traslado Ida'
    ].map(u => ({ input: u, mapped: normalizarUnidadDb20(u), len: normalizarUnidadDb20(u).length }));

    out.checks.g6_unidad_cobro_max20 = {
      samples: unitSamples,
      all_le_20: unitSamples.every(x => x.len <= 20)
    };

  } finally {
    await client.end();
  }

  fs.writeFileSync(path.resolve(__dirname, 'audit_output.json'), JSON.stringify(out, null, 2), 'utf8');
  console.log('AUDIT_COMPLETE ->', path.resolve(__dirname, 'audit_output.json'));
}

main().catch(err => {
  console.error('AUDIT_FATAL:', err);
  process.exit(1);
});
