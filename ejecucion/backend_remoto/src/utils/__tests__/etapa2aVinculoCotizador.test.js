'use strict';

const assert = require('assert');

// Verificar que no exista dependencia circular en ambos órdenes de carga
const motorMod = require('../../services/motorValorizacionService');
const clasificadorMod = require('../../services/clasificadorLineasComercialesService');
const ProyectoModel = require('../../models/proyectoModel');

const {
  clasificarLineaComercial,
  resolverPrincipalYModalidadOT
} = clasificadorMod;

const {
  conciliarEdpProyectoCanonica,
  calcularSubtotalNodo
} = motorMod;

function test1Roundtrip2A1() {
  const lineasOriginales = [
    {
      _uid: 'lin-rt-1',
      tipo: 'RENTAL',
      subcategoria: 'PLATAFORMA / ALZAHOMBRE RENTAL',
      descripcion: 'Arriendo diario plataforma',
      unidad: 'Valor Fijo Diario',
      cantidad_dias: 10,
      cantidad_meses: null,
      cantidad_horas: null,
      cantidad: 10,
      pisoMinimo: 0,
      valorUnitario: 50000,
      valor_unitario: 50000
    },
    {
      _uid: 'lin-rt-2',
      tipo: 'RENTAL',
      subcategoria: 'EQUIPO RENTAL SIN OPERADOR',
      descripcion: 'Arriendo mensual equipo',
      unidad: 'Valor Fijo Mensual',
      cantidad_dias: null,
      cantidad_meses: 2,
      cantidad_horas: null,
      cantidad: 2,
      pisoMinimo: 0,
      valorUnitario: 1500000,
      valor_unitario: 1500000
    },
    {
      _uid: 'lin-rt-3',
      tipo: 'GRUAS TELESCOPICAS',
      subcategoria: 'GRUA 40 TON',
      descripcion: 'Servicio por hora efectiva',
      unidad: 'Hora Efectiva',
      cantidad_dias: null,
      cantidad_meses: null,
      cantidad_horas: 12,
      cantidad: 12,
      pisoMinimo: 0,
      valorUnitario: 40000,
      valor_unitario: 40000
    },
    {
      _uid: 'lin-rt-4',
      tipo: 'GRUAS TELESCOPICAS',
      subcategoria: 'GRUA 70 TON',
      descripcion: 'Servicio por jornada mínima 9h',
      unidad: 'Horas Diarias Minimas',
      cantidad_dias: 3,
      cantidad_meses: null,
      cantidad_horas: 9,
      cantidad: 3,
      pisoMinimo: 9,
      valorUnitario: 100000,
      valor_unitario: 100000
    }
  ];

  // Subtotales exactos por unidad en 2A.1
  assert.strictEqual(calcularSubtotalNodo(lineasOriginales[0]), 500000);
  assert.strictEqual(calcularSubtotalNodo(lineasOriginales[1]), 3000000);
  assert.strictEqual(calcularSubtotalNodo(lineasOriginales[2]), 480000);
  assert.strictEqual(calcularSubtotalNodo(lineasOriginales[3]), 2700000);

  assert.strictEqual(clasificarLineaComercial(lineasOriginales[0]).cod_unidad, 'VALOR_FIJO_DIARIO');
  assert.strictEqual(clasificarLineaComercial(lineasOriginales[1]).cod_unidad, 'VALOR_FIJO_MENSUAL');
  assert.strictEqual(clasificarLineaComercial(lineasOriginales[2]).cod_unidad, 'HORA_EFECTIVA');
  assert.strictEqual(clasificarLineaComercial(lineasOriginales[3]).cod_unidad, 'HRS_DIA_MIN');

  // Conciliación sin reports preserva cada cantidad y subtotal exacto
  const concRT = conciliarEdpProyectoCanonica({
    lineasRaw: lineasOriginales,
    reports: []
  });
  assert.strictEqual(concRT.lineas_conciliadas.length, 4);
  assert.strictEqual(concRT.lineas_conciliadas[0].subtotal_calculado, 500000);
  assert.strictEqual(concRT.lineas_conciliadas[1].subtotal_calculado, 3000000);
  assert.strictEqual(concRT.lineas_conciliadas[2].subtotal_calculado, 480000);
  assert.strictEqual(concRT.lineas_conciliadas[3].subtotal_calculado, 2700000);
  assert.strictEqual(concRT.resumen_financiero.total_neto, 6680000);

  // _mergeAsignacionesOperativas: Prioridad 0 por _uid incluso cuando se invierte el orden de las líneas
  const prevOperativas = [
    {
      _uid: 'lin-rt-3',
      tipo: 'GRUAS TELESCOPICAS',
      subcategoria: 'GRUA 40 TON',
      equipo_asignado_id: 401,
      operador_asignado_id: 11,
      fecha_plan_ini: '2026-12-01'
    },
    {
      _uid: 'lin-rt-4',
      tipo: 'GRUAS TELESCOPICAS',
      subcategoria: 'GRUA 70 TON',
      equipo_asignado_id: 701,
      operador_asignado_id: 22,
      rigger_asignado_id: 33,
      fecha_plan_ini: '2026-12-02'
    }
  ];
  const nuevasInvertidas = [
    { _uid: 'lin-rt-4', tipo: 'GRUAS TELESCOPICAS', subcategoria: 'GRUA 70 TON' },
    { _uid: 'lin-rt-3', tipo: 'GRUAS TELESCOPICAS', subcategoria: 'GRUA 40 TON' }
  ];
  const merged = ProyectoModel.prototype._mergeAsignacionesOperativas(nuevasInvertidas, prevOperativas);
  assert.strictEqual(merged[0]._uid, 'lin-rt-4');
  assert.strictEqual(merged[0].equipo_asignado_id, 701);
  assert.strictEqual(merged[0].operador_asignado_id, 22);
  assert.strictEqual(merged[0].rigger_asignado_id, 33);
  assert.strictEqual(merged[1]._uid, 'lin-rt-3');
  assert.strictEqual(merged[1].equipo_asignado_id, 401);
  assert.strictEqual(merged[1].operador_asignado_id, 11);
}

