'use strict';

const assert = require('assert');
const {
  isLineaCobroUnico,
  normalizarLineaCobroUnico,
  calcularSubtotalLinea,
  esUnidadCobroUnico,
  esUnidadValorFijoDiario,
  esUnidadValorFijoMensual,
  esUnidadHoraEfectiva,
  esUnidadNoHoraria
} = require('../lineaCobroUnico');

function run() {
  // 1. Cobros únicos reales (Valor Fijo plano y Traslados)
  assert.strictEqual(isLineaCobroUnico({ unidad: 'Valor Fijo' }), true);
  assert.strictEqual(isLineaCobroUnico({ unidad: 'Suma Alzada' }), true);
  assert.strictEqual(isLineaCobroUnico({ tipo: 'TRASLADOS' }), true);
  assert.strictEqual(isLineaCobroUnico({ unidad: 'TRASLADO IDA/VUELTA' }), true);
  assert.strictEqual(isLineaCobroUnico({ unidad: 'Traslado Ida' }), true);
  assert.strictEqual(isLineaCobroUnico({ unidad: 'Traslado Vuelta' }), true);
  assert.strictEqual(isLineaCobroUnico({ unidad: 'Horas Diarias Minimas' }), false);

  assert.strictEqual(esUnidadCobroUnico('Valor Fijo'), true);
  assert.strictEqual(esUnidadCobroUnico('Suma Alzada'), true);
  assert.strictEqual(esUnidadCobroUnico('Traslado Ida/Vuelta'), true);

  // 2. Regresión crítica REQ-1258: Modalidades periódicas y horarias JAMÁS son cobro único
  const noCobroUnico = [
    'Valor Fijo Diario',
    'Fijo Diario',
    'Tarifa Diaria',
    'Diario',
    'Por Día',
    'Por Dia',
    'Jornada',
    'Turno',
    'Día',
    '2 Dias',
    'Valor Fijo Mensual',
    'Fijo Mensual',
    'Tarifa Mensual',
    'Canon Mensual',
    'Mensual',
    'Mes',
    '2 Meses',
    'Hora Efectiva',
    'Horas Diarias Minimas',
    'Horas Mes Minimas',
    'Horas'
  ];
  for (const u of noCobroUnico) {
    assert.strictEqual(esUnidadCobroUnico(u), false, `esUnidadCobroUnico('${u}') debe ser false`);
    assert.strictEqual(isLineaCobroUnico({ unidad: u, tipo: 'GRUAS TELESCOPICAS' }), false, `isLineaCobroUnico('${u}') debe ser false`);
    assert.strictEqual(isLineaCobroUnico({ tipo: 'OTROS', unidad: u, descripcion: 'Valor Fijo Diario' }), false, `isLineaCobroUnico con tipo OTROS y unidad '${u}' debe ser false`);
  }

  // 3. Helpers puros de clasificación unitaria
  assert.strictEqual(esUnidadValorFijoDiario('Valor Fijo Diario'), true);
  assert.strictEqual(esUnidadValorFijoDiario('Diario'), true);
  assert.strictEqual(esUnidadValorFijoDiario('Por Día'), true);
  assert.strictEqual(esUnidadValorFijoDiario('Jornada'), true);
  assert.strictEqual(esUnidadValorFijoDiario('Turno'), true);
  assert.strictEqual(esUnidadValorFijoDiario('Horas Diarias Minimas'), false);
  assert.strictEqual(esUnidadValorFijoDiario('Valor Fijo'), false);

  assert.strictEqual(esUnidadValorFijoMensual('Valor Fijo Mensual'), true);
  assert.strictEqual(esUnidadValorFijoMensual('Canon Mensual'), true);
  assert.strictEqual(esUnidadValorFijoMensual('Mensual'), true);
  assert.strictEqual(esUnidadValorFijoMensual('Horas Mes Minimas'), false);
  assert.strictEqual(esUnidadValorFijoMensual('Valor Fijo'), false);

  assert.strictEqual(esUnidadHoraEfectiva('Hora Efectiva'), true);
  assert.strictEqual(esUnidadHoraEfectiva('Horas Efectivas'), true);
  assert.strictEqual(esUnidadHoraEfectiva('HORA_EFECTIVA'), true);
  assert.strictEqual(esUnidadHoraEfectiva('Horas Diarias Minimas'), false);

  assert.strictEqual(esUnidadNoHoraria('Valor Fijo'), true);
  assert.strictEqual(esUnidadNoHoraria('Valor Fijo Diario'), true);
  assert.strictEqual(esUnidadNoHoraria('Valor Fijo Mensual'), true);
  assert.strictEqual(esUnidadNoHoraria('Traslado Ida/Vuelta'), true);
  assert.strictEqual(esUnidadNoHoraria('Hora Efectiva'), false);
  assert.strictEqual(esUnidadNoHoraria('Horas Diarias Minimas'), false);
  assert.strictEqual(esUnidadNoHoraria('Horas Mes Minimas'), false);

  // 4. Normalización forzando cantidad 1 en cobro único real (y NO en Valor Fijo Diario/Mensual)
  const l1 = normalizarLineaCobroUnico({ tipo: 'OTROS', unidad: 'Valor Fijo', cantidad: 2, valorUnitario: 300000 });
  assert.strictEqual(l1.cantidad, 1);
  assert.strictEqual(l1.subtotal_calculado, 300000);

  const l2 = normalizarLineaCobroUnico({ tipo: 'TRASLADOS', unidad: 'TRASLADO IDA/VUELTA', cantidad: 6, valorUnitario: 160000 });
  assert.strictEqual(l2.cantidad, 1);
  assert.strictEqual(l2.subtotal_calculado, 160000);

  const lDiario = normalizarLineaCobroUnico({ tipo: 'GRUAS TELESCOPICAS', unidad: 'Valor Fijo Diario', cantidad: 3, cantidad_dias: 3, valorUnitario: 250000 });
  assert.strictEqual(lDiario.cantidad, 3);
  assert.strictEqual(lDiario.cantidad_dias, 3);

  // 5. Cálculo subtotal respetando cantidad en periódicos, preservando 0 y evitando piso 8.0 en Hora Efectiva
  assert.strictEqual(calcularSubtotalLinea({ tipo: 'OTROS', unidad: 'Valor Fijo', cantidad: 5, valorUnitario: 300000 }), 300000);
  assert.strictEqual(calcularSubtotalLinea({ unidad: 'Valor Fijo Diario', cantidad_dias: 3, valorUnitario: 250000 }, { diasFaena: 3 }), 750000);
  assert.strictEqual(calcularSubtotalLinea({ unidad: 'Valor Fijo Diario', cantidad_dias: 3, valorUnitario: 250000 }, { diasFaena: 0 }), 0);
  assert.strictEqual(calcularSubtotalLinea({ unidad: 'Valor Fijo Mensual', cantidad_meses: 2, valorUnitario: 1500000 }, { diasFaena: 10 }), 3000000);
  assert.strictEqual(calcularSubtotalLinea({ unidad: 'Hora Efectiva', cantidad_horas: 3.5, valorUnitario: 40000 }, { diasFaena: 1 }), 140000);
  assert.strictEqual(calcularSubtotalLinea({ unidad: 'Hora Efectiva', cantidad_horas: 3.5, valorUnitario: 40000 }, { totalHorasFacturables: 0 }), 0);

  console.log('✅ lineaCobroUnico.test.js: ALL ASSERTIONS PASSED');
}

run();
