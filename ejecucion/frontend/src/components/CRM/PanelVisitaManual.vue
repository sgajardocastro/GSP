<template>
  <div class="bg-[#060b16] border border-cyan-500/25 rounded-xl p-3.5 space-y-3">
    <!-- Cabecera y Descarga de Plantilla Oficial PDF -->
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-white/10 pb-2.5">
      <div>
        <div class="flex items-center gap-2">
          <span class="text-sm">📋</span>
          <h4 class="text-xs font-black text-cyan-300 uppercase tracking-wider">
            Visitas Técnicas Manuales (Papel ➔ Carga Digital)
          </h4>
          <span
            v-if="visitasManuales.length > 0"
            class="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
          >
            {{ visitasManuales.length }} respaldo(s)
          </span>
        </div>
        <p class="text-[10px] text-slate-400 mt-0.5">
          Descarga el formulario oficial imprimible (Template 80) y carga el PDF escaneado firmado + hasta 3 fotografías en LG-Storage.
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-2 shrink-0">
        <a
          :href="getPlantillaPdfUrl(false)"
          target="_blank"
          rel="noopener noreferrer"
          class="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-white/15 rounded-lg text-[10px] font-bold transition-all no-underline flex items-center gap-1.5"
          title="Descargar formulario PDF oficial en blanco para terreno"
        >
          <span>📄</span>
          <span>Descargar Formato PDF en Blanco</span>
        </a>

        <a
          v-if="idProyectoNum"
          :href="getPlantillaPdfUrl(true)"
          target="_blank"
          rel="noopener noreferrer"
          class="px-2.5 py-1.5 bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-500/35 rounded-lg text-[10px] font-bold transition-all no-underline flex items-center gap-1.5"
          title="Descargar formulario PDF pre-llenado con cliente, obra y contacto"
        >
          <span>📋</span>
          <span>PDF Pre-llenado Obra</span>
        </a>

        <button
          v-if="!readonly"
          type="button"
          @click="toggleFormularioCarga"
          class="px-3 py-1.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer shadow"
        >
          {{ mostrarForm ? '✕ Cerrar Carga' : '+ Cargar Visita Escaneada' }}
        </button>
      </div>
    </div>

    <!-- Formulario de Carga Digital (1 PDF escaneado + hasta 3 fotografías) -->
    <div v-if="mostrarForm && !readonly" class="bg-[#0b1222] border border-emerald-500/30 rounded-xl p-3.5 space-y-3">
      <div v-if="!idProyectoNum" class="bg-amber-500/15 border border-amber-500/30 rounded-lg p-2.5 flex items-center justify-between gap-2 text-xs text-amber-200">
        <span>⚠️ Guarda primero la oportunidad/proyecto para vincular los archivos en Control de Flota.</span>
        <button
          type="button"
          @click="$emit('requiere-guardar-proyecto')"
          class="px-2.5 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black rounded text-[10px] uppercase cursor-pointer"
        >
          Guardar Oportunidad
        </button>
      </div>

      <template v-else>
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div>
            <label class="block text-[10px] font-bold text-slate-300 uppercase mb-1">Fecha de Visita *:</label>
            <input
              v-model="form.fecha_visita"
              type="date"
              class="w-full bg-[#050810] border border-white/15 rounded-lg px-2.5 py-1.5 text-xs text-white outline-none focus:border-cyan-400 font-mono"
            />
          </div>

          <div>
            <label class="block text-[10px] font-bold text-slate-300 uppercase mb-1">Usuario Inspector (Opcional):</label>
            <select
              v-model="form.id_user_inspector"
              @change="onSelectInspector"
              class="w-full bg-[#050810] border border-white/15 rounded-lg px-2.5 py-1.5 text-xs text-white outline-none focus:border-cyan-400"
            >
              <option value="">-- Personal externo / sin app --</option>
              <option v-for="u in listaInspectores" :key="'vm-insp-' + u.id_user" :value="u.id_user">
                {{ formatNombreUsuario(u) }}
              </option>
            </select>
          </div>

          <div>
            <label class="block text-[10px] font-bold text-slate-300 uppercase mb-1">Nombre Inspector en Terreno *:</label>
            <input
              v-model="form.inspector_nombre"
              type="text"
              placeholder="Ej: Dominique Torres / Juan Pérez"
              class="w-full bg-[#050810] border border-white/15 rounded-lg px-2.5 py-1.5 text-xs text-white outline-none focus:border-cyan-400"
            />
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div v-if="visitasSurveyPendientes.length > 0">
            <label class="block text-[10px] font-bold text-slate-300 uppercase mb-1">Regulariza Visita Programada (Opcional):</label>
            <select
              v-model="form.id_survey_referencia"
              class="w-full bg-[#050810] border border-white/15 rounded-lg px-2.5 py-1.5 text-xs text-white outline-none focus:border-cyan-400"
            >
              <option value="">-- Visita manual independiente --</option>
              <option v-for="vs in visitasSurveyPendientes" :key="'vm-srv-' + vs.id_survey" :value="vs.id_survey">
                Visita #{{ vs.id_survey }} ({{ vs.estado_srv || 'PLANIFICADO' }})
              </option>
            </select>
          </div>

          <div :class="visitasSurveyPendientes.length > 0 ? '' : 'sm:col-span-2'">
            <label class="block text-[10px] font-bold text-slate-300 uppercase mb-1">Observaciones / Conclusión de Terreno:</label>
            <input
              v-model="form.observaciones"
              type="text"
              maxlength="1000"
              placeholder="Ej: Visita firmada por ITO en terreno; acceso por portón norte."
              class="w-full bg-[#050810] border border-white/15 rounded-lg px-2.5 py-1.5 text-xs text-white outline-none focus:border-cyan-400"
            />
          </div>
        </div>

        <!-- Carga 1 PDF + hasta 3 Fotografías (LG-Storage) -->
        <div class="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
          <!-- Slot PDF Escaneado (1 obligatorio) -->
          <div class="bg-[#050810] border border-white/10 rounded-lg p-3 space-y-2">
            <div class="flex items-center justify-between">
              <span class="text-[11px] font-bold text-rose-300 uppercase">1. PDF Escaneado Firmado (1 máx.) *</span>
              <span class="text-[10px] font-mono text-slate-400">{{ pdfSubido ? '1 / 1 OK' : '0 / 1' }}</span>
            </div>

            <div v-if="pdfSubido" class="flex items-center justify-between gap-2 bg-emerald-500/10 border border-emerald-500/30 rounded px-2.5 py-1.5 text-xs">
              <a
                :href="getStorageUrl(pdfSubido.id_doc)"
                target="_blank"
                rel="noopener noreferrer"
                class="text-emerald-300 font-bold truncate hover:underline no-underline"
              >
                📕 {{ pdfSubido.nombre }} (ID #{{ pdfSubido.id_doc }})
              </a>
              <button
                type="button"
                @click="pdfSubido = null"
                class="text-rose-400 hover:text-rose-300 font-bold text-[10px] cursor-pointer shrink-0"
              >
                ✕ Quitar
              </button>
            </div>

            <label
              class="flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-dashed border-rose-400/40 bg-rose-500/5 hover:bg-rose-500/15 text-rose-200 text-xs font-bold cursor-pointer transition-all"
              :class="{ 'opacity-50 pointer-events-none': subiendoPdf }"
            >
              <input
                type="file"
                accept=".pdf,application/pdf"
                class="hidden"
                @change="onSeleccionarPdf"
              />
              <span>{{ subiendoPdf ? '⏳ Subiendo PDF a LG-Storage...' : (pdfSubido ? '🔄 Reemplazar PDF Escaneado' : '📤 Seleccionar PDF Escaneado') }}</span>
            </label>
          </div>

          <!-- Slot Hasta 3 Fotografías -->
          <div class="bg-[#050810] border border-white/10 rounded-lg p-3 space-y-2">
            <div class="flex items-center justify-between">
              <span class="text-[11px] font-bold text-amber-300 uppercase">2. Fotografías de Respaldo (Hasta 3)</span>
              <span
                class="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded"
                :class="fotosSubidas.length >= 3 ? 'bg-amber-500/20 text-amber-300' : 'text-slate-400'"
              >
                {{ fotosSubidas.length }} / 3 fotos
              </span>
            </div>

            <div v-if="fotosSubidas.length > 0" class="space-y-1">
              <div
                v-for="(f, idx) in fotosSubidas"
                :key="'vm-foto-draft-' + f.id_doc"
                class="flex items-center justify-between gap-2 bg-amber-500/10 border border-amber-500/25 rounded px-2 py-1 text-[11px]"
              >
                <a
                  :href="getStorageUrl(f.id_doc)"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="text-amber-200 font-semibold truncate hover:underline no-underline"
                >
                  🖼️ Foto {{ idx + 1 }}: {{ f.nombre }} (#{{ f.id_doc }})
                </a>
                <button
                  type="button"
                  @click="quitarFoto(idx)"
                  class="text-rose-400 hover:text-rose-300 font-bold text-[10px] cursor-pointer shrink-0"
                >
                  ✕
                </button>
              </div>
            </div>

            <label
              v-if="fotosSubidas.length < 3"
              class="flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-dashed border-amber-400/40 bg-amber-500/5 hover:bg-amber-500/15 text-amber-200 text-xs font-bold cursor-pointer transition-all"
              :class="{ 'opacity-50 pointer-events-none': subiendoFotos }"
            >
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                class="hidden"
                @change="onSeleccionarFotos"
              />
              <span>{{ subiendoFotos ? '⏳ Subiendo foto(s)...' : `📷 Agregar Foto(s) (disponibles: ${3 - fotosSubidas.length})` }}</span>
            </label>
            <div v-else class="text-[10px] text-amber-300 font-bold text-center py-1 bg-amber-500/10 rounded">
              ✅ Límite máximo de 3 fotografías alcanzado.
            </div>
          </div>
        </div>

        <div class="flex justify-end gap-2 pt-1">
          <button
            type="button"
            @click="mostrarForm = false"
            class="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs font-bold cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            :disabled="guardando || subiendoPdf || subiendoFotos || !pdfSubido"
            @click="guardarVisitaManual"
            class="px-4 py-1.5 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 rounded-lg text-xs font-black uppercase tracking-wider cursor-pointer transition-all shadow"
          >
            {{ guardando ? '⏳ Guardando...' : '💾 Guardar Respaldo Visita Manual' }}
          </button>
        </div>
      </template>
    </div>

    <!-- Listado de Visitas Manuales Registradas -->
    <div v-if="cargando" class="text-xs text-slate-400 py-2">
      Cargando respaldos de visitas manuales...
    </div>

    <div v-else-if="visitasManuales.length > 0" class="space-y-2">
      <div
        v-for="vm in visitasManuales"
        :key="'vm-item-' + vm.id_visita_manual"
        class="bg-black/35 border border-white/10 rounded-lg p-2.5 flex flex-col gap-2 text-xs"
      >
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-2">
            <span class="font-mono font-black text-cyan-300 bg-cyan-500/15 border border-cyan-500/30 px-1.5 py-0.5 rounded text-[10px]">
              VM-#{{ vm.id_visita_manual }}
            </span>
            <span class="font-bold text-white">{{ vm.inspector_nombre || 'Inspector Terreno' }}</span>
            <span class="text-[10px] font-mono text-slate-400">📅 {{ vm.fecha_visita || 'S/F' }}</span>
            <span v-if="vm.id_survey_referencia" class="text-[10px] px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 font-mono">
              Ref. Visita #{{ vm.id_survey_referencia }}
            </span>
          </div>

          <div class="flex flex-wrap items-center gap-1.5">
            <a
              :href="getStorageUrl(vm.id_doc_pdf)"
              target="_blank"
              rel="noopener noreferrer"
              class="px-2.5 py-1 bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/35 rounded font-bold text-[10px] no-underline flex items-center gap-1"
            >
              <span>📕 Ver PDF Escaneado</span>
            </a>

            <a
              v-for="foto in (vm.fotos || [])"
              :key="'vm-f-' + vm.id_visita_manual + '-' + foto.id_doc"
              :href="getStorageUrl(foto.id_doc)"
              target="_blank"
              rel="noopener noreferrer"
              class="px-2 py-1 bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/35 rounded font-bold text-[10px] no-underline flex items-center gap-1"
              :title="foto.nombre"
            >
              <span>🖼️ Foto {{ foto.slot }}</span>
            </a>

            <button
              v-if="!readonly"
              type="button"
              @click="darDeBajaVisitaManual(vm)"
              class="px-2 py-1 bg-slate-800 hover:bg-red-500/20 text-slate-400 hover:text-red-300 border border-white/10 rounded text-[10px] font-bold cursor-pointer"
              title="Dar de baja este respaldo manual"
            >
              🗑️
            </button>
          </div>
        </div>

        <div v-if="vm.observaciones" class="text-[11px] text-slate-300 bg-white/[0.02] px-2 py-1 rounded border border-white/5">
          {{ vm.observaciones }}
        </div>
        <div class="text-[10px] text-slate-500 flex flex-wrap gap-3">
          <span>Digitalizado por: <strong class="text-slate-300">{{ vm.usuario_carga_nombre || 'Control de Flota' }}</strong></span>
          <span>Origen: <strong class="text-slate-400 font-mono">{{ vm.origen_carga }}</strong></span>
        </div>
      </div>
    </div>

    <div v-else-if="!mostrarForm" class="text-[11px] text-slate-400 italic">
      Sin visitas técnicas manuales cargadas aún. Puedes descargar el formato en blanco o subir el PDF escaneado + hasta 3 fotos.
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted } from 'vue'
import apiAxios from '../../services/api'
import { getStorageUrl } from '../../utils/storage'

const props = defineProps({
  idProyecto: { type: [Number, String], default: null },
  codiProyecto: { type: String, default: '' },
  nombreProyecto: { type: String, default: '' },
  clienteNombre: { type: String, default: '' },
  visitasSurvey: { type: Array, default: () => [] },
  usuariosInspectores: { type: Array, default: () => [] },
  readonly: { type: Boolean, default: false },
  compacto: { type: Boolean, default: false },
  origenCarga: { type: String, default: 'CONTROL_FLOTA' }
})

const emit = defineEmits(['actualizado', 'requiere-guardar-proyecto'])

const idProyectoNum = computed(() => {
  const n = Number(props.idProyecto)
  return Number.isInteger(n) && n > 0 ? n : null
})

const visitasManuales = ref([])
const usuariosLocal = ref([])
const cargando = ref(false)
const mostrarForm = ref(false)
const subiendoPdf = ref(false)
const subiendoFotos = ref(false)
const guardando = ref(false)

const pdfSubido = ref(null)
const fotosSubidas = ref([])

const hoyChile = () => {
  try {
    return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Santiago' })
  } catch (_) {
    return new Date().toISOString().split('T')[0]
  }
}

const form = ref({
  fecha_visita: hoyChile(),
  id_user_inspector: '',
  inspector_nombre: '',
  id_survey_referencia: '',
  observaciones: ''
})

const listaInspectores = computed(() => {
  return props.usuariosInspectores?.length > 0 ? props.usuariosInspectores : usuariosLocal.value
})

const visitasSurveyPendientes = computed(() => {
  return (props.visitasSurvey || []).filter(v => String(v.estado_srv || '').toUpperCase() !== 'APROBADO')
})

const getApiBaseUrl = () => {
  let base = String(apiAxios.defaults.baseURL || '').replace(/\/$/, '')
  if (!base || base.includes('localhost')) {
    const isProd = typeof window !== 'undefined' && window.location.pathname.startsWith('/lg-gsp-prod')
    base = isProd ? 'https://servidor.leanglobal.cl/lg-gsp-prod/api' : 'https://servidor.leanglobal.cl/lg-gsp-dev/api'
  }
  return base
}

const getPlantillaPdfUrl = (prellenado = false) => {
  const base = getApiBaseUrl()
  if (prellenado && idProyectoNum.value) {
    return `${base}/visitas/manual/plantilla-pdf?id_proyecto=${idProyectoNum.value}&download=1`
  }
  return `${base}/visitas/manual/plantilla-pdf?download=1`
}

const formatNombreUsuario = (u) => {
  return u.nombre_user || u.name_user || (u.name_frst ? `${u.name_frst} ${u.apellido_pat || ''}`.trim() : u.username || u.email)
}

const getUsuarioActual = () => {
  try {
    return JSON.parse(localStorage.getItem('user') || localStorage.getItem('usuario') || '{}')
  } catch (_) {
    return {}
  }
}

const cargarVisitasManuales = async () => {
  if (!idProyectoNum.value) {
    visitasManuales.value = []
    return
  }
  cargando.value = true
  try {
    const { data } = await apiAxios.get(`/visitas/manual/proyecto/${idProyectoNum.value}`)
    visitasManuales.value = Array.isArray(data?.data) ? data.data : []
  } catch (err) {
    console.warn('Error cargando visitas manuales:', err)
    visitasManuales.value = []
  } finally {
    cargando.value = false
  }
}

const cargarUsuariosSiFaltan = async () => {
  if (props.usuariosInspectores?.length > 0 || usuariosLocal.value.length > 0) return
  try {
    const { data } = await apiAxios.get('/usuarios')
    usuariosLocal.value = Array.isArray(data) ? data.filter(u => u.flag_activo !== false) : []
  } catch (_) {}
}

const toggleFormularioCarga = async () => {
  mostrarForm.value = !mostrarForm.value
  if (mostrarForm.value) {
    await cargarUsuariosSiFaltan()
  }
}

const onSelectInspector = () => {
  if (!form.value.id_user_inspector) return
  const u = listaInspectores.value.find(item => String(item.id_user) === String(form.value.id_user_inspector))
  if (u) {
    form.value.inspector_nombre = formatNombreUsuario(u)
  }
}

const subirArchivoLGStorage = async (file, tipoDoc) => {
  const u = getUsuarioActual()
  const fd = new FormData()
  fd.append('archivo', file)
  fd.append('tenant_code', 'GSP')
  fd.append('modulo', 'ot')
  fd.append('tipo_doc', tipoDoc)
  fd.append('name_doc_orig', file.name)
  if (u?.id_user) fd.append('id_user', String(u.id_user))

  const { data } = await apiAxios.post('/v1/storage/upload', fd, {
    headers: { 'Content-Type': 'multipart/form-data' }
  })
  const idDoc = data?.data?.id_doc || data?.id_doc
  if (!idDoc) {
    throw new Error('LG-Storage no retornó id_doc.')
  }
  return {
    id_doc: Number(idDoc),
    nombre: data?.data?.name_doc_orig || file.name
  }
}

const onSeleccionarPdf = async (event) => {
  const file = event.target.files?.[0]
  event.target.value = ''
  if (!file) return
  if (!file.type.includes('pdf') && !file.name.toLowerCase().endsWith('.pdf')) {
    alert('⚠️ El respaldo principal debe ser un archivo PDF (.pdf).')
    return
  }
  if (file.size > 25 * 1024 * 1024) {
    alert('⚠️ El PDF supera el límite máximo permitido de 25 MB.')
    return
  }
  subiendoPdf.value = true
  try {
    pdfSubido.value = await subirArchivoLGStorage(file, 'VISITA_MANUAL_PDF')
  } catch (err) {
    alert('❌ Error al subir PDF a LG-Storage: ' + (err.response?.data?.message || err.message))
  } finally {
    subiendoPdf.value = false
  }
}

const onSeleccionarFotos = async (event) => {
  const files = Array.from(event.target.files || [])
  event.target.value = ''
  if (files.length === 0) return

  const cupoDisponible = 3 - fotosSubidas.value.length
  if (files.length > cupoDisponible) {
    alert(`⚠️ Máximo 3 fotografías de respaldo por visita técnica manual. Solo puedes agregar ${cupoDisponible} foto(s) adicional(es).`)
    return
  }

  subiendoFotos.value = true
  try {
    for (const file of files) {
      if (!file.type.startsWith('image/') && !/\.(jpg|jpeg|png|webp)$/i.test(file.name)) {
        alert(`⚠️ El archivo "${file.name}" no es una imagen válida (JPG, PNG o WEBP).`)
        continue
      }
      if (file.size > 15 * 1024 * 1024) {
        alert(`⚠️ La fotografía "${file.name}" supera los 15 MB permitidos.`)
        continue
      }
      const resFoto = await subirArchivoLGStorage(file, 'VISITA_MANUAL_FOTO')
      fotosSubidas.value.push(resFoto)
    }
  } catch (err) {
    alert('❌ Error al subir fotografía a LG-Storage: ' + (err.response?.data?.message || err.message))
  } finally {
    subiendoFotos.value = false
  }
}

const quitarFoto = (idx) => {
  fotosSubidas.value.splice(idx, 1)
}

const guardarVisitaManual = async () => {
  if (!idProyectoNum.value) return
  if (!pdfSubido.value?.id_doc) {
    alert('⚠️ Debes adjuntar el PDF escaneado de la visita manual.')
    return
  }
  if (!String(form.value.inspector_nombre || '').trim()) {
    alert('⚠️ Ingresa el nombre del inspector o persona que realizó la visita en terreno.')
    return
  }

  guardando.value = true
  try {
    const u = getUsuarioActual()
    const payload = {
      fecha_visita: form.value.fecha_visita || hoyChile(),
      id_user_inspector: form.value.id_user_inspector ? Number(form.value.id_user_inspector) : null,
      inspector_nombre: String(form.value.inspector_nombre).trim(),
      id_survey_referencia: form.value.id_survey_referencia ? Number(form.value.id_survey_referencia) : null,
      observaciones: String(form.value.observaciones || '').trim(),
      origen_carga: props.origenCarga || 'CONTROL_FLOTA',
      id_doc_pdf: pdfSubido.value.id_doc,
      fotos_id_docs: fotosSubidas.value.map(f => f.id_doc),
      id_user_carga: u?.id_user || null
    }

    const token = localStorage.getItem('token') || ''
    const reqConfig = token ? { headers: { Authorization: `Bearer ${token}` } } : {}
    await apiAxios.post(`/visitas/manual/${idProyectoNum.value}`, payload, reqConfig)

    // Limpiar formulario y recargar
    pdfSubido.value = null
    fotosSubidas.value = []
    form.value.observaciones = ''
    form.value.id_survey_referencia = ''
    mostrarForm.value = false

    await cargarVisitasManuales()
    emit('actualizado', visitasManuales.value)
    alert('✅ Visita técnica manual registrada en LG-Storage correctamente.')
  } catch (err) {
    alert('❌ Error al guardar visita manual: ' + (err.response?.data?.error || err.message))
  } finally {
    guardando.value = false
  }
}

const darDeBajaVisitaManual = async (vm) => {
  if (!confirm(`¿Confirmas dar de baja el respaldo manual VM-#${vm.id_visita_manual}?`)) return
  try {
    const token = localStorage.getItem('token') || ''
    const reqConfig = token ? { headers: { Authorization: `Bearer ${token}` } } : {}
    await apiAxios.delete(`/visitas/manual/${vm.id_visita_manual}`, reqConfig)
    await cargarVisitasManuales()
    emit('actualizado', visitasManuales.value)
  } catch (err) {
    alert('❌ Error al dar de baja el respaldo: ' + (err.response?.data?.error || err.message))
  }
}

watch(() => props.idProyecto, () => {
  cargarVisitasManuales()
})

onMounted(() => {
  cargarVisitasManuales()
})
</script>
