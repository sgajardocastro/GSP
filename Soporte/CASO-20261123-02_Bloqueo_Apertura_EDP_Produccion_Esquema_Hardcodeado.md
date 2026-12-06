# CASO-20261123-02: Bloqueo de Apertura de Carátula de Estado de Pago (EDP) en Producción por Prefijo de Esquema Hardcodeado

---

## 1. Ficha del Incidente

- **ID del Caso:** `CASO-20261123-02`
- **Fecha / Hora:** 2026-11-23 17:00 CLT
- **Operador / Usuario Afectado:** Control de Gestión (Yiara Mendoza) / Facturación & Contabilidad (Maritza Seguel) / Jefatura Comercial
- **Negocio / OT:** Todos los proyectos activos de Producción (`sch_leangsp_prod`)
- **Equipo Involucrado:** No Aplica (Módulo de Estados de Pago Web)
- **Ambiente:** Producción (`sch_leangsp_prod`)
- **Severidad:** Crítica (Bloqueo general de acceso y visualización de carátula de EDP en todos los proyectos en producción tras despliegue de versión v2.0.3)
- **Estado:** `MITIGADO MEDIANTE ROLLBACK A v2.0.2 Y DIAGNOSTICADO PARA CORRECCIÓN ESTRUCTURAL`

---

## 2. Síntoma Reportado por Terreno / Usuario

Tras el despliegue de la versión `v2.0.3` a Producción, al intentar abrir la carátula o consultar el resumen de un Estado de Pago en cualquier proyecto desde el Gestor de Oportunidades o Torre de Control PMO, el sistema arrojaba error o pantalla bloqueada sin cargar la liquidación:
```text
"los otros proyectos no podían abrir los edps!"
```
En la consola de red del navegador y en los logs del servidor se evidenciaron respuestas `HTTP 500 Internal Server Error` en las peticiones a:
```text
GET /api/operaciones/report/edp/resumen/:id_proyecto
```

---

## 3. Diagnóstico Técnico & Evidencia Empírica

1. **Inspección de Logs del Servicio en Producción (PM2 ID 13):**
   Al auditar los registros de error de `lean-services-gsp-prod`:
   ```text
   routine: 'aclcheck_error'
   file: 'aclchk.c', line: '3657'
   error: permission denied for schema sch_leangsp
   ```

2. **Auditoría de Código Fuente en Backend (`reportDiarioController.js`, `estadoPagoController.js`, `motorValorizacionService.js`):**
   Al inspeccionar el código desplegado, se descubrió que múltiples consultas SQL introducidas en SPEC-139 tenían el prefijo de esquema explícitamente hardcodeado:
   ```sql
   -- Línea 3114 de reportDiarioController.js:
   SELECT id_edp, estado_edp FROM sch_leangsp.tedp_estado_pago WHERE id_proyecto = $1 ...
   
   -- Líneas 1153, 1270, 2026, 3246 de reportDiarioController.js:
   LEFT JOIN sch_leangsp.tedp_estado_pago edp ON r.id_edp = edp.id_edp
   
   -- Líneas 87, 122, 189, 1504, 2844 de estadoPagoController.js:
   FROM sch_leangsp.tedp_estado_pago
   FROM sch_leangsp.tedp_reporte_avance
   ```

3. **Causa del Rechazo por PostgreSQL:**
   En el ambiente de Producción, la aplicación Node.js (`lean-services-gsp-prod`) se autentica con el usuario de base de datos de producción (`user_leangsp_prod`). 
   Este usuario cuenta con privilegios exclusivos sobre el esquema `sch_leangsp_prod` y tiene un `search_path` configurado para dicho esquema.
   Al forzar la consulta contra `sch_leangsp.` (esquema de desarrollo), PostgreSQL deniega el acceso de inmediato por falta de permisos de lectura (`aclcheck_error`), rompiendo la llamada `getResumenEDP` con HTTP 500 para cualquier proyecto.

---

## 4. Causa Raíz de Arquitectura (Software / BD)

- **Violación de Aislamiento de Entornos (Hardcoding de Esquema):**
  Las consultas SQL no deben prefijarse con `sch_leangsp.` de manera estática. En la arquitectura de LeanGlobal, la resolución de tablas debe ser transparente y delegarse al `search_path` establecido en `dbConfig.js` (`sch_leangsp` en DEV y `sch_leangsp_prod` en PROD).
  El hardcoding de `sch_leangsp.` provocó una dependencia cruzada anómala que colapsó en producción por diseño de seguridad de privilegios de PostgreSQL.

---

## 5. Medidas de Mitigación Inmediata (Rollback)

Siguiendo la orden explícita del usuario (*"Vuelve atrás ahora"*):
1. **Frontend PROD:** Restaurado íntegramente desde el archivo `/home/nodeadmin/respaldo_frontend_prod_202611231950.tgz` hacia `/var/www/html/lg-gsp-prod/` (Bundle: `assets/index-DtDiXbjE.js`, HTTP 200).
2. **Backend PROD:** Restaurado desde `/home/nodeadmin/respaldo_backend_prod_202611231950.tgz` en `/home/nodeadmin/proyectos/lean-services-gsp-prod/`.
3. **Servicio PM2 ID 13:** Reiniciado exitosamente (`status: online`, versión API `v2.0.2`).
4. **Base de Datos PROD (`sch_leangsp_prod`):** Revertido el registro en `tcfg_releases` y restablecido `tcfg_backlog` para `REQ-1190` a estado previo.
5. **Resultado Inmediato:** Producción volvió a quedar 100% operativa y estable en su versión previa `v2.0.2` en menos de 30 segundos.

---

## 6. Plan de Resolución Estructural (Cero Parches)

1. **Depuración Exhaustiva de Esquemas en Backend:**
   Reemplazar todas las apariciones de `sch_leangsp.tedp_estado_pago` y `sch_leangsp.tedp_reporte_avance` por sus identificadores relativos `tedp_estado_pago` y `tedp_reporte_avance` en:
   - `ejecucion/backend_remoto/src/controllers/reportDiarioController.js`
   - `ejecucion/backend_remoto/src/controllers/estadoPagoController.js`
   - `ejecucion/backend_remoto/src/services/motorValorizacionService.js`
2. **Auditoría Estática:**
   Ejecutar un script de verificación que confirme cero ocurrencias de `sch_leangsp.` en todo el código fuente del backend.
3. **Validación E2E Multientorno:**
   Verificar que las consultas funcionen correctamente tanto bajo `search_path = 'sch_leangsp, public'` como bajo `search_path = 'sch_leangsp_prod, public'`.

---

## 7. Lecciones Aprendidas & Candados de Blindaje

1. **Prohibición Total de Esquemas Hardcodeados en Backend:**
   Ningún query o modelo backend de LeanGlobal puede referenciar directamente un esquema específico (`sch_leangsp.` o `sch_leangsp_prod.`). Toda consulta debe ser agnóstica de esquema y valerse del `search_path` del pool de conexiones.
2. **Eficacia de los Respaldos Automáticos de Despliegue:**
   El protocolo de empaquetar y respaldar `dist_prod` y `src` en servidor antes de cualquier sustitución física permitió ejecutar un rollback limpio e instantáneo sin impacto en datos operacionales.
