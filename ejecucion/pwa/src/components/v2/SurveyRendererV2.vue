<template>
  <div class="flex flex-col gap-3">
    <div
      v-if="!segmentos.length"
      class="bg-white rounded-2xl border border-[#CBD5E1] p-5 text-center text-xs font-bold text-[#464651]"
    >
      No hay segmentos configurados en esta plantilla.
    </div>

    <section
      v-for="(seg, sIdx) in segmentos"
      :key="`seg-${sIdx}`"
      class="bg-white rounded-2xl border border-[#CBD5E1] overflow-hidden shadow-sm"
    >
      <!-- Cabecera de segmento -->
      <button
        type="button"
        class="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left bg-white active:bg-[#F8FAFC] transition-colors"
        @click="toggleSegment(sIdx)"
      >
        <div class="min-w-0 flex-1">
          <h2 class="text-sm font-extrabold text-[#0B1C30] leading-snug">
            {{ seg.label || `Sección ${sIdx + 1}` }}
          </h2>
        </div>

        <div class="flex items-center gap-2 shrink-0">
          <span
            class="px-2.5 py-1 rounded-full text-[11px] font-extrabold tabular-nums border"
            :class="segmentStats(seg).complete
              ? 'bg-[#DCFCE7] text-[#166534] border-[#86EFAC]'
              : 'bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]'"
          >
            {{ segmentStats(seg).completed }} / {{ segmentStats(seg).required }}
          </span>
          <v-icon size="20" color="#464651">
            {{ isSegmentOpen(sIdx) ? 'mdi-chevron-up' : 'mdi-chevron-down' }}
          </v-icon>
        </div>
      </button>

      <!-- Cuerpo de atributos -->
      <div
        v-show="isSegmentOpen(sIdx)"
        class="px-4 pb-4 pt-2 border-t border-[#E2E8F0] flex flex-col gap-4"
      >
        <div
          v-for="(attr, aIdx) in (seg.attributes || [])"
          :id="fieldDomId(sIdx, aIdx)"
          :key="`attr-${sIdx}-${aIdx}`"
          class="flex flex-col gap-1.5"
        >
          <!-- 1. Divisor newLine -->
          <hr
            v-if="attr.type === 'newLine'"
            class="border-[#E2E8F0] my-1"
          >

          <!-- 2. Subtítulos labelLine / labelLineH1..H5 -->
          <div
            v-else-if="isLabelLineType(attr.type)"
            class="pt-1"
          >
            <p class="font-extrabold text-xs uppercase tracking-wide text-[#161E70]">
              {{ attr.text || attr.label }}
            </p>
          </div>

          <!-- 3. textField con roles: ['SYSTEM'] (solo lectura informativo) -->
          <div
            v-else-if="attr.type === 'textField' && isSystemAttr(attr)"
            class="bg-[#F4F6FA] border border-[#CBD5E1] rounded-xl p-3"
          >
            <div class="text-[11px] font-bold uppercase tracking-wide text-[#464651]">
              {{ attr.label }}
            </div>
            <div class="text-sm font-extrabold text-[#0B1C30] mt-0.5 break-words">
              {{ attr.default !== undefined && attr.default !== null && String(attr.default).trim() !== '' ? attr.default : '—' }}
            </div>
          </div>

          <!-- 4. textField editable -->
          <template v-else-if="attr.type === 'textField'">
            <label class="text-xs font-extrabold text-[#0B1C30]">
              {{ attr.label }}
              <span v-if="attr.nullable === false" class="text-[#991B1B]">*</span>
            </label>
            <input
              v-model="attr.default"
              type="text"
              :disabled="disabled"
              :placeholder="attr.placeholder || 'Ingrese respuesta'"
              class="w-full bg-white border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl min-h-[48px] px-3.5 text-sm font-bold text-[#0B1C30] outline-none disabled:bg-[#F4F6FA] disabled:text-[#464651]"
            >
          </template>

          <!-- 5. number / decimal -->
          <template v-else-if="attr.type === 'number' || attr.type === 'decimal'">
            <label class="text-xs font-extrabold text-[#0B1C30]">
              {{ attr.label }}
              <span v-if="attr.nullable === false" class="text-[#991B1B]">*</span>
            </label>
            <input
              v-model="attr.default"
              type="number"
              :inputmode="attr.type === 'decimal' ? 'decimal' : 'numeric'"
              :step="attr.type === 'decimal' ? decimalStep(attr) : '1'"
              :disabled="disabled"
              placeholder="0"
              class="w-full bg-white border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl min-h-[48px] px-3.5 text-sm font-bold text-[#0B1C30] tabular-nums outline-none disabled:bg-[#F4F6FA] disabled:text-[#464651]"
            >
          </template>

          <!-- 6. datePicker -->
          <template v-else-if="attr.type === 'datePicker'">
            <label class="text-xs font-extrabold text-[#0B1C30]">
              {{ attr.label }}
              <span v-if="attr.nullable === false" class="text-[#991B1B]">*</span>
            </label>
            <input
              v-model="attr.default"
              type="date"
              :disabled="disabled"
              class="w-full bg-white border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl min-h-[48px] px-3.5 text-sm font-bold text-[#0B1C30] outline-none disabled:bg-[#F4F6FA] disabled:text-[#464651]"
            >
          </template>

          <!-- 7. dateHourPicker -->
          <template v-else-if="attr.type === 'dateHourPicker'">
            <label class="text-xs font-extrabold text-[#0B1C30]">
              {{ attr.label }}
              <span v-if="attr.nullable === false" class="text-[#991B1B]">*</span>
            </label>
            <input
              v-model="attr.default"
              type="datetime-local"
              :disabled="disabled"
              class="w-full bg-white border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl min-h-[48px] px-3.5 text-sm font-bold text-[#0B1C30] outline-none disabled:bg-[#F4F6FA] disabled:text-[#464651]"
            >
          </template>

          <!-- 8. textArea -->
          <template v-else-if="attr.type === 'textArea'">
            <label class="text-xs font-extrabold text-[#0B1C30]">
              {{ attr.label }}
              <span v-if="attr.nullable === false" class="text-[#991B1B]">*</span>
            </label>
            <textarea
              v-model="attr.default"
              rows="3"
              :disabled="disabled"
              :placeholder="attr.placeholder || 'Escriba observaciones...'"
              class="w-full bg-white border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl p-3.5 text-sm font-bold text-[#0B1C30] outline-none disabled:bg-[#F4F6FA] disabled:text-[#464651]"
            />
          </template>

          <!-- 9. comboBox -->
          <template v-else-if="attr.type === 'comboBox'">
            <label class="text-xs font-extrabold text-[#0B1C30]">
              {{ attr.values?.quest || attr.label }}
              <span v-if="attr.nullable === false" class="text-[#991B1B]">*</span>
            </label>
            <select
              :value="attr.values?.selected ?? ''"
              :disabled="disabled"
              class="w-full bg-white border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl min-h-[48px] px-3.5 text-sm font-bold text-[#0B1C30] outline-none disabled:bg-[#F4F6FA] disabled:text-[#464651]"
              @change="onComboChange(attr, $event.target.value)"
            >
              <option value="" disabled>
                Seleccione una opción...
              </option>
              <option
                v-for="opt in (attr.values?.options || [])"
                :key="opt.value ?? opt.id"
                :value="opt.value ?? opt.id"
              >
                {{ opt.label ?? opt.value ?? opt.id }}
              </option>
            </select>
          </template>

          <!-- 10. checkList -->
          <div
            v-else-if="attr.type === 'checkList'"
            class="flex flex-col gap-3"
          >
            <div
              v-if="attr.label"
              class="text-xs font-extrabold text-[#0B1C30]"
            >
              {{ attr.label }}
              <span v-if="attr.nullable === false" class="text-[#991B1B]">*</span>
            </div>

            <div
              v-for="(item, cIdx) in (attr.checkBoby || [])"
              :key="item.id ?? cIdx"
              class="rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] p-3 flex flex-col gap-2.5"
            >
              <div class="text-xs font-extrabold text-[#0B1C30] leading-snug">
                {{ item.label }}
                <span v-if="item.nullable !== true" class="text-[#991B1B]">*</span>
              </div>

              <div class="flex flex-wrap gap-2">
                <button
                  v-for="opt in resolveCheckOptions(item.options)"
                  :key="opt.val"
                  type="button"
                  :disabled="disabled"
                  class="flex-1 min-w-[72px] min-h-[42px] px-3 rounded-xl border-2 text-xs font-extrabold transition-colors disabled:opacity-60"
                  :class="optionButtonClass(item.default, opt.val)"
                  @click="selectCheckItem(attr, item, opt.val)"
                >
                  {{ opt.label }}
                </button>
              </div>

              <textarea
                v-if="item.obs !== undefined"
                v-model="item.obs"
                rows="2"
                :disabled="disabled"
                placeholder="Observación (opcional)..."
                class="w-full bg-white border border-[#CBD5E1] focus:border-[#161E70] rounded-xl p-2.5 text-xs font-semibold text-[#0B1C30] outline-none disabled:bg-[#F4F6FA]"
              />
            </div>
          </div>

          <!-- 11. photoCheck -->
          <div
            v-else-if="attr.type === 'photoCheck'"
            class="rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] p-3.5 flex flex-col gap-3"
          >
            <div class="text-xs font-extrabold text-[#0B1C30] leading-snug">
              {{ attr.label }}
              <span v-if="attr.nullable === false" class="text-[#991B1B]">*</span>
            </div>

            <div class="flex flex-wrap gap-2">
              <button
                v-for="opt in resolveCheckOptions(attr.options, ['SI', 'NO'])"
                :key="opt.val"
                type="button"
                :disabled="disabled"
                class="flex-1 min-w-[84px] min-h-[44px] px-3 rounded-xl border-2 text-xs font-extrabold transition-colors disabled:opacity-60"
                :class="optionButtonClass(attr.default, opt.val)"
                @click="attr.default = opt.val"
              >
                {{ opt.label }}
              </button>
            </div>

            <input
              v-model="attr.obs"
              type="text"
              :disabled="disabled"
              placeholder="Observación (opcional)"
              class="w-full bg-white border border-[#CBD5E1] focus:border-[#161E70] rounded-xl min-h-[42px] px-3 text-xs font-semibold text-[#0B1C30] outline-none disabled:bg-[#F4F6FA]"
            >

            <!-- Slots de fotos de evidencia en photoCheck -->
            <div
              v-if="(attr.galeria || []).length > 0"
              class="flex flex-col gap-2.5"
            >
              <div
                v-for="(_, gIdx) in attr.galeria"
                :key="`pc-${sIdx}-${aIdx}-${gIdx}`"
                class="bg-white rounded-xl border border-[#CBD5E1] p-2.5 flex flex-col gap-2"
              >
                <PhotoSlotV2
                  :model-value="getPhotoSlotModel(sIdx, aIdx, gIdx, attr)"
                  :label="`Evidencia ${gIdx + 1}`"
                  :disabled="disabled"
                  @update:model-value="onPhotoSlotUpdate(sIdx, aIdx, gIdx, attr, $event)"
                />
                <button
                  v-if="!disabled"
                  type="button"
                  class="self-end text-[11px] font-extrabold text-[#991B1B] px-2.5 py-1 rounded-lg bg-[#FEE2E2]"
                  @click="removeGallerySlot(sIdx, aIdx, gIdx, attr)"
                >
                  Eliminar espacio de foto
                </button>
              </div>
            </div>

            <button
              v-if="!disabled"
              type="button"
              class="self-start inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl bg-white border-2 border-[#161E70] text-xs font-extrabold text-[#161E70] active:scale-[0.99]"
              @click="addGallerySlot(sIdx, aIdx, attr)"
            >
              <v-icon size="16" color="#161E70">mdi-camera-plus-outline</v-icon>
              <span>+ Foto evidencia</span>
            </button>
          </div>

          <!-- 12. photoCapture -->
          <div
            v-else-if="attr.type === 'photoCapture'"
            class="rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] p-3.5 flex flex-col gap-3"
          >
            <div class="flex items-center justify-between gap-2">
              <span class="text-xs font-extrabold text-[#0B1C30]">
                {{ attr.label }}
                <span v-if="attr.nullable === false" class="text-[#991B1B]">*</span>
              </span>
              <span class="text-[11px] font-bold text-[#464651] tabular-nums">
                Máx. {{ attr.maxFotos || 3 }}
              </span>
            </div>

            <div class="grid grid-cols-1 gap-2.5">
              <div
                v-for="gIdx in photoCaptureSlotCount(attr)"
                :key="`cap-${sIdx}-${aIdx}-${gIdx - 1}`"
                class="bg-white rounded-xl border border-[#CBD5E1] p-2.5"
              >
                <PhotoSlotV2
                  :model-value="getPhotoSlotModel(sIdx, aIdx, gIdx - 1, attr)"
                  :label="`Fotografía ${gIdx}`"
                  :required="attr.nullable === false && gIdx <= (attr.obligatorioFotos || 1)"
                  :disabled="disabled"
                  @update:model-value="onPhotoSlotUpdate(sIdx, aIdx, gIdx - 1, attr, $event)"
                />
              </div>
            </div>

            <button
              v-if="!disabled && photoCaptureSlotCount(attr) < (attr.maxFotos || 3)"
              type="button"
              class="self-start inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl bg-white border border-[#94A3B8] text-xs font-extrabold text-[#0B1C30]"
              @click="addGallerySlot(sIdx, aIdx, attr)"
            >
              <v-icon size="16" color="#161E70">mdi-camera-plus-outline</v-icon>
              <span>+ Agregar fotografía</span>
            </button>

            <input
              v-if="attr.obs !== undefined"
              v-model="attr.obs"
              type="text"
              :disabled="disabled"
              placeholder="Observación de fotografías (opcional)"
              class="w-full bg-white border border-[#CBD5E1] focus:border-[#161E70] rounded-xl min-h-[42px] px-3 text-xs font-semibold text-[#0B1C30] outline-none disabled:bg-[#F4F6FA]"
            >
          </div>

          <!-- 13. geoLocation -->
          <div
            v-else-if="attr.type === 'geoLocation'"
            class="rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] p-3.5 flex flex-col gap-2.5"
          >
            <div class="text-xs font-extrabold text-[#0B1C30]">
              {{ attr.label }}
              <span v-if="attr.nullable === false" class="text-[#991B1B]">*</span>
            </div>

            <div
              v-if="attr.default && attr.default.lat && attr.default.lng"
              class="px-3 py-2 rounded-lg bg-white border border-[#CBD5E1] text-xs font-mono font-bold text-[#0B1C30] tabular-nums"
            >
              Lat: {{ attr.default.lat }} · Lng: {{ attr.default.lng }}
            </div>

            <button
              v-if="!disabled"
              type="button"
              :disabled="geoLoadingKey === `${sIdx}_${aIdx}`"
              class="min-h-[44px] px-3.5 rounded-xl bg-white border-2 border-[#161E70] text-xs font-extrabold text-[#161E70] inline-flex items-center justify-center gap-2 disabled:opacity-50"
              @click="captureGeo(sIdx, aIdx, attr)"
            >
              <v-icon size="18" color="#161E70">mdi-crosshairs-gps</v-icon>
              <span>
                {{ geoLoadingKey === `${sIdx}_${aIdx}` ? 'Obteniendo ubicación...' : 'Capturar ubicación GPS actual' }}
              </span>
            </button>

            <p v-if="geoErrorMap[`${sIdx}_${aIdx}`]" class="text-[11px] font-bold text-[#991B1B]">
              {{ geoErrorMap[`${sIdx}_${aIdx}`] }}
            </p>
          </div>

          <!-- 14. signature -->
          <div
            v-else-if="attr.type === 'signature'"
            class="flex flex-col gap-1.5"
          >
            <SignaturePadV2
              :model-value="getSignatureModel(attr)"
              :label="attr.nullable === false ? `${attr.label} *` : attr.label"
              :disabled="disabled"
              @update:model-value="onSignatureUpdate(attr, $event)"
            />
          </div>

          <!-- 15. Fallback Stitch Light para cualquier tipo futuro de atributo -->
          <template v-else>
            <label class="text-xs font-extrabold text-[#0B1C30]">
              {{ attr.label || 'Campo adicional' }}
              <span v-if="attr.nullable === false" class="text-[#991B1B]">*</span>
            </label>
            <input
              v-model="attr.default"
              type="text"
              :disabled="disabled"
              :placeholder="attr.placeholder || 'Ingrese valor'"
              class="w-full bg-white border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl min-h-[48px] px-3.5 text-sm font-bold text-[#0B1C30] outline-none disabled:bg-[#F4F6FA] disabled:text-[#464651]"
            >
          </template>
        </div>
      </div>
    </section>
  </div>
