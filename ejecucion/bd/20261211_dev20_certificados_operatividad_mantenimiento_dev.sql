-- ============================================================================
-- MIGRACIÓN IDEMPOTENTE DEV-20 (SPEC-67 §19):
-- Constancias Oficiales de Operatividad y de Mantenimiento (LG-Storage)
-- Esquema destino: sch_leangsp (DEV)
-- ============================================================================

SET search_path TO sch_leangsp, public;

-- 1. Secuencia correlativa para CONSTANCIA DE MANTENIMIENTO (NRO XXXX)
-- Continúa inmediatamente después de la muestra real NRO 1366 (CCCB38 / GPT-118)
CREATE SEQUENCE IF NOT EXISTS seq_tmnt_constancia_mant_nro START WITH 1367 INCREMENT BY 1;

-- 2. Ampliación relacional de tmnt_certificado_operabilidad
ALTER TABLE tmnt_certificado_operabilidad
    ALTER COLUMN resumen_trabajos DROP NOT NULL;

ALTER TABLE tmnt_certificado_operabilidad
    ADD COLUMN IF NOT EXISTS tipo_certificado        VARCHAR(25) NOT NULL DEFAULT 'OPERATIVIDAD',
    ADD COLUMN IF NOT EXISTS nro_constancia          INTEGER NULL,
    ADD COLUMN IF NOT EXISTS tipo_equipo_snapshot    VARCHAR(100) NULL,
    ADD COLUMN IF NOT EXISTS patente_snapshot        VARCHAR(30) NULL,
    ADD COLUMN IF NOT EXISTS marca_snapshot          VARCHAR(100) NULL,
    ADD COLUMN IF NOT EXISTS modelo_snapshot         VARCHAR(100) NULL,
    ADD COLUMN IF NOT EXISTS numero_serie_snapshot   VARCHAR(100) NULL,
    ADD COLUMN IF NOT EXISTS codigo_interno_snapshot VARCHAR(50) NULL,
    ADD COLUMN IF NOT EXISTS tipo_mante_texto        VARCHAR(100) NULL,
    ADD COLUMN IF NOT EXISTS fecha_mantencion        DATE NULL,
    ADD COLUMN IF NOT EXISTS horometro_prox_mantto   NUMERIC(12,2) NULL,
    ADD COLUMN IF NOT EXISTS odometro_prox_km        NUMERIC(12,2) NULL,
    ADD COLUMN IF NOT EXISTS lugar_mantencion        VARCHAR(120) NULL DEFAULT 'Temuco',
    ADD COLUMN IF NOT EXISTS id_doc_firma            BIGINT NULL;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'chk_tmnt_cert_op_tipo'
          AND conrelid = 'tmnt_certificado_operabilidad'::regclass
    ) THEN
        ALTER TABLE tmnt_certificado_operabilidad
            ADD CONSTRAINT chk_tmnt_cert_op_tipo
            CHECK (tipo_certificado IN ('OPERATIVIDAD', 'MANTENIMIENTO'));
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_tmnt_cert_op_tipo
    ON tmnt_certificado_operabilidad (tipo_certificado, fecha_emision DESC);

CREATE INDEX IF NOT EXISTS idx_tmnt_cert_op_doc_pdf
    ON tmnt_certificado_operabilidad (id_doc_pdf)
    WHERE id_doc_pdf IS NOT NULL;

-- 3. Parámetros corporativos y de firmante en tmnt_parametro (id_empresa = 9)
INSERT INTO tmnt_parametro (id_empresa, clave, valor, fecha_actualizacion)
VALUES
    (9, 'cert_emisor_razon_social', 'Arriendo de Maquinaria San Pablo', NOW()),
    (9, 'cert_emisor_giro', 'Arriendo de Maquinaria', NOW()),
    (9, 'cert_emisor_direccion', 'Kilometro 9,5 Camino a Labranza', NOW()),
    (9, 'cert_emisor_ciudad', 'Temuco', NOW()),
    (9, 'cert_emisor_contacto', 'Email: contacto@arriendosanpablo.cl - Celular: +5694437725', NOW()),
    (9, 'cert_emisor_web', 'www.arriendosanpablo.cl', NOW()),
    (9, 'cert_destinatario_default', 'SAN PABLO CONTROL DE SERVICIO INTERNO', NOW()),
    (9, 'cert_firmante_nombre', 'Alan Sarpi', NOW()),
    (9, 'cert_firmante_cargo_operatividad', 'Jefe de Mantenimiento', NOW()),
    (9, 'cert_firmante_cargo_mantenimiento', 'Jefe Departamento de Mantención', NOW()),
    (9, 'cert_firmante_id_doc_firma', '', NOW())
ON CONFLICT (id_empresa, clave) DO NOTHING;

-- 4. Backfill sistémico de snapshots para certificados previos sin datos de equipo
UPDATE tmnt_certificado_operabilidad c
SET
    tipo_equipo_snapshot    = COALESCE(NULLIF(TRIM(c.tipo_equipo_snapshot), ''), NULLIF(TRIM(e.tipo_equipo), ''), NULLIF(TRIM(cat.nombre_categoria), ''), 'Grua'),
    patente_snapshot        = COALESCE(NULLIF(TRIM(c.patente_snapshot), ''), e.patente),
    marca_snapshot          = COALESCE(NULLIF(TRIM(c.marca_snapshot), ''), NULLIF(TRIM(e.marca), ''), b.nombre_marca),
    modelo_snapshot         = COALESCE(NULLIF(TRIM(c.modelo_snapshot), ''), NULLIF(TRIM(e.modelo), ''), m.nombre_modelo),
    numero_serie_snapshot   = COALESCE(NULLIF(TRIM(c.numero_serie_snapshot), ''), NULLIF(TRIM(e.numero_serie), ''), '0000'),
    codigo_interno_snapshot = COALESCE(NULLIF(TRIM(c.codigo_interno_snapshot), ''), NULLIF(TRIM(e.codigo_interno), ''), e.patente)
FROM tequ_equipo e
LEFT JOIN tequ_subcategoria sub ON e.id_subcategoria = sub.id_subcategoria
LEFT JOIN tequ_categoria cat ON sub.id_categoria = cat.id_categoria
LEFT JOIN tequ_modelo m ON e.id_modelo = m.id_modelo
LEFT JOIN tequ_marca b ON m.id_marca = b.id_marca
WHERE c.id_equipo = e.id_equipo
  AND (
      c.patente_snapshot IS NULL
      OR c.marca_snapshot IS NULL
      OR c.modelo_snapshot IS NULL
      OR c.numero_serie_snapshot IS NULL
      OR c.codigo_interno_snapshot IS NULL
      OR c.tipo_equipo_snapshot IS NULL
  );

-- 5. Grants de aplicación
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA sch_leangsp TO usr_leangsp, usrpglgbl;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA sch_leangsp TO usr_leangsp, usrpglgbl;
