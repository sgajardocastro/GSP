/**
 * Pool de Monitoreo Activo de Señal de Red (GSP Offline-First V2)
 * Detecta conectividad real con backoff exponencial + jitter cuando hay cola pendiente.
 */
import { ref } from 'vue'

export const signalState = ref(
  typeof navigator !== 'undefined' && navigator.onLine ? 'ONLINE_VERIFIED' : 'OFFLINE'
)

const BACKOFF_SCHEDULE = [8000, 15000, 30000, 60000]
const IDLE_INTERVAL = 60000

let currentBackoffIndex = 0
let timerId = null
let initialized = false
let pendingCountResolver = null
let onVerifiedCallback = null
let probeUrl = ''

function withJitter (ms) {
  const factor = 0.85 + Math.random() * 0.30
  return Math.round(ms * factor)
}

async function resolveHasPending () {
  if (typeof pendingCountResolver !== 'function') return false
  try {
    const count = await pendingCountResolver()
    return Number(count || 0) > 0
  } catch {
    return false
  }
}

export function resetSignalBackoff () {
  currentBackoffIndex = 0
}

export async function executeHealthProbe (forcePending = null) {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    signalState.value = 'OFFLINE'
    return false
  }

  const hasPending = forcePending !== null ? forcePending : await resolveHasPending()
  if (!hasPending && navigator.onLine) {
    signalState.value = 'ONLINE_VERIFIED'
    currentBackoffIndex = 0
    return true
  }

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null
  const timeout = controller ? setTimeout(() => controller.abort(), 3000) : null
  const start = Date.now()

  try {
    const res = await fetch(probeUrl, {
      method: 'HEAD',
      cache: 'no-store',
      signal: controller ? controller.signal : undefined
    })
    if (timeout) clearTimeout(timeout)
    const duration = Date.now() - start

    // Cualquier respuesta HTTP (< 500) indica que el servidor esta alcanzable
    if (res && res.status < 500) {
      signalState.value = duration > 2500 ? 'UNSTABLE' : 'ONLINE_VERIFIED'
      if (!hasPending) currentBackoffIndex = 0
      if (typeof onVerifiedCallback === 'function' && hasPending) {
        onVerifiedCallback()
      }
      return true
    }
    signalState.value = 'UNSTABLE'
    return false
  } catch {
    if (timeout) clearTimeout(timeout)
    signalState.value = (typeof navigator !== 'undefined' && !navigator.onLine) ? 'OFFLINE' : 'UNSTABLE'
    return false
  }
}

function scheduleNextProbe () {
  if (timerId) clearTimeout(timerId)
  timerId = setTimeout(async () => {
    const hasPending = await resolveHasPending()
    if (hasPending) {
      await executeHealthProbe(true)
      currentBackoffIndex = Math.min(currentBackoffIndex + 1, BACKOFF_SCHEDULE.length - 1)
    } else {
      currentBackoffIndex = 0
      if (typeof navigator !== 'undefined' && navigator.onLine) {
        signalState.value = 'ONLINE_VERIFIED'
      }
    }
    scheduleNextProbe()
  }, withJitter(BACKOFF_SCHEDULE[currentBackoffIndex] || IDLE_INTERVAL))
}

export function initNetworkSignalPool ({ apiBaseUrl, getPendingCount, onOnlineVerified }) {
  pendingCountResolver = getPendingCount
  onVerifiedCallback = onOnlineVerified
  probeUrl = `${String(apiBaseUrl || '').replace(/\/$/, '')}/health`

  if (initialized || typeof window === 'undefined') return
  initialized = true

  window.addEventListener('online', () => {
    resetSignalBackoff()
    executeHealthProbe()
  })
  window.addEventListener('offline', () => {
    signalState.value = 'OFFLINE'
  })
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      executeHealthProbe()
    }
  })

  scheduleNextProbe()
}
