<template>
  <div v-if="matriz" class="bg-[#050810] border border-amber-500/30 rounded-xl p-3.5 space-y-3 shadow-lg">
    <!-- Cabecera -->
    <div class="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2">
      <div class="flex items-center flex-wrap gap-2">
        <span class="text-xs font-black text-amber-400 uppercase tracking-wider">
          {{ titulo }}
        </span>
        <span v-if="metaVis?.id_survey" class="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-white/5 text-slate-200 border border-white/10">
          Visita #{{ metaVis.id_survey }}
        </span>
        <span
          v-if="metaVis?.estado_srv"
          class="text-[9px] px-1.5 py-0.5 rounded font-black uppercase border"
          :class="estadoBadgeClass"
        >
          {{ metaVis.estado_srv }}
        </span>
        <span v-if="metaVis?.tecnico_nombre && metaVis.tecnico_nombre !== 'Sin Asignar'" class="text-[10px] text-slate-400">
          Inspector: <strong class="text-slate-200">{{ metaVis.tecnico_nombre }}</strong>
        </span>
      </div>

      <div class="flex items-center gap-2 flex-wrap">
        <a
          v-if="surveyUrl && puedeVerWeb"
          :href="surveyUrl"
          target="_blank"
          class="px-2 py-1 bg-amber-500/15 hover:bg-amber-500/30 text-amber-300 border border-amber-500/30 text-[10px] font-bold rounded no-underline transition-colors"
        >
          🌐 Ver Web
        </a>
        <a
          v-if="pdfUrl && puedeVerPdf"
          :href="pdfUrl"
          target="_blank"
          class="px-2 py-1 bg-rose-500/15 hover:bg-rose-500/30 text-rose-300 border border-rose-500/30 text-[10px] font-bold rounded no-underline transition-colors"
        >
          📄 PDF Visita
        </a>
        <button
          v-if="mostrarBotonSincronizar && matriz.tiene_datos_maniobra"
          type="button"
          @click="$emit('sincronizar')"
          class="px-2.5 py-1 bg-indigo-600/80 hover:bg-indigo-500 text-white text-[10px] font-bold rounded border border-indigo-400/40 transition-colors cursor-pointer"
          title="Importar datos de carga, radios y aparejos de esta visita técnica hacia la ficha"
        >
          🔄 Sincronizar a Ficha
        </button>
      </div>
    </div>

    <!-- Aviso si la visita aún no tiene levantamiento técnico -->
    <div v-if="!matriz.tiene_datos_maniobra" class="bg-amber-500/10 border border-amber-500/20 rounded-lg p-2.5 text-[11px] text-amber-200">
      ⏳ Visita técnica registrada (<strong>{{ metaVis?.estado_srv || 'PLANIFICADO' }}</strong>), aún sin respuestas de maniobra o aparejos completadas desde terreno.
    </div>

    <!-- Contenido Técnico de Maniobra -->
    <div v-else class="space-y-3">
      <!-- Bloque 1: Equipo & Rigger Sugerido -->
      <div v-if="eq.equipo_sugerido || eq.requiere_rigger" class="grid grid-cols-1 md:grid-cols-2 gap-2">
        <div class="bg-[#0a0f1e] border border-white/10 rounded-lg p-2">
          <span class="text-[9px] font-bold uppercase text-slate-400 block">Equipo Sugerido en Visita</span>
          <span class="text-xs font-bold text-white">{{ eq.equipo_sugerido || 'No especificado' }}</span>
        </div>
        <div class="bg-[#0a0f1e] border border-white/10 rounded-lg p-2">
          <span class="text-[9px] font-bold uppercase text-slate-400 block">Requerimiento de Rigger</span>
          <span class="text-xs font-bold" :class="isSi(eq.requiere_rigger) ? 'text-amber-300' : 'text-slate-200'">
            {{ eq.requiere_rigger || 'No especificado' }}
            <span v-if="eq.rigger_obs" class="text-[10px] font-normal text-slate-400">— {{ eq.rigger_obs }}</span>
          </span>
        </div>
      </div>

      <!-- Bloque 2: Parámetros de Carga, Dimensiones & Maniobra -->
      <div class="bg-[#0a0f1e] border border-white/10 rounded-lg p-2.5 space-y-2">
        <span class="text-[10px] font-black uppercase tracking-wider text-blue-400 block">Parámetros Técnicos de Carga & Izaje</span>
        <div class="grid gap-2 text-xs" :class="compacto ? 'grid-cols-2' : 'grid-cols-2 md:grid-cols-4'">
          <div>
            <span class="text-[9px] text-slate-400 block">Tipo de Carga</span>
            <strong class="text-white">{{ iz.tipo_carga || '-' }}</strong>
          </div>
          <div>
            <span class="text-[9px] text-slate-400 block">Peso Carga</span>
            <strong class="text-amber-300">{{ iz.peso_carga || '-' }}</strong>
          </div>
          <div>
            <span class="text-[9px] text-slate-400 block">Dimensiones (L×A×H) / Vol.</span>
            <strong class="text-slate-200">{{ dimensionesTexto }}</strong>
          </div>
          <div>
            <span class="text-[9px] text-slate-400 block">Radios / Altura</span>
            <strong class="text-slate-200">{{ radiosYAlturaTexto }}</strong>
          </div>
          <div v-if="iz.tipo_maniobra || iz.es_tandem">
            <span class="text-[9px] text-slate-400 block">Maniobra / Tándem</span>
            <strong class="text-slate-200">{{ iz.tipo_maniobra || '-' }} <span v-if="iz.es_tandem" class="text-amber-300">(Tándem: {{ iz.es_tandem }})</span></strong>
          </div>
          <div v-if="iz.tomas_izaje || iz.estado_tomas">
            <span class="text-[9px] text-slate-400 block">Tomas de Izaje</span>
            <strong class="text-slate-200">{{ iz.tomas_izaje || '-' }} <span v-if="iz.estado_tomas" class="text-slate-400">({{ iz.estado_tomas }})</span></strong>
          </div>
          <div v-if="iz.forma_tomar_carga">
            <span class="text-[9px] text-slate-400 block">Forma de Toma</span>
            <strong class="text-slate-200">{{ iz.forma_tomar_carga }}</strong>
          </div>
          <div v-if="iz.puntos_amarre">
            <span class="text-[9px] text-slate-400 block">Puntos de Amarre</span>
            <strong class="text-slate-200">{{ iz.puntos_amarre }}</strong>
          </div>
        </div>
      </div>

      <!-- Bloque 3: Condiciones de Terreno & Ruta -->
      <div v-if="condicionesBadges.length > 0" class="bg-[#0a0f1e] border border-white/10 rounded-lg p-2.5 space-y-1.5">
        <span class="text-[10px] font-black uppercase tracking-wider text-emerald-400 block">Condiciones de Suelo, Entorno & Ruta</span>
        <div class="flex flex-wrap gap-1.5">
          <span
            v-for="(b, idx) in condicionesBadges"
            :key="idx"
            class="text-[10px] px-2 py-0.5 rounded border font-semibold"
            :class="b.alerta ? 'bg-red-500/15 text-red-300 border-red-500/40' : 'bg-white/5 text-slate-300 border-white/10'"
          >
            {{ b.texto }}
          </span>
        </div>
      </div>

      <!-- Bloque 4: Matriz de Aparejos Levantada en Visita -->
      <div class="bg-[#0a0f1e] border border-white/10 rounded-lg p-2.5 space-y-1.5">
        <div class="flex items-center justify-between">
          <span class="text-[10px] font-black uppercase tracking-wider text-indigo-400">Aparejos e Implementos Solicitados en Visita</span>
          <span class="text-[10px] font-mono text-slate-400">{{ aparejosActivos.length }} ítem(s)</span>
        </div>
        <div v-if="aparejosActivos.length > 0" class="grid gap-1.5" :class="compacto ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'">
          <div
            v-for="ap in aparejosActivos"
            :key="ap.id"
            class="bg-indigo-500/10 border border-indigo-500/30 rounded px-2 py-1.5 text-[11px]"
          >
            <div class="font-bold text-indigo-200 truncate" :title="ap.label">{{ ap.label }}</div>
            <div class="text-white font-mono text-[10px] break-words">{{ ap.detalle || 'Requerido' }}</div>
          </div>
        </div>
        <div v-else class="text-[11px] text-slate-400 italic">
          No se especificaron aparejos adicionales en el levantamiento de la visita.
        </div>
      </div>

      <!-- Bloque 5: Recomendaciones y Observaciones -->
      <div v-if="matriz.observaciones_aparejos || matriz.recomendaciones_pactos" class="bg-amber-500/5 border border-amber-500/20 rounded-lg p-2.5 space-y-1 text-[11px]">
        <div v-if="matriz.observaciones_aparejos">
          <span class="font-bold text-amber-300 uppercase text-[10px]">Obs. Aparejos & Izaje:</span>
          <p class="text-slate-200 whitespace-pre-wrap mt-0.5">{{ matriz.observaciones_aparejos }}</p>
        </div>
        <div v-if="matriz.recomendaciones_pactos">
          <span class="font-bold text-emerald-300 uppercase text-[10px]">Recomendaciones & Pactos Cliente:</span>
          <p class="text-slate-200 whitespace-pre-wrap mt-0.5">{{ matriz.recomendaciones_pactos }}</p>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({
  matriz: { type: Object, default: null },
  visitaMeta: { type: Object, default: null },
  titulo: { type: String, default: 'Matriz Técnica de Maniobras & Aparejos (Visita a Terreno)' },
  compacto: { type: Boolean, default: false },
  mostrarBotonSincronizar: { type: Boolean, default: false },
  surveyUrl: { type: String, default: '' },
  pdfUrl: { type: String, default: '' }
})

