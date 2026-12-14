<template>
  <div class="space-y-3 text-left">
    <!-- Barra Superior de Filtros y Controles -->
    <div class="bg-[#0f1629] border border-white/10 rounded-xl p-3 flex flex-col xl:flex-row xl:items-center justify-between gap-3 shadow-lg">
      <div class="flex flex-wrap items-center gap-2">
        <div class="flex items-center gap-2 mr-2">
          <span class="text-sm font-black uppercase text-white tracking-wider">
            {{ embeddedPmo ? 'Matriz Ejecutiva O2C & Cierre 4 Pilares' : 'Seguimiento Comercial (Order-to-Cash)' }}
          </span>
          <span class="text-[10px] font-mono px-2 py-0.5 rounded bg-blue-500/15 text-blue-300 border border-blue-500/30">
            {{ modoEtapa === 'COTIZACION' ? `${cotizacionesFiltradas.length} Cot.` : `${procesosFiltrados.length} OTs` }}
          </span>
        </div>

        <!-- Selector de Etapa en Vista Comercial: Ejecución/EDP vs Etapa de Cotización (REQ-1234) -->
        <div v-if="!embeddedPmo" class="flex items-center bg-[#070b14] p-0.5 rounded-lg border border-white/10 text-[11px]">
          <button
            @click="cambiarModoEtapa('EJECUCION_EDP')"
            class="px-2.5 py-1 rounded-md font-bold transition-all cursor-pointer flex items-center gap-1.5"
            :class="modoEtapa === 'EJECUCION_EDP' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-white'"
            title="Flujo principal de Servicios en Ejecución, Estados de Pago (EDP) y Facturación"
          >
            <span>💼</span>
            <span>Ejecución & EDP ({{ procesosBase.length }})</span>
          </button>
          <button
            @click="cambiarModoEtapa('COTIZACION')"
            class="px-2.5 py-1 rounded-md font-bold transition-all cursor-pointer flex items-center gap-1.5"
            :class="modoEtapa === 'COTIZACION' ? 'bg-amber-500 text-slate-950 font-black shadow' : 'text-amber-300/90 hover:text-white'"
            title="Requerimientos en Etapa de Cotización / Preventa (separados del flujo EDP)"
          >
            <span>📝</span>
            <span>Etapa de Cotización ({{ cotizacionesBase.length }})</span>
          </button>
        </div>

        <!-- Selector Ejecutivo (Solo perfiles globales) -->
        <select
          v-if="puedeVerTodosEjecutivos"
          v-model="filtroEjecutivo"
          class="bg-[#070b14] border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-blue-500 cursor-pointer"
        >
          <option value="TODOS">👤 Todos los Ejecutivos</option>
          <option v-for="v in listaEjecutivos" :key="v" :value="v">{{ v }}</option>
        </select>
      </div>

      <!-- Rango de Fechas + Toggle Archivados Biblioteca + Buscador Omnibox -->
      <div class="flex flex-wrap items-center gap-2 ml-auto">
        <div class="flex items-center bg-[#070b14] p-0.5 rounded-lg border border-white/10 text-[11px]">
          <button
            v-for="p in [
              { id: 'TODAS', label: 'Todas' },
              { id: 'ESTE_MES', label: 'Este Mes' },
              { id: 'MES_ANTERIOR', label: 'Mes Anterior' }
            ]"
            :key="p.id"
            @click="aplicarPresetFecha(p.id)"
            class="px-2 py-1 rounded-md font-bold transition-all cursor-pointer"
            :class="presetFecha === p.id ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'"
          >
            {{ p.label }}
          </button>
        </div>

        <div class="flex items-center gap-1.5 bg-[#070b14] px-2 py-1 rounded-lg border border-white/10 text-[11px]">
          <input v-model="fechaDesde" @change="onChangeRangoFecha" type="date" class="bg-transparent text-white font-mono focus:outline-none" />
          <span class="text-slate-600">➔</span>
          <input v-model="fechaHasta" @change="onChangeRangoFecha" type="date" class="bg-transparent text-white font-mono focus:outline-none" />
          <button
            v-if="fechaDesde || fechaHasta"
            type="button"
            @click="aplicarPresetFecha('TODAS')"
            class="text-slate-400 hover:text-white text-xs px-1 cursor-pointer"
            title="Limpiar rango de fechas"
          >
            ✕
          </button>
        </div>

        <button
          v-if="!embeddedPmo"
          @click="irANuevaCotizacion"
          class="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-indigo-600/20 hover:bg-indigo-600 text-indigo-300 hover:text-white border border-indigo-500/30 transition-all cursor-pointer"
          title="Crear nueva oportunidad / cotización en CRM"
        >
          + Nueva Cotización
        </button>

        <button
          @click="router.push({ path: '/documentos', query: { dim: 'biblioteca' } })"
          class="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-[#070b14] text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/15 transition-all cursor-pointer flex items-center gap-1.5"
          title="Consultar procesos certificados REF 4/4 archivados en Biblioteca"
        >
          <span>📚</span>
          <span>Biblioteca REF ↗</span>
        </button>

        <button
          @click="cargarDatos"
          :disabled="cargando"
          class="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-white/5 hover:bg-white/10 text-slate-300 border border-white/10 cursor-pointer disabled:opacity-50"
          title="Actualizar datos en tiempo real"
        >
          {{ cargando ? '⏳' : '🔄' }}
        </button>

        <!-- Buscador Omnibox -->
        <div class="relative w-full sm:w-72 ml-auto">
          <span class="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none text-xs">🔍</span>
          <input
            v-model="busqueda"
            type="text"
            placeholder="Buscar OT, cliente, faena, EDP, DTE..."
            @keydown.esc="busqueda = ''"
            class="w-full bg-[#070b14] border border-white/10 rounded-lg pl-8 pr-7 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
          />
          <button
            v-if="busqueda"
            type="button"
            @click="busqueda = ''"
            class="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white text-xs cursor-pointer"
            title="Limpiar búsqueda"
          >
            ✕
          </button>
        </div>
      </div>
    </div>

    <!-- VISTA DEDICADA: ETAPA DE COTIZACIÓN / PREVENTA (SEPARADA DE EDP) -->
    <template v-if="modoEtapa === 'COTIZACION' && !embeddedPmo">
      <div class="grid grid-cols-2 md:grid-cols-4 gap-2.5">
        <button
          @click="filtroEstadoCot = 'TODOS'"
          class="text-left p-3 rounded-xl border transition-all cursor-pointer"
          :class="filtroEstadoCot === 'TODOS' ? 'bg-amber-950/50 border-amber-400 ring-1 ring-amber-400/40' : 'bg-[#0f1629] border-white/10 hover:border-amber-500/40'"
        >
          <div class="flex items-center justify-between text-[10px] font-bold uppercase text-amber-300">
            <span>📝 Total en Cotización</span>
            <span class="font-mono bg-amber-500/15 px-1.5 py-0.5 rounded">{{ cotizacionesBase.length }}</span>
          </div>
          <div class="mt-1 text-base font-black font-mono text-white">{{ formatCLP(kpisCotizacion.montoTotal) }}</div>
          <div class="text-[10px] text-slate-400 mt-0.5">Pipeline Preventa activo</div>
        </button>

        <button
          @click="filtroEstadoCot = filtroEstadoCot === '1' ? 'TODOS' : '1'"
          class="text-left p-3 rounded-xl border transition-all cursor-pointer"
          :class="filtroEstadoCot === '1' ? 'bg-indigo-950/60 border-indigo-400 ring-1 ring-indigo-400/40' : 'bg-[#0f1629] border-white/10 hover:border-indigo-500/40'"
        >
          <div class="flex items-center justify-between text-[10px] font-bold uppercase text-indigo-300">
            <span>🌱 Oportunidad Registrada</span>
            <span class="font-mono bg-indigo-500/15 px-1.5 py-0.5 rounded">{{ kpisCotizacion.registradasCount }}</span>
          </div>
          <div class="mt-1 text-base font-black font-mono text-white">{{ formatCLP(kpisCotizacion.registradasMonto) }}</div>
          <div class="text-[10px] text-slate-400 mt-0.5">Estado 1 · Levantamiento</div>
        </button>

        <button
          @click="filtroEstadoCot = filtroEstadoCot === '2' ? 'TODOS' : '2'"
          class="text-left p-3 rounded-xl border transition-all cursor-pointer"
          :class="filtroEstadoCot === '2' ? 'bg-blue-950/60 border-blue-400 ring-1 ring-blue-400/40' : 'bg-[#0f1629] border-white/10 hover:border-blue-500/40'"
        >
          <div class="flex items-center justify-between text-[10px] font-bold uppercase text-blue-300">
            <span>📄 En Cotización</span>
            <span class="font-mono bg-blue-500/15 px-1.5 py-0.5 rounded">{{ kpisCotizacion.cotizandoCount }}</span>
          </div>
          <div class="mt-1 text-base font-black font-mono text-white">{{ formatCLP(kpisCotizacion.cotizandoMonto) }}</div>
          <div class="text-[10px] text-slate-400 mt-0.5">Estado 2 · Propuesta comercial</div>
        </button>

        <button
          @click="filtroEstadoCot = filtroEstadoCot === 'PENDIENTE_ENVIO' ? 'TODOS' : 'PENDIENTE_ENVIO'"
          class="text-left p-3 rounded-xl border transition-all cursor-pointer"
          :class="filtroEstadoCot === 'PENDIENTE_ENVIO' ? 'bg-emerald-950/60 border-emerald-400 ring-1 ring-emerald-400/40' : 'bg-[#0f1629] border-white/10 hover:border-emerald-500/40'"
        >
          <div class="flex items-center justify-between text-[10px] font-bold uppercase text-emerald-300">
            <span>📩 Enviadas / Pendientes</span>
            <span class="font-mono bg-emerald-500/15 px-1.5 py-0.5 rounded">{{ kpisCotizacion.enviadasCount }} / {{ kpisCotizacion.pendientesEnvioCount }}</span>
          </div>
          <div class="mt-1 text-base font-black font-mono text-white">{{ kpisCotizacion.pendientesEnvioCount }} sin enviar</div>
          <div class="text-[10px] text-slate-400 mt-0.5">Seguimiento de envío al cliente</div>
        </button>
      </div>

      <div class="bg-[#0f1629] border border-white/10 rounded-xl overflow-hidden shadow-xl">
        <div v-if="cargando" class="p-12 text-center text-slate-400 text-xs">
          ⏳ Cargando requerimientos en Etapa de Cotización...
        </div>
        <div v-else class="overflow-x-auto max-h-[calc(100vh-340px)]">
          <table class="w-full text-left text-xs border-collapse">
            <thead class="bg-[#070b14] text-slate-400 uppercase text-[10px] tracking-wider font-bold border-b border-white/10 sticky top-0 z-10 select-none">
              <tr>
                <th class="py-2.5 px-3">1. Código / Cliente / Obra</th>
                <th class="py-2.5 px-3">2. Creación & Ventana Planificada</th>
                <th class="py-2.5 px-3 text-center">3. Estado Preventa</th>
                <th class="py-2.5 px-3">4. Servicio / Familia</th>
                <th class="py-2.5 px-3 text-right">5. Monto Cotizado ($)</th>
                <th class="py-2.5 px-3 text-center">6. Envío Cliente</th>
                <th class="py-2.5 px-3 text-right">7. Acciones</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-white/5 text-slate-300">
              <tr v-for="c in cotizacionesFiltradas" :key="c.id_proyecto" class="hover:bg-white/5 transition-colors">
                <td class="py-2.5 px-3 max-w-[260px]">
                  <div class="flex items-center gap-1.5">
                    <span class="font-mono font-bold text-amber-300 text-xs">{{ c.codi_proyecto }}</span>
                    <span class="text-[9px] px-1.5 py-0.2 rounded bg-white/5 text-slate-400 font-bold">{{ c.empresa_emisora }}</span>
                  </div>
                  <div class="font-bold text-white text-xs truncate" :title="c.cliente_nombre">{{ c.cliente_nombre }}</div>
                  <div class="text-[10px] text-slate-400 truncate" :title="c.obra_nombre">{{ c.obra_nombre }}</div>
                  <div v-if="puedeVerTodosEjecutivos" class="text-[10px] text-cyan-300/90 mt-0.5 truncate">
                    👤 {{ c.vendedor_nombre }}
                  </div>
                </td>
                <td class="py-2.5 px-3 whitespace-nowrap text-[11px] font-mono">
                  <div class="text-slate-300">Creada: {{ formatFecha(c.fecha_creacion) }}</div>
                  <div class="text-[10px] text-slate-500">Plan: {{ formatFecha(c.fecha_inicio) }} ➔ {{ formatFecha(c.fecha_termino) }}</div>
                </td>
                <td class="py-2.5 px-3 text-center whitespace-nowrap">
                  <span
                    class="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded border"
                    :class="c.id_proyecto_estado === 1
                      ? 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30'
                      : 'bg-blue-500/15 text-blue-300 border-blue-500/30'"
                  >
                    {{ c.id_proyecto_estado === 1 ? '🌱 Oportunidad (1)' : '📄 Cotizando (2)' }}
                  </span>
                </td>
                <td class="py-2.5 px-3 text-[11px] text-slate-300 max-w-[180px] truncate" :title="c.familia_servicio">
                  {{ c.familia_servicio }}
                </td>
                <td class="py-2.5 px-3 text-right whitespace-nowrap font-mono font-bold text-white">
                  {{ formatCLP(c.monto_cotizado_neto) }}
                </td>
                <td class="py-2.5 px-3 text-center whitespace-nowrap">
                  <span
                    v-if="c.cotizacion_enviada"
                    class="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                  >
                    📩 Enviada {{ c.ultima_fecha_envio ? formatFecha(c.ultima_fecha_envio) : '' }}
                  </span>
                  <span
                    v-else
                    class="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30"
                  >
                    ⏳ Pendiente Envío
                  </span>
                </td>
                <td class="py-2.5 px-3 text-right whitespace-nowrap">
                  <div class="flex items-center justify-end gap-1.5">
                    <button
                      v-if="c.versiones_count > 0"
                      @click="abrirUrlPdf(`/api/operaciones/edp/proyecto/${c.id_proyecto}/cotizacion-pdf`)"
                      class="px-2 py-1 rounded bg-white/5 hover:bg-white/15 text-slate-300 text-[10px] font-bold border border-white/10 cursor-pointer"
                      title="Ver PDF Cotización"
                    >
                      📄 Cot
                    </button>
                    <button
                      @click="abrirEnCrmCotizacion(c)"
                      class="px-2.5 py-1 rounded bg-indigo-600/20 hover:bg-indigo-600 text-indigo-300 hover:text-white text-[10px] font-bold border border-indigo-500/30 cursor-pointer transition-colors"
                    >
                      Abrir CRM ➔
                    </button>
                  </div>
                </td>
              </tr>
              <tr v-if="cotizacionesFiltradas.length === 0">
                <td colspan="7" class="text-center py-12 text-slate-500 italic">
                  No se encontraron requerimientos en Etapa de Cotización para los filtros seleccionados.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </template>

    <!-- FLUJO PRINCIPAL: SERVICIOS EN EJECUCIÓN & ESTADOS DE PAGO (O2C) -->
    <template v-else>
    <!-- Cinta Superior de 6 KPIs Clicables (Task Buckets O2C) -->
    <div class="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-2.5">
      <!-- KPI 1: En Ejecución -->
      <button
        @click="toggleBucket('EN_EJECUCION')"
        class="text-left p-3 rounded-xl border transition-all cursor-pointer"
        :class="bucketActivo === 'EN_EJECUCION' ? 'bg-blue-950/60 border-blue-400 ring-1 ring-blue-400/40' : 'bg-[#0f1629] border-white/10 hover:border-blue-500/40'"
      >
        <div class="flex items-center justify-between text-[10px] font-bold uppercase text-blue-300">
          <span>🟦 En Ejecución</span>
          <span class="font-mono bg-blue-500/15 px-1.5 py-0.5 rounded">{{ kpisO2c.enEjecucionCount }} OTs</span>
        </div>
        <div class="mt-1 text-base font-black font-mono text-white">{{ formatCLP(kpisO2c.enEjecucionNeto) }}</div>
        <div class="text-[10px] text-slate-400 mt-0.5 truncate">
          Devengado: <span class="text-cyan-300 font-mono">{{ formatCLP(kpisO2c.enEjecucionDevengado) }}</span>
        </div>
      </button>

      <!-- KPI 2: Terminados Sin EDP -->
      <button
        @click="toggleBucket('SIN_EDP')"
        class="text-left p-3 rounded-xl border transition-all cursor-pointer"
        :class="bucketActivo === 'SIN_EDP' ? 'bg-purple-950/60 border-purple-400 ring-1 ring-purple-400/40' : 'bg-[#0f1629] border-white/10 hover:border-purple-500/40'"
      >
        <div class="flex items-center justify-between text-[10px] font-bold uppercase text-purple-300">
          <span>🟣 Terminados Sin EDP</span>
          <span class="font-mono bg-purple-500/15 px-1.5 py-0.5 rounded">{{ kpisO2c.sinEdpCount }} OTs</span>
        </div>
        <div class="mt-1 text-base font-black font-mono text-white">{{ formatCLP(kpisO2c.sinEdpNeto) }}</div>
        <div class="text-[10px] mt-0.5 font-mono" :class="kpisO2c.sinEdpMaxDias > 7 ? 'text-red-400 font-bold' : (kpisO2c.sinEdpMaxDias >= 4 ? 'text-amber-300' : 'text-emerald-400')">
          Max Aging: {{ kpisO2c.sinEdpMaxDias }}d sin emitir EDP
        </div>
      </button>

      <!-- KPI 3: EDP NO Entregado al Cliente -->
      <button
        @click="toggleBucket('EDP_NO_ENTREGADO')"
        class="text-left p-3 rounded-xl border transition-all cursor-pointer"
        :class="bucketActivo === 'EDP_NO_ENTREGADO' ? 'bg-amber-950/60 border-amber-400 ring-1 ring-amber-400/40' : 'bg-[#0f1629] border-white/10 hover:border-amber-500/40'"
      >
        <div class="flex items-center justify-between text-[10px] font-bold uppercase text-amber-300">
          <span>🟠 EDP No Entregado</span>
          <span class="font-mono bg-amber-500/15 px-1.5 py-0.5 rounded">{{ kpisO2c.edpNoEntregadoCount }} OTs</span>
        </div>
        <div class="mt-1 text-base font-black font-mono text-white">{{ formatCLP(kpisO2c.edpNoEntregadoNeto) }}</div>
        <div class="text-[10px] mt-0.5 font-mono" :class="kpisO2c.edpNoEntregadoMaxDias > 3 ? 'text-red-400 font-bold' : (kpisO2c.edpNoEntregadoMaxDias >= 2 ? 'text-amber-300' : 'text-emerald-400')">
          Max Aging: {{ kpisO2c.edpNoEntregadoMaxDias }}d sin enviar
        </div>
      </button>

      <!-- KPI 4: Retenidos por Falta de OC -->
      <button
        @click="toggleBucket('FALTA_OC')"
        class="text-left p-3 rounded-xl border transition-all cursor-pointer"
        :class="bucketActivo === 'FALTA_OC' ? 'bg-red-950/60 border-red-400 ring-1 ring-red-400/40' : 'bg-[#0f1629] border-white/10 hover:border-red-500/40'"
      >
        <div class="flex items-center justify-between text-[10px] font-bold uppercase text-red-300">
          <span>🔴 Falta OC Cliente</span>
          <span class="font-mono bg-red-500/15 px-1.5 py-0.5 rounded">{{ kpisO2c.faltaOcCount }} OTs</span>
        </div>
        <div class="mt-1 text-base font-black font-mono text-white">{{ formatCLP(kpisO2c.faltaOcNeto) }}</div>
        <div class="text-[10px] text-red-300/80 mt-0.5">Requiere gestión de OC</div>
      </button>

      <!-- KPI 5: Listos para Facturar -->
      <button
        @click="toggleBucket('LISTO_FACTURAR')"
        class="text-left p-3 rounded-xl border transition-all cursor-pointer"
        :class="bucketActivo === 'LISTO_FACTURAR' ? 'bg-emerald-950/60 border-emerald-400 ring-1 ring-emerald-400/40' : 'bg-[#0f1629] border-white/10 hover:border-emerald-500/40'"
      >
        <div class="flex items-center justify-between text-[10px] font-bold uppercase text-emerald-300">
          <span>🟢 Listos Facturar</span>
          <span class="font-mono bg-emerald-500/15 px-1.5 py-0.5 rounded">{{ kpisO2c.listosFacturarCount }} OTs</span>
        </div>
        <div class="mt-1 text-base font-black font-mono text-white">{{ formatCLP(kpisO2c.listosFacturarNeto) }}</div>
        <div class="text-[10px] text-slate-400 mt-0.5">En bandeja Contabilidad</div>
      </button>

      <!-- KPI 6: Facturado & Listos REF 4/4 Biblioteca -->
      <button
        @click="toggleBucket('LISTOS_BIBLIOTECA')"
        class="text-left p-3 rounded-xl border transition-all cursor-pointer"
        :class="bucketActivo === 'LISTOS_BIBLIOTECA' ? 'bg-cyan-950/60 border-cyan-400 ring-1 ring-cyan-400/40' : 'bg-[#0f1629] border-white/10 hover:border-cyan-500/40'"
      >
        <div class="flex items-center justify-between text-[10px] font-bold uppercase text-cyan-300">
          <span>✅ Facturado / REF 4/4</span>
          <span class="font-mono bg-cyan-500/15 px-1.5 py-0.5 rounded">{{ kpisO2c.listosBibliotecaCount }} 4/4</span>
        </div>
        <div class="mt-1 text-base font-black font-mono text-white">{{ formatCLP(kpisO2c.facturadoNeto) }}</div>
        <div class="text-[10px] text-emerald-300 mt-0.5 font-bold truncate">
          📚 {{ kpisO2c.listosBibliotecaCount }} listos para Biblioteca
        </div>
      </button>
    </div>

    <!-- Chip indicador de filtro bucket activo -->
    <div v-if="bucketActivo !== 'TODOS'" class="flex flex-wrap items-center gap-2 text-xs">
      <span class="text-slate-400">Filtro KPI activo:</span>
      <span class="px-2.5 py-0.5 rounded-full bg-blue-500/20 text-blue-300 border border-blue-500/40 font-bold">
        {{ bucketActivo }}
      </span>
      <button @click="bucketActivo = 'TODOS'" class="text-slate-400 hover:text-white underline cursor-pointer">
        Limpiar filtro KPI
      </button>
    </div>

    <!-- Tabla Matricial de 9 Columnas -->
    <div class="bg-[#0f1629] border border-white/10 rounded-xl overflow-hidden shadow-xl">
      <div v-if="cargando" class="p-12 text-center text-slate-400 text-xs">
        ⏳ Cargando matriz Order-to-Cash desde PostgreSQL...
      </div>

      <div v-else class="overflow-x-auto max-h-[calc(100vh-340px)]">
        <table class="w-full text-left text-xs border-collapse">
          <thead class="bg-[#070b14] text-slate-400 uppercase text-[10px] tracking-wider font-bold border-b border-white/10 sticky top-0 z-10 select-none">
            <tr>
              <th class="py-2.5 px-3">1. OT / Cliente / Faena</th>
              <th class="py-2.5 px-3">2. Fechas & Aging SLA</th>
              <th class="py-2.5 px-3">3. Fase Operativa</th>
              <th class="py-2.5 px-3 text-right">4. Cotizado vs Real ($)</th>
              <th class="py-2.5 px-3 text-center">5. OC Mandante</th>
              <th class="py-2.5 px-3 text-center">6. Estado EDP & Cliente</th>
              <th class="py-2.5 px-3 text-center">7. Facturación DTE</th>
              <th class="py-2.5 px-3 text-center">8. Estándar REF [R][I][E][F]</th>
              <th class="py-2.5 px-3 text-right">9. Acciones</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-white/5 text-slate-300">
            <tr
              v-for="p in procesosFiltrados"
              :key="p.id_proyecto"
              class="hover:bg-white/5 transition-colors"
              :class="p.archivado_biblioteca ? 'opacity-75 bg-emerald-950/10' : ''"
            >
              <!-- 1. OT / Cliente / Faena -->
              <td class="py-2.5 px-3 max-w-[230px]">
                <div class="flex items-center gap-1.5">
                  <span class="font-mono font-bold text-blue-400 text-xs">{{ p.codi_proyecto }}</span>
                  <span class="text-[9px] px-1.5 py-0.2 rounded bg-white/5 text-slate-400 font-bold">{{ p.empresa_emisora }}</span>
                </div>
                <div class="font-bold text-white text-xs truncate" :title="p.cliente_nombre">{{ p.cliente_nombre }}</div>
                <div class="text-[10px] text-slate-400 truncate" :title="p.obra_nombre">{{ p.obra_nombre }}</div>
                <div v-if="puedeVerTodosEjecutivos" class="text-[10px] text-cyan-300/90 mt-0.5 truncate">
                  👤 {{ p.vendedor_nombre }}
                </div>
              </td>

              <!-- 2. Fechas & Aging SLA -->
              <td class="py-2.5 px-3 whitespace-nowrap text-[11px]">
                <div class="text-white font-mono">{{ formatFecha(p.fecha_inicio) }}</div>
                <div class="text-slate-400 text-[10px] font-mono">al {{ formatFecha(p.fecha_termino) }}</div>
                <div v-if="getAgingBadge(p)" class="mt-1">
                  <span class="inline-block text-[9px] font-bold px-1.5 py-0.5 rounded border" :class="getAgingBadge(p).classes">
                    {{ getAgingBadge(p).label }}
                  </span>
                </div>
              </td>

              <!-- 3. Fase Operativa -->
              <td class="py-2.5 px-3 whitespace-nowrap">
                <span
                  v-if="p.fase_operativa === 'TERMINADA'"
                  class="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
                >
                  🏁 Terminada
                </span>
                <span
                  v-else-if="p.fase_operativa === 'EN_FAENA'"
                  class="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded bg-purple-500/15 text-purple-300 border border-purple-500/30"
                >
                  🟢 En Faena
                </span>
                <span
                  v-else
                  class="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded bg-slate-500/15 text-slate-300 border border-slate-500/30"
                >
                  ⚙️ En Preparación
                </span>
                <div class="text-[10px] text-slate-400 font-mono mt-1 flex items-center flex-wrap gap-1" :title="getTooltipRecursos(p)">
                  <template v-if="getPatentesProceso(p).length > 0">
                    <span class="text-slate-300 font-semibold">{{ getPatentesProceso(p)[0] }}</span>
                    <span
                      v-for="(patExtra, pIdx) in getPatentesProceso(p).slice(1)"
                      :key="'pat-ex-' + p.id_proyecto + '-' + pIdx"
                      class="px-1 py-0 rounded bg-slate-800 text-slate-300 border border-white/10 text-[9px]"
                    >
                      {{ patExtra }}
                    </span>
                  </template>
                  <span v-else>S/P</span>
                  <span>· {{ p.horas_facturables || 0 }}h ({{ p.total_reports || 0 }} rep)</span>
                </div>
              </td>

              <!-- 4. Cotizado vs Real ($) -->
              <td class="py-2.5 px-3 text-right whitespace-nowrap font-mono">
                <div class="text-[10px] text-slate-400">Cot: {{ formatCLP(p.monto_comprometido) }}</div>
                <div class="text-xs font-bold text-white">Real: {{ formatCLP(getMontoReal(p)) }}</div>
                <div
                  v-if="p.monto_comprometido > 0"
                  class="text-[9px] font-bold"
                  :class="p.variacion_edp_vs_cotizado > 0 ? 'text-cyan-300' : (p.variacion_edp_vs_cotizado < 0 ? 'text-amber-300' : 'text-slate-500')"
                >
                  {{ p.variacion_edp_vs_cotizado >= 0 ? '+' : '' }}{{ p.variacion_pct }}%
                </div>
              </td>

              <!-- 5. OC Mandante -->
              <td class="py-2.5 px-3 text-center whitespace-nowrap">
                <span v-if="!p.requiere_oc_hes" class="text-[10px] text-slate-500">No Requerida</span>
                <div v-else-if="p.tiene_oc" class="flex flex-col items-center gap-1">
                  <button
                    v-if="p.oc_archivo"
                    @click="abrirUrlPdf(p.oc_archivo)"
                    class="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded bg-blue-500/15 text-blue-300 border border-blue-500/30 hover:bg-blue-500/30 cursor-pointer"
                  >
                    📎 OC #{{ p.numero_oc || 'PDF' }} ↗
                  </button>
                  <span v-else class="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                    ✓ OC #{{ p.numero_oc || 'OK' }}
                  </span>
                </div>
                <button
                  v-else
                  @click="abrirModalOc(p)"
                  class="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded bg-red-500/15 text-red-300 border border-red-500/30 hover:bg-red-500 hover:text-white cursor-pointer transition-colors"
                >
                  🔴 Falta OC · Subir
                </button>
              </td>

              <!-- 6. Estado EDP & Entrega Cliente -->
              <td class="py-2.5 px-3 text-center whitespace-nowrap">
                <div v-if="p.edps_count === 0" class="text-[10px] text-slate-500">Sin EDP emitido</div>
                <div v-else class="flex flex-col items-center gap-1">
                  <span class="text-[10px] font-mono font-bold text-white">
                    {{ p.edps_folios?.[0] || 'EDP' }}
                    <span v-if="p.edps_count > 1" class="text-cyan-300">(+{{ p.edps_count - 1 }})</span>
                  </span>
                  <span
                    v-if="!p.edp_visado_alguno"
                    class="text-[9px] font-bold px-1.5 py-0.5 rounded bg-slate-700/60 text-slate-300 border border-white/10"
                  >
                    ⏳ En Rev. Control
                  </span>
                  <template v-else>
                    <span
                      v-if="p.edp_entregado_cliente"
                      class="text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                      :title="`Enviado a ${p.email_cliente_copia || 'cliente'} el ${formatFecha(p.fecha_envio_cliente)}`"
                    >
                      📩 Enviado {{ formatFecha(p.fecha_envio_cliente) }}
                    </span>
                    <span
                      v-else
                      class="text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40"
                    >
                      🟠 NO Entregado
                    </span>
                  </template>
                </div>
              </td>

              <!-- 7. Facturación DTE -->
              <td class="py-2.5 px-3 text-center whitespace-nowrap">
                <div v-if="p.edp_estado === 'CERRADO_INTERNO'" class="text-[10px] font-bold text-slate-400">
                  Servicio Interno ($0)
                </div>
                <div v-else-if="p.facturado && !p.facturacion_parcial" class="flex flex-col items-center gap-0.5">
                  <button
                    v-if="getPrimerDteUrl(p)"
                    @click="abrirUrlPdf(getPrimerDteUrl(p))"
                    class="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/30 cursor-pointer"
                  >
                    ✅ DTE #{{ p.factura_numero || 'OK' }} ↗
                  </button>
                  <span v-else class="text-[10px] font-bold text-emerald-400">✅ Facturado #{{ p.factura_numero }}</span>
                  <span class="text-[9px] text-slate-400 font-mono">{{ formatFecha(p.fecha_facturacion) }}</span>
                </div>
                <div v-else-if="p.facturacion_parcial" class="flex flex-col items-center gap-0.5">
                  <span class="text-[10px] font-bold px-2 py-0.5 rounded bg-purple-500/15 text-purple-300 border border-purple-500/30">
                    🟣 Parcial #{{ p.factura_numero }}
                  </span>
                  <span class="text-[9px] text-amber-300 font-mono">Saldo: {{ formatCLP(p.saldo_pendiente_facturar) }}</span>
                </div>
                <div v-else class="text-[10px] font-mono text-slate-400">
                  ⏳ {{ formatCLP(p.saldo_pendiente_facturar) }}
                </div>
              </td>

              <!-- 8. Estándar REF 4 Hitos [R][I][E][F] -->
              <td class="py-2.5 px-3 text-center whitespace-nowrap">
                <div class="inline-flex items-center gap-1 font-mono text-[9px] font-black">
                  <span
                    class="px-1.5 py-0.5 rounded border"
                    :class="p.pilares_biblioteca?.reports_ok ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' : 'bg-slate-800 text-slate-500 border-white/10'"
                    title="R — Reportes Diarios validados con firma FES Control de Gestión (0 en curso, 0 pendientes, 0 libres)"
                  >R</span>
                  <span
                    class="px-1.5 py-0.5 rounded border"
                    :class="p.pilares_biblioteca?.its_ok ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' : 'bg-slate-800 text-slate-500 border-white/10'"
                    title="I — ITS concluido y firmado (3 partes FES)"
                  >I</span>
                  <span
                    class="px-1.5 py-0.5 rounded border"
                    :class="p.pilares_biblioteca?.edp_ok ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' : 'bg-slate-800 text-slate-500 border-white/10'"
                    title="E — EDP aprobado y firmado 2 partes (Control de Gestión + Contabilidad)"
                  >E</span>
                  <span
                    class="px-1.5 py-0.5 rounded border"
                    :class="p.pilares_biblioteca?.factura_ok ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' : 'bg-slate-800 text-slate-500 border-white/10'"
                    title="F — Factura DTE emitida y saldo pendiente $0"
                  >F</span>
                </div>
                <div class="text-[9px] mt-0.5 font-bold" :class="p.pilares_biblioteca?.listo_archivar ? 'text-emerald-400' : 'text-slate-500'">
                  <button
                    v-if="p.archivado_biblioteca"
                    @click="irABibliotecaProyecto(p)"
                    class="text-emerald-300 hover:text-emerald-200 underline cursor-pointer"
                    title="Abrir expediente archivado en Biblioteca"
                  >
                    📚 En Biblioteca ↗
                  </button>
                  <span
                    v-else
                    :title="Array.isArray(p.pilares_biblioteca?.faltantes) && p.pilares_biblioteca.faltantes.length ? `Pendiente: ${p.pilares_biblioteca.faltantes.join(' | ')}` : 'Estándar REF 4/4 completo'"
                  >
                    REF {{ p.pilares_biblioteca?.total_cumplidos || 0 }}/4
                  </span>
                </div>
              </td>

              <!-- 9. Acciones -->
              <td class="py-2.5 px-3 text-right whitespace-nowrap">
                <div class="flex items-center justify-end gap-1">
                  <button
                    @click="abrirUrlPdf(`/api/operaciones/edp/proyecto/${p.id_proyecto}/cotizacion-pdf`)"
                    class="px-1.5 py-1 rounded bg-white/5 hover:bg-white/15 text-slate-300 text-[10px] font-bold border border-white/10 cursor-pointer"
                    title="Ver PDF Cotización"
                  >
                    Cot
                  </button>
                  <button
                    v-if="!esComercialPuro && p.id_its"
                    @click="abrirUrlPdf(`/api/operaciones/its/preview-pdf/${p.id_proyecto}`)"
                    class="px-1.5 py-1 rounded bg-white/5 hover:bg-white/15 text-slate-300 text-[10px] font-bold border border-white/10 cursor-pointer"
                    title="Ver PDF ITS"
                  >
                    ITS
                  </button>
                  <button
                    v-if="getEdpPdfId(p)"
                    @click="abrirUrlPdf(`/api/operaciones/edp/${getEdpPdfId(p)}/pdf`)"
                    class="px-1.5 py-1 rounded bg-blue-500/15 hover:bg-blue-500/30 text-blue-300 text-[10px] font-bold border border-blue-500/30 cursor-pointer"
                    title="Ver PDF EDP Oficial"
                  >
                    EDP
                  </button>
                  <span
                    v-else-if="p.edps_count > 0"
                    class="px-1.5 py-1 rounded bg-amber-500/10 text-amber-300/80 text-[10px] font-mono border border-amber-500/20"
                    title="Pendiente Firma FES (Control de Gestión) — PDF Oficial disponible tras visación"
                  >
                    ⏳
                  </span>
                  <button
                    v-if="p.edp_visado_alguno && getEdpVisadoParaEnviar(p)"
                    @click="abrirModalEnviarEdp(p)"
                    class="px-2 py-1 rounded text-[10px] font-bold border cursor-pointer transition-colors"
                    :class="!p.edp_entregado_cliente
                      ? 'bg-amber-500/20 hover:bg-amber-500 text-amber-300 hover:text-black border-amber-500/40'
                      : 'bg-white/5 hover:bg-white/15 text-slate-300 border-white/10'"
                    :title="p.edp_entregado_cliente ? 'Reenviar EDP al Cliente' : 'Enviar EDP visado al Cliente'"
                  >
                    📩
                  </button>
                  <button
                    v-if="p.archivado_biblioteca"
                    @click="irABibliotecaProyecto(p)"
                    class="px-2 py-1 rounded text-[10px] font-bold border bg-emerald-500/15 hover:bg-emerald-500 text-emerald-300 hover:text-black border-emerald-500/40 cursor-pointer transition-colors"
                    title="Ubicar y abrir expediente completo en Biblioteca REF"
                  >
                    📚 Biblioteca ↗
                  </button>
                  <button
                    v-else-if="esAutorizadoBiblioteca"
                    @click="abrirModalBiblioteca(p)"
                    :disabled="!p.pilares_biblioteca?.listo_archivar"
                    class="px-2 py-1 rounded text-[10px] font-bold border transition-all"
                    :class="p.pilares_biblioteca?.listo_archivar
                      ? 'bg-emerald-500/20 hover:bg-emerald-500 text-emerald-300 hover:text-black border-emerald-500/40 cursor-pointer'
                      : 'bg-slate-800/60 text-slate-600 border-white/5 cursor-not-allowed'"
                    :title="p.pilares_biblioteca?.listo_archivar ? 'Certificar REF 4/4 y enviar a Biblioteca' : (Array.isArray(p.pilares_biblioteca?.faltantes) && p.pilares_biblioteca.faltantes.length ? `Falta REF: ${p.pilares_biblioteca.faltantes.join('; ')}` : 'Faltan hitos REF (4/4) para archivar en Biblioteca')"
                  >
                    📚
                  </button>
                </div>
              </td>
            </tr>

            <tr v-if="procesosFiltrados.length === 0">
              <td colspan="9" class="text-center py-12 text-slate-500 italic">
                No se encontraron procesos comerciales para los filtros seleccionados.
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
    </template>

    <!-- Modal 1: Subir OC Cliente (Multipart FormData, Cero Base64) -->
    <div v-if="modalOc.visible" class="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
      <div class="bg-[#0f1629] border border-white/15 rounded-2xl w-full max-w-md p-5 space-y-4 shadow-2xl">
        <div class="flex items-center justify-between border-b border-white/10 pb-3">
          <h3 class="text-sm font-black text-white uppercase">📎 Cargar Orden de Compra Cliente</h3>
          <button @click="modalOc.visible = false" class="text-slate-400 hover:text-white">✕</button>
        </div>
        <div class="text-xs text-slate-300">
          <span class="font-mono font-bold text-blue-400">{{ modalOc.proceso?.codi_proyecto }}</span> — {{ modalOc.proceso?.cliente_nombre }}
        </div>
        <div class="space-y-3 text-xs">
          <div>
            <label class="block text-slate-400 font-bold mb-1">Archivo PDF de la OC (Opcional lectura automática)</label>
            <input type="file" accept="application/pdf" @change="onSeleccionarArchivoOc" class="w-full text-xs text-slate-300" />
            <span v-if="modalOc.parseando" class="text-[11px] text-amber-300">⏳ Analizando PDF de OC...</span>
          </div>
          <div>
            <label class="block text-slate-400 font-bold mb-1">N° Orden de Compra *</label>
            <input v-model="modalOc.numero_oc" type="text" class="w-full bg-[#070b14] border border-white/15 rounded-lg px-3 py-1.5 text-white" />
          </div>
          <div class="grid grid-cols-2 gap-2">
            <div>
              <label class="block text-slate-400 font-bold mb-1">Fecha Emisión</label>
              <input v-model="modalOc.fecha_emision" type="date" class="w-full bg-[#070b14] border border-white/15 rounded-lg px-3 py-1.5 text-white" />
            </div>
            <div>
              <label class="block text-slate-400 font-bold mb-1">Monto Neto ($)</label>
              <input v-model.number="modalOc.monto_neto" type="number" class="w-full bg-[#070b14] border border-white/15 rounded-lg px-3 py-1.5 text-white" />
            </div>
          </div>
          <p v-if="modalOc.error" class="text-red-400 text-[11px]">{{ modalOc.error }}</p>
        </div>
        <div class="flex justify-end gap-2 pt-2 border-t border-white/10">
          <button @click="modalOc.visible = false" class="px-3 py-1.5 rounded-lg bg-white/5 text-slate-300 text-xs font-bold">Cancelar</button>
          <button
            @click="guardarOcCliente"
            :disabled="modalOc.guardando || !modalOc.numero_oc.trim()"
            class="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold disabled:opacity-50"
          >
            {{ modalOc.guardando ? 'Guardando...' : 'Guardar OC' }}
          </button>
        </div>
      </div>
    </div>

    <!-- Modal 2: Despachar EDP Visado al Cliente -->
    <div v-if="modalEnvioEdp.visible" class="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
      <div class="bg-[#0f1629] border border-white/15 rounded-2xl w-full max-w-md p-5 space-y-4 shadow-2xl">
        <div class="flex items-center justify-between border-b border-white/10 pb-3">
          <h3 class="text-sm font-black text-white uppercase">📩 Enviar EDP Oficial al Cliente</h3>
          <button @click="modalEnvioEdp.visible = false" class="text-slate-400 hover:text-white">✕</button>
        </div>
        <div class="text-xs text-slate-300">
          <span class="font-mono font-bold text-amber-300">{{ modalEnvioEdp.edp?.numero_edp }}</span> · {{ modalEnvioEdp.proceso?.cliente_nombre }}
        </div>
        <div class="space-y-3 text-xs">
          <div>
            <label class="block text-slate-400 font-bold mb-1">Correo del Cliente Mandante *</label>
            <input v-model="modalEnvioEdp.email_destino" type="email" placeholder="cliente@empresa.cl" class="w-full bg-[#070b14] border border-white/15 rounded-lg px-3 py-1.5 text-white" />
          </div>
          <div>
            <label class="block text-slate-400 font-bold mb-1">Mensaje Adicional (Opcional)</label>
            <textarea v-model="modalEnvioEdp.mensaje_adicional" rows="2" class="w-full bg-[#070b14] border border-white/15 rounded-lg px-3 py-1.5 text-white"></textarea>
          </div>
          <p v-if="modalEnvioEdp.error" class="text-red-400 text-[11px]">{{ modalEnvioEdp.error }}</p>
        </div>
        <div class="flex justify-end gap-2 pt-2 border-t border-white/10">
          <button @click="modalEnvioEdp.visible = false" class="px-3 py-1.5 rounded-lg bg-white/5 text-slate-300 text-xs font-bold">Cancelar</button>
          <button
            @click="confirmarEnvioEdp"
            :disabled="modalEnvioEdp.enviando"
            class="px-4 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-black text-xs font-black disabled:opacity-50"
          >
            {{ modalEnvioEdp.enviando ? 'Enviando...' : 'Enviar EDP al Cliente' }}
          </button>
        </div>
      </div>
    </div>

    <!-- Modal 3: Confirmación Cierre 4 Pilares a Biblioteca (Yiara / Admin) -->
    <div v-if="modalBiblioteca.visible" class="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
      <div class="bg-[#0f1629] border border-emerald-500/30 rounded-2xl w-full max-w-md p-5 space-y-4 shadow-2xl">
        <div class="flex items-center justify-between border-b border-white/10 pb-3">
          <h3 class="text-sm font-black text-emerald-300 uppercase">📚 Certificar Estándar REF (4/4) y Enviar a Biblioteca</h3>
          <button @click="modalBiblioteca.visible = false" class="text-slate-400 hover:text-white">✕</button>
        </div>
        <div class="text-xs text-slate-300 space-y-2">
          <p>
            Se archivará en Biblioteca el proceso <strong class="text-white font-mono">{{ modalBiblioteca.proceso?.codi_proyecto }}</strong> ({{ modalBiblioteca.proceso?.cliente_nombre }}), retirándolo del Kanban activo.
          </p>
          <div class="bg-[#070b14] border border-white/10 rounded-lg p-3 space-y-1 font-mono text-[11px]">
            <div>✅ R · Reportes Diarios FES: {{ modalBiblioteca.proceso?.reports_validados || 0 }} validados</div>
            <div>✅ I · ITS Concluido (3 partes): {{ modalBiblioteca.proceso?.folio_its || modalBiblioteca.proceso?.estado_its }}</div>
            <div>✅ E · EDP Aprobado (2 partes): {{ (modalBiblioteca.proceso?.edps_folios || []).join(', ') || 'Aprobado' }}</div>
            <div>✅ F · Factura DTE: #{{ modalBiblioteca.proceso?.factura_numero || 'OK' }} (Saldo $0)</div>
          </div>
          <p v-if="modalBiblioteca.error" class="text-red-400 text-[11px]">{{ modalBiblioteca.error }}</p>
        </div>
        <div class="flex justify-end gap-2 pt-2 border-t border-white/10">
          <button @click="modalBiblioteca.visible = false" class="px-3 py-1.5 rounded-lg bg-white/5 text-slate-300 text-xs font-bold">Cancelar</button>
          <button
            @click="confirmarArchivoBiblioteca"
            :disabled="modalBiblioteca.guardando"
            class="px-4 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-black disabled:opacity-50"
          >
            {{ modalBiblioteca.guardando ? 'Archivando...' : 'Confirmar Archivo 4/4' }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, watch } from 'vue'
