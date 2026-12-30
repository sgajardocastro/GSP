<template>
  <Teleport to="body">
    <div v-if="visible" class="fixed inset-0 z-[100] flex items-center justify-center bg-black/85 backdrop-blur-md p-2 sm:p-4 animate-fadeIn">
    <div class="bg-[#0b1021] border border-amber-500/40 rounded-2xl w-full max-w-[1260px] max-h-[92vh] flex flex-col overflow-hidden shadow-2xl shadow-black">
      
      <!-- 1. CABECERA COMPACTA (UNA SOLA LÍNEA CONTEXTUAL) -->
      <div class="bg-[#050810] px-5 py-3 border-b border-white/10 flex justify-between items-center flex-shrink-0">
        <div class="flex items-center gap-3">
          <span class="text-2xl">📋</span>
          <div>
            <div class="flex items-center gap-2.5 flex-wrap">
              <h3 class="text-base font-black text-white uppercase tracking-wider font-mono flex items-center gap-2 flex-wrap">
                <span>Report Diario Digital — Día {{ reportLocal?.dia_correlativo || 1 }}</span>
                <span class="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40 text-xs font-mono font-bold">
                  {{ folioReportCanonico }}
                </span>
                <span
                  v-if="formAjustes.folio_fisico || reportLocal?.folio_fisico"
                  class="px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 text-xs font-mono font-bold"
                  title="Folio impreso en el reporte físico en papel"
                >
                  Físico: {{ formAjustes.folio_fisico || reportLocal?.folio_fisico }}
                </span>
                <span v-if="reportLocal?.id_reporte_avance" class="text-slate-400 font-normal text-xs">· #{{ reportLocal.id_reporte_avance }}</span>
              </h3>
              <span 
                v-if="reportLocal?.ajustes_analista?.evidencia_fisica_adjunta"
                class="text-[11px] font-mono font-bold uppercase px-2 py-0.5 rounded-md border bg-emerald-500/20 text-emerald-300 border-emerald-500/40"
              >
                📄 Respaldo Físico Normalizado
              </span>
              <span 
                v-else-if="esValidado" 
                class="text-[11px] font-mono font-bold uppercase px-2 py-0.5 rounded-md border bg-emerald-500/20 text-emerald-300 border-emerald-500/40"
              >
                ✅ Validado FES
              </span>
              <span 
                v-else-if="reportLocal?.estado_reporte === 'CERRADO_POR_DEFECTO'"
                class="text-[11px] font-mono font-bold uppercase px-2 py-0.5 rounded-md border bg-amber-500/20 text-amber-300 border-amber-500/50 animate-pulse"
              >
                ⚠️ CIERRE POR DEFECTO (REVISAR PMO)
              </span>
              <span 
                v-else-if="reportLocal?.estado_reporte === 'REGULARIZADO_MANUAL' || reportLocal?.ajustes_analista?.requiere_evidencia_fisica"
                class="text-[11px] font-mono font-bold uppercase px-2 py-0.5 rounded-md border bg-amber-500/20 text-amber-300 border-amber-500/40 animate-pulse"
              >
                ⚠️ Regularizado Manual (Falta Doc)
              </span>
              <span 
                v-else
                class="text-[11px] font-mono font-bold uppercase px-2 py-0.5 rounded-md border bg-blue-500/20 text-blue-300 border-blue-500/40"
              >
                ⏳ Pendiente Terreno
              </span>
              <span 
                v-if="reportLocal?.ajustes_analista?.modificado || hayModificaciones" 
                class="text-[11px] font-mono font-bold uppercase px-2 py-0.5 rounded-md border bg-amber-500/20 text-amber-300 border-amber-500/40"
              >
                ⚠️ Con Ajustes de Analista
              </span>
              <!-- Badge Liquidado en EDP (SPEC-139 / REQ-1190) -->
              <span 
                v-if="esLiquidadoEdp"
                class="text-[11px] font-mono font-bold uppercase px-2.5 py-0.5 rounded-md border bg-purple-500/20 text-purple-300 border-purple-500/40 flex items-center gap-1 shadow-sm"
                :title="`Reporte liquidado en ${reportLocal?.numero_edp || 'EDP #' + reportLocal?.id_edp}. Bloqueado contra modificaciones.`"
              >
                <span>🔒</span>
                <span>Liquidado en {{ reportLocal?.numero_edp || 'EDP #' + reportLocal?.id_edp }}</span>
              </span>
              <!-- Trazabilidad Despacho Mandante (SPEC-140 / REQ-1191) -->
              <span 
                v-if="despachoMandanteInfo?.email_ok"
                class="text-[11px] font-mono px-2 py-0.5 rounded-md border bg-emerald-500/20 text-emerald-300 border-emerald-500/40 flex items-center gap-1 shadow-sm"
                :title="`Copia oficial enviada por correo a: ${despachoMandanteInfo.email_dest}`"
              >
                <span>✉️</span>
                <span>Copia Mandante</span>
              </span>
              <span 
                v-if="despachoMandanteInfo?.wsp_ok"
                class="text-[11px] font-mono px-2 py-0.5 rounded-md border bg-emerald-500/20 text-emerald-300 border-emerald-500/40 flex items-center gap-1 shadow-sm"
                :title="`Notificación WhatsApp enviada a: ${despachoMandanteInfo.wsp_dest}`"
              >
                <span>📱</span>
                <span>WSP Mandante</span>
              </span>
            </div>
            <p class="text-xs text-slate-300 mt-0.5 flex items-center gap-1.5 flex-wrap">
              <span>OT: <strong class="text-amber-400 font-mono">{{ reportLocal?.codi_proyecto || 'GSP-OT' }}</strong> •</span>
              <span>Faena: <span class="text-slate-100 font-semibold">{{ reportLocal?.obra_nombre || 'Faena' }}</span> •</span>
              <span class="inline-flex items-center gap-1">
                Fecha:
                <input
                  v-if="modoAjuste && !esBloqueadoComercial"
                  type="date"
                  v-model="formAjustes.fecha_reporte"
                  class="bg-[#0a0f1e] border border-amber-500/60 rounded px-2 py-0.5 text-xs font-mono font-bold text-amber-300 focus:outline-none focus:border-amber-400 [color-scheme:dark]"
                  title="Editar fecha oficial del Report Diario (reordena días correlativos al guardar con PIN)"
                />
                <span v-else class="text-slate-100 font-semibold" :class="{ 'text-amber-300': esFechaModificada }">
                  {{ formatearFecha(formAjustes.fecha_reporte || reportLocal?.fecha_reporte) }}
                </span>
              </span>
              <span>•</span>
              <span class="inline-flex items-center gap-1">
                Folio Físico:
                <template v-if="!readonly && !props.soloRrhhForzado && (modoAjuste || editandoFolioFisico)">
                  <input
                    type="text"
                    maxlength="7"
                    v-model="formAjustes.folio_fisico"
                    @input="formAjustes.folio_fisico = String(formAjustes.folio_fisico || '').toUpperCase().slice(0, 7)"
                    placeholder="Máx 7"
                    class="w-24 bg-[#0a0f1e] border border-cyan-500/60 rounded px-2 py-0.5 text-xs font-mono font-bold text-cyan-300 uppercase focus:outline-none focus:border-cyan-400"
                    title="Folio del reporte físico en papel (máximo 7 caracteres)"
                  />
                  <button
                    v-if="editandoFolioFisico && !modoAjuste && reportLocal?.id_reporte_avance"
                    type="button"
                    @click="guardarFolioFisicoRapido"
                    :disabled="guardandoFolioFisico"
                    class="px-2 py-0.5 rounded bg-cyan-600 hover:bg-cyan-500 text-white text-[11px] font-mono font-bold cursor-pointer disabled:opacity-50"
                    title="Guardar Folio Físico directamente sin modificar horas ni EDP"
                  >
                    {{ guardandoFolioFisico ? '⏳' : '💾 Guardar' }}
                  </button>
                  <button
                    v-if="editandoFolioFisico && !modoAjuste"
                    type="button"
                    @click="cancelarEdicionFolioFisico"
                    class="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] font-mono cursor-pointer"
                  >
                    ✕
                  </button>
                </template>
                <template v-else>
                  <span
                    class="font-mono font-semibold"
                    :class="reportLocal?.folio_fisico ? 'text-cyan-300' : 'text-slate-400 italic'"
                  >
                    {{ reportLocal?.folio_fisico || 'Sin folio físico' }}
                  </span>
                  <button
                    v-if="!readonly && !props.soloRrhhForzado && reportLocal?.id_reporte_avance"
                    type="button"
                    @click="editandoFolioFisico = true"
                    class="px-1.5 py-0.5 rounded bg-cyan-500/15 hover:bg-cyan-500/30 text-cyan-300 border border-cyan-500/30 text-[10px] font-mono cursor-pointer"
                    title="Editar Folio Físico (7 caracteres)"
                  >
                    ✏️
                  </button>
                </template>
              </span>
            </p>
          </div>
        </div>

        <div class="flex items-center gap-2.5">
          <!-- BOTÓN VER DOCUMENTO OFICIAL / RESPALDO FÍSICO SI EXISTE -->
          <a 
            v-if="reportLocal?.id_doc_pdf"
            :href="urlPdfOficial"
            target="_blank"
            class="px-3 py-1.5 text-xs font-bold font-mono rounded-lg border border-red-500/40 bg-red-500/15 hover:bg-red-500/25 text-red-200 hover:text-white transition-all flex items-center gap-1.5 cursor-pointer shadow-sm shadow-red-950/40"
            :title="reportLocal?.ajustes_analista?.evidencia_fisica_adjunta ? 'Abrir Respaldo Físico Escaneado' : 'Abrir PDF Oficial con Firma Electrónica FES'"
          >
            <span>📄</span>
            <span>{{ reportLocal?.ajustes_analista?.evidencia_fisica_adjunta ? 'Doc Físico Adjunto' : 'PDF Firmado FES' }}</span>
            <span v-if="reportLocal?.codigo_validacion_fes" class="text-[9px] bg-red-950/80 text-red-300 px-1 py-0.5 rounded border border-red-500/40 hidden sm:inline-block">
              {{ reportLocal.codigo_validacion_fes }}
            </span>
          </a>

          <!-- REQ-1099 / REQ-2239: BOTÓN TRANSVERSAL ADJUNTAR DOCUMENTO ASOCIADO AL DÍA (SIEMPRE DISPONIBLE EN AUDITORÍA) -->
          <button
            @click="dispararSelectorDocumentoDia"
            type="button"
            class="px-3 py-1.5 text-xs font-bold font-mono rounded-lg border border-cyan-500/40 bg-cyan-500/15 hover:bg-cyan-500/30 text-cyan-200 hover:text-white transition-all flex items-center gap-1.5 cursor-pointer shadow-sm"
            title="Adjuntar cualquier documento o fotografía (report físico, incidencia en terreno, guía, etc.) asociada a este día"
          >
            <span>📎</span>
            <span>Adjuntar Documento</span>
            <span v-if="documentosDiaVisor.length > 0" class="px-1.5 py-0.2 rounded bg-cyan-500/30 text-white text-[10px]">
              {{ documentosDiaVisor.length }}
            </span>
          </button>

          <button 
            v-if="!readonly"
            @click="toggleModoEdicion" 
            type="button"
            class="px-3.5 py-1.5 text-xs font-bold font-mono rounded-lg border transition-all flex items-center gap-1.5 shadow-sm"
            :class="esBloqueadoComercial
              ? 'bg-slate-900/60 text-slate-500 border-white/5 cursor-not-allowed opacity-60'
              : (modoAjuste 
                ? 'bg-amber-500 text-slate-950 border-amber-400 font-black shadow-amber-500/20 cursor-pointer' 
                : 'bg-slate-800 text-slate-200 border-white/10 hover:border-amber-500/40 hover:text-white cursor-pointer')"
            :title="esBloqueadoComercial ? (props.soloRrhhForzado && !esLiquidadoEdp ? 'OT Archivada en Biblioteca REF: Solo permite ajustes RRHH con PIN FES' : 'Reporte liquidado en EDP (Bloqueado contra edición)') : (modoAjuste ? 'Finalizar modo edición' : 'Activar edición de lo reportado por operaciones')"
          >
            <span>{{ esBloqueadoComercial ? '🔒' : '✏️' }}</span>
            <span>{{ modoAjuste ? 'Cerrar Edición' : 'Editar Datos Terreno' }}</span>
          </button>
          <button 
            @click="cerrar" 
            class="text-slate-400 hover:text-white text-2xl p-1 font-bold cursor-pointer transition-colors leading-none"
            title="Cerrar visor"
          >
            ✕
          </button>
        </div>
      </div>

      <!-- 2. CUERPO AUTOCONTENIDO (2 COLUMNAS SIN SCROLL INNECESARIO) -->
      <div class="flex-1 overflow-y-auto p-4 grid grid-cols-1 lg:grid-cols-12 gap-4 text-slate-200">
        
        <!-- BANNER DE BLOQUEO POR EDP (SPEC-139 / REQ-1190 / INV-14 DOBLE CANDADO) -->
        <div v-if="esLiquidadoEdp" class="lg:col-span-12 bg-purple-950/40 border border-purple-500/40 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3 text-xs text-purple-200">
          <div class="flex items-center gap-2">
            <span class="text-lg">🔒</span>
            <span>
              <strong>Candado Comercial EDP Activo:</strong> Este reporte diario se encuentra liquidado en <strong class="text-white font-mono">{{ reportLocal?.numero_edp || 'EDP #' + reportLocal?.id_edp }}</strong>. Sus horas facturables, fecha y PDF al mandante están protegidos.
              <template v-if="soloModoRrhh">
                <strong class="text-cyan-300 ml-1">La Sección 3 (RRHH / Viáticos) y la asignación de Operador/Rigger permanecen abiertas</strong> para ajustes internos con PIN FES.
              </template>
            </span>
          </div>
          <span class="px-2 py-0.5 rounded bg-purple-500/20 text-purple-300 font-mono text-[10px] font-bold border border-purple-500/30 shrink-0">
            {{ esCostosItsCerrado ? (esAutorizadoRrhhFes ? 'Candado EDP Activo · RRHH Habilitado (FES)' : 'Candado EDP + ITS Cerrados') : 'Candado EDP Activo · RRHH Abierto' }}
          </span>
        </div>

        <!-- BANNER MODO EXCLUSIVO RRHH (OT ARCHIVADA EN BIBLIOTECA REF - REQ-1278) -->
        <div v-if="props.soloRrhhForzado && !esLiquidadoEdp" class="lg:col-span-12 bg-cyan-950/40 border border-cyan-500/40 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3 text-xs text-cyan-100">
          <div class="flex items-center gap-2">
            <span>🔒 Modo Exclusivo RRHH (OT Archivada en Biblioteca REF): Los datos comerciales, ITS, EDP y despacho al mandante están bloqueados. Solo permanece abierta la Sección 3 (Horas Dobles / Viáticos) y Operador/Rigger con PIN FES.</span>
          </div>
        </div>

        <!-- CONTROL PMO: VIAJES ABIERTOS DE LA OT (CIERRE ADMINISTRATIVO SIN DEPENDER DEL CELULAR) -->
        <div v-if="esAutorizadoCerrarViajePmo && viajesAbiertosOT.length > 0" class="lg:col-span-12 bg-cyan-950/35 border border-cyan-500/40 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3 text-xs text-cyan-100">
          <div class="flex items-center gap-2">
            <span class="text-lg">🛰️</span>
            <div>
              <strong class="text-cyan-300 uppercase font-mono">Viajes Abiertos en esta OT ({{ viajesAbiertosOT.length }})</strong>
              <span class="text-slate-300 block text-[11px]">Puedes cerrar administrativamente los traslados pendientes sin depender del celular del operador.</span>
            </div>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <div
              v-for="v in viajesAbiertosOT"
              :key="'viaje-ot-' + v.id_log_desplazamiento"
              class="flex items-center gap-2 bg-black/50 border border-white/15 rounded-lg px-2.5 py-1.5"
            >
              <div class="text-[11px] font-mono">
                <span class="font-bold text-amber-300">{{ v.tipo_trayecto || 'VIAJE' }}</span>
                <span class="text-slate-400"> • {{ v.patente || 'S/P' }}</span>
                <span class="text-cyan-300"> ({{ v.estado_trayecto || v.estado_viaje }})</span>
              </div>
              <button
                type="button"
                @click="cerrarViajePmoDesdeReport(v)"
                :disabled="cerrandoViajeId === v.id_log_desplazamiento"
                class="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] border border-emerald-400/50 transition-colors cursor-pointer disabled:opacity-50"
                title="Cerrar administrativamente este viaje pendiente desde Control de Gestión"
              >
                {{ cerrandoViajeId === v.id_log_desplazamiento ? '⏳ Cerrando...' : '✓ Cerrar Viaje (PMO)' }}
              </button>
            </div>
          </div>
        </div>
        
        <!-- ========================================== -->
        <!-- COLUMNA IZQUIERDA (7 COLS): OPERACIÓN Y TIEMPOS -->
        <!-- ========================================== -->
        <div class="lg:col-span-7 flex flex-col gap-3">
          
          <!-- RESUMEN CONTEXTUAL DE PERSONAL Y EQUIPO (1 LÍNEA COMPACTA) -->
          <div :class="(tieneRigger || puedeEditarTripulacionRrhh) ? 'grid grid-cols-2 sm:grid-cols-4 gap-2 bg-[#080d1a] border border-white/10 rounded-xl p-3' : 'grid grid-cols-1 sm:grid-cols-3 gap-2 bg-[#080d1a] border border-white/10 rounded-xl p-3'">
            <div>
              <span class="text-[10px] text-slate-400 font-bold uppercase block">🚚 Grúa Móvil / Patente</span>
              <div v-if="modoAjuste" class="mt-1">
                <select
                  v-model="formAjustes.id_equipo"
                  class="w-full bg-[#0a0f1e] border border-amber-500/50 rounded px-1.5 py-1 text-[11px] text-amber-300 font-bold focus:outline-none truncate"
                >
                  <option :value="null">-- Seleccionar Grúa --</option>
                  <option v-for="eq in flotaEquiposOpciones" :key="'eq-vis-'+eq.id_equipo" :value="Number(eq.id_equipo)">
                    {{ eq.patente }} - {{ eq.modelo || eq.tipo_equipo }}
                  </option>
                </select>
              </div>
              <template v-else>
                <span
                  v-if="reportLocal?.ajustes_analista?.valores_originales?.equipo_patente && reportLocal?.ajustes_analista?.valores_originales?.equipo_patente !== equipoMostrado.patente"
                  class="line-through text-rose-400 text-[10px] font-mono block truncate"
                  title="Equipo originalmente registrado"
                >
                  {{ reportLocal.ajustes_analista.valores_originales.equipo_patente }}
                </span>
                <strong class="text-amber-300 font-mono text-xs block mt-0.5 truncate" :class="{ 'text-emerald-400': esEquipoModificado || (reportLocal?.ajustes_analista?.valores_originales?.equipo_patente && reportLocal?.ajustes_analista?.valores_originales?.equipo_patente !== equipoMostrado.patente) }">{{ equipoMostrado.patente || 'N/A' }}</strong>
                <span class="text-[10px] text-slate-400 block truncate">{{ equipoMostrado.modelo }}</span>
              </template>
            </div>
            <div>
              <span class="text-[10px] text-slate-400 font-bold uppercase block">👷 Operador Asignado</span>
              <div v-if="puedeEditarTripulacionRrhh" class="mt-1">
                <select
                  v-model="formAjustes.id_user_operador"
                  class="w-full bg-[#0a0f1e] rounded px-1.5 py-1 text-[11px] font-bold focus:outline-none truncate border"
                  :class="soloModoRrhh ? 'border-cyan-500/50 text-cyan-300' : 'border-amber-500/50 text-amber-300'"
                >
                  <option :value="null">-- Seleccionar Operador --</option>
                  <option v-for="u in usuariosOperativos" :key="'op-vis-'+u.id_user" :value="Number(u.id_user)">
                    {{ u.nombre_completo }} {{ u.cargo ? `(${u.cargo})` : '' }}
                  </option>
                </select>
              </div>
              <template v-else>
                <span
                  v-if="reportLocal?.ajustes_analista?.valores_originales?.operador_nombre && reportLocal?.ajustes_analista?.valores_originales?.operador_nombre !== nombreOperadorMostrado"
                  class="line-through text-rose-400 text-[10px] block truncate"
                  title="Operador originalmente registrado"
                >
                  {{ reportLocal.ajustes_analista.valores_originales.operador_nombre }}
                </span>
                <strong class="text-white text-xs block mt-0.5 truncate" :class="{ 'text-emerald-400': esOperadorModificado || (reportLocal?.ajustes_analista?.valores_originales?.operador_nombre && reportLocal?.ajustes_analista?.valores_originales?.operador_nombre !== nombreOperadorMostrado) }">{{ nombreOperadorMostrado }}</strong>
                <span class="text-[10px] text-slate-400">GSP Operaciones</span>
              </template>
            </div>
            <div v-if="tieneRigger || puedeEditarTripulacionRrhh">
              <span class="text-[10px] text-slate-400 font-bold uppercase block">🦺 Rigger / Asistente</span>
              <div v-if="puedeEditarTripulacionRrhh" class="mt-1">
                <select
                  v-model="formAjustes.id_user_rigger"
                  class="w-full bg-[#0a0f1e] border border-cyan-500/50 rounded px-1.5 py-1 text-[11px] text-cyan-300 font-bold focus:outline-none truncate"
                >
                  <option :value="null">-- Sin Rigger / N/A --</option>
                  <option v-for="u in usuariosOperativos" :key="'rig-vis-'+u.id_user" :value="Number(u.id_user)">
                    {{ u.nombre_completo }} {{ u.cargo ? `(${u.cargo})` : '' }}
                  </option>
                </select>
              </div>
              <template v-else>
                <span
                  v-if="reportLocal?.ajustes_analista?.valores_originales?.rigger_nombre && reportLocal?.ajustes_analista?.valores_originales?.rigger_nombre !== nombreRiggerMostrado"
                  class="line-through text-rose-400 text-[10px] block truncate"
                  title="Rigger originalmente registrado"
                >
                  {{ reportLocal.ajustes_analista.valores_originales.rigger_nombre }}
                </span>
                <strong class="text-white text-xs block mt-0.5 truncate" :class="{ 'text-emerald-400': esRiggerModificado || (reportLocal?.ajustes_analista?.valores_originales?.rigger_nombre && reportLocal?.ajustes_analista?.valores_originales?.rigger_nombre !== nombreRiggerMostrado) }">{{ nombreRiggerMostrado }}</strong>
                <span class="text-[10px] text-slate-400">En Terreno</span>
              </template>
            </div>
            <div>
              <span class="text-[10px] text-slate-400 font-bold uppercase block">📋 Base Mínima OT</span>
              <strong class="text-emerald-400 font-mono text-xs block mt-0.5">{{ baseMinimaTexto }}</strong>
              <span class="text-[10px] text-slate-400 block">{{ subtextoBaseMinima }}</span>
            </div>
          </div>

          <!-- BANNER DE EDICIÓN ACTIVA -->
          <div v-if="modoAjuste" class="bg-amber-500/10 border border-amber-500/30 rounded-xl p-2.5 text-xs flex items-center justify-between gap-2 text-amber-200 animate-fadeIn">
            <div class="flex items-center gap-2">
              <span class="text-base flex-shrink-0">✏️</span>
              <span class="text-[11px] leading-tight">
                <strong>Modo Edición Activado:</strong> Modifica lo que reportó operaciones (Operador, Rigger, Horario Faena, Colación, Horómetros y Odómetros). Las Horas Efectivas, Horas a Facturar y Sobretiempo se re-calcularán automáticamente con estricta cuadratura.
              </span>
            </div>
            <button 
              v-if="hayModificaciones" 
              @click="restablecerAjustes" 
              type="button" 
              class="text-[11px] font-bold text-amber-400 hover:text-white underline cursor-pointer flex-shrink-0"
            >
              Revertir
            </button>
          </div>

          <!-- SECCIÓN 1: DATOS REPORTADOS POR OPERACIONES (EDITABLES EN MODO EDICIÓN) -->
          <div>
            <div class="flex items-center justify-between mb-1.5">
              <span class="text-[11px] font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                <span>📝</span>
                <span>Datos Reportados por Operaciones en Faena</span>
              </span>
              <span v-if="modoAjuste" class="text-[10px] text-amber-400 font-bold uppercase bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/30">
                ✏️ Editando campos primarios
              </span>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              <!-- 1. Horario Faena & Colación -->
              <div class="bg-[#050810] border border-white/10 rounded-xl p-3 flex flex-col justify-between">
                <div>
                  <div class="flex items-center justify-between gap-1">
                    <span class="text-[10px] text-slate-400 font-bold uppercase block">⏱️ Horario Faena</span>
                    <span
                      v-if="esCruceMedianoche"
                      class="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-300 border border-indigo-400/40"
                      title="Turno nocturno con cruce de medianoche (+1 día calendario al término)"
                    >
                      🌙 +1 día
                    </span>
                  </div>
                  
                  <div v-if="modoAjuste" class="pt-1.5 flex items-center gap-1 flex-wrap">
                    <input 
                      type="time" 
                      v-model="formAjustes.hora_inicio"
                      class="bg-[#0a0f1e] border border-amber-500/50 rounded px-1.5 py-0.5 text-xs font-mono text-amber-300 focus:outline-none"
                      title="Hora de Inicio"
                    />
                    <span class="text-slate-500 text-xs">➔</span>
                    <input 
                      type="time" 
                      v-model="formAjustes.hora_termino"
                      class="bg-[#0a0f1e] border border-amber-500/50 rounded px-1.5 py-0.5 text-xs font-mono text-amber-300 focus:outline-none"
                      title="Hora de Término (dejar vacío si sigue en ejecución)"
                    />
                    <button
                      v-if="formAjustes.hora_termino"
                      type="button"
                      @click="formAjustes.hora_termino = ''"
                      class="px-1.5 py-0.5 rounded bg-rose-500/20 hover:bg-rose-500 text-rose-300 hover:text-white border border-rose-500/40 text-[10px] font-mono cursor-pointer"
                      title="Dejar término vacío (--:--) porque el servicio sigue en ejecución"
                    >
                      🗑️ --:--
                    </button>
                  </div>
                  <div v-else class="text-xs font-mono font-bold text-white mt-1">
                    <span v-if="reportLocal?.ajustes_analista?.modificado" class="line-through text-rose-400 mr-1 text-[11px]" title="Horario Original Reportado en Terreno">
                      {{ reportLocal.ajustes_analista.valores_originales?.hora_inicio }} ➔ {{ reportLocal.ajustes_analista.valores_originales?.hora_termino || '--:--' }}
                    </span>
                    <span :class="reportLocal?.ajustes_analista?.modificado ? 'text-emerald-400' : 'text-white'">
                      {{ formAjustes.hora_inicio }} ➔ {{ formAjustes.hora_termino || '--:-- (En ejecución)' }}
                    </span>
                    <span v-if="reportLocal?.ajustes_analista?.modificado" class="text-[9px] bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 px-1.5 py-0.5 rounded ml-1.5 uppercase font-sans font-bold inline-block">
                      Ajustado
                    </span>
                  </div>
                </div>

                <div class="pt-2 border-t border-white/5 mt-2 space-y-1">
                  <div class="flex items-center justify-between">
                    <span class="text-[10px] text-slate-400 font-medium">Colación:</span>
                    <div v-if="modoAjuste" class="flex items-center gap-1">
                      <input 
                        type="number" 
                        step="0.5" 
                        min="0" 
                        max="4" 
                        v-model.number="formAjustes.horas_colacion"
                        class="w-14 bg-[#0a0f1e] border border-amber-500/50 rounded px-1.5 py-0.5 text-xs font-mono text-amber-300 text-center focus:outline-none"
                      />
                      <span class="text-[10px] text-slate-400">hrs</span>
                    </div>
                    <div v-else class="text-xs font-mono">
                      <span v-if="esColacionModificada" class="line-through text-rose-400 mr-1 text-[11px]">{{ reportLocal?.horas_colacion !== undefined ? reportLocal.horas_colacion : 1.0 }}h</span>
                      <span :class="esColacionModificada ? 'text-emerald-400 font-bold' : 'text-slate-300'">
                        {{ formAjustes.horas_colacion === 0 ? 'Sin colación (0h)' : `${formAjustes.horas_colacion}h` }}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <!-- 2. Horómetro de Chasis -->
              <div 
                class="bg-[#050810] border rounded-xl p-3 flex flex-col justify-between" 
                :class="esDeltaHorometroAnomalo ? 'border-yellow-500/60 bg-yellow-950/20' : 'border-white/10'"
              >
                <div>
                  <div class="flex items-center justify-between">
                    <span class="text-[10px] text-slate-400 font-bold uppercase block">⚙️ Horómetro de Chasis</span>
                    <span v-if="esDeltaHorometroAnomalo" class="text-[8px] bg-yellow-500/20 text-yellow-300 font-mono font-bold px-1 rounded border border-yellow-500/40">
                      ⚠️ Anómalo
                    </span>
                  </div>
                  
                  <div v-if="modoAjuste" class="space-y-1 pt-1.5">
                    <div class="flex items-center gap-1 text-[10px] font-mono">
                      <input 
                        type="number" 
                        step="0.1" 
                        v-model.number="formAjustes.horometro_inicio"
                        class="w-16 bg-[#0a0f1e] border border-amber-500/50 rounded px-1.5 py-0.5 text-amber-300 text-center focus:outline-none"
                        title="Horómetro de chasis inicio"
                      />
                      <span class="text-slate-500">➔</span>
                      <input 
                        type="number" 
                        step="0.1" 
                        v-model.number="formAjustes.horometro_termino"
                        class="w-16 bg-[#0a0f1e] border border-amber-500/50 rounded px-1.5 py-0.5 text-amber-300 text-center focus:outline-none"
                        title="Horómetro de chasis término"
                      />
                    </div>
                  </div>
                  <div v-else class="text-xs font-mono font-bold text-amber-400 mt-1 truncate">
                    <div v-if="esHorometroModificado" class="text-[10px] line-through text-rose-400 font-mono">
                      {{ reportLocal?.horometro_inicio || 0 }} ➔ {{ reportLocal?.horometro_termino || 0 }}
                    </div>
                    <div>{{ formAjustes.horometro_inicio }} ➔ {{ formAjustes.horometro_termino }}</div>
                  </div>
                </div>

                <div class="pt-2 border-t border-white/5 mt-2 flex items-center justify-between">
                  <span class="text-[10px] text-slate-400">Δ Horas Chasis:</span>
                  <strong class="text-xs font-mono" :class="esDeltaHorometroAnomalo ? 'text-yellow-400' : 'text-slate-300'">
                    {{ deltaHorometroCalculado }} hrs
                  </strong>
                </div>
              </div>

              <!-- 3. Odómetro de Chasis (KM) -->
              <div class="bg-[#050810] border border-white/10 rounded-xl p-3 flex flex-col justify-between">
                <div>
                  <span class="text-[10px] text-slate-400 font-bold uppercase block">🛣️ Odómetro de Chasis</span>
                  
                  <div v-if="modoAjuste" class="space-y-1 pt-1.5">
                    <div class="flex items-center gap-1 text-[10px] font-mono">
                      <input 
                        type="number" 
                        step="1" 
                        v-model.number="formAjustes.odometro_inicio"
                        class="w-16 bg-[#0a0f1e] border border-amber-500/50 rounded px-1.5 py-0.5 text-amber-300 text-center focus:outline-none"
                        title="Odómetro de chasis inicial (km)"
                      />
                      <span class="text-slate-500">➔</span>
                      <input 
                        type="number" 
                        step="1" 
                        v-model.number="formAjustes.odometro_termino"
                        class="w-16 bg-[#0a0f1e] border border-amber-500/50 rounded px-1.5 py-0.5 text-amber-300 text-center focus:outline-none"
                        title="Odómetro de chasis final (km)"
                      />
                    </div>
                  </div>
                  <div v-else class="text-xs font-mono font-bold text-slate-200 mt-1 truncate">
                    <div v-if="esOdometroModificado" class="text-[10px] line-through text-rose-400 font-mono">
                      {{ reportLocal?.odometro_inicio || 0 }} ➔ {{ reportLocal?.odometro_termino || 0 }}
                    </div>
                    <div>{{ formAjustes.odometro_inicio || 0 }} ➔ {{ formAjustes.odometro_termino || 0 }} km</div>
                  </div>
                </div>

                <div class="pt-2 border-t border-white/5 mt-2 flex items-center justify-between">
                  <span class="text-[10px] text-slate-400">Δ Distancia:</span>
                  <strong class="text-xs font-mono text-slate-300">
                    {{ deltaOdometroCalculado }} km
                  </strong>
                </div>
              </div>

              <!-- 3.B Horómetro de Superestructura (Grúa) -->
              <div class="bg-[#050810] border border-cyan-500/20 rounded-xl p-3 flex flex-col justify-between">
                <div>
                  <span class="text-[10px] text-cyan-300 font-bold uppercase block">🔧 Horómetro Superestructura</span>

                  <div v-if="modoAjuste" class="space-y-1 pt-1.5">
                    <div class="flex items-center gap-1 text-[10px] font-mono">
                      <input 
                        type="number" 
                        step="0.1" 
                        v-model.number="formAjustes.horometro_superestructura_ini"
                        placeholder="Ini"
                        class="w-16 bg-[#0a0f1e] border border-cyan-500/50 rounded px-1.5 py-0.5 text-cyan-300 text-center focus:outline-none"
                        title="Horómetro de superestructura inicio"
                      />
                      <span class="text-slate-500">➔</span>
                      <input 
                        type="number" 
                        step="0.1" 
                        v-model.number="formAjustes.horometro_superestructura_fin"
                        placeholder="Fin"
                        class="w-16 bg-[#0a0f1e] border border-cyan-500/50 rounded px-1.5 py-0.5 text-cyan-300 text-center focus:outline-none"
                        title="Horómetro de superestructura término"
                      />
                    </div>
                  </div>
                  <div v-else class="text-xs font-mono font-bold text-cyan-300 mt-1 truncate">
                    <div v-if="esHorometroSuperestructuraModificado" class="text-[10px] line-through text-rose-400 font-mono">
                      {{ reportLocal?.horometro_superestructura_ini ?? '---' }} ➔ {{ reportLocal?.horometro_superestructura_fin ?? '---' }}
                    </div>
                    <div>{{ formAjustes.horometro_superestructura_ini ?? '---' }} ➔ {{ formAjustes.horometro_superestructura_fin ?? '---' }}</div>
                  </div>
                </div>

                <div class="pt-2 border-t border-white/5 mt-2 flex items-center justify-between">
                  <span class="text-[10px] text-slate-400">Δ Superest.:</span>
                  <strong class="text-xs font-mono text-cyan-300">
                    {{ deltaHorometroSuperestructuraCalculado }} hrs
                  </strong>
                </div>
              </div>

              <!-- 4. Standby / Detención Operacional (Spec 84) -->
              <div 
                class="bg-[#050810] border rounded-xl p-3 flex flex-col justify-between"
                :class="(formAjustes.horas_standby_cliente > 0 || formAjustes.horas_standby_gsp > 0) ? 'border-amber-500/40 bg-amber-950/10' : 'border-white/10'"
              >
                <div>
                  <div class="flex items-center justify-between">
                    <span class="text-[10px] text-slate-400 font-bold uppercase block">⏳ Standby / Detención</span>
                    <span 
                      v-if="formAjustes.horas_standby_cliente > 0 || formAjustes.horas_standby_gsp > 0"
                      class="text-[8px] bg-amber-500/20 text-amber-300 font-mono font-bold px-1 rounded border border-amber-500/40"
                    >
                      Activo
                    </span>
                  </div>

                  <div v-if="modoAjuste" class="space-y-1.5 pt-1.5">
                    <div class="flex items-center justify-between gap-1 text-[10px] font-mono">
                      <span class="text-amber-400">Cli:</span>
                      <input 
                        type="number" 
                        step="0.5" 
                        min="0"
                        v-model.number="formAjustes.horas_standby_cliente"
                        class="w-14 bg-[#0a0f1e] border border-amber-500/50 rounded px-1.5 py-0.5 text-amber-300 text-center focus:outline-none"
                        title="Standby imputable a Cliente (horas)"
                      />
                      <span class="text-blue-400 ml-1">GSP:</span>
                      <input 
                        type="number" 
                        step="0.5" 
                        min="0"
                        v-model.number="formAjustes.horas_standby_gsp"
                        class="w-14 bg-[#0a0f1e] border border-amber-500/50 rounded px-1.5 py-0.5 text-amber-300 text-center focus:outline-none"
                        title="Standby imputable a GSP (horas)"
                      />
                    </div>
                    <input 
                      type="text" 
                      v-model="formAjustes.motivo_standby"
                      placeholder="Motivo detención..."
                      class="w-full bg-[#0a0f1e] border border-amber-500/50 rounded px-1.5 py-0.5 text-[10px] text-slate-200 focus:outline-none"
                    />
                  </div>
                  <div v-else class="text-xs font-mono font-bold mt-1">
                    <div class="flex items-center justify-between">
                      <span class="text-amber-300">Cli: {{ Number(formAjustes.horas_standby_cliente || 0).toFixed(1) }}h</span>
                      <span class="text-slate-400">·</span>
                      <span class="text-blue-300">GSP: {{ Number(formAjustes.horas_standby_gsp || 0).toFixed(1) }}h</span>
                    </div>
                    <div v-if="formAjustes.motivo_standby" class="text-[10px] font-sans font-normal text-slate-400 italic mt-1 line-clamp-2" :title="formAjustes.motivo_standby">
                      "{{ formAjustes.motivo_standby }}"
                    </div>
                  </div>
                </div>

                <div class="pt-2 border-t border-white/5 mt-2 flex items-center justify-between text-[10px] text-slate-400">
                  <span>Total Parada:</span>
                  <strong class="font-mono text-amber-300">
                    {{ (Number(formAjustes.horas_standby_cliente || 0) + Number(formAjustes.horas_standby_gsp || 0)).toFixed(1) }} hrs
                  </strong>
                </div>
              </div>
            </div>
          </div>

          <!-- SECCIÓN 2: MÉTRICAS DERIVADAS Y CONTRACTUALES (AUTO-CALCULADAS AUTOMÁTICAMENTE) -->
          <div>
            <div class="flex items-center justify-between mb-1.5">
              <span class="text-[11px] font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                <span>⚡</span>
                <span>Cálculo Automático de Horas y Facturación</span>
              </span>
              <span class="text-[10px] text-slate-400 font-mono">
                {{ formLiquidacionDia.regimen === 'URBANO'
                  ? `Política Urbana: Cobro Salida Base (${formLiquidacionDia.hora_salida_bodega || formAjustes.hora_inicio}) → Término (${formAjustes.hora_termino})`
                  : `Política Rural: Cobro Inicio Obra (${formAjustes.hora_inicio}) → Término (${formAjustes.hora_termino})` }}
              </span>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <!-- 4. Horas Efectivas / Operación Real -->
              <div class="bg-[#050810] border border-white/10 rounded-xl p-3 flex flex-col justify-between">
                <div>
                  <span class="text-[10px] text-slate-400 font-bold uppercase block">⏱️ Operación Real</span>
                  <div class="mt-1">
                    <div v-if="esHorasOperadasModificadas" class="text-[10px] line-through text-rose-400 font-mono">
                      Terreno: {{ reportLocal?.horas_operadas || 0 }}h
                    </div>
                    <div class="text-2xl font-black font-mono" :class="esHorasOperadasModificadas ? 'text-emerald-400' : 'text-white'">
                      {{ formatHorasHHMM(horasOperacionReal) }} <span class="text-[10px] text-slate-400 font-normal">HRS</span>
                    </div>
                  </div>
                </div>
                <div class="pt-2 border-t border-white/5 mt-2">
                  <span class="text-[10px] text-slate-400 block font-mono">
                    {{ formatHorasHHMM(horasComputablesCliente) }}h netas (incl. {{ formatHorasHHMM(formAjustes.horas_standby_cliente) }}h SB Cli)
                  </span>
                </div>
              </div>

              <!-- 5. Horas a Facturar (Calculadas con Piso Mínimo) / Modalidad de Cobro No Horaria -->
              <div 
                class="bg-[#050810] border rounded-xl p-3 flex flex-col justify-between" 
                :class="esValorFijo ? 'border-emerald-500/30 bg-emerald-950/10' : (esHorasFacturablesModificadas ? 'border-amber-400 bg-amber-950/20' : 'border-amber-500/30 bg-amber-950/10')"
              >
                <div>
                  <div class="flex items-center justify-between gap-1 flex-wrap">
                    <span class="text-[10px] font-bold uppercase block" :class="esValorFijo ? 'text-emerald-400' : 'text-amber-400'">
                      {{ esValorFijo ? '📋 Modalidad de Cobro' : '💰 A Facturar' }}
                    </span>
                    <span v-if="esValorFijo" class="text-[9px] bg-emerald-500/20 text-emerald-300 font-mono font-bold px-1.5 py-0.5 rounded border border-emerald-500/30">
                      {{ badgeModalidadNoHoraria }}
                    </span>
                    <span v-else-if="esHoraEfectiva" class="text-[9px] bg-cyan-500/20 text-cyan-300 font-mono font-bold px-1.5 py-0.5 rounded border border-cyan-500/30">
                      Hora Efectiva
                    </span>
                    <span v-else-if="esModalidadMensualHoras" class="text-[9px] bg-indigo-500/20 text-indigo-300 font-mono font-bold px-1.5 py-0.5 rounded border border-indigo-500/30">
                      Bolsa Mensual
                    </span>
                    <span v-if="!esValorFijo && esHorasFacturablesModificadas" class="text-[8px] bg-emerald-500/20 text-emerald-300 font-mono font-bold px-1 rounded border border-emerald-500/30">
                      Ajustado
                    </span>
                  </div>

                  <div class="mt-1">
                    <div v-if="!esValorFijo && esHorasFacturablesModificadas" class="text-[10px] line-through text-rose-400 font-mono">
                      Terreno: {{ formatHorasHHMM(reportLocal?.ajustes_analista?.valores_originales?.horas_facturables ?? reportLocal?.horas_operadas ?? reportLocal?.horas_facturables ?? 0) }}h
                    </div>
                    <div v-if="esValorFijo" class="text-lg font-black font-mono text-emerald-400 leading-tight">
                      {{ badgeModalidadNoHoraria }}
                    </div>
                    <div v-else-if="modoAjuste" class="flex items-center gap-2 mt-1">
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        v-model.number="formAjustes.horas_facturables"
                        :placeholder="horasFacturablesCalculadas.toFixed(1)"
                        class="w-24 bg-amber-950/40 border border-amber-500/50 rounded px-2 py-1 text-xl font-black font-mono text-amber-300 focus:outline-none focus:border-amber-400 focus:ring-1 focus:ring-amber-400"
                        title="Horas a facturar ajustables para redondeo contable (0 permitido)"
                      />
                      <span class="text-xs text-amber-300 font-mono">HRS</span>
                      <button
                        v-if="formAjustes.horas_facturables !== null && formAjustes.horas_facturables !== undefined"
                        type="button"
                        @click="formAjustes.horas_facturables = null"
                        class="text-[10px] text-amber-400/70 hover:text-amber-300 underline"
                        title="Restablecer a cálculo automático"
                      >
                        Auto
                      </button>
                    </div>
                    <div v-else class="text-2xl font-black font-mono text-amber-400">
                      {{ formatHorasHHMM(horasFacturablesCalculadas) }} <span class="text-[10px] text-amber-300 font-normal">HRS</span>
                    </div>
                  </div>
                </div>

                <div class="pt-2 border-t border-white/5 mt-2">
                  <span v-if="esValorFijo" class="text-[10px] text-emerald-400/80 block font-mono truncate">
                    {{ subtextoBaseMinima }} · Operadas {{ formatHorasHHMM(horasOperacionReal) }}h (Faena)
                  </span>
                  <span v-else class="text-[10px] text-amber-500/80 block font-mono truncate">
                    {{ baseMinima > 0 ? `Base ${formatHorasHHMM(baseMinima)}h` : (esHoraEfectiva ? 'Hora Efectiva (Sin piso)' : 'Sin mín. diario (Mensual)') }} · Imputables {{ formatHorasHHMM(horasComputablesCliente) }}h
                  </span>
                </div>
              </div>

              <!-- 6. Sobretiempo -->
              <div class="bg-[#050810] border border-white/10 rounded-xl p-3 flex flex-col justify-between">
                <div>
                  <span class="text-[10px] text-slate-400 font-bold uppercase block">⚡ Sobretiempo</span>
                  <div class="text-2xl font-black font-mono mt-1" :class="sobretiempoCalculado > 0 ? 'text-yellow-400' : 'text-slate-500'">
                    +{{ formatHorasHHMM(sobretiempoCalculado) }} <span class="text-[10px] font-normal">HRS</span>
                  </div>
                </div>
                <div class="pt-2 border-t border-white/5 mt-2">
                  <span class="text-[10px] text-slate-400 block font-mono truncate">
                    {{ esValorFijo ? `${badgeModalidadNoHoraria} (Sin sobretiempo)` : (baseMinima > 0 ? `Base ${baseMinima}h` : (esHoraEfectiva ? 'Hora Efectiva (Sin piso)' : 'Sin mín. diario (Mensual)')) }}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <!-- SECCIÓN 3 (SPEC-106): LIQUIDACIÓN DIARIA DE PERSONAL Y VIÁTICOS (RRHH / CONTROL DE GESTIÓN) -->
          <div class="bg-[#080d1a] border border-cyan-500/30 rounded-xl p-3.5 space-y-3 shadow-sm">
            <div class="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2">
              <div class="flex items-center gap-2">
                <span class="text-xs font-bold text-cyan-300 uppercase tracking-wider flex items-center gap-1.5">
                  👷 3. Liquidación Diaria de Personal y Viáticos (RRHH / Remuneraciones)
                </span>
                <span
                  class="text-[10px] font-mono font-bold px-2 py-0.5 rounded border"
                  :class="formLiquidacionDia.regimen === 'URBANO'
                    ? 'bg-blue-500/15 text-blue-300 border-blue-500/40'
                    : 'bg-purple-500/15 text-purple-300 border-purple-500/40'"
                >
                  {{ formLiquidacionDia.regimen === 'URBANO' ? `POLÍTICA URBANA (${formLiquidacionDia.distancia_km || 12} km)` : `POLÍTICA RURAL (${formLiquidacionDia.distancia_km || 45} km)` }}
                </span>
              </div>

              <div class="flex items-center gap-2 flex-wrap">
                <span class="text-[10px] font-mono text-slate-300 bg-white/5 px-2 py-0.5 rounded border border-white/10">
                  Tarifa Comprometida Comercialmente ({{ formLiquidacionDia.categoria_label || 'Tabulador' }}) · Sugerido ${{ formatMiles(formLiquidacionDia.tarifa_sugerida) }}/hr
                </span>
                <span
                  v-if="esCostosItsCerrado && !esAutorizadoRrhhFes"
                  class="text-[10px] font-mono font-bold px-2 py-0.5 rounded border bg-purple-500/20 text-purple-300 border-purple-500/40"
                >
                  🔒 Costos cerrados en ITS Contabilidad
                </span>
                <span
                  v-else-if="esCostosItsCerrado && esAutorizadoRrhhFes"
                  class="text-[10px] font-mono font-bold px-2 py-0.5 rounded border bg-cyan-500/15 text-cyan-300 border-cyan-500/40"
                >
                  🔓 ITS Contabilidad Sellado · RRHH Editable (FES)
                </span>
                <span
                  v-else-if="esLiquidadoEdp && !esCostosItsCerrado"
                  class="text-[10px] font-mono font-bold px-2 py-0.5 rounded border bg-cyan-500/15 text-cyan-300 border-cyan-500/40"
                >
                  🔓 Abierto para cierre ITS / RRHH
                </span>
                <span
                  class="text-[10px] font-mono font-bold px-2 py-0.5 rounded border"
                  :class="esValidado
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                    : 'bg-amber-500/15 text-amber-300 border-amber-500/40'"
                >
                  {{ esValidado ? '✓ Validado RRHH' : '⏳ Por Verificar Analista' }}
                </span>
              </div>
            </div>

            <!-- FILA 1: OPERADOR PRINCIPAL -->
            <div class="bg-[#050810] border border-white/10 rounded-xl p-3 space-y-2">
              <div class="flex items-center justify-between">
                <div class="flex items-center gap-2">
                  <span class="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 font-mono">
                    OPERADOR
                  </span>
                  <strong class="text-xs text-white font-semibold">{{ nombreOperadorMostrado }}</strong>
                </div>
                <span class="text-[10px] text-slate-400 font-mono">
                  {{ formLiquidacionDia.regimen === 'URBANO'
                    ? `Política Urbana: Sin pago traslado · Solo horas reportadas (${formAjustes.hora_inicio} → ${formAjustes.hora_termino} -${formAjustes.horas_colacion}h col)`
                    : `Política Rural: En Obra (${formLiquidacionDia.hora_llegada_obra || formAjustes.hora_inicio} → ${formAjustes.hora_termino} -${formAjustes.horas_colacion}h col) + Dif. Positiva Traslado` }}
                </span>
              </div>

              <div class="grid grid-cols-2 sm:grid-cols-7 gap-2 items-end">
                <!-- Hrs Faena a Pagar -->
                <div>
                  <label class="text-[9.5px] text-slate-400 uppercase font-bold block mb-1">Hrs Faena Pagar</label>
                  <input
                    v-if="puedeEditarRrhh"
                    v-model.number="formLiquidacionDia.horas_faena_pagar"
                    @input="onCambioHorasLiq"
                    type="number"
                    step="0.5"
                    min="0"
                    class="w-full bg-slate-900 border border-cyan-500/40 rounded-lg px-2 py-1 text-xs font-mono font-bold text-white focus:border-cyan-400 focus:outline-none"
                  />
                  <div v-else class="text-sm font-mono font-bold text-white bg-black/40 px-2 py-1 rounded border border-white/5">
                    {{ formLiquidacionDia.horas_faena_pagar }}h
                  </div>
                </div>

                <!-- Hrs Flete a Pagar -->
                <div>
                  <label class="text-[9.5px] text-slate-400 uppercase font-bold block mb-1">Hrs Flete Pagar</label>
                  <input
                    v-if="puedeEditarRrhh"
                    v-model.number="formLiquidacionDia.horas_flete_pagar"
                    @input="onCambioHorasLiq"
                    type="number"
                    step="0.5"
                    min="0"
                    class="w-full bg-slate-900 border border-cyan-500/40 rounded-lg px-2 py-1 text-xs font-mono font-bold text-white focus:border-cyan-400 focus:outline-none"
                  />
                  <div v-else class="text-sm font-mono font-bold text-white bg-black/40 px-2 py-1 rounded border border-white/5">
                    {{ formLiquidacionDia.horas_flete_pagar }}h
                  </div>
                </div>

                <!-- Hrs Dobles (Solo Operador - RRHH) -->
                <div>
                  <label class="text-[9.5px] text-purple-300 uppercase font-bold block mb-1" title="Horas dobles adicionales (ej. domingo/festivo). Solo Operador, va a columna O de Planilla RRHH sin modificar ITS.">Hrs Dobles</label>
                  <input
                    v-if="puedeEditarRrhh"
                    v-model.number="formLiquidacionDia.horas_dobles_operador"
                    @input="formLiquidacionDia.horas_manual = true"
                    type="number"
                    step="0.5"
                    min="0"
                    class="w-full bg-slate-900 border border-purple-500/50 rounded-lg px-2 py-1 text-xs font-mono font-bold text-purple-200 focus:border-purple-400 focus:outline-none"
                  />
                  <div v-else class="text-sm font-mono font-bold text-purple-200 bg-black/40 px-2 py-1 rounded border border-white/5">
                    {{ formLiquidacionDia.horas_dobles_operador || 0 }}h
                  </div>
                </div>

                <!-- Total Hrs Pagar -->
                <div>
                  <label class="text-[9.5px] text-cyan-300 uppercase font-bold block mb-1">Total Hrs Pagar</label>
                  <div class="text-sm font-mono font-black text-cyan-300 bg-cyan-950/30 px-2.5 py-1 rounded-lg border border-cyan-500/30 text-center">
                    {{ formatHorasHHMM(horasTotalesLiqOperador) }} hrs
                    <span v-if="Number(formLiquidacionDia.horas_dobles_operador || 0) > 0" class="block text-[9px] text-purple-300 font-normal">
                      + {{ formLiquidacionDia.horas_dobles_operador }}h dobles
                    </span>
                  </div>
                </div>

                <!-- Tarifa $/hr -->
                <div>
                  <label class="text-[9.5px] text-slate-400 uppercase font-bold block mb-1">Valor Hora ($/hr)</label>
                  <input
                    v-if="puedeEditarRrhh"
                    v-model.number="formLiquidacionDia.precio_unitario"
                    type="number"
                    step="500"
                    min="0"
                    class="w-full bg-slate-900 border border-cyan-500/40 rounded-lg px-2 py-1 text-xs font-mono font-bold text-amber-300 focus:border-amber-400 focus:outline-none"
                  />
                  <div v-else class="text-sm font-mono font-bold text-amber-300 bg-black/40 px-2 py-1 rounded border border-white/5">
                    ${{ formatMiles(formLiquidacionDia.precio_unitario) }}
                  </div>
                </div>

                <!-- Subtotal Hrs Operador ($) -->
                <div>
                  <label class="text-[9.5px] text-emerald-400 uppercase font-bold block mb-1">Subtotal Hrs ($)</label>
                  <div class="text-sm font-mono font-black text-emerald-400 bg-emerald-950/30 px-2.5 py-1 rounded-lg border border-emerald-500/30 text-right">
                    ${{ formatMiles(subtotalHoraOperadorLiq) }}
                  </div>
                </div>

                <!-- Viático Alimentación Operador ($) -->
                <div>
                  <div class="flex items-center justify-between mb-1">
                    <label class="text-[9.5px] text-amber-300 uppercase font-bold">Viático Alim. ($)</label>
                    <span class="text-[9px] font-mono text-slate-400" title="Sugerido según escala por horas totales">
                      Sug: ${{ formatMiles(viaticoSugeridoOperador) }}
                    </span>
                  </div>
                  <input
                    v-if="puedeEditarRrhh"
                    v-model.number="formLiquidacionDia.monto_viatico_operador"
                    @input="formLiquidacionDia.viatico_manual = true"
                    type="number"
                    step="1000"
                    min="0"
                    class="w-full bg-slate-900 border border-amber-500/40 rounded-lg px-2 py-1 text-xs font-mono font-bold text-amber-300 focus:border-amber-400 focus:outline-none"
                  />
                  <div v-else class="text-sm font-mono font-bold text-amber-300 bg-black/40 px-2 py-1 rounded border border-white/5 text-right">
                    ${{ formatMiles(formLiquidacionDia.monto_viatico_operador) }}
                  </div>
                </div>
              </div>
            </div>

            <!-- FILA 2: RIGGER / MANIOBRISTA (SI APLICA) -->
            <div v-if="tieneRigger" class="bg-[#050810] border border-white/10 rounded-xl p-3 space-y-2">
              <div class="flex items-center justify-between">
                <div class="flex items-center gap-2">
                  <span class="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-purple-500/20 text-purple-300 border border-purple-500/30 font-mono">
                    RIGGER
                  </span>
                  <strong class="text-xs text-white font-semibold">{{ nombreRiggerMostrado }}</strong>
                </div>
                <span class="text-[10px] text-slate-400 font-mono">
                  Tarifa hora: $0 (Sueldo Base) · Devenga Viático Alimentación según horas jornada
                </span>
              </div>

              <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 items-end">
                <div>
                  <label class="text-[9.5px] text-slate-400 uppercase font-bold block mb-1">Hrs Jornada Rigger</label>
                  <input
                    v-if="puedeEditarRrhh"
                    v-model.number="formLiquidacionDia.horas_totales_rigger"
                    @input="onCambioHorasRiggerLiq"
                    type="number"
                    step="0.5"
                    min="0"
                    class="w-full bg-slate-900 border border-purple-500/40 rounded-lg px-2 py-1 text-xs font-mono font-bold text-white focus:border-purple-400 focus:outline-none"
                  />
                  <div v-else class="text-sm font-mono font-bold text-white bg-black/40 px-2 py-1 rounded border border-white/5">
                    {{ formLiquidacionDia.horas_totales_rigger }}h
                  </div>
                </div>

                <div>
                  <label class="text-[9.5px] text-slate-400 uppercase font-bold block mb-1">Subtotal Hrs ($)</label>
                  <div class="text-xs font-mono text-slate-400 bg-black/40 px-2.5 py-1.5 rounded-lg border border-white/5">
                    $0 (Sueldo Base)
                  </div>
                </div>

                <div class="sm:col-span-2">
                  <div class="flex items-center justify-between mb-1">
                    <label class="text-[9.5px] text-amber-300 uppercase font-bold">Viático Alimentación Rigger ($)</label>
                    <span class="text-[9px] font-mono text-slate-400">
                      Sugerido ({{ formLiquidacionDia.horas_totales_rigger }}h): ${{ formatMiles(viaticoSugeridoRigger) }}
                    </span>
                  </div>
                  <input
                    v-if="puedeEditarRrhh"
                    v-model.number="formLiquidacionDia.monto_viatico_rigger"
                    @input="formLiquidacionDia.viatico_rigger_manual = true"
                    type="number"
                    step="1000"
                    min="0"
                    class="w-full bg-slate-900 border border-amber-500/40 rounded-lg px-2 py-1 text-xs font-mono font-bold text-amber-300 focus:border-amber-400 focus:outline-none"
                  />
                  <div v-else class="text-sm font-mono font-bold text-amber-300 bg-black/40 px-2 py-1 rounded border border-white/5 text-right">
                    ${{ formatMiles(formLiquidacionDia.monto_viatico_rigger) }}
                  </div>
                </div>
              </div>
            </div>

            <!-- PIE RESUMEN SECCIÓN 3 -->
            <div class="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] font-mono text-slate-300">
              <span class="text-[10px] text-slate-400">
                ⚡ Se aprueba con el Report Diario para Cierre Mensual RRHH y se traspasa automáticamente al ITS.
              </span>
              <div class="flex items-center gap-3">
                <span>Hrs Operador: <strong class="text-emerald-400">${{ formatMiles(subtotalHoraOperadorLiq) }}</strong></span>
                <span>Viáticos Día: <strong class="text-amber-300">${{ formatMiles(totalViaticosDiaLiq) }}</strong></span>
                <span class="bg-cyan-500/15 border border-cyan-500/30 text-cyan-200 px-2 py-0.5 rounded font-bold">
                  Total Día Personal: ${{ formatMiles(subtotalHoraOperadorLiq + totalViaticosDiaLiq) }}
                </span>
              </div>
            </div>
          </div>

          <!-- OBSERVACIONES DE MANIOBRA REGISTRADAS POR EL OPERADOR -->
          <div class="bg-[#080d1a] border border-white/10 rounded-xl p-3 space-y-1.5">
            <span class="text-[11px] text-slate-300 font-bold uppercase tracking-wider block">
              📝 Maniobras / Observaciones Registradas en Terreno
            </span>
            <p class="text-xs text-slate-200 italic bg-black/40 p-2.5 rounded-lg border border-white/5 leading-relaxed max-h-20 overflow-y-auto">
              {{ reportLocal?.observacion_trabajo || 'Sin observaciones adicionales registradas para este día.' }}
            </p>
            <div v-if="reportLocal?.notas_mecanicas_gsp" class="text-[11px] text-slate-300 bg-amber-950/20 border border-amber-500/20 p-2 rounded-lg">
              <strong class="text-amber-400">🔧 Taller Mecánico GSP:</strong> {{ reportLocal.notas_mecanicas_gsp }}
            </div>
          </div>

          <!-- TRAZABILIDAD PREVIA DE AUDITORÍA (SI YA FUE AUDITADO) -->
          <div v-if="reportLocal?.ajustes_analista?.modificado" class="bg-amber-950/15 border border-amber-500/30 rounded-xl p-3 space-y-2">
            <div class="flex items-center justify-between">
              <span class="text-[11px] font-bold text-amber-300 uppercase tracking-wider flex items-center gap-1.5">
                🛡️ Trazabilidad de Auditoría Operativa
              </span>
              <span class="text-[10px] font-mono text-slate-400">
                Ajustado el {{ formatDateTime(reportLocal?.ajustes_analista?.fecha_ajuste) }}
              </span>
            </div>
            
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] font-mono">
              <div class="bg-black/40 px-2 py-1.5 rounded border border-white/5">
                <span class="text-[9px] text-slate-400 block uppercase">Horario Faena</span>
                <span class="line-through text-rose-400 mr-1">{{ reportLocal?.ajustes_analista?.valores_originales?.hora_inicio || '08:00' }}➔{{ reportLocal?.ajustes_analista?.valores_originales?.hora_termino || '18:00' }}</span>
                <strong class="text-emerald-400 block">➔ {{ reportLocal?.ajustes_analista?.valores_ajustados?.hora_inicio }}➔{{ reportLocal?.ajustes_analista?.valores_ajustados?.hora_termino }}</strong>
              </div>
              <div class="bg-black/40 px-2 py-1.5 rounded border border-white/5">
                <span class="text-[9px] text-slate-400 block uppercase">Facturables</span>
                <span class="line-through text-rose-400 mr-1">{{ reportLocal?.ajustes_analista?.valores_originales?.horas_facturables }}h</span>
                <strong class="text-emerald-400">➔ {{ reportLocal?.ajustes_analista?.valores_ajustados?.horas_facturables }}h</strong>
              </div>
              <div class="bg-black/40 px-2 py-1.5 rounded border border-white/5">
                <span class="text-[9px] text-slate-400 block uppercase">Horóm. Chasis</span>
                <span class="line-through text-rose-400 mr-1">{{ reportLocal?.ajustes_analista?.valores_originales?.horometro_termino }}</span>
                <strong class="text-emerald-400">➔ {{ reportLocal?.ajustes_analista?.valores_ajustados?.horometro_termino }}</strong>
              </div>
              <div class="bg-black/40 px-2 py-1.5 rounded border border-white/5">
                <span class="text-[9px] text-slate-400 block uppercase">Odóm. Chasis</span>
                <span class="line-through text-rose-400 mr-1">{{ reportLocal?.ajustes_analista?.valores_originales?.odometro_termino || 0 }}km</span>
                <strong class="text-emerald-400">➔ {{ reportLocal?.ajustes_analista?.valores_ajustados?.odometro_termino }}km</strong>
              </div>
              <div v-if="reportLocal?.ajustes_analista?.valores_ajustados?.horometro_superestructura_fin !== undefined" class="bg-black/40 px-2 py-1.5 rounded border border-white/5">
                <span class="text-[9px] text-slate-400 block uppercase">Superest.</span>
                <span class="line-through text-rose-400 mr-1">{{ reportLocal?.ajustes_analista?.valores_originales?.horometro_superestructura_fin ?? '---' }}</span>
                <strong class="text-emerald-400">➔ {{ reportLocal?.ajustes_analista?.valores_ajustados?.horometro_superestructura_fin ?? '---' }}</strong>
              </div>
              <div v-if="reportLocal?.ajustes_analista?.valores_ajustados?.folio_fisico !== undefined" class="bg-black/40 px-2 py-1.5 rounded border border-white/5">
                <span class="text-[9px] text-slate-400 block uppercase">Folio Físico</span>
                <span class="line-through text-rose-400 mr-1">{{ reportLocal?.ajustes_analista?.valores_originales?.folio_fisico || '---' }}</span>
                <strong class="text-cyan-300">➔ {{ reportLocal?.ajustes_analista?.valores_ajustados?.folio_fisico || '---' }}</strong>
              </div>
            </div>
            
            <div v-if="reportLocal?.ajustes_analista?.observacion_ajuste" class="text-[11px] text-amber-200 italic bg-black/30 p-2 rounded border border-amber-500/20">
              "{{ reportLocal.ajustes_analista.observacion_ajuste }}"
            </div>
          </div>

        </div>

        <!-- ========================================== -->
        <!-- COLUMNA DERECHA (5 COLS): MANDANTE, MAPA GPS, FOTOS Y VALIDACIÓN -->
        <!-- ========================================== -->
        <div class="lg:col-span-5 flex flex-col gap-3 justify-between">
          
          <!-- 1. CONFORMIDAD Y FIRMA MANDANTE + MAPA GPS -->
          <div class="bg-[#080d1a] border border-amber-500/30 rounded-xl p-3.5 space-y-2.5 shadow-sm">
            <div class="flex items-center justify-between">
              <span class="text-xs font-bold text-amber-400 uppercase tracking-wider flex items-center gap-1.5">
                ✍️ Firma Mandante & Ubicación GPS
              </span>
              <span class="text-[10px] text-slate-300 font-mono bg-white/5 px-2 py-0.5 rounded border border-white/10">
                Sello: {{ formatDateTime(reportLocal?.fecha_registro) }}
              </span>
            </div>

            <!-- Datos supervisor mandante -->
            <div class="grid grid-cols-3 gap-2 bg-black/40 p-2 rounded-lg border border-white/5 text-xs">
              <div>
                <span class="text-slate-400 text-[10px] uppercase font-bold block">Supervisor</span>
                <strong class="text-white text-[11px] truncate block">{{ reportLocal?.cliente_nombre || 'Supervisor Mandante' }}</strong>
              </div>
              <div>
                <span class="text-slate-400 text-[10px] uppercase font-bold block">RUT</span>
                <strong class="text-amber-300 font-mono text-[11px] truncate block">{{ reportLocal?.cliente_rut || 'S/R' }}</strong>
              </div>
              <div>
                <span class="text-slate-400 text-[10px] uppercase font-bold block">Cargo</span>
                <strong class="text-slate-200 text-[11px] truncate block">{{ reportLocal?.cliente_cargo || 'Supervisor Obra' }}</strong>
              </div>
            </div>

            <!-- DUAL SUB-GRID: FIRMA MANUSCRITA + MAPA LEAFLET INTERACTIVO -->
            <div class="grid grid-cols-2 gap-2.5">
              <!-- LADO IZQUIERDO: LIENZO DE LA FIRMA -->
              <div class="space-y-1">
                <span class="text-[10px] font-bold text-slate-300 uppercase block">✍️ Trazo de Firma</span>
                <div class="bg-white rounded-xl p-1.5 flex items-center justify-center border border-slate-300 h-28 shadow-inner overflow-hidden">
                  <img 
                    v-if="reportLocal?.cliente_firma_canvas_base64" 
                    :src="reportLocal?.cliente_firma_canvas_base64" 
                    alt="Firma del Mandante" 
                    class="max-h-24 max-w-full object-contain"
                  />
                  <div v-else class="text-slate-400 text-xs italic text-center p-2">
                    Sin firma manuscrita disponible
                  </div>
                </div>
              </div>

              <!-- LADO DERECHO: MAPA GPS LEAFLET -->
              <div class="space-y-1">
                <div class="flex items-center justify-between">
                  <span class="text-[10px] font-bold text-emerald-400 uppercase block">📍 Georreferencia GPS</span>
                  <a 
                    v-if="tieneCoordenadasGPS" 
                    :href="googleMapsUrl" 
                    target="_blank" 
                    class="text-[9.5px] text-blue-400 hover:text-blue-300 underline font-mono"
                    title="Abrir ubicación en Google Maps"
                  >
                    ↗ Maps
                  </a>
                </div>
                
                <div class="relative bg-slate-950 rounded-xl border border-white/10 h-28 overflow-hidden">
                  <div 
                    v-show="tieneCoordenadasGPS"
                    ref="mapContainerRef" 
                    class="w-full h-full z-0"
                  ></div>

                  <div 
                    v-if="!tieneCoordenadasGPS" 
                    class="w-full h-full flex flex-col items-center justify-center text-slate-400 text-[11px] p-2 text-center"
                  >
                    <span>🛰️</span>
                    <span>Sin coordenadas GPS registradas</span>
                  </div>
                </div>
              </div>
            </div>

            <!-- Estampa GPS y Precisión -->
            <div class="flex items-center justify-between text-[10px] text-slate-300 bg-black/40 px-2.5 py-1 rounded border border-white/5 font-mono">
              <span class="truncate">
                📍 GPS: {{ tieneCoordenadasGPS ? `${Number(reportLocal.latitud_inicio_servicio).toFixed(4)}, ${Number(reportLocal.longitud_inicio_servicio).toFixed(4)}` : 'Registrado en faena' }}
              </span>
              <span v-if="reportLocal?.accuracy_firma" class="text-amber-400 font-bold flex-shrink-0 ml-1">
                ±{{ Number(reportLocal?.accuracy_firma).toFixed(0) }}m
              </span>
            </div>
          </div>

          <!-- 2. EVIDENCIA FOTOGRÁFICA -->
          <div class="bg-[#080d1a] border border-white/10 rounded-xl p-3 space-y-2">
            <div class="flex items-center justify-between">
              <span class="text-xs font-bold text-amber-400 uppercase tracking-wider flex items-center gap-1.5">
                📸 Evidencias Panel / Horómetro
              </span>
            </div>

            <div v-if="tieneFotos" class="grid grid-cols-2 gap-2">
              <div 
                v-if="reportLocal?.foto_tablero_inicio || reportLocal?.foto_horometro" 
                class="bg-black/50 p-2 rounded-lg border border-emerald-500/30 text-center space-y-1"
              >
                <span class="text-[10px] font-bold text-emerald-400 uppercase block">🟢 Inicio (Mañana)</span>
                <div class="h-20 overflow-hidden rounded bg-black flex items-center justify-center border border-white/10">
                  <img 
                    :src="resolverFotoUrl(reportLocal?.foto_tablero_inicio || reportLocal?.foto_horometro)" 
                    alt="Foto Inicio" 
                    class="w-full h-20 object-contain hover:scale-105 transition-transform cursor-pointer"
                    @click="abrirFotoGrande(reportLocal?.foto_tablero_inicio || reportLocal?.foto_horometro)"
                    title="Clic para ampliar foto"
                  />
                </div>
                <!-- SPEC-098 v1.1.0: Switch privacidad Foto Inicio -->
                <div class="pt-1.5 flex items-center justify-center">
                  <label v-if="!esValidado || modoAjuste" class="flex items-center gap-1.5 text-[10px] text-slate-300 hover:text-white cursor-pointer select-none">
                    <input type="checkbox" v-model="privacidadPdf.incluir_foto_inicio" class="rounded text-emerald-500 focus:ring-0 cursor-pointer" />
                    <span :class="privacidadPdf.incluir_foto_inicio ? 'text-emerald-400 font-bold' : 'text-slate-400'">
                      {{ privacidadPdf.incluir_foto_inicio ? '✓ Adjuntar en PDF Mandante' : '✗ No adjuntar en PDF' }}
                    </span>
                  </label>
                  <span v-else class="text-[9px] font-mono px-1.5 py-0.5 rounded" :class="privacidadPdf.incluir_foto_inicio ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40' : 'bg-slate-800 text-slate-400 border border-white/10'">
                    {{ privacidadPdf.incluir_foto_inicio ? '📄 En PDF Mandante' : '🔒 Excluido de PDF' }}
                  </span>
                </div>
              </div>

              <div 
                v-if="reportLocal?.foto_tablero_termino" 
                class="bg-black/50 p-2 rounded-lg border border-rose-500/30 text-center space-y-1"
              >
                <span class="text-[10px] font-bold text-rose-400 uppercase block">🔴 Término (Tarde)</span>
                <div class="h-20 overflow-hidden rounded bg-black flex items-center justify-center border border-white/10">
                  <img 
                    :src="resolverFotoUrl(reportLocal?.foto_tablero_termino)" 
                    alt="Foto Término" 
                    class="w-full h-20 object-contain hover:scale-105 transition-transform cursor-pointer"
                    @click="abrirFotoGrande(reportLocal?.foto_tablero_termino)"
                    title="Clic para ampliar foto"
                  />
                </div>
                <!-- SPEC-098 v1.1.0: Switch privacidad Foto Término -->
                <div class="pt-1.5 flex items-center justify-center">
                  <label v-if="!esValidado || modoAjuste" class="flex items-center gap-1.5 text-[10px] text-slate-300 hover:text-white cursor-pointer select-none">
                    <input type="checkbox" v-model="privacidadPdf.incluir_foto_termino" class="rounded text-emerald-500 focus:ring-0 cursor-pointer" />
                    <span :class="privacidadPdf.incluir_foto_termino ? 'text-emerald-400 font-bold' : 'text-slate-400'">
                      {{ privacidadPdf.incluir_foto_termino ? '✓ Adjuntar en PDF Mandante' : '✗ No adjuntar en PDF' }}
                    </span>
                  </label>
                  <span v-else class="text-[9px] font-mono px-1.5 py-0.5 rounded" :class="privacidadPdf.incluir_foto_termino ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40' : 'bg-slate-800 text-slate-400 border border-white/10'">
                    {{ privacidadPdf.incluir_foto_termino ? '📄 En PDF Mandante' : '🔒 Excluido de PDF' }}
                  </span>
                </div>
              </div>
            </div>

            <div v-else class="text-slate-400 text-xs italic bg-black/30 p-2 rounded-lg border border-dashed border-white/10 flex items-center justify-center gap-2">
              <span>📷</span>
              <span>Sin fotografías de panel registradas por el operador en este reporte.</span>
            </div>
          </div>

          <!-- 2.B REQ-1099: DOCUMENTOS Y FOTOGRAFÍAS ASOCIADOS AL DÍA DE SERVICIO -->
          <div class="bg-[#080d1a] border border-cyan-500/30 rounded-xl p-3 space-y-2">
            <div class="flex items-center justify-between gap-2">
              <span class="text-xs font-bold text-cyan-300 uppercase tracking-wider flex items-center gap-1.5">
                <span>📎</span>
                <span>Documentos y Fotografías del Día {{ reportLocal?.dia_correlativo || 1 }}</span>
              </span>
              <button
                type="button"
                @click="dispararSelectorDocumentoDia"
                class="px-2.5 py-1 rounded-lg bg-cyan-600/25 hover:bg-cyan-600 text-cyan-200 hover:text-white border border-cyan-500/40 text-[10px] font-mono font-bold flex items-center gap-1 cursor-pointer transition-all"
                title="Adjuntar cualquier documento, report físico o foto de terreno a este día"
              >
                <span>+ Adjuntar Documento</span>
              </button>
            </div>

            <!-- Input oculto + Barra de confirmación de subida -->
            <input
              ref="inputArchivoDocVisorRef"
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx"
              class="hidden"
              @change="onCambioArchivoDocVisor"
            />

            <div
              v-if="mostrarFormAdjuntoDia || archivoDocVisor"
              class="bg-cyan-950/30 border border-cyan-500/40 rounded-lg p-2.5 space-y-2 animate-fadeIn"
            >
              <div class="flex items-center justify-between text-[11px] font-mono text-cyan-200">
                <span class="truncate font-bold">
                  {{ archivoDocVisor ? `📄 ${archivoDocVisor.name}` : 'Seleccione un archivo o foto para este día' }}
                </span>
                <button
                  type="button"
                  @click="cancelarAdjuntoDiaVisor"
                  class="text-slate-400 hover:text-white text-xs ml-2 cursor-pointer"
                >
                  ✕
                </button>
              </div>
              <div class="flex items-center gap-2">
                <input
                  type="text"
                  v-model="tituloDocVisor"
                  placeholder="Descripción (ej: Report físico, Foto situación en obra...)"
                  class="flex-1 bg-[#050810] border border-white/15 rounded-lg px-2.5 py-1.5 text-xs text-white focus:border-cyan-400 focus:outline-none"
                />
                <button
                  type="button"
                  @click="subirDocumentoDiaDesdeVisor"
                  :disabled="!archivoDocVisor || subiendoDocVisor"
                  class="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-mono font-bold disabled:opacity-50 cursor-pointer shrink-0"
                >
                  {{ subiendoDocVisor ? '⏳ Subiendo...' : '📎 Subir' }}
                </button>
              </div>
            </div>

            <!-- Lista de documentos adjuntos al día -->
            <div v-if="documentosDiaVisor.length > 0" class="space-y-1.5 max-h-32 overflow-y-auto">
              <div
                v-for="doc in documentosDiaVisor"
                :key="doc.id_doc || doc.nombre_archivo"
                class="flex items-center justify-between gap-2 bg-black/40 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs font-mono"
              >
                <a
                  :href="getUrlDocumentoVisor(doc)"
                  target="_blank"
                  class="flex items-center gap-1.5 text-cyan-300 hover:text-white hover:underline truncate"
                  :title="doc.nombre_archivo || doc.titulo"
                >
                  <span>📄</span>
                  <span class="truncate font-semibold">{{ doc.titulo || doc.nombre_archivo }}</span>
                  <span class="text-[10px] text-cyan-400 shrink-0">↗ Ver</span>
                </a>
                <div class="flex items-center gap-2 shrink-0">
                  <!-- SPEC-098 v1.1.0: Casilla granular por documento del día -->
                  <label v-if="!esValidado || modoAjuste" class="flex items-center gap-1 text-[10px] cursor-pointer select-none" title="Incluir en PDF oficial de cliente">
                    <input type="checkbox" :checked="isDocIncluidoEnPdf(doc.id_doc)" @change="toggleDocEnPdf(doc.id_doc, $event.target.checked)" class="rounded text-cyan-500 focus:ring-0 cursor-pointer" />
                    <span :class="isDocIncluidoEnPdf(doc.id_doc) ? 'text-cyan-300 font-bold' : 'text-slate-400'">PDF</span>
                  </label>
                  <span v-else class="text-[9px] font-mono px-1.5 py-0.5 rounded" :class="isDocIncluidoEnPdf(doc.id_doc) ? 'bg-cyan-500/20 text-cyan-300' : 'bg-slate-800 text-slate-500'">
                    {{ isDocIncluidoEnPdf(doc.id_doc) ? 'PDF' : 'Interno' }}
                  </span>
                  <button
                    v-if="!readonly && doc.id_doc && (!esValidado || modoAjuste)"
                    type="button"
                    @click="quitarDocumentoDiaDesdeVisor(doc)"
                    class="text-slate-400 hover:text-rose-400 text-xs cursor-pointer px-1"
                    title="Quitar documento del día"
                  >
                    ✕
                  </button>
                </div>
              </div>
            </div>
            <div v-else-if="!mostrarFormAdjuntoDia" class="text-slate-400 text-[11px] italic bg-black/30 p-2 rounded-lg border border-dashed border-white/10 flex items-center justify-between">
              <span>Sin documentos o fotografías adicionales adjuntas en este día.</span>
            </div>
          </div>

          <!-- 3. CAJA DE VALIDACIÓN Y AUDITORÍA DEL ANALISTA -->
          <div 
            class="border rounded-xl p-3.5 space-y-2.5" 
            :class="esValidado && !modoAjuste ? 'bg-emerald-950/20 border-emerald-500/40' : 'bg-slate-900/80 border-white/15'"
          >
            <div class="flex items-center justify-between">
              <span class="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5" :class="esValidado && !modoAjuste ? 'text-emerald-400' : 'text-slate-200'">
                🛡️ Control de Gestión / Auditoría FES
              </span>
              <span v-if="esValidado && !modoAjuste" class="text-[10px] text-emerald-300 font-mono font-bold bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/30">
                Certificado FES: {{ formatDateTime(reportLocal?.fecha_firma_fes || reportLocal?.fecha_validacion) }}
              </span>
            </div>

            <div v-if="esValidado && !modoAjuste" class="text-xs text-slate-200 space-y-2">
              <div class="flex items-center justify-between text-xs">
                <span>Validador FES: <strong class="text-white">{{ reportLocal?.validador_nombre || 'Sergio Gajardo' }}</strong></span>
                <span v-if="reportLocal?.validador_rut" class="text-[11px] text-slate-400 font-mono">RUT: {{ reportLocal.validador_rut }}</span>
              </div>

              <!-- SELLO FES OFICIAL -->
              <div v-if="reportLocal?.codigo_validacion_fes || reportLocal?.id_doc_pdf" class="bg-black/50 border border-emerald-500/30 rounded-lg p-2.5 space-y-2">
                <div class="flex items-center justify-between">
                  <div class="flex items-center gap-1.5 text-emerald-400 font-mono text-[11px] font-bold">
                    <span>🔐</span>
                    <span>Sello Digital: {{ reportLocal?.codigo_validacion_fes || 'FES-CERTIFICADO' }}</span>
                  </div>
                  <span class="text-[9px] text-slate-400 font-mono bg-white/5 px-1.5 py-0.5 rounded">Ley 19.799</span>
                </div>
                <div class="flex items-center gap-2 pt-0.5">
                  <a
                    :href="urlPdfOficial"
                    target="_blank"
                    class="flex-1 py-1.5 px-3 bg-red-600/20 hover:bg-red-600 text-red-200 hover:text-white rounded-lg text-xs font-bold font-mono transition-colors text-center border border-red-500/40 flex items-center justify-center gap-1.5"
                  >
                    <span>📄</span>
                    <span>Ver PDF Oficial</span>
                  </a>
                  <a
                    :href="urlDescargaPdfOficial"
                    target="_blank"
                    class="py-1.5 px-3 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-bold transition-colors text-center border border-white/10 flex items-center gap-1"
                    title="Descargar archivo PDF oficial"
                  >
                    <span>⬇️</span>
                    <span>Descargar</span>
                  </a>
                </div>
              </div>

              <p class="text-slate-300 italic bg-black/40 p-2 rounded-lg border border-white/5 text-xs">
                "{{ reportLocal?.obs_validador || 'Report validado conforme.' }}"
              </p>

              <div v-if="reportLocal?.observaciones_cliente || reportLocal?.ajustes_analista?.observaciones_cliente" class="bg-sky-950/30 border border-sky-500/30 rounded-lg p-2.5 text-xs text-sky-200">
                <span class="text-[10px] text-sky-400 font-bold uppercase tracking-wider block mb-1">
                  📄 Observación para el Cliente (Visible en PDF Oficial):
                </span>
                <span class="italic">"{{ reportLocal?.observaciones_cliente || reportLocal?.ajustes_analista?.observaciones_cliente }}"</span>
              </div>

              <!-- DESPACHO MANUAL DIFERIDO AL CLIENTE (SPEC-140 v2.0) -->
              <div v-if="reportLocal?.id_reporte_avance" class="pt-1 space-y-2">
                <div class="flex items-center justify-between gap-2 flex-wrap">
                  <button
                    type="button"
                    @click="abrirDespachoManual"
                    class="px-3 py-1.5 rounded-lg bg-cyan-600/20 hover:bg-cyan-600/35 text-cyan-200 hover:text-white border border-cyan-500/40 text-xs font-mono font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <span>📤</span>
                    <span>Enviar copia al Cliente</span>
                  </button>
                  <span v-if="!despachoMandanteInfo?.email_ok && !despachoMandanteInfo?.wsp_ok" class="text-[10px] font-mono text-slate-400">
                    Sin envío externo al cliente
                  </span>
                </div>

                <div v-if="mostrarDespachoManual" class="bg-[#050810] border border-cyan-500/40 rounded-xl p-3 space-y-2.5 animate-fadeIn">
                  <div class="text-[10.5px] font-mono font-bold uppercase text-cyan-300 flex items-center justify-between">
                    <span>📤 Despacho Manual al Mandante</span>
                    <button type="button" @click="mostrarDespachoManual = false" class="text-slate-400 hover:text-white cursor-pointer">✕</button>
                  </div>

                  <div class="space-y-1.5">
                    <label class="flex items-center gap-2 text-xs text-slate-200 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        v-model="despachoManual.enviar_email"
                        class="rounded border-slate-600 text-cyan-500 focus:ring-cyan-400 h-4 w-4 bg-slate-950 cursor-pointer"
                      />
                      <span>✉️ Enviar copia PDF por Correo</span>
                    </label>
                    <input
                      v-if="despachoManual.enviar_email"
                      type="text"
                      v-model="despachoManual.email"
                      placeholder="cliente@empresa.cl (separar por coma)"
                      class="w-full bg-slate-900 border border-white/20 rounded-lg px-2.5 py-1.5 text-xs text-cyan-200 focus:border-cyan-400 focus:outline-none font-mono"
                    />
                  </div>

                  <div class="space-y-1.5">
                    <label class="flex items-center gap-2 text-xs text-slate-200 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        v-model="despachoManual.enviar_whatsapp"
                        class="rounded border-slate-600 text-emerald-500 focus:ring-emerald-400 h-4 w-4 bg-slate-950 cursor-pointer"
                      />
                      <span>📱 Enviar aviso con link PDF por WhatsApp</span>
                    </label>
                    <input
                      v-if="despachoManual.enviar_whatsapp"
                      type="text"
                      v-model="despachoManual.telefono"
                      placeholder="+56912345678"
                      class="w-full bg-slate-900 border border-white/20 rounded-lg px-2.5 py-1.5 text-xs text-emerald-200 focus:border-emerald-400 focus:outline-none font-mono"
                    />
                  </div>

                  <div class="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      @click="mostrarDespachoManual = false"
                      class="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] font-bold cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      @click="despacharCopiaClienteManual"
                      :disabled="despachandoCliente || (!despachoManual.enviar_email && !despachoManual.enviar_whatsapp)"
                      class="px-3 py-1 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-[11px] font-mono font-bold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      {{ despachandoCliente ? '⏳ Enviando...' : 'Confirmar Envío' }}
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <div v-else-if="readonly" class="bg-amber-950/20 border border-amber-500/40 rounded-xl p-3.5 space-y-1.5 text-xs">
              <div class="flex items-center gap-2 text-amber-300 font-bold font-mono text-[11px]">
                <span>👁️</span>
                <span>MODO CONSULTA (SOLO LECTURA)</span>
              </div>
              <p class="text-slate-300 text-[11px] leading-relaxed">
                Este Report Diario se encuentra pendiente de validación. La auditoría horaria, ajuste de colación/sobretiempo y certificación con PIN FES se realiza <strong>exclusivamente por el Analista de Control de Gestión en el Cockpit PMO (Torre de Control)</strong>.
              </p>
            </div>

            <div v-else class="space-y-2.5">
              <div>
                <div class="flex items-center justify-between mb-1">
                  <label class="text-[11px] font-bold text-slate-300 block uppercase tracking-wider">
                    🔒 {{ hayModificaciones ? 'Observaciones de Validación / Justificación (Interno):' : 'Observaciones de Validación (Interno - Opcional):' }}
                  </label>
                  <button
                    v-if="esValidado && esObsValidacionModificada"
                    type="button"
                    @click="guardarObsValidadorDirecto"
                    :disabled="guardandoObsDirecto"
                    class="px-2.5 py-0.5 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 text-[10px] font-mono font-black cursor-pointer disabled:opacity-50"
                  >
                    {{ guardandoObsDirecto ? '⏳ Guardando...' : '💾 Actualizar' }}
                  </button>
                </div>
                <textarea 
                  v-model="obsValidacion" 
                  rows="2"
                  :placeholder="hayModificaciones ? 'Ej: Se descuenta 1.0 hr por colación extendida según telemetría GPS...' : 'Ej: Cuadratura horaria conforme con la OT y parte de terreno...'" 
                  class="w-full bg-[#050810] border border-white/20 rounded-lg p-2 text-xs text-white focus:border-amber-400 focus:outline-none transition-colors resize-none"
                ></textarea>
              </div>

              <div>
                <label class="text-[11px] font-bold text-sky-400 block uppercase tracking-wider mb-1">
                  📄 Observaciones para el Cliente (Visible en PDF Oficial):
                </label>
                <textarea 
                  v-model="formAjustes.observaciones_cliente" 
                  rows="2"
                  placeholder="Ej: Se acuerda cobro de 5.0 hrs por detención operativa debido a pinchazo hasta las 13:00 hrs acordado con supervisor..." 
                  class="w-full bg-[#050810] border border-sky-500/40 rounded-lg p-2 text-xs text-sky-100 placeholder-slate-500 focus:border-sky-400 focus:outline-none transition-colors resize-none"
                ></textarea>
              </div>

              <div class="text-[10px] text-slate-400 flex items-center justify-between">
                <span>🔐 Requiere PIN de 4 dígitos para certificar</span>
                <span v-if="hayModificaciones" class="text-amber-400 font-bold">⚠️ Con cambios pendientes</span>
              </div>
            </div>
          </div>

        </div>
      </div>

      <!-- 3. FOOTER FIJO (SIEMPRE VISIBLE, CON BOTÓN GUARDAR Y CERRAR) -->
      <div class="bg-[#050810] px-5 py-3 border-t border-white/10 flex justify-between items-center flex-shrink-0">
        <!-- Lado Izquierdo: Herramientas de edición (Oculto en modo readonly) -->
        <div v-if="!readonly" class="flex items-center gap-3">
          <button 
            v-if="!esLiquidadoEdp"
            @click="toggleModoEdicion" 
            type="button" 
            class="text-xs text-slate-300 hover:text-white flex items-center gap-1.5 cursor-pointer font-medium"
          >
            <span>{{ modoAjuste ? '✕ Cerrar Modo Edición' : '✏️ Editar Datos Terreno' }}</span>
          </button>
          
          <button 
            v-if="hayModificaciones || (soloModoRrhh && esLiquidacionPersonalModificada)" 
            @click="restablecerAjustes" 
            type="button" 
            class="text-xs text-amber-400 hover:text-amber-300 underline cursor-pointer"
          >
            ↺ Revertir Cambios
          </button>

          <span v-if="hayModificaciones || (soloModoRrhh && esLiquidacionPersonalModificada)" class="text-[11px] font-mono text-amber-300 bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/30 hidden sm:inline-block">
            Modificaciones no guardadas
          </span>

          <button
            v-if="!readonly && reportLocal?.id_reporte_avance"
            type="button"
            :disabled="esLiquidadoEdp || anulandoReport"
            @click="abrirModalAnularFes"
            class="px-3 py-1.5 rounded-lg text-xs font-bold font-mono transition-all flex items-center gap-1.5 border"
            :class="esLiquidadoEdp
              ? 'bg-slate-800/50 text-slate-500 border-white/10 opacity-45 cursor-not-allowed'
              : 'bg-rose-600/20 hover:bg-rose-600 text-rose-300 hover:text-white border-rose-500/40 cursor-pointer'"
            :title="esLiquidadoEdp ? 'Inmutabilidad EDP: No se puede anular un report vinculado a un EDP activo' : 'Anular este report con Firma FES y reenumerar correlativos'"
          >
            <span>🗑️</span>
            <span>Anular Report (FES)</span>
          </button>
        </div>

        <!-- Lado Derecho: Acciones de Guardar / PDF / Cerrar -->
        <div class="flex items-center gap-2.5">
          <!-- BOTÓN VER PDF SI YA ESTÁ VALIDADO -->
          <a
            v-if="reportLocal?.id_doc_pdf"
            :href="urlPdfOficial"
            target="_blank"
            class="px-3.5 py-2 rounded-xl text-xs font-bold font-mono transition-all flex items-center gap-1.5 cursor-pointer bg-red-600/20 hover:bg-red-600 text-red-200 hover:text-white border border-red-500/40 shadow-sm"
            title="Abrir PDF Oficial con Firma FES y georreferencia"
          >
            <span>📄</span>
            <span>Ver PDF Oficial</span>
          </a>

          <button 
            @click="cerrar" 
            type="button"
            class="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer border border-white/10"
          >
            Cerrar Visor
          </button>

          <!-- BOTÓN DISPARADOR DE VALIDACIÓN / GUARDADO CON PIN FES (Doble Candado INV-14) -->
          <button
            v-if="!readonly && (!esBloqueadoComercial || soloModoRrhh) && (!soloModoRrhh || esLiquidacionPersonalModificada)"
            @click="abrirModalPin"
            :disabled="validando"
            type="button"
            class="px-5 py-2 rounded-xl text-xs sm:text-sm font-bold font-mono transition-all flex items-center gap-2 cursor-pointer shadow-lg disabled:opacity-50 disabled:cursor-not-allowed"
            :class="soloModoRrhh
              ? 'bg-cyan-600 hover:bg-cyan-500 text-white shadow-cyan-900/30 font-black'
              : (hayModificaciones 
                ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-amber-900/30 font-black' 
                : (esValidado ? 'bg-amber-600 hover:bg-amber-500 text-white' : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-emerald-900/30'))"
          >
            <span v-if="validando">⏳ Procesando...</span>
            <span v-else-if="soloModoRrhh">💾 Guardar Liquidación RRHH con PIN FES</span>
            <span v-else-if="esValidado && modoAjuste">💾 Guardar Nuevos Ajustes con PIN</span>
            <span v-else-if="hayModificaciones">⚠️ Guardar Ajustes con PIN FES</span>
            <span v-else-if="esValidado">🔐 Re-validar con PIN FES</span>
            <span v-else>🔐 Validar con PIN y Emitir PDF</span>
          </button>
        </div>
      </div>

    </div>

    <!-- ============================================================== -->
    <!-- 4. MODAL DE PREVISUALIZACIÓN DE PDF A PANTALLA COMPLETA CON FIRMA FES (ESTÁNDAR EDP / ITS) -->
    <!-- ============================================================== -->
    <Teleport to="body">
      <div 
        v-if="mostrarModalPin" 
        class="fixed inset-0 z-[9999] w-screen h-screen bg-[#070b16] flex flex-col m-0 p-0 overflow-hidden animate-fadeIn"
      >
        <!-- Header Modal Previsualización -->
        <header class="h-12 bg-slate-900 border-b border-white/10 px-4 flex items-center justify-between shrink-0 z-20">
          <div class="flex items-center gap-3 min-w-0">
            <span class="text-lg">📄</span>
            <div class="flex items-center gap-2 truncate">
              <h3 class="text-xs sm:text-sm font-bold text-white uppercase tracking-wider font-mono truncate">
                Previsualización Oficial de Report Diario: {{ folioReportCanonico }}
              </h3>
              <span class="text-[10px] font-mono px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 font-bold shrink-0">
                {{ soloModoRrhh ? 'Certificación RRHH / ITS' : 'Firma FES Analista' }}
              </span>
            </div>
          </div>

          <div class="flex items-center gap-2 shrink-0">
            <button 
              type="button" 
              @click="cerrarModalPin"
              class="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-rose-900/60 text-slate-300 hover:text-white transition-colors text-xs font-bold flex items-center gap-1 cursor-pointer"
              title="Cerrar Previsualización"
            >
              <span>✕</span> <span>Cerrar</span>
            </button>
          </div>
        </header>

        <!-- CUERPO DIVIDIDO: PDF PURO A LA IZQUIERDA + PANEL DE FIRMA A LA DERECHA -->
        <div class="flex-1 flex flex-col md:flex-row w-full h-[calc(100vh-48px)] overflow-hidden">
          
          <!-- VISOR PDF PURO A LA IZQUIERDA (OCUPA TODO EL ESPACIO DISPONIBLE) -->
          <main class="flex-1 h-full bg-[#1e293b] relative overflow-hidden flex flex-col">
            <iframe 
              v-if="urlPdfPreviewIframe"
              :src="urlPdfPreviewIframe" 
              class="w-full h-full border-0 block bg-white"
              title="Previsualización PDF Report Diario"
            ></iframe>
            <div v-else class="flex-1 flex items-center justify-center text-slate-400 text-xs font-mono">
              Cargando documento PDF del Report Diario...
            </div>
          </main>

          <!-- PANEL DERECHO DE FIRMA FES, DESPACHO Y PIN (ANCHO FIJO) -->
          <aside class="w-full md:w-[380px] lg:w-[420px] h-full bg-[#0a0f1d] border-t md:border-t-0 md:border-l border-white/10 flex flex-col justify-between p-5 overflow-y-auto shrink-0 z-10 shadow-2xl">
            <div class="space-y-4">
              <!-- Encabezado del Panel Lateral -->
              <div class="border-b border-white/10 pb-3">
                <div class="flex items-center justify-between">
                  <span class="text-[11px] font-mono font-bold uppercase tracking-wider text-cyan-400 flex items-center gap-1.5">
                    <span>🔏</span> Firma Electrónica FES
                  </span>
                  <span class="text-[10px] font-mono px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 font-bold">
                    {{ soloModoRrhh ? 'RRHH / ITS' : 'Control de Gestión' }}
                  </span>
                </div>
                <h3 class="text-sm font-extrabold text-white mt-1">
                  {{ soloModoRrhh ? 'Certificación Interna de Liquidación RRHH' : 'Certificación de Report Diario' }}
                </h3>
                <p class="text-[11px] text-slate-400 mt-0.5">
                  {{ soloModoRrhh
                    ? 'Ingrese su PIN FES para actualizar únicamente la liquidación interna de personal y sincronizar el ITS sin alterar el EDP del cliente.'
                    : 'Revise el documento oficial propuesto a la izquierda e ingrese su PIN para certificar.' }}
                </p>
              </div>

              <!-- Ficha Resumen de Horas y Tripulación -->
              <div class="bg-black/50 border border-white/10 rounded-xl p-3.5 text-xs space-y-1.5 font-mono">
                <div class="flex justify-between items-center text-slate-300">
                  <span class="text-[11px] text-slate-400">Folio Canónico:</span>
                  <strong class="text-amber-300">{{ folioReportCanonico }}</strong>
                </div>
                <div class="flex justify-between items-center text-slate-300">
                  <span class="text-[11px] text-slate-400">Analista Firmante:</span>
                  <strong class="text-white">{{ currentUserAnalista.nombre }}</strong>
                </div>
                <div class="flex justify-between items-center text-slate-300">
                  <span class="text-[11px] text-slate-400">RUT Analista:</span>
                  <strong class="text-cyan-300">{{ currentUserAnalista.rut || '9.161.957-1' }}</strong>
                </div>
                <div class="flex justify-between items-center text-slate-300">
                  <span class="text-[11px] text-slate-400">OT / Proyecto:</span>
                  <strong class="text-amber-400">{{ reportLocal?.codi_proyecto || 'GSP-OT' }} (Día {{ reportLocal?.dia_correlativo || 1 }})</strong>
                </div>
                <div class="flex justify-between items-center text-slate-300">
                  <span class="text-[11px] text-slate-400">{{ esValorFijo ? 'Modalidad Cobro:' : 'Horas a Facturar:' }}</span>
                  <strong class="text-emerald-400">{{ esValorFijo ? badgeModalidadNoHoraria : `${horasFacturablesCalculadas} hrs` }}</strong>
                </div>
                <div class="flex justify-between items-center text-slate-300 border-t border-white/10 pt-1.5 mt-1">
                  <span class="text-[11px] text-slate-400">Hrs Pagar Operador (RRHH):</span>
                  <strong class="text-cyan-300">{{ horasTotalesLiqOperador }} hrs · ${{ formatMiles(subtotalHoraOperadorLiq) }}</strong>
                </div>
                <div class="flex justify-between items-center text-slate-300">
                  <span class="text-[11px] text-slate-400">Viáticos Alimentación Día:</span>
                  <strong class="text-amber-300">${{ formatMiles(totalViaticosDiaLiq) }}</strong>
                </div>
              </div>

              <!-- CONTROL DE DESPACHO DISCRECIONAL OPT-IN AL MANDANTE (SPEC-140 v2.0) -->
              <div v-if="!soloModoRrhh" class="bg-slate-900/80 border border-cyan-500/30 rounded-xl p-3.5 space-y-2.5">
                <div class="text-[10.5px] font-mono font-bold uppercase tracking-wider text-cyan-300">
                  📤 Despacho Opcional al Mandante (Opt-In)
                </div>

                <!-- Casilla 1: Correo -->
                <div class="space-y-1.5">
                  <label class="text-[11px] font-mono font-bold text-slate-200 flex items-center gap-2 cursor-pointer select-none">
                    <input 
                      type="checkbox" 
                      v-model="notifCliente.enviar_email" 
                      class="rounded border-slate-600 text-cyan-500 focus:ring-cyan-400 h-4 w-4 bg-slate-950 cursor-pointer"
                    />
                    <span>✉️ Enviar copia PDF por Correo al Mandante</span>
                  </label>
                  <div v-if="notifCliente.enviar_email" class="pl-6 space-y-1">
                    <input 
                      type="text" 
                      v-model="notifCliente.email" 
                      placeholder="cliente@empresa.cl (separar por coma)"
                      class="w-full bg-[#050810] border border-white/20 rounded-lg px-2.5 py-1.5 text-xs text-cyan-200 focus:border-cyan-400 focus:outline-none font-mono"
                    />
                  </div>
                </div>

                <!-- Casilla 2: WhatsApp -->
                <div class="space-y-1.5">
                  <label class="text-[11px] font-mono font-bold text-slate-200 flex items-center gap-2 cursor-pointer select-none">
                    <input 
                      type="checkbox" 
                      v-model="notifCliente.enviar_whatsapp" 
                      class="rounded border-slate-600 text-emerald-500 focus:ring-emerald-400 h-4 w-4 bg-slate-950 cursor-pointer"
                    />
                    <span>📱 Enviar aviso con link PDF por WhatsApp al Mandante</span>
                  </label>
                  <div v-if="notifCliente.enviar_whatsapp" class="pl-6 space-y-1">
                    <input 
                      type="text" 
                      v-model="notifCliente.telefono" 
                      placeholder="+56912345678"
                      class="w-full bg-[#050810] border border-white/20 rounded-lg px-2.5 py-1.5 text-xs text-emerald-200 focus:border-emerald-400 focus:outline-none font-mono"
                    />
                  </div>
                </div>

                <div v-if="!notifCliente.enviar_email && !notifCliente.enviar_whatsapp" class="text-[10px] text-slate-400 italic font-mono">
                  ℹ️ Cero mensajes externos: si firmas sin marcar casillas, el Report solo se archivará internamente.
                </div>
              </div>

              <!-- AVISO MODO SOLO RRHH (INV-14) -->
              <div v-else class="bg-cyan-950/35 border border-cyan-500/40 rounded-xl p-3.5 text-xs text-cyan-100 space-y-1">
                <div class="font-mono font-bold text-cyan-300 uppercase text-[11px]">
                  🔓 Solo Liquidación Interna RRHH
                </div>
                <p class="text-[11px] text-slate-300 leading-relaxed">
                  {{ esCostosItsCerrado
                    ? 'Este Report tiene EDP emitido y un ITS ya concluido por Contabilidad. Se actualizarán únicamente la liquidación RRHH y/o el Operador/Rigger en el Report (para Excel de Servicios/Remuneraciones) sin alterar el ITS sellado, el EDP ni enviar avisos al cliente.'
                    : 'Este Report ya está liquidado en EDP. Se certificará la liquidación interna RRHH y/o Operador/Rigger sincronizando al ITS abierto sin tocar el EDP ni enviar avisos al cliente.' }}
                </p>
              </div>

              <!-- Formulario PIN FES -->
              <form @submit.prevent="ejecutarValidacionConPin" class="bg-slate-900/80 border border-white/10 rounded-xl p-4 space-y-3">
                <div class="text-center">
                  <label class="block text-center text-xs font-bold text-cyan-300 uppercase tracking-wider mb-2">
                    Ingrese su PIN Secreto (4 Dígitos)
                  </label>
                  <span class="text-[10px] text-slate-500 block">Clave de 4 dígitos para certificar el documento</span>
                </div>

                <div class="flex justify-center items-center gap-2.5 pt-1">
                  <input
                    v-for="(digit, idx) in 4"
                    :key="idx"
                    :ref="el => setPinInputRef(el, idx)"
                    v-model="pinDigits[idx]"
                    type="password"
                    maxlength="1"
                    inputmode="numeric"
                    pattern="[0-9]*"
                    class="w-12 h-14 text-center text-2xl font-mono font-bold bg-[#050810] border-2 rounded-xl text-cyan-300 focus:outline-none transition-all shadow-inner"
                    :class="errorPin 
                      ? 'border-rose-500 focus:border-rose-400 focus:ring-2 focus:ring-rose-500/30' 
                      : 'border-white/20 focus:border-cyan-400 focus:ring-2 focus:ring-cyan-500/30'"
                    @input="onPinInput(idx, $event)"
                    @keydown="onPinKeydown(idx, $event)"
                    @paste="onPinPaste"
                  />
                </div>

                <!-- Error de PIN -->
                <div v-if="errorPin" class="text-center text-rose-400 text-xs font-semibold mt-2 flex items-center justify-center gap-1.5 animate-fadeIn">
                  <span>⚠️</span>
                  <span>{{ errorPin }}</span>
                </div>

                <!-- Botones Acción -->
                <div class="flex items-center gap-3 pt-3">
                  <button
                    @click="cerrarModalPin"
                    type="button"
                    class="flex-1 py-2.5 px-4 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors cursor-pointer border border-white/10"
                  >
                    Cancelar
                  </button>

                  <button
                    type="submit"
                    :disabled="pinCompleto.length !== 4 || validando"
                    class="flex-1 py-2.5 px-4 rounded-xl text-xs font-bold font-mono transition-all flex items-center justify-center gap-2 cursor-pointer shadow-lg disabled:opacity-50 disabled:cursor-not-allowed bg-cyan-600 hover:bg-cyan-500 text-white shadow-cyan-950/50"
                  >
                    <span v-if="validando">⏳ Certificando...</span>
                    <span v-else>{{ soloModoRrhh ? '🔐 Certificar RRHH (FES)' : '🔐 Firmar y Emitir PDF' }}</span>
                  </button>
                </div>
              </form>

              <!-- Cierre rápido PMO de viajes abiertos antes o al validar reporte -->
              <div v-if="esAutorizadoCerrarViajePmo && viajesAbiertosOT.length > 0" class="bg-cyan-950/30 border border-cyan-500/30 rounded-xl p-3 space-y-2 mt-3">
                <div class="text-[10.5px] font-mono font-bold text-cyan-300 uppercase">
                  🛰️ Viajes abiertos en la OT ({{ viajesAbiertosOT.length }})
                </div>
                <div
                  v-for="v in viajesAbiertosOT"
                  :key="'pin-viaje-ot-' + v.id_log_desplazamiento"
                  class="flex items-center justify-between gap-2 bg-black/40 border border-white/10 rounded-lg px-2.5 py-1.5 text-[10.5px] font-mono"
                >
                  <span class="text-slate-200 truncate">{{ v.tipo_trayecto || 'VIAJE' }} • {{ v.patente || 'S/P' }} ({{ v.estado_trayecto || v.estado_viaje }})</span>
                  <button
                    type="button"
                    @click="cerrarViajePmoDesdeReport(v)"
                    :disabled="cerrandoViajeId === v.id_log_desplazamiento"
                    class="px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[10px] shrink-0 cursor-pointer disabled:opacity-50"
                    title="Cerrar administrativamente este viaje pendiente desde Control de Gestión"
                  >
                    {{ cerrandoViajeId === v.id_log_desplazamiento ? '⏳...' : '✓ Cerrar Viaje (PMO)' }}
                  </button>
                </div>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </Teleport>

    <!-- MODAL LIGHTBOX FOTO COMPLETA -->
    <div 
      v-if="fotoGrandeUrl" 
      class="fixed inset-0 z-[120] flex items-center justify-center bg-black/95 p-4 cursor-pointer"
      @click="fotoGrandeUrl = null"
    >
      <div class="relative max-w-5xl max-h-[90vh]" @click.stop>
        <img :src="fotoGrandeUrl" alt="Foto Ampliada Horómetro" class="max-w-full max-h-[88vh] rounded-xl object-contain border border-white/20 shadow-2xl" />
        <button 
          @click="fotoGrandeUrl = null" 
          class="absolute -top-3 -right-3 bg-red-600 hover:bg-red-500 text-white rounded-full w-9 h-9 font-bold flex items-center justify-center border-2 border-white shadow-lg cursor-pointer"
        >
          ✕
        </button>
      </div>
    </div>

    <!-- Modal Confirmación de Anulación con Firma FES (SPEC-142 / P1-4) -->
    <div
      v-if="mostrarModalAnularFes"
      class="fixed inset-0 z-[10000] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
      @click.self="cerrarModalAnularFes"
    >
      <div class="bg-[#0b1021] border border-rose-500/40 rounded-2xl w-full max-w-md overflow-hidden shadow-2xl animate-fadeIn">
        <div class="bg-gradient-to-r from-rose-950/80 to-[#0b1021] border-b border-white/10 px-5 py-3.5 flex items-center justify-between">
          <div class="flex items-center gap-2 text-rose-300 font-mono font-bold text-xs uppercase tracking-wider">
            <span>🗑️</span>
            <span>Anular Report Diario con Firma FES</span>
          </div>
          <button type="button" @click="cerrarModalAnularFes" class="text-slate-400 hover:text-white cursor-pointer text-sm">✕</button>
        </div>

        <form @submit.prevent="ejecutarAnulacionConPin" class="p-5 space-y-4">
          <div class="bg-slate-900/80 border border-white/10 rounded-xl p-3 text-xs space-y-1 font-mono">
            <div class="flex justify-between">
              <span class="text-slate-400">Report ID / Día:</span>
              <strong class="text-amber-300">#{{ reportLocal?.id_reporte_avance }} · Día {{ reportLocal?.dia_correlativo || 1 }}</strong>
            </div>
            <div class="flex justify-between">
              <span class="text-slate-400">Fecha:</span>
              <strong class="text-white">{{ reportLocal?.fecha_reporte_iso || reportLocal?.fecha_reporte || '-' }}</strong>
            </div>
            <div class="flex justify-between">
              <span class="text-slate-400">{{ esValorFijo ? 'Modalidad Cobro:' : 'Horas Facturables:' }}</span>
              <strong class="text-cyan-300">{{ esValorFijo ? `${badgeModalidadNoHoraria} (Operadas: ${reportLocal?.horas_operadas ?? 0} hrs)` : `${reportLocal?.horas_facturables ?? 0} hrs` }}</strong>
            </div>
          </div>

          <div class="space-y-1.5">
            <label class="block text-[11px] font-mono font-bold uppercase text-slate-300">
              Motivo de Anulación (Obligatorio)
            </label>
            <textarea
              v-model="formAnularFes.motivo"
              rows="2"
              placeholder="Ej. Registro duplicado en faena para el mismo día"
              class="w-full bg-[#050810] border border-white/20 rounded-xl px-3 py-2 text-xs text-white focus:border-rose-400 focus:outline-none"
            ></textarea>
          </div>

          <div class="space-y-1.5">
            <label class="block text-[11px] font-mono font-bold uppercase text-cyan-300">
              PIN Firma Electrónica Simple (4 Dígitos)
            </label>
            <input
              v-model="formAnularFes.pin"
              type="password"
              maxlength="4"
              inputmode="numeric"
              placeholder="••••"
              class="w-full bg-[#050810] border border-white/20 rounded-xl px-3 py-2 text-center tracking-[0.8em] text-lg font-mono font-bold text-cyan-300 focus:border-cyan-400 focus:outline-none"
            />
          </div>

          <div v-if="errorAnularFes" class="text-xs text-rose-400 font-semibold bg-rose-950/40 border border-rose-500/30 rounded-lg px-3 py-2">
            ⚠️ {{ errorAnularFes }}
          </div>

          <div class="flex items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              @click="cerrarModalAnularFes"
              :disabled="anulandoReport"
              class="px-4 py-2 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-300 border border-white/10 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              :disabled="anulandoReport"
              class="px-4 py-2 rounded-xl text-xs font-bold font-mono bg-rose-600 hover:bg-rose-500 text-white cursor-pointer disabled:opacity-50"
            >
              {{ anulandoReport ? '⏳ Anulando...' : '🔐 Firmar FES y Anular' }}
            </button>
          </div>
        </form>
      </div>
    </div>
  </div>
</Teleport>
</template>

<script setup>
import { ref, reactive, computed, watch, nextTick, onBeforeUnmount } from 'vue'
import apiAxios from '../../services/api'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { resolverFotoUrl } from '@/utils/storage'

const props = defineProps({
  visible: {
    type: Boolean,
    default: false
  },
  report: {
    type: Object,
    default: () => ({})
  },
  apiUrl: {
    type: String,
    default: ''
  },
  readonly: {
    type: Boolean,
    default: false
  },
  modoEdicionInicial: {
    type: Boolean,
    default: true
  },
  soloRrhhForzado: {
    type: Boolean,
    default: false
  }
})

const emit = defineEmits(['close', 'report-validado', 'report-anulado'])

// Estado reactivo local del report
const reportLocal = ref({})
const obsValidacion = ref('')
const validando = ref(false)
const fotoGrandeUrl = ref(null)
const modoAjuste = ref(false)
const viajesProyectoOT = ref([])
const cerrandoViajeId = ref(null)

const esAutorizadoCerrarViajePmo = computed(() => {
  try {
    const uStr = localStorage.getItem('user') || localStorage.getItem('usuario') || localStorage.getItem('perfil')
    if (!uStr) return false
    const u = JSON.parse(uStr)
    if (Boolean(u.es_admin) || Boolean(u.isAdmin)) return true
    const idRol = Number(u.id_rol)
    if ([1, 6, 31, 32, 35].includes(idRol)) return true
    const email = String(u.email || '').toLowerCase()
    const emailsAuth = ['sgajardo', 'controlflota@', 'jponce@', 'logistica@', 'omar.ghiselini@']
    if (emailsAuth.some(e => email.includes(e))) return true
    const rolesArr = Array.isArray(u.roles) ? u.roles : []
    const rolesStr = [...rolesArr, u.name_rol, u.rol]
      .filter(Boolean)
      .map(r => String(r).toUpperCase())
      .join(' ')
    const tokensAuth = ['ADMIN', 'ADM_COM', 'COORD', 'GSP_PROG', 'GSP_APROB', 'CONTROL', 'GESTION', 'PMO', 'OPERAC', 'LOGIST', 'APROB']
    return tokensAuth.some(t => rolesStr.includes(t))
  } catch {
    return false
  }
})

const viajesAbiertosOT = computed(() => {
  return (viajesProyectoOT.value || []).filter(v => {
    const estTray = String(v?.estado_trayecto || '').toUpperCase()
    const estViaje = String(v?.estado_viaje || '').toUpperCase()
    return ['ASIGNADO', 'EN_RUTA'].includes(estTray) || ['ASIGNADO', 'EN_RUTA'].includes(estViaje)
  })
})

const cargarViajesProyectoOT = async (idProyecto) => {
  if (!idProyecto) {
    viajesProyectoOT.value = []
    return
  }
  try {
    const { data } = await apiAxios.get(`/operaciones/viaje/proyecto/${idProyecto}`)
    viajesProyectoOT.value = Array.isArray(data) ? data : (Array.isArray(data?.data) ? data.data : [])
  } catch (e) {
    console.warn('[ModalVisorReport] Error cargando viajes de la OT:', e)
  }
}

const cerrarViajePmoDesdeReport = async (viaje) => {
  if (!viaje?.id_log_desplazamiento) return
  if (!window.confirm(`¿Cerrar administrativamente este viaje pendiente (${viaje.tipo_trayecto || 'VIAJE'} • ${viaje.patente || 'S/P'}) desde Control de Gestión (PMO)?`)) {
    return
  }
  cerrandoViajeId.value = viaje.id_log_desplazamiento
  try {
    const { data } = await apiAxios.post(`/operaciones/viaje/cerrar-administrativo/${viaje.id_log_desplazamiento}`, {
      id_user: currentUserAnalista.value?.id_user,
      motivo: 'Cerrado administrativamente por Control de Gestión (PMO)'
    })
    if (data?.success !== false) {
      alert('✅ Viaje cerrado administrativamente por Control de Gestión (PMO).')
      await cargarViajesProyectoOT(reportLocal.value?.id_proyecto)
      emit('report-validado', reportLocal.value)
    } else {
      alert(`❌ No se pudo cerrar el viaje: ${data?.error || data?.message || 'Error desconocido'}`)
    }
  } catch (err) {
    console.error('Error cerrando viaje administrativamente (PMO):', err)
    alert('❌ Error al cerrar viaje: ' + (err.response?.data?.error || err.response?.data?.message || err.message))
  } finally {
    cerrandoViajeId.value = null
  }
}

// Control de despacho discrecional Opt-In al cliente (SPEC-140 v2.0 / REQ-1203)
const notifCliente = ref({
  enviar_email: false,
  enviar_whatsapp: false,
  email: '',
  telefono: ''
})

// Despacho manual diferido sobre Report ya validado (SPEC-140 v2.0)
const mostrarDespachoManual = ref(false)
const despachandoCliente = ref(false)
const despachoManual = ref({
  enviar_email: false,
  enviar_whatsapp: false,
  email: '',
  telefono: ''
})

const abrirDespachoManual = () => {
  const rep = reportLocal.value || {}
  const cliEmail = notifCliente.value.email || rep.cliente_email || rep.contacto_email || rep.proyecto_json?.crm_v1?.contacto_email || ''
  const cliTel = notifCliente.value.telefono || rep.cliente_telefono || rep.contacto_telefono || rep.proyecto_json?.crm_v1?.contacto_obj?.telefono || ''
  despachoManual.value = {
    enviar_email: false,
    enviar_whatsapp: false,
    email: cliEmail,
    telefono: cliTel
  }
  mostrarDespachoManual.value = !mostrarDespachoManual.value
}

const despacharCopiaClienteManual = async () => {
  if (!reportLocal.value?.id_reporte_avance) return
  if (!despachoManual.value.enviar_email && !despachoManual.value.enviar_whatsapp) {
    alert('Seleccione al menos un canal (Correo o WhatsApp) para despachar al cliente.')
    return
  }
  try {
    despachandoCliente.value = true
    const { data } = await apiAxios.post(`/operaciones/report/${reportLocal.value.id_reporte_avance}/despachar-cliente`, {
      enviar_email: despachoManual.value.enviar_email === true,
      enviar_whatsapp: despachoManual.value.enviar_whatsapp === true,
      cliente_email: despachoManual.value.email,
      cliente_telefono: despachoManual.value.telefono,
      id_user: currentUserAnalista.value.id_user || 10
    })
    if (data?.success) {
      const dm = data.despacho_mandante || data.data?.despacho_mandante || null
      if (!reportLocal.value.ajustes_analista) reportLocal.value.ajustes_analista = {}
      if (dm) {
        reportLocal.value.ajustes_analista.despacho_mandante = dm
      } else {
        const prev = reportLocal.value.ajustes_analista.despacho_mandante || {}
        reportLocal.value.ajustes_analista.despacho_mandante = {
          ...prev,
          ...(despachoManual.value.enviar_email ? { email: { exitoso: true, destinatarios: despachoManual.value.email } } : {}),
          ...(despachoManual.value.enviar_whatsapp ? { whatsapp: { exitoso: true, telefono: despachoManual.value.telefono } } : {})
        }
      }
      mostrarDespachoManual.value = false
      emit('report-validado', reportLocal.value)
      alert('✅ Copia oficial del Report Diario despachada al cliente mandante.')
    } else {
      alert(`⚠️ ${data?.error || data?.message || 'No se pudo completar el despacho al cliente.'}`)
    }
  } catch (err) {
    console.error('Error despachando copia al cliente:', err)
    alert('❌ Error al despachar al cliente: ' + (err.response?.data?.error || err.response?.data?.message || err.message))
  } finally {
    despachandoCliente.value = false
  }
}

// Folio Canónico Único (SPEC-088 INV-13)
const folioReportCanonico = computed(() => {
  if (reportLocal.value?.folio_report) return reportLocal.value.folio_report
  const ot = reportLocal.value?.codi_proyecto || ('OT-' + (reportLocal.value?.id_proyecto || ''))
  const dia = reportLocal.value?.dia_correlativo || 1
  return `REP-${ot}-D${dia}`
})

const extraerFechaYYYYMMDD = (rep) => {
  if (!rep) return ''
  if (rep.fecha_reporte_iso) return String(rep.fecha_reporte_iso).slice(0, 10)
  if (rep.fecha_reporte) return String(rep.fecha_reporte).slice(0, 10)
  return ''
}

const esLiquidadoEdp = computed(() => {
  return Boolean(reportLocal.value?.id_edp || reportLocal.value?.bloqueado_por_edp)
})

const esBloqueadoComercial = computed(() => esLiquidadoEdp.value || props.soloRrhhForzado)

// Doble Candado Independiente (SPEC-088 INV-14 / REQ-1268)
const esAutorizadoRrhhFes = computed(() => {
  try {
    const uStr = localStorage.getItem('user') || localStorage.getItem('usuario') || localStorage.getItem('perfil')
    if (!uStr) return false
    const u = JSON.parse(uStr)
    if (Boolean(u.es_admin) || Boolean(u.isAdmin)) return true
    const idRol = Number(u.id_rol)
    // Solo Admin (1) y GSP_APROB (32) + Control de Gestión (Yiara). Excluido GSP_PROG (31).
    if ([1, 32].includes(idRol)) return true
    if (String(u.email || '').trim().toLowerCase() === 'controlflota@arriendosanpablo.cl') return true
    const rolesArr = Array.isArray(u.roles) ? u.roles : []
    const rolesNorm = [...rolesArr, u.name_rol, u.rol]
      .filter(Boolean)
      .map(r => String(typeof r === 'object' ? (r.name_rol || r.rol || '') : r).trim().toUpperCase())
    return rolesNorm.some(r => ['ADMIN', 'ADMINISTRADOR', 'GSP_ADMIN', 'GSP_APROB'].includes(r))
  } catch {
    return false
  }
})

const esCostosItsCerrado = computed(() => {
  return Boolean(
    reportLocal.value?.bloqueado_costos_its ||
    ['CONCLUIDO', 'APROBADO', 'RECIBIDO_CONTABILIDAD'].includes(String(reportLocal.value?.estado_its || '').toUpperCase())
  )
})

const puedeEditarRrhh = computed(() => {
  return !props.readonly && (!esCostosItsCerrado.value || esAutorizadoRrhhFes.value)
})

const soloModoRrhh = computed(() => {
  return esBloqueadoComercial.value && puedeEditarRrhh.value
})

const puedeEditarTripulacionRrhh = computed(() => {
  return modoAjuste.value || soloModoRrhh.value
})

// Trazabilidad de despacho al mandante (SPEC-140 / REQ-1191)
const despachoMandanteInfo = computed(() => {
  const dm = reportLocal.value?.ajustes_analista?.despacho_mandante
  if (!dm) return null
  return {
    email_ok: dm.email?.exitoso === true,
    email_dest: dm.email?.destinatarios || '',
    wsp_ok: dm.whatsapp?.exitoso === true,
    wsp_dest: dm.whatsapp?.telefono || ''
  }
})

// Previsualización Oficial de PDF a pantalla completa (Estándar EDP / ITS)
const pdfPreviewTimestampReport = ref(Date.now())

const urlPdfPreviewIframe = computed(() => {
  const idReport = reportLocal.value?.id_reporte_avance
  if (!idReport) return null
  const baseApi = (apiAxios.defaults.baseURL || '').replace(/\/$/, '')
  return `${baseApi}/operaciones/report/${idReport}/pdf?t=${pdfPreviewTimestampReport.value}#navpanes=0&view=FitH`
})

// Referencia al mapa de la firma
const mapContainerRef = ref(null)
let leafletMap = null

const usuariosLista = ref([])
const flotaEquipos = ref([])

const cargarUsuariosOperativos = async () => {
  if (usuariosLista.value.length > 0) return
  try {
    const { data } = await apiAxios.get('/servicio/leanglobal/obtenerUsuarios')
    const raw = Array.isArray(data?.data) ? data.data : (Array.isArray(data) ? data : (data?.usuarios || []))
    usuariosLista.value = raw
      .filter(u => u && u.flag_activo !== false)
      .map(u => ({
        id_user: Number(u.id_user),
        nombre_completo: u.nombre_user || u.name_user || `${u.name_frst || u.user_name || ''} ${u.apellido_pat || u.user_lastname || ''}`.trim() || `Usuario #${u.id_user}`,
        cargo: u.json_data?.cargo || u.cargo || ''
      }))
  } catch (e) {
    console.warn('[ModalVisorReport] Error cargando usuarios:', e)
  }
}

const cargarFlotaEquipos = async () => {
  if (flotaEquipos.value.length > 0) return
  try {
    const { data } = await apiAxios.get('/tequ-equipos')
    const raw = Array.isArray(data?.data) ? data.data : (Array.isArray(data) ? data : [])
    flotaEquipos.value = raw
      .filter(e => e && e.id_equipo)
      .map(e => ({
        id_equipo: Number(e.id_equipo),
        patente: e.patente || 'S/P',
        modelo: e.modelo || e.nombre_modelo || '',
        marca: e.marca || e.nombre_marca || '',
        tipo_equipo: e.tipo_equipo || e.nombre_subcategoria || 'Grúa',
        estado: e.estado || ''
      }))
      .sort((a, b) => String(a.patente || '').localeCompare(String(b.patente || ''), 'es'))
  } catch (e) {
    console.warn('[ModalVisorReport] Error cargando flota:', e)
  }
}

const flotaEquiposOpciones = computed(() => {
  const list = Array.isArray(flotaEquipos.value) ? [...flotaEquipos.value] : []
  const currId = formAjustes.value.id_equipo
    ? Number(formAjustes.value.id_equipo)
    : (reportLocal.value?.id_equipo ? Number(reportLocal.value.id_equipo) : null)
  if (currId && !list.some(e => Number(e.id_equipo) === currId)) {
    list.unshift({
      id_equipo: currId,
      patente: reportLocal.value?.equipo_patente || `Equipo #${currId}`,
      modelo: reportLocal.value?.equipo_modelo || '',
      tipo_equipo: 'Grúa'
    })
  }
  return list
})

const usuariosOperativos = computed(() => usuariosLista.value)

const editandoFolioFisico = ref(false)
const guardandoFolioFisico = ref(false)

// Formulario de ajustes de lo reportado por operaciones
const formAjustes = ref({
  fecha_reporte: '',
  folio_fisico: '',
  id_equipo: null,
  hora_inicio: '08:00',
  hora_termino: '18:00',
  horas_colacion: 1.0,
  horometro_inicio: 0,
  horometro_termino: 0,
  odometro_inicio: 0,
  odometro_termino: 0,
  horometro_superestructura_ini: null,
  horometro_superestructura_fin: null,
  id_user_operador: null,
  id_user_rigger: null,
  horas_standby_cliente: 0,
  horas_standby_gsp: 0,
  motivo_standby: '',
  horas_facturables: null
})

// SPEC-106: Formulario de Liquidación Diaria de Personal y Viáticos (RRHH / Control de Gestión)
const formLiquidacionDia = ref({
  regimen: 'URBANO',
  distancia_km: 12,
  categoria_label: 'Camión Pluma / Grúa',
  hora_salida_bodega: '08:00',
  hora_llegada_obra: '08:00',
  horas_faena_pagar: 9,
  horas_flete_pagar: 0,
  horas_dobles_operador: 0,
  tarifa_sugerida: 5000,
  precio_unitario: 5000,
  monto_viatico_operador: 8000,
  horas_totales_rigger: 0,
  monto_viatico_rigger: 0,
  horas_manual: false,
  viatico_manual: false,
  horas_rigger_manual: false,
  viatico_rigger_manual: false
})

const calcularViaticoPorHorasFrontend = (horasTotales) => {
  const h = Math.floor(Number(horasTotales) || 0)
  if (h < 8) return 0
  return Math.min(18000, 7000 + (h - 8) * 1000)
}

const formatMiles = (val) => {
  const n = Math.round(Number(val) || 0)
  return n.toLocaleString('es-CL')
}

const inicializarLiquidacionDesdeReport = (rep) => {
  const liq = rep?.liquidacion_personal_dia || rep?.ajustes_analista?.liquidacion_personal_dia || {}
  const hFaena = liq.horas_faena_pagar !== undefined && liq.horas_faena_pagar !== null
    ? Number(liq.horas_faena_pagar)
    : Number((rep?.horas_facturables !== undefined && rep?.horas_facturables !== null && Number(rep.horas_facturables) > 0) ? rep.horas_facturables : (rep?.horas_operadas ?? 9))
  const hFlete = liq.horas_flete_pagar !== undefined && liq.horas_flete_pagar !== null
    ? Number(liq.horas_flete_pagar)
    : 0
  const hDobles = liq.horas_dobles_operador !== undefined && liq.horas_dobles_operador !== null
    ? Math.max(0, Number(liq.horas_dobles_operador))
    : 0
  const hTot = Number((hFaena + hFlete).toFixed(2))
  const tarSug = Number(liq.tarifa_sugerida || liq.precio_unitario || 5000)
  const precUnit = Number(liq.precio_unitario || tarSug || 5000)
  const viatSugOp = calcularViaticoPorHorasFrontend(hTot)
  const viatOp = liq.monto_viatico_operador !== undefined && liq.monto_viatico_operador !== null
    ? Number(liq.monto_viatico_operador)
    : viatSugOp
  const hRig = liq.horas_totales_rigger !== undefined && liq.horas_totales_rigger !== null
    ? Number(liq.horas_totales_rigger)
    : (rep?.id_user_rigger ? hTot : 0)
  const viatSugRig = calcularViaticoPorHorasFrontend(hRig)
  const viatRig = liq.monto_viatico_rigger !== undefined && liq.monto_viatico_rigger !== null
    ? Number(liq.monto_viatico_rigger)
    : (rep?.id_user_rigger ? viatSugRig : 0)

  formLiquidacionDia.value = {
    regimen: liq.regimen || 'URBANO',
    distancia_km: Number(liq.distancia_km || 12),
    categoria_label: liq.categoria_label || 'Tabulador Tonelaje',
    hora_salida_bodega: liq.hora_salida_bodega || formatHoraSimple(rep?.hora_inicio || rep?.fecha_inicio_servicio, '08:00'),
    hora_llegada_obra: liq.hora_llegada_obra || formatHoraSimple(rep?.hora_inicio || rep?.fecha_inicio_servicio, '08:00'),
    horas_faena_pagar: hFaena,
    horas_flete_pagar: hFlete,
    horas_dobles_operador: hDobles,
    tarifa_sugerida: tarSug,
    precio_unitario: precUnit,
    monto_viatico_operador: viatOp,
    horas_totales_rigger: hRig,
    monto_viatico_rigger: viatRig,
    horas_manual: false,
    viatico_manual: Boolean(liq.viatico_modificado),
    horas_rigger_manual: false,
    viatico_rigger_manual: Boolean(liq.viatico_rigger_modificado)
  }
}

const formatHoraSimple = (timestampStr, defaultVal = '08:00') => {
  if (!timestampStr) return defaultVal
  try {
    const s = String(timestampStr).trim()
    // Si ya viene formateado como HH:mm (ej. "08:00" o "18:00")
    if (/^\d{2}:\d{2}$/.test(s)) return s
    const d = new Date(s)
    if (isNaN(d.getTime())) return defaultVal
    return d.toLocaleTimeString('es-CL', {
      timeZone: 'America/Santiago',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    })
  } catch (e) {
    return defaultVal
  }
}

// REQ-1099: Estado para adjuntar documentos o fotos del día directamente desde el Visor Report
const mostrarFormAdjuntoDia = ref(false)
const archivoDocVisor = ref(null)
const tituloDocVisor = ref('')
const subiendoDocVisor = ref(false)
const inputArchivoDocVisorRef = ref(null)

// SPEC-098 v1.1.0 / REQ-1147: Estado reactivo de privacidad de fotos y anexos para PDF de cliente
const privacidadPdf = reactive({
  incluir_foto_inicio: false,
  incluir_foto_termino: false,
  docs_incluidos_pdf: []
})

const isDocIncluidoEnPdf = (idDoc) => {
  if (!idDoc) return false
  return privacidadPdf.docs_incluidos_pdf.map(Number).includes(Number(idDoc))
}

const toggleDocEnPdf = (idDoc, forceVal = null) => {
  if (!idDoc) return
  const numId = Number(idDoc)
  const idx = privacidadPdf.docs_incluidos_pdf.map(Number).indexOf(numId)
  const shouldInclude = forceVal !== null ? forceVal : idx < 0
  if (shouldInclude) {
    if (idx < 0) privacidadPdf.docs_incluidos_pdf.push(numId)
  } else {
    if (idx >= 0) privacidadPdf.docs_incluidos_pdf.splice(idx, 1)
  }
}

const inicializarPrivacidad = (rep) => {
  if (!rep) return
  const aj = typeof rep.ajustes_analista === 'string'
    ? (() => { try { return JSON.parse(rep.ajustes_analista) } catch (_) { return {} } })()
    : (rep.ajustes_analista || {})
  const priv = rep.privacidad_pdf || aj.privacidad_pdf || null
  if (priv) {
    privacidadPdf.incluir_foto_inicio = priv.incluir_foto_inicio === true
    privacidadPdf.incluir_foto_termino = priv.incluir_foto_termino === true
    privacidadPdf.docs_incluidos_pdf = Array.isArray(priv.docs_incluidos_pdf)
      ? [...priv.docs_incluidos_pdf].map(Number)
      : []
  } else {
    // Por defecto (INV-PRIV-01): Fotos internas de flota quedan excluidas
    privacidadPdf.incluir_foto_inicio = false
    privacidadPdf.incluir_foto_termino = false
    // Por omisión, si hay documentos anexos y no se ha configurado privacidad, incluir los existentes
    privacidadPdf.docs_incluidos_pdf = documentosDiaVisor.value.map(d => Number(d.id_doc)).filter(Boolean)
  }
}

const documentosDiaVisor = computed(() => {
  const lista = []
  const vistos = new Set()
  const docsDirectos = Array.isArray(reportLocal.value?.documentos_dia) ? reportLocal.value.documentos_dia : []
  const docsAjustes = Array.isArray(reportLocal.value?.ajustes_analista?.documentos_dia) ? reportLocal.value.ajustes_analista.documentos_dia : []
  for (const d of [...docsDirectos, ...docsAjustes]) {
    if (!d) continue
    const k = d.id_doc ? `id:${d.id_doc}` : `nm:${d.nombre_archivo || d.titulo}`
    if (!vistos.has(k)) {
      vistos.add(k)
      lista.push(d)
    }
  }
  return lista
})

const getUrlDocumentoVisor = (doc) => {
  if (!doc) return '#'
  const base = (apiAxios.defaults.baseURL || '').replace(/\/$/, '')
  if (doc.id_doc) return `${base}/v1/storage/view/${doc.id_doc}`
  if (doc.url_vista) return doc.url_vista.startsWith('http') ? doc.url_vista : `${base}${doc.url_vista.replace(/^\/api/, '')}`
  return '#'
}

const dispararSelectorDocumentoDia = () => {
  mostrarFormAdjuntoDia.value = true
  if (inputArchivoDocVisorRef.value) {
    inputArchivoDocVisorRef.value.value = ''
    inputArchivoDocVisorRef.value.click()
  }
}

const onCambioArchivoDocVisor = (e) => {
  const f = e.target?.files?.[0] || null
  archivoDocVisor.value = f
  if (f && !tituloDocVisor.value) {
    tituloDocVisor.value = f.name.replace(/\.[^/.]+$/, '')
  }
}

const cancelarAdjuntoDiaVisor = () => {
  mostrarFormAdjuntoDia.value = false
  archivoDocVisor.value = null
  tituloDocVisor.value = ''
}

const subirDocumentoDiaDesdeVisor = async () => {
  if (!archivoDocVisor.value || !reportLocal.value?.id_proyecto) return
  try {
    subiendoDocVisor.value = true
    const fechaIso = reportLocal.value.fecha_reporte_iso || (reportLocal.value.fecha_reporte ? String(reportLocal.value.fecha_reporte).slice(0, 10) : '')
    const fd = new FormData()
    fd.append('archivo', archivoDocVisor.value)
    fd.append('id_proyecto', reportLocal.value.id_proyecto)
    fd.append('id_equipo', reportLocal.value.id_equipo || 0)
    fd.append('fecha', fechaIso)
    fd.append('dia', reportLocal.value.dia_correlativo || 1)
    if (reportLocal.value.id_reporte_avance) {
      fd.append('id_reporte_avance', reportLocal.value.id_reporte_avance)
    }
    if (tituloDocVisor.value?.trim()) {
      fd.append('titulo', tituloDocVisor.value.trim())
    }

    const { data } = await apiAxios.post('/operaciones/control-vivo/adjuntar-documento-dia', fd, {
      headers: { 'Content-Type': 'multipart/form-data' }
    })

    if (data?.success && data.data?.documento) {
      const nuevoDoc = data.data.documento
      if (!Array.isArray(reportLocal.value.documentos_dia)) {
        reportLocal.value.documentos_dia = []
      }
      reportLocal.value.documentos_dia.push(nuevoDoc)
      if (nuevoDoc.id_doc) {
        const numDocId = Number(nuevoDoc.id_doc)
        if (numDocId && !privacidadPdf.docs_incluidos_pdf.map(Number).includes(numDocId)) {
          privacidadPdf.docs_incluidos_pdf.push(numDocId)
        }
      }
      // SPEC-088 §6.9: Nunca asignar el adjunto crudo a id_doc_pdf; invalidar a null para recompilación del PDF oficial con el anexo
      reportLocal.value.id_doc_pdf = null
      if (!reportLocal.value.ajustes_analista) reportLocal.value.ajustes_analista = {}
      reportLocal.value.ajustes_analista.evidencia_fisica_adjunta = true
      cancelarAdjuntoDiaVisor()
      emit('report-validado', reportLocal.value)
    }
  } catch (err) {
    console.error('Error adjuntando documento al día desde visor:', err)
    alert('❌ No se pudo adjuntar el documento: ' + (err.response?.data?.message || err.message))
  } finally {
    subiendoDocVisor.value = false
  }
}

const quitarDocumentoDiaDesdeVisor = async (doc) => {
  if (!doc?.id_doc || !reportLocal.value?.id_proyecto) return
  if (!confirm(`¿Quitar el documento "${doc.titulo || doc.nombre_archivo}" de este día?`)) return
  try {
    const fechaIso = reportLocal.value.fecha_reporte_iso || (reportLocal.value.fecha_reporte ? String(reportLocal.value.fecha_reporte).slice(0, 10) : '')
    await apiAxios.delete(`/operaciones/control-vivo/documento-dia/${doc.id_doc}`, {
      params: {
        id_proyecto: reportLocal.value.id_proyecto,
        fecha: fechaIso,
        id_reporte_avance: reportLocal.value.id_reporte_avance || ''
      }
    })
    if (Array.isArray(reportLocal.value.documentos_dia)) {
      reportLocal.value.documentos_dia = reportLocal.value.documentos_dia.filter(d => Number(d.id_doc) !== Number(doc.id_doc))
    }
    if (Array.isArray(reportLocal.value.ajustes_analista?.documentos_dia)) {
      reportLocal.value.ajustes_analista.documentos_dia = reportLocal.value.ajustes_analista.documentos_dia.filter(d => Number(d.id_doc) !== Number(doc.id_doc))
    }
    privacidadPdf.docs_incluidos_pdf = privacidadPdf.docs_incluidos_pdf.filter(x => Number(x) !== Number(doc.id_doc))
    reportLocal.value.id_doc_pdf = null
    emit('report-validado', reportLocal.value)
  } catch (err) {
    console.error('Error quitando documento desde visor:', err)
    alert('❌ No se pudo quitar el documento: ' + (err.response?.data?.message || err.message))
  }
}

watch(() => props.report, (newRep) => {
  if (newRep && Object.keys(newRep).length > 0) {
    reportLocal.value = JSON.parse(JSON.stringify(newRep))
    cancelarAdjuntoDiaVisor()
    
    const aj = typeof newRep.ajustes_analista === 'string'
      ? (() => { try { return JSON.parse(newRep.ajustes_analista) } catch (_) { return {} } })()
      : (newRep.ajustes_analista || {})
    const tieneAjuste = !!aj?.modificado
    const valAj = aj?.valores_ajustados || {}

    const hIni = tieneAjuste && valAj.hora_inicio
      ? valAj.hora_inicio
      : formatHoraSimple(newRep.hora_inicio || newRep.fecha_inicio_servicio, '08:00')
    const tieneTerminoReal = Boolean(
      (tieneAjuste && valAj.hora_termino) ||
      newRep.hora_termino ||
      newRep.fecha_termino_servicio
    )
    const hFin = tieneAjuste && valAj.hora_termino
      ? valAj.hora_termino
      : (tieneTerminoReal ? formatHoraSimple(newRep.hora_termino || newRep.fecha_termino_servicio, '18:00') : '')
    const col = Number(
      tieneAjuste && valAj.horas_colacion !== undefined
        ? valAj.horas_colacion
        : (newRep.horas_colacion !== undefined && newRep.horas_colacion !== null ? newRep.horas_colacion : 1.0)
    )
    const horoIni = Number(
      tieneAjuste && valAj.horometro_inicio !== undefined
        ? valAj.horometro_inicio
        : (newRep.horometro_inicio || 0)
    )
    const horoFin = Number(
      tieneAjuste && valAj.horometro_termino !== undefined
        ? valAj.horometro_termino
        : (newRep.horometro_termino || 0)
    )
    const odoIni = Number(
      tieneAjuste && valAj.odometro_inicio !== undefined
        ? valAj.odometro_inicio
        : (newRep.odometro_inicio || 0)
    )
    const odoFin = Number(
      tieneAjuste && valAj.odometro_termino !== undefined
        ? valAj.odometro_termino
        : (newRep.odometro_termino || 0)
    )
    const horoSuperIni = (tieneAjuste && valAj.horometro_superestructura_ini !== undefined)
      ? (valAj.horometro_superestructura_ini !== null && valAj.horometro_superestructura_ini !== '' ? Number(valAj.horometro_superestructura_ini) : null)
      : (newRep.horometro_superestructura_ini !== undefined && newRep.horometro_superestructura_ini !== null && newRep.horometro_superestructura_ini !== '' ? Number(newRep.horometro_superestructura_ini) : null)
    const horoSuperFin = (tieneAjuste && valAj.horometro_superestructura_fin !== undefined)
      ? (valAj.horometro_superestructura_fin !== null && valAj.horometro_superestructura_fin !== '' ? Number(valAj.horometro_superestructura_fin) : null)
      : (newRep.horometro_superestructura_fin !== undefined && newRep.horometro_superestructura_fin !== null && newRep.horometro_superestructura_fin !== '' ? Number(newRep.horometro_superestructura_fin) : null)
    const folioFisicoVal = String(
      (tieneAjuste && valAj.folio_fisico !== undefined ? valAj.folio_fisico : (newRep.folio_fisico || '')) || ''
    ).trim().toUpperCase().slice(0, 7)
    editandoFolioFisico.value = false
    // SPEC-088 INV-18 (SUP-20261230-02): Las columnas relacionales id_user_operador / id_user_rigger son SSOT único
    const opId = newRep.id_user_operador !== undefined && newRep.id_user_operador !== null
      ? Number(newRep.id_user_operador)
      : (tieneAjuste && valAj.id_user_operador !== undefined && valAj.id_user_operador !== null
          ? Number(valAj.id_user_operador)
          : null)
    const rigId = newRep.id_user_rigger !== undefined
      ? (newRep.id_user_rigger ? Number(newRep.id_user_rigger) : null)
      : (tieneAjuste && valAj.id_user_rigger !== undefined
          ? (valAj.id_user_rigger ? Number(valAj.id_user_rigger) : null)
          : null)
    const eqId = tieneAjuste && valAj.id_equipo !== undefined
      ? (valAj.id_equipo ? Number(valAj.id_equipo) : null)
      : (newRep.id_equipo ? Number(newRep.id_equipo) : null)
    const sbCli = Number(
      tieneAjuste && valAj.horas_standby_cliente !== undefined
        ? valAj.horas_standby_cliente
        : (newRep.horas_standby_cliente || 0)
    )
    const sbGsp = Number(
      tieneAjuste && valAj.horas_standby_gsp !== undefined
        ? valAj.horas_standby_gsp
        : (newRep.horas_standby_gsp || 0)
    )
    const motSb = tieneAjuste && valAj.motivo_standby !== undefined
      ? valAj.motivo_standby
      : (newRep.motivo_standby || '')
    const valHFact = tieneAjuste && valAj.horas_facturables !== undefined && valAj.horas_facturables !== null
      ? Number(valAj.horas_facturables)
      : (newRep.horas_facturables !== undefined && newRep.horas_facturables !== null ? Number(newRep.horas_facturables) : null)
    const valObsCli = tieneAjuste && valAj.observaciones_cliente !== undefined
      ? valAj.observaciones_cliente
      : (newRep.observaciones_cliente || newRep.ajustes_analista?.observaciones_cliente || '')

    formAjustes.value = {
      fecha_reporte: extraerFechaYYYYMMDD(newRep),
      folio_fisico: folioFisicoVal,
      id_equipo: eqId,
      hora_inicio: hIni,
      hora_termino: hFin,
      horas_colacion: col,
      horometro_inicio: horoIni,
      horometro_termino: horoFin,
      odometro_inicio: odoIni,
      odometro_termino: odoFin,
      horometro_superestructura_ini: horoSuperIni,
      horometro_superestructura_fin: horoSuperFin,
      id_user_operador: opId,
      id_user_rigger: rigId,
      horas_standby_cliente: sbCli,
      horas_standby_gsp: sbGsp,
      motivo_standby: motSb,
      horas_facturables: valHFact,
      observaciones_cliente: valObsCli
    }

    // Prefill de contacto mandante desde preventa (SPEC-140 v2.0 Opt-In Estricto: siempre false por defecto)
    const cliEmail = newRep.cliente_email || newRep.contacto_email || newRep.proyecto_json?.crm_v1?.contacto_email || ''
    const cliTel = newRep.cliente_telefono || newRep.contacto_telefono || newRep.proyecto_json?.crm_v1?.contacto_obj?.telefono || ''
    notifCliente.value = {
      enviar_email: false,
      enviar_whatsapp: false,
      email: cliEmail,
      telefono: cliTel
    }
    mostrarDespachoManual.value = false

    obsValidacion.value = newRep.obs_validador || ''
    modoAjuste.value = !props.readonly && props.modoEdicionInicial && !(Boolean(newRep.id_edp || newRep.bloqueado_por_edp) || props.soloRrhhForzado)

    inicializarLiquidacionDesdeReport(newRep)
    inicializarPrivacidad(newRep)
    cargarUsuariosOperativos()
    cargarFlotaEquipos()
    cargarViajesProyectoOT(newRep.id_proyecto)

    // Inicializar mapa de firma
    nextTick(() => {
      setTimeout(inicializarMapaFirma, 150)
    })
  }
}, { immediate: true })

watch(() => props.visible, (val) => {
  if (val) {
    if (reportLocal.value) {
      inicializarPrivacidad(reportLocal.value)
    }
    if (props.readonly || esBloqueadoComercial.value) {
      modoAjuste.value = false
    } else if (props.modoEdicionInicial) {
      modoAjuste.value = true
    }
    if (!props.readonly) {
      cargarUsuariosOperativos()
      if (!esBloqueadoComercial.value) {
        cargarFlotaEquipos()
      }
    }
    if (reportLocal.value?.id_proyecto) {
      cargarViajesProyectoOT(reportLocal.value.id_proyecto)
    }
    nextTick(() => {
      setTimeout(inicializarMapaFirma, 200)
    })
  } else {
    destruirMapa()
  }
})

const tieneCoordenadasGPS = computed(() => {
  const lat = parseFloat(reportLocal.value?.latitud_inicio_servicio)
  const lng = parseFloat(reportLocal.value?.longitud_inicio_servicio)
  return !isNaN(lat) && !isNaN(lng) && lat !== 0 && lng !== 0
})

const googleMapsUrl = computed(() => {
  if (!tieneCoordenadasGPS.value) return '#'
  const lat = reportLocal.value.latitud_inicio_servicio
  const lng = reportLocal.value.longitud_inicio_servicio
  return `https://www.google.com/maps?q=${lat},${lng}`
})

const inicializarMapaFirma = () => {
  if (!mapContainerRef.value || !tieneCoordenadasGPS.value) return

  const lat = parseFloat(reportLocal.value.latitud_inicio_servicio)
  const lng = parseFloat(reportLocal.value.longitud_inicio_servicio)
  const acc = parseFloat(reportLocal.value.accuracy_firma || 15)

  if (leafletMap) {
    leafletMap.remove()
    leafletMap = null
  }

  try {
    leafletMap = L.map(mapContainerRef.value, {
      zoomControl: false,
      attributionControl: false,
      dragging: true,
      scrollWheelZoom: false
    }).setView([lat, lng], 15)

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19
    }).addTo(leafletMap)

    // Marcador de punto de firma
    const marker = L.circleMarker([lat, lng], {
      radius: 8,
      fillColor: '#f59e0b',
      color: '#ffffff',
      weight: 2,
      opacity: 1,
      fillOpacity: 0.95
    }).addTo(leafletMap)

    marker.bindPopup(`
      <div style="font-size:11px; font-family:sans-serif;">
        <strong>Sello Firma Mandante</strong><br>
        ${reportLocal.value.cliente_nombre || 'Supervisor Mandante'}<br>
        Precisión GPS: ±${acc.toFixed(0)}m
      </div>
    `)

    // Círculo de precisión
    L.circle([lat, lng], {
      radius: Math.min(80, Math.max(10, acc)),
      fillColor: '#3b82f6',
      fillOpacity: 0.2,
      color: '#3b82f6',
      weight: 1
    }).addTo(leafletMap)

    setTimeout(() => {
      if (leafletMap) leafletMap.invalidateSize()
    }, 250)
  } catch (err) {
    console.warn('[ModalVisorReport] Error al inicializar mapa Leaflet:', err)
  }
}

