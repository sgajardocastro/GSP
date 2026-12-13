'use strict';

/**
 * biDataWarehouseService.js
 * Servicio Canónico de Data Warehouse O2C, Reloj de Hitos de Proceso (`tpry_hito_proceso`)
 * y Exportación Excel Incremental Power BI (`SCHEMA_VERSION = 1.0` Append-Only).
 *
 * Especificación: .agents/specs/138_dashboard_ejecutivo_comercial_y_rentabilidad_flota_spec.md §3 (DEV-21 / REQ-1243)
 * Regla Art. 5 AGENTS.md: Cero esquemas PostgreSQL hardcodeados (resolución vía search_path).
 */

const zlib = require('zlib');
const pool = require('../config/postgresPool');
const { calcularSubtotalLinea } = require('../utils/lineaCobroUnico');

// ============================================================================
// GENERADOR NATIVO OPENXML (.XLSX) ZERO-DEPENDENCY (Node.js core zlib)
// Cumple Art. 2.6 AGENTS.md (cero instalación de paquetes externos en servidor)
// ============================================================================

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32Buffer(buf) {
  let crc = 0xFFFFFFFF;
  for (let i = 0; i < buf.length; i++) {
    crc = CRC32_TABLE[(crc ^ buf[i]) & 0xFF] ^ (crc >>> 8);
  }
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

function buildZipBuffer(entries) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, 'utf8');
    const rawBuf = Buffer.isBuffer(entry.data) ? entry.data : Buffer.from(String(entry.data), 'utf8');
    const compBuf = zlib.deflateRawSync(rawBuf);
    const crc = crc32Buffer(rawBuf);

    const localHdr = Buffer.alloc(30);
    localHdr.writeUInt32LE(0x04034b50, 0);
    localHdr.writeUInt16LE(20, 4);
    localHdr.writeUInt16LE(0x0800, 6);
    localHdr.writeUInt16LE(8, 8);
    localHdr.writeUInt16LE(0, 10);
    localHdr.writeUInt16LE(0x5821, 12);
    localHdr.writeUInt32LE(crc, 14);
    localHdr.writeUInt32LE(compBuf.length, 18);
    localHdr.writeUInt32LE(rawBuf.length, 22);
    localHdr.writeUInt16LE(nameBuf.length, 26);
    localHdr.writeUInt16LE(0, 28);

    localParts.push(localHdr, nameBuf, compBuf);

    const centHdr = Buffer.alloc(46);
    centHdr.writeUInt32LE(0x02014b50, 0);
    centHdr.writeUInt16LE(20, 4);
    centHdr.writeUInt16LE(20, 6);
    centHdr.writeUInt16LE(0x0800, 8);
    centHdr.writeUInt16LE(8, 10);
    centHdr.writeUInt16LE(0, 12);
    centHdr.writeUInt16LE(0x5821, 14);
    centHdr.writeUInt32LE(crc, 16);
    centHdr.writeUInt32LE(compBuf.length, 20);
    centHdr.writeUInt32LE(rawBuf.length, 24);
    centHdr.writeUInt16LE(nameBuf.length, 28);
    centHdr.writeUInt16LE(0, 30);
    centHdr.writeUInt16LE(0, 32);
    centHdr.writeUInt16LE(0, 34);
    centHdr.writeUInt16LE(0, 36);
    centHdr.writeUInt32LE(0, 38);
    centHdr.writeUInt32LE(offset, 42);

    centralParts.push(centHdr, nameBuf);
    offset += localHdr.length + nameBuf.length + compBuf.length;
  }

  const centralSize = centralParts.reduce((acc, b) => acc + b.length, 0);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralSize, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, ...centralParts, eocd]);
}

