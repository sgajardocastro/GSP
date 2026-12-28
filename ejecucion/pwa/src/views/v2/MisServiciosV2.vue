<template>
  <div class="min-h-screen bg-[#F4F6FA] text-[#0B1C30] pb-24">
    <main class="max-w-md mx-auto px-4 py-4 flex flex-col gap-4">
      <!-- Titulo y fecha actual -->
      <section class="flex flex-col gap-3" aria-label="Selector de jornada">
        <div class="flex items-baseline justify-between gap-2">
          <h1 class="text-[22px] font-extrabold tracking-tight text-[#0B1C30]">
            Mis Servicios
          </h1>
          <span class="text-xs font-extrabold text-[#161E70] tabular-nums">
            Hoy · {{ todayDay.label }}
          </span>
        </div>

        <!-- Tira compacta de 4 dias (Hoy + 3 dias atras) -->
        <div class="grid grid-cols-4 gap-2" role="group" aria-label="Hoy y últimos 3 días">
          <button
            v-for="d in recentDays"
            :key="d.ymd"
            type="button"
            :aria-pressed="selectedDate === d.ymd"
            class="min-h-[64px] rounded-2xl border px-1 py-2 flex flex-col items-center justify-center gap-1 transition active:scale-[0.97]"
            :class="selectedDate === d.ymd
              ? 'bg-[#161E70] text-white border-[#161E70] shadow-md'
              : 'bg-white text-[#0B1C30] border-[#CBD5E1] shadow-sm'"
            @click="selectedDate = d.ymd"
          >
            <span
              class="text-[11px] font-bold"
              :class="selectedDate === d.ymd ? 'text-white/90' : 'text-[#464651]'"
            >
              {{ d.shortDay }}
            </span>
            <span class="text-base font-extrabold tabular-nums">
              {{ d.dayNum }}
            </span>
            <span
              class="w-3 h-1 rounded-full"
              :class="dayIndicatorClass(d.ymd)"
              aria-hidden="true"
            />
          </button>
        </div>

        <div
          v-if="selectedDate !== todayDay.ymd"
          class="bg-white border border-[#CBD5E1] rounded-2xl px-4 py-3 flex items-center justify-between gap-2"
        >
          <span class="text-sm font-bold text-[#0B1C30]">
            Mostrando servicios del {{ selectedDayLabel }}
          </span>
          <button
            type="button"
            class="px-3 py-2 rounded-xl bg-[#EEF1FA] text-[#161E70] text-xs font-extrabold"
            @click="selectedDate = todayDay.ymd"
          >
            Volver a Hoy
          </button>
        </div>
      </section>

      <!-- Cargando inicial -->
      <div
        v-if="loading && ots.length === 0"
        class="bg-white rounded-2xl border border-[#CBD5E1] p-6 text-center text-sm font-bold text-[#464651]"
      >
        Cargando servicios asignados...
      </div>

      <!-- Listado de OTs -->
      <section v-else class="flex flex-col gap-3" aria-label="Órdenes de trabajo vigentes">
        <div class="flex items-center justify-between">
          <h2 class="text-xs font-extrabold text-[#464651] uppercase tracking-wider">
            Órdenes vigentes ({{ visibleOts.length }})
          </h2>
        </div>

        <div
          v-if="visibleOts.length === 0"
          class="bg-white rounded-2xl border-2 border-dashed border-[#CBD5E1] p-6 text-center text-sm font-bold text-[#464651]"
        >
          No hay órdenes vigentes para el {{ selectedDayLabel }}.
        </div>

        <button
          v-for="ot in visibleOts"
          :key="ot.id_proyecto"
          type="button"
          class="w-full text-left bg-white rounded-2xl border border-[#CBD5E1] p-4 shadow-sm flex flex-col gap-3 transition active:scale-[0.99]"
          @click="abrirDetalleOt(ot)"
        >
          <header class="flex items-center justify-between gap-2 w-full">
            <div class="flex items-center gap-2 min-w-0">
              <span class="font-mono text-xs font-extrabold px-2.5 py-1 rounded-lg bg-[#161E70] text-white tabular-nums shrink-0">
                {{ ot.code }}
              </span>
              <span class="text-xs font-extrabold text-[#464651] truncate">
                {{ ot.company }}
              </span>
            </div>

            <span
              v-if="otSyncBadge(ot)"
              class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-extrabold shrink-0"
              :class="otSyncBadge(ot).cls"
            >
              <v-icon size="14">{{ otSyncBadge(ot).icon }}</v-icon>
              <span>{{ otSyncBadge(ot).text }}</span>
            </span>
          </header>

          <div>
            <h3 class="text-lg font-extrabold text-[#0B1C30] leading-snug">
              {{ ot.client }}
            </h3>
            <div class="flex items-center gap-1.5 text-xs font-semibold text-[#464651] mt-1">
              <v-icon size="16" color="#161E70">mdi-map-marker-outline</v-icon>
              <span class="truncate">{{ ot.faena }}</span>
            </div>
          </div>

          <!-- Rastro visual de cierres desde Web -->
          <div
            v-for="wc in webClosedNotices(ot)"
            :key="wc.date"
            class="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#DBEAFE] text-[#00174B] text-xs font-extrabold tabular-nums"
          >
            <v-icon size="15">mdi-lock-outline</v-icon>
            <span>Report {{ wc.slash }} cerrado desde Web</span>
          </div>

          <!-- Nota informativa de dias pasados sin cerrar (solo informativa) -->
          <div
            v-if="pastUnclosedNote(ot)"
            class="flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-100 text-[#464651] text-xs font-bold tabular-nums"
          >
            <v-icon size="15">mdi-clock-outline</v-icon>
            <span>{{ pastUnclosedNote(ot) }}</span>
          </div>

          <div class="grid grid-cols-2 gap-2 pt-2.5 border-t border-[#E2E8F0] text-xs font-semibold text-[#464651]">
            <div class="flex items-center gap-1.5 min-w-0">
              <v-icon size="15">mdi-account-hard-hat-outline</v-icon>
              <span class="truncate">{{ ot.operatorName }}</span>
            </div>
            <div class="flex items-center gap-1.5 justify-end min-w-0">
              <v-icon size="15">mdi-truck-outline</v-icon>
              <span class="truncate">{{ ot.plate }}</span>
            </div>
            <div v-if="ot.rigger_nombre" class="flex items-center gap-1.5 min-w-0 col-span-2">
              <v-icon size="15" color="#161E70">mdi-account-tie-outline</v-icon>
              <span class="truncate">Rigger: {{ ot.rigger_nombre }}</span>
            </div>
            <div class="flex items-center gap-1.5 min-w-0 col-span-2">
              <v-icon size="15">mdi-calendar-range</v-icon>
              <span class="tabular-nums truncate">{{ ot.vigenciaLabel }} · {{ ot.schedule }}</span>
            </div>
          </div>

          <footer class="flex items-center justify-between gap-2 pt-1 w-full">
            <div class="flex flex-wrap items-center gap-1.5">
              <span
                v-if="ot.es_preventa_visita"
                class="px-2 py-0.5 rounded-md bg-[#FEF3C7] text-[#92400E] border border-[#F59E0B] text-[11px] font-extrabold"
              >
                Preventa · Visita Técnica
              </span>
              <span
                v-else-if="ot.tiene_visita_terreno"
                class="px-2 py-0.5 rounded-md bg-[#EEF1FA] text-[#020963] text-[11px] font-extrabold"
              >
                Visita a Terreno
              </span>
              <span
                v-if="ot.tiene_acta_entrega"
                class="px-2 py-0.5 rounded-md bg-[#EEF1FA] text-[#020963] text-[11px] font-extrabold"
              >
                Acta Entrega
              </span>
              <span
                v-if="ot.tiene_acta_retiro"
                class="px-2 py-0.5 rounded-md bg-[#EEF1FA] text-[#020963] text-[11px] font-extrabold"
              >
                Acta Retiro
              </span>
            </div>
            <span class="inline-flex items-center gap-1 text-xs font-extrabold text-[#161E70] shrink-0">
              <span>Abrir OT</span>
              <v-icon size="18">mdi-chevron-right</v-icon>
            </span>
          </footer>
        </button>
      </section>
    </main>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useSyncV2Store } from '@/store/syncV2'