const destruirMapa = () => {
  if (leafletMap) {
    leafletMap.remove()
    leafletMap = null
  }
}

onBeforeUnmount(() => {
  destruirMapa()
})

const toggleModoEdicion = () => {
  if (esBloqueadoComercial.value) {
    if (props.soloRrhhForzado && !esLiquidadoEdp.value) {
      alert("Esta OT se encuentra archivada en Biblioteca REF. Los datos de terreno y comerciales están bloqueados; solo se permiten ajustes RRHH (Sección 3 y Operador/Rigger) con PIN FES.")
    } else {
      alert("Este reporte se encuentra liquidado en un Estado de Pago y no puede ser modificado. Para editarlo, anule el borrador del EDP en Control de Gestión.")
    }
    modoAjuste.value = false
    return
  }
  if (props.readonly) {
    modoAjuste.value = false
    return
  }
  modoAjuste.value = !modoAjuste.value
  if (modoAjuste.value && !obsValidacion.value) {
    obsValidacion.value = 'Ajustes de tiempos y telemetría por Control de Gestión'
  }
}

const restablecerAjustes = () => {
  if (reportLocal.value) {
    const origHFact = reportLocal.value?.ajustes_analista?.valores_originales?.horas_facturables ?? reportLocal.value?.horas_operadas ?? null
    const origObsCli = reportLocal.value?.ajustes_analista?.valores_originales?.observaciones_cliente ?? reportLocal.value?.observaciones_cliente ?? ''
    formAjustes.value = {
      fecha_reporte: extraerFechaYYYYMMDD(reportLocal.value),
      folio_fisico: String(reportLocal.value.folio_fisico || '').trim().toUpperCase().slice(0, 7),
      id_equipo: reportLocal.value.id_equipo ? Number(reportLocal.value.id_equipo) : null,
      hora_inicio: formatHoraSimple(reportLocal.value.fecha_inicio_servicio, '08:00'),
      hora_termino: formatHoraSimple(reportLocal.value.fecha_termino_servicio, '18:00'),
      horas_colacion: Number(reportLocal.value.horas_colacion !== undefined && reportLocal.value.horas_colacion !== null ? reportLocal.value.horas_colacion : 1.0),
      horometro_inicio: Number(reportLocal.value.horometro_inicio || 0),
      horometro_termino: Number(reportLocal.value.horometro_termino || 0),
      odometro_inicio: Number(reportLocal.value.odometro_inicio || 0),
      odometro_termino: Number(reportLocal.value.odometro_termino || 0),
      horometro_superestructura_ini: reportLocal.value.horometro_superestructura_ini !== undefined && reportLocal.value.horometro_superestructura_ini !== null && reportLocal.value.horometro_superestructura_ini !== '' ? Number(reportLocal.value.horometro_superestructura_ini) : null,
      horometro_superestructura_fin: reportLocal.value.horometro_superestructura_fin !== undefined && reportLocal.value.horometro_superestructura_fin !== null && reportLocal.value.horometro_superestructura_fin !== '' ? Number(reportLocal.value.horometro_superestructura_fin) : null,
      id_user_operador: reportLocal.value.id_user_operador ? Number(reportLocal.value.id_user_operador) : null,
      id_user_rigger: reportLocal.value.id_user_rigger ? Number(reportLocal.value.id_user_rigger) : null,
      horas_standby_cliente: Number(reportLocal.value.horas_standby_cliente || 0),
      horas_standby_gsp: Number(reportLocal.value.horas_standby_gsp || 0),
      motivo_standby: reportLocal.value.motivo_standby || '',
      horas_facturables: origHFact !== null ? Number(origHFact) : null,
      observaciones_cliente: origObsCli
    }
    inicializarLiquidacionDesdeReport(reportLocal.value)
  }
}

