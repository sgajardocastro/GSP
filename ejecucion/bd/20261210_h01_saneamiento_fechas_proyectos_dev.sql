-- Datafix H-01 (REQ-1241 / DEV-09) — SOLO DEV (sch_leangsp)
-- Saneamiento determinista e idempotente de fechas en sch_leangsp.tpry_proyecto:
--   1. Prevalencia relacional de tpry_rel_equipo cuando id_proyecto_estado >= 5
--   2. Sincronización desde crm_v1 (fecha_hora_inicio, fecha_tentativa, lineas_servicio[0]) cuando estado < 5 o sin relacional
--   3. Invariante universal fecha_plan_fin >= fecha_plan_ini

BEGIN;

CREATE TABLE IF NOT EXISTS sch_leangsp.tmp_backup_h01_fechas_20261210 AS
SELECT id_proyecto, codi_proyecto, id_proyecto_estado, fecha_plan_ini, fecha_plan_fin, fecha_creacion, NOW() AS backed_up_at
FROM sch_leangsp.tpry_proyecto
WHERE (fecha_plan_ini IS NOT NULL AND (fecha_plan_fin IS NULL OR fecha_plan_fin < fecha_plan_ini))
   OR (fecha_plan_ini IS NULL AND (
        substring(json_field->'crm_v1'->>'fecha_hora_inicio' from '^(20[2-3][0-9]-[0-1][0-9]-[0-3][0-9])') IS NOT NULL
     OR substring(json_field->'crm_v1'->>'fecha_tentativa' from '^(20[2-3][0-9]-[0-1][0-9]-[0-3][0-9])') IS NOT NULL
     OR substring(json_field->'crm_v1'->'lineas_servicio'->0->>'fecha_plan_ini' from '^(20[2-3][0-9]-[0-1][0-9]-[0-3][0-9])') IS NOT NULL
   ))
   OR id_proyecto IN (230, 222, 240, 238, 237, 233, 232, 241, 236, 194, 99, 98);

-- 1. Estado >= 5 con filas activas en tpry_rel_equipo -> prevalece rango relacional
WITH rel_rango AS (
  SELECT re.id_proyecto,
         MIN(re.fecha_plan_ini)::date AS min_ini,
         GREATEST(MAX(COALESCE(re.fecha_plan_fin, re.fecha_plan_ini))::date, MIN(re.fecha_plan_ini)::date) AS max_fin
  FROM sch_leangsp.tpry_rel_equipo re
  WHERE COALESCE(re.activo, true) = true
    AND COALESCE(re.estado_real, 'PROGRAMADO') NOT IN ('CANCELADO', 'REEMPLAZADO')
    AND re.fecha_plan_ini IS NOT NULL
  GROUP BY re.id_proyecto
)
UPDATE sch_leangsp.tpry_proyecto p
SET fecha_plan_ini = r.min_ini,
    fecha_plan_fin = r.max_fin,
    fecha_modificacion = NOW()
FROM rel_rango r
WHERE p.id_proyecto = r.id_proyecto
  AND p.id_proyecto_estado >= 5
  AND p.id_proyecto_estado < 99
  AND (p.fecha_plan_ini IS DISTINCT FROM r.min_ini OR p.fecha_plan_fin IS DISTINCT FROM r.max_fin);

