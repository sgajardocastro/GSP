<template>
  <HojaLayoutV2
    :title="'Inicio de Viaje'"
    :subtitle="'Registro de salida hacia faena o retorno a base'"
    :ot="ot"
    :submitting="submitting"
    :is-uploading-locked="isUploadingLocked"
    :has-existing-queued="hasExistingQueued"
    :queued-error="existingItem?.last_error || ''"
    submit-label="Registrar Inicio de Viaje"
    @back="goBack"
    @submit="onSubmit"
  >
    <div class="space-y-6">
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

      <!-- Selector de Trayecto Stitch Light -->
      <div class="bg-white border border-[#CBD5E1] rounded-2xl p-5 shadow-sm">
        <label class="block text-sm font-extrabold text-[#0B1C30] mb-2">Sentido del Desplazamiento *</label>
        <div class="grid grid-cols-2 gap-3">
          <button
            type="button"
            class="py-3 px-4 rounded-xl font-bold text-sm border transition-all flex items-center justify-center space-x-2"
            :class="form.tipo_trayecto === 'IDA' ? 'bg-[#161E70] text-white border-[#161E70] shadow-sm' : 'bg-[#F4F6FA] text-[#464651] border-[#CBD5E1] hover:bg-slate-200'"
            @click="form.tipo_trayecto = 'IDA'"
          >
            <v-icon icon="mdi-truck-fast" size="20" />
            <span>IDA (Patio -> Cliente)</span>
          </button>
          <button
            type="button"
            class="py-3 px-4 rounded-xl font-bold text-sm border transition-all flex items-center justify-center space-x-2"
            :class="form.tipo_trayecto === 'RETORNO' ? 'bg-[#161E70] text-white border-[#161E70] shadow-sm' : 'bg-[#F4F6FA] text-[#464651] border-[#CBD5E1] hover:bg-slate-200'"
            @click="form.tipo_trayecto = 'RETORNO'"
          >
            <v-icon icon="mdi-keyboard-return" size="20" />
            <span>RETORNO (Cliente -> Patio)</span>
          </button>
        </div>
      </div>

      <!-- Odómetro y Foto -->
      <div class="bg-white border border-[#CBD5E1] rounded-2xl p-5 shadow-sm space-y-4">
        <div>
          <label class="block text-sm font-extrabold text-[#0B1C30] mb-1">Odómetro Salida (Km) *</label>
          <div class="relative">
            <span class="absolute inset-y-0 left-0 pl-4 flex items-center text-slate-400 font-bold">Km</span>
            <input
              v-model="form.km_inicial"
              type="number"
              inputmode="numeric"
              step="1"
              placeholder="Digite lectura actual"
              class="w-full pl-14 pr-4 py-3.5 bg-[#F4F6FA] border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl text-[#0B1C30] font-bold text-lg outline-none transition-colors"
            />
          </div>
          <p v-if="ot && Number(ot.odometro_acumulado) > 0" class="text-[11px] font-semibold text-[#464651] mt-1">
            Última lectura registrada: {{ ot.odometro_acumulado }} km
          </p>
        </div>
        <PhotoSlotV2
          v-model="form.foto_odometro"
          label="Fotografía Odómetro Salida *"
          :required="true"
        />
      </div>

      <!-- Horómetro Camión y Foto -->
      <div class="bg-white border border-[#CBD5E1] rounded-2xl p-5 shadow-sm space-y-4">
        <div>
          <label class="block text-sm font-extrabold text-[#0B1C30] mb-1">Horómetro Camión Salida (Hrs) *</label>
          <div class="relative">
            <span class="absolute inset-y-0 left-0 pl-4 flex items-center text-slate-400 font-bold">Hrs</span>
            <input
              v-model="form.horometro_inicial"
              type="number"
              inputmode="decimal"
              step="0.1"
              placeholder="Digite lectura actual"
              class="w-full pl-14 pr-4 py-3.5 bg-[#F4F6FA] border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl text-[#0B1C30] font-bold text-lg outline-none transition-colors"
            />
          </div>
          <p v-if="ot && Number(ot.horometro_chasis_acumulado) > 0" class="text-[11px] font-semibold text-[#464651] mt-1">
            Última lectura registrada: {{ ot.horometro_chasis_acumulado }} hrs
          </p>
        </div>
        <PhotoSlotV2
          v-model="form.foto_horometro"
          label="Fotografía Horómetro Salida *"
          :required="true"
        />
      </div>

      <!-- Nivel de Combustible (Visible en IDA) -->
      <div v-if="form.tipo_trayecto === 'IDA'" class="bg-white border border-[#CBD5E1] rounded-2xl p-5 shadow-sm">
        <label class="block text-sm font-extrabold text-[#0B1C30] mb-2">Nivel de Combustible Salida *</label>
        <div class="grid grid-cols-4 gap-3">
          <button
            v-for="lvl in ['25%', '50%', '75%', '100%']"
            :key="lvl"
            type="button"
            class="py-3 rounded-xl font-bold text-sm border transition-all text-center"
            :class="form.combustible_salida === lvl ? 'bg-[#E8681A] text-white border-[#E8681A] shadow-sm' : 'bg-[#F4F6FA] text-[#464651] border-[#CBD5E1] hover:bg-slate-200'"
            @click="form.combustible_salida = lvl"
          >
            {{ lvl }}
          </button>
        </div>
      </div>

      <!-- Observación Opcional -->
      <div class="bg-white border border-[#CBD5E1] rounded-2xl p-5 shadow-sm">
        <label class="block text-sm font-extrabold text-[#0B1C30] mb-1">Observación de Salida (Opcional)</label>
        <textarea
          v-model="form.observacion"
          rows="2"
          placeholder="Comentarios sobre el estado del equipo o ruta..."
          class="w-full p-3 bg-[#F4F6FA] border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl text-[#0B1C30] text-sm outline-none transition-colors"
        ></textarea>
      </div>
    </div>
  </HojaLayoutV2>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import HojaLayoutV2 from '@/components/v2/HojaLayoutV2.vue'
