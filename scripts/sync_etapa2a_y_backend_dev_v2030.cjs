'use strict';

/**
 * Script 1-Clic de Sincronización DEV — Etapa 2A (REQ-1229 + REQ-1230 / v2.0.26)
 * y Paridad Completa Backend DEV bajo línea vigente FE v2.0.27 / BE v2.0.30.
 *
 * SOLO AMBIENTE DEV:
 *   - Esquema PostgreSQL: sch_leangsp
 *   - Backend remoto: /home/nodeadmin/proyectos/lean-services-gsp (PM2 ID 10)
 *   - Frontend remoto: /var/www/html/lg-gsp-dev/ (ya desplegado en v2.0.27)
 * PROHIBIDO tocar PROD (PM2 ID 13, /var/www/html/lg-gsp-prod/, sch_leangsp_prod).
 */

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const { NodeSSH } = require(path.resolve(__dirname, '../ejecucion/backend_remoto/node_modules/node-ssh'));

const TARGET_FE_VERSION = '2.0.27';
const TARGET_BE_VERSION = '2.0.30';
const ETAPA2A_VERSION = '2.0.26';
const REQUIRED_REQS = ['REQ-1229', 'REQ-1230', 'REQ-1231', 'REQ-1232'];

const rootDir = path.resolve(__dirname, '..');
const frontendPkgPath = path.join(rootDir, 'ejecucion/frontend/package.json');
const backendPkgPath = path.join(rootDir, 'ejecucion/backend_remoto/package.json');
const releaseLogPath = path.join(rootDir, 'RELEASE_LOG.md');
const tareasPath = path.join(rootDir, 'Gestión/tareas.md');
const localDistDev = path.join(rootDir, 'ejecucion/frontend/dist_dev');

// Los 14 archivos backend pendientes de subir respecto a 1b5c1cd..HEAD
// (manteniendo intactos package.json 2.0.30 y los 3 controladores ya subidos por deploy_req1232_v2027_dev.cjs)
const BACKEND_FILES_PENDING = [
  'index.js',
  'src/models/proyectoModel.js',
  'src/models/tequEquipoModel.js',
  'src/models/acreditacionModel.js',
  'src/controllers/asignacionRecursosController.js',
  'src/controllers/itsController.js',
  'src/services/clasificadorLineasComercialesService.js',
  'src/services/reportDiarioPdfService.js',
  'src/services/itsPdfService.js',
  'src/services/motorValorizacionService.js',
  'src/services/tarifasOperadorService.js',
  'src/services/slaAuditorService.js',
  'src/utils/__tests__/etapa2aVinculoCotizador.test.js',
  'src/utils/__tests__/clasificadorLineasComerciales.test.js'
];

