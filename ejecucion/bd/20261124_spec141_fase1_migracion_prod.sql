-- ==============================================================================
-- MIGRACION RELACIONAL PRODUCCION — SPEC-141 (FASE 1)
-- Motor Multi-Corte EDP, Naturaleza Cobro vs Informativo, Multi-Factura DTE y FES Relacional
-- Esquema objetivo EXCLUSIVO: sch_leangsp_prod (PRODUCCION)
-- Fecha: 2026-11-24
-- Garantias: 100% Transaccional (BEGIN ... COMMIT), Idempotente y con Respaldo Previo
-- ==============================================================================

BEGIN;

-- ==============================================================================
-- 1. RESPALDO FISICO INMUTABLE PREVIO A MUTACION DDL / BACKFILL
-- ==============================================================================
CREATE TABLE IF NOT EXISTS sch_leangsp_prod._bak_fase1_tedp_estado_pago AS
SELECT *, NOW() AS bak_created_at
FROM sch_leangsp_prod.tedp_estado_pago;

CREATE TABLE IF NOT EXISTS sch_leangsp_prod._bak_fase1_tedp_estado_pago_detalle AS
SELECT *, NOW() AS bak_created_at
FROM sch_leangsp_prod.tedp_estado_pago_detalle;

-- ==============================================================================
-- 2. DDL IDEMPOTENTE SPEC-141 SOBRE sch_leangsp_prod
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
  ADD COLUMN IF NOT EXISTS id_doc_pdf_edp BIGINT;

-- Normalizacion defensiva previa a constraints en caso de datos preexistentes invertidos
UPDATE sch_leangsp_prod.tedp_estado_pago
SET naturaleza_edp = 'DE_COBRO'
WHERE naturaleza_edp IS NULL OR naturaleza_edp NOT IN ('DE_COBRO', 'INFORMATIVO');

UPDATE sch_leangsp_prod.tedp_estado_pago
SET fecha_corte_fin = fecha_corte_inicio
WHERE fecha_corte_inicio IS NOT NULL
  AND fecha_corte_fin IS NOT NULL
  AND fecha_corte_fin < fecha_corte_inicio;

-- Constraints de integridad en sch_leangsp_prod.tedp_estado_pago
ALTER TABLE sch_leangsp_prod.tedp_estado_pago
  DROP CONSTRAINT IF EXISTS chk_tedp_naturaleza_edp,
  ADD CONSTRAINT chk_tedp_naturaleza_edp CHECK (naturaleza_edp IN ('DE_COBRO', 'INFORMATIVO'));

ALTER TABLE sch_leangsp_prod.tedp_estado_pago
  DROP CONSTRAINT IF EXISTS chk_tedp_fechas_corte,
  ADD CONSTRAINT chk_tedp_fechas_corte CHECK (
    fecha_corte_fin IS NULL OR fecha_corte_inicio IS NULL OR fecha_corte_fin >= fecha_corte_inicio
  );

-- 2.2 Nuevas columnas de trazabilidad de items en sch_leangsp_prod.tedp_estado_pago_detalle
ALTER TABLE sch_leangsp_prod.tedp_estado_pago_detalle
  ADD COLUMN IF NOT EXISTS orden_linea INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS tipo_item VARCHAR(30) NOT NULL DEFAULT 'EQUIPO',
  ADD COLUMN IF NOT EXISTS id_equipo INTEGER,
  ADD COLUMN IF NOT EXISTS subtitulo TEXT;

-- 2.3 Tabla puente normalizada N:M de vinculacion de reportes por EDP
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

-- 2.4 Tabla normalizada de Facturas DTE (1 EDP -> N Facturas DTE Laudus/SII)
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
-- 3. BACKFILL RELACIONAL DE LOS EDPs EXISTENTES EN sch_leangsp_prod
-- ==============================================================================

-- 3.1 Poblar columnas FES relacionales (Hito 1 y Hito 2) desde firma_1_analista / firma_2_contabilidad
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

-- 3.2 Poblar tabla puente sch_leangsp_prod.tedp_estado_pago_reporte desde tedp_reporte_avance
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

