<template>
  <HojaLayoutV2
    title="Report Diario de Faena"
    :subtitle="otSubtitle"
    :ot="ot"
    :fecha-badge="fechaBadge"
    :readonly="readonly"
    readonly-message="Report cerrado desde Web por Control de Gestión"
    :is-uploading-locked="isUploadingLocked"
    :has-existing-queued="hasExistingQueued"
    :queued-error="existingQueued?.last_error || ''"
    :submitting="submitting"
    :submit-label="primaryButtonLabel"
    @back="goBackToOt"
    @submit="handleSubmit"
  >
    <!-- Banner de estado jornada iniciada / feedback -->
    <div
      v-if="jornadaIniciadaLocal && !readonly"
      role="status"
      class="rounded-2xl bg-[#ECFDF5] border border-[#006E2D] p-3.5 flex items-start gap-2.5 text-[#006E2D]"
    >
      <v-icon size="20" color="#006E2D" class="shrink-0 mt-0.5">mdi-check-circle-outline</v-icon>
      <div class="text-xs font-extrabold leading-snug">
        Inicio de jornada guardado en este dispositivo. Completa el término y la recepción al finalizar el día.
      </div>
    </div>

    <div
      v-if="feedbackMsg"
      role="status"
      class="rounded-2xl p-3.5 flex items-start gap-2.5 text-xs font-extrabold leading-snug"
      :class="feedbackType === 'error'
        ? 'bg-[#FEE2E2] border border-[#FCA5A5] text-[#991B1B]'
        : 'bg-[#ECFDF5] border border-[#006E2D] text-[#006E2D]'"
    >
      <v-icon
        size="18"
        :color="feedbackType === 'error' ? '#991B1B' : '#006E2D'"
        class="shrink-0 mt-0.5"
      >
        {{ feedbackType === 'error' ? 'mdi-alert-circle-outline' : 'mdi-check-circle-outline' }}
      </v-icon>
      <span>{{ feedbackMsg }}</span>
    </div>

    <!-- SECCIÓN A: INICIO DE JORNADA -->
    <section class="bg-white rounded-2xl border border-[#CBD5E1] p-4 flex flex-col gap-3.5">
      <div class="flex items-center gap-2.5">
        <span class="w-7 h-7 rounded-lg bg-[#EEF1FA] text-[#161E70] text-xs font-extrabold flex items-center justify-center shrink-0">
          A
        </span>
        <div>
          <h2 class="text-base font-extrabold text-[#0B1C30] leading-tight">
            Inicio de Jornada
          </h2>
          <p class="text-[11px] font-semibold text-[#464651]">
            Registra la hora de inicio y lectura inicial del equipo
          </p>
        </div>
      </div>

      <!-- Hora Inicio Faena (2 cajas numéricas 00..23 : 00..59) -->
      <div class="flex flex-col gap-1.5">
        <label class="text-xs font-extrabold text-[#0B1C30]">
          Hora Inicio Faena <span class="text-[#991B1B]">*</span>
        </label>
        <div class="flex items-center gap-2">
          <input
            v-model="horaIniH"
            type="text"
            inputmode="numeric"
            maxlength="2"
            placeholder="08"
            :disabled="isDisabled"
            aria-label="Hora inicio (horas)"
            class="w-20 min-h-[48px] rounded-xl border-2 border-[#94A3B8] bg-white px-3 text-center text-lg font-extrabold text-[#0B1C30] tabular-nums focus:outline-none focus:border-[#161E70] disabled:bg-slate-100"
            @blur="normalizeTimePart('ini', 'h')"
          >
          <span class="text-xl font-extrabold text-[#0B1C30]">:</span>
          <input
            v-model="horaIniM"
            type="text"
            inputmode="numeric"
            maxlength="2"
            placeholder="00"
            :disabled="isDisabled"
            aria-label="Hora inicio (minutos)"
            class="w-20 min-h-[48px] rounded-xl border-2 border-[#94A3B8] bg-white px-3 text-center text-lg font-extrabold text-[#0B1C30] tabular-nums focus:outline-none focus:border-[#161E70] disabled:bg-slate-100"
            @blur="normalizeTimePart('ini', 'm')"
          >
          <span class="text-xs font-bold text-[#464651] ml-1">hrs</span>
        </div>
      </div>

      <!-- Horómetro Superestructura Inicial (jamás prellenado) -->
      <div class="flex flex-col gap-1.5">
        <label for="horometro-inicio" class="text-xs font-extrabold text-[#0B1C30]">
          Horómetro Superestructura Inicial (HRS) <span class="text-[#991B1B]">*</span>
        </label>
        <input
          id="horometro-inicio"
          v-model="form.horometro_inicio"
          type="text"
          inputmode="decimal"
          placeholder="Ingresa lectura actual del horómetro"
          :disabled="isDisabled"
          class="w-full min-h-[48px] rounded-xl border-2 border-[#94A3B8] bg-white px-3.5 text-base font-extrabold text-[#0B1C30] tabular-nums focus:outline-none focus:border-[#161E70] disabled:bg-slate-100"
        >
        <p class="text-[11px] font-bold text-[#464651] tabular-nums">
          Último registrado: {{ ultimoHorometroTexto }}
        </p>
      </div>

      <!-- Foto Horómetro Inicial -->
      <PhotoSlotV2
        v-model="fotoInicio"
        label="Foto Horómetro Inicial"
        :disabled="isDisabled"
      />
    </section>

    <!-- SECCIÓN B: TÉRMINO DE JORNADA Y HORAS -->
    <section class="bg-white rounded-2xl border border-[#CBD5E1] p-4 flex flex-col gap-3.5">
      <div class="flex items-center gap-2.5">
        <span class="w-7 h-7 rounded-lg bg-[#EEF1FA] text-[#161E70] text-xs font-extrabold flex items-center justify-center shrink-0">
          B
        </span>
        <div>
          <h2 class="text-base font-extrabold text-[#0B1C30] leading-tight">
            Término de Jornada y Horas
          </h2>
          <p class="text-[11px] font-semibold text-[#464651]">
            Completa al finalizar la faena del día
          </p>
        </div>
      </div>

      <!-- Hora Término Faena + botón Usar hora actual -->
      <div class="flex flex-col gap-1.5">
        <div class="flex items-center justify-between gap-2">
          <label class="text-xs font-extrabold text-[#0B1C30]">
            Hora Término Faena
          </label>
          <button
            v-if="!isDisabled"
            type="button"
            class="px-2.5 py-1 rounded-lg bg-[#EEF1FA] border border-[#CBD5E1] text-[11px] font-extrabold text-[#161E70] active:scale-[0.99]"
            @click="setHoraTerminoActual"
          >
            Usar hora actual
          </button>
        </div>
        <div class="flex items-center gap-2">
          <input
            v-model="horaFinH"
            type="text"
            inputmode="numeric"
            maxlength="2"
            placeholder="--"
            :disabled="isDisabled"
            aria-label="Hora término (horas)"
            class="w-20 min-h-[48px] rounded-xl border-2 border-[#94A3B8] bg-white px-3 text-center text-lg font-extrabold text-[#0B1C30] tabular-nums focus:outline-none focus:border-[#161E70] disabled:bg-slate-100"
            @blur="normalizeTimePart('fin', 'h')"
          >
          <span class="text-xl font-extrabold text-[#0B1C30]">:</span>
          <input
            v-model="horaFinM"
            type="text"
            inputmode="numeric"
            maxlength="2"
            placeholder="--"
            :disabled="isDisabled"
            aria-label="Hora término (minutos)"
            class="w-20 min-h-[48px] rounded-xl border-2 border-[#94A3B8] bg-white px-3 text-center text-lg font-extrabold text-[#0B1C30] tabular-nums focus:outline-none focus:border-[#161E70] disabled:bg-slate-100"
            @blur="normalizeTimePart('fin', 'm')"
          >
          <span class="text-xs font-bold text-[#464651] ml-1">hrs</span>
        </div>
      </div>

      <!-- Colación (chips rápidos 0, 30, 60 min) -->
      <div class="flex flex-col gap-1.5">
        <span class="text-xs font-extrabold text-[#0B1C30]">
          Colación (minutos)
        </span>
        <div class="grid grid-cols-3 gap-2">
          <button
            v-for="mins in [0, 30, 60]"
            :key="mins"
            type="button"
            :disabled="isDisabled"
            class="min-h-[44px] rounded-xl border-2 text-xs font-extrabold transition active:scale-[0.99] disabled:opacity-60"
            :class="form.minutos_colacion === mins
              ? 'bg-[#161E70] border-[#161E70] text-white'
              : 'bg-white border-[#CBD5E1] text-[#0B1C30]'"
            @click="form.minutos_colacion = mins"
          >
            {{ mins }} min
          </button>
        </div>
      </div>

      <!-- Horómetro Superestructura Término (jamás prellenado) -->
      <div class="flex flex-col gap-1.5">
        <label for="horometro-termino" class="text-xs font-extrabold text-[#0B1C30]">
          Horómetro Superestructura Término (HRS)
        </label>
        <input
          id="horometro-termino"
          v-model="form.horometro_termino"
          type="text"
          inputmode="decimal"
          placeholder="Ingresa lectura final del horómetro"
          :disabled="isDisabled"
          class="w-full min-h-[48px] rounded-xl border-2 bg-white px-3.5 text-base font-extrabold text-[#0B1C30] tabular-nums focus:outline-none disabled:bg-slate-100"
          :class="estadoHorometroTermino.tipo === 'ERROR_MENOR'
            ? 'border-[#DC2626] focus:border-[#DC2626]'
            : (estadoHorometroTermino.tipo === 'WARNING_DISPARADO'
              ? 'border-[#D97706] focus:border-[#D97706]'
              : 'border-[#94A3B8] focus:border-[#161E70]')"
        >

        <div
          v-if="estadoHorometroTermino.tipo === 'ERROR_MENOR'"
          role="alert"
          class="rounded-xl bg-[#FEE2E2] border border-[#FCA5A5] p-2.5 text-xs font-extrabold text-[#991B1B]"
        >
          {{ estadoHorometroTermino.mensaje }}
        </div>
        <div
          v-else-if="estadoHorometroTermino.tipo === 'WARNING_DISPARADO'"
          role="status"
          class="rounded-xl bg-[#FEF3C7] border border-[#D97706] p-2.5 text-xs font-extrabold text-[#904D00]"
        >
          {{ estadoHorometroTermino.mensaje }}
        </div>
        <p
          v-else-if="estadoHorometroTermino.tipo === 'OK'"
          class="text-[11px] font-bold text-[#006E2D] tabular-nums"
        >
          Incremento registrado: +{{ estadoHorometroTermino.diff }} hrs
        </p>
      </div>

      <!-- Foto Horómetro Término -->
      <PhotoSlotV2
        v-model="fotoTermino"
        label="Foto Horómetro Término"
        :disabled="isDisabled"
      />

      <!-- Acordeón Trabajo Realizado y Observaciones (Standby oculto temporalmente en UI) -->
      <div class="rounded-2xl border border-[#CBD5E1] bg-[#F8FAFC] overflow-hidden">
        <button
          type="button"
          class="w-full min-h-[48px] px-3.5 py-2.5 flex items-center justify-between gap-2 text-left"
          @click="acordeonAbierto = !acordeonAbierto"
        >
          <span class="text-xs font-extrabold text-[#0B1C30]">
            Trabajo Realizado y Observaciones
          </span>
          <v-icon size="20" color="#161E70">
            {{ acordeonAbierto ? 'mdi-chevron-up' : 'mdi-chevron-down' }}
          </v-icon>
        </button>

        <div v-if="acordeonAbierto" class="px-3.5 pb-3.5 pt-1 flex flex-col gap-3 border-t border-[#E2E8F0]">
          <!-- Oculto temporalmente en UI (acuerdo 22/12/2026); se preserva lógica y payload -->
          <div v-if="false" class="grid grid-cols-2 gap-2.5">
            <div class="flex flex-col gap-1">
              <label for="stby-cliente" class="text-[11px] font-extrabold text-[#0B1C30]">
                Standby Cliente (hrs)
              </label>
              <input
                id="stby-cliente"
                v-model="form.horas_standby_cliente"
                type="text"
                inputmode="decimal"
                placeholder="0"
                :disabled="isDisabled"
                class="w-full min-h-[44px] rounded-xl border border-[#94A3B8] bg-white px-3 text-sm font-extrabold text-[#0B1C30] tabular-nums disabled:bg-slate-100"
              >
            </div>
            <div class="flex flex-col gap-1">
              <label for="stby-gsp" class="text-[11px] font-extrabold text-[#0B1C30]">
                Standby GSP (hrs)
              </label>
              <input
                id="stby-gsp"
                v-model="form.horas_standby_gsp"
                type="text"
                inputmode="decimal"
                placeholder="0"
                :disabled="isDisabled"
                class="w-full min-h-[44px] rounded-xl border border-[#94A3B8] bg-white px-3 text-sm font-extrabold text-[#0B1C30] tabular-nums disabled:bg-slate-100"
              >
            </div>
          </div>

          <div v-if="false" class="flex flex-col gap-1">
            <label for="motivo-standby" class="text-[11px] font-extrabold text-[#0B1C30]">
              Motivo Standby / Detención
            </label>
            <input
              id="motivo-standby"
              v-model="form.motivo_standby"
              type="text"
              placeholder="Ej: Espera de frente de trabajo, viento..."
              :disabled="isDisabled"
              class="w-full min-h-[44px] rounded-xl border border-[#94A3B8] bg-white px-3 text-xs font-semibold text-[#0B1C30] disabled:bg-slate-100"
            >
          </div>

          <div class="flex flex-col gap-1">
            <label for="obs-trabajo" class="text-[11px] font-extrabold text-[#0B1C30]">
              Trabajo Realizado / Observaciones
            </label>
            <textarea
              id="obs-trabajo"
              v-model="form.observacion_trabajo"
              rows="2"
              placeholder="Detalle breve de la maniobra o actividad realizada"
              :disabled="isDisabled"
              class="w-full rounded-xl border border-[#94A3B8] bg-white p-3 text-xs font-semibold text-[#0B1C30] disabled:bg-slate-100"
            />
          </div>

          <div class="flex flex-col gap-1">
            <label for="notas-mecanicas" class="text-[11px] font-extrabold text-[#0B1C30]">
              Notas Mecánicas Internas GSP
            </label>
            <textarea
              id="notas-mecanicas"
              v-model="form.notas_mecanicas_gsp"
              rows="2"
              placeholder="Solo uso interno GSP (opcional)"
              :disabled="isDisabled"
              class="w-full rounded-xl border border-[#94A3B8] bg-white p-3 text-xs font-semibold text-[#0B1C30] disabled:bg-slate-100"
            />
          </div>
        </div>
      </div>

      <!-- Tarjeta en vivo de cálculo de horas -->
      <div class="rounded-2xl bg-[#EEF1FA] border border-[#CBD5E1] p-3.5 flex flex-col gap-2">
        <span class="text-[11px] font-extrabold uppercase tracking-wide text-[#161E70]">
          Resumen de Horas en Vivo
        </span>
        <div class="grid grid-cols-2 gap-2.5">
          <div class="bg-white rounded-xl border border-[#CBD5E1] p-2.5">
            <div class="text-[11px] font-semibold text-[#464651]">Horas Efectivas</div>
            <div class="text-lg font-extrabold text-[#0B1C30] tabular-nums">
              {{ calculoHoras.efectivas }} hrs
            </div>
          </div>
          <div class="bg-white rounded-xl border border-[#CBD5E1] p-2.5">
            <div class="text-[11px] font-semibold text-[#464651]">Mínimo Contractual</div>
            <div class="text-lg font-extrabold text-[#0B1C30] tabular-nums">
              {{ horasMinimas }} hrs
            </div>
          </div>
          <div class="bg-white rounded-xl border border-[#CBD5E1] p-2.5">
            <div class="text-[11px] font-semibold text-[#464651]">Facturables</div>
            <div class="text-lg font-extrabold text-[#161E70] tabular-nums">
              {{ calculoHoras.facturables }} hrs
            </div>
          </div>
          <div class="bg-white rounded-xl border border-[#CBD5E1] p-2.5">
            <div class="text-[11px] font-semibold text-[#464651]">Sobretiempo</div>
            <div class="text-lg font-extrabold text-[#006E2D] tabular-nums">
              {{ calculoHoras.sobretiempo }} hrs
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- SECCIÓN C: RECEPCIÓN MANDANTE -->
    <section class="bg-white rounded-2xl border border-[#CBD5E1] p-4 flex flex-col gap-3.5">
      <div class="flex items-center gap-2.5">
        <span class="w-7 h-7 rounded-lg bg-[#EEF1FA] text-[#161E70] text-xs font-extrabold flex items-center justify-center shrink-0">
          C
        </span>
        <div>
          <h2 class="text-base font-extrabold text-[#0B1C30] leading-tight">
            Recepción del Mandante
          </h2>
          <p class="text-[11px] font-semibold text-[#464651]">
            Firma en obra o contingencia si el cliente no está presente
          </p>
        </div>
      </div>

      <!-- Toggle Contingencia sin firma -->
      <label
        class="rounded-xl border p-3 flex items-center justify-between gap-3 cursor-pointer"
        :class="form.contingencia_sin_firma
          ? 'bg-[#FEF3C7] border-[#D97706]'
          : 'bg-[#F8FAFC] border-[#CBD5E1]'"
      >
        <span class="text-xs font-extrabold text-[#0B1C30]">
          Cliente ausente en faena (Contingencia sin firma)
        </span>
        <input
          v-model="form.contingencia_sin_firma"
          type="checkbox"
          :disabled="isDisabled"
          class="w-5 h-5 accent-[#161E70] shrink-0"
        >
      </label>

      <!-- Modo Normal con Firma Mandante -->
      <template v-if="!form.contingencia_sin_firma">
        <div class="flex flex-col gap-1.5">
          <label for="cliente-nombre" class="text-xs font-extrabold text-[#0B1C30]">
            Nombre Supervisor Mandante <span class="text-[#991B1B]">*</span>
          </label>
          <input
            id="cliente-nombre"
            v-model="form.cliente_nombre"
            type="text"
            placeholder="Ej: Carlos Muñoz"
            :disabled="isDisabled"
            class="w-full min-h-[48px] rounded-xl border-2 border-[#94A3B8] bg-white px-3.5 text-sm font-bold text-[#0B1C30] focus:outline-none focus:border-[#161E70] disabled:bg-slate-100"
          >
        </div>

        <div class="flex flex-col gap-1.5">
          <label for="cliente-rut" class="text-xs font-extrabold text-[#0B1C30]">
            RUT Mandante <span class="text-[#991B1B]">*</span>
          </label>
          <input
            id="cliente-rut"
            :value="form.cliente_rut"
            type="text"
            placeholder="12.345.678-9"
            :disabled="isDisabled"
            class="w-full min-h-[48px] rounded-xl border-2 border-[#94A3B8] bg-white px-3.5 text-sm font-bold text-[#0B1C30] tabular-nums focus:outline-none focus:border-[#161E70] disabled:bg-slate-100"
            @input="onRutInput"
          >
        </div>

        <div class="flex flex-col gap-1.5">
          <label for="cliente-cargo" class="text-xs font-extrabold text-[#0B1C30]">
            Cargo en Obra
          </label>
          <input
            id="cliente-cargo"
            v-model="form.cliente_cargo"
            type="text"
            placeholder="Supervisor en Obra"
            :disabled="isDisabled"
            class="w-full min-h-[48px] rounded-xl border-2 border-[#94A3B8] bg-white px-3.5 text-sm font-bold text-[#0B1C30] focus:outline-none focus:border-[#161E70] disabled:bg-slate-100"
          >
        </div>

        <SignaturePadV2
          v-model="firmaCliente"
          label="Firma Manuscrita del Mandante *"
          :disabled="isDisabled"
        />
      </template>

      <!-- Modo Contingencia sin Firma -->
      <template v-else>
        <div class="flex flex-col gap-1.5">
          <label for="motivo-sin-firma" class="text-xs font-extrabold text-[#0B1C30]">
            Motivo de cierre sin firma <span class="text-[#991B1B]">*</span>
          </label>
          <textarea
            id="motivo-sin-firma"
            v-model="form.motivo_sin_firma_cliente"
            rows="3"
            placeholder="Indica por qué no fue posible recabar la firma del mandante en terreno"
            :disabled="isDisabled"
            class="w-full rounded-xl border-2 border-[#D97706] bg-white p-3 text-xs font-semibold text-[#0B1C30] focus:outline-none disabled:bg-slate-100"
          />
        </div>
      </template>
    </section>

    <!-- Modal confirmación por incremento anómalo de horómetro (> 20 hrs) -->
    <div
      v-if="showHorometroWarningModal"
      role="dialog"
      aria-modal="true"
      class="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
    >
      <div class="bg-white rounded-2xl border border-[#CBD5E1] p-5 max-w-sm w-full shadow-xl flex flex-col gap-4">
        <div class="flex items-start gap-2.5">
          <v-icon size="24" color="#D97706" class="shrink-0">mdi-alert-outline</v-icon>
          <div>
            <h2 class="text-base font-extrabold text-[#0B1C30]">
              Incremento de horómetro inusual
            </h2>
            <p class="text-xs font-semibold text-[#464651] mt-1 leading-relaxed">
              {{ estadoHorometroTermino.mensaje }} ¿Confirmas que el valor ingresado es correcto?
            </p>
          </div>
        </div>

        <div class="flex items-center gap-2.5 pt-1">
          <button
            type="button"
            class="flex-1 min-h-[46px] rounded-xl bg-white border border-[#94A3B8] text-xs font-extrabold text-[#0B1C30]"
            @click="showHorometroWarningModal = false"
          >
            Revisar dato
          </button>
          <button
            type="button"
            class="flex-1 min-h-[46px] rounded-xl bg-[#161E70] text-white text-xs font-extrabold"
            @click="confirmarCierreConWarning"
          >
            Sí, confirmar
          </button>
        </div>
      </div>
    </div>
  </HojaLayoutV2>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref, toRaw, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import api from '@/services/api'
