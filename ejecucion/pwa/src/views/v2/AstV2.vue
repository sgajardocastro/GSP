<template>
  <HojaLayoutV2
    title="AST — Análisis Seguro de Trabajo"
    subtitle="Evaluación previa de riesgos en faena"
    :ot="ot"
    :fecha-badge="todayBadge"
    :submitting="submitting"
    :is-uploading-locked="isUploadingLocked"
    :has-existing-queued="hasExistingQueued"
    :queued-error="queuedItem?.last_error || ''"
    submit-label="Enviar AST"
    @back="goBack"
    @submit="onSubmit"
  >
    <div v-if="loading" class="bg-white rounded-2xl border border-[#CBD5E1] p-6 text-center text-xs font-bold text-[#464651]">
      Cargando plantilla AST...
    </div>

    <template v-else>
      <div
        v-if="feedbackError"
        role="alert"
        class="rounded-2xl bg-[#FEE2E2] border border-[#FCA5A5] p-3.5 text-xs font-extrabold text-[#991B1B]"
      >
        {{ feedbackError }}
      </div>

      <div
        v-if="feedbackSuccess"
        role="status"
        class="rounded-2xl bg-[#DCFCE7] border border-[#86EFAC] p-3.5 text-xs font-extrabold text-[#166534]"
      >
        {{ feedbackSuccess }}
      </div>

      <SurveyRendererV2
        ref="rendererRef"
        :body-exec="bodyExec"
        :media-map="mediaMap"
        :disabled="isUploadingLocked"
        :id-proyecto="idProyecto"
        :id-user="userId"
      />
    </template>
  </HojaLayoutV2>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import api from '@/services/api'
import HojaLayoutV2 from '@/components/v2/HojaLayoutV2.vue'
import SurveyRendererV2 from '@/components/v2/SurveyRendererV2.vue'
import { useSyncV2Store } from '@/store/syncV2'
import { buildDraftKey, getCatalogoV2, saveCatalogoV2 } from '@/offline/dbOfflineV2'
import { fetchServiciosVentanaV2, formatYmdLocal, getUserIdFromStorage } from '@/services/pwaV2Service'

const route = useRoute()
const router = useRouter()
const syncV2 = useSyncV2Store()

const idProyecto = Number(route.params.id || 0)
const userId = getUserIdFromStorage()
const todayYmd = formatYmdLocal()
const todayBadge = `${todayYmd.slice(8, 10)}/${todayYmd.slice(5, 7)}`

const ot = ref(null)
const templateMeta = ref({})
const loading = ref(true)
const submitting = ref(false)
const hydratedReady = ref(false)
let autoSaveTimer = null
const feedbackError = ref('')
const feedbackSuccess = ref('')

const rendererRef = ref(null)
const bodyExec = ref({ segmentos: [] })
const mediaMap = reactive({})
const startedAtSql = formatSqlNow()

const draftKey = computed(() => buildDraftKey(idProyecto, 'ast', todayYmd))
const queuedItem = computed(() => syncV2.findQueuedAction(idProyecto, 'ast', todayYmd))
const hasExistingQueued = computed(() => Boolean(queuedItem.value))
const isUploadingLocked = computed(() => syncV2.isActionUploading(idProyecto, 'ast', todayYmd))

function formatSqlNow (date = new Date()) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  const hh = String(date.getHours()).padStart(2, '0')
  const mm = String(date.getMinutes()).padStart(2, '0')
  const ss = String(date.getSeconds()).padStart(2, '0')
  return `${y}-${m}-${d} ${hh}:${mm}:${ss}`
}

function parseJsonObj (raw, fallback = {}) {
  if (!raw) return fallback
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw)
    } catch {
      return fallback
    }
  }
  if (typeof raw === 'object') {
    return JSON.parse(JSON.stringify(raw))
  }
  return fallback
}

