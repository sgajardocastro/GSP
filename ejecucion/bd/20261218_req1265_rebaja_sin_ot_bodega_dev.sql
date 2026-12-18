-- =============================================================================
-- MIGRACIÓN DDL IDEMPOTENTE: REQ-1265 — Rebaja Autónoma sin OT en Bodega
-- Esquema objetivo DEV: sch_leangsp (PROHIBIDO PROD)
-- Fecha: 2026-12-18
-- Spec asociada: .agents/specs/17_wms_inventario_spec.md (§5)
-- =============================================================================

SET search_path TO sch_leangsp, public;

-- 1. Ampliar CHECK de tipo_movimiento en tinv_movimiento para admitir SALIDA_AUTONOMA
ALTER TABLE tinv_movimiento DROP CONSTRAINT IF EXISTS tinv_movimiento_tipo_movimiento_check;
ALTER TABLE tinv_movimiento ADD CONSTRAINT tinv_movimiento_tipo_movimiento_check
    CHECK (tipo_movimiento IN (
        'RECEPCION_COMPRA', 'CARGA_INICIAL', 'SALIDA_OT', 'DEVOLUCION_OT',
        'TRASPASO_SALIDA', 'TRASPASO_ENTRADA', 'SALIDA_TRASPASO', 'ENTRADA_TRASPASO',
        'AJUSTE_CONTEO', 'BAJA_OBSOLESCENCIA', 'BAJA_INVENTARIO', 'REVERSO',
        'INGRESO', 'EGRESO', 'SALIDA_AUTONOMA'
    )) NOT VALID;

-- 2. Columnas relacionales de autorización y respaldo LG-Storage en tinv_movimiento
ALTER TABLE tinv_movimiento
    ADD COLUMN IF NOT EXISTS categoria_consumo VARCHAR(40) NULL,
    ADD COLUMN IF NOT EXISTS receptor_area_persona VARCHAR(150) NULL,
    ADD COLUMN IF NOT EXISTS autorizado_por_nombre VARCHAR(150) NULL,
    ADD COLUMN IF NOT EXISTS autorizado_por_correo VARCHAR(150) NULL,
    ADD COLUMN IF NOT EXISTS fecha_autorizacion DATE NULL,
    ADD COLUMN IF NOT EXISTS id_doc_autorizacion INTEGER NULL REFERENCES tfmg_file(id_doc) ON DELETE SET NULL;

ALTER TABLE tinv_movimiento DROP CONSTRAINT IF EXISTS tinv_movimiento_categoria_consumo_check;
ALTER TABLE tinv_movimiento ADD CONSTRAINT tinv_movimiento_categoria_consumo_check
    CHECK (categoria_consumo IS NULL OR categoria_consumo IN ('INSUMO_LIMPIEZA', 'EPP_TRANSITORIO')) NOT VALID;

-- 3. Secuencia correlativa para folios RSO-YYMM-XXXX e índice parcial de bitácora
CREATE SEQUENCE IF NOT EXISTS seq_tinv_rebaja_sin_ot_folio START 1;

CREATE INDEX IF NOT EXISTS idx_tinv_mov_rebaja_sin_ot
    ON tinv_movimiento (id_empresa, fecha_movimiento DESC)
    WHERE tipo_movimiento = 'SALIDA_AUTONOMA' AND documento_tipo = 'REBAJA_SIN_OT';

-- 4. Permisos a roles de aplicación en DEV
GRANT ALL PRIVILEGES ON TABLE tinv_movimiento TO usr_leangsp, usrpglgbl;
GRANT USAGE, SELECT ON SEQUENCE seq_tinv_rebaja_sin_ot_folio TO usr_leangsp, usrpglgbl;
