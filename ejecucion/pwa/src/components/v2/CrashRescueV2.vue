<template>
  <div class="min-h-screen bg-white flex flex-col justify-between items-center text-center px-6 py-10">
    <div class="my-auto flex flex-col items-center gap-4 max-w-sm">
      <div class="w-20 h-20 rounded-2xl bg-[#DCFCE7] text-[#002109] border-2 border-[#16A34A] flex items-center justify-center">
        <v-icon size="42">mdi-shield-check-outline</v-icon>
      </div>
      <h1 class="text-2xl font-extrabold text-[#0B1C30]">
        Tus datos están seguros.
      </h1>
      <p class="text-base font-bold text-[#464651] tabular-nums">
        {{ countLabel }}
      </p>
    </div>

    <button
      type="button"
      class="w-full max-w-sm min-h-[56px] rounded-2xl bg-[#161E70] text-white text-base font-extrabold shadow-sm"
      @click="$emit('recover')"
    >
      Volver a abrir la app
    </button>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useSyncV2Store } from '@/store/syncV2'

defineEmits(['recover'])
const syncStore = useSyncV2Store()

const countLabel = computed(() => {
  const n = syncStore.totalPendingCount
  return n === 1
    ? '1 registro guardado en el equipo.'
    : `${n} registros guardados en el equipo.`
})
</script>
