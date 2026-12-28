<template>
  <HojaLayoutV2
    title="Plan de Izaje & Rigging"
    subtitle="Memoria de cálculo reactiva · Límite normativo 85%"
    :ot="ot"
    :submitting="guardando"
    :is-uploading-locked="isUploadingLocked"
    :has-existing-queued="hasExistingQueued"
    :queued-error="existingItem?.last_error || ''"
    submit-label="Guardar Plan de Izaje"
    @back="volverAtras"
    @submit="guardarPlanIzaje"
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

      <!-- Enlace a PDF oficial si ya existe -->
      <div
        v-if="urlPdfOficial"
        class="bg-white rounded-2xl border border-[#CBD5E1] p-4 shadow-sm flex items-center justify-between gap-3"
      >
        <div class="flex items-center gap-2.5 min-w-0">
          <v-icon size="22" color="#161E70">mdi-file-pdf-box</v-icon>
          <span class="text-xs font-extrabold text-[#0B1C30] truncate">
            PDF Plan de Izaje Oficial emitido
          </span>
        </div>
        <a
          :href="urlPdfOficial"
          target="_blank"
          rel="noopener"
          class="px-3.5 py-2 bg-[#EEF1FA] hover:bg-slate-200 text-[#161E70] font-extrabold text-xs rounded-xl shrink-0 transition"
        >
          Ver PDF
        </a>
      </div>

      <!-- Tarjeta Parámetros y Cálculo Estructural -->
      <div class="bg-white rounded-2xl shadow-sm border border-[#CBD5E1] p-5 space-y-5">
        <div class="flex items-center justify-between gap-2">
          <h2 class="text-base font-extrabold text-[#0B1C30]">Parámetros del Izaje</h2>
          <span class="text-xs px-3 py-1 rounded-full font-extrabold tabular-nums" :class="badgeUtilizacionClass">
            Utilización: {{ utilizacionPorcentaje.toFixed(1) }}%
          </span>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div class="sm:col-span-2">
            <label class="block text-xs font-extrabold text-[#0B1C30] mb-1">Elemento a Izar *</label>
            <input
              v-model="form.elemento_izar"
              type="text"
              class="w-full text-sm font-bold text-[#0B1C30] bg-[#F4F6FA] border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl px-3.5 py-3 outline-none"
              placeholder="Ej. Transformador 15 ton"
            />
          </div>
          <div>
            <label class="block text-xs font-extrabold text-[#0B1C30] mb-1">Radio Máximo (m) *</label>
            <input
              v-model.number="form.radio_max_m"
              type="number"
              inputmode="decimal"
              step="0.1"
              class="w-full text-sm font-bold text-[#0B1C30] bg-[#F4F6FA] border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl px-3.5 py-3 outline-none"
            />
          </div>
          <div>
            <label class="block text-xs font-extrabold text-[#0B1C30] mb-1">Largo Pluma (m) *</label>
            <input
              v-model.number="form.largo_pluma_m"
              type="number"
              inputmode="decimal"
              step="0.1"
              class="w-full text-sm font-bold text-[#0B1C30] bg-[#F4F6FA] border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl px-3.5 py-3 outline-none"
            />
          </div>
          <div>
            <label class="block text-xs font-extrabold text-[#0B1C30] mb-1">Ángulo (°) *</label>
            <input
              v-model.number="form.angulo_deg"
              type="number"
              inputmode="numeric"
              step="1"
              class="w-full text-sm font-bold text-[#0B1C30] bg-[#F4F6FA] border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl px-3.5 py-3 outline-none"
            />
          </div>
          <div>
            <label class="block text-xs font-extrabold text-[#0B1C30] mb-1">Viento (km/h) *</label>
            <input
              v-model.number="form.viento_kmh"
              type="number"
              inputmode="numeric"
              step="1"
              class="w-full text-sm font-bold text-[#0B1C30] bg-[#F4F6FA] border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl px-3.5 py-3 outline-none"
            />
          </div>
          <div class="sm:col-span-2">
            <label class="block text-xs font-extrabold text-[#0B1C30] mb-1">Capacidad Tabla Equipo (kg) *</label>
            <input
              v-model.number="form.capacidad_tabla_kg"
              type="number"
              inputmode="numeric"
              step="1"
              class="w-full text-sm font-bold text-[#0B1C30] bg-[#F4F6FA] border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl px-3.5 py-3 outline-none"
            />
          </div>
        </div>

        <div class="border-t border-[#E2E8F0] pt-4">
          <h3 class="text-xs font-extrabold text-[#0B1C30] uppercase tracking-wider mb-3">Desglose de Pesos (kg)</h3>
          <div class="grid grid-cols-2 gap-3.5">
            <div>
              <label class="block text-xs font-extrabold text-[#0B1C30] mb-1">Peso Neto Carga *</label>
              <input
                v-model.number="form.peso_neto_kg"
                type="number"
                inputmode="numeric"
                step="1"
                class="w-full text-sm font-bold text-[#0B1C30] bg-[#F4F6FA] border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl px-3.5 py-3 outline-none"
              />
            </div>
            <div>
              <label class="block text-xs font-extrabold text-[#0B1C30] mb-1">Peso Gancho</label>
              <input
                v-model.number="form.peso_gancho_kg"
                type="number"
                inputmode="numeric"
                step="1"
                class="w-full text-sm font-bold text-[#0B1C30] bg-[#F4F6FA] border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl px-3.5 py-3 outline-none"
              />
            </div>
            <div>
              <label class="block text-xs font-extrabold text-[#0B1C30] mb-1">Peso Yugo / Balancín</label>
              <input
                v-model.number="form.peso_yugo_kg"
                type="number"
                inputmode="numeric"
                step="1"
                class="w-full text-sm font-bold text-[#0B1C30] bg-[#F4F6FA] border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl px-3.5 py-3 outline-none"
              />
            </div>
            <div>
              <label class="block text-xs font-extrabold text-[#0B1C30] mb-1">Peso Aparejos</label>
              <input
                v-model.number="form.peso_aparejos_kg"
                type="number"
                inputmode="numeric"
                step="1"
                class="w-full text-sm font-bold text-[#0B1C30] bg-[#F4F6FA] border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl px-3.5 py-3 outline-none"
              />
            </div>
          </div>
        </div>

        <!-- Semáforo en vivo -->
        <div class="bg-[#F4F6FA] rounded-2xl p-4 border border-[#CBD5E1] grid grid-cols-3 gap-2 text-center">
          <div>
            <span class="text-[11px] font-bold text-[#464651] block">Peso Bruto</span>
            <span class="text-base font-extrabold text-[#0B1C30] tabular-nums">{{ pesoBrutoTotal.toLocaleString() }} kg</span>
          </div>
          <div>
            <span class="text-[11px] font-bold text-[#464651] block">Cap. Tabla</span>
            <span class="text-base font-extrabold text-[#0B1C30] tabular-nums">{{ Number(form.capacidad_tabla_kg || 0).toLocaleString() }} kg</span>
          </div>
          <div>
            <span class="text-[11px] font-bold text-[#464651] block">Utilización</span>
            <span class="text-base font-extrabold tabular-nums" :class="textUtilizacionClass">{{ utilizacionPorcentaje.toFixed(1) }}%</span>
          </div>
        </div>

        <div
          v-if="utilizacionPorcentaje > 85.0"
          class="p-3.5 bg-[#FEE2E2] border border-[#FCA5A5] rounded-2xl text-[#991B1B] text-xs font-bold flex items-start gap-2.5"
        >
          <v-icon size="20" color="#991B1B" class="shrink-0 mt-0.5">mdi-alert-outline</v-icon>
          <span><strong>Alerta Crítica:</strong> La utilización supera el límite normativo del 85.0%. El envío está bloqueado hasta ajustar los parámetros de izaje.</span>
        </div>

        <div class="border-t border-[#E2E8F0] pt-4 space-y-3.5">
          <h3 class="text-xs font-extrabold text-[#0B1C30] uppercase tracking-wider">Responsables del Izaje</h3>
          <div>
            <label class="block text-xs font-extrabold text-[#0B1C30] mb-1">Operador *</label>
            <input
              v-model="form.operador_nombre"
              type="text"
              class="w-full text-sm font-bold text-[#0B1C30] bg-[#F4F6FA] border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl px-3.5 py-3 outline-none"
            />
          </div>
          <div>
            <label class="block text-xs font-extrabold text-[#0B1C30] mb-1">Rigger</label>
            <input
              v-model="form.rigger_nombre"
              type="text"
              class="w-full text-sm font-bold text-[#0B1C30] bg-[#F4F6FA] border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl px-3.5 py-3 outline-none"
            />
          </div>
          <div>
            <label class="block text-xs font-extrabold text-[#0B1C30] mb-1">Supervisor Faena</label>
            <input
              v-model="form.supervisor_nombre"
              type="text"
              class="w-full text-sm font-bold text-[#0B1C30] bg-[#F4F6FA] border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl px-3.5 py-3 outline-none"
            />
          </div>
        </div>

        <!-- Firma -->
        <div class="border-t border-[#E2E8F0] pt-4">
          <SignaturePadV2
            v-model="firmaResponsable"
            label="Firma Supervisor / Responsable"
          />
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
import SignaturePadV2 from '@/components/v2/SignaturePadV2.vue'
import { useSyncV2Store } from '@/store/syncV2'
import { buildDraftKey, getCatalogoV2, saveCatalogoV2 } from '@/offline/dbOfflineV2'
import { fetchServiciosVentanaV2, formatYmdLocal, resolveBackendUrlV2 } from '@/services/pwaV2Service'

