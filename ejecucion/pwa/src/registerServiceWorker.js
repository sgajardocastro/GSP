/* eslint-disable no-console */

import { register } from 'register-service-worker'

const RESCUE_KEY = 'gsp_sw_chunk_rescue_ts'
const UPDATE_KEY = 'gsp_sw_reloaded_ver'

function safeReloadOnce (key) {
  try {
    const last = Number(sessionStorage.getItem(key) || 0)
    if (Date.now() - last < 15000) return
    sessionStorage.setItem(key, String(Date.now()))
  } catch (_) {
    // ignore storage errors
  }
  window.location.reload()
}

function unregisterSwAndReload () {
  if (typeof navigator !== 'undefined' && navigator.serviceWorker && navigator.serviceWorker.getRegistrations) {
    navigator.serviceWorker.getRegistrations()
      .then((regs) => Promise.all(regs.map((r) => r.unregister())))
      .catch(() => {})
      .finally(() => safeReloadOnce(RESCUE_KEY))
  } else {
    safeReloadOnce(RESCUE_KEY)
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('unhandledrejection', (event) => {
    const msg = String(event?.reason?.message || event?.reason || '')
    if (/ChunkLoadError|Loading chunk|Failed to fetch dynamically imported module/i.test(msg)) {
      console.warn('[SW] ChunkLoadError detectado; ejecutando auto-rescate sin tocar IndexedDB.')
      unregisterSwAndReload()
    }
  })
}

if (process.env.NODE_ENV === 'production') {
  if (typeof navigator !== 'undefined' && navigator.serviceWorker) {
    let refreshing = false
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (refreshing) return
      refreshing = true
      safeReloadOnce(UPDATE_KEY)
    })
  }

  register(`${process.env.BASE_URL}service-worker.js`, {
    ready () {
      console.log('App is being served from cache by a service worker.')
    },
    registered (registration) {
      console.log('Service worker has been registered.')
      if (registration && typeof registration.update === 'function') {
        setInterval(() => {
          if (navigator.onLine) registration.update().catch(() => {})
        }, 10 * 60 * 1000)
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible' && navigator.onLine) {
            registration.update().catch(() => {})
          }
        })
      }
    },
    cached () {
      console.log('Content has been cached for offline use.')
    },
    updatefound () {
      console.log('New content is downloading.')
    },
    updated (registration) {
      console.log('Nueva versión disponible; activando actualización automática sin perder datos locales.')
      try {
        if (registration && registration.waiting) {
          registration.waiting.postMessage({ type: 'SKIP_WAITING' })
        }
      } catch (_) {
        // ignore
      }
      safeReloadOnce(UPDATE_KEY)
    },
    offline () {
      console.log('No internet connection found. App is running in offline mode.')
    },
    error (error) {
      console.error('Error during service worker registration:', error)
    }
  })
}