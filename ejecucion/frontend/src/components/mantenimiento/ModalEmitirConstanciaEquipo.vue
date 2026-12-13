<template>
  <div
    v-if="show"
    class="fixed inset-0 z-[70] bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4"
    @click.self="$emit('close')"
  >
    <div class="bg-slate-900 border border-cyan-500/40 rounded-2xl w-full max-w-3xl p-6 space-y-4 shadow-2xl max-h-[92vh] overflow-y-auto text-xs">
      <!-- HEADER -->
      <div class="flex items-center justify-between border-b border-slate-800 pb-3">
        <div>
          <h3 class="text-sm font-black uppercase text-white tracking-wide">
            Emisión de Constancia Oficial — Taller GSP
          </h3>
          <p class="text-[11px] text-cyan-400 font-mono mt-0.5">
            {{ preview?.equipo?.patente || '...' }} — {{ preview?.equipo?.marca || '' }} {{ preview?.equipo?.modelo || '' }}
          </p>
        </div>
        <button @click="$emit('close')" class="text-slate-400 hover:text-white text-base px-2 py-1">✕</button>
      </div>

      <!-- LOADING -->
      <div v-if="cargando" class="py-10 text-center text-slate-400 font-mono">
        Cargando ficha técnica, medidores y correlativo desde PostgreSQL...
      </div>

      <!-- BLOQUEO SEGURIDAD OPERACIONAL -->
      <div v-else-if="preview?.bloqueado_emision" class="p-4 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-300 font-bold space-y-1">
        <div>Emisión bloqueada por seguridad operacional</div>
        <div class="text-xs font-normal text-rose-200">{{ preview.motivo_bloqueo }}</div>
      </div>

      <!-- FORMULARIO PRINCIPAL -->
      <div v-else class="space-y-4">
        <!-- SELECTOR DE MODALIDAD -->
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            @click="seleccionarTipo('OPERATIVIDAD')"
            :class="[
              'p-3 rounded-xl border text-left transition-all',
              form.tipo_certificado === 'OPERATIVIDAD'
                ? 'bg-cyan-500/15 border-cyan-400 text-white shadow-lg shadow-cyan-500/10'
                : 'bg-slate-950/70 border-slate-800 text-slate-400 hover:border-slate-700'
            ]"
          >
            <div class="font-black uppercase text-xs flex items-center justify-between">
              <span>Constancia de Operatividad</span>
              <span v-if="form.tipo_certificado === 'OPERATIVIDAD'" class="text-[10px] px-2 py-0.5 rounded bg-cyan-500 text-slate-950">Activo</span>
            </div>
            <div class="text-[11px] text-slate-400 mt-1">
              Acredita condiciones operativas, capacidad mecánica y operacional del equipo.
            </div>
          </button>

          <button
            type="button"
            @click="seleccionarTipo('MANTENIMIENTO')"
            :class="[
              'p-3 rounded-xl border text-left transition-all',
              form.tipo_certificado === 'MANTENIMIENTO'
                ? 'bg-amber-500/15 border-amber-400 text-white shadow-lg shadow-amber-500/10'
                : 'bg-slate-950/70 border-slate-800 text-slate-400 hover:border-slate-700'
            ]"
          >
            <div class="font-black uppercase text-xs flex items-center justify-between">
              <span>Constancia de Mantenimiento</span>
              <span v-if="form.tipo_certificado === 'MANTENIMIENTO'" class="text-[10px] px-2 py-0.5 rounded bg-amber-500 text-slate-950">NRO {{ form.nro_constancia }}</span>
            </div>
            <div class="text-[11px] text-slate-400 mt-1">
              Incluye NRO correlativo, cuadro Detalle Mantención (Hro/Km actual y próximo) y descargo legal.
            </div>
          </button>
        </div>

        <!-- RESUMEN DATOS DEL EQUIPO (6 FILAS EXACTAS DEL PDF) -->
        <div class="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 space-y-2.5">
          <div class="text-[10px] font-black uppercase text-slate-400 tracking-wider">Datos del Equipo (Tabla Oficial PDF)</div>
          <div class="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            <div>
              <label class="block text-[10px] text-slate-500 font-bold uppercase mb-1">Tipo</label>
              <input v-model="form.tipo_equipo_snapshot" type="text" class="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white" />
            </div>
            <div>
              <label class="block text-[10px] text-slate-500 font-bold uppercase mb-1">Patente</label>
              <input :value="preview?.equipo?.patente || '-'" disabled class="w-full bg-slate-900/50 border border-slate-800 rounded-lg px-2.5 py-1.5 text-cyan-300 font-mono font-bold" />
            </div>
            <div>
              <label class="block text-[10px] text-slate-500 font-bold uppercase mb-1">Marca / Modelo</label>
              <input :value="`${preview?.equipo?.marca || '-'} / ${preview?.equipo?.modelo || '-'}`" disabled class="w-full bg-slate-900/50 border border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-200" />
            </div>
            <div>
              <label class="block text-[10px] text-slate-500 font-bold uppercase mb-1">Nro de Serie</label>
              <input v-model="form.numero_serie_snapshot" type="text" class="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white font-mono" />
            </div>
            <div>
              <label class="block text-[10px] text-slate-500 font-bold uppercase mb-1">Código Interno</label>
              <input v-model="form.codigo_interno_snapshot" type="text" class="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white font-mono" />
            </div>
            <div>
              <label class="block text-[10px] text-slate-500 font-bold uppercase mb-1">OT Referencia</label>
              <input :value="otLabel" disabled class="w-full bg-slate-900/50 border border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-400 font-mono" />
            </div>
          </div>
        </div>

        <!-- DESTINATARIO Y FECHAS -->
        <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div class="md:col-span-2">
            <div class="flex items-center justify-between mb-1">
              <label class="text-slate-400 font-bold uppercase">Señores / Destinatario *</label>
              <button
                type="button"
                @click="form.cliente_destinatario = 'SAN PABLO CONTROL DE SERVICIO INTERNO'"
                class="text-[10px] text-cyan-400 hover:text-cyan-300 font-bold underline"
              >
                Uso Interno San Pablo
              </button>
            </div>
            <input
              v-model="form.cliente_destinatario"
              list="clientes-constancia-list"
              type="text"
              placeholder="SAN PABLO CONTROL DE SERVICIO INTERNO"
              class="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-white uppercase"
            />
            <datalist id="clientes-constancia-list">
              <option v-for="cli in (preview?.clientes_sugeridos || [])" :key="cli" :value="cli" />
            </datalist>
          </div>

          <div>
            <label class="block text-slate-400 font-bold uppercase mb-1">Fecha de Emisión *</label>
            <input v-model="form.fecha_emision" type="date" class="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-white font-mono" />
          </div>
          <div>
            <label class="block text-slate-400 font-bold uppercase mb-1">Fecha Vencimiento (Opcional)</label>
            <input v-model="form.fecha_vencimiento" type="date" class="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-white font-mono" />
            <p class="text-[10px] text-slate-500 mt-0.5">Dejar vacío para vigencia Permanente en Gestor Documental.</p>
          </div>

          <div class="md:col-span-2">
            <label class="block text-slate-400 font-bold uppercase mb-1">Faena / Proyecto (Opcional)</label>
            <input v-model="form.faena_proyecto" type="text" placeholder="Solo si desea mostrar línea de faena bajo PRESENTE" class="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-white" />
          </div>
        </div>

        <!-- BLOQUE DETALLE MANTENCIÓN (SOLO CONSTANCIA DE MANTENIMIENTO) -->
        <div v-if="form.tipo_certificado === 'MANTENIMIENTO'" class="p-4 rounded-xl bg-amber-500/5 border border-amber-500/30 space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="text-[11px] font-black uppercase text-amber-300">Detalle Mantención (Cuadro Oficial PDF)</span>
            <div class="flex flex-wrap gap-1">
              <button
                v-for="chip in ['Cada 250 horas', 'Cada 350 horas', 'Cada 500 horas', 'Cada 10.000 km']"
                :key="chip"
                type="button"
                @click="form.tipo_mante_texto = chip"
                class="px-2 py-0.5 rounded bg-slate-800 hover:bg-amber-500/20 text-amber-200 border border-slate-700 text-[10px] font-bold"
              >
                {{ chip }}
              </button>
            </div>
          </div>

          <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label class="block text-slate-400 font-bold uppercase mb-1">NRO Constancia *</label>
              <input v-model.number="form.nro_constancia" type="number" min="1" class="w-full bg-slate-950 border border-amber-500/40 rounded-xl p-2 text-amber-300 font-mono font-bold" />
            </div>
            <div>
              <label class="block text-slate-400 font-bold uppercase mb-1">Tipo Mante *</label>
              <input v-model="form.tipo_mante_texto" type="text" placeholder="Cada 350 horas" class="w-full bg-slate-950 border border-slate-800 rounded-xl p-2 text-white" />
            </div>
            <div>
              <label class="block text-slate-400 font-bold uppercase mb-1">Fecha Mante *</label>
              <input v-model="form.fecha_mantencion" type="date" class="w-full bg-slate-950 border border-slate-800 rounded-xl p-2 text-white font-mono" />
            </div>
            <div>
              <label class="block text-slate-400 font-bold uppercase mb-1">Lugar Mantención *</label>
              <input v-model="form.lugar_mantencion" type="text" placeholder="Temuco" class="w-full bg-slate-950 border border-slate-800 rounded-xl p-2 text-white" />
            </div>

            <div>
              <label class="block text-slate-400 font-bold uppercase mb-1">Hro Actual</label>
              <input v-model.number="form.horometro_grua" type="number" step="0.1" class="w-full bg-slate-950 border border-slate-800 rounded-xl p-2 text-white font-mono" />
            </div>
            <div>
              <label class="block text-slate-400 font-bold uppercase mb-1">Km Actual</label>
              <input v-model.number="form.odometro_km" type="number" step="1" class="w-full bg-slate-950 border border-slate-800 rounded-xl p-2 text-white font-mono" />
            </div>
            <div>
              <label class="block text-slate-400 font-bold uppercase mb-1">Hro Prox - Mantto</label>
              <input v-model.number="form.horometro_prox_mantto" type="number" step="0.1" class="w-full bg-slate-950 border border-slate-800 rounded-xl p-2 text-emerald-300 font-mono" />
            </div>
            <div>
              <label class="block text-slate-400 font-bold uppercase mb-1">Km Prox - Mantto</label>
              <input v-model.number="form.odometro_prox_km" type="number" step="1" class="w-full bg-slate-950 border border-slate-800 rounded-xl p-2 text-emerald-300 font-mono" />
            </div>
          </div>
        </div>

        <!-- OBSERVACIONES OPCIONALES -->
        <div>
          <button
            type="button"
            @click="mostrarObs = !mostrarObs"
            class="text-[11px] font-bold text-slate-400 hover:text-white underline"
          >
            {{ mostrarObs ? 'Ocultar observaciones técnicas adicionales' : '+ Agregar observaciones técnicas adicionales (opcional)' }}
          </button>
          <textarea
            v-if="mostrarObs || form.observaciones_tecnicas"
            v-model="form.observaciones_tecnicas"
            rows="2"
            placeholder="Dejar vacío para conservar exactamente los párrafos estándar del formato oficial"
            class="mt-2 w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-white"
          ></textarea>
        </div>

        <!-- FIRMANTE Y RÚBRICA LG-STORAGE -->
        <div class="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="text-[10px] font-black uppercase text-slate-400 tracking-wider">Firmante & Rúbrica Digital (LG-Storage)</span>
            <button
              type="button"
              @click="guardarConfigFirmante"
              :disabled="guardandoConfig"
              class="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-slate-700 text-[10px] font-bold uppercase disabled:opacity-50"
            >
              {{ guardandoConfig ? 'Guardando...' : 'Guardar Firmante por Defecto' }}
            </button>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            <div>
              <label class="block text-[10px] text-slate-500 font-bold uppercase mb-1">Nombre Firmante</label>
              <input v-model="form.nombre_firmante" type="text" class="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white" />
            </div>
            <div>
              <label class="block text-[10px] text-slate-500 font-bold uppercase mb-1">Cargo Firmante</label>
              <input v-model="form.cargo_firmante" type="text" @input="cargoEditadoManual = true" class="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white" />
            </div>
            <div>
              <label class="block text-[10px] text-slate-500 font-bold uppercase mb-1">Rúbrica PNG/JPG (Opcional)</label>
              <div class="flex items-center gap-2">
                <label class="cursor-pointer px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-[10px] font-bold uppercase whitespace-nowrap">
                  {{ subiendoFirma ? 'Subiendo...' : (form.id_doc_firma ? 'Cambiar Rúbrica' : 'Subir Rúbrica') }}
                  <input type="file" accept="image/png,image/jpeg" class="hidden" @change="subirRubricaFirma" />
                </label>
                <img
                  v-if="form.id_doc_firma"
                  :src="getStorageUrl(form.id_doc_firma)"
                  alt="Rúbrica"
                  class="h-8 max-w-[90px] bg-white rounded px-1 object-contain border border-slate-700"
                />
                <button
                  v-if="form.id_doc_firma"
                  type="button"
                  @click="form.id_doc_firma = null"
                  class="text-[10px] text-rose-400 hover:text-rose-300 font-bold"
                  title="Quitar rúbrica en esta constancia"
                >
                  Quitar
                </button>
              </div>
            </div>
          </div>
        </div>

        <!-- FEEDBACK ERROR -->
        <div v-if="errorMsg" class="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-300 font-bold flex flex-wrap items-center justify-between gap-2">
          <span>{{ errorMsg }}</span>
          <button
            v-if="requiereReautenticacion"
            type="button"
            @click="renovarSesionAhora"
            class="px-3 py-1 rounded-lg bg-rose-500 hover:bg-rose-400 text-slate-950 font-black text-[10px] uppercase shrink-0"
          >
            Renovar Sesión
          </button>
        </div>

        <!-- BOTONES DE ACCIÓN -->
        <div class="flex justify-end gap-2 pt-2 border-t border-slate-800">
          <button type="button" @click="$emit('close')" class="px-4 py-2 text-xs font-bold text-slate-400 hover:text-white">
            Cerrar
          </button>
          <button
            type="button"
            @click="emitirConstancia"
            :disabled="emitiendo || !puedeEmitir"
            class="px-5 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-black text-xs uppercase disabled:opacity-50"
          >
            {{ emitiendo ? 'Compilando PDF Oficial...' : 'Emitir PDF Oficial' }}
          </button>
        </div>

        <!-- HISTORIAL DE CONSTANCIAS DEL EQUIPO -->
        <div v-if="historial.length > 0" class="pt-3 border-t border-slate-800 space-y-2">
          <div class="text-[10px] font-black uppercase text-slate-400 tracking-wider">Constancias Emitidas de este Equipo</div>
          <div class="max-h-40 overflow-y-auto space-y-1.5 pr-1">
            <div
              v-for="c in historial"
              :key="c.id_certificado_op"
              class="p-2.5 rounded-xl bg-slate-950/80 border border-slate-800 flex items-center justify-between gap-2"
            >
              <div class="min-w-0">
                <div class="font-bold text-white flex items-center gap-2 flex-wrap">
                  <span
                    :class="[
                      'px-1.5 py-0.5 rounded text-[9px] font-mono uppercase',
                      c.tipo_certificado === 'MANTENIMIENTO' ? 'bg-amber-500/20 text-amber-300' : 'bg-cyan-500/20 text-cyan-300'
                    ]"
                  >
                    {{ c.tipo_certificado === 'MANTENIMIENTO' ? `MANTENIMIENTO NRO ${c.nro_constancia || c.id_certificado_op}` : 'OPERATIVIDAD' }}
                  </span>
                  <span class="font-mono text-slate-300">{{ c.folio_certificado }}</span>
                </div>
                <div class="text-[10px] text-slate-400 truncate mt-0.5">
                  {{ formatDate(c.fecha_emision) }} · {{ c.cliente_destinatario || 'Uso Interno' }} · {{ c.nombre_firmante }}
                </div>
              </div>
              <button
                type="button"
                @click="abrirPdfConstancia(c)"
                class="px-3 py-1.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/30 text-cyan-300 border border-cyan-500/30 font-bold uppercase text-[10px] shrink-0"
              >
                Abrir PDF
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import apiAxios from '../../services/api'
import { getStorageUrl } from '../../utils/storage'
import { getAuthToken, clearAuthSession } from '../../utils/authSession'

