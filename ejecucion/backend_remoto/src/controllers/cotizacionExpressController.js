const ProyectoModel = require('../models/proyectoModel');
const pool = require('../config/postgresPool');
const { isLineaCobroUnico, normalizarLineaCobroUnico } = require('../utils/lineaCobroUnico');

let motorValorizacion = null;
try {
  motorValorizacion = require('../services/motorValorizacionService');
} catch (_) {
  motorValorizacion = null;
}

const proyecto = new ProyectoModel();

const VALIDEZ_DIAS_ESTANDAR = 5;
const TARIFA_TRASLADO_SUGERIDA = 450000;

const EMPRESAS_HOLDING_DEFAULT = [
  {
    id_empresa: 9,
    codigo: 'GSP',
    nombre_corto: 'Grúas San Pablo',
    razon_social: 'LUIS OMAR GHISELLINI JARA ARRENDAMIENTO DE MAQUINARIAS Y VEHICULOS MOTORIZADOS EN GENERAL E.I.R.L.',
    rut: '52.004.162-1'
  },
  {
    id_empresa: 7,
    codigo: 'BMQ',
    nombre_corto: 'Bestmaq',
    razon_social: 'SOCIEDAD BESTMAQ VENTA DE MAQUINARIA USADA LIMITADA',
    rut: '76.209.534-3'
  },
  {
    id_empresa: 8,
    codigo: 'LDS',
    nombre_corto: 'Logística del Sur',
    razon_social: 'SERVICIOS INTEGRADOS LOGISTICOS DEL SUR LTDA.',
    rut: '76.218.576-8'
  },
  {
    id_empresa: 11,
    codigo: 'RYL',
    nombre_corto: 'Royal Rental',
    razon_social: 'ARRIENDO ROYAL RENTAL LIMITADA',
    rut: '78.254.535-3'
  }
];

// Retrocompatibilidad para V1 (CotizadorExpress.vue antiguo)
const CATALOGO_EQUIPOS_EXPRESS_LEGACY = [
  {
    id: 'GRUAS_TELESCOPICAS',
    nombre: 'Grúas Telescópicas',
    icono: 'MDI',
    subcategoria: 'Grúa Telescópica',
    tipo_servicio: 'GRUAS TELESCOPICAS',
    opciones: [
      { id: 'gt_40', label: '40 TON', capacidad: 40, modelo_ref: 'Liebherr LTM 1040', tarifa_sugerida: 950000, tarifa_hora_sugerida: 105000, horas_min: 9 },
      { id: 'gt_50', label: '50 TON', capacidad: 50, modelo_ref: 'Liebherr LTM 1050 / Tadano ATF 50', tarifa_sugerida: 1200000, tarifa_hora_sugerida: 135000, horas_min: 9 },
      { id: 'gt_70', label: '70 TON', capacidad: 70, modelo_ref: 'Liebherr LTM 1070 / XCMG XCT70', tarifa_sugerida: 1650000, tarifa_hora_sugerida: 180000, horas_min: 9 },
      { id: 'gt_100', label: '100 TON', capacidad: 100, modelo_ref: 'Liebherr LTM 1100 / Tadano ATF 100', tarifa_sugerida: 2400000, tarifa_hora_sugerida: 265000, horas_min: 9 },
      { id: 'gt_150', label: '150 TON', capacidad: 150, modelo_ref: 'Liebherr LTM 1150', tarifa_sugerida: 3400000, tarifa_hora_sugerida: 375000, horas_min: 9 },
      { id: 'gt_220', label: '220 TON', capacidad: 220, modelo_ref: 'Liebherr LTM 1220', tarifa_sugerida: 4800000, tarifa_hora_sugerida: 530000, horas_min: 9 },
      { id: 'gt_250', label: '250 TON', capacidad: 250, modelo_ref: 'XCMG XCA250', tarifa_sugerida: 5500000, tarifa_hora_sugerida: 610000, horas_min: 9 }
    ]
  },
  {
    id: 'CAMIONES_PLUMA',
    nombre: 'Camiones Pluma',
    icono: 'MDI',
    subcategoria: 'Camión Pluma',
    tipo_servicio: 'CAMIONES',
    opciones: [
      { id: 'cp_10', label: '10-12 TON', capacidad: 12, modelo_ref: 'Tremac / International', tarifa_sugerida: 420000, tarifa_hora_sugerida: 48000, horas_min: 9 },
      { id: 'cp_15', label: '15-18 TON', capacidad: 18, modelo_ref: 'Mercedes-Benz / VW Constellation', tarifa_sugerida: 540000, tarifa_hora_sugerida: 60000, horas_min: 9 },
      { id: 'cp_20', label: '20-25 TON', capacidad: 25, modelo_ref: 'Volvo FH / Scania G500', tarifa_sugerida: 680000, tarifa_hora_sugerida: 75000, horas_min: 9 }
    ]
  }
];

const UNIDADES_CANONICAS_CATALOGO = [
  {
    unidad: 'Horas Diarias Minimas',
    label: 'Horas Diarias Mínimas',
    requiere_dias: true,
    requiere_horas_piso: true,
    requiere_meses: false,
    es_cobro_unico: false,
    formula_label: 'Días × Piso Hrs/Día × Tarifa $/Hora'
  },
  {
    unidad: 'Valor Fijo Diario',
    label: 'Valor Fijo Diario (Jornada)',
    requiere_dias: true,
    requiere_horas_piso: false,
    requiere_meses: false,
    es_cobro_unico: false,
    formula_label: 'Días × Tarifa $/Día'
  },
  {
    unidad: 'Valor Fijo',
    label: 'Valor Fijo (Suma Alzada)',
    requiere_dias: false,
    requiere_horas_piso: false,
    requiere_meses: false,
    es_cobro_unico: true,
    formula_label: 'Cobro Único (Cant. = 1 × Valor Neto)'
  },
  {
    unidad: 'Valor Fijo Mensual',
    label: 'Valor Fijo Mensual (30 días)',
    requiere_dias: false,
    requiere_horas_piso: false,
    requiere_meses: true,
    es_cobro_unico: false,
    formula_label: 'Meses × Tarifa $/Mes'
  },
  {
    unidad: 'Horas Mes Minimas',
    label: 'Horas Mes Mínimas (Bolsa 180h)',
    requiere_dias: false,
    requiere_horas_piso: true,
    requiere_meses: true,
    es_cobro_unico: false,
    formula_label: 'Meses × Bolsa Hrs/Mes × Tarifa $/Hora'
  }
];

