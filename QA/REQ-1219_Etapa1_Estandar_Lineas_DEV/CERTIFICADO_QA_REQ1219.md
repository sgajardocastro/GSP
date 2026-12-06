# Certificado QA Cero Confianza — REQ-1219 (Etapa 1: Clasificador Jerárquico SSOT de Líneas Comerciales SPEC-129)

- **Fecha de Certificación:** 2026-12-06T03:53:28Z
- **Ambiente Auditado:** **DEV ONLY** (`sch_leangsp` / `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Rol Ejecutor:** Subagente QA Independiente (`qa-business-specialist`, Protocolo Cero Confianza)
- **Estado Final:** **APROBADO EN DEV (PASS 100%)**
- **Script Reproducible:** [audit_req1219_dev.cjs](file:///d:/SGajardo/Google%20Drive/Antigravity/Gr%C3%BAas%20San%20Pablo/Propuesta%20Gesti%C3%B3n%20Operaci%C3%B3n%20Gr%C3%BAas/QA/REQ-1219_Etapa1_Estandar_Lineas_DEV/audit_req1219_dev.cjs)
- **Evidencia Cruda:** [audit_output.json](file:///d:/SGajardo/Google%20Drive/Antigravity/Gr%C3%BAas%20San%20Pablo/Propuesta%20Gesti%C3%B3n%20Operaci%C3%B3n%20Gr%C3%BAas/QA/REQ-1219_Etapa1_Estandar_Lineas_DEV/audit_output.json)

---

## 1. Pruebas Unitarias del Clasificador SSOT

Comando ejecutado:
```powershell
node ejecucion/backend_remoto/src/utils/__tests__/clasificadorLineasComerciales.test.js
```
Resultado observado (exit code `0`):
```text
✅ clasificadorLineasComerciales.test.js: ALL ASSERTIONS PASSED
```

---

## 2. Verificación de Hard Gate y Despliegue en DEV

| Verificación | Fuente | Resultado Observado | Estado |
| :--- | :--- | :--- | :--- |
| Web DEV HTTP 200 | `https://servidor.leanglobal.cl/lg-gsp-dev/` | HTTP `200` (`GSP - Operaciones`) | PASS |
| Backlog `REQ-1219` | `sch_leangsp.tcfg_backlog` (`id=3419`) | `estado = 'Implementado'`, `fecha_implementacion = 2026-12-06` | PASS |
| Release `2.0.20` | `sch_leangsp.tcfg_releases` (`id=2167`) | `version = '2.0.20'`, `requerimientos_asociados = ["REQ-1219"]`, `titulo = 'Etapa 1 Clasificador SSOT Lineas Comerciales (DEV)'` | PASS |

---

## 3. Auditoría de los 5 Casos Testigo Reales en DEV (`sch_leangsp` + API Viva)

Se inspeccionó el `json_field` real en `sch_leangsp.tpry_proyecto`, se ejecutó el clasificador SSOT (`clasificadorLineasComercialesService.js`) y se contrastó contra los endpoints vivos en DEV:
- `GET /lg-gsp-dev/api/operaciones/its/:id_proyecto`
- `GET /lg-gsp-dev/api/operaciones/report/contexto/:id_proyecto`

### 3.1 Resumen Consolidado por OT Testigo

| OT (ID) | Líneas (`rol_nodo` / `cod_unidad`) | `modalidad_cobro` | `es_valor_fijo` | `horas_minimas` | `valor_fijo_principal` | `valor_adicionales_fijos` | `lineas_adicionales_fijas` | API ITS (`status` / `modalidad` / `subtotal_base`) | API Contexto (`status` / `horas_minimas`) | Estado |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **GSP-2612-00124** (`214`) | 3: `RAIZ`/`HRS_DIA_MIN`, `TRASLADO`/`TRASLADO_IDA_VUELTA`, `PERSONAL`/`VALOR_FIJO` | `HRS_DIA` | `false` | `9` | `$0` | `$80.000` | 1 (`RIGGER CERTIFICADO`) | `200` / `POR_HORA` / `$1.180.000` | `200` / `9` | PASS |
| **GSP-2612-00105** (`186`) | 3: `RAIZ`/`HRS_DIA_MIN`, `TRASLADO`/`TRASLADO_IDA_VUELTA`, `PERSONAL`/`VALOR_FIJO` | `HRS_DIA` | `false` | `10` | `$0` | `$200.000` | 1 (`Servicio de Rigger Certificado`) | `200` / `POR_HORA` / `$12.802.500` | `200` / `10` | PASS |
| **GSP-2611-00070** (`132`) | 3: `RAIZ`/`HRS_DIA_MIN`, `TRASLADO`/`TRASLADO_IDA_VUELTA`, `PERSONAL`/`VALOR_FIJO` | `HRS_DIA` | `false` | `9` | `$0` | `$60.000` | 1 (`Servicio de Rigger Certificado`) | `200` / `POR_HORA` / `$2.150.000` | `200` / `9` | PASS |
| **GSP-2611-00006** (`35`) | 3 (orden invertido): `PERSONAL`/`VALOR_FIJO`, `RAIZ`/`HRS_MES_MIN`, `TRASLADO`/`TRASLADO_IDA_VUELTA` | `HRS_MES` | `false` | `0` diarias (`170` mes) | `$0` | `$1.200.000` | 1 (`Servicio de Rigger Certificado`) | `200` / `POR_HORA` / `$18.940.000` | `200` / `0` | PASS |
| **GSP-2612-00113** (`200`) | 1: `RAIZ`/`VALOR_FIJO` | `VALOR_FIJO` | `true` | `0` | `$600.000` | `$0` | 0 | `200` / `VALOR_FIJO` / `$600.000` | `200` / `0` | PASS |

### 3.2 Cuadratura Matemática (API ITS DEV vs SSOT)

1. **OT 214 (`GSP-2612-00124`):** `9h * $100.000 ($900.000) + Flete ($200.000) + Rigger Fijo ($80.000) = $1.180.000` (cuadra exacto con `subtotal_base = 1180000` y `venta_neta_proyectada = 1180000`).
2. **OT 186 (`GSP-2612-00105`):** `27.5h * $295.000 ($8.112.500) + Flete ($4.490.000) + Rigger Fijo ($200.000) = $12.802.500` (cuadra exacto con `subtotal_base = 12802500`; `venta_neta_proyectada` base 20h = `$10.590.000`).
3. **OT 132 (`GSP-2611-00070`):** `9h * $110.000 ($990.000) + Flete ($1.100.000) + Rigger Fijo ($60.000) = $2.150.000` (cuadra exacto con `subtotal_base = 2150000` y `venta_neta_proyectada = 2150000`).
4. **OT 35 (`GSP-2611-00006`):** `232h * $70.000 ($16.240.000) + Flete ($1.500.000) + Rigger Fijo ($1.200.000) = $18.940.000` (cuadra exacto con `subtotal_base = 18940000`; `venta_neta_proyectada` base 170h = `$14.600.000`). Nótese que pese a tener el Rigger (`Valor Fijo`) en índice 0, el clasificador identifica correctamente la Grúa en índice 1 como `RAIZ` (`HRS_MES_MIN`) y no contamina `es_valor_fijo`.
5. **OT 200 (`GSP-2612-00113`):** `Valor Fijo Principal ($600.000) + Flete ($0) + Adicionales ($0) = $600.000` (cuadra exacto con `subtotal_base = 600000` y `venta_neta_proyectada = 600000`).

---

## 4. Verificación de Casos Estructurales I4 e I9

- **Caso I4 (Orden Invertido: Rigger Fijo + Traslado Fijo + Grúa 8h Min):**
  - Clasificación por línea: `[PERSONAL/VALOR_FIJO, TRASLADO/TRASLADO_IDA_VUELTA, RAIZ/HRS_DIA_MIN]`.
  - `resolverPrincipalYModalidadOT`: `modalidadCobro = 'HRS_DIA'`, `esValorFijo = false`, `horasMinimas = 8`.
  - `resumirParametrosComercialesOT`: `esValorFijoPrincipal = false`, `valorHoraPrincipal = 110000`, `horasMinimasPrincipal = 8`, `valorFijoPrincipal = 0`, `valorAdicionalesFijos = 85000` (1 línea), `valorFlete = 320000`, `ventaNetaProyectada = 1285000`.
  - **Estado:** **PASS**.

- **Caso I9 (Caso Inverso: Grúa Valor Fijo + Personal por Hora):**
  - Clasificación por línea: `[RAIZ/VALOR_FIJO, PERSONAL/HORA_EFECTIVA]`.
  - `resolverPrincipalYModalidadOT`: `modalidadCobro = 'VALOR_FIJO'`, `esValorFijo = true`, `horasMinimas = 0`.
  - `resumirParametrosComercialesOT`: `esValorFijoPrincipal = true`, `valorHoraPrincipal = 0`, `horasMinimasPrincipal = 0`, `valorFijoPrincipal = 600000`, `valorAdicionalesFijos = 0` (el personal por hora no se suma a adicionales fijos), `valorFlete = 0`, `ventaNetaProyectada = 660000`.
  - **Estado:** **PASS**.

---

## 5. Conclusión de Certificación

Todos los controles obligatorios en **DEV (`sch_leangsp` / `lg-gsp-dev`)** superaron la auditoría Cero Confianza sin desviaciones:
1. Pruebas unitarias: **PASS**.
2. Hard Gate BD (`tcfg_backlog` REQ-1219 `Implementado`, `tcfg_releases` `2.0.20`) + Web DEV HTTP `200`: **PASS**.
3. 5 OTs testigo reales en PostgreSQL + API viva DEV (`/its/:id` y `/report/contexto/:id`) con cuadratura matemática exacta al peso: **PASS**.
4. Casos I4 (orden invertido) e I9 (caso inverso): **PASS**.
