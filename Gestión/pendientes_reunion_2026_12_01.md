# Pendientes Reunión Jorge Ponce (01-12-2026) — Handoff para Conversación Limpia

> **Cómo usar este archivo en una conversación nueva:**  
> Referencia este documento (`@Gestión/pendientes_reunion_2026_12_01.md`) e indica cuál de los 4 pendientes (`P0-2`, `P1-3`, `P2-5`, `P2-6`) quieres abordar primero.

---

## 1. Ya Resuelto y Desplegado (DEV y PROD)

* **P0-1 — Edición de EDP y desglose mensual en PDF:**
  * Corregido en `estadoPagoController.js` y `edpPdfService.js`: invalidación de `id_doc_pdf_edp`, historial de ajustes en `snapshot_conciliacion_json`, limpieza de `tpry_proyecto.json_field - 'edp_ajustes_v1'` y desglose `170.0 HRS BASE + HRS EXTRA` en PDF.
* **P1-4 — Anulación individual de Report con Firma FES, Anti-Duplicados y saneamiento `#177`:**
  * Especificado en `SPEC-142 §4`.
  * Implementado en `reportDiarioController.js` (`anularReportDiario` con PIN FES obligatorio + compuerta anti-duplicados en `guardarReportDiario`), `ModalVisorReport.vue` y `GestorOportunidades.vue` (`subtab=reports`).
  * Report `#177` (`GSP-2611-00006`, `23-11-2026`) anulado en PROD con sello `FES-ANUL-177-2DBFC1AD` y correlativos reenumerados `1..25`.
* **Fix Viáticos ITS `GSP-2611-00006`:**
  * Corregido en `itsPdfService.js` para respetar `costos.alimentacion` en `$0`, `PENSIONES` y `aplica_viatico === false`.

---

## 2. Pendientes Priorizados por Resolver

