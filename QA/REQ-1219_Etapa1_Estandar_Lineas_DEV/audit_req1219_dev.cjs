'use strict';

const path = require('path');
const { Client } = require(path.resolve(__dirname, '../../ejecucion/backend_remoto/node_modules/pg'));
const clasificador = require(path.resolve(__dirname, '../../ejecucion/backend_remoto/src/services/clasificadorLineasComercialesService'));

const DB_URI = 'postgresql://usr_leangsp:usr_gsp_123@servidor.leanglobal.cl:5432/postgres';
const DEV_BASE = 'https://servidor.leanglobal.cl/lg-gsp-dev';

const WITNESS_OTS = [
  { codigo: 'GSP-2612-00124', id_proyecto: 214 },
  { codigo: 'GSP-2612-00105', id_proyecto: 186 },
  { codigo: 'GSP-2611-00070', id_proyecto: 132 },
  { codigo: 'GSP-2611-00006', id_proyecto: 35 },
  { codigo: 'GSP-2612-00113', id_proyecto: 200 }
];

async function fetchJson(url) {
  const res = await fetch(url);
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch (_) {
    json = { raw: text.slice(0, 300) };
  }
  return { status: res.status, ok: res.ok, json };
}

async function main() {
  const client = new Client({ connectionString: DB_URI });
  await client.connect();
  await client.query('SET search_path TO sch_leangsp, public');

  const report = {
    timestamp: new Date().toISOString(),
    environment: 'DEV (sch_leangsp / lg-gsp-dev)',
    hard_gate: {},
    dev_web: {},
    witness_ots: [],
    synthetic_cases: {}
  };

  try {
    // 1. Hard Gate & DEV Deployment
    const webRes = await fetch(`${DEV_BASE}/`);
    report.dev_web = { url: `${DEV_BASE}/`, status: webRes.status, ok: webRes.ok };

    const backlogRes = await client.query(
      `SELECT *
       FROM tcfg_backlog
       WHERE codigo_req = 'REQ-1219'`
    );
    const releaseRes = await client.query(
      `SELECT *
       FROM tcfg_releases
       WHERE version = '2.0.20'`
    );

    report.hard_gate = {
      tcfg_backlog_req1219: backlogRes.rows,
      tcfg_releases_2_0_20: releaseRes.rows
    };

    // 2. Witness OTs (DB + SSOT + Live DEV API)
    for (const w of WITNESS_OTS) {
      const dbRes = await client.query(
        `SELECT *
         FROM tpry_proyecto
         WHERE id_proyecto = $1`,
        [w.id_proyecto]
      );
      const row = dbRes.rows[0] || null;
      const jf = row ? (row.json_field || {}) : {};
      const lineas = clasificador.obtenerLineasVigentesOT(jf);
      const lineasClasificadas = lineas.map((l, idx) => {
        const c = clasificador.clasificarLineaComercial(l);
        return {
          idx,
          descripcion: l.descripcion || l.concepto || l.subcategoria || l.tipo || '(sin desc)',
          tipo: l.tipo || l.categoria || null,
          unidad_raw: l.unidad || l.unidad_cobro || null,
          rol_nodo: c.rol_nodo,
          cod_unidad: c.cod_unidad,
          es_principal_operativo: c.es_principal_operativo,
          es_valor_fijo_unitario: c.es_valor_fijo_unitario,
          subtotal_comercial: c.subtotal_comercial
        };
      });

      const mod = clasificador.resolverPrincipalYModalidadOT(jf);
      const resumen = clasificador.resumirParametrosComercialesOT(jf);

      // Live DEV API calls
      const itsApi = await fetchJson(`${DEV_BASE}/api/operaciones/its/${w.id_proyecto}`);
      const ctxApi = await fetchJson(`${DEV_BASE}/api/operaciones/report/contexto/${w.id_proyecto}`);

      const itsData = itsApi.json?.data || itsApi.json || {};
      const ctxData = ctxApi.json?.data || ctxApi.json || {};

      // Math reconciliation
      const sumaLineasNoApoyo = lineasClasificadas
        .filter(x => x.rol_nodo !== 'APOYO_OPERATIVO')
        .reduce((acc, x) => acc + Number(x.subtotal_comercial || 0), 0);

      report.witness_ots.push({
        id_proyecto: w.id_proyecto,
        codigo_esperado: w.codigo,
        codigo_bd: row ? (row.codi_proyecto || row.codigo || row.codigo_proyecto || jf.codigo_ot || null) : null,
        estado_bd: row ? row.estado : null,
        lineas_count: lineasClasificadas.length,
        lineas_clasificadas: lineasClasificadas,
        ssot_modalidad: {
          modalidad_cobro: mod.modalidadCobro,
          es_valor_fijo: mod.esValorFijo,
          es_mensual: mod.esMensual,
          horas_minimas: mod.horasMinimas,
          horas_minimas_mes: mod.horasMinimasMes || null
        },
        ssot_resumen_its: {
          es_valor_fijo: resumen.esValorFijoPrincipal,
          es_mensual_ot: resumen.esMensualOT,
          es_solo_traslado: resumen.esSoloTraslado,
          valor_hora_principal: resumen.valorHoraPrincipal,
          horas_minimas: resumen.horasMinimasPrincipal,
          valor_fijo_principal: resumen.valorFijoPrincipal,
          valor_adicionales_fijos: resumen.valorAdicionalesFijos,
          lineas_adicionales_fijas: resumen.lineasAdicionalesFijas,
          valor_flete: resumen.valorFlete,
          venta_neta_proyectada: resumen.ventaNetaProyectada
        },
        reconciliacion_matematica: {
          suma_lineas_no_apoyo: sumaLineasNoApoyo,
          venta_neta_proyectada: resumen.ventaNetaProyectada,
          cuadra_venta_neta: Math.abs(sumaLineasNoApoyo - resumen.ventaNetaProyectada) < 0.01
        },
        live_dev_api: {
          its_status: itsApi.status,
          its_modalidad: itsData.modalidad || null,
          its_resumen_financiero: itsData.resumen_financiero ? {
            subtotal_equipos_neto: itsData.resumen_financiero.subtotal_equipos_neto ?? null,
            subtotal_fletes_neto: itsData.resumen_financiero.subtotal_fletes_neto ?? null,
            subtotal_adicionales_neto: itsData.resumen_financiero.subtotal_adicionales_neto ?? null,
            subtotal_base: itsData.resumen_financiero.subtotal_base ?? null,
            total_horas_facturables: itsData.resumen_financiero.total_horas_facturables ?? null
          } : null,
          contexto_status: ctxApi.status,
          contexto_horas_minimas: ctxData.horas_minimas ?? null
        }
      });
    }

    // 3. Synthetic Cases I4 and I9
    const caseI4 = {
      crm_v1: {
        lineas_operativas_vigentes: [
          { tipo: 'PERSONAL CERTIFICADO', subcategoria: 'RIGGER', descripcion: 'Rigger Certificado', unidad: 'Valor Fijo', cantidad: 1, valorUnitario: 85000 },
          { tipo: 'TRASLADOS', subcategoria: 'CAMA BAJA', descripcion: 'Traslado Ida/Vuelta', unidad: 'Traslado Ida/Vuelta', cantidad: 1, valorUnitario: 320000 },
          { tipo: 'GRUAS TELESCOPICAS', subcategoria: 'GRUA 50 TON', descripcion: 'Grúa 50T', unidad: 'Horas Diarias Minimas', pisoMinimo: 8, cantidad_dias: 1, cantidad_horas: 8, valorUnitario: 110000 }
        ]
      }
    };
    const i4Clasif = caseI4.crm_v1.lineas_operativas_vigentes.map(l => clasificador.clasificarLineaComercial(l));
    const i4Mod = clasificador.resolverPrincipalYModalidadOT(caseI4);
    const i4Res = clasificador.resumirParametrosComercialesOT(caseI4);

    const caseI9 = {
      crm_v1: {
        lineas_operativas_vigentes: [
          { tipo: 'GRUAS TELESCOPICAS', subcategoria: 'GRUA 70 TON', descripcion: 'Grúa 70T Valor Fijo', unidad: 'Valor Fijo', cantidad: 1, valorUnitario: 600000 },
          { tipo: 'PERSONAL CERTIFICADO', subcategoria: 'RIGGER', descripcion: 'Rigger por Hora', unidad: 'Hora Efectiva', cantidad_horas: 4, valorUnitario: 15000 }
        ]
      }
    };
    const i9Clasif = caseI9.crm_v1.lineas_operativas_vigentes.map(l => clasificador.clasificarLineaComercial(l));
    const i9Mod = clasificador.resolverPrincipalYModalidadOT(caseI9);
    const i9Res = clasificador.resumirParametrosComercialesOT(caseI9);

    report.synthetic_cases = {
      I4_inverted_order: {
        clasificaciones: i4Clasif.map(c => ({ rol_nodo: c.rol_nodo, cod_unidad: c.cod_unidad, es_principal_operativo: c.es_principal_operativo })),
        modalidad: i4Mod,
        resumen: i4Res
      },
      I9_inverse_fixed_crane_hourly_personal: {
        clasificaciones: i9Clasif.map(c => ({ rol_nodo: c.rol_nodo, cod_unidad: c.cod_unidad, es_principal_operativo: c.es_principal_operativo })),
        modalidad: i9Mod,
        resumen: i9Res
      }
    };

    console.log(JSON.stringify(report, null, 2));
  } finally {
    await client.end();
  }
}

main().catch(err => {
  console.error('AUDIT_ERROR:', err);
  process.exit(1);
});
