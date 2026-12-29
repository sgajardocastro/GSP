<template>
  <div class="min-h-screen bg-[#F4F6FA] text-[#0B1C30] flex flex-col pb-24">
    <!-- Subcabecera Stitch Light -->
    <div class="bg-white border-b border-[#CBD5E1] px-4 py-2.5">
      <div class="max-w-md mx-auto flex flex-col gap-2">
        <div class="flex items-center justify-between gap-2">
          <button
            type="button"
            class="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-xl bg-white border-2 border-[#94A3B8] text-xs font-extrabold text-[#0B1C30] active:scale-[0.99]"
            @click="onBackHeader"
          >
            <v-icon size="18" color="#0B1C30">mdi-arrow-left</v-icon>
            <span>{{ pasoActual > 1 && !cotizacionExitosa ? 'Paso anterior' : 'Mis Servicios' }}</span>
          </button>

          <div class="flex items-center gap-2">
            <span
              class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-extrabold"
              :class="isOnline ? 'bg-[#DCFCE7] text-[#006E2D]' : 'bg-[#FEF3C7] text-[#904D00]'"
            >
              <span
                class="w-2 h-2 rounded-full"
                :class="isOnline ? 'bg-[#006E2D]' : 'bg-[#904D00]'"
              />
              {{ isOnline ? 'En línea' : 'Sin señal' }}
            </span>

            <span
              v-if="!cotizacionExitosa"
              class="px-2.5 py-1 rounded-lg bg-[#161E70] text-white text-[11px] font-extrabold tabular-nums"
            >
              Paso {{ pasoActual }} / 3
            </span>
          </div>
        </div>

        <div class="flex items-baseline justify-between gap-2">
          <div class="min-w-0">
            <h1 class="text-lg font-extrabold text-[#0B1C30] leading-tight truncate">
              Cotizador Express
            </h1>
            <p class="text-xs font-semibold text-[#464651] mt-0.5 truncate">
              {{ empresaEmisoraActiva.nombre }} · {{ empresaEmisoraActiva.rut }}
            </p>
          </div>
        </div>
      </div>
    </div>

    <main class="flex-1 w-full max-w-md mx-auto px-4 py-4 flex flex-col gap-4">
      <!-- =================================================================== -->
      <!-- PANTALLA DE ÉXITO STITCH LIGHT                                      -->
      <!-- =================================================================== -->
      <section
        v-if="cotizacionExitosa"
        aria-label="Cotización emitida con éxito"
        class="bg-white rounded-2xl border-2 border-[#006E2D] p-5 shadow-sm flex flex-col gap-4"
      >
        <div class="flex items-start gap-3">
          <div class="w-11 h-11 rounded-2xl bg-[#DCFCE7] flex items-center justify-center shrink-0">
            <v-icon size="26" color="#006E2D">mdi-check-decagram</v-icon>
          </div>
          <div class="min-w-0">
            <span class="inline-block px-2 py-0.5 rounded-md bg-[#DCFCE7] text-[#006E2D] text-[10px] font-extrabold uppercase tracking-wider">
              Presupuesto Oficial Emitido
            </span>
            <h2 class="text-lg font-extrabold text-[#0B1C30] leading-snug mt-0.5">
              Folio {{ resultadoCotizacion.codi_proyecto }}
            </h2>
            <p class="text-xs font-semibold text-[#464651]">
              Registrado en CRM y compilado en PDF con membrete oficial.
            </p>
          </div>
        </div>

        <!-- Ficha resumen oficial -->
        <div class="rounded-2xl bg-[#F4F6FA] border border-[#CBD5E1] p-3.5 flex flex-col gap-2 text-xs">
          <div class="flex items-center justify-between gap-2 pb-2 border-b border-[#CBD5E1]">
            <span class="font-bold text-[#464651]">Empresa Emisora</span>
            <span class="font-extrabold text-[#161E70] text-right">{{ empresaEmisoraActiva.nombre }}</span>
          </div>
          <div class="flex items-center justify-between gap-2 pb-2 border-b border-[#CBD5E1]">
            <span class="font-bold text-[#464651]">Cliente Mandante</span>
            <span class="font-extrabold text-[#0B1C30] text-right truncate max-w-[200px]">{{ form.cliente.nombre }}</span>
          </div>
          <div class="flex items-center justify-between gap-2 pb-2 border-b border-[#CBD5E1]">
            <span class="font-bold text-[#464651]">Servicio / Modalidad</span>
            <span class="font-bold text-[#0B1C30] text-right">{{ form.servicio.subcategoria }} · {{ form.servicio.unidad }}</span>
          </div>
          <div class="flex items-center justify-between gap-2 pb-2 border-b border-[#CBD5E1]">
            <span class="font-bold text-[#464651]">Total Neto</span>
            <span class="text-sm font-extrabold text-[#0B1C30] tabular-nums">{{ formatCLP(resultadoCotizacion.total_neto ?? totalNeto) }}</span>
          </div>
          <div class="flex items-center justify-between gap-2">
            <span class="font-extrabold text-[#006E2D]">Total IVA Incl. (19%)</span>
            <span class="text-base font-extrabold text-[#006E2D] tabular-nums">{{ formatCLP(resultadoCotizacion.total_general ?? totalGeneral) }}</span>
          </div>
        </div>

        <!-- Acciones principales -->
        <div class="flex flex-col gap-2.5">
          <button
            type="button"
            class="w-full min-h-[54px] px-4 rounded-2xl bg-[#006E2D] text-white text-sm font-extrabold flex items-center justify-center gap-2 shadow-sm active:scale-[0.99]"
            @click="despacharWhatsApp"
          >
            <v-icon size="20" color="#FFFFFF">mdi-whatsapp</v-icon>
            <span>Enviar por WhatsApp al Cliente</span>
          </button>

          <button
            v-if="resolvedPdfUrl"
            type="button"
            class="w-full min-h-[50px] px-4 rounded-2xl bg-white border-2 border-[#161E70] text-[#161E70] text-sm font-extrabold flex items-center justify-center gap-2 active:scale-[0.99]"
            @click="verPdfOficial"
          >
            <v-icon size="20" color="#161E70">mdi-file-pdf-box</v-icon>
            <span>Ver / Descargar PDF Oficial</span>
          </button>
        </div>

        <div class="grid grid-cols-2 gap-2.5 pt-1 border-t border-[#E2E8F0]">
          <button
            type="button"
            class="min-h-[46px] px-3 rounded-xl bg-[#F4F6FA] border border-[#CBD5E1] text-xs font-extrabold text-[#0B1C30] active:scale-[0.99]"
            @click="reiniciarFormulario"
          >
            + Nueva Cotización
          </button>
          <button
            type="button"
            class="min-h-[46px] px-3 rounded-xl bg-[#EEF1FA] border border-[#CBD5E1] text-xs font-extrabold text-[#161E70] active:scale-[0.99]"
            @click="router.push('/v2/servicios')"
          >
            Volver a Mis Servicios
          </button>
        </div>
      </section>

      <!-- =================================================================== -->
      <!-- FLUJO 3 PASOS                                                       -->
      <!-- =================================================================== -->
      <template v-else>
        <!-- Stepper visual Stitch Light -->
        <nav
          aria-label="Progreso de cotización"
          class="bg-white rounded-2xl border border-[#CBD5E1] p-3 flex items-center justify-between gap-1"
        >
          <button
            type="button"
            class="flex items-center gap-1.5 text-left"
            @click="pasoActual = 1"
          >
            <span
              class="w-7 h-7 rounded-full text-xs font-extrabold flex items-center justify-center shrink-0"
              :class="pasoActual === 1
                ? 'bg-[#161E70] text-white'
                : (pasoActual > 1 ? 'bg-[#006E2D] text-white' : 'bg-[#F4F6FA] text-[#464651] border border-[#CBD5E1]')"
            >
              {{ pasoActual > 1 ? '✓' : '1' }}
            </span>
            <span
              class="text-xs font-extrabold"
              :class="pasoActual === 1 ? 'text-[#161E70]' : 'text-[#464651]'"
            >
              Cliente
            </span>
          </button>

          <div class="h-0.5 flex-1 mx-1.5 bg-[#CBD5E1]" />

          <button
            type="button"
            class="flex items-center gap-1.5 text-left"
            :disabled="!paso1Valido"
            @click="irAPaso(2)"
          >
            <span
              class="w-7 h-7 rounded-full text-xs font-extrabold flex items-center justify-center shrink-0"
              :class="pasoActual === 2
                ? 'bg-[#161E70] text-white'
                : (pasoActual > 2 ? 'bg-[#006E2D] text-white' : 'bg-[#F4F6FA] text-[#464651] border border-[#CBD5E1]')"
            >
              {{ pasoActual > 2 ? '✓' : '2' }}
            </span>
            <span
              class="text-xs font-extrabold"
              :class="pasoActual === 2 ? 'text-[#161E70]' : 'text-[#464651]'"
            >
              Servicio
            </span>
          </button>

          <div class="h-0.5 flex-1 mx-1.5 bg-[#CBD5E1]" />

          <button
            type="button"
            class="flex items-center gap-1.5 text-left"
            :disabled="!paso1Valido || !paso2Valido"
            @click="irAPaso(3)"
          >
            <span
              class="w-7 h-7 rounded-full text-xs font-extrabold flex items-center justify-center shrink-0"
              :class="pasoActual === 3
                ? 'bg-[#161E70] text-white'
                : 'bg-[#F4F6FA] text-[#464651] border border-[#CBD5E1]'"
            >
              3
            </span>
            <span
              class="text-xs font-extrabold"
              :class="pasoActual === 3 ? 'text-[#161E70]' : 'text-[#464651]'"
            >
              Resumen
            </span>
          </button>
        </nav>

        <!-- Banner de borrador restaurado / feedback -->
        <div
          v-if="feedbackSuccess"
          role="status"
          class="rounded-2xl bg-[#DCFCE7] border border-[#86EFAC] p-3.5 text-xs font-extrabold text-[#006E2D] flex items-center justify-between gap-2"
        >
          <span>{{ feedbackSuccess }}</span>
          <button
            type="button"
            class="text-[11px] underline shrink-0"
            @click="feedbackSuccess = ''"
          >
            Cerrar
          </button>
        </div>

        <div
          v-if="errorValidacion"
          role="alert"
          class="rounded-2xl bg-[#FEE2E2] border border-[#FCA5A5] p-3.5 text-xs font-extrabold text-[#991B1B]"
        >
          {{ errorValidacion }}
        </div>

        <!-- =============================================================== -->
        <!-- PASO 1: EMPRESA EMISORA, CLIENTE Y OBRA                         -->
        <!-- =============================================================== -->
        <section
          v-if="pasoActual === 1"
          class="flex flex-col gap-4"
        >
          <!-- 1.1 Empresa Emisora del Holding -->
          <div class="bg-white rounded-2xl border border-[#CBD5E1] p-4 shadow-sm flex flex-col gap-3">
            <div>
              <h2 class="text-xs font-extrabold text-[#161E70] uppercase tracking-wider">
                1. Empresa Emisora del Holding
              </h2>
              <p class="text-[11px] font-semibold text-[#464651] mt-0.5">
                Define razón social, RUT y membrete oficial del PDF
              </p>
            </div>

            <div class="grid grid-cols-2 gap-2">
              <button
                v-for="emp in empresasHolding"
                :key="emp.id_empresa"
                type="button"
                :aria-pressed="form.id_empresa_emisora === emp.id_empresa"
                class="min-h-[58px] p-2.5 rounded-2xl border-2 text-left flex flex-col justify-center transition active:scale-[0.99]"
                :class="form.id_empresa_emisora === emp.id_empresa
                  ? 'bg-[#161E70] text-white border-[#161E70] shadow-sm'
                  : 'bg-white text-[#0B1C30] border-[#CBD5E1]'"
                @click="form.id_empresa_emisora = emp.id_empresa"
              >
                <span class="text-xs font-extrabold leading-tight truncate">
                  {{ emp.nombre }}
                </span>
                <span
                  class="text-[10px] font-mono font-bold mt-0.5"
                  :class="form.id_empresa_emisora === emp.id_empresa ? 'text-white/85' : 'text-[#464651]'"
                >
                  {{ emp.rut }}
                </span>
              </button>
            </div>
          </div>

          <!-- 1.2 Cliente Existente vs Prospecto Rápido -->
          <div class="bg-white rounded-2xl border border-[#CBD5E1] p-4 shadow-sm flex flex-col gap-3.5">
            <div class="flex items-center justify-between gap-2">
              <h2 class="text-xs font-extrabold text-[#161E70] uppercase tracking-wider">
                2. Cliente Mandante y Contacto
              </h2>
            </div>

            <!-- Selector bimodal Cliente Existente / + Prospecto Rápido -->
            <div class="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#F4F6FA] border border-[#CBD5E1]">
              <button
                type="button"
                class="min-h-[40px] px-2.5 rounded-lg text-xs font-extrabold transition"
                :class="modoCliente === 'existente'
                  ? 'bg-[#161E70] text-white shadow-sm'
                  : 'bg-transparent text-[#464651]'"
                @click="modoCliente = 'existente'"
              >
                Cliente Existente
              </button>
              <button
                type="button"
                class="min-h-[40px] px-2.5 rounded-lg text-xs font-extrabold transition"
                :class="modoCliente === 'prospecto'
                  ? 'bg-[#E8681A] text-white shadow-sm'
                  : 'bg-transparent text-[#464651]'"
                @click="activarProspectoRapido"
              >
                + Prospecto Rápido
              </button>
            </div>

            <!-- Buscador predictivo sobre /empresas -->
            <div v-if="modoCliente === 'existente'" class="flex flex-col gap-2">
              <div v-if="form.cliente.id_empresa" class="rounded-xl bg-[#F4F6FA] border-2 border-[#161E70] p-3 flex items-start justify-between gap-2">
                <div class="min-w-0">
                  <span class="text-[10px] font-extrabold uppercase tracking-wider text-[#161E70]">
                    Cliente de Cartera Seleccionado
                  </span>
                  <div class="text-sm font-extrabold text-[#0B1C30] truncate">
                    {{ form.cliente.nombre }}
                  </div>
                  <div class="text-[11px] font-mono font-bold text-[#464651]">
                    RUT: {{ form.cliente.rut || 'Sin RUT registrado' }}
                  </div>
                </div>
                <button
                  type="button"
                  class="px-2.5 py-1.5 rounded-lg bg-white border border-[#94A3B8] text-xs font-extrabold text-[#161E70] shrink-0"
                  @click="limpiarClienteSeleccionado"
                >
                  Cambiar
                </button>
              </div>

              <div v-else class="flex flex-col gap-1.5">
                <label for="cot-buscar-empresa" class="text-xs font-extrabold text-[#0B1C30]">
                  Buscar en cartera por Razón Social, Nombre o RUT
                </label>
                <div class="relative">
                  <input
                    id="cot-buscar-empresa"
                    v-model="busquedaEmpresa"
                    type="text"
                    autocomplete="off"
                    placeholder="Ej: Besalco, Arauco, Finning, 76.123..."
                    class="w-full bg-white border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl min-h-[48px] pl-10 pr-3.5 text-sm font-bold text-[#0B1C30] outline-none"
                    @input="onBuscarEmpresaInput"
                  >
                  <v-icon
                    size="18"
                    color="#464651"
                    class="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  >
                    mdi-magnify
                  </v-icon>
                </div>

                <div v-if="cargandoEmpresas" class="text-xs font-bold text-[#464651] py-1">
                  Buscando clientes en cartera...
                </div>

                <div
                  v-else-if="resultadosEmpresas.length > 0"
                  class="rounded-xl border border-[#CBD5E1] bg-white overflow-hidden divide-y divide-[#E2E8F0] max-h-52 overflow-y-auto"
                >
                  <button
                    v-for="emp in resultadosEmpresas"
                    :key="emp.id_empresa"
                    type="button"
                    class="w-full px-3 py-2.5 text-left active:bg-[#F4F6FA] flex items-center justify-between gap-2"
                    @click="seleccionarClienteCartera(emp)"
                  >
                    <div class="min-w-0">
                      <div class="text-xs font-extrabold text-[#0B1C30] truncate">
                        {{ emp.razon_social || emp.name_empresa }}
                      </div>
                      <div class="text-[11px] font-mono font-semibold text-[#464651] truncate">
                        {{ emp.rut_empresa || 'Sin RUT' }}
                        <span v-if="emp.fono_contacto"> · {{ emp.fono_contacto }}</span>
                      </div>
                    </div>
                    <v-icon size="18" color="#161E70">mdi-chevron-right</v-icon>
                  </button>
                </div>
              </div>

              <!-- Chips de contactos si el cliente tiene contactos asociados -->
              <div v-if="contactosEmpresa.length > 0" class="flex flex-col gap-1.5">
                <span class="text-[11px] font-extrabold text-[#464651]">
                  Contactos frecuentes de este cliente:
                </span>
                <div class="flex flex-wrap gap-1.5">
                  <button
                    v-for="ct in contactosEmpresa"
                    :key="ct.id_contacto || ct.nombre"
                    type="button"
                    class="px-2.5 py-1.5 rounded-xl bg-[#EEF1FA] border border-[#CBD5E1] text-[11px] font-extrabold text-[#161E70]"
                    @click="aplicarContacto(ct)"
                  >
                    {{ ct.nombre }}
                  </button>
                </div>
              </div>
            </div>

            <!-- Campos de Cliente y Contacto (autocomplete="off") -->
            <div class="flex flex-col gap-3">
              <div class="flex flex-col gap-1">
                <label class="text-xs font-extrabold text-[#0B1C30]">
                  Razón Social / Nombre Mandante <span class="text-[#991B1B]">*</span>
                </label>
                <input
                  v-model="form.cliente.nombre"
                  type="text"
                  autocomplete="off"
                  placeholder="Ej: Constructora Santa Fe S.A."
                  class="w-full bg-white border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl min-h-[48px] px-3.5 text-sm font-bold text-[#0B1C30] outline-none"
                >
              </div>

              <div class="flex flex-col gap-1">
                <label class="text-xs font-extrabold text-[#0B1C30]">
                  RUT Mandante <span class="text-[#464651] font-semibold">(opcional en prospecto)</span>
                </label>
                <input
                  v-model="form.cliente.rut"
                  type="text"
                  autocomplete="off"
                  placeholder="Ej: 76.543.210-K"
                  class="w-full bg-white border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl min-h-[46px] px-3.5 text-sm font-bold font-mono text-[#0B1C30] outline-none"
                >
              </div>

              <div class="flex flex-col gap-1">
                <label class="text-xs font-extrabold text-[#0B1C30]">
                  Nombre Contacto <span class="text-[#991B1B]">*</span>
                </label>
                <input
                  v-model="form.cliente.contacto_nombre"
                  type="text"
                  autocomplete="off"
                  placeholder="Ej: Rodrigo Muñoz (Jefe de Obra)"
                  class="w-full bg-white border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl min-h-[48px] px-3.5 text-sm font-bold text-[#0B1C30] outline-none"
                >
              </div>

              <div class="flex flex-col gap-1">
                <label class="text-xs font-extrabold text-[#0B1C30]">
                  Teléfono WhatsApp <span class="text-[#991B1B]">*</span>
                </label>
                <div class="flex items-stretch gap-2">
                  <span class="inline-flex items-center px-3 rounded-xl bg-[#F4F6FA] border-2 border-[#CBD5E1] text-xs font-extrabold font-mono text-[#161E70] shrink-0">
                    +569
                  </span>
                  <input
                    :value="telefonoOchoDigitos"
                    type="tel"
                    inputmode="numeric"
                    autocomplete="off"
                    maxlength="11"
                    placeholder="87654321"
                    class="flex-1 bg-white border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl min-h-[48px] px-3.5 text-sm font-bold font-mono text-[#0B1C30] outline-none"
                    @input="onTelefonoInput($event.target.value)"
                  >
                </div>
              </div>

              <div class="flex flex-col gap-1">
                <label class="text-xs font-extrabold text-[#0B1C30]">
                  Correo Electrónico <span class="text-[#464651] font-semibold">(opcional)</span>
                </label>
                <input
                  v-model="form.cliente.email"
                  type="email"
                  autocomplete="off"
                  placeholder="contacto@cliente.cl"
                  class="w-full bg-white border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl min-h-[46px] px-3.5 text-sm font-bold text-[#0B1C30] outline-none"
                >
              </div>
            </div>
          </div>

          <!-- 1.3 Obra / Faena -->
          <div class="bg-white rounded-2xl border border-[#CBD5E1] p-4 shadow-sm flex flex-col gap-3">
            <h2 class="text-xs font-extrabold text-[#161E70] uppercase tracking-wider">
              3. Ubicación de Obra / Faena
            </h2>

            <div class="flex flex-col gap-1">
              <label class="text-xs font-extrabold text-[#0B1C30]">
                Nombre Obra / Faena <span class="text-[#991B1B]">*</span>
              </label>
              <input
                v-model="form.cliente.obra_nombre"
                type="text"
                autocomplete="off"
                placeholder="Ej: Montaje Nave Industrial Planta Coronel"
                class="w-full bg-white border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl min-h-[48px] px-3.5 text-sm font-bold text-[#0B1C30] outline-none"
              >
            </div>

            <div class="flex flex-col gap-1">
              <label class="text-xs font-extrabold text-[#0B1C30]">
                Comuna / Ciudad
              </label>
              <input
                v-model="form.cliente.obra_comuna"
                type="text"
                autocomplete="off"
                placeholder="Ej: Coronel / Concepción"
                class="w-full bg-white border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl min-h-[46px] px-3.5 text-sm font-bold text-[#0B1C30] outline-none"
              >
            </div>
          </div>

          <!-- Botonera inferior Paso 1 -->
          <div class="flex items-center">
            <button
              type="button"
              class="w-full min-h-[52px] px-4 rounded-2xl bg-[#161E70] text-white text-sm font-extrabold flex items-center justify-center gap-2 active:scale-[0.99]"
              @click="avanzarDesdePaso1"
            >
              <span>Continuar a Servicio</span>
              <v-icon size="18" color="#FFFFFF">mdi-arrow-right</v-icon>
            </button>
          </div>
        </section>

        <!-- =============================================================== -->
        <!-- PASO 2: LÍNEA DE NEGOCIO, EQUIPO Y MODALIDAD CANÓNICA           -->
        <!-- =============================================================== -->
        <section
          v-else-if="pasoActual === 2"
          class="flex flex-col gap-4"
        >
          <!-- 2.1 Selector de las 4 Líneas de Negocio Canónicas -->
          <div class="bg-white rounded-2xl border border-[#CBD5E1] p-4 shadow-sm flex flex-col gap-3">
            <h2 class="text-xs font-extrabold text-[#161E70] uppercase tracking-wider">
              1. Línea de Negocio Canónica
            </h2>

            <div class="grid grid-cols-2 gap-2">
              <button
                v-for="ln in lineasNegocioUI"
                :key="ln.codigo"
                type="button"
                :aria-pressed="form.servicio.linea_negocio === ln.codigo"
                class="min-h-[58px] p-2.5 rounded-2xl border-2 text-left flex flex-col justify-center transition active:scale-[0.99]"
                :class="form.servicio.linea_negocio === ln.codigo
                  ? 'bg-[#161E70] text-white border-[#161E70] shadow-sm'
                  : 'bg-white text-[#0B1C30] border-[#CBD5E1]'"
                @click="seleccionarLineaNegocio(ln.codigo)"
              >
                <div class="flex items-center gap-1.5">
                  <v-icon size="16" :color="form.servicio.linea_negocio === ln.codigo ? '#FFFFFF' : '#E8681A'">
                    {{ ln.icon }}
                  </v-icon>
                  <span class="text-xs font-extrabold">{{ ln.codigo }}</span>
                </div>
                <span
                  class="text-[11px] font-semibold mt-0.5 truncate"
                  :class="form.servicio.linea_negocio === ln.codigo ? 'text-white/90' : 'text-[#464651]'"
                >
                  {{ ln.subtitulo }}
                </span>
              </button>
            </div>

            <!-- Subcategoría / Equipo -->
            <div class="flex flex-col gap-1.5 pt-1">
              <label for="cot-subcategoria" class="text-xs font-extrabold text-[#0B1C30]">
                Subcategoría / Equipo <span class="text-[#991B1B]">*</span>
              </label>
              <select
                id="cot-subcategoria"
                :value="opcionSeleccionadaKey"
                class="w-full bg-white border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl min-h-[48px] px-3.5 text-sm font-extrabold text-[#0B1C30] outline-none"
                @change="onSubcategoriaChange($event.target.value)"
              >
                <option
                  v-for="op in opcionesLineaActiva"
                  :key="op.key"
                  :value="op.key"
                >
                  {{ op.subcategoria }}{{ op.equipos_activos ? ` (${op.equipos_activos} disp.)` : '' }}
                </option>
              </select>
            </div>

            <!-- Descripción comercial editable -->
            <div class="flex flex-col gap-1">
              <label class="text-xs font-extrabold text-[#0B1C30]">
                Descripción Comercial de la Línea <span class="text-[#991B1B]">*</span>
              </label>
              <input
                v-model="form.servicio.descripcion"
                type="text"
                autocomplete="off"
                placeholder="Descripción que aparecerá en la cotización PDF"
                class="w-full bg-white border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl min-h-[46px] px-3.5 text-xs font-bold text-[#0B1C30] outline-none"
              >
            </div>
          </div>

          <!-- 2.2 Modalidad de Cobro Canónica (CERO DISTORSIÓN 9x) -->
          <div class="bg-white rounded-2xl border border-[#CBD5E1] p-4 shadow-sm flex flex-col gap-3.5">
            <div>
              <h2 class="text-xs font-extrabold text-[#161E70] uppercase tracking-wider">
                2. Modalidad de Cobro Canónica
              </h2>
              <p class="text-[11px] font-semibold text-[#464651] mt-0.5">
                Cálculo exacto simétrico con el motor oficial de valorización
              </p>
            </div>

            <!-- Selector explícito de las 5 unidades canónicas -->
            <div class="flex flex-col gap-1.5">
              <label for="cot-unidad" class="text-xs font-extrabold text-[#0B1C30]">
                Unidad / Modalidad <span class="text-[#991B1B]">*</span>
              </label>
              <select
                id="cot-unidad"
                :value="form.servicio.unidad"
                class="w-full bg-white border-2 border-[#161E70] rounded-xl min-h-[48px] px-3.5 text-sm font-extrabold text-[#161E70] outline-none"
                @change="cambiarModalidadCobro($event.target.value)"
              >
                <option
                  v-for="u in unidadesCanonicas"
                  :key="u.unidad"
                  :value="u.unidad"
                >
                  {{ u.label }}
                </option>
              </select>
            </div>

            <!-- Aviso preventivo cuando se cambia modalidad y se ajusta tarifa sugerida -->
            <div
              v-if="avisoAjusteTarifa"
              class="rounded-xl bg-[#EEF1FA] border border-[#CBD5E1] px-3 py-2 text-[11px] font-bold text-[#161E70]"
            >
              {{ avisoAjusteTarifa }}
            </div>

            <!-- A) Horas Diarias Minimas -->
            <template v-if="form.servicio.unidad === 'Horas Diarias Minimas'">
              <div class="grid grid-cols-2 gap-3">
                <div class="flex flex-col gap-1">
                  <label class="text-xs font-extrabold text-[#0B1C30]">Días *</label>
                  <input
                    v-model.number="form.servicio.cantidad_dias"
                    type="number"
                    min="1"
                    inputmode="numeric"
                    class="w-full bg-white border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl min-h-[48px] px-3.5 text-sm font-extrabold text-[#0B1C30] tabular-nums outline-none"
                  >
                </div>

                <div class="flex flex-col gap-1">
                  <label class="text-xs font-extrabold text-[#0B1C30]">Piso Hrs/Día *</label>
                  <input
                    v-model.number="form.servicio.piso_minimo_horas"
                    type="number"
                    min="1"
                    max="24"
                    inputmode="numeric"
                    class="w-full bg-white border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl min-h-[48px] px-3.5 text-sm font-extrabold text-[#0B1C30] tabular-nums outline-none"
                  >
                </div>
              </div>

              <!-- Chips rápidos piso horario -->
              <div class="flex items-center gap-2">
                <span class="text-[11px] font-bold text-[#464651]">Piso rápido:</span>
                <button
                  v-for="h in [8, 9, 10]"
                  :key="h"
                  type="button"
                  class="px-3 py-1.5 rounded-xl border text-xs font-extrabold tabular-nums"
                  :class="Number(form.servicio.piso_minimo_horas) === h
                    ? 'bg-[#161E70] text-white border-[#161E70]'
                    : 'bg-[#F4F6FA] text-[#0B1C30] border-[#CBD5E1]'"
                  @click="form.servicio.piso_minimo_horas = h"
                >
                  {{ h }}h
                </button>
              </div>

              <div class="flex flex-col gap-1">
                <label class="text-xs font-extrabold text-[#0B1C30]">
                  Tarifa por Hora ($/hr) <span class="text-[#991B1B]">*</span>
                </label>
                <input
                  v-model.number="form.servicio.valor_unitario"
                  type="number"
                  min="0"
                  step="1000"
                  inputmode="numeric"
                  class="w-full bg-white border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl min-h-[48px] px-3.5 text-base font-extrabold text-[#0B1C30] tabular-nums outline-none"
                >
              </div>
            </template>

            <!-- B) Valor Fijo Diario -->
            <template v-else-if="form.servicio.unidad === 'Valor Fijo Diario'">
              <div class="grid grid-cols-3 gap-3">
                <div class="flex flex-col gap-1">
                  <label class="text-xs font-extrabold text-[#0B1C30]">Días *</label>
                  <input
                    v-model.number="form.servicio.cantidad_dias"
                    type="number"
                    min="1"
                    inputmode="numeric"
                    class="w-full bg-white border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl min-h-[48px] px-3 text-sm font-extrabold text-[#0B1C30] tabular-nums outline-none"
                  >
                </div>

                <div class="col-span-2 flex flex-col gap-1">
                  <label class="text-xs font-extrabold text-[#0B1C30]">
                    Tarifa Diaria ($/día) <span class="text-[#991B1B]">*</span>
                  </label>
                  <input
                    v-model.number="form.servicio.valor_unitario"
                    type="number"
                    min="0"
                    step="10000"
                    inputmode="numeric"
                    class="w-full bg-white border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl min-h-[48px] px-3.5 text-base font-extrabold text-[#0B1C30] tabular-nums outline-none"
                  >
                </div>
              </div>
            </template>

            <!-- C) Valor Fijo (Suma Alzada — Cantidad = 1 inmutable SPEC-128) -->
            <template v-else-if="form.servicio.unidad === 'Valor Fijo'">
              <div class="flex items-center justify-between px-3 py-2 rounded-xl bg-[#FEF3C7] border border-[#F59E0B]">
                <span class="text-xs font-extrabold text-[#92400E]">
                  Cobro Único (Cantidad = 1 inmutable)
                </span>
                <span class="px-2 py-0.5 rounded-md bg-white text-[11px] font-extrabold font-mono text-[#92400E]">
                  SPEC-128
                </span>
              </div>

              <div class="flex flex-col gap-1">
                <label class="text-xs font-extrabold text-[#0B1C30]">
                  Valor Fijo Neto ($) <span class="text-[#991B1B]">*</span>
                </label>
                <input
                  v-model.number="form.servicio.valor_unitario"
                  type="number"
                  min="0"
                  step="10000"
                  inputmode="numeric"
                  class="w-full bg-white border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl min-h-[48px] px-3.5 text-base font-extrabold text-[#0B1C30] tabular-nums outline-none"
                >
              </div>
            </template>

            <!-- D) Valor Fijo Mensual -->
            <template v-else-if="form.servicio.unidad === 'Valor Fijo Mensual'">
              <div class="grid grid-cols-3 gap-3">
                <div class="flex flex-col gap-1">
                  <label class="text-xs font-extrabold text-[#0B1C30]">Meses *</label>
                  <input
                    v-model.number="form.servicio.cantidad_meses"
                    type="number"
                    min="1"
                    inputmode="numeric"
                    class="w-full bg-white border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl min-h-[48px] px-3 text-sm font-extrabold text-[#0B1C30] tabular-nums outline-none"
                  >
                </div>

                <div class="col-span-2 flex flex-col gap-1">
                  <label class="text-xs font-extrabold text-[#0B1C30]">
                    Tarifa Mensual ($/mes) <span class="text-[#991B1B]">*</span>
                  </label>
                  <input
                    v-model.number="form.servicio.valor_unitario"
                    type="number"
                    min="0"
                    step="50000"
                    inputmode="numeric"
                    class="w-full bg-white border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl min-h-[48px] px-3.5 text-base font-extrabold text-[#0B1C30] tabular-nums outline-none"
                  >
                </div>
              </div>
            </template>

            <!-- E) Horas Mes Minimas -->
            <template v-else-if="form.servicio.unidad === 'Horas Mes Minimas'">
              <div class="grid grid-cols-2 gap-3">
                <div class="flex flex-col gap-1">
                  <label class="text-xs font-extrabold text-[#0B1C30]">Meses *</label>
                  <input
                    v-model.number="form.servicio.cantidad_meses"
                    type="number"
                    min="1"
                    inputmode="numeric"
                    class="w-full bg-white border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl min-h-[48px] px-3.5 text-sm font-extrabold text-[#0B1C30] tabular-nums outline-none"
                  >
                </div>

                <div class="flex flex-col gap-1">
                  <label class="text-xs font-extrabold text-[#0B1C30]">Bolsa Hrs/Mes *</label>
                  <input
                    v-model.number="form.servicio.bolsa_horas_mes"
                    type="number"
                    min="1"
                    inputmode="numeric"
                    class="w-full bg-white border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl min-h-[48px] px-3.5 text-sm font-extrabold text-[#0B1C30] tabular-nums outline-none"
                  >
                </div>
              </div>

              <div class="flex flex-col gap-1">
                <label class="text-xs font-extrabold text-[#0B1C30]">
                  Tarifa por Hora ($/hr) <span class="text-[#991B1B]">*</span>
                </label>
                <input
                  v-model.number="form.servicio.valor_unitario"
                  type="number"
                  min="0"
                  step="1000"
                  inputmode="numeric"
                  class="w-full bg-white border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl min-h-[48px] px-3.5 text-base font-extrabold text-[#0B1C30] tabular-nums outline-none"
                >
              </div>
            </template>

            <!-- Caja de fórmula matemática explícita en vivo -->
            <div class="rounded-2xl bg-[#F4F6FA] border border-[#CBD5E1] p-3 flex items-center justify-between gap-2">
              <div class="min-w-0">
                <div class="text-[10px] font-extrabold uppercase tracking-wider text-[#464651]">
                  Fórmula Servicio Principal
                </div>
                <div class="text-xs font-extrabold text-[#161E70] font-mono mt-0.5 break-words">
                  {{ formulaServicioTexto }}
                </div>
              </div>
              <div class="text-right shrink-0">
                <div class="text-[10px] font-bold text-[#464651]">Subtotal</div>
                <div class="text-sm font-extrabold text-[#0B1C30] tabular-nums">
                  {{ formatCLP(subtotalServicio) }}
                </div>
              </div>
            </div>
          </div>

          <!-- 2.3 Bloque Traslado / Movilización -->
          <div class="bg-white rounded-2xl border border-[#CBD5E1] p-4 shadow-sm flex flex-col gap-3">
            <div class="flex items-center justify-between gap-2">
              <div>
                <h2 class="text-xs font-extrabold text-[#161E70] uppercase tracking-wider">
                  3. Traslado / Movilización
                </h2>
                <p class="text-[11px] font-semibold text-[#464651]">
                  Flete de movilización y desmovilización a faena
                </p>
              </div>

              <button
                type="button"
                role="switch"
                :aria-checked="form.servicio.incluye_traslado"
                class="min-h-[38px] px-3.5 rounded-full text-xs font-extrabold border-2 transition"
                :class="form.servicio.incluye_traslado
                  ? 'bg-[#006E2D] text-white border-[#006E2D]'
                  : 'bg-[#F4F6FA] text-[#464651] border-[#CBD5E1]'"
                @click="form.servicio.incluye_traslado = !form.servicio.incluye_traslado"
              >
                {{ form.servicio.incluye_traslado ? 'Incluido' : 'Sin traslado' }}
              </button>
            </div>

            <template v-if="form.servicio.incluye_traslado">
              <div class="flex items-center justify-between gap-2">
                <select
                  v-model="form.servicio.unidad_traslado"
                  class="flex-1 bg-white border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl min-h-[44px] px-3 text-xs font-extrabold text-[#0B1C30] outline-none"
                >
                  <option value="Traslado Ida/Vuelta">Traslado Ida/Vuelta</option>
                  <option value="Traslado Ida">Traslado Ida</option>
                  <option value="Traslado Vuelta">Traslado Vuelta</option>
                </select>

                <span class="px-2.5 py-2 rounded-xl bg-[#EEF1FA] border border-[#CBD5E1] text-[11px] font-extrabold text-[#161E70] shrink-0">
                  Cobro Único (Cant. = 1)
                </span>
              </div>

              <div class="flex flex-col gap-1">
                <label class="text-xs font-extrabold text-[#0B1C30]">
                  Valor Flete Neto ($)
                </label>
                <input
                  v-model.number="form.servicio.valor_traslado"
                  type="number"
                  min="0"
                  step="10000"
                  inputmode="numeric"
                  class="w-full bg-white border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl min-h-[48px] px-3.5 text-sm font-extrabold text-[#0B1C30] tabular-nums outline-none"
                >
              </div>
            </template>
          </div>

          <!-- 2.4 Fecha, Condición, Combustible y Matriz 3 Viáticos (V2_3_INDICADORES) -->
          <div class="bg-white rounded-2xl border border-[#CBD5E1] p-4 shadow-sm flex flex-col gap-3.5">
            <h2 class="text-xs font-extrabold text-[#161E70] uppercase tracking-wider">
              4. Condiciones Operativas y Viáticos
            </h2>

            <div class="grid grid-cols-2 gap-3">
              <div class="flex flex-col gap-1">
                <label class="text-xs font-extrabold text-[#0B1C30]">Fecha Inicio Est.</label>
                <input
                  v-model="form.servicio.fecha_estimada_inicio"
                  type="date"
                  class="w-full bg-white border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl min-h-[46px] px-3 text-xs font-extrabold text-[#0B1C30] outline-none"
                >
              </div>

              <div class="flex flex-col gap-1">
                <label class="text-xs font-extrabold text-[#0B1C30]">Condición</label>
                <select
                  v-model="form.condiciones.condicion_servicio"
                  class="w-full bg-white border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl min-h-[46px] px-3 text-xs font-extrabold text-[#0B1C30] outline-none"
                >
                  <option value="programado">Programado</option>
                  <option value="disponibilidad">A Disponibilidad</option>
                </select>
              </div>
            </div>

            <!-- Combustible -->
            <div class="flex flex-col gap-1.5">
              <span class="text-xs font-extrabold text-[#0B1C30]">Suministro de Combustible</span>
              <div class="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  class="min-h-[42px] px-3 rounded-xl border-2 text-xs font-extrabold"
                  :class="!form.condiciones.cliente_pone_combustible
                    ? 'bg-[#161E70] text-white border-[#161E70]'
                    : 'bg-white text-[#464651] border-[#CBD5E1]'"
                  @click="form.condiciones.cliente_pone_combustible = false"
                >
                  {{ etiquetaArrendadorCorto }} / Arrendador
                </button>
                <button
                  type="button"
                  class="min-h-[42px] px-3 rounded-xl border-2 text-xs font-extrabold"
                  :class="form.condiciones.cliente_pone_combustible
                    ? 'bg-[#E8681A] text-white border-[#E8681A]'
                    : 'bg-white text-[#464651] border-[#CBD5E1]'"
                  @click="form.condiciones.cliente_pone_combustible = true"
                >
                  Cliente Mandante
                </button>
              </div>
            </div>

            <!-- Matriz compacta de 3 Viáticos (V2_3_INDICADORES) -->
            <div class="flex flex-col gap-2 pt-1 border-t border-[#E2E8F0]">
              <span class="text-xs font-extrabold text-[#0B1C30]">
                Matriz de Viáticos (Responsable del Costo)
              </span>

              <div
                v-for="item in viaticosRows"
                :key="item.key"
                class="flex items-center justify-between gap-2 py-1"
              >
                <span class="text-xs font-bold text-[#464651]">{{ item.label }}</span>
                <div class="inline-flex rounded-xl bg-[#F4F6FA] border border-[#CBD5E1] p-0.5">
                  <button
                    type="button"
                    class="px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold transition"
                    :class="form.condiciones.viaticos_v2[item.key] === 'CLIENTE'
                      ? 'bg-[#E8681A] text-white'
                      : 'text-[#464651]'"
                    @click="form.condiciones.viaticos_v2[item.key] = 'CLIENTE'"
                  >
                    Cliente
                  </button>
                  <button
                    type="button"
                    class="px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold transition"
                    :class="form.condiciones.viaticos_v2[item.key] === 'SAN_PABLO'
                      ? 'bg-[#161E70] text-white'
                      : 'text-[#464651]'"
                    @click="form.condiciones.viaticos_v2[item.key] = 'SAN_PABLO'"
                  >
                    {{ etiquetaArrendadorCorto }}
                  </button>
                </div>
              </div>
            </div>
          </div>

          <!-- Botonera inferior Paso 2 -->
          <div class="flex items-center gap-2.5">
            <button
              type="button"
              class="min-h-[52px] px-4 rounded-2xl bg-white border-2 border-[#94A3B8] text-xs font-extrabold text-[#0B1C30]"
              @click="pasoActual = 1"
            >
              Anterior
            </button>
            <button
              type="button"
              class="flex-1 min-h-[52px] px-4 rounded-2xl bg-[#161E70] text-white text-sm font-extrabold flex items-center justify-center gap-2 active:scale-[0.99]"
              @click="avanzarDesdePaso2"
            >
              <span>Revisar Totales ({{ formatCLP(totalNeto) }})</span>
              <v-icon size="18" color="#FFFFFF">mdi-arrow-right</v-icon>
            </button>
          </div>
        </section>

        <!-- =============================================================== -->
        <!-- PASO 3: RESUMEN FINANCIERO EXACTO, OBSERVACIONES Y EMISIÓN      -->
        <!-- =============================================================== -->
        <section
          v-else-if="pasoActual === 3"
          class="flex flex-col gap-4"
        >
          <!-- Aviso Stitch Ámbar cuando no hay señal al momento de emitir -->
          <div
            v-if="!isOnline"
            role="status"
            class="rounded-2xl bg-[#FEF3C7] border-2 border-[#D97706] p-4 flex flex-col gap-2.5 text-[#904D00]"
          >
            <div class="flex items-start gap-2">
              <v-icon size="20" color="#904D00" class="shrink-0 mt-0.5">mdi-wifi-off</v-icon>
              <div class="text-xs font-extrabold leading-snug">
                Teléfono sin señal activa. La emisión de folio CRM, PDF oficial y enlace de WhatsApp requiere conexión con el servidor. Tus datos se respaldan automáticamente para emitir apenas recuperes cobertura.
              </div>
            </div>
          </div>

          <!-- Tarjeta blanca Stitch: Desglose comercial y financiero -->
          <div class="bg-white rounded-2xl border border-[#CBD5E1] p-4 shadow-sm flex flex-col gap-3.5">
            <div class="flex items-center justify-between gap-2">
              <h2 class="text-xs font-extrabold text-[#161E70] uppercase tracking-wider">
                Resumen Financiero Oficial
              </h2>
              <span class="px-2.5 py-1 rounded-full bg-[#DCFCE7] text-[#006E2D] text-[11px] font-extrabold">
                Validez de la oferta: 5 días hábiles
              </span>
            </div>

            <!-- Cabecera Emisor -> Mandante -->
            <div class="rounded-xl bg-[#F4F6FA] border border-[#CBD5E1] p-3 flex flex-col gap-1.5 text-xs">
              <div class="flex justify-between gap-2">
                <span class="font-bold text-[#464651]">Emisor:</span>
                <span class="font-extrabold text-[#161E70] text-right">{{ empresaEmisoraActiva.nombre }}</span>
              </div>
              <div class="flex justify-between gap-2">
                <span class="font-bold text-[#464651]">Mandante:</span>
                <span class="font-extrabold text-[#0B1C30] text-right truncate max-w-[200px]">{{ form.cliente.nombre }}</span>
              </div>
              <div class="flex justify-between gap-2">
                <span class="font-bold text-[#464651]">Contacto WhatsApp:</span>
                <span class="font-bold font-mono text-[#0B1C30] text-right">{{ form.cliente.contacto_nombre }} ({{ form.cliente.telefono }})</span>
              </div>
              <div class="flex justify-between gap-2">
                <span class="font-bold text-[#464651]">Obra / Faena:</span>
                <span class="font-bold text-[#0B1C30] text-right truncate max-w-[200px]">
                  {{ [form.cliente.obra_nombre, form.cliente.obra_comuna].filter(Boolean).join(', ') }}
                </span>
              </div>
            </div>

            <!-- Líneas valorizadas -->
            <div class="flex flex-col divide-y divide-[#E2E8F0] border-y border-[#CBD5E1] py-1">
              <!-- Línea 1: Servicio Principal -->
              <div class="py-2.5 flex items-start justify-between gap-3">
                <div class="min-w-0">
                  <div class="text-xs font-extrabold text-[#0B1C30]">
                    {{ form.servicio.subcategoria }}
                  </div>
                  <div class="text-[11px] font-semibold text-[#464651] mt-0.5">
                    {{ form.servicio.descripcion }}
                  </div>
                  <div class="text-[11px] font-extrabold font-mono text-[#161E70] mt-1">
                    {{ form.servicio.unidad }} · {{ formulaServicioTexto }}
                  </div>
                </div>
                <span class="text-sm font-extrabold text-[#0B1C30] tabular-nums shrink-0">
                  {{ formatCLP(subtotalServicio) }}
                </span>
              </div>

              <!-- Línea 2: Traslado si aplica -->
              <div
                v-if="form.servicio.incluye_traslado"
                class="py-2.5 flex items-start justify-between gap-3"
              >
                <div class="min-w-0">
                  <div class="text-xs font-extrabold text-[#0B1C30]">
                    {{ form.servicio.unidad_traslado }}
                  </div>
                  <div class="text-[11px] font-semibold text-[#464651] mt-0.5">
                    Movilización y Desmovilización a Faena · Cobro Único (1 × {{ formatCLP(form.servicio.valor_traslado) }})
                  </div>
                </div>
                <span class="text-sm font-extrabold text-[#0B1C30] tabular-nums shrink-0">
                  {{ formatCLP(subtotalTraslado) }}
                </span>
              </div>
            </div>

            <!-- Totales Neto / IVA / Bruto -->
            <div class="rounded-2xl bg-[#F4F6FA] border border-[#CBD5E1] p-3.5 flex flex-col gap-1.5">
              <div class="flex items-center justify-between text-xs font-extrabold text-[#0B1C30]">
                <span>TOTAL NETO</span>
                <span class="text-sm tabular-nums">{{ formatCLP(totalNeto) }}</span>
              </div>
              <div class="flex items-center justify-between text-xs font-bold text-[#464651]">
                <span>IVA (19%)</span>
                <span class="tabular-nums">{{ formatCLP(totalIva) }}</span>
              </div>
              <div class="flex items-center justify-between text-base font-extrabold text-[#161E70] pt-1.5 mt-1 border-t border-[#CBD5E1]">
                <span>TOTAL BRUTO</span>
                <span class="tabular-nums">{{ formatCLP(totalGeneral) }}</span>
              </div>
            </div>

            <!-- Observaciones visibles en el PDF -->
            <div class="flex flex-col gap-1">
              <label for="cot-obs-pdf" class="text-xs font-extrabold text-[#0B1C30]">
                Observaciones visibles en la Cotización PDF <span class="text-[#464651] font-semibold">(opcional)</span>
              </label>
              <textarea
                id="cot-obs-pdf"
                v-model="form.servicio.observaciones_cotizacion"
                rows="3"
                placeholder="Ej: Sujeto a visita técnica de accesos y compactación de terreno..."
                class="w-full bg-white border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl p-3 text-xs font-bold text-[#0B1C30] outline-none"
              />
            </div>
          </div>

          <!-- Error de emisión backend si ocurre -->
          <div
            v-if="errorEmision"
            role="alert"
            class="rounded-2xl bg-[#FEE2E2] border border-[#FCA5A5] p-3.5 text-xs font-extrabold text-[#991B1B]"
          >
            {{ errorEmision }}
          </div>

          <!-- Botonera final de emisión -->
          <div class="flex items-center">
            <button
              type="button"
              :disabled="emitiendo"
              class="w-full min-h-[54px] px-4 rounded-2xl bg-[#E8681A] text-white text-sm font-extrabold flex items-center justify-center gap-2 shadow-sm disabled:opacity-50 active:scale-[0.99]"
              @click="emitirCotizacionOficial"
            >
              <span
                v-if="emitiendo"
                class="w-4 h-4 rounded-full border-2 border-white border-t-transparent animate-spin"
                aria-hidden="true"
              />
              <span>{{ emitiendo ? 'Compilando PDF...' : 'Emitir Cotización Oficial' }}</span>
            </button>
          </div>
        </section>
      </template>
    </main>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import api from '@/services/api'
