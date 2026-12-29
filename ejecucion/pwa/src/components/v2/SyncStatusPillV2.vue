<template>
  <div
    role="status"
    aria-live="polite"
    class="inline-flex flex-col items-stretch justify-center rounded-full px-3 py-1.5 border shrink-0 max-w-[190px]"
    :class="pillStyle"
  >
    <div class="inline-flex items-center gap-1.5 text-xs font-extrabold leading-none whitespace-nowrap tabular-nums">
      <span
        v-if="syncStore.isSyncing && syncStore.isOnline"
        class="w-3 h-3 rounded-full border-2 border-current border-t-transparent animate-spin shrink-0"
        aria-hidden="true"
      />
      <span
        v-else
        class="w-2.5 h-2.5 rounded-full shrink-0"
        :class="dotStyle"
        aria-hidden="true"
      />
      <span>{{ pillText }}</span>
    </div>

    <div
      v-if="syncStore.isSyncing && syncStore.activeProgress && syncStore.activeProgress.total > 0"
      class="w-full h-1 rounded-full bg-blue-900/20 overflow-hidden mt-1"
    >
      <div
        class="h-full bg-[#0053DB] rounded-full transition-all duration-200"
        :style="{ width: `${progressPct}%` }"
      />
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useSyncV2Store } from '@/store/syncV2'

const syncStore = useSyncV2Store()

const progressPct = computed(() => {
  const p = syncStore.activeProgress
  if (!p || !p.total) return 15
  return Math.max(15, Math.min(100, Math.round((p.synced / p.total) * 100)))
})

const pillText = computed(() => {
  if (syncStore.isSyncing && syncStore.isOnline) {
    const p = syncStore.activeProgress
    if (p && p.total > 0) return `Subiendo ${p.synced}/${p.total}`
    return 'Subiendo auto...'
  }
  if (syncStore.outboxCount > 0) {
    return `Guardado · ${syncStore.outboxCount} en cola`
  }
  if (!syncStore.isOnline) {
    return 'Modo sin señal'
  }
  return 'En línea · Al día'
})

const pillStyle = computed(() => {
  if (syncStore.isSyncing && syncStore.isOnline) {
    return 'bg-[#DBEAFE] text-[#00174B] border-[#93C5FD]'
  }
  if (syncStore.outboxCount > 0) {
    return 'bg-[#FEF3C7] text-[#2F1500] border-[#D97706]'
  }
  if (!syncStore.isOnline) {
    return 'bg-slate-200 text-slate-700 border-slate-400'
  }
  return 'bg-[#DCFCE7] text-[#002109] border-[#16A34A]'
})

const dotStyle = computed(() => {
  if (syncStore.outboxCount > 0) return 'bg-[#D97706]'
  if (!syncStore.isOnline) return 'bg-slate-500'
  return 'bg-[#006E2D]'
})
</script>
