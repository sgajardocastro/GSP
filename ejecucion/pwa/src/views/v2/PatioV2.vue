<template>
  <HojaLayoutV2
    title="Checklist de Patio"
    subtitle="Control autónomo de entrada y salida de flota (8 secciones)"
    :ot="headerOtBadge"
    :fecha-badge="todayBadge"
    :submitting="submitting"
    :is-uploading-locked="isUploadingLocked"
    :has-existing-queued="hasExistingQueued"
    submit-label="Enviar Checklist de Patio"
    @back="router.push('/v2/servicios')"
    @submit="onSubmit"
  >
    <!-- Estado cargando inicial -->
    <div
      v-if="loading"
      class="bg-white rounded-2xl border border-[#CBD5E1] p-6 text-center text-xs font-bold text-[#464651]"
    >
      Cargando flota y plantilla de Patio (Template 79)...
    </div>

    <template v-else>
      <!-- Banner de error Stitch Light -->
      <div
        v-if="feedbackError"
        role="alert"
        class="rounded-2xl bg-[#FEE2E2] border border-[#FCA5A5] p-3.5 text-xs font-extrabold text-[#991B1B] flex items-start gap-2"
      >
        <v-icon size="18" color="#991B1B" class="shrink-0 mt-0.5">mdi-alert-circle-outline</v-icon>
        <span>{{ feedbackError }}</span>
      </div>

      <!-- Banner de éxito Stitch Light -->
      <div
        v-if="feedbackSuccess"
        role="status"
        class="rounded-2xl bg-[#DCFCE7] border border-[#86EFAC] p-3.5 text-xs font-extrabold text-[#006E2D] flex items-start gap-2"
      >
        <v-icon size="18" color="#006E2D" class="shrink-0 mt-0.5">mdi-check-circle-outline</v-icon>
        <span>{{ feedbackSuccess }}</span>
      </div>

      <!-- Bloque Superior Stitch Light: Portón (Movimiento + Equipo + Referencias) -->
      <section
        aria-label="Configuración de movimiento en portón"
        class="bg-white rounded-2xl border border-[#CBD5E1] p-4 shadow-sm flex flex-col gap-4"
      >
        <!-- 1. Selector táctil bimodal de Tipo de Movimiento -->
        <div class="flex flex-col gap-1.5">
          <span class="text-xs font-extrabold text-[#0B1C30] uppercase tracking-wide">
            1. Tipo de Movimiento en Portón <span class="text-[#991B1B]">*</span>
          </span>
          <div class="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              :disabled="isUploadingLocked"
              :aria-pressed="tipoMovimiento === 'ENTRADA'"
              class="min-h-[58px] px-3 py-2.5 rounded-2xl border-2 flex flex-col items-center justify-center gap-0.5 transition active:scale-[0.99] disabled:opacity-60"
              :class="tipoMovimiento === 'ENTRADA'
                ? 'bg-[#006E2D] text-white border-[#006E2D] shadow-sm'
                : 'bg-white text-[#0B1C30] border-[#CBD5E1]'"
              @click="seleccionarMovimiento('ENTRADA')"
            >
              <div class="flex items-center gap-1.5">
                <v-icon size="18" :color="tipoMovimiento === 'ENTRADA' ? '#FFFFFF' : '#006E2D'">
                  mdi-login-variant
                </v-icon>
                <span class="text-xs font-extrabold tracking-tight">ENTRADA A PATIO</span>
              </div>
              <span
                class="text-[10px] font-bold"
                :class="tipoMovimiento === 'ENTRADA' ? 'text-white/90' : 'text-[#464651]'"
              >
                Recepción de equipo
              </span>
            </button>

            <button
              type="button"
              :disabled="isUploadingLocked"
              :aria-pressed="tipoMovimiento === 'SALIDA'"
              class="min-h-[58px] px-3 py-2.5 rounded-2xl border-2 flex flex-col items-center justify-center gap-0.5 transition active:scale-[0.99] disabled:opacity-60"
              :class="tipoMovimiento === 'SALIDA'
                ? 'bg-[#E8681A] text-white border-[#E8681A] shadow-sm'
                : 'bg-white text-[#0B1C30] border-[#CBD5E1]'"
              @click="seleccionarMovimiento('SALIDA')"
            >
              <div class="flex items-center gap-1.5">
                <v-icon size="18" :color="tipoMovimiento === 'SALIDA' ? '#FFFFFF' : '#E8681A'">
                  mdi-logout-variant
                </v-icon>
                <span class="text-xs font-extrabold tracking-tight">SALIDA A FAENA</span>
              </div>
              <span
                class="text-[10px] font-bold"
                :class="tipoMovimiento === 'SALIDA' ? 'text-white/90' : 'text-[#464651]'"
              >
                Despacho a terreno
              </span>
            </button>
          </div>
        </div>

        <!-- 2. Buscador reactivo de equipo / patente -->
        <div class="flex flex-col gap-1.5">
          <div class="flex items-center justify-between gap-2">
            <label for="patio-buscador-equipo" class="text-xs font-extrabold text-[#0B1C30] uppercase tracking-wide">
              2. Equipo / Patente <span class="text-[#991B1B]">*</span>
            </label>
            <span class="text-[11px] font-bold text-[#464651] tabular-nums">
              {{ equiposFlota.length }} equipos en catálogo
            </span>
          </div>

          <!-- Tarjeta resumen cuando hay un equipo seleccionado -->
          <div
            v-if="equipoSeleccionado"
            class="rounded-2xl bg-[#F4F6FA] border-2 border-[#161E70] p-3.5 flex flex-col gap-2"
          >
            <div class="flex items-start justify-between gap-2">
              <div class="min-w-0">
                <div class="flex items-center gap-2 flex-wrap">
                  <span class="px-2.5 py-0.5 rounded-lg bg-[#161E70] text-white text-xs font-extrabold font-mono">
                    {{ equipoSeleccionado.patente }}
                  </span>
                  <span class="text-xs font-extrabold text-[#0B1C30] truncate">
                    {{ formatMarcaModelo(equipoSeleccionado) }}
                  </span>
                </div>
                <p class="text-[11px] font-bold text-[#464651] mt-1">
                  {{ [equipoSeleccionado.categoria, equipoSeleccionado.subcategoria].filter(Boolean).join(' · ') || 'Flota Operativa' }}
                  <span v-if="equipoSeleccionado.empresa_duena"> · {{ equipoSeleccionado.empresa_duena }}</span>
                </p>
              </div>

              <button
                v-if="!isUploadingLocked"
                type="button"
                class="px-3 py-1.5 rounded-xl bg-white border border-[#94A3B8] text-xs font-extrabold text-[#161E70] shrink-0 active:scale-[0.99]"
                @click="cambiarEquipo"
              >
                Cambiar
              </button>
            </div>

            <!-- Lecturas acumuladas informativas (solo texto pasivo, cero prellenado) -->
            <div
              v-if="tieneLecturasReferencia(equipoSeleccionado)"
              class="pt-2 border-t border-[#CBD5E1] flex flex-wrap gap-x-3 gap-y-1 text-[11px] font-bold text-[#464651]"
            >
              <span class="text-[#161E70] font-extrabold">Última referencia:</span>
              <span v-if="Number(equipoSeleccionado.odometro_acumulado) > 0" class="tabular-nums">
                Odómetro: {{ Number(equipoSeleccionado.odometro_acumulado).toLocaleString('es-CL') }} km
              </span>
              <span v-if="Number(equipoSeleccionado.horometro_chasis_acumulado || equipoSeleccionado.horometro_acumulado) > 0" class="tabular-nums">
                Horómetro: {{ Number(equipoSeleccionado.horometro_chasis_acumulado || equipoSeleccionado.horometro_acumulado).toLocaleString('es-CL') }} hrs
              </span>
              <span v-if="Number(equipoSeleccionado.horometro_grua_acumulado) > 0" class="tabular-nums">
                Horóm. Superestructura: {{ Number(equipoSeleccionado.horometro_grua_acumulado).toLocaleString('es-CL') }} hrs
              </span>
            </div>
          </div>

          <!-- Input buscador + lista desplegable limpia (máx 8 coincidencias) -->
          <div v-else class="flex flex-col gap-2">
            <div class="relative">
              <input
                id="patio-buscador-equipo"
                v-model="busquedaEquipo"
                type="text"
                autocomplete="off"
                :disabled="isUploadingLocked"
                placeholder="Buscar por patente, modelo o categoría..."
                class="w-full bg-white border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl min-h-[48px] pl-10 pr-9 text-sm font-bold text-[#0B1C30] outline-none placeholder-[#464651]/60"
                @focus="mostrarSugerencias = true"
              >
              <v-icon
                size="18"
                color="#464651"
                class="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              >
                mdi-magnify
              </v-icon>
              <button
                v-if="busquedaEquipo"
                type="button"
                aria-label="Limpiar búsqueda"
                class="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#464651]"
                @click="busquedaEquipo = ''"
              >
                <v-icon size="16" color="#464651">mdi-close-circle</v-icon>
              </button>
            </div>

            <div
              v-if="equiposFiltrados.length > 0 && (mostrarSugerencias || busquedaEquipo.trim().length > 0)"
              class="rounded-2xl border border-[#CBD5E1] bg-[#F4F6FA] overflow-hidden divide-y divide-[#CBD5E1]"
            >
              <button
                v-for="eq in equiposFiltrados"
                :key="eq.id_equipo || eq.patente"
                type="button"
                class="w-full px-3.5 py-2.5 bg-white active:bg-[#F4F6FA] text-left flex items-center justify-between gap-2 transition-colors"
                @click="elegirEquipo(eq)"
              >
                <div class="min-w-0">
                  <div class="flex items-center gap-2">
                    <span class="px-2 py-0.5 rounded-md bg-[#EEF1FA] border border-[#CBD5E1] text-xs font-extrabold font-mono text-[#161E70]">
                      {{ eq.patente }}
                    </span>
                    <span class="text-xs font-extrabold text-[#0B1C30] truncate">
                      {{ formatMarcaModelo(eq) }}
                    </span>
                  </div>
                  <div class="text-[11px] font-semibold text-[#464651] truncate mt-0.5">
                    {{ [eq.categoria, eq.subcategoria, eq.empresa_duena].filter(Boolean).join(' · ') }}
                  </div>
                </div>
                <v-icon size="18" color="#161E70">mdi-chevron-right</v-icon>
              </button>
            </div>

            <div
              v-else-if="busquedaEquipo.trim().length >= 2 && equiposFiltrados.length === 0"
              class="rounded-xl bg-[#F4F6FA] border border-[#CBD5E1] p-3 text-xs font-bold text-[#464651] flex items-center justify-between gap-2"
            >
              <span>Sin coincidencias para "{{ busquedaEquipo.trim().toUpperCase() }}"</span>
              <button
                type="button"
                class="px-2.5 py-1.5 rounded-lg bg-[#161E70] text-white text-[11px] font-extrabold shrink-0"
                @click="usarPatenteManual"
              >
                Usar patente manual
              </button>
            </div>
          </div>
        </div>

        <!-- 3. Inputs opcionales: N° OT / Proyecto referencia y Observación rápida de portón -->
        <div class="grid grid-cols-1 gap-3 pt-1 border-t border-[#E2E8F0]">
          <div class="flex flex-col gap-1">
            <label for="patio-ot-ref" class="text-xs font-extrabold text-[#0B1C30]">
              N° OT / Proyecto referencia <span class="text-[#464651] font-semibold">(opcional)</span>
            </label>
            <input
              id="patio-ot-ref"
              v-model="otReferencia"
              type="text"
              autocomplete="off"
              :disabled="isUploadingLocked"
              placeholder="Ej: GSP-2026-0292 o Traslado Taller"
              class="w-full bg-white border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl min-h-[46px] px-3.5 text-sm font-bold text-[#0B1C30] outline-none"
            >
          </div>

          <div class="flex flex-col gap-1">
            <label for="patio-obs-porton" class="text-xs font-extrabold text-[#0B1C30]">
              Observación rápida de portón <span class="text-[#464651] font-semibold">(opcional)</span>
            </label>
            <input
              id="patio-obs-porton"
              v-model="obsPorton"
              type="text"
              autocomplete="off"
              :disabled="isUploadingLocked"
              placeholder="Ej: Sale con accesorios completos / Ingresa por mantención"
              class="w-full bg-white border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl min-h-[46px] px-3.5 text-sm font-bold text-[#0B1C30] outline-none"
            >
          </div>
        </div>
      </section>

      <!-- Cuerpo Técnico Completo: Template 79 (8 secciones en SurveyRendererV2) -->
      <SurveyRendererV2
        ref="rendererRef"
        :body-exec="bodyExec"
        :media-map="mediaMap"
        :disabled="isUploadingLocked"
        :id-proyecto="94"
        :id-user="userId"
      />
    </template>
  </HojaLayoutV2>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import api from '@/services/api'
