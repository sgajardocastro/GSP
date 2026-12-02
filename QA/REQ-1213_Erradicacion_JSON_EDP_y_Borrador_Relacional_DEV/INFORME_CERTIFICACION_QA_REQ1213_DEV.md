# Informe de Certificación QA E2E Independiente (WP-4) — REQ-1213 (`SPEC-038 §11 INV-EDP-21`)

- **Fecha de Ejecución:** 2026-12-02 (Ronda 1: 21:45 UTC | Ronda 2 Post-Fix: 21:50 UTC)
- **Ambiente Auditado:** DEV (`https://servidor.leanglobal.cl/lg-gsp-dev/` | API: `https://servidor.leanglobal.cl/lg-gsp-dev/api` | PM2 ID `10` | BD: `sch_leangsp`)
- **Versión Desplegada:** Frontend `v2.0.16` (`assets/index-DiQOqrfB.js`, HTTP `200 OK`)
- **Alcance:** Verificación empírica Cero Confianza de los 6 casos `TC-01..TC-06` (`SPEC-038 §11.3 WP-4`), verificación de bundle `v2.0.16` y endpoint `PUT /:id_edp/config-dossier`.
- **Veredicto Final:** **APTO** *(tras corrección validada en Ronda 2)*

---

## 1. Resumen Ejecutivo de Rondas de Certificación

1. **Ronda 1 (`21:45 UTC` — Veredicto inicial `NO APTO`):**
   - `TC-02`, `TC-04`, `TC-05` (con `dias_respaldados_override: 2`), `TC-06`, bundle `v2.0.16` y `PUT /:id_edp/config-dossier` aprobaron `100%`.
   - `TC-01`, `TC-03` y `PUT /:id_edp/fechas` fallaron con **`HTTP 500`** (`PostgreSQL 22P02: la sintaxis de entrada no es válida para tipo integer: «NaN»`) al omitir `dias_respaldados_override` (`undefined`), además de dejar escrituras parciales en `guardarAjustesTesoreria` por falta de transacción `BEGIN ... COMMIT`.
2. **Ronda 2 (`21:50 UTC` — Post-Fix en `estadoPagoController.js` y PM2 ID `10` reiniciado — Veredicto final `APTO`):**
   - Se re-ejecutaron `TC-01`, `TC-03` y `PUT /:id_edp/fechas` **omitiendo `dias_respaldados_override` del payload**.
   - Todos respondieron **`HTTP 200`** con persistencia relacional `1:1` verificada en `sch_leangsp`, `GET /resumen`, `GET /pdf` (`pdftotext`) y limpieza final verificada.

---

## 2. Verificación de Entorno DEV y Erradicación Estática

| Verificación | Método / Evidencia | Resultado |
| :--- | :--- | :---: |
| Frontend DEV URL & Bundle | `GET https://servidor.leanglobal.cl/lg-gsp-dev/` $\to$ `HTTP/1.1 200 OK`; `assets/index-DiQOqrfB.js` contiene `"2.0.16"` | **PASA** |
| Cero `edp_ajustes_v1` en BD `sch_leangsp` | `SELECT COUNT(*)::int AS cnt FROM sch_leangsp.tpry_proyecto WHERE json_field ? 'edp_ajustes_v1'` $\to$ `0` (antes, durante y después de ambas rondas) | **PASA** |
| Erradicación en código backend/frontend | `0` referencias a `idProyectoNum`, `0` referencias a `updated_at` en `estadoPagoController.js`, `0` lecturas activas a `edp_ajustes_v1` en `.js`/`.vue` (solo limpieza `- 'edp_ajustes_v1'` y desestructuración de descarte) | **PASA** |

---

## 3. Matriz Consolidada `TC-01..TC-06` (Estado Final Post-Fix)