-- 3.3a Poblar sch_leangsp_prod.tedp_factura_dte desde el arreglo JSONB tedp_estado_pago.facturas_dte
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
      SELECT COALESCE(NULLIF(TRIM(c.rut_empresa), ''), NULLIF(TRIM(p.json_field::jsonb->'crm_v1'->>'cliente_rut'), ''))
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
      SELECT COALESCE(NULLIF(TRIM(c.razon_social), ''), NULLIF(TRIM(c.name_empresa), ''), NULLIF(TRIM(p.json_field::jsonb->'crm_v1'->>'cliente_nombre'), ''))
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
WHERE NOT EXISTS (
  SELECT 1
  FROM sch_leangsp_prod.tedp_factura_dte d
  WHERE d.id_edp = e.id_edp
    AND d.folio_dte = LEFT(COALESCE(NULLIF(TRIM(f->>'folio_dte'), ''), NULLIF(TRIM(f->>'folio'), ''), NULLIF(TRIM(e.folio_factura_erp), ''), 'S/F'), 50)
)
ON CONFLICT (id_edp, folio_dte) DO NOTHING;

-- 3.3b Fallback relacional: EDPs FACTURADO_CONFORME con folio_factura_erp escalar sin fila aun en tedp_factura_dte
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
      SELECT COALESCE(NULLIF(TRIM(c.rut_empresa), ''), NULLIF(TRIM(p.json_field::jsonb->'crm_v1'->>'cliente_rut'), ''))
      FROM sch_leangsp_prod.tpry_proyecto p
      LEFT JOIN sch_leangsp_prod.tpar_empresas c ON p.id_empresa_cliente = c.id_empresa
      WHERE p.id_proyecto = e.id_proyecto
    ),
    'SIN-RUT'
  ), 20),
  LEFT(COALESCE(
    (
      SELECT COALESCE(NULLIF(TRIM(c.razon_social), ''), NULLIF(TRIM(c.name_empresa), ''), NULLIF(TRIM(p.json_field::jsonb->'crm_v1'->>'cliente_nombre'), ''))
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

-- 3.4 Sincronizacion de secuencia y verificacion post-condicion transaccional (Fail-Closed)
SELECT setval(
  pg_get_serial_sequence('sch_leangsp_prod.tedp_factura_dte', 'id_factura_dte'),
  COALESCE((SELECT MAX(id_factura_dte) FROM sch_leangsp_prod.tedp_factura_dte), 1),
  EXISTS (SELECT 1 FROM sch_leangsp_prod.tedp_factura_dte)
);

DO $$
DECLARE
  v_edps_total INTEGER;
  v_reps_fk INTEGER;
  v_reps_puente INTEGER;
  v_facturados_sin_dte INTEGER;
  v_firmados_sin_fes1 INTEGER;
BEGIN
  SELECT COUNT(*) INTO v_edps_total FROM sch_leangsp_prod.tedp_estado_pago;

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

  IF v_reps_puente < v_reps_fk THEN
    RAISE EXCEPTION 'Invariante SPEC-141 fallida: tedp_estado_pago_reporte (%) tiene menos filas que reportes con id_edp (%)', v_reps_puente, v_reps_fk;
  END IF;

  IF v_facturados_sin_dte > 0 THEN
    RAISE EXCEPTION 'Invariante SPEC-141 fallida: existen % EDPs FACTURADO_CONFORME sin fila en tedp_factura_dte', v_facturados_sin_dte;
  END IF;

  IF v_firmados_sin_fes1 > 0 THEN
    RAISE EXCEPTION 'Invariante SPEC-141 fallida: existen % EDPs firmados sin codigo_fes_1 relacional', v_firmados_sin_fes1;
  END IF;

  RAISE NOTICE '[SPEC-141 PROD] Migracion verificada OK: % EDPs totales, % vinculos en tedp_estado_pago_reporte, 0 facturados sin DTE.',
    v_edps_total, v_reps_puente;
END $$;

COMMIT;
