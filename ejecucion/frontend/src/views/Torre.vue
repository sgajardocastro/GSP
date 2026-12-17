<template>
  <div class="space-y-1 text-left">
    <!-- Header Compacto -->
    <div class="bg-[#0a0f1e]/60 px-3 py-1 border border-white/5 rounded-xl flex flex-col md:flex-row md:items-center justify-between gap-2">
      <div>
        <div class="flex items-center gap-2 flex-wrap">
          <h2 class="text-sm font-black text-white uppercase tracking-wider font-display">Torre de Control Operativa</h2>
          <span 
            :class="['px-2 py-0.5 rounded-full text-[9px] font-bold border tracking-wider uppercase inline-flex items-center gap-1 shadow-sm', scopeLabel.color]"
            :title="`Usuario: ${currentUser?.name_frst || currentUser?.email || ''} | Roles: ${userRoles.join(', ') || 'Sin Rol'}`"
          >
            <span>{{ scopeLabel.icon }}</span>
            <span>{{ scopeLabel.text }}</span>
          </span>
        </div>
      </div>

      <!-- Buscador Omnibox Reactivo (Spec 16 - Sección 11) + Filtro Tipo (Spec 87) -->
      <div v-if="['kanban', 'kardex'].includes(activeView)" class="flex-1 flex flex-wrap items-center gap-2 max-w-2xl w-full md:w-auto">
        <div class="relative flex-1 min-w-[210px] flex items-center">
          <span class="absolute left-3 text-slate-400 pointer-events-none text-xs">🔍</span>
          <input 
            v-model="busquedaKanban"
            type="text" 
            placeholder="Buscar por N° Cotización, INT-, Cliente, Sucursal o Vendedor..." 
            @keydown.esc="busquedaKanban = ''"
            class="w-full bg-[#070b14] border border-white/10 rounded-xl pl-8 pr-16 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all shadow-inner"
          />
          <div class="absolute right-2 flex items-center gap-1.5">
            <span v-if="busquedaKanban" class="text-[9px] text-blue-400 font-mono font-bold bg-blue-500/10 px-1.5 py-0.5 rounded border border-blue-500/20">
              {{ totalCoincidenciasKanban }}
            </span>
            <button 
              v-if="busquedaKanban"
              @click="busquedaKanban = ''"
              type="button"
              class="text-slate-400 hover:text-white p-0.5 transition-colors"
              title="Limpiar búsqueda (Esc)"
            >
              ✕
            </button>
          </div>
        </div>

        <!-- Filtro rápido Tipo Proyecto: Todos | Comerciales | Internos -->
        <div class="flex items-center bg-[#070b14] p-1 rounded-xl border border-white/10 text-[11px] shrink-0">
          <button
            @click="filtroTipoProyecto = 'TODOS'"
            type="button"
            class="px-2.5 py-1 rounded-lg font-bold transition-all cursor-pointer"
            :class="filtroTipoProyecto === 'TODOS' ? 'bg-blue-600 text-white shadow' : 'text-slate-400 hover:text-white'"
          >
            Todos
          </button>
          <button
            @click="filtroTipoProyecto = 'COMERCIALES'"
            type="button"
            class="px-2.5 py-1 rounded-lg font-bold transition-all cursor-pointer"
            :class="filtroTipoProyecto === 'COMERCIALES' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-white'"
          >
            Comerciales
          </button>
          <button
            @click="filtroTipoProyecto = 'INTERNOS'"
            type="button"
            class="px-2.5 py-1 rounded-lg font-bold transition-all flex items-center gap-1 cursor-pointer"
            :class="filtroTipoProyecto === 'INTERNOS' ? 'bg-amber-500 text-black font-black shadow' : 'text-amber-400 hover:text-amber-300'"
          >
            <span>🔁</span>
            <span>Internos</span>
          </button>
        </div>

        <!-- Botón rápido Cabecera: + Req. Interno (Spec 87) -->
        <button
          @click="mostrarModalReqInterno = true"
          type="button"
          class="px-3 py-1.5 bg-amber-500/15 hover:bg-amber-500 text-amber-300 hover:text-black border border-dashed border-amber-400/70 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 shrink-0 cursor-pointer shadow-sm"
          title="Crear Requerimiento Interno de Operaciones sin pasar por preventa comercial"
        >
          <span>🔁</span>
          <span>+ Req. Interno</span>
        </button>

        <!-- Botón rápido Cabecera: Visita Manual / PDF (REQ-1240) -->
        <button
          @click="abrirModalVisitaManualTorre(null)"
          type="button"
          class="px-3 py-1.5 bg-cyan-500/15 hover:bg-cyan-500 text-cyan-300 hover:text-slate-950 border border-cyan-400/60 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 shrink-0 cursor-pointer shadow-sm"
          title="Descargar formulario PDF de Visita Técnica en blanco o cargar respaldo digitalizado (1 PDF + 3 fotos)"
        >
          <span>📋</span>
          <span>Visita Manual / PDF</span>
        </button>
      </div>

      <!-- Selector de Vistas Principal -->
      <div class="flex flex-wrap items-center bg-[#070b14] p-1 rounded-xl border border-white/10 shrink-0 gap-0.5">
        <button 
          @click="activeView = 'comercial'" 
          class="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer"
          :class="activeView === 'comercial' ? 'bg-indigo-600 text-white shadow-md shadow-indigo-500/20' : 'text-indigo-300/90 hover:text-white'"
          title="Seguimiento Comercial (Order-to-Cash): Matriz ejecutiva de cartera, EDPs y cobranza"
        >
          <span>📈</span>
          <span>Seguimiento Comercial</span>
        </button>

        <button 
          @click="activeView = 'kanban'" 
          class="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer"
          :class="activeView === 'kanban' ? 'bg-cyan-600 text-white shadow-md shadow-cyan-500/20' : 'text-slate-400 hover:text-white'"
          title="Vista Kanban: Tablero operativo con filtros avanzados y densidad ajustable"
        >
          <span>🗂️</span>
          <span>Kanban</span>
        </button>

        <button 
          @click="activeView = 'kardex'" 
          class="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer"
          :class="activeView === 'kardex' ? 'bg-amber-500 text-slate-950 font-black shadow-md shadow-amber-500/20' : 'text-amber-400/90 hover:text-amber-300'"
          title="Vista Cardex: Mueble tarjetero indexado con elevación de fichas por estado y fecha"
        >
          <span>🗄️</span>
          <span>Vista Cardex</span>
        </button>

        <button 
          v-if="!esComercialSinPmo"
          @click="activeView = 'pmo'" 
          class="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all relative cursor-pointer"
          :class="activeView === 'pmo' ? 'bg-blue-600 text-white shadow-md' : 'text-slate-400 hover:text-white'"
        >
          <span>📊</span>
          <span>Matriz PMO</span>
          <span v-if="alertasCriticasTotales > 0" class="w-2 h-2 rounded-full bg-red-500 animate-pulse"></span>
        </button>

        <button 
          @click="activeView = 'gantt'" 
          class="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer"
          :class="activeView === 'gantt' ? 'bg-blue-600 text-white shadow-md' : 'text-slate-400 hover:text-white'"
        >
          <span>📅</span>
          <span>Flota Gantt</span>
        </button>

        <button 
          v-if="!esComercialSinPmo"
          @click="activeView = 'contabilidad'" 
          class="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all relative cursor-pointer"
          :class="activeView === 'contabilidad' ? 'bg-blue-600 text-white shadow-md' : 'text-slate-400 hover:text-white'"
        >
          <span>💼</span>
          <span>Contabilidad</span>
        </button>
      </div>
    </div>

    <!-- ========================================================================= -->
    <!-- VISTA 0: SEGUIMIENTO COMERCIAL (ORDER-TO-CASH)                           -->
    <!-- ========================================================================= -->
    <div v-if="activeView === 'comercial'" class="mt-0.5 space-y-2 animate-fadeIn">
      <MatrizSeguimientoComercial :initial-etapa="etapaComercialQuery" @archivado="onProyectoArchivado" />
    </div>

    <!-- ========================================================================= -->
    <!-- VISTA 1: KANBAN OPERATIVO CON FILTROS MULTICRITERIO Y FECHAS CON FICHAS   -->
    <!-- ========================================================================= -->
    <div v-else-if="activeView === 'kanban'" class="mt-0.5 space-y-1 animate-fadeIn">
      <!-- Barra de Comando y Filtros Multicriterio (Compacta, Cero Espacio Perdido) -->
      <div class="bg-[#0b1120] border border-cyan-500/25 rounded-xl px-2.5 py-1 space-y-1 shadow-lg">
        <!-- Fila 1: Modo Fecha + Presets Rápidos + Rango Fecha + Resumen de Negocios + Densidad -->
        <div class="flex flex-wrap items-center justify-between gap-1.5">
          <div class="flex flex-wrap items-center gap-1.5">
            <!-- Selector Tipo de Fecha: Ejecución vs Venta -->
            <div class="flex items-center bg-[#060a12] p-0.5 rounded-lg border border-white/10 text-[11px]">
              <button
                type="button"
                @click="tipoFechaKanbanPro = 'EJECUCION'"
                class="px-2 py-0.5 rounded-md font-bold transition-all cursor-pointer flex items-center gap-1"
                :class="tipoFechaKanbanPro === 'EJECUCION' ? 'bg-cyan-600 text-white shadow' : 'text-slate-400 hover:text-white'"
              >
                <span>📅</span>
                <span>Fecha Ejecución</span>
              </button>
              <button
                type="button"
                @click="tipoFechaKanbanPro = 'VENTA'"
                class="px-2 py-0.5 rounded-md font-bold transition-all cursor-pointer flex items-center gap-1"
                :class="tipoFechaKanbanPro === 'VENTA' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-white'"
              >
                <span>🏷️</span>
                <span>Fecha Venta</span>
              </button>
            </div>

            <!-- Presets Rápidos de Fecha -->
            <div class="flex items-center bg-[#060a12] p-0.5 rounded-lg border border-white/10 text-[11px] flex-wrap">
              <button
                v-for="preset in [
                  { id: 'TODOS', label: 'Todas' },
                  { id: 'HOY', label: '⚡ Hoy' },
                  { id: 'MANANA', label: 'Mañana' },
                  { id: 'SEMANA', label: 'Esta Semana' },
                  { id: 'MES', label: 'Este Mes' }
                ]"
                :key="preset.id"
                type="button"
                @click="seleccionarPresetFechaPro(preset.id)"
                class="px-2 py-0.5 rounded-md font-bold transition-all cursor-pointer"
                :class="presetFechaKanbanPro === preset.id ? 'bg-amber-500 text-slate-950 font-black' : 'text-slate-400 hover:text-white'"
              >
                {{ preset.label }}
              </button>
            </div>

            <!-- Inputs Rango Desde / Hasta -->
            <div class="flex items-center gap-1.5 bg-[#060a12] px-2 py-0.5 rounded-lg border border-white/10 text-[11px]">
              <span class="text-slate-500 font-bold">Desde:</span>
              <input
                v-model="fechaDesdeKanbanPro"
                @change="presetFechaKanbanPro = 'CUSTOM'"
                type="date"
                class="bg-transparent text-white font-mono text-[11px] focus:outline-none cursor-pointer"
              />
              <span class="text-slate-600">➔</span>
              <span class="text-slate-500 font-bold">Hasta:</span>
              <input
                v-model="fechaHastaKanbanPro"
                @change="presetFechaKanbanPro = 'CUSTOM'"
                type="date"
                class="bg-transparent text-white font-mono text-[11px] focus:outline-none cursor-pointer"
              />
            </div>
          </div>

          <!-- Controles Derecha: Resumen de Negocios Integrado + Limpiar + Densidad -->
          <div class="flex items-center gap-2 shrink-0">
            <span class="text-slate-400 font-semibold text-[11px] whitespace-nowrap">
              Mostrando <strong class="text-cyan-400 font-mono">{{ totalCoincidenciasKanbanPro }}</strong> de <strong class="text-white font-mono">{{ totalProyectosTablero }}</strong> negocios
            </span>
            <button
              v-if="tieneFiltrosActivosKanbanPro"
              type="button"
              @click="limpiarFiltrosKanbanPro"
              class="px-2 py-0.5 rounded bg-red-500/20 hover:bg-red-500 text-red-300 hover:text-white font-bold text-[10px] uppercase tracking-wider transition-colors cursor-pointer"
              title="Limpiar todos los filtros"
            >
              ✕ Limpiar
            </button>
            <div class="flex items-center bg-[#060a12] p-0.5 rounded-lg border border-white/10 text-[11px]">
              <button
                type="button"
                @click="densidadKanbanPro = 'expandida'"
                class="px-2 py-0.5 rounded-md font-bold transition-all cursor-pointer"
                :class="densidadKanbanPro === 'expandida' ? 'bg-cyan-600 text-white' : 'text-slate-400 hover:text-white'"
                title="Tarjeta Operativa Detallada"
              >
                ▤ Detallada
              </button>
              <button
                type="button"
                @click="densidadKanbanPro = 'compacta'"
                class="px-2 py-0.5 rounded-md font-bold transition-all cursor-pointer"
                :class="densidadKanbanPro === 'compacta' ? 'bg-cyan-600 text-white' : 'text-slate-400 hover:text-white'"
                title="Tarjeta Compacta para Full Sucursal"
              >
                ☰ Compacta
              </button>
            </div>
          </div>
        </div>

        <!-- Tira Interactiva de Fechas con Fichas (incorporada desde Vista Cardex) -->
        <div v-if="fechasDisponiblesKardex.length > 0" class="flex items-center gap-1 overflow-x-auto pt-0.5 border-t border-white/5 max-w-full">
          <span class="text-[10px] text-slate-400 font-bold uppercase px-1 shrink-0">Fechas con fichas:</span>
          <button
            v-for="itemFecha in fechasDisponiblesKardex"
            :key="itemFecha.iso"
            type="button"
            @click="seleccionarFechaPuntualKardex(itemFecha.iso)"
            class="px-2 py-0.5 rounded-lg text-[10px] font-mono font-bold border transition-all shrink-0 cursor-pointer flex items-center gap-1"
            :class="fechaPuntualKardex === itemFecha.iso
              ? 'bg-cyan-500 text-slate-950 border-cyan-300 font-black scale-105 shadow-md shadow-cyan-500/30'
              : 'bg-[#070b14] text-cyan-300 border-cyan-500/25 hover:border-cyan-400'"
          >
            <span>{{ itemFecha.label }}</span>
            <span class="px-1 rounded bg-black/30 text-[9px]" :class="fechaPuntualKardex === itemFecha.iso ? 'text-white' : 'text-amber-300'">
              {{ itemFecha.count }}
            </span>
          </button>
        </div>

        <!-- Fila 2: Selectores por Operador, Rigger, Equipo, Cliente y Comercial -->
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-1.5 pt-0.5 border-t border-white/5">
          <!-- Filtro Operador -->
          <div class="flex items-center gap-1.5 bg-[#060a12] px-2 py-0.5 rounded-lg border border-white/10">
            <span class="text-xs">👷</span>
            <select v-model="filtroOperadorKanbanPro" class="w-full bg-[#060a12] text-xs text-white focus:outline-none cursor-pointer">
              <option value="">Operador: Todos</option>
              <option value="__SIN_OPERADOR__">⚠️ Sin Operador Asignado</option>
              <option v-for="op in opcionesOperadoresKanban" :key="op" :value="op">{{ op }}</option>
            </select>
          </div>

          <!-- Filtro Rigger -->
          <div class="flex items-center gap-1.5 bg-[#060a12] px-2 py-0.5 rounded-lg border border-white/10">
            <span class="text-xs">🦺</span>
            <select v-model="filtroRiggerKanbanPro" class="w-full bg-[#060a12] text-xs text-white focus:outline-none cursor-pointer">
              <option value="">Rigger: Todos</option>
              <option value="__SOLO_RIGGER__">🦺 Servicio Solo Rigger</option>
              <option value="__FALTA_RIGGER__">⚠️ Requiere Rigger (Sin Asignar)</option>
              <option v-for="rg in opcionesRiggersKanban" :key="rg" :value="rg">{{ rg }}</option>
            </select>
          </div>

          <!-- Filtro Equipo / Patente -->
          <div class="flex items-center gap-1.5 bg-[#060a12] px-2 py-0.5 rounded-lg border border-white/10">
            <span class="text-xs">🚜</span>
            <select v-model="filtroEquipoKanbanPro" class="w-full bg-[#060a12] text-xs text-white focus:outline-none cursor-pointer">
              <option value="">Equipo / Patente: Todos</option>
              <option v-for="eq in opcionesEquiposKanban" :key="eq" :value="eq">{{ eq }}</option>
            </select>
          </div>

          <!-- Filtro Cliente -->
          <div class="flex items-center gap-1.5 bg-[#060a12] px-2 py-0.5 rounded-lg border border-white/10">
            <span class="text-xs">🏢</span>
            <select v-model="filtroClienteKanbanPro" class="w-full bg-[#060a12] text-xs text-white focus:outline-none cursor-pointer">
              <option value="">Cliente: Todos</option>
              <option v-for="cl in opcionesClientesKanban" :key="cl" :value="cl">{{ cl }}</option>
            </select>
          </div>

          <!-- Filtro Ejecutivo Comercial -->
          <div class="flex items-center gap-1.5 bg-[#060a12] px-2 py-0.5 rounded-lg border border-white/10">
            <span class="text-xs">👤</span>
            <select v-model="filtroVendedorKanbanPro" class="w-full bg-[#060a12] text-xs text-white focus:outline-none cursor-pointer">
              <option value="">Comercial: Todos</option>
              <option v-for="ve in opcionesVendedoresKanban" :key="ve" :value="ve">{{ ve }}</option>
            </select>
          </div>
        </div>
      </div>

      <!-- 6 Columnas del Kanban + Filtros (Con Tarjeta Operativa Enriquecida y Densidad Dual) -->
      <div class="grid grid-cols-1 lg:grid-cols-6 gap-3 h-[calc(100vh-210px)] overflow-y-auto">
        <div
          v-for="col in columnasKanbanPro"
          :key="col.id"
          class="bg-[#0f1629] border-t-4 border border-white/5 rounded-xl p-2.5 flex flex-col min-h-0"
          :class="col.borderTopClass"
        >
          <!-- Cabecera de Columna -->
          <div class="flex justify-between items-center mb-3 px-0.5">
            <div class="flex items-center gap-1.5 min-w-0">
              <span class="w-2 h-2 rounded-full shrink-0" :class="col.dotClass"></span>
              <span class="text-[11px] font-black uppercase text-white truncate" :title="col.titulo">{{ col.titulo }}</span>
            </div>
            <span class="bg-black/30 text-[10px] font-mono font-bold px-2 py-0.5 rounded border shrink-0" :class="col.badgeCountClass">
              {{ col.items.length }}<span v-if="tieneFiltrosActivosKanbanPro" class="text-slate-500">/{{ col.totalSinFiltro }}</span>
            </span>
          </div>

          <!-- Botones rápidos en Columna 1 -->
          <div v-if="col.id === 'preventa'" class="grid grid-cols-2 gap-1.5 mb-2.5">
            <button @click="abrirCotizacion" class="py-1.5 bg-[#6366f1]/10 hover:bg-[#6366f1]/20 border border-[#6366f1]/30 text-[#818cf8] rounded-lg text-[10px] font-bold transition-all cursor-pointer">
              + Oportunidad
            </button>
            <button @click="mostrarModalReqInterno = true" class="py-1.5 bg-amber-500/10 hover:bg-amber-500/20 border border-dashed border-amber-400/60 text-amber-300 rounded-lg text-[10px] font-black transition-all cursor-pointer">
              🔁 + Interno
            </button>
          </div>

          <!-- Lista de Tarjetas -->
          <div class="space-y-2 flex-1 overflow-y-auto pr-0.5">
            <div
              v-for="p in col.items"
              :key="p.id_proyecto"
              @click="abrirProyecto(p.id_proyecto, col.subtab)"
              class="bg-[#151d35] border rounded-lg transition-all cursor-pointer text-left hover:brightness-110"
              :class="[
                densidadKanbanPro === 'compacta' ? 'p-2 space-y-1' : 'p-2.5 space-y-2',
                esProyectoInterno(p)
                  ? 'border-l-4 border-dashed border-amber-400 bg-amber-500/5'
                  : 'border-white/10 hover:border-cyan-400/50'
              ]"
            >
              <!-- Línea 1: Folio + Indicador Acreditación Compacto + Badge Solo Rigger / Prioridad -->
              <div class="flex items-center justify-between gap-1 flex-wrap">
                <div class="flex items-center gap-1.5 min-w-0 flex-wrap">
                  <span class="text-[10px] font-mono font-black tracking-tight" :class="col.codeTextClass">
                    {{ p.codi_proyecto || '—' }}
                  </span>
                  <span
                    v-if="getFichaOperativa(p).esSoloRigger"
                    class="text-[8px] font-black uppercase px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-400/40"
                  >
                    🦺 SOLO RIGGER
                  </span>
                  <span
                    v-if="getFichaOperativa(p).esRental"
                    class="text-[8px] font-black uppercase px-1.5 py-0.5 rounded bg-teal-500/20 text-teal-300 border border-teal-400/40"
                    title="Servicio RENTAL sin operador — Reportes diarios opcionales"
                  >
                    RENTAL · SIN OPERADOR
                  </span>
                  <span
                    v-if="col.id === 'ejecucion' && getBadgeEdpEnEjecucion(p)"
                    class="text-[8.5px] font-mono font-bold uppercase px-1.5 py-0.5 rounded border"
                    :class="getBadgeEdpEnEjecucion(p).classes"
                    :title="getBadgeEdpEnEjecucion(p).tooltip"
                  >
                    {{ getBadgeEdpEnEjecucion(p).label }}
                  </span>
                </div>
                <div class="flex items-center gap-1 shrink-0">
                  <!-- Píldora compacta de acreditación en vez del círculo gigante -->
                  <span
                    v-if="col.esOperativa && !esProyectoInterno(p)"
                    @click.stop="abrirProyecto(p.id_proyecto, 'acreditaciones')"
                    class="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded border cursor-pointer"
                    :class="calcularPorcentajeAcreditacion(p) === 100 ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' : 'bg-red-500/15 text-red-300 border-red-500/30'"
                    title="Porcentaje de Acreditación (Clic para abrir Acreditaciones)"
                  >
                    Acr: {{ calcularPorcentajeAcreditacion(p) }}%
                  </span>
                  <span v-if="densidadKanbanPro === 'compacta' && formatMonto(p)" class="text-[9px] font-mono font-bold text-emerald-300">
                    {{ formatMonto(p) }}
                  </span>
                </div>
              </div>

              <!-- Línea 2: Cliente y Obra -->
              <div>
                <h4 class="text-[11px] font-extrabold text-white leading-tight truncate" :title="p.nombre_cliente">
                  {{ p.nombre_cliente || '—' }}
                </h4>
                <p v-if="densidadKanbanPro === 'expandida'" class="text-[10px] text-slate-400 truncate mt-0.5" :title="p.nombre_proyecto">
                  {{ p.nombre_proyecto }}
                </p>
              </div>

              <!-- Bloque Fechas (Siempre visible en Fase Operativa y Comercial) -->
              <div class="bg-[#0a0f1d] border border-white/5 rounded px-2 py-1 text-[9.5px] font-mono space-y-0.5">
                <div class="flex items-center justify-between gap-1 text-cyan-300">
                  <span class="text-slate-400 font-sans font-semibold">📅 Ejec:</span>
                  <span class="font-bold truncate">{{ getFichaOperativa(p).fechaEjecRango }}</span>
                </div>
                <div v-if="densidadKanbanPro === 'expandida' || !col.esOperativa" class="flex items-center justify-between gap-1 text-indigo-300">
                  <span class="text-slate-500 font-sans font-semibold">🏷️ Venta:</span>
                  <span>{{ getFichaOperativa(p).fechaVentaLabel }}</span>
                </div>
              </div>

              <!-- Bloque Recursos Operativos (Visible en Columnas Operativas 3, 4, 5 y 6) -->
              <div v-if="col.esOperativa" class="bg-[#0b1324] border border-cyan-500/15 rounded px-2 py-1.5 text-[10px] space-y-1">
                <div v-if="densidadKanbanPro === 'expandida'" class="flex items-center justify-between gap-1">
                  <span class="text-slate-400 text-[9px] uppercase font-bold">Equipo:</span>
                  <span class="font-mono font-bold text-white truncate max-w-[160px]" :title="getFichaOperativa(p).equipoLabel">
                    {{ getFichaOperativa(p).equipoLabel }}
                  </span>
                </div>
                <div class="flex items-center justify-between gap-1">
                  <span class="text-slate-400 text-[9px] uppercase font-bold">👷 Operador:</span>
                  <span
                    v-if="getFichaOperativa(p).esRental && !getFichaOperativa(p).operadorNombre"
                    class="font-bold truncate max-w-[155px] text-teal-300"
                    title="Arriendo Rental sin operador (Reportes opcionales)"
                  >
                    RENTAL · SIN OPERADOR
                  </span>
                  <span
                    v-else
                    class="font-semibold truncate max-w-[155px]"
                    :class="getFichaOperativa(p).sinOperador ? 'text-amber-400 font-bold' : 'text-cyan-200'"
                    :title="getFichaOperativa(p).operadorLabel"
                  >
                    {{ getFichaOperativa(p).operadorLabel }}
                  </span>
                </div>
                <div class="flex items-center justify-between gap-1">
                  <span class="text-slate-400 text-[9px] uppercase font-bold">🦺 Rigger:</span>
                  <span
                    class="font-semibold truncate max-w-[155px]"
                    :class="getFichaOperativa(p).faltaRigger ? 'text-red-400 font-bold' : 'text-emerald-300'"
                    :title="getFichaOperativa(p).riggerLabel"
                  >
                    {{ getFichaOperativa(p).riggerLabel }}
                  </span>
                </div>
              </div>

              <!-- En Columnas Comerciales (1 y 2): Familia, Comercial y Monto -->
              <div v-else class="text-[10px] text-slate-300 space-y-0.5">
                <p class="truncate text-slate-400">{{ p.json_field?.crm_v1?.familia_servicio || p.objetivo_proyecto || '—' }}</p>
                <div class="flex items-center justify-between pt-0.5">
                  <span v-if="getNombreVendedor(p)" class="text-[9px] text-indigo-400 truncate max-w-[130px]">👤 {{ getNombreVendedor(p) }}</span>
                  <span v-if="formatMonto(p)" class="text-[10px] font-mono font-bold text-white">{{ formatMonto(p) }}</span>
                </div>
              </div>

              <!-- Footer en modo expandido operativo -->
              <div v-if="col.esOperativa && densidadKanbanPro === 'expandida'" class="flex items-center justify-between pt-1 border-t border-white/5 text-[9px]">
                <span v-if="getNombreVendedor(p)" class="text-indigo-400 truncate max-w-[130px]">👤 {{ getNombreVendedor(p) }}</span>
                <span v-else class="text-slate-500">{{ col.etiquetaPie }}</span>
                <span v-if="formatMonto(p)" class="font-mono font-bold text-white">{{ formatMonto(p) }}</span>
              </div>
              <!-- Botón Pasar a Biblioteca en última columna del Kanban (Exclusivo Control de Gestión / Admin — REQ-1256) -->
              <div v-if="col.id === 'finalizado' && puedeArchivarBibliotecaKanban" class="pt-1.5 mt-1 border-t border-white/5">
                <button
                  type="button"
                  @click.stop="archivarProyectoBibliotecaKanban(p)"
                  class="w-full py-1 px-2 rounded-md bg-emerald-600/20 hover:bg-emerald-600/35 text-emerald-300 border border-emerald-500/40 text-[10px] font-bold flex items-center justify-center gap-1 transition-all cursor-pointer"
                  title="Validar REF 4/4 (saldo $0) y pasar a Biblioteca sacando del Kanban"
                >
                  <span>📚</span>
                  <span>Pasar a Biblioteca</span>
                </button>
              </div>
            </div>

            <div v-if="col.items.length === 0" class="text-center py-8 text-[11px] text-slate-500 italic">
              Sin fichas con los filtros actuales
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- ========================================================================= -->
    <!-- VISTA 2: VISTA CARDEX — TARJETERO INDEXADO CON ELEVACIÓN DE FICHAS        -->
    <!-- ========================================================================= -->
    <div v-else-if="activeView === 'kardex'" class="space-y-3 animate-fadeIn">
      <!-- Panel de Control de Vista Cardex -->
      <div class="bg-gradient-to-r from-[#0d1326] via-[#11182d] to-[#0d1326] border border-amber-500/35 rounded-xl p-3.5 space-y-3 shadow-xl">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex items-center gap-2.5">
            <div class="w-9 h-9 rounded-lg bg-amber-500/15 border border-amber-400/40 flex items-center justify-center text-lg shadow-inner">
              🗄️
            </div>
            <div>
              <div class="flex items-center gap-2">
                <h3 class="text-xs font-black uppercase tracking-wider text-amber-300">Vista Cardex — Tarjetero Indexado</h3>
                <span class="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-200 border border-amber-400/30 font-mono font-bold">
                  {{ totalLevantadasKardex }} fichas levantadas de {{ totalProyectosTablero }}
                </span>
              </div>
              <p class="text-[11px] text-slate-400">
                En reposo solo se asoma el <strong class="text-white">N° de Negocio y el Cliente</strong>. Selecciona criterios por <strong class="text-amber-300">Fecha, Operador o Rigger</strong> (o toca una pestaña) para desplegar las fichas.
              </p>
            </div>
          </div>

          <!-- Botones de Acción Rápida del Tarjetero -->
          <div class="flex flex-wrap items-center gap-2">
            <label class="inline-flex items-center gap-1.5 text-[11px] text-slate-300 bg-[#070b14] px-2.5 py-1.5 rounded-lg border border-white/10 cursor-pointer select-none">
              <input type="checkbox" v-model="kardexSoloLevantadas" class="accent-amber-500 rounded cursor-pointer" />
              <span>Ocultar fichas guardadas</span>
            </label>
            <button
              type="button"
              @click="kardexLevantarTodas = !kardexLevantarTodas"
              class="px-3 py-1.5 rounded-lg text-[11px] font-bold border transition-all cursor-pointer"
              :class="kardexLevantarTodas ? 'bg-amber-500 text-slate-950 border-amber-400 font-black' : 'bg-[#070b14] text-amber-300 border-amber-500/30 hover:bg-amber-500/10'"
            >
              {{ kardexLevantarTodas ? '🔽 Guardar todas en el cajón' : '🔼 Levantar todas las fichas' }}
            </button>
            <button
              v-if="tieneCriterioActivoKardex"
              type="button"
              @click="limpiarFiltrosKanbanPro"
              class="px-2.5 py-1.5 rounded-lg bg-red-500/15 hover:bg-red-500/25 text-red-300 border border-red-500/30 font-bold text-[11px] transition-all cursor-pointer"
            >
              ✕ Bajar Fichas (Reset)
            </button>
          </div>
        </div>

        <!-- Tira Interactiva de Fechas ("Teclado del Tarjetero") -->
        <div class="flex flex-wrap items-center gap-2 pt-2 border-t border-white/10">
          <!-- Selector Modo Fecha: Ejecución vs Venta -->
          <div class="flex items-center bg-[#060a12] p-0.5 rounded-lg border border-white/10 text-[11px] shrink-0">
            <button
              type="button"
              @click="tipoFechaKanbanPro = 'EJECUCION'"
              class="px-2.5 py-1 rounded-md font-bold transition-all cursor-pointer"
              :class="tipoFechaKanbanPro === 'EJECUCION' ? 'bg-amber-500 text-slate-950 font-black' : 'text-slate-400 hover:text-white'"
            >
              📅 Por Fecha Ejecución
            </button>
            <button
              type="button"
              @click="tipoFechaKanbanPro = 'VENTA'"
              class="px-2.5 py-1 rounded-md font-bold transition-all cursor-pointer"
              :class="tipoFechaKanbanPro === 'VENTA' ? 'bg-indigo-600 text-white font-bold' : 'text-slate-400 hover:text-white'"
            >
              🏷️ Por Fecha Venta / Cotiz
            </button>
          </div>

          <!-- Presets Rápidos -->
          <div class="flex items-center bg-[#060a12] p-0.5 rounded-lg border border-white/10 text-[11px]">
            <button
              v-for="preset in [
                { id: 'TODOS', label: 'Todos' },
                { id: 'HOY', label: 'Hoy' },
                { id: 'MANANA', label: 'Mañana' },
                { id: 'SEMANA', label: 'Esta Semana' },
                { id: 'MES', label: 'Este Mes' }
              ]"
              :key="preset.id"
              type="button"
              @click="seleccionarPresetFechaPro(preset.id)"
              class="px-2 py-1 rounded-md font-bold transition-all cursor-pointer"
              :class="presetFechaKanbanPro === preset.id && !fechaPuntualKardex ? 'bg-amber-500 text-slate-950 font-black' : 'text-slate-400 hover:text-white'"
            >
              {{ preset.label }}
            </button>
          </div>

          <!-- Botones Píldora de Fechas Específicas -->
          <div v-if="fechasDisponiblesKardex.length > 0" class="flex items-center gap-1 overflow-x-auto py-0.5 max-w-[460px]">
            <button
              v-for="itemFecha in fechasDisponiblesKardex"
              :key="itemFecha.iso"
              type="button"
              @click="seleccionarFechaPuntualKardex(itemFecha.iso)"
              class="px-2 py-0.5 rounded-lg text-[10px] font-mono font-bold border transition-all shrink-0 cursor-pointer flex items-center gap-1"
              :class="fechaPuntualKardex === itemFecha.iso
                ? 'bg-amber-400 text-slate-950 border-amber-300 font-black scale-105 shadow-md shadow-amber-500/30'
                : 'bg-[#070b14] text-amber-300 border-amber-500/25 hover:border-amber-400'"
            >
              <span>{{ itemFecha.label }}</span>
              <span class="px-1 rounded bg-black/30 text-[9px]" :class="fechaPuntualKardex === itemFecha.iso ? 'text-black' : 'text-amber-200'">
                {{ itemFecha.count }}
              </span>
            </button>
          </div>

          <!-- Rango Personalizado -->
          <div class="flex items-center gap-1 bg-[#060a12] px-2 py-1 rounded-lg border border-white/10 text-[11px] ml-auto">
            <span class="text-slate-500 font-bold">Desde:</span>
            <input
              v-model="fechaDesdeKanbanPro"
              @change="presetFechaKanbanPro = 'CUSTOM'; fechaPuntualKardex = ''"
              type="date"
              class="bg-transparent text-white font-mono text-[11px] focus:outline-none cursor-pointer"
            />
            <span class="text-slate-600">➔</span>
            <span class="text-slate-500 font-bold">Hasta:</span>
            <input
              v-model="fechaHastaKanbanPro"
              @change="presetFechaKanbanPro = 'CUSTOM'; fechaPuntualKardex = ''"
              type="date"
              class="bg-transparent text-white font-mono text-[11px] focus:outline-none cursor-pointer"
            />
          </div>
        </div>

        <!-- Filtros Secundarios: Operador, Rigger, Equipo y Cliente -->
        <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10">
          <div class="flex flex-wrap items-center gap-2">
            <select
              v-model="filtroOperadorKanbanPro"
              class="bg-[#060a12] border border-white/10 rounded-lg px-2.5 py-1 text-[11px] text-white focus:outline-none focus:border-amber-500 cursor-pointer max-w-[170px]"
            >
              <option value="">👤 Todos los Operadores</option>
              <option v-for="op in opcionesOperadoresKanban" :key="op" :value="op">{{ op }}</option>
            </select>

            <select
              v-model="filtroRiggerKanbanPro"
              class="bg-[#060a12] border border-white/10 rounded-lg px-2.5 py-1 text-[11px] text-white focus:outline-none focus:border-amber-500 cursor-pointer max-w-[170px]"
            >
              <option value="">🦺 Todos los Riggers</option>
              <option v-for="rig in opcionesRiggersKanban" :key="rig" :value="rig">{{ rig }}</option>
            </select>

            <select
              v-model="filtroEquipoKanbanPro"
              class="bg-[#060a12] border border-white/10 rounded-lg px-2.5 py-1 text-[11px] text-white focus:outline-none focus:border-amber-500 cursor-pointer max-w-[180px]"
            >
              <option value="">🚜 Todas las Máquinas</option>
              <option v-for="eq in opcionesEquiposKanban" :key="eq" :value="eq">{{ eq }}</option>
            </select>

            <select
              v-model="filtroClienteKanbanPro"
              class="bg-[#060a12] border border-white/10 rounded-lg px-2.5 py-1 text-[11px] text-white focus:outline-none focus:border-amber-500 cursor-pointer max-w-[180px]"
            >
              <option value="">🏢 Todos los Clientes</option>
              <option v-for="cli in opcionesClientesKanban" :key="cli" :value="cli">{{ cli }}</option>
            </select>

            <select
              v-model="filtroVendedorKanbanPro"
              class="bg-[#060a12] border border-white/10 rounded-lg px-2.5 py-1 text-[11px] text-white focus:outline-none focus:border-amber-500 cursor-pointer max-w-[170px]"
            >
              <option value="">💼 Todos los Comerciales</option>
              <option v-for="vend in opcionesVendedoresKanban" :key="vend" :value="vend">{{ vend }}</option>
            </select>
          </div>

          <div v-if="tieneCriterioActivoKardex" class="text-[11px] text-amber-300 font-mono flex items-center gap-1.5">
            <span>✨ Elevando fichas coincidentes</span>
          </div>
        </div>
      </div>

      <!-- 6 Cajones del Mueble Tarjetero Cardex -->
      <div class="grid grid-cols-1 lg:grid-cols-6 gap-3.5 h-[calc(100vh-340px)] overflow-y-auto">
        <div
          v-for="col in columnasKardex3D"
          :key="col.id"
          class="kardex-cabinet-column bg-[#0b1020] border-t-4 border border-white/10 rounded-xl p-2.5 flex flex-col min-h-0 shadow-2xl"
          :class="col.borderTopClass"
        >
          <!-- Cabecera Metálica del Cajón Cardex -->
          <div class="flex justify-between items-center mb-3 pb-2 border-b border-white/10 px-1">
            <div class="flex items-center gap-1.5 min-w-0">
              <span class="w-2 h-2 rounded-full shrink-0" :class="col.dotClass"></span>
              <span class="text-[11px] font-black uppercase text-white truncate" :title="col.titulo">{{ col.titulo }}</span>
            </div>
            <div class="flex items-center gap-1 shrink-0">
              <span
                v-if="col.levantadasCount > 0"
                class="bg-amber-500 text-slate-950 text-[9px] font-mono font-black px-1.5 py-0.5 rounded shadow"
                title="Fichas levantadas en este cajón"
              >
                ▲ {{ col.levantadasCount }}
              </span>
              <span class="bg-black/40 text-[10px] font-mono text-slate-400 font-bold px-1.5 py-0.5 rounded border border-white/10">
                {{ col.items.length }}
              </span>
            </div>
          </div>

          <!-- Interior del Cajón Tarjetero -->
          <div class="kardex-drawer-viewport flex-1 overflow-y-auto px-1 pt-2 pb-8">
            <div
              v-for="(p, idx) in col.items"
              :key="p.id_proyecto"
              @mouseenter="hoveredKardexId = p.id_proyecto"
              @mouseleave="hoveredKardexId = null"
              @click="toggleTarjetaKardexManual(p.id_proyecto)"
              class="kardex-card-3d select-none cursor-pointer"
              :class="[
                esTarjetaLevantadaKardex(p) ? 'is-lifted' : 'is-resting',
                tieneCriterioActivoKardex && !esTarjetaCoincidenteCriterio(p) && !kardexPinesManuales.has(p.id_proyecto) ? 'is-dimmed' : ''
              ]"
              :style="{ zIndex: esTarjetaLevantadaKardex(p) ? 50 + idx : idx + 1 }"
            >
              <!-- CEJA / PESTAÑA SUPERIOR DEL TARJETERO (Siempre visible: Solo N° Negocio y Cliente) -->
              <div
                class="kardex-tab-header flex items-center justify-between gap-1.5 px-2.5 py-2 rounded-t-lg border-t border-x transition-all"
                :class="esTarjetaLevantadaKardex(p)
                  ? 'bg-gradient-to-r from-[#1e293b] via-[#172554] to-[#1e293b] border-amber-400/80 shadow-lg'
                  : 'bg-gradient-to-b from-[#172036] to-[#0f172a] border-white/15 hover:border-cyan-400/50'"
              >
                <div class="flex items-center gap-1.5 min-w-0 flex-1">
                  <span
                    class="text-[9.5px] font-mono font-black px-1.5 py-0.5 rounded shrink-0 border"
                    :class="esTarjetaLevantadaKardex(p)
                      ? 'bg-amber-500 text-slate-950 border-amber-300'
                      : 'bg-black/40 text-cyan-300 border-white/10'"
                  >
                    {{ p.codi_proyecto || `ID-${p.id_proyecto}` }}
                  </span>
                  <span
                    class="text-[10.5px] font-bold truncate"
                    :class="esTarjetaLevantadaKardex(p) ? 'text-white' : 'text-slate-200'"
                    :title="p.nombre_cliente"
                  >
                    {{ p.nombre_cliente || 'Sin Cliente' }}
                  </span>
                </div>
                <span
                  class="text-[8.5px] font-mono shrink-0 px-1 py-0.5 rounded"
                  :class="esTarjetaLevantadaKardex(p) ? 'text-amber-300 bg-amber-500/15 font-bold' : 'text-slate-400'"
                >
                  {{ tipoFechaKanbanPro === 'EJECUCION' ? getFichaOperativa(p).fechaEjecIniCorto : getFichaOperativa(p).fechaVentaCorto }}
                </span>
              </div>

              <!-- CUERPO DE LA FICHA (Se despliega al levantarse la tarjeta) -->
              <div
                v-if="esTarjetaLevantadaKardex(p)"
                class="kardex-card-body bg-[#131c33] border-x border-b border-amber-400/70 rounded-b-lg p-2.5 space-y-2 text-left shadow-2xl"
              >
                <div class="flex items-center justify-between gap-1 border-b border-white/10 pb-1.5">
                  <p class="text-[10px] text-slate-300 font-semibold truncate" :title="p.nombre_proyecto">
                    📍 {{ p.nombre_proyecto || 'Sin nombre de obra' }}
                  </p>
                  <span
                    v-if="getFichaOperativa(p).esSoloRigger"
                    class="text-[8px] font-black uppercase px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-400/40 shrink-0"
                  >
                    🦺 SOLO RIGGER
                  </span>
                  <span
                    v-if="getFichaOperativa(p).esRental"
                    class="text-[8px] font-black uppercase px-1.5 py-0.5 rounded bg-teal-500/20 text-teal-300 border border-teal-400/40 shrink-0"
                  >
                    RENTAL · SIN OPERADOR
                  </span>
                </div>

                <!-- Fechas de Ejecución y Venta -->
                <div class="bg-[#090d18] border border-white/10 rounded p-1.5 text-[9.5px] font-mono space-y-0.5">
                  <div class="flex items-center justify-between text-slate-300">
                    <span class="text-slate-500 text-[9px]">Ejecución:</span>
                    <span class="text-white font-bold">{{ getFichaOperativa(p).fechaEjecRango }}</span>
                  </div>
                  <div class="flex items-center justify-between gap-1 text-indigo-300">
                    <span class="text-indigo-400/70 text-[9px]">Venta / Cotiz:</span>
                    <span>{{ getFichaOperativa(p).fechaVenta }}</span>
                  </div>
                </div>

                <!-- Recursos Asignados -->
                <div class="bg-[#0b1324] border border-cyan-500/15 rounded p-1.5 text-[9.5px] space-y-1">
                  <div class="flex items-center justify-between gap-1">
                    <span class="text-slate-400 text-[9px]">Equipo:</span>
                    <span class="text-cyan-300 font-bold truncate max-w-[130px]" :title="getFichaOperativa(p).equipo">{{ getFichaOperativa(p).equipo }}</span>
                  </div>
                  <div class="flex items-center justify-between gap-1">
                    <span class="text-slate-400 text-[9px]">Operador:</span>
                    <span class="text-white truncate max-w-[130px]" :title="getFichaOperativa(p).operador">{{ getFichaOperativa(p).operador }}</span>
                  </div>
                  <div class="flex items-center justify-between gap-1">
                    <span class="text-slate-400 text-[9px]">Rigger:</span>
                    <span class="text-amber-300 font-medium truncate max-w-[130px]" :title="getFichaOperativa(p).rigger">{{ getFichaOperativa(p).rigger }}</span>
                  </div>
                </div>

                <!-- Footer con Vendedor y Monto -->
                <div class="flex items-center justify-between pt-1 border-t border-white/10 text-[9.5px]">
                  <span v-if="formatMonto(p)" class="font-mono font-bold text-emerald-400">{{ formatMonto(p) }}</span>
                  <span v-else class="text-slate-500">—</span>
                  <button
                    type="button"
                    @click.stop="abrirProyecto(p.id_proyecto, col.subtab)"
                    class="px-2 py-0.5 rounded bg-cyan-600/30 hover:bg-cyan-600 text-cyan-300 hover:text-white border border-cyan-500/40 text-[9px] font-bold transition-all cursor-pointer"
                  >
                    Abrir Ficha ↗
                  </button>
                </div>
              </div>
            </div>

            <div v-if="col.items.length === 0" class="text-center py-12 text-[11px] text-slate-500 italic">
              Cajón vacío (sin fichas)
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Vista 2: Torre PMO de Control de Gestión & Auditoría Operacional-Financiera -->
    <div v-else-if="activeView === 'pmo'" class="space-y-1.5 animate-fadeIn">
      <!-- KPIs PMO: Panel Ejecutivo del Analista de Operaciones (Compacto 50% altura) -->
      <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
        <!-- 1. Reports Pendientes de Validación -->
        <div 
          @click="pmoVistaSecundaria = 'pendientes_reports'; filtroEstadoReportInbox = 'pendientes'"
          class="bg-[#0f1629] border rounded-lg px-2.5 py-1.5 flex items-center justify-between shadow cursor-pointer transition-all hover:scale-[1.01]"
          :class="datosAnalistaPMO.kpis.reports_pendientes > 0 ? 'border-amber-500/50 bg-amber-500/10' : 'border-white/5'"
          title="Reports por Validar (Auditoría horas terreno)"
        >
          <div class="flex items-center gap-1.5">
            <span class="w-1.5 h-1.5 rounded-full" :class="datosAnalistaPMO.kpis.reports_pendientes > 0 ? 'bg-amber-400 animate-ping' : 'bg-slate-500'"></span>
            <span class="text-[10px] font-black uppercase tracking-wider text-slate-300">Reports x Validar</span>
          </div>
          <span class="text-base font-black font-mono" :class="datosAnalistaPMO.kpis.reports_pendientes > 0 ? 'text-amber-400' : 'text-white'">
            {{ datosAnalistaPMO.kpis.reports_pendientes || 0 }}
          </span>
        </div>

        <!-- 2. Reports con Ajustes del Analista -->
        <div 
          @click="pmoVistaSecundaria = 'pendientes_reports'; filtroEstadoReportInbox = 'con_ajustes'"
          class="bg-[#0f1629] border border-indigo-500/30 rounded-lg px-2.5 py-1.5 flex items-center justify-between shadow cursor-pointer transition-all hover:scale-[1.01]"
          title="Reports con Ajustes del Analista (Con diffs y trazabilidad)"
        >
          <div class="flex items-center gap-1.5">
            <span class="w-1.5 h-1.5 rounded-full bg-indigo-400"></span>
            <span class="text-[10px] font-black text-indigo-300 uppercase tracking-wider">Con Ajustes</span>
          </div>
          <span class="text-base font-black text-white font-mono">{{ datosAnalistaPMO.kpis.reports_con_ajustes || 0 }}</span>
        </div>

        <!-- 3. OTs Sin ITS / Pendiente Emisión -->
        <div 
          @click="pmoVistaSecundaria = 'pendientes_its'"
          class="bg-[#0f1629] border border-amber-500/30 rounded-lg px-2.5 py-1.5 flex items-center justify-between shadow cursor-pointer transition-all hover:scale-[1.01]"
          title="OTs Sin ITS / Pendiente Emisión"
        >
          <div class="flex items-center gap-1.5">
            <span class="w-1.5 h-1.5 rounded-full bg-amber-400"></span>
            <span class="text-[10px] font-black text-amber-300 uppercase tracking-wider">OTs Sin ITS</span>
          </div>
          <span class="text-base font-black text-amber-400 font-mono">{{ datosAnalistaPMO.kpis.ots_sin_its || 0 }}</span>
        </div>

        <!-- 4. ITS en Circuito de Firmas FES -->
        <div 
          @click="pmoVistaSecundaria = 'pendientes_its'"
          class="bg-[#0f1629] border border-purple-500/30 rounded-lg px-2.5 py-1.5 flex items-center justify-between shadow cursor-pointer transition-all hover:scale-[1.01]"
          title="ITS en Circuito de Firmas FES"
        >
          <div class="flex items-center gap-1.5">
            <span class="w-1.5 h-1.5 rounded-full bg-purple-400"></span>
            <span class="text-[10px] font-black text-purple-300 uppercase tracking-wider">ITS en Firmas</span>
          </div>
          <span class="text-base font-black text-purple-300 font-mono">{{ datosAnalistaPMO.kpis.its_en_aprobacion || 0 }}</span>
        </div>

        <!-- 5. EDP Listos para Facturación -->
        <div 
          @click="pmoVistaSecundaria = 'pendientes_edp'"
          class="bg-[#0f1629] border border-emerald-500/30 rounded-lg px-2.5 py-1.5 flex items-center justify-between shadow cursor-pointer transition-all hover:scale-[1.01]"
          title="EDP Listos para Facturación"
        >
          <div class="flex items-center gap-1.5">
            <span class="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
            <span class="text-[10px] font-black text-emerald-300 uppercase tracking-wider">EDP Listos</span>
          </div>
          <span class="text-base font-black text-emerald-400 font-mono">{{ datosAnalistaPMO.kpis.edp_listos_facturar || 0 }}</span>
        </div>
      </div>

      <!-- Barra de Navegación de Sub-vistas PMO (Destacada, Nítida y Compacta) -->
      <div class="bg-[#0b1120] border border-cyan-500/30 rounded-xl px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 shadow-lg">
        <div class="flex items-center gap-1.5 bg-[#060a14] p-1 rounded-lg border border-white/10">
          <button 
            @click="pmoVistaSecundaria = 'control_vivo'"
            class="px-3 py-1 rounded-md text-xs font-black transition-all flex items-center gap-1.5 cursor-pointer"
            :class="pmoVistaSecundaria === 'control_vivo' ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/20' : 'text-slate-300 hover:text-white hover:bg-white/5'"
          >
            <span>📡 Control en Vivo</span>
          </button>

          <button 
            @click="pmoVistaSecundaria = 'pendientes_reports'"
            class="px-3 py-1 rounded-md text-xs font-black transition-all flex items-center gap-1.5 cursor-pointer"
            :class="pmoVistaSecundaria === 'pendientes_reports' ? 'bg-blue-600 text-white shadow-md shadow-blue-500/20' : 'text-slate-300 hover:text-white hover:bg-white/5'"
          >
            <span>📋 1. Reports Inbox</span>
            <span 
              v-if="datosAnalistaPMO.kpis.reports_pendientes > 0" 
              class="px-1.5 py-0.2 text-[10px] rounded-full bg-amber-500 text-black font-black"
            >
              {{ datosAnalistaPMO.kpis.reports_pendientes }}
            </span>
          </button>

          <button 
            @click="pmoVistaSecundaria = 'pendientes_its'"
            class="px-3 py-1 rounded-md text-xs font-black transition-all flex items-center gap-1.5 cursor-pointer"
            :class="pmoVistaSecundaria === 'pendientes_its' ? 'bg-blue-600 text-white shadow-md shadow-blue-500/20' : 'text-slate-300 hover:text-white hover:bg-white/5'"
          >
            <span>📑 2. Informes ITS</span>
            <span 
              v-if="datosAnalistaPMO.kpis.its_en_aprobacion > 0" 
              class="px-1.5 py-0.2 text-[10px] rounded-full bg-purple-500 text-white font-black"
            >
              {{ datosAnalistaPMO.kpis.its_en_aprobacion }}
            </span>
          </button>

          <button 
            @click="pmoVistaSecundaria = 'pendientes_edp'"
            class="px-3 py-1 rounded-md text-xs font-black transition-all flex items-center gap-1.5 cursor-pointer"
            :class="pmoVistaSecundaria === 'pendientes_edp' ? 'bg-blue-600 text-white shadow-md shadow-blue-500/20' : 'text-slate-300 hover:text-white hover:bg-white/5'"
          >
            <span>💰 3. Pipeline EDP & Facturación</span>
            <span 
              v-if="datosAnalistaPMO.kpis.edp_listos_facturar > 0" 
              class="px-1.5 py-0.2 text-[10px] rounded-full bg-emerald-500 text-black font-black"
            >
              {{ datosAnalistaPMO.kpis.edp_listos_facturar }}
            </span>
          </button>

          <button 
            @click="pmoVistaSecundaria = 'matriz_hitos'"
            class="px-3 py-1 rounded-md text-xs font-black transition-all flex items-center gap-1.5 cursor-pointer"
            :class="pmoVistaSecundaria === 'matriz_hitos' ? 'bg-blue-600 text-white shadow-md shadow-blue-500/20' : 'text-slate-300 hover:text-white hover:bg-white/5'"
          >
            <span>🗂️ 4. Matriz Hitos OT</span>
          </button>
        </div>

        <button 
          @click="cargarPendientesAnalista" 
          :disabled="cargandoAnalistaPMO"
          title="Actualizar datos PMO"
          class="p-1.5 bg-slate-800/80 hover:bg-blue-600/30 text-blue-400 hover:text-white rounded-lg border border-blue-500/30 flex items-center justify-center transition-all shadow-sm cursor-pointer"
        >
          <span :class="{'animate-spin': cargandoAnalistaPMO}">🔄</span>
        </button>
      </div>

      <!-- Sub-vista 0: Control Operativo en Vivo (Spec 63 / Opción 3 Híbrida) -->
      <ControlOperativoVivo 
        v-if="pmoVistaSecundaria === 'control_vivo'"
        @abrir-proyecto="(id) => abrirProyecto(id, 'operaciones')"
        @ver-report="(rep) => abrirVisorReportPMO(rep)"
      />

      <!-- Sub-vista 1: Inbox de Reports Diarios -->
      <div v-if="pmoVistaSecundaria === 'pendientes_reports'" class="bg-[#0f1629] border border-white/5 rounded-xl overflow-hidden shadow-xl">
        <div class="p-3 border-b border-white/5 flex flex-col md:flex-row items-center justify-between gap-3 bg-[#0a0f1e]/60">
          <div class="flex flex-wrap items-center gap-2">
            <span class="text-xs font-black uppercase text-white tracking-wider">Bandeja de Entrada de Reports Diarios</span>
            <span class="text-[10px] text-cyan-300 bg-cyan-500/10 px-2 py-0.5 rounded border border-cyan-500/20 font-mono font-bold">
              {{ gruposReportsPorOT.length }} OTs
            </span>
            <span class="text-[10px] text-slate-400 bg-white/5 px-2 py-0.5 rounded border border-white/5 font-mono">
              {{ reportsFiltradosInbox.length }} reportes
            </span>
            <button
              v-if="gruposReportsPorOT.length > 0"
              @click="toggleTodasOtsReportsPMO"
              class="px-2 py-0.5 rounded text-[10px] font-bold border border-white/10 bg-[#070b14] text-slate-300 hover:text-white hover:border-blue-500/40 transition-all cursor-pointer"
            >
              {{ todasOtsReportsAbiertas ? '📁 Colapsar OTs' : '📂 Expandir OTs' }}
            </button>
          </div>
          
          <div class="flex flex-wrap items-center gap-2 w-full md:w-auto ml-auto">
            <!-- Filtro de estado rápido -->
            <div class="flex items-center bg-[#070b14] p-0.5 rounded-lg border border-white/10 text-[11px]">
              <button 
                @click="filtroEstadoReportInbox = 'todos'" 
                class="px-2 py-1 rounded font-bold transition-all"
                :class="filtroEstadoReportInbox === 'todos' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'"
              >
                Todos
              </button>
              <button 
                @click="filtroEstadoReportInbox = 'pendientes'" 
                class="px-2 py-1 rounded font-bold transition-all flex items-center gap-1"
                :class="filtroEstadoReportInbox === 'pendientes' ? 'bg-amber-500 text-black' : 'text-amber-400 hover:text-amber-300'"
              >
                <span>Pendientes</span>
                <span v-if="datosAnalistaPMO.kpis.reports_pendientes > 0" class="text-[9px] px-1 bg-black/30 rounded-full font-black">
                  {{ datosAnalistaPMO.kpis.reports_pendientes }}
                </span>
              </button>
              <button 
                @click="filtroEstadoReportInbox = 'con_ajustes'" 
                class="px-2 py-1 rounded font-bold transition-all flex items-center gap-1"
                :class="filtroEstadoReportInbox === 'con_ajustes' ? 'bg-indigo-600 text-white' : 'text-indigo-400 hover:text-indigo-300'"
              >
                <span>Con Ajustes</span>
                <span v-if="datosAnalistaPMO.kpis.reports_con_ajustes > 0" class="text-[9px] px-1 bg-white/20 rounded-full font-black">
                  {{ datosAnalistaPMO.kpis.reports_con_ajustes }}
                </span>
              </button>
              <button 
                @click="filtroEstadoReportInbox = 'validados'" 
                class="px-2 py-1 rounded font-bold transition-all"
                :class="filtroEstadoReportInbox === 'validados' ? 'bg-emerald-600 text-white' : 'text-emerald-400 hover:text-emerald-300'"
              >
                Validados
              </button>
            </div>

            <!-- Buscador omnibox -->
            <div class="relative w-full sm:w-72 ml-auto">
              <span class="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none text-xs">🔍</span>
              <input
                v-model="filtroReportsPMO"
                type="text"
                placeholder="Buscar por OT, cliente, grúa, operador..."
                @keydown.esc="filtroReportsPMO = ''"
                class="w-full bg-[#070b14] border border-white/10 rounded-lg pl-8 pr-7 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
              />
              <button
                v-if="filtroReportsPMO"
                type="button"
                @click="filtroReportsPMO = ''"
                class="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white text-xs cursor-pointer"
                title="Limpiar búsqueda"
              >
                ✕
              </button>
            </div>
          </div>
        </div>

        <div class="overflow-x-auto max-h-[calc(100vh-320px)]">
          <table class="w-full text-left text-xs border-collapse">
            <thead class="bg-[#070b14] text-slate-400 uppercase text-[10px] tracking-wider font-bold border-b border-white/10 sticky top-0 z-10 select-none">
              <tr>
                <th class="py-2.5 px-3">OT / Fecha de Report</th>
                <th class="py-2.5 px-3">Grúa & Operador</th>
                <th class="py-2.5 px-3 text-center">Horas Terreno</th>
                <th class="py-2.5 px-3 text-center">Horómetro</th>
                <th class="py-2.5 px-3 text-center">Estado Auditoría</th>
                <th class="py-2.5 px-3 text-right">Acción</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-white/5 text-slate-300">
              <template v-for="grupo in gruposReportsPorOT" :key="grupo.id_proyecto">
                <!-- Fila Cabecera de la OT (Nivel Padre) -->
                <tr
                  @click="toggleOtReportPMO(grupo.id_proyecto)"
                  class="bg-[#090e1d] hover:bg-[#111a33] cursor-pointer select-none border-y border-blue-500/20 transition-colors"
                >
                  <td colspan="6" class="py-2.5 px-3">
                    <div class="flex flex-wrap items-center justify-between gap-3">
                      <div class="flex flex-wrap items-center gap-2.5 min-w-0">
                        <span
                          class="text-blue-400 font-mono text-xs transition-transform duration-200 inline-block"
                          :class="esOtReportAbiertaPMO(grupo.id_proyecto) ? 'rotate-90' : ''"
                        >
                          ▶
                        </span>
                        <span class="font-mono font-black text-blue-400 text-xs px-2 py-0.5 rounded bg-blue-500/10 border border-blue-500/30">
                          {{ grupo.codi_proyecto }}
                        </span>
                        <span class="font-bold text-white text-xs truncate max-w-[260px]" :title="grupo.cliente_nombre">
                          {{ grupo.cliente_nombre }}
                        </span>
                        <span class="text-[11px] text-slate-400 truncate max-w-[260px]" :title="grupo.obra_nombre">
                          · {{ grupo.obra_nombre }}
                        </span>
                      </div>

                      <div class="flex flex-wrap items-center gap-3 text-[11px] font-mono">
                        <span class="text-slate-400">
                          Período: <strong class="text-slate-200">{{ grupo.rangoFechasLabel }}</strong>
                        </span>
                        <span class="px-2 py-0.5 rounded bg-white/5 border border-white/10 text-slate-300">
                          <strong>{{ grupo.reports.length }}</strong> report(s)
                        </span>
                        <span
                          v-if="grupo.pendientesCount > 0"
                          class="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-500/40 text-amber-300 font-bold"
                        >
                          🟡 {{ grupo.pendientesCount }} pendiente(s)
                        </span>
                        <span
                          v-else
                          class="px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 font-bold"
                        >
                          ✓ {{ grupo.validadosCount }} validado(s)
                        </span>
                        <span class="text-slate-400">
                          Total: <strong class="text-emerald-400">{{ grupo.totalHorasFacturables }} hrs fact.</strong>
                          <span class="text-slate-500">({{ grupo.totalHorasOperadas }} oper.)</span>
                        </span>
                        <button
                          @click.stop="abrirProyecto(grupo.id_proyecto, 'operaciones')"
                          class="px-2 py-0.5 rounded bg-amber-500/20 hover:bg-amber-500 text-amber-300 hover:text-black border border-amber-500/40 text-[10px] font-mono font-bold transition-all cursor-pointer flex items-center gap-1 shadow-sm"
                          title="Gestionar jornadas y emitir corte de Estado de Pago para esta OT"
                        >
                          <span>⚡</span>
                          <span>Emitir Corte EDP</span>
                        </button>
                        <button
                          @click.stop="abrirProyecto(grupo.id_proyecto, 'reports')"
                          class="px-2 py-0.5 rounded bg-white/5 hover:bg-blue-600/30 text-slate-300 hover:text-white border border-white/10 text-[10px] font-sans font-bold transition-colors cursor-pointer"
                          title="Abrir OT en Gestor"
                        >
                          🏢 Abrir OT
                        </button>
                      </div>
                    </div>
                  </td>
                </tr>

                <!-- Filas Hijas: Fechas de cada Report colgando bajo la OT -->
                <tr
                  v-for="r in (esOtReportAbiertaPMO(grupo.id_proyecto) ? grupo.reports : [])"
                  :key="r.id_reporte_avance"
                  class="hover:bg-white/5 transition-colors bg-[#0f1629]/60"
                >
                  <!-- Fecha & Día (colgando bajo la OT) -->
                  <td class="py-2.5 pl-8 pr-3 whitespace-nowrap border-l-2 border-blue-500/30">
                    <div class="flex items-center gap-2">
                      <span class="text-blue-400/70 font-mono text-xs">↳</span>
                      <div>
                        <div class="text-white font-bold font-mono text-xs">{{ formatFecha(r.fecha_reporte) }}</div>
                        <div class="text-slate-400 text-[10px] font-mono">
                          Día correlativo #{{ r.dia_correlativo || 1 }}
                          <span v-if="r.folio_fisico" class="ml-1 text-cyan-300">• Fís: {{ r.folio_fisico }}</span>
                        </div>
                      </div>
                    </div>
                  </td>

                  <!-- Grúa & Operador -->
                  <td class="py-2.5 px-3">
                    <div class="font-mono font-bold text-slate-200 text-xs">{{ r.equipo_patente || 'S/P' }}</div>
                    <div class="text-slate-400 text-[10px] truncate max-w-[150px]">{{ r.operador_nombre || 'Operador GSP' }}</div>
                  </td>

                  <!-- Horas Terreno -->
                  <td class="py-2.5 px-3 text-center whitespace-nowrap">
                    <div class="font-mono font-bold text-xs" :class="r.ajustes_analista?.modificado ? 'text-indigo-400' : 'text-emerald-400'">
                      {{ r.horas_facturables }} hrs fact.
                    </div>
                    <div class="text-[10px] text-slate-400 font-mono">
                      {{ r.horas_operadas }} oper. / {{ r.horas_colacion || 0 }} col.
                    </div>
                  </td>

                  <!-- Medidores (Chasis / Superestructura) -->
                  <td class="py-2.5 px-3 text-center whitespace-nowrap font-mono text-[11px]">
                    <div v-if="r.horometro_inicio || r.horometro_termino" class="text-slate-300">
                      <span class="text-amber-300">Chasis:</span> {{ r.horometro_inicio || '—' }} ➔ {{ r.horometro_termino || '—' }}
                    </div>
                    <div v-if="r.horometro_superestructura_ini != null || r.horometro_superestructura_fin != null" class="text-cyan-300 text-[10px]">
                      Superest.: {{ r.horometro_superestructura_ini ?? '—' }} ➔ {{ r.horometro_superestructura_fin ?? '—' }}
                    </div>
                    <div v-if="!r.horometro_inicio && !r.horometro_termino && r.horometro_superestructura_ini == null && r.horometro_superestructura_fin == null" class="text-slate-600">—</div>
                  </td>

                  <!-- Estado Auditoría -->
                  <td class="py-2.5 px-3 text-center whitespace-nowrap">
                    <div v-if="r.estado_reporte === 'PENDIENTE_VALIDACION'" class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 font-bold text-[10px] animate-pulse">
                      <span>🟡</span>
                      <span>Pendiente Analista</span>
                    </div>
                    <div v-else-if="r.ajustes_analista?.modificado" class="inline-flex flex-col items-center">
                      <span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded bg-indigo-500/20 text-indigo-300 border border-indigo-500/40 font-bold text-[10px]">
                        <span>✏️</span>
                        <span>Validado con Ajustes</span>
                      </span>
                      <span class="text-[9px] text-slate-400 mt-0.5">por {{ r.validador_nombre || 'Analista' }}</span>
                    </div>
                    <div v-else class="inline-flex flex-col items-center">
                      <span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-bold text-[10px]">
                        <span>✓</span>
                        <span>Validado Conforme</span>
                      </span>
                      <span class="text-[9px] text-slate-400 mt-0.5">por {{ r.validador_nombre || 'Analista' }}</span>
                    </div>
                  </td>

                  <!-- Acción -->
                  <td class="py-2.5 px-3 text-right whitespace-nowrap">
                    <div class="flex items-center justify-end gap-1.5">
                      <a
                        v-if="r.id_doc_pdf"
                        :href="getUrlStoragePdf(r.id_doc_pdf)"
                        target="_blank"
                        class="px-2 py-1 rounded bg-red-600/20 hover:bg-red-600 text-red-200 hover:text-white border border-red-500/40 text-[10px] font-mono font-bold transition-all flex items-center gap-1 shadow-sm"
                        title="Abrir PDF Oficial con Doble Firma FES"
                        @click.stop
                      >
                        <span>📄 PDF</span>
                      </a>
                      <button 
                        @click="abrirVisorReportPMO(r)"
                        class="px-3 py-1 rounded text-[11px] font-bold transition-all flex items-center gap-1 cursor-pointer"
                        :class="r.estado_reporte === 'PENDIENTE_VALIDACION' 
                          ? 'bg-amber-500 hover:bg-amber-400 text-black shadow-md shadow-amber-500/20 font-black' 
                          : 'bg-blue-600/20 hover:bg-blue-600 text-blue-400 hover:text-white border border-blue-500/30'"
                      >
                        <span>{{ r.estado_reporte === 'PENDIENTE_VALIDACION' ? 'Auditar y Validar' : 'Ver Detalle' }}</span>
                        <span>➔</span>
                      </button>
                    </div>
                  </td>
                </tr>
              </template>

              <tr v-if="reportsFiltradosInbox.length === 0">
                <td colspan="6" class="text-center py-12 text-slate-500 italic">
                  No hay reportes diarios que coincidan con los criterios seleccionados.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- Sub-vista 2: Informes de Término (ITS) -->
      <div v-else-if="pmoVistaSecundaria === 'pendientes_its'" class="bg-[#0f1629] border border-white/5 rounded-xl overflow-hidden shadow-xl">
        <div class="p-3 border-b border-white/5 flex flex-wrap items-center justify-between gap-3 bg-[#0a0f1e]/60">
          <div class="flex items-center gap-2">
            <span class="text-xs font-black uppercase text-white tracking-wider">Informes de Término de Servicio (ITS) & Circuito de Aprobación</span>
            <span class="text-[10px] text-slate-400 bg-white/5 px-2 py-0.5 rounded border border-white/5 font-mono">
              {{ otsFiltradasPMO.length }} órdenes de trabajo
            </span>
          </div>
          
          <div class="relative w-full sm:w-72 ml-auto">
            <span class="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none text-xs">🔍</span>
            <input
              v-model="filtroItsPMO"
              type="text"
              placeholder="Buscar por OT, cliente, faena, folio ITS..."
              @keydown.esc="filtroItsPMO = ''"
              class="w-full bg-[#070b14] border border-white/10 rounded-lg pl-8 pr-7 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
            />
            <button
              v-if="filtroItsPMO"
              type="button"
              @click="filtroItsPMO = ''"
              class="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white text-xs cursor-pointer"
              title="Limpiar búsqueda"
            >
              ✕
            </button>
          </div>
        </div>

        <div class="overflow-x-auto max-h-[calc(100vh-320px)]">
          <table class="w-full text-left text-xs border-collapse">
            <thead class="bg-[#070b14] text-slate-400 uppercase text-[10px] tracking-wider font-bold border-b border-white/10 sticky top-0 z-10 select-none">
              <tr>
                <th class="py-2.5 px-3">OT / Negocio</th>
                <th class="py-2.5 px-3 text-center">Reports Faena</th>
                <th class="py-2.5 px-3">Folio ITS</th>
                <th class="py-2.5 px-3 text-right">Venta Facturable</th>
                <th class="py-2.5 px-3 text-center">Margen</th>
                <th class="py-2.5 px-3 text-center">Circuito de Firmas ITS</th>
                <th class="py-2.5 px-3 text-right">Acción</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-white/5 text-slate-300">
              <tr v-for="o in otsFiltradasPMO" :key="o.id_proyecto" class="hover:bg-white/5 transition-colors">
                <!-- OT / Negocio -->
                <td class="py-2.5 px-3">
                  <div class="font-mono font-bold text-blue-400 text-xs">{{ o.codi_proyecto || `OT-${o.id_proyecto}` }}</div>
                  <div class="font-bold text-white text-xs truncate max-w-[200px]" :title="o.cliente_nombre">{{ o.cliente_nombre || 'Cliente' }}</div>
                  <div class="text-[10px] text-slate-400 truncate max-w-[200px]">{{ o.obra_nombre || o.nombre_proyecto }}</div>
                </td>

                <!-- Reports Faena -->
                <td class="py-2.5 px-3 text-center whitespace-nowrap">
                  <span 
                    class="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono font-bold"
                    :class="Number(o.reports_pendientes) > 0 ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40' : 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'"
                  >
                    <span>{{ o.reports_validados || 0 }} / {{ o.total_reports || 0 }} validados</span>
                  </span>
                  <div v-if="Number(o.reports_pendientes) > 0" class="text-[9px] text-amber-400 font-bold mt-0.5">
                    {{ o.reports_pendientes }} pendiente(s)
                  </div>
                </td>

                <!-- Folio ITS -->
                <td class="py-2.5 px-3 whitespace-nowrap">
                  <div v-if="o.folio_its" class="flex items-center gap-1.5">
                    <a 
                      :href="getUrlPdfIts(o.id_proyecto)" 
                      target="_blank" 
                      class="font-mono font-bold text-amber-400 hover:text-amber-300 hover:underline text-xs flex items-center gap-1"
                      title="Abrir PDF Oficial del ITS"
                      @click.stop
                    >
                      <span>{{ o.folio_its }}</span>
                      <span class="text-[10px] opacity-80">↗</span>
                    </a>
                  </div>
                  <span v-else class="text-slate-500 italic text-[11px]">Sin ITS generado</span>
                </td>

                <!-- Venta Facturable -->
                <td class="py-2.5 px-3 text-right whitespace-nowrap font-mono font-bold">
                  <div v-if="Number(o.total_ingresos_facturables) > 0" class="text-white text-xs">
                    {{ formatMoneda(o.total_ingresos_facturables) }}
                  </div>
                  <div v-else class="text-slate-500">—</div>
                </td>

                <!-- Margen -->
                <td class="py-2.5 px-3 text-center whitespace-nowrap font-mono font-bold">
                  <div v-if="o.margen_porcentaje !== undefined && o.margen_porcentaje !== null" :class="Number(o.margen_porcentaje) >= 30 ? 'text-emerald-400' : 'text-amber-400'">
                    {{ Number(o.margen_porcentaje).toFixed(1) }}%
                  </div>
                  <div v-else class="text-slate-500">—</div>
                </td>

                <!-- Circuito de Firmas ITS -->
                <td class="py-2.5 px-3 text-center whitespace-nowrap">
                  <span 
                    class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded text-[10px] font-bold border"
                    :class="getEstadoItsBadge(o.estado_its).classes"
                  >
                    {{ getEstadoItsBadge(o.estado_its).label }}
                  </span>
                </td>

                <!-- Acción -->
                <td class="py-2.5 px-3 text-right whitespace-nowrap">
                  <div class="flex items-center justify-end gap-1.5">
                    <a
                      v-if="o.id_its"
                      :href="getUrlPdfIts(o.id_proyecto)"
                      target="_blank"
                      class="px-2 py-1 rounded bg-red-600/20 hover:bg-red-600 text-red-200 hover:text-white border border-red-500/40 text-[10px] font-mono font-bold transition-all flex items-center gap-1 shadow-sm"
                      title="Abrir PDF Oficial del ITS"
                      @click.stop
                    >
                      <span>📄 PDF</span>
                    </a>
                    <button 
                      @click="abrirItsModalPMO(o.id_proyecto)"
                      class="px-2.5 py-1 bg-amber-500/20 hover:bg-amber-500 text-amber-300 hover:text-black rounded border border-amber-500/30 text-[11px] font-bold transition-all flex items-center gap-1"
                      :title="o.id_its ? 'Gestionar y Firmar ITS' : 'Elaborar ITS'"
                    >
                      <span>{{ o.id_its ? 'Gestionar ITS' : 'Elaborar ITS' }}</span>
                      <span>➔</span>
                    </button>
                    <button 
                      @click="abrirProyecto(o.id_proyecto, 'liquidacion')"
                      class="p-1 bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white rounded border border-white/10 text-xs transition-colors"
                      title="Abrir OT en CRM"
                    >
                      🏢
                    </button>
                  </div>
                </td>
              </tr>

              <tr v-if="otsFiltradasPMO.length === 0">
                <td colspan="7" class="text-center py-12 text-slate-500 italic">
                  No hay órdenes de trabajo que coincidan con la búsqueda.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- Sub-vista 3: Pipeline EDP & Facturación -->
      <div v-else-if="pmoVistaSecundaria === 'pendientes_edp'" class="bg-[#0f1629] border border-white/5 rounded-xl overflow-hidden shadow-xl">
        <div class="px-3 py-2 border-b border-white/5 bg-[#0a0f1e]/60 space-y-2">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-2">
              <span class="text-xs font-black uppercase text-white tracking-wider">Pipeline de Estados de Pago (EDP) & Emisión DTE</span>
              <span class="text-[10px] text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20 font-mono">
                Mostrando {{ pipelineEdpFiltradas.length }} de {{ (datosAnalistaPMO.ots_liquidacion || []).length }} servicios
              </span>
              <button
                v-if="busquedaEdpPMO || filtroClienteEdpPMO || filtroEstadoEdpPMO !== 'TODOS'"
                type="button"
                @click="limpiarFiltrosEdpPMO"
                class="px-2 py-0.5 rounded bg-red-500/20 hover:bg-red-500 text-red-300 hover:text-white font-bold text-[10px] uppercase tracking-wider transition-colors cursor-pointer"
              >
                ✕ Limpiar filtros
              </button>
            </div>

            <div class="relative w-full sm:w-72 ml-auto">
              <span class="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none text-xs">🔍</span>
              <input
                v-model="busquedaEdpPMO"
                type="text"
                placeholder="Buscar por OT, Cliente, Obra, Folio ITS, OC o Factura..."
                @keydown.esc="busquedaEdpPMO = ''"
                class="w-full bg-[#070b14] border border-white/10 rounded-lg pl-8 pr-7 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
              />
              <button
                v-if="busquedaEdpPMO"
                type="button"
                @click="busquedaEdpPMO = ''"
                class="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white text-xs cursor-pointer"
                title="Limpiar búsqueda"
              >
                ✕
              </button>
            </div>
          </div>

          <!-- Filtros estándar Kanban para Pipeline EDP -->
          <div class="grid grid-cols-1 md:grid-cols-2 gap-2">
            <div class="flex items-center gap-1.5 bg-[#060a12] px-2.5 py-1 rounded-lg border border-white/10">
              <span class="text-xs">🏢</span>
              <select v-model="filtroClienteEdpPMO" class="w-full bg-[#060a12] text-xs text-white focus:outline-none cursor-pointer">
                <option value="">Cliente: Todos</option>
                <option v-for="cl in opcionesClientesEdpPMO" :key="cl" :value="cl">{{ cl }}</option>
              </select>
            </div>

            <div class="flex items-center gap-1.5 bg-[#060a12] px-2.5 py-1 rounded-lg border border-white/10">
              <span class="text-xs">🚦</span>
              <select v-model="filtroEstadoEdpPMO" class="w-full bg-[#060a12] text-xs text-white focus:outline-none cursor-pointer">
                <option value="TODOS">Estado Semáforo: Todos</option>
                <option value="PENDIENTE_EMITIR">⏳ Pendiente Emitir / Validar EDP</option>
                <option value="ESPERANDO_OC">🟠 Esperando OC Cliente</option>
                <option value="OBSERVADO">⚠️ EDP Observado por Conta</option>
                <option value="LISTO_FACTURAR">🟢 Listo Facturar Inmediato</option>
                <option value="FACTURADO">✅ Facturado</option>
              </select>
            </div>
          </div>
        </div>

        <div class="overflow-x-auto max-h-[calc(100vh-320px)]">
          <table class="w-full text-left text-xs border-collapse">
            <thead class="bg-[#070b14] text-slate-400 uppercase text-[10px] tracking-wider font-bold border-b border-white/10 sticky top-0 z-10 select-none">
              <tr>
                <th class="py-2.5 px-3">OT / Mandante</th>
                <th class="py-2.5 px-3">Circuito 3 Firmas EDP (FES)</th>
                <th class="py-2.5 px-3 text-right">Monto Neto EDP</th>
                <th class="py-2.5 px-3 text-center">Condición OC / HES</th>
                <th class="py-2.5 px-3 text-center">Semáforo Facturación DTE</th>
                <th class="py-2.5 px-3 text-right">Acción</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-white/5 text-slate-300">
              <tr v-for="o in pipelineEdpFiltradas" :key="o.id_proyecto" class="hover:bg-white/5 transition-colors">
                <!-- OT / Mandante -->
                <td class="py-2.5 px-3">
                  <div class="font-mono font-bold text-blue-400 text-xs">{{ o.codi_proyecto || `OT-${o.id_proyecto}` }}</div>
                  <div class="font-bold text-white text-xs truncate max-w-[220px]" :title="o.cliente_nombre">{{ o.cliente_nombre || 'Cliente Mandante' }}</div>
                  <div class="text-[10px] text-slate-400 truncate max-w-[220px]">{{ o.obra_nombre || o.nombre_proyecto }}</div>
                </td>

                <!-- Circuito 3 Firmas EDP (Independiente de ITS) -->
                <td class="py-2.5 px-3 whitespace-nowrap">
                  <div class="flex flex-col gap-1">
                    <div class="flex items-center gap-1 text-[10px] font-mono">
                      <span :class="o.edp_flujo_v1?.firma_1_analista ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' : 'bg-slate-800 text-slate-400 border-white/10'" class="px-1.5 py-0.5 rounded border font-bold" title="Hito 1: Control de Gestión (Yara)">
                        1° Ctl.Gest {{ o.edp_flujo_v1?.firma_1_analista ? '✓' : '⏳' }}
                      </span>
                      <span class="text-slate-600">➔</span>
                      <span :class="o.edp_flujo_v1?.firma_3_comercial ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' : 'bg-slate-800 text-slate-400 border-white/10'" class="px-1.5 py-0.5 rounded border font-bold" title="Hito 2: Despacho Comercial al Cliente">
                        2° Despacho {{ o.edp_flujo_v1?.firma_3_comercial ? '✓' : '⏳' }}
                      </span>
                    </div>
                    <div class="text-[10px] text-slate-400 font-mono">
                      Reports: <strong class="text-white">{{ o.reports_validados || 0 }}/{{ o.total_reports || 0 }}</strong> validados
                      <span v-if="o.folio_its" class="ml-2 text-slate-500">• ITS Interno: {{ o.folio_its }}</span>
                    </div>
                  </div>
                </td>

                <!-- Monto Neto Autorizado -->
                <td class="py-2.5 px-3 text-right whitespace-nowrap font-mono font-bold text-emerald-400 text-sm">
                  {{ formatMoneda(o.total_ingresos_facturables) }}
                </td>

                <!-- Condición OC / HES -->
                <td class="py-2.5 px-3 text-center whitespace-nowrap font-mono">
                  <span 
                    v-if="!o.requiere_oc_hes"
                    class="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                  >
                    ✓ No Requiere OC
                  </span>
                  <span 
                    v-else-if="o.tiene_oc"
                    class="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-500/20 text-blue-300 border border-blue-500/40"
                  >
                    📎 {{ o.numero_oc_principal || 'OC Cargada' }}
                  </span>
                  <span 
                    v-else
                    class="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40"
                  >
                    ⚠️ Requiere OC (Pendiente)
                  </span>
                </td>

                <!-- Estado Cobro / Facturación Inmediata -->
                <td class="py-2.5 px-3 text-center whitespace-nowrap">
                  <span 
                    v-if="o.factura_numero || Number(o.id_proyecto_estado) === 7"
                    class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                  >
                    <span>✅</span>
                    <span>Facturado {{ o.factura_numero ? `F-${o.factura_numero}` : '' }}</span>
                  </span>
                  <span 
                    v-else-if="o.habilitado_facturar"
                    class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                  >
                    <span>🟢</span>
                    <span>Listo Facturar Inmediato</span>
                  </span>
                  <span 
                    v-else-if="o.edp_flujo_v1?.estado === 'OBSERVADO_CONTABILIDAD'"
                    class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-[10px] font-bold bg-red-500/20 text-red-300 border border-red-500/40"
                  >
                    <span>⚠️</span>
                    <span>EDP Observado por Conta</span>
                  </span>
                  <span 
                    v-else-if="o.requiere_oc_hes && !o.tiene_oc && o.edp_flujo_v1?.firma_1_analista"
                    class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40"
                  >
                    <span>🟠</span>
                    <span>Esperando OC Cliente</span>
                  </span>
                  <span 
                    v-else
                    class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-[10px] font-bold bg-slate-700/50 text-slate-300 border border-slate-600/40"
                  >
                    <span>⏳</span>
                    <span>Pendiente Emitir / Validar EDP</span>
                  </span>
                </td>

                <!-- Acción -->
                <td class="py-2.5 px-3 text-right whitespace-nowrap">
                  <div class="flex items-center justify-end gap-1.5">
                    <span
                      v-if="(!o.id_user_firma_1 && !o.edp_flujo_v1?.firma_1_analista?.id_user) || String(o.estado_edp || 'BORRADOR').toUpperCase() === 'BORRADOR'"
                      class="px-2 py-1 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[10px] font-mono font-bold flex items-center gap-1"
                      title="Pendiente Firma FES (Control de Gestión) — PDF Oficial disponible tras visación"
                    >
                      ⏳ Pendiente Firma FES (Control de Gestión)
                    </span>
                    <a
                      v-else
                      :href="getUrlPdfEdp(o.id_proyecto)"
                      target="_blank"
                      class="px-2 py-1 rounded bg-emerald-600/25 hover:bg-emerald-600 text-emerald-200 hover:text-white border border-emerald-500/40 text-[10px] font-mono font-bold transition-all flex items-center gap-1 shadow-sm"
                      title="Abrir PDF Oficial del EDP"
                      @click.stop
                    >
                      <span>📄 PDF Oficial ↗</span>
                    </a>
                    <button
                      @click="abrirProyecto(o.id_proyecto, 'operaciones')"
                      class="px-2 py-1 bg-amber-500/20 hover:bg-amber-500 text-amber-300 hover:text-black rounded border border-amber-500/30 text-[11px] font-bold transition-all flex items-center gap-1 cursor-pointer"
                      title="Abrir selección de jornadas y gestión de cortes"
                    >
                      <span>⚡ Corte</span>
                    </button>
                    <button 
                      @click="abrirCaratulaEdpPMO(o.id_proyecto)"
                      :disabled="cargandoCaratulaPMO"
                      class="px-2.5 py-1 bg-amber-500/20 hover:bg-amber-500 text-amber-300 hover:text-black rounded border border-amber-500/30 text-[11px] font-bold transition-all flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      title="Gestionar y Firmar EDP (3 Pasos) / Subir OC / Registrar Factura"
                    >
                      <span>Gestionar EDP</span>
                      <span>➔</span>
                    </button>
                    <button 
                      @click="abrirProyecto(o.id_proyecto, 'liquidacion')"
                      class="p-1 bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white rounded border border-white/10 text-xs transition-colors cursor-pointer"
                      title="Abrir OT en CRM"
                    >
                      🏢
                    </button>
                  </div>
                </td>
              </tr>

              <tr v-if="pipelineEdpFiltradas.length === 0">
                <td colspan="6" class="text-center py-12 text-slate-500 italic">
                  No hay servicios pendientes en el pipeline de facturación.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- Sub-vista 4: Matriz Ejecutiva O2C & Cierre 4 Pilares (Reemplaza antigua Matriz de Hitos) -->
      <div v-else-if="pmoVistaSecundaria === 'matriz_hitos'">
        <MatrizSeguimientoComercial :embedded-pmo="true" @archivado="onProyectoArchivado" />
      </div>
    </div>

    <!-- Vista 3: Perspectiva Temporal de Flota (Gantt Operacional & Productividad) -->
    <div v-else-if="activeView === 'gantt'" class="space-y-4">
      <!-- Tarjetas de Indicadores Superiores (KPIs Flota Gantt) -->
      <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div class="bg-[#0f1629] border border-cyan-500/25 rounded-xl p-3 shadow-sm">
          <div class="text-[10px] font-mono uppercase text-slate-400">Equipos con Movimiento</div>
          <div class="mt-1 flex items-baseline gap-2">
            <span class="text-xl font-black font-mono text-cyan-400">{{ kpisGantt.conMovimiento }}</span>
            <span class="text-xs font-mono text-slate-400">/ {{ kpisGantt.totalFlota }} ({{ kpisGantt.utilizacionPct }}%)</span>
          </div>
        </div>
        <div class="bg-[#0f1629] border border-white/10 rounded-xl p-3 shadow-sm">
          <div class="text-[10px] font-mono uppercase text-slate-400">Sin Movimiento en Período</div>
          <div class="mt-1 flex items-baseline gap-2">
            <span class="text-xl font-black font-mono text-amber-400">{{ kpisGantt.sinMovimiento }}</span>
            <span class="text-[10px] font-mono text-slate-500">{{ ocultarSinMovimientoGantt ? '(Ocultos)' : '(Visibles)' }}</span>
          </div>
        </div>
        <div class="bg-[#0f1629] border border-blue-500/25 rounded-xl p-3 shadow-sm">
          <div class="text-[10px] font-mono uppercase text-slate-400">OTs Activas en Período</div>
          <div class="mt-1 flex items-baseline gap-2">
            <span class="text-xl font-black font-mono text-blue-400">{{ kpisGantt.totalOtsPeriodo }}</span>
            <span class="text-[10px] font-mono text-slate-400">servicios</span>
          </div>
        </div>
        <div class="bg-[#0f1629] border border-purple-500/25 rounded-xl p-3 shadow-sm">
          <div class="text-[10px] font-mono uppercase text-slate-400">Horas Registradas (Reports)</div>
          <div class="mt-1 flex items-baseline gap-2">
            <span class="text-xl font-black font-mono text-purple-300">{{ kpisGantt.totalHorasReports }}</span>
            <span class="text-[10px] font-mono text-slate-400">hrs</span>
          </div>
        </div>
        <div class="bg-[#0f1629] border border-emerald-500/30 rounded-xl p-3 shadow-sm">
          <div class="text-[10px] font-mono uppercase text-slate-400">Total Devengado (Reports)</div>
          <div class="mt-1 flex items-baseline gap-2">
            <span class="text-xl font-black font-mono text-emerald-400">{{ formatMoneda(kpisGantt.totalDevengado) }}</span>
          </div>
        </div>
      </div>

      <!-- Controles del Gantt -->
      <div class="bg-[#0f1629] border border-white/5 rounded-xl p-3 flex flex-col gap-2.5 shadow-sm">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex flex-wrap items-center gap-2.5">
            <div class="flex items-center gap-1.5">
              <span class="text-xs font-bold text-slate-400">Ventana:</span>
              <div class="flex items-center bg-[#070b14] p-0.5 rounded-lg border border-white/10">
                <button 
                  v-for="dias in [7, 15, 30, 45]" 
                  :key="dias"
                  @click="seleccionarVentanaDiasGantt(dias)" 
                  class="px-2.5 py-1 rounded text-xs font-bold transition-all cursor-pointer"
                  :class="rangoDiasGantt === dias && !modoRangoCustomGantt ? 'bg-blue-600 text-white shadow' : 'text-slate-400 hover:text-white'"
                >
                  {{ dias }} Días
                </button>
              </div>
            </div>

            <!-- Filtro por Fechas Desde / Hasta -->
            <div class="flex items-center gap-1.5 bg-[#070b14] px-2.5 py-1 rounded-lg border border-white/10 text-[11px]">
              <span class="text-slate-400 font-bold">Desde:</span>
              <input
                v-model="fechaDesdeGantt"
                @change="onChangeFechasCustomGantt"
                type="date"
                class="bg-transparent text-white font-mono text-[11px] focus:outline-none cursor-pointer"
              />
              <span class="text-slate-600">➔</span>
              <span class="text-slate-400 font-bold">Hasta:</span>
              <input
                v-model="fechaHastaGantt"
                @change="onChangeFechasCustomGantt"
                type="date"
                class="bg-transparent text-white font-mono text-[11px] focus:outline-none cursor-pointer"
              />
            </div>

            <!-- Toggle Ocultar Sin Movimiento -->
            <button
              type="button"
              @click="ocultarSinMovimientoGantt = !ocultarSinMovimientoGantt"
              class="px-2.5 py-1.5 rounded-lg text-xs font-bold border transition-all cursor-pointer flex items-center gap-1.5"
              :class="ocultarSinMovimientoGantt
                ? 'bg-cyan-600/20 text-cyan-300 border-cyan-500/40 shadow-sm'
                : 'bg-[#070b14] text-slate-400 border-white/10 hover:text-white'"
              title="Ocultar o mostrar equipos que no tienen OTs ni Reports en el rango de fechas"
            >
              <span>{{ ocultarSinMovimientoGantt ? '👁️ Ocultando sin movimiento' : '👁️ Mostrar todos' }}</span>
              <span class="px-1.5 py-0.2 rounded bg-black/30 font-mono text-[10px]">
                {{ ocultarSinMovimientoGantt ? kpisGantt.conMovimiento : kpisGantt.totalFlota }}
              </span>
            </button>

            <!-- Expandir / Colapsar Categorías -->
            <button
              type="button"
              @click="toggleTodasCategoriasGantt"
              class="px-2.5 py-1.5 rounded-lg text-xs font-bold bg-[#070b14] hover:bg-white/5 text-slate-300 border border-white/10 transition-all cursor-pointer"
            >
              {{ todasCategoriasAbiertasGantt ? '🔼 Colapsar categorías' : '🔽 Expandir categorías' }}
            </button>

            <!-- Botón Actualizar Sólo Ícono -->
            <button 
              @click="cargarProyectos" 
              :disabled="cargandoProyectos"
              title="Actualizar cronograma de flota"
              class="p-2 bg-slate-800/80 hover:bg-blue-600/30 text-blue-400 hover:text-white rounded-lg border border-blue-500/30 flex items-center justify-center transition-all shadow-sm cursor-pointer"
            >
              <span :class="{'animate-spin': cargandoProyectos}">🔄</span>
            </button>
          </div>

          <div class="flex flex-wrap items-center gap-2.5">
            <!-- Filtro Categoría -->
            <select 
              v-model="filtroCategoriaGantt" 
              class="bg-[#070b14] border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-blue-500 cursor-pointer"
            >
              <option value="TODOS">Todas las Categorías</option>
              <option value="GRUA">Grúas Telescópicas</option>
              <option value="CAMION_PLUMA">Camiones Pluma</option>
              <option value="TRANSPORTE">Camas Bajas / Tractos</option>
              <option value="MANIPULADOR">Horquillas / Manipuladores</option>
              <option value="RENTAL">Plataformas y Equipos Rental</option>
              <option value="ESCOLTA">Camionetas y Apoyo</option>
            </select>
            <!-- Buscador -->
            <input 
              v-model="busquedaGantt" 
              type="text" 
              placeholder="Buscar patente o modelo..." 
              class="bg-[#070b14] border border-white/10 rounded-lg px-3 py-1.5 text-xs text-white placeholder-slate-500 w-52 focus:outline-none focus:border-blue-500 transition-colors"
            />
          </div>
        </div>

        <!-- Leyenda de Estados Semántica y Contrastada -->
        <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/5">
          <div class="flex flex-wrap items-center gap-3 text-[10px] text-slate-300">
            <span class="flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded bg-blue-600 border border-blue-400"></span> Reservado / Prog.</span>
            <span class="flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded bg-cyan-600 border border-cyan-400"></span> En Faena</span>
            <span class="flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded bg-emerald-600 border border-emerald-400"></span> Ya Ejecutado</span>
            <span class="flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded bg-slate-700 border border-slate-500 line-through"></span> Cancelado</span>
            <span class="flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded bg-amber-600 border border-amber-400"></span> Mantenimiento</span>
            <span class="flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded bg-red-600 border border-red-400 animate-pulse"></span> Colisión</span>
          </div>
          <div class="text-[11px] font-mono text-slate-400">
            Rango activo: <strong class="text-white">{{ diasGantt[0]?.fechaStr || '—' }}</strong> ➔ <strong class="text-white">{{ diasGantt[diasGantt.length - 1]?.fechaStr || '—' }}</strong> ({{ diasGantt.length }} días)
          </div>
        </div>
      </div>

      <!-- Tabla Gantt Agrupada por Categoría con Apertura a Demanda (Chevron) -->
      <div class="bg-[#0f1629] border border-white/5 rounded-xl overflow-hidden shadow-xl">
        <div class="overflow-x-auto max-h-[calc(100vh-310px)]">
          <table class="w-full text-left text-xs border-collapse">
            <thead class="bg-[#070b14] text-slate-400 text-[10px] tracking-wider uppercase font-bold border-b border-white/10 sticky top-0 z-20 select-none">
              <tr>
                <th class="py-2.5 px-3 w-48 min-w-[192px] sticky left-0 bg-[#070b14] z-30 border-r border-white/10">Equipo / Flota</th>
                <th class="py-2.5 px-2 w-32 min-w-[128px] text-left sticky left-[192px] bg-[#070b14] z-30 border-r border-white/10">Últ. Mantenimiento</th>
                <th class="py-2.5 px-2 w-20 min-w-[80px] text-center sticky left-[320px] bg-[#070b14] z-30 border-r border-white/10">Inspecc.</th>
                <th class="py-2.5 px-2 w-28 min-w-[112px] text-right sticky left-[400px] bg-[#070b14] z-30 border-r border-white/10">Devengado ($)</th>
                <th class="py-2.5 px-2 w-20 min-w-[80px] text-center sticky left-[512px] bg-[#070b14] z-30 border-r border-white/10">OEE %</th>
                <!-- Días del Cronograma -->
                <th 
                  v-for="dia in diasGantt" 
                  :key="dia.fechaStr" 
                  class="py-2 px-1 text-center font-mono border-r border-white/5 min-w-[54px]"
                  :class="dia.esHoy ? 'bg-blue-900/30 text-blue-400 font-black' : (dia.esFDS ? 'bg-white/[0.02] text-slate-600' : '')"
                >
                  <div class="text-[9px]">{{ dia.diaSemana }}</div>
                  <div class="text-[11px]">{{ dia.diaNumero }}</div>
                </th>
              </tr>
            </thead>
            <tbody class="divide-y divide-white/5 text-slate-300">
              <template v-for="grupo in gruposCategoriaGantt" :key="grupo.id">
                <!-- Fila Cabecera de Categoría (Acordeón con Chevron) -->
                <tr
                  @click="toggleCategoriaGantt(grupo.id)"
                  class="bg-[#090e1d] hover:bg-[#111a33] cursor-pointer select-none border-y border-cyan-500/20 transition-colors"
                >
                  <td :colspan="diasGantt.length + 5" class="py-2 px-3 sticky left-0 z-20">
                    <div class="flex flex-wrap items-center justify-between gap-4">
                      <div class="flex items-center gap-2">
                        <span
                          class="text-cyan-400 font-mono text-xs transition-transform duration-200 inline-block"
                          :class="esCategoriaAbiertaGantt(grupo.id) ? 'rotate-90' : ''"
                        >
                          ▶
                        </span>
                        <span class="font-black text-white uppercase tracking-wider text-xs">{{ grupo.nombre }}</span>
                        <span class="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                          {{ grupo.equipos.length }} equipos · {{ grupo.conMovimientoCount }} con mov.
                        </span>
                      </div>
                      <div class="flex items-center gap-4 text-[11px] font-mono">
                        <span class="text-slate-400">Inspecc.: <strong class="text-blue-400">{{ grupo.totalInspecciones }}</strong></span>
                        <span class="text-slate-400">Hrs Reports: <strong class="text-purple-300">{{ grupo.horasReports }}h</strong></span>
                        <span class="text-slate-400">Devengado: <strong class="text-emerald-400">{{ formatMoneda(grupo.totalDevengado) }}</strong></span>
                        <span class="text-slate-400">OEE Prom.: <strong class="text-cyan-300">{{ grupo.oeePromedio }}%</strong></span>
                      </div>
                    </div>
                  </td>
                </tr>

                <!-- Filas de Equipos de la Categoría (se abren a demanda con el chevron) -->
                <tr
                  v-for="eq in (esCategoriaAbiertaGantt(grupo.id) ? grupo.equipos : [])"
                  :key="eq.id_equipo"
                  class="hover:bg-white/5 transition-colors"
                >
                  <!-- Columna 1: Equipo Info (Sticky Left 0) -->
                  <td class="py-2 px-3 w-48 min-w-[192px] sticky left-0 bg-[#0f1629] z-10 border-r border-white/10">
                    <div class="flex items-center gap-1.5">
                      <span class="w-2 h-2 rounded-full" :class="eq.estado === 'MANTENCION' ? 'bg-amber-500' : (eq.tieneMovimiento ? 'bg-cyan-400' : 'bg-emerald-500')"></span>
                      <span class="font-mono font-bold text-white text-xs">{{ eq.patente || 'S/P' }}</span>
                    </div>
                    <div class="text-[10px] text-slate-400 truncate max-w-[180px]" :title="eq.nombre_equipo || eq.modelo">{{ eq.nombre_equipo || eq.modelo }}</div>
                    <div class="text-[9px] text-slate-500 truncate max-w-[180px]">{{ eq.nombre_categoria || 'Maquinaria' }}</div>
                  </td>

                  <!-- Columna 2: Último Mantenimiento (Sticky Left 192px) -->
                  <td class="py-2 px-2 w-32 min-w-[128px] sticky left-[192px] bg-[#0f1629] z-10 border-r border-white/10">
                    <div class="text-[10px] font-mono font-bold truncate" :class="eq.ultimoMantenimientoClass" :title="eq.ultimoMantenimientoTooltip">
                      {{ eq.ultimoMantenimientoLabel }}
                    </div>
                    <div v-if="eq.ultimoMantenimientoSub" class="text-[9px] text-slate-500 font-mono truncate">
                      {{ eq.ultimoMantenimientoSub }}
                    </div>
                  </td>

                  <!-- Columna 3: Inspecciones Realizadas (Sticky Left 320px) -->
                  <td class="py-2 px-2 w-20 min-w-[80px] text-center sticky left-[320px] bg-[#0f1629] z-10 border-r border-white/10">
                    <span 
                      v-if="eq.cantInspecciones > 0"
                      class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-blue-500/10 text-blue-400 border border-blue-500/20 shadow-sm"
                      :title="`${eq.cantInspecciones} inspección(es) o checklist(s) registrados`"
                    >
                      <span>📋</span> {{ eq.cantInspecciones }}
                    </span>
                    <span v-else class="text-slate-600 text-[10px] font-mono">0</span>
                  </td>

                  <!-- Columna 4: Devengado por Reports ($) (Sticky Left 400px) -->
                  <td class="py-2 px-2 w-28 min-w-[112px] text-right sticky left-[400px] bg-[#0f1629] z-10 border-r border-white/10">
                    <div 
                      v-if="eq.totalDevengado > 0" 
                      class="font-mono font-bold text-xs text-emerald-400"
                      :title="`Devengado según Reports (${eq.reportsCount} report(s), ${eq.horasReports} hrs): ${formatMoneda(eq.totalDevengado)}`"
                    >
                      {{ formatMoneda(eq.totalDevengado) }}
                    </div>
                    <div v-else class="text-slate-600 text-[10px] font-mono">$0</div>
                    <div v-if="eq.horasReports > 0" class="text-[9px] text-purple-300 font-mono">
                      {{ eq.horasReports }} hrs ({{ eq.reportsCount }} rep)
                    </div>
                  </td>

                  <!-- Columna 5: OEE % / Ocupación (Sticky Left 512px) -->
                  <td class="py-2 px-2 w-20 min-w-[80px] text-center sticky left-[512px] bg-[#0f1629] z-10 border-r border-white/10">
                    <div class="text-[11px] font-black font-mono" :class="getProductividadColor(eq.productividadPct)">
                      {{ eq.productividadPct }}%
                    </div>
                    <div class="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden mt-1">
                      <div 
                        class="h-full rounded-full transition-all"
                        :class="getProductividadBarClass(eq.productividadPct)"
                        :style="{ width: `${eq.productividadPct}%` }"
                      ></div>
                    </div>
                  </td>

                  <!-- Celdas de Días del Cronograma (Lookup O(1) pre-indexado) -->
                  <td 
                    v-for="dia in diasGantt" 
                    :key="dia.fechaStr" 
                    class="p-0.5 text-center border-r border-white/5 relative"
                    :class="dia.esHoy ? 'bg-blue-950/20' : (dia.esFDS ? 'bg-white/[0.01]' : '')"
                  >
                    <div 
                      v-for="ev in (eq.eventosPorDia?.[dia.fechaStr] ? [eq.eventosPorDia[dia.fechaStr]] : [])"
                      :key="dia.fechaStr"
                      @click="onClicEventoGantt(ev)"
                      class="h-10 w-full rounded flex flex-col items-center justify-center text-[9px] font-bold p-0.5 cursor-pointer hover:scale-105 hover:brightness-110 transition-all select-none"
                      :class="ev.classes"
                      :title="ev.tooltip"
                    >
                      <span class="truncate max-w-[48px]">{{ ev.label }}</span>
                      <span v-if="ev.subLabel" class="text-[7.5px] opacity-85 leading-none truncate max-w-[48px]">{{ ev.subLabel }}</span>
                      <span v-if="ev.esColision" class="text-[7.5px] animate-pulse">⚠️ Colisión</span>
                    </div>
                  </td>
                </tr>
              </template>

              <tr v-if="gruposCategoriaGantt.length === 0">
                <td :colspan="diasGantt.length + 5" class="text-center py-12 text-slate-500 italic">
                  No se encontraron equipos con movimiento para el rango y filtros seleccionados.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <!-- ========================================================== -->
    <!-- VISTA 4: PERSPECTIVA CONTABILIDAD (EMBUDO E2E Y REPORTES)  -->
    <!-- ========================================================== -->
    <PerspectivaContabilidad
      v-else-if="activeView === 'contabilidad'"
      :key="contabilidadRefreshKey"
      @abrir-edp="(p) => abrirCaratulaEdpPMO(p.id_proyecto, p.id_edp || p.edp_pendiente_conta?.id_edp || null)"
      @abrir-its="(p) => abrirItsModalPMO(p.id_proyecto)"
      @abrir-facturacion="(p) => abrirProyecto(p.id_proyecto, 'liquidacion')"
      @descargar-pdf-edp="(idProyecto) => abrirPdfEdpEnPestana(idProyecto)"
    />

    <!-- Botón flotante Biblioteca de Cotizaciones No Ganadas -->
    <div class="fixed bottom-6 right-6 z-40">
      <button 
        @click="abrirBiblioteca" 
        class="flex items-center justify-center w-14 h-14 bg-blue-600 hover:bg-blue-500 text-white rounded-full shadow-2xl hover:scale-105 transition-all focus:outline-none group relative"
        title="Biblioteca de Cotizaciones No Ganadas"
      >
        <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 14v3m4-3v3m4-3v3M3 21h18M3 10h18M3 7l9-4 9 4M4 10h16v11H4V10z"></path>
        </svg>
        <span v-if="noAsignadas.length > 0" class="absolute -top-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-red-500 text-[10px] font-bold text-white border-2 border-slate-950">
          {{ noAsignadas.length }}
        </span>
      </button>
    </div>

    <!-- Modal Biblioteca de Cotizaciones No Ganadas -->
    <div v-if="mostrarModalBiblioteca" class="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
      <div class="bg-slate-950 border border-white/10 rounded-2xl w-[80vw] max-w-4xl h-[70vh] flex flex-col p-6 shadow-2xl overflow-hidden relative text-left">
        <div class="flex justify-between items-center mb-6 border-b border-white/10 pb-4">
          <div>
            <h3 class="text-lg font-black text-white uppercase tracking-wider flex items-center gap-2">
              <svg class="w-6 h-6 text-blue-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 14v3m4-3v3m4-3v3M3 21h18M3 10h18M3 7l9-4 9 4M4 10h16v11H4V10z"></path>
              </svg>
              <span>Biblioteca de Cotizaciones No Ganadas</span>
            </h3>
            <p class="text-xs text-slate-400 mt-1">Historial de requerimientos que no fueron concretados.</p>
          </div>
          <button @click="cerrarBiblioteca" class="text-slate-400 hover:text-white transition-colors">
            <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path></svg>
          </button>
        </div>

        <div class="flex-1 overflow-y-auto min-h-0">
          <table class="w-full text-left border-collapse">
            <thead>
              <tr class="border-b border-white/10 text-slate-400 text-xs font-bold uppercase tracking-wider">
                <th class="py-3 px-4">Fecha</th>
                <th class="py-3 px-4">Código</th>
                <th class="py-3 px-4">Cliente</th>
                <th class="py-3 px-4">Oportunidad</th>
                <th class="py-3 px-4">Motivo</th>
                <th class="py-3 px-4">Observaciones</th>
              </tr>
            </thead>
            <tbody class="text-slate-300 text-xs">
              <tr 
                v-for="p in noAsignadas" 
                :key="p.id_proyecto" 
                @click="seleccionarNoAsignada(p.id_proyecto)"
                class="hover:bg-white/5 cursor-pointer border-b border-white/5 transition-colors"
              >
                <td class="py-3 px-4 whitespace-nowrap">{{ formatFecha(p.fecha_creacion || p.fecha_plan_ini) }}</td>
                <td class="py-3 px-4 font-mono font-bold text-blue-400">{{ p.codi_proyecto || '—' }}</td>
                <td class="py-3 px-4 font-bold text-white">{{ p.nombre_cliente || '—' }}</td>
                <td class="py-3 px-4">{{ p.nombre_proyecto }}</td>
                <td class="py-3 px-4">
                  <span class="px-2 py-0.5 rounded text-[10px] font-bold bg-red-500/10 text-red-400 border border-red-500/20">
                    {{ p.json_field?.crm_v1?.razon_no_asignada || 'No especificado' }}
                  </span>
                </td>
                <td class="py-3 px-4 truncate max-w-[200px]" :title="p.json_field?.crm_v1?.observacion_no_asignada">
                  {{ p.json_field?.crm_v1?.observacion_no_asignada || '—' }}
                </td>
              </tr>
              <tr v-if="noAsignadas.length === 0">
                <td colspan="6" class="text-center py-10 text-slate-500 italic">
                  No hay cotizaciones no ganadas registradas.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <!-- Modal Gestor de Oportunidades -->
    <div v-if="mostrarModalCotizacion" class="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
      <div class="bg-slate-950 border border-white/10 rounded-2xl w-[96vw] max-w-none h-[96vh] flex flex-col p-6 shadow-2xl overflow-hidden relative">
        <button @click="onModalClose" class="absolute top-4 right-4 text-slate-400 hover:text-white transition-colors z-10">
          <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path></svg>
        </button>
        <div class="flex-1 overflow-y-auto">
          <GestorOportunidades 
            :proyecto-id="proyectoSeleccionadoId"
            :initial-sub-tab="proyectoSubTabInicial"
            @close="onModalClose" 
            @creada="onCotizacionCreada" 
          />
        </div>
      </div>
    </div>
    <!-- Componente Modal Drawer de Acreditaciones -->
    <AcreditacionDrawer 
      :is-open="drawerAcreditacionAbierto"
      :acreditacion-id="acreditacionIdSeleccionada"
      @close="drawerAcreditacionAbierto = false"
      @updated="cargarProyectos"
    />

    <!-- Modal Visor de Report para Analista PMO -->
    <ModalVisorReport
      v-if="visorReportAbiertoPMO"
      :visible="visorReportAbiertoPMO"
      :report="reportSeleccionadoPMO"
      :readonly="false"
      :modo-edicion-inicial="true"
      @close="visorReportAbiertoPMO = false"
      @report-validado="onReportValidadoPMO"
    />

    <!-- Modal ITS para Analista PMO -->
    <ModalITS
      v-if="itsModalAbiertoPMO"
      :visible="itsModalAbiertoPMO"
      :embedded="false"
      :id-proyecto="idProyectoItsPMO"
      @close="itsModalAbiertoPMO = false"
      @actualizado="onItsActualizadoPMO"
    />

    <!-- Modal Carátula Oficial de EDP (Edición exclusiva Tesorería / Pamela / PMO) -->
    <ModalCaratulaEDP
      v-if="modalCaratulaEDPAbiertoPMO"
      :visible="modalCaratulaEDPAbiertoPMO"
      :edp-data="edpDataPMO"
      :solo-lectura="false"
      @close="modalCaratulaEDPAbiertoPMO = false"
      @edp-actualizado="onEdpActualizadoPMO"
      @seleccionar-edp="(nuevoIdEdp) => abrirCaratulaEdpPMO(edpDataPMO?.proyecto?.id_proyecto || edpDataPMO?.id_proyecto, nuevoIdEdp)"
      @abrir-gestion-jornadas="(id) => { modalCaratulaEDPAbiertoPMO = false; abrirProyecto(id, 'operaciones'); }"
    />

    <!-- Modal Requerimiento Interno de Operaciones (Spec 87) -->
    <ModalRequerimientoInterno
      :visible="mostrarModalReqInterno"
      :flota-equipos="flotaEquiposMaster"
      :usuarios-map="mapaUsuarios"
      @close="mostrarModalReqInterno = false"
      @creado="onReqInternoCreado"
    />

    <!-- Modal Visita Técnica Manual en Torre de Control de Flota (REQ-1240) -->
    <div
      v-if="modalVisitaManualTorre"
      class="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      @click.self="modalVisitaManualTorre = false"
    >
      <div class="bg-[#0b1120] border border-cyan-500/40 rounded-2xl w-full max-w-4xl max-h-[90vh] overflow-y-auto shadow-2xl p-4 space-y-3">
        <div class="flex items-center justify-between border-b border-white/10 pb-2.5">
          <div>
            <h3 class="text-sm font-black text-white uppercase tracking-wider">
              📋 Control de Flota — Visitas Técnicas Manuales (LG-Storage)
            </h3>
            <p class="text-[11px] text-slate-400">
              Descarga el formulario en blanco en cualquier momento o selecciona una oportunidad/OT para adjuntar su PDF escaneado y hasta 3 fotos.
            </p>
          </div>
          <button
            type="button"
            @click="modalVisitaManualTorre = false"
            class="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 text-xs font-bold cursor-pointer"
          >
            ✕ Cerrar
          </button>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 bg-[#060a14] border border-white/10 rounded-xl p-3">
          <div>
            <label class="block text-[10px] font-bold text-slate-400 uppercase mb-1">Filtrar Oportunidad / OT:</label>
            <input
              v-model="busquedaProyectoVisitaManual"
              type="text"
              placeholder="Buscar por folio, cliente u obra..."
              class="w-full bg-[#0b1120] border border-white/15 rounded-lg px-2.5 py-1.5 text-xs text-white outline-none focus:border-cyan-400"
            />
          </div>
          <div>
            <label class="block text-[10px] font-bold text-slate-400 uppercase mb-1">Oportunidad / OT Destino (Estados 1..8):</label>
            <select
              v-model="idProyectoVisitaManualTorre"
              class="w-full bg-[#0b1120] border border-white/15 rounded-lg px-2.5 py-1.5 text-xs text-white outline-none focus:border-cyan-400"
            >
              <option :value="null">-- Solo descargar formato en blanco --</option>
              <option
                v-for="p in proyectosCandidatosVisitaManual"
                :key="'torre-vm-' + p.id_proyecto"
                :value="p.id_proyecto"
              >
                {{ p.codi_proyecto || ('OT-' + p.id_proyecto) }} — {{ p.nombre_cliente || 'Cliente' }} ({{ p.nombre_proyecto || 'Servicio' }})
              </option>
            </select>
          </div>
        </div>

        <PanelVisitaManual
          :id-proyecto="proyectoVisitaManualSeleccionado?.id_proyecto || null"
          :codi-proyecto="proyectoVisitaManualSeleccionado?.codi_proyecto || ''"
          :nombre-proyecto="proyectoVisitaManualSeleccionado?.nombre_proyecto || ''"
          :cliente-nombre="proyectoVisitaManualSeleccionado?.nombre_cliente || ''"
          origen-carga="TORRE_360"
          @actualizado="cargarProyectos"
        />
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, watch } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import GestorOportunidades from './CRM/GestorOportunidades.vue'
import ControlOperativoVivo from './Operaciones/ControlOperativoVivo.vue'
import AcreditacionDrawer from '../components/acreditacion/AcreditacionDrawer.vue'
import ModalVisorReport from '../components/Operaciones/ModalVisorReport.vue'
import ModalITS from '../components/Operaciones/ModalITS.vue'
import ModalCaratulaEDP from '../components/Operaciones/ModalCaratulaEDP.vue'
import ModalRequerimientoInterno from '../components/Operaciones/ModalRequerimientoInterno.vue'
import PanelVisitaManual from '../components/CRM/PanelVisitaManual.vue'
import PerspectivaContabilidad from '../components/Operaciones/PerspectivaContabilidad.vue'
import MatrizSeguimientoComercial from '../components/Operaciones/MatrizSeguimientoComercial.vue'
import apiAxios from '../services/api'
import { navStore } from '../stores/navStore'

