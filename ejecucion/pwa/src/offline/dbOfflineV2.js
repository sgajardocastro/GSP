/**
 * Persistencia Offline-First Unificada para GSP Terreno V2 (IndexedDB)
 * Almacena catalogos, borradores explicitos y cola transaccional Outbox con blobs.
 */
import { toRaw } from 'vue'

const DB_NAME = 'GSP_OFFLINE_DB_V2'
const DB_VERSION = 1

let dbPromise = null

function clonePreservingBlobs (val) {
  if (val === null || val === undefined || typeof val !== 'object') {
    return val
  }
  const raw = toRaw(val)
  if (raw instanceof Blob || raw instanceof Date) {
    return raw
  }
  if (Array.isArray(raw)) {
    return raw.map((item) => clonePreservingBlobs(item))
  }
  const out = {}
  for (const key of Object.keys(raw)) {
    const v = raw[key]
    if (typeof v !== 'function' && v !== undefined) {
      out[key] = clonePreservingBlobs(v)
    }
  }
  return out
}

export function openOfflineDbV2 () {
  if (dbPromise) return dbPromise
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = (event) => {
      const db = event.target.result
      if (!db.objectStoreNames.contains('store_catalogos')) {
        db.createObjectStore('store_catalogos', { keyPath: 'key' })
      }
      if (!db.objectStoreNames.contains('store_drafts')) {
        const drafts = db.createObjectStore('store_drafts', { keyPath: 'draft_key' })
        drafts.createIndex('id_proyecto', 'id_proyecto', { unique: false })
        drafts.createIndex('updated_at', 'updated_at', { unique: false })
      }
      if (!db.objectStoreNames.contains('store_outbox')) {
        const outbox = db.createObjectStore('store_outbox', { keyPath: 'client_uuid' })
        outbox.createIndex('estado_sync', 'estado_sync', { unique: false })
        outbox.createIndex('created_at', 'created_at', { unique: false })
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => {
      dbPromise = null
      reject(req.error)
    }
  })
  return dbPromise
}

function runTx (storeName, mode, executor) {
  return openOfflineDbV2().then((db) => new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode)
    const store = tx.objectStore(storeName)
    let result
    try {
      const req = executor(store)
      if (req && typeof req === 'object' && 'onsuccess' in req) {
        req.onsuccess = () => { result = req.result }
      }
    } catch (err) {
      reject(err)
      return
    }
    tx.oncomplete = () => resolve(result)
    tx.onerror = () => reject(tx.error)
  }))
}

export async function saveCatalogoV2 (key, data) {
  const clean = JSON.parse(JSON.stringify(data ?? null))
  return runTx('store_catalogos', 'readwrite', (s) => s.put({
    key,
    data: clean,
    updated_at: Date.now()
  }))
}

export async function getCatalogoV2 (key) {
  const row = await runTx('store_catalogos', 'readonly', (s) => s.get(key))
  return row ? row.data : null
}

export function buildDraftKey (idProyecto, actionKey, targetDate = '') {
  return `${Number(idProyecto || 0)}::${String(actionKey || '')}::${String(targetDate || '')}`
}

export async function saveDraftV2 (draft) {
  const draftKey = draft.draft_key || buildDraftKey(draft.id_proyecto, draft.action_key, draft.target_date)
  const record = {
    draft_key: draftKey,
    id_proyecto: Number(draft.id_proyecto || 0),
    ot_code: draft.ot_code || '',
    action_key: draft.action_key || '',
    target_date: draft.target_date || '',
    label: draft.label || '',
    route_path: draft.route_path || '',
    payload: clonePreservingBlobs(draft.payload || {}),
    blobs: clonePreservingBlobs(draft.blobs || {}),
    updated_at: Date.now()
  }
  await runTx('store_drafts', 'readwrite', (s) => s.put(record))
  return record
}

export async function getDraftV2 (draftKey) {
  if (!draftKey) return null
  const row = await runTx('store_drafts', 'readonly', (s) => s.get(draftKey))
  return row || null
}

export async function getAllDraftsV2 () {
  const rows = await runTx('store_drafts', 'readonly', (s) => s.getAll())
  return (rows || []).sort((a, b) => (b.updated_at || 0) - (a.updated_at || 0))
}

export async function deleteDraftV2 (draftKey) {
  if (!draftKey) return
  return runTx('store_drafts', 'readwrite', (s) => s.delete(draftKey))
}