const equipoMostrado = computed(() => {
  if (formAjustes.value.id_equipo && flotaEquipos.value.length > 0) {
    const found = flotaEquipos.value.find(e => Number(e.id_equipo) === Number(formAjustes.value.id_equipo))
    if (found) {
      return {
        patente: found.patente || 'N/A',
        modelo: found.modelo || found.tipo_equipo || ''
      }
    }
  }
  return {
    patente: reportLocal.value?.ajustes_analista?.valores_ajustados?.equipo_patente || reportLocal.value?.equipo_patente || 'N/A',
    modelo: reportLocal.value?.ajustes_analista?.valores_ajustados?.equipo_modelo || reportLocal.value?.equipo_modelo || ''
  }
})

const nombreOperadorMostrado = computed(() => {
  if (formAjustes.value.id_user_operador && usuariosLista.value.length > 0) {
    const found = usuariosLista.value.find(u => Number(u.id_user) === Number(formAjustes.value.id_user_operador))
    if (found) return found.nombre_completo
  }
  return reportLocal.value?.ajustes_analista?.valores_ajustados?.operador_nombre || reportLocal.value?.operador_nombre || 'N/A'
})

const nombreRiggerMostrado = computed(() => {
  if (formAjustes.value.id_user_rigger && usuariosLista.value.length > 0) {
    const found = usuariosLista.value.find(u => Number(u.id_user) === Number(formAjustes.value.id_user_rigger))
    if (found) return found.nombre_completo
  }
  return reportLocal.value?.ajustes_analista?.valores_ajustados?.rigger_nombre || reportLocal.value?.rigger_nombre || 'S/R'
})

