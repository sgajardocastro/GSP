-- ============================================================================
-- MIGRACIÓN DDL IDEMPOTENTE DEV — SPEC-016 §31 (REQ-1238)
-- Esquema objetivo: sch_leangsp (DEV exclusivamente)
-- Fecha: 2026-12-10
-- Alcance:
--   1. Desacople relacional en tpry_proyecto:
--      - observaciones_cotizacion (Público / Cliente - PDF Cotización)
--      - comentario_interno_comercial (Privado Comercial)
--   2. Tabla relacional tpry_proyecto_bitacora (Bitácora General Heredable E2E)
-- ============================================================================

BEGIN;

ALTER TABLE sch_leangsp.tpry_proyecto
  ADD COLUMN IF NOT EXISTS observaciones_cotizacion TEXT,
  ADD COLUMN IF NOT EXISTS comentario_interno_comercial TEXT;

COMMENT ON COLUMN sch_leangsp.tpry_proyecto.observaciones_cotizacion IS 'Observaciones formales visibles para el cliente e impresas en el PDF de cotización (SPEC-016 §31 / REQ-1238)';
COMMENT ON COLUMN sch_leangsp.tpry_proyecto.comentario_interno_comercial IS 'Comentario interno exclusivo de uso comercial; nunca impreso en PDF ni expuesto al cliente (SPEC-016 §31 / REQ-1238)';

CREATE TABLE IF NOT EXISTS sch_leangsp.tpry_proyecto_bitacora (
  id_bitacora BIGSERIAL PRIMARY KEY,
  id_proyecto INTEGER NOT NULL REFERENCES sch_leangsp.tpry_proyecto(id_proyecto) ON DELETE CASCADE,
  id_user INTEGER REFERENCES sch_leangsp.tsec_users(id_user),
  usuario_nombre VARCHAR(180) NOT NULL,
  rol_usuario VARCHAR(80),
  etapa_proceso VARCHAR(40) NOT NULL DEFAULT 'PREVENTA',
  tipo_registro VARCHAR(30) NOT NULL DEFAULT 'COMENTARIO',
  categoria VARCHAR(40) NOT NULL DEFAULT 'GENERAL',
  mensaje TEXT NOT NULL,
  metadatos_json JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tpry_proyecto_bitacora_proy_fecha
  ON sch_leangsp.tpry_proyecto_bitacora (id_proyecto, created_at DESC);

COMMENT ON TABLE sch_leangsp.tpry_proyecto_bitacora IS 'Bitácora General Heredable E2E (Preventa -> OT -> Ejecución -> Cierre) compartida entre Comercial, Operaciones y PMO (SPEC-016 §31 / REQ-1238)';

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE sch_leangsp.tpry_proyecto_bitacora TO usr_leangsp;
GRANT USAGE, SELECT ON SEQUENCE sch_leangsp.tpry_proyecto_bitacora_id_bitacora_seq TO usr_leangsp;

COMMIT;
