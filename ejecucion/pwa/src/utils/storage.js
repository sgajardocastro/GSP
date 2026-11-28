import api from '@/services/api'

function resolveCleanApiBase() {
  if (typeof window !== 'undefined' && window.location?.pathname) {
    const p = window.location.pathname
    if (p.startsWith('/pwa-gsp-prod') || p.startsWith('/lg-gsp-prod')) {
      return 'https://servidor.leanglobal.cl/lg-gsp-prod/api'
    }
    if (p.startsWith('/pwa-gsp-dev') || p.startsWith('/lg-gsp-dev')) {
      return 'https://servidor.leanglobal.cl/lg-gsp-dev/api'
    }
  }
  return String(
    api.defaults.baseURL ||
      process.env.VUE_APP_API_BASE_URL ||
      'https://servidor.leanglobal.cl/lg-gsp-dev/api'
  ).replace(/\/+$/, '')
}

export function getStorageUrl(idDoc) {
  if (!idDoc) return ''
  const str = String(idDoc).trim()
  if (!str) return ''
  if (
    str.startsWith('http://') ||
    str.startsWith('https://') ||
    str.startsWith('data:') ||
    str.startsWith('blob:') ||
    str.includes('/')
  ) {
    return resolverFotoUrl(str)
  }
  const cleanBase = resolveCleanApiBase().replace(/\/api\/api$/i, '/api')
  return `${cleanBase}/v1/storage/view/${str}`.replace(/\/api\/api\//g, '/api/')
}

export function resolverFotoUrl(f) {
  if (!f) return ''
  if (typeof f === 'number') {
    return getStorageUrl(String(f))
  }
  if (typeof f === 'string') {
    const trimmed = f.trim()
    if (!trimmed) return ''
    if (!isNaN(trimmed) && /^\d+$/.test(trimmed)) {
      return getStorageUrl(trimmed)
    }
  }
  let url = ''
  if (typeof f === 'object') {
    if (typeof f.base64 === 'string' && f.base64.startsWith('data:')) {
      return f.base64
    }
    if (f.id_doc) {
      return getStorageUrl(f.id_doc)
    }
    url = String(f.url || f.url_view || f.src || '').trim()
  } else {
    url = String(f).trim()
  }

  if (!url) return ''
  if (url.startsWith('data:') || url.startsWith('blob:')) return url

  const cleanBase = resolveCleanApiBase().replace(/\/api\/api$/i, '/api')

  if (url.startsWith('https://servidor.leanglobal.cl/api/')) {
    return `${cleanBase}/${url.slice('https://servidor.leanglobal.cl/api/'.length)}`.replace(/\/api\/api\//g, '/api/')
  }
  if (url.startsWith('http://servidor.leanglobal.cl/api/')) {
    return `${cleanBase}/${url.slice('http://servidor.leanglobal.cl/api/'.length)}`.replace(/\/api\/api\//g, '/api/')
  }
  if (url.startsWith('http://') || url.startsWith('https://')) {
    return url.replace(/\/api\/api\//g, '/api/')
  }
  if (url.startsWith('/lg-gsp-prod/api/') || url.startsWith('/lg-gsp-dev/api/')) {
    return `https://servidor.leanglobal.cl${url}`.replace(/\/api\/api\//g, '/api/')
  }
  if (url.startsWith('/api/')) {
    return `${cleanBase}${url.slice(4)}`.replace(/\/api\/api\//g, '/api/')
  }
  if (url.startsWith('/v1/') || url.startsWith('/archivo/')) {
    return `${cleanBase}${url}`.replace(/\/api\/api\//g, '/api/')
  }
  return url
}
