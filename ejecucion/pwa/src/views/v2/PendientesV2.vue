<template>
  <div class="min-h-screen bg-[#F4F6FA] text-[#0B1C30] pb-24">
    <main class="max-w-md mx-auto px-4 py-4 flex flex-col gap-4">
      <h1 class="text-[22px] font-extrabold tracking-tight text-[#0B1C30]">
        Pendientes
      </h1>

      <div
        v-if="uploadingItems.length === 0 && waitingItems.length === 0"
        class="bg-white rounded-2xl border-2 border-dashed border-[#CBD5E1] p-6 text-center text-sm font-bold text-[#464651]"
      >
        No hay envíos pendientes en cola. Todo está al día.
      </div>

      <template v-else>
        <!-- 1. Subiendo ahora (no tocable) -->
        <section class="bg-white rounded-2xl border border-[#CBD5E1] p-4 shadow-sm flex flex-col gap-3">
          <div class="flex items-center justify-between">
            <h2 class="text-sm font-extrabold text-[#0B1C30]">Subiendo ahora</h2>
            <span class="font-mono text-xs font-extrabold text-[#464651] tabular-nums">{{ uploadingItems.length }}</span>
          </div>

          <div v-if="uploadingItems.length === 0" class="text-xs font-semibold text-[#464651]">
            Ningún envío subiendo en este momento.
          </div>

          <div
            v-for="item in uploadingItems"
            :key="item.client_uuid"
            class="bg-[#F4F6FA] rounded-xl border border-[#CBD5E1] p-3 flex flex-col gap-2"
          >
            <div class="text-sm font-extrabold text-[#0B1C30]">
              {{ item.ot_code || `OT #${item.id_proyecto}` }} · {{ item.label }}
            </div>
            <div class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#DBEAFE] text-[#00174B] text-xs font-extrabold w-fit tabular-nums">
              <span class="w-3 h-3 rounded-full border-2 border-current border-t-transparent animate-spin" aria-hidden="true" />
              <span>{{ uploadProgressText(item) }}</span>
            </div>
            <div class="w-full h-2 rounded-full bg-[#DBEAFE] overflow-hidden">
              <div
                class="h-full bg-[#0053DB] rounded-full transition-all duration-200"
                :style="{ width: `${uploadProgressPct(item)}%` }"
              />
            </div>
          </div>
        </section>

        <!-- 2. Esperando señal o con error reintentable (tocable) -->
        <section class="bg-white rounded-2xl border border-[#CBD5E1] p-4 shadow-sm flex flex-col gap-3">
          <div class="flex items-center justify-between gap-2">
            <h2 class="text-sm font-extrabold text-[#0B1C30]">En cola de envío</h2>
            <div class="flex items-center gap-2">
              <button
                v-if="waitingItems.length > 0 && syncStore.isOnline && !syncStore.isSyncing"
                type="button"
                class="min-h-[30px] px-2.5 rounded-lg bg-[#161E70] text-white text-[11px] font-extrabold active:scale-[0.98]"
                @click="syncStore.runSync()"
              >
                Reintentar ahora
              </button>
              <span class="font-mono text-xs font-extrabold text-[#464651] tabular-nums">{{ waitingItems.length }}</span>
            </div>
          </div>

          <div v-if="waitingItems.length === 0" class="text-xs font-semibold text-[#464651]">
            No hay registros pendientes en cola.
          </div>

          <button
            v-for="item in waitingItems"
            :key="item.client_uuid"
            type="button"
            class="w-full text-left bg-[#F4F6FA] rounded-xl border border-[#CBD5E1] p-3 flex items-center justify-between gap-2"
            @click="abrirItem(item)"
          >
            <div class="flex flex-col gap-1 min-w-0">
              <span class="text-sm font-extrabold text-[#0B1C30] truncate">
                {{ item.ot_code || `OT #${item.id_proyecto}` }} · {{ item.label }}
              </span>
              <span
                v-if="item.estado_sync === 'ERROR_REINTENTABLE' && item.last_error"
                class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FEE2E2] text-[#991B1B] text-xs font-extrabold w-fit max-w-full truncate"
              >
                <v-icon size="13">mdi-alert-circle-outline</v-icon>
                <span class="truncate">Error: {{ item.last_error }}</span>
              </span>
              <span
                v-else
                class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FEF3C7] text-[#2F1500] text-xs font-extrabold w-fit"
              >
                <v-icon size="13">mdi-clock-outline</v-icon>
                <span>{{ syncStore.isOnline ? 'En cola (pendiente de envío)' : 'En cola (esperando señal)' }}</span>
              </span>
            </div>
            <v-icon size="18" class="text-[#464651] shrink-0">mdi-chevron-right</v-icon>
          </button>
        </section>
      </template>
    </main>
  </div>
</template>

<script setup>
import { computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useSyncV2Store } from '@/store/syncV2'

const router = useRouter()
const syncStore = useSyncV2Store()

const uploadingItems = computed(() =>
  syncStore.outboxItems.filter((i) => i.estado_sync === 'SINCRONIZANDO')
)
const waitingItems = computed(() =>
  syncStore.outboxItems.filter((i) => i.estado_sync !== 'SINCRONIZANDO')
)

function uploadProgressText (item) {
  const total = Array.isArray(item.units) ? item.units.length : 0
  if (total === 0) return 'Subiendo registro...'
  const synced = item.units.filter((u) => u.status === 'SYNCED').length
  return `Subiendo ${synced} de ${total} fotos`
}

function uploadProgressPct (item) {
  const total = Array.isArray(item.units) ? item.units.length : 0
  if (total === 0) return 50
  const synced = item.units.filter((u) => u.status === 'SYNCED').length
  return Math.max(15, Math.round((synced / total) * 100))
}

function resolveActionRoute (item) {
  if (item.route_path) return item.route_path
  const idP = item.id_proyecto
  if (!idP) return '/v2/servicios'
  switch (item.action_key) {
    case 'inicio_viaje':
      return `/v2/ot/${idP}/viaje/inicio`
    case 'termino_viaje':
      return `/v2/ot/${idP}/viaje/termino`
    case 'combustible':
      return `/v2/ot/${idP}/combustible`
    case 'report':
      return item.fecha
        ? `/v2/ot/${idP}/report?fecha=${encodeURIComponent(item.fecha)}`
        : `/v2/ot/${idP}/report`
    case 'ast':
      return `/v2/ot/${idP}/ast`
    case 'plan_izaje':
      return `/v2/ot/${idP}/plan-izaje`
    case 'visita_terreno':
      return `/v2/ot/${idP}/visita-terreno`
    case 'acta_entrega':
      return `/v2/ot/${idP}/acta/entrega`
    case 'acta_retiro':
      return `/v2/ot/${idP}/acta/retiro`
    default:
      return `/v2/ot/${idP}`
  }
}

function abrirItem (item) {
  if (item.estado_sync === 'SINCRONIZANDO') return
  router.push(resolveActionRoute(item))
}

onMounted(() => {
  syncStore.refreshState()
})
</script>
