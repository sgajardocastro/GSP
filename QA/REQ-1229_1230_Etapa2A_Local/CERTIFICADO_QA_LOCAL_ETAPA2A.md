# Certificado QA Independiente (Cero Confianza) — Etapa 2A Local (`v2.0.26`)

- **Requerimientos Certificados:** `REQ-1229` (`2A.1` — Roundtrip Idempotente CRM + `_uid` Estable) y `REQ-1230` (`2A.2` — Vínculo Relacional `uid_linea_comercial` <-> Patente: Multimáquina `I15` y Relevo `I14`)
- **Rama Auditada:** `feature/etapa2a-vinculo-cotizador`
- **Versión Preparada:** `v2.0.26` (`ejecucion/frontend/package.json` y `ejecucion/backend_remoto/package.json`)
- **Alcance de Ejecución:** **LOCAL-ONLY (Cero conexiones SSH/PostgreSQL remotas)**. Ambiente DEV remoto permanece intacto en `v2.0.25`.
- **Fecha de Auditoría:** `2026-12-09T01:13:23.247Z`
- **Veredicto Global:** **APROBADO LOCALMENTE (`ALL CHECKS PASSED`)**

---

## 1. Evidencia de Sintaxis (`node -c`) y Dependencias Circulares

Todos los archivos intervenidos en backend y el script de despliegue compilaron sin errores de sintaxis (`exit code 0`):

| Archivo | Resultado |
| :--- | :--- |
| `ejecucion/backend_remoto/src/models/proyectoModel.js` | `PASS` |
| `ejecucion/backend_remoto/src/controllers/asignacionRecursosController.js` | `PASS` |
| `ejecucion/backend_remoto/src/services/clasificadorLineasComercialesService.js` | `PASS` |
| `ejecucion/backend_remoto/src/controllers/reportDiarioController.js` | `PASS` |
| `ejecucion/backend_remoto/src/services/reportDiarioPdfService.js` | `PASS` |
| `ejecucion/backend_remoto/src/controllers/controlVivoController.js` | `PASS` |
| `ejecucion/backend_remoto/src/controllers/itsController.js` | `PASS` |
| `ejecucion/backend_remoto/src/services/motorValorizacionService.js` | `PASS` |
| `ejecucion/backend_remoto/src/controllers/estadoPagoController.js` | `PASS` |
| `scripts/deploy_etapa2a_v2026_dev.cjs` | `PASS` |

**Verificación Bidireccional de `require` (Sin Dependencia Circular):**
- Orden A (`clasificadorLineasComercialesService` -> `motorValorizacionService`): **`PASS`** (con limpieza previa de `require.cache`).
- Orden B (`motorValorizacionService` -> `clasificadorLineasComercialesService`): **`PASS`** (con limpieza previa de `require.cache`).

---

## 2. Ejecución de Suites Oficiales del Proyecto

| Suite | Resultado | Salida Observada |
| :--- | :--- | :--- |
| `ejecucion/backend_remoto/src/utils/__tests__/clasificadorLineasComerciales.test.js` | `PASS` | `✅ clasificadorLineasComerciales.test.js: ALL ASSERTIONS PASSED` |
| `ejecucion/backend_remoto/src/utils/__tests__/etapa2aVinculoCotizador.test.js` | `PASS` | `✅ etapa2aVinculoCotizador.test.js: ALL ASSERTIONS PASSED` |

---

## 3. Cuadratura Matemática Independiente (Datos QA Propios)

Ejecutado mediante [`audit_etapa2a_local.cjs`](file:///d:/SGajardo/Google%20Drive/Antigravity/Grúas%20San%20Pablo/Propuesta%20Gestión%20Operación%20Grúas/QA/REQ-1229_1230_Etapa2A_Local/audit_etapa2a_local.cjs) con evidencia persistida en [`audit_output.json`](file:///d:/SGajardo/Google%20Drive/Antigravity/Grúas%20San%20Pablo/Propuesta%20Gestión%20Operación%20Grúas/QA/REQ-1229_1230_Etapa2A_Local/audit_output.json):

| Caso QA Independiente | Escenario Evaluado | Resultado Esperado vs. Observado | Estado |
| :--- | :--- | :--- | :--- |
| **2A.1 Roundtrip & `_mergeAsignacionesOperativas`** | `Valor Fijo Diario` (10d × `$50.000`), `Valor Fijo Mensual` (2m × `$1.500.000`), `Hora Efectiva` (12h × `$40.000`), `Horas Diarias Minimas` (4d × 9h × `$110.000`), `Horas Mes Minimas` (1m × 180h × `$85.000`), `TRASLADO RETORNO` (`$220.000`), `Valor Fijo` (qty `2` × `$75.000` -> cobro plano `$75.000` SPEC-128) + reordenamiento de 3 líneas en `_mergeAsignacionesOperativas` | Subtotales `$500.000`, `$3.000.000`, `$480.000`, `$3.960.000`, `$15.300.000`, `TRASLADO_RETORNO`, `$75.000`; merge conserva `_uid` y asignaciones de equipo/operador/rigger sin cruce | **`PASS`** |
| **2A.2 Caso I15 (Misma Familia, Orden Invertido en BD)** | 2 Grúas Telescópicas (`lin-100t` 9h min @ `$180.000/h`, trabajó 6h -> 9h; `lin-40t` 8h min @ `$90.000/h`, trabajó 10h -> 10h) con inserción invertida en `equiposRelacionales` (`502` antes que `501`) | `501` -> `$1.620.000` (9h), `502` -> `$900.000` (10h), Total Neto = **`$2.520.000`** (`19.0 hrs`), cero intercambio de tarifa/piso | **`PASS`** |
| **2A.2 Caso I15 Híbrido** | Grúa A (`9h` min @ `$100.000/h`) + Grúa B (`Valor Fijo` `$700.000`, trabajó `7.5h` con `unidad_cobro: 'VALOR_FIJO'`) | Grúa A = `$900.000` (`9.0 hrs`), Grúa B = `$700.000` (`0h` facturables), Total Neto = **`$1.600.000`**, `total_horas_facturables === 9.0`, `total_horas_operadas === 14.5` | **`PASS`** |
| **2A.2 Caso I14 Relevo + Anti-Robo** | 1) `lin-unica` (`$120.000/h`) servida por `701` (`REEMPLAZADO`, 18h) + `702` (`PROGRAMADO`, 9h); 2) OT de 2 líneas donde Línea 1 tiene `801` (9h) y Línea 2 no tiene equipo asignado (`0` reports) | 1) 1 línea consolidada de `27.0 hrs` = **`$3.240.000`** (`equipos_relevo_ids: [701, 702]`); 2) Línea 1 = `$1.080.000`, Línea 2 = `0 hrs / $0` (`equipo_asignado_id: null`, cero robo de patente) | **`PASS`** |
| **Resiliencia Pre-Migración** | Filas de `equiposRelacionales` sin `uid_linea_comercial` (`undefined` / `null`) en `resolverPrincipalYModalidadOT` y `conciliarEdpProyectoCanonica` | Fallback limpio sin excepciones (`HRS_DIA` / `VALOR_FIJO`, Total Neto = **`$1.850.000`**) | **`PASS`** |

