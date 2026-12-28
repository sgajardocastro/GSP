<template>
  <div class="min-h-screen bg-[#F4F6FA] text-[#0B1C30] flex flex-col">
    <!-- Barra superior fija Stitch Light -->
    <header class="sticky top-0 z-30 bg-white border-b-2 border-[#CBD5E1] px-4 py-3">
      <div class="max-w-md mx-auto flex flex-col gap-2">
        <div class="flex items-center justify-between gap-2">
          <button
            type="button"
            class="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-xl bg-white border-2 border-[#94A3B8] text-xs font-extrabold text-[#0B1C30] active:scale-[0.99]"
            @click="$emit('back')"
          >
            <v-icon size="18" color="#0B1C30">mdi-arrow-left</v-icon>
            <span>Volver a OT</span>
          </button>

          <div class="flex items-center gap-1.5 min-w-0 flex-wrap justify-end">
            <span
              v-if="ot && (ot.code || ot.plate)"
              class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#EEF1FA] border border-[#CBD5E1] text-[11px] font-extrabold text-[#161E70] font-mono truncate max-w-[190px]"
            >
              <span v-if="ot.code">{{ ot.code }}</span>
              <span v-if="ot.code && ot.plate" class="text-[#94A3B8]">·</span>
              <span v-if="ot.plate">{{ ot.plate }}</span>
            </span>

            <span
              v-if="fechaBadge"
              class="px-2.5 py-1 rounded-lg bg-[#161E70] text-white text-[11px] font-extrabold tabular-nums shrink-0"
            >
              {{ fechaBadge }}
            </span>
          </div>
        </div>

        <div class="min-w-0">
          <h1 class="text-lg font-extrabold text-[#0B1C30] leading-tight truncate">
            {{ title }}
          </h1>
          <p
            v-if="subtitle"
            class="text-xs font-semibold text-[#464651] mt-0.5 truncate"
          >
            {{ subtitle }}
          </p>
        </div>
      </div>
    </header>

    <!-- Contenido principal -->
    <main class="flex-1 w-full max-w-md mx-auto px-4 py-4 flex flex-col gap-4 pb-6">
      <!-- Aviso azul: sincronizando ahora -->
      <div
        v-if="isUploadingLocked"
        role="status"
        class="rounded-2xl bg-[#DBEAFE] border-2 border-[#2563EB] p-3.5 flex items-start gap-2.5 text-[#00174B]"
      >
        <v-icon size="20" color="#2563EB" class="shrink-0 mt-0.5">mdi-cloud-upload-outline</v-icon>
        <div class="text-xs font-extrabold leading-snug">
          Subiendo ahora al servidor · No editable durante el envío
        </div>
      </div>

      <!-- Aviso azul: solo lectura -->
      <div
        v-else-if="readonly"
        role="status"
        class="rounded-2xl bg-[#DBEAFE] border-2 border-[#2563EB] p-3.5 flex items-start gap-2.5 text-[#00174B]"
      >
        <v-icon size="20" color="#2563EB" class="shrink-0 mt-0.5">mdi-lock-outline</v-icon>
        <div class="text-xs font-extrabold leading-snug">
          {{ readonlyMessage || 'Registro cerrado en modo solo lectura' }}
        </div>
      </div>

      <!-- Aviso ambar/rojo: existe registro en cola -->
      <div
        v-else-if="hasExistingQueued"
        role="status"
        :class="queuedError
          ? 'rounded-2xl bg-[#FEE2E2] border border-[#DC2626] p-3.5 flex flex-col gap-2 text-[#991B1B]'
          : 'rounded-2xl bg-[#FEF3C7] border border-[#D97706] p-3.5 flex flex-col gap-2 text-[#904D00]'"
      >
        <div class="flex items-start gap-2.5">
          <v-icon size="20" :color="queuedError ? '#DC2626' : '#904D00'" class="shrink-0 mt-0.5">
            {{ queuedError ? 'mdi-alert-circle-outline' : 'mdi-clock-outline' }}
          </v-icon>
          <div class="text-xs font-bold leading-snug">
            <template v-if="queuedError">
              Error al sincronizar: {{ queuedError }}. Si guardas nuevamente, reemplazará el registro pendiente.
            </template>
            <template v-else-if="!syncStore.isOnline">
              Sin señal · Este registro está guardado en cola y se enviará al recuperar conexión. Si guardas nuevamente, reemplazará al pendiente.
            </template>
            <template v-else>
              Pendiente en cola de envío. Si lo guardas nuevamente, reemplazará al registro pendiente.
            </template>
          </div>
        </div>
        <button
          v-if="syncStore.isOnline && !syncStore.isSyncing"
          type="button"
          class="self-start min-h-[34px] px-3 rounded-xl bg-white border border-current text-xs font-extrabold active:scale-[0.98]"
          @click="syncStore.runSync()"
        >
          Reintentar envío ahora
        </button>
      </div>

      <slot />
    </main>

    <!-- Barra inferior sticky en flujo (nunca tapa el ultimo campo) -->
    <footer
      v-if="!readonly"
      class="sticky bottom-0 z-30 bg-white border-t-2 border-[#CBD5E1] px-4 py-3 pb-safe shrink-0"
    >
      <div class="max-w-md mx-auto flex items-center">
        <button
          type="button"
          :disabled="submitting || savingDraft || isUploadingLocked"
          class="w-full min-h-[52px] px-5 rounded-2xl bg-[#161E70] text-white text-sm font-extrabold flex items-center justify-center gap-2 disabled:opacity-50 active:scale-[0.99]"
          @click="onPrimaryClick"
        >
          <span
            v-if="submitting"
            class="w-4 h-4 rounded-full border-2 border-white border-t-transparent animate-spin"
            aria-hidden="true"
          />
          <span>{{ submitting ? 'Enviando...' : submitLabel }}</span>
        </button>
      </div>
    </footer>

    <!-- Modal confirmacion de reemplazo en cola -->
    <div
      v-if="showConfirmModal"
      role="dialog"
      aria-modal="true"
      class="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
    >
      <div class="bg-white rounded-2xl border border-[#CBD5E1] p-5 max-w-sm w-full shadow-xl flex flex-col gap-4">
        <div class="flex items-start gap-2.5">
          <v-icon size="24" color="#E8681A" class="shrink-0">mdi-alert-circle-outline</v-icon>
          <div>
            <h2 class="text-base font-extrabold text-[#0B1C30]">
              Confirmar actualización en cola
            </h2>
            <p class="text-xs font-semibold text-[#464651] mt-1 leading-relaxed">
              Este registro está pendiente de envío. ¿Deseas reemplazarlo en la cola con estas correcciones?
            </p>
          </div>
        </div>

        <div class="flex items-center gap-2.5 pt-1">
          <button
            type="button"
            class="flex-1 min-h-[46px] rounded-xl bg-white border border-[#94A3B8] text-xs font-extrabold text-[#0B1C30]"
            @click="showConfirmModal = false"
          >
            Cancelar
          </button>
          <button
            type="button"
            class="flex-1 min-h-[46px] rounded-xl bg-[#161E70] text-white text-xs font-extrabold"
            @click="confirmOverwrite"
          >
            Sí, actualizar en cola
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref } from 'vue'
import { useSyncV2Store } from '@/store/syncV2'

const syncStore = useSyncV2Store()

const props = defineProps({
  title: { type: String, required: true },
  subtitle: { type: String, default: '' },
  ot: { type: Object, default: null },
  fechaBadge: { type: String, default: '' },
  readonly: { type: Boolean, default: false },
  readonlyMessage: { type: String, default: '' },
  isUploadingLocked: { type: Boolean, default: false },
  hasExistingQueued: { type: Boolean, default: false },
  queuedError: { type: String, default: '' },
  savingDraft: { type: Boolean, default: false },
  submitting: { type: Boolean, default: false },
  submitLabel: { type: String, default: 'Guardar registro' },
  hideDraftButton: { type: Boolean, default: true }
})

const emit = defineEmits(['back', 'save-draft', 'submit'])

const showConfirmModal = ref(false)

function onPrimaryClick () {
  if (props.readonly || props.isUploadingLocked || props.submitting) return
  if (props.hasExistingQueued) {
    showConfirmModal.value = true
    return
  }
  emit('submit')
}

function confirmOverwrite () {
  showConfirmModal.value = false
  emit('submit')
}
</script>