const formatCLP = (v) => {
  return new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP', minimumFractionDigits: 0 }).format(v || 0);
};

function normalizarUnidadCanon(u) {
  if (motorValorizacion && typeof motorValorizacion.normalizarUnidad === 'function') {
    return motorValorizacion.normalizarUnidad(u);
  }
  const raw = String(u || '').trim().toUpperCase();
  if (!raw) return 'Horas Diarias Minimas';
  if (raw === 'VALOR FIJO' || raw.includes('SUMA ALZADA')) return 'Valor Fijo';
  if (raw === 'VALOR FIJO DIARIO') return 'Valor Fijo Diario';
  if (raw === 'VALOR FIJO SEMANAL') return 'Valor Fijo Semanal';
  if (raw === 'VALOR FIJO MENSUAL') return 'Valor Fijo Mensual';
  if (raw.includes('MES') && raw.includes('HORA')) return 'Horas Mes Minimas';
  if (raw === 'HORA EFECTIVA') return 'Hora Efectiva';
  if (raw.includes('IDA') && (raw.includes('VUELTA') || raw.includes('RETORNO'))) return 'Traslado Ida/Vuelta';
  if (raw.includes('VUELTA') || raw.includes('RETORNO')) return 'Traslado Vuelta';
  if (raw.includes('IDA')) return 'Traslado Ida';
  if (raw.startsWith('TRASLADO') || raw.startsWith('FLETE')) return 'Traslado Ida/Vuelta';
  return 'Horas Diarias Minimas';
}

function calcularSubtotalCanonica(nodo) {
  if (motorValorizacion && typeof motorValorizacion.calcularSubtotalNodo === 'function') {
    return motorValorizacion.calcularSubtotalNodo(nodo);
  }
  const unidad = normalizarUnidadCanon(nodo.unidad);
  const val = Math.max(0, Number(nodo.valor_unitario ?? nodo.valorUnitario ?? 0) || 0);
  if (['Valor Fijo', 'Traslado Ida', 'Traslado Vuelta', 'Traslado Ida/Vuelta'].includes(unidad) || isLineaCobroUnico({ ...nodo, unidad })) {
    return Math.round(val);
  }
  if (unidad === 'Horas Diarias Minimas') {
    const d = Math.max(1, Number(nodo.cantidad_dias ?? nodo.cantidad ?? 1) || 1);
    const h = Math.max(1, Number(nodo.cantidad_horas ?? nodo.piso_minimo_horas ?? nodo.pisoMinimo ?? 9) || 9);
    return Math.round(d * h * val);
  }
  if (unidad === 'Horas Mes Minimas') {
    const m = Math.max(1, Number(nodo.cantidad_meses ?? nodo.cantidad ?? 1) || 1);
    const b = Math.max(1, Number(nodo.cantidad_horas ?? nodo.piso_minimo_horas ?? nodo.pisoMinimo ?? 180) || 180);
    return Math.round(m * b * val);
  }
  if (unidad === 'Valor Fijo Diario') {
    const d = Math.max(1, Number(nodo.cantidad_dias ?? nodo.cantidad ?? 1) || 1);
    return Math.round(d * val);
  }
  if (unidad === 'Valor Fijo Mensual') {
    const m = Math.max(1, Number(nodo.cantidad_meses ?? nodo.cantidad ?? 1) || 1);
    return Math.round(m * val);
  }
  if (unidad === 'Hora Efectiva') {
    const h = Math.max(1, Number(nodo.cantidad_horas ?? nodo.cantidad ?? 1) || 1);
    return Math.round(h * val);
  }
  return Math.round(Math.max(1, Number(nodo.cantidad || 1)) * val);
}

function resolverLineaNegocioYTipoOt(lineaRaw, catUpper, subUpper) {
  const ln = String(lineaRaw || '').trim().toUpperCase();
  if (ln === 'RENTAL' || catUpper === 'PLATAFORMAS' || catUpper === 'RENTAL' || subUpper.includes('PLATAFORMA') || subUpper.includes('ALZAHOMBRE')) {
    return { linea_negocio: 'RENTAL', tipo_ot: 'OT-RENTAL', unidad_default: 'Valor Fijo Diario' };
  }
  if (ln === 'PROFESIONAL' || catUpper === 'PERSONAL CERTIFICADO' || subUpper === 'RIGGER' || subUpper === 'PREVENCIONISTA') {
    return { linea_negocio: 'PROFESIONAL', tipo_ot: 'OT-STAFF', unidad_default: 'Valor Fijo Diario' };
  }
  if (ln === 'TRANSPORTE' || subUpper === 'TRACTOCAMION' || subUpper === 'CAMION PLATAFORMA' || subUpper === 'SEMIREMOLQUE' || subUpper === 'CAMIONETA') {
    return { linea_negocio: 'TRANSPORTE', tipo_ot: 'OT-FLETE', unidad_default: 'Valor Fijo' };
  }
  return { linea_negocio: 'IZAJE', tipo_ot: 'OT-MANIOBRA', unidad_default: 'Horas Diarias Minimas' };
}

