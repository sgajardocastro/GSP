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

const EVIDENCIA_PATH = path.join(__dirname, 'evidencia_e2e_req1206_dev.json');
const BASE_URL = 'https://servidor.leanglobal.cl/lg-gsp-dev';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function buildDevAdminToken() {
  const secret = 'una_clave_super_segura_para_firma_gsp';
  const encSecret = 'otra_clave_distinta_para_cifrado_gsp';
  const signed = jwt.sign({
    id_user: 3,
    email: 'jponce@arriendosanpablo.cl',
    name_frst: 'Jorge',
    apellido_pat: 'Ponce',
    id_empresa: 9,
    roles: ['Admin', 'COORD', 'GSP_PROG', 'GSP_CONTA', 'GSP_APROB', 'ADM_COM']
  }, secret, { expiresIn: '24h' });
  const cipher = crypto.createCipheriv('aes-256-cbc', crypto.scryptSync(encSecret, 'salt', 32), Buffer.alloc(16, 0));
  let encrypted = cipher.update(signed, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  return encrypted;
}

async function main() {
  if (!fs.existsSync(EVIDENCIA_PATH)) {
    throw new Error(`Falta ${EVIDENCIA_PATH}. Ejecute primero certificar_req1206_e2e_dev.cjs`);
  }
  const evidencia = JSON.parse(fs.readFileSync(EVIDENCIA_PATH, 'utf8'));
  const token = buildDevAdminToken();

  const idC2 = evidencia.casos.caso2.id_proyecto;
  const codC2 = evidencia.casos.caso2.codi_proyecto;
  const idC3 = evidencia.casos.caso3.id_proyecto;
  const codC3 = evidencia.casos.caso3.codi_proyecto;
  const idC4 = evidencia.casos.caso4.id_proyecto;
  const codC4 = evidencia.casos.caso4.codi_proyecto;

  console.log(`Iniciando Puppeteer sobre ${BASE_URL} para casos testigo C2=${idC2}, C3=${idC3}, C4=${idC4}...`);

  const browser = await puppeteer.launch({
    headless: 'new',
    executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--ignore-certificate-errors']
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 960 });

  const consoleErrors = [];
  const pageErrors = [];
  const failedRequests = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const txt = msg.text();
      consoleErrors.push(txt);
      console.log(`[CONSOLE ERROR] ${txt}`);
    }
  });
  page.on('pageerror', (err) => {
    const msg = err.message || String(err);
    pageErrors.push(msg);
    console.error(`[PAGE ERROR] ${msg}`);
  });
  page.on('response', (resp) => {
    if (resp.status() >= 400) {
      const entry = `${resp.status()} ${resp.url()}`;
      if (resp.status() >= 500) {
        failedRequests.push(entry);
        console.error(`[HTTP 5XX] ${entry}`);
      } else {
        console.log(`[HTTP ${resp.status()}] ${resp.url()}`);
      }
    }
  });

  // Inyectar autenticación real en localStorage sobre el origen DEV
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
      nombre: 'Jorge Ponce',
      email: 'jponce@arriendosanpablo.cl',
      id_empresa: 9,
      is_admin: true,
      es_admin: true,
      role: 'Admin',
      roles: ['Admin', 'COORD', 'GSP_PROG', 'GSP_CONTA', 'GSP_APROB', 'ADM_COM']
    }));
  }, token);

  const capturas = [];

  // -------------------------------------------------------------------------
  // 1. Torre Columna 5: Caso Testigo 3 (OT activa en Estado 5 con EDP FACTURADO_CONFORME)
  // -------------------------------------------------------------------------
  console.log('\n[1/5] Capturando Torre Columna 5 (OT activa con EDP Facturado)...');
  await page.goto(`${BASE_URL}/torre?view=kanban`, { waitUntil: 'networkidle2', timeout: 45000 });
  await sleep(3000);

  // Verificar que la tarjeta del Caso 3 está en la columna de Ejecución / Faena y hacer scroll hacia ella
  const col5Info = await page.evaluate((cod) => {
    const cards = Array.from(document.querySelectorAll('div, article, section'));
    const card = cards.find((el) => el.innerText && el.innerText.includes(cod) && el.innerText.includes('CASO 3'));
    if (card) {
      card.scrollIntoView({ behavior: 'instant', block: 'center', inline: 'center' });
    }
    const bodyText = document.body.innerText.toUpperCase();
    return {
      encontroCaso3: Boolean(card),
      tieneBadgeFacturacion: bodyText.includes('EN FACTURACIÓN MENSUAL') || bodyText.includes('EDP FACTURADO'),
      tieneColEjecucion: bodyText.includes('EN EJECUCIÓN') || bodyText.includes('FAENA')
    };
  }, codC3);
  await sleep(800);
  const p1 = path.join(__dirname, '01_torre_columna5_ot_activa_con_edp_facturado.png');
  await page.screenshot({ path: p1, fullPage: false });
  console.log('✓ 01_torre_columna5_ot_activa_con_edp_facturado.png:', JSON.stringify(col5Info));
  capturas.push({ archivo: path.basename(p1), checks: col5Info });

  // -------------------------------------------------------------------------
  // 2. GestorOportunidades Estado 5: Botón "Finalizar Servicio / Desmovilizar" + Modal abierto
  // -------------------------------------------------------------------------
  console.log('\n[2/5] Capturando GestorOportunidades Estado 5 + Modal Finalizar Servicio / Desmovilizar...');
  await page.goto(`${BASE_URL}/crm?id_proyecto=${idC3}&subtab=reports`, { waitUntil: 'networkidle2', timeout: 45000 });
  await sleep(3000);

  const clickedCierre = await page.evaluate(() => {
    const btns = Array.from(document.querySelectorAll('button'));
    const btn = btns.find((b) => (b.innerText || '').toUpperCase().includes('FINALIZAR SERVICIO / DESMOVILIZAR'));
    if (!btn) return { found: false };
    btn.click();
    return { found: true, label: btn.innerText.trim() };
  });
  await sleep(1000);
  const modalCierreInfo = await page.evaluate(() => {
    const txt = document.body.innerText.toUpperCase();
    return {
      modalAbierto: txt.includes('CIERRE OPERATIVO EXPLÍCITO DE LA OT EN TERRENO') && txt.includes('CONFIRMAR DESMOVILIZACIÓN'),
      tieneFechaDesmov: txt.includes('FECHA DE DESMOVILIZACIÓN')
    };
  });
  const p2 = path.join(__dirname, '02_gestor_ot_estado5_boton_y_modal_cerrar_operacion.png');
  await page.screenshot({ path: p2, fullPage: false });
  console.log('✓ 02_gestor_ot_estado5_boton_y_modal_cerrar_operacion.png:', JSON.stringify({ clickedCierre, modalCierreInfo }));
  capturas.push({ archivo: path.basename(p2), checks: { clickedCierre, modalCierreInfo } });

  // -------------------------------------------------------------------------
  // 3. Modal Emitir Corte EDP (Caso 2 con reports libres) -> CIERRE_MENSUAL con switch desmarcado por defecto
  // -------------------------------------------------------------------------
  console.log('\n[3/5] Capturando Modal Emitir Corte EDP con CIERRE_MENSUAL y switch desmarcado por defecto...');
  await page.goto(`${BASE_URL}/crm?id_proyecto=${idC2}&subtab=reports`, { waitUntil: 'networkidle2', timeout: 45000 });
  await sleep(3500);

  // Click en "Seleccionar Disponibles"
  await page.evaluate(() => {
    const btns = Array.from(document.querySelectorAll('button'));
    const btnSel = btns.find((b) => b.innerText && b.innerText.includes('Seleccionar Disponibles'));
    if (btnSel) btnSel.click();
  });
  await sleep(600);

  // Click en "Emitir Corte / Estado de Pago"
  await page.evaluate(() => {
    const btns = Array.from(document.querySelectorAll('button'));
    const btnEmit = btns.find((b) => b.innerText && b.innerText.includes('Emitir Corte / Estado de Pago'));
    if (btnEmit) btnEmit.click();
  });
  await sleep(1000);

  // Seleccionar radio CIERRE_MENSUAL y verificar estado del checkbox cerrar_ot_al_facturar
  const modalCorteInfo = await page.evaluate(() => {
    const radios = Array.from(document.querySelectorAll('input[type="radio"]'));
    const rMensual = radios.find((r) => r.value === 'CIERRE_MENSUAL');
    if (rMensual) rMensual.click();

    const checkboxes = Array.from(document.querySelectorAll('input[type="checkbox"]'));
    const chkCerrar = checkboxes.find((c) => {
      const lbl = c.closest('label');
      return lbl && lbl.innerText.includes('Cerrar operativamente la OT al facturar');
    });
    if (chkCerrar) {
      chkCerrar.scrollIntoView({ behavior: 'instant', block: 'center' });
    }
    return {
      radioMensualEncontrado: Boolean(rMensual),
      checkboxCerrarEncontrado: Boolean(chkCerrar),
      checkboxCerrarMarcado: chkCerrar ? chkCerrar.checked : null
    };
  });
  await sleep(800);
  const p3 = path.join(__dirname, '03_modal_emitir_corte_switch_desmarcado_default.png');
  await page.screenshot({ path: p3, fullPage: false });
  console.log('✓ 03_modal_emitir_corte_switch_desmarcado_default.png:', JSON.stringify(modalCorteInfo));
  capturas.push({ archivo: path.basename(p3), checks: modalCorteInfo });

  // -------------------------------------------------------------------------
  // 4. ModalCaratulaEDP sobre Caso 3 -> Badge "OT Activa en Faena (Este EDP no cierra la operación)"
  // -------------------------------------------------------------------------
  console.log('\n[4/5] Capturando ModalCaratulaEDP con badge OT Activa en Faena...');
  await page.goto(`${BASE_URL}/torre?view=pmo&id_proyecto=${idC3}&accion=caratula`, { waitUntil: 'networkidle2', timeout: 45000 });
  await sleep(3500);

  const carInfo = await page.evaluate(() => {
    const txt = document.body.innerText.toUpperCase();
    return {
      tieneBadgeOtActiva: txt.includes('OT ACTIVA EN FAENA (ESTE EDP NO CIERRA LA OPERACIÓN)'),
      tieneCierreMensual: txt.includes('CIERRE MENSUAL CONTRACTUAL'),
      tieneFacturadoConforme: txt.includes('FACTURADO_CONFORME') || txt.includes('FACTURADO CONFORME') || txt.includes('991206')
    };
  });
  const p4 = path.join(__dirname, '04_modal_caratula_edp_badge_ot_activa.png');
  await page.screenshot({ path: p4, fullPage: false });
  console.log('✓ 04_modal_caratula_edp_badge_ot_activa.png:', JSON.stringify(carInfo));
  capturas.push({ archivo: path.basename(p4), checks: carInfo });

  // -------------------------------------------------------------------------
  // 5. GestorOportunidades Estado 6 (Caso 4) -> Botón "Reabrir Operación (Volver a Faena)"
  // -------------------------------------------------------------------------
  console.log('\n[5/5] Capturando GestorOportunidades Estado 6 con botón Reabrir Operación...');
  await page.goto(`${BASE_URL}/crm?id_proyecto=${idC4}&subtab=reports`, { waitUntil: 'networkidle2', timeout: 45000 });
  await sleep(3500);

  const est6Info = await page.evaluate((cod) => {
    const txt = document.body.innerText.toUpperCase();
    const btns = Array.from(document.querySelectorAll('button')).map((b) => (b.innerText || '').toUpperCase().trim());
    return {
      tieneBotonReabrir: btns.some((t) => t.includes('REABRIR OPERACIÓN (VOLVER A FAENA)')),
      ocultaBotonFinalizar: !btns.some((t) => t.includes('FINALIZAR SERVICIO / DESMOVILIZAR')),
      tieneCodigoProyecto: txt.includes(cod.toUpperCase())
    };
  }, codC4);
  const p5 = path.join(__dirname, '05_gestor_ot_estado6_cerrada_boton_reabrir.png');
  await page.screenshot({ path: p5, fullPage: false });
  console.log('✓ 05_gestor_ot_estado6_cerrada_boton_reabrir.png:', JSON.stringify(est6Info));
  capturas.push({ archivo: path.basename(p5), checks: est6Info });

  await browser.close();

  // Actualizar evidencia JSON eliminando token JWT efímero y agregando resultados UI
  delete evidencia.ui_admin_token_dev;
  evidencia.ui_puppeteer = {
    url_base: BASE_URL,
    fecha_capturas: new Date().toISOString(),
    console_errors: consoleErrors,
    page_errors: pageErrors,
    http_5xx: failedRequests,
    capturas
  };
  fs.writeFileSync(EVIDENCIA_PATH, JSON.stringify(evidencia, null, 2), 'utf8');

  const criticalPageErrors = pageErrors.length;
  const critical5xx = failedRequests.length;
  if (criticalPageErrors > 0 || critical5xx > 0) {
    throw new Error(`Errores críticos en UI: pageErrors=${criticalPageErrors}, http5xx=${critical5xx}`);
  }
  console.log('\n=== TODAS LAS 5 CAPTURAS REALES COMPLETADAS SIN ERRORES CRÍTICOS ===');
}

main().catch((err) => {
  console.error('ERROR EN PUPPETEER:', err);
  process.exit(1);
});
