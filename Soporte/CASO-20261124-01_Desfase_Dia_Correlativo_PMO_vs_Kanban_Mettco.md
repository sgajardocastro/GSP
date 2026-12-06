# CASO-20261124-01: Desfase de Día Correlativo entre Matriz PMO y Tabla Kanban en Negocio METTCO SPA (OT 0007 / ID 36)

## 1. Ficha del Incidente
* **ID del Caso:** `CASO-20261124-01`
* **Fecha / Hora:** 2026-11-24 11:35 CLT
* **Operador / Usuario Afectado:** Ernesto Ríos (`id_user = 9`) / Claudio Gallardo (`id_user = 62`) / Yiara Mendoza (`id_user = 65`, Control de Gestión)
* **Negocio / OT:** `GSP-2611-00007` (`NEG-36`, `id_proyecto = 36`), Cliente **METTCO SPA**, Faena *"PLANTA FERRERO - FUNDO CARACAS"*
* **Equipos Involucrados:** CAMIÓN PLUMA CONSTELATION 32.360 (`TRPS.20-8`, `id_equipo = 57`)
* **Ambiente:** Producción (`PROD` - `sch_leangsp_prod`)
* **Severidad:** Alta (Inconsistencia de presentación entre vista PMO y tabla de reportes cara al mandante / Kanban)

---

## 2. Síntoma Reportado por Terreno
Se detecta una incongruencia visual entre la vista de **Control Operativo Vivo (PMO)** y la pestaña **6. Reportes Diarios de Izaje (Kanban)** para la OT `GSP-2611-00007` (METTCO SPA):
* En la Matriz PMO (Ribbon horizontal de 23 jornadas):
  * Miércoles 04/11: **D1** (ejecutado)
  * Jueves 05/11: **D2** (ejecutado)
  * Viernes 06/11: **D3** (ejecutado)
  * Sábado 07/11: Marcado en rojo como **SÁB FDS (NO LAB)**
  * Domingo 08/11: Marcado en rojo como **DOM FDS (NO LAB)**
  * Lunes 09/11: **D4** (ejecutado)
  * Martes 10/11: **D5** (ejecutado)
* Sin embargo, en la tabla de reportes del Kanban:
  * 06/11 figuraba como **Día 3** (`#42`)
  * 07/11 figuraba como **Día 4** (`#43`) con `--:-- - --:--`, `0.00h`, observación *"SABADO- SIN SERVICIO, OPERADOR ESTA EN C. MATRIZ"*
  * 09/11 figuraba como **Día 5** (`#50`)
  * 10/11 figuraba como **Día 6** (`#58`)
  * 11/11 figuraba como **Día 7** (`#143`)
  * Generando un corrimiento artificial de `+1 día` en todos los correlativos subsiguientes respecto al calendario oficial de la PMO.

---

## 3. Diagnóstico Técnico & Evidencia Empírica

1. **Auditoría de Fechas y Overrides en PostgreSQL (`sch_leangsp_prod`):**
   * En `tpry_proyecto.json_field` para `id_proyecto = 36`:
     * `dias_laborales_override`: `{"2026-11-07": false, "2026-11-14": true, "2026-11-21": true}`.
     * El sábado 07/11 fue explícitamente configurado como **NO LABORAL** (`false`).
     * Los sábados 14/11 y 21/11 fueron habilitados como laborales (`true`).
   * En `tedp_reporte_avance` para `id_proyecto = 36`:
     * Se encontró el registro `id_reporte_avance = 43` con `fecha_reporte = '2026-11-07'`, `horas_operadas = 0.00`, `horas_facturables = 0.00`, `obs_validador = 'SABADO- SIN SERVICIO, OPERADOR ESTA EN C. MATRIZ.'`, y `dia_correlativo = 4`.
     * No poseía estado de pago asociado (`id_edp IS NULL`).
     * Debido a la existencia de la fila `#43` con correlativo 4, la inserción/generación de los días posteriores continuó la secuencia: Lunes 09/11 recibió correlativo 5, Martes 10/11 recibió correlativo 6, acumulando el desfase.

