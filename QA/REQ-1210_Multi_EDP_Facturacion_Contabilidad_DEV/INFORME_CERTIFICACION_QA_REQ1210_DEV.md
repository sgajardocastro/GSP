# Informe de Certificación QA End-to-End (Cero Confianza) — REQ-1210 / REQ-1211 (P0-2): Multi-EDP y Multi-Factura DTE en Perspectiva Contabilidad (DEV)

- **Fecha de Ejecución:** 2026-12-02
- **Ambiente Certificado:** DEV (`https://servidor.leanglobal.cl/lg-gsp-dev/` | API: `https://servidor.leanglobal.cl/lg-gsp-dev/api` | BD: `sch_leangsp`)
- **Especificaciones de Referencia:**
  - `.agents/specs/38_liquidacion_edp_y_facturacion_spec.md` (§9 `INV-EDP-19`)
  - `.agents/specs/105_reportes_contabilidad_horas_combustible_y_bodega_spec.md` (§8)
- **Rol Ejecutor:** `qa-business-specialist` (Subagente independiente — Cero Confianza)
- **Veredicto Final:** **APROBADO**

---

## 1. Evidencia de Caja Blanca en Base de Datos (`sch_leangsp`)

Se ejecutaron consultas SQL de solo lectura sobre PostgreSQL DEV (`servidor.leanglobal.cl`, esquema `sch_leangsp`):

### 1.1. Caso Testigo Metco `OT #36` (`GSP-2611-00007`, `id_proyecto_estado = 5`)
- **`tedp_estado_pago` (4 filas totales, 3 `DE_COBRO` activos + 1 `ANULADO`):**
  - `id_edp = 2` (`EDP-036-01`, `PARCIAL_AVANCE`, `DE_COBRO`, `FACTURADO_CONFORME`, `2026-11-04`..`2026-11-11`): `monto_neto = $2.043.000`, `folio_factura_erp = '9911901'`.
  - `id_edp = 3` (`EDP-036-02`, `CIERRE_MENSUAL`, `DE_COBRO`, `BORRADOR`, `2026-11-12`..`2026-11-17`): `monto_neto = $8.597.000`, `folio_factura_erp = NULL`.
  - `id_edp = 4` (`EDP-036-03`, `PARCIAL_AVANCE`, `DE_COBRO`, `ANULADO`, `2026-11-18`..`2026-11-20`): `monto_neto = $1.506.500` (excluido por `ANULADO`).
  - `id_edp = 5` (`EDP-036-03`, `PARCIAL_AVANCE`, `DE_COBRO`, `BORRADOR`, `2026-11-18`..`2026-11-20`): `monto_neto = $1.606.500`, `folio_factura_erp = NULL`.
- **`tedp_factura_dte` (Backfill relacional verificado):**
  - `id_factura_dte = 17`, `id_proyecto = 36`, `id_edp = 2`, `folio_dte = '9911901'`, `tipo_dte = 33`, `monto_neto = $2.043.000`, `monto_iva = $388.170`, `monto_total = $2.431.170`, `formato_detectado = 'REGULARIZACION_ERP'`.
- **Auditoría transversal de folios ERP legacy sin fila en `tedp_factura_dte`:**
  - Resultado: **`0` registros huérfanos** en toda la tabla `tedp_estado_pago` de `sch_leangsp`.

### 1.2. Caso Control `OT #27` (`GSP-2611-1830-001`)
- **`tedp_estado_pago`:** Registra `10` filas: `3` `INFORMATIVO` (`EMITIDO_INFORMATIVO`: `EDP-027-01`, `EDP-027-03`, `EDP-027-06`), `1` `ANULADO` (`EDP-027-08` `id_edp = 17`) y `6` `DE_COBRO` activos (`id_edp IN (11, 13, 14, 16, 25, 29)`).

### 1.3. Caso Control `EDP #20` (`OT #108`)
- `id_edp = 20` (`EDP-108-01`) pertenece a `id_proyecto = 108` (`FACTURADO_CONFORME`, `$1.080.000`).

---

## 2. Verificación Real de API DEV y Cuadratura Matemática

