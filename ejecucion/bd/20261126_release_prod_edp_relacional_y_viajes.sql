-- ==============================================================================
-- RELEASE CANDIDATO PRODUCCION (NO EJECUTAR EN ESTE TURNO — SOLO SCRIPT CANDIDATO)
-- Migracion Relacional EDP (SPEC-141 + SPEC-038 INV-EDP-07..12),
-- Backfill Completo Grupo 1 (Solo JSON) + Grupo 2 (EDPs Relacionales),
-- Limpieza Controlada de Llaves EDP en tpry_proyecto.json_field
-- y Cierre Administrativo de Viajes Zombies (SPEC-029 INV-VIAJE-01)
--
-- Esquema objetivo EXCLUSIVO: sch_leangsp_prod (PRODUCCION)
-- Fecha: 2026-11-26
-- Garantias: 100% Transaccional (BEGIN ... COMMIT), Idempotente, Respaldo Previo y Fail-Closed
-- ==============================================================================

BEGIN;

-- ==============================================================================
-- 1. RESPALDO FISICO INMUTABLE PREVIO A MUTACION DDL / DML
-- ==============================================================================
CREATE TABLE IF NOT EXISTS sch_leangsp_prod._bak_20261126_tpry_proyecto AS
SELECT *, NOW() AS bak_created_at
FROM sch_leangsp_prod.tpry_proyecto;

CREATE TABLE IF NOT EXISTS sch_leangsp_prod._bak_20261126_tedp_estado_pago AS
SELECT *, NOW() AS bak_created_at
FROM sch_leangsp_prod.tedp_estado_pago;

CREATE TABLE IF NOT EXISTS sch_leangsp_prod._bak_20261126_tedp_estado_pago_detalle AS
SELECT *, NOW() AS bak_created_at
FROM sch_leangsp_prod.tedp_estado_pago_detalle;

CREATE TABLE IF NOT EXISTS sch_leangsp_prod._bak_20261126_tequ_log_desplazamiento AS
SELECT *, NOW() AS bak_created_at
FROM sch_leangsp_prod.tequ_log_desplazamiento;

-- ==============================================================================
-- 2. DDL IDEMPOTENTE (SPEC-141 + SPEC-038 + SPEC-142) SOBRE sch_leangsp_prod
-- ==============================================================================

-- 2.1 Nuevas columnas relacionales en sch_leangsp_prod.tedp_estado_pago
ALTER TABLE sch_leangsp_prod.tedp_estado_pago
  ADD COLUMN IF NOT EXISTS naturaleza_edp VARCHAR(20) NOT NULL DEFAULT 'DE_COBRO',
  ADD COLUMN IF NOT EXISTS es_pago_anticipado BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS motivo_descuento TEXT,
  ADD COLUMN IF NOT EXISTS id_user_ajuste_tesoreria INTEGER,
  ADD COLUMN IF NOT EXISTS id_user_firma_1 INTEGER,
  ADD COLUMN IF NOT EXISTS fecha_firma_1 TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS codigo_fes_1 VARCHAR(80),
  ADD COLUMN IF NOT EXISTS obs_firma_1 TEXT,
  ADD COLUMN IF NOT EXISTS copia_cliente_enviada BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS email_cliente_copia VARCHAR(180),
  ADD COLUMN IF NOT EXISTS id_user_firma_2 INTEGER,
  ADD COLUMN IF NOT EXISTS fecha_firma_2 TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS codigo_fes_2 VARCHAR(80),
  ADD COLUMN IF NOT EXISTS obs_firma_2 TEXT,
  ADD COLUMN IF NOT EXISTS id_user_devolucion INTEGER,
  ADD COLUMN IF NOT EXISTS fecha_devolucion TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS motivo_devolucion TEXT,
  ADD COLUMN IF NOT EXISTS id_doc_pdf_edp BIGINT,
  ADD COLUMN IF NOT EXISTS observaciones TEXT,
  ADD COLUMN IF NOT EXISTS incluir_traslado BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS incluir_anexos_dossier BOOLEAN NOT NULL DEFAULT false;

-- Normalizacion defensiva previa a constraints
UPDATE sch_leangsp_prod.tedp_estado_pago
SET naturaleza_edp = 'DE_COBRO'
WHERE naturaleza_edp IS NULL OR naturaleza_edp NOT IN ('DE_COBRO', 'INFORMATIVO');

UPDATE sch_leangsp_prod.tedp_estado_pago
SET fecha_corte_fin = fecha_corte_inicio
WHERE fecha_corte_inicio IS NOT NULL
  AND fecha_corte_fin IS NOT NULL
  AND fecha_corte_fin < fecha_corte_inicio;

UPDATE sch_leangsp_prod.tedp_estado_pago
SET incluir_traslado = true
WHERE incluir_traslado IS NULL;

UPDATE sch_leangsp_prod.tedp_estado_pago
SET incluir_anexos_dossier = false
WHERE incluir_anexos_dossier IS NULL;

ALTER TABLE sch_leangsp_prod.tedp_estado_pago
  DROP CONSTRAINT IF EXISTS chk_tedp_naturaleza_edp,
  ADD CONSTRAINT chk_tedp_naturaleza_edp CHECK (naturaleza_edp IN ('DE_COBRO', 'INFORMATIVO'));

