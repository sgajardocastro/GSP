<template>
  <div class="min-h-screen bg-[#F4F6FA] text-[#0B1C30] pb-28">
    <!-- Cabecera sticky Stitch Light -->
    <header class="sticky top-0 z-30 bg-white border-b-2 border-[#CBD5E1] px-4 py-3 shadow-xs">
      <div class="max-w-md mx-auto flex items-center justify-between gap-2">
        <button
          type="button"
          class="min-h-[40px] px-3 rounded-xl bg-[#F4F6FA] border border-[#CBD5E1] text-xs font-extrabold text-[#161E70] inline-flex items-center gap-1 active:scale-[0.98]"
          @click="volverATaller"
        >
          <v-icon size="16" color="#161E70">mdi-arrow-left</v-icon>
          <span>Volver a Taller</span>
        </button>

        <div class="text-right min-w-0">
          <div class="text-xs font-extrabold text-[#161E70] truncate">
            {{ otInfo.numero_ot || otInfo.folio || `OTM #${idOt}` }}
          </div>
          <div class="text-[11px] font-bold text-[#464651] truncate">
            {{ otInfo.patente || 'S/P' }} • {{ otInfo.estado || 'CARGANDO' }}
          </div>
        </div>
      </div>
    </header>

    <div class="max-w-md mx-auto px-4 pt-3.5 flex flex-col gap-3">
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

      <!-- Loading -->
      <div
        v-if="cargando"
        class="bg-white border border-[#CBD5E1] rounded-2xl p-6 flex flex-col items-center justify-center gap-2 text-center"
      >
        <span class="w-7 h-7 rounded-full border-3 border-[#161E70] border-t-transparent animate-spin" />
        <p class="text-xs font-extrabold text-[#464651]">
          Cargando expediente de OTM...
        </p>
      </div>

      <template v-else-if="otDetalle">
        <!-- Resumen OTM -->
        <section class="bg-white border border-[#CBD5E1] rounded-2xl p-4 shadow-xs flex flex-col gap-1.5">
          <div class="flex items-center justify-between gap-2">
            <span class="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-[#EEF1FA] text-[#161E70] border border-[#CBD5E1]">
              {{ otInfo.tipo_mantenimiento || 'MANTENIMIENTO' }}
            </span>
            <span class="text-[11px] font-extrabold text-[#464651]">
              {{ otInfo.alcance_mantenimiento || 'INTEGRAL' }}
            </span>
          </div>
          <h1 class="text-sm font-extrabold text-[#0B1C30] mt-0.5">
            {{ otInfo.equipo_nombre || [otInfo.marca, otInfo.modelo].filter(Boolean).join(' ') || `Equipo ${otInfo.patente || ''}` }}
          </h1>
          <p class="text-xs font-semibold text-[#464651] leading-relaxed">
            {{ otInfo.descripcion_falla || 'Sin descripción registrada' }}
          </p>
        </section>

        <!-- Barra de pestañas compactas Stitch Light -->
        <nav class="grid grid-cols-3 gap-1.5 bg-white border border-[#CBD5E1] rounded-2xl p-1.5 shadow-xs">
          <button
            v-for="tab in tabsDisponibles"
            :key="tab.key"
            type="button"
            class="min-h-[40px] rounded-xl text-xs font-extrabold transition-colors"
            :class="tabActiva === tab.key ? 'bg-[#161E70] text-white' : 'text-[#464651] hover:bg-[#F4F6FA]'"
            @click="tabActiva = tab.key"
          >
            {{ tab.label }}
          </button>
        </nav>

        <!-- SECCIÓN 1: PAUTA -->
        <div v-if="tabActiva === 'PAUTA'" class="flex flex-col gap-3">
          <!-- Tarjeta Medidores de Entrada -->
          <section class="bg-white border border-[#CBD5E1] rounded-2xl p-4 shadow-xs flex flex-col gap-3">
            <h2 class="text-xs font-extrabold uppercase tracking-wider text-[#161E70]">
              Medidores de Entrada
            </h2>
            <div class="grid grid-cols-3 gap-2">
              <div class="flex flex-col gap-1">
                <label class="text-[11px] font-extrabold text-[#0B1C30]">H. Grúa</label>
                <input
                  v-model.number="formMedidoresInicio.horometro_grua_inicio"
                  type="number"
                  step="0.1"
                  :disabled="esCerrada"
                  class="bg-[#F4F6FA] border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl min-h-[46px] px-2.5 text-sm font-bold text-[#0B1C30] outline-none"
                >
              </div>
              <div class="flex flex-col gap-1">
                <label class="text-[11px] font-extrabold text-[#0B1C30]">H. Chasis</label>
                <input
                  v-model.number="formMedidoresInicio.horometro_chasis_inicio"
                  type="number"
                  step="0.1"
                  :disabled="esCerrada"
                  class="bg-[#F4F6FA] border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl min-h-[46px] px-2.5 text-sm font-bold text-[#0B1C30] outline-none"
                >
              </div>
              <div class="flex flex-col gap-1">
                <label class="text-[11px] font-extrabold text-[#0B1C30]">Odómetro</label>
                <input
                  v-model.number="formMedidoresInicio.odometro_inicio"
                  type="number"
                  step="1"
                  :disabled="esCerrada"
                  class="bg-[#F4F6FA] border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl min-h-[46px] px-2.5 text-sm font-bold text-[#0B1C30] outline-none"
                >
              </div>
            </div>
            <button
              v-if="!esCerrada"
              type="button"
              :disabled="guardandoMedidores"
              class="w-full min-h-[46px] rounded-xl bg-[#EEF1FA] border border-[#CBD5E1] text-xs font-extrabold text-[#161E70] disabled:opacity-50"
              @click="guardarMedidoresInicio"
            >
              {{ guardandoMedidores ? 'Guardando...' : 'Guardar Medidores' }}
            </button>
          </section>

          <!-- Tarjeta Recepción Fotográfica 360° -->
          <section class="bg-white border border-[#CBD5E1] rounded-2xl p-4 shadow-xs flex flex-col gap-3">
            <div class="flex items-center justify-between">
              <h2 class="text-xs font-extrabold uppercase tracking-wider text-[#161E70]">
                Recepción Fotográfica 360°
              </h2>
              <span class="text-[11px] font-extrabold text-[#464651]">
                {{ contarFotos360 }} / 4
              </span>
            </div>

            <div class="grid grid-cols-1 gap-3">
              <PhotoSlotV2
                v-for="slot in ranuras360"
                :key="slot.key"
                :model-value="fotos360Slots[slot.key]"
                :label="slot.label"
                :disabled="esCerrada"
                @update:model-value="(val) => onFoto360Update(slot.key, val)"
              />
            </div>
          </section>

          <!-- Tarjeta Checklist de Actividades -->
          <section class="bg-white border border-[#CBD5E1] rounded-2xl p-4 shadow-xs flex flex-col gap-3">
            <div class="flex items-center justify-between">
              <h2 class="text-xs font-extrabold uppercase tracking-wider text-[#161E70]">
                Checklist de Actividades
              </h2>
              <span class="text-[11px] font-extrabold text-[#464651]">
                {{ actividadesCompletadas }} / {{ actividades.length }}
              </span>
            </div>

            <div v-if="actividades.length === 0" class="text-xs font-bold text-[#464651] py-2">
              Esta OTM no tiene actividades de pauta asociadas.
            </div>

            <div
              v-for="act in actividades"
              :key="act.id_actividad"
              class="rounded-2xl border border-[#CBD5E1] bg-[#F4F6FA] p-3 flex flex-col gap-2.5"
            >
              <div class="flex items-start justify-between gap-2">
                <div class="min-w-0">
                  <div class="text-xs font-extrabold text-[#0B1C30]">
                    {{ act.descripcion || act.titulo || act.nombre_actividad }}
                  </div>
                  <div v-if="act.sistema" class="text-[11px] font-semibold text-[#464651]">
                    Sistema: {{ act.sistema }}
                  </div>
                </div>

                <button
                  type="button"
                  :disabled="esCerrada"
                  class="min-h-[36px] px-3 rounded-xl text-[11px] font-extrabold border shrink-0"
                  :class="act.estado === 'COMPLETADA'
                    ? 'bg-[#DCFCE7] border-[#86EFAC] text-[#166534]'
                    : 'bg-white border-[#CBD5E1] text-[#0B1C30]'"
                  @click="toggleActividad(act)"
                >
                  {{ act.estado === 'COMPLETADA' ? 'Completada' : 'Pendiente' }}
                </button>
              </div>

              <!-- Fotos existentes de actividad -->
              <div v-if="Array.isArray(act.fotos) && act.fotos.length > 0" class="flex flex-wrap gap-2">
                <img
                  v-for="(f, idx) in act.fotos"
                  :key="f.id_foto || f.id_doc || idx"
                  :src="resolveBackendUrlV2(f.url || f.id_doc, 'storage')"
                  alt="Evidencia"
                  class="w-16 h-16 rounded-xl object-cover border border-[#CBD5E1]"
                >
              </div>

              <!-- Comentarios existentes -->
              <div v-if="Array.isArray(act.comentarios) && act.comentarios.length > 0" class="flex flex-col gap-1">
                <div
                  v-for="(c, idx) in act.comentarios"
                  :key="c.id_comentario || idx"
                  class="rounded-xl bg-white border border-[#E2E8F0] px-2.5 py-1.5 text-[11px] font-semibold text-[#0B1C30]"
                >
                  {{ c.texto }}
                </div>
              </div>

              <!-- Acciones de actividad -->
              <div v-if="!esCerrada" class="flex items-center gap-2">
                <button
                  type="button"
                  class="min-h-[38px] px-3 rounded-xl bg-white border border-[#CBD5E1] text-[11px] font-extrabold text-[#161E70] inline-flex items-center gap-1"
                  @click="abrirCamaraActividad(act)"
                >
                  <v-icon size="15" color="#161E70">mdi-camera-outline</v-icon>
                  <span>Adjuntar Foto</span>
                </button>

                <button
                  type="button"
                  class="min-h-[38px] px-3 rounded-xl bg-white border border-[#CBD5E1] text-[11px] font-extrabold text-[#0B1C30] inline-flex items-center gap-1"
                  @click="toggleComentario(act.id_actividad)"
                >
                  <v-icon size="15" color="#0B1C30">mdi-comment-text-outline</v-icon>
                  <span>Comentar</span>
                </button>
              </div>

              <!-- Caja comentario -->
              <div v-if="cajaComentarioAbierta[act.id_actividad] && !esCerrada" class="flex items-center gap-2">
                <input
                  v-model="nuevoComentario[act.id_actividad]"
                  type="text"
                  placeholder="Escriba una observación técnica..."
                  class="flex-1 bg-white border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl min-h-[42px] px-3 text-xs font-bold text-[#0B1C30] outline-none"
                >
                <button
                  type="button"
                  class="min-h-[42px] px-3 rounded-xl bg-[#161E70] text-white text-xs font-extrabold"
                  @click="enviarComentario(act)"
                >
                  Enviar
                </button>
              </div>
            </div>
          </section>
        </div>

        <!-- SECCIÓN 2: RECURSOS -->
        <div v-else-if="tabActiva === 'RECURSOS'" class="flex flex-col gap-3">
          <!-- Mano de Obra HH -->
          <section class="bg-white border border-[#CBD5E1] rounded-2xl p-4 shadow-xs flex flex-col gap-3">
            <h2 class="text-xs font-extrabold uppercase tracking-wider text-[#161E70]">
              Mano de Obra (HH)
            </h2>

            <div v-if="listaHh.length === 0" class="text-xs font-bold text-[#464651]">
              Sin registros de horas hombre.
            </div>

            <div
              v-for="(item, idx) in listaHh"
              :key="item.id_hh || idx"
              class="rounded-xl bg-[#F4F6FA] border border-[#CBD5E1] p-3 flex items-center justify-between gap-2"
            >
              <div class="min-w-0">
                <div class="text-xs font-extrabold text-[#0B1C30] truncate">
                  {{ item.nombre_tecnico }}
                </div>
                <div class="text-[11px] font-semibold text-[#464651] truncate">
                  {{ item.descripcion_trabajo }}
                </div>
              </div>
              <span class="px-2.5 py-1 rounded-lg bg-[#EEF1FA] text-[#161E70] text-xs font-extrabold shrink-0">
                {{ Number(item.horas || 0) }} hrs
              </span>
            </div>

            <form v-if="!esCerrada" class="flex flex-col gap-2.5 pt-2 border-t border-[#E2E8F0]" @submit.prevent="guardarHh">
              <div class="flex flex-col gap-1">
                <label class="text-xs font-extrabold text-[#0B1C30]">Técnico *</label>
                <select
                  v-model="formHh.tecnico_nombre"
                  required
                  class="bg-[#F4F6FA] border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl min-h-[46px] px-3 text-sm font-bold text-[#0B1C30] outline-none"
                >
                  <option value="" disabled>Seleccione técnico...</option>
                  <option
                    v-for="t in listaTecnicos"
                    :key="t.id_user"
                    :value="t.nombre_completo || t.name_frst"
                  >
                    {{ t.nombre_completo || t.name_frst }}
                  </option>
                </select>
              </div>

              <div class="grid grid-cols-3 gap-2">
                <div class="col-span-2 flex flex-col gap-1">
                  <label class="text-xs font-extrabold text-[#0B1C30]">Trabajo realizado *</label>
                  <input
                    v-model="formHh.descripcion_trabajo"
                    type="text"
                    required
                    placeholder="Ej: Cambio manguera"
                    class="bg-[#F4F6FA] border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl min-h-[46px] px-3 text-sm font-bold text-[#0B1C30] outline-none"
                  >
                </div>
                <div class="flex flex-col gap-1">
                  <label class="text-xs font-extrabold text-[#0B1C30]">Horas *</label>
                  <input
                    v-model.number="formHh.horas"
                    type="number"
                    step="0.5"
                    min="0.5"
                    required
                    class="bg-[#F4F6FA] border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl min-h-[46px] px-2.5 text-sm font-bold text-[#0B1C30] outline-none"
                  >
                </div>
              </div>

              <button
                type="submit"
                :disabled="guardandoHh"
                class="w-full min-h-[48px] rounded-xl bg-[#161E70] text-white text-xs font-extrabold disabled:opacity-50"
              >
                {{ guardandoHh ? 'Registrando HH...' : 'Registrar Horas Hombre' }}
              </button>
            </form>
          </section>

          <!-- Repuestos e Insumos -->
          <section class="bg-white border border-[#CBD5E1] rounded-2xl p-4 shadow-xs flex flex-col gap-3">
            <h2 class="text-xs font-extrabold uppercase tracking-wider text-[#161E70]">
              Repuestos e Insumos
            </h2>

            <div v-if="listaMateriales.length === 0" class="text-xs font-bold text-[#464651]">
              Sin repuestos cargados en esta OTM.
            </div>

            <div
              v-for="(m, idx) in listaMateriales"
              :key="m.id_material || idx"
              class="rounded-xl bg-[#F4F6FA] border border-[#CBD5E1] p-3 flex items-center justify-between gap-2"
            >
              <div class="min-w-0">
                <div class="text-xs font-extrabold text-[#0B1C30] truncate">
                  {{ m.descripcion_material }}
                </div>
                <div class="text-[11px] font-semibold text-[#464651]">
                  {{ m.origen_insumo || 'WMS' }} • ${{ Number(m.costo_unitario || 0).toLocaleString('es-CL') }}
                </div>
              </div>
              <span class="px-2.5 py-1 rounded-lg bg-[#EEF1FA] text-[#161E70] text-xs font-extrabold shrink-0">
                {{ m.cantidad }} {{ m.unidad_medida || 'UN' }}
              </span>
            </div>

            <div v-if="!esCerrada" class="flex flex-col gap-3 pt-2 border-t border-[#E2E8F0]">
              <div class="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  class="min-h-[40px] rounded-xl text-xs font-extrabold border"
                  :class="modoInsumo === 'wms' ? 'bg-[#161E70] border-[#161E70] text-white' : 'bg-[#F4F6FA] border-[#CBD5E1] text-[#464651]'"
                  @click="modoInsumo = 'wms'"
                >
                  Bodega WMS
                </button>
                <button
                  type="button"
                  class="min-h-[40px] rounded-xl text-xs font-extrabold border"
                  :class="modoInsumo === 'compra' ? 'bg-[#161E70] border-[#161E70] text-white' : 'bg-[#F4F6FA] border-[#CBD5E1] text-[#464651]'"
                  @click="modoInsumo = 'compra'"
                >
                  Compra Directa
                </button>
              </div>

              <!-- Modo WMS -->
              <div v-if="modoInsumo === 'wms'" class="flex flex-col gap-2.5">
                <div class="flex items-center gap-2">
                  <input
                    v-model="busquedaWms"
                    type="text"
                    placeholder="Buscar SKU o nombre de repuesto..."
                    class="flex-1 bg-[#F4F6FA] border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl min-h-[46px] px-3 text-sm font-bold text-[#0B1C30] outline-none"
                    @input="onBuscarWmsInput"
                  >
                  <button
                    type="button"
                    class="min-h-[46px] px-3 rounded-xl bg-white border-2 border-[#CBD5E1] text-xs font-extrabold text-[#161E70] inline-flex items-center gap-1 shrink-0"
                    @click="mostrarScannerSku = true"
                  >
                    <v-icon size="16" color="#161E70">mdi-qrcode-scan</v-icon>
                    <span>Escanear SKU</span>
                  </button>
                </div>

                <div v-if="productosSugeridos.length > 0" class="rounded-xl border border-[#CBD5E1] bg-white divide-y divide-[#E2E8F0] max-h-44 overflow-y-auto">
                  <button
                    v-for="p in productosSugeridos"
                    :key="p.id || p.id_producto"
                    type="button"
                    class="w-full text-left px-3 py-2 text-xs hover:bg-[#F4F6FA]"
                    @click="seleccionarProductoWms(p)"
                  >
                    <div class="font-extrabold text-[#0B1C30]">{{ p.nombre }}</div>
                    <div class="text-[11px] font-semibold text-[#464651]">
                      SKU: {{ p.sku }} • Stock: {{ p.stock_disponible ?? p.stock_fisico ?? 0 }}
                    </div>
                  </button>
                </div>

                <div v-if="productoWmsSeleccionado" class="rounded-xl bg-[#EEF1FA] border border-[#CBD5E1] p-2.5 text-xs font-bold text-[#161E70]">
                  Seleccionado: {{ productoWmsSeleccionado.nombre }} [{{ productoWmsSeleccionado.sku }}]
                </div>

                <div class="flex items-center gap-2">
                  <input
                    v-model.number="cantidadWms"
                    type="number"
                    min="0.1"
                    step="0.1"
                    placeholder="Cantidad"
                    class="w-28 bg-[#F4F6FA] border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl min-h-[46px] px-3 text-sm font-bold text-[#0B1C30] outline-none"
                  >
                  <button
                    type="button"
                    :disabled="guardandoMaterial || !productoWmsSeleccionado"
                    class="flex-1 min-h-[48px] rounded-xl bg-[#161E70] text-white text-xs font-extrabold disabled:opacity-50"
                    @click="agregarMaterialWms"
                  >
                    {{ guardandoMaterial ? 'Agregando...' : 'Agregar Repuesto WMS' }}
                  </button>
                </div>
              </div>

              <!-- Modo Compra Directa -->
              <form v-else class="flex flex-col gap-2.5" @submit.prevent="agregarMaterialCompra">
                <input
                  v-model="formCompra.descripcion"
                  type="text"
                  required
                  placeholder="Descripción del repuesto/insumo *"
                  class="bg-[#F4F6FA] border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl min-h-[46px] px-3 text-sm font-bold text-[#0B1C30] outline-none"
                >
                <div class="grid grid-cols-3 gap-2">
                  <input
                    v-model.number="formCompra.cantidad"
                    type="number"
                    min="0.1"
                    step="0.1"
                    required
                    placeholder="Cant."
                    class="bg-[#F4F6FA] border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl min-h-[46px] px-2.5 text-sm font-bold text-[#0B1C30] outline-none"
                  >
                  <input
                    v-model="formCompra.unidad"
                    type="text"
                    placeholder="UN"
                    class="bg-[#F4F6FA] border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl min-h-[46px] px-2.5 text-sm font-bold text-[#0B1C30] outline-none"
                  >
                  <input
                    v-model.number="formCompra.costo_unitario"
                    type="number"
                    min="0"
                    placeholder="Costo $"
                    class="bg-[#F4F6FA] border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl min-h-[46px] px-2.5 text-sm font-bold text-[#0B1C30] outline-none"
                  >
                </div>
                <input
                  v-model="formCompra.numero_documento_compra"
                  type="text"
                  placeholder="N° Boleta / Factura (Opcional)"
                  class="bg-[#F4F6FA] border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl min-h-[46px] px-3 text-sm font-bold text-[#0B1C30] outline-none"
                >
                <button
                  type="submit"
                  :disabled="guardandoMaterial"
                  class="w-full min-h-[48px] rounded-xl bg-[#161E70] text-white text-xs font-extrabold disabled:opacity-50"
                >
                  {{ guardandoMaterial ? 'Registrando...' : 'Registrar Compra Directa' }}
                </button>
              </form>
            </div>
          </section>
        </div>

        <!-- SECCIÓN 3: HALLAZGOS -->
        <div v-else class="flex flex-col gap-3">
          <section class="bg-white border border-[#CBD5E1] rounded-2xl p-4 shadow-xs flex flex-col gap-3">
            <h2 class="text-xs font-extrabold uppercase tracking-wider text-[#161E70]">
              Hallazgos C1–C4
            </h2>

            <div v-if="listaHallazgos.length === 0" class="text-xs font-bold text-[#464651]">
              No hay hallazgos registrados en esta OTM.
            </div>

            <div
              v-for="h in listaHallazgos"
              :key="h.id_hallazgo"
              class="rounded-2xl border border-[#CBD5E1] bg-[#F4F6FA] p-3 flex flex-col gap-2"
            >
              <div class="flex items-center justify-between gap-2">
                <div class="flex items-center gap-1.5">
                  <span
                    class="px-2 py-0.5 rounded-full text-[10px] font-extrabold border"
                    :class="criticidadBadgeClass(h.criticidad)"
                  >
                    {{ h.criticidad }}
                  </span>
                  <span class="text-xs font-extrabold text-[#0B1C30]">
                    {{ h.sistema }} • {{ h.componente }}
                  </span>
                </div>
                <span class="text-[10px] font-extrabold text-[#464651]">
                  {{ h.estado || 'ABIERTO' }}
                </span>
              </div>

              <p class="text-xs font-semibold text-[#464651]">
                {{ h.descripcion }}
              </p>

              <button
                v-if="!esCerrada && h.estado !== 'RESUELTO' && h.estado !== 'CERRADO'"
                type="button"
                class="min-h-[38px] px-3 rounded-xl bg-[#161E70] text-white text-xs font-extrabold self-start"
                @click="abrirModalResolverHallazgo(h)"
              >
                Resolver
              </button>
            </div>
          </section>

          <!-- Nuevo Hallazgo -->
          <section v-if="!esCerrada" class="bg-white border border-[#CBD5E1] rounded-2xl p-4 shadow-xs flex flex-col gap-3">
            <h2 class="text-xs font-extrabold uppercase tracking-wider text-[#991B1B]">
              Registrar Nuevo Hallazgo
            </h2>

            <form class="flex flex-col gap-2.5" @submit.prevent="guardarHallazgo">
              <div class="grid grid-cols-2 gap-2">
                <div class="flex flex-col gap-1">
                  <label class="text-xs font-extrabold text-[#0B1C30]">Criticidad</label>
                  <select
                    v-model="formHallazgo.criticidad"
                    class="bg-[#F4F6FA] border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl min-h-[46px] px-3 text-sm font-bold text-[#0B1C30] outline-none"
                  >
                    <option value="C1">C1 - Crítico</option>
                    <option value="C2">C2 - Alto</option>
                    <option value="C3">C3 - Medio</option>
                    <option value="C4">C4 - Leve</option>
                  </select>
                </div>
                <div class="flex flex-col gap-1">
                  <label class="text-xs font-extrabold text-[#0B1C30]">Sistema</label>
                  <select
                    v-model="formHallazgo.sistema"
                    class="bg-[#F4F6FA] border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl min-h-[46px] px-3 text-sm font-bold text-[#0B1C30] outline-none"
                  >
                    <option value="HID">HID</option>
                    <option value="ELEC">ELEC</option>
                    <option value="EST">EST</option>
                    <option value="MOT">MOT</option>
                    <option value="NEUM">NEUM</option>
                  </select>
                </div>
              </div>

              <input
                v-model="formHallazgo.componente"
                type="text"
                required
                placeholder="Componente afectado *"
                class="bg-[#F4F6FA] border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl min-h-[46px] px-3 text-sm font-bold text-[#0B1C30] outline-none"
              >

              <textarea
                v-model="formHallazgo.descripcion"
                rows="2"
                required
                placeholder="Descripción de la anomalía *"
                class="bg-[#F4F6FA] border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl p-3 text-sm font-bold text-[#0B1C30] outline-none"
              />

              <label class="inline-flex items-center gap-2 text-xs font-extrabold text-[#0B1C30]">
                <input v-model="formHallazgo.afecta_izaje" type="checkbox" class="w-4 h-4 accent-[#161E70]">
                <span>Afecta seguridad de izaje</span>
              </label>

              <PhotoSlotV2
                v-model="fotoHallazgoSlot"
                label="Fotografía del Hallazgo (Opcional)"
              />

              <button
                type="submit"
                :disabled="guardandoHallazgo"
                class="w-full min-h-[48px] rounded-xl bg-[#FEE2E2] border border-[#FCA5A5] text-[#991B1B] text-xs font-extrabold disabled:opacity-50"
              >
                {{ guardandoHallazgo ? 'Guardando...' : 'Registrar Hallazgo' }}
              </button>
            </form>
          </section>
        </div>
      </template>
    </div>

    <!-- Pie sticky Stitch Light: Cerrar y Liberar Equipo -->
    <footer
      v-if="otDetalle && !esCerrada"
      class="fixed bottom-0 inset-x-0 z-30 bg-white border-t-2 border-[#CBD5E1] px-4 py-3 pb-safe"
    >
      <div class="max-w-md mx-auto">
        <button
          type="button"
          class="w-full min-h-[48px] rounded-xl bg-[#161E70] text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-sm active:scale-[0.99]"
          @click="abrirModalCierre"
        >
          <v-icon size="18" color="#FFFFFF">mdi-check-decagram-outline</v-icon>
          <span>Cerrar y Liberar Equipo</span>
        </button>
      </div>
    </footer>

    <!-- MODAL RESOLVER HALLAZGO -->
    <Teleport to="body">
      <div
        v-if="mostrarModalResolver"
        class="fixed inset-0 z-[9990] bg-[#0B1C30]/50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      >
        <div class="w-full max-w-md max-h-[92vh] bg-[#F4F6FA] rounded-t-3xl sm:rounded-2xl border border-[#CBD5E1] flex flex-col overflow-hidden">
          <header class="bg-white border-b border-[#CBD5E1] px-4 py-3 flex items-center justify-between">
            <h2 class="text-sm font-extrabold text-[#0B1C30]">
              Resolver Hallazgo {{ hallazgoObjetivo?.criticidad }}
            </h2>
            <button
              type="button"
              class="min-h-[36px] px-2.5 rounded-xl bg-[#F4F6FA] border border-[#CBD5E1] text-xs font-extrabold text-[#0B1C30]"
              @click="mostrarModalResolver = false"
            >
              Cerrar
            </button>
          </header>

          <form class="flex-1 overflow-y-auto p-4 flex flex-col gap-3" @submit.prevent="submitResolverHallazgo">
            <div v-if="errorModalResolver" class="rounded-xl bg-[#FEE2E2] border border-[#FCA5A5] px-3 py-2 text-xs font-extrabold text-[#991B1B]">
              {{ errorModalResolver }}
            </div>

            <div class="flex flex-col gap-1">
              <label class="text-xs font-extrabold text-[#0B1C30]">Decisión</label>
              <select
                v-model="formResolver.decision"
                class="bg-white border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl min-h-[46px] px-3 text-sm font-bold text-[#0B1C30] outline-none"
              >
                <option value="RESUELTO_EN_OT">RESUELTO EN OT</option>
                <option value="PROGRAMADO_PROXIMA_OT">PROGRAMADO PRÓXIMA OT</option>
                <option value="NO_APLICA">NO APLICA</option>
              </select>
            </div>

            <div class="flex flex-col gap-1">
              <label class="text-xs font-extrabold text-[#0B1C30]">Solución Aplicada *</label>
              <textarea
                v-model="formResolver.solucion_aplicada"
                rows="3"
                required
                placeholder="Detalle la solución aplicada..."
                class="bg-white border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl p-3 text-sm font-bold text-[#0B1C30] outline-none"
              />
            </div>

            <PhotoSlotV2
              v-model="fotoResolverSlot"
              label="Evidencia de Cierre (Opcional)"
            />

            <button
              type="submit"
              :disabled="guardandoResolver"
              class="w-full min-h-[48px] rounded-xl bg-[#161E70] text-white text-sm font-extrabold disabled:opacity-50"
            >
              {{ guardandoResolver ? 'Guardando...' : 'Confirmar Resolución' }}
            </button>
          </form>
        </div>
      </div>
    </Teleport>

    <!-- MODAL CIERRE OTM (CERO PIN FES) -->
    <Teleport to="body">
      <div
        v-if="mostrarModalCierre"
        class="fixed inset-0 z-[9990] bg-[#0B1C30]/50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      >
        <div class="w-full max-w-md max-h-[92vh] bg-[#F4F6FA] rounded-t-3xl sm:rounded-2xl border border-[#CBD5E1] flex flex-col overflow-hidden">
          <header class="bg-white border-b border-[#CBD5E1] px-4 py-3 flex items-center justify-between">
            <h2 class="text-sm font-extrabold text-[#0B1C30]">
              Cerrar y Liberar Equipo
            </h2>
            <button
              type="button"
              class="min-h-[36px] px-2.5 rounded-xl bg-[#F4F6FA] border border-[#CBD5E1] text-xs font-extrabold text-[#0B1C30]"
              @click="mostrarModalCierre = false"
            >
              Cerrar
            </button>
          </header>

          <form class="flex-1 overflow-y-auto p-4 flex flex-col gap-3" @submit.prevent="submitCierreOt">
            <div v-if="errorModalCierre" class="rounded-xl bg-[#FEE2E2] border border-[#FCA5A5] px-3 py-2 text-xs font-extrabold text-[#991B1B]">
              {{ errorModalCierre }}
            </div>

            <div class="grid grid-cols-3 gap-2">
              <div class="flex flex-col gap-1">
                <label class="text-[11px] font-extrabold text-[#0B1C30]">H. Grúa Cierre</label>
                <input
                  v-model.number="formCierre.horometro_grua_cierre"
                  type="number"
                  step="0.1"
                  required
                  class="bg-white border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl min-h-[46px] px-2.5 text-sm font-bold text-[#0B1C30] outline-none"
                >
              </div>
              <div class="flex flex-col gap-1">
                <label class="text-[11px] font-extrabold text-[#0B1C30]">H. Chasis Cierre</label>
                <input
                  v-model.number="formCierre.horometro_chasis_cierre"
                  type="number"
                  step="0.1"
                  class="bg-white border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl min-h-[46px] px-2.5 text-sm font-bold text-[#0B1C30] outline-none"
                >
              </div>
              <div class="flex flex-col gap-1">
                <label class="text-[11px] font-extrabold text-[#0B1C30]">Odómetro Cierre</label>
                <input
                  v-model.number="formCierre.odometro_cierre"
                  type="number"
                  step="1"
                  class="bg-white border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl min-h-[46px] px-2.5 text-sm font-bold text-[#0B1C30] outline-none"
                >
              </div>
            </div>

            <div class="flex flex-col gap-1">
              <label class="text-xs font-extrabold text-[#0B1C30]">Estado Resultante del Equipo</label>
              <select
                v-model="formCierre.estado_equipo_resultante"
                class="bg-white border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl min-h-[46px] px-3 text-sm font-bold text-[#0B1C30] outline-none"
              >
                <option value="OPERATIVO">OPERATIVO</option>
                <option value="OPERATIVO_CON_OBSERVACIONES">OPERATIVO_CON_OBSERVACIONES</option>
                <option value="FUERA_DE_SERVICIO">FUERA_DE_SERVICIO</option>
              </select>
            </div>

            <label class="inline-flex items-center gap-2 text-xs font-extrabold text-[#0B1C30]">
              <input v-model="formCierre.checklist_liberacion_ok" type="checkbox" class="w-4 h-4 accent-[#161E70]">
              <span>Checklist de liberación y pruebas OK</span>
            </label>

            <div class="flex flex-col gap-1">
              <label class="text-xs font-extrabold text-[#0B1C30]">Observación Final *</label>
              <textarea
                v-model="formCierre.observacion_final"
                rows="3"
                required
                class="bg-white border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl p-3 text-sm font-bold text-[#0B1C30] outline-none"
              />
            </div>

            <button
              type="submit"
              :disabled="guardandoCierre"
              class="w-full min-h-[48px] rounded-xl bg-[#161E70] text-white text-sm font-extrabold disabled:opacity-50"
            >
              {{ guardandoCierre ? 'Cerrando OTM...' : 'Confirmar Cierre y Liberación' }}
            </button>
          </form>
        </div>
      </div>
    </Teleport>

    <!-- CÁMARA DEDICADA PARA ACTIVIDAD -->
    <CameraModalV2
      v-model="mostrarCamaraActividad"
      title="Evidencia de Actividad"
      @captured="onFotoActividadCapturada"
    />

    <!-- ESCÁNER QR/SKU PARA REPUESTOS -->
    <QrScannerModalV2
      v-model="mostrarScannerSku"
      titulo="Escanear SKU de Repuesto"
      subtitulo="Enfoque el código de barras o QR del repuesto"
      @scan="onQrSkuScan"
    />
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import api from '@/services/api'
import PhotoSlotV2 from '@/components/v2/PhotoSlotV2.vue'
import CameraModalV2 from '@/components/v2/CameraModalV2.vue'
import QrScannerModalV2 from '@/components/v2/QrScannerModalV2.vue'
import { comprimirImagenABlob, subirFotoAStorage } from '@/utils/pwaStorageHelper'
import { getUserIdFromStorage, resolveBackendUrlV2 } from '@/services/pwaV2Service'

