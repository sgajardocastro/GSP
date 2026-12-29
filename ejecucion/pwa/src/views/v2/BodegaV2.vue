<template>
  <div class="min-h-screen bg-[#F4F6FA] text-[#0B1C30] pb-24">
    <main class="max-w-md mx-auto px-4 py-4 flex flex-col gap-4">
      <!-- Cabecera Bodega & Pañol WMS -->
      <section class="bg-white border border-[#CBD5E1] rounded-2xl p-4 shadow-sm flex flex-col gap-3">
        <div class="flex items-start justify-between gap-2">
          <div class="min-w-0">
            <div class="text-[11px] font-extrabold uppercase tracking-wider text-[#161E70]">
              Pañol &amp; Inventario WMS
            </div>
            <h1 class="text-[20px] font-extrabold tracking-tight text-[#0B1C30] leading-tight">
              Bodega en Terreno
            </h1>
          </div>

          <button
            type="button"
            class="min-h-[40px] px-3.5 rounded-xl bg-[#161E70] text-white text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0 active:scale-[0.98]"
            @click="abrirScanner"
          >
            <v-icon size="16" color="#FFFFFF">mdi-qrcode-scan</v-icon>
            <span>Escanear QR / Código</span>
          </button>
        </div>

        <!-- Selector compacto de Bodega activa -->
        <div class="flex flex-col gap-1">
          <label for="bodega-activa-select" class="text-[11px] font-extrabold uppercase tracking-wider text-[#464651]">
            Bodega Activa
          </label>
          <select
            id="bodega-activa-select"
            v-model="idBodegaActiva"
            class="w-full min-h-[42px] rounded-xl bg-[#F4F6FA] border border-[#CBD5E1] focus:border-[#161E70] px-3 text-xs font-bold text-[#0B1C30] outline-none"
            @change="alCambiarBodega"
          >
            <option v-if="bodegas.length === 0" :value="1">
              Cargando bodegas...
            </option>
            <option
              v-for="b in bodegas"
              :key="b.id_bodega || b.id"
              :value="b.id_bodega || b.id"
            >
              {{ b.nombre || b.codigo || `Bodega #${b.id_bodega || b.id}` }}
            </option>
          </select>
        </div>

        <!-- Barra de búsqueda / Pistola láser HID -->
        <div class="flex flex-col gap-1">
          <label for="bodega-hid-input" class="text-[11px] font-extrabold uppercase tracking-wider text-[#464651]">
            Búsqueda SKU / Código o Pistola HID
          </label>
          <div class="flex items-center gap-2">
            <input
              id="bodega-hid-input"
              v-model="terminoBusqueda"
              type="text"
              placeholder="Ej: FILT-00373, GSP:OT:12 o nombre..."
              class="flex-1 min-h-[42px] rounded-xl bg-[#F4F6FA] border border-[#CBD5E1] focus:border-[#161E70] px-3 text-xs font-bold text-[#0B1C30] outline-none"
              @keyup.enter="procesarBusquedaManual"
            >
            <button
              type="button"
              :disabled="buscando"
              class="min-h-[42px] px-3.5 rounded-xl bg-[#EEF1FA] border border-[#CBD5E1] text-xs font-extrabold text-[#161E70] shrink-0 active:scale-[0.98] disabled:opacity-60"
              @click="procesarBusquedaManual"
            >
              Buscar
            </button>
          </div>
        </div>
      </section>

      <!-- Pestañas Stitch Light (4 modos) -->
      <nav aria-label="Modos de bodega" class="grid grid-cols-4 gap-1.5">
        <button
          v-for="tab in tabs"
          :key="tab.id"
          type="button"
          class="min-h-[52px] px-1.5 py-2 rounded-2xl border flex flex-col items-center justify-center gap-1 transition active:scale-[0.98]"
          :class="modoActivo === tab.id
            ? 'bg-[#161E70] text-white border-[#161E70] shadow-sm'
            : 'bg-white text-[#464651] border-[#CBD5E1]'"
          @click="cambiarModo(tab.id)"
        >
          <v-icon size="18" :color="modoActivo === tab.id ? '#FFFFFF' : '#464651'">
            {{ tab.icon }}
          </v-icon>
          <span class="text-[10px] font-extrabold leading-tight text-center">
            {{ tab.label }}
          </span>
        </button>
      </nav>

      <!-- Banners Stitch Light de feedback real -->
      <div
        v-if="feedbackError"
        role="alert"
        class="rounded-2xl bg-[#FEE2E2] border border-[#FCA5A5] p-3.5 text-xs font-extrabold text-[#991B1B] flex items-start justify-between gap-2"
      >
        <div class="flex items-start gap-2 min-w-0">
          <v-icon size="18" color="#991B1B" class="shrink-0 mt-0.5">mdi-alert-circle-outline</v-icon>
          <span class="break-words">{{ feedbackError }}</span>
        </div>
        <button
          type="button"
          class="text-[#991B1B] shrink-0 p-0.5"
          aria-label="Cerrar alerta"
          @click="feedbackError = ''"
        >
          <v-icon size="16" color="#991B1B">mdi-close</v-icon>
        </button>
      </div>

      <div
        v-if="feedbackSuccess"
        role="status"
        class="rounded-2xl bg-[#DCFCE7] border border-[#86EFAC] p-3.5 text-xs font-extrabold text-[#006E2D] flex items-start justify-between gap-2"
      >
        <div class="flex items-start gap-2 min-w-0">
          <v-icon size="18" color="#006E2D" class="shrink-0 mt-0.5">mdi-check-circle-outline</v-icon>
          <span class="break-words">{{ feedbackSuccess }}</span>
        </div>
        <button
          type="button"
          class="text-[#006E2D] shrink-0 p-0.5"
          aria-label="Cerrar confirmación"
          @click="feedbackSuccess = ''"
        >
          <v-icon size="16" color="#006E2D">mdi-close</v-icon>
        </button>
      </div>

      <!-- Estado de carga inicial -->
      <div
        v-if="cargandoInicial"
        class="bg-white border border-[#CBD5E1] rounded-2xl p-6 text-center text-xs font-bold text-[#464651]"
      >
        Cargando bodegas, catálogo y órdenes de mantenimiento...
      </div>

      <template v-else>
        <!-- ============================================================= -->
        <!-- MODO 1: CONSULTA DE CATÁLOGO Y UBICACIÓN                      -->
        <!-- ============================================================= -->
        <section v-if="modoActivo === 'lookup'" class="flex flex-col gap-3">
          <!-- Detalle del producto seleccionado -->
          <div
            v-if="productoConsultado"
            class="bg-white border-2 border-[#161E70] rounded-2xl p-4 shadow-sm flex flex-col gap-3"
          >
            <div class="flex items-start justify-between gap-2">
              <div class="min-w-0">
                <div class="flex items-center flex-wrap gap-1.5">
                  <span class="px-2 py-0.5 rounded-lg bg-[#161E70] text-white font-mono text-[11px] font-extrabold">
                    {{ productoConsultado.sku }}
                  </span>
                  <span class="px-2 py-0.5 rounded-lg bg-[#EEF1FA] text-[#464651] font-mono text-[10px] font-bold">
                    Legado: {{ productoConsultado.codigo_legado || 'S/C' }}
                  </span>
                </div>
                <h2 class="text-sm font-extrabold text-[#0B1C30] mt-1.5 leading-snug">
                  {{ productoConsultado.nombre }}
                </h2>
                <div class="text-xs font-semibold text-[#464651] mt-0.5">
                  {{ productoConsultado.familia || 'General' }} · UoM:
                  <strong class="text-[#0B1C30]">{{ normalizarUom(productoConsultado) }}</strong>
                </div>
              </div>

              <button
                type="button"
                class="text-xs font-extrabold text-[#464651] shrink-0 px-2 py-1 rounded-lg bg-[#F4F6FA] border border-[#CBD5E1]"
                @click="productoConsultado = null"
              >
                Volver
              </button>
            </div>

            <div class="grid grid-cols-3 gap-2 pt-2 border-t border-[#E2E8F0]">
              <div class="rounded-xl bg-[#F4F6FA] border border-[#CBD5E1] p-2.5">
                <span class="text-[10px] font-extrabold uppercase text-[#464651] block">Stock</span>
                <span class="text-base font-extrabold text-[#0B1C30] font-mono tabular-nums">
                  {{ obtenerStockProducto(productoConsultado) }}
                </span>
                <span class="text-[10px] font-bold text-[#464651] ml-0.5">
                  {{ normalizarUom(productoConsultado) }}
                </span>
              </div>

              <div class="rounded-xl bg-[#F4F6FA] border border-[#CBD5E1] p-2.5">
                <span class="text-[10px] font-extrabold uppercase text-[#464651] block">PMP</span>
                <span class="text-sm font-extrabold text-[#006E2D] font-mono tabular-nums">
                  ${{ formatearMoneda(obtenerPmpProducto(productoConsultado)) }}
                </span>
              </div>

              <div class="rounded-xl bg-[#F4F6FA] border border-[#CBD5E1] p-2.5 min-w-0">
                <span class="text-[10px] font-extrabold uppercase text-[#464651] block">Ubicación</span>
                <span class="text-xs font-extrabold text-[#0B1C30] font-mono truncate block mt-0.5">
                  {{ obtenerUbicacionProducto(productoConsultado) }}
                </span>
              </div>
            </div>

            <button
              type="button"
              class="w-full min-h-[44px] rounded-xl bg-[#161E70] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 active:scale-[0.99]"
              @click="enviarADespachoDesdeConsulta(productoConsultado)"
            >
              <v-icon size="16" color="#FFFFFF">mdi-wrench-outline</v-icon>
              <span>Enviar a Despacho OTM</span>
            </button>
          </div>

          <!-- Lista real de catálogo / resultados de búsqueda -->
          <div class="bg-white border border-[#CBD5E1] rounded-2xl p-4 shadow-sm flex flex-col gap-3">
            <div class="flex items-center justify-between gap-2">
              <h2 class="text-xs font-extrabold uppercase tracking-wider text-[#464651]">
                {{ filtroConsultaActivo ? 'Resultados de búsqueda' : 'Catálogo de Repuestos' }}
              </h2>
              <span class="text-[11px] font-extrabold text-[#161E70] font-mono tabular-nums">
                {{ productosPaginados.length }} / {{ productosMostrados.length }} ítems
              </span>
            </div>

            <div
              v-if="productosMostrados.length === 0"
              class="rounded-xl bg-[#F4F6FA] border border-dashed border-[#CBD5E1] p-5 text-center text-xs font-bold text-[#464651]"
            >
              Sin repuestos registrados en esta bodega
            </div>

            <div v-else class="flex flex-col gap-2">
              <button
                v-for="prod in productosPaginados"
                :key="prod.id || prod.id_producto || prod.sku"
                type="button"
                class="w-full text-left rounded-xl bg-[#F4F6FA] border border-[#CBD5E1] hover:border-[#161E70] p-3 flex items-center justify-between gap-2 transition active:scale-[0.99]"
                @click="seleccionarProductoConsulta(prod)"
              >
                <div class="min-w-0 flex-1">
                  <div class="flex items-center gap-1.5">
                    <span class="px-1.5 py-0.5 rounded bg-[#EEF1FA] text-[#161E70] font-mono font-extrabold text-[10px]">
                      {{ prod.sku }}
                    </span>
                    <span class="text-[10px] font-mono font-semibold text-[#64748B] truncate">
                      {{ prod.codigo_legado || 'S/C' }}
                    </span>
                  </div>
                  <div class="text-xs font-extrabold text-[#0B1C30] truncate mt-1">
                    {{ prod.nombre }}
                  </div>
                  <div class="text-[11px] font-semibold text-[#464651] truncate">
                    {{ prod.familia || 'General' }} · Ubic: {{ obtenerUbicacionProducto(prod) }}
                  </div>
                </div>

                <div class="text-right shrink-0">
                  <div class="text-xs font-extrabold text-[#006E2D] font-mono tabular-nums">
                    ${{ formatearMoneda(obtenerPmpProducto(prod)) }}
                  </div>
                  <div class="text-[11px] font-bold text-[#464651] tabular-nums">
                    {{ obtenerStockProducto(prod) }} {{ normalizarUom(prod) }}
                  </div>
                </div>
              </button>

              <button
                v-if="productosMostrados.length > limiteProductos"
                type="button"
                class="w-full min-h-[42px] mt-1 rounded-xl bg-[#EEF1FA] border border-[#CBD5E1] text-xs font-extrabold text-[#161E70] active:scale-[0.99]"
                @click="limiteProductos += 50"
              >
                Mostrar 50 más ({{ productosPaginados.length }} de {{ productosMostrados.length }})
              </button>
            </div>
          </div>
        </section>

        <!-- ============================================================= -->
        <!-- MODO 2: DESPACHO REAL A OTM                                   -->
        <!-- ============================================================= -->
        <section v-if="modoActivo === 'despacho'" class="flex flex-col gap-3">
          <div class="bg-white border border-[#CBD5E1] rounded-2xl p-4 shadow-sm flex flex-col gap-3">
            <h2 class="text-xs font-extrabold uppercase tracking-wider text-[#161E70]">
              Destino y Origen del Despacho
            </h2>

            <!-- Selector obligatorio de OTM -->
            <div class="flex flex-col gap-1">
              <label for="despacho-ot-select" class="text-[11px] font-extrabold uppercase tracking-wider text-[#464651]">
                OTM Destino <span class="text-[#991B1B]">*</span>
              </label>
              <select
                id="despacho-ot-select"
                v-model="idOtDestino"
                class="w-full min-h-[44px] rounded-xl bg-[#F4F6FA] border border-[#CBD5E1] focus:border-[#161E70] px-3 text-xs font-bold text-[#0B1C30] outline-none"
              >
                <option value="">
                  {{ otsAbiertas.length === 0 ? 'Sin OTM abiertas disponibles' : 'Seleccione una OTM abierta...' }}
                </option>
                <option
                  v-for="ot in otsAbiertas"
                  :key="ot.id_ot || ot.id"
                  :value="ot.id_ot || ot.id"
                >
                  {{ ot.numero_ot || ot.folio || `OT #${ot.id_ot || ot.id}` }} · {{ ot.patente || ot.equipo_patente || '' }}
                </option>
              </select>
            </div>

            <!-- Selector obligatorio de Ubicación origen -->
            <div class="flex flex-col gap-1">
              <label for="despacho-ubicacion-select" class="text-[11px] font-extrabold uppercase tracking-wider text-[#464651]">
                Casillero / Ubicación Origen <span class="text-[#991B1B]">*</span>
              </label>
              <select
                id="despacho-ubicacion-select"
                v-model="idUbicacionOrigen"
                class="w-full min-h-[44px] rounded-xl bg-[#F4F6FA] border border-[#CBD5E1] focus:border-[#161E70] px-3 text-xs font-bold text-[#0B1C30] outline-none"
              >
                <option v-if="ubicaciones.length === 0" :value="1">
                  Ubicación General
                </option>
                <option
                  v-for="u in ubicaciones"
                  :key="u.id_ubicacion || u.id"
                  :value="u.id_ubicacion || u.id"
                >
                  {{ u.codigo_ubicacion || u.codigo || u.nombre }}
                </option>
              </select>
            </div>

            <!-- Motivo -->
            <div class="flex flex-col gap-1">
              <label for="despacho-motivo-input" class="text-[11px] font-extrabold uppercase tracking-wider text-[#464651]">
                Motivo / Observación
              </label>
              <input
                id="despacho-motivo-input"
                v-model="motivoDespacho"
                type="text"
                placeholder="Despacho Pañol PWA V2"
                class="w-full min-h-[42px] rounded-xl bg-[#F4F6FA] border border-[#CBD5E1] focus:border-[#161E70] px-3 text-xs font-bold text-[#0B1C30] outline-none"
              >
            </div>
          </div>

          <!-- Carrito de ítems a despachar -->
          <div class="bg-white border border-[#CBD5E1] rounded-2xl p-4 shadow-sm flex flex-col gap-3">
            <div class="flex items-center justify-between gap-2">
              <h2 class="text-xs font-extrabold uppercase tracking-wider text-[#464651]">
                Repuestos a Despachar ({{ itemsDespacho.length }})
              </h2>
              <button
                type="button"
                class="min-h-[34px] px-3 rounded-xl bg-[#EEF1FA] border border-[#CBD5E1] text-[11px] font-extrabold text-[#161E70] inline-flex items-center gap-1"
                @click="abrirScanner"
              >
                <v-icon size="14" color="#161E70">mdi-qrcode-plus</v-icon>
                <span>Agregar por QR</span>
              </button>
            </div>

            <div
              v-if="itemsDespacho.length === 0"
              class="rounded-xl bg-[#F4F6FA] border border-dashed border-[#CBD5E1] p-5 text-center text-xs font-bold text-[#464651]"
            >
              Carrito vacío. Escanee o busque un repuesto para agregarlo al despacho.
            </div>

            <div v-else class="flex flex-col gap-2">
              <div
                v-for="(item, idx) in itemsDespacho"
                :key="item.id_producto || item.sku"
                class="rounded-xl bg-[#F4F6FA] border border-[#CBD5E1] p-3 flex items-center justify-between gap-2"
              >
                <div class="min-w-0 flex-1">
                  <div class="text-[10px] font-mono font-extrabold text-[#161E70]">
                    {{ item.sku }}
                  </div>
                  <div class="text-xs font-extrabold text-[#0B1C30] truncate">
                    {{ item.nombre }}
                  </div>
                  <div class="text-[11px] font-semibold text-[#464651] tabular-nums">
                    ${{ formatearMoneda(item.pmp) }} c/u · {{ item.uom }}
                  </div>
                </div>

                <div class="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    aria-label="Disminuir cantidad"
                    class="w-8 h-8 rounded-lg bg-white border border-[#CBD5E1] text-sm font-extrabold text-[#0B1C30]"
                    @click="modificarCantidadDespacho(idx, -1)"
                  >
                    -
                  </button>
                  <span class="w-7 text-center text-xs font-extrabold font-mono tabular-nums text-[#0B1C30]">
                    {{ item.cantidad }}
                  </span>
                  <button
                    type="button"
                    aria-label="Aumentar cantidad"
                    class="w-8 h-8 rounded-lg bg-white border border-[#CBD5E1] text-sm font-extrabold text-[#0B1C30]"
                    @click="modificarCantidadDespacho(idx, 1)"
                  >
                    +
                  </button>
                  <button
                    type="button"
                    aria-label="Quitar ítem"
                    class="w-8 h-8 rounded-lg bg-[#FEE2E2] border border-[#FCA5A5] flex items-center justify-center"
                    @click="quitarItemDespacho(idx)"
                  >
                    <v-icon size="15" color="#991B1B">mdi-trash-can-outline</v-icon>
                  </button>
                </div>
              </div>

              <div class="pt-2 border-t border-[#E2E8F0] flex items-center justify-between text-xs font-extrabold">
                <span class="text-[#464651]">Total PMP Estimado</span>
                <span class="text-sm text-[#006E2D] font-mono tabular-nums">
                  ${{ formatearMoneda(totalPmpDespacho) }}
                </span>
              </div>
            </div>

            <button
              type="button"
              :disabled="guardandoDespacho || itemsDespacho.length === 0"
              class="w-full min-h-[46px] rounded-xl bg-[#161E70] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 active:scale-[0.99] disabled:opacity-50"
              @click="confirmarDespachoOt"
            >
              <v-icon size="17" color="#FFFFFF">mdi-check-decagram-outline</v-icon>
              <span>{{ guardandoDespacho ? 'Registrando despacho...' : 'Confirmar Despacho a OTM' }}</span>
            </button>
          </div>
        </section>

        <!-- ============================================================= -->
        <!-- MODO 3: RECEPCIÓN DE MATERIALES EN BODEGA                     -->
        <!-- ============================================================= -->
        <section v-if="modoActivo === 'recepcion'" class="flex flex-col gap-3">
          <div class="bg-white border border-[#CBD5E1] rounded-2xl p-4 shadow-sm flex flex-col gap-3">
            <h2 class="text-xs font-extrabold uppercase tracking-wider text-[#161E70]">
              Ingreso de Mercadería (Recepción)
            </h2>

            <div class="flex flex-col gap-1">
              <label for="recepcion-doc-input" class="text-[11px] font-extrabold uppercase tracking-wider text-[#464651]">
                Documento Referencia (OC / Guía / Factura) <span class="text-[#991B1B]">*</span>
              </label>
              <input
                id="recepcion-doc-input"
                v-model="documentoReferencia"
                type="text"
                placeholder="Ej: GD-45120 o OC-8890"
                class="w-full min-h-[42px] rounded-xl bg-[#F4F6FA] border border-[#CBD5E1] focus:border-[#161E70] px-3 text-xs font-bold text-[#0B1C30] outline-none"
              >
            </div>

            <div class="flex flex-col gap-1">
              <label for="recepcion-ubicacion-select" class="text-[11px] font-extrabold uppercase tracking-wider text-[#464651]">
                Ubicación Destino
              </label>
              <select
                id="recepcion-ubicacion-select"
                v-model="idUbicacionDestino"
                class="w-full min-h-[44px] rounded-xl bg-[#F4F6FA] border border-[#CBD5E1] focus:border-[#161E70] px-3 text-xs font-bold text-[#0B1C30] outline-none"
              >
                <option v-if="ubicaciones.length === 0" :value="1">
                  Ubicación General
                </option>
                <option
                  v-for="u in ubicaciones"
                  :key="u.id_ubicacion || u.id"
                  :value="u.id_ubicacion || u.id"
                >
                  {{ u.codigo_ubicacion || u.codigo || u.nombre }}
                </option>
              </select>
            </div>

            <div class="flex flex-col gap-1">
              <label for="recepcion-obs-input" class="text-[11px] font-extrabold uppercase tracking-wider text-[#464651]">
                Observaciones
              </label>
              <input
                id="recepcion-obs-input"
                v-model="observacionesRecepcion"
                type="text"
                placeholder="Estado de bultos, proveedor..."
                class="w-full min-h-[42px] rounded-xl bg-[#F4F6FA] border border-[#CBD5E1] focus:border-[#161E70] px-3 text-xs font-bold text-[#0B1C30] outline-none"
              >
            </div>
          </div>

          <!-- Líneas de recepción -->
          <div class="bg-white border border-[#CBD5E1] rounded-2xl p-4 shadow-sm flex flex-col gap-3">
            <div class="flex items-center justify-between gap-2">
              <h2 class="text-xs font-extrabold uppercase tracking-wider text-[#464651]">
                Líneas Recibidas ({{ lineasRecepcion.length }})
              </h2>
              <button
                type="button"
                class="min-h-[34px] px-3 rounded-xl bg-[#EEF1FA] border border-[#CBD5E1] text-[11px] font-extrabold text-[#161E70] inline-flex items-center gap-1"
                @click="abrirScanner"
              >
                <v-icon size="14" color="#161E70">mdi-qrcode-plus</v-icon>
                <span>Escanear Ítem</span>
              </button>
            </div>

            <!-- Buscador rápido inline para agregar línea -->
            <div class="flex items-center gap-2">
              <input
                v-model="busquedaLineaRecepcion"
                type="text"
                placeholder="Agregar SKU o nombre al ingreso..."
                class="flex-1 min-h-[40px] rounded-xl bg-[#F4F6FA] border border-[#CBD5E1] focus:border-[#161E70] px-3 text-xs font-bold text-[#0B1C30] outline-none"
                @keyup.enter="agregarProductoRecepcionPorTexto"
              >
              <button
                type="button"
                class="min-h-[40px] px-3 rounded-xl bg-[#EEF1FA] border border-[#CBD5E1] text-xs font-extrabold text-[#161E70] shrink-0"
                @click="agregarProductoRecepcionPorTexto"
              >
                Agregar
              </button>
            </div>

            <div
              v-if="lineasRecepcion.length === 0"
              class="rounded-xl bg-[#F4F6FA] border border-dashed border-[#CBD5E1] p-5 text-center text-xs font-bold text-[#464651]"
            >
              Sin líneas de recepción. Busque o escanee repuestos recibidos.
            </div>

            <div v-else class="flex flex-col gap-2.5">
              <div
                v-for="(linea, idx) in lineasRecepcion"
                :key="linea.id_producto || linea.sku"
                class="rounded-xl bg-[#F4F6FA] border border-[#CBD5E1] p-3 flex flex-col gap-2"
              >
                <div class="flex items-start justify-between gap-2">
                  <div class="min-w-0">
                    <span class="text-[10px] font-mono font-extrabold text-[#161E70]">
                      {{ linea.sku }}
                    </span>
                    <div class="text-xs font-extrabold text-[#0B1C30] truncate">
                      {{ linea.nombre }}
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label="Quitar línea"
                    class="w-7 h-7 rounded-lg bg-[#FEE2E2] border border-[#FCA5A5] flex items-center justify-center shrink-0"
                    @click="quitarLineaRecepcion(idx)"
                  >
                    <v-icon size="14" color="#991B1B">mdi-close</v-icon>
                  </button>
                </div>

                <div class="grid grid-cols-3 gap-2">
                  <div class="flex flex-col gap-0.5">
                    <span class="text-[10px] font-bold text-[#464651]">Cantidad</span>
                    <input
                      v-model.number="linea.cantidad_recibida"
                      type="number"
                      min="1"
                      class="w-full min-h-[36px] rounded-lg bg-white border border-[#CBD5E1] px-2 text-xs font-extrabold font-mono text-[#0B1C30] outline-none"
                    >
                  </div>
                  <div class="flex flex-col gap-0.5">
                    <span class="text-[10px] font-bold text-[#464651]">Costo Unit.</span>
                    <input
                      v-model.number="linea.costo_unitario_moneda"
                      type="number"
                      min="0"
                      class="w-full min-h-[36px] rounded-lg bg-white border border-[#CBD5E1] px-2 text-xs font-extrabold font-mono text-[#0B1C30] outline-none"
                    >
                  </div>
                  <div class="flex flex-col gap-0.5">
                    <span class="text-[10px] font-bold text-[#464651]">Lote</span>
                    <input
                      v-model="linea.lote_texto"
                      type="text"
                      placeholder="Opcional"
                      class="w-full min-h-[36px] rounded-lg bg-white border border-[#CBD5E1] px-2 text-xs font-bold text-[#0B1C30] outline-none"
                    >
                  </div>
                </div>
              </div>
            </div>

            <button
              type="button"
              :disabled="guardandoRecepcion || lineasRecepcion.length === 0"
              class="w-full min-h-[46px] rounded-xl bg-[#161E70] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 active:scale-[0.99] disabled:opacity-50"
              @click="confirmarRecepcion"
            >
              <v-icon size="17" color="#FFFFFF">mdi-truck-check-outline</v-icon>
              <span>{{ guardandoRecepcion ? 'Guardando recepción...' : 'Confirmar Recepción en Bodega' }}</span>
            </button>
          </div>
        </section>

        <!-- ============================================================= -->
        <!-- MODO 4: EXISTENCIAS Y ALERTAS DE REPOSICIÓN                   -->
        <!-- ============================================================= -->
        <section v-if="modoActivo === 'stock'" class="flex flex-col gap-3">
          <div class="bg-white border border-[#CBD5E1] rounded-2xl p-4 shadow-sm flex flex-col gap-3">
            <div class="flex items-center justify-between gap-2">
              <h2 class="text-xs font-extrabold uppercase tracking-wider text-[#161E70]">
                Existencias y Alertas de Stock
              </h2>
              <button
                type="button"
                :disabled="cargandoStock"
                class="min-h-[32px] px-2.5 rounded-lg bg-[#EEF1FA] border border-[#CBD5E1] text-[11px] font-extrabold text-[#161E70]"
                @click="cargarStockYAlertas"
              >
                {{ cargandoStock ? 'Actualizando...' : 'Actualizar' }}
              </button>
            </div>

            <!-- Filtro rápido Todas vs Bajo mínimo -->
            <div class="grid grid-cols-2 gap-2">
              <button
                type="button"
                class="min-h-[38px] rounded-xl border text-xs font-extrabold transition"
                :class="filtroStock === 'todas'
                  ? 'bg-[#161E70] text-white border-[#161E70]'
                  : 'bg-[#F4F6FA] text-[#464651] border-[#CBD5E1]'"
                @click="filtroStock = 'todas'"
              >
                Todas ({{ existencias.length }})
              </button>
              <button
                type="button"
                class="min-h-[38px] rounded-xl border text-xs font-extrabold transition"
                :class="filtroStock === 'alertas'
                  ? 'bg-[#991B1B] text-white border-[#991B1B]'
                  : 'bg-[#F4F6FA] text-[#464651] border-[#CBD5E1]'"
                @click="filtroStock = 'alertas'"
              >
                Bajo mínimo ({{ alertasReposicion.length }})
              </button>
            </div>

            <div
              v-if="cargandoStock"
              class="rounded-xl bg-[#F4F6FA] border border-[#CBD5E1] p-5 text-center text-xs font-bold text-[#464651]"
            >
              Consultando saldos y alertas de reposición...
            </div>

            <div
              v-else-if="listaStockMostrada.length === 0"
              class="rounded-xl bg-[#F4F6FA] border border-dashed border-[#CBD5E1] p-5 text-center text-xs font-bold text-[#464651]"
            >
              {{ filtroStock === 'alertas'
                ? 'Sin alertas de reposición bajo mínimo en esta bodega.'
                : 'Sin existencias registradas en esta bodega.' }}
            </div>

            <div v-else class="flex flex-col gap-2">
              <div
                v-for="(item, idx) in listaStockPaginada"
                :key="item.id_existencia || item.id_producto || item.sku || idx"
                class="rounded-xl bg-[#F4F6FA] border border-[#CBD5E1] p-3 flex items-center justify-between gap-2"
              >
                <div class="min-w-0 flex-1">
                  <div class="flex items-center gap-1.5">
                    <span class="px-1.5 py-0.5 rounded bg-[#EEF1FA] text-[#161E70] font-mono font-extrabold text-[10px]">
                      {{ item.sku || 'S/SKU' }}
                    </span>
                    <span
                      v-if="esAlertaStock(item)"
                      class="px-1.5 py-0.5 rounded bg-[#FEE2E2] text-[#991B1B] font-extrabold text-[10px]"
                    >
                      Bajo mínimo
                    </span>
                  </div>
                  <div class="text-xs font-extrabold text-[#0B1C30] truncate mt-1">
                    {{ item.nombre || item.producto_nombre || 'Producto' }}
                  </div>
                  <div class="text-[11px] font-semibold text-[#464651] truncate">
                    Ubic: {{ item.codigo_ubicacion || item.ubicacion || 'General' }}
                    <span v-if="item.stock_minimo != null">
                      · Mín: {{ item.stock_minimo }}
                    </span>
                  </div>
                </div>

                <div class="text-right shrink-0">
                  <div
                    class="text-sm font-extrabold font-mono tabular-nums"
                    :class="esAlertaStock(item) ? 'text-[#991B1B]' : 'text-[#0B1C30]'"
                  >
                    {{ obtenerStockProducto(item) }}
                  </div>
                  <div class="text-[10px] font-bold text-[#464651]">
                    {{ normalizarUom(item) }}
                  </div>
                </div>
              </div>

              <button
                v-if="listaStockMostrada.length > limiteStock"
                type="button"
                class="w-full min-h-[42px] mt-1 rounded-xl bg-[#EEF1FA] border border-[#CBD5E1] text-xs font-extrabold text-[#161E70] active:scale-[0.99]"
                @click="limiteStock += 50"
              >
                Mostrar 50 más ({{ listaStockPaginada.length }} de {{ listaStockMostrada.length }})
              </button>
            </div>
          </div>
        </section>
      </template>
    </main>

    <!-- Escáner QR Stitch Light V2 -->
    <QrScannerModalV2
      v-model="mostrarScanner"
      :titulo="tituloScanner"
      :subtitulo="subtituloScanner"
      :continuous="modoActivo === 'despacho'"
      @scan="procesarCodigoEscaneado"
    />
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import api from '@/services/api.js'
import QrScannerModalV2 from '@/components/v2/QrScannerModalV2.vue'