function sugerirTarifasPorSubcategoria(catUpper, subUpper) {
  const tonMatch = subUpper.match(/(\d+)\s*TON/);
  const ton = tonMatch ? Number(tonMatch[1]) : 0;

  if (catUpper.includes('GRUA') && ton > 0) {
    if (ton <= 40) return { tarifa_hora: 105000, tarifa_dia: 950000, tarifa_mes: 18500000, horas_min: 9 };
    if (ton <= 55) return { tarifa_hora: 135000, tarifa_dia: 1200000, tarifa_mes: 22000000, horas_min: 9 };
    if (ton <= 75) return { tarifa_hora: 180000, tarifa_dia: 1650000, tarifa_mes: 29500000, horas_min: 9 };
    if (ton <= 100) return { tarifa_hora: 265000, tarifa_dia: 2400000, tarifa_mes: 42000000, horas_min: 9 };
    if (ton <= 150) return { tarifa_hora: 375000, tarifa_dia: 3400000, tarifa_mes: 58000000, horas_min: 9 };
    if (ton <= 220) return { tarifa_hora: 530000, tarifa_dia: 4800000, tarifa_mes: 78000000, horas_min: 9 };
    return { tarifa_hora: 610000, tarifa_dia: 5500000, tarifa_mes: 88000000, horas_min: 9 };
  }
  if (subUpper.includes('PLUMA')) {
    return { tarifa_hora: 60000, tarifa_dia: 540000, tarifa_mes: 9800000, horas_min: 9 };
  }
  if (subUpper.includes('HORQUILLA') || subUpper.includes('MANIPULADOR')) {
    return { tarifa_hora: 45000, tarifa_dia: 380000, tarifa_mes: 4500000, horas_min: 8 };
  }
  if (catUpper === 'PLATAFORMAS' || catUpper === 'RENTAL' || subUpper.includes('PLATAFORMA')) {
    if (subUpper.includes('TIJERA')) {
      return { tarifa_hora: 18000, tarifa_dia: 65000, tarifa_mes: 850000, horas_min: 0 };
    }
    return { tarifa_hora: 28000, tarifa_dia: 95000, tarifa_mes: 1450000, horas_min: 0 };
  }
  if (catUpper === 'PERSONAL CERTIFICADO' || subUpper === 'RIGGER' || subUpper === 'PREVENCIONISTA') {
    return { tarifa_hora: 22000, tarifa_dia: 160000, tarifa_mes: 3200000, horas_min: 9 };
  }
  if (subUpper.includes('CAMIONETA')) {
    return { tarifa_hora: 20000, tarifa_dia: 120000, tarifa_mes: 1800000, horas_min: 0 };
  }
  return { tarifa_hora: 55000, tarifa_dia: 450000, tarifa_mes: 7500000, horas_min: 0 };
}

