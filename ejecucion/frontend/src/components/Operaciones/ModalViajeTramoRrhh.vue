<template>
  <div
    v-if="modelValue"
    class="fixed inset-0 z-[9990] flex items-center justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-5"
    @click.self="cerrar"
  >
    <div class="w-full max-w-2xl bg-[#0d1424] border border-cyan-500/30 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
      <!-- Cabecera -->
      <div class="px-5 py-3.5 bg-[#090f1d] border-b border-white/10 flex items-center justify-between">
        <div>
          <div class="flex items-center gap-2">
            <span class="text-base">🚚</span>
            <h3 class="text-sm font-black text-white tracking-wide">
              {{ esEdicion ? `Viaje / Tramo #${viajeInicial.id_log_desplazamiento}` : 'Registrar Viaje / Traslado Independiente' }}
            </h3>
            <span v-if="codiProyecto" class="px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 font-mono text-[10px] font-bold">
              {{ codiProyecto }}
            </span>
          </div>
          <p class="text-[11px] text-slate-400 mt-0.5">
            Soporta múltiples viajes del mismo equipo en el día, retornos desacoplados y horarios de madrugada sin afectar el EDP comercial.
          </p>
        </div>
        <button @click="cerrar" class="text-slate-400 hover:text-white text-lg leading-none px-2 cursor-pointer">✕</button>
      </div>

      <!-- Cuerpo -->
      <div class="p-5 overflow-y-auto space-y-4 text-xs">
        <div v-if="errorMsg" class="p-3 rounded-lg bg-rose-500/15 border border-rose-500/40 text-rose-200 font-mono text-[11px]">
          {{ errorMsg }}
        </div>

        <div v-if="viajeInicial?.validado_rrhh" class="p-2.5 rounded-lg bg-emerald-500/15 border border-emerald-500/35 text-emerald-200 text-[11px] flex items-center justify-between">
          <span>✅ Certificado RRHH con Firma FES: <strong class="font-mono">{{ viajeInicial.codigo_fes_rrhh }}</strong></span>
        </div>

        <!-- Equipo, Conductor, Tipo -->
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label class="block text-[10px] font-mono uppercase text-slate-400 mb-1">Equipo / Patente</label>
            <select v-model="form.id_equipo" class="w-full bg-[#070b14] border border-white/15 rounded-lg px-2.5 py-2 text-white font-mono text-xs focus:border-cyan-400 outline-none">
              <option :value="null">Seleccionar equipo...</option>
              <option v-for="eq in opcionesEquipo" :key="eq.id_equipo" :value="Number(eq.id_equipo)">
                {{ eq.patente }}{{ eq.modelo ? ` (${eq.modelo})` : '' }}
              </option>
            </select>
          </div>
          <div>
            <label class="block text-[10px] font-mono uppercase text-slate-400 mb-1">Conductor / Operador</label>
            <select v-model="form.id_user_chofer" class="w-full bg-[#070b14] border border-white/15 rounded-lg px-2.5 py-2 text-white text-xs focus:border-cyan-400 outline-none">
              <option :value="null">Seleccionar conductor...</option>
              <option v-for="u in opcionesUsuario" :key="u.id_user" :value="Number(u.id_user)">
                {{ u.nombre }}
              </option>
            </select>
          </div>
          <div>
            <label class="block text-[10px] font-mono uppercase text-slate-400 mb-1">Tipo de Trayecto</label>
            <select v-model="form.tipo_trayecto" class="w-full bg-[#070b14] border border-white/15 rounded-lg px-2.5 py-2 text-white text-xs focus:border-cyan-400 outline-none">
              <option value="IDA">IDA (Patio → Faena)</option>
              <option value="RETORNO">RETORNO (Faena → Patio)</option>
              <option value="IDA_Y_VUELTA">IDA Y VUELTA</option>
              <option value="INTERNO_OBRAS">INTERNO / ENTRE PUNTOS</option>
            </select>
          </div>
        </div>

        <!-- Fecha, Horas, Colación -->
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div>
            <label class="block text-[10px] font-mono uppercase text-slate-400 mb-1">Fecha Operativa (Salida)</label>
            <input v-model="form.fecha_operativa" type="date" class="w-full bg-[#070b14] border border-white/15 rounded-lg px-2.5 py-2 text-white font-mono text-xs focus:border-cyan-400 outline-none" />
          </div>
          <div>
            <label class="block text-[10px] font-mono uppercase text-slate-400 mb-1">Hora Salida</label>
            <input v-model="form.hora_salida" type="time" class="w-full bg-[#070b14] border border-white/15 rounded-lg px-2.5 py-2 text-white font-mono text-xs focus:border-cyan-400 outline-none" />
          </div>
          <div>
            <label class="block text-[10px] font-mono uppercase text-slate-400 mb-1">Hora Llegada</label>
            <input v-model="form.hora_llegada" type="time" class="w-full bg-[#070b14] border border-white/15 rounded-lg px-2.5 py-2 text-white font-mono text-xs focus:border-cyan-400 outline-none" />
          </div>
          <div>
            <label class="block text-[10px] font-mono uppercase text-slate-400 mb-1">Colación (min)</label>
            <input v-model.number="form.colacion_minutos" type="number" min="0" step="5" class="w-full bg-[#070b14] border border-white/15 rounded-lg px-2.5 py-2 text-white font-mono text-xs focus:border-cyan-400 outline-none" />
          </div>
        </div>

        <!-- Indicadores reactivos de madrugada / cruce de medianoche -->
        <div class="flex flex-wrap items-center gap-2 text-[11px] font-mono">
          <span class="px-2.5 py-1 rounded bg-cyan-500/15 border border-cyan-500/30 text-cyan-200">
            Duración calculada: <strong>{{ horasCalculadas.toFixed(2) }} h</strong>
          </span>
          <span v-if="cruzaMedianoche" class="px-2.5 py-1 rounded bg-purple-500/20 border border-purple-400/40 text-purple-200 font-bold">
            🌙 Cruza medianoche (+1 día)
          </span>
          <span v-if="esMadrugada" class="px-2.5 py-1 rounded bg-indigo-500/20 border border-indigo-400/40 text-indigo-200 font-bold">
            ⏱️ Horario Madrugada / Nocturno (00:00–06:00)
          </span>
        </div>

        <!-- Liquidación RRHH -->
        <div class="p-3.5 rounded-xl bg-[#070b14] border border-emerald-500/20 space-y-3">
          <div class="text-[10px] font-mono font-bold uppercase text-emerald-300">Liquidación Conductor (Solo RRHH — No afecta EDP Comercial)</div>
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label class="block text-[10px] font-mono text-slate-400 mb-1">Hrs a Pagar</label>
              <input v-model="form.horas_viaje_pagar" type="number" min="0" step="0.25" :placeholder="horasCalculadas.toFixed(2)" class="w-full bg-slate-900 border border-white/15 rounded-lg px-2.5 py-1.5 text-emerald-300 font-mono font-bold text-xs outline-none" />
            </div>
            <div>
              <label class="block text-[10px] font-mono text-slate-400 mb-1">Valor Hora ($)</label>
              <input v-model.number="form.valor_hora_chofer" type="number" min="0" step="100" class="w-full bg-slate-900 border border-white/15 rounded-lg px-2.5 py-1.5 text-white font-mono text-xs outline-none" />
            </div>
            <div>
              <label class="block text-[10px] font-mono text-slate-400 mb-1">Viático ($)</label>
              <input v-model.number="form.viatico_monto_clp" type="number" min="0" step="500" class="w-full bg-slate-900 border border-white/15 rounded-lg px-2.5 py-1.5 text-amber-300 font-mono text-xs outline-none" />
            </div>
            <div>
              <label class="block text-[10px] font-mono text-slate-400 mb-1">Folio Físico (máx 7)</label>
              <input v-model="form.folio_fisico" type="text" maxlength="7" placeholder="Ej: 136830" class="w-full bg-slate-900 border border-white/15 rounded-lg px-2.5 py-1.5 text-white font-mono uppercase text-xs outline-none" />
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label class="block text-[10px] font-mono text-slate-400 mb-1">Observación RRHH / Motivo Traslado</label>
              <input v-model="form.obs_rrhh" type="text" placeholder="Ej: Viaje madrugada retiro contrapesos..." class="w-full bg-slate-900 border border-white/15 rounded-lg px-2.5 py-1.5 text-white text-xs outline-none" />
            </div>
            <div>
              <label class="block text-[10px] font-mono text-slate-400 mb-1">Respaldo Documental (LG-Storage)</label>
              <div class="flex items-center gap-2">
                <input type="file" accept="application/pdf,image/*" @change="onUploadRespaldo" class="text-[10px] text-slate-300 w-full" />
                <a
                  v-if="form.id_doc_respaldo"
                  :href="urlVerRespaldo"
                  target="_blank"
                  class="px-2 py-1 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 font-mono text-[10px] whitespace-nowrap"
                >
                  Ver #{{ form.id_doc_respaldo }} ↗
                </a>
              </div>
            </div>
          </div>
        </div>

        <!-- Firma PIN FES (Solo roles autorizados) -->
        <div v-if="puedeValidarFes" class="p-3.5 rounded-xl bg-amber-950/20 border border-amber-500/30 flex flex-wrap items-end gap-3">
          <div class="flex-1 min-w-[200px]">
            <label class="block text-[10px] font-mono font-bold uppercase text-amber-300 mb-1">
              PIN FES (4 dígitos) para certificar directo a RRHH
            </label>
            <input
              v-model="pinFes"
              type="password"
              maxlength="8"
              placeholder="PIN opcional para validar con Firma Yiara / Admin"
              class="w-full bg-[#070b14] border border-amber-500/40 rounded-lg px-3 py-1.5 text-white font-mono text-xs outline-none"
            />
          </div>
          <div class="text-[10px] text-amber-200/80 font-mono">
            Total estimado: <strong class="text-emerald-300">{{ fmtCLP(totalEstimado) }}</strong>
          </div>
        </div>
      </div>

      <!-- Pie -->
      <div class="px-5 py-3.5 bg-[#090f1d] border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
        <div>
          <button
            v-if="esEdicion"
            type="button"
            @click="anularViaje"
            :disabled="guardando"
            class="px-3 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-600 text-rose-300 hover:text-white border border-rose-500/30 text-xs font-bold cursor-pointer disabled:opacity-40"
          >
            🗑️ Anular Viaje
          </button>
        </div>
        <div class="flex items-center gap-2">
          <button
            type="button"
            @click="cerrar"
            class="px-3.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 text-xs font-bold cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            @click="guardar(false)"
            :disabled="guardando || subiendoArchivo"
            class="px-3.5 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold cursor-pointer disabled:opacity-40"
          >
            {{ guardando ? 'Guardando...' : '💾 Guardar Borrador' }}
          </button>
          <button
            v-if="puedeValidarFes"
            type="button"
            @click="guardar(true)"
            :disabled="guardando || subiendoArchivo || !pinFes"
            class="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black cursor-pointer disabled:opacity-40"
          >
            {{ guardando ? 'Validando...' : '✅ Guardar y Validar FES' }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import { apiAxios as api } from '@/services/api'

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  idProyecto: { type: [Number, String], required: true },
  codiProyecto: { type: String, default: '' },
  equiposOt: { type: Array, default: () => [] },
  personasOt: { type: Array, default: () => [] },
  viajeInicial: { type: Object, default: null },
  fechaSugerida: { type: String, default: '' },
  idEquipoSugerido: { type: [Number, String], default: null },
  idUserSugerido: { type: [Number, String], default: null }
})