</template>

<script setup>
/* global defineExpose */
/* eslint-disable vue/no-mutating-props */
import { computed, nextTick, reactive, ref, watch } from 'vue'
import PhotoSlotV2 from '@/components/v2/PhotoSlotV2.vue'
import SignaturePadV2 from '@/components/v2/SignaturePadV2.vue'
import { resolveBackendUrlV2 } from '@/services/pwaV2Service'

const props = defineProps({
  bodyExec: {
    type: Object,
    required: true
  },
  mediaMap: {
    type: Object,
    default: () => ({})
  },
  disabled: {
    type: Boolean,
    default: false
  },
  idProyecto: {
    type: [Number, String],
    default: null
  },
  idUser: {
    type: [Number, String],
    default: null
  }
})

const openMap = reactive({ 0: true })
const geoLoadingKey = ref('')
const geoErrorMap = reactive({})

const segmentos = computed(() => {
  return Array.isArray(props.bodyExec?.segmentos) ? props.bodyExec.segmentos : []
})

watch(
  () => segmentos.value.length,
  (len) => {
    if (len > 0 && openMap[0] === undefined) {
      openMap[0] = true
    }
  },
  { immediate: true }
)

function fieldDomId (sIdx, aIdx) {
  return `survey-field-${sIdx}-${aIdx}`
}