import { useRouter } from 'vue-router'
import apiAxios from '../../services/api'
import { navStore } from '../../stores/navStore'

const router = useRouter()

const props = defineProps({
  embeddedPmo: { type: Boolean, default: false },
  initialEtapa: { type: String, default: 'ejecucion' }
})

const emit = defineEmits(['archivado'])

const cargando = ref(false)
const procesosRaw = ref([])
const cotizacionesRaw = ref([])
const modoEtapa = ref(props.initialEtapa === 'cotizacion' && !props.embeddedPmo ? 'COTIZACION' : 'EJECUCION_EDP')
const filtroEstadoCot = ref('TODOS')
const busqueda = ref('')
const filtroEjecutivo = ref('TODOS')
const presetFecha = ref('TODAS')
const fechaDesde = ref('')
const fechaHasta = ref('')
const bucketActivo = ref('TODOS')

watch(() => props.initialEtapa, (val) => {
  if (props.embeddedPmo) {
    modoEtapa.value = 'EJECUCION_EDP'
    return
  }
  modoEtapa.value = val === 'cotizacion' ? 'COTIZACION' : 'EJECUCION_EDP'
})

const cambiarModoEtapa = (nuevoModo) => {
  modoEtapa.value = nuevoModo
  bucketActivo.value = 'TODOS'
  filtroEstadoCot.value = 'TODOS'
}