import { useNetworkStatus } from '@/composables/useNetworkStatus'
import { useSyncV2Store } from '@/store/syncV2'
import { buildDraftKey, getCatalogoV2, saveCatalogoV2 } from '@/offline/dbOfflineV2'
import { formatYmdLocal, getUserIdFromStorage } from '@/services/pwaV2Service'

const router = useRouter()
const syncV2 = useSyncV2Store()
const { isOnline } = useNetworkStatus()

const DRAFT_KEY_COTIZADOR = buildDraftKey(0, 'cotizador_express', 'borrador')

const EMPRESAS_HOLDING_DEFAULT = [
  { id_empresa: 9, nombre: 'Grúas San Pablo', rut: '52.004.162-1', corto: 'GSP' },
  { id_empresa: 7, nombre: 'Bestmaq', rut: '76.209.534-3', corto: 'Bestmaq' },
  { id_empresa: 8, nombre: 'Logística del Sur', rut: '76.218.576-8', corto: 'Logisur' },
  { id_empresa: 11, nombre: 'Royal Rental', rut: '78.254.535-3', corto: 'Royal' }
]

const UNIDADES_CANONICAS_DEFAULT = [
  { unidad: 'Horas Diarias Minimas', label: 'Horas Diarias Mínimas (Días × Hrs/Día × $/hr)' },
  { unidad: 'Valor Fijo Diario', label: 'Valor Fijo Diario (Días × $/día)' },
  { unidad: 'Valor Fijo', label: 'Valor Fijo · Suma Alzada (1 × Monto Único)' },
  { unidad: 'Valor Fijo Mensual', label: 'Valor Fijo Mensual (Meses × $/mes)' },
  { unidad: 'Horas Mes Minimas', label: 'Horas Mes Mínimas (Meses × Bolsa Hrs × $/hr)' }
]

