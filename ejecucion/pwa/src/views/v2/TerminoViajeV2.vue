<template>
  <HojaLayoutV2
    :title="'Término de Viaje'"
    :subtitle="'Registro de arribo a faena o retorno a base GSP'"
    :ot="ot"
    :submitting="submitting"
    :is-uploading-locked="isUploadingLocked"
    :has-existing-queued="hasExistingQueued"
    :queued-error="existingItem?.last_error || ''"
    submit-label="Registrar Término de Viaje"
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

      <!-- Selector de Destino Stitch Light -->
      <div class="bg-white border border-[#CBD5E1] rounded-2xl p-5 shadow-sm">
        <label class="block text-sm font-extrabold text-[#0B1C30] mb-2">Destino del Arribo *</label>
        <div class="grid grid-cols-2 gap-3">
          <button
            type="button"
            class="py-3 px-4 rounded-xl font-bold text-sm border transition-all flex items-center justify-center space-x-2"
            :class="form.destino_llegada === 'FAENA_CLIENTE' ? 'bg-[#161E70] text-white border-[#161E70] shadow-sm' : 'bg-[#F4F6FA] text-[#464651] border-[#CBD5E1] hover:bg-slate-200'"
            @click="form.destino_llegada = 'FAENA_CLIENTE'"
          >
            <v-icon icon="mdi-map-marker" size="20" />
            <span>Faena Cliente</span>
          </button>
          <button
            type="button"
            class="py-3 px-4 rounded-xl font-bold text-sm border transition-all flex items-center justify-center space-x-2"
            :class="form.destino_llegada === 'PATIO_GSP' ? 'bg-[#161E70] text-white border-[#161E70] shadow-sm' : 'bg-[#F4F6FA] text-[#464651] border-[#CBD5E1] hover:bg-slate-200'"
            @click="form.destino_llegada = 'PATIO_GSP'"
          >
            <v-icon icon="mdi-home-outline" size="20" />
            <span>Patio / Base GSP</span>
          </button>
        </div>
      </div>

      <!-- Odómetro Llegada y Foto -->
      <div class="bg-white border border-[#CBD5E1] rounded-2xl p-5 shadow-sm space-y-4">
        <div>
          <label class="block text-sm font-extrabold text-[#0B1C30] mb-1">Odómetro Llegada (Km) *</label>
          <div class="relative">
            <span class="absolute inset-y-0 left-0 pl-4 flex items-center text-slate-400 font-bold">Km</span>
            <input
              v-model="form.km_final"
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
          label="Fotografía Odómetro Llegada *"
          :required="true"
        />
      </div>

      <!-- Horómetro Camión Llegada y Foto -->
      <div class="bg-white border border-[#CBD5E1] rounded-2xl p-5 shadow-sm space-y-4">
        <div>
          <label class="block text-sm font-extrabold text-[#0B1C30] mb-1">Horómetro Camión Llegada (Hrs) *</label>
          <div class="relative">
            <span class="absolute inset-y-0 left-0 pl-4 flex items-center text-slate-400 font-bold">Hrs</span>
            <input
              v-model="form.horometro_final"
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
          label="Fotografía Horómetro Llegada *"
          :required="true"
        />
      </div>

      <!-- Nivel de Combustible Llegada (Visible en RETORNO a PATIO_GSP) -->
      <div v-if="form.destino_llegada === 'PATIO_GSP'" class="bg-white border border-[#CBD5E1] rounded-2xl p-5 shadow-sm">
        <label class="block text-sm font-extrabold text-[#0B1C30] mb-2">Nivel de Combustible Llegada *</label>
        <div class="grid grid-cols-4 gap-3">
          <button
            v-for="lvl in ['25%', '50%', '75%', '100%']"
            :key="lvl"
            type="button"
            class="py-3 rounded-xl font-bold text-sm border transition-all text-center"
            :class="form.combustible_llegada === lvl ? 'bg-[#E8681A] text-white border-[#E8681A] shadow-sm' : 'bg-[#F4F6FA] text-[#464651] border-[#CBD5E1] hover:bg-slate-200'"
            @click="form.combustible_llegada = lvl"
          >
            {{ lvl }}
          </button>
        </div>
      </div>

      <!-- Observación Opcional -->
      <div class="bg-white border border-[#CBD5E1] rounded-2xl p-5 shadow-sm">
        <label class="block text-sm font-extrabold text-[#0B1C30] mb-1">Observación de Término (Opcional)</label>
        <textarea
          v-model="form.obs_termino"
          rows="2"
          placeholder="Novedades durante el trayecto o arribo..."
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
const draftKey = buildDraftKey(idProyecto, 'termino_viaje', todayYmd)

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
  destino_llegada: 'FAENA_CLIENTE',
  km_final: '',
  horometro_final: '',
  combustible_llegada: '50%',
  foto_odometro: { blob: null, previewUrl: '', id_doc: null },
  foto_horometro: { blob: null, previewUrl: '', id_doc: null },
  obs_termino: ''
})

