-- =============================================================================
-- MIGRACIÓN DDL IDEMPOTENTE: MEJORAS INVENTARIO (BODEGA WMS) Y TALLER (MNT)
-- Esquema objetivo: sch_leangsp (DEV) / sch_leangsp_prod (PROD)
-- Fecha: 2026-12-10
-- Specs asociadas: 48, 67, 79, 87, 90, 91, 92, 93, 95, 96, 97
-- =============================================================================

SET search_path TO sch_leangsp, public;

-- ============================================================================
-- 1. BODEGA: EXTENSIÓN DE tinv_movimiento Y tinv_recepcion (TRAZABILIDAD)
-- ============================================================================
ALTER TABLE tinv_movimiento DROP CONSTRAINT IF EXISTS tinv_movimiento_tipo_movimiento_check;
ALTER TABLE tinv_movimiento ADD CONSTRAINT tinv_movimiento_tipo_movimiento_check
    CHECK (tipo_movimiento IN (
        'RECEPCION_COMPRA', 'CARGA_INICIAL', 'SALIDA_OT', 'DEVOLUCION_OT',
        'TRASPASO_SALIDA', 'TRASPASO_ENTRADA', 'SALIDA_TRASPASO', 'ENTRADA_TRASPASO',
        'AJUSTE_CONTEO', 'BAJA_OBSOLESCENCIA', 'BAJA_INVENTARIO', 'REVERSO',
        'INGRESO', 'EGRESO'
    )) NOT VALID;

ALTER TABLE tinv_recepcion
    ADD COLUMN IF NOT EXISTS id_oc BIGINT NULL,
    ADD COLUMN IF NOT EXISTS id_proveedor BIGINT NULL,
    ADD COLUMN IF NOT EXISTS rut_proveedor VARCHAR(30) NULL,
    ADD COLUMN IF NOT EXISTS numero_factura VARCHAR(60) NULL,
    ADD COLUMN IF NOT EXISTS numero_guia VARCHAR(60) NULL,
    ADD COLUMN IF NOT EXISTS fecha_documento DATE NULL,
    ADD COLUMN IF NOT EXISTS observaciones TEXT NULL;

ALTER TABLE tinv_movimiento
    ADD COLUMN IF NOT EXISTS id_recepcion BIGINT NULL,
    ADD COLUMN IF NOT EXISTS id_proveedor BIGINT NULL,
    ADD COLUMN IF NOT EXISTS rut_proveedor VARCHAR(30) NULL,
    ADD COLUMN IF NOT EXISTS proveedor_nombre VARCHAR(200) NULL,
    ADD COLUMN IF NOT EXISTS numero_factura VARCHAR(60) NULL,
    ADD COLUMN IF NOT EXISTS numero_guia VARCHAR(60) NULL,
    ADD COLUMN IF NOT EXISTS costo_unitario_compra NUMERIC(15,2) NULL,
    ADD COLUMN IF NOT EXISTS motivo_baja VARCHAR(50) NULL;