function isSegmentOpen (sIdx) {
  return Boolean(openMap[sIdx])
}

function toggleSegment (sIdx) {
  openMap[sIdx] = !openMap[sIdx]
}

function isLabelLineType (type) {
  return ['labelLine', 'labelLineH1', 'labelLineH2', 'labelLineH3', 'labelLineH4', 'labelLineH5'].includes(type)
}

function isSystemAttr (attr) {
  return Array.isArray(attr?.roles) && attr.roles.includes('SYSTEM')
}

function decimalStep (attr) {
  const dec = Number(attr?.cantiDec || 2)
  if (!Number.isFinite(dec) || dec <= 0) return '1'
  return (1 / Math.pow(10, dec)).toFixed(dec)
}

function resolveCheckOptions (opts, fallbackIds = ['SI', 'NO', 'NA']) {
  if (Array.isArray(opts) && opts.length > 0) {
    return opts.map((o) => ({
      val: String(o.id ?? o.value ?? o.label ?? ''),
      label: String(o.label ?? o.value ?? o.id ?? '')
    }))
  }
  return fallbackIds.map((v) => ({ val: v, label: v }))
}

function optionButtonClass (currentVal, optionVal) {
  const cur = String(currentVal || '').trim().toUpperCase()
  const opt = String(optionVal || '').trim().toUpperCase()
  if (cur !== opt) {
    return 'bg-white text-[#464651] border-[#CBD5E1]'
  }
  if (opt === 'SI' || opt === 'SÍ') {
    return 'bg-[#16A34A] text-white border-[#16A34A]'
  }
  if (opt === 'NO') {
    return 'bg-[#DC2626] text-white border-[#DC2626]'
  }
  if (opt === 'NA' || opt === 'N/A') {
    return 'bg-[#475569] text-white border-[#475569]'
  }
  return 'bg-[#161E70] text-white border-[#161E70]'
}