### 🔴 P0-2 — Múltiples EDPs y múltiples facturas por servicio mensual en Contabilidad
* **Contexto / Caso reportado:** Servicios mensuales o por avance pueden emitir más de un EDP y/o asociar más de una factura (ejemplo reportado: **Metco negocio `7007`**).
* **Spec Maestra a auditar/actualizar:** [38_liquidacion_edp_y_facturacion_spec.md](file:///d:/SGajardo/Google%20Drive/Antigravity/Gr%C3%BAas%20San%20Pablo/Propuesta%20Gesti%C3%B3n%20Operación%20Gr%C3%BAs/.agents/specs/38_liquidacion_edp_y_facturacion_spec.md) y [105_reportes_contabilidad_horas_combustible_y_bodega_spec.md](file:///d:/SGajardo/Google%20Drive/Antigravity/Gr%C3%BAas%20San%20Pablo/Propuesta%20Gesti%C3%B3n%20Operación%20Gr%C3%BAs/.agents/specs/105_reportes_contabilidad_horas_combustible_y_bodega_spec.md).
* **Componentes clave a inspeccionar:**
  * Frontend: `ejecucion/frontend/src/views/Contabilidad/PerspectivaContabilidad.vue`
  * Backend: `ejecucion/backend_remoto/src/controllers/estadoPagoController.js` (`getPerspectivaContabilidad`, `guardarSoporteDocumentalEDP`).

---

### 🟠 P1-3 — Desacoplar aprobación de Contabilidad (Maricha) de subida de factura (Catalina)
* **Contexto:** Actualmente al subir una factura (Catalina), el flujo auto-aprueba el EDP; debe separarse explícitamente de la aprobación/firma formal de Contabilidad (Maricha).
* **Spec Maestra a auditar/actualizar:** [38_liquidacion_edp_y_facturacion_spec.md](file:///d:/SGajardo/Google%20Drive/Antigravity/Gr%C3%BAas%20San%20Pablo/Propuesta%20Gesti%C3%B3n%20Operación%20Gr%C3%BAs/.agents/specs/38_liquidacion_edp_y_facturacion_spec.md).
* **Componentes clave a inspeccionar:**
  * `estadoPagoController.js` (`guardarSoporteDocumentalEDP` y flujo de firmas EDP) y `PerspectivaContabilidad.vue` / `ModalCaratulaEDP.vue`.

---

### 🟡 P2-5 — Etiqueta de estado de facturación + botón directo a PDF de factura en Kanban Comercial
* **Contexto:** Mostrar una etiqueta sutil con el estado de facturación y un botón de acceso directo al PDF de la factura directamente en las tarjetas del Kanban comercial.
* **Spec Maestra a auditar/actualizar:** [16_crm_gestor_oportunidades_y_pipeline_spec.md](file:///d:/SGajardo/Google%20Drive/Antigravity/Gr%C3%BAas%20San%20Pablo/Propuesta%20Gesti%C3%B3n%20Operación%20Gr%C3%BAs/.agents/specs/16_crm_gestor_oportunidades_y_pipeline_spec.md).
* **Componentes clave a inspeccionar:**
  * `ejecucion/frontend/src/views/CRM/GestorOportunidades.vue` (tarjetas del Kanban) y endpoint de listado de proyectos/oportunidades.

---

### 🟡 P2-6 — Biblioteca segmentada para limpiar ruido del Kanban
* **Contexto:** Separar en una vista de biblioteca los **servicios internos terminados**, **servicios de clientes ya facturados** y **cotizaciones no ganadas**, dejando el Kanban enfocado en oportunidades y faenas activas.
* **Spec Maestra a auditar/actualizar:** [16_crm_gestor_oportunidades_y_pipeline_spec.md](file:///d:/SGajardo/Google%20Drive/Antigravity/Gr%C3%BAas%20San%20Pablo/Propuesta%20Gesti%C3%B3n%20Operación%20Gr%C3%BAs/.agents/specs/16_crm_gestor_oportunidades_y_pipeline_spec.md).
* **Componentes clave a inspeccionar:**
  * `ejecucion/frontend/src/views/CRM/GestorOportunidades.vue` y consultas de tablero en backend.

---

## 3. Incidencias Levantadas en Revisión Royal / Interchile / Metco (Cotización, ITS y EDP PDF)

> **Blueprint Quirúrgico 100% Literal Listo para Agente Liviano:**  
> [plan_ejecucion_casos_009_007_006_y_paridad_prod.md](file:///d:/SGajardo/Google%20Drive/Antigravity/Gr%C3%BAas%20San%20Pablo/Propuesta%20Gesti%C3%B3n%20Operación%20Grúas/Gestión/plan_ejecucion_casos_009_007_006_y_paridad_prod.md)

Fuente: [Minuta Google Docs](https://docs.google.com/document/d/1Lyy3OHuXyTclkaqAJE_VTtFEXc79X4Qfp4ANssaiWro/edit?tab=t.cflktx49x4v2#heading=h.g57zrdmlk23)

1. **Royal / Interchile — Caso `009` (Cotización Arriendo PDF):**
   * **Síntoma:** Al cotizar 2 plataformas de tijera eléctricas 8 m (`$80.000/día` x 5 días) + traslado (`$200.000`), el neto total da `$1.000.000`, pero el PDF de cotización muestra cantidad `1` servicio por `$80.000` en la parte superior.
   * **Alcance:** Corregir el renderizado/cálculo de líneas de arriendo (cantidad x días x tarifa) en `generarCotizacionVersion` (`proyectoModel.js`) sin alterar el servicio `009` existente.
   * **Spec:** [16_crm_gestor_oportunidades_y_pipeline_spec.md](file:///d:/SGajardo/Google%20Drive/Antigravity/Grúas San Pablo/Propuesta%20Gesti%C3%B3n%20Operación%20Grúas/.agents/specs/16_crm_gestor_oportunidades_y_pipeline_spec.md).

2. **Metco (`Medcol`) — Caso `007` (ITS PDF Servicio Mensual):**
   * **Síntoma:** El PDF del ITS no refleja las **180 horas mensuales** en el encabezado y muestra erróneamente la tarifa unitaria como `58,000 mes` en lugar de formato mensual / valor hora correcto.
   * **Alcance:** Corregir la resolución de `horas_mes_minimas` y etiqueta de tarifa unitaria para servicios mensuales en `itsPdfService.js` (y revisar paridad con `ModalITS.vue`).
   * **Spec:** [46_informe_termino_servicio_its_spec.md](file:///d:/SGajardo/Google%20Drive/Antigravity/Grúas San Pablo/Propuesta%20Gesti%C3%B3n%20Operación%20Grúas/.agents/specs/46_informe_termino_servicio_its_spec.md).

3. **Royal — Caso `006` Santa Sofía (Reports duplicados por máquina + EDP PDF 1 día / Valor Fijo):**
   * **Síntoma A (Reports):** Servicio antiguo (23-nov, `$150.000` valor fijo + `$400.000` traslado, 1 día de plataforma articulada) generó 2 líneas para 2 máquinas tras asignación incorrecta de camión. *(Nota: revisar si se sanea con el nuevo botón FES de `P1-4`).*
   * **Síntoma B (EDP PDF):** El EDP no firmado muestra erróneamente **2 días trabajados / 2 jornadas respaldadas** y campos de horas base innecesarios para un servicio de **1 único día / valor fijo**.
   * **Alcance:** Auditar fechas/reports de Royal `006` y ajustar `edpPdfService.js` / `estadoPagoController.js` para servicios `VALOR_FIJO` de 1 día.
   * **Spec:** [38_liquidacion_edp_y_facturacion_spec.md](file:///d:/SGajardo/Google%20Drive/Antigravity/Grúas San Pablo/Propuesta%20Gesti%C3%B3n%20Operación%20Grúas/.agents/specs/38_liquidacion_edp_y_facturacion_spec.md).

---

## 4. Notas Operativas de Entorno y Gobernanza

* **Servidor remoto (`servidor.leanglobal.cl`, puerto SSH `1295`):**
  * Procesos PM2 de GSP corren bajo usuario **`nodeadmin`** (nunca `root`):
    * **DEV:** `pm2 restart 10` (`lean-services-gsp`), ruta `/home/nodeadmin/proyectos/lean-services-gsp`
    * **PROD:** `pm2 restart 13` (`lean-services-gsp-prod`), ruta `/home/nodeadmin/proyectos/lean-services-gsp-prod`, puerto `127.0.0.1:3016`
  * **Frontend estático:** `/var/www/html/lg-gsp-dev/` (`dist_dev`) y `/var/www/html/lg-gsp-prod/` (`dist_prod`).
  * **PostgreSQL:** `sch_leangsp` (DEV) y `sch_leangsp_prod` (PROD). *Prohibido hardcodear nombres de esquema en el código SQL de la aplicación.*
* **Pendiente de cierre documental (`REQ` / `RELEASE_LOG.md` / `git commit`):**
  * Hay cambios locales ya desplegados en DEV/PROD (`navStore.js`, `edpPdfService.js`, `estadoPagoController.js`, `itsPdfService.js`, `reportDiarioController.js`, `ModalVisorReport.vue`, `GestorOportunidades.vue`) que aún no tienen commit ni entrada formal en `RELEASE_LOG.md`.
