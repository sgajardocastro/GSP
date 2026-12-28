<template>
  <HojaLayoutV2
    title="Visita a Terreno"
    subtitle="Inspección técnica previa de faena, ruta y equipo"
    :ot="ot"
    :submitting="submitting"
    :is-uploading-locked="isUploadingLocked"
    :has-existing-queued="hasExistingQueued"
    :queued-error="queuedItem?.last_error || ''"
    submit-label="Enviar y cerrar Visita a Terreno"
    @back="goBack"
    @submit="onRequestSubmit"
  >
    <div v-if="loading" class="bg-white rounded-2xl border border-[#CBD5E1] p-6 text-center text-xs font-bold text-[#464651]">
      Cargando formulario de Visita a Terreno...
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

    <!-- Modal confirmación de cierre definitivo -->
    <div
      v-if="showCloseConfirmModal"
      role="dialog"
      aria-modal="true"
      class="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
    >
      <div class="bg-white rounded-2xl border border-[#CBD5E1] p-5 max-w-sm w-full shadow-xl flex flex-col gap-4">
        <div class="flex items-start gap-2.5">
          <v-icon size="24" color="#E8681A" class="shrink-0">mdi-lock-check-outline</v-icon>
          <div>
            <h2 class="text-base font-extrabold text-[#0B1C30]">
              Confirmar cierre definitivo
            </h2>
            <p class="text-xs font-semibold text-[#464651] mt-1 leading-relaxed">
              Una vez enviada, la Visita a Terreno quedará cerrada y no podrá volver a editarse. ¿Confirmar envío?
            </p>
          </div>
        </div>

        <div class="flex items-center gap-2.5 pt-1">
          <button
            type="button"
            class="flex-1 min-h-[46px] rounded-xl bg-white border border-[#94A3B8] text-xs font-extrabold text-[#0B1C30]"
            @click="showCloseConfirmModal = false"
          >
            Cancelar
          </button>
          <button
            type="button"
            class="flex-1 min-h-[46px] rounded-xl bg-[#161E70] text-white text-xs font-extrabold"
            @click="confirmAndEnqueue"
          >
            Confirmar envío
          </button>
        </div>
      </div>
    </div>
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
import { fetchServiciosVentanaV2, getUserIdFromStorage } from '@/services/pwaV2Service'

const route = useRoute()
const router = useRouter()
const syncV2 = useSyncV2Store()

const idProyecto = Number(route.params.id || 0)
const userId = getUserIdFromStorage()

const ot = ref(null)
const loading = ref(true)
const submitting = ref(false)
const hydratedReady = ref(false)
let autoSaveTimer = null
const feedbackError = ref('')
const feedbackSuccess = ref('')
const showCloseConfirmModal = ref(false)

const rendererRef = ref(null)
const bodyExec = ref({ segmentos: [] })
const mediaMap = reactive({})
const startedAtSql = formatSqlNow()

const idSurveyVisita = computed(() => ot.value?.id_survey_visita || null)
const draftKey = computed(() => buildDraftKey(idProyecto, 'visita_terreno', String(idSurveyVisita.value || '')))
const queuedItem = computed(() => syncV2.findQueuedAction(idProyecto, 'visita_terreno', String(idSurveyVisita.value || '')))
const hasExistingQueued = computed(() => Boolean(queuedItem.value))
const isUploadingLocked = computed(() => syncV2.isActionUploading(idProyecto, 'visita_terreno', String(idSurveyVisita.value || '')))

function formatSqlNow (date = new Date()) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  const hh = String(date.getHours()).padStart(2, '0')
  const mm = String(date.getMinutes()).padStart(2, '0')
  const ss = String(date.getSeconds()).padStart(2, '0')
  return `${y}-${m}-${d} ${hh}:${mm}:${ss}`
}

function parseBodyExec (raw) {
  if (!raw) return { segmentos: [] }
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw)
      return parsed && Array.isArray(parsed.segmentos) ? parsed : { segmentos: [] }
    } catch {
      return { segmentos: [] }
    }
  }
  if (typeof raw === 'object' && Array.isArray(raw.segmentos)) {
    return JSON.parse(JSON.stringify(raw))
  }
  return { segmentos: [] }
}

function preseedVisitaFromOt (body, otObj) {
  if (!body || !Array.isArray(body.segmentos) || !otObj) return body
  const seg0 = body.segmentos[0]
  if (!seg0 || !Array.isArray(seg0.attributes)) return body
  for (const attr of seg0.attributes) {
    if (!attr || attr.default) continue
    const lbl = String(attr.label || '').toUpperCase()
    if (lbl.includes('NOMBRE DE LA OBRA')) {
      attr.default = otObj.faena || ''
    } else if (lbl.includes('DIRECCION DE LA OBRA')) {
      attr.default = otObj.faena || ''
    } else if (lbl.includes('CONTACTO EN TERRENO') && !lbl.includes('TELEFONO') && !lbl.includes('CORREO')) {
      attr.default = otObj.client || ''
    }
  }
  return body
}

function extractGeoFromBody (body) {
  for (const seg of (body?.segmentos || [])) {
    for (const attr of (seg?.attributes || [])) {
      if (
        attr?.type === 'geoLocation' &&
        attr.default?.lat !== undefined &&
        attr.default?.lat !== null &&
        attr.default?.lat !== '' &&
        attr.default?.lng !== undefined &&
        attr.default?.lng !== null &&
        attr.default?.lng !== ''
      ) {
        const latNum = Number(attr.default.lat)
        const lngNum = Number(attr.default.lng)
        if (!Number.isNaN(latNum) && !Number.isNaN(lngNum)) {
          return { lat: latNum, lng: lngNum }
        }
      }
    }
  }
  return { lat: null, lng: null }
}