function onComboChange (attr, val) {
  if (!attr.values) attr.values = { options: [], selected: null }
  attr.values.selected = val
  attr.default = val
}

function selectCheckItem (attr, item, val) {
  item.default = val
  attr.default = val
}

function mediaKey (sIdx, aIdx, gIdx) {
  return `${sIdx}_${aIdx}_${gIdx}`
}

function ensureGaleria (attr) {
  if (!Array.isArray(attr.galeria)) {
    attr.galeria = []
  }
}

function getPhotoSlotModel (sIdx, aIdx, gIdx, attr) {
  const key = mediaKey(sIdx, aIdx, gIdx)
  const local = props.mediaMap?.[key]
  if (local && (local.blob || local.previewUrl || local.id_doc)) {
    return local
  }
  const existing = Array.isArray(attr.galeria) ? attr.galeria[gIdx] : null
  if (existing && (existing.id_doc || existing.url || existing.base64)) {
    const rawPreview = existing.base64 || existing.url || (existing.id_doc ? resolveBackendUrlV2(existing.id_doc, 'storage') : '')
    return {
      blob: null,
      previewUrl: rawPreview.startsWith('data:') ? rawPreview : resolveBackendUrlV2(rawPreview, 'storage'),
      id_doc: existing.id_doc || null
    }
  }
  return { blob: null, previewUrl: '', id_doc: null }
}

