export function resolveAppEnv() {
  if (typeof window !== 'undefined' && window.location && window.location.pathname) {
    const p = window.location.pathname
    if (p.startsWith('/lg-gsp-prod')) return 'prod'
    if (p.startsWith('/lg-gsp-qa')) return 'qa'
    if (p.startsWith('/lg-gsp-dev')) return 'dev'
  }
  const base = String(import.meta.env.BASE_URL || '')
  if (base.includes('lg-gsp-prod')) return 'prod'
  if (base.includes('lg-gsp-qa')) return 'qa'
  return 'dev'
}

export function isJwtPayloadExpired(rawOrEncrypted) {
  if (!rawOrEncrypted || typeof rawOrEncrypted !== 'string') return true
  if (rawOrEncrypted === 'null' || rawOrEncrypted === 'undefined') return true
  const parts = rawOrEncrypted.split('.')
  if (parts.length === 3) {
    try {
      const payload = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')))
      if (payload && payload.exp && Date.now() >= payload.exp * 1000) return true
    } catch (_) {}
  }
  if (typeof localStorage !== 'undefined') {
    const env = resolveAppEnv()
    const envToken = localStorage.getItem(`gsp_token_${env}`)
    if (envToken === rawOrEncrypted) {
      const expTs = Number(localStorage.getItem(`gsp_token_exp_${env}`) || 0)
      if (expTs > 0 && Date.now() >= expTs) return true
    }
  }
  return false
}

export function saveAuthSession(token, user, expiresAt = null) {
  if (typeof localStorage === 'undefined') return
  const env = resolveAppEnv()
  const userJson = JSON.stringify(user || {})
  const expTs = Number(expiresAt) > 0 ? Number(expiresAt) : (Date.now() + 24 * 60 * 60 * 1000)
  if (token) {
    localStorage.setItem(`gsp_token_${env}`, token)
    localStorage.setItem(`gsp_token_exp_${env}`, String(expTs))
    localStorage.setItem('token', token)
  }
  localStorage.setItem(`gsp_user_${env}`, userJson)
  localStorage.setItem('user', userJson)
  localStorage.setItem('gsp_auth_env', env)
}

export function syncActiveEnvSession() {
  if (typeof localStorage === 'undefined') return { token: null, user: null }
  const env = resolveAppEnv()
  const envToken = localStorage.getItem(`gsp_token_${env}`)
  const envUser = localStorage.getItem(`gsp_user_${env}`)

  if (envToken && !isJwtPayloadExpired(envToken)) {
    if (localStorage.getItem('token') !== envToken) {
      localStorage.setItem('token', envToken)
    }
    if (envUser && localStorage.getItem('user') !== envUser) {
      localStorage.setItem('user', envUser)
    }
    localStorage.setItem('gsp_auth_env', env)
    let parsedUser = null
    try { parsedUser = envUser ? JSON.parse(envUser) : null } catch (_) {}
    return { token: envToken, user: parsedUser }
  }

  const taggedEnv = localStorage.getItem('gsp_auth_env')
  const legacyToken = localStorage.getItem('token')
  const legacyUserRaw = localStorage.getItem('user')

  // Si el token plano pertenece explícitamente a OTRO ambiente (ej. prod vs dev), no usarlo aquí
  if (taggedEnv && taggedEnv !== env) {
    return { token: null, user: null }
  }

  if (legacyToken && !isJwtPayloadExpired(legacyToken)) {
    let parsedUser = null
    try { parsedUser = legacyUserRaw ? JSON.parse(legacyUserRaw) : null } catch (_) {}
    return { token: legacyToken, user: parsedUser }
  }

  return { token: null, user: null }
}

export function getAuthToken() {
  return syncActiveEnvSession().token
}

export function clearAuthSession() {
  if (typeof localStorage === 'undefined') return
  const env = resolveAppEnv()
  localStorage.removeItem(`gsp_token_${env}`)
  localStorage.removeItem(`gsp_token_exp_${env}`)
  localStorage.removeItem(`gsp_user_${env}`)
  const taggedEnv = localStorage.getItem('gsp_auth_env')
  if (!taggedEnv || taggedEnv === env) {
    localStorage.removeItem('token')
    localStorage.removeItem('user')
    localStorage.removeItem('gsp_auth_env')
  }
}
