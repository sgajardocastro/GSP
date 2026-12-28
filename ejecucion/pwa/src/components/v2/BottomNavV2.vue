<template>
  <nav
    aria-label="Navegación principal"
    class="gsp-bottom-nav fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur border-t border-[#CBD5E1] pb-safe select-none"
    @contextmenu.prevent
  >
    <div class="max-w-md mx-auto flex items-stretch justify-around">
      <button
        type="button"
        class="relative flex-1 min-w-0 min-h-[56px] flex flex-col items-center justify-center gap-0.5 px-0.5 py-1.5 bg-transparent border-0 outline-none select-none cursor-pointer transition"
        :class="isOperaciones ? 'text-[#161E70]' : 'text-[#64748B]'"
        @contextmenu.prevent
        @click="navegarA('/v2/servicios')"
      >
        <span
          v-if="isOperaciones"
          class="absolute top-0 inset-x-2 h-[2.5px] rounded-b-full bg-[#161E70]"
        />
        <v-icon size="21">mdi-clipboard-list-outline</v-icon>
        <span class="text-[10px] leading-tight truncate max-w-full" :class="isOperaciones ? 'font-extrabold' : 'font-semibold'">
          Operaciones
        </span>
      </button>

      <button
        v-if="permisos.puedePatio"
        type="button"
        class="relative flex-1 min-w-0 min-h-[56px] flex flex-col items-center justify-center gap-0.5 px-0.5 py-1.5 bg-transparent border-0 outline-none select-none cursor-pointer transition"
        :class="isPatio ? 'text-[#161E70]' : 'text-[#64748B]'"
        @contextmenu.prevent
        @click="navegarA('/v2/patio')"
      >
        <span
          v-if="isPatio"
          class="absolute top-0 inset-x-2 h-[2.5px] rounded-b-full bg-[#161E70]"
        />
        <v-icon size="21">mdi-shield-car</v-icon>
        <span class="text-[10px] leading-tight truncate max-w-full" :class="isPatio ? 'font-extrabold' : 'font-semibold'">
          Patio
        </span>
      </button>

      <button
        v-if="permisos.puedeTaller"
        type="button"
        class="relative flex-1 min-w-0 min-h-[56px] flex flex-col items-center justify-center gap-0.5 px-0.5 py-1.5 bg-transparent border-0 outline-none select-none cursor-pointer transition"
        :class="isTaller ? 'text-[#161E70]' : 'text-[#64748B]'"
        @contextmenu.prevent
        @click="navegarA('/v2/taller')"
      >
        <span
          v-if="isTaller"
          class="absolute top-0 inset-x-2 h-[2.5px] rounded-b-full bg-[#161E70]"
        />
        <v-icon size="21">mdi-wrench-outline</v-icon>
        <span class="text-[10px] leading-tight truncate max-w-full" :class="isTaller ? 'font-extrabold' : 'font-semibold'">
          Taller
        </span>
      </button>

      <button
        v-if="permisos.puedeBodega"
        type="button"
        class="relative flex-1 min-w-0 min-h-[56px] flex flex-col items-center justify-center gap-0.5 px-0.5 py-1.5 bg-transparent border-0 outline-none select-none cursor-pointer transition"
        :class="isBodega ? 'text-[#161E70]' : 'text-[#64748B]'"
        @contextmenu.prevent
        @click="navegarA('/v2/bodega')"
      >
        <span
          v-if="isBodega"
          class="absolute top-0 inset-x-2 h-[2.5px] rounded-b-full bg-[#161E70]"
        />
        <v-icon size="21">mdi-warehouse</v-icon>
        <span class="text-[10px] leading-tight truncate max-w-full" :class="isBodega ? 'font-extrabold' : 'font-semibold'">
          Bodega
        </span>
      </button>

      <button
        v-if="permisos.puedeCotizador"
        type="button"
        class="relative flex-1 min-w-0 min-h-[56px] flex flex-col items-center justify-center gap-0.5 px-0.5 py-1.5 bg-transparent border-0 outline-none select-none cursor-pointer transition"
        :class="isCotizador ? 'text-[#161E70]' : 'text-[#64748B]'"
        @contextmenu.prevent
        @click="navegarA('/v2/cotizador')"
      >
        <span
          v-if="isCotizador"
          class="absolute top-0 inset-x-2 h-[2.5px] rounded-b-full bg-[#161E70]"
        />
        <v-icon size="21">mdi-calculator-variant-outline</v-icon>
        <span class="text-[10px] leading-tight truncate max-w-full" :class="isCotizador ? 'font-extrabold' : 'font-semibold'">
          Cotizador
        </span>
      </button>

      <button
        type="button"
        class="relative flex-1 min-w-0 min-h-[56px] flex flex-col items-center justify-center gap-0.5 px-0.5 py-1.5 bg-transparent border-0 outline-none select-none cursor-pointer transition"
        :class="isPendientes ? 'text-[#161E70]' : 'text-[#64748B]'"
        @contextmenu.prevent
        @click="navegarA('/v2/pendientes')"
      >
        <span
          v-if="isPendientes"
          class="absolute top-0 inset-x-2 h-[2.5px] rounded-b-full bg-[#161E70]"
        />
        <div class="relative inline-flex">
          <v-icon size="21">mdi-cloud-upload-outline</v-icon>
          <span
            v-if="syncStore.totalPendingCount > 0"
            class="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-[#D97706] text-white text-[10px] font-extrabold flex items-center justify-center tabular-nums"
          >
            {{ syncStore.totalPendingCount }}
          </span>
        </div>
        <span class="text-[10px] leading-tight truncate max-w-full" :class="isPendientes ? 'font-extrabold' : 'font-semibold'">
          Pendientes
        </span>
      </button>
    </div>
  </nav>
</template>

<script setup>
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useSyncV2Store } from '@/store/syncV2'
import { usePermisosV2 } from '@/composables/usePermisosV2'

const route = useRoute()
const router = useRouter()
const syncStore = useSyncV2Store()
const permisos = usePermisosV2()

function navegarA (path) {
  if (route.path !== path) {
    router.push(path)
  }
}

const isPatio = computed(() => route.path.startsWith('/v2/patio'))
const isTaller = computed(() => route.path.startsWith('/v2/taller'))
const isBodega = computed(() => route.path.startsWith('/v2/bodega'))
const isCotizador = computed(() => route.path.startsWith('/v2/cotizador'))
const isPendientes = computed(() => route.path.startsWith('/v2/pendientes'))
const isOperaciones = computed(() =>
  !isPatio.value && !isTaller.value && !isBodega.value && !isCotizador.value && !isPendientes.value
)
</script>

<style scoped>
.gsp-bottom-nav,
.gsp-bottom-nav button {
  -webkit-touch-callout: none;
  -webkit-user-select: none;
  user-select: none;
  -webkit-tap-highlight-color: transparent;
}
</style>