function onPhotoSlotUpdate (sIdx, aIdx, gIdx, attr, val) {
  ensureGaleria(attr)
  const key = mediaKey(sIdx, aIdx, gIdx)
  if (!val || (!val.blob && !val.previewUrl && !val.id_doc)) {
    delete props.mediaMap[key]
    if (attr.galeria[gIdx]) {
      attr.galeria[gIdx] = { base64: '', id_doc: null, url: '', nombre: '' }
    }
    return
  }
  props.mediaMap[key] = val
  while (attr.galeria.length <= gIdx) {
    attr.galeria.push({ base64: '', id_doc: null, url: '', nombre: '' })
  }
  attr.galeria[gIdx] = {
    base64: '',
    id_doc: val.id_doc || null,
    url: val.id_doc ? `/api/v1/storage/view/${val.id_doc}` : '',
    nombre: `survey_s${sIdx}_a${aIdx}_f${gIdx}.jpg`
  }
}

function addGallerySlot (sIdx, aIdx, attr) {
  ensureGaleria(attr)
  attr.galeria.push({ base64: '', id_doc: null, url: '', nombre: '' })
}

function removeGallerySlot (sIdx, aIdx, gIdx, attr) {
  ensureGaleria(attr)
  const total = attr.galeria.length
  attr.galeria.splice(gIdx, 1)
  for (let i = gIdx; i < total; i++) {
    const nextKey = mediaKey(sIdx, aIdx, i + 1)
    const curKey = mediaKey(sIdx, aIdx, i)
    if (i + 1 < total && props.mediaMap[nextKey]) {
      props.mediaMap[curKey] = props.mediaMap[nextKey]
    } else {
      delete props.mediaMap[curKey]
    }
  }
}

