-- ============================================================================
-- Seed Idempotente: 15 Roles Canónicos RBAC GSP (SPEC-106 / REQ-1274)
-- Derivado de: SUP-20261224-01 (GSP_BODEGA / GSP_PREV)
-- Gobernanza: SIN prefijo de esquema (usar search_path del ambiente activo)
-- Nota: Comparación case-insensitive UPPER(TRIM(name_rol)) = UPPER(...)
--       para preservar 'Admin' (Title Case) y evitar duplicados.
--       id_empresa = 1 explícito para evitar nextval('tsec_roles_id_empresa_seq').
-- ============================================================================

INSERT INTO tsec_roles (name_rol, description, activo, id_empresa, flag_externo)
SELECT 'Admin', 'Admin Plataforma', true, 1, false
WHERE NOT EXISTS (SELECT 1 FROM tsec_roles WHERE UPPER(TRIM(name_rol)) = UPPER('Admin'));

INSERT INTO tsec_roles (name_rol, description, activo, id_empresa, flag_externo)
SELECT 'USR-CONSENT', 'Rol para firma de consentimiento legal en enrolamiento', true, 1, false
WHERE NOT EXISTS (SELECT 1 FROM tsec_roles WHERE UPPER(TRIM(name_rol)) = UPPER('USR-CONSENT'));

INSERT INTO tsec_roles (name_rol, description, activo, id_empresa, flag_externo)
SELECT 'GSP_PROG', 'Analista de Operaciones GSP', true, 1, false
WHERE NOT EXISTS (SELECT 1 FROM tsec_roles WHERE UPPER(TRIM(name_rol)) = UPPER('GSP_PROG'));

INSERT INTO tsec_roles (name_rol, description, activo, id_empresa, flag_externo)
SELECT 'GSP_APROB', 'Jefe de Operaciones GSP', true, 1, false
WHERE NOT EXISTS (SELECT 1 FROM tsec_roles WHERE UPPER(TRIM(name_rol)) = UPPER('GSP_APROB'));

INSERT INTO tsec_roles (name_rol, description, activo, id_empresa, flag_externo)
SELECT 'GSP_CONTA', 'Contabilidad y Finanzas GSP', true, 1, false
WHERE NOT EXISTS (SELECT 1 FROM tsec_roles WHERE UPPER(TRIM(name_rol)) = UPPER('GSP_CONTA'));

INSERT INTO tsec_roles (name_rol, description, activo, id_empresa, flag_externo)
SELECT 'GSP_EJEC', 'Operador / Ejecutor en Terreno GSP', true, 1, false
WHERE NOT EXISTS (SELECT 1 FROM tsec_roles WHERE UPPER(TRIM(name_rol)) = UPPER('GSP_EJEC'));

INSERT INTO tsec_roles (name_rol, description, activo, id_empresa, flag_externo)
SELECT 'ADM_COM', 'Administrador comercial - Visibilidad total de procesos comerciales de todas las empresas', true, 1, false
WHERE NOT EXISTS (SELECT 1 FROM tsec_roles WHERE UPPER(TRIM(name_rol)) = UPPER('ADM_COM'));

INSERT INTO tsec_roles (name_rol, description, activo, id_empresa, flag_externo)
SELECT 'COMERCIAL', 'Ejecutivo comercial - Visibilidad exclusiva de sus propios procesos comerciales', true, 1, false
WHERE NOT EXISTS (SELECT 1 FROM tsec_roles WHERE UPPER(TRIM(name_rol)) = UPPER('COMERCIAL'));

INSERT INTO tsec_roles (name_rol, description, activo, id_empresa, flag_externo)
SELECT 'COORD', 'Coordinador de Operaciones - Gestión y coordinación técnica de faenas y recursos', true, 1, false
WHERE NOT EXISTS (SELECT 1 FROM tsec_roles WHERE UPPER(TRIM(name_rol)) = UPPER('COORD'));

INSERT INTO tsec_roles (name_rol, description, activo, id_empresa, flag_externo)
SELECT 'SECRETARIA', 'Secretaria de Operaciones - Confección y liquidación de informes ITS', true, 1, false
WHERE NOT EXISTS (SELECT 1 FROM tsec_roles WHERE UPPER(TRIM(name_rol)) = UPPER('SECRETARIA'));

INSERT INTO tsec_roles (name_rol, description, activo, id_empresa, flag_externo)
SELECT 'GSP_TALLER_PROG', 'Planificador de Mantenimiento - Programación de pautas preventivas y apertura de OTM', true, 1, false
WHERE NOT EXISTS (SELECT 1 FROM tsec_roles WHERE UPPER(TRIM(name_rol)) = UPPER('GSP_TALLER_PROG'));

INSERT INTO tsec_roles (name_rol, description, activo, id_empresa, flag_externo)
SELECT 'GSP_TALLER_APROB', 'Jefe de Taller / Aprobador Mantenimiento - Flota 360°, Radar Horómetros y cierre FES de OTM', true, 1, false
WHERE NOT EXISTS (SELECT 1 FROM tsec_roles WHERE UPPER(TRIM(name_rol)) = UPPER('GSP_TALLER_APROB'));

INSERT INTO tsec_roles (name_rol, description, activo, id_empresa, flag_externo)
SELECT 'GSP_TALLER_EJEC', 'Mecánico / Técnico de Taller - Ejecución de OTM en APP Móvil y avisos de falla', true, 1, false
WHERE NOT EXISTS (SELECT 1 FROM tsec_roles WHERE UPPER(TRIM(name_rol)) = UPPER('GSP_TALLER_EJEC'));

INSERT INTO tsec_roles (name_rol, description, activo, id_empresa, flag_externo)
SELECT 'GSP_BODEGA', 'Inventario WMS & Adquisiciones - Gestión de bodegas, recepción OC, despacho a OTM y compras', true, 1, false
WHERE NOT EXISTS (SELECT 1 FROM tsec_roles WHERE UPPER(TRIM(name_rol)) = UPPER('GSP_BODEGA'));

INSERT INTO tsec_roles (name_rol, description, activo, id_empresa, flag_externo)
SELECT 'GSP_PREV', 'Prevención de Riesgos & Documentación - Acreditación personal y documental de flota', true, 1, false
WHERE NOT EXISTS (SELECT 1 FROM tsec_roles WHERE UPPER(TRIM(name_rol)) = UPPER('GSP_PREV'));
