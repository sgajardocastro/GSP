-- =============================================================================
-- MIGRACIÓN DDL ADITIVA E IDEMPOTENTE: SPEC-088 §6.18 + SPEC-105 §14 (REQ-1273)
-- Tabla relacional 1:1 tequ_log_desplazamiento_rrhh (propietario usr_leangsp,
-- sin requerir superusuario postgres ni root SSH) + catálogo tpar_tarifa_operador.
-- Cero prefijos de esquema hardcodeados (resuelto por search_path del ambiente).
-- =============================================================================

CREATE TABLE IF NOT EXISTS tequ_log_desplazamiento_rrhh (
  id_log_desplazamiento BIGINT PRIMARY KEY REFERENCES tequ_log_desplazamiento(id_log_desplazamiento) ON DELETE CASCADE,
  id_proyecto INTEGER NOT NULL REFERENCES tpry_proyecto(id_proyecto) ON DELETE CASCADE,
  id_rel_equipo INTEGER NULL,
  origen_registro VARCHAR(20) NOT NULL DEFAULT 'PWA_V1',
  client_uuid VARCHAR(64) NULL,
  id_viaje_padre BIGINT NULL REFERENCES tequ_log_desplazamiento(id_log_desplazamiento) ON DELETE SET NULL,
  orden_tramo INTEGER NOT NULL DEFAULT 1,
  origen_tipo VARCHAR(30) NULL,
  origen_nombre VARCHAR(160) NULL,
  destino_tipo VARCHAR(30) NULL,
  destino_nombre VARCHAR(160) NULL,
  fecha_operativa DATE NULL,
  fecha_salida_efectiva TIMESTAMPTZ NULL,
  fecha_llegada_efectiva TIMESTAMPTZ NULL,
  colacion_minutos INTEGER NOT NULL DEFAULT 0,
  horas_viaje_reales NUMERIC(6,2) NULL,
  es_madrugada_nocturno BOOLEAN NOT NULL DEFAULT false,
  folio_fisico VARCHAR(7) NULL,
  id_doc_respaldo BIGINT NULL,
  horas_viaje_pagar NUMERIC(6,2) NULL,
  valor_hora_chofer INTEGER NULL,
  viatico_monto_clp INTEGER NULL,
  obs_rrhh TEXT NULL,
  validado_rrhh BOOLEAN NOT NULL DEFAULT false,
  id_user_validador_rrhh INTEGER NULL,
  fecha_validacion_rrhh TIMESTAMPTZ NULL,
  codigo_fes_rrhh VARCHAR(64) NULL,
  anulado BOOLEAN NOT NULL DEFAULT false,
  motivo_anulacion TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_tequ_log_desp_rrhh_proy_fecha
  ON tequ_log_desplazamiento_rrhh (id_proyecto, fecha_operativa)
  WHERE anulado = false;

CREATE INDEX IF NOT EXISTS idx_tequ_log_desp_rrhh_padre
  ON tequ_log_desplazamiento_rrhh (id_viaje_padre)
  WHERE id_viaje_padre IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_tequ_log_desp_rrhh_client_uuid
  ON tequ_log_desplazamiento_rrhh (client_uuid)
  WHERE client_uuid IS NOT NULL;

-- Catálogo SSOT de tarifa base para Chofer de Transporte / Cama Baja
INSERT INTO tpar_tarifa_operador (id_tarifa_operador, categoria_equipo, toneladas, valor_hora, activo, fecha_actualizacion)
SELECT COALESCE((SELECT MAX(id_tarifa_operador) FROM tpar_tarifa_operador), 0) + 1,
       'TRACTOCAMION / CAMA BAJA', 0.00, 7000.00, true, NOW()
WHERE NOT EXISTS (
  SELECT 1 FROM tpar_tarifa_operador WHERE UPPER(categoria_equipo) = 'TRACTOCAMION / CAMA BAJA'
);

-- Backfill idempotente no destructivo para viajes existentes
INSERT INTO tequ_log_desplazamiento_rrhh (
  id_log_desplazamiento,
  id_proyecto,
  origen_registro,
  orden_tramo,
  fecha_salida_efectiva,
  fecha_llegada_efectiva,
  fecha_operativa
)
SELECT
  d.id_log_desplazamiento,
  d.id_proyecto,
  'PWA_V1',
  1,
  CASE WHEN d.tipo_trayecto = 'RETORNO'
    THEN COALESCE(d.fecha_salida_faena, d.fecha_salida_patio)
    ELSE COALESCE(d.fecha_salida_patio, d.fecha_salida_faena)
  END,
  CASE WHEN d.tipo_trayecto = 'RETORNO'
    THEN COALESCE(d.fecha_llegada_patio, d.fecha_llegada_faena)
    ELSE COALESCE(d.fecha_llegada_faena, d.fecha_llegada_patio)
  END,
  (COALESCE(d.fecha_salida_patio, d.fecha_salida_faena, d.fecha_llegada_faena, d.fecha_llegada_patio, d.fecha_programada, d.fecha_registro) AT TIME ZONE 'America/Santiago')::date
FROM tequ_log_desplazamiento d
WHERE d.id_proyecto IS NOT NULL
ON CONFLICT (id_log_desplazamiento) DO NOTHING;