export async function enqueueOutboxV2 (item) {
  const uuid = item.client_uuid || (
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `gsp_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`
  )
  const record = {
    client_uuid: uuid,
    id_proyecto: Number(item.id_proyecto || 0),
    ot_code: item.ot_code || '',
    action_key: item.action_key || '',
    target_date: item.target_date || '',
    label: item.label || '',
    route_path: item.route_path || '',
    method: (item.method || 'POST').toUpperCase(),
    url: item.url || '',
    payload: clonePreservingBlobs(item.payload || {}),
    units: Array.isArray(item.units) ? clonePreservingBlobs(item.units) : [],
    ...(Array.isArray(item.steps) ? { steps: clonePreservingBlobs(item.steps) } : {}),
    estado_sync: 'PENDIENTE',
    last_error: null,
    created_at: Date.now(),
    updated_at: Date.now()
  }
  await runTx('store_outbox', 'readwrite', (s) => s.put(record))
  return record
}

export async function getOutboxItemV2 (clientUuid) {
  if (!clientUuid) return null
  const row = await runTx('store_outbox', 'readonly', (s) => s.get(clientUuid))
  return row || null
}

export async function findOutboxByActionV2 (idProyecto, actionKey, targetDate = '') {
  const rows = await runTx('store_outbox', 'readonly', (s) => s.getAll())
  const pid = Number(idProyecto || 0)
  const act = String(actionKey || '')
  const dt = String(targetDate || '')
  return (rows || []).find(
    (r) =>
      Number(r.id_proyecto || 0) === pid &&
      String(r.action_key || '') === act &&
      String(r.target_date || '') === dt
  ) || null
}

export async function replaceOutboxItemV2 (existingUuid, newItem) {
  if (!existingUuid) {
    return enqueueOutboxV2(newItem)
  }
  return openOfflineDbV2().then((db) => new Promise((resolve, reject) => {
    const tx = db.transaction('store_outbox', 'readwrite')
    const store = tx.objectStore('store_outbox')
    const getReq = store.get(existingUuid)
    let savedRecord = null
    let aborted = false

    getReq.onsuccess = () => {
      const existing = getReq.result
      if (existing && existing.estado_sync === 'SINCRONIZANDO') {
        aborted = true
        const err = new Error('ITEM_SINCRONIZANDO_BLOQUEADO')
        err.code = 'ITEM_SINCRONIZANDO_BLOQUEADO'
        reject(err)
        try {
          tx.abort()
        } catch (abortErr) {
          console.warn('[dbOfflineV2] tx.abort warning:', abortErr)
        }
        return
      }
      const now = Date.now()
      savedRecord = {
        client_uuid: existingUuid,
        id_proyecto: Number(newItem.id_proyecto ?? existing?.id_proyecto ?? 0),
        ot_code: newItem.ot_code ?? existing?.ot_code ?? '',
        action_key: newItem.action_key ?? existing?.action_key ?? '',
        target_date: newItem.target_date ?? existing?.target_date ?? '',
        label: newItem.label ?? existing?.label ?? '',
        route_path: newItem.route_path ?? existing?.route_path ?? '',
        method: (newItem.method || existing?.method || 'POST').toUpperCase(),
        url: newItem.url ?? existing?.url ?? '',
        payload: clonePreservingBlobs(newItem.payload ?? {}),
        units: Array.isArray(newItem.units) ? clonePreservingBlobs(newItem.units) : [],
        ...(Array.isArray(newItem.steps) ? { steps: clonePreservingBlobs(newItem.steps) } : {}),
        estado_sync: 'PENDIENTE',
        last_error: null,
        created_at: existing?.created_at || now,
        updated_at: now
      }
      store.put(savedRecord)
    }
    getReq.onerror = () => {
      if (!aborted) reject(getReq.error)
    }
    tx.oncomplete = () => {
      if (!aborted) resolve(savedRecord)
    }
    tx.onerror = () => {
      if (!aborted) reject(tx.error)
    }
  }))
}

export async function getPendingOutboxV2 () {
  const rows = await runTx('store_outbox', 'readonly', (s) => s.getAll())
  // Rescata tambien items que quedaron en SINCRONIZANDO tras cierre abrupto
  return (rows || [])
    .filter((r) => r.estado_sync === 'PENDIENTE' || r.estado_sync === 'ERROR_REINTENTABLE' || r.estado_sync === 'SINCRONIZANDO')
    .sort((a, b) => (a.created_at || 0) - (b.created_at || 0))
}

export async function updateOutboxItemV2 (record) {
  const clean = clonePreservingBlobs(record)
  clean.updated_at = Date.now()
  return runTx('store_outbox', 'readwrite', (s) => s.put(clean))
}

export async function removeOutboxItemV2 (clientUuid) {
  if (!clientUuid) return
  return runTx('store_outbox', 'readwrite', (s) => s.delete(clientUuid))
}
