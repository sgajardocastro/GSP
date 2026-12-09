# Certificado QA Cero Confianza — `REQ-1228` (`v2.0.25` DEV ONLY)

**Requerimiento:** `REQ-1228` — Desacople Visual y Relacional E2E en Reports de Servicios a `Valor Fijo` (`SPEC-088 INV-10`)  
**Versión Auditada:** `v2.0.25` (DEV ONLY)  
**Ambiente:** `sch_leangsp` / `https://servidor.leanglobal.cl/lg-gsp-dev/`  
**Fecha Auditoría:** 2026-12-09T00:52:44Z  
**Script Reproducible:** [audit_req1228_dev.cjs](file:///d:/SGajardo/Google%20Drive/Antigravity/Grúas%20San%20Pablo/Propuesta%20Gestión%20Operación%20Grúas/QA/REQ-1228_Desacople_Reports_ValorFijo_DEV/audit_req1228_dev.cjs)  
**Evidencia Cruda JSON:** [audit_output.json](file:///d:/SGajardo/Google%20Drive/Antigravity/Grúas%20San%20Pablo/Propuesta%20Gestión%20Operación%20Grúas/QA/REQ-1228_Desacople_Reports_ValorFijo_DEV/audit_output.json)

---

## 1. Veredicto Ejecutivo Global

| Capa / Eslabón Verificado | Resultado | Detalle |
| :--- | :---: | :--- |
| **1. Tests Unitarios (`clasificadorLineasComerciales.test.js`)** | **PASA** | 100% aserciones aprobadas (exit code `0`). |
| **2. Hard Gate DEV (`tcfg_backlog`, `tcfg_releases`, Web HTTP 200)** | **PASA** | `REQ-1228 = Implementado`, `v2.0.25 = ["REQ-1228"]`, Web HTTP `200` (match exacto `dist_dev/index.html`). |
| **3. Casos Testigo BD & API (`OT 200`, `OT 224`, `#317`, `#315`, `#19`, `#259`, `#368`)** | **PASA** | Todos los testigos activos cumplen `VALOR_FIJO / 0 / 0 / 0` preservando `horas_operadas > 0`. |
| **4. Barrido Transversal Datafix `sch_leangsp` (`72` OTs `VALOR_FIJO`)** | **FALLA PARCIAL** | `58 / 64` reports activos no bloqueados cumplen; **6 reports rezagados** mantienen `unidad_cobro = 'HRS_DIA'` y `horas_minimas = 8`. |
| **5. Inmunidad RRHH (`OT 200` / `#317`)** | **PASA** | ITS `#46` y `liquidacion_personal_dia` preservan `horas_operadas = 1.7h`, `$25.000` operador y `$3.000` viático; cobro comercial `$600.000` con `total_horas_facturables = 0`. |
| **6. Salida PDF Report Diario & EDP (`OT 200`, `#317`, `#19`, `#259`, `#368`)** | **PASA** | 0 ocurrencias de `"Total Facturable"` / `"Para Estado Pago"` / `"Desglose Horas"`; renderiza `"Horas Operadas"`, `"Respaldo Técnico"` y `"VALOR FIJO / SUMA ALZADA"`. |
| **7. No Regresión Etapa 1 OTs Mixtas (`214`, `186`, `132`, `35`)** | **PASA** | Motor, API EDP, ITS y HTML Report preservan horas facturables, montos y rótulos horarios/mensuales intactos. |

> **VEREDICTO GLOBAL CERO CONFIANZA: `OBSERVADO (NO APTO PARA CIERRE FINAL HASTA COMPLETAR DATAFIX DE 6 FILAS)`**  
> La lógica de código (controladores, motor de valorización, PDFs, inmunidad RRHH, casos testigo principales y regresión Etapa 1) opera **100% conforme** a `SPEC-088 INV-10`. Sin embargo, la auditoría de caja blanca transversal sobre todas las OTs `VALOR_FIJO` de `sch_leangsp` detectó **6 reports activos no bloqueados por EDP `FACTURADO_CONFORME`** (`#22`, `#24`, `#35`, `#46`, `#87`, `#103`) que no fueron saneados por el datafix `REQ-1228`.

---

## 2. Verificación de Tests Unitarios y Hard Gate DEV

1. **Suite Unitaria:**  
   Ejecución directa `node ejecucion/backend_remoto/src/utils/__tests__/clasificadorLineasComerciales.test.js`:
   - Salida: `✅ clasificadorLineasComerciales.test.js: ALL ASSERTIONS PASSED` (exit code `0`).
2. **Hard Gate PostgreSQL (`sch_leangsp`) y Portal Web DEV:**
   - `tcfg_backlog`: `id = 3425`, `codigo_req = 'REQ-1228'`, `estado = 'Implementado'`, `fecha_implementacion = 2026-12-08`.
   - `tcfg_releases`: `id_release = 2172`, `version = '2.0.25'`, `requerimientos_asociados = ["REQ-1228"]`.
   - `GET https://servidor.leanglobal.cl/lg-gsp-dev/`: `HTTP 200`, coincide byte-a-byte con `ejecucion/frontend/dist_dev/index.html`.

---

## 3. Auditoría Caja Blanca BD & API sobre OTs `VALOR_FIJO`

### 3.1 Casos Testigo Específicos (`#317`, `#315`, `#19`, `#259`, `#368`, `OT 200`, `OT 224`)

| Report / OT | OT | Cliente / Obra | Estado Report / EDP | `unidad_cobro` | `horas_minimas` | `horas_operadas` | `horas_facturables` | `horas_sobretiempo` | Veredicto |
| :--- | :--- | :--- | :--- | :--- | :---: | :---: | :---: | :---: | :---: |
| **`#317`** (`OT 200`) | `GSP-2612-00113` | PLANTA FINNING | `VALIDADO_ANALISTA` / `EN_CONTABILIDAD` | `VALOR_FIJO` | `0.00` | **`1.70`** | `0.00` | `0.00` | **PASA** |
| **`#315`** (`OT 200`) | `GSP-2612-00113` | PLANTA FINNING | **`ANULADO`** / `EN_CONTABILIDAD` | `VALOR_FIJO` | `0.00` | `10.20` | `1.00` | `0.00` | **EXPLICADO (ANULADO)** |
| **`#19`** (`OT 28`) | `INT-2611-001` | Sucursal TEMUCO | `CERRADO_POR_DEFECTO` / Sin EDP | `VALOR_FIJO` | `0.00` | **`9.00`** | `0.00` | `0.00` | **PASA** |
| **`#259`** (`OT 168`) | `GSP-2611-00093` | ALUMINIO 2000 | `VALIDADO_ANALISTA` / `EN_CONTABILIDAD` | `VALOR_FIJO` | `0.00` | **`1.10`** | `0.00` | `0.00` | **PASA** |
| **`#368`** (`OT 231`) | `LDS-2612-00006` | OBRA RUTA 5 KM 1042 | `VALIDADO_ANALISTA` / Sin EDP | `VALOR_FIJO` | `0.00` | **`1.00`** | `0.00` | `0.00` | **PASA** |
| **`OT 224`** (sin reports) | `GSP-2612-00130` | PLANTA SURLAT PITRUFQUEN (Catamutún) | Sin reports / Sin EDP | `VALOR_FIJO` (SSOT) | `0` (API contexto) | — | `0` (API EDP) | — | **PASA** |

- **Nota Report `#315` (`OT 200`):** Su estado en `tedp_reporte_avance` es `ANULADO` (`dia_correlativo = NULL`), por lo que quedó excluido correctamente del datafix de activos y es ignorado por `motorValorizacionService` y `edpPdfService`.
- **Verificación API en vivo (`OT 200` y `OT 224`):**
  - `GET /lg-gsp-dev/api/operaciones/report/contexto/200`: `HTTP 200`, `horas_minimas = 0`.
  - `GET /lg-gsp-dev/api/operaciones/report/proyecto/200`: `HTTP 200`, report `#317` expone `unidad_cobro = 'VALOR_FIJO'`, `horas_minimas = 0`, `horas_operadas = 1.7`, `horas_facturables = 0`, `horas_sobretiempo = 0`.
  - `GET /lg-gsp-dev/api/operaciones/edp/proyecto/200/resumen`: `HTTP 200`, `modalidad = 'VALOR_FIJO'`, `total_horas_facturables = 0`, `total_neto = 600000`.
  - `GET /lg-gsp-dev/api/operaciones/report/contexto/224` & `.../edp/proyecto/224/resumen`: `HTTP 200`, `horas_minimas = 0`, `modalidad = 'VALOR_FIJO'`, `total_horas_facturables = 0`.

### 3.2 Hallazgo Crítico del Barrido Transversal en `sch_leangsp` (6 Reports Rezagados)

De las **72 OTs** clasificadas como `VALOR_FIJO` en `sch_leangsp`, se auditaron los **64 reports activos no internos y no bloqueados por EDP `FACTURADO_CONFORME`** (excluyendo `OT 31` `#73/#74`, `OT 90` `#120` y `OT 117` `#157`, que sí están bloqueadas por `FACTURADO_CONFORME`):
- **58 reports** cumplen 100% (`unidad_cobro = 'VALOR_FIJO'`, `horas_minimas = 0`, `horas_facturables = 0`, `horas_sobretiempo = 0`).
- **6 reports** incumplen Eslabón 3 (`SPEC-088 INV-10`):

| `id_reporte_avance` | `id_proyecto` | Código OT | Estado Report | Estado EDP OT | `unidad_cobro` | `horas_minimas` | `horas_operadas` | `horas_facturables` | `horas_sobretiempo` | Causa Probable Omisión Datafix |
| :---: | :---: | :--- | :--- | :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| **`24`** | `32` | `GSP-2611-00003` | `VALIDADO_ANALISTA` | `CERRADO_INTERNO` | `HRS_DIA` | `8.00` | `1.70` | `0.00` | `0.00` | Tenía `horas_facturables = 0` (datafix filtró `> 0`) |
| **`103`** | `103` | `GSP-2611-00051` | `VALIDADO_ANALISTA` | `EN_CONTABILIDAD` | `HRS_DIA` | `8.00` | `1.00` | `0.00` | `0.00` | Tenía `horas_facturables = 0` (datafix filtró `> 0`) |
| **`22`** | `43` | `INT-2611-00004` | `VALIDADO_ANALISTA` | Sin EDP | `HRS_DIA` | `8.00` | `0.00` | `8.00` | `0.00` | Omitido por filtro de datafix (`INT-` / legado) |
| **`35`** | `48` | `RYL-2611-00001` | `PENDIENTE_VALIDACION` | Sin EDP | `HRS_DIA` | `8.00` | `9.00` | `9.00` | `1.00` | Estado `PENDIENTE_VALIDACION` (mientras `#214..#365` de `OT 48` sí migraron) |
| **`46`** | `62` | `GSP-2611-00020` | `VALIDADO_ANALISTA` | `EN_CONTABILIDAD` | `HRS_DIA` | `8.00` | `10.00` | `8.00` | `0.00` | Omitido pese a EDP en `EN_CONTABILIDAD` |
| **`87`** | `62` | `GSP-2611-00020` | `REGULARIZADO_MANUAL` | `EN_CONTABILIDAD` | `HRS_DIA` | `8.00` | `8.00` | `8.00` | `0.00` | Omitido (`REGULARIZADO_MANUAL` + `EN_CONTABILIDAD`) |

> **Nota de Mitigación Parcial:** En `OT 62`, `GET /lg-gsp-dev/api/operaciones/edp/proyecto/62/resumen` sí retorna `modalidad = 'VALOR_FIJO'`, `total_horas_facturables = 0`, `total_horas_operadas = 18` y `total_neto = $650.000` gracias al blindaje de `motorValorizacionService.js`. Sin embargo, la tabla `tedp_reporte_avance` (Eslabón 3) y la columna `FACTURABLES` de `GestorOportunidades.vue` Sub-tab 6 (que depende de `unidad_cobro`) siguen inconsistentes en estas 6 filas.

---

## 4. Verificación de Inmunidad RRHH y Cuadratura Matemática (`OT 200` / `#317`)

| Dimensión | Fuente Verificada | Esperado (`SPEC-088 INV-10`) | Obtenido | Veredicto |
| :--- | :--- | :---: | :---: | :---: |
| **Cobro Comercial EDP** | `calcularLiquidacionProyecto(200, { idEdp: 61 })` & `GET /edp/proyecto/200/resumen` | `$600.000` neto / `0` hrs facturables | `$600.000` neto / `0` hrs facturables / `1.7` hrs operadas | **PASA** |
| **Cabecera ITS `#46`** | `GET /lg-gsp-dev/api/operaciones/its/200` | `es_valor_fijo = true`, `$600.000` ingresos | `es_valor_fijo = true`, `$600.000` ingresos, `$28.000` costos | **PASA** |
| **Costo Operador RRHH** | `costos.costo_hora_operador` (ITS `#46`) & `liquidacion_personal_dia` (`#317`) | Costo operador preservado | `NICOLÁS CEBALLOS`: `5 hrs × $5.000 = $25.000` (`validado_rrhh = true`) | **PASA** |
| **Viático Alimentación** | `costos.alimentacion` (ITS `#46`) & `liquidacion_personal_dia` (`#317`) | Viático preservado | `$3.000` (`ALIMENTACION OPERADOR`) | **PASA** |
| **Motor Tarifa Diaria 1.7h** | `tarifasOperadorService.calcularLiquidacionHorasDia` (`1.7h` @ `$5.000`) | Preserva `1.7h` operadas | `horas_totales_pagar = 1.7`, `$8.500` sugerido base | **PASA** |

---

## 5. Verificación PDF Report Diario y PDF EDP (`reportDiarioPdfService.js` & `edpPdfService.js`)

1. **Report Diario (`buildReportDiarioHtml` sobre filas reales de BD):**
   - `#317` (`OT 200`): `1.7 hrs` presente, `"Horas Operadas"` = `true`, `"Respaldo Técnico"` = `true`, `"Total Facturable"` = `0`, `"Para Estado Pago"` = `0`.
   - `#19` (`OT 28`): `9.0 hrs` presente, `"Horas Operadas"` = `true`, `"Respaldo Técnico"` = `true`, `"Total Facturable"` = `0`, `"Para Estado Pago"` = `0`.
   - `#259` (`OT 168`): `1.1 hrs` presente, `"Horas Operadas"` = `true`, `"Respaldo Técnico"` = `true`, `"Total Facturable"` = `0`, `"Para Estado Pago"` = `0`.
   - `#368` (`OT 231`): `1.0 hrs` presente, `"Horas Operadas"` = `true`, `"Respaldo Técnico"` = `true`, `"Total Facturable"` = `0`, `"Para Estado Pago"` = `0`.
   - Endpoint en vivo `GET /lg-gsp-dev/api/operaciones/report/317/pdf?excluir_anexos=true`: `HTTP 200`, `application/pdf`, `%PDF-`, `39.529 bytes`.
2. **EDP `OT 200` (`buildEdpHtml`):**
   - Contiene **`VALOR FIJO / SUMA ALZADA`** = `true`.
   - Ocurrencias de **`Desglose Horas`** = `0`.
   - Endpoint en vivo `GET /lg-gsp-dev/api/operaciones/edp/proyecto/200/pdf?excluir_anexos=true`: `HTTP 200`, `application/pdf`, `%PDF-`, `80.612 bytes`.

---

## 6. No Regresión OTs Mixtas Etapa 1 (`214`, `186`, `132`, `35`)

| OT | Código | Modalidad SSOT | `hrs_fact` Motor | `hrs_fact` API | `total_neto` Motor | `total_neto` API | Report HTML (`Total Facturable` / `Para Estado Pago`) | Veredicto |
| :---: | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **`214`** | `GSP-2612-00124` | `HRS_DIA` | `9` | `9` | `$1.180.000` | `$1.180.000` | Presentes (`#357`) | **PASA** |
| **`186`** | `GSP-2612-00105` | `HRS_DIA` | `17.5` | `17.5` | `$9.852.500` | `$9.852.500` | Presentes (`#302`) | **PASA** |
| **`132`** | `GSP-2611-00070` | `HRS_DIA` | `9` | `9` | `$2.150.000` | `$2.150.000` | Presentes (`#247`) | **PASA** |
| **`35`** | `GSP-2611-00006` | `HRS_MES` | `185` | `185` | `$16.770.000` | `$16.770.000` | Presentes (`#15`) | **PASA** |

---

## 7. Acción Requerida para Cierre 100%

Ampliar el datafix DEV en `sch_leangsp` sobre `tedp_reporte_avance` para cubrir los **6 reports activos no bloqueados por `FACTURADO_CONFORME`** (`id_reporte_avance IN (22, 24, 35, 46, 87, 103)`) fijando `unidad_cobro = 'VALOR_FIJO'`, `horas_minimas = 0`, `horas_facturables = 0`, `horas_sobretiempo = 0` (preservando `horas_operadas` intacto e invalidando `id_doc_pdf`), y re-ejecutar `audit_req1228_dev.cjs` esperando `OVERALL_PASS: true`.
