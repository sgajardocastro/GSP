<template>
  <Teleport to="body">
    <div
      v-if="modelValue"
      data-gsp-camera-v2="true"
      role="dialog"
      aria-modal="true"
      :aria-label="title"
      class="fixed inset-0 z-[9999] bg-[#F4F6FA] text-[#0B1C30] flex flex-col justify-between select-none"
    >
      <!-- Cabecera Stitch Light -->
      <header class="bg-white border-b-2 border-[#CBD5E1] px-4 py-3 shadow-xs">
        <div class="max-w-md mx-auto flex items-center justify-between gap-2">
          <div class="min-w-0">
            <div class="text-[11px] font-extrabold uppercase tracking-wider text-[#161E70]">
              Captura Fotográfica
            </div>
            <h2 class="text-sm font-extrabold text-[#0B1C30] truncate">
              {{ title }}
            </h2>
          </div>

          <div class="flex items-center gap-2 shrink-0">
            <button
              v-if="cameraReady"
              type="button"
              class="min-h-[40px] px-3 rounded-xl bg-[#EEF1FA] border border-[#CBD5E1] text-xs font-extrabold text-[#161E70] inline-flex items-center gap-1.5 active:scale-[0.98]"
              @click="toggleFacingMode"
            >
              <v-icon size="16" color="#161E70">mdi-camera-flip-outline</v-icon>
              <span>Girar</span>
            </button>

            <button
              type="button"
              class="min-h-[40px] px-3 rounded-xl bg-white border-2 border-[#94A3B8] text-xs font-extrabold text-[#0B1C30] inline-flex items-center gap-1 active:scale-[0.98]"
              @click="closeModal"
            >
              <v-icon size="16" color="#0B1C30">mdi-close</v-icon>
              <span>Cerrar</span>
            </button>
          </div>
        </div>
      </header>

      <!-- Visor WebRTC en tarjeta Stitch Light -->
      <main class="flex-1 w-full max-w-md mx-auto px-4 py-3 flex flex-col items-center justify-center overflow-hidden">
        <div class="relative w-full h-full max-h-[64vh] rounded-2xl border-2 border-[#CBD5E1] bg-white shadow-sm overflow-hidden flex items-center justify-center">
          <video
            v-show="cameraReady && !cameraFallbackMsg"
            ref="videoRef"
            autoplay
            playsinline
            muted
            class="w-full h-full object-contain bg-[#0B1C30]/5"
          />

          <div
            v-if="startingCamera"
            class="p-6 flex flex-col items-center justify-center gap-2.5 text-center"
          >
            <span class="w-7 h-7 rounded-full border-3 border-[#161E70] border-t-transparent animate-spin" />
            <p class="text-xs font-extrabold text-[#0B1C30]">
              Activando cámara del dispositivo...
            </p>
          </div>

          <div
            v-else-if="cameraFallbackMsg"
            class="p-6 flex flex-col items-center justify-center gap-3 text-center max-w-xs"
          >
            <div class="w-12 h-12 rounded-2xl bg-[#EEF1FA] border border-[#CBD5E1] flex items-center justify-center">
              <v-icon size="26" color="#161E70">mdi-image-plus-outline</v-icon>
            </div>
            <p class="text-sm font-extrabold text-[#0B1C30] leading-snug">
              {{ cameraFallbackMsg }}
            </p>
            <p class="text-xs font-semibold text-[#464651] leading-relaxed">
              Usa el botón inferior para adjuntar una fotografía desde tu galería o archivos sin perder los datos del formulario.
            </p>
          </div>
        </div>
      </main>

      <!-- Pie de acciones Stitch Light -->
      <footer class="bg-white border-t-2 border-[#CBD5E1] px-4 py-3.5 pb-safe">
        <div class="max-w-md mx-auto flex flex-col gap-2.5">
          <button
            v-if="cameraReady && !cameraFallbackMsg"
            type="button"
            class="w-full min-h-[52px] rounded-2xl bg-[#161E70] hover:bg-[#0F1554] text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-sm active:scale-[0.99]"
            @click="captureFrame"
          >
            <v-icon size="20" color="#FFFFFF">mdi-camera</v-icon>
            <span>Capturar Fotografía</span>
          </button>

          <button
            type="button"
            class="w-full min-h-[48px] rounded-2xl bg-[#F4F6FA] hover:bg-[#E2E8F0] border-2 border-[#CBD5E1] text-[#0B1C30] text-xs font-extrabold inline-flex items-center justify-center gap-2 active:scale-[0.99]"
            @click="openGalleryPicker"
          >
            <v-icon size="18" color="#161E70">mdi-folder-image</v-icon>
            <span>Adjuntar desde Galería o Archivos</span>
          </button>

          <input
            ref="galleryInputRef"
            type="file"
            accept="image/*"
            data-bypass-inapp="true"
            class="hidden"
            @change="onGalleryFileSelected"
          >
        </div>
      </footer>
    </div>
  </Teleport>
</template>

<script setup>
import { onBeforeUnmount, ref, watch } from 'vue'

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  title: { type: String, default: 'Fotografía de Respaldo' }
})

const emit = defineEmits(['update:modelValue', 'captured'])

const videoRef = ref(null)
const galleryInputRef = ref(null)
const startingCamera = ref(false)
const cameraReady = ref(false)
const cameraFallbackMsg = ref('')
const facingMode = ref('environment')
let activeStream = null

function stopStream () {
  if (activeStream) {
    try {
      activeStream.getTracks().forEach((t) => t.stop())
    } catch (_) {
      // ignore track stop error
    }
    activeStream = null
  }
  cameraReady.value = false
}

async function startCamera () {
  stopStream()
  cameraFallbackMsg.value = ''

  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    cameraFallbackMsg.value = 'Cámara directa no disponible en este navegador.'
    return
  }

  startingCamera.value = true
  try {
    let stream = null
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: facingMode.value },
          width: { ideal: 1280 },
          height: { ideal: 960 }
        },
        audio: false
      })
    } catch (_) {
      stream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: false
      })
    }

    activeStream = stream
    if (videoRef.value) {
      videoRef.value.srcObject = stream
      await videoRef.value.play().catch(() => {})
    }
    cameraReady.value = true
  } catch (_) {
    cameraFallbackMsg.value = 'Permiso de cámara no habilitado o cámara en uso.'
  } finally {
    startingCamera.value = false
  }
}

function toggleFacingMode () {
  facingMode.value = facingMode.value === 'environment' ? 'user' : 'environment'
  startCamera()
}

function captureFrame () {
  const video = videoRef.value
  if (!video || !video.videoWidth || !video.videoHeight) {
    openGalleryPicker()
    return
  }
  const canvas = document.createElement('canvas')
  canvas.width = video.videoWidth
  canvas.height = video.videoHeight
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
  canvas.toBlob(
    (blob) => {
      stopStream()
      emit('update:modelValue', false)
      if (blob) {
        emit('captured', blob)
      }
    },
    'image/jpeg',
    0.85
  )
}

function openGalleryPicker () {
  if (!galleryInputRef.value) return
  galleryInputRef.value.value = ''
  galleryInputRef.value.click()
}

function onGalleryFileSelected (event) {
  const file = event.target?.files?.[0]
  if (!file) return
  stopStream()
  emit('update:modelValue', false)
  emit('captured', file)
}

function closeModal () {
  stopStream()
  emit('update:modelValue', false)
}

watch(
  () => props.modelValue,
  (isOpen) => {
    if (isOpen) {
      startCamera()
    } else {
      stopStream()
    }
  }
)

onBeforeUnmount(() => {
  stopStream()
})
</script>
