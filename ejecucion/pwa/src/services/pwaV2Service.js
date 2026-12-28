import api from '@/services/api'
import { getCatalogoV2, saveCatalogoV2 } from '@/offline/dbOfflineV2'

const CACHE_KEY_SERVICIOS = 'v2_servicios_ventana'

const EMPRESAS_HOLDING = {
  9: 'Grúas San Pablo',
  7: 'Bestmaq',
  8: 'Logística del Sur',
  11: 'Royal Rental'
}

/**
 * Resuelve cualquier id_doc o ruta relativa (/api/v1/storage/view/..., /api/archivo/ver/...)
 * contra el baseURL real del backend (/lg-gsp-dev/api o /lg-gsp-prod/api), evitando 404 en raíz.
 */
export function resolveBackendUrlV2 (rawPathOrIdDoc, kind = 'storage') {
  if (rawPathOrIdDoc === null || rawPathOrIdDoc === undefined || rawPathOrIdDoc === '') return ''
  const str = String(rawPathOrIdDoc).trim()
  if (!str) return ''
  if (str.startsWith('blob:') || str.startsWith('data:') || /^https?:\/\//i.test(str)) {
    return str
  }

  const apiBase = String(api.defaults.baseURL || 'https://servidor.leanglobal.cl/lg-gsp-dev/api').replace(/\/+$/, '')
  const envRoot = apiBase.replace(/\/api$/i, '')

  if (/^\d+$/.test(str)) {
    return kind === 'archivo'
      ? `${apiBase}/archivo/ver/${str}`
      : `${apiBase}/v1/storage/view/${str}`
  }

  if (str.startsWith('/lg-gsp-')) {
    const originMatch = envRoot.match(/^https?:\/\/[^/]+/i)
    const origin = originMatch ? originMatch[0] : 'https://servidor.leanglobal.cl'
    return `${origin}${str}`
  }

  if (str.startsWith('/api/')) {
    return `${envRoot}${str}`
  }

  const cleanRel = str.startsWith('/') ? str : `/${str}`
  return `${apiBase}${cleanRel}`
}

export function formatYmdLocal (date = new Date()) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function buildRecentDays (daysBack = 3, baseDate = new Date()) {
  const days = []
  const letters = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb']
  const months = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
  for (let i = daysBack; i >= 0; i--) {
    const dt = new Date(baseDate)
    dt.setDate(dt.getDate() - i)
    const ymd = formatYmdLocal(dt)
    days.push({
      ymd,
      shortDay: letters[dt.getDay()],
      dayNum: dt.getDate(),
      label: `${letters[dt.getDay()]} ${dt.getDate()} ${months[dt.getMonth()]}`,
      slash: `${String(dt.getDate()).padStart(2, '0')}/${String(dt.getMonth() + 1).padStart(2, '0')}`,
      isToday: i === 0
    })
  }
  return days
}

export function getUserIdFromStorage () {
  try {
    const perfil = JSON.parse(localStorage.getItem('perfil') || '{}')
    const ud = JSON.parse(localStorage.getItem('userDetail') || '{}')
    return Number(ud.id_user || perfil.id_user || perfil.ID_USUARIO || 0) || null
  } catch {
    return null
  }
}

export function getOperatorNameFromStorage () {
  try {
    const ud = JSON.parse(localStorage.getItem('userDetail') || '{}')
    const full = [ud.name_frst, ud.apellido_pat].filter(Boolean).join(' ').trim()
    if (full) return full
    const perfil = JSON.parse(localStorage.getItem('perfil') || '{}')
    return perfil.NOMBRE || perfil.nombre || 'Operador'
  } catch {
    return 'Operador'
  }
}

