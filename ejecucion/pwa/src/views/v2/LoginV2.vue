<template>
  <div class="min-h-screen bg-[#F4F6FA] flex flex-col justify-center py-10 px-4 relative">
    <!-- Píldora de estado de red (esquina superior derecha) -->
    <div class="absolute top-4 right-4 z-20">
      <div
        class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold shadow-sm"
        :class="isOnline ? 'bg-[#DCFCE7] text-[#006E2D]' : 'bg-[#FEF3C7] text-[#904D00]'"
      >
        <span class="w-2 h-2 rounded-full" :class="isOnline ? 'bg-[#006E2D]' : 'bg-[#904D00]'" />
        {{ isOnline ? 'En línea' : 'Sin señal' }}
      </div>
    </div>

    <div class="mx-auto w-full max-w-md">
      <img
        class="mx-auto h-12 w-auto object-contain"
        src="@/assets/logo-sanpablo.png"
        alt="Grúas San Pablo"
      />
      <h1 class="mt-4 text-center text-2xl font-black text-[#161E70] tracking-tight">
        Operación en Terreno
      </h1>
      <p class="mt-1 text-center text-xs text-[#464651] font-medium px-2">
        Holding Grúas San Pablo · Bestmaq · Logística del Sur · Royal Rental
      </p>
    </div>

    <div class="mt-6 mx-auto w-full max-w-md">
      <div class="bg-white py-7 px-5 shadow-sm rounded-2xl border border-[#CBD5E1] flex flex-col gap-5">
        <!-- Alerta sin conexión sin sesión previa -->
        <div
          v-if="!isOnline && !tieneSesionLocal"
          class="p-3.5 rounded-xl bg-[#FEE2E2] text-[#991B1B] text-xs font-bold flex items-center gap-2"
        >
          <v-icon icon="mdi-alert-circle" size="small" />
          <span>Estás sin conexión y no hay sesión previa guardada. Conéctate a internet para el primer acceso.</span>
        </div>

        <!-- Alerta sin conexión con sesión previa -->
        <div
          v-if="!isOnline && tieneSesionLocal"
          class="p-3.5 rounded-xl bg-[#DBEAFE] text-[#00174B] text-xs font-bold flex items-center gap-2"
        >
          <v-icon icon="mdi-information" size="small" />
          <span>Sin señal de red. Detectamos una sesión previa guardada; puedes ingresar directamente.</span>
        </div>

        <!-- Error de autenticación -->
        <div
          v-if="errorLogin"
          role="alert"
          class="p-3.5 rounded-xl bg-[#FEE2E2] border border-[#FCA5A5] text-[#991B1B] text-xs font-extrabold"
        >
          {{ errorLogin }}
        </div>

        <!-- Acceso Corporativo Único: Botón Oficial Google (Opción A — sin popups manuales ni URIs extra) -->
        <div v-if="isOnline" class="flex flex-col items-center gap-3 w-full">
          <div class="text-[11px] font-extrabold text-[#464651] uppercase tracking-wider text-center">
            Acceso Corporativo Google
          </div>

          <div
            ref="googleBtnRef"
            class="w-[280px] min-h-[44px] flex items-center justify-center overflow-visible"
            style="width: 280px; min-height: 44px; margin: 0 auto;"
          />

          <div v-if="cargandoBotonGoogle && !loading" class="flex items-center gap-2 text-xs font-bold text-[#64748B]">
            <v-progress-circular indeterminate size="16" width="2" color="#161E70" />
            <span>Cargando botón de Google...</span>
          </div>

          <button
            v-if="falloCargaGoogle && !loading"
            type="button"
            class="px-4 py-2 rounded-xl bg-[#EEF1FA] border border-[#CBD5E1] text-xs font-extrabold text-[#161E70] cursor-pointer"
            @click="reintentarCargaGoogle"
          >
            Reintentar cargar acceso Google
          </button>

          <div v-if="loading" class="flex items-center gap-2 text-xs font-bold text-[#161E70]">
            <v-progress-circular indeterminate size="18" width="2" color="#161E70" />
            <span>Validando cuenta corporativa...</span>
          </div>

          <p class="text-[11px] text-[#464651] text-center font-semibold leading-relaxed px-2">
            Ingreso oficial con tu cuenta Google corporativa (<strong class="text-[#161E70]">@arriendosanpablo.cl</strong> o autorizada).
          </p>
        </div>

        <!-- Botón acceso offline directo si hay sesión previa -->
        <button
          v-if="!isOnline && tieneSesionLocal"
          type="button"
          class="w-full bg-[#E8681A] hover:bg-[#d05c15] text-white font-extrabold py-3.5 px-4 rounded-2xl min-h-[52px] shadow-sm text-sm flex items-center justify-center gap-2"
          @click="entrarOfflineDirecto"
        >
          <v-icon icon="mdi-wifi-off" size="small" />
          <span>Continuar con Sesión Offline Guardada</span>
        </button>

      </div>

      <div class="mt-5 text-center">
        <span class="inline-flex items-center px-2.5 py-1 rounded-full bg-white border border-[#CBD5E1] text-[11px] font-extrabold font-mono text-[#161E70] shadow-xs">
          Versión {{ appVersion }}
        </span>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted, computed } from 'vue'