ALTER TABLE sch_leangsp_prod.tedp_estado_pago
  DROP CONSTRAINT IF EXISTS chk_tedp_fechas_corte,
  ADD CONSTRAINT chk_tedp_fechas_corte CHECK (
    fecha_corte_fin IS NULL OR fecha_corte_inicio IS NULL OR fecha_corte_fin >= fecha_corte_inicio
  );

-- 2.2 Columnas de trazabilidad de items en sch_leangsp_prod.tedp_estado_pago_detalle
ALTER TABLE sch_leangsp_prod.tedp_estado_pago_detalle
  ADD COLUMN IF NOT EXISTS orden_linea INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS tipo_item VARCHAR(30) NOT NULL DEFAULT 'EQUIPO',
  ADD COLUMN IF NOT EXISTS id_equipo INTEGER,
  ADD COLUMN IF NOT EXISTS subtitulo TEXT;

-- 2.3 Liberacion de dia_correlativo nullable para reports anulados (SPEC-142 INV-ANUL-01)
ALTER TABLE sch_leangsp_prod.tedp_reporte_avance
  ALTER COLUMN dia_correlativo DROP NOT NULL;

-- 2.4 Tabla puente normalizada N:M de vinculacion de reportes por EDP
CREATE TABLE IF NOT EXISTS sch_leangsp_prod.tedp_estado_pago_reporte (
  id_edp BIGINT NOT NULL REFERENCES sch_leangsp_prod.tedp_estado_pago(id_edp) ON DELETE CASCADE,
  id_reporte_avance BIGINT NOT NULL REFERENCES sch_leangsp_prod.tedp_reporte_avance(id_reporte_avance) ON DELETE CASCADE,
  horas_operadas_snap NUMERIC(8,2) NOT NULL DEFAULT 0,
  horas_facturables_snap NUMERIC(8,2) NOT NULL DEFAULT 0,
  horas_sobretiempo_snap NUMERIC(8,2) NOT NULL DEFAULT 0,
  tarifa_hora_aplicada NUMERIC(14,0) NOT NULL DEFAULT 0,
  subtotal_jornada_neto NUMERIC(14,0) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (id_edp, id_reporte_avance)
);

CREATE INDEX IF NOT EXISTS idx_tedp_epr_id_edp
  ON sch_leangsp_prod.tedp_estado_pago_reporte(id_edp);

CREATE INDEX IF NOT EXISTS idx_tedp_epr_id_rep
  ON sch_leangsp_prod.tedp_estado_pago_reporte(id_reporte_avance);

