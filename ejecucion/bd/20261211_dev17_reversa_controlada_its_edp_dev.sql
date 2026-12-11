-- ============================================================================
-- DEV-17: Reversión Controlada y Auditable de ITS y EDP (SPEC-046 §15 / SPEC-038 §16)
-- Ambiente: EXCLUSIVO DEV (sch_leangsp)
-- Fecha: 2026-12-11
-- Migración 100% Idempotente
-- ============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS sch_leangsp.tcfg_reversa_documento_log (
  id_reversa             BIGSERIAL PRIMARY KEY,
  tipo_documento         VARCHAR(30) NOT NULL CHECK (tipo_documento IN ('ITS', 'EDP', 'EDP_DTE')),
  id_proyecto            INTEGER NOT NULL REFERENCES sch_leangsp.tpry_proyecto(id_proyecto) ON DELETE RESTRICT,
  id_its                 BIGINT NULL REFERENCES sch_leangsp.tits_informe_termino(id_its) ON DELETE SET NULL,
  id_edp                 BIGINT NULL REFERENCES sch_leangsp.tedp_estado_pago(id_edp) ON DELETE SET NULL,
  folio_documento        VARCHAR(80) NOT NULL,
  nivel_reversa          VARCHAR(40) NOT NULL,
  estado_anterior        VARCHAR(40) NOT NULL,
  estado_nuevo           VARCHAR(40) NOT NULL,
  motivo                 TEXT NOT NULL,
  id_user_ejecutor       INTEGER NOT NULL REFERENCES sch_leangsp.tsec_users(id_user),
  nombre_ejecutor        VARCHAR(180) NOT NULL,
  email_ejecutor         VARCHAR(180) NULL,
  codigo_fes_reversa     VARCHAR(100) NOT NULL,
  snapshot_firmas_prev   JSONB NOT NULL DEFAULT '{}'::jsonb,
  notificacion_correo_ok BOOLEAN NOT NULL DEFAULT false,
  destinatarios_correo   TEXT NULL,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tcfg_reversa_doc_proy
  ON sch_leangsp.tcfg_reversa_documento_log (id_proyecto, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_tcfg_reversa_doc_its
  ON sch_leangsp.tcfg_reversa_documento_log (id_its, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_tcfg_reversa_doc_edp
  ON sch_leangsp.tcfg_reversa_documento_log (id_edp, created_at DESC);

COMMIT;
