# 🛡️ Informe de Certificación QA End-to-End: Release v2.0.19 (`REQ-1218` + `REQ-1217`) — Ambiente DEV

> **Principio de Auditoría Zero-Trust:** Este informe documenta exclusivamente los resultados empíricos observados en ejecución real con navegador automatizado (Puppeteer sobre Web DEV y PWA DEV), verificación binaria de PDFs (`pdf-lib`) y auditoría de caja blanca en PostgreSQL (`sch_leangsp`).

---

## 1. Ficha Ejecutiva y Tabla de Casos Testigo Vivos en DEV

| Campo | Valor |
| :--- | :--- |
| **Requerimiento / Release** | `REQ-1218` / Release `v2.0.19` (incluye validación de `REQ-1217`) |
| **Ambiente Auditado** | **DEV** (`https://servidor.leanglobal.cl/lg-gsp-dev/` · `https://servidor.leanglobal.cl/pwa-gsp-dev/` · `sch_leangsp`) |
| **Fecha de Re-Certificación** | 2026-12-05 (19:22 CLT — post-despliegue de correcciones en DEV) |
| **Script Reproducible** | [run_qa_req1218_dev.cjs](file:///d:/SGajardo/Google%20Drive/Antigravity/Grúas%20San%20Pablo/Propuesta%20Gestión%20Operación%20Grúas/QA/REQ-1218_Release_v2019_E2E_DEV/run_qa_req1218_dev.cjs) |
| **Veredicto Global** | ✅ **100% PASA (`6/6 PASA`) — CERTIFICADO EN DEV (SIN BLOQUEANTES)** |

### Tabla de Casos Testigo Vivos en DEV (Cero Teardown)

| Escenario | Folio / IDs en BD (`sch_leangsp`) | Estado Actual en DEV | URL Directa en DEV |
| :--- | :--- | :--- | :--- |
| **Caso Testigo Vivo (`[QA-REQ1218 - v2.0.19] Montaje Mixto 3991`)** | `id_proyecto = 214`<br>`codi_proyecto = GSP-2612-00118`<br>`id_reporte_avance = 364`<br>`id_edp = 64` (`EDP-214-01`)<br>`id_doc (Hoja Verde) = 2733` | OT en Estado `5` (`PREPARACION_PATIO`), Report `#364` `VALIDADO_ANALISTA` (`FES-REP-364-MXAZ8ZLT`), `docs_incluidos_pdf = [2733]`, EDP `#64` emitido Hito 1 (`incluir_anexos_dossier = true`, `FES-EDP-P1-64-1-MXAZ9G50`), ITS guardado | [Abrir OT GSP-2612-00118 en Web DEV](https://servidor.leanglobal.cl/lg-gsp-dev/crm?id_proyecto=214) |
| **Vista Terreno Operador (PWA DEV)** | `id_equipo = 54` (`CHGC.99-4`)<br>`id_user_operador = 8` (`DANIEL SEPULVEDA`) | Jornada `FINALIZADA` (`08:30`–`18:30`, `9.00` hrs, Horómetro `14500.50` -> `14509.50`) | [Abrir Report #364 en PWA DEV](https://servidor.leanglobal.cl/pwa-gsp-dev/#/reportDiario?id_proyecto=214&id_equipo=54) |

---

## 2. Matriz de Cobertura End-to-End (`TC-01` a `TC-06`)

| ID | Eslabón del Ciclo | Caso de Prueba Ejecutado | Resultado Esperado | Resultado Obtenido | Veredicto |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **TC-01** | 1. Web DEV (`GestorOportunidades.vue`) | Crear cotización `[QA-REQ1218 - v2.0.19]` con líneas mixtas (`GRUAS TELESCOPICAS` `Horas Diarias Minimas = 8` + `TRASLADOS` `TRASLADO IDA/VUELTA`), enviar por correo y aprobar en Operaciones (`URBANO`) | `id_proyecto_estado >= 4`, `regimen = URBANO` | `id_proyecto=214`, `codi=GSP-2612-00118`, `estado=4` | ✅ **PASA** |
| **TC-02** | 2. Web DEV (`Asignación OT` / `SPEC-022`) | Asignar Equipo `CHGC.99-4` (`id=54`) + Operador `DANIEL SEPULVEDA` (`id=8`) con fechas relacionales y confirmar salida | `id_proyecto_estado >= 5`, `tpry_rel_equipo >= 1`, `tpry_rel_persona >= 1` | `estado=5`, `equipos=1`, `personas=2` (`fecha_plan_ini/fin` pobladas) | ✅ **PASA** |
| **TC-03** | 3. PWA DEV + `REQ-1217` (BD) | Ejecutar `Inicio Jornada` (`08:30`, horómetro `14500.5`), `Termino Report` (`18:30`, horómetro `14509.5`, colación 60m), firma mandante y sellar Report; auditar BD `tedp_reporte_avance` | `unidad_cobro != 'VALOR_FIJO'`, `horas_minimas = 8.00`, `horas_operadas = 9.00` | `id_rep=364`, `unidad_cobro=HRS_DIA`, `horas_minimas=8.00`, `horas_operadas=9.00` | ✅ **PASA** |
| **TC-04** | 4A. Web DEV (`ModalVisorReport.vue`) | Subir PDF real `Report_Diario_OT_GSP-2612-00118_D1.pdf` desde la UI real, verificar inclusión automática en `docs_incluidos_pdf` y validar FES con PIN `1234` | `estado_reporte = VALIDADO*`, `codigo_validacion_fes != NULL`, `docs_incluidos_pdf.length >= 1` | `estado=VALIDADO_ANALISTA`, `fes=FES-REP-364-MXAZ8ZLT`, `docs_incluidos_pdf=[2733]` | ✅ **PASA** |
| **TC-05** | 4B. Web DEV (`ModalCaratulaEDP.vue` + `pdf-lib`) | Verificar checkbox de excluir anexos **desmarcado** por defecto (`incluir_anexos_dossier = true`), emitir EDP, verificar PDF completo `>= 3` págs (sin `ANTI-DRAFT-LOCK`) y `?excluir_anexos=true` = `2` págs | `checkbox_desmarcado=true`, `default_pages>=3`, `excl_pages=2`, `anti_draft_lock=false` | `checkbox_desmarcado=true`, `default_pages=3`, `excl_pages=2`, `anti_draft_lock=false` | ✅ **PASA** |
| **TC-06** | 5. Web DEV (`ModalITS.vue` + PDF) | Guardar ITS y pasar a EDP en Web DEV; descargar `/operaciones/its/preview-pdf/214` y validar `%PDF` | HTTP `200` y cabecera `%PDF` válida | HTTP `200`, `valid_pdf=true`, `bytes=138168` | ✅ **PASA** |

---

## 3. Auditoría de Gobernanza, Validaciones y Correcciones Verificadas (`REQ-1218`)

1. **Default del Checkbox en `ModalCaratulaEDP.vue` (`06_web_modal_caratula_edp_checkbox.png`):**  
   Al abrir la Carátula EDP antes de emitir Hito 1, el checkbox *"Excluir respaldos escaneados y adjuntos secundarios (Dossier Ejecutivo para Cliente)"* viene **desmarcado por defecto** (`checked = false`), mostrando *"Dossier extendido con respaldos escaneados y adjuntos"* y persistiendo `incluir_anexos_dossier = true` en `sch_leangsp.tedp_estado_pago` (`id_edp = 64`).
2. **Inclusión Automática en `docs_incluidos_pdf` (`ModalVisorReport.vue`):**  
   Al subir `Report_Diario_OT_GSP-2612-00118_D1.pdf` (`id_doc = 2733`) mediante `/operaciones/control-vivo/adjuntar-documento-dia`, `ajustes_analista.privacidad_pdf.docs_incluidos_pdf` quedó poblado automáticamente con `[2733]`.
3. **Validación Binaria de PDFs (`pdf-lib`):**
   - `EDP_GSP-2612-00118_completo.pdf` (`/api/operaciones/edp/proyecto/214/pdf`): **3 páginas** (Carátula + Report FES + Hoja Verde). Sin `[ANTI-DRAFT-LOCK]`.
   - `EDP_GSP-2612-00118_ejecutivo.pdf` (`/api/operaciones/edp/proyecto/214/pdf?excluir_anexos=true`): **2 páginas** (Carátula + Report FES).

---

## 4. Cuadratura Matemática de Cobro al Cliente (EDP / Facturación)

| Concepto | Fórmula / Regla de Negocio | Esperado | Obtenido en BD (`sch_leangsp`) | Estado |
| :--- | :--- | :--- | :--- | :--- |
| **Inmunidad Modalidad (`REQ-1217`)** | Línea primaria `GRUAS TELESCOPICAS` (`Horas Diarias Minimas = 8`) convive con línea `TRASLADOS` sin degradar a `VALOR_FIJO` | `unidad_cobro != 'VALOR_FIJO'` y `horas_minimas = 8.00` | `unidad_cobro = 'HRS_DIA'`, `horas_minimas = 8.00` | ✅ **CUADRA** |
| **Horas Operadas y Sobretiempo** | `(18:30 - 08:30) - 1.00h colación = 9.00h`; Sobretiempo sobre piso 8h = `9.00 - 8.00 = 1.00h` | `horas_operadas = 9.00`, `horas_facturables = 9.00`, `horas_sobretiempo = 1.00` | `horas_operadas = 9.00`, `horas_facturables = 9.00`, `horas_sobretiempo = 1.00` | ✅ **CUADRA** |
| **Horómetro Terreno** | `14509.50 - 14500.50 = 9.00h` | `Δ = 9.00 hrs` | `horometro_inicio = 14500.50`, `horometro_termino = 14509.50` | ✅ **CUADRA** |
| **Dossier PDF EDP (`REQ-1218`)** | Completo (`incluir_anexos_dossier=true`): Carátula (1) + Report FES (1) + Hoja Verde (1) = `3` págs; Ejecutivo (`excluir_anexos=true`) = `2` págs | `3` págs completo / `2` págs ejecutivo | `3` págs completo / `2` págs ejecutivo | ✅ **CUADRA** |

---

## 5. Cuadratura Matemática de Liquidación de Trabajadores (RRHH / Incentivos)

| Trabajador / Rol | Régimen | Horas Faena | Horas Traslado | Tarifa/Hr | Subtotal Horas | Viático Día | Total Liquidado BD (`liquidacion_personal_dia`) | Veredicto |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **DANIEL SEPULVEDA** (`id_user=8`, Operador) | `URBANO` (25 km) | `9` hrs (`08:30`–`18:30`, 1h colación) | `0` hrs (Urbano sin traslado) | `$5.000` | `9 × $5.000 = $45.000` | `$8.000` | `$53.000` (`monto_faena_total = 45000`, `monto_viatico_operador = 8000`, `total_dia_operador = 53000`) | ✅ **CUADRA** |
| **DANIEL SEPULVEDA** (`id_user=8`, Rigger) | `URBANO` (25 km) | `9` hrs | `0` hrs | — | — | `$8.000` | `horas_totales_rigger = 9`, `monto_viatico_rigger = 8000` | ✅ **CUADRA** |

---

## 6. Evidencia de Caja Blanca en Base de Datos (PostgreSQL `sch_leangsp`)

```json
{
  "proyecto": {
    "id_proyecto": 214,
    "codi_proyecto": "GSP-2612-00118",
    "nombre_proyecto": "[QA-REQ1218 - v2.0.19] Montaje Mixto 3991",
    "id_proyecto_estado": 5,
    "regimen": "URBANO",
    "distancia_km": "25"
  },
  "rel_equipo": [
    { "id_rel_equipo": 159, "id_equipo": 54, "fecha_plan_ini": "2026-12-05T11:00:00.000Z", "fecha_plan_fin": "2026-12-05T21:00:00.000Z" }
  ],
  "rel_persona": [
    { "id_rel_persona": 197, "id_user": 8, "rol_asignado": "Operador Grúa", "fecha_plan_ini": "2026-12-05T11:00:00.000Z", "fecha_plan_fin": "2026-12-05T21:00:00.000Z" },
    { "id_rel_persona": 198, "id_user": 8, "rol_asignado": "Rigger", "fecha_plan_ini": "2026-12-05T11:00:00.000Z", "fecha_plan_fin": "2026-12-05T21:00:00.000Z" }
  ],
  "reporte_avance": {
    "id_reporte_avance": "364",
    "id_edp": "64",
    "unidad_cobro": "HRS_DIA",
    "horas_minimas": "8.00",
    "horas_operadas": "9.00",
    "horas_facturables": "9.00",
    "horas_sobretiempo": "1.00",
    "estado_reporte": "VALIDADO_ANALISTA",
    "codigo_validacion_fes": "FES-REP-364-MXAZ8ZLT",
    "id_doc_pdf": "2734",
    "documentos_dia": [{ "id_doc": 2733, "nombre_archivo": "Report_Diario_OT_GSP-2612-00118_D1.pdf" }],
    "privacidad_pdf": { "docs_incluidos_pdf": [2733], "incluir_foto_inicio": false, "incluir_foto_termino": false }
  },
  "estado_pago": {
    "id_edp": "64",
    "numero_edp": "EDP-214-01",
    "incluir_anexos_dossier": true,
    "edp_flujo_estado": "BORRADOR",
    "codigo_fes_1": "FES-EDP-P1-64-1-MXAZ9G50"
  }
}
```

---

## 7. Galería de Evidencia Visual Automatizada (`evidencia/*.png`)

1. **Cotización Mixta Aprobada a Operaciones (`GestorOportunidades.vue`):**  
   ![01_web_cotizacion_aprobada_ot.png](file:///d:/SGajardo/Google%20Drive/Antigravity/Grúas%20San%20Pablo/Propuesta%20Gestión%20Operación%20Grúas/QA/REQ-1218_Release_v2019_E2E_DEV/evidencia/01_web_cotizacion_aprobada_ot.png)
2. **Asignación de Recursos Relacional (`SPEC-022 §8`):**  
   ![02_web_asignacion_recursos_torre.png](file:///d:/SGajardo/Google%20Drive/Antigravity/Grúas%20San%20Pablo/Propuesta%20Gestión%20Operación%20Grúas/QA/REQ-1218_Release_v2019_E2E_DEV/evidencia/02_web_asignacion_recursos_torre.png)
3. **PWA DEV — Inicio de Jornada (`08:30`, Horómetro `14500.5`):**  
   ![03_pwa_inicio_jornada_0830.png](file:///d:/SGajardo/Google%20Drive/Antigravity/Grúas%20San%20Pablo/Propuesta%20Gestión%20Operación%20Grúas/QA/REQ-1218_Release_v2019_E2E_DEV/evidencia/03_pwa_inicio_jornada_0830.png)
4. **PWA DEV — Término Report y Firma Mandante (`18:30`, `9.0` hrs):**  
   ![04_pwa_termino_report_firma.png](file:///d:/SGajardo/Google%20Drive/Antigravity/Grúas%20San%20Pablo/Propuesta%20Gestión%20Operación%20Grúas/QA/REQ-1218_Release_v2019_E2E_DEV/evidencia/04_pwa_termino_report_firma.png)
5. **Web DEV — Validación PMO + Hoja Verde Adjunta (`ModalVisorReport.vue`):**  
   ![05_web_pmo_hoja_verde_adjunta.png](file:///d:/SGajardo/Google%20Drive/Antigravity/Grúas%20San%20Pablo/Propuesta%20Gestión%20Operación%20Grúas/QA/REQ-1218_Release_v2019_E2E_DEV/evidencia/05_web_pmo_hoja_verde_adjunta.png)
6. **Web DEV — `ModalCaratulaEDP.vue` (Checkbox Desmarcado por Defecto — `incluir_anexos_dossier = true`):**  
   ![06_web_modal_caratula_edp_checkbox.png](file:///d:/SGajardo/Google%20Drive/Antigravity/Grúas%20San%20Pablo/Propuesta%20Gestión%20Operación%20Grúas/QA/REQ-1218_Release_v2019_E2E_DEV/evidencia/06_web_modal_caratula_edp_checkbox.png)
7. **Web DEV — ITS Guardado y Paso a EDP (`ModalITS.vue`):**  
   ![07_web_its_guardado.png](file:///d:/SGajardo/Google%20Drive/Antigravity/Grúas%20San%20Pablo/Propuesta%20Gestión%20Operación%20Grúas/QA/REQ-1218_Release_v2019_E2E_DEV/evidencia/07_web_its_guardado.png)
