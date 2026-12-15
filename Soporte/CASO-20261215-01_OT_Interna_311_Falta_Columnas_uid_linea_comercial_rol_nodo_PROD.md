# CASO-20261215-01: Error al Guardar/Confirmar Asignación OT Interna `INT-2612-00072` (`id_proyecto = 311`) y PDFs sin Flota/Tripulación en PROD

---

## 1. Ficha del Incidente
- **ID del Caso:** `CASO-20261215-01`
- **Fecha / Hora:** 2026-12-15 10:30 CLT
- **Usuario Afectado:** Dominique Torres (`alogistica@arriendosanpablo.cl`), reportado por Alfonso Porperello
- **Negocio / OT:** `INT-2612-00072` (`id_proyecto = 311`, `Sucursal TEMUCO`, `es_interno = true`)
- **Ambiente:** Producción (`PROD` — `lg-gsp-prod`, `PM2 ID 13`, esquema `sch_leangsp_prod`)
- **Severidad:** Crítica (bloqueo operativo para confirmar asignación de OT en PROD)

---

## 2. Síntoma Reportado
1. Al asignar vehículo y operador en la pestaña `3. Asignación Recursos OT` de `INT-2612-00072` y recargar la página, la asignación desaparece.
2. Al pulsar **Confirmar Asignación OT ➔ Preparación Salida**, el navegador muestra el error: `"Error al confirmar la asignación de recursos para la OT."`
3. Los PDFs generados (`OT-INT-2612-00072V1` a `V4`) muestran `1 Vehículos` / `1 Tripulantes` en la tarjeta del historial, pero el contenido del PDF aparece sin flota ni tripulación asignada.

---

## 3. Diagnóstico Técnico & Evidencia Empírica
- **Log de Error `PM2 ID 13` (`lean-services-gsp-prod`):**
  ```text
  Error al guardar asignación operativa transaccional: error: no existe la columna «uid_linea_comercial»
      at async guardarAsignacionOperativa (/home/nodeadmin/proyectos/lean-services-gsp-prod/src/controllers/asignacionRecursosController.js:485:32)
  code: '42703'
  ```
- **Comparación de Esquema `sch_leangsp` (DEV) vs `sch_leangsp_prod` (PROD):**
  - `sch_leangsp_prod.tpry_rel_equipo` carecía únicamente de `uid_linea_comercial` (`VARCHAR(80)`) y `rol_nodo` (`VARCHAR(30) DEFAULT 'RAIZ'`), definidas en `SPEC-022 §10` (`REQ-1230`).
- **Proyecto `311` en `sch_leangsp_prod`:**
  - Las 4 versiones en `json_field.ejecucion_v1.ot_versiones` (`id_doc`: `4446`, `4448`, `4449`, `4451`, PDFs de ~50 KB en `/u05/LeanDocs/GSP/prod/ot/2026/12/`) tenían `total_equipos: 0` y `total_tripulacion: 0`. La tarjeta web mostraba `1` por fallback visual en `GestorOportunidades.vue:2055-2058` (`ot.total_equipos || equiposAsignadosLista.length`).

---

## 4. Causa Raíz
Durante el paso a producción previo, el código del backend (`asignacionRecursosController.js` con soporte `SPEC-022 §10` / `REQ-1230`) fue desplegado en `PM2 ID 13` sin ejecutar la migración DDL correspondiente sobre `sch_leangsp_prod.tpry_rel_equipo`. Como `guardarAsignacionOperativa` fallaba con PostgreSQL `42703` y ejecutaba `ROLLBACK`, ninguna asignación quedaba persistida en `tpry_rel_equipo` ni `tpry_rel_persona`, dejando además las versiones PDF de OT sin recursos.

---

## 5. Plan de Mitigación y Resolución
1. **Migración DDL ejecutada en `sch_leangsp_prod` ([20261215_req1230_tpry_rel_equipo_uid_linea_prod.sql](file:///d:/SGajardo/Google%20Drive/Antigravity/Gr%C3%BAas%20San%20Pablo/Propuesta%20Gesti%C3%B3n%20Operaci%C3%B3n%20Gr%C3%BAas/ejecucion/bd/20261215_req1230_tpry_rel_equipo_uid_linea_prod.sql)):**
   ```sql
   ALTER TABLE sch_leangsp_prod.tpry_rel_equipo
     ADD COLUMN IF NOT EXISTS uid_linea_comercial VARCHAR(80),
     ADD COLUMN IF NOT EXISTS rol_nodo VARCHAR(30) DEFAULT 'RAIZ';

   CREATE INDEX IF NOT EXISTS idx_tpry_rel_equipo_proy_uid_linea
     ON sch_leangsp_prod.tpry_rel_equipo (id_proyecto, uid_linea_comercial);
   ```
2. **Verificación Empírica Post-Migración:**
   - Índice `idx_tpry_rel_equipo_proy_uid_linea` creado y consulta `SELECT uid_linea_comercial, rol_nodo FROM sch_leangsp_prod.tpry_rel_equipo WHERE id_proyecto = 311` exitosa.
   - Comparación integral `sch_leangsp` vs `sch_leangsp_prod` en `information_schema.columns`: `0` columnas faltantes en tablas productivas de `PROD`.

---

## 6. Protocolo de Respuesta al Usuario
> *"Dominique / Alfonso: ya quedó corregido el problema en Producción (`INT-2612-00072`). Faltaban dos columnas en la base de datos de producción tras el paso de ayer, lo que impedía guardar la asignación y dejaba los PDFs sin vehículo ni tripulación. Por favor recarga la página, asigna nuevamente el equipo y operador, confirma la OT y genera una nueva versión del PDF de OT (`+ Nueva Versión OT (PDF)`)."*

---

## 7. Lecciones Aprendidas y Acciones Preventivas
- Todo paso a `PROD` debe incluir obligatoriamente una comparación automatizada de `information_schema.columns` (`DEV` vs `PROD`) previo a habilitar la operación de usuarios en Producción.
