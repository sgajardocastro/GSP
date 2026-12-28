<template>
  <div class="min-h-screen bg-[#F4F6FA] text-[#0B1C30] pb-24">
    <div class="max-w-md mx-auto px-4 pt-4 flex flex-col gap-3.5">
      <!-- Cabecera Stitch Light -->
      <header class="bg-white border border-[#CBD5E1] rounded-2xl p-4 shadow-xs flex flex-col gap-3">
        <div class="flex items-start justify-between gap-2">
          <div>
            <h1 class="text-lg font-extrabold text-[#0B1C30] leading-tight">
              Taller Móvil
            </h1>
            <p class="text-xs font-semibold text-[#464651] mt-0.5">
              Órdenes de mantenimiento (OTM), avisos de falla y ficha técnica
            </p>
          </div>
          <button
            type="button"
            class="min-h-[38px] px-2.5 rounded-xl bg-[#EEF1FA] border border-[#CBD5E1] text-xs font-extrabold text-[#161E70] inline-flex items-center gap-1 shrink-0 active:scale-[0.98]"
            :disabled="cargando"
            @click="cargarDatos"
          >
            <v-icon size="16" color="#161E70" :class="{ 'animate-spin': cargando }">
              mdi-refresh
            </v-icon>
            <span>Actualizar</span>
          </button>
        </div>

        <!-- 3 Acciones Rápidas Stitch Light -->
        <div class="grid grid-cols-3 gap-2">
          <button
            type="button"
            class="min-h-[48px] px-2 rounded-xl bg-[#161E70] text-white text-xs font-extrabold inline-flex flex-col items-center justify-center gap-0.5 shadow-xs active:scale-[0.98]"
            @click="abrirNuevaOtModal()"
          >
            <v-icon size="18" color="#FFFFFF">mdi-plus-circle-outline</v-icon>
            <span>Nueva OTM</span>
          </button>

          <button
            type="button"
            class="min-h-[48px] px-2 rounded-xl bg-[#FEE2E2] text-[#991B1B] border border-[#FCA5A5] text-xs font-extrabold inline-flex flex-col items-center justify-center gap-0.5 active:scale-[0.98]"
            @click="abrirAvisoModal()"
          >
            <v-icon size="18" color="#991B1B">mdi-alert-octagon-outline</v-icon>
            <span>Reportar Falla</span>
          </button>

          <button
            type="button"
            class="min-h-[48px] px-2 rounded-xl bg-white border-2 border-[#CBD5E1] text-[#161E70] text-xs font-extrabold inline-flex flex-col items-center justify-center gap-0.5 active:scale-[0.98]"
            @click="mostrarScanner = true"
          >
            <v-icon size="18" color="#161E70">mdi-qrcode-scan</v-icon>
            <span>Escanear QR</span>
          </button>
        </div>
      </header>

      <!-- Banners Feedback Stitch Light -->
      <div
        v-if="feedbackError"
        class="rounded-2xl bg-[#FEE2E2] border border-[#FCA5A5] px-3.5 py-2.5 text-xs font-extrabold text-[#991B1B] flex items-center justify-between gap-2"
      >
        <span>{{ feedbackError }}</span>
        <button type="button" class="shrink-0" @click="feedbackError = ''">
          <v-icon size="16" color="#991B1B">mdi-close</v-icon>
        </button>
      </div>

      <div
        v-if="feedbackSuccess"
        class="rounded-2xl bg-[#DCFCE7] border border-[#86EFAC] px-3.5 py-2.5 text-xs font-extrabold text-[#166534] flex items-center justify-between gap-2"
      >
        <span>{{ feedbackSuccess }}</span>
        <button type="button" class="shrink-0" @click="feedbackSuccess = ''">
          <v-icon size="16" color="#166534">mdi-close</v-icon>
        </button>
      </div>

      <!-- Pestañas internas Stitch Light -->
      <div class="grid grid-cols-2 gap-2 bg-white border border-[#CBD5E1] rounded-2xl p-1.5 shadow-xs">
        <button
          type="button"
          class="min-h-[42px] rounded-xl text-xs font-extrabold transition-colors inline-flex items-center justify-center gap-1.5"
          :class="vistaActiva === 'OTS' ? 'bg-[#161E70] text-white' : 'text-[#464651] hover:bg-[#F4F6FA]'"
          @click="vistaActiva = 'OTS'"
        >
          <v-icon size="16" :color="vistaActiva === 'OTS' ? '#FFFFFF' : '#464651'">
            mdi-clipboard-text-outline
          </v-icon>
          <span>OTMs ({{ ots.length }})</span>
        </button>

        <button
          type="button"
          class="min-h-[42px] rounded-xl text-xs font-extrabold transition-colors inline-flex items-center justify-center gap-1.5"
          :class="vistaActiva === 'FLOTA' ? 'bg-[#161E70] text-white' : 'text-[#464651] hover:bg-[#F4F6FA]'"
          @click="vistaActiva = 'FLOTA'"
        >
          <v-icon size="16" :color="vistaActiva === 'FLOTA' ? '#FFFFFF' : '#464651'">
            mdi-truck-outline
          </v-icon>
          <span>Radar Flota ({{ radarFlota.length }})</span>
        </button>
      </div>

      <!-- Buscador compartido -->
      <div class="bg-white border border-[#CBD5E1] rounded-2xl p-3 shadow-xs flex flex-col gap-2.5">
        <div class="relative">
          <input
            v-model="busquedaTexto"
            type="text"
            placeholder="Buscar por patente, código, folio o falla..."
            class="w-full bg-[#F4F6FA] border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl min-h-[46px] pl-9 pr-9 text-sm font-bold text-[#0B1C30] outline-none"
          >
          <v-icon
            size="18"
            color="#464651"
            class="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
          >
            mdi-magnify
          </v-icon>
          <button
            v-if="busquedaTexto"
            type="button"
            class="absolute right-2.5 top-1/2 -translate-y-1/2 p-1"
            @click="busquedaTexto = ''"
          >
            <v-icon size="16" color="#464651">mdi-close-circle</v-icon>
          </button>
        </div>

        <!-- Chips de filtro en Tab OTS -->
        <div v-if="vistaActiva === 'OTS'" class="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          <button
            v-for="chip in chipsEstado"
            :key="chip"
            type="button"
            class="px-3 min-h-[34px] rounded-full text-[11px] font-extrabold border shrink-0 transition-colors"
            :class="filtroEstado === chip
              ? 'bg-[#161E70] border-[#161E70] text-white'
              : 'bg-[#F4F6FA] border-[#CBD5E1] text-[#464651]'"
            @click="filtroEstado = chip"
          >
            {{ chip.replace('_', ' ') }}
          </button>
        </div>
      </div>

      <!-- Loading -->
      <div
        v-if="cargando"
        class="bg-white border border-[#CBD5E1] rounded-2xl p-6 flex flex-col items-center justify-center gap-2 text-center"
      >
        <span class="w-7 h-7 rounded-full border-3 border-[#161E70] border-t-transparent animate-spin" />
        <p class="text-xs font-extrabold text-[#464651]">
          Cargando órdenes y flota de taller...
        </p>
      </div>

      <!-- TAB 1: BANDEJA DE OTMs -->
      <section v-else-if="vistaActiva === 'OTS'" class="flex flex-col gap-2.5">
        <div
          v-if="otsFiltradas.length === 0"
          class="bg-white border border-[#CBD5E1] rounded-2xl p-6 text-center text-xs font-bold text-[#464651]"
        >
          No se encontraron órdenes de mantenimiento para el filtro actual.
        </div>

        <article
          v-for="ot in otsFiltradas"
          :key="ot.id_ot"
          class="bg-white border border-[#CBD5E1] rounded-2xl p-4 shadow-xs flex flex-col gap-2 active:scale-[0.99] cursor-pointer"
          @click="irADetalleOt(ot.id_ot)"
        >
          <div class="flex items-center justify-between gap-2">
            <span class="text-sm font-extrabold text-[#161E70]">
              {{ ot.numero_ot || ot.folio || `OTM #${ot.id_ot}` }}
            </span>

            <div class="flex items-center gap-1.5 shrink-0">
              <span
                class="px-2 py-0.5 rounded-full text-[10px] font-extrabold border"
                :class="prioridadBadgeClass(ot.prioridad)"
              >
                P{{ ot.prioridad || 2 }}
              </span>
              <span
                class="px-2 py-0.5 rounded-full text-[10px] font-extrabold border"
                :class="estadoBadgeClass(ot.estado)"
              >
                {{ ot.estado || 'ABIERTA' }}
              </span>
            </div>
          </div>

          <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-bold text-[#0B1C30]">
            <span class="inline-flex items-center gap-1">
              <v-icon size="14" color="#161E70">mdi-wrench-outline</v-icon>
              {{ ot.tipo_mantenimiento || 'CORRECTIVO' }}
            </span>
            <span v-if="ot.patente" class="inline-flex items-center gap-1 font-mono bg-[#EEF1FA] px-2 py-0.5 rounded-md text-[#161E70]">
              {{ ot.patente }}
            </span>
            <span v-if="ot.equipo_codigo" class="text-[#464651]">
              {{ ot.equipo_codigo }}
            </span>
          </div>

          <p class="text-xs font-semibold text-[#464651] line-clamp-2 leading-relaxed">
            {{ ot.descripcion_falla || 'Sin descripción de falla registrada' }}
          </p>

          <div class="pt-1.5 border-t border-[#E2E8F0] flex items-center justify-between text-[11px] font-bold text-[#464651]">
            <span class="inline-flex items-center gap-1">
              <v-icon size="14" color="#464651">mdi-account-hard-hat-outline</v-icon>
              {{ ot.nombre_tecnico || 'Por asignar' }}
            </span>
            <span class="text-[#161E70] font-extrabold inline-flex items-center gap-0.5">
              Abrir expediente
              <v-icon size="14" color="#161E70">mdi-chevron-right</v-icon>
            </span>
          </div>
        </article>
      </section>

      <!-- TAB 2: RADAR DE FLOTA -->
      <section v-else class="flex flex-col gap-2.5">
        <div
          v-if="equiposFiltrados.length === 0"
          class="bg-white border border-[#CBD5E1] rounded-2xl p-6 text-center text-xs font-bold text-[#464651]"
        >
          No se encontraron equipos para "{{ busquedaTexto }}".
        </div>

        <article
          v-for="eq in equiposFiltrados"
          :key="eq.id_equipo"
          class="bg-white border border-[#CBD5E1] rounded-2xl p-4 shadow-xs flex flex-col gap-2.5"
        >
          <div class="flex items-start justify-between gap-2">
            <div>
              <div class="flex items-center gap-2">
                <span class="px-2 py-0.5 rounded-md bg-[#EEF1FA] text-[#161E70] font-mono text-xs font-extrabold">
                  {{ eq.patente || 'S/P' }}
                </span>
                <span v-if="eq.equipo_codigo" class="text-xs font-bold text-[#464651]">
                  {{ eq.equipo_codigo }}
                </span>
              </div>
              <h3 class="text-sm font-extrabold text-[#0B1C30] mt-1">
                {{ [eq.marca, eq.modelo].filter(Boolean).join(' ') || eq.equipo_nombre || 'Equipo de Flota' }}
              </h3>
            </div>

            <div class="text-right shrink-0">
              <div class="text-[10px] font-extrabold uppercase text-[#464651]">
                Horómetro Grúa
              </div>
              <div class="text-sm font-extrabold text-[#161E70] font-mono">
                {{ Number(eq.horometro_grua_acumulado || 0).toLocaleString('es-CL') }} hrs
              </div>
            </div>
          </div>

          <div class="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              class="min-h-[42px] px-3 rounded-xl bg-[#EEF1FA] border border-[#CBD5E1] text-xs font-extrabold text-[#161E70] inline-flex items-center justify-center gap-1.5 active:scale-[0.98]"
              @click="abrirFichaClinica(eq)"
            >
              <v-icon size="16" color="#161E70">mdi-file-document-outline</v-icon>
              <span>Abrir Ficha 360°</span>
            </button>

            <button
              type="button"
              class="min-h-[42px] px-3 rounded-xl bg-[#161E70] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 active:scale-[0.98]"
              @click="abrirNuevaOtModal(eq)"
            >
              <v-icon size="16" color="#FFFFFF">mdi-wrench-plus-outline</v-icon>
              <span>Crear OTM</span>
            </button>
          </div>
        </article>
      </section>
    </div>

    <!-- MODAL 1: NUEVA OTM -->
    <Teleport to="body">
      <div
        v-if="mostrarNuevaOtModal"
        class="fixed inset-0 z-[9990] bg-[#0B1C30]/50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      >
        <div class="w-full max-w-md max-h-[92vh] bg-[#F4F6FA] rounded-t-3xl sm:rounded-2xl border border-[#CBD5E1] flex flex-col overflow-hidden">
          <header class="bg-white border-b border-[#CBD5E1] px-4 py-3 flex items-center justify-between">
            <h2 class="text-sm font-extrabold text-[#0B1C30]">
              Nueva Orden de Mantenimiento (OTM)
            </h2>
            <button
              type="button"
              class="min-h-[36px] px-2.5 rounded-xl bg-[#F4F6FA] border border-[#CBD5E1] text-xs font-extrabold text-[#0B1C30]"
              @click="mostrarNuevaOtModal = false"
            >
              Cerrar
            </button>
          </header>

          <form class="flex-1 overflow-y-auto p-4 flex flex-col gap-3" @submit.prevent="submitNuevaOt">
            <div v-if="errorModalOt" class="rounded-xl bg-[#FEE2E2] border border-[#FCA5A5] px-3 py-2 text-xs font-extrabold text-[#991B1B]">
              {{ errorModalOt }}
            </div>

            <div class="flex flex-col gap-1">
              <label class="text-xs font-extrabold text-[#0B1C30]">Equipo *</label>
              <select
                v-model="formNuevaOt.id_equipo"
                required
                class="bg-white border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl min-h-[46px] px-3 text-sm font-bold text-[#0B1C30] outline-none"
                @change="onEquipoNuevaOtChange"
              >
                <option :value="null" disabled>Seleccione un equipo...</option>
                <option v-for="eq in radarFlota" :key="eq.id_equipo" :value="eq.id_equipo">
                  {{ eq.patente }} • {{ eq.marca }} {{ eq.modelo }}
                </option>
              </select>
            </div>

            <div class="grid grid-cols-2 gap-2.5">
              <div class="flex flex-col gap-1">
                <label class="text-xs font-extrabold text-[#0B1C30]">Tipo</label>
                <select
                  v-model="formNuevaOt.tipo_mantenimiento"
                  class="bg-white border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl min-h-[46px] px-3 text-sm font-bold text-[#0B1C30] outline-none"
                >
                  <option value="CORRECTIVO">CORRECTIVO</option>
                  <option value="PREVENTIVO">PREVENTIVO</option>
                  <option value="PREDICTIVO">PREDICTIVO</option>
                </select>
              </div>

              <div class="flex flex-col gap-1">
                <label class="text-xs font-extrabold text-[#0B1C30]">Prioridad</label>
                <select
                  v-model.number="formNuevaOt.prioridad"
                  class="bg-white border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl min-h-[46px] px-3 text-sm font-bold text-[#0B1C30] outline-none"
                >
                  <option :value="1">P1 - Crítica</option>
                  <option :value="2">P2 - Alta / Normal</option>
                  <option :value="3">P3 - Programada</option>
                </select>
              </div>
            </div>

            <div class="flex flex-col gap-1">
              <label class="text-xs font-extrabold text-[#0B1C30]">Alcance</label>
              <select
                v-model="formNuevaOt.alcance_mantenimiento"
                class="bg-white border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl min-h-[46px] px-3 text-sm font-bold text-[#0B1C30] outline-none"
              >
                <option value="SUPERESTRUCTURA_GRUA">SUPERESTRUCTURA_GRUA</option>
                <option value="CAMION_CHASIS">CAMION_CHASIS</option>
                <option value="INTEGRAL">INTEGRAL</option>
              </select>
            </div>

            <div class="flex flex-col gap-1">
              <label class="text-xs font-extrabold text-[#0B1C30]">Técnico Responsable</label>
              <select
                v-model="formNuevaOt.id_tecnico_responsable"
                class="bg-white border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl min-h-[46px] px-3 text-sm font-bold text-[#0B1C30] outline-none"
              >
                <option :value="null">Por asignar</option>
                <option v-for="t in tecnicos" :key="t.id_user" :value="t.id_user">
                  {{ t.nombre_completo || t.name_frst }}
                </option>
              </select>
            </div>

            <div class="grid grid-cols-3 gap-2">
              <div class="flex flex-col gap-1">
                <label class="text-[11px] font-extrabold text-[#0B1C30]">H. Grúa</label>
                <input
                  v-model.number="formNuevaOt.horometro_grua_inicio"
                  type="number"
                  step="0.1"
                  class="bg-white border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl min-h-[46px] px-2.5 text-sm font-bold text-[#0B1C30] outline-none"
                >
              </div>
              <div class="flex flex-col gap-1">
                <label class="text-[11px] font-extrabold text-[#0B1C30]">H. Chasis</label>
                <input
                  v-model.number="formNuevaOt.horometro_chasis_inicio"
                  type="number"
                  step="0.1"
                  class="bg-white border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl min-h-[46px] px-2.5 text-sm font-bold text-[#0B1C30] outline-none"
                >
              </div>
              <div class="flex flex-col gap-1">
                <label class="text-[11px] font-extrabold text-[#0B1C30]">Odómetro</label>
                <input
                  v-model.number="formNuevaOt.odometro_inicio"
                  type="number"
                  step="1"
                  class="bg-white border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl min-h-[46px] px-2.5 text-sm font-bold text-[#0B1C30] outline-none"
                >
              </div>
            </div>

            <div class="flex flex-col gap-1">
              <label class="text-xs font-extrabold text-[#0B1C30]">Descripción de Falla / Trabajo *</label>
              <textarea
                v-model="formNuevaOt.descripcion_falla"
                rows="3"
                required
                placeholder="Detalle el síntoma o trabajo requerido..."
                class="bg-white border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl p-3 text-sm font-bold text-[#0B1C30] outline-none"
              />
            </div>

            <button
              type="submit"
              :disabled="guardandoNuevaOt"
              class="w-full min-h-[48px] rounded-xl bg-[#161E70] text-white text-sm font-extrabold disabled:opacity-50"
            >
              {{ guardandoNuevaOt ? 'Creando OTM...' : 'Crear OTM y Abrir Expediente' }}
            </button>
          </form>
        </div>
      </div>
    </Teleport>

    <!-- MODAL 2: REPORTAR AVERÍA / FALLA -->
    <Teleport to="body">
      <div
        v-if="mostrarAvisoModal"
        class="fixed inset-0 z-[9990] bg-[#0B1C30]/50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      >
        <div class="w-full max-w-md max-h-[92vh] bg-[#F4F6FA] rounded-t-3xl sm:rounded-2xl border border-[#CBD5E1] flex flex-col overflow-hidden">
          <header class="bg-white border-b border-[#CBD5E1] px-4 py-3 flex items-center justify-between">
            <h2 class="text-sm font-extrabold text-[#991B1B]">
              Reportar Avería / Falla en Terreno
            </h2>
            <button
              type="button"
              class="min-h-[36px] px-2.5 rounded-xl bg-[#F4F6FA] border border-[#CBD5E1] text-xs font-extrabold text-[#0B1C30]"
              @click="mostrarAvisoModal = false"
            >
              Cerrar
            </button>
          </header>

          <form class="flex-1 overflow-y-auto p-4 flex flex-col gap-3" @submit.prevent="submitAvisoFalla">
            <div v-if="errorModalAviso" class="rounded-xl bg-[#FEE2E2] border border-[#FCA5A5] px-3 py-2 text-xs font-extrabold text-[#991B1B]">
              {{ errorModalAviso }}
            </div>

            <div class="flex flex-col gap-1">
              <label class="text-xs font-extrabold text-[#0B1C30]">Equipo *</label>
              <select
                v-model="formAviso.id_equipo"
                required
                class="bg-white border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl min-h-[46px] px-3 text-sm font-bold text-[#0B1C30] outline-none"
              >
                <option :value="null" disabled>Seleccione un equipo...</option>
                <option v-for="eq in radarFlota" :key="eq.id_equipo" :value="eq.id_equipo">
                  {{ eq.patente }} • {{ eq.marca }} {{ eq.modelo }}
                </option>
              </select>
            </div>

            <div class="grid grid-cols-2 gap-2.5">
              <div class="flex flex-col gap-1">
                <label class="text-xs font-extrabold text-[#0B1C30]">Criticidad</label>
                <select
                  v-model="formAviso.criticidad"
                  class="bg-white border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl min-h-[46px] px-3 text-sm font-bold text-[#0B1C30] outline-none"
                >
                  <option value="DETENIDO">DETENIDO</option>
                  <option value="DEGRADADO">DEGRADADO</option>
                  <option value="OBSERVACION">OBSERVACION</option>
                </select>
              </div>

              <div class="flex flex-col gap-1">
                <label class="text-xs font-extrabold text-[#0B1C30]">Horómetro (Opcional)</label>
                <input
                  v-model.number="formAviso.horometro"
                  type="number"
                  step="0.1"
                  placeholder="Ej: 1250"
                  class="bg-white border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl min-h-[46px] px-3 text-sm font-bold text-[#0B1C30] outline-none"
                >
              </div>
            </div>

            <div class="flex flex-col gap-1">
              <label class="text-xs font-extrabold text-[#0B1C30]">Síntoma / Descripción *</label>
              <textarea
                v-model="formAviso.descripcion_sintoma"
                rows="3"
                required
                placeholder="Describa la falla observada..."
                class="bg-white border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl p-3 text-sm font-bold text-[#0B1C30] outline-none"
              />
            </div>

            <PhotoSlotV2
              v-model="fotoAvisoSlot"
              label="Fotografía de Evidencia (Opcional)"
            />

            <button
              type="submit"
              :disabled="guardandoAviso"
              class="w-full min-h-[48px] rounded-xl bg-[#991B1B] text-white text-sm font-extrabold disabled:opacity-50"
            >
              {{ guardandoAviso ? 'Enviando Aviso...' : 'Enviar Reporte de Falla' }}
            </button>
          </form>
        </div>
      </div>
    </Teleport>

    <!-- MODAL 3: FICHA CLÍNICA 360° -->
    <Teleport to="body">
      <div
        v-if="mostrarFichaModal"
        class="fixed inset-0 z-[9990] bg-[#0B1C30]/50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      >
        <div class="w-full max-w-md max-h-[92vh] bg-[#F4F6FA] rounded-t-3xl sm:rounded-2xl border border-[#CBD5E1] flex flex-col overflow-hidden">
          <header class="bg-white border-b border-[#CBD5E1] px-4 py-3 flex items-center justify-between gap-2">
            <div class="min-w-0">
              <div class="text-[11px] font-extrabold uppercase text-[#161E70]">
                Ficha Clínica 360°
              </div>
              <h2 class="text-sm font-extrabold text-[#0B1C30] truncate">
                {{ equipoFicha?.patente }} • {{ equipoFicha?.marca }} {{ equipoFicha?.modelo }}
              </h2>
            </div>
            <button
              type="button"
              class="min-h-[36px] px-2.5 rounded-xl bg-[#F4F6FA] border border-[#CBD5E1] text-xs font-extrabold text-[#0B1C30] shrink-0"
              @click="mostrarFichaModal = false"
            >
              Cerrar
            </button>
          </header>

          <div class="bg-white border-b border-[#CBD5E1] px-4 py-2 grid grid-cols-2 gap-2">
            <button
              type="button"
              class="min-h-[38px] rounded-xl text-xs font-extrabold"
              :class="tabFicha === 'CERTIFICADOS' ? 'bg-[#161E70] text-white' : 'bg-[#F4F6FA] text-[#464651]'"
              @click="tabFicha = 'CERTIFICADOS'"
            >
              Certificados ({{ certsFicha.length }})
            </button>
            <button
              type="button"
              class="min-h-[38px] rounded-xl text-xs font-extrabold"
              :class="tabFicha === 'HISTORIAL' ? 'bg-[#161E70] text-white' : 'bg-[#F4F6FA] text-[#464651]'"
              @click="tabFicha = 'HISTORIAL'"
            >
              Historial OTMs ({{ historialFicha.length }})
            </button>
          </div>

          <div class="flex-1 overflow-y-auto p-4 flex flex-col gap-2.5">
            <div v-if="cargandoFicha" class="text-center py-6 text-xs font-bold text-[#464651]">
              Cargando ficha clínica...
            </div>

            <template v-else-if="tabFicha === 'CERTIFICADOS'">
              <div v-if="certsFicha.length === 0" class="bg-white border border-[#CBD5E1] rounded-2xl p-4 text-center text-xs font-bold text-[#464651]">
                Sin certificados registrados para este equipo.
              </div>
              <div
                v-for="doc in certsFicha"
                :key="doc.id_certificado || doc.id_doc"
                class="bg-white border border-[#CBD5E1] rounded-2xl p-3.5 flex items-center justify-between gap-2"
              >
                <div class="min-w-0">
                  <div class="text-xs font-extrabold text-[#0B1C30] truncate">
                    {{ doc.nombre_tipo || doc.name_doc_orig || 'Certificado Técnico' }}
                  </div>
                  <div class="text-[11px] font-semibold text-[#464651] mt-0.5">
                    Vence: {{ formatearFecha(doc.fecha_vencimiento) }}
                  </div>
                </div>
                <div class="flex items-center gap-2 shrink-0">
                  <span
                    class="px-2 py-0.5 rounded-full text-[10px] font-extrabold border"
                    :class="semaforoCertClass(doc.fecha_vencimiento)"
                  >
                    {{ semaforoCertTexto(doc.fecha_vencimiento) }}
                  </span>
                  <a
                    v-if="doc.id_doc"
                    :href="resolveBackendUrlV2(doc.id_doc, 'archivo')"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="min-h-[34px] px-2.5 rounded-xl bg-[#EEF1FA] border border-[#CBD5E1] text-[11px] font-extrabold text-[#161E70] inline-flex items-center"
                  >
                    Ver
                  </a>
                </div>
              </div>
            </template>

            <template v-else>
              <div v-if="historialFicha.length === 0" class="bg-white border border-[#CBD5E1] rounded-2xl p-4 text-center text-xs font-bold text-[#464651]">
                Sin historial de OTMs previas.
              </div>
              <button
                v-for="h in historialFicha"
                :key="h.id_ot"
                type="button"
                class="w-full text-left bg-white border border-[#CBD5E1] rounded-2xl p-3.5 flex items-center justify-between gap-2 active:scale-[0.99]"
                @click="mostrarFichaModal = false; irADetalleOt(h.id_ot)"
              >
                <div class="min-w-0">
                  <div class="text-xs font-extrabold text-[#161E70]">
                    {{ h.numero_ot || h.folio || `OTM #${h.id_ot}` }} • {{ h.estado }}
                  </div>
                  <div class="text-[11px] font-semibold text-[#464651] truncate mt-0.5">
                    {{ h.descripcion_falla || h.tipo_mantenimiento }}
                  </div>
                </div>
                <v-icon size="16" color="#161E70">mdi-chevron-right</v-icon>
              </button>
            </template>
          </div>
        </div>
      </div>
    </Teleport>

    <!-- ESCÁNER QR STITCH LIGHT -->
    <QrScannerModalV2
      v-model="mostrarScanner"
      titulo="Escanear QR de OTM o Equipo"
      subtitulo="Enfoque el código QR o ingrese patente/OTM"
      @scan="onQrScan"
    />
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import api from '@/services/api'
import PhotoSlotV2 from '@/components/v2/PhotoSlotV2.vue'
import QrScannerModalV2 from '@/components/v2/QrScannerModalV2.vue'
import { subirFotoAStorage } from '@/utils/pwaStorageHelper'
import { getUserIdFromStorage, resolveBackendUrlV2 } from '@/services/pwaV2Service'

const router = useRouter()

const cargando = ref(true)
const vistaActiva = ref('OTS')
const busquedaTexto = ref('')
const filtroEstado = ref('TODAS')
const chipsEstado = ['TODAS', 'EN_PROCESO', 'ABIERTA', 'CERRADA']

const ots = ref([])
const radarFlota = ref([])
const tecnicos = ref([])

const feedbackError = ref('')
const feedbackSuccess = ref('')

// Escáner QR
const mostrarScanner = ref(false)

// Modal Nueva OTM
const mostrarNuevaOtModal = ref(false)
const guardandoNuevaOt = ref(false)
const errorModalOt = ref('')
const formNuevaOt = ref({
  id_equipo: null,
  tipo_mantenimiento: 'CORRECTIVO',
  alcance_mantenimiento: 'SUPERESTRUCTURA_GRUA',
  prioridad: 2,
  id_tecnico_responsable: null,
  horometro_grua_inicio: 0,
  horometro_chasis_inicio: 0,
  odometro_inicio: 0,
  descripcion_falla: ''
})

// Modal Reportar Falla
const mostrarAvisoModal = ref(false)
const guardandoAviso = ref(false)
const errorModalAviso = ref('')
const fotoAvisoSlot = ref({ blob: null, previewUrl: '', id_doc: null })
const formAviso = ref({
  id_equipo: null,
  criticidad: 'DEGRADADO',
  horometro: null,
  descripcion_sintoma: ''
})

// Modal Ficha 360
const mostrarFichaModal = ref(false)
const equipoFicha = ref(null)
const tabFicha = ref('CERTIFICADOS')
const cargandoFicha = ref(false)
const certsFicha = ref([])
const historialFicha = ref([])

function normalizar (val) {
  return String(val || '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase()
}

const otsFiltradas = computed(() => {
  const q = normalizar(busquedaTexto.value)
  return ots.value.filter((o) => {
    if (filtroEstado.value !== 'TODAS' && o.estado !== filtroEstado.value) return false
    if (!q) return true
    return (
      normalizar(o.patente).includes(q) ||
      normalizar(o.equipo_codigo).includes(q) ||
      normalizar(o.numero_ot).includes(q) ||
      normalizar(o.folio).includes(q) ||
      normalizar(o.descripcion_falla).includes(q)
    )
  })
})

const equiposFiltrados = computed(() => {
  const q = normalizar(busquedaTexto.value)
  if (!q) return radarFlota.value
  return radarFlota.value.filter((e) => {
    return (
      normalizar(e.patente).includes(q) ||
      normalizar(e.equipo_codigo).includes(q) ||
      normalizar(e.marca).includes(q) ||
      normalizar(e.modelo).includes(q) ||
      normalizar(e.equipo_nombre).includes(q)
    )
  })
})

function prioridadBadgeClass (p) {
  const n = Number(p || 2)
  if (n === 1) return 'bg-[#FEE2E2] text-[#991B1B] border-[#FCA5A5]'
  if (n === 2) return 'bg-[#FEF3C7] text-[#92400E] border-[#FCD34D]'
  return 'bg-[#F1F5F9] text-[#475569] border-[#CBD5E1]'
}

function estadoBadgeClass (est) {
  if (est === 'EN_PROCESO') return 'bg-[#DBEAFE] text-[#1E40AF] border-[#93C5FD]'
  if (est === 'CERRADA') return 'bg-[#DCFCE7] text-[#166534] border-[#86EFAC]'
  return 'bg-[#EEF1FA] text-[#161E70] border-[#CBD5E1]'
}

async function cargarDatos () {
  cargando.value = true
  feedbackError.value = ''
  try {
    const [resOts, resRadar, resTecnicos] = await Promise.all([
      api.get('/mantenimiento/ots'),
      api.get('/mantenimiento/flota/radar'),
      api.get('/mantenimiento/tecnicos')
    ])
    ots.value = Array.isArray(resOts.data?.data) ? resOts.data.data : []
    radarFlota.value = Array.isArray(resRadar.data?.data) ? resRadar.data.data : []
    tecnicos.value = Array.isArray(resTecnicos.data?.data) ? resTecnicos.data.data : []
  } catch (err) {
    feedbackError.value = err.response?.data?.error || err.message || 'Error al cargar datos de Taller'
  } finally {
    cargando.value = false
  }
}

function irADetalleOt (idOt) {
  router.push(`/v2/taller/ot/${idOt}`)
}

function onQrScan (codigoRaw) {
  const code = String(codigoRaw || '').trim()
  if (!code) return

  const upper = code.toUpperCase()
  if (upper.startsWith('GSP:OT:')) {
    const token = code.slice(7).trim()
    const match = ots.value.find(
      (o) => String(o.id_ot) === token || o.numero_ot === token || o.folio === token
    )
    if (match) {
      irADetalleOt(match.id_ot)
      return
    }
    if (/^\d+$/.test(token)) {
      irADetalleOt(token)
      return
    }
  }

  const matchDirecto = ots.value.find(
    (o) =>
      normalizar(o.numero_ot) === normalizar(code) ||
      normalizar(o.folio) === normalizar(code) ||
      String(o.id_ot) === code
  )
  if (matchDirecto) {
    irADetalleOt(matchDirecto.id_ot)
    return
  }

  busquedaTexto.value = code
  vistaActiva.value = 'FLOTA'
}

function onEquipoNuevaOtChange () {
  const eq = radarFlota.value.find((e) => e.id_equipo === formNuevaOt.value.id_equipo)
  if (!eq) return
  formNuevaOt.value.horometro_grua_inicio = Number(eq.horometro_grua_acumulado || eq.horometro_actual || 0)
  formNuevaOt.value.horometro_chasis_inicio = Number(eq.horometro_chasis_acumulado || 0)
  formNuevaOt.value.odometro_inicio = Number(eq.odometro_acumulado || 0)
}

function abrirNuevaOtModal (eq = null) {
  errorModalOt.value = ''
  formNuevaOt.value = {
    id_equipo: eq ? eq.id_equipo : null,
    tipo_mantenimiento: 'CORRECTIVO',
    alcance_mantenimiento: 'SUPERESTRUCTURA_GRUA',
    prioridad: 2,
    id_tecnico_responsable: null,
    horometro_grua_inicio: eq ? Number(eq.horometro_grua_acumulado || eq.horometro_actual || 0) : 0,
    horometro_chasis_inicio: eq ? Number(eq.horometro_chasis_acumulado || 0) : 0,
    odometro_inicio: eq ? Number(eq.odometro_acumulado || 0) : 0,
    descripcion_falla: ''
  }
  mostrarNuevaOtModal.value = true
}

async function submitNuevaOt () {
  errorModalOt.value = ''
  if (!formNuevaOt.value.id_equipo || !formNuevaOt.value.descripcion_falla.trim()) {
    errorModalOt.value = 'Seleccione un equipo e ingrese la descripción de la falla.'
    return
  }
  guardandoNuevaOt.value = true
  try {
    const uid = getUserIdFromStorage()
    const payload = {
      ...formNuevaOt.value,
      horometro_inicio: Number(formNuevaOt.value.horometro_grua_inicio || 0),
      id_user: uid,
      id_user_creador: uid
    }
    const res = await api.post('/mantenimiento/ots', payload)
    const idOtCreada = res.data?.data?.id_ot
    if (idOtCreada) {
      mostrarNuevaOtModal.value = false
      irADetalleOt(idOtCreada)
    } else {
      mostrarNuevaOtModal.value = false
      feedbackSuccess.value = 'OTM creada correctamente.'
      await cargarDatos()
    }
  } catch (err) {
    errorModalOt.value = err.response?.data?.error || err.message || 'No se pudo crear la OTM'
  } finally {
    guardandoNuevaOt.value = false
  }
}

function abrirAvisoModal () {
  errorModalAviso.value = ''
  fotoAvisoSlot.value = { blob: null, previewUrl: '', id_doc: null }
  formAviso.value = {
    id_equipo: null,
    criticidad: 'DEGRADADO',
    horometro: null,
    descripcion_sintoma: ''
  }
  mostrarAvisoModal.value = true
}

async function submitAvisoFalla () {
  errorModalAviso.value = ''
  if (!formAviso.value.id_equipo || !formAviso.value.descripcion_sintoma.trim()) {
    errorModalAviso.value = 'Seleccione un equipo y describa el síntoma.'
    return
  }
  guardandoAviso.value = true
  try {
    let idDoc = null
    let url = ''
    if (fotoAvisoSlot.value?.blob instanceof Blob) {
      idDoc = await subirFotoAStorage(fotoAvisoSlot.value.blob, {
        modulo: 'mantenimiento',
        tipo_doc: 'AVISO_FALLA',
        name_doc_orig: `aviso_${Date.now()}.jpg`
      })
      if (idDoc) {
        url = resolveBackendUrlV2(idDoc, 'storage')
      }
    }

    await api.post('/mantenimiento/avisos', {
      id_equipo: formAviso.value.id_equipo,
      criticidad: formAviso.value.criticidad,
      descripcion: formAviso.value.descripcion_sintoma.trim(),
      descripcion_sintoma: formAviso.value.descripcion_sintoma.trim(),
      horometro: Number(formAviso.value.horometro || 0) || null,
      id_user: getUserIdFromStorage(),
      fotos: idDoc ? [{ id_doc: idDoc, url }] : []
    })

    mostrarAvisoModal.value = false
    feedbackSuccess.value = 'Aviso de falla reportado correctamente.'
    await cargarDatos()
  } catch (err) {
    errorModalAviso.value = err.response?.data?.error || err.message || 'No se pudo enviar el aviso'
  } finally {
    guardandoAviso.value = false
  }
}

async function abrirFichaClinica (eq) {
  equipoFicha.value = eq
  tabFicha.value = 'CERTIFICADOS'
  mostrarFichaModal.value = true
  cargandoFicha.value = true
  certsFicha.value = []
  historialFicha.value = []
  try {
    const [resCerts, resHoja] = await Promise.all([
      api.get(`/tequ-equipos/${eq.id_equipo}/certificados`).catch(() => ({ data: { data: [] } })),
      api.get(`/mantenimiento/equipo/${eq.id_equipo}/hoja-vida`).catch(() => ({ data: { data: {} } }))
    ])
    certsFicha.value = Array.isArray(resCerts.data?.data) ? resCerts.data.data : []
    const hoja = resHoja.data?.data || {}
    historialFicha.value = Array.isArray(hoja.ots) ? hoja.ots : []
  } catch {
    /* ignore */
  } finally {
    cargandoFicha.value = false
  }
}

function diffDiasVencimiento (dateStr) {
  if (!dateStr) return -1
  try {
    const [y, m, d] = String(dateStr).split('T')[0].split('-').map(Number)
    const expiry = new Date(y, m - 1, d)
    const now = new Date()
    now.setHours(0, 0, 0, 0)
    return Math.floor((expiry - now) / (1000 * 60 * 60 * 24))
  } catch {
    return -1
  }
}

function semaforoCertTexto (dateStr) {
  const diff = diffDiasVencimiento(dateStr)
  if (diff < 0) return 'Vencido'
  if (diff <= 30) return 'Por Vencer'
  return 'Vigente'
}

function semaforoCertClass (dateStr) {
  const diff = diffDiasVencimiento(dateStr)
  if (diff < 0) return 'bg-[#FEE2E2] text-[#991B1B] border-[#FCA5A5]'
  if (diff <= 30) return 'bg-[#FEF3C7] text-[#92400E] border-[#FCD34D]'
  return 'bg-[#DCFCE7] text-[#166534] border-[#86EFAC]'
}

function formatearFecha (dateStr) {
  if (!dateStr) return 'S/I'
  const parts = String(dateStr).split('T')[0].split('-')
  return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : dateStr
}

onMounted(() => {
  cargarDatos()
})
</script>
