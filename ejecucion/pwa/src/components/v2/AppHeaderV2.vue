<template>
  <header class="sticky top-0 z-30 bg-white border-b-2 border-[#CBD5E1] shadow-xs">
    <div class="px-4 py-2.5 flex items-center justify-between gap-2 max-w-md mx-auto">
      <div class="flex flex-col items-start min-w-0">
        <div class="flex items-center gap-2">
          <img
            src="@/assets/logo-sanpablo.png"
            alt="San Pablo Arriendo de Maquinarias"
            class="h-9 w-auto object-contain block cursor-pointer"
            @click="router.push('/v2/servicios')"
          >
          <span
            class="px-1.5 py-0.5 rounded-md bg-[#EEF1FA] border border-[#CBD5E1] text-[10px] font-extrabold font-mono text-[#161E70] leading-none shrink-0"
            aria-label="Versión de la aplicación"
          >
            {{ appVersion }}
          </span>
        </div>
        <!-- Menú de usuario y cierre de sesión -->
        <v-menu location="bottom start">
          <template #activator="{ props }">
            <button
              v-bind="props"
              type="button"
              class="flex items-center gap-1.5 text-xs font-bold text-[#464651] mt-0.5 truncate max-w-full text-left hover:text-[#161E70] transition-colors cursor-pointer group"
            >
              <span class="w-2 h-2 rounded-full bg-[#E8681A] shrink-0" aria-hidden="true" />
              <span class="truncate">{{ operatorName }}</span>
              <v-icon icon="mdi-chevron-down" size="x-small" class="text-slate-400 group-hover:text-[#161E70]" />
            </button>
          </template>
          <v-list density="compact" class="py-1 rounded-xl shadow-lg border border-[#CBD5E1] min-w-[210px]">
            <v-list-item
              v-if="permisos.puedePatio"
              prepend-icon="mdi-clipboard-check-outline"
              title="Checklist de Patio"
              class="text-[#0B1C30] font-semibold text-xs cursor-pointer"
              @click="router.push('/v2/patio')"
            />
            <v-list-item
              v-if="permisos.puedeTaller"
              prepend-icon="mdi-wrench-outline"
              title="Taller Móvil"
              class="text-[#0B1C30] font-semibold text-xs cursor-pointer"
              @click="router.push('/v2/taller')"
            />
            <v-list-item
              v-if="permisos.puedeBodega"
              prepend-icon="mdi-warehouse"
              title="Bodega y Pañol WMS"
              class="text-[#0B1C30] font-semibold text-xs cursor-pointer"
              @click="router.push('/v2/bodega')"
            />
            <v-list-item
              v-if="permisos.puedeCotizador"
              prepend-icon="mdi-calculator-variant-outline"
              title="Cotizador Express"
              class="text-[#0B1C30] font-semibold text-xs cursor-pointer"
              @click="router.push('/v2/cotizador')"
            />
            <v-divider v-if="permisos.tieneModulosExtra" class="my-1" />
            <v-list-item
              prepend-icon="mdi-logout"
              title="Cerrar sesión"
              class="text-red-600 font-semibold text-xs cursor-pointer"
              @click="cerrarSesion"
            />
            <v-divider class="my-1" />
            <div class="px-4 py-1 text-[10px] font-bold font-mono text-[#64748B] text-right">
              GSP Terreno {{ appVersion }}
            </div>
          </v-list>
        </v-menu>
      </div>

      <SyncStatusPillV2 />
    </div>
  </header>
</template>

<script setup>
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import SyncStatusPillV2 from './SyncStatusPillV2.vue'
import { useUserDetailStore } from '@/store/userDetail'
import { usePermisosV2 } from '@/composables/usePermisosV2'
import pkg from '../../../package.json'

const appVersion = `v${pkg.version || '2.0.0'}`

const router = useRouter()
const userDetailStore = useUserDetailStore()
const permisos = usePermisosV2()

const operatorName = computed(() => {
  const storeUd = userDetailStore.userDetail
  if (storeUd && (storeUd.name_frst || storeUd.apellido_pat)) {
    const fullStore = [storeUd.name_frst, storeUd.apellido_pat].filter(Boolean).join(' ').trim()
    if (fullStore) return fullStore
  }
  try {
    const rawUd = JSON.parse(localStorage.getItem('userDetail') || '{}')
    const ud = rawUd?.userDetail || rawUd || {}
    const full = [ud.name_frst, ud.apellido_pat].filter(Boolean).join(' ').trim()
    if (full) return full
    const perfil = JSON.parse(localStorage.getItem('perfil') || '{}')
    return perfil.NOMBRE || perfil.nombre || 'Operador en Terreno'
  } catch {
    return 'Operador en Terreno'
  }
})

function cerrarSesion () {
  try {
    localStorage.removeItem('token')
    sessionStorage.removeItem('token')
    localStorage.removeItem('perfil')
    localStorage.removeItem('rolesIds')
    localStorage.removeItem('rolesNames')
    localStorage.removeItem('isLogin')
    localStorage.removeItem('userDetail')
    if (userDetailStore.clearUserDetail) {
      userDetailStore.clearUserDetail()
    } else {
      userDetailStore.userDetail = null
    }
  } catch (e) {
    console.error('Error al limpiar credenciales:', e)
  }
  router.replace('/v2/login')
}
</script>