function test2MultimaquinaMismaFamiliaOrdenInvertido() {
  const jsonFieldI15 = {
    crm_v1: {
      lineas_operativas_vigentes: [
        {
          _uid: 'lin-A',
          tipo: 'GRUAS TELESCOPICAS',
          subcategoria: 'GRUA 100 TON',
          descripcion: 'Grúa 100T',
          unidad: 'Horas Diarias Minimas',
          pisoMinimo: 9,
          cantidad_dias: 1,
          cantidad_horas: 9,
          valorUnitario: 180000
        },
        {
          _uid: 'lin-B',
          tipo: 'GRUAS TELESCOPICAS',
          subcategoria: 'GRUA 40 TON',
          descripcion: 'Grúa 40T',
          unidad: 'Horas Diarias Minimas',
          pisoMinimo: 8,
          cantidad_dias: 1,
          cantidad_horas: 8,
          valorUnitario: 90000
        }
      ]
    }
  };

  // Orden invertido en BD: E2 (202) insertado antes que E1 (101)
  const equiposRelInvertidos = [
    {
      id_rel_equipo: 10,
      id_equipo: 202,
      uid_linea_comercial: 'lin-B',
      rol_nodo: 'RAIZ',
      estado_real: 'PROGRAMADO',
      seccion_asignacion: 'PRINCIPAL',
      tipo_equipo: 'GRUAS TELESCOPICAS',
      modelo: 'GRUA 40 TON',
      patente: 'BBBB-22'
    },
    {
      id_rel_equipo: 11,
      id_equipo: 101,
      uid_linea_comercial: 'lin-A',
      rol_nodo: 'RAIZ',
      estado_real: 'PROGRAMADO',
      seccion_asignacion: 'PRINCIPAL',
      tipo_equipo: 'GRUAS TELESCOPICAS',
      modelo: 'GRUA 100 TON',
      patente: 'AAAA-11'
    }
  ];

  // Report Diario / Control Vivo: cada patente recibe su propio piso y línea
  const modE1 = resolverPrincipalYModalidadOT(jsonFieldI15, 101, equiposRelInvertidos);
  assert.strictEqual(modE1.modalidadCobro, 'HRS_DIA');
  assert.strictEqual(modE1.horasMinimas, 9);
  assert.strictEqual(modE1.lineaPrincipal._uid, 'lin-A');
  assert.strictEqual(modE1.lineaPrincipal.valorUnitario, 180000);

  const modE2 = resolverPrincipalYModalidadOT(jsonFieldI15, 202, equiposRelInvertidos);
  assert.strictEqual(modE2.modalidadCobro, 'HRS_DIA');
  assert.strictEqual(modE2.horasMinimas, 8);
  assert.strictEqual(modE2.lineaPrincipal._uid, 'lin-B');
  assert.strictEqual(modE2.lineaPrincipal.valorUnitario, 90000);

  // Motor EDP: E1 operó 6h -> facturó 9h ($1.620.000); E2 operó 10h -> facturó 10h ($900.000)
  const concI15 = conciliarEdpProyectoCanonica({
    lineasRaw: jsonFieldI15.crm_v1.lineas_operativas_vigentes,
    equiposRelacionales: equiposRelInvertidos,
    reports: [
      {
        id_reporte_avance: 1,
        id_equipo: 202,
        patente: 'BBBB-22',
        fecha_reporte: '2026-12-05',
        unidad_cobro: 'HRS_DIA',
        horas_minimas: 8,
        horas_operadas: 10,
        horas_facturables: 10,
        horas_sobretiempo: 2,
        estado_reporte: 'VALIDADO_ANALISTA'
      },
      {
        id_reporte_avance: 2,
        id_equipo: 101,
        patente: 'AAAA-11',
        fecha_reporte: '2026-12-05',
        unidad_cobro: 'HRS_DIA',
        horas_minimas: 9,
        horas_operadas: 6,
        horas_facturables: 9,
        horas_sobretiempo: 0,
        estado_reporte: 'VALIDADO_ANALISTA'
      }
    ]
  });

  assert.strictEqual(concI15.lineas_conciliadas.length, 2);
  assert.strictEqual(concI15.lineas_conciliadas[0].equipo_asignado_id, 101);
  assert.strictEqual(concI15.lineas_conciliadas[0].horas_aplicadas, 9);
  assert.strictEqual(concI15.lineas_conciliadas[0].subtotal_calculado, 1620000);
  assert.strictEqual(concI15.lineas_conciliadas[1].equipo_asignado_id, 202);
  assert.strictEqual(concI15.lineas_conciliadas[1].horas_aplicadas, 10);
  assert.strictEqual(concI15.lineas_conciliadas[1].subtotal_calculado, 900000);
  assert.strictEqual(concI15.resumen_financiero.total_neto, 2520000);
}

