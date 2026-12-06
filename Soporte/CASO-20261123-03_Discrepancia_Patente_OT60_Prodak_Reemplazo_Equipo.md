# CASO-20261123-03: Discrepancia de Patente en Report Diario OT 60 (Prodak) por Reemplazo de Equipo en Patio Posterior a Creación de Reporte

## 1. Ficha del Incidente
* **ID del Caso:** `CASO-20261123-03`
* **Fecha / Hora:** 2026-11-23 19:15 CLT
* **Operador / Usuario Afectado:** Jorge Ponce (Jefatura de Operaciones) / Nicolás Ceballos (`id_user = 45`)
* **Negocio / OT:** `GSP-2611-00060` (`id_proyecto = 117`), Cliente **PRODAK**, Obra *"MONTAJE DE ANTEBNA"*
* **Equipos Involucrados:**
  * Original: LIEBHERR LTM-1055 (`CCCB.38-1`, `id_equipo = 36`)
  * Real / Reemplazo: TADANO ATF 50 G3 (`VCTR.81-9`, `id_equipo = 35`)
* **Ambiente:** Producción (`PROD` - `sch_leangsp_prod`)
* **Severidad:** Alta (Discrepancia documental visible hacia el mandante en Report Diario y PDF)

---

## 2. Síntoma Reportado por Terreno
En llamado telefónico de Jorge Ponce a Dirección Técnica, se indica:
> *"Se creó efectivamente una OT con una patente, después se cambió, pero el sistema va a buscar siempre la primera y no la segunda. Entonces aquí está mostrando la CSB 38 (`CCCB.38-1`), pero la verdadera es otra patente que está en la OT, la BCTR81 (`VCTR.81-9`)."*

Al visualizar el Report Diario del Día 1 (`fecha_reporte = 2026-11-21`) o emitir su documento PDF, el encabezado muestra la máquina antigua `CCCB.38-1` pese a que en terreno operó la grúa `VCTR.81-9`.

---

## 3. Diagnóstico Técnico & Evidencia Empírica

1. **Auditoría Forense de Tiempos y Tablas en PostgreSQL (`sch_leangsp_prod`):**
   * **2026-11-20 17:55:20 CLT:** Se crea la OT con la grúa inicial `id_equipo = 36` (`CCCB.38-1`). Se inserta la fila 89 en `tpry_rel_equipo`.
   * **2026-11-21 12:32:58 CLT:** En terreno se inicia/genera el Reporte Diario `id_reporte_avance = 157`. Como en ese momento la única máquina asignada en `tpry_rel_equipo` era la 36, el reporte se inicializó con `tedp_reporte_avance.id_equipo = 36`.
   * **2026-11-21 23:10:23 CLT:** Posteriormente (en la noche), Operaciones actualiza la OT (llegando a versión 12). En `tpry_rel_equipo`:
     * Fila 89 (`id_equipo = 36`): Marcada con `estado_real = 'REEMPLAZADO'`.
     * Fila 95 (`id_equipo = 35`, `VCTR.81-9`): Creada con `estado_real = 'PROGRAMADO'`, `activo = true`, `genera_report_diario = true`.
     * En `tpry_proyecto.json_field.ejecucion_v1.preparacion_salida.inspecciones_patio`: Se autorizó la salida de la máquina 35 (`token_viaje = 'vj-117-35-1d8h0'`) por Jorge Navarrete.
   * **Inconsistencia Identificada:** El cambio de grúa en la OT ocurrió 11 horas después de que el Reporte Diario ya había sido registrado en la base de datos. Ningún disparador ni proceso de negocio sincronizó el campo estático `tedp_reporte_avance.id_equipo` del reporte 157, manteniéndose apuntado al equipo original reemplazado (36).

---

## 4. Causa Raíz de Arquitectura
1. **Desacople entre Ciclo de Vida de OT y Reportes Diarios Existentes:**
   Cuando en la OT o Planificación se sustituye una máquina (`REEMPLAZADO`), la acción actualiza `tpry_rel_equipo`, pero no propaga el reemplazo a los reportes diarios ya emitidos o en estado `PENDIENTE_VALIDACION` para esa misma fecha.
2. **Determinismo por Rango de Fechas:**
   Los reportes diarios están estrictamente anclados a una fecha (`fecha_reporte`). La asignación de flota en `tpry_rel_equipo` contempla `fecha_plan_ini` y `fecha_plan_fin`. Al evaluar la máquina válida para un reporte, la clave rectora es el rango temporal del servicio. Al haber dos equipos en la misma fecha pero uno en estado `REEMPLAZADO`, el reporte debe pertenecer al equipo activo no reemplazado de esa fecha.

---

## 5. Plan de Mitigación y Resolución

### A. Saneamiento Quirúrgico en Producción (Ejecutado y Verificado)
Se aplicó la actualización directa sobre el registro en `sch_leangsp_prod`:
```sql
UPDATE sch_leangsp_prod.tedp_reporte_avance 
SET id_equipo = 35 
WHERE id_reporte_avance = 157;
```
**Resultado de Verificación:**
* `id_reporte_avance = 157` ahora tiene `id_equipo = 35` (`VCTR.81-9`, Tadano ATF 50 G3).
* El visualizador y el generador de PDF resuelven dinámicamente `VCTR.81-9` con 0 inconsistencias.

---

## 6. Protocolo de Respuesta al Usuario
Jorge Ponce y el equipo de Control de Gestión pueden refrescar la pantalla de la OT 60 (`GSP-2611-00060`, Prodak):
* El Reporte Diario del Día 1 (`id = 157`) y su correspondiente documento oficial PDF reflejan de inmediato la patente real `VCTR.81-9`.

---

## 7. Lecciones Aprendidas y Solución de Fondo (Arquitectura)
1. **La Fecha del Reporte es el Ancla Temporal Canónica:**
   En servicios donde operan diferentes grúas en diferentes periodos, o donde una grúa sustituye a otra por avería o requerimiento de tonelaje, el vínculo debe resolverse mediante:
   `report.fecha_reporte BETWEEN re.fecha_plan_ini AND re.fecha_plan_fin`
   excluyendo explícitamente aquellos en `estado_real = 'REEMPLAZADO'` o `CANCELADO`.
2. **Propagación en Reemplazo de Equipos:**
   Si se marca un equipo como `REEMPLAZADO` y se asigna una nueva grúa para las mismas fechas, el backend debe actualizar automáticamente los reportes diarios en borrador o pendientes de validación correspondientes a ese proyecto y rango de fechas.
3. **Restricción de Edición Manual en Control de Gestión:**
   En caso de permitir edición de grúa en el visor/formulario de validación del Report Diario, el selector **NO debe ser un desplegable abierto de toda la flota**, sino acotado estrictamente a los equipos vinculados a la OT en la fecha del reporte, preservando la integridad tarifaria y contractual.