const router = useRouter()
const route = useRoute()

// Estados y Modales de Control de Gestión / PMO
const visorReportAbiertoPMO = ref(false)
const reportSeleccionadoPMO = ref(null)

const itsModalAbiertoPMO = ref(false)
const idProyectoItsPMO = ref(null)

const modalCaratulaEDPAbiertoPMO = ref(false)
const edpDataPMO = ref(null)
const cargandoCaratulaPMO = ref(false)
const idEdpSeleccionadoPMO = ref(null)

const datosAnalistaPMO = ref({
  kpis: {
    reports_pendientes: 0,
    reports_con_ajustes: 0,
    ots_sin_its: 0,
    its_en_aprobacion: 0,
    edp_listos_facturar: 0
  },
  reports: [],
  ots_liquidacion: []
})

const cargandoAnalistaPMO = ref(false)
const pmoVistaSecundaria = ref('control_vivo') // 'control_vivo' | 'pendientes_reports' | 'pendientes_its' | 'pendientes_edp' | 'matriz_hitos'
const filtroReportsPMO = ref('')
const filtroItsPMO = ref('')
const busquedaEdpPMO = ref('')
const filtroClienteEdpPMO = ref('')
const filtroEstadoEdpPMO = ref('TODOS')
const filtroEstadoReportInbox = ref('todos') // 'todos' | 'pendientes' | 'validados' | 'con_ajustes'

