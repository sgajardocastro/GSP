-- ============================================================================
-- Migración: 20261123_spec139_edp_parciales_prod.sql
-- Esquema objetivo EXCLUSIVO: sch_leangsp_prod (PROD)
-- Ticket / Hito: REQ-1190 / SPEC-139 — Estados de Pago Parciales y Trazabilidad
-- Idempotente 100% (IF NOT EXISTS / guardias dinámicas)
-- ============================================================================

BEGIN;

-- 1. Respaldo preventivo de tablas antes de la mutación DDL
CREATE TABLE IF NOT EXISTS sch_leangsp_prod.tedp_estado_pago_spec139_bak AS 
SELECT *, NOW() as bak_at FROM sch_leangsp_prod.tedp_estado_pago;

CREATE TABLE IF NOT EXISTS sch_leangsp_prod.tedp_reporte_avance_spec139_bak AS 
SELECT *, NOW() as bak_at FROM sch_leangsp_prod.tedp_reporte_avance;

-- 2. Extensión de columnas en sch_leangsp_prod.tedp_estado_pago
ALTER TABLE sch_leangsp_prod.tedp_estado_pago 
  ADD COLUMN IF NOT EXISTS correlativo_edp integer DEFAULT 1,
  ADD COLUMN IF NOT EXISTS tipo_emision character varying(50) DEFAULT 'CIERRE_MENSUAL',
  ADD COLUMN IF NOT EXISTS cerrar_ot_al_facturar boolean DEFAULT true,
  ADD COLUMN IF NOT EXISTS excepcion_piso_minimo boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS motivo_excepcion text,
  ADD COLUMN IF NOT EXISTS dias_liquidados jsonb DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS horas_periodo numeric(10,2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS horas_acumuladas_fecha numeric(10,2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS monto_acumulado_obra_neto numeric(14,2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS monto_descuento_edp_anteriores numeric(14,2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS edps_anteriores_json jsonb DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS flujo_fes_json jsonb DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS snapshot_conciliacion_json jsonb DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS fecha_emision date DEFAULT CURRENT_DATE,
  ADD COLUMN IF NOT EXISTS monto_subtotal_base numeric(14,2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS anulado_por integer,
  ADD COLUMN IF NOT EXISTS fecha_anulacion timestamp with time zone,
  ADD COLUMN IF NOT EXISTS motivo_anulacion text;

-- 3. Asegurar columna id_edp e índice relacional en sch_leangsp_prod.tedp_reporte_avance
ALTER TABLE sch_leangsp_prod.tedp_reporte_avance
  ADD COLUMN IF NOT EXISTS id_edp bigint;

CREATE INDEX IF NOT EXISTS idx_tedp_reporte_avance_id_edp 
  ON sch_leangsp_prod.tedp_reporte_avance(id_edp);

CREATE INDEX IF NOT EXISTS idx_tedp_estado_pago_proy_corr 
  ON sch_leangsp_prod.tedp_estado_pago(id_proyecto, correlativo_edp);

-- 4. Índice de unicidad parcial para evitar números de EDP activos duplicados por proyecto
CREATE UNIQUE INDEX IF NOT EXISTS uq_tedp_proy_numero_activo 
  ON sch_leangsp_prod.tedp_estado_pago(id_proyecto, numero_edp) 
  WHERE estado_edp != 'ANULADO';

COMMIT;
