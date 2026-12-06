# 🛠️ Ficha de Soporte Técnico: CASO-20261126-04

## 1. Ficha del Incidente
- **ID del Caso:** `CASO-20261126-04`
- **Fecha / Hora:** `2026-11-26 22:30:00 CLT`
- **Operador / Usuario Afectado:** Gerencia / Dirección / Sebastián Gajardo
- **Negocio / OT:** Transversal Multi-Empresa (Grúas San Pablo, Royal Rental, Bestmaq, Logística Sur)
- **Equipo Involucrado:** N/A (Módulo Transversal de Inteligencia de Negocios BI)
- **Ambiente:** `PROD` (`https://servidor.leanglobal.cl/lg-gsp-prod/` / `sch_leangsp_prod`)
- **Severidad:** Alta (Bloqueo total de visibilidad de KPIs ejecutivos de Venta, Devengado, Caja y Productividad en el portal web de Producción)

---

## 2. Síntoma Reportado por Terreno
Al ingresar al portal web de Producción (`https://servidor.leanglobal.cl/lg-gsp-prod/#/dashboard`), la vista "Dashboard Ejecutivo BI" no cargaba métricas, mostrando todas las tarjetas en `$0` y desplegando un banner de error:
`Request failed with status code 404` sobre la petición:
`GET https://servidor.leanglobal.cl/lg-gsp-prod/api/operaciones/dashboard/ejecutivo?desde=2026-11-01&hasta=2026-11-26&incluir_internos=false&id_empresa=9&_id_empresa=9`.

---

## 3. Diagnóstico Técnico & Evidencia Empírica
Se auditó el backend de Producción (`/home/nodeadmin/proyectos/lean-services-gsp-prod`, PM2 ID 13, puerto 3016):
1. El controlador `src/controllers/dashboardEjecutivoController.js` no existía físicamente en Producción.
2. El enrutador `src/routes/dashboardEjecutivoRoutes.js` no existía físicamente en Producción.
3. El archivo maestro `src/routes/index.js` en Producción no contenía la directiva de montaje `app.use('/api/operaciones/dashboard', require('./dashboardEjecutivoRoutes.js'))`.

Al realizar un censo diferencial exhaustivo (`diff -rq`, `find` y `diff -u`) entre DEV (`lean-services-gsp`) y PROD (`lean-services-gsp-prod`), se confirmó que este era el **único** endpoint y módulo faltante en toda la plataforma.

---

## 4. Causa Raíz de Arquitectura
Durante el paso a Producción de la versión `v2.0.6`, el script de sincronización paquetizó exclusivamente el lote de 12 archivos modificados para los requerimientos REQ-1198 a REQ-1201 (modelo relacional de EDP, viajes, reportes y cotizaciones). Dado que el módulo Dashboard Ejecutivo BI fue construido previamente como una herramienta analítica independiente en DEV, sus archivos no formaron parte de la lista cerrada de sincronización del despliegue maestro, quedando sin promover a Producción.

---

## 5. Plan de Mitigación y Resolución Estructural (Cero Parches)
1. **Fase 1: Promoción de Código y Montaje de Ruta:**
   - Se transfirió `src/controllers/dashboardEjecutivoController.js` y `src/routes/dashboardEjecutivoRoutes.js` hacia Producción.
   - Se montó `app.use('/api/operaciones/dashboard', require('./dashboardEjecutivoRoutes.js'))` en `src/routes/index.js`.
2. **Fase 2: Conciliación Relacional de Facturación (Cuadratura con Contabilidad):**
   - El controlador original leía DTEs y EDPs desde JSONs obsoletos de `tpry_proyecto.json_field`, extirpados en el release v2.0.6, reportando erróneamente `$0` Facturado y 0 DTEs.
   - Se refactorizó `dashboardEjecutivoController.js` para consultar relacionalmente `tedp_factura_dte` y `tedp_estado_pago`.
   - Se reflejan en el Card 4 exactamente **$19.410.500 CLP** y **11 DTEs** (asociadas a Grúas San Pablo), cuadrando 1:1 con el módulo de Contabilidad.
   - El Card 3 (Caja por Liquidar) se ajustó matemáticamente a **$50.894.500 CLP** ($70,3M Devengado menos $19,4M Facturado).
3. **Mantenimiento Estricto de Versión:** Se mantuvo la versión inalterada en `v2.0.6` en `package.json` y PM2, según instrucción explícita del usuario.
4. **Reinicio y Certificación de Servicio:**
   - Permisos normalizados con `chown -R nodeadmin:nodeadmin`.
   - Proceso PM2 ID 13 reiniciado (`su - nodeadmin -c "pm2 restart 13"`).
   - Verificación curl y E2E mediante Google Chrome Puppeteer en `https://servidor.leanglobal.cl/lg-gsp-prod/dashboard` constatando renderizado completo de las 5 tarjetas KPI ($106,0M venta, $70,3M devengado, $50,9M caja por liquidar, $19,4M facturado neto con 11 DTEs, $49,9M margen flota).

---

## 6. Protocolo de Respuesta y Guía al Usuario / Operador
Al acceder a la URL oficial de Producción (`https://servidor.leanglobal.cl/lg-gsp-prod/dashboard`), el Dashboard Ejecutivo BI se visualiza de forma instantánea con la información consolidada del mes en curso para Grúas San Pablo y sus empresas filiales, sin mensajes de error ni tarjetas vacías.

---

## 7. Lecciones Aprendidas y Acciones Preventivas
Todo script o procedimiento de paso a producción debe incluir una etapa previa de auditoría de paridad estructural (`diff -rq dev prod`) que alerte preventivamente sobre cualquier archivo o ruta huérfana en DEV antes de declarar completado el despliegue.