// Perfil de Usuario y Scope RBAC
const currentUser = computed(() => {
  try {
    return JSON.parse(localStorage.getItem('user') || '{}')
  } catch (e) {
    return {}
  }
})

const freshUserRoles = ref([])

const cargarRolesFrescos = async () => {
  const uid = Number(currentUser.value?.id_user)
  if (!uid) return
  try {
    const [urRes, rRes] = await Promise.all([
      apiAxios.get('/servicio/leanglobal/obtenerUsuariosRoles'),
      apiAxios.get('/servicio/leanglobal/obtenerRoles')
    ])
    const rawUR = Array.isArray(urRes.data) ? urRes.data : (Array.isArray(urRes.data?.data) ? urRes.data.data : (urRes.data?.usuariosRoles || []))
    const rawR = Array.isArray(rRes.data) ? rRes.data : (Array.isArray(rRes.data?.data) ? rRes.data.data : (rRes.data?.roles || []))
    
    const misRoleIds = rawUR.filter(ur => Number(ur.id_user) === uid).map(ur => Number(ur.id_rol))
    const misRoleNames = rawR
      .filter(r => misRoleIds.includes(Number(r.id_rol)))
      .map(r => String(r.name_rol || r.code || r.codi_rol || '').trim().toUpperCase())
    
    if (misRoleNames.length > 0) {
      freshUserRoles.value = misRoleNames
      try {
        const u = JSON.parse(localStorage.getItem('user') || '{}')
        u.roles = misRoleNames
        localStorage.setItem('user', JSON.stringify(u))
      } catch (e) {}
    }
  } catch (err) {
    console.warn('No se pudieron refrescar los roles de usuario:', err.message)
  }
}

