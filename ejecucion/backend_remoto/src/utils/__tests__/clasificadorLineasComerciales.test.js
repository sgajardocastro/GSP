'use strict';

const assert = require('assert');
const {
  clasificarLineaComercial,
  resolverPrincipalYModalidadOT,
  resumirParametrosComercialesOT
} = require('../../services/clasificadorLineasComercialesService');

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

  console.log('✅ clasificadorLineasComerciales.test.js: ALL ASSERTIONS PASSED');
}

run();