const route = useRoute()
const router = useRouter()
const syncStore = useSyncV2Store()

const idProyectoNum = computed(() => Number(route.params.id || 0))
const todayYmd = formatYmdLocal()
const draftKey = computed(() => buildDraftKey(idProyectoNum.value, 'plan_izaje', todayYmd))

const ot = ref(null)
const guardando = ref(false)
const hydratedReady = ref(false)
let autoSaveTimer = null
const urlPdfOficial = ref('')
const feedbackError = ref('')
const feedbackSuccess = ref('')

const firmaResponsable = ref({ blob: null, previewUrl: '', hasStroke: false, id_doc: null })

const form = reactive({
  elemento_izar: '',
  radio_max_m: 0,
  largo_pluma_m: 0,
  angulo_deg: 0,
  viento_kmh: 0,
  peso_neto_kg: 0,
  peso_gancho_kg: 0,
  peso_yugo_kg: 0,
  peso_aparejos_kg: 0,
  capacidad_tabla_kg: 1000,
  operador_nombre: '',
  rigger_nombre: '',
  supervisor_nombre: ''
})

const existingItem = computed(() => syncStore.findQueuedAction(idProyectoNum.value, 'plan_izaje', todayYmd))
const hasExistingQueued = computed(() => Boolean(existingItem.value))
const isUploadingLocked = computed(() => syncStore.isActionUploading(idProyectoNum.value, 'plan_izaje', todayYmd))