import { useSyncV2Store } from '@/store/syncV2'
import {
  buildDraftKey,
  getCatalogoV2,
  openOfflineDbV2
} from '@/offline/dbOfflineV2'
import {
  fetchServiciosVentanaV2,
  formatYmdLocal,
  getUserIdFromStorage,
  resolveBackendUrlV2
} from '@/services/pwaV2Service'
import HojaLayoutV2 from '@/components/v2/HojaLayoutV2.vue'
import PhotoSlotV2 from '@/components/v2/PhotoSlotV2.vue'
import SignaturePadV2 from '@/components/v2/SignaturePadV2.vue'

const route = useRoute()
const router = useRouter()
const syncStore = useSyncV2Store()

const idProyecto = Number(route.params.id)
const fechaReport = String(route.query.fecha || formatYmdLocal()).slice(0, 10)
const draftKey = buildDraftKey(idProyecto, 'report', fechaReport)
const jornadaStorageKey = `v2_report_jornada_${idProyecto}_${fechaReport}`

const ot = ref(null)
const submitting = ref(false)
const hydratedReady = ref(false)
let autoSaveTimer = null
const acordeonAbierto = ref(false)
const jornadaIniciadaLocal = ref(false)
const showHorometroWarningModal = ref(false)
const feedbackMsg = ref('')
const feedbackType = ref('success')