import HojaLayoutV2 from '@/components/v2/HojaLayoutV2.vue'
import SurveyRendererV2 from '@/components/v2/SurveyRendererV2.vue'
import { useSyncV2Store } from '@/store/syncV2'
import { buildDraftKey, getCatalogoV2, saveCatalogoV2 } from '@/offline/dbOfflineV2'
import { formatYmdLocal, getOperatorNameFromStorage, getUserIdFromStorage } from '@/services/pwaV2Service'

const ID_PROYECTO_PATIO = 94

const router = useRouter()
const syncV2 = useSyncV2Store()

const userId = getUserIdFromStorage()
const operatorName = getOperatorNameFromStorage()
const todayYmd = formatYmdLocal()
const todayBadge = `${todayYmd.slice(8, 10)}/${todayYmd.slice(5, 7)}`
const startedAtSql = formatSqlNow()

const loading = ref(true)
const submitting = ref(false)
const hydratedReady = ref(false)
let autoSaveTimer = null
const feedbackError = ref('')
const feedbackSuccess = ref('')

const tipoMovimiento = ref('SALIDA')
const equiposFlota = ref([])
const busquedaEquipo = ref('')
const mostrarSugerencias = ref(false)
const equipoSeleccionado = ref(null)
const otReferencia = ref('')
const obsPorton = ref('')