const route = useRoute()
const router = useRouter()

const idOt = computed(() => route.params.id)
const cargando = ref(true)
const otDetalle = ref(null)
const listaTecnicos = ref([])

const feedbackError = ref('')
const feedbackSuccess = ref('')

const tabActiva = ref('PAUTA')
const tabsDisponibles = [
  { key: 'PAUTA', label: 'Pauta' },
  { key: 'RECURSOS', label: 'Recursos' },
  { key: 'HALLAZGOS', label: 'Hallazgos' }
]

const otInfo = computed(() => otDetalle.value?.ot || {})
const esCerrada = computed(() => otInfo.value?.estado === 'CERRADA')
const actividades = computed(() => otDetalle.value?.actividades || [])
const actividadesCompletadas = computed(() => actividades.value.filter((a) => a.estado === 'COMPLETADA').length)
const listaHh = computed(() => otDetalle.value?.hh || [])
const listaMateriales = computed(() => otDetalle.value?.repuestos || otDetalle.value?.materiales || [])
const listaHallazgos = computed(() => otDetalle.value?.hallazgos || [])

// Medidores de Entrada
const guardandoMedidores = ref(false)
const formMedidoresInicio = ref({
  horometro_grua_inicio: 0,
  horometro_chasis_inicio: 0,
  odometro_inicio: 0
})