const irANuevaCotizacion = () => {
  router.push({ name: 'crm' })
}

const abrirEnCrmCotizacion = (c) => {
  if (!c?.id_proyecto) return
  router.push({ name: 'crm', query: { id_proyecto: c.id_proyecto, subtab: 'comercial' } })
}

const currentUser = computed(() => {
  try {
    return JSON.parse(localStorage.getItem('user') || '{}')
  } catch (_) {
    return {}
  }
})

const userRoles = computed(() => {
  const raw = Array.isArray(currentUser.value?.roles) ? currentUser.value.roles : []
  return raw.map(r => String(r?.name || r?.codi_rol || r?.name_rol || r || '').trim().toUpperCase()).filter(Boolean)
})

const puedeVerTodosEjecutivos = computed(() => {
  const roles = userRoles.value
  const email = String(currentUser.value?.email || '').toLowerCase()
  const uid = Number(currentUser.value?.id_user)
  return (
    roles.some(r => ['ADMIN', 'ADM_COM', 'COORD', 'GSP_PROG', 'GSP_APROB', 'GSP_CONTA'].includes(r) || r.includes('ADMIN') || r.includes('PMO') || r.includes('CONTA')) ||
    [1, 19, 46, 55, 65].includes(uid) ||
    ['sgajardo', 'controlflota@', 'mseguel@', 'pamela', 'jponce@', 'omar.ghiselini@'].some(e => email.includes(e))
  )
})