module.exports = {
  // GET /api/comercial/express/catalogo o /api/proyectos/express/catalogo
  getCatalogo: async (req, res) => {
    try {
      const [empRes, catRes] = await Promise.all([
        pool.query(`
          SELECT id_empresa, name_empresa, razon_social, rut_empresa
          FROM tpar_empresas
          WHERE id_empresa IN (7, 8, 9, 11)
          ORDER BY CASE id_empresa WHEN 9 THEN 1 WHEN 7 THEN 2 WHEN 11 THEN 3 WHEN 8 THEN 4 ELSE 5 END
        `).catch(() => ({ rows: [] })),
        pool.query(`
          SELECT
            c.id_categoria,
            c.nombre_categoria,
            s.id_subcategoria,
            s.nombre_subcategoria,
            COUNT(e.id_equipo)::int AS equipos_activos
          FROM tequ_categoria c
          JOIN tequ_subcategoria s ON s.id_categoria = c.id_categoria
          LEFT JOIN tequ_equipo e ON e.id_subcategoria = s.id_subcategoria
          GROUP BY c.id_categoria, c.nombre_categoria, s.id_subcategoria, s.nombre_subcategoria
          HAVING (
            COUNT(e.id_equipo) > 0
            OR c.id_categoria IN (151, 152)
            OR s.nombre_subcategoria IN ('GRUA 40 TON', 'GRUA 50 TON', 'GRUA 70 TON', 'GRUA 100 TON', 'GRUA 150 TON', 'GRUA 220 TON', 'GRUA 250 TON', 'GRUA 400 TON', 'CAMION PLUMA', 'GRUA HORQUILLA', 'MANIPULADOR TELESCOPICO', 'CAMIONETA')
          )
          ORDER BY c.id_categoria ASC, s.id_subcategoria ASC
        `).catch(() => ({ rows: [] }))
      ]);

      const empresasHolding = empRes.rows.length > 0
        ? empRes.rows.map((r) => {
            const def = EMPRESAS_HOLDING_DEFAULT.find((d) => d.id_empresa === Number(r.id_empresa)) || {};
            return {
              id_empresa: Number(r.id_empresa),
              codigo: def.codigo || 'GSP',
              nombre_corto: def.nombre_corto || r.name_empresa,
              razon_social: r.razon_social || def.razon_social || r.name_empresa,
              rut: r.rut_empresa || def.rut || ''
            };
          })
        : EMPRESAS_HOLDING_DEFAULT;

      const buckets = {
        IZAJE: {
          linea_negocio: 'IZAJE',
          tipo_ot: 'OT-MANIOBRA',
          nombre: 'Izaje y Maniobra Operada',
          descripcion: 'Grúas telescópicas, camiones pluma, horquillas y manipuladores con operador',
          unidad_default: 'Horas Diarias Minimas',
          items: []
        },
        RENTAL: {
          linea_negocio: 'RENTAL',
          tipo_ot: 'OT-RENTAL',
          nombre: 'Plataformas y Rental (Sin Operador)',
          descripcion: 'Plataformas articuladas, telescópicas y tijeras en arriendo seco',
          unidad_default: 'Valor Fijo Diario',
          items: []
        },
        TRANSPORTE: {
          linea_negocio: 'TRANSPORTE',
          tipo_ot: 'OT-FLETE',
          nombre: 'Transporte y Fletes',
          descripcion: 'Tractocamiones, camas bajas, camiones plataforma y camionetas de escolta',
          unidad_default: 'Valor Fijo',
          items: []
        },
        PROFESIONAL: {
          linea_negocio: 'PROFESIONAL',
          tipo_ot: 'OT-STAFF',
          nombre: 'Personal Certificado e Ingeniería',
          descripcion: 'Rigger certificado, prevencionista APR y supervisión técnica',
          unidad_default: 'Valor Fijo Diario',
          items: []
        }
      };

      for (const row of catRes.rows) {
        const catUp = String(row.nombre_categoria || '').trim().toUpperCase();
        const subUp = String(row.nombre_subcategoria || '').trim().toUpperCase();
        if (subUp === 'CUATRIMOTO' || subUp === 'JEEP' || subUp === 'FURGON' || subUp === 'SEMIREMOLQUE') continue;
        const meta = resolverLineaNegocioYTipoOt(null, catUp, subUp);
        const sug = sugerirTarifasPorSubcategoria(catUp, subUp);
        if (buckets[meta.linea_negocio]) {
          buckets[meta.linea_negocio].items.push({
            id_categoria: Number(row.id_categoria),
            tipo_servicio: row.nombre_categoria,
            id_subcategoria: Number(row.id_subcategoria),
            subcategoria: row.nombre_subcategoria,
            equipos_activos: Number(row.equipos_activos || 0),
            unidad_default: meta.unidad_default,
            tarifa_hora_sugerida: sug.tarifa_hora,
            tarifa_dia_sugerida: sug.tarifa_dia,
            tarifa_mes_sugerida: sug.tarifa_mes,
            horas_min_sugeridas: sug.horas_min
          });
        }
      }

      return res.status(200).json({
        success: true,
        empresas_holding: empresasHolding,
        lineas_negocio: Object.values(buckets),
        unidades_canonicas: UNIDADES_CANONICAS_CATALOGO,
        unidades_traslado: ['Traslado Ida/Vuelta', 'Traslado Ida', 'Traslado Vuelta'],
        familias: CATALOGO_EQUIPOS_EXPRESS_LEGACY,
        traslado_sugerido: TARIFA_TRASLADO_SUGERIDA,
        validez_dias_estandar: VALIDEZ_DIAS_ESTANDAR
      });
    } catch (err) {
      console.error('[CotizadorExpress] Error getCatalogo:', err);
      return res.status(500).json({ error: err.message });
    }
  },

  // POST /api/comercial/express/cotizar o /api/proyectos/express/cotizar
  cotizarExpress: async (req, res) => {
    const client = await pool.connect();
    try {
      const {
        id_empresa_emisora = 9,
        id_user: bodyUserId = null,
        cliente = {},
        servicio = {},
        condiciones = {}
      } = req.body || {};

      const idEmisoraNum = [7, 8, 9, 11].includes(Number(id_empresa_emisora))
        ? Number(id_empresa_emisora)
        : 9;

      if (!cliente.nombre || !String(cliente.nombre).trim()) {
        return res.status(400).json({ error: 'El nombre o razón social del cliente mandante es obligatorio.' });
      }
      if (!cliente.telefono || !String(cliente.telefono).trim()) {
        return res.status(400).json({ error: 'El número de teléfono WhatsApp de contacto es obligatorio.' });
      }
      if (!servicio.subcategoria && !servicio.tipo_equipo && !servicio.tipo_servicio) {
        return res.status(400).json({ error: 'Debe seleccionar el equipo o servicio a cotizar.' });
      }

      const userId = Number(req.user?.id_user || bodyUserId || 1) || 1;
      let vendedorNombre = req.user?.nombre || 'Ejecutivo Comercial';
      let vendedorEmail = req.user?.email || req.user?.correo || '';
      let vendedorTelefono = '';

      // Resolución real contra tsec_users (SPEC-132 §C.1)
      try {
        const uRes = await client.query(
          `SELECT id_user, name_frst, apellido_pat, email, movil, json_data
           FROM tsec_users
           WHERE id_user = $1
           LIMIT 1`,
          [userId]
        );
        if (uRes.rowCount > 0) {
          const u = uRes.rows[0];
          const full = [u.name_frst, u.apellido_pat].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
          if (full) vendedorNombre = full;
          if (u.email) vendedorEmail = u.email;
          const jd = (u.json_data && typeof u.json_data === 'object') ? u.json_data : {};
          vendedorTelefono = u.movil || jd.telefono || jd.movil || jd.celular || '';
        }
      } catch (uErr) {
        console.warn('[CotizadorExpress] Aviso consultando tsec_users:', uErr.message);
      }

      let empresaEmisoraNombre = (EMPRESAS_HOLDING_DEFAULT.find((e) => e.id_empresa === idEmisoraNum) || EMPRESAS_HOLDING_DEFAULT[0]).nombre_corto;
      try {
        const empCheck = await client.query('SELECT name_empresa, razon_social FROM tpar_empresas WHERE id_empresa = $1 LIMIT 1', [idEmisoraNum]);
        if (empCheck.rowCount > 0) {
          const def = EMPRESAS_HOLDING_DEFAULT.find((e) => e.id_empresa === idEmisoraNum);
          empresaEmisoraNombre = def?.nombre_corto || empCheck.rows[0].name_empresa || empCheck.rows[0].razon_social;
        }
      } catch (_) {}

      await client.query('BEGIN');

      // 1. Identificar o crear cliente en tpar_empresas
      let resolvedIdCliente = cliente.id_empresa ? Number(cliente.id_empresa) : null;
      const nombreClienteLimpio = String(cliente.nombre).trim();

      if (!resolvedIdCliente) {
        const findEmp = await client.query(
          `SELECT id_empresa, razon_social, rut_empresa
           FROM tpar_empresas
           WHERE LOWER(TRIM(razon_social)) = LOWER(TRIM($1)) OR LOWER(TRIM(name_empresa)) = LOWER(TRIM($1))
           LIMIT 1`,
          [nombreClienteLimpio]
        );

        if (findEmp.rowCount > 0) {
          resolvedIdCliente = findEmp.rows[0].id_empresa;
        } else {
          const rutProv = (cliente.rut && String(cliente.rut).trim()) ? String(cliente.rut).trim() : 'PROV-SIN-RUT';
          const nameCorto = nombreClienteLimpio.slice(0, 44);
          const insEmp = await client.query(
            `INSERT INTO tpar_empresas (
               razon_social, name_empresa, rut_empresa, fono_contacto, flag_externo, json_field
             ) VALUES ($1, $2, $3, $4, true, $5)
             RETURNING id_empresa`,
            [
              nombreClienteLimpio,
              nameCorto,
              rutProv,
              String(cliente.telefono).trim(),
              JSON.stringify({ es_prospecto_express: true, contacto_inicial: cliente.contacto_nombre || '' })
            ]
          );
          resolvedIdCliente = insEmp.rows[0].id_empresa;
        }
      }

      if (resolvedIdCliente && cliente.contacto_nombre) {
        try {
          const contNombre = String(cliente.contacto_nombre).trim();
          const contFono = String(cliente.telefono || '').trim();
          const contMail = String(cliente.email || '').trim();
          const checkCont = await client.query(
            `SELECT id_contacto FROM tpar_contactos
             WHERE id_empresa = $1 AND LOWER(TRIM(nombre)) = LOWER(TRIM($2))
             LIMIT 1`,
            [resolvedIdCliente, contNombre]
          );
          if (checkCont.rowCount === 0) {
            await client.query(
              `INSERT INTO tpar_contactos (id_empresa, nombre, fono, email, cargo)
               VALUES ($1, $2, $3, $4, 'Contacto Comercial')`,
              [resolvedIdCliente, contNombre, contFono, contMail]
            );
          }
        } catch (cErr) {
          console.warn('[CotizadorExpress] Warning guardando contacto:', cErr.message);
        }
      }

      // 2. Generar código transaccional oficial según empresa emisora (GSP-, BMQ-, LDS-, RYL-)
      const codiGenerado = await proyecto.generarCodigoTransaccional(idEmisoraNum, resolvedIdCliente, client);

      // 3. Clasificar categoría/subcategoría y normalizar Unidad de Cobro Canónica (CERO distorsión 9x)
      const esLegacyV1 = !servicio.unidad && servicio.tarifa_dia !== undefined && !servicio.valor_unitario;
      const unidadSolicitada = esLegacyV1
        ? 'Valor Fijo Diario'
        : normalizarUnidadCanon(servicio.unidad || 'Horas Diarias Minimas');

      const esPlumaLegacy = servicio.tipo_equipo === 'CAMIONES_PLUMA' || String(servicio.tipo_equipo || '').toUpperCase().includes('PLUMA');
      const tipoCanonica = String(
        servicio.tipo_servicio ||
        (esPlumaLegacy ? 'CAMIONES' : 'GRUAS TELESCOPICAS')
      ).trim().toUpperCase();
      const subcategoriaCanonica = String(
        servicio.subcategoria ||
        servicio.capacidad_label ||
        servicio.tonelaje ||
        (esPlumaLegacy ? 'CAMION PLUMA' : 'GRUA 70 TON')
      ).trim();

      const metaNegocio = resolverLineaNegocioYTipoOt(servicio.linea_negocio, tipoCanonica, subcategoriaCanonica.toUpperCase());

      const dias = Math.max(1, Number(servicio.cantidad_dias ?? servicio.dias_servicio ?? servicio.cantidad ?? 1) || 1);
      const meses = Math.max(1, Number(servicio.cantidad_meses ?? servicio.meses_servicio ?? servicio.cantidad ?? 1) || 1);
      const horasPisoDia = Math.max(1, Number(servicio.piso_minimo_horas ?? servicio.horas_minimas_dia ?? servicio.cantidad_horas ?? 9) || 9);
      const bolsaHorasMes = Math.max(1, Number(servicio.cantidad_horas ?? servicio.piso_minimo_horas ?? 180) || 180);

      const valorUnitarioRaw = Math.max(
        0,
        Number(
          servicio.valor_unitario !== undefined
            ? servicio.valor_unitario
            : (servicio.tarifa_unitaria !== undefined ? servicio.tarifa_unitaria : (servicio.tarifa_dia || 0))
        ) || 0
      );

      if (valorUnitarioRaw <= 0) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: 'El valor o tarifa unitaria del servicio debe ser mayor a $0.' });
      }

      const uidRaiz = `lin-${Date.now()}-1`;
      const sinOperador = metaNegocio.linea_negocio === 'RENTAL' || Boolean(servicio.sin_operador);
      const descripcionBase = (servicio.descripcion && String(servicio.descripcion).trim())
        ? String(servicio.descripcion).trim()
        : (metaNegocio.linea_negocio === 'RENTAL'
            ? `Arriendo ${subcategoriaCanonica} (Modalidad Rental sin Operador)`
            : (metaNegocio.linea_negocio === 'PROFESIONAL'
                ? `Servicio Profesional ${subcategoriaCanonica} Certificado`
                : (metaNegocio.linea_negocio === 'TRANSPORTE'
                    ? `Servicio de Transporte ${subcategoriaCanonica}`
                    : `Servicio ${subcategoriaCanonica} con Operador Certificado`)));

      let lineaRaiz = {
        _uid: uidRaiz,
        rol_nodo: 'RAIZ',
        linea_servicio: metaNegocio.linea_negocio,
        linea_negocio: metaNegocio.linea_negocio,
        tipo_ot: metaNegocio.tipo_ot,
        id_categoria: servicio.id_categoria ? Number(servicio.id_categoria) : null,
        id_subcategoria: servicio.id_subcategoria ? Number(servicio.id_subcategoria) : null,
        tipo: tipoCanonica,
        subcategoria: subcategoriaCanonica,
        descripcion: descripcionBase,
        unidad: unidadSolicitada,
        sin_operador: sinOperador,
        cantidad: 1,
        cantidad_dias: null,
        cantidad_horas: null,
        cantidad_meses: null,
        pisoMinimo: 0,
        piso_minimo_horas: 0,
        valorUnitario: valorUnitarioRaw,
        valor_unitario: valorUnitarioRaw,
        subtotal: 0,
        subtotal_calculado: 0,
        is_linea_base: true
      };

      let resumenDuracionWsp = '1 Servicio (Valor Fijo)';
      let duracionDiasPlan = 1;

      if (unidadSolicitada === 'Horas Diarias Minimas') {
        lineaRaiz.cantidad = dias;
        lineaRaiz.cantidad_dias = dias;
        lineaRaiz.cantidad_horas = horasPisoDia;
        lineaRaiz.pisoMinimo = horasPisoDia;
        lineaRaiz.piso_minimo_horas = horasPisoDia;
        duracionDiasPlan = dias;
        resumenDuracionWsp = `${dias} día(s) × ${horasPisoDia} hrs mín/día (${formatCLP(valorUnitarioRaw)}/hr)`;
      } else if (unidadSolicitada === 'Valor Fijo Diario') {
        lineaRaiz.cantidad = dias;
        lineaRaiz.cantidad_dias = dias;
        lineaRaiz.cantidad_horas = null;
        lineaRaiz.pisoMinimo = 0;
        lineaRaiz.piso_minimo_horas = 0;
        duracionDiasPlan = dias;
        resumenDuracionWsp = `${dias} día(s) (${formatCLP(valorUnitarioRaw)}/día)`;
      } else if (unidadSolicitada === 'Valor Fijo Mensual') {
        lineaRaiz.cantidad = meses;
        lineaRaiz.cantidad_meses = meses;
        lineaRaiz.pisoMinimo = 0;
        lineaRaiz.piso_minimo_horas = 0;
        duracionDiasPlan = meses * 30;
        resumenDuracionWsp = `${meses} mes(es) (${formatCLP(valorUnitarioRaw)}/mes)`;
      } else if (unidadSolicitada === 'Horas Mes Minimas') {
        lineaRaiz.cantidad = meses;
        lineaRaiz.cantidad_meses = meses;
        lineaRaiz.cantidad_horas = bolsaHorasMes;
        lineaRaiz.pisoMinimo = bolsaHorasMes;
        lineaRaiz.piso_minimo_horas = bolsaHorasMes;
        duracionDiasPlan = meses * 30;
        resumenDuracionWsp = `${meses} mes(es) × ${bolsaHorasMes} hrs/mes (${formatCLP(valorUnitarioRaw)}/hr)`;
      } else {
        // Valor Fijo (Suma Alzada — SPEC-128 cantidad = 1 inmutable)
        lineaRaiz = normalizarLineaCobroUnico({
          ...lineaRaiz,
          unidad: 'Valor Fijo'
        });
        duracionDiasPlan = Math.max(1, Number(servicio.dias_servicio || 1));
        resumenDuracionWsp = `1 Servicio a Suma Alzada (${formatCLP(valorUnitarioRaw)})`;
      }

      const subtotalPrincipal = calcularSubtotalCanonica(lineaRaiz);
      lineaRaiz.subtotal = subtotalPrincipal;
      lineaRaiz.subtotal_calculado = subtotalPrincipal;

      const lineasServicio = [lineaRaiz];

      let subtotalTraslado = 0;
      let lineaTraslado = null;
      if (Boolean(servicio.incluye_traslado)) {
        const valorFlete = Math.max(0, Number(servicio.valor_traslado ?? TARIFA_TRASLADO_SUGERIDA) || 0);
        if (valorFlete > 0) {
          const unidadTrasladoCanon = normalizarUnidadCanon(servicio.unidad_traslado || 'Traslado Ida/Vuelta');
          const uidTraslado = `lin-${Date.now()}-2`;
          const glosaTramo = unidadTrasladoCanon === 'Traslado Ida'
            ? 'Movilización a Faena (Solo Ida)'
            : (unidadTrasladoCanon === 'Traslado Vuelta'
                ? 'Desmovilización / Retiro desde Faena (Solo Vuelta)'
                : 'Movilización y Desmovilización Ida y Vuelta Faena');

          lineaTraslado = normalizarLineaCobroUnico({
            _uid: uidTraslado,
            uid_padre: uidRaiz,
            rol_nodo: 'TRASLADO',
            linea_servicio: metaNegocio.linea_negocio,
            linea_negocio: metaNegocio.linea_negocio,
            tipo_ot: metaNegocio.tipo_ot,
            tipo: 'TRASLADOS',
            subcategoria: 'Flete / Movilización',
            descripcion: glosaTramo,
            unidad: unidadTrasladoCanon === 'Traslado Vuelta' ? 'TRASLADO RETORNO' : unidadTrasladoCanon.toUpperCase(),
            cantidad: 1,
            valorUnitario: valorFlete,
            valor_unitario: valorFlete,
            subtotal: valorFlete,
            subtotal_calculado: valorFlete,
            is_linea_base: true
          });
          subtotalTraslado = calcularSubtotalCanonica(lineaTraslado);
          lineaTraslado.subtotal = subtotalTraslado;
          lineaTraslado.subtotal_calculado = subtotalTraslado;
          lineasServicio.push(lineaTraslado);
        }
      }

      const totalNeto = subtotalPrincipal + subtotalTraslado;

      // 4. Fechas normalizadas (H-01: fecha_plan_fin >= fecha_plan_ini)
      const normalizarIso = (val) => {
        if (!val) return null;
        const m = String(val).trim().match(/^(20(?:2[4-9]|3[0-5])-\d{2}-\d{2})/);
        return m ? m[1] : null;
      };
      const fechaIni = normalizarIso(servicio.fecha_estimada_inicio || servicio.fecha_plan_ini) || new Date().toISOString().slice(0, 10);
      let fechaFin = normalizarIso(servicio.fecha_estimada_termino || servicio.fecha_plan_fin);
      if (fechaIni && !fechaFin) {
        const dBase = new Date(`${fechaIni}T12:00:00Z`);
        if (!isNaN(dBase.getTime())) {
          dBase.setUTCDate(dBase.getUTCDate() + Math.max(0, duracionDiasPlan - 1));
          fechaFin = dBase.toISOString().slice(0, 10);
        } else {
          fechaFin = fechaIni;
        }
      }
      if (fechaIni && fechaFin && fechaFin < fechaIni) {
        fechaFin = fechaIni;
      }

      // 5. Viáticos formato V2_3_INDICADORES (REQ-1111) con Dual-Write limpio
      const viatIn = condiciones.viaticos_v2 || {};
      const viatTraslado = viatIn.traslado === 'SAN_PABLO' ? 'SAN_PABLO' : 'CLIENTE';
      const viatAlimentacion = viatIn.alimentacion === 'SAN_PABLO' ? 'SAN_PABLO' : 'CLIENTE';
      const viatAlojamiento = viatIn.alojamiento === 'SAN_PABLO' ? 'SAN_PABLO' : 'CLIENTE';

      const obsCotizacion = (servicio.observaciones_cotizacion && String(servicio.observaciones_cotizacion).trim())
        ? String(servicio.observaciones_cotizacion).trim()
        : null;

      const ubicacionLimpia = [cliente.obra_nombre, cliente.obra_comuna]
        .map((s) => String(s || '').trim())
        .filter(Boolean)
        .join(', ') || 'Faena';

      const jsonField = {
        crm_v1: {
          origen: 'PWA_EXPRESS_V2',
          linea_servicio_principal: metaNegocio.linea_negocio,
          tipo_ot: metaNegocio.tipo_ot,
          id_vendedor: userId,
          vendedor_nombre: vendedorNombre,
          vendedor_email: vendedorEmail,
          vendedor_telefono: vendedorTelefono,
          contacto_nombre: cliente.contacto_nombre || '',
          contacto_telefono: cliente.telefono || '',
          contacto_email: cliente.email || '',
          contacto_correo: cliente.email || '',
          obra_nombre: cliente.obra_nombre || '',
          obra_ciudad: cliente.obra_comuna || '',
          obra_direccion: ubicacionLimpia,
          detalle_servicio: descripcionBase,
          observaciones_cotizacion: obsCotizacion || '',
          fecha_hora_inicio: `${fechaIni}T08:00`,
          fecha_hora_termino: `${fechaFin || fechaIni}T18:00`,
          lineas_servicio: lineasServicio,
          total_neto: totalNeto,
          moneda: condiciones.moneda || 'CLP',
          validez_dias: Number(condiciones.validez_dias) || VALIDEZ_DIAS_ESTANDAR,
          condicion_servicio: condiciones.condicion_servicio || 'Programado',
          cliente_pone_combustible: Boolean(condiciones.cliente_pone_combustible),
          requiere_rigger: Boolean(condiciones.requiere_rigger),
          formato_viaticos: 'V2_3_INDICADORES',
          viaticos_v2: {
            traslado: viatTraslado,
            alimentacion: viatAlimentacion,
            alojamiento: viatAlojamiento
          },
          pensiones: {
            traslado_costeado: viatTraslado,
            alojamiento_costeado: viatAlojamiento,
            desayuno_costeado: viatAlimentacion,
            almuerzo_costeado: viatAlimentacion,
            cena_costeado: viatAlimentacion
          },
          cotizaciones_historicas: []
        },
        ejecucion_v1: {
          subtab_activa: 'comercial'
        }
      };

      const nombreProyectoFinal = cliente.obra_nombre
        ? `${nombreClienteLimpio} - ${ubicacionLimpia}`
        : `${nombreClienteLimpio} (${subcategoriaCanonica})`;

      // 6. Insertar en tpry_proyecto con SAVEPOINT para columnas opcionales
      let proyectoCreado = null;
      await client.query('SAVEPOINT sp_ins_pry_full');
      try {
        const insPry = await client.query(
          `INSERT INTO tpry_proyecto (
             id_empresa,
             nombre_proyecto,
             codi_proyecto,
             id_empresa_cliente,
             id_proyecto_tipo,
             id_proyecto_estado,
             fecha_plan_ini,
             fecha_plan_fin,
             duracion_plan,
             objetivo_proyecto,
             observacion_proyecto,
             observaciones_cotizacion,
             id_usuario_creacion,
             fecha_creacion,
             json_field
           ) VALUES (
             $1, $2, $3, $4, 1, 2, $5, $6, $7, $8, $9, $10, $11, NOW(), $12
           ) RETURNING *`,
          [
            idEmisoraNum,
            nombreProyectoFinal,
            codiGenerado,
            resolvedIdCliente,
            fechaIni,
            fechaFin,
            duracionDiasPlan,
            descripcionBase,
            null,
            obsCotizacion,
            userId,
            jsonField
          ]
        );
        proyectoCreado = insPry.rows[0];
        await client.query('RELEASE SAVEPOINT sp_ins_pry_full');
      } catch (colErr) {
        await client.query('ROLLBACK TO SAVEPOINT sp_ins_pry_full');
        const insFallback = await client.query(
          `INSERT INTO tpry_proyecto (
             id_empresa,
             nombre_proyecto,
             codi_proyecto,
             id_empresa_cliente,
             id_proyecto_tipo,
             id_proyecto_estado,
             fecha_plan_ini,
             duracion_plan,
             objetivo_proyecto,
             observacion_proyecto,
             id_usuario_creacion,
             fecha_creacion,
             json_field
           ) VALUES (
             $1, $2, $3, $4, 1, 2, $5, $6, $7, $8, $9, NOW(), $10
           ) RETURNING *`,
          [
            idEmisoraNum,
            nombreProyectoFinal,
            codiGenerado,
            resolvedIdCliente,
            fechaIni,
            duracionDiasPlan,
            descripcionBase,
            obsCotizacion,
            userId,
            jsonField
          ]
        );
        proyectoCreado = insFallback.rows[0];
      }

      // 7. Persistir líneas normalizadas en tabla relacional tpry_linea_servicio (SPEC-130 / SPEC-132 §C.1)
      await client.query('SAVEPOINT sp_ins_linea_rel');
      try {
        const insRaiz = await client.query(
          `INSERT INTO tpry_linea_servicio (
             id_proyecto,
             id_linea_servicio_padre,
             linea_negocio,
             tipo_ot,
             rol_nodo,
             id_categoria,
             id_subcategoria,
             subcategoria,
             descripcion,
             unidad,
             cantidad,
             cantidad_dias,
             cantidad_horas,
             cantidad_meses,
             piso_minimo_horas,
             valor_unitario,
             subtotal,
             incluido_en_tarifa,
             es_apoyo_operativo,
             metadata_json,
             id_user_creacion,
             orden
           ) VALUES (
             $1, NULL, $2, $3, 'RAIZ', $4, $5, $6, $7, $8,
             $9, $10, $11, $12, $13, $14, $15, false, false, $16::jsonb, $17, 1
           ) RETURNING id_linea_servicio`,
          [
            proyectoCreado.id_proyecto,
            metaNegocio.linea_negocio,
            metaNegocio.tipo_ot,
            lineaRaiz.id_categoria,
            lineaRaiz.id_subcategoria,
            lineaRaiz.subcategoria,
            lineaRaiz.descripcion,
            unidadSolicitada,
            Number(lineaRaiz.cantidad || 1),
            lineaRaiz.cantidad_dias,
            lineaRaiz.cantidad_horas,
            lineaRaiz.cantidad_meses,
            Number(lineaRaiz.piso_minimo_horas || 0),
            Number(lineaRaiz.valor_unitario || 0),
            subtotalPrincipal,
            JSON.stringify({ uid_linea_comercial: uidRaiz, origen: 'PWA_EXPRESS_V2', sin_operador: sinOperador }),
            userId
          ]
        );
        const idLineaPadre = insRaiz.rows[0]?.id_linea_servicio || null;

        if (lineaTraslado) {
          const unidadTrasRel = normalizarUnidadCanon(servicio.unidad_traslado || 'Traslado Ida/Vuelta');
          await client.query(
            `INSERT INTO tpry_linea_servicio (
               id_proyecto,
               id_linea_servicio_padre,
               linea_negocio,
               tipo_ot,
               rol_nodo,
               subcategoria,
               descripcion,
               unidad,
               cantidad,
               cantidad_dias,
               cantidad_horas,
               cantidad_meses,
               piso_minimo_horas,
               valor_unitario,
               subtotal,
               incluido_en_tarifa,
               es_apoyo_operativo,
               metadata_json,
               id_user_creacion,
               orden
             ) VALUES (
               $1, $2, $3, $4, 'TRASLADO', $5, $6, $7,
               1, NULL, NULL, NULL, 0, $8, $9, false, false, $10::jsonb, $11, 2
             )`,
            [
              proyectoCreado.id_proyecto,
              idLineaPadre,
              metaNegocio.linea_negocio,
              metaNegocio.tipo_ot,
              lineaTraslado.subcategoria,
              lineaTraslado.descripcion,
              unidadTrasRel,
              Number(lineaTraslado.valor_unitario || 0),
              subtotalTraslado,
              JSON.stringify({ uid_linea_comercial: lineaTraslado._uid, uid_padre: uidRaiz, origen: 'PWA_EXPRESS_V2' }),
              userId
            ]
          );
        }
        await client.query('RELEASE SAVEPOINT sp_ins_linea_rel');
      } catch (relErr) {
        await client.query('ROLLBACK TO SAVEPOINT sp_ins_linea_rel');
        console.warn('[CotizadorExpress] Aviso tpry_linea_servicio no disponible en este esquema:', relErr.message);
      }

      await client.query('COMMIT');

      // 8. Compilar PDF Oficial mediante generarCotizacionVersion y marcar V1 como ENVIADA
      let cotizRes = null;
      try {
        cotizRes = await proyecto.generarCotizacionVersion(proyectoCreado.id_proyecto, totalNeto);
        // Alinear estado_vigencia de V1 con id_proyecto_estado = 2 (Cotización Enviada)
        await pool.query(
          `UPDATE tpry_proyecto
           SET json_field = jsonb_set(
             jsonb_set(
               json_field,
               '{crm_v1,version_cotizacion_vigente_operaciones}',
               '1'::jsonb,
               true
             ),
             '{crm_v1,cotizaciones_historicas,0,estado_vigencia}',
             '"ENVIADA"'::jsonb,
             true
           )
           WHERE id_proyecto = $1
             AND jsonb_typeof(json_field->'crm_v1'->'cotizaciones_historicas') = 'array'
             AND jsonb_array_length(json_field->'crm_v1'->'cotizaciones_historicas') > 0`,
          [proyectoCreado.id_proyecto]
        ).catch(() => {});
      } catch (pdfErr) {
        console.error('[CotizadorExpress] Error al generar PDF oficial:', pdfErr);
      }

      const pdfUrl = cotizRes?.cotizacion?.url || null;
      const baseUrl = process.env.APP_BASE_URL || 'https://servidor.leanglobal.cl';
      const envPrefix = (process.env.APP_ENV === 'prod' || process.env.DB_SCHEMA === 'sch_leangsp_prod') ? '/lg-gsp-prod' : '/lg-gsp-dev';
      const pdfFullUrl = pdfUrl
        ? (pdfUrl.startsWith('http') ? pdfUrl : `${baseUrl}${pdfUrl.startsWith('/lg-gsp') ? '' : envPrefix}${pdfUrl}`)
        : '';

      // 8. Construir Enlace Directo de WhatsApp (con candado Sandbox DEV)

      // 9. Enlace directo de WhatsApp con empresa emisora real + candado Sandbox DEV
      const isProdEnv = process.env.APP_ENV === 'prod' || process.env.NODE_ENV === 'production' || process.env.DB_SCHEMA === 'sch_leangsp_prod';
      const rawPhone = String(cliente.telefono || '').replace(/\D/g, '');
      const phoneCliente = rawPhone.startsWith('56') ? rawPhone : `56${rawPhone}`;
      const devPhoneRaw = String(process.env.DEV_REDIRECT_PHONE || '56936483259').replace(/\D/g, '');
      const phoneFinal = isProdEnv ? phoneCliente : (devPhoneRaw.startsWith('56') ? devPhoneRaw : `56${devPhoneRaw}`);

      const textoWsp =
