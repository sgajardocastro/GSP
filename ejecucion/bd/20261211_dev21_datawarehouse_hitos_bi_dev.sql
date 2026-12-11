-- ==============================================================================
-- MIGRACION DEV-21 (REQ-1243): DATA WAREHOUSE O2C Y RELOJ DE HITOS DE PROCESO BI
-- Ambiente: SOLO DEV (esquema activo via search_path)
-- Regla Art. 5 AGENTS.md: Cero esquemas hardcodeados en sentencias SQL
-- ==============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS tpry_hito_proceso (
  id_hito BIGSERIAL PRIMARY KEY,
  id_proyecto INTEGER NOT NULL REFERENCES tpry_proyecto(id_proyecto) ON DELETE CASCADE,
  codigo_hito VARCHAR(50) NOT NULL,
  estado_anterior INTEGER NULL,
  estado_nuevo INTEGER NULL,
  id_user INTEGER NULL,
  origen VARCHAR(20) NOT NULL DEFAULT 'SISTEMA',
  metadatos JSONB NOT NULL DEFAULT '{}'::jsonb,
  fecha_hito TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_tpry_hito_origen CHECK (origen IN ('SISTEMA', 'BACKFILL'))
);

CREATE INDEX IF NOT EXISTS idx_tpry_hito_proceso_proy
  ON tpry_hito_proceso(id_proyecto, codigo_hito, fecha_hito ASC);

CREATE INDEX IF NOT EXISTS idx_tpry_hito_proceso_codigo
  ON tpry_hito_proceso(codigo_hito, fecha_hito DESC);

-- ==============================================================================
-- BACKFILL DETERMINISTA E IDEMPOTENTE DE PROYECTOS HISTORICOS
-- ==============================================================================

-- 1. OPORTUNIDAD_CREADA
INSERT INTO tpry_hito_proceso (id_proyecto, codigo_hito, estado_anterior, estado_nuevo, id_user, origen, metadatos, fecha_hito)
SELECT
  p.id_proyecto,
  'OPORTUNIDAD_CREADA',
  NULL,
  1,
  p.id_usuario_creacion,
  'BACKFILL',
  jsonb_build_object('fuente', 'tpry_proyecto.fecha_creacion'),
  COALESCE(p.fecha_creacion::timestamptz, p.fecha_modificacion, NOW())
FROM tpry_proyecto p
WHERE NOT EXISTS (
  SELECT 1 FROM tpry_hito_proceso h
  WHERE h.id_proyecto = p.id_proyecto AND h.codigo_hito = 'OPORTUNIDAD_CREADA'
);

-- 2. COTIZACION_ENVIADA (desde crm_v1.cotizaciones_historicas o tcot_historial_envio)
WITH envios_json AS (
  SELECT
    p.id_proyecto,
    MIN(
      CASE
        WHEN (ev->>'fecha_envio') ~ '^\d{4}-\d{2}-\d{2}' THEN (ev->>'fecha_envio')::timestamptz
        ELSE NULL
      END
    ) AS min_envio,
    COUNT(*) AS total_envios
  FROM tpry_proyecto p
  CROSS JOIN LATERAL jsonb_array_elements(
    CASE
      WHEN jsonb_typeof(p.json_field->'crm_v1'->'cotizaciones_historicas') = 'array'
        THEN p.json_field->'crm_v1'->'cotizaciones_historicas'
      ELSE '[]'::jsonb
    END
  ) AS cot
  CROSS JOIN LATERAL jsonb_array_elements(
    CASE
      WHEN jsonb_typeof(cot->'eventos_envio') = 'array' THEN cot->'eventos_envio'
      WHEN jsonb_typeof(cot->'evento_envio') = 'object' THEN jsonb_build_array(cot->'evento_envio')
      ELSE '[]'::jsonb
    END
  ) AS ev
  GROUP BY p.id_proyecto
)
INSERT INTO tpry_hito_proceso (id_proyecto, codigo_hito, estado_anterior, estado_nuevo, id_user, origen, metadatos, fecha_hito)
SELECT
  ej.id_proyecto,
  'COTIZACION_ENVIADA',
  1,
  2,
  NULL,
  'BACKFILL',
  jsonb_build_object('fuente', 'crm_v1.cotizaciones_historicas', 'total_envios_detectados', ej.total_envios),
  ej.min_envio
FROM envios_json ej
WHERE ej.min_envio IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM tpry_hito_proceso h
    WHERE h.id_proyecto = ej.id_proyecto AND h.codigo_hito = 'COTIZACION_ENVIADA'
  );