const tabs = [
  { id: 'lookup', label: 'Consulta', icon: 'mdi-magnify' },
  { id: 'despacho', label: 'Despacho OTM', icon: 'mdi-wrench-outline' },
  { id: 'recepcion', label: 'Recepción', icon: 'mdi-truck-delivery-outline' },
  { id: 'stock', label: 'Alertas Stock', icon: 'mdi-alert-decagram-outline' }
]

const modoActivo = ref('lookup')
const mostrarScanner = ref(false)
const cargandoInicial = ref(true)
const buscando = ref(false)
const cargandoStock = ref(false)
const guardandoDespacho = ref(false)
const guardandoRecepcion = ref(false)

const feedbackError = ref('')
const feedbackSuccess = ref('')
const terminoBusqueda = ref('')
const filtroConsultaActivo = ref(false)

const bodegas = ref([])
const idBodegaActiva = ref(1)
const ubicaciones = ref([])
const catalogoInicial = ref([])
const resultadosBusqueda = ref([])
const productoConsultado = ref(null)
const otsMantenimiento = ref([])

// Modo 2: Despacho OTM
const idOtDestino = ref('')
const idUbicacionOrigen = ref(1)
const itemsDespacho = ref([])
const motivoDespacho = ref('')

// Modo 3: Recepción
const documentoReferencia = ref('')
const idUbicacionDestino = ref(1)
const observacionesRecepcion = ref('')
const busquedaLineaRecepcion = ref('')
const lineasRecepcion = ref([])