const LINEAS_NEGOCIO_FALLBACK = [
  {
    codigo: 'IZAJE',
    nombre: 'Grúas & Plumas',
    tipo_servicio: 'GRUAS TELESCOPICAS',
    opciones: [
      { id_categoria: 1, id_subcategoria: 101, subcategoria: 'GRUA 40 TON', tipo_servicio: 'GRUAS TELESCOPICAS', tarifa_hora_sugerida: 105000, tarifa_dia_sugerida: 950000, tarifa_mes_sugerida: 19000000, piso_horas_sugerido: 9, traslado_sugerido: 450000 },
      { id_categoria: 1, id_subcategoria: 102, subcategoria: 'GRUA 50 TON', tipo_servicio: 'GRUAS TELESCOPICAS', tarifa_hora_sugerida: 135000, tarifa_dia_sugerida: 1200000, tarifa_mes_sugerida: 24000000, piso_horas_sugerido: 9, traslado_sugerido: 450000 },
      { id_categoria: 1, id_subcategoria: 103, subcategoria: 'GRUA 70 TON', tipo_servicio: 'GRUAS TELESCOPICAS', tarifa_hora_sugerida: 185000, tarifa_dia_sugerida: 1650000, tarifa_mes_sugerida: 32000000, piso_horas_sugerido: 9, traslado_sugerido: 550000 },
      { id_categoria: 1, id_subcategoria: 104, subcategoria: 'GRUA 100 TON', tipo_servicio: 'GRUAS TELESCOPICAS', tarifa_hora_sugerida: 265000, tarifa_dia_sugerida: 2400000, tarifa_mes_sugerida: 45000000, piso_horas_sugerido: 9, traslado_sugerido: 750000 },
      { id_categoria: 1, id_subcategoria: 105, subcategoria: 'GRUA 150 TON', tipo_servicio: 'GRUAS TELESCOPICAS', tarifa_hora_sugerida: 380000, tarifa_dia_sugerida: 3400000, tarifa_mes_sugerida: 64000000, piso_horas_sugerido: 9, traslado_sugerido: 950000 },
      { id_categoria: 1, id_subcategoria: 106, subcategoria: 'GRUA 220 TON', tipo_servicio: 'GRUAS TELESCOPICAS', tarifa_hora_sugerida: 535000, tarifa_dia_sugerida: 4800000, tarifa_mes_sugerida: 88000000, piso_horas_sugerido: 9, traslado_sugerido: 1400000 },
      { id_categoria: 1, id_subcategoria: 107, subcategoria: 'GRUA 300 TON', tipo_servicio: 'GRUAS TELESCOPICAS', tarifa_hora_sugerida: 690000, tarifa_dia_sugerida: 6200000, tarifa_mes_sugerida: 115000000, piso_horas_sugerido: 9, traslado_sugerido: 1900000 },
      { id_categoria: 1, id_subcategoria: 108, subcategoria: 'GRUA 400 TON', tipo_servicio: 'GRUAS TELESCOPICAS', tarifa_hora_sugerida: 850000, tarifa_dia_sugerida: 7650000, tarifa_mes_sugerida: 140000000, piso_horas_sugerido: 9, traslado_sugerido: 2500000 },
      { id_categoria: 2, id_subcategoria: 201, subcategoria: 'CAMION PLUMA', tipo_servicio: 'CAMIONES', tarifa_hora_sugerida: 60000, tarifa_dia_sugerida: 540000, tarifa_mes_sugerida: 10500000, piso_horas_sugerido: 9, traslado_sugerido: 250000 },
      { id_categoria: 3, id_subcategoria: 301, subcategoria: 'GRUA HORQUILLA', tipo_servicio: 'MAQUINARIA', tarifa_hora_sugerida: 28000, tarifa_dia_sugerida: 220000, tarifa_mes_sugerida: 3200000, piso_horas_sugerido: 9, traslado_sugerido: 180000 },
      { id_categoria: 3, id_subcategoria: 302, subcategoria: 'MANIPULADOR TELESCOPICO', tipo_servicio: 'MAQUINARIA', tarifa_hora_sugerida: 38000, tarifa_dia_sugerida: 310000, tarifa_mes_sugerida: 4800000, piso_horas_sugerido: 9, traslado_sugerido: 220000 }
    ]
  },
  {
    codigo: 'RENTAL',
    nombre: 'Plataformas s/Op.',
    tipo_servicio: 'ALZA HOMBRES',
    opciones: [
      { id_categoria: 4, id_subcategoria: 401, subcategoria: 'PLATAFORMA ARTICULADA DIESEL', tipo_servicio: 'ALZA HOMBRES', tarifa_hora_sugerida: 18000, tarifa_dia_sugerida: 95000, tarifa_mes_sugerida: 1850000, piso_horas_sugerido: 8, traslado_sugerido: 150000 },
      { id_categoria: 4, id_subcategoria: 402, subcategoria: 'PLATAFORMA TELESCOPICA DIESEL', tipo_servicio: 'ALZA HOMBRES', tarifa_hora_sugerida: 22000, tarifa_dia_sugerida: 125000, tarifa_mes_sugerida: 2400000, piso_horas_sugerido: 8, traslado_sugerido: 180000 },
      { id_categoria: 4, id_subcategoria: 403, subcategoria: 'PLATAFORMA TIJERA ELECTRICA', tipo_servicio: 'ALZA HOMBRES', tarifa_hora_sugerida: 12000, tarifa_dia_sugerida: 65000, tarifa_mes_sugerida: 1150000, piso_horas_sugerido: 8, traslado_sugerido: 120000 },
      { id_categoria: 4, id_subcategoria: 404, subcategoria: 'PLATAFORMA TIJERA DIESEL', tipo_servicio: 'ALZA HOMBRES', tarifa_hora_sugerida: 15000, tarifa_dia_sugerida: 85000, tarifa_mes_sugerida: 1550000, piso_horas_sugerido: 8, traslado_sugerido: 140000 }
    ]
  },
  {
    codigo: 'TRANSPORTE',
    nombre: 'Camiones & Fletes',
    tipo_servicio: 'CAMIONES',
    opciones: [
      { id_categoria: 5, id_subcategoria: 501, subcategoria: 'TRACTOCAMION', tipo_servicio: 'CAMIONES', tarifa_hora_sugerida: 55000, tarifa_dia_sugerida: 480000, tarifa_mes_sugerida: 9200000, piso_horas_sugerido: 9, traslado_sugerido: 250000 },
      { id_categoria: 5, id_subcategoria: 502, subcategoria: 'TRACTOCAMION CAMA BAJA', tipo_servicio: 'CAMIONES', tarifa_hora_sugerida: 72000, tarifa_dia_sugerida: 650000, tarifa_mes_sugerida: 12500000, piso_horas_sugerido: 9, traslado_sugerido: 320000 },
      { id_categoria: 5, id_subcategoria: 503, subcategoria: 'CAMION PLATAFORMA', tipo_servicio: 'CAMIONES', tarifa_hora_sugerida: 45000, tarifa_dia_sugerida: 390000, tarifa_mes_sugerida: 7500000, piso_horas_sugerido: 9, traslado_sugerido: 200000 },
      { id_categoria: 5, id_subcategoria: 504, subcategoria: 'CAMIONETA', tipo_servicio: 'CAMIONES', tarifa_hora_sugerida: 18000, tarifa_dia_sugerida: 110000, tarifa_mes_sugerida: 1950000, piso_horas_sugerido: 9, traslado_sugerido: 90000 }
    ]
  },
  {
    codigo: 'PROFESIONAL',
    nombre: 'Rigger / Ingeniería',
    tipo_servicio: 'PERSONAL',
    opciones: [
      { id_categoria: 6, id_subcategoria: 601, subcategoria: 'RIGGER', tipo_servicio: 'PERSONAL', tarifa_hora_sugerida: 22000, tarifa_dia_sugerida: 180000, tarifa_mes_sugerida: 3400000, piso_horas_sugerido: 9, traslado_sugerido: 80000 },
      { id_categoria: 6, id_subcategoria: 602, subcategoria: 'PREVENCIONISTA', tipo_servicio: 'PERSONAL', tarifa_hora_sugerida: 26000, tarifa_dia_sugerida: 220000, tarifa_mes_sugerida: 4100000, piso_horas_sugerido: 9, traslado_sugerido: 80000 },
      { id_categoria: 6, id_subcategoria: 603, subcategoria: 'SUPERVISOR / PLAN DE IZAJE', tipo_servicio: 'PERSONAL', tarifa_hora_sugerida: 35000, tarifa_dia_sugerida: 290000, tarifa_mes_sugerida: 5200000, piso_horas_sugerido: 9, traslado_sugerido: 90000 }
    ]
  }
]