import { buildRecentDays, fetchServiciosVentanaV2 } from '@/services/pwaV2Service'

const router = useRouter()
const syncStore = useSyncV2Store()

const recentDays = buildRecentDays(3)
const todayDay = recentDays[recentDays.length - 1]
const selectedDate = ref(todayDay.ymd)
const ots = ref([])
const loading = ref(true)

const selectedDayLabel = computed(() => {
  const found = recentDays.find((d) => d.ymd === selectedDate.value)
  return found ? found.label : selectedDate.value
})

const visibleOts = computed(() => {
  return ots.value.filter((ot) => {
    return selectedDate.value >= ot.fechaDesde && selectedDate.value <= ot.fechaHasta
  })
})

function dayIndicatorClass (ymd) {
  const active = ots.value.filter((ot) => ymd >= ot.fechaDesde && ymd <= ot.fechaHasta)
  if (active.length === 0) return 'bg-slate-300'
  const hasPending = active.some((ot) => {
    const rep = ot.reports_ventana?.[ymd]
    return !rep || rep.estado === 'SIN_REPORT' || rep.estado === 'EN_CURSO'
  })
  return hasPending ? 'bg-[#E8681A]' : 'bg-[#006E2D]'
}

function webClosedNotices (ot) {
  const out = []
  for (const d of [...recentDays].reverse()) {
    const rep = ot.reports_ventana?.[d.ymd]
    if (rep && rep.estado === 'CERRADO_WEB') {
      out.push({ date: d.ymd, slash: d.slash })
    }
  }
  return out
}