defineEmits(['sincronizar'])

const metaVis = computed(() => props.visitaMeta || props.matriz?.meta || {})
const eq = computed(() => props.matriz?.equipo_y_dotacion || {})
const iz = computed(() => props.matriz?.izaje_y_carga || {})
const ter = computed(() => props.matriz?.terreno_y_entorno || {})
const rut = computed(() => props.matriz?.ruta_y_accesos || {})

const isSi = (v) => String(v || '').trim().toUpperCase() === 'SI'

const puedeVerWeb = computed(() => {
  const est = String(metaVis.value?.estado_srv || '')
  return ['En Ejecución', 'En Proceso', 'VERIFICACION', 'APROBADO'].includes(est) || props.matriz?.tiene_datos_maniobra
})

const puedeVerPdf = computed(() => {
  const est = String(metaVis.value?.estado_srv || '')
  return ['VERIFICACION', 'APROBADO'].includes(est) || Boolean(metaVis.value?.id_doc)
})

const estadoBadgeClass = computed(() => {
  const est = String(metaVis.value?.estado_srv || '').toUpperCase()
  if (est === 'APROBADO' || est === 'VERIFICACION') return 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
  if (est === 'EN PROCESO' || est === 'EN EJECUCION' || est === 'EN EJECUCIÓN') return 'bg-blue-500/20 text-blue-300 border-blue-500/30'
  return 'bg-amber-500/20 text-amber-300 border-amber-500/30'
})