const lineasNegocioUI = [
  { codigo: 'IZAJE', subtitulo: 'Grúas & Plumas', icon: 'mdi-boom-gate-up-outline' },
  { codigo: 'RENTAL', subtitulo: 'Plataformas s/Op.', icon: 'mdi-elevator-passenger-outline' },
  { codigo: 'TRANSPORTE', subtitulo: 'Camiones & Fletes', icon: 'mdi-truck-fast-outline' },
  { codigo: 'PROFESIONAL', subtitulo: 'Rigger / Ingeniería', icon: 'mdi-account-hard-hat-outline' }
]

const viaticosRows = [
  { key: 'traslado', label: 'Traslado Personal' },
  { key: 'alimentacion', label: 'Alimentación' },
  { key: 'alojamiento', label: 'Alojamiento' }
]

const pasoActual = ref(1)
const modoCliente = ref('existente')
const busquedaEmpresa = ref('')
const cargandoEmpresas = ref(false)
const resultadosEmpresas = ref([])
const contactosEmpresa = ref([])
let searchTimer = null

const empresasHolding = ref([...EMPRESAS_HOLDING_DEFAULT])
const unidadesCanonicas = ref([...UNIDADES_CANONICAS_DEFAULT])
const catalogoLineas = ref([...LINEAS_NEGOCIO_FALLBACK])

