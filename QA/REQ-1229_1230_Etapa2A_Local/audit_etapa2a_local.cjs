'use strict';

/**
 * Independent Zero-Trust LOCAL-ONLY QA Audit Script
 * Scope: Etapa 2A (2A.1 REQ-1229 + 2A.2 REQ-1230 / v2.0.26 on branch feature/etapa2a-vinculo-cotizador)
 * Hard Lock: ZERO remote SSH / PostgreSQL connections.
 */

const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '../..');
const OUT_JSON = path.join(__dirname, 'audit_output.json');

const report = {
  timestamp: new Date().toISOString(),
  branch: null,
  syntax_checks: [],
  circular_require_checks: {},
  existing_test_suites: [],
  independent_qa_cases: {},
  whitebox_inspections: {},
  all_passed: false
};

function runGitBranch() {
  try {
    return execFileSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();
  } catch (e) {
    return 'UNKNOWN: ' + e.message;
  }
}

function checkSyntax() {
  const files = [
    'ejecucion/backend_remoto/src/models/proyectoModel.js',
    'ejecucion/backend_remoto/src/controllers/asignacionRecursosController.js',
    'ejecucion/backend_remoto/src/services/clasificadorLineasComercialesService.js',
    'ejecucion/backend_remoto/src/controllers/reportDiarioController.js',
    'ejecucion/backend_remoto/src/services/reportDiarioPdfService.js',
    'ejecucion/backend_remoto/src/controllers/controlVivoController.js',
    'ejecucion/backend_remoto/src/controllers/itsController.js',
    'ejecucion/backend_remoto/src/services/motorValorizacionService.js',
    'ejecucion/backend_remoto/src/controllers/estadoPagoController.js',
    'scripts/deploy_etapa2a_v2026_dev.cjs'
  ];

  for (const rel of files) {
    const abs = path.join(ROOT, rel);
    assert.ok(fs.existsSync(abs), `Archivo faltante: ${rel}`);
    execFileSync(process.execPath, ['-c', abs], { cwd: ROOT, encoding: 'utf8' });
    report.syntax_checks.push({ file: rel, status: 'PASS' });
  }
}

function checkCircularRequires() {
  const clasifPath = require.resolve(path.join(ROOT, 'ejecucion/backend_remoto/src/services/clasificadorLineasComercialesService.js'));
  const motorPath = require.resolve(path.join(ROOT, 'ejecucion/backend_remoto/src/services/motorValorizacionService.js'));

  const clearModules = () => {
    delete require.cache[clasifPath];
    delete require.cache[motorPath];
  };

  // Orden 1: clasificador -> motor
  clearModules();
  const c1 = require(clasifPath);
  const m1 = require(motorPath);
  assert.strictEqual(typeof c1.clasificarLineaComercial, 'function');
  assert.strictEqual(typeof c1.resolverPrincipalYModalidadOT, 'function');
  assert.strictEqual(typeof c1.resumirParametrosComercialesOT, 'function');
  assert.strictEqual(typeof m1.conciliarEdpProyectoCanonica, 'function');
  assert.strictEqual(typeof m1.calcularSubtotalNodo, 'function');
  assert.strictEqual(typeof m1.esCompatibleFamiliaEquipo, 'function');

  // Orden 2: motor -> clasificador
  clearModules();
  const m2 = require(motorPath);
  const c2 = require(clasifPath);
  assert.strictEqual(typeof m2.conciliarEdpProyectoCanonica, 'function');
  assert.strictEqual(typeof m2.calcularSubtotalNodo, 'function');
  assert.strictEqual(typeof m2.esCompatibleFamiliaEquipo, 'function');
  assert.strictEqual(typeof c2.clasificarLineaComercial, 'function');
  assert.strictEqual(typeof c2.resolverPrincipalYModalidadOT, 'function');
  assert.strictEqual(typeof c2.resumirParametrosComercialesOT, 'function');

  // Sanity call in both orders
  const sample = { tipo: 'GRUAS TELESCOPICAS', unidad: 'Horas Diarias Minimas', pisoMinimo: 9, cantidad_dias: 2, valorUnitario: 100000 };
  assert.strictEqual(m2.calcularSubtotalNodo(sample), 1800000);
  assert.strictEqual(c2.clasificarLineaComercial(sample).cod_unidad, 'HRS_DIA_MIN');

  report.circular_require_checks = {
    order_clasificador_then_motor: 'PASS',
    order_motor_then_clasificador: 'PASS'
  };
}

function runExistingSuites() {
  const suites = [
    'ejecucion/backend_remoto/src/utils/__tests__/clasificadorLineasComerciales.test.js',
    'ejecucion/backend_remoto/src/utils/__tests__/etapa2aVinculoCotizador.test.js'
  ];

  for (const rel of suites) {
    const abs = path.join(ROOT, rel);
    const stdout = execFileSync(process.execPath, [abs], { cwd: ROOT, encoding: 'utf8' });
    assert.ok(stdout.includes('ALL ASSERTIONS PASSED'), `Suite ${rel} no reportó ALL ASSERTIONS PASSED`);
    report.existing_test_suites.push({ suite: rel, status: 'PASS', output: stdout.trim().split(/\r?\n/).pop() });
  }
}

