<template>
  <div class="min-h-screen bg-[#F4F6FA] text-[#0B1C30] pb-12">
    <main class="max-w-md mx-auto px-4 py-4 flex flex-col gap-4">
      <!-- Boton Volver -->
      <button
        type="button"
        class="w-full min-h-[50px] rounded-2xl bg-white border-2 border-[#94A3B8] px-4 flex items-center gap-2 text-sm font-extrabold text-[#0B1C30]"
        @click="router.push('/v2/servicios')"
      >
        <v-icon size="20">mdi-arrow-left</v-icon>
        <span>Volver a Mis Servicios</span>
      </button>

      <div
        v-if="loading && !ot"
        class="bg-white rounded-2xl border border-[#CBD5E1] p-6 text-center text-sm font-bold text-[#464651]"
      >
        Cargando detalle de OT...
      </div>

      <template v-else-if="ot">
        <!-- Tarjeta Resumen OT -->
        <article class="bg-white rounded-2xl border border-[#CBD5E1] p-4 shadow-sm flex flex-col gap-3">
          <div class="flex items-center justify-between gap-2 flex-wrap">
            <div class="flex items-center gap-2">
              <span class="font-mono text-xs font-extrabold px-2.5 py-1 rounded-lg bg-[#161E70] text-white tabular-nums">
                {{ ot.code }}
              </span>
              <span class="text-xs font-extrabold text-[#464651]">
                {{ ot.company }}
              </span>
            </div>
            <div class="flex flex-wrap gap-1.5">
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
          </div>

          <div>
            <h1 class="text-xl font-extrabold text-[#0B1C30] leading-snug">
              {{ ot.client }}
            </h1>
            <div class="flex items-center gap-1.5 text-xs font-semibold text-[#464651] mt-1">
              <v-icon size="16" color="#161E70">mdi-map-marker-outline</v-icon>
              <span>{{ ot.faena }}</span>
            </div>
          </div>

          <div class="flex flex-col gap-1.5 pt-2.5 border-t border-[#E2E8F0] text-xs font-semibold text-[#464651]">
            <div class="flex items-center gap-2">
              <v-icon size="15">mdi-account-hard-hat-outline</v-icon>
              <span>{{ ot.operatorName }} · {{ ot.role }}</span>
            </div>
            <div v-if="ot.rigger_nombre" class="flex items-center gap-2">
              <v-icon size="15" color="#161E70">mdi-account-tie-outline</v-icon>
              <span>Rigger: {{ ot.rigger_nombre }}</span>
            </div>
            <div class="flex items-center gap-2">
              <v-icon size="15">mdi-truck-outline</v-icon>
              <span>{{ ot.equipment }} · {{ ot.plate }}</span>
            </div>
            <div class="flex items-center gap-2">
              <v-icon size="15">mdi-calendar-range</v-icon>
              <span class="tabular-nums">{{ ot.vigenciaLabel }} · {{ ot.schedule }}</span>
            </div>
          </div>
        </article>

        <!-- Aviso visible sin scroll de cierres desde Web -->
        <div
          v-if="webClosedNotices.length > 0"
          class="bg-[#DBEAFE] border border-[#2563EB] rounded-2xl p-3.5 flex flex-col gap-1.5 text-[#00174B]"
          role="note"
        >
          <div
            v-for="wc in webClosedNotices"
            :key="wc.date"
            class="flex items-center gap-2 text-xs font-extrabold tabular-nums"
          >
            <v-icon size="16">mdi-lock-outline</v-icon>
            <span>Report {{ wc.slash }}: Cerrado desde Web (Control de Gestión · Solo lectura)</span>
          </div>
        </div>

        <!-- Grilla de acciones disponibles (sin candados secuenciales) -->
        <section class="flex flex-col gap-2.5" aria-label="Acciones disponibles">
          <h2 class="text-base font-extrabold text-[#0B1C30]">
            Acciones disponibles
          </h2>

          <button
            v-for="act in visibleActions"
            :key="act.key"
            type="button"
            class="w-full min-h-[68px] text-left rounded-2xl border px-4 py-3 shadow-sm flex items-center justify-between gap-3 transition active:scale-[0.99]"
            :class="act.locked
              ? 'bg-slate-100 border-[#CBD5E1] opacity-85'
              : (act.conditional ? 'bg-[#EFF4FF] border-[#93B4DA]' : 'bg-white border-[#CBD5E1]')"
            @click="ejecutarAccion(act)"
          >
            <div class="flex items-center gap-3 min-w-0">
              <div
                class="w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
                :class="act.locked ? 'bg-slate-200 text-slate-600' : 'bg-[#EEF1FA] text-[#161E70]'"
              >
                <v-icon size="22">{{ act.icon }}</v-icon>
              </div>
              <div class="flex flex-col items-start gap-1 min-w-0">
                <span class="text-base font-extrabold text-[#0B1C30] leading-tight">
                  {{ act.title }}
                </span>
                <span
                  v-if="act.badge"
                  class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-extrabold"
                  :class="act.badge.cls"
                >
                  <v-icon size="13">{{ act.badge.icon }}</v-icon>
                  <span>{{ act.badge.text }}</span>
                </span>
              </div>
            </div>

            <v-icon size="20" class="text-[#464651] shrink-0">
              {{ act.locked ? 'mdi-lock-outline' : 'mdi-chevron-right' }}
            </v-icon>
          </button>
        </section>

        <!-- Aviso informativo breve si intenta abrir una accion bloqueada -->
        <div
          v-if="toastMsg"
          class="bg-[#0B1C30] text-white rounded-2xl px-4 py-3 text-sm font-bold shadow-lg"
          role="status"
        >
          {{ toastMsg }}
        </div>
      </template>
    </main>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useSyncV2Store } from '@/store/syncV2'