-- 2. Estado < 5 (o sin tpry_rel_equipo activa): sincronizar desde crm_v1
WITH crm_fechas AS (
  SELECT p.id_proyecto,
         COALESCE(
           substring(p.json_field->'crm_v1'->>'fecha_hora_inicio' from '^(20[2-3][0-9]-[0-1][0-9]-[0-3][0-9])'),
           substring(p.json_field->'crm_v1'->>'fecha_tentativa' from '^(20[2-3][0-9]-[0-1][0-9]-[0-3][0-9])'),
           substring(p.json_field->'crm_v1'->'lineas_operativas_vigentes'->0->>'fecha_plan_ini' from '^(20[2-3][0-9]-[0-1][0-9]-[0-3][0-9])'),
           substring(p.json_field->'crm_v1'->'lineas_servicio'->0->>'fecha_plan_ini' from '^(20[2-3][0-9]-[0-1][0-9]-[0-3][0-9])')
         )::date AS crm_ini,
         COALESCE(
           substring(p.json_field->'crm_v1'->>'fecha_hora_termino' from '^(20[2-3][0-9]-[0-1][0-9]-[0-3][0-9])'),
           substring(p.json_field->'crm_v1'->'lineas_operativas_vigentes'->0->>'fecha_plan_fin' from '^(20[2-3][0-9]-[0-1][0-9]-[0-3][0-9])'),
           substring(p.json_field->'crm_v1'->'lineas_servicio'->0->>'fecha_plan_fin' from '^(20[2-3][0-9]-[0-1][0-9]-[0-3][0-9])')
         )::date AS crm_fin
  FROM sch_leangsp.tpry_proyecto p
  WHERE p.id_proyecto_estado < 99
    AND (
      p.id_proyecto_estado < 5
      OR NOT EXISTS (
        SELECT 1 FROM sch_leangsp.tpry_rel_equipo re
        WHERE re.id_proyecto = p.id_proyecto
          AND COALESCE(re.activo, true) = true
          AND COALESCE(re.estado_real, 'PROGRAMADO') NOT IN ('CANCELADO', 'REEMPLAZADO')
          AND re.fecha_plan_ini IS NOT NULL
      )
    )
)
UPDATE sch_leangsp.tpry_proyecto p
SET fecha_plan_ini = cf.crm_ini,
    fecha_plan_fin = GREATEST(COALESCE(cf.crm_fin, CASE WHEN p.fecha_plan_fin >= cf.crm_ini THEN p.fecha_plan_fin ELSE cf.crm_ini END, cf.crm_ini), cf.crm_ini),
    fecha_modificacion = NOW()
FROM crm_fechas cf
WHERE p.id_proyecto = cf.id_proyecto
  AND cf.crm_ini IS NOT NULL
  AND (
    p.fecha_plan_ini IS DISTINCT FROM cf.crm_ini
    OR p.fecha_plan_fin IS NULL
    OR p.fecha_plan_fin < cf.crm_ini
  );

-- 3. Invariante universal fecha_plan_fin >= fecha_plan_ini
UPDATE sch_leangsp.tpry_proyecto
SET fecha_plan_fin = fecha_plan_ini,
    fecha_modificacion = NOW()
WHERE fecha_plan_ini IS NOT NULL
  AND (fecha_plan_fin IS NULL OR fecha_plan_fin < fecha_plan_ini);

COMMIT;

-- Verificación empírica post-datafix
SELECT
  COUNT(*) FILTER (WHERE fecha_plan_ini IS NOT NULL AND fecha_plan_fin < fecha_plan_ini) AS restantes_fin_menor_ini,
  COUNT(*) FILTER (WHERE fecha_plan_ini IS NOT NULL AND fecha_plan_fin IS NULL) AS restantes_fin_null,
  COUNT(*) FILTER (
    WHERE id_proyecto_estado < 5
      AND id_proyecto_estado < 99
      AND fecha_plan_ini IS NULL
      AND COALESCE(
        substring(json_field->'crm_v1'->>'fecha_hora_inicio' from '^(20[2-3][0-9]-[0-1][0-9]-[0-3][0-9])'),
        substring(json_field->'crm_v1'->>'fecha_tentativa' from '^(20[2-3][0-9]-[0-1][0-9]-[0-3][0-9])'),
        substring(json_field->'crm_v1'->'lineas_servicio'->0->>'fecha_plan_ini' from '^(20[2-3][0-9]-[0-1][0-9]-[0-3][0-9])')
      ) IS NOT NULL
  ) AS restantes_sin_sync_crm
FROM sch_leangsp.tpry_proyecto;

SELECT id_proyecto, codi_proyecto, id_proyecto_estado, fecha_plan_ini, fecha_plan_fin
FROM sch_leangsp.tpry_proyecto
WHERE id_proyecto IN (230, 222, 240, 238, 237, 233, 232, 241, 236, 194, 99, 98)
ORDER BY id_proyecto DESC;