const esComercialPuro = computed(() => {
  const roles = userRoles.value
  const email = String(currentUser.value?.email || '').toLowerCase()
  const uid = Number(currentUser.value?.id_user)
  const esOpOAdmin =
    roles.some(r => ['ADMIN', 'COORD', 'GSP_PROG', 'GSP_APROB', 'GSP_CONTA'].includes(r) || r.includes('ADMIN') || r.includes('PMO') || r.includes('CONTA')) ||
    [1, 19, 46, 55, 65].includes(uid) ||
    ['sgajardo', 'controlflota@', 'mseguel@', 'pamela', 'jponce@', 'omar.ghiselini@'].some(e => email.includes(e))
  return !esOpOAdmin && roles.some(r => r === 'COMERCIAL' || r === 'ADM_COM')
})

const esAutorizadoBiblioteca = computed(() => {
  const roles = userRoles.value
  const email = String(currentUser.value?.email || '').trim().toLowerCase()
  const uid = Number(currentUser.value?.id_user)
  const esAdmin =
    roles.some(r => ['ADMIN', 'ADMINISTRADOR', 'GSP_ADMIN'].includes(r)) ||
    email === 'sgajardoc@gmail.com'
  const esYiara =
    uid === 65 ||
    email === 'controlflota@arriendosanpablo.cl' ||
    email === 'ymendoza@arriendosanpablo.cl'
  return esAdmin || esYiara
})