const avisoAjusteTarifa = ref('')
const errorValidacion = ref('')
const errorEmision = ref('')
const feedbackSuccess = ref('')
const emitiendo = ref(false)
const cotizacionExitosa = ref(false)
const resultadoCotizacion = ref({})

const form = reactive({
  id_empresa_emisora: 9,
  cliente: {
    id_empresa: null,
    nombre: '',
    rut: '',
    contacto_nombre: '',
    telefono: '+569',
    email: '',
    obra_nombre: '',
    obra_comuna: ''
  },
  servicio: {
    linea_negocio: 'IZAJE',
    id_categoria: 1,
    id_subcategoria: 103,
    tipo_servicio: 'GRUAS TELESCOPICAS',
    subcategoria: 'GRUA 70 TON',
    descripcion: 'Servicio de GRUA 70 TON con Operador Certificado',
    unidad: 'Horas Diarias Minimas',
    cantidad_dias: 1,
    cantidad_meses: 1,
    piso_minimo_horas: 9,
    bolsa_horas_mes: 180,
    valor_unitario: 185000,
    incluye_traslado: true,
    unidad_traslado: 'Traslado Ida/Vuelta',
    valor_traslado: 450000,
    fecha_estimada_inicio: formatYmdLocal(),
    observaciones_cotizacion: ''
  },
  condiciones: {
    moneda: 'CLP',
    validez_dias: 5,
    condicion_servicio: 'programado',
    cliente_pone_combustible: false,
    viaticos_v2: {
      traslado: 'CLIENTE',
      alimentacion: 'CLIENTE',
      alojamiento: 'CLIENTE'
    }
  }
})

