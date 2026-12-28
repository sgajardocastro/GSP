<template>
  <HojaLayoutV2
    :title="'Carga de Combustible'"
    :subtitle="'Registro independiente de abastecimiento para equipo o camión'"
    :ot="ot"
    :submitting="submitting"
    :is-uploading-locked="isUploadingLocked"
    :has-existing-queued="hasExistingQueued"
    :queued-error="existingItem?.last_error || ''"
    submit-label="Registrar Carga de Combustible"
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

      <!-- Selección de Estanque Stitch Light -->
      <div class="bg-white border border-[#CBD5E1] rounded-2xl p-5 shadow-sm">
        <label class="block text-sm font-extrabold text-[#0B1C30] mb-2">Estanque Abastecido *</label>
        <div class="grid grid-cols-3 gap-2.5">
          <button
            type="button"
            class="py-3 px-3 rounded-xl font-bold text-xs border transition-all flex flex-col items-center justify-center space-y-1 text-center"
            :class="form.tipo_estanque === 'ESTANQUE_CHASIS' ? 'bg-[#161E70] text-white border-[#161E70] shadow-sm' : 'bg-[#F4F6FA] text-[#464651] border-[#CBD5E1] hover:bg-slate-200'"
            @click="form.tipo_estanque = 'ESTANQUE_CHASIS'"
          >
            <v-icon icon="mdi-truck" size="18" />
            <span>Chasis Camión</span>
          </button>
          <button
            type="button"
            class="py-3 px-3 rounded-xl font-bold text-xs border transition-all flex flex-col items-center justify-center space-y-1 text-center"
            :class="form.tipo_estanque === 'SUPERESTRUCTURA_GRUA' ? 'bg-[#161E70] text-white border-[#161E70] shadow-sm' : 'bg-[#F4F6FA] text-[#464651] border-[#CBD5E1] hover:bg-slate-200'"
            @click="form.tipo_estanque = 'SUPERESTRUCTURA_GRUA'"
          >
            <v-icon icon="mdi-engine-outline" size="18" />
            <span>Superestructura</span>
          </button>
          <button
            type="button"
            class="py-3 px-3 rounded-xl font-bold text-xs border transition-all flex flex-col items-center justify-center space-y-1 text-center"
            :class="form.tipo_estanque === 'AUXILIAR_RESERVA' ? 'bg-[#161E70] text-white border-[#161E70] shadow-sm' : 'bg-[#F4F6FA] text-[#464651] border-[#CBD5E1] hover:bg-slate-200'"
            @click="form.tipo_estanque = 'AUXILIAR_RESERVA'"
          >
            <v-icon icon="mdi-fuel" size="18" />
            <span>Auxiliar / Reserva</span>
          </button>
        </div>
      </div>

      <!-- Litros y Monto CLP -->
      <div class="bg-white border border-[#CBD5E1] rounded-2xl p-5 shadow-sm grid grid-cols-2 gap-4">
        <div>
          <label class="block text-sm font-extrabold text-[#0B1C30] mb-1">Litros *</label>
          <input
            v-model="form.litros"
            type="number"
            inputmode="decimal"
            step="0.1"
            placeholder="Ej. 180"
            class="w-full px-4 py-3.5 bg-[#F4F6FA] border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl text-[#0B1C30] font-bold text-base outline-none transition-colors"
          />
        </div>
        <div>
          <label class="block text-sm font-extrabold text-[#0B1C30] mb-1">Monto CLP * (0 = Patio)</label>
          <input
            v-model="form.monto"
            type="number"
            inputmode="numeric"
            step="1"
            min="0"
            placeholder="0 o monto voucher"
            class="w-full px-4 py-3.5 bg-[#F4F6FA] border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl text-[#0B1C30] font-bold text-base outline-none transition-colors"
          />
        </div>
      </div>

      <!-- N° Voucher y Odómetro / Horómetro (Cero prellenado) -->
      <div class="bg-white border border-[#CBD5E1] rounded-2xl p-5 shadow-sm space-y-4">
        <div>
          <label class="block text-sm font-extrabold text-[#0B1C30] mb-1">N° de Voucher / Copec (Opcional)</label>
          <input
            v-model="form.numero_comprobante"
            type="text"
            placeholder="Ej. COPEC-99812"
            class="w-full px-4 py-3.5 bg-[#F4F6FA] border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl text-[#0B1C30] font-bold text-base outline-none transition-colors"
          />
        </div>
        <div class="grid grid-cols-2 gap-4">
          <div>
            <label class="block text-sm font-extrabold text-[#0B1C30] mb-1">Odómetro Actual (Km)</label>
            <input
              v-model="form.odometro"
              type="number"
              inputmode="numeric"
              step="1"
              placeholder="Digite lectura"
              class="w-full px-4 py-3.5 bg-[#F4F6FA] border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl text-[#0B1C30] font-bold text-base outline-none transition-colors"
            />
            <p v-if="ot && Number(ot.odometro_acumulado) > 0" class="text-[11px] font-semibold text-[#464651] mt-1">
              Última lectura registrada: {{ ot.odometro_acumulado }} km
            </p>
          </div>
          <div>
            <label class="block text-sm font-extrabold text-[#0B1C30] mb-1">Horómetro Actual (Hrs)</label>
            <input
              v-model="form.horometro"
              type="number"
              inputmode="decimal"
              step="0.1"
              placeholder="Digite lectura"
              class="w-full px-4 py-3.5 bg-[#F4F6FA] border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl text-[#0B1C30] font-bold text-base outline-none transition-colors"
            />
            <p v-if="ot && Number(ot.horometro_chasis_acumulado) > 0" class="text-[11px] font-semibold text-[#464651] mt-1">
              Última lectura registrada: {{ ot.horometro_chasis_acumulado }} hrs
            </p>
          </div>
        </div>
        <p class="text-[11px] font-semibold text-[#464651]">
          * Ingrese al menos Odómetro o Horómetro actual del tablero.
        </p>
      </div>

      <!-- Fotografías Obligatoria Voucher y Opcional Tablero -->
      <div class="bg-white border border-[#CBD5E1] rounded-2xl p-5 shadow-sm space-y-5">
        <PhotoSlotV2
          v-model="form.foto_voucher"
          label="Fotografía Voucher o Surtidor *"
          :required="true"
        />
        <PhotoSlotV2
          v-model="form.foto_tablero"
          label="Fotografía Tablero / Odómetro (Opcional)"
          :required="false"
        />
      </div>

      <!-- Observación -->
      <div class="bg-white border border-[#CBD5E1] rounded-2xl p-5 shadow-sm">
        <label class="block text-sm font-extrabold text-[#0B1C30] mb-1">Observación (Opcional)</label>
        <textarea
          v-model="form.observacion"
          rows="2"
          placeholder="Lugar de carga, estación de servicio o detalles..."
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
const targetSlot = computed(() => String(route.query.slot || ''))
const draftKey = buildDraftKey(idProyecto, 'combustible', targetSlot.value || todayYmd)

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
  tipo_estanque: 'ESTANQUE_CHASIS',
  litros: '',
  monto: '',
  numero_comprobante: '',
  odometro: '',
  horometro: '',
  foto_voucher: { blob: null, previewUrl: '', id_doc: null },
  foto_tablero: { blob: null, previewUrl: '', id_doc: null },
  observacion: ''
})