const managedUrls = []

const horaIniH = ref('08')
const horaIniM = ref('00')
const horaFinH = ref('')
const horaFinM = ref('')

const form = reactive({
  hora_inicio: '08:00',
  horometro_inicio: '',
  hora_termino: '',
  minutos_colacion: 60,
  horometro_termino: '',
  horas_standby_cliente: '',
  horas_standby_gsp: '',
  motivo_standby: '',
  observacion_trabajo: '',
  notas_mecanicas_gsp: '',
  contingencia_sin_firma: false,
  cliente_nombre: '',
  cliente_rut: '',
  cliente_cargo: 'Supervisor en Obra',
  motivo_sin_firma_cliente: ''
})

const fotoInicio = ref({ blob: null, previewUrl: '', id_doc: null })
const fotoTermino = ref({ blob: null, previewUrl: '', id_doc: null })
const firmaCliente = ref({ blob: null, previewUrl: '', hasStroke: false, id_doc: null })

function registerObjectUrl (blob) {
  if (!(blob instanceof Blob)) return ''
  const url = URL.createObjectURL(blob)
  managedUrls.push(url)
  return url
}

onBeforeUnmount(() => {
  for (const url of managedUrls) {
    try {
      URL.revokeObjectURL(url)
    } catch (_) {
      // ignore revoke error
    }
  }
})