const empresaEmisoraActiva = computed(() => {
  return (
    empresasHolding.value.find((e) => Number(e.id_empresa) === Number(form.id_empresa_emisora)) ||
    EMPRESAS_HOLDING_DEFAULT[0]
  )
})

const etiquetaArrendadorCorto = computed(() => {
  const map = { 9: 'GSP', 7: 'Bestmaq', 8: 'Logisur', 11: 'Royal' }
  return map[Number(form.id_empresa_emisora)] || 'GSP'
})

const telefonoOchoDigitos = computed(() => {
  const digits = String(form.cliente.telefono || '').replace(/\D/g, '')
  if (digits.startsWith('569')) return digits.slice(3)
  if (digits.startsWith('56')) return digits.slice(2)
  if (digits.startsWith('9') && digits.length === 9) return digits.slice(1)
  return digits
})

function onTelefonoInput (rawVal) {
  const digits = String(rawVal || '').replace(/\D/g, '').slice(0, 8)
  form.cliente.telefono = digits ? `+569${digits}` : '+569'
}

const opcionesLineaActiva = computed(() => {
  const ln = catalogoLineas.value.find(
    (l) => String(l.linea_negocio || l.codigo || l.id || '').toUpperCase() === form.servicio.linea_negocio
  )
  const rawOpciones = Array.isArray(ln?.items) && ln.items.length
    ? ln.items
    : (Array.isArray(ln?.opciones) && ln.opciones.length
        ? ln.opciones
        : (Array.isArray(ln?.subcategorias) ? ln.subcategorias : []))

  return rawOpciones.map((op, idx) => {
    const subcat = op.subcategoria || op.nombre_subcategoria || op.label || `Opción ${idx + 1}`
    const idSub = op.id_subcategoria ?? null
    const idCat = op.id_categoria ?? ln?.id_categoria ?? null
    const key = idSub ? `sub_${idSub}` : `lbl_${subcat}`
    return {
      key,
      id_categoria: idCat ? Number(idCat) : null,
      id_subcategoria: idSub ? Number(idSub) : null,
      subcategoria: subcat,
      tipo_servicio: op.tipo_servicio || ln?.tipo_servicio || resolverTipoServicioPorLinea(form.servicio.linea_negocio),
      equipos_activos: Number(op.equipos_activos || op.total_equipos || 0),
      tarifa_hora_sugerida: Number(op.tarifa_hora_sugerida || op.tarifa_hora || 0),
      tarifa_dia_sugerida: Number(op.tarifa_dia_sugerida || op.tarifa_sugerida || op.tarifa_dia || 0),
      tarifa_mes_sugerida: Number(op.tarifa_mes_sugerida || op.tarifa_mes || 0),
      piso_horas_sugerido: Number(op.piso_horas_sugerido || op.horas_min_sugeridas || op.horas_min || 9),
      traslado_sugerido: Number(op.traslado_sugerido || 450000)
    }
  })
})

const opcionActualObj = computed(() => {
  const list = opcionesLineaActiva.value
  return (
    list.find(
      (o) =>
        (form.servicio.id_subcategoria && o.id_subcategoria === Number(form.servicio.id_subcategoria)) ||
        o.subcategoria === form.servicio.subcategoria
    ) ||
    list[0] ||
    null
  )
})

const opcionSeleccionadaKey = computed(() => opcionActualObj.value?.key || '')

function resolverTipoServicioPorLinea (linea) {
  switch (linea) {
    case 'RENTAL':
      return 'ALZA HOMBRES'
    case 'TRANSPORTE':
      return 'CAMIONES'
    case 'PROFESIONAL':
      return 'PERSONAL'
    default:
      return 'GRUAS TELESCOPICAS'
  }
}

function construirDescripcionSugerida (linea, subcat) {
  if (linea === 'RENTAL') {
    return `Arriendo ${subcat} (Modalidad Rental sin Operador)`
  }
  if (linea === 'TRANSPORTE') {
    return `Servicio de Transporte en ${subcat} con Conductor`
  }
  if (linea === 'PROFESIONAL') {
    return `Servicio Profesional de ${subcat} en Faena`
  }
  return `Servicio de ${subcat} con Operador Certificado`
}

function resolverTarifaSugeridaParaUnidad (op, unidad) {
  if (!op) return Number(form.servicio.valor_unitario || 0)
  const piso = Math.max(1, Number(op.piso_horas_sugerido || 9))
  const tHora = op.tarifa_hora_sugerida > 0
    ? op.tarifa_hora_sugerida
    : (op.tarifa_dia_sugerida > 0 ? Math.round(op.tarifa_dia_sugerida / piso) : 120000)
  const tDia = op.tarifa_dia_sugerida > 0
    ? op.tarifa_dia_sugerida
    : tHora * piso
  const tMes = op.tarifa_mes_sugerida > 0
    ? op.tarifa_mes_sugerida
    : tDia * 20

  switch (unidad) {
    case 'Horas Diarias Minimas':
    case 'Horas Mes Minimas':
      return tHora
    case 'Valor Fijo Diario':
    case 'Valor Fijo':
      return tDia
    case 'Valor Fijo Mensual':
      return tMes
    default:
      return tDia
  }
}