function runIndependentCases() {
  const {
    normalizarCodUnidad,
    clasificarLineaComercial,
    resolverPrincipalYModalidadOT
  } = require(path.join(ROOT, 'ejecucion/backend_remoto/src/services/clasificadorLineasComercialesService.js'));
  const {
    calcularSubtotalNodo,
    conciliarEdpProyectoCanonica
  } = require(path.join(ROOT, 'ejecucion/backend_remoto/src/services/motorValorizacionService.js'));
  const ProyectoModel = require(path.join(ROOT, 'ejecucion/backend_remoto/src/models/proyectoModel.js'));

  // ---------------------------------------------------------------------------
  // CASE 1: 2A.1 Roundtrip & Units + _mergeAsignacionesOperativas
  // ---------------------------------------------------------------------------
  const lDiario = {
    _uid: 'lin-qa-diario',
    tipo: 'RENTAL',
    subcategoria: 'PLATAFORMA TIJERA',
    descripcion: 'Plataforma arriendo diario',
    unidad: 'Valor Fijo Diario',
    cantidad_dias: 10,
    cantidad: 10,
    pisoMinimo: 0,
    valorUnitario: 50000
  };
  const lMensual = {
    _uid: 'lin-qa-mensual',
    tipo: 'RENTAL',
    subcategoria: 'EQUIPO RENTAL SIN OPERADOR',
    descripcion: 'Arriendo mensual equipo',
    unidad: 'Valor Fijo Mensual',
    cantidad_meses: 2,
    cantidad: 2,
    pisoMinimo: 0,
    valorUnitario: 1500000
  };
  const lHoraEfectiva = {
    _uid: 'lin-qa-he',
    tipo: 'GRUAS TELESCOPICAS',
    subcategoria: 'GRUA 40 TON',
    descripcion: 'Servicio por hora efectiva',
    unidad: 'Hora Efectiva',
    cantidad_horas: 12,
    cantidad: 12,
    pisoMinimo: 0,
    valorUnitario: 40000
  };
  const lHrsDiaMin = {
    _uid: 'lin-qa-hdm',
    tipo: 'GRUAS TELESCOPICAS',
    subcategoria: 'GRUA 70 TON',
    descripcion: 'Servicio horas diarias mínimas',
    unidad: 'Horas Diarias Minimas',
    cantidad_dias: 4,
    cantidad_horas: 9,
    cantidad: 4,
    pisoMinimo: 9,
    valorUnitario: 110000
  };
  const lHrsMesMin = {
    _uid: 'lin-qa-hmm',
    tipo: 'GRUAS TELESCOPICAS',
    subcategoria: 'GRUA 100 TON',
    descripcion: 'Servicio bolsa mensual',
    unidad: 'Horas Mes Minimas',
    cantidad_meses: 1,
    cantidad_horas: 180,
    cantidad: 1,
    pisoMinimo: 180,
    valorUnitario: 85000
  };
  const lTrasladoRetorno = {
    _uid: 'lin-qa-ret',
    tipo: 'TRASLADOS',
    subcategoria: 'CAMA BAJA',
    descripcion: 'Retorno equipo a patio',
    unidad: 'TRASLADO RETORNO',
    cantidad: 1,
    valorUnitario: 220000
  };
  const lValorFijoQty2 = {
    _uid: 'lin-qa-vf2',
    tipo: 'ACCESORIOS',
    subcategoria: 'CANASTILLO',
    descripcion: 'Canastillo Valor Fijo',
    unidad: 'Valor Fijo',
    cantidad: 2,
    valorUnitario: 75000
  };

  assert.strictEqual(calcularSubtotalNodo(lDiario), 500000);
  assert.strictEqual(clasificarLineaComercial(lDiario).cod_unidad, 'VALOR_FIJO_DIARIO');

  assert.strictEqual(calcularSubtotalNodo(lMensual), 3000000);
  assert.strictEqual(clasificarLineaComercial(lMensual).cod_unidad, 'VALOR_FIJO_MENSUAL');

  assert.strictEqual(calcularSubtotalNodo(lHoraEfectiva), 480000);
  assert.strictEqual(clasificarLineaComercial(lHoraEfectiva).cod_unidad, 'HORA_EFECTIVA');

  assert.strictEqual(calcularSubtotalNodo(lHrsDiaMin), 3960000);
  assert.strictEqual(clasificarLineaComercial(lHrsDiaMin).cod_unidad, 'HRS_DIA_MIN');

  assert.strictEqual(calcularSubtotalNodo(lHrsMesMin), 15300000);
  assert.strictEqual(clasificarLineaComercial(lHrsMesMin).cod_unidad, 'HRS_MES_MIN');

  assert.strictEqual(normalizarCodUnidad(lTrasladoRetorno.unidad), 'TRASLADO_RETORNO');
  assert.strictEqual(clasificarLineaComercial(lTrasladoRetorno).rol_nodo, 'TRASLADO');
  assert.strictEqual(calcularSubtotalNodo(lTrasladoRetorno), 220000);

  // SPEC-128: Valor Fijo es cobro plano único aunque qty=2 en la grilla
  assert.strictEqual(clasificarLineaComercial(lValorFijoQty2).cod_unidad, 'VALOR_FIJO');
  assert.strictEqual(calcularSubtotalNodo(lValorFijoQty2), 75000);

  // Conciliación EDP para Diario, Mensual, Hora Efectiva y Valor Fijo (con ejecución para devengar Valor Fijo)
  const concDiario = conciliarEdpProyectoCanonica({ lineasRaw: [lDiario], reports: [] });
  assert.strictEqual(concDiario.resumen_financiero.total_neto, 500000);

  const concMensual = conciliarEdpProyectoCanonica({ lineasRaw: [lMensual], reports: [] });
  assert.strictEqual(concMensual.resumen_financiero.total_neto, 3000000);

  const concHE = conciliarEdpProyectoCanonica({ lineasRaw: [lHoraEfectiva], reports: [] });
  assert.strictEqual(concHE.resumen_financiero.total_neto, 480000);

  const concVF = conciliarEdpProyectoCanonica({
    lineasRaw: [lHrsDiaMin, lValorFijoQty2, lTrasladoRetorno],
    reports: [{ id_reporte_avance: 901, id_equipo: 1, fecha_reporte: '2026-12-08', horas_operadas: 9, horas_facturables: 9, estado_reporte: 'VALIDADO_ANALISTA' }]
  });
  // 9h * 110.000 = 990.000 + 75.000 + 220.000 = 1.285.000
  assert.strictEqual(concVF.resumen_financiero.subtotal_equipos_neto, 990000);
  assert.strictEqual(concVF.resumen_financiero.subtotal_adicionales_neto, 75000);
  assert.strictEqual(concVF.resumen_financiero.subtotal_fletes_neto, 220000);
  assert.strictEqual(concVF.resumen_financiero.total_neto, 1285000);

  // _mergeAsignacionesOperativas preservando _uid y equipos al reordenar líneas
  const prevOp = [
    { _uid: 'lin-100t', tipo: 'GRUAS TELESCOPICAS', subcategoria: 'GRUA 100 TON', equipo_asignado_id: 9100, operador_asignado_id: 41, fecha_plan_ini: '2026-12-01' },
    { _uid: 'lin-40t', tipo: 'GRUAS TELESCOPICAS', subcategoria: 'GRUA 40 TON', equipo_asignado_id: 9040, operador_asignado_id: 42, rigger_asignado_id: 55, fecha_plan_ini: '2026-12-02' },
    { _uid: 'lin-tr', tipo: 'TRASLADOS', subcategoria: 'CAMA BAJA' }
  ];
  const reordenadas = [
    { _uid: 'lin-tr', tipo: 'TRASLADOS', subcategoria: 'CAMA BAJA' },
    { _uid: 'lin-40t', tipo: 'GRUAS TELESCOPICAS', subcategoria: 'GRUA 40 TON' },
    { _uid: 'lin-100t', tipo: 'GRUAS TELESCOPICAS', subcategoria: 'GRUA 100 TON' }
  ];
  const merged = ProyectoModel.prototype._mergeAsignacionesOperativas(reordenadas, prevOp);
  assert.strictEqual(merged[1]._uid, 'lin-40t');
  assert.strictEqual(merged[1].equipo_asignado_id, 9040);
  assert.strictEqual(merged[1].operador_asignado_id, 42);
  assert.strictEqual(merged[1].rigger_asignado_id, 55);
  assert.strictEqual(merged[2]._uid, 'lin-100t');
  assert.strictEqual(merged[2].equipo_asignado_id, 9100);
  assert.strictEqual(merged[2].operador_asignado_id, 41);

  report.independent_qa_cases.case_2A1_roundtrip_and_merge = {
    status: 'PASS',
    diario_subtotal: 500000,
    mensual_subtotal: 3000000,
    hora_efectiva_subtotal: 480000,
    hrs_dia_min_subtotal: 3960000,
    hrs_mes_min_subtotal: 15300000,
    traslado_retorno_cod: 'TRASLADO_RETORNO',
    valor_fijo_qty2_flat: 75000,
    merge_uid_reordered: 'PASS'
  };

  // ---------------------------------------------------------------------------
  // CASE 2: 2A.2 Case I15 (Same-family 2 Telescopic Cranes, inverted DB order)
  // ---------------------------------------------------------------------------
  const jfI15 = {
    crm_v1: {
      lineas_operativas_vigentes: [
        { _uid: 'lin-100t', tipo: 'GRUAS TELESCOPICAS', subcategoria: 'GRUA 100 TON', descripcion: 'Grúa 100T', unidad: 'Horas Diarias Minimas', pisoMinimo: 9, cantidad_dias: 1, cantidad_horas: 9, valorUnitario: 180000 },
        { _uid: 'lin-40t', tipo: 'GRUAS TELESCOPICAS', subcategoria: 'GRUA 40 TON', descripcion: 'Grúa 40T', unidad: 'Horas Diarias Minimas', pisoMinimo: 8, cantidad_dias: 1, cantidad_horas: 8, valorUnitario: 90000 }
      ]
    }
  };
  const eqRelI15Inv = [
    { id_rel_equipo: 1, id_equipo: 502, uid_linea_comercial: 'lin-40t', rol_nodo: 'RAIZ', estado_real: 'PROGRAMADO', seccion_asignacion: 'PRINCIPAL', tipo_equipo: 'GRUAS TELESCOPICAS', modelo: 'GRUA 40 TON', patente: 'CR40-BB' },
    { id_rel_equipo: 2, id_equipo: 501, uid_linea_comercial: 'lin-100t', rol_nodo: 'RAIZ', estado_real: 'PROGRAMADO', seccion_asignacion: 'PRINCIPAL', tipo_equipo: 'GRUAS TELESCOPICAS', modelo: 'GRUA 100 TON', patente: 'CR100-AA' }
  ];

  const modA = resolverPrincipalYModalidadOT(jfI15, 501, eqRelI15Inv);
  const modB = resolverPrincipalYModalidadOT(jfI15, 502, eqRelI15Inv);
  assert.strictEqual(modA.lineaPrincipal._uid, 'lin-100t');
  assert.strictEqual(modA.horasMinimas, 9);
  assert.strictEqual(modA.lineaPrincipal.valorUnitario, 180000);
  assert.strictEqual(modB.lineaPrincipal._uid, 'lin-40t');
  assert.strictEqual(modB.horasMinimas, 8);
  assert.strictEqual(modB.lineaPrincipal.valorUnitario, 90000);

  const concI15 = conciliarEdpProyectoCanonica({
    lineasRaw: jfI15.crm_v1.lineas_operativas_vigentes,
    equiposRelacionales: eqRelI15Inv,
    reports: [
      { id_reporte_avance: 51, id_equipo: 502, fecha_reporte: '2026-12-08', unidad_cobro: 'HRS_DIA', horas_minimas: 8, horas_operadas: 10, horas_facturables: 10, horas_sobretiempo: 2, estado_reporte: 'VALIDADO_ANALISTA' },
      { id_reporte_avance: 52, id_equipo: 501, fecha_reporte: '2026-12-08', unidad_cobro: 'HRS_DIA', horas_minimas: 9, horas_operadas: 6, horas_facturables: 9, horas_sobretiempo: 0, estado_reporte: 'VALIDADO_ANALISTA' }
    ]
  });

  assert.strictEqual(concI15.lineas_conciliadas.length, 2);
  assert.strictEqual(concI15.lineas_conciliadas[0].equipo_asignado_id, 501);
  assert.strictEqual(concI15.lineas_conciliadas[0].horas_aplicadas, 9);
  assert.strictEqual(concI15.lineas_conciliadas[0].subtotal_calculado, 1620000);
  assert.strictEqual(concI15.lineas_conciliadas[1].equipo_asignado_id, 502);
  assert.strictEqual(concI15.lineas_conciliadas[1].horas_aplicadas, 10);
  assert.strictEqual(concI15.lineas_conciliadas[1].subtotal_calculado, 900000);
  assert.strictEqual(concI15.resumen_financiero.total_neto, 2520000);
  assert.strictEqual(concI15.resumen_financiero.total_horas_facturables, 19);

  report.independent_qa_cases.case_2A2_I15_same_family_inverted = {
    status: 'PASS',
    craneA_subtotal: concI15.lineas_conciliadas[0].subtotal_calculado,
    craneB_subtotal: concI15.lineas_conciliadas[1].subtotal_calculado,
    total_neto: concI15.resumen_financiero.total_neto,
    total_horas_facturables: concI15.resumen_financiero.total_horas_facturables
  };

  // ---------------------------------------------------------------------------
  // CASE 3: 2A.2 Case I15 Hybrid (9h min @ $100k + Valor Fijo $700k, worked 7.5h)
  // ---------------------------------------------------------------------------
  const jfHybrid = {
    crm_v1: {
      lineas_operativas_vigentes: [
        { _uid: 'lin-hyb-a', tipo: 'GRUAS TELESCOPICAS', subcategoria: 'GRUA 70 TON', unidad: 'Horas Diarias Minimas', pisoMinimo: 9, cantidad_dias: 1, cantidad_horas: 9, valorUnitario: 100000 },
        { _uid: 'lin-hyb-b', tipo: 'GRUAS TELESCOPICAS', subcategoria: 'GRUA 35 TON', unidad: 'Valor Fijo', cantidad: 1, valorUnitario: 700000 }
      ]
    }
  };
  const eqRelHybrid = [
    { id_rel_equipo: 10, id_equipo: 602, uid_linea_comercial: 'lin-hyb-b', rol_nodo: 'RAIZ', estado_real: 'PROGRAMADO', seccion_asignacion: 'PRINCIPAL', tipo_equipo: 'GRUAS TELESCOPICAS', modelo: 'GRUA 35 TON' },
    { id_rel_equipo: 11, id_equipo: 601, uid_linea_comercial: 'lin-hyb-a', rol_nodo: 'RAIZ', estado_real: 'PROGRAMADO', seccion_asignacion: 'PRINCIPAL', tipo_equipo: 'GRUAS TELESCOPICAS', modelo: 'GRUA 70 TON' }
  ];

  const modHybA = resolverPrincipalYModalidadOT(jfHybrid, 601, eqRelHybrid);
  const modHybB = resolverPrincipalYModalidadOT(jfHybrid, 602, eqRelHybrid);
  assert.strictEqual(modHybA.modalidadCobro, 'HRS_DIA');
  assert.strictEqual(modHybA.horasMinimas, 9);
  assert.strictEqual(modHybB.modalidadCobro, 'VALOR_FIJO');
  assert.strictEqual(modHybB.horasMinimas, 0);
  assert.strictEqual(modHybB.esValorFijo, true);

  const concHybrid = conciliarEdpProyectoCanonica({
    lineasRaw: jfHybrid.crm_v1.lineas_operativas_vigentes,
    equiposRelacionales: eqRelHybrid,
    reports: [
      { id_reporte_avance: 61, id_equipo: 601, fecha_reporte: '2026-12-08', unidad_cobro: 'HRS_DIA', horas_minimas: 9, horas_operadas: 7, horas_facturables: 9, horas_sobretiempo: 0, estado_reporte: 'VALIDADO_ANALISTA' },
      { id_reporte_avance: 62, id_equipo: 602, fecha_reporte: '2026-12-08', unidad_cobro: 'VALOR_FIJO', horas_minimas: 0, horas_operadas: 7.5, horas_facturables: 0, horas_sobretiempo: 0, estado_reporte: 'VALIDADO_ANALISTA' }
    ]
  });

  assert.strictEqual(concHybrid.lineas_conciliadas.length, 2);
  assert.strictEqual(concHybrid.lineas_conciliadas[0].subtotal_calculado, 900000);
  assert.strictEqual(concHybrid.lineas_conciliadas[0].horas_aplicadas, 9);
  assert.strictEqual(concHybrid.lineas_conciliadas[1].subtotal_calculado, 700000);
  assert.strictEqual(concHybrid.lineas_conciliadas[1].horas_aplicadas, 0);
  assert.strictEqual(concHybrid.resumen_financiero.total_neto, 1600000);
  assert.strictEqual(concHybrid.resumen_financiero.total_horas_facturables, 9.0);
  assert.strictEqual(concHybrid.resumen_financiero.total_horas_operadas, 14.5);

  report.independent_qa_cases.case_2A2_I15_hybrid = {
    status: 'PASS',
    craneA_subtotal: concHybrid.lineas_conciliadas[0].subtotal_calculado,
    craneB_subtotal: concHybrid.lineas_conciliadas[1].subtotal_calculado,
    total_neto: concHybrid.resumen_financiero.total_neto,
    total_horas_facturables: concHybrid.resumen_financiero.total_horas_facturables,
    total_horas_operadas: concHybrid.resumen_financiero.total_horas_operadas
  };

  // ---------------------------------------------------------------------------
  // CASE 4: 2A.2 Case I14 Relay + Anti-Stealing
  // ---------------------------------------------------------------------------
  const jfRelay = {
    crm_v1: {
      lineas_operativas_vigentes: [
        { _uid: 'lin-unica', tipo: 'GRUAS TELESCOPICAS', subcategoria: 'GRUA 70 TON', unidad: 'Horas Diarias Minimas', pisoMinimo: 9, cantidad_dias: 3, cantidad_horas: 9, valorUnitario: 120000 }
      ]
    }
  };
  const eqRelRelay = [
    { id_rel_equipo: 20, id_equipo: 701, uid_linea_comercial: 'lin-unica', rol_nodo: 'RAIZ', estado_real: 'REEMPLAZADO', seccion_asignacion: 'PRINCIPAL', tipo_equipo: 'GRUAS TELESCOPICAS' },
    { id_rel_equipo: 21, id_equipo: 702, uid_linea_comercial: 'lin-unica', rol_nodo: 'RAIZ', estado_real: 'PROGRAMADO', seccion_asignacion: 'PRINCIPAL', tipo_equipo: 'GRUAS TELESCOPICAS' }
  ];

  assert.strictEqual(resolverPrincipalYModalidadOT(jfRelay, 701, eqRelRelay).lineaPrincipal._uid, 'lin-unica');
  assert.strictEqual(resolverPrincipalYModalidadOT(jfRelay, 702, eqRelRelay).lineaPrincipal._uid, 'lin-unica');

  const concRelay = conciliarEdpProyectoCanonica({
    lineasRaw: jfRelay.crm_v1.lineas_operativas_vigentes,
    equiposRelacionales: eqRelRelay,
    reports: [
      { id_reporte_avance: 7011, id_equipo: 701, fecha_reporte: '2026-12-01', horas_operadas: 9, horas_facturables: 9, estado_reporte: 'VALIDADO_ANALISTA' },
      { id_reporte_avance: 7012, id_equipo: 701, fecha_reporte: '2026-12-02', horas_operadas: 9, horas_facturables: 9, estado_reporte: 'VALIDADO_ANALISTA' },
      { id_reporte_avance: 7021, id_equipo: 702, fecha_reporte: '2026-12-03', horas_operadas: 9, horas_facturables: 9, estado_reporte: 'VALIDADO_ANALISTA' }
    ]
  });
  assert.strictEqual(concRelay.lineas_conciliadas.length, 1);
  assert.strictEqual(concRelay.lineas_conciliadas[0].horas_aplicadas, 27.0);
  assert.strictEqual(concRelay.lineas_conciliadas[0].subtotal_calculado, 3240000);
  assert.deepStrictEqual(concRelay.lineas_conciliadas[0].equipos_relevo_ids, [701, 702]);

  // Anti-Stealing: Line 1 linked to E1 (9h @ $120k), Line 2 has no equipment assigned yet (0 reports)
  const concAntiSteal = conciliarEdpProyectoCanonica({
    lineasRaw: [
      { _uid: 'lin-1-linked', tipo: 'GRUAS TELESCOPICAS', subcategoria: 'GRUA 70 TON', unidad: 'Horas Diarias Minimas', pisoMinimo: 9, cantidad_dias: 1, valorUnitario: 120000 },
      { _uid: 'lin-2-unassigned', tipo: 'GRUAS TELESCOPICAS', subcategoria: 'GRUA 40 TON', unidad: 'Horas Diarias Minimas', pisoMinimo: 8, cantidad_dias: 1, valorUnitario: 90000 }
    ],
    equiposRelacionales: [
      { id_rel_equipo: 30, id_equipo: 801, uid_linea_comercial: 'lin-1-linked', rol_nodo: 'RAIZ', estado_real: 'PROGRAMADO', seccion_asignacion: 'PRINCIPAL', tipo_equipo: 'GRUAS TELESCOPICAS' }
    ],
    reports: [
      { id_reporte_avance: 8011, id_equipo: 801, fecha_reporte: '2026-12-08', horas_operadas: 9, horas_facturables: 9, estado_reporte: 'VALIDADO_ANALISTA' }
    ]
  });
  assert.strictEqual(concAntiSteal.lineas_conciliadas.length, 2);
  assert.strictEqual(concAntiSteal.lineas_conciliadas[0].equipo_asignado_id, 801);
  assert.strictEqual(concAntiSteal.lineas_conciliadas[0].horas_aplicadas, 9);
  assert.strictEqual(concAntiSteal.lineas_conciliadas[0].subtotal_calculado, 1080000);
  assert.strictEqual(concAntiSteal.lineas_conciliadas[1].equipo_asignado_id, null);
  assert.strictEqual(concAntiSteal.lineas_conciliadas[1].horas_aplicadas, 0);
  assert.strictEqual(concAntiSteal.lineas_conciliadas[1].subtotal_calculado, 0);
  assert.strictEqual(concAntiSteal.resumen_financiero.total_neto, 1080000);

  report.independent_qa_cases.case_2A2_I14_relay_and_antistealing = {
    status: 'PASS',
    relay_horas: concRelay.lineas_conciliadas[0].horas_aplicadas,
    relay_subtotal: concRelay.lineas_conciliadas[0].subtotal_calculado,
    relay_ids: concRelay.lineas_conciliadas[0].equipos_relevo_ids,
    antisteal_line1_subtotal: concAntiSteal.lineas_conciliadas[0].subtotal_calculado,
    antisteal_line2_horas: concAntiSteal.lineas_conciliadas[1].horas_aplicadas,
    antisteal_line2_subtotal: concAntiSteal.lineas_conciliadas[1].subtotal_calculado
  };

  // ---------------------------------------------------------------------------
  // CASE 5: Pre-migration Resilience (rows without uid_linea_comercial)
  // ---------------------------------------------------------------------------
  const eqRelLegacyPreDdl = [
    { id_rel_equipo: 40, id_equipo: 901, estado_real: 'PROGRAMADO', seccion_asignacion: 'PRINCIPAL', tipo_equipo: 'GRUAS TELESCOPICAS', modelo: 'GRUA 100 TON' },
    { id_rel_equipo: 41, id_equipo: 902, uid_linea_comercial: null, estado_real: 'PROGRAMADO', seccion_asignacion: 'PRINCIPAL', tipo_equipo: 'CAMIONES', modelo: 'CAMION PLUMA' }
  ];
  const jfPreDdl = {
    crm_v1: {
      lineas_operativas_vigentes: [
        { _uid: 'lin-p1', tipo: 'GRUAS TELESCOPICAS', subcategoria: 'GRUA 100 TON', unidad: 'Horas Diarias Minimas', pisoMinimo: 9, cantidad_dias: 1, valorUnitario: 150000 },
        { _uid: 'lin-p2', tipo: 'CAMIONES', subcategoria: 'CAMION PLUMA', unidad: 'Valor Fijo', cantidad: 1, valorUnitario: 500000 }
      ]
    }
  };
  const modPre1 = resolverPrincipalYModalidadOT(jfPreDdl, 901, eqRelLegacyPreDdl);
  const modPre2 = resolverPrincipalYModalidadOT(jfPreDdl, 902, eqRelLegacyPreDdl);
  assert.strictEqual(modPre1.modalidadCobro, 'HRS_DIA');
  assert.strictEqual(modPre1.horasMinimas, 9);
  assert.strictEqual(modPre2.modalidadCobro, 'VALOR_FIJO');
  assert.strictEqual(modPre2.esValorFijo, true);

  const concPreDdl = conciliarEdpProyectoCanonica({
    lineasRaw: jfPreDdl.crm_v1.lineas_operativas_vigentes,
    equiposRelacionales: eqRelLegacyPreDdl,
    reports: [
      { id_reporte_avance: 911, id_equipo: 901, fecha_reporte: '2026-12-08', horas_operadas: 8, horas_facturables: 9, estado_reporte: 'VALIDADO_ANALISTA' },
      { id_reporte_avance: 912, id_equipo: 902, fecha_reporte: '2026-12-08', unidad_cobro: 'VALOR_FIJO', horas_operadas: 4, horas_facturables: 0, estado_reporte: 'VALIDADO_ANALISTA' }
    ]
  });
  assert.strictEqual(concPreDdl.resumen_financiero.total_neto, 1850000);

  report.independent_qa_cases.case_pre_migration_resilience = {
    status: 'PASS',
    modPre1: modPre1.modalidadCobro,
    modPre2: modPre2.modalidadCobro,
    total_neto: concPreDdl.resumen_financiero.total_neto
  };
}

