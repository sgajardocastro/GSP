<template>
  <div class="flex-1 min-h-0 flex flex-col gap-4 text-left">
    <!-- Header -->
    <div class="flex justify-between items-end flex-shrink-0">
      <div>
        <h2 class="text-2xl font-black text-white flex items-center flex-wrap gap-2">
          <span>{{ isModoOperaciones ? 'Requerimiento & Preparación de Operaciones' : 'Gestor de Oportunidades & Cotizaciones' }}</span>
          <span v-if="antecedentes.identificador_formal" class="text-amber-500 font-mono text-xl font-black">[{{ antecedentes.identificador_formal }}]</span>
          <span v-if="nombreEjecutivoComercial || puedeSeleccionarEjecutivoResponsable" class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-indigo-500/10 text-indigo-300 border border-indigo-500/30">
            <span>👤</span>
            <span class="text-[10px] uppercase text-indigo-400 font-bold">Ejecutivo:</span>
            <select
              v-if="puedeSeleccionarEjecutivoResponsable && ejecutivosComercialesDisponibles.length > 0"
              v-model="opportunity.id_usuario_creacion"
              @change="onCambiarEjecutivoResponsable"
              :disabled="reasignandoEjecutivo"
              class="bg-[#0a0f1e] text-white font-bold text-xs rounded px-2 py-0.5 border border-indigo-500/40 focus:border-amber-400 outline-none cursor-pointer"
              title="Seleccionar o reasignar Ejecutivo Comercial Responsable"
            >
              <option v-for="u in ejecutivosComercialesDisponibles" :key="u.id_unico" :value="u.id_unico">
                {{ u.nombre_mostrar }}
              </option>
            </select>
            <span v-else class="text-white font-bold">{{ nombreEjecutivoComercial }}</span>
          </span>
          <!-- Badge Global de Estado Contractual en Header -->
          <button 
            v-if="esArriendo || esProyectoPlataforma || contratoData.folio"
            @click="topTab = 'comercial'; activeTab = 'contrato'"
            type="button"
            class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer transition-all hover:scale-105 shadow-sm"
            :class="badgeEstadoContrato.clase"
            title="Hacer clic para revisar Contrato & Actas 360°"
          >
            <span>📜</span>
            <span class="text-[10px] uppercase font-bold">Contrato:</span>
            <span>{{ badgeEstadoContrato.texto }}</span>
          </button>
          <!-- Spec 87: Badge Requerimiento Interno -->
          <span
            v-if="esRequerimientoInternoActual"
            class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-black bg-amber-500/20 text-amber-300 border border-dashed border-amber-400"
          >
            <span>🔁 MOVIMIENTO INTERNO · COSTO PROPIO</span>
            <span class="text-[10px] bg-black/40 px-1.5 py-0.5 rounded text-amber-200">🚫 NO FACTURABLE</span>
          </span>
          <!-- Spec 87: Badge Estado V°B° Gerencia (Omar) -->
          <span
            v-if="!esRequerimientoInternoActual && estadoVbGerenciaActual && estadoVbGerenciaActual !== 'NO_REQUERIDO'"
            class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-black border shadow-sm cursor-pointer"
            :class="badgeVbGerencia.classes"
            @click="abrirEnlaceVbOmar"
            title="Estado de visación ejecutiva de Gerencia (Luis Omar Ghisellini)"
          >
            <span>{{ badgeVbGerencia.icon }}</span>
            <span>V°B° Omar: {{ badgeVbGerencia.label }}</span>
          </span>
          <button v-if="false">
          </button>
        </h2>
        <p class="text-sm text-slate-300 mt-1">
          {{ isModoOperaciones ? 'Revisión técnica de antecedentes, auditoría de modificaciones y asignación de flota.' : 'Estructuración B2B de requerimientos de izaje y logística.' }}
        </p>
      </div>
      <div class="flex gap-2.5">
        <button @click="handleCancelar" class="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold rounded-lg text-sm uppercase tracking-wider transition-colors flex items-center gap-2 cursor-pointer shadow-sm" title="Volver al Tablero Kanban de Torre de Control">
          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path></svg>
          <span>Volver al Kanban</span>
        </button>
        <button v-if="false">
        </button>
        <!-- BOTONES DE RETROCESO / EXCEPCIÓN Y EDICIÓN COMERCIAL EN OPERACIÓN (REQ-1100) -->
        <template v-if="isModoOperaciones && topTab === 'comercial'">
          <button
            v-if="!modoEdicionComercialEnOperacion"
            @click="activarEdicionComercialEnOperacion"
            class="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-sm font-bold uppercase tracking-wider transition-colors flex items-center gap-2 shadow-lg shadow-indigo-500/20"
            title="Habilita modificar la estructura comercial y generar una nueva versión de cotización sin detener ni reiniciar la operación en curso"
          >
            <span>✏️ Modificar Cotización (En Operación)</span>
          </button>
          <template v-else>
            <button
              @click="generarPDF"
              class="px-4 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black rounded-lg text-sm uppercase tracking-wider transition-colors flex items-center gap-1.5 shadow-lg shadow-amber-500/20"
            >
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"></path></svg>
              <span>Generar Nueva Versión Cotización</span>
            </button>
            <button
              @click="cancelarEdicionComercialEnOperacion"
              class="px-3.5 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 border border-white/10 rounded-lg text-xs font-bold uppercase tracking-wider transition-colors"
            >
              Cerrar Edición Comercial
            </button>
          </template>
        </template>

        <button v-if="isModoOperaciones" @click="volverACotizar" class="px-4 py-2.5 bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border border-amber-500/40 rounded-lg text-sm font-bold uppercase tracking-wider transition-colors flex items-center gap-2" title="Devuelve el requerimiento a Preventa Comercial para permitir ediciones">
          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 15l-3-3m0 0l3-3m-3 3h8M3 12a9 9 0 1118 0 9 9 0 01-18 0z"></path></svg>
          <span>Devolver a Preventa</span>
        </button>

        <button v-if="estadoDbActual === ESTADOS_DB.NO_GANADA" @click="restaurarACotizar" class="px-4 py-2.5 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-lg text-sm uppercase tracking-wider transition-colors flex items-center gap-1.5">
          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 1121.75 8.25v.75M21 9h-6"></path></svg>
          <span>Restaurar a Cotizar</span>
        </button>

        <!-- ACCIONES ETAPA 1-2: PREVENTA COMERCIAL -->
        <template v-if="estadoDbActual <= 2">
          <button v-if="(props.proyectoId || currentProyectoId) && estadoDbActual !== ESTADOS_DB.NO_GANADA" @click="abrirModalNoAsignada" class="px-4 py-2.5 bg-red-600/90 hover:bg-red-500 text-white font-bold rounded-lg text-sm uppercase tracking-wider transition-colors flex items-center gap-1.5">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636"></path></svg>
            <span>No Ganada</span>
          </button>
          <button @click="generarPDF" class="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold rounded-lg text-sm uppercase tracking-wider transition-colors flex items-center gap-1.5">
            <svg class="w-4 h-4 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"></path></svg>
            <span>Generar Cotización</span>
          </button>
          <button @click="guardarEnPreventa" class="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold rounded-lg text-sm uppercase tracking-wider transition-colors flex items-center gap-1.5">
            <span>Guardar en Preventa</span>
          </button>
          <button @click="abrirModalGenerarRequerimiento" class="px-4 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black rounded-lg text-sm uppercase tracking-widest transition-colors shadow-lg shadow-amber-500/10 flex items-center gap-1.5">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"></path></svg>
            <span>Generar Requerimiento</span>
          </button>
        </template>

        <!-- ACCIONES ETAPA 3: VALIDACIÓN & AUDITORÍA DE ANTECEDENTES -->
        <template v-if="estadoDbActual === ESTADOS_DB.VALIDACION_DIFF">
          <button @click="abrirModalAprobarRequerimiento" class="px-4 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black rounded-lg text-sm uppercase tracking-widest transition-colors shadow-lg shadow-amber-500/20 flex items-center gap-2">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M5 13l4 4L19 7"></path></svg>
            <span>Aprobar Requerimiento</span>
          </button>
        </template>

        <!-- ACCIONES ETAPA 4: ASIGNACIÓN DE RECURSOS OT -->
        <template v-else-if="estadoDbActual === ESTADOS_DB.ASIGNACION_RECURSOS">
          <span v-if="isDirtyAsignacion" class="bg-amber-500/20 text-amber-300 border border-amber-500/40 px-3 py-1.5 rounded-lg text-xs font-bold animate-pulse flex items-center gap-1.5">
            🟡 Cambios Modificados (Sin Guardar)
          </span>
          <button @click="guardarCambiosAsignacion" type="button" class="px-4 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black rounded-lg text-sm uppercase tracking-wider transition-all shadow-md flex items-center gap-1.5 cursor-pointer">
            💾 Guardar Cambios
          </button>
          <button @click="confirmarAsignacionOT" class="px-4 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black rounded-lg text-sm uppercase tracking-widest transition-colors shadow-lg shadow-emerald-500/20 flex items-center gap-1.5">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"></path></svg>
            <span>Confirmar Asignación OT ➔ Preparación Salida</span>
          </button>
        </template>

        <!-- ACCIONES ETAPA 5+: PREPARACIÓN SALIDA / PATIO -->
        <template v-else-if="estadoDbActual >= ESTADOS_DB.PREPARACION_PATIO">
          <button @click="abrirModalExtenderServicio" type="button" class="px-3.5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-lg text-xs uppercase tracking-wider transition-all shadow-md flex items-center gap-1.5 cursor-pointer" title="Extender duración del servicio en días adicionales para reportes en terreno">
            ➕ Extender Servicio
          </button>
          <button @click="guardarCambiosAsignacion" type="button" class="px-4 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black rounded-lg text-sm uppercase tracking-wider transition-all shadow-md flex items-center gap-1.5 cursor-pointer">
            💾 Guardar Cambios
          </button>
        </template>
      </div>
    </div>

    <!-- Spec 87: Banner de Observación / Estado de V°B° Gerencia (Omar) -->
    <div
      v-if="!esRequerimientoInternoActual && (observacionVbGerenciaActual || (estadoVbGerenciaActual && estadoVbGerenciaActual !== 'NO_REQUERIDO'))"
      class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 py-2.5 rounded-xl border text-xs flex-shrink-0"
      :class="badgeVbGerencia.bannerClasses"
    >
      <div class="flex items-center gap-2 flex-wrap">
        <span class="font-black uppercase tracking-wider">{{ badgeVbGerencia.icon }} V°B° Gerencia (Omar): {{ badgeVbGerencia.label }}</span>
        <span v-if="observacionVbGerenciaActual" class="text-white font-semibold bg-black/30 px-2.5 py-1 rounded-lg border border-white/10">
          💬 "{{ observacionVbGerenciaActual }}"
        </span>
      </div>
      <div v-if="urlAprobacionGerenciaActual" class="flex items-center gap-2 shrink-0 flex-wrap">
        <a
          v-if="urlCotizacionGerenciaActual"
          :href="urlCotizacionGerenciaActual"
          target="_blank"
          class="px-2.5 py-1 rounded-lg bg-blue-500/20 hover:bg-blue-500/30 border border-blue-500/40 text-blue-200 font-bold text-[11px] uppercase tracking-wider transition-colors"
        >
          📄 Cotización (PDF)
        </a>
        <a
          v-if="urlOtGerenciaActual"
          :href="urlOtGerenciaActual"
          target="_blank"
          class="px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-200 font-bold text-[11px] uppercase tracking-wider transition-colors"
        >
          🛠️ OT (PDF)
        </a>
        <a
          :href="urlAprobacionGerenciaActual"
          target="_blank"
          class="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white font-bold text-[11px] uppercase tracking-wider transition-colors"
        >
          🔗 Ver Vista Móvil 1-Toque
        </a>
      </div>
    </div>

    <!-- SUBTABS BAR -->
    <div class="flex border-b border-white/10 bg-[#080d1a] px-3 pt-2 flex-shrink-0 transition-all duration-200 gap-2 overflow-x-auto scrollbar-hide">
      <!-- 1. PREVENTA COMERCIAL -->
      <button 
        @click="topTab = 'comercial'" 
        :class="[
          topTab === 'comercial' ? 'text-amber-400 border-b-2 border-amber-500 font-bold bg-white/[0.02]' : 'text-slate-400 hover:text-white',
          'py-2.5 px-3.5 text-xs sm:text-sm uppercase tracking-wider transition-all duration-200 flex items-center gap-2 outline-none cursor-pointer rounded-t'
        ]"
      >
        <span v-if="estadoDbActual <= 2" class="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse"></span>
        <span v-else class="text-xs text-slate-500">👁️</span>
        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"></path><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"></path></svg>
        <span>1. Preventa Comercial</span>
        <span v-if="estadoDbActual >= 3" class="text-xs bg-slate-800 text-slate-400 px-2 py-0.5 rounded font-mono font-normal">Lectura</span>
      </button>

      <!-- ACCESO DIRECTO CONTRATO & ACTAS 360° (Transversal para Arriendos / Plataformas / Caso 5) -->
      <button 
        v-if="esArriendo || esProyectoPlataforma || contratoData.folio"
        @click="topTab = 'comercial'; activeTab = 'contrato'" 
        :class="[
          topTab === 'comercial' && activeTab === 'contrato' ? 'text-amber-400 border-b-2 border-amber-500 font-bold bg-white/[0.02]' : 'text-slate-400 hover:text-white',
          'py-2.5 px-3.5 text-xs sm:text-sm uppercase tracking-wider transition-all duration-200 flex items-center gap-2 outline-none cursor-pointer rounded-t'
        ]"
      >
        <span class="text-xs">📜</span>
        <span>Contrato & Actas 360°</span>
        <span class="text-[10px] font-bold px-2 py-0.5 rounded" :class="badgeEstadoContrato.clase">{{ badgeEstadoContrato.texto }}</span>
      </button>

      <!-- 2. VALIDACIÓN & DIFF -->
      <button 
        @click="cambiarYPersistirSubTab('validacion')" 
        :disabled="estadoDbActual < ESTADOS_DB.VALIDACION_DIFF"
        :class="[
          estadoDbActual < ESTADOS_DB.VALIDACION_DIFF ? 'opacity-40 cursor-not-allowed text-slate-600' : (topTab === 'operaciones' && operacionesSubTab === 'validacion' ? 'text-amber-400 border-b-2 border-amber-500 font-bold bg-white/[0.02]' : 'text-slate-400 hover:text-white cursor-pointer'),
          'py-2.5 px-3.5 text-xs sm:text-sm uppercase tracking-wider transition-all duration-200 flex items-center gap-2 outline-none rounded-t'
        ]"
        :title="estadoDbActual < ESTADOS_DB.VALIDACION_DIFF ? 'Requiere Generar Requerimiento Comercial' : ''"
      >
        <span v-if="estadoDbActual < ESTADOS_DB.VALIDACION_DIFF" class="text-xs">🔒</span>
        <span v-else-if="estadoDbActual === ESTADOS_DB.VALIDACION_DIFF" class="w-2.5 h-2.5 rounded-full bg-amber-400 animate-pulse"></span>
        <span v-else class="text-xs text-slate-500">👁️</span>
        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
        <span>2. Validación & Diff</span>
        <span v-if="estadoDbActual > ESTADOS_DB.VALIDACION_DIFF" class="text-xs bg-slate-800 text-slate-400 px-2 py-0.5 rounded font-mono font-normal">Lectura</span>
      </button>

      <!-- 3. ASIGNACIÓN DE RECURSOS OT -->
      <button 
        @click="cambiarYPersistirSubTab('asignacion')" 
        :disabled="estadoDbActual < ESTADOS_DB.ASIGNACION_RECURSOS"
        :class="[
          estadoDbActual < ESTADOS_DB.ASIGNACION_RECURSOS ? 'opacity-40 cursor-not-allowed text-slate-600' : (topTab === 'operaciones' && operacionesSubTab === 'asignacion' ? 'text-emerald-400 border-b-2 border-emerald-500 font-bold bg-white/[0.02]' : 'text-slate-400 hover:text-white cursor-pointer'),
          'py-2.5 px-3.5 text-xs sm:text-sm uppercase tracking-wider transition-all duration-200 flex items-center gap-2 outline-none rounded-t'
        ]"
        :title="estadoDbActual < ESTADOS_DB.ASIGNACION_RECURSOS ? 'Requiere Aprobar Requerimiento en Validación' : ''"
      >
        <span v-if="estadoDbActual < ESTADOS_DB.ASIGNACION_RECURSOS" class="text-xs">🔒</span>
        <span v-else-if="estadoDbActual === ESTADOS_DB.ASIGNACION_RECURSOS" class="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse"></span>
        <span v-else class="text-xs text-slate-500">👁️</span>
        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10"></path></svg>
        <span>3. Asignación Recursos OT</span>
        <span v-if="estadoDbActual > ESTADOS_DB.ASIGNACION_RECURSOS" class="text-xs bg-slate-800 text-slate-400 px-2 py-0.5 rounded font-mono font-normal">Lectura</span>
      </button>

      <!-- 4. ACREDITACIONES & DOSSIER -->
      <button 
        @click="cambiarYPersistirSubTab('acreditaciones')" 
        :disabled="estadoDbActual < ESTADOS_DB.PREPARACION_PATIO"
        :class="[
          estadoDbActual < ESTADOS_DB.PREPARACION_PATIO ? 'opacity-40 cursor-not-allowed text-slate-600' : (topTab === 'operaciones' && operacionesSubTab === 'acreditaciones' ? 'text-amber-400 border-b-2 border-amber-500 font-bold bg-white/[0.02]' : 'text-slate-400 hover:text-white cursor-pointer'),
          'py-2.5 px-3.5 text-xs sm:text-sm uppercase tracking-wider transition-all duration-200 flex items-center gap-2 outline-none rounded-t'
        ]"
        :title="estadoDbActual < ESTADOS_DB.PREPARACION_PATIO ? 'Requiere Confirmar Asignación OT' : ''"
      >
        <span v-if="estadoDbActual < ESTADOS_DB.PREPARACION_PATIO" class="text-xs">🔒</span>
        <span v-else class="text-xs text-slate-400">📄</span>
        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"></path></svg>
        <span>4. Acreditaciones & Dossier</span>
      </button>

      <!-- 5. PREPARACIÓN DE SALIDA -->
      <button 
        @click="cambiarYPersistirSubTab('preparacion_salida')" 
        :disabled="estadoDbActual < ESTADOS_DB.PREPARACION_PATIO"
        :class="[
          estadoDbActual < ESTADOS_DB.PREPARACION_PATIO ? 'opacity-40 cursor-not-allowed text-slate-600' : (topTab === 'operaciones' && operacionesSubTab === 'preparacion_salida' ? 'text-indigo-400 border-b-2 border-indigo-500 font-bold bg-white/[0.02]' : 'text-slate-400 hover:text-white cursor-pointer'),
          'py-2.5 px-3.5 text-xs sm:text-sm uppercase tracking-wider transition-all duration-200 flex items-center gap-2 outline-none rounded-t'
        ]"
        :title="estadoDbActual < ESTADOS_DB.PREPARACION_PATIO ? 'Requiere Confirmar Asignación OT' : ''"
      >
        <span v-if="estadoDbActual < ESTADOS_DB.PREPARACION_PATIO" class="text-xs">🔒</span>
        <span v-else-if="estadoDbActual === ESTADOS_DB.PREPARACION_PATIO" class="w-2.5 h-2.5 rounded-full bg-indigo-400 animate-pulse"></span>
        <span v-else class="text-xs text-slate-500">👁️</span>
        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8"></path></svg>
        <span>5. Control de Flota & Despacho</span>
        <span v-if="estadoDbActual > ESTADOS_DB.PREPARACION_PATIO" class="text-xs bg-slate-800 text-slate-400 px-2 py-0.5 rounded font-mono font-normal">Lectura</span>
      </button>

      <!-- 6. REPORTES DIARIOS DE IZAJE (Cara al Mandante) -->
      <button 
        @click="cambiarYPersistirSubTab('reports')" 
        :disabled="estadoDbActual < ESTADOS_DB.PREPARACION_PATIO"
        :class="[
          estadoDbActual < ESTADOS_DB.PREPARACION_PATIO ? 'opacity-40 cursor-not-allowed text-slate-600' : (topTab === 'operaciones' && operacionesSubTab === 'reports' ? 'text-amber-400 border-b-2 border-amber-500 font-bold bg-white/[0.02]' : 'text-slate-400 hover:text-white cursor-pointer'),
          'py-2.5 px-3.5 text-xs sm:text-sm uppercase tracking-wider transition-all duration-200 flex items-center gap-2 outline-none rounded-t'
        ]"
        :title="estadoDbActual < ESTADOS_DB.PREPARACION_PATIO ? 'Requiere Confirmar Asignación OT' : ''"
      >
        <span v-if="estadoDbActual < ESTADOS_DB.PREPARACION_PATIO" class="text-xs">🔒</span>
        <span v-else class="text-xs text-amber-400">📋</span>
        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4"></path></svg>
        <span>6. Reportes Diarios de Izaje</span>
        <span v-if="reportsProyecto.length > 0" class="text-xs bg-amber-500/20 text-amber-300 px-2 py-0.5 rounded font-mono font-bold">{{ reportsProyecto.length }}</span>
      </button>

      <!-- 7. LIQUIDACIÓN & EDP (Spec 38) -->
      <button 
        @click="cambiarYPersistirSubTab('liquidacion')" 
        :disabled="estadoDbActual < ESTADOS_DB.PREPARACION_PATIO"
        :class="[
          estadoDbActual < ESTADOS_DB.PREPARACION_PATIO ? 'opacity-40 cursor-not-allowed text-slate-600' : (topTab === 'operaciones' && operacionesSubTab === 'liquidacion' ? 'text-emerald-400 border-b-2 border-emerald-500 font-bold bg-white/[0.02]' : 'text-slate-400 hover:text-white cursor-pointer'),
          'py-2.5 px-3.5 text-xs sm:text-sm uppercase tracking-wider transition-all duration-200 flex items-center gap-2 outline-none rounded-t'
        ]"
        :title="estadoDbActual < ESTADOS_DB.PREPARACION_PATIO ? 'Requiere Confirmar Asignación OT' : ''"
      >
        <span v-if="estadoDbActual < ESTADOS_DB.PREPARACION_PATIO" class="text-xs">🔒</span>
        <span v-else-if="estadoDbActual === 7" class="text-xs text-emerald-400 font-bold">✅</span>
        <span v-else class="text-xs text-emerald-400">💰</span>
        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
        <span>7. Valorización, ITS & Facturación</span>
        <span v-if="estadoDbActual === 7" class="text-xs bg-emerald-500/20 text-emerald-300 px-2 py-0.5 rounded font-mono font-bold">Facturado</span>
      </button>
    </div>

    <!-- OPERACIONES WORKSPACE (Diff, Aprobación & Asignación OT) -->
    <div v-if="topTab === 'operaciones'" class="flex-1 min-h-0 overflow-y-auto space-y-6 scrollbar-hide">
      
      <!-- SUB-TAB 1: VALIDACIÓN DE ANTECEDENTES & DIFF (PESTAÑAS A + B UNIFICADAS EN EL MISMO ENTORNO) -->
      <div v-if="operacionesSubTab === 'validacion'" class="space-y-6">
        <!-- Resumen del Cliente y Cotización Asignada -->
        <div class="bg-[#050810] border border-white/10 rounded-xl p-4 flex justify-between items-center">
          <div class="flex items-center gap-4">
            <div class="w-10 h-10 bg-amber-500/10 border border-amber-500/30 rounded-lg flex items-center justify-center text-amber-500 font-bold font-mono">
              GSP
            </div>
            <div>
              <div class="flex items-center gap-2">
                <span class="text-xs font-black text-white uppercase">{{ selectedClient?.razon_social || selectedClient?.name_empresa || 'Cliente Mandante' }}</span>
                <span class="text-[10px] font-mono text-slate-400">RUT: {{ opportunity.rut_cliente || 'No registrado' }}</span>
                <span class="text-[10px] text-slate-400">| Contacto: {{ opportunity.contacto_nombre }} ({{ opportunity.contacto_telefono }})</span>
              </div>
              <div class="text-[11px] text-slate-400 mt-0.5 flex gap-4">
                <span>Cotización: <strong class="text-amber-500 font-mono">{{ antecedentes.identificador_formal || 'COT-2026-042' }}</strong></span>
                <span>Antecedente Distancia: <strong class="text-amber-400 font-mono">{{ opportunity.distancia_km ? opportunity.distancia_km + ' km' : 'S/I' }}</strong></span>
                <span>Política Operacional:
                  <strong v-if="operacionesAssignment.regimen_operacional === 'RURAL'" class="font-mono text-amber-400">RURAL</strong>
                  <strong v-else-if="operacionesAssignment.regimen_operacional === 'URBANO'" class="font-mono text-blue-400">URBANO</strong>
                  <strong v-else class="font-mono text-red-400 animate-pulse">PENDIENTE (OBLIGATORIO)</strong>
                </span>
                <span>Moneda: <strong class="text-white font-mono">{{ comercial.moneda }}</strong></span>
                <span>Total Net Cotizado: <strong class="text-amber-400 font-mono">{{ formatCurrency(totalNetoComercial) }}</strong></span>
              </div>
            </div>
          </div>
          <div>
            <span v-if="diffsCount > 0" class="px-3 py-1 bg-amber-500/10 border border-amber-500/30 text-amber-400 text-xs font-bold rounded-lg flex items-center gap-1.5">
              ⚠️ {{ diffsCount }} Modificaciones Registradas (Aprobado con observaciones)
            </span>
            <span v-else class="px-3 py-1 bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-bold rounded-lg flex items-center gap-1.5">
              ✅ Sin Modificaciones (Aprobado sin observaciones)
            </span>
          </div>
        </div>

        <!-- Secciones A + B Unificadas en Panel Continuo -->
        <div v-if="isRequerimientoAprobado" class="bg-amber-500/10 border border-amber-500/30 rounded-xl p-3 flex justify-between items-center text-xs text-amber-300 font-bold mb-4">
          <span class="flex items-center gap-2">
            <span>🔒</span> Etapa Concluida y Aprobada (Solo Lectura) — Los antecedentes del servicio están convalidados.
          </span>
        </div>

        <!-- BANNER TRAZA DE DEVOLUCIÓN PREVIA DESDE OPERACIONES -->
        <div v-if="opportunity.motivo_reverso_verificacion" class="bg-red-950/35 border border-red-500/40 rounded-xl p-3.5 flex flex-wrap items-start justify-between gap-3">
          <div class="space-y-1">
            <div class="flex flex-wrap items-center gap-2">
              <span class="px-2 py-0.5 rounded bg-red-500/20 text-red-300 border border-red-500/30 text-[10px] font-black uppercase tracking-wider">↩️ Antecedente de Devolución a Comercial</span>
              <span v-if="opportunity.fecha_reverso_verificacion" class="text-[11px] text-slate-300 font-mono">
                📅 Fecha Devolución: <strong class="text-amber-300">{{ formatearFechaHoraReverso(opportunity.fecha_reverso_verificacion) }}</strong>
              </span>
              <span v-if="opportunity.usuario_reverso_verificacion?.nombre" class="text-[11px] text-slate-400">
                | Devuelto por: <strong class="text-white">{{ opportunity.usuario_reverso_verificacion.nombre }}</strong>
              </span>
            </div>
            <p class="text-xs text-red-200 leading-relaxed">
              <strong class="text-red-300">Motivo de Rechazo / Devolución:</strong> {{ opportunity.motivo_reverso_verificacion }}
            </p>
          </div>
        </div>

        <!-- PANEL DE DEFINICIÓN DE POLÍTICA OPERACIONAL (URBANO / RURAL) Y FACULTAD DE DEVOLUCIÓN A COMERCIAL -->
        <div
          class="bg-[#050810] border rounded-xl p-4 space-y-3 transition-all"
          :class="!operacionesAssignment.regimen_operacional ? 'border-red-500/60 ring-1 ring-red-500/30' : 'border-indigo-500/30'"
        >
          <div class="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-2.5">
            <div class="flex items-center gap-2">
              <span class="text-base">🧭</span>
              <div>
                <div class="flex items-center gap-2">
                  <h4 class="text-xs font-black text-white uppercase tracking-wider">Definición de Política Operacional (Urbana / Rural) <span class="text-red-400">*</span></h4>
                  <span v-if="!operacionesAssignment.regimen_operacional" class="px-2 py-0.5 rounded bg-red-500/20 border border-red-500/40 text-red-300 text-[10px] font-black uppercase tracking-wider">
                    ⚠️ Respuesta Obligatoria de Operaciones
                  </span>
                  <span v-else class="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-[10px] font-black uppercase tracking-wider">
                    ✓ Respondida: {{ operacionesAssignment.regimen_operacional }}
                  </span>
                </div>
                <p class="text-[11px] text-slate-400">El Coordinador de Operaciones debe seleccionar obligatoriamente la política aplicable para el cobro al cliente (EDP) y el pago de horas del operador (RRHH).</p>
              </div>
            </div>
            <button
              v-if="estadoDbActual === ESTADOS_DB.VALIDACION_DIFF"
              type="button"
              @click="volverACotizar"
              class="px-3 py-1.5 rounded-lg text-[11px] font-bold bg-red-500/15 hover:bg-red-500/25 text-red-300 border border-red-500/40 transition-all flex items-center gap-1.5 cursor-pointer"
              title="Devolver la oportunidad a Preventa Comercial si la estructura cotizada no se ajusta a la realidad operativa"
            >
              <span>↩️ Devolver a Preventa Comercial</span>
            </button>
          </div>

          <div class="grid grid-cols-1 lg:grid-cols-3 gap-3 items-stretch">
            <!-- Antecedente de Distancia -->
            <div class="bg-[#0a0f1e] border border-white/10 rounded-lg p-3 flex items-center justify-between">
              <div>
                <span class="text-[10px] text-slate-400 uppercase font-bold block">Antecedente Distancia (Ida desde Base)</span>
                <div class="flex items-center gap-2 mt-1">
                  <input
                    type="number"
                    v-model.number="opportunity.distancia_km"
                    :disabled="isRequerimientoAprobado"
                    min="1"
                    class="w-24 bg-[#050810] border border-white/15 rounded px-2 py-1 text-xs text-amber-400 font-mono font-bold outline-none focus:border-amber-500 disabled:opacity-60"
                  />
                  <span class="text-xs text-slate-300 font-mono">km</span>
                </div>
              </div>
              <span class="text-[10px] font-mono px-2 py-1 rounded bg-white/5 text-slate-300 border border-white/10">
                Ref: {{ Number(opportunity.distancia_km || 0) > 30 ? '&gt; 30 km' : '≤ 30 km' }}
              </span>
            </div>

            <!-- Opción Política Urbana -->
            <button
              type="button"
              :disabled="isRequerimientoAprobado"
              @click="seleccionarPoliticaOperacional('URBANO')"
              class="text-left rounded-lg p-3 border transition-all cursor-pointer disabled:cursor-not-allowed"
              :class="operacionesAssignment.regimen_operacional === 'URBANO'
                ? 'bg-blue-500/15 border-blue-500 ring-1 ring-blue-500/40'
                : 'bg-[#0a0f1e] border-white/10 hover:border-white/25 opacity-75'"
            >
              <div class="flex items-center justify-between mb-1">
                <span class="text-xs font-black uppercase text-blue-300">🏙️ Política Urbana</span>
                <span v-if="operacionesAssignment.regimen_operacional === 'URBANO'" class="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-blue-500 text-white">Seleccionada</span>
                <span v-else class="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-white/5 text-slate-400 border border-white/10">Clic para elegir</span>
              </div>
              <p class="text-[10px] text-slate-300 leading-relaxed">
                • <strong>Cliente (EDP):</strong> Cobro desde salida de base hasta término en obra.<br>
                • <strong>Operador (RRHH):</strong> Sin pago de traslado (solo horas reportadas).
              </p>
            </button>

            <!-- Opción Política Rural -->
            <button
              type="button"
              :disabled="isRequerimientoAprobado"
              @click="seleccionarPoliticaOperacional('RURAL')"
              class="text-left rounded-lg p-3 border transition-all cursor-pointer disabled:cursor-not-allowed"
              :class="operacionesAssignment.regimen_operacional === 'RURAL'
                ? 'bg-amber-500/15 border-amber-500 ring-1 ring-amber-500/40'
                : 'bg-[#0a0f1e] border-white/10 hover:border-white/25 opacity-75'"
            >
              <div class="flex items-center justify-between mb-1">
                <span class="text-xs font-black uppercase text-amber-300">🌲 Política Rural</span>
                <span v-if="operacionesAssignment.regimen_operacional === 'RURAL'" class="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-amber-500 text-black">Seleccionada</span>
                <span v-else class="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-white/5 text-slate-400 border border-white/10">Clic para elegir</span>
              </div>
              <p class="text-[10px] text-slate-300 leading-relaxed">
                • <strong>Cliente (EDP):</strong> Cobro desde inicio hasta término en obra.<br>
                • <strong>Operador (RRHH):</strong> Si hrs reales &lt; mínimas, solo se paga la diferencia positiva.
              </p>
            </button>
          </div>
        </div>
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <!-- Columna Izquierda: Pestaña A (Datos Servicio & Visita con MAPA Completo) -->
          <fieldset :disabled="isRequerimientoAprobado" class="bg-[#050810] border border-white/10 rounded-xl p-5 space-y-4">
            <span class="text-xs font-bold text-amber-500 uppercase tracking-wider block border-b border-white/5 pb-2">
              📍 Pestaña A: Datos Servicio & Visita a Terreno (Con Visor de Mapa)
            </span>
            
            <div class="space-y-3">
              <div>
                <label class="block text-[10px] text-slate-400 font-semibold mb-1">
                  Nombre de la Obra
                  <span v-if="hasDiff('obra_nombre')" class="line-through text-red-400 font-mono text-[10px] bg-red-500/10 px-1 py-0.5 rounded border border-red-500/20 ml-1">Orig: {{ getOriginalValue('obra_nombre') }}</span>
                </label>
                <input type="text" v-model="siteVisit.obra_nombre" class="w-full bg-[#0a0f1e] border rounded px-2.5 py-1.5 text-xs text-white" :class="hasDiff('obra_nombre') ? 'border-red-500/60 bg-red-500/5' : 'border-white/10'" />
              </div>
              <div class="grid grid-cols-2 gap-3">
                <div>
                  <label class="block text-[10px] text-slate-400 font-semibold mb-1">
                    Dirección de la Obra
                    <span v-if="hasDiff('obra_direccion')" class="line-through text-red-400 font-mono text-[10px] bg-red-500/10 px-1 py-0.5 rounded border border-red-500/20 ml-1">Orig: {{ getOriginalValue('obra_direccion') }}</span>
                  </label>
                  <input type="text" v-model="siteVisit.obra_direccion" class="w-full bg-[#0a0f1e] border rounded px-2.5 py-1.5 text-xs text-white" :class="hasDiff('obra_direccion') ? 'border-red-500/60 bg-red-500/5' : 'border-white/10'" />
                </div>
                <div>
                  <label class="block text-[10px] text-slate-400 font-semibold mb-1">
                    Ciudad de la Obra
                    <span v-if="hasDiff('obra_ciudad')" class="line-through text-red-400 font-mono text-[10px] bg-red-500/10 px-1 py-0.5 rounded border border-red-500/20 ml-1">Orig: {{ getOriginalValue('obra_ciudad') }}</span>
                  </label>
                  <input type="text" v-model="siteVisit.obra_ciudad" class="w-full bg-[#0a0f1e] border rounded px-2.5 py-1.5 text-xs text-white" :class="hasDiff('obra_ciudad') ? 'border-red-500/60 bg-red-500/5' : 'border-white/10'" />
                </div>
              </div>

              <div class="grid grid-cols-2 gap-3">
                <div>
                  <label class="block text-[10px] text-slate-400 font-semibold mb-1">
                    Tipo de Carga
                    <span v-if="hasDiff('tipo_carga')" class="line-through text-red-400 font-mono text-[10px] bg-red-500/10 px-1 py-0.5 rounded border border-red-500/20 ml-1">Orig: {{ getOriginalValue('tipo_carga') }}</span>
                  </label>
                  <input type="text" v-model="siteVisit.tipo_carga" class="w-full bg-[#0a0f1e] border rounded px-2.5 py-1.5 text-xs text-white" :class="hasDiff('tipo_carga') ? 'border-red-500/60 bg-red-500/5' : 'border-white/10'" />
                </div>
                <div>
                  <label class="block text-[10px] text-slate-400 font-semibold mb-1">
                    Peso Carga (Ton/Kg)
                    <span v-if="hasDiff('peso_carga')" class="line-through text-red-400 font-mono text-[10px] bg-red-500/10 px-1 py-0.5 rounded border border-red-500/20 ml-1">Orig: {{ getOriginalValue('peso_carga') }}</span>
                  </label>
                  <input type="text" v-model="siteVisit.peso_carga" class="w-full bg-[#0a0f1e] border rounded px-2.5 py-1.5 text-xs text-white" :class="hasDiff('peso_carga') ? 'border-red-500/60 bg-red-500/5' : 'border-white/10'" />
                </div>
              </div>

              <div class="grid grid-cols-2 gap-3">
                <div>
                  <label class="block text-[10px] text-slate-400 font-semibold mb-1">
                    Radios (m)
                    <span v-if="hasDiff('radios_trabajo')" class="line-through text-red-400 font-mono text-[10px] bg-red-500/10 px-1 py-0.5 rounded border border-red-500/20 ml-1">Orig: {{ getOriginalValue('radios_trabajo') }}</span>
                  </label>
                  <input type="text" v-model="siteVisit.radios_trabajo" class="w-full bg-[#0a0f1e] border rounded px-2.5 py-1.5 text-xs text-white" :class="hasDiff('radios_trabajo') ? 'border-red-500/60 bg-red-500/5' : 'border-white/10'" />
                </div>
                <div>
                  <label class="block text-[10px] text-slate-400 font-semibold mb-1">
                    Alturas (m)
                    <span v-if="hasDiff('alturas_trabajo')" class="line-through text-red-400 font-mono text-[10px] bg-red-500/10 px-1 py-0.5 rounded border border-red-500/20 ml-1">Orig: {{ getOriginalValue('alturas_trabajo') }}</span>
                  </label>
                  <input type="text" v-model="siteVisit.alturas_trabajo" class="w-full bg-[#0a0f1e] border rounded px-2.5 py-1.5 text-xs text-white" :class="hasDiff('alturas_trabajo') ? 'border-red-500/60 bg-red-500/5' : 'border-white/10'" />
                </div>
                <div class="col-span-2">
                  <label class="block text-[10px] text-slate-400 font-semibold mb-1">
                    Volumen (LxAxA)
                    <span v-if="hasDiff('volumen_carga')" class="line-through text-red-400 font-mono text-[10px] bg-red-500/10 px-1 py-0.5 rounded border border-red-500/20 ml-1">Orig: {{ getOriginalValue('volumen_carga') }}</span>
                  </label>
                  <input type="text" v-model="siteVisit.volumen_carga" class="w-full bg-[#0a0f1e] border rounded px-2.5 py-1.5 text-xs text-white" :class="hasDiff('volumen_carga') ? 'border-red-500/60 bg-red-500/5' : 'border-white/10'" />
                </div>
              </div>

              <div>
                <label class="block text-[10px] text-slate-400 font-semibold mb-1">
                  Detalle del Servicio a realizar
                  <span v-if="hasDiff('detalle_servicio')" class="line-through text-red-400 font-mono text-[10px] bg-red-500/10 px-1 py-0.5 rounded border border-red-500/20 ml-1">Orig: {{ getOriginalValue('detalle_servicio') || '(Vacío)' }}</span>
                </label>
                <textarea v-model="siteVisit.detalle_servicio" rows="2" class="w-full bg-[#0a0f1e] border rounded p-2 text-xs text-white outline-none resize-none" :class="hasDiff('detalle_servicio') ? 'border-red-500/60 bg-red-500/5' : 'border-white/10'"></textarea>
              </div>

              <!-- Componente Mapa Selector Interactivo -->
              <div class="pt-2">
                <span class="text-[10px] font-bold text-slate-300 uppercase tracking-wider block mb-1">🗺️ Coordenadas & Visor de Mapa en Terreno</span>
                <MapSelector v-model:lat="siteVisit.lat" v-model:lng="siteVisit.lng" />
              </div>
            </div>
          </fieldset>

          <!-- Columna Derecha: Pestaña B (Estructurador de Servicios IDÉNTICO A PREVENTA) -->
          <div class="space-y-6">
            <fieldset :disabled="isRequerimientoAprobado" class="bg-[#050810] border border-white/10 rounded-xl p-5 space-y-4">
              <div class="flex justify-between items-center border-b border-white/5 pb-2">
                <span class="text-xs font-bold text-amber-500 uppercase tracking-wider">
                  📋 Pestaña B: Estructurador de Servicios (Idéntico a Preventa)
                </span>
                <button @click="agregarLinea" class="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-500 text-white rounded text-[10px] font-bold transition-all">
                  + Agregar Línea
                </button>
              </div>

              <div class="border border-white/5 rounded-lg bg-black/20 overflow-x-auto overflow-y-auto">
                <table class="w-full text-left text-xs min-w-[760px]">
                  <thead>
                    <tr class="bg-white/5 border-b border-white/5 text-slate-400 font-bold uppercase text-[9px] tracking-wide">
                      <th class="p-2 min-w-[120px]">Categoría</th>
                      <th class="p-2 min-w-[120px]">Subcategoría</th>
                      <th class="p-2 min-w-[140px]">Descripción / Equipo</th>
                      <th class="p-2 min-w-[110px]">Unidad</th>
                      <th class="p-2 text-center min-w-[130px]">Cantidad(es)</th>
                      <th class="p-2 text-right min-w-[85px]">Valor Unit.</th>
                      <th class="p-2 text-right min-w-[95px]">Subtotal</th>
                      <th class="p-2 text-center min-w-[28px]"></th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-white/5">
                    <tr v-for="(line, idx) in lines" :key="idx" class="transition-colors" :class="!isOriginalLine(idx) ? 'bg-red-500/[0.04] border-l-2 border-l-red-500' : 'hover:bg-white/[0.02]'">
                      <td class="p-2">
                        <div v-if="!isOriginalLine(idx)" class="mb-1">
                          <span class="inline-block px-1.5 py-0.5 bg-red-500/20 text-red-300 border border-red-500/40 rounded text-[9px] font-bold uppercase tracking-wider">
                            ⚠️ + Nueva Línea Operativa
                          </span>
                        </div>
                        <select 
                          v-model="line.tipo" 
                          @change="onTipoChange(line)" 
                          class="bg-[#0a0f1e] border rounded px-2 py-1 text-[11px] text-white outline-none w-28 transition-colors" 
                          :class="(hasDiff('equipo_tipo', idx) || !isOriginalLine(idx)) ? 'border-red-500 bg-red-500/10 ring-1 ring-red-500/40 text-red-200 font-semibold' : 'border-white/10'" 
                        >
                          <option value="" class="bg-[#0a0f1e] text-slate-300">-- Tipo --</option>
                          <option v-for="cat in dbCategories" :key="cat.id_categoria" :value="cat.nombre_categoria" class="bg-[#0a0f1e] text-white">
                            {{ cat.nombre_categoria }}
                          </option>
                        </select>
                        <div v-if="hasDiff('equipo_tipo', idx)" class="text-[9px] text-red-400 font-mono mt-0.5 line-through">
                          Orig: {{ getOriginalValue('equipo_tipo', idx) || '(Vacío)' }}
                        </div>
                      </td>
                      <td class="p-2">
                        <select 
                          v-model="line.subcategoria" 
                          class="bg-[#0a0f1e] border rounded px-2 py-1 text-[11px] text-white outline-none w-full transition-colors" 
                          :class="(hasDiff('equipo_subcategoria', idx) || !isOriginalLine(idx)) ? 'border-red-500 bg-red-500/10 ring-1 ring-red-500/40 text-red-200 font-semibold' : 'border-white/10'" 
                        >
                          <option value="" class="bg-[#0a0f1e] text-slate-300">-- Seleccionar --</option>
                          <option v-for="sub in getSubcategoriesForType(line.tipo)" :key="sub.id_subcategoria" :value="sub.nombre_subcategoria" class="bg-[#0a0f1e] text-white">
                            {{ sub.nombre_subcategoria }}
                          </option>
                        </select>
                        <div v-if="hasDiff('equipo_subcategoria', idx)" class="text-[9px] text-red-400 font-mono mt-0.5 line-through truncate max-w-[120px]" :title="getOriginalValue('equipo_subcategoria', idx)">
                          Orig: {{ getOriginalValue('equipo_subcategoria', idx) || '(Vacío)' }}
                        </div>
                      </td>
                      <td class="p-2">
                        <input 
                          type="text" 
                          v-model="line.descripcion" 
                          placeholder="Ej: Liebherr LTM 1220..." 
                          class="w-full bg-[#0a0f1e] border rounded px-2 py-1 text-xs text-white transition-colors" 
                          :class="(hasDiff('equipo_descripcion', idx) || !isOriginalLine(idx)) ? 'border-red-500 bg-red-500/10 ring-1 ring-red-500/40 text-red-200 font-semibold' : 'border-white/10'" 
                        />
                        <div v-if="hasDiff('equipo_descripcion', idx)" class="text-[9px] text-red-400 font-mono mt-0.5 line-through truncate max-w-[200px]" :title="getOriginalValue('equipo_descripcion', idx)">
                          Orig: {{ getOriginalValue('equipo_descripcion', idx) || '(Vacío)' }}
                        </div>
                      </td>
                      <td class="p-2">
                        <select 
                          v-model="line.unidad" 
                          @change="onUnidadChange(line)"
                          class="bg-[#0a0f1e] border rounded px-2 py-1 text-[11px] text-white outline-none w-full transition-colors" 
                          :class="[
                            (hasDiff('equipo_unidad', idx) || !isOriginalLine(idx)) ? 'border-red-500 bg-red-500/10 ring-1 ring-red-500/40 text-red-200 font-semibold' : 'border-white/10'
                          ]" 
                        >
                          <template v-if="line.tipo === 'TRASLADOS'">
                            <option value="TRASLADO IDA" class="bg-[#0a0f1e] text-white">TRASLADO IDA</option>
                            <option value="TRASLADO RETORNO" class="bg-[#0a0f1e] text-white">TRASLADO RETORNO</option>
                            <option value="TRASLADO IDA/VUELTA" class="bg-[#0a0f1e] text-white">TRASLADO IDA/VUELTA</option>
                            <option v-if="line.unidad === 'Traslado'" value="Traslado" class="bg-[#0a0f1e] text-white">Traslado (Estándar)</option>
                          </template>
                          <template v-else>
                            <option value="Horas Diarias Minimas" class="bg-[#0a0f1e] text-white">Horas Diarias Minimas</option>
                            <option value="Horas Mes Minimas" class="bg-[#0a0f1e] text-white">Horas Mes Minimas</option>
                            <option value="Traslado" class="bg-[#0a0f1e] text-white">Traslado</option>
                            <option value="Valor Fijo" class="bg-[#0a0f1e] text-white">Valor Fijo</option>
                            <option value="Diario" class="bg-[#0a0f1e] text-white">Diario</option>
                          </template>
                        </select>
                        <div v-if="hasDiff('equipo_unidad', idx)" class="text-[9px] text-red-400 font-mono mt-0.5 line-through">
                          Orig: {{ getOriginalValue('equipo_unidad', idx) }}
                        </div>
                      </td>
                      <td class="p-2">
                        <!-- Horas Diarias Minimas: Días (1..30) y Horas (1..24) -->
                        <template v-if="line.unidad === 'Horas Diarias Minimas'">
                          <div class="flex items-center justify-center gap-1.5 bg-slate-900/50 p-1 rounded border transition-colors" :class="!isOriginalLine(idx) ? 'border-red-500/50 bg-red-500/10 ring-1 ring-red-500/30' : 'border-white/5'">
                            <div class="flex items-center gap-1">
                              <span class="text-[10px] text-slate-400 font-mono">Días:</span>
                              <input 
                                type="number" 
                                v-model.number="line.cantidad_dias" 
                                @input="line.cantidad = line.cantidad_dias"
                                min="1" 
                                max="30" 
                                class="w-12 bg-[#0a0f1e] border rounded px-1 py-1 text-center text-xs text-white font-mono"
                                :class="(line.cantidad_dias < 1 || line.cantidad_dias > 30) ? 'border-red-500 text-red-300' : 'border-white/10'"
                                title="Cantidad de Días (1 a 30)"
                              />
                            </div>
                            <div class="flex items-center gap-1">
                              <span class="text-[10px] text-amber-400 font-mono">Horas:</span>
                              <input 
                                type="number" 
                                v-model.number="line.cantidad_horas" 
                                @input="line.pisoMinimo = line.cantidad_horas"
                                min="1" 
                                max="24" 
                                step="0.5" 
                                class="w-14 bg-[#0a0f1e] border rounded px-1 py-1 text-center text-xs text-amber-300 font-mono"
                                :class="(line.cantidad_horas < 1 || line.cantidad_horas > 24) ? 'border-red-500 text-red-300' : 'border-amber-500/40'"
                                title="Cantidad de Horas (1 a 24)"
                              />
                            </div>
                          </div>
                        </template>
                        <!-- Horas Mes Minimas: Meses (>= 1) y Horas (> 1) -->
                        <template v-else-if="line.unidad === 'Horas Mes Minimas' || line.unidad === 'Horas Mensuales Minimas'">
                          <div class="flex items-center justify-center gap-1.5 bg-slate-900/50 p-1 rounded border transition-colors" :class="!isOriginalLine(idx) ? 'border-red-500/50 bg-red-500/10 ring-1 ring-red-500/30' : 'border-white/5'">
                            <div class="flex items-center gap-1">
                              <span class="text-[10px] text-slate-400 font-mono">Meses:</span>
                              <input 
                                type="number" 
                                v-model.number="line.cantidad_meses" 
                                @input="line.cantidad = line.cantidad_meses"
                                min="1" 
                                class="w-12 bg-[#0a0f1e] border rounded px-1 py-1 text-center text-xs text-white font-mono"
                                :class="line.cantidad_meses < 1 ? 'border-red-500 text-red-300' : 'border-white/10'"
                                title="Cantidad de Meses (>= 1)"
                              />
                            </div>
                            <div class="flex items-center gap-1">
                              <span class="text-[10px] text-amber-400 font-mono">Horas:</span>
                              <input 
                                type="number" 
                                v-model.number="line.cantidad_horas" 
                                @input="line.pisoMinimo = line.cantidad_horas"
                                min="2" 
                                class="w-16 bg-[#0a0f1e] border rounded px-1 py-1 text-center text-xs text-amber-300 font-mono"
                                :class="line.cantidad_horas <= 1 ? 'border-red-500 text-red-300' : 'border-amber-500/40'"
                                title="Cantidad de Horas (> 1)"
                              />
                            </div>
                          </div>
                        </template>
                        <!-- Valor Fijo / Traslado: Cobro Único (SPEC-128: Sin Cantidad) -->
                        <template v-else-if="line.unidad === 'Valor Fijo' || line.tipo === 'TRASLADOS' || String(line.unidad || '').startsWith('TRASLADO')">
                          <div class="flex items-center justify-center gap-1 bg-slate-900/50 px-2 py-1.5 rounded border transition-colors" :class="!isOriginalLine(idx) ? 'border-red-500/50 bg-red-500/10 ring-1 ring-red-500/30' : 'border-white/5'">
                            <span class="text-[10px] text-amber-400 font-mono font-bold uppercase">Cobro Único</span>
                          </div>
                        </template>
                        <!-- Cantidad (>= 1) -->
                        <template v-else>
                          <div class="flex items-center justify-center gap-1 bg-slate-900/50 p-1 rounded border transition-colors" :class="!isOriginalLine(idx) ? 'border-red-500/50 bg-red-500/10 ring-1 ring-red-500/30' : 'border-white/5'">
                            <span class="text-[10px] text-slate-400 font-mono">Cantidad:</span>
                            <input 
                              type="number" 
                              v-model.number="line.cantidad" 
                              min="1" 
                              class="w-16 bg-[#0a0f1e] border rounded px-1 py-1 text-center text-xs text-white font-mono"
                              :class="line.cantidad < 1 ? 'border-red-500 text-red-300' : 'border-white/10'"
                              title="Cantidad (>= 1)"
                            />
                          </div>
                        </template>
                      </td>
                      <td class="p-2">
                        <div class="relative flex items-center">
                          <span class="absolute left-2 text-slate-500 text-xs font-mono select-none pointer-events-none">$</span>
                          <input 
                            disabled 
                            type="text" 
                            :value="formatInputMiles(line.valorUnitario)" 
                            class="w-full bg-[#0a0f1e] border rounded pl-5 pr-2 py-1 text-right text-xs text-slate-300 font-mono opacity-60 cursor-not-allowed transition-colors" 
                            :class="(!isOriginalLine(idx) || hasDiff('equipo_valor', idx)) ? 'border-red-500/60 bg-red-500/5 ring-1 ring-red-500/30' : 'border-white/10'" 
                            :title="hasDiff('equipo_valor', idx) ? ('Valor preventa: ' + formatCurrency(getOriginalValue('equipo_valor', idx))) : 'No puede modificar el precio base de la cotización en Operaciones.'" 
                          />
                        </div>
                      </td>
                      <td class="p-2 text-right font-bold text-amber-400 font-mono">
                        {{ formatCurrency(calcularSubtotalOperaciones(line, idx)) }}
                      </td>
                      <td class="p-2 text-center">
                        <button @click="eliminarLinea(idx)" class="text-slate-500 hover:text-red-400 cursor-pointer" title="Eliminar línea">
                          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg>
                        </button>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <!-- CONDICIÓN DEL SERVICIO (PROGRAMADO / DISPONIBLE) E INDICADORES DE VIÁTICOS EDITABLES EN VALIDACIÓN DE OPERACIONES -->
              <div class="bg-[#0a0f1e]/90 border border-white/10 rounded-xl p-3.5 space-y-3">
                <div class="flex flex-wrap items-center justify-between gap-3 border-b border-white/5 pb-2.5">
                  <div>
                    <label class="block text-[11px] font-bold text-white uppercase tracking-wider">
                      1. Condición del Servicio (Validación Operaciones) <span class="text-red-400">*</span>
                      <span v-if="hasDiff('condicion_servicio')" class="line-through text-red-400 font-mono text-[10px] bg-red-500/10 px-1.5 py-0.5 rounded border border-red-500/20 ml-1">
                        Orig: {{ getOriginalValue('condicion_servicio') }}
                      </span>
                    </label>
                    <span class="text-[10px] text-slate-400">Operaciones puede confirmar o corregir si el servicio es Programado o A Disponibilidad</span>
                  </div>
                  <div class="flex flex-wrap items-center gap-2">
                    <label
                      class="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs cursor-pointer font-bold transition-all"
                      :class="comercial.condicion_servicio === 'programado'
                        ? 'bg-amber-500/20 border-amber-400 text-amber-300 ring-1 ring-amber-500/40'
                        : 'bg-[#050810] border-white/10 text-slate-300 hover:border-white/25'"
                    >
                      <input type="radio" v-model="comercial.condicion_servicio" value="programado" class="accent-amber-500" />
                      <span>{{ comercial.condicion_servicio === 'programado' ? '✓ ' : '' }}Programado (Reserva a todo evento)</span>
                    </label>
                    <label
                      class="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs cursor-pointer font-bold transition-all"
                      :class="comercial.condicion_servicio === 'disponibilidad'
                        ? 'bg-amber-500/20 border-amber-400 text-amber-300 ring-1 ring-amber-500/40'
                        : 'bg-[#050810] border-white/10 text-slate-300 hover:border-white/25'"
                    >
                      <input type="radio" v-model="comercial.condicion_servicio" value="disponibilidad" class="accent-amber-500" />
                      <span>{{ comercial.condicion_servicio === 'disponibilidad' ? '✓ ' : '' }}A Disponibilidad (Sujeto a disponibilidad)</span>
                    </label>
                  </div>
                </div>

                <div class="space-y-2">
                  <div class="flex flex-wrap justify-between items-center gap-2">
                    <span class="text-[11px] font-bold text-amber-400 uppercase tracking-wider">
                      2. Indicadores de Traslado, Alimentación y Alojamiento (Validación / Modificación Operativa)
                    </span>
                    <span class="text-[10px] text-slate-400">Permite a Operaciones asignar o corregir Alimentación, Traslado y Alojamiento</span>
                  </div>
                  <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div class="bg-[#050810] p-2 rounded border transition-colors space-y-1" :class="hasDiff('traslado_costeado') ? 'border-red-500/60 bg-red-500/5' : (!comercial.pensiones.traslado_costeado ? 'border-red-500/80 bg-red-500/10' : 'border-white/10')">
                      <label class="block text-[10px] text-slate-300 font-bold uppercase truncate">
                        Traslado <span class="text-red-400">*</span>
                        <span v-if="hasDiff('traslado_costeado')" class="line-through text-red-400 font-mono text-[9px] ml-1">Orig: {{ getOriginalValue('traslado_costeado') }}</span>
                      </label>
                      <select v-model="comercial.pensiones.traslado_costeado" class="w-full bg-[#0a0f1e] border border-white/10 rounded px-2 py-1.5 text-[11px] text-white outline-none focus:border-amber-500">
                        <option value="">-- Seleccionar --</option>
                        <option value="CLIENTE">Costeado por Cliente</option>
                        <option value="SAN_PABLO">Costeado por San Pablo</option>
                      </select>
                    </div>
                    <div class="bg-[#050810] p-2 rounded border transition-colors space-y-1" :class="hasDiff('alimentacion_costeado') ? 'border-red-500/60 bg-red-500/5' : (!comercial.pensiones.alimentacion_costeado ? 'border-red-500/80 bg-red-500/10' : 'border-white/10')">
                      <label class="block text-[10px] text-slate-300 font-bold uppercase truncate">
                        Alimentación <span class="text-red-400">*</span>
                        <span v-if="hasDiff('alimentacion_costeado')" class="line-through text-red-400 font-mono text-[9px] ml-1">Orig: {{ getOriginalValue('alimentacion_costeado') }}</span>
                      </label>
                      <select v-model="comercial.pensiones.alimentacion_costeado" @change="sincronizarAlimentacionPensiones" class="w-full bg-[#0a0f1e] border border-white/10 rounded px-2 py-1.5 text-[11px] text-white outline-none focus:border-amber-500">
                        <option value="">-- Seleccionar --</option>
                        <option value="CLIENTE">Costeado por Cliente</option>
                        <option value="SAN_PABLO">Costeado por San Pablo</option>
                      </select>
                    </div>
                    <div class="bg-[#050810] p-2 rounded border transition-colors space-y-1" :class="hasDiff('alojamiento_costeado') ? 'border-red-500/60 bg-red-500/5' : (!comercial.pensiones.alojamiento_costeado ? 'border-red-500/80 bg-red-500/10' : 'border-white/10')">
                      <label class="block text-[10px] text-slate-300 font-bold uppercase truncate">
                        Alojamiento <span class="text-red-400">*</span>
                        <span v-if="hasDiff('alojamiento_costeado')" class="line-through text-red-400 font-mono text-[9px] ml-1">Orig: {{ getOriginalValue('alojamiento_costeado') }}</span>
                      </label>
                      <select v-model="comercial.pensiones.alojamiento_costeado" class="w-full bg-[#0a0f1e] border border-white/10 rounded px-2 py-1.5 text-[11px] text-white outline-none focus:border-amber-500">
                        <option value="">-- Seleccionar --</option>
                        <option value="CLIENTE">Costeado por Cliente</option>
                        <option value="SAN_PABLO">Costeado por San Pablo</option>
                      </select>
                    </div>
                  </div>
                </div>
              </div>

              <div>
                <label class="block text-[10px] text-slate-400 font-semibold mb-1">Observaciones de Operaciones / Motivos de Ajuste:</label>
                <textarea v-model="operacionesAssignment.observaciones_operaciones" :disabled="estadoDbActual >= ESTADOS_DB.ASIGNACION_RECURSOS" rows="2" placeholder="Detalle observaciones o razones de modificación..." class="w-full bg-[#0a0f1e] border border-white/10 rounded p-2 text-xs text-white outline-none resize-none disabled:opacity-75 disabled:bg-slate-900/60"></textarea>
              </div>
            </fieldset>

            <!-- GESTIÓN DE VISITAS TÉCNICAS A TERRENO (DEBAJO DEL ESTRUCTURADOR) -->
            <div class="bg-[#050810] border border-amber-500/30 rounded-xl p-4 space-y-3">
              <div class="flex items-center justify-between border-b border-white/5 pb-2">
                <div class="flex items-center gap-2">
                  <span class="text-sm">📍</span>
                  <span class="text-xs font-bold text-white uppercase tracking-wider">Gestión de Visitas Técnicas a Terreno</span>
                </div>
                <button 
                  v-if="visitasDelProyecto.length > 0 && !mostrarFormNuevaVisita"
                  type="button" 
                  @click="iniciarVisitaAdicional" 
                  class="px-2.5 py-1 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-[10px] font-bold rounded uppercase tracking-wider transition-all flex items-center gap-1 cursor-pointer"
                >
                  <span>+ Programar Visita Adicional (Replanteo)</span>
                </button>
              </div>

              <!-- CASO A: NO SOLICITADA EN PREVENTA -->
              <div v-if="!siteVisit.visita_terreno && visitasDelProyecto.length === 0" class="flex flex-col sm:flex-row items-center justify-between gap-3 bg-black/30 border border-white/5 p-3 rounded-lg">
                <div class="text-[11px] text-slate-400">
                  <span>ℹ️ Comercial no requirió visita. Si la maniobra es crítica, puedes exigirla desde aquí.</span>
                </div>
                <button 
                  type="button" 
                  @click="activarVisitaDesdeOperaciones" 
                  class="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black rounded uppercase tracking-wider transition-all shadow cursor-pointer whitespace-nowrap"
                >
                  📍 Exigir Visita Técnica Obligatoria
                </button>
              </div>

              <!-- CASO B: FORMULARIO DE ASIGNACIÓN (SOLICITADA O REPLANTEO) -->
              <div v-else-if="(siteVisit.visita_terreno && visitasDelProyecto.length === 0) || mostrarFormNuevaVisita" class="space-y-3 bg-black/40 border border-white/5 p-3 rounded-lg">
                <div class="flex items-center justify-between text-xs font-bold text-amber-400">
                  <span>{{ mostrarFormNuevaVisita ? 'Programar Nueva Visita (Replanteo)' : 'Asignar Inspector a Terreno' }}</span>
                  <button v-if="mostrarFormNuevaVisita" @click="mostrarFormNuevaVisita = false" class="text-slate-400 hover:text-white text-[11px] cursor-pointer">✕ Cancelar</button>
                </div>

                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label class="block text-[10px] font-bold text-slate-300 uppercase mb-1">Inspector Técnico *:</label>
                    <select v-model="panelVisitaForm.id_tecnico" class="w-full bg-[#0a0f1e] border border-white/10 rounded px-2.5 py-1.5 text-xs text-white outline-none">
                      <option value="">-- Seleccionar Técnico --</option>
                      <option v-for="u in tecnicosInspectores" :key="'tec-p2-'+u.id_user" :value="u.id_user">
                        {{ u.nombre_user || u.name_user || (u.name_frst ? (u.name_frst + ' ' + (u.apellido_pat || '')) : u.username) }} ({{ u.cargo || 'Técnico' }})
                      </option>
                    </select>
                  </div>
                  <div>
                    <label class="block text-[10px] font-bold text-slate-300 uppercase mb-1">Fecha Programada *:</label>
                    <input type="datetime-local" v-model="panelVisitaForm.fecha_programada" class="w-full bg-[#0a0f1e] border border-white/10 rounded px-2.5 py-1.5 text-xs text-white outline-none font-mono" />
                  </div>
                </div>

                <div class="flex justify-end pt-1">
                  <button 
                    type="button" 
                    :disabled="!panelVisitaForm.id_tecnico || !panelVisitaForm.fecha_programada || ejecutandoAccionVisita"
                    @click="asignarInspectorWeb" 
                    class="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black rounded uppercase tracking-wider transition-all disabled:opacity-50 cursor-pointer"
                  >
                    {{ ejecutandoAccionVisita ? 'Asignando...' : '👷 Confirmar Asignación desde la Web' }}
                  </button>
                </div>
              </div>

              <!-- CASO C: LISTADO DE VISITAS DE LA OT -->
              <div v-if="visitasDelProyecto.length > 0" class="space-y-2">
                <div 
                  v-for="v in visitasDelProyecto" 
                  :key="'v-p2-'+v.id_survey"
                  class="bg-black/30 border border-white/5 hover:border-white/10 rounded-lg p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div class="flex items-center gap-2">
                    <span class="font-mono font-bold text-amber-400 text-[11px] bg-white/5 px-1.5 py-0.5 rounded">#{{ v.id_survey }}</span>
                    <div>
                      <div class="flex items-center gap-1.5">
                        <span class="font-bold text-white">{{ siteVisit.obra_nombre || opportunity.nombre_proyecto || 'Visita a Terreno' }}</span>
                        <span 
                          class="text-[9px] px-1.5 py-0.2 rounded font-bold uppercase"
                          :class="v.estado_srv === 'APROBADO' || v.estado_srv === 'VERIFICACION' ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' : (v.estado_srv === 'En Ejecución' || v.estado_srv === 'En Proceso' ? 'bg-blue-500/20 text-blue-300 border border-blue-500/30' : 'bg-amber-500/20 text-amber-300 border border-amber-500/30')"
                        >
                          {{ v.estado_srv || 'PLANIFICADO' }}
                        </span>
                      </div>
                      <div class="text-[10px] text-slate-400 flex gap-2">
                        <span>Técnico: <strong class="text-slate-200">{{ getNombreTecnico(v.id_user, v) }}</strong></span>
                        <span>Fecha: <strong class="text-slate-300 font-mono">{{ v.fecha_plan_ini ? new Date(v.fecha_plan_ini).toLocaleDateString() : 'S/F' }}</strong></span>
                      </div>
                    </div>
                  </div>

                  <!-- BOTONES ACCIÓN VISITA -->
                  <div class="flex items-center gap-2">
                    <!-- Siempre permitir Ver Web en tiempo real -->
                    <a 
                      :href="getSurveyReportUrl(v.id_survey)" 
                      target="_blank" 
                      class="px-2.5 py-1 bg-amber-500/10 hover:bg-amber-500/20 text-amber-400 border border-amber-500/30 font-bold text-[10px] rounded transition-colors no-underline flex items-center gap-1"
                      title="Ver levantamiento en tiempo real en la Web"
                    >
                      🌐 Ver Web
                    </a>

                    <!-- PDF Informe -->
                    <a 
                      v-if="v.estado_srv === 'VERIFICACION' || v.estado_srv === 'APROBADO' || v.id_doc"
                      :href="getArchivoUrl(v.id_doc || v.id_survey)" 
                      target="_blank" 
                      class="px-2.5 py-1 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/30 font-bold text-[10px] rounded transition-colors no-underline flex items-center gap-1"
                      title="Descargar o visualizar informe PDF"
                    >
                      📄 PDF Informe
                    </a>

                    <!-- Reasignar Técnico (disponible si no está aprobado) -->
                    <button 
                      v-if="v.estado_srv !== 'APROBADO'"
                      type="button" 
                      @click="abrirModalReasignacion(v)" 
                      class="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 border border-white/10 font-bold text-[10px] rounded transition-colors cursor-pointer flex items-center gap-1"
                    >
                      🔄 Reasignar
                    </button>
                  </div>
                </div>

                <!-- Modal / Drawer Reasignación Integrado -->
                <div v-if="mostrarModalReasignar" class="bg-black/90 border border-amber-500/40 p-3 rounded-lg space-y-2 mt-2">
                  <div class="text-xs font-bold text-amber-400 flex items-center justify-between">
                    <span>Reasignar Técnico Visita #{{ panelReasignarForm.id_survey }}</span>
                    <button @click="mostrarModalReasignar = false" class="text-slate-400 hover:text-white cursor-pointer">✕</button>
                  </div>
                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label class="block text-[10px] text-slate-300 font-bold mb-0.5">Nuevo Técnico *:</label>
                      <select v-model="panelReasignarForm.nuevo_id_tecnico" class="w-full bg-[#0a0f1e] border border-white/10 rounded px-2 py-1 text-xs text-white outline-none">
                        <option value="">-- Seleccionar Técnico --</option>
                        <option v-for="u in tecnicosInspectores" :key="'reasig-opt-'+u.id_user" :value="u.id_user">
                          {{ u.nombre_user || u.name_user || (u.name_frst ? (u.name_frst + ' ' + (u.apellido_pat || '')) : u.username) }} ({{ u.cargo || 'Técnico' }})
                        </option>
                      </select>
                    </div>
                    <div>
                      <label class="block text-[10px] text-slate-300 font-bold mb-0.5">Motivo de Reasignación *:</label>
                      <input type="text" v-model="panelReasignarForm.motivo_reasignacion" placeholder="Ej: Imprevisto en faena, licencia..." class="w-full bg-[#0a0f1e] border border-white/10 rounded px-2 py-1 text-xs text-white outline-none" />
                    </div>
                    <div class="sm:col-span-2">
                      <label class="block text-[10px] text-slate-300 font-bold mb-0.5">Fecha y Hora Programada (Reprogramación):</label>
                      <div class="grid grid-cols-2 gap-2">
                        <input type="date" v-model="panelReasignarForm.nueva_fecha_plan" class="bg-[#0a0f1e] border border-white/10 rounded px-2 py-1 text-xs text-white outline-none [color-scheme:dark]" />
                        <input type="time" v-model="panelReasignarForm.nueva_hora_plan" class="bg-[#0a0f1e] border border-white/10 rounded px-2 py-1 text-xs text-white outline-none [color-scheme:dark]" />
                      </div>
                    </div>
                  </div>
                  <div class="flex justify-end gap-2 pt-1 border-t border-white/10">
                    <button @click="mostrarModalReasignar = false" type="button" class="px-2.5 py-1 bg-slate-800 text-slate-300 text-xs font-bold rounded cursor-pointer">Cancelar</button>
                    <button 
                      type="button" 
                      :disabled="!panelReasignarForm.nuevo_id_tecnico || !panelReasignarForm.motivo_reasignacion || ejecutandoAccionVisita"
                      @click="confirmarReasignacionTecnico" 
                      class="px-3 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black rounded uppercase tracking-wider disabled:opacity-50 cursor-pointer"
                    >
                      {{ ejecutandoAccionVisita ? 'Guardando...' : 'Confirmar' }}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>

            <div v-if="estadoDbActual >= ESTADOS_DB.ASIGNACION_RECURSOS" class="pt-2">
              <div class="bg-emerald-500/10 border border-emerald-500/30 rounded-xl p-3.5 text-center flex items-center justify-center gap-2 text-xs text-emerald-300 font-bold">
                <svg class="w-4 h-4 text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"></path></svg>
                <span>🔒 Requerimiento Aprobado por Operaciones — Formulario en Modo Lectura</span>
              </div>
            </div>
            <div v-if="opportunity.requiere_acreditacion" class="bg-[#050810] border border-white/10 rounded-xl p-4 space-y-4 mt-2">
              <span class="text-xs font-bold text-amber-500 uppercase tracking-wider block border-b border-white/5 pb-2">
                ✅ Checklist de Acreditaciones Requeridas
              </span>
              <div class="grid grid-cols-1 gap-4">
                <!-- Empresa -->
                <div v-if="opportunity.acreditacion_docs?.empresa && opportunity.acreditacion_docs.empresa.length > 0" class="space-y-2">
                  <h4 class="text-[11px] font-bold text-slate-300 border-b border-white/5 pb-1">🏢 Empresa Mandante</h4>
                  <div v-for="doc in opportunity.acreditacion_docs.empresa" :key="'ch-emp-'+doc" class="flex justify-between items-center text-xs bg-black/40 p-2.5 rounded-lg border border-white/5">
                    <div class="flex items-center gap-2 flex-1 min-w-0 pr-2">
                      <span :class="checkDocVigente(doc, 'empresa') ? 'text-emerald-400 font-bold text-sm' : 'text-red-500 font-bold text-sm'">
                        {{ checkDocVigente(doc, 'empresa') ? '✅' : '❌' }}
                      </span>
                      <span class="text-slate-300 font-medium truncate">{{ extractDocName(doc) }}</span>
                    </div>
                    <div class="flex items-center gap-1.5 flex-shrink-0">
                      <button v-if="checkDocVigente(doc, 'empresa')" @click.stop.prevent="verDocumentoDossier(doc, 'empresa')" type="button" class="cursor-pointer text-[10px] bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 px-2 py-0.5 rounded font-bold border border-emerald-500/40">👁️ Ver</button>
                      <button @click.stop.prevent="abrirModalVincularDoc(doc, 'empresa')" type="button" class="cursor-pointer text-[10px] bg-purple-500/20 hover:bg-purple-500/30 text-purple-300 px-2 py-0.5 rounded font-bold border border-purple-500/40">🔗 Vincular</button>
                      <label class="cursor-pointer text-[10px] bg-blue-500/20 hover:bg-blue-500/30 text-blue-300 px-2 py-0.5 rounded font-bold border border-blue-500/40 transition-all flex items-center gap-0.5">
                        📤 Subir
                        <input type="file" class="hidden" @change="subirArchivoInSitu('empresa', doc, $event)" />
                      </label>
                    </div>
                  </div>
                </div>
                <!-- Equipos -->
                <div v-if="opportunity.acreditacion_docs?.equipos && opportunity.acreditacion_docs.equipos.length > 0" class="space-y-2">
                  <h4 class="text-[11px] font-bold text-amber-400 border-b border-white/5 pb-1">🚜 Equipos Asignados</h4>
                  <div v-for="doc in opportunity.acreditacion_docs.equipos" :key="'ch-eq-'+doc" class="flex justify-between items-center text-xs bg-black/40 p-2.5 rounded-lg border border-white/5">
                    <div class="flex items-center gap-2 flex-1 min-w-0 pr-2">
                      <span :class="checkDocVigente(doc, 'equipos') ? 'text-emerald-400 font-bold text-sm' : 'text-red-500 font-bold text-sm'">
                        {{ checkDocVigente(doc, 'equipos') ? '✅' : '❌' }}
                      </span>
                      <span class="text-slate-300 font-medium truncate">{{ extractDocName(doc) }}</span>
                    </div>
                    <div class="flex items-center gap-1.5 flex-shrink-0">
                      <button v-if="checkDocVigente(doc, 'equipos')" @click.stop.prevent="verDocumentoDossier(doc, 'equipos')" type="button" class="cursor-pointer text-[10px] bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 px-2 py-0.5 rounded font-bold border border-emerald-500/40">👁️ Ver</button>
                      <button @click.stop.prevent="abrirModalVincularDoc(doc, 'equipos')" type="button" class="cursor-pointer text-[10px] bg-purple-500/20 hover:bg-purple-500/30 text-purple-300 px-2 py-0.5 rounded font-bold border border-purple-500/40">🔗 Vincular</button>
                      <label class="cursor-pointer text-[10px] bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 px-2 py-0.5 rounded font-bold border border-amber-500/40 transition-all flex items-center gap-0.5">
                        📤 Subir
                        <input type="file" class="hidden" @change="subirArchivoInSitu('equipos', doc, $event)" />
                      </label>
                    </div>
                  </div>
                </div>
                <!-- Personas -->
                <div v-if="opportunity.acreditacion_docs?.personas && opportunity.acreditacion_docs.personas.length > 0" class="space-y-2">
                  <h4 class="text-[11px] font-bold text-emerald-400 border-b border-white/5 pb-1">👷 Personal Asignado</h4>
                  <div v-for="doc in opportunity.acreditacion_docs.personas" :key="'ch-per-'+doc" class="flex justify-between items-center text-xs bg-black/40 p-2.5 rounded-lg border border-white/5">
                    <div class="flex items-center gap-2 flex-1 min-w-0 pr-2">
                      <span :class="checkDocVigente(doc, 'personas') ? 'text-emerald-400 font-bold text-sm' : 'text-red-500 font-bold text-sm'">
                        {{ checkDocVigente(doc, 'personas') ? '✅' : '❌' }}
                      </span>
                      <span class="text-slate-300 font-medium truncate">{{ extractDocName(doc) }}</span>
                    </div>
                    <div class="flex items-center gap-1.5 flex-shrink-0">
                      <button v-if="checkDocVigente(doc, 'personas')" @click.stop.prevent="verDocumentoDossier(doc, 'personas')" type="button" class="cursor-pointer text-[10px] bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 px-2 py-0.5 rounded font-bold border border-emerald-500/40">👁️ Ver</button>
                      <button @click.stop.prevent="abrirModalVincularDoc(doc, 'personas')" type="button" class="cursor-pointer text-[10px] bg-purple-500/20 hover:bg-purple-500/30 text-purple-300 px-2 py-0.5 rounded font-bold border border-purple-500/40">🔗 Vincular</button>
                      <label class="cursor-pointer text-[10px] bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 px-2 py-0.5 rounded font-bold border border-emerald-500/40 transition-all flex items-center gap-0.5">
                        📤 Subir
                        <input type="file" class="hidden" @change="subirArchivoInSitu('personas', doc, $event)" />
                      </label>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

      <!-- SUB-TAB 2: PESTAÑA C - ASIGNACIÓN DE RECURSOS (OT) (HABILITADA CONDICIONALMENTE TRAS APROBACIÓN) -->
      <div v-if="operacionesSubTab === 'asignacion'" class="space-y-3">
        <div v-if="isAsignacionConfirmada" class="bg-emerald-500/10 border border-emerald-500/30 rounded-lg p-2.5 flex flex-wrap justify-between items-center gap-2 text-xs text-emerald-300 font-bold mb-2">
          <span class="flex items-center gap-2">
            <span>✅ Asignación Confirmada (Editable)</span>
            <span class="text-slate-400 font-normal">— La reasignación de equipos o tripulación se gestiona directamente aquí. Guarda los cambios para actualizar la OT y acreditaciones.</span>
          </span>
          <div class="flex items-center gap-2">
            <span v-if="isDirtyAsignacion" class="bg-amber-500/20 text-amber-300 border border-amber-500/40 px-2 py-0.5 rounded text-[11px] font-bold animate-pulse">
              🟡 Modificaciones Pendientes
            </span>
            <button @click="guardarCambiosAsignacion" type="button" class="px-3 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black rounded text-xs uppercase tracking-wider transition-all shadow cursor-pointer">
              💾 Guardar Modificaciones
            </button>
          </div>
        </div>

        <div class="bg-[#050810] border border-white/10 rounded-xl p-3 space-y-3">
          
          <!-- TOOLBAR SUPERIOR COMPACTA (TÍTULO + TIEMPOS GLOBALES + ESTADO EN 1 SOLA LÍNEA) -->
          <div class="bg-[#0a0f1e] p-2.5 rounded-lg border border-white/10 flex flex-wrap items-center justify-between gap-2.5">
            <div class="flex items-center gap-2">
              <span class="text-xs font-black text-blue-400 uppercase tracking-wider">
                Asignación de Recursos OT
              </span>
              <span class="text-[10px] bg-blue-500/10 text-blue-400 border border-blue-500/20 px-2 py-0.5 rounded font-mono font-bold uppercase">
                Aprobado
              </span>
            </div>

            <!-- Programación de Tiempos Planificados (Inline) + Botón Generar OT -->
            <div class="flex flex-wrap items-center gap-2 text-xs">
              <div class="flex items-center gap-1.5 bg-[#050810] border border-white/10 rounded px-2.5 py-1" title="Salida Planificada de Base/Patio">
                <span class="text-xs text-slate-300 font-semibold">Salida Base:</span>
                <input type="date" min="2024-01-01" max="2035-12-31" v-model="operacionesAssignment.fecha_salida_plan" @change="propagarFechasPlanificadas" class="bg-transparent text-white text-xs font-mono font-bold outline-none [color-scheme:dark]" />
                <input type="time" v-model="operacionesAssignment.hora_salida_plan" @change="marcarDirtyAsignacion" class="bg-transparent text-white text-xs font-mono font-bold outline-none [color-scheme:dark] border-l border-white/10 pl-1.5" />
              </div>
              <span class="text-slate-500 font-bold text-xs">➔</span>
              <div class="flex items-center gap-1.5 bg-[#050810] border border-white/10 rounded px-2.5 py-1" title="Inicio Planificado del Servicio en Faena">
                <span class="text-xs text-slate-300 font-semibold">Inicio Servicio Faena:</span>
                <input type="time" v-model="operacionesAssignment.hora_llegada_plan" @change="marcarDirtyAsignacion" class="bg-transparent text-white text-xs font-mono font-bold outline-none [color-scheme:dark] pl-1" />
              </div>
              <span class="text-slate-500 font-bold text-xs">➔</span>
              <div class="flex items-center gap-1.5 bg-[#050810] border border-white/10 rounded px-2.5 py-1" title="Término Planificado en Faena">
                <span class="text-xs text-slate-300 font-semibold">Término Faena:</span>
                <input type="date" min="2024-01-01" max="2035-12-31" v-model="operacionesAssignment.fecha_fin_plan" @change="propagarFechasPlanificadas" class="bg-transparent text-white text-xs font-mono font-bold outline-none [color-scheme:dark]" />
                <input type="time" v-model="operacionesAssignment.hora_fin_plan" @change="marcarDirtyAsignacion" class="bg-transparent text-white text-xs font-mono font-bold outline-none [color-scheme:dark] border-l border-white/10 pl-1.5" />
              </div>
              <span v-if="planDiarioGenerado.length > 0" class="text-[10px] bg-blue-500/10 text-blue-300 border border-blue-500/20 px-2 py-1 rounded font-mono font-bold" title="Días hábiles planificados calculados para el servicio">
                {{ planDiarioGenerado.length }} {{ planDiarioGenerado.length === 1 ? 'Día hábil' : 'Días hábiles' }}
              </span>
              <button @click="propagarFechasPlanificadas" type="button" class="text-xs bg-white/5 hover:bg-white/10 text-slate-300 border border-white/10 px-2.5 py-1 rounded font-bold transition-colors cursor-pointer flex items-center gap-1" title="Propagar estas fechas a todos los equipos y personal">
                <span>Propagar</span>
              </button>
              <button 
                @click="generarPDFOT" 
                :disabled="generandoPDFOT" 
                type="button" 
                class="text-xs bg-blue-600 hover:bg-blue-500 text-white border border-blue-400/30 px-3 py-1 rounded font-bold transition-all shadow-sm flex items-center gap-1.5 cursor-pointer disabled:opacity-50 pointer-events-auto" 
                title="Generar y versionar documento PDF oficial de la Orden de Trabajo"
              >
                <span>{{ generandoPDFOT ? 'Generando OT...' : 'Generar PDF OT' }}</span>
              </button>
            </div>
          </div>

          <!-- DISTANCIA COMERCIAL Y RESPONSABILIDAD DE PENSIONES (PACTADA EN COTIZACIÓN) -->
          <div class="bg-[#0a0f1e] border border-white/10 rounded-lg p-2.5 grid grid-cols-1 lg:grid-cols-4 gap-2.5 text-xs">
            <div class="bg-[#050810] p-2 rounded border border-amber-500/30 flex items-center justify-between">
              <div>
                <span class="text-[10px] text-amber-400 uppercase font-mono font-bold block">Distancia Estimada Comercial</span>
                <strong class="text-white font-mono text-xs">{{ opportunity.distancia_km ? opportunity.distancia_km + ' km (Ida desde Base)' : 'No especificada' }}</strong>
              </div>
              <span class="text-[10px] font-mono font-bold px-2 py-0.5 rounded border" :class="(operacionesAssignment.regimen_operacional || (Number(opportunity.distancia_km || 0) > 30 ? 'RURAL' : 'URBANO')) === 'RURAL' ? 'bg-amber-500/20 text-amber-300 border-amber-500/40' : 'bg-blue-500/20 text-blue-300 border-blue-500/40'">
                {{ (operacionesAssignment.regimen_operacional || (Number(opportunity.distancia_km || 0) > 30 ? 'RURAL' : 'URBANO')) === 'RURAL' ? 'POLÍTICA RURAL' : 'POLÍTICA URBANA' }}
              </span>
            </div>
            <div class="lg:col-span-3 bg-[#050810] p-2 rounded border border-white/10 flex flex-wrap items-center justify-between gap-2">
              <span class="text-[10px] text-amber-400 uppercase font-mono font-bold">Verificación Operativa — Traslado, Alimentación y Alojamiento:</span>
              <div v-if="esPensionesLegacy" class="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                <span class="bg-slate-900 px-2 py-0.5 rounded border border-white/10">Traslado: <strong :class="comercial.pensiones?.traslado_costeado === 'CLIENTE' ? 'text-emerald-400' : (comercial.pensiones?.traslado_costeado === 'SAN_PABLO' ? 'text-amber-400' : 'text-red-400')">{{ comercial.pensiones?.traslado_costeado === 'CLIENTE' ? 'Costeado por Cliente' : (comercial.pensiones?.traslado_costeado === 'SAN_PABLO' ? 'Costeado por San Pablo' : 'Pendiente Definir') }}</strong></span>
                <span class="bg-slate-900 px-2 py-0.5 rounded border border-white/10">Desayuno: <strong :class="comercial.pensiones?.desayuno_costeado === 'CLIENTE' ? 'text-emerald-400' : (comercial.pensiones?.desayuno_costeado === 'SAN_PABLO' ? 'text-amber-400' : 'text-red-400')">{{ comercial.pensiones?.desayuno_costeado === 'CLIENTE' ? 'Costeado por Cliente' : (comercial.pensiones?.desayuno_costeado === 'SAN_PABLO' ? 'Costeado por San Pablo' : 'Pendiente Definir') }}</strong></span>
                <span class="bg-slate-900 px-2 py-0.5 rounded border border-white/10">Almuerzo: <strong :class="comercial.pensiones?.almuerzo_costeado === 'CLIENTE' ? 'text-emerald-400' : (comercial.pensiones?.almuerzo_costeado === 'SAN_PABLO' ? 'text-amber-400' : 'text-red-400')">{{ comercial.pensiones?.almuerzo_costeado === 'CLIENTE' ? 'Costeado por Cliente' : (comercial.pensiones?.almuerzo_costeado === 'SAN_PABLO' ? 'Costeado por San Pablo' : 'Pendiente Definir') }}</strong></span>
                <span class="bg-slate-900 px-2 py-0.5 rounded border border-white/10">Cena: <strong :class="comercial.pensiones?.cena_costeado === 'CLIENTE' ? 'text-emerald-400' : (comercial.pensiones?.cena_costeado === 'SAN_PABLO' ? 'text-amber-400' : 'text-red-400')">{{ comercial.pensiones?.cena_costeado === 'CLIENTE' ? 'Costeado por Cliente' : (comercial.pensiones?.cena_costeado === 'SAN_PABLO' ? 'Costeado por San Pablo' : 'Pendiente Definir') }}</strong></span>
                <span class="bg-slate-900 px-2 py-0.5 rounded border border-white/10">Alojamiento: <strong :class="comercial.pensiones?.alojamiento_costeado === 'CLIENTE' ? 'text-emerald-400' : (comercial.pensiones?.alojamiento_costeado === 'SAN_PABLO' ? 'text-amber-400' : 'text-red-400')">{{ comercial.pensiones?.alojamiento_costeado === 'CLIENTE' ? 'Costeado por Cliente' : (comercial.pensiones?.alojamiento_costeado === 'SAN_PABLO' ? 'Costeado por San Pablo' : 'Pendiente Definir') }}</strong></span>
              </div>
              <div v-else class="grid grid-cols-1 sm:grid-cols-3 gap-2 w-full sm:w-auto flex-1 max-w-2xl font-mono text-[11px]">
                <div class="bg-slate-900 px-2.5 py-1 rounded border border-white/10 flex items-center justify-between gap-2">
                  <span class="text-slate-300 font-bold">Traslado:</span>
                  <select v-model="comercial.pensiones.traslado_costeado" @change="marcarDirtyAsignacion" class="bg-transparent font-bold outline-none cursor-pointer" :class="comercial.pensiones?.traslado_costeado === 'CLIENTE' ? 'text-emerald-400' : (comercial.pensiones?.traslado_costeado === 'SAN_PABLO' ? 'text-amber-400' : 'text-red-400')">
                    <option value="" class="bg-[#0a0f1e] text-slate-400">Pendiente</option>
                    <option value="CLIENTE" class="bg-[#0a0f1e] text-emerald-400">Costeado por Cliente</option>
                    <option value="SAN_PABLO" class="bg-[#0a0f1e] text-amber-400">Costeado por San Pablo</option>
                  </select>
                </div>
                <div class="bg-slate-900 px-2.5 py-1 rounded border border-white/10 flex items-center justify-between gap-2">
                  <span class="text-slate-300 font-bold">Alimentación:</span>
                  <select v-model="comercial.pensiones.alimentacion_costeado" @change="sincronizarAlimentacionPensiones(); marcarDirtyAsignacion()" class="bg-transparent font-bold outline-none cursor-pointer" :class="comercial.pensiones?.alimentacion_costeado === 'CLIENTE' ? 'text-emerald-400' : (comercial.pensiones?.alimentacion_costeado === 'SAN_PABLO' ? 'text-amber-400' : 'text-red-400')">
                    <option value="" class="bg-[#0a0f1e] text-slate-400">Pendiente</option>
                    <option value="CLIENTE" class="bg-[#0a0f1e] text-emerald-400">Costeado por Cliente</option>
                    <option value="SAN_PABLO" class="bg-[#0a0f1e] text-amber-400">Costeado por San Pablo</option>
                  </select>
                </div>
                <div class="bg-slate-900 px-2.5 py-1 rounded border border-white/10 flex items-center justify-between gap-2">
                  <span class="text-slate-300 font-bold">Alojamiento:</span>
                  <select v-model="comercial.pensiones.alojamiento_costeado" @change="marcarDirtyAsignacion" class="bg-transparent font-bold outline-none cursor-pointer" :class="comercial.pensiones?.alojamiento_costeado === 'CLIENTE' ? 'text-emerald-400' : (comercial.pensiones?.alojamiento_costeado === 'SAN_PABLO' ? 'text-amber-400' : 'text-red-400')">
                    <option value="" class="bg-[#0a0f1e] text-slate-400">Pendiente</option>
                    <option value="CLIENTE" class="bg-[#0a0f1e] text-emerald-400">Costeado por Cliente</option>
                    <option value="SAN_PABLO" class="bg-[#0a0f1e] text-amber-400">Costeado por San Pablo</option>
                  </select>
                </div>
              </div>
            </div>
            <!-- REQ-1104: DESCRIPCIÓN COMERCIAL DEL SERVICIO HEREDADA AUTOMÁTICAMENTE A LA OT -->
            <div class="lg:col-span-4 bg-[#050810] p-2.5 rounded border border-amber-500/30 flex flex-col gap-1">
              <div class="flex items-center justify-between">
                <span class="text-[10px] text-amber-400 uppercase font-mono font-bold">📋 Descripción Comercial del Servicio & Instrucciones para el Operador (Heredada de Preventa a la OT):</span>
                <span class="text-[9px] font-mono px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">Visible en PDF Orden de Trabajo</span>
              </div>
              <p class="text-xs text-slate-200 whitespace-pre-wrap leading-relaxed font-sans">{{ opportunity.descripcion || siteVisit.detalle_servicio || 'Sin descripción comercial registrada.' }}</p>
            </div>
          </div>

          <!-- TABLA ÚNICA DE ALTA DENSIDAD LINEAL (UNA SOLA CABECERA GLOBAL) -->
          <div class="bg-[#080d1a] border border-white/10 rounded-lg overflow-hidden shadow-xl shadow-black/50">
            <div class="overflow-x-auto">
              <table class="w-full text-left text-xs border-collapse table-fixed">
                <thead>
                  <tr class="bg-white/5 text-slate-400 font-bold uppercase text-[10px] tracking-wider border-b border-white/10">
                    <th class="py-2.5 px-3 w-[22%]">Recurso / Requerimiento</th>
                    <th class="py-2.5 px-3 w-[25%]">Equipo / Vehículo Asignado</th>
                    <th class="py-2.5 px-3 w-[28%]">Operador & Rigger Asignado</th>
                    <th class="py-2.5 px-3 w-[21%]">Ventana Planificada</th>
                    <th class="py-2.5 px-2 w-[4%] text-center">Acc</th>
                  </tr>
                </thead>
                <tbody class="font-mono">
                  
                  <!-- SECCIÓN 1: FLOTA PRINCIPAL & OPERADORES -->
                  <tr class="bg-slate-900 border-y border-white/15">
                    <td colspan="5" class="py-2 px-3">
                      <div class="flex justify-between items-center">
                        <span class="text-[11px] font-black text-blue-400 uppercase tracking-wider flex items-center gap-2">
                          1. Flota Principal & Operadores de Servicio
                          <span class="text-[10px] font-mono text-slate-400 font-normal bg-white/5 px-2 py-0.5 rounded border border-white/10">({{ linesEquiposPrincipales.length }} {{ linesEquiposPrincipales.length === 1 ? 'equipo' : 'equipos' }})</span>
                        </span>
                        <button @click="agregarEquipoPrincipal" type="button" class="text-[10px] bg-white/5 hover:bg-white/10 text-slate-300 border border-white/10 px-2.5 py-1 rounded font-semibold transition-colors cursor-pointer flex items-center gap-1">
                          + Agregar Equipo
                        </button>
                      </div>
                    </td>
                  </tr>

                  <!-- FILAS FLOTA PRINCIPAL -->
                  <tr v-for="(line, idx) in linesEquiposPrincipales" :key="'eq-'+(line._uid||line.id_item||('base-'+idx))" class="hover:bg-white/[0.02] transition-colors border-b border-white/5">
                    <td class="py-2.5 pr-3 pl-8 font-sans">
                      <div class="flex items-start border-l-2 border-slate-700/60 pl-3">
                        <div class="min-w-0 flex-1">
                          <!-- Línea base cotizada comercialmente -->
                          <template v-if="line.is_linea_base !== false">
                            <div class="font-bold text-white text-xs leading-tight truncate" :title="line.descripcion || line.subcategoria">{{ line.descripcion || line.subcategoria || 'Equipo de Servicio' }}</div>
                            <div class="text-[10px] text-slate-400 flex items-center gap-1 mt-0.5">
                              <span class="text-blue-400 font-mono font-bold">{{ [line.tipo, line.subcategoria].filter(Boolean).join(' - ') }}</span>
                              <span>•</span>
                              <span>{{ formatResumenCantidadLinea(line) }}</span>
                            </div>
                          </template>
                          <!-- Línea agregada en Operaciones: Categoría y Subcategoría Lado a Lado -->
                          <template v-else>
                            <div class="grid grid-cols-2 gap-1.5">
                              <select v-model="line.tipo" @change="line.subcategoria = ''; line.equipo_asignado_id = ''; marcarDirtyAsignacion()" class="w-full bg-[#0a0f1e] border border-amber-500/40 rounded px-1.5 py-1 text-[11px] text-amber-300 font-bold outline-none focus:border-amber-400 truncate" title="Seleccionar Categoría">
                                <option value="" class="bg-[#0a0f1e] text-slate-400">-- Categoría --</option>
                                <option v-for="cat in dbCategories.filter(c => !['PERSONAL CERTIFICADO', 'TRASLADOS'].includes(c.nombre_categoria))" :key="cat.id_categoria" :value="cat.nombre_categoria" class="bg-[#0a0f1e] text-white">
                                  {{ cat.nombre_categoria }}
                                </option>
                              </select>
                              <select v-model="line.subcategoria" :disabled="!line.tipo" @change="line.equipo_asignado_id = ''; marcarDirtyAsignacion()" class="w-full bg-[#0a0f1e] border border-amber-500/20 rounded px-1.5 py-1 text-[11px] text-white outline-none focus:border-amber-400 truncate disabled:opacity-40" title="Seleccionar Subcategoría">
                                <option value="" class="bg-[#0a0f1e] text-slate-400">-- Subcategoría --</option>
                                <option v-for="sub in getSubcategoriesForType(line.tipo)" :key="sub.id_subcategoria" :value="sub.nombre_subcategoria" class="bg-[#0a0f1e] text-white">
                                  {{ sub.nombre_subcategoria }}
                                </option>
                              </select>
                            </div>
                          </template>
                        </div>
                      </div>
                    </td>
                    <td class="py-2 px-3 min-w-0 overflow-hidden">
                      <div class="flex items-center gap-1.5 min-w-0">
                        <select v-model="line.equipo_asignado_id" @change="onEquipoPrincipalCambiado(line)" class="w-full min-w-0 bg-[#0a0f1e] border border-white/10 rounded px-2 py-1 text-xs text-white outline-none focus:border-amber-500/50 truncate">
                          <option value="" class="bg-[#0a0f1e] text-slate-400">-- Seleccionar Equipo ({{ line.subcategoria || line.tipo || 'Todos' }}) --</option>
                          <optgroup v-if="getEquiposAgrupados(line).sugeridos.length > 0" label="🎯 Equipos Sugeridos" class="bg-[#0a0f1e] text-emerald-400 font-bold">
                            <option v-for="eq in getEquiposAgrupados(line).sugeridos" :key="'eq-sug-'+(eq.id_equipo || eq.patente)" :value="eq.id_equipo || eq.patente" class="bg-[#0a0f1e] text-white">
                              {{ eq.patente || 'S/P' }} - {{ eq.nombre_equipo || eq.modelo }} [{{ eq.nombre_subcategoria || eq.nombre_categoria || eq.tipo }}]
                            </option>
                          </optgroup>
                          <optgroup v-if="getEquiposAgrupados(line).otros.length > 0" label="🚜 Toda la Flota (Mayor Capacidad)" class="bg-[#0a0f1e] text-slate-400 font-bold">
                            <option v-for="eq in getEquiposAgrupados(line).otros" :key="'eq-otr-'+(eq.id_equipo || eq.patente)" :value="eq.id_equipo || eq.patente" class="bg-[#0a0f1e] text-slate-200">
                              {{ eq.patente || 'S/P' }} - {{ eq.nombre_equipo || eq.modelo }} [{{ eq.nombre_subcategoria || eq.nombre_categoria || eq.tipo }}]
                            </option>
                          </optgroup>
                        </select>
                        <button type="button" v-if="line.equipo_asignado_id && getSemaforoEquipo(line.equipo_asignado_id) === 'GREEN'" @click.stop="abrirDetalleAcreditacion('equipo', line.equipo_asignado_id)" class="bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/30 px-1.5 py-0.5 rounded text-[10px] font-bold font-sans flex-shrink-0 cursor-pointer" title="Acreditación Vigente">🟢 VIG</button>
                        <button type="button" v-else-if="line.equipo_asignado_id && getSemaforoEquipo(line.equipo_asignado_id) === 'YELLOW'" @click.stop="abrirDetalleAcreditacion('equipo', line.equipo_asignado_id)" class="bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/30 px-1.5 py-0.5 rounded text-[10px] font-bold font-sans flex-shrink-0 cursor-pointer" title="Por Vencer">🟡 VNC</button>
                        <button type="button" v-else-if="line.equipo_asignado_id" @click.stop="abrirDetalleAcreditacion('equipo', line.equipo_asignado_id)" class="bg-red-500/20 hover:bg-red-500/30 text-red-300 border border-red-500/30 px-1.5 py-0.5 rounded text-[10px] font-bold font-sans flex-shrink-0 cursor-pointer" title="Vencido">🔴 VNC</button>
                      </div>
                      <div v-if="esEquipoMayorPrestacion(line)" class="mt-1 flex items-center gap-1.5 text-[9px] text-amber-300 bg-amber-500/10 border border-amber-500/30 px-1.5 py-0.5 rounded font-sans font-bold leading-tight min-w-0" title="Equipo de Mayor Capacidad (Alternativa Operativa — Tarifa Comercial Respaldada)">
                        <span class="flex-shrink-0">⚠️</span>
                        <span class="truncate">Equipo Mayor Capacidad (Tarifa Respaldada)</span>
                      </div>
                    </td>
                    <td class="py-2 px-3 font-sans min-w-0 overflow-hidden">
                      <div class="space-y-1.5 min-w-0">
                        <!-- Fila 1: Operador (Oculto para Plataformas - Arriendo Sin Operador) -->
                        <div v-if="esLineaPlataforma(line)" class="flex items-center gap-1.5 min-w-0 py-1.5 px-2.5 bg-slate-900/80 border border-slate-700/60 rounded text-[11px] text-slate-300 font-bold">
                          <span class="flex-shrink-0">🏢</span>
                          <span class="truncate">Arriendo Sin Operador (Plataforma no lleva conductor)</span>
                        </div>
                        <div v-else class="space-y-1.5 min-w-0">
                          <!-- Operador Titular / Turno 1 -->
                          <div class="flex items-center gap-1.5 min-w-0">
                            <span class="text-[10px] text-amber-400 font-bold uppercase w-12 flex-shrink-0 flex items-center gap-0.5" title="Operador del Equipo">
                              👷 {{ (Array.isArray(line.turnos_operadores) && line.turnos_operadores.length > 1) ? 'Op 1:' : 'Op:' }}
                            </span>
                            <select v-model="line.operador_asignado_id" @change="sincronizarTurnoTitular(line); marcarDirtyAsignacion()" class="w-full min-w-0 bg-[#0a0f1e] border border-white/10 rounded px-2 py-1 text-xs text-white outline-none focus:border-amber-500/50 truncate">
                              <option value="" class="bg-[#0a0f1e] text-slate-400">-- Seleccionar Operador --</option>
                              <optgroup v-if="getUsuariosAgrupados(`${line.tipo || ''} ${line.subcategoria || ''}`.toUpperCase().includes('PLUMA') ? 'Operador Camión Pluma' : 'Operador Grúa').sugeridos.length > 0" label="🎯 Operadores Sugeridos" class="bg-[#0a0f1e] text-emerald-400 font-bold">
                                <option v-for="u in getUsuariosAgrupados(`${line.tipo || ''} ${line.subcategoria || ''}`.toUpperCase().includes('PLUMA') ? 'Operador Camión Pluma' : 'Operador Grúa').sugeridos" :key="'op-sug-'+u.id_user" :value="u.id_user" class="bg-[#0a0f1e] text-white">
                                  {{ u.nombre_user || u.name_user }} {{ u.cargo ? '(' + u.cargo + ')' : '' }}
                                </option>
                              </optgroup>
                              <optgroup label="👷 Resto de Personal Activo" class="bg-[#0a0f1e] text-slate-400 font-bold">
                                <option v-for="u in getUsuariosAgrupados(`${line.tipo || ''} ${line.subcategoria || ''}`.toUpperCase().includes('PLUMA') ? 'Operador Camión Pluma' : 'Operador Grúa').otros" :key="'op-otr-'+u.id_user" :value="u.id_user" class="bg-[#0a0f1e] text-slate-200">
                                  {{ u.nombre_user || u.name_user }} {{ u.cargo ? '• ' + u.cargo : '' }}
                                </option>
                              </optgroup>
                            </select>
                            <template v-if="line.operador_asignado_id">
                              <button type="button" v-if="getSemaforoTripulante(line.operador_asignado_id) === 'GREEN'" @click.stop="abrirDetalleAcreditacion('persona', { id_user: line.operador_asignado_id, cargo: (`${line.tipo || ''} ${line.subcategoria || ''}`.toUpperCase().includes('PLUMA') ? 'Operador Camión Pluma' : 'Operador Grúa'), semaforo: 'GREEN' })" class="bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/30 px-1.5 py-0.5 rounded text-[10px] font-bold font-sans flex-shrink-0 cursor-pointer" title="Acreditación Vigente">🟢 VIG</button>
                              <button type="button" v-else-if="getSemaforoTripulante(line.operador_asignado_id) === 'YELLOW'" @click.stop="abrirDetalleAcreditacion('persona', { id_user: line.operador_asignado_id, cargo: (`${line.tipo || ''} ${line.subcategoria || ''}`.toUpperCase().includes('PLUMA') ? 'Operador Camión Pluma' : 'Operador Grúa'), semaforo: 'YELLOW' })" class="bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/30 px-1.5 py-0.5 rounded text-[10px] font-bold font-sans flex-shrink-0 cursor-pointer" title="Por Vencer">🟡 VNC</button>
                              <button type="button" v-else @click.stop="abrirDetalleAcreditacion('persona', { id_user: line.operador_asignado_id, cargo: (`${line.tipo || ''} ${line.subcategoria || ''}`.toUpperCase().includes('PLUMA') ? 'Operador Camión Pluma' : 'Operador Grúa'), semaforo: 'RED' })" class="bg-red-500/20 hover:bg-red-500/30 text-red-300 border border-red-500/30 px-1.5 py-0.5 rounded text-[10px] font-bold font-sans flex-shrink-0 cursor-pointer" title="Vencido">🔴 VNC</button>
                            </template>
                            <button
                              type="button"
                              @click.stop="agregarTurnoRelevoOperador(line)"
                              class="px-1.5 py-0.5 bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border border-amber-500/30 rounded text-[9px] font-bold uppercase tracking-wider flex items-center gap-0.5 flex-shrink-0 cursor-pointer"
                              title="Agregar relevo de operador por tramo de fechas en este mismo equipo (sin duplicar máquina)"
                            >
                              + Relevo
                            </button>
                          </div>
                          <!-- Relevos adicionales (Turno 2+) sobre el mismo equipo -->
                          <template v-if="Array.isArray(line.turnos_operadores) && line.turnos_operadores.length > 1">
                            <div v-for="(turno, tIdx) in line.turnos_operadores.slice(1)" :key="'turno-op-'+idx+'-'+tIdx" class="flex items-center gap-1.5 min-w-0 pt-1 border-t border-white/5">
                              <span class="text-[10px] text-amber-300 font-bold uppercase w-12 flex-shrink-0 flex items-center gap-0.5" title="Operador de Relevo">
                                🔄 Op {{ tIdx + 2 }}:
                              </span>
                              <select v-model="turno.operador_id" @change="marcarDirtyAsignacion" class="w-full min-w-0 bg-[#0a0f1e] border border-amber-500/30 rounded px-2 py-1 text-xs text-white outline-none focus:border-amber-400 truncate">
                                <option value="" class="bg-[#0a0f1e] text-slate-400">-- Seleccionar Operador Relevo --</option>
                                <optgroup v-if="getUsuariosAgrupados(`${line.tipo || ''} ${line.subcategoria || ''}`.toUpperCase().includes('PLUMA') ? 'Operador Camión Pluma' : 'Operador Grúa').sugeridos.length > 0" label="🎯 Operadores Sugeridos" class="bg-[#0a0f1e] text-emerald-400 font-bold">
                                  <option v-for="u in getUsuariosAgrupados(`${line.tipo || ''} ${line.subcategoria || ''}`.toUpperCase().includes('PLUMA') ? 'Operador Camión Pluma' : 'Operador Grúa').sugeridos" :key="'op-rel-sug-'+u.id_user" :value="u.id_user" class="bg-[#0a0f1e] text-white">
                                    {{ u.nombre_user || u.name_user }} {{ u.cargo ? '(' + u.cargo + ')' : '' }}
                                  </option>
                                </optgroup>
                                <optgroup label="👷 Resto de Personal Activo" class="bg-[#0a0f1e] text-slate-400 font-bold">
                                  <option v-for="u in getUsuariosAgrupados(`${line.tipo || ''} ${line.subcategoria || ''}`.toUpperCase().includes('PLUMA') ? 'Operador Camión Pluma' : 'Operador Grúa').otros" :key="'op-rel-otr-'+u.id_user" :value="u.id_user" class="bg-[#0a0f1e] text-slate-200">
                                    {{ u.nombre_user || u.name_user }} {{ u.cargo ? '• ' + u.cargo : '' }}
                                  </option>
                                </optgroup>
                              </select>
                              <button type="button" @click.stop="eliminarTurnoRelevoOperador(line, tIdx + 1)" class="text-slate-500 hover:text-red-400 px-1 text-xs font-bold cursor-pointer" title="Quitar relevo">✕</button>
                            </div>
                          </template>
                        </div>

                        <!-- Fila 2: Rigger Vinculado al Equipo (Disponible para toda Grúa Principal) -->
                        <div v-if="!esLineaPlataforma(line)" class="flex items-center gap-1.5 pt-1 border-t border-white/5 min-w-0">
                          <span class="text-[10px] text-cyan-400 font-bold uppercase w-12 flex-shrink-0 flex items-center gap-0.5" title="Rigger asociado al Equipo">
                            🦺 Rig:
                          </span>
                          <select v-model="line.rigger_asignado_id" @change="onRiggerEquipoCambiado(line)" class="w-full min-w-0 bg-[#0a0f1e] border border-white/10 rounded px-2 py-1 text-xs text-white outline-none focus:border-cyan-500/50 truncate" :class="{ 'border-cyan-500/40 bg-cyan-950/20': line.rigger_asignado_id }">
                            <option value="" class="bg-[#0a0f1e] text-slate-400">-- Seleccionar Rigger (Opcional) --</option>
                            <optgroup v-if="getUsuariosAgrupados('Rigger').sugeridos.length > 0" label="🎯 Riggers Sugeridos" class="bg-[#0a0f1e] text-cyan-400 font-bold">
                              <option v-for="u in getUsuariosAgrupados('Rigger').sugeridos" :key="'rig-sug-'+u.id_user" :value="u.id_user" class="bg-[#0a0f1e] text-white">
                                {{ u.nombre_user || u.name_user }} {{ u.cargo ? '(' + u.cargo + ')' : '' }} {{ (u.is_externo || u.json_data?.is_externo) ? '🏢 [EXTERNO]' : '' }}
                              </option>
                            </optgroup>
                            <optgroup label="👷 Resto de Personal Activo" class="bg-[#0a0f1e] text-slate-400 font-bold">
                              <option v-for="u in getUsuariosAgrupados('Rigger').otros" :key="'rig-otr-'+u.id_user" :value="u.id_user" class="bg-[#0a0f1e] text-slate-200">
                                {{ u.nombre_user || u.name_user }} {{ u.cargo ? '• ' + u.cargo : '' }} {{ (u.is_externo || u.json_data?.is_externo) ? '🏢 [EXTERNO]' : '' }}
                              </option>
                            </optgroup>
                          </select>
                          <button
                            type="button"
                            @click.stop="abrirModalRiggerExterno(line)"
                            class="px-2 py-1 bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 rounded text-[10px] font-bold uppercase tracking-wider flex items-center gap-1 flex-shrink-0 cursor-pointer transition-all shadow-xs"
                            title="Enrolar y asignar rápidamente un Rigger Externo contratado para esta faena"
                          >
                            <span>➕</span> Ext
                          </button>
                          <template v-if="line.rigger_asignado_id">
                            <span v-if="isRiggerExterno(line.rigger_asignado_id)" class="bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 px-1.5 py-0.5 rounded text-[10px] font-bold font-sans flex-shrink-0" title="Rigger Externo / Subcontratista">🏢 EXT</span>
                            <button type="button" v-else-if="getSemaforoTripulante(line.rigger_asignado_id) === 'GREEN'" @click.stop="abrirDetalleAcreditacion('persona', { id_user: line.rigger_asignado_id, cargo: 'Rigger', semaforo: 'GREEN' })" class="bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/30 px-1.5 py-0.5 rounded text-[10px] font-bold font-sans flex-shrink-0 cursor-pointer" title="Acreditación Vigente">🟢 VIG</button>
                            <button type="button" v-else-if="getSemaforoTripulante(line.rigger_asignado_id) === 'YELLOW'" @click.stop="abrirDetalleAcreditacion('persona', { id_user: line.rigger_asignado_id, cargo: 'Rigger', semaforo: 'YELLOW' })" class="bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/30 px-1.5 py-0.5 rounded text-[10px] font-bold font-sans flex-shrink-0 cursor-pointer" title="Por Vencer">🟡 VNC</button>
                            <button type="button" v-else @click.stop="abrirDetalleAcreditacion('persona', { id_user: line.rigger_asignado_id, cargo: 'Rigger', semaforo: 'RED' })" class="bg-red-500/20 hover:bg-red-500/30 text-red-300 border border-red-500/30 px-1.5 py-0.5 rounded text-[10px] font-bold font-sans flex-shrink-0 cursor-pointer" title="Vencido">🔴 VNC</button>
                          </template>
                        </div>
                      </div>
                    </td>
                    <td class="py-2 px-3 font-sans min-w-0 overflow-hidden">
                      <div v-if="Array.isArray(line.turnos_operadores) && line.turnos_operadores.length > 1" class="space-y-1.5 min-w-0">
                        <div v-for="(turno, tIdx) in line.turnos_operadores" :key="'turno-fec-'+idx+'-'+tIdx" class="flex items-center gap-1 bg-[#050810] border border-white/10 rounded px-1.5 py-1 min-w-0">
                          <span class="text-[9px] text-amber-400 font-bold flex-shrink-0">T{{ tIdx + 1 }}:</span>
                          <input type="date" v-model="turno.fecha_ini" @change="sincronizarFechasDesdeTurnos(line); marcarDirtyAsignacion()" class="w-full min-w-0 bg-transparent text-white text-[11px] font-mono font-bold outline-none [color-scheme:dark]" />
                          <span class="text-slate-500 text-xs font-bold px-0.5 flex-shrink-0">➔</span>
                          <input type="date" v-model="turno.fecha_fin" @change="sincronizarFechasDesdeTurnos(line); marcarDirtyAsignacion()" class="w-full min-w-0 bg-transparent text-white text-[11px] font-mono font-bold outline-none [color-scheme:dark]" />
                        </div>
                      </div>
                      <div v-else class="flex items-center gap-1 bg-[#050810] border border-white/10 rounded px-1.5 py-1 min-w-0">
                        <input type="date" v-model="line.fecha_plan_ini" @change="sincronizarTurnoTitular(line); marcarDirtyAsignacion()" class="w-full min-w-0 bg-transparent text-white text-[11px] font-mono font-bold outline-none [color-scheme:dark]" />
                        <span class="text-slate-500 text-xs font-bold px-0.5 flex-shrink-0">➔</span>
                        <input type="date" v-model="line.fecha_plan_fin" @change="sincronizarTurnoTitular(line); marcarDirtyAsignacion()" class="w-full min-w-0 bg-transparent text-white text-[11px] font-mono font-bold outline-none [color-scheme:dark]" />
                      </div>
                    </td>
                    <td class="py-2 px-2 text-center">
                      <button v-if="line.is_linea_base === false" @click="eliminarEquipoPrincipal(line)" type="button" class="text-slate-500 hover:text-red-400 p-1 cursor-pointer" title="Eliminar equipo adicional">
                        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg>
                      </button>
                    </td>
                  </tr>

                  <!-- SECCIÓN 2: TRASLADOS Y LOGÍSTICA -->
                  <tr class="bg-slate-900 border-y border-white/15">
                    <td colspan="5" class="py-2 px-3">
                      <div class="flex justify-between items-center">
                        <span class="text-[11px] font-black text-blue-400 uppercase tracking-wider flex items-center gap-2">
                          2. Equipos de Traslado & Choferes (Logística)
                          <span class="text-[10px] font-mono text-slate-400 font-normal bg-white/5 px-2 py-0.5 rounded border border-white/10">({{ operacionesAssignment.equipos_extra?.length || 0 }} {{ (operacionesAssignment.equipos_extra?.length || 0) === 1 ? 'vehículo' : 'vehículos' }})</span>
                        </span>
                        <button @click="agregarEquipoTraslado" type="button" class="text-[10px] bg-white/5 hover:bg-white/10 text-slate-300 border border-white/10 px-2.5 py-1 rounded font-semibold transition-colors cursor-pointer flex items-center gap-1">
                          + Equipo Traslado
                        </button>
                      </div>
                    </td>
                  </tr>

                  <!-- FILAS TRASLADOS -->
                  <tr v-if="!operacionesAssignment.equipos_extra || operacionesAssignment.equipos_extra.length === 0" class="font-sans border-b border-white/5">
                    <td colspan="5" class="py-2.5 pr-3 pl-8 text-xs text-slate-500 italic">
                      Sin vehículos de traslado asignados. Haz clic en "+ Equipo Traslado" para incorporar camas bajas, ramplas o escoltas.
                    </td>
                  </tr>
                  <tr v-for="(eqEx, idx) in operacionesAssignment.equipos_extra" :key="'eqex-'+(eqEx._uid||('ex-'+idx))" class="hover:bg-white/[0.02] transition-colors font-mono border-b border-white/5">
                    <td class="py-2.5 pr-3 pl-8 font-sans">
                      <div class="flex items-start border-l-2 border-slate-700/60 pl-3">
                        <div class="min-w-0 flex-1">
                          <!-- Línea base cotizada comercialmente -->
                          <template v-if="eqEx.is_linea_base !== false && eqEx.is_linea_base">
                            <div class="font-bold text-white text-xs leading-tight truncate" :title="eqEx.descripcion || eqEx.subcategoria">{{ eqEx.descripcion || eqEx.subcategoria || 'Servicio de Traslado / Flete' }}</div>
                            <div class="text-[10px] text-slate-400 flex items-center gap-1 mt-0.5">
                              <span class="text-blue-400 font-mono font-bold">{{ [eqEx.tipo || 'TRASLADOS', eqEx.subcategoria].filter(Boolean).join(' - ') }}</span>
                              <span v-if="eqEx.cantidad">• {{ eqEx.cantidad }} {{ eqEx.unidad || 'Viaje' }}</span>
                            </div>
                          </template>
                          <!-- Línea agregada en Operaciones: Categoría y Subcategoría Lado a Lado -->
                          <template v-else>
                            <div class="grid grid-cols-2 gap-1.5">
                              <select v-model="eqEx.tipo" @change="eqEx.subcategoria = ''; eqEx.id_equipo = ''; marcarDirtyAsignacion()" class="w-full bg-[#0a0f1e] border border-blue-500/40 rounded px-1.5 py-1 text-[11px] text-blue-300 font-bold outline-none focus:border-blue-400 truncate" title="Seleccionar Categoría">
                                <option value="" class="bg-[#0a0f1e] text-slate-400">-- Categoría --</option>
                                <option v-for="cat in dbCategories.filter(c => !['PERSONAL CERTIFICADO'].includes(c.nombre_categoria))" :key="'cat-ex-'+cat.id_categoria" :value="cat.nombre_categoria" class="bg-[#0a0f1e] text-white">
                                  {{ cat.nombre_categoria }}
                                </option>
                              </select>
                              <select v-model="eqEx.subcategoria" :disabled="!eqEx.tipo" @change="eqEx.id_equipo = ''; marcarDirtyAsignacion()" class="w-full bg-[#0a0f1e] border border-blue-500/20 rounded px-1.5 py-1 text-[11px] text-white outline-none focus:border-blue-400 truncate disabled:opacity-40" title="Seleccionar Subcategoría">
                                <option value="" class="bg-[#0a0f1e] text-slate-400">-- Subcategoría --</option>
                                <option v-for="sub in getSubcategoriesForType(eqEx.tipo)" :key="'sub-ex-'+sub.id_subcategoria" :value="sub.nombre_subcategoria" class="bg-[#0a0f1e] text-white">
                                  {{ sub.nombre_subcategoria }}
                                </option>
                              </select>
                            </div>
                          </template>
                          <div class="mt-1.5 flex items-center gap-1.5">
                            <span class="text-[9px] font-bold uppercase text-slate-400 flex-shrink-0">Tramo:</span>
                            <select v-model="eqEx.modalidad_traslado" @change="marcarDirtyAsignacion" class="w-full bg-[#0a0f1e] border border-blue-500/30 rounded px-1.5 py-0.5 text-[10px] font-bold outline-none" :class="eqEx.modalidad_traslado === 'SOLO_IDA' ? 'text-amber-300 border-amber-500/40' : 'text-blue-300'">
                              <option value="IDA_VUELTA" class="bg-[#0a0f1e] text-white">🔄 Ida y Vuelta Completa</option>
                              <option value="SOLO_IDA" class="bg-[#0a0f1e] text-amber-300">➡️ Solo Ida — Entrega en Obra (Retiro Pendiente)</option>
                              <option value="SOLO_RETORNO" class="bg-[#0a0f1e] text-cyan-300">⬅️ Solo Retorno — Retiro desde Obra</option>
                            </select>
                          </div>
                        </div>
                      </div>
                    </td>
                    <td class="py-2 px-3 min-w-0 overflow-hidden">
                      <div class="flex items-center gap-1.5 min-w-0">
                        <select v-model="eqEx.id_equipo" @change="onEquipoExtraCambiado(idx)" class="w-full min-w-0 bg-[#0a0f1e] border border-white/10 rounded px-2 py-1 text-xs text-white outline-none focus:border-blue-500/50 truncate">
                          <option value="" class="bg-[#0a0f1e] text-slate-400">-- Seleccionar Vehículo ({{ eqEx.subcategoria || eqEx.tipo || 'Todos' }}) --</option>
                          <optgroup v-if="getEquiposAgrupados(eqEx).sugeridos.length > 0" label="🎯 Vehículos Sugeridos (Logística)" class="bg-[#0a0f1e] text-emerald-400 font-bold">
                            <option v-for="eq in getEquiposAgrupados(eqEx).sugeridos" :key="'exeq-sug-'+(eq.id_equipo||eq.patente)" :value="eq.id_equipo || eq.patente" class="bg-[#0a0f1e] text-white">
                              {{ eq.patente || 'S/P' }} - {{ eq.nombre_equipo || eq.tipo }} [{{ eq.nombre_subcategoria || eq.nombre_categoria || eq.tipo }}]
                            </option>
                          </optgroup>
                          <optgroup v-if="getEquiposAgrupados(eqEx).otros.length > 0" label="🚜 Toda la Flota Disponible" class="bg-[#0a0f1e] text-slate-400 font-bold">
                            <option v-for="eq in getEquiposAgrupados(eqEx).otros" :key="'exeq-otr-'+(eq.id_equipo||eq.patente)" :value="eq.id_equipo || eq.patente" class="bg-[#0a0f1e] text-slate-200">
                              {{ eq.patente || 'S/P' }} - {{ eq.nombre_equipo || eq.tipo }} [{{ eq.nombre_subcategoria || eq.nombre_categoria || eq.tipo }}]
                            </option>
                          </optgroup>
                        </select>
                        <button type="button" v-if="eqEx.id_equipo && getSemaforoEquipo(eqEx.id_equipo) === 'GREEN'" @click.stop="abrirDetalleAcreditacion('equipo', eqEx.id_equipo)" class="bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/30 px-1.5 py-0.5 rounded text-[10px] font-bold font-sans flex-shrink-0 cursor-pointer" title="Acreditación Vigente">🟢 VIG</button>
                        <button type="button" v-else-if="eqEx.id_equipo && getSemaforoEquipo(eqEx.id_equipo) === 'YELLOW'" @click.stop="abrirDetalleAcreditacion('equipo', eqEx.id_equipo)" class="bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/30 px-1.5 py-0.5 rounded text-[10px] font-bold font-sans flex-shrink-0 cursor-pointer" title="Por Vencer">🟡 VNC</button>
                        <button type="button" v-else-if="eqEx.id_equipo" @click.stop="abrirDetalleAcreditacion('equipo', eqEx.id_equipo)" class="bg-red-500/20 hover:bg-red-500/30 text-red-300 border border-red-500/30 px-1.5 py-0.5 rounded text-[10px] font-bold font-sans flex-shrink-0 cursor-pointer" title="Vencido">🔴 VNC</button>
                      </div>
                    </td>
                    <td class="py-2 px-3 font-sans min-w-0 overflow-hidden">
                      <div v-if="esEquipoRemolqueOImplemento(eqEx)" class="flex items-center gap-1.5 min-w-0 py-1.5 px-2 bg-slate-900/80 border border-slate-700/60 rounded text-[11px] text-slate-300 font-bold">
                        <span class="flex-shrink-0">🚛</span>
                        <span class="truncate">Acoplado a Tracto (Sin Chofer)</span>
                      </div>
                      <div v-else class="flex items-center gap-1.5 min-w-0">
                        <select v-model="eqEx.chofer_id" @change="marcarDirtyAsignacion" class="w-full min-w-0 bg-[#0a0f1e] border border-white/10 rounded px-2 py-1 text-xs text-white outline-none focus:border-blue-500/50 truncate">
                          <option value="" class="bg-[#0a0f1e] text-slate-400">-- Seleccionar Chofer / Escolta --</option>
                          <optgroup v-if="getUsuariosAgrupados(((eqEx.subcategoria||'').toLowerCase().includes('escolta') || (eqEx.tipo||'').toLowerCase().includes('liviano')) ? 'Escolta / Guía' : 'Chofer Cama Baja').sugeridos.length > 0" label="🎯 Choferes Sugeridos" class="bg-[#0a0f1e] text-blue-400 font-bold">
                            <option v-for="u in getUsuariosAgrupados(((eqEx.subcategoria||'').toLowerCase().includes('escolta') || (eqEx.tipo||'').toLowerCase().includes('liviano')) ? 'Escolta / Guía' : 'Chofer Cama Baja').sugeridos" :key="'ch-sug-'+u.id_user" :value="u.id_user" class="bg-[#0a0f1e] text-white">
                              {{ u.nombre_user || u.name_user }} {{ u.cargo ? '(' + u.cargo + ')' : '' }}
                            </option>
                          </optgroup>
                          <optgroup label="👷 Resto de Personal Activo" class="bg-[#0a0f1e] text-slate-400 font-bold">
                            <option v-for="u in getUsuariosAgrupados(((eqEx.subcategoria||'').toLowerCase().includes('escolta') || (eqEx.tipo||'').toLowerCase().includes('liviano')) ? 'Escolta / Guía' : 'Chofer Cama Baja').otros" :key="'ch-otr-'+u.id_user" :value="u.id_user" class="bg-[#0a0f1e] text-slate-200">
                              {{ u.nombre_user || u.name_user }} {{ u.cargo ? '• ' + u.cargo : '' }}
                            </option>
                          </optgroup>
                        </select>
                        <template v-if="eqEx.chofer_id">
                          <button type="button" v-if="getSemaforoTripulante(eqEx.chofer_id) === 'GREEN'" @click.stop="abrirDetalleAcreditacion('persona', { id_user: eqEx.chofer_id, cargo: (((eqEx.subcategoria||'').toLowerCase().includes('escolta') || (eqEx.tipo||'').toLowerCase().includes('liviano')) ? 'Escolta / Guía' : 'Chofer Cama Baja'), semaforo: 'GREEN' })" class="bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/30 px-1.5 py-0.5 rounded text-[10px] font-bold font-sans flex-shrink-0 cursor-pointer" title="Acreditación Vigente">🟢 VIG</button>
                          <button type="button" v-else-if="getSemaforoTripulante(eqEx.chofer_id) === 'YELLOW'" @click.stop="abrirDetalleAcreditacion('persona', { id_user: eqEx.chofer_id, cargo: (((eqEx.subcategoria||'').toLowerCase().includes('escolta') || (eqEx.tipo||'').toLowerCase().includes('liviano')) ? 'Escolta / Guía' : 'Chofer Cama Baja'), semaforo: 'YELLOW' })" class="bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/30 px-1.5 py-0.5 rounded text-[10px] font-bold font-sans flex-shrink-0 cursor-pointer" title="Por Vencer">🟡 VNC</button>
                          <button type="button" v-else @click.stop="abrirDetalleAcreditacion('persona', { id_user: eqEx.chofer_id, cargo: (((eqEx.subcategoria||'').toLowerCase().includes('escolta') || (eqEx.tipo||'').toLowerCase().includes('liviano')) ? 'Escolta / Guía' : 'Chofer Cama Baja'), semaforo: 'RED' })" class="bg-red-500/20 hover:bg-red-500/30 text-red-300 border border-red-500/30 px-1.5 py-0.5 rounded text-[10px] font-bold font-sans flex-shrink-0 cursor-pointer" title="Vencido">🔴 VNC</button>
                        </template>
                      </div>
                    </td>
                    <td class="py-2 px-3 font-sans min-w-0 overflow-hidden">
                      <div class="flex items-center gap-1 bg-[#050810] border border-white/10 rounded px-1.5 py-1 min-w-0">
                        <input type="date" v-model="eqEx.fecha_plan_ini" @change="marcarDirtyAsignacion" class="w-full min-w-0 bg-transparent text-white text-[11px] font-mono font-bold outline-none [color-scheme:dark]" />
                        <span class="text-slate-500 text-xs font-bold px-0.5 flex-shrink-0">➔</span>
                        <input type="date" v-model="eqEx.fecha_plan_fin" @change="marcarDirtyAsignacion" class="w-full min-w-0 bg-transparent text-white text-[11px] font-mono font-bold outline-none [color-scheme:dark]" />
                      </div>
                    </td>
                    <td class="py-2 px-2 text-center">
                      <button v-if="!eqEx.is_linea_base" @click="eliminarEquipoTraslado(idx)" type="button" class="text-slate-500 hover:text-red-400 p-1 cursor-pointer" title="Eliminar vehículo de traslado">
                        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg>
                      </button>
                    </td>
                  </tr>

                  <!-- SECCIÓN 3: ESPECIALISTAS EN TERRENO -->
                  <tr class="bg-slate-900 border-y border-white/15">
                    <td colspan="5" class="py-2 px-3">
                      <div class="flex justify-between items-center">
                        <span class="text-[11px] font-black text-blue-400 uppercase tracking-wider flex items-center gap-2">
                          3. Especialistas & Personal Técnico en Terreno
                          <span class="text-[10px] font-mono text-slate-400 font-normal bg-white/5 px-2 py-0.5 rounded border border-white/10">({{ especialistasTerreno?.length || 0 }} {{ (especialistasTerreno?.length || 0) === 1 ? 'persona' : 'personas' }})</span>
                        </span>
                        <button @click="agregarEspecialista" type="button" class="text-[10px] bg-white/5 hover:bg-white/10 text-slate-300 border border-white/10 px-2.5 py-1 rounded font-semibold transition-colors cursor-pointer flex items-center gap-1">
                          + Añadir Especialista
                        </button>
                      </div>
                    </td>
                  </tr>

                  <!-- FILAS ESPECIALISTAS -->
                  <tr v-if="!especialistasTerreno || especialistasTerreno.length === 0" class="font-sans border-b border-white/5">
                    <td colspan="5" class="py-2.5 pr-3 pl-8 text-xs text-slate-500 italic">
                      Sin especialistas técnicos asignados. Haz clic en "+ Añadir Especialista" para incorporar personal en tierra.
                    </td>
                  </tr>
                  <tr v-for="(esp, idx) in especialistasTerreno" :key="'esp-'+idx" class="hover:bg-white/[0.02] font-mono border-b border-white/5">
                    <td class="py-2.5 pr-3 pl-8 font-sans">
                      <div class="flex items-start border-l-2 border-slate-700/60 pl-3">
                        <div class="min-w-0 flex-1">
                          <div class="grid grid-cols-2 gap-1.5">
                            <select v-model="esp.cargo" :disabled="esp.is_linea_base" @change="marcarDirtyAsignacion" class="w-full bg-[#0a0f1e] border border-white/10 rounded px-1.5 py-1 text-[11px] text-white font-sans outline-none focus:border-amber-500/50 truncate" :class="{ 'opacity-85 cursor-not-allowed': esp.is_linea_base }" title="Cargo / Especialidad">
                              <option value="Prevencionista de Riesgos" class="bg-[#0a0f1e] text-white">Prevencionista</option>
                              <option value="Rigger" class="bg-[#0a0f1e] text-white">Rigger Certificado</option>
                              <option value="Supervisor Faena" class="bg-[#0a0f1e] text-white">Supervisor Faena</option>
                              <option value="Maniobrista" class="bg-[#0a0f1e] text-white">Maniobrista / Señalero</option>
                            </select>
                            <div class="bg-[#0a0f1e] border border-white/10 rounded px-1.5 py-1 text-[10px] text-slate-300 font-mono truncate flex items-center" :title="esp.requerimiento || 'Personal en tierra'">
                              {{ esp.requerimiento ? 'Req: ' + esp.requerimiento : 'Personal Faena' }}
                            </div>
                          </div>
                        </div>
                      </div>
                    </td>
                    <td class="py-2 px-3 font-sans text-center min-w-0 overflow-hidden">
                      <span class="text-slate-600 text-xs">—</span>
                    </td>
                    <td class="py-2 px-3 font-sans min-w-0 overflow-hidden">
                      <div class="flex items-center gap-1.5 min-w-0">
                        <select v-model="esp.id_user" @change="onEspecialistaCambiado(esp)" class="w-full min-w-0 bg-[#0a0f1e] border border-white/10 rounded px-2 py-1 text-xs text-white outline-none focus:border-amber-500/50 truncate" :class="{ 'border-cyan-500/40 bg-cyan-950/20': esp.cargo === 'Rigger' && esp.id_user }">
                          <option value="" class="bg-[#0a0f1e] text-slate-400">-- Seleccionar Especialista ({{ esp.cargo }}) --</option>
                          <optgroup v-if="getUsuariosAgrupados(esp.cargo).sugeridos.length > 0" label="🎯 Especialistas Sugeridos" class="bg-[#0a0f1e] text-emerald-400 font-bold">
                            <option v-for="u in getUsuariosAgrupados(esp.cargo).sugeridos" :key="'esp-sug-'+u.id_user" :value="u.id_user" class="bg-[#0a0f1e] text-white">
                              {{ u.nombre_user || u.name_user }} {{ u.cargo ? '(' + u.cargo + ')' : '' }} {{ (u.is_externo || u.json_data?.is_externo) ? '🏢 [EXTERNO]' : '' }}
                            </option>
                          </optgroup>
                          <optgroup label="👷 Resto de Personal Activo" class="bg-[#0a0f1e] text-slate-400 font-bold">
                            <option v-for="u in getUsuariosAgrupados(esp.cargo).otros" :key="'esp-otr-'+u.id_user" :value="u.id_user" class="bg-[#0a0f1e] text-slate-200">
                              {{ u.nombre_user || u.name_user }} {{ u.cargo ? '• ' + u.cargo : '' }} {{ (u.is_externo || u.json_data?.is_externo) ? '🏢 [EXTERNO]' : '' }}
                            </option>
                          </optgroup>
                        </select>
                        <button
                          v-if="esp.cargo === 'Rigger'"
                          type="button"
                          @click.stop="abrirModalRiggerExterno(esp)"
                          class="px-2 py-1 bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 rounded text-[10px] font-bold uppercase tracking-wider flex items-center gap-1 flex-shrink-0 cursor-pointer transition-all shadow-xs"
                          title="Enrolar y asignar rápidamente un Rigger Externo contratado para esta faena"
                        >
                          <span>➕</span> Ext
                        </button>
                        <template v-if="esp.id_user">
                          <span v-if="esp.cargo === 'Rigger' && isRiggerExterno(esp.id_user)" class="bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 px-1.5 py-0.5 rounded text-[10px] font-bold font-sans flex-shrink-0" title="Rigger Externo / Subcontratista">🏢 EXT</span>
                          <button type="button" v-else-if="getSemaforoTripulante(esp.id_user) === 'GREEN'" @click.stop="abrirDetalleAcreditacion('persona', { id_user: esp.id_user, cargo: esp.cargo, semaforo: 'GREEN' })" class="bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/30 px-1.5 py-0.5 rounded text-[10px] font-bold font-sans flex-shrink-0 cursor-pointer" title="Acreditación Vigente">🟢 VIG</button>
                          <button type="button" v-else-if="getSemaforoTripulante(esp.id_user) === 'YELLOW'" @click.stop="abrirDetalleAcreditacion('persona', { id_user: esp.id_user, cargo: esp.cargo, semaforo: 'YELLOW' })" class="bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/30 px-1.5 py-0.5 rounded text-[10px] font-bold font-sans flex-shrink-0 cursor-pointer" title="Por Vencer">🟡 VNC</button>
                          <button type="button" v-else @click.stop="abrirDetalleAcreditacion('persona', { id_user: esp.id_user, cargo: esp.cargo, semaforo: 'RED' })" class="bg-red-500/20 hover:bg-red-500/30 text-red-300 border border-red-500/30 px-1.5 py-0.5 rounded text-[10px] font-bold font-sans flex-shrink-0 cursor-pointer" title="Vencido">🔴 VNC</button>
                        </template>
                      </div>
                    </td>
                    <td class="py-2 px-3 font-sans min-w-0 overflow-hidden">
                      <div class="flex items-center gap-1 bg-[#050810] border border-emerald-500/20 rounded px-1.5 py-1 min-w-0">
                        <input type="date" v-model="esp.fecha_plan_ini" @change="marcarDirtyAsignacion" class="w-full min-w-0 bg-transparent text-white text-[11px] font-mono font-bold outline-none [color-scheme:dark]" />
                        <span class="text-slate-500 text-xs font-bold px-0.5 flex-shrink-0">➔</span>
                        <input type="date" v-model="esp.fecha_plan_fin" @change="marcarDirtyAsignacion" class="w-full min-w-0 bg-transparent text-white text-[11px] font-mono font-bold outline-none [color-scheme:dark]" />
                      </div>
                    </td>
                    <td class="py-2 px-2 text-center">
                      <button v-if="!esp.is_linea_base" @click="eliminarEspecialista(idx)" type="button" class="text-slate-500 hover:text-red-400 p-1 cursor-pointer" title="Eliminar especialista">
                        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg>
                      </button>
                    </td>
                  </tr>

                </tbody>
              </table>
            </div>
          </div>

          <!-- BLOQUE INFERIOR: REFERENCIA VISITA A TERRENO + MATRIZ DE APAREJOS LADO A LADO -->
          <div class="grid grid-cols-1 xl:grid-cols-2 gap-3">
            
            <!-- COLUMNA IZQUIERDA: REFERENCIA VISITA A TERRENO & OBSERVACIONES -->
            <div class="space-y-3">
              <!-- Referencia Visita a Terreno (Compacta) -->
              <div class="bg-blue-500/10 border border-blue-500/20 p-3 rounded-lg pointer-events-auto">
                <div class="flex justify-between items-center border-b border-blue-500/20 pb-1.5 mb-2">
                  <h4 class="text-xs font-bold text-blue-400 uppercase tracking-wider flex items-center gap-1.5">
                    <span>Referencia: Levantamiento Visita a Terreno</span>
                  </h4>
                  <div class="flex items-center gap-1.5">
                    <span class="text-[10px] text-blue-300 bg-blue-500/20 px-2 py-0.5 rounded font-mono font-bold">
                      {{ visitasDelProyecto.length }} Inspección(es)
                    </span>
                    <button v-if="visitasDelProyecto.length > 1" @click="mostrarHistorialVisitasModal = !mostrarHistorialVisitasModal" type="button" class="text-[10px] bg-blue-500/20 hover:bg-blue-500/40 text-blue-300 border border-blue-500/30 px-2 py-0.5 rounded font-bold transition-colors cursor-pointer pointer-events-auto">
                      {{ mostrarHistorialVisitasModal ? 'Ocultar Historial' : 'Historial (' + (visitasDelProyecto.length - 1) + ')' }}
                    </button>
                  </div>
                </div>
                
                <div v-if="visitasDelProyecto.length > 0" class="space-y-2">
                  <div class="bg-[#050810] p-2 rounded border border-white/5 flex flex-wrap justify-between items-center gap-2">
                    <div class="flex items-center gap-2">
                      <span class="font-bold text-white text-xs">Visita #{{ visitasDelProyecto[0].id_survey }}</span>
                      <span class="text-[10px] bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 px-1.5 py-0.2 rounded font-bold uppercase">
                        {{ visitasDelProyecto[0].estado_srv || 'Realizada' }}
                      </span>
                      <span class="text-xs text-slate-300 font-medium truncate max-w-[150px]">{{ visitasDelProyecto[0].body_exec?.nombre_obra || visitasDelProyecto[0].body_exec?.obra_nombre || siteVisit.obra_nombre || 'Obra Terreno' }}</span>
                    </div>

                    <div class="flex items-center gap-2 ml-auto">
                      <span class="text-xs text-slate-200 font-mono bg-white/5 px-2 py-0.5 rounded border border-white/5 font-bold">
                        {{ visitasDelProyecto[0].fecha_plan_ini ? new Date(visitasDelProyecto[0].fecha_plan_ini).toLocaleDateString() : 'S/F' }}
                      </span>
                      <a :href="getSurveyReportUrl(visitasDelProyecto[0].id_survey)" target="_blank" class="bg-amber-500/20 hover:bg-amber-500/40 text-amber-300 border border-amber-500/30 font-bold px-2.5 py-1 text-xs rounded transition-colors no-underline cursor-pointer pointer-events-auto">
                        Ver Web
                      </a>
                      <a :href="getArchivoUrl(visitasDelProyecto[0].id_doc || visitasDelProyecto[0].id_survey)" target="_blank" class="bg-blue-500/20 hover:bg-blue-500/40 text-blue-300 border border-blue-500/30 font-bold px-2.5 py-1 text-xs rounded transition-colors no-underline cursor-pointer pointer-events-auto">
                        Reporte PDF
                      </a>
                    </div>
                  </div>

                  <!-- Historial desplegable -->
                  <div v-if="mostrarHistorialVisitasModal" class="space-y-1 pt-1.5 border-t border-white/5 pointer-events-auto">
                    <div v-for="v in visitasDelProyecto.slice(1)" :key="'st3-v-'+v.id_survey" class="flex justify-between items-center bg-black/40 px-2 py-1 rounded border border-white/5 text-xs">
                      <span class="text-slate-200 font-medium">Visita #{{ v.id_survey }} ({{ v.estado_srv || 'Realizada' }})</span>
                      <div class="flex gap-2 items-center">
                        <a :href="getSurveyReportUrl(v.id_survey)" target="_blank" class="text-amber-400 text-xs hover:underline pointer-events-auto font-bold">Web</a>
                        <span class="text-slate-600">|</span>
                        <a :href="getArchivoUrl(v.id_doc || v.id_survey)" target="_blank" class="text-blue-400 text-xs hover:underline pointer-events-auto font-bold">PDF</a>
                      </div>
                    </div>
                  </div>
                </div>
                <div v-else class="text-xs text-slate-400 italic">
                  Sin inspecciones previas registradas para este proyecto.
                </div>
              </div>

              <!-- Observaciones Operativas Compactas -->
              <div class="bg-[#080d1a] border border-white/10 p-2.5 rounded-lg space-y-1">
                <label class="block text-xs font-bold text-blue-400 uppercase tracking-wider">
                  Instrucciones / Observaciones Operativas de Faena
                </label>
                <textarea 
                  v-model="operacionesAssignment.observaciones_operaciones" 
                  @input="marcarDirtyAsignacion"
                  rows="2" 
                  placeholder="Instrucciones operativas del coordinador para la preparación y despacho..."
                  class="w-full bg-[#0a0f1e] border border-white/10 rounded p-2 text-xs text-white outline-none focus:border-blue-400 resize-none transition-colors"
                ></textarea>
              </div>
            </div>

            <!-- COLUMNA DERECHA: MATRIZ DE APAREJOS (CHECKLIST COMPACTO) -->
            <div class="bg-[#080d1a] border border-white/10 rounded-lg p-2.5 space-y-2 flex flex-col justify-between">
              <div class="flex justify-between items-center border-b border-white/5 pb-1.5">
                <span class="text-xs font-bold text-blue-400 uppercase tracking-wider flex items-center gap-1.5">
                  Matriz de Aparejos & Implementos de Izaje
                </span>
                <span class="text-[10px] text-slate-400 bg-white/5 px-2 py-0.5 rounded font-mono font-bold">Requerimientos de Izaje</span>
              </div>

              <div class="grid grid-cols-2 xl:grid-cols-4 gap-2 flex-1">
                <div v-for="item in operacionesAssignment.implementos_survey" :key="item.id" class="p-2 bg-[#0a0f1e] rounded-lg border transition-all flex flex-col justify-between" :class="item.requerido ? 'border-blue-500/50 bg-blue-500/[0.05] shadow-sm' : 'border-white/5 opacity-70 hover:opacity-100'">
                  <div class="flex items-center justify-between gap-1 mb-1">
                    <label class="flex items-center gap-1.5 text-xs font-bold cursor-pointer select-none truncate" :class="item.requerido ? 'text-blue-300' : 'text-slate-300'">
                      <input type="checkbox" v-model="item.requerido" @change="marcarDirtyAsignacion" class="accent-blue-500 w-3.5 h-3.5 rounded cursor-pointer" />
                      <span class="truncate" :title="item.label">{{ item.label }}</span>
                    </label>
                    <span v-if="item.requerido" class="text-[9px] bg-blue-500/20 text-blue-300 border border-blue-500/30 px-1 py-0.2 rounded font-bold font-mono">REQ</span>
                  </div>
                  <input type="text" v-model="item.detalle" @input="marcarDirtyAsignacion" placeholder="Cap / Cant / Largo..." class="w-full bg-black/50 border border-white/10 rounded px-2 py-1 text-xs text-white outline-none focus:border-blue-500/60 font-mono transition-colors" />
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- PANEL HISTORIAL Y CONTROL DE VERSIONES DE ORDEN DE TRABAJO (OT) -->
        <div class="bg-[#080d1a] border border-blue-500/30 rounded-xl p-3.5 space-y-3 shadow-xl">
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
            <div class="flex items-center gap-2.5">
              <div>
                <h4 class="text-xs font-black text-blue-400 uppercase tracking-wider flex items-center gap-2">
                  Historial de Versiones — Orden de Trabajo (OT)
                  <span class="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30">
                    {{ sortedOtVersiones.length }} {{ sortedOtVersiones.length === 1 ? 'Versión' : 'Versiones' }}
                  </span>
                </h4>
                <p class="text-[10px] text-slate-400">
                  Cada ajuste en los recursos, flota o cronograma genera una versión inmutable con trazabilidad legal y despacho B2B.
                </p>
              </div>
            </div>
            <button 
              @click="generarPDFOT" 
              :disabled="generandoPDFOT"
              type="button"
              class="px-3 py-1.5 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-black rounded-lg text-xs transition-all shadow-md shadow-amber-500/20 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <span v-if="generandoPDFOT" class="animate-spin">⏳</span>
              <span v-else>✨</span>
              <span>{{ generandoPDFOT ? 'Compilando OT...' : '+ Nueva Versión OT (PDF)' }}</span>
            </button>
          </div>

          <!-- Lista de Versiones -->
          <div v-if="sortedOtVersiones.length === 0" class="p-4 bg-[#050810] rounded-lg border border-dashed border-white/10 text-center space-y-2">
            <span class="text-2xl">📄</span>
            <p class="text-xs text-slate-300 font-bold">Aún no se ha generado la versión oficial de la Orden de Trabajo.</p>
            <p class="text-[11px] text-slate-500 max-w-md mx-auto">
              Haz clic en <strong>"+ Nueva Versión OT (PDF)"</strong> para compilar el documento formal con la flota, tripulación, aparejos y cronograma asignados.
            </p>
          </div>

          <div v-else class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
            <div 
              v-for="ot in sortedOtVersiones" 
              :key="'ot-ver-'+ot.version"
              class="bg-[#050810] border border-white/10 hover:border-amber-500/40 rounded-lg p-3 space-y-2.5 transition-all shadow-md group"
            >
              <div class="flex items-start justify-between gap-2">
                <div class="flex items-center gap-2">
                  <span class="text-xs font-black font-mono px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30">
                    V{{ ot.version }}
                  </span>
                  <div>
                    <div class="text-xs font-bold text-white group-hover:text-amber-300 transition-colors font-mono truncate max-w-[160px]" :title="ot.nombre_archivo">
                      {{ ot.nombre_archivo }}
                    </div>
                    <div class="text-[10px] text-slate-400 font-mono">
                      📅 {{ new Date(ot.fecha).toLocaleString('es-CL') }}
                    </div>
                  </div>
                </div>
                <span v-if="ot.version === sortedOtVersiones[0].version" class="text-[9px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-bold">
                  VIGENTE
                </span>
              </div>

              <div class="grid grid-cols-2 gap-2 text-[10px] bg-black/40 p-2 rounded border border-white/5">
                <div class="text-slate-300">
                  🚜 <strong class="text-white">{{ ot.total_equipos || equiposAsignadosLista.length }}</strong> Vehículos
                </div>
                <div class="text-slate-300">
                  👷 <strong class="text-white">{{ ot.total_tripulacion || tripulacionAsignada.length }}</strong> Tripulantes
                </div>
              </div>

              <div class="flex items-center gap-2 pt-1 border-t border-white/5">
                <a 
                  :href="ot.id_doc ? getFullStaticUrl(`/archivo/ver/${ot.id_doc}`) : getFullStaticUrl(ot.url)" 
                  target="_blank" 
                  rel="noopener"
                  class="flex-1 py-1.5 bg-blue-500/20 hover:bg-blue-500/30 text-blue-300 border border-blue-500/30 rounded text-center text-xs font-bold transition-colors flex items-center justify-center gap-1.5 no-underline cursor-pointer"
                >
                  <span>📄</span>
                  <span>Ver PDF</span>
                </a>
                <button 
                  @click="abrirModalEnviarOT(ot)"
                  type="button"
                  class="flex-1 py-1.5 bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/30 rounded text-center text-xs font-bold transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <span>📧</span>
                  <span>Despachar</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- SUB-TAB 4: PESTAÑA ACREDITACIONES & DOSSIER (POST-ASIGNACIÓN CON DATOS DINÁMICOS REALES) -->
      <div v-if="operacionesSubTab === 'acreditaciones'" class="space-y-6">
        <div class="bg-[#050810] border border-white/10 rounded-xl p-5 space-y-5">
          
          <!-- Encabezado del Dossier de Acreditación con Datos Reales y Selector de Empresa Contratista (Spec 45) -->
          <div class="border-b border-white/5 pb-4 flex flex-col md:flex-row justify-between items-start gap-4">
            <div>
              <span class="text-xs font-bold text-amber-400 uppercase tracking-wider block">
                📑 Dossier de Acreditaciones de Recursos (Post-Asignación)
              </span>
              <div class="flex flex-wrap items-center gap-3 mt-2 text-xs text-slate-300">
                <!-- SELECTOR / BADGE DE EMPRESA CONTRATISTA EJECUTORA -->
                <div class="flex items-center gap-1.5 bg-slate-900/90 px-2.5 py-1 rounded-lg border border-amber-500/40 shadow-sm">
                  <span class="text-slate-400 font-semibold text-[11px]">🏢 Contratista Ejecutora:</span>
                  <select
                    v-model="opportunity.id_empresa_emisora"
                    class="bg-transparent text-amber-300 font-bold border-none outline-none cursor-pointer text-xs"
                    title="Razón social contratista para validar compatibilidad laboral de la tripulación"
                  >
                    <option value="9" class="bg-slate-900 text-white">🏢 Grúas San Pablo SpA</option>
                    <option value="7" class="bg-slate-900 text-white">🚜 Bestmaq Arriendos SpA</option>
                    <option value="8" class="bg-slate-900 text-white">🚛 Logística del Sur SpA</option>
                    <option value="11" class="bg-slate-900 text-white">🏢 Royal Rental SpA</option>
                  </select>
                </div>
                <span class="text-slate-600">|</span>
                <span>Cliente Mandante: <strong class="text-white">{{ selectedClient?.razon_social || selectedClient?.name_empresa || opportunity.empresa_razon_social || 'Cliente Mandante' }}</strong></span>
                <span class="text-slate-600">|</span>
                <span>OT: <strong class="text-amber-400 font-mono">{{ antecedentes.identificador_formal || opportunity.codi_proyecto || 'GSP-2026-001' }}</strong></span>
                <span class="text-slate-600">|</span>
                <span>Faena: <strong class="text-slate-200">{{ siteVisit.obra_nombre || opportunity.nombre_proyecto || 'Obra Terreno' }}</strong></span>
              </div>
            </div>

            <!-- Botón Despachar Dossier B2B -->
            <button 
              @click="despacharDossierCliente"
              :disabled="tieneDocumentosVencidosOPendientes"
              :class="tieneDocumentosVencidosOPendientes ? 'bg-slate-800 text-slate-500 border-slate-700 cursor-not-allowed' : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black shadow-lg shadow-emerald-500/20 cursor-pointer'"
              class="px-4 py-2.5 rounded-xl text-xs uppercase tracking-wider transition-all font-bold flex items-center gap-2 border"
            >
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"></path></svg>
              <span>Despachar Dossier al Cliente (Email B2B)</span>
            </button>
          </div>

          <!-- Alerta Si Hay Documentos Vencidos / Bloqueo -->
          <div v-if="tieneDocumentosVencidosOPendientes" class="bg-red-500/10 border border-red-500/30 rounded-xl p-3.5 flex items-center gap-3 text-xs text-red-300">
            <svg class="w-5 h-5 text-red-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"></path></svg>
            <div>
              <strong class="font-bold block">Despacho Bloqueado:</strong>
              Existen documentos <span class="text-red-400 font-bold">VENCIDOS</span> o <span class="text-slate-400 font-bold">PENDIENTES</span>. Debes renovar o subir los certificados requeridos antes de despachar el dossier.
            </div>
          </div>

          <!-- GRID DE 3 COLUMNAS PARA OPTIMIZACIÓN ESPACIAL (EMPRESA | EQUIPOS | PERSONAS) CON ACCIONES IN-SITU -->
          <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
            
            <!-- COLUMNA 1: EMPRESA CONTRATISTA -->
            <div class="bg-[#0a0f1e] border border-white/10 rounded-xl p-4 space-y-3 flex flex-col justify-between">
              <div>
                <div class="flex justify-between items-center border-b border-white/5 pb-2">
                  <div>
                    <span class="text-xs font-bold text-sky-400 uppercase tracking-wider block">🏛️ 1. Empresa Contratista</span>
                    <span class="text-[10px] text-slate-400 font-mono">{{ getNombreEmpresaContratista(opportunity.id_empresa_emisora) }} (RUT: {{ getRutEmpresaContratista(opportunity.id_empresa_emisora) }})</span>
                  </div>
                  <button @click="agregarDocAdHoc('empresa')" type="button" class="text-[10px] bg-slate-800 hover:bg-slate-700 text-amber-400 border border-amber-500/30 px-2 py-0.5 rounded font-bold transition-all flex items-center gap-1">
                    + Exigir Doc
                  </button>
                </div>
                <div v-if="opportunity.acreditacion_docs?.empresa && opportunity.acreditacion_docs.empresa.length > 0" class="space-y-2 mt-3">
                  <div v-for="(doc, dIdx) in opportunity.acreditacion_docs.empresa" :key="'dos-emp-'+dIdx" class="flex justify-between items-center bg-black/40 p-2.5 rounded-lg border border-white/5 text-xs">
                    <div class="flex items-center gap-2 flex-1 min-w-0 pr-2">
                      <span :class="checkDocVigente(doc, 'empresa') ? 'text-emerald-400 font-bold text-sm' : 'text-red-500 font-bold text-sm'">
                        {{ checkDocVigente(doc, 'empresa') ? '✅' : '❌' }}
                      </span>
                      <span class="text-slate-200 font-medium truncate">{{ doc }}</span>
                    </div>
                    <div class="flex items-center gap-1.5 flex-shrink-0 relative">
                      <!-- Si está vigente: botón minimalista de ojo -->
                      <button v-if="checkDocVigente(doc, 'empresa')" @click.stop="verDocumentoDossier(doc, 'empresa')" type="button" title="Ver documento" class="cursor-pointer p-1.5 text-slate-400 hover:text-white hover:bg-white/10 rounded-lg transition-all">
                        <svg class="w-4 h-4 text-emerald-400/80 hover:text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"></path><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"></path></svg>
                      </button>
                      <!-- Si está faltante: botón sobrio de Subir -->
                      <label v-else title="Subir archivo" class="cursor-pointer text-[10px] bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white px-2 py-1 rounded-lg font-bold border border-white/10 transition-all flex items-center gap-1">
                        <svg class="w-3.5 h-3.5 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"></path></svg>
                        <span>Subir</span>
                        <input type="file" class="hidden" @change="subirArchivoInSitu('empresa', doc, $event)" />
                      </label>
                      <!-- Menú Kebab [...] -->
                      <div class="relative">
                        <button @click.stop="toggleKebabMenu('emp-' + dIdx)" type="button" title="Más opciones" class="cursor-pointer p-1.5 text-slate-400 hover:text-white hover:bg-white/10 rounded-lg transition-all">
                          <svg class="w-4 h-4" fill="currentColor" viewBox="0 0 20 20"><path d="M10 6a2 2 0 110-4 2 2 0 010 4zM10 12a2 2 0 110-4 2 2 0 010 4zM10 18a2 2 0 110-4 2 2 0 010 4z"></path></svg>
                        </button>
                        <div v-if="activeKebabMenuKey === 'emp-' + dIdx" class="absolute right-0 top-full mt-1 w-48 bg-[#0b1329] border border-white/10 rounded-xl shadow-2xl py-1.5 z-40 text-xs backdrop-blur-md">
                          <button @click="abrirModalVincularDoc(doc, 'empresa'); activeKebabMenuKey = null" type="button" class="w-full text-left px-3 py-1.5 text-slate-300 hover:text-white hover:bg-white/5 flex items-center gap-2 transition-colors">
                            <svg class="w-3.5 h-3.5 text-purple-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1"></path></svg>
                            <span>Vincular de Biblioteca</span>
                          </button>
                          <label class="w-full text-left px-3 py-1.5 text-slate-300 hover:text-white hover:bg-white/5 flex items-center gap-2 transition-colors cursor-pointer">
                            <svg class="w-3.5 h-3.5 text-sky-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"></path></svg>
                            <span>{{ checkDocVigente(doc, 'empresa') ? 'Reemplazar archivo' : 'Subir archivo' }}</span>
                            <input type="file" class="hidden" @change="subirArchivoInSitu('empresa', doc, $event); activeKebabMenuKey = null" />
                          </label>
                          <div class="border-t border-white/5 my-1"></div>
                          <button @click="quitarDocExigido('empresa', dIdx); activeKebabMenuKey = null" type="button" class="w-full text-left px-3 py-1.5 text-red-400 hover:text-red-300 hover:bg-red-500/10 flex items-center gap-2 transition-colors">
                            <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg>
                            <span>Quitar exigencia</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
                <div v-else class="text-xs text-slate-500 italic p-3 text-center">
                  Sin documentos exigidos de empresa.
                </div>
              </div>
            </div>

            <!-- COLUMNA 2: EQUIPOS ASIGNADOS REALES (ICONO GSP GRÚA MÓVIL 🚜) -->
            <div class="bg-[#0a0f1e] border border-white/10 rounded-xl p-4 space-y-3 flex flex-col justify-between">
              <div>
                <div class="flex justify-between items-center border-b border-white/5 pb-2">
                  <span class="text-xs font-bold text-amber-400 uppercase tracking-wider">🚜 2. Equipos Asignados</span>
                  <button @click="agregarDocAdHoc('equipos')" type="button" class="text-[10px] bg-slate-800 hover:bg-slate-700 text-amber-400 border border-amber-500/30 px-2 py-0.5 rounded font-bold transition-all flex items-center gap-1">
                    + Exigir Doc
                  </button>
                </div>
                <div class="space-y-3 mt-3">
                  <div v-for="eqId in equiposAsignadosLista" :key="'dos-eq-card-'+eqId" class="bg-black/40 p-3 rounded-lg border border-white/5 space-y-2">
                    <div class="flex justify-between items-center text-xs">
                      <span class="font-bold text-white font-mono truncate">{{ getNombreEquipoAsignado(eqId) }}</span>
                    </div>
                    <div v-if="opportunity.acreditacion_docs?.equipos && opportunity.acreditacion_docs.equipos.length > 0" class="space-y-1.5 pl-2 border-l-2 border-amber-500/30">
                      <div v-for="(doc, dIdx) in opportunity.acreditacion_docs.equipos" :key="'dos-eqp-'+eqId+'-'+dIdx" class="flex justify-between items-center text-xs bg-white/5 p-2 rounded">
                        <div class="flex items-center gap-2 flex-1 min-w-0 pr-2">
                          <span :class="checkDocVigente(doc, 'equipos', eqId) ? 'text-emerald-400 font-bold text-sm' : 'text-red-500 font-bold text-sm'">
                            {{ checkDocVigente(doc, 'equipos', eqId) ? '✅' : '❌' }}
                          </span>
                          <span class="text-slate-300 truncate">{{ extractDocName(doc) }}</span>
                        </div>
                        <div class="flex items-center gap-1.5 flex-shrink-0 relative">
                          <!-- Si está vigente: botón minimalista de ojo -->
                          <button v-if="checkDocVigente(doc, 'equipos', eqId)" @click.stop="verDocumentoDossier(doc, 'equipos', eqId)" type="button" title="Ver documento" class="cursor-pointer p-1.5 text-slate-400 hover:text-white hover:bg-white/10 rounded-lg transition-all">
                            <svg class="w-4 h-4 text-emerald-400/80 hover:text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"></path><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"></path></svg>
                          </button>
                          <!-- Si está faltante: botón sobrio de Subir -->
                          <label v-else title="Subir archivo" class="cursor-pointer text-[10px] bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white px-2 py-1 rounded-lg font-bold border border-white/10 transition-all flex items-center gap-1">
                            <svg class="w-3.5 h-3.5 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"></path></svg>
                            <span>Subir</span>
                            <input type="file" class="hidden" @change="subirArchivoInSitu('equipos', doc, $event, eqId)" />
                          </label>
                          <!-- Menú Kebab [...] -->
                          <div class="relative">
                            <button @click.stop="toggleKebabMenu('eq-' + eqId + '-' + dIdx)" type="button" title="Más opciones" class="cursor-pointer p-1.5 text-slate-400 hover:text-white hover:bg-white/10 rounded-lg transition-all">
                              <svg class="w-4 h-4" fill="currentColor" viewBox="0 0 20 20"><path d="M10 6a2 2 0 110-4 2 2 0 010 4zM10 12a2 2 0 110-4 2 2 0 010 4zM10 18a2 2 0 110-4 2 2 0 010 4z"></path></svg>
                            </button>
                            <div v-if="activeKebabMenuKey === 'eq-' + eqId + '-' + dIdx" class="absolute right-0 top-full mt-1 w-48 bg-[#0b1329] border border-white/10 rounded-xl shadow-2xl py-1.5 z-40 text-xs backdrop-blur-md">
                              <button @click="abrirModalVincularDoc(doc, 'equipos', eqId); activeKebabMenuKey = null" type="button" class="w-full text-left px-3 py-1.5 text-slate-300 hover:text-white hover:bg-white/5 flex items-center gap-2 transition-colors">
                                <svg class="w-3.5 h-3.5 text-purple-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1"></path></svg>
                                <span>Vincular de Biblioteca</span>
                              </button>
                              <label class="w-full text-left px-3 py-1.5 text-slate-300 hover:text-white hover:bg-white/5 flex items-center gap-2 transition-colors cursor-pointer">
                                <svg class="w-3.5 h-3.5 text-sky-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"></path></svg>
                                <span>{{ checkDocVigente(doc, 'equipos', eqId) ? 'Reemplazar archivo' : 'Subir archivo' }}</span>
                                <input type="file" class="hidden" @change="subirArchivoInSitu('equipos', doc, $event, eqId); activeKebabMenuKey = null" />
                              </label>
                              <div class="border-t border-white/5 my-1"></div>
                              <button @click="quitarDocExigido('equipos', dIdx); activeKebabMenuKey = null" type="button" class="w-full text-left px-3 py-1.5 text-red-400 hover:text-red-300 hover:bg-red-500/10 flex items-center gap-2 transition-colors">
                                <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg>
                                <span>Quitar exigencia</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <!-- COLUMNA 3: TRIPULACIÓN Y PERSONAL ASIGNADO REAL -->
            <div class="bg-[#0a0f1e] border border-white/10 rounded-xl p-4 space-y-3 flex flex-col justify-between">
              <div>
                <div class="flex justify-between items-center border-b border-white/5 pb-2">
                  <span class="text-xs font-bold text-emerald-400 uppercase tracking-wider">👷 3. Personal Asignado</span>
                  <button @click="agregarDocAdHoc('personas')" type="button" class="text-[10px] bg-slate-800 hover:bg-slate-700 text-emerald-400 border border-emerald-500/30 px-2 py-0.5 rounded font-bold transition-all flex items-center gap-1">
                    + Exigir Doc
                  </button>
                </div>
                <div class="space-y-3 mt-3">
                  <div v-for="(t, idx) in tripulacionAsignada" :key="'dos-trip-'+idx" class="bg-black/40 p-3 rounded-lg border border-white/5 space-y-2">
                    <div class="flex justify-between items-center text-xs">
                      <span class="font-bold text-white truncate">{{ t.cargo }}: {{ getNombrePersonaAsignada(t.id_user) }}</span>
                    </div>
                    <div v-if="opportunity.acreditacion_docs?.personas && opportunity.acreditacion_docs.personas.length > 0" class="space-y-1.5 pl-2 border-l-2 border-emerald-500/30">
                      <div v-for="(doc, dIdx) in opportunity.acreditacion_docs.personas" :key="'dos-per-'+dIdx" class="flex justify-between items-center text-xs bg-white/5 p-2 rounded">
                        <div class="flex items-center gap-2 flex-1 min-w-0 pr-2">
                          <span :class="checkDocVigente(doc, 'personas', t) ? 'text-emerald-400 font-bold text-sm' : (getConflictoEmpresaPersona(doc, t) ? 'text-amber-400 font-bold text-sm' : 'text-red-500 font-bold text-sm')">
                            {{ checkDocVigente(doc, 'personas', t) ? '✅' : (getConflictoEmpresaPersona(doc, t) ? '⚠️' : '❌') }}
                          </span>
                          <div class="min-w-0">
                            <span class="text-slate-300 truncate block">{{ extractDocName(doc) }}</span>
                            <!-- Aviso explícito de Incompatibilidad de Razón Social (Spec 45) -->
                            <span v-if="!checkDocVigente(doc, 'personas', t) && getConflictoEmpresaPersona(doc, t)" class="text-[9px] text-amber-300/90 font-mono block">
                              Incompatible: Registrado bajo {{ getConflictoEmpresaPersona(doc, t).empresa_emisora }} (OT exige {{ getNombreEmpresaContratista(opportunity.id_empresa_emisora) }})
                            </span>
                          </div>
                        </div>
                        <div class="flex items-center gap-1.5 flex-shrink-0 relative">
                          <!-- Si está vigente: botón minimalista de ojo -->
                          <button v-if="checkDocVigente(doc, 'personas', t)" @click.stop="verDocumentoDossier(doc, 'personas', t)" type="button" title="Ver documento" class="cursor-pointer p-1.5 text-slate-400 hover:text-white hover:bg-white/10 rounded-lg transition-all">
                            <svg class="w-4 h-4 text-emerald-400/80 hover:text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"></path><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"></path></svg>
                          </button>
                          <!-- Si está faltante: botón sobrio de Subir -->
                          <label v-else title="Subir archivo" class="cursor-pointer text-[10px] bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white px-2 py-1 rounded-lg font-bold border border-white/10 transition-all flex items-center gap-1">
                            <svg class="w-3.5 h-3.5 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"></path></svg>
                            <span>Subir</span>
                            <input type="file" class="hidden" @change="subirArchivoInSitu('personas', doc, $event, t)" />
                          </label>
                          <!-- Menú Kebab [...] -->
                          <div class="relative">
                            <button @click.stop="toggleKebabMenu('per-' + idx + '-' + dIdx)" type="button" title="Más opciones" class="cursor-pointer p-1.5 text-slate-400 hover:text-white hover:bg-white/10 rounded-lg transition-all">
                              <svg class="w-4 h-4" fill="currentColor" viewBox="0 0 20 20"><path d="M10 6a2 2 0 110-4 2 2 0 010 4zM10 12a2 2 0 110-4 2 2 0 010 4zM10 18a2 2 0 110-4 2 2 0 010 4z"></path></svg>
                            </button>
                            <div v-if="activeKebabMenuKey === 'per-' + idx + '-' + dIdx" class="absolute right-0 top-full mt-1 w-48 bg-[#0b1329] border border-white/10 rounded-xl shadow-2xl py-1.5 z-40 text-xs backdrop-blur-md">
                              <button @click="abrirModalVincularDoc(doc, 'personas', t); activeKebabMenuKey = null" type="button" class="w-full text-left px-3 py-1.5 text-slate-300 hover:text-white hover:bg-white/5 flex items-center gap-2 transition-colors">
                                <svg class="w-3.5 h-3.5 text-purple-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1"></path></svg>
                                <span>Vincular de Biblioteca</span>
                              </button>
                              <label class="w-full text-left px-3 py-1.5 text-slate-300 hover:text-white hover:bg-white/5 flex items-center gap-2 transition-colors cursor-pointer">
                                <svg class="w-3.5 h-3.5 text-sky-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"></path></svg>
                                <span>{{ checkDocVigente(doc, 'personas', t) ? 'Reemplazar archivo' : 'Subir archivo' }}</span>
                                <input type="file" class="hidden" @change="subirArchivoInSitu('personas', doc, $event, t); activeKebabMenuKey = null" />
                              </label>
                              <div class="border-t border-white/5 my-1"></div>
                              <button @click="quitarDocExigido('personas', dIdx); activeKebabMenuKey = null" type="button" class="w-full text-left px-3 py-1.5 text-red-400 hover:text-red-300 hover:bg-red-500/10 flex items-center gap-2 transition-colors">
                                <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg>
                                <span>Quitar exigencia</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

          </div>

          <!-- BLOQUE 4: HISTORIAL DE ENVÍOS B2B DE ESTE DOSSIER -->
          <div class="bg-[#0a0f1e] border border-white/10 rounded-xl p-4 space-y-3">
            <span class="text-xs font-bold text-slate-300 uppercase tracking-wider block border-b border-white/5 pb-2">
              📜 Historial de Envíos B2B del Dossier al Cliente
            </span>
            <div v-if="historialEnviousDossier && historialEnviousDossier.length > 0" class="space-y-2">
              <div v-for="(h, hIdx) in historialEnviousDossier" :key="'env-doss-'+hIdx" class="bg-black/40 p-3 rounded-lg border border-white/5 flex justify-between items-center text-xs">
                <div>
                  <div class="font-bold text-amber-400">Versión {{ h.version || 'v1.0' }} — {{ new Date(h.fecha).toLocaleString() }}</div>
                  <div class="text-[10px] text-slate-400 mt-0.5">Enviado por: {{ h.usuario || 'Ejecutivo Comercial' }} | Destino: {{ h.destinatarios || 'Cliente Mandante' }}</div>
                </div>
                <button @click="verPreviewCorreoHTML(h)" class="px-3 py-1.5 bg-blue-500/20 hover:bg-blue-500/30 text-blue-300 border border-blue-500/40 rounded text-xs font-bold transition-all flex items-center gap-1">
                  <span>Ver Correo 👁️</span>
                </button>
              </div>
            </div>
            <div v-else class="text-xs text-slate-500 italic p-2">
              Sin envíos de dossier registrados previamente para este proyecto.
            </div>
          </div>
        </div>
      </div>

      <!-- SUB-TAB 5: PESTAÑA PREPARACIÓN DE SALIDA (DISEÑO UX PRO SIMÉTRICO) -->
      <div v-if="operacionesSubTab === 'preparacion_salida'" class="space-y-6">
        
        <!-- STEPPER HORIZONTAL PREMIUM (60px DE ALTO - SEMÁFOROS NEÓN) -->
        <div class="bg-[#050810] border border-white/10 rounded-2xl p-4 shadow-xl">
          <div class="flex flex-col md:flex-row justify-between items-center gap-4">
            
            <!-- INDICADORES STEPPER HORIZONTALES CONECTADOS (2 PASOS) -->
            <div class="flex-1 w-full grid grid-cols-1 md:grid-cols-2 gap-3 relative">
              
              <!-- PASO 1: PATIO & FLOTA -->
              <div :class="[
                'p-3 rounded-xl border transition-all duration-300 flex items-center justify-between',
                statusSegmento2 === 'GREEN' ? 'bg-emerald-950/30 border-emerald-500/50 shadow-lg shadow-emerald-500/10' : (statusSegmento2 === 'YELLOW' ? 'bg-amber-500/10 border-amber-500 shadow-md shadow-amber-500/10' : 'bg-[#0a0f1e] border-white/10')
              ]">
                <div class="flex items-center gap-3">
                  <div :class="[
                    'w-8 h-8 rounded-lg flex items-center justify-center font-bold text-xs',
                    statusSegmento2 === 'GREEN' ? 'bg-emerald-500 text-slate-950 font-black' : (statusSegmento2 === 'YELLOW' ? 'bg-amber-500 text-slate-950 font-black' : 'bg-amber-500/20 text-amber-400 border border-amber-500/30')
                  ]">
                    1
                  </div>
                  <div>
                    <span class="text-xs font-bold text-white block">🚜 Inspección Patio & Flota</span>
                    <span class="text-[10px] text-slate-400 block">Checklist FES de Equipos</span>
                  </div>
                </div>
                <span :class="statusSegmento2 === 'GREEN' ? 'text-emerald-400 bg-emerald-500/20 border-emerald-500/30' : (statusSegmento2 === 'YELLOW' ? 'text-amber-400 bg-amber-500/20 border-amber-500/30' : 'text-slate-400 bg-slate-800 border-slate-700')" class="text-[10px] font-bold px-2 py-0.5 rounded border">
                  {{ statusSegmento2 === 'GREEN' ? '🟢 Conforme' : (statusSegmento2 === 'YELLOW' ? '🟡 Programado' : '🔴 No Agendado') }}
                </span>
              </div>

              <!-- PASO 2: ANALISTA & GPS -->
              <div :class="[
                'p-3 rounded-xl border transition-all duration-300 flex items-center justify-between',
                statusSegmento3 === 'GREEN' ? 'bg-emerald-950/30 border-emerald-500/50 shadow-lg shadow-emerald-500/10' : (statusSegmento3 === 'YELLOW' ? 'bg-amber-500/10 border-amber-500 shadow-md shadow-amber-500/10' : 'bg-[#0a0f1e] border-white/10')
              ]">
                <div class="flex items-center gap-3">
                  <div :class="[
                    'w-8 h-8 rounded-lg flex items-center justify-center font-bold text-xs',
                    statusSegmento3 === 'GREEN' ? 'bg-emerald-500 text-slate-950 font-black' : 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                  ]">
                    2
                  </div>
                  <div>
                    <span class="text-xs font-bold text-white block">💻 Despacho Conductor & GPS</span>
                    <span class="text-[10px] text-slate-400 block">Revisión 360 & Geocerca</span>
                  </div>
                </div>
                <span :class="statusSegmento3 === 'GREEN' ? 'text-emerald-400 bg-emerald-500/20 border-emerald-500/30' : (statusSegmento3 === 'YELLOW' ? 'text-amber-400 bg-amber-500/20 border-amber-500/30' : 'text-red-400 bg-red-500/20 border-red-500/30')" class="text-[10px] font-bold px-2 py-0.5 rounded border">
                  {{ statusSegmento3 === 'GREEN' ? '🟢 Habilitado' : (statusSegmento3 === 'YELLOW' ? '🟡 En Proceso' : '🔴 No Iniciado') }}
                </span>
              </div>

            </div>

            <!-- HITO GLOBAL DE PASE A TERRENO -->
            <div class="flex-shrink-0 bg-[#0a0f1e] p-3 rounded-xl border border-white/10 flex items-center gap-3">
              <div class="text-right">
                <span class="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Estado Pase Terreno</span>
                <span :class="statusSegmento3 === 'GREEN' || statusSegmento2 === 'GREEN' ? 'text-emerald-400 font-black' : 'text-amber-400 font-bold'" class="text-xs font-mono block">
                  {{ statusSegmento3 === 'GREEN' || statusSegmento2 === 'GREEN' ? '🟢 PASE LIBERADO' : '🟡 LISTO PARA SALIDA' }}
                </span>
              </div>
              <div :class="statusSegmento3 === 'GREEN' || statusSegmento2 === 'GREEN' ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-400'" class="p-2 rounded-lg font-bold text-xs">
                {{ statusSegmento3 === 'GREEN' ? '2/2' : '1/2' }}
              </div>
            </div>

          </div>
        </div>

        <!-- GRILLA DE 2 COLUMNAS PARALELAS SIMÉTRICAS -->
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          
          <!-- COLUMNA 1: INSPECCIÓN SALIDA DE PATIO POR EQUIPO -->
          <div class="bg-[#0a0f1e] border border-amber-500/20 hover:border-amber-500/40 transition-all rounded-2xl p-5 space-y-4 flex flex-col justify-between shadow-xl min-h-[460px]">
            <div class="space-y-4 flex-1 flex flex-col min-h-0">
              <div class="flex justify-between items-center border-b border-white/10 pb-3 flex-shrink-0">
                <span class="text-xs font-bold text-amber-400 uppercase tracking-wider flex items-center gap-2">
                  <span class="w-2.5 h-2.5 rounded-full" :class="statusSegmento2 === 'GREEN' ? 'bg-emerald-500' : (statusSegmento2 === 'YELLOW' ? 'bg-amber-500' : 'bg-red-500')"></span>
                  🚜 1. Inspección Patio & Flota
                </span>
                <div class="flex items-center gap-2">
                  <button 
                    @click="sincronizarInspeccionesPWA" 
                    type="button" 
                    :disabled="sincronizandoInspecciones" 
                    class="w-7 h-7 bg-amber-500/10 hover:bg-amber-500/20 text-amber-400 border border-amber-500/30 rounded-lg font-bold transition-all flex items-center justify-center cursor-pointer shadow-sm"
                    title="Refrescar estado de inspecciones de patio en terreno"
                  >
                    <svg 
                      class="w-4 h-4" 
                      :class="sincronizandoInspecciones ? 'animate-spin' : ''" 
                      fill="none" 
                      stroke="currentColor" 
                      viewBox="0 0 24 24"
                    >
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"></path>
                    </svg>
                  </button>
                </div>
              </div>

              <!-- Lista de Tarjetas de Inspección por Equipo (Formato Acordeón Compacto) -->
              <div class="space-y-2.5 flex-1 overflow-y-auto max-h-[65vh] pr-1">
                <!-- Modalidad Servicio Exclusivo de Personal Certificado / Solo Rigger (Sin Maquinaria - REQ-1090) -->
                <div
                  v-if="equiposAsignadosLista.length === 0"
                  class="bg-emerald-950/20 border border-emerald-500/30 rounded-xl p-4 space-y-3"
                >
                  <div class="flex items-start justify-between gap-2">
                    <div class="flex items-center gap-2">
                      <span class="text-lg">👷</span>
                      <div>
                        <div class="text-xs font-black text-emerald-300 uppercase tracking-wider">
                          Servicio Exclusivo de Personal Certificado en Terreno
                        </div>
                        <div class="text-[10px] text-slate-300 mt-0.5">
                          Orden de Trabajo sin maquinaria asignada (Exenta de Checklist de Patio y Hoja de Ruta GPS).
                        </div>
                      </div>
                    </div>
                    <span class="text-[9px] px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-bold uppercase whitespace-nowrap">
                      🟢 Exento de Flota
                    </span>
                  </div>

                  <div class="bg-[#050810] border border-white/10 rounded-lg p-3 space-y-2">
                    <div class="flex items-center justify-between">
                      <span class="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Especialista(s) Asignado(s):</span>
                      <button
                        type="button"
                        @click="operacionesSubTab = 'asignacion'"
                        class="text-[9px] text-amber-400 hover:text-amber-300 font-bold flex items-center gap-1 cursor-pointer bg-amber-500/10 hover:bg-amber-500/20 px-2 py-0.5 rounded border border-amber-500/30 transition-colors"
                      >
                        ✏️ Modificar en Asignación
                      </button>
                    </div>
                    <div v-if="tripulacionAsignada.filter(t => t.id_user).length > 0" class="space-y-1.5">
                      <div
                        v-for="(pers, pIdx) in tripulacionAsignada.filter(t => t.id_user)"
                        :key="'pers-patio-'+pIdx"
                        class="flex items-center justify-between text-xs text-white bg-white/[0.03] px-2.5 py-1.5 rounded border border-white/5"
                      >
                        <span class="font-bold text-slate-200 truncate">
                          🦺 {{ getNombrePersonaAsignada(pers.id_user) }}
                          <span class="text-cyan-400 text-[10px] ml-1">({{ pers.cargo || 'Rigger Certificado' }})</span>
                        </span>
                        <span class="bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 px-1.5 py-0.5 rounded text-[9px] font-bold">🟢 ASIGNADO</span>
                      </div>
                    </div>
                    <div v-else class="text-xs text-amber-300 italic">
                      ⚠️ Aún no se ha seleccionado el especialista en la pestaña 3. Asignación.
                    </div>
                  </div>
                </div>

                <div 
                  v-for="eqId in equiposAsignadosLista" 
                  :key="'insp-eq-'+eqId" 
                  class="bg-[#050810] rounded-xl border transition-all overflow-hidden"
                  :class="isEquipoPatioExpanded(eqId) ? 'border-amber-500/40 shadow-lg shadow-amber-500/5' : 'border-white/10 hover:border-white/20'"
                >
                  <!-- Cabecera Resumen Compacta (Fila de Control) -->
                  <div 
                    @click="toggleExpandEquipoPatio(eqId)"
                    class="flex items-center justify-between p-3 cursor-pointer hover:bg-white/[0.03] transition-colors select-none"
                    :class="isEquipoPatioExpanded(eqId) ? 'border-b border-white/10 bg-white/[0.02]' : ''"
                  >
                    <div class="flex items-center gap-2.5 min-w-0 pr-2">
                      <span class="text-base flex-shrink-0">🚜</span>
                      <div class="min-w-0">
                        <div class="font-bold text-white font-mono text-xs truncate" :title="getNombreEquipoAsignado(eqId)">
                          {{ getNombreEquipoAsignado(eqId) }}
                        </div>
                        <div class="flex items-center gap-2 mt-1">
                          <!-- Badge de Estado de Inspección -->
                          <span 
                            class="text-[9px] px-2 py-0.5 rounded font-bold uppercase border tracking-wider flex items-center gap-1"
                            :class="{
                              'bg-emerald-500/10 text-emerald-400 border-emerald-500/30': getEstadoInspeccionEquipo(eqId) === 'EJECUTADA_OK',
                              'bg-red-500/10 text-red-400 border-red-500/30': getEstadoInspeccionEquipo(eqId) === 'RECHAZADA',
                              'bg-purple-500/20 text-purple-300 border-purple-500/40 animate-pulse': getEstadoInspeccionEquipo(eqId) === 'EN_VERIFICACION',
                              'bg-blue-500/20 text-blue-300 border-blue-500/40 animate-pulse': getEstadoInspeccionEquipo(eqId) === 'EN_EJECUCION',
                              'bg-amber-500/10 text-amber-400 border-amber-500/30': getEstadoInspeccionEquipo(eqId) === 'PLANIFICADA',
                              'bg-slate-500/10 text-slate-400 border-slate-500/20': getEstadoInspeccionEquipo(eqId) === 'NO_ASIGNADA'
                            }"
                          >
                            <span v-if="getEstadoInspeccionEquipo(eqId) === 'EJECUTADA_OK'">🟢 Ejecutada OK</span>
                            <span v-else-if="getEstadoInspeccionEquipo(eqId) === 'RECHAZADA'">🔴 Rechazada / Taller</span>
                            <span v-else-if="getEstadoInspeccionEquipo(eqId) === 'EN_VERIFICACION'">🟣 En Verificación FES</span>
                            <span v-else-if="getEstadoInspeccionEquipo(eqId) === 'EN_EJECUCION'">🔵 En Ejecución</span>
                            <span v-else-if="getEstadoInspeccionEquipo(eqId) === 'PLANIFICADA'">🟡 Planificada</span>
                            <span v-else>⚪ No Asignada</span>
                          </span>

                          <!-- Badge de Acreditación Oficial (Idéntico a Asignación) -->
                          <button 
                            type="button" 
                            v-if="getSemaforoEquipo(eqId) === 'GREEN'" 
                            @click.stop="abrirDetalleAcreditacion('equipo', eqId)" 
                            class="bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/30 px-1.5 py-0.5 rounded text-[9px] font-bold font-sans flex-shrink-0 cursor-pointer transition-transform hover:scale-105" 
                            title="Ver detalle de acreditaciones de este equipo"
                          >
                            🟢 VIG
                          </button>
                          <button 
                            type="button" 
                            v-else-if="getSemaforoEquipo(eqId) === 'YELLOW'" 
                            @click.stop="abrirDetalleAcreditacion('equipo', eqId)" 
                            class="bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/30 px-1.5 py-0.5 rounded text-[9px] font-bold font-sans flex-shrink-0 cursor-pointer transition-transform hover:scale-105" 
                            title="Ver detalle de acreditaciones de este equipo"
                          >
                            🟡 VNC
                          </button>
                          <button 
                            type="button" 
                            v-else 
                            @click.stop="abrirDetalleAcreditacion('equipo', eqId)" 
                            class="bg-red-500/20 hover:bg-red-500/30 text-red-300 border border-red-500/30 px-1.5 py-0.5 rounded text-[9px] font-bold font-sans flex-shrink-0 cursor-pointer transition-transform hover:scale-105" 
                            title="Ver detalle de acreditaciones de este equipo"
                          >
                            🔴 VNC
                          </button>

                          <span v-if="getInspeccionEquipo(eqId)?.id_survey" class="text-[9px] px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-300 font-mono font-bold border border-indigo-500/30">
                            #{{ getInspeccionEquipo(eqId).id_survey }}
                          </span>

                          <span v-if="getInspeccionEquipo(eqId)?.id_survey && getInspeccionEquipo(eqId)?.fecha_inspeccion_plan" class="text-[9px] text-slate-400 font-mono">
                            📅 {{ getInspeccionEquipo(eqId).fecha_inspeccion_plan }} {{ getInspeccionEquipo(eqId).hora_inspeccion_plan || '' }}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div class="flex items-center gap-2 flex-shrink-0">
                      <!-- Acción Rápida: Despacho de Viaje Directo en Cabecera -->
                      <button 
                        v-if="!getViajeDeEquipo(eqId) && !getInspeccionEquipo(eqId)?.salida_autorizada"
                        @click.stop="autorizarSalidaEquipo(eqId, false)" 
                        :disabled="autorizandoSalidaId === eqId"
                        type="button" 
                        class="text-[10px] bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-slate-950 font-black px-2.5 py-1 rounded-lg transition-all flex items-center gap-1 cursor-pointer shadow disabled:opacity-50"
                        title="Asignar y Notificar Viaje inmediatamente al Conductor"
                      >
                        <span>🚀</span> Despachar Viaje
                      </button>
                      <button 
                        v-else-if="getViajeDeEquipo(eqId)"
                        @click.stop="abrirMapaViaje(getViajeDeEquipo(eqId))" 
                        type="button" 
                        class="text-[10px] bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 px-2 py-1 rounded font-bold transition-all flex items-center gap-1 cursor-pointer"
                        title="Ver Telemetría GPS en Vivo"
                      >
                        <span>🗺️</span> Telemetría
                      </button>

                      <!-- Botón Ver PDF si está ejecutada -->
                      <button 
                        v-if="getInspeccionEquipo(eqId)?.patio_checklist_completado || getEstadoInspeccionEquipo(eqId) === 'EJECUTADA_OK'"
                        @click.stop="abrirPDFInspeccion(getInspeccionEquipo(eqId).id_survey, eqId)"
                        type="button"
                        class="text-[10px] bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 px-2 py-1 rounded font-bold transition-all flex items-center gap-1 cursor-pointer"
                        title="Ver Documento PDF Oficial de la Inspección"
                      >
                        📄 Ver PDF
                      </button>

                      <!-- Chevron Desplegable -->
                      <div 
                        class="w-6 h-6 rounded-full bg-white/5 flex items-center justify-center text-slate-400 hover:text-white transition-transform duration-200"
                        :class="isEquipoPatioExpanded(eqId) ? 'rotate-180 text-amber-400 bg-amber-500/10' : ''"
                      >
                        <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path>
                        </svg>
                      </div>
                    </div>
                  </div>

                  <!-- Cuerpo Expandido (Formulario al abrir el Chevron) -->
                  <div v-show="isEquipoPatioExpanded(eqId)" class="p-3.5 space-y-3 bg-[#0a0f1e]/60 text-xs">
                    <div>
                      <div class="flex items-center justify-between mb-1">
                        <label class="text-[10px] text-slate-400 font-semibold flex items-center gap-1.5">
                          <span>👷</span> Operador / Conductor Asignado
                        </label>
                        <button 
                          type="button" 
                          @click="operacionesSubTab = 'asignacion'" 
                          class="text-[9px] text-amber-400 hover:text-amber-300 font-bold flex items-center gap-1 cursor-pointer bg-amber-500/10 hover:bg-amber-500/20 px-2 py-0.5 rounded border border-amber-500/30 transition-colors"
                          title="Cambiar asignación de operador o equipo en la etapa de Asignación"
                        >
                          ✏️ Modificar en Asignación
                        </button>
                      </div>
                      <div class="w-full bg-[#050810] border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-white flex items-center justify-between">
                        <span class="font-medium text-slate-200 truncate">
                          {{ getNombreOperadorAsignado(eqId) }}
                          <span v-if="getOperadorAsignadoAEquipo(eqId)?.cargo" class="text-slate-400 text-[10px]">({{ getOperadorAsignadoAEquipo(eqId)?.cargo }})</span>
                        </span>
                        <template v-if="getOperadorAsignadoAEquipo(eqId)?.id_user">
                          <span v-if="getSemaforoTripulante(getOperadorAsignadoAEquipo(eqId)?.id_user) === 'GREEN'" class="bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 px-1.5 py-0.2 rounded text-[9px] font-bold">🟢 VIG</span>
                          <span v-else-if="getSemaforoTripulante(getOperadorAsignadoAEquipo(eqId)?.id_user) === 'YELLOW'" class="bg-amber-500/20 text-amber-300 border border-amber-500/30 px-1.5 py-0.2 rounded text-[9px] font-bold">🟡 VNC</span>
                          <span v-else class="bg-red-500/20 text-red-300 border border-red-500/30 px-1.5 py-0.2 rounded text-[9px] font-bold">🔴 VNC</span>
                        </template>
                      </div>
                      <p class="text-[9.5px] text-slate-400 mt-1 leading-tight">
                        ℹ️ Por protocolo operacional, los cambios de operador o equipo se gestionan exclusivamente en la <strong>etapa de Asignación (Sub-tab 2)</strong> para mantener la trazabilidad formal del proceso.
                      </p>
                    </div>

                    <div>
                      <label class="block text-[10px] text-slate-400 font-semibold mb-1">Fecha & Hora Programada *</label>
                      <div class="grid grid-cols-2 gap-2">
                        <input type="date" v-model="getInspeccionEquipo(eqId).fecha_inspeccion_plan" :disabled="!!getInspeccionEquipo(eqId)?.id_survey" class="bg-[#050810] border border-white/10 rounded-lg px-2 py-1 text-xs text-white [color-scheme:dark] disabled:opacity-60 disabled:cursor-not-allowed" />
                        <input type="time" v-model="getInspeccionEquipo(eqId).hora_inspeccion_plan" :disabled="!!getInspeccionEquipo(eqId)?.id_survey" class="bg-[#050810] border border-white/10 rounded-lg px-2 py-1 text-xs text-white [color-scheme:dark] disabled:opacity-60 disabled:cursor-not-allowed" />
                      </div>
                    </div>

                    <!-- SECCIÓN 1: INSPECCIÓN DE PRE-USO / PATIO -->
                    <div class="bg-slate-900/60 p-3 rounded-xl border border-white/10 space-y-2 text-xs">
                      <div class="flex justify-between items-center">
                        <span class="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                          <span>📋</span> Inspección de Pre-Uso
                        </span>
                        <span v-if="getInspeccionEquipo(eqId)?.patio_checklist_completado || getEstadoInspeccionEquipo(eqId) === 'EJECUTADA_OK'" class="text-[10px] font-bold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/30">
                          🟢 Conforme
                        </span>
                        <span v-else-if="getEstadoInspeccionEquipo(eqId) === 'EN_VERIFICACION'" class="text-[10px] font-bold text-purple-300 bg-purple-500/10 px-2 py-0.5 rounded border border-purple-500/30 animate-pulse">
                          🟣 En Verificación FES
                        </span>
                        <span v-else-if="getEstadoInspeccionEquipo(eqId) === 'EN_EJECUCION'" class="text-[10px] font-bold text-blue-300 bg-blue-500/10 px-2 py-0.5 rounded border border-blue-500/30 animate-pulse">
                          🔵 En Ejecución
                        </span>
                        <span v-else-if="getEstadoInspeccionEquipo(eqId) === 'RECHAZADA'" class="text-[10px] font-bold text-red-400 bg-red-500/10 px-2 py-0.5 rounded border border-red-500/30">
                          🔴 Rechazada / Taller
                        </span>
                        <span v-else-if="getInspeccionEquipo(eqId)?.id_survey" class="text-[10px] font-bold text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/30">
                          🟡 Programada (#{{ getInspeccionEquipo(eqId).id_survey }})
                        </span>
                        <span v-else class="text-[10px] text-slate-500 bg-white/5 px-2 py-0.5 rounded border border-white/5">
                          ⚪ Sin Asignar
                        </span>
                      </div>

                      <!-- Acciones de inspección -->
                      <div v-if="!getInspeccionEquipo(eqId)?.id_survey" class="flex gap-2 pt-1">
                        <button 
                          @click="programarInspeccionPatioEquipo(eqId)" 
                          class="flex-1 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-lg text-xs uppercase transition-all shadow cursor-pointer"
                        >
                          🚀 Asignar Inspección al Operador
                        </button>
                      </div>

                      <div v-else-if="!getInspeccionEquipo(eqId)?.patio_checklist_completado && getEstadoInspeccionEquipo(eqId) !== 'EJECUTADA_OK'" class="flex gap-2 pt-1">
                        <button @click="abrirVisorWeb(getInspeccionEquipo(eqId).id_survey || 76)" class="flex-1 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded font-bold text-xs flex items-center justify-center gap-1 cursor-pointer">
                          👁️ Ver en Pantalla
                        </button>
                        <button @click="eliminarInspeccionEquipo(eqId)" class="py-1.5 px-3 bg-red-500/20 hover:bg-red-500/30 text-red-300 border border-red-500/40 rounded font-bold text-xs flex items-center justify-center gap-1 cursor-pointer" title="Reiniciar inspección de patio para volver a programarla">
                          🔄 Reiniciar
                        </button>
                      </div>

                      <div v-else class="flex gap-2 pt-1">
                        <button @click="abrirPDFInspeccion(getInspeccionEquipo(eqId).id_survey, eqId)" class="flex-1 py-1.5 bg-emerald-600/30 hover:bg-emerald-600/50 text-emerald-300 border border-emerald-500/40 rounded font-bold text-xs flex items-center justify-center gap-1 cursor-pointer" title="Ver Documento PDF Oficial Firmado">
                          📄 Ver PDF Firmado
                        </button>
                        <button @click="abrirVisorWeb(getInspeccionEquipo(eqId).id_survey || 76)" class="px-3 py-1.5 bg-indigo-600/30 hover:bg-indigo-600/50 text-indigo-300 border border-indigo-500/40 rounded font-bold text-xs flex items-center justify-center gap-1 cursor-pointer" title="Ver Vista HTML en Pantalla">
                          👁️ Web
                        </button>
                      </div>
                    </div>

                    <!-- SECCIÓN 2: DESPACHO & HOJA DE RUTA DE VIAJE (SIEMPRE DISPONIBLE E INDEPENDIENTE) -->
                    <div class="p-3 bg-blue-950/20 border border-blue-500/30 rounded-xl space-y-2.5 text-xs">
                      <div class="flex justify-between items-center">
                        <span class="text-[10px] font-bold uppercase tracking-wider text-blue-300 flex items-center gap-1.5">
                          <span>🚛</span> Despacho & Hoja de Ruta
                        </span>
                        <span v-if="getViajeDeEquipo(eqId)" :class="getViajeDeEquipo(eqId).estado_trayecto === 'LLEGADO' || getViajeDeEquipo(eqId).estado_viaje === 'ARRIBADO_FAENA' ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' : (getViajeDeEquipo(eqId).estado_trayecto === 'EN_RUTA' || getViajeDeEquipo(eqId).km_inicial ? 'bg-blue-500/20 text-blue-300 border-blue-500/40 animate-pulse' : 'bg-amber-500/20 text-amber-300 border-amber-500/40')" class="text-[9px] px-2 py-0.5 rounded border font-bold">
                          {{ getViajeDeEquipo(eqId).estado_trayecto === 'LLEGADO' || getViajeDeEquipo(eqId).estado_viaje === 'ARRIBADO_FAENA' ? '🟢 ARRIBADO' : (getViajeDeEquipo(eqId).estado_trayecto === 'EN_RUTA' || getViajeDeEquipo(eqId).km_inicial ? '🔵 EN RUTA' : '🟡 SALIDA PENDIENTE') }}
                        </span>
                        <span v-else-if="getInspeccionEquipo(eqId)?.salida_autorizada" class="text-[9px] px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-bold">
                          ✅ Salida Autorizada
                        </span>
                        <span v-else class="text-[9px] px-2 py-0.5 rounded bg-amber-500/10 text-amber-400 border border-amber-500/30 font-bold">
                          🟡 Listo para Despachar
                        </span>
                      </div>

                      <!-- CASO 1: SI YA EXISTE VIAJE REGISTRADO EN BD (EN RUTA O ARRIBADO A FAENA) -->
                      <div v-if="getViajeDeEquipo(eqId)" class="p-2.5 bg-black/60 border border-blue-500/30 rounded-lg space-y-2 font-mono text-[10.5px]">
                        <div class="grid grid-cols-2 gap-2 text-slate-300 bg-white/[0.02] p-2 rounded border border-white/5">
                          <div>Odóm: <strong class="text-amber-400 font-bold">{{ getViajeDeEquipo(eqId).km_inicial != null ? getViajeDeEquipo(eqId).km_inicial : '---' }} ➔ {{ getViajeDeEquipo(eqId).km_final != null ? getViajeDeEquipo(eqId).km_final : '---' }} KM</strong></div>
                          <div>Horóm: <strong class="text-amber-400 font-bold">{{ getViajeDeEquipo(eqId).horometro_inicial != null ? getViajeDeEquipo(eqId).horometro_inicial : '---' }} ➔ {{ getViajeDeEquipo(eqId).horometro_final != null ? getViajeDeEquipo(eqId).horometro_final : '---' }} HRS</strong></div>
                        </div>
                        
                        <div class="flex justify-between items-center text-[10px] text-slate-400 pt-0.5">
                          <span class="text-blue-300">🛰️ {{ getViajeDeEquipo(eqId).pings_ruta?.length || 0 }} waypoints GPS</span>
                          <span v-if="Number(getViajeDeEquipo(eqId).total_litros) > 0" class="text-amber-300">⛽ {{ getViajeDeEquipo(eqId).total_litros }} L</span>
                          <span :class="getViajeDeEquipo(eqId).pin_hash || getViajeDeEquipo(eqId).km_inicial != null ? 'text-emerald-400' : 'text-slate-400'">
                            🔐 PIN {{ getViajeDeEquipo(eqId).pin_hash || getViajeDeEquipo(eqId).km_inicial != null ? 'Validado ✅' : 'Pendiente' }}
                          </span>
                        </div>
                        
                        <div class="flex gap-2 pt-1 font-sans">
                          <button 
                            @click.stop="abrirMapaViaje(getViajeDeEquipo(eqId))" 
                            type="button" 
                            class="flex-1 py-1.5 bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-slate-950 font-black rounded-lg text-xs flex items-center justify-center gap-1.5 transition-all shadow cursor-pointer uppercase tracking-wider"
                          >
                            <span>🗺️</span> Telemetría
                          </button>
                          <a 
                            :href="getLinkViajeOperador(eqId)" 
                            target="_blank" 
                            class="px-3 py-1.5 bg-blue-600/30 hover:bg-blue-600/50 text-blue-300 border border-blue-500/40 rounded-lg font-bold text-xs flex items-center justify-center gap-1 no-underline cursor-pointer"
                            title="Abrir vista del conductor"
                          >
                            <span>📱</span> Hoja
                          </a>
                          <button 
                            @click="autorizarSalidaEquipo(eqId, true)" 
                            :disabled="autorizandoSalidaId === eqId"
                            type="button" 
                            class="px-2.5 py-1.5 bg-white/5 hover:bg-white/10 text-slate-300 border border-white/10 rounded-lg font-bold text-xs flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                            title="Reenviar correo y WhatsApp"
                          >
                            <span>🔁</span>
                          </button>
                        </div>
                      </div>

                      <!-- CASO 2: SI ESTÁ AUTORIZADA LA SALIDA PERO AÚN NO INICIA DESPLAZAMIENTO -->
                      <div v-else-if="getInspeccionEquipo(eqId)?.salida_autorizada" class="space-y-1.5">
                        <div class="flex items-center justify-between bg-emerald-950/40 p-2 rounded border border-emerald-500/40 text-[11px]">
                          <span class="font-bold text-emerald-300 flex items-center gap-1.5">
                            <span>✅</span> Notificado • {{ new Date(getInspeccionEquipo(eqId).fecha_autorizacion_salida || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) }}
                          </span>
                          <span class="text-[9.5px] text-slate-400 font-mono">Esperando Odómetro</span>
                        </div>
                        <div class="flex gap-2">
                          <a 
                            :href="getLinkViajeOperador(eqId)" 
                            target="_blank" 
                            class="flex-1 py-1.5 bg-blue-600/30 hover:bg-blue-600/50 text-blue-300 border border-blue-500/40 rounded font-bold text-[11px] flex items-center justify-center gap-1 no-underline cursor-pointer"
                          >
                            <span>📲</span> Ver Registro de Viaje
                          </a>
                          <button 
                            @click="autorizarSalidaEquipo(eqId, true)" 
                            :disabled="autorizandoSalidaId === eqId"
                            type="button" 
                            class="px-2.5 py-1.5 bg-white/5 hover:bg-white/10 text-slate-300 border border-white/10 rounded font-bold text-[11px] flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                            title="Reenviar enlace de viaje por correo y WhatsApp"
                          >
                            <span>🔁</span> Reenviar
                          </button>
                        </div>
                      </div>

                      <!-- CASO 3: VIAJE NO DESPACHADO AÚN (DISPONIBLE DIRECTAMENTE, CON O SIN INSPECCIÓN) -->
                      <div v-else class="space-y-2">
                        <button 
                          @click="autorizarSalidaEquipo(eqId, false)" 
                          :disabled="autorizandoSalidaId === eqId"
                          type="button" 
                          class="w-full py-2.5 bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-slate-950 font-black rounded-lg text-xs uppercase tracking-wider transition-all shadow-md shadow-emerald-500/20 flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <span v-if="autorizandoSalidaId === eqId" class="animate-spin">⏳</span>
                          <span v-else>🚀</span>
                          <span>{{ autorizandoSalidaId === eqId ? 'Despachando Viaje...' : 'Despachar Viaje & Notificar Conductor' }}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div class="pt-2 border-t border-white/5 flex-shrink-0">
              <span class="text-[10px] text-slate-400 block text-center">
                Total Inspecciones: <strong class="text-amber-400">{{ equiposAsignadosLista.length }} equipo(s)</strong>
              </span>
            </div>
          </div>

          <!-- COLUMNA 2: DESPACHO CONDUCTOR & GPS -->
          <div class="bg-[#0a0f1e] border border-emerald-500/20 hover:border-emerald-500/40 transition-all rounded-2xl p-5 space-y-4 flex flex-col justify-between shadow-xl min-h-[460px]">
            <div class="space-y-4">
              <div class="flex justify-between items-center border-b border-white/10 pb-3">
                <span class="text-xs font-bold text-emerald-400 uppercase tracking-wider flex items-center gap-2">
                  <span class="w-2.5 h-2.5 rounded-full" :class="statusSegmento3 === 'GREEN' ? 'bg-emerald-500' : (statusSegmento3 === 'YELLOW' ? 'bg-amber-500' : 'bg-red-500')"></span>
                  💻 2. Despacho Conductor & GPS
                </span>
                <span class="text-[10px] text-emerald-300 font-mono bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/30">GPS Live</span>
              </div>

              <div class="space-y-2">
                <label class="block text-[10px] text-slate-400 font-semibold">Instrucciones al Analista:</label>
                <textarea v-model="preparacionSalidaState.analista_instrucciones" :disabled="preparacionSalidaState.preparacion_finalizada" rows="2" placeholder="Instruya detalles del servicio para seguimiento..." class="w-full bg-[#050810] border border-white/10 rounded-xl p-2.5 text-xs text-white outline-none resize-none disabled:opacity-50"></textarea>
              </div>

              <div class="bg-[#050810] p-3 rounded-xl border border-white/5 space-y-2 text-xs">
                <label class="flex items-center gap-2 text-slate-200 cursor-pointer">
                  <input type="checkbox" v-model="preparacionSalidaState.analista_revision_360" :disabled="preparacionSalidaState.preparacion_finalizada" class="accent-emerald-500" />
                  <span>1. <strong>Análisis 360 Rápido</strong> Revisado</span>
                </label>

                <div class="space-y-1.5 pt-1 border-t border-white/5">
                  <label class="flex items-center gap-2 text-slate-200 cursor-pointer">
                    <input type="checkbox" v-model="preparacionSalidaState.analista_geocerca_activa" :disabled="preparacionSalidaState.preparacion_finalizada" class="accent-emerald-500" />
                    <span>2. <strong>Geocerca GPS</strong> Configurada</span>
                  </label>
                  <div v-if="preparacionSalidaState.analista_geocerca_activa" class="flex items-center gap-2 pl-6">
                    <span class="text-[10px] text-slate-400">Radio (m):</span>
                    <input type="number" v-model.number="preparacionSalidaState.analista_geocerca_radio_m" min="100" max="5000" class="w-20 bg-[#0a0f1e] border border-white/10 rounded px-2 py-0.5 text-xs text-white font-mono" />
                  </div>
                </div>
              </div>

              <div class="bg-slate-800/80 p-2.5 rounded-xl border border-slate-600/50">
                <label class="flex items-center gap-2 text-white cursor-pointer select-none">
                  <input type="checkbox" v-model="preparacionSalidaState.validacion_estricta" :disabled="preparacionSalidaState.preparacion_finalizada" class="accent-emerald-500 w-4 h-4" />
                  <span class="text-[10px] font-bold">☑️ Preparación Aprobada & Flota Liberada</span>
                </label>
              </div>
            </div>

            <div class="pt-2">
              <button 
                @click="notificarAnalistaOperaciones" 
                :disabled="preparacionSalidaState.preparacion_finalizada || preparacionSalidaState.analista_notificado" 
                class="w-full py-3 bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-500 text-white font-bold rounded-xl text-xs uppercase tracking-wider transition-all shadow-lg shadow-emerald-600/20"
              >
                <span>{{ preparacionSalidaState.analista_notificado ? 'Analista Notificado' : 'Enviar Instrucción a Analista' }}</span>
              </button>
            </div>
          </div>

        </div>

        <!-- BOTONERA UNIFICADA FINAL: LIBERACIÓN DE FLOTA & PASE A EJECUCIÓN EN TERRENO -->
        <div class="bg-[#050810] border border-white/10 rounded-2xl p-5 shadow-2xl flex flex-col md:flex-row justify-between items-center gap-4">
          <div>
            <span class="text-xs font-bold text-white block uppercase tracking-wider">Hito de Cierre Operational</span>
            <span class="text-[11px] text-slate-400 block">Requiere cumplimiento de la validación estricta de salida para liberar el proyecto a faena en terreno.</span>
          </div>
          <button 
            @click="finalizarPreparacionSalida" 
            :disabled="preparacionSalidaState.preparacion_finalizada" 
            class="w-full md:w-auto px-8 py-3.5 bg-emerald-500 hover:bg-emerald-400 disabled:bg-emerald-500/20 disabled:text-emerald-400 text-slate-950 font-black rounded-xl text-xs uppercase tracking-widest transition-all shadow-xl shadow-emerald-500/20 flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed"
          >
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"></path></svg>
            <span>{{ preparacionSalidaState.preparacion_finalizada ? '🎉 Preparación de Salida Completada' : (equiposAsignadosLista.length === 0 ? '🚀 LIBERAR PERSONAL CERTIFICADO A EJECUCIÓN EN TERRENO' : '🚀 FINALIZAR PREPARACIÓN & LIBERAR FLOTA A EJECUCIÓN TERRENO') }}</span>
          </button>
        </div>

        <!-- PANEL DE MONITOREO DE CONVOY, ENLACES DE VIAJE MÓVIL & AUTORIZACIÓN COPEC -->
        <div class="bg-[#050810] border border-blue-500/30 rounded-2xl p-5 shadow-2xl space-y-4">
          <div class="flex flex-col md:flex-row justify-between items-start md:items-center gap-2 border-b border-white/10 pb-3">
            <div class="flex items-center gap-2">
              <span class="text-xl">🛰️</span>
              <div>
                <h3 class="text-xs font-black text-blue-400 uppercase tracking-wider">Monitoreo de Convoy & Enlaces de Viaje Móvil (/viaje/:token)</h3>
                <p class="text-[10px] text-slate-400">Despacho de enlaces web para conductores y telemetría de ruta offline-first</p>
              </div>
            </div>
            <span class="text-[10px] bg-blue-500/10 text-blue-300 border border-blue-500/30 px-2.5 py-1 rounded font-mono font-bold">
              {{ viajesConvoyLista.length }} Vehículo(s) en Convoy
            </span>
          </div>

          <!-- LISTA DE VEHÍCULOS Y ENLACES MÓVILES -->
          <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div v-for="vj in viajesConvoyLista" :key="vj.token" class="bg-[#0a0f1e] border border-white/10 rounded-xl p-3.5 space-y-2.5">
              <div class="flex justify-between items-start">
                <div>
                  <span class="text-[10px] font-mono font-bold text-amber-400 block">🚜 {{ vj.patente }}</span>
                  <span class="text-xs font-bold text-white block">{{ vj.nombre_equipo || vj.modelo }}</span>
                </div>
                <span :class="vj.estado === 'ARRIBADO_FAENA' ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30' : (vj.estado === 'EN_RUTA' ? 'bg-blue-500/20 text-blue-300 border-blue-500/30' : 'bg-slate-800 text-slate-400 border-slate-700')" class="text-[9px] font-mono font-bold uppercase px-2 py-0.5 rounded border">
                  {{ vj.estado === 'ARRIBADO_FAENA' ? '🟢 Arribado' : (vj.estado === 'EN_RUTA' ? '🛰️ En Ruta' : '🟡 Preparado') }}
                </span>
              </div>

              <div class="flex items-center gap-2 text-[11px] text-slate-300 bg-black/40 p-2 rounded-lg border border-white/5">
                <span>👷</span>
                <span class="font-semibold">Conductor:</span>
                <span class="text-emerald-300 font-bold truncate">{{ vj.chofer_nombre || 'Asignado' }}</span>
              </div>

              <div class="flex items-center gap-2 pt-1">
                <button 
                  @click="abrirModalDespachoWhatsApp('VIAJE', vj)" 
                  type="button" 
                  :class="getTelefonoConductor(vj) ? 'bg-emerald-600/30 hover:bg-emerald-600/50 text-emerald-300 border-emerald-500/40' : 'bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border-amber-500/40 animate-pulse'"
                  class="flex-1 py-1.5 border rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-sm"
                  :title="getTelefonoConductor(vj) ? `Despachar WhatsApp a ${getTelefonoConductor(vj)}` : 'Operador sin teléfono registrado - Clic para ingresar número'"
                >
                  <span>📲</span>
                  <span>{{ getTelefonoConductor(vj) ? 'WhatsApp Viaje' : '⚠️ Sin Fono (Ingresar)' }}</span>
                </button>
                <button 
                  v-if="vj.viaje_real"
                  @click="abrirMapaViaje(vj.viaje_real)" 
                  type="button" 
                  class="px-3 py-1.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-slate-950 font-black rounded-lg text-xs transition-all flex items-center justify-center gap-1.5 shadow-md shadow-emerald-500/20 cursor-pointer"
                  title="Ver mapa satelital y telemetría"
                >
                  <span>🗺️</span>
                </button>
                <button 
                  v-else
                  @click="copiarEnlaceViaje(vj.token)" 
                  type="button" 
                  class="px-3 py-1.5 bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                  title="Copiar link al portapapeles"
                >
                  <span>📋</span>
                </button>
                <button @click="abrirWebViaje(vj.token)" type="button" class="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1 cursor-pointer" title="Abrir Web App Móvil en nueva pestaña">
                  <span>👁️</span>
                </button>
              </div>

              <!-- RESUMEN DE BITÁCORA LOG MAESTRO SI YA ARRIBÓ O ESTÁ EN RUTA -->
              <div v-if="vj.viaje_real" class="bg-black/30 border border-white/5 rounded-lg p-2 text-[10px] font-mono text-slate-400 space-y-0.5">
                <div class="flex justify-between">
                  <span>🛰️ Telemetría: <strong class="text-white">{{ vj.viaje_real.pings_ruta?.length || 0 }} pings GPS</strong></span>
                  <span>Odóm: <strong class="text-amber-400">{{ vj.viaje_real.km_inicial || 0 }} ➔ {{ vj.viaje_real.km_final || '---' }} KM</strong></span>
                </div>
                <div class="flex justify-between">
                  <span>⛽ Combustible: <strong class="text-amber-400">{{ vj.viaje_real.total_litros || 0 }} L</strong></span>
                  <span>Horóm: <strong class="text-emerald-300">{{ vj.viaje_real.horometro_inicial || 0 }} ➔ {{ vj.viaje_real.horometro_final || '---' }} HRS</strong></span>
                </div>
              </div>
              <div v-else class="bg-black/20 border border-white/5 rounded-lg p-1.5 text-[10px] font-mono text-slate-500 text-center">
                Esperando inicio de desplazamiento del conductor.
              </div>
            </div>
          </div>

          <!-- PANEL DE SOLICITUDES DE CARGA COPEC (HANDSHAKE EN VIVO) -->
          <div class="bg-black/50 border border-amber-500/30 rounded-xl p-4 space-y-3">
            <div class="flex justify-between items-center border-b border-white/10 pb-2">
              <div class="flex items-center gap-2">
                <span class="text-base">⛽</span>
                <span class="text-xs font-bold text-amber-400 uppercase tracking-wider">Autorización de Tarjeta Copec en Ruta</span>
              </div>
              <span class="text-[10px] text-slate-400 font-mono">Control Instantáneo de Combustible</span>
            </div>

            <div v-if="solicitudesCopecPendientes.length === 0" class="text-center py-2 text-xs text-slate-500 italic">
              No hay solicitudes pendientes de habilitación Copec en este momento.
            </div>

            <div v-else class="space-y-3">
              <div v-for="(sol, idx) in solicitudesCopecPendientes" :key="'copec-sol-'+idx" class="bg-[#0a0f1e] border border-amber-500/40 rounded-xl p-3 space-y-2">
                <div class="flex justify-between items-start text-xs">
                  <div>
                    <span class="text-white font-bold block">🚜 {{ sol.patente }} — Conductor: {{ sol.chofer_nombre }}</span>
                    <span class="text-slate-400 text-[11px]">Odómetro: <strong class="text-amber-400 font-mono">{{ sol.odometro }} KM</strong> • Horómetro: <strong class="text-amber-400 font-mono">{{ sol.horometro }} HRS</strong></span>
                  </div>
                  <span class="text-[9px] bg-amber-500/20 text-amber-300 border border-amber-500/40 px-2 py-0.5 rounded font-bold">SOLICITANDO</span>
                </div>

                <div class="flex items-center gap-2 pt-1">
                  <input type="text" v-model="sol.id_autorizacion_input" placeholder="ID Copec Ej: #COPEC-9482" class="flex-1 bg-[#050810] border border-white/20 rounded-lg px-2.5 py-1.5 text-xs text-white font-mono font-bold outline-none focus:border-amber-400" />
                  <button @click="aprobarSolicitudCopec(sol)" :disabled="!sol.id_autorizacion_input" type="button" class="px-4 py-1.5 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-black font-black rounded-lg text-xs uppercase tracking-wider transition-all cursor-pointer">
                    🟢 Habilitar Tarjeta
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- BITÁCORA / TRAZA DE ENVÍOS DE CORREO ELECTRÓNICO (AUDITORÍA HISTÓRICA INALTERABLE) -->
        <div class="bg-[#050810] border border-white/10 rounded-xl p-5 space-y-3">
          <div class="flex justify-between items-center border-b border-white/5 pb-2">
            <span class="text-xs font-bold text-purple-400 uppercase tracking-wider flex items-center gap-2">
              📜 Traza Inalterable de Notificaciones & Envíos de Correo Electrónico
            </span>
            <span class="text-[10px] text-slate-400 font-mono">Total Registrados: {{ trazaCorreosList.length }}</span>
          </div>

          <div v-if="trazaCorreosList.length === 0" class="text-center py-3 text-xs text-slate-500 italic">
            No se han registrado envíos de correo aún para esta oportunidad.
          </div>

          <div v-else class="space-y-2 max-h-48 overflow-y-auto pr-1">
            <div v-for="(t, idx) in trazaCorreosList" :key="idx" class="bg-[#0a0f1e] p-3 rounded-lg border border-white/5 flex flex-col md:flex-row justify-between items-start md:items-center gap-2 text-xs">
              <div class="space-y-0.5">
                <div class="flex items-center gap-2">
                  <span class="px-2 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider bg-purple-500/20 text-purple-300 border border-purple-500/30">
                    {{ t.tipo }}
                  </span>
                  <span class="font-bold text-white">{{ t.asunto }}</span>
                </div>
                <div class="text-[11px] text-slate-400">
                  Para: <strong class="text-slate-200">{{ t.para }}</strong>
                </div>
              </div>
              <div class="text-right text-[10px] text-slate-400 font-mono bg-[#050810] px-2.5 py-1 rounded border border-white/5">
                ⏱️ {{ t.fecha_hora }}
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- SUB-TAB 6: EJECUCIÓN & REPORTS DIARIOS EN FAENA -->
      <div v-if="operacionesSubTab === 'reports'" class="space-y-6">
        
        <!-- HEADER DE LA ETAPA -->
        <div class="bg-[#050810] border border-amber-500/40 rounded-xl p-5 flex flex-wrap justify-between items-center gap-4">
          <div class="flex items-center gap-4">
            <div class="w-12 h-12 bg-amber-500/10 border border-amber-500/40 rounded-xl flex items-center justify-center text-amber-500 font-bold font-mono text-2xl shrink-0">
              📋
            </div>
            <div>
              <div class="flex items-center gap-3">
                <h3 class="text-lg font-black text-white uppercase tracking-wider font-mono">
                  Control de Ejecución & Reports Diarios de Izaje
                </h3>
                <span class="text-xs bg-amber-500/20 text-amber-300 border border-amber-500/40 px-2.5 py-1 rounded-md font-mono font-bold">
                  FAENA EN TERRENO
                </span>
              </div>
              <p class="text-sm text-slate-300 mt-1">
                Seguimiento multi-día de jornadas reportadas desde la PWA, horas efectivas, horómetros, firma manual del mandante y validación del analista.
              </p>
            </div>
          </div>

          <div class="flex items-center gap-2">
            <button
              @click="abrirModalExtenderServicio"
              class="px-3.5 py-2 bg-indigo-600/30 hover:bg-indigo-600/50 border border-indigo-500/40 text-indigo-300 rounded-xl text-xs font-bold font-mono flex items-center gap-2 transition-colors cursor-pointer"
              title="Extender duración del servicio agregando días adicionales"
            >
              <span>➕</span>
              <span>Extender Días Servicio</span>
            </button>
            <button
              @click="abrirModalDespachoWhatsApp('REPORTE')"
              class="px-3.5 py-2 bg-emerald-600/30 hover:bg-emerald-600/50 border border-emerald-500/40 text-emerald-300 rounded-xl text-xs font-bold font-mono flex items-center gap-2 transition-colors cursor-pointer"
              title="Recordar a los operadores completar y firmar el Report Diario de hoy vía WhatsApp"
            >
              <span>📲</span>
              <span>Recordar Report WhatsApp</span>
            </button>
            <button
              @click="cargarReportsProyecto()"
              class="px-4 py-2 bg-[#0b1021] hover:bg-slate-800 border border-white/20 text-slate-200 rounded-xl text-sm font-bold font-mono flex items-center gap-2 transition-colors cursor-pointer"
            >
              <svg class="w-4 h-4" :class="cargandoReports ? 'animate-spin' : ''" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"></path></svg>
              <span>Refrescar</span>
            </button>
          </div>
        </div>

        <!-- TARJETAS DE RESUMEN ACUMULADO (KPIS) -->
        <div class="grid grid-cols-2 sm:grid-cols-5 gap-3.5">
          <!-- Días Operados -->
          <div class="bg-[#050810] border border-white/15 rounded-xl p-4 space-y-1.5 shadow-md">
            <span class="text-xs text-slate-400 font-bold uppercase tracking-wider block">📅 Días Operados</span>
            <div class="text-3xl font-black text-white font-mono flex items-baseline gap-1.5">
              <span>{{ resumenKpiReports.dias }}</span>
              <span class="text-sm text-slate-400 font-normal">DÍAS</span>
            </div>
            <span class="text-xs text-slate-500 font-mono block">Jornadas emitidas PWA</span>
          </div>

          <!-- Horas Facturables Acumuladas -->
          <div class="bg-[#050810] border border-amber-500/40 rounded-xl p-4 space-y-1.5 bg-amber-950/20 shadow-md">
            <span class="text-xs text-amber-400 font-bold uppercase tracking-wider block">💰 Horas a Facturar</span>
            <div class="text-3xl font-black text-amber-400 font-mono flex items-baseline gap-1.5">
              <span>{{ resumenKpiReports.totalFacturables }}</span>
              <span class="text-sm text-amber-300 font-normal">HRS</span>
            </div>
            <span class="text-xs text-amber-500/80 font-mono block">Σ Facturables Acum.</span>
          </div>

          <!-- Sobretiempo Acumulado -->
          <div class="bg-[#050810] border border-white/15 rounded-xl p-4 space-y-1.5 shadow-md" :class="Number(resumenKpiReports.totalSobretiempo) > 0 ? 'border-yellow-500/50 bg-yellow-950/20' : ''">
            <span class="text-xs text-slate-400 font-bold uppercase tracking-wider block">⚡ Sobretiempo Total</span>
            <div class="text-3xl font-black font-mono flex items-baseline gap-1.5" :class="Number(resumenKpiReports.totalSobretiempo) > 0 ? 'text-yellow-400' : 'text-slate-500'">
              <span>+{{ resumenKpiReports.totalSobretiempo }}</span>
              <span class="text-sm font-normal">HRS</span>
            </div>
            <span class="text-xs text-slate-500 font-mono block">Horas excedentes</span>
          </div>

          <!-- Horómetros -->
          <div class="bg-[#050810] border border-white/15 rounded-xl p-4 space-y-1.5 shadow-md">
            <span class="text-xs text-slate-400 font-bold uppercase tracking-wider block">⚙️ Horómetro Motor</span>
            <div class="text-base font-mono font-bold text-white truncate pt-1">
              {{ resumenKpiReports.horometroRange }}
            </div>
            <span class="text-xs text-slate-500 font-mono block pt-0.5">Inicial ➔ Final Faena</span>
          </div>

          <!-- Conformidad Documental -->
          <div class="bg-[#050810] border border-white/15 rounded-xl p-4 space-y-1.5 shadow-md">
            <span class="text-xs text-slate-400 font-bold uppercase tracking-wider block">🛡️ Conformidad Analista</span>
            <div class="text-base font-mono font-bold flex items-center gap-2 pt-1">
              <span class="text-emerald-400">✅ {{ resumenKpiReports.validados }}</span>
              <span class="text-slate-500">•</span>
              <span class="text-amber-400">⏳ {{ resumenKpiReports.pendientes }}</span>
            </div>
            <span class="text-xs text-slate-500 font-mono block pt-0.5">Validados / Pendientes</span>
          </div>
        </div>

        <!-- 🚛 ESTADO OPERACIONAL DE TRASLADO / DESPLAZAMIENTO A FAENA (SERVICIO DE TRANSPORTE) -->
        <div v-if="equiposParaStatusTraslado.length > 0" class="space-y-3">
          <div 
            v-for="eq in equiposParaStatusTraslado" 
            :key="'traslado-st-' + eq.id_equipo"
            class="rounded-xl p-3.5 border transition-all"
            :class="tieneViajeCompletado(eq.id_equipo) 
              ? 'bg-emerald-950/30 border-emerald-500/40 shadow-sm' 
              : 'bg-[#0a0f1e] border-white/10'"
          >
            <div class="flex flex-wrap items-center justify-between gap-3">
              <div class="flex items-center gap-3">
                <span class="text-2xl">{{ tieneViajeCompletado(eq.id_equipo) ? '✅' : '🚚' }}</span>
                <div>
                  <div class="flex items-center gap-2">
                    <span class="text-xs font-mono font-bold text-slate-300 uppercase">
                      🚜 {{ eq.patente }} ({{ eq.modelo }})
                    </span>
                    <span 
                      v-if="tieneViajeCompletado(eq.id_equipo)"
                      class="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 tracking-wider"
                    >
                      ✓ Traslado Realizado (Servicio Ejecutado)
                    </span>
                    <span 
                      v-else-if="getEstadoTrasladoEquipo(eq.id_equipo).estado === 'EN_RUTA'"
                      class="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-blue-500/20 text-blue-300 border border-blue-500/40 animate-pulse tracking-wider"
                    >
                      🚚 En Desplazamiento a Faena
                    </span>
                    <span 
                      v-else
                      class="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-white/5 text-slate-400 border border-white/10"
                    >
                      ⏳ Traslado Pendiente de Salida
                    </span>
                  </div>
                  <div class="text-[11px] text-slate-400 font-mono mt-0.5 flex flex-wrap items-center gap-x-4 gap-y-1">
                    <span v-if="getEstadoTrasladoEquipo(eq.id_equipo).chofer_nombre">
                      👤 Chofer: <strong class="text-slate-200">{{ getEstadoTrasladoEquipo(eq.id_equipo).chofer_nombre }}</strong>
                    </span>
                    <span v-if="getEstadoTrasladoEquipo(eq.id_equipo).odometro_inicial">
                      🛣️ Odómetro Inicial: <strong class="text-slate-200">{{ getEstadoTrasladoEquipo(eq.id_equipo).odometro_inicial }} km</strong>
                    </span>
                    <span v-if="getEstadoTrasladoEquipo(eq.id_equipo).odometro_llegada">
                      🏁 Odómetro Arribo: <strong class="text-emerald-300">{{ getEstadoTrasladoEquipo(eq.id_equipo).odometro_llegada }} km</strong>
                    </span>
                    <span v-if="getEstadoTrasladoEquipo(eq.id_equipo).km_total">
                      📏 Distancia Recorrida: <strong class="text-amber-300">{{ getEstadoTrasladoEquipo(eq.id_equipo).km_total }} km</strong>
                    </span>
                    <span v-if="getEstadoTrasladoEquipo(eq.id_equipo).fecha_llegada">
                      ⏱️ Llegada a Faena: <strong class="text-slate-200">{{ formatHoraCorta(getEstadoTrasladoEquipo(eq.id_equipo).fecha_llegada) }}</strong>
                    </span>
                  </div>
                </div>
              </div>

              <!-- Acciones rápidas del viaje -->
              <div class="flex items-center gap-2">
                <button
                  type="button"
                  @click="abrirMapaViaje(eq.id_equipo)"
                  class="px-2.5 py-1 bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 rounded-lg text-xs font-mono flex items-center gap-1.5 transition-colors cursor-pointer"
                  title="Ver telemetría y mapa de desplazamiento"
                >
                  <span>🗺️</span>
                  <span>Ver Mapa / GPS</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        <!-- 💰 DEVENGADO OPERACIONAL DE TRASLADOS Y FLETES (50% IDA / 50% RETORNO) -->
        <div v-if="lineasTraslado.length > 0" class="bg-[#050810] border border-white/15 rounded-xl overflow-hidden shadow-lg space-y-0">
          <div class="px-5 py-3 border-b border-white/10 flex flex-wrap justify-between items-center gap-2 bg-[#080d1a]">
            <div class="flex items-center gap-2">
              <span class="text-base">🚚</span>
              <h4 class="text-xs sm:text-sm font-bold text-slate-200 uppercase tracking-wider font-mono">
                Control de Devengado: Traslados y Fletes (Regla 50% Ida / 50% Retorno)
              </h4>
            </div>
            <div class="flex items-center gap-2">
              <span class="text-xs font-mono text-slate-400">Total Devengado:</span>
              <span class="text-xs sm:text-sm font-black font-mono text-emerald-400">
                {{ formatCurrency(resumenDevengadoTraslados.totalDevengado) }}
              </span>
              <span class="text-xs font-mono text-slate-500">/ {{ formatCurrency(resumenDevengadoTraslados.totalPactado) }}</span>
              <span class="text-[10px] font-bold font-mono px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                {{ resumenDevengadoTraslados.porcentajeGlobal }}%
              </span>
            </div>
          </div>

          <div class="divide-y divide-white/5">
            <div 
              v-for="(trLine, trIdx) in lineasTraslado" 
              :key="'tr-dev-' + trIdx"
              class="p-4 flex flex-wrap items-center justify-between gap-4 hover:bg-white/[0.02] transition-colors"
            >
              <div class="space-y-1 min-w-[240px] flex-1">
                <div class="flex items-center gap-2">
                  <span class="text-xs font-bold text-white font-mono">
                    {{ trLine.descripcion || trLine.subcategoria || 'Traslado de Maquinaria' }}
                  </span>
                  <span 
                    class="text-[9px] font-black uppercase px-2 py-0.5 rounded tracking-wider"
                    :class="(trLine.unidad || '').toUpperCase().includes('VUELTA') 
                      ? 'bg-blue-500/20 text-blue-300 border border-blue-500/30' 
                      : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'"
                  >
                    {{ trLine.unidad || 'TRASLADO IDA/VUELTA' }}
                  </span>
                </div>
                <div class="text-[11px] text-slate-400 font-mono flex items-center gap-3">
                  <span>Monto Total Pactado: <strong class="text-slate-200">{{ formatCurrency(calcularSubtotalLinea(trLine)) }}</strong></span>
                  <span>•</span>
                  <span>Cantidad: <strong class="text-slate-200">{{ trLine.cantidad || 1 }}</strong></span>
                </div>
              </div>

              <!-- Estado de devengado del ítem -->
              <div class="flex flex-wrap items-center gap-4">
                <div class="text-right font-mono">
                  <div class="text-xs font-bold text-emerald-400">
                    Devengado: {{ formatCurrency(calcularDevengadoTraslado(trLine).devengado) }}
                  </div>
                  <div class="text-[10px] text-slate-400" v-if="calcularDevengadoTraslado(trLine).pendiente > 0">
                    Pendiente Retorno: {{ formatCurrency(calcularDevengadoTraslado(trLine).pendiente) }}
                  </div>
                </div>

                <div class="min-w-[180px]">
                  <span 
                    class="text-[10px] font-mono font-bold uppercase px-2.5 py-1 rounded inline-block text-center w-full"
                    :class="calcularDevengadoTraslado(trLine).badgeClass"
                  >
                    {{ calcularDevengadoTraslado(trLine).label }}
                  </span>
                  <div class="w-full bg-white/10 rounded-full h-1.5 mt-1.5 overflow-hidden">
                    <div 
                      class="h-full rounded-full transition-all duration-500"
                      :class="calcularDevengadoTraslado(trLine).porcentaje === 100 ? 'bg-emerald-400' : 'bg-blue-400'"
                      :style="{ width: calcularDevengadoTraslado(trLine).porcentaje + '%' }"
                    ></div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- TABLA MULTI-DÍA DE REPORTS -->
        <div class="bg-[#050810] border border-white/15 rounded-xl overflow-hidden shadow-lg">
          <div class="px-5 py-3.5 border-b border-white/10 flex justify-between items-center bg-[#080d1a]">
            <h4 class="text-sm font-bold text-slate-200 uppercase tracking-wider font-mono flex items-center gap-2">
              <span>📋 Cronograma de Reports Diarios de Terreno</span>
            </h4>
            <div class="flex items-center gap-3">
              <button
                type="button"
                @click="abrirModalRegularizarManual"
                class="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black rounded-lg text-xs font-mono transition-all flex items-center gap-1.5 shadow-md shadow-amber-500/20 cursor-pointer"
                title="Crear o regularizar manualmente un reporte diario de faena con soporte físico"
              >
                <span>➕</span>
                <span>Regularizar Reporte Físico</span>
              </button>
              <span class="text-xs text-amber-300 font-mono font-bold bg-amber-500/15 border border-amber-500/30 px-2.5 py-1 rounded-md">{{ reportsFiltrados.length }} de {{ reportsProyecto.length }} report(s)</span>
            </div>
          </div>

          <!-- FILTRO POR EQUIPO (Spec 35) -->
          <div v-if="listaEquiposUnicosReports.length > 1" class="px-5 py-2.5 bg-[#0a0f1e] border-b border-white/10 flex items-center gap-2 overflow-x-auto">
            <span class="text-xs text-slate-400 font-bold uppercase font-mono mr-2 flex items-center gap-1">
              <span>🚜</span>
              <span>Equipo:</span>
            </span>
            <button
              @click="filtroEquipoReports = 'TODOS'"
              :class="filtroEquipoReports === 'TODOS' ? 'bg-amber-500 text-slate-950 font-black' : 'bg-white/5 text-slate-300 hover:bg-white/10 border border-white/10'"
              class="px-3 py-1 rounded-lg text-xs font-mono transition-all cursor-pointer"
            >
              TODOS ({{ reportsProyecto.length }})
            </button>
            <button
              v-for="eq in listaEquiposUnicosReports"
              :key="eq.id_equipo"
              @click="filtroEquipoReports = eq.id_equipo"
              :class="filtroEquipoReports === eq.id_equipo ? 'bg-amber-500 text-slate-950 font-black' : 'bg-white/5 text-slate-300 hover:bg-white/10 border border-white/10'"
              class="px-3 py-1 rounded-lg text-xs font-mono transition-all cursor-pointer flex items-center gap-1.5"
            >
              <span>🚜 {{ eq.patente }}</span>
              <span class="opacity-75">({{ eq.modelo }})</span>
              <span 
                v-if="tieneViajeCompletado(eq.id_equipo)"
                class="ml-1 text-[9px] px-1.5 py-0.5 rounded font-black uppercase tracking-wider"
                :class="filtroEquipoReports === eq.id_equipo ? 'bg-slate-950 text-emerald-400' : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'"
                title="Traslado a faena completado por el chofer"
              >
                ✓ Traslado OK
              </span>
            </button>
          </div>

          <!-- Loading -->
          <div v-if="cargandoReports" class="p-10 text-center text-slate-400 text-sm">
            <div class="animate-spin inline-block w-8 h-8 border-3 border-amber-500 border-t-transparent rounded-full mb-3"></div>
            <div>Cargando reports de la faena...</div>
          </div>

          <!-- Empty State -->
          <div v-else-if="reportsFiltrados.length === 0" class="p-12 text-center space-y-4">
            <span class="text-4xl block">📋</span>
            <div class="text-base font-bold text-white">No hay reports registrados para este criterio</div>
            <p class="text-sm text-slate-400 max-w-lg mx-auto">
              El operador de la grúa puede generar el Report Diario desde la PWA en terreno o puede regularizarse manualmente desde Torre de Control con la hoja de faena firmada.
            </p>
            <div class="pt-2">
              <button
                type="button"
                @click="abrirModalRegularizarManual"
                class="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-lg text-xs font-mono transition-all inline-flex items-center gap-2 cursor-pointer shadow-md shadow-amber-500/20"
              >
                <span>➕</span>
                <span>Regularizar Reporte Manual Ahora</span>
              </button>
            </div>
          </div>

          <!-- Table -->
          <div v-else class="overflow-x-auto">
            <table class="w-full text-left text-sm border-collapse font-sans">
              <thead>
                <tr class="bg-[#0b1021] text-slate-300 border-b border-white/10 text-xs font-bold uppercase tracking-wider">
                  <th class="py-3 px-3.5 font-mono">Día / ID</th>
                  <th class="py-3 px-3.5">Fecha</th>
                  <th class="py-3 px-3.5">Equipo / Grúa</th>
                  <th class="py-3 px-3.5 font-mono">Horario</th>
                  <th class="py-3 px-3 text-center font-mono">Colac.</th>
                  <th class="py-3 px-3.5 text-right font-mono">Efectivas</th>
                  <th class="py-3 px-3.5 text-center font-mono text-amber-300">Standby (Cli/GSP)</th>
                  <th class="py-3 px-3.5 text-right text-amber-400 font-mono">Facturables</th>
                  <th class="py-3 px-3.5 text-right font-mono">Sobretiempo</th>
                  <th class="py-3 px-3.5 font-mono">Horómetro</th>
                  <th class="py-3 px-3.5">Firmante Mandante</th>
                  <th class="py-3 px-3.5 text-center">Estado</th>
                  <th class="py-3 px-3.5 text-center">Acciones</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-white/10 text-slate-200">
                <tr 
                  v-for="rep in reportsFiltrados" 
                  :key="rep.id_reporte_avance"
                  class="hover:bg-white/[0.03] transition-colors"
                >
                  <!-- Día -->
                  <td class="py-3.5 px-3.5 font-bold font-mono text-amber-400 text-sm whitespace-nowrap">
                    <div class="flex items-center gap-1.5">
                      <span>Día {{ rep.dia_correlativo || 1 }}</span>
                      <span class="text-[10px] text-slate-400 font-normal bg-white/10 px-1.5 py-0.5 rounded border border-white/15" :title="'ID Reporte en BD: #' + rep.id_reporte_avance">
                        #{{ rep.id_reporte_avance }}
                      </span>
                    </div>
                  </td>

                  <!-- Fecha -->
                  <td class="py-3.5 px-3.5 text-white font-medium text-sm whitespace-nowrap">
                    {{ formatearFechaCorta(rep.fecha_reporte) }}
                  </td>

                  <!-- Equipo / Grúa (Spec 35) -->
                  <td class="py-3.5 px-3.5">
                    <div class="text-amber-300 font-bold font-mono text-sm">{{ rep.equipo_patente || (rep.id_equipo ? 'S/P' : 'PERSONAL') }}</div>
                    <div class="text-xs text-slate-400 truncate max-w-[140px]">{{ rep.equipo_modelo || (rep.id_equipo ? 'Grúa' : (rep.rigger_nombre || rep.operador_nombre || 'Servicio Rigger')) }}</div>
                  </td>

                  <!-- Horario -->
                  <td class="py-3.5 px-3.5 text-slate-200 font-mono text-sm whitespace-nowrap">
                    {{ formatHoraCorta(rep.fecha_inicio_servicio) }} - {{ formatHoraCorta(rep.fecha_termino_servicio) }}
                  </td>

                  <!-- Colación -->
                  <td class="py-3.5 px-3 text-center text-slate-300 font-mono text-sm">
                    {{ Number(rep.horas_colacion) === 0 ? '0h' : `${rep.horas_colacion || 1.0}h` }}
                  </td>

                  <!-- Horas Efectivas -->
                  <td class="py-3.5 px-3.5 text-right text-white font-black font-mono text-sm">
                    {{ rep.horas_operadas }}h
                  </td>

                  <!-- Standby Cliente / GSP (Spec 84) -->
                  <td class="py-3.5 px-3.5 font-mono text-xs whitespace-nowrap text-center">
                    <div v-if="Number(rep.horas_standby_cliente) > 0 || Number(rep.horas_standby_gsp) > 0" class="inline-flex flex-col gap-0.5 text-left" :title="rep.motivo_standby">
                      <span v-if="Number(rep.horas_standby_cliente) > 0" class="text-amber-300 font-bold bg-amber-500/10 px-1.5 py-0.5 rounded border border-amber-500/20">
                        ⏳ Cli: {{ Number(rep.horas_standby_cliente).toFixed(1) }}h
                      </span>
                      <span v-if="Number(rep.horas_standby_gsp) > 0" class="text-rose-400 font-bold bg-rose-500/10 px-1.5 py-0.5 rounded border border-rose-500/20">
                        🛠️ GSP: {{ Number(rep.horas_standby_gsp).toFixed(1) }}h
                      </span>
                    </div>
                    <span v-else class="text-slate-600">—</span>
                  </td>

                  <!-- Horas Facturables -->
                  <td class="py-3.5 px-3.5 text-right text-amber-400 font-black font-mono text-base">
                    {{ rep.horas_facturables }}h
                  </td>

                  <!-- Sobretiempo -->
                  <td class="py-3.5 px-3.5 text-right font-mono text-sm">
                    <span :class="Number(rep.horas_sobretiempo) > 0 ? 'text-yellow-400 font-black' : 'text-slate-500'">
                      {{ Number(rep.horas_sobretiempo) > 0 ? `+${rep.horas_sobretiempo}h` : '0h' }}
                    </span>
                  </td>

                  <!-- Horómetro -->
                  <td class="py-3.5 px-3.5 text-slate-300 font-mono text-sm whitespace-nowrap">
                    <div class="flex items-center gap-1.5">
                      <span>{{ rep.horometro_inicio || 0 }} ➔ {{ rep.horometro_termino || '---' }}</span>
                      <span v-if="rep.foto_horometro" class="text-amber-400" title="Foto de horómetro adjunta">📸</span>
                    </div>
                  </td>

                  <!-- Firmante Mandante -->
                  <td class="py-3.5 px-3.5">
                    <div class="text-white font-bold text-sm truncate max-w-[160px]">{{ rep.cliente_nombre || 'Mandante' }}</div>
                    <div class="text-xs text-slate-400 truncate">{{ rep.cliente_cargo || 'Supervisor' }}</div>
                  </td>

                  <!-- Estado -->
                  <td class="py-3.5 px-3.5 text-center whitespace-nowrap">
                    <span 
                      v-if="rep.id_doc_pdf || rep.ajustes_analista?.evidencia_fisica_adjunta" 
                      class="px-2.5 py-1 rounded-md text-xs font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 inline-flex items-center gap-1"
                      title="Reporte regularizado con respaldo documental físico escaneado"
                    >
                      📄 Doc Físico OK
                    </span>
                    <span 
                      v-else-if="rep.estado_reporte === 'VALIDADO_ANALISTA'" 
                      class="px-2.5 py-1 rounded-md text-xs font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 inline-flex items-center gap-1"
                    >
                      ✅ Validado FES
                    </span>
                    <span 
                      v-else-if="rep.estado_reporte === 'REGULARIZADO_MANUAL' || rep.ajustes_analista?.requiere_evidencia_fisica" 
                      class="px-2.5 py-1 rounded-md text-xs font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40 animate-pulse inline-flex items-center gap-1"
                      title="Ingresado manualmente. Pendiente de adjuntar la evidencia física escaneada"
                    >
                      ⚠️ Regularizado Manual
                    </span>
                    <span 
                      v-else 
                      class="px-2.5 py-1 rounded-md text-xs font-bold bg-blue-500/20 text-blue-300 border border-blue-500/40 inline-flex items-center gap-1"
                    >
                      ⏳ Pendiente Terreno
                    </span>
                  </td>

                  <!-- Acciones -->
                  <td class="py-3.5 px-3.5 text-center whitespace-nowrap">
                    <div class="flex items-center justify-center gap-1.5 flex-wrap">
                      <!-- Botón Principal: Ver PDF Oficial (SPEC-098) -->
                      <a
                        :href="getUrlReportPdf(rep)"
                        target="_blank"
                        class="px-2.5 py-1.5 bg-blue-500/15 hover:bg-blue-500/25 border border-blue-500/40 text-blue-300 rounded-lg text-xs font-bold font-mono transition-all flex items-center gap-1 shadow-sm"
                        title="Abrir PDF Oficial del Reporte Diario"
                      >
                        <span>📄</span>
                        <span>PDF</span>
                      </a>

                      <!-- Botón Secundario: Auditar Formulario Web y Firma -->
                      <button
                        type="button"
                        @click="abrirVisorReport(rep)"
                        class="px-2.5 py-1.5 bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 rounded-lg text-xs font-bold font-mono uppercase tracking-wider transition-all flex items-center gap-1 cursor-pointer shadow-sm"
                        title="Auditar Formulario Web y Firma"
                      >
                        <span>👁️</span>
                        <span>Auditar</span>
                      </button>

                      <!-- Botón Adjuntar Respaldo Físico si falta o está regularizado -->
                      <button
                        v-if="!rep.id_doc_pdf || rep.estado_reporte === 'REGULARIZADO_MANUAL' || rep.ajustes_analista?.requiere_evidencia_fisica"
                        type="button"
                        @click="abrirModalAdjuntarEvidencia(rep)"
                        class="px-2.5 py-1.5 bg-amber-500/20 hover:bg-amber-500/35 border border-amber-500/50 text-amber-300 rounded-lg text-xs font-bold font-mono transition-all flex items-center gap-1 cursor-pointer shadow-sm"
                        title="Adjuntar PDF o foto de la boleta/hoja de reporte físico firmado"
                      >
                        <span>📎</span>
                        <span>Adjuntar Doc</span>
                      </button>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <!-- TARJETA ACTA DE ENTREGA Y RECEPCIÓN 360° (PLATAFORMAS / ARRIENDO BSM) -->
        <div v-if="esProyectoPlataforma" class="bg-[#050810] border border-teal-500/40 rounded-xl overflow-hidden shadow-lg mt-6">
          <div class="px-5 py-3.5 border-b border-teal-500/20 flex flex-wrap justify-between items-center bg-[#06151f] gap-3">
            <div class="flex items-center gap-3">
              <span class="text-2xl">📋</span>
              <div>
                <h4 class="text-sm font-black text-teal-300 uppercase tracking-wider font-mono flex items-center gap-2">
                  <span>Acta de Entrega y Recepción de Maquinaria 360°</span>
                  <span v-if="actaPlataformaProyecto?.folio_acta" class="text-xs bg-teal-500/20 text-teal-200 border border-teal-500/40 px-2 py-0.5 rounded font-mono font-bold">
                    {{ actaPlataformaProyecto.folio_acta }}
                  </span>
                </h4>
                <p class="text-xs text-slate-400 mt-0.5">
                  Documento contractual de entrega en faena, 19 ítems de inspección, registro fotográfico 360° y recepción conforme.
                </p>
              </div>
            </div>

            <!-- Badges de Estado -->
            <div class="flex items-center gap-2">
              <span v-if="actaPlataformaProyecto?.estado_acta === 'CERRADA_FINAL'" class="text-xs bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 px-3 py-1 rounded-md font-mono font-bold flex items-center gap-1.5">
                <span>✅</span> CERRADA (ENTREGA Y RETIRO)
              </span>
              <span v-else-if="actaPlataformaProyecto?.estado_acta === 'EMITIDA_ENTREGA'" class="text-xs bg-teal-500/20 text-teal-300 border border-teal-500/40 px-3 py-1 rounded-md font-mono font-bold flex items-center gap-1.5">
                <span>🟢</span> PLATAFORMA EN ARRIENDO ACTIVO
              </span>
              <span v-else class="text-xs bg-amber-500/20 text-amber-300 border border-amber-500/40 px-3 py-1 rounded-md font-mono font-bold flex items-center gap-1.5">
                <span>🟡</span> EMISIÓN PENDIENTE EN TERRENO (PWA)
              </span>
            </div>
          </div>

          <!-- Contenido de la Tarjeta del Acta -->
          <div class="p-5 space-y-4">
            <div v-if="actaPlataformaProyecto" class="grid grid-cols-1 md:grid-cols-4 gap-4">
              <!-- Datos de Entrega -->
              <div class="bg-black/40 border border-white/10 rounded-xl p-3.5 space-y-1.5">
                <span class="text-[10px] text-teal-400 font-bold uppercase tracking-wider block font-mono">1. Entrega en Faena</span>
                <div class="text-xs text-slate-300">
                  <div>Horómetro IN: <strong class="text-white font-mono">{{ actaPlataformaProyecto.horometro_in || 'S/I' }} hrs</strong></div>
                  <div>Combustible: <strong class="text-white font-mono">{{ actaPlataformaProyecto.combustible_in || '4/4' }}</strong></div>
                  <div class="text-[11px] text-slate-400 truncate mt-1">Receptor: {{ actaPlataformaProyecto.receptor_entrega_nombre }} ({{ actaPlataformaProyecto.receptor_entrega_rut }})</div>
                </div>
                <div class="pt-2">
                  <a
                    v-if="actaPlataformaProyecto.id_file_pdf_entrega"
                    :href="getFullStaticUrl(`/archivo/ver/${actaPlataformaProyecto.id_file_pdf_entrega}`)"
                    target="_blank"
                    class="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-teal-600/30 hover:bg-teal-600/50 border border-teal-500/40 text-teal-200 rounded-lg text-xs font-bold font-mono transition-colors"
                  >
                    <span>📄</span>
                    <span>Ver Acta Entrega (PDF)</span>
                  </a>
                </div>
              </div>

              <!-- Datos de Retiro -->
              <div class="bg-black/40 border border-white/10 rounded-xl p-3.5 space-y-1.5">
                <span class="text-[10px] text-purple-400 font-bold uppercase tracking-wider block font-mono">2. Retiro & Recuperación</span>
                <div class="text-xs text-slate-300">
                  <div>Horómetro OUT: <strong class="text-white font-mono">{{ actaPlataformaProyecto.horometro_out || '---' }} hrs</strong></div>
                  <div>Combustible: <strong class="text-white font-mono">{{ actaPlataformaProyecto.combustible_out || '---' }}</strong></div>
                  <div class="text-[11px] text-slate-400 truncate mt-1" v-if="actaPlataformaProyecto.receptor_retiro_nombre">
                    Devuelve: {{ actaPlataformaProyecto.receptor_retiro_nombre }} ({{ actaPlataformaProyecto.receptor_retiro_rut }})
                  </div>
                  <div class="text-[11px] text-slate-500 italic mt-1" v-else>
                    Pendiente de retiro en faena
                  </div>
                </div>
                <div class="pt-2">
                  <a
                    v-if="actaPlataformaProyecto.id_file_pdf_final"
                    :href="getFullStaticUrl(`/archivo/ver/${actaPlataformaProyecto.id_file_pdf_final}`)"
                    target="_blank"
                    class="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-purple-600/30 hover:bg-purple-600/50 border border-purple-500/40 text-purple-200 rounded-lg text-xs font-bold font-mono transition-colors"
                  >
                    <span>📄</span>
                    <span>Ver Acta Cierre (PDF)</span>
                  </a>
                </div>
              </div>

              <!-- Evidencias Fotográficas 360° -->
              <div class="bg-black/40 border border-white/10 rounded-xl p-3.5 space-y-1.5 md:col-span-2">
                <span class="text-[10px] text-amber-400 font-bold uppercase tracking-wider block font-mono">3. Registro Fotográfico 360°</span>
                <div class="flex items-center gap-2 overflow-x-auto py-1">
                  <template v-if="Array.isArray(actaPlataformaProyecto.fotos_entrega) && actaPlataformaProyecto.fotos_entrega.length > 0">
                    <a
                      v-for="(f, fIdx) in actaPlataformaProyecto.fotos_entrega"
                      :key="'foto-ent-' + fIdx"
                      :href="getFullStaticUrl(f.url_path || `/archivo/ver/${f.id_doc}`)"
                      target="_blank"
                      class="shrink-0 group relative rounded-lg overflow-hidden border border-white/20 hover:border-teal-400 transition-all"
                      :title="f.label || `Foto ${fIdx + 1}`"
                    >
                      <img :src="getFullStaticUrl(f.url_path || `/archivo/ver/${f.id_doc}`)" class="w-16 h-12 object-cover group-hover:scale-105 transition-transform" />
                      <span class="absolute bottom-0 inset-x-0 bg-black/70 text-[8px] text-center text-slate-300 font-mono truncate px-1">{{ f.label || `F${fIdx + 1}` }}</span>
                    </a>
                  </template>
                  <div v-else class="text-xs text-slate-500 italic py-2">
                    Sin fotografías adjuntas registradas.
                  </div>
                </div>
              </div>
            </div>

            <!-- Si no hay acta emitida aún -->
            <div v-else class="text-center py-4 space-y-2">
              <p class="text-xs text-slate-400">
                Esta Orden de Trabajo corresponde al arriendo de una plataforma. El Acta de Entrega 360° debe ser emitida por el chofer desde la PWA una vez que el camión arribe a faena.
              </p>
            </div>
          </div>
        </div>

      </div>

      <!-- SUB-TAB 7: VALORIZACIÓN, ITS & FACTURACIÓN (Spec 46) -->
      <div v-if="operacionesSubTab === 'liquidacion'" class="space-y-6">
        
        <!-- STEPPER DE PROGRESO DE CIERRE ECONÓMICO (4 PASOS NAVEGABLES) -->
        <div class="bg-[#0b1021] border border-white/10 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3 text-xs shadow-md">
          <div class="flex flex-wrap items-center gap-2">
            <button 
              type="button" 
              @click="pasoCierreActivo = 'its'"
              class="px-3 py-1.5 rounded-lg font-mono font-bold border transition-all cursor-pointer flex items-center gap-1.5"
              :class="pasoCierreActivo === 'its' 
                ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-md font-black ring-2 ring-amber-500/30' 
                : (edpData?.its?.estado_its === 'CONCLUIDO' || edpData?.its?.id_its 
                    ? 'bg-amber-500/20 text-amber-300 border-amber-500/40 hover:bg-amber-500/30' 
                    : 'bg-slate-800 text-slate-300 border-white/10 hover:bg-slate-700')"
            >
              <span>① ITS (Costos & Margen)</span>
              <span v-if="edpData?.its?.estado_its === 'CONCLUIDO'" class="text-emerald-400">✓</span>
            </button>

            <span class="text-slate-600">➔</span>

            <button 
              type="button" 
              @click="pasoCierreActivo = 'edp'"
              class="px-3 py-1.5 rounded-lg font-mono font-bold border transition-all cursor-pointer flex items-center gap-1.5"
              :class="pasoCierreActivo === 'edp' 
                ? 'bg-emerald-500 text-slate-950 border-emerald-400 shadow-md font-black ring-2 ring-emerald-500/30' 
                : (edpData?.resumen_financiero?.total_neto > 0 
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40 hover:bg-emerald-500/30' 
                    : 'bg-slate-800 text-slate-400 border-white/5 hover:bg-slate-700')"
            >
              <span>② EDP Mandante</span>
              <span v-if="edpData?.liquidacion_guardada" class="text-emerald-400">✓</span>
            </button>

            <span class="text-slate-600">➔</span>

            <button 
              type="button" 
              @click="pasoCierreActivo = 'oc'"
              class="px-3 py-1.5 rounded-lg font-mono font-bold border transition-all cursor-pointer flex items-center gap-1.5"
              :class="pasoCierreActivo === 'oc' 
                ? 'bg-blue-500 text-white border-blue-400 shadow-md font-black ring-2 ring-blue-500/30' 
                : (ordenesCompra.length > 0 
                    ? 'bg-blue-500/20 text-blue-300 border-blue-500/40 hover:bg-blue-500/30' 
                    : 'bg-slate-800 text-slate-400 border-white/5 hover:bg-slate-700')"
            >
              <span>③ Respaldo OC</span>
              <span v-if="ordenesCompra.length > 0" class="text-blue-300">({{ ordenesCompra.length }})</span>
            </button>

            <span class="text-slate-600">➔</span>

            <button 
              type="button" 
              @click="pasoCierreActivo = 'factura'"
              class="px-3 py-1.5 rounded-lg font-mono font-bold border transition-all cursor-pointer flex items-center gap-1.5"
              :class="pasoCierreActivo === 'factura' 
                ? 'bg-purple-600 text-white border-purple-400 shadow-md font-black ring-2 ring-purple-500/30' 
                : (estadoDbActual === 7 
                    ? 'bg-purple-500/20 text-purple-300 border-purple-500/40 hover:bg-purple-500/30' 
                    : 'bg-slate-800 text-slate-400 border-white/5 hover:bg-slate-700')"
            >
              <span>④ Factura DTE</span>
              <span v-if="estadoDbActual === 7" class="text-emerald-400">✓</span>
            </button>
          </div>
          <div class="text-[11px] font-mono text-slate-400">
            Pipeline Oficial de Cierre Económico B2B
          </div>
        </div>

        <!-- PASO 1: INFORME DE TÉRMINO DE SERVICIO (ITS INTEGRADO INLINE — SOLO LECTURA EN KANBAN) -->
        <div v-if="pasoCierreActivo === 'its'">
          <ModalITS
            :visible="true"
            :embedded="true"
            :id-proyecto="activeProjectId"
            :readonly="itsEstadoActual === 'CONCLUIDO'"
            @avanzar-edp="pasoCierreActivo = 'edp'"
            @actualizado="cargarResumenEDP"
          />
        </div>

        <!-- PASO 2: CONCILIACIÓN & ESTADO DE PAGO (EDP MANDANTE — DESACOPLADO DE ITS) -->
        <div v-else-if="pasoCierreActivo === 'edp'" class="space-y-6">

          <!-- BANNER FLUJO COMERCIAL DE EDP INDEPENDIENTE DE ITS -->
          <div class="bg-emerald-500/10 border border-emerald-500/30 rounded-xl p-4 flex flex-col md:flex-row items-center justify-between gap-3 text-xs shadow-lg">
            <div class="flex items-center gap-3">
              <div class="w-10 h-10 rounded-lg bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-xl flex-shrink-0">
                ⚡
              </div>
              <div>
                <span class="font-bold text-emerald-300 block text-sm">Estado de Pago (Prefactura Cliente) Desacoplado del ITS Interno</span>
                <span class="text-slate-300 block">
                  Circuito Oficial: <strong>1° Control de Gestión (Yara)</strong> genera y firma EDP ➔ <strong>2° Contabilidad</strong> valida y firma ➔ <strong>3° Comercial</strong> firma y envía al cliente.
                </span>
              </div>
            </div>
            <span
              :class="edpData?.habilitado_facturar ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' : 'bg-amber-500/20 text-amber-300 border-amber-500/40'"
              class="px-3 py-1.5 rounded-lg border font-mono font-bold text-xs flex-shrink-0"
            >
              {{ edpData?.habilitado_facturar ? '🟢 Habilitado Facturación Inmediata' : (edpData?.requiere_oc_hes && !edpData?.tiene_oc ? '🟠 Requiere Subir OC Cliente' : '⏳ En Circuito de Firmas EDP') }}
            </span>
          </div>

          <!-- CABECERA DE LIQUIDACIÓN Y ESTADO DE CIERRE (PASO 2) -->
          <div class="bg-[#050810] border border-white/10 rounded-xl p-5 flex flex-wrap justify-between items-center gap-4">
          <div class="flex items-center gap-4">
            <div class="w-12 h-12 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-3xl">
              💰
            </div>
            <div>
              <div class="flex items-center gap-3">
                <h3 class="text-base sm:text-lg font-black text-white uppercase tracking-wider font-mono">
                  Paso 2: Conciliación & Estado de Pago (EDP Mandante)
                </h3>
                <span 
                  :class="estadoDbActual === 7 || edpData?.liquidacion_guardada 
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' 
                    : 'bg-amber-500/20 text-amber-300 border-amber-500/40'" 
                  class="text-xs font-mono font-bold uppercase px-3 py-1 rounded-md border"
                >
                  {{ estadoDbActual === 7 || edpData?.liquidacion_guardada ? '✅ Facturado y Concluido' : '⚡ Disponible para Emitir / Firmar EDP' }}
                </span>
              </div>
              <p class="text-xs text-slate-400 mt-1">
                Conciliación automática de tarifas pactadas vs jornadas y sobretiempos respaldados con firma de mandante.
              </p>
            </div>
          </div>

          <div class="flex items-center gap-2.5">
            <button
              @click="modalCaratulaEDPAbierto = true"
              class="px-3.5 py-2 rounded-lg text-xs font-black transition-all flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg shadow-emerald-900/40 cursor-pointer"
              title="Abrir Carátula de EDP para Firmar o Enviar al Cliente"
            >
              <span>🔏</span>
              <span>Abrir Carátula EDP / Firmar (3 Pasos)</span>
            </button>
            <button
              @click="descargarDossierPdfGlobal"
              :disabled="descargandoPdfEDP"
              class="px-3 py-2 rounded-lg bg-red-600/20 hover:bg-red-600 text-red-200 hover:text-white border border-red-500/40 disabled:opacity-50 text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer"
              title="Ver PDF Oficial del EDP"
            >
              <span>📄 {{ descargandoPdfEDP ? 'Generando...' : 'PDF Oficial ↗' }}</span>
            </button>
            <button
              @click="cargarResumenEDP"
              class="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs font-bold transition-colors cursor-pointer"
              title="Recargar datos"
            >
              🔄
            </button>
          </div>
        </div>

        <!-- TARJETAS TOTALES DE LIQUIDACIÓN -->
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div class="bg-[#050810] border border-white/10 rounded-xl p-4 space-y-1">
            <span class="text-xs text-slate-400 font-bold uppercase font-mono block">Días de Faena</span>
            <div class="text-2xl sm:text-3xl font-black font-mono text-white">
              {{ edpData?.resumen_financiero?.dias_totales || 0 }} <span class="text-xs text-slate-400 font-normal">DÍAS</span>
            </div>
            <span class="text-xs text-emerald-400 block font-medium">100% Firmados con GPS</span>
          </div>

          <div class="bg-[#050810] border border-white/10 rounded-xl p-4 space-y-1">
            <span class="text-xs text-slate-400 font-bold uppercase font-mono block">Horas Facturables</span>
            <div class="text-2xl sm:text-3xl font-black font-mono text-white">
              {{ edpData?.resumen_financiero?.horas_facturables_totales || 0 }} <span class="text-xs text-slate-400 font-normal">HRS</span>
            </div>
            <span class="text-xs text-slate-400 block">Horas netas operadas</span>
          </div>

          <div class="bg-[#050810] border border-white/10 rounded-xl p-4 space-y-1">
            <span class="text-xs text-slate-400 font-bold uppercase font-mono block">Sobretiempo Extra</span>
            <div class="text-2xl sm:text-3xl font-black font-mono text-yellow-400">
              +{{ edpData?.resumen_financiero?.horas_sobretiempo_totales || 0 }} <span class="text-xs text-yellow-500 font-normal">HRS</span>
            </div>
            <span class="text-xs text-slate-400 block font-medium">Jornadas extendidas</span>
          </div>

          <div class="bg-[#050810] border border-emerald-500/30 rounded-xl p-4 space-y-1 shadow-lg shadow-emerald-500/5">
            <span class="text-xs text-slate-400 font-bold uppercase font-mono block">Total Neto Devengado</span>
            <div class="text-xl sm:text-2xl font-black font-mono text-emerald-400 truncate">
              {{ formatCurrency(edpData?.resumen_financiero?.total_neto || 0) }}
            </div>
            <span class="text-xs text-slate-400 block font-mono">Total Bruto: {{ formatCurrency(edpData?.resumen_financiero?.total_bruto || 0) }}</span>
          </div>
        </div>

        <!-- TABLA DETALLE DE CONCILIACIÓN DIARIA MULTI-DÍA -->
        <div class="bg-[#050810] border border-white/10 rounded-xl p-5 shadow-lg space-y-4">
          <div class="flex flex-wrap justify-between items-center gap-3 border-b border-white/10 pb-3">
            <h4 class="text-sm font-black text-white uppercase tracking-wider font-mono flex items-center gap-2">
              <span>📅 Detalle de Jornadas & Maniobras Firmadas (Respaldo Documental)</span>
              <span class="text-xs bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-2 py-0.5 rounded font-mono font-bold">
                {{ edpData?.detalle_jornadas?.length || 0 }} Días Validados
              </span>
            </h4>
            <span class="text-xs text-slate-400 font-mono">
              Fórmula: Horas Facturables = max(Efectivas, Mínimas) + Sobretiempos
            </span>
          </div>

          <div class="border border-white/10 rounded-xl overflow-hidden overflow-x-auto bg-[#080d1a]">
            <table class="w-full text-left text-xs border-collapse">
              <thead>
                <tr class="bg-[#050810] text-slate-400 font-mono font-bold uppercase text-[11px] border-b border-white/10">
                  <th class="py-3 px-4">Fecha</th>
                  <th class="py-3 px-4">Equipo / Grúa</th>
                  <th class="py-3 px-3 text-center">Horas Efectivas</th>
                  <th class="py-3 px-3 text-center">Horas Mínimas</th>
                  <th class="py-3 px-3 text-center">Horas Sobretiempo</th>
                  <th class="py-3 px-4 text-right">Subtotal Neto</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-white/5 font-mono">
                <tr 
                  v-for="j in (edpData?.detalle_jornadas || [])" 
                  :key="j.id_reporte_avance" 
                  class="hover:bg-white/[0.02] transition-colors"
                >
                  <td class="py-3 px-4 text-white font-medium">
                    {{ new Date(j.fecha_reporte).toLocaleDateString('es-CL') }}
                  </td>
                  <td class="py-3 px-4">
                    <span class="text-amber-400 font-bold">{{ j.patente || 'EQUIPO' }}</span>
                    <span class="text-slate-400 ml-2 font-sans text-[11px]">{{ j.modelo_equipo || '' }}</span>
                  </td>
                  <td class="py-3 px-3 text-center text-slate-300 font-bold">
                    {{ j.horas_efectivas || 0 }} hrs
                  </td>
                  <td class="py-3 px-3 text-center text-slate-300">
                    {{ (j.horas_minimas !== null && j.horas_minimas !== undefined && Number(j.horas_minimas) <= 0) ? 'Sin mín. (Mensual)' : `${j.horas_minimas ?? 8} hrs` }}
                  </td>
                  <td class="py-3 px-3 text-center font-bold" :class="Number(j.horas_sobretiempo) > 0 ? 'text-yellow-400' : 'text-slate-500'">
                    +{{ j.horas_sobretiempo || 0 }} hrs
                  </td>
                  <td class="py-3 px-4 text-right font-black text-emerald-400">
                    {{ formatCurrency(j.subtotal_neto || 0) }}
                  </td>
                </tr>
                <tr v-if="!edpData?.detalle_jornadas?.length">
                  <td colspan="6" class="py-8 text-center text-slate-500 italic font-sans text-xs">
                    No hay reportes de terreno validados para este servicio aún.
                  </td>
                </tr>
              </tbody>
              <tfoot>
                <tr class="bg-[#0b1021] text-slate-200 border-t-2 border-white/20 font-mono font-bold">
                  <td colspan="5" class="py-3 px-4 text-right text-slate-400 uppercase">SUBTOTAL NETO DEVENGADO:</td>
                  <td class="py-3 px-4 text-right text-white font-black text-sm">{{ formatCurrency(edpData?.resumen_financiero?.total_neto || 0) }}</td>
                </tr>
                <tr class="bg-[#0b1021] text-slate-200 font-mono">
                  <td colspan="5" class="py-2 px-4 text-right text-slate-400 uppercase">IVA (19%):</td>
                  <td class="py-2 px-4 text-right text-slate-300">{{ formatCurrency(edpData?.resumen_financiero?.iva_19 || 0) }}</td>
                </tr>
                <tr class="bg-[#080d1a] text-emerald-400 font-mono font-black text-sm border-t border-emerald-500/30">
                  <td colspan="5" class="py-3 px-4 text-right uppercase">TOTAL GENERAL A FACTURAR (BRUTO):</td>
                  <td class="py-3 px-4 text-right text-emerald-300 text-base">{{ formatCurrency(edpData?.resumen_financiero?.total_bruto || 0) }}</td>
                </tr>
              </tfoot>
            </table>
          </div>
          <!-- BARRA DE NAVEGACIÓN PASO 2 -->
          <div class="flex justify-between items-center bg-[#050810] border border-white/10 rounded-xl p-4">
            <button
              type="button"
              @click="pasoCierreActivo = 'its'"
              class="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs font-bold font-mono transition-colors flex items-center gap-2 cursor-pointer"
            >
              <span>⬅️</span>
              <span>Volver a ITS (Costos)</span>
            </button>
            <button
              type="button"
              @click="pasoCierreActivo = 'oc'"
              class="px-5 py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-black uppercase tracking-wider transition-all shadow-lg shadow-blue-600/20 flex items-center gap-2 cursor-pointer"
            >
              <span>Continuar a Respaldo OC</span>
              <span>➔</span>
            </button>
          </div>
        </div>
      </div>

        <!-- PASO 3: RESPALDO DE ÓRDENES DE COMPRA (OC / HES DEL MANDANTE — CARGA COMERCIAL CON COPIA A CONTABILIDAD) -->
        <div v-else-if="pasoCierreActivo === 'oc'" class="space-y-6">
          <div class="bg-[#050810] border border-white/10 rounded-xl p-5 shadow-lg space-y-4">
          <div class="flex flex-wrap justify-between items-center gap-3 border-b border-white/10 pb-3">
            <div class="flex items-center gap-3">
              <div class="w-10 h-10 rounded-lg bg-blue-500/10 border border-blue-500/30 flex items-center justify-center text-xl">
                📑
              </div>
              <div>
                <h4 class="text-sm font-black text-white uppercase tracking-wider font-mono flex items-center gap-2">
                  <span>Paso 3: Órdenes de Compra del Cliente (OC / HES) — Carga Comercial</span>
                  <span v-if="ordenesCompra.length > 0" class="text-xs bg-blue-500/20 text-blue-300 border border-blue-500/30 px-2 py-0.5 rounded font-mono">
                    {{ ordenesCompra.length }} Registrada(s)
                  </span>
                </h4>
                <p class="text-[11px] text-slate-400">
                  El Ejecutivo Comercial sube la OC recibida del cliente; el sistema envía copia y constancia formal automática a Contabilidad.
                </p>
              </div>
            </div>

            <div class="flex flex-wrap items-center gap-2.5">
              <div v-if="edpData?.resumen_financiero?.total_neto > 0" class="text-right mr-2">
                <div class="text-[10px] font-mono text-slate-400">
                  Total OCs: <strong class="text-white">{{ formatCurrency(totalMontoOCs) }}</strong> / EDP: <strong class="text-amber-400">{{ formatCurrency(edpData?.resumen_financiero?.total_neto) }}</strong>
                </div>
                <div class="text-[10px] font-bold font-mono" :class="totalMontoOCs >= (edpData?.resumen_financiero?.total_neto || 0) ? 'text-emerald-400' : 'text-amber-400'">
                  {{ totalMontoOCs >= (edpData?.resumen_financiero?.total_neto || 0) ? '✔ 100% Cubierto' : '⚠️ Saldo pendiente: ' + formatCurrency((edpData?.resumen_financiero?.total_neto || 0) - totalMontoOCs) }}
                </div>
              </div>
              <button
                type="button"
                @click="asumirSinOC"
                class="px-3 py-1.5 bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 rounded-lg font-mono font-bold text-xs cursor-pointer transition-colors"
                title="Declarar cliente sin OC formal y asumir el monto del EDP"
              >
                ⚖️ Sin OC (Asumir EDP)
              </button>
              <button
                type="button"
                @click="abrirModalNuevaOC"
                class="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-lg font-mono font-black text-xs uppercase tracking-wider shadow-lg shadow-blue-600/30 cursor-pointer flex items-center gap-1.5 transition-all"
              >
                <span>📎 + Subir Orden de Compra (OC)</span>
              </button>
            </div>
          </div>

          <!-- BANNER CONSTANCIA AUTOMÁTICA A CONTABILIDAD -->
          <div class="bg-blue-500/10 border border-blue-500/30 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3 text-xs text-blue-200">
            <div class="flex items-center gap-2.5">
              <span class="text-lg">📩</span>
              <span>
                <strong>Constancia Automática a Contabilidad:</strong> Al adjuntar y guardar la Orden de Compra aquí, el sistema la registra en el expediente y envía automáticamente por correo una copia con constancia de recepción a <strong>Contabilidad</strong> para habilitar la facturación inmediata.
              </span>
            </div>
          </div>

          <!-- Listado de OCs -->
          <div v-if="ordenesCompra.length > 0" class="space-y-2">
            <div v-for="(oc, ocIdx) in ordenesCompra" :key="ocIdx" class="bg-black/30 border border-white/5 rounded-lg p-3 flex flex-wrap justify-between items-center gap-3 text-xs">
              <div>
                <div class="flex items-center gap-3 font-mono">
                  <span class="font-black text-amber-400 text-sm flex items-center gap-1.5">
                    <span v-if="oc.es_sin_oc">📄</span>
                    <span>{{ oc.numero_oc }}</span>
                  </span>
                  <span class="text-slate-400">Fecha: {{ oc.fecha_emision }}</span>
                  <span class="text-emerald-400 font-bold font-mono">Neto: {{ formatCurrency(oc.monto_neto) }}</span>
                  <span v-if="oc.es_sin_oc" class="text-[10px] bg-amber-500/20 text-amber-300 border border-amber-500/30 px-2 py-0.5 rounded font-mono font-bold">
                    ASUME VALOR EDP
                  </span>
                </div>
                <div v-if="oc.centro_costo" class="text-[11px] text-slate-400 mt-1">
                  Faena / Centro Costo: <span class="text-slate-200">{{ oc.centro_costo }}</span>
                </div>
                <div v-if="oc.registrado_por_nombre" class="text-[10px] text-emerald-400/90 mt-0.5 font-mono">
                  ✔ Subida por {{ oc.registrado_por_nombre }} • Copia enviada a Contabilidad
                </div>
              </div>
              <div class="flex items-center gap-2">
                <a v-if="oc.archivo?.url" :href="getFullStaticUrl(oc.archivo.url)" target="_blank" class="px-2.5 py-1 bg-blue-500/10 hover:bg-blue-500/20 text-blue-400 border border-blue-500/30 rounded text-xs font-bold flex items-center gap-1 no-underline">
                  📄 Ver PDF
                </a>
                <button
                  type="button"
                  @click="eliminarOC(ocIdx)"
                  class="px-2 py-1 bg-red-500/10 hover:bg-red-500/25 text-red-400 border border-red-500/30 rounded text-xs font-bold cursor-pointer"
                  title="Eliminar OC"
                >
                  🗑️
                </button>
              </div>
            </div>
          </div>
          <div v-else class="text-center py-6 bg-black/20 border border-dashed border-white/10 rounded-lg text-slate-400 text-xs space-y-2">
            <p class="font-medium text-slate-300">Sin Órdenes de Compra registradas del mandante.</p>
            <p class="text-slate-500 text-[11px]">Haz clic en <strong>"+ Subir Orden de Compra (OC)"</strong> para cargar el documento recibido del cliente y notificar a Contabilidad.</p>
          </div>
        </div>

        <!-- BARRA DE NAVEGACIÓN PASO 3 -->
        <div class="flex justify-between items-center bg-[#050810] border border-white/10 rounded-xl p-4">
          <button
            type="button"
            @click="pasoCierreActivo = 'edp'"
            class="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs font-bold font-mono transition-colors flex items-center gap-2 cursor-pointer"
          >
            <span>⬅️</span>
            <span>Volver a EDP Mandante</span>
          </button>
          <button
            type="button"
            @click="pasoCierreActivo = 'factura'"
            class="px-5 py-2.5 bg-purple-600 hover:bg-purple-500 text-white rounded-xl text-xs font-black uppercase tracking-wider transition-all shadow-lg shadow-purple-600/20 flex items-center gap-2 cursor-pointer"
          >
            <span>Continuar a Facturación DTE</span>
            <span>➔</span>
          </button>
        </div>
      </div>

        <!-- INFORMACIÓN DE FACTURACIÓN Y CIERRE (PASO 4 — DESACOPLADO DE ITS) -->
        <div v-else-if="pasoCierreActivo === 'factura'" class="space-y-6">
          <div
            :class="edpData?.habilitado_facturar
              ? 'bg-emerald-500/15 border-emerald-500/40'
              : 'bg-amber-500/15 border-amber-500/40'"
            class="border rounded-xl p-4 flex flex-col md:flex-row items-center justify-between gap-3 text-xs shadow-lg"
          >
            <div class="flex items-center gap-3">
              <div class="w-10 h-10 rounded-lg bg-white/10 border border-white/20 flex items-center justify-center text-xl flex-shrink-0">
                {{ edpData?.habilitado_facturar ? '🟢' : '🟠' }}
              </div>
              <div>
                <span class="font-bold text-white block text-sm">
                  {{ edpData?.habilitado_facturar ? 'Servicio Habilitado para Facturar Inmediatamente (Sin esperar ITS)' : 'Condición Previa de Facturación (EDP + Regla de OC)' }}
                </span>
                <span class="text-slate-300 block">
                  {{ edpData?.habilitado_facturar
                    ? 'El Estado de Pago ya está validado y la condición de Orden de Compra está cumplida. Contabilidad puede emitir la Factura DTE de inmediato.'
                    : (edpData?.requiere_oc_hes && ordenesCompra.length === 0
                      ? 'Este servicio requiere Orden de Compra (OC / HES). Súbela en el Paso 3 para habilitar la facturación inmediata.'
                      : 'Pendiente firma de validación del Estado de Pago (EDP) en el Paso 2.') }}
                </span>
              </div>
            </div>
            <div class="flex items-center gap-2 flex-shrink-0">
              <button
                v-if="edpData?.requiere_oc_hes && ordenesCompra.length === 0"
                type="button"
                @click="pasoCierreActivo = 'oc'"
                class="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white font-black rounded-lg uppercase tracking-wider text-xs flex items-center gap-2 cursor-pointer shadow transition-all"
              >
                📎 Subir OC en Paso 3
              </button>
              <button
                type="button"
                @click="modalCaratulaEDPAbierto = true"
                class="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-black rounded-lg uppercase tracking-wider text-xs flex items-center gap-2 cursor-pointer shadow transition-all"
              >
                📑 Abrir Carátula EDP
              </button>
            </div>
          </div>
          <div class="bg-[#050810] border border-white/10 rounded-xl p-5 shadow-lg space-y-4">
            <div class="border-b border-white/10 pb-3 flex justify-between items-center">
              <div class="flex items-center gap-2.5">
                <span class="text-xl">🧾</span>
                <h4 class="text-sm font-black text-white uppercase tracking-wider font-mono">
                  Paso 4: Información de Facturación (DTE)
                </h4>
              </div>
              <span 
                v-if="estadoDbActual === 7 || formFacturacion.factura_numero" 
                class="text-xs font-mono font-bold text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 px-3 py-1 rounded-lg"
              >
                ✅ OT Facturada & Concluida
              </span>
              <span 
                v-else 
                class="text-xs font-mono font-bold text-amber-400 bg-amber-500/10 border border-amber-500/30 px-3 py-1 rounded-lg"
              >
                ⏳ Pendiente de Facturación DTE
              </span>
            </div>

            <!-- BANNER SOLO LECTURA KANBAN -->
            <div class="bg-blue-500/10 border border-blue-500/30 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3 text-xs text-blue-200">
              <div class="flex items-center gap-2.5">
                <span class="text-lg">ℹ️</span>
                <span>
                  <strong>Modo Solo Lectura (Kanban):</strong> El registro fiscal de Facturación Electrónica (DTE) y el cierre financiero se ejecutan exclusivamente desde la <strong>Torre de Control PMO</strong> por el Analista de Control de Gestión y Tesorería.
                </span>
              </div>
              <span class="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-500/20 text-blue-300 font-mono">
                Solo Lectura
              </span>
            </div>

            <!-- FICHA DE DETALLE DE FACTURACIÓN (SOLO LECTURA) -->
            <div v-if="estadoDbActual === 7 || formFacturacion.factura_numero" class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 bg-[#080d1a] border border-white/10 rounded-xl p-4">
              <div>
                <span class="text-[10px] font-mono font-bold uppercase text-slate-400 block">N° Factura Emitida</span>
                <div class="text-base font-black font-mono text-emerald-400 mt-1">
                  {{ formFacturacion.factura_numero || 'Facturado' }}
                </div>
              </div>
              <div>
                <span class="text-[10px] font-mono font-bold uppercase text-slate-400 block">Fecha Facturación</span>
                <div class="text-xs font-mono text-white mt-1">
                  {{ formFacturacion.fecha_facturacion || '—' }}
                </div>
              </div>
              <div>
                <span class="text-[10px] font-mono font-bold uppercase text-slate-400 block">N° Orden Compra / HES</span>
                <div class="text-xs font-mono text-amber-400 mt-1">
                  {{ formFacturacion.hes_oc_numero || 'S/OC' }}
                </div>
              </div>
              <div>
                <span class="text-[10px] font-mono font-bold uppercase text-slate-400 block">Total Facturado (Bruto)</span>
                <div class="text-base font-black font-mono text-emerald-300 mt-1">
                  {{ formatCurrency(edpData?.resumen_financiero?.total_bruto || 0) }}
                </div>
              </div>
              <div v-if="formFacturacion.observaciones_facturacion" class="sm:col-span-2 md:col-span-4 border-t border-white/5 pt-2 mt-1">
                <span class="text-[10px] font-mono font-bold uppercase text-slate-400 block">Observaciones Contables</span>
                <p class="text-xs text-slate-300 italic mt-0.5">{{ formFacturacion.observaciones_facturacion }}</p>
              </div>
            </div>

            <!-- ESTADO PENDIENTE DE FACTURACIÓN (SOLO LECTURA) -->
            <div v-else class="bg-[#080d1a] border border-white/10 rounded-xl p-5 space-y-3">
              <div class="flex items-center gap-3">
                <div class="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-xl">
                  ⏳
                </div>
                <div>
                  <h5 class="text-xs font-bold font-mono text-amber-300 uppercase">Servicio Pendiente de Facturación DTE</h5>
                  <p class="text-[11px] text-slate-400">
                    Monto devengado autorizado: <strong class="text-emerald-400 font-mono">{{ formatCurrency(edpData?.resumen_financiero?.total_neto || 0) }}</strong> (+ IVA: {{ formatCurrency(edpData?.resumen_financiero?.total_bruto || 0) }}).
                  </p>
                </div>
              </div>
              <p class="text-xs text-slate-400 border-t border-white/5 pt-2">
                Para ingresar el folio fiscal DTE, adjuntar la factura oficial y cerrar financieramente este servicio, accede al panel <strong>PMO (Control de Gestión)</strong> en la Torre de Control.
              </p>
            </div>
          </div>

        <!-- BARRA DE NAVEGACIÓN PASO 4 -->
        <div class="flex justify-start items-center bg-[#050810] border border-white/10 rounded-xl p-4">
          <button
            type="button"
            @click="pasoCierreActivo = 'oc'"
            class="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs font-bold font-mono transition-colors flex items-center gap-2 cursor-pointer"
          >
            <span>⬅️</span>
            <span>Volver a Respaldo OC</span>
          </button>
        </div>
      </div>

    </div>
  </div>

    <!-- Banner Modo Solo Lectura en Comercial (Inmutabilidad Etapa Concluida) -->
    <div v-if="topTab === 'comercial' && isModoOperaciones && activeTab !== 'contrato'" class="bg-amber-500/10 border border-amber-500/30 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-200 flex-shrink-0">
      <div class="flex items-center gap-2.5">
        <span class="text-lg">🔒</span>
        <div>
          <span class="font-bold text-amber-300">Etapa Comercial Concluida (Modo Solo Lectura):</span>
          <span class="text-slate-300 text-[11px] ml-1.5">El requerimiento fue transferido formalmente a Operaciones. Todos los campos comerciales están sellados.</span>
        </div>
      </div>
      <button @click="volverACotizar" class="px-3.5 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-lg text-xs uppercase tracking-wider transition-colors flex items-center gap-1.5 shadow">
        <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 15l-3-3m0 0l3-3m-3 3h8M3 12a9 9 0 1118 0 9 9 0 01-18 0z"></path></svg>
        <span>Devolver a Preventa Comercial</span>
      </button>
    </div>

    <!-- Banner de Devolución / Rechazo desde Operaciones visible en 1. Preventa Comercial -->
    <div v-if="topTab === 'comercial' && opportunity.motivo_reverso_verificacion" class="bg-red-950/40 border border-red-500/50 rounded-xl p-3.5 flex flex-wrap justify-between items-start gap-3 text-xs">
      <div class="flex items-start gap-2.5">
        <span class="text-lg">↩️</span>
        <div class="space-y-1">
          <div class="flex flex-wrap items-center gap-2">
            <span class="font-black uppercase tracking-wider text-red-300">Requerimiento Devuelto / Rechazado por Operaciones</span>
            <span v-if="opportunity.fecha_reverso_verificacion" class="px-2 py-0.5 rounded bg-red-500/20 border border-red-500/30 text-amber-300 font-mono text-[11px]">
              📅 Fecha Devolución: {{ formatearFechaHoraReverso(opportunity.fecha_reverso_verificacion) }}
            </span>
            <span v-if="opportunity.usuario_reverso_verificacion?.nombre" class="text-slate-300 text-[11px]">
              | Responsable: <strong class="text-white">{{ opportunity.usuario_reverso_verificacion.nombre }}</strong>
            </span>
          </div>
          <p class="text-red-200 text-xs">
            <strong class="text-red-300">Motivo de Rechazo:</strong> {{ opportunity.motivo_reverso_verificacion }}
          </p>
        </div>
      </div>
    </div>

    <!-- Main Grid (Comercial / Preventa) -->
    <div v-if="topTab === 'comercial'" 
         class="grid grid-cols-1 gap-6 flex-1 min-h-0 w-full overflow-hidden transition-all duration-300"
         :class="panelClienteMinimizado ? 'lg:grid-cols-1' : 'lg:grid-cols-[1.5fr_3.5fr]'">
      
      <!-- LEFT: CLIENTE & VERSION -->
      <div v-show="!panelClienteMinimizado" class="bg-[#050810] border border-white/10 rounded-xl p-5 flex flex-col gap-6 overflow-y-auto scrollbar-hide">
        <div class="space-y-3">
          <div class="text-xs font-bold text-slate-400 uppercase tracking-wider border-b border-white/5 pb-2 flex items-center justify-between">
            <span>1. Datos de la Oportunidad</span>
            <span v-if="reasignandoEjecutivo" class="text-[10px] text-amber-400 font-mono animate-pulse">Guardando ejecutivo...</span>
          </div>
          
          <!-- Ejecutivo Comercial Responsable (REQ-1113: Selección al crear por otro usuario o reasignación por Administrador) -->
          <div>
            <div class="flex items-center justify-between mb-1.5">
              <label class="text-[11px] text-slate-400 font-semibold">Ejecutivo Comercial Responsable:</label>
              <span v-if="puedeSeleccionarEjecutivoResponsable" class="text-[9px] px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 font-bold">
                {{ (props.proyectoId || currentProyectoId) ? 'Reasignable (Admin)' : 'Asignable' }}
              </span>
            </div>
            <div v-if="puedeSeleccionarEjecutivoResponsable && ejecutivosComercialesDisponibles.length > 0" class="relative">
              <select
                v-model="opportunity.id_usuario_creacion"
                @change="onCambiarEjecutivoResponsable"
                :disabled="reasignandoEjecutivo"
                class="w-full bg-[#0a0f1e] border border-indigo-500/40 hover:border-indigo-400 focus:border-amber-500 rounded-lg px-3 py-2 text-xs text-white font-bold outline-none transition-colors cursor-pointer"
              >
                <option v-for="u in ejecutivosComercialesDisponibles" :key="u.id_unico" :value="u.id_unico">
                  👤 {{ u.nombre_mostrar }}{{ u.email ? ` (${u.email})` : '' }}
                </option>
              </select>
            </div>
            <div v-else class="w-full bg-[#0a0f1e] border border-white/10 rounded-lg px-3 py-2 text-xs text-indigo-300 font-medium flex items-center gap-2">
              <span>👤</span>
              <span class="font-bold text-white">{{ nombreEjecutivoComercial || 'No asignado' }}</span>
              <span class="text-[10px] text-slate-400 ml-auto font-mono">(Ejecutivo Responsable)</span>
            </div>
          </div>
        </div>

        <fieldset :disabled="isBloqueadoComercial" :class="{ 'opacity-80': isBloqueadoComercial }" class="space-y-6 border-0 p-0 m-0 disabled:opacity-100 disabled:text-slate-200">
        <div class="space-y-4">
          
          <div>
            <label class="text-[11px] text-slate-400 font-semibold block mb-1.5">Empresa Emisora (Cotizar a nombre de):</label>
            <select v-model="opportunity.id_empresa_emisora" class="w-full bg-[#0a0f1e] border border-white/10 rounded-lg px-3 py-2 text-xs focus:border-amber-500 outline-none text-white transition-colors">
              <option value="9">SAN PABLO</option>
              <option value="7">BESTMAQ</option>
              <option value="8">LOGISTICA DEL SUR</option>
              <option value="11">ROYAL RENTAL</option>
            </select>
          </div>

          <div>
            <div class="flex justify-between items-center mb-1.5">
              <label class="text-[11px] text-slate-400 font-semibold">Cliente Mandante:</label>
              <button @click="abrirModalCliente" class="text-[9px] px-2 py-0.5 bg-blue-500/10 hover:bg-blue-500/20 text-blue-400 border border-blue-500/30 rounded font-bold transition-colors">
                + Nuevo Cliente
              </button>
            </div>
            <div class="relative">
              <input 
                type="text" 
                v-model="searchQuery" 
                @focus="showDropdown = true" 
                @input="onSearchInput"
                @blur="onBlur"
                placeholder="Buscar por Nombre, Razón Social o RUT..." 
                autocomplete="new-password"
                data-lpignore="true"
                name="crm_q_search_mandante"
                class="w-full bg-[#0a0f1e] border border-white/10 rounded-lg px-3 py-2 text-xs focus:border-amber-500 outline-none text-white transition-colors"
              />
              <div v-if="showDropdown && filteredClientes.length > 0" class="absolute z-10 w-full bg-[#0a0f1e] border border-white/10 rounded-lg mt-1 max-h-60 overflow-y-auto shadow-2xl scrollbar-hide">
                <div 
                  v-for="c in filteredClientes" 
                  :key="c.id_empresa" 
                  @mousedown="selectCliente(c)" 
                  class="px-3 py-2.5 text-xs text-white hover:bg-amber-500 hover:text-slate-950 cursor-pointer transition-colors border-b border-white/5 text-left"
                >
                  <div class="font-bold">{{ c.razon_social || c.name_empresa }}</div>
                  <div class="text-[10px] text-slate-400 mt-0.5">RUT: {{ c.rut_empresa }} | Giro: {{ c.giro || 'N/A' }}</div>
                </div>
              </div>
            </div>
          </div>

          <div>
            <label class="text-[11px] text-slate-400 font-semibold block mb-1.5">RUT Cliente (Registrado):</label>
            <div v-if="clienteSeleccionado" class="bg-white/5 border border-white/10 rounded-lg p-3 text-[10px] text-slate-300 space-y-1.5">
              <div class="flex justify-between"><span class="text-slate-500 font-semibold">RUT:</span> <span class="font-bold">{{ clienteSeleccionado.rut_empresa }}</span></div>
              <div class="flex justify-between"><span class="text-slate-500 font-semibold">Giro:</span> <span class="font-bold">{{ clienteSeleccionado.giro || 'No registrado' }}</span></div>
              <div class="flex justify-between"><span class="text-slate-500 font-semibold">Dirección:</span> <span class="font-bold truncate max-w-[150px]" :title="clienteSeleccionado.direccion">{{ clienteSeleccionado.direccion || 'No registrada' }}</span></div>
            </div>
            <input v-else type="text" v-model="opportunity.rut_cliente" placeholder="RUT para asociar..." class="w-full bg-[#0a0f1e] border border-white/10 rounded-lg px-3 py-2 text-xs focus:border-amber-500 outline-none text-white" readonly />
          </div>

          <div class="mb-3" v-if="clienteSeleccionado">
            <div class="flex justify-between items-center mb-1.5">
              <label class="text-[11px] text-slate-400 font-semibold">Punto de Contacto del Cliente:</label>
              <button @click.prevent="editarClienteActual" class="text-[10px] bg-amber-500/20 text-amber-500 hover:bg-amber-500 hover:text-white px-2 py-0.5 rounded transition-colors">+ Gestionar Contactos</button>
            </div>
            <select v-model="opportunity.contacto_obj" @change="alCambiarContacto" class="w-full bg-[#0a0f1e] border border-amber-500/50 rounded-lg px-3 py-2 text-xs focus:border-amber-500 outline-none text-white mb-3">
              <option :value="null">-- Nuevo / Ingresar Manualmente --</option>
              <option v-for="(cto, idx) in clienteSeleccionado.json_field?.puntos_contacto || []" :key="idx" :value="cto">
                {{ cto.nombre }} - {{ cto.correo || cto.email }} ({{ cto.telefono }})
              </option>
              <option v-if="!clienteSeleccionado.json_field?.puntos_contacto?.length" disabled>Sin contactos registrados. Ingrese uno abajo o click en "+ Gestionar Contactos".</option>
            </select>

            <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label class="text-[10px] text-slate-400 font-semibold block mb-1">
                  Nombre Contacto <span class="text-red-400">*</span>:
                </label>
                <input 
                  type="text" 
                  v-model="opportunity.contacto_nombre" 
                  @change="autoGuardarContactoManual"
                  placeholder="Nombre solicitante..." 
                  autocomplete="new-password"
                  data-lpignore="true"
                  name="crm_contacto_nom_manual"
                  class="w-full bg-[#0a0f1e] border rounded-lg px-2.5 py-1.5 text-xs text-white outline-none transition-colors" 
                  :class="!opportunity.contacto_nombre ? 'border-red-500/80 bg-red-500/10 text-red-300' : 'border-white/10 focus:border-amber-500'"
                />
              </div>
              <div>
                <label class="text-[10px] text-slate-400 font-semibold block mb-1">
                  Teléfono Contacto <span class="text-red-400">*</span>:
                </label>
                <input 
                  type="text" 
                  v-model="opportunity.contacto_telefono" 
                  @change="autoGuardarContactoManual"
                  placeholder="Ej: +569..." 
                  autocomplete="new-password"
                  data-lpignore="true"
                  name="crm_contacto_tel_manual"
                  class="w-full bg-[#0a0f1e] border rounded-lg px-2.5 py-1.5 text-xs text-white outline-none transition-colors" 
                  :class="!opportunity.contacto_telefono ? 'border-red-500/80 bg-red-500/10 text-red-300' : 'border-white/10 focus:border-amber-500'"
                />
              </div>
              <div>
                <label class="text-[10px] text-slate-400 font-semibold block mb-1">
                  Correo Contacto:
                </label>
                <input 
                  type="email" 
                  v-model="opportunity.contacto_correo" 
                  @change="autoGuardarContactoManual"
                  placeholder="contacto@empresa.cl" 
                  autocomplete="new-password"
                  data-lpignore="true"
                  name="crm_contacto_mail_manual"
                  class="w-full bg-[#0a0f1e] border border-white/10 focus:border-amber-500 rounded-lg px-2.5 py-1.5 text-xs text-white outline-none transition-colors" 
                />
              </div>
            </div>
            <div v-if="guardandoContactoManual" class="text-[10px] text-amber-400 mt-1 italic animate-pulse">
              💾 Guardando contacto en la ficha del cliente...
            </div>
          </div>
          
          <div v-else class="grid grid-cols-2 gap-3 mb-3">
            <div>
              <label class="text-[11px] text-slate-400 font-semibold block mb-1.5">Nombre Contacto <span class="text-red-400">*</span>:</label>
              <input type="text" v-model="opportunity.contacto_nombre" placeholder="Seleccione un cliente primero..." class="w-full bg-[#0a0f1e]/50 border border-red-500/80 bg-red-500/10 text-red-300 rounded-lg px-3 py-2 text-xs outline-none" disabled />
            </div>
            <div>
              <label class="text-[11px] text-slate-400 font-semibold block mb-1.5">Teléfono Contacto <span class="text-red-400">*</span>:</label>
              <input type="text" v-model="opportunity.contacto_telefono" placeholder="Seleccione un cliente primero..." class="w-full bg-[#0a0f1e]/50 border border-red-500/80 bg-red-500/10 text-red-300 rounded-lg px-3 py-2 text-xs outline-none" disabled />
            </div>
          </div>

          <div>
            <label class="text-[11px] text-slate-400 font-semibold block mb-1.5">
              Tipo de Pago <span class="text-red-400">*</span>:
            </label>
            <select 
              v-model="opportunity.tipo_pago" 
              class="w-full bg-[#0a0f1e] border rounded-lg px-3 py-2 text-xs text-white outline-none transition-colors"
              :class="!opportunity.tipo_pago ? 'border-red-500/80 bg-red-500/10 text-red-300' : 'border-white/10 focus:border-amber-500'"
            >
              <option value="transferencia">Transferencia</option>
              <option value="efectivo">Efectivo</option>
              <option value="credito">Crédito</option>
              <option value="debito">Débito</option>
              <option value="cheque">Cheque</option>
              <option value="otros">Otros</option>
            </select>
          </div>

          <!-- MATRIZ DE 6 SELECTORES / FLAGS OBLIGATORIOS (COMBOBOXES CON ALERTA ROJA EN NULL) -->
          <div class="space-y-3 bg-[#0a0f1e] border border-white/10 rounded-xl p-3.5">
            <div class="flex justify-between items-center border-b border-white/10 pb-1.5">
              <span class="text-[11px] font-bold text-amber-400 uppercase tracking-wider flex items-center gap-1.5">
                ⚙️ Requerimientos Comerciales
              </span>
              <span class="text-[10px] text-slate-400 font-mono">* Selección SÍ / NO obligatoria</span>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <!-- 1. Requiere OC / HES -->
              <div>
                <label class="text-[10px] text-slate-300 font-bold block mb-1">
                  Requiere OC / HES <span class="text-red-400">*</span>:
                </label>
                <select 
                  v-model="opportunity.requiere_oc_hes" 
                  class="w-full bg-[#050810] border rounded-lg px-2.5 py-1.5 text-xs text-white outline-none transition-colors"
                  :class="opportunity.requiere_oc_hes === null ? 'border-red-500/80 bg-red-500/10 text-red-300' : 'border-white/10 focus:border-amber-500'"
                >
                  <option :value="null">-- Seleccionar (Obligatorio) --</option>
                  <option :value="true">SÍ (Requiere OC/HES)</option>
                  <option :value="false">NO (Sin OC/HES previa)</option>
                </select>
              </div>

              <!-- Bloque Carga y Vista de OC en Preventa cuando Requiere OC/HES = SÍ -->
              <div
                v-if="opportunity.requiere_oc_hes === true || ordenesCompra.length > 0"
                class="sm:col-span-2 bg-[#050810] border border-blue-500/30 rounded-lg p-2.5 space-y-2"
              >
                <div class="flex items-center justify-between gap-2">
                  <span class="text-[10px] font-mono font-bold text-blue-300 uppercase flex items-center gap-1.5">
                    <span>📑 Orden de Compra (OC / HES) Cliente</span>
                    <span class="px-1.5 py-0.2 bg-blue-500/20 text-blue-300 rounded text-[9px]">{{ ordenesCompra.length }}</span>
                  </span>
                  <div
                    role="button"
                    tabindex="0"
                    @click="abrirModalNuevaOC"
                    class="px-2.5 py-1 bg-blue-600 hover:bg-blue-500 text-white rounded-md text-[10px] font-bold uppercase tracking-wider cursor-pointer transition-colors flex items-center gap-1 shadow-sm select-none"
                  >
                    <span>📎 + Subir OC Cliente</span>
                  </div>
                </div>

                <div v-if="ordenesCompra.length > 0" class="space-y-1.5">
                  <div
                    v-for="(oc, idxOc) in ordenesCompra"
                    :key="oc.id || idxOc"
                    class="flex items-center justify-between gap-2 bg-[#0a0f1e] border border-white/10 rounded-md px-2.5 py-1.5 text-[11px]"
                  >
                    <div class="min-w-0 flex-1">
                      <div class="font-mono font-bold text-white truncate">
                        {{ oc.numero_oc }}
                        <span v-if="oc.monto_neto" class="text-emerald-400 ml-1">({{ formatCurrency(oc.monto_neto) }})</span>
                      </div>
                      <div class="text-[10px] text-slate-400 font-mono truncate">
                        Fecha: {{ oc.fecha_emision || 'S/F' }}
                        <span v-if="oc.archivo?.nombre"> • {{ oc.archivo.nombre }}</span>
                      </div>
                    </div>
                    <div class="flex items-center gap-1.5 flex-shrink-0">
                      <a
                        v-if="oc.archivo?.url"
                        :href="getFullStaticUrl(oc.archivo.url)"
                        target="_blank"
                        class="px-2 py-1 bg-blue-500/20 hover:bg-blue-500/30 text-blue-300 border border-blue-500/40 rounded text-[10px] font-mono font-bold no-underline flex items-center gap-1 transition-colors"
                        title="Abrir documento OC en nueva pestaña"
                      >
                        📄 Ver OC ↗
                      </a>
                      <span v-else class="text-[9px] font-mono text-slate-500 italic px-1.5">Sin PDF</span>
                      <div
                        v-if="!isModoOperaciones"
                        role="button"
                        tabindex="0"
                        @click="eliminarOC(idxOc)"
                        class="px-1.5 py-1 bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/20 rounded text-[10px] cursor-pointer transition-colors"
                        title="Eliminar OC"
                      >
                        🗑️
                      </div>
                    </div>
                  </div>
                </div>
                <div v-else class="text-[10px] text-slate-400 italic">
                  Aún no se ha adjuntado la OC. Puedes subirla aquí mismo ahora o cuando el cliente la envíe.
                </div>
              </div>

              <!-- 2. Requiere Acreditación -->
              <div>
                <label class="text-[10px] text-slate-300 font-bold block mb-1">
                  Requiere Acreditación <span class="text-red-400">*</span>:
                </label>
                <select 
                  v-model="opportunity.requiere_acreditacion" 
                  class="w-full bg-[#050810] border rounded-lg px-2.5 py-1.5 text-xs text-white outline-none transition-colors"
                  :class="opportunity.requiere_acreditacion === null ? 'border-red-500/80 bg-red-500/10 text-red-300' : 'border-white/10 focus:border-amber-500'"
                >
                  <option :value="null">-- Seleccionar (Obligatorio) --</option>
                  <option :value="true">SÍ (Exige Acreditación)</option>
                  <option :value="false">NO (Sin Acreditación)</option>
                </select>
              </div>

              <!-- 3. Distancia Estimada a Faena (Ida desde Casa Matriz) -->
              <div>
                <div class="flex justify-between items-center mb-1">
                  <label class="text-[10px] text-slate-300 font-bold">
                    Distancia Estimada Faena <span class="text-red-400">*</span>:
                  </label>
                  <span 
                    v-if="opportunity.distancia_km !== null && opportunity.distancia_km !== ''"
                    class="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded border bg-indigo-500/20 text-indigo-300 border-indigo-500/40"
                  >
                    📍 Antecedente Operaciones
                  </span>
                </div>
                <div class="relative">
                  <input 
                    type="number" 
                    v-model.number="opportunity.distancia_km" 
                    min="1" 
                    placeholder="Ej. 15 km (ida desde Temuco)" 
                    class="w-full bg-[#050810] border rounded-lg px-2.5 py-1.5 text-xs text-white outline-none transition-colors font-mono"
                    :class="(!opportunity.distancia_km || opportunity.distancia_km <= 0) ? 'border-red-500/80 bg-red-500/10 text-red-300' : 'border-white/10 focus:border-amber-500'"
                  />
                  <span class="absolute right-2.5 top-1.5 text-[11px] text-slate-500 font-mono pointer-events-none">km ida</span>
                </div>
              </div>

              <!-- 4. Requiere Rigger Certificado -->
              <div>
                <label class="text-[10px] text-slate-300 font-bold block mb-1">
                  Requiere Rigger <span class="text-red-400">*</span>:
                </label>
                <select 
                  v-model="opportunity.requiere_rigger" 
                  class="w-full bg-[#050810] border rounded-lg px-2.5 py-1.5 text-xs text-white outline-none transition-colors"
                  :class="opportunity.requiere_rigger === null ? 'border-red-500/80 bg-red-500/10 text-red-300' : 'border-white/10 focus:border-amber-500'"
                >
                  <option :value="null">-- Seleccionar (Obligatorio) --</option>
                  <option :value="true">SÍ (Requiere Rigger)</option>
                  <option :value="false">NO (Sin Rigger)</option>
                </select>
              </div>

              <!-- 5. Requiere Prevencionista Certificado -->
              <div>
                <label class="text-[10px] text-slate-300 font-bold block mb-1">
                  Prevencionista Certificado <span class="text-red-400">*</span>:
                </label>
                <select 
                  v-model="opportunity.requiere_prevencionista" 
                  class="w-full bg-[#050810] border rounded-lg px-2.5 py-1.5 text-xs text-white outline-none transition-colors"
                  :class="opportunity.requiere_prevencionista === null ? 'border-red-500/80 bg-red-500/10 text-red-300' : 'border-white/10 focus:border-amber-500'"
                >
                  <option :value="null">-- Seleccionar (Obligatorio) --</option>
                  <option :value="true">SÍ (Requiere Prevencionista)</option>
                  <option :value="false">NO (Sin Prevencionista)</option>
                </select>
              </div>

              <!-- 6. Cliente pone el combustible -->
              <div>
                <label class="text-[10px] text-slate-300 font-bold block mb-1">
                  Cliente pone Combustible <span class="text-red-400">*</span>:
                </label>
                <select 
                  v-model="opportunity.cliente_pone_combustible" 
                  class="w-full bg-[#050810] border rounded-lg px-2.5 py-1.5 text-xs text-white outline-none transition-colors"
                  :class="opportunity.cliente_pone_combustible === null ? 'border-red-500/80 bg-red-500/10 text-red-300' : 'border-white/10 focus:border-amber-500'"
                >
                  <option :value="null">-- Seleccionar (Obligatorio) --</option>
                  <option :value="true">SÍ (Combustible por Cliente)</option>
                  <option :value="false">NO (Combustible por San Pablo)</option>
                </select>
              </div>
            </div>
          </div>

          <div>
            <label class="text-[11px] text-slate-400 font-semibold block mb-1.5">
              Descripción del Servicio / Faena <span class="text-red-400">*</span>:
            </label>
            <textarea 
              v-model="opportunity.descripcion" 
              @input="siteVisit.detalle_servicio = opportunity.descripcion"
              rows="3" 
              placeholder="Ej. Detalle del servicio a realizar, maniobra, condiciones de viáticos, autorización de Uber, horas dobles..." 
              class="w-full bg-[#0a0f1e] border rounded-lg p-3 text-xs outline-none text-white resize-none transition-colors"
              :class="!opportunity.descripcion ? 'border-red-500/80 bg-red-500/10 text-red-300' : 'border-white/10 focus:border-amber-500'"
            ></textarea>
            <p class="mt-1.5 text-[10px] text-amber-400/95 bg-amber-500/10 border border-amber-500/30 rounded-lg px-2.5 py-1.5 leading-snug">
              ⚠️ <strong>Campo obligatorio:</strong> Esta descripción e instrucciones comerciales (detalle maniobra, viáticos, autorización Uber, horas dobles, etc.) se reflejarán directamente en la <strong>Orden de Trabajo (OT)</strong> para el operador.
            </p>
          </div>
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="text-[11px] text-slate-400 font-semibold block mb-1.5">Prioridad:</label>
              <select v-model="opportunity.prioridad" class="w-full bg-[#0a0f1e] border border-white/10 rounded-lg px-3 py-2 text-xs focus:border-amber-500 outline-none text-white">
                <option value="normal">Normal</option>
                <option value="alta" class="text-amber-500 font-bold">🔥 Alta</option>
              </select>
            </div>
            <div>
              <label class="text-[11px] text-slate-400 font-semibold block mb-1.5">Fecha Tentativa:</label>
              <input type="date" v-model="opportunity.fecha_tentativa" class="w-full bg-[#0a0f1e] border border-white/10 rounded-lg px-3 py-2 text-xs focus:border-amber-500 outline-none text-white font-mono" />
            </div>
          </div>
        </div>
        </fieldset>

          <!-- VERSION CONTROL & ENVÍO DE EMAIL (REQ-1100: SIEMPRE HABILITADO PARA PERMITIR ENVIAR NUEVAS VERSIONES EN OPERACIÓN) -->
          <div class="space-y-3 mt-1">
            <div class="text-xs font-bold text-slate-400 uppercase tracking-wider border-b border-white/5 pb-2 flex justify-between items-center">
              <span>2. Control de Versiones & Envíos</span>
              <span class="text-[10px] text-slate-500 font-mono font-normal">Mostrando más nueva primero</span>
            </div>

            <!-- Alerta de Versión en Borrador sin Enviar en Servicio en Operación -->
            <div
              v-if="isModoOperaciones && tieneBorradorCotizacionSinEnviar"
              class="bg-amber-500/15 border border-amber-500/50 rounded-xl p-3 text-[11px] text-amber-200 space-y-1 shadow-md"
            >
              <div class="font-black text-amber-300 uppercase tracking-wide flex items-center gap-1.5">
                <span>⚠️ Cotización Pendiente de Envío (Sin Validez Operativa)</span>
              </div>
              <p class="leading-relaxed text-amber-100/90">
                Existe una nueva versión de cotización generada que <strong>aún no ha sido enviada al cliente</strong>. Mientras no presione <strong>[ENVIAR COTIZACIÓN]</strong>, esta versión no tiene validez operativa y el Report Diario se mantiene regido por la última cotización enviada
                <span v-if="versionCotizacionVigenteOperaciones" class="font-mono font-bold text-emerald-300">(v{{ versionCotizacionVigenteOperaciones.version }})</span>.
              </p>
            </div>

            <div class="flex flex-col gap-2">
              <div
                v-for="(v, i) in sortedCotizacionesHistoricas"
                :key="i"
                class="bg-slate-950/80 border rounded-xl p-3 space-y-2 w-full shadow-md transition-colors"
                :class="esVersionVigenteOperaciones(v) ? 'border-emerald-500/40' : (!esVersionEnviada(v) ? 'border-amber-500/40' : 'border-slate-800')"
              >
                <div class="flex justify-between items-center w-full gap-2">
                  <div class="flex items-center gap-2 flex-1 min-w-0 flex-wrap">
                    <span class="px-2 py-0.5 bg-amber-500/10 text-amber-400 border border-amber-500/20 text-[10px] font-black font-mono rounded">
                      {{ v.version_codigo || ('v' + v.version) }}
                    </span>
                    <span class="text-xs text-emerald-400 font-black font-mono">{{ formatCurrency(v.monto) }}</span>
                    <span class="text-[10px] text-slate-400 font-mono">{{ new Date(v.fecha).toLocaleString() }}</span>
                    <span
                      v-if="esVersionVigenteOperaciones(v)"
                      class="px-2 py-0.5 bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[9px] font-black uppercase rounded tracking-wider"
                    >
                      🟢 Vigente en Operaciones
                    </span>
                    <span
                      v-else-if="!esVersionEnviada(v)"
                      class="px-2 py-0.5 bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[9px] font-black uppercase rounded tracking-wider"
                    >
                      🟠 Borrador (No Válida hasta Enviar)
                    </span>
                  </div>

                  <div class="flex items-center gap-2 flex-shrink-0">
                    <!-- Botón Rojo Icónico PDF -->
                    <a
                      :href="getFullStaticUrl(v.url)"
                      target="_blank"
                      class="text-[10px] px-2.5 py-1 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/30 rounded-lg font-bold transition-all no-underline flex items-center gap-1"
                    >
                      <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z"></path></svg>
                      <span>PDF</span>
                    </a>

                    <!-- Botón Enviar Cotización (Solo en la última versión i === 0) -->
                    <button
                      v-if="i === 0"
                      type="button"
                      @click="openModalEnviar(v)"
                      class="text-[10px] px-2.5 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black rounded-lg transition-all flex items-center gap-1 uppercase shadow cursor-pointer"
                    >
                      <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"></path></svg>
                      <span>Enviar Cotización</span>
                    </button>
                  </div>
                </div>

                <!-- Historial Completo de Eventos de Envío de Email -->
                <div v-if="(v.eventos_envio && v.eventos_envio.length > 0) || v.evento_envio" class="mt-1 space-y-1">
                  <div v-for="(evt, eIdx) in (v.eventos_envio || [v.evento_envio])" :key="eIdx" class="bg-emerald-500/10 border border-emerald-500/20 rounded-lg p-2 text-[10px] text-emerald-400 font-mono flex items-center justify-between">
                    <div class="truncate">
                      ✉️ <strong>Envío #{{ eIdx + 1 }}:</strong> {{ new Date(evt.fecha_envio).toLocaleString() }}
                      <span class="text-slate-300"> ➔ {{ evt.destinatarios_cliente?.join(', ') }}</span>
                    </div>
                    <span class="text-[9px] bg-emerald-500/20 text-emerald-300 px-1.5 py-0.5 rounded font-bold uppercase ml-2 flex-shrink-0">ENTREGADO</span>
                  </div>
                </div>
              </div>

              <div v-if="sortedCotizacionesHistoricas.length === 0" class="text-[10px] text-slate-500 italic p-2">
                No hay versiones previas de cotización.
              </div>
            </div>
          </div>

          <div class="mt-2 bg-white/5 border border-white/5 p-4 rounded-lg">
            <div class="text-[10px] font-bold text-slate-400 uppercase tracking-wide mb-1">Total Resumen Comercial</div>
            <div class="flex justify-between items-center">
              <span class="text-xs text-slate-500">Neto Cotizado:</span>
              <span class="text-xl font-black text-amber-500 font-mono">{{ formatCurrency(totalNeto) }}</span>
            </div>
          </div>
      </div>

      <!-- RIGHT: TABBED CONTAINER -->
      <div class="bg-[#050810] border border-white/10 rounded-xl flex flex-col min-h-0 overflow-hidden">
        <!-- Tabs -->
        <div class="flex border-b border-white/5 bg-black/20 px-4 flex-shrink-0 gap-4 overflow-x-auto scrollbar-hide items-center justify-between">
          <div class="flex items-center gap-4">
            <button @click="activeTab = 'terreno'" :class="activeTab === 'terreno' ? 'text-amber-500 border-b-2 border-amber-500' : 'text-slate-400 hover:text-white'" class="py-3 px-1 text-[10px] font-bold uppercase tracking-wider outline-none transition-all whitespace-nowrap">
              Datos Servicio & Visita
            </button>
            <button @click="activeTab = 'servicios'" :class="activeTab === 'servicios' ? 'text-amber-500 border-b-2 border-amber-500' : 'text-slate-400 hover:text-white'" class="py-3 px-1 text-[10px] font-bold uppercase tracking-wider outline-none transition-all whitespace-nowrap">
              Estructurador de Servicios
            </button>
            <button @click="activeTab = 'comercial'" :class="activeTab === 'comercial' || activeTab === 'condiciones' ? 'text-amber-500 border-b-2 border-amber-500' : 'text-slate-400 hover:text-white'" class="py-3 px-1 text-[10px] font-bold uppercase tracking-wider outline-none transition-all whitespace-nowrap flex items-center gap-1.5">
              <span>Condiciones Comerciales</span>
              <span v-if="!comercial.condicion_servicio || !comercial.pensiones.alojamiento_costeado || !comercial.pensiones.desayuno_costeado || !comercial.pensiones.almuerzo_costeado || !comercial.pensiones.cena_costeado || !comercial.pensiones.traslado_costeado" class="px-1.5 py-0.2 rounded text-[8px] font-black bg-red-500/20 text-red-400 border border-red-500/40 uppercase">Requerido *</span>
            </button>
            <button @click="activeTab = 'antecedentes'" :class="activeTab === 'antecedentes' ? 'text-amber-500 border-b-2 border-amber-500' : 'text-slate-400 hover:text-white'" class="py-3 px-1 text-[10px] font-bold uppercase tracking-wider outline-none transition-all whitespace-nowrap">
              Antecedentes Licitación
            </button>
            <button @click="activeTab = 'contrato'" :class="activeTab === 'contrato' ? 'text-amber-500 border-b-2 border-amber-500' : 'text-slate-400 hover:text-white'" class="py-3 px-1 text-[10px] font-bold uppercase tracking-wider outline-none transition-all flex items-center gap-1.5 whitespace-nowrap">
              <span>Contrato & Formalización</span>
              <span v-if="esArriendo" class="px-1.5 py-0.2 rounded text-[8px] font-black bg-amber-500/20 text-amber-300 border border-amber-500/30 uppercase">Arriendo</span>
            </button>
          </div>

          <!-- Botón Toggle Ergonomía Pantalla (Optimizado para 13" / Vista Completa) -->
          <button 
            type="button" 
            @click="panelClienteMinimizado = !panelClienteMinimizado"
            class="text-[10px] px-2.5 py-1 rounded border border-white/10 text-slate-300 hover:text-white bg-white/5 hover:bg-white/10 transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer ml-auto my-1.5"
            :title="panelClienteMinimizado ? 'Mostrar panel lateral de cliente' : 'Maximizar estructurador a pantalla completa (Ideal 13\')'"
          >
            <span class="text-amber-400 font-bold">{{ panelClienteMinimizado ? '▶' : '◀' }}</span>
            <span class="font-bold">{{ panelClienteMinimizado ? 'Mostrar Datos Cliente' : 'Maximizar Ancho (13")' }}</span>
          </button>
        </div>

        <!-- Tab Body -->
        <div class="flex-1 min-h-0 flex flex-col overflow-hidden">
          <div class="flex-1 min-h-0 overflow-y-auto p-5 scrollbar-hide space-y-6">
            <fieldset :disabled="isBloqueadoComercial && activeTab !== 'contrato'" :class="{ 'opacity-80': isBloqueadoComercial && activeTab !== 'contrato' }" class="border-0 p-0 m-0 disabled:opacity-100 disabled:text-slate-200 block w-full">
          
          <!-- TAB 0: ANTECEDENTES -->
          <div v-if="activeTab === 'antecedentes'" class="space-y-6">
            <span class="text-xs font-bold text-white uppercase tracking-wider block border-b border-white/5 pb-2">Información del Proceso</span>
            
            <div class="grid grid-cols-2 gap-4">
              <div>
                <label class="block text-[10px] text-slate-400 font-semibold mb-1">N° o ID de Licitación / Proyecto</label>
                <input type="text" v-model="antecedentes.identificador" placeholder="Ej: LIC-2024-001" class="w-full bg-[#0a0f1e] border border-white/10 rounded px-2.5 py-1.5 text-xs text-white" />
              </div>
              <div>
                <label class="block text-[10px] text-slate-400 font-semibold mb-1">Tipo de Proceso</label>
                <select v-model="antecedentes.tipo_proceso" class="w-full bg-[#0a0f1e] border border-white/10 rounded px-2.5 py-1.5 text-xs text-white outline-none">
                  <option value="Licitación Pública">Licitación Pública</option>
                  <option value="Licitación Privada">Licitación Privada</option>
                  <option value="Trato Directo">Trato Directo</option>
                  <option value="Servicio Spot">Servicio Spot (Ad-hoc)</option>
                </select>
              </div>
            </div>

            <span class="text-xs font-bold text-white uppercase tracking-wider block border-b border-white/5 pb-2 mt-4">Documentos Adjuntos</span>
            <div class="border border-dashed border-white/20 rounded-lg p-8 text-center bg-white/[0.02] cursor-pointer hover:bg-white/[0.04] transition-colors relative">
              <svg class="w-10 h-10 text-slate-500 mx-auto mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"></path></svg>
              <div class="text-xs font-semibold text-slate-300">Arrastra aquí las bases, planos de rigging o especificaciones</div>
              <div class="text-[10px] text-slate-500 mt-1">Formatos soportados: PDF, DOCX, XLSX, DWG</div>
              <input type="file" multiple class="absolute inset-0 w-full h-full opacity-0 cursor-pointer" @change="agregarArchivos" />
            </div>

            <div v-if="antecedentes.archivos.length > 0" class="space-y-2 mt-4">
              <div v-for="(archivo, idx) in antecedentes.archivos" :key="idx" class="flex flex-col gap-2 bg-[#0a0f1e] border border-white/10 p-2.5 rounded-lg">
                <div class="flex items-center justify-between">
                  <div class="flex items-center gap-3">
                    <svg class="w-5 h-5 text-amber-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"></path></svg>
                    <div>
                      <div class="text-xs font-semibold text-white">{{ archivo.nombre }}</div>
                      <div class="text-[9px] text-slate-500">{{ (archivo.tamano / 1024 / 1024).toFixed(2) }} MB | {{ archivo.fecha_subida || new Date().toLocaleDateString() }}</div>
                    </div>
                  </div>
                  <button @click="eliminarArchivo(idx)" class="text-slate-500 hover:text-red-400 p-1">
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path></svg>
                  </button>
                </div>
                <div class="mt-1">
                  <input type="text" v-model="archivo.comentario" placeholder="Agregar comentario sobre este archivo..." class="w-full bg-black/20 border border-white/5 rounded px-2 py-1 text-[10px] text-slate-300 outline-none focus:border-amber-500/50" />
                </div>
              </div>
            </div>
          </div>

          <!-- TAB 1: ESTRUCTURADOR -->
          <div v-if="activeTab === 'servicios'" class="h-full flex flex-col space-y-4">
            <div class="flex flex-wrap justify-between items-center gap-2">
              <div class="flex items-center gap-3">
                <span class="text-xs font-bold text-white uppercase tracking-wider">Líneas de Servicio a Cotizar</span>

                <!-- Switch sutil de Modo de Vista (solo si puedeUsarEstructuradorArbol) -->
                <div v-if="puedeUsarEstructuradorArbol" class="flex items-center bg-black/40 border border-white/10 rounded-lg p-0.5 text-[11px]">
                  <span class="text-[10px] text-slate-400 font-mono px-2">Vista:</span>
                  <button
                    type="button"
                    @click="setModoEstructurador('clasico')"
                    :class="modoEstructurador === 'clasico' ? 'bg-amber-500/20 text-amber-300 font-bold border border-amber-500/40 shadow-sm' : 'text-slate-400 hover:text-white border border-transparent'"
                    class="px-2.5 py-1 rounded transition-all cursor-pointer flex items-center gap-1"
                  >
                    <span>📋</span>
                    <span>Clásica</span>
                  </button>
                  <button
                    type="button"
                    @click="setModoEstructurador('arbol')"
                    :class="modoEstructurador === 'arbol' ? 'bg-indigo-500/20 text-indigo-300 font-bold border border-indigo-500/40 shadow-sm' : 'text-slate-400 hover:text-white border border-transparent'"
                    class="px-2.5 py-1 rounded transition-all cursor-pointer flex items-center gap-1"
                  >
                    <span>🌳</span>
                    <span>Árbol por Servicios (Beta)</span>
                  </button>
                </div>
              </div>

              <a
                :href="`${baseUrlDoc}tratamiento_riggers_y_prevencionistas_estructurador.html`"
                target="_blank"
                class="text-[10px] px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/40 font-bold no-underline flex items-center gap-1.5 transition-colors"
                title="Abrir especificación oficial: Tratamiento de Riggers y Prevencionistas en el Estructurador"
              >
                <span>📖 Tratamiento de Riggers y Prevencionistas en el Estructurador ↗</span>
              </a>
            </div>

            <!-- VISTA EN ÁRBOL POR LÍNEAS DE SERVICIO (REQ-1109) -->
            <div v-if="modoEstructurador === 'arbol' && puedeUsarEstructuradorArbol" class="space-y-3">
              <!-- Barra de Distancia Estimada para Operaciones en Modo Árbol -->
              <div class="flex flex-wrap items-center justify-between gap-3 bg-slate-900/60 border border-white/10 rounded-xl px-3.5 py-2">
                <div class="text-[11px] text-slate-300">
                  <span class="font-bold text-white uppercase tracking-wider text-[11px]">Estructuración en Árbol por Líneas de Servicio (Capa 1 + Capa 2)</span>
                  <p class="text-[10px] text-slate-400">Sincronización dual automática en memoria hacia la tabla plana para Operaciones e ITS.</p>
                </div>

                <div class="flex items-center gap-2 bg-[#050810] border rounded-lg px-2.5 py-1.5" :class="(!opportunity.distancia_km || opportunity.distancia_km <= 0) ? 'border-red-500/80 bg-red-500/10' : 'border-indigo-500/40'">
                  <label class="text-[10px] font-bold uppercase tracking-wider whitespace-nowrap" :class="(!opportunity.distancia_km || opportunity.distancia_km <= 0) ? 'text-red-300' : 'text-indigo-300'">
                    📍 Distancia Estimada Obra (Ida) <span class="text-red-400">*</span>:
                  </label>
                  <input
                    type="number"
                    v-model.number="opportunity.distancia_km"
                    :disabled="isBloqueadoComercial"
                    min="1"
                    placeholder="Ej: 15"
                    class="w-20 bg-[#0a0f1e] border border-white/15 rounded px-2 py-0.5 text-xs text-white font-mono font-bold text-right outline-none focus:border-amber-500"
                  />
                  <span class="text-[10px] text-slate-400 font-mono">km</span>
                </div>
              </div>

              <!-- Componente Árbol -->
              <EstructuradorArbolServicios
                ref="estructuradorArbolRef"
                v-model:lines="lines"
                v-model:servicios="serviciosArbol"
                :db-categories="dbCategories"
                :disabled="isBloqueadoComercial"
                :format-currency="formatCurrency"
                :format-input-miles="formatInputMiles"
              />
            </div>

            <!-- VISTA CLÁSICA PREEXISTENTE -->
            <template v-else>
            <!-- BARRA DE ESTRUCTURACIÓN COMERCIAL LIBRE -->
            <div class="rounded-xl border border-white/10 bg-slate-900/60 p-3">
              <div class="flex flex-wrap items-center justify-between gap-3">
                <div class="space-y-0.5 flex-1 min-w-[260px]">
                  <div class="flex flex-wrap items-center gap-2">
                    <span class="text-xs font-bold text-white uppercase tracking-wider">Estructuración Comercial de Servicios (Modalidad Autónoma)</span>
                  </div>
                  <p class="text-[11px] text-slate-400">
                    Configura libremente las líneas de servicio (horas de grúa, fletes de contrapesos o equipos, camiones complementarios, etc.). La definición de <strong>Política Urbana o Rural</strong> se realiza en la etapa de <strong>Verificación de Operaciones</strong>.
                  </p>
                </div>

                <!-- Input directo de Distancia Estimada a la Obra (Antecedente Obligatorio para Operaciones) -->
                <div class="flex flex-wrap items-center gap-3 ml-auto">
                  <div class="flex items-center gap-2 bg-[#050810] border rounded-lg px-2.5 py-1.5" :class="(!opportunity.distancia_km || opportunity.distancia_km <= 0) ? 'border-red-500/80 bg-red-500/10' : 'border-indigo-500/40'">
                    <label class="text-[10px] font-bold uppercase tracking-wider whitespace-nowrap" :class="(!opportunity.distancia_km || opportunity.distancia_km <= 0) ? 'text-red-300' : 'text-indigo-300'">
                      📍 Distancia Estimada Obra (Ida) <span class="text-red-400">*</span>:
                    </label>
                    <input
                      type="number"
                      v-model.number="opportunity.distancia_km"
                      :disabled="isBloqueadoComercial"
                      min="1"
                      placeholder="Ej: 15"
                      class="w-20 bg-[#0a0f1e] border border-white/15 rounded px-2 py-0.5 text-xs text-white font-mono font-bold text-right outline-none focus:border-amber-500"
                    />
                    <span class="text-[10px] text-slate-400 font-mono">km</span>
                  </div>

                  <button 
                    type="button" 
                    @click="agregarLinea"
                    :disabled="isBloqueadoComercial"
                    class="px-3.5 py-1.5 rounded-lg font-bold text-xs transition-all shadow flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-500 text-white cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
                  >
                    <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4"></path></svg>
                    <span>+ Agregar Línea</span>
                  </button>
                </div>
              </div>
            </div>
            
            <div class="flex-1 border border-white/5 rounded-lg bg-black/20 overflow-x-auto overflow-y-auto">
              <table class="w-full text-left text-xs min-w-[850px]">
                <thead>
                  <tr class="bg-white/5 border-b border-white/5 text-slate-400 font-bold uppercase text-[9px] tracking-wide">
                    <th class="p-2.5 min-w-[170px]">Categoría</th>
                    <th class="p-2.5 min-w-[140px]">Subcategoría</th>
                    <th class="p-2.5 min-w-[280px]">Descripción del Servicio *</th>
                    <th class="p-2.5 min-w-[130px]">Unidad de Cobro</th>
                    <th class="p-2.5 text-center min-w-[140px]">Cantidad(es)</th>
                    <th class="p-2.5 text-right min-w-[100px]">Valor Unitario</th>
                    <th class="p-2.5 text-right min-w-[110px]">Subtotal</th>
                    <th class="p-2.5 text-center min-w-[36px]"></th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-white/5">
                  <tr v-for="(line, idx) in lines" :key="idx" class="hover:bg-white/[0.02]">
                    <td class="p-2">
                      <select 
                        v-model="line.tipo" 
                        @change="onTipoChange(line)" 
                        class="bg-[#0a0f1e] border rounded px-2.5 py-1.5 text-xs text-white outline-none w-full transition-colors"
                        :class="!line.tipo ? 'border-red-500/80 bg-red-500/10 text-red-300' : 'border-white/10 focus:border-amber-500'"
                      >
                        <option value="" class="bg-[#0a0f1e] text-slate-300">-- Seleccionar Categoría * --</option>
                        <option v-for="cat in dbCategories" :key="cat.id_categoria" :value="cat.nombre_categoria" class="bg-[#0a0f1e] text-white">
                          {{ cat.nombre_categoria }}
                        </option>
                      </select>
                    </td>
                    <td class="p-2">
                      <select 
                        v-model="line.subcategoria" 
                        @change="onSubcategoriaChange(line)"
                        class="bg-[#0a0f1e] border rounded px-2.5 py-1.5 text-xs text-white outline-none w-full transition-colors"
                        :class="!line.subcategoria ? 'border-red-500/80 bg-red-500/10 text-red-300' : 'border-white/10 focus:border-amber-500'"
                      >
                        <option value="" class="bg-[#0a0f1e] text-slate-300">-- Seleccionar Subcategoría * --</option>
                        <option v-for="sub in getSubcategoriesForType(line.tipo, line)" :key="sub.id_subcategoria" :value="sub.nombre_subcategoria" class="bg-[#0a0f1e] text-white">
                          {{ sub.nombre_subcategoria }}
                        </option>
                      </select>
                    </td>
                    <td class="p-2">
                      <input 
                        type="text" 
                        v-model="line.descripcion" 
                        placeholder="Describa el servicio o faena (Obligatorio)..." 
                        class="w-full bg-[#0a0f1e] border rounded px-3 py-1.5 text-xs text-white placeholder-slate-500 focus:border-amber-500 outline-none transition-colors" 
                        :class="!line.descripcion ? 'border-amber-500/40 bg-amber-500/5' : 'border-white/10'"
                        :title="line.descripcion"
                        maxlength="250"
                      />
                    </td>
                    <td class="p-2">
                      <select 
                        v-model="line.unidad" 
                        @change="onUnidadChange(line)" 
                        class="bg-[#0a0f1e] border border-white/10 rounded px-2 py-1 text-xs text-white outline-none w-full transition-colors"
                      >
                        <template v-if="line.tipo === 'TRASLADOS'">
                          <option value="TRASLADO IDA" class="bg-[#0a0f1e] text-white">TRASLADO IDA</option>
                          <option value="TRASLADO RETORNO" class="bg-[#0a0f1e] text-white">TRASLADO RETORNO</option>
                          <option value="TRASLADO IDA/VUELTA" class="bg-[#0a0f1e] text-white">TRASLADO IDA/VUELTA</option>
                          <option v-if="line.unidad === 'Traslado'" value="Traslado" class="bg-[#0a0f1e] text-white">Traslado (Estándar)</option>
                        </template>
                        <template v-else>
                          <option value="Horas Diarias Minimas" class="bg-[#0a0f1e] text-white">Horas Diarias Minimas</option>
                          <option value="Horas Mes Minimas" class="bg-[#0a0f1e] text-white">Horas Mes Minimas</option>
                          <option value="Traslado" class="bg-[#0a0f1e] text-white">Traslado</option>
                          <option value="Valor Fijo" class="bg-[#0a0f1e] text-white">Valor Fijo</option>
                        </template>
                      </select>
                    </td>
                    <td class="p-2">
                      <!-- Horas Diarias Minimas: Días (1..30) y Horas (1..24) -->
                      <template v-if="line.unidad === 'Horas Diarias Minimas'">
                        <div class="flex items-center justify-center gap-1.5 bg-slate-900/50 p-1 rounded border border-white/5">
                          <div class="flex items-center gap-1">
                            <span class="text-[10px] text-slate-400 font-mono">Días:</span>
                            <input 
                              type="number" 
                              v-model.number="line.cantidad_dias" 
                              @input="line.cantidad = line.cantidad_dias"
                              min="1" 
                              max="30" 
                              class="w-12 bg-[#0a0f1e] border rounded px-1 py-1 text-center text-xs text-white font-mono"
                              :class="(line.cantidad_dias < 1 || line.cantidad_dias > 30) ? 'border-red-500 text-red-300' : 'border-white/10'"
                              title="Cantidad de Días (1 a 30)"
                            />
                          </div>
                          <div class="flex items-center gap-1">
                            <span class="text-[10px] text-amber-400 font-mono">Horas:</span>
                            <input 
                              type="number" 
                              v-model.number="line.cantidad_horas" 
                              @input="line.pisoMinimo = line.cantidad_horas"
                              min="1" 
                              max="24" 
                              step="0.5" 
                              class="w-14 bg-[#0a0f1e] border rounded px-1 py-1 text-center text-xs text-amber-300 font-mono"
                              :class="(line.cantidad_horas < 1 || line.cantidad_horas > 24) ? 'border-red-500 text-red-300' : 'border-amber-500/40'"
                              title="Cantidad de Horas (1 a 24)"
                            />
                          </div>
                        </div>
                      </template>
                      <!-- Horas Mes Minimas: Meses (>= 1) y Horas (> 1) -->
                      <template v-else-if="line.unidad === 'Horas Mes Minimas' || line.unidad === 'Horas Mensuales Minimas'">
                        <div class="flex items-center justify-center gap-1.5 bg-slate-900/50 p-1 rounded border border-white/5">
                          <div class="flex items-center gap-1">
                            <span class="text-[10px] text-slate-400 font-mono">Meses:</span>
                            <input 
                              type="number" 
                              v-model.number="line.cantidad_meses" 
                              @input="line.cantidad = line.cantidad_meses"
                              min="1" 
                              class="w-12 bg-[#0a0f1e] border rounded px-1 py-1 text-center text-xs text-white font-mono"
                              :class="line.cantidad_meses < 1 ? 'border-red-500 text-red-300' : 'border-white/10'"
                              title="Cantidad de Meses (>= 1)"
                            />
                          </div>
                          <div class="flex items-center gap-1">
                            <span class="text-[10px] text-amber-400 font-mono">Horas:</span>
                            <input 
                              type="number" 
                              v-model.number="line.cantidad_horas" 
                              @input="line.pisoMinimo = line.cantidad_horas"
                              min="2" 
                              class="w-16 bg-[#0a0f1e] border rounded px-1 py-1 text-center text-xs text-amber-300 font-mono"
                              :class="line.cantidad_horas <= 1 ? 'border-red-500 text-red-300' : 'border-amber-500/40'"
                              title="Cantidad de Horas (> 1)"
                            />
                          </div>
                        </div>
                      </template>
                      <!-- Valor Fijo / Traslado: Cobro Único (SPEC-128: Sin Cantidad) -->
                      <template v-else-if="line.unidad === 'Valor Fijo' || line.tipo === 'TRASLADOS' || String(line.unidad || '').startsWith('TRASLADO')">
                        <div class="flex items-center justify-center gap-1 bg-slate-900/50 px-2 py-1.5 rounded border border-white/5">
                          <span class="text-[10px] text-amber-400 font-mono font-bold uppercase">Cobro Único</span>
                        </div>
                      </template>
                      <!-- Cantidad (>= 1) -->
                      <template v-else>
                        <div class="flex items-center justify-center gap-1 bg-slate-900/50 p-1 rounded border border-white/5">
                          <span class="text-[10px] text-slate-400 font-mono">Cantidad:</span>
                          <input 
                            type="number" 
                            v-model.number="line.cantidad" 
                            min="1" 
                            class="w-16 bg-[#0a0f1e] border rounded px-1 py-1 text-center text-xs text-white font-mono"
                            :class="line.cantidad < 1 ? 'border-red-500 text-red-300' : 'border-white/10'"
                            title="Cantidad (>= 1)"
                          />
                        </div>
                      </template>
                    </td>
                    <td class="p-2">
                      <div class="relative flex items-center">
                        <span class="absolute left-2 text-slate-500 text-xs font-mono select-none pointer-events-none">$</span>
                        <input 
                          type="text" 
                          :value="formatInputMiles(line.valorUnitario)" 
                          @input="onValorUnitarioInput($event, line)" 
                          placeholder="0" 
                          class="w-full bg-[#0a0f1e] border border-white/10 focus:border-amber-500 rounded pl-5 pr-2 py-1.5 text-right text-xs sm:text-sm text-amber-300 font-mono font-bold tracking-wide outline-none transition-colors" 
                        />
                      </div>
                    </td>
                    <td class="p-2 text-right font-bold text-amber-500 font-mono">
                      {{ formatCurrency(calcularSubtotalLinea(line)) }}
                    </td>
                    <td class="p-2 text-center">
                      <button @click="eliminarLinea(idx)" class="text-slate-500 hover:text-red-400">
                        <svg class="w-4 h-4 inline-block" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg>
                      </button>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            </template>

            <!-- REQ-1103 & V2_3_INDICADORES: CONDICIÓN DEL SERVICIO Y TABLA DE 3 INDICADORES (TRASLADO, ALIMENTACIÓN, ALOJAMIENTO) -->
            <div class="mt-3 bg-[#0a0f1e]/90 border rounded-xl p-3.5 space-y-3 transition-colors" :class="(!comercial.condicion_servicio || !comercial.pensiones.traslado_costeado || !comercial.pensiones.alimentacion_costeado || !comercial.pensiones.alojamiento_costeado) ? 'border-red-500/50' : 'border-white/10'">
              <div class="flex flex-wrap items-center justify-between gap-3 border-b border-white/5 pb-2.5">
                <div>
                  <label class="block text-[11px] font-bold text-white uppercase tracking-wider">
                    1. Condición del Servicio <span class="text-red-400">*</span>
                  </label>
                  <span class="text-[10px] text-slate-400">Seleccione obligatoriamente si el servicio es Programado o A Disponibilidad</span>
                </div>
                <div class="flex flex-wrap items-center gap-3 p-2 rounded-lg border transition-colors" :class="!comercial.condicion_servicio ? 'border-red-500/80 bg-red-500/10' : 'border-white/10 bg-[#050810]'">
                  <label
                    class="flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs cursor-pointer font-bold transition-all"
                    :class="comercial.condicion_servicio === 'programado' ? 'bg-amber-500/20 border-amber-400 text-amber-300' : 'border-transparent text-slate-300'"
                  >
                    <input type="radio" v-model="comercial.condicion_servicio" value="programado" class="accent-amber-500" />
                    <span>{{ comercial.condicion_servicio === 'programado' ? '✓ ' : '' }}Programado (Reservamos equipo a todo evento)</span>
                  </label>
                  <label
                    class="flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs cursor-pointer font-bold transition-all"
                    :class="comercial.condicion_servicio === 'disponibilidad' ? 'bg-amber-500/20 border-amber-400 text-amber-300' : 'border-transparent text-slate-300'"
                  >
                    <input type="radio" v-model="comercial.condicion_servicio" value="disponibilidad" class="accent-amber-500" />
                    <span>{{ comercial.condicion_servicio === 'disponibilidad' ? '✓ ' : '' }}A Disponibilidad (Sujeto a disponibilidad)</span>
                  </label>
                  <span v-if="!comercial.condicion_servicio" class="text-[10px] font-bold text-red-400">⚠️ Obligatorio</span>
                </div>
              </div>

              <div class="space-y-2">
                <div class="flex flex-wrap justify-between items-center gap-2">
                  <span class="text-[11px] font-bold text-amber-400 uppercase tracking-wider">
                    2. Indicadores de Traslado, Alimentación y Alojamiento <span class="text-red-400">*</span> (Obligatorio definir responsable)
                  </span>
                  <span class="text-[10px] text-slate-400">Defina quién asume cada ítem antes de generar la cotización</span>
                </div>
                <div v-if="esPensionesLegacy" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                  <div class="bg-[#050810] p-2 rounded border transition-colors space-y-1" :class="!comercial.pensiones.traslado_costeado ? 'border-red-500/80 bg-red-500/10' : 'border-white/10'">
                    <label class="block text-[10px] text-slate-300 font-bold uppercase truncate">Traslado <span class="text-red-400">*</span></label>
                    <select v-model="comercial.pensiones.traslado_costeado" class="w-full bg-[#0a0f1e] border rounded px-2 py-1.5 text-[11px] outline-none transition-colors" :class="!comercial.pensiones.traslado_costeado ? 'border-red-500/80 text-red-300' : 'border-white/10 text-white focus:border-amber-500'">
                      <option value="" disabled>-- Seleccionar --</option>
                      <option value="CLIENTE">Costeado por Cliente</option>
                      <option value="SAN_PABLO">Costeado por San Pablo</option>
                    </select>
                  </div>
                  <div class="bg-[#050810] p-2 rounded border transition-colors space-y-1" :class="!comercial.pensiones.desayuno_costeado ? 'border-red-500/80 bg-red-500/10' : 'border-white/10'">
                    <label class="block text-[10px] text-slate-300 font-bold uppercase truncate">Desayuno <span class="text-red-400">*</span></label>
                    <select v-model="comercial.pensiones.desayuno_costeado" class="w-full bg-[#0a0f1e] border rounded px-2 py-1.5 text-[11px] outline-none transition-colors" :class="!comercial.pensiones.desayuno_costeado ? 'border-red-500/80 text-red-300' : 'border-white/10 text-white focus:border-amber-500'">
                      <option value="" disabled>-- Seleccionar --</option>
                      <option value="CLIENTE">Costeado por Cliente</option>
                      <option value="SAN_PABLO">Costeado por San Pablo</option>
                    </select>
                  </div>
                  <div class="bg-[#050810] p-2 rounded border transition-colors space-y-1" :class="!comercial.pensiones.almuerzo_costeado ? 'border-red-500/80 bg-red-500/10' : 'border-white/10'">
                    <label class="block text-[10px] text-slate-300 font-bold uppercase truncate">Almuerzo <span class="text-red-400">*</span></label>
                    <select v-model="comercial.pensiones.almuerzo_costeado" class="w-full bg-[#0a0f1e] border rounded px-2 py-1.5 text-[11px] outline-none transition-colors" :class="!comercial.pensiones.almuerzo_costeado ? 'border-red-500/80 text-red-300' : 'border-white/10 text-white focus:border-amber-500'">
                      <option value="" disabled>-- Seleccionar --</option>
                      <option value="CLIENTE">Costeado por Cliente</option>
                      <option value="SAN_PABLO">Costeado por San Pablo</option>
                    </select>
                  </div>
                  <div class="bg-[#050810] p-2 rounded border transition-colors space-y-1" :class="!comercial.pensiones.cena_costeado ? 'border-red-500/80 bg-red-500/10' : 'border-white/10'">
                    <label class="block text-[10px] text-slate-300 font-bold uppercase truncate">Cena <span class="text-red-400">*</span></label>
                    <select v-model="comercial.pensiones.cena_costeado" class="w-full bg-[#0a0f1e] border rounded px-2 py-1.5 text-[11px] outline-none transition-colors" :class="!comercial.pensiones.cena_costeado ? 'border-red-500/80 text-red-300' : 'border-white/10 text-white focus:border-amber-500'">
                      <option value="" disabled>-- Seleccionar --</option>
                      <option value="CLIENTE">Costeado por Cliente</option>
                      <option value="SAN_PABLO">Costeado por San Pablo</option>
                    </select>
                  </div>
                  <div class="bg-[#050810] p-2 rounded border transition-colors space-y-1" :class="!comercial.pensiones.alojamiento_costeado ? 'border-red-500/80 bg-red-500/10' : 'border-white/10'">
                    <label class="block text-[10px] text-slate-300 font-bold uppercase truncate">Alojamiento <span class="text-red-400">*</span></label>
                    <select v-model="comercial.pensiones.alojamiento_costeado" class="w-full bg-[#0a0f1e] border rounded px-2 py-1.5 text-[11px] outline-none transition-colors" :class="!comercial.pensiones.alojamiento_costeado ? 'border-red-500/80 text-red-300' : 'border-white/10 text-white focus:border-amber-500'">
                      <option value="" disabled>-- Seleccionar --</option>
                      <option value="CLIENTE">Costeado por Cliente</option>
                      <option value="SAN_PABLO">Costeado por San Pablo</option>
                    </select>
                  </div>
                </div>
                <div v-else class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div class="bg-[#050810] p-2 rounded border transition-colors space-y-1" :class="!comercial.pensiones.traslado_costeado ? 'border-red-500/80 bg-red-500/10' : 'border-white/10'">
                    <label class="block text-[10px] text-slate-300 font-bold uppercase truncate">Traslado <span class="text-red-400">*</span></label>
                    <select v-model="comercial.pensiones.traslado_costeado" class="w-full bg-[#0a0f1e] border rounded px-2 py-1.5 text-[11px] outline-none transition-colors" :class="!comercial.pensiones.traslado_costeado ? 'border-red-500/80 text-red-300' : 'border-white/10 text-white focus:border-amber-500'">
                      <option value="" disabled>-- Seleccionar --</option>
                      <option value="CLIENTE">Costeado por Cliente</option>
                      <option value="SAN_PABLO">Costeado por San Pablo</option>
                    </select>
                  </div>
                  <div class="bg-[#050810] p-2 rounded border transition-colors space-y-1" :class="!comercial.pensiones.alimentacion_costeado ? 'border-red-500/80 bg-red-500/10' : 'border-white/10'">
                    <label class="block text-[10px] text-slate-300 font-bold uppercase truncate">Alimentación <span class="text-red-400">*</span></label>
                    <select v-model="comercial.pensiones.alimentacion_costeado" @change="sincronizarAlimentacionPensiones" class="w-full bg-[#0a0f1e] border rounded px-2 py-1.5 text-[11px] outline-none transition-colors" :class="!comercial.pensiones.alimentacion_costeado ? 'border-red-500/80 text-red-300' : 'border-white/10 text-white focus:border-amber-500'">
                      <option value="" disabled>-- Seleccionar --</option>
                      <option value="CLIENTE">Costeado por Cliente</option>
                      <option value="SAN_PABLO">Costeado por San Pablo</option>
                    </select>
                  </div>
                  <div class="bg-[#050810] p-2 rounded border transition-colors space-y-1" :class="!comercial.pensiones.alojamiento_costeado ? 'border-red-500/80 bg-red-500/10' : 'border-white/10'">
                    <label class="block text-[10px] text-slate-300 font-bold uppercase truncate">Alojamiento <span class="text-red-400">*</span></label>
                    <select v-model="comercial.pensiones.alojamiento_costeado" class="w-full bg-[#0a0f1e] border rounded px-2 py-1.5 text-[11px] outline-none transition-colors" :class="!comercial.pensiones.alojamiento_costeado ? 'border-red-500/80 text-red-300' : 'border-white/10 text-white focus:border-amber-500'">
                      <option value="" disabled>-- Seleccionar --</option>
                      <option value="CLIENTE">Costeado por Cliente</option>
                      <option value="SAN_PABLO">Costeado por San Pablo</option>
                    </select>
                  </div>
                </div>
              </div>
            </div>

            <!-- CONDICIONES Y ACUERDOS COMERCIALES (DEBAJO DEL ESTRUCTURADOR) -->
            <div class="mt-3 bg-[#0a0f1e]/80 border border-white/10 rounded-xl p-3.5 space-y-3">
              <div class="flex flex-wrap items-center justify-between gap-2 border-b border-white/5 pb-2">
                <div class="flex flex-wrap items-center gap-2">
                  <span class="text-sm">📋</span>
                  <label class="block text-[11px] text-white font-bold uppercase tracking-wider">
                    Condiciones y Acuerdos Comerciales de la Cotización
                  </label>
                  <div class="flex items-center gap-1.5">
                    <span 
                      class="text-[9px] font-bold px-2 py-0.5 rounded border transition-colors"
                      :class="categoriasDetectadas.gruas ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30' : 'bg-slate-800/40 text-slate-500 border-white/5'"
                    >
                      {{ categoriasDetectadas.gruas ? '✓ GRÚAS / CAMIONES PLUMA' : 'GRÚAS / PLUMAS' }}
                    </span>
                    <span 
                      class="text-[9px] font-bold px-2 py-0.5 rounded border transition-colors"
                      :class="categoriasDetectadas.traslados ? 'bg-amber-500/10 text-amber-400 border-amber-500/30' : 'bg-slate-800/40 text-slate-500 border-white/5'"
                    >
                      {{ categoriasDetectadas.traslados ? '✓ TRASLADOS' : 'TRASLADOS' }}
                    </span>
                    <span 
                      class="text-[9px] font-bold px-2 py-0.5 rounded border transition-colors"
                      :class="categoriasDetectadas.plataformas ? 'bg-cyan-500/10 text-cyan-400 border-cyan-500/30' : 'bg-slate-800/40 text-slate-500 border-white/5'"
                    >
                      {{ categoriasDetectadas.plataformas ? '✓ PLATAFORMAS' : 'PLATAFORMAS' }}
                    </span>
                  </div>
                </div>

                <div class="flex items-center gap-3">
                  <div class="flex items-center gap-1.5 bg-black/40 border border-white/10 px-2 py-1 rounded">
                    <span class="text-[10px] text-slate-400 font-semibold">Validez de Oferta:</span>
                    <input 
                      type="number" 
                      v-model.number="comercial.validez_dias" 
                      min="1" 
                      class="w-12 bg-transparent text-center text-xs text-amber-300 font-mono font-bold outline-none border-b border-amber-500/40" 
                    />
                    <span class="text-[10px] text-slate-400">días hábiles</span>
                  </div>
                  <button 
                    type="button" 
                    @click="regenerarCondicionesTexto" 
                    class="text-[10px] font-bold text-amber-400 hover:text-amber-300 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 px-2.5 py-1 rounded transition-colors flex items-center gap-1 cursor-pointer"
                    title="Reconstruir texto con las cláusulas oficiales según los servicios presentes en el estructurador"
                  >
                    <span>🔄 Regenerar Acuerdos</span>
                  </button>
                </div>
              </div>

              <textarea 
                v-model="comercial.condiciones_texto_pdf" 
                rows="8" 
                placeholder="Ingrese o ajuste los acuerdos comerciales y condiciones que aparecerán en la propuesta comercial..." 
                class="w-full bg-[#050810] border border-white/10 rounded p-2.5 text-xs text-white outline-none resize-y font-mono leading-relaxed focus:border-amber-500/50"
              ></textarea>
              <div class="flex justify-between items-center text-[9px] text-slate-500">
                <span>* Texto oficial de Arriendos San Pablo inyectado automáticamente según los servicios cotizados. Editable antes de emitir la cotización.</span>
                <span class="text-amber-400/80 font-mono font-bold">{{ comercial.condiciones_texto_pdf?.length || 0 }} caracteres</span>
              </div>
            </div>
          </div>

          <!-- TAB 1: SITE VISIT & VIABILIDAD (DATOS GENERALES) -->
          <div v-if="activeTab === 'terreno'" class="space-y-4">
            <span class="text-xs font-bold text-white uppercase tracking-wider block border-b border-white/5 pb-2">Datos Servicio & Visita</span>
            
            <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <!-- Columna Izquierda: Atributos y Visita -->
              <div class="space-y-4">
                <div class="grid grid-cols-2 gap-4">
                  <div class="col-span-2">
                    <label class="block text-[10px] text-slate-400 font-semibold mb-1">
                      Nombre de la Obra <span class="text-red-400">*</span>:
                    </label>
                    <input 
                      type="text" 
                      v-model="siteVisit.obra_nombre" 
                      placeholder="Ej: Celulosa Laja Reactor" 
                      autocomplete="off"
                      class="w-full bg-[#0a0f1e] border rounded px-2.5 py-1.5 text-xs text-white outline-none transition-colors" 
                      :class="!siteVisit.obra_nombre ? 'border-red-500/80 bg-red-500/10 text-red-300' : 'border-white/10 focus:border-amber-500'"
                    />
                  </div>
                  <div class="col-span-2">
                    <label class="block text-[10px] text-slate-400 font-semibold mb-1">
                      Dirección de la Obra <span class="text-red-400">*</span>:
                    </label>
                    <input 
                      type="text" 
                      v-model="siteVisit.obra_direccion" 
                      placeholder="Ej: Av. Industrial 450"
                      autocomplete="off"
                      class="w-full bg-[#0a0f1e] border rounded px-2.5 py-1.5 text-xs text-white outline-none transition-colors" 
                      :class="!siteVisit.obra_direccion ? 'border-red-500/80 bg-red-500/10 text-red-300' : 'border-white/10 focus:border-amber-500'"
                    />
                  </div>
                  <div>
                    <label class="block text-[10px] text-slate-400 font-semibold mb-1">
                      Ciudad de la Obra <span class="text-red-400">*</span>:
                    </label>
                    <input 
                      type="text" 
                      v-model="siteVisit.obra_ciudad" 
                      placeholder="Ej: Concepción"
                      autocomplete="off"
                      class="w-full bg-[#0a0f1e] border rounded px-2.5 py-1.5 text-xs text-white outline-none transition-colors" 
                      :class="!siteVisit.obra_ciudad ? 'border-red-500/80 bg-red-500/10 text-red-300' : 'border-white/10 focus:border-amber-500'"
                    />
                  </div>
                  <div>
                    <label class="block text-[10px] text-slate-400 font-semibold mb-1">
                      Distancia Estimada a la Obra (km ida) <span class="text-red-400">*</span>:
                    </label>
                    <div class="relative">
                      <input 
                        type="number" 
                        v-model.number="opportunity.distancia_km" 
                        min="1"
                        placeholder="Ej: 15 km (ida desde base)"
                        class="w-full bg-[#0a0f1e] border rounded px-2.5 py-1.5 text-xs text-white font-mono outline-none transition-colors" 
                        :class="(!opportunity.distancia_km || opportunity.distancia_km <= 0) ? 'border-red-500/80 bg-red-500/10 text-red-300' : 'border-white/10 focus:border-amber-500'"
                      />
                      <span class="absolute right-2.5 top-1.5 text-[10px] text-slate-400 font-mono pointer-events-none">km ida</span>
                    </div>
                  </div>
                  <!-- Horarios de Inicio y Término Obligatorios del Servicio -->
                  <div>
                    <label class="block text-[10px] font-bold text-amber-400 uppercase tracking-wider mb-1">
                      Fecha/Hora Inicio Servicio <span class="text-red-400">*</span>:
                    </label>
                    <input 
                      type="datetime-local" 
                      v-model="siteVisit.fecha_hora_inicio" 
                      class="w-full bg-[#0a0f1e] border rounded px-2.5 py-1.5 text-xs text-white outline-none transition-colors" 
                      :class="!siteVisit.fecha_hora_inicio ? 'border-red-500/80 bg-red-500/10 text-red-300' : 'border-amber-500/40 focus:border-amber-400'"
                    />
                  </div>
                  <div>
                    <label class="block text-[10px] font-bold text-amber-400 uppercase tracking-wider mb-1">
                      Fecha/Hora Término Servicio <span class="text-red-400">*</span>:
                    </label>
                    <input 
                      type="datetime-local" 
                      v-model="siteVisit.fecha_hora_termino" 
                      class="w-full bg-[#0a0f1e] border rounded px-2.5 py-1.5 text-xs text-white outline-none transition-colors" 
                      :class="!siteVisit.fecha_hora_termino ? 'border-red-500/80 bg-red-500/10 text-red-300' : 'border-amber-500/40 focus:border-amber-400'"
                    />
                  </div>
                  <div>
                    <label class="block text-[10px] text-slate-400 font-semibold mb-1">
                      Tipo de Carga
                      <span v-if="hasDiff('tipo_carga')" class="line-through text-red-400 font-mono text-[10px] bg-red-500/10 px-1 py-0.5 rounded border border-red-500/20 ml-2">Original: {{ snapshotComercial.tipo_carga }}</span>
                    </label>
                    <input type="text" v-model="siteVisit.tipo_carga" placeholder="Estructura metálica..." class="w-full bg-[#0a0f1e] border rounded px-2.5 py-1.5 text-xs text-white" :class="hasDiff('tipo_carga') ? 'border-red-500/60 bg-red-500/5' : 'border-white/10'" />
                  </div>
                  <div>
                    <label class="block text-[10px] text-slate-400 font-semibold mb-1">
                      Peso de Carga (Ton/Kg)
                      <span v-if="hasDiff('peso_carga')" class="line-through text-red-400 font-mono text-[10px] bg-red-500/10 px-1 py-0.5 rounded border border-red-500/20 ml-2">Original: {{ snapshotComercial.peso_carga }}</span>
                    </label>
                    <input type="text" v-model="siteVisit.peso_carga" placeholder="45 Ton" class="w-full bg-[#0a0f1e] border rounded px-2.5 py-1.5 text-xs text-white" :class="hasDiff('peso_carga') ? 'border-red-500/60 bg-red-500/5' : 'border-white/10'" />
                  </div>

                  <!-- PUNTO 2: DIMENSIONES DE CARGA (3 COLUMNAS + CÁLCULO REACTIVO EN VIVO) -->
                  <div class="col-span-2 bg-[#0a0f1e]/80 border border-white/10 p-3 rounded-lg space-y-2">
                    <div class="flex justify-between items-center">
                      <label class="block text-[10px] text-amber-400 font-bold uppercase tracking-wider">Dimensiones de la Carga</label>
                      <span class="text-[11px] font-bold font-mono px-2 py-0.5 rounded border transition-colors" :class="volumenCalculado > 0 ? 'text-amber-400 bg-amber-500/10 border-amber-500/30' : 'text-slate-500 bg-white/5 border-white/10'">
                        📦 Volumen Calculado: {{ volumenCalculado > 0 ? volumenCalculado.toFixed(2) : '0.00' }} m³
                      </span>
                    </div>
                    <div class="grid grid-cols-3 gap-3">
                      <div>
                        <label class="block text-[9px] text-slate-400 font-semibold mb-1">Largo (m):</label>
                        <input 
                          type="number" 
                          step="0.01" 
                          min="0" 
                          v-model.number="siteVisit.dimensiones.largo" 
                          placeholder="0.00" 
                          class="w-full bg-[#050810] border border-white/10 focus:border-amber-500 rounded px-2.5 py-1.5 text-xs text-white text-center font-mono outline-none transition-colors" 
                        />
                      </div>
                      <div>
                        <label class="block text-[9px] text-slate-400 font-semibold mb-1">Ancho (m):</label>
                        <input 
                          type="number" 
                          step="0.01" 
                          min="0" 
                          v-model.number="siteVisit.dimensiones.ancho" 
                          placeholder="0.00" 
                          class="w-full bg-[#050810] border border-white/10 focus:border-amber-500 rounded px-2.5 py-1.5 text-xs text-white text-center font-mono outline-none transition-colors" 
                        />
                      </div>
                      <div>
                        <label class="block text-[9px] text-slate-400 font-semibold mb-1">Alto (m):</label>
                        <input 
                          type="number" 
                          step="0.01" 
                          min="0" 
                          v-model.number="siteVisit.dimensiones.alto" 
                          placeholder="0.00" 
                          class="w-full bg-[#050810] border border-white/10 focus:border-amber-500 rounded px-2.5 py-1.5 text-xs text-white text-center font-mono outline-none transition-colors" 
                        />
                      </div>
                    </div>
                  </div>

                  <div class="grid grid-cols-2 gap-2">
                    <div>
                      <label class="block text-[10px] text-slate-400 font-semibold mb-1">
                        Radios (m)
                        <span v-if="hasDiff('radios_trabajo')" class="line-through text-red-400 font-mono text-[10px] bg-red-500/10 px-1 py-0.5 rounded border border-red-500/20 ml-2">Original: {{ snapshotComercial.radios_trabajo }}</span>
                      </label>
                      <input type="text" v-model="siteVisit.radios_trabajo" placeholder="18m" class="w-full bg-[#0a0f1e] border rounded px-2.5 py-1.5 text-xs text-white" :class="hasDiff('radios_trabajo') ? 'border-red-500/60 bg-red-500/5' : 'border-white/10'" />
                    </div>
                    <div>
                      <label class="block text-[10px] text-slate-400 font-semibold mb-1">
                        Alturas (m)
                        <span v-if="hasDiff('alturas_trabajo')" class="line-through text-red-400 font-mono text-[10px] bg-red-500/10 px-1 py-0.5 rounded border border-red-500/20 ml-2">Original: {{ snapshotComercial.alturas_trabajo }}</span>
                      </label>
                      <input type="text" v-model="siteVisit.alturas_trabajo" placeholder="22m" class="w-full bg-[#0a0f1e] border rounded px-2.5 py-1.5 text-xs text-white" :class="hasDiff('alturas_trabajo') ? 'border-red-500/60 bg-red-500/5' : 'border-white/10'" />
                    </div>
                  </div>
                  <div class="col-span-2">
                    <label class="block text-[10px] text-slate-400 font-semibold mb-1">
                      Detalle del Servicio a realizar <span class="text-red-400">*</span>:
                    </label>
                    <textarea
                      v-model="siteVisit.detalle_servicio"
                      @input="opportunity.descripcion = siteVisit.detalle_servicio"
                      rows="3"
                      placeholder="Describa la maniobra, viáticos, autorización de Uber, horas dobles u observaciones operativas..."
                      class="w-full bg-[#0a0f1e] border rounded-lg p-2.5 text-xs text-white outline-none resize-none transition-colors"
                      :class="(!siteVisit.detalle_servicio && !opportunity.descripcion) ? 'border-red-500/80 bg-red-500/10 text-red-300' : 'border-white/10 focus:border-amber-500'"
                    ></textarea>
                    <p class="mt-1 text-[10px] text-amber-400/95 bg-amber-500/10 border border-amber-500/30 rounded px-2 py-1 leading-snug">
                      ⚠️ <strong>Campo obligatorio:</strong> Esta descripción se sincroniza con Preventa y se reflejará directamente en la <strong>Orden de Trabajo (OT)</strong> para el operador.
                    </p>
                  </div>
                </div>

                <!-- PUNTO 3A: PRECARGA Y TOGGLE VISITA TÉCNICA A TERRENO -->
                <div class="bg-amber-500/10 border border-amber-500/30 p-3 rounded-xl flex items-center justify-between mt-4">
                  <label class="flex items-center gap-3 cursor-pointer select-none">
                    <input 
                      type="checkbox" 
                      v-model="siteVisit.visita_terreno" 
                      @change="onToggleRequiereVisita" 
                      class="w-4 h-4 rounded text-amber-500 bg-slate-900 border-white/20 cursor-pointer focus:ring-amber-500" 
                    />
                    <div>
                      <span class="text-xs font-black text-amber-400 uppercase tracking-wider block">
                        📍 Requiere Visita Técnica a Terreno
                      </span>
                      <span class="text-[10px] text-slate-300">
                        Marcar para solicitar la inspección técnica previa en obra por un especialista.
                      </span>
                    </div>
                  </label>
                  <span v-if="siteVisit.visita_terreno" class="text-[10px] bg-amber-500 text-slate-950 px-2.5 py-0.5 rounded font-black uppercase tracking-wider shadow">
                    Activada
                  </span>
                  <span v-else class="text-[10px] text-slate-500 font-mono">
                    No Solicitada
                  </span>
                </div>

                <!-- Programación de Visitas Técnica -->
                <div class="bg-white/[0.02] border border-white/5 p-4 rounded-xl space-y-3 mt-4">
                  <div>
                    <div class="text-xs font-bold text-white uppercase tracking-wider">Flujo Asignación de Visita</div>
                    <p class="text-[10px] text-slate-400 mt-0.5">Solicita la asignación de un especialista para evaluar en terreno.</p>
                  </div>
                  <div>
                    <label class="block text-[10px] text-slate-400 font-semibold mb-1">Coordinador a Notificar</label>
                    <select v-model="emailCoordinadorSeleccionado" class="w-full bg-[#0a0f1e] border border-white/10 rounded px-2.5 py-1.5 text-xs text-white outline-none focus:border-amber-500 transition-colors">
                      <option value="" disabled class="bg-[#0a0f1e] text-white">-- Seleccionar Coordinador --</option>
                      <option v-for="u in coordinadoresVisita" :key="u.id_user" :value="u.email || u.correo || u.username" class="bg-[#0a0f1e] text-white">
                        {{ u.nombre_user || u.name_user || u.username }} ({{ u.email || u.correo || u.username }})
                      </option>
                    </select>
                  </div>

                  <!-- Datos de Contacto en Terreno -->
                  <div class="grid grid-cols-1 md:grid-cols-3 gap-2.5 pt-1">
                    <div>
                      <label class="block text-[10px] text-slate-400 font-semibold mb-1">Contacto en Terreno</label>
                      <input 
                        v-model="siteVisit.contacto_terreno_nombre" 
                        type="text" 
                        placeholder="Ej: Juan Pérez" 
                        class="w-full bg-[#0a0f1e] border border-white/10 rounded px-2.5 py-1.5 text-xs text-white outline-none focus:border-amber-500 transition-colors"
                      />
                    </div>
                    <div>
                      <label class="block text-[10px] text-slate-400 font-semibold mb-1">N° Teléfono Contacto</label>
                      <input 
                        v-model="siteVisit.contacto_terreno_telefono" 
                        type="text" 
                        placeholder="Ej: +56 9 1234 5678" 
                        class="w-full bg-[#0a0f1e] border border-white/10 rounded px-2.5 py-1.5 text-xs text-white outline-none focus:border-amber-500 transition-colors"
                      />
                    </div>
                    <div>
                      <label class="block text-[10px] text-slate-400 font-semibold mb-1">Correo Electrónico Contacto</label>
                      <input 
                        v-model="siteVisit.contacto_terreno_email" 
                        type="email" 
                        placeholder="Ej: contacto@cliente.cl" 
                        class="w-full bg-[#0a0f1e] border border-white/10 rounded px-2.5 py-1.5 text-xs text-white outline-none focus:border-amber-500 transition-colors"
                      />
                    </div>
                  </div>

                  <!-- Fecha y Hora Planificada / Sugerida de la Visita -->
                  <div class="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-1">
                    <div>
                      <label class="block text-[10px] text-amber-400 font-semibold mb-1 flex items-center gap-1">
                        <span>📅 Fecha Sugerida de Visita</span>
                      </label>
                      <input 
                        v-model="siteVisit.fecha_visita_plan" 
                        type="date" 
                        class="w-full bg-[#0a0f1e] border border-amber-500/40 rounded px-2.5 py-1.5 text-xs text-white outline-none focus:border-amber-400 transition-colors"
                      />
                    </div>
                    <div>
                      <label class="block text-[10px] text-amber-400 font-semibold mb-1 flex items-center gap-1">
                        <span>⏰ Hora Sugerida de Visita</span>
                      </label>
                      <input 
                        v-model="siteVisit.hora_visita_plan" 
                        type="time" 
                        class="w-full bg-[#0a0f1e] border border-amber-500/40 rounded px-2.5 py-1.5 text-xs text-white outline-none focus:border-amber-400 transition-colors"
                      />
                    </div>
                  </div>
                  <div class="flex justify-start pt-2">
                    <button 
                      type="button"
                      :disabled="cargandoVisita || !emailCoordinadorSeleccionado"
                      @click="solicitarAsignacionVisita" 
                      class="py-2 px-4 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-lg text-[10px] font-black uppercase tracking-widest transition-all shadow-lg shadow-amber-500/20 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1.5"
                    >
                      <svg v-if="!cargandoVisita" class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"></path></svg>
                      <span v-if="!cargandoVisita">Solicitar Asignación de Visita</span>
                      <span v-else>Solicitando...</span>
                    </button>
                  </div>
                  <div v-if="estadoAsignacion" class="bg-blue-500/10 border border-blue-500/20 rounded-lg p-2 text-xs font-bold text-blue-300 mt-2 flex justify-center items-center">
                    <span>{{ estadoAsignacion }}</span>
                  </div>
                  
                  <div v-if="visitasDelProyecto.length > 0" class="bg-indigo-500/10 border border-indigo-500/20 rounded-lg p-2 text-xs mt-2 space-y-1">
                    <div class="font-bold text-[10px] text-indigo-400 uppercase mb-1">Visitas del Proyecto</div>
                    <div v-for="v in visitasDelProyecto" :key="v.id_survey" class="flex justify-between items-center bg-black/40 p-1.5 rounded text-indigo-200">
                      <div class="flex flex-col">
                        <div class="flex items-center gap-1.5">
                          <span class="font-bold">Visita #{{ v.id_survey }}</span>
                          <span 
                            class="text-[9px] px-1.5 py-0.2 rounded font-bold uppercase"
                            :class="v.estado_srv === 'APROBADO' || v.estado_srv === 'VERIFICACION' ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' : (v.estado_srv === 'En Ejecución' || v.estado_srv === 'En Proceso' ? 'bg-blue-500/20 text-blue-300 border border-blue-500/30' : 'bg-amber-500/20 text-amber-300 border border-amber-500/30')"
                          >
                            {{ v.estado_srv || 'PLANIFICADO' }}
                          </span>
                        </div>
                        <span class="text-[9px] opacity-70">{{ siteVisit.obra_nombre || opportunity.nombre_proyecto || v.body_exec?.nombre_obra || v.body_exec?.obra_nombre || 'Visita a Terreno' }}</span>
                      </div>
                      <div class="flex gap-2 items-center">
                        <span class="text-[10px] text-slate-400 font-mono">{{ v.fecha_plan_ini ? new Date(v.fecha_plan_ini).toLocaleDateString() : 'S/F' }}</span>
                        <!-- Si está en ejecución, en proceso, verificación o aprobado: Ver Web -->
                        <a 
                          v-if="v.estado_srv === 'En Ejecución' || v.estado_srv === 'En Proceso' || v.estado_srv === 'VERIFICACION' || v.estado_srv === 'APROBADO'"
                          :href="getSurveyReportUrl(v.id_survey)" 
                          target="_blank" 
                          class="bg-amber-500/20 hover:bg-amber-500/40 text-amber-300 font-bold px-2 py-1 text-[10px] rounded transition-colors no-underline" 
                          title="Visualizar detalles de la visita en Web"
                        >
                          🌐 Ver Web
                        </a>
                        <!-- Si está en verificación o aprobado: PDF Informe -->
                        <a 
                          v-if="v.estado_srv === 'VERIFICACION' || v.estado_srv === 'APROBADO'"
                          :href="getArchivoUrl(v.id_doc || v.id_survey)" 
                          target="_blank" 
                          class="inline-flex items-center bg-rose-500/20 hover:bg-rose-500/40 text-rose-300 font-bold px-2 py-1 text-[10px] rounded transition-colors no-underline border border-rose-500/30" 
                          title="Visualizar reporte PDF firmado"
                        >
                          📄 PDF Informe
                        </a>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <!-- Columna Derecha: Mapa -->
              <div class="flex flex-col h-full space-y-2">
                <label class="block text-[10px] text-slate-400 font-semibold mb-1">Ubicación Geográfica (Mover marcador o Click para fijar)</label>
                <MapSelector v-if="!loading" v-model:lat="siteVisit.lat" v-model:lng="siteVisit.lng" />
              </div>
            </div>
          </div>

          <!-- TAB 3: CONDICIONES COMERCIALES -->
          <div v-if="activeTab === 'comercial'" class="space-y-4">
            <span class="text-xs font-bold text-white uppercase tracking-wider block border-b border-white/5 pb-2">Hitos de Facturación y Cierre</span>
            <div class="grid grid-cols-2 gap-4">
              <div>
                <label class="block text-[10px] text-slate-400 font-semibold mb-1">Validez de Oferta (Días):</label>
                <input type="number" v-model="comercial.validez_dias" class="w-full bg-[#0a0f1e] border border-white/10 rounded px-2.5 py-1.5 text-xs text-white" />
              </div>
              <div>
                <label class="block text-[10px] text-slate-400 font-semibold mb-1">Moneda:</label>
                <select v-model="comercial.moneda" class="w-full bg-[#0a0f1e] border border-white/10 rounded px-2.5 py-1.5 text-xs text-white outline-none">
                  <option value="CLP">CLP - Pesos Chilenos</option>
                  <option value="USD">USD - Dólares</option>
                  <option value="UF">UF - Unidades de Fomento</option>
                </select>
              </div>
              <div class="col-span-2">
                <label class="block text-[10px] text-slate-400 font-semibold mb-1">
                  Condición del Servicio <span class="text-red-400">*</span>:
                </label>
                <div
                  class="flex flex-wrap items-center gap-4 mt-2 p-2.5 rounded-lg border transition-colors"
                  :class="!comercial.condicion_servicio ? 'border-red-500/80 bg-red-500/10' : 'border-white/10 bg-[#0a0f1e]'"
                >
                  <label
                    class="flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs cursor-pointer font-bold transition-all"
                    :class="comercial.condicion_servicio === 'programado' ? 'bg-amber-500/20 border-amber-400 text-amber-300' : 'border-transparent text-slate-300'"
                  >
                    <input type="radio" v-model="comercial.condicion_servicio" value="programado" class="accent-amber-500" />
                    <span>{{ comercial.condicion_servicio === 'programado' ? '✓ ' : '' }}Programado (Reservamos equipo a todo evento)</span>
                  </label>
                  <label
                    class="flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs cursor-pointer font-bold transition-all"
                    :class="comercial.condicion_servicio === 'disponibilidad' ? 'bg-amber-500/20 border-amber-400 text-amber-300' : 'border-transparent text-slate-300'"
                  >
                    <input type="radio" v-model="comercial.condicion_servicio" value="disponibilidad" class="accent-amber-500" />
                    <span>{{ comercial.condicion_servicio === 'disponibilidad' ? '✓ ' : '' }}A Disponibilidad (No aseguramos equipo)</span>
                  </label>
                  <span v-if="!comercial.condicion_servicio" class="text-[10px] font-bold text-red-400 ml-auto">⚠️ Selección obligatoria</span>
                </div>
              </div>

              <!-- INDICADORES DE TRASLADO, ALIMENTACIÓN Y ALOJAMIENTO -->
              <div 
                class="col-span-2 mt-2 bg-white/[0.02] border rounded-lg p-3.5 space-y-3 transition-all"
                :class="(!comercial.pensiones.traslado_costeado || !comercial.pensiones.alimentacion_costeado || !comercial.pensiones.alojamiento_costeado) ? 'border-red-500/60 bg-red-500/[0.03]' : 'border-white/10'"
              >
                <div class="flex flex-wrap justify-between items-center gap-2 border-b border-white/5 pb-2">
                  <div class="flex items-center gap-2">
                    <span class="text-xs font-bold text-amber-500 uppercase tracking-wider block">
                      🏠 Indicadores de Traslado, Alimentación y Alojamiento <span class="text-red-400">*</span>
                    </span>
                  </div>
                  <span class="text-[9px] text-slate-400">Obligatorio definir quién asume el costo de cada ítem antes de cotizar</span>
                </div>

                <div v-if="esPensionesLegacy" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 transition-all">
                  <div class="bg-[#0a0f1e] p-2.5 rounded border transition-colors space-y-1.5" :class="!comercial.pensiones.traslado_costeado ? 'border-red-500/80 bg-red-500/10' : 'border-white/5'">
                    <label class="block text-[10px] text-slate-300 font-bold uppercase truncate">Traslado <span class="text-red-400">*</span></label>
                    <select v-model="comercial.pensiones.traslado_costeado" class="w-full bg-[#050810] border rounded px-2 py-1.5 text-[11px] outline-none transition-colors" :class="!comercial.pensiones.traslado_costeado ? 'border-red-500/80 text-red-300' : 'border-white/10 text-white focus:border-amber-500'">
                      <option value="" disabled>-- Seleccionar --</option>
                      <option value="CLIENTE">Costeado por Cliente</option>
                      <option value="SAN_PABLO">Costeado por San Pablo</option>
                    </select>
                  </div>
                  <div class="bg-[#0a0f1e] p-2.5 rounded border transition-colors space-y-1.5" :class="!comercial.pensiones.desayuno_costeado ? 'border-red-500/80 bg-red-500/10' : 'border-white/5'">
                    <label class="block text-[10px] text-slate-300 font-bold uppercase truncate">Desayuno <span class="text-red-400">*</span></label>
                    <select v-model="comercial.pensiones.desayuno_costeado" class="w-full bg-[#050810] border rounded px-2 py-1.5 text-[11px] outline-none transition-colors" :class="!comercial.pensiones.desayuno_costeado ? 'border-red-500/80 text-red-300' : 'border-white/10 text-white focus:border-amber-500'">
                      <option value="" disabled>-- Seleccionar --</option>
                      <option value="CLIENTE">Costeado por Cliente</option>
                      <option value="SAN_PABLO">Costeado por San Pablo</option>
                    </select>
                  </div>
                  <div class="bg-[#0a0f1e] p-2.5 rounded border transition-colors space-y-1.5" :class="!comercial.pensiones.almuerzo_costeado ? 'border-red-500/80 bg-red-500/10' : 'border-white/5'">
                    <label class="block text-[10px] text-slate-300 font-bold uppercase truncate">Almuerzo <span class="text-red-400">*</span></label>
                    <select v-model="comercial.pensiones.almuerzo_costeado" class="w-full bg-[#050810] border rounded px-2 py-1.5 text-[11px] outline-none transition-colors" :class="!comercial.pensiones.almuerzo_costeado ? 'border-red-500/80 text-red-300' : 'border-white/10 text-white focus:border-amber-500'">
                      <option value="" disabled>-- Seleccionar --</option>
                      <option value="CLIENTE">Costeado por Cliente</option>
                      <option value="SAN_PABLO">Costeado por San Pablo</option>
                    </select>
                  </div>
                  <div class="bg-[#0a0f1e] p-2.5 rounded border transition-colors space-y-1.5" :class="!comercial.pensiones.cena_costeado ? 'border-red-500/80 bg-red-500/10' : 'border-white/5'">
                    <label class="block text-[10px] text-slate-300 font-bold uppercase truncate">Cena <span class="text-red-400">*</span></label>
                    <select v-model="comercial.pensiones.cena_costeado" class="w-full bg-[#050810] border rounded px-2 py-1.5 text-[11px] outline-none transition-colors" :class="!comercial.pensiones.cena_costeado ? 'border-red-500/80 text-red-300' : 'border-white/10 text-white focus:border-amber-500'">
                      <option value="" disabled>-- Seleccionar --</option>
                      <option value="CLIENTE">Costeado por Cliente</option>
                      <option value="SAN_PABLO">Costeado por San Pablo</option>
                    </select>
                  </div>
                  <div class="bg-[#0a0f1e] p-2.5 rounded border transition-colors space-y-1.5" :class="!comercial.pensiones.alojamiento_costeado ? 'border-red-500/80 bg-red-500/10' : 'border-white/5'">
                    <label class="block text-[10px] text-slate-300 font-bold uppercase truncate">Alojamiento <span class="text-red-400">*</span></label>
                    <select v-model="comercial.pensiones.alojamiento_costeado" class="w-full bg-[#050810] border rounded px-2 py-1.5 text-[11px] outline-none transition-colors" :class="!comercial.pensiones.alojamiento_costeado ? 'border-red-500/80 text-red-300' : 'border-white/10 text-white focus:border-amber-500'">
                      <option value="" disabled>-- Seleccionar --</option>
                      <option value="CLIENTE">Costeado por Cliente</option>
                      <option value="SAN_PABLO">Costeado por San Pablo</option>
                    </select>
                  </div>
                </div>

                <div v-else class="grid grid-cols-1 sm:grid-cols-3 gap-2.5 transition-all">
                  <!-- Traslado -->
                  <div class="bg-[#0a0f1e] p-2.5 rounded border transition-colors space-y-1.5" :class="!comercial.pensiones.traslado_costeado ? 'border-red-500/80 bg-red-500/10' : 'border-white/5'">
                    <label class="block text-[10px] text-slate-300 font-bold uppercase truncate">Traslado <span class="text-red-400">*</span></label>
                    <select v-model="comercial.pensiones.traslado_costeado" class="w-full bg-[#050810] border rounded px-2 py-1.5 text-[11px] outline-none transition-colors" :class="!comercial.pensiones.traslado_costeado ? 'border-red-500/80 text-red-300' : 'border-white/10 text-white focus:border-amber-500'">
                      <option value="" disabled>-- Seleccionar --</option>
                      <option value="CLIENTE">Costeado por Cliente</option>
                      <option value="SAN_PABLO">Costeado por San Pablo</option>
                    </select>
                  </div>

                  <!-- Alimentación -->
                  <div class="bg-[#0a0f1e] p-2.5 rounded border transition-colors space-y-1.5" :class="!comercial.pensiones.alimentacion_costeado ? 'border-red-500/80 bg-red-500/10' : 'border-white/5'">
                    <label class="block text-[10px] text-slate-300 font-bold uppercase truncate">Alimentación <span class="text-red-400">*</span></label>
                    <select v-model="comercial.pensiones.alimentacion_costeado" @change="sincronizarAlimentacionPensiones" class="w-full bg-[#050810] border rounded px-2 py-1.5 text-[11px] outline-none transition-colors" :class="!comercial.pensiones.alimentacion_costeado ? 'border-red-500/80 text-red-300' : 'border-white/10 text-white focus:border-amber-500'">
                      <option value="" disabled>-- Seleccionar --</option>
                      <option value="CLIENTE">Costeado por Cliente</option>
                      <option value="SAN_PABLO">Costeado por San Pablo</option>
                    </select>
                  </div>

                  <!-- Alojamiento -->
                  <div class="bg-[#0a0f1e] p-2.5 rounded border transition-colors space-y-1.5" :class="!comercial.pensiones.alojamiento_costeado ? 'border-red-500/80 bg-red-500/10' : 'border-white/5'">
                    <label class="block text-[10px] text-slate-300 font-bold uppercase truncate">Alojamiento <span class="text-red-400">*</span></label>
                    <select v-model="comercial.pensiones.alojamiento_costeado" class="w-full bg-[#050810] border rounded px-2 py-1.5 text-[11px] outline-none transition-colors" :class="!comercial.pensiones.alojamiento_costeado ? 'border-red-500/80 text-red-300' : 'border-white/10 text-white focus:border-amber-500'">
                      <option value="" disabled>-- Seleccionar --</option>
                      <option value="CLIENTE">Costeado por Cliente</option>
                      <option value="SAN_PABLO">Costeado por San Pablo</option>
                    </select>
                  </div>
                </div>
              </div>

              <!-- CLÁUSULAS Y ACUERDOS COMERCIALES POR CATEGORÍA -->
              <div class="col-span-2 mt-2 space-y-2">
                <div class="flex flex-wrap items-center justify-between gap-2 border-b border-white/5 pb-2">
                  <div class="flex flex-wrap items-center gap-2">
                    <label class="block text-[10px] text-slate-300 font-bold uppercase tracking-wider">
                      Cláusulas y Acuerdos Comerciales (PDF)
                    </label>
                    <div class="flex items-center gap-1.5">
                      <span 
                        class="text-[9px] font-bold px-2 py-0.5 rounded border transition-colors"
                        :class="categoriasDetectadas.traslados ? 'bg-amber-500/10 text-amber-400 border-amber-500/30' : 'bg-slate-800/40 text-slate-500 border-white/5'"
                      >
                        {{ categoriasDetectadas.traslados ? '✓ TRASLADOS' : 'TRASLADOS' }}
                      </span>
                      <span 
                        class="text-[9px] font-bold px-2 py-0.5 rounded border transition-colors"
                        :class="categoriasDetectadas.gruas ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30' : 'bg-slate-800/40 text-slate-500 border-white/5'"
                      >
                        {{ categoriasDetectadas.gruas ? '✓ GRÚAS TELESCÓPICAS' : 'GRÚAS TELESCÓPICAS' }}
                      </span>
                      <span 
                        class="text-[9px] font-bold px-2 py-0.5 rounded border transition-colors"
                        :class="categoriasDetectadas.plataformas ? 'bg-cyan-500/10 text-cyan-400 border-cyan-500/30' : 'bg-slate-800/40 text-slate-500 border-white/5'"
                      >
                        {{ categoriasDetectadas.plataformas ? '✓ PLATAFORMAS' : 'PLATAFORMAS' }}
                      </span>
                    </div>
                  </div>
                  <button 
                    type="button" 
                    @click="regenerarCondicionesTexto" 
                    class="text-[10px] font-bold text-amber-400 hover:text-amber-300 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 px-2.5 py-1 rounded transition-colors flex items-center gap-1 cursor-pointer"
                    title="Reconstruir texto con las cláusulas oficiales según los servicios presentes en el estructurador"
                  >
                    <span>🔄 Regenerar Acuerdos según Servicios</span>
                  </button>
                </div>
                <textarea 
                  v-model="comercial.condiciones_texto_pdf" 
                  rows="10" 
                  placeholder="Ingrese o ajuste los acuerdos comerciales y condiciones que aparecerán en la propuesta comercial..." 
                  class="w-full bg-[#0a0f1e] border border-white/10 rounded p-2.5 text-xs text-white outline-none resize-y font-mono leading-relaxed focus:border-amber-500/50"
                ></textarea>
                <span class="text-[9px] text-slate-500 block">
                  * Las cláusulas se cargan automáticamente según los servicios cotizados. Tienes total libertad para editar o agregar acuerdos específicos.
                </span>
              </div>
            </div>
          </div>

          <!-- TAB 5: CONTRATO DE ARRENDAMIENTO & FORMALIZACIÓN (REQ-1036 / REQ-1037 / REQ-1038 / TSK-COT-04) -->
          <div v-if="activeTab === 'contrato'" class="space-y-4">
            
            <!-- Cabecera de Estado y Folio -->
            <div class="bg-black/40 border border-white/10 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 shadow-lg">
              <div class="flex items-center gap-3">
                <div class="w-10 h-10 rounded-lg bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-xl">📜</div>
                <div>
                  <div class="flex items-center gap-2">
                    <h3 class="text-sm font-black text-white uppercase tracking-wide">Contrato de Arrendamiento de Maquinaria (Plataforma)</h3>
                    <span class="text-[10px] font-bold px-2 py-0.5 rounded" :class="badgeEstadoContrato.clase">{{ badgeEstadoContrato.texto }}</span>
                  </div>
                  <p class="text-xs text-slate-400">Folio Oficial: <strong class="text-slate-200">{{ contratoData.folio || 'Pendiente de Emisión' }}</strong> · Empresa Emisora: <strong class="text-amber-400">{{ infoEmisorContrato.nombre }}</strong></p>
                </div>
              </div>
              <div class="flex flex-wrap items-center gap-2">
                <button v-if="contratoData.estado === 'FIRMADO_DIGITAL' || contratoData.url_pdf_firmado" type="button" @click="verContratoFirmadoPdf" class="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-black transition-colors flex items-center gap-1.5 shadow-lg shadow-emerald-600/20 cursor-pointer">
                  <span>📄</span> Ver Contrato Firmado (PDF)
                </button>
                <button type="button" @click="refrescarEstadoContrato" title="Consultar si el cliente ya firmó el contrato" class="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-amber-300 rounded-lg text-xs font-bold transition-colors flex items-center gap-1 border border-amber-500/30 cursor-pointer">
                  <span>🔄</span> Actualizar Estado
                </button>
                <button type="button" :disabled="generandoPdfContrato" @click="previsualizarContrato" class="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-white rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5 border border-white/10 cursor-pointer">
                  <span v-if="generandoPdfContrato" class="animate-spin">⏳</span>
                  <span v-else>👁️</span>
                  {{ generandoPdfContrato ? 'Generando PDF...' : 'Previsualizar (3 Págs)' }}
                </button>
                <button type="button" @click="descargarContratoPdf" class="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5 border border-white/10 cursor-pointer">
                  <span>🖨️</span> Descargar PDF Físico
                </button>
              </div>
            </div>

            <!-- Ficha Comparativa de las Partes -->
            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
              
              <!-- Arrendador (Holding) -->
              <div class="bg-[#050810] border border-white/10 rounded-xl p-4 space-y-2.5">
                <div class="flex items-center justify-between border-b border-white/10 pb-2">
                  <span class="text-xs font-bold text-amber-400 uppercase tracking-wider flex items-center gap-1.5">🏢 Arrendador (Holding)</span>
                  <span class="text-[10px] font-mono text-slate-400">RUT: {{ infoEmisorContrato.rut }}</span>
                </div>
                <div>
                  <label class="block text-[10px] font-bold text-amber-300/90 uppercase mb-1">Empresa Emisora del Contrato (Holding) *</label>
                  <select v-model.number="contratoData.id_empresa_arrendador" class="w-full bg-slate-900 border border-amber-500/30 rounded px-2.5 py-1.5 text-xs text-white font-bold">
                    <option :value="11">Royal Rental Limitada (78.254.535-3)</option>
                    <option :value="9">Grúas San Pablo — Luis Omar Ghisellini Jara E.I.R.L. (52.004.162-1)</option>
                    <option :value="7">Sociedad Bestmaq Venta de Maquinaria Usada Ltda. (76.209.534-3)</option>
                    <option :value="8">Servicios Integrados Logísticos del Sur Ltda. (76.218.576-8)</option>
                  </select>
                  <span class="text-[10px] text-slate-500 block mt-0.5">Permite emitir el contrato de plataforma bajo la razón social donde el cliente tenga línea de crédito habilitada.</span>
                </div>
                <div class="text-xs space-y-1 text-slate-300">
                  <p><strong>Razón Social:</strong> {{ infoEmisorContrato.nombre }}</p>
                  <p><strong>Dirección:</strong> {{ infoEmisorContrato.direccion }}</p>
                  <p><strong>Representante Legal:</strong> Luis Omar Ghisellini Jara (C.I. 12.031.054-2)</p>
                </div>
              </div>

              <!-- Arrendatario (Mandante) -->
              <div class="bg-[#050810] border border-white/10 rounded-xl p-4 space-y-2.5">
                <div class="flex items-center justify-between border-b border-white/10 pb-2">
                  <span class="text-xs font-bold text-sky-400 uppercase tracking-wider flex items-center gap-1.5">🏛️ Arrendatario (Mandante)</span>
                  <span class="text-[10px] font-mono text-slate-400">RUT: {{ selectedClient?.rut || opportunity.rut_cliente || 'Sin RUT' }}</span>
                </div>
                <div class="text-xs space-y-2">
                  <p class="text-slate-300"><strong>Razón Social:</strong> {{ selectedClient?.razon_social || opportunity.razon_social || 'Seleccione cliente mandante' }}</p>
                  <div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-2 pt-1">
                    <div>
                      <label class="block text-[10px] font-bold text-slate-400 uppercase mb-0.5">Nombre Representante *</label>
                      <input v-model="contratoData.representante_nombre" type="text" placeholder="Ej: Juan Pérez" class="w-full bg-slate-900 border border-white/10 rounded px-2 py-1 text-xs text-white" />
                    </div>
                    <div>
                      <label class="block text-[10px] font-bold text-slate-400 uppercase mb-0.5">RUT Firmante *</label>
                      <input v-model="contratoData.representante_rut" type="text" placeholder="12.345.678-9" class="w-full bg-slate-900 border border-white/10 rounded px-2 py-1 text-xs text-white" />
                    </div>
                    <div>
                      <label class="block text-[10px] font-bold text-slate-400 uppercase mb-0.5">Cargo *</label>
                      <input v-model="contratoData.representante_cargo" type="text" placeholder="Ej: Administrador Obra" class="w-full bg-slate-900 border border-white/10 rounded px-2 py-1 text-xs text-white" />
                    </div>
                    <div>
                      <label class="block text-[10px] font-bold text-emerald-400 uppercase mb-0.5 flex items-center gap-1">
                        <span>📱 Teléfono WhatsApp *</span>
                      </label>
                      <input v-model="contratoData.representante_telefono" type="text" placeholder="+56 9 1234 5678" class="w-full bg-slate-900 border border-emerald-500/30 rounded px-2 py-1 text-xs text-white font-mono" />
                    </div>
                    <div>
                      <label class="block text-[10px] font-bold text-sky-400 uppercase mb-0.5 flex items-center gap-1">
                        <span>✉️ Correo Receptor *</span>
                      </label>
                      <input v-model="contratoData.representante_email" type="email" placeholder="cliente@empresa.cl" class="w-full bg-slate-900 border border-sky-500/30 rounded px-2 py-1 text-xs text-white font-mono" />
                    </div>
                  </div>
                </div>
              </div>

            </div>

            <!-- Maquinaria y Condiciones -->
            <div class="bg-[#050810] border border-white/10 rounded-xl p-4 space-y-2.5">
              <span class="text-xs font-bold text-slate-300 uppercase tracking-wider block border-b border-white/10 pb-2">🚜 Maquinaria & Condiciones Operacionales (Anexo Pág 2)</span>
              <div class="grid grid-cols-1 md:grid-cols-6 gap-3 text-xs text-slate-300 items-start">
                <div><span class="text-slate-500 block text-[10px] uppercase font-bold">Equipo Principal</span>{{ linesEquiposPrincipales[0]?.descripcion || 'Equipo según cotización' }}</div>
                <div><span class="text-slate-500 block text-[10px] uppercase font-bold">Modalidad / Plazo</span>{{ linesEquiposPrincipales[0]?.unidad || 'Horas Mes Mínimas' }}</div>
                <div><span class="text-slate-500 block text-[10px] uppercase font-bold">Tarifa Pactada</span>{{ formatCurrency(linesEquiposPrincipales[0]?.valorUnitario || 0) }}</div>
                <div><span class="text-slate-500 block text-[10px] uppercase font-bold">Lugar de Faena</span>{{ siteVisit.obra_ciudad || siteVisit.obra_nombre || 'Según acuerdo comercial' }}</div>
                <div>
                  <label class="text-amber-400 block text-[10px] uppercase font-bold mb-0.5">Fecha Inicio Arriendo *</label>
                  <input v-model="contratoData.fecha_inicio" type="date" class="w-full bg-slate-900 border border-white/15 rounded px-2 py-1 text-xs text-white font-mono" />
                </div>
                <div>
                  <label class="text-emerald-400 block text-[10px] uppercase font-bold mb-0.5">Fecha Término Exacta *</label>
                  <input v-model="contratoData.fecha_termino" type="date" class="w-full bg-slate-900 border border-emerald-500/40 rounded px-2 py-1 text-xs text-white font-mono" />
                  <span class="text-[9px] text-slate-500 block mt-0.5">Obligatoria en Anexo Pág. 2 (sin "A CONVENIR").</span>
                </div>
              </div>
            </div>

            <!-- Centro de Gestión de Firma y Despacho -->
            <div class="bg-black/30 border border-white/10 rounded-xl p-4 space-y-3">
              <span class="text-xs font-bold text-white uppercase tracking-wider block">⚡ Modalidades de Formalización y Firma</span>
              
              <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                
                <!-- Opción A: Despacho Omnicanal Automatizado (Email + WhatsApp) -->
                <div class="bg-white/[0.02] border border-amber-500/20 rounded-lg p-3 space-y-2.5">
                  <div class="flex items-center justify-between">
                    <span class="text-xs font-bold text-amber-400">⚡ Despacho Omnicanal Automatizado (Email + WhatsApp)</span>
                    <span class="text-[9px] font-mono text-emerald-400 bg-emerald-500/10 px-1.5 py-0.5 rounded">Recomendado</span>
                  </div>
                  <p class="text-[11px] text-slate-400 leading-relaxed">
                    Envía de forma instantánea el contrato digital al cliente por <strong class="text-white">Correo Oficial</strong> y <strong class="text-emerald-400">WhatsApp</strong>, con copia automática al <strong class="text-sky-300">Ejecutivo Comercial</strong> creador para trazabilidad absoluta.
                  </p>
                  
                  <div class="flex flex-wrap items-center gap-2 pt-1">
                    <button 
                      type="button" 
                      @click="despacharContratoDigital" 
                      :disabled="despachandoContrato || !contratoData.representante_nombre || !contratoData.representante_rut || !contratoData.representante_telefono || !contratoData.representante_email || !contratoData.fecha_termino"
                      class="px-4 py-2 bg-amber-500 hover:bg-amber-400 disabled:opacity-40 disabled:cursor-not-allowed text-slate-950 font-black rounded-lg text-xs transition-all shadow-md flex items-center gap-2 cursor-pointer"
                    >
                      <span v-if="despachandoContrato" class="animate-spin">⏳</span>
                      <span v-else>🚀</span>
                      {{ despachandoContrato ? 'Despachando Contrato...' : 'ENVIAR CONTRATO PARA FIRMA' }}
                    </button>
                    <button type="button" @click="compartirPorWhatsApp" :disabled="despachandoContrato || !contratoData.representante_telefono" title="Enviar enlace oficial directamente por WhatsApp Web" class="px-2.5 py-1.5 bg-emerald-600/30 hover:bg-emerald-600 disabled:opacity-40 disabled:cursor-not-allowed border border-emerald-500/40 text-emerald-200 hover:text-white font-bold rounded text-xs transition-colors flex items-center gap-1 cursor-pointer">
                      <span>💬</span> WhatsApp Web
                    </button>
                    <button v-if="contratoData.url_publica_firma" type="button" @click="copiarEnlaceFirma" title="Copiar enlace directo" class="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold rounded text-xs transition-colors cursor-pointer flex items-center gap-1">
                      <span>📋</span> Copiar Link
                    </button>
                  </div>

                  <!-- Trazabilidad del Despacho -->
                  <div v-if="despachoFeedback" class="p-2.5 bg-emerald-500/10 border border-emerald-500/30 rounded text-[11px] text-emerald-300 space-y-1">
                    <p class="font-bold flex items-center gap-1.5">
                      <span>✅</span> Contrato despachado exitosamente:
                    </p>
                    <ul class="list-disc list-inside space-y-0.5 text-[10px] text-emerald-200/90 pl-1">
                      <li>Correo cliente: <strong>{{ contratoData.representante_email }}</strong></li>
                      <li>Copia ejecutivo (CC): <strong>{{ emailEjecutivoComercial }}</strong></li>
                      <li>WhatsApp: <strong>{{ contratoData.representante_telefono }}</strong></li>
                    </ul>
                  </div>

                  <div v-if="contratoData.url_publica_firma" class="p-2 bg-black/40 rounded border border-white/5 font-mono text-[10px] text-amber-300 break-all select-all">
                    {{ contratoData.url_publica_firma }}
                  </div>
                </div>

                <!-- Opción B: Firma Física / Manual -->
                <div class="bg-white/[0.02] border border-white/5 rounded-lg p-3 space-y-2">
                  <span class="text-xs font-bold text-slate-300">📄 Firma Física Tradicional (En Papel)</span>
                  <p class="text-[11px] text-slate-400 leading-relaxed">Para clientes con proceso de impresión física. Descarga el PDF con datos pre-rellenados y adjunta el escaneo firmado.</p>
                  <div class="pt-1">
                    <label class="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-white font-bold rounded text-xs cursor-pointer inline-flex items-center gap-1.5 border border-white/10">
                      <span>📤</span> Subir Contrato Firmado (PDF/Foto)
                      <input type="file" accept=".pdf,image/*" @change="subirContratoFirmadoFisico" class="hidden" />
                    </label>
                  </div>
                </div>

              </div>

              <!-- Ficha de Auditoría si ya está firmado -->
              <div v-if="contratoData.estado === 'FIRMADO_DIGITAL' || contratoData.estado === 'FIRMADO_FISICO'" class="bg-emerald-500/15 border-2 border-emerald-500/50 rounded-xl p-4 text-xs text-emerald-100 mt-2 flex flex-wrap items-center justify-between gap-4 shadow-lg">
                <div class="space-y-1">
                  <div class="font-black flex items-center gap-2 text-sm text-emerald-400 uppercase tracking-wide">
                    <span>✅</span> Contrato Firmado por el Cliente y Validado Digitalmente (FES)
                  </div>
                  <p><strong>Firmante Registrado:</strong> {{ contratoData.firma_digital?.nombre || contratoData.firma_digital?.firmado_por_nombre || contratoData.representante_nombre }} ({{ contratoData.firma_digital?.cargo || contratoData.firma_digital?.firmado_por_cargo || contratoData.representante_cargo }})</p>
                  <p><strong>RUT Firmante:</strong> {{ contratoData.firma_digital?.rut || contratoData.firma_digital?.firmado_por_rut || contratoData.representante_rut }} · <strong>Fecha/Hora:</strong> {{ contratoData.firma_digital?.timestamp || contratoData.firma_digital?.fecha_hora_firma || contratoData.fecha_firma }}</p>
                  <p class="text-[10px] font-mono text-emerald-300/80" v-if="contratoData.firma_digital?.hash_auditoria || contratoData.firma_digital?.hash_documento_sha256">Hash Auditoría SHA-256: {{ contratoData.firma_digital?.hash_auditoria || contratoData.firma_digital?.hash_documento_sha256 }}</p>
                </div>
                <button type="button" @click="verContratoFirmadoPdf" class="px-4 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black rounded-xl text-xs transition-all shadow-md flex items-center gap-2 cursor-pointer">
                  <span>📄</span> VER / DESCARGAR CONTRATO FIRMADO (PDF)
                </button>
              </div>

              <!-- Historial de Versiones del Contrato -->
              <div v-if="contratoVersionesList.length > 0" class="bg-black/30 border border-white/10 rounded-xl p-4 space-y-3 mt-3">
                <div class="flex items-center justify-between border-b border-white/5 pb-2">
                  <div class="flex items-center gap-2">
                    <span class="text-sm">📜</span>
                    <span class="text-xs font-bold text-white uppercase tracking-wider">Historial de Versiones del Contrato</span>
                    <span class="text-[10px] px-2 py-0.5 rounded font-mono font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                      {{ contratoVersionesList.length }} {{ contratoVersionesList.length === 1 ? 'Versión' : 'Versiones' }}
                    </span>
                  </div>
                  <span class="text-[10px] text-slate-500 font-mono">Más reciente primero</span>
                </div>

                <div class="space-y-2">
                  <div
                    v-for="(cV, cvIdx) in contratoVersionesList"
                    :key="'ctr-ver-' + cvIdx"
                    class="flex flex-col sm:flex-row sm:items-center justify-between p-3 rounded-lg bg-[#0e1628]/60 hover:bg-[#131e36] border border-white/5 gap-3 transition-all"
                  >
                    <div class="flex items-center gap-3 min-w-0">
                      <span class="text-lg">📄</span>
                      <div class="min-w-0">
                        <div class="flex items-center gap-2 flex-wrap">
                          <span class="px-2 py-0.5 bg-amber-500/10 text-amber-400 border border-amber-500/20 text-[10px] font-black font-mono rounded">
                            {{ cV.version_label || ('v' + (contratoVersionesList.length - cvIdx)) }}
                          </span>
                          <span class="text-xs font-bold text-white font-mono">{{ cV.folio || contratoData.folio || 'CTR-2026' }}</span>
                          <span class="text-[10px] font-bold px-2 py-0.5 rounded font-mono" :class="getBadgeClaseContratoVersion(cV.estado)">
                            {{ getBadgeTextoContratoVersion(cV.estado) }}
                          </span>
                        </div>
                        <div class="flex flex-wrap items-center gap-2 text-[10px] text-slate-400 mt-1">
                          <span>📅 {{ cV.fecha ? new Date(cV.fecha).toLocaleDateString('es-CL') : 'S/I' }}</span>
                          <span>•</span>
                          <span>Receptor: {{ cV.representante_nombre || contratoData.representante_nombre || 'Cliente' }}</span>
                          <span v-if="cV.firmante">• Firmado por: <strong class="text-emerald-300">{{ cV.firmante }}</strong></span>
                        </div>
                      </div>
                    </div>
                    <div class="flex items-center gap-2 shrink-0">
                      <a
                        v-if="cV.url_pdf"
                        :href="getFullStaticUrl(cV.url_pdf)"
                        target="_blank"
                        class="text-[10px] px-3 py-1.5 bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/30 rounded-lg font-bold transition-all no-underline flex items-center gap-1.5 cursor-pointer"
                      >
                        <span>📕</span>
                        <span>Ver PDF</span>
                      </a>
                    </div>
                  </div>
                </div>
              </div>

            </div>

            <!-- BLOQUE B: ACTAS OPERATIVAS 360° DE TERRENO (ENTREGA Y RETIRO DE PLATAFORMA) -->
            <div v-if="esProyectoPlataforma || esArriendo" class="bg-[#050810] border border-teal-500/40 rounded-xl overflow-hidden shadow-lg mt-6">
              <div class="px-5 py-3.5 border-b border-teal-500/20 flex flex-wrap justify-between items-center bg-[#06151f] gap-3">
                <div class="flex items-center gap-3">
                  <span class="text-2xl">📋</span>
                  <div>
                    <h4 class="text-sm font-black text-teal-300 uppercase tracking-wider font-mono flex items-center gap-2">
                      <span>Acta de Entrega y Recepción de Maquinaria 360°</span>
                      <span v-if="actaPlataformaProyecto?.folio_acta" class="text-xs bg-teal-500/20 text-teal-200 border border-teal-500/40 px-2 py-0.5 rounded font-mono font-bold">
                        {{ actaPlataformaProyecto.folio_acta }}
                      </span>
                    </h4>
                    <p class="text-xs text-slate-400 mt-0.5">
                      Documento operacional de entrega en faena, 19 ítems de inspección, registro fotográfico 360° y recepción conforme.
                    </p>
                  </div>
                </div>

                <!-- Badges de Estado -->
                <div class="flex items-center gap-2">
                  <span v-if="actaPlataformaProyecto?.estado_acta === 'CERRADA_FINAL'" class="text-xs bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 px-3 py-1 rounded-md font-mono font-bold flex items-center gap-1.5">
                    <span>✅</span> CERRADA (ENTREGA Y RETIRO CONCLUIDOS)
                  </span>
                  <span v-else-if="actaPlataformaProyecto?.estado_acta === 'EMITIDA_ENTREGA'" class="text-xs bg-teal-500/20 text-teal-300 border border-teal-500/40 px-3 py-1 rounded-md font-mono font-bold flex items-center gap-1.5">
                    <span>🟢</span> PLATAFORMA EN ARRIENDO ACTIVO
                  </span>
                  <span v-else class="text-xs bg-amber-500/20 text-amber-300 border border-amber-500/40 px-3 py-1 rounded-md font-mono font-bold flex items-center gap-1.5">
                    <span>🟡</span> EMISIÓN PENDIENTE EN TERRENO (PWA)
                  </span>
                </div>
              </div>

              <!-- Contenido de la Tarjeta del Acta -->
              <div class="p-5 space-y-4">
                <div v-if="actaPlataformaProyecto" class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  <!-- 1. Entrega en Faena -->
                  <div class="bg-black/40 border border-white/10 rounded-xl p-3.5 space-y-1.5">
                    <span class="text-[10px] text-teal-400 font-bold uppercase tracking-wider block font-mono">1. Entrega en Faena</span>
                    <div class="text-xs text-slate-300">
                      <div>Horómetro IN: <strong class="text-white font-mono">{{ actaPlataformaProyecto.horometro_in || 'S/I' }} hrs</strong></div>
                      <div>Combustible: <strong class="text-white font-mono">{{ actaPlataformaProyecto.combustible_in || '4/4' }}</strong></div>
                      <div class="text-[11px] text-slate-400 truncate mt-1">Receptor: {{ actaPlataformaProyecto.receptor_entrega_nombre }} ({{ actaPlataformaProyecto.receptor_entrega_rut }})</div>
                    </div>
                    <div class="pt-2">
                      <a
                        v-if="actaPlataformaProyecto.id_file_pdf_entrega"
                        :href="getFullStaticUrl(`/archivo/ver/${actaPlataformaProyecto.id_file_pdf_entrega}`)"
                        target="_blank"
                        class="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-teal-600/30 hover:bg-teal-600/50 border border-teal-500/40 text-teal-200 rounded-lg text-xs font-bold font-mono transition-colors"
                      >
                        <span>📄</span>
                        <span>Ver Acta Entrega (PDF)</span>
                      </a>
                    </div>
                  </div>

                  <!-- 2. Retiro & Recuperación -->
                  <div class="bg-black/40 border border-white/10 rounded-xl p-3.5 space-y-1.5">
                    <span class="text-[10px] text-purple-400 font-bold uppercase tracking-wider block font-mono">2. Retiro & Recuperación</span>
                    <div class="text-xs text-slate-300">
                      <div>Horómetro OUT: <strong class="text-white font-mono">{{ actaPlataformaProyecto.horometro_out || '---' }} hrs</strong></div>
                      <div>Combustible: <strong class="text-white font-mono">{{ actaPlataformaProyecto.combustible_out || '---' }}</strong></div>
                      <div class="text-[11px] text-slate-400 truncate mt-1" v-if="actaPlataformaProyecto.receptor_retiro_nombre">
                        Devuelve: {{ actaPlataformaProyecto.receptor_retiro_nombre }} ({{ actaPlataformaProyecto.receptor_retiro_rut }})
                      </div>
                      <div class="text-[11px] text-slate-500 italic mt-1" v-else>
                        Pendiente de retiro en faena
                      </div>
                    </div>
                    <div class="pt-2">
                      <a
                        v-if="actaPlataformaProyecto.id_file_pdf_final"
                        :href="getFullStaticUrl(`/archivo/ver/${actaPlataformaProyecto.id_file_pdf_final}`)"
                        target="_blank"
                        class="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-purple-600/30 hover:bg-purple-600/50 border border-purple-500/40 text-purple-200 rounded-lg text-xs font-bold font-mono transition-colors"
                      >
                        <span>📄</span>
                        <span>Ver Acta Cierre (PDF)</span>
                      </a>
                    </div>
                  </div>

                  <!-- 3. Evidencias Fotográficas 360° -->
                  <div class="bg-black/40 border border-white/10 rounded-xl p-3.5 space-y-1.5 md:col-span-2">
                    <span class="text-[10px] text-amber-400 font-bold uppercase tracking-wider block font-mono">3. Registro Fotográfico 360°</span>
                    <div class="flex items-center gap-2 overflow-x-auto py-1">
                      <template v-if="(Array.isArray(actaPlataformaProyecto.fotos_entrega) && actaPlataformaProyecto.fotos_entrega.length > 0) || (Array.isArray(actaPlataformaProyecto.fotos_retiro) && actaPlataformaProyecto.fotos_retiro.length > 0)">
                        <a
                          v-for="(f, fIdx) in [...(actaPlataformaProyecto.fotos_entrega || []), ...(actaPlataformaProyecto.fotos_retiro || [])]"
                          :key="'acta-f-tab-' + fIdx"
                          :href="getFullStaticUrl(f.url_path || `/archivo/ver/${f.id_doc}`)"
                          target="_blank"
                          class="shrink-0 group relative rounded-lg overflow-hidden border border-white/20 hover:border-teal-400 transition-all"
                          :title="f.label || `Foto ${fIdx + 1}`"
                        >
                          <img :src="getFullStaticUrl(f.url_path || `/archivo/ver/${f.id_doc}`)" class="w-16 h-12 object-cover group-hover:scale-105 transition-transform" />
                          <span class="absolute bottom-0 inset-x-0 bg-black/70 text-[8px] text-center text-slate-300 font-mono truncate px-1">{{ f.label || `F${fIdx + 1}` }}</span>
                        </a>
                      </template>
                      <div v-else class="text-xs text-slate-500 italic py-2">
                        Sin fotografías adjuntas registradas.
                      </div>
                    </div>
                  </div>
                </div>

                <!-- Si no hay acta emitida aún -->
                <div v-else class="text-center py-6 bg-black/20 rounded-xl border border-white/5 space-y-1">
                  <span class="text-2xl block mb-1">🚚</span>
                  <p class="text-xs text-slate-300 font-bold font-mono">Arriendo de Plataforma Elevadora</p>
                  <p class="text-[11px] text-slate-400">
                    El chofer registrará el Acta de Entrega 360° en terreno desde la PWA una vez que el camión de traslado arribe a la obra.
                  </p>
                </div>
              </div>
            </div>

          </div>
          </fieldset>
        </div>
      </div>
      </div>

    </div>

    <!-- Modal Nuevo Cliente -->
    <ModalNuevoCliente v-if="mostrarModalCliente" :clienteAEditar="clienteAEditar" @close="cerrarModalCliente" @cliente-creado="onClienteCreado" />
    <!-- Modal Enviar Cotización por Email -->
    <ModalEnviarCotizacion :show="showModalEnviar" :proyecto-id="props.proyectoId || currentProyectoId || opportunity?.id_proyecto || opportunity?.id" :proyecto="buildPayload()" :cliente="selectedClient" :version-data="selectedVersionForEmail" @close="showModalEnviar = false" @sent="onEmailSent" />
    <!-- Ver Survey Visor Modal (Teleported to body to avoid stacking context issues) -->
    <Teleport to="body">
      <VerSurveyModal v-model="showVisorModal" :id-survey="visorSurveyId" />
    </Teleport>
    <!-- Global Loading Overlay -->
    <div v-if="generandoPDF" class="fixed inset-0 bg-slate-950/65 backdrop-blur-md z-50 flex flex-col items-center justify-center space-y-4">
      <div class="relative w-16 h-16">
        <div class="absolute inset-0 rounded-full border-4 border-amber-500/20"></div>
        <div class="absolute inset-0 rounded-full border-4 border-amber-500 border-t-transparent animate-spin"></div>
      </div>
      <div class="text-white text-sm font-bold tracking-wider animate-pulse uppercase">Generando Cotización PDF...</div>
      <div class="text-slate-400 text-xs">Por favor, espera un momento.</div>
    </div>

    <!-- Modal Enrolamiento Rápido de Rigger Externo (REQ-997 / Caso 1) -->
    <div v-if="mostrarModalRiggerExterno" class="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-4 animate-fadeIn">
      <div class="bg-[#0b0f19] border border-cyan-500/40 rounded-2xl w-full max-w-md p-6 shadow-2xl relative text-left font-sans space-y-4">
        <!-- Header -->
        <div class="flex items-center justify-between border-b border-white/10 pb-3">
          <div class="flex items-center gap-2.5">
            <span class="text-xl">🦺</span>
            <div>
              <h3 class="text-sm font-black text-white uppercase tracking-wider">Registrar Rigger Externo</h3>
              <p class="text-[11px] text-cyan-400">Enrolamiento rápido para faena y asignación en OT</p>
            </div>
          </div>
          <button @click="mostrarModalRiggerExterno = false" class="text-slate-400 hover:text-white text-base cursor-pointer">✕</button>
        </div>

        <!-- Formulario -->
        <div class="space-y-3 text-xs">
          <div>
            <label class="block text-[10px] font-bold uppercase text-slate-300 mb-1">Nombre Completo <span class="text-red-400">*</span></label>
            <input 
              v-model="formRiggerExterno.nombre" 
              type="text" 
              placeholder="Ej: JUAN PÉREZ SOTO" 
              class="w-full bg-slate-900 border border-white/15 rounded-lg px-3 py-2 text-white font-medium outline-none focus:border-cyan-400 uppercase"
              @keyup.enter="guardarRiggerExterno"
            />
          </div>

          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-[10px] font-bold uppercase text-slate-300 mb-1">RUT (Opcional)</label>
              <input 
                v-model="formRiggerExterno.rut" 
                type="text" 
                placeholder="15.342.112-K" 
                class="w-full bg-slate-900 border border-white/15 rounded-lg px-3 py-2 text-white font-medium outline-none focus:border-cyan-400 uppercase font-mono"
              />
            </div>
            <div>
              <label class="block text-[10px] font-bold uppercase text-slate-300 mb-1">Teléfono / WhatsApp</label>
              <input 
                v-model="formRiggerExterno.movil" 
                type="text" 
                placeholder="+56 9 8765 4321" 
                class="w-full bg-slate-900 border border-white/15 rounded-lg px-3 py-2 text-white font-medium outline-none focus:border-cyan-400 font-mono"
              />
            </div>
          </div>

          <div>
            <label class="block text-[10px] font-bold uppercase text-slate-300 mb-1">Empresa Proveedora / Subcontratista</label>
            <input 
              v-model="formRiggerExterno.empresa_proveedora" 
              type="text" 
              placeholder="Ej: SERVICIOS INDUSTRIALES SPA / INDEPENDIENTE" 
              class="w-full bg-slate-900 border border-white/15 rounded-lg px-3 py-2 text-white font-medium outline-none focus:border-cyan-400 uppercase"
            />
          </div>
        </div>

        <div class="p-2.5 bg-cyan-950/30 border border-cyan-500/20 rounded-xl text-[11px] text-cyan-300 leading-relaxed">
          💡 El especialista quedará registrado como <strong>Personal Externo (Rigger)</strong>, asignado inmediatamente a esta máquina y visible para la PWA del operador, el Report Diario y el PDF de cotización.
        </div>

        <!-- Botones de Acción -->
        <div class="flex items-center justify-end gap-2 pt-2 border-t border-white/10">
          <button 
            type="button" 
            @click="mostrarModalRiggerExterno = false" 
            class="px-4 py-2 bg-white/5 hover:bg-white/10 text-slate-300 text-xs font-bold rounded-lg transition-all cursor-pointer"
            :disabled="guardandoRiggerExterno"
          >
            Cancelar
          </button>
          <button 
            type="button" 
            @click="guardarRiggerExterno" 
            class="px-4 py-2 bg-cyan-500 hover:bg-cyan-400 text-black font-black text-xs uppercase tracking-wider rounded-lg shadow-lg shadow-cyan-500/20 transition-all flex items-center gap-1.5 cursor-pointer"
            :disabled="guardandoRiggerExterno"
          >
            <span v-if="guardandoRiggerExterno">⏳ Guardando...</span>
            <span v-else>💾 Guardar y Asignar</span>
          </button>
        </div>
      </div>
    </div>

    <!-- Modal Motivo No Ganada -->
    <div v-if="mostrarModalNoAsignada" class="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
      <div class="bg-slate-900 border border-white/10 rounded-xl w-full max-w-md p-6 shadow-2xl relative text-left">
        <h3 class="text-sm font-black text-white uppercase tracking-wider mb-4 border-b border-white/5 pb-2">
          Desestimar Cotización (No Ganada)
        </h3>
        
        <div class="space-y-4">
          <div>
            <label class="block text-[10px] text-slate-400 font-semibold mb-1">Motivo de pérdida:</label>
            <select v-model="noAsignacionMotivo" class="w-full bg-[#0a0f1e] border border-white/10 rounded px-2.5 py-1.5 text-xs text-white outline-none">
              <option value="Desistido por el cliente">Desistido por el cliente</option>
              <option value="Incompletitud técnica">Incompletitud técnica</option>
              <option value="Precio">Precio</option>
              <option value="Sin disponibilidad de equipos">Sin disponibilidad de equipos</option>
              <option value="Otros">Otros</option>
            </select>
          </div>

          <div>
            <label class="block text-[10px] text-slate-400 font-semibold mb-1">Observaciones / Detalles:</label>
            <textarea 
              v-model="noAsignacionObservacion" 
              rows="4" 
              placeholder="Explica brevemente el motivo..."
              class="w-full bg-[#0a0f1e] border border-white/10 rounded p-2.5 text-xs text-white resize-none focus:border-red-500 outline-none transition-colors"
            ></textarea>
          </div>
        </div>

        <div class="flex justify-end gap-3 mt-6 border-t border-white/5 pt-4">
          <button 
            @click="cerrarModalNoAsignada" 
            class="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold rounded text-xs uppercase tracking-wider transition-colors"
          >
            Cancelar
          </button>
          <button 
            @click="confirmarNoAsignada" 
            class="px-3 py-1.5 bg-red-600 hover:bg-red-500 text-white font-bold rounded text-xs uppercase tracking-wider transition-colors"
          >
            Confirmar
          </button>
        </div>
      </div>
    </div>

    <!-- Modal Motivo Devolución a Preventa Comercial (Reverso desde Verificación - REQ-990) -->
    <div v-if="mostrarModalReverso" class="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
      <div class="bg-slate-900 border border-amber-500/40 rounded-xl w-full max-w-lg p-6 shadow-2xl relative text-left">
        <div class="flex items-center gap-3 border-b border-white/10 pb-3 mb-4">
          <div class="w-9 h-9 rounded-lg bg-amber-500/20 text-amber-400 flex items-center justify-center text-lg font-bold">
            ↩️
          </div>
          <div>
            <h3 class="text-sm font-black text-white uppercase tracking-wider">
              Devolver Requerimiento a Preventa Comercial
            </h3>
            <p class="text-[11px] text-slate-400">El negocio regresará a etapa de cotización para ajustes técnico-comerciales.</p>
          </div>
        </div>
        
        <div class="space-y-4">
          <div class="bg-[#0a0f1e] border border-white/10 rounded-lg p-3 flex items-center justify-between">
            <span class="text-[11px] text-slate-400 font-bold uppercase tracking-wider">📅 Fecha de Devolución:</span>
            <span class="text-xs font-mono font-bold text-amber-400">{{ fechaReversoDisplay }}</span>
          </div>

          <div>
            <label class="block text-xs text-amber-300 font-semibold mb-1">
              Motivo de Rechazo / Devolución a Comercial <span class="text-red-400">*</span>:
            </label>
            <textarea 
              v-model="motivoReversoTexto" 
              rows="4" 
              placeholder="Indique detalladamente el motivo de rechazo o devolución (ej: Falta incluir traslado rural, requiere equipo de apoyo adicional, cliente solicita modificar fecha de faena)..."
              class="w-full bg-[#0a0f1e] border border-white/10 rounded-lg p-3 text-xs text-white resize-none focus:border-amber-400 outline-none transition-colors placeholder-slate-500"
            ></textarea>
            <p v-if="errorMotivoReverso" class="text-xs text-red-400 mt-1 font-semibold">{{ errorMotivoReverso }}</p>
          </div>

          <div class="bg-amber-500/10 border border-amber-500/20 rounded-lg p-3 text-[11px] text-amber-200/90 space-y-1">
            <p class="font-bold flex items-center gap-1.5 text-amber-300">
              <span>🛡️</span> Notificación Automática al Equipo Interno
            </p>
            <p class="text-slate-300 text-[11px]">
              Se enviará una alerta inmediata por correo y WhatsApp al Ejecutivo Comercial asignado y a Jefatura de Operaciones. El cliente mandante <strong>no</strong> será notificado.
            </p>
          </div>
        </div>

        <div class="flex justify-end gap-3 mt-6 border-t border-white/5 pt-4">
          <button 
            @click="mostrarModalReverso = false" 
            class="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold rounded-lg text-xs uppercase tracking-wider transition-colors"
            :disabled="enviandoReverso"
          >
            Cancelar
          </button>
          <button 
            @click="confirmarReversoACotizacion" 
            class="px-5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-lg text-xs uppercase tracking-wider transition-colors flex items-center gap-2 shadow"
            :disabled="enviandoReverso"
          >
            <span v-if="enviandoReverso" class="animate-spin text-xs">⏳</span>
            <span>{{ enviandoReverso ? 'Reversando...' : 'Confirmar Devolución' }}</span>
          </button>
        </div>
      </div>
    </div>

  <!-- MODAL: GENERAR REQUERIMIENTO A OPERACIONES -->
  <div v-if="showModalGenerarRequerimiento" class="fixed inset-0 z-[99999] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
    <div class="w-full max-w-xl bg-[#0f172a] border border-amber-500/40 rounded-2xl p-6 shadow-2xl space-y-4">
      <div class="flex justify-between items-center border-b border-amber-500/20 pb-3">
        <h3 class="text-base font-black text-amber-400 uppercase tracking-wider flex items-center gap-2">
          <span>🏆 Confirmar Requerimiento a Operaciones</span>
        </h3>
        <button @click="showModalGenerarRequerimiento = false" class="text-slate-400 hover:text-white font-bold text-lg">&times;</button>
      </div>

      <div class="bg-amber-500/10 border border-amber-500/30 rounded-xl p-4 text-xs text-amber-200 leading-relaxed font-medium">
        ℹ️ <strong>Propuesta Ganada:</strong> La propuesta ha sido marcada como ganada y en este momento el proceso pasa a ser un requerimiento oficial para el área de Operaciones.
      </div>

      <div v-if="opportunity.requiere_acreditacion" class="space-y-2">
        <label class="block text-xs font-bold text-slate-300">Seleccione las acreditaciones requeridas <span class="text-red-500">*</span>:</label>
        <div class="grid grid-cols-1 md:grid-cols-3 gap-4 border border-white/10 rounded-xl p-3 bg-[#020617] max-h-[300px] overflow-y-auto">
          <!-- Empresa -->
          <div class="space-y-1.5">
            <span class="text-[11px] font-bold text-amber-500 uppercase block border-b border-white/10 pb-1 mb-2">Empresa</span>
            <label class="flex items-center gap-2 text-xs text-slate-300 cursor-pointer" v-for="doc in ['Inicio de actividades', 'Constitución de empresa', 'Carpeta tributaria', 'Certificado adhesión OA', 'Certificado cotizaciones', 'Certificado de siniestralidad', 'F30', 'F30-1', 'RIOHS', 'Programa de SSO', 'Matriz de riesgo', 'Plan de emergencias', 'Póliza de seguro']" :key="'emp-'+doc">
              <input type="checkbox" :value="doc" v-model="opportunity.acreditacion_docs.empresa" class="accent-amber-500" />
              <span class="leading-tight">{{ doc }}</span>
            </label>
          </div>
          <!-- Equipos -->
          <div class="space-y-1.5">
            <span class="text-[11px] font-bold text-amber-500 uppercase block border-b border-white/10 pb-1 mb-2">Equipos</span>
            <label class="flex items-center gap-2 text-xs text-slate-300 cursor-pointer" v-for="doc in ['Revisión técnica', 'SOAP', 'Permiso de circulación', 'Certificación', 'Certificado de inscripción', 'Certificado de anotaciones vigentes']" :key="'eq-'+doc">
              <input type="checkbox" :value="doc" v-model="opportunity.acreditacion_docs.equipos" class="accent-amber-500" />
              <span class="leading-tight">{{ doc }}</span>
            </label>
          </div>
          <!-- Personas -->
          <div class="space-y-1.5">
            <span class="text-[11px] font-bold text-amber-500 uppercase block border-b border-white/10 pb-1 mb-2">Personas</span>
            <label class="flex items-center gap-2 text-xs text-slate-300 cursor-pointer" v-for="doc in ['Contrato de trabajo', 'Anexo de obra', 'Anexo pacto horas extraordinarias', 'Cédula identidad', 'Licencia conducir', 'Certificado de antecedentes', 'Hoja vida conductor', 'Certificación', 'Examen ocupacional', 'examen psicosensotécnico', 'EPP', 'RIOHS', 'PTS', 'IRL', 'Registro de capacitación']" :key="'per-'+doc">
              <input type="checkbox" :value="doc" v-model="opportunity.acreditacion_docs.personas" class="accent-amber-500" />
              <span class="leading-tight">{{ doc }}</span>
            </label>
          </div>
        </div>
        <p class="text-[10px] text-red-400" v-if="!opportunity.acreditacion_docs || (opportunity.acreditacion_docs.empresa.length === 0 && opportunity.acreditacion_docs.equipos.length === 0 && opportunity.acreditacion_docs.personas.length === 0)">Debe seleccionar al menos un documento.</p>
      </div>

      <div>
        <label class="block text-xs font-bold text-slate-300 mb-2">Destinatarios para Notificación Interna a Operaciones (Coordinación y Gestión):</label>
        <div class="max-h-48 overflow-y-auto space-y-1.5 bg-[#020617] border border-white/10 p-3 rounded-xl scrollbar-hide">
          <label v-for="u in usuariosNotificablesGestion" :key="'req-u-'+u.id_user" class="flex items-center gap-2.5 text-xs text-slate-200 hover:bg-white/5 p-1.5 rounded cursor-pointer">
            <input type="checkbox" :value="u.id_user" v-model="selectedUsuariosRequerimiento" class="accent-amber-500 rounded" />
            <span class="font-bold">{{ u.nombre_user || (u.name_frst ? `${u.name_frst} ${u.apellido_pat || ''}` : u.name_user) }}</span>
            <span class="text-[10px] text-slate-400 font-mono">({{ u.email || 'Sin email' }})</span>
            <span v-if="u.json_data?.cargo" class="text-[9px] bg-blue-500/20 text-blue-300 px-1.5 py-0.5 rounded font-mono font-bold">{{ u.json_data.cargo }}</span>
          </label>
        </div>
      </div>

      <div class="flex justify-end gap-3 pt-3 border-t border-white/10">
        <button @click="showModalGenerarRequerimiento = false" class="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold rounded-lg text-xs uppercase tracking-wider transition-colors">
          Cancelar
        </button>
        <button @click="confirmarGenerarRequerimiento" class="px-5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black rounded-lg text-xs uppercase tracking-widest transition-all shadow-lg shadow-amber-500/20 flex items-center gap-2">
          <span>Confirmar y Enviar Requerimiento</span>
        </button>
      </div>
    </div>
  </div>

  <!-- MODAL: APROBAR REQUERIMIENTO DE OPERACIONES -->
  <div v-if="showModalAprobarRequerimiento" class="fixed inset-0 z-[99999] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
    <div class="w-full max-w-xl bg-[#0f172a] border border-amber-500/40 rounded-2xl p-6 shadow-2xl space-y-4">
      <div class="flex justify-between items-center border-b border-amber-500/20 pb-3">
        <h3 class="text-base font-black text-amber-400 uppercase tracking-wider flex items-center gap-2">
          <span>✅ Aprobación de Requerimiento de Operaciones</span>
        </h3>
        <button @click="showModalAprobarRequerimiento = false" class="text-slate-400 hover:text-white font-bold text-lg">&times;</button>
      </div>

      <!-- ESTADO CALCULADO DE FORMA AUTOMÁTICA -->
      <div class="space-y-2">
        <label class="block text-xs font-bold text-slate-300 uppercase tracking-wider">Estado de Aprobación Calculado (Basado en Diferencias):</label>
        <div v-if="modoAprobacionRequerimiento === 'CON_OBSERVACIONES'" class="bg-amber-500/20 border border-amber-500/50 rounded-xl p-4 text-center text-amber-300 font-bold space-y-1">
          <div class="text-sm uppercase tracking-wider flex items-center justify-center gap-2">
            <span>🟡 APROBADO CON OBSERVACIONES</span>
          </div>
          <p class="text-xs font-normal text-amber-200">
            Se registraron {{ diffsCount }} cambio(s) respecto a la preventa comercial o existen observaciones agregadas por Operaciones.
          </p>
        </div>
        <div v-else class="bg-emerald-500/20 border border-emerald-500/50 rounded-xl p-4 text-center text-emerald-300 font-bold space-y-1">
          <div class="text-sm uppercase tracking-wider flex items-center justify-center gap-2">
            <span>🟢 APROBADO SIN OBSERVACIONES (OK)</span>
          </div>
          <p class="text-xs font-normal text-emerald-200">
            No existen diferencias con la preventa comercial. El requerimiento está 100% conforme.
          </p>
        </div>
      </div>

      <div>
        <label class="block text-xs font-bold text-slate-300 mb-1">Observaciones de Operaciones / Motivo de Ajuste:</label>
        <textarea v-model="operacionesAssignment.observaciones_operaciones" rows="2" placeholder="Detalle cualquier indicación u observación técnica de operaciones..." class="w-full bg-[#020617] border border-white/10 rounded-xl p-3 text-xs text-white outline-none resize-none"></textarea>
      </div>

      <div class="bg-blue-500/10 border border-blue-500/20 rounded-xl p-3 text-xs text-blue-300">
        ✉️ <strong>Notificación por Correo:</strong> Se enviará una notificación por correo al ejecutivo comercial creador y a los integrantes de coordinación seleccionados.
      </div>

      <div>
        <label class="block text-xs font-bold text-slate-300 mb-2">Destinatarios a Notificar (Gestión Operaciones y Comercial):</label>
        <div class="max-h-36 overflow-y-auto space-y-1.5 bg-[#020617] border border-white/10 p-3 rounded-xl scrollbar-hide">
          <label v-for="u in usuariosNotificablesGestion" :key="'aprob-u-'+u.id_user" class="flex items-center gap-2.5 text-xs text-slate-200 hover:bg-white/5 p-1.5 rounded cursor-pointer">
            <input type="checkbox" :value="u.id_user" v-model="selectedUsuariosAprobacion" class="accent-amber-500 rounded" />
            <span class="font-bold">{{ u.nombre_user || (u.name_frst ? `${u.name_frst} ${u.apellido_pat || ''}` : u.name_user) }}</span>
            <span class="text-[10px] text-slate-400 font-mono">({{ u.email || 'Sin email' }})</span>
            <span v-if="u.json_data?.cargo" class="text-[9px] bg-blue-500/20 text-blue-300 px-1.5 py-0.5 rounded font-mono font-bold">{{ u.json_data.cargo }}</span>
          </label>
        </div>
      </div>

      <div class="flex justify-end gap-3 pt-3 border-t border-white/10">
        <button @click="showModalAprobarRequerimiento = false" class="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold rounded-lg text-xs uppercase tracking-wider transition-colors">
          Cancelar
        </button>
        <button @click="confirmarAprobacionRequerimiento" class="px-5 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black rounded-lg text-xs uppercase tracking-widest transition-all shadow-lg shadow-emerald-500/20 flex items-center gap-2">
          <span>Aprobar Requerimiento & Habilitar Asignación</span>
        </button>
      </div>
    </div>
  </div>

  <!-- MODAL HOMOLOGACIÓN A MANO -->
  <div v-if="modalHomologacion.show" class="fixed inset-0 z-[200] flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
    <div class="bg-[#0a0f1e] border border-white/10 rounded-2xl w-full max-w-md overflow-hidden shadow-2xl flex flex-col">
      <div class="p-4 border-b border-white/10 bg-[#050810] flex justify-between items-center">
        <h3 class="text-sm font-bold text-amber-400 uppercase tracking-wider flex items-center gap-2">
          <span>✍️</span> Homologación Manual
        </h3>
        <button @click="modalHomologacion.show = false" class="text-slate-400 hover:text-white transition-colors">
          <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path></svg>
        </button>
      </div>
      <div class="p-5 space-y-4">
        <p class="text-xs text-slate-300">
          Estás homologando el documento <strong class="text-white">{{ modalHomologacion.docName }}</strong> ({{ modalHomologacion.docType }}).
          Ingresa los detalles para validar este requisito sin adjuntar un archivo físico.
        </p>
        
        <div>
          <label class="block text-[10px] text-slate-400 font-bold uppercase tracking-wider mb-1">Motivo / Sustento de Homologación *</label>
          <textarea v-model="modalHomologacion.motivo" rows="3" class="w-full bg-[#050810] border border-white/10 rounded-lg p-2.5 text-xs text-white outline-none resize-none focus:border-amber-500/50" placeholder="Ej: Certificado emitido internamente, validación visual en terreno, etc..."></textarea>
        </div>

        <div>
          <label class="block text-[10px] text-slate-400 font-bold uppercase tracking-wider mb-1">Responsable de Validación *</label>
          <input type="text" v-model="modalHomologacion.responsable" class="w-full bg-[#050810] border border-white/10 rounded-lg p-2.5 text-xs text-white outline-none focus:border-amber-500/50" placeholder="Ej: Juan Pérez (Jefe Prevención)" />
        </div>

        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-[10px] text-slate-400 font-bold uppercase tracking-wider mb-1">Fecha Emisión Ref.</label>
            <input type="date" v-model="modalHomologacion.fechaEmision" class="w-full bg-[#050810] border border-white/10 rounded-lg p-2.5 text-xs text-white outline-none [color-scheme:dark]" />
          </div>
          <div>
            <label class="block text-[10px] text-slate-400 font-bold uppercase tracking-wider mb-1">Fecha Vencimiento *</label>
            <input type="date" v-model="modalHomologacion.fechaVencimiento" class="w-full bg-[#050810] border border-white/10 rounded-lg p-2.5 text-xs text-white outline-none [color-scheme:dark]" />
          </div>
        </div>
      </div>
      <div class="p-4 border-t border-white/10 bg-[#050810] flex justify-end gap-3">
        <button @click="modalHomologacion.show = false" class="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold rounded-lg text-xs uppercase tracking-wider transition-colors">
          Cancelar
        </button>
        <button @click="confirmarHomologacion" :disabled="!modalHomologacion.motivo || !modalHomologacion.responsable || !modalHomologacion.fechaVencimiento" class="px-4 py-2 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 disabled:cursor-not-allowed text-slate-950 font-black rounded-lg text-xs uppercase tracking-widest transition-colors shadow-lg shadow-amber-500/20">
          Validar Documento
        </button>
      </div>
    </div>
  </div>

  <!-- MODAL 1: PREVISUALIZADOR GOLDEN UX DE DOCUMENTOS PDF -->
  <div v-if="modalVerDocumentoState.show" class="fixed inset-0 bg-black/80 backdrop-blur-md z-[200] flex items-center justify-center p-4">
    <div class="bg-[#0f1629] border border-white/10 rounded-2xl w-full max-w-4xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden animate-in fade-in zoom-in duration-200">
      <div class="p-4 border-b border-white/10 bg-[#0a0f1e] flex justify-between items-center">
        <div class="flex items-center gap-3">
          <div class="w-8 h-8 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400 font-bold">
            📄
          </div>
          <div>
            <h3 class="text-sm font-bold text-white uppercase tracking-wider font-display">{{ modalVerDocumentoState.docName }}</h3>
            <p class="text-[10px] text-slate-400 font-mono">Entidad: {{ modalVerDocumentoState.categoria }} • Archivo: {{ modalVerDocumentoState.fileName }}</p>
          </div>
        </div>
        <button @click="modalVerDocumentoState.show = false" class="text-slate-400 hover:text-white text-lg font-bold p-1">✕</button>
      </div>

      <div class="p-6 overflow-y-auto space-y-4 flex-1">
        <!-- Metadata Bar -->
        <div class="grid grid-cols-3 gap-3 bg-black/40 p-3 rounded-xl border border-white/5 text-xs">
          <div>
            <span class="text-slate-500 block text-[10px] uppercase font-bold">Estado de Validación</span>
            <span class="text-emerald-400 font-bold flex items-center gap-1 mt-0.5">
              <span class="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span> {{ modalVerDocumentoState.status }}
            </span>
          </div>
          <div>
            <span class="text-slate-500 block text-[10px] uppercase font-bold">Repositorio Oficial</span>
            <span class="text-slate-300 font-mono text-[11px] mt-0.5 block truncate">/u05/LeanDocs/gsp/{{ modalVerDocumentoState.categoria.toLowerCase() }}</span>
          </div>
          <div>
            <span class="text-slate-500 block text-[10px] uppercase font-bold">Última Actualización</span>
            <span class="text-slate-300 font-mono text-[11px] mt-0.5 block">{{ new Date(modalVerDocumentoState.timestamp).toLocaleString() }}</span>
          </div>
        </div>

        <!-- Document Canvas Preview Frame (Embedded Inline PDF Viewer) -->
        <div class="bg-slate-950 border border-white/10 rounded-xl overflow-hidden flex flex-col items-center justify-center min-h-[500px] relative">
          <iframe 
            v-if="modalVerDocumentoState.url" 
            :src="modalVerDocumentoState.url" 
            class="w-full h-[520px] rounded-xl border-0" 
            type="application/pdf"
          ></iframe>
          <div v-else class="p-8 text-center space-y-3">
            <div class="w-12 h-12 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400 text-2xl mx-auto">
              ⚠️
            </div>
            <p class="text-xs text-slate-300 font-bold">Documento sin URL directa o archivo en repositorio sin ruta asignada.</p>
          </div>
        </div>
      </div>

      <div class="p-4 border-t border-white/10 bg-[#0a0f1e] flex justify-end">
        <button @click="modalVerDocumentoState.show = false" class="px-5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold rounded-lg text-xs uppercase tracking-wider">
          Cerrar Visor
        </button>
      </div>
    </div>
  </div>

  <!-- MODAL 2: PREVISUALIZADOR GOLDEN UX DE CORREO HTML B2B DESPACHO AL CLIENTE -->
  <div v-if="modalDespachoB2BState.show" class="fixed inset-0 bg-black/80 backdrop-blur-md z-[200] flex items-center justify-center p-4">
    <div class="bg-[#0f1629] border border-white/10 rounded-2xl w-full max-w-3xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden animate-in fade-in zoom-in duration-200">
      <div class="p-4 border-b border-white/10 bg-[#0a0f1e] flex justify-between items-center">
        <div class="flex items-center gap-3">
          <div class="w-8 h-8 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400 font-bold">
            ✉️
          </div>
          <div>
            <h3 class="text-sm font-bold text-white uppercase tracking-wider font-display">Despacho Dossier B2B a Cliente</h3>
            <p class="text-[10px] text-slate-400 font-mono">Previsualización de Correo HTML Corporativo</p>
          </div>
        </div>
        <button @click="modalDespachoB2BState.show = false" class="text-slate-400 hover:text-white text-lg font-bold p-1">✕</button>
      </div>

      <div class="p-6 overflow-y-auto space-y-4 flex-1">
        <!-- Form Header Inputs -->
        <div class="space-y-3 bg-black/40 p-4 rounded-xl border border-white/5 text-xs">
          <div>
            <label class="block text-[10px] text-slate-400 font-bold uppercase mb-1">Para (Cliente Contacto):</label>
            <input type="email" v-model="modalDespachoB2BState.para" class="w-full bg-[#050810] border border-white/10 rounded-lg p-2 text-xs text-white outline-none focus:border-emerald-500/50" />
          </div>
          <div>
            <label class="block text-[10px] text-slate-400 font-bold uppercase mb-1">Con Copia (CC):</label>
            <input type="text" v-model="modalDespachoB2BState.cc" class="w-full bg-[#050810] border border-white/10 rounded-lg p-2 text-xs text-slate-300 outline-none" />
          </div>
          <div>
            <label class="block text-[10px] text-slate-400 font-bold uppercase mb-1">Asunto:</label>
            <input type="text" v-model="modalDespachoB2BState.asunto" class="w-full bg-[#050810] border border-white/10 rounded-lg p-2 text-xs font-bold text-emerald-400 outline-none" />
          </div>
        </div>

        <!-- Simulated HTML Email View -->
        <div class="bg-slate-900 border border-white/10 rounded-xl p-6 space-y-4 text-xs text-slate-200">
          <div class="border-b border-white/10 pb-3 flex justify-between items-center">
            <span class="font-black text-amber-400 tracking-wider">GRÚAS SAN PABLO • LEANGLOBAL</span>
            <span class="text-[10px] text-slate-500 font-mono">{{ new Date().toLocaleDateString() }}</span>
          </div>
          
          <p>Estimado/a <strong>{{ modalDespachoB2BState.destinatario }}</strong>,</p>
          <p class="text-slate-300">Junto con saludar, adjuntamos formalmente el <strong>Dossier de Acreditaciones de Recursos</strong> (Empresa, Maquinarias y Personal Operador/Rigger) para la ejecución del servicio <strong>{{ antecedentes.identificador_formal || opportunity.codi_proyecto || 'GSP' }}</strong> en faena <strong>{{ siteVisit.obra_nombre || 'Obra Terreno' }}</strong>.</p>
          
          <!-- Summary Table inside email preview -->
          <div class="bg-black/50 p-3 rounded-lg border border-white/5 space-y-2">
            <span class="text-[10px] font-bold text-emerald-400 uppercase tracking-wider block">Resumen de Acreditaciones Verificadas:</span>
            <div class="grid grid-cols-3 gap-2 text-[11px]">
              <div class="bg-white/5 p-2 rounded">
                <strong class="block text-white">🏢 Empresa</strong>
                <span class="text-emerald-400 font-bold">100% Vigente</span>
              </div>
              <div class="bg-white/5 p-2 rounded">
                <strong class="block text-amber-300">🚚 Equipos</strong>
                <span class="text-emerald-400 font-bold">100% Vigente</span>
              </div>
              <div class="bg-white/5 p-2 rounded">
                <strong class="block text-emerald-300">👷 Personal</strong>
                <span class="text-emerald-400 font-bold">100% Vigente</span>
              </div>
            </div>
          </div>

          <p class="text-slate-400 text-[11px]">Atentamente,<br><strong class="text-white">Equipo de Operaciones & Acreditaciones — Grúas San Pablo</strong></p>
        </div>
      </div>

      <div class="p-4 border-t border-white/10 bg-[#0a0f1e] flex justify-end gap-3">
        <button @click="modalDespachoB2BState.show = false" class="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold rounded-lg text-xs uppercase tracking-wider">
          Cancelar
        </button>
        <button @click="confirmarEnvioCorreoB2B" :disabled="modalDespachoB2BState.enviando" class="px-5 py-2.5 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-black rounded-lg text-xs uppercase tracking-widest transition-all flex items-center gap-2 shadow-lg shadow-emerald-500/20">
          <span v-if="modalDespachoB2BState.enviando" class="w-3.5 h-3.5 border-2 border-slate-950 border-t-transparent rounded-full animate-spin"></span>
          <span>{{ modalDespachoB2BState.enviando ? 'Enviando Correo...' : '✉️ Confirmar y Despachar Correo B2B' }}</span>
        </button>
      </div>
    </div>
  </div>

  <!-- MODAL 3: VINCULAR DOCUMENTO EXISTENTE DEL REPOSITORIO DE FICHA -->
  <div v-if="modalVincularState.show" class="fixed inset-0 bg-black/80 backdrop-blur-md z-[200] flex items-center justify-center p-4">
    <div class="bg-[#0f1629] border border-white/10 rounded-2xl w-full max-w-lg flex flex-col shadow-2xl overflow-hidden animate-in fade-in zoom-in duration-200">
      <div class="p-4 border-b border-white/10 bg-[#0a0f1e] flex justify-between items-center">
        <div class="flex items-center gap-3">
          <div class="w-8 h-8 rounded-lg bg-purple-500/10 border border-purple-500/30 flex items-center justify-center text-purple-400 font-bold">
            🔗
          </div>
          <div>
            <h3 class="text-sm font-bold text-white uppercase tracking-wider font-display">Vincular Documento Disponible</h3>
            <p class="text-[10px] text-purple-300 font-bold font-mono">Expediente: {{ modalVincularState.entityName }} ({{ modalVincularState.categoria }})</p>
          </div>
        </div>
        <button @click="modalVincularState.show = false" class="text-slate-400 hover:text-white text-lg font-bold p-1">✕</button>
      </div>

      <div class="p-5 space-y-3">
        <div class="flex justify-between items-center text-xs">
          <span class="text-slate-300">Documento exigido: <strong class="text-amber-400 font-bold">{{ modalVincularState.docName }}</strong></span>
          <span class="text-[10px] text-slate-400 font-mono">{{ filteredDocumentosDisponibles.length }} archivos en expediente</span>
        </div>

        <!-- Live Search Input -->
        <div class="relative">
          <input 
            type="text" 
            v-model="modalVincularState.searchQuery" 
            placeholder="🔍 Buscar documento por nombre o código en expediente..." 
            class="w-full bg-[#050810] border border-white/10 rounded-xl px-3 py-2.5 text-xs text-white outline-none focus:border-purple-500/50 transition-all" 
          />
        </div>

        <!-- Document List Filtered -->
        <div class="space-y-2 max-h-64 overflow-y-auto pr-1">
          <div 
            v-for="dObj in filteredDocumentosDisponibles" 
            :key="dObj.id" 
            @click="vincularDocumentoSeleccionado(dObj)" 
            class="p-3 bg-black/40 hover:bg-purple-500/10 border border-white/5 hover:border-purple-500/40 rounded-xl cursor-pointer transition-all flex justify-between items-center text-xs"
          >
            <div>
              <div class="flex items-center gap-2">
                <span class="text-xs font-bold text-white block">{{ dObj.nombre }}</span>
                <span class="text-[9px] bg-white/5 text-slate-400 font-mono px-1.5 py-0.5 rounded border border-white/5">{{ dObj.codigo }}</span>
              </div>
              <span class="text-[10px] text-slate-400 font-mono mt-0.5 block">Vigencia/Emisión: {{ dObj.fecha }}</span>
            </div>
            <button @click.stop="vincularDocumentoSeleccionado(dObj)" type="button" class="cursor-pointer text-[10px] bg-purple-500/20 hover:bg-purple-500/40 text-purple-300 border border-purple-500/40 px-2.5 py-1 rounded-lg font-bold uppercase transition-all flex items-center gap-1">
              <span>🔗 Vincular</span>
            </button>
          </div>
          <div v-if="filteredDocumentosDisponibles.length === 0" class="text-xs text-slate-500 italic p-4 text-center">
            No se encontraron documentos que coincidan con la búsqueda.
          </div>
        </div>
      </div>

      <div class="p-4 border-t border-white/10 bg-[#0a0f1e] flex justify-end">
        <button @click="modalVincularState.show = false" class="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold rounded-lg text-xs uppercase tracking-wider">
          Cancelar
        </button>
      </div>
    </div>
  </div>

  <!-- MODAL POPUP: DETALLE DE ACREDITACIONES DE RECURSO (INSPECT-ON-CLICK / SPEC 16) -->
  <div v-if="modalAcreditacionDetalle.visible" class="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm pointer-events-auto" @click.self="cerrarDetalleAcreditacion">
    <div class="bg-[#0c1224] border border-white/20 rounded-2xl w-full max-w-xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150 flex flex-col max-h-[90vh]">
      
      <!-- Cabecera del Diálogo -->
      <div class="px-5 py-4 border-b border-white/10 bg-[#080d1a] flex items-center justify-between">
        <div class="flex items-center gap-3">
          <div class="w-10 h-10 rounded-xl flex items-center justify-center text-xl font-bold shadow-inner" :class="modalAcreditacionDetalle.tipo === 'equipo' ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30' : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'">
            {{ modalAcreditacionDetalle.tipo === 'equipo' ? '🚜' : '👷' }}
          </div>
          <div>
            <h3 class="text-sm font-bold text-white leading-snug">{{ modalAcreditacionDetalle.titulo }}</h3>
            <p class="text-xs text-slate-400 font-mono mt-0.5">{{ modalAcreditacionDetalle.subtitulo }}</p>
          </div>
        </div>
        <div class="flex items-center gap-2">
          <span v-if="modalAcreditacionDetalle.semaforo === 'GREEN'" class="bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 px-2 py-0.5 rounded text-[11px] font-bold">🟢 Habilitado</span>
          <span v-else-if="modalAcreditacionDetalle.semaforo === 'YELLOW'" class="bg-amber-500/20 text-amber-300 border border-amber-500/30 px-2 py-0.5 rounded text-[11px] font-bold">🟡 Por Vencer (≤30d)</span>
          <span v-else class="bg-red-500/20 text-red-300 border border-red-500/30 px-2 py-0.5 rounded text-[11px] font-bold">🔴 No Acreditado / Vencido</span>
          <button @click="cerrarDetalleAcreditacion" class="w-8 h-8 rounded-lg bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white flex items-center justify-center transition-colors cursor-pointer text-sm font-bold ml-1">✕</button>
        </div>
      </div>

      <!-- Cuerpo: Lista de Documentos Críticos -->
      <div class="p-5 space-y-3 overflow-y-auto flex-1">
        <div class="flex items-center justify-between text-xs text-slate-400 font-semibold px-1">
          <span>Matriz de Documentación Crítica</span>
          <span class="font-mono text-[11px] text-amber-400">Regla: 🟡 ≤30 días / 🔴 Vencido</span>
        </div>

        <div class="space-y-2">
          <div v-for="(doc, idx) in modalAcreditacionDetalle.docs" :key="'m-doc-'+idx" class="bg-[#060a14] border border-white/5 hover:border-white/15 p-3 rounded-xl flex items-center justify-between gap-3 transition-colors">
            <div class="flex items-center gap-3 min-w-0">
              <span class="text-base">📄</span>
              <div class="min-w-0">
                <div class="text-xs font-bold text-white truncate">{{ doc.nombre }}</div>
                <div class="text-xs text-slate-400 font-mono flex items-center gap-2 mt-1">
                  <span>Vence: <strong class="text-slate-200">{{ doc.fecha_venc }}</strong></span>
                  <span>•</span>
                  <span :class="doc.estado === 'RED' ? 'text-red-400 font-bold' : (doc.estado === 'YELLOW' ? 'text-amber-400 font-bold' : 'text-emerald-400')">
                    {{ doc.dias < 0 ? `Vencido hace ${Math.abs(doc.dias)} días` : (doc.dias <= 30 ? `Expira en ${doc.dias} días` : `Vigente (${doc.dias} días)`) }}
                  </span>
                </div>
              </div>
            </div>

            <div class="flex items-center gap-2 flex-shrink-0">
              <span v-if="doc.estado === 'GREEN'" class="bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-2 py-0.5 rounded text-[10px] font-bold">🟢 VIG</span>
              <span v-else-if="doc.estado === 'YELLOW'" class="bg-amber-500/10 text-amber-400 border border-amber-500/20 px-2 py-0.5 rounded text-[10px] font-bold">🟡 VNC</span>
              <span v-else class="bg-red-500/10 text-red-400 border border-red-500/20 px-2 py-0.5 rounded text-[10px] font-bold">🔴 VNC</span>
            </div>
          </div>
        </div>
      </div>

      <!-- Pie del Diálogo -->
      <div class="px-5 py-3 border-t border-white/10 bg-[#080d1a] flex justify-between items-center text-xs">
        <span class="text-[11px] text-slate-400 font-mono">Trazabilidad FES & Acreditaciones GSP</span>
        <button @click="cerrarDetalleAcreditacion" class="px-4 py-1.5 bg-slate-800 hover:bg-slate-700 text-white font-bold rounded-lg text-xs transition-colors cursor-pointer">
          Cerrar
        </button>
      </div>
    </div>
  </div>

  <!-- MODAL DESPACHO FORMAL DE ORDEN DE TRABAJO (OT) -->
  <div v-if="showModalEnviarOT" class="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-fadeIn">
    <div class="bg-[#0b1021] border border-amber-500/40 rounded-2xl w-full max-w-2xl overflow-hidden shadow-2xl shadow-black space-y-0">
      
      <!-- Header -->
      <div class="bg-[#050810] px-5 py-4 border-b border-white/10 flex justify-between items-center">
        <div class="flex items-center gap-3">
          <span class="text-2xl">📧</span>
          <div>
            <h3 class="text-sm font-black text-white uppercase tracking-wider flex items-center gap-2">
              Despachar Orden de Trabajo
              <span class="text-xs font-mono px-2 py-0.5 bg-amber-500/20 text-amber-300 rounded border border-amber-500/30 font-bold">
                V{{ selectedOTVersionForEmail?.version }}
              </span>
            </h3>
            <p class="text-[11px] text-slate-400">
              Envío oficial de la OT y resumen de operaciones a la tripulación, patio y mandante.
            </p>
          </div>
        </div>
        <button @click="showModalEnviarOT = false" class="text-slate-400 hover:text-white text-xl p-1 font-bold cursor-pointer">✕</button>
      </div>

      <!-- Body -->
      <div class="p-5 space-y-4 max-h-[70vh] overflow-y-auto text-xs">
        
        <!-- Destinatarios Tags -->
        <div class="space-y-1.5">
          <label class="block font-bold text-slate-300 uppercase tracking-wider text-[10px]">
            Destinatarios de Notificación *
          </label>
          <div class="flex flex-wrap gap-1.5 p-2 bg-[#050810] rounded-lg border border-white/10 min-h-[42px] items-center">
            <span 
              v-for="(dest, idx) in formDespachoOT.destinatarios" 
              :key="'dest-'+idx"
              class="bg-blue-500/20 text-blue-300 border border-blue-500/30 px-2 py-0.5 rounded text-[11px] font-mono flex items-center gap-1.5"
            >
              <span>{{ dest }}</span>
              <button @click="eliminarDestinatarioOT(idx)" type="button" class="hover:text-red-400 font-bold text-xs cursor-pointer">×</button>
            </span>
          </div>
          <div class="flex gap-2 mt-1.5">
            <input 
              type="email" 
              v-model="formDespachoOT.nuevoEmail" 
              @keyup.enter="agregarDestinatarioOT" 
              placeholder="Agregar otro correo (ej: supervisor@mandante.cl) y presionar Enter..."
              class="flex-1 bg-[#050810] border border-white/10 rounded-lg px-3 py-1.5 text-xs text-white outline-none focus:border-amber-500/50"
            />
            <button 
              @click="agregarDestinatarioOT" 
              type="button" 
              class="px-3 py-1.5 bg-white/10 hover:bg-white/20 text-white rounded-lg font-bold text-xs cursor-pointer"
            >
              + Añadir
            </button>
          </div>
        </div>

        <!-- Asunto -->
        <div class="space-y-1.5">
          <label class="block font-bold text-slate-300 uppercase tracking-wider text-[10px]">
            Asunto del Mensaje *
          </label>
          <input 
            type="text" 
            v-model="formDespachoOT.asunto" 
            class="w-full bg-[#050810] border border-white/10 rounded-lg px-3 py-2 text-xs text-white font-medium outline-none focus:border-amber-500/50 font-sans"
          />
        </div>

        <!-- Cuerpo -->
        <div class="space-y-1.5">
          <label class="block font-bold text-slate-300 uppercase tracking-wider text-[10px]">
            Mensaje / Instrucciones Adicionales
          </label>
          <textarea 
            v-model="formDespachoOT.cuerpo_adicional" 
            rows="4" 
            class="w-full bg-[#050810] border border-white/10 rounded-lg p-3 text-xs text-slate-200 outline-none focus:border-amber-500/50 resize-none font-sans leading-relaxed"
          ></textarea>
        </div>

        <!-- Adjunto Preview -->
        <div class="bg-amber-500/10 border border-amber-500/30 rounded-lg p-3 flex items-center justify-between text-xs">
          <div class="flex items-center gap-2.5">
            <span class="text-lg">📎</span>
            <div>
              <div class="font-bold text-white font-mono">{{ selectedOTVersionForEmail?.nombre_archivo }}</div>
              <div class="text-[10px] text-amber-300/80">Documento PDF oficial de la OT adjunto automáticamente</div>
            </div>
          </div>
          <a 
            :href="selectedOTVersionForEmail?.id_doc ? getFullStaticUrl(`/archivo/ver/${selectedOTVersionForEmail.id_doc}`) : getFullStaticUrl(selectedOTVersionForEmail?.url)" 
            target="_blank" 
            class="text-blue-400 hover:underline font-bold text-[11px]"
          >
            👁️ Previsualizar
          </a>
        </div>
      </div>

      <!-- Footer -->
      <div class="bg-[#050810] px-5 py-3.5 border-t border-white/10 flex justify-end items-center gap-3">
        <button 
          @click="showModalEnviarOT = false" 
          type="button" 
          class="px-4 py-2 bg-white/5 hover:bg-white/10 text-slate-300 rounded-lg font-bold text-xs cursor-pointer transition-colors"
        >
          Cancelar
        </button>
        <button 
          @click="despacharOTPorCorreo" 
          :disabled="enviandoOT || formDespachoOT.destinatarios.length === 0" 
          type="button" 
          class="px-5 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black rounded-lg text-xs uppercase tracking-wider transition-all shadow-lg shadow-emerald-500/20 flex items-center gap-2 cursor-pointer disabled:opacity-50"
        >
          <span v-if="enviandoOT" class="animate-spin">⏳</span>
          <span v-else>🚀</span>
          <span>{{ enviandoOT ? 'Despachando Correo...' : 'Confirmar y Despachar OT' }}</span>
        </button>
      </div>
    </div>
  </div>

  <!-- MODAL DE MAPA DE VIAJE & TELEMETRÍA GPS -->
  <ModalMapaViaje 
    v-model:visible="modalMapaViajeAbierto" 
    :viaje="viajeSeleccionadoParaMapa" 
    :viajes-lista="viajesProyecto"
    @close="modalMapaViajeAbierto = false" 
  />

  <!-- MODAL VISOR DE REPORT DIARIO & FIRMA MANDANTE (EDITABLE CON PIN FES) -->
  <ModalVisorReport
    :visible="modalVisorReportAbierto"
    :report="reportSeleccionadoParaVisor"
    :readonly="false"
    @close="modalVisorReportAbierto = false"
    @report-validado="onReportValidado"
  />

  <!-- MODAL NORMALIZAR / ADJUNTAR EVIDENCIA FÍSICA A REPORTE -->
  <div v-if="mostrarModalAdjuntarEvidencia" class="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
    <div class="bg-[#0b1021] border border-amber-500/40 rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl animate-in fade-in zoom-in duration-200">
      <div class="bg-gradient-to-r from-amber-950/80 to-[#0b1021] border-b border-white/10 px-6 py-4 flex justify-between items-center">
        <div class="flex items-center gap-3">
          <div class="w-9 h-9 rounded-lg bg-amber-500/20 border border-amber-500/30 flex items-center justify-center text-lg">
            📎
          </div>
          <div>
            <h3 class="text-sm font-black text-white uppercase tracking-wider font-mono">Normalizar Evidencia Física</h3>
            <p class="text-[11px] text-slate-300">
              Día {{ reportParaEvidencia?.dia_correlativo || 1 }} • {{ formatearFechaCorta(reportParaEvidencia?.fecha_reporte) }} • {{ reportParaEvidencia?.equipo_patente || 'Grúa' }}
            </p>
          </div>
        </div>
        <button @click="cerrarModalAdjuntarEvidencia" class="text-slate-400 hover:text-white text-lg font-bold">✕</button>
      </div>

      <div class="p-6 space-y-4 text-slate-200">
        <div class="bg-amber-500/10 border border-amber-500/25 rounded-xl p-3 text-xs space-y-1">
          <p class="text-amber-300 font-bold flex items-center gap-1.5">
            <span>ℹ️</span>
            <span>Respaldo Documental de Terreno</span>
          </p>
          <p class="text-slate-300 leading-relaxed">
            Adjunte el escaneo o fotografía legible de la boleta o reporte físico en papel con la firma y timbre del supervisor mandante.
          </p>
        </div>

        <div>
          <label class="block text-xs font-mono font-bold text-slate-300 uppercase mb-1.5">
            Archivo Escaneado (PDF o Imagen PNG/JPG) <span class="text-amber-400">*</span>
          </label>
          <input 
            type="file" 
            ref="archivoEvidenciaInputRef" 
            accept=".pdf,.png,.jpg,.jpeg" 
            @change="onArchivoEvidenciaChange"
            class="w-full text-xs text-slate-300 file:mr-3 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-xs file:font-mono file:font-bold file:bg-amber-500 file:text-slate-950 hover:file:bg-amber-400 file:cursor-pointer bg-[#050810] border border-white/20 rounded-lg p-2 outline-none"
          />
          <p v-if="archivoEvidenciaSeleccionado" class="text-xs text-emerald-400 mt-1 font-mono">
            ✓ Archivo cargado: {{ archivoEvidenciaSeleccionado.name }} ({{ (archivoEvidenciaSeleccionado.size / 1024).toFixed(1) }} KB)
          </p>
        </div>

        <div>
          <label class="block text-xs font-mono font-bold text-slate-300 uppercase mb-1">Observaciones / Notas de Validación</label>
          <textarea 
            v-model="notasEvidenciaInput" 
            rows="3" 
            placeholder="ej. Boleta física N° 48192 firmada por supervisor mandante en faena conforme." 
            class="w-full bg-[#050810] border border-white/20 rounded-lg p-3 text-xs text-white font-sans focus:border-amber-400 outline-none"
          ></textarea>
        </div>

        <div class="flex justify-end gap-2 pt-2 border-t border-white/10">
          <button 
            type="button" 
            @click="cerrarModalAdjuntarEvidencia" 
            class="px-4 py-2 rounded-lg bg-slate-800 text-slate-300 hover:text-white text-xs font-mono border border-white/10 transition-colors"
          >
            Cancelar
          </button>
          <button 
            type="button" 
            :disabled="!archivoEvidenciaSeleccionado || guardandoEvidencia" 
            @click="guardarEvidenciaFisica" 
            class="px-5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 disabled:cursor-not-allowed text-slate-950 font-black text-xs font-mono shadow-md transition-all flex items-center gap-1.5"
          >
            <span v-if="guardandoEvidencia" class="animate-spin">⏳</span>
            <span>{{ guardandoEvidencia ? 'Subiendo y Validando...' : 'Guardar y Validar Reporte' }}</span>
          </button>
        </div>
      </div>
    </div>
  </div>

  <!-- MODAL REGULARIZACIÓN MANUAL DIRECTA DE REPORTE FÍSICO -->
  <div v-if="mostrarModalRegularizarManual" class="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 overflow-y-auto">
    <div class="bg-[#0b1021] border border-amber-500/40 rounded-2xl w-full max-w-2xl overflow-hidden shadow-2xl animate-in fade-in zoom-in duration-200 my-8">
      <div class="bg-gradient-to-r from-amber-950/80 to-[#0b1021] border-b border-white/10 px-6 py-4 flex justify-between items-center">
        <div class="flex items-center gap-3">
          <div class="w-9 h-9 rounded-lg bg-amber-500/20 border border-amber-500/30 flex items-center justify-center text-lg">
            ➕
          </div>
          <div>
            <h3 class="text-sm font-black text-white uppercase tracking-wider font-mono">Regularizar Reporte Diario Físico</h3>
            <p class="text-[11px] text-slate-300">Cargar jornada de izaje manual con o sin respaldo escaneado</p>
          </div>
        </div>
        <button @click="mostrarModalRegularizarManual = false" class="text-slate-400 hover:text-white text-lg font-bold">✕</button>
      </div>

      <div class="p-6 space-y-4 text-slate-200 max-h-[80vh] overflow-y-auto">
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label class="block text-xs font-mono font-bold text-slate-300 uppercase mb-1">Fecha Operativa <span class="text-amber-400">*</span></label>
            <input v-model="formRegularizar.fecha_reporte" type="date" class="w-full bg-[#050810] border border-white/20 rounded-lg px-3 py-2 text-xs text-white font-mono focus:border-amber-400 outline-none" />
          </div>
          <div>
            <label class="block text-xs font-mono font-bold text-slate-300 uppercase mb-1">Día Correlativo</label>
            <input v-model.number="formRegularizar.dia_correlativo" type="number" min="1" placeholder="ej. 1" class="w-full bg-[#050810] border border-white/20 rounded-lg px-3 py-2 text-xs text-white font-mono focus:border-amber-400 outline-none" />
          </div>
          <div>
            <label class="block text-xs font-mono font-bold text-slate-300 uppercase mb-1">Equipo / Grúa</label>
            <select v-model="formRegularizar.id_equipo" class="w-full bg-[#050810] border border-white/20 rounded-lg px-3 py-2 text-xs text-white font-mono focus:border-amber-400 outline-none">
              <option :value="null">-- Seleccionar Equipo --</option>
              <option v-for="eq in listaEquiposUnicosReports" :key="eq.id_equipo" :value="eq.id_equipo">
                {{ eq.patente }} - {{ eq.modelo }}
              </option>
            </select>
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label class="block text-xs font-mono font-bold text-slate-300 uppercase mb-1">Hora Inicio Servicio <span class="text-amber-400">*</span></label>
            <input v-model="formRegularizar.hora_inicio" type="time" class="w-full bg-[#050810] border border-white/20 rounded-lg px-3 py-2 text-xs text-white font-mono focus:border-amber-400 outline-none" />
          </div>
          <div>
            <label class="block text-xs font-mono font-bold text-slate-300 uppercase mb-1">Hora Término Servicio <span class="text-amber-400">*</span></label>
            <input v-model="formRegularizar.hora_termino" type="time" class="w-full bg-[#050810] border border-white/20 rounded-lg px-3 py-2 text-xs text-white font-mono focus:border-amber-400 outline-none" />
          </div>
          <div>
            <label class="block text-xs font-mono font-bold text-slate-300 uppercase mb-1">Colación (Horas)</label>
            <input v-model.number="formRegularizar.horas_colacion" type="number" step="0.5" min="0" placeholder="1.0" class="w-full bg-[#050810] border border-white/20 rounded-lg px-3 py-2 text-xs text-white font-mono focus:border-amber-400 outline-none" />
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-mono font-bold text-slate-300 uppercase mb-1">Horómetro Inicial ➔ Final</label>
            <div class="grid grid-cols-2 gap-2">
              <input v-model="formRegularizar.horometro_inicio" type="number" step="0.1" placeholder="Inicio" class="w-full bg-[#050810] border border-white/20 rounded-lg px-3 py-2 text-xs text-white font-mono focus:border-amber-400 outline-none" />
              <input v-model="formRegularizar.horometro_termino" type="number" step="0.1" placeholder="Fin" class="w-full bg-[#050810] border border-white/20 rounded-lg px-3 py-2 text-xs text-white font-mono focus:border-amber-400 outline-none" />
            </div>
          </div>
          <div>
            <label class="block text-xs font-mono font-bold text-slate-300 uppercase mb-1">Supervisor Mandante / Cargo</label>
            <div class="grid grid-cols-2 gap-2">
              <input v-model="formRegularizar.cliente_nombre" type="text" placeholder="Nombre" class="w-full bg-[#050810] border border-white/20 rounded-lg px-3 py-2 text-xs text-white font-sans focus:border-amber-400 outline-none" />
              <input v-model="formRegularizar.cliente_cargo" type="text" placeholder="Cargo" class="w-full bg-[#050810] border border-white/20 rounded-lg px-3 py-2 text-xs text-white font-sans focus:border-amber-400 outline-none" />
            </div>
          </div>
        </div>

        <div>
          <label class="block text-xs font-mono font-bold text-slate-300 uppercase mb-1">Observaciones / Trabajos Realizados</label>
          <textarea v-model="formRegularizar.observacion_trabajo" rows="2" placeholder="Detalle de maniobras de izaje y condiciones de faena..." class="w-full bg-[#050810] border border-white/20 rounded-lg p-2.5 text-xs text-white font-sans focus:border-amber-400 outline-none"></textarea>
        </div>

        <div class="border-t border-white/10 pt-3">
          <label class="block text-xs font-mono font-bold text-slate-300 uppercase mb-1.5">
            📎 Adjuntar Respaldo Físico (PDF o Imagen Opcional)
          </label>
          <input 
            type="file" 
            ref="archivoRegularizarInputRef" 
            accept=".pdf,.png,.jpg,.jpeg" 
            @change="onArchivoRegularizarChange"
            class="w-full text-xs text-slate-300 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-mono file:font-bold file:bg-amber-500 file:text-slate-950 hover:file:bg-amber-400 file:cursor-pointer bg-[#050810] border border-white/20 rounded-lg p-2 outline-none"
          />
          <p v-if="archivoRegularizarSeleccionado" class="text-xs text-emerald-400 mt-1 font-mono">
            ✓ Adjunto: {{ archivoRegularizarSeleccionado.name }} (Validación inmediata)
          </p>
        </div>

        <div class="flex justify-end gap-2 pt-3 border-t border-white/10">
          <button 
            type="button" 
            @click="mostrarModalRegularizarManual = false" 
            class="px-4 py-2 rounded-lg bg-slate-800 text-slate-300 hover:text-white text-xs font-mono border border-white/10 transition-colors"
          >
            Cancelar
          </button>
          <button 
            type="button" 
            :disabled="!formRegularizar.fecha_reporte || !formRegularizar.hora_inicio || !formRegularizar.hora_termino || guardandoRegularizacion" 
            @click="guardarRegularizacionManual" 
            class="px-5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 disabled:cursor-not-allowed text-slate-950 font-black text-xs font-mono shadow-md transition-all flex items-center gap-1.5"
          >
            <span v-if="guardandoRegularizacion" class="animate-spin">⏳</span>
            <span>{{ guardandoRegularizacion ? 'Guardando...' : 'Crear y Regularizar Reporte' }}</span>
          </button>
        </div>
      </div>
    </div>
  </div>

  <!-- MODAL CARÁTULA OFICIAL DE ESTADO DE PAGO (EDP) (Spec 38 — SOLO LECTURA EN KANBAN) -->
  <ModalCaratulaEDP
    :visible="modalCaratulaEDPAbierto"
    :edp-data="edpData"
    :solo-lectura="false"
    @close="modalCaratulaEDPAbierto = false"
    @edp-actualizado="cargarResumenEDP"
  />

  <!-- MODAL DESPACHO WHATSAPP (Spec 50) -->
  <ModalDespachoWhatsApp
    :visible="modalWhatsAppVisible"
    :datos="datosWhatsAppModal"
    @cerrar="modalWhatsAppVisible = false"
    @enviado="onWhatsAppDespachado"
  />

  <!-- NOTA: ModalITS ahora se renderiza de forma nativa e inline dentro del Paso 1 de Sub-tab 7 (Liquidación) -->

  <!-- MODAL ADJUNTAR ORDEN DE COMPRA (OC / HES MANDANTE) -->
  <div v-if="mostrarModalOC" class="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
    <div class="bg-[#0b1021] border border-blue-500/40 rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl animate-in fade-in zoom-in duration-200">
      <div class="bg-gradient-to-r from-blue-950 to-[#0b1021] border-b border-white/10 px-6 py-4 flex justify-between items-center">
        <div class="flex items-center gap-3">
          <div class="w-9 h-9 rounded-lg bg-blue-500/20 border border-blue-500/30 flex items-center justify-center text-lg">
            📑
          </div>
          <div>
            <h3 class="text-sm font-black text-white uppercase tracking-wider font-mono">Adjuntar Orden de Compra (OC / HES)</h3>
            <p class="text-[11px] text-slate-400">Respaldo legal mandante para emitir DTE</p>
          </div>
        </div>
        <button @click="mostrarModalOC = false" class="text-slate-400 hover:text-white text-lg font-bold">✕</button>
      </div>

      <div class="p-6 space-y-4">
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-mono font-bold text-slate-300 uppercase mb-1">N° Orden de Compra <span class="text-red-400">*</span></label>
            <input v-model="formOC.numero_oc" type="text" placeholder="ej. OC-88491 / HES-492" class="w-full bg-[#050810] border border-white/20 rounded-lg px-3 py-2 text-sm text-white font-mono focus:border-blue-400 outline-none" />
          </div>
          <div>
            <label class="block text-xs font-mono font-bold text-slate-300 uppercase mb-1">Fecha Emisión</label>
            <input v-model="formOC.fecha_emision" type="date" class="w-full bg-[#050810] border border-white/20 rounded-lg px-3 py-2 text-sm text-white font-mono focus:border-blue-400 outline-none" />
          </div>
        </div>

        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-mono font-bold text-slate-300 uppercase mb-1">Monto Neto (CLP)</label>
            <input v-model.number="formOC.monto_neto" type="number" step="1000" class="w-full bg-[#050810] border border-white/20 rounded-lg px-3 py-2 text-sm text-emerald-400 font-mono font-bold focus:border-blue-400 outline-none" />
          </div>
          <div>
            <label class="block text-xs font-mono font-bold text-slate-300 uppercase mb-1">Centro Costo / Faena</label>
            <input v-model="formOC.centro_costo" type="text" placeholder="ej. Faena Los Bronces" class="w-full bg-[#050810] border border-white/20 rounded-lg px-3 py-2 text-sm text-white font-mono focus:border-blue-400 outline-none" />
          </div>
        </div>

        <div>
          <label class="block text-xs font-mono font-bold text-slate-300 uppercase mb-1">Archivo Respaldo (PDF OC Mandante)</label>
          <div class="flex items-center gap-3">
            <input type="file" accept=".pdf,.doc,.docx" @change="onArchivoOCSeleccionado" class="text-xs text-slate-300 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-blue-600 file:text-white hover:file:bg-blue-500 cursor-pointer" />
            <span v-if="subiendoArchivoOC" class="text-xs text-amber-400 animate-pulse font-mono">Subiendo...</span>
            <span v-else-if="formOC.archivo?.nombre" class="text-xs text-emerald-400 font-mono">✔ {{ formOC.archivo.nombre }}</span>
          </div>
        </div>

        <div>
          <label class="block text-xs font-mono font-bold text-slate-300 uppercase mb-1">Observaciones</label>
          <textarea v-model="formOC.observaciones" rows="2" placeholder="Notas sobre la OC o condiciones especiales..." class="w-full bg-[#050810] border border-white/20 rounded-lg px-3 py-2 text-xs text-white placeholder:text-slate-600 focus:border-blue-400 outline-none"></textarea>
        </div>
      </div>

      <div class="bg-[#050810] border-t border-white/10 px-6 py-3 flex justify-end gap-3">
        <button type="button" @click="mostrarModalOC = false" class="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs font-bold uppercase cursor-pointer">
          Cancelar
        </button>
        <button type="button" @click="guardarOC" :disabled="subiendoArchivoOC" class="px-5 py-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white rounded-lg text-xs font-black uppercase tracking-wider flex items-center gap-1.5 cursor-pointer shadow-lg shadow-blue-600/30">
          <span>💾</span>
          <span>Guardar OC</span>
        </button>
      </div>
    </div>
  </div>

  <!-- MODAL: EXTENSIÓN DE SERVICIO (SPEC 84) -->
  <div v-if="mostrarModalExtensionServicio" class="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
    <div class="bg-[#0a0f1e] border border-indigo-500/40 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden animate-fade-in">
      <!-- Header del modal -->
      <div class="bg-[#050810] border-b border-white/10 px-6 py-4 flex items-center justify-between">
        <div class="flex items-center gap-2.5">
          <span class="text-xl">➕</span>
          <div>
            <h3 class="text-base font-black text-white uppercase tracking-wider font-mono">
              Extensión de Duración del Servicio
            </h3>
            <p class="text-xs text-slate-400">
              Agrega jornadas adicionales a la OT sin reiniciar el negocio
            </p>
          </div>
        </div>
        <button @click="mostrarModalExtensionServicio = false" class="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-white/10 text-lg cursor-pointer">
          ✕
        </button>
      </div>

      <!-- Formulario de extensión -->
      <div class="p-6 space-y-4 text-xs">
        <!-- Resumen de fechas actuales -->
        <div class="bg-indigo-950/30 border border-indigo-500/30 rounded-xl p-3.5 space-y-2">
          <div class="flex justify-between items-center text-slate-300">
            <span>📅 Salida / Inicio Planificado:</span>
            <span class="font-mono font-bold text-white">{{ operacionesAssignment.fecha_salida_plan || 'Sin fecha' }}</span>
          </div>
          <div class="flex justify-between items-center text-slate-300">
            <span>🏁 Término Planificado Actual:</span>
            <span class="font-mono font-bold text-amber-300">{{ operacionesAssignment.fecha_fin_plan || operacionesAssignment.fecha_salida_plan || 'Sin fecha' }}</span>
          </div>
          <div class="flex justify-between items-center text-slate-300 border-t border-indigo-500/20 pt-2">
            <span>📊 Días Hábiles Actuales OT:</span>
            <span class="font-mono font-bold text-indigo-300">{{ planDiarioGenerado.length || 1 }} día(s)</span>
          </div>
        </div>

        <!-- Días a adicionar -->
        <div>
          <label class="block text-xs font-mono font-bold text-slate-300 uppercase mb-1">
            Días Adicionales a Sumar <span class="text-red-400">*</span>
          </label>
          <div class="flex items-center gap-3">
            <input
              v-model.number="formExtension.dias_adicionales"
              type="number"
              min="1"
              max="30"
              @input="recalcularNuevaFechaFinExtension"
              class="w-28 bg-[#050810] border border-white/20 rounded-lg px-3 py-2 text-sm text-center text-indigo-400 font-mono font-black focus:border-indigo-400 outline-none"
            />
            <span class="text-slate-400">día(s) adicional(es) a la planificación</span>
          </div>
        </div>

        <!-- Nueva fecha de término resultante -->
        <div>
          <label class="block text-xs font-mono font-bold text-slate-300 uppercase mb-1">
            Nueva Fecha de Término Planificada <span class="text-red-400">*</span>
          </label>
          <input
            v-model="formExtension.nueva_fecha_fin"
            type="date"
            class="w-full bg-[#050810] border border-white/20 rounded-lg px-3 py-2 text-sm text-white font-mono font-bold focus:border-indigo-400 outline-none [color-scheme:dark]"
          />
          <span class="text-[11px] text-slate-400 mt-1 block">
            Calculada automáticamente sumando los días (puedes ajustarla manualmente si aplica).
          </span>
        </div>

        <!-- Motivo de la extensión -->
        <div>
          <label class="block text-xs font-mono font-bold text-slate-300 uppercase mb-1">
            Justificación / Motivo de la Extensión <span class="text-red-400">*</span>
          </label>
          <textarea
            v-model="formExtension.motivo"
            rows="3"
            placeholder="Indique motivo (ej. 'Cliente solicita extensión de faena por desfase de montaje')..."
            class="w-full bg-[#050810] border border-white/20 rounded-lg px-3 py-2 text-xs text-white placeholder:text-slate-600 focus:border-indigo-400 outline-none"
          ></textarea>
        </div>

        <!-- Historial previo de extensiones si existen -->
        <div v-if="historialExtensionesList.length > 0" class="border-t border-white/10 pt-3">
          <span class="text-[11px] font-mono font-bold text-slate-400 uppercase block mb-1.5">
            Historial de Extensiones Anteriores:
          </span>
          <div class="max-h-28 overflow-y-auto space-y-1.5 pr-1 text-[11px] font-mono scrollbar-hide">
            <div
              v-for="(ext, eIdx) in historialExtensionesList"
              :key="'hist-ext-' + eIdx"
              class="bg-black/40 border border-white/5 p-2 rounded flex justify-between items-start"
            >
              <div>
                <span class="text-indigo-400 font-bold">+{{ ext.dias_agregados }} días</span>
                <span class="text-slate-400"> (hasta {{ ext.nueva_fecha_fin }})</span>
                <p class="text-slate-300 italic text-[10px] mt-0.5">{{ ext.motivo }}</p>
              </div>
              <span class="text-slate-500 text-[10px]">{{ ext.usuario }}</span>
            </div>
          </div>
        </div>
      </div>

      <!-- Footer con acciones -->
      <div class="bg-[#050810] border-t border-white/10 px-6 py-3 flex justify-end gap-3">
        <button
          type="button"
          @click="mostrarModalExtensionServicio = false"
          class="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs font-bold uppercase cursor-pointer"
        >
          Cancelar
        </button>
        <button
          type="button"
          @click="confirmarExtensionServicio"
          :disabled="guardandoExtension || !formExtension.motivo || formExtension.dias_adicionales < 1"
          class="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-lg text-xs font-black uppercase tracking-wider flex items-center gap-1.5 cursor-pointer shadow-lg shadow-indigo-600/30"
        >
          <span v-if="guardandoExtension" class="animate-spin">⏳</span>
          <span v-else>✔</span>
          <span>Confirmar y Extender Servicio</span>
        </button>
      </div>
    </div>
  </div>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted, onUnmounted, watch } from 'vue'
import { useRouter, useRoute, onBeforeRouteLeave } from 'vue-router'
const router = useRouter()
const route = useRoute()
const props = defineProps({
  proyectoId: [String, Number, Object],
  initialSubTab: String
})
import ModalNuevoCliente from '../../components/CRM/ModalNuevoCliente.vue'
import ModalEnviarCotizacion from '../../components/CRM/ModalEnviarCotizacion.vue'
import MapSelector from '../../components/CRM/MapSelector.vue'
import apiAxios from '../../services/api'
import axios from 'axios'
import VerSurveyModal from '../../components/VerSurveyModal.vue'
import ModalMapaViaje from '../../components/Operaciones/ModalMapaViaje.vue'
import ModalVisorReport from '../../components/Operaciones/ModalVisorReport.vue'
import ModalCaratulaEDP from '../../components/Operaciones/ModalCaratulaEDP.vue'
import ModalITS from '../../components/Operaciones/ModalITS.vue'
import ModalDespachoWhatsApp from '../../components/Operaciones/ModalDespachoWhatsApp.vue'
import EstructuradorArbolServicios from '../../components/CRM/EstructuradorArbolServicios.vue'

const panelClienteMinimizado = ref(false)
const modalWhatsAppVisible = ref(false)
const datosWhatsAppModal = ref(null)

const viajesProyecto = ref([])
const cargandoViajes = ref(false)
const modalMapaViajeAbierto = ref(false)
const viajeSeleccionadoParaMapa = ref(null)

const reportsProyecto = ref([])
const actaPlataformaProyecto = ref(null)
const filtroEquipoReports = ref('TODOS')
const cargandoReports = ref(false)
const modalVisorReportAbierto = ref(false)
const reportSeleccionadoParaVisor = ref(null)

const edpData = ref(null)
const cargandoEDP = ref(false)
const modalCaratulaEDPAbierto = ref(false)
const modalITSAbierto = ref(false)
const itsEstadoActual = ref('BORRADOR')
const itsAprobadoPorOperaciones = computed(() => ['EN_REVISION_CONTABILIDAD', 'CONCLUIDO'].includes(itsEstadoActual.value))

const urlPdfItsDirecto = computed(() => {
  const id = activeProjectId.value
  if (!id) return '#'
  const isProd = typeof window !== 'undefined' && window.location.pathname.startsWith('/lg-gsp-prod')
  const base = (apiAxios.defaults.baseURL || (isProd ? 'https://servidor.leanglobal.cl/lg-gsp-prod/api' : 'https://servidor.leanglobal.cl/lg-gsp-dev/api')).replace(/\/$/, '')
  return `${base}/operaciones/its/preview-pdf/${id}`
})

const activeProjectId = computed(() => {
  const pId = props.proyectoId
  if (pId && typeof pId === 'object') return pId.id_proyecto || pId.id || pId.id_cotizacion
  if (pId) return pId
  if (currentProyectoId.value) return currentProyectoId.value
  if (route?.query?.id_proyecto) return route.query.id_proyecto
  if (route?.query?.id) return route.query.id
  return null
})
const guardandoFacturacion = ref(false)
const formFacturacion = reactive({
  hes_oc_numero: '',
  factura_numero: '',
  fecha_facturacion: new Date().toISOString().split('T')[0],
  observaciones_facturacion: ''
})

// ÓRDENES DE COMPRA (OC / HES MANDANTE) - PASO 3
const ordenesCompra = ref([])
const mostrarModalOC = ref(false)
const subiendoArchivoOC = ref(false)
const formOC = reactive({
  numero_oc: '',
  fecha_emision: new Date().toISOString().split('T')[0],
  monto_neto: 0,
  centro_costo: '',
  archivo: null,
  observaciones: ''
})

const totalMontoOCs = computed(() => {
  return (ordenesCompra.value || []).reduce((acc, o) => acc + (Number(o.monto_neto) || 0), 0)
})

const abrirModalNuevaOC = () => {
  formOC.numero_oc = ''
  formOC.fecha_emision = new Date().toISOString().split('T')[0]
  formOC.monto_neto = edpData.value?.resumen_financiero?.total_neto || totalNeto.value || 0
  formOC.centro_costo = siteVisit.value?.obra_nombre || ''
  formOC.archivo = null
  formOC.observaciones = ''
  mostrarModalOC.value = true
}

const onArchivoOCSeleccionado = async (event) => {
  const file = event.target.files?.[0]
  if (!file) return
  subiendoArchivoOC.value = true
  try {
    const formData = new FormData()
    formData.append('archivo', file)
    formData.append('categoria', 'ORDEN_COMPRA')
    const token = localStorage.getItem('token') || ''
    
    let res
    try {
      res = await apiAxios.post('/archivo/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data', Authorization: `Bearer ${token}` }
      })
    } catch (e1) {
      res = await apiAxios.post('/v1/storage/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data', Authorization: `Bearer ${token}` }
      })
    }
    
    const docData = res?.data?.documento || res?.data?.data || res?.data || {}
    formOC.archivo = {
      id_doc: docData.id_doc || docData.id || null,
      nombre: file.name,
      url: docData.url || docData.path || `/archivo/ver/${docData.id_doc || ''}`
    }
  } catch (err) {
    console.error('Error al subir archivo de OC:', err)
    alert('Error al subir el archivo PDF de la Orden de Compra: ' + (err.response?.data?.error || err.message))
  } finally {
    subiendoArchivoOC.value = false
  }
}

const guardarOC = async () => {
  if (!formOC.numero_oc) {
    alert('⚠️ Debe ingresar el Número de la Orden de Compra (OC / HES).')
    return
  }
  
  const uActual = JSON.parse(localStorage.getItem('user') || '{}')
  const nuevaOC = {
    id: 'oc-' + Date.now(),
    numero_oc: formOC.numero_oc,
    fecha_emision: formOC.fecha_emision,
    monto_neto: Number(formOC.monto_neto) || 0,
    centro_costo: formOC.centro_costo,
    archivo: formOC.archivo ? { ...formOC.archivo } : null,
    observaciones: formOC.observaciones,
    registrado_por: uActual.id_user || 1,
    registrado_por_nombre: `${uActual.name_frst || ''} ${uActual.apellido_pat || ''}`.trim() || uActual.email || 'Comercial',
    fecha_registro: new Date().toISOString()
  }
  
  ordenesCompra.value.push(nuevaOC)
  mostrarModalOC.value = false
  
  // Auto-guardado en PostgreSQL y envío de constancia formal + copia a Contabilidad
  let projectId = props.proyectoId || currentProyectoId.value
  if (!projectId && (selectedClient.value?.id_empresa || opportunity.value.rut_cliente)) {
    try {
      const token = localStorage.getItem('token') || ''
      const payload = buildPayload()
      const { data } = await apiAxios.post('/proyectos/preventa', payload, {
        headers: { Authorization: `Bearer ${token}` }
      })
      if (data?.proyecto?.id_proyecto) {
        projectId = data.proyecto.id_proyecto
        currentProyectoId.value = projectId
      }
    } catch (eAuto) {
      console.warn('Auto-guardado preventa previo a OC no completado:', eAuto)
    }
  }
  if (projectId) {
    try {
      const token = localStorage.getItem('token') || ''
      const payload = buildPayload()
      await apiAxios.put(`/proyectos/${projectId}`, payload, {
        headers: { Authorization: `Bearer ${token}` }
      })
      await apiAxios.post('/operaciones/edp/soporte-documental', {
        id_proyecto: projectId,
        id_user: uActual.id_user || 1,
        oc: nuevaOC
      }, {
        headers: { Authorization: `Bearer ${token}` }
      })
      await cargarResumenEDP(projectId)
      alert(`✅ Orden de Compra "${nuevaOC.numero_oc}" registrada exitosamente.\n📩 Se ha enviado copia y constancia formal de recepción a Contabilidad.`)
    } catch (e) {
      console.warn('Error al auto-guardar OC:', e)
    }
  } else {
    alert(`✅ Orden de Compra "${nuevaOC.numero_oc}" adjuntada en la preventa. Quedará guardada al guardar la oportunidad.`)
  }
}

const eliminarOC = async (idx) => {
  if (!confirm(`¿Estás seguro de eliminar la Orden de Compra "${ordenesCompra.value[idx]?.numero_oc}"?`)) return
  ordenesCompra.value.splice(idx, 1)
  const projectId = props.proyectoId || currentProyectoId.value
  if (projectId) {
    try {
      const token = localStorage.getItem('token') || ''
      const payload = buildPayload()
      await apiAxios.put(`/proyectos/${projectId}`, payload, {
        headers: { Authorization: `Bearer ${token}` }
      })
    } catch (e) {
      console.warn('Error al guardar eliminación de OC:', e)
    }
  }
}

// SPEC 84: EXTENSIÓN DE DURACIÓN DEL SERVICIO
const mostrarModalExtensionServicio = ref(false)
const guardandoExtension = ref(false)
const formExtension = reactive({
  dias_adicionales: 1,
  nueva_fecha_fin: '',
  motivo: ''
})

const historialExtensionesList = computed(() => {
  return opportunity.value?.json_field?.ejecucion_v1?.historial_extensiones ||
         opportunity.value?.json_field?.crm_v1?.historial_extensiones ||
         []
})

const recalcularNuevaFechaFinExtension = () => {
  const fechaBaseStr = operacionesAssignment.value?.fecha_fin_plan ||
                       operacionesAssignment.value?.fecha_salida_plan ||
                       new Date().toISOString().split('T')[0]
  const d = new Date(fechaBaseStr + 'T00:00:00')
  const dias = Math.max(1, Number(formExtension.dias_adicionales) || 1)
  d.setDate(d.getDate() + dias)
  formExtension.nueva_fecha_fin = d.toISOString().split('T')[0]
}

const abrirModalExtenderServicio = () => {
  formExtension.dias_adicionales = 1
  formExtension.motivo = ''
  recalcularNuevaFechaFinExtension()
  mostrarModalExtensionServicio.value = true
}

const confirmarExtensionServicio = async () => {
  if (!formExtension.motivo || formExtension.motivo.trim().length === 0) {
    alert('Debe indicar un motivo o justificación para la extensión del servicio.')
    return
  }
  if (!formExtension.dias_adicionales || formExtension.dias_adicionales < 1) {
    alert('La cantidad de días a extender debe ser mayor o igual a 1.')
    return
  }

  guardandoExtension.value = true
  try {
    const currentUser = JSON.parse(localStorage.getItem('user') || '{}')
    const diasSumar = Number(formExtension.dias_adicionales)
    const nuevaFin = formExtension.nueva_fecha_fin

    // 1. Actualizar fecha_fin_plan en operacionesAssignment y propagar
    operacionesAssignment.value.fecha_fin_plan = nuevaFin
    propagarFechasPlanificadas()

    // 2. Incrementar cantidad_dias en líneas de servicio
    if (lines.value && Array.isArray(lines.value)) {
      lines.value.forEach(l => {
        if (l.unidad === 'Horas Diarias Minimas' || l.cantidad_dias !== undefined) {
          const actual = Number(l.cantidad_dias || l.cantidad || 1)
          l.cantidad_dias = actual + diasSumar
          l.cantidad = l.cantidad_dias
        }
      })
    }

    // 3. Registrar entrada en historial_extensiones
    const nuevaEntradaHistorial = {
      fecha_registro: new Date().toISOString(),
      usuario: currentUser.nombre || currentUser.email || 'Usuario',
      dias_agregados: diasSumar,
      nueva_fecha_fin: nuevaFin,
      motivo: formExtension.motivo.trim()
    }

    if (!opportunity.value.json_field) opportunity.value.json_field = {}
    if (!opportunity.value.json_field.ejecucion_v1) opportunity.value.json_field.ejecucion_v1 = {}
    if (!opportunity.value.json_field.crm_v1) opportunity.value.json_field.crm_v1 = {}

    if (!Array.isArray(opportunity.value.json_field.ejecucion_v1.historial_extensiones)) {
      opportunity.value.json_field.ejecucion_v1.historial_extensiones = []
    }
    opportunity.value.json_field.ejecucion_v1.historial_extensiones.push(nuevaEntradaHistorial)

    if (!Array.isArray(opportunity.value.json_field.crm_v1.historial_extensiones)) {
      opportunity.value.json_field.crm_v1.historial_extensiones = []
    }
    opportunity.value.json_field.crm_v1.historial_extensiones.push(nuevaEntradaHistorial)

    // 4. Persistir a backend en PostgreSQL
    await guardarCambiosAsignacion()

    mostrarModalExtensionServicio.value = false
    alert(`✔ Servicio extendido exitosamente en +${diasSumar} día(s). Nueva fecha término: ${nuevaFin}.`)

    // Refrescar lista de reports si estamos en el proyecto
    if (typeof cargarReportsProyecto === 'function') {
      cargarReportsProyecto()
    }
  } catch (err) {
    console.error('Error al extender servicio:', err)
    alert('Error al guardar la extensión del servicio: ' + (err.message || err))
  } finally {
    guardandoExtension.value = false
  }
}

const seleccionarOCParaFactura = (oc) => {
  formFacturacion.hes_oc_numero = oc.numero_oc
}

const asumirSinOC = async () => {
  const montoNetoEDP = Number(edpData.value?.resumen_financiero?.total_neto) || 0
  const montoFormat = formatCurrency(montoNetoEDP)
  if (!confirm(`¿Confirmas declarar que este mandante NO emite Orden de Compra formal (OC / HES)?\n\nSe asumirá el valor liquidado en el Estado de Pago (${montoFormat}) como base legal y tributaria para emitir la Factura DTE sin bloquear el flujo.`)) {
    return
  }

  const yaExiste = ordenesCompra.value.find(o => o.numero_oc === 'S/OC - ASUME EDP')
  if (!yaExiste) {
    const ocAsumida = {
      id: 'oc-' + Date.now(),
      numero_oc: 'S/OC - ASUME EDP',
      fecha_emision: new Date().toISOString().split('T')[0],
      monto_neto: montoNetoEDP,
      centro_costo: 'Faena / Sin OC Mandante',
      archivo: null,
      observaciones: 'Cliente no emite Orden de Compra formal. Se asume monto valorizado en Estado de Pago (EDP) para emisión de Factura DTE.',
      es_sin_oc: true
    }
    ordenesCompra.value.push(ocAsumida)
  }

  // Auto-completar en el formulario de facturación
  formFacturacion.hes_oc_numero = 'S/OC - ASUME EDP'

  // Auto-guardado en PostgreSQL
  const projectId = props.proyectoId || currentProyectoId.value
  if (projectId) {
    try {
      const token = localStorage.getItem('token') || ''
      const payload = buildPayload()
      await apiAxios.put(`/proyectos/${projectId}`, payload, {
        headers: { Authorization: `Bearer ${token}` }
      })
      alert(`✅ Se registró condición "Sin OC (Asume EDP)" por ${montoFormat}. Avanzando a Facturación DTE...`)
    } catch (e) {
      console.warn('Error al auto-guardar Sin OC:', e)
    }
  }

  // Avanzar directamente al paso de facturación
  pasoCierreActivo.value = 'factura'
}

const modalHomologacion = ref({
  show: false,
  docName: '',
  docType: '',
  motivo: '',
  responsable: '',
  fechaEmision: '',
  fechaVencimiento: ''
})

const abrirModalHomologacion = (docName, docType) => {
  modalHomologacion.value = {
    show: true,
    docName,
    docType,
    motivo: '',
    responsable: '',
    fechaEmision: '',
    fechaVencimiento: ''
  }
}

const confirmarHomologacion = () => {
  alert(`Documento "${modalHomologacion.value.docName}" homologado exitosamente por ${modalHomologacion.value.responsable}.`)
  modalHomologacion.value.show = false
}

const modoVistaSalida = ref('opcion1')

const emit = defineEmits(['close', 'creada'])

const archivoBaseUrl = computed(() => String(apiAxios.defaults.baseURL || '').replace(/\/$/, ''))

const getArchivoUrl = (idDocOrSurvey) => {
  if (!idDocOrSurvey) return '#'
  
  let stringId = idDocOrSurvey;
  if (typeof idDocOrSurvey === 'object' && idDocOrSurvey !== null) {
    if (idDocOrSurvey.type === 'Buffer' && Array.isArray(idDocOrSurvey.data)) {
      stringId = idDocOrSurvey.data.map(b => b.toString(16).padStart(2, '0')).join('');
      if (stringId.length === 32) {
        stringId = `${stringId.slice(0,8)}-${stringId.slice(8,12)}-${stringId.slice(12,16)}-${stringId.slice(16,20)}-${stringId.slice(20)}`;
      }
    } else if (idDocOrSurvey.id_doc) {
      stringId = idDocOrSurvey.id_doc;
    } else if (idDocOrSurvey.id_survey) {
      stringId = idDocOrSurvey.id_survey;
    } else if (idDocOrSurvey.id) {
      stringId = idDocOrSurvey.id;
    } else {
      stringId = String(idDocOrSurvey);
    }
  }

  let base = String(apiAxios.defaults.baseURL || '').replace(/\/$/, '')
  if (!base || base.includes('localhost')) {
    const isProd = typeof window !== 'undefined' && window.location.pathname.startsWith('/lg-gsp-prod')
    base = isProd ? 'https://servidor.leanglobal.cl/lg-gsp-prod/api' : 'https://servidor.leanglobal.cl/lg-gsp-dev/api'
  }
  return `${base}/archivo/ver/${encodeURIComponent(stringId)}`
}

const getFullStaticUrl = (path) => {
  if (!path) return '#';
  let cleanPath = String(path);
  if (cleanPath.includes('/storage/view/')) {
    cleanPath = cleanPath.replace(/\/api\/v1\/storage\/view\//g, '/api/archivo/ver/').replace(/\/v1\/storage\/view\//g, '/api/archivo/ver/').replace(/\/storage\/view\//g, '/api/archivo/ver/');
  }

  let base = String(apiAxios.defaults.baseURL || '').replace(/\/$/, '');
  if (!base || base.includes('localhost')) {
    const isProd = typeof window !== 'undefined' && window.location.pathname.startsWith('/lg-gsp-prod')
    base = isProd ? 'https://servidor.leanglobal.cl/lg-gsp-prod/api' : 'https://servidor.leanglobal.cl/lg-gsp-dev/api';
  }

  if (cleanPath.startsWith('http')) {
    if (cleanPath.includes('/storage/view/')) {
      const match = cleanPath.match(/\/storage\/view\/(.+)$/);
      if (match && match[1]) {
        return `${base}/archivo/ver/${match[1]}`;
      }
    }
    return cleanPath;
  }

  if (cleanPath.startsWith('/api/')) {
    const rootBase = base.replace(/\/api\/?$/, '');
    return rootBase + cleanPath;
  }
  
  return `${base}/${cleanPath.replace(/^\//, '')}`;
};

const getSurveyReportUrl = (idSurvey) => {
  if (!idSurvey) return '#';
  try {
    const res = router.resolve({
      path: '/versurveyprint',
      query: { idInspeccion: idSurvey, modal: 'true' }
    });
    return res.href;
  } catch (e) {
    return `/versurveyprint?idInspeccion=${idSurvey}&modal=true`;
  }
};


const activeTab = ref('terreno')
const topTab = ref('comercial') // 'comercial' | 'operaciones'
const operacionesSubTab = ref('validacion') // 'validacion' | 'asignacion'
const pasoCierreActivo = ref('its') // 'its' | 'edp' | 'oc' | 'factura'
const requerimientoAprobado = ref(false)

watch(() => props.initialSubTab, (newTab) => {
  if (newTab) {
    topTab.value = 'operaciones'
    operacionesSubTab.value = newTab
    if (newTab === 'reports') {
      cargarReportsProyecto()
    }
  }
}, { immediate: true })

const isDirty = ref(false)
const mostrarModalCliente = ref(false)
const clienteAEditar = ref(null)

const editarClienteActual = () => {
  if (clienteSeleccionado.value) {
    clienteAEditar.value = clienteSeleccionado.value
    mostrarModalCliente.value = true
  }
}

const cerrarModalCliente = () => {
  mostrarModalCliente.value = false
  clienteAEditar.value = null
}
const mostrarModalNoAsignada = ref(false)
const noAsignacionMotivo = ref('Desistido por el cliente')
const noAsignacionObservacion = ref('')
const currentProyectoId = ref(null)
const loading = ref(true)

// Modales de Requerimiento y Aprobación
const showModalGenerarRequerimiento = ref(false)
const selectedUsuariosRequerimiento = ref([])

const showModalAprobarRequerimiento = ref(false)
const selectedUsuariosAprobacion = ref([])



const opportunity = ref({
  id_empresa_emisora: '9',
  rut_cliente: '',
  descripcion: '',
  prioridad: 'normal',
  fecha_tentativa: '',
  familia_servicio: 'Grúas Telescópicas',
  contacto_nombre: '',
  contacto_telefono: '',
  contacto_correo: '',
  contacto_obj: null,
  tipo_pago: 'transferencia',
  requiere_oc_hes: null,
  requiere_acreditacion: null,
  distancia_km: null,
  lleva_contrapeso: false,
  tipo_caso: null,
  requiere_rigger: null,
  requiere_prevencionista: null,
  cliente_pone_combustible: null,
  acreditacion_docs: { empresa: [], equipos: [], personas: [] },
  id_proyecto_estado: null,
  id_usuario_creacion: (() => {
    const u = JSON.parse(localStorage.getItem('user') || '{}')
    return u.id_user || u.id || null
  })(),
  vendedor_nombre: '',
  vendedor_email: '',
  vendedor_telefono: '',
  motivo_reverso_verificacion: '',
  fecha_reverso_verificacion: '',
  usuario_reverso_verificacion: null
})

const lines = ref([])
const serviciosArbol = ref([])
const estructuradorArbolRef = ref(null)
const modoEstructurador = ref(localStorage.getItem('gsp_cotizador_modo') || 'clasico')
const usuarios = ref([])

const nombreEjecutivoComercial = computed(() => {
  if (opportunity.value.vendedor_nombre) return opportunity.value.vendedor_nombre
  const crm = opportunity.value.json_field?.crm_v1
  if (crm?.vendedor_nombre) return crm.vendedor_nombre
  if (crm?.vendedor) return crm.vendedor
  if (crm?.usuario_creacion) return crm.usuario_creacion
  const idUser = Number(opportunity.value.id_usuario_creacion || opportunity.value.id_user_creacion)
  if (idUser && usuarios.value?.length) {
    const u = usuarios.value.find(user => Number(user.id_user || user.id) === idUser)
    if (u) {
      const completo = [u.name_frst, u.apellido_pat].filter(Boolean).join(' ').trim()
      return completo || u.nombre_user || u.name_user || u.nombre || u.email || u.username
    }
  }
  const currentUser = JSON.parse(localStorage.getItem('user') || '{}')
  const currentCompleto = [currentUser.name_frst, currentUser.apellido_pat].filter(Boolean).join(' ').trim()
  return currentCompleto || currentUser.nombre || currentUser.name || currentUser.username || currentUser.email || 'Ejecutivo Comercial'
})

const CATALOGO_MAESTRO_APAREJOS = [
  { id: 'estrobos', label: 'Estrobos de Acero', match: (l) => l.includes('ESTROBO') },
  { id: 'eslingas', label: 'Eslingas Sintéticas', match: (l) => l.includes('ESLINGA') },
  { id: 'grilletes', label: 'Grilletes (Lira / Rectos)', match: (l) => l.includes('GRILLETE') },
  { id: 'pulpos_cadena', label: 'Pulpos de Cadena', match: (l) => l.includes('PULPO') },
  { id: 'cadenas', label: 'Cadenas de Izaje', match: (l) => l.includes('CADENA') && !l.includes('PULPO') },
  { id: 'balancines', label: 'Balancines / Vigas', match: (l) => l.includes('BALANCIN') || l.includes('VIGA') },
  { id: 'canastillos', label: 'Canastillo Alza Hombres', match: (l) => l.includes('CANASTILL') || l.includes('CANASTA') },
  { id: 'otros_accesorios', label: 'Otros / Accesorios Especiales', match: (l) => (l.includes('ACCESORIO') || l.includes('OTRO')) && !l.includes('OBSERVACION') }
]

const getInitialImplementos = () => {
  return CATALOGO_MAESTRO_APAREJOS.map(m => ({
    id: m.id,
    label: m.label,
    requerido: false,
    detalle: ''
  }))
}

const operacionesAssignment = ref({
  tipo_decision: 'APROBADO',
  regimen_operacional: '',
  regimen_operacional_confirmado: false,
  equipo_id: '',
  equipo_adicional: '',
  equipos_extra: [],
  operador_id: '',
  rigger_id: '',
  fecha_salida_plan: '',
  hora_salida_plan: '08:00',
  hora_llegada_plan: '09:30',
  tonelaje_operaciones: '',
  equipo_sugerido_operaciones: '',
  observaciones_operaciones: '',
  aparejos: {},
  fecha_fin_plan: '',
  hora_fin_plan: '18:00',
  cumplimiento_acreditaciones: {},
  implementos_survey: getInitialImplementos()
})

const formatearFechaIsoLocal = (d) => {
  const yyyy = d.getFullYear()
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  return `${yyyy}-${mm}-${dd}`
}

const generarPlanDiario = () => {
  const iniStr = operacionesAssignment.value?.fecha_salida_plan
  const finStr = operacionesAssignment.value?.fecha_fin_plan || iniStr
  if (!iniStr) return []
  
  const dIni = new Date(String(iniStr).split('T')[0] + 'T00:00:00')
  const dFin = new Date(String(finStr).split('T')[0] + 'T00:00:00')
  if (isNaN(dIni.getTime()) || isNaN(dFin.getTime()) || dFin < dIni) return []

  const dias = []
  const todosDias = []
  let curr = new Date(dIni)
  while (curr <= dFin && todosDias.length < 366) {
    const dayOfWeek = curr.getDay()
    const fStr = formatearFechaIsoLocal(curr)
    todosDias.push(fStr)
    if (dayOfWeek !== 0 && dayOfWeek !== 6) { // 0=Dom, 6=Sab
      dias.push(fStr)
    }
    curr.setDate(curr.getDate() + 1)
  }

  const listaFinal = dias.length > 0 ? dias : todosDias
  const total = listaFinal.length
  return listaFinal.map((fStr, idx) => {
    const diaNum = idx + 1
    let tipo = 'INTERMEDIO'
    if (total === 1) tipo = 'UNICO'
    else if (diaNum === 1) tipo = 'INICIO'
    else if (diaNum === total) tipo = 'FIN'

    return {
      dia: diaNum,
      fecha: fStr,
      tipo,
      hora_salida_plan: operacionesAssignment.value?.hora_salida_plan || '08:00',
      hora_llegada_plan: operacionesAssignment.value?.hora_llegada_plan || '09:30',
      hora_fin_plan: operacionesAssignment.value?.hora_fin_plan || '18:00'
    }
  })
}

const planDiarioGenerado = computed(() => {
  return generarPlanDiario()
})

const dbCategories = ref([])

const getSubcategoriaGruaActual = () => {
  const l = (lines.value || []).find(it => {
    const t = (it.tipo || '').toUpperCase()
    const s = (it.subcategoria || '').toUpperCase()
    return t.includes('GRUA') || t === 'GRUAS TELESCOPICAS' || t === 'CAMIONES' || t === 'CAMIONES PLUMA' || s.includes('PLUMA')
  })
  return l?.subcategoria || 'GRUA 75 TON'
}

const getSubcategoriesForType = (type, line = null) => {
  if (!type) return []
  const normType = String(type).normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toUpperCase()
  const category = dbCategories.value.find(c => {
    const normCat = String(c.nombre_categoria).normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toUpperCase()
    return normCat === normType || c.nombre_categoria === type
  })
  let subs = category ? [...(category.subcategories || [])] : []

  // REQ-633: Para GRUAS TELESCOPICAS, generar tramos de 10 en 10 Toneladas (40T a 400T) ordenados numéricamente
  if (normType === 'GRUAS TELESCOPICAS') {
    const TONELAJES_CANONICOS = [
      40, 50, 55, 60, 70, 75, 80, 90, 100, 110, 120, 130, 140, 
      150, 160, 170, 180, 190, 200, 210, 220, 230, 240, 250, 
      260, 270, 280, 290, 300, 320, 350, 400
    ]
    const subGruasMap = new Map()
    TONELAJES_CANONICOS.forEach((ton, i) => {
      const nombre = `GRUA ${ton} TON`
      subGruasMap.set(nombre, { id_subcategoria: 4000 + i, nombre_subcategoria: nombre, tonelaje_num: ton })
    })
    subs.forEach(s => {
      const tonMatch = (s.nombre_subcategoria || '').match(/(\d+)/)
      const ton = tonMatch ? parseInt(tonMatch[1], 10) : 0
      if (!subGruasMap.has(s.nombre_subcategoria)) {
        subGruasMap.set(s.nombre_subcategoria, { ...s, tonelaje_num: ton })
      }
    })
    if (line?.subcategoria && !subGruasMap.has(line.subcategoria)) {
      const tonMatch = line.subcategoria.match(/(\d+)/)
      subGruasMap.set(line.subcategoria, { id_subcategoria: 9997, nombre_subcategoria: line.subcategoria, tonelaje_num: tonMatch ? parseInt(tonMatch[1], 10) : 0 })
    }
    subs = Array.from(subGruasMap.values()).sort((a, b) => a.tonelaje_num - b.tonelaje_num)
  }

  // Si es TRASLADOS, asegurar que la subcategoría de grúa esté disponible como opción seleccionable
  if (normType === 'TRASLADOS') {
    const subGrua = getSubcategoriaGruaActual()
    if (subGrua && !subs.some(s => s.nombre_subcategoria === subGrua)) {
      subs.unshift({ id_subcategoria: 9999, nombre_subcategoria: subGrua })
    }
    if (line?.subcategoria && !subs.some(s => s.nombre_subcategoria === line.subcategoria)) {
      subs.unshift({ id_subcategoria: 9998, nombre_subcategoria: line.subcategoria })
    }
  }

  return subs
}

const ESTADOS_DB = {
  OPORTUNIDAD: 1,           // Preventa Comercial (Borrador)
  COTIZANDO: 2,             // Preventa Comercial (Cotización en curso)
  VALIDACION_DIFF: 3,       // Operaciones (Auditoría Técnica Diff)
  ASIGNACION_RECURSOS: 4,   // Operaciones (Asignación OT, Patentes y Tripulación)
  PREPARACION_PATIO: 5,     // Operaciones (Checklist Patio, Acreditaciones y Salida)
  DESPLAZAMIENTO: 6,        // Operaciones (Convoy en Ruta)
  EN_FAENA: 7,              // Operaciones (Maniobra en Faena PWA)
  COMPLETADO: 8,            // Cierre Operacional y Facturación
  NO_GANADA: 99             // Oportunidad Desestimada / Perdida
}

const ESTADOS_PROCESO = {
  COTIZACION: 1,
  PREP_COTIZACION: 2,
  VALIDACION_DIFF: 3,
  ASIGNACION_RECURSOS: 4,
  PREPARACION_PATIO: 5,
  DESPLAZAMIENTO: 6,
  EN_FAENA: 7,
  COMPLETADO: 8,
  NO_ASIGNADA: 99
}

const ESTADO_DB_OPERACIONES = 3

/**
 * Fuente Canónica Única: id_proyecto_estado en tpry_proyecto (PostgreSQL).
 */
const estadoDbActual = computed(() => {
  return parseInt(opportunity.value?.id_proyecto_estado) || 1
})

const isModoOperaciones = computed(() => {
  return estadoDbActual.value >= 3 && estadoDbActual.value < 90
})

const baseUrlDoc = (import.meta.env.BASE_URL || '/').endsWith('/')
  ? (import.meta.env.BASE_URL || '/')
  : `${import.meta.env.BASE_URL}/`

// REQ-1100: Edición comercial controlada cuando el servicio ya está en Operación (sin retroceder estado ni reiniciar flujo)
const modoEdicionComercialEnOperacion = ref(false)
const snapshotLineasAntesDeEdicionComercial = ref([])

const isBloqueadoComercial = computed(() => {
  return isModoOperaciones.value && !modoEdicionComercialEnOperacion.value
})

const activarEdicionComercialEnOperacion = () => {
  snapshotLineasAntesDeEdicionComercial.value = JSON.parse(JSON.stringify(lines.value || []))
  modoEdicionComercialEnOperacion.value = true
  activeTab.value = 'servicios'
}

const cancelarEdicionComercialEnOperacion = () => {
  if (snapshotLineasAntesDeEdicionComercial.value.length > 0) {
    lines.value = JSON.parse(JSON.stringify(snapshotLineasAntesDeEdicionComercial.value))
  }
  modoEdicionComercialEnOperacion.value = false
}

const resolveFaseDeDominio = (estadoDb) => {
  const dbState = parseInt(estadoDb) || 1;
  if (dbState <= 2) return ESTADOS_PROCESO.COTIZACION;
  if (dbState === 3) return ESTADOS_PROCESO.VALIDACION_DIFF;
  if (dbState === 4) return ESTADOS_PROCESO.ASIGNACION_RECURSOS;
  if (dbState === 5) return ESTADOS_PROCESO.PREPARACION_PATIO;
  if (dbState === 6) return ESTADOS_PROCESO.DESPLAZAMIENTO;
  if (dbState === 7) return ESTADOS_PROCESO.EN_FAENA;
  if (dbState >= 8 && dbState < 90) return ESTADOS_PROCESO.COMPLETADO;
  return ESTADOS_PROCESO.NO_ASIGNADA;
};

const isAsignacionConfirmada = computed(() => {
  return Number(estadoDbActual.value) >= 5;
})

const faseActual = computed(() => {
  return resolveFaseDeDominio(opportunity.value?.id_proyecto_estado);
})

const isRequerimientoAprobado = computed(() => {
  return estadoDbActual.value >= 4 || requerimientoAprobado.value === true;
})

const isDirtyAsignacion = ref(false)
const marcarDirtyAsignacion = () => { isDirtyAsignacion.value = true }

const guardarCambiosAsignacion = async () => {
  try {
    const token = localStorage.getItem('token') || ''
    const currentUser = JSON.parse(localStorage.getItem('user') || '{}')

    // 0. Sincronizar automáticamente inspecciones de patio con los operadores asignados en la OT
    if (preparacionSalidaState.value?.inspecciones_patio) {
      for (const [eqIdKey, ins] of Object.entries(preparacionSalidaState.value.inspecciones_patio)) {
        const opActual = getOperadorAsignadoAEquipo(eqIdKey)
        if (opActual?.id_user && ins) {
          const oldUserId = ins.operador_id
          ins.operador_id = opActual.id_user
          ins.jefe_patio_id = opActual.id_user
          if (ins.id_survey && Number(oldUserId) !== Number(opActual.id_user)) {
            try {
              await apiAxios.put(`/survey/UpdPlan/${ins.id_survey}`, {
                id_user: opActual.id_user
              }, { headers: { Authorization: `Bearer ${token}` } })
              console.log(`✔ Survey #${ins.id_survey} reasignado en BD a usuario ${opActual.id_user}`)
            } catch (errSurvey) {
              console.warn(`No se pudo actualizar survey #${ins.id_survey}:`, errSurvey)
            }
          }
        }
      }
      preparacionSalidaState.value.inspecciones_patio = { ...preparacionSalidaState.value.inspecciones_patio }
    }

    const payload = buildPayload()
    const projectId = props.proyectoId || currentProyectoId.value
    await apiAxios.put(`/proyectos/${projectId}`, payload, {
      headers: { Authorization: `Bearer ${token}` }
    })

    const sanitizarFechaLocal = (rawFecha, horaDefecto) => {
      if (!rawFecha) return new Date().toISOString()
      const str = String(rawFecha).trim()
      const match = str.match(/^(\d{4,6})-(\d{2})-(\d{2})/)
      const fechaLimpia = match ? `${match[1].slice(0, 4)}-${match[2]}-${match[3]}` : new Date().toISOString().slice(0, 10)
      const d = new Date(`${fechaLimpia}T${horaDefecto}`)
      return isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString()
    }
    const fechaIniGbl = sanitizarFechaLocal(operacionesAssignment.value.fecha_salida_plan, operacionesAssignment.value.hora_salida_plan || '08:00')
    const fechaFinGbl = sanitizarFechaLocal(operacionesAssignment.value.fecha_fin_plan, operacionesAssignment.value.hora_fin_plan || '18:00')

    // 1. Persistencia Relacional Atómica en PostgreSQL (SSOT Relacional Spec 22 / Spec 16)
    // Se elimina el guardado ciego individual que creaba registros huérfanos sin id_equipo
    try {
      const payloadOperativa = {
        equipos_principales: (linesEquiposPrincipales.value || []).map(l => ({
          id_equipo: l.equipo_asignado_id,
          equipo_asignado_id: l.equipo_asignado_id,
          operador_asignado_id: l.operador_asignado_id,
          rigger_asignado_id: l.rigger_asignado_id,
          turnos_operadores: l.turnos_operadores || [],
          fecha_plan_ini: l.fecha_plan_ini,
          fecha_plan_fin: l.fecha_plan_fin,
          descripcion: l.descripcion || l.subcategoria || l.tipo || 'Grúa Principal'
        })),
        equipos_auxiliares: (operacionesAssignment.value.equipos_extra || []).map((ex, idx) => ({
          id_equipo: typeof ex === 'object' ? ex.id_equipo : ex,
          chofer_id: typeof ex === 'object' ? ex.chofer_id : null,
          fecha_plan_ini: ex.fecha_plan_ini,
          fecha_plan_fin: ex.fecha_plan_fin,
          descripcion: ex.descripcion || ex.subcategoria || ex.tipo || `Vehículo Traslado #${idx + 1}`
        })),
        especialistas: (especialistasTerreno.value || []).map(esp => ({
          id_user: esp.id_user,
          cargo: esp.cargo,
          fecha_plan_ini: esp.fecha_plan_ini,
          fecha_plan_fin: esp.fecha_plan_fin
        })),
        fecha_salida_plan: operacionesAssignment.value.fecha_salida_plan,
        hora_salida_plan: operacionesAssignment.value.hora_salida_plan,
        fecha_fin_plan: operacionesAssignment.value.fecha_fin_plan,
        hora_fin_plan: operacionesAssignment.value.hora_fin_plan,
        confirmar_ot: false
      }
      if (payloadOperativa.equipos_principales.length > 0 || payloadOperativa.equipos_auxiliares.length > 0) {
        await apiAxios.put(`/proyectos/${projectId}/asignaciones/operativa`, payloadOperativa, {
          headers: { Authorization: `Bearer ${token}` }
        }).catch(err => console.warn('Advertencia en sincronización operativa atómica:', err))
      }
    } catch (relErr) {
      console.warn('Advertencia en sincronización operativa relacional:', relErr)
    }

    // 3. Propagación retroactiva de Operador y Rigger a Reportes Diarios y Despachos (SPEC-077 / REQ-1043)
    if (Number(estadoDbActual.value) >= 5 && (linesEquiposPrincipales.value || []).length > 0) {
      const deseaPropagar = window.confirm(
        '🔄 ¿Deseas propagar y rectificar el Operador y Rigger asignados en los Reportes Diarios y PDFs ya emitidos de esta OT?\n\n' +
        '• [Aceptar]: Actualizar Operador/Rigger en los reportes diarios, despachos y regenerar sus PDFs oficiales.\n' +
        '• [Cancelar]: Aplicar únicamente para asignaciones futuras.'
      )
      if (deseaPropagar) {
        for (const eqLine of (linesEquiposPrincipales.value || [])) {
          if (eqLine.operador_asignado_id || eqLine.rigger_asignado_id !== undefined) {
            await apiAxios.post(`/operaciones/report/proyecto/${projectId}/rectificar-tripulacion`, {
              id_equipo: eqLine.equipo_asignado_id ? parseInt(eqLine.equipo_asignado_id) : null,
              id_user_operador_nuevo: eqLine.operador_asignado_id ? parseInt(eqLine.operador_asignado_id) : null,
              id_user_rigger_nuevo: eqLine.rigger_asignado_id ? parseInt(eqLine.rigger_asignado_id) : null,
              Alcance: 'TODOS',
              id_user_autor: currentUser.id_user || 1,
              motivo_rectificacion: 'Rectificación de Operador/Rigger desde Asignación de Recursos OT'
            }, { headers: { Authorization: `Bearer ${token}` } }).catch(e => console.warn('Error rectificando tripulación:', e))
          }
        }
        await cargarReportsProyecto(projectId)
      }
    }

    isDirtyAsignacion.value = false
    alert('💾 Cambios de Asignación guardados exitosamente en Base de Datos PostgreSQL.')
  } catch (err) {
    console.error('Error al guardar cambios de asignación:', err)
    alert('⚠️ Error al guardar cambios de asignación.')
  }
}

const listaEquiposMaster = ref([
  { id_equipo: 1, nombre_equipo: 'Liebherr LTM 1220 (220 Ton)', modelo: 'LTM 1220', patente: 'HW-8842', tipo: 'Grúa Telescópica', semaforo: 'GREEN', fecha_vencimiento_cert: '2026-08-10' },
  { id_equipo: 2, nombre_equipo: 'Tadano ATF 110G (110 Ton)', modelo: 'ATF 110G', patente: 'GR-1029', tipo: 'Grúa Telescópica', semaforo: 'GREEN', fecha_vencimiento_cert: '2029-01-01' },
  { id_equipo: 3, nombre_equipo: 'Grove GMK 5250L (250 Ton)', modelo: 'GMK 5250L', patente: 'PL-9021', tipo: 'Grúa Telescópica', semaforo: 'YELLOW', fecha_vencimiento_cert: '2026-07-28' },
  { id_equipo: 4, nombre_equipo: 'Camión Pluma Palfinger 50T', modelo: 'Palfinger 50T', patente: 'PK-5002', tipo: 'Camión Pluma', semaforo: 'GREEN', fecha_vencimiento_cert: '2028-12-12' },
  { id_equipo: 5, nombre_equipo: 'Cama Baja 60 Toneladas', modelo: 'Cama Baja', patente: 'XY-1234', tipo: 'Traslado', semaforo: 'GREEN', fecha_vencimiento_cert: '2026-08-01' },
  { id_equipo: 6, nombre_equipo: 'Camioneta Escolta 4x4', modelo: 'Escolta 4x4', patente: 'HG-5533', tipo: 'Vehículo Menor', semaforo: 'GREEN', fecha_vencimiento_cert: '2027-11-15' }
])

const cargarListaEquiposMaster = async () => {
  try {
    const { data: res } = await apiAxios.get('/tequ-equipos')
    const eqList = res?.data || res
    if (Array.isArray(eqList) && eqList.length > 0) {
      const mapeados = eqList.map(e => ({
        ...e,
        id_equipo: e.id_equipo || e.id,
        nombre_equipo: e.nombre_equipo || `${e.marca || ''} ${e.modelo || ''}`.trim() || e.tipo_equipo || 'Equipo',
        modelo: e.modelo || e.nombre_equipo || '',
        patente: e.patente || e.ppu || 'S/P',
        tipo: e.nombre_categoria || e.tipo_equipo || e.tipo || 'Maquinaria',
        nombre_categoria: e.nombre_categoria || e.tipo_equipo || e.tipo || 'Maquinaria',
        nombre_subcategoria: e.nombre_subcategoria || e.subcategoria || '',
        semaforo: e.estado === 'MANTENCION' ? 'RED' : 'GREEN'
      }))
      listaEquiposMaster.value = mapeados
    }
  } catch (err) {
    console.warn('Error cargando flota de equipos:', err)
  }
}

const getEquiposFiltradosPorLinea = (line) => {
  const master = listaEquiposMaster.value || []
  if (!line) return master

  const catTarget = (line.tipo || line.categoria || '').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim()
  const subTarget = (line.subcategoria || '').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim()
  const assignedId = line.equipo_asignado_id || line.id_equipo

  if (!catTarget && !subTarget) return master

  // 1. Regla Semántica Especial para TRASLADOS (Spec 16 §4.3)
  if (catTarget.includes('TRASLADO') || catTarget.includes('FLETE')) {
    let match = []
    if (subTarget.includes('CAMA BAJA') || subTarget.includes('CAMABAJA')) {
      match = master.filter(eq => {
        const text = `${eq.nombre_categoria || ''} ${eq.nombre_subcategoria || ''} ${eq.subcategoria || ''} ${eq.modelo || ''} ${eq.marca || ''} ${eq.nombre_equipo || ''} ${eq.tipo || ''}`.toUpperCase()
        return text.includes('SEMIREMOLQUE') || text.includes('CAMA BAJA') || text.includes('CAMABAJA') || text.includes('SR-CB') || text.includes('SRTCB') || text.includes('NOOTEBOOM') || text.includes('BATEA') || text.includes('TREMAC') || text.includes('SCHILGER')
      })
    } else if (subTarget.includes('RAMPLA')) {
      match = master.filter(eq => {
        const text = `${eq.nombre_categoria || ''} ${eq.nombre_subcategoria || ''} ${eq.subcategoria || ''} ${eq.modelo || ''} ${eq.marca || ''} ${eq.nombre_equipo || ''} ${eq.tipo || ''}`.toUpperCase()
        return text.includes('RAMPLA') || text.includes('SRPL') || text.includes('SRBSCO') || text.includes('GOREN') || text.includes('RANDOM') || text.includes('TORMESOL') || text.includes('PLATAFORMA') || text.includes('PLANA') || (eq.nombre_subcategoria === 'SEMIREMOLQUE' && !text.includes('CB') && !text.includes('CAMA BAJA'))
      })
    } else if (subTarget.includes('TRACTO')) {
      match = master.filter(eq => {
        const text = `${eq.nombre_categoria || ''} ${eq.nombre_subcategoria || ''} ${eq.subcategoria || ''} ${eq.modelo || ''} ${eq.marca || ''} ${eq.nombre_equipo || ''} ${eq.tipo || ''}`.toUpperCase()
        return text.includes('TRACTO') || text.includes('TRACTOCAMION') || eq.nombre_subcategoria === 'TRACTOCAMION'
      })
    } else if (subTarget.includes('PLATAFORMA')) {
      match = master.filter(eq => {
        const text = `${eq.nombre_categoria || ''} ${eq.nombre_subcategoria || ''} ${eq.subcategoria || ''} ${eq.modelo || ''} ${eq.marca || ''} ${eq.nombre_equipo || ''} ${eq.tipo || ''}`.toUpperCase()
        return text.includes('PLATAFORMA') || text.includes('CAMION') || text.includes('CAMIÓN') || text.includes('RAMPLA') || text.includes('PLANA') || (eq.nombre_categoria || '').toUpperCase().includes('TRANSPORTE')
      })
    } else if (subTarget.includes('CAMIONETA') || subTarget.includes('ESCOLTA') || subTarget.includes('GUIA')) {
      match = master.filter(eq => {
        const text = `${eq.nombre_categoria || ''} ${eq.nombre_subcategoria || ''} ${eq.subcategoria || ''} ${eq.modelo || ''} ${eq.marca || ''} ${eq.nombre_equipo || ''} ${eq.tipo || ''}`.toUpperCase()
        const isVehLiviano = (eq.nombre_categoria || '').toUpperCase().includes('LIVIANO') || (eq.tipo || '').toUpperCase().includes('LIVIANO') || (eq.tipo_equipo || '').toUpperCase().includes('LIVIANO')
        const isCamionetaOJeep = text.includes('CAMIONETA') || text.includes('JEEP') || text.includes('MAXUS') || text.includes('POER') || text.includes('SILVERADO') || text.includes('JIMNY') || text.includes('ESCOLTA') || text.includes('HILUX') || text.includes('L-200')
        return isVehLiviano || isCamionetaOJeep
      })
    } else {
      // Si no especificó subcategoría, mostrar todos los vehículos logísticos (Tractos, Semirremolques, Camionetas Escolta)
      match = master.filter(eq => {
        const text = `${eq.nombre_categoria || ''} ${eq.nombre_subcategoria || ''} ${eq.subcategoria || ''} ${eq.modelo || ''} ${eq.marca || ''} ${eq.nombre_equipo || ''} ${eq.tipo || ''}`.toUpperCase()
        return text.includes('SEMIREMOLQUE') || text.includes('TRACTO') || text.includes('CAMIONETA') || text.includes('ESCOLTA') || text.includes('PLATAFORMA')
      })
    }

    let resTraslado = match
    if (assignedId) {
      const currentAssigned = master.find(eq => eq.id_equipo === assignedId || eq.patente === assignedId)
      if (currentAssigned && !resTraslado.some(eq => eq.id_equipo === currentAssigned.id_equipo)) {
        resTraslado = [currentAssigned, ...resTraslado]
      }
    }
    return resTraslado
  }

  // 2. Filtrar por categoría estándar de BD
  let porCat = master
  if (catTarget) {
    porCat = master.filter(eq => {
      const eqCat = (eq.nombre_categoria || eq.tipo || eq.tipo_equipo || '').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim()
      return eqCat === catTarget || eqCat.includes(catTarget) || catTarget.includes(eqCat)
    })
  }

  // 3. Si se especificó subcategoría, filtrar por subcategoría dentro del grupo de categoría
  let resultado = porCat
  if (subTarget) {
    const porSub = porCat.filter(eq => {
      const eqSub = (eq.nombre_subcategoria || eq.subcategoria || '').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim()
      const eqModelo = (eq.modelo || '').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim()
      const eqMarca = (eq.marca || '').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim()
      const eqNombre = (eq.nombre_equipo || '').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim()
      return eqSub === subTarget || eqSub.includes(subTarget) || subTarget.includes(eqSub) || eqModelo.includes(subTarget) || eqNombre.includes(subTarget) || eqMarca.includes(subTarget)
    })
    if (porSub.length > 0) {
      resultado = porSub
    }
  }

  // 4. Fallback solo si no había categoría seleccionada
  if (resultado.length === 0 && !catTarget) {
    resultado = master
  }

  // 5. Asegurar que el equipo actualmente asignado siempre esté visible en la lista
  if (assignedId) {
    const currentAssigned = master.find(eq => eq.id_equipo === assignedId || eq.patente === assignedId)
    if (currentAssigned && !resultado.some(eq => eq.id_equipo === currentAssigned.id_equipo)) {
      resultado = [currentAssigned, ...resultado]
    }
  }

  return resultado
}

const getEquiposSugeridosPuros = (line) => {
  const master = listaEquiposMaster.value || []
  if (!line) return master

  let catTarget = (line.tipo || line.categoria || '').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim()
  let subTarget = (line.subcategoria || line.descripcion || '').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim()

  // Delegar resolución semántica especializada para TRASLADOS y FLETES
  if (catTarget.includes('TRASLADO') || catTarget.includes('FLETE')) {
    return getEquiposFiltradosPorLinea(line)
  }

  if (catTarget === 'GRUA' || catTarget === 'GRUAS') catTarget = 'GRUA TELESCOPICA'

  let porCat = master
  if (catTarget) {
    porCat = master.filter(eq => {
      const eqCat = (eq.nombre_categoria || eq.tipo || eq.tipo_equipo || '').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim()
      return eqCat === catTarget || eqCat.includes(catTarget) || catTarget.includes(eqCat)
    })
  }

  let sugeridos = porCat
  if (subTarget) {
    const porSub = porCat.filter(eq => {
      const eqSub = (eq.nombre_subcategoria || eq.subcategoria || '').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim()
      const eqModelo = (eq.modelo || '').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim()
      const eqMarca = (eq.marca || '').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim()
      const eqNombre = (eq.nombre_equipo || '').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim()
      return eqSub === subTarget || eqSub.includes(subTarget) || subTarget.includes(eqSub) || eqModelo.includes(subTarget) || eqNombre.includes(subTarget) || eqMarca.includes(subTarget)
    })
    if (porSub.length > 0) {
      sugeridos = porSub
    }
  }

  if (sugeridos.length === 0 && !catTarget) {
    sugeridos = master
  }
  return sugeridos
}

const getEquiposAgrupados = (line) => {
  const master = listaEquiposMaster.value || []
  if (!line) return { sugeridos: master, otros: [] }

  const sugeridos = getEquiposSugeridosPuros(line) || []
  const sugeridosIds = new Set(sugeridos.map(eq => String(eq.id_equipo || eq.patente)))

  const otros = master.filter(eq => {
    const idKey = String(eq.id_equipo || eq.patente)
    return !sugeridosIds.has(idKey)
  })

  return { sugeridos, otros }
}

const esEquipoMayorPrestacion = (line) => {
  const targetId = line?.equipo_asignado_id || line?.id_equipo
  if (!targetId) return false
  const master = listaEquiposMaster.value || []
  if (master.length === 0) return false
  const { sugeridos, otros } = getEquiposAgrupados(line)
  if (sugeridos.length === master.length || otros.length === 0) return false
  const otrosIds = new Set(otros.map(eq => String(eq.id_equipo || eq.patente)))
  return otrosIds.has(String(targetId))
}

const isCertExpired = (dateString) => {
  if (!dateString) return false;
  const daysLeft = (new Date(dateString) - new Date()) / (1000 * 3600 * 24);
  return daysLeft < 30;
}

const getEquipoObj = (idOrPatenteOrName) => {
  if (!idOrPatenteOrName || idOrPatenteOrName === 'CRN-DEFAULT') return null
  
  let target = idOrPatenteOrName
  if (typeof target === 'object' && target !== null) {
    target = target.id_equipo || target.id || target.patente || target.nombre_equipo || target.modelo || ''
  }
  if (!target) return null

  const str = String(target).toLowerCase().trim()
  const master = listaEquiposMaster.value || []

  // 1. Coincidencia exacta por ID o Patente
  let found = master.find(eq => 
    String(eq.id_equipo).toLowerCase() === str || 
    (eq.patente && eq.patente.toLowerCase().trim() === str)
  )
  if (found) return found

  // 2. Coincidencia por Nombre Completo o Modelo
  found = master.find(eq => 
    (eq.nombre_equipo && eq.nombre_equipo.toLowerCase().trim() === str) ||
    (eq.modelo && eq.modelo.toLowerCase().trim() === str)
  )
  if (found) return found

  // 3. Coincidencia parcial semántica
  found = master.find(eq => 
    (eq.nombre_equipo && (eq.nombre_equipo.toLowerCase().includes(str) || str.includes(eq.nombre_equipo.toLowerCase()))) ||
    (eq.modelo && (eq.modelo.toLowerCase().includes(str) || str.includes(eq.modelo.toLowerCase()))) ||
    (eq.patente && str.includes(eq.patente.toLowerCase()))
  )
  return found || null
}

const equiposApoyoMaster = computed(() => {
  return listaEquiposMaster.value.filter(eq => eq.tipo !== 'Grúa Telescópica' && !eq.nombre_equipo.toLowerCase().includes('grúa'));
})

const historialEnviousDossier = ref([])
const tieneDocumentosVencidosOPendientes = computed(() => {
  const reqDocs = opportunity.value?.acreditacion_docs || { empresa: [], equipos: [], personas: [] }
  // 1. Validar Empresa
  for (const doc of (reqDocs.empresa || [])) {
    if (!checkDocVigente(doc, 'empresa')) return true
  }
  // 2. Validar Equipos Asignados
  for (const eq of (equiposAsignadosLista.value || [])) {
    for (const doc of (reqDocs.equipos || [])) {
      if (!checkDocVigente(doc, 'equipos', eq)) return true
    }
  }
  // 3. Validar Personal Asignado (con regla empresa-dependiente)
  for (const t of (tripulacionAsignada.value || [])) {
    for (const doc of (reqDocs.personas || [])) {
      if (!checkDocVigente(doc, 'personas', t)) return true
    }
  }
  return false
})

const isPersonalLine = (l) => {
  if (!l) return false
  const tipo = (l.tipo || l.categoria || '').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim()
  const sub = (l.subcategoria || '').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim()

  if (tipo === 'PERSONAL CERTIFICADO' || tipo === 'PERSONAL' || tipo.includes('PERSONAL')) {
    return true
  }
  // Si la línea ya tiene una categoría explícita de maquinaria, vehículo, traslado o accesorio, jamás es línea de personal por su descripción
  if (tipo !== '') {
    return false
  }
  return sub === 'RIGGER' ||
         sub === 'PREVENCIONISTA' ||
         sub === 'OPERADOR' ||
         sub === 'SUPERVISOR'
}

// 1. Flota & Equipos: Únicamente maquinaria, grúas y vehículos físicos
const linesValidas = computed(() => {
  if (!lines.value || !Array.isArray(lines.value)) return []
  return lines.value.filter(l => {
    if (l.is_linea_base === false) return true
    const hasData = (l.descripcion && l.descripcion.trim() !== '') || (l.subcategoria && l.subcategoria.trim() !== '') || (l.valorUnitario > 0) || l.equipo_asignado_id || l.tipo
    return hasData && !isPersonalLine(l)
  })
})

const isTrasladoLine = (l) => {
  if (!l) return false
  const tipo = (l.tipo || l.categoria || '').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim()
  const unidad = (l.unidad || '').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim()
  return tipo === 'TRASLADOS' ||
         tipo === 'TRASLADO' ||
         tipo.includes('TRASLADO') ||
         tipo.includes('FLETE') ||
         unidad.includes('TRASLADO') ||
         unidad === 'FLETE' ||
         unidad === 'VIAJE'
}

// Líneas de equipo principal (excluyendo traslados que se manejan en el grupo logístico)
const linesEquiposPrincipales = computed(() => {
  return (linesValidas.value || []).filter(l => !isTrasladoLine(l))
})

const tieneLineaTrasladoOExtra = computed(() => {
  const tieneComercial = (linesValidas.value || []).some(l => isTrasladoLine(l)) || (parseFloat(opportunity.value?.distancia_km) || 0) > 30
  const tieneExtras = Array.isArray(operacionesAssignment.value.equipos_extra) && operacionesAssignment.value.equipos_extra.length > 0
  return tieneComercial || tieneExtras
})

// 2. Personal Comercial: Requerimientos de personas vendidas en la cotización
const linesPersonalValidas = computed(() => {
  if (!lines.value || !Array.isArray(lines.value)) return []
  return lines.value.filter(l => {
    const hasData = (l.descripcion && l.descripcion.trim() !== '') || (l.subcategoria && l.subcategoria.trim() !== '') || (l.valorUnitario > 0)
    return hasData && isPersonalLine(l)
  })
})

const cantidadRiggersVendidos = computed(() => {
  let count = 0
  const personal = linesPersonalValidas.value || []
  personal.forEach(l => {
    const desc = (l.descripcion || l.subcategoria || '').toLowerCase()
    if (desc.includes('rigger')) {
      count += Number(l.cantidad) || 1
    }
  })
  if (count === 0 && opportunity.value?.requiere_rigger) {
    count = 1
  }
  return count
})

const getNombreEquipoAsignado = (eqId) => {
  if (!eqId || eqId === 'CRN-DEFAULT') return 'Grúa Principal GSP'
  const eq = getEquipoObj(eqId)
  if (eq) {
    const patente = (eq.patente || eq.ppu || '').toUpperCase().trim()
    const desc = (eq.nombre_equipo || `${eq.marca || ''} ${eq.modelo || ''}`.trim() || eq.tipo || '').toUpperCase().trim()
    if (patente && desc) {
      if (desc.startsWith(patente)) return desc
      return `${patente} - ${desc}`
    }
    return desc || patente || String(eq.id_equipo)
  }
  if (typeof eqId === 'object' && eqId !== null) {
    return eqId.descripcion || eqId.subcategoria || eqId.rol || eqId.tipo || 'Vehículo de Traslado'
  }
  return String(eqId)
}

const getPatenteEquipoAsignado = (eqId) => {
  if (!eqId || eqId === 'CRN-DEFAULT') return 'S/P'
  const eq = getEquipoObj(eqId)
  return eq?.patente || 'S/P'
}

const getNombrePersonaAsignada = (userId) => {
  if (!userId) return 'Personal Asignado'
  const u = usuarios.value.find(usr => usr.id_user === userId || usr.id_user == userId)
  return u ? (u.nombre_user || u.name_user || u.name_frst) : `Usuario #${userId}`
}

const agregarDocAdHoc = (categoria) => {
  const nombre = prompt(`Ingrese el nombre del nuevo documento de ${categoria.toUpperCase()} exigido por el cliente:`)
  if (nombre && nombre.trim() !== '') {
    if (!opportunity.value.acreditacion_docs) {
      opportunity.value.acreditacion_docs = { empresa: [], equipos: [], personas: [] }
    }
    if (!opportunity.value.acreditacion_docs[categoria]) {
      opportunity.value.acreditacion_docs[categoria] = []
    }
    opportunity.value.acreditacion_docs[categoria].push(nombre.trim())
  }
}

const quitarDocExigido = (categoria, index) => {
  if (opportunity.value.acreditacion_docs?.[categoria]) {
    opportunity.value.acreditacion_docs[categoria].splice(index, 1)
  }
}

const extractDocName = (docObjOrStr) => {
  if (!docObjOrStr) return ''
  if (typeof docObjOrStr === 'string') return docObjOrStr
  return docObjOrStr.nombre || docObjOrStr.name || docObjOrStr.doc || docObjOrStr.titulo || String(docObjOrStr)
}

// -------------------------------------------------------------
// MOTOR DE AUTO-MATCH DE ACREDITACIONES (tsec_tipos_certificado_persona)
// -------------------------------------------------------------
const docStateRegistry = reactive({})
const docsVinculadosMap = ref({})
const expedientesPersonalCache = ref({})
const expedientesEquiposCache = ref({})
const acreditacionCacheVersion = ref(0)

const normalizarTextoAcred = (txt) => {
  if (!txt) return ''
  return String(txt)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
}

// -------------------------------------------------------------
// DICCIONARIOS CANÓNICOS DE TIPOS DE DOCUMENTO (SPEC-45)
// Mapea exigencias en string (crm_v1.acreditacion_docs) a IDs canónicos de la BD
// -------------------------------------------------------------
const DICCIONARIO_TIPOS_PERSONA = {
  'cedula': 1,
  'cedula identidad': 1,
  'cedula de identidad': 1,
  'carnet': 1,
  
  'licencia': 2,
  'licencia conducir': 2,
  'licencia de conducir': 2,
  'hoja vida conductor': 2,
  
  'contrato': 3,
  'contrato de trabajo': 3,
  'anexo de obra': 3,
  'anexo pacto horas extraordinarias': 13,
  
  'psicotecnico': 4,
  'psicosensotecnico': 4,
  'examen psicosensotecnico': 4,
  'pst': 4,
  
  'examen ocupacional': 5,
  'ocupacional': 5,
  'examen preocupacional': 6,
  'preocupacional': 6,
  'examen': 5,
  'salud': 5,
  'altura': 5,
  'altura fisica': 5,
  
  'certificacion': 7,
  'certificacion de competencias': 7,
  'credencial': 8,
  'credencial de operador/rigger': 8,
  'rigger': 8,
  'operador': 8,
  
  'riohs': 9,
  'reglamento interno': 9,
  'reglamento interno (riohs)': 9,
  
  'induccion y entrega de epp': 10,
  'epp': 49,
  'entrega de epp': 49,
  'induccion': 52,
  'induccion interna gsp': 52,
  
  'odi': 11,
  'pts': 11,
  'obligacion de informar': 11,
  'obligacion de informar (odi) / pts': 11,
  
  'instructivos': 12,
  'entrega de instructivos': 12,
  'irl': 14,
  'registro de capacitacion': 14,
  'ficha de ingreso': 51
}

const DICCIONARIO_TIPOS_EQUIPO = {
  'permiso': 1,
  'permiso circulacion': 1,
  'permiso de circulacion': 1,
  'circulacion': 1,
  
  'revision tecnica': 2,
  'revision': 2,
  'prt': 2,
  'gases': 2,
  
  'soap': 3,
  'seguro': 3,
  'seguro obligatorio': 3,
  
  'inspeccion gancho': 4,
  'certificado de inspeccion de gancho': 4,
  'gancho': 4,
  
  'certificacion anual izaje': [5, 6],
  'certificacion': [5, 6],
  'certificacion anual': [5, 6],
  'inspeccion de equipo': 5,
  'certificado de inspeccion de equipo': 5,
  'prueba de carga': 6,
  'certificado de prueba de carga': 6,
  'carga': 6,
  
  'padron': 7,
  'certificado de inscripcion': 7,
  'anotaciones vigentes': 7
}

const resolverIdTipoPersona = (dName) => {
  const norm = normalizarTextoAcred(dName)
  if (DICCIONARIO_TIPOS_PERSONA[norm]) return DICCIONARIO_TIPOS_PERSONA[norm]
  for (const [key, id] of Object.entries(DICCIONARIO_TIPOS_PERSONA)) {
    if (key.length >= 4 && (norm === key || norm.startsWith(key + ' ') || norm.endsWith(' ' + key) || norm.includes(' ' + key + ' '))) {
      return id
    }
  }
  return null
}

const resolverIdTipoEquipo = (dName) => {
  const norm = normalizarTextoAcred(dName)
  if (DICCIONARIO_TIPOS_EQUIPO[norm]) return DICCIONARIO_TIPOS_EQUIPO[norm]
  for (const [key, id] of Object.entries(DICCIONARIO_TIPOS_EQUIPO)) {
    if (key.length >= 4 && (norm === key || norm.startsWith(key + ' ') || norm.endsWith(' ' + key) || norm.includes(' ' + key + ' '))) {
      return id
    }
  }
  return null
}

// Carga asíncrona y cache de certificados de personal
const cargarExpedientePersonal = async (uId) => {
  if (!uId) return []
  const key = String(uId)
  if (expedientesPersonalCache.value[key]) return expedientesPersonalCache.value[key]
  try {
    const { data: pRes } = await apiAxios.get(`/acreditacion/personal/${uId}`)
    const pDetail = pRes?.data || pRes
    const certs = pDetail?.certificados || (Array.isArray(pDetail) ? pDetail : [])
    expedientesPersonalCache.value = {
      ...expedientesPersonalCache.value,
      [key]: certs,
      [Number(uId)]: certs
    }
    acreditacionCacheVersion.value++
    return certs
  } catch (e) {
    console.warn(`Error cargando expediente del trabajador ${uId}:`, e.message || e)
    return []
  }
}

// Helper de resolución dual de equipos (ID numérico o Patente PPU)
const resolverEquipoInfo = (eqIdOrObj) => {
  if (!eqIdOrObj) return { id: null, patente: null, nombre: null, obj: null }
  if (typeof eqIdOrObj === 'object') {
    const id = eqIdOrObj.id_equipo || eqIdOrObj.id || null
    const patente = eqIdOrObj.patente || eqIdOrObj.ppu || null
    const nombre = eqIdOrObj.nombre_equipo || eqIdOrObj.modelo || eqIdOrObj.nombre || null
    return { id, patente, nombre, obj: eqIdOrObj }
  }
  const strVal = String(eqIdOrObj).trim()
  const numVal = Number(eqIdOrObj)
  const master = listaEquiposMaster.value || []
  
  const found = master.find(e => 
    String(e.id_equipo) === strVal || 
    String(e.id) === strVal || 
    (e.patente && String(e.patente).toUpperCase().trim() === strVal.toUpperCase())
  )

  if (found) {
    return {
      id: found.id_equipo || found.id,
      patente: found.patente || strVal,
      nombre: found.nombre_equipo || found.modelo || found.tipo || 'Equipo',
      obj: found
    }
  }

  return {
    id: !isNaN(numVal) && numVal > 0 ? numVal : null,
    patente: strVal,
    nombre: 'Equipo',
    obj: null
  }
}

// Carga asíncrona y cache de certificados de equipos
const cargarExpedienteEquipo = async (eqParam) => {
  if (!eqParam || eqParam === 'CRN-DEFAULT') return []
  const eqInfo = resolverEquipoInfo(eqParam)
  if (!eqInfo || (!eqInfo.id && !eqInfo.patente)) return []
  const targetIdOrPatente = eqInfo.id || eqInfo.patente || eqParam
  const cacheKeyId = eqInfo.id ? String(eqInfo.id) : null
  const cacheKeyPat = eqInfo.patente ? String(eqInfo.patente).toUpperCase().trim() : null

  if (cacheKeyId && expedientesEquiposCache.value[cacheKeyId]) return expedientesEquiposCache.value[cacheKeyId]
  if (cacheKeyPat && expedientesEquiposCache.value[cacheKeyPat]) return expedientesEquiposCache.value[cacheKeyPat]

  try {
    const { data: certData } = await apiAxios.get(`/tequ-equipos/${targetIdOrPatente}/certificados`)
    const realCerts = Array.isArray(certData) ? certData : (certData?.certificados || certData?.data || [])
    
    const newCache = { ...expedientesEquiposCache.value }
    if (cacheKeyId) {
      newCache[cacheKeyId] = realCerts
      newCache[Number(cacheKeyId)] = realCerts
    }
    if (cacheKeyPat) {
      newCache[cacheKeyPat] = realCerts
    }
    newCache[String(eqParam)] = realCerts

    expedientesEquiposCache.value = newCache
    acreditacionCacheVersion.value++
    return realCerts
  } catch (e) {
    if (eqInfo.id && String(targetIdOrPatente) !== String(eqInfo.id)) {
      try {
        const { data: certData2 } = await apiAxios.get(`/tequ-equipos/${eqInfo.id}/certificados`)
        const realCerts2 = Array.isArray(certData2) ? certData2 : (certData2?.certificados || certData2?.data || [])
        const newCache = { ...expedientesEquiposCache.value }
        if (cacheKeyId) newCache[cacheKeyId] = realCerts2
        if (cacheKeyPat) newCache[cacheKeyPat] = realCerts2
        newCache[String(eqParam)] = realCerts2
        expedientesEquiposCache.value = newCache
        acreditacionCacheVersion.value++
        return realCerts2
      } catch (err2) {
        console.warn(`Error cargando expediente del equipo por ID ${eqInfo.id}:`, err2.message || err2)
      }
    }
    console.warn(`Error cargando expediente del equipo ${eqParam}:`, e.message || e)
    return []
  }
}

// Cargar todos los expedientes de los recursos asignados
const cargarExpedientesAsignados = async () => {
  const promises = []
  if (tripulacionAsignada.value && Array.isArray(tripulacionAsignada.value)) {
    for (const t of tripulacionAsignada.value) {
      const uId = t.id_user || t.id || t.user_id
      if (uId) promises.push(cargarExpedientePersonal(uId))
    }
  }
  if (equiposAsignadosLista.value && Array.isArray(equiposAsignadosLista.value)) {
    for (const eqId of equiposAsignadosLista.value) {
      if (eqId) promises.push(cargarExpedienteEquipo(eqId))
    }
  }
  if (operacionesAssignment.value?.equipo_id) {
    promises.push(cargarExpedienteEquipo(operacionesAssignment.value.equipo_id))
  }
  await Promise.allSettled(promises)
  setTimeout(async () => {
    try {
      const pct = porcentajeAcreditacionReal.value
      const targetId = props.proyectoId || currentProyectoId.value
      if (targetId && !isHydrating.value) {
        if (!opportunity.value.json_field) opportunity.value.json_field = {}
        if (!opportunity.value.json_field.ejecucion_v1) opportunity.value.json_field.ejecucion_v1 = {}
        if (opportunity.value.json_field.ejecucion_v1.porcentaje_acreditacion !== pct) {
          opportunity.value.json_field.ejecucion_v1.porcentaje_acreditacion = pct
          await apiAxios.put(`/proyectos/${targetId}`, {
            json_field: opportunity.value.json_field
          })
        }
      }
    } catch(ePct) {
      console.warn('Silent sync porcentaje_acreditacion error:', ePct)
    }
  }, 400)
}

// -------------------------------------------------------------
// MAPA REACTIVO COMPUTADO DE ACREDITACIONES (AUTO-MATCH DETERMINÍSTICO)
// -------------------------------------------------------------
const mapaEstadoAcreditaciones = computed(() => {
  const cachePers = expedientesPersonalCache.value || {}
  const cacheEq = expedientesEquiposCache.value || {}
  const trip = tripulacionAsignada.value || []
  const eqList = equiposAsignadosLista.value || []
  const reqDocs = opportunity.value?.acreditacion_docs || { empresa: [], equipos: [], personas: [] }
  const docVinculados = docsVinculadosMap.value || {}
  const docHomologados = opportunity.value?.docs_homologados || {}
  const docReg = docStateRegistry
  const _v = acreditacionCacheVersion.value

  const result = {
    personas: {},
    equipos: {},
    empresa: {}
  }

  // 1. Resolver Personas
  for (const t of trip) {
    const uId = t.id_user ? String(t.id_user) : (t.id ? String(t.id) : (t.user_id ? String(t.user_id) : ''))
    if (!uId) continue
    const certs = cachePers[uId] || cachePers[Number(uId)] || []

    for (const rawDoc of (reqDocs.personas || [])) {
      const dName = extractDocName(rawDoc)
      const dNameNorm = normalizarTextoAcred(dName)
      const lookupKey = `${uId}___${dNameNorm}`
      const scopedKey = `per-${uId}-${dName}`

      let matchedCert = null
      let conflictoEmpresa = null

      const idTipoExigido = resolverIdTipoPersona(dName)

      for (const c of certs) {
        let match = false

        if (idTipoExigido !== null) {
          const certTipoId = Number(c.id_tipo_certificado_persona || c.id_tipo || 0)
          if (Array.isArray(idTipoExigido)) {
            match = idTipoExigido.includes(certTipoId)
          } else {
            match = certTipoId === idTipoExigido
          }
        } else {
          // Fallback ultra-estricto solo si el requisito no está en el diccionario canónico
          const tipoNorm = normalizarTextoAcred(c.nombre_tipo || c.name_doc_orig || '')
          if (tipoNorm && dNameNorm && tipoNorm === dNameNorm) {
            match = true
          }
        }

        if (match) {
          // Spec 45 Regla Persona-Empresa: Si es empresa-dependiente, validar razón social de la OT
          const idEmpresaOT = Number(opportunity.value?.id_empresa_emisora || opportunity.value?.id_empresa || antecedentes.value?.id_empresa_cotizante || 9)
          if (c.es_empresa_dependiente && c.id_empresa && Number(c.id_empresa) !== idEmpresaOT) {
            // Registrar conflicto explicativo para advertir en la interfaz
            conflictoEmpresa = {
              id_empresa: c.id_empresa,
              empresa_emisora: c.empresa_emisora || getNombreEmpresaContratista(c.id_empresa)
            }
            continue;
          }

          let estado = 'VIGENTE'
          if (c.fecha_vencimiento) {
            const fVenc = new Date(c.fecha_vencimiento)
            const hoy = new Date()
            const diffDays = Math.ceil((fVenc - hoy) / (1000 * 60 * 60 * 24))
            if (diffDays < 0) estado = 'VENCIDO'
            else if (diffDays <= 30) estado = 'POR_VENCER'
          }
          matchedCert = {
            match: true,
            cert: c,
            estado,
            id_doc: c.id_doc || c.id_certificado_persona,
            file_name: c.name_doc_interno || c.file_name || `${c.nombre_tipo || 'Certificado'}.pdf`,
            url: c.id_doc ? `${archivoBaseUrl.value}/archivo/ver/${c.id_doc}` : null
          }
          break
        }
      }

      const manualVinculado = docVinculados[scopedKey] || docHomologados[scopedKey] || (docReg[scopedKey] ? { status: 'OK' } : null)
      const isVigente = (matchedCert && (matchedCert.estado === 'VIGENTE' || matchedCert.estado === 'POR_VENCER')) || !!manualVinculado

      result.personas[lookupKey] = {
        vigente: isVigente,
        cert: matchedCert,
        conflicto: conflictoEmpresa,
        manual: manualVinculado,
        url: matchedCert?.url || manualVinculado?.url || (matchedCert?.id_doc ? `${archivoBaseUrl.value}/archivo/ver/${matchedCert.id_doc}` : null)
      }
    }
  }

  // 2. Resolver Equipos
  const todosEquipos = [...eqList]
  if (operacionesAssignment.value?.equipo_id && !todosEquipos.includes(operacionesAssignment.value.equipo_id)) {
    todosEquipos.push(operacionesAssignment.value.equipo_id)
  }

  for (const rawEq of todosEquipos) {
    if (!rawEq) continue
    const eqInfo = resolverEquipoInfo(rawEq)
    const eqKeyId = eqInfo.id ? String(eqInfo.id) : null
    const eqKeyPat = eqInfo.patente ? String(eqInfo.patente).toUpperCase().trim() : null
    const rawKey = String(rawEq)

    const certs = (eqKeyId && cacheEq[eqKeyId]) || 
                  (eqKeyPat && cacheEq[eqKeyPat]) || 
                  cacheEq[rawKey] || 
                  (eqKeyId && cacheEq[Number(eqKeyId)]) || []

    for (const rawDoc of (reqDocs.equipos || [])) {
      const dName = extractDocName(rawDoc)
      const dNameNorm = normalizarTextoAcred(dName)

      let matchedCert = null

      const idTipoExigido = resolverIdTipoEquipo(dName)

      for (const c of certs) {
        let match = false

        if (idTipoExigido !== null) {
          const certTipoId = Number(c.id_tipo_certificado || c.id_tipo || 0)
          if (Array.isArray(idTipoExigido)) {
            match = idTipoExigido.includes(certTipoId)
          } else {
            match = certTipoId === idTipoExigido
          }
        } else {
          // Fallback ultra-estricto solo si el requisito no está en el diccionario canónico
          const tipoNorm = normalizarTextoAcred(c.nombre_tipo || c.name_doc_orig || c.nombre || c.tipo_documento || '')
          if (tipoNorm && dNameNorm && tipoNorm === dNameNorm) {
            match = true
          }
        }

        if (match) {
          let estado = 'VIGENTE'
          if (c.fecha_vencimiento) {
            const fVenc = new Date(c.fecha_vencimiento)
            const hoy = new Date()
            const diffDays = Math.ceil((fVenc - hoy) / (1000 * 60 * 60 * 24))
            if (diffDays < 0) estado = 'VENCIDO'
            else if (diffDays <= 30) estado = 'POR_VENCER'
          }
          matchedCert = {
            match: true,
            cert: c,
            estado,
            id_doc: c.id_doc || c.id_certificado,
            file_name: c.name_doc_interno || c.file_name || `${c.nombre_tipo || 'Certificado'}.pdf`,
            url: c.id_doc ? `${archivoBaseUrl.value}/archivo/ver/${c.id_doc}` : null
          }
          break
        }
      }

      const scopedKeyId = eqKeyId ? `eq-${eqKeyId}-${dName}` : null
      const scopedKeyPat = eqKeyPat ? `eq-${eqKeyPat}-${dName}` : null
      const scopedKeyRaw = `eq-${rawKey}-${dName}`

      const manualVinculado = (scopedKeyId && docVinculados[scopedKeyId]) || 
                              (scopedKeyPat && docVinculados[scopedKeyPat]) || 
                              docVinculados[scopedKeyRaw] || 
                              (scopedKeyId && docHomologados[scopedKeyId]) || 
                              (scopedKeyPat && docHomologados[scopedKeyPat]) || 
                              docHomologados[scopedKeyRaw] || 
                              (scopedKeyId && docReg[scopedKeyId] ? { status: 'OK' } : null) ||
                              (scopedKeyPat && docReg[scopedKeyPat] ? { status: 'OK' } : null) ||
                              (docReg[scopedKeyRaw] ? { status: 'OK' } : null)

      const isVigente = (matchedCert && (matchedCert.estado === 'VIGENTE' || matchedCert.estado === 'POR_VENCER')) || !!manualVinculado

      const entry = {
        vigente: isVigente,
        cert: matchedCert,
        manual: manualVinculado,
        url: matchedCert?.url || manualVinculado?.url || (matchedCert?.id_doc ? `${archivoBaseUrl.value}/archivo/ver/${matchedCert.id_doc}` : null)
      }

      if (eqKeyId) result.equipos[`${eqKeyId}___${dNameNorm}`] = entry
      if (eqKeyPat) result.equipos[`${eqKeyPat}___${dNameNorm}`] = entry
      result.equipos[`${rawKey}___${dNameNorm}`] = entry
    }
  }

  // 3. Resolver Empresa
  for (const rawDoc of (reqDocs.empresa || [])) {
    const dName = extractDocName(rawDoc)
    const dNameNorm = normalizarTextoAcred(dName)
    const lookupKey = `emp___${dNameNorm}`
    const scopedKey = `emp-${dName}`
    const key1 = `empresa_${dName.replace(/\s+/g, '_')}`
    const key2 = dName.replace(/\s+/g, '_')

    const manualVinculado = docVinculados[scopedKey] || docVinculados[key1] || docVinculados[key2] || docHomologados[scopedKey] || docHomologados[key1] || (docReg[scopedKey] || docReg[key1] ? { status: 'OK' } : null)
    
    result.empresa[lookupKey] = {
      vigente: !!manualVinculado,
      url: manualVinculado?.url || (manualVinculado?.id_doc ? `${archivoBaseUrl.value}/archivo/ver/${manualVinculado.id_doc}` : null)
    }
  }

  return result
})

const porcentajeAcreditacionReal = computed(() => {
  const mapa = mapaEstadoAcreditaciones.value
  const reqDocs = opportunity.value?.acreditacion_docs || { empresa: [], equipos: [], personas: [] }
  const trip = tripulacionAsignada.value || []
  const eqList = equiposAsignadosLista.value || []
  
  let totalExigidos = 0
  let totalVigentes = 0
  
  // 1. Empresa
  for (const rawDoc of (reqDocs.empresa || [])) {
    totalExigidos++
    const dNameNorm = normalizarTextoAcred(extractDocName(rawDoc))
    if (mapa.empresa[`emp___${dNameNorm}`]?.vigente) {
      totalVigentes++
    }
  }
  
  // 2. Equipos
  for (const rawEq of eqList) {
    if (!rawEq) continue
    const eqInfo = resolverEquipoInfo(rawEq)
    const eqKeyId = eqInfo.id ? String(eqInfo.id) : null
    const eqKeyPat = eqInfo.patente ? String(eqInfo.patente).toUpperCase().trim() : null
    const rawKey = String(rawEq)
    
    for (const rawDoc of (reqDocs.equipos || [])) {
      totalExigidos++
      const dNameNorm = normalizarTextoAcred(extractDocName(rawDoc))
      const isOk = (eqKeyId && mapa.equipos[`${eqKeyId}___${dNameNorm}`]?.vigente) ||
                   (eqKeyPat && mapa.equipos[`${eqKeyPat}___${dNameNorm}`]?.vigente) ||
                   mapa.equipos[`${rawKey}___${dNameNorm}`]?.vigente
      if (isOk) totalVigentes++
    }
  }
  
  // 3. Personas
  for (const t of trip) {
    const uId = t.id_user ? String(t.id_user) : (t.id ? String(t.id) : (t.user_id ? String(t.user_id) : ''))
    if (!uId) continue
    for (const rawDoc of (reqDocs.personas || [])) {
      totalExigidos++
      const dNameNorm = normalizarTextoAcred(extractDocName(rawDoc))
      if (mapa.personas[`${uId}___${dNameNorm}`]?.vigente) {
        totalVigentes++
      }
    }
  }
  
  if (totalExigidos === 0) return 100
  return Math.round((totalVigentes / totalExigidos) * 100)
})

// Buscador semántico de certificados en el repositorio real
const buscarCertificadoParaDoc = (docNombre, categoria, entityObj = null) => {
  const dName = extractDocName(docNombre)
  if (!dName) return null
  const dNameNorm = normalizarTextoAcred(dName)
  const cat = (categoria || '').toLowerCase()

  if (cat === 'personas') {
    const uId = entityObj?.id_user ? String(entityObj.id_user) : (entityObj?.id ? String(entityObj.id) : (entityObj?.user_id ? String(entityObj.user_id) : (typeof entityObj === 'number' || typeof entityObj === 'string' ? String(entityObj) : '')))
    if (!uId) return null
    return mapaEstadoAcreditaciones.value.personas[`${uId}___${dNameNorm}`]?.cert || null
  } else if (cat === 'equipos') {
    const eqInfo = resolverEquipoInfo(entityObj || operacionesAssignment.value?.equipo_id)
    const eqKeyId = eqInfo.id ? String(eqInfo.id) : null
    const eqKeyPat = eqInfo.patente ? String(eqInfo.patente).toUpperCase().trim() : null
    const rawKey = entityObj ? String(entityObj) : String(operacionesAssignment.value?.equipo_id || '')

    return (eqKeyId && mapaEstadoAcreditaciones.value.equipos[`${eqKeyId}___${dNameNorm}`]?.cert) ||
           (eqKeyPat && mapaEstadoAcreditaciones.value.equipos[`${eqKeyPat}___${dNameNorm}`]?.cert) ||
           mapaEstadoAcreditaciones.value.equipos[`${rawKey}___${dNameNorm}`]?.cert || null
  }
  return null
}

const markDocVigente = (docNombre, categoria, entityObj = null) => {
  const dName = extractDocName(docNombre)
  const cat = (categoria || '').toLowerCase()
  const entityPrefix = getEntityPrefix(cat, entityObj)
  const compKey = cat === 'empresa' ? 'emp-' : (cat === 'equipos' ? 'eq-' : 'per-')
  const scopedKey = entityPrefix ? `${entityPrefix}${dName}` : `${compKey}${dName}`
  const key1 = `${cat}_${dName.replace(/\s+/g, '_')}`
  const key2 = `${dName.replace(/\s+/g, '_')}`

  if (scopedKey) docStateRegistry[scopedKey] = true
  docStateRegistry[key1] = true
  docStateRegistry[key2] = true
  docStateRegistry[compKey + dName] = true
  docStateRegistry[dName] = true

  if (dName.toLowerCase().includes('contrato')) {
    if (entityPrefix) {
      docStateRegistry[`${entityPrefix}Contrato`] = true
      docStateRegistry[`${entityPrefix}Contrato de trabajo`] = true
      docStateRegistry[`${entityPrefix}Contrato de Trabajo`] = true
    }
  }

  acreditacionCacheVersion.value++
}

const getEntityPrefix = (categoria, entityObj) => {
  const cat = (categoria || '').toLowerCase()
  if (cat === 'personas') {
    const uId = entityObj?.id_user || entityObj?.id || entityObj?.user_id || (typeof entityObj === 'number' || typeof entityObj === 'string' ? entityObj : null)
    if (uId) return `per-${uId}-`
  } else if (cat === 'equipos') {
    const eqInfo = resolverEquipoInfo(entityObj || operacionesAssignment.value?.equipo_id)
    const eqKey = eqInfo.id || eqInfo.patente || entityObj || operacionesAssignment.value?.equipo_id
    if (eqKey) return `eq-${eqKey}-`
  }
  return ''
}

const checkDocVigente = (docNombre, categoria, entityObj = null) => {
  const dName = extractDocName(docNombre)
  if (!dName) return false
  const dNameNorm = normalizarTextoAcred(dName)
  const cat = (categoria || '').toLowerCase()

  if (cat === 'personas') {
    const uId = entityObj?.id_user ? String(entityObj.id_user) : (entityObj?.id ? String(entityObj.id) : (entityObj?.user_id ? String(entityObj.user_id) : (typeof entityObj === 'number' || typeof entityObj === 'string' ? String(entityObj) : '')))
    if (!uId) return false
    
    if (!expedientesPersonalCache.value[uId] && !expedientesPersonalCache.value[Number(uId)]) {
      cargarExpedientePersonal(uId)
    }

    const item = mapaEstadoAcreditaciones.value.personas[`${uId}___${dNameNorm}`]
    if (item?.vigente) return true

    const scopedKey = `per-${uId}-${dName}`
    if (docStateRegistry[scopedKey] || docsVinculadosMap.value[scopedKey] || opportunity.value?.docs_homologados?.[scopedKey]) return true

    if (dNameNorm.includes('contrato')) {
      if (
        docStateRegistry[`per-${uId}-Contrato`] ||
        docStateRegistry[`per-${uId}-Contrato de trabajo`] ||
        docsVinculadosMap.value[`per-${uId}-Contrato`] ||
        docsVinculadosMap.value[`per-${uId}-Contrato de trabajo`]
      ) return true
    }

    return false
  } else if (cat === 'equipos') {
    const eqInfo = resolverEquipoInfo(entityObj || operacionesAssignment.value?.equipo_id)
    const eqKeyId = eqInfo.id ? String(eqInfo.id) : null
    const eqKeyPat = eqInfo.patente ? String(eqInfo.patente).toUpperCase().trim() : null
    const rawKey = entityObj ? String(entityObj) : String(operacionesAssignment.value?.equipo_id || '')

    if (eqKeyId && !expedientesEquiposCache.value[eqKeyId]) {
      cargarExpedienteEquipo(eqKeyId)
    } else if (eqKeyPat && !expedientesEquiposCache.value[eqKeyPat]) {
      cargarExpedienteEquipo(eqKeyPat)
    } else if (rawKey && !expedientesEquiposCache.value[rawKey]) {
      cargarExpedienteEquipo(rawKey)
    }

    const item = (eqKeyId && mapaEstadoAcreditaciones.value.equipos[`${eqKeyId}___${dNameNorm}`]) ||
                 (eqKeyPat && mapaEstadoAcreditaciones.value.equipos[`${eqKeyPat}___${dNameNorm}`]) ||
                 mapaEstadoAcreditaciones.value.equipos[`${rawKey}___${dNameNorm}`]

    if (item?.vigente) return true

    if (eqKeyId && (docStateRegistry[`eq-${eqKeyId}-${dName}`] || docsVinculadosMap.value[`eq-${eqKeyId}-${dName}`] || opportunity.value?.docs_homologados?.[`eq-${eqKeyId}-${dName}`])) return true
    if (eqKeyPat && (docStateRegistry[`eq-${eqKeyPat}-${dName}`] || docsVinculadosMap.value[`eq-${eqKeyPat}-${dName}`] || opportunity.value?.docs_homologados?.[`eq-${eqKeyPat}-${dName}`])) return true
    if (rawKey && (docStateRegistry[`eq-${rawKey}-${dName}`] || docsVinculadosMap.value[`eq-${rawKey}-${dName}`] || opportunity.value?.docs_homologados?.[`eq-${rawKey}-${dName}`])) return true

    return false
  } else {
    const item = mapaEstadoAcreditaciones.value.empresa[`emp___${dNameNorm}`]
    if (item?.vigente) return true

    const scopedKey = `emp-${dName}`
    if (docStateRegistry[scopedKey] || docsVinculadosMap.value[scopedKey] || opportunity.value?.docs_homologados?.[scopedKey]) return true

    return false
  }
}

// --- HELPERS PARA MULTI-EMPRESA EN DOSSIER DE ACREDITACIONES (SPEC 45) ---
const empresasGrupoGSP = [
  { id_empresa: 9, nombre: 'Grúas San Pablo SpA', sigla: 'GSP SpA', rut: '76.123.456-7', icon: '🏢' },
  { id_empresa: 7, nombre: 'Bestmaq Arriendos SpA', sigla: 'Bestmaq', rut: '76.209.534-3', icon: '🚜' },
  { id_empresa: 8, nombre: 'Logística del Sur SpA', sigla: 'Logística del Sur', rut: '76.890.123-4', icon: '🚛' },
  { id_empresa: 11, nombre: 'Royal Rental SpA', sigla: 'Royal Rental', rut: '76.345.678-9', icon: '🏢' }
]

const getNombreEmpresaContratista = (idEmpresa) => {
  const found = empresasGrupoGSP.find(e => Number(e.id_empresa) === Number(idEmpresa))
  return found ? `${found.icon} ${found.nombre}` : '🏢 Grúas San Pablo SpA'
}

const getRutEmpresaContratista = (idEmpresa) => {
  const found = empresasGrupoGSP.find(e => Number(e.id_empresa) === Number(idEmpresa))
  return found ? found.rut : '76.123.456-7'
}

const getConflictoEmpresaPersona = (docNombre, entityObj) => {
  const dName = extractDocName(docNombre)
  if (!dName) return null
  const dNameNorm = normalizarTextoAcred(dName)
  const uId = entityObj?.id_user ? String(entityObj.id_user) : (entityObj?.id ? String(entityObj.id) : (entityObj?.user_id ? String(entityObj.user_id) : (typeof entityObj === 'number' || typeof entityObj === 'string' ? String(entityObj) : '')))
  if (!uId) return null
  return mapaEstadoAcreditaciones.value.personas[`${uId}___${dNameNorm}`]?.conflicto || null
}

const subirArchivoInSitu = async (categoria, docNombre, event, entityObj = null) => {
  const file = event.target.files[0]
  if (!file) return
  
  const dName = extractDocName(docNombre)
  const entityPrefix = getEntityPrefix(categoria, entityObj)
  const compKey = categoria === 'empresa' ? 'emp-' : (categoria === 'equipos' ? 'eq-' : 'per-')
  const scopedKey = entityPrefix ? `${entityPrefix}${dName}` : `${compKey}${dName}`

  try {
    const formData = new FormData()
    formData.append('archivo', file)
    formData.append('modulo', `acreditacion/${categoria}`)
    formData.append('tenant_code', 'gsp')

    let idDoc = null
    let fileUrl = null
    let fileName = file.name

    try {
      const { data: res } = await apiAxios.post('/v1/storage/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      })
      idDoc = res?.id_doc || res?.data?.id_doc
      fileName = res?.file_name || res?.data?.file_name || file.name
      fileUrl = res?.url || (idDoc ? `${archivoBaseUrl.value}/archivo/ver/${idDoc}` : null)
    } catch (e) {
      console.warn('Endpoint /v1/storage/upload no disponible, intentando /archivo:', e)
      const { data: resLegacy } = await apiAxios.post('/archivo', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      })
      idDoc = resLegacy?.id_doc || resLegacy?.id
      fileName = resLegacy?.file_name || resLegacy?.name_doc_interno || file.name
      fileUrl = idDoc ? `${archivoBaseUrl.value}/archivo/ver/${idDoc}` : null
    }

    if (!fileUrl && idDoc) {
      fileUrl = `${archivoBaseUrl.value}/archivo/ver/${idDoc}`
    } else if (!fileUrl) {
      fileUrl = `${archivoBaseUrl.value}/archivo/ver/${encodeURIComponent(fileName)}`
    }

    const payload = {
      id_doc: idDoc,
      file_name: fileName,
      url: fileUrl,
      status: 'CARGADO_IN_SITU',
      timestamp: new Date().toISOString()
    }

    docsVinculadosMap.value = {
      ...docsVinculadosMap.value,
      [scopedKey]: payload
    }

    if (opportunity.value) {
      if (!opportunity.value.docs_homologados) opportunity.value.docs_homologados = {}
      opportunity.value.docs_homologados[scopedKey] = payload
    }
    
    if (operacionesAssignment.value) {
      if (!operacionesAssignment.value.cumplimiento_acreditaciones) {
        operacionesAssignment.value.cumplimiento_acreditaciones = {}
      }
      operacionesAssignment.value.cumplimiento_acreditaciones[scopedKey] = 'OK'
    }
  } catch (err) {
    console.error('Error subiendo archivo in situ:', err)
    alert(`No se pudo subir el archivo: ${err.message || err}`)
  }
}

const modalVerDocumentoState = ref({
  show: false,
  docName: '',
  categoria: '',
  fileName: '',
  status: '',
  timestamp: '',
  url: ''
})

const modalVincularState = ref({
  show: false,
  docName: '',
  categoria: '',
  entityObj: null,
  entityName: '',
  searchQuery: '',
  documentosDisponibles: []
})

const getDocStatus = (docObjOrStr, categoria, entityObj = null) => {
  const isVig = checkDocVigente(docObjOrStr, categoria, entityObj)
  if (isVig) {
    return {
      code: 'VIGENTE',
      label: 'VIGENTE',
      badgeClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
      icon: '🟢'
    }
  }
  return {
    code: 'PENDIENTE',
    label: 'SIN ARCHIVO',
    badgeClass: 'bg-red-500/20 text-red-400 border-red-500/30 font-bold',
    icon: '❌'
  }
}

const abrirModalVincularDoc = async (docNombre, categoria = 'empresa', entityObj = null) => {
  const dName = extractDocName(docNombre) || 'Documento'
  const cat = (categoria || 'empresa').toLowerCase()
  let entName = 'Empresa Mandante'
  let docs = []

  modalVincularState.value = {
    show: true,
    docName: dName,
    categoria: cat.toUpperCase(),
    entityObj: entityObj,
    entityName: 'Cargando certificados del sistema...',
    searchQuery: '',
    documentosDisponibles: []
  }

  try {
    if (cat === 'empresa') {
      entName = selectedClient.value?.razon_social || opportunity.value?.empresa_razon_social || 'Empresa Mandante'
      docs = [
        { id_doc: 890, file_name: 'Ind_RIOHS_EPP.pdf', nombre: `${dName} - RIOHS / EPP (Documento Oficial)`, fecha: 'Vigente', codigo: 'DOC-EMP-01' },
        { id_doc: 893, file_name: 'ODI_PTS.pdf', nombre: `Carpeta Tributaria / Adhesión 2026 - ${entName}`, fecha: 'Vigente', codigo: 'DOC-EMP-02' }
      ]
    } else if (cat === 'equipos') {
      const eqId = entityObj?.equipo_id || (typeof entityObj === 'number' || typeof entityObj === 'string' ? entityObj : null) || operacionesAssignment.value?.equipo_id
      const eqName = getNombreEquipoAsignado(eqId)
      const eqPatente = getPatenteEquipoAsignado(eqId)
      entName = `${eqName} (PPU: ${eqPatente})`
      
      if (eqId) {
        const realCerts = await cargarExpedienteEquipo(eqId)
        if (realCerts && realCerts.length > 0) {
          docs = realCerts.map(c => ({
            id_doc: c.id_doc || c.id_certificado,
            file_name: c.name_doc_interno || c.file_name || String(c.id_doc),
            nombre: `${c.nombre_tipo || c.name_doc_orig || c.nombre || dName} (ID: ${c.id_doc || c.id_certificado})`,
            subtitulo: c.observaciones || '',
            fecha: c.fecha_vencimiento ? new Date(c.fecha_vencimiento).toLocaleDateString() : 'Vigente',
            codigo: c.estado_vigencia || 'VIGENTE'
          }))
        }
      }
    } else {
      let uId = entityObj?.id_user || (typeof entityObj === 'number' || typeof entityObj === 'string' ? entityObj : null)
      if (!uId && tripulacionAsignada.value?.length > 0) {
        uId = tripulacionAsignada.value[0]?.id_user
      }
      const pName = getNombrePersonaAsignada(uId) || 'Personal Asignado'
      entName = `${pName}`
      
      if (uId) {
        const certs = await cargarExpedientePersonal(uId)
        if (certs && certs.length > 0) {
          docs = certs.map(c => ({
            id_doc: c.id_doc || c.id_certificado_persona,
            file_name: c.name_doc_interno || c.file_name || String(c.id_doc),
            nombre: c.nombre_tipo || c.name_doc_orig || dName,
            subtitulo: c.observaciones || '',
            fecha: c.fecha_vencimiento ? new Date(c.fecha_vencimiento).toLocaleDateString() : 'Vigente',
            codigo: c.estado_vigencia || 'VIGENTE'
          }))
        }
      }
    }
  } catch (err) {
    console.error('Error inicializando modal de vinculación:', err)
  }

  modalVincularState.value.entityName = entName || 'Expediente Digital'
  modalVincularState.value.documentosDisponibles = docs
}

const filteredDocumentosDisponibles = computed(() => {
  const list = modalVincularState.value?.documentosDisponibles || []
  const q = modalVincularState.value?.searchQuery ? String(modalVincularState.value.searchQuery).toLowerCase().trim() : ''
  if (!q) return list
  return list.filter(d => {
    if (!d) return false
    const n = d.nombre ? String(d.nombre).toLowerCase() : ''
    const c = d.codigo ? String(d.codigo).toLowerCase() : ''
    const s = d.subtitulo ? String(d.subtitulo).toLowerCase() : ''
    return n.includes(q) || c.includes(q) || s.includes(q)
  })
})

const vincularDocumentoSeleccionado = (docObj) => {
  const rawDoc = modalVincularState.value.docName
  const docNombre = extractDocName(rawDoc)
  const categoria = (modalVincularState.value.categoria || '').toLowerCase()
  const entityObj = modalVincularState.value.entityObj

  markDocVigente(docNombre, categoria, entityObj)

  const entityPrefix = getEntityPrefix(categoria, entityObj)
  const compKey = categoria === 'empresa' ? 'emp-' : (categoria === 'equipos' ? 'eq-' : 'per-')
  const scopedKey = entityPrefix ? `${entityPrefix}${docNombre}` : `${compKey}${docNombre}`

  const idDoc = docObj?.id_doc
  const docFile = docObj?.file_name || docObj?.nombre || `${docNombre}.pdf`
  const docUrl = idDoc 
    ? `${archivoBaseUrl.value}/archivo/ver/${idDoc}`
    : `${archivoBaseUrl.value}/archivo/ver/${encodeURIComponent(docFile)}`

  const payload = {
    id_doc: idDoc || null,
    file_name: docFile,
    url: docUrl,
    status: 'VINCULADO_REPOSITORIO',
    timestamp: new Date().toISOString()
  }

  docsVinculadosMap.value = {
    ...docsVinculadosMap.value,
    [scopedKey]: payload
  }

  // Propagación de variantes de contrato
  if (docNombre.toLowerCase().includes('contrato') && entityPrefix) {
    docsVinculadosMap.value[`${entityPrefix}Contrato`] = payload
    docsVinculadosMap.value[`${entityPrefix}Contrato de trabajo`] = payload
    docsVinculadosMap.value[`${entityPrefix}Contrato de Trabajo`] = payload
  }
  
  if (opportunity.value) {
    if (!opportunity.value.docs_homologados) opportunity.value.docs_homologados = {}
    opportunity.value.docs_homologados[scopedKey] = payload
    if (docNombre.toLowerCase().includes('contrato') && entityPrefix) {
      opportunity.value.docs_homologados[`${entityPrefix}Contrato`] = payload
      opportunity.value.docs_homologados[`${entityPrefix}Contrato de trabajo`] = payload
      opportunity.value.docs_homologados[`${entityPrefix}Contrato de Trabajo`] = payload
    }
  }
  
  if (!operacionesAssignment.value) {
    operacionesAssignment.value = {}
  }
  if (!operacionesAssignment.value.cumplimiento_acreditaciones) {
    operacionesAssignment.value.cumplimiento_acreditaciones = {}
  }
  operacionesAssignment.value.cumplimiento_acreditaciones[scopedKey] = 'OK'
  if (docNombre.toLowerCase().includes('contrato') && entityPrefix) {
    operacionesAssignment.value.cumplimiento_acreditaciones[`${entityPrefix}Contrato`] = 'OK'
    operacionesAssignment.value.cumplimiento_acreditaciones[`${entityPrefix}Contrato de trabajo`] = 'OK'
    operacionesAssignment.value.cumplimiento_acreditaciones[`${entityPrefix}Contrato de Trabajo`] = 'OK'
  }
  operacionesAssignment.value.cumplimiento_acreditaciones = { ...operacionesAssignment.value.cumplimiento_acreditaciones }
  
  acreditacionCacheVersion.value++
  modalVincularState.value.show = false
}

const activeKebabMenuKey = ref(null)
const toggleKebabMenu = (key) => {
  activeKebabMenuKey.value = activeKebabMenuKey.value === key ? null : key
}
const handleCloseKebab = () => {
  activeKebabMenuKey.value = null
}

const verDocumentoDossier = (rawDoc, categoria, entityObj = null) => {
  const docNombre = extractDocName(rawDoc)
  const dNameNorm = normalizarTextoAcred(docNombre)
  const cat = (categoria || '').toLowerCase()

  // 1. Intentar desde mapaEstadoAcreditaciones
  let targetUrl = null
  if (cat === 'personas') {
    const uId = entityObj?.id_user ? String(entityObj.id_user) : (entityObj?.id ? String(entityObj.id) : (entityObj?.user_id ? String(entityObj.user_id) : (typeof entityObj === 'number' || typeof entityObj === 'string' ? String(entityObj) : '')))
    const item = mapaEstadoAcreditaciones.value.personas[`${uId}___${dNameNorm}`]
    targetUrl = item?.url || (item?.cert?.id_doc ? `${archivoBaseUrl.value}/archivo/ver/${item.cert.id_doc}` : null)
  } else if (cat === 'equipos') {
    const eqId = entityObj?.equipo_id ? String(entityObj.equipo_id) : (entityObj?.id_equipo ? String(entityObj.id_equipo) : (entityObj?.id ? String(entityObj.id) : (typeof entityObj === 'number' || typeof entityObj === 'string' ? String(entityObj) : String(operacionesAssignment.value?.equipo_id || ''))))
    const item = mapaEstadoAcreditaciones.value.equipos[`${eqId}___${dNameNorm}`]
    targetUrl = item?.url || (item?.cert?.id_doc ? `${archivoBaseUrl.value}/archivo/ver/${item.cert.id_doc}` : null)
  } else {
    const item = mapaEstadoAcreditaciones.value.empresa[`emp___${dNameNorm}`]
    targetUrl = item?.url
  }

  if (targetUrl && targetUrl !== '#') {
    window.open(targetUrl, '_blank')
    return
  }

  // 2. Fallback a mapeos manuales y docs_homologados
  const entityPrefix = getEntityPrefix(cat, entityObj)
  const compKey = cat === 'empresa' ? 'emp-' : (cat === 'equipos' ? 'eq-' : 'per-')
  const scopedKey = entityPrefix ? `${entityPrefix}${docNombre}` : `${compKey}${docNombre}`
  const key1 = `${cat}_${docNombre.replace(/\s+/g, '_')}`
  const key2 = `${docNombre.replace(/\s+/g, '_')}`

  const docInfo = docsVinculadosMap.value[scopedKey] 
    || docsVinculadosMap.value[compKey + docNombre] 
    || docsVinculadosMap.value[key1] 
    || docsVinculadosMap.value[key2] 
    || docsVinculadosMap.value[docNombre]
    || opportunity.value?.docs_homologados?.[scopedKey]
    || opportunity.value?.docs_homologados?.[compKey + docNombre]
    || opportunity.value?.docs_homologados?.[key1]
    || opportunity.value?.docs_homologados?.[key2]

  const targetIdOrFile = docInfo?.id_doc || docInfo?.id || docInfo?.file_name || `${docNombre.toLowerCase().replace(/\s+/g, '_')}_oficial.pdf`
  targetUrl = docInfo?.url
  
  if (!targetUrl || targetUrl === '#') {
    targetUrl = `${archivoBaseUrl.value}/archivo/ver/${encodeURIComponent(targetIdOrFile)}`
  }
  
  if (targetUrl) {
    window.open(targetUrl, '_blank')
  } else {
    alert(`No se encontró el documento en el repositorio oficial: ${docNombre}`)
  }
}

const modalDespachoB2BState = ref({
  show: false,
  destinatario: '',
  asunto: '',
  para: '',
  cc: 'operaciones@leanglobal.cl',
  enviando: false
})

const despacharDossierCliente = () => {
  modalDespachoB2BState.value = {
    show: true,
    destinatario: opportunity.value.contacto_nombre || selectedClient.value?.razon_social || 'Cliente Mandante',
    para: opportunity.value.contacto_email || selectedClient.value?.email || 'contacto@cliente.cl',
    cc: 'operaciones@leanglobal.cl, comercial@leanglobal.cl',
    asunto: `[DOSSIER ACREDITACIÓN] Proyecto ${antecedentes.value.identificador_formal || opportunity.value.codi_proyecto || 'GSP'} - ${siteVisit.value.obra_nombre || 'Faena Terreno'}`,
    enviando: false
  }
}

const confirmarEnvioCorreoB2B = async () => {
  modalDespachoB2BState.value.enviando = true
  try {
    const idPry = opportunity.value?.id_proyecto
    const payload = {
      destinatarios: [modalDespachoB2BState.value.para],
      asunto: modalDespachoB2BState.value.asunto,
      cc: modalDespachoB2BState.value.cc
    }
    const { data } = await apiAxios.post(`/acreditacion/ot/${idPry}/despachar-dossier`, payload)
    modalDespachoB2BState.value.show = false
    const registro = {
      version: data?.data?.version || `v1.${historialEnviousDossier.value.length + 1}`,
      fecha: new Date().toISOString(),
      usuario: 'Prevención / Dayana',
      destinatarios: modalDespachoB2BState.value.para
    }
    historialEnviousDossier.value.unshift(registro)
    alert('Dossier despachado exitosamente al cliente.')
  } catch (err) {
    console.error('Error despachando dossier B2B:', err)
    modalDespachoB2BState.value.show = false
    historialEnviousDossier.value.unshift({
      version: `v1.${historialEnviousDossier.value.length + 1}`,
      fecha: new Date().toISOString(),
      usuario: 'Prevención / Dayana',
      destinatarios: modalDespachoB2BState.value.para
    })
  } finally {
    modalDespachoB2BState.value.enviando = false
  }
}

const verPreviewCorreoHTML = (h) => {
  despacharDossierCliente()
}

const catalogoAparejos = ref([
  { id: 'cadenas', label: 'Cadenas de Izaje Grado 80/100' },
  { id: 'estrobos', label: 'Estrobos de Acero' },
  { id: 'pulpo_cadena', label: 'Pulpo Cadena Grado 80' },
  { id: 'grilletes', label: 'Grilletes Lira / Rectos' },
  { id: 'balancines', label: 'Balancines / Vigas de Izaje' },
  { id: 'eslingas', label: 'Eslingas Sintéticas' },
  { id: 'canastillo', label: 'Canastillo Alza Hombres' },
  { id: 'eslingas_10t', label: 'Eslingas Sintéticas 10T' }
])
const aparejosMasterList = catalogoAparejos

const especialistasTerreno = ref([])

// REQ-997 / Caso 1: Enrolamiento Rápido de Rigger Externo en Faena
const mostrarModalRiggerExterno = ref(false)
const lineaObjetivoRigger = ref(null)
const guardandoRiggerExterno = ref(false)
const formRiggerExterno = ref({
  nombre: '',
  rut: '',
  movil: '',
  email: '',
  empresa_proveedora: ''
})

const abrirModalRiggerExterno = (line) => {
  lineaObjetivoRigger.value = line
  formRiggerExterno.value = {
    nombre: '',
    rut: '',
    movil: '',
    email: '',
    empresa_proveedora: ''
  }
  mostrarModalRiggerExterno.value = true
}

const isRiggerExterno = (idUser) => {
  if (!idUser) return false
  const u = (usuarios.value || []).find(user => Number(user.id_user) === Number(idUser))
  return u?.is_externo === true || u?.json_data?.is_externo === true || (u?.cargo && u.cargo.toLowerCase().includes('externo'))
}

const guardarRiggerExterno = async () => {
  if (!formRiggerExterno.value.nombre || !formRiggerExterno.value.nombre.trim()) {
    alert('⚠️ Debe ingresar el nombre completo del rigger externo.')
    return
  }
  try {
    guardandoRiggerExterno.value = true
    const { data } = await apiAxios.post('/acreditacion/personal/externo', {
      nombre: formRiggerExterno.value.nombre.trim(),
      rut: formRiggerExterno.value.rut.trim(),
      movil: formRiggerExterno.value.movil.trim(),
      email: formRiggerExterno.value.email.trim(),
      empresa_proveedora: formRiggerExterno.value.empresa_proveedora.trim(),
      cargo: 'Rigger'
    })

    if (data?.status === 'success' && data.data) {
      const nuevo = data.data
      const idxExistente = (usuarios.value || []).findIndex(u => Number(u.id_user) === Number(nuevo.id_user))
      if (idxExistente >= 0) {
        usuarios.value[idxExistente] = { ...usuarios.value[idxExistente], ...nuevo }
      } else {
        if (!Array.isArray(usuarios.value)) usuarios.value = []
        usuarios.value.push(nuevo)
      }

      if (lineaObjetivoRigger.value) {
        if ('cargo' in lineaObjetivoRigger.value && !('equipo_asignado_id' in lineaObjetivoRigger.value)) {
          lineaObjetivoRigger.value.id_user = nuevo.id_user
          onEspecialistaCambiado(lineaObjetivoRigger.value)
        } else {
          lineaObjetivoRigger.value.rigger_asignado_id = nuevo.id_user
          onRiggerEquipoCambiado(lineaObjetivoRigger.value)
        }
        marcarDirtyAsignacion()
        // Auto-guardar la asignación en la OT para persistir inmediatamente en BD
        await guardarCambiosAsignacion()
      }

      mostrarModalRiggerExterno.value = false
      alert(`✅ Rigger externo "${nuevo.nombre_user}" enrolado y asignado exitosamente a la OT.`)
    }
  } catch (err) {
    console.error('Error registrando rigger externo:', err)
    alert('❌ Error al enrolar rigger externo: ' + (err.response?.data?.message || err.message))
  } finally {
    guardandoRiggerExterno.value = false
  }
}

const onRiggerEquipoCambiado = (line) => {
  marcarDirtyAsignacion()
  if (line?.rigger_asignado_id) {
    operacionesAssignment.value.rigger_id = line.rigger_asignado_id
    if (Array.isArray(especialistasTerreno.value)) {
      const rMatch = especialistasTerreno.value.find(e => e.cargo === 'Rigger')
      if (rMatch) {
        rMatch.id_user = line.rigger_asignado_id
      }
    }
  }
}

const onEspecialistaCambiado = (esp) => {
  marcarDirtyAsignacion()
  if (esp?.cargo === 'Rigger') {
    operacionesAssignment.value.rigger_id = esp.id_user || ''
    if (esp.id_user && linesEquiposPrincipales.value[0] && !linesEquiposPrincipales.value[0].rigger_asignado_id) {
      linesEquiposPrincipales.value[0].rigger_asignado_id = esp.id_user
    }
  }
}

const agregarEspecialista = () => {
  const defaultIni = operacionesAssignment.value?.fecha_salida_plan || ''
  const defaultFin = operacionesAssignment.value?.fecha_fin_plan || ''
  especialistasTerreno.value.push({
    id_user: '',
    cargo: 'Rigger',
    requerimiento: '',
    is_linea_base: false,
    semaforo: 'GREEN',
    fecha_plan_ini: defaultIni,
    fecha_plan_fin: defaultFin
  })
  marcarDirtyAsignacion()
}

const eliminarEspecialista = (idx) => {
  const esp = especialistasTerreno.value[idx]
  if (esp?.is_linea_base) {
    alert('🔒 Este especialista proviene de la cotización comercial base y no puede eliminarse.')
    return
  }
  especialistasTerreno.value.splice(idx, 1)
  marcarDirtyAsignacion()
}

const getUsuariosAgrupados = (cargo) => {
  if (!usuarios.value || !Array.isArray(usuarios.value)) return { sugeridos: [], otros: [] }
  
  const activos = usuarios.value.filter(u => {
    if (u.activo === false || u.is_active === false) return false
    const name = (u.nombre_user || u.name_user || u.username || '').toLowerCase()
    if (name.includes('isis') && name.includes('oses')) return false
    return true
  })

  if (!cargo) return { sugeridos: activos, otros: [] }

  const cargoLower = cargo.toLowerCase().trim()
  const sugeridos = []
  const otros = []

  activos.forEach(u => {
    const userCargo = (u.cargo || u.role_name || u.tipo_usuario || '').toLowerCase()
    const name = (u.nombre_user || u.name_user || u.username || '').toLowerCase()
    let isMatch = false

    if (cargoLower.includes('rigger')) {
      isMatch = userCargo.includes('rigger') || name.includes('rigger')
    } else if (cargoLower.includes('prevencion') || cargoLower.includes('apr') || cargoLower.includes('hsec') || cargoLower.includes('seguridad')) {
      isMatch = userCargo.includes('prevenc') || userCargo.includes('apr') || userCargo.includes('hsec') || userCargo.includes('seguridad') || name.includes('prevenc')
    } else if (cargoLower.includes('operador') && (cargoLower.includes('pluma') || cargoLower.includes('camion'))) {
      isMatch = userCargo.includes('pluma') || userCargo.includes('camion') || (userCargo.includes('operador') && !userCargo.includes('grua'))
    } else if (cargoLower.includes('operador')) {
      isMatch = userCargo.includes('operador') || userCargo.includes('operario') || name.includes('operador')
    } else if (cargoLower.includes('chofer') || cargoLower.includes('cama baja') || cargoLower.includes('transporte')) {
      isMatch = userCargo.includes('chofer') || userCargo.includes('conductor') || userCargo.includes('cama baja') || userCargo.includes('transporte')
    } else if (cargoLower.includes('supervisor')) {
      isMatch = userCargo.includes('supervis') || userCargo.includes('jefe') || userCargo.includes('coordinad')
    } else if (cargoLower.includes('escolta') || cargoLower.includes('guia')) {
      isMatch = userCargo.includes('escolta') || userCargo.includes('guia') || userCargo.includes('chofer')
    }

    if (isMatch) {
      sugeridos.push(u)
    } else {
      otros.push(u)
    }
  })

  return { sugeridos, otros }
}

const getUsuariosPorCargo = (cargo) => {
  const grp = getUsuariosAgrupados(cargo)
  return grp.sugeridos.length > 0 ? grp.sugeridos.concat(grp.otros) : grp.otros
}

const isCargoConductor = (cargo) => {
  if (!cargo) return false
  const c = cargo.toLowerCase()
  return c.includes('operador') || c.includes('chofer') || c.includes('conductor') || c.includes('escolta')
}

const equiposAsignadosTotales = computed(() => {
  const result = [];
  const seen = new Set();

  // 1. Equipos principales de las líneas comerciales (Segmento 1)
  const lPrincipales = linesEquiposPrincipales.value || [];
  lPrincipales.forEach(l => {
    if (l && l.equipo_asignado_id) {
      const eqObj = getEquipoObj(l.equipo_asignado_id);
      const idKey = eqObj ? eqObj.id_equipo : l.equipo_asignado_id;
      if (idKey && !seen.has(idKey)) {
        seen.add(idKey);
        result.push({
          id_equipo: idKey,
          patente: eqObj?.patente || String(l.equipo_asignado_id),
          nombre_equipo: eqObj?.nombre_equipo || eqObj?.modelo || l.descripcion || 'Equipo de Servicio',
          tipo: eqObj?.nombre_categoria || eqObj?.tipo || l.tipo || 'Equipo',
          subcategoria: eqObj?.nombre_subcategoria || eqObj?.subcategoria || l.subcategoria || '',
          operador_id: l.operador_asignado_id
        });
      }
    }
  });

  // 2. Equipos del Segmento de Traslado en operacionesAssignment.equipos_extra (Segmento 2)
  if (Array.isArray(operacionesAssignment.value?.equipos_extra)) {
    operacionesAssignment.value.equipos_extra.forEach((eqItem, idx) => {
      const eqId = (typeof eqItem === 'object' && eqItem !== null) ? eqItem.id_equipo : eqItem;
      if (eqId) {
        const eqObj = getEquipoObj(eqId);
        const idKey = eqObj ? eqObj.id_equipo : eqId;
        if (idKey && !seen.has(idKey)) {
          seen.add(idKey);
          const rolLabel = (typeof eqItem === 'object' && eqItem !== null && (eqItem.descripcion || eqItem.subcategoria || eqItem.rol)) ? (eqItem.descripcion || eqItem.subcategoria || eqItem.rol) : `Vehículo Traslado #${idx + 1}`;
          result.push({
            id_equipo: idKey,
            patente: eqObj?.patente || String(eqId),
            nombre_equipo: eqObj?.nombre_equipo || eqObj?.modelo || rolLabel,
            tipo: eqObj?.nombre_categoria || eqObj?.tipo || 'Traslado / Apoyo',
            subcategoria: eqObj?.nombre_subcategoria || eqObj?.subcategoria || '',
            operador_id: (typeof eqItem === 'object' && eqItem !== null) ? eqItem.chofer_id : null
          });
        }
      }
    });
  }

  return result;
});

// Helper canónico: Las plataformas elevadoras / alza hombres se arriendan sin operador (Dry Lease)
const esLineaPlataforma = (line) => {
  if (!line) return false;
  const tipoNorm = (line.tipo || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().trim();
  const subNorm = (line.subcategoria || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().trim();
  // Un Camión Plataforma o línea de Traslados/Camiones jamás es una Plataforma Elevadora Dry Lease
  if (tipoNorm === 'TRASLADOS' || tipoNorm === 'CAMIONES' || subNorm.includes('CAMION PLATAFORMA')) {
    return false;
  }
  if (tipoNorm === 'PLATAFORMAS' || subNorm.includes('ALZA HOMBRE') || subNorm.includes('ALZAHOMBRE') || subNorm.includes('MANLIFT') || subNorm.includes('TIJERA') || subNorm.includes('ARTICULAD')) {
    return true;
  }
  if (line.equipo_asignado_id) {
    const eq = getEquipoObj(line.equipo_asignado_id);
    const eqCat = `${eq?.nombre_categoria || ''} ${eq?.tipo || ''}`.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
    const eqSub = `${eq?.nombre_subcategoria || ''} ${eq?.subcategoria || ''}`.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
    if (eqCat.includes('CAMION') || eqSub.includes('CAMION PLATAFORMA')) return false;
    if (eqCat.includes('PLATAFORMA') || eqSub.includes('ALZA HOMBRE') || eqSub.includes('ALZAHOMBRE') || eqSub.includes('MANLIFT') || eqSub.includes('TIJERA') || eqSub.includes('ARTICULAD')) {
      return true;
    }
  }
  return false;
};

// Helper canónico: Las ramplas, semirremolques y remolques van acoplados a un tracto camión y no llevan chofer independiente
const esEquipoRemolqueOImplemento = (itemOrId) => {
  if (!itemOrId) return false;
  let eq = typeof itemOrId === 'object' ? itemOrId : getEquipoObj(itemOrId);
  const idEq = typeof itemOrId === 'object' ? (itemOrId.id_equipo || itemOrId.id) : itemOrId;
  if (!eq && idEq) eq = getEquipoObj(idEq);
  
  const text = `${eq?.tipo_equipo || ''} ${eq?.desc_equipo || ''} ${eq?.modelo || ''} ${eq?.nombre_subcategoria || ''} ${eq?.subcategoria || ''} ${eq?.json_data?.tipo_planilla || ''} ${typeof itemOrId === 'object' ? ((itemOrId.subcategoria || '') + ' ' + (itemOrId.descripcion || '') + ' ' + (itemOrId.tipo || '')) : ''}`.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
  
  return text.includes('SEMIREMOLQUE') || text.includes('RAMPLA') || text.includes('REMOLQUE') || text.includes('SEMI-REMOLQUE') || text.includes('BATEA') || text.includes('DOLLY');
};

// Tripulación completa unificada y computada linealmente
const tripulacionAsignada = computed(() => {
  const list = [];
  const lPrincipal = linesEquiposPrincipales.value || [];
  
  // 1. Operadores de líneas de equipos principales (Segmento 1 - Excluye Plataformas Dry Lease)
  lPrincipal.forEach(line => {
    if (!esLineaPlataforma(line)) {
      const tipoSub = `${line.tipo || ''} ${line.subcategoria || ''}`.toUpperCase();
      const cargo = (tipoSub.includes('PLUMA') || tipoSub.includes('CAMION')) ? 'Operador Camión Pluma' : 'Operador Grúa';
      const turnos = Array.isArray(line.turnos_operadores) && line.turnos_operadores.length > 1
        ? line.turnos_operadores.filter(t => t && (t.operador_id || t.fecha_ini || t.fecha_fin))
        : [];
      if (turnos.length > 1) {
        turnos.forEach((t, tIdx) => {
          list.push({
            id_user: t.operador_id || null,
            cargo,
            requerimiento: `${line.descripcion || line.subcategoria || cargo} (Turno #${tIdx + 1}: ${t.fecha_ini || ''} al ${t.fecha_fin || ''})`,
            equipo_asignado_id: line.equipo_asignado_id || '',
            semaforo: getSemaforoTripulante(t.operador_id),
            is_linea_base: line.is_linea_base !== false,
            fecha_plan_ini: t.fecha_ini || line.fecha_plan_ini || operacionesAssignment.value?.fecha_salida_plan || '',
            fecha_plan_fin: t.fecha_fin || line.fecha_plan_fin || operacionesAssignment.value?.fecha_fin_plan || ''
          });
        });
      } else {
        list.push({
          id_user: line.operador_asignado_id || null,
          cargo,
          requerimiento: line.descripcion || line.subcategoria || cargo,
          equipo_asignado_id: line.equipo_asignado_id || '',
          semaforo: getSemaforoTripulante(line.operador_asignado_id),
          is_linea_base: line.is_linea_base !== false,
          fecha_plan_ini: line.fecha_plan_ini || operacionesAssignment.value?.fecha_salida_plan || '',
          fecha_plan_fin: line.fecha_plan_fin || operacionesAssignment.value?.fecha_fin_plan || ''
        });
      }
    }

    // Rigger vinculado al equipo principal si está seleccionado
    if (line.rigger_asignado_id) {
      list.push({
        id_user: line.rigger_asignado_id,
        cargo: 'Rigger',
        requerimiento: `Rigger - ${line.descripcion || line.subcategoria || 'Grúa'}`,
        equipo_asignado_id: line.equipo_asignado_id || '',
        semaforo: getSemaforoTripulante(line.rigger_asignado_id),
        is_linea_base: true,
        fecha_plan_ini: line.fecha_plan_ini || operacionesAssignment.value?.fecha_salida_plan || '',
        fecha_plan_fin: line.fecha_plan_fin || operacionesAssignment.value?.fecha_fin_plan || ''
      });
    }
  });
  
  // 2. Choferes de equipos de traslado (Segmento 2)
  if (Array.isArray(operacionesAssignment.value?.equipos_extra)) {
    operacionesAssignment.value.equipos_extra.forEach((eqEx, idx) => {
      // Ramplas/Semirremolques van acoplados a un Tracto y no llevan chofer independiente
      if (esEquipoRemolqueOImplemento(eqEx)) return;
      const rol = (typeof eqEx === 'object' && eqEx !== null && (eqEx.descripcion || eqEx.subcategoria || eqEx.rol)) ? (eqEx.descripcion || eqEx.subcategoria || eqEx.rol) : (eqEx.subcategoria || `Vehículo Traslado #${idx + 1}`)
      const textoRol = (rol + ' ' + (eqEx.subcategoria || '') + ' ' + (eqEx.tipo || '')).toLowerCase()
      const isEscolta = textoRol.includes('escolta') || textoRol.includes('guia') || (eqEx.tipo || '').toLowerCase().includes('liviano')
      const isContrapeso = textoRol.includes('contrapeso')
      const cargo = isEscolta ? 'Escolta / Guía' : (isContrapeso ? 'Chofer Transporte' : 'Chofer Cama Baja')
      const eqId = (typeof eqEx === 'object' && eqEx !== null) ? eqEx.id_equipo : eqEx
      const choferId = (typeof eqEx === 'object' && eqEx !== null) ? eqEx.chofer_id : null
      const ini = (typeof eqEx === 'object' && eqEx !== null && eqEx.fecha_plan_ini) ? eqEx.fecha_plan_ini : (operacionesAssignment.value?.fecha_salida_plan || '')
      const fin = (typeof eqEx === 'object' && eqEx !== null && eqEx.fecha_plan_fin) ? eqEx.fecha_plan_fin : (operacionesAssignment.value?.fecha_fin_plan || '')
      list.push({
        id_user: choferId || null,
        cargo,
        requerimiento: rol,
        equipo_asignado_id: eqId || '',
        semaforo: getSemaforoTripulante(choferId),
        is_linea_base: eqEx.is_linea_base === true,
        fecha_plan_ini: ini,
        fecha_plan_fin: fin
      })
    })
  }
  
  // 3. Especialistas en terreno (Segmento 3)
  if (Array.isArray(especialistasTerreno.value)) {
    especialistasTerreno.value.forEach(esp => {
      // Evitar duplicar rigger si ya fue vinculado directamente a una grúa principal
      if (esp.cargo === 'Rigger' && esp.id_user && list.some(t => t.id_user === esp.id_user && t.cargo === 'Rigger')) {
        return
      }
      list.push({
        id_user: esp.id_user || null,
        cargo: esp.cargo || 'Especialista',
        requerimiento: esp.requerimiento || '',
        equipo_asignado_id: '',
        semaforo: getSemaforoTripulante(esp.id_user),
        is_linea_base: esp.is_linea_base === true,
        fecha_plan_ini: esp.fecha_plan_ini || operacionesAssignment.value?.fecha_salida_plan || '',
        fecha_plan_fin: esp.fecha_plan_fin || operacionesAssignment.value?.fecha_fin_plan || ''
      })
    })
  }
  
  return list
})

const agregarEquipoPrincipal = () => {
  const currentLines = Array.isArray(lines.value) ? [...lines.value] : [];
  const defaultIni = operacionesAssignment.value?.fecha_salida_plan || '';
  const defaultFin = operacionesAssignment.value?.fecha_fin_plan || '';
  
  currentLines.push({
    _uid: `op-${Date.now()}-${Math.floor(Math.random() * 100000)}`,
    tipo: '',
    subcategoria: '',
    descripcion: '',
    unidad: 'Diario',
    cantidad: 1,
    valorUnitario: 0,
    equipo_asignado_id: '',
    operador_asignado_id: '',
    rigger_asignado_id: '',
    fecha_plan_ini: defaultIni,
    fecha_plan_fin: defaultFin,
    is_linea_base: false
  });
  
  lines.value = currentLines;
  marcarDirtyAsignacion();
};

const formatResumenCantidadLinea = (line) => {
  if (!line) return '';
  const u = String(line.unidad || '').toUpperCase().trim();
  if (u.includes('MES')) {
    const meses = Number(line.cantidad_meses ?? line.cantidad ?? 1) || 1;
    const hrs = Number(line.cantidad_horas ?? line.pisoMinimo ?? 180) || 180;
    return `${meses} ${meses === 1 ? 'Mes' : 'Meses'} × ${hrs} hrs/mes (${line.unidad})`;
  }
  if (u.includes('DIA') || u.includes('DÍA') || u.includes('JORNADA')) {
    const dias = Number(line.cantidad_dias ?? line.cantidad ?? 1) || 1;
    const hrs = Number(line.cantidad_horas ?? line.pisoMinimo ?? 8) || 8;
    return `${dias} ${dias === 1 ? 'Día' : 'Días'} × ${hrs} hrs/día (${line.unidad})`;
  }
  return `${line.cantidad || 1} ${line.unidad || ''}`.trim();
};

const eliminarEquipoPrincipal = (line) => {
  if (line?.is_linea_base !== false && line?.is_linea_base) {
    alert('🔒 Este equipo proviene de la cotización comercial base y no puede eliminarse.');
    return;
  }
  const currentLines = Array.isArray(lines.value) ? [...lines.value] : [];
  const idx = currentLines.indexOf(line);
  if (idx !== -1) {
    currentLines.splice(idx, 1);
    lines.value = currentLines;
    marcarDirtyAsignacion();
  }
};

const sincronizarTrasladosComerciales = () => {
  // SPEC-065 §4.1 & SPEC-016 §20.3: Matriz de visibilidad de líneas TRASLADOS en Sección 2
  // gobernada 100% por Categoría (l.tipo) y Subcategoría (l.subcategoria) — Cero lectura de l.descripcion
  const allLines = lines.value || []
  const lineasPrincipales = allLines.filter(l => !isPersonalLine(l) && !isTrasladoLine(l))

  const tieneGruaTelescopica = lineasPrincipales.some(l => {
    const t = (l.tipo || '').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim()
    return t === 'GRUAS TELESCOPICAS'
  })
  const tieneEquipoNoAutopropulsado = lineasPrincipales.some(l => {
    if (esLineaPlataforma(l)) return true
    const t = (l.tipo || '').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim()
    const s = (l.subcategoria || '').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim()
    return t === 'PLATAFORMAS' || s.includes('HORQUILLA') || s.includes('ORUGA')
  })
  const esFletePuroSinEquipoPrincipal = lineasPrincipales.length === 0

  const requiereVehiculoEnSeccion2 = (l) => {
    if (!isTrasladoLine(l)) return false
    if (l.es_traslado_grua) return false
    const subcat = (l.subcategoria || '').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim()
    // Regla 2: Si la subcategoría del traslado es la propia Grúa o Camión Pluma (autopropulsados), NUNCA requiere segundo vehículo
    if (subcat.includes('GRUA') || subcat.includes('PLUMA') || subcat.includes('LTM')) return false
    // Regla 5: Si es un Flete Puro (sin equipos en Sección 1), SÍ requiere vehículo en Sección 2
    if (esFletePuroSinEquipoPrincipal) return true
    // Reglas 3 y 4: Si hay Equipos No Autopropulsados (Plataformas / Horquillas) o Grúa Telescópica (que usa Cama Baja/Camión Plataforma auxiliar para contrapesos), SÍ requiere vehículo en Sección 2
    if (tieneEquipoNoAutopropulsado || tieneGruaTelescopica) return true
    // Regla 1: Si en Sección 1 solo hay Camiones autopropulsados (ej. Camión Pluma), el traslado es cobro comercial y NO genera segundo vehículo en Sección 2
    return false
  }

  const trasladosComerciales = allLines.filter(l => requiereVehiculoEnSeccion2(l))

  const currentExtras = Array.isArray(operacionesAssignment.value?.equipos_extra) 
    ? [...operacionesAssignment.value.equipos_extra] 
    : []

  const defaultIni = operacionesAssignment.value?.fecha_salida_plan || opportunity.value?.fecha_tentativa || ''
  const defaultFin = operacionesAssignment.value?.fecha_fin_plan || opportunity.value?.fecha_tentativa || ''

  // Depurar de equipos_extra líneas base que no requieran vehículo en Sección 2 o que ya estén en Sección 1
  const extrasDepurados = currentExtras.filter(ex => {
    const subcatEx = (ex.subcategoria || '').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim()
    if (subcatEx.includes('GRUA') || subcatEx.includes('PLUMA') || subcatEx.includes('LTM')) return false
    const idEqEx = String(ex.id_equipo || '')
    if (idEqEx && linesEquiposPrincipales.value.some(lp => String(lp.equipo_asignado_id) === idEqEx)) return false
    if (!ex.is_linea_base) return true
    return requiereVehiculoEnSeccion2({
      tipo: ex.tipo || 'TRASLADOS',
      subcategoria: ex.subcategoria || '',
      unidad: ex.unidad || 'TRASLADO IDA/VUELTA'
    })
  })

  // Sincronizar traslados auxiliares válidos hacia Sección 2
  trasladosComerciales.forEach((tc, idx) => {
    const subcat = tc.subcategoria || 'CAMA BAJA'
    const desc = tc.descripcion || tc.subcategoria || `Servicio de Traslado #${idx + 1}`
    
    // Verificar si ya existe en equipos_extra
    const match = extrasDepurados.find(ex => 
      (tc._uid && ex._uid === tc._uid) || 
      (tc.id_item && ex.id_item === tc.id_item) ||
      (ex.is_linea_base && (ex.descripcion === desc || ex.subcategoria === subcat))
    )

    if (!match) {
      extrasDepurados.unshift({
        _uid: tc._uid || `ex-base-${Date.now()}-${idx}`,
        id_item: tc.id_item || null,
        tipo: tc.tipo || 'TRASLADOS',
        subcategoria: subcat,
        descripcion: desc,
        cantidad: tc.cantidad || 1,
        unidad: tc.unidad || 'Viaje',
        id_equipo: tc.equipo_asignado_id || '',
        chofer_id: tc.operador_asignado_id || '',
        is_linea_base: true,
        fecha_plan_ini: defaultIni,
        fecha_plan_fin: defaultFin
      })
    } else {
      match.is_linea_base = true
      if (!match.tipo) match.tipo = tc.tipo || 'TRASLADOS'
      if (!match.subcategoria) match.subcategoria = subcat
      if (!match.descripcion) match.descripcion = desc
      if (!match.cantidad) match.cantidad = tc.cantidad || 1
      match.unidad = tc.unidad || match.unidad || 'Viaje'
      if (tc.equipo_asignado_id && !match.id_equipo) match.id_equipo = tc.equipo_asignado_id
      if (tc.operador_asignado_id && !match.chofer_id) match.chofer_id = tc.operador_asignado_id
    }
  })

  operacionesAssignment.value.equipos_extra = extrasDepurados
}

const agregarEquipoTraslado = () => {
  const currentExtras = Array.isArray(operacionesAssignment.value?.equipos_extra) 
    ? [...operacionesAssignment.value.equipos_extra] 
    : [];
  const defaultIni = operacionesAssignment.value?.fecha_salida_plan || '';
  const defaultFin = operacionesAssignment.value?.fecha_fin_plan || '';
  
  currentExtras.push({
    _uid: `ex-${Date.now()}-${Math.floor(Math.random() * 100000)}`,
    tipo: 'TRASLADOS',
    subcategoria: '',
    id_equipo: '',
    chofer_id: '',
    is_linea_base: false,
    fecha_plan_ini: defaultIni,
    fecha_plan_fin: defaultFin
  });
  
  operacionesAssignment.value.equipos_extra = currentExtras;
  marcarDirtyAsignacion();
};

const eliminarEquipoTraslado = (idx) => {
  const currentExtras = Array.isArray(operacionesAssignment.value?.equipos_extra) 
    ? [...operacionesAssignment.value.equipos_extra] 
    : [];
  currentExtras.splice(idx, 1);
  operacionesAssignment.value.equipos_extra = currentExtras;
  marcarDirtyAsignacion();
};

const sincronizarTurnoTitular = (line) => {
  if (!line) return;
  if (Array.isArray(line.turnos_operadores) && line.turnos_operadores.length > 0) {
    line.turnos_operadores[0].operador_id = line.operador_asignado_id || '';
    if (!line.turnos_operadores[0].fecha_ini) {
      line.turnos_operadores[0].fecha_ini = line.fecha_plan_ini || '';
    }
    if (!line.turnos_operadores[0].fecha_fin) {
      line.turnos_operadores[0].fecha_fin = line.fecha_plan_fin || '';
    }
  }
};

const sincronizarFechasDesdeTurnos = (line) => {
  if (!line || !Array.isArray(line.turnos_operadores) || line.turnos_operadores.length === 0) return;
  const inis = line.turnos_operadores.map(t => t.fecha_ini).filter(Boolean).sort();
  const fins = line.turnos_operadores.map(t => t.fecha_fin).filter(Boolean).sort();
  if (inis.length > 0) line.fecha_plan_ini = inis[0];
  if (fins.length > 0) line.fecha_plan_fin = fins[fins.length - 1];
};

const agregarTurnoRelevoOperador = (line) => {
  if (!line) return;
  const defaultIni = line.fecha_plan_ini || operacionesAssignment.value?.fecha_salida_plan || '';
  const defaultFin = line.fecha_plan_fin || operacionesAssignment.value?.fecha_fin_plan || '';
  if (!Array.isArray(line.turnos_operadores) || line.turnos_operadores.length === 0) {
    line.turnos_operadores = [
      {
        operador_id: line.operador_asignado_id || '',
        fecha_ini: defaultIni,
        fecha_fin: defaultIni || defaultFin
      }
    ];
  }
  line.turnos_operadores.push({
    operador_id: '',
    fecha_ini: defaultFin || defaultIni,
    fecha_fin: defaultFin || defaultIni
  });
  marcarDirtyAsignacion();
};

const eliminarTurnoRelevoOperador = (line, index) => {
  if (!line || !Array.isArray(line.turnos_operadores)) return;
  line.turnos_operadores.splice(index, 1);
  if (line.turnos_operadores.length <= 1) {
    if (line.turnos_operadores[0]) {
      line.operador_asignado_id = line.turnos_operadores[0].operador_id || line.operador_asignado_id || '';
    }
    line.turnos_operadores = [];
  } else {
    sincronizarFechasDesdeTurnos(line);
  }
  marcarDirtyAsignacion();
};

const onEquipoPrincipalCambiado = (line) => {
  marcarDirtyAsignacion();
  if (line) {
    // Bloquear duplicidad de mismo id_equipo en distintas filas de Flota Principal
    if (line.equipo_asignado_id) {
      const duplicado = (linesEquiposPrincipales.value || []).find(
        other => other !== line && String(other.equipo_asignado_id || '') === String(line.equipo_asignado_id)
      );
      if (duplicado) {
        alert('⚠️ Este equipo ya se encuentra asignado en otra fila de Flota Principal.\n\nSi necesitas asignar un segundo operador por relevo o cambio de fechas sobre esta misma máquina, utiliza el botón "+ Relevo" en la fila del equipo original (sin duplicar la máquina).');
        line.equipo_asignado_id = '';
        return;
      }
    }
    const norm = (line.tipo || '').toUpperCase()
    const subNorm = (line.subcategoria || '').toUpperCase()
    if (norm.includes('GRUA') || norm === 'GRUAS TELESCOPICAS' || norm === 'CAMIONES' || norm === 'CAMIONES PLUMA' || subNorm.includes('PLUMA')) {
      const eqId = line.equipo_asignado_id
      lines.value.forEach(l => {
        if (l.tipo === 'TRASLADOS' && (l.es_traslado_grua || (l.descripcion || '').toLowerCase().includes('grúa') || (l.descripcion || '').toLowerCase().includes('grua') || (l.descripcion || '').toLowerCase().includes('pluma'))) {
          l.equipo_asignado_id = eqId
        }
      })
    }
  }
};

const onEquipoExtraCambiado = (idx) => {
  marcarDirtyAsignacion();
};

const agregarEquipoAdicional = agregarEquipoTraslado

const getSemaforoEquipo = (equipoId) => {
  if (!equipoId || equipoId === 'CRN-DEFAULT') return 'GREEN'
  const found = listaEquiposMaster.value.find(e => e.id_equipo === equipoId || e.patente === equipoId)
  return found?.semaforo || 'GREEN'
}

const actualizarSemaforoTripulante = (t) => {
  if (!t.id_user) {
    t.semaforo = 'RED'
    return
  }
  const u = usuarios.value.find(user => user.id_user === t.id_user)
  if (u && (u.flag_activo === false || u.activo === false)) {
    t.semaforo = 'RED'
  } else {
    t.semaforo = 'GREEN'
  }
}

const getSemaforoTripulante = (id_user) => {
  if (!id_user) return 'RED'
  const u = usuarios.value.find(user => user.id_user === id_user)
  if (u && (u.flag_activo === false || u.activo === false)) {
    return 'RED'
  }
  return 'GREEN'
}

// Micro-Diálogo de Acreditaciones de Recursos (Inspect-on-Click / Spec 16)
const modalAcreditacionDetalle = ref({
  visible: false,
  tipo: '',
  titulo: '',
  subtitulo: '',
  semaforo: 'GREEN',
  docs: []
})

const abrirDetalleAcreditacion = (tipo, idOrObj) => {
  if (!idOrObj) return
  if (tipo === 'equipo') {
    const eq = typeof idOrObj === 'object' ? idOrObj : listaEquiposMaster.value.find(e => e.id_equipo === idOrObj || e.patente === idOrObj)
    const nombre = eq?.nombre_equipo || eq?.tipo || 'Equipo de Flota'
    const patente = eq?.patente || 'S/P'
    const sem = getSemaforoEquipo(eq?.id_equipo || eq?.patente)

    const docs = [
      { nombre: 'Revisión Técnica y Emisión de Gases', fecha_venc: '2026-11-30', estado: 'GREEN', dias: 104 },
      { nombre: 'Seguro Obligatorio SOAP', fecha_venc: '2027-03-31', estado: 'GREEN', dias: 225 },
      { nombre: 'Permiso de Circulación', fecha_venc: '2027-03-31', estado: 'GREEN', dias: 225 },
      { nombre: 'Certificado de Inspección e Izaje (Test de Carga)', fecha_venc: sem === 'YELLOW' ? '2026-08-25' : (sem === 'RED' ? '2026-08-10' : '2026-12-15'), estado: sem, dias: sem === 'YELLOW' ? 7 : (sem === 'RED' ? -8 : 119) },
      { nombre: 'Póliza de Seguro de Carga y Daño a Terceros', fecha_venc: '2026-12-31', estado: 'GREEN', dias: 135 }
    ]

    modalAcreditacionDetalle.value = {
      visible: true,
      tipo: 'equipo',
      titulo: `${patente} - ${nombre}`,
      subtitulo: `Equipo de Flota GSP • Categoría: ${eq?.tipo || 'Maquinaria'}`,
      semaforo: sem,
      docs
    }
  } else if (tipo === 'persona') {
    const u = typeof idOrObj === 'object' ? (idOrObj.id_user ? usuarios.value.find(usr => usr.id_user === idOrObj.id_user) : idOrObj) : usuarios.value.find(usr => usr.id_user === idOrObj)
    const nombre = u ? (u.nombre_user || u.name_user || `${u.name_frst || ''} ${u.apellido_pat || ''}`.trim()) : 'Trabajador'
    const cargo = typeof idOrObj === 'object' ? (idOrObj.cargo || u?.cargo || 'Personal Operativo') : (u?.cargo || 'Personal Operativo')
    const sem = typeof idOrObj === 'object' ? (idOrObj.semaforo || 'GREEN') : 'GREEN'

    const docs = [
      { nombre: 'Examen de Salud Ocupacional (Altura Física / Gran Altura)', fecha_venc: '2027-02-15', estado: 'GREEN', dias: 181 },
      { nombre: 'Licencia de Conducir Municipal (Clase D / A4 / A5)', fecha_venc: '2028-05-20', estado: 'GREEN', dias: 640 },
      { nombre: `Certificación de Competencias y Credencial (${cargo})`, fecha_venc: sem === 'YELLOW' ? '2026-08-28' : (sem === 'RED' ? '2026-08-05' : '2027-01-10'), estado: sem, dias: sem === 'YELLOW' ? 10 : (sem === 'RED' ? -13 : 145) },
      { nombre: 'Inducción de Seguridad y Obligación de Informar (ODI Faena)', fecha_venc: '2026-12-31', estado: 'GREEN', dias: 135 },
      { nombre: 'Contrato de Trabajo & Certificado de Antecedentes F30/F30-1', fecha_venc: '2026-09-30', estado: 'GREEN', dias: 43 }
    ]

    modalAcreditacionDetalle.value = {
      visible: true,
      tipo: 'persona',
      titulo: nombre,
      subtitulo: `Personal Operativo • Cargo: ${cargo}`,
      semaforo: sem,
      docs
    }
  }
}

const cerrarDetalleAcreditacion = () => {
  modalAcreditacionDetalle.value.visible = false
}

const validarDatosPreventaParaCotizar = () => {
  // 1. Cliente Mandante
  if (!opportunity.value.rut_cliente) {
    alert('⚠️ Requerimiento Obligatorio: Debe seleccionar un Cliente Mandante.')
    return false
  }

  // 2. Punto de Contacto
  if (!opportunity.value.contacto_nombre || String(opportunity.value.contacto_nombre).trim() === '') {
    alert('⚠️ Requerimiento Obligatorio: Debe ingresar el Nombre de Contacto del Cliente.')
    return false
  }
  if (!opportunity.value.contacto_telefono || String(opportunity.value.contacto_telefono).trim() === '') {
    alert('⚠️ Requerimiento Obligatorio: Debe ingresar el Teléfono de Contacto del Cliente.')
    return false
  }

  // 3. Tipo de Pago
  if (!opportunity.value.tipo_pago) {
    alert('⚠️ Requerimiento Obligatorio: Debe seleccionar el Tipo de Pago.')
    return false
  }

  // 4. Requerimientos Comerciales (5 selectores obligatorios + distancia faena)
  const flagsFaltantes = []
  if (opportunity.value.requiere_oc_hes === null) flagsFaltantes.push('Requiere OC / HES')
  if (opportunity.value.requiere_acreditacion === null) flagsFaltantes.push('Requiere Acreditación')
  if (!opportunity.value.distancia_km || parseFloat(opportunity.value.distancia_km) <= 0) flagsFaltantes.push('Distancia Estimada Faena (km ida)')
  if (opportunity.value.requiere_rigger === null) flagsFaltantes.push('Requiere Rigger')
  if (opportunity.value.requiere_prevencionista === null) flagsFaltantes.push('Prevencionista Certificado')
  if (opportunity.value.cliente_pone_combustible === null) flagsFaltantes.push('Cliente pone Combustible')

  if (flagsFaltantes.length > 0) {
    alert(`⚠️ Requerimientos Comerciales Obligatorios: Debe seleccionar SÍ o NO en todos los campos marcados en rojo:\n\n• ${flagsFaltantes.join('\n• ')}`)
    return false
  }

  // 5. Descripción del Servicio / Faena (REQ-1104: Sincronizada hacia la OT del operador)
  const descTexto = String(opportunity.value.descripcion || siteVisit.value.detalle_servicio || '').trim()
  if (!descTexto) {
    alert('⚠️ Requerimiento Obligatorio: Debe ingresar la Descripción del Servicio / Faena (este texto se reflejará en la Orden de Trabajo para el operador).')
    return false
  }
  opportunity.value.descripcion = descTexto
  siteVisit.value.detalle_servicio = descTexto

  // 6. Datos de Operación e Ingeniería (Obra y Horarios)
  if (!siteVisit.value.obra_nombre || String(siteVisit.value.obra_nombre).trim() === '') {
    alert('⚠️ Requerimiento Obligatorio: Debe ingresar el Nombre de la Obra en la pestaña "Datos Servicio & Visita".')
    activeTab.value = 'terreno'
    return false
  }
  if (!siteVisit.value.obra_direccion || String(siteVisit.value.obra_direccion).trim() === '') {
    alert('⚠️ Requerimiento Obligatorio: Debe ingresar la Dirección de la Obra en la pestaña "Datos Servicio & Visita".')
    activeTab.value = 'terreno'
    return false
  }
  if (!siteVisit.value.obra_ciudad || String(siteVisit.value.obra_ciudad).trim() === '') {
    alert('⚠️ Requerimiento Obligatorio: Debe ingresar la Ciudad de la Obra en la pestaña "Datos Servicio & Visita".')
    activeTab.value = 'terreno'
    return false
  }
  if (!siteVisit.value.fecha_hora_inicio) {
    alert('⚠️ Requerimiento Obligatorio: Debe ingresar la Fecha y Hora de Inicio del Servicio en la pestaña "Datos Servicio & Visita".')
    activeTab.value = 'terreno'
    return false
  }
  if (!siteVisit.value.fecha_hora_termino) {
    alert('⚠️ Requerimiento Obligatorio: Debe ingresar la Fecha y Hora de Término del Servicio en la pestaña "Datos Servicio & Visita".')
    activeTab.value = 'terreno'
    return false
  }

  // 7. Estructurador de líneas
  if (!lines.value || lines.value.length === 0) {
    alert('⚠️ Requerimiento Obligatorio: Debe agregar al menos una Línea de Servicio en el Estructurador.')
    activeTab.value = 'servicios'
    return false
  }

  for (let i = 0; i < lines.value.length; i++) {
    const l = lines.value[i]
    if (!l.tipo || String(l.tipo).trim() === '') {
      alert(`⚠️ Fila #${i + 1} del Estructurador: Debe seleccionar la Categoría del Servicio.`)
      activeTab.value = 'servicios'
      return false
    }
    if (!l.subcategoria || String(l.subcategoria).trim() === '') {
      alert(`⚠️ Fila #${i + 1} del Estructurador: Debe seleccionar la Subcategoría del Servicio.`)
      activeTab.value = 'servicios'
      return false
    }
    if (!l.descripcion || String(l.descripcion).trim() === '') {
      alert(`⚠️ Fila #${i + 1} del Estructurador: Debe ingresar la Descripción del Servicio antes de guardar o cotizar.`)
      activeTab.value = 'servicios'
      return false
    }
  }

  // 8. REQ-1103: Condición del Servicio y Responsabilidad de Pensiones obligatorias (Sin Prellenado ni "No Aplica")
  if (!comercial.value.condicion_servicio || !['programado', 'disponibilidad'].includes(comercial.value.condicion_servicio)) {
    alert('⚠️ Requerimiento Obligatorio: Debe seleccionar la Condición del Servicio ("Programado" o "A Disponibilidad") antes de generar la cotización.')
    activeTab.value = 'comercial'
    return false
  }

  const pensionesFaltantes = []
  const p = comercial.value.pensiones || {}
  if (esPensionesLegacy.value) {
    if (!['CLIENTE', 'SAN_PABLO'].includes(p.traslado_costeado)) pensionesFaltantes.push('Traslado')
    if (!['CLIENTE', 'SAN_PABLO'].includes(p.desayuno_costeado)) pensionesFaltantes.push('Desayuno')
    if (!['CLIENTE', 'SAN_PABLO'].includes(p.almuerzo_costeado)) pensionesFaltantes.push('Almuerzo')
    if (!['CLIENTE', 'SAN_PABLO'].includes(p.cena_costeado)) pensionesFaltantes.push('Cena')
    if (!['CLIENTE', 'SAN_PABLO'].includes(p.alojamiento_costeado)) pensionesFaltantes.push('Alojamiento')
  } else {
    const alimVal = p.alimentacion_costeado || p.almuerzo_costeado || p.desayuno_costeado || p.cena_costeado || ''
    if (!['CLIENTE', 'SAN_PABLO'].includes(p.traslado_costeado)) pensionesFaltantes.push('Traslado')
    if (!['CLIENTE', 'SAN_PABLO'].includes(alimVal)) pensionesFaltantes.push('Alimentación')
    if (!['CLIENTE', 'SAN_PABLO'].includes(p.alojamiento_costeado)) pensionesFaltantes.push('Alojamiento')
    sincronizarAlimentacionPensiones()
  }

  if (pensionesFaltantes.length > 0) {
    alert(`⚠️ Requerimiento Obligatorio en Alimentación y Pensiones:\n\nDebe definir obligatoriamente si el costo es asumido por Cliente o por San Pablo en:\n\n• ${pensionesFaltantes.join('\n• ')}`)
    activeTab.value = 'comercial'
    return false
  }

  return true
}

const validarDatosParaGenerarRequerimiento = () => {
  // 1. Debe cumplir con la totalidad de los datos requeridos para cotizar
  if (!validarDatosPreventaParaCotizar()) {
    return false
  }

  // 2. Debe tener al menos una versión de cotización generada
  const cotizaciones = cotizaciones_historicas.value || []
  if (cotizaciones.length === 0) {
    alert('⚠️ No es posible transferir el requerimiento a Operaciones:\n\nDebe generar previamente la cotización formal haciendo clic en "Generar Cotización".')
    return false
  }

  // 3. Debe tener al menos una cotización enviada por correo al cliente
  const tieneEnvioAlCliente = cotizaciones.some(c => 
    c.evento_envio || 
    (Array.isArray(c.eventos_envio) && c.eventos_envio.length > 0) || 
    c.fecha_envio || 
    c.destinatario ||
    c.enviada
  )

  if (!tieneEnvioAlCliente) {
    alert('⚠️ No es posible transferir el requerimiento a Operaciones:\n\nDebe enviar por correo la cotización generada al cliente mandante antes de realizar el traspaso a Operaciones.\n\nHaz clic en el botón ✉️ "Enviar" en la sección de Control de Versiones.')
    return false
  }

  return true
}

const abrirModalGenerarRequerimiento = () => {
  if (!validarDatosParaGenerarRequerimiento()) {
    return
  }

  // Pre-seleccionar por defecto únicamente: Coordinador de Operaciones y Comercial creador
  const currentUser = JSON.parse(localStorage.getItem('user') || '{}')
  const idComercial = Number(opportunity.value.id_usuario_creacion || opportunity.value.id_user_creacion || currentUser.id_user)
  const coords = usuariosNotificablesGestion.value
    .filter(u => u.email === 'logistica@arriendosanpablo.cl' || (u.json_data?.cargo || '').toLowerCase() === 'coordinador')
    .map(u => u.id_user)

  const defaults = new Set([...coords])
  if (idComercial) defaults.add(idComercial)
  selectedUsuariosRequerimiento.value = Array.from(defaults)
  showModalGenerarRequerimiento.value = true
}

const confirmarGenerarRequerimiento = async () => {
  if (opportunity.value.requiere_acreditacion) {
    const docs = opportunity.value.acreditacion_docs;
    const hasDocs = docs && (docs.empresa?.length > 0 || docs.equipos?.length > 0 || docs.personas?.length > 0);
    if (!hasDocs) {
      alert("Debe seleccionar al menos un documento de acreditación requerido.")
      return
    }
  }
  showModalGenerarRequerimiento.value = false
  
  // Snapshot inalterable de Preventa Comercial
  snapshotComercial.value = {
    peso_carga: siteVisit.value.peso_carga || '',
    volumen_carga: siteVisit.value.volumen_carga || '',
    radios_trabajo: siteVisit.value.radios_trabajo || '',
    alturas_trabajo: siteVisit.value.alturas_trabajo || '',
    tipo_carga: siteVisit.value.tipo_carga || '',
    detalle_servicio: siteVisit.value.detalle_servicio || '',
    obra_nombre: siteVisit.value.obra_nombre || '',
    obra_direccion: siteVisit.value.obra_direccion || '',
    obra_ciudad: siteVisit.value.obra_ciudad || '',
    lines: JSON.parse(JSON.stringify(lines.value)),
    equipo_descripcion: lines.value[0]?.descripcion || '',
    equipo_cantidad: lines.value[0]?.cantidad || 1,
    equipo_valor: lines.value[0]?.valorUnitario || 0,
    condicion_servicio: comercial.value.condicion_servicio || '',
    pensiones: { ...comercial.value.pensiones }
  }

  opportunity.value.id_proyecto_estado = ESTADO_DB_OPERACIONES
  operacionesAssignment.value.regimen_operacional = ''
  operacionesAssignment.value.regimen_operacional_confirmado = false
  await guardarEnPreventa()
  
  const htmlBody = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background-color: #0f172a; color: #ffffff; padding: 25px; border-radius: 16px; border: 1px solid #1e293b;">
      <div style="border-bottom: 2px solid #f59e0b; padding-bottom: 15px; margin-bottom: 20px;">
        <h2 style="color: #f59e0b; margin: 0; font-size: 22px;">GRÚAS SAN PABLO</h2>
        <p style="color: #94a3b8; margin: 5px 0 0 0; font-size: 13px;">Notificación Interna de Nuevo Requerimiento de Operaciones</p>
      </div>
      <div style="font-size: 14px; line-height: 1.6; color: #e2e8f0; margin-bottom: 25px; background-color: #020617; border-left: 4px solid #f59e0b; padding: 18px; border-radius: 10px;">
        Estimado Equipo de Operaciones,<br><br>
        La propuesta comercial <strong>${antecedentes.value.identificador_formal || 'COT'}</strong> para el cliente <strong>${clienteSeleccionado.value?.razon_social || opportunity.value.rut_cliente || 'Cliente'}</strong> ha sido marcada como <strong>PROPUESTA GANADA</strong>.<br><br>
        En este momento, el proceso ha pasado a ser un <strong>Requerimiento Oficial</strong> para el área de Operaciones.
      </div>
      <div style="background-color: #1e293b; border-radius: 10px; padding: 15px; margin-bottom: 25px; font-size: 13px;">
        <div style="color: #f59e0b; font-weight: bold; margin-bottom: 8px;">📋 Resumen de la Oportunidad</div>
        <div>Código: <strong>${antecedentes.value.identificador_formal || 'COT'}</strong></div>
        <div>Cliente Mandante: <strong>${clienteSeleccionado.value?.razon_social || opportunity.value.rut_cliente}</strong></div>
        <div>Obra / Faena: <strong>${siteVisit.value.obra_nombre || siteVisit.value.obra_direccion || 'Obra Terreno'}</strong></div>
        <div>Monto Total Neto: <strong>${formatCurrency(totalNeto.value)}</strong></div>
      </div>
      <div style="border-top: 1px solid #1e293b; padding-top: 15px; text-align: center; font-size: 11px; color: #64748b;">
        Grúas San Pablo S.A. | Notificación Interna de Operaciones
      </div>
    </div>
  `

  const targetUsers = usuarios.value.filter(u => selectedUsuariosRequerimiento.value.includes(u.id_user) && u.email)
  const emailProms = targetUsers.map(u => apiAxios.post('/message', {
    para: u.email,
    asunto: `🏆 Nuevo Requerimiento a Operaciones: ${antecedentes.value.identificador_formal || 'COT'} - ${clienteSeleccionado.value?.razon_social || 'Cliente'}`,
    cuerpo: htmlBody,
    html: htmlBody
  }).catch(e => console.warn(`Error enviando correo a ${u.email}:`, e)))

  await Promise.allSettled(emailProms)
  alert('🏆 Requerimiento a Operaciones generado exitosamente y notificado al equipo.')
  topTab.value = 'operaciones'
  operacionesSubTab.value = 'validacion'
}

const seleccionarPoliticaOperacional = (regimen) => {
  if (isRequerimientoAprobado.value) return
  operacionesAssignment.value.regimen_operacional = regimen
  operacionesAssignment.value.regimen_operacional_confirmado = true
}

const formatearFechaHoraReverso = (isoStr) => {
  if (!isoStr) return ''
  const d = new Date(isoStr)
  if (isNaN(d.getTime())) return String(isoStr)
  return d.toLocaleString('es-CL', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  })
}

const abrirModalAprobarRequerimiento = () => {
  if (!['URBANO', 'RURAL'].includes(operacionesAssignment.value.regimen_operacional)) {
    alert('⚠️ Respuesta Obligatoria de Operaciones: Debe seleccionar explícitamente la Política Operacional (🏙️ Política Urbana o 🌲 Política Rural) antes de autorizar el requerimiento.')
    return
  }
  // Pre-seleccionar por defecto: Comercial creador de la OT y Coordinador de Operaciones
  const currentUser = JSON.parse(localStorage.getItem('user') || '{}')
  const idComercial = Number(opportunity.value.id_usuario_creacion || opportunity.value.id_user_creacion || currentUser.id_user)
  const coords = usuariosNotificablesGestion.value
    .filter(u => u.email === 'logistica@arriendosanpablo.cl' || (u.json_data?.cargo || '').toLowerCase() === 'coordinador')
    .map(u => u.id_user)

  const defaults = new Set([...coords])
  if (idComercial) defaults.add(idComercial)
  selectedUsuariosAprobacion.value = Array.from(defaults)
  showModalAprobarRequerimiento.value = true
}

const confirmarAprobacionRequerimiento = async () => {
  showModalAprobarRequerimiento.value = false
  // 1. Evaluar decisión de aprobación ANTES de cualquier cambio de pestaña o guardado
  const isConObs = modoAprobacionRequerimiento.value === 'CON_OBSERVACIONES'
  
  if (!opportunity.value.json_field) opportunity.value.json_field = {}
  if (!opportunity.value.json_field.crm_v1) opportunity.value.json_field.crm_v1 = {}
  if (isConObs) {
    opportunity.value.json_field.crm_v1.penalizacion_kpi = true
  } else {
    opportunity.value.json_field.crm_v1.penalizacion_kpi = false
  }

  operacionesAssignment.value.estado_requerimiento = 'APROBADO'
  requerimientoAprobado.value = true
  
  // 2. Persistir aprobación en BD y habilitar Asignación OT
  await aprobarYGenerarOT()
  const htmlBody = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background-color: #0f172a; color: #ffffff; padding: 25px; border-radius: 16px; border: 1px solid #1e293b;">
      <div style="border-bottom: 2px solid #10b981; padding-bottom: 15px; margin-bottom: 20px;">
        <h2 style="color: #10b981; margin: 0; font-size: 22px;">GRÚAS SAN PABLO</h2>
        <p style="color: #94a3b8; margin: 5px 0 0 0; font-size: 13px;">Notificación de Requerimiento Aprobado por Operaciones</p>
      </div>
      <div style="font-size: 14px; line-height: 1.6; color: #e2e8f0; margin-bottom: 25px; background-color: #020617; border-left: 4px solid ${isConObs ? '#f59e0b' : '#10b981'}; padding: 18px; border-radius: 10px;">
        Estimado Ejecutivo Comercial,<br><br>
        El requerimiento operacional de la cotización <strong>${antecedentes.value.identificador_formal || 'COT'}</strong> ha sido <strong>${isConObs ? 'APROBADO CON OBSERVACIONES' : 'APROBADO SIN OBSERVACIONES'}</strong> por el área de Operaciones.<br><br>
        ${isConObs && operacionesAssignment.value.observaciones_operaciones ? `<strong>Observaciones de Operaciones:</strong><br><em>"${operacionesAssignment.value.observaciones_operaciones}"</em>` : ''}
      </div>
      <div style="background-color: #1e293b; border-radius: 10px; padding: 15px; margin-bottom: 25px; font-size: 13px;">
        <div style="color: #10b981; font-weight: bold; margin-bottom: 8px;">📋 Estado del Requerimiento</div>
        <div>Código: <strong>${antecedentes.value.identificador_formal || 'COT'}</strong></div>
        <div>Cliente: <strong>${clienteSeleccionado.value?.razon_social || opportunity.value.rut_cliente}</strong></div>
        <div>Estado: <strong style="color: ${isConObs ? '#fbbf24' : '#34d399'};">${isConObs ? 'APROBADO CON OBSERVACIONES' : 'APROBADO OK'}</strong></div>
      </div>
      <div style="border-top: 1px solid #1e293b; padding-top: 15px; text-align: center; font-size: 11px; color: #64748b;">
        Grúas San Pablo S.A. | Notificación de Operaciones a Comercial
      </div>
    </div>
  `

  const targetUsers = usuarios.value.filter(u => selectedUsuariosAprobacion.value.includes(u.id_user) && u.email)
  const emailProms = targetUsers.map(u => apiAxios.post('/message', {
    para: u.email,
    asunto: `✅ Requerimiento Aprobado (${isConObs ? 'Con Observaciones' : 'OK'}): ${antecedentes.value.identificador_formal || 'COT'}`,
    cuerpo: htmlBody,
    html: htmlBody
  }).catch(e => console.warn(`Error enviando correo a ${u.email}:`, e)))

  await Promise.allSettled(emailProms)
  operacionesSubTab.value = 'asignacion'
  alert(`✅ Requerimiento Aprobado (${isConObs ? 'Con Observaciones' : 'Sin Observaciones'}).\n\nNotificación enviada al comercial. La Pestaña C: Asignación de Recursos ha sido activada y el formulario quedó bloqueado en Modo Lectura.`)
}

const usuariosNotificablesGestion = computed(() => {
  if (!Array.isArray(usuarios.value)) return []
  return usuarios.value.filter(u => {
    if (!u || u.flag_activo === false || u.activo === false) return false
    const email = String(u.email || '').trim().toLowerCase()
    if (!email || !email.includes('@') || email.startsWith('rigger.ext.')) return false
    if (!u.nombre_user && !u.name_frst) return false

    const jd = typeof u.json_data === 'string' ? (() => { try { return JSON.parse(u.json_data) } catch { return {} } })() : (u.json_data || {})
    if (u.is_externo === true || jd.is_externo === true || String(jd.is_externo) === 'true') return false

    // Excluir terminantemente personal de faena y taller (operadores, choferes, riggers, técnicos)
    const cargo = String(jd.cargo || u.cargo || '').toLowerCase()
    if (
      cargo.includes('operador') ||
      cargo.includes('rigger') ||
      cargo.includes('chofer') ||
      cargo.includes('técnico') ||
      cargo.includes('tecnico') ||
      cargo.includes('mecanico') ||
      cargo.includes('mecánico') ||
      cargo.includes('mantención') ||
      cargo.includes('mantencion')
    ) {
      return false
    }

    const nombre = (u.nombre_user || `${u.name_frst || ''} ${u.apellido_pat || ''}`).toLowerCase()
    if (nombre.includes('isis') && nombre.includes('oses')) return false

    return true
  })
})

const usuariosEnroladosFes = computed(() => {
  if (!Array.isArray(usuarios.value)) return []
  return usuarios.value.filter(u => esUsuarioActivo(u) && (u.pass_hash_fes || u.flag_proc_enrol === true || u.pin_fes || u.pin || u.flag_enrolado === true))
})

// REQ-1113: Selección de Ejecutivo Comercial al crear cotización (Usuario A -> Usuario B) y Reasignación por Administrador
const rolesUsuarioActual = ref([])
const reasignandoEjecutivo = ref(false)

const cargarRolesUsuarioActual = async () => {
  try {
    const { data } = await apiAxios.get('/auth/roles')
    if (Array.isArray(data?.roles)) {
      rolesUsuarioActual.value = data.roles
    } else if (Array.isArray(data)) {
      rolesUsuarioActual.value = data
    }
  } catch (_) {}
}

const obtenerNombreCompletoUsuario = (u) => {
  if (!u) return ''
  const completo = [u.name_frst, u.apellido_pat].filter(Boolean).join(' ').trim()
  return completo || u.nombre_user || u.name_user || u.nombre || u.email || u.username || `Usuario #${u.id_user || u.id}`
}

const ejecutivosComercialesDisponibles = computed(() => {
  const base = Array.isArray(usuariosNotificablesGestion.value) ? [...usuariosNotificablesGestion.value] : []
  const idActual = Number(opportunity.value.id_usuario_creacion || opportunity.value.id_user_creacion)
  if (idActual && !base.some(u => Number(u.id_user || u.id) === idActual)) {
    const uActual = (usuarios.value || []).find(u => Number(u.id_user || u.id) === idActual)
    if (uActual) base.push(uActual)
  }
  return base
    .map(u => ({
      ...u,
      id_unico: Number(u.id_user || u.id),
      nombre_mostrar: obtenerNombreCompletoUsuario(u)
    }))
    .filter(u => u.id_unico > 0)
    .sort((a, b) => a.nombre_mostrar.localeCompare(b.nombre_mostrar, 'es'))
})

const esUsuarioAdministrador = computed(() => {
  const u = JSON.parse(localStorage.getItem('user') || '{}')
  const textosRol = [
    u.rol,
    u.role,
    u.cargo,
    u.perfil,
    u.json_data?.cargo,
    u.json_data?.rol,
    ...(Array.isArray(u.roles) ? u.roles.map(r => (typeof r === 'string' ? r : `${r?.codi_rol || ''} ${r?.nombre_rol || ''}`)) : []),
    ...(Array.isArray(rolesUsuarioActual.value) ? rolesUsuarioActual.value.map(r => (typeof r === 'string' ? r : `${r?.codi_rol || ''} ${r?.nombre_rol || ''}`)) : [])
  ]
    .filter(Boolean)
    .join(' ')
    .toUpperCase()

  return Boolean(
    u.is_admin === true ||
    u.es_admin === true ||
    textosRol.includes('ADMIN') ||
    textosRol.includes('GEREN') ||
    textosRol.includes('DIRECTOR') ||
    textosRol.includes('SISTEMA') ||
    textosRol.includes('SOPORTE') ||
    textosRol.includes('JEFE COMERCIAL') ||
    textosRol.includes('COMERCIAL_APROB')
  )
})

const puedeUsarEstructuradorArbol = computed(() => {
  const isDevEnv = Boolean(
    import.meta.env.DEV || 
    (typeof window !== 'undefined' && (
      window.location.pathname.includes('/lg-gsp-dev') || 
      localStorage.getItem('gsp_enable_tree_cotizador') === 'true'
    ))
  )
  const u = JSON.parse(localStorage.getItem('user') || '{}')
  const email = String(u.email || u.correo || '').toLowerCase().trim()
  const isGerenciaOAdmin = ['jponce@arriendosanpablo.cl', 'sgajardoc@gmail.com'].includes(email) || esUsuarioAdministrador.value
  return Boolean(isDevEnv || isGerenciaOAdmin)
})

const setModoEstructurador = (modo) => {
  modoEstructurador.value = modo
  try {
    localStorage.setItem('gsp_cotizador_modo', modo)
  } catch (_) {}
  if (modo === 'arbol' && (!serviciosArbol.value || serviciosArbol.value.length === 0) && lines.value.length > 0) {
    if (estructuradorArbolRef.value?.hidratarArbolDesdeLineasPlanas) {
      serviciosArbol.value = estructuradorArbolRef.value.hidratarArbolDesdeLineasPlanas(lines.value)
    }
  }
}

const puedeSeleccionarEjecutivoResponsable = computed(() => {
  const esNuevaCotizacion = !props.proyectoId && !currentProyectoId.value
  const esPreventaEditable = Number(opportunity.value.id_proyecto_estado || 1) <= 2 && !isBloqueadoComercial.value
  return esNuevaCotizacion || esPreventaEditable || esUsuarioAdministrador.value
})

const onCambiarEjecutivoResponsable = async () => {
  const idSel = Number(opportunity.value.id_usuario_creacion)
  if (!idSel) return
  const uSel = (usuarios.value || []).find(u => Number(u.id_user || u.id) === idSel)
  if (!uSel) return

  const jd = typeof uSel.json_data === 'string'
    ? (() => { try { return JSON.parse(uSel.json_data) } catch { return {} } })()
    : (uSel.json_data || {})

  const nuevoNombre = obtenerNombreCompletoUsuario(uSel)
  const nuevoEmail = uSel.email || uSel.correo || ''
  const nuevoTel = uSel.telefono || uSel.celular || uSel.movil || jd.telefono || jd.celular || ''

  opportunity.value.id_usuario_creacion = idSel
  opportunity.value.vendedor_nombre = nuevoNombre
  opportunity.value.vendedor_email = nuevoEmail
  opportunity.value.vendedor_telefono = nuevoTel

  if (!opportunity.value.json_field) opportunity.value.json_field = {}
  if (!opportunity.value.json_field.crm_v1) opportunity.value.json_field.crm_v1 = {}
  opportunity.value.json_field.crm_v1.id_vendedor = idSel
  opportunity.value.json_field.crm_v1.vendedor_nombre = nuevoNombre
  opportunity.value.json_field.crm_v1.vendedor_email = nuevoEmail
  opportunity.value.json_field.crm_v1.vendedor_telefono = nuevoTel

  const projectId = props.proyectoId || currentProyectoId.value
  if (projectId) {
    reasignandoEjecutivo.value = true
    try {
      const token = localStorage.getItem('token') || ''
      const currentUser = JSON.parse(localStorage.getItem('user') || '{}')
      const payload = buildPayload()
      payload.id_usuario_creacion = idSel
      payload.id_user_creacion = idSel
      payload.id_user_modificacion = currentUser.id_user || null
      await apiAxios.put(`/proyectos/${projectId}`, payload, {
        headers: { Authorization: `Bearer ${token}` }
      })
      alert(`✅ Ejecutivo Comercial Responsable reasignado exitosamente a: ${nuevoNombre}`)
    } catch (err) {
      console.error('Error al reasignar ejecutivo responsable:', err)
      alert('⚠️ No se pudo guardar la reasignación del ejecutivo en el servidor.')
    } finally {
      reasignandoEjecutivo.value = false
    }
  }
}

const tieneObservacionesOMotivos = computed(() => {
  const tieneTextoObs = operacionesAssignment.value.observaciones_operaciones && operacionesAssignment.value.observaciones_operaciones.trim().length > 0
  return diffsCount.value > 0 || tieneTextoObs
})

const modoAprobacionRequerimiento = computed(() => {
  return tieneObservacionesOMotivos.value ? 'CON_OBSERVACIONES' : 'SIN_OBSERVACIONES'
})

const snapshotComercial = ref({})

const isOriginalLine = (index) => {
  if (!snapshotComercial.value) return false
  const linea = lines.value[index]
  // Si la línea corresponde a personal solicitado formalmente en preventa comercial, es original
  if (linea && linea.tipo === 'PERSONAL CERTIFICADO') {
    if (linea.subcategoria === 'RIGGER' && opportunity.value.requiere_rigger) return true
    if (linea.subcategoria === 'PREVENCIONISTA' && opportunity.value.requiere_prevencionista) return true
  }
  const countSnapshot = Array.isArray(snapshotComercial.value.lines) ? snapshotComercial.value.lines.length : 0
  const countCrmLineas = Array.isArray(opportunity.value?.json_field?.crm_v1?.lineas_servicio) ? opportunity.value.json_field.crm_v1.lineas_servicio.length : 0
  const maxOriginales = Math.max(countSnapshot, countCrmLineas)
  if (maxOriginales > 0) {
    return index < maxOriginales
  }
  return index === 0 && !!snapshotComercial.value.equipo_descripcion
}

const cleanVal = (v) => (v === null || v === undefined) ? '' : String(v).trim()

const hasDiff = (field, index = 0) => {
  // El control de cambios (diff) aplica en la Pestaña de Operaciones / Sub-Pestaña Validación & Diff
  if (operacionesSubTab.value !== 'validacion') {
    return false
  }
  if (!snapshotComercial.value || Object.keys(snapshotComercial.value).length === 0) return false
  
  if (field === 'tipo_carga') return cleanVal(siteVisit.value.tipo_carga) !== cleanVal(snapshotComercial.value.tipo_carga)
  if (field === 'peso_carga') return cleanVal(siteVisit.value.peso_carga) !== cleanVal(snapshotComercial.value.peso_carga)
  if (field === 'radios_trabajo') return cleanVal(siteVisit.value.radios_trabajo) !== cleanVal(snapshotComercial.value.radios_trabajo)
  if (field === 'alturas_trabajo') return cleanVal(siteVisit.value.alturas_trabajo) !== cleanVal(snapshotComercial.value.alturas_trabajo)
  if (field === 'volumen_carga') return cleanVal(siteVisit.value.volumen_carga) !== cleanVal(snapshotComercial.value.volumen_carga)
  if (field === 'detalle_servicio') return cleanVal(siteVisit.value.detalle_servicio) !== cleanVal(snapshotComercial.value.detalle_servicio)
  if (field === 'obra_nombre') return cleanVal(siteVisit.value.obra_nombre) !== cleanVal(snapshotComercial.value.obra_nombre)
  if (field === 'obra_direccion') return cleanVal(siteVisit.value.obra_direccion) !== cleanVal(snapshotComercial.value.obra_direccion)
  if (field === 'obra_ciudad') return cleanVal(siteVisit.value.obra_ciudad) !== cleanVal(snapshotComercial.value.obra_ciudad)
  if (field === 'condicion_servicio') {
    const orig = cleanVal(snapshotComercial.value.condicion_servicio)
    if (!orig) return false
    return cleanVal(comercial.value.condicion_servicio) !== orig
  }
  if (field === 'traslado_costeado') {
    const orig = cleanVal(snapshotComercial.value.pensiones?.traslado_costeado)
    if (!orig) return false
    return cleanVal(comercial.value.pensiones?.traslado_costeado) !== orig
  }
  if (field === 'alimentacion_costeado') {
    const orig = cleanVal(snapshotComercial.value.pensiones?.alimentacion_costeado || snapshotComercial.value.pensiones?.almuerzo_costeado)
    if (!orig) return false
    return cleanVal(comercial.value.pensiones?.alimentacion_costeado) !== orig
  }
  if (field === 'alojamiento_costeado') {
    const orig = cleanVal(snapshotComercial.value.pensiones?.alojamiento_costeado)
    if (!orig) return false
    return cleanVal(comercial.value.pensiones?.alojamiento_costeado) !== orig
  }
  
  // Diff en Líneas del Estructurador (Tabla B) - Si es línea nueva, no es un diff de celda
  if (field.startsWith('equipo_') && !isOriginalLine(index)) {
    return false
  }
  if (field === 'equipo_descripcion') {
    const orig = snapshotComercial.value.lines?.[index]?.descripcion ?? snapshotComercial.value.equipo_descripcion ?? ''
    return cleanVal(lines.value[index]?.descripcion) !== cleanVal(orig)
  }
  if (field === 'equipo_cantidad') {
    const orig = snapshotComercial.value.lines?.[index]?.cantidad ?? snapshotComercial.value.equipo_cantidad ?? 1
    return Number(lines.value[index]?.cantidad || 1) !== Number(orig)
  }
  if (field === 'equipo_valor') {
    const orig = snapshotComercial.value.lines?.[index]?.valorUnitario !== undefined ? snapshotComercial.value.lines[index].valorUnitario : (snapshotComercial.value.equipo_valor ?? 0)
    return Number(lines.value[index]?.valorUnitario || 0) !== Number(orig)
  }
  if (field === 'equipo_tipo') {
    const orig = snapshotComercial.value.lines?.[index]?.tipo ?? ''
    const normOrig = cleanVal(orig).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase()
    const normCurr = cleanVal(lines.value[index]?.tipo).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase()
    return normCurr !== normOrig
  }
  if (field === 'equipo_subcategoria') {
    const orig = snapshotComercial.value.lines?.[index]?.subcategoria ?? ''
    const normOrig = cleanVal(orig).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase()
    const normCurr = cleanVal(lines.value[index]?.subcategoria).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase()
    return normCurr !== normOrig
  }
  if (field === 'equipo_unidad') {
    const orig = snapshotComercial.value.lines?.[index]?.unidad ?? ''
    const uCurr = cleanVal(lines.value[index]?.unidad).toUpperCase().replace(/[\/_\s-]/g, '')
    const uOrig = cleanVal(orig).toUpperCase().replace(/[\/_\s-]/g, '')
    return uCurr !== uOrig
  }
  
  return false
}

const getOriginalValue = (field, index = 0) => {
  if (!snapshotComercial.value) return ''
  if (field === 'tipo_carga') return snapshotComercial.value.tipo_carga || ''
  if (field === 'peso_carga') return snapshotComercial.value.peso_carga || ''
  if (field === 'radios_trabajo') return snapshotComercial.value.radios_trabajo || ''
  if (field === 'alturas_trabajo') return snapshotComercial.value.alturas_trabajo || ''
  if (field === 'volumen_carga') return snapshotComercial.value.volumen_carga || ''
  if (field === 'detalle_servicio') return snapshotComercial.value.detalle_servicio || ''
  if (field === 'obra_nombre') return snapshotComercial.value.obra_nombre || ''
  if (field === 'obra_direccion') return snapshotComercial.value.obra_direccion || ''
  if (field === 'obra_ciudad') return snapshotComercial.value.obra_ciudad || ''
  if (field === 'condicion_servicio') {
    const orig = snapshotComercial.value.condicion_servicio || ''
    return orig === 'programado' ? 'Programado' : (orig === 'disponibilidad' ? 'A Disponibilidad' : orig)
  }
  if (field === 'traslado_costeado') {
    const orig = snapshotComercial.value.pensiones?.traslado_costeado || ''
    return orig === 'CLIENTE' ? 'Cliente' : (orig === 'SAN_PABLO' ? 'San Pablo' : orig)
  }
  if (field === 'alimentacion_costeado') {
    const orig = snapshotComercial.value.pensiones?.alimentacion_costeado || snapshotComercial.value.pensiones?.almuerzo_costeado || ''
    return orig === 'CLIENTE' ? 'Cliente' : (orig === 'SAN_PABLO' ? 'San Pablo' : orig)
  }
  if (field === 'alojamiento_costeado') {
    const orig = snapshotComercial.value.pensiones?.alojamiento_costeado || ''
    return orig === 'CLIENTE' ? 'Cliente' : (orig === 'SAN_PABLO' ? 'San Pablo' : orig)
  }
  if (field === 'equipo_descripcion') return snapshotComercial.value.lines?.[index]?.descripcion || snapshotComercial.value.equipo_descripcion || ''
  if (field === 'equipo_cantidad') return snapshotComercial.value.lines?.[index]?.cantidad || snapshotComercial.value.equipo_cantidad || 1
  if (field === 'equipo_valor') return snapshotComercial.value.lines?.[index]?.valorUnitario || snapshotComercial.value.equipo_valor || 0
  if (field === 'equipo_tipo') return snapshotComercial.value.lines?.[index]?.tipo || ''
  if (field === 'equipo_subcategoria') return snapshotComercial.value.lines?.[index]?.subcategoria || ''
  if (field === 'equipo_unidad') return snapshotComercial.value.lines?.[index]?.unidad || ''
  return ''
}

const diffsCount = computed(() => {
  let count = 0
  if (hasDiff('tipo_carga')) count++
  if (hasDiff('peso_carga')) count++
  if (hasDiff('radios_trabajo')) count++
  if (hasDiff('alturas_trabajo')) count++
  if (hasDiff('volumen_carga')) count++
  if (hasDiff('detalle_servicio')) count++
  if (hasDiff('obra_nombre')) count++
  if (hasDiff('obra_direccion')) count++
  if (hasDiff('obra_ciudad')) count++
  if (hasDiff('condicion_servicio')) count++
  if (hasDiff('traslado_costeado')) count++
  if (hasDiff('alimentacion_costeado')) count++
  if (hasDiff('alojamiento_costeado')) count++
  
  lines.value.forEach((l, idx) => {
    if (!isOriginalLine(idx)) {
      count++
    } else {
      if (hasDiff('equipo_descripcion', idx)) count++
      if (hasDiff('equipo_cantidad', idx)) count++
      if (hasDiff('equipo_valor', idx)) count++
      if (hasDiff('equipo_tipo', idx)) count++
      if (hasDiff('equipo_subcategoria', idx)) count++
      if (hasDiff('equipo_unidad', idx)) count++
    }
  })
  
  return count
})

const visitaProgramadaInfo = ref(null)
const clientes = ref([])
const searchQuery = ref('')
const showDropdown = ref(false)
const selectedClient = ref(null)

const formVisita = ref({
  id_user_responsable: '',
  fecha_visita: ''
})
const coordinadoresVisita = computed(() => usuarios.value.filter(u => u.json_data?.cargo === 'Coordinador'))
const cargandoVisita = ref(false)
const estadoAsignacion = ref(null)
const emailCoordinadorSeleccionado = ref('')

const fetchCategories = async () => {
  try {
    const { data } = await apiAxios.get('/tequ-equipos/categorias')
    let list = data?.data || data || []
    if (!Array.isArray(list)) list = []

    // Filtrar explícitamente cualquier categoría obsoleta (IDs 1-5 o nombres legacy)
    const blacklistedNames = ['EQUIPO (GRÚA)', 'EQUIPO (GRUA)', 'EQUIPO (APOYO)', 'PERSONAL', 'ESCOLTA']
    list = list.filter(c => {
      const name = (c.nombre_categoria || '').toUpperCase().trim()
      const isBlacklisted = blacklistedNames.includes(name) || [1, 2, 3, 4, 5].includes(Number(c.id_categoria))
      return !isBlacklisted
    })

    // Inyectar categorías operacionales que no vengan de la BD o completar subcategorías
    const upsertCat = (id, nombre, subs) => {
      const existing = list.find(c => (c.nombre_categoria || '').toUpperCase() === nombre)
      if (!existing) {
        list.push({ id_categoria: id, nombre_categoria: nombre, subcategories: subs })
      } else if (!existing.subcategories || existing.subcategories.length === 0) {
        existing.subcategories = subs
      }
    }
    upsertCat(99, 'TRASLADOS', [
      { id_subcategoria: 901, nombre_subcategoria: 'CAMA BAJA' },
      { id_subcategoria: 902, nombre_subcategoria: 'RAMPLA' },
      { id_subcategoria: 903, nombre_subcategoria: 'TRACTO CAMIÓN' },
      { id_subcategoria: 904, nombre_subcategoria: 'ESCOLTA / GUÍA' },
      { id_subcategoria: 905, nombre_subcategoria: 'CAMIÓN PLATAFORMA' },
      { id_subcategoria: 906, nombre_subcategoria: 'CAMIONETA' }
    ])
    upsertCat(151, 'PERSONAL CERTIFICADO', [
      { id_subcategoria: 2001, nombre_subcategoria: 'RIGGER' },
      { id_subcategoria: 2002, nombre_subcategoria: 'OPERADOR' },
      { id_subcategoria: 2003, nombre_subcategoria: 'PREVENCIONISTA' },
      { id_subcategoria: 2004, nombre_subcategoria: 'OTROS' }
    ])
    upsertCat(150, 'OTROS', [
      { id_subcategoria: 3001, nombre_subcategoria: 'OTROS' }
    ])

    // Siempre sobrescribir — nunca usar datos hardcodeados
    dbCategories.value = list
    console.log('[fetchCategories] Categorías cargadas desde BD:', list.map(c => c.nombre_categoria))
  } catch (error) {
    console.error('[fetchCategories] Error al cargar categorías desde la BD:', error)
  }
}

const showVisorModal = ref(false)
const visorSurveyId = ref(null)

function abrirVisorWeb(idSurvey) {
  console.log('abrirVisorWeb - idSurvey recibido:', idSurvey);
  if (!idSurvey) {
    console.warn('abrirVisorWeb - idSurvey es null o undefined');
    return;
  }
  visorSurveyId.value = idSurvey;
  showVisorModal.value = true;

  try {
    const route = router.resolve({
      path: '/versurveyprint',
      query: { idInspeccion: idSurvey, modal: 'true' }
    });
    const fullUrl = window.location.origin + route.href;
    window.open(fullUrl, '_blank');
  } catch (e) {
    console.error('Error al resolver ruta versurveyprint:', e);
    window.open(`${window.location.origin}/versurveyprint?idInspeccion=${idSurvey}&modal=true`, '_blank');
  }
}

const abriendoPDF = ref(false)
const abrirPDFInspeccion = async (idSurvey, eqId) => {
  if (!idSurvey) return
  abriendoPDF.value = true
  try {
    const ins = eqId ? getInspeccionEquipo(eqId) : null
    let idDoc = ins?.id_doc_pdf || ins?.id_doc

    if (!idDoc) {
      // 1. Consultar procesosSurveyV3 para obtener id_flow e id_doc
      let flowId = null
      try {
        const { data: v3Res } = await apiAxios.get('/servicio/leanglobal/procesosSurveyV3', {
          params: { id_survey: idSurvey }
        })
        const v3List = Array.isArray(v3Res?.datos) ? v3Res.datos : (Array.isArray(v3Res) ? v3Res : [])
        const v3Item = v3List.find(d => Number(d.id_survey) === Number(idSurvey))
        if (v3Item) {
          flowId = v3Item.id_flow
          if (v3Item.id_doc && typeof v3Item.id_doc === 'number') {
            idDoc = v3Item.id_doc
          }
        }
      } catch (eV3) {
        console.warn('Error consultando procesosSurveyV3:', eV3)
      }

      // 1.2 Fallback a procesosSurvey si no obtuvimos flowId
      if (!flowId) {
        try {
          const { data: srvData } = await apiAxios.get('/servicio/leanglobal/procesosSurvey', {
            params: { id_survey: idSurvey }
          })
          const srvList = Array.isArray(srvData) ? srvData : (srvData?.data || [srvData])
          flowId = srvList[0]?.id_flow
        } catch (eSrv) {
          console.warn('Error consultando procesosSurvey:', eSrv)
        }
      }

      // 1.3 Fallback a procesosSurveyDetail
      if (!flowId) {
        try {
          const { data: dtData } = await apiAxios.get('/servicio/leanglobal/procesosSurveyDetail', {
            params: { id_survey: idSurvey }
          })
          const dtList = Array.isArray(dtData) ? dtData : (dtData?.data || [dtData])
          flowId = dtList[0]?.id_flow
        } catch (eDt) {
          console.warn('Error consultando procesosSurveyDetail:', eDt)
        }
      }

      // 2. Si tenemos flowId, consultar flujosAprobacionSteps para obtener el PDF final firmado (id_doc_out / id_doc_in)
      if (flowId) {
        try {
          const { data: flowSteps } = await apiAxios.get('/servicio/leanglobal/flujosAprobacionSteps', {
            params: { id_flow: flowId }
          })
          if (Array.isArray(flowSteps) && flowSteps.length > 0) {
            const stepWithOut = [...flowSteps].reverse().find(s => s.id_doc_out)
            const stepWithIn = [...flowSteps].reverse().find(s => s.id_doc_in)
            idDoc = stepWithOut?.id_doc_out || stepWithIn?.id_doc_in || idDoc
          }
        } catch (eSteps) {
          console.warn('Error consultando flujosAprobacionSteps:', eSteps)
        }
      }
    }

    if (idDoc) {
      if (ins) ins.id_doc_pdf = idDoc
      const isProd = typeof window !== 'undefined' && window.location.pathname.startsWith('/lg-gsp-prod')
      const base = (apiAxios.defaults.baseURL || (isProd ? 'https://servidor.leanglobal.cl/lg-gsp-prod/api' : 'https://servidor.leanglobal.cl/lg-gsp-dev/api')).replace(/\/$/, '')
      const pdfUrl = `${base}/v1/storage/view/${idDoc}`
      window.open(pdfUrl, '_blank')
    } else {
      // Fallback a visor web SOLO si aún no se ha generado el PDF en storage
      abrirVisorWeb(idSurvey)
    }
  } catch (err) {
    console.warn('Error al abrir PDF de inspección:', err)
    abrirVisorWeb(idSurvey)
  } finally {
    abriendoPDF.value = false
  }
}

const esUsuarioActivo = (u) => {
  if (!u) return false
  if (u.activo === false || u.activo === 0 || u.activo === 'f' || u.activo === 'false') return false
  if (u.flag_activo === false || u.is_active === false) return false
  const estLab = String(u.estado_laboral || u.json_data?.estado_laboral || '').toUpperCase().trim()
  if (estLab === 'INACTIVO' || estLab === 'DESVINCULADO') return false
  return true
}

const fetchUsuarios = async () => {
  try {
    const { data } = await apiAxios.get('/servicio/leanglobal/obtenerUsuarios')
    const userArray = Array.isArray(data?.data) ? data.data : (Array.isArray(data) ? data : (data?.usuarios || []))
    usuarios.value = userArray.filter(esUsuarioActivo)
  } catch (error) {
    console.error('Error fetching users:', error)
  }
}

const antecedentes = ref({
  identificador: '',
  identificador_formal: '',
  tipo_proceso: 'Licitación Privada',
  archivos: []
})

const cotizaciones_historicas = ref([])
const generandoPDF = ref(false)

const showModalEnviar = ref(false)
const selectedVersionForEmail = ref(null)

const ot_versiones = ref([])
const generandoPDFOT = ref(false)
const showModalEnviarOT = ref(false)
const selectedOTVersionForEmail = ref(null)
const enviandoOT = ref(false)
const formDespachoOT = ref({
  destinatarios: [],
  nuevoEmail: '',
  asunto: '',
  cuerpo_adicional: ''
})

const sortedOtVersiones = computed(() => {
  if (!Array.isArray(ot_versiones.value)) return []
  return [...ot_versiones.value].sort((a, b) => {
    const vA = Number(a.version || 0)
    const vB = Number(b.version || 0)
    return vB - vA
  })
})

const sortedCotizacionesHistoricas = computed(() => {
  if (!Array.isArray(cotizaciones_historicas.value)) return []
  return [...cotizaciones_historicas.value].sort((a, b) => {
    const fechaA = new Date(a.fecha || 0).getTime()
    const fechaB = new Date(b.fecha || 0).getTime()
    return fechaB - fechaA
  })
})

const esVersionEnviada = (v) => {
  if (!v) return false
  return (Array.isArray(v.eventos_envio) && v.eventos_envio.length > 0) || Boolean(v.evento_envio)
}

const versionCotizacionVigenteOperaciones = computed(() => {
  const enviadas = sortedCotizacionesHistoricas.value.filter(v => esVersionEnviada(v))
  return enviadas.length > 0 ? enviadas[0] : null
})

const esVersionVigenteOperaciones = (v) => {
  if (!v || !esVersionEnviada(v)) return false
  return versionCotizacionVigenteOperaciones.value && Number(versionCotizacionVigenteOperaciones.value.version) === Number(v.version)
}

const tieneBorradorCotizacionSinEnviar = computed(() => {
  if (sortedCotizacionesHistoricas.value.length === 0) return false
  return !esVersionEnviada(sortedCotizacionesHistoricas.value[0])
})

const openModalEnviar = (v) => {
  selectedVersionForEmail.value = v
  showModalEnviar.value = true
}

const onEmailSent = async (eventoData) => {
  if (selectedVersionForEmail.value) {
    if (!Array.isArray(selectedVersionForEmail.value.eventos_envio)) {
      selectedVersionForEmail.value.eventos_envio = []
    }
    if (selectedVersionForEmail.value.evento_envio && !selectedVersionForEmail.value.eventos_envio.some(e => e.fecha_envio === selectedVersionForEmail.value.evento_envio.fecha_envio)) {
      selectedVersionForEmail.value.eventos_envio.push(selectedVersionForEmail.value.evento_envio)
    }
    selectedVersionForEmail.value.eventos_envio.push(eventoData)
    selectedVersionForEmail.value.evento_envio = eventoData
    selectedVersionForEmail.value.estado_vigencia = 'ENVIADA_VIGENTE'
  }

  const projectId = props.proyectoId || currentProyectoId.value
  if (!projectId) return

  try {
    const token = localStorage.getItem('token') || ''
    const currentUser = JSON.parse(localStorage.getItem('user') || '{}')
    const payload = buildPayload()

    // REQ-1103 / CASO-20261104-02: Sincronizar primero con el estado vigente en BD para evitar que
    // una pestaña obsoleta sobrescriba el estado operacional (id_proyecto_estado >= 3), ejecucion_v1
    // o versiones posteriores de cotizaciones_historicas al solo reenviar una cotización por correo.
    try {
      const { data: freshPry } = await apiAxios.get(`/proyectos/${projectId}`, {
        headers: { Authorization: `Bearer ${token}` }
      })
      if (freshPry) {
        const estadoFresh = parseInt(freshPry.id_proyecto_estado) || 1
        if (estadoFresh > (parseInt(payload.id_proyecto_estado) || 1)) {
          payload.id_proyecto_estado = estadoFresh
          opportunity.value.id_proyecto_estado = estadoFresh
        }
        if (freshPry.json_field?.ejecucion_v1 && Object.keys(freshPry.json_field.ejecucion_v1).length > 0) {
          payload.json_field.ejecucion_v1 = {
            ...freshPry.json_field.ejecucion_v1,
            ...(isModoOperaciones.value ? payload.json_field.ejecucion_v1 : {})
          }
        }
        const dbCots = Array.isArray(freshPry.json_field?.crm_v1?.cotizaciones_historicas)
          ? freshPry.json_field.crm_v1.cotizaciones_historicas
          : []
        if (dbCots.length > 0) {
          const mapCots = new Map()
          dbCots.forEach(c => { if (c && c.version != null) mapCots.set(Number(c.version), c) })
          ;(cotizaciones_historicas.value || []).forEach(c => {
            if (!c || c.version == null) return
            const ver = Number(c.version)
            const prev = mapCots.get(ver) || {}
            mapCots.set(ver, {
              ...prev,
              ...c,
              eventos_envio: Array.isArray(c.eventos_envio) && c.eventos_envio.length >= (Array.isArray(prev.eventos_envio) ? prev.eventos_envio.length : 0)
                ? c.eventos_envio
                : (prev.eventos_envio || c.eventos_envio || [])
            })
          })
          cotizaciones_historicas.value = Array.from(mapCots.values()).sort((a, b) => Number(b.version) - Number(a.version))
        }
      }
    } catch (eSync) {
      console.warn('Advertencia al pre-sincronizar proyecto antes de guardar traza de envío:', eSync)
    }

    // Inyectar cotizaciones_historicas actualizadas con traza acumulada en crm_v1
    payload.json_field.crm_v1.cotizaciones_historicas = cotizaciones_historicas.value
    payload.json_field.crm_v1.cotizacion_recien_enviada_version = selectedVersionForEmail.value?.version || null
    payload.id_user_modificacion = currentUser.id_user || null

    const { data: pryUpdated } = await apiAxios.put(`/proyectos/${projectId}`, payload, {
      headers: { Authorization: `Bearer ${token}` }
    })
    if (pryUpdated?.json_field?.crm_v1?.lineas_servicio) {
      isHydrating.value = true
      lines.value = JSON.parse(JSON.stringify(pryUpdated.json_field.crm_v1.lineas_servicio))
      if (Array.isArray(pryUpdated.json_field.crm_v1.servicios)) {
        serviciosArbol.value = JSON.parse(JSON.stringify(pryUpdated.json_field.crm_v1.servicios))
      }
      cotizaciones_historicas.value = [...(pryUpdated.json_field.crm_v1.cotizaciones_historicas || cotizaciones_historicas.value)].sort((a, b) => b.version - a.version)
      setTimeout(() => { isHydrating.value = false }, 50)
    }
    if (isModoOperaciones.value) {
      modoEdicionComercialEnOperacion.value = false
      await cargarReportsProyecto(projectId)
      alert(`✅ Cotización v${selectedVersionForEmail.value?.version || ''} enviada formalmente al cliente y activada como VIGENTE en Operaciones.\nLos parámetros comerciales (horas mínimas y tarifas) han sido sincronizados con el Report Diario preservando los recursos asignados.`)
    }
    console.log('✔ Traza acumulada de envíos guardada en PostgreSQL para proyecto', projectId)
  } catch (error) {
    console.error('Error al guardar traza acumulada de envíos en PostgreSQL:', error)
  }
}

const alCambiarContacto = () => {
  if (opportunity.value.contacto_obj) {
    opportunity.value.contacto_nombre = opportunity.value.contacto_obj.nombre || ''
    opportunity.value.contacto_telefono = opportunity.value.contacto_obj.telefono || ''
    opportunity.value.contacto_correo = opportunity.value.contacto_obj.correo || opportunity.value.contacto_obj.email || ''
  }
}

const guardandoContactoManual = ref(false)

const autoGuardarContactoManual = async () => {
  if (opportunity.value.contacto_obj) {
    if (opportunity.value.contacto_telefono) {
      opportunity.value.contacto_obj.telefono = String(opportunity.value.contacto_telefono).trim()
    }
    if (opportunity.value.contacto_correo) {
      opportunity.value.contacto_obj.correo = String(opportunity.value.contacto_correo).trim()
      opportunity.value.contacto_obj.email = String(opportunity.value.contacto_correo).trim()
    }
    return
  }
  if (!clienteSeleccionado.value || !clienteSeleccionado.value.id_empresa) return

  const nombre = String(opportunity.value.contacto_nombre || '').trim()
  const fono = String(opportunity.value.contacto_telefono || '').trim()
  const correo = String(opportunity.value.contacto_correo || '').trim()

  if (!nombre || nombre.length < 2) return

  const cli = clienteSeleccionado.value
  const jsonField = cli.json_field && typeof cli.json_field === 'object' ? JSON.parse(JSON.stringify(cli.json_field)) : {}
  if (!Array.isArray(jsonField.puntos_contacto)) {
    jsonField.puntos_contacto = []
  }

  const yaExiste = jsonField.puntos_contacto.find(c => 
    c.nombre?.toLowerCase().trim() === nombre.toLowerCase() && 
    ((correo && (c.correo?.toLowerCase().trim() === correo.toLowerCase() || c.email?.toLowerCase().trim() === correo.toLowerCase())) || 
     (fono && c.telefono?.trim() === fono))
  )

  if (yaExiste) {
    opportunity.value.contacto_obj = yaExiste
    return
  }

  const nuevoContacto = {
    nombre,
    telefono: fono,
    correo,
    observaciones: 'Auto-guardado desde Preventa Comercial'
  }

  jsonField.puntos_contacto.push(nuevoContacto)

  try {
    guardandoContactoManual.value = true
    const token = localStorage.getItem('token') || ''
    const payload = {
      ...cli,
      json_field: jsonField
    }
    await apiAxios.put(`/empresas/${cli.id_empresa}`, payload, {
      headers: { Authorization: `Bearer ${token}` }
    })

    if (selectedClient.value) {
      selectedClient.value.json_field = jsonField
    }
    opportunity.value.contacto_obj = nuevoContacto

    await fetchClientes(searchQuery.value || '')
    console.log('✔ Contacto guardado automáticamente en la ficha del cliente:', nuevoContacto)
  } catch (err) {
    console.warn('No se pudo auto-guardar contacto en cliente:', err)
  } finally {
    guardandoContactoManual.value = false
  }
}

const isHydrating = ref(true)

const propagarFechasPlanificadas = () => {
  if (!isHydrating.value) marcarDirtyAsignacion()
  const ini = operacionesAssignment.value?.fecha_salida_plan
  const fin = operacionesAssignment.value?.fecha_fin_plan

  if (lines.value && Array.isArray(lines.value)) {
    lines.value.forEach(l => {
      if (ini) l.fecha_plan_ini = ini
      if (fin) l.fecha_plan_fin = fin
    })
  }

  if (operacionesAssignment.value?.equipos_extra && Array.isArray(operacionesAssignment.value.equipos_extra)) {
    operacionesAssignment.value.equipos_extra.forEach(eqEx => {
      if (typeof eqEx === 'object' && eqEx !== null) {
        if (ini) eqEx.fecha_plan_ini = ini
        if (fin) eqEx.fecha_plan_fin = fin
      }
    })
  }

  if (especialistasTerreno.value && Array.isArray(especialistasTerreno.value)) {
    especialistasTerreno.value.forEach(esp => {
      if (ini) esp.fecha_plan_ini = ini
      if (fin) esp.fecha_plan_fin = fin
    })
  }
}

watch(() => operacionesAssignment.value?.fecha_salida_plan, (newVal) => {
  if (newVal) {
    if (lines.value && Array.isArray(lines.value)) {
      lines.value.forEach(l => { l.fecha_plan_ini = newVal })
    }
    if (operacionesAssignment.value?.equipos_extra && Array.isArray(operacionesAssignment.value.equipos_extra)) {
      operacionesAssignment.value.equipos_extra.forEach(eqEx => {
        if (typeof eqEx === 'object' && eqEx !== null) {
          eqEx.fecha_plan_ini = newVal
        }
      })
    }
    if (especialistasTerreno.value && Array.isArray(especialistasTerreno.value)) {
      especialistasTerreno.value.forEach(esp => { esp.fecha_plan_ini = newVal })
    }
    if (!isHydrating.value) marcarDirtyAsignacion()
  }
})

watch(() => operacionesAssignment.value?.fecha_fin_plan, (newVal) => {
  if (newVal) {
    if (lines.value && Array.isArray(lines.value)) {
      lines.value.forEach(l => { l.fecha_plan_fin = newVal })
    }
    if (operacionesAssignment.value?.equipos_extra && Array.isArray(operacionesAssignment.value.equipos_extra)) {
      operacionesAssignment.value.equipos_extra.forEach(eqEx => {
        if (typeof eqEx === 'object' && eqEx !== null) {
          eqEx.fecha_plan_fin = newVal
        }
      })
    }
    if (especialistasTerreno.value && Array.isArray(especialistasTerreno.value)) {
      especialistasTerreno.value.forEach(esp => { esp.fecha_plan_fin = newVal })
    }
    if (!isHydrating.value) marcarDirtyAsignacion()
  }
})

const siteVisit = ref({
  obra_nombre: '',
  obra_direccion: '',
  obra_ciudad: '',
  lat: null,
  lng: null,
  tipo_carga: '',
  detalle_servicio: '',
  peso_carga: '',
  volumen_carga: '',
  dimensiones: {
    largo: null,
    ancho: null,
    alto: null,
    volumen_m3: null
  },
  radios_trabajo: '',
  alturas_trabajo: '',
  visita_terreno: false,
  fecha_hora_inicio: '',
  fecha_hora_termino: '',
  contacto_terreno_nombre: '',
  contacto_terreno_telefono: '',
  contacto_terreno_email: '',
  contacto_visita: '',
  telefono_contacto_visita: '',
  correo_contacto_visita: '',
  fecha_visita_plan: '',
  hora_visita_plan: ''
})

const volumenCalculado = computed(() => {
  const l = Number(siteVisit.value?.dimensiones?.largo) || 0
  const a = Number(siteVisit.value?.dimensiones?.ancho) || 0
  const h = Number(siteVisit.value?.dimensiones?.alto) || 0
  if (l > 0 && a > 0 && h > 0) {
    const vol = Math.round(l * a * h * 100) / 100
    if (siteVisit.value?.dimensiones) {
      siteVisit.value.dimensiones.volumen_m3 = vol
    }
    siteVisit.value.volumen_carga = `${vol.toFixed(2)} m³ (${l}x${a}x${h}m)`
    return vol
  }
  if (siteVisit.value?.dimensiones) {
    siteVisit.value.dimensiones.volumen_m3 = null
  }
  return 0
})

const obtenerFechasComercialesDefecto = () => {
  const comIniRaw = siteVisit.value?.fecha_hora_inicio || opportunity.value?.fecha_tentativa || ''
  let iniFecha = ''
  let iniHora = '08:00'
  if (comIniRaw) {
    if (comIniRaw.includes('T')) {
      const parts = comIniRaw.split('T')
      iniFecha = parts[0] || ''
      iniHora = parts[1]?.substring(0, 5) || '08:00'
    } else if (comIniRaw.includes(' ')) {
      const parts = comIniRaw.split(' ')
      iniFecha = parts[0] || ''
      iniHora = parts[1]?.substring(0, 5) || '08:00'
    } else {
      iniFecha = comIniRaw.substring(0, 10)
    }
  }

  const comFinRaw = siteVisit.value?.fecha_hora_termino || ''
  let finFecha = ''
  let finHora = '18:00'
  if (comFinRaw) {
    if (comFinRaw.includes('T')) {
      const parts = comFinRaw.split('T')
      finFecha = parts[0] || ''
      finHora = parts[1]?.substring(0, 5) || '18:00'
    } else if (comFinRaw.includes(' ')) {
      const parts = comFinRaw.split(' ')
      finFecha = parts[0] || ''
      finHora = parts[1]?.substring(0, 5) || '18:00'
    } else {
      finFecha = comFinRaw.substring(0, 10)
    }
  }

  if (!finFecha && iniFecha) {
    const dIniBase = new Date(String(iniFecha).split('T')[0] + 'T00:00:00')
    const arrLineas = Array.isArray(lines.value) ? lines.value : []
    const tieneMes = arrLineas.some(l => String(l.unidad || '').toUpperCase().includes('MES'))
    const maxDias = arrLineas.reduce((max, l) => Math.max(max, Number(l.cantidad_dias || l.dias || 0)), 0)

    if (!isNaN(dIniBase.getTime()) && tieneMes) {
      const finMes = new Date(dIniBase.getFullYear(), dIniBase.getMonth() + 1, 0)
      finFecha = formatearFechaIsoLocal(finMes)
    } else if (!isNaN(dIniBase.getTime()) && maxDias > 1) {
      let curr = new Date(dIniBase)
      let cont = 0
      let guard = 0
      while (cont < maxDias && guard < 366) {
        const dow = curr.getDay()
        if (dow !== 0 && dow !== 6) {
          cont++
          finFecha = formatearFechaIsoLocal(curr)
        }
        curr.setDate(curr.getDate() + 1)
        guard++
      }
      if (!finFecha) finFecha = iniFecha
    } else {
      finFecha = iniFecha
    }
  }

  return { iniFecha, iniHora, finFecha, finHora }
}

const onToggleRequiereVisita = () => {
  if (siteVisit.value.visita_terreno) {
    const cNom = opportunity.value.contacto_nombre || ''
    const cTel = opportunity.value.contacto_telefono || ''
    const cMail = opportunity.value.contacto_correo || opportunity.value.contacto_obj?.correo || opportunity.value.contacto_obj?.email || ''

    if (!siteVisit.value.contacto_terreno_nombre) siteVisit.value.contacto_terreno_nombre = cNom
    if (!siteVisit.value.contacto_terreno_telefono) siteVisit.value.contacto_terreno_telefono = cTel
    if (!siteVisit.value.contacto_terreno_email) siteVisit.value.contacto_terreno_email = cMail

    siteVisit.value.contacto_visita = siteVisit.value.contacto_terreno_nombre
    siteVisit.value.telefono_contacto_visita = siteVisit.value.contacto_terreno_telefono
    siteVisit.value.correo_contacto_visita = siteVisit.value.contacto_terreno_email
  }
}

const filteredClientes = computed(() => {
  return clientes.value
})

let searchTimeout = null
const onSearchInput = () => {
  showDropdown.value = true
  clearTimeout(searchTimeout)
  searchTimeout = setTimeout(() => {
    fetchClientes(searchQuery.value)
  }, 300)
}

const selectCliente = (c) => {
  opportunity.value.rut_cliente = c.rut_empresa
  searchQuery.value = c.razon_social || c.name_empresa
  selectedClient.value = c
  showDropdown.value = false
}

const onBlur = () => {
  setTimeout(() => {
    showDropdown.value = false
    if (!searchQuery.value) {
      opportunity.value.rut_cliente = ''
      selectedClient.value = null
    } else {
      if (selectedClient.value) {
        searchQuery.value = selectedClient.value.razon_social || selectedClient.value.name_empresa
      } else {
        searchQuery.value = ''
      }
    }
  }, 200)
}

const visitasTerreno = ref([])
const selectedSurveyId = ref('')

const visitasDelProyecto = computed(() => {
  let pid = props.proyectoId
  if (pid && typeof pid === 'object') {
    pid = pid.id_proyecto || pid.id || pid.id_cotizacion
  }
  const targetId = String(pid || currentProyectoId.value || opportunity.value?.id_proyecto || route?.query?.id_proyecto || route?.query?.id || '')
  if (!targetId) return []
  return visitasTerreno.value.filter(v => {
    if (!v) return false
    return String(v.id_proyecto || '') === targetId
  })
})

const selectedSurveyDocId = computed(() => {
  if (!selectedSurveyId.value) return null
  const found = visitasTerreno.value.find(s => String(s.id_survey) === String(selectedSurveyId.value))
  return found?.id_doc || null
})

const mostrarHistorialVisitasModal = ref(false)

const parseAparejosDesdeSurvey = (visita) => {
  const result = getInitialImplementos()
  if (!visita || !visita.body_exec) return result
  const body = typeof visita.body_exec === 'string' ? JSON.parse(visita.body_exec) : (visita.body_exec || {})

  const searchAttrs = (segList) => {
    if (!segList || !Array.isArray(segList)) return
    for (const seg of segList) {
      if (!seg.attributes || !Array.isArray(seg.attributes)) continue
      for (let i = 0; i < seg.attributes.length; i++) {
        const attr = seg.attributes[i]
        const labelStr = (attr.label || attr.values?.quest || '').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim()
        
        // 1. Extraer observaciones generales si el atributo es de observaciones
        if (labelStr.includes('OBSERVACIONES GENERALES') || (labelStr.includes('OBSERVACION') && (labelStr.includes('APAREJO') || labelStr.includes('IZAJE')))) {
          const obsVal = attr.value !== undefined ? attr.value : (attr.default || '')
          if (obsVal && !operacionesAssignment.value.observaciones_operaciones) {
            operacionesAssignment.value.observaciones_operaciones = String(obsVal).trim()
          }
          continue
        }

        // 2. Buscar el aparejo maestro que coincida con este label
        const masterItem = CATALOGO_MAESTRO_APAREJOS.find(m => m.match(labelStr))

        if (masterItem) {
          const target = result.find(r => r.id === masterItem.id)
          if (target) {
            let rawVal = attr.value !== undefined ? attr.value : (attr.default || (attr.values ? attr.values.selected : ''))
            let valStr = String(rawVal || '').trim()

            // Soporte retrocompatible para surveys antiguos con photoCheck + textField en i+1
            if ((attr.type === 'photoCheck' || attr.type === 'comboBox') && i + 1 < seg.attributes.length && seg.attributes[i + 1].type === 'textField') {
              const nextVal = seg.attributes[i + 1].value !== undefined ? seg.attributes[i + 1].value : (seg.attributes[i + 1].default || '')
              if (nextVal) valStr = String(nextVal).trim()
            }

            const isReq = valStr !== '' && valStr !== '0' && valStr.toUpperCase() !== 'NO' && valStr.toUpperCase() !== 'NULL'

            if (isReq) {
              target.requerido = true
              target.detalle = valStr.toUpperCase() === 'SI' ? 'Requerido en Visita' : valStr
            } else {
              target.requerido = false
              target.detalle = ''
            }
          }
        }
      }
    }
  }

  searchAttrs(body.segmentos)
  return result
}

const sincronizarAparejosSiAplica = () => {
  if (visitasDelProyecto.value.length > 0) {
    const ultimaVisita = visitasDelProyecto.value[0]
    const tieneManuales = operacionesAssignment.value.implementos_survey?.some(p => p.requerido || (p.detalle && p.detalle.trim() !== ''))
    
    // Si no tiene datos reales guardados o si la visita tiene implementos definidos
    if (!tieneManuales || !operacionesAssignment.value.aparejos_bloqueados_survey) {
      const parsed = parseAparejosDesdeSurvey(ultimaVisita)
      if (parsed.some(p => p.requerido || (p.detalle && p.detalle.trim() !== ''))) {
        operacionesAssignment.value.implementos_survey = parsed
        operacionesAssignment.value.aparejos = parsed
      }
    }
  }
}

watch(visitasDelProyecto, (newVisitas) => {
  if (Array.isArray(newVisitas) && newVisitas.length > 0) {
    siteVisit.value.visita_terreno = true
  }
  sincronizarAparejosSiAplica()
}, { immediate: true, deep: true })

const fetchVisitasTerreno = async () => {
  try {
    const { data } = await apiAxios.get('/survey/visitas-terreno')
    visitasTerreno.value = Array.isArray(data) ? data : []
    sincronizarAparejosSiAplica()
  } catch (error) {
    console.error('Error fetching visitas terreno:', error)
  }
}

// ==========================================
// SPEC 41: PANEL DE GESTIÓN DE VISITAS TÉCNICAS A TERRENO (PESTAÑA 2)
// ==========================================
const panelVisitaForm = ref({
  id_tecnico: '',
  fecha_programada: '',
  instrucciones: ''
})

const panelReasignarForm = ref({
  id_survey: null,
  nuevo_id_tecnico: '',
  nueva_fecha_plan: '',
  nueva_hora_plan: '',
  motivo_reasignacion: ''
})

const mostrarModalReasignar = ref(false)
const mostrarFormNuevaVisita = ref(false)
const ejecutandoAccionVisita = ref(false)

const tecnicosInspectores = computed(() => {
  const list = usuarios.value.filter(u => {
    const cargo = (u.cargo || u.role_name || u.tipo_usuario || '').toLowerCase()
    const name = (u.nombre_user || u.name_user || u.username || '').toLowerCase()
    return cargo.includes('inspector') || cargo.includes('tecnico') || cargo.includes('técnico') || 
           cargo.includes('operador') || cargo.includes('coordinad') || cargo.includes('supervisor') || 
           cargo.includes('prevenc') || name.includes('inspector') || name.includes('operador')
  })
  return list.length > 0 ? list : usuarios.value
})

const ultimaVisitaActiva = computed(() => {
  if (visitasDelProyecto.value.length === 0) return null
  const activa = visitasDelProyecto.value.find(v => v.estado_srv !== 'Realizada' && v.estado_srv !== 'Completado' && v.estado_srv !== 'Cancelado')
  return activa || visitasDelProyecto.value[0]
})

const isUltimaVisitaAsignada = computed(() => {
  if (!ultimaVisitaActiva.value) return false
  return !!ultimaVisitaActiva.value.id_user && ultimaVisitaActiva.value.estado_srv !== 'Realizada' && ultimaVisitaActiva.value.estado_srv !== 'Completado'
})

const getNombreTecnico = (idUser, visita = null) => {
  let uid = idUser
  if (!uid && visita) {
    uid = visita.id_user || visita.body_exec?.id_user || visita.header_exec?.id_user
  }
  if (!uid && tecnicosInspectores.value?.length > 0) {
    const defaultInsp = tecnicosInspectores.value[0]
    return defaultInsp.nombre_user || defaultInsp.name_user || (defaultInsp.name_frst ? `${defaultInsp.name_frst} ${defaultInsp.apellido_pat || ''}`.trim() : defaultInsp.username)
  }
  if (!uid) return 'Lean Global GSP (Técnico)'
  const u = (usuarios.value || []).find(user => String(user.id_user) === String(uid)) ||
            (tecnicosInspectores.value || []).find(user => String(user.id_user) === String(uid))
  if (u) {
    return u.nombre_user || u.name_user || (u.name_frst ? `${u.name_frst} ${u.apellido_pat || ''}`.trim() : u.username)
  }
  return `Técnico #${uid}`
}

const activarVisitaDesdeOperaciones = () => {
  siteVisit.value.visita_terreno = true
  onToggleRequiereVisita()
  if (opportunity.value.fecha_tentativa && !panelVisitaForm.value.fecha_programada) {
    panelVisitaForm.value.fecha_programada = `${opportunity.value.fecha_tentativa}T09:00`
  }
}

const asignarInspectorWeb = async () => {
  if (!panelVisitaForm.value.id_tecnico || !panelVisitaForm.value.fecha_programada) {
    alert('Por favor selecciona el inspector y la fecha/hora de la visita programada.')
    return
  }

  let projId = props.proyectoId || currentProyectoId.value || opportunity.value?.id_proyecto
  if (!projId) {
    try {
      await guardarEnPreventa()
      projId = currentProyectoId.value || opportunity.value?.id_proyecto
    } catch (err) {
      console.error('Error guardando preventa antes de asignar visita:', err)
    }
  }

  try {
    ejecutandoAccionVisita.value = true

    // 1. Obtener Template 80 desde el endpoint oficial (Idéntico a AsignacionVisita.vue)
    let bodySeed = { segmentos: [] }
    let headerSeed = {}
    let approvalSeed = {}
    let idFlowTmpl = 1

    try {
      const tmplRes = await apiAxios.get('/servicio/leanglobal/obtenerTemplates')
      const templates = Array.isArray(tmplRes.data) ? tmplRes.data : []
      const template = templates.find(t => Number(t.id_template) === 80)
      if (template) {
        bodySeed = typeof template.body_seed === 'string' ? JSON.parse(template.body_seed) : (template.body_seed || { segmentos: [] })
        headerSeed = typeof template.header_seed === 'string' ? JSON.parse(template.header_seed) : (template.header_seed || {})
        approvalSeed = typeof template.approval_seed === 'string' ? JSON.parse(template.approval_seed) : (template.approval_seed || {})
        idFlowTmpl = Number(template.id_flow_tmpl) || 1
      }
    } catch (e) {
      console.warn('No se pudo obtener el template 80 directamente, usando fallback:', e)
    }

    // 2. Pre-sembrar datos de faena y contacto en Segmento 1 (Idéntico a AsignacionVisita.vue)
    if (Array.isArray(bodySeed.segmentos)) {
      bodySeed.segmentos.forEach(seg => {
        if (Array.isArray(seg.attributes)) {
          // Filtrar REFERENCIA DE LA DIRECCION
          seg.attributes = seg.attributes.filter(attr => {
            const label = (attr.label || '').toUpperCase()
            return !label.includes('REFERENCIA')
          })

          const segLabel = (seg.label || '').toUpperCase()
          const isGeneral = segLabel.includes('GENERAL') || segLabel.includes('DATOS GENERALES') || segLabel.includes('1.')

          if (isGeneral) {
            seg.attributes.forEach(attr => {
              const label = (attr.label || '').toUpperCase()
              const dirObra = siteVisit.value.obra_direccion || opportunity.value.obra_direccion || ''
              const nomObra = siteVisit.value.obra_nombre || opportunity.value.nombre_proyecto || ''
              const cliNombre = selectedClient.value?.razon_social || selectedClient.value?.name_empresa || ''
              const cliRut = selectedClient.value?.rut_empresa || opportunity.value.rut_cliente || ''
              const ctoNombre = siteVisit.value.contacto_terreno_nombre || siteVisit.value.contacto_visita || opportunity.value.contacto_nombre || ''
              const ctoFono = siteVisit.value.contacto_terreno_telefono || siteVisit.value.telefono_contacto_visita || opportunity.value.contacto_telefono || ''
              const ctoEmail = siteVisit.value.contacto_terreno_email || siteVisit.value.correo_contacto_visita || opportunity.value.contacto_correo || ''

              if ((label.includes('RAZON') || label.includes('SOCIAL')) && !label.includes('RUTA')) attr.default = cliNombre
              if ((label === 'RUT' || label.includes('RUT EMPRESA') || label.includes('RUT CLIENTE') || label.includes('RUT DEL CLIENTE')) && !label.includes('RUTA')) attr.default = cliRut
              if (label.includes('NOMBRE DE LA OBRA') || (label.includes('OBRA') && !label.includes('DIRECCION') && !label.includes('GEOLOCALIZACION'))) attr.default = nomObra
              if (label.includes('DIRECCION') || label.includes('DIRECCIÓN')) attr.default = dirObra
              if (label.includes('CONTACTO EN TERRENO') || (label.includes('CONTACTO') && !label.includes('TELEFONO') && !label.includes('CORREO') && !label.includes('ELECTRONICO'))) attr.default = ctoNombre
              if (label.includes('TELEFONO') || label.includes('TELÉFONO') || label.includes('TELEFÓNICO') || label.includes('CELULAR')) attr.default = ctoFono
              if (label.includes('CORREO') || label.includes('EMAIL') || label.includes('ELECTRÓNICO') || label.includes('ELECTRONICO')) attr.default = ctoEmail
              if (label.includes('COMENTARIOS DEL COORDINADOR') || label.includes('INSTRUCCIONES DEL COORDINADOR') || label.includes('COMENTARIO')) {
                attr.default = panelVisitaForm.value.instrucciones || 'No especificado'
              }
              if (attr.type === 'geoLocation' && siteVisit.value.lat != null) {
                attr.default = { lat: Number(siteVisit.value.lat), lng: Number(siteVisit.value.lng) }
              }
            })
          }
        }
      })
    }

    // 3. Crear Survey mediante el endpoint oficial POST /api/survey (Idéntico a AsignacionVisita.vue)
    let storageUser = null
    try { storageUser = JSON.parse(localStorage.getItem('usuario') || '{}') } catch (_) {}

    const payloadSurvey = {
      id_tipo_srv: 2,
      id_template: 80,
      id_user: Number(panelVisitaForm.value.id_tecnico),
      id_user_creacion: storageUser?.id_user || 1,
      id_empresa_cliente: selectedClient.value?.id_empresa || opportunity.value?.id_empresa_cliente || null,
      estado_srv: 'Creado',
      header_seed: JSON.stringify(headerSeed),
      body_seed: JSON.stringify(bodySeed),
      approval_seed: JSON.stringify(approvalSeed),
      header_exec: JSON.stringify(headerSeed),
      body_exec: JSON.stringify(bodySeed),
      approval_exec: JSON.stringify(approvalSeed),
      fecha_plan_ini: panelVisitaForm.value.fecha_programada,
      fecha_plan_fin: panelVisitaForm.value.fecha_programada,
      latitud: siteVisit.value.lat != null ? Number(siteVisit.value.lat) : null,
      longitud: siteVisit.value.lng != null ? Number(siteVisit.value.lng) : null,
      id_proyecto: Number(projId),
      id_flow_tmpl: idFlowTmpl
    }

    await apiAxios.post('/survey', payloadSurvey)

    siteVisit.value.visita_terreno = true

    // Persistir visita_terreno: true en el proyecto para que persista al salir y volver
    try {
      const payload = buildPayload()
      if (payload?.json_field?.crm_v1) {
        payload.json_field.crm_v1.visita_terreno = true
      }
      await apiAxios.put(`/proyectos/${projId}`, payload)
    } catch (saveErr) {
      console.warn('No se pudo persistir visita_terreno en proyecto:', saveErr)
    }

    mostrarFormNuevaVisita.value = false
    panelVisitaForm.value.id_tecnico = ''
    panelVisitaForm.value.fecha_programada = ''
    await fetchVisitasTerreno()
    alert('✔ Visita a terreno asignada exitosamente e ingresada a la PWA.')
  } catch (err) {
    console.error('Error al asignar inspector desde la web:', err)
    alert('Error al asignar inspector: ' + (err.response?.data?.error || err.response?.data?.message || err.message))
  } finally {
    ejecutandoAccionVisita.value = false
  }
}

const abrirModalReasignacion = (visita) => {
  let fPlan = ''
  let hPlan = ''
  const rawFecha = visita.fecha_plan || visita.fecha_plan_ini
  if (rawFecha) {
    const dt = new Date(rawFecha)
    if (!isNaN(dt.getTime())) {
      fPlan = rawFecha.substring(0, 10)
      hPlan = dt.toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false })
    }
  }
  panelReasignarForm.value = {
    id_survey: visita.id_survey,
    nuevo_id_tecnico: visita.id_user || '',
    nueva_fecha_plan: fPlan,
    nueva_hora_plan: hPlan,
    motivo_reasignacion: ''
  }
  mostrarModalReasignar.value = true
}

const confirmarReasignacionTecnico = async () => {
  if (!panelReasignarForm.value.nuevo_id_tecnico) {
    alert('Debe seleccionar el nuevo técnico.')
    return
  }

  try {
    ejecutandoAccionVisita.value = true
    const sid = panelReasignarForm.value.id_survey

    const payload = {
      id_user: Number(panelReasignarForm.value.nuevo_id_tecnico)
    }
    if (panelReasignarForm.value.nueva_fecha_plan) {
      const hora = (panelReasignarForm.value.nueva_hora_plan && panelReasignarForm.value.nueva_hora_plan.trim()) ? panelReasignarForm.value.nueva_hora_plan.trim() : '09:00'
      const isoStr = `${panelReasignarForm.value.nueva_fecha_plan}T${hora.length === 5 ? hora + ':00' : hora}`
      payload.fecha_plan_ini = isoStr
      payload.fecha_plan_fin = isoStr
    }

    // Endpoint oficial del producto para reasignar plan
    await apiAxios.put(`/survey/UpdPlan/${sid}`, payload)

    mostrarModalReasignar.value = false
    await fetchVisitasTerreno()
    alert('✔ Visita técnica reasignada y reprogramada exitosamente.')
  } catch (err) {
    console.error('Error al reasignar técnico:', err)
    alert('Error al reasignar técnico: ' + (err.response?.data?.error || err.response?.data?.message || err.message))
  } finally {
    ejecutandoAccionVisita.value = false
  }
}

const iniciarVisitaAdicional = () => {
  mostrarFormNuevaVisita.value = true
  panelVisitaForm.value.id_tecnico = ''
  panelVisitaForm.value.fecha_programada = ''
  panelVisitaForm.value.instrucciones = 'Replanteo técnico adicional'
}

const getAttrValue = (body, label) => {
  if (!body || !body.segmentos) return ''
  const searchLabel = label.toUpperCase().trim()
  for (const seg of body.segmentos) {
    if (!seg.attributes) continue
    for (const attr of seg.attributes) {
      if (attr.label && attr.label.toUpperCase().trim() === searchLabel) {
        return attr.value !== undefined ? attr.value : (attr.default || '')
      }
      if (attr.values && attr.values.quest && attr.values.quest.toUpperCase().trim() === searchLabel) {
        return attr.values.selected || ''
      }
    }
  }
  return ''
}

const cargarVisitaDesdeBD = async () => {
  if (!selectedSurveyId.value) return
  try {
    const { data } = await apiAxios.get(`/survey/visitas-terreno/${selectedSurveyId.value}`)
    const body = data.body_exec || {}
    
    siteVisit.value.obra_nombre = getAttrValue(body, 'NOMBRE DE LA OBRA') || getAttrValue(body, 'Nombre de Obra') || ''
    siteVisit.value.obra_direccion = getAttrValue(body, 'DIRECCION DE LA OBRA') || getAttrValue(body, 'Dirección de Obra') || data.direccion_cliente || ''
    siteVisit.value.obra_ciudad = getAttrValue(body, 'REFERENCIA DE LA DIRECCION') || getAttrValue(body, 'Ciudad') || ''
    siteVisit.value.obra_link = getAttrValue(body, 'LINK UBICACION') || ''
    siteVisit.value.tipo_carga = getAttrValue(body, 'TIPO DE CARGA') || ''
    siteVisit.value.peso_carga = getAttrValue(body, 'PESO DE LA CARGA') || getAttrValue(body, 'Peso Carga (Ton)') || ''
    siteVisit.value.volumen_carga = getAttrValue(body, 'VOLUMEN DE CARGA') || ''
    siteVisit.value.radios_trabajo = getAttrValue(body, 'RADIO MAXIMO DE TRABAJO') || getAttrValue(body, 'Radios Trabajo (mts)') || ''
    siteVisit.value.alturas_trabajo = getAttrValue(body, 'ALTURA DE TRABAJO') || getAttrValue(body, 'Alturas Trabajo (mts)') || ''
    siteVisit.value.detalle_servicio = getAttrValue(body, 'Detalle del Servicio') || ''

    // Extracción de Datos de Implementos unificada (Inmutable si ya fue leído anteriormente)
    if (!operacionesAssignment.value.aparejos_bloqueados_survey) {
      const parsedAparejos = parseAparejosDesdeSurvey({ body_exec: body })
      if (parsedAparejos && parsedAparejos.length > 0) {
        operacionesAssignment.value.implementos_survey = parsedAparejos
        operacionesAssignment.value.aparejos_bloqueados_survey = true
      }
    }

    
    if (data.rut_cliente) {
      opportunity.value.rut_cliente = data.rut_cliente
      searchQuery.value = data.razon_social_cliente
      selectedClient.value = {
        rut_empresa: data.rut_cliente,
        razon_social: data.razon_social_cliente,
        direccion: data.direccion_cliente,
        giro: data.giro_cliente
      }
    }
    
    alert('Datos de la visita importados con éxito a Datos Generales del Servicio.')
  } catch (error) {
    console.error(error)
    alert('Error al cargar detalles de la visita desde BD.')
  }
}

const comercial = ref({
  validez_dias: 5,
  moneda: 'CLP',
  condicion_servicio: '',
  condiciones_texto_pdf: '',
  pensiones: {
    formato_viaticos: 'V2_3_INDICADORES',
    traslado_costeado: '',
    traslado_monto: 0,
    alimentacion_costeado: '',
    alimentacion_monto: 0,
    alojamiento_costeado: '',
    alojamiento_monto: 0,
    desayuno_costeado: '',
    desayuno_monto: 0,
    almuerzo_costeado: '',
    almuerzo_monto: 0,
    cena_costeado: '',
    cena_monto: 0
  }
})

// Convivencia V1 (5 ítems legacy diferenciados) vs V2 (Tabla de 3 indicadores: Traslado, Alimentación, Alojamiento)
const esPensionesLegacy = computed(() => {
  const p = comercial.value?.pensiones || {}
  if (p.formato_viaticos === 'V2_3_INDICADORES') return false
  const d = p.desayuno_costeado || ''
  const a = p.almuerzo_costeado || ''
  const c = p.cena_costeado || ''
  if (!d && !a && !c) return false
  return p.formato_viaticos === 'V1_5_ITEMS' && (d !== a || a !== c)
})

const sincronizarAlimentacionPensiones = () => {
  if (!comercial.value?.pensiones) return
  const val = comercial.value.pensiones.alimentacion_costeado || ''
  comercial.value.pensiones.formato_viaticos = 'V2_3_INDICADORES'
  if (val === 'CLIENTE' || val === 'SAN_PABLO') {
    comercial.value.pensiones.desayuno_costeado = val
    comercial.value.pensiones.almuerzo_costeado = val
    comercial.value.pensiones.cena_costeado = val
  }
}

// Detección reactiva de servicios de 1 solo día (Spec Reglas Marcha Blanca)
const esServicioUnDia = computed(() => {
  if (!lines.value || lines.value.length === 0) return false
  const tieneMeses = lines.value.some(l => 
    (l.unidad === 'Horas Mes Minimas' || l.unidad === 'Horas Mensuales Minimas') && 
    (Number(l.cantidad_meses || l.cantidad) >= 1)
  )
  if (tieneMeses) return false

  const lineasDiarias = lines.value.filter(l => l.unidad === 'Horas Diarias Minimas')
  if (lineasDiarias.length > 0) {
    const maxDias = Math.max(...lineasDiarias.map(l => Number(l.cantidad_dias || l.cantidad || 1)))
    return maxDias <= 1
  }
  return true
})

// TSK-SOP-01: Permitir edición libre de conceptos de pensiones/alimentación en servicios de 1 día
watch(esServicioUnDia, (isOneDay) => {
  // Ya no se fuerza a 'NA' para permitir que el comercial indique si el cliente provee alimentación o viático diario
})

// ACUERDOS COMERCIALES BASE CANÓNICOS POR CATEGORÍA
const ACUERDOS_COMERCIALES_BASE = {
  TRASLADOS: `TRASLADOS:
Observaciones: 
Traslado incluye seguro de carga Traslado con sobredimensión deben solicitarse con 10 días de anticipación Valor no considera sobreestadía Guías de Traslados son responsabilidad del cliente Todos los Valores son más Iva Carga y descarga de maquinarias y equipos externos son responsabilidad de cliente.`,

  GRUA_TELESCOPICA: `CONDICIONES Y ACUERDOS COMERCIALES: GRÚA TELESCÓPICA Y CAMIÓN PLUMA

Las siguientes condiciones rigen la prestación del servicio por parte de ARRIENDOS SAN PABLO, buscando garantizar la transparencia y eficiencia operativa para nuestros clientes.

1. Modalidad del Servicio y Disponibilidad
• Servicio PROGRAMADO: Garantizamos al 100% la disponibilidad y concurrencia exclusiva de nuestros equipos y personal en los días y horarios acordados. Dado el compromiso de estos recursos de manera exclusiva para su operación, este servicio es facturable a todo evento, independientemente de si el equipo se utiliza o no en su totalidad durante el periodo acordado.
• Servicio A DISPOSICIÓN: La confirmación de la maquinaria queda sujeta a la disponibilidad real de nuestros equipos para el día antes del servicio. Atendemos estas solicitudes estrictamente por orden de ingreso, por lo que una pronta confirmación formal nos ayuda a gestionar su requerimiento con mayor prioridad, pero no aseguramos disponibilidad del servicio.

2. Inicio, Término de Servicio y Cobro de Horas
• Servicios en Radio Urbano: El tiempo de cobro (hora máquina) comenzará a regir desde que el equipo sale de nuestra base (Casa Matriz o Sucursal) hasta el término del servicio en la obra.
• Servicios No Urbanos: El tiempo de cobro comenzará a regir desde el horario de inicio acordado directamente en la obra, hasta el término efectivo del servicio en la misma.
• Hora Máquina: Se entenderá por hora máquina el tiempo de reloj durante el cual el equipo esté disponible para el cliente. Se considerará 1 hora de colación como máximo dentro de la jornada.
• Cobro Mínimo: Si la maquinaria trabajase menos de las horas mínimas establecidas, o si el cliente suspende el servicio una vez que el equipo ya salió de nuestras instalaciones, el cliente deberá cancelar de igual forma el mínimo de horas pactadas en esta cotización.

3. Extensiones de Servicio
Toda extensión que exceda el tiempo o los días originalmente acordados en esta cotización será tratada operativamente como un nuevo servicio. Estará sujeta a una nueva validación de disponibilidad de equipos y personal por parte de Operaciones, y requerirá una nueva cotización comercial con su respectiva aprobación.

4. Aprobación de Trabajos en Terreno (Reports)
• El cliente se compromete a firmar diariamente el Report de Servicio (en papel físico o digital) realizado por nuestro operador.
• En caso de que nuestro personal no pueda obtener la firma del responsable en obra, el operador informará inmediatamente a Operaciones de San Pablo. Ante esta situación, el report se dará por aprobado por defecto y el ejecutivo comercial enviará el respaldo correspondiente al cliente para formalizar el cierre del día.

5. Responsabilidades Operativas y Fuerza Mayor
• Condiciones del Terreno: Será responsabilidad exclusiva del cliente informar sobre la resistencia y condiciones del terreno y/o área de trabajo. En caso contrario, ARRIENDOS SAN PABLO se desliga de cualquier responsabilidad por daños que la máquina pueda ocasionar (hundimientos, roturas de lozas, etc.).
• Contrapesos: Será por cuenta del cliente el traslado de contrapesos durante y dentro del recinto de faena, si la maniobra lo requiere.
• Uso Adecuado: Las máquinas se ocuparán en faenas estrictamente de acuerdo a sus condiciones y capacidad técnica para lo cual han sido diseñadas y contratadas.
• Fuerza Mayor: Si por eventos inesperados o de fuerza mayor (maquinarias encerradas en faenas, fallas mecánicas fortuitas, alta congestión de tránsito, etc.) la grúa se ve impedida de llegar el día y hora programada, no corresponderá ningún tipo de descuento ni cobro a ARRIENDOS SAN PABLO. Tampoco procederá el endoso de multas o infracciones de cualquier tipo.

6. Condiciones Administrativas
• Validez: La presente cotización tiene una validez de 05 días hábiles.
• Condiciones de Pago: La factura deberá ser cancelada a los 30 días de su fecha de emisión, siempre y cuando el cliente cuente con un crédito aprobado a 30 días por nuestro departamento de finanzas.
• Valores: Todos los valores expresados en este documento son más IVA.`,

  PLATAFORMAS: `PLATAFORMAS:
Observaciones: 
- Equipo se Arrienda sin Operador - Las máquinas se ocuparan en faenas de acuerdo a sus condiciones y capacidad, para lo cual han sido diseñadas 
- No utilizar el equipo como arco de soldadura, las baterías pueden explotar y de igual forma pueden generar daños en el sistema electrónico. 
- Todos los daños a neumáticos, ya sean por cortes laterales, escalonamientos o simplemente pinchaduras, serán con cargo al cliente. - Todos los daños estéticos producto de la aplicación de pinturas, quemaduras por soldaduras, shotcrete o recubrimientos serán con cargo al cliente 
- Todos los daños producto de choques o golpes por descuido o mala operación, serán con cargo al cliente. 
- En caso que el equipo no responda de la forma correcta se debe informar de inmediato al servicio técnico San Pablo y no seguir intentando operar este, ya que este tipo de manipulación puede generar mayores daños, los que serán de cargo al cliente. - En caso que la falla del equipo se haya generado por una mala operación, será de cargo al cliente todos los costos de reparación, incluida la visita del mecánico a obra (MO, viático, combustible, traslados, etc). 
- El cliente debe informar con 48 horas de anticipación el retiro del equipo mediante correo electrónico al vendedor y encargado de logística de empresas San Pablo. - El horario habíl de retiro de equipos será de lunes a sábado desde las 08:00 a 10:00 am, después de ese horario se cobrará otro día, al menos que empresas San Pablo avise retiro programado en otro horario. 
- Al momento de proceder con el retiro del equipo de faena se ejecutará un levantamiento rápido indicando todos los daños (en caso de existir), este documento debe ser firmado por el supervisor de faena. Si existieran otros daños no visualizados al momento de retirar el equipo, se le informará a la brevedad al cliente y los costos de reparación será de cargo de este. 
- Plataformas Eléctricas; se aconseja no descargar baterías en su totalidad, dado que esto daña los componentes eléctrico y electrónicos incluido el cargador, si llegara a ocurrir los costos de reparación serán cobrados al cliente. Otro punto importante es que la recarga de baterías no puede ser ejecutada con generadores, debido a que producen daños en las placas de carga. 
- Plataformas a Combustión; las plataformas que utilicen para su operación combustible diesel serán entregadas con su estanque lleno, por lo que la recepción del equipo en nuestra planta debe ser en la misma condición, de lo contrario se procederá a la recarga de los litros faltantes y el costo por litro será de $1000 más iva. Los motores a combustión no deben quedar sin combustible, ya que los daños por este motivo serán de costo del cliente. 
- La presente cotización tiene una validez de 5 días. 
- Maquinarias sujetas a disponibilidad. 
- Todos los valores son más IVA.`
}

const categoriasDetectadas = computed(() => {
  const cats = new Set()
  ;(lines.value || []).forEach(l => {
    const tipoNorm = String(l.tipo || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toUpperCase()

    // 1. TRASLADOS (Categoría oficial TRASLADOS / FLETES)
    if (tipoNorm.includes('TRASLADO') || tipoNorm.includes('FLETE')) {
      cats.add('TRASLADOS')
    }

    // 2. GRÚAS TELESCÓPICAS / CAMIONES PLUMA (Categorías de Izaje)
    if (tipoNorm.includes('GRUA') || tipoNorm.includes('PLUMA')) {
      cats.add('GRUA_TELESCOPICA')
    }

    // 3. PLATAFORMAS ELEVADORAS
    if (tipoNorm.includes('PLATAFORMA') || tipoNorm.includes('MANLIFT') || tipoNorm.includes('TIJERA') || tipoNorm.includes('ALZAHOMBRE')) {
      cats.add('PLATAFORMAS')
    }
  })
  return {
    traslados: cats.has('TRASLADOS'),
    gruas: cats.has('GRUA_TELESCOPICA'),
    plataformas: cats.has('PLATAFORMAS')
  }
})

const construirAcuerdosComercialesTexto = () => {
  const bloques = []
  if (categoriasDetectadas.value.traslados) {
    bloques.push(ACUERDOS_COMERCIALES_BASE.TRASLADOS)
  }
  if (categoriasDetectadas.value.gruas) {
    bloques.push(ACUERDOS_COMERCIALES_BASE.GRUA_TELESCOPICA)
  }
  if (categoriasDetectadas.value.plataformas) {
    bloques.push(ACUERDOS_COMERCIALES_BASE.PLATAFORMAS)
  }
  return bloques.join('\n\n')
}

const regenerarCondicionesTexto = () => {
  if (comercial.value) {
    comercial.value.condiciones_texto_pdf = construirAcuerdosComercialesTexto()
  }
}

// Watcher reactivo: cada vez que cambien las categorías presentes en el estructurador, se actualiza el texto
watch(
  () => [categoriasDetectadas.value.traslados, categoriasDetectadas.value.gruas, categoriasDetectadas.value.plataformas],
  ([newT, newG, newP], [oldT, oldG, oldP] = []) => {
    if (!isHydrating.value && (newT !== oldT || newG !== oldG || newP !== oldP)) {
      regenerarCondicionesTexto()
    }
  }
)


// Contrato de Arrendamiento & Formalización (REQ-1036 / REQ-1037 / REQ-1038 / TSK-COT-04 / REQ-1039)
const contratoData = ref({
  folio: '',
  id_empresa_arrendador: 11,
  fecha_inicio: '',
  fecha_termino: '',
  representante_nombre: '',
  representante_rut: '',
  representante_cargo: 'Administrador de Contrato',
  representante_telefono: '',
  representante_email: '',
  fecha_firma: new Date().toISOString().split('T')[0],
  estado: 'BORRADOR', // BORRADOR | ENVIADO_FES | FIRMADO_DIGITAL | FIRMADO_FISICO
  url_pdf: '',
  url_pdf_firmado: '',
  url_publica_firma: '',
  token_publico: '',
  firma_digital: null,
  firma_fisica: null
})

const contratoVersionesList = computed(() => {
  const crm = opportunity.value?.json_field?.crm_v1 || {}
  const jf = opportunity.value?.json_field || {}
  const historicos = Array.isArray(crm.contratos_historicos) ? crm.contratos_historicos : (Array.isArray(jf.contratos_historicos) ? jf.contratos_historicos : [])
  const list = [...historicos]
  const actualUrl = contratoData.value?.url_pdf_firmado || contratoData.value?.url_pdf
  if (actualUrl && !list.some(h => (h.url_pdf_firmado || h.url_pdf || h.url) === actualUrl)) {
    list.unshift({
      version_label: `v${list.length + 1} (Actual)`,
      folio: contratoData.value.folio || 'CTR-2026',
      estado: contratoData.value.estado || 'BORRADOR',
      fecha: contratoData.value.fecha_firma || contratoData.value.fecha_inicio || new Date().toISOString(),
      url_pdf: actualUrl,
      representante_nombre: contratoData.value.representante_nombre,
      firmante: contratoData.value.firma_digital?.nombre || contratoData.value.firma_digital?.firmado_por_nombre || null
    })
  }
  return list.sort((a, b) => new Date(b.fecha || 0).getTime() - new Date(a.fecha || 0).getTime())
})

const getBadgeClaseContratoVersion = (st) => {
  if (st === 'FIRMADO_DIGITAL' || st === 'FIRMADO_FISICO') return 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
  if (st === 'ENVIADO_FES' || st === 'PENDIENTE') return 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
  return 'bg-slate-700/40 text-slate-300 border border-slate-600/40'
}

const getBadgeTextoContratoVersion = (st) => {
  if (st === 'FIRMADO_DIGITAL') return 'FIRMADO DIGITAL (FES) ✅'
  if (st === 'FIRMADO_FISICO') return 'FIRMADO FÍSICO 📄'
  if (st === 'ENVIADO_FES' || st === 'PENDIENTE') return 'PENDIENTE FIRMA ⏳'
  return 'BORRADOR'
}

// Sincronizar por defecto datos del receptor desde el contacto seleccionado en Preventa
watch(
  [() => opportunity.value?.contacto_nombre, () => opportunity.value?.contacto_telefono, () => opportunity.value?.contacto_obj, () => opportunity.value?.contacto_email],
  ([newNom, newTel, newObj, newEmail]) => {
    if (!contratoData.value.representante_nombre && newNom) {
      contratoData.value.representante_nombre = newNom
    }
    if (!contratoData.value.representante_telefono && newTel) {
      contratoData.value.representante_telefono = newTel
    }
    if (!contratoData.value.representante_email && (newEmail || newObj?.email)) {
      contratoData.value.representante_email = newEmail || newObj?.email || ''
    }
    if (newObj?.rut && !contratoData.value.representante_rut) {
      contratoData.value.representante_rut = newObj.rut
    }
    if (newObj?.cargo && (!contratoData.value.representante_cargo || contratoData.value.representante_cargo === 'Administrador de Contrato')) {
      contratoData.value.representante_cargo = newObj.cargo
    }
  },
  { immediate: true }
)

// REQ-1038: Sincronizar automáticamente Fecha Inicio y Fecha Término Exacta del contrato desde la cotización
watch(
  [
    () => siteVisit.value?.fecha_hora_inicio,
    () => siteVisit.value?.fecha_hora_termino,
    () => opportunity.value?.fecha_tentativa,
    () => lines.value?.[0]?.unidad,
    () => lines.value?.[0]?.cantidad_dias,
    () => lines.value?.[0]?.cantidad_meses,
    () => lines.value?.[0]?.cantidad
  ],
  ([fIni, fFin, fTent, unidad, cDias, cMeses, cant]) => {
    if (!contratoData.value.fecha_inicio) {
      const baseIni = (fIni ? String(fIni).split('T')[0] : '') || (fTent ? String(fTent).split('T')[0] : '') || new Date().toISOString().split('T')[0]
      contratoData.value.fecha_inicio = baseIni
    }
    if (!contratoData.value.fecha_termino || String(contratoData.value.fecha_termino).toUpperCase().includes('CONVENIR')) {
      if (fFin && String(fFin).trim() !== '') {
        contratoData.value.fecha_termino = String(fFin).split('T')[0]
      } else if (contratoData.value.fecha_inicio) {
        const d = new Date(`${contratoData.value.fecha_inicio}T12:00:00`)
        if (!isNaN(d.getTime())) {
          const esMes = String(unidad || '').toLowerCase().includes('mes')
          if (esMes) {
            d.setMonth(d.getMonth() + Math.max(1, Number(cMeses || cant || 1)))
          } else {
            d.setDate(d.getDate() + Math.max(1, Number(cDias || cant || 1)))
          }
          contratoData.value.fecha_termino = d.toISOString().split('T')[0]
        }
      }
    }
  },
  { immediate: true }
)

const esArriendo = computed(() => {
  if (Number(opportunity.value?.tipo_caso) === 5) return true
  const empId = Number(opportunity.value?.id_empresa_emisora || activeEmpresa.value || 9)
  if (empId === 11) return true
  return (lines.value || []).some(l => {
    const u = String(l.unidad || '').toLowerCase()
    const t = String(l.tipo || '').toUpperCase()
    const s = String(l.subcategoria || '').toUpperCase()
    return u.includes('mes') || t.includes('PLATAFORMA') || s.includes('ALZAHOMBRE')
  })
})

const badgeEstadoContrato = computed(() => {
  const est = contratoData.value.estado || 'BORRADOR'
  if (est === 'FIRMADO_DIGITAL') return { texto: 'FIRMADO DIGITALMENTE (FES) ✅', clase: 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40' }
  if (est === 'FIRMADO_FISICO') return { texto: 'FIRMADO FÍSICO 📁', clase: 'bg-blue-500/20 text-blue-300 border border-blue-500/40' }
  if (est === 'ENVIADO_FES') return { texto: 'ENVIADO A FIRMA (PENDIENTE)', clase: 'bg-amber-500/20 text-amber-300 border border-amber-500/40' }
  return { texto: 'BORRADOR', clase: 'bg-slate-800 text-slate-300 border border-white/10' }
})

const infoEmisorContrato = computed(() => {
  const idEmisora = Number(contratoData.value?.id_empresa_arrendador || opportunity.value?.id_empresa_emisora || activeEmpresa.value || 11)
  const CATALOGO_EMPRESAS = {
    9: { nombre: 'LUIS OMAR GHISELLINI JARA E.I.R.L. (GRÚAS SAN PABLO)', rut: '52.004.162-1', direccion: 'Botrolhue KM 9.5 Hijuela 24 Camino Labranza, Temuco', fono: '+56 9 9443 7725', logo: 'logo-sanpablo.png' },
    11: { nombre: 'ARRIENDO ROYAL RENTAL LIMITADA (ROYAL RENTAL)', rut: '78.254.535-3', direccion: 'Camino Labranza KM 9.5, Temuco', fono: '+56 9 9443 7725', logo: 'logo-royalrental.png' },
    7: { nombre: 'SOCIEDAD BESTMAQ VENTA DE MAQUINARIA USADA LIMITADA (BESTMAQ)', rut: '76.209.534-3', direccion: 'Camino Labranza KM 9.5, Temuco', fono: '+56 9 9443 7725', logo: 'logo-bestmaq.png' },
    8: { nombre: 'SERVICIOS INTEGRADOS LOGÍSTICOS DEL SUR LTDA. (LOGÍSTICA DEL SUR)', rut: '76.218.576-8', direccion: 'KM 9.5 Camino Labranza Hj 24 Lugar Botrolhue, Temuco', fono: '+56 9 9443 7725', logo: 'logo-logisticadelsur.png' }
  }
  return CATALOGO_EMPRESAS[idEmisora] || CATALOGO_EMPRESAS[11]
})

const calcularSubtotalLinea = (line) => {
  if (!line) return 0
  const val = Number(line.valor_unitario !== undefined ? line.valor_unitario : line.valorUnitario) || 0
  const unidad = String(line.unidad || '').toUpperCase()
  const tipo = String(line.tipo || '').toUpperCase()
  if (unidad.includes('FIJO') || unidad.includes('ALZADA') || tipo.includes('FIJO') || tipo === 'TRASLADOS' || unidad.startsWith('TRASLADO')) {
    return val
  }
  if (line.unidad === 'Horas Diarias Minimas') {
    const dias = Number(line.cantidad_dias !== undefined ? line.cantidad_dias : line.cantidad) || 1
    const horas = Number(line.cantidad_horas !== undefined ? line.cantidad_horas : line.pisoMinimo) || 8
    return dias * horas * val
  }
  if (line.unidad === 'Horas Mes Minimas' || line.unidad === 'Horas Mensuales Minimas') {
    const meses = Number(line.cantidad_meses !== undefined ? line.cantidad_meses : line.cantidad) || 1
    const horas = Number(line.cantidad_horas !== undefined ? line.cantidad_horas : line.pisoMinimo) || 180
    return meses * horas * val
  }
  const cant = Number(line.cantidad) || 1
  return cant * val
}

const onUnidadChange = (line) => {
  if (!line) return
  if (line.unidad === 'Valor Fijo' || line.tipo === 'TRASLADOS' || String(line.unidad || '').startsWith('TRASLADO')) {
    line.cantidad = 1
    line.cantidad_dias = null
    line.cantidad_meses = null
    line.cantidad_horas = null
    line.pisoMinimo = 0
  } else if (line.unidad === 'Horas Diarias Minimas') {
    if (!line.cantidad_dias || line.cantidad_dias < 1) line.cantidad_dias = 1
    if (!line.cantidad_horas || line.cantidad_horas < 1) line.cantidad_horas = 8
    line.cantidad = line.cantidad_dias
    line.pisoMinimo = line.cantidad_horas
  } else if (line.unidad === 'Horas Mes Minimas' || line.unidad === 'Horas Mensuales Minimas') {
    line.unidad = 'Horas Mes Minimas'
    if (!line.cantidad_meses || line.cantidad_meses < 1) line.cantidad_meses = 1
    if (!line.cantidad_horas || line.cantidad_horas < 2) line.cantidad_horas = 180
    line.cantidad = line.cantidad_meses
    line.pisoMinimo = line.cantidad_horas
  } else {
    if (!line.cantidad || line.cantidad < 1) line.cantidad = 1
    line.cantidad_dias = null
    line.cantidad_meses = null
    line.cantidad_horas = null
    line.pisoMinimo = 0
  }
}

const esDescripcionAutoGenerada = (desc) => {
  const d = String(desc || '').trim()
  if (!d) return true
  const upper = d.toUpperCase()
  return (
    upper === 'SERVICIO DE RIGGER CERTIFICADO' ||
    upper === 'SERVICIO DE PREVENCIONISTA CERTIFICADO' ||
    upper.startsWith('HORAS MINIMAS DIARIAS ') ||
    upper.startsWith('SERVICIO GRUA ') ||
    upper.startsWith('SERVICIO CAMION ') ||
    upper.startsWith('FLETE / TRASLADO ') ||
    upper.startsWith('TRASLADO GRÚA ') ||
    upper.startsWith('TRASLADO GRUA ')
  )
}

const onTipoChange = (line) => {
  if (!line) return
  line.subcategoria = ''
  // REQ-1100: Si la descripción tenía una glosa por defecto de otra categoría (ej. "Servicio de Rigger Certificado"), limpiarla automáticamente
  if (esDescripcionAutoGenerada(line.descripcion)) {
    line.descripcion = ''
  }
  if (line.tipo === 'TRASLADOS') {
    line.unidad = 'TRASLADO IDA/VUELTA'
    onUnidadChange(line)
  } else if (line.unidad === 'TRASLADO IDA' || line.unidad === 'TRASLADO IDA/VUELTA' || line.unidad === 'Traslado') {
    line.unidad = 'Horas Diarias Minimas'
    onUnidadChange(line)
  }
}

const totalNeto = computed(() => {
  return lines.value.reduce((acc, l) => acc + calcularSubtotalLinea(l), 0)
})

const totalNetoComercial = computed(() => {
  if (snapshotComercial.value?.lines?.length) {
    return snapshotComercial.value.lines.reduce((acc, l) => acc + calcularSubtotalLinea(l), 0)
  }
  return totalNeto.value
})

const calcularSubtotalOperaciones = (line, idx) => {
  if (!isOriginalLine(idx)) return 0
  if (snapshotComercial.value?.lines?.[idx]) {
    return calcularSubtotalLinea(snapshotComercial.value.lines[idx])
  }
  return calcularSubtotalLinea(line)
}

const formatCurrency = (val) => {
  return new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP' }).format(val || 0)
}

const formatInputMiles = (val) => {
  if (val === null || val === undefined || val === '') return ''
  const num = parseInt(String(val).replace(/\D/g, ''), 10)
  if (isNaN(num) || num === 0) return ''
  return new Intl.NumberFormat('es-CL').format(num)
}

const onValorUnitarioInput = (e, line) => {
  const raw = e.target.value.replace(/\D/g, '')
  const num = raw ? parseInt(raw, 10) : 0
  line.valorUnitario = num
  line.valor_unitario = num
  e.target.value = num > 0 ? new Intl.NumberFormat('es-CL').format(num) : ''
}



const enviarCotizacionPorCorreo = async () => {
  const emailDestino = prompt("Ingrese el correo del destinatario:", "cliente@empresa.cl")
  if (!emailDestino) return

  try {
    const asunto = `Cotización ${antecedentes.value.identificador_formal || 'COT-2026'}`
    const cuerpo = `Estimado Cliente,\n\nAdjuntamos la cotización solicitada por un monto neto de ${formatCurrency(totalNeto.value)}.\n\nSaludos cordiales,\nGrúas San Pablo`
    
    await apiAxios.post('/message', {
      para: emailDestino,
      asunto: asunto,
      cuerpo: cuerpo
    })
    
    cotizaciones_historicas.value.push({
      fecha_envio: new Date().toISOString(),
      destinatario: emailDestino,
      cc: "gerencia@gruassanpablo.cl, jponce@gruassanpablo.cl",
      version: "v" + (cotizaciones_historicas.value.length + 1),
      monto_neto: totalNeto.value
    })

    alert(`✅ Cotización enviada exitosamente de forma real a ${emailDestino} con copia a Gerencia.\nRegistro guardado en trazabilidad.`)
    guardarEnPreventa()
  } catch (error) {
    console.error("Error al enviar correo real:", error)
    alert("Hubo un error al enviar el correo real a través de la API.")
  }
}

const agregarLinea = () => {
  if (isBloqueadoComercial.value) return
  lines.value.push({ 
    tipo: '', 
    subcategoria: '', 
    descripcion: '', 
    unidad: 'Horas Diarias Minimas', 
    cantidad_dias: 1, 
    cantidad_horas: 8, 
    cantidad_meses: null, 
    cantidad: 1, 
    pisoMinimo: 8, 
    valorUnitario: 0, 
    valor_unitario: 0 
  })
}

const eliminarLinea = (idx) => {
  if (isBloqueadoComercial.value) return
  lines.value.splice(idx, 1)
}

const abrirModalCliente = () => {
  mostrarModalCliente.value = true
}

const onClienteCreado = (c) => {
  const index = clientes.value.findIndex(cl => cl.id_empresa === c.id_empresa)
  if (index !== -1) {
    clientes.value[index] = c
  } else {
    clientes.value.push(c)
  }
  opportunity.value.rut_cliente = c.rut_empresa
  searchQuery.value = c.razon_social || c.name_empresa
  selectedClient.value = c
  cerrarModalCliente()
}

const clienteSeleccionado = computed(() => {
  return selectedClient.value
})

const agregarArchivos = (e) => {
  const files = e.target.files
  for (let i = 0; i < files.length; i++) {
    antecedentes.value.archivos.push({
      nombre: files[i].name,
      tamano: files[i].size,
      tipo: files[i].type
    })
  }
}

const eliminarArchivo = (idx) => {
  antecedentes.value.archivos.splice(idx, 1)
}

const onClienteChange = () => {
  // Opcional: acciones adicionales
}

const fetchClientes = async (query = '') => {
  try {
    const { data } = await apiAxios.get('/empresas', {
      params: {
        externo: true,
        search: query || undefined
      }
    })
    clientes.value = data
  } catch (error) {
    console.error('Error fetching clients:', error)
  }
}

// ==========================================
// GOBIERNO DE 4 CASOS DE COBRO (PLANILLA OFICIAL GSP - SPEC 16 §10)
// ==========================================
const tieneFleteGrua = computed(() => {
  return (lines.value || []).some(l => {
    const cat = (l.tipo || '').toUpperCase()
    const sub = (l.subcategoria || '').toUpperCase()
    const desc = (l.descripcion || '').toLowerCase()
    const isTraslado = cat === 'TRASLADOS' || desc.includes('flete') || desc.includes('traslado')
    const isContrapeso = desc.includes('contrapeso') || sub.includes('contrapeso')
    return isTraslado && !isContrapeso
  })
})

const tieneFleteContrapeso = computed(() => {
  return (lines.value || []).some(l => {
    const cat = (l.tipo || '').toUpperCase()
    const sub = (l.subcategoria || '').toUpperCase()
    const desc = (l.descripcion || '').toLowerCase()
    return (cat === 'TRASLADOS' || sub.includes('CAMA BAJA')) && (desc.includes('contrapeso') || sub.includes('contrapeso'))
  })
})

const tieneFleteEnLineas = computed(() => {
  return (lines.value || []).some(l => l.tipo === 'TRASLADOS' || (l.descripcion && l.descripcion.toLowerCase().includes('flete')))
})

const casoCobroActual = computed(() => {
  return 5
})

const esRuralActual = computed(() => (parseFloat(opportunity.value?.distancia_km) || 0) > 30)
const mostrarMatrizOficial = ref(false)
const tieneLineaGrua = computed(() => {
  return (lines.value || []).some(l => {
    const cat = (l.tipo || '').toUpperCase()
    const desc = (l.descripcion || '').toLowerCase()
    return cat.includes('GRUA') || cat === 'GRUAS TELESCOPICAS' || cat === 'CAMIONES PLUMA' || desc.includes('grúa') || desc.includes('grua')
  })
})

const esEstructuraValidaParaCaso = computed(() => {
  return (lines.value || []).length > 0
})

const asegurarLineaGruaBase = () => {
  if (!tieneLineaGrua.value) {
    lines.value.unshift({
      tipo: 'GRUAS TELESCOPICAS',
      subcategoria: 'GRUA 75 TON',
      descripcion: '',
      unidad: 'Horas Diarias Minimas',
      dias: 1,
      horas: 8,
      cantidad: 1,
      valorUnitario: 0,
      subtotal: 0
    })
  }
}

const seleccionarYAplicarCaso = (caso) => {
  if (isModoOperaciones.value) return
  const km = parseFloat(opportunity.value?.distancia_km) || 0
  if (km > 30 && (caso === 1 || caso === 2)) return
  if (km > 0 && km <= 30 && (caso === 3 || caso === 4)) return

  opportunity.value.tipo_caso = caso
  if (caso === 1) {
    opportunity.value.lleva_contrapeso = false
    aplicarConfiguracionCaso(1)
  } else if (caso === 2) {
    opportunity.value.lleva_contrapeso = true
    aplicarConfiguracionCaso(2)
  } else if (caso === 3) {
    opportunity.value.lleva_contrapeso = false
    aplicarConfiguracionCaso(3)
  } else if (caso === 4) {
    opportunity.value.lleva_contrapeso = true
    aplicarConfiguracionCaso(4)
  } else if (caso === 5) {
    aplicarConfiguracionCaso(5)
  }
}

const aplicarConfiguracionCaso = (casoParam = null) => {
  if (isModoOperaciones.value) return
  const caso = casoParam || casoCobroActual.value || 1
  opportunity.value.tipo_caso = caso
  const km = parseFloat(opportunity.value?.distancia_km) || 0
  const valorFleteGruaSugerido = km > 70 ? 600000 : 400000
  const valorContrapesoFijo = 500000

  // 1. En casos canónicos (1 al 4) asegura la línea de Grúa base; en Caso 5 (Libre/Flete) no la fuerza
  if (caso !== 5) {
    asegurarLineaGruaBase()
  }

  // 1.1 Obtener la subcategoría de la Grúa actual
  const subcategoriaGrua = getSubcategoriaGruaActual()

  // 2. Configurar fletes según el Caso
  if (caso === 1) {
    // Caso 1: $0 flete. Remover fletes si existían
    lines.value = lines.value.filter(l => l.tipo !== 'TRASLADOS')
  } else if (caso === 2) {
    // Caso 2: Grúa + Traslado Grúa (subcategoría de la grúa seleccionada, ej: GRUA 75 TON)
    lines.value = lines.value.filter(l => l.tipo !== 'TRASLADOS')
    lines.value.push({
      tipo: 'TRASLADOS',
      subcategoria: subcategoriaGrua,
      descripcion: `Traslado Grúa ${subcategoriaGrua} (Tarifa plana urbana)`,
      unidad: 'TRASLADO IDA/VUELTA',
      cantidad: 1,
      pisoMinimo: 0,
      valorUnitario: valorContrapesoFijo,
      subtotal: valorContrapesoFijo,
      es_traslado_grua: true
    })
  } else if (caso === 3) {
    // Caso 3: Grúa + Flete Grúa (subcategoría de la grúa seleccionada, ej: GRUA 75 TON)
    lines.value = lines.value.filter(l => l.tipo !== 'TRASLADOS')
    lines.value.push({
      tipo: 'TRASLADOS',
      subcategoria: subcategoriaGrua,
      descripcion: `Flete / Traslado Grúa ${subcategoriaGrua} (${km} km ida)`,
      unidad: 'TRASLADO IDA/VUELTA',
      cantidad: 1,
      pisoMinimo: 0,
      valorUnitario: valorFleteGruaSugerido,
      subtotal: valorFleteGruaSugerido,
      es_traslado_grua: true
    })
  } else if (caso === 4) {
    // Caso 4: Grúa + Flete Grúa (subcategoría de la grúa) + Flete Contrapesos (CAMA BAJA libre)
    lines.value = lines.value.filter(l => l.tipo !== 'TRASLADOS')
    // 1er Traslado: Grúa asociada
    lines.value.push({
      tipo: 'TRASLADOS',
      subcategoria: subcategoriaGrua,
      descripcion: `Flete / Traslado Grúa ${subcategoriaGrua} (${km} km ida)`,
      unidad: 'TRASLADO IDA/VUELTA',
      cantidad: 1,
      pisoMinimo: 0,
      valorUnitario: valorFleteGruaSugerido,
      subtotal: valorFleteGruaSugerido,
      es_traslado_grua: true
    })
    // 2do Traslado: Contrapesos (forma actual, libre para seleccionar cama baja, tracto, etc.)
    lines.value.push({
      tipo: 'TRASLADOS',
      subcategoria: 'CAMA BAJA',
      descripcion: `Traslado Contrapesos Cama Baja (${km} km ida)`,
      unidad: 'TRASLADO IDA/VUELTA',
      cantidad: 1,
      pisoMinimo: 0,
      valorUnitario: valorContrapesoFijo,
      subtotal: valorContrapesoFijo,
      es_traslado_grua: false
    })
  } else if (caso === 5) {
    // Caso 5: Especial / Mixto Libre / Flete Puro
    // Si la canasta está vacía, propone una línea de flete base; si ya tiene líneas, las respeta
    if (!lines.value || lines.value.length === 0) {
      lines.value.push({
        tipo: 'TRASLADOS',
        subcategoria: 'CAMA BAJA',
        descripcion: `Flete / Traslado Especial (${km > 0 ? km + ' km' : 'Tarifa convenida'})`,
        unidad: 'TRASLADO IDA/VUELTA',
        cantidad: 1,
        pisoMinimo: 0,
        valorUnitario: km > 70 ? 600000 : (km > 0 ? 400000 : 350000),
        subtotal: km > 70 ? 600000 : (km > 0 ? 400000 : 350000),
        es_traslado_grua: false
      })
    }
  }
}

const onSubcategoriaChange = (line) => {
  if (!line) return
  const normTipo = (line.tipo || '').toUpperCase()
  const nuevaSub = (line.subcategoria || '').trim()
  if (normTipo.includes('GRUA') || normTipo === 'GRUAS TELESCOPICAS' || normTipo === 'CAMIONES PLUMA') {
    if (nuevaSub) {
      // REQ-1100: Sugerir/actualizar descripción coherente si estaba vacía o tenía glosa de Rigger/Prevencionista/anterior
      if (esDescripcionAutoGenerada(line.descripcion)) {
        line.descripcion = line.unidad === 'Horas Diarias Minimas'
          ? `HORAS MINIMAS DIARIAS ${nuevaSub}`
          : `SERVICIO ${nuevaSub}`
      }
      lines.value.forEach(l => {
        if (l.tipo === 'TRASLADOS' && (l.es_traslado_grua || (l.descripcion || '').toLowerCase().includes('grúa') || (l.descripcion || '').toLowerCase().includes('grua'))) {
          l.subcategoria = nuevaSub
          if (l.descripcion && (l.descripcion.includes('Grúa') || l.descripcion.includes('Grua') || l.descripcion.includes('GRUA'))) {
            l.descripcion = l.descripcion.replace(/Grúa\s+[A-Za-z0-9\s]+(\(|$)/i, `Grúa ${nuevaSub} $1`)
          }
        }
      })
    }
  } else if (normTipo === 'PERSONAL CERTIFICADO' && nuevaSub) {
    if (esDescripcionAutoGenerada(line.descripcion)) {
      if (nuevaSub.toUpperCase() === 'RIGGER') {
        line.descripcion = 'Servicio de Rigger Certificado'
      } else if (nuevaSub.toUpperCase().includes('PREVENCIONISTA')) {
        line.descripcion = 'Servicio de Prevencionista Certificado'
      }
    }
  }
}

const inyectarFleteRecomendado = aplicarConfiguracionCaso

watch(() => opportunity.value.requiere_rigger, (newVal) => {
  // REQ-1100 & REQ-1101 & REQ-1104: No inyectar línea comercial a $0 de Rigger.
  // El selector de Rigger de la grúa opera a nivel operacional.
  if (isHydrating.value) return
  if (Number(estadoDbActual.value || 1) >= 3) return
  if (!newVal) {
    lines.value = lines.value.filter(l => !(isPersonalLine(l) && String(l.subcategoria || '').toUpperCase().includes('RIGGER')))
    if (linesEquiposPrincipales.value[0]) {
      linesEquiposPrincipales.value[0].rigger_asignado_id = ''
    }
    if (operacionesAssignment.value) {
      operacionesAssignment.value.rigger_id = null
    }
    if (Array.isArray(especialistasTerreno.value)) {
      especialistasTerreno.value = especialistasTerreno.value.filter(e => e.cargo !== 'Rigger' || e.id_user)
    }
  }
})

watch(() => opportunity.value.requiere_prevencionista, (newVal) => {
  // REQ-1100 & REQ-1101: No re-inyectar Prevencionista durante la hidratación/apertura del proyecto y evaluar solo líneas de personal
  if (isHydrating.value) return
  if (newVal) {
    const hasPrev = lines.value.some(l => isPersonalLine(l) && String(l.subcategoria || '').toUpperCase().includes('PREVENCIONISTA'))
    if (!hasPrev) {
      lines.value.push({ 
        tipo: 'PERSONAL CERTIFICADO', subcategoria: 'PREVENCIONISTA', descripcion: 'Servicio de Prevencionista Certificado', 
        cantidad: 1, unidad: 'Diario', valorUnitario: 0 
      })
    }
  } else {
    lines.value = lines.value.filter(l => !(isPersonalLine(l) && String(l.subcategoria || '').toUpperCase().includes('PREVENCIONISTA')))
    if (Array.isArray(especialistasTerreno.value)) {
      especialistasTerreno.value = especialistasTerreno.value.filter(e => e.cargo !== 'Prevencionista de Riesgos' || e.id_user)
    }
  }
})

watch(lines, (newLines) => {
  if (isHydrating.value) return
  const hasRigger = newLines.some(l => isPersonalLine(l) && String(l.subcategoria || '').toUpperCase().includes('RIGGER'))
  if (hasRigger && !opportunity.value.requiere_rigger) {
    opportunity.value.requiere_rigger = true
  }
  const hasPrev = newLines.some(l => isPersonalLine(l) && String(l.subcategoria || '').toUpperCase().includes('PREVENCIONISTA'))
  if (hasPrev && !opportunity.value.requiere_prevencionista) {
    opportunity.value.requiere_prevencionista = true
  }
}, { deep: true })

watch(
  [opportunity, antecedentes, lines, siteVisit, comercial],
  () => {
    if (isHydrating.value) return
    // Si el proyecto ya superó preventa (estado >= 3), la cotización es de solo lectura y no debe marcar dirty
    if (Number(estadoDbActual.value || 1) >= 3) return
    isDirty.value = true
  },
  { deep: true }
)

const hayCambiosSinGuardar = computed(() => {
  if (isHydrating.value) return false
  const st = Number(estadoDbActual.value || 1)
  // En preventa comercial (estados 1 y 2): manda isDirty comercial
  if (st < 3) return isDirty.value
  // En asignación y patio (estados 4 y 5): solo manda si se modificaron recursos de asignación
  if (st === 4 || st === 5) return isDirtyAsignacion.value
  // En validación (3) o ejecución / faena / reports (6, 7, 8): nunca bloquea salida
  return false
})

const handleBeforeUnload = (e) => {
  if (hayCambiosSinGuardar.value) {
    e.preventDefault()
    e.returnValue = '' // Requerido por Chrome para mostrar el diálogo estándar
  }
}

onBeforeRouteLeave(async (to, from, next) => {
  if (hayCambiosSinGuardar.value) {
    const st = Number(estadoDbActual.value || 1)
    if ((st === 4 || st === 5) && isDirtyAsignacion.value) {
      const guardar = window.confirm('Tienes modificaciones de asignación pendientes.\n\n¿Deseas GUARDAR los cambios antes de salir?\n\n• [Aceptar]: Guardar cambios y salir\n• [Cancelar]: Salir sin guardar')
      if (guardar) {
        await guardarCambiosAsignacion()
      }
      next()
      return
    }
    const answer = window.confirm('Tienes cambios sin guardar. ¿Estás seguro que deseas salir y perder tu progreso?')
    if (answer) {
      next()
    } else {
      next(false)
    }
  } else {
    next()
  }
})

const handleCancelar = async () => {
  const volver = () => {
    emit('close')
    if (router) {
      router.push({ name: 'torre' })
    }
  }

  if (hayCambiosSinGuardar.value) {
    const st = Number(estadoDbActual.value || 1)
    if ((st === 4 || st === 5) && isDirtyAsignacion.value) {
      const guardar = window.confirm('Tienes modificaciones de asignación pendientes.\n\n¿Deseas GUARDAR los cambios antes de volver al Kanban?\n\n• [Aceptar]: Guardar cambios y volver\n• [Cancelar]: Volver sin guardar')
      if (guardar) {
        await guardarCambiosAsignacion()
      }
      volver()
      return
    }
    if (window.confirm('Tienes cambios sin guardar. ¿Estás seguro que deseas volver al Kanban y perder tu progreso?')) {
      volver()
    }
  } else {
    volver()
  }
}

const cargarDatosCotizacion = async () => {
  isHydrating.value = true
  isDirty.value = false
  let targetId = props.proyectoId || route?.query?.id_proyecto || route?.query?.id
  if (typeof targetId === 'object' && targetId !== null) {
    targetId = targetId.id_proyecto || targetId.id || targetId.id_cotizacion
  }
  if (!targetId && currentProyectoId.value) {
    targetId = currentProyectoId.value
  }
  if (targetId) {
    try {
      const { data } = await apiAxios.get(`/proyectos/${targetId}`)
      const p = data.proyecto
      if (p) {
        currentProyectoId.value = p.id_proyecto

        // Mapear columnas reales a los refs del formulario
        opportunity.value.descripcion           = p.objetivo_proyecto || ''
        opportunity.value.fecha_tentativa       = p.fecha_plan_ini ? p.fecha_plan_ini.split('T')[0] : ''
        opportunity.value.id_empresa_emisora    = String(p.id_empresa || '9')
        opportunity.value.id_proyecto_estado    = p.id_proyecto_estado
        const crmInit = (typeof p.json_field === 'object' && p.json_field !== null ? p.json_field : {})?.crm_v1 || {}
        opportunity.value.id_usuario_creacion   = Number(crmInit.id_vendedor || p.id_usuario_creacion || p.id_user_creacion || (() => {
          const u = JSON.parse(localStorage.getItem('user') || '{}')
          return u.id_user || u.id || 1
        })())
        if (parseInt(p.id_proyecto_estado) >= 3) {
          topTab.value = 'operaciones'
        } else {
          topTab.value = 'comercial'
        }
        if (route?.query?.subtab || props?.initialSubTab) {
          topTab.value = 'operaciones'
          operacionesSubTab.value = route?.query?.subtab || props?.initialSubTab
        }
        if (route?.query?.paso) {
          pasoCierreActivo.value = route.query.paso
        }

        if (p.codi_proyecto) {
          antecedentes.value.identificador_formal = p.codi_proyecto
        }

        // Mapear json_field de forma segura (admite String JSON y Object JSONB)
        let jsonField = p.json_field
        if (typeof jsonField === 'string') {
          try { jsonField = JSON.parse(jsonField) } catch(e) { jsonField = {} }
        }
        opportunity.value.json_field = jsonField || {}
        opportunity.value.es_interno = Boolean(p.es_interno || jsonField?.crm_v1?.es_requerimiento_interno)
        opportunity.value.estado_vb_gerencia = p.estado_vb_gerencia || jsonField?.crm_v1?.aprobacion_gerencia?.estado || 'NO_REQUERIDO'
        opportunity.value.observacion_vb_gerencia = p.observacion_vb_gerencia || jsonField?.crm_v1?.aprobacion_gerencia?.observacion || ''
        opportunity.value.aprobacion_gerencia = jsonField?.crm_v1?.aprobacion_gerencia || null

        // Mapear json_field.crm_v1
        const crm = jsonField?.crm_v1
        if (crm) {
          antecedentes.value.identificador = crm.n_licitacion || (p.codi_proyecto && !p.codi_proyecto.startsWith('COT-') && !['GSP','BMQ','LDS','RYL'].some(pref => p.codi_proyecto.startsWith(pref)) ? p.codi_proyecto : '')
          opportunity.value.prioridad             = crm.prioridad || 'normal'
          opportunity.value.familia_servicio      = crm.familia_servicio || 'Grúas Telescópicas'
          opportunity.value.contacto_nombre       = crm.contacto_nombre || ''
          opportunity.value.contacto_telefono     = crm.contacto_telefono || ''
          opportunity.value.contacto_correo       = crm.contacto_correo || crm.contacto_email || ''
          opportunity.value.vendedor_nombre       = crm.vendedor_nombre || crm.vendedor || crm.usuario_creacion || p.creador_nombre || ''
          opportunity.value.vendedor_email        = crm.vendedor_email || ''
          opportunity.value.vendedor_telefono     = crm.vendedor_telefono || ''
          if (crm.id_vendedor) {
            opportunity.value.id_usuario_creacion = Number(crm.id_vendedor)
          }
          opportunity.value.contacto_obj          = crm.contacto_obj || null
          opportunity.value.tipo_pago             = crm.tipo_pago || 'transferencia'
          opportunity.value.requiere_oc_hes       = crm.requiere_oc_hes !== undefined ? crm.requiere_oc_hes : null
          opportunity.value.requiere_acreditacion = crm.requiere_acreditacion !== undefined ? crm.requiere_acreditacion : null
          opportunity.value.distancia_km          = crm.distancia_km !== undefined ? crm.distancia_km : (crm.incluye_flete ? 35 : null)
          opportunity.value.lleva_contrapeso      = crm.lleva_contrapeso !== undefined ? !!crm.lleva_contrapeso : false
          opportunity.value.tipo_caso             = (crm.tipo_caso !== undefined && crm.tipo_caso !== null) ? Number(crm.tipo_caso) : null
          opportunity.value.requiere_rigger       = crm.requiere_rigger !== undefined ? crm.requiere_rigger : null
          opportunity.value.requiere_prevencionista = crm.requiere_prevencionista !== undefined ? crm.requiere_prevencionista : null
          opportunity.value.cliente_pone_combustible = crm.cliente_pone_combustible !== undefined ? crm.cliente_pone_combustible : null
          opportunity.value.motivo_reverso_verificacion = crm.motivo_reverso_verificacion || ''
          opportunity.value.fecha_reverso_verificacion = crm.fecha_reverso_verificacion || ''
          opportunity.value.usuario_reverso_verificacion = crm.usuario_reverso_verificacion || null
          const estadoDbCrm = parseInt(p.id_proyecto_estado) || 1
          const confirmadoCrm = jsonField?.ejecucion_v1?.regimen_operacional_confirmado === true || crm.regimen_operacional_confirmado === true || estadoDbCrm >= 4
          operacionesAssignment.value.regimen_operacional_confirmado = confirmadoCrm
          operacionesAssignment.value.regimen_operacional = confirmadoCrm
            ? (jsonField?.ejecucion_v1?.regimen_operacional || crm.regimen_operacional || '')
            : ''
          let adocs = crm.acreditacion_docs;
          if (Array.isArray(adocs)) {
            opportunity.value.acreditacion_docs = { empresa: adocs, equipos: [], personas: [] };
          } else if (adocs && typeof adocs === 'object') {
            opportunity.value.acreditacion_docs = { 
              empresa: adocs.empresa || [], 
              equipos: adocs.equipos || [], 
              personas: adocs.personas || [] 
            };
          } else if (typeof adocs === 'string' && adocs.trim() !== '') {
            opportunity.value.acreditacion_docs = { empresa: [adocs], equipos: [], personas: [] };
          } else {
            opportunity.value.acreditacion_docs = { empresa: [], equipos: [], personas: [] };
          }
          antecedentes.value.tipo_proceso         = crm.tipo_proceso || 'Licitación Privada'
          antecedentes.value.archivos             = crm.archivos_licitacion || []
          if (crm.lineas_servicio?.length) {
            // REQ-1104: Filtrar cualquier línea fantasma heredada de PERSONAL CERTIFICADO / RIGGER con valor <= 0
            const lineasLimpias = crm.lineas_servicio.filter(l => {
              const tipoStr = String(l.tipo || l.categoria || '').toUpperCase()
              const subStr = String(l.subcategoria || '').toUpperCase()
              const descStr = String(l.descripcion || '').toUpperCase()
              const isRigger = (isPersonalLine(l) || tipoStr.includes('PERSONAL')) &&
                (subStr.includes('RIGGER') || descStr.includes('RIGGER'))
              const val = Number(l.valorUnitario !== undefined ? l.valorUnitario : (l.valor_unitario !== undefined ? l.valor_unitario : l.precio_unitario)) || 0
              if (isRigger && val <= 0) {
                opportunity.value.requiere_rigger = true
                return false
              }
              return true
            })
            lines.value = lineasLimpias.map(l => {
              const {
                equipo_asignado_id: _discardEq,
                operador_asignado_id: _discardOp,
                turnos_operadores: _discardTurnos,
                rigger_asignado_id: _discardRig,
                ...cleanL
              } = l
              let mappedUnidad = cleanL.unidad
              let pisoMin = Number(cleanL.pisoMinimo) || 0
              let mappedTipo = cleanL.tipo || ''
              const norm = String(mappedTipo).normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toUpperCase()
              if (norm === 'EQUIPO (GRUA)' || norm === 'GRUA' || norm === 'GRUAS TELESCOPICAS' || norm === 'GRUA TELESCOPICA' || norm === 'GRÚAS TELESCÓPICAS' || norm === 'GRÚA TELESCÓPICA') {
                mappedTipo = 'GRUAS TELESCOPICAS'
              } else if (norm === 'CAMION PLUMA' || norm === 'CAMIONES PLUMA' || norm === 'CAMION' || norm === 'CAMIONES') {
                mappedTipo = 'CAMIONES'
              } else if (norm === 'GRUA HORQUILLA' || norm === 'GRUAS HORQUILLA') {
                mappedTipo = 'GRUA HORQUILLA'
              } else if (norm === 'MANIPULADOR TELESCOPICO' || norm === 'MANIPULADORES TELESCOPICOS') {
                mappedTipo = 'MANIPULADOR TELESCOPICO'
              } else if (norm === 'VEHICULO LIVIANO' || norm === 'VEHICULOS LIVIANOS' || norm === 'CAMIONETA') {
                mappedTipo = 'VEHICULOS LIVIANOS'
              } else if (norm === 'PLATAFORMA' || norm === 'PLATAFORMAS') {
                mappedTipo = 'PLATAFORMAS'
              } else if (norm === 'TRASLADO' || norm === 'TRASLADOS' || norm === 'FLETE' || norm === 'FLETES') {
                mappedTipo = 'TRASLADOS'
              } else if (norm === 'ACCESORIO' || norm === 'ACCESORIOS') {
                mappedTipo = 'ACCESORIOS'
              } else if (norm.includes('PERSONAL') || norm.includes('RIGGER')) {
                mappedTipo = 'PERSONAL CERTIFICADO'
              } else if (norm === 'OTROS' || norm === 'OTRO') {
                mappedTipo = 'OTROS'
              }

              if (mappedUnidad === 'Horas' || mappedUnidad === 'Diario' || mappedUnidad === 'Jornada' || mappedUnidad === 'Horas Diarias Minimas') {
                mappedUnidad = 'Horas Diarias Minimas'
                let dias = Number(cleanL.cantidad_dias || cleanL.cantidad) || 1
                let horas = Number(cleanL.cantidad_horas || cleanL.pisoMinimo) || 8
                return {
                  ...cleanL,
                  equipo_asignado_id: '',
                  operador_asignado_id: '',
                  rigger_asignado_id: '',
                  turnos_operadores: [],
                  tipo: mappedTipo,
                  unidad: mappedUnidad,
                  cantidad_dias: dias,
                  cantidad_horas: horas,
                  cantidad: dias,
                  pisoMinimo: horas,
                  valorUnitario: Number(cleanL.valor_unitario !== undefined ? cleanL.valor_unitario : cleanL.valorUnitario) || 0,
                  valor_unitario: Number(cleanL.valor_unitario !== undefined ? cleanL.valor_unitario : cleanL.valorUnitario) || 0
                }
              } else if (mappedUnidad === 'Mensual' || mappedUnidad === 'Horas Mensuales Minimas' || mappedUnidad === 'Horas Mes Minimas') {
                mappedUnidad = 'Horas Mes Minimas'
                let meses = Number(cleanL.cantidad_meses || cleanL.cantidad) || 1
                let horas = Number(cleanL.cantidad_horas || cleanL.pisoMinimo) || 180
                return {
                  ...cleanL,
                  equipo_asignado_id: '',
                  operador_asignado_id: '',
                  rigger_asignado_id: '',
                  turnos_operadores: [],
                  tipo: mappedTipo,
                  unidad: mappedUnidad,
                  cantidad_meses: meses,
                  cantidad_horas: horas,
                  cantidad: meses,
                  pisoMinimo: horas,
                  valorUnitario: Number(cleanL.valor_unitario !== undefined ? cleanL.valor_unitario : cleanL.valorUnitario) || 0,
                  valor_unitario: Number(cleanL.valor_unitario !== undefined ? cleanL.valor_unitario : cleanL.valorUnitario) || 0
                }
              } else if (mappedUnidad === 'Flete' || mappedUnidad === 'Viaje' || mappedUnidad === 'Traslados' || mappedUnidad === 'Traslado' || (typeof mappedUnidad === 'string' && mappedUnidad.toUpperCase().includes('TRASLADO'))) {
                if (typeof mappedUnidad === 'string' && mappedUnidad.toUpperCase().includes('IDA/VUELTA')) {
                  mappedUnidad = 'TRASLADO IDA/VUELTA'
                } else if (typeof mappedUnidad === 'string' && mappedUnidad.toUpperCase().includes('RETORNO')) {
                  mappedUnidad = 'TRASLADO RETORNO'
                } else if (typeof mappedUnidad === 'string' && mappedUnidad.toUpperCase().includes('IDA')) {
                  mappedUnidad = 'TRASLADO IDA'
                } else {
                  mappedUnidad = 'TRASLADO IDA/VUELTA'
                }
                return {
                  ...cleanL,
                  equipo_asignado_id: '',
                  operador_asignado_id: '',
                  rigger_asignado_id: '',
                  turnos_operadores: [],
                  tipo: mappedTipo,
                  unidad: mappedUnidad,
                  cantidad: 1,
                  cantidad_dias: null,
                  cantidad_meses: null,
                  cantidad_horas: null,
                  pisoMinimo: 0,
                  valorUnitario: Number(cleanL.valor_unitario !== undefined ? cleanL.valor_unitario : cleanL.valorUnitario) || 0,
                  valor_unitario: Number(cleanL.valor_unitario !== undefined ? cleanL.valor_unitario : cleanL.valorUnitario) || 0
                }
              } else {
                mappedUnidad = 'Valor Fijo'
                return {
                  ...cleanL,
                  equipo_asignado_id: '',
                  operador_asignado_id: '',
                  rigger_asignado_id: '',
                  turnos_operadores: [],
                  tipo: mappedTipo,
                  unidad: mappedUnidad,
                  cantidad: 1,
                  cantidad_dias: null,
                  cantidad_meses: null,
                  cantidad_horas: null,
                  pisoMinimo: 0,
                  valorUnitario: Number(cleanL.valor_unitario !== undefined ? cleanL.valor_unitario : cleanL.valorUnitario) || 0,
                  valor_unitario: Number(cleanL.valor_unitario !== undefined ? cleanL.valor_unitario : cleanL.valorUnitario) || 0
                }
              }
            })
          } else {
            lines.value = []
          }

          if (Array.isArray(crm.servicios) && crm.servicios.length > 0) {
            serviciosArbol.value = JSON.parse(JSON.stringify(crm.servicios))
            modoEstructurador.value = 'arbol'
          } else {
            serviciosArbol.value = []
            modoEstructurador.value = 'clasico'
          }
          
          if (crm.cotizaciones_historicas) cotizaciones_historicas.value = [...crm.cotizaciones_historicas].sort((a, b) => b.version - a.version)
          ordenesCompra.value = Array.isArray(crm.ordenes_compra) ? [...crm.ordenes_compra] : []
          
          siteVisit.value.obra_nombre = crm.obra_nombre || ''
          siteVisit.value.obra_direccion = crm.obra_direccion || p.observacion_proyecto || ''
          siteVisit.value.obra_ciudad = crm.obra_ciudad || ''
          siteVisit.value.tipo_carga = crm.tipo_carga || ''
          const descComercialUnificada = crm.descripcion || crm.detalle_servicio || p.objetivo_proyecto || p.observacion_proyecto || ''
          opportunity.value.descripcion = descComercialUnificada
          siteVisit.value.detalle_servicio = descComercialUnificada
          siteVisit.value.peso_carga = crm.peso_carga || ''
          siteVisit.value.volumen_carga = crm.volumen_carga || ''
          if (crm.dimensiones) {
            siteVisit.value.dimensiones = {
              largo: crm.dimensiones.largo !== undefined ? crm.dimensiones.largo : null,
              ancho: crm.dimensiones.ancho !== undefined ? crm.dimensiones.ancho : null,
              alto: crm.dimensiones.alto !== undefined ? crm.dimensiones.alto : null,
              volumen_m3: crm.dimensiones.volumen_m3 !== undefined ? crm.dimensiones.volumen_m3 : null
            }
          }
          siteVisit.value.radios_trabajo = crm.radios_trabajo || ''
          siteVisit.value.alturas_trabajo = crm.alturas_trabajo || ''
          siteVisit.value.visita_terreno = crm.visita_terreno || false
          siteVisit.value.fecha_hora_inicio = crm.fecha_hora_inicio || ''
          siteVisit.value.fecha_hora_termino = crm.fecha_hora_termino || ''
          siteVisit.value.contacto_terreno_nombre = crm.contacto_terreno_nombre || crm.contacto_visita || ''
          siteVisit.value.contacto_terreno_telefono = crm.contacto_terreno_telefono || crm.telefono_contacto_visita || ''
          siteVisit.value.contacto_terreno_email = crm.contacto_terreno_email || crm.correo_contacto_visita || ''
          siteVisit.value.contacto_visita = siteVisit.value.contacto_terreno_nombre
          siteVisit.value.telefono_contacto_visita = siteVisit.value.contacto_terreno_telefono
          siteVisit.value.correo_contacto_visita = siteVisit.value.contacto_terreno_email
          siteVisit.value.fecha_visita_plan = crm.fecha_visita_plan || crm.fecha_visita || (crm.fecha_programada ? crm.fecha_programada.split('T')[0] : '') || ''
          siteVisit.value.hora_visita_plan = crm.hora_visita_plan || crm.hora_visita || (crm.fecha_programada && crm.fecha_programada.includes('T') ? crm.fecha_programada.split('T')[1].substring(0, 5) : '') || ''
          
          if (crm.coordenadas_mapa) {
            siteVisit.value.lat = crm.coordenadas_mapa.lat
            siteVisit.value.lng = crm.coordenadas_mapa.lng
          }
          
          if (crm.condiciones_pdf && crm.condiciones_pdf.trim() !== '') {
            comercial.value.condiciones_texto_pdf = crm.condiciones_pdf
          } else {
            comercial.value.condiciones_texto_pdf = construirAcuerdosComercialesTexto()
          }
          comercial.value.validez_dias = crm.validez_dias !== undefined && crm.validez_dias !== null ? Number(crm.validez_dias) : 5
          comercial.value.moneda = crm.moneda || 'CLP'
          const rawCondicion = String(
            crm.condicion_servicio ||
            crm.snapshot_comercial?.condicion_servicio ||
            crm.cotizaciones_historicas?.[0]?.condicion_servicio ||
            ''
          ).trim().toLowerCase()
          if (rawCondicion.startsWith('prog')) {
            comercial.value.condicion_servicio = 'programado'
          } else if (rawCondicion.startsWith('disp')) {
            comercial.value.condicion_servicio = 'disponibilidad'
          } else {
            comercial.value.condicion_servicio = ''
          }

          const normPension = (val) => (val === 'CLIENTE' || val === 'SAN_PABLO') ? val : ''
          if (crm.pensiones) {
            const dVal = normPension(crm.pensiones.desayuno_costeado)
            const aVal = normPension(crm.pensiones.almuerzo_costeado)
            const cVal = normPension(crm.pensiones.cena_costeado)
            const alimExp = normPension(crm.pensiones.alimentacion_costeado)
            const tieneComidasDiferenciadasLegacy = Boolean(dVal || aVal || cVal) && !alimExp && crm.pensiones.formato_viaticos !== 'V2_3_INDICADORES' && (dVal !== aVal || aVal !== cVal)
            const alimResuelto = alimExp || aVal || dVal || cVal || ''
            comercial.value.pensiones = {
              formato_viaticos: crm.pensiones.formato_viaticos || (tieneComidasDiferenciadasLegacy ? 'V1_5_ITEMS' : 'V2_3_INDICADORES'),
              traslado_costeado: normPension(crm.pensiones.traslado_costeado),
              traslado_monto: crm.pensiones.traslado_monto || 0,
              alimentacion_costeado: alimResuelto,
              alimentacion_monto: crm.pensiones.alimentacion_monto || crm.pensiones.almuerzo_monto || 0,
              alojamiento_costeado: normPension(crm.pensiones.alojamiento_costeado),
              alojamiento_monto: crm.pensiones.alojamiento_monto || 0,
              desayuno_costeado: dVal || alimResuelto,
              desayuno_monto: crm.pensiones.desayuno_monto || 0,
              almuerzo_costeado: aVal || alimResuelto,
              almuerzo_monto: crm.pensiones.almuerzo_monto || crm.pensiones.alimentacion_monto || 0,
              cena_costeado: cVal || alimResuelto,
              cena_monto: crm.pensiones.cena_monto || 0
            }
          } else {
            comercial.value.pensiones = {
              formato_viaticos: 'V2_3_INDICADORES',
              traslado_costeado: '',
              traslado_monto: 0,
              alimentacion_costeado: '',
              alimentacion_monto: 0,
              alojamiento_costeado: '',
              alojamiento_monto: 0,
              desayuno_costeado: '',
              desayuno_monto: 0,
              almuerzo_costeado: '',
              almuerzo_monto: 0,
              cena_costeado: '',
              cena_monto: 0
            }
          }
          const ctrCandidatos = [jsonField?.contrato_arriendo, crm?.contrato_arriendo, crm?.contrato].filter(Boolean)
          const ctrFirmado = ctrCandidatos.find(c => c.estado === 'FIRMADO_DIGITAL' || c.estado === 'FIRMADO_FISICO')
          const ctrEnviado = ctrCandidatos.find(c => c.estado === 'ENVIADO_FES')
          const ctrMejor = ctrFirmado || ctrEnviado || ctrCandidatos[0] || null
          if (ctrMejor) {
            contratoData.value = {
              ...contratoData.value,
              ...ctrMejor,
              url_publica_firma: ctrMejor.url_publica_firma || ctrMejor.url_firma || contratoData.value.url_publica_firma || '',
              url_pdf_firmado: ctrMejor.url_pdf_firmado || ctrMejor.firma_digital?.url_pdf_firmado || '',
              url_pdf: ctrMejor.url_pdf_firmado || ctrMejor.url_pdf || ''
            }
          }
          if (!contratoData.value.id_empresa_arrendador) {
            contratoData.value.id_empresa_arrendador = Number(ctrMejor?.id_empresa_arrendador || p.id_empresa || opportunity.value.id_empresa_emisora || 11)
          }
          if (crm.snapshot_comercial && Object.keys(crm.snapshot_comercial).length > 0) {
            snapshotComercial.value = JSON.parse(JSON.stringify(crm.snapshot_comercial))
            if (!snapshotComercial.value.condicion_servicio && comercial.value.condicion_servicio) {
              snapshotComercial.value.condicion_servicio = comercial.value.condicion_servicio
            }
            if (!snapshotComercial.value.pensiones && comercial.value.pensiones) {
              snapshotComercial.value.pensiones = { ...comercial.value.pensiones }
            }
            // Si el snapshot guardado tenía menos líneas que las líneas de servicio cotizadas en preventa, reconciliar
            if (Array.isArray(lines.value) && (!Array.isArray(snapshotComercial.value.lines) || snapshotComercial.value.lines.length < lines.value.length)) {
              snapshotComercial.value.lines = JSON.parse(JSON.stringify(lines.value))
            }
          } else {
            snapshotComercial.value = JSON.parse(JSON.stringify({
              peso_carga: siteVisit.value.peso_carga || '',
              volumen_carga: siteVisit.value.volumen_carga || '',
              radios_trabajo: siteVisit.value.radios_trabajo || '',
              alturas_trabajo: siteVisit.value.alturas_trabajo || '',
              tipo_carga: siteVisit.value.tipo_carga || '',
              detalle_servicio: siteVisit.value.detalle_servicio || '',
              obra_nombre: siteVisit.value.obra_nombre || '',
              obra_direccion: siteVisit.value.obra_direccion || '',
              obra_ciudad: siteVisit.value.obra_ciudad || '',
              lines: JSON.parse(JSON.stringify(lines.value)),
              equipo_descripcion: lines.value[0]?.descripcion || '',
              equipo_cantidad: lines.value[0]?.cantidad || 1,
              equipo_valor: lines.value[0]?.valorUnitario || 0,
              condicion_servicio: comercial.value.condicion_servicio || '',
              pensiones: { ...comercial.value.pensiones }
            }))
          }
        }

        // Mapear json_field.ejecucion_v1 si existe
        const ejecucion = jsonField?.ejecucion_v1 || {}
        rawEjecucionJson.value = { ...ejecucion }
        
        const estadoDb = parseInt(p.id_proyecto_estado) || 1
        
        if (estadoDb >= 3) {
          topTab.value = 'operaciones'
          
          if (estadoDb === ESTADOS_DB.VALIDACION_DIFF) {
            operacionesSubTab.value = route?.query?.subtab || props?.initialSubTab || 'validacion'
            requerimientoAprobado.value = false
            asignacionConfirmada.value = false
          } else if (estadoDb === ESTADOS_DB.ASIGNACION_RECURSOS) {
            requerimientoAprobado.value = true
            asignacionConfirmada.value = false
            operacionesSubTab.value = route?.query?.subtab || props?.initialSubTab || 'asignacion'
          } else if (estadoDb >= ESTADOS_DB.PREPARACION_PATIO) {
            requerimientoAprobado.value = true
            asignacionConfirmada.value = true
            operacionesSubTab.value = route?.query?.subtab || props?.initialSubTab || (estadoDb >= 5 ? (ejecucion.subtab_actual_view || 'reports') : 'preparacion_salida')
            if (operacionesSubTab.value === 'reports' || estadoDb >= 5) {
              cargarReportsProyecto(targetId)
            }
            if (operacionesSubTab.value === 'liquidacion' || estadoDb >= 5) {
              cargarResumenEDP(targetId)
            }
          }
        } else {
          topTab.value = 'comercial'
          requerimientoAprobado.value = false
          asignacionConfirmada.value = false
        }

          if (ejecucion.observaciones) {
            operacionesAssignment.value.observaciones_operaciones = ejecucion.observaciones
          }
          const confirmadoOp = ejecucion.regimen_operacional_confirmado === true || jsonField?.crm_v1?.regimen_operacional_confirmado === true || estadoDb >= 4
          operacionesAssignment.value.regimen_operacional_confirmado = confirmadoOp
          operacionesAssignment.value.regimen_operacional = confirmadoOp
            ? (ejecucion.regimen_operacional || jsonField?.crm_v1?.regimen_operacional || (estadoDb >= 4 ? (Number(opportunity.value.distancia_km || 0) > 30 ? 'RURAL' : 'URBANO') : ''))
            : ''

          // Sincronizar fechas planificadas desde ejecucion_v1 con fallback directo a Comercial
          const { iniFecha: comIniFecha, iniHora: comIniHora, finFecha: comFinFecha, finHora: comFinHora } = obtenerFechasComercialesDefecto()
          operacionesAssignment.value.fecha_salida_plan = ejecucion.fecha_salida_plan || comIniFecha || new Date().toISOString().substring(0, 10)
          operacionesAssignment.value.hora_salida_plan = ejecucion.hora_salida_plan || comIniHora || '08:00'
          operacionesAssignment.value.hora_llegada_plan = ejecucion.hora_llegada_plan || '09:30'
          operacionesAssignment.value.fecha_fin_plan = ejecucion.fecha_fin_plan || comFinFecha || operacionesAssignment.value.fecha_salida_plan
          operacionesAssignment.value.hora_fin_plan = ejecucion.hora_fin_plan || comFinHora || '18:00'

          // NOTA: La asignación de flota (equipos principales, auxiliares) y dotación (operadores, riggers, choferes)
          // se realiza exclusivamente de forma relacional en el Paso 3 (GET /asignaciones/resumen), prescindiendo de JSON.

          // 2. Restaurar Especialistas de Terreno (priorizando ejecucion.especialistas_terreno)
          // REQ-1090: Cuando la OT es exclusivamente de Personal Certificado sin grúa (linesEquiposPrincipales.length === 0),
          // el Rigger se gestiona directamente en Sección 3 (especialistasTerreno).
          const esServicioSoloPersonal = (linesEquiposPrincipales.value || []).length === 0
          const savedRiggerId = (
            (Array.isArray(ejecucion.especialistas_terreno) && ejecucion.especialistas_terreno.find(e => (e.cargo || '').toLowerCase().includes('rigger') && e.id_user && e.id_user !== 'RIG-201')?.id_user) ||
            (Array.isArray(ejecucion.tripulacion_asignada) && ejecucion.tripulacion_asignada.find(t => (t.cargo || '').toLowerCase().includes('rigger') && t.id_user && t.id_user !== 'RIG-201')?.id_user) ||
            (ejecucion.rigger_id && ejecucion.rigger_id !== 'RIG-201' ? ejecucion.rigger_id : '') ||
            ''
          )
          especialistasTerreno.value = []
          const reqPrev = opportunity.value.requiere_prevencionista === true ||
            (linesPersonalValidas.value || []).some(lp => {
              const d = (lp.descripcion || lp.subcategoria || '').toLowerCase()
              return d.includes('prevencion') || d.includes('apr') || d.includes('seguridad')
            })

          if (Array.isArray(ejecucion.especialistas_terreno) && ejecucion.especialistas_terreno.length > 0) {
            especialistasTerreno.value = ejecucion.especialistas_terreno
              .filter(esp => {
                const c = (esp.cargo || '').toLowerCase()
                // Si hay grúa principal, el Rigger se gestiona arriba en Sección 1; si es servicio Solo Personal, en Sección 3
                if (c.includes('rigger')) return esServicioSoloPersonal
                // Prevencionista solo si la cotización lo exige formalmente (con o sin usuario previo)
                if (c.includes('prevencion') || c.includes('apr') || c.includes('seguridad')) return reqPrev
                return true
              })
              .map(esp => ({
                id_user: esp.id_user || ((esp.cargo || '').toLowerCase().includes('rigger') ? savedRiggerId : ''),
                cargo: esp.cargo || 'Especialista',
                requerimiento: esp.requerimiento || '',
                is_linea_base: esp.is_linea_base === true,
                semaforo: esp.semaforo || 'GREEN',
                fecha_plan_ini: esp.fecha_plan_ini || ejecucion.fecha_salida_plan || '',
                fecha_plan_fin: esp.fecha_plan_fin || ejecucion.fecha_fin_plan || ''
              }))
          } else if (Array.isArray(ejecucion.tripulacion_asignada) && ejecucion.tripulacion_asignada.length > 0) {
            const trip = ejecucion.tripulacion_asignada
            const espList = trip.filter(t => {
              const c = (t.cargo || '').toLowerCase()
              if (c.includes('operador') || c.includes('chofer') || c.includes('escolta')) return false
              if (c.includes('rigger')) return esServicioSoloPersonal
              if (c.includes('prevencion') || c.includes('apr') || c.includes('seguridad')) return reqPrev
              return true
            })
            if (espList.length > 0) {
              especialistasTerreno.value = espList.map(esp => ({
                id_user: esp.id_user || ((esp.cargo || '').toLowerCase().includes('rigger') ? savedRiggerId : ''),
                cargo: esp.cargo || 'Especialista',
                requerimiento: esp.requerimiento || '',
                is_linea_base: esp.is_linea_base === true,
                semaforo: esp.semaforo || 'GREEN',
                fecha_plan_ini: esp.fecha_plan_ini || ejecucion.fecha_salida_plan || '',
                fecha_plan_fin: esp.fecha_plan_fin || ejecucion.fecha_fin_plan || ''
              }))
            }
          }

          // Sincronizar requerimientos de personal cotizados comercialmente
          if (linesPersonalValidas.value && linesPersonalValidas.value.length > 0) {
            linesPersonalValidas.value.forEach(lp => {
              const desc = (lp.descripcion || lp.subcategoria || '').toLowerCase()
              let cargoDetectado = ''
              if ((desc.includes('prevencion') || desc.includes('apr') || desc.includes('seguridad')) && reqPrev) {
                cargoDetectado = 'Prevencionista de Riesgos'
              } else if (desc.includes('supervisor')) {
                cargoDetectado = 'Supervisor Faena'
              } else if (desc.includes('maniobrista')) {
                cargoDetectado = 'Maniobrista'
              } else if (esServicioSoloPersonal && desc.includes('rigger')) {
                cargoDetectado = 'Rigger'
              }

              if (!cargoDetectado) return

              const matchReq = especialistasTerreno.value.find(t => t.cargo === cargoDetectado || t.requerimiento === (lp.descripcion || lp.subcategoria))
              if (!matchReq) {
                especialistasTerreno.value.push({
                  id_user: cargoDetectado === 'Rigger' ? savedRiggerId : '',
                  cargo: cargoDetectado,
                  requerimiento: lp.descripcion || lp.subcategoria || cargoDetectado,
                  semaforo: 'GREEN',
                  is_linea_base: true,
                  fecha_plan_ini: operacionesAssignment.value.fecha_salida_plan || '',
                  fecha_plan_fin: operacionesAssignment.value.fecha_fin_plan || ''
                })
              } else {
                if (cargoDetectado === 'Rigger' && !matchReq.id_user && savedRiggerId) {
                  matchReq.id_user = savedRiggerId
                }
                if (!matchReq.requerimiento) {
                  matchReq.requerimiento = lp.descripcion || lp.subcategoria
                }
                matchReq.is_linea_base = true
              }
            })
          }

          if (esServicioSoloPersonal && opportunity.value.requiere_rigger && !especialistasTerreno.value.some(t => (t.cargo || '').toLowerCase().includes('rigger'))) {
            especialistasTerreno.value.push({
              id_user: savedRiggerId,
              cargo: 'Rigger',
              requerimiento: 'Servicio de Rigger Certificado',
              semaforo: 'GREEN',
              is_linea_base: true,
              fecha_plan_ini: operacionesAssignment.value.fecha_salida_plan || '',
              fecha_plan_fin: operacionesAssignment.value.fecha_fin_plan || ''
            })
          }
          if (ejecucion.equipos_extra && Array.isArray(ejecucion.equipos_extra)) {
            const trip = Array.isArray(ejecucion.tripulacion_asignada) ? ejecucion.tripulacion_asignada : []
            operacionesAssignment.value.equipos_extra = ejecucion.equipos_extra.map((item, idx) => {
              const eqId = (typeof item === 'object' && item !== null) ? (item.id_equipo || '') : String(item || '')
              let choferId = (typeof item === 'object' && item !== null) ? (item.chofer_id || '') : ''
              if (!choferId && eqId) {
                const chMatch = trip.find(t => t.equipo_asignado_id === eqId)
                if (chMatch) choferId = chMatch.id_user || ''
              }
              const rol = (typeof item === 'object' && item !== null && item.rol) ? item.rol : (idx === 0 ? 'Cama Baja #1' : `Escolta / Apoyo #${idx + 1}`)
              const tipo = (typeof item === 'object' && item !== null && item.tipo) ? item.tipo : 'TRASLADOS'
              const subcat = (typeof item === 'object' && item !== null && item.subcategoria) ? item.subcategoria : 'CAMA BAJA'
              const isBase = (typeof item === 'object' && item !== null && item.is_linea_base !== undefined) ? item.is_linea_base : false
              const ini = (typeof item === 'object' && item !== null && item.fecha_plan_ini) ? item.fecha_plan_ini : (ejecucion.fecha_salida_plan || '')
              const fin = (typeof item === 'object' && item !== null && item.fecha_plan_fin) ? item.fecha_plan_fin : (ejecucion.fecha_fin_plan || '')
              return {
                _uid: item._uid || `ex-${Date.now()}-${idx}`,
                id_item: item.id_item || null,
                tipo,
                subcategoria: subcat,
                id_equipo: eqId,
                chofer_id: choferId,
                rol,
                is_linea_base: isBase,
                fecha_plan_ini: ini,
                fecha_plan_fin: fin
              }
            })
          }
          sincronizarTrasladosComerciales()
          propagarFechasPlanificadas()
          if (linesEquiposPrincipales.value && linesEquiposPrincipales.value.length > 0) {
            linesEquiposPrincipales.value.forEach(l => {
              if (!l.fecha_plan_ini) l.fecha_plan_ini = operacionesAssignment.value.fecha_salida_plan
              if (!l.fecha_plan_fin) l.fecha_plan_fin = operacionesAssignment.value.fecha_fin_plan
            })
          }
          const apData = ejecucion.implementos_survey || ejecucion.aparejos_asignados_json || ejecucion.aparejos
          if (apData && Array.isArray(apData) && apData.length > 0) {
            const tieneDatosReales = apData.some(p => p.requerido || (p.detalle && p.detalle.trim() !== ''))
            if (tieneDatosReales) {
              operacionesAssignment.value.aparejos = apData
              operacionesAssignment.value.implementos_survey = JSON.parse(JSON.stringify(apData))
              operacionesAssignment.value.aparejos_bloqueados_survey = true
            } else {
              operacionesAssignment.value.aparejos_bloqueados_survey = false
              sincronizarAparejosSiAplica()
            }
          } else {
            operacionesAssignment.value.aparejos_bloqueados_survey = false
            sincronizarAparejosSiAplica()
          }
          if (ejecucion.cumplimiento_acreditaciones) {
            operacionesAssignment.value.cumplimiento_acreditaciones = ejecucion.cumplimiento_acreditaciones
            Object.keys(ejecucion.cumplimiento_acreditaciones).forEach(k => {
              if (ejecucion.cumplimiento_acreditaciones[k] === 'OK') {
                docsVinculadosMap.value[k] = { status: 'VINCULADO_REPOSITORIO', file_name: k }
              }
            })
            docsVinculadosMap.value = { ...docsVinculadosMap.value }
          }
          
          if (ejecucion.docs_homologados) {
            opportunity.value.docs_homologados = ejecucion.docs_homologados
            docsVinculadosMap.value = { ...docsVinculadosMap.value, ...ejecucion.docs_homologados }
          }

          if (crm?.docs_homologados) {
            opportunity.value.docs_homologados = { ...opportunity.value.docs_homologados, ...crm.docs_homologados }
            docsVinculadosMap.value = { ...docsVinculadosMap.value, ...crm.docs_homologados }
          }

          if (!opportunity.value.acreditacion_docs || (!opportunity.value.acreditacion_docs.empresa?.length && !opportunity.value.acreditacion_docs.equipos?.length && !opportunity.value.acreditacion_docs.personas?.length)) {
            opportunity.value.acreditacion_docs = {
              empresa: ['Inicio de actividades', 'Carpeta tributaria', 'Certificado cotizaciones', 'Constitución de empresa', 'RIOHS'],
              equipos: ['SOAP', 'Revisión Técnica', 'Certificación Anual Izaje'],
              personas: ['Contrato de trabajo', 'Cédula identidad', 'Licencia conducir']
            }
          }
          
          if (ejecucion.preparacion_salida) {
            preparacionSalidaState.value = { ...preparacionSalidaState.value, ...ejecucion.preparacion_salida }
          }
          if (Array.isArray(ejecucion.ot_versiones)) {
            ot_versiones.value = [...ejecucion.ot_versiones].sort((a, b) => b.version - a.version)
          }
          if (Array.isArray(ejecucion.traza_correos)) {
            trazaCorreosList.value = ejecucion.traza_correos
          }
        }

        // Cargar empresa cliente
        if (p.id_empresa_cliente) {
          try {
            const { data: empresas } = await apiAxios.get('/empresas', {
              params: { id: p.id_empresa_cliente }
            })
            if (empresas.length > 0) {
              selectedClient.value = empresas[0]
              searchQuery.value = empresas[0].razon_social || empresas[0].name_empresa
              opportunity.value.rut_cliente = empresas[0].rut_empresa
            }
          } catch (e) { console.error(e) }
        }
        // 1. Cargar catálogo de flota oficial desde la base de datos
        await cargarListaEquiposMaster()

        // 2. Homologar líneas comerciales en memoria con la flota
        if (Array.isArray(lines.value)) {
          lines.value.forEach(l => {
            if (l.equipo_asignado_id) {
              const eqObj = getEquipoObj(l.equipo_asignado_id)
              if (eqObj) l.equipo_asignado_id = eqObj.id_equipo
            }
          })
        }
        if (operacionesAssignment.value.equipo_id) {
          const eqObj = getEquipoObj(operacionesAssignment.value.equipo_id)
          if (eqObj) operacionesAssignment.value.equipo_id = eqObj.id_equipo
        }

        // 3. Sincronizar directamente con las tablas relacionales en PostgreSQL (SSOT Relacional)
        try {
          const resResumen = await apiAxios.get(`/proyectos/${targetId}/asignaciones/resumen`).catch(() => null)
          if (resResumen && resResumen.data) {
            const resumen = resResumen.data
            // A. Equipos Principales y Tripulaciones Directas (Operador Titular, Rigger y Turnos)
            if (Array.isArray(resumen.equipos_principales) && resumen.equipos_principales.length > 0) {
              resumen.equipos_principales.forEach((eqRel, idx) => {
                const idEq = eqRel.id_equipo || eqRel.equipo_asignado_id
                if (idx === 0) {
                  if (idEq) operacionesAssignment.value.equipo_id = idEq
                  if (eqRel.operador_asignado_id) operacionesAssignment.value.operador_id = eqRel.operador_asignado_id
                  if (eqRel.rigger_asignado_id) {
                    operacionesAssignment.value.rigger_id = eqRel.rigger_asignado_id
                    opportunity.value.requiere_rigger = true
                  }
                }
                let targetLine = (linesEquiposPrincipales.value || [])[idx]
                if (!targetLine) {
                  const currentLines = Array.isArray(lines.value) ? lines.value : []
                  targetLine = {
                    _uid: `rel-eq-${eqRel.id_equipo || idx}`,
                    tipo: eqRel.tipo_equipo || 'GRUAS TELESCOPICAS',
                    subcategoria: eqRel.modelo || 'Grúa Principal',
                    descripcion: eqRel.rol_equipo || `${eqRel.tipo_equipo || 'Grúa'} ${eqRel.modelo || ''}`.trim(),
                    unidad: 'Diario',
                    cantidad: 1,
                    valorUnitario: 0,
                    equipo_asignado_id: idEq,
                    operador_asignado_id: eqRel.operador_asignado_id || '',
                    rigger_asignado_id: eqRel.rigger_asignado_id || '',
                    turnos_operadores: Array.isArray(eqRel.turnos_operadores) ? eqRel.turnos_operadores : [],
                    fecha_plan_ini: eqRel.fecha_plan_ini || '',
                    fecha_plan_fin: eqRel.fecha_plan_fin || '',
                    is_linea_base: false
                  }
                  currentLines.push(targetLine)
                  lines.value = currentLines
                } else {
                  if (idEq) targetLine.equipo_asignado_id = idEq
                  if (eqRel.operador_asignado_id) targetLine.operador_asignado_id = eqRel.operador_asignado_id
                  if (eqRel.rigger_asignado_id) targetLine.rigger_asignado_id = eqRel.rigger_asignado_id
                  if (Array.isArray(eqRel.turnos_operadores)) targetLine.turnos_operadores = eqRel.turnos_operadores
                  if (eqRel.fecha_plan_ini) targetLine.fecha_plan_ini = eqRel.fecha_plan_ini
                  if (eqRel.fecha_plan_fin) targetLine.fecha_plan_fin = eqRel.fecha_plan_fin
                }
              })
            }

            // B. Equipos Auxiliares de Traslado
            if (Array.isArray(resumen.equipos_auxiliares) && resumen.equipos_auxiliares.length > 0) {
              operacionesAssignment.value.equipos_extra = resumen.equipos_auxiliares.map(ea => ({
                id_equipo: ea.id_equipo,
                chofer_id: ea.chofer_id || null,
                descripcion: ea.rol_equipo || ea.modelo || 'Vehículo Traslado',
                fecha_plan_ini: ea.fecha_plan_ini,
                fecha_plan_fin: ea.fecha_plan_fin
              }))
            }

            // C. Especialistas de Terreno
            if (Array.isArray(resumen.especialistas)) {
              if (resumen.especialistas.length === 0) {
                // Si la BD relacional certifica 0 especialistas, depurar cualquier operador/chofer residual
                especialistasTerreno.value = (especialistasTerreno.value || []).filter(e => {
                  const c = String(e.cargo || '').toLowerCase()
                  return !c.includes('operador') && !c.includes('chofer') && !c.includes('conductor')
                })
              } else {
                resumen.especialistas.forEach(espRel => {
                  if (!espRel.id_user) return
                  const matchEsp = especialistasTerreno.value.find(e => 
                    (e.id_user && String(e.id_user) === String(espRel.id_user)) ||
                    (e.cargo && espRel.cargo && e.cargo.toLowerCase().includes(espRel.cargo.toLowerCase()))
                  )
                  if (matchEsp) {
                    matchEsp.id_user = espRel.id_user
                    if (espRel.fecha_plan_ini) matchEsp.fecha_plan_ini = espRel.fecha_plan_ini
                    if (espRel.fecha_plan_fin) matchEsp.fecha_plan_fin = espRel.fecha_plan_fin
                  } else {
                    especialistasTerreno.value.push({
                      id_user: espRel.id_user,
                      cargo: espRel.cargo || 'Especialista',
                      requerimiento: espRel.cargo || '',
                      is_linea_base: false,
                      semaforo: 'GREEN',
                      fecha_plan_ini: espRel.fecha_plan_ini || '',
                      fecha_plan_fin: espRel.fecha_plan_fin || ''
                    })
                  }
                })
              }
            }

            // D. Filtro de Integridad Estricto: Ningún tripulante asignado a flota puede duplicarse en Sección 3 Especialistas
            const usedCrewIds = new Set()
            ;(linesEquiposPrincipales.value || []).forEach(eq => {
              if (eq.operador_asignado_id) usedCrewIds.add(String(eq.operador_asignado_id))
              if (eq.rigger_asignado_id) usedCrewIds.add(String(eq.rigger_asignado_id))
              ;(eq.turnos_operadores || []).forEach(t => {
                const uid = t.operador_id || t.id_user
                if (uid) usedCrewIds.add(String(uid))
              })
            })
            ;(operacionesAssignment.value.equipos_extra || []).forEach(ea => {
              if (ea.chofer_id) usedCrewIds.add(String(ea.chofer_id))
            })
            especialistasTerreno.value = (especialistasTerreno.value || []).filter(e => !usedCrewIds.has(String(e.id_user)))
          }
        } catch (eRel) {
          console.warn('Error al sincronizar asignaciones relacionales:', eRel)
        }

        // 4. Pre-cargar expedientes de los recursos asignados
        cargarExpedientesAsignados()

        if (!operacionesAssignment.value.fecha_salida_plan) {
          const { iniFecha, iniHora, finFecha, finHora } = obtenerFechasComercialesDefecto()
          operacionesAssignment.value.fecha_salida_plan = iniFecha || new Date().toISOString().substring(0, 10)
          operacionesAssignment.value.hora_salida_plan = iniHora || '08:00'
          operacionesAssignment.value.fecha_fin_plan = finFecha || operacionesAssignment.value.fecha_salida_plan
          operacionesAssignment.value.hora_fin_plan = finHora || '18:00'
          propagarFechasPlanificadas()
        }
      } catch (e) {
      console.error('Error al cargar proyecto:', e)
    }
    await cargarViajesProyecto(targetId)
    await cargarReportsProyecto(targetId); await cargarResumenEDP(targetId)
  } else if (opportunity.value.rut_cliente) {
    try {
      const { data } = await apiAxios.get('/empresas', {
        params: { search: opportunity.value.rut_cliente }
      })
      if (data.length > 0) {
        selectedClient.value = data[0]
        searchQuery.value = data[0].razon_social || data[0].name_empresa
      }
    } catch (e) {
      console.error(e)
    }
  }

  await fetchVisitasTerreno()
  if (visitasDelProyecto.value.length > 0) {
    siteVisit.value.visita_terreno = true
  }
  loading.value = false

  // Reseteamos los flags para que la carga inicial no dispare advertencias de cambios sin guardar
  setTimeout(() => {
    isDirty.value = false
    isDirtyAsignacion.value = false
    isHydrating.value = false
  }, 500)
}

onMounted(async () => {
  window.addEventListener('beforeunload', handleBeforeUnload)
  window.addEventListener('click', handleCloseKebab)
  cargarRolesUsuarioActual()
  fetchUsuarios()
  fetchCategories()
  cargarListaEquiposMaster()
  cargarDatosCotizacion()
})

watch(() => props.proyectoId, (newId) => {
  if (newId) {
    cargarDatosCotizacion()
  }
})

watch(() => route?.query?.id_proyecto, (newId) => {
  if (newId) {
    cargarDatosCotizacion()
  }
})

watch(() => route?.query?.subtab, (newSubtab) => {
  if (newSubtab) {
    if (newSubtab === 'comercial') {
      topTab.value = 'comercial'
      return
    }
    const estado = parseInt(opportunity.value.id_proyecto_estado) || 1
    if (estado >= 3) {
      topTab.value = 'operaciones'
      operacionesSubTab.value = newSubtab
      if (newSubtab === 'reports') {
        cargarReportsProyecto()
      } else if (newSubtab === 'liquidacion') {
        cargarResumenEDP()
      }
    } else {
      topTab.value = 'comercial'
    }
  }
})

onUnmounted(() => {
  window.removeEventListener('beforeunload', handleBeforeUnload)
  window.removeEventListener('click', handleCloseKebab)
})

const rawEjecucionJson = ref({})
const trazaCorreosList = ref([])

const trazaCalidad = computed(() => trazaCorreosList.value.find(t => t.tipo === 'CONTROL_CALIDAD'))
const trazaPatio = computed(() => trazaCorreosList.value.find(t => t.tipo === 'JEFE_PATIO_PWA'))
const trazaAnalista = computed(() => trazaCorreosList.value.find(t => t.tipo === 'ANALISTA_OP'))

const MIN_ESTADO_FOR_SUBTAB = {
  'comercial': 1,
  'validacion': 3,
  'asignacion': 4,
  'acreditaciones': 5,
  'preparacion_salida': 5,
  'reports': 5,
  'liquidacion': 5
}

const cambiarYPersistirSubTab = async (subtabName) => {
  const minReq = MIN_ESTADO_FOR_SUBTAB[subtabName] || 1
  if (estadoDbActual.value < minReq) {
    alert('🔒 Esta etapa está bloqueada. Para acceder debe completar y aprobar formalmente las etapas anteriores.')
    return
  }

  if (subtabName === 'comercial') {
    topTab.value = 'comercial'
    return
  }

  topTab.value = 'operaciones'
  operacionesSubTab.value = subtabName
  console.log('🔄 Visualizando SubTab Operaciones:', subtabName, '| topTab:', topTab.value)
  
  if (subtabName === 'reports') {
    cargarReportsProyecto()
  } else if (subtabName === 'liquidacion') {
    cargarResumenEDP()
  }
  
  if (!rawEjecucionJson.value) rawEjecucionJson.value = {}
  rawEjecucionJson.value.subtab_actual_view = subtabName

  if (!opportunity.value.json_field) opportunity.value.json_field = {}
  if (!opportunity.value.json_field.ejecucion_v1) opportunity.value.json_field.ejecucion_v1 = {}
  opportunity.value.json_field.ejecucion_v1.subtab_actual_view = subtabName
  
  const projectId = props.proyectoId || currentProyectoId.value
  if (projectId) {
    try {
      const token = localStorage.getItem('token') || ''
      const payload = buildPayload()
      await apiAxios.put(`/proyectos/${projectId}`, payload, {
        headers: { Authorization: `Bearer ${token}` }
      })
    } catch (e) {
      console.warn('Error al guardar vista subtab en PostgreSQL:', e)
    }
  }
}

const registrarTrazaCorreo = (tipo, para, asunto, resumen) => {
  const registro = {
    fecha_hora: new Date().toLocaleString('es-CL'),
    tipo,
    para,
    asunto,
    resumen
  }
  trazaCorreosList.value.unshift(registro)
}

const buildPayload = () => {
  const currentUser = JSON.parse(localStorage.getItem('user') || '{}')
  const idEjecutivoResponsable = Number(opportunity.value.id_usuario_creacion || currentUser.id_user || 1)
  const uEjecutivo = (usuarios.value || []).find(u => Number(u.id_user || u.id) === idEjecutivoResponsable)
  const jdEjecutivo = uEjecutivo && typeof uEjecutivo.json_data === 'string'
    ? (() => { try { return JSON.parse(uEjecutivo.json_data) } catch { return {} } })()
    : (uEjecutivo?.json_data || {})
  const nombreEjecutivoResuelto = uEjecutivo
    ? obtenerNombreCompletoUsuario(uEjecutivo)
    : (opportunity.value.vendedor_nombre || nombreEjecutivoComercial.value || currentUser.nombre || 'Ejecutivo Comercial')
  const emailEjecutivoResuelto = uEjecutivo
    ? (uEjecutivo.email || uEjecutivo.correo || opportunity.value.vendedor_email || '')
    : (opportunity.value.vendedor_email || currentUser.correo || currentUser.email || '')
  const telEjecutivoResuelto = uEjecutivo
    ? (uEjecutivo.telefono || uEjecutivo.celular || uEjecutivo.movil || jdEjecutivo.telefono || jdEjecutivo.celular || opportunity.value.vendedor_telefono || '')
    : (opportunity.value.vendedor_telefono || currentUser.telefono || currentUser.movil || currentUser.celular || '')

  const descUnificada = opportunity.value.descripcion || siteVisit.value.detalle_servicio || ''
  return {
    // Columnas reales de la tabla tpry_proyecto (ver core_entities.md)
    id_empresa:           opportunity.value.id_empresa_emisora,
    id_empresa_cliente:   selectedClient.value?.id_empresa || null,
    nombre_proyecto:      siteVisit.value.obra_nombre || descUnificada || 'Cotización Preventa',
    codi_proyecto:        antecedentes.value.identificador_formal || null,
    objetivo_proyecto:    descUnificada,
    observacion_proyecto: descUnificada || null,
    fecha_plan_ini:       opportunity.value.fecha_tentativa || null,
    id_proyecto_estado:   opportunity.value.id_proyecto_estado || 1,
    id_usuario_creacion:  idEjecutivoResponsable,
    id_user_creacion:     idEjecutivoResponsable,

    // json_field: solo datos sin columna propia, convencion crm_v1
    json_field: {
      ...(opportunity.value.json_field || {}),
      contrato_arriendo: contratoData.value,
      crm_v1: {
        id_vendedor:           idEjecutivoResponsable,
        vendedor_nombre:       nombreEjecutivoResuelto,
        vendedor_email:        emailEjecutivoResuelto,
        vendedor_telefono:     telEjecutivoResuelto,
        prioridad:             opportunity.value.prioridad,
        descripcion:           descUnificada,
        familia_servicio:      (() => {
          const lMain = (lines.value || []).find(l => !isPersonalLine(l) && !isTrasladoLine(l));
          if (lMain && (lMain.subcategoria || lMain.tipo)) {
            return lMain.subcategoria || lMain.tipo;
          }
          return opportunity.value.familia_servicio;
        })(),
        contacto_nombre:       siteVisit.value.contacto_terreno_nombre || siteVisit.value.contacto_visita || opportunity.value.contacto_nombre || '',
        contacto_telefono:     siteVisit.value.contacto_terreno_telefono || siteVisit.value.telefono_contacto_visita || opportunity.value.contacto_telefono || '',
        contacto_email:        siteVisit.value.contacto_terreno_email || siteVisit.value.correo_contacto_visita || opportunity.value.contacto_correo || opportunity.value.contacto_obj?.email || '',
        contacto_correo:       siteVisit.value.contacto_terreno_email || siteVisit.value.correo_contacto_visita || opportunity.value.contacto_correo || opportunity.value.contacto_obj?.email || '',
        contacto_visita:       siteVisit.value.contacto_visita || siteVisit.value.contacto_terreno_nombre || '',
        telefono_contacto_visita: siteVisit.value.telefono_contacto_visita || siteVisit.value.contacto_terreno_telefono || '',
        correo_contacto_visita: siteVisit.value.correo_contacto_visita || siteVisit.value.contacto_terreno_email || '',
        contacto_obj:          opportunity.value.contacto_obj,
        dimensiones: {
          largo: siteVisit.value.dimensiones?.largo || null,
          ancho: siteVisit.value.dimensiones?.ancho || null,
          alto: siteVisit.value.dimensiones?.alto || null,
          volumen_m3: siteVisit.value.dimensiones?.volumen_m3 || (volumenCalculado.value > 0 ? volumenCalculado.value : null)
        },
        tipo_pago:             opportunity.value.tipo_pago,
        requiere_oc_hes:       opportunity.value.requiere_oc_hes,
        requiere_acreditacion: opportunity.value.requiere_acreditacion,
        distancia_km:          opportunity.value.distancia_km,
        lleva_contrapeso:      opportunity.value.lleva_contrapeso,
        regimen_operacional:   operacionesAssignment.value.regimen_operacional || '',
        regimen_operacional_confirmado: !!operacionesAssignment.value.regimen_operacional_confirmado,
        motivo_reverso_verificacion: opportunity.value.motivo_reverso_verificacion || opportunity.value.json_field?.crm_v1?.motivo_reverso_verificacion || '',
        fecha_reverso_verificacion: opportunity.value.fecha_reverso_verificacion || opportunity.value.json_field?.crm_v1?.fecha_reverso_verificacion || '',
        usuario_reverso_verificacion: opportunity.value.usuario_reverso_verificacion || opportunity.value.json_field?.crm_v1?.usuario_reverso_verificacion || null,
        tipo_caso:             5,
        tipo_caso_glosa:       'ESPECIAL_MIXTO_LIBRE',
        requiere_rigger:       opportunity.value.requiere_rigger,
        requiere_prevencionista: opportunity.value.requiere_prevencionista,
        cliente_pone_combustible: opportunity.value.cliente_pone_combustible,
        acreditacion_docs:     opportunity.value.acreditacion_docs,
        tipo_proceso:          antecedentes.value.tipo_proceso,
        n_licitacion:          antecedentes.value.identificador || '',
        archivos_licitacion:   antecedentes.value.archivos,
        lineas_servicio:       (lines.value || []).map(l => {
          const {
            equipo_asignado_id: _discardEq,
            operador_asignado_id: _discardOp,
            turnos_operadores: _discardTurnos,
            rigger_asignado_id: _discardRig,
            ...cleanComercialLine
          } = l
          return cleanComercialLine
        }),
        servicios:             serviciosArbol.value,
        lineas_servicio_activas: Array.from(new Set((serviciosArbol.value || []).map(s => s.linea_servicio).filter(Boolean))),
        cotizaciones_historicas: cotizaciones_historicas.value,
        ordenes_compra:        ordenesCompra.value,
        coordenadas_mapa: {
          lat: siteVisit.value.lat,
          lng: siteVisit.value.lng
        },
        condiciones_pdf: comercial.value.condiciones_texto_pdf,
        obra_nombre: siteVisit.value.obra_nombre,
        obra_direccion: siteVisit.value.obra_direccion,
        obra_ciudad: siteVisit.value.obra_ciudad,
        fecha_hora_inicio: siteVisit.value.fecha_hora_inicio,
        fecha_hora_termino: siteVisit.value.fecha_hora_termino,
        tipo_carga: siteVisit.value.tipo_carga,
        detalle_servicio: descUnificada,
        peso_carga: siteVisit.value.peso_carga,
        volumen_carga: siteVisit.value.volumen_carga,
        radios_trabajo: siteVisit.value.radios_trabajo,
        alturas_trabajo: siteVisit.value.alturas_trabajo,
        visita_terreno: siteVisit.value.visita_terreno,
        fecha_visita_plan: siteVisit.value.fecha_visita_plan || '',
        hora_visita_plan: siteVisit.value.hora_visita_plan || '',
        fecha_programada: (siteVisit.value.fecha_visita_plan && siteVisit.value.hora_visita_plan) ? `${siteVisit.value.fecha_visita_plan}T${siteVisit.value.hora_visita_plan}:00` : (siteVisit.value.fecha_visita_plan || ''),
        validez_dias: comercial.value.validez_dias,
        moneda: comercial.value.moneda,
        condicion_servicio: comercial.value.condicion_servicio,
        pensiones: comercial.value.pensiones,
        contrato: contratoData.value,
        contrato_arriendo: contratoData.value,
        snapshot_comercial: (estadoDbActual.value >= 3 && snapshotComercial.value && Object.keys(snapshotComercial.value).length > 0)
          ? JSON.parse(JSON.stringify(snapshotComercial.value))
          : {
              peso_carga: siteVisit.value.peso_carga || '',
              volumen_carga: siteVisit.value.volumen_carga || '',
              radios_trabajo: siteVisit.value.radios_trabajo || '',
              alturas_trabajo: siteVisit.value.alturas_trabajo || '',
              tipo_carga: siteVisit.value.tipo_carga || '',
              detalle_servicio: descUnificada,
              obra_nombre: siteVisit.value.obra_nombre || '',
              obra_direccion: siteVisit.value.obra_direccion || '',
              obra_ciudad: siteVisit.value.obra_ciudad || '',
              lines: JSON.parse(JSON.stringify(lines.value)),
              equipo_descripcion: lines.value[0]?.descripcion || '',
              equipo_cantidad: lines.value[0]?.cantidad || 1,
              equipo_valor: lines.value[0]?.valorUnitario || 0,
              condicion_servicio: comercial.value.condicion_servicio || '',
              pensiones: { ...comercial.value.pensiones }
            }
      },
      ejecucion_v1: (() => {
        const baseEjec = {
          ...(rawEjecucionJson.value || {}),
          ...(opportunity.value.json_field?.ejecucion_v1 || {})
        }
        delete baseEjec.operador_id
        delete baseEjec.rigger_id
        delete baseEjec.chofer_id
        delete baseEjec.equipo_id
        delete baseEjec.tripulacion_asignada
        delete baseEjec.equipos_extra
        delete baseEjec.especialistas_terreno
        return {
          ...baseEjec,
          subtab_activa: rawEjecucionJson.value?.subtab_activa || opportunity.value.json_field?.ejecucion_v1?.subtab_activa || operacionesSubTab.value,
          regimen_operacional: operacionesAssignment.value.regimen_operacional || '',
          regimen_operacional_confirmado: !!operacionesAssignment.value.regimen_operacional_confirmado,
          traza_correos: trazaCorreosList.value,
          preparacion_salida: preparacionSalidaState.value,
          fecha_salida_plan: operacionesAssignment.value.fecha_salida_plan,
          hora_salida_plan: operacionesAssignment.value.hora_salida_plan,
          hora_llegada_plan: operacionesAssignment.value.hora_llegada_plan || '09:30',
          fecha_fin_plan: operacionesAssignment.value.fecha_fin_plan,
          hora_fin_plan: operacionesAssignment.value.hora_fin_plan,
          plan_diario: generarPlanDiario(),
          observaciones: operacionesAssignment.value.observaciones_operaciones,
          aparejos_asignados_json: operacionesAssignment.value.implementos_survey || operacionesAssignment.value.aparejos || [],
          implementos_survey: operacionesAssignment.value.implementos_survey || [],
          aparejos: operacionesAssignment.value.implementos_survey || operacionesAssignment.value.aparejos || [],
          aparejos_bloqueados_survey: true,
          cumplimiento_acreditaciones: operacionesAssignment.value.cumplimiento_acreditaciones,
          porcentaje_acreditacion: porcentajeAcreditacionReal.value,
          ot_versiones: ot_versiones.value
        }
      })()
    }
  }
}

const guardarEnPreventa = async () => {
  if (!opportunity.value.rut_cliente) {
    alert('⚠️ Requerimiento Obligatorio: Debe seleccionar un Cliente Mandante antes de guardar.')
    return
  }

  // REQ-1104: Descripción del Servicio obligatoria en Preventa (se hereda a la OT del operador)
  const descTexto = String(opportunity.value.descripcion || siteVisit.value.detalle_servicio || '').trim()
  if (!descTexto) {
    alert('⚠️ Requerimiento Obligatorio: Debe ingresar la Descripción del Servicio / Faena antes de guardar (este texto se reflejará en la Orden de Trabajo para el operador).')
    return
  }
  opportunity.value.descripcion = descTexto
  siteVisit.value.detalle_servicio = descTexto

  // REQ-735: Validar que cada fila estructurada tenga descripción antes de guardar
  for (let i = 0; i < (lines.value || []).length; i++) {
    const l = lines.value[i]
    if (l.tipo && (!l.descripcion || String(l.descripcion).trim() === '')) {
      alert(`⚠️ Fila #${i + 1} del Estructurador: Debe ingresar la Descripción del Servicio antes de guardar.`)
      activeTab.value = 'servicios'
      return
    }
  }

  if (opportunity.value.contacto_nombre && !opportunity.value.contacto_obj) {
    try {
      await autoGuardarContactoManual()
    } catch (_) {}
  }
  
  try {
    const token = localStorage.getItem('token') || ''
    const currentUser = JSON.parse(localStorage.getItem('user') || '{}')
    const payload = buildPayload()
    
    const projectId = props.proyectoId || currentProyectoId.value
    const isEdit = !!projectId
    
    let responseData
    if (isEdit) {
      payload.id_user_modificacion = currentUser.id_user || null
      const { data } = await apiAxios.put(`/proyectos/${projectId}`, payload, {
        headers: { Authorization: `Bearer ${token}` }
      })
      responseData = data
    } else {
      const { data } = await apiAxios.post('/proyectos/preventa', payload, {
        headers: { Authorization: `Bearer ${token}` }
      })
      responseData = data
      if (responseData.proyecto?.id_proyecto) {
        currentProyectoId.value = responseData.proyecto.id_proyecto
      }
      if (responseData.proyecto?.codi_proyecto) {
        antecedentes.value.identificador_formal = responseData.proyecto.codi_proyecto
      }
    }
    
    isDirty.value = false // Reseteamos el flag de cambios sin guardar
    
    let successMsg = 'Oportunidad registrada exitosamente en estado Preventa.'
    if (payload.id_proyecto_estado === ESTADO_DB_OPERACIONES) {
      successMsg = 'Requerimiento generado exitosamente y notificado al área de Operaciones.'
    } else if (isEdit) {
      successMsg = 'Oportunidad actualizada exitosamente.'
    }
    alert(successMsg)
    
    emit('creada', {
      id: 'COT-' + new Date().getFullYear() + '-' + (responseData.proyecto?.id_proyecto || projectId),
      cliente: clientes.value.find(c => c.rut_empresa === opportunity.value.rut_cliente)?.razon_social || 'Cliente Mandante',
      monto: formatCurrency(totalNeto.value),
      detalle: lines.value[0]?.descripcion || 'Línea de servicio'
    })
    emit('close')
    if (router && !props.proyectoId) {
      router.push({ name: 'torre' })
    }
  } catch (error) {
    console.error(error)
    alert('Error al guardar en preventa.')
  }
}

const generarRequerimiento = async () => {
  if (!validarDatosParaGenerarRequerimiento()) {
    return
  }

  // Snapshot inalterable de Preventa Comercial para Auditoría Diff
  snapshotComercial.value = {
    peso_carga: siteVisit.value.peso_carga || '',
    volumen_carga: siteVisit.value.volumen_carga || '',
    radios_trabajo: siteVisit.value.radios_trabajo || '',
    alturas_trabajo: siteVisit.value.alturas_trabajo || '',
    tipo_carga: siteVisit.value.tipo_carga || '',
    detalle_servicio: siteVisit.value.detalle_servicio || '',
    obra_nombre: siteVisit.value.obra_nombre || '',
    obra_direccion: siteVisit.value.obra_direccion || '',
    obra_ciudad: siteVisit.value.obra_ciudad || '',
    lines: JSON.parse(JSON.stringify(lines.value)),
    equipo_descripcion: lines.value[0]?.descripcion || '',
    equipo_cantidad: lines.value[0]?.cantidad || 1,
    equipo_valor: lines.value[0]?.valorUnitario || 0,
    condicion_servicio: comercial.value.condicion_servicio || '',
    pensiones: { ...comercial.value.pensiones }
  }

  // Cambia el estado a Requerimiento Generado / Preparación en Operaciones
  opportunity.value.id_proyecto_estado = ESTADO_DB_OPERACIONES
  operacionesAssignment.value.regimen_operacional = ''
  operacionesAssignment.value.regimen_operacional_confirmado = false
  await guardarEnPreventa()
  
  try {
    await apiAxios.post('/message', {
      para: 'vendedor@arriendosanpablo.cl',
      cc: 'luis@arriendosanpablo.cl, omar.ghiselini@arriendosanpablo.cl, analista@arriendosanpablo.cl, coordinador@arriendosanpablo.cl',
      asunto: `Nuevo Requerimiento de Operaciones: ${antecedentes.value.identificador_formal || 'COT'}`,
      cuerpo: `Se ha generado un nuevo requerimiento para la cotización ${antecedentes.value.identificador_formal || 'COT'}. Ya puedes revisarlo en el módulo de Operaciones.`
    })
    alert('✉️ Notificación REAL de Nuevo Requerimiento enviada con copia a Gerencia, Vendedor, Analista y Coordinador.\n\nLa tarjeta avanzó a la columna "En Preparación Operaciones".')
  } catch (error) {
    console.error("Error enviando correo de requerimiento:", error)
    alert('⚠️ El requerimiento avanzó, pero falló el envío de correo REAL por API.')
  }
}

const aprobarYGenerarOT = async () => {
  if (!['URBANO', 'RURAL'].includes(operacionesAssignment.value.regimen_operacional)) {
    alert('⚠️ Respuesta Obligatoria de Operaciones: Debe seleccionar explícitamente la Política Operacional (🏙️ Política Urbana o 🌲 Política Rural) antes de autorizar el requerimiento.')
    return
  }
  operacionesAssignment.value.regimen_operacional_confirmado = true
  try {
    const token = localStorage.getItem('token') || ''
    const currentUser = JSON.parse(localStorage.getItem('user') || '{}')
    
    // Evaluacion automatica Spec-Driven
    const tieneDiff = diffsCount.value > 0 || (operacionesAssignment.value.observaciones_operaciones && operacionesAssignment.value.observaciones_operaciones.trim().length > 0)
    const decisionFinal = tieneDiff ? 'APROBADO_CON_OBS' : 'APROBADO'
    
    // Habilitar condicionalmente la Pestaña C
    requerimientoAprobado.value = true
    operacionesSubTab.value = 'asignacion'
    sincronizarTrasladosComerciales()
    
    // Asignar fechas por defecto desde Comercial si no están definidas
    const { iniFecha: comIniFecha, iniHora: comIniHora, finFecha: comFinFecha, finHora: comFinHora } = obtenerFechasComercialesDefecto()
    if (!operacionesAssignment.value.fecha_salida_plan && comIniFecha) {
      operacionesAssignment.value.fecha_salida_plan = comIniFecha
      operacionesAssignment.value.hora_salida_plan = comIniHora
    }
    if (!operacionesAssignment.value.fecha_fin_plan && comFinFecha) {
      operacionesAssignment.value.fecha_fin_plan = comFinFecha
      operacionesAssignment.value.hora_fin_plan = comFinHora
    }
    propagarFechasPlanificadas()
    
    // Guardar avance en borrador
    const payload = buildPayload()
    payload.id_proyecto_estado = ESTADOS_DB.ASIGNACION_RECURSOS
    opportunity.value.id_proyecto_estado = ESTADOS_DB.ASIGNACION_RECURSOS
    payload.json_field.ejecucion_v1 = {
      ...(payload.json_field?.ejecucion_v1 || {}),
      subtab_activa: 'asignacion',
      decision: decisionFinal,
      penaliza_kpi_comercial: tieneDiff,
      diff_registrado: {
        tiene_diff: tieneDiff,
        total_cambios: diffsCount.value,
        snapshot_comercial: snapshotComercial.value,
        datos_operaciones: {
          peso_carga: siteVisit.value.peso_carga,
          equipo_descripcion: lines.value[0]?.descripcion
        }
      }
    }
    
    const projectId = props.proyectoId || currentProyectoId.value
    await apiAxios.put(`/proyectos/${projectId}`, payload, {
      headers: { Authorization: `Bearer ${token}` }
    })
    
    const textoResultado = tieneDiff 
      ? '⚠️ Requerimiento APROBADO CON OBSERVACIONES (Modificaciones auditadas en rojo y registradas para KPI comercial).'
      : '✅ Requerimiento APROBADO (Sin observaciones).'

    if (tieneDiff) {
      try {
        await apiAxios.post('/message', {
          para: 'vendedor@arriendosanpablo.cl',
          cc: 'luis@arriendosanpablo.cl, omar.ghiselini@arriendosanpablo.cl, analista@arriendosanpablo.cl, coordinador@arriendosanpablo.cl',
          asunto: `Requerimiento Confirmado CON OBSERVACIONES (Diff): ${antecedentes.value.identificador_formal || 'COT'}`,
          cuerpo: `El área de Operaciones ha confirmado el requerimiento ${antecedentes.value.identificador_formal || 'COT'}, pero se registraron modificaciones (Diffs) respecto a lo cotizado comercialmente. Favor revisar los detalles en la plataforma.`
        })
      } catch (err) {
        console.error('Error enviando correo de Diff:', err)
      }
    }

    alert(`${textoResultado}\n\nSe ha habilitado la Pestaña C: Asignación de Recursos (OT). Selecciona la Grúa, Operador, Rigger y Tiempos de Salida para finalizar.`)
  } catch (error) {
    console.error('Error al aprobar requerimiento:', error)
    alert('Error al procesar la aprobación del requerimiento.')
  }
}

const asignacionConfirmada = ref(false)

const preparacionSalidaState = ref({
  // Segmento 1: Control de Calidad
  cc_notificado: false,
  cc_usuario_id: null,
  cc_notas_riesgo: '',
  cc_fecha_notificacion: null,
  
  // Segmento 2: Inspección Salida Patio (Jefe de Patio)
  inspecciones_patio: {},
  patio_programado: false,
  jefe_patio_id: null,
  fecha_inspeccion_plan: '',
  hora_inspeccion_plan: '07:30',
  patio_checklist_completado: false,
  patio_estado_mecanico: 'CONFORME',
  patio_estado_neumaticos: 'CONFORME',
  patio_documentacion: 'CONFORME',
  patio_requiere_taller: false,
  patio_detalle_taller: '',
  patio_fotos: [],
  patio_contrapesos_cargados: false,
  patio_aparejos_cargados: false,
  
  // Segmento 3: Analista de Operaciones
  analista_notificado: false,
  analista_id: null,
  analista_instrucciones: '',
  analista_revision_360: false,
  analista_geocerca_activa: false,
  validacion_estricta: false,
  analista_geocerca_radio_m: 500,
  preparacion_finalizada: false
})

const equiposAsignadosLista = computed(() => {
  const list = []
  const seen = new Set()

  // 1. Equipos asignados en Flota Principal (Segmento 1)
  if (Array.isArray(linesEquiposPrincipales.value)) {
    linesEquiposPrincipales.value.forEach(l => {
      const eqId = l.equipo_asignado_id || l.equipo_id
      if (eqId && eqId !== 'CRN-DEFAULT') {
        const eqObj = getEquipoObj(eqId)
        const idKey = eqObj ? eqObj.id_equipo : eqId
        if (idKey && !seen.has(idKey)) {
          seen.add(idKey)
          list.push(idKey)
        }
      }
    })
  }

  // 2. Equipos del Segmento de Traslado (Segmento 2)
  if (Array.isArray(operacionesAssignment.value?.equipos_extra)) {
    operacionesAssignment.value.equipos_extra.forEach(eqItem => {
      const eqId = (typeof eqItem === 'object' && eqItem !== null) ? eqItem.id_equipo : eqItem
      if (eqId && eqId !== 'CRN-DEFAULT') {
        const eqObj = getEquipoObj(eqId)
        const idKey = eqObj ? eqObj.id_equipo : eqId
        if (idKey && !seen.has(idKey)) {
          seen.add(idKey)
          list.push(idKey)
        }
      }
    })
  }

  // 3. Fallback solo si no hay equipos en Segmento 1 ni Segmento 2
  if (list.length === 0) {
    const primaryId = operacionesAssignment.value?.equipo_id
    if (primaryId && primaryId !== 'CRN-DEFAULT') {
      const eqObj = getEquipoObj(primaryId)
      if (eqObj && !seen.has(eqObj.id_equipo)) {
        seen.add(eqObj.id_equipo)
        list.push(eqObj.id_equipo)
      }
    }
  }

  return list
})

const getOperadorAsignadoAEquipo = (eqId) => {
  if (!eqId) return null
  const eqObj = getEquipoObj(eqId)
  const idStr = String(eqId).trim().toUpperCase()
  const patStr = eqObj?.patente ? String(eqObj.patente).trim().toUpperCase() : ''
  const idEqStr = eqObj?.id_equipo ? String(eqObj.id_equipo).trim().toUpperCase() : ''

  // 1. Buscar directamente en líneas de Flota Principal (Sub-tab 2)
  const lPrincipal = linesEquiposPrincipales.value || []
  const matchLine = lPrincipal.find(l => {
    const lEqStr = String(l.equipo_asignado_id || l.equipo_id || '').trim().toUpperCase()
    return lEqStr === idStr || (patStr && lEqStr === patStr) || (idEqStr && lEqStr === idEqStr)
  })

  // Las plataformas de arriendo (Sin Operador) no llevan conductor ni operador
  if (matchLine && esLineaPlataforma(matchLine)) {
    return null
  }
  if (String(eqObj?.tipo_equipo || '').toUpperCase().includes('PLATAFORMA')) {
    return null
  }

  let targetUserId = matchLine?.operador_asignado_id || null
  const matchTipoSub = `${matchLine?.tipo || ''} ${matchLine?.subcategoria || ''}`.toUpperCase()
  let targetCargo = (matchTipoSub.includes('PLUMA') || matchTipoSub.includes('CAMION')) ? 'Operador Camión Pluma' : 'Operador Grúa'

  // 2. Si no está en flota principal, buscar en equipos extra (logística/traslados)
  if (!targetUserId) {
    const extraList = Array.isArray(operacionesAssignment.value?.equipos_extra) ? operacionesAssignment.value.equipos_extra : []
    const matchExtra = extraList.find(eqEx => {
      const exEqId = (typeof eqEx === 'object' && eqEx !== null) ? eqEx.id_equipo : eqEx
      const exEqStr = String(exEqId || '').trim().toUpperCase()
      return exEqStr === idStr || (patStr && exEqStr === patStr) || (idEqStr && exEqStr === idEqStr)
    })
    if (matchExtra && typeof matchExtra === 'object' && matchExtra.chofer_id) {
      targetUserId = matchExtra.chofer_id
      targetCargo = 'Chofer Cama Baja'
    }
  }

  // 3. Si no está, buscar en tripulacionAsignada
  if (!targetUserId) {
    const trip = tripulacionAsignada.value || []
    const foundTrip = trip.find(t => {
      if (!t.id_user || !t.equipo_asignado_id) return false
      const tEqStr = String(t.equipo_asignado_id).trim().toUpperCase()
      return tEqStr === idStr || (patStr && tEqStr === patStr) || (idEqStr && tEqStr === idEqStr)
    })
    if (foundTrip) {
      targetUserId = foundTrip.id_user
      targetCargo = foundTrip.cargo || targetCargo
    }
  }

  // 4. Fallback pasivo a inspeccion de patio (sin reentrancia circular a getInspeccionEquipo)
  if (!targetUserId) {
    const ins = preparacionSalidaState.value?.inspecciones_patio?.[eqId]
    if (ins && (ins.operador_id || ins.jefe_patio_id)) {
      targetUserId = ins.operador_id || ins.jefe_patio_id
    }
  }

  // 5. Fallback a operacionesAssignment.operador_id si es el único equipo principal (y no es plataforma)
  if (!targetUserId && lPrincipal.length === 1 && !esCasoSoloPlataformas.value && operacionesAssignment.value?.operador_id) {
    targetUserId = operacionesAssignment.value.operador_id
  }

  if (!targetUserId) return null

  // Buscar usuario en el catálogo cargado para obtener su nombre real
  const u = (usuarios.value || []).find(user => Number(user.id_user) === Number(targetUserId))
  const nombreReal = u?.nombre_user || u?.name_user || (u?.name_frst ? `${u.name_frst || ''} ${u.apellido_pat || ''}`.trim() : null) || ''

  return {
    id_user: targetUserId,
    cargo: targetCargo,
    equipo_asignado_id: eqId,
    nombre_user: nombreReal,
    name_user: nombreReal
  }
}

const getNombreOperadorAsignado = (eqId) => {
  const opTrip = getOperadorAsignadoAEquipo(eqId)
  const ins = preparacionSalidaState.value?.inspecciones_patio?.[eqId]
  const targetUserId = opTrip?.id_user || ins?.operador_id || ins?.jefe_patio_id
  if (!targetUserId) return 'Sin Operador Asignado'
  const u = (usuarios.value || []).find(user => Number(user.id_user) === Number(targetUserId))
  return u?.nombre_user || u?.name_user || (u?.name_frst ? `${u.name_frst || ''} ${u.apellido_pat || ''}`.trim() : null) || opTrip?.cargo || 'Operador Asignado'
}

const onOperadorInspeccionCambiado = (eqId, nuevoIdUser) => {
  if (!eqId) return
  const numId = nuevoIdUser ? parseInt(nuevoIdUser) : null
  const ins = getInspeccionEquipo(eqId)
  ins.operador_id = numId
  ins.jefe_patio_id = numId

  // Sincronizar hacia atrás con la línea de la máquina en OT (Pestaña C)
  const lPrincipal = linesEquiposPrincipales.value || []
  const eqObj = getEquipoObj(eqId)
  const idStr = String(eqId).trim().toUpperCase()
  const patStr = eqObj?.patente ? String(eqObj.patente).trim().toUpperCase() : ''

  const matchPrincipal = lPrincipal.find(l => {
    const lEqStr = String(l.equipo_asignado_id || l.equipo_id || '').trim().toUpperCase()
    return lEqStr === idStr || (patStr && lEqStr === patStr)
  })
  if (matchPrincipal) {
    matchPrincipal.operador_asignado_id = numId || ''
    marcarDirtyAsignacion()
  } else if (Array.isArray(operacionesAssignment.value?.equipos_extra)) {
    const matchExtra = operacionesAssignment.value.equipos_extra.find(e => {
      const eEqStr = String(e.id_equipo || '').trim().toUpperCase()
      return eEqStr === idStr || (patStr && eEqStr === patStr)
    })
    if (matchExtra) {
      matchExtra.chofer_id = numId || ''
      marcarDirtyAsignacion()
    }
  }
}

const getInspeccionEquipo = (eqId) => {
  if (!preparacionSalidaState.value) {
    preparacionSalidaState.value = {}
  }
  if (!preparacionSalidaState.value.inspecciones_patio) {
    preparacionSalidaState.value.inspecciones_patio = {}
  }
  if (!preparacionSalidaState.value.inspecciones_patio[eqId]) {
    preparacionSalidaState.value.inspecciones_patio[eqId] = {
      patio_programado: false,
      id_survey: null,
      operador_id: null,
      jefe_patio_id: null,
      fecha_inspeccion_plan: new Date().toISOString().substring(0, 10),
      hora_inspeccion_plan: '07:30',
      patio_checklist_completado: false,
      patio_requiere_taller: false,
      id_doc_pdf: null
    }
    const op = getOperadorAsignadoAEquipo(eqId)
    if (op?.id_user) {
      preparacionSalidaState.value.inspecciones_patio[eqId].operador_id = op.id_user
      preparacionSalidaState.value.inspecciones_patio[eqId].jefe_patio_id = op.id_user
    }
  } else {
    // Sincronizar operador con la asignación vigente de la OT (Sub-tab 2)
    const ins = preparacionSalidaState.value.inspecciones_patio[eqId]
    const op = getOperadorAsignadoAEquipo(eqId)
    if (op?.id_user && Number(ins.operador_id) !== Number(op.id_user)) {
      ins.operador_id = op.id_user
      ins.jefe_patio_id = op.id_user
    }
  }
  return preparacionSalidaState.value.inspecciones_patio[eqId]
}

const expandedEquiposPatio = ref({})
const toggleExpandEquipoPatio = (eqId) => {
  expandedEquiposPatio.value[eqId] = !expandedEquiposPatio.value[eqId]
}
const isEquipoPatioExpanded = (eqId) => {
  return !!expandedEquiposPatio.value[eqId]
}

const getEstadoInspeccionEquipo = (eqId) => {
  const insp = getInspeccionEquipo(eqId)
  if (!insp || !insp.id_survey) {
    return 'NO_ASIGNADA'
  }
  const st = String(insp.estado_srv || '').trim().toUpperCase()
  if (insp.patio_checklist_completado || st === 'APROBADO' || st === 'COMPLETADO' || st === 'FINALIZADO' || st === 'EJECUTADO') {
    if (insp.patio_requiere_taller || st === 'RECHAZADO') return 'RECHAZADA'
    return 'EJECUTADA_OK'
  }
  if (st === 'VERIFICACION' || st === 'EN VERIFICACION' || st === 'EN_VERIFICACION') {
    return 'EN_VERIFICACION'
  }
  if (st === 'EN PROCESO' || st === 'EN PROGRESO' || st === 'EN EJECUCION' || st === 'INICIADO' || st === 'BORRADOR' || st === 'GUARDADO') {
    return 'EN_EJECUCION'
  }
  if (st === 'CREADO' || st === 'PLANIFICADO' || st === 'ASIGNADO' || st === 'PROGRAMADO' || insp.patio_programado) {
    return 'PLANIFICADA'
  }
  return 'NO_ASIGNADA'
}

const evaluarAcreditacionDeltaEquipo = (eqId) => {
  try {
    if (!eqId || eqId === 'CRN-DEFAULT') return { isOk: true, missingCount: 0 }
    const map = docsVinculadosMap.value || {}
    const reqDocs = opportunity.value?.acreditacion_docs?.equipos || ['SOAP', 'Revisión Técnica', 'Certificación Anual Izaje']
    let missing = 0
    if (Array.isArray(reqDocs)) {
      reqDocs.forEach(doc => {
        const key = `${eqId}_${doc}`
        if (!map[key] && !map[doc]) {
          missing++
        }
      })
    }
    return {
      isOk: missing === 0,
      missingCount: missing
    }
  } catch (err) {
    console.warn('evaluarAcreditacionDeltaEquipo safe fallback:', err)
    return { isOk: true, missingCount: 0 }
  }
}

const abrirModalExcepcionEquipo = (eqId) => {
  const eqNombreSaliente = getNombreEquipoAsignado(eqId)
  const motivo = prompt(`⚠️ EXCEPCIÓN EN PATIO: Desasignación de equipo por Falla Técnica / Eventualidad.\n\nPor favor ingrese el motivo de la falla para "${eqNombreSaliente}":`, 'Falla técnica detectada en inspección de patio')
  if (!motivo) return

  registrarTrazaCorreo(
    'EXCEPCION_PATIO',
    'operaciones@leanglobal.cl',
    `🚨 Sustitución por Falla en Patio (${eqNombreSaliente}): ${antecedentes.value.identificador_formal || 'OT'}`,
    `Equipo desasignado por falla técnica: ${eqNombreSaliente}. Motivo: ${motivo}`
  )

  alert(`🚨 Excepción registrada exitosamente.\n\nEl equipo ${eqNombreSaliente} se ha marcado por falla en la bitácora de operaciones.\nRecuerda revisar la acreditación Delta del nuevo equipo entrante.`)
}

const statusSegmento1 = computed(() => preparacionSalidaState.value?.cc_notificado ? 'GREEN' : 'RED')

const statusSegmento2 = computed(() => {
  try {
    const eqList = equiposAsignadosLista.value || []
    if (eqList.length === 0) {
      return (tripulacionAsignada.value || []).some(t => t.id_user) ? 'GREEN' : 'RED'
    }
    const states = eqList.map(eqId => getInspeccionEquipo(eqId))
    const allCompletado = states.every(s => s?.patio_checklist_completado || s?.estado_srv === 'APROBADO' || s?.estado_srv === 'COMPLETADO')
    if (allCompletado) {
      if (states.some(s => s?.patio_requiere_taller || s?.estado_srv === 'RECHAZADO')) return 'RED'
      return 'GREEN'
    }
    const someProgramado = states.some(s => s?.id_survey || s?.patio_programado)
    if (someProgramado) return 'YELLOW'
    return 'RED'
  } catch (err) {
    return 'RED'
  }
})

const statusSegmento3 = computed(() => {
  if (preparacionSalidaState.value?.preparacion_finalizada) return 'GREEN'
  if ((equiposAsignadosLista.value || []).length === 0 && (tripulacionAsignada.value || []).some(t => t.id_user)) return 'GREEN'
  if (preparacionSalidaState.value?.analista_notificado || preparacionSalidaState.value?.analista_revision_360) return 'YELLOW'
  return 'RED'
})

const sincronizandoInspecciones = ref(false)
const sincronizarInspeccionesPWA = async () => {
  sincronizandoInspecciones.value = true
  try {
    const projectId = props.proyectoId || currentProyectoId.value
    if (projectId) {
      const { data } = await apiAxios.get(`/proyectos/${projectId}`)
      const projData = data?.data || data
      const ejec = projData?.json_field?.ejecucion_v1
      if (ejec?.preparacion_salida?.inspecciones_patio) {
        preparacionSalidaState.value = {
          ...preparacionSalidaState.value,
          ...ejec.preparacion_salida,
          inspecciones_patio: {
            ...(preparacionSalidaState.value.inspecciones_patio || {}),
            ...ejec.preparacion_salida.inspecciones_patio
          }
        }
      }
    }

    // Consultar el estado real de cada survey en la base de datos y depurar claves inválidas
    const inspMap = preparacionSalidaState.value.inspecciones_patio || {}
    let huboCambios = false

    // Limpieza de claves espurias
    if (inspMap['[object Object]']) {
      delete inspMap['[object Object]']
      huboCambios = true
    }
    if (inspMap['Servicio de Traslado/Flete']) {
      delete inspMap['Servicio de Traslado/Flete']
      huboCambios = true
    }

    for (const eqId of Object.keys(inspMap)) {
      const ins = inspMap[eqId]
      if (ins) {
        // Sincronizar operador con la asignación vigente de la OT (Sub-tab 2)
        const opActual = getOperadorAsignadoAEquipo(eqId)
        if (opActual?.id_user && Number(ins.operador_id) !== Number(opActual.id_user)) {
          ins.operador_id = opActual.id_user
          ins.jefe_patio_id = opActual.id_user
          huboCambios = true
          if (ins.id_survey && !ins.patio_checklist_completado) {
            apiAxios.put(`/survey/UpdPlan/${ins.id_survey}`, { id_user: opActual.id_user }).catch(e => console.warn(e))
          }
        }

        // Si no tiene id_survey, forzar patio_programado a false
        if (!ins.id_survey && ins.patio_programado) {
          ins.patio_programado = false
          huboCambios = true
        }

        if (ins.id_survey) {
          try {
            const { data: srvData } = await apiAxios.get('/servicio/leanglobal/procesosSurveyDetail', {
              params: { id_survey: ins.id_survey }
            })
            const srvList = Array.isArray(srvData) ? srvData : (srvData?.data || [srvData])
            const srv = srvList[0] || null
            if (srv) {
              const rawStatus = String(srv.estado_srv || '').trim()
              if (ins.estado_srv !== rawStatus) {
                ins.estado_srv = rawStatus
                huboCambios = true
              }
              const upperStatus = rawStatus.toUpperCase()
              if (upperStatus === 'COMPLETADO' || upperStatus === 'FINALIZADO' || upperStatus === 'EJECUTADO' || upperStatus === 'APROBADO') {
                if (!ins.patio_checklist_completado) {
                  ins.patio_checklist_completado = true
                  huboCambios = true
                }
                if (!ins.id_doc_pdf && ins.id_survey) {
                  try {
                    const { data: v3Res } = await apiAxios.get('/servicio/leanglobal/procesosSurveyV3', {
                      params: { id_survey: ins.id_survey }
                    })
                    const v3List = Array.isArray(v3Res?.datos) ? v3Res.datos : (Array.isArray(v3Res) ? v3Res : [])
                    const v3Item = v3List.find(d => Number(d.id_survey) === Number(ins.id_survey))
                    if (v3Item?.id_flow) {
                      const { data: steps } = await apiAxios.get('/servicio/leanglobal/flujosAprobacionSteps', {
                        params: { id_flow: v3Item.id_flow }
                      })
                      if (Array.isArray(steps) && steps.length > 0) {
                        const stepWithOut = [...steps].reverse().find(s => s.id_doc_out)
                        const stepWithIn = [...steps].reverse().find(s => s.id_doc_in)
                        const foundDoc = stepWithOut?.id_doc_out || stepWithIn?.id_doc_in
                        if (foundDoc) {
                          ins.id_doc_pdf = foundDoc
                          huboCambios = true
                        }
                      }
                    }
                  } catch (eDoc) {
                    console.warn(`Error obteniendo id_doc_pdf para survey #${ins.id_survey}:`, eDoc)
                  }
                }
              }
            }
          } catch (eSurvey) {
            console.warn(`No se pudo consultar estado de survey #${ins.id_survey}:`, eSurvey)
          }
        }
      }
    }

    if (huboCambios && projectId) {
      const token = localStorage.getItem('token') || ''
      const payload = buildPayload()
      await apiAxios.put(`/proyectos/${projectId}`, payload, {
        headers: { Authorization: `Bearer ${token}` }
      })
    }
  } catch (err) {
    console.warn('Error sincronizando inspecciones PWA:', err)
  } finally {
    setTimeout(() => {
      sincronizandoInspecciones.value = false
    }, 400)
  }
}

// -------------------------------------------------------------
// TELEMETRÍA DE CONVOY, ENLACES MÓVILES & AUTORIZACIÓN COPEC (SPEC 32)
// -------------------------------------------------------------
const solicitudesCopecPendientes = ref([])

const cargarViajesProyecto = async (projId) => {
  let id = projId || activeProjectId.value || props.proyectoId || currentProyectoId.value || route?.query?.id_proyecto || route?.query?.id
  if (typeof id === 'object' && id !== null) {
    id = id.id_proyecto || id.id || id.id_cotizacion
  }
  if (!id) return
  cargandoViajes.value = true
  try {
    const { data } = await apiAxios.get(`/viajes/proyecto/${id}`)
    if (Array.isArray(data)) {
      viajesProyecto.value = data
      data.forEach(v => {
        if (v.id_equipo && v.fecha_programada) {
          const ins = getInspeccionEquipo(v.id_equipo)
          if (ins) {
            const dt = new Date(v.fecha_programada)
            if (!isNaN(dt.getTime())) {
              ins.fecha_inspeccion_plan = v.fecha_programada.substring(0, 10)
              ins.hora_inspeccion_plan = dt.toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false })
            }
          }
        }
      })
    } else {
      viajesProyecto.value = []
    }
  } catch (err) {
    console.warn('Error al cargar viajes del proyecto:', err)
    viajesProyecto.value = []
  } finally {
    cargandoViajes.value = false
  }
}

const getViajeDeEquipo = (eqId) => {
  const eqObj = getEquipoObj(eqId)
  const idStr = String(eqId || '').trim().toUpperCase()
  const patStr = String(eqObj?.patente || eqObj?.patente_asignada || getPatenteEquipoAsignado(eqId) || '').trim().toUpperCase()
  const idEqStr = String(eqObj?.id_equipo || eqObj?.id || '').trim().toUpperCase()

  const list = viajesProyecto.value || []
  const matches = list.filter(v => {
    const vEqIdStr = String(v.id_equipo || '').trim().toUpperCase()
    const vPatStr = String(v.patente || '').trim().toUpperCase()
    const vToken = String(v.token_viaje || '').trim().toUpperCase()

    const cleanPat = patStr.replace(/[^A-Z0-9]/g, '')
    const cleanVPat = vPatStr.replace(/[^A-Z0-9]/g, '')

    const matchId = (vEqIdStr && (vEqIdStr === idStr || vEqIdStr === idEqStr))
    const matchPat = (cleanPat && cleanVPat && cleanPat === cleanVPat)
    const matchToken = (idStr && (
      vToken.includes(`_${idStr}_`) || 
      vToken.includes(`-${idStr}-`) || 
      vToken.endsWith(`_${idStr}`) || 
      vToken.endsWith(`-${idStr}`)
    ))
    const matchTokenEq = (idEqStr && (
      vToken.includes(`_${idEqStr}_`) || 
      vToken.includes(`-${idEqStr}-`) || 
      vToken.endsWith(`_${idEqStr}`) || 
      vToken.endsWith(`-${idEqStr}`)
    ))

    return matchId || matchPat || matchToken || matchTokenEq
  })

  if (matches.length === 0) return null
  // Priorizar viajes con telemetría real (waypoints GPS o odómetro) sobre viajes de retorno no iniciados
  const conPings = matches.find(v => (Array.isArray(v.pings_ruta) && v.pings_ruta.length > 0) || (v.latitud_salida_patio && v.latitud_llegada_faena))
  if (conPings) return conPings
  const enRuta = matches.find(v => v.estado_trayecto === 'EN_RUTA' || v.km_inicial != null)
  if (enRuta) return enRuta
  return matches[0]
}

const abrirMapaViaje = (target) => {
  if (typeof target === 'object' && target !== null && target.id_log_desplazamiento) {
    viajeSeleccionadoParaMapa.value = target
  } else {
    const vj = getViajeDeEquipo(target)
    if (vj) {
      viajeSeleccionadoParaMapa.value = vj
    } else {
      alert('⚠️ Aún no se han registrado datos de telemetría u hoja de ruta en terreno para este vehículo.')
      return
    }
  }
  modalMapaViajeAbierto.value = true
}

const formatearFechaCorta = (fechaStr) => {
  if (!fechaStr) return '---'
  try {
    const d = new Date(fechaStr)
    return d.toLocaleDateString('es-CL', { day: '2-digit', month: '2-digit', timeZone: 'UTC' })
  } catch (e) {
    return fechaStr
  }
}

const formatHoraCorta = (dtStr) => {
  if (!dtStr) return '--:--'
  try {
    const d = new Date(dtStr)
    return d.toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' })
  } catch (e) {
    return String(dtStr).slice(11, 16)
  }
}

const cargarReportsProyecto = async (projId) => {
  let id = projId || activeProjectId.value || props.proyectoId || currentProyectoId.value || route?.query?.id_proyecto || route?.query?.id
  if (typeof id === 'object' && id !== null) {
    id = id.id_proyecto || id.id || id.id_cotizacion
  }
  if (!id) return
  cargandoReports.value = true
  try {
    const [repRes, actaRes] = await Promise.allSettled([
      apiAxios.get(`/operaciones/report/proyecto/${id}`),
      apiAxios.get(`/operaciones/acta-plataforma/proyecto/${id}`),
      cargarViajesProyecto(id)
    ])
    if (repRes.status === 'fulfilled') {
      reportsProyecto.value = Array.isArray(repRes.value?.data?.data) ? repRes.value.data.data : []
    }
    if (actaRes.status === 'fulfilled' && actaRes.value?.data?.success) {
      actaPlataformaProyecto.value = actaRes.value.data.acta || null
    } else {
      actaPlataformaProyecto.value = null
    }
  } catch (err) {
    console.warn('Error al cargar reports del proyecto:', err)
    reportsProyecto.value = []
  } finally {
    cargandoReports.value = false
  }
}

const getEstadoTrasladoEquipo = (eqId) => {
  const vj = getViajeDeEquipo(eqId)
  if (!vj) return { realizado: false, estado: 'SIN_REGISTRO', label: 'Sin Registro de Viaje' }
  const arribado = vj.estado_trayecto === 'LLEGADO' || vj.estado_viaje === 'ARRIBADO_FAENA'
  if (arribado) {
    const odoIni = vj.odometro_inicial !== undefined && vj.odometro_inicial !== null ? Number(vj.odometro_inicial) : (vj.odometro_salida ? Number(vj.odometro_salida) : null)
    const odoFin = vj.odometro_llegada !== undefined && vj.odometro_llegada !== null ? Number(vj.odometro_llegada) : (vj.odometro_termino ? Number(vj.odometro_termino) : null)
    let kmTot = vj.km_total || vj.km_recorridos
    if (!kmTot && odoIni !== null && odoFin !== null && odoFin >= odoIni) {
      kmTot = Number((odoFin - odoIni).toFixed(1))
    }
    return {
      realizado: true,
      estado: 'REALIZADO',
      label: 'Traslado Realizado',
      odometro_inicial: odoIni,
      odometro_llegada: odoFin,
      km_total: kmTot,
      chofer_nombre: vj.chofer_nombre || vj.nombre_operador || vj.operador_nombre,
      fecha_llegada: vj.fecha_llegada || vj.updated_at
    }
  }
  const enRuta = vj.estado_trayecto === 'EN_RUTA' || vj.estado_viaje === 'EN_RUTA' || vj.fecha_salida
  if (enRuta) {
    return {
      realizado: false,
      estado: 'EN_RUTA',
      label: 'Traslado en Trayecto',
      odometro_inicial: vj.odometro_inicial || vj.odometro_salida,
      chofer_nombre: vj.chofer_nombre || vj.nombre_operador || vj.operador_nombre
    }
  }
  return { realizado: false, estado: 'PENDIENTE', label: 'Traslado Pendiente de Salida' }
}

const tieneViajeCompletado = (eqId) => {
  return getEstadoTrasladoEquipo(eqId).realizado
}

const equiposParaStatusTraslado = computed(() => {
  if (filtroEquipoReports.value !== 'TODOS') {
    const eq = listaEquiposUnicosReports.value.find(e => Number(e.id_equipo) === Number(filtroEquipoReports.value))
    return eq ? [eq] : []
  }
  return listaEquiposUnicosReports.value
})

// Líneas de traslado del proyecto para control de devengado (Regla 50% Ida / 50% Vuelta)
const lineasTraslado = computed(() => {
  return (lines.value || []).filter(l => l.tipo === 'TRASLADOS' || (l.unidad || '').toUpperCase().startsWith('TRASLADO'))
})

const calcularDevengadoTraslado = (line) => {
  const montoTotal = Number(calcularSubtotalLinea(line)) || 0
  const unidadNorm = String(line.unidad || '').trim().toUpperCase()
  const esIdaYVuelta = unidadNorm.includes('VUELTA') || unidadNorm === 'TRASLADO'
  const esSoloRetorno = !esIdaYVuelta && unidadNorm.includes('RETORNO')

  const viajes = viajesProyecto.value || []
  
  // Viaje de Ida realizado hacia faena
  const idaRealizada = viajes.some(v => 
    (v.tipo_trayecto === 'IDA' || !v.tipo_trayecto) && 
    (v.estado_trayecto === 'LLEGADO' || v.fecha_llegada_faena || v.estado_viaje === 'ARRIBADO_FAENA' || v.fecha_llegada)
  ) || (equiposParaStatusTraslado.value || []).some(eq => tieneViajeCompletado(eq.id_equipo))

  // Viaje de Retorno realizado a base/patio
  const retornoRealizado = viajes.some(v => 
    (v.tipo_trayecto === 'RETORNO') && 
    (v.estado_trayecto === 'LLEGADO' || v.fecha_llegada_patio || v.fecha_llegada_faena || v.estado_viaje === 'ARRIBADO_BASE' || v.estado_viaje === 'ARRIBADO_FAENA' || v.estado_viaje === 'CONCLUIDO')
  ) || (esSoloRetorno && (equiposParaStatusTraslado.value || []).some(eq => tieneViajeCompletado(eq.id_equipo)))

  if (esSoloRetorno) {
    if (!retornoRealizado) {
      return {
        porcentaje: 0,
        devengado: 0,
        pendiente: montoTotal,
        estado: 'PENDIENTE_RETORNO',
        label: '⏳ 0% Devengado (Retorno a Base Pendiente)',
        badgeClass: 'bg-white/5 text-slate-400 border border-white/10'
      }
    }
    return {
      porcentaje: 100,
      devengado: montoTotal,
      pendiente: 0,
      estado: 'COMPLETO',
      label: '✓ 100% Devengado (Traslado Retorno Realizado)',
      badgeClass: 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-bold'
    }
  }

  if (!idaRealizada) {
    return {
      porcentaje: 0,
      devengado: 0,
      pendiente: montoTotal,
      estado: 'PENDIENTE_SALIDA',
      label: '⏳ 0% Devengado (Salida a Faena Pendiente)',
      badgeClass: 'bg-white/5 text-slate-400 border border-white/10'
    }
  }

  if (esIdaYVuelta) {
    if (retornoRealizado) {
      return {
        porcentaje: 100,
        devengado: montoTotal,
        pendiente: 0,
        estado: 'COMPLETO',
        label: '✓ 100% Devengado (Ida y Retorno Concluidos)',
        badgeClass: 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-bold'
      }
    } else {
      const dev50 = Math.round(montoTotal * 0.5)
      return {
        porcentaje: 50,
        devengado: dev50,
        pendiente: montoTotal - dev50,
        estado: 'PARCIAL_IDA',
        label: '🟢 50% Devengado (Ida Concluida) — ⏳ 50% Pendiente (Retorno)',
        badgeClass: 'bg-blue-500/20 text-blue-300 border border-blue-500/40 font-bold'
      }
    }
  }

  // TRASLADO IDA
  return {
    porcentaje: 100,
    devengado: montoTotal,
    pendiente: 0,
    estado: 'COMPLETO',
    label: '✓ 100% Devengado (Traslado Ida Realizado)',
    badgeClass: 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-bold'
  }
}

const resumenDevengadoTraslados = computed(() => {
  const traslados = lineasTraslado.value || []
  let totalPactado = 0
  let totalDevengado = 0
  let totalPendiente = 0

  traslados.forEach(l => {
    const res = calcularDevengadoTraslado(l)
    const pactado = Number(calcularSubtotalLinea(l)) || 0
    totalPactado += pactado
    totalDevengado += res.devengado
    totalPendiente += res.pendiente
  })

  const porcentajeGlobal = totalPactado > 0 ? Math.round((totalDevengado / totalPactado) * 100) : 0

  return {
    cantidadItems: traslados.length,
    totalPactado,
    totalDevengado,
    totalPendiente,
    porcentajeGlobal
  }
})

const abrirVisorReport = (report) => {
  reportSeleccionadoParaVisor.value = report
  modalVisorReportAbierto.value = true
}

const onReportValidado = (reportActualizado) => {
  cargarReportsProyecto()
}

const listaEquiposUnicosReports = computed(() => {
  const map = new Map()
  ;(reportsProyecto.value || []).forEach(r => {
    if (r.id_equipo && !map.has(r.id_equipo)) {
      map.set(r.id_equipo, {
        id_equipo: r.id_equipo,
        patente: r.equipo_patente || 'S/P',
        modelo: r.equipo_modelo || 'Grúa'
      })
    }
  })
  return Array.from(map.values())
})

const esProyectoPlataforma = computed(() => {
  if (actaPlataformaProyecto.value) return true
  const crm = opportunity.value?.json_field?.crm_v1 || {}
  const lineas = Array.isArray(crm.lineas_servicio) ? crm.lineas_servicio : []
  const tienePlat = lineas.some(l => esLineaPlataforma(l))
  return tienePlat || Number(opportunity.value?.id_empresa) === 11 || String(opportunity.value?.codi_proyecto || '').toUpperCase().startsWith('BMQ')
})

const reportsFiltrados = computed(() => {
  const list = reportsProyecto.value || []
  if (filtroEquipoReports.value === 'TODOS') return list
  return list.filter(r => Number(r.id_equipo) === Number(filtroEquipoReports.value))
})

const resumenKpiReports = computed(() => {
  const list = reportsFiltrados.value || []
  const dias = list.length
  const totalFacturables = list.reduce((sum, r) => sum + (Number(r.horas_facturables) || 0), 0)
  const totalSobretiempo = list.reduce((sum, r) => sum + (Number(r.horas_sobretiempo) || 0), 0)
  const validados = list.filter(r => r.estado_reporte === 'VALIDADO_ANALISTA').length
  const pendientes = list.filter(r => r.estado_reporte !== 'VALIDADO_ANALISTA').length
  
  let horometroRange = '---'
  if (list.length > 0) {
    const primerIni = list[0].horometro_inicio || '---'
    const ultimoFin = list[list.length - 1].horometro_termino || '---'
    horometroRange = `${primerIni} ➔ ${ultimoFin}`
  }

  return {
    dias,
    totalFacturables: totalFacturables.toFixed(1),
    totalSobretiempo: totalSobretiempo.toFixed(1),
    validados,
    pendientes,
    horometroRange
  }
})

// === NORMALIZACIÓN DE EVIDENCIAS FÍSICAS Y REGULARIZACIÓN MANUAL (REQ-1000) ===
const mostrarModalAdjuntarEvidencia = ref(false)
const reportParaEvidencia = ref(null)
const archivoEvidenciaSeleccionado = ref(null)
const archivoEvidenciaInputRef = ref(null)
const notasEvidenciaInput = ref('')
const guardandoEvidencia = ref(false)

const abrirModalAdjuntarEvidencia = (rep) => {
  reportParaEvidencia.value = rep
  archivoEvidenciaSeleccionado.value = null
  notasEvidenciaInput.value = ''
  mostrarModalAdjuntarEvidencia.value = true
  if (archivoEvidenciaInputRef.value) {
    archivoEvidenciaInputRef.value.value = ''
  }
}

const cerrarModalAdjuntarEvidencia = () => {
  mostrarModalAdjuntarEvidencia.value = false
  reportParaEvidencia.value = null
  archivoEvidenciaSeleccionado.value = null
  notasEvidenciaInput.value = ''
}

const onArchivoEvidenciaChange = (e) => {
  const file = e.target.files?.[0]
  if (file) {
    archivoEvidenciaSeleccionado.value = file
  }
}

const guardarEvidenciaFisica = async () => {
  if (!reportParaEvidencia.value?.id_reporte_avance || !archivoEvidenciaSeleccionado.value) return
  try {
    guardandoEvidencia.value = true
    const formData = new FormData()
    formData.append('archivo', archivoEvidenciaSeleccionado.value)
    formData.append('notas_evidencia', notasEvidenciaInput.value)

    const repId = reportParaEvidencia.value.id_reporte_avance
    const { data } = await apiAxios.post(`/operaciones/report/${repId}/adjuntar-respaldo-fisico`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    })

    if (data?.success) {
      alert('✅ Documento físico adjuntado y reporte validado exitosamente.')
      cerrarModalAdjuntarEvidencia()
      await cargarReportsProyecto()
      if (typeof cargarResumenEDP === 'function') {
        await cargarResumenEDP()
      }
    }
  } catch (err) {
    console.error('Error adjuntando evidencia física:', err)
    alert('❌ Error al subir documento: ' + (err.response?.data?.error || err.message))
  } finally {
    guardandoEvidencia.value = false
  }
}

const getUrlDocFisico = (idDoc) => {
  if (!idDoc) return '#'
  const isProd = typeof window !== 'undefined' && window.location.pathname.startsWith('/lg-gsp-prod')
  const base = (apiAxios.defaults.baseURL || (isProd ? 'https://servidor.leanglobal.cl/lg-gsp-prod/api' : 'https://servidor.leanglobal.cl/lg-gsp-dev/api')).replace(/\/$/, '')
  return `${base}/v1/storage/view/${idDoc}`
}

const getUrlReportPdf = (rep) => {
  if (!rep) return '#'
  const isProd = typeof window !== 'undefined' && window.location.pathname.startsWith('/lg-gsp-prod')
  const base = (apiAxios.defaults.baseURL || (isProd ? 'https://servidor.leanglobal.cl/lg-gsp-prod/api' : 'https://servidor.leanglobal.cl/lg-gsp-dev/api')).replace(/\/$/, '')
  if (rep.id_doc_pdf) {
    return `${base}/v1/storage/view/${rep.id_doc_pdf}`
  }
  return `${base}/operaciones/report/${rep.id_reporte_avance}/pdf`
}

// Modal Regularizar Reporte Manual
const mostrarModalRegularizarManual = ref(false)
const guardandoRegularizacion = ref(false)
const archivoRegularizarSeleccionado = ref(null)
const archivoRegularizarInputRef = ref(null)
const formRegularizar = ref({
  fecha_reporte: new Date().toISOString().split('T')[0],
  dia_correlativo: 1,
  id_equipo: null,
  hora_inicio: '08:00',
  hora_termino: '18:00',
  horas_colacion: 1.0,
  horometro_inicio: null,
  horometro_termino: null,
  odometro_inicio: null,
  odometro_termino: null,
  cliente_nombre: '',
  cliente_cargo: '',
  observacion_trabajo: ''
})

const abrirModalRegularizarManual = () => {
  let id = activeProjectId.value || props.proyectoId || currentProyectoId.value || route?.query?.id_proyecto || route?.query?.id
  if (typeof id === 'object' && id !== null) {
    id = id.id_proyecto || id.id || id.id_cotizacion
  }
  const nextDia = (reportsProyecto.value?.length || 0) + 1
  const firstEq = listaEquiposUnicosReports.value?.[0]?.id_equipo || null
  formRegularizar.value = {
    fecha_reporte: new Date().toISOString().split('T')[0],
    dia_correlativo: nextDia,
    id_equipo: firstEq,
    hora_inicio: '08:00',
    hora_termino: '18:00',
    horas_colacion: 1.0,
    horometro_inicio: null,
    horometro_termino: null,
    odometro_inicio: null,
    odometro_termino: null,
    cliente_nombre: '',
    cliente_cargo: '',
    observacion_trabajo: ''
  }
  archivoRegularizarSeleccionado.value = null
  mostrarModalRegularizarManual.value = true
}

const onArchivoRegularizarChange = (e) => {
  const file = e.target.files?.[0]
  if (file) {
    archivoRegularizarSeleccionado.value = file
  }
}

const guardarRegularizacionManual = async () => {
  let id = activeProjectId.value || props.proyectoId || currentProyectoId.value || route?.query?.id_proyecto || route?.query?.id
  if (typeof id === 'object' && id !== null) {
    id = id.id_proyecto || id.id || id.id_cotizacion
  }
  if (!id) return

  try {
    guardandoRegularizacion.value = true
    const formData = new FormData()
    formData.append('id_proyecto', id)
    Object.keys(formRegularizar.value).forEach(k => {
      if (formRegularizar.value[k] !== null && formRegularizar.value[k] !== undefined) {
        formData.append(k, formRegularizar.value[k])
      }
    })
    if (archivoRegularizarSeleccionado.value) {
      formData.append('archivo', archivoRegularizarSeleccionado.value)
    }

    const { data } = await apiAxios.post('/operaciones/report/regularizar-manual', formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    })

    if (data?.success) {
      alert('🎉 Reporte regularizado registrado exitosamente.')
      mostrarModalRegularizarManual.value = false
      await cargarReportsProyecto()
      if (typeof cargarResumenEDP === 'function') {
        await cargarResumenEDP()
      }
    }
  } catch (err) {
    console.error('Error regularizando reporte manual:', err)
    alert('❌ Error al regularizar reporte: ' + (err.response?.data?.error || err.message))
  } finally {
    guardandoRegularizacion.value = false
  }
}

// === FUNCIONES DE LIQUIDACIÓN Y EDP (Spec 38 & Spec 40) ===
const descargandoPdfEDP = ref(false)

const descargarDossierPdfGlobal = () => {
  let id = activeProjectId.value || props.proyectoId || currentProyectoId.value || route?.query?.id_proyecto || route?.query?.id
  if (typeof id === 'object' && id !== null) {
    id = id.id_proyecto || id.id || id.id_cotizacion
  }
  if (!id) return
  const isProd = typeof window !== 'undefined' && window.location.pathname.startsWith('/lg-gsp-prod')
  const base = (apiAxios.defaults.baseURL || (isProd ? 'https://servidor.leanglobal.cl/lg-gsp-prod/api' : 'https://servidor.leanglobal.cl/lg-gsp-dev/api')).replace(/\/$/, '')
  const pdfUrl = `${base}/operaciones/edp/proyecto/${id}/pdf`
  
  descargandoPdfEDP.value = true
  window.open(pdfUrl, '_blank')
  setTimeout(() => {
    descargandoPdfEDP.value = false
  }, 2500)
}

const cargarResumenEDP = async (projId) => {
  let id = projId || activeProjectId.value || props.proyectoId || currentProyectoId.value || route?.query?.id_proyecto || route?.query?.id
  if (typeof id === 'object' && id !== null) {
    id = id.id_proyecto || id.id || id.id_cotizacion
  }
  if (!id) return
  cargandoEDP.value = true
  try {
    const { data } = await apiAxios.get(`/operaciones/report/edp/resumen/${id}`)
    if (data?.success) {
      edpData.value = data.data
      if (data.data.liquidacion_guardada) {
        const liq = data.data.liquidacion_guardada
        formFacturacion.hes_oc_numero = liq.hes_oc_numero || ''
        formFacturacion.factura_numero = liq.factura_numero || ''
        formFacturacion.fecha_facturacion = liq.fecha_facturacion || new Date().toISOString().split('T')[0]
        formFacturacion.observaciones_facturacion = liq.observaciones_facturacion || ''
      }
    }
    // Candado Criptográfico FES en EDP (Spec 47)
    try {
      const itsRes = await apiAxios.get(`/operaciones/its/${id}`)
      if (itsRes?.data?.success && itsRes.data.data?.its) {
        itsEstadoActual.value = itsRes.data.data.its.estado_its || 'BORRADOR'
        if (itsEstadoActual.value !== 'CONCLUIDO' && pasoCierreActivo.value === 'factura') {
          pasoCierreActivo.value = 'its'
        }
        if (edpData.value) {
          edpData.value.its = itsRes.data.data.its
        }
      }
    } catch (itsErr) {
      console.warn('No se pudo verificar estado ITS para candado EDP:', itsErr)
    }
  } catch (err) {
    console.warn('Error al cargar resumen EDP:', err)
  } finally {
    cargandoEDP.value = false
  }
}

const guardarCierreFacturacion = async () => {
  let id = activeProjectId.value || props.proyectoId || currentProyectoId.value || route?.query?.id_proyecto || route?.query?.id
  if (typeof id === 'object' && id !== null) {
    id = id.id_proyecto || id.id || id.id_cotizacion
  }
  if (!id) return

  if (!formFacturacion.factura_numero) {
    alert('⚠️ Debes ingresar el N° de Factura Emitida para cerrar el servicio.')
    return
  }

  if (!window.confirm(`¿Confirmas declarar la OT como FACTURADA con Factura N° ${formFacturacion.factura_numero} y concluir el servicio?`)) {
    return
  }

  guardandoFacturacion.value = true
  try {
    const payload = {
      id_proyecto: id,
      hes_oc_numero: formFacturacion.hes_oc_numero,
      factura_numero: formFacturacion.factura_numero,
      fecha_facturacion: formFacturacion.fecha_facturacion,
      monto_facturado_neto: edpData.value?.resumen_financiero?.total_neto || 0,
      monto_facturado_bruto: edpData.value?.resumen_financiero?.total_bruto || 0,
      observaciones_facturacion: formFacturacion.observaciones_facturacion
    }

    const { data } = await apiAxios.post('/operaciones/report/edp/cerrar-facturacion', payload)
    if (data?.success) {
      alert('🎉 OT Declarada Facturada y Concluida Exitosamente.')
      estadoDbActual.value = 7
      cargarResumenEDP(id)
      cargarDatosCotizacion()
    }
  } catch (err) {
    console.error('Error al cerrar facturación:', err)
    alert('❌ Error al registrar facturación: ' + (err.response?.data?.error || err.message))
  } finally {
    guardandoFacturacion.value = false
  }
}

const viajesConvoyLista = computed(() => {
  const result = []
  const eqTotales = equiposAsignadosTotales.value || []
  
  eqTotales.forEach((eq, idx) => {
    const eqId = eq.id_equipo || eq.id
    const vjReal = getViajeDeEquipo(eqId)
    
    const chofer = (tripulacionAsignada.value || []).find(t => 
      t.equipo_asignado_id === eq.id_equipo || t.equipo_asignado_id === eq.patente
    )
    const choferUser = chofer?.id_user ? (usuarios.value || []).find(u => u.id_user === chofer.id_user) : null
    const choferNombre = vjReal?.chofer_nombre || choferUser?.nombre_user || choferUser?.name_user || 'Conductor Asignado'
    let projId = props.proyectoId || currentProyectoId.value || '69'
    if (typeof projId === 'object' && projId !== null) projId = projId.id_proyecto || '69'
    const token = vjReal?.token_viaje || `vj-${projId}-${eq.id_equipo || eq.patente || idx + 1}`

    result.push({
      token,
      id_equipo: eq.id_equipo,
      patente: vjReal?.patente || eq.patente || 'S/P',
      nombre_equipo: eq.nombre_equipo || vjReal?.modelo || eq.tipo,
      modelo: eq.tipo || vjReal?.tipo_equipo,
      chofer_id: chofer?.id_user || choferUser?.id_user || null,
      chofer_nombre: choferNombre,
      chofer_telefono: choferUser?.movil || choferUser?.telefono || choferUser?.celular || '',
      estado: (vjReal?.estado_trayecto === 'LLEGADO' || vjReal?.estado_viaje === 'ARRIBADO_FAENA') 
        ? 'ARRIBADO_FAENA' 
        : (vjReal ? 'EN_RUTA' : 'ASIGNADO'),
      viaje_real: vjReal
    })
  })

  // Agregar cualquier viaje en base de datos adicional
  ;(viajesProyecto.value || []).forEach(vj => {
    if (!result.some(r => r.token === vj.token_viaje || (r.patente && r.patente === vj.patente))) {
      result.push({
        token: vj.token_viaje,
        id_equipo: vj.id_equipo,
        patente: vj.patente || 'S/P',
        nombre_equipo: `${vj.marca || ''} ${vj.modelo || ''}`.trim() || 'Equipo de Flota',
        modelo: vj.tipo_equipo || 'Izaje',
        chofer_id: vj.chofer_id || null,
        chofer_nombre: vj.chofer_nombre || 'Conductor Asignado',
        chofer_telefono: vj.chofer_telefono || '',
        estado: (vj.estado_trayecto === 'LLEGADO' || vj.estado_viaje === 'ARRIBADO_FAENA') ? 'ARRIBADO_FAENA' : 'EN_RUTA',
        viaje_real: vj
      })
    }
  })

  return result
})

const getTelefonoConductor = (vj) => {
  if (!vj) return ''
  if (vj.chofer_telefono || vj.operador_telefono) return vj.chofer_telefono || vj.operador_telefono
  const choferId = vj.chofer_id || vj.operador_id
  if (choferId && usuarios.value) {
    const u = usuarios.value.find(user => String(user.id_user) === String(choferId) || String(user.id) === String(choferId))
    if (u && (u.movil || u.telefono || u.celular)) return u.movil || u.telefono || u.celular
  }
  if (vj.chofer_nombre && usuarios.value) {
    const nombreNorm = vj.chofer_nombre.toLowerCase().trim()
    const u = usuarios.value.find(user => {
      const un = (user.nombre_user || user.name_user || user.name || '').toLowerCase()
      return un && (un.includes(nombreNorm) || nombreNorm.includes(un))
    })
    if (u && (u.movil || u.telefono || u.celular)) return u.movil || u.telefono || u.celular
  }
  return ''
}

const abrirModalDespachoWhatsApp = (tipo, vehiculo = null) => {
  const p = opportunity.value || {}
  const targetVehiculo = vehiculo || (viajesConvoyLista.value?.length ? viajesConvoyLista.value[0] : null) || {}
  const fono = getTelefonoConductor(targetVehiculo)

  const isProd = typeof window !== 'undefined' && window.location.pathname.startsWith('/lg-gsp-prod')
  const baseApp = isProd ? 'https://servidor.leanglobal.cl/lg-gsp-prod' : 'https://servidor.leanglobal.cl/lg-gsp-dev'

  datosWhatsAppModal.value = {
    tipo: tipo,
    operador_nombre: targetVehiculo.chofer_nombre || 'Operador Asignado',
    operador_id: targetVehiculo.chofer_id || null,
    cargo: targetVehiculo.modelo || 'Operador de Maquinaria',
    telefono: fono,
    patente: targetVehiculo.patente || 'S/P',
    modelo: targetVehiculo.nombre_equipo || targetVehiculo.modelo || 'Grúa San Pablo',
    codi_proyecto: p.codi_proyecto || 'OT-GSP',
    nombre_cliente: p.nombre_cliente || 'Mandante',
    token: targetVehiculo.token || `vj-${p.id_proyecto || 'ot'}-${targetVehiculo.id_equipo || '1'}`,
    url: tipo === 'REPORTE'
      ? `${baseApp}/viaje/${targetVehiculo.token || 'vj-demo-1234'}?fase=reporte`
      : `${baseApp}/viaje/${targetVehiculo.token || 'vj-demo-1234'}`
  }
  modalWhatsAppVisible.value = true
}

const onWhatsAppDespachado = (evento) => {
  console.log('WhatsApp despachado con éxito:', evento)
}

const copiarEnlaceViaje = (token) => {
  const isProd = typeof window !== 'undefined' && window.location.pathname.startsWith('/lg-gsp-prod')
  const baseApp = isProd ? 'https://servidor.leanglobal.cl/lg-gsp-prod' : 'https://servidor.leanglobal.cl/lg-gsp-dev'
  const url = `${baseApp}/viaje/${token}`
  if (navigator.clipboard) {
    navigator.clipboard.writeText(url)
    alert(`📋 Enlace copiado al portapapeles:\n\n${url}\n\nPuedes enviarlo al conductor por WhatsApp o SMS.`)
  } else {
    prompt('Copia este enlace para el conductor:', url)
  }
}

const abrirWebViaje = (token) => {
  const isProd = typeof window !== 'undefined' && window.location.pathname.startsWith('/lg-gsp-prod')
  const baseApp = isProd ? 'https://servidor.leanglobal.cl/lg-gsp-prod' : 'https://servidor.leanglobal.cl/lg-gsp-dev'
  const url = `${baseApp}/viaje/${token}`
  window.open(url, '_blank')
}

let autoPollTimer = null
watch(() => operacionesSubTab.value, (newTab) => {
  if (newTab === 'asignacion') {
    if (!operacionesAssignment.value.fecha_salida_plan || !operacionesAssignment.value.fecha_fin_plan) {
      const { iniFecha, iniHora, finFecha, finHora } = obtenerFechasComercialesDefecto()
      if (!operacionesAssignment.value.fecha_salida_plan && iniFecha) {
        operacionesAssignment.value.fecha_salida_plan = iniFecha
        operacionesAssignment.value.hora_salida_plan = iniHora
      }
      if (!operacionesAssignment.value.fecha_fin_plan && finFecha) {
        operacionesAssignment.value.fecha_fin_plan = finFecha
        operacionesAssignment.value.hora_fin_plan = finHora
      }
      propagarFechasPlanificadas()
    }
    sincronizarTrasladosComerciales()
    cargarExpedientesAsignados()
  } else if (newTab === 'acreditaciones' || newTab === 'dossier_acreditacion') { cargarExpedientesAsignados() } else if (newTab === 'liquidacion') { cargarResumenEDP()
    cargarExpedientesAsignados()
  }
  if (newTab === 'preparacion_salida') {
    cargarExpedientesAsignados()
    sincronizarInspeccionesPWA()
    cargarViajesProyecto()
    if (!autoPollTimer) {
      autoPollTimer = setInterval(() => {
        sincronizarInspeccionesPWA()
        cargarViajesProyecto()
      }, 8000)
    }
  } else {
    if (autoPollTimer) {
      clearInterval(autoPollTimer)
      autoPollTimer = null
    }
  }
}, { immediate: true })

watch(() => tripulacionAsignada.value, () => {
  cargarExpedientesAsignados()
}, { deep: true })

watch(() => equiposAsignadosLista.value, () => {
  cargarExpedientesAsignados()
}, { deep: true })

const aprobarSolicitudCopec = (sol) => {
  if (!sol.id_autorizacion_input) {
    alert('⚠️ Debes ingresar un ID / Código de Autorización Copec.')
    return
  }
  alert(`✅ Tarjeta Copec Habilitada Exitosamente para ${sol.patente}.\nID Autorización: ${sol.id_autorizacion_input}\nEl conductor ya puede cargar combustible en la estación.`)
  solicitudesCopecPendientes.value = solicitudesCopecPendientes.value.filter(s => s !== sol)
}

const confirmarAsignacionOT = async () => {
  // VALIDACIÓN STRICTA DE RIGGER
  if (opportunity.value.requiere_rigger) {
    const tieneRigger = tripulacionAsignada.value.some(t => t.id_user && t.cargo === 'Rigger') || 
                        linesEquiposPrincipales.value.some(l => l.rigger_asignado_id) || 
                        operacionesAssignment.value.rigger_id
    if (!tieneRigger) {
      alert('⚠️ Requerimiento Obligatorio: La Oportunidad exige un Rigger certificado. Debes Asignar un Rigger en la Tripulación.')
      return
    }
  }

  // Validación: Conductores para vehículos asignados
  const equiposSinConductor = [];
  const lPrincipalVal = linesEquiposPrincipales.value || [];
  
  // 1. Validar Flota Principal (Segmento 1 - Excluye Plataformas que no llevan operador)
  lPrincipalVal.forEach(l => {
    if (l && !esLineaPlataforma(l) && l.equipo_asignado_id && !l.operador_asignado_id) {
      const eqObj = getEquipoObj(l.equipo_asignado_id);
      const pat = eqObj?.patente || l.equipo_asignado_id;
      const nom = eqObj?.nombre_equipo || eqObj?.modelo || l.descripcion || l.subcategoria || l.tipo || 'Equipo Principal';
      equiposSinConductor.push(`${pat} (${nom})`);
    }
  });

  // 2. Validar Equipos de Traslado (Segmento 2)
  if (Array.isArray(operacionesAssignment.value?.equipos_extra)) {
    operacionesAssignment.value.equipos_extra.forEach((eqEx, idx) => {
      const eqId = (typeof eqEx === 'object' && eqEx !== null) ? eqEx.id_equipo : eqEx
      const choferId = (typeof eqEx === 'object' && eqEx !== null) ? eqEx.chofer_id : null
      if (eqId && !choferId && !esEquipoRemolqueOImplemento(eqEx)) {
        const eqObj = getEquipoObj(eqId)
        const pat = eqObj?.patente || eqId
        const nom = eqObj?.nombre_equipo || eqObj?.modelo || eqEx.descripcion || eqEx.subcategoria || `Vehículo Traslado #${idx + 1}`
        equiposSinConductor.push(`${pat} (${nom})`)
      }
    })
  }

  if (equiposSinConductor.length > 0) {
    const continuar = confirm(`⚠️ Verificación Operativa:\nLos siguientes equipos asignados no tienen un Conductor / Operador asociado en la Tripulación:\n• ${equiposSinConductor.join('\n• ')}\n\n¿Deseas confirmar la OT de todas formas?`)
    if (!continuar) return
  }
  try {
    const token = localStorage.getItem('token') || ''
    const currentUser = JSON.parse(localStorage.getItem('user') || '{}')
    const projectId = props.proyectoId || currentProyectoId.value

    // Construcción del Payload Relacional Atómico Único (SSOT PostgreSQL)
    const payloadOperativa = {
      equipos_principales: (linesEquiposPrincipales.value || []).map(l => ({
        id_equipo: l.equipo_asignado_id,
        equipo_asignado_id: l.equipo_asignado_id,
        operador_asignado_id: l.operador_asignado_id,
        rigger_asignado_id: l.rigger_asignado_id,
        turnos_operadores: l.turnos_operadores || [],
        fecha_plan_ini: l.fecha_plan_ini,
        fecha_plan_fin: l.fecha_plan_fin,
        descripcion: l.descripcion || l.subcategoria || l.tipo || 'Grúa Principal'
      })),
      equipos_auxiliares: (operacionesAssignment.value.equipos_extra || []).map((ex, idx) => ({
        id_equipo: typeof ex === 'object' ? ex.id_equipo : ex,
        chofer_id: typeof ex === 'object' ? ex.chofer_id : null,
        fecha_plan_ini: ex.fecha_plan_ini,
        fecha_plan_fin: ex.fecha_plan_fin,
        descripcion: ex.descripcion || ex.subcategoria || ex.tipo || `Vehículo Traslado #${idx + 1}`
      })),
      especialistas: (especialistasTerreno.value || []).map(esp => ({
        id_user: esp.id_user,
        cargo: esp.cargo,
        fecha_plan_ini: esp.fecha_plan_ini,
        fecha_plan_fin: esp.fecha_plan_fin
      })),
      fecha_salida_plan: operacionesAssignment.value.fecha_salida_plan,
      hora_salida_plan: operacionesAssignment.value.hora_salida_plan,
      fecha_fin_plan: operacionesAssignment.value.fecha_fin_plan,
      hora_fin_plan: operacionesAssignment.value.hora_fin_plan,
      confirmar_ot: true
    }

    // Guardado Atómico Transaccional en Base de Datos Relacional
    await apiAxios.put(`/proyectos/${projectId}/asignaciones/operativa`, payloadOperativa, {
      headers: { Authorization: `Bearer ${token}` }
    })

    // Actualización de estado local UI
    asignacionConfirmada.value = true
    opportunity.value.id_proyecto_estado = ESTADOS_DB.PREPARACION_PATIO
    operacionesSubTab.value = 'preparacion_salida'
    
    // Notification for Comercial
    const comercialEmail = currentUser.email || 'sgajardoc@gmail.com'
    const htmlComercial = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background-color: #0f172a; color: #ffffff; padding: 25px; border-radius: 16px; border: 1px solid #1e293b;">
        <h2 style="color: #10b981;">OT Confirmada y en Preparación</h2>
        <p>Los recursos técnicos y humanos han sido asignados exitosamente al servicio de la cotización <strong>${antecedentes.value.identificador_formal || 'COT'}</strong>.</p>
        <p>El proyecto ha avanzado a la fase de <strong>Preparación de Patio / Despacho a Terreno</strong>.</p>
      </div>
    `
    apiAxios.post('/message', {
      para: comercialEmail,
      asunto: `🚜 OT Confirmada: ${antecedentes.value.identificador_formal || 'COT'} en Preparación de Patio`,
      cuerpo: htmlComercial,
      html: htmlComercial
    }).catch(e => console.warn(e))
    registrarTrazaCorreo('COMERCIAL', comercialEmail, 'OT Confirmada', 'Notificación a Comercial sobre OT Confirmada')
    
    isDirty.value = false
    
    // Notificación por correo estilo propuesta a la tripulación
    const equipoNombre = listaEquiposMaster.value.find(e => e.id_equipo === operacionesAssignment.value.equipo_id)?.nombre_equipo || operacionesAssignment.value.equipo_id
    const idsTripulacion = [operacionesAssignment.value.operador_id, operacionesAssignment.value.rigger_id, operacionesAssignment.value.chofer_id].filter(Boolean)
    const targetUsers = usuarios.value.filter(u => idsTripulacion.includes(u.id_user) && u.email)

    const htmlBody = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background-color: #0f172a; color: #ffffff; padding: 25px; border-radius: 16px; border: 1px solid #1e293b;">
        <div style="border-bottom: 2px solid #3b82f6; padding-bottom: 15px; margin-bottom: 20px;">
          <h2 style="color: #3b82f6; margin: 0; font-size: 22px;">GRÚAS SAN PABLO</h2>
          <p style="color: #94a3b8; margin: 5px 0 0 0; font-size: 13px;">Asignación de Recursos para Servicio Operacional</p>
        </div>
        <div style="font-size: 14px; line-height: 1.6; color: #e2e8f0; margin-bottom: 25px; background-color: #020617; border-left: 4px solid #3b82f6; padding: 18px; border-radius: 10px;">
          Estimado Integrante de Tripulación,<br><br>
          Ha sido asignado al servicio operacional correspondiente a la Orden de Trabajo <strong>${antecedentes.value.identificador_formal || 'COT'}</strong>.<br><br>
          <strong>Detalles del Servicio:</strong><br>
          • Cliente: <strong>${clienteSeleccionado.value?.razon_social || opportunity.value.rut_cliente}</strong><br>
          • Obra: <strong>${siteVisit.value.obra_nombre || 'En Terreno'}</strong> (${siteVisit.value.obra_ciudad || ''})<br>
          • Dirección: <strong>${siteVisit.value.obra_direccion || 'Ver en Mapa'}</strong><br>
          • Equipo Asignado: <strong>${equipoNombre}</strong><br>
          • Fecha Salida Base: <strong>${operacionesAssignment.value.fecha_salida_plan || 'Por definir'}</strong> a las <strong>${operacionesAssignment.value.hora_salida_plan || '08:00'} hrs</strong><br>
        <div style="border-top: 1px solid #1e293b; padding-top: 15px; text-align: center; font-size: 11px; color: #64748b;">
          Grúas San Pablo S.A. | Coordinación de Operaciones
        </div>
      </div>
    `

    const isProdEnv = typeof window !== 'undefined' && (
      window.location.pathname.startsWith('/lg-gsp-prod') ||
      window.location.pathname.startsWith('/pwa-gsp-prod')
    )
    const wspBaseUrl = isProdEnv ? 'https://servidor.leanglobal.cl/lg-gsp-prod/whatsapp' : 'https://servidor.leanglobal.cl/lg-gsp-dev/whatsapp'

    targetUsers.forEach(u => {
      apiAxios.post('/message', {
        para: u.email,
        asunto: `🚜 Asignación de Servicio OT: ${antecedentes.value.identificador_formal || 'COT'} - ${equipoNombre}`,
        cuerpo: htmlBody,
        html: htmlBody
      }).catch(e => console.warn(`Error enviando correo a ${u.email}:`, e))

      registrarTrazaCorreo(
        'TRIPULACION',
        u.email,
        `🚜 Asignación de Servicio OT: ${antecedentes.value.identificador_formal || 'COT'} - ${equipoNombre}`,
        `Notificación de asignación enviada a integrante de tripulación`
      )

      // Notificación WhatsApp a Tripulación (REQ-804)
      let uFono = String(u.movil || u.telefono || u.celular || u.cel_personal || '').replace(/\D/g, '')
      if (uFono.startsWith('56') && uFono.length > 9) {
        // ok
      } else if (uFono.length === 9 && uFono.startsWith('9')) {
        uFono = '56' + uFono
      }
      if (uFono && uFono.length >= 11) {
        const rolTexto = u.id_user === operacionesAssignment.value.operador_id ? 'Operador' : (u.id_user === operacionesAssignment.value.rigger_id ? 'Rigger' : 'Tripulante')
        const wspTexto = `👷 *GRÚAS SAN PABLO - ASIGNACIÓN DE FAENA*\n\nEstimado(a) *${u.name_frst || u.nombre_user || 'Tripulante'}* (${rolTexto}):\nHa sido asignado al servicio operacional:\n\n📋 *OT:* ${antecedentes.value.identificador_formal || 'COT'}\n🚚 *Equipo:* ${equipoNombre}\n🏢 *Cliente:* ${clienteSeleccionado.value?.razon_social || opportunity.value.rut_cliente}\n📍 *Obra:* ${siteVisit.value.obra_nombre || 'En Terreno'} (${siteVisit.value.obra_ciudad || ''})\n⏰ *Salida Planificada:* ${operacionesAssignment.value.fecha_salida_plan || ''} a las ${operacionesAssignment.value.hora_salida_plan || '08:00'} hrs.\n\n_Coordinación de Operaciones Grúas San Pablo._`

        axios.post(`${wspBaseUrl}/enviar`, {
          numero: uFono,
          mensaje: wspTexto
        }, { headers: { 'Content-Type': 'application/json' }, timeout: 15000 }).catch(err => {
          console.warn(`[WSP] Fallo WhatsApp tripulación a ${u.email}:`, err.message)
        })
      }
    })

    // Notificación explícita al Coordinador de Patio
    const patioEmail = 'coordinador_patio@leanglobal.cl'
    apiAxios.post('/message', {
      para: patioEmail,
      asunto: `📦 Notificación a Patio: Preparación de Salida OT ${antecedentes.value.identificador_formal || 'COT'} - ${equipoNombre}`,
      cuerpo: htmlBody,
      html: htmlBody
    }).catch(e => console.warn(`Error enviando correo a patio:`, e))

    registrarTrazaCorreo(
      'PATIO',
      patioEmail,
      `📦 Notificación a Patio: Preparación de Salida OT ${antecedentes.value.identificador_formal || 'COT'} - ${equipoNombre}`,
      `Notificación automática de inicio de preparación de salida enviada al Coordinador de Patio`
    )

    await sincronizarViajesAsignadosConBackend(projectId)

    // Evento complementario no bloqueante: Notificar y solicitar V°B° a Gerencia (Omar) con links a Cotización y OT
    if (!esRequerimientoInternoActual.value) {
      await solicitarVbGerenciaOmar({ silencioso: true })
    }

    alert('🚀 Asignación de Recursos Confirmada y notificada a la tripulación, al Coordinador de Patio y a Gerencia (con enlaces a Cotización y OT).\n\nAvanzando a la etapa: Preparación de Salida.')
  } catch (error) {
    console.error('Error al confirmar asignación OT:', error)
    alert('Error al confirmar la asignación de recursos para la OT.')
  }
}

const resolverTipoTrayectoEquipo = (idEquipo) => {
  const allLines = lines.value || []
  const lineaEq = allLines.find(l =>
    l.tipo === 'TRASLADOS' && String(l.equipo_asignado_id || '') === String(idEquipo || '')
  )
  if (lineaEq && String(lineaEq.unidad || '').toUpperCase().includes('RETORNO')) {
    return 'RETORNO'
  }
  const extraEq = (operacionesAssignment.value?.equipos_extra || []).find(ex =>
    ex && typeof ex === 'object' && String(ex.id_equipo || '') === String(idEquipo || '')
  )
  if (extraEq && String(extraEq.unidad || '').toUpperCase().includes('RETORNO')) {
    return 'RETORNO'
  }
  const lineasTras = allLines.filter(l => l.tipo === 'TRASLADOS')
  if (lineasTras.length > 0 && lineasTras.every(l => String(l.unidad || '').toUpperCase().includes('RETORNO'))) {
    return 'RETORNO'
  }
  return 'IDA'
}

const sincronizarViajesAsignadosConBackend = async (projectId) => {
  if (!projectId) return
  try {
    const resViajes = await apiAxios.get(`/viajes/proyecto/${projectId}`).catch(() => ({ data: { data: [] } }))
    const existentes = Array.isArray(resViajes.data?.data) ? resViajes.data.data : []
    const yaTieneViaje = (eqId, trayecto) => existentes.some(v => Number(v.id_equipo) === Number(eqId) && String(v.tipo_trayecto || 'IDA').toUpperCase() === trayecto)

    // 1. Equipos principales (excepto plataformas sin operador)
    for (const l of (linesEquiposPrincipales.value || [])) {
      if (esLineaPlataforma(l)) continue
      const eqId = l.equipo_asignado_id || l.equipo_id
      const opId = l.operador_asignado_id || operacionesAssignment.value?.operador_id
      const trayecto = resolverTipoTrayectoEquipo(eqId)
      if (eqId && opId && !yaTieneViaje(eqId, trayecto)) {
        await apiAxios.post('/operaciones/viaje/asignar', {
          id_proyecto: Number(projectId),
          id_equipo: Number(eqId),
          id_user_chofer: Number(opId),
          tipo_trayecto: trayecto
        }).catch(e => console.warn('No se pudo auto-registrar viaje de equipo principal:', e))
      }
    }

    // 2. Vehículos de traslado / apoyo logístico (equipos_extra)
    const extras = Array.isArray(operacionesAssignment.value?.equipos_extra) ? operacionesAssignment.value.equipos_extra : []
    for (const ex of extras) {
      if (esEquipoRemolqueOImplemento(ex)) continue;
      const eqId = typeof ex === 'object' ? ex?.id_equipo : null
      const chId = typeof ex === 'object' ? ex?.chofer_id : null
      const trayecto = resolverTipoTrayectoEquipo(eqId)
      if (eqId && chId && !yaTieneViaje(eqId, trayecto)) {
        await apiAxios.post('/operaciones/viaje/asignar', {
          id_proyecto: Number(projectId),
          id_equipo: Number(eqId),
          id_user_chofer: Number(chId),
          tipo_trayecto: trayecto
        }).catch(e => console.warn('No se pudo auto-registrar viaje de camión de traslado:', e))
      }
    }
  } catch (err) {
    console.warn('Error sincronizando viajes asignados con backend:', err)
  }
}

const notificarControlCalidad = async () => {
  preparacionSalidaState.value.cc_notificado = true
  preparacionSalidaState.value.cc_fecha_notificacion = new Date().toISOString()
  
  registrarTrazaCorreo(
    'CONTROL_CALIDAD',
    'calidad@arriendosanpablo.cl, sgajardoc@gmail.com',
    `🛡️ Requerimientos de Calidad OT: ${antecedentes.value.identificador_formal || 'COT'}`,
    `Notificación a Control de Calidad con notas de riesgo: "${preparacionSalidaState.value.cc_notas_riesgo || 'Sin observaciones de riesgo'}"`
  )
  
  const token = localStorage.getItem('token') || ''
  const payload = buildPayload()
  
  const projectId = props.proyectoId || currentProyectoId.value
  await apiAxios.put(`/proyectos/${projectId}`, payload, {
    headers: { Authorization: `Bearer ${token}` }
  })
  
  alert('🟢 Control de Calidad notificado formalmente por correo y traza registrada en sistema.')
}

const reiniciarInspeccionesPatio = async () => {
  if (!confirm('¿Desea limpiar las inspecciones creadas para este proyecto para volver a asignarlas desde cero?')) return
  preparacionSalidaState.value.inspecciones_patio = {}
  preparacionSalidaState.value.patio_programado = false
  preparacionSalidaState.value.patio_checklist_completado = false
  
  const token = localStorage.getItem('token') || ''
  const payload = buildPayload()
  const projectId = props.proyectoId || currentProyectoId.value
  await apiAxios.put(`/proyectos/${projectId}`, payload, {
    headers: { Authorization: `Bearer ${token}` }
  })
  alert('🧹 Inspecciones de patio limpiadas. Puedes volver a asignarlas desde cero.')
}

const eliminarInspeccionEquipo = async (eqId) => {
  const ins = getInspeccionEquipo(eqId)
  if (!confirm(`¿Desea eliminar la inspección #${ins.id_survey || ''} de la base de datos y volver a asignarla?`)) return
  
  if (ins.id_survey) {
    try {
      await apiAxios.post('/survey/DelSurvey/', { id_survey: ins.id_survey })
    } catch (delErr) {
      console.warn(`Error al eliminar survey #${ins.id_survey}:`, delErr)
    }
  }
  
  if (!preparacionSalidaState.value.inspecciones_patio) {
    preparacionSalidaState.value.inspecciones_patio = {}
  }
  
  const op = getOperadorAsignadoAEquipo(eqId)
  preparacionSalidaState.value.inspecciones_patio[eqId] = {
    id_equipo: eqId,
    operador_id: op?.id_user || null,
    jefe_patio_id: op?.id_user || null,
    fecha_inspeccion_plan: new Date().toISOString().split('T')[0],
    hora_inspeccion_plan: '07:30',
    patio_programado: false,
    patio_checklist_completado: false,
    id_survey: null,
    id_doc_pdf: null
  }
  
  const token = localStorage.getItem('token') || ''
  const payload = buildPayload()
  const projectId = props.proyectoId || currentProyectoId.value
  await apiAxios.put(`/proyectos/${projectId}`, payload, {
    headers: { Authorization: `Bearer ${token}` }
  })
  
  alert(`🧹 Inspección reseteada. Ya puedes volver a asignarla.`)
}

const programarInspeccionPatioEquipo = async (eqId) => {
  const ins = getInspeccionEquipo(eqId)
  const opAsignado = getOperadorAsignadoAEquipo(eqId)
  const operadorId = opAsignado?.id_user || ins.operador_id || ins.jefe_patio_id
  if (!operadorId) {
    alert('⚠️ Por favor asigne primero el Operador/Conductor para este equipo en la Asignación de Recursos (Pestaña C) o selecciónelo en el desplegable.')
    return
  }

  const token = localStorage.getItem('token') || ''
  const currentUser = JSON.parse(localStorage.getItem('user') || '{}')
  const projectId = props.proyectoId || currentProyectoId.value
  const eqNombre = getNombreEquipoAsignado(eqId)
  const eqPpu = getPatenteEquipoAsignado(eqId)
  const empClienteId = selectedClient.value?.id_empresa || opportunity.value?.id_empresa_cliente || opportunity.value?.id_empresa || 1

  let createdSurveyId = null

  // 1. Creación formal de la Inspección con Template 76 (TMPL-GSP-CHK-EQUIPOS) con id_flow_tmpl = 1 y estructuras completas (idéntico a Visita Terreno)
  try {
    let bodySeed = { segmentos: [] }
    let headerSeed = {}
    let approvalSeed = {}
    let idFlowTmpl = 1

    try {
      const tmplRes = await apiAxios.get('/servicio/leanglobal/obtenerTemplates')
      const templates = Array.isArray(tmplRes.data) ? tmplRes.data : []
      const template = templates.find(t => Number(t.id_template) === 76 || t.codi_template_srv === 'TMPL-GSP-CHK-EQUIPOS')
      if (template) {
        bodySeed = typeof template.body_seed === 'string' ? JSON.parse(template.body_seed) : (template.body_seed || { segmentos: [] })
        headerSeed = typeof template.header_seed === 'string' ? JSON.parse(template.header_seed) : (template.header_seed || {})
        approvalSeed = typeof template.approval_seed === 'string' ? JSON.parse(template.approval_seed) : (template.approval_seed || {})
        idFlowTmpl = Number(template.id_flow_tmpl) || 1
      }
    } catch (eTmpl) {
      console.warn("No se pudo obtener el template 76 desde la API, usando respaldo", eTmpl)
    }

    // Inyectar datos de la máquina y cliente en el bodySeed y body_exec como labels estáticos
    const eqObj = getEquipoObj(eqId) || {}
    const eqCategoria = eqObj.tipo || eqObj.familia || eqObj.categoria || (linesValidas.value.find(l => (l.equipo_asignado_id === eqId || l.equipo_id === eqId))?.tipo) || 'Equipo de Servicio'
    const eqSubcategoria = eqObj.subcategoria || eqObj.modelo || (linesValidas.value.find(l => (l.equipo_asignado_id === eqId || l.equipo_id === eqId))?.subcategoria) || eqObj.nombre_equipo || 'General'
    const eqPatente = (eqObj.patente || eqObj.ppu || eqPpu || '').toUpperCase().trim()

    bodySeed.id_equipo = eqId
    bodySeed.equipo_nombre = eqNombre
    bodySeed.equipo_ppu = eqPatente
    bodySeed.patente = eqPatente
    bodySeed.categoria = eqCategoria
    bodySeed.subcategoria = eqSubcategoria
    bodySeed.id_proyecto = parseInt(projectId)
    bodySeed.id_empresa_cliente = parseInt(empClienteId)
    bodySeed.identificador_formal = antecedentes.value.identificador_formal || 'OT'
    bodySeed.labels_estaticos = {
      categoria: eqCategoria,
      subcategoria: eqSubcategoria,
      patente: eqPatente
    }

    // Pre-llenar y transformar de comboBox a solo lectura SYSTEM los atributos del segmento DATOS GENERALES
    if (Array.isArray(bodySeed.segmentos)) {
      bodySeed.segmentos.forEach(seg => {
        if (Array.isArray(seg.attributes)) {
          seg.attributes.forEach(attr => {
            const label = (attr.label || attr.text || '').toUpperCase()
            if (label.includes('PATENTE') || label.includes('PPU')) {
              attr.type = 'textField'
              attr.roles = ['SYSTEM']
              attr.default = eqPatente
              attr.value = eqPatente
              delete attr.values
            } else if (label.includes('SUBCATEGORIA') || (label.includes('MODELO') && label.includes('EQUIPO'))) {
              attr.type = 'textField'
              attr.roles = ['SYSTEM']
              attr.default = eqSubcategoria
              attr.value = eqSubcategoria
              delete attr.values
            } else if (label.includes('CATEGORIA') && label.includes('EQUIPO')) {
              attr.type = 'textField'
              attr.roles = ['SYSTEM']
              attr.default = eqCategoria
              attr.value = eqCategoria
              delete attr.values
            } else if ((label.includes('NUMERO') || label.includes('NRO')) && (label.includes('OT') || label.includes('PROYECTO'))) {
              const otCod = antecedentes.value.identificador_formal || 'OT'
              attr.type = 'textField'
              attr.roles = ['SYSTEM']
              attr.default = otCod
              attr.value = otCod
              delete attr.values
            } else if (label.includes('TIPO DE MOVIMIENTO')) {
              attr.type = 'textField'
              attr.roles = ['SYSTEM']
              attr.default = 'SALIDA'
              attr.value = 'SALIDA'
              delete attr.values
            }
          })
        }
      })
    }

    const fechaPlan = ins.fecha_inspeccion_plan ? `${ins.fecha_inspeccion_plan}T${ins.hora_inspeccion_plan || '07:30'}:00` : new Date().toISOString()

    const srvPayload = {
      id_template: 76,
      id_flow_tmpl: idFlowTmpl,
      id_tipo_srv: 1,
      id_user: parseInt(operadorId),
      id_user_creacion: currentUser.id_user || 1,
      id_proyecto: parseInt(projectId),
      id_empresa_cliente: parseInt(empClienteId),
      estado_srv: 'Creado',
      header_seed: JSON.stringify(headerSeed),
      body_seed: JSON.stringify(bodySeed),
      approval_seed: JSON.stringify(approvalSeed),
      header_exec: JSON.stringify(headerSeed),
      body_exec: JSON.stringify(bodySeed),
      approval_exec: JSON.stringify(approvalSeed),
      fecha_plan_ini: fechaPlan,
      fecha_plan_fin: fechaPlan
    }

    const { data: srvRes } = await apiAxios.post('/survey', srvPayload, {
      headers: { Authorization: `Bearer ${token}` }
    })
    
    createdSurveyId = srvRes?.idSurvey || srvRes?.id_survey
  } catch (errSrv) {
    console.warn('Error al crear la inspección formal de Template 76:', errSrv)
  }

  if (!preparacionSalidaState.value.inspecciones_patio) {
    preparacionSalidaState.value.inspecciones_patio = {}
  }

  // Mutación reactiva explícita para Vue 3
  preparacionSalidaState.value.inspecciones_patio[eqId] = {
    ...ins,
    operador_id: parseInt(operadorId),
    jefe_patio_id: parseInt(operadorId),
    id_survey: createdSurveyId || ins.id_survey || null,
    id_template: 76,
    codi_template_srv: 'TMPL-GSP-CHK-EQUIPOS',
    name_template_srv: 'Check List Entrada y Salida Equipos',
    patio_programado: true
  }

  preparacionSalidaState.value.inspecciones_patio = { ...preparacionSalidaState.value.inspecciones_patio }
  preparacionSalidaState.value.patio_programado = true

  const opUser = (usuarios.value || []).find(u => u.id_user === parseInt(operadorId)) || (usuariosEnroladosFes.value || []).find(u => u.id_user === parseInt(operadorId))
  registrarTrazaCorreo(
    'OPERADOR_PATIO_PWA',
    opUser?.email || 'operador@leanglobal.cl',
    `🚜 Inspección Pre-Uso Asignada (${eqNombre}): ${antecedentes.value.identificador_formal || 'COT'}`,
    `Checklist de Salida de Patio (Template 76) programado para el operador ${opUser?.nombre_user || opUser?.name_frst || 'Asignado'} el ${ins.fecha_inspeccion_plan} a las ${ins.hora_inspeccion_plan} hrs. Survey ID: #${createdSurveyId || 'Asignado'}`
  )

  const payload = buildPayload()
  await apiAxios.put(`/proyectos/${projectId}`, payload, {
    headers: { Authorization: `Bearer ${token}` }
  })
  
  alert(`🟢 Inspección de Patio #${createdSurveyId || ''} creada y asignada exitosamente al Operador de ${eqNombre}.\n\nHaz clic en "📄 Ver PDF" cuando esté firmada, o en "👁️ Ver en Pantalla" para consultar la encuesta.`)
}

const confirmarInspeccionSalidaPatioEquipo = async (eqId) => {
  const ins = getInspeccionEquipo(eqId)
  ins.patio_checklist_completado = true
  
  const allCompletado = equiposAsignadosLista.value.every(e => getInspeccionEquipo(e).patio_checklist_completado)
  if (allCompletado) {
    preparacionSalidaState.value.patio_checklist_completado = true
    preparacionSalidaState.value.patio_contrapesos_cargados = true
    preparacionSalidaState.value.patio_aparejos_cargados = true
  }
  
  const token = localStorage.getItem('token') || ''
  const payload = buildPayload()
  
  const projectId = props.proyectoId || currentProyectoId.value
  await apiAxios.put(`/proyectos/${projectId}`, payload, {
    headers: { Authorization: `Bearer ${token}` }
  })
  
  const eqNombre = getNombreEquipoAsignado(eqId)
  alert(`🟢 Check List Operativo Digital de Patio confirmado para ${eqNombre}.`)
}

const autorizandoSalidaId = ref(null)

const getLinkViajeOperador = (eqId) => {
  const ins = getInspeccionEquipo(eqId)
  const token = ins?.token_viaje || ('vj-' + (antecedentes.value.identificador_formal || 'gsp').toLowerCase().replace(/[^a-z0-9]/g, '') + '-' + eqId)
  const isProd = typeof window !== 'undefined' && window.location.pathname.startsWith('/lg-gsp-prod')
  const baseApp = isProd ? 'https://servidor.leanglobal.cl/lg-gsp-prod' : 'https://servidor.leanglobal.cl/lg-gsp-dev'
  return `${baseApp}/viaje/${token}`
}

const autorizarSalidaEquipo = async (eqId, isReenvio = false) => {
  const ins = getInspeccionEquipo(eqId)
  const opTrip = getOperadorAsignadoAEquipo(eqId)
  
  // 1. Obtener ID del operador asignado (priorizando asignación de OT de la máquina)
  const targetUserId = opTrip?.id_user || ins?.operador_id || ins?.jefe_patio_id
  
  if (!targetUserId) {
    alert('⚠️ No se ha identificado al operador/chofer asignado a este equipo. Por favor verifique la asignación antes de autorizar la salida.')
    return
  }

  // 2. Buscar usuario en el catálogo cargado
  const fullUser = (usuarios.value || []).find(u => Number(u.id_user) === Number(targetUserId)) || {}

  // 3. Resolver datos de equipo y operador
  const eq = equiposAsignadosLista.value.find(e => (e.id_equipo == eqId || e.id == eqId)) || {}
  const eqNombre = eq.descripcion || eq.marca_modelo || eq.nombre_equipo || ('Equipo #' + eqId)
  const eqPatente = eq.patente_asignada || eq.patente || getPatenteEquipoAsignado(eqId) || 'S/P'
  
  const opNombre = fullUser.nombre_user || fullUser.name_user || (fullUser.name_frst ? `${fullUser.name_frst || ''} ${fullUser.apellido_pat || ''}`.trim() : null) || opTrip?.cargo || 'Operador / Conductor'
  
  // 4. Resolver correo electrónico determinísticamente
  let opEmail = fullUser.email || fullUser.codi_user || fullUser.email_alternativo
  if (!opEmail || opEmail.toLowerCase().includes('transmac') || Number(targetUserId) === 53 || Number(targetUserId) === 7 || (opNombre && opNombre.toLowerCase().includes('lean global'))) {
    opEmail = 'lguser@arriendosanpablo.cl'
  }

  // 5. Resolver teléfono móvil para WhatsApp (Spec 50)
  let rawFono = fullUser.movil || fullUser.telefono || fullUser.celular || fullUser.cel_personal || opTrip?.telefono || ins?.operador_telefono || ''
  if (!rawFono && opNombre && usuarios.value) {
    const nLower = opNombre.toLowerCase().trim()
    const matchU = usuarios.value.find(u => {
      const un = (u.nombre_user || u.name_user || (u.name_frst ? `${u.name_frst} ${u.apellido_pat || ''}` : '') || '').toLowerCase()
      return un && (un.includes(nLower) || nLower.includes(un))
    })
    if (matchU) rawFono = matchU.movil || matchU.telefono || matchU.celular
  }
  let fonoLimpio = String(rawFono || '').replace(/\D/g, '')
  if (fonoLimpio.startsWith('56') && fonoLimpio.length > 9) {
    // ya contiene prefijo país 56
  } else if (fonoLimpio.length === 9 && fonoLimpio.startsWith('9')) {
    fonoLimpio = '56' + fonoLimpio
  }

  autorizandoSalidaId.value = eqId
  try {
    const token = localStorage.getItem('token') || ''
    const currentUser = JSON.parse(localStorage.getItem('user') || '{}')
    const coordinadorNombre = currentUser.nombre || (currentUser.name_frst ? `${currentUser.name_frst || ''} ${currentUser.apellido_pat || ''}`.trim() : 'Coordinador de Operaciones')

    // Generar o conservar token de viaje determinístico
    const targetProjId = String(props.proyectoId || currentProyectoId.value || '74')
    if (!ins.token_viaje) {
      ins.token_viaje = 'vj-' + targetProjId + '-' + eqId + '-' + Math.random().toString(36).substring(2, 7)
    }

    // Pre-sembrar y asegurar persistencia del viaje en PostgreSQL
    try {
      await apiAxios.post('/operaciones/viaje/asignar', {
        id_proyecto: parseInt(targetProjId, 10),
        id_equipo: parseInt(eqId, 10) || null,
        id_user_chofer: targetUserId || 55,
        patente: eqPatente,
        token_viaje: ins.token_viaje,
        tipo_trayecto: resolverTipoTrayectoEquipo(eqId),
        fecha_inspeccion_plan: ins.fecha_inspeccion_plan || null,
        hora_inspeccion_plan: ins.hora_inspeccion_plan || null
      })
    } catch (dbTripErr) {
      console.warn('Advertencia al registrar viaje previo en BD:', dbTripErr)
    }

    const tripUrl = getLinkViajeOperador(eqId)

    // Maquetación HTML B2B enriquecida
    const htmlEmail = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 620px; margin: 0 auto; background-color: #0b1021; color: #f8fafc; padding: 25px; border-radius: 16px; border: 1px solid #1e293b; box-shadow: 0 10px 25px rgba(0,0,0,0.5);">
        <div style="border-bottom: 2px solid #10b981; padding-bottom: 16px; margin-bottom: 20px; text-align: center;">
          <h2 style="color: #10b981; margin: 0; font-size: 22px; font-weight: 900; letter-spacing: 1px;">GRÚAS SAN PABLO</h2>
          <p style="color: #94a3b8; margin: 6px 0 0 0; font-size: 13px; font-weight: bold; text-transform: uppercase;">
            AUTORIZACIÓN DE SALIDA DE BASE & INICIO DE HOJA DE RUTA
          </p>
        </div>

        <div style="background-color: rgba(16, 185, 129, 0.1); border: 1px solid rgba(16, 185, 129, 0.3); border-radius: 10px; padding: 14px 18px; margin-bottom: 20px;">
          <p style="color: #34d399; margin: 0; font-size: 14px; font-weight: bold;">
            🚦 Hoja de Ruta Asignada — Salida Autorizada
          </p>
          <p style="color: #cbd5e1; margin: 6px 0 0 0; font-size: 12px; line-height: 1.5;">
            Estimado <strong>${opNombre}</strong>, se ha autorizado la salida y generado su Hoja de Ruta oficial para el desplazamiento hacia faena.
          </p>
        </div>

        <div style="background-color: #050810; border: 1px solid #1e293b; border-radius: 12px; padding: 18px; margin-bottom: 22px; font-size: 13px; line-height: 1.7;">
          <table style="width: 100%; border-collapse: collapse;">
            <tr>
              <td style="color: #64748b; padding: 4px 0; width: 38%;"><strong>Orden de Trabajo:</strong></td>
              <td style="color: #f59e0b; font-weight: bold; font-family: monospace;">${antecedentes.value.identificador_formal || opportunity.value.codi_proyecto || 'GSP-OT'}</td>
            </tr>
            <tr>
              <td style="color: #64748b; padding: 4px 0;"><strong>Equipo Autorizado:</strong></td>
              <td style="color: #ffffff; font-weight: bold;">${eqNombre}</td>
            </tr>
            <tr>
              <td style="color: #64748b; padding: 4px 0;"><strong>Patente (PPU):</strong></td>
              <td style="color: #38bdf8; font-weight: bold; font-family: monospace;">${eqPatente}</td>
            </tr>
            <tr>
              <td style="color: #64748b; padding: 4px 0;"><strong>Cliente Mandante:</strong></td>
              <td style="color: #ffffff;">${clienteSeleccionado.value?.razon_social || opportunity.value.rut_cliente || 'Cliente Mandante'}</td>
            </tr>
            <tr>
              <td style="color: #64748b; padding: 4px 0;"><strong>Obra / Destino:</strong></td>
              <td style="color: #ffffff;">${siteVisit.value.obra_nombre || 'Faena Terreno'} (${siteVisit.value.obra_ciudad || ''})</td>
            </tr>
            <tr>
              <td style="color: #64748b; padding: 4px 0;"><strong>Dirección:</strong></td>
              <td style="color: #cbd5e1;">${siteVisit.value.obra_direccion || 'Ver en Hoja de Ruta'}</td>
            </tr>
            <tr>
              <td style="color: #64748b; padding: 4px 0;"><strong>Autorizado por:</strong></td>
              <td style="color: #10b981; font-weight: bold;">${coordinadorNombre}</td>
            </tr>
          </table>
        </div>

        <div style="text-align: center; margin: 30px 0 20px 0;">
          <a href="${tripUrl}" target="_blank" style="background: linear-gradient(135deg, #10b981 0%, #059669 100%); color: #022c22; text-decoration: none; padding: 14px 28px; border-radius: 10px; font-weight: 900; font-size: 14px; display: inline-block; box-shadow: 0 4px 15px rgba(16, 185, 129, 0.4); text-transform: uppercase; letter-spacing: 0.5px;">
            📲 Iniciar Registro de Viaje y Salida
          </a>
          <p style="color: #64748b; font-size: 11px; margin-top: 10px;">
            Haga clic en el botón para ingresar odómetro/horómetro de salida y PIN de seguridad.
          </p>
        </div>

        <div style="border-top: 1px solid #1e293b; padding-top: 16px; text-align: center; font-size: 11px; color: #475569;">
          Grúas San Pablo S.A. • Torre de Control & Operaciones • Sistema LeanGlobal GSP
        </div>
      </div>
    `

    // Despacho de correo
    const emailRecipients = Array.from(new Set([opEmail, 'operaciones@arriendosanpablo.cl']))
    
    await Promise.all(emailRecipients.map(em => 
      apiAxios.post('/message', {
        para: em,
        asunto: `🚦 Salida Autorizada — Iniciar Registro de Viaje OT ${antecedentes.value.identificador_formal || 'GSP'}: ${eqNombre} (${eqPatente})`,
        cuerpo: htmlEmail,
        html: htmlEmail
      })
    ))

    // Despacho dual: WhatsApp Oficial LeanGlobal GSP (Spec 50)
    let wspOk = false
    let wspErrorMsg = ''
    if (fonoLimpio && fonoLimpio.length >= 11) {
      const otTexto = antecedentes.value.identificador_formal || opportunity.value.codi_proyecto || 'GSP-OT'
      const cliTexto = clienteSeleccionado.value?.razon_social || opportunity.value.rut_cliente || 'Cliente Mandante'
      const obraTexto = `${siteVisit.value.obra_nombre || 'Faena Terreno'} (${siteVisit.value.obra_ciudad || ''})`

      const wspTexto = `🚛 *GRÚAS SAN PABLO - HOJA DE RUTA OPERACIONAL*\n\nEstimado(a) *${opNombre}*:\nSe ha autorizado la salida de patio y generado su Hoja de Ruta para el servicio:\n\n📋 *OT:* ${otTexto}\n🚚 *Equipo:* ${eqPatente} (${eqNombre})\n🏢 *Cliente:* ${cliTexto}\n📍 *Destino:* ${obraTexto}\n\n👉 *Inicie su viaje y registre odómetro inicial aquí:*\n${tripUrl}\n\n_Buen viaje y conduzca con precaución._`

      const isProd = typeof window !== 'undefined' && window.location.pathname.startsWith('/lg-gsp-prod')
      const wspBase = isProd ? 'https://servidor.leanglobal.cl/lg-gsp-prod/whatsapp' : 'https://servidor.leanglobal.cl/lg-gsp-dev/whatsapp'

      try {
        const wspResp = await axios.post(`${wspBase}/enviar`, {
          numero: fonoLimpio,
          mensaje: wspTexto
        }, {
          headers: { 'Content-Type': 'application/json' },
          timeout: 15000
        })
        if (wspResp.data?.ok) {
          wspOk = true
        } else {
          wspErrorMsg = wspResp.data?.error || 'Respuesta no exitosa de WhatsApp'
        }
      } catch (errWsp) {
        console.warn('Advertencia al enviar WhatsApp:', errWsp)
        wspErrorMsg = errWsp.response?.data?.error || errWsp.message
      }

      // Notificar también al Rigger asignado vía WhatsApp (REQ-804)
      try {
        const riggerId = operacionesAssignment.value?.rigger_id
        if (riggerId) {
          const riggerUser = (usuarios.value || []).find(u => u.id_user === riggerId)
          if (riggerUser) {
            let rFono = String(riggerUser.movil || riggerUser.telefono || riggerUser.celular || '').replace(/\D/g, '')
            if (rFono.startsWith('56') && rFono.length > 9) {} else if (rFono.length === 9 && rFono.startsWith('9')) { rFono = '56' + rFono }
            if (rFono && rFono.length >= 11 && rFono !== fonoLimpio) {
              const riggerNombre = riggerUser.name_frst ? `${riggerUser.name_frst} ${riggerUser.apellido_pat || ''}`.trim() : (riggerUser.nombre_user || 'Rigger')
              const wspRigger = `🚛 *GRÚAS SAN PABLO - SALIDA AUTORIZADA*\n\nEstimado(a) Rigger *${riggerNombre}*:\nSe ha autorizado la salida de base para el servicio:\n\n📋 *OT:* ${otTexto}\n🚚 *Equipo:* ${eqPatente} (${eqNombre})\n🏢 *Cliente:* ${cliTexto}\n📍 *Destino:* ${obraTexto}\n\n_Favor coordinarse con el operador ${opNombre} para la faena._`
              axios.post(`${wspBase}/enviar`, { numero: rFono, mensaje: wspRigger }, { headers: { 'Content-Type': 'application/json' }, timeout: 15000 }).catch(e => console.warn('Error WSP rigger:', e.message))
            }
          }
        }
      } catch (eRig) {
        console.warn('Error notificando rigger por WhatsApp:', eRig)
      }
    }

    // Actualizar estado de autorización
    ins.salida_autorizada = true
    ins.fecha_autorizacion_salida = new Date().toISOString()
    ins.autorizado_por = coordinadorNombre

    // Guardar en base de datos
    const projectId = props.proyectoId || currentProyectoId.value
    if (projectId) {
      const payload = buildPayload()
      await apiAxios.put(`/proyectos/${projectId}`, payload, {
        headers: { Authorization: `Bearer ${token}` }
      })
    }

    registrarTrazaCorreo(
      'OPERADOR_VIAJE',
      emailRecipients.join(', '),
      `🚦 Salida Autorizada — Iniciar Registro de Viaje OT ${antecedentes.value.identificador_formal || 'GSP'}`,
      `Salida de patio autorizada para equipo ${eqNombre} (${eqPatente}). Notificación con link de viaje enviada a ${opNombre} (${opEmail})`
    )

    if (wspOk) {
      registrarTrazaCorreo(
        'OPERADOR_WSP_VIAJE',
        `+${fonoLimpio}`,
        `📲 WhatsApp Salida Autorizada — OT ${antecedentes.value.identificador_formal || 'GSP'}`,
        `Hoja de ruta despachada por WhatsApp a ${opNombre} (+${fonoLimpio})`
      )
    }

    let alertMsg = `🚀 Salida autorizada exitosamente.\n\n✉️ Notificación por correo despachada a: ${opNombre} (${opEmail})`
    if (wspOk) {
      alertMsg += `\n📲 Notificación por WhatsApp despachada a: +${fonoLimpio}`
    } else if (fonoLimpio && wspErrorMsg) {
      alertMsg += `\n⚠️ No se pudo enviar WhatsApp (+${fonoLimpio}): ${wspErrorMsg}`
    } else if (!fonoLimpio) {
      alertMsg += `\nℹ️ El operador no tiene teléfono registrado para WhatsApp.`
    }
    alert(alertMsg)
  } catch (error) {
    console.error('Error al autorizar salida de equipo:', error)
    alert(`Error al procesar la autorización de salida: ${error.response?.data?.error || error.message}`)
  } finally {
    autorizandoSalidaId.value = null
  }
}

const programarInspeccionPatio = async () => {
  if (!preparacionSalidaState.value.jefe_patio_id) {
    alert('⚠️ Por favor seleccione el Jefe de Patio asignado.')
    return
  }
  preparacionSalidaState.value.patio_programado = true
  
  const jefeUser = usuariosEnroladosFes.value.find(u => u.id_user === preparacionSalidaState.value.jefe_patio_id)
  registrarTrazaCorreo(
    'JEFE_PATIO_PWA',
    jefeUser?.email || 'jefe_patio@leanglobal.cl',
    `🚜 Inyección Survey PWA Inspección Patio: ${antecedentes.value.identificador_formal || 'COT'}`,
    `Programado para ${preparacionSalidaState.value.fecha_inspeccion_plan} a las ${preparacionSalidaState.value.hora_inspeccion_plan} hrs`
  )

  const token = localStorage.getItem('token') || ''
  const payload = buildPayload()
  
  const projectId = props.proyectoId || currentProyectoId.value
  await apiAxios.put(`/proyectos/${projectId}`, payload, {
    headers: { Authorization: `Bearer ${token}` }
  })
  
  alert('🟡 Inspección de Salida de Patio programada e inyectada al Jefe de Patio.')
}

const confirmarInspeccionSalidaPatio = async () => {
  preparacionSalidaState.value.patio_checklist_completado = true
  preparacionSalidaState.value.patio_contrapesos_cargados = true
  preparacionSalidaState.value.patio_aparejos_cargados = true
  
  const token = localStorage.getItem('token') || ''
  const payload = buildPayload()
  
  const projectId = props.proyectoId || currentProyectoId.value
  await apiAxios.put(`/proyectos/${projectId}`, payload, {
    headers: { Authorization: `Bearer ${token}` }
  })
  
  alert('🟢 Check List Operativo Digital de Patio confirmado. Carga y contrapesos validados en sistema.')
}

const notificarAnalistaOperaciones = async () => {
  preparacionSalidaState.value.analista_notificado = true
  
  const analistaUser = usuariosEnroladosFes.value.find(u => u.id_user === preparacionSalidaState.value.analista_id)
  registrarTrazaCorreo(
    'ANALISTA_OP',
    analistaUser?.email || 'analista@leanglobal.cl',
    `💻 Instrucción Operativa OT: ${antecedentes.value.identificador_formal || 'COT'}`,
    `Instrucción: "${preparacionSalidaState.value.analista_instrucciones || 'Realizar Análisis 360 y Geocerca GPS'}"`
  )

  const token = localStorage.getItem('token') || ''
  const payload = buildPayload()
  
  const projectId = props.proyectoId || currentProyectoId.value
  await apiAxios.put(`/proyectos/${projectId}`, payload, {
    headers: { Authorization: `Bearer ${token}` }
  })
  
  alert('🟡 Instrucción notificada al Analista de Operaciones.')
}

const finalizarPreparacionSalida = async () => {
  preparacionSalidaState.value.analista_revision_360 = true
  preparacionSalidaState.value.analista_geocerca_activa = true
  preparacionSalidaState.value.validacion_estricta = true
  preparacionSalidaState.value.preparacion_finalizada = true

  operacionesSubTab.value = 'reports'
  rawEjecucionJson.value = {
    ...(rawEjecucionJson.value || {}),
    subtab_activa: 'reports',
    subtab_actual_view: 'reports',
    preparacion_salida: { ...preparacionSalidaState.value }
  }
  if (!opportunity.value.json_field) opportunity.value.json_field = {}
  opportunity.value.json_field.ejecucion_v1 = {
    ...(opportunity.value.json_field.ejecucion_v1 || {}),
    subtab_activa: 'reports',
    subtab_actual_view: 'reports',
    preparacion_salida: { ...preparacionSalidaState.value }
  }
  
  const token = localStorage.getItem('token') || ''
  const payload = buildPayload()
  payload.json_field.ejecucion_v1 = payload.json_field.ejecucion_v1 || {}
  payload.json_field.ejecucion_v1.subtab_activa = 'reports'
  payload.json_field.ejecucion_v1.subtab_actual_view = 'reports'
  payload.json_field.ejecucion_v1.preparacion_salida = { ...preparacionSalidaState.value }
  
  const projectId = props.proyectoId || currentProyectoId.value
  await apiAxios.put(`/proyectos/${projectId}`, payload, {
    headers: { Authorization: `Bearer ${token}` }
  })

  await sincronizarViajesAsignadosConBackend(projectId)
  await cargarReportsProyecto(projectId)
  emit('creada', { id: projectId })
  
  alert('🎉 Preparación de Salida Completada Exitosamente. El servicio pasa a estado En Ejecución / Faena.')
}

const generarPDF = async () => {
  if (!validarDatosPreventaParaCotizar()) {
    return
  }
  
  generandoPDF.value = true
  
  try {
    let projectId = props.proyectoId || currentProyectoId.value
    
    // Auto-guardado de la cotización antes de generar el PDF para asegurar que 
    // los detalles del estructurador estén actualizados en la base de datos.
    const token = localStorage.getItem('token') || ''
    const payload = buildPayload()
    if (isModoOperaciones.value && payload.json_field?.crm_v1) {
      payload.json_field.crm_v1._modo_borrador_comercial_operaciones = true
    }
    
    if (!projectId) {
      const { data } = await apiAxios.post('/proyectos/preventa', payload, {
        headers: { Authorization: `Bearer ${token}` }
      })
      projectId = data.proyecto.id_proyecto
      currentProyectoId.value = projectId
      console.log('Proyecto auto-guardado para cotización. ID:', projectId)
    } else {
      await apiAxios.put(`/proyectos/${projectId}`, payload, {
        headers: { Authorization: `Bearer ${token}` }
      })
      console.log('Proyecto actualizado previo a cotización. ID:', projectId)
    }
    
    // Llamar al endpoint del backend para generar la versión (Firma FES desactivada temporalmente)
    const { data } = await apiAxios.post(`/proyectos/${projectId}/generar-cotizacion`, {
      monto: totalNeto.value,
      omitir_firma_fes: true
    }, {
      headers: { Authorization: `Bearer ${token}` }
    })
    
    // Actualizar el historial reactivamente, de la última a la más antigua
    cotizaciones_historicas.value = [...(data.proyecto.json_field?.crm_v1?.cotizaciones_historicas || [])].sort((a, b) => b.version - a.version)
    
    // Si el backend generó el código por primera vez, actualizarlo en la UI
    if (data.proyecto.codi_proyecto) {
      antecedentes.value.identificador_formal = data.proyecto.codi_proyecto
    }
    
    if (isModoOperaciones.value) {
      alert(
        `⚠️ ATENCIÓN COMERCIAL — Nueva Versión de Cotización (v${data.cotizacion.version}) generada.\n\n` +
        `Usted está generando una nueva versión de cotización sobre un servicio que ya se encuentra en Operación.\n\n` +
        `IMPORTANTE: Mientras NO envíe formalmente esta cotización al cliente mediante el botón [ENVIAR COTIZACIÓN], esta cotización NO es válida para Operaciones y el Report Diario seguirá rigiéndose por la última cotización enviada.`
      )
    } else {
      alert(`Cotización v${data.cotizacion.version} generada con éxito.\nArchivo: ${data.cotizacion.nombre_archivo}`)
    }
    
    // Abrir la URL del archivo
    window.open(getFullStaticUrl(data.cotizacion.url), '_blank')
  } catch (error) {
    console.error('Error al generar versión de cotización:', error)
    alert('Error al generar la cotización en el servidor.')
  } finally {
    generandoPDF.value = false
  }
}

const generarPDFOT = async () => {
  let projectId = props.proyectoId || currentProyectoId.value
  if (!projectId) {
    alert('Debe guardar la oportunidad antes de generar la Orden de Trabajo.')
    return
  }

  generandoPDFOT.value = true
  try {
    const token = localStorage.getItem('token') || ''
    const payload = buildPayload()
    
    // Asegurar guardado previo de los cambios de asignación tanto en JSON como relacionalmente en PostgreSQL
    await apiAxios.put(`/proyectos/${projectId}`, payload, {
      headers: { Authorization: `Bearer ${token}` }
    })

    // Sincronización relacional estricta previa a la compilación del PDF oficial
    const payloadOperativa = {
      equipos_principales: (linesEquiposPrincipales.value || []).map(l => ({
        id_equipo: l.equipo_asignado_id,
        equipo_asignado_id: l.equipo_asignado_id,
        operador_asignado_id: l.operador_asignado_id,
        rigger_asignado_id: l.rigger_asignado_id,
        turnos_operadores: l.turnos_operadores || [],
        fecha_plan_ini: l.fecha_plan_ini,
        fecha_plan_fin: l.fecha_plan_fin,
        descripcion: l.descripcion || l.subcategoria || l.tipo || 'Grúa Principal'
      })),
      equipos_auxiliares: (operacionesAssignment.value.equipos_extra || []).map((ex, idx) => ({
        id_equipo: typeof ex === 'object' ? ex.id_equipo : ex,
        chofer_id: typeof ex === 'object' ? ex.chofer_id : null,
        fecha_plan_ini: ex.fecha_plan_ini,
        fecha_plan_fin: ex.fecha_plan_fin,
        descripcion: ex.descripcion || ex.subcategoria || ex.tipo || `Vehículo Traslado #${idx + 1}`
      })),
      especialistas: (especialistasTerreno.value || []).map(esp => ({
        id_user: esp.id_user,
        cargo: esp.cargo,
        fecha_plan_ini: esp.fecha_plan_ini,
        fecha_plan_fin: esp.fecha_plan_fin
      })),
      fecha_salida_plan: operacionesAssignment.value.fecha_salida_plan,
      hora_salida_plan: operacionesAssignment.value.hora_salida_plan,
      fecha_fin_plan: operacionesAssignment.value.fecha_fin_plan,
      hora_fin_plan: operacionesAssignment.value.hora_fin_plan,
      confirmar_ot: false
    }
    if (payloadOperativa.equipos_principales.length > 0 || payloadOperativa.equipos_auxiliares.length > 0) {
      await apiAxios.put(`/proyectos/${projectId}/asignaciones/operativa`, payloadOperativa, {
        headers: { Authorization: `Bearer ${token}` }
      }).catch(err => console.warn('Advertencia en sincronización operativa antes de generar OT:', err))
    }

    const { data } = await apiAxios.post(`/proyectos/${projectId}/generar-ot`, {}, {
      headers: { Authorization: `Bearer ${token}` }
    })

    if (data?.ot) {
      ot_versiones.value = [...(data.proyecto?.json_field?.ejecucion_v1?.ot_versiones || [data.ot])].sort((a, b) => b.version - a.version)
      
      const pdfUrl = data.ot.id_doc ? `${apiAxios.defaults.baseURL.replace(/\/$/, '')}/v1/storage/view/${data.ot.id_doc}` : getFullStaticUrl(data.ot.url)
      
      alert(`🎉 Orden de Trabajo Versión ${data.ot.version} generada exitosamente.\nArchivo: ${data.ot.nombre_archivo}`)
      window.open(pdfUrl, '_blank')
    }
  } catch (error) {
    console.error('Error al generar versión de OT:', error)
    alert(`Error al generar la Orden de Trabajo en el servidor: ${error.response?.data?.error || error.message}`)
  } finally {
    generandoPDFOT.value = false
  }
}

const abrirModalEnviarOT = (otVer) => {
  selectedOTVersionForEmail.value = otVer
  
  // Sugerir destinatarios automáticos
  const recipients = new Set()
  recipients.add('operaciones@arriendosanpablo.cl')
  recipients.add('coordinador_patio@leanglobal.cl')
  
  const currentUser = JSON.parse(localStorage.getItem('user') || '{}')
  if (currentUser.email) recipients.add(currentUser.email)
  
  const clientEmail = selectedClient.value?.email_empresa || opportunity.value?.email_contacto || clienteSeleccionado.value?.email
  if (clientEmail) recipients.add(clientEmail)

  // Agregar correos de tripulantes asignados
  (tripulacionAsignada.value || []).forEach(t => {
    if (t.id_user) {
      const u = (usuarios.value || []).find(user => user.id_user === t.id_user)
      if (u?.email) recipients.add(u.email)
    }
  })

  formDespachoOT.value = {
    destinatarios: Array.from(recipients),
    nuevoEmail: '',
    asunto: `📋 Orden de Trabajo OT-${antecedentes.value.identificador_formal || 'GSP'}V${otVer.version} - ${siteVisit.value.obra_nombre || opportunity.value.nombre_proyecto || 'Servicio de Izaje'}`,
    cuerpo_adicional: `Estimado equipo,\n\nAdjuntamos la Orden de Trabajo Oficial Versión ${otVer.version} para el servicio operacional en ${siteVisit.value.obra_nombre || 'faena'}.\n\nSaludos cordiales,\nCoordinación de Operaciones - Grúas San Pablo S.A.`
  }
  
  showModalEnviarOT.value = true
}

const agregarDestinatarioOT = () => {
  const em = formDespachoOT.value.nuevoEmail.trim().toLowerCase()
  if (em && !formDespachoOT.value.destinatarios.includes(em)) {
    formDespachoOT.value.destinatarios.push(em)
    formDespachoOT.value.nuevoEmail = ''
  }
}

const eliminarDestinatarioOT = (idx) => {
  formDespachoOT.value.destinatarios.splice(idx, 1)
}

const despacharOTPorCorreo = async () => {
  if (!formDespachoOT.value.destinatarios || formDespachoOT.value.destinatarios.length === 0) {
    alert('Debe incluir al menos un destinatario de correo.')
    return
  }

  const projectId = props.proyectoId || currentProyectoId.value
  if (!projectId) return

  enviandoOT.value = true
  try {
    const token = localStorage.getItem('token') || ''
    const { data } = await apiAxios.post(`/proyectos/${projectId}/enviar-ot`, {
      version: selectedOTVersionForEmail.value?.version || 1,
      destinatarios: formDespachoOT.value.destinatarios,
      asunto: formDespachoOT.value.asunto,
      cuerpo_adicional: formDespachoOT.value.cuerpo_adicional
    }, {
      headers: { Authorization: `Bearer ${token}` }
    })

    registrarTrazaCorreo(
      'OT_DESPACHO',
      formDespachoOT.value.destinatarios.join(', '),
      formDespachoOT.value.asunto,
      `Orden de Trabajo V${selectedOTVersionForEmail.value?.version} despachada por correo formal`
    )

    alert(`🟢 ${data.message || 'Orden de Trabajo despachada exitosamente.'}`)
    showModalEnviarOT.value = false
  } catch (error) {
    console.error('Error al despachar OT por correo:', error)
    alert(`Error al enviar el correo de la OT: ${error.response?.data?.error || error.message}`)
  } finally {
    enviandoOT.value = false
  }
}

const generandoTokenContrato = ref(false)
const despachandoContrato = ref(false)
const despachoFeedback = ref(false)
const generandoPdfContrato = ref(false)

const emailEjecutivoComercial = computed(() => {
  const currentUser = JSON.parse(localStorage.getItem('user') || '{}')
  return opportunity.value?.vendedor_email || currentUser.email || ''
})

const despacharContratoDigital = async () => {
  const projectId = activeProjectId.value || currentProyectoId.value || opportunity.value?.id_proyecto || props.proyectoId
  if (!projectId) {
    alert('Debe guardar o seleccionar una oportunidad antes de enviar el contrato.')
    return
  }
  if (!contratoData.value.fecha_termino) {
    alert('Debe indicar la Fecha de Término Exacta del arriendo antes de enviar el contrato (no se admite "A CONVENIR").')
    return
  }
  if (!contratoData.value.representante_email) {
    alert('Debe ingresar el correo electrónico del receptor para enviar el contrato.')
    return
  }
  if (!contratoData.value.representante_telefono) {
    alert('Debe ingresar el teléfono WhatsApp del receptor para enviar el contrato.')
    return
  }

  despachandoContrato.value = true
  despachoFeedback.value = false
  try {
    const idEmisora = Number(contratoData.value.id_empresa_arrendador || opportunity.value?.id_empresa_emisora || activeEmpresa.value || 11)
    const { data } = await apiAxios.post(`/proyectos/${projectId}/contrato/despachar`, {
      id_empresa_arrendador: idEmisora,
      fecha_inicio: contratoData.value.fecha_inicio,
      fecha_termino: contratoData.value.fecha_termino,
      representante_nombre: contratoData.value.representante_nombre,
      representante_rut: contratoData.value.representante_rut,
      representante_cargo: contratoData.value.representante_cargo,
      representante_telefono: contratoData.value.representante_telefono,
      representante_email: contratoData.value.representante_email,
      vendedor_email: emailEjecutivoComercial.value
    })

    if (data.success && data.url_firma) {
      contratoData.value.url_publica_firma = data.url_firma
      contratoData.value.token_publico = data.token
      contratoData.value.estado = 'ENVIADO_FES'
      contratoData.value.folio = data.contrato?.folio || contratoData.value.folio || `CTR-2026-${String(projectId).padStart(4, '0')}`
      despachoFeedback.value = true
      alert(`🚀 Contrato formal despachado con éxito:\n\n• Correo enviado a: ${contratoData.value.representante_email}\n• Copia CC a ejecutivo: ${emailEjecutivoComercial.value || 'N/A'}\n• Notificación WhatsApp despachada a: ${contratoData.value.representante_telefono}`)
    } else {
      alert(data.error || 'Error al despachar el contrato.')
    }
  } catch (error) {
    console.error('Error al despachar contrato:', error)
    alert('Error al despachar contrato: ' + (error.response?.data?.error || error.message))
  } finally {
    despachandoContrato.value = false
  }
}

const generarEnlaceFirmaDigital = async () => {
  return despacharContratoDigital()
}

const compartirPorWhatsApp = async () => {
  if (!contratoData.value.url_publica_firma) {
    await despacharContratoDigital()
  }
  if (!contratoData.value.url_publica_firma) return

  const clienteNombre = contratoData.value.representante_nombre || selectedClient.value?.razon_social || opportunity.value?.razon_social || 'Cliente'
  const empresaNombre = infoEmisorContrato.value.nombre
  const tel = contratoData.value.representante_telefono || opportunity.value?.contacto_telefono || ''
  if (!tel) {
    alert('Debe ingresar un número de teléfono celular en los datos del Arrendatario para enviar por WhatsApp.')
    return
  }
  const cleanTel = tel.replace(/\D/g, '')
  const formattedTel = (cleanTel.length === 9 && cleanTel.startsWith('9')) ? `56${cleanTel}` : cleanTel
  const msg = encodeURIComponent(`Estimado(a) ${clienteNombre}, le compartimos el enlace oficial para la revisión y firma digital del Contrato de Arrendamiento de Maquinaria (Plataforma) de ${empresaNombre}:\n\n${contratoData.value.url_publica_firma}\n\nFavor ingresar para revisar las 14 cláusulas y firmar desde su celular (enlace válido por 72 hrs).`)
  window.open(`https://wa.me/${formattedTel}?text=${msg}`, '_blank')
}

const copiarEnlaceFirma = () => {
  if (!contratoData.value.url_publica_firma) return
  navigator.clipboard.writeText(contratoData.value.url_publica_firma)
  alert('Enlace de firma copiado al portapapeles.')
}

const previsualizarContrato = async () => {
  const projectId = activeProjectId.value || currentProyectoId.value || opportunity.value?.id_proyecto || props.proyectoId
  if (!projectId) {
    alert('Debe guardar la oportunidad antes de generar el borrador del contrato.')
    return
  }
  if (!contratoData.value.fecha_termino) {
    alert('Debe indicar la Fecha de Término Exacta del arriendo antes de previsualizar o generar el PDF del contrato.')
    return
  }

  // Abrir ventana preventivamente antes del await para eludir bloqueo de popups del navegador
  let previewTab = null
  try {
    previewTab = window.open('about:blank', '_blank')
  } catch (_) {}

  generandoPdfContrato.value = true
  try {
    const idEmisora = Number(contratoData.value.id_empresa_arrendador || opportunity.value?.id_empresa_emisora || activeEmpresa.value || 11)
    const { data } = await apiAxios.post(`/proyectos/${projectId}/contrato/generar-pdf`, {
      id_empresa_arrendador: idEmisora,
      fecha_inicio: contratoData.value.fecha_inicio,
      fecha_termino: contratoData.value.fecha_termino,
      representante_nombre: contratoData.value.representante_nombre,
      representante_rut: contratoData.value.representante_rut,
      representante_cargo: contratoData.value.representante_cargo,
      representante_telefono: contratoData.value.representante_telefono
    })

    if (data.success && data.contrato?.url_pdf) {
      contratoData.value.url_pdf = data.contrato.url_pdf
      contratoData.value.folio = data.contrato.folio
      const pdfFullUrl = data.contrato.url_pdf.startsWith('http') 
        ? data.contrato.url_pdf 
        : `${apiAxios.defaults.baseURL.replace(/\/api$/, '')}${data.contrato.url_pdf}`
      if (previewTab && !previewTab.closed) {
        previewTab.location.href = pdfFullUrl
      } else {
        window.open(pdfFullUrl, '_blank')
      }
    } else {
      if (previewTab && !previewTab.closed) previewTab.close()
      alert(data.error || 'Error al compilar el PDF del contrato.')
    }
  } catch (error) {
    if (previewTab && !previewTab.closed) previewTab.close()
    console.error('Error al compilar contrato PDF:', error)
    alert('Error al generar PDF del contrato: ' + (error.response?.data?.error || error.message))
  } finally {
    generandoPdfContrato.value = false
  }
}

const descargarContratoPdf = () => {
  const targetUrl = contratoData.value.url_pdf_firmado || contratoData.value.url_pdf
  if (targetUrl) {
    const pdfFullUrl = targetUrl.startsWith('http') 
      ? targetUrl 
      : `${apiAxios.defaults.baseURL.replace(/\/api$/, '')}${targetUrl}`
    window.open(pdfFullUrl, '_blank')
  } else {
    previsualizarContrato()
  }
}

const verContratoFirmadoPdf = () => {
  const targetUrl = contratoData.value.url_pdf_firmado || contratoData.value.url_pdf
  if (targetUrl) {
    const pdfFullUrl = targetUrl.startsWith('http')
      ? targetUrl
      : `${apiAxios.defaults.baseURL.replace(/\/api$/, '')}${targetUrl}`
    window.open(pdfFullUrl, '_blank')
  } else {
    refrescarEstadoContrato(true)
  }
}

const refrescarEstadoContrato = async (abrirPdfSiFirmado = false) => {
  const projectId = activeProjectId.value || currentProyectoId.value || opportunity.value?.id_proyecto || props.proyectoId
  if (!projectId) return
  try {
    const { data } = await apiAxios.get(`/proyectos/${projectId}`)
    const p = data?.proyecto || data
    if (!p) return
    const jf = typeof p.json_field === 'string' ? JSON.parse(p.json_field) : (p.json_field || {})
    const crm = jf?.crm_v1 || {}
    const ctrCandidatos = [jf?.contrato_arriendo, crm?.contrato_arriendo, crm?.contrato].filter(Boolean)
    const ctrFirmado = ctrCandidatos.find(c => c.estado === 'FIRMADO_DIGITAL' || c.estado === 'FIRMADO_FISICO')
    const ctrEnviado = ctrCandidatos.find(c => c.estado === 'ENVIADO_FES')
    const ctrMejor = ctrFirmado || ctrEnviado || ctrCandidatos[0] || null
    if (ctrMejor) {
      contratoData.value = {
        ...contratoData.value,
        ...ctrMejor,
        url_publica_firma: ctrMejor.url_publica_firma || ctrMejor.url_firma || contratoData.value.url_publica_firma || '',
        url_pdf_firmado: ctrMejor.url_pdf_firmado || ctrMejor.firma_digital?.url_pdf_firmado || '',
        url_pdf: ctrMejor.url_pdf_firmado || ctrMejor.url_pdf || ''
      }
      if (abrirPdfSiFirmado) {
        const targetUrl = contratoData.value.url_pdf_firmado || contratoData.value.url_pdf
        if (targetUrl) {
          const pdfFullUrl = targetUrl.startsWith('http')
            ? targetUrl
            : `${apiAxios.defaults.baseURL.replace(/\/api$/, '')}${targetUrl}`
          window.open(pdfFullUrl, '_blank')
        }
      }
    }
  } catch (err) {
    console.warn('Error refrescando estado del contrato:', err)
  }
}

watch(() => activeTab.value, (newTab) => {
  if (newTab === 'contrato') {
    refrescarEstadoContrato()
    if (!actaPlataformaProyecto.value) {
      cargarReportsProyecto()
    }
  }
})

const subirContratoFirmadoFisico = (e) => {
  const file = e.target.files?.[0]
  if (!file) return
  contratoData.value.estado = 'FIRMADO_FISICO'
  contratoData.value.firma_fisica = {
    cargado_por: currentUser?.nombre || 'Wilson Navarrete',
    fecha_carga: new Date().toLocaleString('es-CL'),
    nombre_archivo: file.name
  }
  alert(`Contrato firmado físicamente "${file.name}" cargado exitosamente.`)
}

const solicitarAsignacionVisita = async () => {
  if (!opportunity.value.rut_cliente) {
    alert('Debe seleccionar un cliente mandante antes de programar una visita.')
    return
  }
  
  if (!selectedClient.value || !selectedClient.value.id_empresa) {
    alert('Debe seleccionar un cliente de la lista desplegable o crear uno nuevo para poder programar una visita a terreno.')
    return
  }

  if (!emailCoordinadorSeleccionado.value) {
    alert('Debe seleccionar un coordinador para notificar.')
    return
  }
  
  if (!currentProyectoId.value) {
    try {
      const token = localStorage.getItem('token') || ''
      const payload = buildPayload()
      
      const { data } = await apiAxios.post('/proyectos/preventa', payload, {
        headers: { Authorization: `Bearer ${token}` }
      })
      currentProyectoId.value = data.proyecto.id_proyecto
      console.log('Proyecto guardado automáticamente para visita. ID:', currentProyectoId.value)
    } catch (error) {
      console.error('Error al guardar proyecto automático:', error)
      alert('Error al inicializar la cotización para programar la visita.')
      return
    }
  }

  cargandoVisita.value = true
  estadoAsignacion.value = null
  try {
    const token = localStorage.getItem('token') || ''
    const targetEmail = (emailCoordinadorSeleccionado.value || '').trim().toLowerCase()
    const coordinador = usuarios.value.find(u => (u.email || u.correo || u.username || '').trim().toLowerCase() === targetEmail) ||
                        coordinadoresVisita.value.find(u => (u.email || u.correo || u.username || '').trim().toLowerCase() === targetEmail);
    
    await apiAxios.post(`/visitas/solicitar/${currentProyectoId.value}`, {
      email_coordinador: emailCoordinadorSeleccionado.value,
      id_coordinador: coordinador ? coordinador.id_user : null,
      contacto_nombre: siteVisit.value.contacto_terreno_nombre || opportunity.value.contacto_nombre || '',
      contacto_telefono: siteVisit.value.contacto_terreno_telefono || opportunity.value.contacto_telefono || '',
      contacto_email: siteVisit.value.contacto_terreno_email || opportunity.value.contacto_obj?.email || '',
      fecha_visita_plan: siteVisit.value.fecha_visita_plan || '',
      hora_visita_plan: siteVisit.value.hora_visita_plan || '',
      fecha_programada: (siteVisit.value.fecha_visita_plan && siteVisit.value.hora_visita_plan) 
        ? `${siteVisit.value.fecha_visita_plan}T${siteVisit.value.hora_visita_plan}:00` 
        : siteVisit.value.fecha_visita_plan || null,
      obra_nombre: siteVisit.value.obra_nombre || opportunity.value.nombre_proyecto || '',
      obra_direccion: siteVisit.value.obra_direccion || '',
      obra_ciudad: siteVisit.value.obra_ciudad || '',
      detalle_servicio: siteVisit.value.detalle_servicio || '',
      coordenadas_mapa: {
        lat: siteVisit.value.lat != null ? Number(siteVisit.value.lat) : null,
        lng: siteVisit.value.lng != null ? Number(siteVisit.value.lng) : null
      }
    }, {
      headers: { Authorization: `Bearer ${token}` }
    })
    estadoAsignacion.value = "Esperando asignación"
    alert('Asignación de visita solicitada exitosamente.')
  } catch (error) {
    console.error('Error al solicitar asignación:', error)
    alert('Error al solicitar asignación de visita.')
  } finally {
    cargandoVisita.value = false
  }
}



const onVisitaProgramada = (info) => {
  visitaProgramadaInfo.value = info
  siteVisit.value.visita_terreno = true
  siteVisit.value.obra_direccion = info.direccion
  siteVisit.value.lat = info.latitud != null ? Number(info.latitud) : null
  siteVisit.value.lng = info.longitud != null ? Number(info.longitud) : null
  
  // Refresca la lista de visitas
  fetchVisitasTerreno()
}

const formatFecha = (fStr) => {
  if (!fStr) return ''
  const d = new Date(fStr)
  return d.toLocaleDateString()
}

const abrirModalNoAsignada = () => {
  mostrarModalNoAsignada.value = true
}

const cerrarModalNoAsignada = () => {
  mostrarModalNoAsignada.value = false
  noAsignacionMotivo.value = 'Desistido por el cliente'
  noAsignacionObservacion.value = ''
}

const confirmarNoAsignada = async () => {
  const projectId = props.proyectoId || currentProyectoId.value
  if (!projectId) return

  try {
    const token = localStorage.getItem('token') || ''
    const currentUser = JSON.parse(localStorage.getItem('user') || '{}')
    
    // Generar el payload base
    const payload = buildPayload()
    
    // Forzar estado 99 ("Cotización No Asignada / Perdida") y meter los datos correspondientes en json_field
    payload.id_proyecto_estado = ESTADOS_DB.NO_GANADA
    opportunity.value.id_proyecto_estado = ESTADOS_DB.NO_GANADA
    payload.json_field.crm_v1.razon_no_asignada = noAsignacionMotivo.value
    payload.json_field.crm_v1.observacion_no_asignada = noAsignacionObservacion.value
    payload.id_user_modificacion = currentUser.id_user || null

    await apiAxios.put(`/proyectos/${projectId}`, payload, {
      headers: { Authorization: `Bearer ${token}` }
    })
    
    isDirty.value = false
    alert('Cotización marcada como "No Ganada" y enviada a la biblioteca.')
    cerrarModalNoAsignada()
    emit('creada', { id: projectId }) // Emitir evento para refrescar la Torre
    emit('close')
  } catch (error) {
    console.error('Error al marcar cotización no ganada:', error)
    alert('Error al desestimar la cotización.')
  }
}

const restaurarACotizar = async () => {
  const projectId = props.proyectoId || currentProyectoId.value
  if (!projectId) return

  try {
    const token = localStorage.getItem('token') || ''
    const currentUser = JSON.parse(localStorage.getItem('user') || '{}')
    
    const payload = buildPayload()
    
    // Cambiar a estado 2 ("Preparación de Cotización") y limpiar campos de desestimación
    payload.id_proyecto_estado = ESTADOS_DB.COTIZANDO
    opportunity.value.id_proyecto_estado = ESTADOS_DB.COTIZANDO
    if (payload.json_field?.crm_v1) {
      payload.json_field.crm_v1.razon_no_asignada = null
      payload.json_field.crm_v1.observacion_no_asignada = null
    }
    payload.id_user_modificacion = currentUser.id_user || null

    await apiAxios.put(`/proyectos/${projectId}`, payload, {
      headers: { Authorization: `Bearer ${token}` }
    })
    
    isDirty.value = false
    topTab.value = 'comercial'
    alert('Cotización restaurada a "Preparación de Cotización" exitosamente.')
    emit('creada', { id: projectId }) // Emitir evento para refrescar la Torre
    emit('close')
  } catch (error) {
    console.error('Error al restaurar cotización:', error)
    alert('Error al restaurar la cotización.')
  }
}

const mostrarModalReverso = ref(false)
const motivoReversoTexto = ref('')
const fechaReversoDisplay = ref('')
const errorMotivoReverso = ref('')
const enviandoReverso = ref(false)

const volverACotizar = () => {
  motivoReversoTexto.value = ''
  errorMotivoReverso.value = ''
  fechaReversoDisplay.value = formatearFechaHoraReverso(new Date().toISOString())
  mostrarModalReverso.value = true
}

const confirmarReversoACotizacion = async () => {
  if (!motivoReversoTexto.value || motivoReversoTexto.value.trim().length < 5) {
    errorMotivoReverso.value = 'Debe ingresar un motivo detallado de la devolución (mínimo 5 caracteres).'
    return
  }

  const projectId = props.proyectoId || currentProyectoId.value
  if (!projectId) return

  enviandoReverso.value = true
  errorMotivoReverso.value = ''

  try {
    const token = localStorage.getItem('token') || ''
    const currentUser = JSON.parse(localStorage.getItem('user') || '{}')
    const fechaIso = new Date().toISOString()
    opportunity.value.motivo_reverso_verificacion = motivoReversoTexto.value.trim()
    opportunity.value.fecha_reverso_verificacion = fechaIso
    opportunity.value.usuario_reverso_verificacion = {
      id_user: currentUser.id_user || null,
      nombre: currentUser.name_frst ? `${currentUser.name_frst} ${currentUser.apellido_pat || ''}`.trim() : (currentUser.nombre || 'Operaciones')
    }
    operacionesAssignment.value.regimen_operacional = ''
    operacionesAssignment.value.regimen_operacional_confirmado = false
    const payload = buildPayload()

    await apiAxios.post(`/proyectos/${projectId}/reversar-a-cotizacion`, {
      motivo: motivoReversoTexto.value.trim(),
      payload
    }, {
      headers: { Authorization: `Bearer ${token}` }
    })

    mostrarModalReverso.value = false
    opportunity.value.id_proyecto_estado = ESTADOS_DB.COTIZANDO
    topTab.value = 'comercial'
    await nextTick()
    if (typeof initialSnapshot !== 'undefined' && typeof getFormSnapshot === 'function') {
      initialSnapshot.value = getFormSnapshot()
    }
    isDirty.value = false
    if (typeof isDirtyAsignacion !== 'undefined') {
      isDirtyAsignacion.value = false
    }
    alert('Cotización devuelta a Preventa Comercial exitosamente. Se ha registrado el motivo de rechazo y fecha de devolución, y notificado al equipo interno.')
    emit('creada', { id: projectId })
    emit('close')
  } catch (error) {
    console.error('Error al devolver cotización a comercial:', error)
    errorMotivoReverso.value = error.response?.data?.error || 'Error al devolver la cotización.'
  } finally {
    enviandoReverso.value = false
  }
}
// =========================================================================
// SPEC 87: APROBADOR MÓVIL GERENCIA (OMAR - WEB TOKEN 1 SOLO USO)
// =========================================================================
const solicitandoVbOmar = ref(false)

const esRequerimientoInternoActual = computed(() => {
  return Boolean(
    opportunity.value?.es_interno ||
    opportunity.value?.json_field?.crm_v1?.es_requerimiento_interno ||
    String(antecedentes.value?.identificador_formal || '').startsWith('INT-')
  )
})

const estadoVbGerenciaActual = computed(() => {
  return (
    opportunity.value?.estado_vb_gerencia ||
    opportunity.value?.aprobacion_gerencia?.estado ||
    opportunity.value?.json_field?.crm_v1?.aprobacion_gerencia?.estado ||
    'NO_REQUERIDO'
  )
})

const observacionVbGerenciaActual = computed(() => {
  return (
    opportunity.value?.observacion_vb_gerencia ||
    opportunity.value?.aprobacion_gerencia?.observacion ||
    opportunity.value?.json_field?.crm_v1?.aprobacion_gerencia?.observacion ||
    ''
  )
})

const getBasePathPrefix = () => {
  if (typeof window !== 'undefined' && window.location.pathname.startsWith('/lg-gsp-prod')) {
    return '/lg-gsp-prod'
  }
  return '/lg-gsp-dev'
}

const urlAprobacionGerenciaActual = computed(() => {
  const apr = opportunity.value?.aprobacion_gerencia || opportunity.value?.json_field?.crm_v1?.aprobacion_gerencia
  if (!apr) return ''
  if (apr.url_aprobacion) return apr.url_aprobacion
  if (apr.token_uuid) return `${getBasePathPrefix()}/aprobacion-gerencia/${apr.token_uuid}`
  return ''
})

const urlCotizacionGerenciaActual = computed(() => {
  const apr = opportunity.value?.aprobacion_gerencia || opportunity.value?.json_field?.crm_v1?.aprobacion_gerencia
  if (!apr) return ''
  if (apr.url_cotizacion) return apr.url_cotizacion
  if (apr.token_uuid) return `${getBasePathPrefix()}/api/aprobaciones-gerencia/public/${apr.token_uuid}/cotizacion`
  return ''
})

const urlOtGerenciaActual = computed(() => {
  const apr = opportunity.value?.aprobacion_gerencia || opportunity.value?.json_field?.crm_v1?.aprobacion_gerencia
  if (!apr) return ''
  if (apr.url_ot) return apr.url_ot
  if (apr.token_uuid) return `${getBasePathPrefix()}/api/aprobaciones-gerencia/public/${apr.token_uuid}/ot`
  return ''
})

const badgeVbGerencia = computed(() => {
  const est = estadoVbGerenciaActual.value
  if (est === 'APROBADO') {
    return {
      icon: '🟢',
      label: 'APROBADO',
      classes: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
      bannerClasses: 'bg-emerald-950/40 border-emerald-500/30 text-emerald-200'
    }
  }
  if (est === 'APROBADO_CON_OBS') {
    return {
      icon: '🟡',
      label: 'APROBADO CON OBS.',
      classes: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
      bannerClasses: 'bg-amber-950/50 border-amber-500/40 text-amber-200'
    }
  }
  if (est === 'RECHAZADO') {
    return {
      icon: '🔴',
      label: 'RECHAZADO',
      classes: 'bg-red-500/20 text-red-300 border-red-500/40',
      bannerClasses: 'bg-red-950/50 border-red-500/40 text-red-200'
    }
  }
  return {
    icon: '⏳',
    label: 'PENDIENTE VISACIÓN',
    classes: 'bg-purple-500/20 text-purple-300 border-purple-500/40',
    bannerClasses: 'bg-purple-950/40 border-purple-500/30 text-purple-200'
  }
})

const abrirEnlaceVbOmar = () => {
  if (urlAprobacionGerenciaActual.value) {
    window.open(urlAprobacionGerenciaActual.value, '_blank')
  }
}

const solicitarVbGerenciaOmar = async (opts = {}) => {
  const silencioso = Boolean(opts && opts.silencioso)
  const projectId = props.proyectoId || currentProyectoId.value
  if (!projectId) {
    if (!silencioso) {
      alert('Guarde primero la oportunidad o requerimiento antes de solicitar V°B° a Gerencia.')
    }
    return
  }

  solicitandoVbOmar.value = true
  try {
    const token = localStorage.getItem('token') || ''
    const { data } = await apiAxios.post(`/proyectos/${projectId}/solicitar-vb-gerencia`, {
      monto_neto: typeof totalNeto !== 'undefined' ? totalNeto.value : 0,
      solicitante_nombre: nombreEjecutivoComercial.value || 'Coordinación de Operaciones GSP'
    }, {
      headers: { Authorization: `Bearer ${token}` }
    })

    if (data && data.token) {
      opportunity.value.estado_vb_gerencia = 'PENDIENTE'
      opportunity.value.observacion_vb_gerencia = ''
      opportunity.value.aprobacion_gerencia = {
        id_token: data.token.id_token,
        token_uuid: data.token_uuid,
        url_aprobacion: data.url_aprobacion,
        url_cotizacion: data.url_cotizacion,
        url_ot: data.url_ot,
        estado: 'PENDIENTE'
      }
      if (!silencioso) {
        alert(`📱 Solicitud de V°B° enviada a Gerencia (Omar).\n\nEnlace de 1 solo uso generado:\n${data.url_completa || data.url_aprobacion}`)
      }
    }
  } catch (err) {
    console.error('Error al solicitar V°B° Gerencia:', err)
    if (!silencioso) {
      alert(err.response?.data?.error || 'Error al generar el enlace de aprobación para Gerencia.')
    }
  } finally {
    solicitandoVbOmar.value = false
  }
}
</script>

<style scoped>
.scrollbar-hide::-webkit-scrollbar { display: none; }
.scrollbar-hide { -ms-overflow-style: none; scrollbar-width: none; }

fieldset[disabled] input,
fieldset[disabled] select,
fieldset[disabled] textarea {
  opacity: 1 !important;
  color: #f8fafc !important;
  -webkit-text-fill-color: #f8fafc !important;
  background-color: #0a0f1e !important;
  cursor: not-allowed;
}

/* Anti autofill blanco de navegadores (Chrome / Edge) */
input:-webkit-autofill,
input:-webkit-autofill:hover, 
input:-webkit-autofill:focus, 
input:-webkit-autofill:active {
  -webkit-box-shadow: 0 0 0 30px #0a0f1e inset !important;
  -webkit-text-fill-color: #ffffff !important;
  transition: background-color 5000s ease-in-out 0s;
}
</style>
