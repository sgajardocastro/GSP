'use strict';

/**
 * Script 1-Clic de Despliegue DEV — REQ-1232 (Frontend v2.0.27 / Backend v2.0.30)
 * Bloqueo Estricto "PDF Oficial" EDP sin Firma Hito 1 FES (INV-EDP-12 Opción B)
 * y Cierre Residual Adjuntos Report (SPEC-088 §6.9).
 * SOLO AMBIENTE DEV:
 *   - Esquema PostgreSQL: sch_leangsp
 *   - Backend remoto: /home/nodeadmin/proyectos/lean-services-gsp (PM2 ID 10)
 *   - Frontend remoto: /var/www/html/lg-gsp-dev/
 * PROHIBIDO tocar PROD (PM2 ID 13, /var/www/html/lg-gsp-prod/, sch_leangsp_prod).
 */

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const { NodeSSH } = require(path.resolve(__dirname, '../ejecucion/backend_remoto/node_modules/node-ssh'));

const TARGET_FE_VERSION = '2.0.27';
const TARGET_BE_VERSION = '2.0.30';
const REQUIRED_REQ = 'REQ-1232';

const rootDir = path.resolve(__dirname, '..');
const frontendPkgPath = path.join(rootDir, 'ejecucion/frontend/package.json');
const backendPkgPath = path.join(rootDir, 'ejecucion/backend_remoto/package.json');
const releaseLogPath = path.join(rootDir, 'RELEASE_LOG.md');
const tareasPath = path.join(rootDir, 'Gestión/tareas.md');
const localDistDev = path.join(rootDir, 'ejecucion/frontend/dist_dev');

const BACKEND_FILES = [
  'src/controllers/estadoPagoController.js',
  'src/controllers/reportDiarioController.js',
  'src/controllers/controlVivoController.js',
  'package.json'
];

function validarHardGateLocal() {
  console.log(`[HARD GATE] Validando gobernanza local para FE v${TARGET_FE_VERSION} / BE v${TARGET_BE_VERSION}...`);
  const fePkg = JSON.parse(fs.readFileSync(frontendPkgPath, 'utf8'));
  const bePkg = JSON.parse(fs.readFileSync(backendPkgPath, 'utf8'));
  if (fePkg.version !== TARGET_FE_VERSION || bePkg.version !== TARGET_BE_VERSION) {
    throw new Error(`Versiones inconsistentes: frontend=${fePkg.version}, backend=${bePkg.version}`);
  }

  const releaseText = fs.readFileSync(releaseLogPath, 'utf8');
  if (!releaseText.includes(`Versión \`${TARGET_FE_VERSION}\``) || !releaseText.includes(REQUIRED_REQ)) {
    throw new Error(`RELEASE_LOG.md no contiene bloque válido para Versión ${TARGET_FE_VERSION} y ${REQUIRED_REQ}`);
  }

  const tareasText = fs.readFileSync(tareasPath, 'utf8');
  const rx = new RegExp(`\\[x\\][^\\n]*\\[${REQUIRED_REQ}\\]`, 'i');
  if (!rx.test(tareasText)) {
    throw new Error(`Gestión/tareas.md no tiene [${REQUIRED_REQ}] marcado como completado ([x])`);
  }

  if (!fs.existsSync(localDistDev) || !fs.existsSync(path.join(localDistDev, 'index.html'))) {
    throw new Error(`No existe compilación frontend DEV en ${localDistDev}. Ejecuta "npm run build:dev" primero.`);
  }

  for (const rel of BACKEND_FILES) {
    const full = path.join(rootDir, 'ejecucion/backend_remoto', rel);
    if (!fs.existsSync(full)) {
      throw new Error(`Archivo backend faltante: ${full}`);
    }
    if (rel.endsWith('.js')) {
      execSync(`node --check "${full}"`, { stdio: 'inherit' });
    }
  }
  console.log('[HARD GATE] OK: package.json, RELEASE_LOG.md, Gestión/tareas.md, dist_dev y sintaxis backend validados.');
}