function runWhiteBoxInspections() {
  // 1. GestorOportunidades.vue: 7 blocks (2A.1-A..D and 2A.2-A..C) + esOtValorFijoReports (REQ-1228)
  const gestorPath = path.join(ROOT, 'ejecucion/frontend/src/views/CRM/GestorOportunidades.vue');
  const gestorSrc = fs.readFileSync(gestorPath, 'utf8');

  const checksGestor = {
    block_2A1_A_formatResumenCantidadLinea:
      gestorSrc.includes("u.includes('FIJO MENSUAL')") &&
      gestorSrc.includes("u.includes('FIJO DIARIO')") &&
      gestorSrc.includes("u === 'HORA EFECTIVA'"),
    block_2A1_B_calcularSubtotalLinea:
      gestorSrc.includes("if (unidad === 'HORA EFECTIVA' || unidad === 'HORAS EFECTIVAS')"),
    block_2A1_C_onUnidadChange:
      gestorSrc.includes("else if (line.unidad === 'Hora Efectiva')"),
    block_2A1_D_roundtrip_y_uid:
      gestorSrc.includes('const generarUidLineaComercial =') &&
      gestorSrc.includes("uNorm === 'VALOR FIJO DIARIO'") &&
      gestorSrc.includes("uNorm === 'VALOR FIJO MENSUAL'") &&
      gestorSrc.includes("uNorm === 'HORA EFECTIVA'") &&
      gestorSrc.includes("mappedUnidad = 'TRASLADO RETORNO'"),
    block_2A2_A_linesEquiposPrincipales:
      gestorSrc.includes('const esLineaAccesorioOCobroSinPatente =') &&
      gestorSrc.includes('!esLineaAccesorioOCobroSinPatente(l)'),
    block_2A2_B_cargarDatosCotizacion_uid_match:
      gestorSrc.includes('const claimedLineRefs = new Set()') &&
      gestorSrc.includes('eqRel.uid_linea_comercial'),
    block_2A2_C_payloads_uid_y_id_rel:
      (gestorSrc.match(/uid_linea_comercial:\s*\(l\._uid/g) || []).length === 3 &&
      (gestorSrc.match(/id_rel_equipo:\s*l\.id_rel_equipo/g) || []).length === 3,
    req1228_esOtValorFijoReports:
      gestorSrc.includes('const esOtValorFijoReports = computed(') &&
      gestorSrc.includes("esOtValorFijoReports ? '📋 Horas Operadas (RRHH)'")
  };

  for (const [k, v] of Object.entries(checksGestor)) {
    assert.ok(v, `Fallo white-box en GestorOportunidades.vue: ${k}`);
  }

  // 2. Backend SQL: 0 hardcoded sch_leangsp. prefixes
  const backendSrcDir = path.join(ROOT, 'ejecucion/backend_remoto/src');
  const hardcodedSchemaMatches = [];
  const walk = (dir) => {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) walk(full);
      else if (ent.name.endsWith('.js')) {
        const content = fs.readFileSync(full, 'utf8');
        const lines = content.split(/\r?\n/);
        lines.forEach((ln, idx) => {
          if (/sch_leangsp\./i.test(ln) || /sch_leangsp_prod\./i.test(ln)) {
            hardcodedSchemaMatches.push(`${path.relative(ROOT, full)}:${idx + 1}: ${ln.trim()}`);
          }
        });
      }
    }
  };
  walk(backendSrcDir);
  assert.strictEqual(hardcodedSchemaMatches.length, 0, `Prefijos de esquema hardcodeados detectados: ${hardcodedSchemaMatches.join('; ')}`);

  // 3. Deploy script targets ONLY DEV
  const deployPath = path.join(ROOT, 'scripts/deploy_etapa2a_v2026_dev.cjs');
  const deploySrc = fs.readFileSync(deployPath, 'utf8');
  // Strip block and line comments to verify zero PROD targets in executable code
  const deployNoComments = deploySrc
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/.*$/gm, '');
  assert.ok(deployNoComments.includes('pm2 restart 10'), 'Deploy script debe reiniciar PM2 ID 10');
  assert.ok(deployNoComments.includes('/var/www/html/lg-gsp-dev/'), 'Deploy script debe apuntar a /var/www/html/lg-gsp-dev/');
  assert.ok(deployNoComments.includes('sch_leangsp'), 'Deploy script debe apuntar a sch_leangsp');
  assert.ok(!/pm2\s+restart\s+13|\bpm2\s+status\s+13\b/i.test(deployNoComments), 'PROHIBIDO tocar PM2 ID 13');
  assert.ok(!deployNoComments.includes('lg-gsp-prod'), 'PROHIBIDO tocar lg-gsp-prod');
  assert.ok(!deployNoComments.includes('sch_leangsp_prod'), 'PROHIBIDO tocar sch_leangsp_prod');

  // 4. Frontend dist_dev/index.html
  const distIndexPath = path.join(ROOT, 'ejecucion/frontend/dist_dev/index.html');
  assert.ok(fs.existsSync(distIndexPath), 'Falta ejecucion/frontend/dist_dev/index.html');
  const distHtml = fs.readFileSync(distIndexPath, 'utf8');
  assert.ok(distHtml.includes('/lg-gsp-dev/assets/'), 'dist_dev/index.html no apunta a /lg-gsp-dev/assets/');
  assert.ok(!distHtml.includes('/lg-gsp-prod/'), 'dist_dev/index.html NO debe apuntar a /lg-gsp-prod/');

  const jsAssetMatch = distHtml.match(/\/lg-gsp-dev\/assets\/(index-[^"]+\.js)/);
  const cssAssetMatch = distHtml.match(/\/lg-gsp-dev\/assets\/(index-[^"]+\.css)/);
  assert.ok(jsAssetMatch && fs.existsSync(path.join(ROOT, 'ejecucion/frontend/dist_dev/assets', jsAssetMatch[1])), 'Falta bundle JS en dist_dev/assets/');
  assert.ok(cssAssetMatch && fs.existsSync(path.join(ROOT, 'ejecucion/frontend/dist_dev/assets', cssAssetMatch[1])), 'Falta bundle CSS en dist_dev/assets/');

  report.whitebox_inspections = {
    gestor_oportunidades_blocks: checksGestor,
    backend_hardcoded_schema_prefixes: hardcodedSchemaMatches.length,
    deploy_script_dev_only: {
      pm2_10: true,
      frontend_dev_path: true,
      schema_sch_leangsp: true,
      zero_prod_targets_in_code: true
    },
    dist_dev_index: {
      exists: true,
      points_to_lg_gsp_dev: true,
      js_bundle: jsAssetMatch[1],
      css_bundle: cssAssetMatch[1]
    }
  };
}

function main() {
  report.branch = runGitBranch();
  checkSyntax();
  checkCircularRequires();
  runExistingSuites();
  runIndependentCases();
  runWhiteBoxInspections();

  report.all_passed = true;
  fs.writeFileSync(OUT_JSON, JSON.stringify(report, null, 2), 'utf8');
  console.log('QA AUDIT ETAPA 2A LOCAL: ALL CHECKS PASSED');
  console.log(JSON.stringify({
    branch: report.branch,
    syntax_checks: report.syntax_checks.length,
    circular_require_checks: report.circular_require_checks,
    existing_test_suites: report.existing_test_suites.map(s => ({ suite: s.suite, status: s.status })),
    independent_qa_cases: Object.keys(report.independent_qa_cases).reduce((acc, k) => {
      acc[k] = report.independent_qa_cases[k].status;
      return acc;
    }, {}),
    all_passed: report.all_passed
  }, null, 2));
  process.exit(0);
}

main();