function normalizeOtFromBackend (raw, todayYmd, operatorName) {
  const idProyecto = Number(raw.id_proyecto)
  const idEmpresa = Number(raw.id_empresa || raw.id_empresa_empleadora || 9)
  const empresaNombre = raw.empresa_holding || EMPRESAS_HOLDING[idEmpresa] || 'Grúas San Pablo'
  const fechaDesde = raw.fecha_desde ? String(raw.fecha_desde).slice(0, 10) : todayYmd
  const fechaHasta = raw.fecha_hasta ? String(raw.fecha_hasta).slice(0, 10) : todayYmd

  let vigenciaLabel = `Solo hoy ${todayYmd.slice(8, 10)}/${todayYmd.slice(5, 7)}`
  if (fechaDesde !== fechaHasta) {
    vigenciaLabel = `Del ${fechaDesde.slice(8, 10)}/${fechaDesde.slice(5, 7)} al ${fechaHasta.slice(8, 10)}/${fechaHasta.slice(5, 7)}`
  }

  return {
    id_proyecto: idProyecto,
    code: raw.codi_proyecto ? `OT #${raw.codi_proyecto}` : `OT #${idProyecto}`,
    codi_proyecto: raw.codi_proyecto || String(idProyecto),
    id_empresa: idEmpresa,
    id_proyecto_estado: raw.id_proyecto_estado ? Number(raw.id_proyecto_estado) : 5,
    es_preventa_visita: Boolean(raw.es_preventa_visita),
    company: empresaNombre,
    id_empresa_cliente: raw.id_empresa_cliente ? Number(raw.id_empresa_cliente) : null,
    client: raw.cliente_nombre || 'Cliente Mandante',
    cliente_rut: raw.cliente_rut || '',
    faena: raw.faena_nombre || raw.obra_nombre || raw.obra_direccion || 'Faena en terreno',
    obra_direccion: raw.obra_direccion || raw.faena_nombre || '',
    operatorName: raw.operador_nombre || operatorName,
    id_user_operador: raw.id_user_operador ? Number(raw.id_user_operador) : null,
    id_user_rigger: raw.id_user_rigger ? Number(raw.id_user_rigger) : null,
    rigger_nombre: raw.rigger_nombre || null,
    role: raw.rol_operador || 'Operador / Chofer',
    id_equipo: raw.id_equipo ? Number(raw.id_equipo) : null,
    equipment: raw.equipo_nombre || raw.modelo || 'Equipo de Izaje',
    tipo_equipo: raw.tipo_equipo || null,
    plate: raw.patente || 'S/P',
    odometro_acumulado: Number(raw.odometro_acumulado || 0),
    horometro_chasis_acumulado: Number(raw.horometro_chasis_acumulado || 0),
    horometro_grua_acumulado: Number(raw.horometro_grua_acumulado || 0),
    horas_minimas: raw.horas_minimas !== undefined && raw.horas_minimas !== null ? Number(raw.horas_minimas) : null,
    numero_contrato: raw.numero_contrato || null,
    fechaDesde,
    fechaHasta,
    vigenciaLabel,
    schedule: raw.horario || '08:00 - 17:30 hrs',
    token_viaje: raw.token_viaje || null,
    viaje_estado: raw.viaje_estado || { ultimo_inicio: null, ultimo_termino: null, cargas_combustible_count: 0 },
    id_reporte_avance_activo: raw.id_reporte_avance_activo || null,
    tiene_visita_terreno: Boolean(raw.tiene_visita_terreno),
    id_survey_visita: raw.id_survey_visita || null,
    visita_cerrada: Boolean(raw.visita_cerrada),
    tiene_acta_entrega: Boolean(raw.tiene_acta_entrega ?? raw.tiene_acta_rental),
    acta_entrega_cerrada: Boolean(raw.acta_entrega_cerrada ?? raw.acta_cerrada),
    tiene_acta_retiro: Boolean(raw.tiene_acta_retiro),
    acta_retiro_cerrada: Boolean(raw.acta_retiro_cerrada),
    acta_resumen: raw.acta_resumen || null,
    plan_izaje_resumen: raw.plan_izaje_resumen || { firmado: false, folio_plan: null, url_pdf: null },
    ast_hoy: raw.ast_hoy || { completado: false, id_survey: null },
    reports_ventana: raw.reports_ventana || (raw.reportado_hoy
      ? { [todayYmd]: { estado: 'ENVIADO_APP', origen_web: false } }
      : { [todayYmd]: { estado: raw.jornada_en_curso ? 'EN_CURSO' : 'SIN_REPORT', origen_web: false } })
  }
}

export async function fetchServiciosVentanaV2 () {
  const uid = getUserIdFromStorage()
  const todayYmd = formatYmdLocal()
  const operatorName = getOperatorNameFromStorage()

  if (!uid) {
    const cached = await getCatalogoV2(CACHE_KEY_SERVICIOS)
    return Array.isArray(cached) ? cached : []
  }

  // 1) Intentar endpoint aditivo v2 si ya existe en backend; si responde 404, caer a endpoints actuales
  if (typeof navigator === 'undefined' || navigator.onLine) {
    try {
      const v2Res = await api.get('/reports/pwa-v2/servicios-ventana', {
        params: { id_user: uid, dias_atras: 3 },
        timeout: 6000
      })
      if (v2Res?.data?.success && Array.isArray(v2Res.data.ots)) {
        if (v2Res.data.templates_seed) {
          await saveCatalogoV2('v2_templates_seed', v2Res.data.templates_seed)
        }
        const list = v2Res.data.ots.map((r) => normalizeOtFromBackend(r, todayYmd, operatorName))
        await saveCatalogoV2(CACHE_KEY_SERVICIOS, list)
        return list
      }
    } catch {
      // Fallback limpio a endpoints actuales (v1)
    }

    try {
      const [repRes, viajeRes] = await Promise.all([
        api.get('/reports/usuario/pendientes', { params: { id_user: uid } }).catch(() => ({ data: {} })),
        api.get('/viajes/usuario/activo', { params: { id_user: uid } }).catch(() => ({ data: {} }))
      ])

      const map = new Map()
      const pendientes = Array.isArray(repRes?.data?.pendientes) ? repRes.data.pendientes : []
      const concluidos = Array.isArray(repRes?.data?.concluidos) ? repRes.data.concluidos : []
      const viajeActivo = (viajeRes?.data?.activo && viajeRes?.data?.data) ? viajeRes.data.data : null

      for (const p of pendientes) {
        map.set(Number(p.id_proyecto), normalizeOtFromBackend(p, todayYmd, operatorName))
      }
      for (const c of concluidos) {
        const idP = Number(c.id_proyecto)
        if (!map.has(idP)) {
          map.set(idP, normalizeOtFromBackend({ ...c, reportado_hoy: true }, todayYmd, operatorName))
        }
      }
      if (viajeActivo && viajeActivo.id_proyecto) {
        const idP = Number(viajeActivo.id_proyecto)
        if (map.has(idP)) {
          map.get(idP).token_viaje = viajeActivo.token_viaje || null
        } else {
          map.set(idP, normalizeOtFromBackend(viajeActivo, todayYmd, operatorName))
        }
      }

      const list = Array.from(map.values())
      await saveCatalogoV2(CACHE_KEY_SERVICIOS, list)
      return list
    } catch (err) {
      console.warn('[pwaV2Service] Sin red o fallo API, usando caché IndexedDB:', err?.message)
    }
  }

  const cached = await getCatalogoV2(CACHE_KEY_SERVICIOS)
  return Array.isArray(cached) ? cached : []
}