function photoCaptureSlotCount (attr) {
  const maxFotos = Number(attr.maxFotos || 3)
  const minRequired = attr.nullable === false ? Number(attr.obligatorioFotos || 1) : 1
  const currentLen = Array.isArray(attr.galeria) ? attr.galeria.length : 0
  return Math.min(maxFotos, Math.max(minRequired, currentLen, 1))
}

function captureGeo (sIdx, aIdx, attr) {
  const key = `${sIdx}_${aIdx}`
  geoErrorMap[key] = ''
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    geoErrorMap[key] = 'Geolocalización no disponible en este dispositivo.'
    return
  }
  geoLoadingKey.value = key
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      geoLoadingKey.value = ''
      attr.default = {
        lat: Number(pos.coords.latitude.toFixed(6)),
        lng: Number(pos.coords.longitude.toFixed(6))
      }
    },
    (err) => {
      geoLoadingKey.value = ''
      geoErrorMap[key] = err?.message || 'No se pudo obtener la ubicación GPS.'
    },
    { enableHighAccuracy: true, timeout: 5000, maximumAge: 30000 }
  )
}

function getSignatureModel (attr) {
  const raw = attr?.default
  if (typeof raw === 'string' && raw.startsWith('data:image')) {
    return { blob: null, previewUrl: raw, hasStroke: true }
  }
  return { blob: null, previewUrl: '', hasStroke: false }
}

