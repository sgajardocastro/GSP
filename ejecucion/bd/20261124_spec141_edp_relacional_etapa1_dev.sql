-- ==============================================================================
-- MIGRACION RELACIONAL SPEC-141: MOTOR MULTI-CORTE EDP, COBRO VS INFORMATIVO, MULTI-DTE
-- Esquema: sch_leangsp (DEV)
-- Fecha: 2026-11-24
-- ==============================================================================

BEGIN;

-- 1. Columnas relacionales en sch_leangsp.tedp_estado_pago
ALTER TABLE sch_leangsp.tedp_estado_pago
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

ALTER TABLE sch_leangsp.tedp_estado_pago
  DROP CONSTRAINT IF EXISTS chk_tedp_naturaleza_edp,
  ADD CONSTRAINT chk_tedp_naturaleza_edp CHECK (naturaleza_edp IN ('DE_COBRO', 'INFORMATIVO'));

ALTER TABLE sch_leangsp.tedp_estado_pago
  DROP CONSTRAINT IF EXISTS chk_tedp_fechas_corte,
  ADD CONSTRAINT chk_tedp_fechas_corte CHECK (
    fecha_corte_fin IS NULL OR fecha_corte_inicio IS NULL OR fecha_corte_fin >= fecha_corte_inicio
  );

-- 2. Columnas en sch_leangsp.tedp_estado_pago_detalle
ALTER TABLE sch_leangsp.tedp_estado_pago_detalle
  ADD COLUMN IF NOT EXISTS orden_linea INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS tipo_item VARCHAR(30) NOT NULL DEFAULT 'EQUIPO',
  ADD COLUMN IF NOT EXISTS id_equipo INTEGER,
  ADD COLUMN IF NOT EXISTS subtitulo TEXT;

-- 3. Tabla puente normalizada sch_leangsp.tedp_estado_pago_reporte
CREATE TABLE IF NOT EXISTS sch_leangsp.tedp_estado_pago_reporte (
  id_edp BIGINT NOT NULL REFERENCES sch_leangsp.tedp_estado_pago(id_edp) ON DELETE CASCADE,
  id_reporte_avance BIGINT NOT NULL REFERENCES sch_leangsp.tedp_reporte_avance(id_reporte_avance) ON DELETE CASCADE,
  horas_operadas_snap NUMERIC(8,2) NOT NULL DEFAULT 0,
  horas_facturables_snap NUMERIC(8,2) NOT NULL DEFAULT 0,
  horas_sobretiempo_snap NUMERIC(8,2) NOT NULL DEFAULT 0,
  tarifa_hora_aplicada NUMERIC(14,0) NOT NULL DEFAULT 0,
  subtotal_jornada_neto NUMERIC(14,0) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (id_edp, id_reporte_avance)
);

CREATE INDEX IF NOT EXISTS idx_tedp_epr_id_edp ON sch_leangsp.tedp_estado_pago_reporte(id_edp);
CREATE INDEX IF NOT EXISTS idx_tedp_epr_id_rep ON sch_leangsp.tedp_estado_pago_reporte(id_reporte_avance);

-- 4. Tabla normalizada de Facturas DTE (Multi-Factura)
CREATE TABLE IF NOT EXISTS sch_leangsp.tedp_factura_dte (
  id_factura_dte BIGSERIAL PRIMARY KEY,
  id_edp BIGINT NOT NULL REFERENCES sch_leangsp.tedp_estado_pago(id_edp) ON DELETE CASCADE,
  id_proyecto INTEGER NOT NULL REFERENCES sch_leangsp.tpry_proyecto(id_proyecto),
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

CREATE INDEX IF NOT EXISTS idx_tedp_dte_id_edp ON sch_leangsp.tedp_factura_dte(id_edp);
CREATE INDEX IF NOT EXISTS idx_tedp_dte_folio ON sch_leangsp.tedp_factura_dte(folio_dte);

-- 5. Poblar sch_leangsp.tedp_estado_pago_reporte con los reportes ya vinculados a EDPs existentes
INSERT INTO sch_leangsp.tedp_estado_pago_reporte (
  id_edp, id_reporte_avance, horas_operadas_snap, horas_facturables_snap, horas_sobretiempo_snap
)
SELECT r.id_edp, r.id_reporte_avance, COALESCE(r.horas_operadas,0), COALESCE(r.horas_facturables,0), COALESCE(r.horas_sobretiempo,0)
FROM sch_leangsp.tedp_reporte_avance r
WHERE r.id_edp IS NOT NULL
ON CONFLICT (id_edp, id_reporte_avance) DO NOTHING;

-- 6. Poblar sch_leangsp.tedp_factura_dte si existen facturas en facturas_dte de tedp_estado_pago
INSERT INTO sch_leangsp.tedp_factura_dte (
  id_edp, id_proyecto, folio_dte, tipo_dte, rut_emisor, razon_social_emisor, rut_receptor, razon_social_receptor,
  fecha_emision, fecha_vencimiento, monto_neto, monto_iva, monto_total, archivo_url, nombre_archivo, formato_detectado, observaciones
)
SELECT
  e.id_edp,
  e.id_proyecto,
  COALESCE(f->>'folio_dte', f->>'folio', 'S/F'),
  COALESCE((f->>'tipo_dte')::int, 33),
  COALESCE(f->>'rut_emisor', '52.004.162-1'),
  COALESCE(f->>'empresa_facturadora', 'Grúas San Pablo'),
  COALESCE(f->>'cliente_receptor_rut', 'N/A'),
  COALESCE(f->>'cliente_receptor_nombre', 'N/A'),
  COALESCE((f->>'fecha_emision')::date, e.fecha_emision, CURRENT_DATE),
  (f->>'fecha_vencimiento')::date,
  COALESCE((f->>'monto_neto')::numeric, 0),
  COALESCE((f->>'monto_iva')::numeric, 0),
  COALESCE((f->>'monto_total')::numeric, 0),
  f->>'archivo_url',
  f->>'nombre_archivo',
  COALESCE(f->>'formato_detectado', 'LAUDUS'),
  f->>'observaciones'
FROM sch_leangsp.tedp_estado_pago e,
     jsonb_array_elements(CASE WHEN jsonb_typeof(e.facturas_dte) = 'array' THEN e.facturas_dte ELSE '[]'::jsonb END) f
WHERE NOT EXISTS (
  SELECT 1 FROM sch_leangsp.tedp_factura_dte d WHERE d.id_edp = e.id_edp AND d.folio_dte = COALESCE(f->>'folio_dte', f->>'folio', 'S/F')
);

COMMIT;