// Modo 4: Existencias y Alertas
const existencias = ref([])
const alertasReposicion = ref([])
const filtroStock = ref('todas')
const limiteProductos = ref(50)
const limiteStock = ref(50)

const tituloScanner = computed(() => {
  if (modoActivo.value === 'despacho') return 'Escaneo Continuo a OTM'
  if (modoActivo.value === 'recepcion') return 'Escanear Recepción'
  if (modoActivo.value === 'stock') return 'Consultar Stock por Código'
  return 'Escáner QR / Código Bodega'
})

const subtituloScanner = computed(() => {
  if (modoActivo.value === 'despacho') return 'Cada lectura suma 1 unidad al carrito de despacho'
  return 'Enfoque el código QR o código de barras del repuesto'
})

const otsAbiertas = computed(() => {
  return otsMantenimiento.value.filter(
    (ot) => ot.estado !== 'CERRADA' && ot.estado !== 'ANULADA'
  )
})

const productosMostrados = computed(() => {
  return filtroConsultaActivo.value ? resultadosBusqueda.value : catalogoInicial.value
})

const productosPaginados = computed(() => {
  return productosMostrados.value.slice(0, limiteProductos.value)
})

const totalPmpDespacho = computed(() => {
  return itemsDespacho.value.reduce(
    (acc, item) => acc + (Number(item.pmp) || 0) * (Number(item.cantidad) || 0),
    0
  )
})