const pesoBrutoTotal = computed(() => {
  return (
    Number(form.peso_neto_kg || 0) +
    Number(form.peso_gancho_kg || 0) +
    Number(form.peso_yugo_kg || 0) +
    Number(form.peso_aparejos_kg || 0)
  )
})

const utilizacionPorcentaje = computed(() => {
  const cap = Number(form.capacidad_tabla_kg || 0)
  if (cap <= 0) return 0
  return (pesoBrutoTotal.value / cap) * 100
})

const badgeUtilizacionClass = computed(() => {
  const u = utilizacionPorcentaje.value
  if (u > 85.0) return 'bg-[#FEE2E2] text-[#991B1B]'
  if (u > 75.0) return 'bg-[#FEF3C7] text-[#904D00]'
  return 'bg-[#DCFCE7] text-[#166534]'
})

const textUtilizacionClass = computed(() => {
  const u = utilizacionPorcentaje.value
  if (u > 85.0) return 'text-[#991B1B]'
  if (u > 75.0) return 'text-[#904D00]'
  return 'text-[#006E2D]'
})

function applyRemotePlanData (planObj) {
  if (!planObj) return
  if (planObj.url_pdf) {
    urlPdfOficial.value = resolveBackendUrlV2(planObj.url_pdf, 'archivo')
  }
  const p = planObj.plan || planObj
  if (p.elemento_izar && !form.elemento_izar) form.elemento_izar = p.elemento_izar
  if (p.radio_max_m !== undefined) form.radio_max_m = Number(p.radio_max_m || 0)
  if (p.largo_pluma_m !== undefined) form.largo_pluma_m = Number(p.largo_pluma_m || 0)
  if (p.angulo_deg !== undefined) form.angulo_deg = Number(p.angulo_deg || 0)
  if (p.viento_kmh !== undefined) form.viento_kmh = Number(p.viento_kmh || 0)
  if (p.peso_neto_kg !== undefined) form.peso_neto_kg = Number(p.peso_neto_kg || 0)
  if (p.peso_gancho_kg !== undefined) form.peso_gancho_kg = Number(p.peso_gancho_kg || 0)
  if (p.peso_yugo_kg !== undefined) form.peso_yugo_kg = Number(p.peso_yugo_kg || 0)
  if (p.peso_aparejos_kg !== undefined) form.peso_aparejos_kg = Number(p.peso_aparejos_kg || 0)
  if (p.capacidad_tabla_kg) form.capacidad_tabla_kg = Number(p.capacidad_tabla_kg)
  if (p.firma_operador_json?.nombre && !form.operador_nombre) form.operador_nombre = p.firma_operador_json.nombre
  if (p.firma_rigger_json?.nombre && !form.rigger_nombre) form.rigger_nombre = p.firma_rigger_json.nombre
  if (p.firma_supervisor_json?.nombre && !form.supervisor_nombre) form.supervisor_nombre = p.firma_supervisor_json.nombre
  if (p.firma_supervisor_json?.id_doc_firma && !firmaResponsable.value?.blob) {
    const idDocF = Number(p.firma_supervisor_json.id_doc_firma)
    firmaResponsable.value = {
      blob: null,
      previewUrl: resolveBackendUrlV2(idDocF, 'storage'),
      hasStroke: true,
      id_doc: idDocF
    }
  }
}