// Fotos 360°
const ranuras360 = [
  { key: 'frontal', label: '1. Frontal / Cabina' },
  { key: 'posterior', label: '2. Posterior' },
  { key: 'lateral_izq', label: '3. Lateral Izquierdo' },
  { key: 'lateral_der', label: '4. Lateral Derecho' }
]
const fotos360Slots = ref({
  frontal: { blob: null, previewUrl: '', id_doc: null },
  posterior: { blob: null, previewUrl: '', id_doc: null },
  lateral_izq: { blob: null, previewUrl: '', id_doc: null },
  lateral_der: { blob: null, previewUrl: '', id_doc: null }
})

const contarFotos360 = computed(() => {
  return Object.values(fotos360Slots.value).filter((s) => s && (s.blob || s.previewUrl || s.id_doc)).length
})

// Actividades: cámara y comentarios
const mostrarCamaraActividad = ref(false)
const actividadFotoObjetivo = ref(null)
const cajaComentarioAbierta = ref({})
const nuevoComentario = ref({})

// Recursos: HH
const guardandoHh = ref(false)
const formHh = ref({
  tecnico_nombre: '',
  descripcion_trabajo: '',
  horas: 1.0
})

// Recursos: Materiales
const modoInsumo = ref('wms')
const busquedaWms = ref('')
const productosSugeridos = ref([])
const productoWmsSeleccionado = ref(null)
const cantidadWms = ref(1)
const guardandoMaterial = ref(false)
const mostrarScannerSku = ref(false)
let timerDebounceWms = null