const listaStockMostrada = computed(() => {
  return filtroStock.value === 'alertas' ? alertasReposicion.value : existencias.value
})

const listaStockPaginada = computed(() => {
  return listaStockMostrada.value.slice(0, limiteStock.value)
})

function extraerLista (res, claves = []) {
  const payload = res?.data
  if (Array.isArray(payload)) return payload
  if (Array.isArray(payload?.data)) return payload.data
  for (const k of claves) {
    if (Array.isArray(payload?.[k])) return payload[k]
    if (Array.isArray(payload?.data?.[k])) return payload.data[k]
  }
  return []
}

function extraerMensajeError (err, fallback) {
  return (
    err?.response?.data?.error ||
    err?.response?.data?.message ||
    err?.message ||
    fallback
  )
}

function normalizarUom (p) {
  return p?.uom || p?.unidad_medida_base || 'UN'
}

function obtenerPmpProducto (p) {
  return Number(p?.costo_pmp_vigente || p?.pmp || 0)
}

function obtenerStockProducto (p) {
  return Number(p?.stock_disponible ?? p?.stock_fisico ?? p?.stock ?? 0)
}

function obtenerUbicacionProducto (p) {
  return p?.codigo_ubicacion || p?.ubicacion || 'General'
}

function formatearMoneda (val) {
  return Math.round(Number(val) || 0).toLocaleString('es-CL')
}