import { buildRecentDays, fetchServiciosVentanaV2, formatYmdLocal } from '@/services/pwaV2Service'

const route = useRoute()
const router = useRouter()
const syncStore = useSyncV2Store()

const ot = ref(null)
const loading = ref(true)
const toastMsg = ref('')
const recentDays = buildRecentDays(3)
const selectedFecha = computed(() => String(route.query.fecha || formatYmdLocal()))

function showToast (msg) {
  toastMsg.value = msg
  setTimeout(() => {
    if (toastMsg.value === msg) toastMsg.value = ''
  }, 2600)
}

const webClosedNotices = computed(() => {
  if (!ot.value) return []
  const out = []
  for (const d of [...recentDays].reverse()) {
    const rep = ot.value.reports_ventana?.[d.ymd]
    if (rep && rep.estado === 'CERRADO_WEB') {
      out.push({ date: d.ymd, slash: d.slash })
    }
  }
  return out
})

function isSyncingAction (actionKey) {
  const idP = Number(route.params.id)
  return syncStore.outboxItems.some(
    (i) => Number(i.id_proyecto) === idP && i.action_key === actionKey && i.estado_sync === 'SINCRONIZANDO'
  )
}

function isQueuedAction (actionKey) {
  const idP = Number(route.params.id)
  return syncStore.outboxItems.some((i) => Number(i.id_proyecto) === idP && i.action_key === actionKey)
}