Archivo de evidencia cruda: [evidencia_api.json](file:///d:/SGajardo/Google%20Drive/Antigravity/Gr%C3%BAas%20San%20Pablo/Propuesta%20Gesti%C3%B3n%20Operaci%C3%B3n%20Gr%C3%BAas/QA/REQ-1210_Multi_EDP_Facturacion_Contabilidad_DEV/evidencia_api.json)

### 2.1. `GET /api/operaciones/edp/perspectiva-contabilidad` (HTTP 200)

| Verificación | Esperado | Observado en API DEV | Estado |
|---|---|---|---|
| **OT #36 `estados_pago_lista`** | 3 EDPs `DE_COBRO` (`EDP-036-01`, `02`, `03`) | 3 EDPs (`id_edp`: `2`, `3`, `5`), `ANULADO` (`4`) excluido | **OK** |
| **OT #36 `monto_edp_neto`** | `$12.246.500` (`2.043.000 + 8.597.000 + 1.606.500`) | `12246500` | **OK** |
| **OT #36 `monto_facturado_neto`** | `$2.043.000` | `2043000` | **OK** |
| **OT #36 `saldo_pendiente_facturar`** | `$10.203.500` (`12.246.500 - 2.043.000`) | `10203500` | **OK** |
| **OT #36 `EDP-036-01` (`id_edp=2`)** | `monto_facturado_edp = 2.043.000`, `saldo = 0`, DTE `9911901` | `monto_facturado_edp: 2043000`, `saldo_pendiente_edp: 0`, `facturas_dte: [{ id_edp: 2, folio_dte: '9911901', monto_neto: 2043000 }]` | **OK** |
| **OT #27 `EMITIDO_INFORMATIVO` excluido** | 6 EDPs `DE_COBRO` activos, suma `$8.410.000` | `estados_pago_lista.length = 6`, `monto_edp_neto = 8410000` | **OK** |

### 2.2. Imputación Exacta de `factura_nro` por Report (`horas_personal.detalle_jornadas`)
Cruzando cada `id_reporte` de `data.horas_personal.detalle_jornadas` de `OT #36` (`18` líneas) contra `tedp_reporte_avance.id_edp` en `sch_leangsp`:
- `id_edp = 2` (`EDP-036-01`): **`9` líneas** → `factura_nro = '9911901'`
- `id_edp = 3` (`EDP-036-02`): **`5` líneas** → `factura_nro = ''`
- `id_edp = 5` (`EDP-036-03`): **`3` líneas** → `factura_nro = ''`
- `id_edp = NULL` (libre): **`1` línea** → `factura_nro = ''`
- *(Nota: `servicios_sabana.hoja_servicios` devolvió `0` filas para `OT #36` en el payload de `perspectiva-contabilidad`).*

### 2.3. Compuerta Fail-Closed en `POST /api/operaciones/edp/proyecto/36/soporte-documental`
1. **Envío de `factura` (`factura_numero: 'QA-TEST-999'`) sin `id_edp`** (existiendo 2 EDPs pendientes `EDP-036-02` y `EDP-036-03`):
   - Respuesta real: **HTTP `400`**
   - Body: `{ "success": false, "code": "EDP_DESTINO_REQUERIDO", "message": "Este servicio posee múltiples Estados de Pago activos. Debe seleccionar explícitamente a qué EDP se asocia la factura DTE." }` → **OK**
2. **Envío de `factura` con `id_edp = 20` (perteneciente a `OT #108`)**:
   - Respuesta real: **HTTP `400`**
   - Body: `{ "success": false, "code": "EDP_PROYECTO_MISMATCH", "message": "El Estado de Pago seleccionado no pertenece a esta Orden de Trabajo." }` → **OK**

### 2.4. `GET /api/operaciones/report/edp/resumen/36?id_edp=3` vs `?id_edp=5`
- `?id_edp=3` → HTTP `200`, `data.id_edp = 3`, `data.numero_edp = 'EDP-036-02'`, `data.edp_flujo_v1.monto_edp_neto = 8597000` → **OK**
- `?id_edp=5` → HTTP `200`, `data.id_edp = 5`, `data.numero_edp = 'EDP-036-03'`, `data.edp_flujo_v1.monto_edp_neto = 1606500` → **OK**

---

## 3. Verificación UI Real en Chromium (DEV)

Se ejecutó navegación real con Google Chrome (`puppeteer-core`) sobre `https://servidor.leanglobal.cl/lg-gsp-dev/torre` en Perspectiva Contabilidad filtrando `GSP-2611-00007` (`METTCO SPA`), con `0` errores de página (`pageerror`).

1. **Fila maestra `OT #36` con chips individuales por EDP y botón desplegable (`Desglosar 3 EDPs / 1 Facturas`):**
   - Evidencia: [01_fila_ot36_chips_edp.png](file:///d:/SGajardo/Google%20Drive/Antigravity/Gr%C3%BAas%20San%20Pablo/Propuesta%20Gesti%C3%B3n%20Operaci%C3%B3n%20Gr%C3%BAas/QA/REQ-1210_Multi_EDP_Facturacion_Contabilidad_DEV/01_fila_ot36_chips_edp.png)
   - Se observan los 3 chips (`EDP-036-01 ✓ #9911901`, `EDP-036-02 Borr.`, `EDP-036-03 Borr.`), saldo `$10.203.500`, facturado `$2.043.000` y los botones `Cargar Factura Laudus ($10.203.500) 2 EDP pend. de 3` y `Ver 1 DTE(s) / Desglose`.
2. **Sub-fila expandible de Cuenta Corriente Multi-EDP:**
   - Evidencia: [02_subfila_expandida_3_edps.png](file:///d:/SGajardo/Google%20Drive/Antigravity/Gr%C3%BAas%20San%20Pablo/Propuesta%20Gesti%C3%B3n%20Operaci%C3%B3n%20Gr%C3%BAas/QA/REQ-1210_Multi_EDP_Facturacion_Contabilidad_DEV/02_subfila_expandida_3_edps.png)
   - Muestra las 3 filas individuales (`EDP-036-01`, `EDP-036-02`, `EDP-036-03`), sus períodos, circuitos FES, montos (`Neto`, `Facturado`, `Saldo`), píldora `#9911901 ($2.043.000)` en `EDP-036-01` y acciones 1-clic (`PDF EDP`, `Carátula`, `+ Facturar EDP`).
3. **Modal DTE (`FACTURA ELECTRÓNICA DTE (SII)`) con selector obligatorio e historial:**
   - Evidencia: [03_modal_dte_selector_e_historial.png](file:///d:/SGajardo/Google%20Drive/Antigravity/Gr%C3%BAas%20San%20Pablo/Propuesta%20Gesti%C3%B3n%20Operaci%C3%B3n%20Gr%C3%BAas/QA/REQ-1210_Multi_EDP_Facturacion_Contabilidad_DEV/03_modal_dte_selector_e_historial.png)
   - El historial muestra `Folio #9911901` con la insignia `EDP-036-01`.
   - El selector `ESTADO DE PAGO (EDP) DESTINO *` inicia sin preselección (`-- Seleccione el Estado de Pago (EDP) a facturar * --`) con borde ámbar de atención y lista los 3 EDPs con su saldo pendiente.
4. **Carátula EDP abierta desde la sub-fila (`EDP-036-02`) con barra conmutadora de cortes:**
   - Evidencia: [04_caratula_edp_conmutador.png](file:///d:/SGajardo/Google%20Drive/Antigravity/Gr%C3%BAas%20San%20Pablo/Propuesta%20Gesti%C3%B3n%20Operaci%C3%B3n%20Gr%C3%BAas/QA/REQ-1210_Multi_EDP_Facturacion_Contabilidad_DEV/04_caratula_edp_conmutador.png)
   - Al hacer clic en `Carátula` en la fila de `EDP-036-02`, el frontend invocó `GET /api/operaciones/report/edp/resumen/36?id_edp=3&_id_empresa=0`.
   - La barra `CORTES EDP (3):` muestra las 3 píldoras conmutables (`EDP-036-01 · $2.043.000 · FACTURADO_CONFORME`, `EDP-036-02 · $8.597.000 · BORRADOR`, `EDP-036-03 · $1.606.500 · BORRADOR`) con `EDP-036-02` resaltado activo.

---

## 4. Veredicto

**APROBADO.** Todos los criterios de aceptación de `REQ-1210` / `REQ-1211` (`INV-EDP-19` en Spec 38 §9 y Spec 105 §8) fueron verificados empíricamente sobre DEV (`sch_leangsp`, API DEV y UI Chromium) sin datos ficticios ni alteración del estado del caso testigo `OT #36`.