const emit = defineEmits(['update:modelValue', 'saved'])

const hoyChile = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Santiago' })

const form = ref({
  id_equipo: null,
  id_user_chofer: null,
  tipo_trayecto: 'IDA',
  fecha_operativa: hoyChile(),
  hora_salida: '08:00',
  hora_llegada: '10:00',
  colacion_minutos: 0,
  horas_viaje_pagar: '',
  valor_hora_chofer: 7000,
  viatico_monto_clp: 15000,
  folio_fisico: '',
  id_doc_respaldo: null,
  obs_rrhh: ''
})

const pinFes = ref('')
const errorMsg = ref('')
const guardando = ref(false)
const subiendoArchivo = ref(false)
const flotaFallback = ref([])
const usuariosFallback = ref([])

const currentUser = computed(() => {
  try {
    return JSON.parse(localStorage.getItem('usuario') || localStorage.getItem('user') || '{}')
  } catch (_) {
    return {}
  }
})

const puedeValidarFes = computed(() => {
  const u = currentUser.value || {}
  const email = String(u.email || '').toLowerCase()
  if (email === 'controlflota@arriendosanpablo.cl') return true
  const rawRoles = Array.isArray(u.roles) ? u.roles : (u.rol ? [u.rol] : [])
  const rolesUpper = rawRoles.map(r => String(typeof r === 'string' ? r : (r.name_rol || r.rol || '')).toUpperCase())
  return rolesUpper.some(r => r.includes('ADMIN') || r.includes('GSP_APROB'))
})

