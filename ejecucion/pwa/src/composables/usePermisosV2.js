/**
 * composables/usePermisosV2.js
 *
 * Resolución RBAC estricta y sin ruido para PWA Terreno V2 (SPEC-132 Bloque B.1).
 * Evalúa roles reales y correos autorizados sin fallbacks permisivos en DEV,
 * garantizando que un Operador/Chofer/Rigger puro (GSP_EJEC id_rol = 34)
 * vea cero botones extra en la cabecera, mientras que Patio, Comercial,
 * Taller y Admin vean exactamente sus módulos habilitados.
 */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useUserDetailStore } from '@/store/userDetail'
import { ADMIN_EMAILS, COMERCIAL_EMAILS } from '@/composables/usePermisosCotizador'

export const COTIZADOR_ROLE_IDS_V2 = [1, 32, 35, 36]
export const COTIZADOR_ROLE_KEYWORDS_V2 = [
  'ADMIN',
  'ADM_COM',
  'COMERCIAL',
  'GERENCIA',
  'DIRECTOR',
  'VENTAS'
]

export const PATIO_ROLE_IDS_V2 = [1, 31, 32, 37, 45, 46, 47]
export const PATIO_ROLE_KEYWORDS_V2 = [
  'ADMIN',
  'GSP_PROG',
  'GSP_APROB',
  'COORD',
  'PATIO',
  'TALLER',
  'CONTROL_FLOTA'
]

export const TALLER_ROLE_IDS_V2 = [1, 32, 45, 46, 47]
export const TALLER_ROLE_KEYWORDS_V2 = [
  'ADMIN',
  'TALLER',
  'MANTEN',
  'MECANIC'
]

export const BODEGA_ROLE_IDS_V2 = [1, 32, 48, 49, 50]
export const BODEGA_ROLE_KEYWORDS_V2 = [
  'ADMIN',
  'BODEGA',
  'PANOL',
  'INVENTARIO',
  'ALMACEN'
]

function safeParseJson (raw, fallback) {
  if (!raw) return fallback
  if (typeof raw === 'object') return raw
  if (typeof raw !== 'string') return fallback
  try {
    return JSON.parse(raw)
  } catch {
    return fallback
  }
}

function collectRoleTokens (sourceUd = null) {
  const roleIds = new Set()
  const roleNames = []

  const addRoleId = (val) => {
    const num = Number(val)
    if (Number.isFinite(num) && num > 0) {
      roleIds.add(num)
    }
  }

  const addRoleName = (val) => {
    if (!val) return
    const clean = String(val).trim().toUpperCase()
    if (clean) roleNames.push(clean)
  }

  const ingestRoleItem = (item) => {
    if (item === null || item === undefined) return
    if (typeof item === 'number') {
      addRoleId(item)
      return
    }
    if (typeof item === 'string') {
      const trimmed = item.trim()
      if (/^\d+$/.test(trimmed)) {
        addRoleId(trimmed)
      } else {
        addRoleName(trimmed)
      }
      return
    }
    if (typeof item === 'object') {
      addRoleId(item.id_rol ?? item.ID_ROL ?? item.idRol ?? item.rol_id ?? item.id)
      addRoleName(item.name_rol ?? item.nombre_rol ?? item.NOMBRE_ROL ?? item.rol ?? item.role ?? item.codigo ?? item.codi_rol)
    }
  }

  let perfil = {}
  let storedUd = {}
  let hasAuthoritativeRolesIds = false

  if (typeof localStorage !== 'undefined') {
    perfil = safeParseJson(localStorage.getItem('perfil'), {}) || {}
    const parsedUd = safeParseJson(localStorage.getItem('userDetail'), {}) || {}
    storedUd = parsedUd?.userDetail || parsedUd || {}

    const rawRolesIds = localStorage.getItem('rolesIds')
    if (rawRolesIds !== null) {
      const parsedIds = safeParseJson(rawRolesIds, null)
      if (Array.isArray(parsedIds)) {
        hasAuthoritativeRolesIds = true
        parsedIds.forEach(ingestRoleItem)
      } else if (rawRolesIds.trim()) {
        String(rawRolesIds).split(',').forEach(ingestRoleItem)
      }
    }

    const rawRolesNames = localStorage.getItem('rolesNames')
    if (rawRolesNames !== null) {
      const parsedNames = safeParseJson(rawRolesNames, null)
      if (Array.isArray(parsedNames)) {
        parsedNames.forEach(ingestRoleItem)
      } else if (rawRolesNames.trim()) {
        String(rawRolesNames).split(',').forEach(ingestRoleItem)
      }
    }
  }

  const activeUd = (sourceUd && typeof sourceUd === 'object')
    ? (sourceUd.userDetail || sourceUd)
    : storedUd

  // Solo usar campos sueltos legacy de perfil/userDetail como fallback cuando no exista rolesIds autoritativo
  if (!hasAuthoritativeRolesIds) {
    addRoleId(perfil.ID_ROL ?? perfil.id_rol)
    addRoleName(perfil.NOMBRE_ROL)
    addRoleName(perfil.NOMBRE_PERFIL)
    if (Array.isArray(perfil.roles)) perfil.roles.forEach(ingestRoleItem)
    if (Array.isArray(perfil.rolesIds)) perfil.rolesIds.forEach(ingestRoleItem)
    if (Array.isArray(perfil.rolesNames)) perfil.rolesNames.forEach(ingestRoleItem)

    for (const ud of [storedUd, activeUd]) {
      if (!ud || typeof ud !== 'object') continue
      addRoleId(ud.id_rol ?? ud.ID_ROL)
      addRoleName(ud.nombre_rol ?? ud.name_rol ?? ud.role ?? ud.NOMBRE_ROL ?? ud.nombre_perfil)
      if (Array.isArray(ud.roles)) ud.roles.forEach(ingestRoleItem)
      if (Array.isArray(ud.rolesIds)) ud.rolesIds.forEach(ingestRoleItem)
      if (Array.isArray(ud.rolesNames)) ud.rolesNames.forEach(ingestRoleItem)
      if (Array.isArray(ud.usuarioRoles)) {
        const targetUid = Number(ud.id_user ?? perfil.id_user ?? perfil.ID_USUARIO ?? 0)
        ud.usuarioRoles.forEach((r) => {
          if (r && typeof r === 'object' && r.id_user !== undefined && targetUid > 0) {
            if (Number(r.id_user) !== targetUid) return
          }
          ingestRoleItem(r)
        })
      }
    }
  }

  const email = String(
    activeUd?.email ||
    activeUd?.correo_user ||
    storedUd?.email ||
    storedUd?.correo_user ||
    perfil?.CORREO_USUARIO ||
    perfil?.CORREO ||
    perfil?.USUARIO ||
    perfil?.CODI_USUARIO ||
    activeUd?.codi_user ||
    ''
  ).trim().toLowerCase()

  return {
    email,
    roleIds: Array.from(roleIds),
    roleNames
  }
}