onMounted(async () => {
  await syncStore.refreshState()

  try {
    let list = await getCatalogoV2('v2_servicios_ventana')
    if (!Array.isArray(list) || list.length === 0) {
      list = await fetchServiciosVentanaV2()
    }
    const found = Array.isArray(list) ? list.find((o) => Number(o.id_proyecto) === idProyectoNum.value) : null
    if (found) {
      ot.value = found
      form.operador_nombre = found.operatorName || ''
      form.rigger_nombre = found.rigger_nombre || ''
      if (found.plan_izaje_resumen?.url_pdf) {
        urlPdfOficial.value = resolveBackendUrlV2(found.plan_izaje_resumen.url_pdf, 'archivo')
      }
    }
  } catch (err) {
    console.warn('[PlanIzajeV2] Error hidratando OT:', err)
  }

  // Intentar cargar desde servidor si hay conexión
  const cachePlanKey = `v2_plan_izaje_${idProyectoNum.value}`
  if (typeof navigator === 'undefined' || navigator.onLine) {
    try {
      const { data } = await api.get(`/operaciones/plan-izaje/proyecto/${idProyectoNum.value}`, { timeout: 6000 })
      if (data) {
        await saveCatalogoV2(cachePlanKey, data)
        applyRemotePlanData(data)
      }
    } catch {
      const cachedPlan = await getCatalogoV2(cachePlanKey)
      if (cachedPlan) applyRemotePlanData(cachedPlan)
    }
  } else {
    const cachedPlan = await getCatalogoV2(cachePlanKey)
    if (cachedPlan) applyRemotePlanData(cachedPlan)
  }

  // Cargar borrador IndexedDB si existe (tiene prioridad sobre defaults)
  try {
    if (existingItem.value) {
      const qp = existingItem.value.payload || {}
      if (qp.elemento_izar !== undefined) form.elemento_izar = qp.elemento_izar
      if (qp.radio_max_m !== undefined) form.radio_max_m = Number(qp.radio_max_m || 0)
      if (qp.largo_pluma_m !== undefined) form.largo_pluma_m = Number(qp.largo_pluma_m || 0)
      if (qp.angulo_deg !== undefined) form.angulo_deg = Number(qp.angulo_deg || 0)
      if (qp.viento_kmh !== undefined) form.viento_kmh = Number(qp.viento_kmh || 0)
      if (qp.peso_neto_kg !== undefined) form.peso_neto_kg = Number(qp.peso_neto_kg || 0)
      if (qp.peso_gancho_kg !== undefined) form.peso_gancho_kg = Number(qp.peso_gancho_kg || 0)
      if (qp.peso_yugo_kg !== undefined) form.peso_yugo_kg = Number(qp.peso_yugo_kg || 0)
      if (qp.peso_aparejos_kg !== undefined) form.peso_aparejos_kg = Number(qp.peso_aparejos_kg || 0)
      if (qp.capacidad_tabla_kg !== undefined) form.capacidad_tabla_kg = Number(qp.capacidad_tabla_kg || 1000)
      if (qp.operador?.nombre) form.operador_nombre = qp.operador.nombre
      if (qp.rigger?.nombre) form.rigger_nombre = qp.rigger.nombre
      if (qp.supervisor?.nombre) form.supervisor_nombre = qp.supervisor.nombre
      const uFir = (existingItem.value.units || []).find((u) => u.key === 'firma_supervisor_plan')
      if (uFir?.blob instanceof Blob) {
        firmaResponsable.value = { blob: uFir.blob, previewUrl: URL.createObjectURL(uFir.blob), hasStroke: true, id_doc: null }
      } else if (uFir?.id_doc || qp.id_doc_firma_supervisor) {
        firmaResponsable.value = { blob: null, previewUrl: resolveBackendUrlV2(Number(uFir?.id_doc || qp.id_doc_firma_supervisor), 'storage'), hasStroke: true, id_doc: Number(uFir?.id_doc || qp.id_doc_firma_supervisor) }
      }
    } else {
      const draft = await syncStore.loadDraft(draftKey.value)
      if (draft?.payload) {
        Object.assign(form, draft.payload)
      }
      if (draft?.blobs?.firma instanceof Blob) {
        firmaResponsable.value = {
          blob: draft.blobs.firma,
          previewUrl: URL.createObjectURL(draft.blobs.firma),
          hasStroke: true
        }
      }
    }
  } catch (err) {
    console.warn('[PlanIzajeV2] Error cargando respaldo silencioso:', err)
  } finally {
    hydratedReady.value = true
  }
})

