-- ==============================================================================
-- MIGRACION DEV (REQ-1240 / SPEC-016 §33)
-- Gestión y Carga Digital de Visitas Técnicas Manuales (LG-Storage / Cero Base64)
-- Esquema objetivo EXCLUSIVO: sch_leangsp (DEV)
-- Fecha: 2026-12-10
-- ==============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS sch_leangsp.tpry_visita_manual (
  id_visita_manual      SERIAL PRIMARY KEY,
  id_proyecto           INTEGER NOT NULL REFERENCES sch_leangsp.tpry_proyecto(id_proyecto) ON DELETE CASCADE,
  id_survey_referencia  INTEGER NULL REFERENCES sch_leangsp.tsrv_survey(id_survey) ON DELETE SET NULL,
  fecha_visita          DATE NOT NULL DEFAULT CURRENT_DATE,
  id_user_inspector     INTEGER NULL REFERENCES sch_leangsp.tsec_users(id_user) ON DELETE SET NULL,
  inspector_nombre      VARCHAR(180) NOT NULL,
  observaciones         TEXT NULL,
  origen_carga          VARCHAR(40) NOT NULL DEFAULT 'CONTROL_FLOTA',
  id_doc_pdf            INTEGER NOT NULL REFERENCES sch_leangsp.tfmg_file(id_doc),
  id_doc_foto_1         INTEGER NULL REFERENCES sch_leangsp.tfmg_file(id_doc),
  id_doc_foto_2         INTEGER NULL REFERENCES sch_leangsp.tfmg_file(id_doc),
  id_doc_foto_3         INTEGER NULL REFERENCES sch_leangsp.tfmg_file(id_doc),
  id_user_carga         INTEGER NULL REFERENCES sch_leangsp.tsec_users(id_user) ON DELETE SET NULL,
  usuario_carga_nombre  VARCHAR(180) NULL,
  activo                BOOLEAN NOT NULL DEFAULT true,
  id_user_baja          INTEGER NULL REFERENCES sch_leangsp.tsec_users(id_user) ON DELETE SET NULL,
  fecha_baja            TIMESTAMPTZ NULL,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_visita_manual_pdf_positivo CHECK (id_doc_pdf > 0)
);

CREATE INDEX IF NOT EXISTS idx_tpry_visita_manual_proyecto
  ON sch_leangsp.tpry_visita_manual (id_proyecto, activo, fecha_visita DESC);

COMMIT;