const abrirFotoGrande = (url) => {
  if (url) {
    fotoGrandeUrl.value = resolverFotoUrl(url)
  }
}

const tieneFotos = computed(() => {
  return !!(reportLocal.value?.foto_tablero_inicio || reportLocal.value?.foto_tablero_termino || reportLocal.value?.foto_horometro)
})

const esValidado = computed(() => {
  return reportLocal.value?.estado_reporte === 'VALIDADO_ANALISTA'
})

const esCruceMedianoche = computed(() => {
  const hIni = formAjustes.value.hora_inicio
  const hFin = formAjustes.value.hora_termino
  if (!hIni || !hFin) return false
  const [h1, m1] = hIni.split(':').map(Number)
  const [h2, m2] = hFin.split(':').map(Number)
  if (isNaN(h1) || isNaN(m1) || isNaN(h2) || isNaN(m2)) return false
  return (h2 * 60 + m2) < (h1 * 60 + m1)
})

// Horas reportadas en obra (Inicio Obra -> Término Obra - Colación)
const horasReportadasObra = computed(() => {
  const hIni = formAjustes.value.hora_inicio
  const hFin = formAjustes.value.hora_termino
  if (!hIni || !hFin) return 0
  const [h1, m1] = hIni.split(':').map(Number)
  const [h2, m2] = hFin.split(':').map(Number)
  if (isNaN(h1) || isNaN(m1) || isNaN(h2) || isNaN(m2)) return 0
  let minutos = (h2 * 60 + m2) - (h1 * 60 + m1)
  if (minutos < 0) minutos += 24 * 60
  const dur = Number((minutos / 60).toFixed(1))
  const col = Number(formAjustes.value.horas_colacion ?? 0)
  return Number(Math.max(0, dur - col).toFixed(1))
})