import PhotoSlotV2 from '@/components/v2/PhotoSlotV2.vue'
import { useSyncV2Store } from '@/store/syncV2'
import { buildDraftKey, getCatalogoV2 } from '@/offline/dbOfflineV2'
import { fetchServiciosVentanaV2, formatYmdLocal, getUserIdFromStorage } from '@/services/pwaV2Service'

const route = useRoute()
const router = useRouter()
const syncStore = useSyncV2Store()

const idProyecto = Number(route.params.id)
const todayYmd = formatYmdLocal()
const draftKey = buildDraftKey(idProyecto, 'inicio_viaje', todayYmd)

const ot = ref({
  code: `OT #${idProyecto}`,
  company: 'Grúas San Pablo',
  client: 'Cargando...',
  faena: '',
  plate: 'S/P',
  odometro_acumulado: 0,
  horometro_chasis_acumulado: 0
})

const submitting = ref(false)
const hydratedReady = ref(false)
let autoSaveTimer = null
const feedbackError = ref('')
const feedbackSuccess = ref('')

const form = reactive({
  tipo_trayecto: 'IDA',
  km_inicial: '',
  horometro_inicial: '',
  combustible_salida: '75%',
  foto_odometro: { blob: null, previewUrl: '', id_doc: null },
  foto_horometro: { blob: null, previewUrl: '', id_doc: null },
  observacion: ''
})

const existingItem = computed(() => syncStore.findQueuedAction(idProyecto, 'inicio_viaje', todayYmd))
const hasExistingQueued = computed(() => Boolean(existingItem.value))
const isUploadingLocked = computed(() => syncStore.isActionUploading(idProyecto, 'inicio_viaje', todayYmd))

