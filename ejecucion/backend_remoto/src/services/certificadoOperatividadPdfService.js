/**
 * certificadoOperatividadPdfService.js
 * Compilador PDF A4 oficial (wkhtmltopdf) para Constancias de Operatividad y de Mantenimiento (DEV-20 / SPEC-67 §19).
 * Almacena el PDF físico en LG-Storage (/u05/LeanDocs/GSP/{env}/certificados/YYYY/MM/{uuid}.pdf) y lo registra en tfmg_file.
 * Cero Base64 en base de datos; cero prefijos de esquema SQL.
 */

const fs = require('fs');
const path = require('path');
const os = require('os');
const { exec } = require('child_process');
const { v4: uuidv4 } = require('uuid');
const pool = require('../config/postgresPool');
const { buildStoragePath, resolveStoragePath, STORAGE_ROOT } = require('../config/storageConfig');
const ArchivoModel = require('../models/archivoModel');

const archivoModel = new ArchivoModel();

const DEFAULT_EMISOR_CONFIG = {
  razon_social: 'Arriendo de Maquinaria San Pablo',
  giro: 'Arriendo de Maquinaria',
  direccion: 'Kilometro 9,5 Camino a Labranza',
  ciudad: 'Temuco',
  contacto: 'Email: contacto@arriendosanpablo.cl - Celular: +5694437725',
  web: 'www.arriendosanpablo.cl',
  destinatario_default: 'SAN PABLO CONTROL DE SERVICIO INTERNO',
  firmante_nombre: 'Alan Sarpi',
  cargo_operatividad: 'Jefe de Mantenimiento',
  cargo_mantenimiento: 'Jefe Departamento de Mantención',
  id_doc_firma: null
};

function esc(val) {
  return String(val !== null && val !== undefined ? val : '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function parseDateParts(val) {
  if (!val) return null;
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    return {
      y: String(val.getUTCFullYear()),
      m: String(val.getUTCMonth() + 1).padStart(2, '0'),
      d: String(val.getUTCDate()).padStart(2, '0')
    };
  }
  const s = String(val).trim();
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return { y: iso[1], m: iso[2], d: iso[3] };
  const dObj = new Date(s);
  if (!Number.isNaN(dObj.getTime())) {
    return {
      y: String(dObj.getUTCFullYear()),
      m: String(dObj.getUTCMonth() + 1).padStart(2, '0'),
      d: String(dObj.getUTCDate()).padStart(2, '0')
    };
  }
  return null;
}

function formatDdMmYyyySlash(val) {
  const p = parseDateParts(val);
  return p ? `${p.d}/${p.m}/${p.y}` : '-';
}

function formatDdMmYyyyDash(val) {
  const p = parseDateParts(val);
  return p ? `${p.d}-${p.m}-${p.y}` : '-';
}

function formatMilesPunto(val) {
  if (val === null || val === undefined || val === '') return '-';
  const num = Number(val);
  if (Number.isNaN(num)) return esc(val);
  const rounded = Math.round(num * 100) / 100;
  const parts = String(rounded).split('.');
  const intFormatted = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return parts[1] && Number(parts[1]) > 0 ? `${intFormatted},${parts[1]}` : intFormatted;
}

function formatEnteroSinSeparador(val) {
  if (val === null || val === undefined || val === '') return '-';
  const num = Number(val);
  if (Number.isNaN(num)) return esc(val);
  return String(Math.round(num));
}

