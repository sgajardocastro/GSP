# 🛠️ Ficha de Soporte Técnico: CASO-20261126-02

## 1. Ficha del Incidente
- **ID del Caso:** `CASO-20261126-02`
- **Fecha / Hora:** `2026-11-26 09:20:00 CLT`
- **Operador / Usuario Afectado:** Maritza Seguel / Analista de Facturación y Contabilidad
- **Negocio / OT:** `RYL-2611-00007` (OT 135 / `id_proyecto = 135`) — EDP-135-01
- **Equipo Involucrado:** Plataforma PAD-31 (Arriendo Maquinaria)
- **Ambiente:** `DEV` (`https://servidor.leanglobal.cl/lg-gsp-dev/` / `sch_leangsp`)
- **Severidad:** Alta (Inconsistencia de montos financieros entre la Carátula Web y el PDF oficial / Modal de Emisión)

---

## 2. Síntoma Reportado por Terreno
Al emitir un corte parcial desmarcando el cobro de traslado (según regla `INV-EDP-08`), el modal de corte y el PDF emitido mostraban correctamente:
- 2 días devengados = **$200.000 neto ($238.000 bruto)**.
Sin embargo, al abrir la Carátula Web del EDP (`ModalCaratulaEDP.vue`), la interfaz volvía a inyectar la línea de Traslado por $250.000, sumando incorrectamente **$450.000 neto ($535.500 bruto)**.

---

## 3. Diagnóstico Técnico & Evidencia Empírica
Al inspeccionar `tedp_estado_pago` para el EDP-135-01 (`id_edp = 28`), se verificó que la base de datos almacenaba fielmente:
- `monto_neto = 200000.00`
- `monto_total = 238000.00`
- `incluir_traslado = false`

No obstante, cuando `ControlOperativoVivo.vue` abría la carátula web, consumía el endpoint `GET /operaciones/report/edp/resumen/135`, el cual invoca `getResumenEDP()` en `reportDiarioController.js`.
En dicho método, la consulta `SELECT` sobre `tedp_estado_pago` omitía la columna `incluir_traslado`:
```sql
SELECT id_edp, numero_edp, correlativo_edp, tipo_emision, monto_neto, fecha_corte_inicio, fecha_corte_fin, folio_factura_erp, estado_edp
FROM tedp_estado_pago WHERE id_edp = $1;
```
Al faltar dicha columna, `targetEdp.incluir_traslado` llegaba como `undefined` al servicio de cálculo `calcularLiquidacionProyecto(..., { incluirTraslado: undefined })`. El servicio aplicaba el fallback por defecto `Boolean(undefined) !== undefined ? ... : true`, reinsertando artificialmente la línea de flete/traslado en `lineas_cotizadas`.

---

## 4. Causa Raíz de Arquitectura
Desacople entre la persistencia relacional en BD (`incluir_traslado = false`) y la proyección en controladores de lectura intermedia (`getResumenEDP`), violando el principio de Single Source of Truth (SSOT).

---

## 5. Plan de Mitigación y Resolución Estructural (Cero Parches)
1. **Ampliación de Proyección en Backend:** En `reportDiarioController.js` (`getResumenEDP`), se añadió `e.incluir_traslado` en la consulta `SELECT` y se transmitió explícitamente a `calcularLiquidacionProyecto`:
   ```javascript
   incluirTraslado: targetEdp.incluir_traslado !== undefined ? Boolean(targetEdp.incluir_traslado) : true
   ```
2. **Motor Canónico (`motorValorizacionService.js`):** `calcularLiquidacionProyecto` respeta estrictamente `incluirTraslado`, excluyendo las líneas de flete/traslado de `lineas_cotizadas` y totalizadores cuando es `false`.
3. **Consistencia Frontend (`ModalCaratulaEDP.vue`):** La carátula web renderiza directamente las líneas devengadas sin flete.

---

## 6. Protocolo de Respuesta y Guía al Usuario / Operador
Al abrir cualquier carátula de Estado de Pago emitida sin traslado, la vista Web reflejará idénticos valores a la liquidación PDF y a los registros contables ($200.000 neto), garantizando cuadratura matemática 100% determinista.

---

## 7. Lecciones Aprendidas y Acciones Preventivas
Toda columna nueva añadida a `tedp_estado_pago` debe ser incorporada simultáneamente en todas las consultas `SELECT` de proyección en controladores de lectura para evitar regresiones de estado por fallbacks por defecto.
