<template>
  <div class="bg-[#0a0f1e] border border-indigo-500/30 rounded-xl p-4 space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
      <div>
        <h4 class="text-xs font-black uppercase tracking-wider text-indigo-300 flex items-center gap-2">
          <span>📝 Bitácora General Heredable (E2E)</span>
          <span class="px-2 py-0.5 rounded-full text-[10px] font-mono bg-indigo-500/15 text-indigo-200 border border-indigo-400/30">
            {{ entradasFiltradas.length }} registro(s)
          </span>
        </h4>
        <p class="text-[11px] text-slate-400 mt-0.5">
          Historial compartido entre Comercial, Operaciones, PMO y Contabilidad desde Preventa hasta el Cierre de la OT.
        </p>
      </div>

      <div class="flex items-center gap-2">
        <select
          v-model="filtroEtapa"
          class="bg-[#050810] border border-white/10 rounded-lg px-2.5 py-1.5 text-[11px] text-slate-200 outline-none focus:border-indigo-400"
        >
          <option value="TODAS">Todas las etapas</option>
          <option value="PREVENTA">Preventa</option>
          <option value="VALIDACION_OT">Validación OT</option>
          <option value="ASIGNACION">Asignación</option>
          <option value="EJECUCION">Ejecución</option>
          <option value="CIERRE">Cierre</option>
        </select>
        <button
          type="button"
          @click="cargarBitacora"
          :disabled="cargando || !proyectoId"
          class="px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] text-slate-300 transition-colors disabled:opacity-40 cursor-pointer"
        >
          {{ cargando ? 'Cargando...' : '↻ Actualizar' }}
        </button>
      </div>
    </div>

    <div v-if="!proyectoId" class="text-xs text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-lg p-3">
      Guarda primero el borrador de la oportunidad para habilitar el registro cronológico en la Bitácora General Heredable.
    </div>

    <template v-else>
      <!-- Formulario de nueva anotación -->
      <div class="bg-[#050810] border border-white/10 rounded-lg p-3 space-y-2.5">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span class="text-[10px] font-mono uppercase tracking-wider text-slate-400">
            Etapa actual: <strong class="text-indigo-300">{{ etapaLabel(etapaActual) }}</strong>
          </span>
          <select
            v-model="categoriaNueva"
            class="bg-[#0a0f1e] border border-white/10 rounded px-2 py-1 text-[10px] text-slate-300 outline-none focus:border-indigo-400"
          >
            <option value="GENERAL">Nota General</option>
            <option value="COORDINACION">Coordinación Comercial / Ops</option>
            <option value="OPERATIVA">Instrucción Operativa</option>
            <option value="PMO_CIERRE">Seguimiento PMO / Cierre</option>
          </select>
        </div>

        <textarea
          v-model="nuevoMensaje"
          rows="2"
          placeholder="Escribe una anotación cronológica compartida para el equipo (ej. coordinación de acceso, acuerdo operativo, seguimiento PMO)..."
          class="w-full bg-[#0a0f1e] border border-white/10 focus:border-indigo-400 rounded-lg p-2.5 text-xs text-white outline-none resize-none placeholder:text-slate-600"
        ></textarea>

        <div class="flex items-center justify-between gap-2">
          <span v-if="errorMsg" class="text-[11px] text-red-400">{{ errorMsg }}</span>
          <span v-else class="text-[10px] text-slate-500">Se registra automáticamente con tu usuario, rol y fecha/hora.</span>
          <button
            type="button"
            @click="guardarAnotacion"
            :disabled="guardando || !nuevoMensaje.trim()"
            class="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-colors disabled:opacity-40 cursor-pointer"
          >
            {{ guardando ? 'Guardando...' : '+ Registrar en Bitácora' }}
          </button>
        </div>
      </div>

      <!-- Feed cronológico -->
      <div v-if="cargando && entradas.length === 0" class="py-6 text-center text-xs text-slate-400">
        Cargando historial de bitácora...
      </div>

      <div v-else-if="entradasFiltradas.length === 0" class="py-6 text-center text-xs text-slate-500 italic border border-dashed border-white/10 rounded-lg">
        No hay anotaciones registradas{{ filtroEtapa !== 'TODAS' ? ' para esta etapa' : '' }} aún.
      </div>

      <div v-else class="space-y-2.5 max-h-80 overflow-y-auto pr-1">
        <div
          v-for="item in entradasFiltradas"
          :key="item.id_bitacora"
          class="bg-[#050810] border border-white/10 rounded-lg p-3 space-y-1.5"
        >
          <div class="flex flex-wrap items-center justify-between gap-2 text-[10px]">
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="font-bold text-white">{{ item.usuario_nombre || 'Usuario' }}</span>
              <span v-if="item.rol_usuario" class="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 font-mono">
                {{ item.rol_usuario }}
              </span>
              <span class="px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 font-mono font-bold">
                {{ etapaLabel(item.etapa_proceso) }}
              </span>
              <span v-if="item.origen === 'LEGACY_VISITA'" class="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 font-mono">
                Histórico Visita
              </span>
            </div>
            <span class="text-slate-400 font-mono">{{ formatearFecha(item.created_at) }}</span>
          </div>
          <p class="text-xs text-slate-200 whitespace-pre-wrap leading-relaxed">{{ item.mensaje }}</p>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import apiAxios from '../../services/api'