-- 3. PRIMER_RECURSO_ASIGNADO (MIN fecha_creacion de tpry_rel_equipo / tpry_rel_persona)
WITH rec_min AS (
  SELECT
    id_proyecto,
    MIN(fecha_creacion) AS primer_recurso_ts,
    MAX(fecha_creacion) AS ultimo_recurso_ts
  FROM (
    SELECT id_proyecto, fecha_creacion
    FROM tpry_rel_equipo
    WHERE fecha_creacion IS NOT NULL
      AND COALESCE(estado_real, 'PROGRAMADO') <> 'CANCELADO'
    UNION ALL
    SELECT id_proyecto, fecha_creacion
    FROM tpry_rel_persona
    WHERE fecha_creacion IS NOT NULL
      AND COALESCE(estado_real, 'PROGRAMADO') <> 'CANCELADO'
  ) u
  GROUP BY id_proyecto
)
INSERT INTO tpry_hito_proceso (id_proyecto, codigo_hito, estado_anterior, estado_nuevo, id_user, origen, metadatos, fecha_hito)
SELECT
  rm.id_proyecto,
  'PRIMER_RECURSO_ASIGNADO',
  NULL,
  NULL,
  NULL,
  'BACKFILL',
  jsonb_build_object('fuente', 'tpry_rel_equipo_persona.min_fecha_creacion'),
  rm.primer_recurso_ts
FROM rec_min rm
JOIN tpry_proyecto p ON p.id_proyecto = rm.id_proyecto
WHERE rm.primer_recurso_ts IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM tpry_hito_proceso h
    WHERE h.id_proyecto = rm.id_proyecto AND h.codigo_hito = 'PRIMER_RECURSO_ASIGNADO'
  );

-- 4. HANDOFF_OPERACIONES_E3 (para proyectos en estado 3..8)
WITH base_handoff AS (
  SELECT
    p.id_proyecto,
    p.id_proyecto_estado,
    p.fecha_creacion::timestamptz AS ts_creacion,
    p.fecha_modificacion AS ts_mod,
    (
      SELECT MAX(h.fecha_hito)
      FROM tpry_hito_proceso h
      WHERE h.id_proyecto = p.id_proyecto AND h.codigo_hito = 'COTIZACION_ENVIADA'
    ) AS ts_cot,
    (
      SELECT MIN(h.fecha_hito)
      FROM tpry_hito_proceso h
      WHERE h.id_proyecto = p.id_proyecto AND h.codigo_hito = 'PRIMER_RECURSO_ASIGNADO'
    ) AS ts_primer_rec
  FROM tpry_proyecto p
  WHERE p.id_proyecto_estado BETWEEN 3 AND 8
)
INSERT INTO tpry_hito_proceso (id_proyecto, codigo_hito, estado_anterior, estado_nuevo, id_user, origen, metadatos, fecha_hito)
SELECT
  bh.id_proyecto,
  'HANDOFF_OPERACIONES_E3',
  2,
  3,
  NULL,
  'BACKFILL',
  jsonb_build_object('fuente', 'reconstruccion_determinista_estado_3_8'),
  COALESCE(
    CASE
      WHEN bh.ts_cot IS NOT NULL AND bh.ts_primer_rec IS NOT NULL AND bh.ts_cot <= bh.ts_primer_rec THEN bh.ts_cot
      WHEN bh.ts_primer_rec IS NOT NULL THEN bh.ts_primer_rec
      WHEN bh.ts_cot IS NOT NULL THEN bh.ts_cot
      ELSE NULL
    END,
    bh.ts_creacion,
    bh.ts_mod,
    NOW()
  )
FROM base_handoff bh
WHERE NOT EXISTS (
  SELECT 1 FROM tpry_hito_proceso h
  WHERE h.id_proyecto = bh.id_proyecto AND h.codigo_hito = 'HANDOFF_OPERACIONES_E3'
);