const esAutorizadoBorrador = computed(() => !esComercialPuro.value)

const cargarDatos = async () => {
  cargando.value = true
  try {
    const params = {
      incluir_archivados: 'false'
    }
    if (fechaDesde.value) params.fecha_desde = fechaDesde.value
    if (fechaHasta.value) params.fecha_hasta = fechaHasta.value
    if (navStore.activeEmpresa && Number(navStore.activeEmpresa) > 0) {
      params.id_empresa = Number(navStore.activeEmpresa)
    }
    const { data } = await apiAxios.get('/operaciones/edp/perspectiva-contabilidad', { params })
    procesosRaw.value = Array.isArray(data?.data?.procesos) ? data.data.procesos : []
    cotizacionesRaw.value = Array.isArray(data?.data?.cotizaciones) ? data.data.cotizaciones : []
  } catch (err) {
    console.error('[MatrizSeguimientoComercial] Error cargando datos:', err)
  } finally {
    cargando.value = false
  }
}

watch(() => navStore.activeEmpresa, () => cargarDatos())

onMounted(() => cargarDatos())

const aplicarPresetFecha = (id) => {
  presetFecha.value = id
  const hoy = new Date()
  if (id === 'TODAS') {
    fechaDesde.value = ''
    fechaHasta.value = ''
  } else if (id === 'ESTE_MES') {
    const y = hoy.getFullYear()
    const m = String(hoy.getMonth() + 1).padStart(2, '0')
    const lastDay = new Date(y, hoy.getMonth() + 1, 0).getDate()
    fechaDesde.value = `${y}-${m}-01`
    fechaHasta.value = `${y}-${m}-${String(lastDay).padStart(2, '0')}`
  } else if (id === 'MES_ANTERIOR') {
    const prev = new Date(hoy.getFullYear(), hoy.getMonth() - 1, 1)
    const y = prev.getFullYear()
    const m = String(prev.getMonth() + 1).padStart(2, '0')
    const lastDay = new Date(y, prev.getMonth() + 1, 0).getDate()
    fechaDesde.value = `${y}-${m}-01`
    fechaHasta.value = `${y}-${m}-${String(lastDay).padStart(2, '0')}`
  }
  cargarDatos()
}

