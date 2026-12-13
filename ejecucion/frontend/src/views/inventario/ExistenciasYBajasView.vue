<template>
  <div class="min-h-screen bg-[#0B0F19] text-slate-100 p-6 md:p-8 font-sans selection:bg-amber-500/30 selection:text-amber-300">
    <!-- ENCABEZADO CANÓNICO WMS -->
    <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-6 border-b border-slate-800/80 pb-5">
      <div>
        <div class="flex items-center gap-3">
          <div class="p-3 bg-amber-500/10 text-amber-500 rounded-2xl border border-amber-500/30 shadow-lg shadow-amber-500/5">
            <Boxes class="w-6 h-6" />
          </div>
          <div>
            <div class="flex items-center gap-2">
              <h1 class="text-2xl font-black tracking-tight text-white uppercase font-mono">Existencias Físicas & Bajas WMS</h1>
              <span class="text-xs bg-amber-500/10 text-amber-400 font-bold px-2.5 py-0.5 rounded border border-amber-500/20">
                Resuelve: C3 · Multi-ubicación & Estados de Stock
              </span>
            </div>
            <p class="text-slate-400 text-xs mt-0.5">
              Auditoría granular de existencias físicas por celda/rack, segregación por estado y gestión de bajas
            </p>
          </div>
        </div>
      </div>

      <button
        @click="showBajaModal = true"
        class="bg-rose-600 hover:bg-rose-500 text-white font-black px-4 py-2.5 rounded-xl text-xs uppercase tracking-wider shadow-lg shadow-rose-600/20 flex items-center gap-2 transition-all self-start lg:self-auto"
      >
        <Trash2 class="w-4 h-4" /> + Dar de Baja Físico
      </button>
    </div>

    <!-- PESTAÑAS: EXISTENCIAS POR ESTADO vs HISTORIAL DE BAJAS -->
    <div class="flex gap-2 mb-6 border-b border-slate-800/80 pb-3">
      <button
        @click="activeTab = 'existencias'"
        :class="[
          'px-4 py-2 font-black text-xs rounded-xl uppercase tracking-wider transition-all',
          activeTab === 'existencias' ? 'bg-amber-500 text-slate-950 shadow-lg shadow-amber-500/20' : 'bg-slate-900/60 text-slate-400 hover:text-white border border-slate-800'
        ]"
      >
        Existencias Físicas por Ubicación ({{ filteredExistencias.length }})
      </button>
      <button
        @click="activeTab = 'bajas'"
        :class="[
          'px-4 py-2 font-black text-xs rounded-xl uppercase tracking-wider transition-all',
          activeTab === 'bajas' ? 'bg-amber-500 text-slate-950 shadow-lg shadow-amber-500/20' : 'bg-slate-900/60 text-slate-400 hover:text-white border border-slate-800'
        ]"
      >
        Bitácora de Bajas & Desincorporaciones
      </button>
    </div>

    <!-- ===================================================================== -->
    <!-- PESTAÑA 1: EXISTENCIAS FÍSICAS CANÓNICAS                              -->
    <!-- ===================================================================== -->
    <div v-if="activeTab === 'existencias'" class="space-y-4">
      <!-- Filtros rápidos por estado contable/operativo -->
      <div class="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 shadow-xl flex flex-wrap items-center justify-between gap-4">
        <div class="flex flex-wrap items-center gap-2 text-xs">
          <button
            v-for="st in stockFilters"
            :key="st.key"
            @click="selectedState = st.key"
            :class="[
              'px-3.5 py-1.5 rounded-xl font-bold transition-all uppercase tracking-wider',
              selectedState === st.key ? 'bg-amber-500 text-slate-950 shadow' : 'bg-slate-950 text-slate-400 hover:text-white border border-slate-800'
            ]"
          >
            {{ st.label }}
          </button>
        </div>

        <div class="flex items-center gap-3">
          <input
            v-model="searchQuery"
            type="text"
            placeholder="Buscar por SKU, repuesto o rack..."
            class="bg-slate-950 border border-slate-800 rounded-xl px-4 py-2 text-xs text-white placeholder-slate-500 outline-none focus:border-amber-500 font-mono w-64"
          />
          <div class="text-xs text-slate-400 font-mono shrink-0">
            Valorizado Total: <strong class="text-emerald-400 font-bold">${{ totalValorizado.toLocaleString('es-CL') }}</strong>
          </div>
        </div>
      </div>

      <!-- Tabla de Existencias Granulares -->
      <div class="bg-slate-900/80 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
        <div class="overflow-x-auto">
          <table class="w-full text-left border-collapse text-xs">
            <thead>
              <tr class="bg-slate-950 text-slate-400 border-b border-slate-800 font-mono font-bold uppercase">
                <th class="p-3">Producto / Repuesto</th>
                <th class="p-3">Ubicación Rack</th>
                <th class="p-3">Lote / Serie</th>
                <th class="p-3">Estado Físico</th>
                <th class="p-3">Stock Físico</th>
                <th class="p-3">Reservado</th>
                <th class="p-3">En Tránsito</th>
                <th class="p-3">Disponible</th>
                <th class="p-3 text-right">Valor PMP</th>
                <th class="p-3 text-right">Acción</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-800/60 font-mono">
              <tr v-for="e in paginatedExistencias" :key="e.id" class="hover:bg-slate-800/30 transition-colors">
                <td class="p-3 font-sans">
                  <div class="font-bold text-white">{{ e.producto_nombre }}</div>
                  <div class="text-[11px] text-amber-400/90 font-mono">{{ e.sku }} · {{ e.codigo_legado || '—' }}</div>
                </td>
                <td class="p-3 font-bold" :class="e.ubicacion_codigo === 'SIN-UBICAR' ? 'text-rose-400' : 'text-slate-200'">
                  📍 {{ e.ubicacion_codigo }}
                </td>
                <td class="p-3 text-[11px]">
                  <span v-if="e.numero_lote" class="px-2 py-0.5 rounded bg-blue-500/10 text-blue-400 border border-blue-500/20 font-bold">
                    Lote {{ e.numero_lote }}
                  </span>
                  <span v-else-if="e.numero_serie" class="px-2 py-0.5 rounded bg-violet-500/10 text-violet-400 border border-violet-500/20 font-bold">
                    SN {{ e.numero_serie }}
                  </span>
                  <span v-else class="text-slate-500">—</span>
                </td>
                <td class="p-3">
                  <span
                    :class="[
                      'px-2 py-0.5 rounded text-[10px] font-black uppercase border',
                      e.estado_stock === 'LIBRE' ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' :
                      e.estado_stock === 'CALIDAD_CUARENTENA' ? 'bg-amber-500/10 text-amber-400 border-amber-500/20' :
                      e.estado_stock === 'EN_REPARACION' ? 'bg-violet-500/10 text-violet-400 border-violet-500/20' :
                      'bg-slate-800 text-slate-300'
                    ]"
                  >
                    {{ e.estado_stock || 'LIBRE' }}
                  </span>
                </td>
                <td class="p-3 text-white font-bold">{{ e.cantidad_fisica }} {{ e.uom || 'UN' }}</td>
                <td class="p-3 text-slate-400">{{ e.cantidad_reservada || 0 }} {{ e.uom || 'UN' }}</td>
                <td class="p-3 text-slate-400">0</td>
                <td class="p-3 text-emerald-400 font-black">{{ e.cantidad_disponible || e.cantidad_fisica }} {{ e.uom || 'UN' }}</td>
                <td class="p-3 text-right text-emerald-400 font-bold">
                  ${{ Math.round(Number(e.valorizacion_total || (Number(e.pmp || 0) * Number(e.cantidad_fisica || 0)))).toLocaleString('es-CL') }}
                </td>
                <td class="p-3 text-right">
                  <button
                    v-if="(e.estado_stock || 'LIBRE') === 'LIBRE' && Number(e.cantidad_fisica) > 0"
                    @click="abrirModalBajaDesdeFila(e)"
                    class="px-2.5 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/30 text-rose-300 border border-rose-500/30 text-[10px] font-bold uppercase whitespace-nowrap"
                  >
                    Rebajar Stock
                  </button>
                  <span v-else class="text-slate-600 text-[10px]">—</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div class="p-3 bg-slate-950/60 border-t border-slate-800 text-[11px] text-slate-400 font-sans flex flex-wrap items-center justify-between gap-2">
          <span>💡 <strong>Regla WMS:</strong> Una fila = Producto × Ubicación × (Lote/Serie si aplica).</span>
          <div class="flex items-center gap-2 font-mono">
            <span>Mostrando {{ filteredExistencias.length ? ((paginaExistencias - 1) * pageSizeExistencias + 1) : 0 }}-{{ Math.min(paginaExistencias * pageSizeExistencias, filteredExistencias.length) }} de {{ filteredExistencias.length }}</span>
            <button @click="paginaExistencias = Math.max(1, paginaExistencias - 1)" :disabled="paginaExistencias <= 1" class="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-white">Anterior</button>
            <button @click="paginaExistencias = Math.min(totalPaginasExistencias, paginaExistencias + 1)" :disabled="paginaExistencias >= totalPaginasExistencias" class="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-white">Siguiente</button>
          </div>
        </div>
      </div>
    </div>

    <!-- ===================================================================== -->
    <!-- PESTAÑA 2: BITÁCORA DE BAJAS & DESINCORPORACIONES                     -->
    <!-- ===================================================================== -->
    <div v-if="activeTab === 'bajas'" class="bg-slate-900/80 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
      <div class="p-4 border-b border-slate-800 bg-slate-950/60 flex flex-wrap justify-between items-center gap-3">
        <div>
          <h2 class="text-xs font-bold text-white uppercase font-mono tracking-wider">Bitácora Oficial de Bajas y Mermas</h2>
          <p class="text-[11px] text-slate-400">Desincorporación física de repuestos por daño irreparable, obsolescencia o scrap</p>
        </div>
        <div class="flex flex-wrap items-center gap-2 text-xs">
          <input v-model="searchBajas" type="text" placeholder="Buscar SKU, producto, quién o motivo..." class="bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-white w-56 font-mono" />
          <input v-model="fechaDesdeBajas" type="date" class="bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-1.5 text-white font-mono" />
          <input v-model="fechaHastaBajas" type="date" class="bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-1.5 text-white font-mono" />
          <span class="font-mono text-rose-400 font-bold ml-1">{{ filteredBajasLog.length }} actas</span>
        </div>
      </div>

      <div class="overflow-x-auto">
        <table class="w-full text-left border-collapse text-xs">
            <thead>
              <tr class="bg-slate-950 text-slate-400 border-b border-slate-800 font-mono font-bold uppercase">
                <th class="p-3"># Acta</th>
                <th class="p-3">Fecha y Hora</th>
                <th class="p-3">Repuesto / Insumo</th>
                <th class="p-3">Ubicación Origen</th>
                <th class="p-3">Cantidad Rebajada</th>
                <th class="p-3">Motivo</th>
                <th class="p-3">Ejecutado Por (Quién)</th>
                <th class="p-3">Detalle / Justificación</th>
                <th class="p-3 text-right">Impacto PMP</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-800/60 font-mono">
              <tr v-for="b in filteredBajasLog" :key="b.id" class="hover:bg-slate-800/30 transition-colors">
                <td class="p-3 font-bold text-amber-400">#{{ b.documento_folio || b.id }}</td>
                <td class="p-3 text-slate-400 text-[11px]">{{ formatDateCL(b.fecha_movimiento) }}</td>
                <td class="p-3 font-sans">
                  <div class="font-bold text-white">{{ b.producto_nombre }}</div>
                  <div class="text-[11px] text-slate-400 font-mono">{{ b.sku }}</div>
                </td>
                <td class="p-3 font-bold text-amber-300">📍 {{ b.ubicacion_codigo }}</td>
                <td class="p-3 text-rose-400 font-black font-mono">−{{ b.cantidad_rebajada }} {{ b.uom || 'UN' }}</td>
                <td class="p-3">
                  <span class="px-2 py-0.5 rounded bg-rose-500/10 text-rose-400 border border-rose-500/20 text-[10px] font-bold">
                    {{ formatMotivoBaja(b.motivo_baja) }}
                  </span>
                </td>
                <td class="p-3 text-slate-200 text-[11px] font-sans font-bold">{{ b.usuario_nombre }}</td>
                <td class="p-3 text-slate-400 text-[11px] font-sans max-w-xs truncate" :title="b.observaciones">{{ b.observaciones || '—' }}</td>
                <td class="p-3 text-right text-rose-400 font-bold font-mono">
                  −${{ Number(b.valor_total || 0).toLocaleString('es-CL') }}
                </td>
              </tr>
              <tr v-if="!filteredBajasLog.length">
                <td colspan="9" class="p-8 text-center text-slate-500 font-sans italic">
                  No se registran rebajas o bajas físicas en la bitácora.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

    <!-- MODAL ENTERPRISE DE REBAJA / BAJA FÍSICA DE STOCK -->
    <div v-if="showBajaModal" class="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4" @click.self="showBajaModal = false">
      <div class="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-xl p-6 space-y-4 shadow-2xl">
        <div class="flex items-center justify-between border-b border-slate-800 pb-3">
          <div>
            <h3 class="text-sm font-black uppercase text-white tracking-wider">Rebaja Física / Desincorporación de Stock</h3>
            <p class="text-[11px] text-slate-400">Descuenta stock libre de casillero con trazabilidad inmutable en Kardex.</p>
          </div>
          <button @click="showBajaModal = false" class="text-slate-400 hover:text-white text-sm font-bold">✕</button>
        </div>

        <div class="space-y-3 text-xs">
          <div class="space-y-1.5">
            <label class="block text-slate-400 font-bold uppercase">Buscar Existencia (SKU, Nombre o Casillero) *</label>
            <input
              v-model="searchExistenciaBaja"
              type="text"
              placeholder="Escriba código SKU, nombre del repuesto o casillero..."
              class="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-white font-mono text-xs focus:border-amber-500 outline-none"
            />
            <select v-model="bajaForm.existenciaKey" @change="onSelectExistenciaBaja" class="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-white font-mono text-xs">
              <option value="" disabled>-- Seleccione existencia ({{ existenciasBajaFiltradas.length }} disponibles) --</option>
              <option v-for="ex in existenciasBajaFiltradas" :key="String(ex.id || `${ex.id_producto}-${ex.id_ubicacion}`)" :value="String(ex.id || `${ex.id_producto}-${ex.id_ubicacion}`)">
                [{{ ex.sku }}] {{ ex.producto_nombre }} | 📍 {{ ex.ubicacion_codigo }} (Disp: {{ ex.cantidad_fisica }} {{ ex.uom || 'UN' }})
              </option>
            </select>
          </div>

          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-slate-400 font-bold uppercase mb-1">Cantidad a Rebajar *</label>
              <input v-model.number="bajaForm.cantidad" type="number" min="0.01" :max="bajaForm.maxDisponible || 999999" step="any" class="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-white font-mono" />
              <div v-if="bajaForm.maxDisponible > 0" class="text-[10px] text-emerald-400 mt-1 font-mono">
                Saldo en casillero: {{ bajaForm.maxDisponible }} {{ bajaForm.uom }}
              </div>
            </div>
            <div>
              <label class="block text-slate-400 font-bold uppercase mb-1">Motivo de Rebaja *</label>
              <select v-model="bajaForm.motivo_baja" class="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-white text-xs">
                <option value="DANO_OPERACIONAL">Daño Operacional / Rotura</option>
                <option value="VENCIMIENTO">Vencimiento / Caducidad</option>
                <option value="OBSOLESCENCIA">Obsolescencia Técnica</option>
                <option value="MERMA_EXTRAVIO">Merma / Extravío</option>
                <option value="CONSUMO_INTERNO_TALLER">Consumo Interno Taller</option>
                <option value="AJUSTE_DIFERENCIA">Ajuste por Diferencia Física</option>
              </select>
            </div>
          </div>

          <div>
            <label class="block text-slate-400 font-bold uppercase mb-1">Detalle / Justificación Obligatoria *</label>
            <textarea v-model="bajaForm.observaciones" rows="2" placeholder="Indique el motivo detallado de la rebaja..." class="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-white text-xs"></textarea>
          </div>

          <div v-if="bajaError" class="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-[11px] font-bold">
            {{ bajaError }}
          </div>
        </div>

        <div class="flex justify-end gap-2 pt-3 border-t border-slate-800">
          <button @click="showBajaModal = false" class="px-4 py-2 rounded-xl text-xs font-bold text-slate-400 hover:text-white">Cancelar</button>
          <button
            @click="confirmarBajaStock"
            :disabled="guardandoBaja || !bajaForm.id_producto || !bajaForm.id_ubicacion || bajaForm.cantidad <= 0 || !bajaForm.observaciones.trim()"
            class="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-black text-xs uppercase tracking-wider disabled:opacity-50"
          >
            {{ guardandoBaja ? 'Registrando...' : 'Confirmar Rebaja de Stock' }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { Boxes, Trash2 } from 'lucide-vue-next'
import apiAxios from '../../services/api'

const activeTab = ref('existencias')
const selectedState = ref('TODOS')
const searchQuery = ref('')
const showBajaModal = ref(false)

const stockFilters = [
  { key: 'TODOS', label: 'Todos' },
  { key: 'LIBRE', label: 'Libre' },
  { key: 'CALIDAD_CUARENTENA', label: 'Cuarentena' },
  { key: 'EN_REPARACION', label: 'En Reparación' },
  { key: 'TRANSITO', label: 'En Tránsito' }
]

const existencias = ref([])
const bajasLog = ref([])
const searchExistenciaBaja = ref('')
const searchBajas = ref('')
const fechaDesdeBajas = ref('')
const fechaHastaBajas = ref('')
const paginaExistencias = ref(1)
const pageSizeExistencias = 50
const guardandoBaja = ref(false)
const bajaError = ref('')
const bajaForm = ref({
  existenciaKey: '',
  id_producto: null,
  id_ubicacion: null,
  cantidad: 1,
  maxDisponible: 0,
  uom: 'UN',
  motivo_baja: 'DANO_OPERACIONAL',
  observaciones: ''
})

const MOTIVOS_BAJA_MAP = {
  DANO_OPERACIONAL: 'Daño Operacional / Rotura',
  VENCIMIENTO: 'Vencimiento / Caducidad',
  OBSOLESCENCIA: 'Obsolescencia Técnica',
  MERMA_EXTRAVIO: 'Merma / Extravío',
  CONSUMO_INTERNO_TALLER: 'Consumo Interno Taller',
  AJUSTE_DIFERENCIA: 'Ajuste Diferencia Física'
}
const formatMotivoBaja = (m) => MOTIVOS_BAJA_MAP[m] || m || '—'

const existenciasLibresConStock = computed(() =>
  existencias.value.filter(e => (e.estado_stock || 'LIBRE') === 'LIBRE' && Number(e.cantidad_fisica) > 0)
)
const existenciasBajaFiltradas = computed(() => {
  const q = searchExistenciaBaja.value.trim().toLowerCase()
  if (!q) return existenciasLibresConStock.value
  return existenciasLibresConStock.value.filter(e =>
    (e.sku && e.sku.toLowerCase().includes(q)) ||
    (e.producto_nombre && e.producto_nombre.toLowerCase().includes(q)) ||
    (e.ubicacion_codigo && e.ubicacion_codigo.toLowerCase().includes(q))
  )
})

const formatDateCL = (val) => {
  if (!val) return '—'
  const d = new Date(val)
  if (isNaN(d.getTime())) return String(val)
  return d.toLocaleString('es-CL', { dateStyle: 'short', timeStyle: 'short' })
}

const onSelectExistenciaBaja = () => {
  const found = existenciasLibresConStock.value.find(e => String(e.id || `${e.id_producto}-${e.id_ubicacion}`) === bajaForm.value.existenciaKey)
  if (found) {
    bajaForm.value.id_producto = Number(found.id_producto)
    bajaForm.value.id_ubicacion = Number(found.id_ubicacion)
    bajaForm.value.maxDisponible = Number(found.cantidad_fisica)
    bajaForm.value.uom = found.uom || 'UN'
    bajaForm.value.cantidad = Math.min(1, Number(found.cantidad_fisica))
  }
}

const abrirModalBajaDesdeFila = (e) => {
  bajaError.value = ''
  searchExistenciaBaja.value = ''
  bajaForm.value = {
    existenciaKey: String(e.id || `${e.id_producto}-${e.id_ubicacion}`),
    id_producto: Number(e.id_producto),
    id_ubicacion: Number(e.id_ubicacion),
    cantidad: 1,
    maxDisponible: Number(e.cantidad_fisica),
    uom: e.uom || 'UN',
    motivo_baja: 'DANO_OPERACIONAL',
    observaciones: ''
  }
  showBajaModal.value = true
}

const cargarExistenciasYBajas = async () => {
  try {
    const [resEx, resBajas] = await Promise.all([
      apiAxios.get('/inventario/existencias'),
      apiAxios.get('/inventario/bajas')
    ])
    const dataEx = resEx.data?.data || resEx.data
    if (Array.isArray(dataEx)) existencias.value = dataEx
    const dataBajas = resBajas.data?.data || resBajas.data
    if (Array.isArray(dataBajas)) bajasLog.value = dataBajas
  } catch (err) {
    console.error('Error cargando existencias y bajas:', err)
  }
}

const confirmarBajaStock = async () => {
  bajaError.value = ''
  guardandoBaja.value = true
  try {
    await apiAxios.post('/inventario/bajas', {
      id_producto: bajaForm.value.id_producto,
      id_ubicacion: bajaForm.value.id_ubicacion,
      cantidad: bajaForm.value.cantidad,
      motivo_baja: bajaForm.value.motivo_baja,
      observaciones: bajaForm.value.observaciones
    })
    showBajaModal.value = false
    await cargarExistenciasYBajas()
    activeTab.value = 'bajas'
  } catch (err) {
    bajaError.value = err.response?.data?.error || err.message || 'Error al registrar la rebaja de stock'
  } finally {
    guardandoBaja.value = false
  }
}

const filteredExistencias = computed(() => {
  let list = existencias.value
  if (selectedState.value !== 'TODOS') {
    list = list.filter(e => (e.estado_stock || 'LIBRE') === selectedState.value)
  }
  if (searchQuery.value.trim()) {
    const q = searchQuery.value.toLowerCase()
    list = list.filter(e =>
      (e.sku && e.sku.toLowerCase().includes(q)) ||
      (e.producto_nombre && e.producto_nombre.toLowerCase().includes(q)) ||
      (e.ubicacion_codigo && e.ubicacion_codigo.toLowerCase().includes(q))
    )
  }
  return list
})

const totalPaginasExistencias = computed(() => Math.max(1, Math.ceil(filteredExistencias.value.length / pageSizeExistencias)))
const paginatedExistencias = computed(() => {
  const p = Math.min(paginaExistencias.value, totalPaginasExistencias.value)
  const start = (p - 1) * pageSizeExistencias
  return filteredExistencias.value.slice(start, start + pageSizeExistencias)
})

const filteredBajasLog = computed(() => {
  let list = bajasLog.value
  if (searchBajas.value.trim()) {
    const q = searchBajas.value.toLowerCase()
    list = list.filter(b =>
      (b.sku && b.sku.toLowerCase().includes(q)) ||
      (b.producto_nombre && b.producto_nombre.toLowerCase().includes(q)) ||
      (b.usuario_nombre && b.usuario_nombre.toLowerCase().includes(q)) ||
      (b.documento_folio && b.documento_folio.toLowerCase().includes(q)) ||
      (formatMotivoBaja(b.motivo_baja).toLowerCase().includes(q)) ||
      (b.observaciones && b.observaciones.toLowerCase().includes(q))
    )
  }
  if (fechaDesdeBajas.value) {
    const d0 = new Date(fechaDesdeBajas.value + 'T00:00:00')
    list = list.filter(b => new Date(b.fecha_movimiento) >= d0)
  }
  if (fechaHastaBajas.value) {
    const d1 = new Date(fechaHastaBajas.value + 'T23:59:59')
    list = list.filter(b => new Date(b.fecha_movimiento) <= d1)
  }
  return list
})

const totalValorizado = computed(() => {
  return filteredExistencias.value.reduce((acc, e) => {
    const v = Number(e.valorizacion_total) || (Number(e.pmp || 0) * Number(e.cantidad_fisica || 0))
    return acc + (isNaN(v) ? 0 : v)
  }, 0)
})

onMounted(cargarExistenciasYBajas)
</script>
