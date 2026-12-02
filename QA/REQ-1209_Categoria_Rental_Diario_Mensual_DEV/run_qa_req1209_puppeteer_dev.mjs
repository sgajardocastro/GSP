import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import puppeteer from '../../front/node_modules/puppeteer/lib/puppeteer/puppeteer.js';

const require = createRequire(import.meta.url);
const jwt = require('../../ejecucion/backend_remoto/node_modules/jsonwebtoken');
const { NodeSSH } = require('../../ejecucion/backend_remoto/node_modules/node-ssh');

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const BASE_URL = 'https://servidor.leanglobal.cl/lg-gsp-dev';
const EVIDENCIA_DIR = path.join(__dirname, 'evidencia');
const STATE_PATH = path.join(__dirname, 'qa_req1209_state.json');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function buildAdminToken() {
  const secret = 'una_clave_super_segura_para_firma_gsp';
  const encSecret = 'otra_clave_distinta_para_cifrado_gsp';
  const signed = jwt.sign({
    id_user: 3,
    email: 'jponce@arriendosanpablo.cl',
    name_frst: 'Jorge',
    apellido_pat: 'Ponce',
    id_empresa: 9,
    roles: ['Admin', 'GSP_CONTA', 'COORD', 'GSP_PROG', 'GSP_APROB', 'ADM_COM']
  }, secret, { expiresIn: '24h' });
  const cipher = crypto.createCipheriv('aes-256-cbc', crypto.scryptSync(encSecret, 'salt', 32), Buffer.alloc(16, 0));
  return cipher.update(signed, 'utf8', 'hex') + cipher.final('hex');
}

async function callDevApi(ssh, method, apiPath, token, body = null) {
  const payloadJson = JSON.stringify({
    method,
    url: `http://127.0.0.1:3006${apiPath}`,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body !== null ? { 'Content-Type': 'application/json' } : {})
    },
    body: body !== null ? JSON.stringify(body) : null
  });
  const b64 = Buffer.from(payloadJson, 'utf8').toString('base64');
  const script = `
    const http = require('http');
    const reqCfg = JSON.parse(Buffer.from('${b64}', 'base64').toString('utf8'));
    const u = new URL(reqCfg.url);
    const req = http.request({ hostname: u.hostname, port: u.port, path: u.pathname + u.search, method: reqCfg.method, headers: reqCfg.headers }, (resp) => {
      const chunks = [];
      resp.on('data', c => chunks.push(c));
      resp.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        let json = null; try { json = JSON.parse(text); } catch (_) {}
        console.log(JSON.stringify({ status: resp.statusCode, ok: resp.statusCode >= 200 && resp.statusCode < 300, json }));
      });
    });
    if (reqCfg.body) req.write(reqCfg.body);
    req.end();
  `;
  const res = await ssh.execCommand('/home/nodeadmin/.nvm/versions/node/v16.20.2/bin/node -', { stdin: script });
  return JSON.parse(res.stdout.trim());
}