const onChangeRangoFecha = () => {
  presetFecha.value = 'CUSTOM'
  if (fechaDesde.value && fechaHasta.value && fechaDesde.value > fechaHasta.value) {
    const tmp = fechaDesde.value
    fechaDesde.value = fechaHasta.value
    fechaHasta.value = tmp
  }
  cargarDatos()
}

const listaEjecutivos = computed(() => {
  const set = new Set()
  for (const p of procesosRaw.value) {
    if (p.vendedor_nombre) set.add(p.vendedor_nombre)
  }
  for (const c of cotizacionesRaw.value) {
    if (c.vendedor_nombre) set.add(c.vendedor_nombre)
  }
  return Array.from(set).sort()
})

const esRegistroExcluidoSeguimiento = (p) => {
  if (!p) return true
  if (Boolean(p.archivado_biblioteca)) return true
  const st = Number(p.id_proyecto_estado || 0)
  if (st < 3 || st >= 99) return true
  if (st === 6 && (p.motivo_desestimacion || p.razon_no_asignada)) return true
  return false
}

const procesosBase = computed(() => {
  return procesosRaw.value.filter(p => {
    if (esRegistroExcluidoSeguimiento(p)) return false
    if (puedeVerTodosEjecutivos.value && filtroEjecutivo.value !== 'TODOS' && p.vendedor_nombre !== filtroEjecutivo.value) return false
    if (busqueda.value.trim()) {
      const q = busqueda.value.trim().toLowerCase()
      const texto = [
        p.codi_proyecto,
        p.cliente_nombre,
        p.obra_nombre,
        p.vendedor_nombre,
        p.numero_oc,
        p.factura_numero,
        ...(p.edps_folios || []),
        ...(Array.isArray(p.equipos_patentes) && p.equipos_patentes.length ? p.equipos_patentes : [p.equipo_principal_patente]),
        ...((p.personas_asignadas_resumen || []).map(x => x.nombre))
      ].filter(Boolean).join(' ').toLowerCase()
      if (!texto.includes(q)) return false
    }
    return true
  })
})