const fechaBadge = computed(() => {
  const parts = fechaReport.split('-')
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`
  }
  return fechaReport
})

const otSubtitle = computed(() => {
  if (!ot.value) return ''
  return [ot.value.client, ot.value.faena].filter(Boolean).join(' · ')
})

const readonly = computed(() => {
  return ot.value?.reports_ventana?.[fechaReport]?.estado === 'CERRADO_WEB'
})

const isUploadingLocked = computed(() => {
  return syncStore.isActionUploading(idProyecto, 'report', fechaReport)
})

const existingQueued = computed(() => {
  return syncStore.findQueuedAction(idProyecto, 'report', fechaReport)
})

const hasExistingQueued = computed(() => {
  return Boolean(existingQueued.value && existingQueued.value.estado_sync !== 'SINCRONIZANDO')
})

const isDisabled = computed(() => readonly.value || isUploadingLocked.value)

const ultimoHorometroTexto = computed(() => {
  const val = ot.value?.horometro_grua_acumulado
  if (val !== undefined && val !== null && val !== '' && Number(val) > 0) {
    return `${Number(val)} hrs`
  }
  const vIni = ot.value?.viaje_estado?.ultimo_termino?.horometro_final ??
    ot.value?.viaje_estado?.ultimo_inicio?.horometro_inicial
  if (vIni !== undefined && vIni !== null && Number(vIni) > 0) {
    return `${Number(vIni)} hrs`
  }
  return 'Sin lectura previa'
})

const horasMinimas = computed(() => {
  if (ot.value && ot.value.horas_minimas !== undefined && ot.value.horas_minimas !== null) {
    return Number(ot.value.horas_minimas)
  }
  return 8.0
})

function syncHoraFromParts (which) {
  if (which === 'ini') {
    const hh = String(horaIniH.value || '').replace(/\D/g, '')
    const mm = String(horaIniM.value || '').replace(/\D/g, '')
    form.hora_inicio = hh !== '' && mm !== '' ? `${hh.padStart(2, '0')}:${mm.padStart(2, '0')}` : ''
  } else {
    const hh = String(horaFinH.value || '').replace(/\D/g, '')
    const mm = String(horaFinM.value || '').replace(/\D/g, '')
    form.hora_termino = hh !== '' && mm !== '' ? `${hh.padStart(2, '0')}:${mm.padStart(2, '0')}` : ''
  }
}

function normalizeTimePart (which, part) {
  const target = which === 'ini'
    ? (part === 'h' ? horaIniH : horaIniM)
    : (part === 'h' ? horaFinH : horaFinM)

  const digits = String(target.value || '').replace(/\D/g, '')
  if (digits === '') {
    target.value = ''
    syncHoraFromParts(which)
    return
  }

  let num = parseInt(digits, 10)
  if (part === 'h') {
    num = Math.min(23, Math.max(0, num))
  } else {
    num = Math.min(59, Math.max(0, num))
  }
  target.value = String(num).padStart(2, '0')
  syncHoraFromParts(which)
}

function setHoraStrings (which, hhmm) {
  if (!hhmm || !String(hhmm).includes(':')) {
    if (which === 'ini') {
      horaIniH.value = '08'
      horaIniM.value = '00'
      form.hora_inicio = '08:00'
    } else {
      horaFinH.value = ''
      horaFinM.value = ''
      form.hora_termino = ''
    }
    return
  }
  const [h, m] = String(hhmm).split(':')
  const hh = String(Math.min(23, Math.max(0, parseInt(h, 10) || 0))).padStart(2, '0')
  const mm = String(Math.min(59, Math.max(0, parseInt(m, 10) || 0))).padStart(2, '0')
  if (which === 'ini') {
    horaIniH.value = hh
    horaIniM.value = mm
    form.hora_inicio = `${hh}:${mm}`
  } else {
    horaFinH.value = hh
    horaFinM.value = mm
    form.hora_termino = `${hh}:${mm}`
  }
}

function setHoraTerminoActual () {
  if (isDisabled.value) return
  const now = new Date()
  const hh = String(now.getHours()).padStart(2, '0')
  const mm = String(now.getMinutes()).padStart(2, '0')
  setHoraStrings('fin', `${hh}:${mm}`)
}

function formatRutChileno (raw) {
  const clean = String(raw || '').replace(/[^0-9kK]/g, '').toUpperCase()
  if (!clean) return ''
  if (clean.length === 1) return clean
  const body = clean.slice(0, -1)
  const dv = clean.slice(-1)
  const formattedBody = body.replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  return `${formattedBody}-${dv}`
}

function onRutInput (event) {
  form.cliente_rut = formatRutChileno(event.target.value)
}

// Fórmula exacta de ReportDiarioIzaje.vue (líneas 1310-1346)
const calculoHoras = computed(() => {
  syncHoraFromParts('ini')
  syncHoraFromParts('fin')
  if (!form.hora_inicio || !form.hora_termino) {
    return {
      efectivas: 0,
      facturables: horasMinimas.value,
      sobretiempo: 0,
      standbyCliente: 0,
      standbyGsp: 0
    }
  }

  const [hIni, mIni] = form.hora_inicio.split(':').map(Number)
  const [hFin, mFin] = form.hora_termino.split(':').map(Number)

  let minutosTotales = (hFin * 60 + mFin) - (hIni * 60 + mIni)
  if (minutosTotales < 0) minutosTotales += 24 * 60

  const stbyCliente = Number(String(form.horas_standby_cliente || 0).replace(',', '.')) || 0
  const stbyGsp = Number(String(form.horas_standby_gsp || 0).replace(',', '.')) || 0

  const minutosEfectivosBrutos = Math.max(0, minutosTotales - form.minutos_colacion)
  const horasBrutas = minutosEfectivosBrutos / 60

  const totalComputable = Number(Math.max(0, horasBrutas - stbyGsp).toFixed(1))
  const efectivas = totalComputable

  const minDia = Number(horasMinimas.value ?? 8.0)
  const facturables = Number((minDia > 0 ? Math.max(totalComputable, minDia) : totalComputable).toFixed(1))
  const sobretiempo = Number((minDia > 0 ? Math.max(0, totalComputable - minDia) : 0).toFixed(1))

  return {
    efectivas,
    facturables,
    sobretiempo,
    totalComputable,
    standbyCliente: stbyCliente,
    standbyGsp: stbyGsp
  }
})

// Diagnóstico de consistencia de Horómetro Superestructura (ReportDiarioIzaje.vue líneas 1350-1377)
const estadoHorometroTermino = computed(() => {
  if (form.horometro_termino === null || form.horometro_termino === undefined || String(form.horometro_termino).trim() === '') {
    return { tipo: 'VACIO', mensaje: '' }
  }
  const inicio = Number(String(form.horometro_inicio || 0).replace(',', '.'))
  const termino = Number(String(form.horometro_termino).replace(',', '.'))
  if (Number.isNaN(termino)) {
    return { tipo: 'VACIO', mensaje: '' }
  }
  const diff = termino - inicio

  if (termino < inicio) {
    return {
      tipo: 'ERROR_MENOR',
      diff: diff.toFixed(1),
      mensaje: `Error: El horómetro final (${termino}) no puede ser menor al inicial (${inicio}).`
    }
  }

  const ef = Number(calculoHoras.value.efectivas || 0)
  if (diff > Math.max(20, ef + 4) || diff > 100) {
    return {
      tipo: 'WARNING_DISPARADO',
      diff: diff.toFixed(1),
      mensaje: `Advertencia: El horómetro ingresado genera un incremento de +${diff.toFixed(1)} hrs (anómalo para una jornada de ${ef} hrs de faena). ¿Ingresaste el odómetro por error?`
    }
  }

  return { tipo: 'OK', diff: diff.toFixed(1) }
})

// Doble modo sin bloqueos: solo pasa a COMPLETO_CIERRE cuando completó hora y horómetro de término
const isModoCierre = computed(() => {
  const hasHorometroFin = String(form.horometro_termino || '').trim() !== ''
  const hasHoraFin = String(horaFinH.value || '').trim() !== '' && String(horaFinM.value || '').trim() !== ''
  return hasHorometroFin && hasHoraFin
})

const primaryButtonLabel = computed(() => {
  return isModoCierre.value
    ? 'Firmar y Enviar Report Diario'
    : 'Guardar Inicio de Jornada'
})

function buildPlainFormSnapshot () {
  syncHoraFromParts('ini')
  syncHoraFromParts('fin')
  return {
    hora_inicio: form.hora_inicio,
    horometro_inicio: form.horometro_inicio,
    hora_termino: form.hora_termino,
    minutos_colacion: form.minutos_colacion,
    horometro_termino: form.horometro_termino,
    horas_standby_cliente: form.horas_standby_cliente,
    horas_standby_gsp: form.horas_standby_gsp,
    motivo_standby: form.motivo_standby,
    observacion_trabajo: form.observacion_trabajo,
    notas_mecanicas_gsp: form.notas_mecanicas_gsp,
    contingencia_sin_firma: form.contingencia_sin_firma,
    cliente_nombre: form.cliente_nombre,
    cliente_rut: form.cliente_rut,
    cliente_cargo: form.cliente_cargo,
    motivo_sin_firma_cliente: form.motivo_sin_firma_cliente,
    id_doc_foto_inicio: fotoInicio.value.id_doc || null,
    id_doc_foto_termino: fotoTermino.value.id_doc || null,
    id_doc_firma_cliente: firmaCliente.value.id_doc || null
  }
}

function hydrateFromData (data, blobs = {}) {
  if (!data) return
  if (data.hora_inicio) setHoraStrings('ini', data.hora_inicio)
  if (data.horometro_inicio !== undefined && data.horometro_inicio !== null && data.horometro_inicio !== '') {
    form.horometro_inicio = String(data.horometro_inicio)
  }
  if (data.hora_termino) setHoraStrings('fin', data.hora_termino)
  if (data.minutos_colacion !== undefined && data.minutos_colacion !== null) {
    form.minutos_colacion = Number(data.minutos_colacion)
  }
  if (data.horometro_termino !== undefined && data.horometro_termino !== null && data.horometro_termino !== '') {
    form.horometro_termino = String(data.horometro_termino)
  }
  if (data.horas_standby_cliente !== undefined && data.horas_standby_cliente !== null && data.horas_standby_cliente !== '') {
    form.horas_standby_cliente = String(data.horas_standby_cliente)
  }
  if (data.horas_standby_gsp !== undefined && data.horas_standby_gsp !== null && data.horas_standby_gsp !== '') {
    form.horas_standby_gsp = String(data.horas_standby_gsp)
  }
  if (data.motivo_standby) form.motivo_standby = data.motivo_standby
  if (data.observacion_trabajo) form.observacion_trabajo = data.observacion_trabajo
  if (data.notas_mecanicas_gsp) form.notas_mecanicas_gsp = data.notas_mecanicas_gsp
  if (data.contingencia_sin_firma !== undefined) form.contingencia_sin_firma = Boolean(data.contingencia_sin_firma)
  if (data.cliente_nombre) form.cliente_nombre = data.cliente_nombre
  if (data.cliente_rut) form.cliente_rut = data.cliente_rut
  if (data.cliente_cargo) form.cliente_cargo = data.cliente_cargo
  if (data.motivo_sin_firma_cliente) form.motivo_sin_firma_cliente = data.motivo_sin_firma_cliente

  if (
    form.horas_standby_cliente ||
    form.horas_standby_gsp ||
    form.motivo_standby ||
    form.observacion_trabajo ||
    form.notas_mecanicas_gsp
  ) {
    acordeonAbierto.value = true
  }

  const blobIni = blobs.foto_inicio || data.foto_inicio_blob || null
  if (blobIni instanceof Blob) {
    fotoInicio.value = { blob: blobIni, previewUrl: registerObjectUrl(blobIni), id_doc: null }
  } else if (data.id_doc_foto_inicio) {
    fotoInicio.value = { blob: null, previewUrl: '', id_doc: Number(data.id_doc_foto_inicio) }
  }

  const blobFin = blobs.foto_termino || data.foto_termino_blob || null
  if (blobFin instanceof Blob) {
    fotoTermino.value = { blob: blobFin, previewUrl: registerObjectUrl(blobFin), id_doc: null }
  } else if (data.id_doc_foto_termino) {
    fotoTermino.value = { blob: null, previewUrl: '', id_doc: Number(data.id_doc_foto_termino) }
  }

  const blobFirma = blobs.firma_cliente || null
  if (blobFirma instanceof Blob) {
    firmaCliente.value = {
      blob: blobFirma,
      previewUrl: registerObjectUrl(blobFirma),
      hasStroke: true,
      id_doc: null
    }
  } else if (data.id_doc_firma_cliente) {
    firmaCliente.value = {
      blob: null,
      previewUrl: resolveBackendUrlV2(Number(data.id_doc_firma_cliente), 'storage'),
      hasStroke: true,
      id_doc: Number(data.id_doc_firma_cliente)
    }
  }
}

// Persiste en store_catalogos preservando el Blob binario de foto_inicio sin JSON.stringify
async function persistJornadaCatalogoPreservingBlob () {
  const db = await openOfflineDbV2()
  const rawBlob = fotoInicio.value.blob ? toRaw(fotoInicio.value.blob) : null
  const recordData = {
    hora_inicio: form.hora_inicio,
    horometro_inicio: form.horometro_inicio,
    id_doc_foto_inicio: fotoInicio.value.id_doc || null,
    foto_inicio_blob: rawBlob instanceof Blob ? rawBlob : null,
    updated_at: Date.now()
  }
  await new Promise((resolve, reject) => {
    const tx = db.transaction('store_catalogos', 'readwrite')
    tx.objectStore('store_catalogos').put({
      key: jornadaStorageKey,
      data: recordData,
      updated_at: Date.now()
    })
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
}

async function persistSilentRecovery () {
  if (!hydratedReady.value || isDisabled.value || submitting.value || hasExistingQueued.value) return
  const hasData = Boolean(
    String(form.horometro_inicio || '').trim() !== '' ||
    String(form.horometro_termino || '').trim() !== '' ||
    String(form.observacion_trabajo || '').trim() !== '' ||
    fotoInicio.value?.blob instanceof Blob ||
    fotoTermino.value?.blob instanceof Blob ||
    firmaCliente.value?.blob instanceof Blob
  )
  if (!hasData) return
  await syncStore.saveSilentRecovery({
    draft_key: draftKey,
    id_proyecto: idProyecto,
    ot_code: ot.value?.code || `OT #${idProyecto}`,
    action_key: 'report',
    target_date: fechaReport,
    label: `Report Diario ${fechaBadge.value}`,
    route_path: `/v2/ot/${idProyecto}/report?fecha=${fechaReport}`,
    payload: buildPlainFormSnapshot(),
    blobs: {
      foto_inicio: fotoInicio.value.blob ? toRaw(fotoInicio.value.blob) : null,
      foto_termino: fotoTermino.value.blob ? toRaw(fotoTermino.value.blob) : null,
      firma_cliente: firmaCliente.value.blob ? toRaw(firmaCliente.value.blob) : null
    }
  })
}