function preseedAstFromOt (body, otObj) {
  if (!body || !Array.isArray(body.segmentos) || !otObj) return body
  const seg0 = body.segmentos[0]
  if (!seg0 || !Array.isArray(seg0.attributes)) return body

  for (const attr of seg0.attributes) {
    if (!attr) continue
    const lbl = String(attr.label || '').toLowerCase()

    if (attr.type === 'datePicker' && !attr.default) {
      attr.default = todayYmd
      continue
    }
    if (attr.default && String(attr.default).trim() !== '') continue

    if (lbl.includes('código') || lbl.includes('codigo') || lbl.includes('proyecto') || lbl.includes('n° ot')) {
      attr.default = otObj.codi_proyecto || String(otObj.id_proyecto || '')
    } else if (lbl.includes('fecha')) {
      attr.default = todayYmd
    } else if (lbl.includes('faena') || lbl.includes('obra')) {
      attr.default = otObj.faena || ''
    } else if (lbl.includes('patente') || lbl.includes('equipo') || lbl.includes('grúa') || lbl.includes('grua')) {
      attr.default = otObj.plate || otObj.equipment || ''
    } else if (lbl.includes('operador')) {
      attr.default = otObj.operatorName || ''
    }
  }
  return body
}

function goBack () {
  router.push(`/v2/ot/${idProyecto}`)
}

async function loadTemplate77 () {
  const templatesSeed = await getCatalogoV2('v2_templates_seed')
  if (templatesSeed?.ast_77) {
    return templatesSeed.ast_77
  }
  const cached77 = await getCatalogoV2('v2_template_77')
  if (cached77) {
    return cached77
  }
  if (typeof navigator === 'undefined' || navigator.onLine) {
    try {
      const { data } = await api.get('/servicio/leanglobal/obtenerTemplates', {
        params: { id_template: 77 },
        timeout: 8000
      })
      const tmpl = Array.isArray(data) ? data[0] : data
      if (tmpl) {
        await saveCatalogoV2('v2_template_77', tmpl)
        return tmpl
      }
    } catch {
      // sin red
    }
  }
  return null
}

async function hydrate () {
  loading.value = true
  try {
    let servicios = await getCatalogoV2('v2_servicios_ventana')
    if (!Array.isArray(servicios) || !servicios.length) {
      servicios = await fetchServiciosVentanaV2()
    }
    const found = (servicios || []).find((s) => Number(s.id_proyecto) === idProyecto) || null
    ot.value = found

    const tmpl = await loadTemplate77()
    if (tmpl) {
      templateMeta.value = {
        id_tipo_srv: tmpl.id_tipo_srv || null,
        id_flow_tmpl: tmpl.id_flow_tmpl || 1,
        header_seed: parseJsonObj(tmpl.header_seed, {}),
        body_seed: parseJsonObj(tmpl.body_seed, { segmentos: [] }),
        approval_seed: parseJsonObj(tmpl.approval_seed, {})
      }
    }

    // 1) Priorizar registro real en Outbox
    if (queuedItem.value?.payload?.body_exec) {
      bodyExec.value = parseJsonObj(queuedItem.value.payload.body_exec, { segmentos: [] })
      for (const u of (queuedItem.value.units || [])) {
        if (u?.key && u?.blob instanceof Blob) {
          mediaMap[u.key] = { blob: u.blob, previewUrl: URL.createObjectURL(u.blob), id_doc: null }
        }
      }
      return
    }

    // 2) Respaldo silencioso local
    const draft = await syncV2.loadDraft(draftKey.value)
    if (draft?.payload?.body_exec) {
      bodyExec.value = parseJsonObj(draft.payload.body_exec, { segmentos: [] })
      if (draft.blobs && typeof draft.blobs === 'object') {
        for (const [k, blob] of Object.entries(draft.blobs)) {
          if (blob instanceof Blob) {
            mediaMap[k] = {
              blob,
              previewUrl: URL.createObjectURL(blob),
              id_doc: null
            }
          }
        }
      }
      return
    }

    // 2) Hidratar desde semilla 77 y pre-sembrar con OT
    if (tmpl) {
      const rawBody = parseJsonObj(tmpl.body_seed || tmpl.body_exec || tmpl, { segmentos: [] })
      bodyExec.value = preseedAstFromOt(rawBody, found)
    } else {
      feedbackError.value = 'No se encontró la plantilla AST (Template 77) en caché local ni conexión.'
    }
  } finally {
    loading.value = false
    hydratedReady.value = true
  }
}

