# 🛠️ Ficha de Soporte Técnico: CASO-20261126-01

## 1. Ficha del Incidente
- **ID del Caso:** `CASO-20261126-01`
- **Fecha / Hora:** `2026-11-26 09:15:00 CLT`
- **Operador / Usuario Afectado:** Analista Control de Gestión / PMO (`Torre de Control`)
- **Negocio / OT:** `GSP-2611-00004` (OT 0004, `id_proyecto = 33`)
- **Equipo Involucrado:** Flota General (Camión Pluma `TRPS.20-8`, ID `57` / `56`)
- **Ambiente:** `DEV` (`https://servidor.leanglobal.cl/lg-gsp-dev/` / `sch_leangsp`)
- **Severidad:** Alta (Bloqueo en la anulación de reportes y regularización de jornadas operativas en Torre de Control)

---

## 2. Síntoma Reportado por Terreno
Al intentar anular un report diario desde el Ribbon de Jornadas de la Torre de Control (`ControlOperativoVivo.vue`) para desmarcar un día de servicio, la interfaz gráfica desplegó una alerta de error bloqueante:
```text
❌ No se pudo cambiar el estado del día: llave duplicada viola restricción de unicidad «uq_tedp_proyecto_dia_equipo»
```
El reporte no se anulaba y el día permanecía en estado laboral.

---

## 3. Diagnóstico Técnico & Evidencia Empírica
Al inspeccionar el esquema de base de datos de `tedp_reporte_avance`, se constató la existencia de la restricción de unicidad estricta:
```sql
CONSTRAINT uq_tedp_proyecto_dia_equipo UNIQUE (id_proyecto, dia_correlativo, id_equipo)
```
En el controlador `controlVivoController.js` y `reportDiarioController.js`, cuando se ejecutaba la anulación de un reporte (`estado_reporte = 'ANULADO'`), el campo `dia_correlativo` se mantenía con su valor original entero (ej. `dia_correlativo = 18`).

Inmediatamente después, el procedimiento de reenumeración automática ejecutaba:
```sql
UPDATE tedp_reporte_avance
SET dia_correlativo = ren.nuevo_dia
FROM (...) ren
WHERE tedp_reporte_avance.id_reporte_avance = ren.id_reporte_avance;
```
Cuando un reporte posterior debía ocupar el correlativo del reporte anulado (o cuando las reasignaciones se evaluaban fila a fila), el valor colisionaba de inmediato con la fila anulada que aún retenía `dia_correlativo = 18`, disparando el error `23505 (unique_violation)`.

---

## 4. Causa Raíz de Arquitectura
1. **Ocupación de Llave Relacional por Registros No Operativos:** Un reporte anulado no forma parte de la faena activa devengable ni puede poseer un correlativo ordinal válido de cobro. En SQL, `NULL != NULL`, por lo que asignar `NULL` a una clave única compuesta libera de inmediato el espacio numérico para los registros activos.
2. **Colisión Transitoria en Re-ranking Numérico:** Al actualizar un conjunto de filas ordenadas de $1..N$, PostgreSQL evalúa restricciones fila a fila si no son deferred. Si la fila 2 pasa a ser 1 mientras la 1 aún tiene 1, se genera una colisión momentánea a menos que se aplique un offset seguro.

---

## 5. Plan de Mitigación y Resolución Estructural (Cero Parches)
Se implementó en `controlVivoController.js` y `reportDiarioController.js` el protocolo canónico `INV-ANUL-01` (`142_manejo_borradores_its_y_anulacion_reports_pmo_spec.md`):
1. **Liberación Inmediata de Clave:** Al marcar `estado_reporte = 'ANULADO'`, se ejecuta obligatoriamente:
   ```sql
   UPDATE tedp_reporte_avance
   SET estado_reporte = 'ANULADO',
       dia_correlativo = NULL,
       ajustes_analista = jsonb_set(
         COALESCE(ajustes_analista, '{}'::jsonb),
         '{anulacion_pmo}',
         $1::jsonb
       )
   WHERE id_reporte_avance = $2;
   ```
   Se preserva `dia_correlativo_previo` dentro del subobjeto `anulacion_pmo` para trazabilidad forense completa.
2. **Offset Negativo Temporal:** Antes de reasignar los correlativos $1..N$ con `ROW_NUMBER()`, se asigna temporalmente `dia_correlativo = -id_reporte_avance` a las filas activas para despejar completamente el espacio entero positivo.
3. **Reenumeración Limpia:** Se asigna el nuevo correlativo $1..N$ en base a `fecha_reporte ASC`.

---

## 6. Protocolo de Respuesta y Guía al Usuario / Operador
El analista de Control de Gestión y Operaciones puede anular libremente cualquier reporte diario desde el Ribbon de Jornadas en Torre de Control o desde el Visor de Report. El sistema liberará el día correlativo automáticamente, archivará el reporte sin colisiones y reenumerará las jornadas restantes de la OT de forma continua y transparente.

---

## 7. Lecciones Aprendidas y Acciones Preventivas
Todo estado de anulación relacional debe limpiar inmediatamente las columnas que formen parte de restricciones de unicidad compuestas (`UNIQUE`), preservando los valores históricos en columnas de auditoría JSONB (`ajustes_analista`).