function goBack () {
  if (ot.value?.es_preventa_visita) {
    router.push('/v2/servicios')
    return
  }
  router.push(`/v2/ot/${idProyecto}`)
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

    if (!found || !found.tiene_visita_terreno || !found.id_survey_visita) {
      router.replace(`/v2/ot/${idProyecto}`)
      return
    }
    if (found.visita_cerrada && !queuedItem.value) {
      router.replace({ path: `/v2/ot/${idProyecto}`, query: { aviso: 'visita_cerrada' } })
      return
    }

    // 1) Priorizar registro real en Outbox
    if (queuedItem.value?.payload?.body_exec) {
      bodyExec.value = parseBodyExec(queuedItem.value.payload.body_exec)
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
      bodyExec.value = parseBodyExec(draft.payload.body_exec)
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

    // 2) Intentar detalle remoto y cachear en store_catalogos
    const cacheDetailKey = `v2_survey_detail_${found.id_survey_visita}`
    if (typeof navigator === 'undefined' || navigator.onLine) {
      try {
        const { data } = await api.get('/servicio/leanglobal/procesosSurveyDetail', {
          params: { id_survey: found.id_survey_visita },
          timeout: 8000
        })
        const row = Array.isArray(data) ? data[0] : data
        if (row && row.body_exec) {
          const parsed = preseedVisitaFromOt(parseBodyExec(row.body_exec), found)
          bodyExec.value = parsed
          await saveCatalogoV2(cacheDetailKey, parsed)
          return
        }
      } catch {
        // Fallback a cache o semilla offline
      }
    }

    // 3) Leer detalle cacheado en store_catalogos
    const cachedDetail = await getCatalogoV2(cacheDetailKey)
    if (cachedDetail && Array.isArray(cachedDetail.segmentos) && cachedDetail.segmentos.length) {
      bodyExec.value = preseedVisitaFromOt(parseBodyExec(cachedDetail), found)
      return
    }

    // 4) Fallback a templates_seed.visita_80
    const templatesSeed = await getCatalogoV2('v2_templates_seed')
    const seed80 = templatesSeed?.visita_80 || (await getCatalogoV2('v2_template_80'))
    if (seed80) {
      const rawBody = seed80.body_seed || seed80.body_exec || seed80
      bodyExec.value = preseedVisitaFromOt(parseBodyExec(rawBody), found)
      return
    }

    if (typeof navigator === 'undefined' || navigator.onLine) {
      try {
        const { data } = await api.get('/servicio/leanglobal/obtenerTemplates', {
          params: { id_template: 80 },
          timeout: 8000
        })
        const tmpl = Array.isArray(data) ? data[0] : data
        if (tmpl) {
          await saveCatalogoV2('v2_template_80', tmpl)
          bodyExec.value = preseedVisitaFromOt(parseBodyExec(tmpl.body_seed || tmpl), found)
        }
      } catch {
        // sin red
      }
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
    action_key: 'visita_terreno',
    target_date: String(idSurveyVisita.value || ''),
    label: 'Visita a Terreno',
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

function onRequestSubmit () {
  feedbackError.value = ''
  feedbackSuccess.value = ''
  const result = rendererRef.value?.validateAndCollectMedia()
  if (!result || !result.valid) {
    feedbackError.value = `Falta completar campo obligatorio: ${result?.firstErrorLabel || 'revisa los segmentos marcados en ámbar'}`
    return
  }
  showCloseConfirmModal.value = true
}

async function markVisitaCerradaLocal () {
  const servicios = await getCatalogoV2('v2_servicios_ventana')
  if (Array.isArray(servicios)) {
    const updated = servicios.map((s) =>
      Number(s.id_proyecto) === idProyecto ? { ...s, visita_cerrada: true } : s
    )
    await saveCatalogoV2('v2_servicios_ventana', updated)
  }
}

async function confirmAndEnqueue () {
  showCloseConfirmModal.value = false
  if (!ot.value || !idSurveyVisita.value) return

  const check = rendererRef.value?.validateAndCollectMedia()
  if (!check || !check.valid) {
    feedbackError.value = `Falta completar campo obligatorio: ${check?.firstErrorLabel || 'revisa el formulario'}`
    return
  }

  submitting.value = true
  feedbackError.value = ''
  try {
    const geo = extractGeoFromBody(bodyExec.value)
    const nowSql = formatSqlNow()
    const idSurvey = Number(idSurveyVisita.value)

    const op = {
      id_proyecto: idProyecto,
      ot_code: ot.value.code,
      action_key: 'visita_terreno',
      target_date: String(idSurvey),
      label: 'Visita a Terreno',
      route_path: route.fullPath,
      draft_key: draftKey.value,
      method: 'PUT',
      url: `/survey/UpdFechaEjecFin/${idSurvey}`,
      payload: {
        estado_srv: 'VERIFICACION',
        body_exec: JSON.parse(JSON.stringify(bodyExec.value)),
        fecha_real_ini: startedAtSql,
        fecha_ejec_fin: nowSql,
        latitud: geo.lat,
        longitud: geo.lng
      },
      units: check.units,
      steps: [
        {
          method: 'PUT',
          url: `/survey/UpdFechaEjecFin/${idSurvey}`,
          useOpPayload: true
        },
        {
          method: 'POST',
          url: '/exportar/generar',
          data: {
            idInspeccion: idSurvey,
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

    await markVisitaCerradaLocal()
    if (ot.value?.es_preventa_visita) {
      router.replace('/v2/servicios')
    } else {
      router.replace(`/v2/ot/${idProyecto}`)
    }
  } catch (err) {
    feedbackError.value = err?.message || 'Error al encolar la Visita a Terreno.'
  } finally {
    submitting.value = false
  }
}

onMounted(() => {
  hydrate()
})
</script>