const userRoles = computed(() => {
  if (freshUserRoles.value.length > 0) return freshUserRoles.value
  const fromStorage = Array.isArray(currentUser.value?.roles) ? currentUser.value.roles : []
  return fromStorage.map(r => String(r).trim().toUpperCase())
})

const isComercialRestringido = computed(() => {
  const roles = userRoles.value
  const isAdminOrGlobal = roles.some(r => ['ADMIN', 'ADM_COM', 'COORD', 'GSP_PROG', 'GSP_APROB', 'GSP_CONTA'].includes(r)) || [1, 19, 46, 55].includes(Number(currentUser.value?.id_user))
  return !isAdminOrGlobal && roles.includes('COMERCIAL')
})

const esComercialSinPmo = computed(() => {
  const roles = userRoles.value
  const isOpOAdmin = roles.some(r => ['ADMIN', 'COORD', 'GSP_PROG', 'GSP_APROB', 'GSP_CONTA'].includes(r)) || [1, 19, 46, 55, 65].includes(Number(currentUser.value?.id_user))
  return !isOpOAdmin && roles.some(r => r === 'COMERCIAL' || r === 'ADM_COM')
})

// REQ-1200: Candado RBAC Pre-Hito 1 FES para Perfil Comercial en Borradores EDP
const esAutorizadoBorradorEdp = computed(() => {
  const u = currentUser.value || {}
  if (Boolean(u.es_admin) || Boolean(u.isAdmin)) return true
  const idRol = Number(u.id_rol)
  if ([1, 6, 31, 32, 33, 35].includes(idRol)) return true
  const email = String(u.email || '').toLowerCase()
  const emailsAuth = ['sgajardo', 'controlflota@', 'mseguel@', 'pamela', 'jponce@', 'logistica@', 'omar.ghiselini@']
  if (emailsAuth.some(e => email.includes(e))) return true
  const rolesStr = [...userRoles.value, u.name_rol, u.rol]
    .filter(Boolean)
    .map(r => String(r).toUpperCase())
    .join(' ')
  const tokensAuth = ['ADMIN', 'ADM_COM', 'COORD', 'GSP_PROG', 'GSP_APROB', 'GSP_CONTA', 'CONTROL', 'GESTION', 'PMO', 'OPERAC', 'LOGIST', 'APROB', 'CONTA', 'TESOR']
  if (tokensAuth.some(t => rolesStr.includes(t))) return true
  return false
})

const scopeLabel = computed(() => {
  if (isComercialRestringido.value) {
    return {
      text: 'Scope: Mis Cotizaciones',
      color: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
      icon: '👤'
    }
  }
  const roles = userRoles.value
  if (roles.includes('COORD')) {
    return {
      text: 'Scope: Coordinación Operativa',
      color: 'bg-purple-500/10 text-purple-400 border-purple-500/20',
      icon: '⚙️'
    }
  }
  return {
    text: 'Scope: Global (Todas las Empresas)',
    color: 'bg-blue-500/10 text-blue-400 border-blue-500/20',
    icon: '🌐'
  }
})

// Vista activa tri-modal
const activeView = ref('kanban') // 'kanban' | 'pmo' | 'gantt'
const busquedaKanban = ref('')
const mapaUsuarios = ref(new Map())

const mostrarModalCotizacion = ref(false)
const proyectoSeleccionadoId  = ref(null)
const proyectoSubTabInicial    = ref(null)

const acreditacionesList = ref([])
const acreditacionIdSeleccionada = ref(null)
const drawerAcreditacionAbierto = ref(false)

const abrirAcreditacionDrawer = (id_acreditacion) => {
  acreditacionIdSeleccionada.value = id_acreditacion
  drawerAcreditacionAbierto.value = true
}

watch(() => navStore.activeEmpresa, () => {
  cargarProyectos()
})

const mostrarModalBiblioteca = ref(false)
const hoveredProyectoId = ref(null)
const noAsignadas = ref([])

// Todos los proyectos para PMO y Gantt
const todosLosProyectos = ref([])
const flotaEquiposMaster = ref([])

// Modal Visita Técnica Manual en Torre de Control de Flota (REQ-1240)
const modalVisitaManualTorre = ref(false)
const busquedaProyectoVisitaManual = ref('')
const idProyectoVisitaManualTorre = ref(null)

const todosProyectosVisitaManual = computed(() => [
  ...preventa.value,
  ...verificacion.value,
  ...asignados.value,
  ...desplazamiento.value,
  ...maniobra.value,
  ...completados.value
])

const proyectosCandidatosVisitaManual = computed(() => {
  const q = String(busquedaProyectoVisitaManual.value || '').trim().toLowerCase()
  const list = todosProyectosVisitaManual.value
  if (!q) return list.slice(0, 100)
  return list.filter(p =>
    String(p.codi_proyecto || '').toLowerCase().includes(q) ||
    String(p.nombre_cliente || '').toLowerCase().includes(q) ||
    String(p.nombre_proyecto || '').toLowerCase().includes(q)
  ).slice(0, 100)
})

const proyectoVisitaManualSeleccionado = computed(() => {
  if (!idProyectoVisitaManualTorre.value) return null
  return todosProyectosVisitaManual.value.find(p => Number(p.id_proyecto) === Number(idProyectoVisitaManualTorre.value)) || null
})

const abrirModalVisitaManualTorre = (p = null) => {
  idProyectoVisitaManualTorre.value = p?.id_proyecto ? Number(p.id_proyecto) : null
  busquedaProyectoVisitaManual.value = ''
  modalVisitaManualTorre.value = true
}

// Proyectos agrupados por estado
const preventa       = ref([])
const verificacion   = ref([])
const asignados      = ref([])
const desplazamiento = ref([])
const maniobra       = ref([])
const completados    = ref([])

// Helper unificado para determinar si un proyecto está operacionalmente finalizado o en contabilidad (REQ-1256: cero cierre virtual por ITS)
const esFinalizadoOperacional = (p) => {
  if (!p) return false
  if (Boolean(p.archivado_biblioteca) === true) return false
  const st = Number(p.id_proyecto_estado)
  if (st >= 99 || (st === 6 && p.motivo_desestimacion)) return false
  if (st === 6 || st === 7 || st === 8) return true
  if (p.json_field?.ejecucion_v1?.cierre_operativo?.cerrado === true) return true
  return false
}

const puedeArchivarBibliotecaKanban = computed(() => {
  let u = {}
  try { u = JSON.parse(localStorage.getItem('user') || '{}') } catch (_) { u = {} }
  const uid = Number(u.id_user || u.id || 0)
  const emailLow = String(u.email || '').trim().toLowerCase()
  const rolesArr = [...(Array.isArray(u.roles) ? u.roles : []), ...(Array.isArray(rolesUsuarioFrescos.value) ? rolesUsuarioFrescos.value : [])]
  const rolesTxt = rolesArr.map(r => String(r?.name_rol || r?.nombre || r || '').toUpperCase())
  if (Boolean(u.is_admin || u.es_admin) || rolesTxt.some(r => ['ADMIN', 'ADMINISTRADOR', 'GSP_ADMIN'].includes(r))) return true
  if (uid === 65 || ['controlflota@arriendosanpablo.cl', 'ymendoza@arriendosanpablo.cl'].includes(emailLow)) return true
  return rolesTxt.includes('GSP_PROG')
})

const archivarProyectoBibliotecaKanban = async (p) => {
  if (!p?.id_proyecto) return
  if (!window.confirm(`¿Enviar la OT ${p.codi_proyecto || p.id_proyecto} a Biblioteca? (Valida 4 hitos REF y saldo $0 para sacarla del Kanban)`)) return
  try {
    const { data } = await apiAxios.post(`/proyectos/${p.id_proyecto}/archivar-biblioteca`, {})
    if (data?.success) {
      alert(data.message || `OT ${p.codi_proyecto} archivada en Biblioteca y retirada del Kanban.`)
      await cargarProyectos()
    }
  } catch (err) {
    const det = err.response?.data
    const falt = Array.isArray(det?.faltantes) && det.faltantes.length ? `\n\nFaltantes:\n- ${det.faltantes.join('\n- ')}` : ''
    alert((det?.error || err.message || 'No se pudo enviar a Biblioteca.') + falt)
  }
}

const cargandoProyectos = ref(false)

const cargarProyectos = async () => {
  cargandoProyectos.value = true
  try {
    await cargarRolesFrescos()
    const { data } = await apiAxios.get('/proyectos')
    let proyectos = data.proyectos || []

    // Filtro determinista de Scope Comercial en Frontend (alineado con proyectoModel.js: creador o id_vendedor)
    if (isComercialRestringido.value) {
      const myUid = Number(currentUser.value?.id_user)
      proyectos = proyectos.filter(p =>
        Number(p.id_usuario_creacion) === myUid ||
        Number(p.json_field?.crm_v1?.id_vendedor) === myUid
      )
    }

    const proyectosActivosKanban = proyectos.filter(p => !Boolean(p.archivado_biblioteca))
    todosLosProyectos.value = proyectosActivosKanban

    // Columna 1: Requerimiento Registrado / Preventa Comercial
    preventa.value       = proyectosActivosKanban.filter(p => [1, 2].includes(Number(p.id_proyecto_estado)))
    
    // Columna 2: En Verificación Operaciones (Validación Diff)
    verificacion.value   = proyectosActivosKanban.filter(p => Number(p.id_proyecto_estado) === 3)

    // Columna 3: En Asignación Recursos OT (Flota y Tripulación)
    asignados.value      = proyectosActivosKanban.filter(p => Number(p.id_proyecto_estado) === 4)

    // Helper para determinar si un proyecto en estado 5 ya tiene equipos autorizados o en faena
    const estaEnFaena = (p) => {
      const ej = p.json_field?.ejecucion_v1 || {}
      if (ej.preparacion_salida?.preparacion_finalizada || ej.viaje_iniciado || ej.subtab_activa === 'reports' || ej.subtab_activa === 'despacho' || ej.subtab_actual_view === 'reports') {
        return true
      }
      if (Number(p.cantidad_edps) > 0 || p.tiene_edp || Number(p.reports_count || 0) > 0) {
        return true
      }
      const insPatio = ej.preparacion_salida?.inspecciones_patio || {}
      const algunAutorizado = Object.values(insPatio).some(i => i && (i.salida_autorizada || i.patio_checklist_completado))
      return algunAutorizado
    }

    // Columna 4: En Preparación Operaciones (Patio, Checklists y Acreditaciones)
    desplazamiento.value = proyectosActivosKanban.filter(p => {
      const st = Number(p.id_proyecto_estado)
      if (st !== 5 || esFinalizadoOperacional(p)) return false
      return !estaEnFaena(p)
    })

    // Columna 5: En Ejecución / Faena (Ruta, Izaje y Reports) - Operaciones activas
    maniobra.value = proyectosActivosKanban.filter(p => {
      const st = Number(p.id_proyecto_estado)
      if (esFinalizadoOperacional(p)) return false
      if (st >= 99 || (st === 6 && p.motivo_desestimacion)) return false
      if (st === 5) {
        return estaEnFaena(p)
      }
      return false
    })

    // Columna 6: Finalizado / Contabilidad (ITS en Revisión Contabilidad, Concluido, EDP, Facturación)
    completados.value    = proyectosActivosKanban.filter(p => esFinalizadoOperacional(p))

    // No Asignadas / Desestimadas
    noAsignadas.value    = proyectos.filter(p => Number(p.id_proyecto_estado) === 99 || (Number(p.id_proyecto_estado) === 6 && p.motivo_desestimacion))

    try {
      const resAcr = await apiAxios.get('/acreditaciones')
      acreditacionesList.value = resAcr.data || []
    } catch(errAcr) {
      console.warn("No se cargaron acreditaciones:", errAcr.message)
    }

    try {
      const { data: resUsers } = await apiAxios.get('/usuarios')
      const uList = resUsers?.data || resUsers || []
      if (Array.isArray(uList)) {
        const m = new Map()
        uList.forEach(u => {
          if (u.id_user) {
            const nombre = [u.name_frst, u.apellido_pat].filter(Boolean).join(' ').trim() || u.nombre || u.email || `Usuario ${u.id_user}`
            m.set(Number(u.id_user), nombre)
          }
        })
        mapaUsuarios.value = m
      }
    } catch (errU) {
      console.warn("No se cargó catálogo de usuarios:", errU.message)
    }

    await cargarFlotaMaster()
  } catch (e) {
    console.error('Error cargando proyectos:', e)
  } finally {
    cargandoProyectos.value = false
  }
}

const cargarFlotaMaster = async () => {
  try {
    const [resEqSettled, resMntSettled] = await Promise.allSettled([
      apiAxios.get('/tequ-equipos'),
      apiAxios.get('/mantenimiento/flota/radar')
    ])
    const res = resEqSettled.status === 'fulfilled' ? resEqSettled.value?.data : null
    const raw = res?.data || res || []

    const resMnt = resMntSettled.status === 'fulfilled' ? resMntSettled.value?.data : null
    const rawMnt = resMnt?.data || resMnt?.equipos || resMnt || []
    const mntMap = new Map()
    if (Array.isArray(rawMnt)) {
      rawMnt.forEach(m => {
        if (m.id_equipo) mntMap.set(Number(m.id_equipo), m)
      })
    }

    if (Array.isArray(raw) && raw.length > 0) {
      flotaEquiposMaster.value = raw.map(e => {
        const idEq = Number(e.id_equipo || e.id)
        const mnt = mntMap.get(idEq) || {}
        return {
          ...mnt,
          ...e,
          id_equipo: idEq,
          patente: e.patente || e.ppu || 'S/P',
          nombre_equipo: e.nombre_equipo || `${e.marca || ''} ${e.modelo || ''}`.trim() || e.tipo_equipo || 'Equipo',
          modelo: e.modelo || '',
          nombre_categoria: e.nombre_categoria || e.tipo_equipo || e.tipo || 'Maquinaria',
          estado: e.estado || mnt.estado_operativo || 'DISPONIBLE',
          cant_inspecciones: Number(e.cant_inspecciones || 0),
          mnt_info: mnt
        }
      })
    }
  } catch (err) {
    console.warn('Error cargando flota de equipos:', err)
  }
}