-- 2.5 Tabla normalizada de Facturas DTE (1 EDP -> N Facturas DTE Laudus/SII)
CREATE TABLE IF NOT EXISTS sch_leangsp_prod.tedp_factura_dte (
  id_factura_dte BIGSERIAL PRIMARY KEY,
  id_edp BIGINT NOT NULL REFERENCES sch_leangsp_prod.tedp_estado_pago(id_edp) ON DELETE CASCADE,
  id_proyecto INTEGER NOT NULL REFERENCES sch_leangsp_prod.tpry_proyecto(id_proyecto),
  folio_dte VARCHAR(50) NOT NULL,
  tipo_dte INTEGER NOT NULL DEFAULT 33,
  rut_emisor VARCHAR(20) NOT NULL,
  razon_social_emisor VARCHAR(200),
  rut_receptor VARCHAR(20) NOT NULL,
  razon_social_receptor VARCHAR(200),
  fecha_emision DATE NOT NULL,
  fecha_vencimiento DATE,
  monto_neto NUMERIC(14,0) NOT NULL,
  monto_iva NUMERIC(14,0) NOT NULL,
  monto_total NUMERIC(14,0) NOT NULL,
  archivo_url TEXT,
  nombre_archivo VARCHAR(255),
  formato_detectado VARCHAR(30) DEFAULT 'LAUDUS',
  observaciones TEXT,
  registrado_por INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tedp_dte_id_edp
  ON sch_leangsp_prod.tedp_factura_dte(id_edp);

CREATE INDEX IF NOT EXISTS idx_tedp_dte_folio
  ON sch_leangsp_prod.tedp_factura_dte(folio_dte);

CREATE INDEX IF NOT EXISTS idx_tedp_dte_id_proyecto
  ON sch_leangsp_prod.tedp_factura_dte(id_proyecto);

CREATE UNIQUE INDEX IF NOT EXISTS uq_tedp_dte_edp_folio
  ON sch_leangsp_prod.tedp_factura_dte(id_edp, folio_dte);

-- ==============================================================================
-- 3. EXTRACCION COMPLETA JSON -> TABLAS: GRUPO 1 (OTs CON JSON EDP SIN FILA EN tedp_estado_pago)
--    Cubre OTs: 34, 36, 51, 62, 73, 74, 76, 87, 91, 107, 117, 136
-- ==============================================================================

-- 3.1 Materializar cabeceras faltantes en sch_leangsp_prod.tedp_estado_pago
WITH rep_agg AS (
  SELECT
    r.id_proyecto,
    MIN(r.fecha_reporte) AS min_fecha,
    MAX(r.fecha_reporte) AS max_fecha,
    COUNT(*) AS total_reps,
    SUM(COALESCE(r.horas_facturables, 0)) AS total_horas
  FROM sch_leangsp_prod.tedp_reporte_avance r
  WHERE COALESCE(r.estado_reporte, '') <> 'ANULADO'
  GROUP BY r.id_proyecto
),
g1_src AS (
  SELECT
    p.id_proyecto,
    p.codi_proyecto,
    'EDP-' || p.codi_proyecto || '-1' AS numero_edp,
    COALESCE(ra.min_fecha, p.fecha_plan_ini, p.fecha_creacion, CURRENT_DATE) AS fecha_corte_inicio,
    GREATEST(
      COALESCE(ra.min_fecha, p.fecha_plan_ini, p.fecha_creacion, CURRENT_DATE),
      CASE
        WHEN COALESCE(p.json_field->'liquidacion_v1'->>'modalidad_facturacion', '') = 'PARCIAL_CUOTA'
         AND NULLIF(TRIM(p.json_field->'liquidacion_v1'->>'fecha_facturacion'), '') IS NOT NULL
        THEN LEAST(
          COALESCE(ra.max_fecha, CURRENT_DATE),
          (NULLIF(TRIM(p.json_field->'liquidacion_v1'->>'fecha_facturacion'), ''))::date
        )
        ELSE COALESCE(ra.max_fecha, p.fecha_plan_fin, p.fecha_creacion, CURRENT_DATE)
      END
    ) AS fecha_corte_fin,
    CASE
      WHEN COALESCE(p.json_field->'liquidacion_v1'->>'modalidad_facturacion', '') = 'PARCIAL_CUOTA'
      THEN 'PARCIAL_AVANCE'
      ELSE 'CIERRE_MENSUAL'
    END AS tipo_emision,
    CASE
      WHEN COALESCE(p.json_field->'liquidacion_v1'->>'modalidad_facturacion', '') = 'PARCIAL_CUOTA'
      THEN false
      ELSE true
    END AS cerrar_ot_al_facturar,
    COALESCE(
      NULLIF(TRIM(p.json_field->'edp_flujo_v1'->>'estado'), ''),
      NULLIF(TRIM(p.json_field->'liquidacion_v1'->>'estado_financiero'), ''),
      'BORRADOR'
    ) AS estado_edp,
    ROUND(COALESCE(
      NULLIF(TRIM(p.json_field->'edp_flujo_v1'->>'monto_edp_neto'), '')::numeric,
      NULLIF(TRIM(p.json_field->'liquidacion_v1'->>'monto_facturado_neto'), '')::numeric,
      0
    )) AS monto_neto,
    COALESCE(
      NULLIF(TRIM(p.json_field->'liquidacion_v1'->>'factura_numero'), ''),
      NULLIF(TRIM(p.json_field->'edp_flujo_v1'->'firma_2_contabilidad'->>'factura_numero'), '')
    ) AS folio_factura_erp,
    NULLIF(TRIM(p.json_field->'liquidacion_v1'->>'fecha_facturacion'), '')::date AS fecha_facturacion_erp,
    NULLIF(TRIM(p.json_field->'liquidacion_v1'->'archivo_factura'->>'url'), '') AS archivo_factura_pdf_path,
    p.json_field->'edp_flujo_v1'->'firma_1_analista' AS firma_1_analista,
    p.json_field->'edp_flujo_v1'->'firma_2_contabilidad' AS firma_2_contabilidad,
    COALESCE((p.json_field->'edp_flujo_v1'->'copia_cliente'->>'enviado')::boolean, false) AS copia_cliente_enviada,
    LEFT(NULLIF(TRIM(p.json_field->'edp_flujo_v1'->'copia_cliente'->>'email'), ''), 180) AS email_cliente_copia,
    NULLIF(TRIM(p.json_field->'edp_flujo_v1'->'firma_1_analista'->>'observaciones'), '') AS observaciones,
    p.json_field->'facturas_dte' AS facturas_dte,
    COALESCE(ra.total_horas, 0) AS horas_periodo
  FROM sch_leangsp_prod.tpry_proyecto p
  LEFT JOIN rep_agg ra ON ra.id_proyecto = p.id_proyecto
  WHERE p.json_field IS NOT NULL
    AND p.json_field ?| array['edp_flujo_v1','liquidacion_v1','liquidacion_guardada','facturas_dte','edp_ajustes_v1','edp_firma_comercial']
    AND NOT EXISTS (
      SELECT 1
      FROM sch_leangsp_prod.tedp_estado_pago e
      WHERE e.id_proyecto = p.id_proyecto
    )
)
INSERT INTO sch_leangsp_prod.tedp_estado_pago (
  id_proyecto,
  numero_edp,
  correlativo_edp,
  naturaleza_edp,
  tipo_emision,
  cerrar_ot_al_facturar,
  incluir_traslado,
  incluir_anexos_dossier,
  fecha_emision,
  fecha_corte_inicio,
  fecha_corte_fin,
  horas_periodo,
  horas_acumuladas_fecha,
  monto_subtotal_base,
  monto_acumulado_obra_neto,
  monto_descuento_edp_anteriores,
  monto_neto,
  monto_iva,
  monto_total,
  estado_edp,
  edp_flujo_estado,
  paso_actual,
  folio_factura_erp,
  fecha_facturacion_erp,
  archivo_factura_pdf_path,
  firma_1_analista,
  firma_2_contabilidad,
  copia_cliente_enviada,
  email_cliente_copia,
  observaciones,
  facturas_dte
)
SELECT
  g.id_proyecto,
  g.numero_edp,
  1,
  'DE_COBRO',
  g.tipo_emision,
  g.cerrar_ot_al_facturar,
  true,
  false,
  COALESCE(g.fecha_facturacion_erp, g.fecha_corte_fin, CURRENT_DATE),
  g.fecha_corte_inicio,
  g.fecha_corte_fin,
  g.horas_periodo,
  g.horas_periodo,
  g.monto_neto,
  g.monto_neto,
  0,
  g.monto_neto,
  ROUND(g.monto_neto * 0.19),
  g.monto_neto + ROUND(g.monto_neto * 0.19),
  g.estado_edp,
  g.estado_edp,
  CASE
    WHEN g.estado_edp = 'FACTURADO_CONFORME' THEN 3
    WHEN g.estado_edp IN ('EN_CONTABILIDAD', 'FACTURACION_PARCIAL') THEN 2
    ELSE 1
  END,
  g.folio_factura_erp,
  g.fecha_facturacion_erp,
  g.archivo_factura_pdf_path,
  g.firma_1_analista,
  g.firma_2_contabilidad,
  g.copia_cliente_enviada,
  g.email_cliente_copia,
  g.observaciones,
  g.facturas_dte
FROM g1_src g;

-- 3.2 Vincular reportes de Grupo 1 a su EDP recien materializado (si aun no tienen id_edp)
UPDATE sch_leangsp_prod.tedp_reporte_avance r
SET id_edp = e.id_edp
FROM sch_leangsp_prod.tedp_estado_pago e
WHERE e.id_proyecto = r.id_proyecto
  AND r.id_edp IS NULL
  AND COALESCE(r.estado_reporte, '') <> 'ANULADO'
  AND e.naturaleza_edp = 'DE_COBRO'
  AND e.estado_edp <> 'ANULADO'
  AND r.fecha_reporte <= e.fecha_corte_fin
  AND NOT EXISTS (
    SELECT 1
    FROM sch_leangsp_prod.tedp_estado_pago e2
    WHERE e2.id_proyecto = r.id_proyecto
      AND e2.id_edp <> e.id_edp
      AND e2.estado_edp <> 'ANULADO'
  );

-- 3.2b Poblar linea de detalle inicial en tedp_estado_pago_detalle para EDPs sin detalle (Grupo 1)
INSERT INTO sch_leangsp_prod.tedp_estado_pago_detalle (
  id_edp,
  orden_linea,
  tipo_item,
  concepto,
  unidad_cobro,
  cantidad,
  precio_unitario,
  monto_subtotal
)
SELECT
  e.id_edp,
  1,
  'EQUIPO',
  'Servicio Operacional y Arriendo de Grúa según liquidación aprobada',
  'GL',
  1,
  COALESCE(e.monto_neto, 0),
  COALESCE(e.monto_neto, 0)
FROM sch_leangsp_prod.tedp_estado_pago e
WHERE NOT EXISTS (
  SELECT 1
  FROM sch_leangsp_prod.tedp_estado_pago_detalle d
  WHERE d.id_edp = e.id_edp
);

-- ==============================================================================
-- 4. EXTRACCION COMPLETA JSON -> TABLAS: GRUPO 1 + GRUPO 2 UNIFICADOS
-- ==============================================================================

-- 4.1 Poblar columnas FES relacionales (Hito 1 y Hito 2), observaciones y copia cliente
UPDATE sch_leangsp_prod.tedp_estado_pago e
SET
  id_user_firma_1 = COALESCE(
    e.id_user_firma_1,
    CASE
      WHEN e.firma_1_analista IS NOT NULL
       AND jsonb_typeof(e.firma_1_analista::jsonb) = 'object'
       AND (e.firma_1_analista::jsonb->>'id_user') ~ '^\d+$'
      THEN (e.firma_1_analista::jsonb->>'id_user')::integer
      ELSE NULL
    END,
    CASE
      WHEN e.firma_1_analista IS NOT NULL
       AND jsonb_typeof(e.firma_1_analista::jsonb) = 'object'
       AND NULLIF(TRIM(e.firma_1_analista::jsonb->>'email_firmante'), '') IS NOT NULL
      THEN (
        SELECT u.id_user
        FROM sch_leangsp_prod.tsec_users u
        WHERE LOWER(TRIM(u.email)) = LOWER(TRIM(e.firma_1_analista::jsonb->>'email_firmante'))
        ORDER BY u.id_user ASC
        LIMIT 1
      )
      ELSE NULL
    END,
    CASE
      WHEN e.firma_1_analista IS NOT NULL
       AND jsonb_typeof(e.firma_1_analista::jsonb) = 'object'
       AND (e.firma_1_analista::jsonb->>'nombre_firmante') ILIKE '%Yiara%'
      THEN (
        SELECT u.id_user
        FROM sch_leangsp_prod.tsec_users u
        WHERE u.id_user = 65
        LIMIT 1
      )
      ELSE NULL
    END
  ),
  codigo_fes_1 = COALESCE(
    NULLIF(TRIM(e.codigo_fes_1), ''),
    CASE
      WHEN e.firma_1_analista IS NOT NULL AND jsonb_typeof(e.firma_1_analista::jsonb) = 'object'
      THEN LEFT(NULLIF(TRIM(e.firma_1_analista::jsonb->>'codigo_fes'), ''), 80)
      ELSE NULL
    END
  ),
  fecha_firma_1 = COALESCE(
    e.fecha_firma_1,
    CASE
      WHEN e.firma_1_analista IS NOT NULL
       AND jsonb_typeof(e.firma_1_analista::jsonb) = 'object'
       AND NULLIF(TRIM(e.firma_1_analista::jsonb->>'fecha_firma'), '') IS NOT NULL
      THEN (NULLIF(TRIM(e.firma_1_analista::jsonb->>'fecha_firma'), ''))::timestamptz
      ELSE NULL
    END
  ),
  obs_firma_1 = COALESCE(
    e.obs_firma_1,
    CASE
      WHEN e.firma_1_analista IS NOT NULL AND jsonb_typeof(e.firma_1_analista::jsonb) = 'object'
      THEN COALESCE(
        NULLIF(TRIM(e.firma_1_analista::jsonb->>'observaciones'), ''),
        NULLIF(TRIM(e.firma_1_analista::jsonb->>'obs'), '')
      )
      ELSE NULL
    END
  ),
  observaciones = COALESCE(
    NULLIF(TRIM(e.observaciones), ''),
    CASE
      WHEN e.firma_1_analista IS NOT NULL AND jsonb_typeof(e.firma_1_analista::jsonb) = 'object'
      THEN NULLIF(TRIM(e.firma_1_analista::jsonb->>'observaciones'), '')
      ELSE NULL
    END
  ),
  copia_cliente_enviada = COALESCE(
    e.copia_cliente_enviada,
    (
      SELECT COALESCE((p.json_field->'edp_flujo_v1'->'copia_cliente'->>'enviado')::boolean, false)
      FROM sch_leangsp_prod.tpry_proyecto p
      WHERE p.id_proyecto = e.id_proyecto
    ),
    false
  ),
  email_cliente_copia = COALESCE(
    NULLIF(TRIM(e.email_cliente_copia), ''),
    (
      SELECT LEFT(NULLIF(TRIM(p.json_field->'edp_flujo_v1'->'copia_cliente'->>'email'), ''), 180)
      FROM sch_leangsp_prod.tpry_proyecto p
      WHERE p.id_proyecto = e.id_proyecto
    )
  ),
  id_user_firma_2 = COALESCE(
    e.id_user_firma_2,
    CASE
      WHEN e.firma_2_contabilidad IS NOT NULL
       AND jsonb_typeof(e.firma_2_contabilidad::jsonb) = 'object'
       AND (e.firma_2_contabilidad::jsonb->>'id_user') ~ '^\d+$'
      THEN (e.firma_2_contabilidad::jsonb->>'id_user')::integer
      ELSE NULL
    END,
    CASE
      WHEN e.firma_2_contabilidad IS NOT NULL
       AND jsonb_typeof(e.firma_2_contabilidad::jsonb) = 'object'
       AND NULLIF(TRIM(e.firma_2_contabilidad::jsonb->>'email_firmante'), '') IS NOT NULL
      THEN (
        SELECT u.id_user
        FROM sch_leangsp_prod.tsec_users u
        WHERE LOWER(TRIM(u.email)) = LOWER(TRIM(e.firma_2_contabilidad::jsonb->>'email_firmante'))
        ORDER BY u.id_user ASC
        LIMIT 1
      )
      ELSE NULL
    END,
    CASE
      WHEN e.firma_2_contabilidad IS NOT NULL
       AND jsonb_typeof(e.firma_2_contabilidad::jsonb) = 'object'
       AND e.estado_edp = 'FACTURADO_CONFORME'
      THEN (
        SELECT u.id_user
        FROM sch_leangsp_prod.tsec_users u
        WHERE u.id_user = 88
        LIMIT 1
      )
      ELSE NULL
    END
  ),
  codigo_fes_2 = COALESCE(
    NULLIF(TRIM(e.codigo_fes_2), ''),
    CASE
      WHEN e.firma_2_contabilidad IS NOT NULL AND jsonb_typeof(e.firma_2_contabilidad::jsonb) = 'object'
      THEN LEFT(NULLIF(TRIM(e.firma_2_contabilidad::jsonb->>'codigo_fes'), ''), 80)
      ELSE NULL
    END
  ),
  fecha_firma_2 = COALESCE(
    e.fecha_firma_2,
    CASE
      WHEN e.firma_2_contabilidad IS NOT NULL
       AND jsonb_typeof(e.firma_2_contabilidad::jsonb) = 'object'
       AND NULLIF(TRIM(e.firma_2_contabilidad::jsonb->>'fecha_firma'), '') IS NOT NULL
      THEN (NULLIF(TRIM(e.firma_2_contabilidad::jsonb->>'fecha_firma'), ''))::timestamptz
      ELSE NULL
    END
  ),
  obs_firma_2 = COALESCE(
    e.obs_firma_2,
    CASE
      WHEN e.firma_2_contabilidad IS NOT NULL AND jsonb_typeof(e.firma_2_contabilidad::jsonb) = 'object'
      THEN COALESCE(
        NULLIF(TRIM(e.firma_2_contabilidad::jsonb->>'observaciones'), ''),
        NULLIF(TRIM(e.firma_2_contabilidad::jsonb->>'obs'), '')
      )
      ELSE NULL
    END
  )
WHERE e.firma_1_analista IS NOT NULL OR e.firma_2_contabilidad IS NOT NULL;

-- 4.2 Poblar tabla puente sch_leangsp_prod.tedp_estado_pago_reporte
INSERT INTO sch_leangsp_prod.tedp_estado_pago_reporte (
  id_edp,
  id_reporte_avance,
  horas_operadas_snap,
  horas_facturables_snap,
  horas_sobretiempo_snap,
  tarifa_hora_aplicada,
  subtotal_jornada_neto
)
SELECT
  r.id_edp,
  r.id_reporte_avance,
  COALESCE(r.horas_operadas, 0),
  COALESCE(r.horas_facturables, 0),
  COALESCE(r.horas_sobretiempo, 0),
  0,
  COALESCE(r.monto_devengado_dia, 0)
FROM sch_leangsp_prod.tedp_reporte_avance r
INNER JOIN sch_leangsp_prod.tedp_estado_pago e ON e.id_edp = r.id_edp
WHERE r.id_edp IS NOT NULL
ON CONFLICT (id_edp, id_reporte_avance) DO NOTHING;

-- 4.3a Poblar sch_leangsp_prod.tedp_factura_dte desde tedp_estado_pago.facturas_dte (Grupo 1 + Grupo 2)
INSERT INTO sch_leangsp_prod.tedp_factura_dte (
  id_edp,
  id_proyecto,
  folio_dte,
  tipo_dte,
  rut_emisor,
  razon_social_emisor,
  rut_receptor,
  razon_social_receptor,
  fecha_emision,
  fecha_vencimiento,
  monto_neto,
  monto_iva,
  monto_total,
  archivo_url,
  nombre_archivo,
  formato_detectado,
  observaciones,
  registrado_por,
  created_at
)
SELECT
  e.id_edp,
  e.id_proyecto,
  LEFT(COALESCE(NULLIF(TRIM(f->>'folio_dte'), ''), NULLIF(TRIM(f->>'folio'), ''), NULLIF(TRIM(e.folio_factura_erp), ''), 'S/F'), 50),
  CASE WHEN (f->>'tipo_dte') ~ '^\d+$' THEN (f->>'tipo_dte')::integer ELSE 33 END,
  LEFT(COALESCE(NULLIF(TRIM(f->>'rut_emisor'), ''), '52.004.162-1'), 20),
  LEFT(COALESCE(NULLIF(TRIM(f->>'razon_social_emisor'), ''), NULLIF(TRIM(f->>'empresa_facturadora'), ''), 'Grúas San Pablo'), 200),
  LEFT(COALESCE(
    NULLIF(TRIM(f->>'rut_receptor'), ''),
    NULLIF(TRIM(f->>'cliente_receptor_rut'), ''),
    (
      SELECT COALESCE(NULLIF(TRIM(c.rut_empresa), ''), NULLIF(TRIM(p.json_field->'crm_v1'->>'cliente_rut'), ''))
      FROM sch_leangsp_prod.tpry_proyecto p
      LEFT JOIN sch_leangsp_prod.tpar_empresas c ON p.id_empresa_cliente = c.id_empresa
      WHERE p.id_proyecto = e.id_proyecto
    ),
    'SIN-RUT'
  ), 20),
  LEFT(COALESCE(
    NULLIF(TRIM(f->>'razon_social_receptor'), ''),
    NULLIF(TRIM(f->>'cliente_receptor_nombre'), ''),
    (
      SELECT COALESCE(NULLIF(TRIM(c.razon_social), ''), NULLIF(TRIM(c.name_empresa), ''), NULLIF(TRIM(p.json_field->'crm_v1'->>'cliente_nombre'), ''))
      FROM sch_leangsp_prod.tpry_proyecto p
      LEFT JOIN sch_leangsp_prod.tpar_empresas c ON p.id_empresa_cliente = c.id_empresa
      WHERE p.id_proyecto = e.id_proyecto
    ),
    'SIN-RAZON-SOCIAL'
  ), 200),
  COALESCE(NULLIF(TRIM(f->>'fecha_emision'), '')::date, e.fecha_facturacion_erp, e.fecha_emision, CURRENT_DATE),
  NULLIF(TRIM(f->>'fecha_vencimiento'), '')::date,
  ROUND(COALESCE(NULLIF(TRIM(f->>'monto_neto'), '')::numeric, e.monto_neto, 0)),
  ROUND(COALESCE(NULLIF(TRIM(f->>'monto_iva'), '')::numeric, e.monto_iva, 0)),
  ROUND(COALESCE(NULLIF(TRIM(f->>'monto_total'), '')::numeric, e.monto_total, 0)),
  COALESCE(NULLIF(TRIM(f->>'archivo_url'), ''), NULLIF(TRIM(e.archivo_factura_pdf_path), '')),
  LEFT(NULLIF(TRIM(f->>'nombre_archivo'), ''), 255),
  LEFT(COALESCE(NULLIF(TRIM(f->>'formato_detectado'), ''), 'LAUDUS'), 30),
  NULLIF(TRIM(f->>'observaciones'), ''),
  CASE WHEN (f->>'registrado_por') ~ '^\d+$' THEN (f->>'registrado_por')::integer ELSE e.id_user_firma_2 END,
  COALESCE(NULLIF(TRIM(f->>'fecha_registro'), '')::timestamptz, NOW())
FROM sch_leangsp_prod.tedp_estado_pago e
CROSS JOIN LATERAL jsonb_array_elements(
  CASE
    WHEN e.facturas_dte IS NOT NULL AND jsonb_typeof(e.facturas_dte::jsonb) = 'array'
    THEN e.facturas_dte::jsonb
    ELSE '[]'::jsonb
  END
) AS f
ON CONFLICT (id_edp, folio_dte) DO NOTHING;

-- 4.3b Fallback relacional: EDPs FACTURADO_CONFORME con folio_factura_erp sin fila en tedp_factura_dte
INSERT INTO sch_leangsp_prod.tedp_factura_dte (
  id_edp,
  id_proyecto,
  folio_dte,
  tipo_dte,
  rut_emisor,
  razon_social_emisor,
  rut_receptor,
  razon_social_receptor,
  fecha_emision,
  monto_neto,
  monto_iva,
  monto_total,
  archivo_url,
  formato_detectado,
  registrado_por
)
SELECT
  e.id_edp,
  e.id_proyecto,
  LEFT(TRIM(e.folio_factura_erp), 50),
  33,
  '52.004.162-1',
  'Grúas San Pablo',
  LEFT(COALESCE(
    (
      SELECT COALESCE(NULLIF(TRIM(c.rut_empresa), ''), NULLIF(TRIM(p.json_field->'crm_v1'->>'cliente_rut'), ''))
      FROM sch_leangsp_prod.tpry_proyecto p
      LEFT JOIN sch_leangsp_prod.tpar_empresas c ON p.id_empresa_cliente = c.id_empresa
      WHERE p.id_proyecto = e.id_proyecto
    ),
    'SIN-RUT'
  ), 20),
  LEFT(COALESCE(
    (
      SELECT COALESCE(NULLIF(TRIM(c.razon_social), ''), NULLIF(TRIM(c.name_empresa), ''), NULLIF(TRIM(p.json_field->'crm_v1'->>'cliente_nombre'), ''))
      FROM sch_leangsp_prod.tpry_proyecto p
      LEFT JOIN sch_leangsp_prod.tpar_empresas c ON p.id_empresa_cliente = c.id_empresa
      WHERE p.id_proyecto = e.id_proyecto
    ),
    'SIN-RAZON-SOCIAL'
  ), 200),
  COALESCE(e.fecha_facturacion_erp, e.fecha_emision, CURRENT_DATE),
  ROUND(COALESCE(e.monto_neto, 0)),
  ROUND(COALESCE(e.monto_iva, 0)),
  ROUND(COALESCE(e.monto_total, 0)),
  NULLIF(TRIM(e.archivo_factura_pdf_path), ''),
  'LAUDUS',
  e.id_user_firma_2
FROM sch_leangsp_prod.tedp_estado_pago e
WHERE e.estado_edp = 'FACTURADO_CONFORME'
  AND NULLIF(TRIM(e.folio_factura_erp), '') IS NOT NULL
  AND NOT EXISTS (
    SELECT 1
    FROM sch_leangsp_prod.tedp_factura_dte d
    WHERE d.id_edp = e.id_edp
  )
ON CONFLICT (id_edp, folio_dte) DO NOTHING;

-- ==============================================================================
-- 5. LIMPIEZA CONTROLADA DE LLAVES OBSOLETAS DE EDP EN tpry_proyecto.json_field
--    Conserva intactos crm_v1, ordenes_compra, oc_v1 y ejecucion_v1
-- ==============================================================================
UPDATE sch_leangsp_prod.tpry_proyecto
SET json_field = json_field - 'edp_flujo_v1' - 'liquidacion_v1' - 'liquidacion_guardada' - 'facturas_dte'
WHERE json_field IS NOT NULL
  AND json_field ?| array['edp_flujo_v1','liquidacion_v1','liquidacion_guardada','facturas_dte'];

-- ==============================================================================
-- 6. CIERRE ADMINISTRATIVO DE VIAJES ZOMBIES EN sch_leangsp_prod.tequ_log_desplazamiento
--    (OTs concluidas id_proyecto_estado >= 6 o ITS CONCLUIDO, viajes IDA con RETORNO
--     ya concluido, y casos historicos OT 75 de Nicolas / OT 40 de Claudio)
--    Nota de esquema: columna de observaciones en tequ_log_desplazamiento es obs_termino
-- ==============================================================================
UPDATE sch_leangsp_prod.tequ_log_desplazamiento l
SET
  estado_trayecto = 'FINALIZADO',
  obs_termino = COALESCE(NULLIF(TRIM(l.obs_termino), '') || ' | ', '') || 'CIERRE_ADMIN_AUTOMATICO_OT_CONCLUIDA_20261126'
FROM sch_leangsp_prod.tpry_proyecto p
WHERE p.id_proyecto = l.id_proyecto
  AND l.estado_trayecto IN ('ASIGNADO', 'EN_RUTA')
  AND (
    COALESCE(p.id_proyecto_estado, 0) >= 6
    OR EXISTS (
      SELECT 1
      FROM sch_leangsp_prod.tits_informe_termino i
      WHERE i.id_proyecto = l.id_proyecto
        AND i.estado_its = 'CONCLUIDO'
    )
    OR p.codi_proyecto IN ('GSP-2611-00075', 'GSP-2611-00040')
    OR (
      l.tipo_trayecto = 'IDA'
      AND EXISTS (
        SELECT 1
        FROM sch_leangsp_prod.tequ_log_desplazamiento r
        WHERE r.id_proyecto = l.id_proyecto
          AND r.id_equipo = l.id_equipo
          AND r.tipo_trayecto = 'RETORNO'
          AND r.estado_trayecto IN ('CONCLUIDO', 'FINALIZADO', 'ARRIBADO')
      )
    )
  );

-- ==============================================================================
-- 7. SINCRONIZACION DE SECUENCIAS Y VERIFICACION POST-CONDICION (FAIL-CLOSED)
-- ==============================================================================
SELECT setval(
  pg_get_serial_sequence('sch_leangsp_prod.tedp_estado_pago', 'id_edp'),
  COALESCE((SELECT MAX(id_edp) FROM sch_leangsp_prod.tedp_estado_pago), 1),
  EXISTS (SELECT 1 FROM sch_leangsp_prod.tedp_estado_pago)
);

SELECT setval(
  pg_get_serial_sequence('sch_leangsp_prod.tedp_estado_pago_detalle', 'id_edp_detalle'),
  COALESCE((SELECT MAX(id_edp_detalle) FROM sch_leangsp_prod.tedp_estado_pago_detalle), 1),
  EXISTS (SELECT 1 FROM sch_leangsp_prod.tedp_estado_pago_detalle)
);

SELECT setval(
  pg_get_serial_sequence('sch_leangsp_prod.tedp_factura_dte', 'id_factura_dte'),
  COALESCE((SELECT MAX(id_factura_dte) FROM sch_leangsp_prod.tedp_factura_dte), 1),
  EXISTS (SELECT 1 FROM sch_leangsp_prod.tedp_factura_dte)
);

DO $$
DECLARE
  v_edps_total INTEGER;
  v_json_residual INTEGER;
  v_reps_fk INTEGER;
  v_reps_puente INTEGER;
  v_facturados_sin_dte INTEGER;
  v_firmados_sin_fes1 INTEGER;
  v_zombies_restantes INTEGER;
BEGIN
  SELECT COUNT(*) INTO v_edps_total FROM sch_leangsp_prod.tedp_estado_pago;

  SELECT COUNT(*) INTO v_json_residual
  FROM sch_leangsp_prod.tpry_proyecto
  WHERE json_field IS NOT NULL
    AND json_field ?| array['edp_flujo_v1','liquidacion_v1','liquidacion_guardada','facturas_dte'];

  SELECT COUNT(*) INTO v_reps_fk
  FROM sch_leangsp_prod.tedp_reporte_avance r
  INNER JOIN sch_leangsp_prod.tedp_estado_pago e ON e.id_edp = r.id_edp
  WHERE r.id_edp IS NOT NULL;

  SELECT COUNT(*) INTO v_reps_puente
  FROM sch_leangsp_prod.tedp_estado_pago_reporte;

  SELECT COUNT(*) INTO v_facturados_sin_dte
  FROM sch_leangsp_prod.tedp_estado_pago e
  WHERE e.estado_edp = 'FACTURADO_CONFORME'
    AND NOT EXISTS (SELECT 1 FROM sch_leangsp_prod.tedp_factura_dte d WHERE d.id_edp = e.id_edp);

  SELECT COUNT(*) INTO v_firmados_sin_fes1
  FROM sch_leangsp_prod.tedp_estado_pago e
  WHERE e.estado_edp IN ('EN_CONTABILIDAD', 'FACTURACION_PARCIAL', 'FACTURADO_CONFORME')
    AND e.firma_1_analista IS NOT NULL
    AND NULLIF(TRIM(e.codigo_fes_1), '') IS NULL;

  SELECT COUNT(*) INTO v_zombies_restantes
  FROM sch_leangsp_prod.tequ_log_desplazamiento l
  JOIN sch_leangsp_prod.tpry_proyecto p ON p.id_proyecto = l.id_proyecto
  WHERE l.estado_trayecto IN ('ASIGNADO', 'EN_RUTA')
    AND (
      COALESCE(p.id_proyecto_estado, 0) >= 6
      OR EXISTS (SELECT 1 FROM sch_leangsp_prod.tits_informe_termino i WHERE i.id_proyecto = l.id_proyecto AND i.estado_its = 'CONCLUIDO')
    );

  IF v_json_residual > 0 THEN
    RAISE EXCEPTION 'Invariante PROD fallida: quedan % proyectos con llaves EDP obsoletas en json_field', v_json_residual;
  END IF;

  IF v_reps_puente < v_reps_fk THEN
    RAISE EXCEPTION 'Invariante PROD fallida: tedp_estado_pago_reporte (%) tiene menos filas que reportes con id_edp (%)', v_reps_puente, v_reps_fk;
  END IF;

  IF v_facturados_sin_dte > 0 THEN
    RAISE EXCEPTION 'Invariante PROD fallida: existen % EDPs FACTURADO_CONFORME sin fila en tedp_factura_dte', v_facturados_sin_dte;
  END IF;

  IF v_firmados_sin_fes1 > 0 THEN
    RAISE EXCEPTION 'Invariante PROD fallida: existen % EDPs firmados sin codigo_fes_1 relacional', v_firmados_sin_fes1;
  END IF;

  IF v_zombies_restantes > 0 THEN
    RAISE EXCEPTION 'Invariante PROD fallida: quedan % viajes zombies en OTs concluidas', v_zombies_restantes;
  END IF;

  RAISE NOTICE '[RELEASE PROD CANDIDATO OK] % EDPs totales, % vinculos reporte, 0 JSON EDP residual, 0 facturados sin DTE, 0 viajes zombies.',
    v_edps_total, v_reps_puente;
END $$;

COMMIT;
