-- =============================================================================
-- MIGRACIÓN DDL IDEMPOTENTE + BACKFILL: REQ-1251 (BOD-01 & BOD-03)
-- Esquema objetivo DEV: sch_leangsp
-- Fecha: 2026-12-12
-- Specs asociadas: SPEC-087 (§4.3.2) y SPEC-095 (§7)
-- =============================================================================

SET search_path TO sch_leangsp, public;

-- 1. Ampliación de datos de facturación en maestro tcmp_proveedor
ALTER TABLE tcmp_proveedor
    ADD COLUMN IF NOT EXISTS comuna VARCHAR(100) NULL,
    ADD COLUMN IF NOT EXISTS ciudad VARCHAR(100) NULL,
    ADD COLUMN IF NOT EXISTS email_facturacion VARCHAR(150) NULL;

-- Backfill inicial de email_facturacion desde email comercial cuando esté vacío
UPDATE tcmp_proveedor
SET email_facturacion = email
WHERE email_facturacion IS NULL
  AND email IS NOT NULL
  AND TRIM(email) <> '';

-- 2. Snapshot de datos de facturación del proveedor y columnas Laudus en tcmp_orden_compra
ALTER TABLE tcmp_solicitud_pedido
    ADD COLUMN IF NOT EXISTS codigo_cuenta_laudus VARCHAR(40) NULL,
    ADD COLUMN IF NOT EXISTS nombre_cuenta_laudus VARCHAR(150) NULL,
    ADD COLUMN IF NOT EXISTS centro_costo_laudus VARCHAR(120) NULL;

ALTER TABLE tcmp_orden_compra
    ADD COLUMN IF NOT EXISTS codigo_cuenta_laudus VARCHAR(40) NULL,
    ADD COLUMN IF NOT EXISTS nombre_cuenta_laudus VARCHAR(150) NULL,
    ADD COLUMN IF NOT EXISTS centro_costo_laudus VARCHAR(120) NULL,
    ADD COLUMN IF NOT EXISTS giro_proveedor VARCHAR(200) NULL,
    ADD COLUMN IF NOT EXISTS direccion_proveedor VARCHAR(250) NULL,
    ADD COLUMN IF NOT EXISTS comuna_proveedor VARCHAR(100) NULL,
    ADD COLUMN IF NOT EXISTS ciudad_proveedor VARCHAR(100) NULL,
    ADD COLUMN IF NOT EXISTS email_facturacion_proveedor VARCHAR(150) NULL;

-- 3. Vinculación y backfill sistémico de OCs históricas contra tcmp_proveedor
UPDATE tcmp_orden_compra oc
SET
    id_empresa_proveedor = COALESCE(oc.id_empresa_proveedor, p.id_proveedor),
    giro_proveedor = COALESCE(NULLIF(oc.giro_proveedor, ''), p.giro),
    direccion_proveedor = COALESCE(NULLIF(oc.direccion_proveedor, ''), p.direccion),
    comuna_proveedor = COALESCE(NULLIF(oc.comuna_proveedor, ''), p.comuna),
    ciudad_proveedor = COALESCE(NULLIF(oc.ciudad_proveedor, ''), p.ciudad),
    email_facturacion_proveedor = COALESCE(NULLIF(oc.email_facturacion_proveedor, ''), p.email_facturacion, oc.email_proveedor)
FROM tcmp_proveedor p
WHERE (
    oc.id_empresa_proveedor = p.id_proveedor
    OR (
        oc.rut_proveedor IS NOT NULL
        AND UPPER(REGEXP_REPLACE(TRIM(oc.rut_proveedor), '[^0-9K]', '', 'gi')) = p.rut_normalizado
    )
);

-- 4. Saneamiento defensivo BOD-01: normalizar filas solicitadas desde Taller con estado NULL
UPDATE tmnt_ot_repuesto
SET estado = 'SOLICITADO',
    cantidad_entregada = COALESCE(cantidad_entregada, 0)
WHERE origen_insumo = 'BODEGA_WMS'
  AND estado IS NULL
  AND id_movimiento_kardex IS NULL
  AND COALESCE(cantidad_entregada, 0) = 0;