async function obtenerConfigCertificadoEmpresa(idEmpresa = 9, dbConn = pool) {
  const { rows } = await (dbConn || pool).query(
    `SELECT clave, valor FROM tmnt_parametro WHERE id_empresa = $1 AND clave LIKE 'cert_%'`,
    [Number(idEmpresa || 9)]
  );
  const map = {};
  for (const r of rows) {
    map[r.clave] = r.valor;
  }
  const idDocFirmaNum = Number(map.cert_firmante_id_doc_firma);
  return {
    razon_social: map.cert_emisor_razon_social || DEFAULT_EMISOR_CONFIG.razon_social,
    giro: map.cert_emisor_giro || DEFAULT_EMISOR_CONFIG.giro,
    direccion: map.cert_emisor_direccion || DEFAULT_EMISOR_CONFIG.direccion,
    ciudad: map.cert_emisor_ciudad || DEFAULT_EMISOR_CONFIG.ciudad,
    contacto: map.cert_emisor_contacto || DEFAULT_EMISOR_CONFIG.contacto,
    web: map.cert_emisor_web || DEFAULT_EMISOR_CONFIG.web,
    destinatario_default: map.cert_destinatario_default || DEFAULT_EMISOR_CONFIG.destinatario_default,
    firmante_nombre: map.cert_firmante_nombre || DEFAULT_EMISOR_CONFIG.firmante_nombre,
    cargo_operatividad: map.cert_firmante_cargo_operatividad || DEFAULT_EMISOR_CONFIG.cargo_operatividad,
    cargo_mantenimiento: map.cert_firmante_cargo_mantenimiento || DEFAULT_EMISOR_CONFIG.cargo_mantenimiento,
    id_doc_firma: Number.isInteger(idDocFirmaNum) && idDocFirmaNum > 0 ? idDocFirmaNum : null
  };
}

function resolverLogoDataUri(idEmpresa = 9) {
  const logoCandidatesByEmpresa = {
    9: ['logo-sanpablo.png'],
    7: ['logo-bestmaq.png'],
    8: ['logo-logisticadelsur.png', 'logo-logistica.png'],
    11: ['logo-royalrental.png', 'logo-royal.png']
  };
  const candidates = logoCandidatesByEmpresa[Number(idEmpresa)] || ['logo-sanpablo.png'];
  for (const file of candidates) {
    const paths = [
      path.join(process.cwd(), 'public', file),
      path.join(__dirname, '../../public', file),
      path.join('/home/nodeadmin/proyectos/lean-services-gsp/public', file)
    ];
    for (const p of paths) {
      try {
        if (fs.existsSync(p)) {
          return `data:image/png;base64,${fs.readFileSync(p).toString('base64')}`;
        }
      } catch (_) {}
    }
  }
  return '';
}

async function resolverFirmaDataUri(idDocFirma, dbConn = pool) {
  const idDoc = Number(idDocFirma);
  if (!idDoc || Number.isNaN(idDoc) || idDoc <= 0) return '';
  try {
    const { rows } = await (dbConn || pool).query(
      `SELECT path_doc, name_doc_interno, mimetype FROM tfmg_file WHERE id_doc = $1 LIMIT 1`,
      [idDoc]
    );
    if (!rows.length) return '';
    const f = rows[0];
    const diskPath = resolveStoragePath(f.path_doc || '', f.name_doc_interno || '');
    if (!diskPath || !fs.existsSync(diskPath) || !fs.statSync(diskPath).isFile()) return '';
    const mime = f.mimetype || 'image/png';
    return `data:${mime};base64,${fs.readFileSync(diskPath).toString('base64')}`;
  } catch (err) {
    console.warn('[certificadoOperatividadPdfService] No se pudo hidratar rúbrica desde LG-Storage:', err.message);
    return '';
  }
}