// Cálculo de duración computable al cliente:
// - Política Urbana: desde Salida de Base hasta Término en Obra
// - Política Rural: desde Inicio en Obra hasta Término en Obra
const duracionFaena = computed(() => {
  const hIni = (formLiquidacionDia.value.regimen === 'URBANO' && formLiquidacionDia.value.hora_salida_bodega)
    ? formLiquidacionDia.value.hora_salida_bodega
    : formAjustes.value.hora_inicio
  const hFin = formAjustes.value.hora_termino
  if (!hIni || !hFin) return 0
  const [h1, m1] = hIni.split(':').map(Number)
  const [h2, m2] = hFin.split(':').map(Number)
  if (isNaN(h1) || isNaN(m1) || isNaN(h2) || isNaN(m2)) return 0
  let minutos = (h2 * 60 + m2) - (h1 * 60 + m1)
  if (minutos < 0) minutos += 24 * 60
  return Number((minutos / 60).toFixed(1))
})

// Horas Netas Computables al Mandante: Faena - Colación - Standby GSP (Spec 84)
const horasComputablesCliente = computed(() => {
  const dur = duracionFaena.value
  const col = Number(formAjustes.value.horas_colacion ?? 0)
  const sbGsp = Number(formAjustes.value.horas_standby_gsp ?? 0)
  return Number(Math.max(0, dur - col - sbGsp).toFixed(1))
})

