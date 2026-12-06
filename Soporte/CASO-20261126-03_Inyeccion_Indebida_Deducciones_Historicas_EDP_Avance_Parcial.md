# 🛠️ Ficha de Soporte Técnico: CASO-20261126-03

## 1. Ficha del Incidente
- **ID del Caso:** `CASO-20261126-03`
- **Fecha / Hora:** `2026-11-26 09:25:00 CLT`
- **Operador / Usuario Afectado:** Yiara Mendoza / Maritza Seguel / Facturación
- **Negocio / OT:** `GSP-2611-1830-001` (OT 27 / `id_proyecto = 27`) — Constructora Inarco S.A.
- **Equipo Involucrado:** Grúa Telescópica 70 Ton (`STDD.68-4`, ID `38`)
- **Ambiente:** `DEV` (`https://servidor.leanglobal.cl/lg-gsp-dev/` / `sch_leangsp`)
- **Severidad:** Media-Alta (Presentación financiera distorsionada y confusa ante el mandante en liquidaciones PDF de avance parcial)

---

## 2. Síntoma Reportado por Terreno
En Estados de Pago de modalidad **Avance Parcial** (ej. `EDP-027-08`), la liquidación PDF imprimía la línea devengada por $1.750.000 pero inyectaba un bloque inferior confuso de deducciones históricas:
```text
(+) TOTAL ACUMULADO EN OBRA: $3.830.000
(-) Menos Facturado Anteriormente en EDP-027-04: -$1.450.000
(-) Menos Facturado Anteriormente en EDP-027-07: -$630.000
(=) LÍQUIDO NETO: $1.750.000
```
El cliente mandante (Constructora Inarco) observaba que los cortes parciales deben reflejar estrictamente las horas y servicios de las fechas seleccionadas, sin arrastrar deducciones de cortes anteriores que ya fueron facturados independientemente.

---

## 3. Diagnóstico Técnico & Evidencia Empírica
Al revisar `edpPdfService.js`, `motorValorizacionService.js` y `estadoPagoController.js`, se constató que la lógica de acumulación de faena (`monto_acumulado_obra_neto`) y deducción de cortes anteriores (`montoDescuentoEdpAnteriores`) se aplicaba de forma indiscriminada a cualquier estado de pago no informativo.

El bloque acumulativo fue diseñado originalmente para contratos con bolsa mensual (`CIERRE_MENSUAL`), donde a fin de mes se consolida el acumulado total contra el piso contractual mínimo y se descuentan los avances facturados. En la modalidad `PARCIAL_AVANCE`, cada corte liquida exclusivamente las horas operadas en las fechas seleccionadas, por lo que arrastrar deducciones pasadas duplicaba la base de cálculo ($3.830.000 - $2.080.000) para terminar arrojando exactamente los mismos $1.750.000.

---

## 4. Causa Raíz de Arquitectura
Falta de segregación en la máquina de estados y motor de renderizado entre cortes de liquidación puntual (`PARCIAL_AVANCE`) y cierres de bolsa mensual (`CIERRE_MENSUAL`), violando la invariante de aislamiento devengado.

---

## 5. Plan de Mitigación y Resolución Estructural (Cero Parches)
Se formalizó la invariante `INV-EDP-09` en la especificación rectora `.agents/specs/38_liquidacion_edp_y_facturacion_spec.md` y se implementó en todas las capas:
1. **Motor de Valorización (`motorValorizacionService.js`):**
   ```javascript
   if (modoEdp === 'PARCIAL_AVANCE') {
     edpsAnteriores = [];
     montoDescuentoEdpAnteriores = 0;
   }
   ```
2. **Generador PDF (`edpPdfService.js`):** El bloque de totales acumulados y líneas de deducción de EDPs previos se condicionó estrictamente a `tipo_emision === 'CIERRE_MENSUAL'`. En `PARCIAL_AVANCE`, se imprime únicamente el neto devengado del corte, IVA 19% y Total General Bruto.
3. **Persistencia en BD (`estadoPagoController.js`):** Al emitir cortes `PARCIAL_AVANCE`, se almacena `monto_acumulado_obra_neto = montoNeto` y `monto_descuento_edp_anteriores = 0`.
4. **Carátula Web (`ModalCaratulaEDP.vue`):** En `PARCIAL_AVANCE`, se oculta la tarjeta de previas deducciones y el pie de tabla muestra limpiamente `SUBTOTAL NETO`.

---

## 6. Protocolo de Respuesta y Guía al Usuario / Operador
En cualquier Estado de Pago emitido bajo la modalidad Avance Parcial, el documento PDF y la Carátula Web presentarán únicamente el detalle del período facturado, sin bloques acumulativos ni deducciones confusas de cortes anteriores.

---

## 7. Lecciones Aprendidas y Acciones Preventivas
Cada tipo de emisión (`PARCIAL_AVANCE`, `CIERRE_MENSUAL`, `TERMINO_ANTICIPADO`) posee reglas financieras y de presentación formal independientes que deben ser gobernadas por invariantes explícitas tanto en el motor de cálculo como en la generación de entregables PDF.
