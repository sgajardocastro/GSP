-- Migración idempotente PROD: SPEC-022 §10 (REQ-1230)
-- Agrega uid_linea_comercial y rol_nodo en sch_leangsp_prod.tpry_rel_equipo
-- para resolver error 42703 en guardarAsignacionOperativa (PM2 ID 13).

ALTER TABLE sch_leangsp_prod.tpry_rel_equipo
  ADD COLUMN IF NOT EXISTS uid_linea_comercial VARCHAR(80),
  ADD COLUMN IF NOT EXISTS rol_nodo VARCHAR(30) DEFAULT 'RAIZ';

CREATE INDEX IF NOT EXISTS idx_tpry_rel_equipo_proy_uid_linea
  ON sch_leangsp_prod.tpry_rel_equipo (id_proyecto, uid_linea_comercial);