function matchesAnyKeyword (roleNames, keywords) {
  if (!roleNames.length || !keywords.length) return false
  return roleNames.some((name) => keywords.some((kw) => name.includes(kw)))
}

function matchesAnyRoleId (roleIds, allowedIds) {
  if (!roleIds.length || !allowedIds.length) return false
  return roleIds.some((id) => allowedIds.includes(Number(id)))
}

/**
 * Evaluación pura y estricta de permisos V2 para el usuario actual.
 * @param {Object|null} customUserDetail - Objeto userDetail opcional (ej. userDetailStore.userDetail)
 */
export function obtenerPermisosUsuarioV2 (customUserDetail = null) {
  const { email, roleIds, roleNames } = collectRoleTokens(customUserDetail)

  const esEmailAdmin = Boolean(
    email && (
      ADMIN_EMAILS.some((e) => e.toLowerCase() === email) ||
      email.endsWith('@leanglobal.cl')
    )
  )
  const esEmailComercial = Boolean(
    email && COMERCIAL_EMAILS.some((e) => e.toLowerCase() === email)
  )

  const esAdmin = Boolean(
    esEmailAdmin ||
    roleIds.includes(1) ||
    matchesAnyKeyword(roleNames, ['ADMIN'])
  )

  const puedeCotizador = Boolean(
    esAdmin ||
    esEmailComercial ||
    matchesAnyRoleId(roleIds, COTIZADOR_ROLE_IDS_V2) ||
    matchesAnyKeyword(roleNames, COTIZADOR_ROLE_KEYWORDS_V2)
  )

  const puedePatio = Boolean(
    esAdmin ||
    matchesAnyRoleId(roleIds, PATIO_ROLE_IDS_V2) ||
    matchesAnyKeyword(roleNames, PATIO_ROLE_KEYWORDS_V2)
  )

  const puedeTaller = Boolean(
    esAdmin ||
    matchesAnyRoleId(roleIds, TALLER_ROLE_IDS_V2) ||
    matchesAnyKeyword(roleNames, TALLER_ROLE_KEYWORDS_V2)
  )

  const puedeBodega = Boolean(
    esAdmin ||
    matchesAnyRoleId(roleIds, BODEGA_ROLE_IDS_V2) ||
    matchesAnyKeyword(roleNames, BODEGA_ROLE_KEYWORDS_V2)
  )

  const tieneModulosExtra = Boolean(puedePatio || puedeCotizador || puedeTaller || puedeBodega)

  return {
    email,
    roleIds,
    roleNames,
    esAdmin,
    puedeCotizador,
    puedePatio,
    puedeTaller,
    puedeBodega,
    tieneModulosExtra
  }
}

/**
 * Composable reactivo de permisos RBAC para componentes Vue V2.
 */
export function usePermisosV2 () {
  let userDetailStore = null
  try {
    userDetailStore = useUserDetailStore()
  } catch {
    userDetailStore = null
  }

  const storageTick = ref(0)
  const bumpTick = () => { storageTick.value++ }

  onMounted(() => {
    if (typeof window !== 'undefined') {
      window.addEventListener('storage', bumpTick)
      window.addEventListener('focus', bumpTick)
      window.addEventListener('gsp:roles-updated', bumpTick)
    }
  })

  onBeforeUnmount(() => {
    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', bumpTick)
      window.removeEventListener('focus', bumpTick)
      window.removeEventListener('gsp:roles-updated', bumpTick)
    }
  })

  const estadoPermisos = computed(() => {
    // Dependencias reactivas: tick de storage + userDetailStore.userDetail
    void storageTick.value
    const storeUd = userDetailStore ? userDetailStore.userDetail : null
    return obtenerPermisosUsuarioV2(storeUd)
  })

  const esAdmin = computed(() => estadoPermisos.value.esAdmin)
  const puedeCotizador = computed(() => estadoPermisos.value.puedeCotizador)
  const puedePatio = computed(() => estadoPermisos.value.puedePatio)
  const puedeTaller = computed(() => estadoPermisos.value.puedeTaller)
  const puedeBodega = computed(() => estadoPermisos.value.puedeBodega)
  const tieneModulosExtra = computed(() => estadoPermisos.value.tieneModulosExtra)

  return {
    esAdmin,
    puedeCotizador,
    puedePatio,
    puedeTaller,
    puedeBodega,
    tieneModulosExtra,
    refrescarPermisos: bumpTick
  }
}