const formCompra = ref({
  descripcion: '',
  cantidad: 1,
  unidad: 'UN',
  costo_unitario: 0,
  numero_documento_compra: ''
})

// Hallazgos
const guardandoHallazgo = ref(false)
const fotoHallazgoSlot = ref({ blob: null, previewUrl: '', id_doc: null })
const formHallazgo = ref({
  criticidad: 'C3',
  sistema: 'HID',
  componente: '',
  descripcion: '',
  afecta_izaje: false
})

// Resolver Hallazgo
const mostrarModalResolver = ref(false)
const hallazgoObjetivo = ref(null)
const guardandoResolver = ref(false)
const errorModalResolver = ref('')
const fotoResolverSlot = ref({ blob: null, previewUrl: '', id_doc: null })
const formResolver = ref({
  decision: 'RESUELTO_EN_OT',
  solucion_aplicada: ''
})

// Cierre OTM (Cero PIN FES)
const mostrarModalCierre = ref(false)
const guardandoCierre = ref(false)
const errorModalCierre = ref('')
const formCierre = ref({
  horometro_grua_cierre: 0,
  horometro_chasis_cierre: 0,
  odometro_cierre: 0,
  estado_equipo_resultante: 'OPERATIVO',
  checklist_liberacion_ok: true,
  observacion_final: 'Mantenimiento completado y equipo probado.'
})

