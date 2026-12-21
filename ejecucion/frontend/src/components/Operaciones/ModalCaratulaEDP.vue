<template>
  <div v-if="visible" class="fixed inset-0 z-[100] flex items-center justify-center bg-black/85 backdrop-blur-md p-3 sm:p-5 animate-fadeIn">
    <div class="bg-[#0b1021] border border-amber-500/40 rounded-2xl w-full max-w-5xl max-h-[94vh] flex flex-col overflow-hidden shadow-2xl shadow-black">
      
      <!-- CABECERA -->
      <div class="bg-[#050810] px-6 py-4 border-b border-white/10 flex flex-wrap justify-between items-center gap-3 flex-shrink-0">
        <div class="flex items-center gap-3.5">
          <div class="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-2xl">
            📑
          </div>
          <div>
            <div class="flex items-center gap-2.5 flex-wrap">
              <h3 class="text-base sm:text-lg font-black text-white uppercase tracking-wider font-mono">
                Carátula de Estado de Pago (EDP) — {{ edpData?.numero_edp ? (edpData.numero_edp + ' · ') : '' }}{{ edpData?.proyecto?.codi_proyecto || 'GSP-OT' }}
              </h3>
              <span 
                v-if="esInformativo"
                class="text-xs font-mono font-black uppercase px-3 py-1 rounded-md border bg-sky-500/25 text-sky-200 border-sky-400/60 flex items-center gap-1.5 shadow-md shadow-sky-500/10"
              >
                <span>ℹ️</span>
                <span>EDP INFORMATIVO (NO FACTURABLE — JORNADAS LIBRES)</span>
              </span>
              <span
                v-else-if="esFacturacionParcial"
                class="text-xs font-mono font-bold uppercase px-2.5 py-0.5 rounded-md border bg-purple-500/20 text-purple-300 border-purple-500/40 flex items-center gap-1 shadow-sm"
              >
                <span>🟣</span>
                <span>Facturación Parcial ({{ facturasEdp.length }} DTE · Saldo {{ formatMoneda(saldoPendienteFacturarEdp) }})</span>
              </span>
              <span 
                v-else
                :class="esFacturado 
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' 
                  : (habilitadoFacturarInmediato ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' : 'bg-amber-500/20 text-amber-300 border-amber-500/40')" 
                class="text-xs font-mono font-bold uppercase px-2.5 py-0.5 rounded-md border"
              >
                {{ esFacturado ? '✅ Facturado Conforme' : (habilitadoFacturarInmediato ? '🟢 Habilitado Facturación Inmediata' : etiquetaEstadoFlujoEdp) }}
              </span>

              <!-- Badge Tipo de Emisión (SPEC-139 / REQ-1190) -->
              <span
                v-if="edpData?.tipo_emision === 'PARCIAL_AVANCE'"
                class="text-xs font-mono font-bold uppercase px-2.5 py-0.5 rounded-md border bg-indigo-500/25 text-indigo-300 border-indigo-500/40 flex items-center gap-1 shadow-sm"
                title="Modalidad Avance Parcial: Liquida estrictamente las horas trabajadas sin aplicar piso mínimo contractual"
              >
                <span>⚡</span>
                <span>AVANCE PARCIAL (Sin piso mínimo)</span>
              </span>
              <span
                v-else-if="edpData?.tipo_emision === 'TERMINO_ANTICIPADO'"
                class="text-xs font-mono font-bold uppercase px-2.5 py-0.5 rounded-md border bg-red-500/25 text-red-300 border-red-500/40 flex items-center gap-1 shadow-sm"
                title="Modalidad Término Anticipado: Cierre definitivo de OT pactado con excepción"
              >
                <span>🛑</span>
                <span>TÉRMINO ANTICIPADO</span>
              </span>
              <span
                v-else-if="edpData?.tipo_emision === 'CIERRE_MENSUAL'"
                class="text-xs font-mono font-bold uppercase px-2.5 py-0.5 rounded-md border bg-teal-500/25 text-teal-300 border-teal-500/40 flex items-center gap-1 shadow-sm"
                title="Modalidad Cierre Mensual: Con piso contractual"
              >
                <span>📅</span>
                <span>CIERRE MENSUAL CONTRACTUAL</span>
              </span>

              <!-- Badge OT Activa en Faena (REQ-1206) -->
              <span
                v-if="otActivaEnFaena"
                class="text-xs font-mono font-bold uppercase px-2.5 py-0.5 rounded-md border bg-cyan-500/20 text-cyan-300 border-cyan-500/40 flex items-center gap-1 shadow-sm"
                title="La Orden de Trabajo sigue operando en terreno. La emisión o facturación de este EDP no finaliza la operación."
              >
                <span>🔄</span>
                <span>OT Activa en Faena (Este EDP no cierra la operación)</span>
              </span>
            </div>
            <p class="text-xs text-slate-400 mt-0.5">
              {{ esInformativo
                ? 'Dossier Referencial de Avance y Horas para el Mandante — Exento de Facturación DTE (Jornadas permanecen libres para cobro).'
                : 'Documento de Conciliación y Facturación — Circuito Oficial de 2 Hitos FES (Control de Gestión ➔ Contabilidad).' }}
            </p>
          </div>
        </div>
        <div class="flex items-center gap-2">
          <!-- BOTÓN RÁPIDO: GESTIONAR JORNADAS / NUEVO CORTE SI EXISTEN REPORTES DISPONIBLES (REQ-1190) -->
          <button
            v-if="reportesDisponiblesEdpCount > 0"
            type="button"
            @click="emit('abrir-gestion-jornadas', idProyectoEdp)"
            class="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500 text-amber-300 hover:text-black text-xs font-bold border border-amber-500/40 flex items-center gap-1.5 transition-all cursor-pointer shadow-sm"
            title="Abrir selección de jornadas y gestión de cortes para esta OT"
          >
            <span>⚡</span>
            <span>Gestionar Jornadas / Nuevo Corte ({{ reportesDisponiblesEdpCount }})</span>
          </button>

          <!-- BOTÓN PRINCIPAL: PREVISUALIZAR EDP (SOLO CONTROL DE GESTIÓN / CONTABILIDAD) Y PDF OFICIAL TRAS HITO 1 -->
          <button
            v-if="esAutorizadoBorradorEdp"
            type="button"
            @click="abrirPrevisualizacionPdfEdp"
            class="px-4 py-2 rounded-lg bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white text-xs font-black shadow-lg shadow-blue-900/40 flex items-center gap-2 transition-all cursor-pointer transform active:scale-95 border border-blue-400/30"
          >
            <span>👁️</span>
            <span>Previsualizar</span>
          </button>

          <button
            v-if="edpVisadoHito1"
            type="button"
            @click="descargarDossierPdf"
            :disabled="descargandoPdf"
            class="px-3.5 py-2 rounded-lg bg-red-600/20 hover:bg-red-600 text-red-200 hover:text-white text-xs font-bold border border-red-500/40 flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
            title="Ver PDF Oficial del EDP"
          >
            <span>📄 {{ descargandoPdf ? 'Generando...' : 'PDF Oficial ↗' }}</span>
          </button>
          <span
            v-else
            class="px-3 py-1.5 rounded-lg bg-amber-500/15 text-amber-300 border border-amber-500/40 text-xs font-mono font-bold flex items-center gap-1.5"
            title="Documento bloqueado hasta visación Hito 1 FES por Control de Gestión"
          >
            ⏳ Borrador sin Firma FES
          </span>

          <button @click="cerrar" class="text-slate-400 hover:text-white text-2xl p-1 font-bold cursor-pointer transition-colors ml-1">✕</button>
        </div>
      </div>

      <!-- CONMUTADOR DE CORTES EDP (SPEC-038 §9 / INV-EDP-19) -->
      <div
        v-if="(edpData?.estados_pago || []).length > 1"
        class="bg-[#070c1a] px-6 py-2.5 border-b border-white/10 flex items-center gap-2 overflow-x-auto flex-shrink-0"
      >
        <span class="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-400 whitespace-nowrap mr-1">
          Cortes EDP ({{ edpData.estados_pago.length }}):
        </span>
        <button
          v-for="edp in edpData.estados_pago"
          :key="edp.id_edp"
          type="button"
          @click="Number(edp.id_edp) !== Number(idEdpActivo) && emit('seleccionar-edp', edp.id_edp)"
          :class="Number(edp.id_edp) === Number(idEdpActivo)
            ? 'bg-amber-500/20 text-amber-200 border-amber-400/70 shadow-sm shadow-amber-500/10'
            : 'bg-[#0b1329] text-slate-300 border-white/10 hover:border-amber-500/40 hover:text-white'"
          class="px-3 py-1 rounded-lg border text-xs font-mono flex items-center gap-1.5 whitespace-nowrap transition-all cursor-pointer flex-shrink-0"
        >
          <span class="font-bold">{{ edp.numero_edp || ('EDP #' + edp.id_edp) }}</span>
          <span class="text-slate-500">·</span>
          <span class="font-semibold">{{ formatMoneda(edp.monto_neto) }}</span>
          <span class="text-slate-500">·</span>
          <span
            :class="{
              'text-emerald-300': edp.estado_edp === 'FACTURADO_CONFORME',
              'text-purple-300': edp.estado_edp === 'FACTURACION_PARCIAL',
              'text-amber-300': ['EN_CONTABILIDAD', 'BORRADOR'].includes(edp.estado_edp),
              'text-rose-300': ['OBSERVADO_CONTABILIDAD', 'DEVUELTO_CONTABILIDAD'].includes(edp.estado_edp),
              'text-sky-300': edp.estado_edp === 'EMITIDO_INFORMATIVO'
            }"
            class="text-[10px] font-bold uppercase"
          >
            {{ edp.estado_edp }}
          </span>
        </button>
      </div>

      <!-- CONTENIDO CON SCROLL -->
      <div class="flex-1 overflow-y-auto p-6 space-y-6 text-slate-200" id="caratula-edp-imprimible">

        <!-- CIRCUITO DE HITOS / FIRMAS FES DEL ESTADO DE PAGO (SPEC-127 / SPEC-141) -->
        <div :class="esInformativo ? 'border-sky-500/35' : 'border-emerald-500/30'" class="bg-[#070c1a] border rounded-xl p-4 space-y-4 shadow-lg">
          <div class="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
            <div>
              <div class="flex items-center gap-2 flex-wrap">
                <span :class="esInformativo ? 'text-sky-300' : 'text-emerald-400'" class="text-xs font-mono font-black uppercase tracking-wider">
                  {{ esInformativo ? 'ℹ️ Circuito de Visación — EDP Informativo (Hito Único Control de Gestión)' : '⚡ Circuito Oficial de Estado de Pago (2 Hitos FES)' }}
                </span>
                <span
                  v-if="!esInformativo"
                  :class="requiereOcProyecto ? (tieneOcCargada ? 'bg-blue-500/20 text-blue-300 border-blue-500/40' : 'bg-amber-500/20 text-amber-300 border-amber-500/40') : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'"
                  class="px-2 py-0.5 rounded text-[10px] font-mono font-bold border"
                >
                  {{ !requiereOcProyecto ? '✓ No Requiere OC (Facturación Directa)' : (tieneOcCargada ? `✓ Requiere OC — Cargada (${formOC.numero_oc || 'OC'})` : '⚠️ Requiere OC — Pendiente Subir OC') }}
                </span>
              </div>
              <p class="text-[11px] text-slate-400 mt-0.5">
                {{ esInformativo
                  ? 'Control de Gestión (Yiara Mendoza) visa las jornadas referenciales y emite el Dossier Informativo (con opción de copia por correo al cliente), sin derivar a Contabilidad.'
                  : '1° Control de Gestión (Yiara Mendoza) valida Reports y firma EDP ➔ 2° Contabilidad (Maritza Seguel) emite en Laudus, sube Factura y firma (o devuelve con observaciones a Yiara).' }}
              </p>
            </div>

            <!-- Semáforo de Estado del Circuito -->
            <div
              :class="esInformativo
                ? (flujoEdp?.firma_1_analista ? 'bg-sky-500/20 border-sky-400/50 text-sky-200' : 'bg-amber-500/15 border-amber-500/40 text-amber-300')
                : (esFacturado
                  ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-200'
                  : (esFacturacionParcial
                    ? 'bg-purple-500/20 border-purple-500/50 text-purple-200'
                    : (flujoEdp?.estado === 'OBSERVADO_CONTABILIDAD'
                      ? 'bg-red-500/20 border-red-500/50 text-red-200'
                      : (flujoEdp?.firma_1_analista ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-300' : 'bg-amber-500/15 border-amber-500/40 text-amber-300'))))"
              class="px-3 py-1.5 rounded-lg border text-xs font-mono font-bold flex items-center gap-2"
            >
              <span>{{ esInformativo
                ? (flujoEdp?.firma_1_analista ? 'ℹ️ EMITIDO INFORMATIVO (VISADO CONTROL DE GESTIÓN)' : '⏳ PENDIENTE VISACIÓN HITO 1 (EDP INFORMATIVO)')
                : (esFacturado
                  ? '✅ FACTURADO EN LAUDUS Y FIRMADO CONTABILIDAD'
                  : (esFacturacionParcial
                    ? `🟣 FACTURACIÓN PARCIAL (${facturasEdp.length} DTE) — PENDIENTE COMPLETAR SALDO`
                    : (flujoEdp?.estado === 'OBSERVADO_CONTABILIDAD'
                      ? '↩️ DEVUELTO A CONTROL DE GESTIÓN CON OBSERVACIONES'
                      : (flujoEdp?.firma_1_analista ? '🟢 EN CONTABILIDAD (MARITZA SEGUEL) — PENDIENTE FACTURA LAUDUS' : '⏳ PENDIENTE FIRMA HITO 1 (CONTROL DE GESTIÓN)')))) }}</span>
            </div>
          </div>

          <!-- Alerta si Contabilidad devolvió el EDP con observaciones -->
          <div v-if="!esInformativo && flujoEdp?.observacion_devolucion" class="bg-red-950/60 border border-red-500/50 rounded-lg p-3 text-xs text-red-200 flex items-start justify-between gap-3">
            <div>
              <div class="font-bold text-red-300 uppercase font-mono text-[11px]">
                ⚠️ EDP Devuelto con Observaciones por Contabilidad ({{ flujoEdp.observacion_devolucion.nombre_usuario }} — {{ formatearFechaHora(flujoEdp.observacion_devolucion.fecha) }})
              </div>
              <div class="mt-1 text-white">{{ flujoEdp.observacion_devolucion.motivo }}</div>
              <div class="mt-1.5 text-[11px] text-red-300/90">
                Control de Gestión (Yiara Mendoza) debe revisar/ajustar el antecedente observado y volver a emitir la firma del Hito 1.
              </div>
            </div>
          </div>

          <!-- Tarjetas de Hitos: 1 Hito si es INFORMATIVO, 2 Hitos si es DE_COBRO -->
          <div :class="esInformativo ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-2'" class="grid gap-4 text-xs">
            <!-- HITO 1: CONTROL DE GESTIÓN (YIARA MENDOZA) -->
            <div :class="flujoEdp?.firma_1_analista ? (esInformativo ? 'bg-sky-950/20 border-sky-500/40' : 'bg-emerald-950/20 border-emerald-500/40') : (flujoEdp?.estado === 'OBSERVADO_CONTABILIDAD' ? 'bg-red-950/20 border-red-500/40' : 'bg-[#0b1224] border-white/10')" class="border rounded-xl p-4 flex flex-col justify-between gap-3">
              <div>
                <div class="flex items-center justify-between gap-2">
                  <span :class="esInformativo ? 'text-sky-300' : 'text-amber-400'" class="font-mono font-black text-[11px] uppercase">
                    {{ esInformativo ? 'Hito Único • Emisión / Visación Control de Gestión' : 'Hito 1 • Control de Gestión (Yiara Mendoza)' }}
                  </span>
                  <span v-if="flujoEdp?.firma_1_analista" :class="esInformativo ? 'bg-sky-500/20 text-sky-300' : 'bg-emerald-500/20 text-emerald-300'" class="px-2 py-0.5 rounded font-mono text-[10px] font-bold">✓ Firmado FES</span>
                  <span v-else-if="flujoEdp?.estado === 'OBSERVADO_CONTABILIDAD'" class="px-2 py-0.5 rounded bg-red-500/20 text-red-300 font-mono text-[10px] font-bold">↩️ Requiere Re-Firma</span>
                  <span v-else class="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 font-mono text-[10px] font-bold">Pendiente</span>
                </div>
                <p class="text-[11px] text-slate-400 mt-1">
                  {{ esInformativo
                    ? 'Verifica los Reports Diarios referenciales del período y emite el Dossier Informativo con Firma FES (con opción de enviar copia por correo al cliente mandante, sin pasar a Contabilidad).'
                    : 'Verifica el 100% de Reports Diarios de faena, emite el EDP con Firma FES y deriva automáticamente a Contabilidad (enviando correo con PDF y Deep Link).' }}
                </p>
                <div v-if="flujoEdp?.firma_1_analista" class="mt-2.5 pt-2 border-t border-white/10 text-[11px] space-y-0.5">
                  <div class="text-white font-bold">{{ flujoEdp.firma_1_analista.nombre_firmante }}</div>
                  <div class="font-mono text-emerald-400 text-[10px]">{{ flujoEdp.firma_1_analista.codigo_fes }}</div>
                  <div class="text-slate-400 text-[10px]">{{ formatearFechaHora(flujoEdp.firma_1_analista.fecha_firma) }}</div>
                </div>

                <!-- REQ-1198: Switch Configuración Dossier Ejecutivo vs Extendido -->
                <div v-if="esAutorizadoBorradorEdp && !soloLectura" class="mt-3 pt-2.5 border-t border-white/10">
                  <label class="flex items-start gap-2 cursor-pointer select-none text-[11px] font-mono text-emerald-300 font-bold">
                    <input
                      type="checkbox"
                      v-model="excluirAnexosDossier"
                      @change="toggleConfigDossierAnexos"
                      :disabled="guardandoConfigDossier || edpVisadoHito1 || (esFacturado && Boolean(flujoEdp?.firma_2_contabilidad))"
                      class="mt-0.5 w-4 h-4 rounded border-slate-700 text-emerald-600 focus:ring-emerald-500 bg-slate-950 cursor-pointer disabled:opacity-50"
                    />
                    <span>Excluir respaldos escaneados y adjuntos secundarios (Dossier Ejecutivo para Cliente)</span>
                  </label>
                  <p class="text-[10px] text-slate-400 pl-6 mt-1 leading-snug">
                    {{ guardandoConfigDossier ? 'Actualizando configuración del dossier...' : (excluirAnexosDossier ? 'Dossier 100% limpio (solo Carátula y 1 plana oficial FES por Report Diario).' : 'Dossier extendido con respaldos escaneados y adjuntos.') }}
                  </p>
                </div>
              </div>
              <div v-if="!soloLectura" class="flex flex-wrap items-center gap-2">
                <button
                  v-if="!edpVisadoHito1"
                  type="button"
                  @click="abrirModalPinFes(1)"
                  :class="esInformativo ? 'bg-sky-500 hover:bg-sky-400 text-slate-950' : 'bg-amber-500 hover:bg-amber-400 text-slate-950'"
                  class="flex-1 py-2 px-3 rounded-lg font-black text-[11px] uppercase tracking-wider cursor-pointer transition-colors"
                >
                  {{ esInformativo
                    ? '🔏 Visar y Emitir EDP Informativo'
                    : '🔏 Validar Reports y Emitir EDP (Yiara)' }}
                </button>
                <div
                  v-else
                  class="flex-1 py-2 px-3 rounded-lg bg-emerald-950/50 border border-emerald-500/40 text-emerald-300 font-mono text-[11px] font-bold text-center"
                >
                  🔒 Firmado con FES Hito 1 (PDF y Detalle Inmutables)
                </div>
                <button
                  v-if="esInformativo && puedeAnularBorrador"
                  type="button"
                  @click="anularBorradorEdp"
                  :disabled="anulandoBorrador"
                  class="py-2 px-3 rounded-lg bg-red-950/60 hover:bg-red-600 text-red-300 hover:text-white border border-red-500/40 font-bold text-[11px] cursor-pointer transition-colors disabled:opacity-50"
                  title="Dejar sin efecto este EDP Informativo"
                >
                  {{ anulandoBorrador ? 'Anulando...' : '🗑️ Anular Informativo' }}
                </button>
              </div>
            </div>

            <!-- HITO 2: CONTABILIDAD Y FACTURACIÓN (MARITZA SEGUEL / CATALINA RAIN) — DESACOPLADO (INV-EDP-20) -->
            <div v-if="!esInformativo" :class="esFacturado ? 'bg-emerald-950/20 border-emerald-500/40' : (esFacturacionParcial ? 'bg-purple-950/20 border-purple-500/40' : (aprobadoContabilidad ? 'bg-teal-950/20 border-teal-500/40' : (facturasEdp.length > 0 ? 'bg-amber-950/20 border-amber-500/40' : (flujoEdp?.firma_1_analista ? 'bg-cyan-950/20 border-cyan-500/40' : 'bg-[#0b1224] border-white/10'))))" class="border rounded-xl p-4 flex flex-col justify-between gap-3">
              <div>
                <div class="flex items-center justify-between gap-2 flex-wrap">
                  <span class="font-mono font-black text-[11px] uppercase text-emerald-400">Hito 2 • Contabilidad (Maritza Seguel)</span>
                  <span v-if="esFacturado" class="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-mono text-[10px] font-bold">✓ Facturado y Aprobado FES</span>
                  <span v-else-if="esFacturacionParcial" class="px-2 py-0.5 rounded bg-purple-500/20 text-purple-300 font-mono text-[10px] font-bold">🟣 Fact. Parcial ({{ facturasEdp.length }} DTE)</span>
                  <span v-else-if="aprobadoContabilidad && facturasEdp.length === 0" class="px-2 py-0.5 rounded bg-teal-500/20 text-teal-300 font-mono text-[10px] font-bold">✓ Aprobado Maritza · Pend. Factura</span>
                  <span v-else-if="!aprobadoContabilidad && facturasEdp.length > 0" class="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 font-mono text-[10px] font-bold">🧾 DTE Cargado · ⏳ Pend. Aprob. Maritza</span>
                  <span v-else-if="flujoEdp?.firma_1_analista" class="px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-300 font-mono text-[10px] font-bold">En Contabilidad</span>
                  <span v-else class="px-2 py-0.5 rounded bg-slate-800 text-slate-400 font-mono text-[10px] font-bold">En espera Hito 1</span>
                </div>
                <p class="text-[11px] text-slate-400 mt-1">
                  Flujo independiente: <strong>Facturación</strong> sube la(s) factura(s) de Laudus y <strong>Contabilidad (Maritza Seguel)</strong> aprueba formalmente el EDP con PIN FES (antes o después de facturar).
                </p>

                <div v-if="flujoEdp?.firma_2_contabilidad" class="mt-2.5 pt-2 border-t border-white/10 text-[11px] space-y-0.5">
                  <div class="text-white font-bold">
                    ✓ Aprobado FES: {{ flujoEdp.firma_2_contabilidad.nombre_firmante }}
                    <span v-if="folioFacturaGuardada || flujoEdp.firma_2_contabilidad.factura_numero" class="text-emerald-300 font-mono ml-1">· DTE #{{ folioFacturaGuardada || flujoEdp.firma_2_contabilidad.factura_numero }}</span>
                  </div>
                  <div class="font-mono text-emerald-400 text-[10px]">{{ flujoEdp.firma_2_contabilidad.codigo_fes }}</div>
                  <div class="text-slate-400 text-[10px]">{{ formatearFechaHora(flujoEdp.firma_2_contabilidad.fecha_firma) }}</div>
                </div>
                <div class="mt-2 pt-2 border-t border-white/10 text-[11px] flex items-center justify-between">
                  <span class="text-slate-400">Documento Laudus en Sistema:</span>
                  <span v-if="facturasEdp.length > 0" class="font-mono font-bold text-emerald-400">
                    ✓ {{ facturasEdp.length }} DTE(s): #{{ folioFacturaGuardada }}
                  </span>
                  <span v-else-if="formFactura.factura_numero" class="font-mono font-bold text-emerald-400">
                    ✓ Factura #{{ formFactura.factura_numero }} lista
                  </span>
                  <span v-else class="font-mono font-bold text-amber-300">
                    ⏳ Pendiente subir PDF Laudus
                  </span>
                </div>
              </div>

              <div class="space-y-2">
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    @click="irABloqueFacturaYSubir"
                    :disabled="soloLectura || esFacturado"
                    class="py-1.5 px-2.5 rounded-lg bg-blue-600/25 hover:bg-blue-600 text-blue-200 hover:text-white border border-blue-500/40 font-bold text-[11px] transition-colors cursor-pointer disabled:opacity-40 flex items-center justify-center gap-1.5"
                  >
                    <span>📤</span>
                    <span>{{ facturasEdp.length > 0 ? '+ Subir otra Factura' : (formFactura.archivo ? 'Cambiar PDF Laudus' : '1. Subir PDF Laudus') }}</span>
                  </button>
                  <button
                    v-if="esAprobadorContabilidad"
                    type="button"
                    @click="abrirModalPinFes(2)"
                    :disabled="soloLectura || !flujoEdp?.firma_1_analista"
                    class="py-1.5 px-2.5 rounded-lg font-black text-[11px] uppercase tracking-wider transition-colors flex items-center justify-center gap-1"
                    :class="(soloLectura || !flujoEdp?.firma_1_analista) ? 'bg-slate-800 text-slate-500 cursor-not-allowed' : 'bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer shadow'"
                  >
                    <span>🔏</span>
                    <span>{{ aprobadoContabilidad ? 'Re-Firmar Aprob. FES' : '2. Aprobar EDP Contabilidad (FES)' }}</span>
                  </button>
                  <div
                    v-else
                    class="py-1.5 px-2.5 rounded-lg bg-slate-900/70 border border-amber-500/30 text-amber-300 font-mono text-[10px] font-bold flex items-center justify-center gap-1 text-center"
                    title="Segregación de funciones: la aprobación formal FES corresponde a Jefatura de Contabilidad (Maritza Seguel)"
                  >
                    <span>🔒</span>
                    <span>Aprob. FES: Maritza Seguel</span>
                  </div>
                </div>

                <button
                  v-if="esAprobadorContabilidad && !esFacturado && facturasEdp.length === 0"
                  type="button"
                  @click="abrirModalDevolucionConta"
                  :disabled="soloLectura || !flujoEdp?.firma_1_analista"
                  class="w-full py-1.5 px-3 rounded-lg border text-[11px] font-bold transition-colors flex items-center justify-center gap-1.5"
                  :class="(soloLectura || !flujoEdp?.firma_1_analista) ? 'bg-slate-900/40 border-white/5 text-slate-600 cursor-not-allowed' : 'bg-red-950/40 hover:bg-red-600 text-red-300 hover:text-white border-red-500/40 cursor-pointer'"
                >
                  <span>↩️</span>
                  <span>Rechazar / Devolver EDP a Yiara con Observación</span>
                </button>
              </div>
            </div>
          </div>

          <!-- DEV-17 / SPEC-038 §16: Barra de Reversión Controlada EDP (SOLO ADMIN) -->
          <div
            v-if="puedeReversarEdpAdmin"
            class="bg-amber-950/25 border border-amber-500/35 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3 text-xs font-mono"
          >
            <div class="space-y-0.5">
              <div class="font-bold text-amber-300 uppercase text-[10.5px] flex items-center gap-1.5">
                <span>🛡️</span>
                <span>Control Administrativo FES — Reversión Gobernada de EDP</span>
              </div>
              <p class="text-[11px] text-slate-300 font-sans">
                <template v-if="tieneCandadoTributarioDte">
                  <strong class="text-rose-300">Candado Tributario Activo:</strong> Este EDP posee Factura(s) DTE asociada(s). Para reversar el EDP, desvincule primero la factura en la tabla inferior con PIN FES.
                </template>
                <template v-else>
                  Permite devolver este EDP de forma auditable con Motivo obligatorio y PIN FES sin perder el respaldo de firmas previas.
                </template>
              </p>
            </div>
            <button
              type="button"
              @click="abrirModalReversaEdp"
              class="px-3.5 py-2 rounded-lg bg-amber-500/20 hover:bg-amber-500 text-amber-200 hover:text-slate-950 border border-amber-500/50 text-xs font-black uppercase tracking-wider flex items-center gap-1.5 transition-all cursor-pointer shadow"
            >
              <span>⏪</span>
              <span>Reversar EDP</span>
            </button>
          </div>

          <!-- DEV-17: Historial Auditable de Reversiones FES (Uso Interno) -->
          <div
            v-if="historialReversasEdp.length > 0"
            class="bg-[#070c18] border border-amber-500/30 rounded-xl p-3.5 space-y-2 text-xs font-mono"
          >
            <div class="flex items-center justify-between gap-2">
              <span class="text-[10.5px] font-black uppercase tracking-wider text-amber-400 flex items-center gap-1.5">
                <span>📜</span>
                <span>Historial Auditable de Reversiones FES — Uso Interno ({{ historialReversasEdp.length }})</span>
              </span>
            </div>
            <div class="space-y-2 max-h-44 overflow-y-auto pr-1">
              <div
                v-for="rev in historialReversasEdp"
                :key="rev.id_reversa"
                class="bg-amber-950/20 border border-amber-500/25 rounded-lg p-2.5 space-y-1"
              >
                <div class="flex flex-wrap items-center justify-between gap-2 text-[10.5px]">
                  <span class="font-bold text-amber-300">
                    [{{ rev.tipo_documento }}] {{ rev.folio_documento }} · {{ rev.estado_anterior }} ➔ {{ rev.estado_nuevo }}
                  </span>
                  <span class="text-slate-400">{{ formatearFechaHora(rev.created_at) }}</span>
                </div>
                <div class="text-white font-sans text-[11px]">{{ rev.motivo }}</div>
                <div class="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-400">
                  <span>Ejecutor: <strong class="text-slate-200">{{ rev.nombre_ejecutor }}</strong></span>
                  <span class="text-cyan-400">{{ rev.codigo_fes_reversa }}</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- BANNER DE GOBERNANZA: TESORERÍA (PAMELA) Y ADMINISTRACIÓN (SERGIO GAJARDO) / MODO SOLO LECTURA KANBAN -->
        <div v-if="soloLectura" class="bg-blue-500/10 border border-blue-500/30 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs shadow-sm">
          <div class="flex items-center gap-2.5">
            <span class="text-xl">ℹ️</span>
            <div>
              <span class="font-bold text-blue-300">Modo Consulta / Auditoría (Kanban):</span>
              <span class="text-slate-300 ml-1">Visualización de tarifas y respaldos en modo solo lectura. La edición de tarifas, carga documental de OC y registro de Facturación DTE se realizan exclusivamente desde la <strong>Torre de Control PMO</strong>.</span>
            </div>
          </div>
          <span class="px-2.5 py-1 bg-blue-500/20 text-blue-300 border border-blue-500/30 rounded-lg font-mono font-bold text-[10px] uppercase">
            Solo Lectura
          </span>
        </div>
        <div v-else-if="esHabilitadoEdicion && !edpVisadoHito1" class="bg-amber-500/10 border border-amber-500/30 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs shadow-sm">
          <div class="flex items-center gap-2.5">
            <span class="text-xl">⭐</span>
            <div>
              <span class="font-bold text-amber-300">{{ tituloRolHabilitado }}:</span>
              <span class="text-slate-300 ml-1">{{ descripcionRolHabilitado }}</span>
            </div>
          </div>
          <div class="flex items-center gap-2">
            <button 
              type="button" 
              @click="toggleModoAjusteTesoreria"
              :class="modoAjusteTesoreria ? 'bg-amber-500 text-slate-950 font-black' : 'bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-500/40 font-bold'"
              class="px-3.5 py-1.5 rounded-lg font-mono text-xs cursor-pointer transition-colors flex items-center gap-1.5 shadow"
            >
              <span>{{ modoAjusteTesoreria ? '✕ Salir Edición' : '✏️ Ajustar Tarifas / Descuentos' }}</span>
            </button>
            <button
              v-if="modoAjusteTesoreria"
              type="button"
              @click="guardarAjustesTesoreria"
              :disabled="guardandoAjustes"
              class="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-black rounded-lg font-mono text-xs cursor-pointer transition-colors shadow flex items-center gap-1.5"
            >
              <span>💾</span>
              <span>{{ guardandoAjustes ? 'Guardando...' : 'Guardar Cambios' }}</span>
            </button>
          </div>
        </div>
        <div v-else class="bg-slate-900/60 border border-white/10 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400">
          <div class="flex items-center gap-2.5">
            <span class="text-lg">🔒</span>
            <span>
              <strong>Gobernanza de EDP:</strong> La edición de tarifas, recargos y notas de descuento es exclusiva de <strong>Tesorería (Pamela)</strong> y <strong>Administración</strong>. Tu perfil opera en modo de solo lectura y certificación FES.
            </span>
          </div>
          <button 
            type="button" 
            @click="abrirModalSolicitudRFC"
            class="px-3.5 py-1.5 bg-amber-500/20 hover:bg-amber-500 text-amber-300 hover:text-slate-950 border border-amber-500/40 rounded-lg font-mono text-xs font-bold transition-all shadow-sm flex items-center gap-1.5 cursor-pointer"
            title="Generar Solicitud de Modificación (RFC) y notificar a Tesorería y Administración por Correo y WhatsApp"
          >
            <span>📝 Solicitar Modificación de EDP</span>
          </button>
        </div>

        <!-- BANDEJA DE REQUERIMIENTOS DE CAMBIO (RFC) PENDIENTES / HISTORIAL -->
        <div v-if="solicitudesAjuste.length > 0" class="bg-[#0f1629] border border-amber-500/30 rounded-xl p-4 space-y-3 shadow-md">
          <div class="flex items-center justify-between">
            <div class="flex items-center gap-2">
              <span class="text-amber-400 font-bold text-xs uppercase tracking-wider">📬 Requerimientos de Modificación (RFC)</span>
              <span class="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/20 text-amber-300 font-mono">
                {{ solicitudesAjuste.filter(s => s.estado === 'PENDIENTE').length }} Pendientes
              </span>
            </div>
            <button 
              v-if="!esHabilitadoEdicion && !soloLectura"
              @click="abrirModalSolicitudRFC" 
              class="text-xs text-amber-400 hover:text-amber-300 font-bold flex items-center gap-1 cursor-pointer"
            >
              <span>+ Nueva Solicitud</span>
            </button>
          </div>

          <div class="space-y-2">
            <div 
              v-for="s in solicitudesAjuste" 
              :key="s.id_solicitud"
              class="bg-[#0a0f1e] border rounded-lg p-3 text-xs flex flex-col md:flex-row md:items-center justify-between gap-3"
              :class="s.estado === 'PENDIENTE' ? 'border-amber-500/40 bg-amber-500/5' : 'border-white/5 opacity-75'"
            >
              <div class="space-y-1">
                <div class="flex flex-wrap items-center gap-2">
                  <span 
                    class="px-2 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider font-mono"
                    :class="s.estado === 'PENDIENTE' ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30 animate-pulse' : (s.estado === 'APLICADA' ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' : 'bg-slate-700 text-slate-400')"
                  >
                    {{ s.estado }}
                  </span>
                  <span class="font-bold text-white">{{ s.tipo_modificacion }}</span>
                  <span class="text-slate-400 text-[10px]">• Solicitado por <strong class="text-slate-200">{{ s.nombre_solicitante }}</strong> ({{ s.rol_solicitante }}) el {{ formatearFechaHora(s.fecha_solicitud) }}</span>
                </div>
                <p class="text-slate-300 italic">"{{ s.descripcion }}"</p>
                <div v-if="s.monto_estimado" class="text-emerald-400 font-mono text-[11px] font-bold">
                  Monto Estimado: {{ formatMoneda(s.monto_estimado) }}
                </div>
                <div v-if="s.resuelto_por" class="text-slate-500 text-[10px]">
                  ✓ Resuelto por {{ s.resuelto_por }} el {{ formatearFechaHora(s.fecha_resolucion) }}
                  <span v-if="s.comentario_resolucion"> — {{ s.comentario_resolucion }}</span>
                </div>
              </div>

              <!-- Acciones exclusivas para Pamela / Admin -->
              <div v-if="esHabilitadoEdicion && s.estado === 'PENDIENTE'" class="flex items-center gap-2 shrink-0">
                <button 
                  @click="aplicarRfc(s)"
                  class="px-2.5 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black rounded text-[11px] transition-colors cursor-pointer"
                  title="Activar modo de edición para atender este ajuste"
                >
                  ✏️ Aplicar Ajuste
                </button>
                <button 
                  @click="resolverRfc(s.id_solicitud, 'APLICADA')"
                  class="px-2 py-1 bg-emerald-600/30 hover:bg-emerald-600 text-emerald-300 hover:text-white border border-emerald-500/40 rounded text-[11px] font-bold transition-colors cursor-pointer"
                  title="Marcar requerimiento como resuelto"
                >
                  ✓ Resuelto
                </button>
                <button 
                  @click="resolverRfc(s.id_solicitud, 'DESCARTADA')"
                  class="px-2 py-1 bg-slate-800 hover:bg-red-900/50 text-slate-400 hover:text-red-300 border border-white/10 rounded text-[11px] transition-colors cursor-pointer"
                  title="Descartar solicitud"
                >
                  ✕ Descartar
                </button>
              </div>
            </div>
          </div>
        </div>

        <!-- BANNER DE FIRMA FES / DESPACHO CONDICIONAL -->
        <div v-if="esInformativo" class="bg-sky-950/30 border border-sky-500/40 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4 text-xs shadow-lg">
          <div class="flex items-center gap-3">
            <span class="text-2xl">ℹ️</span>
            <div>
              <span class="font-bold text-sky-300 block text-sm font-mono">Dossier de Avance Informativo (Sin Efecto Tributario ni Contable)</span>
              <span class="text-slate-300 block mt-0.5">
                Este corte consolida horas y respaldos de terreno únicamente para control de avance con el mandante ({{ clienteEmail || 'Contacto Mandante' }}). Las jornadas incluidas permanecen libres para su futura liquidación en un EDP de Cobro.
              </span>
            </div>
          </div>
          <span class="text-xs font-mono text-sky-300 bg-sky-500/15 border border-sky-500/30 px-3 py-1 rounded font-bold">
            {{ flujoEdp?.firma_1_analista ? '✓ VISADO INFORMATIVO' : 'BORRADOR INFORMATIVO' }}
          </span>
        </div>
        <div v-else-if="edpFeriaFirmado" class="bg-emerald-950/20 border border-emerald-500/40 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs shadow-lg">
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 rounded-lg bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-xl flex-shrink-0">
              🔏
            </div>
            <div>
              <span class="font-bold text-emerald-300 block text-sm font-mono">EDP Certificado con Firma Electrónica Simple (FES)</span>
              <span class="text-slate-300 block font-mono text-[11px] mt-0.5">
                Firmante: <strong class="text-white">{{ edpFeriaFirmado.nombre_firmante }}</strong> • RUT: {{ edpFeriaFirmado.rut_firmante || 'Enrolado' }} • Código: <strong class="text-emerald-400">{{ edpFeriaFirmado.codigo_fes }}</strong>
              </span>
            </div>
          </div>
          <span class="px-3 py-1 bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 rounded-md font-mono font-bold text-xs">
            {{ edpFeriaFirmado.estado_despacho === 'INTERNO_PAGO_PREVIO' ? '🏦 EXPEDIENTE INTERNO (PAGO PREVIO)' : '✉️ DESPACHADO AL MANDANTE' }}
          </span>
        </div>
        <div v-else-if="esPagoAnticipado" class="bg-emerald-950/30 border border-emerald-500/40 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4 text-xs shadow-lg">
          <div class="flex items-center gap-3">
            <span class="text-2xl">🏦</span>
            <div>
              <span class="font-bold text-emerald-300 block text-sm font-mono">Mandante con Pago Previo / Contado</span>
              <span class="text-slate-300 block mt-0.5">
                El cliente ya efectuó el pago. Este Estado de Pago se valida y firma como respaldo administrativo y contable interno (no se envía cobro al mandante). El flujo avanza directamente a Facturación DTE.
              </span>
            </div>
          </div>
          <span class="text-xs font-mono text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 px-3 py-1 rounded">
            {{ soloLectura ? 'Firma en PMO' : 'Pendiente Firma FES en Cabecera' }}
          </span>
        </div>
        <div v-else class="bg-blue-950/30 border border-blue-500/40 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4 text-xs shadow-lg">
          <div class="flex items-center gap-3">
            <span class="text-2xl">💳</span>
            <div>
              <span class="font-bold text-blue-300 block text-sm font-mono">Mandante con Facturación a Crédito</span>
              <span class="text-slate-300 block mt-0.5">
                Al visar con tu PIN FES comercial, se remitirá la carátula oficial y dossier por correo al mandante ({{ clienteEmail || 'Contacto Mandante' }}) con copia obligatoria (CC) a Gerencia General, Contabilidad y Operaciones.
              </span>
            </div>
          </div>
          <span class="text-xs font-mono text-blue-300 bg-blue-500/10 border border-blue-500/30 px-3 py-1 rounded">
            {{ soloLectura ? 'Firma en PMO' : 'Pendiente Firma FES en Cabecera' }}
          </span>
        </div>
        
        <!-- MEMBRETE & DATOS DEL MANDANTE -->
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4 bg-[#080d1a] border border-white/15 rounded-xl p-5 shadow-sm">
          <!-- Datos Emisor GSP -->
          <div class="space-y-1 border-b md:border-b-0 md:border-r border-white/10 pb-4 md:pb-0 md:pr-4">
            <div class="flex items-center gap-2">
              <span class="text-xl">🏢</span>
              <span class="text-xs font-mono font-bold uppercase text-amber-400 tracking-wider">Emisor del Servicio</span>
            </div>
            <h4 class="text-base font-black text-white">ARRIENDO DE GRÚAS SAN PABLO SPA</h4>
            <div class="text-xs text-slate-400 space-y-0.5">
              <div>RUT: <strong class="text-slate-200 font-mono">76.849.230-1</strong></div>
              <div>Giro: Arriendo de Maquinaria y Grúas para la Construcción y Minería</div>
              <div>Teléfono: +56 9 9842 1094 • Temuco, Chile</div>
            </div>
          </div>

          <!-- Datos Cliente Mandante -->
          <div class="space-y-1">
            <div class="flex items-center gap-2">
              <span class="text-xl">🏢</span>
              <span class="text-xs font-mono font-bold uppercase text-amber-400 tracking-wider">Cliente Mandante</span>
            </div>
            <h4 class="text-base font-black text-white">{{ edpData?.proyecto?.cliente_nombre || 'Cliente Mandante' }}</h4>
            <div class="text-xs text-slate-400 space-y-0.5">
              <div>RUT: <strong class="text-slate-200 font-mono">{{ edpData?.proyecto?.cliente_rut || 'S/R' }}</strong></div>
              <div>Faena / Obra: <strong class="text-slate-200">{{ edpData?.proyecto?.obra_nombre || 'En Terreno' }}</strong></div>
              <div class="truncate">Ubicación: {{ edpData?.proyecto?.obra_direccion || 'Faena' }}</div>
              <div>Condición de Pago: <strong class="text-amber-300 font-mono">{{ formaPagoTexto }}</strong></div>
            </div>
          </div>
        </div>

        <!-- CONTROL DE FECHAS OFICIALES DEL EDP (SPEC-038 INV-EDP-15 / INV-EDP-19) -->
        <div
          v-if="esHabilitadoEdicion && !edpVisadoHito1 && !esFacturado && !soloLectura"
          class="bg-[#080d1a] border border-amber-500/35 rounded-xl p-3.5 flex flex-wrap items-end justify-between gap-3 text-xs shadow-sm"
        >
          <div class="flex flex-wrap items-end gap-3">
            <div>
              <label class="text-[10px] font-mono font-bold uppercase text-amber-300 block mb-1">
                📅 Fecha de Emisión
              </label>
              <input
                type="date"
                v-model="formFechasEdp.fecha_emision"
                class="bg-[#050810] border border-amber-500/40 rounded-lg px-2.5 py-1.5 text-xs font-mono text-white focus:border-amber-400 outline-none [color-scheme:dark]"
              />
            </div>
            <div>
              <label class="text-[10px] font-mono font-bold uppercase text-amber-300 block mb-1">
                📆 Período de Cobro (Inicio)
              </label>
              <input
                type="date"
                v-model="formFechasEdp.fecha_corte_inicio"
                class="bg-[#050810] border border-amber-500/40 rounded-lg px-2.5 py-1.5 text-xs font-mono text-white focus:border-amber-400 outline-none [color-scheme:dark]"
              />
            </div>
            <div>
              <label class="text-[10px] font-mono font-bold uppercase text-amber-300 block mb-1">
                📆 Período de Cobro (Término)
              </label>
              <input
                type="date"
                v-model="formFechasEdp.fecha_corte_fin"
                class="bg-[#050810] border border-amber-500/40 rounded-lg px-2.5 py-1.5 text-xs font-mono text-white focus:border-amber-400 outline-none [color-scheme:dark]"
              />
            </div>
            <div>
              <label class="text-[10px] font-mono font-bold uppercase text-amber-300 block mb-1" title="Vacío = cálculo automático por fechas únicas de los reports del corte">
                🔢 Jornadas Respaldadas
              </label>
              <input
                type="number"
                min="0"
                step="1"
                v-model="formFechasEdp.dias_respaldados_override"
                placeholder="Auto"
                class="w-24 bg-[#050810] border border-amber-500/40 rounded-lg px-2.5 py-1.5 text-xs font-mono text-white focus:border-amber-400 outline-none"
              />
            </div>
            <div v-if="!esModalidadNoHorariaEdp">
              <label class="text-[10px] font-mono font-bold uppercase text-amber-300 block mb-1" title="Vacío = suma automática de horas de las líneas cobradas en este EDP">
                ⏱️ Horas Facturables
              </label>
              <input
                type="number"
                min="0"
                step="0.5"
                v-model="formFechasEdp.horas_facturables_override"
                placeholder="Auto"
                class="w-24 bg-[#050810] border border-amber-500/40 rounded-lg px-2.5 py-1.5 text-xs font-mono text-white focus:border-amber-400 outline-none"
              />
            </div>
            <div v-if="!esModalidadNoHorariaEdp">
              <label class="text-[10px] font-mono font-bold uppercase text-amber-300 block mb-1" title="Vacío = 0 en edición manual, o automático desde reports">
                ⚡ Hrs Sobretiempo
              </label>
              <input
                type="number"
                min="0"
                step="0.5"
                v-model="formFechasEdp.horas_sobretiempo_override"
                placeholder="Auto"
                class="w-24 bg-[#050810] border border-amber-500/40 rounded-lg px-2.5 py-1.5 text-xs font-mono text-white focus:border-amber-400 outline-none"
              />
            </div>
          </div>
          <button
            type="button"
            @click="guardarFechasEdp"
            :disabled="guardandoFechasEdp"
            class="px-3.5 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500 text-amber-300 hover:text-slate-950 border border-amber-500/40 font-mono text-xs font-bold cursor-pointer transition-colors disabled:opacity-50"
          >
            {{ guardandoFechasEdp ? '⏳ Guardando...' : '💾 Guardar Fechas' }}
          </button>
        </div>

        <!-- TARJETAS TOTALES DE COBRO -->
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
          <div class="bg-[#050810] border border-white/15 rounded-xl p-4 space-y-1">
            <span class="text-xs text-slate-400 font-bold uppercase font-mono block">Días de Arriendo</span>
            <div class="text-2xl font-black font-mono text-white">
              {{ diasArriendoDisplay }} <span class="text-xs text-slate-400 font-normal">DÍAS</span>
            </div>
            <div class="text-[11px] text-amber-300 font-mono font-medium truncate" :title="periodoArriendoTexto">
              📅 {{ periodoArriendoTexto }}
            </div>
            <span class="text-xs text-emerald-400 block font-medium">100% Respaldados</span>
          </div>

          <div class="bg-[#050810] border border-white/15 rounded-xl p-4 space-y-1">
            <span class="text-xs text-slate-400 font-bold uppercase font-mono block">Horas Facturables</span>
            <template v-if="esModalidadNoHorariaEdp">
              <div class="text-xs sm:text-sm font-black font-mono text-amber-300 py-1 leading-tight">
                No aplica tarificación por hora
              </div>
              <span class="text-xs text-slate-400 block font-mono">{{ resumenOperativoEdp.etiqueta_modalidad }}</span>
            </template>
            <template v-else>
              <div class="text-2xl font-black font-mono text-white">
                {{ horasFacturablesDisplay }} <span class="text-xs text-slate-400 font-normal">HRS</span>
              </div>
              <span class="text-xs text-slate-400 block">Netas a cobrar ({{ resumenOperativoEdp.etiqueta_modalidad }})</span>
            </template>
          </div>

          <div class="bg-[#050810] border border-white/15 rounded-xl p-4 space-y-1">
            <span class="text-xs text-slate-400 font-bold uppercase font-mono block">Sobretiempo Extra</span>
            <template v-if="esModalidadNoHorariaEdp">
              <div class="text-xs sm:text-sm font-black font-mono text-slate-400 py-1 leading-tight">
                No aplica
              </div>
              <span class="text-xs text-slate-400 block font-mono">{{ resumenOperativoEdp.modo_kpi === 'RENTAL' ? 'Arriendo Rental' : 'Modalidad No Horaria' }}</span>
            </template>
            <template v-else>
              <div class="text-2xl font-black font-mono text-yellow-400">
                +{{ horasSobretiempoDisplay }} <span class="text-xs text-yellow-500 font-normal">HRS</span>
              </div>
              <span class="text-xs text-slate-400 block font-mono">{{ formatMoneda(montoSobretiempoDisplay) }}</span>
            </template>
          </div>

          <div :class="esInformativo ? 'bg-sky-950/20 border-sky-500/50 shadow-sky-500/5' : 'bg-amber-950/20 border-amber-500/50 shadow-amber-500/5'" class="border rounded-xl p-4 space-y-1 shadow-lg">
            <span :class="esInformativo ? 'text-sky-300' : 'text-amber-300'" class="text-xs font-black uppercase font-mono block">
              {{ esInformativo ? 'ℹ️ VALORIZACIÓN REFERENCIAL' : '💰 TOTAL NETO A COBRAR' }}
            </span>
            <div :class="esInformativo ? 'text-sky-300' : 'text-amber-400'" class="text-2xl sm:text-3xl font-black font-mono">
              {{ formatMoneda(totalNetoCalculado) }}
            </div>
            <span class="text-xs text-slate-300 block font-mono">Total Bruto: {{ formatMoneda(totalBrutoCalculado) }}</span>
            <div v-if="montoDescuentoEdpAnteriores > 0" class="text-[10px] text-amber-300/80 font-mono space-y-0.5 pt-1 border-t border-amber-500/20">
              <div class="flex justify-between">
                <span>Acumulado Obra:</span>
                <span class="font-bold">{{ formatMoneda(montoAcumuladoObraNeto) }}</span>
              </div>
              <div class="flex justify-between text-rose-400">
                <span>(-) Deducción Previos:</span>
                <span class="font-bold">-{{ formatMoneda(montoDescuentoEdpAnteriores) }}</span>
              </div>
            </div>
          </div>
        </div>

        <!-- TABLA DE DESGLOSE DE LÍNEAS COTIZADAS Y CONCILIADAS -->
        <div class="bg-[#050810] border border-white/15 rounded-xl overflow-hidden shadow-md">
          <div class="px-4 py-3 bg-[#080d1a] border-b border-white/10 flex flex-wrap justify-between items-center gap-2">
            <h5 class="text-xs font-mono font-bold text-slate-200 uppercase tracking-wider flex items-center gap-2">
              <span>📋 Detalle de Servicios & Tarifas Conciliadas</span>
            </h5>
            <div class="flex items-center gap-2 flex-wrap">
              <button
                v-if="esHabilitadoEdicion && !edpVisadoHito1 && !props.soloLectura && !esFacturado && idEdpActivo && (edpData?.edicion_manual_lineas || edpData?.edp_activo?.edicion_manual_lineas)"
                type="button"
                @click="restaurarLineasDesdeCotizacion"
                :disabled="restaurandoCotizacion"
                class="px-2.5 py-1 rounded bg-sky-600/20 hover:bg-sky-600/30 text-sky-300 border border-sky-500/40 text-[11px] font-mono font-bold cursor-pointer transition-colors disabled:opacity-50"
                title="Descartar edición manual y recargar líneas vigentes de la cotización"
              >
                {{ restaurandoCotizacion ? '⏳ Restaurando...' : '🔄 Restaurar desde Cotización' }}
              </button>
              <button
                v-if="esHabilitadoEdicion && !edpVisadoHito1 && !props.soloLectura"
                type="button"
                @click="sincronizarCobroDesdeIts"
                :disabled="sincronizandoIts"
                class="px-2.5 py-1 rounded bg-cyan-600/20 hover:bg-cyan-600/30 text-cyan-300 border border-cyan-500/40 text-[11px] font-mono font-bold cursor-pointer transition-colors"
                title="Cargar las líneas y montos exactos liquidados en el ITS"
              >
                {{ sincronizandoIts ? '⏳ Sincronizando...' : '📥 Sincronizar desde ITS' }}
              </button>
              <button
                v-if="esHabilitadoEdicion && !edpVisadoHito1 && !props.soloLectura"
                type="button"
                @click="toggleModoAjusteTesoreria"
                class="px-2.5 py-1 rounded border text-[11px] font-mono font-bold cursor-pointer transition-colors"
                :class="modoAjusteTesoreria ? 'bg-amber-600/30 text-amber-300 border-amber-500/50' : 'bg-slate-800 text-slate-300 border-white/10 hover:text-white'"
              >
                {{ modoAjusteTesoreria ? '🔓 Modo Edición Activo' : '✏️ Editar Líneas' }}
              </button>
              <button
                v-if="modoAjusteTesoreria"
                type="button"
                @click="agregarLineaManual"
                class="px-2.5 py-1 rounded bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/40 text-[11px] font-mono font-bold cursor-pointer transition-colors"
              >
                + Agregar Línea
              </button>
            </div>
          </div>
          <div class="overflow-x-auto">
            <table class="w-full text-left text-xs border-collapse font-sans">
              <thead>
                <tr class="bg-[#0b1021] text-slate-300 border-b border-white/10 font-bold uppercase font-mono">
                  <th class="py-2.5 px-3.5">Línea / Concepto</th>
                  <th class="py-2.5 px-3.5">Categoría</th>
                  <th class="py-2.5 px-3 text-center">Unidad</th>
                  <th class="py-2.5 px-3 text-center">Cant.</th>
                  <th class="py-2.5 px-3.5 text-right">Tarifa Pactada</th>
                  <th class="py-2.5 px-3.5 text-right text-amber-400">Subtotal Neto</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-white/10 text-slate-200">
                <tr v-for="(l, idx) in lineasEditables" :key="idx" class="hover:bg-white/[0.02]">
                  <td class="py-2.5 px-3.5 font-bold text-white">
                    <template v-if="modoAjusteTesoreria">
                      <input 
                        v-model="l.descripcion"
                        type="text"
                        placeholder="Concepto de cobro..."
                        class="w-full bg-[#080d1a] border border-amber-500/40 rounded px-2 py-1 text-white text-xs outline-none"
                      />
                      <input
                        v-model="l.subtitulo"
                        type="text"
                        placeholder="Subtítulo / Glosa comercial (opcional)..."
                        class="w-full bg-[#080d1a] border border-white/15 rounded px-2 py-0.5 text-slate-300 text-[10px] mt-1 outline-none focus:border-amber-500/40"
                      />
                    </template>
                    <template v-else>
                      <div>{{ l.descripcion || l.subcategoria || l.tipo }}</div>
                      <div v-if="l.subtitulo" class="text-[10px] font-normal text-slate-400 mt-0.5">
                        {{ l.subtitulo }}
                      </div>
                    </template>
                  </td>
                  <td class="py-2.5 px-3.5 text-slate-400 font-mono">
                    <input 
                      v-if="modoAjusteTesoreria"
                      v-model="l.tipo"
                      type="text"
                      class="w-24 bg-[#080d1a] border border-white/20 rounded px-1.5 py-1 text-slate-300 text-xs outline-none"
                    />
                    <span v-else>{{ l.tipo }}</span>
                  </td>
                  <td class="py-2.5 px-3 text-center font-mono text-slate-300">
                    <template v-if="modoAjusteTesoreria">
                      <input 
                        v-model="l.unidad"
                        @input="marcarTarifaEditada(l)"
                        list="edp-unidades-estandar"
                        type="text"
                        class="w-28 bg-[#080d1a] border border-white/20 rounded px-1.5 py-1 text-slate-300 text-xs text-center outline-none"
                      />
                    </template>
                    <span v-else>{{ formatearUnidadLineaEdp(l) }}</span>
                  </td>
                  <td class="py-2.5 px-3 text-center font-mono font-bold text-white">
                    <input 
                      v-if="modoAjusteTesoreria"
                      v-model.number="l.cantidad"
                      @input="marcarTarifaEditada(l)"
                      type="number"
                      min="0"
                      step="0.1"
                      class="w-20 bg-[#080d1a] border border-amber-500/40 rounded px-1.5 py-1 text-center text-white font-mono outline-none"
                    />
                    <span v-else>{{ formatearCantidadLineaEdp(l) }}</span>
                  </td>
                  <td class="py-2.5 px-3.5 text-right font-mono text-slate-300">
                    <input 
                      v-if="modoAjusteTesoreria"
                      v-model.number="l.valorUnitario"
                      @input="marcarTarifaEditada(l)"
                      type="number"
                      min="0"
                      step="1000"
                      class="w-28 bg-[#080d1a] border border-amber-500/50 rounded px-2 py-1 text-right text-white font-mono outline-none focus:border-amber-400"
                    />
                    <span v-else>{{ formatMoneda(l.valorUnitario || l.valor_unitario || l.valor_unitario_aplicado || l.precio_unitario || l.tarifa) }}</span>
                  </td>
                  <td class="py-2.5 px-3.5 text-right font-mono font-bold text-amber-300">
                    <div class="flex items-center justify-end gap-1.5">
                      <template v-if="modoAjusteTesoreria">
                        <input
                          :value="calcularSubtotalLinea(l)"
                          @input="marcarSubtotalManual(l, $event.target.value)"
                          type="number"
                          min="0"
                          step="1000"
                          title="Editable directamente. Se recalcula automáticamente al cambiar Cantidad o Tarifa."
                          class="w-32 bg-[#080d1a] rounded px-2 py-1 text-right font-mono font-bold outline-none border"
                          :class="(l._subtotalManual || l.subtotal_manual) ? 'border-cyan-400 text-cyan-300' : 'border-amber-500/50 text-amber-300'"
                        />
                        <button
                          v-if="l._subtotalManual || l.subtotal_manual"
                          type="button"
                          @click="limpiarSubtotalManual(l)"
                          title="Volver a cálculo automático (Cantidad × Tarifa)"
                          class="px-1.5 py-1 rounded bg-cyan-950 hover:bg-cyan-900 text-cyan-300 text-[10px] cursor-pointer"
                        >
                          ↺
                        </button>
                      </template>
                      <span v-else>{{ formatMoneda(calcularSubtotalLinea(l)) }}</span>
                      <button
                        v-if="modoAjusteTesoreria"
                        type="button"
                        @click="eliminarLineaManual(idx)"
                        title="Eliminar fila"
                        class="p-1 rounded bg-rose-950 hover:bg-rose-900 text-rose-300 cursor-pointer"
                      >
                        🗑️
                      </button>
                    </div>
                  </td>
                </tr>

                <!-- Fila de Sobretiempos solo si aplica y NO está suprimida por edición manual -->
                <tr v-if="!modoAjusteTesoreria && !esEdicionManualActiva && Number(edpData?.resumen_financiero?.horas_sobretiempo_totales) > 0 && Number(edpData?.resumen_financiero?.monto_sobretiempo_neto) > 0" class="bg-yellow-500/5">
                  <td class="py-3 px-3.5 font-bold text-yellow-300">
                    ⏱️ Sobretiempo de Izaje en Terreno
                  </td>
                  <td class="py-3 px-3.5 text-slate-400 font-mono">
                    HORAS EXTRA
                  </td>
                  <td class="py-3 px-3 text-center font-mono text-slate-300">
                    Horas
                  </td>
                  <td class="py-3 px-3 text-center font-mono font-bold text-yellow-300">
                    {{ edpData?.resumen_financiero?.horas_sobretiempo_totales }}h
                  </td>
                  <td class="py-3 px-3.5 text-right font-mono text-slate-300">
                    Tarifa Recargo
                  </td>
                  <td class="py-3 px-3.5 text-right font-mono font-bold text-yellow-300">
                    {{ formatMoneda(edpData?.resumen_financiero?.monto_sobretiempo_neto) }}
                  </td>
                </tr>

                <!-- Fila de Descuento de Tesorería si aplica -->
                <tr v-if="modoAjusteTesoreria || descuentoTesoreria > 0" class="bg-red-500/5">
                  <td class="py-3 px-3.5 font-bold text-red-300">
                    🔻 Descuento / Ajuste Especial (Tesorería)
                  </td>
                  <td colspan="3" class="py-3 px-3.5 text-slate-400 font-mono">
                    <input 
                      v-if="modoAjusteTesoreria"
                      v-model="motivoDescuentoTesoreria"
                      type="text"
                      placeholder="Motivo del ajuste o descuento..."
                      class="w-full bg-[#080d1a] border border-red-500/40 rounded px-2 py-1 text-white text-xs outline-none"
                    />
                    <span v-else>{{ motivoDescuentoTesoreria || 'Ajuste comercial aplicado' }}</span>
                  </td>
                  <td class="py-3 px-3.5 text-right font-mono text-slate-400">
                    Monto Descuento:
                  </td>
                  <td class="py-3 px-3.5 text-right font-mono font-bold text-red-400">
                    <input 
                      v-if="modoAjusteTesoreria"
                      v-model.number="descuentoTesoreria"
                      type="number"
                      placeholder="0"
                      class="w-28 bg-[#080d1a] border border-red-500/50 rounded px-2 py-1 text-right text-red-300 font-mono outline-none"
                    />
                    <span v-else>-{{ formatMoneda(descuentoTesoreria) }}</span>
                  </td>
                </tr>
              </tbody>
              <tfoot>
                <!-- Desglose Acumulativo si existen EDPs anteriores facturados (SPEC-139 / REQ-1190) -->
                <template v-if="montoDescuentoEdpAnteriores > 0">
                  <tr class="bg-[#0b1021] text-slate-200 border-t-2 border-white/20 font-mono font-bold">
                    <td colspan="5" class="py-2 px-3.5 text-right text-slate-400 uppercase">SUBTOTAL ACUMULADO OBRA / FAENA:</td>
                    <td class="py-2 px-3.5 text-right text-white font-bold">{{ formatMoneda(montoAcumuladoObraNeto) }}</td>
                  </tr>
                  <tr class="bg-rose-950/20 text-rose-300 font-mono font-bold border-t border-rose-500/20">
                    <td colspan="5" class="py-1.5 px-3.5 text-right uppercase">
                      <span>(-) DEDUCCIÓN EDPS ANTERIORES FACTURADOS</span>
                      <span v-if="edpData?.edps_anteriores_json?.length" class="text-[10px] text-rose-400 ml-1 font-normal">
                        ({{ edpData.edps_anteriores_json.map(e => e.numero_edp || '#' + e.id_edp).join(', ') }})
                      </span>:
                    </td>
                    <td class="py-1.5 px-3.5 text-right text-rose-400 font-black">-{{ formatMoneda(montoDescuentoEdpAnteriores) }}</td>
                  </tr>
                  <tr class="bg-[#080d1a] text-amber-400 font-mono font-black text-sm border-t border-amber-500/30">
                    <td colspan="5" class="py-2 px-3.5 text-right uppercase">(=) SALDO NETO A FACTURAR ESTE PERÍODO:</td>
                    <td class="py-2 px-3.5 text-right text-amber-300 text-sm font-black">{{ formatMoneda(totalNetoCalculado) }}</td>
                  </tr>
                </template>
                <template v-else>
                  <tr class="bg-[#0b1021] text-slate-200 border-t-2 border-white/20 font-mono font-bold">
                    <td colspan="5" class="py-2.5 px-3.5 text-right text-slate-400 uppercase">SUBTOTAL NETO:</td>
                    <td class="py-2.5 px-3.5 text-right text-white font-black">{{ formatMoneda(totalNetoCalculado) }}</td>
                  </tr>
                </template>
                <tr class="bg-[#0b1021] text-slate-200 font-mono">
                  <td colspan="5" class="py-1.5 px-3.5 text-right text-slate-400 uppercase">IVA (19%):</td>
                  <td class="py-1.5 px-3.5 text-right text-slate-300">{{ formatMoneda(ivaCalculado) }}</td>
                </tr>
                <tr class="bg-[#080d1a] text-amber-400 font-mono font-black text-sm border-t border-amber-500/30">
                  <td colspan="5" class="py-2.5 px-3.5 text-right uppercase">TOTAL GENERAL A FACTURAR (BRUTO):</td>
                  <td class="py-2.5 px-3.5 text-right text-amber-300 text-base">{{ formatMoneda(totalBrutoCalculado) }}</td>
                </tr>
              </tfoot>
            </table>
            <datalist id="edp-unidades-estandar">
              <option value="Hora Efectiva" />
              <option value="Horas Dia Minimas" />
              <option value="Horas Mes Minimas" />
              <option value="Horas" />
              <option value="Valor Fijo" />
              <option value="Valor Fijo Diario" />
              <option value="Valor Fijo Mensual" />
              <option value="Traslado Ida" />
              <option value="Traslado Vuelta" />
              <option value="Traslado Ida/Vuelta" />
              <option value="GL" />
            </datalist>
          </div>
        </div>

        <!-- BLOQUE OBSERVACIONES DEL ESTADO DE PAGO (INV-EDP-07) -->
        <div class="bg-[#0b1021] border border-white/10 rounded-xl overflow-hidden shadow-lg p-4">
          <div class="flex items-center justify-between mb-2">
            <h5 class="text-xs font-mono font-bold text-amber-400 uppercase tracking-wider flex items-center gap-2">
              <span>💬 Observaciones del Estado de Pago</span>
            </h5>
            <button
              v-if="!soloLectura && !edpVisadoHito1 && !esFacturado"
              type="button"
              @click="guardarObservacionesEdp"
              :disabled="guardandoObservaciones"
              class="px-3 py-1 bg-amber-500/20 hover:bg-amber-500 text-amber-300 hover:text-slate-950 border border-amber-500/40 rounded-lg font-mono text-[11px] font-bold cursor-pointer transition-colors flex items-center gap-1.5 shadow"
            >
              <span>💾</span>
              <span>{{ guardandoObservaciones ? 'Guardando...' : 'Guardar Observación' }}</span>
            </button>
          </div>
          <div v-if="!soloLectura && !edpVisadoHito1 && !esFacturado">
            <textarea
              v-model="observacionesEdpLocal"
              rows="2"
              placeholder="Ingrese notas u observaciones formales para este corte (quedarán impresas en el PDF para el cliente y visibles internamente)..."
              class="w-full bg-[#080d1a] border border-white/10 focus:border-amber-500/50 rounded-lg p-2.5 text-xs text-white placeholder-slate-500 outline-none resize-none transition-colors"
            ></textarea>
          </div>
          <div v-else class="text-xs text-slate-300 bg-[#080d1a] border border-white/5 rounded-lg p-2.5 whitespace-pre-wrap">
            {{ observacionesEdpLocal || 'Sin observaciones registradas para este Estado de Pago.' }}
          </div>
        </div>

        <!-- RESUMEN DE PERÍODO RENTAL O FIRMAS Y RESPALDOS DE TERRENO -->
        <div v-if="esRentalSinReports" class="bg-violet-950/30 border border-violet-500/40 rounded-xl p-4 space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h5 class="text-xs font-mono font-bold text-violet-200 uppercase tracking-wider flex items-center gap-2">
              <span>📅 Período de Arriendo Corrido (Rental Sin Operador)</span>
            </h5>
            <span class="px-2 py-0.5 rounded bg-violet-500/20 border border-violet-400/40 text-violet-200 text-[10px] font-mono font-bold">
              Período Contractual Rental
            </span>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs font-mono">
            <div class="bg-[#080d1a] border border-white/10 rounded-lg p-3">
              <div class="text-[10px] text-slate-400 uppercase">Desde</div>
              <div class="text-sm font-bold text-white mt-0.5">{{ rentalPeriodoInfo.desde }}</div>
            </div>
            <div class="bg-[#080d1a] border border-white/10 rounded-lg p-3">
              <div class="text-[10px] text-slate-400 uppercase">Hasta</div>
              <div class="text-sm font-bold text-white mt-0.5">{{ rentalPeriodoInfo.hasta }}</div>
            </div>
            <div class="bg-[#080d1a] border border-violet-500/30 rounded-lg p-3">
              <div class="text-[10px] text-violet-300 uppercase">Días Corridos Cobrados</div>
              <div class="text-sm font-black text-emerald-300 mt-0.5">{{ rentalPeriodoInfo.diasCobrados }} días</div>
            </div>
          </div>
          <div class="text-[11px] text-violet-200/90 bg-[#080d1a]/80 border border-violet-500/20 rounded-lg px-3 py-2">
            Regla Contractual: 1 Mes = 30 días + proporcional por días adicionales
          </div>
        </div>
        <div v-else class="bg-[#050810] border border-white/15 rounded-xl p-4 space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h5 class="text-xs font-mono font-bold text-slate-300 uppercase tracking-wider flex items-center gap-2">
              <span>✍️ Respaldos de Terreno Firmados por el Mandante ({{ edpData?.reports_validados?.length || 0 }} Jornadas)</span>
            </h5>
            <button
              v-if="esHabilitadoEdicion && !edpVisadoHito1 && !esFacturado && !soloLectura && (edpData?.reportes_candidatos_corte?.length > 0)"
              type="button"
              @click="guardarJornadasBorradorEdp"
              :disabled="guardandoJornadas"
              class="px-3 py-1 rounded-lg bg-emerald-600/20 hover:bg-emerald-600 text-emerald-300 hover:text-slate-950 border border-emerald-500/40 font-mono text-[11px] font-bold cursor-pointer transition-colors disabled:opacity-50"
            >
              {{ guardandoJornadas ? '⏳ Actualizando...' : '💾 Actualizar Jornadas de este EDP' }}
            </button>
          </div>
          <!-- Selector de Jornadas en Borrador (SPEC-038 INV-EDP-21) -->
          <div
            v-if="esHabilitadoEdicion && !edpVisadoHito1 && !esFacturado && !soloLectura && (edpData?.reportes_candidatos_corte?.length > 0)"
            class="bg-[#080d1a] border border-emerald-500/25 rounded-lg p-3 space-y-2"
          >
            <div class="text-[11px] font-mono text-emerald-300 font-bold">
              Seleccione las jornadas que integran este Estado de Pago ({{ reportesSeleccionadosBorrador.length }} seleccionadas):
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
              <label
                v-for="cand in edpData.reportes_candidatos_corte"
                :key="cand.id_reporte_avance"
                class="flex items-center gap-2 bg-[#050810] border border-white/10 rounded px-2.5 py-1.5 text-[11px] cursor-pointer hover:border-emerald-500/40"
              >
                <input
                  type="checkbox"
                  :value="Number(cand.id_reporte_avance)"
                  v-model="reportesSeleccionadosBorrador"
                  class="rounded border-slate-600 text-emerald-500 bg-slate-950"
                />
                <span class="font-mono text-amber-300 font-bold">{{ formatearFecha(cand.fecha_reporte) }}</span>
                <span class="font-mono text-slate-300">{{ cand.equipo_patente }}</span>
                <span v-if="esReportNoHorarioLocal(cand)" class="ml-auto font-mono text-sky-300 font-bold">{{ Number(cand.horas_operadas ?? cand.horas_facturables ?? 0).toFixed(1) }}h Faena</span>
                <span v-else class="ml-auto font-mono text-emerald-400 font-bold">{{ Number(cand.horas_facturables ?? 0).toFixed(1) }}h</span>
                <span class="text-[9px] font-mono text-slate-400">{{ cand.estado_reporte === 'VALIDADO_ANALISTA' ? 'VAL' : 'DEF' }}</span>
              </label>
            </div>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            <div 
              v-for="rep in edpData?.reports_validados || []" 
              :key="rep.id_reporte_avance"
              class="bg-[#080d1a] border border-white/10 rounded-lg p-3 space-y-2"
            >
              <div class="flex justify-between items-center text-xs">
                <span class="font-bold text-amber-400 font-mono">Día {{ rep.dia_correlativo }} • {{ formatearFecha(rep.fecha_reporte) }}</span>
                <span v-if="esReportNoHorarioLocal(rep)" class="text-sky-300 font-mono text-[11px] font-bold">{{ Number(rep.horas_operadas ?? 0).toFixed(1) }} hrs (Faena)</span>
                <span v-else class="text-emerald-400 font-mono font-bold">{{ Number(rep.horas_facturables ?? 0).toFixed(1) }} hrs</span>
              </div>
              <div class="text-[11px] text-slate-400">
                Grúa: <strong class="text-slate-200 font-mono">{{ rep.equipo_patente }}</strong> ({{ rep.equipo_modelo }})
              </div>
              <!-- Miniatura Firma -->
              <div class="bg-white rounded p-1 flex items-center justify-center h-16 overflow-hidden">
                <img 
                  v-if="rep.cliente_firma_canvas_base64" 
                  :src="rep.cliente_firma_canvas_base64" 
                  alt="Firma Mandante" 
                  class="max-h-full object-contain filter contrast-125"
                />
                <span v-else class="text-slate-400 text-xs italic">Sin imagen de firma</span>
              </div>
              <div class="text-[10px] text-slate-400 text-center truncate">
                Firmó: <strong class="text-slate-200">{{ rep.cliente_nombre || 'Mandante' }}</strong> ({{ rep.cliente_cargo || 'Supervisor' }})
              </div>
            </div>
          </div>
        </div>

        <!-- MÓDULO: SOPORTE DOCUMENTAL - ORDEN DE COMPRA (OC) Y FACTURACIÓN OFICIAL (Spec 60 / REQ-038) -->
        <div class="bg-[#0b1021] border border-blue-500/30 rounded-xl p-5 space-y-4 shadow-xl">
          <div class="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
            <div class="flex items-center gap-2.5">
              <span class="text-xl">📑</span>
              <div>
                <h4 class="text-sm font-black text-white uppercase tracking-wider">Soporte Documental: Orden de Compra (OC) y Facturación</h4>
                <p class="text-[11px] text-slate-400">Adjunta la Orden de Compra del mandante y el PDF de la Factura oficial emitida.</p>
              </div>
            </div>
            <div class="flex items-center gap-2">
              <span
                v-if="esInformativo"
                class="px-2.5 py-1 rounded bg-sky-500/20 text-sky-300 border border-sky-500/40 font-mono text-[11px] font-bold flex items-center gap-1"
              >
                <span>ℹ️</span>
                <span>CORTE REFERENCIAL (EXENTO DTE)</span>
              </span>
              <span 
                v-else-if="esFacturado" 
                class="px-2.5 py-1 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-mono text-[11px] font-bold flex items-center gap-1"
              >
                <span>✓</span>
                <span>EDP FACTURADO CONFORME</span>
              </span>
              <span
                v-else-if="esFacturacionParcial"
                class="px-2.5 py-1 rounded bg-purple-500/20 text-purple-300 border border-purple-500/40 font-mono text-[11px] font-bold flex items-center gap-1"
              >
                <span>🟣</span>
                <span>FACTURACIÓN PARCIAL ({{ facturasEdp.length }} DTE)</span>
              </span>
              <span 
                v-else-if="formOC.numero_oc" 
                class="px-2.5 py-1 rounded bg-blue-500/20 text-blue-300 border border-blue-500/40 font-mono text-[11px] font-bold"
              >
                OC INGRESADA
              </span>
              <span 
                v-else 
                class="px-2.5 py-1 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40 font-mono text-[11px] font-bold"
              >
                PENDIENTE OC / FACTURA
              </span>
            </div>
          </div>

          <div class="grid grid-cols-1 lg:grid-cols-2 gap-5 text-xs">
            <!-- BLOQUE 1: ORDEN DE COMPRA (OC / HES MANDANTE) — HABILITADO PARA COMERCIAL Y CONTABILIDAD -->
            <div class="bg-[#050810] border border-white/10 rounded-xl p-4 space-y-3">
              <div class="flex items-center justify-between">
                <span class="font-bold text-blue-400 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                  <span>📄</span>
                  <span>1. Orden de Compra (OC / HES) — Carga Comercial</span>
                </span>
                <button
                  type="button"
                  @click="asumirSinOcModal"
                  class="px-2 py-0.5 rounded bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[10px] font-bold transition-colors cursor-pointer"
                  title="Marcar cliente sin OC formal y asumir el monto del EDP"
                >
                  ⚖️ Sin OC (Asumir EDP)
                </button>
              </div>

              <!-- FORMULARIO CARGA OC (Siempre habilitado para Comercial y PMO) -->
              <div class="space-y-2.5">
                <div>
                  <label class="block text-[10px] text-slate-400 font-bold uppercase tracking-wider mb-1">N° Orden de Compra / HES Mandante *</label>
                  <input
                    v-model="formOC.numero_oc"
                    type="text"
                    placeholder="ej. OC-7748 o HES-9921"
                    class="w-full bg-[#080d1a] border border-white/15 rounded-lg px-3 py-1.5 text-xs text-white font-mono outline-none focus:border-blue-400"
                  />
                </div>

                <div class="grid grid-cols-2 gap-2">
                  <div>
                    <label class="block text-[10px] text-slate-400 font-bold uppercase tracking-wider mb-1">Fecha Emisión OC</label>
                    <input
                      v-model="formOC.fecha_emision"
                      type="date"
                      class="w-full bg-[#080d1a] border border-white/15 rounded-lg px-2.5 py-1.5 text-xs text-white outline-none focus:border-blue-400"
                    />
                  </div>
                  <div>
                    <label class="block text-[10px] text-slate-400 font-bold uppercase tracking-wider mb-1">Monto Neto OC ($)</label>
                    <input
                      v-model.number="formOC.monto_neto"
                      type="number"
                      placeholder="0"
                      class="w-full bg-[#080d1a] border border-white/15 rounded-lg px-2.5 py-1.5 text-xs text-white font-mono outline-none focus:border-blue-400"
                    />
                  </div>
                </div>

                <!-- Adjunto de OC -->
                <div>
                  <label class="block text-[10px] text-slate-400 font-bold uppercase tracking-wider mb-1">Archivo Adjunto de la OC (PDF o Imagen)</label>
                  <input 
                    type="file" 
                    ref="fileInputOC" 
                    @change="onArchivoOCSeleccionado" 
                    accept=".pdf,.png,.jpg,.jpeg" 
                    class="hidden" 
                  />
                  <div class="flex items-center gap-2">
                    <button
                      type="button"
                      @click="triggerFileInputOC"
                      :disabled="subiendoArchivoOC"
                      class="px-3 py-1.5 bg-blue-600/20 hover:bg-blue-600 text-blue-300 hover:text-white border border-blue-500/40 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <span>📎</span>
                      <span>{{ subiendoArchivoOC ? 'Subiendo...' : (formOC.archivo ? 'Cambiar Adjunto OC' : 'Subir Archivo OC') }}</span>
                    </button>
                    
                    <div v-if="formOC.archivo" class="flex items-center gap-1 bg-white/5 border border-white/10 rounded-lg px-2.5 py-1 max-w-[220px]">
                      <a 
                        :href="getUrlArchivoAdjunto(formOC.archivo)" 
                        target="_blank" 
                        class="text-blue-400 hover:underline truncate font-mono text-[11px]" 
                        :title="formOC.archivo.nombre"
                      >
                        📄 {{ formOC.archivo.nombre }}
                      </a>
                      <button 
                        type="button" 
                        @click="quitarArchivoOC" 
                        class="text-slate-400 hover:text-red-400 text-xs font-bold ml-1 cursor-pointer"
                        title="Quitar archivo"
                      >
                        ✕
                      </button>
                    </div>
                  </div>
                </div>

                <!-- Alerta / Confirmación de RUT en OC -->
                <div
                  v-if="formOC.rut_discrepante"
                  class="bg-amber-500/15 border border-amber-400/50 rounded-lg p-2.5 text-[11px] text-amber-200 font-mono"
                >
                  ⚠️ <strong>RUT DIFERENTE EN OC:</strong> El RUT de la OC (<strong class="text-white">{{ formOC.rut_emisor_oc || 'S/R' }}</strong>) es distinto al RUT del cliente de la OT (<strong class="text-white">{{ edpData?.proyecto?.cliente_rut || 'S/R' }}</strong>). {{ formOC.detalle_alerta_rut || 'Puedes guardarla igualmente si corresponde a razón social relacionada; quedará marcada para facturación.' }}
                </div>
                <div
                  v-else-if="formOC.rut_emisor_oc"
                  class="bg-emerald-500/10 border border-emerald-500/30 rounded-lg p-2 text-[10px] text-emerald-300 font-mono"
                >
                  ✔ RUT detectado en la OC coincide con el cliente de la OT ({{ formOC.rut_emisor_oc }})
                </div>

                <div class="bg-blue-500/10 border border-blue-500/20 rounded-lg p-2 text-[10px] text-blue-300">
                  📩 Al guardar la OC, el sistema envía automáticamente una copia y constancia formal de recepción a <strong>Contabilidad</strong>.
                </div>

                <div class="pt-1 flex justify-end">
                  <button
                    type="button"
                    @click="guardarOcDirecta"
                    :disabled="guardandoOC || !formOC.numero_oc"
                    class="px-4 py-1.5 bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white font-bold rounded-lg text-xs uppercase tracking-wider flex items-center gap-1.5 cursor-pointer shadow"
                  >
                    <span>💾</span>
                    <span>{{ guardandoOC ? 'Enviando a Contabilidad...' : 'Guardar OC y Enviar a Contabilidad' }}</span>
                  </button>
                </div>
              </div>
            </div>

            <!-- BLOQUE 2 (MODO INFORMATIVO): NOTA DE EXENCIÓN DE FACTURACIÓN DTE -->
            <div v-if="esInformativo" id="bloque-factura-laudus-edp" class="bg-sky-950/20 border border-sky-500/35 rounded-xl p-4 flex flex-col justify-between gap-4">
              <div class="space-y-3">
                <div class="flex items-center justify-between gap-2">
                  <span class="font-bold text-sky-300 uppercase tracking-wider text-[11px] flex items-center gap-1.5 font-mono">
                    <span>ℹ️</span>
                    <span>2. Facturación Electrónica DTE — No Aplica</span>
                  </span>
                  <span class="text-[10px] text-sky-300 font-mono font-bold bg-sky-500/15 px-2 py-0.5 rounded border border-sky-500/30 uppercase">
                    No Facturable
                  </span>
                </div>

                <div class="bg-[#050810]/90 border border-sky-500/25 rounded-xl p-4 space-y-2 text-xs">
                  <div class="font-bold text-white flex items-center gap-2">
                    <span>📋</span>
                    <span>Corte Referencial — No Genera Facturación DTE</span>
                  </div>
                  <p class="text-slate-300 leading-relaxed text-[11.5px]">
                    Este corte fue emitido como <strong class="text-sky-300 font-mono">EDP INFORMATIVO</strong> exclusivamente para control y reporte de avance ante el mandante.
                  </p>
                  <ul class="list-disc list-inside text-slate-400 space-y-1 text-[11px]">
                    <li>No ingresa a la bandeja de Contabilidad ni genera facturación DTE en Laudus.</li>
                    <li>No bloquea jornadas: los reportes incluidos siguen <strong class="text-sky-300">100% disponibles</strong> para futuros EDPs de Cobro.</li>
                  </ul>
                </div>
              </div>

              <div v-if="puedeAnularBorrador" class="pt-2 border-t border-sky-500/20 flex justify-end">
                <button
                  type="button"
                  @click="anularBorradorEdp"
                  :disabled="anulandoBorrador"
                  class="px-3.5 py-1.5 rounded-lg bg-red-950/60 hover:bg-red-600 text-red-300 hover:text-white border border-red-500/40 text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <span>🗑️</span>
                  <span>{{ anulandoBorrador ? 'Anulando...' : 'Dejar sin Efecto / Anular EDP Informativo' }}</span>
                </button>
              </div>
            </div>

            <!-- BLOQUE 2 (MODO DE_COBRO): TABLA RELACIONAL MULTI-FACTURA DTE + FORMULARIO LAUDUS -->
            <div v-else id="bloque-factura-laudus-edp" class="bg-[#050810] border border-emerald-500/25 rounded-xl p-4 space-y-3">
              <div class="flex items-center justify-between gap-2">
                <span class="font-bold text-emerald-400 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                  <span>🧾</span>
                  <span>2. Facturas Electrónicas DTE (Laudus — Multi-Factura)</span>
                </span>
                <span v-if="reconociendoPdfLaudus" class="text-[10px] text-cyan-300 font-bold bg-cyan-500/15 px-2 py-0.5 rounded border border-cyan-500/30 animate-pulse">
                  Analizando PDF Laudus...
                </span>
                <span v-else-if="esFacturado" class="text-[10px] text-emerald-400 font-bold bg-emerald-500/15 px-2 py-0.5 rounded border border-emerald-500/30">
                  ✓ Facturado Conforme ({{ facturasEdp.length || 1 }} DTE)
                </span>
                <span v-else-if="esFacturacionParcial || (facturasEdp.length > 0 && saldoPendienteFacturarEdp > 0)" class="text-[10px] text-purple-300 font-bold bg-purple-500/15 px-2 py-0.5 rounded border border-purple-500/30">
                  🟣 Fact. Parcial ({{ facturasEdp.length }} DTE)
                </span>
                <span v-else-if="facturasEdp.length > 0" class="text-[10px] text-emerald-400 font-bold bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
                  {{ facturasEdp.length }} DTE en Sistema
                </span>
              </div>

              <!-- RESUMEN FINANCIERO DEL EDP: TOTAL NETO | FACTURADO ACUMULADO | SALDO PENDIENTE (SPEC-141) -->
              <div class="grid grid-cols-3 gap-2 bg-[#080d1a] border border-white/10 rounded-xl p-3 text-center font-mono">
                <div class="space-y-0.5">
                  <span class="text-[9.5px] uppercase text-slate-400 font-bold block">Total Neto EDP</span>
                  <span class="text-xs sm:text-sm font-black text-white">{{ formatMoneda(totalNetoEdp) }}</span>
                </div>
                <div class="space-y-0.5 border-x border-white/10 px-1">
                  <span class="text-[9.5px] uppercase text-slate-400 font-bold block">Facturado Acumulado</span>
                  <span class="text-xs sm:text-sm font-black text-emerald-400">{{ formatMoneda(montoFacturadoAcumuladoEdp) }}</span>
                </div>
                <div class="space-y-0.5">
                  <span class="text-[9.5px] uppercase text-slate-400 font-bold block">Saldo Pendiente</span>
                  <span
                    class="text-xs sm:text-sm font-black"
                    :class="saldoPendienteFacturarEdp <= 0 && facturasEdp.length > 0 ? 'text-emerald-400' : 'text-amber-400'"
                  >
                    {{ formatMoneda(saldoPendienteFacturarEdp) }}
                  </span>
                </div>
              </div>

              <!-- TABLA RELACIONAL DE FACTURAS DTE CARGADAS EN ESTE EDP (tedp_factura_dte) -->
              <div v-if="facturasEdp.length > 0" class="border border-white/10 rounded-xl overflow-hidden bg-[#080d1a]">
                <div class="px-3 py-1.5 bg-white/5 border-b border-white/10 flex items-center justify-between text-[10px] font-mono">
                  <span class="font-bold uppercase text-slate-300">Facturas DTE Cargadas en este EDP ({{ facturasEdp.length }})</span>
                  <span v-if="saldoPendienteFacturarEdp <= 0" class="text-emerald-400 font-bold">✔ Saldo 100% Cubierto</span>
                  <span v-else class="text-purple-300 font-bold">🟣 Pendiente: {{ formatMoneda(saldoPendienteFacturarEdp) }}</span>
                </div>
                <div class="overflow-x-auto">
                  <table class="w-full text-left text-[11px] border-collapse font-mono">
                    <thead>
                      <tr class="bg-[#0b1021] text-slate-400 border-b border-white/10 text-[9.5px] uppercase">
                        <th class="py-1.5 px-2.5">Folio DTE</th>
                        <th class="py-1.5 px-2">Fecha</th>
                        <th class="py-1.5 px-2 text-right">Neto</th>
                        <th class="py-1.5 px-2 text-right">Total Bruto</th>
                        <th class="py-1.5 px-2 text-center">PDF</th>
                        <th v-if="(!esFacturado && !soloLectura) || esSoloAdminReversa" class="py-1.5 px-2 text-center">Acción</th>
                      </tr>
                    </thead>
                    <tbody class="divide-y divide-white/5 text-slate-200">
                      <tr v-for="dte in facturasEdp" :key="dte.id_factura_dte || dte.folio_dte" class="hover:bg-white/[0.03]">
                        <td class="py-2 px-2.5 font-black text-emerald-400 whitespace-nowrap">
                          #{{ dte.folio_dte }}
                          <span v-if="dte.registrado_por_nombre" class="block text-[9px] font-normal text-cyan-300">{{ dte.registrado_por_nombre }}</span>
                        </td>
                        <td class="py-2 px-2 text-slate-300 whitespace-nowrap">{{ formatearFecha(dte.fecha_emision || dte.fecha_facturacion) }}</td>
                        <td class="py-2 px-2 text-right text-white font-bold whitespace-nowrap">{{ formatMoneda(dte.monto_neto) }}</td>
                        <td class="py-2 px-2 text-right text-emerald-300 whitespace-nowrap">{{ formatMoneda(dte.monto_total || dte.monto_bruto) }}</td>
                        <td class="py-2 px-2 text-center whitespace-nowrap">
                          <a
                            v-if="dte.archivo_url || dte.archivo"
                            :href="getUrlArchivoDte(dte)"
                            target="_blank"
                            class="px-2 py-0.5 rounded bg-emerald-500/15 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/30 text-[10px] font-bold no-underline inline-flex items-center gap-1"
                          >
                            <span>Ver PDF</span>
                            <span>↗</span>
                          </a>
                          <span v-else class="text-slate-600">—</span>
                        </td>
                        <td v-if="(!esFacturado && !soloLectura) || esSoloAdminReversa" class="py-2 px-2 text-center whitespace-nowrap">
                          <button
                            v-if="dte.id_factura_dte && esFacturado && esSoloAdminReversa"
                            type="button"
                            @click="abrirModalDesvincularDteFes(dte)"
                            :disabled="eliminandoDteId === dte.id_factura_dte"
                            class="px-2 py-0.5 rounded bg-amber-950/70 hover:bg-amber-500 text-amber-200 hover:text-slate-950 border border-amber-500/50 text-[10px] font-bold transition-colors cursor-pointer disabled:opacity-50"
                            title="Desvincular factura DTE con motivo / Nota de Crédito y PIN FES (Solo Administrador)"
                          >
                            {{ eliminandoDteId === dte.id_factura_dte ? '...' : '🔓 Desvincular (FES)' }}
                          </button>
                          <button
                            v-else-if="dte.id_factura_dte && !esFacturado && !soloLectura"
                            type="button"
                            @click="eliminarFacturaDte(dte)"
                            :disabled="eliminandoDteId === dte.id_factura_dte"
                            class="px-2 py-0.5 rounded bg-red-950/60 hover:bg-red-600 text-red-300 hover:text-white border border-red-500/40 text-[10px] font-bold transition-colors cursor-pointer disabled:opacity-50"
                            title="Eliminar esta factura DTE para corregir error de carga"
                          >
                            {{ eliminandoDteId === dte.id_factura_dte ? '...' : 'Eliminar' }}
                          </button>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              <!-- FORMULARIO CARGA DE FACTURA DTE (Habilitado mientras !esFacturado, incluso en FACTURACION_PARCIAL para 2ª/3ª factura) -->
              <div v-if="!soloLectura && !esFacturado" class="space-y-2.5 pt-1">
                <div v-if="facturasEdp.length > 0" class="flex items-center justify-between gap-2 bg-purple-500/10 border border-purple-500/30 rounded-lg px-2.5 py-1.5 text-[10.5px] font-mono">
                  <span class="text-purple-200 font-bold">➕ Cargar {{ facturasEdp.length + 1 }}ª Factura DTE sobre este EDP</span>
                  <button
                    v-if="esAprobadorContabilidad && flujoEdp?.firma_1_analista"
                    type="button"
                    @click="abrirModalPinFes(2)"
                    class="px-2 py-0.5 rounded bg-emerald-600/30 hover:bg-emerald-600 text-emerald-200 hover:text-white border border-emerald-500/40 font-bold text-[10px] cursor-pointer transition-colors"
                  >
                    🔏 Firmar / Aprobar EDP Actual
                  </button>
                </div>

                <div>
                  <label class="block text-[10px] text-slate-400 font-bold uppercase tracking-wider mb-1">N° de Factura Emitida (Folio DTE) *</label>
                  <input
                    v-model="formFactura.factura_numero"
                    type="text"
                    placeholder="ej. 14250"
                    class="w-full bg-[#080d1a] border border-white/15 rounded-lg px-3 py-1.5 text-xs text-white font-mono outline-none focus:border-emerald-400"
                  />
                </div>

                <div class="grid grid-cols-3 gap-2">
                  <div>
                    <label class="block text-[10px] text-slate-400 font-bold uppercase tracking-wider mb-1">Fecha Factura</label>
                    <input
                      v-model="formFactura.fecha_facturacion"
                      type="date"
                      class="w-full bg-[#080d1a] border border-white/15 rounded-lg px-2 py-1.5 text-xs text-white outline-none focus:border-emerald-400"
                    />
                  </div>
                  <div>
                    <label class="block text-[10px] text-slate-400 font-bold uppercase tracking-wider mb-1">Monto Neto ($)</label>
                    <input
                      v-model.number="formFactura.monto_neto"
                      type="number"
                      class="w-full bg-[#080d1a] border border-white/15 rounded-lg px-2 py-1.5 text-xs text-white font-mono outline-none focus:border-emerald-400"
                    />
                  </div>
                  <div>
                    <label class="block text-[10px] text-slate-400 font-bold uppercase tracking-wider mb-1">Monto Bruto ($)</label>
                    <input
                      v-model.number="formFactura.monto_bruto"
                      type="number"
                      class="w-full bg-[#080d1a] border border-white/15 rounded-lg px-2 py-1.5 text-xs text-white font-mono outline-none focus:border-emerald-400"
                    />
                  </div>
                </div>

                <!-- Adjunto de Factura -->
                <div>
                  <label class="block text-[10px] text-slate-400 font-bold uppercase tracking-wider mb-1">Archivo Adjunto de la Factura (PDF)</label>
                  <input 
                    type="file" 
                    ref="fileInputFactura" 
                    @change="onArchivoFacturaSeleccionado" 
                    accept=".pdf,.png,.jpg,.jpeg" 
                    class="hidden" 
                  />
                  <div class="flex items-center gap-2">
                    <button
                      type="button"
                      @click="triggerFileInputFactura"
                      :disabled="subiendoArchivoFactura"
                      class="px-3 py-1.5 bg-emerald-600/20 hover:bg-emerald-600 text-emerald-300 hover:text-white border border-emerald-500/40 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <span>📎</span>
                      <span>{{ subiendoArchivoFactura ? 'Subiendo...' : (formFactura.archivo ? 'Cambiar Factura PDF' : 'Subir Factura PDF') }}</span>
                    </button>
                    
                    <div v-if="formFactura.archivo" class="flex items-center gap-1 bg-white/5 border border-white/10 rounded-lg px-2.5 py-1 max-w-[220px]">
                      <a 
                        :href="getUrlArchivoAdjunto(formFactura.archivo)" 
                        target="_blank" 
                        class="text-emerald-400 hover:underline truncate font-mono text-[11px]" 
                        :title="formFactura.archivo.nombre"
                      >
                        📄 {{ formFactura.archivo.nombre }}
                      </a>
                      <button 
                        type="button" 
                        @click="formFactura.archivo = null" 
                        class="text-slate-400 hover:text-red-400 text-xs font-bold ml-1 cursor-pointer"
                        title="Quitar archivo"
                      >
                        ✕
                      </button>
                    </div>
                  </div>
                </div>

                <div>
                  <label class="block text-[10px] text-slate-400 font-bold uppercase tracking-wider mb-1">Observaciones de Facturación</label>
                  <input
                    v-model="formFactura.observaciones"
                    type="text"
                    placeholder="ej. Facturado vía Laudus ERP, crédito 30 días..."
                    class="w-full bg-[#080d1a] border border-white/15 rounded-lg px-3 py-1 text-xs text-white outline-none focus:border-emerald-400"
                  />
                </div>

                <div class="pt-1 flex flex-wrap justify-end gap-2">
                  <button
                    type="button"
                    @click="guardarFacturaYConcluir(false)"
                    :disabled="guardandoFactura || !formFactura.factura_numero"
                    class="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white font-bold rounded-lg text-xs transition-colors cursor-pointer shadow"
                    title="Registrar esta factura DTE en el EDP (sin cerrar ni firmar aprobación contable)"
                  >
                    {{ guardandoFactura ? 'Guardando...' : (facturasEdp.length > 0 ? '+ Agregar Factura DTE' : '🧾 Guardar y Asociar Factura DTE') }}
                  </button>
                  <button
                    v-if="esAprobadorContabilidad"
                    type="button"
                    @click="guardarFacturaYAbrirFirmaPaso2"
                    :disabled="guardandoFactura || !formFactura.factura_numero || !flujoEdp?.firma_1_analista"
                    class="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-black rounded-lg text-xs uppercase tracking-wider flex items-center gap-1.5 cursor-pointer shadow-lg shadow-emerald-600/30"
                  >
                    <span>🔏</span>
                    <span>{{ guardandoFactura ? 'Guardando...' : 'Guardar Factura y Aprobar EDP (FES)' }}</span>
                  </button>
                </div>
              </div>

              <!-- ESTADO CERRADO CONFORME -->
              <div v-else-if="esFacturado" class="bg-emerald-950/20 border border-emerald-500/30 rounded-xl p-3 text-center space-y-1 font-mono">
                <span class="text-emerald-300 font-bold text-xs block">✅ Facturación Conforme Cerrada</span>
                <span class="text-[10.5px] text-slate-400 block">
                  Este Estado de Pago se encuentra completamente facturado y certificado en Contabilidad.
                </span>
              </div>

              <!-- MODO SOLO LECTURA KANBAN -->
              <div v-else-if="facturasEdp.length === 0" class="py-5 text-center text-slate-500 italic text-xs">
                Pendiente de facturación contable. Emisión y registro DTE administrados en PMO.
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- FOOTER ACCIONES -->
      <div class="bg-[#050810] px-6 py-4 border-t border-white/10 flex justify-between items-center flex-shrink-0">
        <div class="text-xs text-slate-400">
          {{ esInformativo ? 'Dossier referencial de avance para mandante — Sin efecto tributario ni bloqueo de jornadas.' : 'Documento válido para tramitación de HES y Facturación Electrónica.' }}
        </div>
        <div class="flex items-center gap-3">
          <!-- DEV-17 / SPEC-038 §16: Botón Reversar EDP (SOLO ADMIN) -->
          <button
            v-if="puedeReversarEdpAdmin"
            type="button"
            @click="abrirModalReversaEdp"
            class="px-3.5 py-2 rounded-lg bg-amber-500/20 hover:bg-amber-500 text-amber-200 hover:text-slate-950 text-xs font-black border border-amber-500/50 transition-all flex items-center gap-1.5 cursor-pointer shadow-sm"
            :title="tieneCandadoTributarioDte ? 'Candado Tributario Activo: desvincule primero la Factura DTE' : 'Reversión Controlada de EDP con PIN FES (Solo Administrador)'"
          >
            <span>⏪</span>
            <span>Reversar EDP</span>
          </button>

          <!-- Botón Anular Borrador / EDP Informativo (SPEC-139 / SPEC-141) -->
          <button
            v-if="puedeAnularBorrador"
            type="button"
            @click="anularBorradorEdp"
            :disabled="anulandoBorrador"
            class="px-3.5 py-2 rounded-lg bg-red-950/60 hover:bg-red-600 text-red-300 hover:text-white text-xs font-bold border border-red-500/50 transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shadow-sm"
            :title="esInformativo ? 'Deja sin efecto este EDP Informativo' : 'Anula este borrador y libera todos los reportes diarios asociados para que queden disponibles nuevamente'"
          >
            <span>🗑️</span>
            <span>{{ anulandoBorrador ? 'Anulando...' : (esInformativo ? 'Anular EDP Informativo' : 'Anular Borrador y Liberar Días') }}</span>
          </button>

          <button 
            v-if="modoAjusteTesoreria"
            type="button"
            @click="guardarAjustesTesoreria" 
            :disabled="guardandoAjustes"
            class="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-lg text-xs font-black uppercase tracking-wider transition-colors cursor-pointer flex items-center gap-1.5 shadow-lg shadow-emerald-600/30"
          >
            <span>💾</span>
            <span>{{ guardandoAjustes ? 'Guardando Ajustes...' : 'Guardar Ajustes en EDP' }}</span>
          </button>

          <button 
            v-if="edpVisadoHito1"
            @click="descargarDossierPdf" 
            :disabled="descargandoPdf"
            class="px-3.5 py-2 rounded-lg bg-red-600/20 hover:bg-red-600 text-red-200 hover:text-white text-xs font-bold border border-red-500/40 transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <span>📄 {{ descargandoPdf ? 'Generando PDF...' : 'PDF Oficial ↗' }}</span>
          </button>
          <button 
            @click="cerrar" 
            class="px-5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-lg text-xs font-black uppercase tracking-wider transition-colors cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      </div>

    </div>

    <!-- SUBMODAL: DEVOLVER / RECHAZAR EDP DE CONTABILIDAD A CONTROL DE GESTIÓN (YIARA MENDOZA) -->
    <div v-if="modalDevolucionContaAbierto" class="fixed inset-0 z-[10000] flex items-center justify-center bg-black/85 backdrop-blur-sm p-4">
      <div class="bg-[#0b1021] border border-red-500/40 rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl p-6 space-y-4 text-slate-200">
        <div class="flex justify-between items-start border-b border-white/10 pb-3">
          <div class="flex items-center gap-2.5">
            <span class="text-2xl">↩️</span>
            <div>
              <h4 class="text-sm font-black text-white uppercase tracking-wider">Devolver EDP a Control de Gestión (Yiara Mendoza)</h4>
              <p class="text-[11px] text-slate-400 mt-0.5">
                {{ edpData?.proyecto?.codi_proyecto || 'OT' }} — {{ edpData?.proyecto?.cliente_nombre || 'Mandante' }}
              </p>
            </div>
          </div>
          <button @click="modalDevolucionContaAbierto = false" class="text-slate-400 hover:text-white text-xl font-bold cursor-pointer">✕</button>
        </div>

        <div class="space-y-2 text-xs">
          <label class="block text-red-300 font-bold uppercase tracking-wider text-[10px]">
            Observación de Contabilidad (Motivo del Rechazo / Devolución) *
          </label>
          <textarea
            v-model="observacionDevolucionTexto"
            rows="4"
            placeholder="Indica el motivo por el cual Contabilidad devuelve este EDP a Yiara Mendoza (ej. diferencia en horas facturables vs OC, tarifa a corregir, falta respaldo de report)..."
            class="w-full bg-[#050810] border border-white/20 rounded-xl p-3 text-xs text-white outline-none focus:border-red-400 resize-none"
          ></textarea>
          <p class="text-[11px] text-slate-400">
            Al confirmar, el EDP saldrá de la bandeja de facturación de Contabilidad, quedará observado para Yiara Mendoza y se enviará notificación automática por correo con Deep Link directo.
          </p>
        </div>

        <div class="flex justify-end gap-3 pt-2">
          <button
            type="button"
            @click="modalDevolucionContaAbierto = false"
            class="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs font-bold cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            @click="confirmarDevolucionEdpConta"
            :disabled="procesandoDevolucionConta || !observacionDevolucionTexto.trim()"
            class="px-5 py-2 bg-red-600 hover:bg-red-500 disabled:opacity-40 text-white font-black rounded-lg text-xs uppercase tracking-wider flex items-center gap-2 cursor-pointer shadow-lg shadow-red-600/30"
          >
            <span>↩️</span>
            <span>{{ procesandoDevolucionConta ? 'Devolviendo...' : 'Confirmar Devolución a Yiara' }}</span>
          </button>
        </div>
      </div>
    </div>

    <!-- SUBMODAL: SOLICITUD DE MODIFICACIÓN DE EDP (RFC) (Spec 59 / REQ-037) -->
    <div v-if="modalSolicitudRfcAbierto" class="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-4">
      <div class="bg-[#0b1021] border border-amber-500/40 rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl p-6 space-y-5 animate-in fade-in zoom-in duration-200">
        <div class="flex justify-between items-start border-b border-white/10 pb-3">
          <div>
            <div class="flex items-center gap-2">
              <span class="text-xl">📝</span>
              <h3 class="text-base font-black text-white uppercase tracking-wider">Solicitud de Modificación en EDP</h3>
            </div>
            <p class="text-xs text-slate-400 mt-1">
              {{ edpData?.proyecto?.codi_proyecto || 'OT' }} — {{ edpData?.proyecto?.cliente_nombre || 'Mandante' }}
            </p>
          </div>
          <button @click="modalSolicitudRfcAbierto = false" class="text-slate-400 hover:text-white text-xl font-bold cursor-pointer">✕</button>
        </div>

        <div class="space-y-4 text-xs">
          <!-- Tipo de Modificación -->
          <div>
            <label class="block text-slate-300 font-bold mb-1.5 uppercase tracking-wider text-[10px]">
              Tipo de Ajuste Requerido *
            </label>
            <select 
              v-model="formRfc.tipo_modificacion"
              class="w-full bg-[#050810] border border-white/20 rounded-lg px-3 py-2 text-xs text-white outline-none focus:border-amber-400 cursor-pointer"
            >
              <option value="Tarifa / Precio Unitario">Tarifa / Precio Unitario (Grúa, Camión, Equipos)</option>
              <option value="Jornadas / Horas Faena">Jornadas / Horas Faena / Sobretiempos</option>
              <option value="Fletes y Traslados">Fletes y Traslados de Faena</option>
              <option value="Descuento Comercial">Descuento Comercial / Liquidación Especial</option>
              <option value="Otro Requerimiento Financiero">Otro Requerimiento Financiero</option>
            </select>
          </div>

          <!-- Detalle / Justificación -->
          <div>
            <label class="block text-slate-300 font-bold mb-1.5 uppercase tracking-wider text-[10px]">
              Detalle y Justificación del Cambio *
            </label>
            <textarea 
              v-model="formRfc.descripcion"
              rows="4"
              placeholder="Explica qué tarifa o valor se debe modificar y por qué motivo (ej. 'Favor aplicar descuento de $50.000 pactado con cliente por espera de portón o ajustar horas grúa 70T de $90.000 a $85.000')..."
              class="w-full bg-[#050810] border border-white/20 rounded-lg px-3 py-2 text-xs text-white outline-none focus:border-amber-400 resize-none"
            ></textarea>
          </div>

          <!-- Monto Estimado -->
          <div>
            <label class="block text-slate-300 font-bold mb-1.5 uppercase tracking-wider text-[10px]">
              Monto Estimado del Ajuste o Descuento ($ Neto - Opcional)
            </label>
            <input 
              v-model.number="formRfc.monto_estimado"
              type="number"
              placeholder="ej. 50000"
              class="w-full bg-[#050810] border border-white/20 rounded-lg px-3 py-2 text-xs text-white font-mono outline-none focus:border-amber-400"
            />
          </div>

          <div class="bg-blue-500/10 border border-blue-500/20 rounded-lg p-3 text-[11px] text-blue-300 flex items-start gap-2">
            <span>ℹ️</span>
            <span>Al enviar este requerimiento, se notificará de inmediato a <strong>Pamela Seguel (Gerente de Tesorería)</strong> y <strong>Sergio Gajardo (Administrador)</strong> vía <strong>Email Transaccional</strong> y <strong>WhatsApp</strong> con un enlace directo a este EDP.</span>
          </div>
        </div>

        <div class="flex justify-end gap-3 pt-2">
          <button
            type="button"
            @click="modalSolicitudRfcAbierto = false"
            class="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs font-bold cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            @click="enviarSolicitudModificacion"
            :disabled="enviandoRfc || !formRfc.descripcion.trim()"
            class="px-5 py-2 bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-slate-950 font-black rounded-lg text-xs uppercase tracking-wider flex items-center gap-2 cursor-pointer shadow-lg shadow-amber-500/20"
          >
            <span>{{ enviandoRfc ? 'Enviando...' : '🚀 Enviar a Tesorería y Administración' }}</span>
          </button>
        </div>
      </div>
    </div>

    <!-- MODAL DE PREVISUALIZACIÓN DE PDF A PANTALLA COMPLETA CON FIRMA FES INTEGRADA -->
    <Teleport to="body">
      <div 
        v-if="modalPrevisualizacionPdfEdpAbierto" 
        class="fixed inset-0 z-[9999] w-screen h-screen bg-[#070b16] flex flex-col m-0 p-0 overflow-hidden animate-fadeIn"
      >
        <!-- Header Modal Previsualización -->
        <header class="h-12 bg-slate-900 border-b border-white/10 px-4 flex items-center justify-between shrink-0 z-20">
          <div class="flex items-center gap-3 min-w-0">
            <span class="text-lg">📄</span>
            <div class="flex items-center gap-2 truncate">
              <h3 class="text-xs sm:text-sm font-bold text-white uppercase tracking-wider font-mono truncate">
                Previsualización Oficial de Estado de Pago: {{ edpData?.numero_edp || ('EDP-' + (edpData?.proyecto?.id_proyecto || edpData?.id_proyecto || '')) }}
              </h3>
              <span
                class="px-2 py-0.5 rounded text-[10px] font-mono font-bold shrink-0 border"
                :class="esInformativo ? 'bg-sky-500/20 text-sky-300 border-sky-500/30' : (esFacturado ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30' : 'bg-blue-500/20 text-blue-300 border-blue-500/30')"
              >
                {{ esInformativo ? 'INFORMATIVO (NO FACTURABLE)' : (esFacturado ? 'FACTURADO' : etiquetaEstadoFlujoEdp) }}
              </span>
            </div>
          </div>

          <!-- Acciones Header Previsualización -->
          <div class="flex items-center gap-3 shrink-0">
            <button 
              v-if="edpVisadoHito1"
              type="button" 
              @click="descargarDossierPdf"
              class="px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold border border-white/15 flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <span>↗ Abrir en Pestaña</span>
            </button>
            <span
              v-else
              class="px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-300 border border-amber-500/40 text-[11px] font-mono font-bold"
            >
              ⏳ Borrador sin Firma FES (Vista previa interna)
            </span>

            <button 
              type="button"
              @click="modalPrevisualizacionPdfEdpAbierto = false"
              class="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-rose-900/60 text-slate-300 hover:text-white transition-colors text-xs font-bold flex items-center gap-1 cursor-pointer"
              title="Cerrar Previsualización"
            >
              <span>✕</span> <span>Cerrar</span>
            </button>
          </div>
        </header>

        <!-- CUERPO DIVIDIDO: PDF PURO A LA IZQUIERDA (TODO EL ESPACIO) + PANEL DE FIRMA A LA DERECHA -->
        <div class="flex-1 flex flex-col md:flex-row w-full h-[calc(100vh-48px)] overflow-hidden">
          
          <!-- VISOR PDF PURO (OCUPA TODO EL ANCHO DISPONIBLE) -->
          <main class="flex-1 h-full bg-[#1e293b] relative overflow-hidden flex flex-col">
            <iframe 
              v-if="urlPdfPreviewEdpIframe"
              :src="urlPdfPreviewEdpIframe" 
              class="w-full h-full border-0 block bg-white"
              title="Visor PDF EDP"
            ></iframe>
            <div v-else class="flex-1 flex items-center justify-center text-slate-400 text-xs font-mono">
              Cargando documento PDF...
            </div>
          </main>

          <!-- PANEL DERECHO DE FIRMA FES CON PIN -->
          <aside class="w-full md:w-[370px] lg:w-[380px] h-full bg-[#0a0f1d] border-t md:border-t-0 md:border-l border-white/10 flex flex-col justify-between p-5 overflow-y-auto shrink-0 z-10 shadow-2xl">
            <div class="space-y-4">
              
              <!-- Encabezado del Panel -->
              <div class="border-b border-white/10 pb-3">
                <div class="flex items-center justify-between">
                  <span :class="esInformativo ? 'text-sky-300' : 'text-emerald-400'" class="text-[11px] font-mono font-bold uppercase tracking-wider flex items-center gap-1.5">
                    <span>🔏</span> Firma Electrónica FES
                  </span>
                  <span
                    class="text-[10px] font-mono px-2 py-0.5 rounded font-bold border"
                    :class="esInformativo ? 'bg-sky-500/20 text-sky-300 border-sky-500/30' : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'"
                  >
                    {{ esInformativo ? 'Hito Único (Informativo)' : (pasoFirmaSeleccionado === 1 ? 'Hito 1 de 2' : 'Hito 2 de 2') }}
                  </span>
                </div>
                <h3 class="text-sm font-extrabold text-white mt-1">
                  {{ esInformativo ? 'Emisión / Visación EDP Informativo' : (pasoFirmaSeleccionado === 1 ? 'Hito 1: Control de Gestión (Yiara Mendoza)' : 'Hito 2: Aprobación Contabilidad (Maritza Seguel)') }}
                </h3>
                <p class="text-[11px] text-slate-400 mt-0.5">
                  Revise el documento a la izquierda e ingrese su PIN de 4 dígitos para certificar el Estado de Pago.
                </p>
              </div>

              <!-- Si no está cerrado conforme o se solicitó firma explícita -->
              <div v-if="(!esFacturado || forzarFirmaEnPreview) && !(pasoFirmaSeleccionado === 2 && !esInformativo && !esAprobadorContabilidad)" class="space-y-4">

                <!-- REQ-1198: Switch Configuración Dossier Ejecutivo antes de firmar -->
                <div v-if="esAutorizadoBorradorEdp && !edpVisadoHito1" class="bg-slate-900/80 border border-emerald-500/30 rounded-xl p-3 space-y-1.5">
                  <label class="flex items-start gap-2 cursor-pointer select-none text-[11px] font-mono text-emerald-300 font-bold">
                    <input
                      type="checkbox"
                      v-model="excluirAnexosDossier"
                      @change="toggleConfigDossierAnexos"
                      :disabled="guardandoConfigDossier || edpVisadoHito1 || (esFacturado && Boolean(flujoEdp?.firma_2_contabilidad))"
                      class="mt-0.5 w-4 h-4 rounded border-slate-700 text-emerald-600 focus:ring-emerald-500 bg-slate-950 cursor-pointer disabled:opacity-50"
                    />
                    <span>Excluir respaldos escaneados y adjuntos secundarios (Dossier Ejecutivo para Cliente)</span>
                  </label>
                  <p class="text-[10px] text-slate-400 pl-6 leading-snug">
                    {{ guardandoConfigDossier ? 'Actualizando visor PDF...' : (excluirAnexosDossier ? 'Dossier limpio (Carátula + 1 plana FES por Report). Refresco automático.' : 'Dossier extendido con respaldos escaneados y adjuntos.') }}
                  </p>
                </div>
                
                <!-- GESTIÓN DE COPIA AL CLIENTE MANDANTE (HITO 1 - YARA MENDOZA - SPEC 127) -->
                <div v-if="pasoFirmaSeleccionado === 1" class="bg-slate-900/80 border border-emerald-500/30 rounded-xl p-3.5 space-y-2.5">
                  <div class="flex items-center justify-between">
                    <label class="text-[11px] font-mono font-bold uppercase tracking-wider text-emerald-400 flex items-center gap-2 cursor-pointer select-none">
                      <input 
                        type="checkbox" 
                        v-model="enviarCopiaCliente"
                        class="w-4 h-4 rounded border-slate-700 text-emerald-600 focus:ring-emerald-500 bg-slate-950 cursor-pointer"
                      />
                      <span>Enviar copia al Cliente</span>
                    </label>
                    <span 
                      class="text-[9px] font-mono px-2 py-0.5 rounded font-bold border transition-colors"
                      :class="enviarCopiaCliente ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30' : 'bg-slate-800 text-slate-400 border-slate-700'"
                    >
                      {{ enviarCopiaCliente ? 'COPIA ACTIVA' : 'OMITIDO' }}
                    </span>
                  </div>

                  <div v-if="enviarCopiaCliente" class="space-y-1">
                    <span class="text-[10px] text-slate-400 block font-mono">Casilla de correo del Mandante:</span>
                    <input 
                      v-model="emailClienteCopia"
                      type="email"
                      placeholder="ej. facturacion@cliente.cl"
                      class="w-full bg-slate-950 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono outline-none focus:border-emerald-400"
                    />
                    <span v-if="errorEmailCliente" class="text-[10px] text-rose-400 font-mono block">
                      ⚠️ Ingrese una casilla de correo válida para el reenvío
                    </span>
                  </div>
                  <div v-else class="text-[10px] text-slate-500 italic font-mono">
                    {{ esInformativo
                      ? 'ℹ️ Se omitirá el envío por correo al cliente; el dossier quedará visado como respaldo informativo interno (no pasa a Contabilidad).'
                      : 'ℹ️ Se omitirá el reenvío al mandante; el EDP solo se remitirá internamente a Contabilidad.' }}
                  </div>
                </div>

                <!-- Aviso y opción de cierre conforme en Hito 2 cuando ya hay DTE(s) pero saldo pendiente (Multi-Factura SPEC-141) -->
                <div v-if="!esInformativo && pasoFirmaSeleccionado === 2 && facturasEdp.length > 0 && saldoPendienteFacturarEdp > 0" class="bg-purple-950/30 border border-purple-500/40 rounded-xl p-3 space-y-2 text-xs">
                  <div class="text-purple-200 font-mono text-[10.5px]">
                    🟣 Facturado acumulado: <strong class="text-white">{{ formatMoneda(montoFacturadoAcumuladoEdp) }}</strong> de <strong class="text-white">{{ formatMoneda(totalNetoEdp) }}</strong> (Saldo: <strong class="text-amber-300">{{ formatMoneda(saldoPendienteFacturarEdp) }}</strong>).
                  </div>
                  <label class="flex items-start gap-2 cursor-pointer select-none text-[11px] text-slate-300">
                    <input
                      type="checkbox"
                      v-model="forzarCierreEdp"
                      class="mt-0.5 w-4 h-4 rounded border-slate-700 text-emerald-600 focus:ring-emerald-500 bg-slate-950 cursor-pointer"
                    />
                    <span>Marcar cierre conforme definitivo con saldo menor (si no se marca, quedará en <strong>Facturación Parcial</strong> para asociar más facturas DTE).</span>
                  </label>
                </div>

                <!-- Input de PIN FES -->
                <div class="bg-slate-900/80 border border-white/10 rounded-xl p-4 space-y-3">
                  <div class="text-center">
                    <label class="text-[11px] font-mono font-bold uppercase tracking-wider text-slate-300 block">
                      Ingrese su PIN FES de 4 Dígitos
                    </label>
                    <span class="text-[10px] text-slate-500 block mt-0.5">Clave de 4 dígitos registrada en su cuenta</span>
                  </div>

                  <!-- PIN DIGITS INPUTS -->
                  <div class="flex justify-center gap-2.5">
                    <input
                      v-for="i in 4"
                      :key="'edp-pin-'+i"
                      :ref="el => pinInputs[i - 1] = el"
                      v-model="pinDigits[i - 1]"
                      type="password"
                      inputmode="numeric"
                      pattern="[0-9]*"
                      maxlength="1"
                      @input="onPinInput(i - 1, $event)"
                      @keydown.backspace="onPinBackspace(i - 1, $event)"
                      @keyup.enter="pinDigits.join('').length === 4 && procesarFirmaComercial()"
                      class="w-12 h-14 bg-slate-950 border-2 border-white/20 focus:border-emerald-400 rounded-xl text-center text-2xl font-black text-white font-mono outline-none shadow-inner transition-colors"
                    />
                  </div>

                  <span v-if="pinError" class="text-xs text-rose-400 font-mono text-center block bg-rose-950/40 border border-rose-800/40 rounded p-1.5">
                    {{ pinError }}
                  </span>
                </div>

                <!-- Observaciones Opcionales -->
                <div>
                  <label class="text-[10px] font-mono text-slate-400 block mb-1 uppercase">Observaciones / Notas (Opcional)</label>
                  <input 
                    v-model="observacionesFirma"
                    type="text"
                    placeholder="ej. Aprobado conforme para facturación..."
                    class="w-full bg-slate-900 border border-white/15 rounded-lg px-3 py-2 text-xs text-white outline-none focus:border-emerald-400"
                  />
                </div>

                <!-- Botón Principal de Firma -->
                <button
                  type="button"
                  @click="procesarFirmaComercial"
                  :disabled="procesandoFirma || pinDigits.join('').length < 4 || (pasoFirmaSeleccionado === 1 && errorEmailCliente)"
                  class="w-full py-3 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black rounded-xl text-xs sm:text-sm uppercase tracking-wider shadow-lg shadow-emerald-900/40 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40 transition-all transform active:scale-98"
                >
                  <span>🔏</span>
                  <span>{{ procesandoFirma ? 'Certificando Firma...' : (esInformativo ? 'Firmar y Emitir EDP Informativo' : (pasoFirmaSeleccionado === 1 ? 'Firmar Hito 1: Emitir EDP' : 'Firmar Hito 2: Aprobar EDP Contabilidad')) }}</span>
                </button>

                <!-- Opción de Devolver para Contabilidad (Hito 2) -->
                <div v-if="!esInformativo && pasoFirmaSeleccionado === 2 && esAprobadorContabilidad && facturasEdp.length === 0" class="pt-2 border-t border-white/10">
                  <button
                    type="button"
                    @click="modalPrevisualizacionPdfEdpAbierto = false; abrirModalDevolucionConta()"
                    class="w-full py-2 bg-rose-950/60 hover:bg-rose-900/80 border border-rose-600/40 text-rose-300 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <span>↩️</span> <span>Devolver con Observaciones a Yiara</span>
                  </button>
                </div>

              </div>

              <!-- Segregación de Funciones en Preview para Facturación (Catalina) -->
              <div v-else-if="pasoFirmaSeleccionado === 2 && !esInformativo && !esAprobadorContabilidad" class="bg-amber-950/20 border border-amber-500/30 rounded-xl p-4 text-center space-y-2 font-mono">
                <span class="text-2xl">🔒</span>
                <h4 class="text-xs font-bold text-amber-300 uppercase">Aprobación FES Exclusiva de Contabilidad</h4>
                <p class="text-[11px] text-slate-300">
                  Su perfil está habilitado para visualizar el dossier y cargar Facturas DTE de Laudus. La aprobación formal FES del Hito 2 corresponde a Maritza Seguel o Administración.
                </p>
              </div>

              <!-- Si ya está firmado Hito 2 -->
              <div v-else class="bg-slate-900/60 border border-white/10 rounded-xl p-4 text-center space-y-2 font-mono">
                <span class="text-2xl">✅</span>
                <h4 class="text-xs font-bold text-white uppercase">Estado de Pago Concluido y Facturado</h4>
                <p class="text-[11px] text-slate-400">
                  El EDP cuenta con sus 2 Hitos FES certificados (Control de Gestión y Contabilidad).
                </p>
              </div>

            </div>

            <!-- Pie del Panel: Información Legal FES -->
            <div class="border-t border-white/10 pt-3 text-[10px] text-slate-500 font-mono space-y-1">
              <div class="flex items-center gap-1.5 text-slate-400">
                <span>🛡️</span>
                <span class="font-bold uppercase">Circuito Oficial EDP (Ley 19.799)</span>
              </div>
              <p>
                Sello criptográfico inmutable. La firma genera folio oficial y habilita el cruce con el sistema contable Laudus.
              </p>
            </div>

          </aside>

        </div>
      </div>
    </Teleport>

    <!-- SUBMODAL DEV-17: REVERSIÓN CONTROLADA DE EDP (FES ADMIN) -->
    <Teleport to="body">
      <div
        v-if="modalReversaEdpAbierto"
        class="fixed inset-0 z-[10060] flex items-center justify-center bg-black/85 backdrop-blur-sm p-4"
      >
      <div class="bg-[#0b1021] border border-amber-500/50 rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl p-6 space-y-4 text-slate-200 font-mono">
        <div class="flex justify-between items-start border-b border-white/10 pb-3">
          <div class="flex items-center gap-2.5">
            <span class="text-2xl">⏪</span>
            <div>
              <h4 class="text-sm font-black text-amber-300 uppercase tracking-wider">Reversión Controlada de EDP (FES Admin)</h4>
              <p class="text-[11px] text-slate-400 mt-0.5">
                {{ edpData?.numero_edp || edpData?.edp_activo?.numero_edp || 'EDP' }} · {{ edpData?.proyecto?.codi_proyecto || 'OT' }} — {{ edpData?.proyecto?.cliente_nombre || 'Mandante' }}
              </p>
            </div>
          </div>
          <button type="button" @click="modalReversaEdpAbierto = false" class="text-slate-400 hover:text-white text-xl font-bold cursor-pointer">✕</button>
        </div>

        <!-- Candado Tributario Estricto si hay DTE activo -->
        <div
          v-if="tieneCandadoTributarioDte"
          class="bg-rose-950/60 border border-rose-500/50 rounded-xl p-4 space-y-2 text-xs text-rose-100 font-sans"
        >
          <div class="font-bold text-rose-300 uppercase font-mono text-[11px] flex items-center gap-1.5">
            <span>🔒</span>
            <span>Candado Tributario Estricto — Factura DTE Asociada</span>
          </div>
          <p>
            No es posible reversar un Estado de Pago mientras tenga <strong>Factura(s) DTE</strong> asociadas ({{ facturasEdp.length || 1 }} DTE: #{{ folioFacturaGuardada }}).
          </p>
          <p class="text-[11px] text-rose-200/90">
            Cierre esta ventana y utilice primero el botón <strong>🔓 Desvincular (FES)</strong> en la tabla <em>Facturas DTE Cargadas en este EDP</em> (previa verificación contable / Nota de Crédito).
          </p>
          <div class="pt-2 flex justify-end">
            <button
              type="button"
              @click="irATablaFacturasParaDesvincular"
              class="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-mono font-black text-xs cursor-pointer"
            >
              Ir a Tabla de Facturas DTE
            </button>
          </div>
        </div>

        <template v-else>
          <!-- Selector de Nivel según si posee Firma 2 de Contabilidad -->
          <div class="space-y-2 text-xs">
            <label class="block text-amber-300 font-bold uppercase tracking-wider text-[10px]">
              Nivel de Reversión del Estado de Pago
            </label>

            <label
              v-if="edpPoseeFirma2"
              class="flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition-colors"
              :class="formReversaEdp.modo_reversa === 'QUITAR_APROBACION_CONTA' ? 'bg-cyan-950/35 border-cyan-500/50 text-cyan-100' : 'bg-slate-900/60 border-white/10 text-slate-300'"
            >
              <input
                type="radio"
                value="QUITAR_APROBACION_CONTA"
                v-model="formReversaEdp.modo_reversa"
                class="mt-0.5 accent-cyan-500"
              />
              <div class="font-sans">
                <div class="font-bold text-xs font-mono">Quitar solo Aprobación de Contabilidad (➔ EN_CONTABILIDAD)</div>
                <div class="text-[11px] text-slate-400 mt-0.5">
                  Retira únicamente la Firma 2 de Contabilidad y conserva intacta la Firma 1 de Control de Gestión.
                </div>
              </div>
            </label>

            <label
              class="flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition-colors"
              :class="formReversaEdp.modo_reversa === 'A_BORRADOR' ? 'bg-amber-950/35 border-amber-500/50 text-amber-100' : 'bg-slate-900/60 border-white/10 text-slate-300'"
            >
              <input
                type="radio"
                value="A_BORRADOR"
                v-model="formReversaEdp.modo_reversa"
                class="mt-0.5 accent-amber-500"
              />
              <div class="font-sans">
                <div class="font-bold text-xs font-mono">Devolver Completo a BORRADOR (Control de Gestión)</div>
                <div class="text-[11px] text-slate-400 mt-0.5">
                  Reabre el EDP en <strong>BORRADOR</strong> para que Control de Gestión edite tarifas/fechas/jornadas o lo anule liberando los Reports.
                </div>
              </div>
            </label>
          </div>

          <div class="space-y-1.5 text-xs">
            <label class="block text-amber-300 font-bold uppercase tracking-wider text-[10px]">
              Motivo de la Reversión (Obligatorio — mín. 10 caracteres) *
            </label>
            <textarea
              v-model="formReversaEdp.motivo"
              rows="3"
              placeholder="Ej: Corrección de tarifa o días incluidos antes de facturar en Laudus..."
              class="w-full bg-slate-950 border border-white/15 focus:border-amber-400 rounded-xl p-2.5 text-xs text-white outline-none resize-none font-sans"
            ></textarea>
          </div>

          <div class="space-y-1.5">
            <div class="text-center text-[11px] text-cyan-300 bg-cyan-950/30 border border-cyan-500/30 rounded-lg px-3 py-1.5 font-sans">
              Firmando como Administrador: <strong>{{ nombreFirmanteReversaEdp }}</strong>
              <span v-if="emailFirmanteReversaEdp" class="text-cyan-200/80"> ({{ emailFirmanteReversaEdp }})</span>
            </div>
            <label class="block text-amber-300 font-bold uppercase tracking-wider text-[10px] text-center">
              PIN FES Administrador (4 dígitos) *
            </label>
            <div class="flex justify-center gap-2.5">
              <input
                v-for="i in 4"
                :key="'rev-edp-pin-' + i"
                :ref="el => pinInputsReversaEdp[i - 1] = el"
                v-model="pinDigitsReversaEdp[i - 1]"
                type="password"
                inputmode="numeric"
                autocomplete="one-time-code"
                maxlength="1"
                @focus="$event.target.select()"
                @input="onPinReversaEdpInput(i - 1, $event)"
                @paste.prevent="onPinReversaEdpPaste($event)"
                @keydown.backspace="onPinReversaEdpBackspace(i - 1, $event)"
                @keyup.enter="confirmarReversaEdp"
                class="w-11 h-12 bg-slate-950 border border-amber-500/40 focus:border-amber-400 rounded-lg text-center text-xl font-black text-white outline-none"
              />
            </div>
          </div>

          <div v-if="errorReversaEdp" class="bg-rose-950/60 border border-rose-500/50 rounded-lg p-2.5 text-xs text-rose-200 text-center font-sans">
            {{ errorReversaEdp }}
          </div>

          <div class="flex items-center justify-end gap-3 pt-2 border-t border-white/10">
            <button
              type="button"
              @click="modalReversaEdpAbierto = false"
              :disabled="ejecutandoReversaEdp"
              class="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              @click="confirmarReversaEdp"
              :disabled="ejecutandoReversaEdp || String(formReversaEdp.motivo || '').trim().length < 10 || pinDigitsReversaEdp.join('').length < 4"
              class="px-5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black uppercase tracking-wider cursor-pointer disabled:opacity-40 flex items-center gap-1.5 shadow-lg"
            >
              <span>⏪</span>
              <span>{{ ejecutandoReversaEdp ? 'Reversando...' : 'Confirmar Reversa EDP' }}</span>
            </button>
          </div>
        </template>
      </div>
      </div>
    </Teleport>

    <!-- SUBMODAL DEV-17: DESVINCULAR FACTURA DTE EN EDP CERRADO (FES ADMIN) -->
    <Teleport to="body">
      <div
        v-if="modalDesvinculoDteAbierto"
        class="fixed inset-0 z-[10070] flex items-center justify-center bg-black/85 backdrop-blur-sm p-4"
      >
      <div class="bg-[#0b1021] border border-amber-500/50 rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl p-6 space-y-4 text-slate-200 font-mono">
        <div class="flex justify-between items-start border-b border-white/10 pb-3">
          <div class="flex items-center gap-2.5">
            <span class="text-2xl">🔓</span>
            <div>
              <h4 class="text-sm font-black text-amber-300 uppercase tracking-wider">Desvincular Factura DTE (FES Admin)</h4>
              <p class="text-[11px] text-slate-400 mt-0.5">
                Factura DTE #{{ dteObjetivoDesvinculo?.folio_dte || 'S/N' }} · Neto {{ formatMoneda(dteObjetivoDesvinculo?.monto_neto) }}
              </p>
            </div>
          </div>
          <button type="button" @click="modalDesvinculoDteAbierto = false" class="text-slate-400 hover:text-white text-xl font-bold cursor-pointer">✕</button>
        </div>

        <div class="bg-amber-950/30 border border-amber-500/30 rounded-xl p-3 text-[11px] text-amber-100 font-sans space-y-1">
          <div>• Esta acción desvincula la Factura DTE de un EDP ya cerrado por Contabilidad (ej. factura errónea o anulada mediante Nota de Crédito).</div>
          <div>• Quedará registrada en el historial forense y se notificará por correo a Control de Gestión y Contabilidad.</div>
        </div>

        <div class="space-y-1.5 text-xs">
          <label class="block text-amber-300 font-bold uppercase tracking-wider text-[10px]">
            Motivo / N° Nota de Crédito (Obligatorio — mín. 10 caracteres) *
          </label>
          <textarea
            v-model="motivoDesvinculoDte"
            rows="3"
            placeholder="Ej: Anulada con Nota de Crédito N° 1452 por error en razón social / tarifa..."
            class="w-full bg-slate-950 border border-white/15 focus:border-amber-400 rounded-xl p-2.5 text-xs text-white outline-none resize-none font-sans"
          ></textarea>
        </div>

        <div class="space-y-1.5">
          <div class="text-center text-[11px] text-cyan-300 bg-cyan-950/30 border border-cyan-500/30 rounded-lg px-3 py-1.5 font-sans">
            Firmando como Administrador: <strong>{{ nombreFirmanteReversaEdp }}</strong>
            <span v-if="emailFirmanteReversaEdp" class="text-cyan-200/80"> ({{ emailFirmanteReversaEdp }})</span>
          </div>
          <label class="block text-amber-300 font-bold uppercase tracking-wider text-[10px] text-center">
            PIN FES Administrador (4 dígitos) *
          </label>
          <div class="flex justify-center gap-2.5">
            <input
              v-for="i in 4"
              :key="'desv-dte-pin-' + i"
              :ref="el => pinInputsDesvinculoDte[i - 1] = el"
              v-model="pinDigitsDesvinculoDte[i - 1]"
              type="password"
              inputmode="numeric"
              autocomplete="one-time-code"
              maxlength="1"
              @focus="$event.target.select()"
              @input="onPinDesvinculoDteInput(i - 1, $event)"
              @paste.prevent="onPinDesvinculoDtePaste($event)"
              @keydown.backspace="onPinDesvinculoDteBackspace(i - 1, $event)"
              @keyup.enter="confirmarDesvinculoDteFes"
              class="w-11 h-12 bg-slate-950 border border-amber-500/40 focus:border-amber-400 rounded-lg text-center text-xl font-black text-white outline-none"
            />
          </div>
        </div>

        <div v-if="errorDesvinculoDte" class="bg-rose-950/60 border border-rose-500/50 rounded-lg p-2.5 text-xs text-rose-200 text-center font-sans">
          {{ errorDesvinculoDte }}
        </div>

        <div class="flex items-center justify-end gap-3 pt-2 border-t border-white/10">
          <button
            type="button"
            @click="modalDesvinculoDteAbierto = false"
            :disabled="ejecutandoDesvinculoDte"
            class="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            @click="confirmarDesvinculoDteFes"
            :disabled="ejecutandoDesvinculoDte || String(motivoDesvinculoDte || '').trim().length < 10 || pinDigitsDesvinculoDte.join('').length < 4"
            class="px-5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black uppercase tracking-wider cursor-pointer disabled:opacity-40 flex items-center gap-1.5 shadow-lg"
          >
            <span>🔓</span>
            <span>{{ ejecutandoDesvinculoDte ? 'Desvinculando...' : 'Desvincular DTE con PIN FES' }}</span>
          </button>
        </div>
      </div>
      </div>
    </Teleport>

  </div>
</template>

<script setup>
import { computed, ref, watch, onMounted, nextTick } from 'vue'
import apiAxios from '../../services/api'
import { syncActiveEnvSession } from '../../utils/authSession'

const props = defineProps({
  visible: {
    type: Boolean,
    default: false
  },
  edpData: {
    type: Object,
    default: () => ({})
  },
  soloLectura: {
    type: Boolean,
    default: false
  }
})

const emit = defineEmits(['close', 'edp-actualizado', 'abrir-gestion-jornadas', 'seleccionar-edp'])

// Enrutamiento relacional estricto por id_edp (SPEC-141)
const idEdpActivo = computed(() => props.edpData?.id_edp || props.edpData?.edp_activo?.id_edp || props.edpData?.edp?.id_edp || null)

const idProyectoEdp = computed(() => {
  return props.edpData?.proyecto?.id_proyecto || props.edpData?.id_proyecto || null
})

const otActivaEnFaena = computed(() => {
  return Number(props.edpData?.proyecto?.id_proyecto_estado ?? props.edpData?.id_proyecto_estado) === 5
})

// Previsualización de PDF en Grande (Paridad con ITS)
const modalPrevisualizacionPdfEdpAbierto = ref(false)
const pdfPreviewTimestampEdp = ref(Date.now())
const excluirAnexosDossier = ref(false)
const guardandoConfigDossier = ref(false)

const urlPdfPreviewEdpIframe = computed(() => {
  const baseApi = (apiAxios.defaults.baseURL || '').replace(/\/$/, '')
  const rawToken = syncActiveEnvSession()?.token || ''
  if (!rawToken) return null
  const token = encodeURIComponent(rawToken)
  const excluirFlag = excluirAnexosDossier.value ? 'true' : 'false'
  const previewFlag = !edpVisadoHito1.value ? '&preview_borrador=1' : ''
  if (idEdpActivo.value) {
    return `${baseApi}/operaciones/edp/${idEdpActivo.value}/pdf?token=${token}&excluir_anexos=${excluirFlag}${previewFlag}&t=${pdfPreviewTimestampEdp.value}#navpanes=0&view=FitH`
  }
  const idProyecto = props.edpData?.proyecto?.id_proyecto || props.edpData?.id_proyecto || (typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('id_proyecto') : null)
  if (!idProyecto) return null
  return `${baseApi}/operaciones/edp/proyecto/${idProyecto}/pdf?token=${token}&excluir_anexos=${excluirFlag}${previewFlag}&t=${pdfPreviewTimestampEdp.value}#navpanes=0&view=FitH`
})

const toggleConfigDossierAnexos = async () => {
  if (idEdpActivo.value && !(esFacturado.value && flujoEdp.value?.firma_2_contabilidad)) {
    guardandoConfigDossier.value = true
    try {
      await apiAxios.put(`/operaciones/edp/${idEdpActivo.value}/config-dossier`, {
        incluir_anexos_dossier: !excluirAnexosDossier.value
      })
      if (props.edpData?.edp_activo) {
        props.edpData.edp_activo.incluir_anexos_dossier = !excluirAnexosDossier.value
      }
    } catch (err) {
      console.warn('Error al actualizar configuración de anexos del dossier:', err)
    } finally {
      guardandoConfigDossier.value = false
    }
  }
  pdfPreviewTimestampEdp.value = Date.now()
}

const abrirPrevisualizacionPdfEdp = async () => {
  if (!esAutorizadoBorradorEdp.value && !edpVisadoHito1.value) {
    alert('⏳ En Revisión por Control de Gestión (Yiara Mendoza) — Documento no disponible hasta visación FES')
    return
  }
  forzarFirmaEnPreview.value = false
  pasoFirmaSeleccionado.value = esInformativo.value ? 1 : (pasoSugeridoFirma.value || 1)
  forzarCierreEdp.value = false
  pinDigits.value = ['', '', '', '']
  pinError.value = ''
  observacionesFirma.value = ''
  pdfPreviewTimestampEdp.value = Date.now()
  modalPrevisualizacionPdfEdpAbierto.value = true
  await nextTick()
  pinInputs.value[0]?.focus()
}

const reportesDisponiblesEdpCount = computed(() => {
  if (props.edpData?.reportes_disponibles_count !== undefined) return Number(props.edpData.reportes_disponibles_count)
  if (Array.isArray(props.edpData?.reportes_disponibles)) return props.edpData.reportes_disponibles.length
  return 0
})

const descargandoPdf = ref(false)
const modoAjusteTesoreria = ref(false)
const guardandoAjustes = ref(false)
const lineasEditables = ref([])
const descuentoTesoreria = ref(0)
const motivoDescuentoTesoreria = ref('')

// Edición de Fechas Oficiales del EDP (SPEC-038 INV-EDP-15)
const extraerFechaIsoLocal = (fStr, fallbackHoy = false) => {
  if (!fStr) {
    return fallbackHoy ? new Date().toLocaleDateString('en-CA', { timeZone: 'America/Santiago' }) : ''
  }
  const str = String(fStr).trim()
  const m = str.match(/^(\d{4}-\d{2}-\d{2})/)
  if (m) return m[1]
  try {
    const d = new Date(str)
    if (!isNaN(d.getTime())) {
      return d.toLocaleDateString('en-CA', { timeZone: 'America/Santiago' })
    }
  } catch {}
  return ''
}

const formFechasEdp = ref({
  fecha_emision: '',
  fecha_corte_inicio: '',
  fecha_corte_fin: '',
  dias_respaldados_override: '',
  horas_facturables_override: '',
  horas_sobretiempo_override: ''
})
const guardandoFechasEdp = ref(false)
const reportesSeleccionadosBorrador = ref([])
const guardandoJornadas = ref(false)
const restaurandoCotizacion = ref(false)

// Requerimientos de Modificación (RFC de EDP) (Spec 59 / REQ-037)
const modalSolicitudRfcAbierto = ref(false)
const formRfc = ref({
  tipo_modificacion: 'Tarifa / Precio Unitario',
  descripcion: '',
  monto_estimado: null
})
const enviandoRfc = ref(false)

const abrirModalSolicitudRFC = () => {
  formRfc.value = {
    tipo_modificacion: 'Tarifa / Precio Unitario',
    descripcion: '',
    monto_estimado: null
  }
  modalSolicitudRfcAbierto.value = true
}

// Soporte Documental: OC y Factura (Spec 60 / REQ-038)
const fileInputOC = ref(null)
const subiendoArchivoOC = ref(false)
const guardandoOC = ref(false)
const formOC = ref({
  numero_oc: '',
  fecha_emision: new Date().toISOString().split('T')[0],
  monto_neto: 0,
  archivo: null,
  observaciones: '',
  rut_emisor_oc: null,
  rut_discrepante: false,
  detalle_alerta_rut: null
})

const fileInputFactura = ref(null)
const subiendoArchivoFactura = ref(false)
const reconociendoPdfLaudus = ref(false)
const guardandoFactura = ref(false)
const facturaRecienGuardada = ref(false)
const eliminandoDteId = ref(null)
const forzarCierreEdp = ref(false)
const formFactura = ref({
  factura_numero: '',
  fecha_facturacion: new Date().toISOString().split('T')[0],
  monto_neto: 0,
  monto_exento: 0,
  monto_iva: 0,
  monto_bruto: 0,
  formato_detectado: 'LAUDUS',
  id_empresa_emisora: 9,
  empresa_facturadora: 'Grúas San Pablo',
  rut_emisor: '52.004.162-1',
  cliente_receptor_rut: '',
  cliente_receptor_nombre: '',
  archivo: null,
  observaciones: ''
})

// Observaciones formales del Estado de Pago (INV-EDP-07)
const observacionesEdpLocal = ref('')
const guardandoObservaciones = ref(false)

// FES Circuito 2 Hitos EDP (Control de Gestión -> Contabilidad)
const forzarFirmaEnPreview = ref(false)
const pasoFirmaSeleccionado = ref(1)
const pinDigits = ref(['', '', '', ''])
const pinInputs = ref([])
const pinError = ref('')
const observacionesFirma = ref('')
const procesandoFirma = ref(false)

// Gestión de copia al Cliente Mandante en Hito 1 (Yara Mendoza - Spec 127)
const enviarCopiaCliente = ref(true)
const emailClienteCopia = ref('')
const errorEmailCliente = computed(() => {
  if (pasoFirmaSeleccionado.value !== 1 || !enviarCopiaCliente.value) return false
  const em = String(emailClienteCopia.value || '').trim()
  return !em || !em.includes('@') || !em.includes('.')
})

// Submodal Devolución Contabilidad -> Control de Gestión (Yiara Mendoza)
const modalDevolucionContaAbierto = ref(false)
const observacionDevolucionTexto = ref('')
const procesandoDevolucionConta = ref(false)

const currentUser = computed(() => {
  try {
    const synced = syncActiveEnvSession()
    if (synced?.user) return synced.user
    return JSON.parse(localStorage.getItem('user') || '{}')
  } catch {
    return {}
  }
})

const nombreFirmanteReversaEdp = computed(() => {
  const u = currentUser.value || {}
  const n = `${u.name_frst || u.nombre || ''} ${u.apellido_pat || u.apellido || ''}`.trim()
  return n || u.email || 'Administrador'
})

const emailFirmanteReversaEdp = computed(() => String(currentUser.value?.email || '').trim())

// DEV-17 / SPEC-038 §16: RBAC estricto SOLO ADMIN para Reversión Controlada de EDP y Desvínculo DTE cerrado
const ADMIN_ROLES_STRICT_EDP = new Set(['ADMIN', 'SUPER_ADMIN', 'ADMINISTRADOR', 'GSP_ADMIN'])
const esSoloAdminReversa = computed(() => {
  const u = currentUser.value || {}
  if (Number(u.id_rol) === 1) return true
  const rolesArr = Array.isArray(u.roles) ? u.roles : []
  if (rolesArr.some(r => Number(r?.id_rol ?? r) === 1)) return true
  const candidatos = [
    u.name_rol,
    u.rol,
    ...rolesArr.map(r => r?.name_rol || r?.codi_rol || r?.name || r)
  ]
    .filter(Boolean)
    .map(r => String(r).trim().toUpperCase())
  return candidatos.some(rn => ADMIN_ROLES_STRICT_EDP.has(rn))
})

// Validación de rol Administrador (Sergio Gajardo / Admin) (Spec 59 / REQ-037)
const esAdminGlobal = computed(() => {
  const u = currentUser.value
  const email = (u.email || '').toLowerCase()
  const rol = (u.name_rol || u.rol || '').toLowerCase()
  const idRol = Number(u.id_rol)
  return email.includes('sgajardo') || email.includes('admin') || idRol === 1 || rol.includes('admin') || Boolean(u.es_admin) || Boolean(u.isAdmin)
})

// Validación de rol Pamela / Tesorería (Spec 57 / REQ-028)
const esPamelaTesoreria = computed(() => {
  const u = currentUser.value
  const nombre = `${u.name_frst || ''} ${u.apellido_pat || ''}`.toLowerCase()
  const email = (u.email || '').toLowerCase()
  const rol = (u.name_rol || u.rol || '').toLowerCase()
  const idRol = Number(u.id_rol)
  return nombre.includes('pamela') || email.includes('pamela') || idRol === 33 || rol.includes('conta') || rol.includes('tesor')
})

// Permiso integral de edición (Admin, Tesorería, Yiara Mendoza / Control de Gestión o Jorge Ponce / Operaciones) (REQ-1202)
const esHabilitadoEdicion = computed(() => {
  if (esAdminGlobal.value || esPamelaTesoreria.value) return true
  const u = currentUser.value || {}
  const email = (u.email || '').toLowerCase()
  const idUser = Number(u.id_user)
  const idRol = Number(u.id_rol)
  if (idUser === 65 || email.includes('controlflota') || email.includes('jponce')) return true
  if ([1, 6, 31, 32, 33, 35].includes(idRol)) return true
  const rolesArr = Array.isArray(u.roles) ? u.roles : []
  const rolesStr = [...rolesArr, u.name_rol, u.rol].filter(Boolean).map(r => String(r).toUpperCase()).join(' ')
  return ['ADMIN', 'CONTROL', 'GESTION', 'PMO', 'OPERAC', 'CONTA', 'TESOR'].some(t => rolesStr.includes(t))
})

// REQ-1200 / INV-EDP-12 Opción B: Previsualización en borrador restringida exclusivamente a Control de Gestión (31, 32, 35) y Contabilidad/Tesorería (6, 33)
const esAutorizadoBorradorEdp = computed(() => {
  const u = currentUser.value || {}
  const idUser = Number(u.id_user)
  const idRol = Number(u.id_rol)
  const email = String(u.email || '').toLowerCase()
  const rolesArr = Array.isArray(u.roles) ? u.roles : []
  const rolesIds = [idRol, ...rolesArr.map(r => Number(r?.id_rol ?? r))].filter(n => !isNaN(n) && n > 0)
  const rolesStr = [...rolesArr.map(r => r?.name_rol || r?.codi_rol || r?.name || r), u.name_rol, u.rol]
    .filter(Boolean)
    .map(r => String(r).toUpperCase())
    .join(' ')

  const esControlGestion =
    idUser === 65 ||
    rolesIds.some(rid => [31, 32, 35].includes(rid)) ||
    ['GSP_PROG', 'PMO', 'CONTROL', 'GESTION'].some(t => rolesStr.includes(t)) ||
    email.includes('controlflota@')

  const esContabilidadTesoreria =
    esPamelaTesoreria.value ||
    rolesIds.some(rid => [6, 33].includes(rid)) ||
    ['GSP_CONTA', 'CONTA', 'TESOR'].some(t => rolesStr.includes(t)) ||
    ['mseguel@', 'pamela', 'crain@', 'bmartinez@'].some(e => email.includes(e))

  return esControlGestion || esContabilidadTesoreria
})

const edpVisadoHito1 = computed(() => {
  const est = String(estadoEdpActual.value || 'BORRADOR').toUpperCase()
  return Boolean(
    (props.edpData?.edp_activo?.id_user_firma_1 || props.edpData?.id_user_firma_1 || flujoEdp.value?.firma_1_analista?.id_user) &&
    !['BORRADOR', 'OBSERVADO_CONTABILIDAD', 'ANULADO'].includes(est)
  )
})

const tituloRolHabilitado = computed(() => {
  if (esAdminGlobal.value) return 'Perfil Administrador del Sistema (Sergio Gajardo)'
  if (esPamelaTesoreria.value) return 'Perfil Gerencia de Tesorería (Pamela Seguel)'
  return 'Usuario Autorizado'
})

const descripcionRolHabilitado = computed(() => {
  if (esAdminGlobal.value) return 'Tienes acceso global de auditoría y edición para corregir tarifas, sobretiempos y aplicar notas de ajuste sobre este EDP.'
  if (esPamelaTesoreria.value) return 'Tienes autorización exclusiva para editar tarifas pactadas, corregir sobretiempos y aplicar notas de ajuste sobre este EDP.'
  return 'Autorizado para modificar tarifas y notas de ajuste.'
})

const solicitudesAjuste = computed(() => {
  return props.edpData?.proyecto?.json_field?.edp_solicitudes_ajuste || []
})

// SPEC-038 §10 (INV-EDP-20): Segregación de Funciones entre Subida de Factura (Catalina) y Aprobación FES Contabilidad (Maritza)
const esAprobadorContabilidad = computed(() => {
  const u = currentUser.value || {}
  const idUser = Number(u.id_user)
  const idRol = Number(u.id_rol)
  const email = String(u.email || '').trim().toLowerCase()
  if ([88, 89].includes(idUser) || email.startsWith('crain@') || email.startsWith('bmartinez@')) return false
  if (idRol === 1 || Boolean(u.es_admin) || Boolean(u.isAdmin)) return true
  const rolesArr = Array.isArray(u.roles) ? u.roles : []
  if (rolesArr.some(r => Number(r?.id_rol ?? r) === 1 || ['ADMIN', 'SUPER_ADMIN'].includes(String(r?.name_rol ?? r).toUpperCase()))) {
    return true
  }
  if ([1, 2, 3, 4, 55, 61].includes(idUser)) return true
  if (['mseguel@', 'psandoval@', 'sgajardoc@', 'omar.ghiselini@', 'jponce@', 'lguser@'].some(p => email.startsWith(p))) {
    return true
  }
  return false
})

const estadoEdpActual = computed(() => {
  const activo = props.edpData?.edp_activo || (props.edpData?.estados_pago && props.edpData.estados_pago.find(e => Number(e.id_edp) === Number(idEdpActivo.value)))
  return String(activo?.estado_edp || props.edpData?.estado_edp || props.edpData?.edp?.estado_edp || flujoEdp.value?.estado || 'BORRADOR').toUpperCase()
})

const aprobadoContabilidad = computed(() => {
  const activo = props.edpData?.edp_activo || (props.edpData?.estados_pago && props.edpData.estados_pago.find(e => Number(e.id_edp) === Number(idEdpActivo.value)))
  if (activo?.aprobado_contabilidad !== undefined) return Boolean(activo.aprobado_contabilidad)
  if (flujoEdp.value?.aprobado_contabilidad !== undefined) return Boolean(flujoEdp.value.aprobado_contabilidad)
  if (flujoEdp.value?.firma_2_contabilidad || activo?.id_user_firma_2) return true
  const f1Presente = Boolean(flujoEdp.value?.firma_1_analista || activo?.id_user_firma_1)
  return Boolean(!f1Presente && estadoEdpActual.value === 'FACTURADO_CONFORME')
})

const esFacturado = computed(() => {
  return estadoEdpActual.value === 'FACTURADO_CONFORME' && aprobadoContabilidad.value
})

const esInformativo = computed(() => {
  const activo = props.edpData?.edp_activo || (props.edpData?.estados_pago && props.edpData.estados_pago.find(e => Number(e.id_edp) === Number(idEdpActivo.value)))
  return String(activo?.naturaleza_edp || props.edpData?.naturaleza_edp || '').toUpperCase() === 'INFORMATIVO'
})

const esFacturacionParcial = computed(() => {
  return !esInformativo.value && estadoEdpActual.value === 'FACTURACION_PARCIAL'
})

// Facturas DTE relacionales de este id_edp (SPEC-141: cero lectura desde tpry_proyecto.json_field)
const facturasEdp = computed(() => Array.isArray(props.edpData?.facturas_dte) ? props.edpData.facturas_dte : [])

function resolverCondicionPagoModal(edpData) {
  const proy = edpData?.proyecto
  const crm = proy?.json_field?.crm_v1
  const directa =
    proy?.forma_pago ||
    proy?.condicion_pago ||
    crm?.forma_pago ||
    crm?.condiciones_comerciales?.forma_pago
  if (directa && String(directa).trim()) {
    return String(directa).trim()
  }
  const tipoPago = String(crm?.tipo_pago || '').trim().toLowerCase()
  const mapaTiposPago = {
    transferencia: 'Transferencia (Contado)',
    efectivo: 'Efectivo (Contado)',
    credito: 'Crédito 30 Días',
    debito: 'Débito',
    cheque: 'Cheque',
    otros: 'Según Cotización'
  }
  return mapaTiposPago[tipoPago] || 'Según Cotización'
}

const formaPagoTexto = computed(() => {
  return resolverCondicionPagoModal(props.edpData)
})

const esPagoAnticipado = computed(() => {
  const fp = formaPagoTexto.value.toUpperCase()
  return fp.includes('CONTADO') || fp.includes('ANTICIP') || fp.includes('PAGADO') || props.edpData?.proyecto?.cliente_ya_pago === true
})

const clienteEmail = computed(() => {
  return props.edpData?.proyecto?.contacto_email || props.edpData?.proyecto?.json_field?.crm_v1?.contacto_email || ''
})

const edpFeriaFirmado = computed(() => {
  return props.edpData?.edp_flujo_v1?.firma_3_comercial || null
})

const flujoEdp = computed(() => {
  return props.edpData?.edp_flujo_v1 || null
})

const requiereOcProyecto = computed(() => {
  if (props.edpData?.requiere_oc_hes !== undefined) return Boolean(props.edpData.requiere_oc_hes)
  const jf = props.edpData?.proyecto?.json_field || {}
  return Boolean(jf.crm_v1?.requiere_oc_hes ?? jf.datos_generales?.requiere_oc_hes ?? false)
})

const tieneOcCargada = computed(() => {
  if (formOC.value?.numero_oc) return true
  if (props.edpData?.tiene_oc !== undefined) return Boolean(props.edpData.tiene_oc)
  const jf = props.edpData?.proyecto?.json_field || {}
  return Boolean((jf.ordenes_compra && jf.ordenes_compra.length > 0) || (jf.crm_v1?.ordenes_compra && jf.crm_v1.ordenes_compra.length > 0) || jf.oc_v1?.numero_oc)
})

const habilitadoFacturarInmediato = computed(() => {
  if (esInformativo.value || esFacturacionParcial.value) return false
  if (esFacturado.value) return true
  const f = flujoEdp.value
  const edpValidado = Boolean(f?.firma_2_contabilidad || f?.firma_1_analista || edpFeriaFirmado.value)
  return Boolean(edpValidado && (!requiereOcProyecto.value || tieneOcCargada.value))
})

const folioFacturaGuardada = computed(() => {
  if (facturasEdp.value.length > 0) {
    return facturasEdp.value.map(d => d.folio_dte).filter(Boolean).join(', ')
  }
  return props.edpData?.folio_factura_erp || props.edpData?.liquidacion_guardada?.factura_numero || ''
})

const tieneFacturaSubidaModal = computed(() => {
  return facturaRecienGuardada.value || facturasEdp.value.length > 0 || Boolean(folioFacturaGuardada.value)
})

const etiquetaEstadoFlujoEdp = computed(() => {
  if (esInformativo.value) {
    const f = flujoEdp.value
    if (f?.firma_1_analista || estadoEdpActual.value === 'EMITIDO_INFORMATIVO') return 'ℹ️ Emitido Informativo (Control de Gestión)'
    return '⏳ Hito 1: Pendiente Emisión Informativa'
  }
  if (esFacturado.value) return '✅ Facturado en Laudus y Aprobado Contabilidad (Maritza Seguel)'
  if (esFacturacionParcial.value) {
    return aprobadoContabilidad.value
      ? '🟣 Facturación Parcial en Laudus (Aprobado Contabilidad)'
      : '🟣 Facturación Parcial en Laudus — Pendiente Aprobación Maritza'
  }
  const f = flujoEdp.value
  if (!f) return '⏳ Hito 1: Pendiente Emisión Control de Gestión (Yiara Mendoza)'
  if (f.estado === 'OBSERVADO_CONTABILIDAD' || estadoEdpActual.value === 'OBSERVADO_CONTABILIDAD') return '↩️ Devuelto con Observaciones a Control de Gestión (Yiara Mendoza)'
  if (aprobadoContabilidad.value && facturasEdp.value.length === 0) return '✅ Aprobado Contabilidad (Maritza Seguel) — Pendiente Subir Factura Laudus'
  if (!aprobadoContabilidad.value && facturasEdp.value.length > 0) return '🧾 Factura(s) DTE Cargada(s) — Pendiente Aprobación Formal FES (Maritza Seguel)'
  if (f.firma_1_analista) return '🟢 En Contabilidad (Maritza Seguel) — Pendiente Aprobación y Factura'
  return '⏳ Hito 1: Pendiente Emisión Control de Gestión (Yiara Mendoza)'
})

const pasoSugeridoFirma = computed(() => {
  if (esInformativo.value) return 1
  const f = flujoEdp.value
  if (!f || !f.firma_1_analista) return 1
  return 2 // Hito 2: Contabilidad (Maritza Seguel)
})

const tituloPasoFirmaActual = computed(() => {
  if (pasoFirmaSeleccionado.value === 1) {
    return 'Hito 1: Control de Gestión (Yiara Mendoza) — Validar Reports y Emitir EDP'
  }
  return 'Hito 2: Contabilidad (Maritza Seguel) — Aprobar Formalmente el EDP con PIN FES'
})

// Helpers Canónicos de Unidad y Modalidad SSOT (SPEC-038 §18 / REQ-1258)
const normalizarUnidadCanonLocal = (rawUnidad, linea = {}) => {
  const exactRaw = String(rawUnidad || '').trim().toUpperCase();
  if (exactRaw === 'HORA_EFECTIVA') return 'HORA_EFECTIVA';
  if (exactRaw === 'HRS_DIA_MIN' || exactRaw === 'HRS_DIA') return 'HRS_DIA_MIN';
  if (exactRaw === 'HRS_MES_MIN' || exactRaw === 'HRS_MES') return 'HRS_MES_MIN';
  if (exactRaw === 'VALOR_FIJO') return 'VALOR_FIJO';
  if (exactRaw === 'VALOR_FIJO_DIARIO') return 'VALOR_FIJO_DIARIO';
  if (exactRaw === 'VALOR_FIJO_MENSUAL') return 'VALOR_FIJO_MENSUAL';
  if (exactRaw === 'TRASLADO_IDA') return 'TRASLADO_IDA';
  if (exactRaw === 'TRASLADO_VUELTA' || exactRaw === 'TRASLADO_RETORNO') return 'TRASLADO_VUELTA';
  if (exactRaw === 'TRASLADO_IDA_VUELTA' || exactRaw === 'SOLO_TRASLADO') return 'TRASLADO_IDA_VUELTA';

  const raw = String(rawUnidad || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/_/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const pisoCtx = linea?.pisoMinimo ?? linea?.piso_minimo ?? linea?.horas_minimas;
  const pisoNum = (pisoCtx !== undefined && pisoCtx !== null && String(pisoCtx).trim() !== '') ? Number(pisoCtx) : null;

  if (!raw) return (pisoNum !== null && pisoNum > 0) ? 'HRS_DIA_MIN' : 'OTRO';

  const tieneIda = /\bIDA\b/.test(raw);
  const tieneVuelta = raw.includes('VUELTA') || raw.includes('RETORNO');
  if (raw.includes('IDA/VUELTA') || raw.includes('IDA Y VUELTA') || raw.includes('REDONDO') || (tieneIda && tieneVuelta)) return 'TRASLADO_IDA_VUELTA';
  if (tieneVuelta && !tieneIda) return 'TRASLADO_VUELTA';
  if (tieneIda && !tieneVuelta) return 'TRASLADO_IDA';
  if (raw.startsWith('TRASLADO') || raw.startsWith('FLETE') || raw === 'VIAJE') return 'TRASLADO_IDA_VUELTA';

  const tieneHora = raw.includes('HORA') || /\bHRS?\b/.test(raw);
  const tieneMes = raw.includes('MENSUAL') || /\bMES(ES)?\b/.test(raw);
  const tieneDiario = raw.includes('DIARI') || /\bDIA(S)?\b/.test(raw) || raw.includes('JORNADA') || raw.includes('TURNO');
  const tieneMin = raw.includes('MINIMA') || raw.includes('MINIMO') || /\bMIN\b/.test(raw) || raw.includes('PISO');

  if (raw === 'HORAS MES MINIMAS' || raw.includes('BOLSA') || (tieneHora && tieneMes)) return 'HRS_MES_MIN';
  if (raw === 'HORA EFECTIVA' || raw === 'HORAS EFECTIVAS' || (tieneHora && (raw.includes('EFECTIVA') || raw.includes('REAL')))) return 'HORA_EFECTIVA';
  if (raw === 'HORAS DIA MINIMAS' || raw === 'HORAS DIARIAS MINIMAS' || (tieneMin && (tieneHora || tieneDiario)) || (tieneHora && tieneDiario)) return 'HRS_DIA_MIN';
  if (raw === 'HORA' || raw === 'HORAS' || raw === 'HR' || raw === 'HRS' || raw === 'POR HORA' || tieneHora) {
    return (pisoNum !== null && pisoNum > 0) ? 'HRS_DIA_MIN' : 'HORA_EFECTIVA';
  }
  if (tieneDiario) return 'VALOR_FIJO_DIARIO';
  if (tieneMes || raw.includes('CANON')) return 'VALOR_FIJO_MENSUAL';
  if (raw.includes('VALOR FIJO') || raw === 'FIJO' || raw.includes('ALZADA') || raw === 'GLOBAL' || raw === 'GL' || raw === 'SERVICIO') return 'VALOR_FIJO';
  return 'OTRO';
};

const esUnidadHorariaLocal = (rawUnidad, linea = {}) => {
  const uUp = String(rawUnidad || '').toUpperCase().trim();
  if (!uUp || uUp === 'GL' || uUp.includes('FIJO') || uUp.includes('ALZADA') || uUp.includes('TRASLADO') || uUp.includes('FLETE')) {
    return false;
  }
  const cod = normalizarUnidadCanonLocal(rawUnidad, linea);
  return cod === 'HORA_EFECTIVA' || cod === 'HRS_DIA_MIN' || cod === 'HRS_MES_MIN';
};

const esLineaCobroUnicoLocal = (linea) => {
  if (!linea) return false;
  const uRaw = linea.unidad || linea.unidad_cobro || '';
  const cod = normalizarUnidadCanonLocal(uRaw, linea);
  if (['VALOR_FIJO', 'TRASLADO_IDA', 'TRASLADO_VUELTA', 'TRASLADO_IDA_VUELTA'].includes(cod)) return true;
  const tipo = String(linea.tipo || linea.categoria || '').toUpperCase();
  const desc = String(linea.descripcion || linea.concepto || '').toUpperCase();
  if (['VALOR_FIJO_DIARIO', 'VALOR_FIJO_MENSUAL', 'HORA_EFECTIVA', 'HRS_DIA_MIN', 'HRS_MES_MIN'].includes(cod)) return false;
  return tipo === 'TRASLADOS' || tipo.includes('TRASLADO') || tipo.includes('FLETE') || desc.includes('TRASLADO');
};

const formatearUnidadLineaEdp = (linea) => {
  if (!linea) return 'GL';
  const raw = String(linea.unidad || linea.unidad_cobro || '').trim();
  if (raw) {
    const cod = normalizarUnidadCanonLocal(raw, linea);
    if (raw.length <= 20 && !['VALOR_FIJO', 'VALOR_FIJO_DIARIO', 'VALOR_FIJO_MENSUAL', 'HORA_EFECTIVA', 'HRS_DIA_MIN', 'HRS_MES_MIN', 'TRASLADO_IDA', 'TRASLADO_VUELTA', 'TRASLADO_IDA_VUELTA'].includes(raw.toUpperCase())) {
      return raw;
    }
    const mapLabels = {
      HORA_EFECTIVA: 'Hora Efectiva',
      HRS_DIA_MIN: 'Horas Dia Minimas',
      HRS_MES_MIN: 'Horas Mes Minimas',
      VALOR_FIJO: 'Valor Fijo',
      VALOR_FIJO_DIARIO: 'Valor Fijo Diario',
      VALOR_FIJO_MENSUAL: 'Valor Fijo Mensual',
      TRASLADO_IDA: 'Traslado Ida',
      TRASLADO_VUELTA: 'Traslado Vuelta',
      TRASLADO_IDA_VUELTA: 'Traslado Ida/Vuelta'
    };
    return mapLabels[cod] || raw;
  }
  const t = String(linea.tipo || '').toUpperCase();
  if (t.includes('TRASLADO')) return 'Traslado Ida/Vuelta';
  return 'Valor Fijo';
};

const formatearCantidadLineaEdp = (linea) => {
  if (!linea) return 1;
  if (!modoAjusteTesoreria.value && !esEdicionManualActiva.value && linea.cantidad_mostrar !== undefined && linea.cantidad_mostrar !== null && String(linea.cantidad_mostrar).trim() !== '') {
    return linea.cantidad_mostrar;
  }
  if (esLineaCobroUnicoLocal(linea)) {
    const cNum = (linea.cantidad !== undefined && linea.cantidad !== null && String(linea.cantidad).trim() !== '') ? Number(linea.cantidad) : 1;
    return (!Number.isNaN(cNum) && cNum !== 0.5) ? cNum : 1;
  }
  return (linea.cantidad !== undefined && linea.cantidad !== null) ? linea.cantidad : 1;
};

const esRentalSinReports = computed(() => {
  const reps = props.edpData?.reports_validados || []
  if (reps.length > 0) return false
  if (props.edpData?.resumen_operativo_edp?.modo_kpi === 'RENTAL') return true
  const fIni = formFechasEdp.value.fecha_corte_inicio || props.edpData?.fecha_corte_inicio || props.edpData?.edp_activo?.fecha_corte_inicio
  const fFin = formFechasEdp.value.fecha_corte_fin || props.edpData?.fecha_corte_fin || props.edpData?.edp_activo?.fecha_corte_fin
  const flagRental = Boolean(props.edpData?.es_rental || props.edpData?.edp_activo?.es_rental || props.edpData?.proyecto?.es_rental)
  return flagRental || Boolean(fIni && fFin)
})

const resumenOperativoEdp = computed(() => {
  const srv = props.edpData?.resumen_operativo_edp
  if (srv && srv.modo_kpi) {
    if (modoAjusteTesoreria.value || esEdicionManualActiva.value) {
      const lineas = lineasEditables.value || []
      const tieneHorariaLive = lineas.some(l => esUnidadHorariaLocal(l.unidad || l.unidad_cobro, l))
      const modoLive = esRentalSinReports.value ? 'RENTAL' : (tieneHorariaLive ? 'HORARIO' : 'NO_HORARIO')
      return {
        ...srv,
        modo_kpi: modoLive,
        es_mixto_con_horas: !esRentalSinReports.value && tieneHorariaLive
      }
    }
    return srv
  }
  const lineas = (lineasEditables.value && lineasEditables.value.length > 0) ? lineasEditables.value : (props.edpData?.lineas_cotizadas || [])
  const tieneHoraria = lineas.some(l => esUnidadHorariaLocal(l.unidad || l.unidad_cobro, l))
  const modo = esRentalSinReports.value ? 'RENTAL' : (tieneHoraria ? 'HORARIO' : 'NO_HORARIO')
  let etiqueta = 'TARIFA HORARIA'
  if (modo === 'RENTAL') {
    etiqueta = 'ARRIENDO RENTAL'
  } else if (modo === 'NO_HORARIO') {
    const tieneDiario = lineas.some(l => normalizarUnidadCanonLocal(l.unidad || l.unidad_cobro, l) === 'VALOR_FIJO_DIARIO')
    const tieneMensual = lineas.some(l => normalizarUnidadCanonLocal(l.unidad || l.unidad_cobro, l) === 'VALOR_FIJO_MENSUAL')
    etiqueta = tieneDiario ? 'VALOR FIJO DIARIO' : (tieneMensual ? 'VALOR FIJO MENSUAL' : 'VALOR FIJO / SUMA ALZADA')
  } else {
    const tieneBolsa = lineas.some(l => normalizarUnidadCanonLocal(l.unidad || l.unidad_cobro, l) === 'HRS_MES_MIN')
    const modUp = String(props.edpData?.modalidad || '').toUpperCase()
    if (tieneBolsa || modUp === 'HRS_MES') etiqueta = 'BOLSA MENSUAL'
    else if (modUp === 'HORA_EFECTIVA') etiqueta = 'HORA EFECTIVA'
  }
  return {
    modo_kpi: modo,
    etiqueta_modalidad: etiqueta,
    es_mixto_con_horas: !esRentalSinReports.value && tieneHoraria,
    horas_operadas_terreno: Number(props.edpData?.resumen_financiero?.total_horas_operadas ?? 0),
    horas_base_cobradas: Number(props.edpData?.resumen_financiero?.horas_facturables_totales ?? 0) - Number(props.edpData?.resumen_financiero?.horas_sobretiempo_totales ?? 0),
    horas_st_cobradas: Number(props.edpData?.resumen_financiero?.horas_sobretiempo_totales ?? 0),
    horas_totales_cobradas: Number(props.edpData?.resumen_financiero?.horas_facturables_totales ?? 0)
  }
})

const esModalidadNoHorariaEdp = computed(() => resumenOperativoEdp.value.modo_kpi !== 'HORARIO')
const esValorFijo = esModalidadNoHorariaEdp

const esReportNoHorarioLocal = (rep) => {
  if (esModalidadNoHorariaEdp.value) return true
  if (!rep || !rep.unidad_cobro) return false
  const cod = normalizarUnidadCanonLocal(rep.unidad_cobro)
  return ['VALOR_FIJO', 'VALOR_FIJO_DIARIO', 'VALOR_FIJO_MENSUAL', 'TRASLADO_IDA', 'TRASLADO_VUELTA', 'TRASLADO_IDA_VUELTA'].includes(cod)
}

const rentalPeriodoInfo = computed(() => {
  const fIni = formFechasEdp.value.fecha_corte_inicio || props.edpData?.fecha_corte_inicio || props.edpData?.edp_activo?.fecha_corte_inicio || props.edpData?.periodo_rental?.fecha_inicio
  const fFin = formFechasEdp.value.fecha_corte_fin || props.edpData?.fecha_corte_fin || props.edpData?.edp_activo?.fecha_corte_fin || props.edpData?.periodo_rental?.fecha_fin
  let diasCalc = 0
  if (fIni && fFin) {
    const d1 = new Date(String(fIni).slice(0, 10) + 'T00:00:00')
    const d2 = new Date(String(fFin).slice(0, 10) + 'T00:00:00')
    if (!isNaN(d1) && !isNaN(d2) && d2 >= d1) {
      diasCalc = Math.round((d2 - d1) / 86400000) + 1
    }
  }
  const ovrManual = formFechasEdp.value.dias_respaldados_override
  const ovrEdp = props.edpData?.dias_respaldados_override ?? props.edpData?.edp_activo?.dias_respaldados_override
  const ovrVal = (ovrManual !== '' && ovrManual !== null && ovrManual !== undefined)
    ? ovrManual
    : ((ovrEdp !== '' && ovrEdp !== null && ovrEdp !== undefined) ? ovrEdp : null)
  const diasCobrados = (ovrVal !== null && !Number.isNaN(Number(ovrVal)))
    ? Math.max(0, Math.round(Number(ovrVal)))
    : (Number(
        props.edpData?.dias_arriendo_cobrados ??
        props.edpData?.edp_activo?.dias_arriendo_cobrados ??
        props.edpData?.periodo_rental?.dias_cobrados ??
        diasCalc
      ) || 0)
  return {
    desde: fIni ? formatearFecha(fIni) : '---',
    hasta: fFin ? formatearFecha(fFin) : '---',
    diasCobrados
  }
})

const periodoArriendoTexto = computed(() => {
  const fCorteIni = formFechasEdp.value.fecha_corte_inicio || props.edpData?.fecha_corte_inicio || props.edpData?.edp_activo?.fecha_corte_inicio
  const fCorteFin = formFechasEdp.value.fecha_corte_fin || props.edpData?.fecha_corte_fin || props.edpData?.edp_activo?.fecha_corte_fin
  if (fCorteIni && fCorteFin) {
    const iniStr = formatearFecha(fCorteIni)
    const finStr = formatearFecha(fCorteFin)
    return iniStr === finStr ? iniStr : `${iniStr} al ${finStr}`
  }
  const reps = props.edpData?.reports_validados || []
  if (reps.length > 0) {
    const sorted = [...reps].sort((a, b) => new Date(a.fecha_reporte) - new Date(b.fecha_reporte))
    const fMin = formatearFecha(sorted[0]?.fecha_reporte)
    const fMax = formatearFecha(sorted[sorted.length - 1]?.fecha_reporte)
    return fMin === fMax ? fMin : `${fMin} al ${fMax}`
  }
  const fIni = props.edpData?.proyecto?.fecha_inicio || props.edpData?.proyecto?.fecha_creacion
  const fFin = props.edpData?.proyecto?.fecha_termino || fIni
  return fIni ? (formatearFecha(fIni) === formatearFecha(fFin) ? formatearFecha(fIni) : `${formatearFecha(fIni)} al ${formatearFecha(fFin)}`) : '---'
})

const esLineaTrasladoOFijo = (linea) => esLineaCobroUnicoLocal(linea)

const calcularSubtotalLinea = (linea) => {
  if (!linea) return 0

  if (Boolean(linea._subtotalManual || linea.subtotal_manual) && linea.subtotal_calculado !== undefined && linea.subtotal_calculado !== null) {
    const subManual = Number(linea.subtotal_calculado)
    if (!Number.isNaN(subManual)) return Math.max(0, Math.round(subManual))
  }

  const valUnit = Number(linea.valorUnitario ?? linea.valor_unitario ?? linea.valor_unitario_aplicado ?? linea.precio_unitario ?? linea.tarifa ?? 0)
  const esCobroUnico = esLineaCobroUnicoLocal(linea)

  // Priorizar subtotal_calculado del motor único (/edp-conciliacion) cuando no se está editando ni fue editada manualmente,
  // evitando conservar un 50% heredado en líneas de traslado/flete (REQ-1199)
  if (!modoAjusteTesoreria.value && !linea._tarifaEditada && linea.subtotal_calculado !== undefined && linea.subtotal_calculado !== null) {
    const subCalc = Number(linea.subtotal_calculado)
    if (!(esCobroUnico && valUnit > 0 && (Number(linea.cantidad) === 0.5 || Math.abs(subCalc - Math.round(valUnit * 0.5)) <= 1))) {
      return subCalc
    }
  }

  const esEdicionManualLinea = Boolean(
    linea._tarifaEditada || modoAjusteTesoreria.value ||
    props.edpData?.edicion_manual_lineas || props.edpData?.edp_activo?.edicion_manual_lineas
  )
  const cantRaw = linea.cantidad !== undefined && linea.cantidad !== null && String(linea.cantidad).trim() !== ''
    ? Number(linea.cantidad)
    : 1
  const cant = Number.isNaN(cantRaw) ? 1 : Math.max(0, cantRaw)

  // SPEC-038 INV-EDP-26: En modo edición manual, toda línea calcula deterministamente cantidad × valorUnitario
  if (esEdicionManualLinea) {
    return Math.round(valUnit * cant)
  }

  const codUnidad = normalizarUnidadCanonLocal(linea.unidad || linea.unidad_cobro || '', linea)

  // Cobro único indivisible (Valor Fijo / TRASLADOS / Fletes) -> 100% pactado (sin factor 0.5)
  if (esCobroUnico) {
    const cantEfectiva = (cant !== 0.5 && codUnidad !== 'VALOR_FIJO') ? cant : (cant === 0 ? 0 : 1)
    return Math.round(valUnit * cantEfectiva)
  }

  if (codUnidad === 'VALOR_FIJO_DIARIO') {
    const dias = (linea.dias_aplicados !== undefined && linea.dias_aplicados !== null && !Number.isNaN(Number(linea.dias_aplicados)))
      ? Math.max(0, Number(linea.dias_aplicados))
      : cant
    return Math.round(valUnit * dias)
  }

  if (codUnidad === 'VALOR_FIJO_MENSUAL') {
    return Math.round(valUnit * cant)
  }

  if (esUnidadHorariaLocal(linea.unidad || linea.unidad_cobro, linea)) {
    if (linea.horas_aplicadas !== undefined && linea.horas_aplicadas !== null && !Number.isNaN(Number(linea.horas_aplicadas))) {
      return Math.round(valUnit * Math.max(0, Number(linea.horas_aplicadas)))
    }
    return Math.round(valUnit * cant)
  }

  return Math.round(valUnit * cant)
}

const marcarTarifaEditada = (linea) => {
  if (!linea) return
  linea._tarifaEditada = true
  linea._subtotalManual = false
  linea.subtotal_manual = false
  linea.subtotal_calculado = calcularSubtotalLinea(linea)
}

const marcarSubtotalManual = (linea, nuevoValor) => {
  if (!linea) return
  const num = Number(nuevoValor)
  linea._tarifaEditada = true
  linea._subtotalManual = true
  linea.subtotal_manual = true
  linea.subtotal_calculado = Number.isNaN(num) ? 0 : Math.max(0, Math.round(num))
}

const limpiarSubtotalManual = (linea) => {
  if (!linea) return
  linea._subtotalManual = false
  linea.subtotal_manual = false
  linea._tarifaEditada = true
  linea.subtotal_calculado = calcularSubtotalLinea(linea)
}

const esEdicionManualActiva = computed(() => Boolean(
  props.edpData?.edicion_manual_lineas || props.edpData?.edp_activo?.edicion_manual_lineas
))

const diasArriendoDisplay = computed(() => {
  const ovr = formFechasEdp.value.dias_respaldados_override
  if (ovr !== '' && ovr !== null && ovr !== undefined && !Number.isNaN(Number(ovr))) {
    return Math.max(0, Math.round(Number(ovr)))
  }
  return Number(props.edpData?.resumen_financiero?.dias_totales || 0)
})

const horasFacturablesDisplay = computed(() => {
  const ovr = formFechasEdp.value.horas_facturables_override
  if (ovr !== '' && ovr !== null && ovr !== undefined && !Number.isNaN(Number(ovr))) {
    return Math.max(0, Number(Number(ovr).toFixed(2)))
  }
  if (modoAjusteTesoreria.value || esEdicionManualActiva.value) {
    const sumaHrs = (lineasEditables.value || []).reduce((acc, l) => {
      if (!esUnidadHorariaLocal(l?.unidad || l?.unidad_cobro, l)) return acc
      const c = Number(l?.cantidad ?? 0)
      return acc + (Number.isNaN(c) ? 0 : Math.max(0, c))
    }, 0)
    return Number(sumaHrs.toFixed(2))
  }
  return Number(
    props.edpData?.resumen_operativo_edp?.horas_totales_cobradas ??
    props.edpData?.resumen_financiero?.horas_facturables_totales ??
    0
  )
})

const horasSobretiempoDisplay = computed(() => {
  const ovr = formFechasEdp.value.horas_sobretiempo_override
  if (ovr !== '' && ovr !== null && ovr !== undefined && !Number.isNaN(Number(ovr))) {
    return Math.max(0, Number(Number(ovr).toFixed(2)))
  }
  if (modoAjusteTesoreria.value || esEdicionManualActiva.value) return 0
  return Number(
    props.edpData?.resumen_operativo_edp?.horas_st_cobradas ??
    props.edpData?.resumen_financiero?.horas_sobretiempo_totales ??
    0
  )
})

const montoSobretiempoDisplay = computed(() => {
  if (modoAjusteTesoreria.value || esEdicionManualActiva.value) {
    return Number(props.edpData?.edp_activo?.monto_sobretiempo_override ?? props.edpData?.monto_sobretiempo_override ?? 0) || 0
  }
  return Number(props.edpData?.resumen_financiero?.monto_sobretiempo_neto || 0)
})

const totalNetoCalculado = computed(() => {
  if (!modoAjusteTesoreria.value && props.edpData?.resumen_financiero?.total_neto !== undefined) {
    return Number(props.edpData.resumen_financiero.total_neto)
  }
  let sub = 0
  for (const l of (lineasEditables.value || [])) {
    sub += calcularSubtotalLinea(l)
  }
  if (!esEdicionManualActiva.value && !modoAjusteTesoreria.value) {
    sub += Number(props.edpData?.resumen_financiero?.monto_sobretiempo_neto) || 0
  }
  sub -= Number(descuentoTesoreria.value) || 0
  return Math.max(0, sub)
})

const ivaCalculado = computed(() => {
  if (!modoAjusteTesoreria.value && props.edpData?.resumen_financiero?.iva_19 !== undefined) {
    return Number(props.edpData.resumen_financiero.iva_19)
  }
  return Math.round(totalNetoCalculado.value * 0.19)
})

const totalBrutoCalculado = computed(() => {
  if (!modoAjusteTesoreria.value && props.edpData?.resumen_financiero?.total_bruto !== undefined) {
    return Number(props.edpData.resumen_financiero.total_bruto)
  }
  return totalNetoCalculado.value + ivaCalculado.value
})

// === RESUMEN MULTI-FACTURA DTE (SPEC-141) ===
const totalNetoEdp = computed(() => Number(totalNetoCalculado.value) || 0)

const montoFacturadoAcumuladoEdp = computed(() => {
  if (facturasEdp.value.length > 0) {
    return facturasEdp.value.reduce((acc, f) => acc + (Number(f.monto_neto) || 0), 0)
  }
  return Number(props.edpData?.monto_facturado_edp || 0)
})

const saldoPendienteFacturarEdp = computed(() => {
  return Math.max(0, totalNetoEdp.value - montoFacturadoAcumuladoEdp.value)
})

// === CÁLCULO ACUMULATIVO Y ANULACIÓN DE CORTE (SPEC-139 / SPEC-141) ===
const montoDescuentoEdpAnteriores = computed(() => {
  if (props.edpData?.tipo_emision === 'PARCIAL_AVANCE') return 0
  return Number(props.edpData?.resumen_financiero?.monto_descuento_edp_anteriores ?? props.edpData?.monto_descuento_edp_anteriores ?? 0)
})

const montoAcumuladoObraNeto = computed(() => {
  if (props.edpData?.tipo_emision === 'PARCIAL_AVANCE') return totalNetoCalculado.value
  if (props.edpData?.resumen_financiero?.monto_acumulado_obra_neto !== undefined) {
    return Number(props.edpData.resumen_financiero.monto_acumulado_obra_neto)
  }
  if (props.edpData?.monto_acumulado_obra_neto !== undefined) {
    return Number(props.edpData.monto_acumulado_obra_neto)
  }
  return totalNetoCalculado.value + montoDescuentoEdpAnteriores.value
})

const puedeAnularBorrador = computed(() => {
  if (props.soloLectura) return false
  const idEdp = idEdpActivo.value
  if (!idEdp) return false
  const estado = estadoEdpActual.value
  if (estado === 'ANULADO' || estado === 'FACTURADO_CONFORME') return false
  if (esInformativo.value) {
    return estado === 'BORRADOR' || estado === 'EMITIDO_INFORMATIVO' || estado === 'PENDIENTE'
  }
  if (facturasEdp.value.length > 0) return false
  return (estado === 'BORRADOR' || estado === 'OBSERVADO_CONTABILIDAD' || estado === 'PENDIENTE') && !flujoEdp.value?.firma_2_contabilidad
})

const anulandoBorrador = ref(false)

const anularBorradorEdp = async () => {
  const idEdp = idEdpActivo.value
  if (!idEdp) {
    alert('No se pudo identificar el ID del Estado de Pago para anular.')
    return
  }
  const folio = props.edpData?.numero_edp || `EDP #${idEdp}`
  const mensajeConfirmacion = esInformativo.value
    ? `¿Estás seguro de dejar sin efecto y anular el EDP Informativo ${folio}?`
    : `¿Estás seguro de anular el borrador de ${folio}?\n\nAl anularlo, todos los días y reportes diarios asociados volverán a quedar disponibles para un nuevo corte.`
  const confirmar = window.confirm(mensajeConfirmacion)
  if (!confirmar) return

  anulandoBorrador.value = true
  try {
    const { data } = await apiAxios.post(`/operaciones/edp/${idEdp}/anular-borrador`, {
      id_edp: idEdp,
      id_user: currentUser.value?.id_user || 1
    })
    if (data?.success) {
      alert(`✅ ${data.message || (esInformativo.value ? 'EDP Informativo anulado exitosamente.' : 'Borrador de EDP anulado y días liberados exitosamente.')}`)
      emit('edp-actualizado')
      cerrar()
    } else {
      alert(`❌ Error al anular EDP: ${data?.error || data?.message || 'Error desconocido'}`)
    }
  } catch (err) {
    console.error('Error al anular EDP:', err)
    alert(`❌ Error al anular EDP: ${err.response?.data?.error || err.response?.data?.message || err.message}`)
  } finally {
    anulandoBorrador.value = false
  }
}

// Sincronizar líneas editables, OC, fechas del EDP y formulario de próxima Factura DTE (100% relacional sobre este id_edp)
watch(() => props.edpData, (nuevo) => {
  facturaRecienGuardada.value = false
  const edpObj = nuevo?.edp_activo || nuevo?.edp || nuevo || {}
  const diasOvr = edpObj.dias_respaldados_override ?? nuevo?.dias_respaldados_override
  const hrsFactOvr = edpObj.horas_facturables_override ?? nuevo?.horas_facturables_override
  const hrsStOvr = edpObj.horas_sobretiempo_override ?? nuevo?.horas_sobretiempo_override

  if (!modoAjusteTesoreria.value) {
    if (nuevo?.lineas_cotizadas && Array.isArray(nuevo.lineas_cotizadas)) {
      lineasEditables.value = nuevo.lineas_cotizadas.map(l => ({
        ...l,
        subtitulo: l.subtitulo || '',
        subtotal_manual: Boolean(l.subtotal_manual || l._subtotalManual),
        _subtotalManual: Boolean(l.subtotal_manual || l._subtotalManual),
        valorUnitario: Number(l.valorUnitario ?? l.valor_unitario ?? l.valor_unitario_aplicado ?? l.precio_unitario ?? l.tarifa ?? 0)
      }))
    }
    formFechasEdp.value = {
      fecha_emision: extraerFechaIsoLocal(edpObj.fecha_emision || nuevo?.fecha_emision, true),
      fecha_corte_inicio: extraerFechaIsoLocal(edpObj.fecha_corte_inicio || nuevo?.fecha_corte_inicio),
      fecha_corte_fin: extraerFechaIsoLocal(edpObj.fecha_corte_fin || nuevo?.fecha_corte_fin),
      dias_respaldados_override: (diasOvr !== null && diasOvr !== undefined) ? Number(diasOvr) : '',
      horas_facturables_override: (hrsFactOvr !== null && hrsFactOvr !== undefined) ? Number(hrsFactOvr) : '',
      horas_sobretiempo_override: (hrsStOvr !== null && hrsStOvr !== undefined) ? Number(hrsStOvr) : ''
    }
    descuentoTesoreria.value = Number(nuevo?.descuento_tesoreria ?? nuevo?.edp_activo?.descuento_tesoreria ?? 0)
    motivoDescuentoTesoreria.value = nuevo?.motivo_descuento || nuevo?.edp_activo?.motivo_descuento || ''
    observacionesEdpLocal.value = nuevo?.edp_activo?.observaciones || nuevo?.observaciones || ''
  }
  const idsActivos = Array.isArray(edpObj.reportes_ids) && edpObj.reportes_ids.length > 0
    ? edpObj.reportes_ids.map(Number)
    : (Array.isArray(nuevo?.reports_validados) ? nuevo.reports_validados.map(r => Number(r.id_reporte_avance)).filter(Boolean) : [])
  reportesSeleccionadosBorrador.value = [...new Set(idsActivos)]

  // Sincronizar OC existente
  const ocGuardada = nuevo?.proyecto?.json_field?.oc_v1 || nuevo?.proyecto?.json_field?.ordenes_compra?.[0]
  if (ocGuardada) {
    formOC.value = {
      numero_oc: ocGuardada.numero_oc || '',
      fecha_emision: ocGuardada.fecha_emision ? String(ocGuardada.fecha_emision).split('T')[0] : new Date().toISOString().split('T')[0],
      monto_neto: ocGuardada.monto_neto || 0,
      archivo: ocGuardada.archivo || null,
      observaciones: ocGuardada.observaciones || '',
      rut_emisor_oc: ocGuardada.rut_emisor_oc || null,
      rut_discrepante: Boolean(ocGuardada.rut_discrepante),
      detalle_alerta_rut: ocGuardada.detalle_alerta_rut || null
    }
  } else if (!formOC.value.numero_oc) {
    formOC.value.monto_neto = totalNetoCalculado.value || 0
    formOC.value.rut_emisor_oc = null
    formOC.value.rut_discrepante = false
    formOC.value.detalle_alerta_rut = null
  }

  // Preparar formulario para nueva factura DTE sobre este EDP (con el saldo pendiente real)
  const dtesRelacionales = Array.isArray(nuevo?.facturas_dte) ? nuevo.facturas_dte : []
  const sumaFacturado = dtesRelacionales.reduce((acc, f) => acc + (Number(f.monto_neto) || 0), 0)
  const saldoNetoSugerido = Math.max(0, (Number(totalNetoCalculado.value) || 0) - sumaFacturado)
  formFactura.value = {
    factura_numero: '',
    fecha_facturacion: new Date().toISOString().split('T')[0],
    monto_neto: saldoNetoSugerido,
    monto_exento: 0,
    monto_iva: Math.round(saldoNetoSugerido * 0.19),
    monto_bruto: saldoNetoSugerido + Math.round(saldoNetoSugerido * 0.19),
    formato_detectado: 'LAUDUS',
    id_empresa_emisora: nuevo?.proyecto?.id_empresa || 9,
    empresa_facturadora: 'Grúas San Pablo',
    rut_emisor: '52.004.162-1',
    cliente_receptor_rut: nuevo?.proyecto?.cliente_rut || '',
    cliente_receptor_nombre: nuevo?.proyecto?.cliente_nombre || '',
    archivo: null,
    observaciones: ''
  }

  // Sincronizar configuración de Dossier Completo con Hoja Verde vs Ejecutivo (REQ-1198 / REQ-1218)
  const incAnexos = nuevo?.edp_activo?.incluir_anexos_dossier ?? nuevo?.incluir_anexos_dossier ?? true
  excluirAnexosDossier.value = !Boolean(incAnexos)
}, { immediate: true })

const guardarFechasEdp = async () => {
  if (modoAjusteTesoreria.value) {
    await guardarAjustesTesoreria()
    return
  }
  const targetIdEdp = idEdpActivo.value
  const idProyecto = props.edpData?.proyecto?.id_proyecto || props.edpData?.id_proyecto
  if (!targetIdEdp && !idProyecto) return
  if (
    formFechasEdp.value.fecha_corte_inicio &&
    formFechasEdp.value.fecha_corte_fin &&
    formFechasEdp.value.fecha_corte_fin < formFechasEdp.value.fecha_corte_inicio
  ) {
    alert('⚠️ La fecha de término del período de cobro debe ser mayor o igual a la fecha de inicio.')
    return
  }
  const diasOverridePayload = (formFechasEdp.value.dias_respaldados_override === '' || formFechasEdp.value.dias_respaldados_override === null)
    ? null
    : Number(formFechasEdp.value.dias_respaldados_override)
  const hrsFactOvrPayload = (formFechasEdp.value.horas_facturables_override === '' || formFechasEdp.value.horas_facturables_override === null)
    ? null
    : Number(formFechasEdp.value.horas_facturables_override)
  const hrsStOvrPayload = (formFechasEdp.value.horas_sobretiempo_override === '' || formFechasEdp.value.horas_sobretiempo_override === null)
    ? null
    : Number(formFechasEdp.value.horas_sobretiempo_override)
  guardandoFechasEdp.value = true
  try {
    const res = targetIdEdp
      ? await apiAxios.put(`/operaciones/edp/${targetIdEdp}/fechas`, {
          fecha_emision: formFechasEdp.value.fecha_emision || null,
          fecha_corte_inicio: formFechasEdp.value.fecha_corte_inicio || null,
          fecha_corte_fin: formFechasEdp.value.fecha_corte_fin || null,
          dias_respaldados_override: diasOverridePayload,
          horas_facturables_override: hrsFactOvrPayload,
          horas_sobretiempo_override: hrsStOvrPayload,
          id_user: currentUser.value?.id_user || 1
        })
      : await apiAxios.post('/operaciones/edp/ajustes-tesoreria', {
          id_proyecto: idProyecto,
          id_edp: null,
          id_user: currentUser.value?.id_user || 1,
          fecha_emision: formFechasEdp.value.fecha_emision || null,
          fecha_corte_inicio: formFechasEdp.value.fecha_corte_inicio || null,
          fecha_corte_fin: formFechasEdp.value.fecha_corte_fin || null,
          dias_respaldados_override: diasOverridePayload,
          horas_facturables_override: hrsFactOvrPayload,
          horas_sobretiempo_override: hrsStOvrPayload
        })
    if (res.data?.success) {
      const nuevoId = res.data?.data?.id_edp
      if (props.edpData) {
        if (nuevoId && !props.edpData.id_edp) props.edpData.id_edp = nuevoId
        props.edpData.fecha_emision = formFechasEdp.value.fecha_emision
        props.edpData.fecha_corte_inicio = formFechasEdp.value.fecha_corte_inicio
        props.edpData.fecha_corte_fin = formFechasEdp.value.fecha_corte_fin
        props.edpData.dias_respaldados_override = diasOverridePayload
        props.edpData.horas_facturables_override = hrsFactOvrPayload
        props.edpData.horas_sobretiempo_override = hrsStOvrPayload
        if (res.data?.data?.dias_arriendo_cobrados !== undefined) {
          props.edpData.dias_arriendo_cobrados = res.data.data.dias_arriendo_cobrados
        }
        if (props.edpData.periodo_rental && diasOverridePayload !== null) {
          props.edpData.periodo_rental.dias_cobrados = diasOverridePayload
        }
        if (props.edpData.edp_activo) {
          props.edpData.edp_activo.fecha_emision = formFechasEdp.value.fecha_emision
          props.edpData.edp_activo.fecha_corte_inicio = formFechasEdp.value.fecha_corte_inicio
          props.edpData.edp_activo.fecha_corte_fin = formFechasEdp.value.fecha_corte_fin
          props.edpData.edp_activo.dias_respaldados_override = diasOverridePayload
          props.edpData.edp_activo.horas_facturables_override = hrsFactOvrPayload
          props.edpData.edp_activo.horas_sobretiempo_override = hrsStOvrPayload
          if (res.data?.data?.dias_arriendo_cobrados !== undefined) {
            props.edpData.edp_activo.dias_arriendo_cobrados = res.data.data.dias_arriendo_cobrados
          }
        }
      }
      pdfPreviewTimestampEdp.value = Date.now()
      emit('edp-actualizado', nuevoId ? { id_edp: nuevoId } : undefined)
      alert('✅ Fechas y parámetros del Estado de Pago actualizados correctamente.')
    } else {
      alert(`⚠️ ${res.data?.message || 'No se pudieron actualizar las fechas del EDP.'}`)
    }
  } catch (err) {
    console.error('Error al guardar fechas del EDP:', err)
    alert('❌ No se pudieron guardar las fechas: ' + (err.response?.data?.message || err.response?.data?.error || err.message))
  } finally {
    guardandoFechasEdp.value = false
  }
}

const guardarObservacionesEdp = async () => {
  if (modoAjusteTesoreria.value) {
    await guardarAjustesTesoreria()
    return
  }
  const targetIdEdp = props.edpData?.edp_activo?.id_edp || props.edpData?.id_edp
  const idProyecto = props.edpData?.proyecto?.id_proyecto || props.edpData?.id_proyecto
  if (!targetIdEdp && !idProyecto) return
  guardandoObservaciones.value = true
  try {
    const res = targetIdEdp
      ? await apiAxios.put(`/operaciones/edp/${targetIdEdp}/observaciones`, {
          observaciones: observacionesEdpLocal.value
        })
      : await apiAxios.post('/operaciones/edp/ajustes-tesoreria', {
          id_proyecto: idProyecto,
          id_edp: null,
          id_user: currentUser.value?.id_user || 1,
          observaciones: observacionesEdpLocal.value
        })
    if (res.data?.success) {
      const nuevoId = res.data?.data?.id_edp
      if (props.edpData && nuevoId && !props.edpData.id_edp) {
        props.edpData.id_edp = nuevoId
      }
      if (props.edpData?.edp_activo) {
        props.edpData.edp_activo.observaciones = observacionesEdpLocal.value
      }
      pdfPreviewTimestampEdp.value = Date.now()
      alert('✓ Observaciones del Estado de Pago guardadas exitosamente.')
      emit('edp-actualizado', nuevoId ? { id_edp: nuevoId } : undefined)
    }
  } catch (err) {
    console.error('Error al guardar observaciones del EDP:', err)
    alert('No se pudieron guardar las observaciones: ' + (err.response?.data?.message || err.message))
  } finally {
    guardandoObservaciones.value = false
  }
}

const toggleModoAjusteTesoreria = () => {
  if (props.soloLectura) return
  if (!esHabilitadoEdicion.value) {
    alert('🔒 Acceso Denegado: La edición de tarifas en el EDP solo está permitida para Tesorería (Pamela) o Administradores del Sistema.')
    return
  }
  modoAjusteTesoreria.value = !modoAjusteTesoreria.value
}

// Guardar ajustes de Tesorería o Administrador (Spec 57 / Spec 59 / SPEC-141 / INV-EDP-14 / INV-EDP-15)
const guardarAjustesTesoreria = async () => {
  const idProyecto = props.edpData?.proyecto?.id_proyecto || props.edpData?.id_proyecto
  if (!idProyecto) return
  if (
    formFechasEdp.value.fecha_corte_inicio &&
    formFechasEdp.value.fecha_corte_fin &&
    formFechasEdp.value.fecha_corte_fin < formFechasEdp.value.fecha_corte_inicio
  ) {
    alert('⚠️ La fecha de término del período de cobro debe ser mayor o igual a la fecha de inicio.')
    return
  }

  guardandoAjustes.value = true
  try {
    const lineasNormalizadas = (lineasEditables.value || []).map(l => ({
      ...l,
      concepto: String(l.descripcion || l.concepto || '').trim(),
      descripcion: String(l.descripcion || l.concepto || '').trim(),
      subtitulo: l.subtitulo || '',
      subtotal_manual: Boolean(l._subtotalManual || l.subtotal_manual),
      monto_subtotal: calcularSubtotalLinea(l),
      subtotal_calculado: calcularSubtotalLinea(l)
    }))
    const diasOverrideAj = (formFechasEdp.value.dias_respaldados_override === '' || formFechasEdp.value.dias_respaldados_override === null)
      ? null
      : Number(formFechasEdp.value.dias_respaldados_override)
    const hrsFactOverrideAj = (formFechasEdp.value.horas_facturables_override === '' || formFechasEdp.value.horas_facturables_override === null)
      ? null
      : Number(formFechasEdp.value.horas_facturables_override)
    const hrsStOverrideAj = (formFechasEdp.value.horas_sobretiempo_override === '' || formFechasEdp.value.horas_sobretiempo_override === null)
      ? null
      : Number(formFechasEdp.value.horas_sobretiempo_override)
    const payload = {
      id_proyecto: idProyecto,
      id_edp: idEdpActivo.value,
      id_user: currentUser.value.id_user || 1,
      lineas_ajustadas: lineasNormalizadas,
      descuento_global: descuentoTesoreria.value,
      motivo_ajuste: motivoDescuentoTesoreria.value,
      observaciones: observacionesEdpLocal.value || '',
      dias_respaldados_override: diasOverrideAj,
      horas_facturables_override: hrsFactOverrideAj,
      horas_sobretiempo_override: hrsStOverrideAj
    }
    if (formFechasEdp.value.fecha_emision) {
      payload.fecha_emision = formFechasEdp.value.fecha_emision
    }
    payload.fecha_corte_inicio = formFechasEdp.value.fecha_corte_inicio || null
    payload.fecha_corte_fin = formFechasEdp.value.fecha_corte_fin || null
    const { data } = await apiAxios.post('/operaciones/edp/ajustes-tesoreria', payload)
    if (data?.success) {
      const nuevoId = data?.data?.id_edp
      if (props.edpData && nuevoId && !props.edpData.id_edp) {
        props.edpData.id_edp = nuevoId
      }
      pdfPreviewTimestampEdp.value = Date.now()
      alert(`✅ ${data.message || 'Ajustes de tarifas y descuentos guardados exitosamente.'}`)
      modoAjusteTesoreria.value = false
      emit('edp-actualizado', nuevoId ? { id_edp: nuevoId } : undefined)
    } else {
      alert(`⚠️ ${data?.message || 'No se pudieron guardar los ajustes'}`)
    }
  } catch (e) {
    console.error('Error guardando ajustes:', e)
    alert('Error al guardar ajustes: ' + (e.response?.data?.message || e.message))
  } finally {
    guardandoAjustes.value = false
  }
}

const guardarJornadasBorradorEdp = async () => {
  const idProyecto = props.edpData?.proyecto?.id_proyecto || props.edpData?.id_proyecto
  if (!idProyecto) return
  guardandoJornadas.value = true
  try {
    let targetIdEdp = idEdpActivo.value
    if (!targetIdEdp) {
      const resEmit = await apiAxios.post('/operaciones/edp/emitir-corte', {
        id_proyecto: idProyecto,
        reportes_ids: reportesSeleccionadosBorrador.value,
        tipo_emision: props.edpData?.tipo_emision || 'CIERRE_MENSUAL',
        naturaleza_edp: 'DE_COBRO',
        observaciones: observacionesEdpLocal.value || '',
        fecha_corte_inicio: formFechasEdp.value.fecha_corte_inicio || undefined,
        fecha_corte_fin: formFechasEdp.value.fecha_corte_fin || undefined
      })
      targetIdEdp = resEmit.data?.data?.id_edp || null
    } else {
      await apiAxios.put(`/operaciones/edp/${targetIdEdp}/jornadas`, {
        reportes_ids: reportesSeleccionadosBorrador.value,
        id_user: currentUser.value?.id_user || 1
      })
    }
    if (props.edpData && targetIdEdp && !props.edpData.id_edp) {
      props.edpData.id_edp = targetIdEdp
    }
    pdfPreviewTimestampEdp.value = Date.now()
    emit('edp-actualizado', targetIdEdp ? { id_edp: targetIdEdp } : undefined)
    alert(`✅ Jornadas del Estado de Pago actualizadas (${reportesSeleccionadosBorrador.value.length} reportes).`)
  } catch (err) {
    console.error('Error actualizando jornadas del borrador:', err)
    alert('❌ No se pudieron actualizar las jornadas: ' + (err.response?.data?.message || err.message))
  } finally {
    guardandoJornadas.value = false
  }
}

const restaurarLineasDesdeCotizacion = async () => {
  if (!idEdpActivo.value) return
  if (!window.confirm('¿Descartar los cambios manuales en las líneas y recargar directamente desde la cotización vigente?')) return
  restaurandoCotizacion.value = true
  try {
    const { data } = await apiAxios.delete(`/operaciones/edp/${idEdpActivo.value}/edicion-manual`, {
      data: { id_user: currentUser.value?.id_user || 1 }
    })
    if (data?.success) {
      modoAjusteTesoreria.value = false
      pdfPreviewTimestampEdp.value = Date.now()
      emit('edp-actualizado', { id_edp: idEdpActivo.value })
      alert('✅ Líneas restauradas desde la cotización vigente.')
    }
  } catch (err) {
    console.error('Error restaurando líneas desde cotización:', err)
    alert('❌ Error al restaurar líneas: ' + (err.response?.data?.message || err.message))
  } finally {
    restaurandoCotizacion.value = false
  }
}

// Sincronización 1-Clic de Cobros desde ITS preservando glosas comerciales y desglose horario (REQ-1202 / REQ-1203 INV-EDP-14)
const sincronizandoIts = ref(false)
const sincronizarCobroDesdeIts = async () => {
  const idProyecto = props.edpData?.proyecto?.id_proyecto || props.edpData?.id_proyecto
  if (!idProyecto) return
  sincronizandoIts.value = true
  try {
    const { data } = await apiAxios.get(`/operaciones/its/${idProyecto}`)
    if (data?.success && data?.data) {
      const its = data.data.its || {}
      const jornadas = data.data.jornadas || []
      const edicionLibre = its.categorias_sin_costo?.edicion_libre_v1 || {}
      const nuevasLineas = []

      const crmLineas = props.edpData?.proyecto?.json_field?.crm_v1?.lineas_servicio
      const lineasComerciales = (Array.isArray(crmLineas) && crmLineas.length > 0)
        ? crmLineas
        : (Array.isArray(props.edpData?.lineas_cotizadas) ? props.edpData.lineas_cotizadas : [])

      const construirTextosComerciales = (lc, fallbackDesc, fallbackSub = '') => {
        if (!lc) {
          return { descripcion: fallbackDesc, subtitulo: fallbackSub }
        }
        const tipo = String(lc.tipo || '').trim()
        const subcat = String(lc.subcategoria || '').trim()
        const rawDesc = String(lc.descripcion || '').trim()
        const rawConc = String(lc.concepto || '').trim()
        const rawSub = String(lc.subtitulo || '').trim()
        const concepto = (tipo && subcat && !rawDesc.includes('—'))
          ? `${tipo} — ${subcat}`
          : (rawConc || (tipo && subcat ? `${tipo} — ${subcat}` : '') || rawDesc || fallbackDesc)
        const subtitulo = rawSub || ((rawDesc && rawDesc !== concepto) ? rawDesc : fallbackSub)
        return { descripcion: concepto, subtitulo }
      }

      const buscarLineaComercialEquipo = (j) => {
        const eqId = Number(j?.id_equipo || 0)
        const pat = String(j?.patente || '').trim().toUpperCase()
        const tarifa = Number(j?.tarifa_hora || 0)
        const noTraslados = lineasComerciales.filter(l => !esLineaCobroUnicoLocal(l))
        if (eqId > 0) {
          const byId = noTraslados.find(l => Number(l.id_equipo || l.equipo_asignado_id || 0) === eqId)
          if (byId) return byId
        }
        if (pat) {
          const byPat = noTraslados.find(l => String(l.patente || l.equipo_patente || '').trim().toUpperCase() === pat)
          if (byPat) return byPat
        }
        if (tarifa > 0) {
          const byTarifa = noTraslados.find(l => Number(l.valorUnitario ?? l.valor_unitario ?? l.precio_unitario ?? l.tarifa ?? 0) === tarifa)
          if (byTarifa) return byTarifa
        }
        return noTraslados[0] || lineasComerciales.find(l => !String(l.tipo || '').toUpperCase().includes('TRASLADO')) || null
      }

      // 1. Servicio fijo o valor fijo pactado (cruzando por monto y sin pisar traslados; REQ-1219/1220: separar principal fijo + múltiples adicionales fijos en I8 y variables en I9)
      const adicionalesIts = Array.isArray(its.lineas_adicionales_fijas) ? its.lineas_adicionales_fijas : []
      const sumaAdicionalesIts = adicionalesIts.reduce((acc, ad) => acc + (Number(ad.monto_subtotal ?? ad.valorUnitario ?? 0) || 0), 0)
      const vFijoTotal = Number(edicionLibre.total_ingresos_fijo || its.valor_fijo_pactado || (its.es_valor_fijo ? its.total_ingresos_horas : 0)) || 0
      const vFijoPrincipal = its.es_valor_fijo
        ? Number(
            its.valor_fijo_principal !== undefined && its.valor_fijo_principal !== null
              ? its.valor_fijo_principal
              : Math.max(0, vFijoTotal - sumaAdicionalesIts)
          ) || 0
        : 0

      if (its.es_valor_fijo && vFijoPrincipal > 0) {
        const lcFijoPrincipal = lineasComerciales.find(l => {
          const cod = normalizarUnidadCanonLocal(l.unidad || l.unidad_cobro, l)
          const t = String(l.tipo || '').toUpperCase()
          const rol = String(l.rol_nodo || '').toUpperCase()
          const esSec = Boolean(l.id_linea_servicio_padre) || ['PERSONAL', 'ACCESORIO', 'OTROS', 'HIJO_COMERCIAL', 'TRASLADO'].includes(rol) || t.includes('PERSONAL') || t.includes('ACCESORIO') || t.includes('TRASLADO')
          return !esSec && (['VALOR_FIJO', 'VALOR_FIJO_DIARIO', 'VALOR_FIJO_MENSUAL'].includes(cod) || t.includes('FIJO'))
        }) || lineasComerciales.find(l => Number(l.valorUnitario ?? l.valor_unitario ?? 0) === vFijoPrincipal && !String(l.tipo || '').toUpperCase().includes('TRASLADO'))
        const txtFijo = construirTextosComerciales(lcFijoPrincipal, 'Servicio Valor Fijo / Suma Alzada')
        const codPrincipal = normalizarUnidadCanonLocal(lcFijoPrincipal?.unidad || lcFijoPrincipal?.unidad_cobro || 'Valor Fijo', lcFijoPrincipal)
        const tarifaPrincipalUnit = Number(lcFijoPrincipal?.valorUnitario ?? lcFijoPrincipal?.valor_unitario ?? 0) || vFijoPrincipal
        const cantPrincipal = (codPrincipal === 'VALOR_FIJO_DIARIO' && tarifaPrincipalUnit > 0)
          ? Math.max(1, Math.round(vFijoPrincipal / tarifaPrincipalUnit))
          : 1
        nuevasLineas.push({
          descripcion: txtFijo.descripcion,
          subtitulo: txtFijo.subtitulo,
          tipo: lcFijoPrincipal?.tipo || 'EQUIPO',
          unidad: lcFijoPrincipal ? formatearUnidadLineaEdp(lcFijoPrincipal) : 'Valor Fijo',
          cantidad: cantPrincipal,
          valorUnitario: cantPrincipal > 1 ? tarifaPrincipalUnit : vFijoPrincipal,
          monto_subtotal: vFijoPrincipal,
          subtotal_calculado: vFijoPrincipal,
          _tarifaEditada: true
        })
      }

      if (adicionalesIts.length > 0 && (!edicionLibre.total_ingresos_fijo || its.es_valor_fijo)) {
        adicionalesIts.forEach(ad => {
          const montoAd = Number(ad.monto_subtotal ?? ad.valorUnitario ?? 0) || 0
          if (montoAd <= 0) return
          nuevasLineas.push({
            descripcion: ad.descripcion || 'Adicional Valor Fijo',
            subtitulo: ad.subtitulo || '',
            tipo: ad.tipo || 'OTROS',
            unidad: ad.unidad || 'Valor Fijo',
            cantidad: 1,
            valorUnitario: montoAd,
            monto_subtotal: montoAd,
            subtotal_calculado: montoAd,
            _tarifaEditada: true
          })
        })
      } else if (!its.es_valor_fijo && vFijoTotal > 0) {
        const lcFijo = lineasComerciales.find(l => {
          const u = String(l.unidad || '').toUpperCase()
          const t = String(l.tipo || '').toUpperCase()
          return u.includes('FIJO') || u.includes('ALZADA') || (t.includes('FIJO') && !t.includes('TRASLADO'))
        }) || lineasComerciales.find(l => Number(l.valorUnitario ?? l.valor_unitario ?? 0) === vFijoTotal)
        const txtFijo = construirTextosComerciales(lcFijo, 'Servicio Valor Fijo / Suma Alzada')
        nuevasLineas.push({
          descripcion: txtFijo.descripcion,
          subtitulo: txtFijo.subtitulo,
          tipo: lcFijo?.tipo || 'EQUIPO',
          unidad: lcFijo?.unidad || 'Valor Fijo',
          cantidad: 1,
          valorUnitario: vFijoTotal,
          monto_subtotal: vFijoTotal,
          subtotal_calculado: vFijoTotal,
          _tarifaEditada: true
        })
      }

      // 2. Revisar jornadas activas con cobro o apoyo
      jornadas.forEach((j, idx) => {
        if (j.es_oculta) return
        const sub = Number(j.subtotal) || 0
        const esFlete = String(j.tipo_servicio || '').toLowerCase().includes('flete') || String(j.tipo_servicio || '').toLowerCase().includes('traslado')
        if (esFlete) return // se procesa con fletes abajo
        if (its.es_valor_fijo && vFijoPrincipal > 0 && idx === 0 && sub === vFijoPrincipal) return // principal fijo ya agregado arriba
        const hrs = Number(j.horas_report) || 0
        const tarifaJ = Number(j.tarifa_hora) || 0
        if (its.es_valor_fijo && tarifaJ <= 0 && sub === 0) return
        const lc = buscarLineaComercialEquipo(j)
        const tarifaLc = Number(lc?.valorUnitario ?? lc?.valor_unitario ?? lc?.precio_unitario ?? lc?.tarifa ?? 0)
        const tarifaEfectiva = tarifaJ > 0 ? tarifaJ : tarifaLc
        if (sub > 0 || (hrs > 0 && tarifaEfectiva > 0)) {
          const esPorHora = lc ? esUnidadHorariaLocal(lc.unidad || lc.unidad_cobro, lc) : (hrs > 0 && tarifaEfectiva > 0)
          const fallbackDesc = j.glosa_fila || `${j.tipo_servicio || 'Servicio'} ${j.patente ? `(${j.patente})` : ''}`.trim()
          const txt = construirTextosComerciales(lc, fallbackDesc, j.glosa_fila || '')
          const subCalculado = esPorHora ? Math.round(hrs * tarifaEfectiva) : sub
          nuevasLineas.push({
            descripcion: txt.descripcion,
            subtitulo: txt.subtitulo,
            tipo: lc?.tipo || 'EQUIPO',
            id_equipo: j.id_equipo || lc?.id_equipo || null,
            patente: j.patente || lc?.patente || '',
            unidad: lc ? formatearUnidadLineaEdp(lc) : (esPorHora ? 'Horas' : 'Valor Fijo'),
            cantidad: esPorHora ? hrs : (tarifaEfectiva > 0 ? Math.max(1, Math.round(subCalculado / tarifaEfectiva)) : 1),
            valorUnitario: esPorHora ? tarifaEfectiva : (tarifaEfectiva > 0 ? tarifaEfectiva : subCalculado),
            horas_aplicadas: esPorHora ? hrs : undefined,
            monto_subtotal: subCalculado,
            subtotal_calculado: subCalculado,
            _tarifaEditada: true
          })
        }
      })

      // 2b. Caso I9 / I11: líneas secundarias variables (ej. Rigger por Hora Efectiva o Valor Fijo Diario sobre principal fijo)
      const secundariasVarsIts = Array.isArray(its.lineas_secundarias_variables) ? its.lineas_secundarias_variables : []
      if (secundariasVarsIts.length > 0) {
        secundariasVarsIts.forEach(sv => {
          const subSv = Math.round(Number(sv.monto_subtotal ?? (Number(sv.cantidad || 1) * Number(sv.valorUnitario || 0))) || 0)
          if (subSv <= 0) return
          const yaEnNuevas = nuevasLineas.some(nl =>
            String(nl.descripcion || '').trim().toUpperCase() === String(sv.descripcion || '').trim().toUpperCase() &&
            Math.round(Number(nl.monto_subtotal || 0)) === subSv
          )
          if (yaEnNuevas) return
          nuevasLineas.push({
            descripcion: sv.descripcion || 'Servicio Variable',
            subtitulo: sv.subtitulo || '',
            tipo: sv.tipo || 'PERSONAL',
            unidad: sv.unidad || 'Hora Efectiva',
            cantidad: Number(sv.cantidad || 1) || 1,
            valorUnitario: Number(sv.valorUnitario || subSv) || subSv,
            monto_subtotal: subSv,
            subtotal_calculado: subSv,
            _tarifaEditada: true
          })
        })
      }

      // 3. Fletes / Traslados
      const vFlete = Number(edicionLibre.total_ingresos_fletes || its.total_ingresos_fletes || its.valor_flete_pactado || 0) || 0
      if (vFlete > 0) {
        const lcFlete = lineasComerciales.find(l => {
          const t = String(l.tipo || '').toUpperCase()
          const u = String(l.unidad || '').toUpperCase()
          return t.includes('TRASLADO') || t.includes('FLETE') || u.startsWith('TRASLADO')
        })
        const txtFlete = construirTextosComerciales(lcFlete, 'Fletes y Traslados de Equipos')
        nuevasLineas.push({
          descripcion: txtFlete.descripcion,
          subtitulo: txtFlete.subtitulo,
          tipo: lcFlete?.tipo || 'TRASLADOS',
          unidad: lcFlete?.unidad || 'TRASLADO IDA/VUELTA',
          cantidad: 1,
          valorUnitario: vFlete,
          monto_subtotal: vFlete,
          subtotal_calculado: vFlete,
          _tarifaEditada: true
        })
      }

      if (nuevasLineas.length > 0) {
        lineasEditables.value = nuevasLineas
        modoAjusteTesoreria.value = true
        alert(`✅ Se sincronizaron ${nuevasLineas.length} líneas de cobro directamente desde el ITS. Puede revisar y guardar.`)
      } else {
        alert('ℹ️ No se detectaron montos facturables en el ITS para sincronizar.')
      }
    }
  } catch (err) {
    console.error('Error al sincronizar cobro desde ITS:', err)
    alert('Error al sincronizar cobro desde ITS: ' + (err.response?.data?.message || err.message))
  } finally {
    sincronizandoIts.value = false
  }
}

const agregarLineaManual = () => {
  lineasEditables.value.push({
    descripcion: 'Nuevo concepto de cobro',
    subtitulo: '',
    tipo: 'EQUIPO',
    unidad: 'Horas',
    cantidad: 1,
    valorUnitario: 0,
    monto_subtotal: 0,
    _tarifaEditada: true
  })
}

const eliminarLineaManual = (index) => {
  if (confirm('¿Desea eliminar esta línea del Estado de Pago?')) {
    lineasEditables.value.splice(index, 1)
  }
}

// Métodos de Solicitud de Modificación (RFC de EDP) (Spec 59 / REQ-037)
const enviarSolicitudModificacion = async () => {
  if (!formRfc.value.descripcion.trim()) {
    alert('Por favor ingresa el detalle y justificación del cambio requerido.')
    return
  }
  const idProyecto = props.edpData?.proyecto?.id_proyecto || props.edpData?.id_proyecto
  if (!idProyecto) return

  enviandoRfc.value = true
  try {
    const { data } = await apiAxios.post('/operaciones/edp/solicitar-modificacion', {
      id_proyecto: idProyecto,
      id_edp: idEdpActivo.value,
      id_user: currentUser.value.id_user || 1,
      tipo_modificacion: formRfc.value.tipo_modificacion,
      descripcion: formRfc.value.descripcion,
      monto_estimado: formRfc.value.monto_estimado
    })
    if (data?.success) {
      alert('🚀 Solicitud de modificación enviada exitosamente.\nSe ha notificado de inmediato a Tesorería (Pamela Seguel) y Administración (Sergio Gajardo) vía Correo y WhatsApp.')
      modalSolicitudRfcAbierto.value = false
      formRfc.value.descripcion = ''
      formRfc.value.monto_estimado = null
      emit('edp-actualizado')
    } else {
      alert('⚠️ ' + (data?.message || 'Error al enviar solicitud'))
    }
  } catch (e) {
    console.error('Error enviando RFC:', e)
    alert('Error al enviar solicitud: ' + (e.response?.data?.message || e.message))
  } finally {
    enviandoRfc.value = false
  }
}

const aplicarRfc = (s) => {
  modoAjusteTesoreria.value = true
  if (s.monto_estimado && !descuentoTesoreria.value) {
    descuentoTesoreria.value = s.monto_estimado
  }
  if (!motivoDescuentoTesoreria.value) {
    motivoDescuentoTesoreria.value = `Ajuste según RFC por ${s.nombre_solicitante}: ${s.descripcion}`
  }
}

const resolverRfc = async (idSolicitud, accion) => {
  const idProyecto = props.edpData?.proyecto?.id_proyecto || props.edpData?.id_proyecto
  if (!idProyecto) return
  const comentario = prompt(`Comentario o justificación de resolución (${accion}):`, accion === 'APLICADA' ? 'Ajuste procesado' : 'No procede ajuste')
  if (comentario === null) return

  try {
    const { data } = await apiAxios.post('/operaciones/edp/resolver-solicitud-modificacion', {
      id_proyecto: idProyecto,
      id_edp: idEdpActivo.value,
      id_solicitud: idSolicitud,
      id_user: currentUser.value.id_user || 1,
      accion: accion,
      comentario_resolucion: comentario
    })
    if (data?.success) {
      alert(`✅ Requerimiento marcado como ${accion}`)
      emit('edp-actualizado')
    } else {
      alert(`⚠️ ${data?.message}`)
    }
  } catch (e) {
    console.error('Error resolviendo RFC:', e)
    alert('Error al resolver requerimiento: ' + (e.response?.data?.message || e.message))
  }
}

// Métodos de Soporte Documental: OC y Factura (Spec 60 / REQ-038)
const triggerFileInputOC = () => fileInputOC.value?.click()
const triggerFileInputFactura = () => fileInputFactura.value?.click()

const quitarArchivoOC = () => {
  formOC.value.archivo = null
  formOC.value.rut_emisor_oc = null
  formOC.value.rut_discrepante = false
  formOC.value.detalle_alerta_rut = null
}

const onArchivoOCSeleccionado = async (e) => {
  const file = e.target.files?.[0]
  if (!file) return
  subiendoArchivoOC.value = true
  const esPdf = file.name.toLowerCase().endsWith('.pdf') || file.type === 'application/pdf'
  const idProyecto = props.edpData?.proyecto?.id_proyecto || props.edpData?.id_proyecto || null

  try {
    const formData = new FormData()
    formData.append('archivo', file)
    formData.append('tenant_code', 'gsp')
    formData.append('modulo', 'ordenes_compra')
    formData.append('tipo_doc', 'ORDEN_COMPRA')
    formData.append('name_doc_orig', file.name)
    formData.append('id_user', currentUser.value?.id_user || 1)

    const uploadPromise = apiAxios.post('/v1/storage/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    })

    let parsePromise = Promise.resolve(null)
    if (esPdf) {
      parsePromise = new Promise((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(reader.result)
        reader.onerror = reject
        reader.readAsDataURL(file)
      })
        .then((b64) => apiAxios.post('/operaciones/edp/parsear-oc-pdf', {
          pdf_base64: b64,
          nombre_archivo: file.name,
          id_proyecto: idProyecto
        }))
        .catch((parseErr) => {
          console.warn('Aviso parseando PDF de OC:', parseErr)
          return null
        })
    }

    const [uploadRes, parseRes] = await Promise.all([uploadPromise, parsePromise])
    const data = uploadRes?.data
    const doc = data?.data || data?.documento || {}
    formOC.value.archivo = {
      id_doc: doc.id_doc,
      nombre: doc.name_doc_orig || file.name,
      url: doc.url || `/api/v1/storage/view/${doc.id_doc}`
    }

    const parsed = parseRes?.data?.success ? parseRes.data.data : null
    if (parsed) {
      if (!formOC.value.numero_oc && parsed.numero_oc) {
        formOC.value.numero_oc = parsed.numero_oc
      }
      if (parsed.fecha_emision) {
        formOC.value.fecha_emision = parsed.fecha_emision
      }
      if ((!formOC.value.monto_neto || Number(formOC.value.monto_neto) === 0) && Number(parsed.monto_neto) > 0) {
        formOC.value.monto_neto = Number(parsed.monto_neto)
      }
      formOC.value.rut_emisor_oc = parsed.rut_emisor_oc || null
      formOC.value.rut_discrepante = Boolean(parsed.rut_discrepante)
      formOC.value.detalle_alerta_rut = parsed.detalle_alerta_rut || null
      if (!formOC.value.archivo?.url && parsed.archivo_url) {
        formOC.value.archivo = {
          nombre: parsed.nombre_archivo || file.name,
          url: parsed.archivo_url
        }
      }

      if (parsed.rut_discrepante === true) {
        alert(
          `⚠️ ADVERTENCIA: RUT DIFERENTE EN ORDEN DE COMPRA\n\n` +
          `El PDF de la OC indica RUT ${parsed.rut_emisor_oc || 'No detectado'}, ` +
          `distinto al RUT del cliente de la OT (${props.edpData?.proyecto?.cliente_rut || 'Sin RUT'}).\n\n` +
          `${parsed.detalle_alerta_rut || ''}\n` +
          `La OC fue cargada y puedes guardarla si corresponde a razón social relacionada o consorcio; quedará marcada con alerta para facturación.`
        )
        return
      }
    }

    alert('✅ Archivo de Orden de Compra cargado exitosamente.')
  } catch (err) {
    console.error('Error al subir archivo de OC:', err)
    alert('Error al subir archivo de OC: ' + (err.response?.data?.message || err.message))
  } finally {
    subiendoArchivoOC.value = false
    if (e.target) e.target.value = ''
  }
}

const irABloqueFacturaYSubir = () => {
  const el = document.getElementById('bloque-factura-laudus-edp')
  if (el) {
    el.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }
  if (!props.soloLectura) {
    setTimeout(() => {
      triggerFileInputFactura()
    }, 180)
  }
}

const onArchivoFacturaSeleccionado = async (e) => {
  const file = e.target.files?.[0]
  if (!file) return
  subiendoArchivoFactura.value = true
  const esPdf = file.name.toLowerCase().endsWith('.pdf') || file.type === 'application/pdf'
  if (esPdf) reconociendoPdfLaudus.value = true

  try {
    // 1. Si es PDF, parsear automáticamente DTE Laudus (extrae folio, RUT emisor/receptor, montos y guarda en storage)
    if (esPdf) {
      const b64 = await new Promise((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(reader.result)
        reader.onerror = reject
        reader.readAsDataURL(file)
      })

      const parseRes = await apiAxios.post('/operaciones/edp/parsear-dte-pdf', {
        pdf_base64: b64,
        nombre_archivo: file.name
      })

      if (parseRes.data?.success && parseRes.data.data) {
        const d = parseRes.data.data
        const limpiarRut = r => String(r || '').replace(/[^0-9kK]/g, '').toUpperCase()
        const RUTS_HOLDING_VALIDOS = ['520041621', '762095343', '762185768', '782545353']

        const rutEmisor = limpiarRut(d.rut_emisor)
        if (rutEmisor && !RUTS_HOLDING_VALIDOS.includes(rutEmisor)) {
          alert(
            `❌ RECHAZO TRIBUTARIO: EMISOR NO PERTENECE AL HOLDING GSP\n\n` +
            `El documento indica como emisor: ${d.empresa_facturadora || 'No identificada'} (RUT: ${d.rut_emisor || 'No detectado'}).\n` +
            `Solo se admiten facturas emitidas por empresas oficiales del holding (Grúas San Pablo, Bestmaq, Logística del Sur, Royal Rental).`
          )
          if (e.target) e.target.value = ''
          return
        }

        const rutDte = limpiarRut(d.cliente_receptor_rut)
        const rutOt = limpiarRut(props.edpData?.proyecto?.cliente_rut)
        if (rutDte && rutOt && rutDte !== rutOt) {
          alert(
            `❌ RECHAZO CONTABLE: INCONGRUENCIA DE CLIENTE MANDANTE\n\n` +
            `La factura subida (N° ${d.folio_dte || 'S/N'}) fue emitida a ${d.cliente_receptor_nombre || 'Otro'} (RUT ${d.cliente_receptor_rut}), ` +
            `pero esta OT corresponde a ${props.edpData?.proyecto?.cliente_nombre || 'Mandante'} (RUT ${props.edpData?.proyecto?.cliente_rut}).`
          )
          if (e.target) e.target.value = ''
          return
        }

        formFactura.value = {
          ...formFactura.value,
          factura_numero: d.folio_dte || formFactura.value.factura_numero,
          fecha_facturacion: d.fecha_emision || formFactura.value.fecha_facturacion,
          monto_exento: Number(d.monto_exento) || 0,
          monto_neto: Number(d.monto_neto) || formFactura.value.monto_neto || totalNetoCalculado.value || 0,
          monto_iva: Number(d.monto_iva) || 0,
          monto_bruto: Number(d.monto_total) || (Number(d.monto_neto) ? Math.round(Number(d.monto_neto) * 1.19) : formFactura.value.monto_bruto),
          formato_detectado: d.formato_detectado || 'LAUDUS',
          id_empresa_emisora: d.id_empresa_emisora || 9,
          empresa_facturadora: d.empresa_facturadora || 'Grúas San Pablo',
          rut_emisor: d.rut_emisor || '52.004.162-1',
          cliente_receptor_rut: d.cliente_receptor_rut || props.edpData?.proyecto?.cliente_rut || '',
          cliente_receptor_nombre: d.cliente_receptor_nombre || props.edpData?.proyecto?.cliente_nombre || '',
          archivo: d.archivo_url
            ? { nombre: d.nombre_archivo || file.name, url: d.archivo_url }
            : formFactura.value.archivo
        }

        if (d.archivo_url) {
          alert(`✅ Factura Laudus #${d.folio_dte || 'S/N'} reconocida y cargada correctamente. Ahora puedes pulsar "Firmar Subida" para certificar con tu PIN FES.`)
          return
        }
      }
    }

    // 2. Respaldo estándar en /v1/storage/upload (para imágenes o PDFs sin URL previa)
    const formData = new FormData()
    formData.append('archivo', file)
    formData.append('tenant_code', 'gsp')
    formData.append('modulo', 'facturas')
    formData.append('tipo_doc', 'FACTURA_DTE')
    formData.append('name_doc_orig', file.name)
    formData.append('id_user', currentUser.value?.id_user || 1)

    const { data } = await apiAxios.post('/v1/storage/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    })
    const doc = data?.data || data?.documento || {}
    formFactura.value.archivo = {
      id_doc: doc.id_doc,
      nombre: doc.name_doc_orig || file.name,
      url: doc.url || `/api/v1/storage/view/${doc.id_doc}`
    }
    alert('✅ Archivo de Factura cargado exitosamente.')
  } catch (err) {
    console.error('Error al subir archivo de Factura:', err)
    alert('Error al subir archivo de Factura: ' + (err.response?.data?.message || err.message))
  } finally {
    subiendoArchivoFactura.value = false
    reconociendoPdfLaudus.value = false
    if (e.target) e.target.value = ''
  }
}

const asumirSinOcModal = () => {
  formOC.value.numero_oc = 'S/OC - ASUME EDP'
  formOC.value.monto_neto = totalNetoCalculado.value || 0
  formOC.value.observaciones = 'Cliente sin OC formal. Se asume monto íntegro del EDP'
}

const guardarOcDirecta = async () => {
  if (!formOC.value.numero_oc) {
    alert('Por favor ingresa el N° de la Orden de Compra o pulsa "Sin OC (Asumir EDP)".')
    return
  }
  const idProyecto = props.edpData?.proyecto?.id_proyecto || props.edpData?.id_proyecto
  if (!idProyecto) return

  guardandoOC.value = true
  try {
    const { data } = await apiAxios.post('/operaciones/edp/soporte-documental', {
      id_proyecto: idProyecto,
      id_edp: idEdpActivo.value,
      id_user: currentUser.value?.id_user || 1,
      oc: {
        numero_oc: formOC.value.numero_oc,
        fecha_emision: formOC.value.fecha_emision,
        monto_neto: formOC.value.monto_neto,
        archivo: formOC.value.archivo,
        archivo_url: formOC.value.archivo?.url || undefined,
        rut_emisor_oc: formOC.value.rut_emisor_oc || undefined,
        rut_discrepante: Boolean(formOC.value.rut_discrepante),
        detalle_alerta_rut: formOC.value.detalle_alerta_rut || undefined,
        asumido_sin_oc: formOC.value.numero_oc.includes('S/OC')
      }
    })
    if (data?.success) {
      alert('✅ Orden de Compra guardada exitosamente.')
      emit('edp-actualizado')
    }
  } catch (e) {
    console.error('Error guardando OC:', e)
    alert('Error al guardar OC: ' + (e.response?.data?.message || e.message))
  } finally {
    guardandoOC.value = false
  }
}

const persistirFacturaSoporte = async (declararCerrado = false) => {
  const idProyecto = props.edpData?.proyecto?.id_proyecto || props.edpData?.id_proyecto
  if (!idProyecto) throw new Error('Proyecto no identificado')

  const neto = Number(formFactura.value.monto_neto) || saldoPendienteFacturarEdp.value || totalNetoCalculado.value || 0
  const exento = Number(formFactura.value.monto_exento) || 0
  const iva = Number(formFactura.value.monto_iva) || Math.round(neto * 0.19)
  const total = Number(formFactura.value.monto_bruto) || (neto + exento + iva)

  const { data } = await apiAxios.post('/operaciones/edp/soporte-documental', {
    id_proyecto: idProyecto,
    id_edp: idEdpActivo.value,
    id_user: currentUser.value?.id_user || 1,
    oc: formOC.value.numero_oc ? {
      numero_oc: formOC.value.numero_oc,
      fecha_emision: formOC.value.fecha_emision,
      monto_neto: formOC.value.monto_neto,
      archivo: formOC.value.archivo,
      archivo_url: formOC.value.archivo?.url || undefined,
      rut_emisor_oc: formOC.value.rut_emisor_oc || undefined,
      rut_discrepante: Boolean(formOC.value.rut_discrepante),
      detalle_alerta_rut: formOC.value.detalle_alerta_rut || undefined
    } : null,
    factura: {
      folio_dte: formFactura.value.factura_numero,
      factura_numero: formFactura.value.factura_numero,
      formato_detectado: formFactura.value.formato_detectado || 'LAUDUS',
      id_empresa_emisora: formFactura.value.id_empresa_emisora || props.edpData?.proyecto?.id_empresa || 9,
      empresa_facturadora: formFactura.value.empresa_facturadora || 'Grúas San Pablo',
      rut_emisor: formFactura.value.rut_emisor || '52.004.162-1',
      cliente_receptor_rut: formFactura.value.cliente_receptor_rut || props.edpData?.proyecto?.cliente_rut || '',
      cliente_receptor_nombre: formFactura.value.cliente_receptor_nombre || props.edpData?.proyecto?.cliente_nombre || '',
      fecha_emision: formFactura.value.fecha_facturacion,
      fecha_facturacion: formFactura.value.fecha_facturacion,
      monto_exento: exento,
      monto_neto: neto,
      monto_iva: iva,
      monto_total: total,
      monto_bruto: total,
      observaciones: formFactura.value.observaciones,
      archivo: formFactura.value.archivo,
      archivo_url: formFactura.value.archivo?.url || null,
      nombre_archivo: formFactura.value.archivo?.nombre || null
    },
    declarar_facturado: declararCerrado
  })
  return data
}

const eliminarFacturaDte = async (dte) => {
  const idEdp = idEdpActivo.value
  if (!idEdp || !dte?.id_factura_dte) return
  if (!window.confirm(`¿Eliminar la Factura DTE #${dte.folio_dte} de este Estado de Pago?\n\nEl saldo pendiente del EDP se recalculará automáticamente.`)) {
    return
  }
  eliminandoDteId.value = dte.id_factura_dte
  try {
    const { data } = await apiAxios.delete(`/operaciones/edp/${idEdp}/dte/${dte.id_factura_dte}`, {
      data: { id_user: currentUser.value?.id_user || 1 }
    })
    if (data?.success) {
      alert(`✅ ${data.message || `Factura DTE #${dte.folio_dte} eliminada correctamente.`}`)
      emit('edp-actualizado')
    } else {
      alert(`⚠️ ${data?.error || data?.message || 'No se pudo eliminar la factura DTE'}`)
    }
  } catch (err) {
    console.error('Error al eliminar Factura DTE:', err)
    alert('Error al eliminar Factura DTE: ' + (err.response?.data?.error || err.response?.data?.message || err.message))
  } finally {
    eliminandoDteId.value = null
  }
}

const getUrlArchivoDte = (dte) => {
  if (!dte) return '#'
  if (dte.archivo_url) return getUrlArchivoAdjunto({ url: dte.archivo_url })
  if (dte.archivo) return getUrlArchivoAdjunto(dte.archivo)
  return '#'
}

const guardarFacturaYConcluir = async (declararCerrado = true) => {
  if (!formFactura.value.factura_numero) {
    alert('Por favor sube el PDF de la Factura Laudus o ingresa el N° de Factura Emitida.')
    return
  }
  if (declararCerrado && !window.confirm(`¿Confirmas declarar el EDP como FACTURADO con Factura N° ${formFactura.value.factura_numero}?`)) {
    return
  }

  guardandoFactura.value = true
  try {
    const data = await persistirFacturaSoporte(declararCerrado)
    if (data?.success) {
      facturaRecienGuardada.value = true
      formFactura.value.factura_numero = ''
      formFactura.value.archivo = null
      formFactura.value.observaciones = ''
      alert(`✅ ${data.message || 'Factura DTE registrada exitosamente en este Estado de Pago'}`)
      emit('edp-actualizado')
    }
  } catch (e) {
    console.error('Error guardando Factura:', e)
    alert('Error al guardar Factura: ' + (e.response?.data?.message || e.message))
  } finally {
    guardandoFactura.value = false
  }
}

const guardarFacturaYAbrirFirmaPaso2 = async () => {
  if (!formFactura.value.factura_numero) {
    alert('Por favor sube primero el PDF de la Factura emitida en Laudus.')
    return
  }
  guardandoFactura.value = true
  try {
    const data = await persistirFacturaSoporte(false)
    if (data?.success) {
      facturaRecienGuardada.value = true
      formFactura.value.factura_numero = ''
      formFactura.value.archivo = null
      formFactura.value.observaciones = ''
      emit('edp-actualizado')
      abrirModalPinFes(2)
    }
  } catch (e) {
    console.error('Error guardando Factura previa a firma FES:', e)
    alert('Error al guardar Factura Laudus: ' + (e.response?.data?.message || e.message))
  } finally {
    guardandoFactura.value = false
  }
}

const getUrlArchivoAdjunto = (archivo) => {
  if (!archivo) return '#'
  const baseApi = (apiAxios.defaults.baseURL || '').replace(/\/$/, '')
  const prefix = baseApi.replace(/\/api$/, '')
  if (archivo.url) {
    if (archivo.url.startsWith('http')) return archivo.url
    return `${prefix}${archivo.url.startsWith('/') ? '' : '/'}${archivo.url}`
  }
  if (archivo.id_doc) {
    return `${baseApi}/archivo/ver/${archivo.id_doc}`
  }
  return '#'
}

// Previsualización + PIN FES Integrado (Circuito 2 Pasos Desacoplados EDP / 1 Paso Informativo)
const abrirModalPinFes = async (paso = null) => {
  const pasoTarget = esInformativo.value ? 1 : (Number(paso) || pasoSugeridoFirma.value || 1)
  if ((pasoTarget === 2 || pasoTarget === 3) && !esAprobadorContabilidad.value) {
    alert('🔒 Segregación de Funciones: La Aprobación Formal FES de Contabilidad corresponde exclusivamente a Maritza Seguel o Administración.')
    return
  }
  forzarFirmaEnPreview.value = true
  pasoFirmaSeleccionado.value = pasoTarget
  forzarCierreEdp.value = false
  pinDigits.value = ['', '', '', '']
  pinError.value = ''
  observacionesFirma.value = ''
  if (pasoTarget === 1) {
    enviarCopiaCliente.value = true
    const emailProp = props.edpData?.proyecto?.cliente_email || 
                      props.edpData?.cliente_email || 
                      props.edpData?.proyecto?.json_field?.crm_v1?.contacto_email || 
                      props.edpData?.proyecto?.json_field?.crm_v1?.cliente_email || ''
    emailClienteCopia.value = emailProp
  }
  pdfPreviewTimestampEdp.value = Date.now()
  modalPrevisualizacionPdfEdpAbierto.value = true
  await nextTick()
  pinInputs.value[0]?.focus()
}

const abrirModalDevolucionConta = () => {
  observacionDevolucionTexto.value = ''
  modalDevolucionContaAbierto.value = true
}

const confirmarDevolucionEdpConta = async () => {
  const obs = observacionDevolucionTexto.value.trim()
  if (!obs) {
    alert('Debes ingresar la observación para devolver el EDP a Control de Gestión (Yiara Mendoza).')
    return
  }

  const idProyecto = props.edpData?.proyecto?.id_proyecto || props.edpData?.id_proyecto
  if (!idProyecto) return

  procesandoDevolucionConta.value = true
  try {
    const res = await apiAxios.post('/operaciones/edp/firmar-paso', {
      id_proyecto: idProyecto,
      id_edp: idEdpActivo.value,
      id_user: currentUser.value.id_user || 1,
      paso: 2,
      accion: 'DEVOLVER',
      observaciones: obs
    })
    if (res.data?.success) {
      modalDevolucionContaAbierto.value = false
      observacionDevolucionTexto.value = ''
      alert(`↩️ ${res.data.message}`)
      emit('edp-actualizado')
    }
  } catch (err) {
    console.error('Error al devolver EDP con observaciones:', err)
    alert('Error al devolver EDP: ' + (err.response?.data?.message || err.message))
  } finally {
    procesandoDevolucionConta.value = false
  }
}

const onPinInput = (index, event) => {
  const val = event.target.value.replace(/\D/g, '')
  pinDigits.value[index] = val ? val[val.length - 1] : ''
  if (val && index < 3) {
    pinInputs.value[index + 1]?.focus()
  }
}

const onPinBackspace = (index, event) => {
  if (!pinDigits.value[index] && index > 0) {
    pinInputs.value[index - 1]?.focus()
  }
}

function sha256PureJsFallback(ascii) {
  const rightRotate = (value, amount) => (value >>> amount) | (value << (32 - amount))
  const mathPow = Math.pow
  const maxWord = mathPow(2, 32)
  let result = ''
  const words = []
  const asciiBitLength = ascii.length * 8
  let hash = []
  const k = []
  let primeCounter = 0
  const isComposite = {}
  for (let candidate = 2; primeCounter < 64; candidate++) {
    if (!isComposite[candidate]) {
      for (let i = 0; i < 313; i += candidate) isComposite[i] = candidate
      hash[primeCounter] = (mathPow(candidate, 0.5) * maxWord) | 0
      k[primeCounter++] = (mathPow(candidate, 1 / 3) * maxWord) | 0
    }
  }
  ascii += '\x80'
  while (ascii.length % 64 - 56) ascii += '\x00'
  for (let i = 0; i < ascii.length; i++) {
    const j = ascii.charCodeAt(i)
    words[i >> 2] |= j << ((3 - i) % 4) * 8
  }
  words[words.length] = (asciiBitLength / maxWord) | 0
  words[words.length] = asciiBitLength
  for (let j = 0; j < words.length;) {
    const w = words.slice(j, j += 16)
    const oldHash = hash.slice(0)
    hash = hash.slice(0, 8)
    for (let i = 0; i < 64; i++) {
      const w15 = w[i - 15], w2 = w[i - 2]
      const a = hash[0], e = hash[4]
      const temp1 = hash[7] + (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25)) + ((e & hash[5]) ^ ((~e) & hash[6])) + k[i] +
        (w[i] = (i < 16) ? w[i] : (w[i - 16] + (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3)) + w[i - 7] + (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))) | 0)
      const temp2 = (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22)) + ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]))
      hash = [(temp1 + temp2) | 0].concat(hash)
      hash[4] = (hash[4] + temp1) | 0
    }
    for (let i = 0; i < 8; i++) hash[i] = (hash[i] + oldHash[i]) | 0
  }
  for (let i = 0; i < 8; i++) {
    for (let j = 3; j + 1; j--) {
      const b = (hash[i] >> (j * 8)) & 255
      result += ((b < 16) ? 0 : '') + b.toString(16)
    }
  }
  return result
}

async function sha256Hex(plainText) {
  const raw = String(plainText || '')
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.subtle) {
    try {
      const enc = new TextEncoder().encode(raw)
      const hashBuf = await globalThis.crypto.subtle.digest('SHA-256', enc)
      return Array.from(new Uint8Array(hashBuf)).map(b => b.toString(16).padStart(2, '0')).join('')
    } catch (_) {}
  }
  return sha256PureJsFallback(unescape(encodeURIComponent(raw)))
}

const procesarFirmaComercial = async () => {
  const pin = pinDigits.value.join('')
  if (pin.length < 4) {
    pinError.value = 'Debes ingresar los 4 dígitos del PIN.'
    return
  }

  procesandoFirma.value = true
  pinError.value = ''

  try {
    // Segregación de funciones: Hito 2 exclusivo de Aprobación Contabilidad (Maritza / Admin)
    if (!esInformativo.value && Number(pasoFirmaSeleccionado.value) === 2 && !esAprobadorContabilidad.value) {
      pinError.value = 'Segregación de Funciones: La Aprobación Formal FES de Contabilidad corresponde exclusivamente a Maritza Seguel o Administración.'
      procesandoFirma.value = false
      return
    }

    // Si es Paso 2 (Contabilidad) y hay datos de una factura nueva en el formulario pendiente de guardar, persistirla primero
    if (!esInformativo.value && Number(pasoFirmaSeleccionado.value) === 2 && formFactura.value.factura_numero) {
      await persistirFacturaSoporte(false)
      facturaRecienGuardada.value = true
      formFactura.value.factura_numero = ''
      formFactura.value.archivo = null
      formFactura.value.observaciones = ''
    }

    const pinHash = await sha256Hex(pin)
    const idProyecto = props.edpData?.proyecto?.id_proyecto || props.edpData?.id_proyecto

    const res = await apiAxios.post('/operaciones/edp/firmar-paso', {
      id_proyecto: idProyecto,
      id_edp: idEdpActivo.value,
      id_user: currentUser.value.id_user || 1,
      paso: esInformativo.value ? 1 : (pasoFirmaSeleccionado.value || 1),
      accion: 'FIRMAR',
      pass_fes: pinHash,
      es_pago_anticipado: esPagoAnticipado.value,
      observaciones: observacionesFirma.value,
      monto_edp_neto: totalNetoCalculado.value || 0,
      enviar_copia_cliente: enviarCopiaCliente.value,
      email_cliente_copia: emailClienteCopia.value,
      incluir_anexos_dossier: !excluirAnexosDossier.value,
      forzar_cierre_edp: Boolean(forzarCierreEdp.value)
    })

    const json = res.data
    if (json.success) {
      modalPrevisualizacionPdfEdpAbierto.value = false
      forzarFirmaEnPreview.value = false
      forzarCierreEdp.value = false
      pinDigits.value = ['', '', '', '']
      pinError.value = ''
      pdfPreviewTimestampEdp.value = Date.now()
      alert(`✅ ${json.message}\nCódigo FES: ${json.codigo_fes}`)
      emit('edp-actualizado')
    } else {
      pinError.value = json.message || 'PIN FES incorrecto'
    }
  } catch (err) {
    console.error('Error al firmar EDP:', err)
    pinError.value = 'Error al procesar firma: ' + (err.response?.data?.message || err.message)
  } finally {
    procesandoFirma.value = false
  }
}

const cerrar = () => {
  emit('close')
}

// DEV-17: Estado y acciones de Reversión Controlada de EDP y Desvínculo DTE (SOLO ADMIN + PIN FES)
const puedeReversarEdpAdmin = computed(() => {
  if (!esSoloAdminReversa.value || !idEdpActivo.value) return false
  const est = String(estadoEdpActual.value || '').trim().toUpperCase()
  return !['BORRADOR', 'ANULADO', ''].includes(est)
})

const edpPoseeFirma2 = computed(() => {
  const activo = props.edpData?.edp_activo || props.edpData || {}
  return Boolean(
    flujoEdp.value?.firma_2_contabilidad ||
    activo?.id_user_firma_2 ||
    activo?.firma_2_contabilidad
  )
})

const tieneCandadoTributarioDte = computed(() => {
  if (facturasEdp.value.length > 0) return true
  const activo = props.edpData?.edp_activo || props.edpData || {}
  const folioHist = String(activo?.folio_factura_erp || '').trim()
  return estadoEdpActual.value === 'FACTURADO_CONFORME' && Boolean(folioHist && folioHist.toUpperCase() !== 'SERVICIO INTERNO')
})

const historialReversasEdp = computed(() => {
  return Array.isArray(props.edpData?.historial_reversas) ? props.edpData.historial_reversas : []
})

const modalReversaEdpAbierto = ref(false)
const ejecutandoReversaEdp = ref(false)
const errorReversaEdp = ref('')
const formReversaEdp = ref({
  modo_reversa: 'A_BORRADOR',
  motivo: ''
})
const pinDigitsReversaEdp = ref(['', '', '', ''])
const pinInputsReversaEdp = ref([])

const abrirModalReversaEdp = async () => {
  const synced = syncActiveEnvSession()
  errorReversaEdp.value = !synced?.token
    ? 'Tu sesión ha expirado. Inicia sesión nuevamente para continuar.'
    : ''
  formReversaEdp.value = {
    modo_reversa: edpPoseeFirma2.value ? 'QUITAR_APROBACION_CONTA' : 'A_BORRADOR',
    motivo: ''
  }
  pinDigitsReversaEdp.value = ['', '', '', '']
  modalReversaEdpAbierto.value = true
  await nextTick()
  pinInputsReversaEdp.value[0]?.focus()
}

const irATablaFacturasParaDesvincular = () => {
  modalReversaEdpAbierto.value = false
  const el = document.getElementById('bloque-factura-laudus-edp')
  if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' })
}

const onPinReversaEdpInput = (index, event) => {
  const val = String(event?.target?.value || '').replace(/\D/g, '').slice(-1)
  pinDigitsReversaEdp.value[index] = val
  if (event?.target) event.target.value = val
  errorReversaEdp.value = ''
  if (val && index < 3) {
    pinInputsReversaEdp.value[index + 1]?.focus()
  }
}

const onPinReversaEdpPaste = (event) => {
  const text = String(event?.clipboardData?.getData('text') || '').replace(/\D/g, '').slice(0, 4)
  if (!text) return
  for (let i = 0; i < 4; i++) {
    pinDigitsReversaEdp.value[i] = text[i] || ''
  }
  errorReversaEdp.value = ''
  const focusIdx = Math.min(text.length, 4) - 1
  if (focusIdx >= 0) {
    nextTick(() => pinInputsReversaEdp.value[focusIdx]?.focus())
  }
}

const onPinReversaEdpBackspace = (index) => {
  if (!pinDigitsReversaEdp.value[index] && index > 0) {
    pinInputsReversaEdp.value[index - 1]?.focus()
  }
}

const confirmarReversaEdp = async () => {
  const idEdp = idEdpActivo.value
  const motivo = String(formReversaEdp.value.motivo || '').trim()
  const pin = pinDigitsReversaEdp.value.join('')
  if (!idEdp) return
  if (motivo.length < 10) {
    errorReversaEdp.value = 'Debe ingresar un motivo obligatorio (mínimo 10 caracteres).'
    return
  }
  if (!/^\d{4}$/.test(pin)) {
    errorReversaEdp.value = 'Debe ingresar los 4 dígitos de su PIN FES.'
    return
  }

  try {
    ejecutandoReversaEdp.value = true
    errorReversaEdp.value = ''
    const pass_fes = await sha256Hex(pin)
    const { data } = await apiAxios.post(`/operaciones/edp/${idEdp}/reversar`, {
      modo_reversa: edpPoseeFirma2.value ? formReversaEdp.value.modo_reversa : 'A_BORRADOR',
      motivo,
      pass_fes
    })

    if (data?.success) {
      modalReversaEdpAbierto.value = false
      pinDigitsReversaEdp.value = ['', '', '', '']
      pdfPreviewTimestampEdp.value = Date.now()
      alert(`✅ ${data.message}\nCódigo FES: ${data.data?.codigo_fes_reversa || 'OK'}`)
      emit('edp-actualizado')
    } else {
      errorReversaEdp.value = data?.message || 'No fue posible reversar el EDP.'
    }
  } catch (err) {
    console.error('Error al reversar EDP:', err)
    errorReversaEdp.value = err.response?.data?.message || err.message || 'Error al reversar el Estado de Pago.'
  } finally {
    ejecutandoReversaEdp.value = false
  }
}

const modalDesvinculoDteAbierto = ref(false)
const dteObjetivoDesvinculo = ref(null)
const motivoDesvinculoDte = ref('')
const pinDigitsDesvinculoDte = ref(['', '', '', ''])
const pinInputsDesvinculoDte = ref([])
const ejecutandoDesvinculoDte = ref(false)
const errorDesvinculoDte = ref('')

const abrirModalDesvincularDteFes = async (dte) => {
  const synced = syncActiveEnvSession()
  dteObjetivoDesvinculo.value = dte
  motivoDesvinculoDte.value = ''
  pinDigitsDesvinculoDte.value = ['', '', '', '']
  errorDesvinculoDte.value = !synced?.token
    ? 'Tu sesión ha expirado. Inicia sesión nuevamente para continuar.'
    : ''
  modalDesvinculoDteAbierto.value = true
  await nextTick()
  pinInputsDesvinculoDte.value[0]?.focus()
}

const onPinDesvinculoDteInput = (index, event) => {
  const val = String(event?.target?.value || '').replace(/\D/g, '').slice(-1)
  pinDigitsDesvinculoDte.value[index] = val
  if (event?.target) event.target.value = val
  errorDesvinculoDte.value = ''
  if (val && index < 3) {
    pinInputsDesvinculoDte.value[index + 1]?.focus()
  }
}

const onPinDesvinculoDtePaste = (event) => {
  const text = String(event?.clipboardData?.getData('text') || '').replace(/\D/g, '').slice(0, 4)
  if (!text) return
  for (let i = 0; i < 4; i++) {
    pinDigitsDesvinculoDte.value[i] = text[i] || ''
  }
  errorDesvinculoDte.value = ''
  const focusIdx = Math.min(text.length, 4) - 1
  if (focusIdx >= 0) {
    nextTick(() => pinInputsDesvinculoDte.value[focusIdx]?.focus())
  }
}

const onPinDesvinculoDteBackspace = (index) => {
  if (!pinDigitsDesvinculoDte.value[index] && index > 0) {
    pinInputsDesvinculoDte.value[index - 1]?.focus()
  }
}

const confirmarDesvinculoDteFes = async () => {
  const idEdp = idEdpActivo.value
  const dte = dteObjetivoDesvinculo.value
  const motivo = String(motivoDesvinculoDte.value || '').trim()
  const pin = pinDigitsDesvinculoDte.value.join('')
  if (!idEdp || !dte?.id_factura_dte) return
  if (motivo.length < 10) {
    errorDesvinculoDte.value = 'Debe indicar el motivo o N° de Nota de Crédito (mínimo 10 caracteres).'
    return
  }
  if (!/^\d{4}$/.test(pin)) {
    errorDesvinculoDte.value = 'Debe ingresar los 4 dígitos de su PIN FES.'
    return
  }

  try {
    ejecutandoDesvinculoDte.value = true
    eliminandoDteId.value = dte.id_factura_dte
    errorDesvinculoDte.value = ''
    const pass_fes = await sha256Hex(pin)
    const { data } = await apiAxios.delete(`/operaciones/edp/${idEdp}/dte/${dte.id_factura_dte}`, {
      data: {
        motivo,
        pass_fes
      }
    })

    if (data?.success) {
      modalDesvinculoDteAbierto.value = false
      pinDigitsDesvinculoDte.value = ['', '', '', '']
      alert(`✅ ${data.message || `Factura DTE #${dte.folio_dte} desvinculada correctamente.`}`)
      emit('edp-actualizado')
    } else {
      errorDesvinculoDte.value = data?.message || 'No fue posible desvincular la factura DTE.'
    }
  } catch (err) {
    console.error('Error al desvincular Factura DTE FES:', err)
    errorDesvinculoDte.value = err.response?.data?.message || err.message || 'Error al desvincular la Factura DTE.'
  } finally {
    ejecutandoDesvinculoDte.value = false
    eliminandoDteId.value = null
  }
}

const formatMoneda = (val) => {
  if (!val && val !== 0) return '$0'
  return '$' + Number(val).toLocaleString('es-CL')
}

const formatearFecha = (fStr) => {
  if (!fStr) return '---'
  try {
    const str = String(fStr).trim()
    const matchDateOnly = str.match(/^(\d{4})-(\d{2})-(\d{2})(?:T00:00:00(?:\.000)?Z?)?$/)
    if (matchDateOnly) {
      return `${matchDateOnly[3]}-${matchDateOnly[2]}-${matchDateOnly[1]}`
    }
    const d = new Date(str)
    if (isNaN(d.getTime())) return str
    return d.toLocaleDateString('es-CL', { day: '2-digit', month: '2-digit', year: 'numeric' })
  } catch {
    return fStr
  }
}

const formatearFechaHora = (fStr) => {
  if (!fStr) return '---'
  try {
    const d = new Date(fStr)
    if (isNaN(d.getTime())) return fStr
    return d.toLocaleString('es-CL', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
  } catch {
    return fStr
  }
}

const imprimirCaratula = () => {
  window.print()
}

const descargarDossierPdf = () => {
  if (!edpVisadoHito1.value) {
    alert('⏳ Pendiente Firma FES (Control de Gestión) — PDF Oficial disponible tras visación')
    return
  }
  const baseApi = (apiAxios.defaults.baseURL || '').replace(/\/$/, '')
  const rawToken = syncActiveEnvSession()?.token || ''
  if (!rawToken) {
    alert('Tu sesión ha expirado. Inicia sesión nuevamente para continuar.')
    return
  }
  const token = encodeURIComponent(rawToken)
  const excluirFlag = excluirAnexosDossier.value ? 'true' : 'false'
  let pdfUrl = null
  if (idEdpActivo.value) {
    pdfUrl = `${baseApi}/operaciones/edp/${idEdpActivo.value}/pdf?token=${token}&excluir_anexos=${excluirFlag}`
  } else {
    const idProyecto = props.edpData?.proyecto?.id_proyecto || props.edpData?.id_proyecto || (typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('id_proyecto') : null)
    if (!idProyecto) {
      alert('No se identificó el proyecto ni el Estado de Pago para descargar el EDP.')
      return
    }
    pdfUrl = `${baseApi}/operaciones/edp/proyecto/${idProyecto}/pdf?token=${token}&excluir_anexos=${excluirFlag}`
  }
  
  descargandoPdf.value = true
  window.open(pdfUrl, '_blank', 'noopener')
  setTimeout(() => {
    descargandoPdf.value = false
  }, 1500)
}
</script>

<style scoped>
@keyframes fadeIn {
  from { opacity: 0; transform: scale(0.98); }
  to { opacity: 1; transform: scale(1); }
}
.animate-fadeIn {
  animation: fadeIn 0.2s cubic-bezier(0.16, 1, 0.3, 1) forwards;
}
</style>