const existingItem = computed(() => syncStore.findQueuedAction(idProyecto, 'termino_viaje', todayYmd))
const hasExistingQueued = computed(() => Boolean(existingItem.value))
const isUploadingLocked = computed(() => syncStore.isActionUploading(idProyecto, 'termino_viaje', todayYmd))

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
    console.warn('[TerminoViajeV2] Error cargando OT:', err)
  }

  try {
    if (existingItem.value) {
      const qPayload = existingItem.value.payload || {}
      if (qPayload.destino_llegada) form.destino_llegada = qPayload.destino_llegada
      if (qPayload.km_final !== undefined && qPayload.km_final !== null) form.km_final = qPayload.km_final
      if (qPayload.horometro_final !== undefined && qPayload.horometro_final !== null) form.horometro_final = qPayload.horometro_final
      if (qPayload.combustible_llegada) form.combustible_llegada = qPayload.combustible_llegada
      if (qPayload.obs_termino !== undefined) form.obs_termino = qPayload.obs_termino

      const units = Array.isArray(existingItem.value.units) ? existingItem.value.units : []
      const uOdo = units.find((u) => u.key === 'foto_odometro_llegada')
      if (uOdo?.blob instanceof Blob) {
        form.foto_odometro = { blob: uOdo.blob, previewUrl: URL.createObjectURL(uOdo.blob), id_doc: null }
      } else if (uOdo?.id_doc || qPayload.id_doc_foto_odometro_llegada) {
        form.foto_odometro = { blob: null, previewUrl: '', id_doc: Number(uOdo?.id_doc || qPayload.id_doc_foto_odometro_llegada) }
      }

      const uHoro = units.find((u) => u.key === 'foto_horometro_llegada')
      if (uHoro?.blob instanceof Blob) {
        form.foto_horometro = { blob: uHoro.blob, previewUrl: URL.createObjectURL(uHoro.blob), id_doc: null }
      } else if (uHoro?.id_doc || qPayload.id_doc_foto_horometro_llegada) {
        form.foto_horometro = { blob: null, previewUrl: '', id_doc: Number(uHoro?.id_doc || qPayload.id_doc_foto_horometro_llegada) }
      }
    } else {
      const draft = await syncStore.loadDraft(draftKey)
      if (draft?.payload) {
        if (draft.payload.destino_llegada) form.destino_llegada = draft.payload.destino_llegada
        if (draft.payload.km_final !== undefined && draft.payload.km_final !== null) {
          form.km_final = draft.payload.km_final
        }
        if (draft.payload.horometro_final !== undefined && draft.payload.horometro_final !== null) {
          form.horometro_final = draft.payload.horometro_final
        }
        if (draft.payload.combustible_llegada) form.combustible_llegada = draft.payload.combustible_llegada
        if (draft.payload.obs_termino !== undefined) form.obs_termino = draft.payload.obs_termino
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
    console.warn('[TerminoViajeV2] Error cargando respaldo silencioso:', err)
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
    form.km_final !== '' ||
    form.horometro_final !== '' ||
    form.obs_termino ||
    form.foto_odometro?.blob instanceof Blob ||
    form.foto_horometro?.blob instanceof Blob
  )
  if (!hasData) return
  await syncStore.saveSilentRecovery({
    draft_key: draftKey,
    id_proyecto: idProyecto,
    ot_code: ot.value?.code || `OT #${idProyecto}`,
    action_key: 'termino_viaje',
    target_date: todayYmd,
    label: 'Término de Viaje',
    route_path: route.fullPath,
    payload: {
      destino_llegada: form.destino_llegada,
      km_final: form.km_final,
      horometro_final: form.horometro_final,
      combustible_llegada: form.combustible_llegada,
      obs_termino: form.obs_termino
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

  if (form.km_final === '' || form.km_final === null || Number(form.km_final) <= 0) {
    feedbackError.value = 'Debes digitar manualmente el Odómetro de llegada (> 0 km).'
    return
  }
  if (form.horometro_final === '' || form.horometro_final === null || Number(form.horometro_final) < 0) {
    feedbackError.value = 'Debes digitar manualmente el Horómetro de llegada.'
    return
  }
  if (!form.foto_odometro?.blob && !form.foto_odometro?.id_doc) {
    feedbackError.value = 'La fotografía del odómetro de llegada es obligatoria.'
    return
  }
  if (!form.foto_horometro?.blob && !form.foto_horometro?.id_doc) {
    feedbackError.value = 'La fotografía del horómetro de llegada es obligatoria.'
    return
  }

  submitting.value = true
  try {
    const clientUuid = existingItem.value?.client_uuid || ('uuid_tv_' + Date.now() + '_' + Math.random().toString(36).slice(2, 9))
    const userId = Number(getUserIdFromStorage() || 55)

    const units = []
    if (form.foto_odometro?.blob instanceof Blob) {
      units.push({
        key: 'foto_odometro_llegada',
        blob: form.foto_odometro.blob,
        status: 'PENDING',
        id_doc: null,
        meta: { modulo: 'viajes', tipo_doc: 'FOTO_ODOMETRO_LLEGADA', name_doc_orig: 'odo_llegada.jpg' },
        fieldPath: 'id_doc_foto_odometro_llegada',
        transform: 'ID_DOC'
      })
    }
    if (form.foto_horometro?.blob instanceof Blob) {
      units.push({
        key: 'foto_horometro_llegada',
        blob: form.foto_horometro.blob,
        status: 'PENDING',
        id_doc: null,
        meta: { modulo: 'viajes', tipo_doc: 'FOTO_HOROMETRO_LLEGADA', name_doc_orig: 'horo_llegada.jpg' },
        fieldPath: 'id_doc_foto_horometro_llegada',
        transform: 'ID_DOC'
      })
    }

    const payload = {
      client_uuid: clientUuid,
      id_proyecto: idProyecto,
      id_equipo: ot.value?.id_equipo || null,
      id_user_chofer: userId,
      destino_llegada: form.destino_llegada,
      km_final: Number(form.km_final),
      horometro_final: Number(form.horometro_final),
      combustible_llegada: form.destino_llegada === 'PATIO_GSP' ? form.combustible_llegada : null,
      id_doc_foto_odometro_llegada: form.foto_odometro?.id_doc || null,
      id_doc_foto_horometro_llegada: form.foto_horometro?.id_doc || null,
      obs_termino: form.obs_termino || '',
      pin_hash: null,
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
      action_key: 'termino_viaje',
      target_date: todayYmd,
      draft_key: draftKey,
      label: 'Término de Viaje',
      route_path: route.fullPath,
      method: 'POST',
      url: '/viajes/pwa-v2/termino',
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
    feedbackError.value = 'Error al encolar término de viaje: ' + (err?.message || err)
  } finally {
    submitting.value = false
  }
}
</script>
