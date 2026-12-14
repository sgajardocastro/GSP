-- =====================================================================================
-- REQ-1254 / SPEC-038 v3.10.0 (§17 INV-EDP-26)
-- Ampliación de Edición Completa en EDP: Subtotal Manual por Línea y Overrides/Recálculo
-- de Totalizadores de Horas en Carátula Web y PDF Oficial (Ambiente: DEV - sch_leangsp)
-- =====================================================================================

BEGIN;

ALTER TABLE sch_leangsp.tedp_estado_pago
  ADD COLUMN IF NOT EXISTS horas_facturables_override NUMERIC(10,2) NULL,
  ADD COLUMN IF NOT EXISTS horas_sobretiempo_override NUMERIC(10,2) NULL,
  ADD COLUMN IF NOT EXISTS monto_sobretiempo_override NUMERIC(14,2) NULL;

ALTER TABLE sch_leangsp.tedp_estado_pago_detalle
  ADD COLUMN IF NOT EXISTS subtotal_manual BOOLEAN NOT NULL DEFAULT false;

COMMIT;