function volverATaller () {
  router.push('/v2/taller')
}

function criticidadBadgeClass (c) {
  if (c === 'C1') return 'bg-[#FEE2E2] text-[#991B1B] border-[#FCA5A5]'
  if (c === 'C2') return 'bg-[#FEF3C7] text-[#92400E] border-[#FCD34D]'
  return 'bg-[#EEF1FA] text-[#161E70] border-[#CBD5E1]'
}

async function cargarDetalleOt () {
  cargando.value = true
  feedbackError.value = ''
  try {
    const [resOt, resTec] = await Promise.all([
      api.get(`/mantenimiento/ots/${idOt.value}`),
      api.get('/mantenimiento/tecnicos').catch(() => ({ data: { data: [] } }))
    ])

    listaTecnicos.value = Array.isArray(resTec.data?.data) ? resTec.data.data : []

    if (resOt.data?.data) {
      otDetalle.value = resOt.data.data
      const ot = resOt.data.data.ot || {}
      const hGrua = Number(ot.horometro_grua_inicio || ot.horometro_inicio || 0)
      const hChasis = Number(ot.horometro_chasis_inicio || 0)
      const odo = Number(ot.odometro_inicio || 0)

      formMedidoresInicio.value = {
        horometro_grua_inicio: hGrua,
        horometro_chasis_inicio: hChasis,
        odometro_inicio: odo
      }

      formCierre.value.horometro_grua_cierre = Number(ot.horometro_grua_cierre || hGrua)
      formCierre.value.horometro_chasis_cierre = Number(ot.horometro_chasis_cierre || hChasis)
      formCierre.value.odometro_cierre = Number(ot.odometro_cierre || odo)

      let raw360 = ot.fotos_recepcion_360
      if (typeof raw360 === 'string') {
        try {
          raw360 = JSON.parse(raw360)
        } catch {
          raw360 = {}
        }
      }
      const nextSlots = {
        frontal: { blob: null, previewUrl: '', id_doc: null },
        posterior: { blob: null, previewUrl: '', id_doc: null },
        lateral_izq: { blob: null, previewUrl: '', id_doc: null },
        lateral_der: { blob: null, previewUrl: '', id_doc: null }
      }
      if (raw360 && typeof raw360 === 'object') {
        for (const slot of ranuras360) {
          const entry = raw360[slot.key]
          if (entry && (entry.id_doc || entry.url)) {
            nextSlots[slot.key] = {
              blob: null,
              previewUrl: resolveBackendUrlV2(entry.url || entry.id_doc, 'storage'),
              id_doc: entry.id_doc || null
            }
          }
        }
      }
      fotos360Slots.value = nextSlots
    }
  } catch (err) {
    feedbackError.value = err.response?.data?.error || err.message || 'Error al cargar detalle de OTM'
  } finally {
    cargando.value = false
  }
}