function buildHtmlCertificado(cert, emisor, assets = {}) {
  const logoDataUri = assets.logoDataUri || resolverLogoDataUri(cert.id_empresa);
  const firmaDataUri = assets.firmaDataUri || '';
  const esMantenimiento = String(cert.tipo_certificado || 'OPERATIVIDAD').toUpperCase() === 'MANTENIMIENTO';
  const destinatario = String(cert.cliente_destinatario || emisor.destinatario_default || 'SAN PABLO CONTROL DE SERVICIO INTERNO').trim().toUpperCase();
  const nroDisplay = cert.nro_constancia || cert.id_certificado_op;
  const obsTexto = String(cert.observaciones_tecnicas || '').trim();
  const faenaTexto = String(cert.faena_proyecto || '').trim();

  const cuerpoHtml = esMantenimiento
    ? `
      <p class="parrafo-principal">
        <strong>${esc(emisor.razon_social)}:</strong> Constata que este equipo y sus componentes están en perfecto estado, con mantención al día y totalmente operativo. Este documento se extiende a petición del cliente para efectos de seguridad y prevención de riesgos en faena.
      </p>

      <table class="tabla-mantencion">
        <thead>
          <tr>
            <th colspan="6" class="tabla-titulo-gris">Detalle Mantención:</th>
          </tr>
          <tr class="tabla-subheaders">
            <th>Tipo Mante</th>
            <th>Fecha Mante</th>
            <th>Hro Actual</th>
            <th>Km Actual</th>
            <th>Hro Prox - Mantto</th>
            <th>Km Prox - Mantto</th>
          </tr>
        </thead>
        <tbody>
          <tr class="fila-valores">
            <td>${esc(cert.tipo_mante_texto || '-')}</td>
            <td>${formatDdMmYyyyDash(cert.fecha_mantencion || cert.fecha_emision)}</td>
            <td>${formatMilesPunto(cert.horometro_grua)}</td>
            <td>${formatEnteroSinSeparador(cert.odometro_km)}</td>
            <td>${cert.horometro_prox_mantto !== null && cert.horometro_prox_mantto !== undefined ? formatMilesPunto(cert.horometro_prox_mantto) : '-'}</td>
            <td>${cert.odometro_prox_km !== null && cert.odometro_prox_km !== undefined ? formatEnteroSinSeparador(cert.odometro_prox_km) : '-'}</td>
          </tr>
          <tr>
            <td colspan="6" class="fila-lugar">Lugar de Mantención: ${esc(cert.lugar_mantencion || emisor.ciudad || 'Temuco')}</td>
          </tr>
        </tbody>
      </table>

      ${obsTexto ? `<p class="parrafo-obs"><strong>Observaciones Técnicas:</strong> ${esc(obsTexto)}</p>` : ''}

      <p class="parrafo-descargo">
        <strong>${esc(emisor.razon_social)}.</strong> Con la emisión de esta constancia no se hace responsable de ningún tipo de accidentes y/o fallas que puedan ocurrir como producto de las múltiples variables que implica la operación del mismo y solo se ha limitado a emitir una carta a solicitud del cliente.
      </p>

      <p class="parrafo-despedida" style="margin-bottom: 18px;">Sin otro particular se despide.</p>
    `
    : `
      <p class="parrafo-principal" style="margin-bottom: 24px;">
        <strong>${esc(emisor.razon_social)}:</strong> Constata que equipo mencionado cumple con las condiciones operativas, y deja constancia que la capacidad mecánica y la operacional del equipo se encuentra apto para ser operado en forma eficiente y segura, de acuerdo a sus capacidades y especificaciones técnicas.
      </p>

      ${obsTexto ? `<p class="parrafo-obs"><strong>Observaciones Técnicas:</strong> ${esc(obsTexto)}</p>` : ''}

      <p class="parrafo-extension">Se extiende el presente documento para los fines que el cliente estime conveniente.</p>

      <p class="parrafo-despedida" style="margin-bottom: 42px;">Sin otro particular se despide.</p>
    `;

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>${esMantenimiento ? `Constancia de Mantenimiento NRO ${esc(nroDisplay)}` : `Constancia de Operatividad ${esc(cert.folio_certificado)}`}</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 14mm 18mm 14mm 18mm;
    }
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      font-family: Arial, Helvetica, sans-serif;
      color: #000000;
      background: #ffffff;
      font-size: 10.5pt;
      line-height: 1.38;
    }
    .page-wrap {
      position: relative;
      min-height: 256mm;
      padding-bottom: 18mm;
    }
    .membrete-table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 18px;
    }
    .membrete-logo {
      width: 44%;
      vertical-align: middle;
      text-align: left;
    }
    .membrete-logo img {
      max-height: 68px;
      max-width: 230px;
      display: block;
    }
    .membrete-datos {
      width: 56%;
      vertical-align: top;
      text-align: left;
      font-size: 9.2pt;
      line-height: 1.32;
      color: #111111;
    }
    .titulo-principal {
      text-align: center;
      font-size: 13pt;
      font-weight: bold;
      text-transform: uppercase;
      margin: 18px 0 18px 0;
      line-height: 1.35;
      letter-spacing: 0.2px;
    }
    .destinatario {
      font-size: 11.2pt;
      font-weight: bold;
      text-transform: uppercase;
      line-height: 1.32;
      margin-bottom: 4px;
    }
    .faena-linea {
      font-size: 9.5pt;
      font-weight: normal;
      text-transform: none;
      margin-top: 2px;
    }
    .fecha-linea {
      text-align: right;
      font-size: 10pt;
      margin: 4px 0 10px 0;
    }
    .tabla-equipo {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 22px;
      font-size: 9.8pt;
    }
    .tabla-equipo th,
    .tabla-equipo td {
      border: 1px solid #111111;
      padding: 3.5px 8px;
      text-align: left;
    }
    .tabla-titulo-gris {
      background-color: #e5e7eb;
      font-weight: bold;
      text-align: left;
    }
    .tabla-equipo td.col-label {
      width: 26%;
    }
    .tabla-equipo td.col-val {
      width: 74%;
    }
    .parrafo-principal {
      text-align: justify;
      font-size: 11.2pt;
      line-height: 1.46;
      margin: 0 0 18px 0;
    }
    .parrafo-obs {
      text-align: justify;
      font-size: 10.2pt;
      line-height: 1.42;
      margin: 0 0 16px 0;
    }
    .parrafo-extension {
      font-size: 10.2pt;
      margin: 0 0 20px 0;
    }
    .parrafo-descargo {
      text-align: justify;
      font-size: 11.2pt;
      line-height: 1.45;
      margin: 0 0 18px 0;
    }
    .parrafo-despedida {
      font-size: 10.2pt;
      margin: 0;
    }
    .tabla-mantencion {
      width: 100%;
      border-collapse: collapse;
      border: 1px solid #111111;
      margin: 0 0 20px 0;
      font-size: 9.2pt;
    }
    .tabla-mantencion th.tabla-titulo-gris {
      border: 1px solid #111111;
      padding: 4px 8px;
      text-align: left;
      background-color: #e5e7eb;
    }
    .tabla-mantencion tr.tabla-subheaders th {
      background-color: #e5e7eb;
      border-top: 1px solid #111111;
      border-bottom: 1px solid #111111;
      border-left: none;
      border-right: none;
      padding: 4px 6px;
      text-align: center;
      font-weight: bold;
    }
    .tabla-mantencion tr.fila-valores td {
      padding: 6px 6px 4px 6px;
      text-align: center;
      border: none;
    }
    .tabla-mantencion td.fila-lugar {
      padding: 3px 8px 6px 8px;
      text-align: left;
      border: none;
    }
    .firma-bloque {
      margin-top: 26px;
      text-align: left;
    }
    .firma-espacio {
      min-height: 54px;
      margin-bottom: 2px;
    }
    .firma-espacio img {
      max-height: 58px;
      max-width: 220px;
      display: block;
      margin-left: 12px;
    }
    .firma-linea {
      width: 260px;
      border-top: 1px solid #111111;
      padding-top: 5px;
      font-size: 10.2pt;
      line-height: 1.35;
    }
    .footer-web {
      position: fixed;
      bottom: 0;
      left: 0;
      right: 0;
      text-align: center;
      font-size: 10.2pt;
      font-weight: bold;
      color: #0033cc;
    }
  </style>
