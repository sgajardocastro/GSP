-- ============================================================================
-- MIGRACIÓN DDL IDEMPOTENTE DEV — SPEC-088 §6.11 & §6.12 (REQ-1236, REQ-1237)
-- Esquema objetivo: sch_leangsp (DEV exclusivamente)
-- Fecha: 2026-12-10
-- Alcance:
--   1. folio_fisico VARCHAR(7) para trazabilidad de talonario en papel
--   2. horometro_superestructura_ini / fin NUMERIC(10,2) para separar Chasis vs. Superestructura
-- ============================================================================

ALTER TABLE sch_leangsp.tedp_reporte_avance
  ADD COLUMN IF NOT EXISTS folio_fisico VARCHAR(7),
  ADD COLUMN IF NOT EXISTS horometro_superestructura_ini NUMERIC(10,2),
  ADD COLUMN IF NOT EXISTS horometro_superestructura_fin NUMERIC(10,2);

COMMENT ON COLUMN sch_leangsp.tedp_reporte_avance.folio_fisico IS 'Folio impreso en el reporte físico de papel (máx. 7 caracteres, REQ-1236 / DEV-07)';
COMMENT ON COLUMN sch_leangsp.tedp_reporte_avance.horometro_superestructura_ini IS 'Horómetro inicial de superestructura / grúa independiente del chasis (REQ-1237 / DEV-08)';
COMMENT ON COLUMN sch_leangsp.tedp_reporte_avance.horometro_superestructura_fin IS 'Horómetro final de superestructura / grúa independiente del chasis (REQ-1237 / DEV-08)';