// Horas de Operación Real de Izaje: Horas Netas - Standby Cliente
const horasOperacionReal = computed(() => {
  const comp = horasComputablesCliente.value
  const sbCli = Number(formAjustes.value.horas_standby_cliente ?? 0)
  return Number(Math.max(0, comp - sbCli).toFixed(1))
})

// Alias para interfaces y payload de validación
const horasEfectivasCalculadas = computed(() => {
  return horasOperacionReal.value
})

// Validar si el servicio contempla Rigger asignado
const tieneRigger = computed(() => {
  if (formAjustes.value.id_user_rigger) return true
  const rig = reportLocal.value?.rigger_nombre
  if (!rig) return false
  const rigTrim = String(rig).trim().toUpperCase()
  return rigTrim !== '' && rigTrim !== 'S/R' && rigTrim !== 'RIGGER' && rigTrim !== 'NULL' && rigTrim !== 'UNDEFINED'
})

const unidadCobroNorm = computed(() => {
  return String(reportLocal.value?.unidad_cobro || '').trim().toUpperCase()
})

const esValorFijoDiario = computed(() => {
  const u = unidadCobroNorm.value
  return u === 'VALOR_FIJO_DIARIO' || (u.includes('FIJO') && u.includes('DIAR')) || u === 'DIARIO'
})