async function guardarMedidoresInicio () {
  guardandoMedidores.value = true
  feedbackError.value = ''
  feedbackSuccess.value = ''
  try {
    await api.put(`/mantenimiento/ots/${idOt.value}/medidores-inicio`, formMedidoresInicio.value)
    feedbackSuccess.value = 'Medidores de entrada guardados correctamente.'
    await cargarDetalleOt()
  } catch (err) {
    feedbackError.value = err.response?.data?.error || err.message || 'Error al guardar medidores'
  } finally {
    guardandoMedidores.value = false
  }
}

async function onFoto360Update (slotKey, newVal) {
  fotos360Slots.value[slotKey] = newVal
  feedbackError.value = ''
  try {
    if (newVal?.blob instanceof Blob) {
      const idDoc = await subirFotoAStorage(newVal.blob, {
        modulo: 'mantenimiento',
        tipo_doc: `FOTO_360_${slotKey.toUpperCase()}`,
        name_doc_orig: `360_${slotKey}_${Date.now()}.jpg`
      })
      if (idDoc) {
        await api.post(`/mantenimiento/ots/${idOt.value}/fotos-360`, {
          posicion: slotKey,
          id_doc: idDoc,
          url: `/api/v1/storage/view/${idDoc}`
        })
        fotos360Slots.value[slotKey] = {
          blob: null,
          previewUrl: resolveBackendUrlV2(idDoc, 'storage'),
          id_doc: idDoc
        }
      }
    } else if (!newVal?.blob && !newVal?.previewUrl && !newVal?.id_doc) {
      await api.delete(`/mantenimiento/ots/${idOt.value}/fotos-360/${slotKey}`)
    }
  } catch (err) {
    feedbackError.value = err.response?.data?.error || err.message || 'Error al sincronizar foto 360°'
  }
}

