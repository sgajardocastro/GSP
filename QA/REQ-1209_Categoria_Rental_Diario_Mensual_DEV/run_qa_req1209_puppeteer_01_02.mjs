import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import puppeteer from '../../front/node_modules/puppeteer/lib/puppeteer/puppeteer.js';

const require = createRequire(import.meta.url);
const jwt = require('../../ejecucion/backend_remoto/node_modules/jsonwebtoken');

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

async function main() {
  const state = JSON.parse(fs.readFileSync(STATE_PATH, 'utf8'));
  const codTC04 = state.tc04_visual?.codi_proyecto || 'GSP-2612-00084';
  const token = buildAdminToken();

  const browser = await puppeteer.launch({
    headless: 'new',
    executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--ignore-certificate-errors', '--window-size=1600,1050']
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1600, height: 1050 });

  await page.goto(`${BASE_URL}/`, { waitUntil: 'networkidle2', timeout: 30000 });
  await sleep(500);
  await page.evaluate((tok) => {
    localStorage.setItem('token', tok);
    localStorage.setItem('user', JSON.stringify({
      id_user: 3, id: 3, id_rol: 1,
      name_user: 'Jorge Ponce', name_frst: 'Jorge', apellido_pat: 'Ponce',
      email: 'jponce@arriendosanpablo.cl',
      roles: ['Admin', 'GSP_CONTA', 'COORD', 'GSP_PROG', 'GSP_APROB', 'ADM_COM']
    }));
  }, token);

  await page.goto(`${BASE_URL}/torre`, { waitUntil: 'networkidle2', timeout: 45000 });
  await page.waitForFunction((codigo) => document.body.innerText.includes(codigo), { timeout: 30000 }, codTC04);
  await sleep(800);

  // Abrir codTC04 desde Kanban
  await page.evaluate((codigo) => {
    const cards = Array.from(document.querySelectorAll('.cursor-pointer, button, a, tr')).filter(el => el.textContent && el.textContent.includes(codigo));
    cards.sort((a, b) => a.textContent.length - b.textContent.length);
    if (cards[0]) { cards[0].scrollIntoView(); cards[0].click(); }
  }, codTC04);
  await page.waitForFunction(() => document.body.innerText.toUpperCase().includes('CONSOLA DE CONTROL DE MAQUINARIAS GSP'), { timeout: 25000 });
  await sleep(1200);

  // 1. Click en '1. PREVENTA COMERCIAL'
  const prevRes = await page.evaluate(() => {
    const els = Array.from(document.querySelectorAll('button, div, span')).filter(el => {
      const t = (el.textContent || '').replace(/\s+/g, ' ').trim().toUpperCase();
      return t.includes('PREVENTA') && t.includes('COMERCIAL') && t.length < 60;
    });
    els.sort((a, b) => a.textContent.trim().length - b.textContent.trim().length);
    if (els[0]) { els[0].click(); return els[0].textContent.replace(/\s+/g, ' ').trim(); }
    return null;
  });
  console.log('Clicked Preventa:', prevRes);
  await sleep(1200);

  // 2. Click en 'ESTRUCTURADOR DE SERVICIOS'
  const estRes = await page.evaluate(() => {
    const els = Array.from(document.querySelectorAll('button, a, div, span')).filter(
      el => el.textContent && el.textContent.replace(/\s+/g, ' ').trim().toUpperCase() === 'ESTRUCTURADOR DE SERVICIOS'
    );
    els.sort((a, b) => a.textContent.length - b.textContent.length);
    if (els[0]) { els[0].click(); return els[0].tagName + ':' + els[0].textContent.trim(); }
    return null;
  });
  console.log('Clicked Estructurador:', estRes);
  await sleep(1200);
  await page.screenshot({ path: path.join(EVIDENCIA_DIR, '01_crm_estructurador_rental_diario_mensual.png'), fullPage: false });

  // 3. Scroll step bar y click en 7. Valorización, ITS & Facturación
  const liqRes = await page.evaluate(() => {
    const els = Array.from(document.querySelectorAll('button')).filter(el => {
      const t = (el.textContent || '').replace(/\s+/g, ' ').trim().toUpperCase();
      return t.includes('VALORIZACI') || t.includes('FACTURACI') || t.includes('LIQUIDACI');
    });
    els.sort((a, b) => a.textContent.trim().length - b.textContent.trim().length);
    if (els[0]) {
      els[0].scrollIntoView({ inline: 'center', block: 'nearest' });
      els[0].click();
      return els[0].tagName + ':' + els[0].textContent.replace(/\s+/g, ' ').trim();
    }
    return null;
  });
  console.log('Clicked Liquidación:', liqRes);
  await sleep(1500);

  // 3b. Click en sub-pill 'EDP Mandante'
  const edpTabRes = await page.evaluate(() => {
    const btn = Array.from(document.querySelectorAll('button')).find(
      b => b.textContent && b.textContent.includes('EDP Mandante')
    );
    if (btn) { btn.scrollIntoView(); btn.click(); return btn.textContent.trim(); }
    return null;
  });
  console.log('Clicked EDP Mandante:', edpTabRes);
  await sleep(1500);

  // 4. Click en 'Emitir Estado de Pago Rental (Por Período)'
  const emitirRes = await page.evaluate(() => {
    const btns = Array.from(document.querySelectorAll('button')).filter(
      b => b.textContent && (b.textContent.includes('Emitir Estado de Pago Rental') || b.textContent.includes('Emitir Corte'))
    );
    if (btns[0]) { btns[0].scrollIntoView(); btns[0].click(); return btns[0].textContent.trim(); }
    return null;
  });
  console.log('Clicked Emitir Corte:', emitirRes);
  await sleep(1500);
  await page.screenshot({ path: path.join(EVIDENCIA_DIR, '02_modal_emitir_corte_rental_periodo.png'), fullPage: false });

  await browser.close();
}

main().catch(e => { console.error(e); process.exit(1); });