const esValorFijoMensual = computed(() => {
  const u = unidadCobroNorm.value
  return u === 'VALOR_FIJO_MENSUAL' || (u.includes('FIJO') && u.includes('MENS'))
})

const esHoraEfectiva = computed(() => {
  const u = unidadCobroNorm.value
  return u === 'HORA_EFECTIVA' || (u.includes('HORA') && u.includes('EFECTIVA'))
})

const esValorFijo = computed(() => {
  const u = unidadCobroNorm.value
  return esValorFijoDiario.value || esValorFijoMensual.value || u === 'VALOR_FIJO' || u.includes('FIJO') || u.includes('GLOBAL') || u.includes('SUMA_ALZADA') || u.includes('ALZADA')
})

const esModalidadMensualHoras = computed(() => {
  if (esValorFijo.value) return false
  const u = unidadCobroNorm.value
  return u === 'HRS_MES' || u === 'HRS_MES_MIN' || u.includes('MES')
})

const badgeModalidadNoHoraria = computed(() => {
  if (esValorFijoDiario.value) return 'Valor Fijo Diario (1 jornada)'
  if (esValorFijoMensual.value) return 'Valor Fijo Mensual'
  if (esValorFijo.value) return 'Valor Fijo'
  return ''
})

// Base mínima contractual (REQ-1109 / SPEC-088 INV-9 / REQ-1258: preserva 0 en Valor Fijo, Hora Efectiva y Bolsa Mensual)
const baseMinima = computed(() => {
  if (esValorFijo.value || esHoraEfectiva.value || esModalidadMensualHoras.value) return 0
  const raw = reportLocal.value?.horas_minimas ?? reportLocal.value?.horas_minimas_pactadas
  if (raw !== undefined && raw !== null && String(raw).trim() !== '' && !Number.isNaN(Number(raw))) {
    return Number(raw)
  }
  return 8.0
})

const baseMinimaTexto = computed(() => {
  if (esValorFijo.value) return badgeModalidadNoHoraria.value
  if (esHoraEfectiva.value) return 'Hora Efectiva (0 hrs)'
  return `${baseMinima.value} hrs`
})

const subtextoBaseMinima = computed(() => {
  if (esValorFijoDiario.value) return 'Tarifa diaria (1 jornada)'
  if (esValorFijoMensual.value) return 'Canon mensual OT'
  if (esValorFijo.value) return 'Suma Alzada OT'
  if (esHoraEfectiva.value) return 'Sin piso mínimo'
  if (baseMinima.value === 0) return 'Modalidad Mensual'
  return 'Piso mínimo día'
})

// Horas a facturar: Permite override manual en modoAjuste (incluyendo 0 explícito) o cálculo automático Math.max(Base Mínima, Horas Computables al Mandante)
const horasFacturablesCalculadas = computed(() => {
  if (esValorFijo.value) return 0
  if (modoAjuste.value && formAjustes.value.horas_facturables !== null && formAjustes.value.horas_facturables !== undefined && String(formAjustes.value.horas_facturables).trim() !== '') {
    const manual = Number(formAjustes.value.horas_facturables)
    if (Number.isFinite(manual) && manual >= 0) return manual
  }
  const ajHFact = reportLocal.value?.ajustes_analista?.valores_ajustados?.horas_facturables ?? reportLocal.value?.horas_facturables
  if (ajHFact !== undefined && ajHFact !== null && String(ajHFact).trim() !== '') {
    const numAj = Number(ajHFact)
    if (Number.isFinite(numAj) && numAj >= 0) return Number(numAj.toFixed(1))
  }
  const comp = horasComputablesCliente.value
  const base = baseMinima.value
  return Number((base > 0 ? Math.max(base, comp) : comp).toFixed(1))
})

// Sobretiempo: Math.max(0, Horas Computables al Mandante - Base Mínima) (0 en Valor Fijo, Hora Efectiva y Mensual)
const sobretiempoCalculado = computed(() => {
  if (esValorFijo.value || esHoraEfectiva.value) return 0
  const comp = horasComputablesCliente.value
  const base = baseMinima.value
  if (base <= 0) return 0
  const st = comp - base
  return st > 0 ? Number(st.toFixed(1)) : 0
})

// Delta Horómetro
const deltaHorometroCalculado = computed(() => {
  const ini = Number(formAjustes.value.horometro_inicio) || 0
  const fin = Number(formAjustes.value.horometro_termino) || 0
  if (fin >= ini && ini > 0) {
    return (fin - ini).toFixed(1)
  }
  return '0.0'
})

// Delta Odómetro
const deltaOdometroCalculado = computed(() => {
  const ini = Number(formAjustes.value.odometro_inicio) || 0
  const fin = Number(formAjustes.value.odometro_termino) || 0
  if (fin >= ini && ini > 0) {
    return (fin - ini).toFixed(0)
  }
  return '0'
})

// Delta Horómetro de Superestructura
const deltaHorometroSuperestructuraCalculado = computed(() => {
  const rawIni = formAjustes.value.horometro_superestructura_ini
  const rawFin = formAjustes.value.horometro_superestructura_fin
  if (rawIni === null || rawIni === undefined || rawIni === '' || rawFin === null || rawFin === undefined || rawFin === '') {
    return '0.0'
  }
  const ini = Number(rawIni)
  const fin = Number(rawFin)
  if (Number.isFinite(ini) && Number.isFinite(fin) && fin >= ini) {
    return (fin - ini).toFixed(1)
  }
  return '0.0'
})

const esDeltaHorometroAnomalo = computed(() => {
  const delta = Number(deltaHorometroCalculado.value || 0)
  const ef = Number(horasEfectivasCalculadas.value || 0)
  return delta > Math.max(20, ef + 4)
})

// Detección reactiva de qué campos modificó el analista respecto a lo reportado
const esFechaModificada = computed(() => {
  if (!reportLocal.value) return false
  const orig = extraerFechaYYYYMMDD(reportLocal.value)
  const curr = String(formAjustes.value.fecha_reporte || '').slice(0, 10)
  return Boolean(curr && orig && curr !== orig)
})

const esHorarioModificado = computed(() => {
  if (!reportLocal.value) return false
  const origIni = formatHoraSimple(reportLocal.value.fecha_inicio_servicio, '08:00')
  const origFin = formatHoraSimple(reportLocal.value.fecha_termino_servicio, '18:00')
  return formAjustes.value.hora_inicio !== origIni || formAjustes.value.hora_termino !== origFin
})

const esColacionModificada = computed(() => {
  if (!reportLocal.value) return false
  const orig = Number(reportLocal.value.horas_colacion !== undefined && reportLocal.value.horas_colacion !== null ? reportLocal.value.horas_colacion : 1.0)
  return Math.abs(Number(formAjustes.value.horas_colacion) - orig) > 0.01
})

const esHorometroModificado = computed(() => {
  if (!reportLocal.value) return false
  const origIni = Number(reportLocal.value.horometro_inicio || 0)
  const origFin = Number(reportLocal.value.horometro_termino || 0)
  return Math.abs(Number(formAjustes.value.horometro_inicio) - origIni) > 0.01 || Math.abs(Number(formAjustes.value.horometro_termino) - origFin) > 0.01
})

const esOdometroModificado = computed(() => {
  if (!reportLocal.value) return false
  const origIni = Number(reportLocal.value.odometro_inicio || 0)
  const origFin = Number(reportLocal.value.odometro_termino || 0)
  return Math.abs(Number(formAjustes.value.odometro_inicio) - origIni) > 0.1 || Math.abs(Number(formAjustes.value.odometro_termino) - origFin) > 0.1
})

const esHorometroSuperestructuraModificado = computed(() => {
  if (!reportLocal.value) return false
  const origIni = reportLocal.value.horometro_superestructura_ini !== null && reportLocal.value.horometro_superestructura_ini !== undefined && reportLocal.value.horometro_superestructura_ini !== ''
    ? Number(reportLocal.value.horometro_superestructura_ini) : null
  const origFin = reportLocal.value.horometro_superestructura_fin !== null && reportLocal.value.horometro_superestructura_fin !== undefined && reportLocal.value.horometro_superestructura_fin !== ''
    ? Number(reportLocal.value.horometro_superestructura_fin) : null
  const currIni = formAjustes.value.horometro_superestructura_ini !== null && formAjustes.value.horometro_superestructura_ini !== undefined && formAjustes.value.horometro_superestructura_ini !== ''
    ? Number(formAjustes.value.horometro_superestructura_ini) : null
  const currFin = formAjustes.value.horometro_superestructura_fin !== null && formAjustes.value.horometro_superestructura_fin !== undefined && formAjustes.value.horometro_superestructura_fin !== ''
    ? Number(formAjustes.value.horometro_superestructura_fin) : null
  return origIni !== currIni || origFin !== currFin
})

const esFolioFisicoModificado = computed(() => {
  if (!reportLocal.value) return false
  const orig = String(reportLocal.value.folio_fisico || '').trim().toUpperCase()
  const curr = String(formAjustes.value.folio_fisico || '').trim().toUpperCase()
  return orig !== curr
})

const esOperadorModificado = computed(() => {
  if (!reportLocal.value) return false
  const orig = reportLocal.value.id_user_operador ? Number(reportLocal.value.id_user_operador) : null
  const curr = formAjustes.value.id_user_operador ? Number(formAjustes.value.id_user_operador) : null
  return curr !== orig
})

const esEquipoModificado = computed(() => {
  if (!reportLocal.value) return false
  const orig = reportLocal.value.id_equipo ? Number(reportLocal.value.id_equipo) : null
  const curr = formAjustes.value.id_equipo ? Number(formAjustes.value.id_equipo) : null
  return Boolean(curr && curr !== orig)
})

const esRiggerModificado = computed(() => {
  if (!reportLocal.value) return false
  const orig = reportLocal.value.id_user_rigger ? Number(reportLocal.value.id_user_rigger) : null
  const curr = formAjustes.value.id_user_rigger ? Number(formAjustes.value.id_user_rigger) : null
  return curr !== orig
})

const esHorasOperadasModificadas = computed(() => {
  if (!reportLocal.value) return false
  const orig = Number(reportLocal.value.horas_operadas || 0)
  return Math.abs(Number(horasEfectivasCalculadas.value) - orig) > 0.01
})

const esHorasFacturablesModificadas = computed(() => {
  if (!reportLocal.value || esValorFijo.value) return false
  const orig = Number(
    reportLocal.value.ajustes_analista?.valores_originales?.horas_facturables ??
    reportLocal.value.horas_operadas ??
    reportLocal.value.horas_facturables ?? 0
  )
  return Math.abs(Number(horasFacturablesCalculadas.value) - orig) > 0.01
})

const esStandbyModificado = computed(() => {
  if (!reportLocal.value) return false
  const origCli = Number(reportLocal.value.horas_standby_cliente || 0)
  const origGsp = Number(reportLocal.value.horas_standby_gsp || 0)
  const origMot = String(reportLocal.value.motivo_standby || '').trim()
  return Math.abs(Number(formAjustes.value.horas_standby_cliente || 0) - origCli) > 0.01 ||
         Math.abs(Number(formAjustes.value.horas_standby_gsp || 0) - origGsp) > 0.01 ||
         String(formAjustes.value.motivo_standby || '').trim() !== origMot
})

// El analista modifica: Operador, Rigger, Horario Faena, Colación, Horómetro, Odómetro, Standby o Liquidación Personal
const horasTotalesLiqOperador = computed(() => {
  const hFaena = Number(formLiquidacionDia.value.horas_faena_pagar || 0)
  const hFlete = Number(formLiquidacionDia.value.horas_flete_pagar || 0)
  return Number((hFaena + hFlete).toFixed(2))
})

const subtotalHoraOperadorLiq = computed(() => {
  const hDobles = Math.max(0, Number(formLiquidacionDia.value.horas_dobles_operador || 0))
  return Math.round((horasTotalesLiqOperador.value + hDobles) * Number(formLiquidacionDia.value.precio_unitario || 0))
})

const viaticoSugeridoOperador = computed(() => {
  return calcularViaticoPorHorasFrontend(horasTotalesLiqOperador.value)
})

const viaticoSugeridoRigger = computed(() => {
  if (!tieneRigger.value) return 0
  return calcularViaticoPorHorasFrontend(formLiquidacionDia.value.horas_totales_rigger)
})

const totalViaticosDiaLiq = computed(() => {
  const vOp = Number(formLiquidacionDia.value.monto_viatico_operador || 0)
  const vRig = tieneRigger.value ? Number(formLiquidacionDia.value.monto_viatico_rigger || 0) : 0
  return Math.round(vOp + vRig)
})

const onCambioHorasLiq = () => {
  formLiquidacionDia.value.horas_manual = true
  if (!formLiquidacionDia.value.viatico_manual) {
    formLiquidacionDia.value.monto_viatico_operador = calcularViaticoPorHorasFrontend(horasTotalesLiqOperador.value)
  }
  if (tieneRigger.value && !formLiquidacionDia.value.horas_rigger_manual) {
    formLiquidacionDia.value.horas_totales_rigger = horasTotalesLiqOperador.value
    if (!formLiquidacionDia.value.viatico_rigger_manual) {
      formLiquidacionDia.value.monto_viatico_rigger = calcularViaticoPorHorasFrontend(horasTotalesLiqOperador.value)
    }
  }
}

const onCambioHorasRiggerLiq = () => {
  formLiquidacionDia.value.horas_rigger_manual = true
  if (!formLiquidacionDia.value.viatico_rigger_manual) {
    formLiquidacionDia.value.monto_viatico_rigger = calcularViaticoPorHorasFrontend(formLiquidacionDia.value.horas_totales_rigger)
  }
}