const esEdicion = computed(() => Boolean(props.viajeInicial?.id_log_desplazamiento))

const opcionesEquipo = computed(() => {
  const map = new Map()
  for (const eq of [...(props.equiposOt || []), ...flotaFallback.value]) {
    if (!eq || !eq.id_equipo) continue
    const id = Number(eq.id_equipo)
    if (!map.has(id)) {
      map.set(id, { id_equipo: id, patente: eq.patente || eq.equipo_patente || `EQ-${id}`, modelo: eq.modelo || eq.equipo_modelo || '' })
    }
  }
  return Array.from(map.values()).sort((a, b) => a.patente.localeCompare(b.patente))
})

const opcionesUsuario = computed(() => {
  const map = new Map()
  for (const u of [...(props.personasOt || []), ...usuariosFallback.value]) {
    const id = Number(u?.id_user || u?.id_usuario || 0)
    if (!id) continue
    if (!map.has(id)) {
      const nom = u.nombre || u.nombre_completo || u.operador || `${u.name_frst || ''} ${u.apellido_pat || ''}`.trim() || u.email || `Usuario #${id}`
      map.set(id, { id_user: id, nombre: nom })
    }
  }
  return Array.from(map.values()).sort((a, b) => a.nombre.localeCompare(b.nombre))
})