const props = defineProps({
  proyectoId: {
    type: [Number, String],
    default: null
  },
  etapaActual: {
    type: String,
    default: 'PREVENTA'
  }
})

const entradas = ref([])
const cargando = ref(false)
const guardando = ref(false)
const nuevoMensaje = ref('')
const categoriaNueva = ref('GENERAL')
const filtroEtapa = ref('TODAS')
const errorMsg = ref('')

const etapaLabel = (etapa) => {
  const mapa = {
    PREVENTA: 'Preventa',
    VALIDACION_OT: 'Validación OT',
    ASIGNACION: 'Asignación',
    EJECUCION: 'Ejecución',
    CIERRE: 'Cierre',
    GENERAL: 'General'
  }
  return mapa[String(etapa || '').toUpperCase()] || etapa || 'General'
}

const formatearFecha = (iso) => {
  if (!iso) return ''
  try {
    return new Date(iso).toLocaleString('es-CL', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    })
  } catch {
    return iso
  }
}

const entradasFiltradas = computed(() => {
  if (filtroEtapa.value === 'TODAS') return entradas.value
  return entradas.value.filter(e => String(e.etapa_proceso || '').toUpperCase() === filtroEtapa.value)
})

const cargarBitacora = async () => {
  if (!props.proyectoId) {
    entradas.value = []
    return
  }
  cargando.value = true
  errorMsg.value = ''
  try {
    const { data } = await apiAxios.get(`/proyectos/${props.proyectoId}/bitacora`)
    entradas.value = Array.isArray(data?.bitacora) ? data.bitacora : []
  } catch (err) {
    errorMsg.value = err.response?.data?.error || 'No se pudo cargar la bitácora.'
  } finally {
    cargando.value = false
  }
}

const guardarAnotacion = async () => {
  const msg = String(nuevoMensaje.value || '').trim()
  if (!props.proyectoId || !msg) return
  guardando.value = true
  errorMsg.value = ''
  try {
    const { data } = await apiAxios.post(`/proyectos/${props.proyectoId}/bitacora`, {
      mensaje: msg,
      etapa_proceso: props.etapaActual || 'PREVENTA',
      categoria: categoriaNueva.value || 'GENERAL'
    })
    if (data?.entrada) {
      entradas.value = [data.entrada, ...entradas.value]
    } else {
      await cargarBitacora()
    }
    nuevoMensaje.value = ''
  } catch (err) {
    errorMsg.value = err.response?.data?.error || 'Error al registrar la anotación.'
  } finally {
    guardando.value = false
  }
}

watch(() => props.proyectoId, (val) => {
  if (val) cargarBitacora()
  else entradas.value = []
}, { immediate: true })
</script>