// -------------------------------------------------------------
// BANDEJA ANALISTA DE CONTROL DE GESTIÓN / PMO
// -------------------------------------------------------------
const cargarPendientesAnalista = async () => {
  try {
    cargandoAnalistaPMO.value = true
    const { data } = await apiAxios.get('/operaciones/report/pendientes-analista')
    if (data?.success && data?.data) {
      datosAnalistaPMO.value = data.data
    }
  } catch (err) {
    console.error('Error al cargar pendientes analista PMO:', err)
  } finally {
    cargandoAnalistaPMO.value = false
  }
}

const getUrlStoragePdf = (idDoc) => {
  if (!idDoc) return '#'
  const base = (apiAxios.defaults.baseURL || '').replace(/\/$/, '')
  return `${base}/v1/storage/view/${idDoc}`
}

const getUrlPdfIts = (idProyecto) => {
  if (!idProyecto) return '#'
  const base = (apiAxios.defaults.baseURL || '').replace(/\/$/, '')
  return `${base}/operaciones/its/preview-pdf/${idProyecto}`
}

const getUrlPdfEdp = (idProyecto) => {
  if (!idProyecto) return '#'
  const base = (apiAxios.defaults.baseURL || '').replace(/\/$/, '')
  const token = typeof localStorage !== 'undefined' ? encodeURIComponent(localStorage.getItem('token') || '') : ''
  return `${base}/operaciones/edp/proyecto/${idProyecto}/pdf?token=${token}`
}

const abrirPdfEdpEnPestana = (idProyecto) => {
  const url = getUrlPdfEdp(idProyecto)
  if (url && url !== '#') {
    window.open(url, '_blank')
  }
}

const abrirVisorReportPMO = (rep) => {
  reportSeleccionadoPMO.value = rep
  visorReportAbiertoPMO.value = true
}

const onReportValidadoPMO = () => {
  cargarPendientesAnalista()
  cargarProyectos()
}

const abrirItsModalPMO = (idProyecto) => {
  idProyectoItsPMO.value = idProyecto
  itsModalAbiertoPMO.value = true
}

const onItsActualizadoPMO = () => {
  cargarPendientesAnalista()
  cargarProyectos()
}

const abrirCaratulaEdpPMO = async (idProyecto, idEdp = null) => {
  if (!idProyecto) return
  cargandoCaratulaPMO.value = true
  try {
    const url = `/operaciones/report/edp/resumen/${idProyecto}${idEdp ? `?id_edp=${idEdp}` : ''}`
    const { data } = await apiAxios.get(url)
    if (data?.success) {
      edpDataPMO.value = data.data
      idEdpSeleccionadoPMO.value = data.data?.id_edp || idEdp || null
      modalCaratulaEDPAbiertoPMO.value = true
    } else {
      alert('No se pudo cargar el resumen del EDP: ' + (data?.message || 'Error desconocido'))
    }
  } catch (err) {
    console.error('Error al abrir Carátula EDP:', err)
    alert('Error al obtener datos del EDP: ' + (err.response?.data?.message || err.message))
  } finally {
    cargandoCaratulaPMO.value = false
  }
}

const contabilidadRefreshKey = ref(0)

const onEdpActualizadoPMO = async () => {
  contabilidadRefreshKey.value += 1
  await Promise.allSettled([cargarPendientesAnalista(), cargarProyectos()])
  const idProyRef = edpDataPMO.value?.proyecto?.id_proyecto || edpDataPMO.value?.id_proyecto
  const idEdpRef = edpDataPMO.value?.id_edp || edpDataPMO.value?.edp_activo?.id_edp || idEdpSeleccionadoPMO.value
  if (idProyRef) {
    try {
      const { data } = await apiAxios.get(`/operaciones/report/edp/resumen/${idProyRef}${idEdpRef ? `?id_edp=${idEdpRef}` : ''}`)
      if (data?.success) {
        edpDataPMO.value = data.data
        idEdpSeleccionadoPMO.value = data.data?.id_edp || idEdpRef || null
      }
    } catch (e) {
      console.error('Error al refrescar EDP en modal:', e)
    }
  }
}

const reportsFiltradosInbox = computed(() => {
  let list = datosAnalistaPMO.value.reports || []
  if (filtroEstadoReportInbox.value === 'pendientes') {
    list = list.filter(r => r.estado_reporte === 'PENDIENTE_VALIDACION')
  } else if (filtroEstadoReportInbox.value === 'validados') {
    list = list.filter(r => r.estado_reporte === 'VALIDADO_ANALISTA')
  } else if (filtroEstadoReportInbox.value === 'con_ajustes') {
    list = list.filter(r => r.ajustes_analista?.modificado)
  }

  if (filtroReportsPMO.value.trim()) {
    const q = filtroReportsPMO.value.toLowerCase()
    list = list.filter(r => 
      (r.codi_proyecto || '').toLowerCase().includes(q) ||
      (r.cliente_nombre || '').toLowerCase().includes(q) ||
      (r.obra_nombre || '').toLowerCase().includes(q) ||
      (r.operador_nombre || '').toLowerCase().includes(q) ||
      (r.equipo_patente || '').toLowerCase().includes(q)
    )
  }
  return list
})

const otsReportsColapsadasPMO = ref({})

const esOtReportAbiertaPMO = (idProyecto) => {
  return !otsReportsColapsadasPMO.value[idProyecto]
}

const toggleOtReportPMO = (idProyecto) => {
  otsReportsColapsadasPMO.value = {
    ...otsReportsColapsadasPMO.value,
    [idProyecto]: !otsReportsColapsadasPMO.value[idProyecto]
  }
}

const gruposReportsPorOT = computed(() => {
  const map = new Map()
  for (const r of reportsFiltradosInbox.value) {
    const idPry = Number(r.id_proyecto || 0)
    if (!map.has(idPry)) {
      map.set(idPry, {
        id_proyecto: idPry,
        codi_proyecto: r.codi_proyecto || `OT-${idPry}`,
        cliente_nombre: r.cliente_nombre || 'Cliente Mandante',
        obra_nombre: r.obra_nombre || r.nombre_proyecto || 'Faena',
        reports: []
      })
    }
    map.get(idPry).reports.push(r)
  }

  const grupos = Array.from(map.values()).map(g => {
    g.reports.sort((a, b) => {
      const fa = String(a.fecha_reporte_fmt || a.fecha_reporte || '').slice(0, 10)
      const fb = String(b.fecha_reporte_fmt || b.fecha_reporte || '').slice(0, 10)
      if (fa !== fb) return fa.localeCompare(fb)
      return Number(a.dia_correlativo || 0) - Number(b.dia_correlativo || 0)
    })
    const pendientesCount = g.reports.filter(r => r.estado_reporte === 'PENDIENTE_VALIDACION').length
    const validadosCount = g.reports.length - pendientesCount
    const totalHorasFacturables = Math.round(g.reports.reduce((acc, r) => acc + Number(r.horas_facturables || 0), 0) * 10) / 10
    const totalHorasOperadas = Math.round(g.reports.reduce((acc, r) => acc + Number(r.horas_operadas || 0), 0) * 10) / 10
    const primeraFecha = g.reports[0]?.fecha_reporte
    const ultimaFecha = g.reports[g.reports.length - 1]?.fecha_reporte
    const fIniLabel = formatFecha(primeraFecha)
    const fFinLabel = formatFecha(ultimaFecha)
    const rangoFechasLabel = fIniLabel === fFinLabel ? fIniLabel : `${fIniLabel} al ${fFinLabel}`
    const maxFechaIso = String(ultimaFecha || '').slice(0, 10)

    return {
      ...g,
      pendientesCount,
      validadosCount,
      totalHorasFacturables,
      totalHorasOperadas,
      rangoFechasLabel,
      maxFechaIso
    }
  })

  return grupos.sort((a, b) => {
    if (a.pendientesCount > 0 && b.pendientesCount === 0) return -1
    if (a.pendientesCount === 0 && b.pendientesCount > 0) return 1
    if (b.maxFechaIso !== a.maxFechaIso) return b.maxFechaIso.localeCompare(a.maxFechaIso)
    return b.id_proyecto - a.id_proyecto
  })
})

const todasOtsReportsAbiertas = computed(() => {
  if (gruposReportsPorOT.value.length === 0) return false
  return gruposReportsPorOT.value.every(g => esOtReportAbiertaPMO(g.id_proyecto))
})

const toggleTodasOtsReportsPMO = () => {
  const colapsar = todasOtsReportsAbiertas.value
  const next = { ...otsReportsColapsadasPMO.value }
  gruposReportsPorOT.value.forEach(g => {
    next[g.id_proyecto] = colapsar
  })
  otsReportsColapsadasPMO.value = next
}

const otsFiltradasPMO = computed(() => {
  let list = datosAnalistaPMO.value.ots_liquidacion || []
  if (filtroItsPMO.value.trim()) {
    const q = filtroItsPMO.value.toLowerCase()
    list = list.filter(o => 
      (o.codi_proyecto || '').toLowerCase().includes(q) ||
      (o.cliente_nombre || '').toLowerCase().includes(q) ||
      (o.obra_nombre || '').toLowerCase().includes(q) ||
      (o.folio_its || '').toLowerCase().includes(q)
    )
  }
  return list
})

const formatMoneda = (val) => {
  return '$' + Math.round(Number(val) || 0).toLocaleString('es-CL')
}

const getEstadoSemaforoEdp = (o) => {
  if (!o) return 'PENDIENTE_EMITIR'
  if (o.factura_numero || Number(o.id_proyecto_estado) === 7) return 'FACTURADO'
  if (o.habilitado_facturar) return 'LISTO_FACTURAR'
  if (o.edp_flujo_v1?.estado === 'OBSERVADO_CONTABILIDAD') return 'OBSERVADO'
  if (o.requiere_oc_hes && !o.tiene_oc && o.edp_flujo_v1?.firma_1_analista) return 'ESPERANDO_OC'
  return 'PENDIENTE_EMITIR'
}

const opcionesClientesEdpPMO = computed(() => {
  const set = new Set()
  ;(datosAnalistaPMO.value.ots_liquidacion || []).forEach(o => {
    if (o.cliente_nombre) set.add(o.cliente_nombre)
  })
  return Array.from(set).sort()
})

const limpiarFiltrosEdpPMO = () => {
  busquedaEdpPMO.value = ''
  filtroClienteEdpPMO.value = ''
  filtroEstadoEdpPMO.value = 'TODOS'
}

const pipelineEdpFiltradas = computed(() => {
  let list = datosAnalistaPMO.value.ots_liquidacion || []
  const q = busquedaEdpPMO.value.trim().toLowerCase()
  if (q) {
    list = list.filter(o =>
      (o.codi_proyecto || '').toLowerCase().includes(q) ||
      (o.cliente_nombre || '').toLowerCase().includes(q) ||
      (o.obra_nombre || '').toLowerCase().includes(q) ||
      (o.nombre_proyecto || '').toLowerCase().includes(q) ||
      (o.folio_its || '').toLowerCase().includes(q) ||
      (o.numero_oc_principal || '').toLowerCase().includes(q) ||
      String(o.factura_numero || '').toLowerCase().includes(q)
    )
  }
  if (filtroClienteEdpPMO.value) {
    list = list.filter(o => o.cliente_nombre === filtroClienteEdpPMO.value)
  }
  if (filtroEstadoEdpPMO.value !== 'TODOS') {
    list = list.filter(o => getEstadoSemaforoEdp(o) === filtroEstadoEdpPMO.value)
  }
  return list
})