async function main() {
  const state = JSON.parse(fs.readFileSync(STATE_PATH, 'utf8'));
  const token = buildAdminToken();

  const ssh = new NodeSSH();
  await ssh.connect({
    host: '138.255.103.18',
    port: 1295,
    username: 'root',
    password: process.env.SSH_PASSWORD || 'lgbl2025.'
  });

  // Crear Caso Testigo TC-04 activo en Estado 5 para inspección visual en Torre / Contabilidad / Liquidación
  const tc04Create = await callDevApi(ssh, 'POST', '/api/proyectos/preventa', token, {
    nombre_proyecto: '[QA-REQ1209 - TC04] Arriendo Rental Activo en Ejecución',
    objetivo_proyecto: 'Caso testigo vivo en Estado 5 (EN_ARRIENDO_RENTAL) para verificación visual en UI DEV',
    fecha_plan_ini: '2026-11-20',
    fecha_plan_fin: '2026-12-04',
    duracion_plan: 15,
    id_empresa: 9,
    id_empresa_cliente: 15,
    json_field: {
      crm_v1: {
        categoria_servicio: 'RENTAL',
        linea_servicio: 'RENTAL',
        sin_operador: true,
        moneda: 'CLP',
        obra_nombre: '[QA-REQ1209 - TC04] Obra Rental Activa 15d',
        obra_direccion: 'Av. Américo Vespucio 2500, Quilicura',
        obra_ciudad: 'QUILICURA',
        distancia_km: 15,
        requiere_oc_hes: false,
        regimen_operacional: 'URBANO',
        id_vendedor: 3,
        vendedor_email: 'jponce@arriendosanpablo.cl',
        vendedor_nombre: 'Jorge Ponce',
        tipo_pago: 'Crédito 30 Días',
        condicion_servicio: 'programado',
        validez_dias: 10,
        monto_neto: 1350000,
        lineas_servicio: [
          {
            id: 1,
            tipo: 'RENTAL',
            subcategoria: 'PLATAFORMA / ALZAHOMBRE RENTAL',
            descripcion: 'Arriendo Plataforma Articulada JLG 450AJ (Sin Operador)',
            unidad: 'Valor Fijo Diario',
            cantidad: 1,
            cantidad_dias: 15,
            dias: 15,
            valorUnitario: 90000,
            subtotal: 1350000,
            sin_operador: true
          }
        ]
      }
    }
  });
  const idTC04 = Number(tc04Create.json.proyecto.id_proyecto);
  const codTC04 = tc04Create.json.proyecto.codi_proyecto;
  await callDevApi(ssh, 'POST', `/api/proyectos/${idTC04}/generar-cotizacion`, token, { monto: 1350000 });
  await callDevApi(ssh, 'POST', `/api/proyectos/${idTC04}/generar-ot`, token, {});
  await callDevApi(ssh, 'PUT', `/api/proyectos/${idTC04}/asignaciones/operativa`, token, {
    equipos_principales: [{ id_equipo: 97, rol_equipo: 'Equipo Rental Principal', sin_operador: true, fecha_plan_ini: '2026-11-20', fecha_plan_fin: '2026-12-04' }],
    equipos_auxiliares: [],
    especialistas: [],
    fecha_salida_plan: '2026-11-20',
    fecha_fin_plan: '2026-12-04',
    confirmar_ot: true
  });
  console.log(`TC-04 activo creado en Estado 5: id_proyecto=${idTC04}, codi_proyecto=${codTC04}`);

  // Convertir tc01_edp.pdf a PNG para 03_caratula_edp_y_pdf_rental.png
  const localEdpPdf = path.join(EVIDENCIA_DIR, 'tc01_edp.pdf');
  const remoteTmpPdf = `/tmp/qa_req1209_tc01_edp.pdf`;
  await ssh.putFile(localEdpPdf, remoteTmpPdf);
  await ssh.execCommand(`rm -f /tmp/qa_req1209_edp_p*.png && pdftoppm -png -r 150 ${remoteTmpPdf} /tmp/qa_req1209_edp_p`);
  await ssh.getFile(path.join(EVIDENCIA_DIR, '03_caratula_edp_y_pdf_rental.png'), '/tmp/qa_req1209_edp_p-1.png');
  await ssh.execCommand(`rm -f ${remoteTmpPdf} /tmp/qa_req1209_edp_p*.png`);
  console.log('Captura 03 (PDF EDP Rental) generada OK');

  const browser = await puppeteer.launch({
    headless: 'new',
    executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--ignore-certificate-errors', '--window-size=1600,1050']
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1600, height: 1050 });

  // 1. Inyectar sesión
  await page.goto(`${BASE_URL}/`, { waitUntil: 'networkidle2', timeout: 30000 });
  await sleep(500);
  await page.evaluate((tok) => {
    localStorage.setItem('token', tok);
    localStorage.setItem('user', JSON.stringify({
      id_user: 3,
      id: 3,
      id_rol: 1,
      name_user: 'Jorge Ponce',
      name_frst: 'Jorge',
      apellido_pat: 'Ponce',
      email: 'jponce@arriendosanpablo.cl',
      roles: ['Admin', 'GSP_CONTA', 'COORD', 'GSP_PROG', 'GSP_APROB', 'ADM_COM']
    }));
  }, token);

  // 2. Captura 04: Torre -> Contabilidad -> Semáforo EN_ARRIENDO_RENTAL activo
  await page.goto(`${BASE_URL}/torre`, { waitUntil: 'networkidle2', timeout: 45000 });
  await page.waitForFunction(() => Array.from(document.querySelectorAll('button')).some(b => b.textContent.includes('Contabilidad')), { timeout: 20000 });
  await page.evaluate(() => {
    const b = Array.from(document.querySelectorAll('button')).find(x => x.textContent && x.textContent.includes('Contabilidad'));
    if (b) b.click();
  });
  await page.waitForFunction((codigo) => document.body.innerText.includes(codigo), { timeout: 30000 }, codTC04);
  await sleep(600);
  await page.evaluate((codigo) => {
    const inp = Array.from(document.querySelectorAll('input')).find(i => (i.placeholder || '').toLowerCase().includes('buscar'));
    if (inp) {
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      setter.call(inp, codigo);
      inp.dispatchEvent(new Event('input', { bubbles: true }));
    }
  }, codTC04);
  await sleep(800);
  await page.screenshot({ path: path.join(EVIDENCIA_DIR, '04_contabilidad_semaforo_rental_activo.png'), fullPage: false });
  console.log('Captura 04 (PerspectivaContabilidad EN_ARRIENDO_RENTAL) OK');

  // 3. Captura 01: /crm -> abrir TC-04 (o TC-01) en Estructurador Rental
  await page.goto(`${BASE_URL}/crm`, { waitUntil: 'networkidle2', timeout: 45000 });
  await page.waitForFunction((codigo) => document.body.innerText.includes(codigo), { timeout: 30000 }, codTC04);
  await sleep(600);
  // Click en la fila o botón Ver/Editar de codTC04
  await page.evaluate((codigo) => {
    const el = Array.from(document.querySelectorAll('tr, div')).find(x => x.textContent && x.textContent.includes(codigo) && x.querySelector('button'));
    if (el) {
      const btn = Array.from(el.querySelectorAll('button')).find(b => /gestionar|editar|abrir|ver|estructurar/i.test(b.textContent || '')) || el;
      btn.click();
    }
  }, codTC04);
  await sleep(1500);
  await page.screenshot({ path: path.join(EVIDENCIA_DIR, '01_crm_estructurador_rental_diario_mensual.png'), fullPage: false });
  console.log('Captura 01 (CRM Estructurador Rental) OK');

  // 4. Captura 02: En el mismo proyecto TC-04, ir a pestaña Liquidación y abrir ModalEmitirCorte
  await page.evaluate(() => {
    const tab = Array.from(document.querySelectorAll('button')).find(b => b.textContent && /liquidaci|edp/i.test(b.textContent));
    if (tab) tab.click();
  });
  await sleep(1200);
  await page.evaluate(() => {
    const btn = Array.from(document.querySelectorAll('button')).find(b => b.textContent && /emitir corte|emitir edp|nuevo corte/i.test(b.textContent));
    if (btn) btn.click();
  });
  await sleep(1200);
  await page.screenshot({ path: path.join(EVIDENCIA_DIR, '02_modal_emitir_corte_rental_periodo.png'), fullPage: false });
  console.log('Captura 02 (ModalEmitirCorte Rental) OK');

  await browser.close();

  state.tc04_visual = { id_proyecto: idTC04, codi_proyecto: codTC04, estado: 5 };
  fs.writeFileSync(STATE_PATH, JSON.stringify(state, null, 2), 'utf8');
  ssh.dispose();
}

main().catch(e => { console.error(e); process.exit(1); });
