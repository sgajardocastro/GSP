/**
 * Motor Incremental de Sincronizacion Outbox con Checkpointing por Foto
 * Sube cada Blob pendiente a /v1/storage/upload antes de despachar la mutacion de negocio.
 */
import api from '@/services/api'
import { subirFotoAStorage } from '@/utils/pwaStorageHelper'
import {
  getPendingOutboxV2,
  updateOutboxItemV2,
  removeOutboxItemV2
} from './dbOfflineV2'

let isRunning = false

function setNestedField (obj, path, value) {
  if (!obj || !path) return
  const parts = String(path).split('.')
  let cursor = obj
  for (let i = 0; i < parts.length - 1; i++) {
    const rawKey = parts[i]
    const k = Array.isArray(cursor) && /^\d+$/.test(rawKey) ? Number(rawKey) : rawKey
    const nextKey = parts[i + 1]
    if (cursor[k] === undefined || cursor[k] === null || typeof cursor[k] !== 'object') {
      cursor[k] = /^\d+$/.test(nextKey) ? [] : {}
    }
    cursor = cursor[k]
  }
  const lastRaw = parts[parts.length - 1]
  const lastKey = Array.isArray(cursor) && /^\d+$/.test(lastRaw) ? Number(lastRaw) : lastRaw
  cursor[lastKey] = value
}

function transformUnitValue (idDoc, unit) {
  const numId = Number(idDoc)
  switch (unit?.transform) {
    case 'ID_DOC':
      return numId
    case 'STORAGE_VIEW_URL':
      return `/api/v1/storage/view/${numId}`
    case 'ARCHIVO_VER_URL':
      return `/api/archivo/ver/${numId}`
    case 'SURVEY_GALLERY_ITEM':
      return {
        base64: '',
        id_doc: numId,
        url: `/api/v1/storage/view/${numId}`,
        nombre: unit?.meta?.name_doc_orig || `foto_${numId}.jpg`
      }
    default:
      return unit?.asStorageUrl ? `/storage/view/${numId}` : numId
  }
}

function getByPath (obj, path) {
  if (!obj || !path) return undefined
  const parts = String(path).split('.')
  let cur = obj
  for (const p of parts) {
    if (cur === null || cur === undefined || typeof cur !== 'object') return undefined
    cur = cur[p]
  }
  return cur
}

function resolvePrevToken (prevResult, path) {
  if (!prevResult || !path) return undefined
  let val = getByPath(prevResult, path)
  if (val === undefined && prevResult.data && typeof prevResult.data === 'object') {
    val = getByPath(prevResult.data, path)
  }
  return val
}

function interpolateValue (val, prevResult, op) {
  if (val === null || val === undefined) return val
  if (typeof val === 'string') {
    if (val === '$op.payload' || val === '{{$op.payload}}') {
      return op?.payload
    }
    const exactMatch = val.match(/^(?:\{\{\s*\$prev\.([a-zA-Z0-9_.]+)\s*\}\}|\$prev\.([a-zA-Z0-9_.]+))$/)
    if (exactMatch) {
      const path = exactMatch[1] || exactMatch[2]
      const resolved = resolvePrevToken(prevResult, path)
      return resolved !== undefined ? resolved : val
    }
    return val.replace(/\{\{\s*\$prev\.([a-zA-Z0-9_.]+)\s*\}\}|\$prev\.([a-zA-Z0-9_.]+)/g, (match, p1, p2) => {
      const resolved = resolvePrevToken(prevResult, p1 || p2)
      return resolved !== undefined ? String(resolved) : match
    })
  }
  if (Array.isArray(val)) {
    return val.map((item) => interpolateValue(item, prevResult, op))
  }
  if (typeof val === 'object') {
    if (val instanceof Blob || val instanceof Date) return val
    const out = {}
    for (const k of Object.keys(val)) {
      out[k] = interpolateValue(val[k], prevResult, op)
    }
    return out
  }
  return val
}

export async function processOutboxQueueV2 ({ onProgress, onItemSynced, onQueueChanged } = {}) {
  if (isRunning) return 0
  if (typeof navigator !== 'undefined' && !navigator.onLine) return 0

  isRunning = true
  let syncedCount = 0

  try {
    const pending = await getPendingOutboxV2()
    for (const op of pending) {
      if (typeof navigator !== 'undefined' && !navigator.onLine) break

      try {
        op.estado_sync = 'SINCRONIZANDO'
        await updateOutboxItemV2(op)
        if (onQueueChanged) await onQueueChanged()

        const units = Array.isArray(op.units) ? op.units : []
        const total = units.length

        for (let idx = 0; idx < total; idx++) {
          const u = units[idx]
          if (u.status === 'SYNCED' && u.id_doc) {
            if (u.fieldPath) {
              setNestedField(op.payload, u.fieldPath, transformUnitValue(u.id_doc, u))
            }
            continue
          }

          if (onProgress) {
            onProgress({ client_uuid: op.client_uuid, synced: idx, total })
          }

          const idDoc = await subirFotoAStorage(u.blob, u.meta || {})
          u.id_doc = idDoc
          u.status = 'SYNCED'
          u.blob = null // libera memoria local tras persistir checkpoint
          if (u.fieldPath) {
            setNestedField(op.payload, u.fieldPath, transformUnitValue(idDoc, u))
          }
          await updateOutboxItemV2(op)

          if (onProgress) {
            onProgress({ client_uuid: op.client_uuid, synced: idx + 1, total })
          }
        }

        if (Array.isArray(op.steps) && op.steps.length > 0) {
          let prevResult = op.lastResult ?? null
          for (let sIdx = 0; sIdx < op.steps.length; sIdx++) {
            const step = op.steps[sIdx]
            if (step.completed) {
              if (step.result !== undefined) {
                prevResult = step.result
              }
              continue
            }

            const stepUrl = interpolateValue(step.url, prevResult, op)
            let stepData
            if (step.useOpPayload) {
              stepData = op.payload
            } else if (step.data !== undefined) {
              stepData = interpolateValue(step.data, prevResult, op)
            } else if (step.payload !== undefined) {
              stepData = interpolateValue(step.payload, prevResult, op)
            }

            const res = await api.request({
              method: (step.method || 'POST').toUpperCase(),
              url: stepUrl,
              ...(stepData !== undefined ? { data: stepData } : {})
            })

            const resData = res?.data ?? null
            step.completed = true
            step.result = resData
            op.lastResult = resData
            prevResult = resData
            await updateOutboxItemV2(op)
          }
        } else {
          await api.request({
            method: op.method || 'POST',
            url: op.url,
            data: op.payload
          })
        }

        await removeOutboxItemV2(op.client_uuid)
        syncedCount++
        if (onItemSynced) onItemSynced(op)
        if (onQueueChanged) await onQueueChanged()
      } catch (err) {
        const msg = err?.response?.data?.error || err?.response?.data?.message || err?.message || 'Error de red'
        op.estado_sync = 'ERROR_REINTENTABLE'
        op.last_error = msg
        await updateOutboxItemV2(op)
        if (onQueueChanged) await onQueueChanged()
      }
    }
  } finally {
    isRunning = false
    if (onProgress) onProgress(null)
  }

  return syncedCount
}