function formatTimeShort (val) {
  if (!val) return ''
  const s = String(val)
  if (/^\d{2}:\d{2}/.test(s)) return s.slice(0, 5)
  const d = new Date(s)
  if (Number.isNaN(d.getTime())) return ''
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

function badgeForAction (actionKey) {
  const idP = Number(route.params.id)
  const q = syncStore.outboxItems.find((i) => Number(i.id_proyecto) === idP && i.action_key === actionKey)
  if (q) {
    if (q.estado_sync === 'SINCRONIZANDO') {
      return { text: 'Subiendo...', icon: 'mdi-cloud-upload-outline', cls: 'bg-[#DBEAFE] text-[#00174B]' }
    }
    return { text: 'En cola', icon: 'mdi-clock-outline', cls: 'bg-[#FEF3C7] text-[#2F1500]' }
  }
  return null
}

const visibleActions = computed(() => {
  if (!ot.value) return []

  // Si es una oportunidad en Preventa Comercial (Estados 1, 2, 3), solo aplica ejecutar la Visita Tecnica a Terreno (SPEC-132 §B.2)
  if (ot.value.es_preventa_visita) {
    const syncing = isSyncingAction('visita_terreno')
    const closed = Boolean(ot.value.visita_cerrada) || (!syncing && isQueuedAction('visita_terreno'))
    return [
      {
        key: 'visita_terreno',
        title: 'Visita a Terreno (Preventa)',
        icon: 'mdi-clipboard-text-search-outline',
        conditional: true,
        locked: closed,
        badge: syncing
          ? badgeForAction('visita_terreno')
          : (closed
              ? { text: 'Cerrada', icon: 'mdi-lock-outline', cls: 'bg-slate-200 text-slate-700' }
              : (badgeForAction('visita_terreno') || { text: 'Requerida por Comercial', icon: 'mdi-alert-circle-outline', cls: 'bg-[#FEF3C7] text-[#92400E]' }))
      }
    ]
  }

  const repSel = ot.value.reports_ventana?.[selectedFecha.value]
  const reportWebClosed = repSel?.estado === 'CERRADO_WEB'
  const ultimoInicio = formatTimeShort(ot.value.viaje_estado?.ultimo_inicio?.fecha || ot.value.viaje_estado?.ultimo_inicio)
  const cargasCount = Number(ot.value.viaje_estado?.cargas_combustible_count || 0)

  const list = [
    {
      key: 'inicio_viaje',
      title: 'Inicio de Viaje',
      icon: 'mdi-truck-fast-outline',
      conditional: false,
      locked: false,
      badge: badgeForAction('inicio_viaje') || (ultimoInicio
        ? { text: `Último: ${ultimoInicio}`, icon: 'mdi-clock-outline', cls: 'bg-[#EEF1FA] text-[#161E70]' }
        : null)
    },
    {
      key: 'termino_viaje',
      title: 'Término de Viaje',
      icon: 'mdi-map-marker-check-outline',
      conditional: false,
      locked: false,
      badge: badgeForAction('termino_viaje')
    },
    {
      key: 'combustible',
      title: 'Carga de Combustible',
      icon: 'mdi-gas-pump-outline',
      conditional: false,
      locked: false,
      badge: badgeForAction('combustible') || (cargasCount > 0
        ? { text: `${cargasCount} ${cargasCount === 1 ? 'carga' : 'cargas'}`, icon: 'mdi-gas-pump-outline', cls: 'bg-[#EEF1FA] text-[#161E70]' }
        : null)
    },
    {
      key: 'report',
      title: 'Report Diario',
      icon: 'mdi-file-document-edit-outline',
      conditional: false,
      locked: reportWebClosed,
      badge: isSyncingAction('report')
        ? badgeForAction('report')
        : (reportWebClosed
            ? { text: 'Cerrado desde Web', icon: 'mdi-lock-outline', cls: 'bg-[#DBEAFE] text-[#00174B]' }
            : (repSel?.estado === 'ENVIADO_APP'
                ? { text: 'Enviado', icon: 'mdi-check-circle-outline', cls: 'bg-[#DCFCE7] text-[#002109]' }
                : (badgeForAction('report') || (repSel?.estado === 'EN_CURSO'
                    ? { text: 'Jornada iniciada · Completar', icon: 'mdi-clock-outline', cls: 'bg-[#FEF3C7] text-[#2F1500]' }
                    : null))))
    },
    {
      key: 'ast',
      title: 'AST — Análisis Seguro de Trabajo',
      icon: 'mdi-shield-check-outline',
      conditional: false,
      locked: false,
      badge: badgeForAction('ast') || (ot.value.ast_hoy?.completado
        ? { text: 'Enviado hoy', icon: 'mdi-check-circle-outline', cls: 'bg-[#DCFCE7] text-[#002109]' }
        : null)
    },
    {
      key: 'plan_izaje',
      title: 'Plan de Izaje & Rigging',
      icon: 'mdi-ruler-square',
      conditional: false,
      locked: false,
      badge: badgeForAction('plan_izaje') || (ot.value.plan_izaje_resumen?.firmado
        ? { text: 'Emitido', icon: 'mdi-check-decagram-outline', cls: 'bg-[#DCFCE7] text-[#002109]' }
        : null)
    }
  ]

  if (ot.value.tiene_visita_terreno) {
    const syncing = isSyncingAction('visita_terreno')
    const closed = Boolean(ot.value.visita_cerrada) || (!syncing && isQueuedAction('visita_terreno'))
    list.push({
      key: 'visita_terreno',
      title: 'Visita a Terreno',
      icon: 'mdi-clipboard-text-search-outline',
      conditional: true,
      locked: closed,
      badge: syncing
        ? badgeForAction('visita_terreno')
        : (closed
            ? { text: 'Cerrada', icon: 'mdi-lock-outline', cls: 'bg-slate-200 text-slate-700' }
            : badgeForAction('visita_terreno'))
    })
  }

  if (ot.value.tiene_acta_entrega) {
    const syncing = isSyncingAction('acta_entrega')
    const closed = Boolean(ot.value.acta_entrega_cerrada) || (!syncing && isQueuedAction('acta_entrega'))
    list.push({
      key: 'acta_entrega',
      title: 'Acta de Entrega',
      icon: 'mdi-handshake-outline',
      conditional: true,
      locked: closed,
      badge: syncing
        ? badgeForAction('acta_entrega')
        : (closed
            ? { text: 'Cerrada', icon: 'mdi-lock-outline', cls: 'bg-slate-200 text-slate-700' }
            : badgeForAction('acta_entrega'))
    })
  }

  if (ot.value.tiene_acta_retiro) {
    const syncing = isSyncingAction('acta_retiro')
    const closed = Boolean(ot.value.acta_retiro_cerrada) || (!syncing && isQueuedAction('acta_retiro'))
    list.push({
      key: 'acta_retiro',
      title: 'Acta de Retiro',
      icon: 'mdi-truck-check-outline',
      conditional: true,
      locked: closed,
      badge: syncing
        ? badgeForAction('acta_retiro')
        : (closed
            ? { text: 'Cerrada', icon: 'mdi-lock-outline', cls: 'bg-slate-200 text-slate-700' }
            : badgeForAction('acta_retiro'))
    })
  }

  return list
})

function ejecutarAccion (act) {
  if (!ot.value) return
  if (isSyncingAction(act.key)) {
    showToast('Este registro se está subiendo ahora mismo y no se puede tocar.')
    return
  }
  if (act.locked) {
    showToast(
      act.key === 'report'
        ? `El Report Diario del ${selectedFecha.value} ya fue cerrado desde Web.`
        : `${act.title} ya fue enviada y quedó cerrada.`
    )
    return
  }

  const idP = ot.value.id_proyecto
  switch (act.key) {
    case 'inicio_viaje':
      router.push(`/v2/ot/${idP}/viaje/inicio`)
      break
    case 'termino_viaje':
      router.push(`/v2/ot/${idP}/viaje/termino`)
      break
    case 'combustible':
      router.push(`/v2/ot/${idP}/combustible`)
      break
    case 'report':
      router.push({ path: `/v2/ot/${idP}/report`, query: { fecha: selectedFecha.value } })
      break
    case 'ast':
      router.push(`/v2/ot/${idP}/ast`)
      break
    case 'plan_izaje':
      router.push(`/v2/ot/${idP}/plan-izaje`)
      break
    case 'visita_terreno':
      router.push(`/v2/ot/${idP}/visita-terreno`)
      break
    case 'acta_entrega':
      router.push(`/v2/ot/${idP}/acta/entrega`)
      break
    case 'acta_retiro':
      router.push(`/v2/ot/${idP}/acta/retiro`)
      break
  }
}

onMounted(async () => {
  loading.value = true
  try {
    await syncStore.refreshState()
    const list = await fetchServiciosVentanaV2()
    ot.value = list.find((o) => Number(o.id_proyecto) === Number(route.params.id)) || null
  } finally {
    loading.value = false
  }
})
</script>