-- ============================================================================
-- 2. COMPRAS & BODEGA: MAESTRO DE PROVEEDORES CON MEMORIA (tcmp_proveedor)
-- ============================================================================
CREATE TABLE IF NOT EXISTS tcmp_proveedor (
    id_proveedor            BIGSERIAL PRIMARY KEY,
    id_empresa              BIGINT NOT NULL DEFAULT 9,
    rut_proveedor           VARCHAR(30) NOT NULL,
    rut_normalizado         VARCHAR(20) NOT NULL UNIQUE,
    razon_social            VARCHAR(200) NOT NULL,
    giro                    VARCHAR(200) NULL,
    contacto_nombre         VARCHAR(150) NULL,
    email                   VARCHAR(150) NULL,
    telefono                VARCHAR(50) NULL,
    direccion               VARCHAR(250) NULL,
    condicion_pago_default  VARCHAR(60) NOT NULL DEFAULT 'Crédito 30 días',
    activo                  BOOLEAN NOT NULL DEFAULT true,
    ultima_compra_at        TIMESTAMPTZ DEFAULT NOW(),
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tcmp_proveedor_busqueda
    ON tcmp_proveedor (razon_social, rut_proveedor);

-- Backfill sistémico desde Órdenes de Compra históricas (tcmp_orden_compra)
INSERT INTO tcmp_proveedor (
    id_empresa, rut_proveedor, rut_normalizado, razon_social,
    contacto_nombre, email, telefono, condicion_pago_default, ultima_compra_at
)
SELECT DISTINCT ON (UPPER(REGEXP_REPLACE(TRIM(rut_proveedor), '[^0-9K]', '', 'gi')))
    COALESCE(id_empresa, 9),
    TRIM(rut_proveedor),
    UPPER(REGEXP_REPLACE(TRIM(rut_proveedor), '[^0-9K]', '', 'gi')) AS rut_norm,
    TRIM(razon_social_proveedor),
    contacto_proveedor,
    email_proveedor,
    telefono_proveedor,
    COALESCE(condicion_pago, 'Crédito 30 días'),
    COALESCE(created_at, NOW())
FROM tcmp_orden_compra
WHERE rut_proveedor IS NOT NULL
  AND TRIM(rut_proveedor) <> ''
  AND TRIM(rut_proveedor) <> '76.000.000-0'
  AND UPPER(REGEXP_REPLACE(TRIM(rut_proveedor), '[^0-9K]', '', 'gi')) <> ''
ORDER BY UPPER(REGEXP_REPLACE(TRIM(rut_proveedor), '[^0-9K]', '', 'gi')), created_at DESC
ON CONFLICT (rut_normalizado) DO NOTHING;

-- ============================================================================
-- 3. TALLER: CONEXIÓN SOLICITUD <-> ENTREGA REPUESTOS E HITOS HORARIOS
-- ============================================================================
ALTER TABLE tmnt_ot_repuesto
    ADD COLUMN IF NOT EXISTS fecha_solicitud TIMESTAMPTZ DEFAULT NOW(),
    ADD COLUMN IF NOT EXISTS id_user_solicita BIGINT NULL,
    ADD COLUMN IF NOT EXISTS fecha_primera_entrega TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS fecha_entrega TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS id_user_entrega BIGINT NULL,
    ADD COLUMN IF NOT EXISTS historial_entregas JSONB NOT NULL DEFAULT '[]'::jsonb;

-- Actualizar trigger de cierre OT para evaluar estado de entrega
CREATE OR REPLACE FUNCTION fn_chk_cierre_ot()
RETURNS TRIGGER AS $$
DECLARE
    v_actividades_pendientes INT;
    v_repuestos_pendientes INT;
BEGIN
    IF TG_TABLE_NAME = 'tmnt_ot' THEN
        IF NEW.estado = 'CERRADA' AND (OLD.estado IS NULL OR OLD.estado <> 'CERRADA') THEN
            SELECT COUNT(*) INTO v_actividades_pendientes
            FROM tmnt_ot_actividad
            WHERE id_ot = NEW.id_ot AND estado <> 'COMPLETADA';

            IF v_actividades_pendientes > 0 THEN
                RAISE EXCEPTION 'No se puede cerrar la OT % porque tiene actividades pendientes.', NEW.numero_ot;
            END IF;

            SELECT COUNT(*) INTO v_repuestos_pendientes
            FROM tmnt_ot_repuesto
            WHERE id_ot = NEW.id_ot
              AND id_producto IS NOT NULL
              AND COALESCE(estado, 'SOLICITADO') IN ('SOLICITADO', 'PARCIAL', 'PENDIENTE');

            IF v_repuestos_pendientes > 0 THEN
                RAISE EXCEPTION 'No se puede cerrar la OT % porque tiene repuestos de bodega pendientes de entrega.', NEW.numero_ot;
            END IF;
        END IF;
    ELSIF TG_TABLE_NAME = 'tmnt_ot_cierre' THEN
        SELECT COUNT(*) INTO v_actividades_pendientes
        FROM tmnt_ot_actividad
        WHERE id_ot = NEW.id_ot AND estado <> 'COMPLETADA';

        IF v_actividades_pendientes > 0 THEN
            RAISE EXCEPTION 'No se puede registrar el cierre de la OT (ID: %) porque tiene actividades pendientes.', NEW.id_ot;
        END IF;

        SELECT COUNT(*) INTO v_repuestos_pendientes
        FROM tmnt_ot_repuesto
        WHERE id_ot = NEW.id_ot
          AND id_producto IS NOT NULL
          AND COALESCE(estado, 'SOLICITADO') IN ('SOLICITADO', 'PARCIAL', 'PENDIENTE');

        IF v_repuestos_pendientes > 0 THEN
            RAISE EXCEPTION 'No se puede registrar el cierre de la OT (ID: %) porque tiene repuestos de bodega pendientes de entrega.', NEW.id_ot;
        END IF;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- 4. TALLER: PAUTAS POR HORAS Y KILÓMETROS
-- ============================================================================
ALTER TABLE tmnt_ot DROP CONSTRAINT IF EXISTS tmnt_ot_codigo_pauta_check;
ALTER TABLE tmnt_ot ALTER COLUMN codigo_pauta TYPE VARCHAR(25);
ALTER TABLE tmnt_ot ADD COLUMN IF NOT EXISTS observaciones TEXT NULL;

ALTER TABLE tmnt_pauta_tarea
    ALTER COLUMN codigo_pauta TYPE VARCHAR(25),
    ADD COLUMN IF NOT EXISTS nombre_pauta VARCHAR(150) NULL,
    ADD COLUMN IF NOT EXISTS unidad_medicion VARCHAR(10) NOT NULL DEFAULT 'HORAS'
        CHECK (unidad_medicion IN ('HORAS', 'KM')),
    ADD COLUMN IF NOT EXISTS intervalo_valor INTEGER NULL;

UPDATE tmnt_pauta_tarea SET unidad_medicion = 'HORAS', intervalo_valor = 250,  nombre_pauta = COALESCE(nombre_pauta, 'Servicio Básico 250 hrs (Filtros, Motor, Niveles)') WHERE codigo_pauta = 'PM250';
UPDATE tmnt_pauta_tarea SET unidad_medicion = 'HORAS', intervalo_valor = 500,  nombre_pauta = COALESCE(nombre_pauta, 'Servicio Intermedio 500 hrs (Transmisión, Dirección, Engrase)') WHERE codigo_pauta = 'PM500';
UPDATE tmnt_pauta_tarea SET unidad_medicion = 'HORAS', intervalo_valor = 1000, nombre_pauta = COALESCE(nombre_pauta, 'Servicio Mayor 1.000 hrs (Hidráulica General, Malacate)') WHERE codigo_pauta = 'PM1000';
UPDATE tmnt_pauta_tarea SET unidad_medicion = 'HORAS', intervalo_valor = 2000, nombre_pauta = COALESCE(nombre_pauta, 'Overhaul Pluma, Hidráulica y Cables 2.000 hrs') WHERE codigo_pauta = 'PM2000';

INSERT INTO tmnt_pauta_tarea (id_empresa, codigo_pauta, nombre_pauta, unidad_medicion, intervalo_valor, familia_equipo, descripcion, horas_estimadas, orden, activo)
SELECT 9, v.codigo_pauta, v.nombre_pauta, 'KM', v.intervalo_valor, 'RODADURA_KM', v.descripcion, v.horas_estimadas, v.orden, true
FROM (VALUES
    ('PMK10000', 'Servicio Preventivo 10.000 km (Motor, Filtros y Niveles)', 10000, 'Cambio de aceite motor y reemplazo de filtros de aceite y combustible primario', 2.0, 1),
    ('PMK10000', 'Servicio Preventivo 10.000 km (Motor, Filtros y Niveles)', 10000, 'Inspección de presión/desgaste de neumáticos, luces, frenos y engrase general de chasis', 1.5, 2),
    ('PMK10000', 'Servicio Preventivo 10.000 km (Motor, Filtros y Niveles)', 10000, 'Revisión de niveles de refrigerante, dirección hidráulica, fugas y tensión de correas', 1.0, 3),
    ('PMK20000', 'Servicio Intermedio 20.000 km (Admisión, Frenos y Rodamientos)', 20000, 'Ejecución completa pauta 10.000 km + reemplazo filtros de aire primario/secundario y secador aire', 2.5, 1),
    ('PMK20000', 'Servicio Intermedio 20.000 km (Admisión, Frenos y Rodamientos)', 20000, 'Regulación y limpieza de frenos, inspección de tambores/discos, mazas y rodamientos', 2.5, 2),
    ('PMK20000', 'Servicio Intermedio 20.000 km (Admisión, Frenos y Rodamientos)', 20000, 'Inspección de alineación, suspensión neumática/ballestas, quinta rueda y pernos de anclaje', 1.5, 3),
    ('PMK40000', 'Servicio Mayor 40.000 km (Transmisión y Diferenciales)', 40000, 'Ejecución completa pauta 20.000 km + cambio de aceite caja de transmisión y diferenciales', 3.5, 1),
    ('PMK40000', 'Servicio Mayor 40.000 km (Transmisión y Diferenciales)', 40000, 'Limpieza/reemplazo de respiraderos, revisión cardán, crucetas y soportes de motor/caja', 2.5, 2),
    ('PMK80000', 'Overhaul Tren Motriz 80.000 km (Sistemas Mayores)', 80000, 'Ejecución completa pauta 40.000 km + calibración de válvulas, limpieza circuito refrigeración y diagnóstico electrónico integral', 6.0, 1)
) AS v(codigo_pauta, nombre_pauta, intervalo_valor, descripcion, horas_estimadas, orden)
WHERE NOT EXISTS (
    SELECT 1 FROM tmnt_pauta_tarea t
    WHERE t.id_empresa = 9 AND t.codigo_pauta = v.codigo_pauta AND t.orden = v.orden
);

-- ============================================================================
-- 5. TALLER: BITÁCORA DE ACTUALIZACIÓN MANUAL DE MEDIDORES (HORÓMETRO / KM)
-- ============================================================================
ALTER TABLE tequ_equipo
    ADD COLUMN IF NOT EXISTS fecha_ajuste_medidor_manual TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS id_user_ajuste_medidor BIGINT NULL;

CREATE TABLE IF NOT EXISTS tmnt_equipo_medidor_log (
    id_medidor_log              BIGSERIAL PRIMARY KEY,
    id_empresa                  BIGINT NOT NULL DEFAULT 9,
    id_equipo                   BIGINT NOT NULL REFERENCES tequ_equipo(id_equipo) ON DELETE CASCADE,
    horometro_grua_anterior     NUMERIC(12,2) NULL,
    horometro_grua_nuevo        NUMERIC(12,2) NULL,
    horometro_chasis_anterior   NUMERIC(12,2) NULL,
    horometro_chasis_nuevo      NUMERIC(12,2) NULL,
    odometro_anterior           NUMERIC(12,2) NULL,
    odometro_nuevo              NUMERIC(12,2) NULL,
    es_rectificacion_baja       BOOLEAN NOT NULL DEFAULT false,
    motivo                      TEXT NOT NULL,
    id_user                     BIGINT NOT NULL,
    nombre_usuario              VARCHAR(150) NOT NULL,
    fecha_registro              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tmnt_medidor_log_equipo
    ON tmnt_equipo_medidor_log (id_equipo, fecha_registro DESC);

-- ============================================================================
-- 6. TALLER: BITÁCORA DE REASIGNACIÓN DE MECÁNICO EN OT
-- ============================================================================
CREATE TABLE IF NOT EXISTS tmnt_ot_asignacion_log (
    id_asignacion_log           BIGSERIAL PRIMARY KEY,
    id_ot                       BIGINT NOT NULL REFERENCES tmnt_ot(id_ot) ON DELETE CASCADE,
    id_tecnico_anterior         BIGINT NULL,
    nombre_tecnico_anterior     VARCHAR(150) NULL,
    id_tecnico_nuevo            BIGINT NOT NULL,
    nombre_tecnico_nuevo        VARCHAR(150) NOT NULL,
    id_user_reasigna            BIGINT NOT NULL,
    nombre_user_reasigna        VARCHAR(150) NOT NULL,
    motivo                      TEXT NOT NULL,
    fecha_cambio                TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tmnt_ot_asignacion_log_ot
    ON tmnt_ot_asignacion_log (id_ot, fecha_cambio DESC);

-- ============================================================================
-- 7. TALLER: CERTIFICADOS DE MANTENCIÓN Y OPERABILIDAD
-- ============================================================================
CREATE SEQUENCE IF NOT EXISTS seq_tmnt_cert_operabilidad START WITH 1 INCREMENT BY 1;

CREATE TABLE IF NOT EXISTS tmnt_certificado_operabilidad (
    id_certificado_op           BIGSERIAL PRIMARY KEY,
    id_empresa                  BIGINT NOT NULL DEFAULT 9,
    folio_certificado           VARCHAR(40) NOT NULL UNIQUE,
    id_equipo                   BIGINT NOT NULL REFERENCES tequ_equipo(id_equipo),
    id_ot_referencia            BIGINT NULL REFERENCES tmnt_ot(id_ot),
    fecha_emision               DATE NOT NULL DEFAULT CURRENT_DATE,
    fecha_vencimiento           DATE NULL,
    horometro_grua              NUMERIC(12,2) NULL,
    horometro_chasis            NUMERIC(12,2) NULL,
    odometro_km                 NUMERIC(12,2) NULL,
    codigo_pauta_aplicada       VARCHAR(25) NULL,
    estado_operabilidad         VARCHAR(35) NOT NULL DEFAULT 'OPERATIVO'
                                CHECK (estado_operabilidad IN ('OPERATIVO', 'OPERATIVO_CON_OBSERVACIONES')),
    cliente_destinatario        VARCHAR(200) NULL,
    faena_proyecto              VARCHAR(200) NULL,
    resumen_trabajos            TEXT NOT NULL,
    observaciones_tecnicas      TEXT NULL,
    checklist_sistemas          JSONB NOT NULL DEFAULT '{}'::jsonb,
    nombre_firmante             VARCHAR(150) NOT NULL,
    cargo_firmante              VARCHAR(100) NOT NULL DEFAULT 'Jefe de Taller',
    rut_firmante                VARCHAR(25) NULL,
    id_user_emite               BIGINT NOT NULL,
    id_doc_pdf                  BIGINT NULL,
    created_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tmnt_cert_op_equipo
    ON tmnt_certificado_operabilidad (id_equipo, fecha_emision DESC);

-- ============================================================================
-- 8. GRANTS DE APLICACIÓN Y SANEAMIENTO DE PLACEHOLDERS
-- NOTA PROD: Al ejecutar en producción cambiar search_path y GRANT a sch_leangsp_prod.
-- ============================================================================
DELETE FROM tcmp_proveedor WHERE rut_normalizado IN ('760000000');
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA sch_leangsp TO usr_leangsp, usrpglgbl;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA sch_leangsp TO usr_leangsp, usrpglgbl;