const rendererRef = ref(null)
const templateMeta = ref({
  id_tipo_srv: 2,
  id_flow_tmpl: 1,
  header_seed: {},
  body_seed: { segmentos: [] },
  approval_seed: {}
})
const bodyExec = ref({ segmentos: [] })
const mediaMap = reactive({})

const draftKey = computed(() => buildDraftKey(ID_PROYECTO_PATIO, 'patio_79', todayYmd))

const targetDateAction = computed(() => {
  const pat = equipoSeleccionado.value?.patente || 'PENDIENTE'
  const mov = tipoMovimiento.value || 'MOV'
  return `${todayYmd}_${pat}_${mov}`
})

const queuedItem = computed(() =>
  syncV2.findQueuedAction(ID_PROYECTO_PATIO, 'patio_79', targetDateAction.value)
)
const hasExistingQueued = computed(() => Boolean(queuedItem.value))
const isUploadingLocked = computed(() =>
  syncV2.isActionUploading(ID_PROYECTO_PATIO, 'patio_79', targetDateAction.value)
)

const headerOtBadge = computed(() => {
  if (!equipoSeleccionado.value?.patente) {
    return { code: `PATIO · ${tipoMovimiento.value}`, plate: '' }
  }
  return {
    code: `PATIO · ${tipoMovimiento.value}`,
    plate: equipoSeleccionado.value.patente
  }
})