function onSignatureUpdate (attr, val) {
  if (val?.hasStroke && val?.previewUrl) {
    attr.default = val.previewUrl
  } else {
    attr.default = ''
  }
}

function hasPhotoAt (sIdx, aIdx, gIdx, attr) {
  const m = props.mediaMap?.[mediaKey(sIdx, aIdx, gIdx)]
  if (m && (m.blob || m.id_doc || m.previewUrl)) return true
  const g = Array.isArray(attr?.galeria) ? attr.galeria[gIdx] : null
  return Boolean(g && (g.id_doc || g.url || g.base64))
}

function isAttrValid (sIdx, aIdx, attr) {
  if (!attr || attr.nullable !== false) return true
  if (isSystemAttr(attr)) return true
  if (attr.type === 'newLine' || isLabelLineType(attr.type)) return true

  switch (attr.type) {
    case 'textField':
    case 'textArea':
    case 'photoCheck':
      return String(attr.default ?? '').trim() !== ''
    case 'number':
    case 'decimal':
      return attr.default !== '' && attr.default !== null && attr.default !== undefined && !isNaN(Number(attr.default))
    case 'datePicker':
      return Boolean(attr.default)
    case 'dateHourPicker':
      return Boolean(attr.default) && attr.default !== 'sysdatehhmm'
    case 'comboBox':
      return Boolean(attr.values?.selected)
    case 'checkList': {
      const items = Array.isArray(attr.checkBoby) ? attr.checkBoby : []
      return items.every((item) => item?.nullable === true || String(item?.default ?? '').trim() !== '')
    }
    case 'photoCapture': {
      const minFotos = Number(attr.obligatorioFotos || 1)
      const maxSlots = Math.max(Number(attr.maxFotos || 3), Array.isArray(attr.galeria) ? attr.galeria.length : 0)
      let count = 0
      for (let g = 0; g < maxSlots; g++) {
        if (hasPhotoAt(sIdx, aIdx, g, attr)) count++
      }
      return count >= minFotos
    }
    case 'geoLocation':
      return Boolean(attr.default?.lat && attr.default?.lng)
    case 'signature':
      return Boolean(attr.default && String(attr.default).trim() !== '')
    default:
      return true
  }
}

function isAttrCountableRequired (attr) {
  if (!attr || attr.nullable !== false) return false
  if (isSystemAttr(attr)) return false
  if (attr.type === 'newLine' || isLabelLineType(attr.type)) return false
  return true
}