async function toggleActividad (act) {
  const previo = act.estado
  const nuevoEstado = act.estado === 'COMPLETADA' ? 'PENDIENTE' : 'COMPLETADA'
  act.estado = nuevoEstado
  try {
    await api.put(`/mantenimiento/actividades/${act.id_actividad}/estado`, {
      estado: nuevoEstado,
      observacion_tecnico: 'Marcado desde Taller PWA V2'
    })
  } catch (err) {
    act.estado = previo
    feedbackError.value = err.response?.data?.error || err.message || 'Error al actualizar actividad'
  }
}

function abrirCamaraActividad (act) {
  actividadFotoObjetivo.value = act
  mostrarCamaraActividad.value = true
}

async function onFotoActividadCapturada (rawSource) {
  const act = actividadFotoObjetivo.value
  actividadFotoObjetivo.value = null
  if (!act || !rawSource) return
  try {
    const blob = await comprimirImagenABlob(rawSource, 1024, 0.72)
    if (!blob) return
    const idDoc = await subirFotoAStorage(blob, {
      modulo: 'mantenimiento',
      tipo_doc: 'EVIDENCIA_MNT',
      name_doc_orig: `act_${act.id_actividad}_${Date.now()}.jpg`
    })
    if (idDoc) {
      const res = await api.post(`/mantenimiento/actividades/${act.id_actividad}/fotos`, {
        id_doc: idDoc,
        url: `/api/v1/storage/view/${idDoc}`,
        descripcion: 'Evidencia Taller V2'
      })
      if (!act.fotos) act.fotos = []
      act.fotos.push(res.data?.data?.foto || { id_doc: idDoc, url: `/api/v1/storage/view/${idDoc}` })
    }
  } catch (err) {
    feedbackError.value = err.response?.data?.error || err.message || 'Error al adjuntar fotografía'
  }
}

function toggleComentario (idAct) {
  cajaComentarioAbierta.value[idAct] = !cajaComentarioAbierta.value[idAct]
}

async function enviarComentario (act) {
  const texto = String(nuevoComentario.value[act.id_actividad] || '').trim()
  if (!texto) return
  try {
    const res = await api.post(`/mantenimiento/actividades/${act.id_actividad}/comentarios`, { texto })
    if (!act.comentarios) act.comentarios = []
    act.comentarios.push(res.data?.data?.comentario || { texto })
    nuevoComentario.value[act.id_actividad] = ''
    cajaComentarioAbierta.value[act.id_actividad] = false
  } catch (err) {
    feedbackError.value = err.response?.data?.error || err.message || 'Error al enviar comentario'
  }
}

async function guardarHh () {
  if (!formHh.value.tecnico_nombre || !formHh.value.descripcion_trabajo.trim()) {
    feedbackError.value = 'Complete técnico y descripción del trabajo.'
    return
  }
  guardandoHh.value = true
  feedbackError.value = ''
  try {
    await api.post(`/mantenimiento/ots/${idOt.value}/hh`, {
      nombre_tecnico: formHh.value.tecnico_nombre,
      descripcion_trabajo: formHh.value.descripcion_trabajo.trim(),
      horas: Number(formHh.value.horas)
    })
    formHh.value = { tecnico_nombre: '', descripcion_trabajo: '', horas: 1.0 }
    feedbackSuccess.value = 'Horas hombre registradas.'
    await cargarDetalleOt()
  } catch (err) {
    feedbackError.value = err.response?.data?.error || err.message || 'Error al registrar HH'
  } finally {
    guardandoHh.value = false
  }
}

function onBuscarWmsInput () {
  clearTimeout(timerDebounceWms)
  timerDebounceWms = setTimeout(async () => {
    const q = busquedaWms.value.trim()
    if (!q) {
      productosSugeridos.value = []
      return
    }
    try {
      const res = await api.get(`/inventario/productos?search=${encodeURIComponent(q)}`)
      const data = res.data?.data || res.data || []
      productosSugeridos.value = Array.isArray(data) ? data : []
    } catch {
      productosSugeridos.value = []
    }
  }, 250)
}

function seleccionarProductoWms (prod) {
  productoWmsSeleccionado.value = prod
  busquedaWms.value = `${prod.sku} - ${prod.nombre}`
  productosSugeridos.value = []
}

async function onQrSkuScan (codigoRaw) {
  const raw = String(codigoRaw || '').trim()
  if (!raw) return
  const skuBusqueda = raw.replace('GSP:SKU:', '').replace('GSP:LOT:', '').split(':')[0].trim()
  try {
    const res = await api.get(`/inventario/productos?search=${encodeURIComponent(skuBusqueda)}`)
    const prods = res.data?.data || []
    if (prods.length > 0) {
      seleccionarProductoWms(prods[0])
      feedbackSuccess.value = `Repuesto ${prods[0].sku} cargado desde WMS.`
    } else {
      feedbackError.value = `Código ${skuBusqueda} no encontrado en catálogo WMS.`
    }
  } catch (err) {
    feedbackError.value = err.response?.data?.error || err.message || 'Error al buscar SKU escaneado'
  }
}

async function agregarMaterialWms () {
  const prod = productoWmsSeleccionado.value
  const cant = Number(cantidadWms.value)
  if (!prod || !cant || cant <= 0) {
    feedbackError.value = 'Seleccione un repuesto e indique una cantidad mayor a 0.'
    return
  }
  guardandoMaterial.value = true
  feedbackError.value = ''
  try {
    await api.post(`/mantenimiento/ots/${idOt.value}/materiales`, {
      id_producto: prod.id || prod.id_producto,
      descripcion_material: `${prod.nombre} [${prod.sku}]`,
      cantidad: cant,
      unidad_medida: prod.uom || prod.unidad_medida_base || 'UN',
      costo_unitario: Number(prod.costo_pmp_vigente || prod.pmp || 0),
      origen_insumo: 'BODEGA_WMS',
      sku: prod.sku
    })
    productoWmsSeleccionado.value = null
    busquedaWms.value = ''
    cantidadWms.value = 1
    feedbackSuccess.value = 'Repuesto WMS agregado a la OTM.'
    await cargarDetalleOt()
  } catch (err) {
    feedbackError.value = err.response?.data?.error || err.message || 'Error al agregar repuesto WMS'
  } finally {
    guardandoMaterial.value = false
  }
}