onMounted(async () => {
  await syncStore.refreshState()

  try {
    let catalogo = await getCatalogoV2('v2_servicios_ventana')
    if (!Array.isArray(catalogo) || catalogo.length === 0) {
      catalogo = await fetchServiciosVentanaV2()
    }
    if (Array.isArray(catalogo)) {
      const encontrada = catalogo.find((o) => Number(o.id_proyecto) === idProyecto)
      if (encontrada) {
        ot.value = encontrada
      }
    }
  } catch (err) {
    console.warn('[InicioViajeV2] Error cargando OT:', err)
  }

  try {
    if (existingItem.value) {
      const qPayload = existingItem.value.payload || {}
      if (qPayload.tipo_trayecto) form.tipo_trayecto = qPayload.tipo_trayecto
      if (qPayload.km_inicial !== undefined && qPayload.km_inicial !== null) form.km_inicial = qPayload.km_inicial
      if (qPayload.horometro_inicial !== undefined && qPayload.horometro_inicial !== null) form.horometro_inicial = qPayload.horometro_inicial
      if (qPayload.combustible_salida) form.combustible_salida = qPayload.combustible_salida
      if (qPayload.observacion !== undefined) form.observacion = qPayload.observacion

      const units = Array.isArray(existingItem.value.units) ? existingItem.value.units : []
      const uOdo = units.find((u) => u.key === 'foto_odometro_salida')
      if (uOdo?.blob instanceof Blob) {
        form.foto_odometro = { blob: uOdo.blob, previewUrl: URL.createObjectURL(uOdo.blob), id_doc: null }
      } else if (uOdo?.id_doc || qPayload.id_doc_foto_odometro_salida) {
        form.foto_odometro = { blob: null, previewUrl: '', id_doc: Number(uOdo?.id_doc || qPayload.id_doc_foto_odometro_salida) }
      }

      const uHoro = units.find((u) => u.key === 'foto_horometro_salida')
      if (uHoro?.blob instanceof Blob) {
        form.foto_horometro = { blob: uHoro.blob, previewUrl: URL.createObjectURL(uHoro.blob), id_doc: null }
      } else if (uHoro?.id_doc || qPayload.id_doc_foto_horometro_salida) {
        form.foto_horometro = { blob: null, previewUrl: '', id_doc: Number(uHoro?.id_doc || qPayload.id_doc_foto_horometro_salida) }
      }
    } else {
      const draft = await syncStore.loadDraft(draftKey)
      if (draft?.payload) {
        if (draft.payload.tipo_trayecto) form.tipo_trayecto = draft.payload.tipo_trayecto
        if (draft.payload.km_inicial !== undefined && draft.payload.km_inicial !== null) {
          form.km_inicial = draft.payload.km_inicial
        }
        if (draft.payload.horometro_inicial !== undefined && draft.payload.horometro_inicial !== null) {
          form.horometro_inicial = draft.payload.horometro_inicial
        }
        if (draft.payload.combustible_salida) form.combustible_salida = draft.payload.combustible_salida
        if (draft.payload.observacion !== undefined) form.observacion = draft.payload.observacion
      }
      if (draft?.blobs?.foto_odometro instanceof Blob) {
        form.foto_odometro = {
          blob: draft.blobs.foto_odometro,
          previewUrl: URL.createObjectURL(draft.blobs.foto_odometro),
          id_doc: null
        }
      }
      if (draft?.blobs?.foto_horometro instanceof Blob) {
        form.foto_horometro = {
          blob: draft.blobs.foto_horometro,
          previewUrl: URL.createObjectURL(draft.blobs.foto_horometro),
          id_doc: null
        }
      }
    }
  } catch (err) {
    console.warn('[InicioViajeV2] Error cargando respaldo silencioso:', err)
  } finally {
    hydratedReady.value = true
  }
})

function goBack () {
  router.push(`/v2/ot/${idProyecto}`)
}

async function persistSilentRecovery () {
  if (!hydratedReady.value || submitting.value || isUploadingLocked.value || hasExistingQueued.value) return
  const hasData = Boolean(
    form.km_inicial !== '' ||
    form.horometro_inicial !== '' ||
    form.observacion ||
    form.foto_odometro?.blob instanceof Blob ||
    form.foto_horometro?.blob instanceof Blob
  )
  if (!hasData) return
  await syncStore.saveSilentRecovery({
    draft_key: draftKey,
    id_proyecto: idProyecto,
    ot_code: ot.value?.code || `OT #${idProyecto}`,
    action_key: 'inicio_viaje',
    target_date: todayYmd,
    label: 'Inicio de Viaje',
    route_path: route.fullPath,
    payload: {
      tipo_trayecto: form.tipo_trayecto,
      km_inicial: form.km_inicial,
      horometro_inicial: form.horometro_inicial,
      combustible_salida: form.combustible_salida,
      observacion: form.observacion
    },
    blobs: {
      ...(form.foto_odometro?.blob instanceof Blob ? { foto_odometro: form.foto_odometro.blob } : {}),
      ...(form.foto_horometro?.blob instanceof Blob ? { foto_horometro: form.foto_horometro.blob } : {})
    }
  })
}

function scheduleSilentRecovery () {
  if (!hydratedReady.value || submitting.value || isUploadingLocked.value || hasExistingQueued.value) return
  if (autoSaveTimer) clearTimeout(autoSaveTimer)
  autoSaveTimer = setTimeout(() => {
    persistSilentRecovery()
  }, 650)
}

