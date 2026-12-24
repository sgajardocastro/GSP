'use strict';

const pool = require('../config/postgresPool');

/**
 * Catálogo canónico de los 15 roles RBAC GSP (SPEC-106 / leanglobal_rbac_standard).
 * Nota: 'Admin' preserva Title Case histórico (id_rol = 1 en DEV y PROD).
 * La verificación de existencia es case-insensitive: UPPER(TRIM(name_rol)) = UPPER($1).
 * id_empresa = 1 replica el estándar de las filas sembradas explícitamente en tsec_roles
 * y evita el default nextval('tsec_roles_id_empresa_seq').
 */
const CANONICAL_ROLES_GSP = [
  { name_rol: 'Admin', description: 'Admin Plataforma', id_empresa: 1, flag_externo: false },
  { name_rol: 'USR-CONSENT', description: 'Rol para firma de consentimiento legal en enrolamiento', id_empresa: 1, flag_externo: false },
  { name_rol: 'GSP_PROG', description: 'Analista de Operaciones GSP', id_empresa: 1, flag_externo: false },
  { name_rol: 'GSP_APROB', description: 'Jefe de Operaciones GSP', id_empresa: 1, flag_externo: false },
  { name_rol: 'GSP_CONTA', description: 'Contabilidad y Finanzas GSP', id_empresa: 1, flag_externo: false },
  { name_rol: 'GSP_EJEC', description: 'Operador / Ejecutor en Terreno GSP', id_empresa: 1, flag_externo: false },
  { name_rol: 'ADM_COM', description: 'Administrador comercial - Visibilidad total de procesos comerciales de todas las empresas', id_empresa: 1, flag_externo: false },
  { name_rol: 'COMERCIAL', description: 'Ejecutivo comercial - Visibilidad exclusiva de sus propios procesos comerciales', id_empresa: 1, flag_externo: false },
  { name_rol: 'COORD', description: 'Coordinador de Operaciones - Gestión y coordinación técnica de faenas y recursos', id_empresa: 1, flag_externo: false },
  { name_rol: 'SECRETARIA', description: 'Secretaria de Operaciones - Confección y liquidación de informes ITS', id_empresa: 1, flag_externo: false },
  { name_rol: 'GSP_TALLER_PROG', description: 'Planificador de Mantenimiento - Programación de pautas preventivas y apertura de OTM', id_empresa: 1, flag_externo: false },
  { name_rol: 'GSP_TALLER_APROB', description: 'Jefe de Taller / Aprobador Mantenimiento - Flota 360°, Radar Horómetros y cierre FES de OTM', id_empresa: 1, flag_externo: false },
  { name_rol: 'GSP_TALLER_EJEC', description: 'Mecánico / Técnico de Taller - Ejecución de OTM en APP Móvil y avisos de falla', id_empresa: 1, flag_externo: false },
  { name_rol: 'GSP_BODEGA', description: 'Inventario WMS & Adquisiciones - Gestión de bodegas, recepción OC, despacho a OTM y compras', id_empresa: 1, flag_externo: false },
  { name_rol: 'GSP_PREV', description: 'Prevención de Riesgos & Documentación - Acreditación personal y documental de flota', id_empresa: 1, flag_externo: false }
];

async function ensureCanonicalRoles(customPool = pool) {
  const inserted = [];
  for (const rol of CANONICAL_ROLES_GSP) {
    const res = await customPool.query(
      `INSERT INTO tsec_roles (name_rol, description, activo, id_empresa, flag_externo)
       SELECT $1::varchar, $2::text, true, $3::int, $4::boolean
       WHERE NOT EXISTS (
         SELECT 1 FROM tsec_roles WHERE UPPER(TRIM(name_rol)) = UPPER($1::varchar)
       )
       RETURNING id_rol, name_rol`,
      [rol.name_rol, rol.description, rol.id_empresa, rol.flag_externo]
    );
    if (res.rows.length > 0) {
      inserted.push(res.rows[0]);
    }
  }

  if (inserted.length > 0) {
    console.log(
      `[RBAC-SEED] Roles canónicos insertados en tsec_roles (${inserted.length}): ` +
      inserted.map(r => `${r.name_rol} (#${r.id_rol})`).join(', ')
    );
  } else {
    console.log(`[RBAC-SEED] Catálogo tsec_roles verificado: ${CANONICAL_ROLES_GSP.length}/${CANONICAL_ROLES_GSP.length} roles canónicos presentes.`);
  }

  return { totalCanonicos: CANONICAL_ROLES_GSP.length, inserted };
}

if (require.main === module) {
  ensureCanonicalRoles()
    .then(() => pool.end())
    .then(() => process.exit(0))
    .catch(async (err) => {
      console.error('[RBAC-SEED] Error ejecutando seed canónico:', err.message);
      try { await pool.end(); } catch (_) {}
      process.exit(1);
    });
}

module.exports = { CANONICAL_ROLES_GSP, ensureCanonicalRoles };
