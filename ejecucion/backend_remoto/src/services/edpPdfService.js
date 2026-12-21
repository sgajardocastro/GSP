/**
 * edpPdfService.js
 * Servicio de Generación de Dossier PDF Oficial de Estado de Pago (EDP)
 * Motor Canónico: wkhtmltopdf (xvfb-run wkhtmltopdf) — 0% Puppeteer
 * Ecosistema: Grúas San Pablo (GSP) / LeanGlobal Platform
 * Especificación: .agents/specs/40_dossier_pdf_estado_de_pago_spec.md
 */

const path = require('path');
const fs = require('fs');
const os = require('os');
const { exec } = require('child_process');
const { v4: uuidv4 } = require('uuid');
const { PDFDocument } = require('pdf-lib');
const { generarPdfReportDiario, resolverFotoComoDataUri } = require('./reportDiarioPdfService');
const {
  UNIDADES_CANON,
  UNIDADES_NO_HORARIAS_CANON,
  parseNumStrict,
  normalizarUnidadCanon,
  resolverReglaComercialProyecto
} = require('./motorValorizacionService');

function sanitizeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatCLP(val) {
  const num = Math.round(Number(val) || 0);
  const sign = num < 0 ? '-' : '';
  return sign + '$ ' + Math.abs(num).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

function formatDateCL(dateStr) {
  if (!dateStr) return 'N/A';
  try {
    if (typeof dateStr === 'string') {
      const match = dateStr.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
      if (match) {
        return `${match[3]}/${match[2]}/${match[1]}`;
      }
    }
    const d = dateStr instanceof Date ? dateStr : new Date(dateStr);
    if (isNaN(d.getTime())) return String(dateStr);
    if (d.getUTCHours() === 0 && d.getUTCMinutes() === 0 && d.getUTCSeconds() === 0) {
      return `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${d.getUTCFullYear()}`;
    }
    const santiagoIso = d.toLocaleDateString('en-CA', { timeZone: 'America/Santiago' });
    const mS = santiagoIso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (mS) {
      return `${mS[3]}/${mS[2]}/${mS[1]}`;
    }
    return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
  } catch (e) {
    return String(dateStr);
  }
}

function formatTimeCL(timeStr, timestamp, fallback = '--:--') {
  if (timeStr && /^\d{2}:\d{2}/.test(String(timeStr).trim())) {
    return String(timeStr).trim().substring(0, 5);
  }
  if (timestamp) {
    try {
      const d = new Date(timestamp);
      if (!isNaN(d.getTime())) {
        return d.toLocaleTimeString('es-CL', {
          timeZone: 'America/Santiago',
          hour: '2-digit',
          minute: '2-digit',
          hour12: false
        });
      }
    } catch (e) {}
  }
  return fallback;
}

function resolveLogoBase64(logoName = 'logo-sanpablo.png') {
  try {
    const candidates = [
      path.join(process.cwd(), 'public', logoName),
      path.join('/home/nodeadmin/proyectos/lean-services-gsp-prod/public', logoName),
      path.join('/home/nodeadmin/proyectos/lean-services-gsp/public', logoName),
      path.join(__dirname, '../../../frontend/public', logoName),
      path.join(__dirname, '../../../frontend/public/logo-sanpablo.png')
    ];
    for (const p of candidates) {
      if (fs.existsSync(p)) {
        const ext = path.extname(p).replace('.', '').toLowerCase();
        const mime = ext === 'svg' ? 'image/svg+xml' : `image/${ext || 'png'}`;
        const buf = fs.readFileSync(p);
        return `data:${mime};base64,${buf.toString('base64')}`;
      }
    }
  } catch (err) {
    console.error('[EDP-PDF] Error cargando logo Base64:', err.message);
  }
  return '';
}

function checkHorasBajoMinimo(reports) {
  return (reports || []).some(r => {
    const op = Number(r.horas_operadas || 0);
    const min = Number(r.horas_minimas || 9);
    return op > 0 && op < min;
  });
}

function formatearCondicionPagoCrm(crmV1 = {}, jf = {}) {
  const raw = String(
    crmV1?.forma_pago ||
    crmV1?.condiciones_comerciales?.forma_pago ||
    jf?.forma_pago ||
    ''
  ).trim();
  const key = String(raw || crmV1?.tipo_pago || '').trim().toLowerCase();
  if (!key) return 'Según Cotización';
  if (key === 'transferencia') return 'Transferencia (Contado)';
  if (key === 'efectivo') return 'Efectivo (Contado)';
  if (key === 'credito' || key === 'crédito') {
    const match = String(crmV1?.condiciones_pdf || '').match(/cancelada a los\s*(\d+)\s*d[ií]as/i);
    return match ? `Crédito ${match[1]} Días` : 'Crédito 30 Días';
  }
  if (key === 'debito' || key === 'débito') return 'Débito';
  if (key === 'cheque') return 'Cheque';
  if (key === 'contado') return 'Contado';
  if (key === 'otros') return 'Según Cotización';
  const orig = raw || String(crmV1?.tipo_pago || '').trim();
  return orig ? (orig.charAt(0).toUpperCase() + orig.slice(1)) : 'Según Cotización';
}

function buildEdpHtml(data) {
  const { edp, proyecto, cliente, reports, detalles_adicionales, descuento_tesoreria, firma_comercial, edp_flujo_v1, ordenes_compra, oc_mandante, factura_dte, liquidacion_guardada, omitirAnexoResumenHtml = false } = data;
  const f1Analista = edp_flujo_v1?.firma_1_analista || null;
  const f2Contabilidad = edp_flujo_v1?.firma_2_contabilidad || null;
  const f3Comercial = edp_flujo_v1?.firma_3_comercial || firma_comercial || null;
  const rawFoliosConta = f2Contabilidad?.factura_numero || edp?.folio_factura_erp || factura_dte?.factura_numero || liquidacion_guardada?.factura_numero || '';
  const foliosContaLimpio = String(rawFoliosConta || '').trim();
  const tieneFacturaConta = Boolean(foliosContaLimpio && foliosContaLimpio.toUpperCase() !== 'SERVICIO INTERNO');

  const reportsComerciales = (Array.isArray(reports) ? reports : []).filter(r => r?.es_reporte_interno !== true);
  const sortedReports = [...reportsComerciales].sort((a, b) => new Date(a.fecha_reporte || 0) - new Date(b.fecha_reporte || 0));
  const primerFecha = sortedReports[0]?.fecha_reporte;
  const ultimaFecha = sortedReports[sortedReports.length - 1]?.fecha_reporte;

  const numeroEdp = edp?.numero_edp || 'EDP-01';
  const correlativoEdp = edp?.correlativo_edp || 1;
  const naturalezaEdp = edp?.naturaleza_edp || 'DE_COBRO';
  const esInformativo = (naturalezaEdp === 'INFORMATIVO');
  const tipoEmision = edp?.tipo_emision || 'CIERRE_MENSUAL';
  const tipoEmisionTexto = esInformativo
    ? 'INFORMATIVO (SIN COBRO)'
    : (tipoEmision === 'PARCIAL_AVANCE'
      ? 'AVANCE PARCIAL'
      : (tipoEmision === 'TERMINO_ANTICIPADO' ? 'TÉRMINO ANTICIPADO' : 'CIERRE MENSUAL'));
  const fechaEmision = formatDateCL(edp?.fecha_emision || new Date());
  const periodoInicio = formatDateCL(edp?.fecha_corte_inicio || primerFecha || proyecto?.fecha_inicio || new Date());
  const periodoFin = formatDateCL(edp?.fecha_corte_fin || ultimaFecha || primerFecha || proyecto?.fecha_termino || new Date());

  const clienteNombre = proyecto?.cliente_nombre || cliente?.razon_social || 'CLIENTE MANDANTE';
  const clienteRut = proyecto?.cliente_rut || cliente?.rut || 'S/R';
  const obraNombre = proyecto?.obra_nombre || 'FAENA PRINCIPAL';
  const obraDireccion = proyecto?.obra_direccion || proyecto?.obra_comuna || 'En Faena';
  const codigoOt = proyecto?.codi_proyecto || `GSP-OT-${proyecto?.id_proyecto || 'N/A'}`;
  const folioIts = proyecto?.folio_its || edp?.folio_its || null;

  const empresaRazonSocial = proyecto?.empresa_razon_social || 'ARRIENDO DE GRÚAS SAN PABLO SPA';
  const empresaRut = proyecto?.empresa_rut || '76.849.230-1';
  const empresaGiro = proyecto?.empresa_giro || 'Arriendo de Maquinaria y Grúas para la Minería y Construcción';
  const empresaDireccion = proyecto?.empresa_direccion || 'Temuco, Chile • Fono: +56 9 9842 1094';
  const finalLogoBase64 = resolveLogoBase64(proyecto?.empresa_logo || 'logo-sanpablo.png');

  // Totales financieros
  const montoSubtotalBase = Number(edp?.monto_subtotal_base ?? edp?.monto_neto) || 0;
  const montoDescuento = Number(descuento_tesoreria?.monto || edp?.descuento_tesoreria || 0);
  const montoNeto = Number(edp?.monto_neto) || Math.max(0, montoSubtotalBase - montoDescuento);
  const montoIva = Number(edp?.monto_iva) || Math.round(montoNeto * 0.19);
  const montoTotal = Number(edp?.monto_total) || (montoNeto + montoIva);

  // Cuadro Acumulativo de Saldos (SPEC-139 / REQ-1190)
  const tipoEmisionEdp = String(edp?.tipo_emision || data?.tipo_emision || '').toUpperCase();
  const esCierreMensual = tipoEmisionEdp === 'CIERRE_MENSUAL';
  const cuadroAcumulativo = data.cuadro_acumulativo || edp?.cuadro_acumulativo || null;
  const edpsAnteriores = esCierreMensual ? (edp?.edps_anteriores_json || cuadroAcumulativo?.edps_anteriores || []) : [];
  const montoDescuentoPrevio = esCierreMensual ? Number(edp?.monto_descuento_edp_anteriores || cuadroAcumulativo?.monto_descuento_edp_anteriores || 0) : 0;
  const montoAcumuladoObra = esCierreMensual
    ? Number(edp?.monto_acumulado_obra_neto || cuadroAcumulativo?.monto_acumulado_obra_neto || (montoNeto + montoDescuentoPrevio))
    : montoNeto;
  const tieneAcumulativo = esCierreMensual && (montoDescuentoPrevio > 0 || (Array.isArray(edpsAnteriores) && edpsAnteriores.length > 0));

  let rowsEdpsPreviosHtml = '';
  if (Array.isArray(edpsAnteriores) && edpsAnteriores.length > 0) {
    rowsEdpsPreviosHtml = edpsAnteriores.map(e => `
      <tr style="background: #f1f5f9; color: #475569;">
        <td colspan="4" class="text-right font-bold" style="font-size: 8.5px;">
          (-) Menos Facturado Anteriormente en ${e.numero_edp || 'EDP Previo'} ${e.folio_factura_erp ? `(Factura #${e.folio_factura_erp})` : ''}:
        </td>
        <td class="text-right font-bold font-mono" style="color: #b91c1c;">
          - ${formatCLP(e.monto_neto)}
        </td>
      </tr>
    `).join('');
  } else if (montoDescuentoPrevio > 0) {
    rowsEdpsPreviosHtml = `
      <tr style="background: #f1f5f9; color: #475569;">
        <td colspan="4" class="text-right font-bold" style="font-size: 8.5px;">
          (-) Menos Facturado Anteriormente en EDPs Previos:
        </td>
        <td class="text-right font-bold font-mono" style="color: #b91c1c;">
          - ${formatCLP(montoDescuentoPrevio)}
        </td>
      </tr>
    `;
  }

  // Cálculos de horas desde los reports incluidos y contrato canónico resumen_operativo_edp
  const esLineaDetalleHorariaPdf = (it) => {
    if (!it || typeof it !== 'object') return false;
    const rawU = String(it.unidad_cobro || it.unidad || it.unidad_mostrar || '').trim();
    const uUp = rawU.toUpperCase();
    if (!rawU || uUp === 'GL' || uUp.includes('FIJO') || uUp.includes('ALZADA') || uUp.includes('TRASLADO') || uUp.includes('FLETE')) {
      return false;
    }
    const cod = normalizarUnidadCanon(rawU, it);
    return cod === UNIDADES_CANON.HORA_EFECTIVA || cod === UNIDADES_CANON.HRS_DIA_MIN || cod === UNIDADES_CANON.HRS_MES_MIN;
  };

  let totalHorasEfectivas = 0;
  let totalHorasFacturables = 0;
  let totalSobretiempo = 0;

  for (const rep of reportsComerciales) {
    const efectivas = Math.max(0, parseNumStrict(rep.horas_operadas) ?? 0);
    const codRep = normalizarUnidadCanon(rep.unidad_cobro || '');
    const esRepNoHor = UNIDADES_NO_HORARIAS_CANON.includes(codRep);
    const facturables = esRepNoHor ? 0 : Math.max(0, parseNumStrict(rep.horas_facturables) ?? 0);
    const st = esRepNoHor ? 0 : Math.max(0, parseNumStrict(rep.horas_sobretiempo) ?? 0);
    totalHorasEfectivas += efectivas;
    totalHorasFacturables += facturables;
    totalSobretiempo += st;
  }

  // SPEC-038 §18.2: Consumir data.resumen_operativo_edp como fuente primaria (con fallback limpio para snapshots históricos)
  const resumenOpRaw = data?.resumen_operativo_edp || null;
  let resumenOp;
  if (resumenOpRaw && resumenOpRaw.modo_kpi) {
    resumenOp = {
      modo_kpi: resumenOpRaw.modo_kpi,
      etiqueta_modalidad: resumenOpRaw.etiqueta_modalidad || 'TARIFA HORARIA',
      es_mixto_con_horas: Boolean(resumenOpRaw.es_mixto_con_horas),
      horas_operadas_terreno: parseNumStrict(resumenOpRaw.horas_operadas_terreno) ?? Number(totalHorasEfectivas.toFixed(1)),
      horas_base_cobradas: parseNumStrict(resumenOpRaw.horas_base_cobradas) ?? 0,
      horas_st_cobradas: parseNumStrict(resumenOpRaw.horas_st_cobradas) ?? 0,
      horas_totales_cobradas: parseNumStrict(resumenOpRaw.horas_totales_cobradas) ?? 0
    };
  } else {
    const tieneOverrideHorasPdf = parseNumStrict(edp?.horas_facturables_override) !== null;
    const tieneOverrideStPdf = parseNumStrict(edp?.horas_sobretiempo_override) !== null;
    const esEdicionManualPdf = Boolean(edp?.edicion_manual_lineas === true);
    const detPdfArr = Array.isArray(detalles_adicionales) ? detalles_adicionales : [];
    const detHorarias = detPdfArr.filter(esLineaDetalleHorariaPdf);
    const esRentalFallback = (Boolean(data?.es_rental) || Number(edp?.dias_arriendo_cobrados || 0) > 0) && reportsComerciales.length === 0;
    const reglaFallback = proyecto?.json_field ? resolverReglaComercialProyecto(proyecto.json_field) : null;
    const esMixtoConHorasFallback = !esRentalFallback && (
      detPdfArr.length > 0
        ? detHorarias.length > 0
        : (totalHorasFacturables > 0 || Boolean(reglaFallback?.tieneLineaHoraria))
    );
    const modoFallback = esRentalFallback ? 'RENTAL' : (esMixtoConHorasFallback ? 'HORARIO' : 'NO_HORARIO');

    let etiquetaFallback = 'VALOR FIJO / SUMA ALZADA';
    if (modoFallback === 'RENTAL') {
      etiquetaFallback = 'ARRIENDO RENTAL';
    } else if (modoFallback === 'NO_HORARIO') {
      const modUp = String(data?.modalidad || '').toUpperCase();
      const tieneDiario = modUp === 'VALOR_FIJO_DIARIO' || detPdfArr.some(d => normalizarUnidadCanon(d?.unidad_cobro || d?.unidad, d) === UNIDADES_CANON.VALOR_FIJO_DIARIO);
      const tieneMensual = modUp === 'VALOR_FIJO_MENSUAL' || detPdfArr.some(d => normalizarUnidadCanon(d?.unidad_cobro || d?.unidad, d) === UNIDADES_CANON.VALOR_FIJO_MENSUAL);
      etiquetaFallback = tieneDiario ? 'VALOR FIJO DIARIO' : (tieneMensual ? 'VALOR FIJO MENSUAL' : 'VALOR FIJO / SUMA ALZADA');
    } else {
      const lineasCrm = Array.isArray(proyecto?.json_field?.crm_v1?.lineas_servicio) ? proyecto.json_field.crm_v1.lineas_servicio : [];
      const lineaMensualCrm = lineasCrm.find(l => normalizarUnidadCanon(l?.unidad || l?.unidad_cobro || l?.unidad_medida, l) === UNIDADES_CANON.HRS_MES_MIN);
      const horasMesMin = Number(
        parseNumStrict(proyecto?.horas_mes_minimas ?? proyecto?.json_field?.crm_v1?.horas_mes_minimas ?? edp?.horas_mes_minimas) ??
        (lineaMensualCrm ? (parseNumStrict(lineaMensualCrm.pisoMinimo ?? lineaMensualCrm.cantidad_horas) ?? 0) : 0)
      );
      if (horasMesMin > 0 || detHorarias.some(d => normalizarUnidadCanon(d?.unidad_cobro || d?.unidad, d) === UNIDADES_CANON.HRS_MES_MIN)) {
        etiquetaFallback = 'BOLSA MENSUAL';
      } else if (String(data?.modalidad || '').toUpperCase() === 'HORA_EFECTIVA' || reglaFallback?.unidadCobro === UNIDADES_CANON.HORA_EFECTIVA) {
        etiquetaFallback = 'HORA EFECTIVA';
      } else {
        etiquetaFallback = 'TARIFA HORARIA';
      }
    }

    let totCob = 0;
    let stCob = 0;
    if (modoFallback === 'HORARIO') {
      if (tieneOverrideHorasPdf) {
        totCob = Math.max(0, Number(edp.horas_facturables_override));
      } else if (detHorarias.length > 0) {
        totCob = Number(detHorarias.reduce((acc, it) => {
          if (typeof it?.cantidad === 'string' && /^\s*\d+(?:[.,]\d+)?\s*hrs?\s*$/i.test(it.cantidad)) {
            const m = it.cantidad.trim().match(/^-?\d+(?:[.,]\d+)?/);
            return acc + Math.max(0, m ? parseFloat(m[0].replace(',', '.')) : 0);
          }
          const rawC = parseNumStrict(it?.cantidad_numerica) ?? parseNumStrict(it?.cantidad) ?? 0;
          return acc + Math.max(0, rawC);
        }, 0).toFixed(2));
      } else if (totalHorasFacturables > 0) {
        totCob = Number(totalHorasFacturables.toFixed(2));
      } else {
        totCob = Math.max(0, parseNumStrict(edp?.horas_facturables_totales) ?? 0);
      }

      if (tieneOverrideStPdf) {
        stCob = Math.max(0, Number(edp.horas_sobretiempo_override));
      } else if (tieneOverrideHorasPdf || esEdicionManualPdf) {
        stCob = 0;
      } else if (etiquetaFallback === 'BOLSA MENSUAL') {
        const horasMesMin = Number(parseNumStrict(proyecto?.horas_mes_minimas ?? proyecto?.json_field?.crm_v1?.horas_mes_minimas ?? edp?.horas_mes_minimas) ?? 0);
        stCob = (horasMesMin > 0 && totCob > horasMesMin) ? Number((totCob - horasMesMin).toFixed(2)) : 0;
      } else if (etiquetaFallback === 'HORA EFECTIVA') {
        stCob = 0;
      } else {
        stCob = Math.min(totCob, Number(totalSobretiempo.toFixed(2)));
      }
    }
    const baseCob = Math.max(0, Number((totCob - stCob).toFixed(2)));

    resumenOp = {
      modo_kpi: modoFallback,
      etiqueta_modalidad: etiquetaFallback,
      es_mixto_con_horas: esMixtoConHorasFallback,
      horas_operadas_terreno: Number(totalHorasEfectivas.toFixed(1)),
      horas_base_cobradas: baseCob,
      horas_st_cobradas: stCob,
      horas_totales_cobradas: totCob
    };
  }

  totalHorasFacturables = resumenOp.horas_totales_cobradas;
  totalSobretiempo = resumenOp.horas_st_cobradas;
  const totalHorasBase = resumenOp.horas_base_cobradas;

  const rowsJornadasHtml = reportsComerciales.map((rep, idx) => {
    const efectivas = Math.max(0, parseNumStrict(rep.horas_operadas) ?? 0);
    const codRepJor = normalizarUnidadCanon(rep.unidad_cobro || '');
    const esRepNoHorarioJor = resumenOp.modo_kpi === 'NO_HORARIO' || UNIDADES_NO_HORARIAS_CANON.includes(codRepJor);
    const facturables = esRepNoHorarioJor ? 0 : Math.max(0, parseNumStrict(rep.horas_facturables) ?? 0);
    const st = esRepNoHorarioJor ? 0 : Math.max(0, parseNumStrict(rep.horas_sobretiempo) ?? 0);

    const aj = rep.ajustes_analista?.valores_ajustados || rep.ajustes_analista?.valores_originales || {};
    const horaIni = formatTimeCL(rep.hora_inicio || aj.hora_inicio, rep.fecha_inicio_servicio, '08:00');
    const horaFin = formatTimeCL(rep.hora_termino || aj.hora_termino, rep.fecha_termino_servicio, '18:00');

    const equipoDesc = rep.patente ? `${rep.patente} (${rep.modelo || 'Grúa'})` : (rep.equipo_patente ? `${rep.equipo_patente} (${rep.equipo_modelo || 'Grúa'})` : (rep.equipo_nombre || 'Grúa Principal'));
    const operador = rep.operador_nombre || 'Operador Asignado';
    const rigger = rep.rigger_nombre && rep.rigger_nombre !== 'Rigger' ? ` / ${rep.rigger_nombre}` : '';
    const receptor = rep.cliente_nombre ? `${rep.cliente_nombre} (${rep.cliente_cargo || 'ITO'})` : 'Supervisor Mandante';
    const hrsCellTexto = esRepNoHorarioJor ? `${efectivas.toFixed(1)} hrs (Faena)` : `${facturables.toFixed(1)} hrs`;

    return `
      <tr class="${idx % 2 === 0 ? 'row-even' : 'row-odd'}">
        <td class="text-center font-bold">Día ${rep.dia_correlativo || (idx + 1)}</td>
        <td class="text-center font-mono">${formatDateCL(rep.fecha_reporte)}</td>
        <td class="font-bold">${equipoDesc}</td>
        <td>${operador}${rigger}</td>
        <td class="text-center font-mono">${horaIni} - ${horaFin}</td>
        <td class="text-center font-mono font-bold">${hrsCellTexto}</td>
        <td class="text-center font-mono font-bold text-amber">${(!esRepNoHorarioJor && st > 0) ? `+${st.toFixed(1)} hrs` : '-'}</td>
        <td>${receptor}</td>
      </tr>
    `;
  }).join('');

  const extraerIsoDiaReporte = (rep) => {
    const raw = rep?.fecha_reporte_iso || rep?.fecha_reporte;
    if (!raw) return null;
    if (typeof raw === 'string') {
      const m = raw.trim().match(/^(\d{4}-\d{2}-\d{2})/);
      if (m) return m[1];
    }
    const d = raw instanceof Date ? raw : new Date(raw);
    if (!isNaN(d.getTime())) {
      if (d.getUTCHours() === 0 && d.getUTCMinutes() === 0 && d.getUTCSeconds() === 0) {
        return d.toISOString().slice(0, 10);
      }
      return d.toLocaleDateString('en-CA', { timeZone: 'America/Santiago' });
    }
    return null;
  };
  const fechasUnicasReports = new Set(
    reportsComerciales.map(extraerIsoDiaReporte).filter(Boolean)
  );
  const extraerEnteroDiasPdf = (val) => {
    if (val === null || val === undefined || val === '') return null;
    if (typeof val === 'object') {
      return extraerEnteroDiasPdf(val.total_dias ?? val.dias ?? val.dias_liquidados);
    }
    const n = Number(val);
    return Number.isFinite(n) ? Math.max(0, Math.round(n)) : null;
  };
  const tieneOverrideDias = edp?.dias_respaldados_override !== null &&
    edp?.dias_respaldados_override !== undefined &&
    String(edp.dias_respaldados_override).trim() !== '' &&
    !Number.isNaN(Number(edp.dias_respaldados_override));
  const diasUnicosRespaldados = tieneOverrideDias
    ? Math.max(0, Math.round(Number(edp.dias_respaldados_override)))
    : (fechasUnicasReports.size > 0
        ? fechasUnicasReports.size
        : Math.max(reportsComerciales.length, extraerEnteroDiasPdf(edp?.dias_totales) ?? extraerEnteroDiasPdf(edp?.dias_liquidados) ?? 0));
  const diasRentalLiquidados = tieneOverrideDias
    ? diasUnicosRespaldados
    : (extraerEnteroDiasPdf(edp?.dias_arriendo_cobrados) ??
       extraerEnteroDiasPdf(data?.periodo_rental?.dias_cobrados) ??
       extraerEnteroDiasPdf(edp?.dias_liquidados) ??
       extraerEnteroDiasPdf(edp?.dias_totales) ??
       1);
  const diasNoHorarioLiquidados = tieneOverrideDias ? diasUnicosRespaldados : (diasUnicosRespaldados || 1);

  // Líneas de cobro en la tabla financiera
  const detallesLista = Array.isArray(detalles_adicionales) && detalles_adicionales.length > 0
    ? detalles_adicionales
    : [
        {
          concepto: 'Arriendo Operativo de Grúa y Maquinaria en Faena',
          subtitulo: 'Según reports diarios e Informe de Término de Servicio (ITS) conciliado',
          unidad_cobro: 'Horas / GL',
          cantidad: totalHorasFacturables > 0 ? totalHorasFacturables.toFixed(1) : '1',
          precio_unitario: null,
          monto_subtotal: montoSubtotalBase > 0 ? montoSubtotalBase : montoNeto
        }
      ];

  const rowsFinancieroHtml = detallesLista.map((it) => {
    const conceptoTxt = String(it.concepto || 'Servicio de Izaje').trim();
    const subtituloTxt = String(it.subtitulo || '').trim();
    const mostrarSubtitulo = Boolean(subtituloTxt && subtituloTxt.toUpperCase() !== conceptoTxt.toUpperCase());
    const unidadTxt = String(it.unidad_cobro || it.unidad || 'GL').trim();
    const esUnidadHora = unidadTxt.toUpperCase().includes('HORA') || unidadTxt.toUpperCase().includes('HRS');
    const cantRaw = it.cantidad !== undefined && it.cantidad !== null ? String(it.cantidad).trim() : '1';
    const cantParsed = parseFloat(cantRaw.replace(',', '.'));
    let cantDisplay = '1';
    if (esUnidadHora) {
      cantDisplay = `${(isNaN(cantParsed) ? 0 : cantParsed).toFixed(1)} hrs`;
    } else if (!isNaN(cantParsed) && /^-?\d+(?:[.,]\d+)?(?:\s*(?:hrs?|d|un|gl))?$/i.test(cantRaw)) {
      if (Number.isInteger(cantParsed)) {
        cantDisplay = String(cantParsed);
      } else {
        cantDisplay = String(Number(cantParsed.toFixed(2)));
      }
    } else {
      cantDisplay = cantRaw || '1';
    }
    return `
    <tr>
      <td>
        <div class="font-bold text-dark">${sanitizeHtml(conceptoTxt)}</div>
        ${mostrarSubtitulo ? `<div class="text-muted" style="font-size: 8.5px;">${sanitizeHtml(subtituloTxt)}</div>` : ''}
      </td>
      <td class="text-center font-mono">${sanitizeHtml(unidadTxt)}</td>
      <td class="text-center font-mono font-bold">${sanitizeHtml(cantDisplay)}</td>
      <td class="text-right font-mono">${it.precio_unitario ? formatCLP(it.precio_unitario) : '-'}</td>
      <td class="text-right font-mono font-bold text-dark">${formatCLP(it.monto_subtotal)}</td>
    </tr>
  `;
  }).join('');

  const rowDescuentoHtml = montoDescuento > 0 ? `
    <tr style="background: #fffbeb;">
      <td colspan="4" class="text-right font-bold" style="color: #b45309;">
        DESCUENTO COMERCIAL / AJUSTE AUTORIZADO TESORERÍA (${descuento_tesoreria?.motivo || 'Ajuste aplicado'}):
      </td>
      <td class="text-right font-mono font-bold" style="color: #b45309;">
        - ${formatCLP(montoDescuento)}
      </td>
    </tr>
  ` : '';

  // Hoja 2 (Exclusivo PDF): Resumen diario de reports firmados mostrando únicamente horas firmadas (sin ST ni montos)
  const reportsOrdenadosHoja2 = [...reportsComerciales].sort(
    (a, b) => new Date(a.fecha_reporte_iso || a.fecha_reporte || 0) - new Date(b.fecha_reporte_iso || b.fecha_reporte || 0)
      || (Number(a.dia_correlativo || 0) - Number(b.dia_correlativo || 0))
  );
  let totalHorasFirmadasHoja2 = 0;
  const rowsResumenDiarioHtml = reportsOrdenadosHoja2.map((rep, idx) => {
    const diaNum = rep.dia_correlativo || (idx + 1);
    const fechaTxt = formatDateCL(rep.fecha_reporte_iso || rep.fecha_reporte);
    const folioRep = sanitizeHtml(String(rep.folio_fisico || rep.codigo_reporte || `REP-${codigoOt}-D${diaNum}`));
    const pat = sanitizeHtml(String(rep.patente || rep.equipo_patente || 'S/P'));
    const mod = sanitizeHtml(String(rep.modelo || rep.equipo_modelo || 'Grúa'));
    const ajFull = typeof rep.ajustes_analista === 'string'
      ? (() => { try { return JSON.parse(rep.ajustes_analista); } catch (_) { return {}; } })()
      : (rep.ajustes_analista || {});
    const aj = ajFull.valores_ajustados || ajFull.valores_originales || {};
    const horaIni = formatTimeCL(rep.hora_inicio || aj.hora_inicio, rep.fecha_inicio_servicio, '08:00');
    const horaFin = formatTimeCL(rep.hora_termino || aj.hora_termino, rep.fecha_termino_servicio, '18:00');
    const horasFactRep = Math.max(0, parseNumStrict(rep.horas_facturables) ?? 0);
    const horasOpRep = Math.max(0, parseNumStrict(rep.horas_operadas) ?? 0);
    const codRepH2 = normalizarUnidadCanon(rep.unidad_cobro || '');
    const esNoHorarioH2 = resumenOp.modo_kpi === 'NO_HORARIO' || UNIDADES_NO_HORARIAS_CANON.includes(codRepH2);
    const horasFirmadasRep = (esNoHorarioH2 && horasFactRep === 0 && horasOpRep > 0) ? horasOpRep : horasFactRep;
    totalHorasFirmadasHoja2 += horasFirmadasRep;
    const receptorRaw = String(
      rep.cliente_nombre || rep.motivo_sin_firma_cliente || (rep.contingencia_sin_firma ? 'Validado por Contingencia' : 'Recepción Mandante')
    ).trim();
    return `
      <tr>
        <td class="text-center font-mono font-bold">Día ${diaNum}</td>
        <td class="text-center font-mono">${sanitizeHtml(fechaTxt)}</td>
        <td class="text-center font-mono">${folioRep}</td>
        <td><span class="font-bold text-dark">${pat}</span> <span class="text-muted" style="font-size: 8.5px;">(${mod})</span></td>
        <td class="text-center font-mono">${sanitizeHtml(horaIni)} - ${sanitizeHtml(horaFin)}</td>
        <td class="text-right font-mono font-bold text-dark">${horasFirmadasRep.toFixed(1)} hrs</td>
        <td>${sanitizeHtml(receptorRaw)}</td>
      </tr>
    `;
  }).join('');

  // Generar fichas de anexos con firmas manuscritas o glosa de contingencia
  const anexosReportsHtml = reportsComerciales.map((rep, idx) => {
    const firmaCanvas = rep.cliente_firma_canvas_base64;
    const tieneFirma = firmaCanvas && (firmaCanvas.startsWith('data:image') || firmaCanvas.startsWith('http'));
    const ajFull = typeof rep.ajustes_analista === 'string'
      ? (() => { try { return JSON.parse(rep.ajustes_analista); } catch (_) { return {}; } })()
      : (rep.ajustes_analista || {});
    const esContingencia = Boolean(rep.contingencia_sin_firma || ajFull.contingencia_sin_firma);
    const motivoContingencia = String(rep.motivo_sin_firma_cliente || ajFull.motivo_sin_firma_cliente || '').trim();

    const aj = ajFull.valores_ajustados || ajFull.valores_originales || {};
    const horaIni = formatTimeCL(rep.hora_inicio || aj.hora_inicio, rep.fecha_inicio_servicio, '08:00');
    const horaFin = formatTimeCL(rep.hora_termino || aj.hora_termino, rep.fecha_termino_servicio, '18:00');

    const hColVal = rep.horas_colacion !== undefined && rep.horas_colacion !== null
      ? Number(rep.horas_colacion)
      : (aj.horas_colacion !== undefined ? Number(aj.horas_colacion) : 1.0);

    const colacionTexto = hColVal > 0
      ? (hColVal >= 1.0 ? `${hColVal.toFixed(1)} hrs` : `${Math.round(hColVal * 60)} min`)
      : 'Sin colación (0 hrs)';

    const pat = rep.patente || rep.equipo_patente || 'S/P';
    const mod = rep.modelo || rep.equipo_modelo || 'Grúa';
    const efectivasRep = Math.max(0, parseNumStrict(rep.horas_operadas) ?? 0);
    const codRepAnexo = normalizarUnidadCanon(rep.unidad_cobro || '');
    const esRepNoHorarioAnexo = resumenOp.modo_kpi === 'NO_HORARIO' || UNIDADES_NO_HORARIAS_CANON.includes(codRepAnexo);
    const factAnexo = Math.max(0, parseNumStrict(rep.horas_facturables) ?? 0);
    const stAnexo = Math.max(0, parseNumStrict(rep.horas_sobretiempo) ?? 0);

    return `
      <div class="report-card break-inside-avoid">
        <table class="w-full" style="border-bottom: 1px solid #cbd5e1; padding-bottom: 4px; margin-bottom: 6px;">
          <tr>
            <td>
              <span class="badge-amber">DÍA ${rep.dia_correlativo || (idx + 1)}</span>
              <strong style="font-size: 11px; margin-left: 6px; color: #0f172a;">Report Diario de Izaje — ${formatDateCL(rep.fecha_reporte)}</strong>
            </td>
            <td class="text-right">
              <span class="badge-green">VALIDADO CONFORME</span>
            </td>
          </tr>
        </table>

        <table class="grid-table" style="margin-bottom: 6px;">
          <tr>
            <td style="width: 34%;">
              <div class="lbl-mini">Equipo Asignado</div>
              <div class="font-bold text-dark">${pat} — ${mod}</div>
            </td>
            <td style="width: 33%;">
              <div class="lbl-mini">Horario Faena &amp; Colación</div>
              <div class="font-mono text-dark">Faena: <strong>${horaIni} a ${horaFin}</strong> (${colacionTexto})</div>
            </td>
            ${esRepNoHorarioAnexo ? `
            <td style="width: 33%;">
              <div class="lbl-mini">Horas Firmadas Faena</div>
              <div class="font-mono font-bold text-dark">${efectivasRep.toFixed(1)} hrs (Faena)</div>
            </td>
            ` : `
            <td style="width: 33%;">
              <div class="lbl-mini">Horas Facturables / ST</div>
              <div class="font-mono font-bold text-dark">${factAnexo.toFixed(1)} hrs ${stAnexo > 0 ? `<span class="text-amber">(+${stAnexo.toFixed(1)} ST)</span>` : ''}</div>
            </td>
            `}
          </tr>
        </table>

        ${rep.observacion_trabajo ? `
          <div style="background: #fffbeb; border: 1px solid #fde68a; padding: 5px 8px; border-radius: 4px; margin-bottom: 6px; font-size: 9.5px; color: #334155;">
            <strong>Observaciones de Terreno:</strong> ${rep.observacion_trabajo}
          </div>
        ` : ''}

        <table class="w-full" style="background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 4px; padding: 6px;">
          <tr>
            <td style="vertical-align: middle;">
              <div class="lbl-mini">Recepción Conforme Mandante en Faena</div>
              <div class="font-bold text-dark" style="font-size: 11px;">${rep.cliente_nombre || 'Supervisor Cliente'}</div>
              <div class="text-muted" style="font-size: 9.5px;">RUT: <span class="font-mono">${rep.cliente_rut || 'N/A'}</span> • Cargo: ${rep.cliente_cargo || 'ITO / Supervisor'}</div>
              ${rep.latitud_inicio_servicio ? `<div class="font-mono text-muted" style="font-size: 8.5px;">GPS: ${Number(rep.latitud_inicio_servicio).toFixed(5)}, ${Number(rep.longitud_inicio_servicio).toFixed(5)}</div>` : ''}
            </td>
            <td style="width: 190px; text-align: center; vertical-align: middle;">
              <div style="background: #ffffff; border: 1px solid #cbd5e1; border-radius: 4px; height: 56px; width: 180px; display: inline-block; text-align: center; padding: 2px; overflow: hidden;">
                ${tieneFirma
                  ? `<img src="${firmaCanvas}" alt="Firma Mandante" style="max-height: 50px; max-width: 170px; object-fit: contain;" />`
                  : (esContingencia
                      ? `<div style="padding: 4px; color: #92400e; background: #fffbeb; font-size: 7.5px; font-weight: 700; line-height: 1.2;">CONTINGENCIA SIN FIRMA<br><span style="font-weight: 400;">${motivoContingencia || 'Autorizado en terreno'}</span></div>`
                      : `<div style="line-height: 50px; color: #94a3b8; font-style: italic; font-size: 9px;">Firma Digital Registrada</div>`)
                }
              </div>
              <div style="font-size: 8px; color: #64748b; text-transform: uppercase; font-weight: bold; margin-top: 2px;">Firma Recepción Terreno</div>
            </td>
          </tr>
        </table>
      </div>
    `;
  }).join('');

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <title>Estado de Pago ${numeroEdp} - ${codigoOt}</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 10mm 12mm 12mm 12mm;
    }
    * {
      box-sizing: border-box;
    }
    body {
      font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif;
      color: #1e293b;
      background: #ffffff;
      font-size: 10.5px;
      line-height: 1.35;
      margin: 0;
      padding: 0;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    table {
      border-collapse: collapse;
    }
    .w-full {
      width: 100%;
    }
    .text-left { text-align: left; }
    .text-center { text-align: center; }
    .text-right { text-align: right; }
    .font-bold { font-weight: 700; }
    .font-black { font-weight: 900; }
    .font-mono { font-family: 'Courier New', Courier, monospace; }
    .text-dark { color: #0f172a; }
    .text-muted { color: #64748b; }
    .text-amber { color: #b45309; }
    .text-emerald { color: #047857; }
    .page-break { page-break-before: always; }
    .break-inside-avoid { page-break-inside: avoid; }

    .header-bar {
      width: 100%;
      border-bottom: 2px solid #f59e0b;
      padding-bottom: 8px;
      margin-bottom: 10px;
    }
    .title-banner {
      background: #0f172a;
      color: #ffffff;
      padding: 10px 14px;
      border-radius: 6px;
      margin-bottom: 10px;
    }
    .info-box {
      border: 1px solid #cbd5e1;
      background: #f8fafc;
      border-radius: 6px;
      padding: 8px 10px;
      vertical-align: top;
    }
    .section-tag {
      font-size: 8.5px;
      font-weight: 800;
      color: #d97706;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      font-family: 'Courier New', Courier, monospace;
      margin-bottom: 3px;
      display: block;
    }
    .kpi-card {
      border: 1px solid #cbd5e1;
      background: #f8fafc;
      border-radius: 6px;
      padding: 7px 10px;
      text-align: center;
    }
    .kpi-card-amber {
      border: 1px solid #fcd34d;
      background: #fffbeb;
      border-radius: 6px;
      padding: 7px 10px;
      text-align: center;
    }
    .fin-table {
      width: 100%;
      border: 1px solid #cbd5e1;
      margin-bottom: 12px;
    }
    .fin-table th {
      background: #f1f5f9;
      color: #334155;
      font-size: 9.5px;
      font-weight: 800;
      text-transform: uppercase;
      padding: 6px 8px;
      border-bottom: 1px solid #cbd5e1;
    }
    .fin-table td {
      padding: 6px 8px;
      border-bottom: 1px solid #e2e8f0;
      font-size: 10px;
    }
    .fin-table tfoot td {
      background: #f8fafc;
      padding: 5px 8px;
      font-size: 10px;
    }
    .fin-total-row td {
      background: #fef3c7 !important;
      border-top: 2px solid #f59e0b !important;
      font-size: 11.5px !important;
      font-weight: 900 !important;
      color: #78350f !important;
    }
    .jornadas-table {
      width: 100%;
      border: 1px solid #cbd5e1;
    }
    .jornadas-table th {
      background: #0f172a;
      color: #ffffff;
      font-size: 9px;
      padding: 6px 5px;
      text-transform: uppercase;
    }
    .jornadas-table td {
      padding: 5px 5px;
      border-bottom: 1px solid #e2e8f0;
      border-right: 1px solid #e2e8f0;
      font-size: 9.5px;
    }
    .row-even { background: #ffffff; }
    .row-odd { background: #f8fafc; }
    .report-card {
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      padding: 10px;
      margin-bottom: 10px;
      background: #ffffff;
    }
    .grid-table {
      width: 100%;
      border: 1px solid #e2e8f0;
      background: #f8fafc;
    }
    .grid-table td {
      padding: 5px 8px;
      border-right: 1px solid #e2e8f0;
      vertical-align: top;
    }
    .lbl-mini {
      font-size: 8px;
      font-weight: 700;
      text-transform: uppercase;
      color: #64748b;
      margin-bottom: 2px;
    }
    .badge-amber {
      background: #f59e0b;
      color: #0f172a;
      font-weight: 900;
      font-size: 9px;
      padding: 2px 6px;
      border-radius: 3px;
    }
    .badge-green {
      background: #ecfdf5;
      color: #047857;
      border: 1px solid #6ee7b7;
      font-weight: 800;
      font-size: 8.5px;
      padding: 2px 6px;
      border-radius: 3px;
      font-family: 'Courier New', Courier, monospace;
    }
  </style>
</head>
<body>

  <!-- ==================== PÁGINA 1: CARÁTULA EJECUTIVA ==================== -->
  <table class="header-bar">
    <tr>
      <td style="width: 45%; vertical-align: middle;">
        ${finalLogoBase64
          ? `<img src="${finalLogoBase64}" alt="Logo" style="max-height: 52px; max-width: 210px; object-fit: contain;" />`
          : `<div style="background: #0f172a; color: #ffffff; padding: 8px 14px; border-radius: 6px; display: inline-block; font-weight: 900; font-size: 14px; letter-spacing: 1px;">GRÚAS SAN PABLO</div>`
        }
      </td>
      <td style="width: 55%; text-align: right; vertical-align: middle; font-size: 9.5px; color: #475569;">
        <div style="font-size: 11.5px; font-weight: 900; color: #0f172a; text-transform: uppercase;">${empresaRazonSocial}</div>
        <div>RUT: <strong class="font-mono text-dark">${empresaRut}</strong></div>
        <div>Giro: ${empresaGiro}</div>
        <div>${empresaDireccion}</div>
      </td>
    </tr>
  </table>

  ${esInformativo ? `
  <div style="background: #0284c7; color: #ffffff; padding: 6px 12px; border-radius: 4px; font-size: 9px; font-weight: 900; letter-spacing: 0.5px; margin-bottom: 8px; text-align: center; text-transform: uppercase;">
    ℹ️ DOCUMENTO DE CONTROL OPERACIONAL INFORMATIVO — NO CONSTITUYE COBRO NI EXIGE EMISIÓN DE FACTURA DTE
  </div>` : ''}

  <table class="title-banner w-full">
    <tr>
      <td style="vertical-align: middle;">
        <div class="font-mono" style="font-size: 8.5px; color: ${esInformativo ? '#7dd3fc' : '#fbbf24'}; font-weight: 800; letter-spacing: 1px; text-transform: uppercase;">
          ${esInformativo ? 'DOCUMENTO INFORMATIVO DE HORAS Y OPERACIONES (SIN EFECTO DE COBRO)' : 'DOCUMENTO DE COBRO CONTRACTUAL Y CONCILIACIÓN'}
        </div>
        <div class="font-mono" style="font-size: 14.5px; font-weight: 900; color: #ffffff;">
          ${esInformativo ? 'ESTADO DE AVANCE INFORMATIVO' : 'ESTADO DE PAGO'} N° ${correlativoEdp} — ${tipoEmisionTexto}
        </div>
        <div class="font-mono" style="font-size: 9.5px; color: #cbd5e1; font-weight: 700; margin-top: 1px;">Folio Sistema: ${numeroEdp}</div>
      </td>
      <td style="text-align: right; vertical-align: middle; font-size: 10px;">
        <div class="font-mono font-bold" style="color: #fcd34d; font-size: 12px;">OT: ${codigoOt}</div>
        ${folioIts ? `<div class="font-mono" style="color: #6ee7b7; font-size: 9.5px;">Respaldo ITS: ${folioIts}</div>` : ''}
        <div style="color: #cbd5e1; font-size: 9.5px;">Fecha Emisión: <strong>${fechaEmision}</strong></div>
      </td>
    </tr>
  </table>

  <!-- Identificación Cliente y Faena -->
  <table class="w-full" style="margin-bottom: 10px;">
    <tr>
      <td class="info-box" style="width: 49%;">
        <span class="section-tag">1. DATOS DEL CLIENTE MANDANTE</span>
        <div class="font-black text-dark" style="font-size: 12px; margin-bottom: 2px;">${clienteNombre}</div>
        <div>RUT: <strong class="font-mono">${clienteRut}</strong></div>
        <div>Contacto: ${proyecto?.contacto_nombre || 'Administración de Obra'}</div>
        <div>Condición de Pago: <strong class="text-dark">${proyecto?.forma_pago || proyecto?.condicion_pago || 'Según Cotización'}</strong></div>
        ${oc_mandante?.numero_oc ? `<div style="margin-top: 3px;">OC / HES Mandante: <strong class="font-mono text-emerald">${oc_mandante.numero_oc}</strong></div>` : ''}
      </td>
      <td style="width: 2%;"></td>
      <td class="info-box" style="width: 49%;">
        <span class="section-tag">2. DATOS DE FAENA Y PERÍODO</span>
        <div class="font-black text-dark" style="font-size: 12px; margin-bottom: 2px;">${obraNombre}</div>
        <div>Ubicación: ${obraDireccion}</div>
        <div>Período Cobro: <strong class="font-mono text-amber">${periodoInicio} al ${periodoFin}</strong></div>
        <div>Ejecutivo Comercial: <strong class="text-dark">${proyecto?.vendedor_nombre || 'Ejecutivo Comercial'}</strong></div>
        ${factura_dte?.factura_numero ? `<div style="margin-top: 3px;">Factura DTE Emitida: <strong class="font-mono text-emerald">N° ${factura_dte.factura_numero}</strong></div>` : ''}
      </td>
    </tr>
  </table>

  <!-- Resumen Operativo de Jornadas / Período Rental (Contrato resumen_operativo_edp) -->
  ${resumenOp.modo_kpi === 'RENTAL' ? `
  <div class="info-box" style="margin-bottom: 10px; border-left: 4px solid #0284c7; background: #f0f9ff;">
    <span class="section-tag" style="color: #0369a1;">RESUMEN DE PERÍODO DE ARRIENDO CORRIDO (MODALIDAD RENTAL — SIN OPERADOR)</span>
    <table class="w-full" style="margin-top: 6px;">
      <tr>
        <td class="kpi-card" style="width: 22%; background: #ffffff;">
          <div class="lbl-mini">Desde</div>
          <div class="font-black font-mono text-dark" style="font-size: 12px;">${periodoInicio}</div>
        </td>
        <td style="width: 2%;"></td>
        <td class="kpi-card" style="width: 22%; background: #ffffff;">
          <div class="lbl-mini">Hasta</div>
          <div class="font-black font-mono text-dark" style="font-size: 12px;">${periodoFin}</div>
        </td>
        <td style="width: 2%;"></td>
        <td class="kpi-card-amber" style="width: 26%;">
          <div class="lbl-mini" style="color: #b45309;">Días Corridos Liquidados</div>
          <div class="font-black font-mono text-amber" style="font-size: 13.5px;">${diasRentalLiquidados} ${diasRentalLiquidados === 1 ? 'DÍA' : 'DÍAS'}</div>
        </td>
        <td style="width: 2%;"></td>
        <td class="kpi-card" style="width: 24%; background: #ffffff;">
          <div class="lbl-mini">Base de Cálculo</div>
          <div class="font-bold text-dark" style="font-size: 11px;">Mes Comercial = 30 días</div>
        </td>
      </tr>
    </table>
  </div>
  ` : (resumenOp.modo_kpi === 'NO_HORARIO' ? `
  <table class="w-full" style="margin-bottom: 10px;">
    <tr>
      <td class="kpi-card" style="width: 28%;">
        <div class="lbl-mini">Días de Servicio en Faena</div>
        <div class="font-black font-mono text-dark" style="font-size: 14px;">${diasNoHorarioLiquidados} ${diasNoHorarioLiquidados === 1 ? 'DÍA' : 'DÍAS'}</div>
      </td>
      <td style="width: 2%;"></td>
      <td class="kpi-card" style="width: 38%;">
        <div class="lbl-mini">Modalidad Contractual</div>
        <div class="font-black font-mono text-dark" style="font-size: 13px;">${sanitizeHtml(resumenOp.etiqueta_modalidad)}</div>
      </td>
      <td style="width: 2%;"></td>
      <td class="kpi-card-amber" style="width: 30%;">
        <div class="lbl-mini" style="color: #b45309;">Respaldo Operativo</div>
        <div class="font-black font-mono text-amber" style="font-size: 12.5px;">${reportsComerciales.length > 0 ? `${reportsComerciales.length} ${reportsComerciales.length === 1 ? 'REGISTRO VALIDADO' : 'REGISTROS VALIDADOS'}` : 'SEGÚN COTIZACIÓN'}</div>
      </td>
    </tr>
  </table>
  ` : `
  <table class="w-full" style="margin-bottom: 10px;">
    <tr>
      <td class="kpi-card" style="width: 24%;">
        <div class="lbl-mini">Jornadas Respaldadas</div>
        <div class="font-black font-mono text-dark" style="font-size: 14px;">${diasUnicosRespaldados} ${diasUnicosRespaldados === 1 ? 'DÍA' : 'DÍAS'}</div>
      </td>
      <td style="width: 2%;"></td>
      <td class="kpi-card" style="width: 40%;">
        <div class="lbl-mini">Desglose Horas (Base + Sobretiempo)</div>
        <div class="font-black font-mono text-dark" style="font-size: 13.5px;">${totalHorasBase.toFixed(1)} HRS BASE + ${totalSobretiempo.toFixed(1)} HRS EXTRA</div>
      </td>
      <td style="width: 2%;"></td>
      <td class="kpi-card-amber" style="width: 32%;">
        <div class="lbl-mini" style="color: #b45309;">Total Horas Facturables</div>
        <div class="font-black font-mono text-amber" style="font-size: 14.5px;">= ${totalHorasFacturables.toFixed(1)} HRS FACTURABLES</div>
      </td>
    </tr>
  </table>
  `)}

  <!-- Cuadro Resumen Financiero -->
  <div style="background: #1e293b; color: #ffffff; padding: 6px 10px; border-radius: 6px 6px 0 0; font-size: 9.5px; font-weight: 800; text-transform: uppercase;">
    <table class="w-full">
      <tr>
        <td style="color: #ffffff;">3. LIQUIDACIÓN FINANCIERA DEL ESTADO DE PAGO</td>
        <td class="text-right font-mono" style="color: #fbbf24;">VALORES EN MONEDA NACIONAL (CLP)</td>
      </tr>
    </table>
  </div>
  <table class="fin-table">
    <thead>
      <tr>
        <th class="text-left">Concepto / Servicio</th>
        <th class="text-center">Unidad</th>
        <th class="text-center">Cantidad</th>
        <th class="text-right">Tarifa Unitaria</th>
        <th class="text-right">Subtotal Neto</th>
      </tr>
    </thead>
    <tbody>
      ${rowsFinancieroHtml}
      ${rowDescuentoHtml}
    </tbody>
    <tfoot class="font-mono">
      ${tieneAcumulativo ? `
      <tr style="background: #f8fafc; color: #0f172a; border-top: 2px solid #0f172a;">
        <td colspan="4" class="text-right font-bold" style="font-size: 9px;">(+) TOTAL ACUMULADO EN OBRA A LA FECHA:</td>
        <td class="text-right font-bold text-dark font-mono">${formatCLP(montoAcumuladoObra)}</td>
      </tr>
      ${rowsEdpsPreviosHtml}
      ` : ''}
      <tr style="background: ${tieneAcumulativo ? '#ecfdf5' : '#ffffff'};">
        <td colspan="4" class="text-right font-bold" style="${tieneAcumulativo ? 'color: #065f46;' : ''}">
          ${tieneAcumulativo ? '(=) LÍQUIDO NETO A FACTURAR EN ESTE PERÍODO:' : 'SUBTOTAL NETO A FACTURAR:'}
        </td>
        <td class="text-right font-bold text-dark font-mono" style="${tieneAcumulativo ? 'color: #065f46; font-size: 11px;' : ''}">${formatCLP(montoNeto)}</td>
      </tr>
      <tr>
        <td colspan="4" class="text-right font-bold">I.V.A. (19%):</td>
        <td class="text-right font-bold text-dark">${formatCLP(montoIva)}</td>
      </tr>
      <tr class="fin-total-row">
        <td colspan="4" class="text-right">TOTAL GENERAL A FACTURAR (BRUTO):</td>
        <td class="text-right">${formatCLP(montoTotal)}</td>
      </tr>
    </tfoot>
  </table>

  ${(edp?.observaciones || edp?.motivo_excepcion) ? `
  <!-- Observaciones del Estado de Pago (INV-EDP-07) -->
  <div class="info-box break-inside-avoid" style="margin-top: 8px; border-left: 3px solid #f59e0b; background: #fffbeb;">
    <span class="section-tag" style="color: #b45309;">OBSERVACIONES DEL ESTADO DE PAGO</span>
    <div style="font-size: 8.5px; color: #1e293b; margin-top: 3px; line-height: 1.35; white-space: pre-wrap;">${sanitizeHtml([edp?.observaciones, edp?.motivo_excepcion ? `Motivo excepción: ${edp.motivo_excepcion}` : null].filter(Boolean).join('\n'))}</div>
  </div>
  ` : ''}

  <!-- Cuadro de Firmas de Aprobación (Circuito 2 Hitos FES Internos) -->
  <div class="info-box break-inside-avoid" style="margin-top: 8px;">
    <span class="section-tag" style="color: #475569;">4. CERTIFICACIÓN Y EMISIÓN DE ESTADO DE PAGO (CIRCUITO FES INTERNO)</span>
    <table class="w-full" style="margin-top: 6px;">
      <tr>
        <td style="width: 50%; text-align: center; vertical-align: bottom; padding: 6px 12px; border-right: 1px dashed #cbd5e1;">
          <div style="min-height: 44px; border-bottom: 1px solid #94a3b8; padding-bottom: 3px; margin-bottom: 3px;">
            ${f1Analista?.codigo_fes ? `
              <div class="font-mono font-bold text-emerald" style="font-size: 8.5px;">✓ EMISIÓN FES (CONTROL GESTIÓN)</div>
              <div style="font-size: 8.5px; color: #0f172a;"><strong>${f1Analista.nombre_firmante}</strong></div>
              <div class="font-mono text-muted" style="font-size: 7.5px;">${f1Analista.codigo_fes}</div>
              <div class="font-mono text-muted" style="font-size: 7.5px;">${formatDateCL(f1Analista.fecha_firma)}</div>
            ` : `
              <div class="font-mono text-muted" style="line-height: 38px; font-size: 8.5px;">V°B° Control de Gestión</div>
            `}
          </div>
          <div class="font-bold text-dark" style="font-size: 9px;">1. Control de Gestión</div>
          <div class="text-muted" style="font-size: 7.5px;">Conciliación de Reports y Emisión FES</div>
        </td>
        <td style="width: 50%; text-align: center; vertical-align: bottom; padding: 6px 12px;">
          <div style="min-height: 44px; border-bottom: 1px solid #94a3b8; padding-bottom: 3px; margin-bottom: 3px;">
            ${(f2Contabilidad?.codigo_fes && tieneFacturaConta) ? `
              <div class="font-mono font-bold text-emerald" style="font-size: 8.5px;">✓ APROBACIÓN FES Y FACTURACIÓN LAUDUS</div>
              <div style="font-size: 8.5px; color: #0f172a;"><strong>${sanitizeHtml(f2Contabilidad.nombre_firmante)}</strong> · Fact. #${sanitizeHtml(foliosContaLimpio)}</div>
              <div class="font-mono text-muted" style="font-size: 7.5px;">${sanitizeHtml(f2Contabilidad.codigo_fes)}</div>
              <div class="font-mono text-muted" style="font-size: 7.5px;">${formatDateCL(f2Contabilidad.fecha_firma)}</div>
            ` : (f2Contabilidad?.codigo_fes ? `
              <div class="font-mono font-bold text-emerald" style="font-size: 8.5px;">✓ APROBADO CONTABILIDAD (FES)</div>
              <div style="font-size: 8.5px; color: #0f172a;"><strong>${sanitizeHtml(f2Contabilidad.nombre_firmante)}</strong> · Autorizado para Facturar</div>
              <div class="font-mono text-muted" style="font-size: 7.5px;">${sanitizeHtml(f2Contabilidad.codigo_fes)}</div>
              <div class="font-mono text-muted" style="font-size: 7.5px;">${formatDateCL(f2Contabilidad.fecha_firma)}</div>
            ` : (tieneFacturaConta ? `
              <div class="font-mono font-bold text-amber" style="font-size: 8.5px; padding-top: 8px;">Factura DTE #${sanitizeHtml(foliosContaLimpio)} Registrada</div>
              <div class="font-mono text-muted" style="font-size: 7.5px;">Pendiente Firma FES Aprobación Contabilidad</div>
            ` : `
              <div class="font-mono text-muted" style="line-height: 38px; font-size: 8.5px;">Pendiente Aprobación FES y Facturación Contabilidad</div>
            `))}
          </div>
          <div class="font-bold text-dark" style="font-size: 9px;">2. Contabilidad y Facturación</div>
          <div class="text-muted" style="font-size: 7.5px;">Emisión Factura Laudus, Carga DTE y Firma FES</div>
        </td>
      </tr>
    </table>
  </div>

  <!-- ==================== HOJA 2: RESUMEN DIARIO DE HORAS FIRMADAS (SOLO PDF) ==================== -->
  ${reportsComerciales.length > 0 ? `
  <div class="page-break" style="padding-top: 4px;">
    <table class="w-full" style="border-bottom: 2px solid #cbd5e1; padding-bottom: 6px; margin-bottom: 10px;">
      <tr>
        <td>
          <div class="font-mono font-black text-dark" style="font-size: 12px; text-transform: uppercase;">RESUMEN DIARIO DE REPORTS FIRMADOS</div>
          <div class="text-muted" style="font-size: 9.5px;">Detalle operativo de jornadas validadas del período (horas firmadas en terreno)</div>
        </td>
        <td class="text-right">
          <span class="font-mono font-bold text-amber" style="background: #fffbeb; border: 1px solid #fcd34d; padding: 3px 8px; border-radius: 4px; font-size: 9.5px;">
            ${numeroEdp} — ${codigoOt}
          </span>
        </td>
      </tr>
    </table>

    <table class="fin-table">
      <thead>
        <tr>
          <th class="text-center" style="width: 9%;">Día</th>
          <th class="text-center" style="width: 12%;">Fecha</th>
          <th class="text-center" style="width: 18%;">Folio Report</th>
          <th class="text-left" style="width: 21%;">Equipo / Patente</th>
          <th class="text-center" style="width: 14%;">Horario</th>
          <th class="text-right" style="width: 12%;">Horas Firmadas</th>
          <th class="text-left" style="width: 14%;">Receptor Mandante</th>
        </tr>
      </thead>
      <tbody>
        ${rowsResumenDiarioHtml}
      </tbody>
      <tfoot class="font-mono">
        <tr class="fin-total-row">
          <td colspan="5" class="text-right">
            TOTAL HORAS FIRMADAS (${reportsOrdenadosHoja2.length} ${reportsOrdenadosHoja2.length === 1 ? 'REPORT' : 'REPORTS'} / ${diasUnicosRespaldados} ${diasUnicosRespaldados === 1 ? 'DÍA' : 'DÍAS'}):
          </td>
          <td class="text-right">${totalHorasFirmadasHoja2.toFixed(1)} hrs</td>
          <td></td>
        </tr>
      </tfoot>
    </table>
  </div>
  ` : ''}

  <!-- ==================== ANEXO: RESPALDOS FIRMADOS ==================== -->
  ${(!omitirAnexoResumenHtml && reportsComerciales.length > 0) ? `
  <div class="page-break" style="padding-top: 4px;">
    <table class="w-full" style="border-bottom: 2px solid #cbd5e1; padding-bottom: 6px; margin-bottom: 10px;">
      <tr>
        <td>
          <div class="font-mono font-black text-dark" style="font-size: 12px; text-transform: uppercase;">ANEXO: COMPROBANTES DE REPORTS DIARIOS Y FIRMAS DIGITALES</div>
          <div class="text-muted" style="font-size: 9.5px;">Evidencia documental inmutable con firmas manuscritas y coordenadas GPS capturadas en terreno</div>
        </td>
        <td class="text-right">
          <span class="font-mono font-bold text-amber" style="background: #fffbeb; border: 1px solid #fcd34d; padding: 3px 8px; border-radius: 4px; font-size: 9.5px;">
            ${numeroEdp} — ${codigoOt}
          </span>
        </td>
      </tr>
    </table>

    <div>
      ${anexosReportsHtml}
    </div>
  </div>
  ` : ''}

</body>
</html>`;
}

/**
 * Compila HTML a Buffer PDF usando el estándar canónico wkhtmltopdf (xvfb-run wkhtmltopdf)
 */
async function compileHtmlWithWkhtmltopdf(htmlContent) {
  const uuid = uuidv4();
  const tmpDir = os.tmpdir();
  const tempHtmlPath = path.join(tmpDir, `edp_${uuid}.html`);
  const tempPdfPath = path.join(tmpDir, `edp_${uuid}.pdf`);

  fs.writeFileSync(tempHtmlPath, htmlContent, 'utf8');

  try {
    await new Promise((resolve, reject) => {
      const isWin = process.platform === 'win32';
      const cmd = isWin
        ? `wkhtmltopdf --enable-local-file-access --load-error-handling ignore --load-media-error-handling ignore --page-size A4 --orientation Portrait --margin-top 10mm --margin-bottom 10mm --margin-left 10mm --margin-right 10mm "${tempHtmlPath}" "${tempPdfPath}"`
        : `xvfb-run -a --server-args="-screen 0 794x1123x24" wkhtmltopdf --enable-local-file-access --load-error-handling ignore --load-media-error-handling ignore --page-size A4 --orientation Portrait --margin-top 10mm --margin-bottom 10mm --margin-left 10mm --margin-right 10mm "${tempHtmlPath}" "${tempPdfPath}"`;

      exec(cmd, { timeout: 30000 }, (error, stdout, stderr) => {
        if (error && !fs.existsSync(tempPdfPath)) {
          console.error('[EDP wkhtmltopdf] Error:', error.message, stderr);
          return reject(new Error('Fallo al compilar EDP con wkhtmltopdf: ' + error.message));
        }
        resolve();
      });
    });

    const pdfBuffer = fs.readFileSync(tempPdfPath);
    return pdfBuffer;
  } finally {
    try { if (fs.existsSync(tempHtmlPath)) fs.unlinkSync(tempHtmlPath); } catch (_) {}
    try { if (fs.existsSync(tempPdfPath)) fs.unlinkSync(tempPdfPath); } catch (_) {}
  }
}

/**
 * Genera el buffer binario del PDF oficial del Estado de Pago mediante wkhtmltopdf
 * y concatena las planas oficiales de cada Report Diario validado (REQ-1198)
 */
async function generarPdfEdpBuffer(data) {
  if (data?.db && data?.proyecto?.id_proyecto && !Number(data.proyecto.horas_mes_minimas)) {
    try {
      const pRes = await data.db.query(`SELECT json_field->'crm_v1' AS crm FROM tpry_proyecto WHERE id_proyecto = $1`, [data.proyecto.id_proyecto]);
      const crm = pRes.rows?.[0]?.crm || {};
      const linMes = Array.isArray(crm.lineas_servicio)
        ? crm.lineas_servicio.find(l => normalizarUnidadCanon(l?.unidad || l?.unidad_cobro || l?.unidad_medida, l) === UNIDADES_CANON.HRS_MES_MIN)
        : null;
      const hMes = Number(parseNumStrict(crm.horas_mes_minimas ?? linMes?.pisoMinimo ?? linMes?.cantidad_horas) ?? 0);
      if (hMes > 0) data.proyecto.horas_mes_minimas = hMes;
    } catch (_) {}
  }
  const excluirAnexos = data?.excluirAnexos !== undefined
    ? Boolean(data.excluirAnexos)
    : (data?.edp?.incluir_anexos_dossier === false);

  let reportsResueltos = (Array.isArray(data?.reports) ? [...data.reports] : [])
    .filter(r => r?.es_reporte_interno !== true);
  if (reportsResueltos.some(r => !r.cliente_firma_canvas_base64 && r.id_doc_firma_cliente)) {
    reportsResueltos = await Promise.all(reportsResueltos.map(async (r) => {
      if (!r.cliente_firma_canvas_base64 && r.id_doc_firma_cliente) {
        const uri = await resolverFotoComoDataUri(r.id_doc_firma_cliente, data?.db);
        if (uri) return { ...r, cliente_firma_canvas_base64: uri };
      }
      return r;
    }));
  }

  const reportesOficiales = reportsResueltos
    .filter(r =>
      r &&
      r.id_reporte_avance &&
      String(r.estado_reporte || '').toUpperCase() !== 'ANULADO' &&
      String(r.estado_reporte || '').toUpperCase() !== 'BORRADOR'
    )
    .sort((a, b) => new Date(a.fecha_reporte || 0) - new Date(b.fecha_reporte || 0) || (Number(a.dia_correlativo || 0) - Number(b.dia_correlativo || 0)));

  if (reportesOficiales.length > 0) {
    const htmlCaratula = buildEdpHtml({
      ...data,
      reports: reportsResueltos,
      omitirAnexoResumenHtml: true
    });
    const caratulaBuffer = await compileHtmlWithWkhtmltopdf(htmlCaratula);
    const masterPdf = await PDFDocument.load(caratulaBuffer);

    // Compilación paralela en lotes de 5 para evitar timeout de Nginx (504) en OTs con 20+ días
    const BATCH_SIZE = 5;
    const repBuffers = [];
    for (let i = 0; i < reportesOficiales.length; i += BATCH_SIZE) {
      const batch = reportesOficiales.slice(i, i + BATCH_SIZE);
      const batchBuffers = await Promise.all(
        batch.map(rep =>
          generarPdfReportDiario({
            report: rep,
            reporte: rep,
            proyecto: data.proyecto,
            db: data.db,
            excluirAnexos,
            codigoFes: rep.codigo_validacion_fes || null
          })
        )
      );
      repBuffers.push(...batchBuffers);
    }

    for (const repBuffer of repBuffers) {
      const repPdf = await PDFDocument.load(repBuffer);
      const copiedPages = await masterPdf.copyPages(repPdf, repPdf.getPageIndices());
      copiedPages.forEach(p => masterPdf.addPage(p));
    }

    return Buffer.from(await masterPdf.save());
  }

  const htmlContent = buildEdpHtml({ ...data, reports: reportsResueltos });
  return await compileHtmlWithWkhtmltopdf(htmlContent);
}

module.exports = {
  generarPdfEdpBuffer,
  buildEdpHtml,
  formatearCondicionPagoCrm
};