function seleccionarLineaNegocio (codigo) {
  form.servicio.linea_negocio = codigo
  avisoAjusteTarifa.value = ''
  if (codigo === 'RENTAL' && form.servicio.unidad === 'Horas Diarias Minimas') {
    form.servicio.unidad = 'Valor Fijo Diario'
  }
  const primera = opcionesLineaActiva.value[0]
  if (primera) {
    aplicarOpcionSubcategoria(primera)
  }
}

function onSubcategoriaChange (selectedKey) {
  const found = opcionesLineaActiva.value.find((o) => o.key === selectedKey)
  if (found) {
    aplicarOpcionSubcategoria(found)
  }
}

function aplicarOpcionSubcategoria (op) {
  form.servicio.id_categoria = op.id_categoria
  form.servicio.id_subcategoria = op.id_subcategoria
  form.servicio.subcategoria = op.subcategoria
  form.servicio.tipo_servicio = op.tipo_servicio
  form.servicio.piso_minimo_horas = op.piso_horas_sugerido || 9
  form.servicio.descripcion = construirDescripcionSugerida(form.servicio.linea_negocio, op.subcategoria)
  form.servicio.valor_unitario = resolverTarifaSugeridaParaUnidad(op, form.servicio.unidad)
  if (op.traslado_sugerido > 0) {
    form.servicio.valor_traslado = op.traslado_sugerido
  }
}

function cambiarModalidadCobro (nuevaUnidad) {
  const anteriorUnidad = form.servicio.unidad
  if (anteriorUnidad === nuevaUnidad) return
  form.servicio.unidad = nuevaUnidad

  const sugerida = resolverTarifaSugeridaParaUnidad(opcionActualObj.value, nuevaUnidad)
  if (sugerida > 0) {
    form.servicio.valor_unitario = sugerida
    avisoAjusteTarifa.value = `Tarifa ajustada a referencia de "${nuevaUnidad}" (${formatCLP(sugerida)}). Puedes editarla libremente.`
  }
}

// =========================================================================
// MOTOR DE CÁLCULO REACTIVO 100% SIMÉTRICO A motorValorizacionService.js
// =========================================================================
const diasSeguros = computed(() => Math.max(1, Number(form.servicio.cantidad_dias) || 1))
const mesesSeguros = computed(() => Math.max(1, Number(form.servicio.cantidad_meses) || 1))
const horasMinSeguras = computed(() => Math.max(1, Number(form.servicio.piso_minimo_horas) || 9))
const bolsaHorasSegura = computed(() => Math.max(1, Number(form.servicio.bolsa_horas_mes) || 180))
const tarifaUnitariaSegura = computed(() => Math.max(0, Number(form.servicio.valor_unitario) || 0))

const subtotalServicio = computed(() => {
  const u = form.servicio.unidad
  const tarifa = tarifaUnitariaSegura.value
  if (u === 'Horas Diarias Minimas') {
    return diasSeguros.value * horasMinSeguras.value * tarifa
  }
  if (u === 'Valor Fijo Diario') {
    return diasSeguros.value * tarifa
  }
  if (u === 'Valor Fijo') {
    return tarifa
  }
  if (u === 'Valor Fijo Mensual') {
    return mesesSeguros.value * tarifa
  }
  if (u === 'Horas Mes Minimas') {
    return mesesSeguros.value * bolsaHorasSegura.value * tarifa
  }
  return diasSeguros.value * tarifa
})

const formulaServicioTexto = computed(() => {
  const u = form.servicio.unidad
  const tarifaTxt = formatCLP(tarifaUnitariaSegura.value)
  if (u === 'Horas Diarias Minimas') {
    return `${diasSeguros.value} d × ${horasMinSeguras.value} hrs × ${tarifaTxt}/hr`
  }
  if (u === 'Valor Fijo Diario') {
    return `${diasSeguros.value} d × ${tarifaTxt}/día`
  }
  if (u === 'Valor Fijo') {
    return `1 servicio (Suma Alzada) × ${tarifaTxt}`
  }
  if (u === 'Valor Fijo Mensual') {
    return `${mesesSeguros.value} mes(es) × ${tarifaTxt}/mes`
  }
  if (u === 'Horas Mes Minimas') {
    return `${mesesSeguros.value} mes(es) × ${bolsaHorasSegura.value} hrs × ${tarifaTxt}/hr`
  }
  return `${diasSeguros.value} × ${tarifaTxt}`
})

const subtotalTraslado = computed(() => {
  return form.servicio.incluye_traslado
    ? Math.max(0, Number(form.servicio.valor_traslado) || 0)
    : 0
})

const totalNeto = computed(() => subtotalServicio.value + subtotalTraslado.value)
const totalIva = computed(() => Math.round(totalNeto.value * 0.19))
const totalGeneral = computed(() => totalNeto.value + totalIva.value)

function formatCLP (val) {
  return new Intl.NumberFormat('es-CL', {
    style: 'currency',
    currency: 'CLP',
    minimumFractionDigits: 0
  }).format(Number(val || 0))
}

// Validaciones por paso
const paso1Valido = computed(() => {
  const c = form.cliente
  const digits = String(c.telefono || '').replace(/\D/g, '')
  return (
    String(c.nombre || '').trim().length >= 2 &&
    String(c.contacto_nombre || '').trim().length >= 2 &&
    digits.length >= 11 &&
    String(c.obra_nombre || '').trim().length >= 2
  )
})

const paso2Valido = computed(() => {
  return (
    Boolean(form.servicio.subcategoria) &&
    Boolean(form.servicio.unidad) &&
    tarifaUnitariaSegura.value > 0
  )
})

function irAPaso (target) {
  errorValidacion.value = ''
  if (target === 2 && !paso1Valido.value) return
  if (target === 3 && (!paso1Valido.value || !paso2Valido.value)) return
  pasoActual.value = target
}

function avanzarDesdePaso1 () {
  errorValidacion.value = ''
  if (!String(form.cliente.nombre || '').trim()) {
    errorValidacion.value = 'Ingresa la Razón Social o Nombre del Cliente Mandante.'
    return
  }
  if (!String(form.cliente.contacto_nombre || '').trim()) {
    errorValidacion.value = 'Ingresa el Nombre del Contacto destinatario.'
    return
  }
  const digits = String(form.cliente.telefono || '').replace(/\D/g, '')
  if (digits.length < 11) {
    errorValidacion.value = 'Ingresa los 8 dígitos del teléfono WhatsApp móvil (+569XXXXXXXX).'
    return
  }
  if (!String(form.cliente.obra_nombre || '').trim()) {
    errorValidacion.value = 'Ingresa el Nombre de la Obra o Faena.'
    return
  }
  pasoActual.value = 2
}

function avanzarDesdePaso2 () {
  errorValidacion.value = ''
  if (!form.servicio.subcategoria) {
    errorValidacion.value = 'Selecciona una Subcategoría o Equipo.'
    return
  }
  if (tarifaUnitariaSegura.value <= 0) {
    errorValidacion.value = 'Ingresa un valor unitario mayor a $0.'
    return
  }
  pasoActual.value = 3
}

function onBackHeader () {
  errorValidacion.value = ''
  if (pasoActual.value > 1 && !cotizacionExitosa.value) {
    pasoActual.value--
    return
  }
  router.push('/v2/servicios')
}

// =========================================================================
// CARGA DE CATÁLOGO Y BÚSQUEDA DE CLIENTES (/empresas)
// =========================================================================
function aplicarCatalogoData (data) {
  if (!data || typeof data !== 'object') return
  if (Array.isArray(data.empresas_holding) && data.empresas_holding.length > 0) {
    empresasHolding.value = data.empresas_holding.map((e) => ({
      id_empresa: Number(e.id_empresa),
      nombre: e.nombre_corto || e.nombre || e.name_empresa || e.razon_social || 'Empresa Holding',
      rut: e.rut || e.rut_empresa || '',
      corto: e.codigo || e.corto || e.nombre_corto || 'Holding'
    }))
  }
  if (Array.isArray(data.unidades_canonicas) && data.unidades_canonicas.length > 0) {
    unidadesCanonicas.value = data.unidades_canonicas.map((u) =>
      typeof u === 'string'
        ? { unidad: u, label: u }
        : { unidad: u.unidad || u.id, label: u.label || u.nombre || u.unidad }
    )
  }
  if (Array.isArray(data.lineas_negocio) && data.lineas_negocio.length > 0) {
    catalogoLineas.value = data.lineas_negocio
  }
}

async function cargarCatalogoExpress () {
  const cached = await getCatalogoV2('v2_cotizador_catalogo')
  if (cached) {
    aplicarCatalogoData(cached)
  }

  if (typeof navigator === 'undefined' || navigator.onLine) {
    try {
      const { data } = await api.get('/proyectos/express/catalogo', { timeout: 7000 })
      if (data?.success) {
        await saveCatalogoV2('v2_cotizador_catalogo', data)
        aplicarCatalogoData(data)
      }
    } catch {
      // Usa caché o fallback local completo sin bloquear al comercial
    }
  }
}

function onBuscarEmpresaInput () {
  if (searchTimer) clearTimeout(searchTimer)
  const term = String(busquedaEmpresa.value || '').trim()
  if (term.length < 2) {
    resultadosEmpresas.value = []
    return
  }

  searchTimer = setTimeout(async () => {
    cargandoEmpresas.value = true
    try {
      if (typeof navigator === 'undefined' || navigator.onLine) {
        const { data } = await api.get('/empresas', {
          params: { search: term },
          timeout: 6000
        })
        const rows = Array.isArray(data) ? data : (Array.isArray(data?.data) ? data.data : [])
        await saveCatalogoV2('v2_empresas_recientes', rows)
        resultadosEmpresas.value = filtrarEmpresasLocal(rows, term)
      } else {
        const cached = await getCatalogoV2('v2_empresas_recientes')
        resultadosEmpresas.value = filtrarEmpresasLocal(cached || [], term)
      }
    } catch {
      const cached = await getCatalogoV2('v2_empresas_recientes')
      resultadosEmpresas.value = filtrarEmpresasLocal(cached || [], term)
    } finally {
      cargandoEmpresas.value = false
    }
  }, 260)
}

function filtrarEmpresasLocal (rows, term) {
  const q = String(term || '').trim().toLowerCase()
  if (!Array.isArray(rows)) return []
  return rows
    .filter((emp) => {
      const txt = [emp.razon_social, emp.name_empresa, emp.rut_empresa]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
      return txt.includes(q)
    })
    .slice(0, 10)
}

function normalizarTelefonoChileno (raw) {
  const digits = String(raw || '').replace(/\D/g, '')
  if (!digits) return '+569'
  if (digits.startsWith('569') && digits.length >= 11) return `+${digits.slice(0, 11)}`
  if (digits.startsWith('9') && digits.length === 9) return `+56${digits}`
  if (digits.length === 8) return `+569${digits}`
  return `+569${digits.slice(-8)}`
}

async function seleccionarClienteCartera (emp) {
  form.cliente.id_empresa = Number(emp.id_empresa)
  form.cliente.nombre = emp.razon_social || emp.name_empresa || ''
  form.cliente.rut = emp.rut_empresa || ''
  if (emp.fono_contacto) {
    form.cliente.telefono = normalizarTelefonoChileno(emp.fono_contacto)
  }
  if (emp.email_contacto || emp.correo) {
    form.cliente.email = emp.email_contacto || emp.correo
  }
  if (emp.json_field?.contacto_inicial) {
    form.cliente.contacto_nombre = emp.json_field.contacto_inicial
  }
  resultadosEmpresas.value = []
  busquedaEmpresa.value = ''

  // Cargar contactos asociados si existen en la respuesta o endpoint de contactos
  const embedded = Array.isArray(emp.contactos) ? emp.contactos : []
  contactosEmpresa.value = embedded
  if (!embedded.length && (typeof navigator === 'undefined' || navigator.onLine)) {
    try {
      const { data } = await api.get(`/empresas/${emp.id_empresa}/contactos`, { timeout: 4000 })
      const list = Array.isArray(data) ? data : (Array.isArray(data?.data) ? data.data : [])
      contactosEmpresa.value = list
      if (list[0] && !form.cliente.contacto_nombre) {
        aplicarContacto(list[0])
      }
    } catch {
      // Endpoint opcional; ignorar si no existe o sin señal
    }
  }
}

