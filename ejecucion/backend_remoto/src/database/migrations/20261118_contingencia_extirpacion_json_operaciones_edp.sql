-- ==============================================================================
-- MIGRACIÓN DE CONTINGENCIA: EXTIRPACIÓN DE JSON EN OPERACIONES Y EDP
-- Ecosistema: Grúas San Pablo (GSP) / LeanGlobal Platform
-- Esquema Objetivo: sch_leangsp (DEV)
-- Fecha: 2026-11-18
-- ==============================================================================

BEGIN;

-- 1. RESPALDOS PREVIOS DE CONTINGENCIA (_bak_contingencia_20261118)
CREATE TABLE IF NOT EXISTS sch_leangsp.tpry_proyecto_bak_contingencia AS 
SELECT * FROM sch_leangsp.tpry_proyecto;

CREATE TABLE IF NOT EXISTS sch_leangsp.tpry_rel_persona_bak_contingencia AS 
SELECT * FROM sch_leangsp.tpry_rel_persona;

CREATE TABLE IF NOT EXISTS sch_leangsp.tpry_rel_equipo_bak_contingencia AS 
SELECT * FROM sch_leangsp.tpry_rel_equipo;

CREATE TABLE IF NOT EXISTS sch_leangsp.tedp_estado_pago_bak_contingencia AS 
SELECT * FROM sch_leangsp.tedp_estado_pago;

-- 2. EVOLUCIÓN DDL EN sch_leangsp.tpry_rel_persona
ALTER TABLE sch_leangsp.tpry_rel_persona 
ADD COLUMN IF NOT EXISTS id_equipo INT REFERENCES sch_leangsp.tequ_equipo(id_equipo);

ALTER TABLE sch_leangsp.tpry_rel_persona 
ADD COLUMN IF NOT EXISTS orden_turno INT NOT NULL DEFAULT 1;

-- 3. EVOLUCIÓN DDL EN sch_leangsp.tpry_rel_equipo
ALTER TABLE sch_leangsp.tpry_rel_equipo 
ADD COLUMN IF NOT EXISTS seccion_asignacion VARCHAR(30) NOT NULL DEFAULT 'PRINCIPAL';

ALTER TABLE sch_leangsp.tpry_rel_equipo 
ADD COLUMN IF NOT EXISTS genera_report_diario BOOLEAN NOT NULL DEFAULT true;

-- 4. EVOLUCIÓN DDL EN sch_leangsp.tedp_estado_pago (CIRCUITO FES, AJUSTES Y DTE RELACIONAL)
ALTER TABLE sch_leangsp.tedp_estado_pago 
ADD COLUMN IF NOT EXISTS paso_actual INT DEFAULT 1;

ALTER TABLE sch_leangsp.tedp_estado_pago 
ADD COLUMN IF NOT EXISTS firma_1_analista JSONB;

ALTER TABLE sch_leangsp.tedp_estado_pago 
ADD COLUMN IF NOT EXISTS firma_2_contabilidad JSONB;

ALTER TABLE sch_leangsp.tedp_estado_pago 
ADD COLUMN IF NOT EXISTS firma_3_comercial JSONB;

ALTER TABLE sch_leangsp.tedp_estado_pago 
ADD COLUMN IF NOT EXISTS edp_flujo_estado VARCHAR(50) DEFAULT 'BORRADOR';

ALTER TABLE sch_leangsp.tedp_estado_pago 
ADD COLUMN IF NOT EXISTS descuento_tesoreria NUMERIC(14,2) DEFAULT 0;

ALTER TABLE sch_leangsp.tedp_estado_pago 
ADD COLUMN IF NOT EXISTS ajustes_tesoreria JSONB;

ALTER TABLE sch_leangsp.tedp_estado_pago 
ADD COLUMN IF NOT EXISTS solicitudes_ajuste JSONB;

ALTER TABLE sch_leangsp.tedp_estado_pago 
ADD COLUMN IF NOT EXISTS ordenes_compra JSONB;

ALTER TABLE sch_leangsp.tedp_estado_pago 
ADD COLUMN IF NOT EXISTS facturas_dte JSONB;

-- 5. RECONCILIACIÓN Y SANEAMIENTO HISTÓRICO DETERMINISTA PARA CASO TESTIGO PROYECTO 114
-- Asegurar equipo 46 (DDZY.98-6) en tpry_rel_equipo con fechas plan
INSERT INTO sch_leangsp.tpry_rel_equipo (
    id_proyecto, id_equipo, rol_equipo, seccion_asignacion, genera_report_diario, fecha_plan_ini, fecha_plan_fin, estado_real, id_user_creacion
)
SELECT 114, 46, 'Grúa Telescópica Principal', 'PRINCIPAL', true, '2026-11-17 08:00:00', '2026-11-18 18:00:00', 'PROGRAMADO', 55
WHERE NOT EXISTS (
    SELECT 1 FROM sch_leangsp.tpry_rel_equipo WHERE id_proyecto = 114 AND id_equipo = 46
);

-- Asegurar Sergio Gajardo (id_user 55) como Operador Titular (orden_turno 1)
INSERT INTO sch_leangsp.tpry_rel_persona (
    id_proyecto, id_user, id_equipo, rol_asignado, orden_turno, fecha_plan_ini, fecha_plan_fin, estado_real, id_user_creacion
)
SELECT 114, 55, 46, 'Operador Grúa', 1, '2026-11-17 08:00:00', '2026-11-18 18:00:00', 'PROGRAMADO', 55
WHERE NOT EXISTS (
    SELECT 1 FROM sch_leangsp.tpry_rel_persona WHERE id_proyecto = 114 AND id_user = 55 AND orden_turno = 1
);

-- Asegurar Jorge Ponce (id_user 3) como Rigger / Relevo (orden_turno 2)
INSERT INTO sch_leangsp.tpry_rel_persona (
    id_proyecto, id_user, id_equipo, rol_asignado, orden_turno, fecha_plan_ini, fecha_plan_fin, estado_real, id_user_creacion
)
SELECT 114, 3, 46, 'Rigger', 2, '2026-11-17 08:00:00', '2026-11-18 18:00:00', 'PROGRAMADO', 55
WHERE NOT EXISTS (
    SELECT 1 FROM sch_leangsp.tpry_rel_persona WHERE id_proyecto = 114 AND id_user = 3
);

-- Actualizar estado de proyecto 114 a 5 (Preparación / Faena) para reflejar su viaje arribado y report
UPDATE sch_leangsp.tpry_proyecto 
SET id_proyecto_estado = 5 
WHERE id_proyecto = 114 AND id_proyecto_estado < 5;

COMMIT;