const dimensionesTexto = computed(() => {
  const d = iz.value.dimensiones || {}
  if (d.largo || d.ancho || d.alto) {
    return `${d.largo || '?'}×${d.ancho || '?'}×${d.alto || '?'} m`
  }
  return iz.value.volumen_carga || '-'
})

const radiosYAlturaTexto = computed(() => {
  const rMin = iz.value.radio_min
  const rMax = iz.value.radio_max
  const alt = iz.value.altura_trabajo
  const rStr = (rMin || rMax) ? `${rMin || '-'}..${rMax || '-'} m` : '-'
  const aStr = alt ? `${alt} m` : '-'
  return `R: ${rStr} | Alt: ${aStr}`
})

const aparejosActivos = computed(() => {
  const list = props.matriz?.aparejos || []
  return list.filter((a) => a && (a.requerido || (a.detalle && String(a.detalle).trim() !== '')))
})

const condicionesBadges = computed(() => {
  const list = []
  if (ter.value.tipo_suelo) list.push({ texto: `Suelo: ${ter.value.tipo_suelo}${ter.value.otro_tipo_suelo ? ' (' + ter.value.otro_tipo_suelo + ')' : ''}`, alerta: false })
  if (ter.value.espacio_suficiente) list.push({ texto: `Espacio OK: ${ter.value.espacio_suficiente}`, alerta: String(ter.value.espacio_suficiente).toUpperCase() === 'NO' })
  if (ter.value.tendido_electrico_radio) list.push({ texto: `Tendido Eléctrico: ${ter.value.tendido_electrico_radio}`, alerta: isSi(ter.value.tendido_electrico_radio) })
  if (ter.value.tuberias_subterraneas) list.push({ texto: `Tuberías Subt.: ${ter.value.tuberias_subterraneas}`, alerta: isSi(ter.value.tuberias_subterraneas) })
  if (ter.value.bases_estabilizadoras_ok) list.push({ texto: `Bases Estándar: ${ter.value.bases_estabilizadoras_ok}`, alerta: String(ter.value.bases_estabilizadoras_ok).toUpperCase() === 'NO' })
  if (ter.value.clima_condicionante) list.push({ texto: `Clima Condicionante: ${ter.value.clima_condicionante}`, alerta: isSi(ter.value.clima_condicionante) })
  if (rut.value.desde || rut.value.hasta) list.push({ texto: `Ruta: ${rut.value.desde || '-'} → ${rut.value.hasta || '-'}`, alerta: false })
  if (isSi(rut.value.puentes_madera)) list.push({ texto: `Puentes Madera: SÍ (${rut.value.cant_puentes || '?'})`, alerta: true })
  if (isSi(rut.value.cables_bajos)) list.push({ texto: 'Cables Bajos en Ruta: SÍ', alerta: true })
  if (isSi(rut.value.requiere_mejoramiento)) list.push({ texto: 'Requiere Mejoramiento Acceso', alerta: true })
  if (isSi(rut.value.zona_roja)) list.push({ texto: 'Zona Roja: SÍ', alerta: true })
  return list
})
</script>