function test3MultimaquinaHibrida() {
  const jsonFieldHibrido = {
    crm_v1: {
      lineas_operativas_vigentes: [
        {
          _uid: 'lin-A',
          tipo: 'GRUAS TELESCOPICAS',
          subcategoria: 'GRUA 70 TON',
          descripcion: 'Grúa 1 por Hora',
          unidad: 'Horas Diarias Minimas',
          pisoMinimo: 9,
          cantidad_dias: 1,
          cantidad_horas: 9,
          valorUnitario: 100000
        },
        {
          _uid: 'lin-B',
          tipo: 'CAMIONES',
          subcategoria: 'CAMION PLUMA',
          descripcion: 'Grúa 2 Valor Fijo',
          unidad: 'Valor Fijo',
          cantidad: 1,
          valorUnitario: 700000
        }
      ]
    }
  };

  const eqRelHibrido = [
    {
      id_rel_equipo: 21,
      id_equipo: 202,
      uid_linea_comercial: 'lin-B',
      rol_nodo: 'RAIZ',
      estado_real: 'PROGRAMADO',
      seccion_asignacion: 'PRINCIPAL',
      tipo_equipo: 'CAMIONES',
      modelo: 'CAMION PLUMA'
    },
    {
      id_rel_equipo: 22,
      id_equipo: 101,
      uid_linea_comercial: 'lin-A',
      rol_nodo: 'RAIZ',
      estado_real: 'PROGRAMADO',
      seccion_asignacion: 'PRINCIPAL',
      tipo_equipo: 'GRUAS TELESCOPICAS',
      modelo: 'GRUA 70 TON'
    }
  ];

  const modE1 = resolverPrincipalYModalidadOT(jsonFieldHibrido, 101, eqRelHibrido);
  assert.strictEqual(modE1.modalidadCobro, 'HRS_DIA');
  assert.strictEqual(modE1.horasMinimas, 9);
  assert.strictEqual(modE1.esValorFijo, false);

  const modE2 = resolverPrincipalYModalidadOT(jsonFieldHibrido, 202, eqRelHibrido);
  assert.strictEqual(modE2.modalidadCobro, 'VALOR_FIJO');
  assert.strictEqual(modE2.horasMinimas, 0);
  assert.strictEqual(modE2.esValorFijo, true);

  const concHibrido = conciliarEdpProyectoCanonica({
    lineasRaw: jsonFieldHibrido.crm_v1.lineas_operativas_vigentes,
    equiposRelacionales: eqRelHibrido,
    reports: [
      {
        id_reporte_avance: 10,
        id_equipo: 101,
        fecha_reporte: '2026-12-06',
        unidad_cobro: 'HRS_DIA',
        horas_minimas: 9,
        horas_operadas: 8,
        horas_facturables: 9,
        horas_sobretiempo: 0,
        estado_reporte: 'VALIDADO_ANALISTA'
      },
      {
        id_reporte_avance: 11,
        id_equipo: 202,
        fecha_reporte: '2026-12-06',
        unidad_cobro: 'VALOR_FIJO',
        horas_minimas: 0,
        horas_operadas: 5,
        horas_facturables: 0,
        horas_sobretiempo: 0,
        estado_reporte: 'VALIDADO_ANALISTA'
      }
    ]
  });

  assert.strictEqual(concHibrido.lineas_conciliadas.length, 2);
  assert.strictEqual(concHibrido.lineas_conciliadas[0].equipo_asignado_id, 101);
  assert.strictEqual(concHibrido.lineas_conciliadas[0].subtotal_calculado, 900000);
  assert.strictEqual(concHibrido.lineas_conciliadas[1].equipo_asignado_id, 202);
  assert.strictEqual(concHibrido.lineas_conciliadas[1].subtotal_calculado, 700000);
  assert.strictEqual(concHibrido.resumen_financiero.total_neto, 1600000);
}