const equiposFiltrados = computed(() => {
  const q = String(busquedaEquipo.value || '').trim().toLowerCase()
  const lista = Array.isArray(equiposFlota.value) ? equiposFlota.value : []
  if (!q) {
    return lista.slice(0, 8)
  }
  return lista
    .filter((eq) => {
      const texto = [
        eq.patente,
        eq.marca,
        eq.modelo,
        eq.categoria,
        eq.subcategoria,
        eq.empresa_duena,
        eq.display_label
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
      return texto.includes(q)
    })
    .slice(0, 8)
})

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

function formatMarcaModelo (eq) {
  if (!eq) return ''
  const mm = [eq.marca, eq.modelo].filter(Boolean).join(' ').trim()
  return mm || eq.subcategoria || eq.categoria || 'Equipo Flota'
}

function tieneLecturasReferencia (eq) {
  if (!eq) return false
  return (
    Number(eq.odometro_acumulado || 0) > 0 ||
    Number(eq.horometro_chasis_acumulado || eq.horometro_acumulado || 0) > 0 ||
    Number(eq.horometro_grua_acumulado || 0) > 0
  )
}

/**
 * REGLA INVIOLABLE CERO PRELLENADO (SPEC-131 / SPEC-132):
 * Garantiza que en la semilla limpia los campos numéricos de Horómetro y Odómetro
 * del cierre (Segmento 8 / índice 7 o cualquier segmento) inicien estrictamente en ''.
 */
function sanitizeHorometroOdometroEmpty (body) {
  if (!body || !Array.isArray(body.segmentos)) return body
  body.segmentos.forEach((seg, sIdx) => {
    if (!Array.isArray(seg?.attributes)) return
    seg.attributes.forEach((attr) => {
      if (!attr) return
      const lbl = String(attr.label || '').toLowerCase()
      const isHorometroOdometro =
        lbl.includes('horómetro') ||
        lbl.includes('horometro') ||
        lbl.includes('odómetro') ||
        lbl.includes('odometro') ||
        lbl.includes('kilometraje')
      if (isHorometroOdometro && (attr.type === 'decimal' || attr.type === 'number' || sIdx === 7)) {
        attr.default = ''
      }
    })
  })
  return body
}

/**
 * Sincroniza automáticamente los atributos del Segmento 1 (índice 0) de Template 79
 * con tipoMovimiento, equipoSeleccionado, operatorName y otReferencia.
 */
function syncSegmentoPorton () {
  const body = bodyExec.value
  if (!body || !Array.isArray(body.segmentos) || body.segmentos.length === 0) return
  const seg0 = body.segmentos[0]
  if (!seg0 || !Array.isArray(seg0.attributes)) return

  const eq = equipoSeleccionado.value
  const subcatModelo = [eq?.marca, eq?.modelo].filter(Boolean).join(' ').trim() || eq?.subcategoria || ''

  for (const attr of seg0.attributes) {
    if (!attr) continue
    const labelExact = String(attr.label || '').trim().toUpperCase()

    if (labelExact === 'TIPO DE MOVIMIENTO') {
      attr.default = tipoMovimiento.value
      if (attr.values && typeof attr.values === 'object') {
        attr.values.selected = tipoMovimiento.value
      }
    } else if (labelExact === 'PLACA PATENTE / EQUIPO') {
      attr.default = eq?.patente || ''
    } else if (labelExact === 'CATEGORÍA DEL EQUIPO' || labelExact === 'CATEGORIA DEL EQUIPO') {
      attr.default = eq?.categoria || ''
    } else if (labelExact === 'SUBCATEGORÍA / MODELO' || labelExact === 'SUBCATEGORIA / MODELO') {
      attr.default = subcatModelo
    } else if (labelExact === 'NOMBRE OPERADOR / INSPECTOR') {
      if (!attr.default || String(attr.default).trim() === '') {
        attr.default = operatorName || 'Inspector de Patio'
      }
    } else if (
      labelExact === 'NÚMERO DE OT / PROYECTO (OPCIONAL)' ||
      labelExact === 'NUMERO DE OT / PROYECTO (OPCIONAL)'
    ) {
      attr.default = otReferencia.value || ''
    } else if (attr.type === 'datePicker' && !attr.default) {
      attr.default = todayYmd
    }
  }
}

watch([tipoMovimiento, equipoSeleccionado, otReferencia], () => {
  syncSegmentoPorton()
}, { deep: true })

function seleccionarMovimiento (mov) {
  if (isUploadingLocked.value) return
  tipoMovimiento.value = mov
}

function elegirEquipo (eq) {
  equipoSeleccionado.value = eq
  busquedaEquipo.value = ''
  mostrarSugerencias.value = false
  feedbackError.value = ''
}

function cambiarEquipo () {
  equipoSeleccionado.value = null
  busquedaEquipo.value = ''
  mostrarSugerencias.value = true
}

function usarPatenteManual () {
  const cleanPat = String(busquedaEquipo.value || '').trim().toUpperCase()
  if (!cleanPat) return
  equipoSeleccionado.value = {
    id_equipo: null,
    id_empresa: 9,
    patente: cleanPat,
    marca: '',
    modelo: '',
    categoria: 'Flota Terreno',
    subcategoria: '',
    empresa_duena: 'Grúas San Pablo'
  }
  busquedaEquipo.value = ''
  mostrarSugerencias.value = false
}

async function loadEquiposPatio () {
  const cached = await getCatalogoV2('v2_patio_equipos')
  if (typeof navigator === 'undefined' || navigator.onLine) {
    try {
      const { data } = await api.get('/operaciones/patio/equipos', { timeout: 7000 })
      const rows = Array.isArray(data?.data) ? data.data : (Array.isArray(data) ? data : [])
      if (rows.length > 0) {
        await saveCatalogoV2('v2_patio_equipos', rows)
        return rows
      }
    } catch {
      // Fallback silencioso a caché IndexedDB si no hay red
    }
  }
  return Array.isArray(cached) ? cached : []
}

async function loadTemplate79 () {
  const templatesSeed = await getCatalogoV2('v2_templates_seed')
  if (templatesSeed?.patio_79) {
    return templatesSeed.patio_79
  }
  const cached79 = await getCatalogoV2('v2_template_79')
  if (cached79) {
    return cached79
  }
  if (typeof navigator === 'undefined' || navigator.onLine) {
    try {
      const { data } = await api.get('/servicio/leanglobal/obtenerTemplates', {
        params: { id_template: 79 },
        timeout: 8000
      })
      const tmpl = Array.isArray(data) ? data[0] : data
      if (tmpl) {
        await saveCatalogoV2('v2_template_79', tmpl)
        return tmpl
      }
    } catch {
      // Sin red
    }
  }
  return null
}

async function hydrate () {
  loading.value = true
  feedbackError.value = ''
  try {
    const [flotaRows, tmpl] = await Promise.all([
      loadEquiposPatio(),
      loadTemplate79()
    ])
    equiposFlota.value = flotaRows

    if (tmpl) {
      const parsedBodySeed = sanitizeHorometroOdometroEmpty(
        parseJsonObj(tmpl.body_seed || tmpl.body_exec || tmpl, { segmentos: [] })
      )
      templateMeta.value = {
        id_tipo_srv: Number(tmpl.id_tipo_srv || 2) || 2,
        id_flow_tmpl: Number(tmpl.id_flow_tmpl || 1) || 1,
        header_seed: parseJsonObj(tmpl.header_seed, {}),
        body_seed: parsedBodySeed,
        approval_seed: parseJsonObj(tmpl.approval_seed, {})
      }
    }

    // 1) Priorizar registro real en Outbox
    if (queuedItem.value?.payload?.body_exec) {
      const qp = queuedItem.value.payload
      if (qp.header_exec?.tipo_movimiento) tipoMovimiento.value = qp.header_exec.tipo_movimiento
      if (qp.header_exec?.ot_referencia !== undefined) otReferencia.value = qp.header_exec.ot_referencia
      if (qp.header_exec?.observacion_porton !== undefined) obsPorton.value = qp.header_exec.observacion_porton
      bodyExec.value = parseJsonObj(qp.body_exec, { segmentos: [] })
      for (const u of (queuedItem.value.units || [])) {
        if (u?.key && u?.blob instanceof Blob) {
          mediaMap[u.key] = { blob: u.blob, previewUrl: URL.createObjectURL(u.blob), id_doc: null }
        }
      }
      syncSegmentoPorton()
      return
    }

    // 2) Respaldo silencioso local
    const draft = await syncV2.loadDraft(draftKey.value)
    if (draft?.payload?.body_exec) {
      if (draft.payload.tipoMovimiento) {
        tipoMovimiento.value = draft.payload.tipoMovimiento
      }
      if (draft.payload.equipoSeleccionado) {
        equipoSeleccionado.value = draft.payload.equipoSeleccionado
      }
      if (draft.payload.otReferencia !== undefined) {
        otReferencia.value = draft.payload.otReferencia
      }
      if (draft.payload.obsPorton !== undefined) {
        obsPorton.value = draft.payload.obsPorton
      }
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
      syncSegmentoPorton()
      return
    }

    // 2) Hidratar desde semilla limpia Template 79 (con horómetro/odómetro vacíos '')
    if (tmpl) {
      const cleanSeed = sanitizeHorometroOdometroEmpty(
        parseJsonObj(templateMeta.value.body_seed, { segmentos: [] })
      )
      bodyExec.value = cleanSeed
      syncSegmentoPorton()
    } else {
      feedbackError.value = 'No se encontró la plantilla de Checklist de Patio (Template 79) en caché local ni en el servidor.'
    }
  } finally {
    loading.value = false
    hydratedReady.value = true
  }
}

async function persistSilentRecovery () {
  if (!hydratedReady.value || submitting.value || isUploadingLocked.value || hasExistingQueued.value) return
  syncSegmentoPorton()
  const blobs = {}
  for (const [k, entry] of Object.entries(mediaMap)) {
    if (entry?.blob instanceof Blob) {
      blobs[k] = entry.blob
    }
  }
  const patLabel = equipoSeleccionado.value?.patente || 'Sin patente'
  await syncV2.saveSilentRecovery({
    draft_key: draftKey.value,
    id_proyecto: ID_PROYECTO_PATIO,
    ot_code: `PATIO · ${patLabel}`,
    action_key: 'patio_79',
    target_date: todayYmd,
    label: `Checklist Patio (${tipoMovimiento.value} · ${patLabel})`,
    route_path: '/v2/patio',
    payload: {
      tipoMovimiento: tipoMovimiento.value,
      equipoSeleccionado: equipoSeleccionado.value
        ? JSON.parse(JSON.stringify(equipoSeleccionado.value))
        : null,
      otReferencia: otReferencia.value,
      obsPorton: obsPorton.value,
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

watch([tipoMovimiento, equipoSeleccionado, otReferencia, obsPorton, bodyExec, mediaMap], scheduleSilentRecovery, { deep: true })
watch(feedbackError, (val) => {
  if (val && typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' })
})

onBeforeUnmount(() => {
  if (autoSaveTimer) {
    clearTimeout(autoSaveTimer)
    autoSaveTimer = null
  }
})

function injectObsPortonIntoHeaderAndBody (clonedBody, baseHeader) {
  const headerExec = {
    ...(baseHeader || {}),
    tipo_movimiento: tipoMovimiento.value,
    patente: equipoSeleccionado.value?.patente || '',
    id_equipo: equipoSeleccionado.value?.id_equipo || null,
    ot_referencia: otReferencia.value || '',
    observacion_porton: obsPorton.value || ''
  }

  if (obsPorton.value && String(obsPorton.value).trim() !== '' && Array.isArray(clonedBody?.segmentos)) {
    const lastSeg = clonedBody.segmentos[clonedBody.segmentos.length - 1]
    if (lastSeg && Array.isArray(lastSeg.attributes)) {
      const obsAttr = lastSeg.attributes.find((a) =>
        a && (a.type === 'textArea' || String(a.label || '').toLowerCase().includes('observac'))
      )
      if (obsAttr) {
        const current = String(obsAttr.default || '').trim()
        const prefix = `[Portón: ${obsPorton.value.trim()}]`
        if (!current.includes(obsPorton.value.trim())) {
          obsAttr.default = current ? `${prefix} ${current}` : prefix
        }
      }
    }
  }

  return headerExec
}

async function onSubmit () {
  feedbackError.value = ''
  feedbackSuccess.value = ''

  if (tipoMovimiento.value !== 'ENTRADA' && tipoMovimiento.value !== 'SALIDA') {
    feedbackError.value = 'Selecciona el Tipo de Movimiento (ENTRADA A PATIO o SALIDA A FAENA).'
    return
  }

  if (!equipoSeleccionado.value?.patente) {
    feedbackError.value = 'Selecciona un equipo o patente antes de enviar el Checklist de Patio.'
    return
  }

  syncSegmentoPorton()

  const check = rendererRef.value?.validateAndCollectMedia()
  if (!check || !check.valid) {
    feedbackError.value = `Falta completar campo obligatorio: ${check?.firstErrorLabel || 'revisa las secciones pendientes'}`
    return
  }

  submitting.value = true
  try {
    const nowSql = formatSqlNow()
    const clonedBody = JSON.parse(JSON.stringify(bodyExec.value))
    const bodySeedClean = parseJsonObj(templateMeta.value.body_seed, clonedBody)
    const headerExec = injectObsPortonIntoHeaderAndBody(clonedBody, templateMeta.value.header_seed)
    const patente = equipoSeleccionado.value.patente
    const resolvedUserId = Number(userId || 55)
    const resolvedEmpresaId = Number(equipoSeleccionado.value.id_empresa || 9)
    const targetDate = `${todayYmd}_${patente}_${tipoMovimiento.value}`

    const op = {
      id_proyecto: ID_PROYECTO_PATIO,
      ot_code: `PATIO · ${patente}`,
      action_key: 'patio_79',
      target_date: targetDate,
      label: `Checklist Patio (${tipoMovimiento.value} · ${patente})`,
      route_path: '/v2/patio',
      draft_key: draftKey.value,
      method: 'POST',
      url: '/survey/',
      payload: {
        id_template: 79,
        id_tipo_srv: 2,
        id_proyecto: ID_PROYECTO_PATIO,
        id_empresa_cliente: resolvedEmpresaId,
        id_user: resolvedUserId,
        id_user_creacion: resolvedUserId,
        estado_srv: 'VERIFICACION',
        header_seed: headerExec,
        body_seed: bodySeedClean,
        approval_seed: {},
        header_exec: headerExec,
        body_exec: clonedBody,
        approval_exec: {},
        fecha_plan_ini: nowSql,
        fecha_plan_fin: nowSql,
        fecha_real_ini: startedAtSql,
        fecha_real_fin: nowSql,
        id_flow_tmpl: 1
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
            id_user: resolvedUserId,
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

    feedbackSuccess.value = `Checklist de Patio (${tipoMovimiento.value} · ${patente}) registrado en cola de envío.`
    router.replace('/v2/pendientes')
  } catch (err) {
    feedbackError.value = err?.message || 'Error al registrar el Checklist de Patio.'
  } finally {
    submitting.value = false
  }
}

onMounted(() => {
  hydrate()
})
</script>