function aplicarContacto (ct) {
  if (!ct) return
  form.cliente.contacto_nombre = ct.nombre || ct.nombre_contacto || form.cliente.contacto_nombre
  if (ct.fono || ct.telefono) {
    form.cliente.telefono = normalizarTelefonoChileno(ct.fono || ct.telefono)
  }
  if (ct.email || ct.correo) {
    form.cliente.email = ct.email || ct.correo
  }
}

function limpiarClienteSeleccionado () {
  form.cliente.id_empresa = null
  contactosEmpresa.value = []
  busquedaEmpresa.value = ''
}

function activarProspectoRapido () {
  modoCliente.value = 'prospecto'
  form.cliente.id_empresa = null
  contactosEmpresa.value = []
  resultadosEmpresas.value = []
}

// =========================================================================
// AUTO-RESPALDO SILENCIOSO Y EMISIÓN OFICIAL
// =========================================================================
let autoSaveTimerCot = null
let hydratedCot = false

async function guardarBorradorLocal () {
  try {
    await syncV2.saveSilentRecovery({
      draft_key: DRAFT_KEY_COTIZADOR,
      id_proyecto: 0,
      ot_code: 'COTIZADOR EXPRESS',
      action_key: 'cotizador_express',
      target_date: 'borrador',
      label: `Cotización · ${form.cliente.nombre || 'Nuevo cliente'}`,
      route_path: '/v2/cotizador',
      payload: {
        pasoActual: pasoActual.value,
        modoCliente: modoCliente.value,
        form: JSON.parse(JSON.stringify(form))
      },
      blobs: {}
    })
  } catch (err) {
    console.warn('[CotizadorExpressV2] Error en auto-respaldo:', err)
  }
}

watch([pasoActual, modoCliente, form], () => {
  if (!hydratedCot || cotizacionExitosa.value) return
  if (autoSaveTimerCot) clearTimeout(autoSaveTimerCot)
  autoSaveTimerCot = setTimeout(() => {
    guardarBorradorLocal()
  }, 650)
}, { deep: true })

async function restaurarBorradorSiExiste () {
  try {
    const draft = await syncV2.loadDraft(DRAFT_KEY_COTIZADOR)
    if (draft?.payload?.form) {
      const saved = draft.payload.form
      form.id_empresa_emisora = Number(saved.id_empresa_emisora || 9)
      Object.assign(form.cliente, saved.cliente || {})
      Object.assign(form.servicio, saved.servicio || {})
      if (saved.condiciones) {
        Object.assign(form.condiciones, saved.condiciones)
        if (saved.condiciones.viaticos_v2) {
          Object.assign(form.condiciones.viaticos_v2, saved.condiciones.viaticos_v2)
        }
      }
      if (draft.payload.modoCliente) {
        modoCliente.value = draft.payload.modoCliente
      }
      if (draft.payload.pasoActual) {
        pasoActual.value = Number(draft.payload.pasoActual) || 1
      }
    }
  } catch {
    // Sin respaldo previo
  }
}

function construirPayloadCanonica () {
  const u = form.servicio.unidad
  let cantidad = diasSeguros.value
  let cantidadDias = diasSeguros.value
  let cantidadHoras = null
  let cantidadMeses = null
  let pisoMinimoHoras = 0

  if (u === 'Horas Diarias Minimas') {
    cantidad = diasSeguros.value
    cantidadDias = diasSeguros.value
    cantidadHoras = horasMinSeguras.value
    pisoMinimoHoras = horasMinSeguras.value
  } else if (u === 'Valor Fijo Diario') {
    cantidad = diasSeguros.value
    cantidadDias = diasSeguros.value
    cantidadHoras = null
    pisoMinimoHoras = 0
  } else if (u === 'Valor Fijo') {
    cantidad = 1
    cantidadDias = null
    cantidadHoras = null
    pisoMinimoHoras = 0
  } else if (u === 'Valor Fijo Mensual') {
    cantidad = mesesSeguros.value
    cantidadDias = null
    cantidadMeses = mesesSeguros.value
    pisoMinimoHoras = 0
  } else if (u === 'Horas Mes Minimas') {
    cantidad = mesesSeguros.value
    cantidadDias = null
    cantidadMeses = mesesSeguros.value
    cantidadHoras = bolsaHorasSegura.value
    pisoMinimoHoras = bolsaHorasSegura.value
  }

  return {
    id_user: getUserIdFromStorage(),
    id_empresa_emisora: Number(form.id_empresa_emisora || 9),
    cliente: {
      id_empresa: form.cliente.id_empresa ? Number(form.cliente.id_empresa) : null,
      nombre: String(form.cliente.nombre || '').trim(),
      rut: String(form.cliente.rut || '').trim(),
      contacto_nombre: String(form.cliente.contacto_nombre || '').trim(),
      telefono: String(form.cliente.telefono || '').trim(),
      email: String(form.cliente.email || '').trim(),
      obra_nombre: String(form.cliente.obra_nombre || '').trim(),
      obra_comuna: String(form.cliente.obra_comuna || '').trim()
    },
    servicio: {
      linea_negocio: form.servicio.linea_negocio,
      id_categoria: form.servicio.id_categoria,
      id_subcategoria: form.servicio.id_subcategoria,
      tipo_servicio: form.servicio.tipo_servicio,
      tipo_equipo: form.servicio.tipo_servicio,
      subcategoria: form.servicio.subcategoria,
      capacidad_label: form.servicio.subcategoria,
      descripcion: String(form.servicio.descripcion || '').trim(),
      unidad: u,
      cantidad,
      cantidad_dias: cantidadDias,
      cantidad_horas: cantidadHoras,
      cantidad_meses: cantidadMeses,
      piso_minimo_horas: pisoMinimoHoras,
      horas_minimas_dia: pisoMinimoHoras,
      dias_servicio: cantidadDias || 1,
      valor_unitario: tarifaUnitariaSegura.value,
      tarifa_dia: tarifaUnitariaSegura.value,
      incluye_traslado: Boolean(form.servicio.incluye_traslado),
      unidad_traslado: form.servicio.unidad_traslado || 'Traslado Ida/Vuelta',
      valor_traslado: subtotalTraslado.value,
      fecha_estimada_inicio: form.servicio.fecha_estimada_inicio || formatYmdLocal(),
      observaciones_cotizacion: String(form.servicio.observaciones_cotizacion || '').trim()
    },
    condiciones: {
      moneda: 'CLP',
      validez_dias: 5,
      condicion_servicio: form.condiciones.condicion_servicio,
      cliente_pone_combustible: Boolean(form.condiciones.cliente_pone_combustible),
      formato_viaticos: 'V2_3_INDICADORES',
      viaticos_v2: {
        traslado: form.condiciones.viaticos_v2.traslado,
        alimentacion: form.condiciones.viaticos_v2.alimentacion,
        alojamiento: form.condiciones.viaticos_v2.alojamiento
      }
    }
  }
}

async function emitirCotizacionOficial () {
  errorEmision.value = ''
  feedbackSuccess.value = ''

  if (!isOnline.value) {
    await guardarBorradorLocal()
    errorEmision.value = 'Sin conexión con el servidor. Guardamos tu borrador local para emitir el PDF oficial en cuanto vuelva la señal.'
    return
  }

  emitiendo.value = true
  try {
    const payload = construirPayloadCanonica()
    const { data } = await api.post('/proyectos/express/cotizar', payload, { timeout: 25000 })
    if (data?.success) {
      resultadoCotizacion.value = data
      cotizacionExitosa.value = true
      await syncV2.removeDraft(DRAFT_KEY_COTIZADOR)
    } else {
      errorEmision.value = data?.error || 'No fue posible emitir la cotización.'
    }
  } catch (err) {
    errorEmision.value =
      err?.response?.data?.error ||
      err?.message ||
      'Error de comunicación con el servidor al emitir la cotización.'
  } finally {
    emitiendo.value = false
  }
}

/**
 * Resuelve URL limpia del PDF oficial sin duplicar '/api' ni romper prefijos '/lg-gsp-dev' / '/lg-gsp-prod'.
 */
const resolvedPdfUrl = computed(() => {
  const res = resultadoCotizacion.value || {}
  const rawFull = String(res.pdf_full_url || '').trim()
  const rawRel = String(res.pdf_url || res.cotizacion?.url || '').trim()

  const sanitizeDuplicateApi = (u) => u.replace(/\/api\/api(\/|$)/g, '/api$1')

  if (rawFull && /^https?:\/\//i.test(rawFull)) {
    return sanitizeDuplicateApi(rawFull)
  }

  const candidate = rawFull || rawRel
  if (!candidate) return ''
  if (/^https?:\/\//i.test(candidate)) {
    return sanitizeDuplicateApi(candidate)
  }

  const apiBase = String(api.defaults.baseURL || 'https://servidor.leanglobal.cl/lg-gsp-dev/api').replace(/\/+$/, '')
  const envRoot = apiBase.replace(/\/api$/i, '')
  const originMatch = envRoot.match(/^https?:\/\/[^/]+/i)
  const origin = originMatch ? originMatch[0] : 'https://servidor.leanglobal.cl'

  if (candidate.startsWith('/lg-gsp-')) {
    return sanitizeDuplicateApi(`${origin}${candidate}`)
  }
  if (candidate.startsWith('/api/')) {
    return sanitizeDuplicateApi(`${envRoot}${candidate}`)
  }
  const slashPath = candidate.startsWith('/') ? candidate : `/${candidate}`
  return sanitizeDuplicateApi(`${envRoot}${slashPath}`)
})

function despacharWhatsApp () {
  const link = resultadoCotizacion.value?.whatsapp_share_link
  if (link) {
    window.open(link, '_blank', 'noopener,noreferrer')
  }
}

function verPdfOficial () {
  if (resolvedPdfUrl.value) {
    window.open(resolvedPdfUrl.value, '_blank', 'noopener,noreferrer')
  }
}

function reiniciarFormulario () {
  cotizacionExitosa.value = false
  resultadoCotizacion.value = {}
  errorEmision.value = ''
  errorValidacion.value = ''
  feedbackSuccess.value = ''
  pasoActual.value = 1
  form.cliente.id_empresa = null
  form.cliente.nombre = ''
  form.cliente.rut = ''
  form.cliente.contacto_nombre = ''
  form.cliente.telefono = '+569'
  form.cliente.email = ''
  form.cliente.obra_nombre = ''
  form.cliente.obra_comuna = ''
  form.servicio.observaciones_cotizacion = ''
}

onMounted(async () => {
  await cargarCatalogoExpress()
  const primera = opcionesLineaActiva.value.find((o) => o.subcategoria.includes('70')) || opcionesLineaActiva.value[0]
  if (primera) {
    aplicarOpcionSubcategoria(primera)
  }
  await restaurarBorradorSiExiste()
  hydratedCot = true
})
</script>