const props = defineProps({
  show: { type: Boolean, default: false },
  idEquipo: { type: [Number, String], default: null },
  tipoInicial: { type: String, default: 'OPERATIVIDAD' },
  otReferencia: { type: Object, default: null }
})

const emit = defineEmits(['close', 'emitido'])

const cargando = ref(false)
const emitiendo = ref(false)
const subiendoFirma = ref(false)
const guardandoConfig = ref(false)
const mostrarObs = ref(false)
const cargoEditadoManual = ref(false)
const errorMsg = ref('')
const requiereReautenticacion = ref(false)
const preview = ref(null)
const historial = ref([])

const renovarSesionAhora = () => {
  clearAuthSession()
  window.dispatchEvent(new Event('auth-change'))
  const base = String(import.meta.env.BASE_URL || '/').replace(/\/+$/, '')
  const redirect = encodeURIComponent(window.location.pathname + window.location.search)
  window.location.assign(`${base}/login?expired=1&redirect=${redirect}`)
}

const form = ref({
  tipo_certificado: 'OPERATIVIDAD',
  nro_constancia: null,
  id_ot_referencia: null,
  fecha_emision: new Date().toISOString().slice(0, 10),
  fecha_vencimiento: '',
  cliente_destinatario: 'SAN PABLO CONTROL DE SERVICIO INTERNO',
  faena_proyecto: '',
  tipo_equipo_snapshot: 'Grua',
  numero_serie_snapshot: '0000',
  codigo_interno_snapshot: '',
  horometro_grua: 0,
  horometro_chasis: 0,
  odometro_km: 0,
  tipo_mante_texto: 'Cada 250 horas',
  fecha_mantencion: new Date().toISOString().slice(0, 10),
  horometro_prox_mantto: 0,
  odometro_prox_km: 0,
  lugar_mantencion: 'Temuco',
  observaciones_tecnicas: '',
  nombre_firmante: 'Alan Sarpi',
  cargo_firmante: 'Jefe de Mantenimiento',
  id_doc_firma: null
})