const existingItem = computed(() => {
  if (!targetSlot.value) return null
  return syncStore.findQueuedAction(idProyecto, 'combustible', targetSlot.value)
})
const hasExistingQueued = computed(() => Boolean(existingItem.value))
const isUploadingLocked = computed(() => {
  if (!targetSlot.value) return false
  return syncStore.isActionUploading(idProyecto, 'combustible', targetSlot.value)
})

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
    console.warn('[CargaCombustibleV2] Error cargando OT:', err)
  }

  try {
    if (existingItem.value) {
      const qPayload = existingItem.value.payload || {}
      if (qPayload.tipo_estanque) form.tipo_estanque = qPayload.tipo_estanque
      if (qPayload.litros !== undefined && qPayload.litros !== null) form.litros = qPayload.litros
      if (qPayload.monto !== undefined && qPayload.monto !== null) form.monto = qPayload.monto
      if (qPayload.numero_comprobante !== undefined) form.numero_comprobante = qPayload.numero_comprobante
      if (qPayload.odometro !== undefined && qPayload.odometro !== null) form.odometro = qPayload.odometro
      if (qPayload.horometro !== undefined && qPayload.horometro !== null) form.horometro = qPayload.horometro
      if (qPayload.observacion !== undefined) form.observacion = qPayload.observacion

      const units = Array.isArray(existingItem.value.units) ? existingItem.value.units : []
      const uVou = units.find((u) => u.key === 'foto_voucher')
      if (uVou?.blob instanceof Blob) {
        form.foto_voucher = { blob: uVou.blob, previewUrl: URL.createObjectURL(uVou.blob), id_doc: null }
      } else if (uVou?.id_doc || qPayload.id_doc_foto_voucher) {
        form.foto_voucher = { blob: null, previewUrl: '', id_doc: Number(uVou?.id_doc || qPayload.id_doc_foto_voucher) }
      }

      const uTab = units.find((u) => u.key === 'foto_tablero')
      if (uTab?.blob instanceof Blob) {
        form.foto_tablero = { blob: uTab.blob, previewUrl: URL.createObjectURL(uTab.blob), id_doc: null }
      } else if (uTab?.id_doc || qPayload.id_doc_foto_tablero) {
        form.foto_tablero = { blob: null, previewUrl: '', id_doc: Number(uTab?.id_doc || qPayload.id_doc_foto_tablero) }
      }
    } else {
      const draft = await syncStore.loadDraft(draftKey)
      if (draft?.payload) {
        if (draft.payload.tipo_estanque) form.tipo_estanque = draft.payload.tipo_estanque
        if (draft.payload.litros !== undefined && draft.payload.litros !== null) form.litros = draft.payload.litros
        if (draft.payload.monto !== undefined && draft.payload.monto !== null) form.monto = draft.payload.monto
        if (draft.payload.numero_comprobante !== undefined) form.numero_comprobante = draft.payload.numero_comprobante
        if (draft.payload.odometro !== undefined && draft.payload.odometro !== null) form.odometro = draft.payload.odometro
        if (draft.payload.horometro !== undefined && draft.payload.horometro !== null) form.horometro = draft.payload.horometro
        if (draft.payload.observacion !== undefined) form.observacion = draft.payload.observacion
      }
      if (draft?.blobs?.foto_voucher instanceof Blob) {
        form.foto_voucher = {
          blob: draft.blobs.foto_voucher,
          previewUrl: URL.createObjectURL(draft.blobs.foto_voucher),
          id_doc: null
        }
      }
      if (draft?.blobs?.foto_tablero instanceof Blob) {
        form.foto_tablero = {
          blob: draft.blobs.foto_tablero,
          previewUrl: URL.createObjectURL(draft.blobs.foto_tablero),
          id_doc: null
        }
      }
    }
  } catch (err) {
    console.warn('[CargaCombustibleV2] Error cargando respaldo silencioso:', err)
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
    form.litros !== '' ||
    form.monto !== '' ||
    form.odometro !== '' ||
    form.horometro !== '' ||
    form.foto_voucher?.blob instanceof Blob ||
    form.foto_tablero?.blob instanceof Blob
  )
  if (!hasData) return
  await syncStore.saveSilentRecovery({
    draft_key: draftKey,
    id_proyecto: idProyecto,
    ot_code: ot.value?.code || `OT #${idProyecto}`,
    action_key: 'combustible',
    target_date: targetSlot.value || todayYmd,
    label: 'Carga de Combustible',
    route_path: route.fullPath,
    payload: {
      tipo_estanque: form.tipo_estanque,
      litros: form.litros,
      monto: form.monto,
      numero_comprobante: form.numero_comprobante,
      odometro: form.odometro,
      horometro: form.horometro,
      observacion: form.observacion
    },
    blobs: {
      ...(form.foto_voucher?.blob instanceof Blob ? { foto_voucher: form.foto_voucher.blob } : {}),
      ...(form.foto_tablero?.blob instanceof Blob ? { foto_tablero: form.foto_tablero.blob } : {})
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

  if (form.litros === '' || form.litros === null || Number(form.litros) <= 0) {
    feedbackError.value = 'Debes ingresar una cantidad de Litros mayor a 0.'
    return
  }
  if (form.monto === '' || form.monto === null || Number(form.monto) < 0) {
    feedbackError.value = 'Debes ingresar el Monto CLP (ingresa 0 si es surtidor interno de patio).'
    return
  }
  const hasOdometro = form.odometro !== '' && form.odometro !== null && Number(form.odometro) > 0
  const hasHorometro = form.horometro !== '' && form.horometro !== null && Number(form.horometro) > 0
  if (!hasOdometro && !hasHorometro) {
    feedbackError.value = 'Debes digitar manualmente al menos el Odómetro o el Horómetro actual.'
    return
  }
  if (!form.foto_voucher?.blob && !form.foto_voucher?.id_doc) {
    feedbackError.value = 'La fotografía del voucher o surtidor es obligatoria.'
    return
  }

  submitting.value = true
  try {
    const slotKey = targetSlot.value || `${todayYmd}_${Date.now()}`
    const clientUuid = existingItem.value?.client_uuid || ('uuid_c_' + Date.now() + '_' + Math.random().toString(36).slice(2, 9))
    const userId = Number(getUserIdFromStorage() || 55)

    const units = []
    if (form.foto_voucher?.blob instanceof Blob) {
      units.push({
        key: 'foto_voucher',
        blob: form.foto_voucher.blob,
        status: 'PENDING',
        id_doc: null,
        meta: { modulo: 'combustible', tipo_doc: 'FOTO_VOUCHER', name_doc_orig: 'voucher.jpg' },
        fieldPath: 'id_doc_foto_voucher',
        transform: 'ID_DOC'
      })
    }
    if (form.foto_tablero?.blob instanceof Blob) {
      units.push({
        key: 'foto_tablero',
        blob: form.foto_tablero.blob,
        status: 'PENDING',
        id_doc: null,
        meta: { modulo: 'combustible', tipo_doc: 'FOTO_TABLERO_COMBUSTIBLE', name_doc_orig: 'tablero.jpg' },
        fieldPath: 'id_doc_foto_tablero',
        transform: 'ID_DOC'
      })
    }

    const payload = {
      client_uuid: clientUuid,
      id_proyecto: idProyecto,
      id_equipo: ot.value?.id_equipo || null,
      id_user: userId,
      tipo_estanque: form.tipo_estanque,
      litros: Number(form.litros),
      monto: Number(form.monto),
      odometro: hasOdometro ? Number(form.odometro) : null,
      horometro: hasHorometro ? Number(form.horometro) : null,
      numero_comprobante: form.numero_comprobante || '',
      id_doc_foto_voucher: form.foto_voucher?.id_doc || null,
      id_doc_foto_tablero: form.foto_tablero?.id_doc || null,
      observacion: form.observacion || '',
      device_timestamp: new Date().toISOString()
    }

    const op = {
      client_uuid: clientUuid,
      id_proyecto: idProyecto,
      ot_code: ot.value?.code || `OT #${idProyecto}`,
      action_key: 'combustible',
      target_date: slotKey,
      draft_key: draftKey,
      label: 'Carga de Combustible',
      route_path: `/v2/ot/${idProyecto}/combustible?slot=${encodeURIComponent(slotKey)}`,
      method: 'POST',
      url: '/viajes/pwa-v2/combustible',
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
    feedbackError.value = 'Error al encolar carga de combustible: ' + (err?.message || err)
  } finally {
    submitting.value = false
  }
}
</script>