function volverAtras () {
  router.push(`/v2/ot/${idProyectoNum.value}`)
}

async function persistSilentRecovery () {
  if (!hydratedReady.value || guardando.value || isUploadingLocked.value || hasExistingQueued.value) return
  const hasData = Boolean(
    form.elemento_izar?.trim() ||
    form.operador_nombre?.trim() ||
    Number(form.capacidad_tabla_kg || 0) > 0 ||
    firmaResponsable.value?.blob instanceof Blob
  )
  if (!hasData) return
  await syncStore.saveSilentRecovery({
    draft_key: draftKey.value,
    id_proyecto: idProyectoNum.value,
    ot_code: ot.value?.code || `OT #${idProyectoNum.value}`,
    action_key: 'plan_izaje',
    target_date: todayYmd,
    label: 'Plan de Izaje & Rigging',
    route_path: route.fullPath,
    payload: { ...form },
    blobs: {
      ...(firmaResponsable.value?.blob instanceof Blob ? { firma: firmaResponsable.value.blob } : {})
    }
  })
}

function scheduleSilentRecovery () {
  if (!hydratedReady.value || guardando.value || isUploadingLocked.value || hasExistingQueued.value) return
  if (autoSaveTimer) clearTimeout(autoSaveTimer)
  autoSaveTimer = setTimeout(() => {
    persistSilentRecovery()
  }, 650)
}

