import { ref, onMounted } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import axios from 'axios'
import { saveAuthSession } from '../utils/authSession'

const resolverGoogleClientId = () => {
  if (typeof window !== 'undefined' && window.location) {
    // Todo origen leanglobal.cl (DEV y PROD) requiere el Client ID registrado para ese dominio
    if (window.location.hostname.includes('leanglobal.cl')) {
      return '900336188439-v2jr120b65dcvbi5j26kst05ldl73uou.apps.googleusercontent.com'
    }
  }
  // Localhost
  return '377216762278-t19n05j9jkksqbufafs9j5pa474mu14e.apps.googleusercontent.com'
}

const resolverApiUrl = () => {
  if (typeof window !== 'undefined' && window.location && window.location.hostname.includes('leanglobal.cl')) {
    const p = window.location.pathname || ''
    if (p.startsWith('/lg-gsp-prod')) return `${window.location.origin}/lg-gsp-prod/api`
    if (p.startsWith('/lg-gsp-qa')) return `${window.location.origin}/lg-gsp-qa/api`
    if (p.startsWith('/lg-gsp-dev')) return `${window.location.origin}/lg-gsp-dev/api`
  }
  return import.meta.env.VITE_API_BASE_URL || 'http://localhost:8086/api'
}

const GOOGLE_CLIENT_ID = resolverGoogleClientId()
const API_URL = resolverApiUrl()

export function useAuth() {
  const router = useRouter()
  const route = useRoute()
  const loading = ref(false)
  const error = ref('')
  const googleBtnRef = ref(null)

  const email = ref('')
  const password = ref('')

  const loginInterno = async () => {
    try {
      loading.value = true
      error.value = ''
      
      const res = await axios.post(`${API_URL}/auth/login`, {
        email: email.value,
        password: password.value
      })
      
      handleLoginSuccess(res.data)
    } catch (err) {
      console.error('Error Login:', err)
      error.value = err.response?.data?.error || 'Credenciales inválidas'
    } finally {
      loading.value = false
    }
  }

  onMounted(() => {
    // Inicializar Google Sign-In
    const waitForGoogle = () => {
      if (window.google?.accounts?.id) {
        window.google.accounts.id.initialize({
          client_id: GOOGLE_CLIENT_ID,
          callback: handleGoogleResponse
        })
        if (googleBtnRef.value) {
          renderGoogleButton()
        }
      } else {
        setTimeout(waitForGoogle, 100)
      }
    }
    waitForGoogle()
  })

  const renderGoogleButton = () => {
    if (window.google?.accounts?.id && googleBtnRef.value) {
      googleBtnRef.value.innerHTML = ''
      window.google.accounts.id.renderButton(googleBtnRef.value, {
        theme: 'outline',
        size: 'large',
        width: 380,
        text: 'signin_with',
        shape: 'rectangular',
        logo_alignment: 'left'
      })
    }
  }

  const handleGoogleResponse = async (response) => {
    try {
      loading.value = true
      error.value = ''
      
      const res = await axios.post(`${API_URL}/auth/login-google`, { 
        token: response.credential 
      })
      
      handleLoginSuccess(res.data)
    } catch (err) {
      console.error('Error Google Login:', err)
      error.value = err.response?.data?.error || err.response?.data?.message || 'Error al iniciar sesión con Google'
    } finally {
      loading.value = false
    }
  }

  const handleLoginSuccess = (data) => {
    saveAuthSession(data.token, data.user, data.expiresAt)
    window.dispatchEvent(new Event('auth-change'))
    
    const isEnrolPending = data.user?.flag_proc_enrol === true || data.user?.flag_proc_enrol === 't' || data.user?.flag_proc_enrol === 1
    if (isEnrolPending) {
      router.push({ name: 'enrolamiento' })
    } else {
      let redirectUrl = route?.query?.redirect
      if (redirectUrl && typeof redirectUrl === 'string' && redirectUrl.startsWith('/')) {
        const base = import.meta.env.BASE_URL || '/'
        if (base !== '/' && redirectUrl.startsWith(base)) {
          redirectUrl = redirectUrl.slice(base.length - 1)
        }
        router.push(redirectUrl)
      } else {
        router.push({ name: 'torre' })
      }
    }
  }

  return {
    email,
    password,
    loading,
    error,
    googleBtnRef,
    loginInterno,
    renderGoogleButton
  }
}

