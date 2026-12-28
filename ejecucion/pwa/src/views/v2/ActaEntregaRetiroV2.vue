<template>
  <HojaLayoutV2
    :title="modo === 'retiro' ? 'Acta de Retiro de Equipo' : 'Acta de Entrega de Equipo'"
    subtitle="Inspección oficial de 19 ítems y registro fotográfico 360°"
    :ot="ot"
    :submitting="guardando"
    :is-uploading-locked="isUploadingLocked"
    :has-existing-queued="hasExistingQueued"
    :queued-error="existingItem?.last_error || ''"
    :submit-label="modo === 'retiro' ? 'Emitir y cerrar Acta de Retiro' : 'Emitir y cerrar Acta de Entrega'"
    @back="volverAtras"
    @submit="solicitarConfirmacionCierre"
  >
    <div class="space-y-5">
      <div
        v-if="feedbackError"
        role="alert"
        class="rounded-2xl bg-[#FEE2E2] border border-[#FCA5A5] p-3.5 text-xs font-extrabold text-[#991B1B] flex items-start gap-2"
      >
        <v-icon size="18" color="#991B1B" class="shrink-0 mt-0.5">mdi-alert-circle-outline</v-icon>
        <span>{{ feedbackError }}</span>
      </div>

      <div
        v-if="feedbackSuccess"
        role="status"
        class="rounded-2xl bg-[#DCFCE7] border border-[#86EFAC] p-3.5 text-xs font-extrabold text-[#166534] flex items-start gap-2"
      >
        <v-icon size="18" color="#166534" class="shrink-0 mt-0.5">mdi-check-circle-outline</v-icon>
        <span>{{ feedbackSuccess }}</span>
      </div>

      <!-- Tarjeta Principal -->
      <div class="bg-white rounded-2xl shadow-sm border border-[#CBD5E1] p-5 space-y-5">
        <div class="flex items-center justify-between border-b border-[#E2E8F0] pb-3.5 gap-2">
          <div>
            <h2 class="text-base font-extrabold text-[#0B1C30] capitalize">Acta de {{ modo }} de Plataforma</h2>
            <p class="text-xs font-semibold text-[#464651]">Checklist oficial BSM y respaldo fotográfico 360°</p>
          </div>
          <span
            class="text-xs px-3 py-1 rounded-full font-extrabold uppercase shrink-0"
            :class="modo === 'retiro' ? 'bg-[#FEF3C7] text-[#904D00]' : 'bg-[#DBEAFE] text-[#00174B]'"
          >
            {{ modo }}
          </span>
        </div>

        <!-- Datos Cabecera -->
        <div class="space-y-3.5">
          <div>
            <label class="block text-xs font-extrabold text-[#0B1C30] mb-1">Número de Contrato *</label>
            <input
              v-model="form.numero_contrato"
              :readonly="modo === 'retiro'"
              type="text"
              placeholder="Ej. CT-2026-0412"
              class="w-full text-sm font-bold text-[#0B1C30] bg-[#F4F6FA] border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl px-3.5 py-3 outline-none read-only:opacity-80"
            />
          </div>

          <div class="grid grid-cols-2 gap-3.5">
            <div>
              <label class="block text-xs font-extrabold text-[#0B1C30] mb-1">
                Horómetro {{ modo === 'retiro' ? 'Retiro (Out)' : 'Entrega (In)' }} *
              </label>
              <input
                v-model="horometroValor"
                type="number"
                inputmode="decimal"
                step="0.1"
                placeholder="Digite lectura"
                class="w-full text-sm font-bold text-[#0B1C30] bg-[#F4F6FA] border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl px-3.5 py-3 outline-none"
              />
              <p
                v-if="modo === 'retiro' && ot && ot.acta_resumen && ot.acta_resumen.horometro_in !== null && ot.acta_resumen.horometro_in !== undefined"
                class="text-[11px] font-semibold text-[#464651] mt-1"
              >
                Horómetro Entrega registrado: {{ ot.acta_resumen.horometro_in }} hrs
              </p>
            </div>

            <div>
              <label class="block text-xs font-extrabold text-[#0B1C30] mb-1">
                Combustible {{ modo === 'retiro' ? 'Out' : 'In' }} *
              </label>
              <select
                v-model="combustibleValor"
                class="w-full text-sm font-bold text-[#0B1C30] bg-[#F4F6FA] border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl px-3 py-3 outline-none"
              >
                <option v-for="op in opcionesCombustibleBsm" :key="op" :value="op">{{ op }}</option>
              </select>
            </div>
          </div>
        </div>

        <!-- Grilla 19 ítems BSM -->
        <div class="border-t border-[#E2E8F0] pt-4">
          <div class="flex items-center justify-between mb-3 gap-2">
            <h3 class="text-sm font-extrabold text-[#0B1C30]">Checklist Oficial 19 Ítems BSM</h3>
            <button
              type="button"
              class="px-3 py-1.5 bg-[#EEF1FA] hover:bg-slate-200 text-[#161E70] text-xs font-extrabold rounded-xl transition"
              @click="marcarTodosSi"
            >
              Marcar todos SI
            </button>
          </div>

          <div class="border border-[#CBD5E1] rounded-2xl overflow-hidden">
            <table class="w-full text-left border-collapse">
              <thead>
                <tr class="bg-[#F4F6FA] text-[#464651] text-[11px] uppercase font-extrabold border-b border-[#CBD5E1]">
                  <th class="p-3">Ítem / Componente</th>
                  <th class="p-3 text-center w-28">Estado</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-[#E2E8F0] text-xs">
                <tr v-for="(item, idx) in itemsChecklist" :key="idx">
                  <td class="p-3 text-[#0B1C30] font-bold">{{ item.nombre }}</td>
                  <td class="p-2.5 text-center">
                    <select
                      v-model="item.estado"
                      class="text-xs border border-[#94A3B8] rounded-lg px-2.5 py-1.5 font-extrabold"
                      :class="item.estado === 'SI'
                        ? 'text-[#006E2D] bg-[#DCFCE7]'
                        : item.estado === 'NO'
                          ? 'text-[#991B1B] bg-[#FEE2E2]'
                          : 'text-[#464651] bg-white'"
                    >
                      <option value="SI">SI</option>
                      <option value="NO">NO</option>
                      <option value="NA">N/A</option>
                    </select>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <!-- Grilla Fotos 360° -->
        <div class="border-t border-[#E2E8F0] pt-4">
          <h3 class="text-sm font-extrabold text-[#0B1C30] mb-3">Registro Fotográfico Obligatorio 360° (6 Slots)</h3>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div
              v-for="slot in slotsFotos360"
              :key="slot.key"
              class="bg-[#F4F6FA] p-3 rounded-2xl border border-[#CBD5E1]"
            >
              <PhotoSlotV2
                v-model="fotosMap[slot.key]"
                :label="slot.label"
                :required="true"
              />
            </div>
          </div>

          <!-- Fotos Adicionales -->
          <div class="mt-4">
            <div class="flex items-center justify-between mb-2.5">
              <span class="text-xs font-extrabold text-[#0B1C30]">Fotos Adicionales (Opcional)</span>
              <button
                type="button"
                class="px-3 py-1.5 bg-[#EEF1FA] hover:bg-slate-200 text-[#161E70] text-xs font-extrabold rounded-xl transition"
                @click="agregarFotoAdicional"
              >
                + Foto adicional
              </button>
            </div>
            <div v-if="fotosAdicionales.length > 0" class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div
                v-for="(fAd, idxF) in fotosAdicionales"
                :key="idxF"
                class="relative bg-[#F4F6FA] p-3 rounded-2xl border border-[#CBD5E1]"
              >
                <PhotoSlotV2
                  v-model="fotosAdicionales[idxF]"
                  :label="`Adicional #${idxF + 1}`"
                />
                <button
                  type="button"
                  aria-label="Eliminar foto adicional"
                  class="mt-2 w-full py-1.5 rounded-xl bg-[#FEE2E2] text-[#991B1B] text-xs font-extrabold"
                  @click="removerFotoAdicional(idxF)"
                >
                  Quitar slot adicional
                </button>
              </div>
            </div>
          </div>
        </div>

        <!-- Observaciones y Receptor -->
        <div class="border-t border-[#E2E8F0] pt-4 space-y-3.5">
          <div>
            <label class="block text-xs font-extrabold text-[#0B1C30] mb-1">Observaciones</label>
            <textarea
              v-model="form.observaciones"
              rows="3"
              class="w-full text-sm text-[#0B1C30] bg-[#F4F6FA] border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl p-3 outline-none"
              placeholder="Observaciones generales de la entrega o retiro..."
            ></textarea>
          </div>

          <div>
            <label class="block text-xs font-extrabold text-[#0B1C30] mb-1">Nombre Receptor Cliente *</label>
            <input
              v-model="form.receptor_nombre"
              type="text"
              placeholder="Nombre y Apellido"
              class="w-full text-sm font-bold text-[#0B1C30] bg-[#F4F6FA] border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl px-3.5 py-3 outline-none"
            />
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label class="block text-xs font-extrabold text-[#0B1C30] mb-1">RUT Receptor *</label>
              <input
                v-model="form.receptor_rut"
                type="text"
                placeholder="12.345.678-9"
                class="w-full text-sm font-bold text-[#0B1C30] bg-[#F4F6FA] border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl px-3.5 py-3 outline-none"
              />
            </div>
            <div>
              <label class="block text-xs font-extrabold text-[#0B1C30] mb-1">Cargo Receptor *</label>
              <input
                v-model="form.receptor_cargo"
                type="text"
                placeholder="Ej. Jefe de Terreno"
                class="w-full text-sm font-bold text-[#0B1C30] bg-[#F4F6FA] border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl px-3.5 py-3 outline-none"
              />
            </div>
          </div>
        </div>

        <!-- Firma Manuscrita -->
        <div class="border-t border-[#E2E8F0] pt-4">
          <SignaturePadV2
            v-model="firmaCliente"
            label="Firma Manuscrita Receptor Cliente *"
          />
        </div>
      </div>
    </div>

    <!-- Modal Stitch Light de confirmación definitiva de cierre -->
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
              Una vez enviada, el Acta quedará cerrada y no podrá volver a editarse. ¿Confirmar envío?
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
            @click="confirmarYGuardarActa"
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
import HojaLayoutV2 from '@/components/v2/HojaLayoutV2.vue'
import PhotoSlotV2 from '@/components/v2/PhotoSlotV2.vue'
import SignaturePadV2 from '@/components/v2/SignaturePadV2.vue'
import { useSyncV2Store } from '@/store/syncV2'
import { buildDraftKey, getCatalogoV2, saveCatalogoV2 } from '@/offline/dbOfflineV2'
import { fetchServiciosVentanaV2 } from '@/services/pwaV2Service'
import api from '@/services/api'

const route = useRoute()
const router = useRouter()
const syncStore = useSyncV2Store()

const idProyecto = computed(() => Number(route.params.id || 0))
const modo = computed(() => (String(route.params.modo || 'entrega').toLowerCase() === 'retiro' ? 'retiro' : 'entrega'))
const actionKey = computed(() => (modo.value === 'retiro' ? 'acta_retiro' : 'acta_entrega'))
const draftKey = computed(() => buildDraftKey(idProyecto.value, actionKey.value, modo.value))

const ot = ref(null)
const guardando = ref(false)
const hydratedReady = ref(false)
let autoSaveTimer = null
const showCloseConfirmModal = ref(false)
const feedbackError = ref('')
const feedbackSuccess = ref('')

const existingItem = computed(() => syncStore.findQueuedAction(idProyecto.value, actionKey.value, modo.value))
const hasExistingQueued = computed(() => Boolean(existingItem.value))
const isUploadingLocked = computed(() => syncStore.isActionUploading(idProyecto.value, actionKey.value, modo.value))

const opcionesCombustibleBsm = [
  '100% (Lleno)',
  '90%',
  '80%',
  '75% (3/4)',
  '70%',
  '60%',
  '50% (1/2)',
  '40%',
  '30%',
  '25% (1/4)',
  '20%',
  '15%',
  '10% (Reserva)',
  '5%'
]

const CATALOGO_19_ITEMS_BSM = [
  'Alarma Traslación',
  'Baterías',
  'Arrancador Motor Aéreo y Tierra',
  'Interruptor de Parada de Emergencia',
  'Llave de Contacto',
  'Perillas de Tablero Control Bastidor',
  'Perillas de Tablero Control Canastillo',
  'Estado de Mangueras Hidráulicas',
  'Estado General de la Pluma',
  'Pintura de Equipo',
  'Pintura de Canastillo',
  'Puerta Canastillo',
  'Estado de Capot',
  'Estado de Neumáticos',
  'Estado de Joystick',
  'Baliza',
  'Tapa de Combustible',
  'Chapa de Contacto',
  'Otros'
]

const slotsFotos360 = [
  { key: 'frontal', label: '1. Vista Frontal' },
  { key: 'posterior', label: '2. Vista Posterior' },
  { key: 'lateral_izq', label: '3. Lateral Izquierdo' },
  { key: 'lateral_der', label: '4. Lateral Derecho' },
  { key: 'mandos_canastillo', label: '5. Mandos / Canastillo' },
  { key: 'horometro_placa', label: '6. Horómetro / Placa' }
]

const itemsChecklist = ref(
  CATALOGO_19_ITEMS_BSM.map((nombre) => ({
    nombre,
    estado: 'SI'
  }))
)

const fotosMap = reactive({
  frontal: { blob: null, previewUrl: '', id_doc: null },
  posterior: { blob: null, previewUrl: '', id_doc: null },
  lateral_izq: { blob: null, previewUrl: '', id_doc: null },
  lateral_der: { blob: null, previewUrl: '', id_doc: null },
  mandos_canastillo: { blob: null, previewUrl: '', id_doc: null },
  horometro_placa: { blob: null, previewUrl: '', id_doc: null }
})

const fotosAdicionales = ref([])
const firmaCliente = ref({ blob: null, previewUrl: '', hasStroke: false, id_doc: null })

const form = reactive({
  numero_contrato: '',
  horometro_in: '',
  combustible_in: '100% (Lleno)',
  horometro_out: '',
  combustible_out: '100% (Lleno)',
  observaciones: '',
  receptor_nombre: '',
  receptor_rut: '',
  receptor_cargo: ''
})

const horometroValor = computed({
  get: () => (modo.value === 'retiro' ? form.horometro_out : form.horometro_in),
  set: (val) => {
    if (modo.value === 'retiro') form.horometro_out = val
    else form.horometro_in = val
  }
})

const combustibleValor = computed({
  get: () => (modo.value === 'retiro' ? form.combustible_out : form.combustible_in),
  set: (val) => {
    if (modo.value === 'retiro') form.combustible_out = val
    else form.combustible_in = val
  }
})

onMounted(async () => {
  await syncStore.refreshState()

  try {
    let list = await getCatalogoV2('v2_servicios_ventana')
    if (!Array.isArray(list) || list.length === 0) {
      list = await fetchServiciosVentanaV2()
    }
    const found = Array.isArray(list) ? list.find((o) => Number(o.id_proyecto) === idProyecto.value) : null
    if (found) {
      ot.value = found
      if (modo.value === 'entrega' && found.acta_entrega_cerrada && !existingItem.value) {
        router.replace(`/v2/ot/${idProyecto.value}`)
        return
      }
      if (modo.value === 'retiro' && found.acta_retiro_cerrada && !existingItem.value) {
        router.replace(`/v2/ot/${idProyecto.value}`)
        return
      }
      if (found.numero_contrato && !form.numero_contrato) {
        form.numero_contrato = found.numero_contrato
      }
      if (modo.value === 'retiro' && (!form.numero_contrato || ot.value?.acta_resumen?.horometro_in === undefined)) {
        const cacheActaKey = `v2_acta_previa_${idProyecto.value}`
        let actaPrevia = null
        if (typeof navigator === 'undefined' || navigator.onLine) {
          try {
            const { data } = await api.get(`/operaciones/acta-plataforma/proyecto/${idProyecto.value}`, { timeout: 6000 })
            if (data?.acta) {
              actaPrevia = data.acta
              await saveCatalogoV2(cacheActaKey, actaPrevia)
            }
          } catch {
            actaPrevia = await getCatalogoV2(cacheActaKey)
          }
        } else {
          actaPrevia = await getCatalogoV2(cacheActaKey)
        }
        if (actaPrevia) {
          if (actaPrevia.numero_contrato && !form.numero_contrato) {
            form.numero_contrato = actaPrevia.numero_contrato
          }
          if (ot.value) {
            ot.value = {
              ...ot.value,
              acta_resumen: {
                ...(ot.value.acta_resumen || {}),
                horometro_in: actaPrevia.horometro_in ?? ot.value.acta_resumen?.horometro_in
              }
            }
          }
        }
      }
    }
  } catch (err) {
    console.warn('[ActaEntregaRetiroV2] Error cargando OT:', err)
  }

  // Cargar borrador IndexedDB si existe (nunca prellenar horómetros desde OT)
  try {
    if (existingItem.value) {
      const qp = existingItem.value.payload || {}
      if (qp.numero_contrato !== undefined) form.numero_contrato = qp.numero_contrato
      if (qp.horometro_in !== undefined) form.horometro_in = qp.horometro_in
      if (qp.horometro_out !== undefined) form.horometro_out = qp.horometro_out
      if (qp.combustible_in) form.combustible_in = qp.combustible_in
      if (qp.combustible_out) form.combustible_out = qp.combustible_out
      if (qp.observaciones !== undefined) form.observaciones = qp.observaciones
      if (qp.receptor_nombre !== undefined) form.receptor_nombre = qp.receptor_nombre
      if (qp.receptor_rut !== undefined) form.receptor_rut = qp.receptor_rut
      if (qp.receptor_cargo !== undefined) form.receptor_cargo = qp.receptor_cargo
      const qu = Array.isArray(existingItem.value.units) ? existingItem.value.units : []
      for (const slot of slotsFotos360) {
        const u = qu.find((x) => x.key === `slot_${slot.key}`)
        if (u?.blob instanceof Blob) {
          fotosMap[slot.key] = { blob: u.blob, previewUrl: URL.createObjectURL(u.blob), id_doc: null }
        } else if (u?.id_doc) {
          fotosMap[slot.key] = { blob: null, previewUrl: '', id_doc: Number(u.id_doc) }
        }
      }
      const uFir = qu.find((x) => x.key === 'firma_cliente')
      if (uFir?.blob instanceof Blob) {
        firmaCliente.value = { blob: uFir.blob, previewUrl: URL.createObjectURL(uFir.blob), hasStroke: true, id_doc: null }
      } else if (uFir?.id_doc) {
        firmaCliente.value = { blob: null, previewUrl: '', hasStroke: true, id_doc: Number(uFir.id_doc) }
      }
    } else {
      const draft = await syncStore.loadDraft(draftKey.value)
      if (draft?.payload) {
        if (draft.payload.numero_contrato !== undefined) form.numero_contrato = draft.payload.numero_contrato
        if (draft.payload.horometro_in !== undefined) form.horometro_in = draft.payload.horometro_in
        if (draft.payload.horometro_out !== undefined) form.horometro_out = draft.payload.horometro_out
        if (draft.payload.combustible_in) form.combustible_in = draft.payload.combustible_in
        if (draft.payload.combustible_out) form.combustible_out = draft.payload.combustible_out
        if (draft.payload.observaciones !== undefined) form.observaciones = draft.payload.observaciones
        if (draft.payload.receptor_nombre !== undefined) form.receptor_nombre = draft.payload.receptor_nombre
        if (draft.payload.receptor_rut !== undefined) form.receptor_rut = draft.payload.receptor_rut
        if (draft.payload.receptor_cargo !== undefined) form.receptor_cargo = draft.payload.receptor_cargo
        if (Array.isArray(draft.payload.itemsChecklist) && draft.payload.itemsChecklist.length === CATALOGO_19_ITEMS_BSM.length) {
          itemsChecklist.value = draft.payload.itemsChecklist
        }
      }
      if (draft?.blobs && typeof draft.blobs === 'object') {
        for (const slot of slotsFotos360) {
          const b = draft.blobs[`slot_${slot.key}`]
          if (b instanceof Blob) {
            fotosMap[slot.key] = {
              blob: b,
              previewUrl: URL.createObjectURL(b),
              id_doc: null
            }
          }
        }
        const adList = []
        let idx = 0
        while (draft.blobs[`extra_${idx}`] instanceof Blob) {
          const b = draft.blobs[`extra_${idx}`]
          adList.push({
            blob: b,
            previewUrl: URL.createObjectURL(b),
            id_doc: null
          })
          idx++
        }
        if (adList.length > 0) {
          fotosAdicionales.value = adList
        }
        if (draft.blobs.firma instanceof Blob) {
          firmaCliente.value = {
            blob: draft.blobs.firma,
            previewUrl: URL.createObjectURL(draft.blobs.firma),
            hasStroke: true,
            id_doc: null
          }
        }
      }
    }
  } catch (err) {
    console.warn('[ActaEntregaRetiroV2] Error cargando respaldo silencioso:', err)
  } finally {
    hydratedReady.value = true
  }
})

function marcarTodosSi () {
  itemsChecklist.value.forEach((item) => {
    item.estado = 'SI'
  })
}

function agregarFotoAdicional () {
  fotosAdicionales.value.push({ blob: null, previewUrl: '', id_doc: null })
}

function removerFotoAdicional (index) {
  fotosAdicionales.value.splice(index, 1)
}

function volverAtras () {
  router.push(`/v2/ot/${idProyecto.value}`)
}

async function persistSilentRecovery () {
  if (!hydratedReady.value || guardando.value || isUploadingLocked.value || hasExistingQueued.value) return
  const blobs = {}
  for (const slot of slotsFotos360) {
    if (fotosMap[slot.key]?.blob instanceof Blob) {
      blobs[`slot_${slot.key}`] = fotosMap[slot.key].blob
    }
  }
  fotosAdicionales.value.forEach((f, idx) => {
    if (f?.blob instanceof Blob) {
      blobs[`extra_${idx}`] = f.blob
    }
  })
  if (firmaCliente.value?.blob instanceof Blob) {
    blobs.firma = firmaCliente.value.blob
  }

  await syncStore.saveSilentRecovery({
    draft_key: draftKey.value,
    id_proyecto: idProyecto.value,
    ot_code: ot.value?.code || `OT #${idProyecto.value}`,
    action_key: actionKey.value,
    target_date: modo.value,
    label: modo.value === 'retiro' ? 'Acta de Retiro' : 'Acta de Entrega',
    route_path: route.fullPath,
    payload: {
      ...form,
      itemsChecklist: JSON.parse(JSON.stringify(itemsChecklist.value))
    },
    blobs
  })
}

function scheduleSilentRecovery () {
  if (!hydratedReady.value || guardando.value || isUploadingLocked.value || hasExistingQueued.value) return
  if (autoSaveTimer) clearTimeout(autoSaveTimer)
  autoSaveTimer = setTimeout(() => {
    persistSilentRecovery()
  }, 650)
}

watch([form, itemsChecklist, fotosMap, fotosAdicionales, firmaCliente], scheduleSilentRecovery, { deep: true })
watch(feedbackError, (val) => {
  if (val && typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' })
})

onBeforeUnmount(() => {
  if (autoSaveTimer) {
    clearTimeout(autoSaveTimer)
    autoSaveTimer = null
  }
})

function validarFormularioActa () {
  if (modo.value === 'entrega') {
    if (!form.numero_contrato?.trim()) {
      return 'Debes ingresar el Número de Contrato.'
    }
    if (form.horometro_in === '' || form.horometro_in === null || Number(form.horometro_in) < 0) {
      return 'Debes digitar manualmente el Horómetro de Entrega (In).'
    }
  } else {
    if (form.horometro_out === '' || form.horometro_out === null || Number(form.horometro_out) < 0) {
      return 'Debes digitar manualmente el Horómetro de Retiro (Out).'
    }
  }

  for (const slot of slotsFotos360) {
    const f = fotosMap[slot.key]
    if (!f?.blob && !f?.id_doc) {
      return `Falta la fotografía obligatoria 360°: ${slot.label}.`
    }
  }

  return ''
}

function solicitarConfirmacionCierre () {
  feedbackError.value = ''
  feedbackSuccess.value = ''
  const errMsg = validarFormularioActa()
  if (errMsg) {
    feedbackError.value = errMsg
    return
  }
  showCloseConfirmModal.value = true
}

async function confirmarYGuardarActa () {
  showCloseConfirmModal.value = false
  const errMsg = validarFormularioActa()
  if (errMsg) {
    feedbackError.value = errMsg
    return
  }

  guardando.value = true
  feedbackError.value = ''
  try {
    const todasLasFotos = [
      ...slotsFotos360.map((slot) => ({
        label: slot.label,
        blob: fotosMap[slot.key]?.blob || null,
        id_doc: fotosMap[slot.key]?.id_doc || null
      })),
      ...fotosAdicionales.value
        .map((f, idx) => ({
          label: `Adicional #${idx + 1}`,
          blob: f?.blob || null,
          id_doc: f?.id_doc || null
        }))
        .filter((f) => f.blob || f.id_doc)
    ]

    let url = ''
    let payload = {}
    const units = []

    if (modo.value === 'entrega') {
      url = '/operaciones/acta-plataforma/guardar-entrega'
      payload = {
        id_proyecto: Number(idProyecto.value),
        id_equipo: Number(ot.value?.id_equipo || 1),
        id_camion: null,
        id_desplazamiento_ida: null,
        numero_contrato: form.numero_contrato.trim(),
        horometro_in: Number(form.horometro_in),
        combustible_in: form.combustible_in,
        checklist_entrega: itemsChecklist.value.map((it, idx) => ({
          id: idx + 1,
          item: it.nombre,
          valor: it.estado
        })),
        fotos_entrega: todasLasFotos.map((f) => ({
          label: f.label,
          id_doc: f.id_doc || null
        })),
        obs_entrega: form.observaciones.trim(),
        receptor_entrega_nombre: form.receptor_nombre.trim(),
        receptor_entrega_rut: form.receptor_rut.trim(),
        receptor_entrega_cargo: form.receptor_cargo.trim(),
        id_doc_firma_entrega: firmaCliente.value?.id_doc || null
      }

      todasLasFotos.forEach((f, idx) => {
        if (f.blob instanceof Blob) {
          units.push({
            key: `foto_ent_${idx}`,
            blob: f.blob,
            status: 'PENDING',
            id_doc: null,
            meta: { modulo: 'actas', tipo_doc: 'EVIDENCIA_FOTOGRAFICA', name_doc_orig: `acta_ent_${idx}.jpg` },
            fieldPath: `fotos_entrega.${idx}.id_doc`,
            transform: 'ID_DOC'
          })
        }
      })

      if (firmaCliente.value?.blob instanceof Blob) {
        units.push({
          key: 'firma_ent',
          blob: firmaCliente.value.blob,
          status: 'PENDING',
          id_doc: null,
          meta: { modulo: 'actas', tipo_doc: 'FIRMA', name_doc_orig: 'firma_entrega.png' },
          fieldPath: 'id_doc_firma_entrega',
          transform: 'ID_DOC'
        })
      }
    } else {
      url = '/operaciones/acta-plataforma/guardar-retiro'
      payload = {
        id_proyecto: Number(idProyecto.value),
        id_desplazamiento_retorno: null,
        horometro_out: Number(form.horometro_out),
        combustible_out: form.combustible_out,
        checklist_retiro: itemsChecklist.value.map((it, idx) => ({
          id: idx + 1,
          item: it.nombre,
          valor: it.estado
        })),
        fotos_retiro: todasLasFotos.map((f) => ({
          label: f.label,
          id_doc: f.id_doc || null
        })),
        obs_retiro: form.observaciones.trim(),
        receptor_retiro_nombre: form.receptor_nombre.trim(),
        receptor_retiro_rut: form.receptor_rut.trim(),
        receptor_retiro_cargo: form.receptor_cargo.trim(),
        id_doc_firma_retiro: firmaCliente.value?.id_doc || null
      }

      todasLasFotos.forEach((f, idx) => {
        if (f.blob instanceof Blob) {
          units.push({
            key: `foto_ret_${idx}`,
            blob: f.blob,
            status: 'PENDING',
            id_doc: null,
            meta: { modulo: 'actas', tipo_doc: 'EVIDENCIA_FOTOGRAFICA', name_doc_orig: `acta_ret_${idx}.jpg` },
            fieldPath: `fotos_retiro.${idx}.id_doc`,
            transform: 'ID_DOC'
          })
        }
      })

      if (firmaCliente.value?.blob instanceof Blob) {
        units.push({
          key: 'firma_ret',
          blob: firmaCliente.value.blob,
          status: 'PENDING',
          id_doc: null,
          meta: { modulo: 'actas', tipo_doc: 'FIRMA', name_doc_orig: 'firma_retiro.png' },
          fieldPath: 'id_doc_firma_retiro',
          transform: 'ID_DOC'
        })
      }
    }

    const op = {
      id_proyecto: Number(idProyecto.value),
      ot_code: ot.value?.code || `OT #${idProyecto.value}`,
      action_key: actionKey.value,
      target_date: modo.value,
      draft_key: draftKey.value,
      label: modo.value === 'retiro' ? 'Acta de Retiro' : 'Acta de Entrega',
      route_path: route.fullPath,
      url,
      method: 'POST',
      payload,
      units
    }

    if (existingItem.value && existingItem.value.estado_sync !== 'SINCRONIZANDO') {
      await syncStore.replaceQueuedOperation(existingItem.value.client_uuid, op)
    } else {
      await syncStore.queueOperation(op)
    }

    // Actualizar flags locales en store_catalogos
    const cached = await getCatalogoV2('v2_servicios_ventana')
    if (Array.isArray(cached)) {
      const updated = cached.map((o) => {
        if (Number(o.id_proyecto) !== Number(idProyecto.value)) return o
        if (modo.value === 'retiro') {
          return { ...o, acta_retiro_cerrada: true }
        }
        return {
          ...o,
          acta_entrega_cerrada: true,
          tiene_acta_retiro: true,
          acta_resumen: {
            ...(o.acta_resumen || {}),
            horometro_in: Number(form.horometro_in)
          }
        }
      })
      await saveCatalogoV2('v2_servicios_ventana', updated)
    }

    router.push(`/v2/ot/${idProyecto.value}`)
  } catch (err) {
    feedbackError.value = 'Error al guardar el acta: ' + (err?.message || err)
  } finally {
    guardando.value = false
  }
}
</script>