function esAlertaStock (item) {
  if (filtroStock.value === 'alertas') return true
  if (item?.bajo_minimo === true || item?.alerta === true) return true
  if (item?.stock_minimo != null) {
    return obtenerStockProducto(item) <= Number(item.stock_minimo)
  }
  return false
}

function limpiarFeedback () {
  feedbackError.value = ''
  feedbackSuccess.value = ''
}

function abrirScanner () {
  limpiarFeedback()
  mostrarScanner.value = true
}

function cambiarModo (id) {
  limpiarFeedback()
  modoActivo.value = id
  if (id === 'stock') {
    cargarStockYAlertas()
  }
}

async function cargarUbicacionesBodega () {
  try {
    const res = await api.get(`/inventario/ubicaciones?id_bodega=${encodeURIComponent(idBodegaActiva.value)}`)
    ubicaciones.value = extraerLista(res, ['ubicaciones'])
    const idDefault = ubicaciones.value[0]?.id_ubicacion || ubicaciones.value[0]?.id || 1
    idUbicacionOrigen.value = idDefault
    idUbicacionDestino.value = idDefault
  } catch (err) {
    feedbackError.value = extraerMensajeError(err, 'No se pudieron cargar las ubicaciones de la bodega.')
  }
}

async function cargarCatalogoInicial () {
  const res = await api.get('/inventario/productos')
  catalogoInicial.value = extraerLista(res, ['productos'])
}