const getEstadoItsBadge = (estado) => {
  if (!estado) return { label: 'Sin ITS Creado', classes: 'bg-slate-700/40 text-slate-400 border-slate-600/40' }
  switch (estado) {
    case 'BORRADOR':
      return { label: 'Paso 1: Elaboración Analista', classes: 'bg-amber-500/20 text-amber-300 border-amber-500/40' }
    case 'EN_REVISION_OPERACIONES':
      return { label: 'Paso 2: V°B° Operaciones', classes: 'bg-purple-500/20 text-purple-300 border-purple-500/40 animate-pulse' }
    case 'EN_REVISION_CONTABILIDAD':
      return { label: 'Paso 3: Recep. Contabilidad', classes: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40 animate-pulse' }
    case 'CONCLUIDO':
      return { label: '✓ Concluido / EDP Liberado', classes: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40 font-bold' }
    default:
      return { label: estado, classes: 'bg-slate-700/40 text-slate-400 border-slate-600/40' }
  }
}

watch(() => activeView.value, (newView) => {
  if (newView === 'pmo' || newView === 'gantt') {
    cargarPendientesAnalista()
  }
})

// -------------------------------------------------------------
// LÓGICA DE FILTRADO REACTIVO OMNIBOX KANBAN (SPEC 16 - SEC 11)
// -------------------------------------------------------------
const getNombreVendedor = (p) => {
  if (!p) return null
  const idUser = Number(p.id_usuario_creacion || p.id_user_creacion)
  if (idUser && mapaUsuarios.value.has(idUser)) {
    return mapaUsuarios.value.get(idUser)
  }
  const crm = p.json_field?.crm_v1 || {}
  if (crm.vendedor_nombre) return crm.vendedor_nombre
  if (crm.vendedor) return crm.vendedor
  if (crm.usuario_creacion) return crm.usuario_creacion
  if (p.creador_nombre) return p.creador_nombre
  return null
}

const mostrarModalReqInterno = ref(false)
const filtroTipoProyecto = ref('TODOS') // 'TODOS' | 'COMERCIALES' | 'INTERNOS'

const esProyectoInterno = (p) => {
  if (!p) return false
  return Boolean(
    p.es_interno === true ||
    p.json_field?.crm_v1?.es_requerimiento_interno === true ||
    p.json_field?.crm_v1?.es_interno === true ||
    String(p.codi_proyecto || '').toUpperCase().startsWith('INT-')
  )
}

const getOrigenInterno = (p) => {
  return p?.sucursal_origen || p?.json_field?.crm_v1?.sucursal_origen || p?.json_field?.ejecucion_v1?.sucursal_origen || 'Origen GSP'
}

const getDestinoInterno = (p) => {
  return p?.sucursal_destino || p?.json_field?.crm_v1?.sucursal_destino || p?.json_field?.ejecucion_v1?.sucursal_destino || p?.json_field?.crm_v1?.obra_nombre || 'Destino GSP'
}

const getEstadoVbGerencia = (p) => {
  if (!p || esProyectoInterno(p)) return null
  const rawEstado = (
    p.estado_vb_gerencia ||
    p.json_field?.crm_v1?.estado_vb_gerencia ||
    p.json_field?.crm_v1?.aprobacion_gerencia?.estado ||
    ''
  ).toUpperCase().trim()

  if (!rawEstado || rawEstado === 'NO_REQUERIDO') return null

  const obs = p.observacion_gerencia || p.json_field?.crm_v1?.aprobacion_gerencia?.observacion || ''

  if (rawEstado === 'APROBADO' || rawEstado === 'OK') {
    return {
      label: '🟢 V°B° Omar OK',
      classes: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
      tooltip: obs ? `Aprobado por Gerencia: ${obs}` : 'Aprobado por Gerencia (Omar)'
    }
  }
  if (rawEstado === 'APROBADO_CON_OBS' || rawEstado === 'OBSERVADO') {
    return {
      label: '🟡 V°B° Omar c/Obs',
      classes: 'bg-amber-500/25 text-amber-200 border-amber-400/50',
      tooltip: obs ? `Observación de Omar: ${obs}` : 'Aprobado con observaciones por Gerencia'
    }
  }
  if (rawEstado === 'RECHAZADO') {
    return {
      label: '🔴 Rechazado Gerencia',
      classes: 'bg-red-500/20 text-red-300 border-red-500/40',
      tooltip: obs ? `Motivo rechazo Omar: ${obs}` : 'Rechazado por Gerencia'
    }
  }
  return {
    label: '⏳ V°B° Omar Pendiente',
    classes: 'bg-amber-500/15 text-amber-300 border-amber-500/35 animate-pulse',
    tooltip: 'Pendiente de visación móvil de Gerencia (Omar)'
  }
}

const onReqInternoCreado = async () => {
  await cargarProyectos()
}

const coincideBusqueda = (p, query) => {
  if (filtroTipoProyecto.value === 'INTERNOS' && !esProyectoInterno(p)) return false
  if (filtroTipoProyecto.value === 'COMERCIALES' && esProyectoInterno(p)) return false

  if (!query) return true
  const q = query.trim().toLowerCase()
  
  const cod = (p.codi_proyecto || '').toLowerCase()
  const idPry = String(p.id_proyecto || '')
  const codMaestro = (p.codigo_maestro || '').toLowerCase()
  const nLic = (p.json_field?.crm_v1?.n_licitacion || '').toLowerCase()
  
  const clt = (p.nombre_cliente || '').toLowerCase()
  const contacto = (p.json_field?.crm_v1?.contacto_nombre || '').toLowerCase()
  
  const vendedor = (getNombreVendedor(p) || '').toLowerCase()
  
  const proy = (p.nombre_proyecto || '').toLowerCase()
  const obra = (p.json_field?.crm_v1?.obra_nombre || '').toLowerCase()
  const ciudad = (p.json_field?.crm_v1?.obra_ciudad || '').toLowerCase()
  const orig = (getOrigenInterno(p) || '').toLowerCase()
  const dest = (getDestinoInterno(p) || '').toLowerCase()
  
  const patentesRel = Array.isArray(p.equipos_asignados)
    ? p.equipos_asignados.map(e => `${e?.patente || ''} ${e?.modelo || ''} ${e?.marca || ''}`).join(' ').toLowerCase()
    : ''
  const personasRel = Array.isArray(p.personas_asignadas)
    ? p.personas_asignadas.map(per => per?.nombre_completo || '').join(' ').toLowerCase()
    : ''
  const grua = [patentesRel, p.json_field?.ejecucion_v1?.patente_grua].filter(Boolean).join(' ').toLowerCase()
  const operador = [personasRel, p.json_field?.ejecucion_v1?.operador_nombre].filter(Boolean).join(' ').toLowerCase()

  return cod.includes(q) || idPry.includes(q) || codMaestro.includes(q) || nLic.includes(q) ||
         clt.includes(q) || contacto.includes(q) ||
         vendedor.includes(q) ||
         proy.includes(q) || obra.includes(q) || ciudad.includes(q) ||
         orig.includes(q) || dest.includes(q) ||
         grua.includes(q) || operador.includes(q)
}

const preventaFiltrados       = computed(() => preventa.value.filter(p => coincideBusqueda(p, busquedaKanban.value)))
const verificacionFiltrados   = computed(() => verificacion.value.filter(p => coincideBusqueda(p, busquedaKanban.value)))
const asignadosFiltrados      = computed(() => asignados.value.filter(p => coincideBusqueda(p, busquedaKanban.value)))
const desplazamientoFiltrados = computed(() => desplazamiento.value.filter(p => coincideBusqueda(p, busquedaKanban.value)))
const maniobraFiltrados       = computed(() => maniobra.value.filter(p => coincideBusqueda(p, busquedaKanban.value)))
const completadosFiltrados    = computed(() => completados.value.filter(p => coincideBusqueda(p, busquedaKanban.value)))

const totalCoincidenciasKanban = computed(() => {
  return preventaFiltrados.value.length +
         verificacionFiltrados.value.length +
         asignadosFiltrados.value.length +
         desplazamientoFiltrados.value.length +
         maniobraFiltrados.value.length +
         completadosFiltrados.value.length
})

// -------------------------------------------------------------
// LÓGICA DE LA MATRIZ PMO DE CONTROL DE GESTIÓN & EXCEPCIONES
// -------------------------------------------------------------
const filtroPMO = ref('')

const proyectosActivosPMO = computed(() => {
  return todosLosProyectos.value.filter(p => {
    if (Boolean(p.archivado_biblioteca)) return false
    const st = Number(p.id_proyecto_estado)
    return st < 99 && st !== 6 && st > 0
  })
})

const onProyectoArchivado = async () => {
  await Promise.allSettled([cargarProyectos(), cargarPendientesAnalista()])
}

const proyectosFiltradosPMO = computed(() => {
  const query = (filtroPMO.value || '').trim().toLowerCase()
  if (!query) return proyectosActivosPMO.value

  return proyectosActivosPMO.value.filter(p => {
    const cod = (p.codi_proyecto || '').toLowerCase()
    const clt = (p.nombre_cliente || '').toLowerCase()
    const proy = (p.nombre_proyecto || '').toLowerCase()
    const patentesRel = Array.isArray(p.equipos_asignados)
      ? p.equipos_asignados.map(e => `${e?.patente || ''} ${e?.modelo || ''}`).join(' ').toLowerCase()
      : ''
    const personasRel = Array.isArray(p.personas_asignadas)
      ? p.personas_asignadas.map(per => per?.nombre_completo || '').join(' ').toLowerCase()
      : ''
    const eq = [patentesRel, p.json_field?.ejecucion_v1?.patente_grua].filter(Boolean).join(' ').toLowerCase()
    return cod.includes(query) || clt.includes(query) || proy.includes(query) || eq.includes(query) || personasRel.includes(query)
  })
})

const getFechaInicioProyecto = (p) => {
  if (!p) return null
  const estado = Number(p.id_proyecto_estado || 0)
  if (estado >= 5 && Array.isArray(p.equipos_asignados) && p.equipos_asignados.length > 0) {
    const fechasRel = p.equipos_asignados
      .map(e => toLocalIsoDate(e?.fecha_plan_ini))
      .filter(Boolean)
      .sort()
    if (fechasRel.length > 0) return fechasRel[0]
  }
  const crm = p.json_field?.crm_v1 || {}
  const lineaConIni =
    (Array.isArray(crm.lineas_operativas_vigentes) ? crm.lineas_operativas_vigentes.find(l => l?.fecha_plan_ini) : null) ||
    (Array.isArray(crm.lineas_servicio) ? crm.lineas_servicio.find(l => l?.fecha_plan_ini) : null)
  return p.fecha_plan_ini ||
         crm.fecha_hora_inicio ||
         crm.fecha_tentativa ||
         lineaConIni?.fecha_plan_ini ||
         p.json_field?.ejecucion_v1?.fecha_salida_plan ||
         null
}

const getFechaFinProyecto = (p) => {
  if (!p) return null
  const estado = Number(p.id_proyecto_estado || 0)
  if (estado >= 5 && Array.isArray(p.equipos_asignados) && p.equipos_asignados.length > 0) {
    const fechasRelFin = p.equipos_asignados
      .map(e => toLocalIsoDate(e?.fecha_plan_fin || e?.fecha_plan_ini))
      .filter(Boolean)
      .sort()
    if (fechasRelFin.length > 0) return fechasRelFin[fechasRelFin.length - 1]
  }
  const crm = p.json_field?.crm_v1 || {}
  const lineaConFin =
    (Array.isArray(crm.lineas_operativas_vigentes) ? crm.lineas_operativas_vigentes.find(l => l?.fecha_plan_fin || l?.fecha_plan_ini) : null) ||
    (Array.isArray(crm.lineas_servicio) ? crm.lineas_servicio.find(l => l?.fecha_plan_fin || l?.fecha_plan_ini) : null)
  return p.fecha_plan_fin ||
         crm.fecha_hora_termino ||
         lineaConFin?.fecha_plan_fin ||
         lineaConFin?.fecha_plan_ini ||
         p.json_field?.ejecucion_v1?.fecha_fin_plan ||
         null
}

const getHitoOC = (p) => {
  const crm = p.json_field?.crm_v1 || {}
  const reqOC = crm.requiere_oc_hes === true || crm.requiere_oc === true
  const nroOC = crm.orden_compra || crm.nro_oc || crm.ordenes_compra?.[0]?.nro_oc || crm.ordenes_compra?.[0]?.numero_oc
  const liq = getLiquidacionProyecto(p.id_proyecto)
  const repList = getReportsProyecto(p.id_proyecto)
  const st = Number(p.id_proyecto_estado)

  if (nroOC) {
    return { status: 'OK', label: `OC ${nroOC}`, tooltip: `OC Mandante Registrada: ${nroOC}` }
  }

  // Si la faena ya concluyó y está en liquidación / facturación:
  // Aplica protocolo "Cliente Sin OC (Asumir EDP)" de GSP
  if (liq?.estado_its === 'CONCLUIDO' || st >= 6 || esFinalizadoOperacional(p) || repList.length > 0) {
    if (!reqOC) {
      return { status: 'OK', label: 'No Requerida', tooltip: 'Mandante no exige OC formal previa' }
    }
    return { 
      status: 'ASUME_EDP', 
      label: 'Asumir EDP (S/OC)', 
      tooltip: 'Servicio concluido sin OC formal. Habilitado para facturación bajo glosa comercial "Asume EDP" o adjuntar OC tardía.' 
    }
  }

  if (!reqOC) {
    return { status: 'NONE', label: 'No Requerida', tooltip: 'El mandante no exige OC/HES previa' }
  }

  const fechaIni = getFechaInicioProyecto(p) ? new Date(getFechaInicioProyecto(p)) : null
  const ahora = new Date()
  const horasFaltantes = fechaIni ? (fechaIni - ahora) / (1000 * 60 * 60) : 999

  if (st >= 5 || horasFaltantes <= 48) {
    return { 
      status: 'CRITICAL', 
      label: 'Falta OC', 
      tooltip: '¡Alerta! Servicio a menos de 48h sin OC Mandante cargada.' 
    }
  }
  return { status: 'PENDING', label: 'Pendiente', tooltip: 'Esperando OC de mandante' }
}

const getHitoValidacion = (p) => {
  const st = Number(p.id_proyecto_estado)
  const ej = p.json_field?.ejecucion_v1 || {}
  const liq = getLiquidacionProyecto(p.id_proyecto)
  const repList = getReportsProyecto(p.id_proyecto)

  if (st >= 4 || ej.validacion_completada || liq?.estado_its === 'CONCLUIDO' || repList.length > 0) {
    return { status: 'OK' }
  }
  if (st === 3) {
    return { status: 'PENDING' }
  }
  return { status: 'PREVENTA' }
}

const getHitoAsignacion = (p) => {
  const st = Number(p.id_proyecto_estado)
  const ej = p.json_field?.ejecucion_v1 || {}
  const crm = p.json_field?.crm_v1 || {}
  const liq = getLiquidacionProyecto(p.id_proyecto)
  const repList = getReportsProyecto(p.id_proyecto)

  // 1. Priorizar SSOT relacional (equipos_asignados / personas_asignadas) y reportes reales en faena
  const relEquipos = Array.isArray(p.equipos_asignados)
    ? p.equipos_asignados.filter(e => e && (e.patente || e.id_equipo || e.modelo))
    : []
  const patentesRel = []
  if (relEquipos.length > 0) {
    const ordenadoEq = [...relEquipos].sort((a, b) => {
      const aP = (a.seccion_asignacion === 'PRINCIPAL' || a.genera_report_diario) ? 0 : 1
      const bP = (b.seccion_asignacion === 'PRINCIPAL' || b.genera_report_diario) ? 0 : 1
      return aP - bP
    })
    ordenadoEq.forEach(e => {
      const pat = e.patente || (e.id_equipo && flotaEquiposMaster.value.find(m => Number(m.id_equipo) === Number(e.id_equipo))?.patente) || e.modelo
      if (pat && !patentesRel.includes(pat)) patentesRel.push(pat)
    })
  }

  const relPersonas = Array.isArray(p.personas_asignadas)
    ? p.personas_asignadas.filter(per => per && (per.nombre_completo || per.id_user))
    : []
  const nombresRel = []
  if (relPersonas.length > 0) {
    const ordenadoPer = [...relPersonas].sort((a, b) => {
      const score = (per) => {
        const r = String(per.rol_asignado || '').toLowerCase()
        if (/operador|chofer|conductor/.test(r)) return 0
        if (/rigger/.test(r)) return 1
        return 2
      }
      return score(a) - score(b)
    })
    ordenadoPer.forEach(per => {
      const nom = per.nombre_completo || (per.id_user && mapaUsuarios.value.has(Number(per.id_user)) ? mapaUsuarios.value.get(Number(per.id_user)) : null)
      if (nom && !nombresRel.includes(nom)) nombresRel.push(nom)
    })
  }

  let grua = patentesRel.length > 0 ? patentesRel.join(' · ') : (repList[0]?.equipo_patente || null)
  let operador = nombresRel.length > 0 ? nombresRel.join(' · ') : (repList[0]?.operador_nombre || null)

  // 2. Si no viene en reports, buscar por id_equipo en flota master
  if (!grua) {
    const idEq = ej.equipo_id || crm.lineas_servicio?.[0]?.equipo_asignado_id || ej.recursos_asignados?.equipos?.[0]?.id_equipo || ej.recursos_asignados?.equipos?.[0]?.id
    if (idEq && flotaEquiposMaster.value.length > 0) {
      const eq = flotaEquiposMaster.value.find(e => Number(e.id_equipo) === Number(idEq))
      if (eq) grua = eq.patente || eq.nombre_equipo
    }
  }
  if (!grua) {
    grua = ej.patente_grua || crm.lineas_servicio?.find(l => l.patente)?.patente || null
  }

  // 3. Obtener operador desde catalogo de usuarios o tripulacion
  if (!operador) {
    const idOp = ej.operador_id || crm.lineas_servicio?.[0]?.operador_asignado_id || ej.tripulacion_asignada?.[0]?.id_user
    if (idOp && mapaUsuarios.value.has(Number(idOp))) {
      operador = mapaUsuarios.value.get(Number(idOp))
    } else {
      operador = ej.operador_nombre || ej.recursos_asignados?.personas?.[0]?.nombre_persona || null
    }
  }

  // 4. Si el servicio ya operó en faena (tiene reports validados o ITS concluido)
  if (liq?.estado_its === 'CONCLUIDO' || st >= 6 || esFinalizadoOperacional(p) || repList.length > 0) {
    return {
      status: 'OK',
      equipo: grua || 'Equipo Operativo',
      operador: operador || 'Operador en Faena'
    }
  }

  if (st >= 4 && (grua || operador)) {
    return { status: 'OK', equipo: grua || 'Asignado', operador: operador || 'Operador Asignado' }
  }

  return { status: 'PENDING', equipo: 'S/P', operador: 'Sin Asignar' }
}

const getHitoAcreditacion = (p) => {
  const crm = p.json_field?.crm_v1 || {}
  const liq = getLiquidacionProyecto(p.id_proyecto)
  const repList = getReportsProyecto(p.id_proyecto)
  const st = Number(p.id_proyecto_estado)

  // 1. Si el cliente NO exige acreditación
  if (crm.requiere_acreditacion === false) {
    return { label: 'No Requerida', classes: 'text-slate-500', tooltip: 'El mandante no exige dossier de acreditación' }
  }

  const pct = calcularPorcentajeAcreditacion(p)
  if (pct === 100) {
    return { label: '100% OK', classes: 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-bold', tooltip: 'Dossier Acreditado 100%' }
  }

  // 2. Si el servicio ya se ejecutó en terreno o concluyó:
  // El control de portería ya fue superado; no debe generar alarma crítica de detención.
  if (liq?.estado_its === 'CONCLUIDO' || st >= 6 || esFinalizadoOperacional(p) || repList.length > 0) {
    return { 
      label: `Superada (${pct}%)`, 
      classes: 'bg-white/5 text-slate-400 border border-white/10 font-mono', 
      tooltip: `Faena ejecutada en terreno. Acceso de portería superado históricamente (${pct}% documental registrado).` 
    }
  }

  // 3. En preparación con salida pendiente
  if (st >= 5) {
    return { 
      label: `${pct}% Crítico`, 
      classes: 'bg-red-500/15 text-red-400 border border-red-500/30 animate-pulse font-bold', 
      tooltip: `Acreditación incompleta (${pct}%) para equipo en patio/faena` 
    }
  }
  if (st >= 3) {
    return { label: `${pct}% En Proceso`, classes: 'bg-amber-500/10 text-amber-400 border border-amber-500/20', tooltip: 'Acreditación en curso' }
  }
  return { label: 'Preventa', classes: 'bg-white/5 text-slate-500 border border-white/5', tooltip: 'No iniciada aún' }
}

const getHitoSalidaPatio = (p) => {
  const st = Number(p.id_proyecto_estado)
  const ej = p.json_field?.ejecucion_v1 || {}
  const liq = getLiquidacionProyecto(p.id_proyecto)
  const repList = getReportsProyecto(p.id_proyecto)

  // 1. Si la faena ya concluyó o tiene reports en terreno
  if (liq?.estado_its === 'CONCLUIDO' || st >= 6 || esFinalizadoOperacional(p) || repList.length > 0) {
    return { 
      label: '✓ Completado', 
      classes: 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-bold', 
      tooltip: 'Salida de patio ejecutada y faena en terreno completada' 
    }
  }

  const viajeIniciado = ej.viaje_iniciado || ej.subtab_activa === 'reports' || ej.subtab_activa === 'despacho'
  if (st >= 6 || viajeIniciado) {
    return { label: 'En Ruta / Obra', classes: 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-bold', tooltip: 'Convoy en trayecto o faena activa' }
  }

  if (st === 5) {
    const ahora = new Date()
    const iniPlan = getFechaInicioProyecto(p) ? new Date(getFechaInicioProyecto(p)) : null
    if (iniPlan && ahora > iniPlan) {
      const desfaseHoras = Math.round((ahora - iniPlan) / (1000 * 60 * 60))
      return { 
        label: `Retraso (+${desfaseHoras}h)`, 
        classes: 'bg-red-500/15 text-red-400 border border-red-500/30 animate-pulse font-bold', 
        tooltip: `Hora programada superada hace ${desfaseHoras} horas sin salida registrada` 
      }
    }
    return { label: 'En Preparación', classes: 'bg-cyan-500/10 text-cyan-400 border border-cyan-500/20', tooltip: 'Preparación de patio y checklist' }
  }

  return { label: 'Programado', classes: 'bg-white/5 text-slate-500 border border-white/5', tooltip: 'Esperando fecha de inicio' }
}

const getLiquidacionProyecto = (idProyecto) => {
  if (!idProyecto || !datosAnalistaPMO.value?.ots_liquidacion) return null
  return datosAnalistaPMO.value.ots_liquidacion.find(o => Number(o.id_proyecto) === Number(idProyecto))
}

const getBadgeEdpEnEjecucion = (p) => {
  if (!p) return null
  const liq = getLiquidacionProyecto(p.id_proyecto)
  const cantEdps = Number(p.cantidad_edps || p.edps_count || liq?.cantidad_edps || 0)
  const estFin = String(p.estado_financiero || liq?.estado_financiero || '').toUpperCase()
  const edpEst = String(p.edp_estado || p.estado_edp || liq?.estado_edp || '').toUpperCase()
  const tipoEmision = String(p.edp_tipo_emision || liq?.tipo_emision || '').toUpperCase()
  const tieneEdp = Boolean(
    p.tiene_edp ||
    cantEdps > 0 ||
    edpEst ||
    liq?.id_edp ||
    ['FACTURADO_CONFORME', 'DEVENGADO_PENDIENTE_FACTURA', 'FACTURACION_PARCIAL', 'PARCIAL'].includes(estFin)
  )
  if (!tieneEdp) return null

  if (estFin === 'FACTURADO_CONFORME' || edpEst === 'FACTURADO_CONFORME') {
    return {
      label: cantEdps > 1 ? `EDP Facturado (${cantEdps})` : 'En Facturación Mensual',
      classes: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
      tooltip: 'OT activa en faena con Estado de Pago emitido/facturado parcialmente'
    }
  }
  if (tipoEmision === 'CIERRE_MENSUAL') {
    return {
      label: 'En Facturación Mensual',
      classes: 'bg-teal-500/15 text-teal-300 border-teal-500/30',
      tooltip: 'OT activa en faena con corte de facturación mensual en curso'
    }
  }
  return {
    label: cantEdps > 1 ? `EDP Parcial (${cantEdps})` : 'EDP Parcial',
    classes: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
    tooltip: 'OT activa en faena con Estado de Pago parcial emitido'
  }
}

const getReportsProyecto = (idProyecto) => {
  if (!idProyecto || !datosAnalistaPMO.value?.reports) return []
  return datosAnalistaPMO.value.reports.filter(r => Number(r.id_proyecto) === Number(idProyecto))
}

const getHitoReport = (p) => {
  const st = Number(p.id_proyecto_estado)
  const ej = p.json_field?.ejecucion_v1 || {}
  const liq = getLiquidacionProyecto(p.id_proyecto)
  const repList = getReportsProyecto(p.id_proyecto)
  const reportsCount = repList.length > 0 ? repList.length : (ej.reports?.length || ej.dossier_documentos?.filter(d => d.tipo_documento === 'REPORT_DIARIO')?.length || 0)
  
  if (st >= 6 || esFinalizadoOperacional(p) || liq?.estado_its === 'CONCLUIDO') {
    return { 
      label: `Concluido (${reportsCount || 3})`, 
      classes: 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-bold', 
      tooltip: 'Reports 100% validados e ITS Concluido' 
    }
  }

  if (liq?.id_its) {
    return { 
      label: `ITS ${liq.folio_its ? 'Generado' : 'en Proceso'}`, 
      classes: 'bg-amber-500/15 text-amber-300 border border-amber-500/30 font-bold', 
      tooltip: 'Reports liquidados en proceso de ITS' 
    }
  }

  const pendientes = repList.filter(r => r.estado_reporte === 'PENDIENTE_VALIDACION').length
  const validados = repList.filter(r => r.estado_reporte === 'VALIDADO_ANALISTA').length

  if (validados > 0 && pendientes === 0) {
    return {
      label: `✓ Validados (${validados})`,
      classes: 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-bold',
      tooltip: `${validados} reports auditados y validados conformes`
    }
  }

  if (pendientes > 0) {
    return {
      label: `Auditar (${pendientes})`,
      classes: 'bg-amber-500/15 text-amber-400 border border-amber-500/30 animate-pulse font-bold',
      tooltip: `${pendientes} reports pendientes de validación por Analista`
    }
  }

  if (st >= 6 || st === 5) {
    const horaActual = new Date().getHours()
    if (horaActual >= 19 && reportsCount === 0) {
      return { 
        label: 'Hoy Pendiente', 
        classes: 'bg-amber-500/15 text-amber-400 border border-amber-500/30 animate-pulse', 
        tooltip: 'Son más de las 19:00 hrs y no se ha transmitido el Report Diario de hoy' 
      }
    }
    if (reportsCount > 0) {
      return { label: `Al Día (${reportsCount})`, classes: 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20', tooltip: `${reportsCount} reports transmitidos` }
    }
    return { label: 'En Faena', classes: 'bg-purple-500/10 text-purple-400 border border-purple-500/20', tooltip: 'Faena activa' }
  }
  return { label: '—', classes: 'text-slate-600', tooltip: 'No aplica aún' }
}

const getHitoFacturacion = (p) => {
  const st = Number(p.id_proyecto_estado)
  const crm = p.json_field?.crm_v1 || {}
  const fact = p.json_field?.facturacion_v1 || {}
  const dte = fact.nro_dte || crm.dte || fact.folio_factura
  const liq = getLiquidacionProyecto(p.id_proyecto)

  if (dte || p.estado_financiero === 'FACTURADO_CONFORME') {
    return { label: dte ? `DTE #${dte}` : 'Facturado Conforme', classes: 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-bold' }
  }
  if (liq?.estado_its === 'CONCLUIDO' || p.estado_financiero === 'DEVENGADO_PENDIENTE_FACTURA' || p.estado_its === 'CONCLUIDO') {
    return { label: '🔓 EDP Liberado', classes: 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-bold shadow-sm' }
  }
  if (st >= 6 || esFinalizadoOperacional(p)) {
    return { label: 'Pend. Facturar', classes: 'bg-purple-500/15 text-purple-400 border border-purple-500/30 animate-pulse font-bold' }
  }
  if (liq?.id_its || p.id_its) {
    return { label: 'Firmas ITS', classes: 'bg-amber-500/15 text-amber-300 border border-amber-500/30' }
  }
  return { label: 'En Curso', classes: 'text-slate-600' }
}

const getAvanceNegocio = (p) => {
  let puntos = 0
  const totalPuntos = 7

  // Hito 1: OC Mandante
  const oc = getHitoOC(p)
  if (oc.status === 'OK' || oc.status === 'NONE') puntos += 1
  else if (oc.status === 'ASUME_EDP') puntos += 0.85
  else if (oc.status === 'PENDING') puntos += 0.5

  // Hito 2: Validación Operacional
  const val = getHitoValidacion(p)
  if (val.status === 'OK') puntos += 1

  // Hito 3: Asignación
  const asig = getHitoAsignacion(p)
  if (asig.status === 'OK') puntos += 1

  // Hito 4: Acreditación
  const acr = getHitoAcreditacion(p)
  if (acr.label.includes('No Requerida') || acr.label.includes('100%') || acr.label.includes('Superada')) {
    puntos += 1
  } else {
    const pctAcr = calcularPorcentajeAcreditacion(p)
    if (pctAcr > 0) puntos += (pctAcr / 100)
  }

  // Hito 5: Salida Patio
  const sal = getHitoSalidaPatio(p)
  if (sal.label.includes('Ruta') || sal.label.includes('Faena') || sal.label.includes('Completado') || Number(p.id_proyecto_estado) >= 6) {
    puntos += 1
  } else if (sal.label.includes('Preparación')) {
    puntos += 0.5
  }

  // Hito 6: Reports / Cierre Operativo
  const rep = getHitoReport(p)
  const liq = getLiquidacionProyecto(p.id_proyecto)
  if (liq?.estado_its === 'CONCLUIDO' || Number(p.id_proyecto_estado) >= 6 || esFinalizadoOperacional(p) || rep.label.includes('Concluido')) {
    puntos += 1
  } else if (rep.label.includes('Validados') || rep.label.includes('Al Día')) {
    puntos += 0.8
  } else if (rep.label.includes('Faena') || rep.label.includes('Auditar')) {
    puntos += 0.4
  }

  // Hito 7: Facturación & EDP
  const fact = getHitoFacturacion(p)
  if (fact.label.includes('DTE')) {
    puntos += 1
  } else if (liq?.estado_its === 'CONCLUIDO' || fact.label.includes('EDP Liberado')) {
    puntos += 0.85
  } else if (liq?.id_its) {
    puntos += 0.4
  }

  const porcentaje = Math.min(100, Math.round((puntos / totalPuntos) * 100))

  let etapa = 'Planificación'
  let colorBarra = 'bg-slate-500'
  let colorTexto = 'text-slate-400'

  if (porcentaje >= 100) {
    etapa = 'Facturado / Fin'
    colorBarra = 'bg-emerald-500'
    colorTexto = 'text-emerald-300'
  } else if (porcentaje >= 80) {
    etapa = 'Listo Facturar'
    colorBarra = 'bg-gradient-to-r from-blue-500 to-emerald-400'
    colorTexto = 'text-emerald-400'
  } else if (porcentaje >= 60) {
    etapa = 'Operación Faena'
    colorBarra = 'bg-blue-500'
    colorTexto = 'text-blue-400'
  } else if (porcentaje >= 40) {
    etapa = 'Acreditación/Patio'
    colorBarra = 'bg-cyan-500'
    colorTexto = 'text-cyan-400'
  } else if (porcentaje >= 20) {
    etapa = 'Validación Op.'
    colorBarra = 'bg-amber-500'
    colorTexto = 'text-amber-400'
  }

  return {
    porcentaje,
    etapa,
    colorBarra,
    colorTexto
  }
}

const getSubTabSugeridaPMO = (p) => {
  if (esFinalizadoOperacional(p)) return 'liquidacion'
  const st = Number(p.id_proyecto_estado)
  if (st <= 2) return 'comercial'
  if (st === 3) return 'validacion'
  if (st === 4) return 'asignacion'
  if (st === 5) return 'preparacion_salida'
  return 'reports'
}

// Métricas de KPIs PMO
const alertasCriticasTotales = computed(() => {
  return proyectosActivosPMO.value.filter(p => {
    const oc = getHitoOC(p).status === 'CRITICAL'
    const salida = getHitoSalidaPatio(p).label.includes('Retraso')
    const acr = getHitoAcreditacion(p).label.includes('Crítico')
    return oc || salida || acr
  }).length
})

const otsSinOC = computed(() => {
  return proyectosActivosPMO.value.filter(p => {
    const oc = getHitoOC(p)
    return oc.status === 'CRITICAL' || oc.status === 'PENDING'
  }).length
})

const salidasRetrasadas = computed(() => {
  return proyectosActivosPMO.value.filter(p => {
    return getHitoSalidaPatio(p).label.includes('Retraso')
  }).length
})

const pendientesFacturacion = computed(() => {
  return todosLosProyectos.value.filter(p => {
    const esFin = esFinalizadoOperacional(p)
    const estaFacturado = p.estado_financiero === 'FACTURADO_CONFORME' || p.json_field?.facturacion_v1?.nro_dte || p.json_field?.crm_v1?.dte
    return esFin && !estaFacturado
  }).length
})

// -------------------------------------------------------------
// LÓGICA DE LA PERSPECTIVA TEMPORAL DE FLOTA (GANTT & PRODUCTIVIDAD)
// -------------------------------------------------------------
const rangoDiasGantt = ref(15)
const modoRangoCustomGantt = ref(false)
const filtroCategoriaGantt = ref('TODOS')
const busquedaGantt = ref('')
const ocultarSinMovimientoGantt = ref(true)

const formatDateIsoLocal = (d) => {
  const yyyy = d.getFullYear()
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  return `${yyyy}-${mm}-${dd}`
}

const calcularRangoInicialGantt = (diasTotal) => {
  const hoy = new Date()
  hoy.setHours(0, 0, 0, 0)
  const diasAtras = Math.min(6, Math.floor(diasTotal * 0.3))
  const ini = new Date(hoy)
  ini.setDate(hoy.getDate() - diasAtras)
  const fin = new Date(ini)
  fin.setDate(ini.getDate() + diasTotal - 1)
  return { desde: formatDateIsoLocal(ini), hasta: formatDateIsoLocal(fin) }
}

const rangoDefaultGantt = calcularRangoInicialGantt(15)
const fechaDesdeGantt = ref(rangoDefaultGantt.desde)
const fechaHastaGantt = ref(rangoDefaultGantt.hasta)

const seleccionarVentanaDiasGantt = (dias) => {
  rangoDiasGantt.value = dias
  modoRangoCustomGantt.value = false
  const r = calcularRangoInicialGantt(dias)
  fechaDesdeGantt.value = r.desde
  fechaHastaGantt.value = r.hasta
}

const onChangeFechasCustomGantt = () => {
  if (fechaDesdeGantt.value && fechaHastaGantt.value && fechaDesdeGantt.value > fechaHastaGantt.value) {
    const tmp = fechaDesdeGantt.value
    fechaDesdeGantt.value = fechaHastaGantt.value
    fechaHastaGantt.value = tmp
  }
  modoRangoCustomGantt.value = true
}

const diasGantt = computed(() => {
  const dias = []
  const hoy = new Date()
  hoy.setHours(0, 0, 0, 0)
  const diasSemanaNombres = ['DOM', 'LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB']

  let inicio = fechaDesdeGantt.value ? new Date(fechaDesdeGantt.value + 'T00:00:00') : new Date(hoy)
  let fin = fechaHastaGantt.value ? new Date(fechaHastaGantt.value + 'T00:00:00') : new Date(hoy)
  if (isNaN(inicio.getTime()) || isNaN(fin.getTime()) || inicio > fin) {
    const r = calcularRangoInicialGantt(rangoDiasGantt.value)
    inicio = new Date(r.desde + 'T00:00:00')
    fin = new Date(r.hasta + 'T00:00:00')
  }

  const diffDays = Math.min(60, Math.max(1, Math.round((fin - inicio) / (1000 * 60 * 60 * 24)) + 1))

  for (let i = 0; i < diffDays; i++) {
    const d = new Date(inicio)
    d.setDate(inicio.getDate() + i)
    const fechaStr = formatDateIsoLocal(d)
    const esHoy = d.getTime() === hoy.getTime()
    const diaNumSemana = d.getDay()
    const esFDS = diaNumSemana === 0 || diaNumSemana === 6

    dias.push({
      fechaStr,
      diaNumero: d.getDate(),
      diaSemana: diasSemanaNombres[diaNumSemana],
      esHoy,
      esFDS
    })
  }
  return dias
})

// Formato DD/MM/YYYY determinista seguro anti-timezone y anti-corrupción de año
const formatIsoToDdMmYyyy = (fStr) => {
  if (!fStr) return '—'
  const str = String(fStr).trim()
  const match = str.match(/^(\d{4,6})-(\d{2})-(\d{2})/)
  if (match) {
    const yyyy = match[1].slice(0, 4)
    const mm = match[2]
    const dd = match[3]
    return `${dd}/${mm}/${yyyy}`
  }
  const partes = str.slice(0, 10).split('-')
  if (partes.length === 3) {
    return `${partes[2]}/${partes[1]}/${partes[0]}`
  }
  return str
}

// Resolver columna de Último Mantenimiento para cada equipo
const resolverUltimoMantenimientoEquipo = (eq) => {
  const mnt = eq.mnt_info || {}
  const fechaRaw = mnt.fecha_ultima_mantencion || eq.fecha_ultima_mantencion || mnt.ultima_fecha_ot || eq.fecha_ultima_lectura || null
  const fechaFmt = fechaRaw ? formatIsoToDdMmYyyy(String(fechaRaw).slice(0, 10)) : null
  const pauta = mnt.ultima_pauta_ejecutada || eq.ultima_pauta_ejecutada || mnt.ultimo_tipo_mantencion || null
  const horoService = Number(mnt.ultimo_horometro_service || eq.ultimo_horometro_service || 0)
  const horoActual = Number(eq.horometro_grua_acumulado || eq.horometro_chasis_acumulado || mnt.horometro_actual || 0)
  const odoActual = Number(eq.odometro_acumulado || mnt.odometro_actual || 0)

  if (eq.estado === 'MANTENCION' || mnt.ot_activa) {
    const folioOt = mnt.ot_activa?.numero_ot || mnt.numero_ot_activa || 'En Taller'
    return {
      label: `🔧 ${folioOt}`,
      sub: pauta || (fechaFmt ? `Ingreso: ${fechaFmt}` : 'Mantención activa'),
      classes: 'text-amber-400',
      tooltip: `Equipo actualmente en mantención (${folioOt})`
    }
  }

  if (pauta || fechaFmt || horoService > 0) {
    const labelPrincipal = fechaFmt || (pauta ? String(pauta) : `${horoService.toLocaleString('es-CL')} hrs`)
    const subParts = []
    if (pauta && fechaFmt) subParts.push(pauta)
    if (horoService > 0) subParts.push(`@${horoService.toLocaleString('es-CL')}h`)
    else if (horoActual > 0) subParts.push(`${horoActual.toLocaleString('es-CL')}h acum.`)
    else if (odoActual > 0) subParts.push(`${odoActual.toLocaleString('es-CL')}km`)
    return {
      label: labelPrincipal,
      sub: subParts.join(' · ') || 'Al día',
      classes: 'text-emerald-300',
      tooltip: `Último mantenimiento: ${labelPrincipal} ${subParts.join(' ')}`
    }
  }

  if (horoActual > 0 || odoActual > 0) {
    return {
      label: 'Sin OTM previa',
      sub: horoActual > 0 ? `Horo: ${horoActual.toLocaleString('es-CL')}h` : `Odo: ${odoActual.toLocaleString('es-CL')}km`,
      classes: 'text-slate-400',
      tooltip: 'Sin orden de mantenimiento cerrada registrada en sistema'
    }
  }

  return {
    label: 'Sin registro',
    sub: 'Preventivo al día',
    classes: 'text-slate-500',
    tooltip: 'Sin mantenciones registradas en el historial'
  }
}

const normalizarUnidadCanonTorre = (rawUnidad, linea = {}) => {
  const exactRaw = String(rawUnidad || '').trim().toUpperCase()
  if (exactRaw === 'HORA_EFECTIVA') return 'HORA_EFECTIVA'
  if (exactRaw === 'HRS_DIA_MIN' || exactRaw === 'HRS_DIA') return 'HRS_DIA_MIN'
  if (exactRaw === 'HRS_MES_MIN' || exactRaw === 'HRS_MES') return 'HRS_MES_MIN'
  if (exactRaw === 'VALOR_FIJO') return 'VALOR_FIJO'
  if (exactRaw === 'VALOR_FIJO_DIARIO') return 'VALOR_FIJO_DIARIO'
  if (exactRaw === 'VALOR_FIJO_MENSUAL') return 'VALOR_FIJO_MENSUAL'
  if (exactRaw === 'TRASLADO_IDA') return 'TRASLADO_IDA'
  if (exactRaw === 'TRASLADO_VUELTA' || exactRaw === 'TRASLADO_RETORNO') return 'TRASLADO_VUELTA'
  if (exactRaw === 'TRASLADO_IDA_VUELTA') return 'TRASLADO_IDA_VUELTA'

  const raw = String(rawUnidad || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/_/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  const pisoRaw = linea?.cantidad_horas ?? linea?.pisoMinimo ?? linea?.piso_minimo ?? linea?.horas_minimas
  const pisoNum = (pisoRaw !== undefined && pisoRaw !== null && String(pisoRaw).trim() !== '' && Number.isFinite(Number(pisoRaw)))
    ? Number(pisoRaw)
    : null

  if (!raw) return (pisoNum !== null && pisoNum > 0) ? 'HRS_DIA_MIN' : 'OTRO'
  if (raw.includes('TRASLADO') || raw.includes('FLETE') || raw === 'VIAJE') return 'TRASLADO_IDA_VUELTA'

  const tieneHora = raw.includes('HORA') || /\bHRS?\b/.test(raw)
  const tieneMes = raw.includes('MENSUAL') || /\bMES(ES)?\b/.test(raw)
  const tieneDiario = raw.includes('DIARI') || /\bDIA(S)?\b/.test(raw) || raw.includes('JORNADA') || raw.includes('TURNO')
  const tieneMin = raw.includes('MINIMA') || raw.includes('MINIMO') || /\bMIN\b/.test(raw) || raw.includes('PISO')

  if (raw === 'HORAS MES MINIMAS' || raw.includes('BOLSA') || (tieneHora && tieneMes)) return 'HRS_MES_MIN'
  if (raw === 'HORA EFECTIVA' || raw === 'HORAS EFECTIVAS' || (tieneHora && (raw.includes('EFECTIVA') || raw.includes('REAL')))) return 'HORA_EFECTIVA'
  if (raw === 'HORAS DIA MINIMAS' || raw === 'HORAS DIARIAS MINIMAS' || (tieneMin && (tieneHora || tieneDiario)) || (tieneHora && tieneDiario)) return 'HRS_DIA_MIN'
  if (raw === 'HORA' || raw === 'HORAS' || raw === 'HR' || raw === 'HRS' || raw === 'POR HORA' || tieneHora) {
    return (pisoNum !== null && pisoNum > 0) ? 'HRS_DIA_MIN' : 'HORA_EFECTIVA'
  }
  if (tieneDiario) return 'VALOR_FIJO_DIARIO'
  if (tieneMes || raw.includes('CANON')) return 'VALOR_FIJO_MENSUAL'
  if (raw.includes('VALOR FIJO') || raw === 'FIJO' || raw.includes('ALZADA') || raw === 'GLOBAL' || raw === 'GL' || raw === 'SERVICIO') return 'VALOR_FIJO'
  return 'OTRO'
}

const extraerHorasFacturablesReport = (r) => {
  if (!r) return 0
  if (r.horas_facturables !== null && r.horas_facturables !== undefined && String(r.horas_facturables).trim() !== '' && Number.isFinite(Number(r.horas_facturables))) {
    return Number(r.horas_facturables)
  }
  return Number(r.horas_operadas ?? 0) || 0
}

const calcularDevengadoProyectoEquipo = (lineaEquipo, eq, infoRep, montoComprometidoPry) => {
  let devPry = 0
  if (lineaEquipo) {
    const valUnit = Number(lineaEquipo.valorUnitario ?? lineaEquipo.precio_unitario ?? lineaEquipo.valor_unitario ?? lineaEquipo.tarifa ?? 0) || 0
    const cod = normalizarUnidadCanonTorre(lineaEquipo.unidad || lineaEquipo.unidad_cobro, lineaEquipo)
    const diasCount = (infoRep.diasUnicos && infoRep.diasUnicos > 0) ? infoRep.diasUnicos : infoRep.count

    if (cod === 'VALOR_FIJO') {
      const cant = Math.max(1, Number(lineaEquipo.cantidad ?? 1) || 1)
      devPry = valUnit * cant
    } else if (cod === 'VALOR_FIJO_DIARIO') {
      devPry = valUnit * diasCount
    } else if (cod === 'VALOR_FIJO_MENSUAL') {
      const cantM = Number(lineaEquipo.cantidad_meses ?? lineaEquipo.cantidad ?? 1) || 1
      devPry = valUnit * cantM
    } else if (cod === 'TRASLADO_IDA' || cod === 'TRASLADO_VUELTA' || cod === 'TRASLADO_IDA_VUELTA') {
      const cantTr = Math.max(1, Number(lineaEquipo.cantidad ?? 1) || 1)
      devPry = valUnit * cantTr
    } else if (cod === 'HORA_EFECTIVA' || cod === 'HRS_DIA_MIN') {
      devPry = valUnit * infoRep.horas
    } else if (cod === 'HRS_MES_MIN') {
      if (valUnit > 500000) {
        const cantLin = Number(lineaEquipo.cantidad_meses ?? lineaEquipo.cantidad ?? 1) || 1
        const hRaw = lineaEquipo.cantidad_horas ?? lineaEquipo.pisoMinimo
        const hrsBase = (hRaw !== undefined && hRaw !== null && String(hRaw).trim() !== '' && Number(hRaw) > 0) ? Number(hRaw) : 180
        devPry = ((valUnit * cantLin) / hrsBase) * infoRep.horas
      } else {
        devPry = valUnit * infoRep.horas
      }
    } else if (valUnit > 0 && valUnit <= 350000) {
      devPry = valUnit * infoRep.horas
    } else if (valUnit > 350000 && valUnit <= 3000000 && diasCount > 0) {
      devPry = valUnit * diasCount
    } else {
      const cantLin = Number(lineaEquipo.cantidad || 1)
      const montoBase = valUnit * (cantLin > 0 ? cantLin : 1)
      const horasBaseContrato = Math.max(cantLin > 1 ? cantLin * 8 : 180, 1)
      devPry = (montoBase / horasBaseContrato) * infoRep.horas
    }
  } else {
    const tarifaEq = Number(eq.tarifa_hora || eq.valor_hora || 0)
    devPry = tarifaEq > 0 ? tarifaEq * infoRep.horas : 0
  }

  if (montoComprometidoPry > 0 && devPry > montoComprometidoPry) {
    devPry = montoComprometidoPry
  }
  return Math.round(devPry)
}

// Cálculo de Devengado ($) basado estrictamente en el registro de los Reports Diarios del equipo en el rango
const calcularDevengadoReportsEquipo = (eq, diasVentana) => {
  const idEq = Number(eq.id_equipo)
  const patEq = (eq.patente || '').toUpperCase().trim()
  const patClean = patEq.replace(/[^A-Z0-9]/g, '')
  const desdeStr = diasVentana[0]?.fechaStr || '0000-01-01'
  const hastaStr = diasVentana[diasVentana.length - 1]?.fechaStr || '9999-12-31'

  const todosReps = datosAnalistaPMO.value?.reports || []
  const repsEquipo = todosReps.filter(r => {
    const rIdEq = Number(r.id_equipo || 0)
    const rPat = String(r.equipo_patente || r.patente || '').toUpperCase().trim()
    const matchEquipo = (idEq && rIdEq === idEq) || (patEq && patEq !== 'S/P' && rPat === patEq)
    if (!matchEquipo) return false
    const fRep = String(r.fecha_reporte_fmt || r.fecha_reporte || '').slice(0, 10)
    if (fRep && (fRep < desdeStr || fRep > hastaStr)) return false
    return true
  })

  if (repsEquipo.length === 0) {
    return { totalDevengado: 0, horasReports: 0, reportsCount: 0 }
  }

  let horasTotales = 0
  const repsPorProyecto = new Map()
  for (const r of repsEquipo) {
    const hrs = extraerHorasFacturablesReport(r)
    horasTotales += hrs
    const idP = Number(r.id_proyecto)
    if (!repsPorProyecto.has(idP)) {
      repsPorProyecto.set(idP, { count: 0, horas: 0, fechasSet: new Set(), diasUnicos: 0 })
    }
    const item = repsPorProyecto.get(idP)
    item.count += 1
    item.horas += hrs
    const fIso = String(r.fecha_reporte_fmt || r.fecha_reporte || '').slice(0, 10)
    if (fIso) item.fechasSet.add(fIso)
    item.diasUnicos = item.fechasSet.size || item.count
  }

  let totalDevengado = 0
  for (const [idP, infoRep] of repsPorProyecto.entries()) {
    const proy = todosLosProyectos.value.find(p => Number(p.id_proyecto) === idP)
    if (!proy) continue
    const crm = proy.json_field?.crm_v1 || {}
    const ej = proy.json_field?.ejecucion_v1 || {}
    const lineas = crm.lineas_servicio || ej.snapshot_comercial?.lines || []

    let montoComprometidoPry = 0
    for (const l of lineas) {
      montoComprometidoPry += calcularSubtotalLinea(l)
    }
    if (montoComprometidoPry <= 0) {
      montoComprometidoPry = Number(crm.totales?.neto || proy.monto_neto || 0)
    }

    // 1. Buscar línea de cotización asignada a este equipo por patente o modelo
    let lineaEquipo = lineas.find(l => {
      const patL = String(l.patente || l.equipo || '').toUpperCase().replace(/[^A-Z0-9]/g, '')
      return patClean && patL && (patL.includes(patClean) || patClean.includes(patL))
    })

    // 2. Si no hay match por patente, buscar por categoría / tipo de equipo
    if (!lineaEquipo) {
      const catEq = String(eq.categoria || eq.tipo || '').toUpperCase().trim()
      lineaEquipo = lineas.find(l => {
        const t = String(l.tipo || l.categoria || '').toUpperCase().trim()
        return t && catEq && (t.includes(catEq) || catEq.includes(t))
      })
    }

    // 3. Si aún no hay match y la OT solo tiene una línea de servicio principal
    if (!lineaEquipo && lineas.length === 1) {
      lineaEquipo = lineas[0]
    }

    totalDevengado += calcularDevengadoProyectoEquipo(lineaEquipo, eq, infoRep, montoComprometidoPry)
  }

  return {
    totalDevengado: Math.round(totalDevengado),
    horasReports: Number(horasTotales.toFixed(1)),
    reportsCount: repsEquipo.length
  }
}

// Conteo de inspecciones / checklists preoperacionales y de patio del equipo
const calcularInspeccionesEquipo = (eq) => {
  const idEq = Number(eq.id_equipo)
  let count = Number(eq.cant_inspecciones || 0)
  
  // Agregar inspecciones de patio registradas en OTs que no estén en tsrv_survey
  for (const p of todosLosProyectos.value) {
    const ej = p.json_field?.ejecucion_v1 || {}
    const insPatio = ej.preparacion_salida?.inspecciones_patio || {}
    const entry = insPatio[String(idEq)] || insPatio[idEq]
    if (entry && !entry.id_survey) {
      count++
    }
  }

  return count
}

const calcularProductividadEquipo = (eq, diasVentana) => {
  if (!diasVentana || diasVentana.length === 0) return 0
  let diasOcupados = 0
  for (const d of diasVentana) {
    const ev = getEventoEquipoEnDia(eq, d.fechaStr)
    if (ev && ev.tipo !== 'cancelado') diasOcupados++
  }
  return Math.min(100, Math.round((diasOcupados / diasVentana.length) * 100))
}

const resolverGrupoCategoriaEquipo = (eq) => {
  const c = `${eq.nombre_categoria || ''} ${eq.tipo_equipo || ''} ${eq.nombre_equipo || ''} ${eq.modelo || ''}`.toUpperCase()
  const catServ = String(eq.categoria_servicio || eq.linea_servicio || '').toUpperCase()
  if (eq.es_rental || catServ === 'RENTAL' || c.includes('RENTAL') || c.includes('ALZAHOMBRE') || c.includes('PLATAFORMA') || c.includes('TIJERA') || c.includes('GENIE') || c.includes('JLG')) {
    return { id: 'RENTAL', nombre: 'Plataformas y Equipos Rental', orden: 4 }
  }
  if (c.includes('PLUMA')) {
    return { id: 'CAMION_PLUMA', nombre: 'Camiones Pluma', orden: 2 }
  }
  if (c.includes('HORQUILLA') || c.includes('MANIPULADOR') || c.includes('MANITOU')) {
    return { id: 'MANIPULADOR', nombre: 'Horquillas y Manipuladores', orden: 5 }
  }
  if (c.includes('GRÚA') || c.includes('GRUA') || c.includes('TELESCOPICA') || c.includes('LIEBHERR') || c.includes('GROVE') || c.includes('TADANO') || c.includes('XCMG') || c.includes('SANY')) {
    return { id: 'GRUA', nombre: 'Grúas Telescópicas', orden: 1 }
  }
  if (c.includes('TRACTO') || c.includes('CAMA') || c.includes('BAJA') || c.includes('RAMPLA') || c.includes('SEMI') || c.includes('FLETE') || c.includes('CAMIÓN') || c.includes('CAMION')) {
    return { id: 'TRANSPORTE', nombre: 'Tractocamiones y Camas Bajas', orden: 3 }
  }
  if (c.includes('CAMIONETA') || c.includes('ESCOLTA') || c.includes('VEHÍCULO') || c.includes('VEHICULO') || c.includes('APOYO') || c.includes('FURGON')) {
    return { id: 'ESCOLTA', nombre: 'Camionetas, Escoltas y Vehículos de Apoyo', orden: 6 }
  }
  return { id: 'OTROS', nombre: 'Otros Equipos y Maquinaria', orden: 7 }
}

// Pre-indexación O(P + R) para Flota Gantt: evita O(E * D * P) en cada render
const resolverEventoCeldaGantt = (proyectosCoincidentes, eqEstado, fechaStr, hoyIso) => {
  if (proyectosCoincidentes && proyectosCoincidentes.length > 0) {
    const proyectosActivos = proyectosCoincidentes.filter(p => {
      const st = Number(p.id_proyecto_estado)
      return st < 99 && !(st === 6 && p.motivo_desestimacion)
    })

    if (proyectosActivos.length > 1) {
      const otsConfig = proyectosActivos.map(p => p.codi_proyecto).join(' y ')
      return {
        tipo: 'colision',
        esColision: true,
        classes: 'bg-red-600/95 hover:bg-red-500 text-white border border-red-400 shadow-md ring-2 ring-red-400 font-black animate-pulse',
        label: 'Colisión',
        subLabel: `${proyectosActivos.length} OTs`,
        tooltip: `⚠️ COLISIÓN HORARIA: Equipo asignado a múltiples OTs simultáneamente: ${otsConfig}`,
        proyectoId: proyectosActivos[0].id_proyecto,
        subtab: 'ejecucion'
      }
    }

    const p = proyectosCoincidentes[0]
    const st = Number(p.id_proyecto_estado)
    const esCancelado = st >= 99 || (st === 6 && Boolean(p.motivo_desestimacion))

    if (esCancelado) {
      return {
        tipo: 'cancelado',
        esColision: false,
        classes: 'bg-slate-700/80 hover:bg-slate-600 text-slate-300 border border-slate-500/60 line-through opacity-75 shadow-inner hover:opacity-100',
        label: p.codi_proyecto || 'Canc',
        subLabel: 'Cancelado',
        tooltip: `❌ CANCELADO: ${p.codi_proyecto} - ${p.nombre_cliente || ''} (${p.motivo_desestimacion || 'Desestimado'})`,
        proyectoId: p.id_proyecto,
        subtab: 'comercial'
      }
    }

    const esEjecutado = st >= 7 ||
      (st === 6 && !p.motivo_desestimacion) ||
      p.json_field?.ejecucion_v1?.preparacion_salida?.ejecucion_finalizada ||
      p.json_field?.ejecucion_v1?.fecha_hora_despacho_termino ||
      (st >= 5 && fechaStr < hoyIso)

    if (esEjecutado) {
      return {
        tipo: 'ejecutado',
        esColision: false,
        classes: 'bg-emerald-600/90 hover:bg-emerald-500 text-white border border-emerald-400 shadow-sm',
        label: p.codi_proyecto || 'OT',
        subLabel: 'Ejecutado',
        tooltip: `✅ YA EJECUTADO: ${p.codi_proyecto} - ${p.nombre_cliente || ''} (${p.nombre_proyecto || ''})`,
        proyectoId: p.id_proyecto,
        subtab: 'ejecucion'
      }
    }

    if (st === 5) {
      return {
        tipo: 'faena',
        esColision: false,
        classes: 'bg-cyan-600/90 hover:bg-cyan-500 text-white border border-cyan-400 shadow-sm ring-1 ring-cyan-400/60',
        label: p.codi_proyecto || 'OT',
        subLabel: 'En Faena',
        tooltip: `🚀 EN OPERACIÓN / FAENA: ${p.codi_proyecto} - ${p.nombre_cliente || ''}`,
        proyectoId: p.id_proyecto,
        subtab: 'ejecucion'
      }
    }

    return {
      tipo: 'reservado',
      esColision: false,
      classes: 'bg-blue-600/90 hover:bg-blue-500 text-white border border-blue-400 shadow-sm',
      label: p.codi_proyecto || 'OT',
      subLabel: 'Reservado',
      tooltip: `📅 RESERVADO / PROGRAMADO: ${p.codi_proyecto} - ${p.nombre_cliente || ''} (${p.nombre_estado || 'Programado'})`,
      proyectoId: p.id_proyecto,
      subtab: st >= 4 ? 'ejecucion' : 'comercial'
    }
  }

  if (eqEstado === 'MANTENCION') {
    return {
      tipo: 'mantenimiento',
      esColision: false,
      classes: 'bg-amber-600/90 hover:bg-amber-500 text-white border border-amber-400 shadow-sm',
      label: 'Taller',
      subLabel: 'Mantención',
      tooltip: '🔧 EN MANTENIMIENTO: Equipo en taller o mantención técnica programada',
      proyectoId: null,
      subtab: null
    }
  }

  return null
}

const indiceGanttOperacional = computed(() => {
  if (activeView.value !== 'gantt') {
    return { porIdEq: new Map(), porPat: new Map(), inspPatioPorEq: new Map(), repsPorIdEq: new Map(), repsPorPat: new Map(), proyectosPorId: new Map() }
  }

  const dias = diasGantt.value
  const desdeStr = dias[0]?.fechaStr || '0000-01-01'
  const hastaStr = dias[dias.length - 1]?.fechaStr || '9999-12-31'

  const porIdEq = new Map()
  const porPat = new Map()
  const inspPatioPorEq = new Map()
  const proyectosPorId = new Map()

  const addToMap = (map, key, entry) => {
    if (!key) return
    let arr = map.get(key)
    if (!arr) { arr = []; map.set(key, arr) }
    arr.push(entry)
  }

  for (const p of todosLosProyectos.value) {
    proyectosPorId.set(Number(p.id_proyecto), p)
    const ej = p.json_field?.ejecucion_v1 || {}
    const crm = p.json_field?.crm_v1 || {}

    // Conteo inspecciones de patio sin survey (una sola pasada)
    const insPatio = ej.preparacion_salida?.inspecciones_patio
    if (insPatio && typeof insPatio === 'object') {
      for (const [kEq, entry] of Object.entries(insPatio)) {
        const idNum = Number(kEq)
        if (idNum && entry && !entry.id_survey) {
          inspPatioPorEq.set(idNum, (inspPatioPorEq.get(idNum) || 0) + 1)
        }
      }
    }

    const f = getFichaOperativa(p)
    const iniIso = f.fechaEjecIniIso || toLocalIsoDate(p.fecha_plan_ini || p.fecha_real_ini || p.fecha_creacion)
    if (!iniIso) continue
    const finIso = f.fechaEjecFinIso || iniIso
    if (finIso < desdeStr || iniIso > hastaStr) continue

    const entry = { p, iniIso, finIso }
    const idsVistos = new Set()
    const patsVistas = new Set()

    if (Array.isArray(f.equiposIds)) {
      for (const id of f.equiposIds) { const n = Number(id); if (n) idsVistos.add(n) }
    }
    if (Array.isArray(crm.lineas_servicio)) {
      for (const l of crm.lineas_servicio) {
        const lid = Number(l.id_equipo || l.equipo_asignado_id)
        if (lid) idsVistos.add(lid)
        const lp = (l.patente || '').toUpperCase().trim()
        if (lp) patsVistas.add(lp)
      }
    }
    if (Array.isArray(ej.recursos_asignados?.equipos)) {
      for (const re of ej.recursos_asignados.equipos) {
        const rid = Number(re.id_equipo)
        if (rid) idsVistos.add(rid)
        const rp = (re.patente || '').toUpperCase().trim()
        if (rp) patsVistas.add(rp)
      }
    }
    if (insPatio && typeof insPatio === 'object') {
      for (const kEq of Object.keys(insPatio)) {
        const n = Number(kEq)
        if (n) idsVistos.add(n)
      }
    }
    const pg = (ej.patente_grua || '').toUpperCase().trim()
    if (pg) patsVistas.add(pg)
    if (f.equipoNombre) {
      const m = String(f.equipoNombre).toUpperCase().match(/[A-Z]{2,4}[.\-\s]?\d{2,4}(?:-\w)?/g)
      if (m) m.forEach(x => patsVistas.add(x.trim()))
    }
    if (Array.isArray(f.equiposNombres)) {
      for (const en of f.equiposNombres) {
        const m = String(en).toUpperCase().match(/[A-Z]{2,4}[.\-\s]?\d{2,4}(?:-\w)?/g)
        if (m) m.forEach(x => patsVistas.add(x.trim()))
      }
    }

    for (const id of idsVistos) addToMap(porIdEq, id, entry)
    for (const pat of patsVistas) addToMap(porPat, pat, entry)
  }

  // Pre-indexar reports en ventana una sola vez
  const repsPorIdEq = new Map()
  const repsPorPat = new Map()
  const todosReps = datosAnalistaPMO.value?.reports || []
  for (const r of todosReps) {
    const fRep = String(r.fecha_reporte_fmt || r.fecha_reporte || '').slice(0, 10)
    if (fRep && (fRep < desdeStr || fRep > hastaStr)) continue
    const rIdEq = Number(r.id_equipo || 0)
    const rPat = String(r.equipo_patente || r.patente || '').toUpperCase().trim()
    if (rIdEq) addToMap(repsPorIdEq, rIdEq, r)
    if (rPat && rPat !== 'S/P') addToMap(repsPorPat, rPat, r)
  }

  return { porIdEq, porPat, inspPatioPorEq, repsPorIdEq, repsPorPat, proyectosPorId }
})

const flotaEnriquecidaGantt = computed(() => {
  if (activeView.value !== 'gantt') return []

  let list = [...flotaEquiposMaster.value]
  const cat = filtroCategoriaGantt.value
  const q = (busquedaGantt.value || '').trim().toLowerCase()

  if (cat !== 'TODOS') {
    list = list.filter(e => resolverGrupoCategoriaEquipo(e).id === cat)
  }

  if (q) {
    list = list.filter(e => {
      const pat = (e.patente || '').toLowerCase()
      const nom = (e.nombre_equipo || '').toLowerCase()
      const mod = (e.modelo || '').toLowerCase()
      return pat.includes(q) || nom.includes(q) || mod.includes(q)
    })
  }

  const dias = diasGantt.value
  const hoyIso = formatDateIsoLocal(new Date())
  const { porIdEq, porPat, inspPatioPorEq, repsPorIdEq, repsPorPat, proyectosPorId } = indiceGanttOperacional.value

  return list.map(e => {
    const idEq = Number(e.id_equipo)
    const patEq = (e.patente || '').toUpperCase().trim()
    const patClean = patEq.replace(/[^A-Z0-9]/g, '')

    // Candidatos de proyectos para ESTE equipo (típicamente 0..3 en vez de 103)
    const candMap = new Map()
    const byId = porIdEq.get(idEq)
    if (byId) for (const c of byId) candMap.set(c.p.id_proyecto, c)
    const byPat = patEq && patEq !== 'S/P' ? porPat.get(patEq) : null
    if (byPat) for (const c of byPat) candMap.set(c.p.id_proyecto, c)
    const candidatos = Array.from(candMap.values())

    // Construir eventosPorDia + productividad + tieneEventoEnVentana en 1 sola pasada
    const eventosPorDia = {}
    let diasOcupados = 0
    let tieneEventoEnVentana = false
    for (const d of dias) {
      const fStr = d.fechaStr
      let coinc = null
      if (candidatos.length > 0) {
        for (const c of candidatos) {
          if (fStr >= c.iniIso && fStr <= c.finIso) {
            if (!coinc) coinc = []
            coinc.push(c.p)
          }
        }
      }
      const ev = resolverEventoCeldaGantt(coinc, e.estado, fStr, hoyIso)
      if (ev) {
        eventosPorDia[fStr] = ev
        if (ev.tipo !== 'cancelado') {
          diasOcupados++
          if (ev.tipo !== 'mantenimiento') tieneEventoEnVentana = true
        }
      }
    }

    const prodPct = dias.length > 0 ? Math.min(100, Math.round((diasOcupados / dias.length) * 100)) : 0
    const mnt = resolverUltimoMantenimientoEquipo(e)

    // Devengado usando reports ya pre-indexados O(1)
    const repSet = new Map()
    const rById = repsPorIdEq.get(idEq)
    if (rById) for (const r of rById) repSet.set(r.id_reporte_avance || r, r)
    const rByPat = patEq && patEq !== 'S/P' ? repsPorPat.get(patEq) : null
    if (rByPat) for (const r of rByPat) repSet.set(r.id_reporte_avance || r, r)

    let totalDevengado = 0
    let horasTotales = 0
    const reportsCount = repSet.size
    if (reportsCount > 0) {
      const repsPorProyecto = new Map()
      for (const r of repSet.values()) {
        const hrs = extraerHorasFacturablesReport(r)
        horasTotales += hrs
        const idP = Number(r.id_proyecto)
        let item = repsPorProyecto.get(idP)
        if (!item) { item = { count: 0, horas: 0, fechasSet: new Set(), diasUnicos: 0 }; repsPorProyecto.set(idP, item) }
        item.count += 1
        item.horas += hrs
        const fIso = String(r.fecha_reporte_fmt || r.fecha_reporte || '').slice(0, 10)
        if (fIso) item.fechasSet.add(fIso)
        item.diasUnicos = item.fechasSet.size || item.count
      }
      for (const [idP, infoRep] of repsPorProyecto.entries()) {
        const proy = proyectosPorId.get(idP)
        if (!proy) continue
        const crm = proy.json_field?.crm_v1 || {}
        const ej = proy.json_field?.ejecucion_v1 || {}
        const lineas = crm.lineas_servicio || ej.snapshot_comercial?.lines || []
        let montoComprometidoPry = 0
        for (const l of lineas) montoComprometidoPry += calcularSubtotalLinea(l)
        if (montoComprometidoPry <= 0) montoComprometidoPry = Number(crm.totales?.neto || proy.monto_neto || 0)

        let lineaEquipo = lineas.find(l => {
          const patL = String(l.patente || l.equipo || '').toUpperCase().replace(/[^A-Z0-9]/g, '')
          return patClean && patL && (patL.includes(patClean) || patClean.includes(patL))
        })
        if (!lineaEquipo) {
          const catEq = String(e.categoria || e.tipo || '').toUpperCase().trim()
          lineaEquipo = lineas.find(l => {
            const t = String(l.tipo || l.categoria || '').toUpperCase().trim()
            return t && catEq && (t.includes(catEq) || catEq.includes(t))
          })
        }
        if (!lineaEquipo && lineas.length === 1) lineaEquipo = lineas[0]

        totalDevengado += calcularDevengadoProyectoEquipo(lineaEquipo, e, infoRep, montoComprometidoPry)
      }
    }

    const tieneMovimiento = Boolean(tieneEventoEnVentana || reportsCount > 0 || prodPct > 0)
    const grupoCat = resolverGrupoCategoriaEquipo(e)

    return {
      ...e,
      eventosPorDia,
      grupoCatId: grupoCat.id,
      grupoCatNombre: grupoCat.nombre,
      grupoCatOrden: grupoCat.orden,
      ultimoMantenimientoLabel: mnt.label,
      ultimoMantenimientoSub: mnt.sub,
      ultimoMantenimientoClass: mnt.classes,
      ultimoMantenimientoTooltip: mnt.tooltip,
      cantInspecciones: Number(e.cant_inspecciones || 0) + (inspPatioPorEq.get(idEq) || 0),
      totalDevengado: Math.round(totalDevengado),
      horasReports: Number(horasTotales.toFixed(1)),
      reportsCount,
      productividadPct: prodPct,
      tieneMovimiento
    }
  })
})

const flotaFiltradaGantt = computed(() => {
  if (!ocultarSinMovimientoGantt.value) return flotaEnriquecidaGantt.value
  return flotaEnriquecidaGantt.value.filter(e => e.tieneMovimiento)
})

const kpisGantt = computed(() => {
  const todos = flotaEnriquecidaGantt.value
  const totalFlota = todos.length
  const conMovimiento = todos.filter(e => e.tieneMovimiento).length
  const sinMovimiento = Math.max(0, totalFlota - conMovimiento)
  const utilizacionPct = totalFlota > 0 ? Math.round((conMovimiento / totalFlota) * 100) : 0

  let totalHorasReports = 0
  let totalDevengado = 0
  for (const e of todos) {
    totalHorasReports += Number(e.horasReports || 0)
    totalDevengado += Number(e.totalDevengado || 0)
  }

  // Contar OTs activas que se solapan con el rango de diasGantt
  const dias = diasGantt.value
  const desdeStr = dias[0]?.fechaStr || '0000-01-01'
  const hastaStr = dias[dias.length - 1]?.fechaStr || '9999-12-31'
  const otsSet = new Set()
  for (const p of todosLosProyectos.value) {
    if (Boolean(p.archivado_biblioteca)) continue
    const st = Number(p.id_proyecto_estado)
    if (st >= 99 || (st === 6 && p.motivo_desestimacion) || st < 3) continue
    const rawIni = (p.fecha_plan_ini || p.fecha_real_ini || p.fecha_creacion || '').slice(0, 10)
    const rawFin = (p.fecha_plan_fin || p.fecha_real_fin || rawIni || '').slice(0, 10)
    if (rawIni && rawFin >= desdeStr && rawIni <= hastaStr) {
      otsSet.add(p.id_proyecto)
    }
  }

  return {
    totalFlota,
    conMovimiento,
    sinMovimiento,
    utilizacionPct,
    totalOtsPeriodo: otsSet.size,
    totalHorasReports: Number(totalHorasReports.toFixed(1)),
    totalDevengado: Math.round(totalDevengado)
  }
})

const categoriasAbiertasGantt = ref(new Set(['GRUA', 'CAMION_PLUMA', 'TRANSPORTE', 'MANIPULADOR', 'RENTAL', 'ESCOLTA', 'OTROS']))

const gruposCategoriaGantt = computed(() => {
  const mapa = new Map()
  for (const eq of flotaFiltradaGantt.value) {
    if (!mapa.has(eq.grupoCatId)) {
      mapa.set(eq.grupoCatId, {
        id: eq.grupoCatId,
        nombre: eq.grupoCatNombre,
        orden: eq.grupoCatOrden,
        equipos: [],
        conMovimientoCount: 0,
        totalInspecciones: 0,
        horasReports: 0,
        totalDevengado: 0,
        sumaOee: 0
      })
    }
    const g = mapa.get(eq.grupoCatId)
    g.equipos.push(eq)
    if (eq.tieneMovimiento) g.conMovimientoCount += 1
    g.totalInspecciones += Number(eq.cantInspecciones || 0)
    g.horasReports = Number((g.horasReports + Number(eq.horasReports || 0)).toFixed(1))
    g.totalDevengado += Number(eq.totalDevengado || 0)
    g.sumaOee += Number(eq.productividadPct || 0)
  }

  return Array.from(mapa.values())
    .sort((a, b) => a.orden - b.orden)
    .map(g => ({
      ...g,
      oeePromedio: g.equipos.length > 0 ? Math.round(g.sumaOee / g.equipos.length) : 0
    }))
})

const esCategoriaAbiertaGantt = (id) => categoriasAbiertasGantt.value.has(id)

const toggleCategoriaGantt = (id) => {
  const next = new Set(categoriasAbiertasGantt.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  categoriasAbiertasGantt.value = next
}

const todasCategoriasAbiertasGantt = computed(() => {
  if (gruposCategoriaGantt.value.length === 0) return false
  return gruposCategoriaGantt.value.every(g => categoriasAbiertasGantt.value.has(g.id))
})

const toggleTodasCategoriasGantt = () => {
  if (todasCategoriasAbiertasGantt.value) {
    categoriasAbiertasGantt.value = new Set()
  } else {
    categoriasAbiertasGantt.value = new Set(gruposCategoriaGantt.value.map(g => g.id))
  }
}

const toLocalIsoDate = (val) => {
  if (!val) return ''
  const str = String(val).trim()
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) return str.slice(0, 10)
  const d = new Date(val)
  if (Number.isNaN(d.getTime())) return ''
  const yyyy = d.getFullYear()
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  return `${yyyy}-${mm}-${dd}`
}

const getEventoEquipoEnDia = (eq, fechaStr) => {
  const patEq = (eq.patente || '').toUpperCase().trim()
  const idEq = Number(eq.id_equipo)

  const proyectosCoincidentes = []

  for (const p of todosLosProyectos.value) {
    const f = getFichaOperativa(p)
    const iniIso = f.fechaEjecIniIso || toLocalIsoDate(p.fecha_plan_ini || p.fecha_real_ini || p.fecha_creacion)
    if (!iniIso) continue

    const finIso = f.fechaEjecFinIso || iniIso

    // Comparación léxica determinista ISO YYYY-MM-DD (cero desfase de huso horario)
    if (fechaStr >= iniIso && fechaStr <= finIso) {
      const ej = p.json_field?.ejecucion_v1 || {}
      const crm = p.json_field?.crm_v1 || {}

      const matchId = Boolean(idEq && f.equiposIds && f.equiposIds.includes(idEq))
      const matchPatenteFicha = Boolean(patEq && (
        (f.equipoNombre && f.equipoNombre.toUpperCase().includes(patEq)) ||
        (Array.isArray(f.equiposNombres) && f.equiposNombres.some(en => en.toUpperCase().includes(patEq)))
      ))
      const esGrua = Boolean(patEq && (ej.patente_grua || '').toUpperCase().trim() === patEq)
      const enLineas = Boolean(crm.lineas_servicio?.some(l => {
        const lp = (l.patente || '').toUpperCase().trim()
        const lid = Number(l.id_equipo || l.equipo_asignado_id)
        return (lp && lp === patEq) || (lid && lid === idEq)
      }))
      const enRecursos = Boolean(ej.recursos_asignados?.equipos?.some(re => {
        const rp = (re.patente || '').toUpperCase().trim()
        const rid = Number(re.id_equipo)
        return (rp && rp === patEq) || (rid && rid === idEq)
      }))
      const enPatio = Boolean(ej.preparacion_salida?.inspecciones_patio && (
        Boolean(ej.preparacion_salida.inspecciones_patio[String(idEq)]) ||
        Boolean(ej.preparacion_salida.inspecciones_patio[idEq])
      ))

      if (matchId || matchPatenteFicha || esGrua || enLineas || enRecursos || enPatio) {
        proyectosCoincidentes.push(p)
      }
    }
  }

  // Detectar colisiones excluyendo proyectos cancelados
  const proyectosActivos = proyectosCoincidentes.filter(p => {
    const st = Number(p.id_proyecto_estado)
    return st < 99 && !(st === 6 && p.motivo_desestimacion)
  })

  if (proyectosActivos.length > 1) {
    const otsConfig = proyectosActivos.map(p => p.codi_proyecto).join(' y ')
    return {
      tipo: 'colision',
      esColision: true,
      classes: 'bg-red-600/95 hover:bg-red-500 text-white border border-red-400 shadow-md ring-2 ring-red-400 font-black animate-pulse',
      label: 'Colisión',
      subLabel: `${proyectosActivos.length} OTs`,
      tooltip: `⚠️ COLISIÓN HORARIA: Equipo asignado a múltiples OTs simultáneamente: ${otsConfig}`,
      proyectoId: proyectosActivos[0].id_proyecto,
      subtab: 'ejecucion'
    }
  }

  if (proyectosCoincidentes.length > 0) {
    const p = proyectosCoincidentes[0]
    const st = Number(p.id_proyecto_estado)
    const esCancelado = st >= 99 || (st === 6 && Boolean(p.motivo_desestimacion))

    // 1. Estado: CANCELADO (Gris Pizarra / Tachado)
    if (esCancelado) {
      return {
        tipo: 'cancelado',
        esColision: false,
        classes: 'bg-slate-700/80 hover:bg-slate-600 text-slate-300 border border-slate-500/60 line-through opacity-75 shadow-inner hover:opacity-100',
        label: p.codi_proyecto || 'Canc',
        subLabel: 'Cancelado',
        tooltip: `❌ CANCELADO: ${p.codi_proyecto} - ${p.nombre_cliente || ''} (${p.motivo_desestimacion || 'Desestimado'})`,
        proyectoId: p.id_proyecto,
        subtab: 'comercial'
      }
    }

    const hoyIso = toLocalIsoDate(new Date())
    const esEjecutado = st >= 7 || 
      (st === 6 && !p.motivo_desestimacion) || 
      p.json_field?.ejecucion_v1?.preparacion_salida?.ejecucion_finalizada ||
      p.json_field?.ejecucion_v1?.fecha_hora_despacho_termino ||
      (st >= 5 && fechaStr < hoyIso)

    // 2. Estado: YA EJECUTADO / COMPLETADO (Verde Esmeralda)
    if (esEjecutado) {
      return {
        tipo: 'ejecutado',
        esColision: false,
        classes: 'bg-emerald-600/90 hover:bg-emerald-500 text-white border border-emerald-400 shadow-sm',
        label: p.codi_proyecto || 'OT',
        subLabel: 'Ejecutado',
        tooltip: `✅ YA EJECUTADO: ${p.codi_proyecto} - ${p.nombre_cliente || ''} (${p.nombre_proyecto || ''})`,
        proyectoId: p.id_proyecto,
        subtab: 'ejecucion'
      }
    }

    // 3. Estado: EN OPERACIÓN / FAENA HOY O FUTURA (Cian vibrante)
    if (st === 5) {
      return {
        tipo: 'faena',
        esColision: false,
        classes: 'bg-cyan-600/90 hover:bg-cyan-500 text-white border border-cyan-400 shadow-sm ring-1 ring-cyan-400/60',
        label: p.codi_proyecto || 'OT',
        subLabel: 'En Faena',
        tooltip: `🚀 EN OPERACIÓN / FAENA: ${p.codi_proyecto} - ${p.nombre_cliente || ''}`,
        proyectoId: p.id_proyecto,
        subtab: 'ejecucion'
      }
    }

    // 4. Estado: RESERVADO / PROGRAMADO (Azul)
    return {
      tipo: 'reservado',
      esColision: false,
      classes: 'bg-blue-600/90 hover:bg-blue-500 text-white border border-blue-400 shadow-sm',
      label: p.codi_proyecto || 'OT',
      subLabel: 'Reservado',
      tooltip: `📅 RESERVADO / PROGRAMADO: ${p.codi_proyecto} - ${p.nombre_cliente || ''} (${p.nombre_estado || 'Programado'})`,
      proyectoId: p.id_proyecto,
      subtab: st >= 4 ? 'ejecucion' : 'comercial'
    }
  }

  // 5. Estado: EN MANTENIMIENTO / TALLER (Ámbar / Naranja fuego)
  if (eq.estado === 'MANTENCION') {
    return {
      tipo: 'mantenimiento',
      esColision: false,
      classes: 'bg-amber-600/90 hover:bg-amber-500 text-white border border-amber-400 shadow-sm',
      label: 'Taller',
      subLabel: 'Mantención',
      tooltip: '🔧 EN MANTENIMIENTO: Equipo en taller o mantención técnica programada',
      proyectoId: null,
      subtab: null
    }
  }

  return null
}

const onClicEventoGantt = (evento) => {
  if (evento?.proyectoId) {
    abrirProyecto(evento.proyectoId, evento.subtab || 'comercial')
  }
}

const getProductividadColor = (pct) => {
  if (pct >= 70) return 'text-emerald-400'
  if (pct >= 30) return 'text-blue-400'
  return 'text-slate-400'
}

const getProductividadBarClass = (pct) => {
  if (pct >= 70) return 'bg-emerald-500'
  if (pct >= 30) return 'bg-blue-500'
  return 'bg-slate-500'
}

const abrirCotizacion = () => {
  router.push({ name: 'crm' })
}

const abrirProyecto = (id, subtab = null) => {
  if (id && activeView.value === 'pmo') {
    proyectoSeleccionadoId.value = id
    proyectoSubTabInicial.value = subtab === 'operaciones' ? 'reports' : (subtab || 'operaciones')
    mostrarModalCotizacion.value = true
    return
  }
  if (id) {
    router.push({ name: 'crm', query: { id_proyecto: id, subtab: subtab || 'comercial' } })
  } else {
    router.push({ name: 'crm' })
  }
}

const calcularPorcentajeAcreditacion = (p) => {
  const estadoId = Number(p.id_proyecto_estado || 1)
  // Invariante de negocio: La acreditación sólo se activa cuando los recursos están asignados (Preparación de Salida / Estado 5 o superior).
  if (estadoId < 5) {
    return 0
  }

  if (p.json_field?.ejecucion_v1?.porcentaje_acreditacion !== undefined) {
    return Number(p.json_field.ejecucion_v1.porcentaje_acreditacion)
  }
  const reqDocs = p.json_field?.crm_v1?.acreditacion_docs || p.acreditacion_docs || { 
    empresa: ['Inicio de actividades', 'Carpeta tributaria', 'Certificado cotizaciones', 'Constitución de empresa', 'RIOHS'], 
    equipos: ['SOAP', 'Revisión Técnica', 'Certificación Anual Izaje'], 
    personas: ['Contrato de trabajo', 'Cédula identidad', 'Licencia conducir'] 
  }
  const total = (reqDocs.empresa?.length || 0) + (reqDocs.equipos?.length || 0) + (reqDocs.personas?.length || 0)
  if (total === 0) return 0
  
  const cumpsObj = p.json_field?.ejecucion_v1?.cumplimiento_acreditaciones || {}
  const cumps = Object.keys(cumpsObj).filter(k => cumpsObj[k] === 'OK').length
  const docsHomologados = Object.keys(p.json_field?.ejecucion_v1?.docs_homologados || p.json_field?.crm_v1?.docs_homologados || {}).length
  const totalValidos = Math.max(cumps, docsHomologados)
  
  const pct = Math.round((totalValidos / total) * 100)
  return Math.min(100, Math.max(0, pct))
}

const onModalClose = () => {
  mostrarModalCotizacion.value = false
  proyectoSeleccionadoId.value = null
  proyectoSubTabInicial.value = null
  cargarProyectos() // recargar al cerrar por si se cambio a No Asignada
}

const onCotizacionCreada = (nueva) => {
  cargarProyectos()
}

const abrirBiblioteca = () => {
  mostrarModalBiblioteca.value = true
}

const cerrarBiblioteca = () => {
  mostrarModalBiblioteca.value = false
}

const seleccionarNoAsignada = (id) => {
  mostrarModalBiblioteca.value = false
  abrirProyecto(id)
}

const formatFecha = (fStr) => {
  if (!fStr) return '—'
  return new Date(fStr).toLocaleDateString()
}

const calcularSubtotalLinea = (l) => {
  if (!l || l.incluido_en_tarifa === true || l.incluido === true) return 0
  if (l.es_apoyo_operativo === true && !l.valor_unitario && !l.valorUnitario) return 0
  const vu = Number(l.valor_unitario !== undefined ? l.valor_unitario : (l.valorUnitario !== undefined ? l.valorUnitario : (l.precio_unitario || l.tarifa || 0))) || 0
  const cod = normalizarUnidadCanonTorre(l.unidad || l.unidad_cobro, l)
  const tipo = String(l.tipo || l.categoria || '').trim().toUpperCase()
  if (tipo === 'TRASLADOS' || tipo.includes('TRASLADO') || tipo.includes('FLETE') || cod === 'TRASLADO_IDA' || cod === 'TRASLADO_VUELTA' || cod === 'TRASLADO_IDA_VUELTA' || cod === 'VALOR_FIJO') {
    const cant = Math.max(1, Number(l.cantidad ?? 1) || 1)
    return Math.round(cant * vu)
  }
  if (cod === 'HRS_MES_MIN') {
    const meses = Math.max(1, Number(l.cantidad_meses ?? l.cantidad ?? 1) || 1)
    const hRaw = l.cantidad_horas ?? l.pisoMinimo
    const horas = (hRaw !== undefined && hRaw !== null && String(hRaw).trim() !== '' && Number.isFinite(Number(hRaw))) ? Number(hRaw) : 180
    return Math.round(meses * horas * vu)
  }
  if (cod === 'HRS_DIA_MIN') {
    const dias = Math.max(1, Number(l.cantidad_dias ?? l.cantidad ?? 1) || 1)
    const hRaw = l.cantidad_horas ?? l.pisoMinimo
    const horas = (hRaw !== undefined && hRaw !== null && String(hRaw).trim() !== '' && Number.isFinite(Number(hRaw))) ? Number(hRaw) : 8
    return Math.round(dias * horas * vu)
  }
  if (cod === 'HORA_EFECTIVA') {
    const hRaw = l.cantidad_horas ?? l.cantidad
    const horas = (hRaw !== undefined && hRaw !== null && String(hRaw).trim() !== '' && Number.isFinite(Number(hRaw))) ? Number(hRaw) : 1
    return Math.round(horas * vu)
  }
  if (cod === 'VALOR_FIJO_MENSUAL') {
    const meses = Math.max(1, Number(l.cantidad_meses ?? l.cantidad ?? 1) || 1)
    return Math.round(meses * vu)
  }
  if (cod === 'VALOR_FIJO_DIARIO') {
    const dias = Math.max(1, Number(l.cantidad_dias ?? l.cantidad ?? 1) || 1)
    return Math.round(dias * vu)
  }
  if (l.subtotal !== undefined && l.subtotal !== null && Number(l.subtotal) > 0) {
    return Math.round(Number(l.subtotal))
  }
  const cant = Math.max(1, Number(l.cantidad ?? 1) || 1)
  return Math.round(cant * vu)
}

const formatMonto = (p) => {
  const lineas = p.json_field?.crm_v1?.lineas_servicio || p.json_field?.ejecucion_v1?.snapshot_comercial?.lines
  if (lineas && lineas.length > 0) {
    const total = lineas.reduce((s, l) => s + calcularSubtotalLinea(l), 0)
    if (total > 0) return '$' + total.toLocaleString('es-CL')
  }
  const mDirecto = Number(p.monto_neto || p.monto || 0)
  return mDirecto > 0 ? '$' + mDirecto.toLocaleString('es-CL') : null
}

const tipoFechaKanbanPro = ref('EJECUCION') // 'EJECUCION' | 'VENTA'
const presetFechaKanbanPro = ref('TODOS') // 'TODOS' | 'HOY' | 'MANANA' | 'SEMANA' | 'MES' | 'CUSTOM'
const fechaDesdeKanbanPro = ref('')
const fechaHastaKanbanPro = ref('')
const fechaPuntualKardex = ref('')
const filtroOperadorKanbanPro = ref('')
const filtroRiggerKanbanPro = ref('')
const filtroEquipoKanbanPro = ref('')
const filtroClienteKanbanPro = ref('')
const filtroVendedorKanbanPro = ref('')
const densidadKanbanPro = ref('expandida') // 'expandida' | 'compacta'

// Estado exclusivo de interacción 3D en Cardex
const hoveredKardexId = ref(null)
const kardexSoloLevantadas = ref(false)
const kardexLevantarTodas = ref(false)
const kardexPinesManuales = ref(new Set())

const toggleTarjetaKardexManual = (idProyecto) => {
  const next = new Set(kardexPinesManuales.value)
  if (next.has(idProyecto)) {
    next.delete(idProyecto)
  } else {
    next.add(idProyecto)
  }
  kardexPinesManuales.value = next
}

// formatIsoToDdMmYyyy already defined above

const formatIsoToDdMm = (iso) => {
  if (!iso) return '—'
  const str = String(iso).trim().slice(0, 10)
  if (str.includes('-')) {
    const parts = str.split('-')
    if (parts.length >= 3 && parts[1] && parts[2]) {
      return `${parts[2].padStart(2, '0')}/${parts[1].padStart(2, '0')}`
    }
  } else if (str.includes('/')) {
    const parts = str.split('/')
    if (parts.length >= 2 && parts[0] && parts[1]) {
      return `${parts[0].padStart(2, '0')}/${parts[1].padStart(2, '0')}`
    }
  }
  return '—'
}

const getFichaOperativa = (p) => {
  if (!p) {
    return {
      esSoloRigger: false,
      esRental: false,
      fechaVentaIso: '',
      fechaEjecIniIso: '',
      fechaEjecFinIso: '',
      fechaVentaLabel: '—',
      fechaVenta: '—',
      fechaEjecIniLabel: 'Por definir',
      fechaEjecFinLabel: 'Por definir',
      fechaEjecLabel: 'Por definir',
      fechaEjecRango: 'Por definir',
      fechaVentaCorto: '—',
      fechaEjecIniCorto: 'S/F',
      equipoNombre: '',
      equipoLabel: 'Sin Equipo',
      equipo: 'Sin Equipo',
      operadorNombre: '',
      operadorLabel: '⚠️ Sin Operador',
      operador: '⚠️ Sin Operador',
      sinOperador: true,
      riggerNombre: '',
      riggerLabel: 'No requerido',
      rigger: 'No requerido',
      faltaRigger: false,
      requiereRigger: false
    }
  }

  const crm = p.json_field?.crm_v1 || {}
  const ej = p.json_field?.ejecucion_v1 || {}
  const lineas = Array.isArray(crm.lineas_servicio) ? crm.lineas_servicio : []
  const repList = getReportsProyecto(p.id_proyecto)

  // 1. Detectar si es Servicio Solo Rigger / Solo Personal Certificado o Servicio RENTAL (sin operador)
  const esRental = Boolean(
    p.es_rental === true ||
    p.sin_operador === true ||
    String(crm.categoria_servicio || '').toUpperCase() === 'RENTAL' ||
    String(crm.linea_servicio || '').toUpperCase() === 'RENTAL' ||
    crm.sin_operador === true ||
    (lineas.length > 0 && lineas.some(l => String(l.categoria_servicio || l.linea_servicio || l.tipo || '').toUpperCase() === 'RENTAL' || l.sin_operador === true))
  )

  const esSoloRigger = Boolean(
    crm.modalidad_tarifa === 'SOLO_RIGGER' ||
    crm.requiere_maquinaria === false ||
    (lineas.length > 0 && lineas.every(l => {
      const t = String(l.tipo || l.categoria || '').toUpperCase().trim()
      const s = String(l.subcategoria || '').toUpperCase().trim()
      if (t !== '' && !t.includes('PERSONAL')) return false
      return t.includes('PERSONAL') || s === 'RIGGER' || s === 'PREVENCIONISTA'
    }))
  )

  // 2. Resolver Fecha de Venta y Ventana de Ejecución (jamás disfrazar fecha_creacion como fecha de ejecución)
  const rawVenta = p.fecha_creacion || p.fecha_plan_ini
  const rawEjecIni = getFechaInicioProyecto(p)
  const rawEjecFin = getFechaFinProyecto(p) || rawEjecIni

  const fechaVentaIso = toLocalIsoDate(rawVenta)
  const fechaEjecIniIso = toLocalIsoDate(rawEjecIni)
  let fechaEjecFinIso = toLocalIsoDate(rawEjecFin) || fechaEjecIniIso
  if (fechaEjecIniIso && fechaEjecFinIso && fechaEjecFinIso < fechaEjecIniIso) {
    fechaEjecFinIso = fechaEjecIniIso
  }

  // 3. Resolver Equipo / Patente (principal + auxiliares/fletes)
  const extraEq = Array.isArray(ej.equipos_extra) ? ej.equipos_extra.find(ex => ex && typeof ex === 'object' && ex.id_equipo) : null
  const detEq = Array.isArray(ej.equipos_detalle) ? ej.equipos_detalle.find(ed => ed && typeof ed === 'object' && ed.id_equipo) : null
  const allEqIds = new Set()
  if (ej.equipo_id) allEqIds.add(Number(ej.equipo_id))
  lineas.forEach(l => { if (l.equipo_asignado_id) allEqIds.add(Number(l.equipo_asignado_id)); if (l.id_equipo) allEqIds.add(Number(l.id_equipo)) })
  if (Array.isArray(ej.equipos_ids)) ej.equipos_ids.forEach(id => { if (id) allEqIds.add(Number(id)) })
  if (Array.isArray(ej.flota_traslado_ids)) ej.flota_traslado_ids.forEach(id => { if (id) allEqIds.add(Number(id)) })
  if (Array.isArray(ej.equipos_detalle)) ej.equipos_detalle.forEach(ed => { if (ed?.id_equipo) allEqIds.add(Number(ed.id_equipo)) })
  if (Array.isArray(ej.equipos_extra)) ej.equipos_extra.forEach(ex => { if (ex?.id_equipo) allEqIds.add(Number(ex.id_equipo)) })
  if (Array.isArray(ej.recursos_asignados?.equipos)) ej.recursos_asignados.equipos.forEach(re => { if (re?.id_equipo || re?.id) allEqIds.add(Number(re.id_equipo || re.id)) })

  const equiposNombres = []
  if (Array.isArray(p.equipos_asignados) && p.equipos_asignados.length > 0) {
    p.equipos_asignados.forEach(eqObj => {
      const desc = eqObj.modelo || eqObj.marca || ''
      const lbl = `[${eqObj.patente}] ${desc}`.trim()
      if (lbl && !equiposNombres.includes(lbl)) equiposNombres.push(lbl)
    })
  } else if (flotaEquiposMaster.value.length > 0) {
    allEqIds.forEach(id => {
      const eqObj = flotaEquiposMaster.value.find(e => Number(e.id_equipo) === Number(id))
      if (eqObj) {
        const lbl = `[${eqObj.patente}] ${eqObj.nombre_equipo || eqObj.modelo || ''}`.trim()
        if (lbl && !equiposNombres.includes(lbl)) equiposNombres.push(lbl)
      }
    })
  }

  let equipoNombre = ''
  if (esSoloRigger) {
    equipoNombre = 'Solo Rigger (Sin Máquina)'
  } else if (Array.isArray(p.equipos_asignados) && p.equipos_asignados.length > 0) {
    const eqP = p.equipos_asignados.find(e => e.seccion_asignacion === 'PRINCIPAL' || e.genera_report_diario) || p.equipos_asignados[0]
    if (eqP) {
      const desc = eqP.modelo || eqP.marca || ''
      equipoNombre = `[${eqP.patente}] ${desc}`.trim()
    }
  } else {
    const idEq = ej.equipo_id ||
      lineas.find(l => l.equipo_asignado_id)?.equipo_asignado_id ||
      detEq?.id_equipo ||
      extraEq?.id_equipo ||
      (Array.isArray(ej.equipos_ids) ? ej.equipos_ids[0] : null) ||
      (Array.isArray(ej.flota_traslado_ids) ? ej.flota_traslado_ids[0] : null) ||
      ej.recursos_asignados?.equipos?.[0]?.id_equipo ||
      ej.recursos_asignados?.equipos?.[0]?.id
    if (idEq && flotaEquiposMaster.value.length > 0) {
      const eqObj = flotaEquiposMaster.value.find(e => Number(e.id_equipo) === Number(idEq))
      if (eqObj) {
        equipoNombre = `[${eqObj.patente}] ${eqObj.nombre_equipo || eqObj.modelo || ''}`.trim()
      }
    }
    if (!equipoNombre && equiposNombres.length > 0) {
      equipoNombre = equiposNombres[0]
    }
    if (!equipoNombre) {
      const pat = repList[0]?.equipo_patente || ej.patente_grua || lineas.find(l => l.patente)?.patente || detEq?.patente
      if (pat) equipoNombre = `[${pat}]`
    }
    if (equipoNombre && !equiposNombres.includes(equipoNombre)) {
      equiposNombres.unshift(equipoNombre)
    }
  }
  const lineaEquipoComercial = lineas.find(l => {
    const t = String(l.tipo || l.categoria || '').toUpperCase().trim()
    return t !== '' && !t.includes('PERSONAL') && !t.includes('TRASLADO') && !t.includes('FLETE')
  })
  const reqEquipoComercial = lineaEquipoComercial?.subcategoria || lineaEquipoComercial?.tipo || lineaEquipoComercial?.descripcion || crm.familia_servicio
  const equipoLabel = equipoNombre || (reqEquipoComercial ? `Req: ${reqEquipoComercial}` : '⚠️ Sin Equipo')

  // 4. Resolver Operador
  let operadorNombre = ''
  if (!esSoloRigger && !esRental) {
    // SSOT Relacional: tpry_rel_persona (Operador / Chofer)
    const relOp = Array.isArray(p.personas_asignadas)
      ? p.personas_asignadas.find(per => /operador|chofer|conductor/i.test(per.rol_asignado || ''))
      : null
    if (relOp?.nombre_completo) {
      operadorNombre = relOp.nombre_completo
    } else {
      const idOp = ej.operador_id ||
        lineas.find(l => l.operador_asignado_id)?.operador_asignado_id ||
        extraEq?.chofer_id ||
        ej.chofer_id ||
        ej.tripulacion_asignada?.find(t => /operador|chofer|conductor/i.test(t.rol || t.cargo || ''))?.id_user
      if (idOp && mapaUsuarios.value.has(Number(idOp))) {
        operadorNombre = mapaUsuarios.value.get(Number(idOp))
      } else {
        operadorNombre = repList[0]?.operador_nombre || ej.operador_nombre || ''
      }
    }
  }
  const sinOperador = !esSoloRigger && !esRental && !operadorNombre
  const operadorLabel = esSoloRigger
    ? 'No aplica (Solo Rigger)'
    : (esRental ? 'RENTAL · SIN OPERADOR' : (operadorNombre || '⚠️ Sin Operador'))

  // 5. Resolver Rigger
  let riggerNombre = ''
  // SSOT Relacional: tpry_rel_persona (Rigger)
  const relRig = Array.isArray(p.personas_asignadas)
    ? p.personas_asignadas.find(per => /rigger/i.test(per.rol_asignado || ''))
    : null
  if (relRig?.nombre_completo) {
    riggerNombre = relRig.nombre_completo
  } else {
    const espRigger = Array.isArray(ej.especialistas_terreno)
      ? ej.especialistas_terreno.find(e => /rigger/i.test(e.cargo || e.rol || ''))
      : null
    const tripRigger = Array.isArray(ej.tripulacion_asignada)
      ? ej.tripulacion_asignada.find(t => /rigger/i.test(t.rol || t.cargo || ''))
      : null
    const idRg = ej.rigger_id ||
      lineas.find(l => l.rigger_asignado_id)?.rigger_asignado_id ||
      espRigger?.id_user ||
      tripRigger?.id_user
    if (idRg && mapaUsuarios.value.has(Number(idRg))) {
      riggerNombre = mapaUsuarios.value.get(Number(idRg))
    } else {
      riggerNombre = espRigger?.nombre_completo || espRigger?.nombre || tripRigger?.nombre_completo || tripRigger?.nombre || ''
    }
  }

  const requiereRigger = Boolean(
    esSoloRigger ||
    crm.requiere_rigger === true ||
    lineas.some(l => l.requiere_rigger === true) ||
    riggerNombre
  )
  const faltaRigger = requiereRigger && !riggerNombre
  const riggerLabel = riggerNombre
    ? riggerNombre
    : (requiereRigger ? '⚠️ Falta Rigger' : 'No requerido')

  const fechaVentaLabel = formatIsoToDdMmYyyy(fechaVentaIso)
  const fechaEjecIniLabel = fechaEjecIniIso ? formatIsoToDdMmYyyy(fechaEjecIniIso) : 'Por definir'
  const fechaEjecFinLabel = fechaEjecFinIso ? formatIsoToDdMmYyyy(fechaEjecFinIso) : 'Por definir'
  const fechaEjecRango = !fechaEjecIniIso
    ? 'Por definir'
    : (fechaEjecFinIso && fechaEjecFinIso !== fechaEjecIniIso
        ? `${fechaEjecIniLabel} ➔ ${fechaEjecFinLabel}`
        : fechaEjecIniLabel)

  return {
    esSoloRigger,
    esRental,
    equiposIds: Array.from(allEqIds),
    fechaVentaIso,
    fechaEjecIniIso,
    fechaEjecFinIso,
    fechaVentaLabel,
    fechaVenta: fechaVentaLabel,
    fechaEjecIniLabel,
    fechaEjecFinLabel,
    fechaEjecLabel: fechaEjecRango,
    fechaEjecRango,
    fechaVentaCorto: formatIsoToDdMm(fechaVentaIso),
    fechaEjecIniCorto: fechaEjecIniIso ? formatIsoToDdMm(fechaEjecIniIso) : 'S/F',
    equipoNombre,
    equiposNombres,
    equipoLabel,
    equipo: equipoLabel,
    operadorNombre,
    operadorLabel,
    operador: operadorLabel,
    sinOperador,
    riggerNombre,
    riggerLabel,
    rigger: riggerLabel,
    faltaRigger,
    requiereRigger
  }
}

const seleccionarPresetFechaPro = (presetId) => {
  presetFechaKanbanPro.value = presetId
  fechaPuntualKardex.value = ''
  const hoy = new Date()
  const toIso = (d) => {
    const yyyy = d.getFullYear()
    const mm = String(d.getMonth() + 1).padStart(2, '0')
    const dd = String(d.getDate()).padStart(2, '0')
    return `${yyyy}-${mm}-${dd}`
  }

  if (presetId === 'TODOS') {
    fechaDesdeKanbanPro.value = ''
    fechaHastaKanbanPro.value = ''
  } else if (presetId === 'HOY') {
    const h = toIso(hoy)
    fechaDesdeKanbanPro.value = h
    fechaHastaKanbanPro.value = h
  } else if (presetId === 'MANANA') {
    const m = new Date(hoy)
    m.setDate(m.getDate() + 1)
    const isoM = toIso(m)
    fechaDesdeKanbanPro.value = isoM
    fechaHastaKanbanPro.value = isoM
  } else if (presetId === 'SEMANA') {
    const d1 = new Date(hoy)
    const day = d1.getDay() || 7
    d1.setDate(d1.getDate() - day + 1)
    const d2 = new Date(d1)
    d2.setDate(d2.getDate() + 6)
    fechaDesdeKanbanPro.value = toIso(d1)
    fechaHastaKanbanPro.value = toIso(d2)
  } else if (presetId === 'MES') {
    const d1 = new Date(hoy.getFullYear(), hoy.getMonth(), 1)
    const d2 = new Date(hoy.getFullYear(), hoy.getMonth() + 1, 0)
    fechaDesdeKanbanPro.value = toIso(d1)
    fechaHastaKanbanPro.value = toIso(d2)
  }
}

const seleccionarFechaPuntualKardex = (iso) => {
  if (fechaPuntualKardex.value === iso) {
    fechaPuntualKardex.value = ''
    presetFechaKanbanPro.value = 'TODOS'
    fechaDesdeKanbanPro.value = ''
    fechaHastaKanbanPro.value = ''
  } else {
    fechaPuntualKardex.value = iso
    presetFechaKanbanPro.value = 'CUSTOM'
    fechaDesdeKanbanPro.value = iso
    fechaHastaKanbanPro.value = iso
  }
}

const limpiarFiltrosKanbanPro = () => {
  presetFechaKanbanPro.value = 'TODOS'
  fechaDesdeKanbanPro.value = ''
  fechaHastaKanbanPro.value = ''
  fechaPuntualKardex.value = ''
  filtroOperadorKanbanPro.value = ''
  filtroRiggerKanbanPro.value = ''
  filtroEquipoKanbanPro.value = ''
  filtroClienteKanbanPro.value = ''
  filtroVendedorKanbanPro.value = ''
  busquedaKanban.value = ''
  kardexLevantarTodas.value = false
  kardexPinesManuales.value = new Set()
}

const todosProyectosTableroList = computed(() => [
  ...preventa.value,
  ...verificacion.value,
  ...asignados.value,
  ...desplazamiento.value,
  ...maniobra.value,
  ...completados.value
])

const totalProyectosTablero = computed(() => todosProyectosTableroList.value.length)

const opcionesOperadoresKanban = computed(() => {
  const s = new Set()
  todosProyectosTableroList.value.forEach(p => {
    const op = getFichaOperativa(p).operadorNombre
    if (op) s.add(op)
  })
  return Array.from(s).sort()
})

const opcionesRiggersKanban = computed(() => {
  const s = new Set()
  todosProyectosTableroList.value.forEach(p => {
    const rg = getFichaOperativa(p).riggerNombre
    if (rg) s.add(rg)
  })
  return Array.from(s).sort()
})

const opcionesEquiposKanban = computed(() => {
  const s = new Set()
  todosProyectosTableroList.value.forEach(p => {
    const f = getFichaOperativa(p)
    if (f.equipoNombre) s.add(f.equipoNombre)
    if (Array.isArray(f.equiposNombres)) {
      f.equiposNombres.forEach(n => { if (n) s.add(n) })
    }
  })
  return Array.from(s).sort()
})

const opcionesClientesKanban = computed(() => {
  const s = new Set()
  todosProyectosTableroList.value.forEach(p => {
    if (p.nombre_cliente) s.add(p.nombre_cliente)
  })
  return Array.from(s).sort()
})

const opcionesVendedoresKanban = computed(() => {
  const s = new Set()
  todosProyectosTableroList.value.forEach(p => {
    const v = getNombreVendedor(p)
    if (v) s.add(v)
  })
  return Array.from(s).sort()
})

const fechasDisponiblesKardex = computed(() => {
  const counts = new Map()
  todosProyectosTableroList.value.forEach(p => {
    const f = getFichaOperativa(p)
    const iso = tipoFechaKanbanPro.value === 'EJECUCION' ? f.fechaEjecIniIso : f.fechaVentaIso
    if (iso && String(iso).length >= 10 && !String(iso).endsWith('-')) {
      counts.set(iso, (counts.get(iso) || 0) + 1)
    }
  })
  return Array.from(counts.entries())
    .sort((a, b) => b[0].localeCompare(a[0]))
    .slice(0, 14)
    .map(([iso, count]) => ({
      iso,
      label: formatIsoToDdMm(iso),
      count
    }))
    .filter(it => it.label && it.label !== '—' && !it.label.startsWith('/'))
})

const tieneFiltrosActivosKanbanPro = computed(() => {
  return Boolean(
    presetFechaKanbanPro.value !== 'TODOS' ||
    fechaDesdeKanbanPro.value ||
    fechaHastaKanbanPro.value ||
    filtroOperadorKanbanPro.value ||
    filtroRiggerKanbanPro.value ||
    filtroEquipoKanbanPro.value ||
    filtroClienteKanbanPro.value ||
    filtroVendedorKanbanPro.value ||
    busquedaKanban.value.trim()
  )
})

const tieneCriterioActivoKardex = computed(() => {
  return Boolean(
    tieneFiltrosActivosKanbanPro.value ||
    fechaPuntualKardex.value ||
    kardexLevantarTodas.value ||
    kardexPinesManuales.value.size > 0
  )
})

const coincideFiltrosKanbanPro = (p) => {
  if (!p) return false
  if (filtroTipoProyecto.value === 'INTERNOS' && !esProyectoInterno(p)) return false
  if (filtroTipoProyecto.value === 'COMERCIALES' && esProyectoInterno(p)) return false

  const ficha = getFichaOperativa(p)

  // 1. Búsqueda de texto enriquecida (incluye Operador, Rigger, Equipo principal y auxiliares, Folio, Cliente, Obra)
  if (busquedaKanban.value.trim()) {
    const q = busquedaKanban.value.trim().toLowerCase()
    const hayMatchTexto =
      coincideBusqueda(p, q) ||
      ficha.operadorLabel.toLowerCase().includes(q) ||
      ficha.riggerLabel.toLowerCase().includes(q) ||
      ficha.equipoLabel.toLowerCase().includes(q) ||
      (Array.isArray(ficha.equiposNombres) && ficha.equiposNombres.some(n => n.toLowerCase().includes(q)))
    if (!hayMatchTexto) return false
  }

  // 2. Filtro por Fecha (Ejecución o Venta)
  if (fechaDesdeKanbanPro.value || fechaHastaKanbanPro.value) {
    const rawDesde = fechaDesdeKanbanPro.value || '0000-01-01'
    const rawHasta = fechaHastaKanbanPro.value || '9999-12-31'
    const [desde, hasta] =
      fechaDesdeKanbanPro.value && fechaHastaKanbanPro.value && rawDesde > rawHasta
        ? [rawHasta, rawDesde]
        : [rawDesde, rawHasta]
    if (tipoFechaKanbanPro.value === 'VENTA') {
      if (!ficha.fechaVentaIso) return false
      if (ficha.fechaVentaIso < desde || ficha.fechaVentaIso > hasta) return false
    } else {
      const ini = ficha.fechaEjecIniIso
      const fin = ficha.fechaEjecFinIso || ini
      if (!ini) return false
      // Traslape de rangos: [ini, fin] se solapa con [desde, hasta]
      if (fin < desde || ini > hasta) return false
    }
  }

  // 3. Filtro por Operador
  if (filtroOperadorKanbanPro.value) {
    if (filtroOperadorKanbanPro.value === '__SIN_OPERADOR__') {
      if (!ficha.sinOperador) return false
    } else if (ficha.operadorNombre !== filtroOperadorKanbanPro.value) {
      return false
    }
  }

  // 4. Filtro por Rigger
  if (filtroRiggerKanbanPro.value) {
    if (filtroRiggerKanbanPro.value === '__SOLO_RIGGER__') {
      if (!ficha.esSoloRigger) return false
    } else if (filtroRiggerKanbanPro.value === '__FALTA_RIGGER__') {
      if (!ficha.faltaRigger) return false
    } else if (ficha.riggerNombre !== filtroRiggerKanbanPro.value) {
      return false
    }
  }

  // 5. Filtro por Equipo / Patente (principal o auxiliar/flete)
  if (filtroEquipoKanbanPro.value) {
    const matchEq = ficha.equipoNombre === filtroEquipoKanbanPro.value ||
      (Array.isArray(ficha.equiposNombres) && ficha.equiposNombres.includes(filtroEquipoKanbanPro.value))
    if (!matchEq) return false
  }

  // 6. Filtro por Cliente
  if (filtroClienteKanbanPro.value && p.nombre_cliente !== filtroClienteKanbanPro.value) {
    return false
  }

  // 7. Filtro por Ejecutivo Comercial
  if (filtroVendedorKanbanPro.value && getNombreVendedor(p) !== filtroVendedorKanbanPro.value) {
    return false
  }

  return true
}

const columnasKanbanPro = computed(() => {
  const defs = [
    {
      id: 'preventa',
      titulo: 'Requerimiento Registrado',
      subtab: 'comercial',
      esOperativa: false,
      borderTopClass: 'border-[#6366f1]',
      dotClass: 'bg-[#6366f1]',
      badgeCountClass: 'text-[#818cf8] border-[#6366f1]/30',
      codeTextClass: 'text-[#818cf8]',
      etiquetaPie: 'Preventa',
      source: preventa.value
    },
    {
      id: 'verificacion',
      titulo: 'En Verificación Operaciones',
      subtab: 'validacion',
      esOperativa: false,
      borderTopClass: 'border-amber-500',
      dotClass: 'bg-amber-500',
      badgeCountClass: 'text-amber-400 border-amber-500/30',
      codeTextClass: 'text-amber-400',
      etiquetaPie: 'Validación',
      source: verificacion.value
    },
    {
      id: 'asignacion',
      titulo: 'En Asignación Recursos',
      subtab: 'asignacion',
      esOperativa: true,
      borderTopClass: 'border-blue-500',
      dotClass: 'bg-blue-500',
      badgeCountClass: 'text-blue-400 border-blue-500/30',
      codeTextClass: 'text-blue-400',
      etiquetaPie: 'Asignando OT',
      source: asignados.value
    },
    {
      id: 'preparacion',
      titulo: 'En Preparación Operaciones',
      subtab: 'preparacion_salida',
      esOperativa: true,
      borderTopClass: 'border-cyan-500',
      dotClass: 'bg-cyan-400',
      badgeCountClass: 'text-cyan-400 border-cyan-500/30',
      codeTextClass: 'text-cyan-400',
      etiquetaPie: 'Patio / Salida',
      source: desplazamiento.value
    },
    {
      id: 'ejecucion',
      titulo: 'En Ejecución / Faena',
      subtab: 'reports',
      esOperativa: true,
      borderTopClass: 'border-purple-400',
      dotClass: 'bg-purple-400',
      badgeCountClass: 'text-purple-300 border-purple-500/30',
      codeTextClass: 'text-purple-300',
      etiquetaPie: 'Izaje / Faena',
      source: maniobra.value
    },
    {
      id: 'finalizado',
      titulo: 'Finalizado / Contabilidad',
      subtab: 'liquidacion',
      esOperativa: true,
      borderTopClass: 'border-emerald-500',
      dotClass: 'bg-emerald-400',
      badgeCountClass: 'text-emerald-300 border-emerald-500/30',
      codeTextClass: 'text-emerald-400',
      etiquetaPie: 'Liquidación & EDP',
      source: completados.value
    }
  ]

  return defs.map(col => ({
    ...col,
    totalSinFiltro: col.source.length,
    items: col.source.filter(p => coincideFiltrosKanbanPro(p))
  }))
})

const totalCoincidenciasKanbanPro = computed(() => {
  return columnasKanbanPro.value.reduce((acc, col) => acc + col.items.length, 0)
})

// Lógica de elevación 3D en Cardex:
// Una tarjeta se levanta si hay algún filtro/criterio activo y la tarjeta coincide con él,
// o si el usuario hizo clic/hover sobre ella, o si activó "Levantar todas".
const esTarjetaCoincidenteCriterio = (p) => {
  if (!tieneFiltrosActivosKanbanPro.value) return false
  return coincideFiltrosKanbanPro(p)
}

const esTarjetaLevantadaKardex = (p) => {
  if (!p) return false
  if (kardexLevantarTodas.value) return true
  if (hoveredKardexId.value === p.id_proyecto) return true
  if (kardexPinesManuales.value.has(p.id_proyecto)) return true
  if (tieneFiltrosActivosKanbanPro.value && coincideFiltrosKanbanPro(p)) return true
  return false
}

const columnasKardex3D = computed(() => {
  return columnasKanbanPro.value.map(col => {
    const baseList = col.source.filter(p => {
      if (filtroTipoProyecto.value === 'INTERNOS' && !esProyectoInterno(p)) return false
      if (filtroTipoProyecto.value === 'COMERCIALES' && esProyectoInterno(p)) return false
      return true
    })
    const itemsVisibles = kardexSoloLevantadas.value
      ? baseList.filter(p => esTarjetaLevantadaKardex(p))
      : baseList
    const levantadasCount = baseList.filter(p => esTarjetaLevantadaKardex(p)).length
    return {
      ...col,
      items: itemsVisibles,
      levantadasCount
    }
  })
})

const totalLevantadasKardex = computed(() => {
  return columnasKardex3D.value.reduce((acc, col) => acc + col.levantadasCount, 0)
})


const etapaComercialQuery = computed(() => {
  const et = String(route.query.etapa || '').trim().toLowerCase()
  return et === 'cotizacion' ? 'cotizacion' : 'ejecucion'
})

const atenderDeepLinkQuery = async () => {
  const viewParam = String(route.query.view || '').trim().toLowerCase()
  if (['comercial', 'kanban', 'kardex', 'pmo', 'gantt', 'contabilidad'].includes(viewParam)) {
    activeView.value = viewParam
  } else if (!viewParam && esComercialSinPmo.value) {
    activeView.value = 'comercial'
  }
  if (route.query.id_proyecto) {
    const accionParam = String(route.query.accion || '').trim().toLowerCase()
    if (accionParam === 'caratula' || accionParam === 'edp') {
      const idEdpQuery = route.query.id_edp ? Number(route.query.id_edp) : null
      await abrirCaratulaEdpPMO(Number(route.query.id_proyecto), idEdpQuery)
    } else if (accionParam === 'its') {
      abrirItsModalPMO(Number(route.query.id_proyecto))
    } else {
      abrirProyecto(route.query.id_proyecto, route.query.subtab)
    }
  }
}

watch(
  () => [route.query.id_proyecto, route.query.view, route.query.accion, route.query.id_edp],
  async ([newId, newView, newAccion, newIdEdp], [oldId, oldView, oldAccion, oldIdEdp]) => {
    if (newId !== oldId || newView !== oldView || newAccion !== oldAccion || newIdEdp !== oldIdEdp) {
      await atenderDeepLinkQuery()
    }
  }
)

onMounted(async () => {
  await Promise.allSettled([cargarProyectos(), cargarPendientesAnalista()])
  await atenderDeepLinkQuery()
})
</script>

<style scoped>
/* =========================================================================
   ESTILOS DE VISTA CARDEX (TARJETERO INDEXADO)
   ========================================================================= */
.kardex-cabinet-column {
  background: linear-gradient(180deg, #0d1428 0%, #070b16 100%);
  box-shadow: inset 0 2px 12px rgba(0, 0, 0, 0.75);
}

.kardex-drawer-viewport {
  perspective: 1100px;
  transform-style: preserve-3d;
}

.kardex-card-3d {
  position: relative;
  transform-origin: bottom center;
  transition:
    transform 0.36s cubic-bezier(0.22, 1, 0.36, 1),
    margin 0.32s cubic-bezier(0.22, 1, 0.36, 1),
    opacity 0.25s ease,
    filter 0.25s ease;
}

/* Estado Reposo: Ficha guardada en el cajón mostrando la ceja superior */
.kardex-card-3d.is-resting {
  transform: rotateX(-16deg) scale(0.975);
  margin-bottom: -3px;
  box-shadow: 0 -4px 10px rgba(0, 0, 0, 0.65);
}

.kardex-card-3d.is-resting .kardex-tab-header {
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  border-bottom-left-radius: 0.375rem;
  border-bottom-right-radius: 0.375rem;
}

/* Fichas no coincidentes cuando hay un criterio activo se atenúan */
.kardex-card-3d.is-resting.is-dimmed {
  opacity: 0.38;
  transform: rotateX(-22deg) scale(0.94);
  filter: saturate(0.5);
}

/* Estado Levantado: La ficha emerge y despliega su cuerpo completo */
.kardex-card-3d.is-lifted {
  transform: translateY(-6px) translateZ(28px) rotateX(0deg) scale(1.015);
  margin-top: 8px;
  margin-bottom: 12px;
  opacity: 1 !important;
  filter: none !important;
}

.kardex-card-body {
  animation: kardexUnfold 0.28s cubic-bezier(0.22, 1, 0.36, 1) forwards;
}

@keyframes kardexUnfold {
  from {
    opacity: 0;
    transform: translateY(-6px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}
</style>