const cotizacionesBase = computed(() => {
  return cotizacionesRaw.value.filter(c => {
    if (!c || Boolean(c.archivado_biblioteca)) return false
    const st = Number(c.id_proyecto_estado || 0)
    if (![1, 2].includes(st)) return false
    if (puedeVerTodosEjecutivos.value && filtroEjecutivo.value !== 'TODOS' && c.vendedor_nombre !== filtroEjecutivo.value) return false
    const fRef = String(c.fecha_inicio || c.fecha_creacion || '').slice(0, 10)
    if (fechaDesde.value && fRef && fRef < fechaDesde.value) return false
    if (fechaHasta.value && fRef && fRef > fechaHasta.value) return false
    if (busqueda.value.trim()) {
      const q = busqueda.value.trim().toLowerCase()
      const texto = [c.codi_proyecto, c.cliente_nombre, c.obra_nombre, c.vendedor_nombre, c.familia_servicio]
        .filter(Boolean).join(' ').toLowerCase()
      if (!texto.includes(q)) return false
    }
    return true
  })
})

const cotizacionesFiltradas = computed(() => {
  if (filtroEstadoCot.value === 'TODOS') return cotizacionesBase.value
  if (filtroEstadoCot.value === 'PENDIENTE_ENVIO') return cotizacionesBase.value.filter(c => !c.cotizacion_enviada)
  return cotizacionesBase.value.filter(c => String(c.id_proyecto_estado) === filtroEstadoCot.value)
})

const kpisCotizacion = computed(() => {
  const base = cotizacionesBase.value
  const reg = base.filter(c => Number(c.id_proyecto_estado) === 1)
  const cot = base.filter(c => Number(c.id_proyecto_estado) === 2)
  const env = base.filter(c => c.cotizacion_enviada)
  return {
    montoTotal: base.reduce((a, c) => a + Number(c.monto_cotizado_neto || 0), 0),
    registradasCount: reg.length,
    registradasMonto: reg.reduce((a, c) => a + Number(c.monto_cotizado_neto || 0), 0),
    cotizandoCount: cot.length,
    cotizandoMonto: cot.reduce((a, c) => a + Number(c.monto_cotizado_neto || 0), 0),
    enviadasCount: env.length,
    pendientesEnvioCount: base.length - env.length
  }
})

const matchBucket = (p, bucket) => {
  if (bucket === 'EN_EJECUCION') return p.fase_operativa !== 'TERMINADA' && !p.facturado
  if (bucket === 'SIN_EDP') return p.fase_operativa === 'TERMINADA' && !p.edp_visado_alguno && p.edp_estado !== 'CERRADO_INTERNO'
  if (bucket === 'EDP_NO_ENTREGADO') return p.edp_visado_alguno && !p.edp_entregado_cliente && !p.facturado
  if (bucket === 'FALTA_OC') return p.requiere_oc_hes && !p.tiene_oc && !p.facturado
  if (bucket === 'LISTO_FACTURAR') return p.habilitado_facturar && p.saldo_pendiente_facturar > 0
  if (bucket === 'LISTOS_BIBLIOTECA') return Boolean(p.pilares_biblioteca?.listo_archivar) && !p.archivado_biblioteca
  return true
}

const procesosFiltrados = computed(() => {
  if (bucketActivo.value === 'TODOS') return procesosBase.value
  return procesosBase.value.filter(p => matchBucket(p, bucketActivo.value))
})

const getMontoReal = (p) => {
  if (Number(p.monto_edp_neto) > 0) return Number(p.monto_edp_neto)
  if (Number(p.monto_devengado_reports) > 0) return Number(p.monto_devengado_reports)
  return Number(p.monto_comprometido || 0)
}

const kpisO2c = computed(() => {
  const base = procesosBase.value
  const enEj = base.filter(p => matchBucket(p, 'EN_EJECUCION'))
  const sinEdp = base.filter(p => matchBucket(p, 'SIN_EDP'))
  const noEnt = base.filter(p => matchBucket(p, 'EDP_NO_ENTREGADO'))
  const faltaOc = base.filter(p => matchBucket(p, 'FALTA_OC'))
  const listosFac = base.filter(p => matchBucket(p, 'LISTO_FACTURAR'))
  const listosBib = base.filter(p => matchBucket(p, 'LISTOS_BIBLIOTECA'))

  return {
    enEjecucionCount: enEj.length,
    enEjecucionNeto: enEj.reduce((a, p) => a + Number(p.monto_comprometido || p.monto_comprometido_periodo || 0), 0),
    enEjecucionDevengado: enEj.reduce((a, p) => a + Number(p.monto_devengado_reports || 0), 0),
    sinEdpCount: sinEdp.length,
    sinEdpNeto: sinEdp.reduce((a, p) => a + getMontoReal(p), 0),
    sinEdpMaxDias: sinEdp.reduce((m, p) => Math.max(m, Number(p.dias_sin_edp || 0)), 0),
    edpNoEntregadoCount: noEnt.length,
    edpNoEntregadoNeto: noEnt.reduce((a, p) => a + Number(p.monto_edp_neto || 0), 0),
    edpNoEntregadoMaxDias: noEnt.reduce((m, p) => Math.max(m, Number(p.dias_edp_sin_enviar || 0)), 0),
    faltaOcCount: faltaOc.length,
    faltaOcNeto: faltaOc.reduce((a, p) => a + Number(p.saldo_pendiente_facturar || getMontoReal(p)), 0),
    listosFacturarCount: listosFac.length,
    listosFacturarNeto: listosFac.reduce((a, p) => a + Number(p.saldo_pendiente_facturar || 0), 0),
    facturadoNeto: base.reduce((a, p) => a + Number(p.monto_facturado_neto || 0), 0),
    listosBibliotecaCount: listosBib.length
  }
})

const irABibliotecaProyecto = (p) => {
  if (!p?.id_proyecto) return
  router.push({
    path: '/documentos',
    query: { dim: 'biblioteca', id_proyecto: String(p.id_proyecto) }
  })
}

const toggleBucket = (id) => {
  bucketActivo.value = bucketActivo.value === id ? 'TODOS' : id
}