async function main() {
  validarHardGateLocal();

  const ssh = new NodeSSH();
  const tarLocal = path.join(rootDir, 'dist_dev_v2027_tmp.tar.gz');

  try {
    await ssh.connect({
      host: '138.255.103.18',
      username: 'root',
      password: process.env.SSH_PASSWORD || 'lgbl2025.',
      port: 1295
    });
    console.log('✓ Conectado por SSH a servidor DEV');

    console.log('\n[1/4] Subiendo archivos backend actualizados a /home/nodeadmin/proyectos/lean-services-gsp...');
    for (const rel of BACKEND_FILES) {
      const localFile = path.join(rootDir, 'ejecucion/backend_remoto', rel);
      const remoteFile = `/home/nodeadmin/proyectos/lean-services-gsp/${rel}`;
      await ssh.putFile(localFile, remoteFile);
      console.log(`  -> ${rel}`);
    }
    await ssh.execCommand('chown -R nodeadmin:nodeadmin /home/nodeadmin/proyectos/lean-services-gsp/src /home/nodeadmin/proyectos/lean-services-gsp/package.json');

    console.log('\n[2/4] Reiniciando PM2 ID 10 (lean-services-gsp DEV)...');
    const pm2Res = await ssh.execCommand('su - nodeadmin -c "pm2 restart 10 --update-env && sleep 2 && pm2 status 10"');
    console.log(pm2Res.stdout.trim());

    console.log('\n[3/4] Empaquetando y desplegando dist_dev a /var/www/html/lg-gsp-dev/...');
    execSync(`tar -czf "${tarLocal}" -C "${localDistDev}" .`);
    await ssh.putFile(tarLocal, '/tmp/dist_dev_v2027_tmp.tar.gz');
    const extRes = await ssh.execCommand('tar -xzf /tmp/dist_dev_v2027_tmp.tar.gz -C /var/www/html/lg-gsp-dev/ && chown -R nginx:nginx /var/www/html/lg-gsp-dev/ && chmod -R 755 /var/www/html/lg-gsp-dev/ && rm -f /tmp/dist_dev_v2027_tmp.tar.gz');
    if (extRes.code !== 0) {
      throw new Error('Error extrayendo dist_dev en DEV: ' + (extRes.stderr || extRes.stdout));
    }
    if (fs.existsSync(tarLocal)) fs.unlinkSync(tarLocal);

    const webCode = (await ssh.execCommand('curl -s -o /dev/null -w "%{http_code}" https://servidor.leanglobal.cl/lg-gsp-dev/')).stdout.trim();
    const apiCode = (await ssh.execCommand('curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:3006/api/backlog/version')).stdout.trim();
    console.log(`✓ Verificación HTTP DEV: Web=${webCode}, API=${apiCode}`);
    if (webCode !== '200' || apiCode !== '200') {
      throw new Error(`Verificación HTTP DEV falló: Web=${webCode}, API=${apiCode}`);
    }

    console.log('\n[4/4] Sincronizando tcfg_backlog y tcfg_releases en sch_leangsp...');
    const govSql = `
      SET search_path TO sch_leangsp, public;
      INSERT INTO sch_leangsp.tcfg_backlog (codigo_req, nombre_requerimiento, descripcion, prioridad, fecha_registro, fecha_implementacion, solicitado_por, estado, creado_por)
      VALUES (
        'REQ-1232',
        'Bloqueo Estricto PDF Oficial EDP sin Firma Hito 1 FES (INV-EDP-12 Opción B) y Cierre Residual Adjuntos Report',
        'Candado HTTP 403 EDP_NO_VISADO en generarPdfEdp sin ?preview_borrador=1 de Control de Gestión/Contabilidad (aplica a ADMIN y COMERCIAL); ocultamiento UI pre-Hito 1 en GestorOportunidades, Torre, Carátula, Matriz O2C, Contabilidad y Documentos; y cierre residual de id_doc_pdf y docs_incluidos_pdf en controlVivoController, reportDiarioController y ModalVisorReport.',
        'Critica',
        CURRENT_DATE,
        CURRENT_DATE,
        'Sergio Gajardo',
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
        'v${TARGET_FE_VERSION}',
        CURRENT_DATE,
        'Portal Web GSP v${TARGET_FE_VERSION} / Backend v${TARGET_BE_VERSION}: Bloqueo Estricto PDF Oficial EDP sin Firma Hito 1 FES + Cierre Adjuntos Report',
        'Security',
        'Implementación E2E SPEC-038 INV-EDP-12 Opción B y SPEC-088 §6.9 en DEV (sch_leangsp).',
        '["REQ-1232"]'::jsonb,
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

    const errLogs = await ssh.execCommand('tail -n 20 /home/nodeadmin/.pm2/logs/lean-services-gsp-error.log');
    console.log('\n[PM2 Error Log Tail]:\n' + (errLogs.stdout || '').trim());

    console.log(`\n=== DESPLIEGUE REQ-1232 (FE v${TARGET_FE_VERSION} / BE v${TARGET_BE_VERSION}) EN DEV COMPLETADO CON EXITO ===`);
  } finally {
    if (fs.existsSync(tarLocal)) {
      try { fs.unlinkSync(tarLocal); } catch (_) {}
    }
    ssh.dispose();
  }
  process.exit(0);
}

main().catch(err => {
  console.error('ERROR EN DESPLIEGUE DEV:', err);
  process.exit(1);
});