function segmentStats (seg) {
  const sIdx = segmentos.value.indexOf(seg)
  const attrs = Array.isArray(seg?.attributes) ? seg.attributes : []
  let required = 0
  let completed = 0
  attrs.forEach((attr, aIdx) => {
    if (!isAttrCountableRequired(attr)) return
    required++
    if (isAttrValid(sIdx, aIdx, attr)) {
      completed++
    }
  })
  return {
    required,
    completed,
    complete: completed >= required
  }
}

function validateAndCollectMedia () {
  let valid = true
  let firstErrorLabel = ''
  let firstErrorSegmentIdx = -1
  let firstErrorId = ''

  segmentos.value.forEach((seg, sIdx) => {
    const attrs = Array.isArray(seg?.attributes) ? seg.attributes : []
    attrs.forEach((attr, aIdx) => {
      if (!isAttrValid(sIdx, aIdx, attr)) {
        if (valid) {
          valid = false
          firstErrorLabel = attr.values?.quest || attr.label || `Campo ${aIdx + 1}`
          firstErrorSegmentIdx = sIdx
          firstErrorId = fieldDomId(sIdx, aIdx)
        }
      }
    })
  })

  if (!valid && firstErrorSegmentIdx >= 0) {
    openMap[firstErrorSegmentIdx] = true
    nextTick(() => {
      const el = document.getElementById(firstErrorId)
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' })
      }
    })
  }

  // Recolectar Blobs nuevos y compactar galeria para indices exactos
  const units = []
  segmentos.value.forEach((seg, sIdx) => {
    const attrs = Array.isArray(seg?.attributes) ? seg.attributes : []
    attrs.forEach((attr, aIdx) => {
      if (attr.type !== 'photoCheck' && attr.type !== 'photoCapture') return
      const existingGal = Array.isArray(attr.galeria) ? attr.galeria : []
      const maxSlots = Math.max(existingGal.length, Number(attr.maxFotos || 3))
      const compactedGal = []
      const newMediaMapEntries = []

      for (let gIdx = 0; gIdx < maxSlots; gIdx++) {
        const key = mediaKey(sIdx, aIdx, gIdx)
        const entry = props.mediaMap?.[key]
        const existingItem = existingGal[gIdx]
        const hasNewBlob = Boolean(entry && entry.blob)
        const hasExistingRemote = Boolean(existingItem && (existingItem.id_doc || existingItem.url))

        if (!hasNewBlob && !hasExistingRemote) continue

        const compactIdx = compactedGal.length
        if (hasNewBlob) {
          compactedGal.push({
            base64: '',
            id_doc: null,
            url: '',
            nombre: `survey_s${sIdx}_a${aIdx}_f${compactIdx}.jpg`
          })
          units.push({
            blob: entry.blob,
            fieldPath: `body_exec.segmentos.${sIdx}.attributes.${aIdx}.galeria.${compactIdx}`,
            transform: 'SURVEY_GALLERY_ITEM',
            meta: {
              id_proyecto: props.idProyecto ? Number(props.idProyecto) : null,
              id_user: props.idUser ? Number(props.idUser) : null,
              modulo: 'inspecciones',
              tipo_doc: 'EVIDENCIA_SURVEY',
              name_doc_orig: `survey_s${sIdx}_a${aIdx}_f${compactIdx}.jpg`
            }
          })
          newMediaMapEntries.push([mediaKey(sIdx, aIdx, compactIdx), entry])
        } else {
          compactedGal.push(existingItem)
        }
        delete props.mediaMap[key]
      }

      for (const [newKey, entry] of newMediaMapEntries) {
        props.mediaMap[newKey] = entry
      }
      attr.galeria = compactedGal
    })
  })

  return {
    valid,
    firstErrorLabel,
    units
  }
}

defineExpose({
  validateAndCollectMedia
})
</script>