function test4RelevoI14SimpleYEnMultimaquina() {
  // Parte A: OT con 1 única línea comercial y relevo E1 -> E2
  const jsonUnica = {
    crm_v1: {
      lineas_operativas_vigentes: [
        {
          _uid: 'lin-unica',
          tipo: 'GRUAS TELESCOPICAS',
          subcategoria: 'GRUA 70 TON',
          descripcion: 'Grúa principal',
          unidad: 'Horas Diarias Minimas',
          pisoMinimo: 9,
          cantidad_dias: 3,
          cantidad_horas: 9,
          valorUnitario: 120000
        }
      ]
    }
  };
  const eqRelRelevo = [
    {
      id_rel_equipo: 30,
      id_equipo: 301,
      uid_linea_comercial: 'lin-unica',
      rol_nodo: 'RAIZ',
      estado_real: 'REEMPLAZADO',
      seccion_asignacion: 'PRINCIPAL',
      tipo_equipo: 'GRUAS TELESCOPICAS',
      modelo: 'GRUA 70 TON'
    },
    {
      id_rel_equipo: 31,
      id_equipo: 302,
      uid_linea_comercial: 'lin-unica',
      rol_nodo: 'RAIZ',
      estado_real: 'PROGRAMADO',
      seccion_asignacion: 'PRINCIPAL',
      tipo_equipo: 'GRUAS TELESCOPICAS',
      modelo: 'GRUA 70 TON'
    }
  ];

  // Incluso para E1 (REEMPLAZADO), resolverPrincipalYModalidadOT encuentra 'lin-unica'
  const modReemplazado = resolverPrincipalYModalidadOT(jsonUnica, 301, eqRelRelevo);
  assert.strictEqual(modReemplazado.horasMinimas, 9);
  assert.strictEqual(modReemplazado.lineaPrincipal._uid, 'lin-unica');

  const concRelevo = conciliarEdpProyectoCanonica({
    lineasRaw: jsonUnica.crm_v1.lineas_operativas_vigentes,
    equiposRelacionales: eqRelRelevo,
    reports: [
      { id_reporte_avance: 101, id_equipo: 301, fecha_reporte: '2026-12-01', horas_operadas: 9, horas_facturables: 9, estado_reporte: 'VALIDADO_ANALISTA' },
      { id_reporte_avance: 102, id_equipo: 301, fecha_reporte: '2026-12-02', horas_operadas: 9, horas_facturables: 9, estado_reporte: 'VALIDADO_ANALISTA' },
      { id_reporte_avance: 103, id_equipo: 302, fecha_reporte: '2026-12-03', horas_operadas: 9, horas_facturables: 9, estado_reporte: 'VALIDADO_ANALISTA' }
    ]
  });

  assert.strictEqual(concRelevo.lineas_conciliadas.length, 1);
  assert.strictEqual(concRelevo.lineas_conciliadas[0].horas_aplicadas, 27);
  assert.strictEqual(concRelevo.lineas_conciliadas[0].subtotal_calculado, 3240000);
  assert.deepStrictEqual(concRelevo.lineas_conciliadas[0].equipos_relevo_ids, [301, 302]);

  // Parte B: OT Multimáquina (2 líneas) donde Línea 1 tuvo relevo (E1+E2) y Línea 2 tuvo E3
  const lineasDos = [
    {
      _uid: 'lin-1',
      tipo: 'GRUAS TELESCOPICAS',
      subcategoria: 'GRUA 70 TON',
      unidad: 'Horas Diarias Minimas',
      pisoMinimo: 9,
      cantidad_dias: 3,
      cantidad_horas: 9,
      valorUnitario: 120000
    },
    {
      _uid: 'lin-2',
      tipo: 'GRUAS TELESCOPICAS',
      subcategoria: 'GRUA 40 TON',
      unidad: 'Horas Diarias Minimas',
      pisoMinimo: 8,
      cantidad_dias: 1,
      cantidad_horas: 8,
      valorUnitario: 90000
    }
  ];
  const eqRelMultiConRelevo = [
    { id_rel_equipo: 41, id_equipo: 301, uid_linea_comercial: 'lin-1', rol_nodo: 'RAIZ', estado_real: 'REEMPLAZADO', seccion_asignacion: 'PRINCIPAL', tipo_equipo: 'GRUAS TELESCOPICAS' },
    { id_rel_equipo: 42, id_equipo: 302, uid_linea_comercial: 'lin-1', rol_nodo: 'RAIZ', estado_real: 'PROGRAMADO', seccion_asignacion: 'PRINCIPAL', tipo_equipo: 'GRUAS TELESCOPICAS' },
    { id_rel_equipo: 43, id_equipo: 303, uid_linea_comercial: 'lin-2', rol_nodo: 'RAIZ', estado_real: 'PROGRAMADO', seccion_asignacion: 'PRINCIPAL', tipo_equipo: 'GRUAS TELESCOPICAS' }
  ];

  const concMultiRelevo = conciliarEdpProyectoCanonica({
    lineasRaw: lineasDos,
    equiposRelacionales: eqRelMultiConRelevo,
    reports: [
      { id_reporte_avance: 201, id_equipo: 301, fecha_reporte: '2026-12-01', horas_operadas: 9, horas_facturables: 9, estado_reporte: 'VALIDADO_ANALISTA' },
      { id_reporte_avance: 202, id_equipo: 301, fecha_reporte: '2026-12-02', horas_operadas: 9, horas_facturables: 9, estado_reporte: 'VALIDADO_ANALISTA' },
      { id_reporte_avance: 203, id_equipo: 302, fecha_reporte: '2026-12-03', horas_operadas: 9, horas_facturables: 9, estado_reporte: 'VALIDADO_ANALISTA' },
      { id_reporte_avance: 204, id_equipo: 303, fecha_reporte: '2026-12-01', horas_operadas: 10, horas_facturables: 10, estado_reporte: 'VALIDADO_ANALISTA' }
    ]
  });

  assert.strictEqual(concMultiRelevo.lineas_conciliadas.length, 2);
  assert.strictEqual(concMultiRelevo.lineas_conciliadas[0].horas_aplicadas, 27);
  assert.strictEqual(concMultiRelevo.lineas_conciliadas[0].subtotal_calculado, 3240000);
  assert.deepStrictEqual(concMultiRelevo.lineas_conciliadas[0].equipos_relevo_ids, [301, 302]);
  assert.strictEqual(concMultiRelevo.lineas_conciliadas[1].equipo_asignado_id, 303);
  assert.strictEqual(concMultiRelevo.lineas_conciliadas[1].horas_aplicadas, 10);
  assert.strictEqual(concMultiRelevo.lineas_conciliadas[1].subtotal_calculado, 900000);
  assert.strictEqual(concMultiRelevo.lineas_conciliadas[1].equipos_relevo_ids, undefined);
  assert.strictEqual(concMultiRelevo.resumen_financiero.total_neto, 4140000);

  // Protección anti-robo: Línea 1 sin vínculo no puede robar la patente E3 vinculada a Línea 2 (lin-2)
  const concAntiRobo = conciliarEdpProyectoCanonica({
    lineasRaw: [
      { _uid: 'lin-sin-patente', tipo: 'GRUAS TELESCOPICAS', subcategoria: 'GRUA 70 TON', unidad: 'Horas Diarias Minimas', pisoMinimo: 9, cantidad_dias: 1, valorUnitario: 120000 },
      { _uid: 'lin-2', tipo: 'GRUAS TELESCOPICAS', subcategoria: 'GRUA 40 TON', unidad: 'Horas Diarias Minimas', pisoMinimo: 8, cantidad_dias: 1, valorUnitario: 90000 }
    ],
    equiposRelacionales: [
      { id_rel_equipo: 43, id_equipo: 303, uid_linea_comercial: 'lin-2', rol_nodo: 'RAIZ', estado_real: 'PROGRAMADO', seccion_asignacion: 'PRINCIPAL', tipo_equipo: 'GRUAS TELESCOPICAS' }
    ],
    reports: [
      { id_reporte_avance: 204, id_equipo: 303, fecha_reporte: '2026-12-01', horas_operadas: 10, horas_facturables: 10, estado_reporte: 'VALIDADO_ANALISTA' }
    ]
  });
  assert.strictEqual(concAntiRobo.lineas_conciliadas[0].equipo_asignado_id, null);
  assert.strictEqual(concAntiRobo.lineas_conciliadas[0].horas_aplicadas, 0);
  assert.strictEqual(concAntiRobo.lineas_conciliadas[1].equipo_asignado_id, 303);
  assert.strictEqual(concAntiRobo.lineas_conciliadas[1].subtotal_calculado, 900000);
}

function run() {
  test1Roundtrip2A1();
  test2MultimaquinaMismaFamiliaOrdenInvertido();
  test3MultimaquinaHibrida();
  test4RelevoI14SimpleYEnMultimaquina();
  console.log('✅ etapa2aVinculoCotizador.test.js: ALL ASSERTIONS PASSED');
}

run();