const parseMin = (hhmm) => {
  const m = String(hhmm || '').match(/^(\d{2}):(\d{2})/)
  if (!m) return 0
  return Number(m[1]) * 60 + Number(m[2])
}

const cruzaMedianoche = computed(() => parseMin(form.value.hora_llegada) < parseMin(form.value.hora_salida))

const esMadrugada = computed(() => {
  const s = parseMin(form.value.hora_salida)
  const l = parseMin(form.value.hora_llegada)
  return Boolean(cruzaMedianoche.value || s < 360 || (l > 0 && l <= 360))
})

const horasCalculadas = computed(() => {
  let diff = parseMin(form.value.hora_llegada) - parseMin(form.value.hora_salida)
  if (diff < 0) diff += 1440
  const col = Math.max(0, Number(form.value.colacion_minutos || 0))
  return Math.max(0, Number(((diff - col) / 60).toFixed(2)))
})

const totalEstimado = computed(() => {
  const h = form.value.horas_viaje_pagar !== '' && form.value.horas_viaje_pagar !== null
    ? Number(form.value.horas_viaje_pagar)
    : horasCalculadas.value
  return Math.round(h * Number(form.value.valor_hora_chofer || 0)) + Math.round(Number(form.value.viatico_monto_clp || 0))
})

const urlVerRespaldo = computed(() => {
  if (!form.value.id_doc_respaldo) return '#'
  const base = api.defaults.baseURL || ''
  return `${base}/v1/storage/view/${form.value.id_doc_respaldo}`
})

const fmtCLP = (n) => new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP', maximumFractionDigits: 0 }).format(Number(n || 0))

async function cargarCatalogosSiFalta() {
  if (flotaFallback.value.length === 0) {
    try {
      const r = await api.get('/tequ-equipos')
      flotaFallback.value = Array.isArray(r.data) ? r.data : (r.data?.data || [])
    } catch (_) {}
  }
  if (usuariosFallback.value.length === 0) {
    try {
      const r = await api.get('/usuarios')
      usuariosFallback.value = Array.isArray(r.data) ? r.data : (r.data?.data || [])
    } catch (_) {}
  }
}

watch(
  () => props.modelValue,
  async (abierto) => {
    if (!abierto) return
    errorMsg.value = ''
    pinFes.value = ''
    await cargarCatalogosSiFalta()
    const v = props.viajeInicial
    if (v) {
      form.value = {
        id_equipo: v.id_equipo ? Number(v.id_equipo) : (props.idEquipoSugerido ? Number(props.idEquipoSugerido) : null),
        id_user_chofer: v.id_user_chofer ? Number(v.id_user_chofer) : null,
        tipo_trayecto: v.tipo_trayecto || 'IDA',
        fecha_operativa: String(v.fecha_operativa || v.fecha || props.fechaSugerida || hoyChile()).slice(0, 10),
        hora_salida: v.hora_salida || v.hora_salida_fmt || v.hora_inicio || '08:00',
        hora_llegada: v.hora_llegada || v.hora_llegada_fmt || v.hora_termino || '10:00',
        colacion_minutos: Number(v.colacion_minutos ?? 0),
        horas_viaje_pagar: v.horas_viaje_pagar !== null && v.horas_viaje_pagar !== undefined ? v.horas_viaje_pagar : '',
        valor_hora_chofer: Number(v.valor_hora_chofer ?? v.valor_hora_operador ?? 7000),
        viatico_monto_clp: Number(v.viatico_monto_clp ?? v.valor_viatico ?? 15000),
        folio_fisico: v.folio_fisico || '',
        id_doc_respaldo: v.id_doc_respaldo || null,
        obs_rrhh: v.obs_rrhh || ''
      }
    } else {
      form.value = {
        id_equipo: props.idEquipoSugerido ? Number(props.idEquipoSugerido) : (opcionesEquipo.value[0]?.id_equipo || null),
        id_user_chofer: props.idUserSugerido ? Number(props.idUserSugerido) : null,
        tipo_trayecto: 'IDA',
        fecha_operativa: props.fechaSugerida || hoyChile(),
        hora_salida: '02:30',
        hora_llegada: '05:30',
        colacion_minutos: 0,
        horas_viaje_pagar: '',
        valor_hora_chofer: 7000,
        viatico_monto_clp: 15000,
        folio_fisico: '',
        id_doc_respaldo: null,
        obs_rrhh: ''
      }
    }
  },
  { immediate: true }
)

