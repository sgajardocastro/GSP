-- Fix DEV-04 (Ambiente DEV exclusivamente: sch_leangsp)
-- Permite registrar Reports Diarios manuales / Valor Fijo / Rental cuando la OT no tiene operador asignado.
BEGIN;
SET LOCAL search_path TO sch_leangsp, public;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'sch_leangsp'
      AND table_name = 'tedp_reporte_avance'
      AND column_name = 'id_user_operador'
      AND is_nullable = 'NO'
  ) THEN
    ALTER TABLE tedp_reporte_avance
      ALTER COLUMN id_user_operador DROP NOT NULL;
  END IF;
END $$;

COMMIT;