const otLabel = computed(() => {
  if (props.otReferencia?.numero_ot) return props.otReferencia.numero_ot
  if (preview.value?.ultima_ot_cerrada?.numero_ot) return preview.value.ultima_ot_cerrada.numero_ot
  return 'Sin OT vinculada'
})

const puedeEmitir = computed(() => {
  if (preview.value?.bloqueado_emision) return false
  if (!String(form.value.cliente_destinatario || '').trim()) return false
  if (form.value.tipo_certificado === 'MANTENIMIENTO') {
    return String(form.value.tipo_mante_texto || '').trim().length >= 3 && Boolean(form.value.fecha_mantencion)
  }
  return true
})

const seleccionarTipo = (tipo) => {
  form.value.tipo_certificado = tipo
  if (!cargoEditadoManual.value && preview.value?.firmante_config) {
    form.value.cargo_firmante = tipo === 'MANTENIMIENTO'
      ? preview.value.firmante_config.cargo_mantenimiento
      : preview.value.firmante_config.cargo_operatividad
  }
}

const formatDate = (val) => {
  if (!val) return '-'
  return String(val).slice(0, 10)
}

const abrirPdfConstancia = (c) => {
  if (c?.id_doc_pdf) {
    window.open(getStorageUrl(c.id_doc_pdf), '_blank')
    return
  }
  const baseUrl = String(apiAxios.defaults.baseURL || '/api').replace(/\/+$/, '')
  window.open(`${baseUrl}/mantenimiento/certificados-operabilidad/${c.id_certificado_op}/pdf`, '_blank')
}