async function onUploadRespaldo(ev) {
  const file = ev.target?.files?.[0]
  if (!file) return
  subiendoArchivo.value = true
  errorMsg.value = ''
  try {
    const fd = new FormData()
    fd.append('file', file)
    fd.append('modulo', 'reportes')
    fd.append('tipo_doc', 'RESPALDO_VIAJE_RRHH')
    const res = await api.post('/v1/storage/upload', fd, {
      headers: { 'Content-Type': 'multipart/form-data' }
    })
    const idDoc = res.data?.id_doc || res.data?.data?.id_doc
    if (idDoc) form.value.id_doc_respaldo = Number(idDoc)
  } catch (err) {
    errorMsg.value = 'Error subiendo respaldo: ' + (err.response?.data?.error || err.message)
  } finally {
    subiendoArchivo.value = false
    if (ev.target) ev.target.value = ''
  }
}

async function guardar(conFes) {
  errorMsg.value = ''
  if (!form.value.fecha_operativa || !form.value.hora_salida || !form.value.hora_llegada) {
    errorMsg.value = 'Fecha operativa, hora de salida y hora de llegada son obligatorias.'
    return
  }
  if (conFes && !pinFes.value) {
    errorMsg.value = 'Ingrese el PIN FES para certificar para RRHH.'
    return
  }
  guardando.value = true
  try {
    const payload = {
      id_proyecto: Number(props.idProyecto),
      id_equipo: form.value.id_equipo ? Number(form.value.id_equipo) : null,
      id_user_chofer: form.value.id_user_chofer ? Number(form.value.id_user_chofer) : null,
      tipo_trayecto: form.value.tipo_trayecto,
      fecha_operativa: form.value.fecha_operativa,
      hora_salida: form.value.hora_salida,
      hora_llegada: form.value.hora_llegada,
      colacion_minutos: Math.max(0, Number(form.value.colacion_minutos || 0)),
      horas_viaje_pagar: form.value.horas_viaje_pagar !== '' && form.value.horas_viaje_pagar !== null ? Number(form.value.horas_viaje_pagar) : horasCalculadas.value,
      valor_hora_chofer: Number(form.value.valor_hora_chofer || 0),
      viatico_monto_clp: Number(form.value.viatico_monto_clp || 0),
      folio_fisico: form.value.folio_fisico ? String(form.value.folio_fisico).trim().toUpperCase().slice(0, 7) : null,
      id_doc_respaldo: form.value.id_doc_respaldo || null,
      obs_rrhh: form.value.obs_rrhh || null
    }
    if (conFes) {
      payload.id_user_validador = currentUser.value?.id_user
      payload.pin = pinFes.value
    }

    if (esEdicion.value) {
      await api.put(`/operaciones/viaje/${props.viajeInicial.id_log_desplazamiento}/tramo`, payload)
    } else {
      await api.post('/operaciones/viaje/registrar-tramo', payload)
    }
    emit('saved')
    emit('update:modelValue', false)
  } catch (err) {
    errorMsg.value = err.response?.data?.error || err.message || 'No se pudo guardar el viaje.'
  } finally {
    guardando.value = false
  }
}

async function anularViaje() {
  if (!esEdicion.value) return
  if (!confirm(`¿Confirma anular el Viaje #${props.viajeInicial.id_log_desplazamiento}?`)) return
  guardando.value = true
  errorMsg.value = ''
  try {
    await api.post(`/operaciones/viaje/${props.viajeInicial.id_log_desplazamiento}/anular`, {
      id_user: currentUser.value?.id_user,
      motivo: 'Anulado desde Consola Operativa / RRHH'
    })
    emit('saved')
    emit('update:modelValue', false)
  } catch (err) {
    errorMsg.value = err.response?.data?.error || err.message
  } finally {
    guardando.value = false
  }
}

function cerrar() {
  emit('update:modelValue', false)
}
</script>