function excelColName(colIdx1Based) {
  let n = colIdx1Based;
  let s = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    s = String.fromCharCode(65 + rem) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

function escapeXml(str) {
  return String(str)
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function buildWorksheetXml(rows, colDefs) {
  const colsXml = colDefs.map((c, idx) => {
    const i = idx + 1;
    const w = Number(c.width || 18);
    return `<col min="${i}" max="${i}" width="${w}" customWidth="1"/>`;
  }).join('');

  const sheetRows = [];
  const headerCells = colDefs.map((c, idx) => {
    const ref = `${excelColName(idx + 1)}1`;
    return `<c r="${ref}" s="1" t="inlineStr"><is><t xml:space="preserve">${escapeXml(c.key)}</t></is></c>`;
  }).join('');
  sheetRows.push(`<row r="1">${headerCells}</row>`);

  for (let rIdx = 0; rIdx < rows.length; rIdx++) {
    const rowObj = rows[rIdx];
    const excelRowNum = rIdx + 2;
    const cells = [];
    for (let cIdx = 0; cIdx < colDefs.length; cIdx++) {
      const val = rowObj[colDefs[cIdx].key];
      if (val === null || val === undefined || val === '') continue;
      const ref = `${excelColName(cIdx + 1)}${excelRowNum}`;
      if (typeof val === 'number' && Number.isFinite(val)) {
        cells.push(`<c r="${ref}" t="n"><v>${val}</v></c>`);
      } else {
        cells.push(`<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(val)}</t></is></c>`);
      }
    }
    sheetRows.push(`<row r="${excelRowNum}">${cells.join('')}</row>`);
  }

  const lastCol = excelColName(colDefs.length);
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    `<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>` +
    `<cols>${colsXml}</cols>` +
    `<sheetData>${sheetRows.join('')}</sheetData>` +
    `<autoFilter ref="A1:${lastCol}1"/>` +
    `</worksheet>`;
}

function buildXlsxWorkbookBuffer(sheets) {
  const entries = [];
  const sheetOverrides = sheets.map((_, idx) =>
    `<Override PartName="/xl/worksheets/sheet${idx + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
  ).join('');

  entries.push({
    name: '[Content_Types].xml',
    data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
      `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
      `<Default Extension="xml" ContentType="application/xml"/>` +
      `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>` +
      `<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>` +
      sheetOverrides +
      `</Types>`
  });

  entries.push({
    name: '_rels/.rels',
    data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
      `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>` +
      `</Relationships>`
  });

  const wbSheetsXml = sheets.map((s, idx) =>
    `<sheet name="${escapeXml(s.name)}" sheetId="${idx + 1}" r:id="rId${idx + 1}"/>`
  ).join('');

  entries.push({
    name: 'xl/workbook.xml',
    data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
      `<sheets>${wbSheetsXml}</sheets>` +
      `</workbook>`
  });

  const wbRelsXml = sheets.map((_, idx) =>
    `<Relationship Id="rId${idx + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${idx + 1}.xml"/>`
  ).join('') +
    `<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>`;

  entries.push({
    name: 'xl/_rels/workbook.xml.rels',
    data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${wbRelsXml}</Relationships>`
  });

  entries.push({
    name: 'xl/styles.xml',
    data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
      `<fonts count="2">` +
      `<font><sz val="10"/><color rgb="FF0F172A"/><name val="Calibri"/></font>` +
      `<font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>` +
      `</fonts>` +
      `<fills count="3">` +
      `<fill><patternFill patternType="none"/></fill>` +
      `<fill><patternFill patternType="gray125"/></fill>` +
      `<fill><patternFill patternType="solid"><fgColor rgb="FF0F172A"/><bgColor indexed="64"/></patternFill></fill>` +
      `</fills>` +
      `<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>` +
      `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>` +
      `<cellXfs count="2">` +
      `<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>` +
      `<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>` +
      `</cellXfs>` +
      `</styleSheet>`
  });

  sheets.forEach((s, idx) => {
    entries.push({
      name: `xl/worksheets/sheet${idx + 1}.xml`,
      data: buildWorksheetXml(s.rows, s.cols)
    });
  });

  return buildZipBuffer(entries);
}

const SCHEMA_VERSION = '1.0';

const ESTADOS_NOMBRES = {
  1: '1. Oportunidad (Preventa)',
  2: '2. Cotizando (Preventa)',
  3: '3. Validación Requerimiento (Consola Operaciones)',
  4: '4. Asignación de Recursos OT',
  5: '5. Preparación Patio y Acreditaciones',
  6: '6. Desplazamiento a Faena',
  7: '7. En Faena (Operación Activa)',
  8: '8. Completado / Cierre Operacional',
  99: '99. No Ganada / Desestimada'
};

// ============================================================================
// CONTRATO INMUTABLE APPEND-ONLY DE COLUMNAS (POWER BI v1.0)
// ¡ADVERTENCIA!: JAMÁS renombrar, eliminar ni reordenar columnas existentes.
// Toda nueva métrica futura DEBE agregarse exclusivamente al final del arreglo.
// ============================================================================

const COLS_NEGOCIOS_O2C = [
  // Bloque A: Identificación y Dimensiones (1..16)
  { key: 'id_proyecto', label: 'ID Proyecto', bloque: 'A_DIMENSIONES', tipo: 'ENTERO', unidad: 'ID', width: 13, regla: 'Clave primaria única del negocio/OT en tpry_proyecto.' },
  { key: 'codigo_proyecto', label: 'Código Negocio / OT', bloque: 'A_DIMENSIONES', tipo: 'TEXTO', unidad: 'Código', width: 20, regla: 'Folio comercial u operativo (tpry_proyecto.codi_proyecto).' },
  { key: 'id_empresa_emisora', label: 'ID Empresa Emisora', bloque: 'A_DIMENSIONES', tipo: 'ENTERO', unidad: 'ID', width: 14, regla: 'Empresa del grupo emisora del servicio (tpry_proyecto.id_empresa).' },
  { key: 'empresa_emisora_nombre', label: 'Empresa Emisora', bloque: 'A_DIMENSIONES', tipo: 'TEXTO', unidad: 'Nombre', width: 24, regla: 'Razón social o nombre corto de la empresa emisora (tpar_empresas).' },
  { key: 'es_servicio_interno', label: '¿Es Servicio Interno?', bloque: 'A_DIMENSIONES', tipo: 'TEXTO', unidad: 'SI/NO', width: 16, regla: 'SI cuando es requerimiento interno (es_interno=true o prefijo INT-).' },
  { key: 'fecha_creacion', label: 'Fecha Creación', bloque: 'A_DIMENSIONES', tipo: 'FECHA', unidad: 'YYYY-MM-DD', width: 15, regla: 'Fecha de creación del registro en zona America/Santiago.' },
  { key: 'anio_creacion', label: 'Año Creación', bloque: 'A_DIMENSIONES', tipo: 'ENTERO', unidad: 'Año', width: 13, regla: 'Año calendario de creación de la oportunidad.' },
  { key: 'anio_mes_creacion', label: 'Año-Mes Creación', bloque: 'A_DIMENSIONES', tipo: 'TEXTO', unidad: 'YYYY-MM', width: 15, regla: 'Cohorte mensual de creación para series de tiempo Power BI.' },
  { key: 'cliente_rut', label: 'RUT Cliente', bloque: 'A_DIMENSIONES', tipo: 'TEXTO', unidad: 'RUT', width: 16, regla: 'RUT del cliente mandante (tpar_empresas / crm_v1).' },
  { key: 'cliente_razon_social', label: 'Cliente Mandante', bloque: 'A_DIMENSIONES', tipo: 'TEXTO', unidad: 'Nombre', width: 32, regla: 'Razón social del cliente mandante.' },
  { key: 'obra_nombre', label: 'Obra / Faena', bloque: 'A_DIMENSIONES', tipo: 'TEXTO', unidad: 'Texto', width: 28, regla: 'Nombre de obra o proyecto en faena.' },
  { key: 'obra_ciudad', label: 'Ciudad / Ubicación Faena', bloque: 'A_DIMENSIONES', tipo: 'TEXTO', unidad: 'Texto', width: 20, regla: 'Ciudad o comuna declarada para la maniobra.' },
  { key: 'regimen_operacional', label: 'Régimen Operacional', bloque: 'A_DIMENSIONES', tipo: 'TEXTO', unidad: 'Categoría', width: 18, regla: 'URBANO, RURAL o POR_DEFINIR.' },
  { key: 'ejecutivo_comercial', label: 'Ejecutivo Comercial', bloque: 'A_DIMENSIONES', tipo: 'TEXTO', unidad: 'Nombre', width: 25, regla: 'Ejecutivo responsable de la oportunidad/cotización.' },
  { key: 'categoria_servicio_principal', label: 'Categoría Servicio Principal', bloque: 'A_DIMENSIONES', tipo: 'TEXTO', unidad: 'Categoría', width: 26, regla: 'Familia principal cotizada (Grúa Telescópica, Camión Pluma, Plataforma, etc.).' },
  { key: 'modalidad_cobro_principal', label: 'Modalidad Cobro Principal', bloque: 'A_DIMENSIONES', tipo: 'TEXTO', unidad: 'Unidad', width: 22, regla: 'Unidad comercial de la primera línea operativa (Horas, Día, Mes, Valor Fijo).' },

  // Bloque B: Estado Actual, Conversión Comercial y Gobernanza OC (17..25)
  { key: 'id_estado_actual', label: 'ID Estado Actual', bloque: 'B_ESTADO_COMERCIAL', tipo: 'ENTERO', unidad: 'Código', width: 14, regla: 'tpry_proyecto.id_proyecto_estado (1..8, 99).' },
  { key: 'estado_actual_nombre', label: 'Estado Actual', bloque: 'B_ESTADO_COMERCIAL', tipo: 'TEXTO', unidad: 'Estado', width: 34, regla: 'Nombre descriptivo canónico del estado actual en el pipeline.' },
  { key: 'etapa_macro_bpm', label: 'Macro-Fase BPMN', bloque: 'B_ESTADO_COMERCIAL', tipo: 'TEXTO', unidad: 'Fase', width: 26, regla: '1_PREVENTA, 2_HABILITACION_OT, 3_EJECUCION_TERRENO, 4_CIERRE_Y_FACTURACION o 99_NO_GANADA.' },
  { key: 'tuvo_cotizacion_enviada', label: '¿Cotización Enviada?', bloque: 'B_ESTADO_COMERCIAL', tipo: 'TEXTO', unidad: 'SI/NO', width: 16, regla: 'SI cuando registra al menos 1 envío de cotización o avanzó a venta.' },
  { key: 'versiones_cotizacion_count', label: 'N° Versiones Cotización', bloque: 'B_ESTADO_COMERCIAL', tipo: 'ENTERO', unidad: 'Cantidad', width: 16, regla: 'Cantidad de versiones en crm_v1.cotizaciones_historicas.' },
  { key: 'resultado_comercial', label: 'Resultado Comercial', bloque: 'B_ESTADO_COMERCIAL', tipo: 'TEXTO', unidad: 'Estado', width: 18, regla: 'GANADA (estado 3..8 activa), PERDIDA (99 o desestimada) o EN_PREVENTA (1..2).' },
  { key: 'motivo_no_ganada', label: 'Motivo No Ganada', bloque: 'B_ESTADO_COMERCIAL', tipo: 'TEXTO', unidad: 'Texto', width: 28, regla: 'Razón registrada al desestimar la cotización (cuando resultado = PERDIDA).' },
  { key: 'requiere_oc_cliente', label: '¿Requiere OC Cliente?', bloque: 'B_ESTADO_COMERCIAL', tipo: 'TEXTO', unidad: 'SI/NO', width: 17, regla: 'SI cuando el negocio exige Orden de Compra/HES para facturar (requiere_oc_hes).' },
  { key: 'tiene_oc_cargada', label: '¿Tiene OC Cargada?', bloque: 'B_ESTADO_COMERCIAL', tipo: 'TEXTO', unidad: 'SI/NO', width: 17, regla: 'SI cuando ya existe OC registrada en el expediente (oc_v1 / ordenes_compra).' },

  // Bloque C: Reloj de Hitos Cronológicos BPM (26..42)
  { key: 'ts_creacion_oportunidad', label: 'TS Creación Oportunidad', bloque: 'C_HITOS_TIEMPO', tipo: 'TIMESTAMP_CL', unidad: 'YYYY-MM-DD HH:mm:ss', width: 21, regla: 'Inicio de preventa comercial.' },
  { key: 'ts_primer_envio_cotizacion', label: 'TS 1er Envío Cotización', bloque: 'C_HITOS_TIEMPO', tipo: 'TIMESTAMP_CL', unidad: 'YYYY-MM-DD HH:mm:ss', width: 21, regla: 'Primer despacho formal de cotización al cliente.' },
  { key: 'ts_ultimo_envio_cotizacion', label: 'TS Último Envío Cotización', bloque: 'C_HITOS_TIEMPO', tipo: 'TIMESTAMP_CL', unidad: 'YYYY-MM-DD HH:mm:ss', width: 21, regla: 'Última versión de cotización enviada al cliente.' },
  { key: 'ts_cierre_no_ganada', label: 'TS Cierre No Ganada', bloque: 'C_HITOS_TIEMPO', tipo: 'TIMESTAMP_CL', unidad: 'YYYY-MM-DD HH:mm:ss', width: 21, regla: 'Fecha/hora en que se marcó como No Ganada (Estado 99).' },
  { key: 'ts_handoff_consola_operaciones', label: 'TS Entrada Consola Operaciones (E3)', bloque: 'C_HITOS_TIEMPO', tipo: 'TIMESTAMP_CL', unidad: 'YYYY-MM-DD HH:mm:ss', width: 22, regla: 'Momento exacto en que Comercial genera requerimiento y entra a consola de Operaciones (Estado 3).' },
  { key: 'ts_aprobacion_validacion_operaciones', label: 'TS Aprobación Validación Op. (E4)', bloque: 'C_HITOS_TIEMPO', tipo: 'TIMESTAMP_CL', unidad: 'YYYY-MM-DD HH:mm:ss', width: 22, regla: 'Momento en que Operaciones aprueba revisión técnica/régimen y pasa a Asignación (Estado 4).' },
  { key: 'ts_primer_recurso_asignado', label: 'TS 1er Recurso Asignado', bloque: 'C_HITOS_TIEMPO', tipo: 'TIMESTAMP_CL', unidad: 'YYYY-MM-DD HH:mm:ss', width: 21, regla: 'Primera asignación de máquina o personal en tpry_rel_equipo / tpry_rel_persona.' },
  { key: 'ts_asignacion_ot_confirmada', label: 'TS Asignación OT Confirmada (E5)', bloque: 'C_HITOS_TIEMPO', tipo: 'TIMESTAMP_CL', unidad: 'YYYY-MM-DD HH:mm:ss', width: 22, regla: 'Confirmación completa de recursos OT por Operaciones pasando a Patio/Acreditación (Estado 5).' },
  { key: 'ts_inicio_faena_real', label: 'TS Inicio Operación Real', bloque: 'C_HITOS_TIEMPO', tipo: 'TIMESTAMP_CL', unidad: 'YYYY-MM-DD HH:mm:ss', width: 21, regla: 'Primer hito real de salida/inicio de jornada en terreno.' },
  { key: 'ts_termino_faena_real', label: 'TS Término Operación Real', bloque: 'C_HITOS_TIEMPO', tipo: 'TIMESTAMP_CL', unidad: 'YYYY-MM-DD HH:mm:ss', width: 21, regla: 'Último término de servicio en report diario o retorno a patio.' },
  { key: 'ts_its_aprobado_operaciones', label: 'TS ITS Aprobado Operaciones', bloque: 'C_HITOS_TIEMPO', tipo: 'TIMESTAMP_CL', unidad: 'YYYY-MM-DD HH:mm:ss', width: 21, regla: 'Aprobación de ITS en tits_informe_termino (fecha_aprobado / fecha_elaborado).' },
  { key: 'ts_primer_edp_firma1_control_gestion', label: 'TS 1er EDP Emitido (Firma 1)', bloque: 'C_HITOS_TIEMPO', tipo: 'TIMESTAMP_CL', unidad: 'YYYY-MM-DD HH:mm:ss', width: 22, regla: 'Primera Firma 1 FES de Control de Gestión derivando EDP a Contabilidad.' },
  { key: 'ts_carga_oc_cliente', label: 'TS Carga OC Cliente', bloque: 'C_HITOS_TIEMPO', tipo: 'TIMESTAMP_CL', unidad: 'YYYY-MM-DD HH:mm:ss', width: 21, regla: 'Momento en que se cargó la Orden de Compra del mandante al sistema.' },
  { key: 'ts_listo_para_facturar', label: 'TS Listo para Facturar', bloque: 'C_HITOS_TIEMPO', tipo: 'TIMESTAMP_CL', unidad: 'YYYY-MM-DD HH:mm:ss', width: 21, regla: 'Si NO requiere OC: TS Firma 1 EDP. Si requiere OC y está cargada: MAYOR(TS Firma 1 EDP, TS Carga OC). Si falta OC: vacío.' },
  { key: 'ts_primera_respuesta_contabilidad', label: 'TS 1ra Respuesta Contabilidad', bloque: 'C_HITOS_TIEMPO', tipo: 'TIMESTAMP_CL', unidad: 'YYYY-MM-DD HH:mm:ss', width: 22, regla: 'Primer evento de Contabilidad tras emisión EDP: MENOR(Firma 2 FES, Devolución EDP, Carga 1ra Factura DTE).' },
  { key: 'ts_primera_factura_dte', label: 'TS 1ra Factura DTE', bloque: 'C_HITOS_TIEMPO', tipo: 'TIMESTAMP_CL', unidad: 'YYYY-MM-DD HH:mm:ss', width: 21, regla: 'Primer registro/emisión de factura en tedp_factura_dte.' },
  { key: 'origen_traza_hitos', label: 'Origen Traza de Hitos', bloque: 'C_HITOS_TIEMPO', tipo: 'TEXTO', unidad: 'Origen', width: 16, regla: 'SISTEMA (captura en vivo), BACKFILL (reconstrucción histórica inicial) o MIXTO.' },

  // Bloque D: KPIs de Tiempos de Ciclo y SLA en Días Corridos con 2 Decimales (43..54)
  { key: 'dias_creacion_a_envio_cotizacion', label: 'Días Creación a Envío Cotización', bloque: 'D_KPIS_DIAS', tipo: 'DECIMAL_DIAS', unidad: 'Días (2.50)', width: 20, regla: '(ts_primer_envio_cotizacion - ts_creacion_oportunidad) en días corridos.' },
  { key: 'dias_decision_cliente_cotizacion', label: 'Días Decisión Comercial', bloque: 'D_KPIS_DIAS', tipo: 'DECIMAL_DIAS', unidad: 'Días (2.50)', width: 20, regla: 'Desde 1er envío cotización hasta Ganada (Handoff E3) o Perdida (E99).' },
  { key: 'dias_operaciones_validar_requerimiento', label: 'Días Op. Validar Requerimiento', bloque: 'D_KPIS_DIAS', tipo: 'DECIMAL_DIAS', unidad: 'Días (2.50)', width: 20, regla: '(ts_aprobacion_validacion_operaciones - ts_handoff_consola_operaciones) en días.' },
  { key: 'dias_operaciones_asignar_primer_recurso', label: 'Días Op. Asignar 1er Recurso', bloque: 'D_KPIS_DIAS', tipo: 'DECIMAL_DIAS', unidad: 'Días (2.50)', width: 20, regla: 'Demora desde entrada a Consola Operaciones (E3) hasta asignar el 1er equipo/operador.' },
  { key: 'dias_operaciones_confirmar_asignacion_total', label: 'Días Op. Confirmar Asignación OT', bloque: 'D_KPIS_DIAS', tipo: 'DECIMAL_DIAS', unidad: 'Días (2.50)', width: 22, regla: 'Demora desde entrada a Consola Operaciones (E3) hasta confirmar asignación completa OT (E5).' },
  { key: 'dias_duracion_faena_real', label: 'Días Duración Operación Real', bloque: 'D_KPIS_DIAS', tipo: 'DECIMAL_DIAS', unidad: 'Días (2.50)', width: 20, regla: '(ts_termino_faena_real - ts_inicio_faena_real) en días.' },
  { key: 'dias_promedio_revision_reports', label: 'Días Prom. Revisión Reports', bloque: 'D_KPIS_DIAS', tipo: 'DECIMAL_DIAS', unidad: 'Días (2.50)', width: 20, regla: 'Promedio por negocio de (fecha_validacion - cierre_terreno) de sus reports validados.' },
  { key: 'dias_termino_faena_a_edp', label: 'Días Término Faena a Emisión EDP', bloque: 'D_KPIS_DIAS', tipo: 'DECIMAL_DIAS', unidad: 'Días (2.50)', width: 21, regla: '(ts_primer_edp_firma1_control_gestion - ts_termino_faena_real) en días.' },
  { key: 'dias_respuesta_contabilidad', label: 'Días Respuesta Contabilidad', bloque: 'D_KPIS_DIAS', tipo: 'DECIMAL_DIAS', unidad: 'Días (2.50)', width: 20, regla: '(ts_primera_respuesta_contabilidad - ts_listo_para_facturar) en días.' },
  { key: 'dias_listo_a_facturado', label: 'Días Listo a Facturado', bloque: 'D_KPIS_DIAS', tipo: 'DECIMAL_DIAS', unidad: 'Días (2.50)', width: 20, regla: '(ts_primera_factura_dte - ts_listo_para_facturar) en días.' },
  { key: 'dias_atraso_listo_sin_facturar_hoy', label: 'Días Atraso Listo Sin Facturar Hoy', bloque: 'D_KPIS_DIAS', tipo: 'DECIMAL_DIAS', unidad: 'Días (2.50)', width: 22, regla: 'Para negocios YA listos para facturar con saldo pendiente > $0: (Ahora - ts_listo_para_facturar) en días.' },
  { key: 'dias_ciclo_total_o2c', label: 'Días Ciclo Total O2C', bloque: 'D_KPIS_DIAS', tipo: 'DECIMAL_DIAS', unidad: 'Días (2.50)', width: 18, regla: '(ts_primera_factura_dte - ts_creacion_oportunidad) en días.' },

  // Bloque E: Volumetría Operativa y Magnitudes Financieras Netas CLP (55..68)
  { key: 'equipos_asignados_count', label: 'Cant. Equipos Asignados', bloque: 'E_METRICAS_NEGOCIO', tipo: 'ENTERO', unidad: 'Equipos', width: 16, regla: 'Equipos activos asignados en tpry_rel_equipo.' },
  { key: 'personas_asignadas_count', label: 'Cant. Personas Asignadas', bloque: 'E_METRICAS_NEGOCIO', tipo: 'ENTERO', unidad: 'Personas', width: 16, regla: 'Operadores, riggers y choferes activos en tpry_rel_persona.' },
  { key: 'reports_totales_count', label: 'Cant. Reports Emitidos', bloque: 'E_METRICAS_NEGOCIO', tipo: 'ENTERO', unidad: 'Reports', width: 16, regla: 'Total de reports diarios operativos no anulados.' },
  { key: 'reports_validados_count', label: 'Cant. Reports Validados', bloque: 'E_METRICAS_NEGOCIO', tipo: 'ENTERO', unidad: 'Reports', width: 16, regla: 'Total de reports en estado VALIDADO_ANALISTA.' },
  { key: 'horas_operadas_totales', label: 'Horas Operadas Totales', bloque: 'E_METRICAS_NEGOCIO', tipo: 'DECIMAL_HORAS', unidad: 'Horas', width: 17, regla: 'Suma de horas_operadas en reports no anulados.' },
  { key: 'horas_facturables_totales', label: 'Horas Facturables Totales', bloque: 'E_METRICAS_NEGOCIO', tipo: 'DECIMAL_HORAS', unidad: 'Horas', width: 17, regla: 'Suma de horas_facturables en reports no anulados.' },
  { key: 'edps_emitidos_count', label: 'Cant. EDPs de Cobro', bloque: 'E_METRICAS_NEGOCIO', tipo: 'ENTERO', unidad: 'EDPs', width: 16, regla: 'Cantidad de EDPs de cobro no anulados del negocio.' },
  { key: 'edps_devoluciones_count', label: 'Cant. EDPs con Devolución', bloque: 'E_METRICAS_NEGOCIO', tipo: 'ENTERO', unidad: 'EDPs', width: 17, regla: 'Cantidad de EDPs que registran devolución/observación contable.' },
  { key: 'facturas_dte_count', label: 'Cant. Facturas DTE', bloque: 'E_METRICAS_NEGOCIO', tipo: 'ENTERO', unidad: 'Facturas', width: 16, regla: 'Cantidad de facturas registradas en tedp_factura_dte.' },
  { key: 'monto_cotizado_neto', label: 'Monto Cotizado Neto (CLP)', bloque: 'E_METRICAS_NEGOCIO', tipo: 'MONEDA_CLP', unidad: 'CLP Neto', width: 20, regla: 'Valor neto comercial estructurado en la cotización/OT.' },
  { key: 'monto_edp_emitido_neto', label: 'Monto EDP Emitido Neto (CLP)', bloque: 'E_METRICAS_NEGOCIO', tipo: 'MONEDA_CLP', unidad: 'CLP Neto', width: 20, regla: 'Suma de monto_neto de EDPs de cobro visados con Firma 1.' },
  { key: 'monto_facturado_dte_neto', label: 'Monto Facturado DTE Neto (CLP)', bloque: 'E_METRICAS_NEGOCIO', tipo: 'MONEDA_CLP', unidad: 'CLP Neto', width: 20, regla: 'Suma de monto_neto en tedp_factura_dte.' },
  { key: 'saldo_edp_pendiente_facturar_neto', label: 'Saldo EDP Pendiente Facturar (CLP)', bloque: 'E_METRICAS_NEGOCIO', tipo: 'MONEDA_CLP', unidad: 'CLP Neto', width: 22, regla: 'Monto neto de EDPs visados pendiente de facturar en DTE.' },
  { key: 'estado_facturacion_negocio', label: 'Estado Facturación del Negocio', bloque: 'E_METRICAS_NEGOCIO', tipo: 'TEXTO', unidad: 'Clasificación', width: 26, regla: 'FACTURADO_TOTAL, FACTURADO_PARCIAL, LISTO_SIN_FACTURAR, BLOQUEADO_ESPERANDO_OC, SIN_EDP_EMITIDO o NO_APLICA.' }
];

const COLS_EDP_FACTURACION = [
  { key: 'id_edp', label: 'ID EDP', bloque: 'A_IDENTIFICACION_EDP', tipo: 'ENTERO', unidad: 'ID', width: 11, regla: 'Clave primaria de tedp_estado_pago.' },
  { key: 'numero_edp', label: 'Folio EDP', bloque: 'A_IDENTIFICACION_EDP', tipo: 'TEXTO', unidad: 'Folio', width: 22, regla: 'Número oficial del Estado de Pago.' },
  { key: 'id_proyecto', label: 'ID Proyecto', bloque: 'A_IDENTIFICACION_EDP', tipo: 'ENTERO', unidad: 'ID', width: 13, regla: 'Clave foránea al negocio en 01_Negocios_O2C.' },
  { key: 'codigo_proyecto', label: 'Código Negocio / OT', bloque: 'A_IDENTIFICACION_EDP', tipo: 'TEXTO', unidad: 'Código', width: 20, regla: 'Código del proyecto asociado.' },
  { key: 'cliente_rut', label: 'RUT Cliente', bloque: 'A_IDENTIFICACION_EDP', tipo: 'TEXTO', unidad: 'RUT', width: 16, regla: 'RUT del cliente mandante.' },
  { key: 'cliente_razon_social', label: 'Cliente Mandante', bloque: 'A_IDENTIFICACION_EDP', tipo: 'TEXTO', unidad: 'Nombre', width: 30, regla: 'Razón social del cliente mandante.' },
  { key: 'ejecutivo_comercial', label: 'Ejecutivo Comercial', bloque: 'A_IDENTIFICACION_EDP', tipo: 'TEXTO', unidad: 'Nombre', width: 24, regla: 'Ejecutivo responsable del negocio.' },
  { key: 'naturaleza_edp', label: 'Naturaleza EDP', bloque: 'A_IDENTIFICACION_EDP', tipo: 'TEXTO', unidad: 'Tipo', width: 16, regla: 'DE_COBRO (facturable).' },
  { key: 'estado_edp', label: 'Estado EDP', bloque: 'A_IDENTIFICACION_EDP', tipo: 'TEXTO', unidad: 'Estado', width: 22, regla: 'BORRADOR, EN_CONTABILIDAD, FACTURACION_PARCIAL, FACTURADO_CONFORME.' },
  { key: 'fecha_corte_inicio', label: 'Fecha Corte Inicio', bloque: 'A_IDENTIFICACION_EDP', tipo: 'FECHA', unidad: 'YYYY-MM-DD', width: 16, regla: 'Inicio del período liquidado en el EDP.' },
  { key: 'fecha_corte_fin', label: 'Fecha Corte Fin', bloque: 'A_IDENTIFICACION_EDP', tipo: 'FECHA', unidad: 'YYYY-MM-DD', width: 16, regla: 'Término del período liquidado en el EDP.' },
  { key: 'requiere_oc_cliente', label: '¿Requiere OC?', bloque: 'B_GOBERNANZA_OC', tipo: 'TEXTO', unidad: 'SI/NO', width: 14, regla: 'Condición comercial de Orden de Compra exigida por mandante.' },
  { key: 'tiene_oc_cargada', label: '¿Tiene OC Cargada?', bloque: 'B_GOBERNANZA_OC', tipo: 'TEXTO', unidad: 'SI/NO', width: 16, regla: 'Indica si la OC ya fue cargada al expediente.' },
  { key: 'numero_oc', label: 'N° Orden de Compra', bloque: 'B_GOBERNANZA_OC', tipo: 'TEXTO', unidad: 'Folio OC', width: 20, regla: 'Número de OC asociado al proyecto.' },
  { key: 'ts_creacion_edp', label: 'TS Creación EDP', bloque: 'C_HITOS_EDP', tipo: 'TIMESTAMP_CL', unidad: 'YYYY-MM-DD HH:mm:ss', width: 21, regla: 'Fecha/hora de creación del borrador/corte EDP.' },
  { key: 'ts_firma1_control_gestion', label: 'TS Firma 1 Control Gestión', bloque: 'C_HITOS_EDP', tipo: 'TIMESTAMP_CL', unidad: 'YYYY-MM-DD HH:mm:ss', width: 21, regla: 'Visación FES Hito 1 que libera el EDP hacia Contabilidad.' },
  { key: 'ts_carga_oc_cliente', label: 'TS Carga OC Cliente', bloque: 'C_HITOS_EDP', tipo: 'TIMESTAMP_CL', unidad: 'YYYY-MM-DD HH:mm:ss', width: 21, regla: 'Fecha/hora de registro de la OC en el sistema.' },
  { key: 'ts_listo_para_facturar', label: 'TS Listo para Facturar', bloque: 'C_HITOS_EDP', tipo: 'TIMESTAMP_CL', unidad: 'YYYY-MM-DD HH:mm:ss', width: 21, regla: 'Hito exacto en que este EDP cumplió Firma 1 + condición OC.' },
  { key: 'ts_firma2_contabilidad', label: 'TS Firma 2 Contabilidad', bloque: 'C_HITOS_EDP', tipo: 'TIMESTAMP_CL', unidad: 'YYYY-MM-DD HH:mm:ss', width: 21, regla: 'Aprobación FES de Contabilidad en Paso 2.' },
  { key: 'ts_devolucion_contabilidad', label: 'TS Devolución Contabilidad', bloque: 'C_HITOS_EDP', tipo: 'TIMESTAMP_CL', unidad: 'YYYY-MM-DD HH:mm:ss', width: 21, regla: 'Fecha/hora de devolución con observaciones si ocurrió.' },
  { key: 'motivo_devolucion', label: 'Motivo Devolución', bloque: 'C_HITOS_EDP', tipo: 'TEXTO', unidad: 'Texto', width: 28, regla: 'Observación registrada al devolver el EDP.' },
  { key: 'ts_primera_factura_dte', label: 'TS 1ra Factura DTE Cargada', bloque: 'C_HITOS_EDP', tipo: 'TIMESTAMP_CL', unidad: 'YYYY-MM-DD HH:mm:ss', width: 21, regla: 'Momento de registro/emisión de la primera factura DTE del EDP.' },
  { key: 'fecha_emision_primera_factura', label: 'Fecha Emisión 1ra Factura', bloque: 'C_HITOS_EDP', tipo: 'FECHA', unidad: 'YYYY-MM-DD', width: 18, regla: 'Fecha tributaria de emisión SII/Laudus de la primera factura.' },
  { key: 'folios_dte', label: 'Folios DTE Emitidos', bloque: 'D_MONTOS_Y_SLA_EDP', tipo: 'TEXTO', unidad: 'Folios', width: 20, regla: 'Lista de folios DTE asociados a este EDP.' },
  { key: 'facturas_dte_count', label: 'Cant. Facturas DTE', bloque: 'D_MONTOS_Y_SLA_EDP', tipo: 'ENTERO', unidad: 'Facturas', width: 16, regla: 'Número de DTEs vinculados al EDP.' },
  { key: 'monto_edp_neto', label: 'Monto EDP Neto (CLP)', bloque: 'D_MONTOS_Y_SLA_EDP', tipo: 'MONEDA_CLP', unidad: 'CLP Neto', width: 19, regla: 'Monto neto liquidado del Estado de Pago.' },
  { key: 'monto_facturado_neto', label: 'Monto Facturado Neto (CLP)', bloque: 'D_MONTOS_Y_SLA_EDP', tipo: 'MONEDA_CLP', unidad: 'CLP Neto', width: 20, regla: 'Suma neta facturada en tedp_factura_dte para este EDP.' },
  { key: 'saldo_pendiente_facturar_neto', label: 'Saldo Pendiente Neto (CLP)', bloque: 'D_MONTOS_Y_SLA_EDP', tipo: 'MONEDA_CLP', unidad: 'CLP Neto', width: 20, regla: 'GREATEST(0, monto_edp_neto - monto_facturado_neto).' },
  { key: 'estado_habilitacion_facturacion', label: 'Estado Habilitación Facturación', bloque: 'D_MONTOS_Y_SLA_EDP', tipo: 'TEXTO', unidad: 'Estado', width: 26, regla: 'FACTURADO_TOTAL, FACTURADO_PARCIAL, LISTO_SIN_FACTURAR, BLOQUEADO_ESPERANDO_OC o BORRADOR_SIN_FIRMA1.' },
  { key: 'dias_creacion_a_firma1', label: 'Días Creación a Firma 1', bloque: 'D_MONTOS_Y_SLA_EDP', tipo: 'DECIMAL_DIAS', unidad: 'Días (2.50)', width: 19, regla: '(ts_firma1_control_gestion - ts_creacion_edp) en días.' },
  { key: 'dias_espera_oc_tras_firma1', label: 'Días Espera OC tras Firma 1', bloque: 'D_MONTOS_Y_SLA_EDP', tipo: 'DECIMAL_DIAS', unidad: 'Días (2.50)', width: 20, regla: 'Si la OC llegó después de Firma 1: (ts_carga_oc_cliente - ts_firma1_control_gestion) en días.' },
  { key: 'dias_respuesta_contabilidad', label: 'Días Respuesta Contabilidad', bloque: 'D_MONTOS_Y_SLA_EDP', tipo: 'DECIMAL_DIAS', unidad: 'Días (2.50)', width: 20, regla: '(MENOR(Firma 2, Devolución, 1er DTE) - ts_listo_para_facturar) en días.' },
  { key: 'dias_listo_a_facturado', label: 'Días Listo a Facturado', bloque: 'D_MONTOS_Y_SLA_EDP', tipo: 'DECIMAL_DIAS', unidad: 'Días (2.50)', width: 19, regla: '(ts_primera_factura_dte - ts_listo_para_facturar) en días.' },
  { key: 'dias_atraso_listo_sin_facturar_hoy', label: 'Días Atraso Listo Sin Facturar Hoy', bloque: 'D_MONTOS_Y_SLA_EDP', tipo: 'DECIMAL_DIAS', unidad: 'Días (2.50)', width: 22, regla: 'Si está listo y aún tiene saldo pendiente > $0: (Ahora - ts_listo_para_facturar) en días.' }
];

const COLS_REPORTS_SLA = [
  { key: 'id_reporte_avance', label: 'ID Report', bloque: 'A_IDENTIFICACION_REPORT', tipo: 'ENTERO', unidad: 'ID', width: 13, regla: 'Clave primaria de tedp_reporte_avance.' },
  { key: 'folio_report', label: 'Folio Canónico Report', bloque: 'A_IDENTIFICACION_REPORT', tipo: 'TEXTO', unidad: 'Folio', width: 24, regla: 'Folio REP-{codigo_proyecto}-D{dia}.' },
  { key: 'folio_fisico', label: 'Folio Físico Talonario', bloque: 'A_IDENTIFICACION_REPORT', tipo: 'TEXTO', unidad: 'Folio', width: 16, regla: 'Folio físico de 7 caracteres si aplica.' },
  { key: 'id_proyecto', label: 'ID Proyecto', bloque: 'A_IDENTIFICACION_REPORT', tipo: 'ENTERO', unidad: 'ID', width: 13, regla: 'Clave foránea al negocio en 01_Negocios_O2C.' },
  { key: 'codigo_proyecto', label: 'Código Negocio / OT', bloque: 'A_IDENTIFICACION_REPORT', tipo: 'TEXTO', unidad: 'Código', width: 20, regla: 'Código de la OT.' },
  { key: 'cliente_razon_social', label: 'Cliente Mandante', bloque: 'A_IDENTIFICACION_REPORT', tipo: 'TEXTO', unidad: 'Nombre', width: 28, regla: 'Razón social del mandante.' },
  { key: 'fecha_reporte', label: 'Fecha Jornada Report', bloque: 'A_IDENTIFICACION_REPORT', tipo: 'FECHA', unidad: 'YYYY-MM-DD', width: 16, regla: 'Fecha operativa del parte diario.' },
  { key: 'dia_correlativo', label: 'Día Correlativo', bloque: 'A_IDENTIFICACION_REPORT', tipo: 'ENTERO', unidad: 'Día', width: 13, regla: 'Número correlativo de jornada en la OT.' },
  { key: 'equipo_patente', label: 'Patente Equipo', bloque: 'B_RECURSOS_Y_HORAS', tipo: 'TEXTO', unidad: 'Patente', width: 15, regla: 'Patente de la grúa/equipo reportado.' },
  { key: 'equipo_modelo', label: 'Modelo Equipo', bloque: 'B_RECURSOS_Y_HORAS', tipo: 'TEXTO', unidad: 'Modelo', width: 24, regla: 'Marca y modelo del equipo.' },
  { key: 'operador_nombre', label: 'Operador', bloque: 'B_RECURSOS_Y_HORAS', tipo: 'TEXTO', unidad: 'Nombre', width: 24, regla: 'Nombre del operador responsable de la jornada.' },
  { key: 'unidad_cobro', label: 'Unidad Cobro', bloque: 'B_RECURSOS_Y_HORAS', tipo: 'TEXTO', unidad: 'Unidad', width: 16, regla: 'Modalidad de cobro del report.' },
  { key: 'estado_reporte', label: 'Estado Report', bloque: 'B_RECURSOS_Y_HORAS', tipo: 'TEXTO', unidad: 'Estado', width: 22, regla: 'VALIDADO_ANALISTA, PENDIENTE_VALIDACION, JORNADA_EN_CURSO, CERRADO_POR_DEFECTO, etc.' },
  { key: 'es_reporte_interno', label: '¿Es Interno?', bloque: 'B_RECURSOS_Y_HORAS', tipo: 'TEXTO', unidad: 'SI/NO', width: 13, regla: 'SI cuando corresponde a servicio interno.' },
  { key: 'horas_operadas', label: 'Horas Operadas', bloque: 'B_RECURSOS_Y_HORAS', tipo: 'DECIMAL_HORAS', unidad: 'Horas', width: 15, regla: 'Horas reales trabajadas en terreno.' },
  { key: 'horas_facturables', label: 'Horas Facturables', bloque: 'B_RECURSOS_Y_HORAS', tipo: 'DECIMAL_HORAS', unidad: 'Horas', width: 15, regla: 'Horas cobrables tras piso contractual o validación.' },
  { key: 'horas_sobretiempo', label: 'Horas Sobretiempo', bloque: 'B_RECURSOS_Y_HORAS', tipo: 'DECIMAL_HORAS', unidad: 'Horas', width: 15, regla: 'Horas extra sobre jornada mínima.' },
  { key: 'horas_standby_cliente', label: 'Horas Standby Cliente', bloque: 'B_RECURSOS_Y_HORAS', tipo: 'DECIMAL_HORAS', unidad: 'Horas', width: 17, regla: 'Horas de espera imputables al cliente.' },
  { key: 'horas_standby_gsp', label: 'Horas Standby GSP', bloque: 'B_RECURSOS_Y_HORAS', tipo: 'DECIMAL_HORAS', unidad: 'Horas', width: 16, regla: 'Horas detenidas imputables a GSP.' },
  { key: 'ts_inicio_servicio', label: 'TS Inicio Servicio Terreno', bloque: 'C_SLA_REVISION_PMO', tipo: 'TIMESTAMP_CL', unidad: 'YYYY-MM-DD HH:mm:ss', width: 21, regla: 'Inicio real de la jornada.' },
  { key: 'ts_cierre_terreno', label: 'TS Cierre / Transmisión Terreno', bloque: 'C_SLA_REVISION_PMO', tipo: 'TIMESTAMP_CL', unidad: 'YYYY-MM-DD HH:mm:ss', width: 22, regla: 'COALESCE(fecha_transmision_termino, fecha_termino_servicio, fecha_registro).' },
  { key: 'ts_validacion_pmo', label: 'TS Validación PMO / Operaciones', bloque: 'C_SLA_REVISION_PMO', tipo: 'TIMESTAMP_CL', unidad: 'YYYY-MM-DD HH:mm:ss', width: 22, regla: 'tedp_reporte_avance.fecha_validacion.' },
  { key: 'dias_revision_report', label: 'Días Demora Revisión Report', bloque: 'C_SLA_REVISION_PMO', tipo: 'DECIMAL_DIAS', unidad: 'Días (2.50)', width: 20, regla: '(ts_validacion_pmo - ts_cierre_terreno) en días corridos.' },
  { key: 'cumple_sla_13hrs_dia_siguiente', label: 'Cumple SLA 13:00 Día Siguiente', bloque: 'C_SLA_REVISION_PMO', tipo: 'TEXTO', unidad: 'Evaluación', width: 24, regla: 'SI (validado antes de las 13:00 del día siguiente a fecha_reporte), NO, PENDIENTE_VENCIDO o PENDIENTE_EN_PLAZO.' }
];

// ============================================================================
// HELPERS PUROS DE FORMATO Y CÁLCULO TEMPORAL (America/Santiago)
// ============================================================================

function parseDateSafe(val) {
  if (!val) return null;
  if (val instanceof Date) return isNaN(val.getTime()) ? null : val;
  const s = String(val).trim();
  if (!s) return null;
  const normalized = /^\d{4}-\d{2}-\d{2}$/.test(s) ? `${s}T12:00:00-03:00` : s;
  const d = new Date(normalized);
  return isNaN(d.getTime()) ? null : d;
}

function fmtTimestampChile(val) {
  const d = parseDateSafe(val);
  if (!d) return null;
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Santiago',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  }).formatToParts(d);
  const map = {};
  for (const p of parts) map[p.type] = p.value;
  const hh = map.hour === '24' ? '00' : map.hour;
  return `${map.year}-${map.month}-${map.day} ${hh}:${map.minute}:${map.second}`;
}

function fmtFechaChile(val) {
  if (!val) return null;
  const s = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const ts = fmtTimestampChile(val);
  return ts ? ts.slice(0, 10) : null;
}

function diffDiasCorridos(tsIni, tsFin) {
  const d1 = parseDateSafe(tsIni);
  const d2 = parseDateSafe(tsFin);
  if (!d1 || !d2) return null;
  const diffMs = d2.getTime() - d1.getTime();
  if (diffMs < 0) return 0;
  return Number((diffMs / 86400000).toFixed(2));
}

function minDate(...vals) {
  let best = null;
  for (const v of vals) {
    const d = parseDateSafe(v);
    if (d && (!best || d.getTime() < best.getTime())) best = d;
  }
  return best;
}

function maxDate(...vals) {
  let best = null;
  for (const v of vals) {
    const d = parseDateSafe(v);
    if (d && (!best || d.getTime() > best.getTime())) best = d;
  }
  return best;
}

function calcularMontoCotizadoProyecto(p) {
  const jf = p.json_field || {};
  const crm = jf.crm_v1 || {};
  const ej = jf.ejecucion_v1 || {};
  const lineas = (Array.isArray(crm.lineas_operativas_vigentes) && crm.lineas_operativas_vigentes.length > 0)
    ? crm.lineas_operativas_vigentes
    : (crm.lineas_servicio || ej.snapshot_comercial?.lines || []);
  let sum = 0;
  if (Array.isArray(lineas) && lineas.length > 0) {
    for (const l of lineas) sum += Number(calcularSubtotalLinea(l) || 0);
  }
  if (sum <= 0) sum = Number(crm.totales?.neto || crm.monto_neto || 0);
  return Math.round(sum);
}

// ============================================================================
// SELLADO TRANSACCIONAL E IDEMPOTENTE DE HITOS EN tpry_hito_proceso
// ============================================================================

function mapearHitoPorTransicionEstado(estadoAnterior, estadoNuevo) {
  const prev = Number(estadoAnterior || 0);
  const next = Number(estadoNuevo || 0);
  if (!next || prev === next) return null;
  if (next === 2 && prev >= 3 && prev < 90) return 'REVERSO_A_COTIZACION_E2';
  if (next === 3) return 'HANDOFF_OPERACIONES_E3';
  if (next === 4) return 'VALIDACION_OPERACIONES_APROBADA_E4';
  if (next === 5) return 'ASIGNACION_CONFIRMADA_E5';
  if (next === 6) return 'DESPLAZAMIENTO_E6';
  if (next === 7) return 'EN_FAENA_E7';
  if (next === 8) return 'COMPLETADO_E8';
  if (next === 99) return 'CERRADA_NO_GANADA_E99';
  return null;
}

async function registrarHitoProceso(dbConn, {
  id_proyecto,
  codigo_hito,
  estado_anterior = null,
  estado_nuevo = null,
  id_user = null,
  origen = 'SISTEMA',
  metadatos = {},
  soloSiNoExiste = false
} = {}) {
  const pid = Number(id_proyecto);
  if (!pid || !codigo_hito) return null;
  const conn = dbConn || pool;
  try {
    if (soloSiNoExiste) {
      const ex = await conn.query(
        'SELECT id_hito FROM tpry_hito_proceso WHERE id_proyecto = $1 AND codigo_hito = $2 LIMIT 1',
        [pid, String(codigo_hito)]
      );
      if (ex.rows.length > 0) return ex.rows[0].id_hito;
    }
    const { rows } = await conn.query(
      `INSERT INTO tpry_hito_proceso (
         id_proyecto, codigo_hito, estado_anterior, estado_nuevo, id_user, origen, metadatos, fecha_hito
       ) VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, NOW())
       RETURNING id_hito`,
      [
        pid,
        String(codigo_hito).slice(0, 50),
        estado_anterior !== null && estado_anterior !== undefined ? Number(estado_anterior) : null,
        estado_nuevo !== null && estado_nuevo !== undefined ? Number(estado_nuevo) : null,
        id_user !== null && id_user !== undefined ? Number(id_user) : null,
        origen === 'BACKFILL' ? 'BACKFILL' : 'SISTEMA',
        JSON.stringify(metadatos || {})
      ]
    );
    return rows[0]?.id_hito || null;
  } catch (err) {
    console.warn(`[BI-HITO] Aviso registrando hito ${codigo_hito} en proyecto #${pid}:`, err.message);
    return null;
  }
}

// ============================================================================
// MOTOR GENERADOR DEL WORKBOOK EXCEL BI (4 HOJAS CONGELADAS v1.0)
// ============================================================================

async function generarWorkbookDataWarehouseBI({
  id_empresa = null,
  incluir_internos = false,
  alcance = 'historico',
  desde = null,
  hasta = null
} = {}) {
  const ahora = new Date();
  const idEmpresaParam = (id_empresa && id_empresa !== 'TODAS' && !Number.isNaN(Number(id_empresa)))
    ? Number(id_empresa)
    : null;
  const aplicarFiltroPeriodo = alcance === 'periodo' && /^\d{4}-\d{2}-\d{2}$/.test(String(desde || '')) && /^\d{4}-\d{2}-\d{2}$/.test(String(hasta || ''));

  const [
    proysRes,
    empRes,
    usersRes,
    hitosRes,
    relEqRes,
    relPerRes,
    viajesRes,
    repsRes,
    itsRes,
    edpsRes,
    dtesRes
  ] = await Promise.all([
    pool.query(`
      SELECT p.id_proyecto, p.codi_proyecto, p.nombre_proyecto, p.id_empresa, p.id_empresa_cliente,
             p.id_proyecto_estado, p.id_usuario_creacion, p.id_usuario_modificacion,
             p.es_interno, p.fecha_creacion, p.fecha_modificacion, p.fecha_plan_ini, p.fecha_plan_fin,
             p.json_field
      FROM tpry_proyecto p
      WHERE ($1::int IS NULL OR p.id_empresa = $1)
      ORDER BY p.id_proyecto DESC
    `, [idEmpresaParam]),
    pool.query(`
      SELECT id_empresa, rut_empresa, COALESCE(razon_social, name_empresa) AS razon_social, name_empresa
      FROM tpar_empresas
    `),
    pool.query(`
      SELECT id_user, trim(coalesce(name_frst,'') || ' ' || coalesce(apellido_pat,'')) AS nombre, email
      FROM tsec_users
    `),
    pool.query(`
      SELECT id_proyecto, codigo_hito, origen, fecha_hito
      FROM tpry_hito_proceso
      ORDER BY fecha_hito ASC, id_hito ASC
    `).catch(() => ({ rows: [] })),
    pool.query(`
      SELECT id_proyecto, id_equipo, estado_real, activo, fecha_creacion
      FROM tpry_rel_equipo
      WHERE COALESCE(estado_real, 'PROGRAMADO') <> 'CANCELADO'
    `),
    pool.query(`
      SELECT id_proyecto, id_user, rol_asignado, estado_real, activo, fecha_creacion
      FROM tpry_rel_persona
      WHERE COALESCE(estado_real, 'PROGRAMADO') <> 'CANCELADO'
    `),
    pool.query(`
      SELECT id_proyecto,
             MIN(COALESCE(fecha_salida_patio, fecha_llegada_faena)) AS min_inicio_viaje,
             MAX(COALESCE(fecha_llegada_patio, fecha_salida_faena)) AS max_fin_viaje
      FROM tequ_log_desplazamiento
      GROUP BY id_proyecto
    `).catch(() => ({ rows: [] })),
    pool.query(`
      SELECT r.id_reporte_avance, r.id_proyecto, r.id_equipo, r.id_user_operador,
             r.dia_correlativo, to_char(r.fecha_reporte::date, 'YYYY-MM-DD') AS fecha_reporte_str,
             r.unidad_cobro, r.estado_reporte, COALESCE(r.es_reporte_interno, false) AS es_reporte_interno,
             NULL::varchar AS folio_fisico,
             COALESCE(r.horas_operadas, 0)::numeric AS horas_operadas,
             COALESCE(r.horas_facturables, 0)::numeric AS horas_facturables,
             COALESCE(r.horas_sobretiempo, 0)::numeric AS horas_sobretiempo,
             COALESCE(r.horas_standby_cliente, 0)::numeric AS horas_standby_cliente,
             COALESCE(r.horas_standby_gsp, 0)::numeric AS horas_standby_gsp,
             r.fecha_inicio_servicio, r.fecha_termino_servicio,
             r.fecha_transmision_termino, r.fecha_registro, r.fecha_validacion,
             e.patente AS equipo_patente,
             TRIM(COALESCE(e.marca, '') || ' ' || COALESCE(e.modelo, '')) AS equipo_modelo
      FROM tedp_reporte_avance r
      LEFT JOIN tequ_equipo e ON e.id_equipo = r.id_equipo
      WHERE COALESCE(r.estado_reporte, '') <> 'ANULADO'
      ORDER BY r.fecha_reporte DESC, r.id_reporte_avance DESC
    `),
    pool.query(`
      SELECT DISTINCT ON (id_proyecto)
             id_its, id_proyecto, folio_its, estado_its,
             fecha_creacion, fecha_elaborado, fecha_aprobado, fecha_recibido
      FROM tits_informe_termino
      WHERE COALESCE(estado_its, '') <> 'ANULADO'
      ORDER BY id_proyecto, version DESC, id_its DESC
    `).catch(() => ({ rows: [] })),
    pool.query(`
      SELECT e.id_edp, e.id_proyecto, e.numero_edp,
             COALESCE(e.naturaleza_edp, 'DE_COBRO') AS naturaleza_edp,
             e.estado_edp,
             to_char(e.fecha_corte_inicio::date, 'YYYY-MM-DD') AS fecha_corte_inicio,
             to_char(e.fecha_corte_fin::date, 'YYYY-MM-DD') AS fecha_corte_fin,
             COALESCE(e.monto_neto, 0)::numeric AS monto_neto,
             e.fecha_registro, e.fecha_firma_1, e.fecha_firma_2,
             e.fecha_devolucion, e.motivo_devolucion
      FROM tedp_estado_pago e
      WHERE COALESCE(e.estado_edp, '') <> 'ANULADO'
        AND COALESCE(e.naturaleza_edp, 'DE_COBRO') = 'DE_COBRO'
      ORDER BY e.id_proyecto DESC, e.id_edp ASC
    `),
    pool.query(`
      SELECT d.id_factura_dte, d.id_edp, d.id_proyecto, d.folio_dte,
             to_char(d.fecha_emision::date, 'YYYY-MM-DD') AS fecha_emision_str,
             COALESCE(d.monto_neto, 0)::numeric AS monto_neto,
             d.created_at
      FROM tedp_factura_dte d
      ORDER BY d.created_at ASC, d.id_factura_dte ASC
    `)
  ]);

  const empMap = new Map(empRes.rows.map((e) => [Number(e.id_empresa), e]));
  const usersMap = new Map(usersRes.rows.map((u) => [Number(u.id_user), u]));
  const viajesMap = new Map(viajesRes.rows.map((v) => [Number(v.id_proyecto), v]));
  const itsMap = new Map(itsRes.rows.map((i) => [Number(i.id_proyecto), i]));

  const hitosByProj = new Map();
  for (const h of hitosRes.rows) {
    const pid = Number(h.id_proyecto);
    if (!hitosByProj.has(pid)) hitosByProj.set(pid, []);
    hitosByProj.get(pid).push(h);
  }

  const relEqByProj = new Map();
  for (const r of relEqRes.rows) {
    const pid = Number(r.id_proyecto);
    if (!relEqByProj.has(pid)) relEqByProj.set(pid, []);
    relEqByProj.get(pid).push(r);
  }

  const relPerByProj = new Map();
  for (const r of relPerRes.rows) {
    const pid = Number(r.id_proyecto);
    if (!relPerByProj.has(pid)) relPerByProj.set(pid, []);
    relPerByProj.get(pid).push(r);
  }

  const repsByProj = new Map();
  for (const r of repsRes.rows) {
    const pid = Number(r.id_proyecto);
    if (!repsByProj.has(pid)) repsByProj.set(pid, []);
    repsByProj.get(pid).push(r);
  }

  const edpsByProj = new Map();
  for (const e of edpsRes.rows) {
    const pid = Number(e.id_proyecto);
    if (!edpsByProj.has(pid)) edpsByProj.set(pid, []);
    edpsByProj.get(pid).push(e);
  }

  const dtesByEdp = new Map();
  const dtesByProj = new Map();
  for (const d of dtesRes.rows) {
    const eid = Number(d.id_edp);
    const pid = Number(d.id_proyecto);
    if (eid) {
      if (!dtesByEdp.has(eid)) dtesByEdp.set(eid, []);
      dtesByEdp.get(eid).push(d);
    }
    if (pid) {
      if (!dtesByProj.has(pid)) dtesByProj.set(pid, []);
      dtesByProj.get(pid).push(d);
    }
  }

  const rowsNegocios = [];
  const rowsEdp = [];
  const rowsReports = [];
  const proyectosIncluidos = new Set();
  const proyMetaMap = new Map();

  for (const p of proysRes.rows) {
    const pid = Number(p.id_proyecto);
    const codi = String(p.codi_proyecto || `PRY-${pid}`);
    const esInterno = Boolean(p.es_interno) || codi.toUpperCase().startsWith('INT-');
    if (!incluir_internos && esInterno) continue;

    const fechaCreacionStr = fmtFechaChile(p.fecha_creacion);
    if (aplicarFiltroPeriodo && fechaCreacionStr && (fechaCreacionStr < desde || fechaCreacionStr > hasta)) {
      continue;
    }

    const jf = p.json_field || {};
    const crm = jf.crm_v1 || {};
    const ej = jf.ejecucion_v1 || {};
    const empEmisora = empMap.get(Number(p.id_empresa)) || null;
    const empCliente = empMap.get(Number(p.id_empresa_cliente)) || null;

    const clienteRut = String(empCliente?.rut_empresa || crm.rut_cliente || crm.cliente_rut || '').trim() || null;
    const clienteNombre = String(
      empCliente?.razon_social || crm.razon_social || crm.cliente_nombre || p.nombre_proyecto || 'Sin Cliente'
    ).trim();

    const idVend = Number(crm.id_vendedor || crm.vendedor_id || 0);
    const vendObj = idVend ? usersMap.get(idVend) : null;
    const creadorObj = p.id_usuario_creacion ? usersMap.get(Number(p.id_usuario_creacion)) : null;
    const ejecutivoNombre = String(
      vendObj?.nombre || crm.vendedor_nombre || crm.ejecutivo_comercial || creadorObj?.nombre || 'Sin Asignar'
    ).replace(/\s+/g, ' ').trim();

    const lineas = (Array.isArray(crm.lineas_operativas_vigentes) && crm.lineas_operativas_vigentes.length > 0)
      ? crm.lineas_operativas_vigentes
      : (Array.isArray(crm.lineas_servicio) ? crm.lineas_servicio : (ej.snapshot_comercial?.lines || []));
    const lineaPrincipal = Array.isArray(lineas) && lineas.length > 0 ? lineas[0] : null;
    const categoriaPrincipal = String(lineaPrincipal?.tipo || lineaPrincipal?.categoria || crm.tipo_servicio || 'SIN_CLASIFICAR').trim();
    const modalidadPrincipal = String(lineaPrincipal?.unidad || lineaPrincipal?.tipo_unidad || 'POR_DEFINIR').trim();

    const st = Number(p.id_proyecto_estado || 1);
    const motivoDesestimacion = String(
      crm.razon_no_asignada || crm.motivo_desestimacion || jf.motivo_desestimacion || ''
    ).trim() || null;
    const esPerdida = st >= 99 || (st === 6 && Boolean(motivoDesestimacion));
    const resultadoComercial = esPerdida ? 'PERDIDA' : (st >= 3 ? 'GANADA' : 'EN_PREVENTA');

    let etapaMacroBpm = '1_PREVENTA';
    if (esPerdida) etapaMacroBpm = '99_NO_GANADA';
    else if (st >= 3 && st <= 5) etapaMacroBpm = '2_HABILITACION_OT';
    else if (st >= 6 && st <= 7) etapaMacroBpm = '3_EJECUCION_TERRENO';
    else if (st >= 8) etapaMacroBpm = '4_CIERRE_Y_FACTURACION';

    // Cotizaciones históricas y timestamps de envío
    const cotsHist = Array.isArray(crm.cotizaciones_historicas) ? crm.cotizaciones_historicas : [];
    const fechasEnvio = [];
    for (const c of cotsHist) {
      if (!c) continue;
      const evs = Array.isArray(c.eventos_envio) ? c.eventos_envio : (c.evento_envio ? [c.evento_envio] : []);
      for (const ev of evs) {
        const d = parseDateSafe(ev?.fecha_envio);
        if (d) fechasEnvio.push(d);
      }
    }

    // Hitos en tpry_hito_proceso
    const hitosP = hitosByProj.get(pid) || [];
    const firstHitoDate = (code) => {
      const found = hitosP.find((x) => x.codigo_hito === code);
      return found ? parseDateSafe(found.fecha_hito) : null;
    };
    const lastHitoDate = (code) => {
      for (let i = hitosP.length - 1; i >= 0; i--) {
        if (hitosP[i].codigo_hito === code) return parseDateSafe(hitosP[i].fecha_hito);
      }
      return null;
    };

    const origenesSet = new Set(hitosP.map((x) => x.origen));
    let origenTraza = 'BACKFILL';
    if (origenesSet.has('SISTEMA') && origenesSet.has('BACKFILL')) origenTraza = 'MIXTO';
    else if (origenesSet.has('SISTEMA')) origenTraza = 'SISTEMA';

    const dCreacion = firstHitoDate('OPORTUNIDAD_CREADA') || parseDateSafe(p.fecha_creacion);
    const dPrimerEnvio = minDate(...fechasEnvio, firstHitoDate('COTIZACION_ENVIADA'));
    const dUltimoEnvio = maxDate(...fechasEnvio, lastHitoDate('COTIZACION_ENVIADA'));
    const tuvoCotEnviada = Boolean(dPrimerEnvio || st >= 3);

    // Recursos asignados
    const eqsP = relEqByProj.get(pid) || [];
    const persP = relPerByProj.get(pid) || [];
    const eqsActivos = eqsP.filter((x) => x.activo !== false && x.estado_real !== 'REEMPLAZADO');
    const persActivos = persP.filter((x) => x.activo !== false && x.estado_real !== 'REEMPLAZADO');

    const dPrimerRecurso = minDate(
      firstHitoDate('PRIMER_RECURSO_ASIGNADO'),
      ...eqsP.map((x) => x.fecha_creacion),
      ...persP.map((x) => x.fecha_creacion)
    );

    const dHandoffOp = st >= 3 && !esPerdida
      ? (firstHitoDate('HANDOFF_OPERACIONES_E3') || dPrimerRecurso || dUltimoEnvio || dCreacion)
      : firstHitoDate('HANDOFF_OPERACIONES_E3');

    const dAprobValOp = st >= 4 && !esPerdida
      ? (firstHitoDate('VALIDACION_OPERACIONES_APROBADA_E4') || dPrimerRecurso || dHandoffOp)
      : firstHitoDate('VALIDACION_OPERACIONES_APROBADA_E4');

    const dAsignacionConfirmada = st >= 5 && !esPerdida
      ? (firstHitoDate('ASIGNACION_CONFIRMADA_E5') || maxDate(...eqsActivos.map((x) => x.fecha_creacion), ...persActivos.map((x) => x.fecha_creacion)) || dPrimerRecurso)
      : firstHitoDate('ASIGNACION_CONFIRMADA_E5');

    const dCierreNoGanada = esPerdida
      ? (lastHitoDate('CERRADA_NO_GANADA_E99') || parseDateSafe(p.fecha_modificacion) || dCreacion)
      : null;

    // Terreno, viajes y reports
    const repsP = (repsByProj.get(pid) || []).filter((r) => incluir_internos || !r.es_reporte_interno);
    const repsOperativos = repsP.filter((r) => r.estado_reporte !== 'JORNADA_EN_CURSO');
    const repsValidados = repsOperativos.filter((r) => r.estado_reporte === 'VALIDADO_ANALISTA');
    const viajeInfo = viajesMap.get(pid) || null;

    const dInicioFaena = minDate(
      viajeInfo?.min_inicio_viaje,
      ...repsP.map((r) => r.fecha_inicio_servicio || r.fecha_reporte_str)
    );
    const dTerminoFaena = maxDate(
      viajeInfo?.max_fin_viaje,
      ...repsOperativos.map((r) => r.fecha_termino_servicio || r.fecha_transmision_termino || r.fecha_reporte_str)
    );

    let sumaDiasRevReport = 0;
    let countDiasRevReport = 0;
    let horasOpTot = 0;
    let horasFactTot = 0;

    for (const r of repsOperativos) {
      horasOpTot += Number(r.horas_operadas || 0);
      horasFactTot += Number(r.horas_facturables || 0);
      const tsCierreRep = r.fecha_transmision_termino || r.fecha_termino_servicio || r.fecha_registro;
      if (r.fecha_validacion && tsCierreRep) {
        const dRev = diffDiasCorridos(tsCierreRep, r.fecha_validacion);
        if (dRev !== null) {
          sumaDiasRevReport += dRev;
          countDiasRevReport += 1;
        }
      }
    }
    const diasPromRevisionReports = countDiasRevReport > 0
      ? Number((sumaDiasRevReport / countDiasRevReport).toFixed(2))
      : null;

    // ITS
    const its = itsMap.get(pid) || null;
    const dItsAprob = parseDateSafe(its?.fecha_aprobado || its?.fecha_elaborado || null);

    // Gobernanza OC
    const ordenesCompra = Array.isArray(jf.ordenes_compra)
      ? jf.ordenes_compra
      : (Array.isArray(crm.ordenes_compra) ? crm.ordenes_compra : []);
    const ocV1 = jf.oc_v1 || ordenesCompra[0] || null;
    const asumidoSinOc = Boolean(ocV1?.asumido_sin_oc);
    const requiereOc = Boolean((crm.requiere_oc_hes ?? jf.datos_generales?.requiere_oc_hes ?? false) && !asumidoSinOc);
    const tieneOc = ordenesCompra.length > 0 || Boolean(ocV1?.numero_oc);
    const numeroOcPrincipal = String(ocV1?.numero_oc || ordenesCompra[0]?.numero_oc || '').trim() || null;

    const dCargaOc = minDate(
      firstHitoDate('OC_CLIENTE_CARGADA'),
      ocV1?.fecha_registro,
      ...ordenesCompra.map((o) => o?.fecha_registro)
    );

    // EDPs y Facturas DTE del proyecto
    const edpsP = edpsByProj.get(pid) || [];
    const dtesP = dtesByProj.get(pid) || [];

    const edpsVisados = edpsP.filter((e) => Boolean(e.fecha_firma_1) || ['EN_CONTABILIDAD', 'FACTURACION_PARCIAL', 'FACTURADO_CONFORME', 'FACTURADO'].includes(String(e.estado_edp || '')));
    const dPrimerEdpFirma1 = minDate(...edpsVisados.map((e) => e.fecha_firma_1 || e.fecha_registro));
    const dPrimeraFacturaDte = minDate(...dtesP.map((d) => d.created_at || d.fecha_emision_str));

    // Calcular ts_listo_para_facturar a nivel negocio (primer EDP habilitado)
    let dListoFacturarNegocio = null;
    if (dPrimerEdpFirma1) {
      if (!requiereOc) {
        dListoFacturarNegocio = dPrimerEdpFirma1;
      } else if (tieneOc) {
        dListoFacturarNegocio = dCargaOc ? maxDate(dPrimerEdpFirma1, dCargaOc) : dPrimerEdpFirma1;
      }
    }

    const dPrimeraRespuestaConta = minDate(
      ...edpsP.map((e) => e.fecha_firma_2),
      ...edpsP.map((e) => e.fecha_devolucion),
      dPrimeraFacturaDte
    );

    const montoCotizadoNeto = calcularMontoCotizadoProyecto(p);
    const montoEdpEmitidoNeto = Math.round(edpsVisados.reduce((acc, e) => acc + Number(e.monto_neto || 0), 0));
    const montoFacturadoDteNeto = Math.round(dtesP.reduce((acc, d) => acc + Number(d.monto_neto || 0), 0));
    const saldoEdpPendienteNeto = Math.max(0, montoEdpEmitidoNeto - montoFacturadoDteNeto);
    const edpsDevolucionesCount = edpsP.filter((e) => Boolean(e.fecha_devolucion)).length;

    let estadoFacturacionNegocio = 'NO_APLICA';
    if (!esPerdida && st >= 3) {
      if (edpsVisados.length === 0 && montoFacturadoDteNeto === 0) {
        estadoFacturacionNegocio = 'SIN_EDP_EMITIDO';
      } else if (montoFacturadoDteNeto > 0 && saldoEdpPendienteNeto <= 0) {
        estadoFacturacionNegocio = 'FACTURADO_TOTAL';
      } else if (requiereOc && !tieneOc) {
        estadoFacturacionNegocio = 'BLOQUEADO_ESPERANDO_OC';
      } else if (montoFacturadoDteNeto > 0 && saldoEdpPendienteNeto > 0) {
        estadoFacturacionNegocio = 'FACTURADO_PARCIAL';
      } else {
        estadoFacturacionNegocio = 'LISTO_SIN_FACTURAR';
      }
    }

    const dDecisionComercialFin = esPerdida ? dCierreNoGanada : (st >= 3 ? dHandoffOp : null);
    const diasAtrasoListoHoy = (dListoFacturarNegocio && saldoEdpPendienteNeto > 0)
      ? diffDiasCorridos(dListoFacturarNegocio, ahora)
      : null;

    proyectosIncluidos.add(pid);
    proyMetaMap.set(pid, {
      codi,
      clienteRut,
      clienteNombre,
      ejecutivoNombre,
      requiereOc,
      tieneOc,
      numeroOcPrincipal,
      dCargaOc
    });

    rowsNegocios.push({
      id_proyecto: pid,
      codigo_proyecto: codi,
      id_empresa_emisora: p.id_empresa !== null && p.id_empresa !== undefined ? Number(p.id_empresa) : null,
      empresa_emisora_nombre: empEmisora?.razon_social || 'Grúas San Pablo',
      es_servicio_interno: esInterno ? 'SI' : 'NO',
      fecha_creacion: fechaCreacionStr,
      anio_creacion: fechaCreacionStr ? Number(fechaCreacionStr.slice(0, 4)) : null,
      anio_mes_creacion: fechaCreacionStr ? fechaCreacionStr.slice(0, 7) : null,
      cliente_rut: clienteRut,
      cliente_razon_social: clienteNombre,
      obra_nombre: String(crm.obra_nombre || crm.siteVisit?.obra_nombre || p.nombre_proyecto || '').trim() || null,
      obra_ciudad: String(crm.obra_ciudad || crm.siteVisit?.obra_ciudad || '').trim() || null,
      regimen_operacional: String(crm.regimen_operacional || ej.regimen_operacional || 'POR_DEFINIR').toUpperCase(),
      ejecutivo_comercial: ejecutivoNombre,
      categoria_servicio_principal: categoriaPrincipal,
      modalidad_cobro_principal: modalidadPrincipal,

      id_estado_actual: st,
      estado_actual_nombre: ESTADOS_NOMBRES[st] || `Estado ${st}`,
      etapa_macro_bpm: etapaMacroBpm,
      tuvo_cotizacion_enviada: tuvoCotEnviada ? 'SI' : 'NO',
      versiones_cotizacion_count: cotsHist.length,
      resultado_comercial: resultadoComercial,
      motivo_no_ganada: esPerdida ? motivoDesestimacion : null,
      requiere_oc_cliente: requiereOc ? 'SI' : 'NO',
      tiene_oc_cargada: tieneOc ? 'SI' : 'NO',

      ts_creacion_oportunidad: fmtTimestampChile(dCreacion),
      ts_primer_envio_cotizacion: fmtTimestampChile(dPrimerEnvio),
      ts_ultimo_envio_cotizacion: fmtTimestampChile(dUltimoEnvio),
      ts_cierre_no_ganada: fmtTimestampChile(dCierreNoGanada),
      ts_handoff_consola_operaciones: fmtTimestampChile(dHandoffOp),
      ts_aprobacion_validacion_operaciones: fmtTimestampChile(dAprobValOp),
      ts_primer_recurso_asignado: fmtTimestampChile(dPrimerRecurso),
      ts_asignacion_ot_confirmada: fmtTimestampChile(dAsignacionConfirmada),
      ts_inicio_faena_real: fmtTimestampChile(dInicioFaena),
      ts_termino_faena_real: fmtTimestampChile(dTerminoFaena),
      ts_its_aprobado_operaciones: fmtTimestampChile(dItsAprob),
      ts_primer_edp_firma1_control_gestion: fmtTimestampChile(dPrimerEdpFirma1),
      ts_carga_oc_cliente: fmtTimestampChile(dCargaOc),
      ts_listo_para_facturar: fmtTimestampChile(dListoFacturarNegocio),
      ts_primera_respuesta_contabilidad: fmtTimestampChile(dPrimeraRespuestaConta),
      ts_primera_factura_dte: fmtTimestampChile(dPrimeraFacturaDte),
      origen_traza_hitos: origenTraza,

      dias_creacion_a_envio_cotizacion: diffDiasCorridos(dCreacion, dPrimerEnvio),
      dias_decision_cliente_cotizacion: diffDiasCorridos(dPrimerEnvio || dCreacion, dDecisionComercialFin),
      dias_operaciones_validar_requerimiento: diffDiasCorridos(dHandoffOp, dAprobValOp),
      dias_operaciones_asignar_primer_recurso: diffDiasCorridos(dHandoffOp, dPrimerRecurso),
      dias_operaciones_confirmar_asignacion_total: diffDiasCorridos(dHandoffOp, dAsignacionConfirmada),
      dias_duracion_faena_real: diffDiasCorridos(dInicioFaena, dTerminoFaena),
      dias_promedio_revision_reports: diasPromRevisionReports,
      dias_termino_faena_a_edp: diffDiasCorridos(dTerminoFaena, dPrimerEdpFirma1),
      dias_respuesta_contabilidad: diffDiasCorridos(dListoFacturarNegocio, dPrimeraRespuestaConta),
      dias_listo_a_facturado: diffDiasCorridos(dListoFacturarNegocio, dPrimeraFacturaDte),
      dias_atraso_listo_sin_facturar_hoy: diasAtrasoListoHoy,
      dias_ciclo_total_o2c: diffDiasCorridos(dCreacion, dPrimeraFacturaDte),

      equipos_asignados_count: eqsActivos.length,
      personas_asignadas_count: persActivos.length,
      reports_totales_count: repsOperativos.length,
      reports_validados_count: repsValidados.length,
      horas_operadas_totales: Number(horasOpTot.toFixed(2)),
      horas_facturables_totales: Number(horasFactTot.toFixed(2)),
      edps_emitidos_count: edpsVisados.length,
      edps_devoluciones_count: edpsDevolucionesCount,
      facturas_dte_count: dtesP.length,
      monto_cotizado_neto: montoCotizadoNeto,
      monto_edp_emitido_neto: montoEdpEmitidoNeto,
      monto_facturado_dte_neto: montoFacturadoDteNeto,
      saldo_edp_pendiente_facturar_neto: saldoEdpPendienteNeto,
      estado_facturacion_negocio: estadoFacturacionNegocio
    });
  }

  // Poblar Hoja 02_EDP_Facturacion
  for (const e of edpsRes.rows) {
    const pid = Number(e.id_proyecto);
    if (!proyectosIncluidos.has(pid)) continue;
    const meta = proyMetaMap.get(pid);
    const eid = Number(e.id_edp);
    const dtesEdp = dtesByEdp.get(eid) || [];

    const dCreacionEdp = parseDateSafe(e.fecha_registro);
    const dFirma1 = parseDateSafe(e.fecha_firma_1);
    const dFirma2 = parseDateSafe(e.fecha_firma_2);
    const dDevolucion = parseDateSafe(e.fecha_devolucion);
    const dPrimerDte = minDate(...dtesEdp.map((d) => d.created_at || d.fecha_emision_str));
    const fechaEmisionPrimeraFact = dtesEdp.length > 0 ? dtesEdp[0].fecha_emision_str : null;

    let dListoEdp = null;
    if (dFirma1) {
      if (!meta.requiereOc) {
        dListoEdp = dFirma1;
      } else if (meta.tieneOc) {
        dListoEdp = meta.dCargaOc ? maxDate(dFirma1, meta.dCargaOc) : dFirma1;
      }
    }

    const dRespContaEdp = minDate(dFirma2, dDevolucion, dPrimerDte);
    const montoEdp = Math.round(Number(e.monto_neto || 0));
    const montoFactEdp = Math.round(dtesEdp.reduce((acc, d) => acc + Number(d.monto_neto || 0), 0));
    const saldoEdp = Math.max(0, montoEdp - montoFactEdp);

    let estadoHab = 'BORRADOR_SIN_FIRMA1';
    if (dFirma1) {
      if (montoFactEdp > 0 && saldoEdp <= 0) estadoHab = 'FACTURADO_TOTAL';
      else if (meta.requiereOc && !meta.tieneOc) estadoHab = 'BLOQUEADO_ESPERANDO_OC';
      else if (montoFactEdp > 0 && saldoEdp > 0) estadoHab = 'FACTURADO_PARCIAL';
      else estadoHab = 'LISTO_SIN_FACTURAR';
    }

    const diasEsperaOcTrasFirma1 = (meta.requiereOc && dFirma1 && meta.dCargaOc && meta.dCargaOc.getTime() > dFirma1.getTime())
      ? diffDiasCorridos(dFirma1, meta.dCargaOc)
      : null;

    rowsEdp.push({
      id_edp: eid,
      numero_edp: e.numero_edp || `EDP-${eid}`,
      id_proyecto: pid,
      codigo_proyecto: meta.codi,
      cliente_rut: meta.clienteRut,
      cliente_razon_social: meta.clienteNombre,
      ejecutivo_comercial: meta.ejecutivoNombre,
      naturaleza_edp: e.naturaleza_edp || 'DE_COBRO',
      estado_edp: e.estado_edp || 'BORRADOR',
      fecha_corte_inicio: e.fecha_corte_inicio || null,
      fecha_corte_fin: e.fecha_corte_fin || null,
      requiere_oc_cliente: meta.requiereOc ? 'SI' : 'NO',
      tiene_oc_cargada: meta.tieneOc ? 'SI' : 'NO',
      numero_oc: meta.numeroOcPrincipal,
      ts_creacion_edp: fmtTimestampChile(dCreacionEdp),
      ts_firma1_control_gestion: fmtTimestampChile(dFirma1),
      ts_carga_oc_cliente: fmtTimestampChile(meta.dCargaOc),
      ts_listo_para_facturar: fmtTimestampChile(dListoEdp),
      ts_firma2_contabilidad: fmtTimestampChile(dFirma2),
      ts_devolucion_contabilidad: fmtTimestampChile(dDevolucion),
      motivo_devolucion: e.motivo_devolucion || null,
      ts_primera_factura_dte: fmtTimestampChile(dPrimerDte),
      fecha_emision_primera_factura: fechaEmisionPrimeraFact,
      folios_dte: dtesEdp.map((d) => d.folio_dte).filter(Boolean).join(', ') || null,
      facturas_dte_count: dtesEdp.length,
      monto_edp_neto: montoEdp,
      monto_facturado_neto: montoFactEdp,
      saldo_pendiente_facturar_neto: saldoEdp,
      estado_habilitacion_facturacion: estadoHab,
      dias_creacion_a_firma1: diffDiasCorridos(dCreacionEdp, dFirma1),
      dias_espera_oc_tras_firma1: diasEsperaOcTrasFirma1,
      dias_respuesta_contabilidad: diffDiasCorridos(dListoEdp, dRespContaEdp),
      dias_listo_a_facturado: diffDiasCorridos(dListoEdp, dPrimerDte),
      dias_atraso_listo_sin_facturar_hoy: (dListoEdp && saldoEdp > 0) ? diffDiasCorridos(dListoEdp, ahora) : null
    });
  }

  // Poblar Hoja 03_Reports_SLA
  for (const r of repsRes.rows) {
    const pid = Number(r.id_proyecto);
    if (!proyectosIncluidos.has(pid)) continue;
    if (!incluir_internos && r.es_reporte_interno) continue;
    const meta = proyMetaMap.get(pid);
    const opObj = r.id_user_operador ? usersMap.get(Number(r.id_user_operador)) : null;

    const dCierreTerreno = parseDateSafe(r.fecha_transmision_termino || r.fecha_termino_servicio || r.fecha_registro);
    const dValPmo = parseDateSafe(r.fecha_validacion);

    // SLA 13:00 hrs del día siguiente a fecha_reporte en Chile
    let evalSla13 = 'NO_APLICA';
    if (r.fecha_reporte_str) {
      const baseRep = new Date(`${r.fecha_reporte_str}T00:00:00-03:00`);
      if (!isNaN(baseRep.getTime())) {
        const limiteSla = new Date(baseRep.getTime() + (37 * 3600 * 1000)); // +24h + 13h = 13:00 día siguiente
        if (dValPmo) {
          evalSla13 = dValPmo.getTime() <= limiteSla.getTime() ? 'SI' : 'NO';
        } else {
          evalSla13 = ahora.getTime() > limiteSla.getTime() ? 'PENDIENTE_VENCIDO' : 'PENDIENTE_EN_PLAZO';
        }
      }
    }

    rowsReports.push({
      id_reporte_avance: Number(r.id_reporte_avance),
      folio_report: `REP-${meta.codi}-D${r.dia_correlativo || 1}`,
      folio_fisico: r.folio_fisico || null,
      id_proyecto: pid,
      codigo_proyecto: meta.codi,
      cliente_razon_social: meta.clienteNombre,
      fecha_reporte: r.fecha_reporte_str || null,
      dia_correlativo: r.dia_correlativo !== null && r.dia_correlativo !== undefined ? Number(r.dia_correlativo) : null,
      equipo_patente: r.equipo_patente || null,
      equipo_modelo: String(r.equipo_modelo || '').trim() || null,
      operador_nombre: opObj?.nombre || null,
      unidad_cobro: r.unidad_cobro || null,
      estado_reporte: r.estado_reporte || null,
      es_reporte_interno: r.es_reporte_interno ? 'SI' : 'NO',
      horas_operadas: Number(Number(r.horas_operadas || 0).toFixed(2)),
      horas_facturables: Number(Number(r.horas_facturables || 0).toFixed(2)),
      horas_sobretiempo: Number(Number(r.horas_sobretiempo || 0).toFixed(2)),
      horas_standby_cliente: Number(Number(r.horas_standby_cliente || 0).toFixed(2)),
      horas_standby_gsp: Number(Number(r.horas_standby_gsp || 0).toFixed(2)),
      ts_inicio_servicio: fmtTimestampChile(r.fecha_inicio_servicio),
      ts_cierre_terreno: fmtTimestampChile(dCierreTerreno),
      ts_validacion_pmo: fmtTimestampChile(dValPmo),
      dias_revision_report: diffDiasCorridos(dCierreTerreno, dValPmo),
      cumple_sla_13hrs_dia_siguiente: evalSla13
    });
  }

  // Poblar Hoja 00_Diccionario_BI automáticamente desde el contrato inmutable
  const rowsDiccionario = [];
  const pushDict = (nombreHoja, cols) => {
    cols.forEach((c, idx) => {
      rowsDiccionario.push({
        version_esquema: SCHEMA_VERSION,
        hoja: nombreHoja,
        posicion_columna: idx + 1,
        nombre_columna: c.key,
        etiqueta_negocio: c.label,
        bloque_analitico: c.bloque,
        tipo_dato: c.tipo,
        unidad_medida: c.unidad,
        regla_calculo_o_fuente: c.regla,
        inmutable_power_bi: 'SI - APPEND ONLY'
      });
    });
  };
  pushDict('01_Negocios_O2C', COLS_NEGOCIOS_O2C);
  pushDict('02_EDP_Facturacion', COLS_EDP_FACTURACION);
  pushDict('03_Reports_SLA', COLS_REPORTS_SLA);

  const COLS_DICCIONARIO = [
    { key: 'version_esquema', width: 15 },
    { key: 'hoja', width: 22 },
    { key: 'posicion_columna', width: 16 },
    { key: 'nombre_columna', width: 38 },
    { key: 'etiqueta_negocio', width: 32 },
    { key: 'bloque_analitico', width: 24 },
    { key: 'tipo_dato', width: 16 },
    { key: 'unidad_medida', width: 20 },
    { key: 'regla_calculo_o_fuente', width: 70 },
    { key: 'inmutable_power_bi', width: 20 }
  ];

  const buffer = buildXlsxWorkbookBuffer([
    { name: '00_Diccionario_BI', rows: rowsDiccionario, cols: COLS_DICCIONARIO },
    { name: '01_Negocios_O2C', rows: rowsNegocios, cols: COLS_NEGOCIOS_O2C },
    { name: '02_EDP_Facturacion', rows: rowsEdp, cols: COLS_EDP_FACTURACION },
    { name: '03_Reports_SLA', rows: rowsReports, cols: COLS_REPORTS_SLA }
  ]);
  const fechaHoyCl = fmtFechaChile(ahora) || new Date().toISOString().slice(0, 10);

  return {
    buffer,
    filename: `GSP_DataWarehouse_BI_v${SCHEMA_VERSION}_${fechaHoyCl}.xlsx`,
    stats: {
      schema_version: SCHEMA_VERSION,
      negocios_count: rowsNegocios.length,
      edps_count: rowsEdp.length,
      reports_count: rowsReports.length,
      diccionario_cols_count: rowsDiccionario.length
    }
  };
}

module.exports = {
  SCHEMA_VERSION,
  COLS_NEGOCIOS_O2C,
  COLS_EDP_FACTURACION,
  COLS_REPORTS_SLA,
  registrarHitoProceso,
  mapearHitoPorTransicionEstado,
  generarWorkbookDataWarehouseBI
};