-- 5. ASIGNACION_CONFIRMADA_E5 (para proyectos en estado 5..8)
WITH base_conf AS (
  SELECT
    p.id_proyecto,
    (
      SELECT MAX(u.fc)
      FROM (
        SELECT fecha_creacion AS fc FROM tpry_rel_equipo WHERE id_proyecto = p.id_proyecto AND COALESCE(estado_real, 'PROGRAMADO') NOT IN ('CANCELADO', 'REEMPLAZADO')
        UNION ALL
        SELECT fecha_creacion AS fc FROM tpry_rel_persona WHERE id_proyecto = p.id_proyecto AND COALESCE(estado_real, 'PROGRAMADO') NOT IN ('CANCELADO', 'REEMPLAZADO')
      ) u
    ) AS ts_max_rec,
    (
      SELECT MIN(COALESCE(fecha_inicio_servicio, fecha_registro))
      FROM tedp_reporte_avance r
      WHERE r.id_proyecto = p.id_proyecto AND COALESCE(r.estado_reporte, '') <> 'ANULADO'
    ) AS ts_primer_rep,
    (
      SELECT MIN(fecha_hito)
      FROM tpry_hito_proceso h
      WHERE h.id_proyecto = p.id_proyecto AND h.codigo_hito = 'HANDOFF_OPERACIONES_E3'
    ) AS ts_handoff,
    p.fecha_modificacion AS ts_mod
  FROM tpry_proyecto p
  WHERE p.id_proyecto_estado BETWEEN 5 AND 8
)
INSERT INTO tpry_hito_proceso (id_proyecto, codigo_hito, estado_anterior, estado_nuevo, id_user, origen, metadatos, fecha_hito)
SELECT
  bc.id_proyecto,
  'ASIGNACION_CONFIRMADA_E5',
  4,
  5,
  NULL,
  'BACKFILL',
  jsonb_build_object('fuente', 'reconstruccion_determinista_estado_5_8'),
  COALESCE(
    CASE
      WHEN bc.ts_max_rec IS NOT NULL AND bc.ts_primer_rep IS NOT NULL THEN LEAST(bc.ts_max_rec, bc.ts_primer_rep)
      ELSE COALESCE(bc.ts_max_rec, bc.ts_primer_rep)
    END,
    bc.ts_handoff,
    bc.ts_mod,
    NOW()
  )
FROM base_conf bc
WHERE NOT EXISTS (
  SELECT 1 FROM tpry_hito_proceso h
  WHERE h.id_proyecto = bc.id_proyecto AND h.codigo_hito = 'ASIGNACION_CONFIRMADA_E5'
);

-- 6. CERRADA_NO_GANADA_E99 (para proyectos en estado 99)
INSERT INTO tpry_hito_proceso (id_proyecto, codigo_hito, estado_anterior, estado_nuevo, id_user, origen, metadatos, fecha_hito)
SELECT
  p.id_proyecto,
  'CERRADA_NO_GANADA_E99',
  2,
  99,
  p.id_usuario_modificacion,
  'BACKFILL',
  jsonb_build_object(
    'fuente', 'tpry_proyecto.fecha_modificacion',
    'motivo', COALESCE(p.json_field->'crm_v1'->>'razon_no_asignada', p.json_field->'crm_v1'->>'motivo_desestimacion', '')
  ),
  COALESCE(p.fecha_modificacion, p.fecha_creacion::timestamptz, NOW())
FROM tpry_proyecto p
WHERE p.id_proyecto_estado = 99
  AND NOT EXISTS (
    SELECT 1 FROM tpry_hito_proceso h
    WHERE h.id_proyecto = p.id_proyecto AND h.codigo_hito = 'CERRADA_NO_GANADA_E99'
  );

-- 7. OC_CLIENTE_CARGADA (desde json_field.oc_v1 o ordenes_compra[0])
INSERT INTO tpry_hito_proceso (id_proyecto, codigo_hito, estado_anterior, estado_nuevo, id_user, origen, metadatos, fecha_hito)
SELECT
  p.id_proyecto,
  'OC_CLIENTE_CARGADA',
  p.id_proyecto_estado,
  p.id_proyecto_estado,
  NULL,
  'BACKFILL',
  jsonb_build_object(
    'fuente', 'json_field.oc_v1',
    'numero_oc', COALESCE(p.json_field->'oc_v1'->>'numero_oc', p.json_field->'ordenes_compra'->0->>'numero_oc', '')
  ),
  (COALESCE(
    p.json_field->'oc_v1'->>'fecha_registro',
    p.json_field->'ordenes_compra'->0->>'fecha_registro'
  ))::timestamptz
FROM tpry_proyecto p
WHERE COALESCE(
    p.json_field->'oc_v1'->>'fecha_registro',
    p.json_field->'ordenes_compra'->0->>'fecha_registro',
    ''
  ) ~ '^\d{4}-\d{2}-\d{2}'
  AND NOT EXISTS (
    SELECT 1 FROM tpry_hito_proceso h
    WHERE h.id_proyecto = p.id_proyecto AND h.codigo_hito = 'OC_CLIENTE_CARGADA'
  );

COMMIT;