</head>
<body>
  <div class="page-wrap">
    <table class="membrete-table">
      <tr>
        <td class="membrete-logo">
          ${logoDataUri ? `<img src="${logoDataUri}" alt="Logo" />` : `<strong>${esc(emisor.razon_social)}</strong>`}
        </td>
        <td class="membrete-datos">
          <div>Razón Social: ${esc(emisor.razon_social)}</div>
          <div>Giro: ${esc(emisor.giro)}</div>
          <div>Dirección: ${esc(emisor.direccion)}</div>
          <div>Ciudad: ${esc(emisor.ciudad)}</div>
          <div>${esc(emisor.contacto)}</div>
        </td>
      </tr>
    </table>

    <div class="titulo-principal">
      ${esMantenimiento
        ? `CONSTANCIA DE MANTENIMIENTO<br />NRO &nbsp;${esc(nroDisplay)}`
        : `CONSTANCIA DE OPERATIVIDAD`}
    </div>

    <div class="destinatario">
      <div>SEÑORES</div>
      <div>${esc(destinatario)}</div>
      <div>PRESENTE</div>
      ${faenaTexto ? `<div class="faena-linea">Faena / Obra: ${esc(faenaTexto)}</div>` : ''}
    </div>

    <div class="fecha-linea">Fecha: ${formatDdMmYyyySlash(cert.fecha_emision)}</div>

    <table class="tabla-equipo">
      <thead>
        <tr>
          <th colspan="2" class="tabla-titulo-gris">Datos del Equipo:</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td class="col-label">Tipo:</td>
          <td class="col-val">${esc(cert.tipo_equipo_snapshot || 'Grua')}</td>
        </tr>
        <tr>
          <td class="col-label">Patente:</td>
          <td class="col-val">${esc(cert.patente_snapshot || '-')}</td>
        </tr>
        <tr>
          <td class="col-label">Marca:</td>
          <td class="col-val">${esc(cert.marca_snapshot || '-')}</td>
        </tr>
        <tr>
          <td class="col-label">Modelo:</td>
          <td class="col-val">${esc(cert.modelo_snapshot || '-')}</td>
        </tr>
        <tr>
          <td class="col-label">Nro de Serie:</td>
          <td class="col-val">${esc(cert.numero_serie_snapshot || '0000')}</td>
        </tr>
        <tr>
          <td class="col-label">Codigo Interno:</td>
          <td class="col-val">${esc(cert.codigo_interno_snapshot || '-')}</td>
        </tr>
      </tbody>
    </table>

    ${cuerpoHtml}

    <div class="firma-bloque">
      <div class="firma-espacio">
        ${firmaDataUri ? `<img src="${firmaDataUri}" alt="Firma" />` : ''}
      </div>
      <div class="firma-linea">
        <div>${esc(cert.nombre_firmante || emisor.firmante_nombre)}</div>
        <div>${esc(cert.cargo_firmante || (esMantenimiento ? emisor.cargo_mantenimiento : emisor.cargo_operatividad))}</div>
      </div>
    </div>

    <div class="footer-web">${esc(emisor.web)}</div>
  </div>
