import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import api from '@/services/api'
import {
  getDraftV2,
  getPendingOutboxV2,
  findOutboxByActionV2,
  saveDraftV2,
  deleteDraftV2,
  enqueueOutboxV2,
  replaceOutboxItemV2
} from '@/offline/dbOfflineV2'
import {
  signalState,
  initNetworkSignalPool,
  resetSignalBackoff,
  executeHealthProbe
} from '@/offline/networkSignalPool'
import { processOutboxQueueV2 } from '@/offline/incrementalOutboxEngine'

export const useSyncV2Store = defineStore('syncV2', () => {
  const outboxItems = ref([])
  const draftItems = ref([])
  const isSyncing = ref(false)
  const activeProgress = ref(null) // { client_uuid, synced, total }
  const fatalError = ref(null)
  const initialized = ref(false)

  const outboxCount = computed(() => outboxItems.value.length)
  const draftsCount = computed(() => draftItems.value.length)
  const totalPendingCount = computed(() => outboxCount.value)
  const isOnline = computed(() => signalState.value !== 'OFFLINE')

  async function refreshState () {
    try {
      const q = await getPendingOutboxV2()
      outboxItems.value = q
      draftItems.value = []
    } catch (err) {
      console.warn('[syncV2] Error refrescando estado IndexedDB:', err)
    }
  }

  async function runSync () {
    if (isSyncing.value) return
    isSyncing.value = true
    try {
      await processOutboxQueueV2({
        onProgress: (p) => { activeProgress.value = p },
        onItemSynced: (op) => {
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('gsp:outbox-synced', { detail: op }))
          }
        },
        onQueueChanged: refreshState
      })
    } finally {
      isSyncing.value = false
      activeProgress.value = null
      await refreshState()
    }
  }

  async function initSyncV2 () {
    if (initialized.value) return
    initialized.value = true
    await refreshState()

    initNetworkSignalPool({
      apiBaseUrl: api.defaults.baseURL,
      getPendingCount: async () => (await getPendingOutboxV2()).length,
      onOnlineVerified: () => runSync()
    })

    if (outboxItems.value.length > 0 && navigator.onLine) {
      runSync()
    }
  }

  async function queueOperation (op) {
    const rec = await enqueueOutboxV2(op)
    if (op.draft_key) {
      await deleteDraftV2(op.draft_key)
    }
    await refreshState()
    resetSignalBackoff()
    if (navigator.onLine) {
      runSync()
    } else {
      executeHealthProbe(true)
    }
    return rec
  }

  async function replaceQueuedOperation (existingUuid, op) {
    const rec = await replaceOutboxItemV2(existingUuid, op)
    if (op.draft_key) {
      await deleteDraftV2(op.draft_key)
    }
    await refreshState()
    resetSignalBackoff()
    if (navigator.onLine) {
      runSync()
    } else {
      executeHealthProbe(true)
    }
    return rec
  }

  function findQueuedAction (idProyecto, actionKey, targetDate = '') {
    const pid = Number(idProyecto || 0)
    const act = String(actionKey || '')
    const dt = String(targetDate || '')
    return outboxItems.value.find(
      (r) =>
        Number(r.id_proyecto || 0) === pid &&
        String(r.action_key || '') === act &&
        String(r.target_date || '') === dt
    ) || null
  }

  function isActionUploading (idProyecto, actionKey, targetDate = '') {
    const found = findQueuedAction(idProyecto, actionKey, targetDate)
    return Boolean(found && found.estado_sync === 'SINCRONIZANDO')
  }

  async function saveSilentRecovery (draft) {
    if (!draft || (!draft.draft_key && !draft.action_key)) return null
    try {
      return await saveDraftV2(draft)
    } catch (err) {
      console.warn('[syncV2] Aviso en auto-respaldo silencioso:', err)
      return null
    }
  }

  async function saveDraft (draft) {
    return saveSilentRecovery(draft)
  }

  async function loadDraft (draftKey) {
    return getDraftV2(draftKey)
  }

  async function removeDraft (draftKey) {
    await deleteDraftV2(draftKey)
    await refreshState()
  }

  function reportFatalError (err) {
    fatalError.value = err?.message || 'Error inesperado en la aplicación'
  }

  function clearFatalError () {
    fatalError.value = null
  }

  return {
    signalState,
    isOnline,
    isSyncing,
    outboxItems,
    draftItems,
    outboxCount,
    draftsCount,
    totalPendingCount,
    activeProgress,
    fatalError,
    initSyncV2,
    refreshState,
    queueOperation,
    replaceQueuedOperation,
    findQueuedAction,
    findOutboxByAction: findOutboxByActionV2,
    isActionUploading,
    saveSilentRecovery,
    saveDraft,
    loadDraft,
    removeDraft,
    reportFatalError,
    clearFatalError
  }
})
