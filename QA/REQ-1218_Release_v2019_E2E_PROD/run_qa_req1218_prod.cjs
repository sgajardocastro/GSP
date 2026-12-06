/**
 * ============================================================================
 * SUITE DE CERTIFICACION QA ESPEJO 100% REAL EN PROD (WEB + PWA + BD + PDF-LIB)
 * Requerimiento : REQ-1218 / Release v2.0.19 (Incluye REQ-1217)
 * Ambiente      : PROD (https://servidor.leanglobal.cl/lg-gsp-prod/ | pwa-gsp-prod/ | sch_leangsp_prod)
 * Especialista  : qa-business-specialist (Zero-Trust Auditing)
 * Politica Datos: Ejecucion Espejo Controlada (Principio 5B) + x-qa-silent: 1 + Teardown Controlado
 * ============================================================================
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const https = require('https');
const url = require('url');
const os = require('os');

const ROOT_DIR = path.resolve(__dirname, '../..');
const { Pool } = require(path.join(ROOT_DIR, 'ejecucion/backend_remoto/node_modules/pg'));
const jwt = require(path.join(ROOT_DIR, 'ejecucion/backend_remoto/node_modules/jsonwebtoken'));
const { PDFDocument, StandardFonts, rgb } = require(path.join(ROOT_DIR, 'ejecucion/backend_remoto/node_modules/pdf-lib'));
const { NodeSSH } = require(path.join(ROOT_DIR, 'ejecucion/backend_remoto/node_modules/node-ssh'));
const PUPPETEER_ESM_URL = url.pathToFileURL(path.join(ROOT_DIR, 'front/node_modules/puppeteer/lib/puppeteer/puppeteer.js')).href;

const EVIDENCIA_DIR = path.join(__dirname, 'evidencia');
if (!fs.existsSync(EVIDENCIA_DIR)) {
  fs.mkdirSync(EVIDENCIA_DIR, { recursive: true });
}

const DB_URL_PROD = 'postgresql://usr_leangsp_prod:usr_gsp_prod_2026!@138.255.103.18:5432/postgres';
const WEB_BASE = 'https://servidor.leanglobal.cl/lg-gsp-prod';
const PWA_BASE = 'https://servidor.leanglobal.cl/pwa-gsp-prod';
const API_BASE = 'https://servidor.leanglobal.cl/lg-gsp-prod/api';

const JWT_SECRET = 'una_clave_super_segura_para_firma_gsp';
const JWT_ENCRYPT_SECRET = 'otra_clave_distinta_para_cifrado_gsp';

const ID_USER_ADMIN = 1;       // lguser@arriendosanpablo.cl (PIN FES: 1234)
const PIN_FES_ADMIN = '1234';
const ID_EQUIPO_GRUA = 54;     // CHGC.99-4 | LIEBHERR LTM-1400 (GRUAS TELESCOPICAS)
const ID_OPERADOR = 8;         // DANIEL SEPULVEDA (GSP_EJEC)

const DUMMY_PNG_B64 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAIAAAAlC+aJAAAACXBIWXMAAAsTAAALEwEAmpwYAAAAbUlEQVR4nO3PQREAMAjAMNh/6W240I4h2TMz9w58tXoA1gJYCWAlgJUAVgJYCWAlgJUAVgJYCWAlgJUAVgJYCWAlgJUAVgJYCWAlgJUAVgJYCWAlgJUAVgJYCWAlgJUAVgJYCWAlgJUAVgI+3gN82x9t2wAAAABJRU5ErkJggg==';

const pool = new Pool({ connectionString: DB_URL_PROD });
const resultados = [];

function registrarPrueba(id, eslabon, caso, esperado, obtenido, ok) {
  const veredicto = ok ? 'PASA' : 'FALLA';
  resultados.push({ id, eslabon, caso, esperado, obtenido, veredicto });
  console.log(`[${veredicto}] ${id} (${eslabon}) - ${caso} | Obtenido: ${obtenido}`);
}

function generateEncryptedToken(userPayload) {
  const rawJwt = jwt.sign(userPayload, JWT_SECRET, { expiresIn: '4h' });
  const key = crypto.scryptSync(JWT_ENCRYPT_SECRET, 'salt', 32);
  const cipher = crypto.createCipheriv('aes-256-cbc', key, Buffer.alloc(16, 0));
  let encrypted = cipher.update(rawJwt, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  return encrypted;
}

function apiBinaryRequest(endpointPath, token) {
  return new Promise((resolve, reject) => {
    const reqUrl = new URL(API_BASE + endpointPath);
    const req = https.request(
      {
        hostname: reqUrl.hostname,
        port: 443,
        path: reqUrl.pathname + reqUrl.search,
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
          'x-qa-silent': '1'
        }
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, buffer: Buffer.concat(chunks) }));
      }
    );
    req.on('error', reject);
    req.end();
  });
}

async function createHojaVerdePdf(filePath, codiProyecto) {
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([595, 842]);
  const font = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  page.drawText('HOJA VERDE DE TERRENO - RESPALDO FISICO ESCANEADO (PROD QA)', {
    x: 50,
    y: 780,
    size: 13,
    font,
    color: rgb(0.05, 0.45, 0.2)
  });
  page.drawText(`OT Testigo PROD: ${codiProyecto} | QA REQ-1218 Release v2.0.19`, {
    x: 50,
    y: 750,
    size: 11,
    font,
    color: rgb(0.1, 0.1, 0.1)
  });
  page.drawText('Firma Mandante Terreno: CONFORME (Documento adjunto para Dossier EDP)', {
    x: 50,
    y: 720,
    size: 10,
    font,
    color: rgb(0.2, 0.2, 0.2)
  });
  const bytes = await pdfDoc.save();
  fs.writeFileSync(filePath, bytes);
  return filePath;
}

async function saveScreenshot(targetPage, fileName) {
  const buf = await targetPage.screenshot({ fullPage: true });
  const dest = path.join(EVIDENCIA_DIR, fileName);
  fs.writeFileSync(dest, buf);
  console.log(`  [IMG] ${fileName}`);
}

const fechaHoyChile = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Santiago' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function clickButtonByText(page, textSubstr) {
  return page.evaluate((sub) => {
    const btns = Array.from(document.querySelectorAll('button, [role="button"]')).filter(b => b.offsetParent !== null);
    const target = btns.find((b) => !b.disabled && (b.innerText || '').toUpperCase().includes(sub.toUpperCase()));
    if (!target) return false;
    target.click();
    return true;
  }, textSubstr);
}

async function enterPin4Digits(page, pin) {
  const inputs = await page.$$('input[type="password"]');
  const visInputs = [];
  for (const inp of inputs) {
    if (await page.evaluate(el => el.offsetParent !== null, inp)) visInputs.push(inp);
  }
  if (visInputs.length >= 4) {
    for (let i = 0; i < 4; i++) {
      await visInputs[i].click();
      await page.keyboard.type(pin[i]);
    }
    return true;
  }
  return false;
}

async function setInputByPlaceholder(page, placeholderSubstr, value) {
  return page.evaluate((sub, val) => {
    const inputs = Array.from(document.querySelectorAll('input, textarea'));
    const el = inputs.find((i) => !i.disabled && (i.placeholder || '').includes(sub));
    if (!el) return false;
    const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set;
    setter.call(el, val);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  }, placeholderSubstr, value);
}

async function safeDelete(client, label, sql, params) {
  try {
    const res = await client.query(sql, params);
    console.log(`  [TEARDOWN] ${label}: ${res.rowCount} fila(s) eliminada(s)`);
    return res.rowCount;
  } catch (err) {
    console.log(`  [TEARDOWN-WARN] ${label}: ${err.message}`);
    return 0;
  }
}

(async () => {
  const client = await pool.connect();
  await client.query('SET search_path TO sch_leangsp_prod, public');

  const userRes = await client.query(`
    SELECT u.id_user, u.email, u.name_frst, u.apellido_pat, u.rut, u.id_empresa,
           array_agg(r.name_rol ORDER BY r.name_rol) AS roles
    FROM tsec_users u
    JOIN tsec_user_roles ur ON u.id_user = ur.id_user
    JOIN tsec_roles r ON ur.id_rol = r.id_rol
    WHERE u.id_user = $1
    GROUP BY u.id_user, u.email, u.name_frst, u.apellido_pat, u.rut, u.id_empresa
  `, [ID_USER_ADMIN]);
  const adminUser = userRes.rows[0];
  const adminToken = generateEncryptedToken({
    id_user: adminUser.id_user,
    email: adminUser.email,
    id_empresa: adminUser.id_empresa || 9,
    roles: adminUser.roles
  });

  const opRes = await client.query(`
    SELECT id_user, email, name_frst, apellido_pat, rut
    FROM tsec_users WHERE id_user = $1
  `, [ID_OPERADOR]);
  const opUser = opRes.rows[0];

  const { default: puppeteer } = await import(PUPPETEER_ESM_URL);
  const browser = await puppeteer.launch({
    headless: 'new',
    executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--ignore-certificate-errors', '--window-size=1440,900']
  });

  const hoy = fechaHoyChile();
  const obraTag = `[QA-PROD-REQ1218 - v2.0.19] Montaje Mixto ${Date.now().toString().slice(-4)}`;
  let idProyecto = null;
  let codiProyecto = null;
  let idReporteAvance = null;
  let idEdp = null;
  let edpPdfDefaultPages = 0;
  let edpPdfExclPages = 0;
  let edpHasDraftLock = false;
  let itsPdfValid = false;
  let cajaBlanca = {};
  let pm2SilentLogs = [];

  try {
    // =========================================================================
    // PASO 1: WEB PROD - CREAR COTIZACION MIXTA EN GestorOportunidades.vue
    // =========================================================================
    console.log('\n--- PASO 1: WEB PROD - COTIZACION MIXTA (GestorOportunidades.vue) ---');
    const page = await browser.newPage();
    await page.setExtraHTTPHeaders({ 'x-qa-silent': '1' });
    await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
    page.on('dialog', async (d) => {
      console.log(`  [DIALOG] ${d.type()}: ${d.message().replace(/\n/g, ' ').slice(0, 140)}`);
      await d.accept();
    });

    await page.evaluateOnNewDocument((tok, usr) => {
      localStorage.setItem('token', tok);
      localStorage.setItem('user', JSON.stringify({
        id_user: usr.id_user,
        email: usr.email,
        name_frst: usr.name_frst,
        apellido_pat: usr.apellido_pat,
        rut: usr.rut,
        id_empresa: usr.id_empresa || 9,
        roles: usr.roles
      }));
    }, adminToken, adminUser);

    await page.goto(`${WEB_BASE}/crm`, { waitUntil: 'networkidle2', timeout: 30000 });
    await page.waitForFunction(() => document.body.innerText.includes('Gestor de Oportunidades'), { timeout: 20000 });
    await sleep(1200);

    // 1.1 Seleccionar Cliente Mandante (PL EDIFICACIONES) via mousedown
    const searchCliInput = await page.$('input[placeholder*="Buscar por Nombre"]');
    await searchCliInput.click();
    await page.keyboard.type('PL EDIFICACIONES', { delay: 20 });
    await page.waitForFunction(() => document.body.innerText.includes('76058018-K'), { timeout: 10000 });
    await sleep(300);
    await page.evaluate(() => {
      const items = Array.from(document.querySelectorAll('div')).filter(el =>
        el.innerText && el.innerText.includes('PL EDIFICACIONES') && el.innerText.includes('RUT:') && el.offsetParent !== null
      );
      if (items.length > 0) {
        items[items.length - 1].dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
      }
    });
    await sleep(800);

    // 1.2 Completar contacto, 5 selectores obligatorios, distancia, obra, fechas, descripcion
    await setInputByPlaceholder(page, 'Nombre solicitante', 'Juan Mandante QA PROD');
    await setInputByPlaceholder(page, 'Ej: +569', '+56988887777');
    await setInputByPlaceholder(page, 'contacto@empresa.cl', 'qa.mandante@leanglobal.cl');

    await page.evaluate(() => {
      const selects = Array.from(document.querySelectorAll('select'));
      for (const s of selects) {
        const opts = Array.from(s.options);
        const noOpt = opts.find(o => o.text.includes('NO ('));
        if (noOpt) {
          s.value = noOpt.value;
          s.dispatchEvent(new Event('change', { bubbles: true }));
        }
      }
    });

    await setInputByPlaceholder(page, 'Ej. 15 km', '25');
    await setInputByPlaceholder(page, 'Celulosa Laja', obraTag);
    await setInputByPlaceholder(page, 'Av. Industrial 450', 'Av. Industrial 1218');
    await setInputByPlaceholder(page, 'Concepción', 'Santiago');
    await setInputByPlaceholder(page, 'Ej: 15 km (ida desde base)', '25');

    await page.evaluate((hoyDate) => {
      const dtInputs = Array.from(document.querySelectorAll('input[type="datetime-local"]'));
      if (dtInputs[0]) {
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
        setter.call(dtInputs[0], `${hoyDate}T08:00`);
        dtInputs[0].dispatchEvent(new Event('input', { bubbles: true }));
        dtInputs[0].dispatchEvent(new Event('change', { bubbles: true }));
      }
      if (dtInputs[1]) {
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
        setter.call(dtInputs[1], `${hoyDate}T18:00`);
        dtInputs[1].dispatchEvent(new Event('input', { bubbles: true }));
        dtInputs[1].dispatchEvent(new Event('change', { bubbles: true }));
      }
      const textareas = Array.from(document.querySelectorAll('textarea'));
      for (const ta of textareas) {
        if (!ta.disabled && ta.offsetParent !== null) {
          const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
          setter.call(ta, 'Servicio de izaje mixto QA PROD REQ-1218 v2.0.19 (Grua 8h min + Personal Valor Fijo + Traslado Valor Fijo)');
          ta.dispatchEvent(new Event('input', { bubbles: true }));
          ta.dispatchEvent(new Event('change', { bubbles: true }));
        }
      }
    }, hoy);

    // 1.3 Pestana ESTRUCTURADOR DE SERVICIOS: 3 lineas mixtas
    await clickButtonByText(page, 'ESTRUCTURADOR DE SERVICIOS');
    await sleep(600);
    const initialRows = await page.evaluate(() => document.querySelectorAll('table tbody tr').length);
    for (let r = initialRows; r < 3; r++) {
      await clickButtonByText(page, '+ Agregar Línea');
      await sleep(300);
    }

    // Fila 0: GRUA (Horas Diarias Minimas = 8)
    await page.evaluate(() => {
      const r0 = document.querySelectorAll('table tbody tr')[0];
      const sels = r0.querySelectorAll('select');
      const catOpt = Array.from(sels[0].options).find(o => o.value.includes('GRUA'));
      if (catOpt) {
        sels[0].value = catOpt.value;
        sels[0].dispatchEvent(new Event('change', { bubbles: true }));
      }
    });
    await sleep(400);
    await page.evaluate(() => {
      const r0 = document.querySelectorAll('table tbody tr')[0];
      const sels = r0.querySelectorAll('select');
      if (sels[1] && sels[1].options.length > 1) {
        sels[1].value = sels[1].options[1].value;
        sels[1].dispatchEvent(new Event('change', { bubbles: true }));
      }
      if (sels[2]) {
        const uOpt = Array.from(sels[2].options).find(o => o.value === 'Horas Diarias Minimas');
        if (uOpt) {
          sels[2].value = uOpt.value;
          sels[2].dispatchEvent(new Event('change', { bubbles: true }));
        }
      }
    });
    await sleep(300);
    await page.evaluate(() => {
      const r0 = document.querySelectorAll('table tbody tr')[0];
      const textInp = r0.querySelector('input[type="text"]');
      if (textInp) {
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
        setter.call(textInp, 'Arriendo Grua Telescopica LTM-1400 8h Min');
        textInp.dispatchEvent(new Event('input', { bubbles: true }));
      }
      const numInps = Array.from(r0.querySelectorAll('input')).filter(i => i.type !== 'checkbox' && i.type !== 'text');
      const vals = [1, 8, 450000];
      numInps.slice(0, 3).forEach((inp, idx) => {
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
        setter.call(inp, String(vals[idx]));
        inp.dispatchEvent(new Event('input', { bubbles: true }));
        inp.dispatchEvent(new Event('change', { bubbles: true }));
      });
    });

    // Fila 1: PERSONAL CERTIFICADO (Valor Fijo)
    await page.evaluate(() => {
      const r1 = document.querySelectorAll('table tbody tr')[1];
      const sels = r1.querySelectorAll('select');
      const catOpt = Array.from(sels[0].options).find(o => o.value.includes('PERSONAL'));
      if (catOpt) {
        sels[0].value = catOpt.value;
        sels[0].dispatchEvent(new Event('change', { bubbles: true }));
      }
    });
    await sleep(400);
    await page.evaluate(() => {
      const r1 = document.querySelectorAll('table tbody tr')[1];
      const sels = r1.querySelectorAll('select');
      if (sels[1] && sels[1].options.length > 1) {
        sels[1].value = sels[1].options[1].value;
        sels[1].dispatchEvent(new Event('change', { bubbles: true }));
      }
      if (sels[2]) {
        const uOpt = Array.from(sels[2].options).find(o => o.value === 'Valor Fijo');
        if (uOpt) {
          sels[2].value = uOpt.value;
          sels[2].dispatchEvent(new Event('change', { bubbles: true }));
        }
      }
    });
    await sleep(300);
    await page.evaluate(() => {
      const r1 = document.querySelectorAll('table tbody tr')[1];
      const textInp = r1.querySelector('input[type="text"]');
      if (textInp) {
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
        setter.call(textInp, 'Rigger Certificado Jornada Mixta');
        textInp.dispatchEvent(new Event('input', { bubbles: true }));
      }
      const numInps = Array.from(r1.querySelectorAll('input')).filter(i => i.type !== 'checkbox' && i.type !== 'text');
      if (numInps.length > 0) {
        const lastInp = numInps[numInps.length - 1];
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
        setter.call(lastInp, '150000');
        lastInp.dispatchEvent(new Event('input', { bubbles: true }));
        lastInp.dispatchEvent(new Event('change', { bubbles: true }));
      }
    });

    // Fila 2: TRASLADOS (Valor Fijo / TRASLADO IDA/VUELTA)
    await page.evaluate(() => {
      const r2 = document.querySelectorAll('table tbody tr')[2];
      const sels = r2.querySelectorAll('select');
      const catOpt = Array.from(sels[0].options).find(o => o.value.includes('TRASLADO'));
      if (catOpt) {
        sels[0].value = catOpt.value;
        sels[0].dispatchEvent(new Event('change', { bubbles: true }));
      }
    });
    await sleep(400);
    await page.evaluate(() => {
      const r2 = document.querySelectorAll('table tbody tr')[2];
      const sels = r2.querySelectorAll('select');
      if (sels[1] && sels[1].options.length > 1) {
        sels[1].value = sels[1].options[1].value;
        sels[1].dispatchEvent(new Event('change', { bubbles: true }));
      }
      if (sels[2] && sels[2].options.length > 0) {
        const uOpt = Array.from(sels[2].options).find(o => o.value.includes('IDA/VUELTA')) || sels[2].options[0];
        sels[2].value = uOpt.value;
        sels[2].dispatchEvent(new Event('change', { bubbles: true }));
      }
    });
    await sleep(300);
    await page.evaluate(() => {
      const r2 = document.querySelectorAll('table tbody tr')[2];
      const textInp = r2.querySelector('input[type="text"]');
      if (textInp) {
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
        setter.call(textInp, 'Movilizacion y Desmovilizacion Grua');
        textInp.dispatchEvent(new Event('input', { bubbles: true }));
      }
      const numInps = Array.from(r2.querySelectorAll('input')).filter(i => i.type !== 'checkbox' && i.type !== 'text');
      if (numInps.length > 0) {
        const lastInp = numInps[numInps.length - 1];
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
        setter.call(lastInp, '350000');
        lastInp.dispatchEvent(new Event('input', { bubbles: true }));
        lastInp.dispatchEvent(new Event('change', { bubbles: true }));
      }
    });

    // 1.4 Condiciones Comerciales
    await clickButtonByText(page, 'CONDICIONES COMERCIALES');
    await sleep(500);
    await page.evaluate(() => {
      const radios = Array.from(document.querySelectorAll('input[type="radio"]'));
      const progRadio = radios.find(r => r.value === 'programado');
      if (progRadio) progRadio.click();
      const selects = Array.from(document.querySelectorAll('select'));
      for (const s of selects) {
        const cliOpt = Array.from(s.options).find(o => o.value === 'CLIENTE');
        if (cliOpt && !s.value) {
          s.value = 'CLIENTE';
          s.dispatchEvent(new Event('change', { bubbles: true }));
        }
      }
    });
    await sleep(500);

    // 1.5 Generar Cotizacion
    await clickButtonByText(page, 'GENERAR COTIZACIÓN');
    await sleep(5000);

    const pryRes = await client.query(`
      SELECT id_proyecto, codi_proyecto, id_proyecto_estado, nombre_proyecto
      FROM tpry_proyecto
      WHERE json_field->'crm_v1'->>'obra_nombre' = $1
         OR nombre_proyecto ILIKE $2
      ORDER BY id_proyecto DESC LIMIT 1
    `, [obraTag, `%${obraTag}%`]);
    idProyecto = Number(pryRes.rows[0].id_proyecto);
    codiProyecto = pryRes.rows[0].codi_proyecto;
    console.log(`  Cotizacion PROD creada en BD: id_proyecto=${idProyecto}, codi_proyecto=${codiProyecto}`);

    // Enviar cotizacion por UI (interceptado por x-qa-silent: 1)
    await clickButtonByText(page, 'ENVIAR');
    await page.waitForFunction(() => document.body.innerText.toUpperCase().includes('ENVIAR COTIZACIÓN POR EMAIL'), { timeout: 10000 });
    await sleep(600);
    await setInputByPlaceholder(page, 'Agregar otro correo', 'qa.mandante@leanglobal.cl');
    await clickButtonByText(page, '+ Agregar');
    await sleep(400);
    await clickButtonByText(page, 'Enviar Cotización por Email');
    await sleep(4000);
    await page.evaluate(() => {
      const h3 = Array.from(document.querySelectorAll('h3')).find(h => h.offsetParent !== null && h.innerText.toUpperCase().includes('ENVIAR COTIZACIÓN POR EMAIL'));
      if (h3) {
        const closeBtn = h3.closest('div.bg-slate-950')?.querySelector('button');
        if (closeBtn) closeBtn.click();
      }
    });
    await sleep(800);

    // Generar Requerimiento a Operaciones
    await clickButtonByText(page, 'GENERAR REQUERIMIENTO');
    await sleep(1200);
    await page.evaluate(() => {
      const btns = Array.from(document.querySelectorAll('button')).filter(b => b.offsetParent !== null);
      const confirmBtn = btns.find(b => b.innerText.toUpperCase().includes('CONFIRMAR') || b.innerText.toUpperCase().includes('TRANSFERIR A OPERACIONES'));
      if (confirmBtn) confirmBtn.click();
    });
    await page.waitForFunction((cod) => document.body.innerText.includes(cod) && document.body.innerText.toUpperCase().includes('TORRE DE CONTROL'), { timeout: 25000 }, codiProyecto);
    await sleep(1000);

    // Abrir la OT recien creada directamente en /crm?id_proyecto=... y aprobar
    await page.goto(`${WEB_BASE}/crm?id_proyecto=${idProyecto}`, { waitUntil: 'networkidle2', timeout: 30000 });
    await page.waitForFunction(() => document.body.innerText.toUpperCase().includes('VALIDACIÓN & DIFF'), { timeout: 20000 });
    await sleep(1000);
    await clickButtonByText(page, 'VALIDACIÓN & DIFF');
    await page.waitForFunction(() => document.body.innerText.toUpperCase().includes('POLÍTICA URBANA'), { timeout: 15000 });
    await sleep(800);

    await clickButtonByText(page, 'Política Urbana');
    await sleep(600);
    await clickButtonByText(page, 'Aprobar Requerimiento');
    await page.waitForFunction(() => document.body.innerText.toUpperCase().includes('HABILITAR ASIGNACIÓN'), { timeout: 10000 });
    await sleep(600);
    await clickButtonByText(page, 'Aprobar Requerimiento & Habilitar Asignación');
    await page.waitForFunction(() => document.body.innerText.toUpperCase().includes('CONFIRMAR ASIGNACIÓN OT'), { timeout: 20000 });
    await sleep(1200);

    const estAprob = await client.query(`SELECT id_proyecto_estado, codi_proyecto, json_field FROM tpry_proyecto WHERE id_proyecto = $1`, [idProyecto]);
    codiProyecto = estAprob.rows[0].codi_proyecto;
    await saveScreenshot(page, '01_web_prod_cotizacion_aprobada_ot.png');

    registrarPrueba(
      'TC-01',
      '1. Web PROD (Cotizacion Mixta)',
      `Cotizacion ${codiProyecto} con lineas mixtas (GRUA 8h + PERSONAL Valor Fijo + TRASLADOS Valor Fijo) aprobada a Operaciones (URBANO)`,
      'id_proyecto_estado >= 4',
      `id_proyecto=${idProyecto}, codi=${codiProyecto}, estado=${estAprob.rows[0].id_proyecto_estado}`,
      Number(estAprob.rows[0].id_proyecto_estado) >= 4
    );

    // =========================================================================
    // PASO 2: WEB PROD - ASIGNACION DE RECURSOS (SPEC-022)
    // =========================================================================
    console.log('\n--- PASO 2: WEB PROD - ASIGNACION DE RECURSOS (SPEC-022) ---');
    await page.evaluate((eqId, opId, hoyDate) => {
      const selects = Array.from(document.querySelectorAll('select')).filter(s => s.offsetParent !== null);
      for (const s of selects) {
        const eqOpt = Array.from(s.options).find(o => String(o.value) === String(eqId) || o.text.includes('CHGC.99-4'));
        if (eqOpt) {
          s.value = eqOpt.value;
          s.dispatchEvent(new Event('change', { bubbles: true }));
        }
        const opOpt = Array.from(s.options).find(o => String(o.value) === String(opId) || (o.text.toUpperCase().includes('DANIEL') && o.text.toUpperCase().includes('SEPULVEDA')));
        if (opOpt) {
          s.value = opOpt.value;
          s.dispatchEvent(new Event('change', { bubbles: true }));
        }
      }
      const dateInputs = Array.from(document.querySelectorAll('input[type="date"]')).filter(i => i.offsetParent !== null);
      for (const d of dateInputs) {
        if (!d.value) {
          const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
          setter.call(d, hoyDate);
          d.dispatchEvent(new Event('input', { bubbles: true }));
          d.dispatchEvent(new Event('change', { bubbles: true }));
        }
      }
    }, ID_EQUIPO_GRUA, ID_OPERADOR, hoy);
    await sleep(800);

    await clickButtonByText(page, 'Confirmar Asignación OT');
    await sleep(4000);

    const relEq = await client.query(`SELECT id_rel_equipo, id_equipo, fecha_plan_ini, fecha_plan_fin FROM tpry_rel_equipo WHERE id_proyecto = $1`, [idProyecto]);
    const relPer = await client.query(`SELECT id_rel_persona, id_user, rol_asignado, fecha_plan_ini, fecha_plan_fin FROM tpry_rel_persona WHERE id_proyecto = $1`, [idProyecto]);
    const estPatio = await client.query(`SELECT id_proyecto_estado FROM tpry_proyecto WHERE id_proyecto = $1`, [idProyecto]);

    await saveScreenshot(page, '02_web_prod_asignacion_recursos.png');

    registrarPrueba(
      'TC-02',
      '2. Web PROD (Asignacion Recursos)',
      'Asignacion de Equipo CHGC.99-4 y Operador DANIEL SEPULVEDA con fechas relacionales SPEC-022 y estado 5',
      'id_proyecto_estado = 5, tpry_rel_equipo >= 1, tpry_rel_persona >= 1',
      `estado=${estPatio.rows[0].id_proyecto_estado}, equipos=${relEq.rows.length}, personas=${relPer.rows.length}`,
      Number(estPatio.rows[0].id_proyecto_estado) >= 5 && relEq.rows.length >= 1 && relPer.rows.length >= 1
    );

    // =========================================================================
    // PASO 3: PWA PROD - OPERACION EN TERRENO (ReportDiarioIzaje.vue) + REQ-1217
    // =========================================================================
    console.log('\n--- PASO 3: PWA PROD - OPERACION EN TERRENO + REQ-1217 ---');
    const pwaPage = await browser.newPage();
    await pwaPage.setExtraHTTPHeaders({ 'x-qa-silent': '1' });
    await pwaPage.setViewport({ width: 430, height: 932, deviceScaleFactor: 2 });
    pwaPage.on('dialog', async (d) => {
      console.log(`  [PWA DIALOG] ${d.type()}: ${d.message().slice(0, 120)}`);
      await d.accept();
    });

    await pwaPage.evaluateOnNewDocument((op) => {
      localStorage.setItem('perfil', JSON.stringify({
        auth: true,
        id_user: op.id_user,
        ID_USUARIO: op.id_user,
        name_frst: op.name_frst,
        apellido_pat: op.apellido_pat,
        email: op.email,
        rol: 'OPERADOR'
      }));
      localStorage.setItem('usuario_nombre', `${op.name_frst} ${op.apellido_pat}`.trim());
    }, opUser);

    const urlReportPwa = `${PWA_BASE}/#/reportDiario?id_proyecto=${idProyecto}&id_equipo=${ID_EQUIPO_GRUA}`;
    await pwaPage.goto(urlReportPwa, { waitUntil: 'networkidle2', timeout: 30000 });
    await pwaPage.waitForFunction(() => document.body.innerText.toUpperCase().includes('INICIO REPORT') && document.body.innerText.toUpperCase().includes('HORA DE INICIO'), { timeout: 20000 });
    await sleep(800);

    // Fase 1: Inicio Jornada 08:30 + horometro_inicio 14500.5 + foto tablero
    const inputsF1 = await pwaPage.$$('input[inputmode="numeric"]');
    await inputsF1[0].click({ clickCount: 3 });
    await pwaPage.keyboard.type('08');
    await inputsF1[1].click({ clickCount: 3 });
    await pwaPage.keyboard.type('30');
    await pwaPage.evaluate((el) => el.blur(), inputsF1[1]);

    const inputHoroIni = await pwaPage.$('input[type="number"]');
    await pwaPage.evaluate((el) => { el.value = ''; el.dispatchEvent(new Event('input', { bubbles: true })); }, inputHoroIni);
    await inputHoroIni.click();
    await pwaPage.keyboard.type('14500.5');

    const tmpImgPath = path.join(os.tmpdir(), 'qa_prod_req1218_horometro.png');
    fs.writeFileSync(tmpImgPath, Buffer.from(DUMMY_PNG_B64.split(',')[1], 'base64'));
    const fileInputs1 = await pwaPage.$$('input[type="file"]');
    if (fileInputs1.length > 0) await fileInputs1[0].uploadFile(tmpImgPath);
    await sleep(700);
    await saveScreenshot(pwaPage, '03_pwa_prod_inicio_jornada_0830.png');

    await clickButtonByText(pwaPage, 'GUARDAR INICIO REPORT');
    await pwaPage.waitForFunction(() => document.body.innerText.toUpperCase().includes('TERMINO DE REPORT'), { timeout: 20000 });
    await sleep(1000);

    // Fase 2: Termino de Report 18:30 (60m colacion -> 9.0 hrs) + horometro_termino 14509.5
    const visNumeric = [];
    for (const h of await pwaPage.$$('input[inputmode="numeric"]')) {
      if (await pwaPage.evaluate(el => el.offsetParent !== null, h)) visNumeric.push(h);
    }
    await visNumeric[2].click({ clickCount: 3 });
    await pwaPage.keyboard.type('18');
    await visNumeric[3].click({ clickCount: 3 });
    await pwaPage.keyboard.type('30');
    await pwaPage.evaluate((el) => el.blur(), visNumeric[3]);
    await sleep(400);

    const visNum = [];
    for (const h of await pwaPage.$$('input[type="number"]')) {
      if (await pwaPage.evaluate(el => el.offsetParent !== null, h)) visNum.push(h);
    }
    const inputHoroTer = visNum[visNum.length - 1];
    await pwaPage.evaluate((el) => { el.value = ''; el.dispatchEvent(new Event('input', { bubbles: true })); }, inputHoroTer);
    await inputHoroTer.click();
    await pwaPage.keyboard.type('14509.5');

    const allFiles2 = await pwaPage.$$('input[type="file"]');
    if (allFiles2.length >= 2) await allFiles2[1].uploadFile(tmpImgPath);
    await sleep(600);

    await pwaPage.evaluate(() => {
      const btn = Array.from(document.querySelectorAll('button')).find(b => b.innerText.trim().toUpperCase() === 'TERMINO DE REPORT');
      if (btn) btn.click();
    });
    await pwaPage.waitForFunction(() => document.body.innerText.toUpperCase().includes('CONFORMIDAD DEL MANDANTE'), { timeout: 15000 });
    await sleep(600);

    // Fase 3: Firma Mandante y Sellar y Transmitir Report Dia 1
    await pwaPage.evaluate(() => {
      const inpNombre = document.querySelector('input[placeholder*="Nombre y Apellido"]');
      if (inpNombre) { inpNombre.value = 'Roberto Mandante QA PROD'; inpNombre.dispatchEvent(new Event('input', { bubbles: true })); }
      const inpRut = document.querySelector('input[placeholder*="12.345.678-9"]');
      if (inpRut) { inpRut.value = '14.521.890-2'; inpRut.dispatchEvent(new Event('input', { bubbles: true })); }
    });
    const canvasEl = await pwaPage.$('canvas');
    if (canvasEl) {
      const box = await canvasEl.boundingBox();
      await pwaPage.mouse.move(box.x + 40, box.y + 50);
      await pwaPage.mouse.down();
      await pwaPage.mouse.move(box.x + 150, box.y + 85, { steps: 8 });
      await pwaPage.mouse.move(box.x + 220, box.y + 50, { steps: 8 });
      await pwaPage.mouse.up();
    }
    await sleep(500);
    await saveScreenshot(pwaPage, '04_pwa_prod_termino_report_firma.png');

    await clickButtonByText(pwaPage, 'SELLAR Y TRANSMITIR REPORT');
    await sleep(4500);

    const repDb = await client.query(`
      SELECT id_reporte_avance, estado_reporte, horas_operadas, horas_minimas, horas_facturables, horas_sobretiempo, unidad_cobro,
             horometro_inicio, horometro_termino, id_doc_foto_inicio, id_doc_foto_termino, id_doc_firma_cliente, id_doc_pdf, ajustes_analista
      FROM tedp_reporte_avance
      WHERE id_proyecto = $1
      ORDER BY id_reporte_avance DESC LIMIT 1
    `, [idProyecto]);
    const rRow = repDb.rows[0];
    idReporteAvance = Number(rRow?.id_reporte_avance);
    await pwaPage.close();

    registrarPrueba(
      'TC-03',
      '3. PWA PROD + REQ-1217 (BD)',
      'Report Diario enviado desde PWA PROD preserva unidad_cobro != VALOR_FIJO y horas_minimas = 8.00 pese a lineas en Valor Fijo',
      'estado_reporte != NULL, unidad_cobro != VALOR_FIJO, horas_minimas = 8.00, horas_operadas = 9.00',
      `id_rep=${idReporteAvance}, estado=${rRow?.estado_reporte}, unidad=${rRow?.unidad_cobro}, h_min=${rRow?.horas_minimas}, h_op=${rRow?.horas_operadas}`,
      Boolean(rRow && rRow.unidad_cobro !== 'VALOR_FIJO' && Number(rRow.horas_minimas) === 8 && Number(rRow.horas_operadas) === 9)
    );

    // =========================================================================
    // PASO 4: WEB PROD - VALIDACION PMO + HOJA VERDE + EDP (REQ-1218)
    // =========================================================================
    console.log('\n--- PASO 4: WEB PROD - PMO HOJA VERDE + ModalCaratulaEDP (REQ-1218) ---');
    await page.goto(`${WEB_BASE}/crm?id_proyecto=${idProyecto}`, { waitUntil: 'networkidle2', timeout: 30000 });
    await page.waitForFunction(() => document.body.innerText.includes('6. REPORTES DIARIOS DE IZAJE'), { timeout: 20000 });
    await sleep(1000);
    await clickButtonByText(page, '6. REPORTES DIARIOS DE IZAJE');
    await page.waitForFunction(() => Array.from(document.querySelectorAll('button')).some(b => b.offsetParent !== null && b.innerText.toUpperCase().includes('AUDITAR')), { timeout: 25000 });
    await sleep(500);

    await clickButtonByText(page, 'Auditar');
    await page.waitForFunction(() => document.body.innerText.toUpperCase().includes('VALIDAR CON PIN'), { timeout: 25000 });
    await sleep(800);

    const hojaVerdeFile = path.join(os.tmpdir(), `Report_Diario_OT_${codiProyecto}_D1.pdf`);
    await createHojaVerdePdf(hojaVerdeFile, codiProyecto);

    const visorFileInputs = await page.$$('input[type="file"]');
    if (visorFileInputs.length > 0) {
      await visorFileInputs[visorFileInputs.length - 1].uploadFile(hojaVerdeFile);
      await sleep(600);
      await clickButtonByText(page, 'Subir');
      await sleep(2500);
    }

    await saveScreenshot(page, '05_web_prod_pmo_hoja_verde_adjunta.png');
    await page.evaluate(() => {
      const btns = Array.from(document.querySelectorAll('button')).filter(b => b.offsetParent !== null);
      const target = btns.find(b => {
        const t = (b.innerText || '').toUpperCase();
        return t.includes('VALIDAR CON PIN') || t.includes('GUARDAR AJUSTES CON PIN FES');
      });
      if (target) target.click();
    });
    await page.waitForFunction(() => document.body.innerText.toUpperCase().includes('FIRMAR Y EMITIR PDF'), { timeout: 15000 });
    await sleep(600);
    await enterPin4Digits(page, PIN_FES_ADMIN);
    await sleep(400);
    await clickButtonByText(page, 'Firmar y Emitir PDF');
    await sleep(4500);

    await clickButtonByText(page, 'Cerrar Visor');
    await sleep(400);
    await page.evaluate(() => {
      const xBtn = Array.from(document.querySelectorAll('button')).find(b => b.offsetParent !== null && b.innerText.trim() === '✕');
      if (xBtn) xBtn.click();
    });
    await sleep(800);

    const repValCheck = await client.query(`SELECT estado_reporte, codigo_validacion_fes, id_doc_pdf, ajustes_analista FROM tedp_reporte_avance WHERE id_reporte_avance = $1`, [idReporteAvance]);
    const docsIncluidos = repValCheck.rows[0]?.ajustes_analista?.privacidad_pdf?.docs_incluidos_pdf || [];
    registrarPrueba(
      'TC-04',
      '4. Web PROD (PMO + Hoja Verde)',
      `Hoja Verde Report_Diario_OT_${codiProyecto}_D1.pdf subida por UI real, incluida en docs_incluidos_pdf y Report validado FES`,
      'estado_reporte=VALIDADO*, codigo_validacion_fes != NULL, docs_incluidos_pdf.length >= 1',
      `estado=${repValCheck.rows[0]?.estado_reporte}, fes=${repValCheck.rows[0]?.codigo_validacion_fes}, docs_incluidos_pdf=${JSON.stringify(docsIncluidos)}`,
      String(repValCheck.rows[0]?.estado_reporte || '').startsWith('VALIDADO') && Boolean(repValCheck.rows[0]?.codigo_validacion_fes) && docsIncluidos.length >= 1
    );

    // Sub-tab 7: VALORIZACION, ITS & FACTURACION
    await page.goto(`${WEB_BASE}/crm?id_proyecto=${idProyecto}`, { waitUntil: 'networkidle2', timeout: 30000 });
    await page.waitForFunction(() => document.body.innerText.toUpperCase().includes('VALORIZACIÓN, ITS & FACTURACIÓN'), { timeout: 20000 });
    await sleep(800);
    await clickButtonByText(page, 'VALORIZACIÓN, ITS & FACTURACIÓN');
    await page.waitForFunction(() => document.body.innerText.toUpperCase().includes('GUARDAR Y PASAR A EDP') || document.body.innerText.toUpperCase().includes('GUARDAR AVANCES'), { timeout: 15000 });
    await sleep(1000);

    // PASO 5A: Guardar ITS y Pasar a EDP
    console.log('\n--- PASO 5: WEB PROD - GUARDAR ITS & CARATULA EDP ---');
    await clickButtonByText(page, 'Guardar y Pasar a EDP');
    await page.waitForFunction(() => document.body.innerText.toUpperCase().includes('ABRIR CARÁTULA EDP'), { timeout: 20000 });
    await sleep(1000);
    await saveScreenshot(page, '07_web_prod_its_guardado.png');

    const itsPdfRes = await apiBinaryRequest(`/operaciones/its/preview-pdf/${idProyecto}`, adminToken);
    itsPdfValid = itsPdfRes.status === 200 && itsPdfRes.buffer.slice(0, 4).toString() === '%PDF';
    if (itsPdfValid) {
      fs.writeFileSync(path.join(EVIDENCIA_DIR, `ITS_${codiProyecto}.pdf`), itsPdfRes.buffer);
    }

    await clickButtonByText(page, 'Abrir Carátula EDP');
    await page.waitForFunction(() => document.body.innerText.toUpperCase().includes('EXCLUIR RESPALDOS ESCANEADOS'), { timeout: 15000 });
    await sleep(1000);

    const checkboxDesmarcado = await page.evaluate(() => {
      const lbl = Array.from(document.querySelectorAll('label')).find(l => l.innerText.includes('Excluir respaldos escaneados'));
      const cb = lbl ? lbl.querySelector('input[type="checkbox"]') : null;
      return cb ? cb.checked === false : null;
    });
    await saveScreenshot(page, '06_web_prod_modal_caratula_edp_checkbox.png');

    // Emitir EDP (Hito 1 - en Borrador, sin DTE/Laudus ni correo externo)
    await clickButtonByText(page, 'Validar Reports y Emitir EDP');
    await sleep(1000);
    await enterPin4Digits(page, PIN_FES_ADMIN);
    await sleep(400);
    await page.evaluate(() => {
      const btns = Array.from(document.querySelectorAll('button')).filter(b => b.offsetParent !== null);
      const confirmBtn = btns.find(b => b.innerText.toUpperCase().includes('FIRMAR Y EMITIR') || b.innerText.toUpperCase().includes('CONFIRMAR FIRMA') || b.innerText.toUpperCase().includes('VISAR Y EMITIR'));
      if (confirmBtn) confirmBtn.click();
    });
    await page.keyboard.press('Enter');
    await sleep(5000);

    const edpDb = await client.query(`SELECT id_edp, numero_edp, correlativo_edp, monto_neto, monto_iva, monto_total, incluir_anexos_dossier, edp_flujo_estado, codigo_fes_1 FROM tedp_estado_pago WHERE id_proyecto = $1 ORDER BY id_edp DESC LIMIT 1`, [idProyecto]);
    idEdp = edpDb.rows[0]?.id_edp;

    const pdfDefRes = await apiBinaryRequest(`/operaciones/edp/proyecto/${idProyecto}/pdf`, adminToken);
    if (pdfDefRes.status === 200 && pdfDefRes.buffer.slice(0, 4).toString() === '%PDF') {
      const docDef = await PDFDocument.load(pdfDefRes.buffer);
      edpPdfDefaultPages = docDef.getPageCount();
      edpHasDraftLock = pdfDefRes.buffer.toString('latin1').includes('ANTI-DRAFT-LOCK');
      fs.writeFileSync(path.join(EVIDENCIA_DIR, `EDP_${codiProyecto}_completo.pdf`), pdfDefRes.buffer);
    }

    const pdfExclRes = await apiBinaryRequest(`/operaciones/edp/proyecto/${idProyecto}/pdf?excluir_anexos=true`, adminToken);
    if (pdfExclRes.status === 200 && pdfExclRes.buffer.slice(0, 4).toString() === '%PDF') {
      const docExcl = await PDFDocument.load(pdfExclRes.buffer);
      edpPdfExclPages = docExcl.getPageCount();
      fs.writeFileSync(path.join(EVIDENCIA_DIR, `EDP_${codiProyecto}_ejecutivo.pdf`), pdfExclRes.buffer);
    }

    registrarPrueba(
      'TC-05',
      '4. Web PROD (REQ-1218 EDP + pdf-lib)',
      'Checkbox excluir anexos desmarcado por defecto (incluir_anexos_dossier=true); PDF EDP completo >= 3 paginas sin ANTI-DRAFT-LOCK; PDF ?excluir_anexos=true = 2 paginas',
      'checkbox_desmarcado=true, incluir_anexos_dossier=true, default_pages>=3, excl_pages=2, anti_draft_lock=false',
      `checkbox_desmarcado=${checkboxDesmarcado}, incluir_anexos_dossier=${edpDb.rows[0]?.incluir_anexos_dossier}, default_pages=${edpPdfDefaultPages}, excl_pages=${edpPdfExclPages}, anti_draft_lock=${edpHasDraftLock}`,
      checkboxDesmarcado === true && edpDb.rows[0]?.incluir_anexos_dossier === true && edpPdfDefaultPages >= 3 && edpPdfExclPages === 2 && !edpHasDraftLock
    );

    // =========================================================================
    // PASO 6: AUDITORIA RRHH (liquidacion_personal_dia) + CAJA BLANCA SQL
    // =========================================================================
    const repFinalDb = await client.query(`
      SELECT id_reporte_avance, id_edp, unidad_cobro, horas_minimas, horas_operadas, horas_facturables, horas_sobretiempo,
             horometro_inicio, horometro_termino, estado_reporte, codigo_validacion_fes, id_doc_pdf,
             id_doc_foto_inicio, id_doc_foto_termino, id_doc_firma_cliente, ajustes_analista
      FROM tedp_reporte_avance
      WHERE id_reporte_avance = $1
    `, [idReporteAvance]);
    const rf = repFinalDb.rows[0];
    const liqPersonal = rf?.ajustes_analista?.liquidacion_personal_dia || null;
    const itsDb = await client.query(`SELECT id_its, estado_its, folio_its FROM tits_informe_termino WHERE id_proyecto = $1 ORDER BY id_its DESC LIMIT 1`, [idProyecto]);

    const rrhhOk = Boolean(
      itsPdfValid &&
      liqPersonal &&
      Number(liqPersonal.horas_faena_pagar ?? liqPersonal.horas_totales_pagar ?? 0) === 9 &&
      Number(liqPersonal.total_dia_operador ?? 0) > 0
    );

    registrarPrueba(
      'TC-06',
      '5. Web PROD (ITS + Cuadratura RRHH)',
      'Guardar ITS, descargar /operaciones/its/preview-pdf (%PDF) y auditar liquidacion_personal_dia en caja blanca SQL',
      'HTTP 200 %PDF valido y liquidacion_personal_dia con 9 hrs faena',
      `HTTP ${itsPdfRes.status}, valid_pdf=${itsPdfValid}, bytes=${itsPdfRes.buffer.length}, liq_operador=${JSON.stringify(liqPersonal)}`,
      rrhhOk
    );

    cajaBlanca = {
      proyecto: {
        id_proyecto: idProyecto,
        codi_proyecto: codiProyecto,
        nombre_proyecto: pryRes.rows[0].nombre_proyecto,
        id_proyecto_estado: Number(estPatio.rows[0].id_proyecto_estado),
        regimen: estAprob.rows[0].json_field?.operaciones_v1?.regimen || 'URBANO'
      },
      rel_equipo: relEq.rows,
      rel_persona: relPer.rows,
      reporte_avance: {
        id_reporte_avance: rf.id_reporte_avance,
        id_edp: rf.id_edp,
        unidad_cobro: rf.unidad_cobro,
        horas_minimas: rf.horas_minimas,
        horas_operadas: rf.horas_operadas,
        horas_facturables: rf.horas_facturables,
        horas_sobretiempo: rf.horas_sobretiempo,
        horometro_inicio: rf.horometro_inicio,
        horometro_termino: rf.horometro_termino,
        estado_reporte: rf.estado_reporte,
        codigo_validacion_fes: rf.codigo_validacion_fes,
        id_doc_pdf: rf.id_doc_pdf,
        documentos_dia: rf.ajustes_analista?.documentos_dia || [],
        privacidad_pdf: rf.ajustes_analista?.privacidad_pdf || null,
        liquidacion_personal_dia: liqPersonal
      },
      estado_pago: edpDb.rows[0] || null,
      its: itsDb.rows[0] || null
    };

  } finally {
    await browser.close();

    // =========================================================================
    // LIMPIEZA CONTROLADA OBLIGATORIA EN PROD (SOLO PROYECTO TESTIGO)
    // =========================================================================
    console.log('\n--- LIMPIEZA CONTROLADA EN PROD (sch_leangsp_prod + /u05/LeanDocs/GSP/prod/) ---');
    let filesToDelete = [];
    if (idProyecto) {
      try {
        // 1. Recolectar todos los id_doc generados por la prueba
        const docIds = new Set();
        const repDocs = await client.query(`
          SELECT id_doc_foto_inicio, id_doc_foto_termino, id_doc_firma_cliente, id_doc_pdf, ajustes_analista
          FROM tedp_reporte_avance WHERE id_proyecto = $1
        `, [idProyecto]);
        for (const r of repDocs.rows) {
          if (r.id_doc_foto_inicio) docIds.add(Number(r.id_doc_foto_inicio));
          if (r.id_doc_foto_termino) docIds.add(Number(r.id_doc_foto_termino));
          if (r.id_doc_firma_cliente) docIds.add(Number(r.id_doc_firma_cliente));
          if (r.id_doc_pdf) docIds.add(Number(r.id_doc_pdf));
          const dd = r.ajustes_analista?.documentos_dia || [];
          for (const d of dd) { if (d.id_doc) docIds.add(Number(d.id_doc)); }
        }
        if (codiProyecto) {
          const extraFiles = await client.query(`SELECT id_doc FROM tfmg_file WHERE name_doc_orig ILIKE $1`, [`%${codiProyecto}%`]);
          for (const f of extraFiles.rows) docIds.add(Number(f.id_doc));
        }
        const docIdArr = Array.from(docIds).filter(Boolean);
        if (docIdArr.length > 0) {
          const fMeta = await client.query(`SELECT id_doc, path_doc AS path_relativo, name_doc_interno AS filename_interno FROM tfmg_file WHERE id_doc = ANY($1::int[])`, [docIdArr]);
          filesToDelete = fMeta.rows;
        }

        // 2. Eliminar registros hijos y luego el proyecto
        await safeDelete(client, 'tedp_estado_pago_reporte', `DELETE FROM tedp_estado_pago_reporte WHERE id_edp IN (SELECT id_edp FROM tedp_estado_pago WHERE id_proyecto = $1) OR id_reporte_avance IN (SELECT id_reporte_avance FROM tedp_reporte_avance WHERE id_proyecto = $1)`, [idProyecto]);
        await safeDelete(client, 'tedp_estado_pago_detalle', `DELETE FROM tedp_estado_pago_detalle WHERE id_edp IN (SELECT id_edp FROM tedp_estado_pago WHERE id_proyecto = $1)`, [idProyecto]);
        await safeDelete(client, 'tedp_estado_pago', `DELETE FROM tedp_estado_pago WHERE id_proyecto = $1`, [idProyecto]);
        await safeDelete(client, 'tits_jornada_detalle', `DELETE FROM tits_jornada_detalle WHERE id_its IN (SELECT id_its FROM tits_informe_termino WHERE id_proyecto = $1)`, [idProyecto]);
        await safeDelete(client, 'tits_transicion_historial', `DELETE FROM tits_transicion_historial WHERE id_proyecto = $1`, [idProyecto]);
        await safeDelete(client, 'tits_costo_operacional', `DELETE FROM tits_costo_operacional WHERE id_its IN (SELECT id_its FROM tits_informe_termino WHERE id_proyecto = $1)`, [idProyecto]);
        await safeDelete(client, 'tits_informe_termino', `DELETE FROM tits_informe_termino WHERE id_proyecto = $1`, [idProyecto]);
        await safeDelete(client, 'tequ_log_desplazamiento', `DELETE FROM tequ_log_desplazamiento WHERE id_proyecto = $1`, [idProyecto]);
        await safeDelete(client, 'tedp_reporte_avance', `DELETE FROM tedp_reporte_avance WHERE id_proyecto = $1`, [idProyecto]);
        await safeDelete(client, 'tedp_costos_servicio', `DELETE FROM tedp_costos_servicio WHERE id_proyecto = $1`, [idProyecto]);
        await safeDelete(client, 'tpry_rel_equipo', `DELETE FROM tpry_rel_equipo WHERE id_proyecto = $1`, [idProyecto]);
        await safeDelete(client, 'tpry_rel_persona', `DELETE FROM tpry_rel_persona WHERE id_proyecto = $1`, [idProyecto]);
        await safeDelete(client, 'tnot_notification_log', `DELETE FROM tnot_notification_log WHERE id_proyecto = $1`, [idProyecto]);
        await safeDelete(client, 'tnot_notification_web', `DELETE FROM tnot_notification_web WHERE id_proyecto = $1`, [idProyecto]);
        if (docIdArr.length > 0) {
          await safeDelete(client, 'tfmg_file', `DELETE FROM tfmg_file WHERE id_doc = ANY($1::int[])`, [docIdArr]);
        }
        await safeDelete(client, 'tpry_proyecto', `DELETE FROM tpry_proyecto WHERE id_proyecto = $1`, [idProyecto]);

        // Verificar 0 residuos en BD
        const verifyClean = await client.query(`SELECT COUNT(*)::int AS cnt FROM tpry_proyecto WHERE id_proyecto = $1`, [idProyecto]);
        console.log(`  [VERIFY-CLEAN-DB] tpry_proyecto(id=${idProyecto}) count = ${verifyClean.rows[0].cnt}`);
      } catch (cleanErr) {
        console.error('  [TEARDOWN-ERR]', cleanErr.message);
      }
    }

    // 3. Limpiar archivos fisicos en /u05/LeanDocs/GSP/prod/ y verificar logs [QA-SILENT-*]
    const ssh = new NodeSSH();
    try {
      await ssh.connect({
        host: '138.255.103.18',
        username: 'root',
        password: 'lgbl2025.',
        port: 1295,
        readyTimeout: 15000
      });
      for (const fm of filesToDelete) {
        const rel = String(fm.path_relativo || '').replace(/^\/+/, '');
        const fname = String(fm.filename_interno || '');
        if (rel.startsWith('GSP/prod/') && fname && !fname.includes('..')) {
          const fullPath = `/u05/LeanDocs/${rel}/${fname}`;
          await ssh.execCommand(`rm -f "${fullPath}"`);
          console.log(`  [TEARDOWN-FS] rm -f ${fullPath}`);
        }
      }
      const logRes = await ssh.execCommand(`grep -E "\\[QA-SILENT-(EMAIL|WSP)\\]" /home/nodeadmin/.pm2/logs/lean-services-gsp-prod-out.log | tail -n 20`);
      pm2SilentLogs = (logRes.stdout || '').split('\n').map(s => s.trim()).filter(Boolean);
      console.log(`  [PM2-QA-SILENT] ${pm2SilentLogs.length} linea(s) detectadas en lean-services-gsp-prod-out.log`);
    } catch (sshErr) {
      console.error('  [SSH-ERR]', sshErr.message);
    } finally {
      ssh.dispose();
    }

    // Guardar resumen JSON final (con caja blanca, resultados y verificacion QA-SILENT)
    fs.writeFileSync(
      path.join(__dirname, 'resultado_e2e_req1218_prod.json'),
      JSON.stringify({
        executed_at: new Date().toISOString(),
        ambiente: 'PROD',
        idProyecto,
        codiProyecto,
        obraTag,
        idReporteAvance,
        idEdp,
        edpPdfDefaultPages,
        edpPdfExclPages,
        edpHasDraftLock,
        itsPdfValid,
        cajaBlanca,
        pm2SilentLogs,
        filesCleanedCount: filesToDelete.length,
        resultados
      }, null, 2)
    );

    console.log('\n================================================================================');
    console.log('RESUMEN FINAL EJECUCION ESPEJO E2E REQ-1218 (PROD v2.0.19):');
    for (const r of resultados) {
      console.log(`  [${r.veredicto}] ${r.id} | ${r.caso} -> ${r.obtenido}`);
    }
    console.log('================================================================================');

    await client.release();
    await pool.end();
  }
})();