const getAgingBadge = (p) => {
  if (p.archivado_biblioteca || (p.facturado && !p.facturacion_parcial)) {
    return { label: '🟢 Cerrado OK', classes: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' }
  }
  if (Number(p.dias_edp_sin_enviar) > 0) {
    const d = Number(p.dias_edp_sin_enviar)
    return {
      label: `${d > 3 ? '🔴' : '🟠'} +${d}d sin enviar EDP`,
      classes: d > 3 ? 'bg-red-500/15 text-red-300 border-red-500/30' : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
    }
  }
  if (Number(p.dias_esperando_oc) > 0) {
    const d = Number(p.dias_esperando_oc)
    return {
      label: `🔴 +${d}d esperando OC`,
      classes: 'bg-red-500/15 text-red-300 border-red-500/30'
    }
  }
  if (Number(p.dias_sin_edp) > 0) {
    const d = Number(p.dias_sin_edp)
    return {
      label: `${d > 7 ? '🔴' : '🟡'} +${d}d sin emitir EDP`,
      classes: d > 7 ? 'bg-red-500/15 text-red-300 border-red-500/30' : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
    }
  }
  return null
}

const getPatentesProceso = (p) => {
  if (Array.isArray(p?.equipos_patentes) && p.equipos_patentes.length > 0) {
    return p.equipos_patentes.filter(Boolean)
  }
  return p?.equipo_principal_patente ? [p.equipo_principal_patente] : []
}

const getTooltipRecursos = (p) => {
  const partes = []
  if (Array.isArray(p?.equipos_asignados_resumen) && p.equipos_asignados_resumen.length > 0) {
    partes.push('Equipos: ' + p.equipos_asignados_resumen.map(e => `${e.patente || 'S/P'}${e.rol ? ' (' + e.rol + ')' : ''}`).join(', '))
  }
  if (Array.isArray(p?.personas_asignadas_resumen) && p.personas_asignadas_resumen.length > 0) {
    partes.push('Personal: ' + p.personas_asignadas_resumen.map(x => `${x.nombre || ''}${x.rol ? ' (' + x.rol + ')' : ''}`).join(', '))
  }
  return partes.join(' | ')
}

const formatCLP = (val) => '$' + Math.round(Number(val || 0)).toLocaleString('es-CL')
const formatFecha = (f) => {
  if (!f) return '—'
  const s = String(f).slice(0, 10)
  const parts = s.split('-')
  return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : s
}

const getEdpVisadoParaEnviar = (p) => {
  const lista = Array.isArray(p.estados_pago_lista) ? p.estados_pago_lista : []
  return lista.find(e => e.visado_hito_1 && !e.copia_cliente_enviada && e.estado_edp !== 'CERRADO_INTERNO') ||
    lista.find(e => e.visado_hito_1 && e.estado_edp !== 'CERRADO_INTERNO') ||
    null
}

const getEdpPdfId = (p) => {
  const lista = Array.isArray(p.estados_pago_lista) ? p.estados_pago_lista : []
  const visado = lista.find(e =>
    (e.id_user_firma_1 || e.visado_hito_1) &&
    String(e.estado_edp || 'BORRADOR').toUpperCase() !== 'BORRADOR'
  )
  return visado ? visado.id_edp : null
}

const getPrimerDteUrl = (p) => {
  const dtes = Array.isArray(p.facturas_dte) ? p.facturas_dte : []
  const found = [...dtes].reverse().find(d => d.archivo_url)
  return found?.archivo_url || null
}

const abrirUrlPdf = (rawUrl) => {
  if (!rawUrl) return
  const baseApi = String(apiAxios.defaults.baseURL || '').replace(/\/+$/, '')
  const baseOrigin = baseApi.replace(/\/api$/, '')
  const token = localStorage.getItem('token') || ''
  let finalUrl = rawUrl.startsWith('http') ? rawUrl : (rawUrl.startsWith('/api') ? `${baseOrigin}${rawUrl}` : `${baseApi}${rawUrl}`)
  if (token && !finalUrl.includes('token=')) {
    finalUrl += (finalUrl.includes('?') ? '&' : '?') + `token=${encodeURIComponent(token)}`
  }
  window.open(finalUrl, '_blank')
}

// Modal OC (FormData sin Base64)
const modalOc = ref({
  visible: false,
  proceso: null,
  numero_oc: '',
  fecha_emision: new Date().toISOString().slice(0, 10),
  monto_neto: 0,
  archivo_url: '',
  nombre_archivo: '',
  parseando: false,
  guardando: false,
  error: ''
})

const abrirModalOc = (p) => {
  modalOc.value = {
    visible: true,
    proceso: p,
    numero_oc: '',
    fecha_emision: new Date().toISOString().slice(0, 10),
    monto_neto: Number(p.monto_comprometido || 0),
    archivo_url: '',
    nombre_archivo: '',
    parseando: false,
    guardando: false,
    error: ''
  }
}

const onSeleccionarArchivoOc = async (ev) => {
  const file = ev.target?.files?.[0]
  if (!file || !modalOc.value.proceso) return
  modalOc.value.parseando = true
  modalOc.value.error = ''
  try {
    const fd = new FormData()
    fd.append('archivo', file)
    fd.append('id_proyecto', String(modalOc.value.proceso.id_proyecto))
    const res = await apiAxios.post('/operaciones/edp/parsear-oc-pdf', fd, {
      headers: { 'Content-Type': 'multipart/form-data' }
    })
    const d = res?.data?.data || {}
    if (!modalOc.value.numero_oc && d.numero_oc) modalOc.value.numero_oc = d.numero_oc
    if (d.fecha_emision) modalOc.value.fecha_emision = d.fecha_emision
    if (Number(d.monto_neto) > 0) modalOc.value.monto_neto = Number(d.monto_neto)
    modalOc.value.archivo_url = d.archivo_url || ''
    modalOc.value.nombre_archivo = d.nombre_archivo || file.name
  } catch (err) {
    modalOc.value.error = err?.response?.data?.message || 'No se pudo analizar el PDF de la OC.'
  } finally {
    modalOc.value.parseando = false
  }
}

const guardarOcCliente = async () => {
  const p = modalOc.value.proceso
  if (!p || !modalOc.value.numero_oc.trim()) return
  modalOc.value.guardando = true
  modalOc.value.error = ''
  try {
    await apiAxios.post(`/operaciones/edp/proyecto/${p.id_proyecto}/soporte-documental`, {
      oc: {
        numero_oc: modalOc.value.numero_oc.trim(),
        fecha_emision: modalOc.value.fecha_emision,
        monto_neto: Number(modalOc.value.monto_neto || p.monto_comprometido || 0),
        archivo_url: modalOc.value.archivo_url || undefined,
        archivo: modalOc.value.archivo_url
          ? { url: modalOc.value.archivo_url, nombre: modalOc.value.nombre_archivo || `OC_${modalOc.value.numero_oc.trim()}.pdf` }
          : undefined
      }
    })
    modalOc.value.visible = false
    await cargarDatos()
  } catch (err) {
    modalOc.value.error = err?.response?.data?.message || 'Error al guardar la OC.'
  } finally {
    modalOc.value.guardando = false
  }
}

// Modal Envío EDP Cliente
const modalEnvioEdp = ref({
  visible: false,
  proceso: null,
  edp: null,
  email_destino: '',
  mensaje_adicional: '',
  enviando: false,
  error: ''
})

const abrirModalEnviarEdp = (p) => {
  const edp = getEdpVisadoParaEnviar(p)
  if (!edp) return
  modalEnvioEdp.value = {
    visible: true,
    proceso: p,
    edp,
    email_destino: edp.email_cliente_copia || p.cliente_email || '',
    mensaje_adicional: '',
    enviando: false,
    error: ''
  }
}

const confirmarEnvioEdp = async () => {
  if (!modalEnvioEdp.value.edp) return
  modalEnvioEdp.value.enviando = true
  modalEnvioEdp.value.error = ''
  try {
    await apiAxios.post(`/operaciones/edp/${modalEnvioEdp.value.edp.id_edp}/despachar-cliente`, {
      email_destino: modalEnvioEdp.value.email_destino,
      mensaje_adicional: modalEnvioEdp.value.mensaje_adicional
    })
    modalEnvioEdp.value.visible = false
    await cargarDatos()
  } catch (err) {
    modalEnvioEdp.value.error = err?.response?.data?.message || 'No se pudo enviar el EDP al cliente.'
  } finally {
    modalEnvioEdp.value.enviando = false
  }
}

// Modal Archivo a Biblioteca 4 Pilares
const modalBiblioteca = ref({
  visible: false,
  proceso: null,
  guardando: false,
  error: ''
})

const abrirModalBiblioteca = (p) => {
  modalBiblioteca.value = {
    visible: true,
    proceso: p,
    guardando: false,
    error: ''
  }
}

const confirmarArchivoBiblioteca = async () => {
  const p = modalBiblioteca.value.proceso
  if (!p) return
  modalBiblioteca.value.guardando = true
  modalBiblioteca.value.error = ''
  try {
    await apiAxios.post(`/proyectos/${p.id_proyecto}/archivar-biblioteca`, {})
    modalBiblioteca.value.visible = false
    await cargarDatos()
    emit('archivado', p.id_proyecto)
  } catch (err) {
    modalBiblioteca.value.error = err?.response?.data?.error || 'No cumple los 4 pilares para archivar en Biblioteca.'
  } finally {
    modalBiblioteca.value.guardando = false
  }
}
</script>
