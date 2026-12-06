# 🛠️ CASO-20261203-01: Repetición Anómala de `$2.327.500` en Líneas Manuales de `EDP-118-01` (`GSP-2611-00061` — Oleotop) y Anulación de Reports Espurios

## 1. Ficha del Incidente
* **ID del Caso:** `CASO-20261203-01`
* **Fecha / Hora:** 2026-12-03 09:47 CLT (Reunión Jorge Ponce / Sergio Gajardo)
* **Usuario Reportante:** Jorge Ponce (`jponce@arriendosanpablo.cl`) / Yiara Mendoza
* **Negocio / OT:** `GSP-2611-00061` (`id_proyecto = 118` — `PLANTA OLEOTOP FREIRE`, Cliente Oleotop)
* **EDP Afectado:** `EDP-118-01` (`id_edp = 57`, `estado_edp = 'BORRADOR'`)
* **Equipo Involucrado:** Grúa Telescópica 55 Ton (`id_equipo = 36`)
* **Ambiente:** Producción (`sch_leangsp_prod`)
* **Severidad:** Alta (bloqueo de emisión/cobro de EDP por monto inflado a `$7.602.500` neto / `$9.046.975` bruto)

---

## 2. Síntoma Reportado
1. Al revisar el Estado de Pago de noviembre de **Oleotop / Casa Matriz** (`GSP-2611-00061`), la carátula web y el PDF mostraban un monto cercano a los 7 millones (`$7.602.500` neto) con valores repetidos (`$2.327.500`) en las líneas de grúa, cuando el cobro real acordado por 3 días (`6.5 + 9.0 + 9.0 = 24.5 hrs` a `$95.000/hr`, con descuento de 3 hrs por falla mecánica el día 23) más traslado (`$500.000`) y canastillo (`$120.000`) debía sumar **`$2.947.500` neto** (`$3.507.525` bruto).
2. En paralelo, aparecían reports diarios sin firma y días adicionales (días 4, 5 y 6, incluyendo registros del 25 y 26-27 de noviembre).

---

## 3. Diagnóstico Técnico & Evidencia Empírica (`sch_leangsp_prod`)
1. **`tedp_estado_pago_detalle` (`id_edp = 57`, `edicion_manual_lineas = true`):**
   - Línea `123` (`TRASLADOS — CAMIONETA` / `CANASTILLO`): `1 × $120.000 = $120.000`.
   - Línea `124` (`23-NOV`, `unidad = 'Horas'`): `6.5 × $95.000`, pero `monto_subtotal = $2.327.500` (esperado `$617.500`).
   - Línea `125` (`24-NOV`, `unidad = 'Horas'`): `9.0 × $95.000`, pero `monto_subtotal = $2.327.500` (esperado `$855.000`).
   - Línea `126` (`COBRO POR TERMINO ANTICIPADO...`, `unidad = 'Horas'`): `9.0 × $95.000`, pero `monto_subtotal = $2.327.500` (esperado `$855.000`).
   - Línea `127` (`TRASLADO IDA Y VUELTA A FREIRE`): `1 × $500.000 = $500.000`.
   - Suma corrupta: `120.000 + 2.327.500 × 3 + 500.000 = $7.602.500` neto (`$9.046.975` bruto).
   - Suma real: `120.000 + 617.500 + 855.000 + 855.000 + 500.000 = $2.947.500` neto (1:1 con `ITS-GSP-2611-00061-001`, `id_its = 28`).
2. **`tedp_reporte_avance` (`id_proyecto = 118`):**
   - Válidos: `162` (Día 1 `2026-11-23`, `6.5 hrs`, `VALIDADO_ANALISTA`, descuento 3 hrs por falla mecánica), `181` (Día 2 `2026-11-24`, `9.0 hrs`, `VALIDADO_ANALISTA`), `194` (Día 3 `2026-11-25`, `9.0 hrs`, `VALIDADO_ANALISTA`, término anticipado).
   - Espurios: `195` (Día 4 `2026-11-25`, inicio manual PMO a las `11:43:52` cerrado por tope 12h el `2026-11-28`), `239` (Día 5 `2026-11-26`), `240` (Día 6 `2026-11-27`) y `241` (`2026-11-23` eq `85`) generados automáticamente por `ejecutarRolloverJornadasGlobal` el `2026-11-28 18:16:11`.
3. **Barrido Transversal (`PROD` y `DEV`):**
   - `EDP-118-01` fue el único EDP manual en Producción con este descuadre (`0` casos en `DEV`).

---

## 4. Causa Raíz de Arquitectura (`ModalCaratulaEDP.vue` + `estadoPagoController.js`)
En `ModalCaratulaEDP.vue` (`calcularSubtotalLinea`), las líneas con unidad de hora directa (`unidad = 'Horas'`) caían en el mismo bloque `else if` de piso diario/mensual (`Horas Diarias Minimas` / `Horas Mes Minimas`). Como las líneas manuales no tenían `linea.horas_aplicadas` ni `linea.id_equipo`, el cálculo caía en `resumen_financiero.horas_facturables_totales` (`24.5 hrs`), multiplicando `24.5 × $95.000 = $2.327.500` en las 3 filas al guardar ajustes. Además, `estadoPagoController.js` (`guardarAjustesTesoreria`) persistía el `monto_subtotal` recibido del frontend sin recalcular `cantidad × precio_unitario` para unidades de hora directa.

---

## 5. Solución Estructural Aplicada (`REQ-1214` / `SPEC-038 §12 INV-EDP-22` / `v2.0.17`)
1. **Frontend (`ModalCaratulaEDP.vue`):** Separación explícita en `calcularSubtotalLinea`: si `unidad` incluye `'HORA'` y **no** incluye `'MINIMA'`/`'MÍNIMA'`/`'DIARIA'`/`'MES'`, retorna deterministamente `Math.round(valUnit * cant)` sin heredar `horas_facturables_totales`.
2. **Backend (`estadoPagoController.js`):** En `guardarAjustesTesoreria`, para líneas con unidad de hora directa (`cant > 0 && valU > 0`), recalcula `Math.round(cant * valU)` antes de insertar en `tedp_estado_pago_detalle`.
3. **Datafix Atómico en `sch_leangsp_prod` (con respaldo `bak_caso20261203_*`):**
   - Corregidos subtotales de `id_edp_detalle IN (124, 125, 126)` (`617500`, `855000`, `855000`).
   - Actualizado `id_edp = 57`: `monto_subtotal_base = 2947500`, `monto_neto = 2947500`, `monto_iva = 560025`, `monto_total = 3507525`, `id_doc_pdf_edp = NULL`.
   - Anulados (`estado_reporte = 'ANULADO'`) los 4 reports espurios `195`, `239`, `240`, `241`.
