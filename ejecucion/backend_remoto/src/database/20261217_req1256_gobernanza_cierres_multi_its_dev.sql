-- =============================================================================
-- MIGRACIÓN DDL SQL: REQ-1256 — Gobernanza "Cero Cierres Autónomos",
-- Multi-Ciclo ITS (PARCIAL / MENSUAL / DEFINITIVO) y Rango de Fechas
-- ESQUEMA: sch_leangsp (DEV)
-- FECHA: 17/12/2026
-- =============================================================================

ALTER TABLE sch_leangsp.tits_informe_termino
  ADD COLUMN IF NOT EXISTS modalidad_cierre VARCHAR(30) NOT NULL DEFAULT 'PARCIAL_MENSUAL',
  ADD COLUMN IF NOT EXISTS ciclo_correlativo INT NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS periodo_inicio DATE NULL,
  ADD COLUMN IF NOT EXISTS periodo_fin DATE NULL,
  ADD COLUMN IF NOT EXISTS es_consolidado_mensual BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE sch_leangsp.tits_informe_termino
  DROP CONSTRAINT IF EXISTS tits_informe_termino_modalidad_cierre_check;

ALTER TABLE sch_leangsp.tits_informe_termino
  ADD CONSTRAINT tits_informe_termino_modalidad_cierre_check
  CHECK (modalidad_cierre IN ('PARCIAL', 'MENSUAL', 'PARCIAL_MENSUAL', 'DEFINITIVO'));

CREATE INDEX IF NOT EXISTS idx_tits_informe_proy_ciclo
  ON sch_leangsp.tits_informe_termino(id_proyecto, ciclo_correlativo DESC, id_its DESC);

WITH ranked AS (
  SELECT id_its,
         ROW_NUMBER() OVER (PARTITION BY id_proyecto ORDER BY id_its ASC) AS rn
  FROM sch_leangsp.tits_informe_termino
)
UPDATE sch_leangsp.tits_informe_termino t
SET ciclo_correlativo = r.rn
FROM ranked r
WHERE t.id_its = r.id_its
  AND t.ciclo_correlativo IS DISTINCT FROM r.rn;
