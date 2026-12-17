'use strict';

const assert = require('assert');
const {
  UNIDADES_CANON,
  UNIDADES_CANON_LIST,
  normalizarUnidadCanon,
  clasificarLineaComercial,
  clasificarLineasProyecto,
  resolverPrincipalYModalidadOT,
  resumirParametrosComercialesOT,
  validarReglaMatrizSpec129
} = require('../../services/clasificadorLineasComercialesService');
const {
  conciliarEdpProyectoCanonica,
  calcularSubtotalNodo,
  resolverReglaComercialProyecto,
  calcularHorasJornada,
  valorizarProyecto,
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

  // =========================================================================
  // REQ-1258 (WP-1): Normalización Canónica (10 códigos <= 20 chars)
  // =========================================================================
  assert.strictEqual(UNIDADES_CANON_LIST.length, 10);
  for (const cod of UNIDADES_CANON_LIST) {
    assert.ok(cod.length <= 20, `Código ${cod} excede VARCHAR(20)`);
  }

  assert.strictEqual(normalizarUnidadCanon('Valor Fijo Diario'), UNIDADES_CANON.VALOR_FIJO_DIARIO);
  assert.strictEqual(normalizarUnidadCanon('Fijo Diario'), UNIDADES_CANON.VALOR_FIJO_DIARIO);
  assert.strictEqual(normalizarUnidadCanon('Tarifa Diaria'), UNIDADES_CANON.VALOR_FIJO_DIARIO);
  assert.strictEqual(normalizarUnidadCanon('Diario'), UNIDADES_CANON.VALOR_FIJO_DIARIO);
  assert.strictEqual(normalizarUnidadCanon('Por Día'), UNIDADES_CANON.VALOR_FIJO_DIARIO);
  assert.strictEqual(normalizarUnidadCanon('Jornada'), UNIDADES_CANON.VALOR_FIJO_DIARIO);
  assert.strictEqual(normalizarUnidadCanon('Turno'), UNIDADES_CANON.VALOR_FIJO_DIARIO);

  assert.strictEqual(normalizarUnidadCanon('Valor Fijo Mensual'), UNIDADES_CANON.VALOR_FIJO_MENSUAL);
  assert.strictEqual(normalizarUnidadCanon('Fijo Mensual'), UNIDADES_CANON.VALOR_FIJO_MENSUAL);
  assert.strictEqual(normalizarUnidadCanon('Tarifa Mensual'), UNIDADES_CANON.VALOR_FIJO_MENSUAL);
  assert.strictEqual(normalizarUnidadCanon('Canon Mensual'), UNIDADES_CANON.VALOR_FIJO_MENSUAL);
  assert.strictEqual(normalizarUnidadCanon('Arriendo Mensual'), UNIDADES_CANON.VALOR_FIJO_MENSUAL);
  assert.strictEqual(normalizarUnidadCanon('Mensual'), UNIDADES_CANON.VALOR_FIJO_MENSUAL);

  assert.strictEqual(normalizarUnidadCanon('Horas Mes Minimas'), UNIDADES_CANON.HRS_MES_MIN);
  assert.strictEqual(normalizarUnidadCanon('HRS_MES'), UNIDADES_CANON.HRS_MES_MIN);
  assert.strictEqual(normalizarUnidadCanon('HRS_MES_MIN'), UNIDADES_CANON.HRS_MES_MIN);
  assert.strictEqual(normalizarUnidadCanon('Horas por Mes'), UNIDADES_CANON.HRS_MES_MIN);

  assert.strictEqual(normalizarUnidadCanon('Hora Efectiva'), UNIDADES_CANON.HORA_EFECTIVA);
  assert.strictEqual(normalizarUnidadCanon('Horas Efectivas'), UNIDADES_CANON.HORA_EFECTIVA);
  assert.strictEqual(normalizarUnidadCanon('HORA_EFECTIVA'), UNIDADES_CANON.HORA_EFECTIVA);

  assert.strictEqual(normalizarUnidadCanon('Horas Dia Minimas'), UNIDADES_CANON.HRS_DIA_MIN);
  assert.strictEqual(normalizarUnidadCanon('HRS_DIA'), UNIDADES_CANON.HRS_DIA_MIN);
  assert.strictEqual(normalizarUnidadCanon('HRS_DIA_MIN'), UNIDADES_CANON.HRS_DIA_MIN);
  assert.strictEqual(normalizarUnidadCanon('Minimo Hora Dia'), UNIDADES_CANON.HRS_DIA_MIN);

  // Texto legacy ambiguo 'Horas' desambiguado por pisoMinimo sin inventar 8.0
  assert.strictEqual(normalizarUnidadCanon('Horas', { pisoMinimo: 9 }), UNIDADES_CANON.HRS_DIA_MIN);
  assert.strictEqual(normalizarUnidadCanon('Hora', { horas_minimas: 8 }), UNIDADES_CANON.HRS_DIA_MIN);
  assert.strictEqual(normalizarUnidadCanon('Horas', { pisoMinimo: 0 }), UNIDADES_CANON.HORA_EFECTIVA);
  assert.strictEqual(normalizarUnidadCanon('Por Hora', {}), UNIDADES_CANON.HORA_EFECTIVA);
  assert.strictEqual(normalizarUnidadCanon('HRS'), UNIDADES_CANON.HORA_EFECTIVA);

  assert.strictEqual(normalizarUnidadCanon('Traslado Ida y Vuelta'), UNIDADES_CANON.TRASLADO_IDA_VUELTA);
  assert.strictEqual(normalizarUnidadCanon('Traslado Ida'), UNIDADES_CANON.TRASLADO_IDA);
  assert.strictEqual(normalizarUnidadCanon('Traslado Vuelta'), UNIDADES_CANON.TRASLADO_VUELTA);
  assert.strictEqual(normalizarUnidadCanon('Retorno'), UNIDADES_CANON.TRASLADO_VUELTA);

  assert.strictEqual(normalizarUnidadCanon('Valor Fijo'), UNIDADES_CANON.VALOR_FIJO);
  assert.strictEqual(normalizarUnidadCanon('Suma Alzada'), UNIDADES_CANON.VALOR_FIJO);
  assert.strictEqual(normalizarUnidadCanon('Global'), UNIDADES_CANON.VALOR_FIJO);
  assert.strictEqual(normalizarUnidadCanon('Servicio'), UNIDADES_CANON.VALOR_FIJO);
  assert.strictEqual(normalizarUnidadCanon('Otro'), UNIDADES_CANON.OTRO);

  // =========================================================================
  // REQ-1258 (WP-1): 19 Combinaciones Válidas + Rechazos Matriz SPEC-129
  // =========================================================================
  const combinacionesValidas19 = [
    { lineaNegocio: 'IZAJE', rol_nodo: 'RAIZ', unidadCanon: 'HRS_DIA_MIN' },
    { lineaNegocio: 'IZAJE', rol_nodo: 'RAIZ', unidadCanon: 'HORA_EFECTIVA' },
    { lineaNegocio: 'IZAJE', rol_nodo: 'RAIZ', unidadCanon: 'VALOR_FIJO_DIARIO' },
    { lineaNegocio: 'IZAJE', rol_nodo: 'RAIZ', unidadCanon: 'HRS_MES_MIN' },
    { lineaNegocio: 'IZAJE', rol_nodo: 'RAIZ', unidadCanon: 'VALOR_FIJO' },
    { lineaNegocio: 'IZAJE', rol_nodo: 'TRASLADO', unidadCanon: 'TRASLADO_IDA_VUELTA' },
    { lineaNegocio: 'IZAJE', rol_nodo: 'TRASLADO', unidadCanon: 'TRASLADO_IDA' },
    { lineaNegocio: 'IZAJE', rol_nodo: 'TRASLADO', unidadCanon: 'TRASLADO_VUELTA' },
    { lineaNegocio: 'IZAJE', rol_nodo: 'PERSONAL', unidadCanon: 'VALOR_FIJO' },
    { lineaNegocio: 'IZAJE', rol_nodo: 'PERSONAL', unidadCanon: 'VALOR_FIJO_DIARIO' },
    { lineaNegocio: 'IZAJE', rol_nodo: 'ACCESORIO', unidadCanon: 'VALOR_FIJO' },
    { lineaNegocio: 'IZAJE', rol_nodo: 'ACCESORIO', unidadCanon: 'VALOR_FIJO_DIARIO' },
    { lineaNegocio: 'RENTAL', rol_nodo: 'RAIZ', unidadCanon: 'VALOR_FIJO_DIARIO' },
    { lineaNegocio: 'RENTAL', rol_nodo: 'RAIZ', unidadCanon: 'VALOR_FIJO_MENSUAL' },
    { lineaNegocio: 'RENTAL', rol_nodo: 'RAIZ', unidadCanon: 'VALOR_FIJO' },
    { lineaNegocio: 'TRANSPORTE', rol_nodo: 'RAIZ', unidadCanon: 'TRASLADO_IDA_VUELTA' },
    { lineaNegocio: 'PROFESIONAL', rol_nodo: 'RAIZ', unidadCanon: 'HORA_EFECTIVA' },
    { lineaNegocio: 'PROFESIONAL', rol_nodo: 'RAIZ', unidadCanon: 'VALOR_FIJO_DIARIO' },
    { lineaNegocio: 'INTERNAS', rol_nodo: 'RAIZ', unidadCanon: 'VALOR_FIJO' }
  ];
  assert.strictEqual(combinacionesValidas19.length, 19);
  for (const combo of combinacionesValidas19) {
    const resVal = validarReglaMatrizSpec129(combo);
    assert.strictEqual(resVal.valido, true, `Combinación válida rechazada: ${JSON.stringify(combo)} -> ${resVal.mensaje}`);
  }

  // Rechazos obligatorios SPEC-129
  assert.strictEqual(validarReglaMatrizSpec129({ lineaNegocio: 'RENTAL', unidadCanon: 'HORA_EFECTIVA' }).valido, false);
  assert.strictEqual(validarReglaMatrizSpec129({ lineaNegocio: 'RENTAL', unidadCanon: 'HRS_DIA_MIN' }).valido, false);
  assert.strictEqual(validarReglaMatrizSpec129({ lineaNegocio: 'RENTAL', unidadCanon: 'HRS_MES_MIN' }).valido, false);
  assert.strictEqual(validarReglaMatrizSpec129({ lineaNegocio: 'SOLO_TRASLADO', modalidadCobro: 'SOLO_TRASLADO', unidadCanon: 'HORA_EFECTIVA' }).valido, false);
  assert.strictEqual(validarReglaMatrizSpec129({ lineaNegocio: 'SOLO_TRASLADO', modalidadCobro: 'SOLO_TRASLADO', unidadCanon: 'HRS_DIA_MIN' }).valido, false);
  assert.strictEqual(validarReglaMatrizSpec129({ lineaNegocio: 'SOLO_TRASLADO', modalidadCobro: 'SOLO_TRASLADO', unidadCanon: 'VALOR_FIJO_MENSUAL' }).valido, false);
  assert.strictEqual(validarReglaMatrizSpec129({ lineaNegocio: 'IZAJE', rol_nodo: 'RAIZ', unidadCanon: 'VALOR_FIJO_MENSUAL' }).valido, false);
  assert.strictEqual(validarReglaMatrizSpec129({ lineaNegocio: 'PROFESIONAL', rol_nodo: 'RAIZ', unidadCanon: 'HRS_DIA_MIN' }).valido, false);
  assert.strictEqual(validarReglaMatrizSpec129({ lineaNegocio: 'IZAJE', unidadCanon: 'Valor Fijo Semanal' }).valido, false);
  assert.strictEqual(validarReglaMatrizSpec129({ lineaNegocio: 'TRANSPORTE', unidadCanon: 'Tarifa por Km' }).valido, false);

  // =========================================================================
  // REQ-1258 (WP-1): Preservación de 0 y Hora Efectiva (sin piso 8.0)
  // =========================================================================
  const jHoraEfectiva = calcularHorasJornada({ unidadCobro: 'HORA_EFECTIVA', totalComputable: 3.5 });
  assert.strictEqual(jHoraEfectiva.horasOperadas, 3.5);
  assert.strictEqual(jHoraEfectiva.horasFacturables, 3.5);
  assert.strictEqual(jHoraEfectiva.horasSobretiempo, 0);
  assert.strictEqual(jHoraEfectiva.pisoAplicado, 0);

  const jOverrideCero = calcularHorasJornada({ unidadCobro: 'HRS_DIA_MIN', pisoHorasDia: 9, totalComputable: 8, horasFacturablesOverride: 0 });
  assert.strictEqual(jOverrideCero.horasOperadas, 8);
  assert.strictEqual(jOverrideCero.horasFacturables, 0);
  assert.strictEqual(jOverrideCero.horasSobretiempo, 0);

  const jEfectivaCero = calcularHorasJornada({ unidadCobro: 'HORA_EFECTIVA', totalComputable: 4, horasFacturablesOverride: 0 });
  assert.strictEqual(jEfectivaCero.horasFacturables, 0);

  const jDiarioNoHorario = calcularHorasJornada({ unidadCobro: 'VALOR_FIJO_DIARIO', totalComputable: 9 });
  assert.strictEqual(jDiarioNoHorario.horasOperadas, 9);
  assert.strictEqual(jDiarioNoHorario.horasFacturables, 0);
  assert.strictEqual(jDiarioNoHorario.horasSobretiempo, 0);
  assert.strictEqual(jDiarioNoHorario.pisoAplicado, 0);

  assert.strictEqual(calcularSubtotalNodo({ unidad: 'Hora Efectiva', cantidad_horas: 0, valorUnitario: 50000 }), 0);

  const otHoraEfectiva = {
    crm_v1: {
      lineas_operativas_vigentes: [
        { _uid: 'lin-he', tipo: 'GRUAS TELESCOPICAS', subcategoria: 'GRUA 50 TON', unidad: 'Hora Efectiva', pisoMinimo: 0, cantidad_horas: 3.5, valorUnitario: 100000 }
      ]
    }
  };
  const reglaHE = resolverReglaComercialProyecto(otHoraEfectiva);
  assert.strictEqual(reglaHE.unidadCobro, 'HORA_EFECTIVA');
  assert.strictEqual(reglaHE.modalidadPrincipal, 'HORA_EFECTIVA');
  assert.strictEqual(reglaHE.cobraPorHora, true);
  assert.strictEqual(reglaHE.tieneLineaHoraria, true);
  assert.strictEqual(reglaHE.pisoHorasDia, 0);
  assert.strictEqual(reglaHE.horasMesMinimas, 0);

  const valHE = valorizarProyecto({
    jsonField: otHoraEfectiva,
    reports: [
      { id_reporte_avance: 501, id_equipo: 10, fecha_reporte: '2026-12-01', unidad_cobro: 'HORA_EFECTIVA', horas_operadas: 3.5, horas_facturables: 3.5, horas_sobretiempo: 0, estado_reporte: 'VALIDADO_ANALISTA' },
      { id_reporte_avance: 502, id_equipo: 10, fecha_reporte: '2026-12-02', unidad_cobro: 'HORA_EFECTIVA', horas_operadas: 4.0, horas_facturables: 0, horas_sobretiempo: 0, estado_reporte: 'VALIDADO_ANALISTA' }
    ]
  });
  assert.strictEqual(valHE.totalHorasOperadas, 7.5);
  assert.strictEqual(valHE.totalHorasFacturables, 3.5);
  assert.strictEqual(valHE.totalNeto, 350000);

  // =========================================================================
  // REQ-1258 (WP-1): Regresión Soporte 3-Dic (Valor Fijo Diario x 3 días)
  // =========================================================================
  const otSoporte3Dic = {
    crm_v1: {
      lineas_operativas_vigentes: [
        { _uid: 'lin-vfd', tipo: 'GRUAS TELESCOPICAS', subcategoria: 'GRUA 70 TON', descripcion: 'Grúa 70T Diario', unidad: 'Valor Fijo Diario', cantidad_dias: 3, cantidad: 3, valorUnitario: 650000 }
      ]
    }
  };
  const clsVfd = clasificarLineasProyecto(otSoporte3Dic);
  assert.strictEqual(clsVfd.modalidadPrincipal, 'VALOR_FIJO_DIARIO');
  assert.strictEqual(clsVfd.unidadCanon, 'VALOR_FIJO_DIARIO');
  assert.strictEqual(clsVfd.tieneLineaHoraria, false);
  assert.strictEqual(clsVfd.cobraPorHoraPrincipal, false);
  assert.strictEqual(clsVfd.pisoHorasDia, 0);
  assert.strictEqual(clsVfd.horasMesMinimas, 0);

  const modVfd = resolverPrincipalYModalidadOT(otSoporte3Dic);
  assert.strictEqual(modVfd.modalidadCobro, 'VALOR_FIJO_DIARIO');
  assert.strictEqual(modVfd.horasMinimas, 0);
  assert.strictEqual(modVfd.esNoHoraria, true);

  const resVfd = resumirParametrosComercialesOT(otSoporte3Dic);
  assert.strictEqual(resVfd.horasMinimasPrincipal, 0);
  assert.strictEqual(resVfd.valorHoraPrincipal, 0);
  assert.strictEqual(resVfd.esValorFijoDiarioPrincipal, true);

  const valVfd3Dias = valorizarProyecto({
    jsonField: otSoporte3Dic,
    reports: [
      { id_reporte_avance: 601, id_equipo: 20, fecha_reporte: '2026-12-01', unidad_cobro: 'VALOR_FIJO_DIARIO', horas_operadas: 9, horas_facturables: 0, estado_reporte: 'VALIDADO_ANALISTA' },
      { id_reporte_avance: 602, id_equipo: 20, fecha_reporte: '2026-12-02', unidad_cobro: 'VALOR_FIJO_DIARIO', horas_operadas: 9, horas_facturables: 0, estado_reporte: 'VALIDADO_ANALISTA' },
      { id_reporte_avance: 603, id_equipo: 20, fecha_reporte: '2026-12-03', unidad_cobro: 'VALOR_FIJO_DIARIO', horas_operadas: 9, horas_facturables: 0, estado_reporte: 'VALIDADO_ANALISTA' },
      // Reporte adicional mismo día (debe contar 3 días únicos, no 4)
      { id_reporte_avance: 604, id_equipo: 20, fecha_reporte: '2026-12-03', unidad_cobro: 'VALOR_FIJO_DIARIO', horas_operadas: 2, horas_facturables: 0, estado_reporte: 'VALIDADO_ANALISTA' }
    ]
  });
  assert.strictEqual(valVfd3Dias.modalidad, 'VALOR_FIJO_DIARIO');
  assert.strictEqual(valVfd3Dias.subtotalEquipos, 1950000); // 3 * 650.000 (NUNCA 1 * 650.000 ni 27 * 650.000)
  assert.strictEqual(valVfd3Dias.totalNeto, 1950000);
  assert.strictEqual(valVfd3Dias.totalHorasFacturables, 0);
  assert.strictEqual(valVfd3Dias.totalHorasOperadas, 29);

  // =========================================================================
  // REQ-1258 (WP-1): VALOR_FIJO_MENSUAL (Con Operador y Rental Prorrateado) + SOLO_TRASLADO 100%
  // =========================================================================
  const otMensualOperador = {
    crm_v1: {
      lineas_operativas_vigentes: [
        { _uid: 'lin-vfm', tipo: 'PERSONAL CERTIFICADO', subcategoria: 'SUPERVISOR', descripcion: 'Supervisor Mensual', unidad: 'Valor Fijo Mensual', cantidad_meses: 1, valorUnitario: 2400000 }
      ]
    }
  };
  const reglaMensOp = resolverReglaComercialProyecto(otMensualOperador);
  assert.strictEqual(reglaMensOp.modalidadPrincipal, 'SOLO_RIGGER');
  assert.strictEqual(reglaMensOp.horasMesMinimas, 0);
  assert.strictEqual(reglaMensOp.pisoHorasDia, 0);

  const otGruaVfm = {
    crm_v1: {
      lineas_operativas_vigentes: [
        { _uid: 'lin-gvfm', tipo: 'GRUAS TELESCOPICAS', subcategoria: 'GRUA 50 TON', unidad: 'Valor Fijo Mensual', cantidad_meses: 1, valorUnitario: 5000000 }
      ]
    }
  };
  const reglaGvfm = resolverReglaComercialProyecto(otGruaVfm);
  assert.strictEqual(reglaGvfm.modalidadPrincipal, 'VALOR_FIJO_MENSUAL');
  assert.strictEqual(reglaGvfm.horasMesMinimas, 0);
  assert.strictEqual(reglaGvfm.cobraPorHora, false);
  const valGvfm = valorizarProyecto({
    jsonField: otGruaVfm,
    reports: [
      { id_reporte_avance: 701, id_equipo: 30, fecha_reporte: '2026-12-01', horas_operadas: 8, horas_facturables: 8, estado_reporte: 'VALIDADO_ANALISTA' },
      { id_reporte_avance: 702, id_equipo: 30, fecha_reporte: '2026-12-02', horas_operadas: 8, horas_facturables: 8, estado_reporte: 'VALIDADO_ANALISTA' }
    ]
  });
  assert.strictEqual(valGvfm.subtotalEquipos, 5000000); // 1 * 5.000.000 (NUNCA 180 * 5.000.000)
  assert.strictEqual(valGvfm.totalHorasFacturables, 0);
  assert.strictEqual(valGvfm.totalHorasOperadas, 16);

  const otRentalMensual = {
    crm_v1: {
      linea_negocio: 'RENTAL',
      sin_operador: true,
      lineas_operativas_vigentes: [
        { _uid: 'lin-r-vfm', tipo: 'RENTAL', subcategoria: 'PLATAFORMA TIJERA', unidad: 'Valor Fijo Mensual', cantidad_meses: 1, valorUnitario: 1200000 }
      ]
    }
  };
  const reglaRental = resolverReglaComercialProyecto(otRentalMensual);
  assert.strictEqual(reglaRental.esRental, true);
  assert.strictEqual(reglaRental.modalidadPrincipal, 'RENTAL_MENSUAL');
  assert.strictEqual(reglaRental.horasMesMinimas, 0);
  const valRentalProrrateo = valorizarProyecto({
    jsonField: otRentalMensual,
    esRental: true,
    prorrateo_30: true,
    fechaCorteInicio: '2026-12-01',
    fechaCorteFin: '2026-12-15'
  });
  assert.strictEqual(valRentalProrrateo.subtotalEquipos, 600000); // 15/30 * 1.200.000

  const otSoloTraslado = {
    crm_v1: {
      lineas_operativas_vigentes: [
        { _uid: 'lin-st', tipo: 'TRASLADOS', subcategoria: 'CAMA BAJA', descripcion: 'Traslado único Ida/Vuelta', unidad: 'Traslado Ida y Vuelta', cantidad: 1, valorUnitario: 480000 }
      ]
    }
  };
  const reglaST = resolverReglaComercialProyecto(otSoloTraslado);
  assert.strictEqual(reglaST.esSoloTraslado, true);
  assert.strictEqual(reglaST.modalidadPrincipal, 'SOLO_TRASLADO');
  assert.strictEqual(reglaST.cobraPorHora, false);
  const valST = valorizarProyecto({ jsonField: otSoloTraslado });
  assert.strictEqual(valST.subtotalFletes, 480000); // 100% sin / 2
  assert.strictEqual(valST.totalNeto, 480000);

  console.log('✅ clasificadorLineasComerciales.test.js: ALL ASSERTIONS PASSED');
}

run();