function pastUnclosedNote (ot) {
  const pastDays = recentDays.filter((d) => !d.isToday).reverse()
  for (const d of pastDays) {
    if (d.ymd < ot.fechaDesde || d.ymd > ot.fechaHasta) continue
    const rep = ot.reports_ventana?.[d.ymd]
    if (!rep || rep.estado === 'SIN_REPORT' || rep.estado === 'EN_CURSO') {
      const prefix = d.ymd === recentDays[recentDays.length - 2]?.ymd ? `Ayer ${d.slash}` : d.slash
      return selectedDate.value === todayDay.ymd
        ? `${prefix} sin report en app (cierre por Control de Gestión)`
        : `${prefix} sin report en app`
    }
  }
  return ''
}

function otSyncBadge (ot) {
  const q = syncStore.outboxItems.find((i) => Number(i.id_proyecto) === Number(ot.id_proyecto))
  if (q) {
    if (q.estado_sync === 'SINCRONIZANDO') {
      return { text: 'Subiendo', icon: 'mdi-cloud-upload-outline', cls: 'bg-[#DBEAFE] text-[#00174B]' }
    }
    return { text: 'En cola', icon: 'mdi-clock-outline', cls: 'bg-[#FEF3C7] text-[#2F1500]' }
  }
  const repToday = ot.reports_ventana?.[selectedDate.value]
  if (repToday?.estado === 'EN_CURSO') {
    return { text: 'Jornada en curso', icon: 'mdi-play-circle-outline', cls: 'bg-[#DBEAFE] text-[#00174B]' }
  }
  if (repToday?.estado === 'CERRADO_WEB') {
    return { text: 'Cerrado desde Web', icon: 'mdi-lock-outline', cls: 'bg-[#DBEAFE] text-[#00174B]' }
  }
  if (repToday?.estado === 'ENVIADO_APP') {
    return { text: 'Enviado', icon: 'mdi-check-circle-outline', cls: 'bg-[#DCFCE7] text-[#002109]' }
  }
  return null
}

function abrirDetalleOt (ot) {
  router.push({
    path: `/v2/ot/${ot.id_proyecto}`,
    query: { fecha: selectedDate.value }
  })
}

async function cargar () {
  loading.value = true
  try {
    await syncStore.refreshState()
    ots.value = await fetchServiciosVentanaV2()
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  cargar()
  window.addEventListener('gsp:outbox-synced', cargar)
})

onBeforeUnmount(() => {
  window.removeEventListener('gsp:outbox-synced', cargar)
})
</script>