async function cargarContextoBodega () {
  cargandoInicial.value = true
  limpiarFeedback()
  try {
    const [resBodegas, resProductos, resOts] = await Promise.all([
      api.get('/inventario/bodegas'),
      api.get('/inventario/productos'),
      api.get('/mantenimiento/ots')
    ])

    bodegas.value = extraerLista(resBodegas, ['bodegas'])
    idBodegaActiva.value = bodegas.value[0]?.id_bodega || bodegas.value[0]?.id || 1

    catalogoInicial.value = extraerLista(resProductos, ['productos'])
    otsMantenimiento.value = extraerLista(resOts, ['ots'])

    await cargarUbicacionesBodega()
  } catch (err) {
    feedbackError.value = extraerMensajeError(err, 'Error al cargar el contexto de bodega desde el servidor.')
  } finally {
    cargandoInicial.value = false
  }
}

async function alCambiarBodega () {
  limpiarFeedback()
  await cargarUbicacionesBodega()
  if (modoActivo.value === 'stock') {
    await cargarStockYAlertas()
  }
}

async function cargarStockYAlertas () {
  cargandoStock.value = true
  try {
    const [resExistencias, resAlertas] = await Promise.all([
      api.get(`/inventario/existencias?id_bodega=${encodeURIComponent(idBodegaActiva.value)}`),
      api.get('/inventario/alertas/reposicion')
    ])
    existencias.value = extraerLista(resExistencias, ['existencias'])
    alertasReposicion.value = extraerLista(resAlertas, ['alertas'])
  } catch (err) {
    feedbackError.value = extraerMensajeError(err, 'Error al consultar existencias y alertas de reposición.')
  } finally {
    cargandoStock.value = false
  }
}