import { useRouter } from 'vue-router'
import { useNetworkStatus } from '@/composables/useNetworkStatus'
import apiAxios from '@/services/api'
import { useUserDetailStore } from '@/store/userDetail'
import useProfileStore from '@/store/profile'
import { fetchServiciosVentanaV2 } from '@/services/pwaV2Service'
import pkg from '../../../package.json'

const appVersion = `v${pkg.version || '2.0.0'}`

const router = useRouter()
const userDetailStore = useUserDetailStore()
const profileStore = useProfileStore()
const { isOnline } = useNetworkStatus()

const loading = ref(false)
const errorLogin = ref('')
const cargandoBotonGoogle = ref(true)
const falloCargaGoogle = ref(false)
const googleBtnRef = ref(null)
let gsiInitialized = false

function resolverGoogleClientId () {
  if (typeof window !== 'undefined' && window.location?.hostname?.includes('leanglobal.cl')) {
    return process.env.VUE_APP_GOOGLE_CLIENT_ID || '900336188439-v2jr120b65dcvbi5j26kst05ldl73uou.apps.googleusercontent.com'
  }
  return '377216762278-t19n05j9jkksqbufafs9j5pa474mu14e.apps.googleusercontent.com'
}

const GOOGLE_CLIENT_ID = resolverGoogleClientId()

const tieneSesionLocal = computed(() => {
  try {
    const ud = localStorage.getItem('userDetail')
    const pf = localStorage.getItem('perfil')
    return !!(ud && pf && (userDetailStore.userDetail?.id_user || JSON.parse(ud)?.id_user))
  } catch {
    return false
  }
})

async function sincronizarRolesUsuario (idUser) {
  if (!idUser) return
  try {
    const [urRes, rolesRes] = await Promise.all([
      apiAxios.get('/servicio/leanglobal/obtenerUsuariosRoles').catch(() => ({ data: [] })),
      apiAxios.get('/servicio/leanglobal/obtenerRoles').catch(() => ({ data: [] }))
    ])
    const urList = Array.isArray(urRes.data) ? urRes.data : (urRes.data?.datos || urRes.data?.data || [])
    const rolesList = Array.isArray(rolesRes.data) ? rolesRes.data : (rolesRes.data?.datos || rolesRes.data?.data || [])
    const rolesMap = new Map(rolesList.map((r) => [Number(r.id_rol), r]))

    const delUsuario = urList.filter((r) => Number(r.id_user) === Number(idUser))
    const ids = [...new Set(delUsuario.map((r) => Number(r.id_rol)).filter(Boolean))]
    const names = ids.map((id) => rolesMap.get(id)?.name_rol || `Rol ${id}`)

    localStorage.setItem('rolesIds', JSON.stringify(ids))
    localStorage.setItem('rolesNames', JSON.stringify(names))
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('gsp:roles-updated'))
    }
  } catch (e) {
    console.warn('[LoginV2] Aviso cargando roles:', e?.message)
  }
}

async function guardarSesionLocal (token, userDetail) {
  const idUser = Number(userDetail?.id_user || 0)
  const nombre = [userDetail?.name_frst, userDetail?.apellido_pat].filter(Boolean).join(' ').trim() || userDetail?.email || 'Operador'
  const perfilFinal = {
    ID_USUARIO: idUser,
    id_user: idUser,
    NOMBRE: nombre,
    CORREO: userDetail?.email || '',
    auth: true,
    lastLogIn: new Date().toISOString()
  }
  localStorage.removeItem('rolesIds')
  localStorage.removeItem('rolesNames')
  if (token) localStorage.setItem('token', token)
  localStorage.setItem('perfil', JSON.stringify(perfilFinal))
  if (userDetail) {
    const cleanUd = { ...userDetail }
    delete cleanUd.ID_ROL
    delete cleanUd.id_rol
    delete cleanUd.NOMBRE_ROL
    delete cleanUd.roles
    delete cleanUd.rolesIds
    delete cleanUd.rolesNames
    localStorage.setItem('userDetail', JSON.stringify(cleanUd))
    userDetailStore.userDetail = cleanUd
  }
  profileStore.auth = true
  await sincronizarRolesUsuario(idUser)
}