| Caso | Descripción | Ronda | Evidencia HTTP / SQL / PDF Observada | Estado |
| :--- | :--- | :---: | :--- | :---: |
| **`TC-01`** | Cero JSON en BD y auto-materialización `BORRADOR` con `id_edp = null` (omitiendo `dias_respaldados_override`) | Ronda 2 | `SELECT COUNT(*) ... WHERE json_field ? 'edp_ajustes_v1'` = **`0`**. `POST /api/operaciones/edp/ajustes-tesoreria` (`id_proyecto: 91`, `id_edp: null`, sin `dias_respaldados_override`) $\to$ **`HTTP 200`**, creó `id_edp = 59` (`EDP-091-01`, `estado_edp = 'BORRADOR'`, `snapshot_conciliacion_json IS NULL`, `edicion_manual_lineas = false`), `tpry_proyecto.json_field ? 'edp_ajustes_v1' = false`, `COUNT(*) = 0`. | **PASA** |
| **`TC-02`** | Emisión de corte sin rollback `idProyectoNum` | Ronda 1 & 2 | `POST /api/operaciones/edp/emitir-corte` (`id_proyecto: 34`, `reportes_ids: [5, 14]`, `PARCIAL_AVANCE`, `DE_COBRO`) $\to$ **`HTTP 201`** (Ronda 1: `id_edp = 57`; Ronda 2: `id_edp = 60`), persistiendo `BORRADOR`, `snapshot_conciliacion_json IS NULL` y exactamente los `2` reportes `[5, 14]` en `tedp_estado_pago_reporte` y `tedp_reporte_avance`. | **PASA** |
| **`TC-03`** | Edición manual `'TRASLADOS — CAMIONETA'` / `'TRASLADO DE CANASTILLO'` (`$120.000`) y paridad `1:1` (omitiendo `dias_respaldados_override`) | Ronda 2 | `POST /api/operaciones/edp/ajustes-tesoreria` (`id_edp: 60`, sin `dias_respaldados_override`) $\to$ **`HTTP 200`**, `edicion_manual_lineas = true`, `monto_neto = 630000.00`, `snapshot_conciliacion_json IS NULL`. Paridad `1:1` confirmada en:<br>1) `tedp_estado_pago_detalle`: `'TRASLADOS — CAMIONETA'` / `'TRASLADO DE CANASTILLO'` (`$120.000`).<br>2) `GET /api/operaciones/report/edp/resumen/34?id_edp=60` (`HTTP 200`, `edicion_manual_lineas = true`, tanto `lineas_cotizadas` como `detalles_pdf` muestran `'TRASLADOS — CAMIONETA'` / `'TRASLADO DE CANASTILLO'`).<br>3) `GET /api/operaciones/edp/60/pdf` (`HTTP 200`, `106.874` bytes; `pdftotext` confirma `'TRASLADOS — CAMIONETA'`, `'TRASLADO DE CANASTILLO'` y `'120.000'`). | **PASA** |
| **`TC-04`** | Restaurar desde cotización (`DELETE /:id_edp/edicion-manual`) | Ronda 1 | `DELETE /api/operaciones/edp/57/edicion-manual?id_user=65` $\to$ **`HTTP 200`**. En BD `edicion_manual_lineas = false`, `snapshot_conciliacion_json IS NULL`, `monto_neto = 670000.00`, y `tedp_estado_pago_detalle` + `GET /resumen/34?id_edp=57` volvieron a reflejar las líneas vigentes de la cotización (`GRUA HORQUILLA` `$510.000` + `TRASLADOS — GRUA HORQUILLA` `$160.000`). | **PASA** |
| **`TC-05`** | Selección de jornadas, `dias_respaldados_override`, observaciones, `config-dossier` y PDF | Ronda 1 & 2 | • `PUT /api/operaciones/edp/57/jornadas` (`[5, 14, 31]`) $\to$ **`HTTP 200`** (`[5, 14, 31]` en BD).<br>• `PUT /api/operaciones/edp/57/fechas` (`dias_respaldados_override: 2`) $\to$ **`HTTP 200`**; además en Ronda 2 `PUT /api/operaciones/edp/60/fechas` **omitiendo** `dias_respaldados_override` $\to$ **`HTTP 200`** (`dias_respaldados_override: null`).<br>• `PUT /api/operaciones/edp/57/observaciones` (multi-línea) $\to$ **`HTTP 200`**.<br>• `PUT /api/operaciones/edp/57/config-dossier` (`incluir_anexos_dossier: false`) $\to$ **`HTTP 200`** (sin error SQL `updated_at`).<br>• `GET /api/operaciones/edp/57/pdf` $\to$ **`HTTP 200`**, `pdftotext` Página 1 confirmó `2 DÍAS`, `03/11/2026` al `05/11/2026`, recuadro `OBSERVACIONES DEL ESTADO DE PAGO` y ambas líneas de observación. | **PASA** |
| **`TC-06`** | Validación FES Hito 1 (`POST /firmar-paso` `paso = 1`) | Ronda 1 | `POST /api/operaciones/edp/firmar-paso` con token y PIN FES de Yiara Mendoza (`id_user = 65`) $\to$ **`HTTP 200`**. En BD: `estado_edp = 'EN_CONTABILIDAD'`, `paso_actual = 2`, `id_user_firma_1 = 65`, `codigo_fes_1 = 'FES-EDP-P1-57-65-MX6NNEGU'`, preservando intacta la columna `observaciones`. | **PASA** |

---

## 4. Limpieza en Ambiente DEV (`sch_leangsp`)

- Todos los EDPs de prueba generados en Ronda 1 y Ronda 2 (`id_edp = 56, 57, 58, 59, 60` sobre proyectos `34` y `91`) fueron eliminados ordenadamente y sus reportes (`tedp_reporte_avance.id_edp`) restaurados a `NULL`.
- Verificación final en `sch_leangsp`:
  - `SELECT COUNT(*) FROM sch_leangsp.tpry_proyecto WHERE json_field ? 'edp_ajustes_v1'` = **`0`**.
  - `SELECT id_edp FROM sch_leangsp.tedp_estado_pago WHERE id_proyecto IN (34, 91)` = **`0` filas**.