function seleccionarProductoConsulta (prod) {
  productoConsultado.value = prod
}

function agregarProductoAlCarritoDespacho (prod) {
  const idProd = prod.id || prod.id_producto
  const existente = itemsDespacho.value.find(
    (i) => (idProd && i.id_producto === idProd) || i.sku === prod.sku
  )
  if (existente) {
    existente.cantidad += 1
  } else {
    itemsDespacho.value.push({
      id_producto: idProd,
      sku: prod.sku,
      nombre: prod.nombre,
      uom: normalizarUom(prod),
      pmp: obtenerPmpProducto(prod),
      cantidad: 1
    })
  }
}

function agregarProductoALineasRecepcion (prod) {
  const idProd = prod.id || prod.id_producto
  const existente = lineasRecepcion.value.find(
    (l) => (idProd && l.id_producto === idProd) || l.sku === prod.sku
  )
  if (existente) {
    existente.cantidad_recibida = Number(existente.cantidad_recibida || 0) + 1
  } else {
    lineasRecepcion.value.push({
      id_producto: idProd,
      sku: prod.sku,
      nombre: prod.nombre,
      cantidad_recibida: 1,
      costo_unitario_moneda: obtenerPmpProducto(prod),
      lote_texto: ''
    })
  }
}

function enviarADespachoDesdeConsulta (prod) {
  limpiarFeedback()
  agregarProductoAlCarritoDespacho(prod)
  modoActivo.value = 'despacho'
  feedbackSuccess.value = `${prod.sku} agregado al carrito de despacho OTM.`
}

function modificarCantidadDespacho (idx, delta) {
  const item = itemsDespacho.value[idx]
  if (!item) return
  item.cantidad += delta
  if (item.cantidad <= 0) {
    itemsDespacho.value.splice(idx, 1)
  }
}

function quitarItemDespacho (idx) {
  itemsDespacho.value.splice(idx, 1)
}

function quitarLineaRecepcion (idx) {
  lineasRecepcion.value.splice(idx, 1)
}

async function buscarProductosServidor (query) {
  buscando.value = true
  try {
    const res = await api.get(`/inventario/productos?search=${encodeURIComponent(query)}`)
    return extraerLista(res, ['productos'])
  } finally {
    buscando.value = false
  }
}