const cargarDatos = async () => {
  if (!props.idEquipo) return
  cargando.value = true
  errorMsg.value = ''
  requiereReautenticacion.value = false
  cargoEditadoManual.value = false
  mostrarObs.value = false
  if (!getAuthToken()) {
    requiereReautenticacion.value = true
    errorMsg.value = 'No hay una sesión JWT activa para este ambiente. Inicia sesión nuevamente para emitir constancias.'
  }
  try {
    const [prevRes, histRes] = await Promise.all([
      apiAxios.get(`/mantenimiento/equipo/${props.idEquipo}/certificado-preview`),
      apiAxios.get(`/mantenimiento/equipo/${props.idEquipo}/certificados-operabilidad`).catch(() => ({ data: { data: [] } }))
    ])
    preview.value = prevRes.data?.data || null
    historial.value = Array.isArray(histRes.data?.data) ? histRes.data.data : []

    const eq = preview.value?.equipo || {}
    const sug = preview.value?.sugerencia_mantenimiento || {}
    const fCfg = preview.value?.firmante_config || {}
    const tipoIni = props.tipoInicial === 'MANTENIMIENTO' ? 'MANTENIMIENTO' : 'OPERATIVIDAD'

    const otRef = props.otReferencia || preview.value?.ultima_ot_cerrada || null
    const fechaMnt = otRef?.fecha_cierre_real
      ? String(otRef.fecha_cierre_real).slice(0, 10)
      : (sug.fecha_mantencion || new Date().toISOString().slice(0, 10))

    form.value = {
      tipo_certificado: tipoIni,
      nro_constancia: sug.siguiente_nro_constancia || 1367,
      id_ot_referencia: otRef?.id_ot || null,
      fecha_emision: new Date().toISOString().slice(0, 10),
      fecha_vencimiento: '',
      cliente_destinatario: fCfg.destinatario_default || 'SAN PABLO CONTROL DE SERVICIO INTERNO',
      faena_proyecto: '',
      tipo_equipo_snapshot: eq.tipo_equipo_resuelto || eq.tipo_equipo || 'Grua',
      numero_serie_snapshot: eq.numero_serie || '0000',
      codigo_interno_snapshot: eq.codigo_interno || eq.patente || '-',
      horometro_grua: Number(otRef?.horometro_cierre || eq.horometro_actual || 0),
      horometro_chasis: Number(eq.horometro_chasis_actual || 0),
      odometro_km: Number(otRef?.odometro_cierre || eq.odometro_actual || 0),
      tipo_mante_texto: sug.tipo_mante_texto || 'Cada 250 horas',
      fecha_mantencion: fechaMnt,
      horometro_prox_mantto: Number(sug.horometro_prox_mantto || 0),
      odometro_prox_km: Number(sug.odometro_prox_km || 0),
      lugar_mantencion: sug.lugar_mantencion || 'Temuco',
      observaciones_tecnicas: '',
      nombre_firmante: fCfg.firmante_nombre || 'Alan Sarpi',
      cargo_firmante: tipoIni === 'MANTENIMIENTO'
        ? (fCfg.cargo_mantenimiento || 'Jefe Departamento de Mantención')
        : (fCfg.cargo_operatividad || 'Jefe de Mantenimiento'),
      id_doc_firma: fCfg.id_doc_firma || null
    }
  } catch (err) {
    errorMsg.value = err.response?.data?.error || 'Error cargando datos del equipo.'
  } finally {
    cargando.value = false
  }
}