async function persistSilentRecovery () {
  if (!ot.value || !hydratedReady.value || submitting.value || isUploadingLocked.value || hasExistingQueued.value) return
  const blobs = {}
  for (const [k, entry] of Object.entries(mediaMap)) {
    if (entry?.blob instanceof Blob) {
      blobs[k] = entry.blob
    }
  }
  await syncV2.saveSilentRecovery({
    draft_key: draftKey.value,
    id_proyecto: idProyecto,
    ot_code: ot.value.code,
    action_key: 'ast',
    target_date: todayYmd,
    label: 'AST en Terreno',
    route_path: route.fullPath,
    payload: {
      body_exec: JSON.parse(JSON.stringify(bodyExec.value))
    },
    blobs
  })
}

function scheduleSilentRecovery () {
  if (!hydratedReady.value || submitting.value || isUploadingLocked.value || hasExistingQueued.value) return
  if (autoSaveTimer) clearTimeout(autoSaveTimer)
  autoSaveTimer = setTimeout(() => {
    persistSilentRecovery()
  }, 650)
}

watch([bodyExec, mediaMap], scheduleSilentRecovery, { deep: true })
watch(feedbackError, (val) => {
  if (val && typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' })
})

onBeforeUnmount(() => {
  if (autoSaveTimer) {
    clearTimeout(autoSaveTimer)
    autoSaveTimer = null
  }
})

async function onSubmit () {
  feedbackError.value = ''
  feedbackSuccess.value = ''
  const check = rendererRef.value?.validateAndCollectMedia()
  if (!check || !check.valid) {
    feedbackError.value = `Falta completar campo obligatorio: ${check?.firstErrorLabel || 'revisa los segmentos marcados en ámbar'}`
    return
  }

  submitting.value = true
  try {
    const nowSql = formatSqlNow()
    const clonedBody = JSON.parse(JSON.stringify(bodyExec.value))

    const op = {
      id_proyecto: idProyecto,
      ot_code: ot.value?.code || `OT #${idProyecto}`,
      action_key: 'ast',
      target_date: todayYmd,
      label: 'AST en Terreno',
      route_path: route.fullPath,
      draft_key: draftKey.value,
      method: 'POST',
      url: '/survey/',
      payload: {
        id_template: 77,
        id_tipo_srv: Number(templateMeta.value.id_tipo_srv || 2),
        id_empresa_cliente: Number(ot.value?.id_empresa_cliente || ot.value?.id_empresa || 9),
        id_proyecto: idProyecto,
        id_user: Number(userId || 55),
        id_user_creacion: Number(userId || 55),
        estado_srv: 'VERIFICACION',
        header_seed: templateMeta.value.header_seed || {},
        body_seed: templateMeta.value.body_seed || clonedBody,
        approval_seed: templateMeta.value.approval_seed || {},
        header_exec: templateMeta.value.header_seed || {},
        body_exec: clonedBody,
        approval_exec: templateMeta.value.approval_seed || {},
        fecha_plan_ini: nowSql,
        fecha_plan_fin: nowSql,
        fecha_real_ini: startedAtSql,
        fecha_real_fin: nowSql,
        id_flow_tmpl: templateMeta.value.id_flow_tmpl || 1
      },
      units: check.units,
      steps: [
        {
          method: 'POST',
          url: '/survey/',
          useOpPayload: true
        },
        {
          method: 'POST',
          url: '/exportar/generar',
          data: {
            idInspeccion: '$prev.idSurvey',
            tipo_doc: 'DOCUMENTO',
            mimetype: 'application/pdf',
            name_doc_orig: '',
            name_doc_interno: '',
            tenant_code: 'gsp',
            modulo: 'inspecciones',
            id_user: userId,
            estado: '1'
          }
        }
      ]
    }

    if (queuedItem.value) {
      await syncV2.replaceQueuedOperation(queuedItem.value.client_uuid, op)
    } else {
      await syncV2.queueOperation(op)
    }

    router.replace(`/v2/ot/${idProyecto}`)
  } catch (err) {
    feedbackError.value = err?.message || 'Error al encolar el AST.'
  } finally {
    submitting.value = false
  }
}

onMounted(() => {
  hydrate()
})
</script>