// Sincronizar automáticamente horas de liquidación cuando el analista edita horario/colación en Sección 1/2
watch([() => formAjustes.value.hora_inicio, () => formAjustes.value.hora_termino, () => formAjustes.value.horas_colacion], () => {
  if (!modoAjuste.value || formLiquidacionDia.value.horas_manual) return
  const hrsRealesObra = horasReportadasObra.value
  const minPactado = baseMinima.value
  if (formLiquidacionDia.value.regimen === 'URBANO') {
    formLiquidacionDia.value.horas_faena_pagar = hrsRealesObra
    formLiquidacionDia.value.horas_flete_pagar = 0
  } else {
    formLiquidacionDia.value.horas_faena_pagar = hrsRealesObra > 0 ? Math.max(minPactado, hrsRealesObra) : 0
  }
  const hTot = Number((formLiquidacionDia.value.horas_faena_pagar + Number(formLiquidacionDia.value.horas_flete_pagar || 0)).toFixed(2))
  if (!formLiquidacionDia.value.viatico_manual) {
    formLiquidacionDia.value.monto_viatico_operador = calcularViaticoPorHorasFrontend(hTot)
  }
  if (tieneRigger.value && !formLiquidacionDia.value.horas_rigger_manual) {
    formLiquidacionDia.value.horas_totales_rigger = hTot
    if (!formLiquidacionDia.value.viatico_rigger_manual) {
      formLiquidacionDia.value.monto_viatico_rigger = calcularViaticoPorHorasFrontend(hTot)
    }
  }
})

const esLiquidacionPersonalModificada = computed(() => {
  const baseLiq = reportLocal.value?.liquidacion_personal_dia || reportLocal.value?.ajustes_analista?.liquidacion_personal_dia || {}
  const origFaena = Number(baseLiq.horas_faena_pagar ?? (reportLocal.value?.horas_facturables ?? 0))
  const origFlete = Number(baseLiq.horas_flete_pagar ?? 0)
  const origDobles = Number(baseLiq.horas_dobles_operador ?? 0)
  const origPrecio = Number(baseLiq.precio_unitario ?? 5000)
  const origViaticoOp = Number(baseLiq.monto_viatico_operador ?? 0)
  const origHorasRig = Number(baseLiq.horas_totales_rigger ?? 0)
  const origViaticoRig = Number(baseLiq.monto_viatico_rigger ?? 0)
  return (
    esOperadorModificado.value ||
    esRiggerModificado.value ||
    Math.abs(Number(formLiquidacionDia.value.horas_faena_pagar || 0) - origFaena) > 0.01 ||
    Math.abs(Number(formLiquidacionDia.value.horas_flete_pagar || 0) - origFlete) > 0.01 ||
    Math.abs(Number(formLiquidacionDia.value.horas_dobles_operador || 0) - origDobles) > 0.01 ||
    Math.abs(Number(formLiquidacionDia.value.precio_unitario || 0) - origPrecio) > 1 ||
    Math.abs(Number(formLiquidacionDia.value.monto_viatico_operador || 0) - origViaticoOp) > 1 ||
    (tieneRigger.value && (
      Math.abs(Number(formLiquidacionDia.value.horas_totales_rigger || 0) - origHorasRig) > 0.01 ||
      Math.abs(Number(formLiquidacionDia.value.monto_viatico_rigger || 0) - origViaticoRig) > 1
    ))
  )
})

const esObsValidacionModificada = computed(() => {
  if (!reportLocal.value) return false
  return String(obsValidacion.value || '').trim() !== String(reportLocal.value.obs_validador || '').trim()
})

const guardandoObsDirecto = ref(false)
const guardarObsValidadorDirecto = async () => {
  if (!reportLocal.value?.id_proyecto) return
  try {
    guardandoObsDirecto.value = true
    const fechaIso = reportLocal.value.fecha_reporte_iso || (reportLocal.value.fecha_reporte ? String(reportLocal.value.fecha_reporte).slice(0, 10) : '')
    const { data } = await apiAxios.post('/operaciones/control-vivo/override-hito', {
      id_proyecto: reportLocal.value.id_proyecto,
      id_equipo: reportLocal.value.id_equipo || 0,
      fecha: fechaIso,
      dia: reportLocal.value.dia_correlativo || 1,
      id_reporte_avance: reportLocal.value.id_reporte_avance || null,
      clave_actividad: 'OBS_VALIDADOR',
      obs_validador: obsValidacion.value
    })
    if (data && data.success) {
      reportLocal.value.obs_validador = data.data?.obs_validador || ''
      emit('report-validado', reportLocal.value)
    }
  } catch (err) {
    console.error('Error actualizando observación de validación:', err)
    alert('❌ No se pudo actualizar la observación: ' + (err.response?.data?.message || err.message))
  } finally {
    guardandoObsDirecto.value = false
  }
}

const formatHorasHHMM = (val) => {
  const num = parseFloat(val)
  if (isNaN(num) || num <= 0) return '00:00'
  const totalMin = Math.round(num * 60)
  const h = Math.floor(totalMin / 60)
  const m = totalMin % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

const esPrivacidadModificada = computed(() => {
  if (!reportLocal.value) return false
  const aj = typeof reportLocal.value.ajustes_analista === 'string'
    ? (() => { try { return JSON.parse(reportLocal.value.ajustes_analista) } catch (_) { return {} } })()
    : (reportLocal.value.ajustes_analista || {})
  const privOrig = reportLocal.value.privacidad_pdf || aj.privacidad_pdf || {}
  const iniOrig = privOrig.incluir_foto_inicio === true
  const finOrig = privOrig.incluir_foto_termino === true
  const docsOrig = Array.isArray(privOrig.docs_incluidos_pdf) ? privOrig.docs_incluidos_pdf.map(Number).sort().join(',') : ''
  const docsCurr = [...privacidadPdf.docs_incluidos_pdf].map(Number).sort().join(',')
  return privacidadPdf.incluir_foto_inicio !== iniOrig || privacidadPdf.incluir_foto_termino !== finOrig || docsCurr !== docsOrig
})

const esObservacionesClienteModificadas = computed(() => {
  if (!reportLocal.value) return false
  const orig = String(
    reportLocal.value.ajustes_analista?.valores_originales?.observaciones_cliente ??
    reportLocal.value.observaciones_cliente ??
    reportLocal.value.ajustes_analista?.observaciones_cliente ?? ''
  ).trim()
  return String(formAjustes.value.observaciones_cliente || '').trim() !== orig
})

const cancelarEdicionFolioFisico = () => {
  formAjustes.value.folio_fisico = String(reportLocal.value?.folio_fisico || '').trim().toUpperCase().slice(0, 7)
  editandoFolioFisico.value = false
}

const guardarFolioFisicoRapido = async () => {
  if (!reportLocal.value?.id_reporte_avance) return
  const cleanFolio = String(formAjustes.value.folio_fisico || '').trim().toUpperCase()
  if (cleanFolio.length > 7) {
    alert('El Folio Físico no puede exceder los 7 caracteres.')
    return
  }
  try {
    guardandoFolioFisico.value = true
    const res = await apiAxios.post(`/operaciones/report/${reportLocal.value.id_reporte_avance}/validar`, {
      solo_folio_fisico: true,
      folio_fisico: cleanFolio || null,
      id_user_validador: currentUserAnalista.value.id_user
    })
    if (res.data?.success && res.data.data) {
      reportLocal.value = { ...reportLocal.value, ...res.data.data }
      formAjustes.value.folio_fisico = String(res.data.data.folio_fisico || '').trim().toUpperCase()
      editandoFolioFisico.value = false
      emit('report-validado', res.data.data)
    }
  } catch (err) {
    alert('❌ Error al guardar Folio Físico: ' + (err.response?.data?.error || err.message))
  } finally {
    guardandoFolioFisico.value = false
  }
}

const hayModificaciones = computed(() => {
  return esFechaModificada.value || esHorarioModificado.value || esColacionModificada.value || esHorometroModificado.value || esOdometroModificado.value || esHorometroSuperestructuraModificado.value || esFolioFisicoModificado.value || esOperadorModificado.value || esEquipoModificado.value || esRiggerModificado.value || esStandbyModificado.value || esLiquidacionPersonalModificada.value || esObsValidacionModificada.value || esHorasFacturablesModificadas.value || esPrivacidadModificada.value || esObservacionesClienteModificadas.value
})

const formatearFecha = (fechaStr) => {
  if (!fechaStr) return '---'
  try {
    const str = String(fechaStr).trim()
    const m = str.match(/^(\d{4})-(\d{2})-(\d{2})/)
    if (m) return `${m[3]}-${m[2]}-${m[1]}`
    const d = new Date(str)
    return d.toLocaleDateString('es-CL', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' })
  } catch (e) {
    return fechaStr
  }
}

const formatHora = (timestampStr) => {
  return formatHoraSimple(timestampStr, '08:00')
}

const formatDateTime = (dtStr) => {
  if (!dtStr) return '---'
  try {
    const d = new Date(dtStr)
    return d.toLocaleString('es-CL', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
  } catch (e) {
    return dtStr
  }
}

// Estado Submodal PIN Firma FES
const mostrarModalPin = ref(false)
const pinDigits = ref(['', '', '', ''])
const errorPin = ref('')
const pinInputRefs = ref([])

const setPinInputRef = (el, idx) => {
  if (el) pinInputRefs.value[idx] = el
}

const pinCompleto = computed(() => pinDigits.value.join(''))

const currentUserAnalista = computed(() => {
  let user = { id_user: null, nombre: 'Analista de Operaciones', rut: '', email: '' }
  try {
    const uStr = localStorage.getItem('user') || localStorage.getItem('usuario') || localStorage.getItem('perfil')
    if (uStr) {
      const u = JSON.parse(uStr)
      const resolvedId = Number(u.id_user || u.id || 0)
      if (resolvedId > 0) {
        user.id_user = resolvedId
        user.nombre = [u.name_frst, u.name_sec, u.apellido_pat].filter(Boolean).join(' ').trim() || u.nombre || u.nombre_completo || u.email || 'Analista'
        user.rut = u.rut || ''
        user.email = u.email || ''
      }
    }
  } catch (e) {}
  if (!user.id_user) {
    user.id_user = 10 // Default de contingencia: Alfonso Porperrello
    user.nombre = user.nombre || 'Alfonso Porperrello'
  }
  return user
})

const urlPdfOficial = computed(() => {
  const base = (apiAxios.defaults.baseURL || '').replace(/\/$/, '')
  if (reportLocal.value?.id_doc_pdf) {
    return `${base}/v1/storage/view/${reportLocal.value.id_doc_pdf}`
  }
  if (reportLocal.value?.id_reporte_avance) {
    return `${base}/operaciones/report/${reportLocal.value.id_reporte_avance}/pdf`
  }
  return ''
})

const urlDescargaPdfOficial = computed(() => {
  const base = (apiAxios.defaults.baseURL || '').replace(/\/$/, '')
  if (reportLocal.value?.id_doc_pdf) {
    return `${base}/v1/storage/download/${reportLocal.value.id_doc_pdf}`
  }
  if (reportLocal.value?.id_reporte_avance) {
    return `${base}/operaciones/report/${reportLocal.value.id_reporte_avance}/pdf`
  }
  return ''
})

const abrirPdfOficial = () => {
  if (urlPdfOficial.value) {
    window.open(urlPdfOficial.value, '_blank')
  }
}

const descargarPdfOficial = () => {
  if (urlDescargaPdfOficial.value) {
    window.open(urlDescargaPdfOficial.value, '_blank')
  }
}

const abrirModalPin = () => {
  pdfPreviewTimestampReport.value = Date.now()
  pinDigits.value = ['', '', '', '']
  errorPin.value = ''
  mostrarModalPin.value = true
  nextTick(() => {
    setTimeout(() => {
      pinInputRefs.value[0]?.focus()
    }, 150)
  })
}

const cerrarModalPin = () => {
  mostrarModalPin.value = false
  errorPin.value = ''
}

const onPinInput = (idx, event) => {
  errorPin.value = ''
  const val = event.target.value.replace(/\D/g, '')
  pinDigits.value[idx] = val.slice(-1)
  if (val && idx < 3) {
    pinInputRefs.value[idx + 1]?.focus()
  }
}

const onPinKeydown = (idx, event) => {
  if (event.key === 'Backspace' && !pinDigits.value[idx] && idx > 0) {
    pinInputRefs.value[idx - 1]?.focus()
  }
}

const onPinPaste = (event) => {
  event.preventDefault()
  const text = (event.clipboardData || window.clipboardData).getData('text').replace(/\D/g, '')
  if (text.length >= 4) {
    for (let i = 0; i < 4; i++) {
      pinDigits.value[i] = text[i]
    }
    pinInputRefs.value[3]?.focus()
  }
}

const ejecutarValidacionConPin = async () => {
  if (!reportLocal.value?.id_reporte_avance) {
    errorPin.value = 'Este día aún es un borrador sin registro físico en base de datos. Debe regularizarlo o crear la jornada antes de validar con PIN FES.'
    return
  }
  if (pinCompleto.value.length !== 4) {
    errorPin.value = 'El PIN debe contener exactamente 4 dígitos numéricos.'
    return
  }

  try {
    validando.value = true
    errorPin.value = ''

    const idUser = currentUserAnalista.value.id_user || 10

    const esSoloRrhh = soloModoRrhh.value === true
    const justificacionFinal = obsValidacion.value.trim() || 
      (esSoloRrhh
        ? 'Actualización de liquidación interna RRHH y viáticos sincronizada a ITS'
        : (hayModificaciones.value ? 'Ajustes de horario, fecha, tripulación y telemetría por Control de Gestión' : 'Report validado conforme por Analista de Operaciones'))

    const enviarEmail = !esSoloRrhh && notifCliente.value.enviar_email === true
    const enviarWsp = !esSoloRrhh && notifCliente.value.enviar_whatsapp === true

    const payload = {
      id_user_validador: idUser,
      pin: pinCompleto.value,
      obs_validador: justificacionFinal,
      solo_liquidacion_rrhh: esSoloRrhh,
      enviar_email_cliente: enviarEmail,
      enviar_wsp_cliente: enviarWsp,
      enviar_copia_cliente: enviarEmail || enviarWsp,
      cliente_email: esSoloRrhh ? '' : notifCliente.value.email,
      cliente_telefono: esSoloRrhh ? '' : notifCliente.value.telefono,
      privacidad_pdf: {
        incluir_foto_inicio: privacidadPdf.incluir_foto_inicio === true,
        incluir_foto_termino: privacidadPdf.incluir_foto_termino === true,
        docs_incluidos_pdf: [...privacidadPdf.docs_incluidos_pdf]
      },
      ajustes: (!esSoloRrhh && hayModificaciones.value) ? {
        fecha_reporte: formAjustes.value.fecha_reporte,
        folio_fisico: String(formAjustes.value.folio_fisico || '').trim().toUpperCase().slice(0, 7) || null,
        id_equipo: formAjustes.value.id_equipo,
        hora_inicio: formAjustes.value.hora_inicio,
        hora_termino: formAjustes.value.hora_termino,
        horas_colacion: formAjustes.value.horas_colacion,
        horometro_inicio: formAjustes.value.horometro_inicio,
        horometro_termino: formAjustes.value.horometro_termino,
        odometro_inicio: formAjustes.value.odometro_inicio,
        odometro_termino: formAjustes.value.odometro_termino,
        horometro_superestructura_ini: formAjustes.value.horometro_superestructura_ini !== '' && formAjustes.value.horometro_superestructura_ini !== null ? Number(formAjustes.value.horometro_superestructura_ini) : null,
        horometro_superestructura_fin: formAjustes.value.horometro_superestructura_fin !== '' && formAjustes.value.horometro_superestructura_fin !== null ? Number(formAjustes.value.horometro_superestructura_fin) : null,
        id_user_operador: formAjustes.value.id_user_operador,
        id_user_rigger: formAjustes.value.id_user_rigger,
        horas_standby_cliente: formAjustes.value.horas_standby_cliente,
        horas_standby_gsp: formAjustes.value.horas_standby_gsp,
        motivo_standby: formAjustes.value.motivo_standby,
        horas_operadas: Number.isFinite(Number(horasEfectivasCalculadas.value)) ? Number(horasEfectivasCalculadas.value) : 0,
        horas_facturables: Number.isFinite(Number(horasFacturablesCalculadas.value)) ? Number(horasFacturablesCalculadas.value) : 0,
        horas_sobretiempo: Number.isFinite(Number(sobretiempoCalculado.value)) ? Number(sobretiempoCalculado.value) : 0,
        observaciones_cliente: formAjustes.value.observaciones_cliente
      } : null,
      observaciones_cliente: esSoloRrhh ? (reportLocal.value?.observaciones_cliente || '') : formAjustes.value.observaciones_cliente,
      ...(esSoloRrhh ? {
        id_user_operador: formAjustes.value.id_user_operador,
        id_user_rigger: formAjustes.value.id_user_rigger
      } : {}),
      liquidacion_personal_dia: {
        id_user_operador: formAjustes.value.id_user_operador,
        id_user_rigger: formAjustes.value.id_user_rigger,
        regimen: formLiquidacionDia.value.regimen,
        distancia_km: formLiquidacionDia.value.distancia_km,
        categoria_label: formLiquidacionDia.value.categoria_label,
        horas_faena_pagar: Number(formLiquidacionDia.value.horas_faena_pagar || 0),
        horas_flete_pagar: Number(formLiquidacionDia.value.horas_flete_pagar || 0),
        horas_dobles_operador: Math.max(0, Number(formLiquidacionDia.value.horas_dobles_operador || 0)),
        horas_totales_pagar: horasTotalesLiqOperador.value,
        tarifa_sugerida: Number(formLiquidacionDia.value.tarifa_sugerida || 0),
        precio_unitario: Math.round(Number(formLiquidacionDia.value.precio_unitario || 0)),
        monto_total_hora_operador: Math.round(horasTotalesLiqOperador.value * Math.round(Number(formLiquidacionDia.value.precio_unitario || 0))),
        monto_viatico_sugerido_operador: viaticoSugeridoOperador.value,
        monto_viatico_operador: Math.round(Number(formLiquidacionDia.value.monto_viatico_operador || 0)),
        horas_totales_rigger: tieneRigger.value ? Number(formLiquidacionDia.value.horas_totales_rigger || 0) : 0,
        monto_viatico_sugerido_rigger: viaticoSugeridoRigger.value,
        monto_viatico_rigger: tieneRigger.value ? Math.round(Number(formLiquidacionDia.value.monto_viatico_rigger || 0)) : 0
      }
    }

    const res = await apiAxios.post(`/operaciones/report/${reportLocal.value.id_reporte_avance}/validar`, payload)

    if (res.data?.success) {
      mostrarModalPin.value = false
      
      if (res.data.data) {
        reportLocal.value = {
          ...reportLocal.value,
          ...res.data.data
        }
        if (res.data.data.fecha_reporte_iso || res.data.data.fecha_reporte) {
          formAjustes.value.fecha_reporte = extraerFechaYYYYMMDD(res.data.data)
        }
        if (res.data.data.horas_facturables !== undefined && res.data.data.horas_facturables !== null) {
          formAjustes.value.horas_facturables = Number(res.data.data.horas_facturables)
        }
        if (res.data.data.observaciones_cliente !== undefined) {
          formAjustes.value.observaciones_cliente = res.data.data.observaciones_cliente || ''
        }
        if (res.data.data.id_user_operador !== undefined) {
          formAjustes.value.id_user_operador = res.data.data.id_user_operador ? Number(res.data.data.id_user_operador) : null
        }
        if (res.data.data.id_user_rigger !== undefined) {
          formAjustes.value.id_user_rigger = res.data.data.id_user_rigger ? Number(res.data.data.id_user_rigger) : null
        }
      }
      modoAjuste.value = false
      emit('report-validado', res.data.data || reportLocal.value)

      if (esSoloRrhh) {
        const msgIts = res.data?.its_sincronizado
          ? '• Sincronización automática con ITS aplicada.'
          : (res.data?.motivo_its === 'ITS_CONCLUIDO_SELLADO'
            ? '• El ITS concluido por Contabilidad permaneció sellado e intacto.'
            : '• Sin ITS abierto asociado.')
        alert(
          `✅ Liquidación interna RRHH actualizada y certificada con PIN FES.\n\n` +
          `• Folio: ${folioReportCanonico.value}\n` +
          `${msgIts}\n` +
          `• El Estado de Pago (EDP) y PDF comercial al cliente permanecieron intactos.`
        )
        return
      }

      const dm = res.data?.despacho_mandante
      let extraDespacho = ''
      if (dm?.enviado_cliente) {
        extraDespacho = '\n\nDespacho Oficial a Mandante:'
        if (dm.email?.exitoso) {
          extraDespacho += `\n✉️ Copia enviada por correo a: ${dm.email.destinatarios}`
        } else if (dm.email?.solicitado) {
          extraDespacho += `\n⚠️ Falló envío de correo a: ${dm.email.destinatarios}`
        }
        if (dm.whatsapp?.exitoso) {
          extraDespacho += `\n📱 WhatsApp despachado a: ${dm.whatsapp.telefono}`
        } else if (dm.whatsapp?.solicitado) {
          extraDespacho += `\n⚠️ Falló envío de WhatsApp a: ${dm.whatsapp.telefono}`
        }
      }

      alert(
        `✅ Report Diario validado y certificado con Firma Electrónica Simple (FES).\n\n` +
        `• Folio: ${folioReportCanonico.value}\n` +
        `• Código FES: ${res.data.data?.codigo_validacion_fes || 'Certificado'}\n` +
        `• Documento PDF Oficial generado y anexado al Dossier del Proyecto.\n` +
        `• Notificaciones internas despachadas por correo formal con enlace de descarga.` +
        extraDespacho
      )
    }
  } catch (err) {
    console.error('Error al validar report:', err)
    const backendMsg = err.response?.data?.error || err.message
    if (err.response?.status === 401) {
      errorPin.value = 'PIN de Firma Electrónica Simple (FES) incorrecto. Verifique sus 4 dígitos.'
      pinDigits.value = ['', '', '', '']
      nextTick(() => {
        pinInputRefs.value[0]?.focus()
      })
    } else {
      errorPin.value = 'Error al certificar: ' + backendMsg
    }
  } finally {
    validando.value = false
  }
}

const mostrarModalAnularFes = ref(false)
const anulandoReport = ref(false)
const errorAnularFes = ref('')
const formAnularFes = reactive({
  motivo: '',
  pin: ''
})

const abrirModalAnularFes = () => {
  if (esLiquidadoEdp.value) return
  formAnularFes.motivo = ''
  formAnularFes.pin = ''
  errorAnularFes.value = ''
  mostrarModalAnularFes.value = true
}

const cerrarModalAnularFes = () => {
  if (anulandoReport.value) return
  mostrarModalAnularFes.value = false
}

const ejecutarAnulacionConPin = async () => {
  if (!reportLocal.value?.id_reporte_avance) return
  if (String(formAnularFes.motivo || '').trim().length < 5) {
    errorAnularFes.value = 'Debe ingresar un motivo válido (mínimo 5 caracteres).'
    return
  }
  if (!/^\d{4}$/.test(String(formAnularFes.pin || '').trim())) {
    errorAnularFes.value = 'El PIN FES debe contener exactamente 4 dígitos numéricos.'
    return
  }
  try {
    anulandoReport.value = true
    errorAnularFes.value = ''
    const { data } = await apiAxios.post(`/operaciones/report/${reportLocal.value.id_reporte_avance}/anular`, {
      motivo: formAnularFes.motivo.trim(),
      pin: formAnularFes.pin.trim(),
      id_user: currentUserAnalista.value?.id_user || 10
    })
    if (data?.success) {
      mostrarModalAnularFes.value = false
      window.dispatchEvent(new CustomEvent('gsp:reports-updated', { detail: { id_proyecto: reportLocal.value.id_proyecto } }))
      emit('report-anulado', data.data)
      alert(`✅ Report #${reportLocal.value.id_reporte_avance} anulado con Firma FES.\nCódigo FES: ${data.data?.codigo_fes || 'Certificado'}`)
      cerrar()
    } else {
      errorAnularFes.value = data?.message || 'No se pudo anular el report.'
    }
  } catch (err) {
    errorAnularFes.value = err.response?.data?.message || err.response?.data?.error || err.message || 'Error anulando report.'
  } finally {
    anulandoReport.value = false
  }
}

const cerrar = () => {
  emit('close')
}
</script>

<style scoped>
@keyframes fadeIn {
  from { opacity: 0; transform: scale(0.98); }
  to { opacity: 1; transform: scale(1); }
}
.animate-fadeIn {
  animation: fadeIn 0.2s cubic-bezier(0.16, 1, 0.3, 1);
}
</style>