const subirRubricaFirma = async (e) => {
  const file = e.target.files?.[0]
  if (!file) return
  subiendoFirma.value = true
  errorMsg.value = ''
  try {
    const fd = new FormData()
    fd.append('archivo', file)
    fd.append('tenant_code', 'GSP')
    fd.append('modulo', 'certificados')
    fd.append('tipo_doc', 'FIRMA_JEFE_MANTENCION')
    const { data } = await apiAxios.post('/v1/storage/upload', fd, {
      headers: { 'Content-Type': 'multipart/form-data' }
    })
    const idDoc = data?.data?.id_doc
    if (idDoc) {
      form.value.id_doc_firma = Number(idDoc)
    }
  } catch (err) {
    errorMsg.value = err.response?.data?.error || 'Error subiendo rúbrica a LG-Storage.'
  } finally {
    subiendoFirma.value = false
    e.target.value = ''
  }
}

const guardarConfigFirmante = async () => {
  guardandoConfig.value = true
  errorMsg.value = ''
  try {
    const payload = {
      nombre_firmante: form.value.nombre_firmante,
      cargo_operatividad: form.value.tipo_certificado === 'OPERATIVIDAD'
        ? form.value.cargo_firmante
        : (preview.value?.firmante_config?.cargo_operatividad || 'Jefe de Mantenimiento'),
      cargo_mantenimiento: form.value.tipo_certificado === 'MANTENIMIENTO'
        ? form.value.cargo_firmante
        : (preview.value?.firmante_config?.cargo_mantenimiento || 'Jefe Departamento de Mantención'),
      id_doc_firma: form.value.id_doc_firma || null
    }
    const { data } = await apiAxios.put('/mantenimiento/certificados-config/firmante', payload)
    if (preview.value && data?.data) {
      preview.value.firmante_config = data.data
    }
  } catch (err) {
    if (err.response?.status === 401) {
      requiereReautenticacion.value = true
    }
    errorMsg.value = err.response?.data?.error || 'No se pudo guardar la configuración del firmante.'
  } finally {
    guardandoConfig.value = false
  }
}

const emitirConstancia = async () => {
  emitiendo.value = true
  errorMsg.value = ''
  try {
    const res = await apiAxios.post(`/mantenimiento/equipo/${props.idEquipo}/certificados-operabilidad`, {
      ...form.value,
      fecha_vencimiento: form.value.fecha_vencimiento || null
    })
    const cert = res.data?.data
    if (cert) {
      historial.value = [cert, ...historial.value]
      abrirPdfConstancia(cert)
      emit('emitido', cert)
      emit('close')
    }
  } catch (err) {
    if (err.response?.status === 401) {
      requiereReautenticacion.value = true
    }
    errorMsg.value = err.response?.data?.error || 'Error al emitir la constancia oficial.'
  } finally {
    emitiendo.value = false
  }
}

watch(
  () => [props.show, props.idEquipo],
  ([visible, eqId]) => {
    if (visible && eqId) {
      cargarDatos()
    }
  }
)
</script>