2. **Auditoría Forense de Toda la Base de Datos:**
   Se ejecutó un barrido SQL sobre todos los proyectos en producción buscando reportes con 0 horas o en días con `dias_laborales_override = false`.
   * En el proyecto 27 (`GSP-2611-1830-001`, Inarco), el sábado 07/11 tenía `dias_laborales_override = true` (fue día hábil pactado), por lo que su correlativo coincidía con PMO.
   * El proyecto 36 (METTCO) era el único caso anómalo activo donde existía un reporte huérfano en una fecha marcada expresamente como no laboral.

---

## 4. Causa Raíz de Arquitectura (Software / Desacople PMO vs Kanban)

1. **Desacople en la Acción `TOGGLE_DIA_LABORAL` (`controlVivoController.js`):**
   Cuando el analista conmuta un día a no laboral desde la interfaz PMO, el endpoint ejecutaba únicamente:
   ```javascript
   jsonField.dias_laborales_override[fechaOperativa] = Boolean(es_laboral);
   await pool.query('UPDATE tpry_proyecto SET json_field = ...');
   ```
   * Omisión crítica: No auditaba si en `tedp_reporte_avance` ya existía un borrador o reporte abierto en esa fecha con 0 horas.
   * Al quedar el reporte huérfano en la tabla, la PMO lo ocultaba del cómputo de días hábiles pero la base de datos conservaba la secuencia numérica fija.

2. **Cálculo Desacoplado de `diaSugerido` (`reportDiarioController.js`):**
   Al inicializar un reporte, el backend ejecutaba `diaSugerido = Math.max(...dias) + 1` en lugar de indexar contra el calendario oficial de días hábiles del proyecto (`getCalendarioCompletoRibbon`).

3. **Restricción de Unicidad no Deferrable:**
   La base de datos cuenta con la restricción `uq_tedp_proyecto_dia_equipo` sobre `(id_proyecto, dia_correlativo, id_equipo)`, evaluada de forma inmediata por fila. Al intentar decrementar en bloque `dia_correlativo = dia_correlativo - 1`, PostgreSQL abortaba la transacción por colisión transitoria con la fila precedente.

---

## 5. Plan de Mitigación y Resolución

### A. Respaldo de Seguridad y Saneamiento Quirúrgico en Producción (Datafix Ejecutado)
Se diseñó un script transaccional con tabla de respaldo `_bak_...` y paso intermedio negativo para sortear limpiamente la restricción de unicidad:

```sql
BEGIN;

-- 1. Respaldo íntegro de seguridad
DROP TABLE IF EXISTS sch_leangsp_prod._bak_20261124_rep36_before_datafix;
CREATE TABLE sch_leangsp_prod._bak_20261124_rep36_before_datafix AS
SELECT * FROM sch_leangsp_prod.tedp_reporte_avance WHERE id_proyecto = 36;

-- 2. Tabla canónica de archivo para reportes anulados / huérfanos
CREATE TABLE IF NOT EXISTS sch_leangsp_prod.tedp_reporte_avance_anulados (
  LIKE sch_leangsp_prod.tedp_reporte_avance INCLUDING ALL
);

-- 3. Mover reporte #43 a tabla de archivo
INSERT INTO sch_leangsp_prod.tedp_reporte_avance_anulados
SELECT * FROM sch_leangsp_prod.tedp_reporte_avance WHERE id_reporte_avance = 43;

-- 4. Eliminar reporte #43 de la tabla operativa activa
DELETE FROM sch_leangsp_prod.tedp_reporte_avance WHERE id_reporte_avance = 43;

-- 5. Reindexar correlativos usando offset temporal negativo (Zero-Collision)
UPDATE sch_leangsp_prod.tedp_reporte_avance
SET dia_correlativo = - (dia_correlativo - 1)
WHERE id_proyecto = 36 
  AND fecha_reporte >= '2026-11-09' 
  AND fecha_reporte <= '2026-11-21';

UPDATE sch_leangsp_prod.tedp_reporte_avance
SET dia_correlativo = - dia_correlativo
WHERE id_proyecto = 36 
  AND dia_correlativo < 0;

COMMIT;
```

