-- =============================================================================
-- MIGRACIÓN DDL IDEMPOTENTE: REQ-1249 (TAL-01 y TAL-05)
-- Esquema objetivo: sch_leangsp (DEV)
-- Fecha: 2026-12-12
-- =============================================================================

SET search_path TO sch_leangsp, public;

ALTER TABLE tequ_equipo
    ADD COLUMN IF NOT EXISTS fecha_ajuste_medidor_manual TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS id_user_ajuste_medidor BIGINT NULL;

CREATE TABLE IF NOT EXISTS tmnt_equipo_medidor_log (
    id_medidor_log              BIGSERIAL PRIMARY KEY,
    id_empresa                  BIGINT NOT NULL DEFAULT 9,
    id_equipo                   BIGINT NOT NULL REFERENCES tequ_equipo(id_equipo) ON DELETE CASCADE,
    horometro_grua_anterior     NUMERIC(12,2) NULL,
    horometro_grua_nuevo        NUMERIC(12,2) NULL,
    horometro_chasis_anterior   NUMERIC(12,2) NULL,
    horometro_chasis_nuevo      NUMERIC(12,2) NULL,
    odometro_anterior           NUMERIC(12,2) NULL,
    odometro_nuevo              NUMERIC(12,2) NULL,
    es_rectificacion_baja       BOOLEAN NOT NULL DEFAULT false,
    motivo                      TEXT NOT NULL,
    id_user                     BIGINT NOT NULL,
    nombre_usuario              VARCHAR(150) NOT NULL,
    fecha_registro              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tmnt_medidor_log_equipo
    ON tmnt_equipo_medidor_log (id_equipo, fecha_registro DESC);

GRANT ALL PRIVILEGES ON TABLE tmnt_equipo_medidor_log TO usr_leangsp, usrpglgbl;
GRANT USAGE, SELECT ON SEQUENCE tmnt_equipo_medidor_log_id_medidor_log_seq TO usr_leangsp, usrpglgbl;