watch(form, scheduleSilentRecovery, { deep: true })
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

  if (form.km_inicial === '' || form.km_inicial === null || Number(form.km_inicial) <= 0) {
    feedbackError.value = 'Debes digitar manualmente el Odómetro de salida (> 0 km).'
    return
  }
  if (form.horometro_inicial === '' || form.horometro_inicial === null || Number(form.horometro_inicial) < 0) {
    feedbackError.value = 'Debes digitar manualmente el Horómetro de salida.'
    return
  }
  if (!form.foto_odometro?.blob && !form.foto_odometro?.id_doc) {
    feedbackError.value = 'La fotografía del odómetro de salida es obligatoria.'
    return
  }
  if (!form.foto_horometro?.blob && !form.foto_horometro?.id_doc) {
    feedbackError.value = 'La fotografía del horómetro de salida es obligatoria.'
    return
  }

  submitting.value = true
  try {
    const clientUuid = existingItem.value?.client_uuid || ('uuid_iv_' + Date.now() + '_' + Math.random().toString(36).slice(2, 9))
    const userId = Number(getUserIdFromStorage() || 55)

    const units = []
    if (form.foto_odometro?.blob instanceof Blob) {
      units.push({
        key: 'foto_odometro_salida',
        blob: form.foto_odometro.blob,
        status: 'PENDING',
        id_doc: null,
        meta: { modulo: 'viajes', tipo_doc: 'FOTO_ODOMETRO_SALIDA', name_doc_orig: 'odo_salida.jpg' },
        fieldPath: 'id_doc_foto_odometro_salida',
        transform: 'ID_DOC'
      })
    }
    if (form.foto_horometro?.blob instanceof Blob) {
      units.push({
        key: 'foto_horometro_salida',
        blob: form.foto_horometro.blob,
        status: 'PENDING',
        id_doc: null,
        meta: { modulo: 'viajes', tipo_doc: 'FOTO_HOROMETRO_SALIDA', name_doc_orig: 'horo_salida.jpg' },
        fieldPath: 'id_doc_foto_horometro_salida',
        transform: 'ID_DOC'
      })
    }

    const payload = {
      client_uuid: clientUuid,
      id_proyecto: idProyecto,
      id_equipo: ot.value?.id_equipo || null,
      id_user_chofer: userId,
      tipo_trayecto: form.tipo_trayecto,
      km_inicial: Number(form.km_inicial),
      horometro_inicial: Number(form.horometro_inicial),
      combustible_salida: form.tipo_trayecto === 'IDA' ? form.combustible_salida : null,
      id_doc_foto_odometro_salida: form.foto_odometro?.id_doc || null,
      id_doc_foto_horometro_salida: form.foto_horometro?.id_doc || null,
      pin_hash: null,
      observacion: form.observacion || '',
      latitud: null,
      longitud: null,
      device_timestamp: new Date().toISOString()
    }

    if (typeof navigator !== 'undefined' && navigator.geolocation) {
      try {
        await new Promise((resolve) => {
          navigator.geolocation.getCurrentPosition(
            (pos) => {
              payload.latitud = pos.coords.latitude
              payload.longitud = pos.coords.longitude
              resolve()
            },
            () => resolve(),
            { timeout: 3500, maximumAge: 60000 }
          )
        })
      } catch {
        // Ignorar fallo GPS
      }
    }

    const op = {
      client_uuid: clientUuid,
      id_proyecto: idProyecto,
      ot_code: ot.value?.code || `OT #${idProyecto}`,
      action_key: 'inicio_viaje',
      target_date: todayYmd,
      draft_key: draftKey,
      label: 'Inicio de Viaje',
      route_path: route.fullPath,
      method: 'POST',
      url: '/viajes/pwa-v2/inicio',
      payload,
      units
    }

    if (existingItem.value && existingItem.value.estado_sync !== 'SINCRONIZANDO') {
      await syncStore.replaceQueuedOperation(existingItem.value.client_uuid, op)
    } else {
      await syncStore.queueOperation(op)
    }

    router.push(`/v2/ot/${idProyecto}`)
  } catch (err) {
    feedbackError.value = 'Error al encolar inicio de viaje: ' + (err?.message || err)
  } finally {
    submitting.value = false
  }
}
</script>