</body>
</html>`;
}

async function compilarHtmlAPdfBuffer(htmlContent) {
  const tmpDir = os.tmpdir();
  const uid = uuidv4();
  const tempHtmlPath = path.join(tmpDir, `cert_op_${uid}.html`);
  const tempPdfPath = path.join(tmpDir, `cert_op_${uid}.pdf`);

  fs.writeFileSync(tempHtmlPath, htmlContent, 'utf8');

  try {
    await new Promise((resolve, reject) => {
      const flags = '--enable-local-file-access --load-error-handling ignore --load-media-error-handling ignore --page-size A4 --orientation Portrait --margin-top 14mm --margin-bottom 14mm --margin-left 18mm --margin-right 18mm';
      const cmd = process.platform === 'win32'
        ? `wkhtmltopdf ${flags} "${tempHtmlPath}" "${tempPdfPath}"`
        : `xvfb-run --server-args="-screen 0 794x1123x24" wkhtmltopdf ${flags} "${tempHtmlPath}" "${tempPdfPath}"`;

      exec(cmd, (error, _stdout, stderr) => {
        if (error && !fs.existsSync(tempPdfPath)) {
          return reject(new Error(`Error compilando PDF de constancia: ${error.message} ${stderr || ''}`));
        }
        resolve();
      });
    });

    return fs.readFileSync(tempPdfPath);
  } finally {
    try { if (fs.existsSync(tempHtmlPath)) fs.unlinkSync(tempHtmlPath); } catch (_) {}
    try { if (fs.existsSync(tempPdfPath)) fs.unlinkSync(tempPdfPath); } catch (_) {}
  }
}

async function generarHtmlCertificadoDesdeId(idCert, dbConn = pool) {
  const { rows } = await (dbConn || pool).query(`
    SELECT c.*,
           COALESCE(NULLIF(TRIM(c.tipo_equipo_snapshot), ''), NULLIF(TRIM(e.tipo_equipo), ''), NULLIF(TRIM(cat.nombre_categoria), ''), 'Grua') AS tipo_equipo_resuelto,
           COALESCE(NULLIF(TRIM(c.patente_snapshot), ''), e.patente) AS patente_resuelta,
           COALESCE(NULLIF(TRIM(c.marca_snapshot), ''), NULLIF(TRIM(e.marca), ''), b.nombre_marca) AS marca_resuelta,
           COALESCE(NULLIF(TRIM(c.modelo_snapshot), ''), NULLIF(TRIM(e.modelo), ''), m.nombre_modelo) AS modelo_resuelto,
           COALESCE(NULLIF(TRIM(c.numero_serie_snapshot), ''), NULLIF(TRIM(e.numero_serie), ''), '0000') AS numero_serie_resuelto,
           COALESCE(NULLIF(TRIM(c.codigo_interno_snapshot), ''), NULLIF(TRIM(e.codigo_interno), ''), e.patente) AS codigo_interno_resuelto
    FROM tmnt_certificado_operabilidad c
    JOIN tequ_equipo e ON e.id_equipo = c.id_equipo
    LEFT JOIN tequ_subcategoria sub ON e.id_subcategoria = sub.id_subcategoria
    LEFT JOIN tequ_categoria cat ON sub.id_categoria = cat.id_categoria
    LEFT JOIN tequ_modelo m ON e.id_modelo = m.id_modelo
    LEFT JOIN tequ_marca b ON m.id_marca = b.id_marca
    WHERE c.id_certificado_op = $1
    LIMIT 1;
  `, [Number(idCert)]);

  if (!rows.length) return null;
  const row = rows[0];
  const certEnriquecido = {
    ...row,
    tipo_equipo_snapshot: row.tipo_equipo_resuelto,
    patente_snapshot: row.patente_resuelta,
    marca_snapshot: row.marca_resuelta,
    modelo_snapshot: row.modelo_resuelto,
    numero_serie_snapshot: row.numero_serie_resuelto,
    codigo_interno_snapshot: row.codigo_interno_resuelto
  };

  const emisor = await obtenerConfigCertificadoEmpresa(row.id_empresa || 9, dbConn);
  const idFirma = row.id_doc_firma || emisor.id_doc_firma;
  const [logoDataUri, firmaDataUri] = await Promise.all([
    Promise.resolve(resolverLogoDataUri(row.id_empresa || 9)),
    resolverFirmaDataUri(idFirma, dbConn)
  ]);

  return {
    cert: certEnriquecido,
    emisor,
    html: buildHtmlCertificado(certEnriquecido, emisor, { logoDataUri, firmaDataUri })
  };
}

async function generarYGuardarPdfCertificado(certRow, user = {}, dbConn = pool) {
  const rendered = await generarHtmlCertificadoDesdeId(certRow.id_certificado_op, dbConn);
  if (!rendered) {
    throw new Error('Constancia no encontrada para compilar PDF.');
  }
  const { cert, html } = rendered;
  const pdfBuffer = await compilarHtmlAPdfBuffer(html);

  const path_relativo = buildStoragePath('GSP', 'certificados');
  const targetDir = path.join(STORAGE_ROOT, path_relativo);
  if (!fs.existsSync(targetDir)) {
    fs.mkdirSync(targetDir, { recursive: true });
  }

  const uuid = uuidv4();
  const fileNameInterno = `${uuid}.pdf`;
  const filepath = path.join(targetDir, fileNameInterno);
  fs.writeFileSync(filepath, pdfBuffer);

  const patenteClean = String(cert.patente_snapshot || 'EQUIPO').replace(/[^a-zA-Z0-9_-]/g, '');
  const esMantenimiento = String(cert.tipo_certificado || 'OPERATIVIDAD').toUpperCase() === 'MANTENIMIENTO';
  const tipoDocTfmg = esMantenimiento ? 'CONSTANCIA_MANTENIMIENTO' : 'CONSTANCIA_OPERATIVIDAD';
  const nameOrig = esMantenimiento
    ? `Constancia_Mantenimiento_NRO_${cert.nro_constancia || cert.id_certificado_op}_${patenteClean}.pdf`
    : `Constancia_Operatividad_${patenteClean}_${cert.folio_certificado}.pdf`;

  const doc = await archivoModel.insertarTfmgFile(
    tipoDocTfmg,
    'application/pdf',
    nameOrig,
    fileNameInterno,
    path_relativo,
    user && user.id_user ? user.id_user : cert.id_user_emite || null,
    'EMITIDO'
  );

  await (dbConn || pool).query(
    `UPDATE tmnt_certificado_operabilidad SET id_doc_pdf = $1 WHERE id_certificado_op = $2`,
    [doc.id_doc, cert.id_certificado_op]
  );

  return {
    doc,
    pdfBuffer,
    filepath,
    nameOrig
  };
}

module.exports = {
  obtenerConfigCertificadoEmpresa,
  buildHtmlCertificado,
  generarHtmlCertificadoDesdeId,
  generarYGuardarPdfCertificado,
  compilarHtmlAPdfBuffer
};