watch([form, firmaResponsable], scheduleSilentRecovery, { deep: true })
watch(feedbackError, (val) => {
  if (val && typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' })
})

onBeforeUnmount(() => {
  if (autoSaveTimer) {
    clearTimeout(autoSaveTimer)
    autoSaveTimer = null
  }
})

async function guardarPlanIzaje () {
  feedbackError.value = ''
  feedbackSuccess.value = ''

  if (Number(form.capacidad_tabla_kg || 0) <= 0) {
    feedbackError.value = 'La Capacidad de Tabla del equipo debe ser mayor a 0 kg.'
    return
  }
  if (utilizacionPorcentaje.value > 85.0) {
    feedbackError.value = `Maniobra bloqueada por seguridad: la utilización (${utilizacionPorcentaje.value.toFixed(1)}%) supera el límite normativo de 85.0%.`
    return
  }
  if (!form.elemento_izar?.trim() || !form.operador_nombre?.trim()) {
    feedbackError.value = 'Debes completar el Elemento a Izar y el Nombre del Operador.'
    return
  }

  guardando.value = true
  try {
    const units = []
    if (firmaResponsable.value?.blob instanceof Blob) {
      units.push({
        key: 'firma_supervisor_plan',
        blob: firmaResponsable.value.blob,
        status: 'PENDING',
        id_doc: null,
        meta: { modulo: 'operaciones', tipo_doc: 'FIRMA_PLAN_IZAJE', name_doc_orig: `firma_plan_${idProyectoNum.value}.png` },
        fieldPath: 'id_doc_firma_supervisor',
        transform: 'ID_DOC'
      })
    }

    const payload = {
      id_proyecto: idProyectoNum.value,
      id_equipo: ot.value?.id_equipo || null,
      elemento_izar: form.elemento_izar.trim(),
      radio_max_m: Number(form.radio_max_m || 0),
      largo_pluma_m: Number(form.largo_pluma_m || 0),
      angulo_deg: Number(form.angulo_deg || 0),
      viento_kmh: Number(form.viento_kmh || 0),
      peso_neto_kg: Number(form.peso_neto_kg || 0),
      peso_gancho_kg: Number(form.peso_gancho_kg || 0),
      peso_yugo_kg: Number(form.peso_yugo_kg || 0),
      peso_aparejos_kg: Number(form.peso_aparejos_kg || 0),
      capacidad_tabla_kg: Number(form.capacidad_tabla_kg || 0),
      operador: { nombre: form.operador_nombre.trim() },
      rigger: { nombre: (form.rigger_nombre || '').trim() },
      supervisor: { nombre: (form.supervisor_nombre || '').trim() },
      id_doc_firma_supervisor: firmaResponsable.value?.id_doc || null,
      pin_fes: ''
    }

    const op = {
      id_proyecto: idProyectoNum.value,
      ot_code: ot.value?.code || `OT #${idProyectoNum.value}`,
      action_key: 'plan_izaje',
      target_date: todayYmd,
      draft_key: draftKey.value,
      label: 'Plan de Izaje & Rigging',
      route_path: route.fullPath,
      url: '/operaciones/plan-izaje/guardar',
      method: 'POST',
      payload,
      units
    }

    if (existingItem.value && existingItem.value.estado_sync !== 'SINCRONIZANDO') {
      await syncStore.replaceQueuedOperation(existingItem.value.client_uuid, op)
    } else {
      await syncStore.queueOperation(op)
    }

    router.push(`/v2/ot/${idProyectoNum.value}`)
  } catch (err) {
    feedbackError.value = 'Error al guardar el Plan de Izaje: ' + (err?.message || err)
  } finally {
    guardando.value = false
  }
}
</script>