function scheduleSilentRecovery () {
  if (!hydratedReady.value || isDisabled.value || submitting.value || hasExistingQueued.value) return
  if (autoSaveTimer) clearTimeout(autoSaveTimer)
  autoSaveTimer = setTimeout(() => {
    persistSilentRecovery()
  }, 650)
}

watch(
  [() => ({ ...form }), fotoInicio, fotoTermino, firmaCliente, horaIniH, horaIniM, horaFinH, horaFinM],
  scheduleSilentRecovery,
  { deep: true }
)

onBeforeUnmount(() => {
  if (autoSaveTimer) {
    clearTimeout(autoSaveTimer)
    autoSaveTimer = null
  }
})

function showError (msg) {
  feedbackType.value = 'error'
  feedbackMsg.value = msg
  if (typeof window !== 'undefined') {
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
}

function parseDecimal (val) {
  if (val === null || val === undefined || String(val).trim() === '') return null
  const n = Number(String(val).replace(',', '.'))
  return Number.isNaN(n) ? null : n
}

async function enqueueReportOperation (modoGuardado) {
  const hIni = parseDecimal(form.horometro_inicio)
  const hFin = parseDecimal(form.horometro_termino)
  const stbyCli = parseDecimal(form.horas_standby_cliente) || 0
  const stbyGsp = parseDecimal(form.horas_standby_gsp) || 0

  const units = []
  if (fotoInicio.value.blob instanceof Blob) {
    units.push({
      blob: toRaw(fotoInicio.value.blob),
      fieldPath: 'id_doc_foto_inicio',
      transform: 'ID_DOC',
      meta: {
        modulo: 'reports',
        tipo_doc: 'HOROMETRO_INICIO',
        name_doc_orig: `horometro_inicio_${idProyecto}_${fechaReport}.jpg`
      }
    })
  }
  if (modoGuardado === 'COMPLETO_CIERRE' && fotoTermino.value.blob instanceof Blob) {
    units.push({
      blob: toRaw(fotoTermino.value.blob),
      fieldPath: 'id_doc_foto_termino',
      transform: 'ID_DOC',
      meta: {
        modulo: 'reports',
        tipo_doc: 'HOROMETRO_TERMINO',
        name_doc_orig: `horometro_termino_${idProyecto}_${fechaReport}.jpg`
      }
    })
  }
  if (modoGuardado === 'COMPLETO_CIERRE' && !form.contingencia_sin_firma && firmaCliente.value.blob instanceof Blob) {
    units.push({
      blob: toRaw(firmaCliente.value.blob),
      fieldPath: 'id_doc_firma_cliente',
      transform: 'ID_DOC',
      meta: {
        modulo: 'reports',
        tipo_doc: 'FIRMA_MANDANTE',
        name_doc_orig: `firma_mandante_${idProyecto}_${fechaReport}.png`
      }
    })
  }

  const payload = {
    modo_guardado: modoGuardado,
    id_proyecto: idProyecto,
    id_equipo: ot.value?.id_equipo || null,
    id_user_operador: ot.value?.id_user_operador || getUserIdFromStorage(),
    id_user_rigger: ot.value?.id_user_rigger || null,
    fecha_reporte: fechaReport,
    hora_inicio: form.hora_inicio,
    horometro_inicio: hIni,
    id_doc_foto_inicio: fotoInicio.value.id_doc || null,
    device_timestamp: new Date().toISOString()
  }

  if (modoGuardado === 'COMPLETO_CIERRE') {
    Object.assign(payload, {
      hora_termino: form.hora_termino,
      horas_colacion: Number((form.minutos_colacion / 60).toFixed(2)),
      horas_operadas: calculoHoras.value.efectivas,
      horas_standby_cliente: stbyCli,
      horas_standby_gsp: stbyGsp,
      motivo_standby: form.motivo_standby.trim() || null,
      horometro_termino: hFin,
      id_doc_foto_termino: fotoTermino.value.id_doc || null,
      id_doc_firma_cliente: !form.contingencia_sin_firma ? (firmaCliente.value.id_doc || null) : null,
      observacion_trabajo: form.observacion_trabajo.trim(),
      notas_mecanicas_gsp: form.notas_mecanicas_gsp.trim(),
      contingencia_sin_firma: Boolean(form.contingencia_sin_firma),
      cliente_nombre: form.contingencia_sin_firma ? '' : form.cliente_nombre.trim(),
      cliente_rut: form.contingencia_sin_firma ? '' : form.cliente_rut.trim(),
      cliente_cargo: form.contingencia_sin_firma ? '' : (form.cliente_cargo.trim() || 'Supervisor en Obra'),
      motivo_sin_firma_cliente: form.contingencia_sin_firma ? form.motivo_sin_firma_cliente.trim() : ''
    })
  }

  const op = {
    id_proyecto: idProyecto,
    ot_code: ot.value?.code || `OT #${idProyecto}`,
    action_key: 'report',
    target_date: fechaReport,
    draft_key: draftKey,
    label: modoGuardado === 'PARCIAL_INICIO'
      ? `Inicio Report Diario ${fechaBadge.value}`
      : `Report Diario ${fechaBadge.value}`,
    route_path: `/v2/ot/${idProyecto}/report?fecha=${fechaReport}`,
    method: 'POST',
    url: '/reports/pwa-v2/guardar-unificado',
    payload,
    units
  }

  // Persistir también estado local de inicio para disponibilidad offline en la tarde
  await persistJornadaCatalogoPreservingBlob()
  jornadaIniciadaLocal.value = true

  const existing = await syncStore.findOutboxByAction(idProyecto, 'report', fechaReport)
  if (existing && existing.estado_sync !== 'SINCRONIZANDO') {
    await syncStore.replaceQueuedOperation(existing.client_uuid, op)
  } else {
    await syncStore.queueOperation(op)
  }
}

async function executeSubmit (bypassHorometroWarning = false) {
  if (isDisabled.value || submitting.value) return
  feedbackMsg.value = ''
  syncHoraFromParts('ini')
  syncHoraFromParts('fin')

  // Validar Sección A (siempre obligatoria)
  if (!/^\d{2}:\d{2}$/.test(form.hora_inicio)) {
    showError('Ingresa una Hora de Inicio válida (HH:MM).')
    return
  }
  const hIni = parseDecimal(form.horometro_inicio)
  if (hIni === null || hIni < 0) {
    showError('Ingresa el Horómetro Superestructura Inicial.')
    return
  }

  // Modo PARCIAL_INICIO
  if (!isModoCierre.value) {
    submitting.value = true
    try {
      await enqueueReportOperation('PARCIAL_INICIO')
      feedbackType.value = 'success'
      feedbackMsg.value = 'Avance de inicio guardado. Puedes completar el cierre al finalizar la jornada.'
      setTimeout(() => goBackToOt(), 700)
    } catch (err) {
      showError(err?.message || 'No se pudo guardar el avance de inicio.')
    } finally {
      submitting.value = false
    }
    return
  }

  // Modo COMPLETO_CIERRE: sin bloqueos por firma, nombre o RUT del mandante (sube tal cual lo que tenga)
  if (!/^\d{2}:\d{2}$/.test(form.hora_termino)) {
    showError('Ingresa una Hora de Término válida (HH:MM).')
    return
  }
  const hFin = parseDecimal(form.horometro_termino)
  if (hFin === null || hFin < 0) {
    showError('Ingresa el Horómetro Superestructura Término.')
    return
  }
  if (estadoHorometroTermino.value.tipo === 'ERROR_MENOR') {
    showError(estadoHorometroTermino.value.mensaje)
    return
  }
  if (!bypassHorometroWarning && estadoHorometroTermino.value.tipo === 'WARNING_DISPARADO') {
    showHorometroWarningModal.value = true
    return
  }

  submitting.value = true
  try {
    await enqueueReportOperation('COMPLETO_CIERRE')
    feedbackType.value = 'success'
    feedbackMsg.value = 'Report Diario guardado y enviado a cola de sincronización.'
    setTimeout(() => goBackToOt(), 700)
  } catch (err) {
    showError(err?.message || 'No se pudo guardar el Report Diario.')
  } finally {
    submitting.value = false
  }
}

function handleSubmit () {
  executeSubmit(false)
}

function confirmarCierreConWarning () {
  showHorometroWarningModal.value = false
  executeSubmit(true)
}

function goBackToOt () {
  router.push(`/v2/ot/${idProyecto}`)
}

async function hydrateFromServerIfAvailable () {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return
  try {
    const res = await api.get(`/reports/proyecto/${idProyecto}`, { timeout: 5000 })
    const rows = Array.isArray(res?.data?.data) ? res.data.data : (Array.isArray(res?.data) ? res.data : [])
    const match = rows.find((r) => String(r.fecha_reporte || '').slice(0, 10) === fechaReport)
    if (!match) return

    const extractHm = (ts) => {
      if (!ts) return ''
      const d = new Date(ts)
      if (Number.isNaN(d.getTime())) return ''
      return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
    }

    hydrateFromData({
      hora_inicio: extractHm(match.fecha_inicio_servicio) || '08:00',
      horometro_inicio: match.horometro_inicio ?? '',
      hora_termino: match.fecha_termino_servicio ? extractHm(match.fecha_termino_servicio) : '',
      minutos_colacion: match.horas_colacion !== undefined && match.horas_colacion !== null
        ? Math.round(Number(match.horas_colacion) * 60)
        : 60,
      horometro_termino: match.horometro_termino ?? '',
      horas_standby_cliente: match.horas_standby_cliente ?? '',
      horas_standby_gsp: match.horas_standby_gsp ?? '',
      motivo_standby: match.motivo_standby || '',
      observacion_trabajo: match.observacion_trabajo || '',
      notas_mecanicas_gsp: match.notas_mecanicas_gsp || '',
      contingencia_sin_firma: Boolean(match.ajustes_analista?.contingencia_sin_firma),
      motivo_sin_firma_cliente: match.ajustes_analista?.motivo_sin_firma_cliente || '',
      cliente_nombre: match.cliente_nombre || '',
      cliente_rut: match.cliente_rut || '',
      cliente_cargo: match.cliente_cargo || 'Supervisor en Obra',
      id_doc_foto_inicio: match.id_doc_foto_inicio || null,
      id_doc_foto_termino: match.id_doc_foto_termino || null,
      id_doc_firma_cliente: match.id_doc_firma_cliente || null
    })
  } catch {
    // Silencioso en modo offline o si no existe en servidor aún
  }
}

onMounted(async () => {
  try {
    await syncStore.refreshState()

    const list = await fetchServiciosVentanaV2()
    ot.value = list.find((item) => Number(item.id_proyecto) === idProyecto) || null

    // Orden estricto de hidratación:
    // 1) Registro pendiente en Outbox (prioridad sobre respaldo silencioso)
    if (existingQueued.value) {
      const qp = existingQueued.value.payload || {}
      const qu = Array.isArray(existingQueued.value.units) ? existingQueued.value.units : []
      const qBlobs = {}
      const uIni = qu.find((u) => u.key === 'foto_inicio')
      if (uIni?.blob instanceof Blob) qBlobs.foto_inicio = uIni.blob
      const uFin = qu.find((u) => u.key === 'foto_termino')
      if (uFin?.blob instanceof Blob) qBlobs.foto_termino = uFin.blob
      const uFir = qu.find((u) => u.key === 'firma_cliente')
      if (uFir?.blob instanceof Blob) qBlobs.firma_cliente = uFir.blob
      hydrateFromData({
        ...qp,
        id_doc_foto_inicio: uIni?.id_doc || qp.id_doc_foto_inicio || null,
        id_doc_foto_termino: uFin?.id_doc || qp.id_doc_foto_termino || null,
        id_doc_firma_cliente: uFir?.id_doc || qp.id_doc_firma_cliente || null
      }, qBlobs)
      return
    }

    // 2) Respaldo silencioso de recuperación ante interrupción
    const draft = await syncStore.loadDraft(draftKey)
    if (draft) {
      hydrateFromData(draft.payload || {}, draft.blobs || {})
      return
    }

    // 3) Estado local de jornada iniciada (store_catalogos)
    const localJornada = await getCatalogoV2(jornadaStorageKey)
    if (localJornada) {
      jornadaIniciadaLocal.value = true
      hydrateFromData(localJornada)
      return
    }

    // 4) Datos de servidor si ya viene EN_CURSO (o CERRADO_WEB / ENVIADO_APP)
    const serverEstado = ot.value?.reports_ventana?.[fechaReport]?.estado
    if (serverEstado && serverEstado !== 'SIN_REPORT') {
      await hydrateFromServerIfAvailable()
    }
  } finally {
    hydratedReady.value = true
  }
})
</script>