**Nota técnica de caja blanca (Caso Híbrido):** En una OT mixta (`Horas Diarias Minimas` + `Valor Fijo`), el aislamiento de `total_horas_facturables === 9.0` en `conciliarEdpProyectoCanonica` asume que el report de la máquina a `Valor Fijo` porta `unidad_cobro: 'VALOR_FIJO'` y `horas_facturables: 0` (garantizado por `reportDiarioController.js` al consultar `resolverPrincipalYModalidadOT(..., equiposRel)`).

---

## 4. Inspección de Caja Blanca (Frontend, SQL Backend y Script de Despliegue)

1. **`ejecucion/frontend/src/views/CRM/GestorOportunidades.vue`:**
   - Verificados los 7 bloques Etapa 2A (`2A.1-A..D` y `2A.2-A..C`): `formatResumenCantidadLinea`, `calcularSubtotalLinea` (`HORA EFECTIVA`), `onUnidadChange` (`Hora Efectiva`), `cargarDatosCotizacion` (roundtrip idempotente + `generarUidLineaComercial` + preservación de `cantidad` en `Valor Fijo` y `TRASLADO RETORNO`), `esLineaAccesorioOCobroSinPatente` en `linesEquiposPrincipales`, match por `uid_linea_comercial` con `claimedLineRefs`, y envío de `id_rel_equipo`, `uid_linea_comercial`, `rol_nodo` en los 3 payloads (`guardarCambiosAsignacion`, `confirmarAsignacionOT`, `generarPDFOT`).
   - Preservado `esOtValorFijoReports` (`REQ-1228`) en líneas `2989-2998` y `17061-17085`.
2. **Backend SQL (`ejecucion/backend_remoto/src/`):**
   - **0** prefijos hardcodeados `sch_leangsp.` o `sch_leangsp_prod.` en sentencias SQL.
3. **`scripts/deploy_etapa2a_v2026_dev.cjs`:**
   - Verificado que el código ejecutable apunta exclusivamente a DEV: `PM2 ID 10`, `/var/www/html/lg-gsp-dev/` y esquema `sch_leangsp`, con **0** referencias ejecutables a `PM2 ID 13`, `lg-gsp-prod` o `sch_leangsp_prod` (únicamente mencionados en el comentario prohibitivo del encabezado).
4. **Compilación Frontend DEV (`ejecucion/frontend/dist_dev/index.html`):**
   - Presente y apuntando a `/lg-gsp-dev/assets/index-WaGlxiP-.js` y `/lg-gsp-dev/assets/index-P9Dj1Ihs.css` (ambos archivos existentes en `dist_dev/assets/`).
5. **Gobernanza:**
   - `RELEASE_LOG.md` (Versión `2.0.26`), `Gestión/tareas.md` (`REQ-1229` y `REQ-1230` marcados `[x]`), y `package.json` (`2.0.26` en frontend y backend) consistentes.

---

## 5. Artefactos Generados

- [`QA/REQ-1229_1230_Etapa2A_Local/audit_etapa2a_local.cjs`](file:///d:/SGajardo/Google%20Drive/Antigravity/Grúas%20San%20Pablo/Propuesta%20Gestión%20Operación%20Grúas/QA/REQ-1229_1230_Etapa2A_Local/audit_etapa2a_local.cjs)
- [`QA/REQ-1229_1230_Etapa2A_Local/audit_output.json`](file:///d:/SGajardo/Google%20Drive/Antigravity/Grúas%20San%20Pablo/Propuesta%20Gestión%20Operación%20Grúas/QA/REQ-1229_1230_Etapa2A_Local/audit_output.json)
- [`QA/REQ-1229_1230_Etapa2A_Local/CERTIFICADO_QA_LOCAL_ETAPA2A.md`](file:///d:/SGajardo/Google%20Drive/Antigravity/Grúas%20San%20Pablo/Propuesta%20Gestión%20Operación%20Grúas/QA/REQ-1229_1230_Etapa2A_Local/CERTIFICADO_QA_LOCAL_ETAPA2A.md)
