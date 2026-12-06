-- Delta de columnas para tedp_estado_pago (sch_leangsp DEV)
BEGIN;

ALTER TABLE sch_leangsp.tedp_estado_pago 
  ADD COLUMN IF NOT EXISTS fecha_emision date DEFAULT CURRENT_DATE,
  ADD COLUMN IF NOT EXISTS monto_subtotal_base numeric(14,2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS anulado_por integer,
  ADD COLUMN IF NOT EXISTS fecha_anulacion timestamp with time zone,
  ADD COLUMN IF NOT EXISTS motivo_anulacion text;

COMMIT;