function validarHardGateLocal() {
  console.log(`[HARD GATE] Validando gobernanza local para FE v${TARGET_FE_VERSION} / BE v${TARGET_BE_VERSION} (+ Etapa 2A v${ETAPA2A_VERSION})...`);
  const fePkg = JSON.parse(fs.readFileSync(frontendPkgPath, 'utf8'));
  const bePkg = JSON.parse(fs.readFileSync(backendPkgPath, 'utf8'));
  if (fePkg.version !== TARGET_FE_VERSION || bePkg.version !== TARGET_BE_VERSION) {
    throw new Error(`Versiones inconsistentes: frontend=${fePkg.version} (esperado ${TARGET_FE_VERSION}), backend=${bePkg.version} (esperado ${TARGET_BE_VERSION})`);
  }

  const releaseText = fs.readFileSync(releaseLogPath, 'utf8');
  if (!releaseText.includes(`Versión \`${TARGET_FE_VERSION}\``) || !releaseText.includes(`Versión ${ETAPA2A_VERSION}`)) {
    throw new Error(`RELEASE_LOG.md debe contener bloques para Versión ${TARGET_FE_VERSION} y Versión ${ETAPA2A_VERSION}`);
  }

  const tareasText = fs.readFileSync(tareasPath, 'utf8');
  for (const reqCod of REQUIRED_REQS) {
    if (!releaseText.includes(reqCod)) {
      throw new Error(`RELEASE_LOG.md no referencia ${reqCod}`);
    }
    const rx = new RegExp(`\\[x\\][^\\n]*\\[${reqCod}\\]`, 'i');
    if (!rx.test(tareasText)) {
      throw new Error(`Gestión/tareas.md no tiene [${reqCod}] marcado como completado ([x])`);
    }
  }

  if (!fs.existsSync(localDistDev) || !fs.existsSync(path.join(localDistDev, 'index.html'))) {
    throw new Error(`No existe compilación frontend DEV en ${localDistDev}.`);
  }

  for (const rel of BACKEND_FILES_PENDING) {
    const full = path.join(rootDir, 'ejecucion/backend_remoto', rel);
    if (!fs.existsSync(full)) {
      throw new Error(`Archivo backend faltante: ${full}`);
    }
    if (rel.endsWith('.js')) {
      execSync(`node --check "${full}"`, { stdio: 'inherit' });
    }
  }
  console.log('[HARD GATE] OK: package.json, RELEASE_LOG.md, Gestión/tareas.md, dist_dev y sintaxis de los 14 archivos backend validados.');
}