### B. Verificación Empírica del Datafix
Consulta directa a la API de producción (`GET /lg-gsp-prod/api/operaciones/report/proyecto/36`):
```
┌─────────┬───────┬──────────────┬─────┬─────────┬─────────────────────┐
│ (index) │  id   │    fecha     │ dia │  horas  │       estado        │
├─────────┼───────┼──────────────┼─────┼─────────┼─────────────────────┤
│    0    │ '20'  │ '2026-11-04' │  1  │ '8.00'  │ 'VALIDADO_ANALISTA' │
│    1    │ '29'  │ '2026-11-05' │  2  │ '9.00'  │ 'VALIDADO_ANALISTA' │
│    2    │ '42'  │ '2026-11-06' │  3  │ '8.50'  │ 'VALIDADO_ANALISTA' │
│    3    │ '50'  │ '2026-11-09' │  4  │ '8.50'  │ 'VALIDADO_ANALISTA' │
│    4    │ '58'  │ '2026-11-10' │  5  │ '8.50'  │ 'VALIDADO_ANALISTA' │
│    5    │ '143' │ '2026-11-11' │  6  │ '8.00'  │ 'VALIDADO_ANALISTA' │
│    6    │ '144' │ '2026-11-12' │  7  │ '8.00'  │ 'VALIDADO_ANALISTA' │
│    7    │ '145' │ '2026-11-13' │  8  │ '8.00'  │ 'VALIDADO_ANALISTA' │
│    8    │ '97'  │ '2026-11-14' │  9  │ '8.00'  │ 'VALIDADO_ANALISTA' │
│    9    │ '96'  │ '2026-11-16' │ 10  │ '10.50' │ 'VALIDADO_ANALISTA' │
│   10    │ '129' │ '2026-11-17' │ 11  │ '8.50'  │ 'VALIDADO_ANALISTA' │
│   11    │ '130' │ '2026-11-18' │ 12  │ '8.75'  │ 'VALIDADO_ANALISTA' │
│   12    │ '140' │ '2026-11-19' │ 13  │ '8.00'  │ 'VALIDADO_ANALISTA' │
│   13    │ '159' │ '2026-11-20' │ 14  │ '8.50'  │ 'VALIDADO_ANALISTA' │
│   14    │ '164' │ '2026-11-21' │ 15  │ '8.00'  │ 'VALIDADO_ANALISTA' │
│   15    │ '183' │ '2026-11-24' │ 17  │ '8.00'  │ 'VALIDADO_ANALISTA' │
└─────────┴───────┴──────────────┴─────┴─────────┴─────────────────────┘
```
**Resultado:** Cuadratura 1:1 absoluta. El Lunes 09/11 pasa a ser Día 4 (igual que en PMO) y el Martes 24/11 (Hoy) queda como Día 17, coincidiendo exactamente con la PMO.

---

## 6. Protocolo de Respuesta al Usuario
El usuario en la plataforma web (Kanban y PMO) puede pulsar F5 o refrescar la vista del negocio `GSP-2611-00007` (METTCO):
* La tabla de Reportes Diarios de Izaje ya no muestra el registro fantasma del sábado 07/11.
* Los días correlativos (`Día 4`, `Día 5`, `Día 6`, etc.) coinciden con los números del Ribbon de la PMO.
* Ninguna hora trabajada, valorización ni firma de operador/cliente fue alterada.

---

## 7. Solución Estructural de Fondo (Arquitectura Cero Parches)

1. **Nivel 1 (Origen del dato):**
   En `reportDiarioController.js:iniciarReporte`, calcular `dia_correlativo` cruzando la fecha con `getCalendarioCompletoRibbon`. Impedir la apertura de reportes en días con `dias_laborales_override = false`.
2. **Nivel 2 (Lógica Intermedia en `controlVivoController.js:TOGGLE_DIA_LABORAL`):**
   Al cambiar un día a `es_laboral = false`, comprobar si existe un reporte en esa fecha:
   * Si tiene 0 horas y no está en EDP: archivarlo en `tedp_reporte_avance_anulados` y reindexar los reportes posteriores de la OT automáticamente.
   * Si tiene horas operadas (> 0): rechazar la acción con error descriptivo (Fail-closed).
3. **Nivel 3 (Integridad de Base de Datos):**
   Institucionalizar la tabla `tedp_reporte_avance_anulados` para que ningún reporte con sello FES sea destruido físicamente, garantizando trazabilidad y auditoría.
4. **Nivel 4 (Vistas y Consolidación):**
   En `reportDiarioController.js:getReportsPorProyecto`, excluir permanentemente registros anulados (`WHERE COALESCE(estado_reporte, '') != 'ANULADO'`).