async function procesarCodigoEscaneado (rawPayload) {
  const raw = String(rawPayload || '').trim()
  if (!raw) return
  limpiarFeedback()

  if (raw.startsWith('GSP:OT:')) {
    const otRef = raw.replace('GSP:OT:', '').trim()
    const match = otsAbiertas.value.find(
      (ot) =>
        String(ot.id_ot || ot.id) === otRef ||
        String(ot.numero_ot || ot.folio || '') === otRef
    )
    if (match) {
      idOtDestino.value = match.id_ot || match.id
      modoActivo.value = 'despacho'
      feedbackSuccess.value = `OTM ${match.numero_ot || match.folio || otRef} seleccionada para despacho.`
    } else {
      feedbackError.value = `No se encontró una OTM abierta para el código ${otRef}.`
    }
    return
  }

  if (raw.startsWith('GSP:LOC:')) {
    const locRef = raw.replace('GSP:LOC:', '').trim().toLowerCase()
    const matchLoc = ubicaciones.value.find(
      (u) =>
        String(u.codigo_ubicacion || u.codigo || u.nombre || '').toLowerCase() === locRef
    )
    if (matchLoc) {
      const idLoc = matchLoc.id_ubicacion || matchLoc.id
      if (modoActivo.value === 'recepcion') {
        idUbicacionDestino.value = idLoc
      } else {
        idUbicacionOrigen.value = idLoc
      }
      feedbackSuccess.value = `Ubicación ${matchLoc.codigo_ubicacion || matchLoc.codigo || matchLoc.nombre} seleccionada.`
    } else {
      feedbackError.value = `Ubicación ${locRef} no encontrada en la bodega activa.`
    }
    return
  }

  const query = raw.replace('GSP:SKU:', '').replace('GSP:LOT:', '').split(':')[0].trim()
  if (!query) return

  try {
    const prods = await buscarProductosServidor(query)
    if (prods.length === 0) {
      resultadosBusqueda.value = []
      filtroConsultaActivo.value = true
      feedbackError.value = `No se encontraron repuestos para "${query}".`
      return
    }

    const primero = prods[0]
    if (modoActivo.value === 'despacho') {
      agregarProductoAlCarritoDespacho(primero)
      feedbackSuccess.value = `+1 ${primero.sku} agregado al despacho OTM.`
    } else if (modoActivo.value === 'recepcion') {
      agregarProductoALineasRecepcion(primero)
      feedbackSuccess.value = `+1 ${primero.sku} agregado a la recepción.`
    } else {
      resultadosBusqueda.value = prods
      filtroConsultaActivo.value = true
      productoConsultado.value = primero
      modoActivo.value = 'lookup'
    }
  } catch (err) {
    feedbackError.value = extraerMensajeError(err, 'Error al buscar el repuesto en el servidor.')
  }
}

async function procesarBusquedaManual () {
  const q = terminoBusqueda.value.trim()
  if (!q) {
    filtroConsultaActivo.value = false
    resultadosBusqueda.value = []
    return
  }
  await procesarCodigoEscaneado(q)
}

async function agregarProductoRecepcionPorTexto () {
  const q = busquedaLineaRecepcion.value.trim()
  if (!q) return
  limpiarFeedback()
  try {
    const prods = await buscarProductosServidor(q)
    if (prods.length === 0) {
      feedbackError.value = `No se encontró ningún repuesto para "${q}".`
      return
    }
    agregarProductoALineasRecepcion(prods[0])
    busquedaLineaRecepcion.value = ''
    feedbackSuccess.value = `${prods[0].sku} agregado a líneas de recepción.`
  } catch (err) {
    feedbackError.value = extraerMensajeError(err, 'Error al buscar repuesto para recepción.')
  }
}

async function confirmarDespachoOt () {
  limpiarFeedback()
  if (!idOtDestino.value) {
    feedbackError.value = 'Debes seleccionar una OTM destino antes de confirmar el despacho.'
    return
  }
  if (itemsDespacho.value.length === 0) {
    feedbackError.value = 'Agrega al menos un repuesto al carrito de despacho.'
    return
  }

  guardandoDespacho.value = true
  const pendientes = [...itemsDespacho.value]
  let despachados = 0

  try {
    while (pendientes.length > 0) {
      const item = pendientes[0]
      await api.post('/inventario/despacho-ot', {
        id_ot: Number(idOtDestino.value),
        id_producto: Number(item.id_producto),
        id_ubicacion: Number(idUbicacionOrigen.value || 1),
        cantidad: Number(item.cantidad),
        motivo: motivoDespacho.value.trim() || 'Despacho Pañol PWA V2'
      })
      pendientes.shift()
      despachados += 1
    }

    itemsDespacho.value = []
    motivoDespacho.value = ''
    feedbackSuccess.value = `Despacho registrado en Kardex (${despachados} ítem${despachados === 1 ? '' : 's'}) y costeado a la OTM.`
    await Promise.all([cargarCatalogoInicial(), cargarStockYAlertas()])
  } catch (err) {
    itemsDespacho.value = pendientes
    feedbackError.value = extraerMensajeError(
      err,
      'Error al registrar el despacho en el servidor. Los ítems pendientes se mantienen en el carrito.'
    )
  } finally {
    guardandoDespacho.value = false
  }
}

async function confirmarRecepcion () {
  limpiarFeedback()
  if (!documentoReferencia.value.trim()) {
    feedbackError.value = 'Debes ingresar el documento de referencia (OC / Guía / Factura).'
    return
  }
  if (lineasRecepcion.value.length === 0) {
    feedbackError.value = 'Debes agregar al menos una línea de recepción.'
    return
  }

  guardandoRecepcion.value = true
  try {
    await api.post('/inventario/recepciones', {
      id_bodega: Number(idBodegaActiva.value),
      documento_referencia: documentoReferencia.value.trim(),
      observaciones: observacionesRecepcion.value.trim(),
      lineas: lineasRecepcion.value.map((l) => ({
        id_producto: Number(l.id_producto),
        cantidad_recibida: Number(l.cantidad_recibida),
        costo_unitario_moneda: Number(l.costo_unitario_moneda || 0),
        id_ubicacion_destino: Number(idUbicacionDestino.value || 1),
        lote_texto: l.lote_texto ? String(l.lote_texto).trim() : null
      }))
    })

    documentoReferencia.value = ''
    observacionesRecepcion.value = ''
    lineasRecepcion.value = []
    feedbackSuccess.value = 'Recepción de materiales registrada en bodega exitosamente.'
    await Promise.all([cargarCatalogoInicial(), cargarStockYAlertas()])
  } catch (err) {
    feedbackError.value = extraerMensajeError(err, 'Error al registrar la recepción en el servidor.')
  } finally {
    guardandoRecepcion.value = false
  }
}

onMounted(() => {
  cargarContextoBodega()
})
</script>