function asegurarScriptGsi (timeoutMs = 5000) {
  return new Promise((resolve) => {
    if (window.google?.accounts?.oauth2?.initTokenClient || window.google?.accounts?.id) {
      resolve(true)
      return
    }
    let script = document.querySelector('script[src*="accounts.google.com/gsi/client"]')
    if (!script) {
      script = document.createElement('script')
      script.src = 'https://accounts.google.com/gsi/client'
      script.async = true
      script.defer = true
      document.head.appendChild(script)
    }
    const start = Date.now()
    const timer = setInterval(() => {
      if (window.google?.accounts?.oauth2?.initTokenClient || window.google?.accounts?.id) {
        clearInterval(timer)
        resolve(true)
      } else if (Date.now() - start > timeoutMs) {
        clearInterval(timer)
        resolve(false)
      }
    }, 150)
  })
}

function inicializarGsiNativo () {
  if (!window.google?.accounts?.id) return false
  try {
    if (!gsiInitialized) {
      window.google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        ux_mode: 'popup',
        auto_select: false,
        use_fedcm_for_prompt: true,
        callback: async (resp) => {
          if (resp?.credential) {
            await completarLoginBackend({ token: resp.credential })
          }
        }
      })
      gsiInitialized = true
    }
    if (googleBtnRef.value) {
      googleBtnRef.value.innerHTML = ''
      window.google.accounts.id.renderButton(googleBtnRef.value, {
        type: 'standard',
        theme: 'outline',
        size: 'large',
        shape: 'pill',
        text: 'continue_with',
        logo_alignment: 'left',
        locale: 'es',
        width: 280
      })
      cargandoBotonGoogle.value = false
      falloCargaGoogle.value = false
      return true
    }
  } catch (e) {
    console.warn('[LoginV2] No se pudo inicializar botón nativo GSI:', e?.message)
  }
  return false
}

async function reintentarCargaGoogle () {
  cargandoBotonGoogle.value = true
  falloCargaGoogle.value = false
  errorLogin.value = ''
  const ok = await asegurarScriptGsi(6000)
  if (!ok || !inicializarGsiNativo()) {
    cargandoBotonGoogle.value = false
    falloCargaGoogle.value = true
    errorLogin.value = 'No se pudo cargar el servicio de Google. Verifica tu conexión e intenta nuevamente.'
  }
}

async function completarLoginBackend (payload) {
  loading.value = true
  errorLogin.value = ''
  try {
    const res = await apiAxios.post('/auth/login-google', payload)
    if (!res?.data?.token) {
      throw new Error('Autenticación Google rechazada por el servidor.')
    }
    localStorage.setItem('token', res.data.token)
    const email = res.data?.user?.email || res.data?.email || ''
    const authRes = email ? await apiAxios.post('/auth/users/email', { email }).catch(() => null) : null
    const rawFromEmail = Array.isArray(authRes?.data)
      ? authRes.data[0]
      : (authRes?.data?.user || authRes?.data?.data?.[0] || authRes?.data)
    const u = (rawFromEmail && typeof rawFromEmail === 'object' && (rawFromEmail.id_user || rawFromEmail.email))
      ? { ...(res.data?.user || {}), ...rawFromEmail }
      : (res.data?.user || { email })

    await guardarSesionLocal(res.data.token, u)
    await fetchServiciosVentanaV2().catch(() => {})
    router.replace('/v2/servicios')
  } catch (err) {
    errorLogin.value = err?.response?.data?.message || err?.message || 'Error en autenticación con Google.'
  } finally {
    loading.value = false
  }
}

function entrarOfflineDirecto () {
  try {
    const ud = JSON.parse(localStorage.getItem('userDetail') || 'null')
    if (ud) userDetailStore.userDetail = ud
    profileStore.auth = true
  } catch {
    // ignore
  }
  router.replace('/v2/servicios')
}

onMounted(async () => {
  if (!isOnline.value && tieneSesionLocal.value) {
    entrarOfflineDirecto()
    return
  }
  const pendingOAuthErr = sessionStorage.getItem('gsp_google_oauth_error')
  if (pendingOAuthErr) {
    sessionStorage.removeItem('gsp_google_oauth_error')
    errorLogin.value = `Error Google OAuth: ${pendingOAuthErr}`
  }
  const pendingAccessToken = sessionStorage.getItem('gsp_google_access_token')
  if (pendingAccessToken) {
    sessionStorage.removeItem('gsp_google_access_token')
    await completarLoginBackend({ access_token: pendingAccessToken })
    return
  }
  const pendingIdToken = sessionStorage.getItem('gsp_google_id_token')
  if (pendingIdToken) {
    sessionStorage.removeItem('gsp_google_id_token')
    await completarLoginBackend({ token: pendingIdToken })
    return
  }
  if (isOnline.value) {
    await reintentarCargaGoogle()
  } else {
    cargandoBotonGoogle.value = false
  }
})
</script>
