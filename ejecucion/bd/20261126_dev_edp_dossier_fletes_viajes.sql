-- ==============================================================================
-- MIGRACION DEV (REQ-1198, REQ-1199, REQ-1200, REQ-1201)
-- Dossier EDP Discrecional (INV-EDP-10), Fletes 100% (INV-EDP-11) y Cierre Viajes Zombies (INV-VIAJE-01)
-- Esquema objetivo EXCLUSIVO: sch_leangsp (DEV)
-- Fecha: 2026-11-26
-- ==============================================================================

BEGIN;

-- 1. RESPALDOS PREVIOS OBLIGATORIOS ANTES DE CUALQUIER SANEAMIENTO
CREATE TABLE IF NOT EXISTS sch_leangsp._bak_20261126_viajes_dev AS
SELECT * FROM sch_leangsp.tequ_log_desplazamiento
WHERE estado_trayecto IN ('ASIGNADO', 'EN_RUTA');

CREATE TABLE IF NOT EXISTS sch_leangsp._bak_20261126_edp_det_dev AS
SELECT * FROM sch_leangsp.tedp_estado_pago_detalle;

CREATE TABLE IF NOT EXISTS sch_leangsp._bak_20261126_edp_cab_dev AS
SELECT * FROM sch_leangsp.tedp_estado_pago;

-- 2. DDL IDEMPOTENTE SOBRE sch_leangsp.tedp_estado_pago
ALTER TABLE sch_leangsp.tedp_estado_pago
  ADD COLUMN IF NOT EXISTS incluir_traslado BOOLEAN NOT NULL DEFAULT true;

ALTER TABLE sch_leangsp.tedp_estado_pago
  ADD COLUMN IF NOT EXISTS incluir_anexos_dossier BOOLEAN NOT NULL DEFAULT false;

-- Endurecer NOT NULL en incluir_traslado si preexistia nullable
UPDATE sch_leangsp.tedp_estado_pago
SET incluir_traslado = true
WHERE incluir_traslado IS NULL;

ALTER TABLE sch_leangsp.tedp_estado_pago
  ALTER COLUMN incluir_traslado SET DEFAULT true,
  ALTER COLUMN incluir_traslado SET NOT NULL;

-- 3. SANEAMIENTO DE VIAJES ZOMBIES EN sch_leangsp.tequ_log_desplazamiento
-- Nota de esquema: la columna de observaciones en tequ_log_desplazamiento es obs_termino
UPDATE sch_leangsp.tequ_log_desplazamiento l
SET
  estado_trayecto = 'FINALIZADO',
  obs_termino = COALESCE(NULLIF(TRIM(l.obs_termino), '') || ' | ', '') || 'CIERRE_ADMIN_AUTOMATICO_OT_CONCLUIDA_20261126'
FROM sch_leangsp.tpry_proyecto p
WHERE p.id_proyecto = l.id_proyecto
  AND l.estado_trayecto IN ('ASIGNADO', 'EN_RUTA')
  AND (
    COALESCE(p.id_proyecto_estado, 0) >= 6
    OR EXISTS (
      SELECT 1
      FROM sch_leangsp.tits_informe_termino i
      WHERE i.id_proyecto = l.id_proyecto
        AND i.estado_its = 'CONCLUIDO'
    )
  );

-- 4. SANEAMIENTO DE DETALLES DE FLETE 0.5 EN EDPs BORRADOR (INV-EDP-11)
WITH deltas AS (
  SELECT
    d.id_edp,
    SUM(d.precio_unitario - d.monto_subtotal) AS delta_neto
  FROM sch_leangsp.tedp_estado_pago_detalle d
  INNER JOIN sch_leangsp.tedp_estado_pago e ON e.id_edp = d.id_edp
  WHERE e.estado_edp = 'BORRADOR'
    AND (d.cantidad::text = '0.5' OR d.cantidad = 0.5)
  GROUP BY d.id_edp
),
upd_det AS (
  UPDATE sch_leangsp.tedp_estado_pago_detalle d
  SET
    cantidad = 1,
    monto_subtotal = d.precio_unitario
  FROM sch_leangsp.tedp_estado_pago e
  WHERE e.id_edp = d.id_edp
    AND e.estado_edp = 'BORRADOR'
    AND (d.cantidad::text = '0.5' OR d.cantidad = 0.5)
  RETURNING d.id_edp_detalle, d.id_edp
)
UPDATE sch_leangsp.tedp_estado_pago e
SET
  monto_subtotal_base = COALESCE(e.monto_subtotal_base, 0) + deltas.delta_neto,
  monto_neto = GREATEST(0, COALESCE(e.monto_neto, 0) + deltas.delta_neto),
  monto_iva = ROUND(GREATEST(0, COALESCE(e.monto_neto, 0) + deltas.delta_neto) * 0.19),
  monto_total = GREATEST(0, COALESCE(e.monto_neto, 0) + deltas.delta_neto) + ROUND(GREATEST(0, COALESCE(e.monto_neto, 0) + deltas.delta_neto) * 0.19)
FROM deltas
WHERE e.id_edp = deltas.id_edp
  AND deltas.delta_neto <> 0;

-- 5. VERIFICACION POST-CONDICION EN sch_leangsp (DEV)
DO $$
DECLARE
  v_zombies_restantes INTEGER;
  v_borrador_05_restantes INTEGER;
BEGIN
  SELECT COUNT(*) INTO v_zombies_restantes
  FROM sch_leangsp.tequ_log_desplazamiento l
  JOIN sch_leangsp.tpry_proyecto p ON p.id_proyecto = l.id_proyecto
  WHERE l.estado_trayecto IN ('ASIGNADO', 'EN_RUTA')
    AND (
      COALESCE(p.id_proyecto_estado, 0) >= 6
      OR EXISTS (SELECT 1 FROM sch_leangsp.tits_informe_termino i WHERE i.id_proyecto = l.id_proyecto AND i.estado_its = 'CONCLUIDO')
    );

  SELECT COUNT(*) INTO v_borrador_05_restantes
  FROM sch_leangsp.tedp_estado_pago_detalle d
  JOIN sch_leangsp.tedp_estado_pago e ON e.id_edp = d.id_edp
  WHERE e.estado_edp = 'BORRADOR'
    AND (d.cantidad::text = '0.5' OR d.cantidad = 0.5);

  IF v_zombies_restantes > 0 THEN
    RAISE EXCEPTION 'Fallo saneamiento viajes DEV: quedan % viajes zombies en OTs concluidas', v_zombies_restantes;
  END IF;

  IF v_borrador_05_restantes > 0 THEN
    RAISE EXCEPTION 'Fallo saneamiento fletes 0.5 DEV: quedan % detalles en BORRADOR', v_borrador_05_restantes;
  END IF;

  RAISE NOTICE '[DEV MIGRACION OK] 0 viajes zombies en OTs concluidas, 0 detalles 0.5 en EDPs BORRADOR.';
END $$;

COMMIT;
