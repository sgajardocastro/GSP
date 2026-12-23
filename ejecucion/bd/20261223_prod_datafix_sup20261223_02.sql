-- =============================================================================
-- DATAFIX PREPARADO PARA PRODUCCIÓN (SUP-20261223-02 / REQ-1273 — SPEC-088 §6.17)
-- IMPORTANTE: NO EJECUTAR SIN AUTORIZACIÓN EXPLÍCITA Y CREDENCIAL NO-ROOT CON
-- PRIVILEGIO SOBRE EL ESQUEMA ACTIVO (SET search_path TO <esquema_prod>, public).
-- Cero prefijos de esquema hardcodeados (Artículo 5 AGENTS.md).
-- =============================================================================

BEGIN;

-- 1. Respaldo previo de seguridad sobre registros candidatos
CREATE TABLE IF NOT EXISTS _bak_sup20261223_02_prod_reporte_avance AS
SELECT r.*
FROM tedp_reporte_avance r
WHERE r.id_proyecto = 338
   OR r.id_proyecto IN (
     SELECT DISTINCT sub.id_proyecto
     FROM (
       SELECT ra.id_proyecto,
              ra.dia_correlativo,
              ROW_NUMBER() OVER (
                PARTITION BY ra.id_proyecto, COALESCE(ra.id_equipo, 0)
                ORDER BY ra.fecha_reporte::date ASC, ra.id_reporte_avance ASC
              ) AS esperado
       FROM tedp_reporte_avance ra
       WHERE COALESCE(ra.estado_reporte, '') <> 'ANULADO'
         AND (ra.token_report IS NULL OR ra.token_report NOT LIKE 'FLT-%')
     ) sub
     WHERE sub.dia_correlativo <> sub.esperado
   );

-- 2. Anular duplicado fantasma #941 (CERRADO_POR_DEFECTO, 0.00h, 2026-12-22) en OT GSP-2612-00186 (id_proyecto = 338)
UPDATE tedp_reporte_avance
SET estado_reporte = 'ANULADO',
    ajustes_analista = COALESCE(ajustes_analista, '{}'::jsonb) || jsonb_build_object(
      'anulado_datafix', 'SUP-20261223-02',
      'motivo_anulacion', 'Duplicado CERRADO_POR_DEFECTO 0.00h en 2026-12-22 coexistente con report validado #940',
      'fecha_anulacion', NOW()
    )
WHERE id_proyecto = 338
  AND id_reporte_avance = 941
  AND estado_reporte = 'CERRADO_POR_DEFECTO'
  AND id_edp IS NULL;

-- 3. Renumeración cronológica 1..N ESTRICTAMENTE sobre grupos (id_proyecto, id_equipo) con CERO reports en EDP activo
WITH grupos_libres AS (
  SELECT ra.id_proyecto, COALESCE(ra.id_equipo, 0) AS eq_key
  FROM tedp_reporte_avance ra
  WHERE COALESCE(ra.estado_reporte, '') <> 'ANULADO'
    AND (ra.token_report IS NULL OR ra.token_report NOT LIKE 'FLT-%')
  GROUP BY ra.id_proyecto, COALESCE(ra.id_equipo, 0)
  HAVING COUNT(*) FILTER (
    WHERE ra.id_edp IS NOT NULL
       OR EXISTS (
         SELECT 1 FROM tedp_estado_pago_reporte epr
         JOIN tedp_estado_pago ep ON ep.id_edp = epr.id_edp
         WHERE epr.id_reporte_avance = ra.id_reporte_avance
           AND COALESCE(ep.estado_edp, '') <> 'ANULADO'
       )
  ) = 0
),
desfasados AS (
  SELECT ra.id_reporte_avance,
         ra.id_proyecto,
         COALESCE(ra.id_equipo, 0) AS eq_key,
         ra.dia_correlativo,
         ROW_NUMBER() OVER (
           PARTITION BY ra.id_proyecto, COALESCE(ra.id_equipo, 0)
           ORDER BY ra.fecha_reporte::date ASC, ra.id_reporte_avance ASC
         ) AS nuevo_dia
  FROM tedp_reporte_avance ra
  JOIN grupos_libres gl ON gl.id_proyecto = ra.id_proyecto AND gl.eq_key = COALESCE(ra.id_equipo, 0)
  WHERE COALESCE(ra.estado_reporte, '') <> 'ANULADO'
    AND (ra.token_report IS NULL OR ra.token_report NOT LIKE 'FLT-%')
),
a_mover AS (
  SELECT DISTINCT id_proyecto, eq_key FROM desfasados WHERE dia_correlativo <> nuevo_dia
),
neg AS (
  UPDATE tedp_reporte_avance r
  SET dia_correlativo = -r.id_reporte_avance
  FROM a_mover am
  WHERE r.id_proyecto = am.id_proyecto
    AND COALESCE(r.id_equipo, 0) = am.eq_key
    AND COALESCE(r.estado_reporte, '') <> 'ANULADO'
    AND (r.token_report IS NULL OR r.token_report NOT LIKE 'FLT-%')
  RETURNING r.id_reporte_avance
)
UPDATE tedp_reporte_avance r2
SET dia_correlativo = d.nuevo_dia,
    id_doc_pdf = CASE WHEN r2.dia_correlativo <> d.nuevo_dia THEN NULL ELSE r2.id_doc_pdf END
FROM desfasados d
JOIN a_mover am ON am.id_proyecto = d.id_proyecto AND am.eq_key = d.eq_key
WHERE r2.id_reporte_avance = d.id_reporte_avance;

COMMIT;
