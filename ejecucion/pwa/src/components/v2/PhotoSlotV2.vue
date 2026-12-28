<template>
  <div class="flex flex-col gap-1.5">
    <div class="flex items-center justify-between gap-2">
      <span class="text-xs font-extrabold text-[#0B1C30]">
        {{ label }}
        <span v-if="required" class="text-[#991B1B]">*</span>
      </span>
      <span
        v-if="hasPhoto"
        class="text-[11px] font-extrabold text-[#006E2D] inline-flex items-center gap-1"
      >
        <v-icon size="14" color="#006E2D">mdi-check-circle</v-icon>
        Lista
      </span>
    </div>

    <!-- Vista previa con foto cargada -->
    <div
      v-if="hasPhoto"
      class="rounded-2xl border-2 border-[#006E2D] bg-[#F8FAFC] p-2.5 flex flex-col gap-2.5"
    >
      <div class="relative w-full h-44 rounded-xl overflow-hidden bg-slate-200 border border-[#CBD5E1]">
        <img
          :src="resolvedPreviewUrl"
          :alt="label"
          class="w-full h-full object-cover block"
        >
      </div>

      <div v-if="!disabled" class="flex items-center gap-2">
        <button
          type="button"
          class="flex-1 min-h-[42px] rounded-xl bg-white border border-[#94A3B8] text-xs font-extrabold text-[#0B1C30] inline-flex items-center justify-center gap-1.5"
          @click="capturePhoto"
        >
          <v-icon size="16" color="#161E70">mdi-camera-retake-outline</v-icon>
          <span>Rehacer</span>
        </button>
        <button
          type="button"
          class="min-h-[42px] px-3.5 rounded-xl bg-[#FEE2E2] border border-[#FCA5A5] text-xs font-extrabold text-[#991B1B] inline-flex items-center justify-center gap-1"
          @click="clearPhoto"
        >
          <v-icon size="16" color="#991B1B">mdi-delete-outline</v-icon>
          <span>Quitar</span>
        </button>
      </div>
    </div>

    <!-- Boton vacio de captura -->
    <button
      v-else
      type="button"
      :disabled="disabled || processing"
      class="w-full min-h-[88px] rounded-2xl bg-[#F8FAFC] border-2 border-dashed border-[#94A3B8] px-4 py-3 flex flex-col items-center justify-center gap-1.5 text-center disabled:opacity-50 active:scale-[0.99]"
      @click="capturePhoto"
    >
      <v-icon size="26" color="#161E70">
        {{ processing ? 'mdi-loading' : 'mdi-camera-outline' }}
      </v-icon>
      <span class="text-xs font-extrabold text-[#161E70]">
        {{ processing ? 'Procesando imagen...' : 'Tomar o adjuntar foto' }}
      </span>
      <span v-if="required" class="text-[11px] font-semibold text-[#464651]">
        Fotografía obligatoria
      </span>
    </button>

    <p v-if="errorMsg" class="text-[11px] font-bold text-[#991B1B]">
      {{ errorMsg }}
    </p>

    <CameraModalV2
      v-model="showCameraModal"
      :title="label || 'Fotografía de Respaldo'"
      @captured="processRawSource"
    />
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, ref } from 'vue'
import CameraModalV2 from '@/components/v2/CameraModalV2.vue'
import { comprimirImagenABlob } from '@/utils/pwaStorageHelper'
import { resolveBackendUrlV2 } from '@/services/pwaV2Service'

const props = defineProps({
  modelValue: {
    type: Object,
    default: () => ({ blob: null, previewUrl: '', id_doc: null })
  },
  label: { type: String, default: 'Fotografía' },
  required: { type: Boolean, default: false },
  disabled: { type: Boolean, default: false }
})

const emit = defineEmits(['update:modelValue'])

const showCameraModal = ref(false)
const processing = ref(false)
const errorMsg = ref('')
let ownedObjectUrl = ''

function revokeOwnedUrl () {
  if (ownedObjectUrl) {
    try {
      URL.revokeObjectURL(ownedObjectUrl)
    } catch (_) {
      // ignore revoke error
    }
    ownedObjectUrl = ''
  }
}

onBeforeUnmount(() => {
  revokeOwnedUrl()
})

const hasPhoto = computed(() => {
  const mv = props.modelValue
  return Boolean(mv && (mv.blob || mv.previewUrl || mv.id_doc))
})

const resolvedPreviewUrl = computed(() => {
  const mv = props.modelValue
  if (!mv) return ''
  if (mv.previewUrl) {
    if (mv.previewUrl.startsWith('blob:') || mv.previewUrl.startsWith('data:')) {
      return mv.previewUrl
    }
    return resolveBackendUrlV2(mv.previewUrl, 'storage')
  }
  if (mv.id_doc) return resolveBackendUrlV2(mv.id_doc, 'storage')
  return ''
})

async function processRawSource (source) {
  if (!source) return
  processing.value = true
  errorMsg.value = ''
  try {
    const blob = await comprimirImagenABlob(source, 1024, 0.72)
    if (!blob) {
      errorMsg.value = 'No se pudo procesar la fotografía.'
      return
    }
    revokeOwnedUrl()
    const previewUrl = URL.createObjectURL(blob)
    ownedObjectUrl = previewUrl
    emit('update:modelValue', {
      blob,
      previewUrl,
      id_doc: null
    })
  } catch (err) {
    errorMsg.value = err?.message || 'Error al comprimir la imagen.'
  } finally {
    processing.value = false
  }
}

function capturePhoto () {
  if (props.disabled || processing.value) return
  errorMsg.value = ''
  showCameraModal.value = true
}

function clearPhoto () {
  if (props.disabled) return
  revokeOwnedUrl()
  errorMsg.value = ''
  emit('update:modelValue', {
    blob: null,
    previewUrl: '',
    id_doc: null
  })
}
</script>