async function agregarMaterialCompra () {
  if (!formCompra.value.descripcion.trim() || Number(formCompra.value.cantidad) <= 0) {
    feedbackError.value = 'Complete descripción y cantidad válida.'
    return
  }
  guardandoMaterial.value = true
  feedbackError.value = ''
  try {
    await api.post(`/mantenimiento/ots/${idOt.value}/materiales`, {
      descripcion_material: formCompra.value.descripcion.trim(),
      cantidad: Number(formCompra.value.cantidad),
      unidad_medida: formCompra.value.unidad || 'UN',
      costo_unitario: Number(formCompra.value.costo_unitario || 0),
      origen_insumo: 'COMPRA_DIRECTA',
      numero_documento_compra: formCompra.value.numero_documento_compra?.trim() || null,
      proveedor_o_documento: formCompra.value.numero_documento_compra?.trim() || null
    })
    formCompra.value = { descripcion: '', cantidad: 1, unidad: 'UN', costo_unitario: 0, numero_documento_compra: '' }
    feedbackSuccess.value = 'Compra directa registrada en la OTM.'
    await cargarDetalleOt()
  } catch (err) {
    feedbackError.value = err.response?.data?.error || err.message || 'Error al registrar compra'
  } finally {
    guardandoMaterial.value = false
  }
}

async function guardarHallazgo () {
  if (!formHallazgo.value.componente.trim() || !formHallazgo.value.descripcion.trim()) {
    feedbackError.value = 'Complete componente y descripción del hallazgo.'
    return
  }
  guardandoHallazgo.value = true
  feedbackError.value = ''
  try {
    let fotos = []
    if (fotoHallazgoSlot.value?.blob instanceof Blob) {
      const idDoc = await subirFotoAStorage(fotoHallazgoSlot.value.blob, {
        modulo: 'mantenimiento',
        tipo_doc: 'HALLAZGO_EVIDENCIA',
        name_doc_orig: `hallazgo_${Date.now()}.jpg`
      })
      if (idDoc) {
        fotos = [{ id_doc: idDoc, url: resolveBackendUrlV2(idDoc, 'storage') }]
      }
    }

    await api.post('/mantenimiento/hallazgos', {
      id_ot: idOt.value,
      id_equipo: otInfo.value.id_equipo,
      criticidad: formHallazgo.value.criticidad,
      sistema: formHallazgo.value.sistema,
      componente: formHallazgo.value.componente.trim(),
      descripcion: formHallazgo.value.descripcion.trim(),
      afecta_izaje: Boolean(formHallazgo.value.afecta_izaje),
      fotos,
      id_user: getUserIdFromStorage()
    })
    formHallazgo.value = { criticidad: 'C3', sistema: 'HID', componente: '', descripcion: '', afecta_izaje: false }
    fotoHallazgoSlot.value = { blob: null, previewUrl: '', id_doc: null }
    feedbackSuccess.value = 'Hallazgo registrado correctamente.'
    await cargarDetalleOt()
  } catch (err) {
    feedbackError.value = err.response?.data?.error || err.message || 'Error al registrar hallazgo'
  } finally {
    guardandoHallazgo.value = false
  }
}

function abrirModalResolverHallazgo (h) {
  hallazgoObjetivo.value = h
  errorModalResolver.value = ''
  fotoResolverSlot.value = { blob: null, previewUrl: '', id_doc: null }
  formResolver.value = {
    decision: h.decision || 'RESUELTO_EN_OT',
    solucion_aplicada: h.solucion_aplicada || ''
  }
  mostrarModalResolver.value = true
}

async function submitResolverHallazgo () {
  errorModalResolver.value = ''
  if (!formResolver.value.solucion_aplicada.trim()) {
    errorModalResolver.value = 'Ingrese la solución aplicada.'
    return
  }
  const h = hallazgoObjetivo.value
  if (!h?.id_hallazgo) return
  guardandoResolver.value = true
  try {
    let fotosCierre = []
    if (fotoResolverSlot.value?.blob instanceof Blob) {
      const idDoc = await subirFotoAStorage(fotoResolverSlot.value.blob, {
        modulo: 'mantenimiento',
        tipo_doc: 'HALLAZGO_RESOLUCION',
        name_doc_orig: `resolucion_${Date.now()}.jpg`
      })
      if (idDoc) {
        fotosCierre = [{ id_doc: idDoc, url: resolveBackendUrlV2(idDoc, 'storage') }]
      }
    }

    await api.put(`/mantenimiento/hallazgos/${h.id_hallazgo}/resolver`, {
      decision: formResolver.value.decision,
      solucion_aplicada: formResolver.value.solucion_aplicada.trim(),
      fotos_cierre: fotosCierre,
      id_user_cierra: getUserIdFromStorage()
    })
    mostrarModalResolver.value = false
    feedbackSuccess.value = 'Hallazgo resuelto correctamente.'
    await cargarDetalleOt()
  } catch (err) {
    errorModalResolver.value = err.response?.data?.error || err.message || 'Error al resolver hallazgo'
  } finally {
    guardandoResolver.value = false
  }
}

function abrirModalCierre () {
  errorModalCierre.value = ''
  mostrarModalCierre.value = true
}

async function submitCierreOt () {
  errorModalCierre.value = ''
  const hGruaInicio = Number(formMedidoresInicio.value.horometro_grua_inicio || 0)
  const hGruaCierre = Number(formCierre.value.horometro_grua_cierre || 0)
  if (hGruaCierre < hGruaInicio) {
    errorModalCierre.value = `El horómetro de grúa al cierre (${hGruaCierre}) no puede ser menor al de inicio (${hGruaInicio}).`
    return
  }

  const hChasisCierre = Number(formCierre.value.horometro_chasis_cierre || 0)
  const odoCierre = Number(formCierre.value.odometro_cierre || 0)

  guardandoCierre.value = true
  try {
    const res = await api.post(`/mantenimiento/ots/${idOt.value}/cerrar`, {
      skip_pin_v2: true,
      pin: '',
      id_user_cierre: getUserIdFromStorage(),
      horometro_cierre: hGruaCierre,
      horometro_grua_cierre: hGruaCierre,
      horometro_chasis_cierre: hChasisCierre,
      odometro_cierre: odoCierre,
      observacion_final: formCierre.value.observacion_final,
      estado_equipo_resultante: formCierre.value.estado_equipo_resultante,
      checklist_liberacion_ok: Boolean(formCierre.value.checklist_liberacion_ok)
    })
    if (res.status === 200 || res.data?.success) {
      mostrarModalCierre.value = false
      volverATaller()
    }
  } catch (err) {
    errorModalCierre.value = err.response?.data?.error || err.message || 'Error al cerrar la OTM'
  } finally {
    guardandoCierre.value = false
  }
}

onMounted(() => {
  cargarDetalleOt()
})
</script>
