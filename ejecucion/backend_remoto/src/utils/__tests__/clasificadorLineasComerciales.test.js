'use strict';

const assert = require('assert');
const {
  clasificarLineaComercial,
  resolverPrincipalYModalidadOT,
  resumirParametrosComercialesOT
} = require('../../services/clasificadorLineasComercialesService');
const {
  conciliarEdpProyectoCanonica,
  esLineaEquipoEdp,
  esLineaTrasladoEdp
} = require('../../services/motorValorizacionService');

function run() {
  // I3: Estándar completo (Grúa 9h + Traslado + Rigger Fijo + Canastillo Fijo)
  const otI3 = {
    crm_v1: {
      lineas_operativas_vigentes: [
        { tipo: 'GRUAS TELESCOPICAS', subcategoria: 'GRUA 70 TON', descripcion: 'Grúa 70T', unidad: 'Horas Diarias Minimas', pisoMinimo: 9, cantidad_dias: 1, cantidad_horas: 9, valorUnitario: 120000 },
        { tipo: 'TRASLADOS', subcategoria: 'CAMA BAJA', descripcion: 'Traslado Ida/Vuelta', unidad: 'TRASLADO IDA/VUELTA', cantidad: 1, valorUnitario: 350000 },
        { tipo: 'PERSONAL CERTIFICADO', subcategoria: 'RIGGER', descripcion: 'Rigger Certificado', unidad: 'Valor Fijo', cantidad: 1, valorUnitario: 80000 },
        { tipo: 'ACCESORIOS', subcategoria: 'CANASTILLO', descripcion: 'Canastillo de Izaje', unidad: 'Valor Fijo', cantidad: 1, valorUnitario: 120000 }
      ]
    }
  };
  const modI3 = resolverPrincipalYModalidadOT(otI3);
  assert.strictEqual(modI3.modalidadCobro, 'HRS_DIA');
  assert.strictEqual(modI3.horasMinimas, 9);
  assert.strictEqual(modI3.esValorFijo, false);

  const resI3 = resumirParametrosComercialesOT(otI3);
  assert.strictEqual(resI3.esValorFijoPrincipal, false);
  assert.strictEqual(resI3.valorFijoPrincipal, 0);
  assert.strictEqual(resI3.valorAdicionalesFijos, 200000);
  assert.strictEqual(resI3.lineasAdicionalesFijas.length, 2);
  assert.strictEqual(resI3.valorFlete, 350000);

  // I4: Orden invertido (Canastillo primero, luego Grúa)
  const otI4 = {
    crm_v1: {
      lineas_operativas_vigentes: [
        otI3.crm_v1.lineas_operativas_vigentes[3],
        otI3.crm_v1.lineas_operativas_vigentes[2],
        otI3.crm_v1.lineas_operativas_vigentes[0],
        otI3.crm_v1.lineas_operativas_vigentes[1]
      ]
    }
  };
  const modI4 = resolverPrincipalYModalidadOT(otI4);
  assert.strictEqual(modI4.modalidadCobro, 'HRS_DIA');
  assert.strictEqual(modI4.horasMinimas, 9);

  // I5/I6: Grúa Mensual + Fijos
  const otI6 = {
    crm_v1: {
      lineas_operativas_vigentes: [
        { tipo: 'GRUAS TELESCOPICAS', subcategoria: 'GRUA 100 TON', unidad: 'Horas Mes Minimas', pisoMinimo: 180, cantidad_meses: 1, cantidad_horas: 180, valorUnitario: 95000 },
        { tipo: 'PERSONAL CERTIFICADO', subcategoria: 'RIGGER', unidad: 'Valor Fijo', cantidad: 1, valorUnitario: 80000 }
      ]
    }
  };
  const modI6 = resolverPrincipalYModalidadOT(otI6);
  assert.strictEqual(modI6.modalidadCobro, 'HRS_MES');
  assert.strictEqual(modI6.horasMinimas, 0);
  assert.strictEqual(modI6.esValorFijo, false);

  // I9: Caso inverso (Grúa Valor Fijo + Personal por Hora)
  const otI9 = {
    crm_v1: {
      lineas_operativas_vigentes: [
        { tipo: 'GRUAS TELESCOPICAS', subcategoria: 'GRUA 70 TON', unidad: 'Valor Fijo', cantidad: 1, valorUnitario: 600000 },
        { tipo: 'PERSONAL CERTIFICADO', subcategoria: 'RIGGER', unidad: 'Hora Efectiva', cantidad_horas: 4, valorUnitario: 15000 }
      ]
    }
  };
  const modI9 = resolverPrincipalYModalidadOT(otI9);
  assert.strictEqual(modI9.modalidadCobro, 'VALOR_FIJO');
  assert.strictEqual(modI9.esValorFijo, true);

  const resI9 = resumirParametrosComercialesOT(otI9);
  assert.strictEqual(resI9.esValorFijoPrincipal, true);
  assert.strictEqual(resI9.valorFijoPrincipal, 600000);
  assert.strictEqual(resI9.valorAdicionalesFijos, 0);

  // Case-insensitive & accent immunity
  const clsAccent = clasificarLineaComercial({ tipo: 'grúas telescópicas', unidad: 'horas diarias mínimas', valorUnitario: 100000 });
  assert.strictEqual(clsAccent.rol_nodo, 'RAIZ');
  assert.strictEqual(clsAccent.cod_unidad, 'HRS_DIA_MIN');

  // Caso I8 (REQ-1220): Grúa VALOR_FIJO ($600.000) + Rigger VALOR_FIJO ($80.000) + Canastillo VALOR_FIJO ($50.000) + Traslado ($200.000)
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
  const resI8 = resumirParametrosComercialesOT(otI8);
  assert.strictEqual(resI8.esValorFijoPrincipal, true);
  assert.strictEqual(resI8.valorFijoPrincipal, 600000);
  assert.strictEqual(resI8.valorAdicionalesFijos, 130000);
  assert.strictEqual(resI8.lineasAdicionalesFijas.length, 2);
  assert.strictEqual(resI8.valorFlete, 200000);
  assert.strictEqual(resI8.ventaNetaProyectada, 930000);

  // Caso I11 / I9: lineasSecundariasVariables con PERSONAL en VALOR_FIJO_DIARIO y HORA_EFECTIVA
  const otI11 = {
    crm_v1: {
      lineas_operativas_vigentes: [
        { tipo: 'GRUAS TELESCOPICAS', subcategoria: 'GRUA 70 TON', unidad: 'Valor Fijo', cantidad: 1, valorUnitario: 600000 },
        { tipo: 'PERSONAL CERTIFICADO', subcategoria: 'RIGGER', descripcion: 'Rigger Diario', unidad: 'Valor Fijo Diario', cantidad_dias: 3, valorUnitario: 90000 },
        { tipo: 'PERSONAL CERTIFICADO', subcategoria: 'SUPERVISOR', descripcion: 'Supervisor Izaje', unidad: 'Hora Efectiva', cantidad_horas: 4, valorUnitario: 25000 }
      ]
    }
  };
  const resI11 = resumirParametrosComercialesOT(otI11);
  assert.strictEqual(resI11.esValorFijoPrincipal, true);
  assert.strictEqual(resI11.valorFijoPrincipal, 600000);
  assert.strictEqual(resI11.lineasSecundariasVariables.length, 2);
  assert.strictEqual(resI11.lineasSecundariasVariables[0].cod_unidad, 'VALOR_FIJO_DIARIO');
  assert.strictEqual(resI11.lineasSecundariasVariables[1].cod_unidad, 'HORA_EFECTIVA');

  // Caso P1 (id=31 Solo Rigger) y OTROS (id=81): sinMaquinaRaiz=true, horasMinimasPrincipal=0
  const otP1 = {
    crm_v1: {
      lineas_operativas_vigentes: [
        { tipo: 'PERSONAL CERTIFICADO', subcategoria: 'RIGGER', descripcion: 'Solo Rigger Certificado', unidad: 'Valor Fijo', cantidad: 1, valorUnitario: 300000 }
      ]
    }
  };
  const resP1 = resumirParametrosComercialesOT(otP1);
  assert.strictEqual(resP1.sinMaquinaRaiz, true);
  assert.strictEqual(resP1.horasMinimasPrincipal, 0);
  assert.strictEqual(resP1.valorAdicionalesFijos, 300000);

  const otOtros81 = {
    crm_v1: {
      lineas_operativas_vigentes: [
        { tipo: 'OTROS', subcategoria: 'NEUMATICO', descripcion: 'Servicio Neumático / Mantención', unidad: 'Valor Fijo', cantidad: 1, valorUnitario: 300000 }
      ]
    }
  };
  const resOtros81 = resumirParametrosComercialesOT(otOtros81);
  assert.strictEqual(resOtros81.sinMaquinaRaiz, true);
  assert.strictEqual(resOtros81.horasMinimasPrincipal, 0);
  assert.strictEqual(resOtros81.valorAdicionalesFijos, 300000);

  // Integración conciliarEdpProyectoCanonica: cero require circular, horas_minimas=0 en mensual, exclusión CANASTILLO con id_equipo
  assert.strictEqual(
    esLineaEquipoEdp({ tipo: 'ACCESORIOS', subcategoria: 'CANASTILLO', descripcion: 'Canastillo', id_equipo: 99, unidad: 'Valor Fijo', valorUnitario: 50000 }),
    false
  );
  assert.strictEqual(
    esLineaTrasladoEdp({ tipo: 'TRASLADOS', subcategoria: 'CAMA BAJA', unidad: 'TRASLADO IDA/VUELTA', valorUnitario: 200000 }),
    true
  );

  const concMensual = conciliarEdpProyectoCanonica({
    lineasRaw: otI6.crm_v1.lineas_operativas_vigentes,
    reports: [
      { id_reporte_avance: 1, id_equipo: 10, fecha_reporte: '2026-11-10', horas_operadas: 6, horas_facturables: 6, horas_sobretiempo: 0, estado_reporte: 'VALIDADO_ANALISTA' }
    ]
  });
  assert.strictEqual(concMensual.detalle_jornadas.length, 1);
  assert.strictEqual(concMensual.detalle_jornadas[0].horas_minimas, 0);
  assert.strictEqual(concMensual.detalle_jornadas[0].horas_sobretiempo, 0);
  assert.strictEqual(concMensual.resumen_financiero.total_horas_facturables, 180);

  const concMensualParcial = conciliarEdpProyectoCanonica({
    lineasRaw: otI6.crm_v1.lineas_operativas_vigentes,
    modoEdp: 'PARCIAL_AVANCE',
    reports: [
      { id_reporte_avance: 1, id_equipo: 10, fecha_reporte: '2026-11-10', horas_operadas: 6, horas_facturables: 6, horas_sobretiempo: 0, estado_reporte: 'VALIDADO_ANALISTA' }
    ]
  });
  assert.strictEqual(concMensualParcial.detalle_jornadas[0].horas_minimas, 0);
  assert.strictEqual(concMensualParcial.resumen_financiero.total_horas_facturables, 6);

  // Caso I8 en conciliarEdpProyectoCanonica: Grúa Fija + Adicionales Fijos (con id_equipo en accesorio) + Traslado
  const concI8 = conciliarEdpProyectoCanonica({
    lineasRaw: otI8.crm_v1.lineas_operativas_vigentes,
    reports: [
      { id_reporte_avance: 2, id_equipo: 50, fecha_reporte: '2026-11-10', horas_operadas: 5, horas_facturables: 5, horas_sobretiempo: 0, estado_reporte: 'VALIDADO_ANALISTA' }
    ]
  });
  assert.strictEqual(concI8.modalidad, 'VALOR_FIJO');
  assert.strictEqual(concI8.resumen_financiero.total_horas_facturables, 0);
  assert.strictEqual(concI8.resumen_financiero.total_horas_operadas, 5);
  assert.strictEqual(concI8.resumen_financiero.subtotal_equipos_neto, 600000);
  assert.strictEqual(concI8.resumen_financiero.subtotal_adicionales_neto, 130000);
  assert.strictEqual(concI8.resumen_financiero.subtotal_fletes_neto, 200000);
  assert.strictEqual(concI8.resumen_financiero.total_neto, 930000);

  // REQ-1228 / SPEC-088 INV-10: Incluso con report legado que traiga horas_facturables: 8.5, VALOR_FIJO fuerza total_horas_facturables === 0 preservando total_horas_operadas > 0
  const concLegacyValorFijo = conciliarEdpProyectoCanonica({
    lineasRaw: otI8.crm_v1.lineas_operativas_vigentes,
    reports: [
      { id_reporte_avance: 389, id_equipo: 50, fecha_reporte: '2026-12-07', unidad_cobro: 'VALOR_FIJO', horas_operadas: 7.5, horas_facturables: 8.5, horas_sobretiempo: 0.5, estado_reporte: 'VALIDADO_ANALISTA' }
    ]
  });
  assert.strictEqual(concLegacyValorFijo.modalidad, 'VALOR_FIJO');
  assert.strictEqual(concLegacyValorFijo.resumen_financiero.total_horas_facturables, 0);
  assert.strictEqual(concLegacyValorFijo.resumen_financiero.total_horas_sobretiempo, 0);
  assert.ok(concLegacyValorFijo.resumen_financiero.total_horas_operadas > 0);
  assert.strictEqual(concLegacyValorFijo.resumen_financiero.total_horas_operadas, 7.5);
  assert.strictEqual(concLegacyValorFijo.detalle_jornadas[0].horas_facturables, 0);
  assert.strictEqual(concLegacyValorFijo.detalle_jornadas[0].horas_sobretiempo, 0);
  assert.strictEqual(concLegacyValorFijo.detalle_jornadas[0].horas_operadas, 7.5);

  // Caso P1 con ITS creado (sin reports): valor fijo se devenga
  const concP1ConIts = conciliarEdpProyectoCanonica({
    lineasRaw: otP1.crm_v1.lineas_operativas_vigentes,
    reports: [],
    itsRow: { id_its: 31, folio_its: 'ITS-31-001', total_ingresos_facturables: 300000 }
  });
  assert.strictEqual(concP1ConIts.resumen_financiero.subtotal_adicionales_neto, 300000);
  assert.strictEqual(concP1ConIts.resumen_financiero.total_neto, 300000);

  // Caso P1 (sin máquina RAIZ) con reports: detalle_jornadas debe tener horas_minimas = 0 y horas_sobretiempo = 0
  const concP1ConReports = conciliarEdpProyectoCanonica({
    lineasRaw: otP1.crm_v1.lineas_operativas_vigentes,
    reports: [
      { id_reporte_avance: 31, id_equipo: null, fecha_reporte: '2026-11-10', horas_operadas: 4, horas_facturables: 4, horas_sobretiempo: 0, estado_reporte: 'VALIDADO_ANALISTA' }
    ]
  });
  assert.strictEqual(concP1ConReports.detalle_jornadas.length, 1);
  assert.strictEqual(concP1ConReports.detalle_jornadas[0].horas_minimas, 0);
  assert.strictEqual(concP1ConReports.detalle_jornadas[0].horas_sobretiempo, 0);

  console.log('✅ clasificadorLineasComerciales.test.js: ALL ASSERTIONS PASSED');
}

run();
