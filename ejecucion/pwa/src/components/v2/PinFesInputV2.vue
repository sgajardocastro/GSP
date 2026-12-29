<template>
  <div class="bg-white rounded-2xl border border-[#CBD5E1] p-4 flex flex-col gap-3">
    <div class="flex items-center gap-2">
      <v-icon size="20" color="#161E70">mdi-shield-key-outline</v-icon>
      <label class="text-xs font-extrabold text-[#0B1C30]">
        {{ label }}
      </label>
    </div>

    <input
      :value="modelValue"
      type="password"
      inputmode="numeric"
      pattern="[0-9]*"
      maxlength="4"
      autocomplete="one-time-code"
      placeholder="••••"
      :disabled="disabled"
      class="w-full tracking-[0.6em] text-2xl font-mono font-extrabold text-center text-[#0B1C30] bg-[#F4F6FA] border-2 border-[#CBD5E1] focus:border-[#161E70] focus:outline-none rounded-xl h-14 disabled:opacity-50"
      @input="onPinInput"
    >

    <p class="text-[11px] font-semibold text-[#464651] text-center">
      Ingresa tu PIN numérico de 4 dígitos para Firma Electrónica Simple.
    </p>
  </div>
</template>

<script>
// Fallback SHA-256 puro en JS para entornos sin crypto.subtle
function sha256Fallback (ascii) {
  function rightRotate (value, amount) {
    return (value >>> amount) | (value << (32 - amount))
  }
  const maxWord = Math.pow(2, 32)
  const words = []
  const asciiBitLength = ascii.length * 8
  let hash = []
  let k = []
  let primeCounter = 0
  const isComposite = {}

  for (let candidate = 2; primeCounter < 64; candidate++) {
    if (!isComposite[candidate]) {
      for (let i = 0; i < 313; i += candidate) isComposite[i] = candidate
      hash[primeCounter] = (Math.pow(candidate, 0.5) * maxWord) | 0
      k[primeCounter++] = (Math.pow(candidate, 1 / 3) * maxWord) | 0
    }
  }

  ascii += '\x80'
  while ((ascii.length % 64) - 56) ascii += '\x00'
  for (let i = 0; i < ascii.length; i++) {
    const j = ascii.charCodeAt(i)
    if (j >> 8) return ''
    words[i >> 2] |= j << (((3 - i) % 4) * 8)
  }
  words[words.length] = (asciiBitLength / maxWord) | 0
  words[words.length] = asciiBitLength

  for (let j = 0; j < words.length;) {
    const w = words.slice(j, (j += 16))
    const oldHash = hash.slice(0)
    hash = hash.slice(0, 8)
    for (let i = 0; i < 64; i++) {
      const w15 = w[i - 15]
      const w2 = w[i - 2]
      const a = hash[0]
      const e = hash[4]
      const temp1 = hash[7] +
        (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25)) +
        ((e & hash[5]) ^ (~e & hash[6])) +
        k[i] +
        (w[i] = i < 16
          ? w[i]
          : (w[i - 16] +
              (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3)) +
              w[i - 7] +
              (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))) | 0)
      const temp2 = (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22)) +
        ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]))
      hash = [(temp1 + temp2) | 0].concat(hash)
      hash[4] = (hash[4] + temp1) | 0
    }
    for (let i = 0; i < 8; i++) hash[i] = (hash[i] + oldHash[i]) | 0
  }

  let result = ''
  for (let i = 0; i < 8; i++) {
    for (let j = 3; j + 1; j--) {
      const b = (hash[i] >> (j * 8)) & 255
      result += (b < 16 ? '0' : '') + b.toString(16)
    }
  }
  return result
}

export async function hashPinFesV2 (pin) {
  const clean = String(pin || '').trim()
  if (typeof crypto !== 'undefined' && crypto.subtle && typeof TextEncoder !== 'undefined') {
    const data = new TextEncoder().encode(clean)
    const digest = await crypto.subtle.digest('SHA-256', data)
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
  }
  return sha256Fallback(unescape(encodeURIComponent(clean)))
}
</script>

<script setup>
defineProps({
  modelValue: { type: String, default: '' },
  label: { type: String, default: 'PIN de Firma Electrónica Simple (4 dígitos)' },
  disabled: { type: Boolean, default: false }
})

const emit = defineEmits(['update:modelValue'])

function onPinInput (event) {
  const digits = String(event.target?.value || '').replace(/\D/g, '').slice(0, 4)
  if (event.target && event.target.value !== digits) {
    event.target.value = digits
  }
  emit('update:modelValue', digits)
}
</script>
