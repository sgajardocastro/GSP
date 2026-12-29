<template>
  <Teleport to="body">
    <div
      v-if="modelValue"
      data-gsp-qr-v2="true"
      role="dialog"
      aria-modal="true"
      :aria-label="titulo"
      class="fixed inset-0 z-[9999] bg-[#F4F6FA] text-[#0B1C30] flex flex-col justify-between select-none"
    >
      <!-- Cabecera Stitch Light -->
      <header class="bg-white border-b-2 border-[#CBD5E1] px-4 py-3 shadow-xs">
        <div class="max-w-md mx-auto flex items-center justify-between gap-2">
          <div class="min-w-0">
            <div class="text-[11px] font-extrabold uppercase tracking-wider text-[#161E70]">
              {{ titulo }}
            </div>
            <p class="text-xs font-semibold text-[#464651] truncate">
              {{ subtitulo }}
            </p>
          </div>

          <button
            type="button"
            class="min-h-[40px] px-3 rounded-xl bg-white border-2 border-[#94A3B8] text-xs font-extrabold text-[#0B1C30] inline-flex items-center gap-1 shrink-0 active:scale-[0.98]"
            @click="closeModal"
          >
            <v-icon size="16" color="#0B1C30">mdi-close</v-icon>
            <span>Cerrar</span>
          </button>
        </div>
      </header>

      <!-- Visor QR en tarjeta Stitch Light -->
      <main class="flex-1 w-full max-w-md mx-auto px-4 py-3 flex flex-col items-center justify-center gap-3 overflow-hidden">
        <div class="relative w-full h-full max-h-[54vh] rounded-2xl border-2 border-[#CBD5E1] bg-white shadow-sm overflow-hidden flex items-center justify-center">
          <div v-if="cameraActive && !cameraError" class="absolute inset-0">
            <QrStream
              :paused="paused"
              class="w-full h-full object-cover"
              @decode="onDecode"
              @init="onInit"
            />
          </div>

          <div
            v-else
            class="p-6 flex flex-col items-center justify-center gap-2.5 text-center max-w-xs"
          >
            <div class="w-12 h-12 rounded-2xl bg-[#EEF1FA] border border-[#CBD5E1] flex items-center justify-center">
              <v-icon size="26" color="#161E70">mdi-qrcode-scan</v-icon>
            </div>
            <p class="text-sm font-extrabold text-[#0B1C30] leading-snug">
              {{ cameraError || 'Cámara en pausa' }}
            </p>
            <p class="text-xs font-semibold text-[#464651]">
              Puedes digitar o disparar el código con lector láser en el campo inferior.
            </p>
            <button
              type="button"
              class="min-h-[40px] px-4 rounded-xl bg-[#EEF1FA] border border-[#CBD5E1] text-xs font-extrabold text-[#161E70]"
              @click="restartCamera"
            >
              Reintentar cámara
            </button>
          </div>

          <!-- Marco guia de lectura -->
          <div
            v-if="cameraActive && !cameraError"
            class="relative w-56 h-56 rounded-2xl border-2 border-[#161E70] bg-white/10 pointer-events-none flex items-end justify-center pb-2"
          >
            <span class="px-2.5 py-0.5 rounded-full bg-white/95 text-[#161E70] text-[10px] font-extrabold uppercase tracking-wider shadow-xs">
              Enfoque QR o Código
            </span>
          </div>

          <!-- Aviso de lectura exitosa -->
          <div
            v-if="lastReadBanner"
            class="absolute top-3 inset-x-3 rounded-xl bg-[#DCFCE7] border border-[#16A34A] px-3 py-2 text-xs font-extrabold text-[#166534] flex items-center gap-1.5 shadow-sm"
          >
            <v-icon size="16" color="#166534">mdi-check-circle</v-icon>
            <span class="truncate">Leído: {{ lastReadBanner }}</span>
          </div>
        </div>
      </main>

      <!-- Entrada manual / Pistola HID Stitch Light -->
      <footer class="bg-white border-t-2 border-[#CBD5E1] px-4 py-3.5 pb-safe">
        <div class="max-w-md mx-auto flex flex-col gap-2">
          <label class="text-[11px] font-extrabold uppercase tracking-wider text-[#464651]">
            Lector Pistola HID o Ingreso Manual
          </label>
          <div class="flex items-center gap-2">
            <input
              ref="manualInputRef"
              v-model="manualCode"
              type="text"
              placeholder="Ej: FILT-00373 o GSP:OT:12"
              class="flex-1 min-h-[46px] rounded-xl bg-[#F4F6FA] border-2 border-[#CBD5E1] focus:border-[#161E70] px-3.5 text-sm font-bold text-[#0B1C30] font-mono outline-none"
              @keyup.enter="submitManual"
            >
            <button
              type="button"
              class="min-h-[46px] px-4 rounded-xl bg-[#161E70] text-white text-xs font-extrabold shrink-0 active:scale-[0.98]"
              @click="submitManual"
            >
              Confirmar
            </button>
          </div>
        </div>
      </footer>
    </div>
  </Teleport>
</template>

<script setup>
import { nextTick, ref, watch } from 'vue'
import { QrStream } from 'vue3-qr-reader'

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  titulo: { type: String, default: 'Escáner QR y Código de Barras' },
  subtitulo: { type: String, default: 'Enfoque el código o ingréselo abajo' },
  continuous: { type: Boolean, default: false }
})

const emit = defineEmits(['update:modelValue', 'scan'])

const manualInputRef = ref(null)
const manualCode = ref('')
const cameraActive = ref(true)
const paused = ref(false)
const cameraError = ref('')
const lastReadBanner = ref('')

async function onInit (promise) {
  cameraError.value = ''
  try {
    await promise
  } catch {
    cameraError.value = 'Permiso de cámara no disponible en este navegador.'
    cameraActive.value = false
  }
}

function handleCode (raw) {
  const clean = String(raw || '').trim()
  if (!clean) return
  lastReadBanner.value = clean
  emit('scan', clean)
  if (props.continuous) {
    paused.value = true
    setTimeout(() => {
      paused.value = false
      lastReadBanner.value = ''
    }, 900)
  } else {
    closeModal()
  }
}

function onDecode (result) {
  if (paused.value || !result) return
  handleCode(result)
}

function submitManual () {
  const clean = manualCode.value.trim()
  if (!clean) return
  manualCode.value = ''
  handleCode(clean)
}

function restartCamera () {
  cameraError.value = ''
  cameraActive.value = false
  nextTick(() => {
    cameraActive.value = true
    paused.value = false
  })
}

function closeModal () {
  paused.value = true
  lastReadBanner.value = ''
  emit('update:modelValue', false)
}

watch(
  () => props.modelValue,
  (open) => {
    if (open) {
      cameraError.value = ''
      cameraActive.value = true
      paused.value = false
      lastReadBanner.value = ''
      nextTick(() => {
        manualInputRef.value?.focus?.()
      })
    } else {
      paused.value = true
    }
  }
)
</script>
