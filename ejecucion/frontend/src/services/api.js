import axios from 'axios'
import { navStore } from '../stores/navStore'
import { getAuthToken, clearAuthSession } from '../utils/authSession'

const resolveApiBase = () => {
  if (typeof window !== 'undefined') {
    if (window.location.pathname.startsWith('/lg-gsp-prod')) {
      return 'https://servidor.leanglobal.cl/lg-gsp-prod/api'
    }
    if (window.location.pathname.startsWith('/lg-gsp-dev')) {
      return 'https://servidor.leanglobal.cl/lg-gsp-dev/api'
    }
  }
  return import.meta.env.VITE_API_BASE_URL_CORE || import.meta.env.VITE_API_BASE_URL || 'https://servidor.leanglobal.cl/lg-gsp-dev/api'
}

const apiAxios = axios.create({
  baseURL: resolveApiBase(),
  headers: {
    'Content-Type': 'application/json'
  }
})

// Interceptor: adjunta token aislado por ambiente y user data en cada request
apiAxios.interceptors.request.use((config) => {
  const token = getAuthToken()
  const userRaw = localStorage.getItem('user')
  if (token) {
    config.headers['Authorization'] = `Bearer ${token}`
  }

  // No inyectar _id_empresa en endpoints de servicios genéricos (/servicio/*) para no romper el parser SQL
  const isServicioGenerico = config.url && (config.url.includes('/servicio/') || config.url.includes('servicio/'))
  if (isServicioGenerico || config.params?._bypass_empresa) {
    if (config.params?._bypass_empresa) {
      delete config.params._bypass_empresa
    }
    return config
  }

  // Priorizar navStore.activeEmpresa para que las peticiones se filtren por la empresa seleccionada reactivamente
  const activeEmp = navStore.activeEmpresa !== undefined ? navStore.activeEmpresa : null
  if (activeEmp !== null) {
    config.params = { ...config.params, _id_empresa: activeEmp }
  } else if (userRaw) {
    try {
      const user = JSON.parse(userRaw)
      // Pasar id_empresa como query param de fallback para bypass de dev
      if (user?.id_empresa && !config.params?.id_empresa) {
        config.params = { ...config.params, _id_empresa: user.id_empresa }
      }
    } catch (e) {}
  }
  return config
})

const AUTH_401_CODES = new Set([
  'TOKEN_FALTANTE',
  'TOKEN_NO_DESCIFRABLE',
  'TOKEN_EXPIRADO',
  'TOKEN_FIRMA_INVALIDA',
  'TOKEN_SIN_USUARIO',
  'USUARIO_NO_EXISTE',
  'USUARIO_INACTIVO',
  'NO_AUTENTICADO'
])

apiAxios.interceptors.response.use(
  (response) => response,
  async (error) => {
    const status = error?.response?.status
    let data = error?.response?.data || {}

    if (typeof Blob !== 'undefined' && data instanceof Blob) {
      try {
        const text = await data.text()
        data = JSON.parse(text)
      } catch (_) {
        data = {}
      }
    }

    const code = String(data.code || '').toUpperCase()
    const msg = String(data.message || data.error || '').toLowerCase()

    const esMensajeToken =
      AUTH_401_CODES.has(code) ||
      msg.includes('token expirado') ||
      msg.includes('desencriptar el token') ||
      msg.includes('token jwt válido') ||
      msg.includes('no se proveyó un token') ||
      msg.includes('formato de token inválido') ||
      msg.includes('sesión expirada') ||
      msg.includes('sesión expiró') ||
      msg.includes('tu sesión ha expirado') ||
      msg.includes('no autenticado') ||
      msg.includes('sesión jwt inválida')

    const esFalloJwt =
      (status === 401 && code !== 'PIN_INVALIDO' && esMensajeToken) ||
      (status === 403 && esMensajeToken && code !== 'ROL_NO_AUTORIZADO')

    if (esFalloJwt && typeof window !== 'undefined') {
      const msgAmigable = 'Tu sesión ha expirado. Inicia sesión nuevamente para continuar.'
      error.userMessage = msgAmigable
      if (error?.response?.data && typeof error.response.data === 'object' && !(error.response.data instanceof Blob)) {
        error.response.data.message = msgAmigable
        error.response.data.error = msgAmigable
      }
      clearAuthSession()
      window.dispatchEvent(new Event('auth-change'))
      const p = window.location.pathname || ''
      if (!p.endsWith('/login') && !p.includes('/aprobacion-gerencia') && !p.includes('/firmar-contrato')) {
        const base = String(import.meta.env.BASE_URL || '/').replace(/\/+$/, '')
        const redirect = encodeURIComponent(window.location.pathname + window.location.search)
        window.location.assign(`${base}/login?expired=1&redirect=${redirect}`)
        return new Promise(() => {})
      }
    }
    return Promise.reject(error)
  }
)

const sstAxios = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL_SST || resolveApiBase(),
  headers: {
    'Content-Type': 'application/json'
  }
})

export { apiAxios, sstAxios }
export default apiAxios