`Estimado/a ${cliente.contacto_nombre || cliente.nombre},

Junto con saludar, le compartimos la Cotización Formal *${codiGenerado}* de *${empresaEmisoraNombre}* para el servicio de *${subcategoriaCanonica}* en *${ubicacionLimpia}*.

Descarga del Presupuesto Oficial (PDF):
${pdfFullUrl}

• Modalidad contratada: ${resumenDuracionWsp}${subtotalTraslado > 0 ? `\n• Movilización / Traslado: ${formatCLP(subtotalTraslado)}` : ''}
• Total Neto: ${formatCLP(totalNeto)} + IVA
• Validez de la oferta: ${Number(condiciones.validez_dias) || VALIDEZ_DIAS_ESTANDAR} días hábiles.

Quedamos a su entera disposición para coordinar los aspectos operativos.

Atentamente,
*${vendedorNombre}*
*${empresaEmisoraNombre}*`;

      const whatsappShareLink = `https://wa.me/${phoneFinal}?text=${encodeURIComponent(textoWsp)}`;

      return res.status(201).json({
        success: true,
        message: 'Cotización express emitida exitosamente',
        id_proyecto: proyectoCreado.id_proyecto,
        codi_proyecto: codiGenerado,
        id_empresa_emisora: idEmisoraNum,
        empresa_emisora: empresaEmisoraNombre,
        unidad_canonica: lineaRaiz.unidad,
        subtotal_servicio: subtotalPrincipal,
        subtotal_traslado: subtotalTraslado,
        pdf_url: pdfUrl,
        pdf_full_url: pdfFullUrl,
        whatsapp_share_link: whatsappShareLink,
        total_neto: totalNeto,
        total_iva: Math.round(totalNeto * 0.19),
        total_general: Math.round(totalNeto * 1.19),
        cotizacion: cotizRes?.cotizacion || null
      });
    } catch (err) {
      try { await client.query('ROLLBACK'); } catch (_) {}
      console.error('[CotizadorExpress] Error fatal en cotizarExpress:', err);
      return res.status(500).json({ error: err.message });
    } finally {
      client.release();
    }
  }
};
