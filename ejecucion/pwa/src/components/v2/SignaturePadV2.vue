<template>
  <div class="bg-white rounded-2xl border border-[#CBD5E1] p-4 flex flex-col gap-2.5">
    <div class="flex items-center justify-between gap-2">
      <span class="text-xs font-extrabold text-[#0B1C30]">
        {{ label }}
      </span>
      <button
        v-if="!disabled"
        type="button"
        class="inline-flex items-center gap-1 text-xs font-extrabold text-[#991B1B] px-2.5 py-1 rounded-lg bg-[#FEE2E2]"
        @click="clearSignature"
      >
        <v-icon size="14" color="#991B1B">mdi-eraser</v-icon>
        <span>Limpiar firma</span>
      </button>
    </div>

    <div class="relative border-2 border-[#94A3B8] rounded-2xl bg-white overflow-hidden">
      <canvas
        ref="canvasRef"
        height="150"
        class="w-full h-[150px] block cursor-crosshair"
        :class="{ 'opacity-60 pointer-events-none': disabled }"
        style="touch-action: none"
        @pointerdown="onPointerDown"
        @pointermove="onPointerMove"
        @pointerup="onPointerUp"
        @pointercancel="onPointerUp"
      />

      <div
        class="pointer-events-none absolute inset-x-6 bottom-3 border-t border-dashed border-[#94A3B8] pt-1 text-center text-[11px] font-semibold text-[#64748B]"
      >
        Firme aquí con el dedo
      </div>
    </div>
  </div>
</template>

<script setup>
import { onMounted, ref, watch } from 'vue'

const props = defineProps({
  modelValue: {
    type: Object,
    default: () => ({ blob: null, previewUrl: '', hasStroke: false })
  },
  label: { type: String, default: 'Firma en pantalla' },
  disabled: { type: Boolean, default: false }
})

const emit = defineEmits(['update:modelValue'])

const canvasRef = ref(null)
let isDrawing = false
let hasDrawn = false
let ctx = null

function initCanvasBackground () {
  const canvas = canvasRef.value
  if (!canvas) return
  const rect = canvas.getBoundingClientRect()
  if (rect.width > 0 && canvas.width !== Math.round(rect.width)) {
    canvas.width = Math.round(rect.width)
  }
  canvas.height = 150
  ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.strokeStyle = '#0B1C30'
  ctx.lineWidth = 2.5
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
}

onMounted(() => {
  initCanvasBackground()
  if (props.modelValue?.previewUrl && ctx && canvasRef.value) {
    const img = new Image()
    img.onload = () => {
      ctx.drawImage(img, 0, 0, canvasRef.value.width, canvasRef.value.height)
      hasDrawn = Boolean(props.modelValue?.hasStroke)
    }
    img.src = props.modelValue.previewUrl
  }
})

watch(
  () => props.modelValue?.hasStroke,
  (val) => {
    if (!val && hasDrawn) {
      hasDrawn = false
      initCanvasBackground()
    }
  }
)

function getCoords (event) {
  const canvas = canvasRef.value
  const rect = canvas.getBoundingClientRect()
  const scaleX = canvas.width / (rect.width || 1)
  const scaleY = canvas.height / (rect.height || 1)
  return {
    x: (event.clientX - rect.left) * scaleX,
    y: (event.clientY - rect.top) * scaleY
  }
}

function onPointerDown (event) {
  if (props.disabled) return
  const canvas = canvasRef.value
  if (!canvas) return
  if (!ctx) initCanvasBackground()
  if (canvas.setPointerCapture) {
    try {
      canvas.setPointerCapture(event.pointerId)
    } catch (_) {
      // ignore pointer capture error on unsupported devices
    }
  }
  isDrawing = true
  hasDrawn = true
  const { x, y } = getCoords(event)
  ctx.beginPath()
  ctx.moveTo(x, y)
}

function onPointerMove (event) {
  if (!isDrawing || props.disabled || !ctx) return
  const { x, y } = getCoords(event)
  ctx.lineTo(x, y)
  ctx.stroke()
}

function onPointerUp () {
  if (!isDrawing) return
  isDrawing = false
  if (!hasDrawn || !canvasRef.value) return
  const canvas = canvasRef.value
  const previewUrl = canvas.toDataURL('image/png')
  canvas.toBlob(
    (blob) => {
      emit('update:modelValue', {
        blob: blob || null,
        previewUrl,
        hasStroke: true
      })
    },
    'image/png'
  )
}

function clearSignature () {
  if (props.disabled) return
  hasDrawn = false
  initCanvasBackground()
  emit('update:modelValue', {
    blob: null,
    previewUrl: '',
    hasStroke: false
  })
}
</script>