async function main() {
  validarHardGateLocal();

  const ssh = new NodeSSH();

  try {
    await ssh.connect({
      host: '138.255.103.18',
      username: 'root',
      password: process.env.SSH_PASSWORD || 'lgbl2025.',
      port: 1295
    });
    console.log('✓ Conectado por SSH a servidor DEV');

    // 1. DDL Aditivo Idempotente en sch_leangsp (Etapa 2A + confirmación REQ-1231)
    console.log('\n[1/5] Ejecutando DDL aditivo e idempotente en sch_leangsp...');
    const ddlSql = `
      SET search_path TO sch_leangsp, public;
      ALTER TABLE tpry_rel_equipo
        ADD COLUMN IF NOT EXISTS uid_linea_comercial VARCHAR(80),
        ADD COLUMN IF NOT EXISTS rol_nodo VARCHAR(30) DEFAULT 'RAIZ';
      CREATE INDEX IF NOT EXISTS idx_tpry_rel_equipo_proy_uid_linea
        ON tpry_rel_equipo(id_proyecto, uid_linea_comercial);
      ALTER TABLE tpry_rel_equipo
        ALTER COLUMN rol_equipo TYPE VARCHAR(255);
      ALTER TABLE tpry_rel_persona
        ALTER COLUMN rol_asignado TYPE VARCHAR(255),
        ALTER COLUMN turnos_plan TYPE VARCHAR(255);
    `;
    const ddlRes = await ssh.execCommand('cd /tmp && sudo -u postgres psql -d postgres -v ON_ERROR_STOP=1', { stdin: ddlSql });
    if (ddlRes.code !== 0) {
      throw new Error('Error en DDL DEV: ' + (ddlRes.stderr || ddlRes.stdout));
    }
    console.log('✓ DDL aditivo sch_leangsp aplicado:', ddlRes.stdout.trim());

    // 2. Subir los 14 archivos Backend pendientes a DEV (sin alterar package.json 2.0.30)
    console.log('\n[2/5] Subiendo 14 archivos backend pendientes a /home/nodeadmin/proyectos/lean-services-gsp/...');
    const backendLocalDir = path.join(rootDir, 'ejecucion/backend_remoto');
    const backendRemoteDir = '/home/nodeadmin/proyectos/lean-services-gsp';
    for (const rel of BACKEND_FILES_PENDING) {
      const localFile = path.join(backendLocalDir, rel);
      const remoteFile = path.posix.join(backendRemoteDir, rel.replace(/\\/g, '/'));
      await ssh.putFile(localFile, remoteFile);
      console.log(`  ✓ ${rel}`);
    }
    await ssh.execCommand('chown -R nodeadmin:nodeadmin /home/nodeadmin/proyectos/lean-services-gsp/index.js /home/nodeadmin/proyectos/lean-services-gsp/src');

    // 3. Backfill Determinista y Seguro en sch_leangsp (SOLO DEV)
    console.log('\n[3/5] Ejecutando backfill determinista Etapa 2A en sch_leangsp...');
    const backfillScript = `
      require('dotenv').config({ path: '/home/nodeadmin/proyectos/lean-services-gsp/.env' });
      const pool = require('/home/nodeadmin/proyectos/lean-services-gsp/src/config/postgresPool');
      const { clasificarLineaComercial } = require('/home/nodeadmin/proyectos/lean-services-gsp/src/services/clasificadorLineasComercialesService');
      const { esCompatibleFamiliaEquipo } = require('/home/nodeadmin/proyectos/lean-services-gsp/src/services/motorValorizacionService');

      (async () => {
        const client = await pool.connect();
        let proyectosActualizadosUid = 0;
        let relActualizadosCasoA = 0;
        let relActualizadosCasoB = 0;
        let relActualizadosAux = 0;
        const proyectosAmbiguos = [];

        try {
          await client.query('SET search_path TO sch_leangsp, public');
          await client.query('BEGIN');

          const proyRes = await client.query('SELECT id_proyecto, json_field FROM tpry_proyecto ORDER BY id_proyecto ASC');
          for (const row of proyRes.rows) {
            const idProy = row.id_proyecto;
            const jf = typeof row.json_field === 'string' ? JSON.parse(row.json_field || '{}') : (row.json_field || {});
            const crm = jf.crm_v1 || {};
            let changedJson = false;

            const asignarUidsArray = (arr) => {
              if (!Array.isArray(arr)) return arr;
              return arr.map((l, idx) => {
                if (!l || typeof l !== 'object') return l;
                const rawUid = String(l._uid || l.uid_linea_comercial || '').trim();
                if (!rawUid || rawUid.startsWith('rel-eq-')) {
                  changedJson = true;
                  return { ...l, _uid: 'lin-' + idProy + '-' + idx };
                }
                return l;
              });
            };

            if (Array.isArray(crm.lineas_servicio)) {
              crm.lineas_servicio = asignarUidsArray(crm.lineas_servicio);
            }
            if (Array.isArray(crm.lineas_operativas_vigentes)) {
              crm.lineas_operativas_vigentes = asignarUidsArray(crm.lineas_operativas_vigentes);
            }
            if (changedJson) {
              jf.crm_v1 = crm;
              await client.query('UPDATE tpry_proyecto SET json_field = $2 WHERE id_proyecto = $1', [idProy, JSON.stringify(jf)]);
              proyectosActualizadosUid++;
            }

            const lineasVigentes = (Array.isArray(crm.lineas_operativas_vigentes) && crm.lineas_operativas_vigentes.length > 0)
              ? crm.lineas_operativas_vigentes
              : (Array.isArray(crm.lineas_servicio) ? crm.lineas_servicio : []);

            const relRes = await client.query(
              \`SELECT re.id_rel_equipo, re.id_equipo, re.seccion_asignacion, re.uid_linea_comercial, re.rol_nodo,
                      e.tipo_equipo, e.modelo
               FROM tpry_rel_equipo re
               LEFT JOIN tequ_equipo e ON re.id_equipo = e.id_equipo
               WHERE re.id_proyecto = $1
                 AND COALESCE(re.estado_real, 'PROGRAMADO') != 'CANCELADO'
                 AND COALESCE(re.seccion_asignacion, 'PRINCIPAL') = 'PRINCIPAL'
                 AND re.uid_linea_comercial IS NULL\`,
              [idProy]
            );

            if (relRes.rows.length > 0 && lineasVigentes.length > 0) {
              const clasificadas = lineasVigentes.map(l => ({ linea: l, info: clasificarLineaComercial(l) }));
              const lineasRaiz = clasificadas.filter(x => x.info.es_principal_operativo);

              if (lineasRaiz.length === 1 && lineasRaiz[0].linea._uid) {
                const uidUnico = String(lineasRaiz[0].linea._uid);
                for (const re of relRes.rows) {
                  await client.query(
                    \`UPDATE tpry_rel_equipo SET uid_linea_comercial = $2, rol_nodo = 'RAIZ' WHERE id_rel_equipo = $1 AND uid_linea_comercial IS NULL\`,
                    [re.id_rel_equipo, uidUnico]
                  );
                  relActualizadosCasoA++;
                }
              } else if (lineasRaiz.length > 1) {
                let huboAmbiguedad = false;
                const usedLineUids = new Set();
                for (const re of relRes.rows) {
                  const matchPorId = lineasRaiz.filter(x =>
                    x.linea._uid &&
                    !usedLineUids.has(x.linea._uid) &&
                    Number(x.linea.equipo_asignado_id || x.linea.id_equipo || 0) === Number(re.id_equipo)
                  );
                  if (matchPorId.length === 1) {
                    const uid = String(matchPorId[0].linea._uid);
                    usedLineUids.add(uid);
                    await client.query(
                      \`UPDATE tpry_rel_equipo SET uid_linea_comercial = $2, rol_nodo = 'RAIZ' WHERE id_rel_equipo = $1 AND uid_linea_comercial IS NULL\`,
                      [re.id_rel_equipo, uid]
                    );
                    relActualizadosCasoB++;
                    continue;
                  }
                  const compatLineas = lineasRaiz.filter(x => x.linea._uid && !usedLineUids.has(x.linea._uid) && esCompatibleFamiliaEquipo(x.linea, re));
                  const compatEquipos = relRes.rows.filter(other => compatLineas.length === 1 && esCompatibleFamiliaEquipo(compatLineas[0].linea, other));
                  if (compatLineas.length === 1 && compatEquipos.length === 1) {
                    const uid = String(compatLineas[0].linea._uid);
                    usedLineUids.add(uid);
                    await client.query(
                      \`UPDATE tpry_rel_equipo SET uid_linea_comercial = $2, rol_nodo = 'RAIZ' WHERE id_rel_equipo = $1 AND uid_linea_comercial IS NULL\`,
                      [re.id_rel_equipo, uid]
                    );
                    relActualizadosCasoB++;
                  } else {
                    huboAmbiguedad = true;
                  }
                }
                if (huboAmbiguedad) {
                  proyectosAmbiguos.push(idProy);
                }
              }
            }
          }

          const auxUpd = await client.query(
            \`UPDATE tpry_rel_equipo
             SET rol_nodo = 'APOYO_OPERATIVO'
             WHERE seccion_asignacion = 'TRASLADO_AUXILIAR'
               AND (rol_nodo IS NULL OR rol_nodo = 'RAIZ')\`
          );
          relActualizadosAux = auxUpd.rowCount || 0;

          await client.query('COMMIT');
          console.log(JSON.stringify({
            proyectosActualizadosUid,
            relActualizadosCasoA,
            relActualizadosCasoB,
            relActualizadosAux,
            proyectosAmbiguos
          }, null, 2));
        } catch (err) {
          await client.query('ROLLBACK').catch(() => {});
          throw err;
        } finally {
          client.release();
          await pool.end();
        }
      })().catch(e => { console.error(e); process.exit(1); });
    `;
    const b64Backfill = Buffer.from(backfillScript, 'utf8').toString('base64');
    const bfRes = await ssh.execCommand(`su - nodeadmin -c "cd /home/nodeadmin/proyectos/lean-services-gsp && echo '${b64Backfill}' | base64 -d | node"`);
    if (bfRes.code !== 0) {
      throw new Error('Error ejecutando backfill DEV: ' + (bfRes.stderr || bfRes.stdout));
    }
    console.log('✓ Backfill DEV completado:\n' + bfRes.stdout.trim());

    // 4. Pruebas unitarias remotas, reinicio PM2 ID 10 y verificación HTTP DEV
    console.log('\n[4/5] Ejecutando pruebas en backend DEV y reiniciando PM2 ID 10...');
    const testRemoteRes = await ssh.execCommand('su - nodeadmin -c "cd /home/nodeadmin/proyectos/lean-services-gsp && node src/utils/__tests__/etapa2aVinculoCotizador.test.js && node src/utils/__tests__/clasificadorLineasComerciales.test.js"');
    if (testRemoteRes.code !== 0) {
      throw new Error('Fallo en tests backend DEV: ' + (testRemoteRes.stderr || testRemoteRes.stdout));
    }
    console.log(testRemoteRes.stdout.trim());

    const pm2Res = await ssh.execCommand('su - nodeadmin -c "pm2 restart 10 --update-env && sleep 2 && pm2 status 10"');
    console.log(pm2Res.stdout.trim());

    const webCode = (await ssh.execCommand('curl -s -o /dev/null -w "%{http_code}" https://servidor.leanglobal.cl/lg-gsp-dev/')).stdout.trim();
    const apiBody = (await ssh.execCommand('curl -s -w "\\n%{http_code}" http://127.0.0.1:3006/api/backlog/version')).stdout.trim();
    const apiLines = apiBody.split('\n');
    const apiCode = apiLines[apiLines.length - 1];
    console.log(`✓ Verificación HTTP DEV: Web=${webCode}, API=${apiCode}, VersionBody=${apiLines.slice(0, -1).join('')}`);
    if (webCode !== '200' || apiCode !== '200') {
      throw new Error(`Verificación HTTP DEV falló: Web=${webCode}, API=${apiCode}`);
    }

    const errLogs = await ssh.execCommand('tail -n 20 /home/nodeadmin/.pm2/logs/lean-services-gsp-error.log');
    console.log('\n[PM2 Error Log Tail]:\n' + (errLogs.stdout || '').trim());

    // 5. Sincronizar tcfg_backlog y tcfg_releases en sch_leangsp (preservando v2.0.27 vigente)
    console.log('\n[5/5] Sincronizando tcfg_backlog y tcfg_releases en sch_leangsp...');
    const govSql = `
      SET search_path TO sch_leangsp, public;
      INSERT INTO sch_leangsp.tcfg_backlog (codigo_req, nombre_requerimiento, descripcion, prioridad, fecha_registro, fecha_implementacion, solicitado_por, estado, creado_por)
      VALUES (
        'REQ-1229',
        'Etapa 2A.1: Roundtrip Idempotente CRM + Catálogo Grúas 500–1500 TON',
        'Preservación idempotente de Valor Fijo Diario, Valor Fijo Mensual, Hora Efectiva y _uid estable en GestorOportunidades.vue y proyectoModel.js (_mergeAsignacionesOperativas Prioridad 0); además extensión de subcategorías Grúas Telescópicas 500–1500 TON en tequEquipoModel.js y tarifasOperadorService.js.',
        'Critica',
        CURRENT_DATE,
        CURRENT_DATE,
        'Jorge Ponce / Sergio Gajardo',
        'Implementado',
        'Sergio Gajardo'
      )
      ON CONFLICT (codigo_req) DO UPDATE
      SET nombre_requerimiento = EXCLUDED.nombre_requerimiento,
          descripcion = EXCLUDED.descripcion,
          estado = 'Implementado',
          fecha_implementacion = CURRENT_DATE,
          updated_at = NOW();

      INSERT INTO sch_leangsp.tcfg_backlog (codigo_req, nombre_requerimiento, descripcion, prioridad, fecha_registro, fecha_implementacion, solicitado_por, estado, creado_por)
      VALUES (
        'REQ-1230',
        'Etapa 2A.2: Vínculo Relacional uid_linea_comercial <-> Patente (Multimáquina I15 y Relevo I14)',
        'Columnas uid_linea_comercial y rol_nodo en tpry_rel_equipo; match determinista Prioridad 0/1 en Report Diario, Control Vivo, ITS y Motor EDP con soporte híbrido y relevos I14.',
        'Critica',
        CURRENT_DATE,
        CURRENT_DATE,
        'Jorge Ponce / Sergio Gajardo',
        'Implementado',
        'Sergio Gajardo'
      )
      ON CONFLICT (codigo_req) DO UPDATE
      SET nombre_requerimiento = EXCLUDED.nombre_requerimiento,
          descripcion = EXCLUDED.descripcion,
          estado = 'Implementado',
          fecha_implementacion = CURRENT_DATE,
          updated_at = NOW();

      INSERT INTO sch_leangsp.tcfg_backlog (codigo_req, nombre_requerimiento, descripcion, prioridad, fecha_registro, fecha_implementacion, solicitado_por, estado, creado_por)
      VALUES (
        'REQ-1231',
        'Persistencia Multi-Tramo Traslados Ida/Retorno, Horas Traslado y Multipatente PMO/RRHH',
        'Identidad por id_rel_equipo en TRASLADO_AUXILIAR, horas_plan explícitas, Ribbon 3 días en Control Vivo, multipatente en Matriz PMO y ampliación VARCHAR(255) en rol_equipo/rol_asignado/turnos_plan.',
        'Critica',
        CURRENT_DATE,
        CURRENT_DATE,
        'Jorge Ponce / Sergio Gajardo',
        'Implementado',
        'Sergio Gajardo'
      )
      ON CONFLICT (codigo_req) DO UPDATE
      SET nombre_requerimiento = EXCLUDED.nombre_requerimiento,
          descripcion = EXCLUDED.descripcion,
          estado = 'Implementado',
          fecha_implementacion = CURRENT_DATE,
          updated_at = NOW();

      INSERT INTO sch_leangsp.tcfg_releases (version, fecha_release, titulo, tipo_release, descripcion_impacto, requerimientos_asociados, publicado_por)
      VALUES (
        'v${ETAPA2A_VERSION}',
        CURRENT_DATE,
        'Ecosistema GSP v${ETAPA2A_VERSION}: Etapa 2A — Roundtrip Idempotente CRM + Vínculo Relacional uid_linea_comercial <-> Patente',
        'Feature',
        'Etapa 2A (2A.1 REQ-1229 y 2A.2 REQ-1230) desplegada en DEV (sch_leangsp) manteniendo vigente FE v${TARGET_FE_VERSION} / BE v${TARGET_BE_VERSION}.',
        '["REQ-1229", "REQ-1230"]'::jsonb,
        'Sergio Gajardo'
      )
      ON CONFLICT (version) DO UPDATE
      SET fecha_release = CURRENT_DATE,
          titulo = EXCLUDED.titulo,
          descripcion_impacto = EXCLUDED.descripcion_impacto,
          requerimientos_asociados = EXCLUDED.requerimientos_asociados;
    `;
    const govRes = await ssh.execCommand('cd /tmp && sudo -u postgres psql -d postgres -v ON_ERROR_STOP=1', { stdin: govSql });
    if (govRes.code !== 0) {
      throw new Error('Error sincronizando gobernanza en sch_leangsp: ' + (govRes.stderr || govRes.stdout));
    }
    console.log('✓ Gobernanza sch_leangsp sincronizada:\n' + govRes.stdout.trim());

    console.log(`\n=== SINCRONIZACIÓN ETAPA 2A + BACKEND DEV (FE v${TARGET_FE_VERSION} / BE v${TARGET_BE_VERSION}) COMPLETADA CON EXITO ===`);
  } finally {
    ssh.dispose();
  }
  process.exit(0);
}

main().catch(err => {
  console.error('ERROR EN SINCRONIZACIÓN DEV:', err);
  process.exit(1);
});
