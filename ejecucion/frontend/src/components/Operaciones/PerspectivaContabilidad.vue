<template>
  <div class="space-y-4 pb-10 text-slate-200 select-none">

    <!-- =================================================================== -->
    <!-- FILA 1: LOS 5 INDICADORES FINANCIEROS (SIMETRÍA 1:1 CON GRÁFICO)    -->
    <!-- =================================================================== -->
    <section class="grid grid-cols-1 md:grid-cols-5 gap-3">
      <!-- 1. COMPROMETIDO -->
      <div class="bg-[#0f1629] border border-white/10 rounded-xl p-3.5 relative overflow-hidden">
        <div class="flex items-center justify-between">
          <span class="text-[10px] font-mono font-bold uppercase tracking-wider text-blue-400">1. Comprometido (Ganadas)</span>
          <span class="text-[10px] font-mono px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-300 border border-blue-500/20">
            {{ kpisCalculados.comprometido_ots }} OTs
          </span>
        </div>
        <div class="text-xl font-black font-mono text-white mt-1.5">{{ fmtCLP(kpisCalculados.comprometido_neto) }}</div>
        <div class="flex items-center justify-between mt-2 text-[10px] text-slate-400">
          <span>{{ kpisCalculados.con_oc_count }} con OC/Exenta · {{ kpisCalculados.sin_oc_count }} falta OC</span>
          <span class="font-mono text-blue-400 font-bold">Base 100%</span>
        </div>
        <div class="w-full h-1 bg-slate-800 rounded-full mt-1.5 overflow-hidden">
          <div class="h-full bg-blue-500 w-full"></div>
        </div>
      </div>

      <!-- 2. DEVENGADO (REPORTS) -->
      <div class="bg-[#0f1629] border border-cyan-500/25 rounded-xl p-3.5 relative overflow-hidden">
        <div class="flex items-center justify-between">
          <span class="text-[10px] font-mono font-bold uppercase tracking-wider text-cyan-300">2. Devengado (Reports)</span>
          <span class="text-[10px] font-mono px-1.5 py-0.5 rounded bg-cyan-500/10 text-cyan-300 border border-cyan-500/20">
            {{ kpisCalculados.devengado_reports }} Rep · {{ kpisCalculados.devengado_horas }}h
          </span>
        </div>
        <div class="text-xl font-black font-mono text-cyan-300 mt-1.5">{{ fmtCLP(kpisCalculados.devengado_neto) }}</div>
        <div class="flex items-center justify-between mt-2 text-[10px] text-slate-400">
          <span>{{ pctSobreBase(kpisCalculados.devengado_neto) }}% ejecutado en terreno</span>
          <span class="font-mono text-cyan-300 font-bold">Avance Real</span>
        </div>
        <div class="w-full h-1 bg-slate-800 rounded-full mt-1.5 overflow-hidden">
          <div class="h-full bg-cyan-400 transition-all duration-300" :style="{ width: Math.min(100, pctSobreBase(kpisCalculados.devengado_neto)) + '%' }"></div>
        </div>
      </div>

      <!-- 3. CERRADO EN ITS -->
      <div class="bg-[#0f1629] border border-indigo-500/25 rounded-xl p-3.5 relative overflow-hidden">
        <div class="flex items-center justify-between">
          <span class="text-[10px] font-mono font-bold uppercase tracking-wider text-indigo-300">3. Cerrado en ITS</span>
          <span class="text-[10px] font-mono px-1.5 py-0.5 rounded bg-indigo-500/10 text-indigo-300 border border-indigo-500/20">
            {{ kpisCalculados.cerrado_its_count }} ITS
          </span>
        </div>
        <div class="text-xl font-black font-mono text-indigo-300 mt-1.5">{{ fmtCLP(kpisCalculados.cerrado_its_neto) }}</div>
        <div class="flex items-center justify-between mt-2 text-[10px] text-slate-400">
          <span>Costos ITS: <strong class="text-slate-200 font-mono">{{ fmtCLP(kpisCalculados.cerrado_its_costos) }}</strong></span>
          <span class="font-mono text-emerald-400 font-bold">Mg {{ kpisCalculados.margen_its_global }}%</span>
        </div>
        <div class="w-full h-1 bg-slate-800 rounded-full mt-1.5 overflow-hidden">
          <div class="h-full bg-indigo-400 transition-all duration-300" :style="{ width: Math.min(100, pctSobreBase(kpisCalculados.cerrado_its_neto)) + '%' }"></div>
        </div>
      </div>

      <!-- 4. EMITIDO EN EDP (FE) -->
      <div class="bg-[#0f1629] border border-amber-500/30 rounded-xl p-3.5 relative overflow-hidden">
        <div class="flex items-center justify-between">
          <span class="text-[10px] font-mono font-bold uppercase tracking-wider text-amber-300">4. Emitido en EDP (FE)</span>
          <span class="text-[10px] font-mono px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-300 border border-amber-500/20">
            {{ kpisCalculados.emitido_edp_count }} EDP
          </span>
        </div>
        <div class="text-xl font-black font-mono text-amber-300 mt-1.5">{{ fmtCLP(kpisCalculados.emitido_edp_neto) }}</div>
        <div class="flex items-center justify-between mt-2 text-[10px]">
          <span class="text-emerald-400 font-bold">
            🟢 {{ kpisCalculados.listos_facturar_count }} Listos Facturar ({{ fmtCLP(kpisCalculados.listos_facturar_neto) }})
          </span>
        </div>
        <div class="w-full h-1 bg-slate-800 rounded-full mt-1.5 overflow-hidden">
          <div class="h-full bg-amber-400 transition-all duration-300" :style="{ width: Math.min(100, pctSobreBase(kpisCalculados.emitido_edp_neto)) + '%' }"></div>
        </div>
      </div>

      <!-- 5. FACTURADO DTE -->
      <div class="bg-[#0f1629] border border-emerald-500/30 rounded-xl p-3.5 relative overflow-hidden">
        <div class="flex items-center justify-between">
          <span class="text-[10px] font-mono font-bold uppercase tracking-wider text-emerald-400">5. Facturado DTE (SII)</span>
          <span class="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-300 border border-emerald-500/20">
            {{ kpisCalculados.facturado_count }} DTE
          </span>
        </div>
        <div class="text-xl font-black font-mono text-emerald-400 mt-1.5">{{ fmtCLP(kpisCalculados.facturado_neto) }}</div>
        <div class="flex items-center justify-between mt-2 text-[10px] text-slate-400">
          <span>Brecha por Facturar: <strong class="text-amber-300 font-mono">{{ fmtCLP(kpisCalculados.brecha_por_facturar_neto) }}</strong></span>
        </div>
        <div class="w-full h-1 bg-slate-800 rounded-full mt-1.5 overflow-hidden">
          <div class="h-full bg-emerald-500 transition-all duration-300" :style="{ width: Math.min(100, pctSobreBase(kpisCalculados.facturado_neto)) + '%' }"></div>
        </div>
      </div>
    </section>

    <!-- =================================================================== -->
    <!-- FILA 2: GRÁFICO BI FULL-WIDTH (6 MESES MENSUAL / MES SEMANAL)       -->
    <!-- =================================================================== -->
    <div class="bg-[#0f1629] border border-white/5 rounded-xl p-4">
      <div class="flex flex-wrap items-center justify-between gap-3 mb-3">
        <div>
          <div class="flex items-center gap-2.5 flex-wrap">
            <h3 class="text-xs font-black uppercase tracking-wider text-white">
              {{ dimensionGrafico === '6meses'
                ? 'Comparativa de las 5 Variables Financieras — Últimos 6 Meses (Agrupado Mensual)'
                : `Comparativa de las 5 Variables Financieras — ${labelMesActivo} (Agrupado Semanal)`
              }}
            </h3>
            <span class="text-[10px] font-mono px-2 py-0.5 rounded bg-blue-500/10 text-blue-300 border border-blue-500/20">
              {{ dimensionGrafico === '6meses' ? 'Haz clic en cualquier mes para desglosar sus semanas' : 'Evolución semanal dentro del periodo seleccionado' }}
            </span>
          </div>
          <p class="text-[11px] text-slate-400 mt-0.5">
            Simetría 1 a 1 con los indicadores superiores:
            <span class="text-blue-400 font-semibold">1. Comprometido</span> ·
            <span class="text-cyan-300 font-semibold">2. Devengado Reports</span> ·
            <span class="text-indigo-300 font-semibold">3. Cerrado ITS</span> ·
            <span class="text-amber-300 font-semibold">4. Emitido EDP</span> ·
            <span class="text-emerald-400 font-semibold">5. Facturado DTE</span>
          </p>
        </div>

        <!-- Controles de Periodo (Rango Fecha Desde - Hasta + Presets) y Dimensiones del Gráfico -->
        <div class="flex flex-wrap items-center gap-2">
          <div class="flex items-center bg-[#070b14] p-0.5 rounded-lg border border-white/10 text-[11px] gap-0.5">
            <button
              v-for="pr in [
                { id: 'MES_ACTUAL', label: 'Mes Actual' },
                { id: 'MES_ANTERIOR', label: 'Mes Anterior' },
                { id: 'TODO_6M', label: 'Todo (6M)' }
              ]"
              :key="pr.id"
              @click="aplicarPresetGlobal(pr.id)"
              :class="presetFechaGlobal === pr.id ? 'bg-amber-500 text-slate-950 font-black shadow' : 'text-slate-400 hover:text-white'"
              class="px-2.5 py-1 rounded font-bold transition-all cursor-pointer"
            >
              {{ pr.label }}
            </button>
          </div>

          <div class="flex items-center gap-1.5 bg-[#070b14] px-2.5 py-1 rounded-lg border border-amber-500/30 text-xs">
            <span class="text-[10px] font-mono text-amber-300 uppercase font-bold">Desde:</span>
            <input
              v-model="fechaDesdeGlobal"
              type="date"
              @change="onChangeFechaGlobal"
              class="bg-slate-900 border border-white/10 rounded px-1.5 py-0.5 text-white font-mono text-[11px] focus:border-amber-400 outline-none"
            />
            <span class="text-[10px] font-mono text-amber-300 uppercase font-bold ml-1">Hasta:</span>
            <input
              v-model="fechaHastaGlobal"
              type="date"
              @change="onChangeFechaGlobal"
              class="bg-slate-900 border border-white/10 rounded px-1.5 py-0.5 text-white font-mono text-[11px] focus:border-amber-400 outline-none"
            />
            <button
              v-if="fechaDesdeGlobal || fechaHastaGlobal"
              @click="aplicarPresetGlobal('TODO_6M')"
              class="ml-1 px-1.5 py-0.5 rounded bg-rose-500/20 hover:bg-rose-500 text-rose-300 hover:text-white font-mono text-[10px] font-bold cursor-pointer transition-colors"
              title="Limpiar rango de fechas"
            >
              ✕
            </button>
          </div>

          <div class="flex items-center gap-1.5 bg-[#070b14] px-2.5 py-1 rounded-lg border border-white/10 text-xs">
            <span class="text-[10px] font-mono text-slate-400 uppercase">Periodo:</span>
            <select
              v-model="mesFiltroActivo"
              @change="onSelectMesFiltro"
              class="bg-[#070b14] text-amber-400 font-mono font-bold text-xs outline-none cursor-pointer"
            >
              <option value="ALL_6M">Todos los Periodos (Rango Activo)</option>
              <option v-for="m in opcionesMesesDisponibles" :key="m.key" :value="m.key">
                {{ m.label }}
              </option>
            </select>
          </div>

          <div class="flex items-center bg-[#070b14] p-1 rounded-lg border border-white/10 text-xs gap-1">
            <button
              @click="dimensionGrafico = '6meses'"
              :class="dimensionGrafico === '6meses' ? 'bg-blue-600 text-white shadow' : 'text-slate-400 hover:text-white'"
              class="px-3 py-1 rounded font-bold transition-all cursor-pointer"
            >
              📅 1. Últimos 6 Meses (Mensual)
            </button>
            <button
              @click="dimensionGrafico = 'semanal'"
              :class="dimensionGrafico === 'semanal' ? 'bg-blue-600 text-white shadow' : 'text-slate-400 hover:text-white'"
              class="px-3 py-1 rounded font-bold transition-all cursor-pointer"
            >
              📆 2. Mes en Curso (Semanal)
            </button>
          </div>

          <button
            @click="cargarDatos"
            :disabled="cargando"
            class="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-mono text-slate-300 cursor-pointer transition-colors"
            title="Sincronizar datos desde BD"
          >
            {{ cargando ? '⏳...' : '🔄' }}
          </button>
        </div>
      </div>

      <!-- Lienzo del Gráfico de Columnas Agrupadas (5 Series) -->
      <div class="relative pt-4 pb-2 px-2">
        <!-- Líneas guía horizontales -->
        <div class="h-56 flex items-end justify-around gap-3 border-b border-slate-800 relative">
          <div class="absolute inset-0 flex flex-col justify-between pointer-events-none">
            <div v-for="tick in 4" :key="tick" class="border-b border-white/[0.04] w-full flex items-center">
              <span class="text-[9px] font-mono text-slate-600 -mt-3">
                {{ fmtMillones(maxValorGrafico * ((5 - tick) / 4)) }}
              </span>
            </div>
          </div>

          <!-- Grupos de 5 Columnas por Categoría (Mes o Semana) -->
          <div
            v-for="(grupo, gIdx) in seriesGraficoActual"
            :key="gIdx"
            @click="onClickGrupoGrafico(grupo)"
            class="relative group flex-1 flex flex-col items-center h-full justify-end z-10 cursor-pointer px-1 hover:bg-white/[0.02] rounded-t-lg transition-colors"
          >
            <div class="flex items-end justify-center gap-1 sm:gap-1.5 w-full h-48 px-1">
              <!-- 1. Comprometido -->
              <div
                class="w-3 sm:w-4 rounded-t-[4px] bg-[#3b82f6] transition-all duration-300 group-hover:brightness-110"
                :style="{ height: calcAlturaBarra(grupo.comprometido, maxValorGrafico, 180) + 'px' }"
              ></div>
              <!-- 2. Devengado -->
              <div
                class="w-3 sm:w-4 rounded-t-[4px] bg-[#22d3ee] transition-all duration-300 group-hover:brightness-110"
                :style="{ height: calcAlturaBarra(grupo.devengado, maxValorGrafico, 180) + 'px' }"
              ></div>
              <!-- 3. Cerrado ITS -->
              <div
                class="w-3 sm:w-4 rounded-t-[4px] bg-[#818cf8] transition-all duration-300 group-hover:brightness-110"
                :style="{ height: calcAlturaBarra(grupo.its, maxValorGrafico, 180) + 'px' }"
              ></div>
              <!-- 4. Emitido EDP -->
              <div
                class="w-3 sm:w-4 rounded-t-[4px] bg-[#fbbf24] transition-all duration-300 group-hover:brightness-110"
                :style="{ height: calcAlturaBarra(grupo.edp, maxValorGrafico, 180) + 'px' }"
              ></div>
              <!-- 5. Facturado DTE -->
              <div
                class="w-3 sm:w-4 rounded-t-[4px] bg-[#10b981] transition-all duration-300 group-hover:brightness-110"
                :style="{ height: calcAlturaBarra(grupo.facturado, maxValorGrafico, 180) + 'px' }"
              ></div>
            </div>

            <!-- Tooltip Flotante al pasar el mouse -->
            <div class="hidden group-hover:block absolute bottom-full mb-2 z-40 w-64 bg-[#070b14] border border-slate-700 rounded-lg p-3 shadow-2xl text-[11px] font-mono pointer-events-none">
              <div class="font-bold text-white mb-1.5 border-b border-white/10 pb-1 flex justify-between">
                <span>{{ grupo.label }}</span>
                <span class="text-slate-400">{{ grupo.count }} OTs</span>
              </div>
              <div class="space-y-1">
                <div class="flex justify-between text-slate-300">
                  <span class="flex items-center gap-1.5"><span class="w-2 h-2 rounded-full bg-[#3b82f6]"></span>Comprometido:</span>
                  <strong class="text-white">{{ fmtCLP(grupo.comprometido) }}</strong>
                </div>
                <div class="flex justify-between text-slate-300">
                  <span class="flex items-center gap-1.5"><span class="w-2 h-2 rounded-full bg-[#22d3ee]"></span>Devengado Reports:</span>
                  <strong class="text-white">{{ fmtCLP(grupo.devengado) }}</strong>
                </div>
                <div class="flex justify-between text-slate-300">
                  <span class="flex items-center gap-1.5"><span class="w-2 h-2 rounded-full bg-[#818cf8]"></span>Cerrado ITS:</span>
                  <strong class="text-white">{{ fmtCLP(grupo.its) }}</strong>
                </div>
                <div class="flex justify-between text-slate-300">
                  <span class="flex items-center gap-1.5"><span class="w-2 h-2 rounded-full bg-[#fbbf24]"></span>Emitido EDP (FE):</span>
                  <strong class="text-white">{{ fmtCLP(grupo.edp) }}</strong>
                </div>
                <div class="flex justify-between text-slate-300">
                  <span class="flex items-center gap-1.5"><span class="w-2 h-2 rounded-full bg-[#10b981]"></span>Facturado DTE:</span>
                  <strong class="text-white">{{ fmtCLP(grupo.facturado) }}</strong>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- Etiquetas Eje X -->
        <div class="flex items-center justify-around gap-3 pt-2">
          <div
            v-for="(grupo, gIdx) in seriesGraficoActual"
            :key="'lbl-' + gIdx"
            class="flex-1 text-center font-mono text-[11px] font-semibold text-slate-300"
          >
            {{ grupo.corto }}
          </div>
        </div>

        <!-- Leyenda Inferior -->
        <div class="flex flex-wrap items-center justify-center gap-5 mt-3 pt-2 border-t border-white/5 text-[11px] font-semibold text-slate-300">
          <span class="flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-full bg-[#3b82f6]"></span>1. Comprometido (Cotización)</span>
          <span class="flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-full bg-[#22d3ee]"></span>2. Devengado (Reports)</span>
          <span class="flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-full bg-[#818cf8]"></span>3. Cerrado en ITS</span>
          <span class="flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-full bg-[#fbbf24]"></span>4. Emitido en EDP (FE)</span>
          <span class="flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-full bg-[#10b981]"></span>5. Facturado DTE</span>
        </div>
      </div>
    </div>

    <!-- =================================================================== -->
    <!-- FILA 3: BARRA DE LOS 5 SUBMENÚS OPERATIVOS + FILTROS + EXCEL        -->
    <!-- =================================================================== -->
    <div class="bg-[#0f1629] border border-white/5 rounded-xl p-2.5 flex flex-wrap items-center justify-between gap-3">
      <!-- 5 Submenús -->
      <div class="flex flex-wrap items-center bg-[#070b14] p-1 rounded-lg border border-white/10 gap-1">
        <button
          @click="submenuActivo = 'procesos'"
          :class="submenuActivo === 'procesos' ? 'bg-blue-600 text-white shadow' : 'text-slate-400 hover:text-white'"
          class="px-3 py-1.5 rounded-md text-xs font-bold transition-all flex items-center gap-2 cursor-pointer"
        >
          <span>1. Avance y Calce por Proceso</span>
          <span class="px-1.5 py-0.2 rounded bg-black/30 font-mono text-[10px]">{{ procesosFiltradosTabla.length }}</span>
        </button>

        <button
          @click="submenuActivo = 'operadores'"
          :class="submenuActivo === 'operadores' ? 'bg-blue-600 text-white shadow' : 'text-slate-400 hover:text-white'"
          class="px-3 py-1.5 rounded-md text-xs font-bold transition-all flex items-center gap-2 cursor-pointer"
        >
          <span>2. Horas Operadores / Riggers</span>
          <span class="px-1.5 py-0.2 rounded bg-white/5 font-mono text-[10px]">{{ jornadasPersonalFiltradas.length }}</span>
        </button>

        <button
          @click="submenuActivo = 'equipos'"
          :class="submenuActivo === 'equipos' ? 'bg-blue-600 text-white shadow' : 'text-slate-400 hover:text-white'"
          class="px-3 py-1.5 rounded-md text-xs font-bold transition-all flex items-center gap-2 cursor-pointer"
        >
          <span>3. Ventas por Grúa / Equipo</span>
          <span class="px-1.5 py-0.2 rounded bg-white/5 font-mono text-[10px]">{{ equiposFiltrados.length }}</span>
        </button>

        <button
          @click="submenuActivo = 'combustible'"
          :class="submenuActivo === 'combustible' ? 'bg-blue-600 text-white shadow' : 'text-slate-400 hover:text-white'"
          class="px-3 py-1.5 rounded-md text-xs font-bold transition-all flex items-center gap-2 cursor-pointer"
        >
          <span>4. Combustible y Rendimientos</span>
          <span class="px-1.5 py-0.2 rounded bg-white/5 font-mono text-[10px]">{{ cargasCombustibleFiltradas.length }}</span>
        </button>

        <button
          @click="submenuActivo = 'bodega'"
          :class="submenuActivo === 'bodega' ? 'bg-blue-600 text-white shadow' : 'text-slate-400 hover:text-white'"
          class="px-3 py-1.5 rounded-md text-xs font-bold transition-all flex items-center gap-2 cursor-pointer"
        >
          <span>5. Salidas de Bodega (C. Costos)</span>
          <span class="px-1.5 py-0.2 rounded bg-white/5 font-mono text-[10px]">{{ salidasBodegaFiltradas.length }}</span>
        </button>

        <button
          @click="submenuActivo = 'rh'"
          :class="submenuActivo === 'rh' ? 'bg-amber-500 text-slate-950 font-black shadow' : 'text-amber-300 hover:text-white'"
          class="px-3 py-1.5 rounded-md text-xs font-bold transition-all flex items-center gap-2 cursor-pointer"
        >
          <span>6. RH</span>
          <span class="px-1.5 py-0.2 rounded bg-black/30 font-mono text-[10px]">{{ anexosRhFiltrados.length }}</span>
        </button>
      </div>

      <!-- Filtros rápidos documentales + Buscador + Exportar Excel -->
      <div class="flex flex-wrap items-center gap-2">
        <!-- Pestañas de Trabajo por Tarea (Task Buckets) con Contadores Dinámicos -->
        <div v-if="submenuActivo === 'procesos'" class="flex items-center bg-[#070b14] p-1 rounded-lg border border-white/10 text-[11px] gap-1 flex-wrap">
          <button
            @click="filtroEstadoDoc = 'LISTO_FACTURAR'"
            :class="filtroEstadoDoc === 'LISTO_FACTURAR' ? 'bg-emerald-600 text-white font-black shadow-md' : 'text-emerald-400 hover:bg-white/5 font-semibold'"
            class="px-2.5 py-1 rounded transition-all cursor-pointer flex items-center gap-1.5"
            title="OTs con EDP visado listas para emitir Factura DTE"
          >
            <span>🟢 Por Facturar</span>
            <span class="px-1.5 py-0.2 rounded-full bg-black/40 font-mono text-[10px]">{{ countPorFacturar }}</span>
          </button>
          <button
            @click="filtroEstadoDoc = 'FALTA_OC'"
            :class="filtroEstadoDoc === 'FALTA_OC' ? 'bg-orange-600 text-white font-black shadow-md' : 'text-orange-300 hover:bg-white/5 font-semibold'"
            class="px-2.5 py-1 rounded transition-all cursor-pointer flex items-center gap-1.5"
            title="OTs retenidas que requieren Orden de Compra que debe cargar Comercial"
          >
            <span>⏳ Retenidas por OC</span>
            <span class="px-1.5 py-0.2 rounded-full bg-black/40 font-mono text-[10px]">{{ countFaltaOc }}</span>
          </button>
          <button
            @click="filtroEstadoDoc = 'FACTURADO'"
            :class="filtroEstadoDoc === 'FACTURADO' ? 'bg-blue-600 text-white font-black shadow-md' : 'text-blue-300 hover:bg-white/5 font-semibold'"
            class="px-2.5 py-1 rounded transition-all cursor-pointer flex items-center gap-1.5"
            title="OTs con DTE emitido en el SII"
          >
            <span>✅ Facturadas</span>
            <span class="px-1.5 py-0.2 rounded-full bg-black/40 font-mono text-[10px]">{{ countFacturado }}</span>
          </button>
          <button
            @click="filtroEstadoDoc = 'TODOS'; filtroBandejaContable = 'TODAS'"
            :class="filtroEstadoDoc === 'TODOS' ? 'bg-slate-700 text-white font-black shadow-md' : 'text-slate-300 hover:bg-white/5'"
            class="px-2.5 py-1 rounded transition-all cursor-pointer flex items-center gap-1.5"
            title="Cartera completa del periodo sin filtros"
          >
            <span>🌐 Todas las OTs</span>
            <span class="px-1.5 py-0.2 rounded-full bg-black/40 font-mono text-[10px]">{{ procesosFiltradosPeriodo.length }}</span>
          </button>
        </div>

        <div class="relative">
          <span class="absolute left-2.5 top-1.5 text-xs text-slate-500">🔍</span>
          <input
            v-model="busquedaTexto"
            type="text"
            placeholder="Buscar OT, cliente, OC, folio DTE..."
            class="bg-[#070b14] border border-white/10 rounded-lg pl-8 pr-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 w-56"
          />
        </div>

        <select
          v-model="filtroVendedorContabilidad"
          class="bg-[#070b14] border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-indigo-300 font-semibold focus:outline-none focus:border-indigo-500 cursor-pointer"
          title="Filtrar por Ejecutivo Comercial"
        >
          <option value="TODOS">👤 Todos los Ejecutivos</option>
          <option v-for="v in listaVendedoresContabilidad" :key="v" :value="v">
            {{ v }}
          </option>
        </select>

        <button
          v-if="submenuActivo === 'operadores'"
          @click="exportarExcelFormatoOmarRRHH"
          class="px-3 py-1.5 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-black rounded-lg text-xs flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
          title="Descargar planilla oficial RRHH con fórmulas vivas (Consolidado + 1 hoja por trabajador)"
        >
          <span>🖨️</span>
          <span>Planilla Horas RRHH (Fórmulas) (.xlsx)</span>
        </button>

        <button
          @click="exportarExcelActivo"
          class="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-lg text-xs flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
        >
          <span>📥</span>
          <span>Exportar Excel (.xlsx)</span>
        </button>

        <button
          @click="exportarPlanillaServicios"
          class="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-lg text-xs flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
          title="Descargar Planilla SERVICIOS (Hoja1 Viáticos + Sábana completa 43 columnas)"
        >
          <span>📥</span>
          <span>Planilla SERVICIOS (.xlsx)</span>
        </button>
      </div>
    </div>

    <!-- =================================================================== -->
    <!-- SUBMENÚ 1: TABLA DE AVANCE, CALCE Y MINI-GRÁFICO DE 5 BARRAS POR OT -->
    <!-- =================================================================== -->
    <section v-if="submenuActivo === 'procesos'" class="bg-[#0f1629] border border-white/5 rounded-xl overflow-hidden shadow-lg">
      <div class="overflow-x-auto">
        <table class="w-full text-left border-collapse">
          <thead>
            <tr class="bg-[#070b14] border-b border-white/10 text-[10px] font-bold text-slate-400 uppercase tracking-wider font-mono">
              <th class="py-3 px-3.5">Proceso / Periodo / Mandante</th>
              <th class="py-3 px-3 text-right">1. Compromiso vs Operado<br/><span class="text-[9px] text-blue-400 font-normal">Cotización &amp; Reports Diarios</span></th>
              <th class="py-3 px-3 text-center">2. Respaldo Documental<br/><span class="text-[9px] text-indigo-400 font-normal">OC Mandante &bull; ITS &bull; Circuito FES</span></th>
              <th class="py-3 px-3 text-right">3. Saldo por Facturar<br/><span class="text-[9px] text-amber-400 font-normal">Neto Pendiente &bull; Desviación</span></th>
              <th class="py-3 px-3.5 text-center min-w-[220px] bg-slate-900/60 border-l border-white/10">
                <span class="text-emerald-400 font-extrabold">⚡ ACCIÓN REQUERIDA (1 CLIC)</span><br/>
                <span class="text-[9px] text-slate-400 font-normal">Call to Action de Contabilidad</span>
              </th>
            </tr>
          </thead>
          <tbody class="divide-y divide-white/5 text-xs">
            <tr v-if="procesosFiltradosTabla.length === 0">
              <td colspan="5" class="py-10 text-center text-slate-400 font-mono">
                No se encontraron procesos para los filtros seleccionados.
              </td>
            </tr>
            <template
              v-for="p in procesosFiltradosTabla"
              :key="p.id_proyecto"
            >
            <tr
              class="hover:bg-white/[0.02] transition-colors align-top"
            >
              <!-- Columna 1: Datos del Proceso + Mini-Gráfico de 5 Barras -->
              <td class="py-3 px-3.5">
                <div class="flex items-center justify-between gap-4">
                  <div class="min-w-0">
                    <div class="flex items-center gap-2 flex-wrap">
                      <span
                        @click="abrirPdfOficialCotizacion(p)"
                        class="font-mono font-bold text-amber-400 hover:underline cursor-pointer inline-flex items-center gap-1"
                        title="Abrir PDF Oficial de la Cotización Comercial"
                      >
                        {{ p.codi_proyecto }} ↗
                      </span>
                      <span class="text-[10px] font-mono px-1.5 py-0.2 rounded bg-white/5 text-slate-400">
                        {{ obtenerEtiquetaSemana(p.fecha_inicio || p.fecha_creacion) }}
                      </span>
                      <span
                        class="text-[10px] font-semibold px-1.5 py-0.5 rounded"
                        :class="claseBadgeEmpresa(p.id_empresa)"
                      >
                        {{ p.empresa_emisora || 'Grúas San Pablo' }}
                      </span>
                    </div>
                    <div class="font-bold text-white mt-0.5 truncate max-w-xs">{{ p.cliente_nombre }}</div>
                    <div class="text-[11px] text-slate-400 truncate max-w-xs">{{ p.obra_nombre }}</div>
                    <div class="text-[10px] text-indigo-300 font-mono mt-0.5 truncate max-w-xs">👤 {{ p.vendedor_nombre || 'Sin Ejecutivo' }}</div>
                  </div>

                  <!-- MINI-GRÁFICO DE LAS 5 BARRAS VERTICALES DEL PROCESO -->
                  <div class="relative group flex flex-col items-center shrink-0 ml-2">
                    <div class="flex items-end gap-1.5 h-12 px-2.5 pt-1 bg-[#070b14]/70 rounded-t-lg border-x border-t border-white/5 border-b border-slate-700">
                      <div
                        :style="{ height: calcAlturaMiniBarra(p, p.monto_comprometido) + 'px' }"
                        class="w-3.5 rounded-t-[3px] bg-[#3b82f6] transition-all group-hover:brightness-110"
                      ></div>
                      <div
                        :style="{ height: calcAlturaMiniBarra(p, p.monto_devengado_reports) + 'px' }"
                        class="w-3.5 rounded-t-[3px] bg-[#22d3ee] transition-all group-hover:brightness-110"
                      ></div>
                      <div
                        :style="{ height: calcAlturaMiniBarra(p, p.monto_its_neto) + 'px' }"
                        :class="p.monto_its_neto > 0 ? 'bg-[#818cf8]' : 'bg-slate-800'"
                        class="w-3.5 rounded-t-[3px] transition-all group-hover:brightness-110"
                      ></div>
                      <div
                        :style="{ height: calcAlturaMiniBarra(p, p.monto_edp_neto) + 'px' }"
                        :class="p.monto_edp_neto > 0 ? 'bg-[#fbbf24]' : 'bg-slate-800'"
                        class="w-3.5 rounded-t-[3px] transition-all group-hover:brightness-110"
                      ></div>
                      <div
                        :style="{ height: calcAlturaMiniBarra(p, p.monto_facturado_neto) + 'px' }"
                        :class="p.monto_facturado_neto > 0 ? 'bg-[#10b981]' : 'bg-slate-800'"
                        class="w-3.5 rounded-t-[3px] transition-all group-hover:brightness-110"
                      ></div>
                    </div>

                    <!-- Tooltip flotante al pasar el mouse -->
                    <div class="hidden group-hover:block absolute left-full ml-2 top-1/2 -translate-y-1/2 z-40 w-60 bg-[#070b14] border border-slate-700 rounded-lg p-2.5 shadow-2xl text-[10px] font-mono pointer-events-none">
                      <div class="font-bold text-white mb-1 border-b border-white/10 pb-1">{{ p.codi_proyecto }}</div>
                      <div class="flex justify-between text-slate-300">
                        <span class="flex items-center gap-1"><span class="w-2 h-2 rounded-full bg-[#3b82f6]"></span>Comprometido:</span>
                        <strong class="text-white">{{ fmtCLP(p.monto_comprometido) }}</strong>
                      </div>
                      <div class="flex justify-between text-slate-300">
                        <span class="flex items-center gap-1"><span class="w-2 h-2 rounded-full bg-[#22d3ee]"></span>Devengado Reports:</span>
                        <strong class="text-white">{{ fmtCLP(p.monto_devengado_reports) }}</strong>
                      </div>
                      <div class="flex justify-between text-slate-300">
                        <span class="flex items-center gap-1"><span class="w-2 h-2 rounded-full bg-[#818cf8]"></span>Cerrado ITS:</span>
                        <strong class="text-white">{{ fmtCLP(p.monto_its_neto) }}</strong>
                      </div>
                      <div class="flex justify-between text-slate-300">
                        <span class="flex items-center gap-1"><span class="w-2 h-2 rounded-full bg-[#fbbf24]"></span>Emitido EDP:</span>
                        <strong class="text-white">{{ fmtCLP(p.monto_edp_neto) }}</strong>
                      </div>
                      <div class="flex justify-between text-slate-300">
                        <span class="flex items-center gap-1"><span class="w-2 h-2 rounded-full bg-[#10b981]"></span>Facturado DTE:</span>
                        <strong class="text-white">{{ fmtCLP(p.monto_facturado_neto) }}</strong>
                      </div>
                    </div>
                  </div>
                </div>
              </td>

              <!-- Columna 2: Compromiso vs Operado -->
              <td class="py-3 px-3 text-right font-mono">
                <div class="font-bold text-white" title="Monto Comprometido en Cotización">{{ fmtCLP(p.monto_comprometido) }}</div>
                <div class="text-[11px] text-cyan-300 font-semibold mt-0.5" title="Monto Devengado en Reports Diarios">
                  Dev: {{ fmtCLP(p.monto_devengado_reports) }}
                </div>
                <div class="text-[10px] text-slate-400">{{ p.horas_facturables }} hrs operadas</div>
                <div class="mt-1 flex items-center justify-end gap-1">
                  <button
                    v-if="p.total_reports === 1 && p.reports_lista && p.reports_lista.length === 1"
                    @click="abrirPdfReportIndividual(p.reports_lista[0].id_reporte_avance)"
                    class="px-2 py-0.5 rounded text-[10px] font-mono bg-cyan-500/15 hover:bg-cyan-600 text-cyan-300 hover:text-white border border-cyan-500/30 transition-colors cursor-pointer flex items-center gap-1"
                    title="Abrir PDF Oficial del Report con Firma FES"
                  >
                    📋 Report PDF ↗
                  </button>
                  <button
                    v-else-if="p.total_reports > 0"
                    @click="abrirModalDoc('REPORTS', p)"
                    class="px-2 py-0.5 rounded text-[10px] font-mono bg-cyan-500/15 hover:bg-cyan-600 text-cyan-300 hover:text-white border border-cyan-500/30 transition-colors cursor-pointer flex items-center gap-1"
                    title="Ver listado de reports para abrir sus PDFs individuales"
                  >
                    📋 {{ p.reports_validados }}/{{ p.total_reports }} Reports ↗
                  </button>
                  <span v-else-if="p.semaforo_contable === 'EN_ARRIENDO_RENTAL' || p.es_rental" class="text-[10px] text-violet-300 font-semibold">Arriendo Corrido (Rental)</span>
                  <span v-else class="text-[10px] text-slate-500">Sin reports</span>
                </div>
              </td>

              <!-- Columna 3: Respaldo Documental (OC Mandante, ITS, Expediente EDP, Firmas FES) -->
              <td class="py-3 px-3 text-center font-mono">
                <div class="flex flex-col items-center gap-1.5">
                  <!-- Fila 1: OC Mandante & ITS -->
                  <div class="flex items-center justify-center gap-1.5 flex-wrap">
                    <span
                      v-if="!p.requiere_oc_hes && !p.tiene_oc"
                      class="px-2 py-0.5 rounded text-[10px] font-mono bg-slate-800 text-slate-300 border border-white/5 select-none"
                      title="Servicio exento de OC / Facturación directa"
                    >
                      Exenta OC
                    </span>
                    <template v-else-if="p.tiene_oc">
                      <button
                        @click="abrirPdfOC(p)"
                        class="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-blue-500/15 hover:bg-blue-600 text-blue-300 hover:text-white border border-blue-500/30 transition-colors cursor-pointer"
                        title="Ver Orden de Compra del Cliente"
                      >
                        📎 {{ p.numero_oc || 'OC Mandante' }} ↗
                      </button>
                      <button
                        @click="abrirModalDoc('OC', p)"
                        class="px-1.5 py-0.5 rounded text-[9px] font-mono bg-white/5 hover:bg-blue-600/30 text-slate-300 hover:text-white border border-white/10 transition-colors cursor-pointer"
                        title="Revisar / Actualizar Orden de Compra Cliente"
                      >
                        ✏️ OC
                      </button>
                      <span
                        v-if="p.oc_rut_discrepante"
                        class="px-1.5 py-0.5 rounded text-[9px] font-mono font-bold bg-amber-500/20 text-amber-300 border border-amber-400/50 cursor-pointer"
                        :title="p.oc_alerta_rut || 'El RUT de la Orden de Compra difiere del RUT del cliente de la OT'"
                        @click="abrirModalDoc('OC', p)"
                      >
                        ⚠️ RUT OC Distinto ({{ p.oc_rut_emisor || 'Ver' }})
                      </span>
                    </template>
                    <span
                      v-else
                      @click="abrirModalDoc('OC', p)"
                      class="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 cursor-pointer transition-colors"
                      :title="`Falta OC: El Ejecutivo Comercial (${p.vendedor_nombre || 'Comercial'}) debe cargar la Orden de Compra. Haz clic para cargar OC.`"
                    >
                      ⚠️ Falta OC
                    </span>

                    <button
                      v-if="p.id_its"
                      @click="abrirPdfOficialIts(p)"
                      class="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-indigo-500/15 hover:bg-indigo-600 text-indigo-300 hover:text-white border border-indigo-500/30 transition-colors cursor-pointer flex items-center gap-1"
                      title="Abrir PDF Oficial de Término de Servicio (ITS)"
                    >
                      📊 {{ p.folio_its || `ITS-${p.id_its}` }} ↗
                    </button>
                    <span v-else class="px-1.5 py-0.5 rounded text-[9px] font-mono text-slate-600 bg-white/[0.02] border border-white/5">
                      S/ITS
                    </span>

                    <button
                      v-if="p.ocs_proveedor && p.ocs_proveedor.length > 0"
                      @click="abrirModalDoc('OC_PROV', p)"
                      class="px-1.5 py-0.5 rounded text-[9px] font-mono bg-purple-500/15 hover:bg-purple-600 text-purple-300 hover:text-white border border-purple-500/30 transition-colors cursor-pointer"
                      title="Ver Órdenes de Compra de Proveedores asociadas a la OT"
                    >
                      🛒 {{ p.ocs_proveedor.length }} OC Costo
                    </button>
                  </div>

                  <!-- Fila 2: Expediente EDP y Circuito FES (Control de Gestión + Contabilidad) -->
                  <div class="flex items-center justify-center gap-1 flex-wrap text-[9px]">
                    <!-- Caso 1: Exactamente 1 EDP emitido -->
                    <template v-if="(p.estados_pago_lista || []).length === 1">
                      <button
                        v-if="(p.estados_pago_lista[0].id_user_firma_1 || p.estados_pago_lista[0].visado_hito_1) && String(p.estados_pago_lista[0].estado_edp || 'BORRADOR').toUpperCase() !== 'BORRADOR'"
                        @click="abrirPdfEdpIndividual(p.estados_pago_lista[0].id_edp)"
                        class="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-amber-500/15 hover:bg-amber-500 text-amber-300 hover:text-slate-950 border border-amber-500/30 transition-colors cursor-pointer flex items-center gap-1"
                        title="Abrir Expediente PDF Oficial de este Estado de Pago con Firmas FES"
                      >
                        📑 {{ p.estados_pago_lista[0].numero_edp }} ↗
                      </button>
                      <button
                        v-else
                        @click="$emit('abrir-edp', { ...p, id_edp: p.estados_pago_lista[0].id_edp })"
                        class="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-500/30 transition-colors cursor-pointer flex items-center gap-1"
                        title="Pendiente Firma FES (Control de Gestión) — Abrir Carátula para revisar borrador"
                      >
                        ⏳ {{ p.estados_pago_lista[0].numero_edp }} (Carátula)
                      </button>
                      <span
                        @click="abrirModalDoc('FE', p)"
                        :class="(p.estados_pago_lista[0].firma_1_analista || p.estados_pago_lista[0].visado_hito_1) ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' : 'bg-slate-800 text-slate-500 border-white/5'"
                        class="px-1.5 py-0.2 rounded border cursor-pointer"
                        title="1° Control de Gestión"
                      >
                        1°Ctl {{ (p.estados_pago_lista[0].firma_1_analista || p.estados_pago_lista[0].visado_hito_1) ? '✓' : '·' }}
                      </span>
                      <span
                        @click="abrirModalDoc('FE', p)"
                        :class="(p.estados_pago_lista[0].aprobado_contabilidad || p.estados_pago_lista[0].firma_2_contabilidad) ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' : (['OBSERVADO_CONTABILIDAD', 'DEVUELTO_CONTABILIDAD'].includes(p.estados_pago_lista[0].estado_edp) ? 'bg-red-500/20 text-red-300 border-red-500/40' : (p.estados_pago_lista[0].facturas_count > 0 ? 'bg-amber-500/20 text-amber-300 border-amber-500/40' : 'bg-slate-800 text-slate-500 border-white/5'))"
                        class="px-1.5 py-0.2 rounded border cursor-pointer"
                        :title="(p.estados_pago_lista[0].aprobado_contabilidad || p.estados_pago_lista[0].firma_2_contabilidad) ? '2° Aprobado FES Contabilidad (Maritza Seguel)' : (p.estados_pago_lista[0].facturas_count > 0 ? 'Factura cargada — Pendiente Aprobación FES Contabilidad (Maritza Seguel)' : '2° Aprobación FES Contabilidad')"
                      >
                        2°Conta {{ (p.estados_pago_lista[0].aprobado_contabilidad || p.estados_pago_lista[0].firma_2_contabilidad) ? '✓' : (['OBSERVADO_CONTABILIDAD', 'DEVUELTO_CONTABILIDAD'].includes(p.estados_pago_lista[0].estado_edp) ? '↩️' : (p.estados_pago_lista[0].facturas_count > 0 ? '⏳' : '·')) }}
                      </span>
                      <button
                        v-if="p.estados_pago_lista[0].facturas_count > 0"
                        @click="abrirModalDoc('DTE', p, p.estados_pago_lista[0])"
                        class="px-1.5 py-0.2 rounded bg-emerald-500/15 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/30 cursor-pointer"
                        title="Ver Facturas DTE asociadas a este EDP"
                      >
                        🧾 {{ p.estados_pago_lista[0].facturas_count }} DTE
                      </button>
                    </template>

                    <!-- Caso >= 2: Multi-EDP (Chips individuales + Botón Desglose) -->
                    <template v-else-if="(p.estados_pago_lista || []).length > 1">
                      <div class="flex items-center justify-center gap-1 flex-wrap">
                        <button
                          v-for="edp in p.estados_pago_lista"
                          :key="edp.id_edp"
                          @click="(edp.id_user_firma_1 || edp.visado_hito_1) && String(edp.estado_edp || 'BORRADOR').toUpperCase() !== 'BORRADOR' ? abrirPdfEdpIndividual(edp.id_edp) : $emit('abrir-edp', { ...p, id_edp: edp.id_edp })"
                          :class="claseChipEdp(edp)"
                          class="px-1.5 py-0.5 rounded text-[9px] font-mono font-bold border transition-colors cursor-pointer"
                          :title="(edp.id_user_firma_1 || edp.visado_hito_1) && String(edp.estado_edp || 'BORRADOR').toUpperCase() !== 'BORRADOR' ? `Abrir PDF de ${edp.numero_edp} (${edp.estado_edp})` : `Abrir Carátula de ${edp.numero_edp} (Pendiente Firma FES)`"
                        >
                          {{ etiquetaChipEdp(edp) }}
                        </button>
                      </div>
                      <button
                        @click="toggleExpandirEdps(p.id_proyecto)"
                        class="mt-1 px-2 py-0.5 rounded text-[9px] font-mono font-bold bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 transition-colors cursor-pointer"
                        title="Expandir cuenta corriente individual por Estado de Pago y Facturas DTE"
                      >
                        {{ filasExpandidas[p.id_proyecto] ? '▴ Ocultar' : '▾ Desglosar' }} {{ p.estados_pago_lista.length }} EDPs / {{ p.facturas_count || 0 }} Facturas
                      </button>
                    </template>

                    <!-- Caso 0: Sin EDP emitido -->
                    <template v-else>
                      <span class="px-2 py-0.5 rounded text-[9px] font-mono text-slate-500 bg-white/[0.02] border border-white/5">
                        Sin EDP emitido
                      </span>
                      <button
                        v-if="p.reports_validados > 0"
                        @click="$emit('abrir-edp', p)"
                        class="px-1.5 py-0.5 rounded text-[9px] font-mono bg-amber-500/10 hover:bg-amber-500/20 text-amber-300/80 border border-amber-500/20 transition-colors cursor-pointer"
                        title="Abrir Carátula para previsualizar borrador de Estado de Pago"
                      >
                        👁️ Carátula
                      </button>
                    </template>
                  </div>
                </div>
              </td>

              <!-- Columna 4: Saldo por Facturar & Desviación -->
              <td class="py-3 px-3 text-right font-mono">
                <div v-if="p.edp_estado === 'CERRADO_INTERNO'">
                  <div class="font-bold text-amber-400">Servicio Interno</div>
                  <div class="text-[10px] text-slate-400">Compensado ($0)</div>
                </div>
                <div v-else-if="p.facturado && p.saldo_pendiente_facturar <= 0">
                  <template v-if="p.semaforo_contable === 'PENDIENTE_APROBACION_CONTA' || p.todos_edps_aprobados_conta === false">
                    <div class="font-bold text-cyan-300">Factura Cargada</div>
                    <div class="text-[10px] text-amber-300 font-semibold">⏳ Pend. Aprob. Conta</div>
                    <div class="text-[10px] text-slate-400">{{ fmtCLP(p.monto_facturado_neto) }}</div>
                  </template>
                  <template v-else>
                    <div class="font-bold text-emerald-400">100% Facturado</div>
                    <div class="text-[10px] text-slate-400">{{ fmtCLP(p.monto_facturado_neto) }}</div>
                  </template>
                </div>
                <div v-else>
                  <div class="font-bold text-amber-300 text-sm">
                    {{ fmtCLP(p.saldo_pendiente_facturar) }}
                  </div>
                  <div class="text-[10px] text-slate-400">
                    {{ p.facturado ? `Facturado: ${fmtCLP(p.monto_facturado_neto)}` : 'Por facturar' }}
                  </div>
                </div>

                <div
                  class="text-[10px] font-mono mt-1"
                  :class="p.variacion_edp_vs_cotizado > 0 ? 'text-cyan-300 font-bold' : (p.variacion_edp_vs_cotizado < 0 ? 'text-amber-300' : 'text-slate-500')"
                  title="Diferencia comercial entre el monto final del EDP y la cotización original (no corresponde a saldo pendiente por facturar)"
                >
                  {{ p.variacion_edp_vs_cotizado !== 0
                    ? 'Desv. vs Cotiz.: ' + (p.variacion_edp_vs_cotizado > 0 ? '+' : '') + fmtCLP(p.variacion_edp_vs_cotizado) + ` (${p.variacion_pct}%)`
                    : 'Desv. vs Cotiz.: $0'
                  }}
                </div>
              </td>

              <!-- Columna 5: ACCIÓN REQUERIDA (1 CLIC) - PRIMARY CALL TO ACTION -->
              <td class="py-3 px-3.5 bg-slate-900/40 border-l border-white/5 align-middle">
                <!-- Caso 1: Listo para Facturar (Acción Primaria Verde Esmeralda Sólida) -->
                <div
                  v-if="p.habilitado_facturar && (!p.facturado || p.saldo_pendiente_facturar > 0)"
                  class="space-y-1.5"
                >
                  <button
                    @click="abrirModalDoc('DTE', p)"
                    class="w-full py-2 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs shadow-lg shadow-emerald-950/70 hover:scale-[1.02] active:scale-[0.98] transition-all flex flex-col items-center justify-center gap-0.5 cursor-pointer"
                    title="Subir y asociar Factura PDF oficial (Laudus / SII)"
                  >
                    <span class="flex items-center gap-1.5">
                      <span>🧾</span>
                      <span>Cargar Factura Laudus ({{ fmtCLP(p.saldo_pendiente_facturar) }})</span>
                    </span>
                    <span
                      v-if="(p.estados_pago_lista || []).length > 1 && p.edps_pendientes_facturar_count > 0"
                      class="text-[9px] font-mono font-semibold text-emerald-100/90"
                    >
                      {{ p.edps_pendientes_facturar_count }} EDP pend. de {{ p.estados_pago_lista.length }}
                    </span>
                  </button>
                  <button
                    v-if="(p.estados_pago_lista || []).length > 1 && p.facturas_count > 0"
                    @click="toggleExpandirEdps(p.id_proyecto)"
                    class="w-full py-1 px-2.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 text-[10px] font-mono font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer"
                    title="Desplegar historial de EDPs y facturas DTE ya emitidas en este servicio"
                  >
                    <span>📄</span>
                    <span>Ver {{ p.facturas_count }} DTE(s) / Desglose</span>
                  </button>
                  <button
                    v-if="esAprobadorContabilidad"
                    @click="$emit('abrir-edp', p)"
                    class="w-full py-1 px-2.5 rounded-lg bg-blue-600/20 hover:bg-blue-600 text-blue-300 hover:text-white border border-blue-500/30 text-[10px] font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer"
                    title="Abrir Carátula EDP para Aprobar con Firma FES (Maritza) o devolver con observaciones a Yiara"
                  >
                    <span>🔏</span>
                    <span>{{ p.todos_edps_aprobados_conta ? 'Ver Carátula EDP (Aprobado)' : 'Aprobar / Devolver EDP (FES)' }}</span>
                  </button>
                  <button
                    v-else
                    @click="$emit('abrir-edp', p)"
                    class="w-full py-1 px-2.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-300 border border-white/10 text-[10px] font-mono flex items-center justify-center gap-1 transition-colors cursor-pointer"
                    title="Abrir Carátula EDP (Aprobación FES reservada a Maritza Seguel)"
                  >
                    <span>📑</span>
                    <span>Ver Carátula EDP</span>
                  </button>
                </div>

                <!-- Caso 3: Esperando OC que debe subir Comercial (Bloqueo Informativo para Contabilidad) -->
                <div
                  v-else-if="p.requiere_oc_hes && !p.tiene_oc && !p.facturado"
                  class="w-full py-2 px-2.5 rounded-lg bg-orange-950/40 text-orange-400 border border-orange-500/30 text-[11px] font-mono font-bold flex items-center justify-center gap-1.5 text-center select-none"
                  :title="`Facturación retenida: El Ejecutivo Comercial (${p.vendedor_nombre || 'Comercial'}) debe cargar la Orden de Compra para habilitar la emisión de factura.`"
                >
                  <span>⏳</span>
                  <span>Bloqueado: Falta OC (Comercial)</span>
                </div>

                <!-- Caso 3.5: Servicio Interno Compensado -->
                <div
                  v-else-if="p.edp_estado === 'CERRADO_INTERNO'"
                  class="w-full py-2 px-2.5 rounded-lg bg-amber-950/30 text-amber-300 border border-amber-500/30 text-[11px] font-mono font-bold flex items-center justify-center gap-1.5 text-center select-none"
                  title="Servicio cerrado administrativamente como compensación interna (sin emisión de DTE tributario)."
                >
                  <span>🏢</span>
                  <span>Servicio Interno (Compensado)</span>
                </div>

                <!-- Caso 4: Factura(s) 100% Cargadas (Diferenciado si falta o ya tiene Aprobación FES de Maritza) -->
                <div
                  v-else-if="p.facturado && p.saldo_pendiente_facturar <= 0"
                  class="space-y-1.5"
                >
                  <button
                    @click="abrirPdfFacturaDirecto(p)"
                    class="w-full py-1.5 px-2.5 rounded-lg bg-white/5 hover:bg-white/10 text-emerald-300 hover:text-white border border-emerald-500/30 text-[11px] font-mono font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                    title="Abrir PDF oficial de la Factura en pestaña nueva"
                  >
                    <span>📄</span>
                    <span>Ver Factura DTE #{{ p.factura_numero || 'Emitido' }} ↗</span>
                  </button>
                  <template v-if="p.semaforo_contable === 'PENDIENTE_APROBACION_CONTA' || p.todos_edps_aprobados_conta === false">
                    <button
                      v-if="esAprobadorContabilidad"
                      @click="$emit('abrir-edp', p)"
                      class="w-full py-1.5 px-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-[10px] font-black uppercase tracking-wider flex items-center justify-center gap-1 transition-colors cursor-pointer shadow"
                      title="Aprobar formalmente el EDP en Contabilidad con PIN FES (Maritza Seguel)"
                    >
                      <span>🔏</span>
                      <span>Aprobar EDP Contabilidad (FES)</span>
                    </button>
                    <div
                      v-else
                      class="space-y-1"
                    >
                      <div class="w-full py-1 px-2 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 text-[9.5px] font-mono font-bold text-center">
                        ⏳ Pendiente Aprobación Maritza
                      </div>
                      <button
                        @click="abrirModalDoc('DTE', p)"
                        class="w-full py-1 px-2 rounded bg-white/5 hover:bg-white/10 text-slate-300 border border-white/10 text-[9.5px] font-mono cursor-pointer"
                      >
                        ✏️ Gestionar DTE
                      </button>
                    </div>
                  </template>
                </div>

                <!-- Caso 5: En Arriendo Rental Activo o En Faena / Conciliación Reports -->
                <div v-else-if="p.semaforo_contable === 'EN_ARRIENDO_RENTAL'" class="text-center py-1">
                  <span class="px-2.5 py-1 rounded bg-violet-500/20 text-violet-200 text-[10px] font-mono font-bold border border-violet-500/40 inline-flex items-center gap-1.5">
                    <span class="w-2 h-2 rounded-full bg-emerald-400"></span>
                    <span>En Arriendo Rental Activo</span>
                  </span>
                </div>
                <div v-else class="text-center py-1">
                  <span class="px-2.5 py-1 rounded bg-slate-800 text-slate-400 text-[10px] font-mono border border-white/5 inline-flex items-center gap-1">
                    <span>⏱️</span>
                    <span>En Faena / Conciliación</span>
                  </span>
                </div>
              </td>
            </tr>

            <!-- Sub-fila Expandible: Cuenta Corriente Individual por EDP y DTEs Asociados -->
            <tr v-if="filasExpandidas[p.id_proyecto] && (p.estados_pago_lista || []).length > 0">
              <td colspan="5" class="p-0">
                <div class="bg-[#060a14] border-y border-amber-500/25 px-5 py-3 space-y-2">
                  <div class="flex items-center justify-between text-[10px] font-mono text-amber-300/90 uppercase tracking-wider">
                    <span>📑 Desglose Multi-EDP · {{ p.codi_proyecto }} ({{ p.estados_pago_lista.length }} cortes emitidos)</span>
                    <button
                      @click="toggleExpandirEdps(p.id_proyecto)"
                      class="text-slate-400 hover:text-white cursor-pointer"
                    >
                      ✕ Cerrar desglose
                    </button>
                  </div>
                  <div class="overflow-x-auto rounded-lg border border-white/10">
                    <table class="w-full text-left border-collapse text-[11px] font-mono">
                      <thead>
                        <tr class="bg-white/[0.03] text-[9px] uppercase text-slate-400 border-b border-white/10">
                          <th class="py-2 px-3">Corte / Período</th>
                          <th class="py-2 px-3 text-center">Circuito FES</th>
                          <th class="py-2 px-3 text-right">Montos del Corte</th>
                          <th class="py-2 px-3">Facturas DTE Asociadas</th>
                          <th class="py-2 px-3 text-right">Acciones 1-Clic</th>
                        </tr>
                      </thead>
                      <tbody class="divide-y divide-white/5">
                        <tr
                          v-for="edp in p.estados_pago_lista"
                          :key="edp.id_edp"
                          class="hover:bg-white/[0.02] transition-colors"
                        >
                          <!-- 1. Corte / Período -->
                          <td class="py-2.5 px-3 align-middle">
                            <div class="flex items-center gap-1.5 flex-wrap">
                              <span class="font-bold text-amber-300">{{ edp.numero_edp }}</span>
                              <span class="px-1.5 py-0.2 rounded text-[9px] bg-blue-500/15 text-blue-300 border border-blue-500/30">
                                {{ etiquetaModalidadEdp(edp.tipo_emision) }}
                              </span>
                              <span :class="claseChipEdp(edp)" class="px-1.5 py-0.2 rounded text-[9px] border">
                                {{ edp.estado_edp }}
                              </span>
                            </div>
                            <div class="text-[10px] text-slate-400 mt-0.5">
                              {{ edp.fecha_corte_inicio || '—' }} al {{ edp.fecha_corte_fin || '—' }}
                              <span class="text-slate-500">({{ edp.total_reportes_agrupados || 0 }} reports)</span>
                            </div>
                          </td>

                          <!-- 2. Circuito FES -->
                          <td class="py-2.5 px-3 text-center align-middle">
                            <div class="inline-flex items-center gap-1 text-[9px]">
                              <span
                                :class="(edp.firma_1_analista || edp.visado_hito_1) ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' : 'bg-slate-800 text-slate-500 border-white/5'"
                                class="px-1.5 py-0.5 rounded border"
                                title="1° Control de Gestión"
                              >
                                1° Ctl {{ (edp.firma_1_analista || edp.visado_hito_1) ? '✓' : '·' }}
                              </span>
                              <span
                                :class="(edp.aprobado_contabilidad || edp.firma_2_contabilidad) ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' : (['OBSERVADO_CONTABILIDAD', 'DEVUELTO_CONTABILIDAD'].includes(edp.estado_edp) ? 'bg-red-500/20 text-red-300 border-red-500/40' : (edp.facturas_count > 0 ? 'bg-amber-500/20 text-amber-300 border-amber-500/40' : 'bg-slate-800 text-slate-500 border-white/5'))"
                                class="px-1.5 py-0.5 rounded border"
                                :title="(edp.aprobado_contabilidad || edp.firma_2_contabilidad) ? '2° Aprobado FES Contabilidad (Maritza)' : (edp.facturas_count > 0 ? 'Factura cargada — Pendiente Aprobación FES Contabilidad (Maritza)' : '2° Aprobación Contabilidad')"
                              >
                                2° Conta {{ (edp.aprobado_contabilidad || edp.firma_2_contabilidad) ? '✓' : (['OBSERVADO_CONTABILIDAD', 'DEVUELTO_CONTABILIDAD'].includes(edp.estado_edp) ? '↩️' : (edp.facturas_count > 0 ? '⏳' : '·')) }}
                              </span>
                            </div>
                          </td>

                          <!-- 3. Montos del Corte -->
                          <td class="py-2.5 px-3 text-right align-middle">
                            <div class="text-white font-bold">Neto EDP: {{ fmtCLP(edp.monto_neto) }}</div>
                            <div class="text-[10px] text-emerald-400">Facturado: {{ fmtCLP(edp.monto_facturado_edp) }}</div>
                            <div class="text-[10px]" :class="Number(edp.saldo_pendiente_edp || 0) > 0 ? 'text-amber-300 font-bold' : 'text-slate-500'">
                              Saldo EDP: {{ fmtCLP(edp.saldo_pendiente_edp) }}
                            </div>
                          </td>

                          <!-- 4. Facturas DTE de ese EDP -->
                          <td class="py-2.5 px-3 align-middle">
                            <div v-if="(edp.facturas_dte || []).length > 0" class="flex flex-wrap gap-1">
                              <button
                                v-for="dte in edp.facturas_dte"
                                :key="dte.id_dte || dte.folio_dte"
                                @click="dte.archivo_url ? abrirArchivoUrlNuevaPestana(dte.archivo_url) : abrirModalDoc('DTE', p, edp)"
                                class="px-2 py-0.5 rounded bg-emerald-500/15 hover:bg-emerald-600 text-emerald-300 hover:text-white border border-emerald-500/30 text-[10px] transition-colors cursor-pointer"
                                :title="dte.archivo_url ? `Abrir PDF Factura #${dte.folio_dte}` : `Ver detalle de Factura #${dte.folio_dte} en Modal DTE`"
                              >
                                🧾 #{{ dte.folio_dte }} ({{ fmtCLP(dte.monto_neto) }}) ↗
                              </button>
                            </div>
                            <span v-else-if="edp.folio_factura_erp" class="px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-300 border border-emerald-500/20 text-[10px]">
                              🧾 #{{ edp.folio_factura_erp }}
                            </span>
                            <span v-else class="text-[10px] text-slate-500">Sin DTE asociado</span>
                          </td>

                          <!-- 5. Acciones 1-Clic por EDP -->
                          <td class="py-2.5 px-3 text-right align-middle">
                            <div class="inline-flex items-center justify-end gap-1.5 flex-wrap">
                              <button
                                v-if="(edp.id_user_firma_1 || edp.visado_hito_1) && String(edp.estado_edp || 'BORRADOR').toUpperCase() !== 'BORRADOR'"
                                @click="abrirPdfEdpIndividual(edp.id_edp)"
                                class="px-2 py-1 rounded bg-amber-500/15 hover:bg-amber-500 text-amber-300 hover:text-slate-950 border border-amber-500/30 text-[10px] font-bold transition-colors cursor-pointer"
                                title="Abrir PDF Oficial de este Estado de Pago"
                              >
                                📄 PDF EDP ↗
                              </button>
                              <span
                                v-else
                                class="px-2 py-1 rounded bg-amber-500/10 text-amber-300/80 border border-amber-500/25 text-[10px] font-mono font-bold"
                                title="Pendiente Firma FES (Control de Gestión) — PDF Oficial disponible tras visación"
                              >
                                ⏳ Sin Firma FES
                              </span>
                              <button
                                @click="$emit('abrir-edp', { ...p, id_edp: edp.id_edp })"
                                class="px-2 py-1 rounded bg-blue-600/20 hover:bg-blue-600 text-blue-300 hover:text-white border border-blue-500/30 text-[10px] font-bold transition-colors cursor-pointer"
                                title="Abrir Carátula EDP posicionada en este corte"
                              >
                                🔏 Carátula
                              </button>
                              <button
                                v-if="Number(edp.saldo_pendiente_edp || 0) > 0 && edp.estado_edp !== 'CERRADO_INTERNO' && (!p.requiere_oc_hes || p.tiene_oc)"
                                @click="abrirModalDoc('DTE', p, edp)"
                                class="px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-bold transition-colors cursor-pointer shadow"
                                title="Cargar Factura DTE imputada directamente a este EDP"
                              >
                                🧾 + Facturar EDP
                              </button>
                            </div>
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>
              </td>
            </tr>
            </template>
          </tbody>
        </table>
      </div>
    </section>

    <!-- =================================================================== -->
    <!-- SUBMENÚ 2: REPORTE DE HORAS DE OPERADORES / RIGGERS                 -->
    <!-- (Estructura Homologada con Horas Operadores.xlsx + ITS Validado)    -->
    <!-- =================================================================== -->
    <section v-if="submenuActivo === 'operadores'" class="bg-[#0f1629] border border-white/5 rounded-xl overflow-hidden shadow-lg">
      <div class="p-3 border-b border-white/5 bg-[#0a0f1e]/50 flex flex-wrap items-center justify-between gap-2">
        <div class="flex flex-wrap items-center gap-2">
          <div class="flex items-center gap-1 bg-[#070b14] p-1 rounded-lg border border-white/10 text-xs">
            <button
              @click="vistaPersonal = 'detalle'"
              :class="vistaPersonal === 'detalle' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'"
              class="px-3 py-1 rounded font-bold cursor-pointer"
            >
              Sábana Horas Operadores.xlsx ({{ jornadasPersonalFiltradas.length }} jornadas)
            </button>
            <button
              @click="vistaPersonal = 'resumen'"
              :class="vistaPersonal === 'resumen' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'"
              class="px-3 py-1 rounded font-bold cursor-pointer"
            >
              Consolidado por Trabajador ({{ trabajadoresFiltrados.length }})
            </button>
          </div>

          <div class="flex items-center gap-1.5 bg-[#070b14] px-2.5 py-1 rounded-lg border border-white/10 text-xs">
            <span class="text-[10px] font-mono text-slate-400 uppercase">Trabajador:</span>
            <select
              v-model="trabajadorFiltro"
              class="bg-[#070b14] text-cyan-300 font-mono font-bold text-xs outline-none cursor-pointer"
            >
              <option value="TODOS">Todos los Operadores y Riggers</option>
              <option v-for="t in resumenTrabajadoresRaw" :key="t.key" :value="t.nombre_completo">
                {{ t.nombre_completo }} ({{ t.rol }})
              </option>
            </select>
          </div>

          <!-- SPEC-106: Filtro por Rango de Fechas ("Desde - Hasta") para RRHH y Contabilidad -->
          <div class="flex items-center gap-1.5 bg-[#070b14] px-2.5 py-1 rounded-lg border border-cyan-500/30 text-xs">
            <span class="text-[10px] font-mono text-cyan-300 uppercase font-bold">📅 Desde:</span>
            <input
              v-model="fechaDesdePersonal"
              type="date"
              @change="onChangeFechaPersonal"
              class="bg-slate-900 border border-white/10 rounded px-1.5 py-0.5 text-white font-mono text-[11px] focus:border-cyan-400 outline-none"
            />
            <span class="text-[10px] font-mono text-cyan-300 uppercase font-bold ml-1">Hasta:</span>
            <input
              v-model="fechaHastaPersonal"
              type="date"
              @change="onChangeFechaPersonal"
              class="bg-slate-900 border border-white/10 rounded px-1.5 py-0.5 text-white font-mono text-[11px] focus:border-cyan-400 outline-none"
            />
            <button
              v-if="fechaDesdePersonal || fechaHastaPersonal"
              @click="limpiarFechasPersonal()"
              class="ml-1 px-1.5 py-0.5 rounded bg-rose-500/20 hover:bg-rose-500 text-rose-300 hover:text-white font-mono text-[10px] font-bold cursor-pointer transition-colors"
              title="Limpiar rango de fechas"
            >
              ✕
            </button>
          </div>

          <!-- REQ-1194: Selector de Píldoras de Validación Firma Yiara (Control de Gestión) -->
          <div class="flex items-center gap-1 bg-[#070b14] p-1 rounded-lg border border-emerald-500/30 text-xs">
            <button
              @click="filtroValidacionPersonal = 'SOLO_VALIDADOS'"
              :class="filtroValidacionPersonal === 'SOLO_VALIDADOS' ? 'bg-emerald-600 text-white font-black shadow-md' : 'text-emerald-400 hover:bg-white/5 font-semibold'"
              class="px-2.5 py-1 rounded transition-all cursor-pointer flex items-center gap-1.5 text-[11px]"
              title="Mostrar únicamente jornadas auditadas y validadas con firma FES de Yiara (Control de Gestión)"
            >
              <span>✓ Validados Firma Yiara</span>
              <span class="px-1.5 py-0.2 rounded-full bg-black/40 font-mono text-[10px]">{{ countValidadosPersonal }}</span>
            </button>
            <button
              @click="filtroValidacionPersonal = 'SOLO_PENDIENTES'"
              :class="filtroValidacionPersonal === 'SOLO_PENDIENTES' ? 'bg-amber-600 text-white font-black shadow-md' : 'text-amber-300 hover:bg-white/5 font-semibold'"
              class="px-2.5 py-1 rounded transition-all cursor-pointer flex items-center gap-1.5 text-[11px]"
              title="Mostrar únicamente jornadas pendientes de validación FES"
            >
              <span>⏳ Pendientes Validar</span>
              <span class="px-1.5 py-0.2 rounded-full bg-black/40 font-mono text-[10px]">{{ countPendientesValidacionPersonal }}</span>
            </button>
            <button
              @click="filtroValidacionPersonal = 'TODOS'"
              :class="filtroValidacionPersonal === 'TODOS' ? 'bg-slate-700 text-white font-black shadow-md' : 'text-slate-300 hover:bg-white/5 font-semibold'"
              class="px-2.5 py-1 rounded transition-all cursor-pointer flex items-center gap-1.5 text-[11px]"
              title="Mostrar todas las jornadas sin filtrar por validación"
            >
              <span>Todos</span>
              <span class="px-1.5 py-0.2 rounded-full bg-black/40 font-mono text-[10px]">{{ countTotalPersonal }}</span>
            </button>
          </div>

        </div>

        <div class="text-xs font-mono text-slate-400 flex flex-wrap items-center gap-3">
          <span>Hrs Máquina: <strong class="text-cyan-300">{{ resumenHorasPersonal.maquina }} h</strong> &middot; Hrs Flete: <strong class="text-amber-300">{{ resumenHorasPersonal.flete }} h</strong> &middot; Total: <strong class="text-white">{{ resumenHorasPersonal.totales }} h</strong></span>
          <span>Total Servicio: <strong class="text-cyan-300">{{ fmtCLP(resumenHorasPersonal.totalServicio) }}</strong></span>
          <span>Total Operador: <strong class="text-emerald-400">{{ fmtCLP(resumenHorasPersonal.totalOperador) }}</strong></span>
        </div>
      </div>

      <!-- REQ-1194: Franja Informativa Ámbar de Advertencia de Jornadas Pendientes de Validación FES -->
      <div
        v-if="countPendientesValidacionPersonal > 0"
        class="bg-amber-500/10 border-b border-amber-500/20 px-3.5 py-2 flex flex-wrap items-center justify-between text-xs text-amber-200 gap-2"
      >
        <div class="flex items-center gap-2">
          <span class="text-base">⚠️</span>
          <span>
            <strong>Atención Cierre de Mes:</strong> Existen <strong>{{ countPendientesValidacionPersonal }}</strong> jornada(s) pendientes de validación FES por Control de Gestión (Yiara).
            <span v-if="filtroValidacionPersonal === 'SOLO_VALIDADOS'"> La vista y descarga actual incluyen únicamente reportes validados (puedes alternar el filtro si deseas auditar pendientes).</span>
            <span v-else-if="filtroValidacionPersonal === 'SOLO_PENDIENTES'"> Estás auditando únicamente jornadas pendientes de validación FES.</span>
            <span v-else> Estás visualizando todas las jornadas (validadas y pendientes).</span>
          </span>
        </div>
        <button
          v-if="filtroValidacionPersonal !== 'SOLO_VALIDADOS'"
          @click="filtroValidacionPersonal = 'SOLO_VALIDADOS'"
          class="px-2.5 py-0.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold cursor-pointer transition-colors"
        >
          Filtrar Solo Validados
        </button>
      </div>

      <div class="overflow-x-auto">
        <!-- Sábana Horas Operadores.xlsx (Detalle por Report Diario + Columna Report Validado SÍ/NO) -->
        <table v-if="vistaPersonal === 'detalle'" class="w-full text-left border-collapse">
          <thead>
            <tr class="bg-[#070b14] border-b border-white/10 text-[10px] font-bold text-slate-400 uppercase tracking-wider font-mono">
              <th class="py-3 px-3">Orden</th>
              <th class="py-3 px-2.5">Fecha</th>
              <th class="py-3 px-3">Trabajador</th>
              <th class="py-3 px-2.5 text-center">Tipo Línea</th>
              <th class="py-3 px-2.5">Vehículo</th>
              <th class="py-3 px-2.5">Patente</th>
              <th class="py-3 px-2.5 text-right">Valor Hrs Operador</th>
              <th class="py-3 px-3">Nombre Cliente</th>
              <th class="py-3 px-2.5 text-center">Report</th>
              <th class="py-3 px-2.5 text-right">Valor Hora Servicio</th>
              <th class="py-3 px-2 text-right">Hrs Máquina</th>
              <th class="py-3 px-2 text-right">Hrs Flete</th>
              <th class="py-3 px-2 text-right">Hrs Línea</th>
              <th class="py-3 px-2.5 text-right">Total Servicio</th>
              <th class="py-3 px-2.5 text-right">Total Operador</th>
              <th class="py-3 px-2.5 text-center">Factura Nro</th>
              <th class="py-3 px-3 text-center">Report Validado</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-white/5 text-xs">
            <tr v-if="jornadasPersonalFiltradas.length === 0">
              <td colspan="17" class="py-8 text-center text-slate-400 font-mono">
                No existen jornadas registradas para el filtro seleccionado.
              </td>
            </tr>
            <tr v-for="(d, idx) in jornadasPersonalFiltradas" :key="idx" class="hover:bg-white/[0.02]">
              <td class="py-2.5 px-3 font-mono font-bold text-amber-400">{{ d.orden || d.codi_proyecto }}</td>
              <td class="py-2.5 px-2.5 font-mono text-slate-300">{{ d.fecha }}</td>
              <td class="py-2.5 px-3">
                <div class="font-bold text-white">{{ d.trabajador }}</div>
                <div class="text-[10px] font-mono text-slate-400">{{ d.rol }}</div>
              </td>
              <td class="py-2.5 px-2.5 text-center">
                <span
                  :class="infoBadgeTipoLinea(d).clase"
                  class="px-2 py-0.5 rounded text-[10px] font-mono font-bold border whitespace-nowrap inline-block"
                >
                  {{ infoBadgeTipoLinea(d).label }}
                </span>
              </td>
              <td class="py-2.5 px-2.5 font-mono text-[11px] text-slate-300">{{ d.vehiculo }}</td>
              <td class="py-2.5 px-2.5 font-mono font-bold text-cyan-300">{{ d.patente || d.equipo_patente }}</td>
              <td class="py-2.5 px-2.5 text-right font-mono text-slate-200">{{ fmtCLP(d.valor_hora_operador) }}</td>
              <td class="py-2.5 px-3 max-w-[180px]">
                <div class="text-slate-200 truncate" :title="d.cliente_nombre">{{ d.cliente_nombre }}</div>
                <div v-if="d.vendedor_nombre" class="text-[10px] text-indigo-300/80 font-mono truncate">👤 {{ d.vendedor_nombre }}</div>
              </td>
              <td class="py-2.5 px-2.5 text-center font-mono">
                <button
                  v-if="d.id_log_desplazamiento && !d.id_reporte"
                  @click="abrirModalViajeRrhhDesdeContabilidad(d)"
                  class="px-2 py-0.5 rounded bg-indigo-500/20 hover:bg-indigo-600 text-indigo-200 hover:text-white border border-indigo-400/40 text-[10px] cursor-pointer"
                  title="Ver / Editar / Validar FES del Viaje o Traslado Independiente RRHH"
                >
                  {{ d.report_nro || `VIA-${d.id_log_desplazamiento}` }} ✎
                </button>
                <button
                  v-else-if="d.id_reporte"
                  @click="abrirPdfReportIndividual(d.id_reporte)"
                  class="px-2 py-0.5 rounded bg-cyan-500/15 hover:bg-cyan-600 text-cyan-300 hover:text-white border border-cyan-500/30 text-[10px] cursor-pointer"
                  title="Ver PDF del Report Diario"
                >
                  #{{ d.report_nro || d.id_reporte }} ↗
                </button>
                <span v-else class="text-slate-500 text-[10px]">{{ d.report_nro || '—' }}</span>
                <div v-if="d.es_madrugada_nocturno" class="mt-0.5">
                  <span class="px-1.5 py-0.2 rounded bg-purple-500/25 text-purple-200 border border-purple-400/40 text-[9px]" title="Traslado nocturno / madrugada (00:00-06:00 America/Santiago)">
                    🌙 Madrugada
                  </span>
                </div>
                <div v-if="d.hora_inicio || d.hora_termino" class="text-[9px] text-slate-400 mt-0.5">
                  {{ d.hora_inicio || '--:--' }}–{{ d.hora_termino || '--:--' }}
                </div>
                <div v-if="d.folio_fisico" class="mt-0.5">
                  <span class="px-1.5 py-0.2 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 text-[9px]" title="Folio físico en papel">
                    Fís: {{ d.folio_fisico }}
                  </span>
                </div>
              </td>
              <td class="py-2.5 px-2.5 text-right font-mono text-slate-300">{{ fmtCLP(d.valor_hora_servicio) }}</td>
              <td class="py-2.5 px-2 text-right font-mono text-cyan-300">{{ Number(d.horas_maq_reales ?? d.horas_maq ?? 0).toFixed(1) }}</td>
              <td class="py-2.5 px-2 text-right font-mono text-amber-300">{{ Number(d.horas_flete || 0).toFixed(1) }}</td>
              <td class="py-2.5 px-2 text-right font-mono font-bold text-white">{{ Number(d.horas || d.horas_totales || 0).toFixed(1) }}</td>
              <td class="py-2.5 px-2.5 text-right font-mono font-semibold text-cyan-300">{{ fmtCLP(d.total_servicio) }}</td>
              <td class="py-2.5 px-2.5 text-right font-mono font-black text-emerald-400">{{ fmtCLP(d.total_operador) }}</td>
              <td class="py-2.5 px-2.5 text-center font-mono text-slate-300">{{ d.factura_nro || '—' }}</td>
              <td class="py-2.5 px-3 text-center font-mono">
                <span
                  :class="(d.report_validado ?? d.its_validado)
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                    : 'bg-amber-500/15 text-amber-300 border-amber-500/30'"
                  class="px-2 py-0.5 rounded text-[10px] font-bold border"
                  :title="(d.report_validado ?? d.its_validado) ? 'Report validado por Analista de Operaciones' : 'Pendiente de validación por Analista de Operaciones'"
                >
                  {{ (d.report_validado ?? d.its_validado) ? 'SÍ' : 'NO' }}
                </span>
              </td>
            </tr>
          </tbody>
        </table>

        <!-- Consolidado por Trabajador -->
        <table v-else class="w-full text-left border-collapse">
          <thead>
            <tr class="bg-[#070b14] border-b border-white/10 text-[10px] font-bold text-slate-400 uppercase tracking-wider font-mono">
              <th class="py-3 px-3.5">Trabajador / RUT</th>
              <th class="py-3 px-3">Rol</th>
              <th class="py-3 px-3">Empresa Holding</th>
              <th class="py-3 px-3 text-center">OTs / Días</th>
              <th class="py-3 px-3 text-right">Valor Hora Op. Ref</th>
              <th class="py-3 px-3 text-right">Hrs Máquina</th>
              <th class="py-3 px-3 text-right">Hrs Flete</th>
              <th class="py-3 px-3 text-right">Hrs Totales</th>
              <th class="py-3 px-3 text-right">Total Servicio ($)</th>
              <th class="py-3 px-3 text-right">Total Operador ($)</th>
              <th class="py-3 px-3 text-right">Viáticos ($)</th>
              <th class="py-3 px-3.5 text-center">Report Validado</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-white/5 text-xs">
            <tr v-for="t in trabajadoresFiltrados" :key="t.key" class="hover:bg-white/[0.02]">
              <td class="py-3 px-3.5">
                <div class="font-bold text-white">{{ t.nombre_completo }}</div>
                <div class="text-[10px] font-mono text-slate-400">{{ t.rut }}</div>
              </td>
              <td class="py-3 px-3">
                <span
                  :class="t.rol === 'OPERADOR' ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30' : 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30'"
                  class="px-2 py-0.5 rounded text-[10px] font-mono font-bold border"
                >
                  {{ t.rol }}
                </span>
              </td>
              <td class="py-3 px-3 text-slate-300">{{ t.empresa_holding }}</td>
              <td class="py-3 px-3 text-center font-mono">{{ t.ots_count }} OTs · {{ t.dias_trabajados }} días</td>
              <td class="py-3 px-3 text-right font-mono text-slate-300">{{ fmtCLP(t.valor_hora_operador_ref) }}</td>
              <td class="py-3 px-3 text-right font-mono text-cyan-300">{{ Number(t.horas_maquina ?? t.horas_maq_totales ?? 0).toFixed(1) }} h</td>
              <td class="py-3 px-3 text-right font-mono text-amber-300">{{ Number(t.horas_flete ?? 0).toFixed(1) }} h</td>
              <td class="py-3 px-3 text-right font-mono font-black text-white">{{ Number(t.horas_totales || 0).toFixed(1) }} h</td>
              <td class="py-3 px-3 text-right font-mono font-semibold text-cyan-300">{{ fmtCLP(t.total_servicio_clp) }}</td>
              <td class="py-3 px-3 text-right font-mono font-black text-emerald-400">{{ fmtCLP(t.total_operador_clp) }}</td>
              <td class="py-3 px-3 text-right font-mono text-slate-300">{{ fmtCLP(t.viaticos_clp) }}</td>
              <td class="py-3 px-3.5 text-center font-mono">
                <span
                  :class="(t.report_validado_label || t.its_validado_label) === 'SÍ'
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                    : ((t.report_validado_label || t.its_validado_label) === 'PARCIAL'
                        ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30'
                        : 'bg-amber-500/15 text-amber-300 border-amber-500/30')"
                  class="px-2 py-0.5 rounded text-[10px] font-bold border"
                  :title="`${t.reports_validados_count ?? t.its_validados_count ?? 0} de ${t.reports_count || 0} reports validados por Analista`"
                >
                  {{ t.report_validado_label || t.its_validado_label || 'NO' }}
                  <span v-if="t.reports_count > 0" class="text-[9px] opacity-80 ml-0.5">({{ t.reports_validados_count ?? t.its_validados_count ?? 0 }}/{{ t.reports_count }})</span>
                </span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- =================================================================== -->
    <!-- SUBMENÚ 3: REPORTE DE VENTAS POR GRÚA / EQUIPO                      -->
    <!-- =================================================================== -->
    <section v-if="submenuActivo === 'equipos'" class="bg-[#0f1629] border border-white/5 rounded-xl overflow-hidden shadow-lg">
      <div class="p-3 border-b border-white/5 bg-[#0a0f1e]/50 flex flex-wrap items-center justify-between gap-2">
        <div class="text-xs font-bold text-slate-300">
          Sábana de Facturación, Costos ITS y Margen de Contribución por Activo de Flota ({{ equiposFiltrados.length }} equipos)
        </div>
      </div>

      <div class="overflow-x-auto">
        <table class="w-full text-left border-collapse">
          <thead>
            <tr class="bg-[#070b14] border-b border-white/10 text-[10px] font-bold text-slate-400 uppercase tracking-wider font-mono">
              <th class="py-3 px-3.5">Patente / Equipo</th>
              <th class="py-3 px-3">Marca / Modelo / Tipo</th>
              <th class="py-3 px-3 text-center">OTs Atendidas</th>
              <th class="py-3 px-3 text-right">Días / Hrs Fact.</th>
              <th class="py-3 px-3 text-right">1. Comprometido ($)</th>
              <th class="py-3 px-3 text-right">2. Devengado ($)</th>
              <th class="py-3 px-3 text-right">4. Emitido EDP ($)</th>
              <th class="py-3 px-3 text-right">5. Facturado DTE ($)</th>
              <th class="py-3 px-3 text-right">Costos Directos ITS</th>
              <th class="py-3 px-3.5 text-right">Margen Contribución</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-white/5 text-xs">
            <tr v-for="eq in equiposFiltrados" :key="eq.key" class="hover:bg-white/[0.02]">
              <td class="py-3 px-3.5">
                <div class="font-mono font-black text-amber-400">{{ eq.patente }}</div>
                <div class="text-[10px] text-slate-400">{{ eq.empresa_holding }}</div>
              </td>
              <td class="py-3 px-3">
                <div class="font-bold text-white">{{ eq.nombre_equipo }}</div>
                <div class="text-[10px] font-mono text-slate-400">{{ eq.tipo_equipo }}</div>
              </td>
              <td class="py-3 px-3 text-center font-mono font-bold text-white">{{ eq.ots_atendidas }} OTs</td>
              <td class="py-3 px-3 text-right font-mono text-slate-300">{{ eq.dias_operados }} d · <strong>{{ eq.horas_facturables }} h</strong></td>
              <td class="py-3 px-3 text-right font-mono text-slate-200">{{ fmtCLP(eq.venta_comprometida_neto) }}</td>
              <td class="py-3 px-3 text-right font-mono font-bold text-cyan-300">{{ fmtCLP(eq.venta_devengada_neto) }}</td>
              <td class="py-3 px-3 text-right font-mono font-bold text-amber-300">{{ fmtCLP(eq.venta_edp_neto) }}</td>
              <td class="py-3 px-3 text-right font-mono font-bold text-emerald-400">{{ fmtCLP(eq.venta_facturada_neto) }}</td>
              <td class="py-3 px-3 text-right font-mono text-rose-300">{{ fmtCLP(eq.costos_directos_its) }}</td>
              <td class="py-3 px-3.5 text-right font-mono">
                <div class="font-black text-emerald-400">{{ fmtCLP(eq.margen_contribucion_clp) }}</div>
                <div class="text-[10px] text-slate-400">{{ eq.margen_contribucion_pct }}% s/venta</div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- =================================================================== -->
    <!-- SUBMENÚ 4: REPORTE DE COMBUSTIBLE Y RENDIMIENTO DE FLOTA            -->
    <!-- (Estructura Homologada con Combustible Enero 2026.xlsx)             -->
    <!-- =================================================================== -->
    <section v-if="submenuActivo === 'combustible'" class="bg-[#0f1629] border border-white/5 rounded-xl overflow-hidden shadow-lg space-y-0">
      <!-- Banner Informativo sobre Alcance de Datos Actual -->
      <div class="bg-amber-950/30 border-b border-amber-500/30 px-4 py-2.5 flex items-start gap-2.5 text-xs">
        <span class="text-amber-400 text-sm mt-0.5">ℹ️</span>
        <div class="text-slate-200 leading-relaxed">
          <strong class="text-amber-300 font-mono uppercase">Estructura Homologada con Combustible Enero 2026.xlsx (Hoja2 + sistema):</strong>
          Los datos de <strong>Patente, Tipo Vehículo, Marca, Modelo, Operador, Horómetros (Inicial/Final/Grúa), Odómetros y Monto ITS ($)</strong> se alimentan en vivo de los Reports Diarios e ITS.
          Las columnas de <strong>Guía, Surtidor (Llenado Con), Litros y Precio/Litro</strong> requieren habilitar próximamente el registro de carga de combustible en terreno.
        </div>
      </div>

      <div class="p-3 border-b border-white/5 bg-[#0a0f1e]/50 flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-1 bg-[#070b14] p-1 rounded-lg border border-white/10 text-xs">
          <button
            @click="vistaCombustible = 'resumen'"
            :class="vistaCombustible === 'resumen' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'"
            class="px-3 py-1 rounded font-bold cursor-pointer"
          >
            Hoja2: Resumen por Tipo Vehículo y Patente ({{ resumenCombustibleFiltrado.length }})
          </button>
          <button
            @click="vistaCombustible = 'detalle'"
            :class="vistaCombustible === 'detalle' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'"
            class="px-3 py-1 rounded font-bold cursor-pointer"
          >
            Hoja sistema: Detalle de Cargas y Rendimientos ({{ cargasCombustibleFiltradas.length }})
          </button>
        </div>

        <div class="text-xs font-mono text-slate-400 flex items-center gap-3">
          <span>Suma de Litros: <strong class="text-cyan-300">{{ totalesCombustible.litros }} L</strong></span>
          <span>Suma de Total $: <strong class="text-emerald-400">{{ fmtCLP(totalesCombustible.totalClp) }}</strong></span>
        </div>
      </div>

      <div class="overflow-x-auto">
        <!-- Hoja2: Resumen Dinámico por Tipo de Vehículo y Patente -->
        <table v-if="vistaCombustible === 'resumen'" class="w-full text-left border-collapse">
          <thead>
            <tr class="bg-[#070b14] border-b border-white/10 text-[10px] font-bold text-slate-400 uppercase tracking-wider font-mono">
              <th class="py-3 px-3.5">Tipo Vehículo</th>
              <th class="py-3 px-3">Patente</th>
              <th class="py-3 px-3">Marca / Modelo</th>
              <th class="py-3 px-3">Empresa Holding</th>
              <th class="py-3 px-3 text-center">Jornadas / Cargas</th>
              <th class="py-3 px-3 text-right">Horas Operadas</th>
              <th class="py-3 px-3 text-right">Suma de Litros</th>
              <th class="py-3 px-3.5 text-right">Suma de Total $</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-white/5 text-xs">
            <tr v-if="resumenCombustibleFiltrado.length === 0">
              <td colspan="8" class="py-8 text-center text-slate-400 font-mono">
                No existen registros de flota en el período seleccionado.
              </td>
            </tr>
            <tr v-for="v in resumenCombustibleFiltrado" :key="v.key" class="hover:bg-white/[0.02]">
              <td class="py-2.5 px-3.5 font-mono font-bold text-white">{{ v.tipo_vehiculo }}</td>
              <td class="py-2.5 px-3 font-mono font-black text-amber-400">{{ v.patente }}</td>
              <td class="py-2.5 px-3 text-slate-300">{{ v.marca }} {{ v.modelo }}</td>
              <td class="py-2.5 px-3 text-slate-400">{{ v.empresa_holding }}</td>
              <td class="py-2.5 px-3 text-center font-mono text-slate-300">{{ v.cargas_count }}</td>
              <td class="py-2.5 px-3 text-right font-mono text-slate-200">{{ Number(v.total_horas || 0).toFixed(1) }} h</td>
              <td class="py-2.5 px-3 text-right font-mono font-bold text-cyan-300">{{ Number(v.suma_litros || 0).toFixed(1) }} L</td>
              <td class="py-2.5 px-3.5 text-right font-mono font-black text-emerald-400">{{ fmtCLP(v.suma_total_clp) }}</td>
            </tr>
          </tbody>
        </table>

        <!-- Hoja sistema: Sábana Detallada (28 columnas de Combustible Enero 2026.xlsx) -->
        <table v-else class="w-full text-left border-collapse">
          <thead>
            <tr class="bg-[#070b14] border-b border-white/10 text-[10px] font-bold text-slate-400 uppercase tracking-wider font-mono">
              <th class="py-3 px-3">Fecha</th>
              <th class="py-3 px-2.5">Guía</th>
              <th class="py-3 px-2.5">Llenado Con</th>
              <th class="py-3 px-2.5 text-right">Litros</th>
              <th class="py-3 px-2.5 text-right">Precio</th>
              <th class="py-3 px-2.5 text-right">Hrs. Inicial / Final</th>
              <th class="py-3 px-2 text-right">Total Horas</th>
              <th class="py-3 px-2.5 text-right">Km. Inicial / Final</th>
              <th class="py-3 px-2 text-right">Total Km</th>
              <th class="py-3 px-2.5 text-right">Total $</th>
              <th class="py-3 px-2.5 text-right">Rendi Km / Hrs</th>
              <th class="py-3 px-2.5">Patente</th>
              <th class="py-3 px-2.5">Tipo Vehículo</th>
              <th class="py-3 px-2.5">Modelo / Marca</th>
              <th class="py-3 px-2.5">Operador</th>
              <th class="py-3 px-3">RUT Empresa</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-white/5 text-xs">
            <tr v-for="(c, idx) in cargasCombustibleFiltradas" :key="idx" class="hover:bg-white/[0.02]">
              <td class="py-2.5 px-3 font-mono text-slate-300">{{ c.fecha }}</td>
              <td class="py-2.5 px-2.5 font-mono text-[11px] text-amber-300">{{ c.guia }}</td>
              <td class="py-2.5 px-2.5 font-mono text-[10px] text-slate-400">{{ c.llenado_con }}</td>
              <td class="py-2.5 px-2.5 text-right font-mono font-bold text-cyan-300">{{ c.litros }}</td>
              <td class="py-2.5 px-2.5 text-right font-mono text-slate-300">{{ fmtCLP(c.precio) }}</td>
              <td class="py-2.5 px-2.5 text-right font-mono text-slate-300">{{ c.hrs_inicial }} → {{ c.hrs_final }}</td>
              <td class="py-2.5 px-2 text-right font-mono font-bold text-white">{{ c.total_horas }}</td>
              <td class="py-2.5 px-2.5 text-right font-mono text-slate-300">{{ c.km_inicial }} → {{ c.km_final }}</td>
              <td class="py-2.5 px-2 text-right font-mono text-slate-200">{{ c.total_km }}</td>
              <td class="py-2.5 px-2.5 text-right font-mono font-black text-emerald-400">{{ fmtCLP(c.total_clp) }}</td>
              <td class="py-2.5 px-2.5 text-right font-mono text-slate-400">{{ c.rendi_km }} km/L · {{ c.rendi_hrs }} L/h</td>
              <td class="py-2.5 px-2.5 font-mono font-bold text-amber-400">{{ c.patente }}</td>
              <td class="py-2.5 px-2.5 font-mono text-[11px] text-slate-300">{{ c.tipo_vehiculo }}</td>
              <td class="py-2.5 px-2.5 text-slate-300">{{ c.marca }} {{ c.modelo }}</td>
              <td class="py-2.5 px-2.5 text-white font-semibold">{{ c.operador }}</td>
              <td class="py-2.5 px-3 font-mono text-[11px] text-slate-400">{{ c.rut_empresa }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- =================================================================== -->
    <!-- SUBMENÚ 5: SALIDAS DE BODEGA E IMPUTACIÓN A CENTROS DE COSTOS       -->
    <!-- (Estructura Homologada con Salidas bodega enero - marzo 2026.xlsx)  -->
    <!-- =================================================================== -->
    <section v-if="submenuActivo === 'bodega'" class="bg-[#0f1629] border border-white/5 rounded-xl overflow-hidden shadow-lg space-y-0">
      <!-- Banner de Claridad Técnica: Sin Data y Pendiente Manejo de Centros de Costos -->
      <div class="bg-amber-950/30 border-b border-amber-500/30 px-4 py-2.5 flex items-start gap-2.5 text-xs">
        <span class="text-amber-400 text-sm mt-0.5">⚠️</span>
        <div class="text-slate-200 leading-relaxed">
          <strong class="text-amber-300 font-mono uppercase">Estructura Homologada con Salidas bodega enero - marzo 2026.xlsx (Hoja2 + Sistema):</strong>
          Actualmente la base de datos no registra consumos de salida en <code>tinv_movimiento</code> / <code>tmnt_ot_repuesto</code> y
          <strong>está pendiente incorporar el manejo de Centros de Costos y Cuentas Contables</strong>
          (<em>Activo, Galpón Puerto Montt, Gastos de Oficina, Implementos Seguridad, Mant. Maquinarias, Mant. Vehículos, Mantención Edificio, Obra en Construcción</em>).
        </div>
      </div>

      <div class="p-3 border-b border-white/5 bg-[#0a0f1e]/50 flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-1 bg-[#070b14] p-1 rounded-lg border border-white/10 text-xs">
          <button
            @click="vistaBodega = 'resumen'"
            :class="vistaBodega === 'resumen' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'"
            class="px-3 py-1 rounded font-bold cursor-pointer"
          >
            Hoja2: Matriz Mensual por Cuenta Contable ({{ resumenBodegaRaw.length }})
          </button>
          <button
            @click="vistaBodega = 'detalle'"
            :class="vistaBodega === 'detalle' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'"
            class="px-3 py-1 rounded font-bold cursor-pointer"
          >
            Hoja Sistema: Detalle de Salidas por Centro de Costo ({{ salidasBodegaFiltradas.length }})
          </button>
        </div>

        <div class="text-xs font-mono text-slate-400">
          Total Salidas valorizadas: <strong class="text-emerald-400">{{ fmtCLP(totalGeneralBodega) }}</strong>
        </div>
      </div>

      <div class="overflow-x-auto">
        <!-- Hoja2: Matriz por Cuenta Contable y Mes -->
        <table v-if="vistaBodega === 'resumen'" class="w-full text-left border-collapse">
          <thead>
            <tr class="bg-[#070b14] border-b border-white/10 text-[10px] font-bold text-slate-400 uppercase tracking-wider font-mono">
              <th class="py-3 px-3.5">Cuenta Contable (Plan Contabilidad)</th>
              <th class="py-3 px-3 text-right">ENERO ($)</th>
              <th class="py-3 px-3 text-right">FEBRERO ($)</th>
              <th class="py-3 px-3 text-right">MARZO ($)</th>
              <th class="py-3 px-3 text-right">OTROS MESES ($)</th>
              <th class="py-3 px-3.5 text-right">Total General ($)</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-white/5 text-xs">
            <tr v-for="cta in resumenBodegaRaw" :key="cta.cuenta_contable" class="hover:bg-white/[0.02]">
              <td class="py-2.5 px-3.5 font-bold text-white">{{ cta.cuenta_contable }}</td>
              <td class="py-2.5 px-3 text-right font-mono text-slate-300">{{ fmtCLP(cta.enero) }}</td>
              <td class="py-2.5 px-3 text-right font-mono text-slate-300">{{ fmtCLP(cta.febrero) }}</td>
              <td class="py-2.5 px-3 text-right font-mono text-slate-300">{{ fmtCLP(cta.marzo) }}</td>
              <td class="py-2.5 px-3 text-right font-mono text-slate-300">{{ fmtCLP(cta.otros_meses) }}</td>
              <td class="py-2.5 px-3.5 text-right font-mono font-black text-emerald-400">{{ fmtCLP(cta.total_general) }}</td>
            </tr>
          </tbody>
        </table>

        <!-- Hoja Sistema: 13 Columnas de Salidas de Bodega -->
        <table v-else class="w-full text-left border-collapse">
          <thead>
            <tr class="bg-[#070b14] border-b border-white/10 text-[10px] font-bold text-slate-400 uppercase tracking-wider font-mono">
              <th class="py-3 px-3">CODIGO</th>
              <th class="py-3 px-3">PRODUCTO</th>
              <th class="py-3 px-2.5">FECHA</th>
              <th class="py-3 px-2.5">MES</th>
              <th class="py-3 px-3">DETALLE</th>
              <th class="py-3 px-2.5">NRO DCTO</th>
              <th class="py-3 px-2.5 text-right">CANTIDAD</th>
              <th class="py-3 px-2.5 text-right">PRECIO UNITARIO</th>
              <th class="py-3 px-2.5 text-right">TOTAL</th>
              <th class="py-3 px-3">CENTRO DE COSTO</th>
              <th class="py-3 px-2.5">EMPRESA</th>
              <th class="py-3 px-3">CUENTA CONTABLE</th>
              <th class="py-3 px-3">RETIRA</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-white/5 text-xs">
            <tr v-if="salidasBodegaFiltradas.length === 0">
              <td colspan="13" class="py-10 text-center text-slate-400 font-mono">
                Sin movimientos de salida de bodega registrados actualmente en la base de datos (0 registros en tinv_movimiento / tmnt_ot_repuesto).
              </td>
            </tr>
            <tr v-for="(s, idx) in salidasBodegaFiltradas" :key="idx" class="hover:bg-white/[0.02]">
              <td class="py-2.5 px-3 font-mono font-bold text-amber-400">{{ s.codigo }}</td>
              <td class="py-2.5 px-3 font-bold text-white">{{ s.producto }}</td>
              <td class="py-2.5 px-2.5 font-mono text-slate-300">{{ s.fecha }}</td>
              <td class="py-2.5 px-2.5 font-mono text-slate-300">{{ s.mes }}</td>
              <td class="py-2.5 px-3 text-slate-300">{{ s.detalle }}</td>
              <td class="py-2.5 px-2.5 font-mono text-slate-300">{{ s.nro_dcto }}</td>
              <td class="py-2.5 px-2.5 text-right font-mono font-bold text-white">{{ s.cantidad }}</td>
              <td class="py-2.5 px-2.5 text-right font-mono text-slate-300">{{ fmtCLP(s.precio_unitario) }}</td>
              <td class="py-2.5 px-2.5 text-right font-mono font-black text-emerald-400">{{ fmtCLP(s.total) }}</td>
              <td class="py-2.5 px-3 font-mono text-[11px] text-amber-300">{{ s.centro_costo }}</td>
              <td class="py-2.5 px-2.5 text-slate-300">{{ s.empresa }}</td>
              <td class="py-2.5 px-3 font-mono text-[11px] text-cyan-300">{{ s.cuenta_contable }}</td>
              <td class="py-2.5 px-3 text-slate-300">{{ s.retira }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- =================================================================== -->
    <!-- SUBMENÚ 6: RH — GENERADOR DE ANEXO DE CONTRATO POR CAMBIO DE OBRA   -->
    <!-- MULTI-EMPRESA + BIBLIOTECA DOCUMENTAL DE LA PERSONA (REQ-1094)      -->
    <!-- =================================================================== -->
    <section v-if="submenuActivo === 'rh'" class="space-y-4">
      <!-- Banner Informativo Superior -->
      <div class="bg-[#0f1629] border border-amber-500/30 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-start gap-3">
          <div class="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-lg shrink-0">
            📑
          </div>
          <div>
            <div class="flex items-center gap-2 flex-wrap">
              <h4 class="text-sm font-black uppercase tracking-wide text-white">
                6. RH — Emisión de Anexo de Contrato de Trabajo (Cambio de Obra)
              </h4>
              <span class="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-mono text-[10px] font-bold">
                📚 Doble Archivo Automático: Segmento RH + Biblioteca Documental de la Persona
              </span>
            </div>
            <p class="text-xs text-slate-400 mt-1">
              Genera el documento legal oficial de <strong>Anexo de Contrato de Trabajo — Cambio de Obra</strong> (Artículos 11 y 12 del Código del Trabajo, Página 1 de 1) listo para imprimir en formato corporativo por cualquiera de las 4 empresas del holding. Cada anexo emitido queda archivado automáticamente en la ficha del trabajador dentro de la <strong>Biblioteca Documental (Dimensión Personas)</strong> y en el listado inferior de <strong>RH</strong>.
            </p>
          </div>
        </div>
      </div>

      <!-- Grilla Principal: Formulario Emisor (Izquierda) + Vista Previa A4 en Vivo (Derecha) -->
      <div class="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        <!-- COLUMNA IZQUIERDA: FORMULARIO DE EMISIÓN -->
        <div class="xl:col-span-6 bg-[#0f1629] border border-white/10 rounded-xl p-4 space-y-4">
          <div class="flex items-center justify-between border-b border-white/10 pb-3">
            <div>
              <h5 class="text-xs font-black uppercase tracking-wider text-amber-400 font-mono">
                1. Selección de Empresa Empleadora (Holding)
              </h5>
              <p class="text-[11px] text-slate-400">
                Selecciona por cuál de las empresas hermanas se emite el Anexo de Contrato:
              </p>
            </div>
            <button
              @click="limpiarFormularioAnexoRh"
              class="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] font-mono text-slate-300 cursor-pointer"
            >
              🧹 Limpiar Campos
            </button>
          </div>

          <!-- Tarjetas de las 4 Empresas Hermanas -->
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              v-for="emp in catalogoEmpresasHoldingRh"
              :key="emp.id_empresa"
              type="button"
              @click="seleccionarEmpresaEmpleadoraRh(emp.id_empresa)"
              class="text-left p-3 rounded-xl border transition-all cursor-pointer flex items-center gap-3"
              :class="Number(formAnexoRh.id_empresa_empleadora) === emp.id_empresa
                ? 'bg-amber-500/15 border-amber-400 shadow-lg shadow-amber-500/10'
                : 'bg-[#070b14] border-white/10 hover:border-white/25'"
            >
              <img :src="emp.logo_url" :alt="emp.nombre_corto" class="w-11 h-11 object-contain rounded bg-white p-1 shrink-0" />
              <div class="min-w-0 flex-1">
                <div class="flex items-center justify-between gap-1">
                  <span class="text-xs font-black text-white truncate">{{ emp.nombre_corto }}</span>
                  <span
                    v-if="Number(formAnexoRh.id_empresa_empleadora) === emp.id_empresa"
                    class="w-2 h-2 rounded-full bg-amber-400 shrink-0"
                  ></span>
                </div>
                <div class="text-[10px] font-mono text-slate-300 truncate">{{ emp.razon_social }}</div>
                <div class="text-[10px] font-mono text-amber-300 font-bold">RUT: {{ emp.rut }}</div>
              </div>
            </button>
          </div>

          <!-- Bloque 2: Datos del Empleado -->
          <div class="pt-2 border-t border-white/10 space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <h5 class="text-xs font-black uppercase tracking-wider text-cyan-300 font-mono">
                2. Datos del Empleado (Trabajador)
              </h5>
              <select
                v-model="trabajadorSeleccionadoIdRh"
                @change="onAutocompletarTrabajadorRh"
                class="bg-[#070b14] border border-cyan-500/30 rounded-lg px-2.5 py-1 text-[11px] font-mono text-cyan-200 outline-none cursor-pointer max-w-xs"
              >
                <option value="">⚡ Autocompletar desde Nómina de Personal ({{ padronTrabajadoresCombinadoRh.length }})...</option>
                <option v-for="t in padronTrabajadoresCombinadoRh" :key="t.key_unico" :value="t.key_unico">
                  {{ t.nombre_completo }} {{ t.rut ? `(${t.rut})` : '' }} — {{ t.cargo }}
                </option>
              </select>
            </div>

            <!-- REQ-1193: Píldoras de Tripulación Asociada a la OT Seleccionada -->
            <div v-if="tripulacionProyectoSeleccionadoRh.length > 0" class="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/25 space-y-1.5">
              <div class="flex items-center gap-1.5 text-[11px] font-bold text-emerald-300 font-mono">
                <span>⚡ Personal de esta OT ({{ tripulacionProyectoSeleccionadoRh.length }}):</span>
                <span class="text-[10px] text-slate-400 font-normal">Haz clic para autocompletar trabajador</span>
              </div>
              <div class="flex flex-wrap gap-1.5">
                <button
                  v-for="trip in tripulacionProyectoSeleccionadoRh"
                  :key="trip.key_unico"
                  type="button"
                  @click="autocompletarDesdeTripulacionRh(trip)"
                  class="px-2.5 py-1 rounded bg-[#070b14] hover:bg-emerald-600 hover:text-white border border-emerald-500/40 text-emerald-200 text-xs font-medium cursor-pointer transition-colors flex items-center gap-1.5"
                  :title="`RUT: ${trip.rut || 'S/R'} · Cargo: ${trip.cargo}`"
                >
                  <span class="font-bold">{{ trip.nombre_completo }}</span>
                  <span class="text-[10px] px-1 py-0.2 rounded bg-black/40 text-amber-300 font-mono">{{ trip.rol }}</span>
                </button>
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div class="sm:col-span-7">
                <label class="text-[10px] font-mono text-slate-400 uppercase block">Nombre Completo del Empleado *</label>
                <input
                  v-model="formAnexoRh.trabajador_nombre"
                  type="text"
                  placeholder="Ej: CRISTIAN EDUARDO PEREZ DIAZ"
                  class="w-full mt-1 bg-[#070b14] border border-white/15 focus:border-cyan-400 rounded-lg px-3 py-2 text-xs text-white font-bold uppercase outline-none"
                />
              </div>
              <div class="sm:col-span-5">
                <label class="text-[10px] font-mono text-slate-400 uppercase block">RUT del Empleado *</label>
                <input
                  v-model="formAnexoRh.trabajador_rut"
                  type="text"
                  placeholder="Ej: 13.816.828-7"
                  class="w-full mt-1 bg-[#070b14] border border-white/15 focus:border-cyan-400 rounded-lg px-3 py-2 text-xs text-white font-mono font-bold outline-none"
                />
              </div>
              <div class="sm:col-span-12">
                <label class="text-[10px] font-mono text-slate-400 uppercase block">Cargo a Desempeñar en la Obra *</label>
                <input
                  v-model="formAnexoRh.trabajador_cargo"
                  list="cargos-sugeridos-rh"
                  type="text"
                  placeholder="Ej: OPERADOR GRUA TELESCOPICA / RIGGER / CONDUCTOR TRACTO CAMION"
                  class="w-full mt-1 bg-[#070b14] border border-white/15 focus:border-cyan-400 rounded-lg px-3 py-2 text-xs text-amber-300 font-bold uppercase outline-none"
                />
                <datalist id="cargos-sugeridos-rh">
                  <option value="OPERADOR GRUA TELESCOPICA"></option>
                  <option value="OPERADOR CAMION PLUMA"></option>
                  <option value="RIGGER CALIFICADO"></option>
                  <option value="OPERADOR MANIPULADOR TELESCOPICO"></option>
                  <option value="OPERADOR GRUA HORQUILLA"></option>
                  <option value="CONDUCTOR TRACTO CAMION CAMA BAJA"></option>
                  <option value="MECANICO DE MANTENCION EN FAENA"></option>
                  <option value="SUPERVISOR DE IZAJE Y MANIOBRAS"></option>
                </datalist>
              </div>
            </div>
          </div>

          <!-- Bloque 3: Datos del Proyecto, Empresa Cliente, Ubicación y Fechas -->
          <div class="pt-2 border-t border-white/10 space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <h5 class="text-xs font-black uppercase tracking-wider text-emerald-400 font-mono">
                3. Destinación: Proyecto, Cliente del Servicio, Ubicación y Fechas
              </h5>
              <select
                v-model="proyectoSeleccionadoIdRh"
                @change="onAutocompletarProyectoRh"
                class="bg-[#070b14] border border-emerald-500/30 rounded-lg px-2.5 py-1 text-[11px] font-mono text-emerald-200 outline-none cursor-pointer max-w-xs"
              >
                <option value="">⚡ Autocompletar desde OT / Proyecto ({{ procesosRaw.length }})...</option>
                <option v-for="p in procesosRaw" :key="p.id_proyecto" :value="p.id_proyecto">
                  {{ p.codi_proyecto }} · {{ p.cliente_nombre }} ({{ p.obra_nombre }})
                </option>
              </select>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div class="sm:col-span-6">
                <label class="text-[10px] font-mono text-slate-400 uppercase block">Proyecto / Obra *</label>
                <input
                  v-model="formAnexoRh.proyecto_obra"
                  type="text"
                  placeholder="Ej: PARQUE EOLICO"
                  class="w-full mt-1 bg-[#070b14] border border-white/15 focus:border-emerald-400 rounded-lg px-3 py-2 text-xs text-white font-bold uppercase outline-none"
                />
              </div>
              <div class="sm:col-span-6">
                <label class="text-[10px] font-mono text-slate-400 uppercase block">Empresa Cliente del Servicio *</label>
                <input
                  v-model="formAnexoRh.empresa_cliente"
                  type="text"
                  placeholder="Ej: ELECNOR CHILE S.A."
                  class="w-full mt-1 bg-[#070b14] border border-white/15 focus:border-emerald-400 rounded-lg px-3 py-2 text-xs text-white font-bold uppercase outline-none"
                />
              </div>
              <div class="sm:col-span-4">
                <label class="text-[10px] font-mono text-slate-400 uppercase block">RUT Empresa Cliente</label>
                <input
                  v-model="formAnexoRh.rut_cliente"
                  type="text"
                  placeholder="Ej: 96.774.630-4"
                  class="w-full mt-1 bg-[#070b14] border border-white/15 focus:border-emerald-400 rounded-lg px-3 py-2 text-xs text-slate-200 font-mono outline-none"
                />
              </div>
              <div class="sm:col-span-8">
                <label class="text-[10px] font-mono text-slate-400 uppercase block">Ubicación de la Obra / Recinto *</label>
                <input
                  v-model="formAnexoRh.ubicacion_obra"
                  type="text"
                  placeholder="Ej: Ruta Q-250 KM 10,7 Los Angeles"
                  class="w-full mt-1 bg-[#070b14] border border-white/15 focus:border-emerald-400 rounded-lg px-3 py-2 text-xs text-white font-semibold outline-none"
                />
              </div>

              <div class="sm:col-span-4">
                <label class="text-[10px] font-mono text-slate-400 uppercase block">Ciudad de Emisión *</label>
                <input
                  v-model="formAnexoRh.ciudad_emision"
                  type="text"
                  placeholder="Ej: Temuco"
                  class="w-full mt-1 bg-[#070b14] border border-white/15 focus:border-amber-400 rounded-lg px-3 py-2 text-xs text-white outline-none"
                />
              </div>
              <div class="sm:col-span-4">
                <label class="text-[10px] font-mono text-slate-400 uppercase block">Fecha Emisión Anexo *</label>
                <input
                  v-model="formAnexoRh.fecha_emision"
                  type="date"
                  class="w-full mt-1 bg-[#070b14] border border-white/15 focus:border-amber-400 rounded-lg px-3 py-2 text-xs text-white font-mono outline-none"
                />
              </div>
              <div class="sm:col-span-4">
                <label class="text-[10px] font-mono text-slate-400 uppercase block">Vigencia Obra (Hasta el) *</label>
                <input
                  v-model="formAnexoRh.fecha_hasta"
                  type="date"
                  class="w-full mt-1 bg-[#070b14] border border-white/15 focus:border-amber-400 rounded-lg px-3 py-2 text-xs text-amber-300 font-mono font-bold outline-none"
                />
              </div>
            </div>
          </div>

          <!-- Botonera de Acción Principal -->
          <div class="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
            <div class="text-[11px] text-slate-400">
              Se archivará en: <strong class="text-emerald-300">Biblioteca Persona</strong> y <strong class="text-amber-300">Segmento 6. RH</strong>
            </div>
            <button
              type="button"
              @click="generarYDescargarAnexoRh"
              :disabled="generandoAnexoRh"
              class="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-black text-xs uppercase tracking-wide shadow-lg shadow-amber-500/20 flex items-center gap-2 cursor-pointer transition-all"
            >
              <span>🖨️</span>
              <span>{{ generandoAnexoRh ? 'Generando PDF Oficial y Archivando...' : 'Generar PDF Oficial, Guardar en Biblioteca e Imprimir' }}</span>
            </button>
          </div>
        </div>

        <!-- COLUMNA DERECHA: VISTA PREVIA EN VIVO DEL DOCUMENTO A4 -->
        <div class="xl:col-span-6 bg-[#0f1629] border border-white/10 rounded-xl p-4">
          <div class="flex items-center justify-between mb-3">
            <div class="flex items-center gap-2">
              <span class="text-xs font-black uppercase tracking-wider text-white font-mono">
                Vista Previa en Vivo — Formato Impreso A4 (Página 1 de 1)
              </span>
            </div>
            <span class="px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 font-mono text-[10px] font-bold">
              {{ empresaEmpleadoraActivaRh.nombre_corto }} · {{ empresaEmpleadoraActivaRh.rut }}
            </span>
          </div>

          <!-- Lienzo A4 Blanco Simulado -->
          <div class="bg-white text-slate-900 rounded-lg shadow-2xl border border-slate-300 p-6 sm:p-8 space-y-5 font-sans select-text" :style="{ borderTop: `6px solid ${empresaEmpleadoraActivaRh.color_acento}` }">
            <!-- Encabezado Corporativo -->
            <div class="flex items-center justify-between border-b-2 border-slate-200 pb-4 gap-4">
              <div class="flex items-center gap-3">
                <img :src="empresaEmpleadoraActivaRh.logo_url" :alt="empresaEmpleadoraActivaRh.nombre_corto" class="h-12 w-auto object-contain" />
                <div class="text-[11px] leading-tight text-slate-600">
                  <div class="font-black text-slate-900 text-xs">{{ empresaEmpleadoraActivaRh.razon_social }}</div>
                  <div>RUT: <strong class="text-slate-800">{{ empresaEmpleadoraActivaRh.rut }}</strong></div>
                  <div>{{ empresaEmpleadoraActivaRh.domicilio }}</div>
                </div>
              </div>
              <div class="text-right text-[11px] text-slate-600 shrink-0 font-mono">
                <div class="font-bold text-slate-900">Página 1 de 1</div>
                <div>Fecha: {{ fmtFechaGuionCL(formAnexoRh.fecha_emision) }}</div>
              </div>
            </div>

            <!-- Título Legal -->
            <div class="text-center bg-slate-50 border border-slate-200 rounded-md py-2.5 px-4">
              <div class="text-base font-black tracking-wide text-slate-900 underline">ANEXO CONTRATO DE TRABAJO</div>
              <div class="text-xs font-extrabold tracking-wider text-slate-700 underline mt-0.5">CAMBIO DE OBRA</div>
            </div>

            <!-- Comparecencia -->
            <p class="text-xs leading-relaxed text-justify text-slate-800">
              En <strong>{{ formAnexoRh.ciudad_emision || 'Temuco' }}</strong>, a <strong>{{ fmtFechaGuionCL(formAnexoRh.fecha_emision) }}</strong>,
              entre: <strong>{{ empresaEmpleadoraActivaRh.razon_social }}</strong> Rut, <strong>{{ empresaEmpleadoraActivaRh.rut }}</strong>
              con domicilio comercial en {{ empresaEmpleadoraActivaRh.domicilio }} y don:
              <strong class="bg-amber-100 px-1 rounded text-slate-950">{{ (formAnexoRh.trabajador_nombre || '___________________________').toUpperCase() }}</strong>
              Rut, <strong class="bg-amber-100 px-1 rounded text-slate-950">{{ formAnexoRh.trabajador_rut || '_______________' }}</strong>
              para cuyos efectos las partes convienen denominarse, respectivamente,
              <strong>EMPLEADOR Y TRABAJADOR</strong>, acuerdan lo siguiente.
            </p>

            <!-- Cláusula PRIMERO -->
            <div class="text-xs leading-relaxed text-justify text-slate-800 pl-3 py-2 border-l-4 bg-slate-50/60 rounded-r" :style="{ borderLeftColor: empresaEmpleadoraActivaRh.color_acento }">
              <span class="font-black underline text-slate-950">PRIMERO:</span>
              En virtud de lo dispuesto por los artículos 11 y 12 del Código del Trabajo, las partes desean modificar el sitio o recinto de trabajo en los siguientes términos:
              <br /><br />
              Que, a contar de esta fecha, el trabajador se desempeñará como
              <strong class="bg-amber-100 px-1 rounded text-slate-950">{{ (formAnexoRh.trabajador_cargo || '______________________').toUpperCase() }}</strong>
              en el Proyecto
              <strong class="bg-emerald-100 px-1 rounded text-slate-950">{{ (formAnexoRh.proyecto_obra || '______________________').toUpperCase() }}</strong>
              encargada por la Empresa
              <strong class="bg-emerald-100 px-1 rounded text-slate-950">{{ (formAnexoRh.empresa_cliente || '______________________').toUpperCase() }}</strong>
              <span v-if="formAnexoRh.rut_cliente"> Rut, <strong>{{ formAnexoRh.rut_cliente }}</strong></span>
              ubicada en
              <strong class="bg-emerald-100 px-1 rounded text-slate-950">{{ formAnexoRh.ubicacion_obra || '___________________________' }}</strong>
              hasta el
              <strong class="bg-amber-100 px-1 rounded text-slate-950">{{ fmtFechaGuionCL(formAnexoRh.fecha_hasta) }}</strong>.
            </div>

            <!-- Cláusulas SEGUNDO, TERCERO, CUARTO -->
            <div class="space-y-2.5 text-xs leading-relaxed text-justify text-slate-800">
              <div class="pl-3 py-1.5 border-l-4" :style="{ borderLeftColor: empresaEmpleadoraActivaRh.color_acento }">
                <span class="font-black underline text-slate-950">SEGUNDO:</span>
                El presente anexo se entiende que forma parte del contrato de trabajo, para todos los efectos legales.
              </div>
              <div class="pl-3 py-1.5 border-l-4" :style="{ borderLeftColor: empresaEmpleadoraActivaRh.color_acento }">
                <span class="font-black underline text-slate-950">TERCERO:</span>
                En todo lo no modificado en el presente anexo, el contrato de trabajo habido entre las partes, se mantiene sin alteración.
              </div>
              <div class="pl-3 py-1.5 border-l-4" :style="{ borderLeftColor: empresaEmpleadoraActivaRh.color_acento }">
                <span class="font-black underline text-slate-950">CUARTO:</span>
                El presente anexo se extiende y se firma en dos (2) ejemplares, declarando el trabajador, haber recibido en este acto un (1) ejemplar de él.
              </div>
            </div>

            <!-- Firmas -->
            <div class="grid grid-cols-2 gap-8 pt-12 pb-2 text-center text-xs">
              <div>
                <div class="border-t-2 border-slate-900 w-4/5 mx-auto pt-2 font-black text-slate-950">TRABAJADOR</div>
                <div class="text-[11px] text-slate-700 font-semibold mt-0.5">{{ (formAnexoRh.trabajador_nombre || 'Nombre Trabajador').toUpperCase() }}</div>
                <div class="font-mono font-bold text-slate-900">{{ formAnexoRh.trabajador_rut || 'RUT Trabajador' }}</div>
              </div>
              <div>
                <div class="border-t-2 border-slate-900 w-4/5 mx-auto pt-2 font-black text-slate-950">EMPRESA</div>
                <div class="text-[11px] text-slate-700 font-semibold mt-0.5">{{ empresaEmpleadoraActivaRh.razon_social }}</div>
                <div class="font-mono font-bold text-slate-900">{{ empresaEmpleadoraActivaRh.rut }}</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- TABLA INFERIOR: HISTORIAL DE ANEXOS EMITIDOS EN SEGMENTO RH Y ARCHIVADOS EN BIBLIOTECA DE PERSONAS -->
      <div class="bg-[#0f1629] border border-white/10 rounded-xl overflow-hidden">
        <div class="p-3.5 border-b border-white/10 bg-[#0a0f1e] flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2.5">
            <h5 class="text-xs font-black uppercase tracking-wider text-white">
              Registro Histórico de Anexos de Contrato Emitidos en RH ({{ anexosRhFiltrados.length }})
            </h5>
            <span class="px-2 py-0.5 rounded bg-blue-500/15 text-blue-300 border border-blue-500/30 font-mono text-[10px]">
              Sincronizado con Biblioteca Documental → 3. Dimensión Personas &amp; Tripulación
            </span>
          </div>
        </div>

        <div class="overflow-x-auto">
          <table class="w-full text-left border-collapse">
            <thead>
              <tr class="bg-[#070b14] border-b border-white/10 text-[10px] font-bold text-slate-400 uppercase tracking-wider font-mono">
                <th class="py-3 px-3.5">Folio</th>
                <th class="py-3 px-3">Fecha Emisión / Vigencia</th>
                <th class="py-3 px-3">Empresa Empleadora</th>
                <th class="py-3 px-3">Empleado (Trabajador)</th>
                <th class="py-3 px-3">Cargo en Obra</th>
                <th class="py-3 px-3">Proyecto / Empresa Cliente / Ubicación</th>
                <th class="py-3 px-3 text-center">Biblioteca Persona</th>
                <th class="py-3 px-3.5 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-white/5 text-xs">
              <tr v-if="anexosRhFiltrados.length === 0">
                <td colspan="8" class="py-10 text-center text-slate-400 font-mono">
                  Aún no hay anexos de contrato emitidos. Completa el formulario superior y haz clic en "Generar PDF Oficial, Guardar en Biblioteca e Imprimir".
                </td>
              </tr>
              <tr v-for="anx in anexosRhFiltrados" :key="anx.id_cert" class="hover:bg-white/[0.02]">
                <td class="py-2.5 px-3.5 font-mono font-bold text-amber-400">
                  {{ anx.folio_anexo }}
                </td>
                <td class="py-2.5 px-3 font-mono text-[11px]">
                  <div class="text-white font-bold">{{ fmtFechaGuionCL(anx.fecha_emision) }}</div>
                  <div class="text-slate-400 text-[10px]">Hasta: {{ fmtFechaGuionCL(anx.fecha_hasta) }} · {{ anx.ciudad_emision || 'Temuco' }}</div>
                </td>
                <td class="py-2.5 px-3">
                  <div class="font-bold text-white">{{ anx.empresa_empleadora_nombre }}</div>
                  <div class="text-[10px] font-mono text-slate-400">{{ anx.empresa_empleadora_rut }}</div>
                </td>
                <td class="py-2.5 px-3">
                  <div class="font-bold text-cyan-300">{{ anx.trabajador_nombre }}</div>
                  <div class="text-[10px] font-mono text-slate-400">RUT: {{ anx.trabajador_rut }}</div>
                </td>
                <td class="py-2.5 px-3 font-mono text-[11px] font-bold text-amber-300">
                  {{ anx.trabajador_cargo }}
                </td>
                <td class="py-2.5 px-3">
                  <div class="font-bold text-emerald-300">{{ anx.proyecto_obra }}</div>
                  <div class="text-[11px] text-white">{{ anx.empresa_cliente }} <span v-if="anx.rut_cliente" class="font-mono text-slate-400">({{ anx.rut_cliente }})</span></div>
                  <div class="text-[10px] text-slate-400">📍 {{ anx.ubicacion_obra }}</div>
                </td>
                <td class="py-2.5 px-3 text-center">
                  <span class="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-mono text-[10px] font-bold">
                    📚 En Ficha Persona
                  </span>
                </td>
                <td class="py-2.5 px-3.5 text-right">
                  <div class="flex items-center justify-end gap-1.5">
                    <button
                      type="button"
                      @click="abrirPdfAnexoRh(anx)"
                      class="px-2.5 py-1 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-[11px] cursor-pointer flex items-center gap-1 shadow"
                      title="Abrir PDF Oficial listo para imprimir"
                    >
                      🖨️ Imprimir PDF ↗
                    </button>
                    <button
                      type="button"
                      @click="cargarAnexoEnFormularioRh(anx)"
                      class="px-2 py-1 rounded bg-white/5 hover:bg-white/15 text-slate-200 border border-white/10 text-[11px] cursor-pointer"
                      title="Cargar estos datos en el formulario para emitir uno nuevo"
                    >
                      🔄 Reutilizar
                    </button>
                    <button
                      type="button"
                      @click="eliminarAnexoRh(anx)"
                      class="px-2 py-1 rounded bg-rose-500/15 hover:bg-rose-600 text-rose-300 hover:text-white border border-rose-500/30 text-[11px] cursor-pointer"
                      title="Eliminar registro"
                    >
                      🗑️
                    </button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </section>

    <!-- =================================================================== -->
    <!-- MODAL MULTIPROPÓSITO PARA INSPECCIÓN Y REGISTRO (OC, ITS, FE, DTE)  -->
    <!-- =================================================================== -->
    <div
      v-if="modalDoc.visible && modalDoc.proceso"
      class="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4"
      @click.self="modalDoc.visible = false"
    >
      <div class="bg-[#0f1629] border border-white/15 rounded-2xl max-w-2xl w-full overflow-hidden shadow-2xl">
        <!-- Header Modal -->
        <div class="px-5 py-3.5 bg-[#070b14] border-b border-white/10 flex items-center justify-between">
          <div class="flex items-center gap-2.5">
            <span class="text-lg">{{ iconoModalDoc }}</span>
            <div>
              <h4 class="text-sm font-black text-white uppercase tracking-wide">{{ tituloModalDoc }}</h4>
              <p class="text-[11px] font-mono text-slate-400">
                {{ modalDoc.proceso.codi_proyecto }} · {{ modalDoc.proceso.cliente_nombre }}
              </p>
            </div>
          </div>
          <button @click="modalDoc.visible = false" class="text-slate-400 hover:text-white text-lg px-2 cursor-pointer">✕</button>
        </div>

        <!-- Cuerpo según tipo -->
        <div class="p-5 space-y-4 text-xs max-h-[75vh] overflow-y-auto">
          <!-- 1. MODAL OC CLIENTE -->
          <template v-if="modalDoc.tipo === 'OC'">
            <div v-if="modalDoc.proceso.tiene_oc" class="bg-[#070b14] border border-blue-500/30 rounded-xl p-4 space-y-2">
              <div class="flex justify-between items-center gap-2">
                <span class="text-slate-400">N° Orden de Compra / HES:</span>
                <div class="flex items-center gap-2">
                  <span class="font-mono font-bold text-blue-300">{{ modalDoc.proceso.numero_oc }}</span>
                  <button
                    v-if="modalDoc.proceso.oc_archivo"
                    type="button"
                    @click="abrirPdfOC(modalDoc.proceso)"
                    class="px-2 py-0.5 rounded bg-blue-500/20 hover:bg-blue-600 text-blue-200 hover:text-white border border-blue-400/40 font-mono text-[10px] font-bold cursor-pointer transition-colors"
                  >
                    📄 Ver PDF OC
                  </button>
                </div>
              </div>
              <div class="flex justify-between"><span class="text-slate-400">Monto Comprometido OT:</span><span class="font-mono font-bold text-emerald-400">{{ fmtCLP(modalDoc.proceso.monto_comprometido) }}</span></div>
              <div class="flex justify-between"><span class="text-slate-400">Notificación Automática Contabilidad:</span><span class="font-mono text-emerald-300">✔ mseguel@arriendosanpablo.cl</span></div>
            </div>

            <div class="bg-[#070b14] border border-white/10 rounded-xl p-4 space-y-3">
              <div class="flex items-center justify-between flex-wrap gap-2">
                <div class="font-bold text-amber-300 uppercase text-[11px] font-mono">
                  {{ modalDoc.proceso.tiene_oc ? 'Actualizar / Agregar Orden de Compra Cliente' : 'Registrar Orden de Compra Cliente (Notifica a Contabilidad)' }}
                </div>
                <span v-if="reconociendoOcPdf" class="text-[11px] font-mono text-amber-300 animate-pulse">
                  ⏳ Analizando PDF de OC y validando RUT...
                </span>
              </div>

              <!-- Dropzone / Selector de PDF de Orden de Compra -->
              <label class="flex flex-col items-center justify-center border-2 border-dashed border-blue-500/40 hover:border-blue-400/70 bg-slate-900/70 rounded-xl p-3 cursor-pointer transition-all">
                <div class="text-xs font-bold text-white flex items-center gap-2">
                  <span>📤</span>
                  <span>{{ formSoporte.oc_nombre_archivo ? `PDF Cargado: ${formSoporte.oc_nombre_archivo}` : 'Haz clic aquí para subir el PDF de la Orden de Compra' }}</span>
                </div>
                <div class="text-[10px] font-mono text-slate-400 mt-0.5">
                  Detecta automáticamente Folio OC, Fecha, Monto Neto y valida el RUT del mandante respecto a la OT ({{ modalDoc.proceso.cliente_rut || 'S/R' }})
                </div>
                <input type="file" accept="application/pdf,.pdf" @change="onSeleccionarPdfOc" class="hidden" />
              </label>

              <!-- Alerta / Confirmación de RUT en OC -->
              <div
                v-if="formSoporte.oc_rut_discrepante || modalDoc.proceso.oc_rut_discrepante"
                class="bg-amber-500/15 border border-amber-400/50 rounded-lg p-3 text-[11px] text-amber-200 font-mono"
              >
                ⚠️ <strong>ATENCIÓN — RUT DIFERENTE EN ORDEN DE COMPRA:</strong> {{ formSoporte.oc_alerta_rut || modalDoc.proceso.oc_alerta_rut }} (Puedes guardarla igualmente si corresponde a razón social relacionada o consorcio; quedará marcada para facturación).
              </div>
              <div
                v-else-if="formSoporte.oc_rut_emisor"
                class="bg-emerald-950/50 border border-emerald-500/40 rounded-lg p-2.5 text-[11px] font-mono text-emerald-300"
              >
                ✔ RUT de la OC coincide con el cliente de la OT ({{ formSoporte.oc_rut_emisor }})
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label class="text-[10px] font-mono text-slate-400 uppercase">Folio OC / HES</label>
                  <input v-model="formSoporte.numero_oc" type="text" placeholder="Ej: OC-45009912" class="w-full mt-1 bg-slate-900 border border-white/10 rounded-lg px-3 py-1.5 text-white font-mono" />
                </div>
                <div>
                  <label class="text-[10px] font-mono text-slate-400 uppercase">Fecha Emisión</label>
                  <input v-model="formSoporte.fecha_oc" type="date" class="w-full mt-1 bg-slate-900 border border-white/10 rounded-lg px-3 py-1.5 text-white font-mono" />
                </div>
                <div>
                  <label class="text-[10px] font-mono text-slate-400 uppercase">Monto Neto OC ($)</label>
                  <input v-model.number="formSoporte.monto_oc" type="number" class="w-full mt-1 bg-slate-900 border border-white/10 rounded-lg px-3 py-1.5 text-white font-mono" />
                </div>
              </div>
              <div class="flex justify-end pt-2">
                <button
                  @click="guardarOcCliente"
                  :disabled="guardandoSoporte || reconociendoOcPdf"
                  class="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white font-bold cursor-pointer"
                >
                  {{ guardandoSoporte ? 'Guardando...' : '💾 Guardar OC y Enviar Constancia a Contabilidad' }}
                </button>
              </div>
            </div>
          </template>

          <!-- 2. MODAL OCs DE PROVEEDORES (COSTOS OT) -->
          <template v-else-if="modalDoc.tipo === 'OC_PROV'">
            <div class="space-y-2">
              <div
                v-for="oc in modalDoc.proceso.ocs_proveedor"
                :key="oc.id_oc"
                class="bg-[#070b14] border border-purple-500/30 rounded-xl p-3.5 flex items-center justify-between"
              >
                <div>
                  <div class="font-mono font-bold text-purple-300">{{ oc.folio_oc }}</div>
                  <div class="text-white font-semibold">{{ oc.proveedor_nombre }}</div>
                  <div class="text-[10px] font-mono text-slate-400">{{ oc.fecha_emision_fmt }} · {{ oc.estado_oc }}</div>
                </div>
                <div class="text-right font-mono">
                  <div class="font-bold text-rose-300">{{ fmtCLP(oc.monto_neto) }}</div>
                  <div class="text-[10px] text-slate-400">Total: {{ fmtCLP(oc.monto_total) }}</div>
                </div>
              </div>
            </div>
          </template>

          <!-- 3. MODAL REPORTS DIARIOS -->
          <template v-else-if="modalDoc.tipo === 'REPORTS'">
            <div class="space-y-2">
              <div v-if="!modalDoc.proceso.reports_lista || modalDoc.proceso.reports_lista.length === 0" class="text-slate-400 text-center py-4">
                No hay reports diarios cerrados para este proceso.
              </div>
              <div
                v-for="r in modalDoc.proceso.reports_lista"
                :key="r.id_reporte_avance"
                class="bg-[#070b14] border border-cyan-500/25 rounded-xl p-3 flex items-center justify-between gap-3"
              >
                <div>
                  <div class="font-mono font-bold text-cyan-300">Report #{{ r.id_reporte_avance }} · {{ r.fecha }}</div>
                  <div class="text-white font-semibold">{{ r.operador }} <span v-if="r.rigger" class="text-slate-400">+ Rigger: {{ r.rigger }}</span></div>
                  <div class="text-[10px] font-mono text-slate-400">Equipo: {{ r.equipo_patente }} ({{ r.equipo_modelo }})</div>
                </div>
                <div class="flex items-center gap-3">
                  <div class="text-right font-mono">
                    <div class="font-bold text-emerald-400">{{ r.horas_facturables }} hrs facturables</div>
                    <div class="text-[10px] text-amber-300" v-if="r.horas_sobretiempo > 0">+{{ r.horas_sobretiempo }} hrs sobretiempo</div>
                    <div class="text-[10px] text-slate-400">{{ r.estado_reporte }}</div>
                  </div>
                  <button
                    @click="abrirPdfReportIndividual(r.id_reporte_avance)"
                    class="px-2.5 py-1.5 rounded bg-cyan-600 hover:bg-cyan-500 text-white font-mono text-[10px] font-bold flex items-center gap-1 cursor-pointer transition-colors shadow"
                    title="Abrir PDF Oficial con Firma FES"
                  >
                    📄 Ver PDF FES ↗
                  </button>
                </div>
              </div>
            </div>
          </template>

          <!-- 4. MODAL ITS -->
          <template v-else-if="modalDoc.tipo === 'ITS'">
            <div class="grid grid-cols-3 gap-3 font-mono">
              <div class="bg-[#070b14] border border-white/10 rounded-xl p-3">
                <div class="text-[10px] text-slate-400">Ingresos Facturables</div>
                <div class="text-sm font-black text-indigo-300 mt-1">{{ fmtCLP(modalDoc.proceso.monto_its_neto) }}</div>
              </div>
              <div class="bg-[#070b14] border border-white/10 rounded-xl p-3">
                <div class="text-[10px] text-slate-400">Costos Directos Operación</div>
                <div class="text-sm font-black text-rose-300 mt-1">{{ fmtCLP(modalDoc.proceso.monto_its_costos) }}</div>
              </div>
              <div class="bg-[#070b14] border border-white/10 rounded-xl p-3">
                <div class="text-[10px] text-slate-400">Utilidad Bruta OT</div>
                <div class="text-sm font-black text-emerald-400 mt-1">
                  {{ fmtCLP(modalDoc.proceso.monto_its_neto - modalDoc.proceso.monto_its_costos) }} ({{ modalDoc.proceso.margen_its_pct }}%)
                </div>
              </div>
            </div>
          </template>

          <!-- 5. MODAL CIRCUITO DE FIRMAS ELECTRÓNICAS (FE / EDP — 2 HITOS) -->
          <template v-else-if="modalDoc.tipo === 'FE'">
            <div class="space-y-2.5">
              <div
                v-for="(item, idx) in [
                  { paso: '1° Control de Gestión (Yiara Mendoza — Emisión EDP)', firma: modalDoc.proceso.firma_1_analista },
                  { paso: '2° Contabilidad (Maritza Seguel — Factura Laudus y Firma FES)', firma: modalDoc.proceso.firma_2_contabilidad }
                ]"
                :key="idx"
                class="bg-[#070b14] border rounded-xl p-3 flex items-center justify-between"
                :class="item.firma ? 'border-emerald-500/30' : 'border-amber-500/30'"
              >
                <div>
                  <div class="font-bold text-white">{{ item.paso }}</div>
                  <div class="text-[11px] text-slate-400">
                    {{ item.firma ? `${item.firma.nombre_firmante || item.firma.firmante_nombre || 'Autorizado'} · ${ (item.firma.fecha_firma || '').slice(0, 16).replace('T', ' ') }` : 'Pendiente de Firma FES' }}
                  </div>
                </div>
                <div class="text-right font-mono">
                  <span
                    v-if="item.firma"
                    class="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-[10px] font-bold"
                  >
                    ✔ Firmado FES
                  </span>
                  <button
                    v-else-if="idx === 0 || esAprobadorContabilidad"
                    @click="modalDoc.visible = false; $emit('abrir-edp', modalDoc.proceso)"
                    class="px-2.5 py-1 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-[10px] cursor-pointer"
                  >
                    ✍️ Ir a Firmar / Devolver en EDP
                  </button>
                  <span
                    v-else
                    class="px-2 py-0.5 rounded bg-slate-800 text-amber-300 border border-amber-500/30 text-[10px] font-bold"
                  >
                    🔒 Exclusivo Contabilidad (Maritza Seguel)
                  </span>
                </div>
              </div>
            </div>
          </template>

          <!-- 6. MODAL FACTURAS DTE (RECONOCIMIENTO AUTOMÁTICO PDF LAUDUS / SII + MULTI-FACTURA) -->
          <template v-else-if="modalDoc.tipo === 'DTE'">
            <!-- Bloque 1: Cuenta Corriente de Facturación del Servicio -->
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5 font-mono">
              <div class="bg-[#070b14] border border-white/10 rounded-xl p-2.5">
                <div class="text-[9px] text-slate-400 uppercase">1. Comprometido</div>
                <div class="text-xs font-bold text-white mt-0.5">{{ fmtCLP(modalDoc.proceso.monto_comprometido) }}</div>
              </div>
              <div class="bg-[#070b14] border border-amber-500/25 rounded-xl p-2.5">
                <div class="text-[9px] text-amber-300 uppercase">4. Exigible EDP / Dev.</div>
                <div class="text-xs font-bold text-amber-300 mt-0.5">
                  {{ fmtCLP(modalDoc.proceso.monto_edp_referencia || modalDoc.proceso.monto_devengado_reports || modalDoc.proceso.monto_comprometido) }}
                </div>
              </div>
              <div class="bg-[#070b14] border border-emerald-500/30 rounded-xl p-2.5">
                <div class="text-[9px] text-emerald-400 uppercase">
                  5. Facturado ({{ (modalDoc.proceso.facturas_dte || []).length }} DTEs)
                </div>
                <div class="text-xs font-black text-emerald-400 mt-0.5">{{ fmtCLP(modalDoc.proceso.monto_facturado_neto) }}</div>
              </div>
              <div class="bg-[#070b14] border border-cyan-500/25 rounded-xl p-2.5">
                <div class="text-[9px] text-cyan-300 uppercase">Saldo por Facturar</div>
                <div class="text-xs font-black mt-0.5" :class="modalDoc.proceso.saldo_pendiente_facturar > 0 ? 'text-amber-300' : 'text-emerald-400'">
                  {{ fmtCLP(modalDoc.proceso.saldo_pendiente_facturar) }}
                </div>
              </div>
            </div>

            <!-- Bloque 2: Historial de Facturas DTE Asociadas a este Servicio (Cuotas / Mensualidades / Cierre) -->
            <div v-if="modalDoc.proceso.facturas_dte && modalDoc.proceso.facturas_dte.length > 0" class="bg-[#070b14] border border-white/10 rounded-xl p-3.5 space-y-2">
              <div class="flex items-center justify-between">
                <span class="font-mono font-bold text-[11px] uppercase text-slate-300">
                  Facturas DTE Emitidas en este Servicio ({{ modalDoc.proceso.facturas_dte.length }})
                </span>
                <span class="text-[10px] font-mono text-emerald-400">
                  Total Bruto Acumulado: {{ fmtCLP(modalDoc.proceso.monto_facturado_bruto) }}
                </span>
              </div>

              <div class="divide-y divide-white/5">
                <div
                  v-for="dte in modalDoc.proceso.facturas_dte"
                  :key="dte.id_dte || dte.folio_dte"
                  class="py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]"
                >
                  <div>
                    <div class="flex items-center gap-2 flex-wrap">
                      <span class="font-mono font-black text-emerald-400">🧾 Folio #{{ dte.folio_dte }}</span>
                      <span
                        v-if="dte.numero_edp || dte.id_edp"
                        class="px-1.5 py-0.2 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 font-mono text-[9px] font-bold"
                      >
                        📑 {{ dte.numero_edp || ('EDP #' + dte.id_edp) }}
                      </span>
                      <span class="px-1.5 py-0.2 rounded bg-blue-500/15 text-blue-300 border border-blue-500/30 font-mono text-[9px]">
                        {{ dte.empresa_facturadora }} ({{ dte.rut_emisor }})
                      </span>
                      <span class="px-1.5 py-0.2 rounded bg-white/5 text-slate-300 font-mono text-[9px]">
                        {{ dte.formato_detectado || 'LAUDUS' }}
                      </span>
                      <span
                        class="px-1.5 py-0.2 rounded font-mono text-[9px]"
                        :class="dte.modalidad_facturacion === 'CIERRE_TOTAL' ? 'bg-emerald-500/15 text-emerald-300' : 'bg-purple-500/15 text-purple-300'"
                      >
                        {{ dte.modalidad_facturacion === 'MENSUALIDAD' ? '📅 Mensualidad' : (dte.modalidad_facturacion === 'CIERRE_TOTAL' ? '✅ Cierre Total' : '🌗 Cuota / Parcial') }}
                      </span>
                    </div>
                    <div class="text-[10px] font-mono text-slate-400 mt-0.5">
                      Emisión: <strong class="text-slate-200">{{ dte.fecha_emision }}</strong>
                      <span v-if="dte.registrado_por_nombre"> · Subida por: <strong class="text-cyan-300">{{ dte.registrado_por_nombre }}</strong></span>
                      <span v-if="dte.numero_oc_referenciada"> · OC Ref: <strong class="text-blue-300">{{ dte.numero_oc_referenciada }}</strong></span>
                      <span v-if="dte.reports_referenciados && dte.reports_referenciados.length"> · Reports: {{ dte.reports_referenciados.join(', ') }}</span>
                    </div>
                  </div>

                  <div class="flex items-center gap-3 font-mono">
                    <div class="text-right">
                      <div class="font-bold text-white">Neto: {{ fmtCLP(dte.monto_neto) }}</div>
                      <div class="text-[10px] text-slate-400">IVA: {{ fmtCLP(dte.monto_iva) }} · Total: <strong class="text-emerald-400">{{ fmtCLP(dte.monto_total) }}</strong></div>
                    </div>
                    <div class="flex items-center gap-1">
                      <a
                        v-if="dte.archivo_url"
                        :href="resolverUrlArchivo(dte.archivo_url)"
                        target="_blank"
                        class="px-2 py-1 rounded bg-white/5 hover:bg-white/15 text-slate-200 border border-white/10 text-[10px] cursor-pointer"
                        title="Abrir PDF original de la Factura"
                      >
                        📄 PDF
                      </a>
                      <button
                        @click="eliminarFacturaDte(dte)"
                        class="px-2 py-1 rounded bg-rose-500/15 hover:bg-rose-600 text-rose-300 hover:text-white border border-rose-500/30 text-[10px] cursor-pointer"
                        title="Desvincular esta factura"
                      >
                        🗑️
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <!-- Bloque 3: Subir Nuevo PDF Factura Laudus / SII o Cierre por Servicio Interno -->
            <div class="bg-[#070b14] border border-emerald-500/30 rounded-xl p-4 space-y-3">
              <div class="flex items-center justify-between flex-wrap gap-2">
                <div class="font-bold text-emerald-400 uppercase text-[11px] font-mono">
                  {{ formSoporte.modalidad_facturacion === 'SERVICIO_INTERNO'
                    ? '🏢 Cierre Administrativo por Servicio Interno / Compensación Contable'
                    : '➕ Subir Nueva Factura PDF (Reconocimiento Automático Laudus ERP / Portal SII)' }}
                </div>
                <span v-if="reconociendoPdf" class="text-[11px] font-mono text-amber-300 animate-pulse">
                  ⏳ Analizando estructura del PDF...
                </span>
              </div>

              <!-- Selector Principal de Modalidad de Facturación / Compensación -->
              <div class="bg-slate-900/90 border border-white/10 rounded-xl p-3">
                <label class="text-[10px] font-mono text-slate-400 uppercase font-bold">Modalidad de Liquidación / Facturación en este Servicio</label>
                <select v-model="formSoporte.modalidad_facturacion" class="w-full mt-1.5 bg-slate-950 border border-white/20 rounded-lg px-3 py-2 text-white font-mono text-xs">
                  <option value="PARCIAL_CUOTA">🌗 Cuota / Facturación Parcial (Mantener saldo abierto)</option>
                  <option value="MENSUALIDAD">📅 Arriendo Mensual (Continúa en próximos periodos)</option>
                  <option value="CIERRE_TOTAL">✅ Factura Final / Cierre Total (Servicio 100% Facturado)</option>
                  <option value="SERVICIO_INTERNO">🏢 Servicio Interno / Compensación Contable (Sin Factura DTE)</option>
                </select>
              </div>

              <!-- Rama A: SERVICIO INTERNO (Sin DTE, solo Glosa) -->
              <div v-if="formSoporte.modalidad_facturacion === 'SERVICIO_INTERNO'" class="bg-amber-950/40 border border-amber-500/40 rounded-xl p-4 space-y-3">
                <div class="flex items-center gap-2 text-amber-300 font-bold text-xs">
                  <span>🏢</span>
                  <span>Servicio Interno de Flota / Compensación Inter-Holding</span>
                </div>
                <p class="text-xs text-slate-300 leading-relaxed">
                  Este servicio no emitirá Factura Electrónica DTE al cliente (movimiento interno, traslado entre bases o apoyo propio). Al confirmar, el saldo por facturar se compensará a <strong>$0</strong> y la OT se cerrará administrativamente. Las horas y viáticos de los operadores y riggers permanecerán 100% válidos en RRHH.
                </p>
                <div>
                  <label class="text-[10px] font-mono text-amber-300 uppercase font-bold">Motivo / Glosa Obligatoria de Compensación</label>
                  <textarea
                    v-model="formSoporte.motivo_compensacion"
                    rows="2"
                    placeholder="Ej: Traslado de contrapesos y apoyo interno de maniobra en Base Lampa..."
                    class="w-full mt-1 bg-slate-900 border border-white/20 rounded-lg px-3 py-2 text-white text-xs focus:border-amber-400 focus:outline-none"
                  ></textarea>
                </div>
                <div class="flex justify-end pt-2">
                  <button
                    @click="guardarFacturaDte"
                    :disabled="guardandoSoporte || !formSoporte.motivo_compensacion || formSoporte.motivo_compensacion.trim().length < 5"
                    class="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white font-bold cursor-pointer shadow transition-all flex items-center gap-1.5"
                  >
                    <span>🏢</span>
                    <span>{{ guardandoSoporte ? 'Procesando...' : 'Cerrar como Servicio Interno Compensado ($0 Saldo)' }}</span>
                  </button>
                </div>
              </div>

              <!-- Rama B: FACTURACIÓN REGULAR DTE (Dropzone + Campos) -->
              <template v-else>
                <!-- Selector Obligatorio de Estado de Pago (EDP) Destino -->
                <div
                  v-if="edpsFacturablesModal.length > 0"
                  class="bg-slate-900/90 border rounded-xl p-3 space-y-2"
                  :class="!formSoporte.id_edp ? 'border-amber-500/60' : 'border-emerald-500/40'"
                >
                  <div class="flex items-center justify-between gap-2">
                    <label class="text-[10px] font-mono uppercase font-bold" :class="!formSoporte.id_edp ? 'text-amber-300' : 'text-emerald-300'">
                      📑 Estado de Pago (EDP) Destino *
                    </label>
                    <span v-if="!formSoporte.id_edp" class="text-[10px] font-mono text-amber-300 font-bold">
                      Selección obligatoria ({{ edpsFacturablesModal.length }} EDPs)
                    </span>
                  </div>
                  <select
                    v-model="formSoporte.id_edp"
                    @change="onCambioEdpDestinoModal"
                    class="w-full bg-slate-950 border rounded-lg px-3 py-2 text-white font-mono text-xs focus:outline-none"
                    :class="!formSoporte.id_edp ? 'border-amber-500/70' : 'border-white/20'"
                  >
                    <option value="">-- Seleccione el Estado de Pago (EDP) a facturar * --</option>
                    <option
                      v-for="edp in edpsFacturablesModal"
                      :key="edp.id_edp"
                      :value="edp.id_edp"
                    >
                      {{ edp.numero_edp }} · {{ edp.fecha_corte_inicio || '—' }} al {{ edp.fecha_corte_fin || '—' }} · Saldo: {{ fmtCLP(edp.saldo_pendiente_edp) }} ({{ edp.estado_edp }})
                    </option>
                  </select>

                  <!-- Tarjeta resumen del EDP seleccionado -->
                  <div
                    v-if="edpSeleccionadoModal"
                    class="grid grid-cols-3 gap-2 pt-1 font-mono text-[10px]"
                  >
                    <div class="bg-[#070b14] border border-white/10 rounded-lg px-2.5 py-1.5">
                      <div class="text-slate-400">Neto EDP</div>
                      <div class="font-bold text-white">{{ fmtCLP(edpSeleccionadoModal.monto_neto) }}</div>
                    </div>
                    <div class="bg-[#070b14] border border-emerald-500/20 rounded-lg px-2.5 py-1.5">
                      <div class="text-emerald-400">Facturado</div>
                      <div class="font-bold text-emerald-300">{{ fmtCLP(edpSeleccionadoModal.monto_facturado_edp) }}</div>
                    </div>
                    <div class="bg-[#070b14] border border-amber-500/25 rounded-lg px-2.5 py-1.5">
                      <div class="text-amber-300">Saldo EDP</div>
                      <div class="font-bold text-amber-300">{{ fmtCLP(edpSeleccionadoModal.saldo_pendiente_edp) }}</div>
                    </div>
                  </div>
                </div>
                <div
                  v-else
                  class="bg-amber-950/30 border border-amber-500/30 rounded-xl p-3 text-[11px] font-mono text-amber-200"
                >
                  ⚠️ Este servicio aún no tiene un Estado de Pago (EDP) emitido por Control de Gestión.
                </div>

                <!-- Dropzone / Selector de Archivo PDF -->
                <label class="flex flex-col items-center justify-center border-2 border-dashed border-blue-500/40 hover:border-emerald-400/60 bg-slate-900/70 rounded-xl p-3.5 cursor-pointer transition-all">
                  <div class="text-xs font-bold text-white flex items-center gap-2">
                    <span>📤</span>
                    <span>Haz clic aquí para seleccionar el PDF de la Factura (Laudus o SII)</span>
                  </div>
                  <div class="text-[10px] font-mono text-slate-400 mt-0.5">
                    Detecta automáticamente Empresa Facturadora (GSP, Bestmaq, Logística del Sur, Royal Rental), Folio, Fecha, Neto, IVA, Total y OC
                  </div>
                  <input type="file" accept="application/pdf,.pdf" @change="onSeleccionarPdfFactura" class="hidden" />
                </label>

                <!-- Banner de confirmación de lectura automática -->
                <div
                  v-if="formSoporte.reconocido_auto"
                  class="bg-emerald-950/50 border border-emerald-500/40 rounded-lg p-2.5 text-[11px] font-mono flex flex-wrap items-center justify-between gap-2"
                >
                  <div>
                    <span class="text-emerald-300 font-bold">✨ Reconocido desde {{ formSoporte.formato_detectado }}:</span>
                    <span class="text-white ml-1">{{ formSoporte.empresa_facturadora }} ({{ formSoporte.rut_emisor }})</span>
                    <span v-if="formSoporte.numero_oc_referenciada" class="text-blue-300 ml-2">· OC Ref: #{{ formSoporte.numero_oc_referenciada }}</span>
                  </div>
                  <span class="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                    Folio #{{ formSoporte.factura_numero }}
                  </span>
                </div>

                <!-- Formulario Autocompletado (Editable en caso de ajuste manual) -->
                <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label class="text-[10px] font-mono text-slate-400 uppercase">Empresa Facturadora</label>
                    <select v-model="formSoporte.empresa_facturadora" @change="onCambioEmpresaManual" class="w-full mt-1 bg-slate-900 border border-white/10 rounded-lg px-2.5 py-1.5 text-white font-mono text-xs">
                      <option value="Grúas San Pablo">Grúas San Pablo (52.004.162-1)</option>
                      <option value="Bestmaq">Bestmaq (76.209.534-3)</option>
                      <option value="Logística del Sur">Logística del Sur (76.218.576-8)</option>
                      <option value="Royal Rental">Royal Rental (78.254.535-3)</option>
                    </select>
                  </div>
                  <div>
                    <label class="text-[10px] font-mono text-slate-400 uppercase">N° Folio Factura DTE</label>
                    <input v-model="formSoporte.factura_numero" type="text" placeholder="Ej: 14664" class="w-full mt-1 bg-slate-900 border border-white/10 rounded-lg px-3 py-1.5 text-white font-mono" />
                  </div>
                  <div>
                    <label class="text-[10px] font-mono text-slate-400 uppercase">Fecha de Emisión</label>
                    <input v-model="formSoporte.fecha_facturacion" type="date" class="w-full mt-1 bg-slate-900 border border-white/10 rounded-lg px-3 py-1.5 text-white font-mono" />
                  </div>
                </div>

                <div class="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div>
                    <label class="text-[10px] font-mono text-slate-400 uppercase">Monto Neto ($)</label>
                    <input v-model.number="formSoporte.monto_facturado" @input="recalcularIvaYTotalForm" type="number" class="w-full mt-1 bg-slate-900 border border-white/10 rounded-lg px-3 py-1.5 text-white font-mono font-bold" />
                  </div>
                  <div>
                    <label class="text-[10px] font-mono text-slate-400 uppercase">Exento ($)</label>
                    <input v-model.number="formSoporte.monto_exento" @input="recalcularIvaYTotalForm" type="number" class="w-full mt-1 bg-slate-900 border border-white/10 rounded-lg px-3 py-1.5 text-slate-300 font-mono" />
                  </div>
                  <div>
                    <label class="text-[10px] font-mono text-slate-400 uppercase">IVA 19% ($)</label>
                    <input v-model.number="formSoporte.monto_iva" type="number" class="w-full mt-1 bg-slate-900 border border-white/10 rounded-lg px-3 py-1.5 text-amber-300 font-mono" />
                  </div>
                  <div>
                    <label class="text-[10px] font-mono text-slate-400 uppercase">Total Bruto ($)</label>
                    <input v-model.number="formSoporte.monto_total" type="number" class="w-full mt-1 bg-slate-900 border border-white/10 rounded-lg px-3 py-1.5 text-emerald-400 font-mono font-bold" />
                  </div>
                </div>

                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label class="text-[10px] font-mono text-slate-400 uppercase">N° Orden de Compra Referenciada</label>
                    <input v-model="formSoporte.numero_oc_referenciada" type="text" placeholder="Ej: 12990" class="w-full mt-1 bg-slate-900 border border-white/10 rounded-lg px-3 py-1.5 text-blue-300 font-mono" />
                  </div>
                </div>

                <div class="flex justify-end pt-2">
                  <button
                    @click="guardarFacturaDte"
                    :disabled="guardandoSoporte || (edpsFacturablesModal.length > 0 && !formSoporte.id_edp) || !formSoporte.factura_numero"
                    class="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold cursor-pointer shadow"
                  >
                    {{ guardandoSoporte ? 'Guardando...' : '🧾 Guardar y Asociar Factura DTE al Servicio' }}
                  </button>
                </div>
              </template>
            </div>
          </template>
        </div>

        <!-- Footer Modal -->
        <div class="px-5 py-3 bg-[#070b14] border-t border-white/10 flex items-center justify-between">
          <button
            @click="modalDoc.visible = false"
            class="px-3.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-xs font-bold text-slate-300 cursor-pointer"
          >
            Cerrar
          </button>
          <div class="flex items-center gap-2">
            <button
              v-if="modalDoc.tipo === 'ITS'"
              @click="abrirPdfOficialIts(modalDoc.proceso)"
              class="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-bold text-white cursor-pointer"
            >
              📄 Abrir PDF Oficial ITS
            </button>
            <button
              @click="modalDoc.visible = false; $emit('abrir-edp', modalDoc.proceso)"
              class="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-bold text-white cursor-pointer"
            >
              📑 Abrir Expediente Completo EDP
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- REQ-1273: Modal Viaje / Traslado Independiente RRHH -->
    <ModalViajeTramoRrhh
      v-if="modalViajeRrhhAbierto && viajeRrhhContext"
      v-model="modalViajeRrhhAbierto"
      :id-proyecto="viajeRrhhContext.id_proyecto"
      :codi-proyecto="viajeRrhhContext.codi_proyecto"
      :viaje-inicial="viajeRrhhContext.viaje_inicial"
      :fecha-sugerida="viajeRrhhContext.fecha_sugerida"
      :id-equipo-sugerido="viajeRrhhContext.id_equipo_sugerido"
      :id-user-sugerido="viajeRrhhContext.id_user_sugerido"
      @saved="cargarDatos"
    />

  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted } from 'vue';
import * as XLSX from 'xlsx';
import api from '../../services/api';
import { navStore } from '../../stores/navStore';
import ModalViajeTramoRrhh from './ModalViajeTramoRrhh.vue';

const emit = defineEmits(['abrir-edp', 'abrir-its', 'notificar']);

const cargando = ref(false);
const procesosRaw = ref([]);
const resumenTrabajadoresRaw = ref([]);
const detalleJornadasRaw = ref([]);
const resumenEquiposRaw = ref([]);
const resumenCombustibleRaw = ref([]);
const detalleCombustibleRaw = ref([]);
const resumenBodegaRaw = ref([]);
const detalleBodegaRaw = ref([]);
const anexosRhRaw = ref([]);
const padronTrabajadoresRhRaw = ref([]);
const serviciosSabanaRaw = ref({ hoja_viaticos: [], hoja_servicios: [] });

const hoyCont = new Date();
const isoCont = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const inicioMesCont = new Date(hoyCont.getFullYear(), hoyCont.getMonth(), 1);
const fechaDesdeGlobal = ref(isoCont(inicioMesCont));
const fechaHastaGlobal = ref(isoCont(hoyCont));
const presetFechaGlobal = ref('MES_ACTUAL');
const kpisBackend = ref(null);

const mesFiltroActivo = ref('ALL_6M');
const dimensionGrafico = ref('6meses'); // '6meses' | 'semanal'
const submenuActivo = ref('procesos'); // 'procesos' | 'operadores' | 'equipos' | 'combustible' | 'bodega' | 'rh'
const filtroEstadoDoc = ref('TODOS');
const filtroBandejaContable = ref('SOLO_TRABAJO'); // 'SOLO_TRABAJO' (por defecto) | 'TODAS'
const busquedaTexto = ref('');
const filtroVendedorContabilidad = ref('TODOS');
const vistaPersonal = ref('detalle');
const trabajadorFiltro = ref('TODOS');
const fechaDesdePersonal = ref('');
const fechaHastaPersonal = ref('');
const filtroValidacionPersonal = ref('SOLO_VALIDADOS'); // 'SOLO_VALIDADOS' (por defecto) | 'SOLO_PENDIENTES' | 'TODOS'
const vistaCombustible = ref('resumen');
const vistaBodega = ref('resumen');

// Estado reactivo Submenú 6: RH — Generador de Anexos de Contrato por Cambio de Obra (REQ-1094)
const baseUrlPublic = import.meta.env.BASE_URL || '/';
const catalogoEmpresasHoldingRh = [
  {
    id_empresa: 9,
    nombre_corto: 'Grúas San Pablo',
    razon_social: 'LUIS OMAR GHISELLINI JARA EIRL',
    rut: '52.004.162-1',
    domicilio: 'Lugar Botrolhue KM. 9,5 camino Labranza, ciudad de Temuco',
    logo_url: `${baseUrlPublic}logo-sanpablo.png`,
    color_acento: '#D97706'
  },
  {
    id_empresa: 7,
    nombre_corto: 'Bestmaq',
    razon_social: 'SOCIEDAD COMERCIALIZADORA BESTMAQ LIMITADA',
    rut: '76.209.534-3',
    domicilio: 'Lugar Botrolhue KM. 9,5 camino Labranza, ciudad de Temuco',
    logo_url: `${baseUrlPublic}logo-bestmaq.png`,
    color_acento: '#EA580C'
  },
  {
    id_empresa: 8,
    nombre_corto: 'Logística del Sur',
    razon_social: 'SOCIEDAD DE TRANSPORTES LOGISTICA DEL SUR LIMITADA',
    rut: '76.218.576-8',
    domicilio: 'Lugar Botrolhue KM. 9,5 camino Labranza, ciudad de Temuco',
    logo_url: `${baseUrlPublic}logo-logistica.png`,
    color_acento: '#0284C7'
  },
  {
    id_empresa: 11,
    nombre_corto: 'Royal Rental',
    razon_social: 'ARRIENDO ROYAL RENTAL LIMITADA',
    rut: '78.254.535-3',
    domicilio: 'Lugar Botrolhue KM. 9,5 camino Labranza, ciudad de Temuco',
    logo_url: `${baseUrlPublic}logo-royal.png`,
    color_acento: '#7C3AED'
  }
];

const generandoAnexoRh = ref(false);
const trabajadorSeleccionadoIdRh = ref('');
const proyectoSeleccionadoIdRh = ref('');
const hoyIsoStr = new Date().toISOString().split('T')[0];

const formAnexoRh = ref({
  id_empresa_empleadora: 9,
  ciudad_emision: 'Temuco',
  fecha_emision: hoyIsoStr,
  id_user: null,
  trabajador_nombre: '',
  trabajador_rut: '',
  trabajador_cargo: 'OPERADOR GRUA TELESCOPICA',
  id_proyecto: null,
  codi_proyecto: '',
  proyecto_obra: '',
  empresa_cliente: '',
  rut_cliente: '',
  ubicacion_obra: '',
  fecha_hasta: hoyIsoStr
});

const filasExpandidas = ref({});
function toggleExpandirEdps(idProyecto) {
  filasExpandidas.value = {
    ...filasExpandidas.value,
    [idProyecto]: !filasExpandidas.value[idProyecto]
  };
}

function etiquetaModalidadEdp(tipoEmision) {
  if (tipoEmision === 'CIERRE_MENSUAL' || tipoEmision === 'MENSUAL') return 'Mensual';
  if (tipoEmision === 'PARCIAL_AVANCE') return 'Avance';
  return 'Término';
}

const currentUserConta = computed(() => {
  try {
    return JSON.parse(localStorage.getItem('user') || '{}') || {};
  } catch (_) {
    return {};
  }
});

// SPEC-038 §10 (INV-EDP-20): Segregación de Funciones entre Subida de Factura (Catalina) y Aprobación FES Contabilidad (Maritza)
const esAprobadorContabilidad = computed(() => {
  const u = currentUserConta.value || {};
  const idUser = Number(u.id_user);
  const idRol = Number(u.id_rol);
  const email = String(u.email || '').trim().toLowerCase();
  if ([88, 89].includes(idUser) || email.startsWith('crain@') || email.startsWith('bmartinez@')) return false;
  if (idRol === 1 || Boolean(u.es_admin) || Boolean(u.isAdmin)) return true;
  const rolesArr = Array.isArray(u.roles) ? u.roles : [];
  if (rolesArr.some(r => Number(r?.id_rol ?? r) === 1 || ['ADMIN', 'SUPER_ADMIN'].includes(String(r?.name_rol ?? r).toUpperCase()))) {
    return true;
  }
  if ([1, 2, 3, 4, 55, 61].includes(idUser)) return true;
  if (['mseguel@', 'psandoval@', 'sgajardoc@', 'omar.ghiselini@', 'jponce@', 'lguser@'].some(p => email.startsWith(p))) {
    return true;
  }
  return false;
});

function claseChipEdp(edp) {
  const est = edp?.estado_edp;
  const aprob = Boolean(edp?.aprobado_contabilidad || edp?.firma_2_contabilidad);
  const tieneFact = Number(edp?.facturas_count || 0) > 0 || (Boolean(edp?.folio_factura_erp) && edp?.folio_factura_erp !== 'SERVICIO INTERNO');
  if (est === 'FACTURADO_CONFORME' && aprob) return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/25';
  if (tieneFact && !aprob && est !== 'FACTURACION_PARCIAL') return 'bg-cyan-500/15 text-cyan-300 border-amber-500/40 hover:bg-cyan-500/25';
  if (est === 'FACTURACION_PARCIAL') return 'bg-purple-500/15 text-purple-300 border-purple-500/30 hover:bg-purple-500/25';
  if (aprob && !tieneFact) return 'bg-teal-500/15 text-teal-300 border-teal-500/30 hover:bg-teal-500/25';
  if (est === 'EN_CONTABILIDAD') return 'bg-amber-500/15 text-amber-300 border-amber-500/30 hover:bg-amber-500/25';
  if (['OBSERVADO_CONTABILIDAD', 'DEVUELTO_CONTABILIDAD'].includes(est)) return 'bg-red-500/20 text-red-300 border-red-500/40 hover:bg-red-500/30';
  if (est === 'CERRADO_INTERNO') return 'bg-amber-950/40 text-amber-300 border-amber-500/30 hover:bg-amber-950/60';
  return 'bg-slate-800 text-slate-300 border-white/10 hover:bg-slate-700';
}

function etiquetaChipEdp(edp) {
  const est = edp?.estado_edp;
  const folio = edp?.numero_edp || `EDP-${edp?.id_edp}`;
  const aprob = Boolean(edp?.aprobado_contabilidad || edp?.firma_2_contabilidad);
  const tieneFact = Number(edp?.facturas_count || 0) > 0 || (Boolean(edp?.folio_factura_erp) && edp?.folio_factura_erp !== 'SERVICIO INTERNO');
  if (est === 'FACTURADO_CONFORME' && aprob) return `${folio} ✓${edp.folio_factura_erp ? ' #' + edp.folio_factura_erp : ''}`;
  if (tieneFact && !aprob && est !== 'FACTURACION_PARCIAL') return `${folio} 🧾${edp.folio_factura_erp ? ' #' + edp.folio_factura_erp : ''} · ⏳ Conta`;
  if (est === 'FACTURACION_PARCIAL') return `${folio} 🟣 Parcial${aprob ? ' ✓' : ' · ⏳ Conta'}`;
  if (aprob && !tieneFact) return `${folio} ✓ Aprob. Conta · Pend. DTE`;
  if (est === 'EN_CONTABILIDAD') return `${folio} ⏳ Conta`;
  if (['OBSERVADO_CONTABILIDAD', 'DEVUELTO_CONTABILIDAD'].includes(est)) return `${folio} ↩️ Obs`;
  if (est === 'CERRADO_INTERNO') return `${folio} 🏢 Interno`;
  return `${folio} 📝 Borr.`;
}

const modalDoc = ref({
  visible: false,
  tipo: 'OC',
  proceso: null
});

const guardandoSoporte = ref(false);
const reconociendoPdf = ref(false);
const reconociendoOcPdf = ref(false);
const formSoporte = ref({
  id_edp: '',
  numero_oc: '',
  fecha_oc: new Date().toISOString().split('T')[0],
  monto_oc: 0,
  oc_archivo_url: null,
  oc_nombre_archivo: null,
  oc_rut_emisor: null,
  oc_rut_discrepante: false,
  oc_alerta_rut: null,
  reconocido_auto: false,
  formato_detectado: 'LAUDUS',
  id_empresa_emisora: 9,
  empresa_facturadora: 'Grúas San Pablo',
  rut_emisor: '52.004.162-1',
  factura_numero: '',
  fecha_facturacion: new Date().toISOString().split('T')[0],
  fecha_vencimiento: '',
  monto_exento: 0,
  monto_facturado: 0,
  monto_iva: 0,
  monto_total: 0,
  numero_oc_referenciada: '',
  reports_referenciados: [],
  ots_referenciadas: [],
  modalidad_facturacion: 'CIERRE_TOTAL',
  motivo_compensacion: '',
  archivo_url: null,
  nombre_archivo: null
});

const MESES_NOMBRES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
];
const MESES_CORTOS = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

function fmtCLP(val) {
  return '$' + Math.round(Number(val) || 0).toLocaleString('es-CL');
}

function fmtMillones(val) {
  const num = Number(val) || 0;
  if (num >= 1000000) return '$' + (num / 1000000).toFixed(1) + 'M';
  if (num >= 1000) return '$' + Math.round(num / 1000) + 'K';
  return '$' + Math.round(num);
}

function extraerMesKey(fechaStr) {
  if (!fechaStr) return new Date().toISOString().slice(0, 7);
  return String(fechaStr).slice(0, 7);
}

function claseBadgeEmpresa(idEmpresa) {
  const id = Number(idEmpresa);
  if (id === 11) return 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30';
  if (id === 7) return 'bg-blue-500/15 text-blue-300 border border-blue-500/30';
  if (id === 8) return 'bg-sky-500/15 text-sky-300 border border-sky-500/30';
  return 'bg-amber-500/15 text-amber-300 border border-amber-500/30';
}

function obtenerNumeroSemanaMes(fechaStr) {
  if (!fechaStr) return 1;
  const dia = Number(String(fechaStr).slice(8, 10)) || 1;
  return Math.min(5, Math.max(1, Math.ceil(dia / 7)));
}

function obtenerEtiquetaSemana(fechaStr) {
  if (!fechaStr) return 'Sem 1';
  const sem = obtenerNumeroSemanaMes(fechaStr);
  const mesIdx = (Number(String(fechaStr).slice(5, 7)) || 10) - 1;
  return `Sem ${sem} (${MESES_CORTOS[mesIdx] || 'Mes'})`;
}

// Generar últimos 6 meses dinámicos a partir del mes más reciente con datos o fecha actual
const opcionesMesesDisponibles = computed(() => {
  const ahora = new Date();
  let maxAnio = ahora.getFullYear();
  let maxMes = ahora.getMonth() + 1;

  for (const p of procesosRaw.value) {
    const fechaRef = p.fecha_inicio || p.fecha_creacion;
    if (fechaRef) {
      const y = Number(String(fechaRef).slice(0, 4));
      const m = Number(String(fechaRef).slice(5, 7));
      if (y > maxAnio || (y === maxAnio && m > maxMes)) {
        maxAnio = y;
        maxMes = m;
      }
    }
  }

  const lista = [];
  for (let i = 0; i < 6; i++) {
    let m = maxMes - i;
    let y = maxAnio;
    while (m <= 0) {
      m += 12;
      y -= 1;
    }
    const key = `${y}-${String(m).padStart(2, '0')}`;
    lista.push({
      key,
      corto: `${MESES_CORTOS[m - 1]} ${y}`,
      label: `${MESES_NOMBRES[m - 1]} ${y}`
    });
  }
  return lista;
});

const labelMesActivo = computed(() => {
  if (mesFiltroActivo.value === 'ALL_6M') return 'Todos los Periodos';
  const found = opcionesMesesDisponibles.value.find(m => m.key === mesFiltroActivo.value);
  return found ? found.label : mesFiltroActivo.value;
});

const listaVendedoresContabilidad = computed(() => {
  const set = new Set();
  for (const p of procesosRaw.value) {
    const nom = (p.vendedor_nombre || '').trim();
    if (nom) set.add(nom);
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b, 'es'));
});

// Procesos filtrados por vendedor y buscador (el rango/periodo ya viene filtrado desde BD)
const procesosFiltradosPeriodo = computed(() => {
  const q = busquedaTexto.value.trim().toLowerCase();
  return procesosRaw.value.filter(p => {
    if (filtroVendedorContabilidad.value !== 'TODOS') {
      const vend = (p.vendedor_nombre || '').trim();
      if (vend !== filtroVendedorContabilidad.value) return false;
    }
    if (q) {
      const match =
        (p.codi_proyecto || '').toLowerCase().includes(q) ||
        (p.cliente_nombre || '').toLowerCase().includes(q) ||
        (p.obra_nombre || '').toLowerCase().includes(q) ||
        (p.numero_oc || '').toLowerCase().includes(q) ||
        (p.factura_numero || '').toLowerCase().includes(q) ||
        (p.folio_its || '').toLowerCase().includes(q) ||
        (p.vendedor_nombre || '').toLowerCase().includes(q);
      if (!match) return false;
    }
    return true;
  });
});

// Criterio de inclusión en Bandeja Contable: OTs con acción o devengo real
function tieneTrabajoContable(p) {
  // Asegurar visibilidad inmediata del proyecto de prueba de LeanGlobal
  if (p.id_proyecto === 1 || p.id_proyecto === 105 || (p.cliente_nombre || '').toLowerCase().includes('leanglobal')) return true;
  if (p.habilitado_facturar) return true;
  if (p.facturado || (p.facturas_dte && p.facturas_dte.length > 0)) return true;
  if (p.edp_emitido || Number(p.monto_edp_neto || 0) > 0) return true;
  if (Number(p.monto_devengado_reports || 0) > 0 || Number(p.total_reports || 0) > 0) return true;
  if (p.id_its || Number(p.monto_its_neto || 0) > 0) return true;
  if (p.requiere_oc_hes && !p.tiene_oc && (Number(p.monto_devengado_reports || 0) > 0 || p.edp_emitido)) return true;
  return false;
}

const countBandejaContable = computed(() => {
  return procesosFiltradosPeriodo.value.filter(tieneTrabajoContable).length;
});

const countPorFacturar = computed(() => {
  return procesosFiltradosPeriodo.value.filter(p => p.habilitado_facturar && (!p.facturado || p.saldo_pendiente_facturar > 0)).length;
});

const countFirmaContable = computed(() => {
  return procesosFiltradosPeriodo.value.filter(p => !p.firma_2_contabilidad && p.firma_1_analista).length;
});

const countFaltaOc = computed(() => {
  return procesosFiltradosPeriodo.value.filter(p => p.requiere_oc_hes && !p.tiene_oc && !p.facturado).length;
});

const countFacturado = computed(() => {
  return procesosFiltradosPeriodo.value.filter(p => p.facturado || (p.facturas_dte && p.facturas_dte.length > 0)).length;
});

// Procesos filtrados por las Pestañas de Trabajo por Tarea (Task Buckets)
const procesosFiltradosTabla = computed(() => {
  let lista = procesosFiltradosPeriodo.value;

  if (filtroEstadoDoc.value === 'LISTO_FACTURAR') {
    lista = lista.filter(p => p.habilitado_facturar && (!p.facturado || p.saldo_pendiente_facturar > 0));
  } else if (filtroEstadoDoc.value === 'FIRMA_CONTABILIDAD') {
    lista = lista.filter(p => !p.firma_2_contabilidad && p.firma_1_analista);
  } else if (filtroEstadoDoc.value === 'FALTA_OC') {
    lista = lista.filter(p => p.requiere_oc_hes && !p.tiene_oc && !p.facturado);
  } else if (filtroEstadoDoc.value === 'FACTURADO') {
    lista = lista.filter(p => p.facturado || (p.facturas_dte && p.facturas_dte.length > 0));
  }

  // Ordenamiento Contable: Prioridad de acción y proyecto de pruebas
  return [...lista].sort((a, b) => {
    const esLgA = a.id_proyecto === 1 || a.id_proyecto === 105 || (a.cliente_nombre || '').toLowerCase().includes('leanglobal');
    const esLgB = b.id_proyecto === 1 || b.id_proyecto === 105 || (b.cliente_nombre || '').toLowerCase().includes('leanglobal');
    if (esLgA && !esLgB) return -1;
    if (!esLgA && esLgB) return 1;

    const rank = p => {
      if (p.habilitado_facturar && !p.facturado) return 10;
      if (p.facturacion_parcial || (p.facturado && p.saldo_pendiente_facturar > 0)) return 9;
      if (p.edp_emitido && !p.habilitado_facturar) return 8;
      if (Number(p.monto_devengado_reports || 0) > 0) return 7;
      if (p.facturado) return 6;
      return 1;
    };

    const diffRank = rank(b) - rank(a);
    if (diffRank !== 0) return diffRank;

    const fechaA = a.fecha_inicio || '';
    const fechaB = b.fecha_inicio || '';
    return fechaB.localeCompare(fechaA);
  });
});

// KPIs reactivos calculados sobre procesosFiltradosPeriodo
const kpisCalculados = computed(() => {
  const lista = procesosFiltradosPeriodo.value;
  let comp = 0, compOts = 0, dev = 0, reps = 0, hrs = 0, itsNeto = 0, itsCostos = 0, itsCount = 0;
  let edpNeto = 0, edpCount = 0, listosNeto = 0, listosCount = 0, factNeto = 0, factCount = 0;
  let conOc = 0, sinOc = 0;

  for (const p of lista) {
    const montoCompP = p.monto_comprometido_periodo !== undefined
      ? Number(p.monto_comprometido_periodo || 0)
      : Number(p.monto_comprometido || 0);
    if (p.es_del_periodo_comercial !== false) {
      comp += montoCompP;
      compOts += 1;
    }
    dev += Number(p.monto_devengado_reports || 0);
    reps += Number(p.total_reports || 0);
    hrs += Number(p.horas_facturables || 0);
    if (p.id_its && p.its_en_periodo !== false) {
      const mItsP = p.monto_its_periodo !== undefined ? Number(p.monto_its_periodo || 0) : Number(p.monto_its_neto || 0);
      const cItsP = p.monto_its_costos_periodo !== undefined ? Number(p.monto_its_costos_periodo || 0) : Number(p.monto_its_costos || 0);
      if (mItsP > 0) {
        itsNeto += mItsP;
        itsCostos += cItsP;
        itsCount += 1;
      }
    }
    if (p.edp_emitido && p.edp_en_periodo !== false) {
      const mEdpP = p.monto_edp_periodo !== undefined ? Number(p.monto_edp_periodo || 0) : Number(p.monto_edp_neto || 0);
      if (mEdpP > 0) {
        edpNeto += mEdpP;
        edpCount += 1;
      }
    }
    if (p.habilitado_facturar) {
      listosNeto += Number(p.saldo_pendiente_facturar > 0 ? p.saldo_pendiente_facturar : (p.monto_edp_referencia || 0));
      listosCount += 1;
    }
    if (p.facturado && p.edp_estado !== 'CERRADO_INTERNO' && p.semaforo_contable !== 'SERVICIO_INTERNO' && p.dte_en_periodo !== false) {
      const mFactP = p.monto_facturado_periodo !== undefined ? Number(p.monto_facturado_periodo || 0) : Number(p.monto_facturado_neto || 0);
      const cFactP = p.facturas_periodo_count !== undefined ? Number(p.facturas_periodo_count || 0) : (p.facturas_dte?.length || 1);
      if (mFactP > 0 || cFactP > 0) {
        factNeto += mFactP;
        factCount += Math.max(1, cFactP);
      }
    }
    if (!p.requiere_oc_hes || p.tiene_oc) conOc += 1;
    else sinOc += 1;
  }

  const baseExigible = Math.max(dev, edpNeto);
  const brecha = Math.max(0, baseExigible - factNeto);
  const mgIts = itsNeto > 0 ? Math.round(((itsNeto - itsCostos) / itsNeto) * 100) : 0;

  return {
    comprometido_neto: comp,
    comprometido_ots: compOts,
    devengado_neto: dev,
    devengado_reports: reps,
    devengado_horas: Number(hrs.toFixed(1)),
    cerrado_its_neto: itsNeto,
    cerrado_its_costos: itsCostos,
    cerrado_its_count: itsCount,
    margen_its_global: mgIts,
    emitido_edp_neto: edpNeto,
    emitido_edp_count: edpCount,
    listos_facturar_neto: listosNeto,
    listos_facturar_count: listosCount,
    facturado_neto: factNeto,
    facturado_count: factCount,
    brecha_por_facturar_neto: brecha,
    con_oc_count: conOc,
    sin_oc_count: sinOc
  };
});

function pctSobreBase(valor) {
  const base = Math.max(kpisCalculados.value.comprometido_neto, kpisCalculados.value.devengado_neto, 1);
  return Math.round(((Number(valor) || 0) / base) * 100);
}

// Series del Gráfico Superior (1. Últimos 6 Meses Mensual vs 2. Mes en Curso Semanal)
const seriesGraficoActual = computed(() => {
  if (dimensionGrafico.value === '6meses') {
    const mesesCronologicos = [...opcionesMesesDisponibles.value].reverse();
    return mesesCronologicos.map(m => {
      const otsMes = procesosRaw.value.filter(p => extraerMesKey(p.fecha_inicio || p.fecha_creacion) === m.key);
      return {
        key: m.key,
        corto: m.corto,
        label: m.label,
        count: otsMes.length,
        comprometido: otsMes.reduce((a, b) => a + Number(b.monto_comprometido || 0), 0),
        devengado: otsMes.reduce((a, b) => a + Number(b.monto_devengado_reports || 0), 0),
        its: otsMes.reduce((a, b) => a + Number(b.monto_its_neto || 0), 0),
        edp: otsMes.reduce((a, b) => a + Number(b.monto_edp_neto || 0), 0),
        facturado: otsMes.reduce((a, b) => a + Number(b.monto_facturado_neto || 0), 0)
      };
    });
  } else {
    // Agrupado Semanal (Sem 1 a Sem 5) sobre los procesos del periodo activo
    const baseLista = procesosFiltradosPeriodo.value;
    return [1, 2, 3, 4, 5].map(sem => {
      const otsSem = baseLista.filter(p => obtenerNumeroSemanaMes(p.fecha_inicio || p.fecha_creacion) === sem);
      return {
        key: `SEM-${sem}`,
        corto: `Semana ${sem}`,
        label: `Semana ${sem} (${labelMesActivo.value})`,
        count: otsSem.length,
        comprometido: otsSem.reduce((a, b) => a + Number(b.monto_comprometido || 0), 0),
        devengado: otsSem.reduce((a, b) => a + Number(b.monto_devengado_reports || 0), 0),
        its: otsSem.reduce((a, b) => a + Number(b.monto_its_neto || 0), 0),
        edp: otsSem.reduce((a, b) => a + Number(b.monto_edp_neto || 0), 0),
        facturado: otsSem.reduce((a, b) => a + Number(b.monto_facturado_neto || 0), 0)
      };
    });
  }
});

const maxValorGrafico = computed(() => {
  let max = 1000000;
  for (const g of seriesGraficoActual.value) {
    max = Math.max(max, g.comprometido, g.devengado, g.its, g.edp, g.facturado);
  }
  return max;
});

function calcAlturaBarra(valor, maxVal, maxPx) {
  const num = Number(valor) || 0;
  if (num <= 0) return 3;
  return Math.max(8, Math.round((num / Math.max(maxVal, 1)) * maxPx));
}

function calcAlturaMiniBarra(p, valor) {
  const maxFila = Math.max(
    Number(p.monto_comprometido || 0),
    Number(p.monto_devengado_reports || 0),
    Number(p.monto_its_neto || 0),
    Number(p.monto_edp_neto || 0),
    Number(p.monto_facturado_neto || 0),
    1
  );
  const num = Number(valor) || 0;
  if (num <= 0) return 3;
  return Math.max(6, Math.round((num / maxFila) * 42));
}

function onClickGrupoGrafico(grupo) {
  if (dimensionGrafico.value === '6meses' && grupo.key) {
    mesFiltroActivo.value = grupo.key;
    dimensionGrafico.value = 'semanal';
    onSelectMesFiltro();
  }
}

function contarFirmasEdp(p) {
  return [p.firma_1_analista, p.firma_2_contabilidad].filter(Boolean).length;
}

// Submenú 2: Base de jornadas filtradas por trabajador, rango de fechas y texto de búsqueda
const jornadasPersonalBase = computed(() => {
  const q = busquedaTexto.value.trim().toLowerCase();
  const fDesde = fechaDesdePersonal.value;
  const fHasta = fechaHastaPersonal.value;
  return detalleJornadasRaw.value.filter(d => {
    if (trabajadorFiltro.value !== 'TODOS' && d.trabajador !== trabajadorFiltro.value) return false;
    if (fDesde && d.fecha && d.fecha < fDesde) return false;
    if (fHasta && d.fecha && d.fecha > fHasta) return false;
    if (!q) return true;
    return (
      (d.trabajador || '').toLowerCase().includes(q) ||
      (d.codi_proyecto || '').toLowerCase().includes(q) ||
      (d.orden || '').toLowerCase().includes(q) ||
      (d.cliente_nombre || '').toLowerCase().includes(q) ||
      (d.equipo_patente || '').toLowerCase().includes(q) ||
      (d.patente || '').toLowerCase().includes(q) ||
      (d.factura_nro || '').toLowerCase().includes(q)
    );
  });
});

// REQ-1194: Contadores reactivos para píldoras de validación de firma FES Yiara
const countValidadosPersonal = computed(() => {
  return jornadasPersonalBase.value.filter(d => (d.report_validado ?? d.its_validado) === true).length;
});

const countPendientesValidacionPersonal = computed(() => {
  return jornadasPersonalBase.value.filter(d => !(d.report_validado ?? d.its_validado)).length;
});

const countTotalPersonal = computed(() => {
  return jornadasPersonalBase.value.length;
});

// Jornadas filtradas finales aplicando el filtro reactivo de validación (por defecto 'SOLO_VALIDADOS')
const jornadasPersonalFiltradas = computed(() => {
  if (filtroValidacionPersonal.value === 'SOLO_VALIDADOS') {
    return jornadasPersonalBase.value.filter(d => (d.report_validado ?? d.its_validado) === true);
  }
  if (filtroValidacionPersonal.value === 'SOLO_PENDIENTES') {
    return jornadasPersonalBase.value.filter(d => !(d.report_validado ?? d.its_validado));
  }
  return jornadasPersonalBase.value;
});

function infoBadgeTipoLinea(d) {
  const tipo = String(d?.tipo_linea || '').toUpperCase();
  if (tipo === 'HORA_FLETE') {
    return {
      label: d?.tipo_linea_label || 'Hora Flete',
      clase: 'bg-amber-500/15 text-amber-300 border-amber-500/30'
    };
  }
  if (tipo === 'FIJO_RIGGER') {
    return {
      label: d?.tipo_linea_label || 'Fijo / Rigger',
      clase: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30'
    };
  }
  return {
    label: d?.tipo_linea_label || 'Hora Máquina',
    clase: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30'
  };
}

const getWorkerIdentityKey = (d) => {
  const idU = d?.id_user ?? d?.id_user_chofer ?? null;
  if (idU !== null && idU !== undefined && String(idU).trim() !== '' && Number(idU) > 0) {
    return `U-${Number(idU)}`;
  }
  const rutClean = String(d?.rut || '').toUpperCase().replace(/[^0-9K]/g, '');
  if (rutClean && rutClean !== 'SR' && rutClean.length >= 7) {
    return `R-${rutClean}`;
  }
  const nomClean = String(d?.trabajador || d?.nombre_completo || 'TRABAJADOR')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, ' ');
  return `N-${nomClean}`;
};

// REQ-1194 / REQ-1277: Consolidado por trabajador recalculado SIEMPRE a partir de jornadasPersonalFiltradas
// agrupando por identidad canónica (id_user -> RUT normalizado -> nombre normalizado)
const trabajadoresFiltrados = computed(() => {
  const q = busquedaTexto.value.trim().toLowerCase();
  const mapa = new Map();

  for (const d of jornadasPersonalFiltradas.value) {
    const key = getWorkerIdentityKey(d);
    const nombreNorm = String(d.trabajador || 'TRABAJADOR').trim().replace(/\s+/g, ' ');
    const rolActual = String(d.rol || 'OPERADOR').trim().toUpperCase();
    if (!mapa.has(key)) {
      mapa.set(key, {
        key,
        id_user: d.id_user ?? d.id_user_chofer ?? null,
        nombre_completo: nombreNorm,
        rut: d.rut || 'S/R',
        rol: rolActual,
        roles_set: new Set([rolActual]),
        empresa_holding: d.empresa_emisora || 'Grúas San Pablo',
        ots_set: new Set(),
        fechas_set: new Set(),
        reports_set: new Set(),
        reports_validados_set: new Set(),
        reports_count: 0,
        horas_normales: 0,
        horas_sobretiempo: 0,
        horas_maquina: 0,
        horas_flete: 0,
        horas_totales: 0,
        valor_hora_operador_ref: Number(d.valor_hora_operador || 0),
        total_servicio_clp: 0,
        total_operador_clp: 0,
        viaticos_clp: 0,
        reports_validados_count: 0
      });
    }
    const item = mapa.get(key);
    item.roles_set.add(rolActual);
    item.rol = Array.from(item.roles_set).join(' / ');
    if (nombreNorm.length > (item.nombre_completo || '').length) {
      item.nombre_completo = nombreNorm;
    }
    if ((!item.rut || item.rut === 'S/R') && d.rut && d.rut !== 'S/R') {
      item.rut = d.rut;
    }
    if (d.orden || d.codi_proyecto) item.ots_set.add(d.orden || d.codi_proyecto);
    if (d.fecha) item.fechas_set.add(d.fecha);
    const repKey = d.id_reporte || `${d.fecha}-${d.report_nro || '0'}`;
    if (!item.reports_set.has(repKey)) {
      item.reports_set.add(repKey);
      item.reports_count = item.reports_set.size;
      if (d.report_validado ?? d.its_validado) {
        item.reports_validados_set.add(repKey);
        item.reports_validados_count = item.reports_validados_set.size;
      }
    }
    item.horas_normales = Number((item.horas_normales + Number(d.horas_normales || 0)).toFixed(1));
    item.horas_sobretiempo = Number((item.horas_sobretiempo + Number(d.horas_sobretiempo || 0)).toFixed(1));
    item.horas_maquina = Number((item.horas_maquina + Number(d.horas_maq_reales ?? d.horas_maq ?? 0)).toFixed(1));
    item.horas_flete = Number((item.horas_flete + Number(d.horas_flete || 0)).toFixed(1));
    item.horas_totales = Number((item.horas_totales + Number(d.horas || d.horas_totales || 0)).toFixed(1));
    if (Number(d.valor_hora_operador) > 0) item.valor_hora_operador_ref = Number(d.valor_hora_operador);
    item.total_servicio_clp += Number(d.total_servicio || 0);
    item.total_operador_clp += Number(d.total_operador || 0);
    item.viaticos_clp += Number(d.viatico_estimado_clp || 0);
  }

  const baseTrabajadores = Array.from(mapa.values()).map(t => ({
    ...t,
    ots_count: t.ots_set.size,
    ots_lista: Array.from(t.ots_set).join(', '),
    dias_trabajados: t.fechas_set.size,
    report_validado_label: t.reports_validados_count === t.reports_count && t.reports_count > 0
      ? 'SÍ'
      : (t.reports_validados_count > 0 ? 'PARCIAL' : 'NO'),
    its_validados_count: t.reports_validados_count,
    its_validado_label: t.reports_validados_count === t.reports_count && t.reports_count > 0
      ? 'SÍ'
      : (t.reports_validados_count > 0 ? 'PARCIAL' : 'NO')
  })).sort((a, b) => b.horas_totales - a.horas_totales);

  return baseTrabajadores.filter(t => {
    if (trabajadorFiltro.value !== 'TODOS' && t.nombre_completo !== trabajadorFiltro.value) return false;
    if (!q) return true;
    return (
      (t.nombre_completo || '').toLowerCase().includes(q) ||
      (t.rut || '').toLowerCase().includes(q) ||
      (t.ots_lista || '').toLowerCase().includes(q)
    );
  });
});

const resumenHorasPersonal = computed(() => {
  let norm = 0, st = 0, maq = 0, flete = 0, tot = 0, totServ = 0, totOp = 0;
  for (const d of jornadasPersonalFiltradas.value) {
    norm += Number(d.horas_normales || 0);
    st += Number(d.horas_sobretiempo || 0);
    maq += Number(d.horas_maq_reales ?? d.horas_maq ?? 0);
    flete += Number(d.horas_flete || 0);
    tot += Number(d.horas || d.horas_totales || 0);
    totServ += Number(d.total_servicio || 0);
    totOp += Number(d.total_operador || 0);
  }
  return {
    normales: norm.toFixed(1),
    sobretiempo: st.toFixed(1),
    maquina: maq.toFixed(1),
    flete: flete.toFixed(1),
    totales: tot.toFixed(1),
    totalServicio: totServ,
    totalOperador: totOp
  };
});

const equiposFiltrados = computed(() => {
  const q = busquedaTexto.value.trim().toLowerCase();
  if (!q) return resumenEquiposRaw.value;
  return resumenEquiposRaw.value.filter(eq =>
    (eq.patente || '').toLowerCase().includes(q) ||
    (eq.nombre_equipo || '').toLowerCase().includes(q) ||
    (eq.ots_lista || '').toLowerCase().includes(q)
  );
});

const resumenCombustibleFiltrado = computed(() => {
  const q = busquedaTexto.value.trim().toLowerCase();
  if (!q) return resumenCombustibleRaw.value;
  return resumenCombustibleRaw.value.filter(v =>
    (v.patente || '').toLowerCase().includes(q) ||
    (v.tipo_vehiculo || '').toLowerCase().includes(q) ||
    (v.modelo || '').toLowerCase().includes(q) ||
    (v.marca || '').toLowerCase().includes(q)
  );
});

const cargasCombustibleFiltradas = computed(() => {
  const q = busquedaTexto.value.trim().toLowerCase();
  if (!q) return detalleCombustibleRaw.value;
  return detalleCombustibleRaw.value.filter(c =>
    (c.patente || '').toLowerCase().includes(q) ||
    (c.tipo_vehiculo || '').toLowerCase().includes(q) ||
    (c.operador || '').toLowerCase().includes(q) ||
    (c.codi_proyecto || '').toLowerCase().includes(q) ||
    (c.guia || '').toLowerCase().includes(q)
  );
});

const totalesCombustible = computed(() => {
  let litros = 0, totalClp = 0;
  for (const c of cargasCombustibleFiltradas.value) {
    litros += Number(c.litros || 0);
    totalClp += Number(c.total_clp || 0);
  }
  return {
    litros: litros.toFixed(1),
    totalClp
  };
});

const salidasBodegaFiltradas = computed(() => {
  const q = busquedaTexto.value.trim().toLowerCase();
  if (!q) return detalleBodegaRaw.value;
  return detalleBodegaRaw.value.filter(s =>
    (s.codigo || '').toLowerCase().includes(q) ||
    (s.producto || '').toLowerCase().includes(q) ||
    (s.centro_costo || '').toLowerCase().includes(q) ||
    (s.cuenta_contable || '').toLowerCase().includes(q) ||
    (s.retira || '').toLowerCase().includes(q)
  );
});

const totalGeneralBodega = computed(() => {
  return resumenBodegaRaw.value.reduce((acc, c) => acc + Number(c.total_general || 0), 0);
});

// Modal Documental (OC, OC_PROV, REPORTS, ITS, FE, DTE)
const iconoModalDoc = computed(() => {
  return {
    OC: '📎',
    OC_PROV: '🛒',
    REPORTS: '📋',
    ITS: '📊',
    FE: '🔏',
    DTE: '🧾'
  }[modalDoc.value.tipo] || '📄';
});

const tituloModalDoc = computed(() => {
  return {
    OC: 'Orden de Compra Cliente (OC / HES)',
    OC_PROV: 'Órdenes de Compra de Proveedores (Costos OT)',
    REPORTS: 'Reports Diarios de Faena Firmados',
    ITS: 'Informe de Término de Servicio (ITS)',
    FE: 'Estado de Pago & Circuito de Visación Electrónica (FE)',
    DTE: 'Factura Electrónica DTE (SII)'
  }[modalDoc.value.tipo] || 'Respaldo Documental';
});

const edpsFacturablesModal = computed(() => {
  const lista = modalDoc.value.proceso?.estados_pago_lista || [];
  return lista.filter(e =>
    (e.naturaleza_edp || 'DE_COBRO') === 'DE_COBRO' &&
    !['ANULADO', 'EMITIDO_INFORMATIVO', 'CERRADO_INTERNO'].includes(e.estado_edp)
  );
});

const edpSeleccionadoModal = computed(() => {
  if (!formSoporte.value.id_edp) return null;
  return edpsFacturablesModal.value.find(e => Number(e.id_edp) === Number(formSoporte.value.id_edp)) || null;
});

function abrirModalDoc(tipo, p, edpObjetivo = null) {
  modalDoc.value = {
    visible: true,
    tipo,
    proceso: p
  };

  const edpsFacturables = (p.estados_pago_lista || []).filter(e =>
    (e.naturaleza_edp || 'DE_COBRO') === 'DE_COBRO' &&
    !['ANULADO', 'EMITIDO_INFORMATIVO', 'CERRADO_INTERNO'].includes(e.estado_edp)
  );
  const edpsPendientes = edpsFacturables.filter(
    e => Number(e.saldo_pendiente_edp || 0) > 0 || e.estado_edp !== 'FACTURADO_CONFORME'
  );

  let idEdpInicial = '';
  if (edpObjetivo && edpObjetivo.id_edp) {
    idEdpInicial = Number(edpObjetivo.id_edp);
  } else if (edpsPendientes.length === 1) {
    idEdpInicial = Number(edpsPendientes[0].id_edp);
  } else if (edpsPendientes.length >= 2) {
    idEdpInicial = '';
  } else if (edpsFacturables.length === 1) {
    idEdpInicial = Number(edpsFacturables[0].id_edp);
  }

  const edpIniObj = idEdpInicial
    ? edpsFacturables.find(e => Number(e.id_edp) === Number(idEdpInicial))
    : null;

  const saldoSugerido = edpIniObj
    ? (Number(edpIniObj.saldo_pendiente_edp) > 0 ? Number(edpIniObj.saldo_pendiente_edp) : Number(edpIniObj.monto_neto || 0))
    : (p.saldo_pendiente_facturar > 0
        ? p.saldo_pendiente_facturar
        : (p.monto_edp_referencia || p.monto_devengado_reports || p.monto_comprometido || 0));
  const ivaSugerido = Math.round(saldoSugerido * 0.19);
  const rutMap = {
    'Grúas San Pablo': '52.004.162-1',
    'Bestmaq': '76.209.534-3',
    'Logística del Sur': '76.218.576-8',
    'Royal Rental': '78.254.535-3'
  };

  formSoporte.value = {
    id_edp: idEdpInicial,
    numero_oc: p.numero_oc || '',
    fecha_oc: new Date().toISOString().split('T')[0],
    monto_oc: p.monto_oc_neto || p.monto_comprometido || 0,
    oc_archivo_url: p.oc_archivo || null,
    oc_nombre_archivo: null,
    oc_rut_emisor: p.oc_rut_emisor || null,
    oc_rut_discrepante: Boolean(p.oc_rut_discrepante),
    oc_alerta_rut: p.oc_alerta_rut || null,
    reconocido_auto: false,
    formato_detectado: (p.id_empresa === 9 || !p.id_empresa) ? 'LAUDUS' : 'SII_PORTAL',
    id_empresa_emisora: p.id_empresa || 9,
    empresa_facturadora: p.empresa_emisora || 'Grúas San Pablo',
    rut_emisor: rutMap[p.empresa_emisora] || '52.004.162-1',
    factura_numero: '',
    fecha_facturacion: new Date().toISOString().split('T')[0],
    fecha_vencimiento: '',
    monto_exento: 0,
    monto_facturado: saldoSugerido,
    monto_iva: ivaSugerido,
    monto_total: saldoSugerido + ivaSugerido,
    numero_oc_referenciada: p.numero_oc || '',
    reports_referenciados: [],
    ots_referenciadas: [],
    modalidad_facturacion: 'CIERRE_TOTAL',
    motivo_compensacion: '',
    archivo_url: null,
    nombre_archivo: null
  };
}

function resolverUrlArchivo(url) {
  if (!url) return '#';
  if (url.startsWith('http')) return url;
  let resolvedUrl = url;
  if (resolvedUrl.startsWith('/uploads/dte_facturas/')) {
    resolvedUrl = `/api/operaciones/edp/dte-pdf/${resolvedUrl.split('/').pop()}`;
  }
  const base = (api.defaults.baseURL || '').replace(/\/api\/?$/, '');
  return `${base}${resolvedUrl.startsWith('/') ? resolvedUrl : '/' + resolvedUrl}`;
}

function onCambioEmpresaManual() {
  const empMap = {
    'Grúas San Pablo': { id: 9, rut: '52.004.162-1', fmt: 'LAUDUS' },
    'Bestmaq': { id: 7, rut: '76.209.534-3', fmt: 'SII_PORTAL' },
    'Logística del Sur': { id: 8, rut: '76.218.576-8', fmt: 'SII_PORTAL' },
    'Royal Rental': { id: 11, rut: '78.254.535-3', fmt: 'SII_PORTAL' }
  };
  const info = empMap[formSoporte.value.empresa_facturadora];
  if (info) {
    formSoporte.value.id_empresa_emisora = info.id;
    formSoporte.value.rut_emisor = info.rut;
    formSoporte.value.formato_detectado = info.fmt;
  }
}

function onCambioEdpDestinoModal() {
  if (formSoporte.value.reconocido_auto) return;
  const edpSel = edpSeleccionadoModal.value;
  const p = modalDoc.value.proceso;
  const netoSugerido = edpSel
    ? (Number(edpSel.saldo_pendiente_edp) > 0 ? Number(edpSel.saldo_pendiente_edp) : Number(edpSel.monto_neto || 0))
    : (p
        ? (p.saldo_pendiente_facturar > 0
            ? p.saldo_pendiente_facturar
            : (p.monto_edp_referencia || p.monto_devengado_reports || p.monto_comprometido || 0))
        : 0);
  const ivaSugerido = Math.round(netoSugerido * 0.19);
  formSoporte.value.monto_facturado = netoSugerido;
  formSoporte.value.monto_iva = ivaSugerido;
  formSoporte.value.monto_total = netoSugerido + (Number(formSoporte.value.monto_exento) || 0) + ivaSugerido;
}

function recalcularIvaYTotalForm() {
  const neto = Number(formSoporte.value.monto_facturado) || 0;
  const exento = Number(formSoporte.value.monto_exento) || 0;
  const iva = Math.round(neto * 0.19);
  formSoporte.value.monto_iva = iva;
  formSoporte.value.monto_total = neto + exento + iva;
}

async function onSeleccionarPdfFactura(ev) {
  const file = ev.target?.files?.[0];
  if (!file) return;
  reconociendoPdf.value = true;
  try {
    const b64 = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });

    const res = await api.post('/operaciones/edp/parsear-dte-pdf', {
      pdf_base64: b64,
      nombre_archivo: file.name
    });

    if (res.data?.success && res.data.data) {
      const d = res.data.data;
      const p = modalDoc.value.proceso;

      const limpiarRut = r => String(r || '').replace(/[^0-9kK]/g, '').toUpperCase();
      const RUTS_HOLDING_VALIDOS = ['520041621', '762095343', '762185768', '782545353'];

      // Validación R-2 Fail-Closed: Pertenencia al Holding Obligatoria
      const rutEmisor = limpiarRut(d.rut_emisor);
      if (!rutEmisor || !RUTS_HOLDING_VALIDOS.includes(rutEmisor)) {
        alert(`❌ RECHAZO TRIBUTARIO: EMISOR NO PERTENECE AL HOLDING GSP\n\n` +
              `El documento subido indica como emisor: ${d.empresa_facturadora || 'No identificada'} (RUT: ${d.rut_emisor || 'No detectado'}).\n\n` +
              `Por seguridad contable, solo se admiten facturas emitidas por empresas oficiales del holding:\n` +
              `• Grúas San Pablo (52.004.162-1)\n` +
              `• Bestmaq (76.209.534-3)\n` +
              `• Logística del Sur (76.218.576-8)\n` +
              `• Royal Rental (78.254.535-3)\n\n` +
              `Este archivo fue rechazado y no se asociará al servicio.`);
        if (ev.target) ev.target.value = '';
        return;
      }

      // Validación R-1 Fail-Closed: Cliente Mandante Obligatorio (Anti-Descalce)
      const rutDte = limpiarRut(d.cliente_receptor_rut);
      const rutOt = limpiarRut(p.cliente_rut);
      if (!rutDte || !rutOt || rutDte !== rutOt) {
        alert(`❌ RECHAZO CONTABLE: INCONGRUENCIA DE CLIENTE MANDANTE\n\n` +
              `La factura subida (N° ${d.folio_dte || 'S/N'}) fue emitida a:\n` +
              `• Receptor: ${d.cliente_receptor_nombre || 'No identificado'}\n` +
              `• RUT Receptor: ${d.cliente_receptor_rut || 'No detectado'}\n\n` +
              `Sin embargo, este servicio (${p.codi_proyecto}) corresponde a:\n` +
              `• Cliente OT: ${p.cliente_nombre}\n` +
              `• RUT Cliente OT: ${p.cliente_rut || 'Sin RUT en OT'}\n\n` +
              `Por seguridad contable y auditoría tributaria, queda estrictamente bloqueada la asociación de facturas emitidas a clientes ajenos.`);
        if (ev.target) ev.target.value = '';
        return;
      }

      const edpSel = edpSeleccionadoModal.value;
      const saldoActual = edpSel
        ? Number(edpSel.saldo_pendiente_edp || 0)
        : (p ? (p.saldo_pendiente_facturar || p.monto_edp_referencia || p.monto_comprometido || 0) : 0);
      const cubreTotal = d.monto_neto > 0 && d.monto_neto >= (saldoActual * 0.95);

      formSoporte.value = {
        ...formSoporte.value,
        reconocido_auto: true,
        formato_detectado: d.formato_detectado || 'LAUDUS',
        id_empresa_emisora: d.id_empresa_emisora || 9,
        empresa_facturadora: d.empresa_facturadora || 'Grúas San Pablo',
        rut_emisor: d.rut_emisor || '52.004.162-1',
        cliente_receptor_rut: d.cliente_receptor_rut || '',
        cliente_receptor_nombre: d.cliente_receptor_nombre || '',
        factura_numero: d.folio_dte || '',
        fecha_facturacion: d.fecha_emision || formSoporte.value.fecha_facturacion,
        fecha_vencimiento: d.fecha_vencimiento || '',
        monto_exento: Number(d.monto_exento) || 0,
        monto_facturado: Number(d.monto_neto) || 0,
        monto_iva: Number(d.monto_iva) || 0,
        monto_total: Number(d.monto_total) || 0,
        numero_oc_referenciada: d.numero_oc_principal || formSoporte.value.numero_oc_referenciada || '',
        reports_referenciados: d.reports_referenciados || [],
        ots_referenciadas: d.ots_referenciadas || [],
        modalidad_facturacion: cubreTotal ? 'CIERRE_TOTAL' : 'PARCIAL_CUOTA',
        archivo_url: d.archivo_url || null,
        nombre_archivo: d.nombre_archivo || file.name
      };
    }
  } catch (err) {
    console.error('[PerspectivaContabilidad] Error al analizar PDF de factura:', err);
  } finally {
    reconociendoPdf.value = false;
    if (ev.target) ev.target.value = '';
  }
}

function abrirPdfOficialCotizacion(p) {
  const base = (api.defaults.baseURL || '').replace(/\/api\/?$/, '');
  const id = p.id_proyecto || p.id;
  window.open(`${base}/api/operaciones/edp/proyecto/${id}/cotizacion-pdf`, '_blank');
}

function abrirPdfOficialEdp(p) {
  const base = (api.defaults.baseURL || '').replace(/\/api\/?$/, '');
  const id = p.id_proyecto || p.id;
  const token = typeof localStorage !== 'undefined' ? encodeURIComponent(localStorage.getItem('token') || '') : '';
  window.open(`${base}/api/operaciones/edp/proyecto/${id}/pdf${token ? `?token=${token}` : ''}`, '_blank');
}

function abrirPdfEdpIndividual(idEdp) {
  if (!idEdp) return;
  const base = (api.defaults.baseURL || '').replace(/\/api\/?$/, '');
  const token = typeof localStorage !== 'undefined' ? encodeURIComponent(localStorage.getItem('token') || '') : '';
  window.open(`${base}/api/operaciones/edp/${idEdp}/pdf${token ? `?token=${token}` : ''}`, '_blank');
}

function abrirArchivoUrlNuevaPestana(url) {
  if (!url) return;
  window.open(resolverUrlArchivo(url), '_blank');
}

function abrirPdfOficialIts(p) {
  const base = (api.defaults.baseURL || '').replace(/\/api\/?$/, '');
  const id = p.id_proyecto || p.id;
  window.open(`${base}/api/operaciones/its/preview-pdf/${id}`, '_blank');
}

function abrirPdfReportIndividual(idReporte) {
  const base = (api.defaults.baseURL || '').replace(/\/api\/?$/, '');
  window.open(`${base}/api/operaciones/report/${idReporte}/pdf`, '_blank');
}

function abrirPdfOC(p) {
  const rawUrl = typeof p.oc_archivo === 'string' ? p.oc_archivo : p.oc_archivo?.url;
  if (rawUrl) {
    window.open(resolverUrlArchivo(rawUrl), '_blank');
  } else {
    alert(`La Orden de Compra N° ${p.numero_oc || ''} no cuenta con archivo PDF adjunto registrado.`);
  }
}

async function onSeleccionarPdfOc(ev) {
  const file = ev.target?.files?.[0];
  if (!file || !modalDoc.value.proceso) return;
  reconociendoOcPdf.value = true;
  try {
    const b64 = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });

    const p = modalDoc.value.proceso;
    const res = await api.post('/operaciones/edp/parsear-oc-pdf', {
      pdf_base64: b64,
      nombre_archivo: file.name,
      id_proyecto: p.id_proyecto
    });

    if (res.data?.success && res.data.data) {
      const d = res.data.data;
      if (!formSoporte.value.numero_oc.trim() && d.numero_oc) {
        formSoporte.value.numero_oc = d.numero_oc;
      }
      if (d.fecha_emision) {
        formSoporte.value.fecha_oc = d.fecha_emision;
      }
      if (Number(d.monto_neto) > 0) {
        formSoporte.value.monto_oc = Number(d.monto_neto);
      }
      formSoporte.value.oc_archivo_url = d.archivo_url || formSoporte.value.oc_archivo_url || null;
      formSoporte.value.oc_nombre_archivo = d.nombre_archivo || file.name;
      formSoporte.value.oc_rut_emisor = d.rut_emisor_oc || null;
      formSoporte.value.oc_rut_discrepante = Boolean(d.rut_discrepante);
      formSoporte.value.oc_alerta_rut = d.detalle_alerta_rut || null;
    }
  } catch (err) {
    console.error('[PerspectivaContabilidad] Error al analizar PDF de OC:', err);
  } finally {
    reconociendoOcPdf.value = false;
    if (ev.target) ev.target.value = '';
  }
}

function abrirPdfFacturaDirecto(p) {
  const dtes = p.facturas_dte || [];
  const dteConArchivo = [...dtes].reverse().find(d => d.archivo_url);
  if (dteConArchivo && dteConArchivo.archivo_url) {
    window.open(resolverUrlArchivo(dteConArchivo.archivo_url), '_blank');
    return;
  }
  if (p.archivo_factura_url) {
    window.open(resolverUrlArchivo(p.archivo_factura_url), '_blank');
    return;
  }
  // Si no cuenta con archivo físico directo, abrir modal como fallback de revisión
  abrirModalDoc('DTE', p);
}

async function guardarOcCliente() {
  if (!modalDoc.value.proceso || !formSoporte.value.numero_oc.trim()) return;
  guardandoSoporte.value = true;
  try {
    const p = modalDoc.value.proceso;
    const ocUrl = formSoporte.value.oc_archivo_url || undefined;
    await api.post(`/operaciones/edp/proyecto/${p.id_proyecto}/soporte-documental`, {
      oc: {
        numero_oc: formSoporte.value.numero_oc.trim(),
        fecha_emision: formSoporte.value.fecha_oc,
        monto_neto: Number(formSoporte.value.monto_oc) || p.monto_comprometido,
        archivo_url: ocUrl,
        archivo: ocUrl
          ? { url: ocUrl, nombre: formSoporte.value.oc_nombre_archivo || `OC_${formSoporte.value.numero_oc.trim()}.pdf` }
          : undefined,
        rut_emisor_oc: formSoporte.value.oc_rut_emisor || undefined,
        rut_discrepante: Boolean(formSoporte.value.oc_rut_discrepante),
        detalle_alerta_rut: formSoporte.value.oc_alerta_rut || undefined
      }
    });
    modalDoc.value.visible = false;
    await cargarDatos();
    emit('notificar', `OC #${formSoporte.value.numero_oc} registrada y enviada con constancia a Contabilidad.`);
  } catch (err) {
    console.error('[PerspectivaContabilidad] Error guardando OC:', err);
  } finally {
    guardandoSoporte.value = false;
  }
}

async function guardarFacturaDte() {
  if (!modalDoc.value.proceso) return;
  const esServicioInterno = formSoporte.value.modalidad_facturacion === 'SERVICIO_INTERNO';
  if (!esServicioInterno && !String(formSoporte.value.factura_numero).trim()) return;
  if (esServicioInterno && (!formSoporte.value.motivo_compensacion || formSoporte.value.motivo_compensacion.trim().length < 5)) {
    alert('Por favor ingrese el motivo de la compensación interna (mínimo 5 caracteres).');
    return;
  }
  guardandoSoporte.value = true;
  try {
    const p = modalDoc.value.proceso;
    const neto = Number(formSoporte.value.monto_facturado) || 0;
    const exento = Number(formSoporte.value.monto_exento) || 0;
    const iva = Number(formSoporte.value.monto_iva) || Math.round(neto * 0.19);
    const total = Number(formSoporte.value.monto_total) || (neto + exento + iva);
    const esCierre = formSoporte.value.modalidad_facturacion === 'CIERRE_TOTAL' || esServicioInterno;

    const idEdpTarget = formSoporte.value.id_edp ? Number(formSoporte.value.id_edp) : undefined;
    const payload = {
      id_proyecto: p.id_proyecto,
      id_edp: idEdpTarget,
      id_user: currentUserConta.value?.id_user ? Number(currentUserConta.value.id_user) : undefined,
      declarar_facturado: esCierre,
      modalidad_facturacion: formSoporte.value.modalidad_facturacion,
      motivo_compensacion: formSoporte.value.motivo_compensacion || null
    };

    if (!esServicioInterno) {
      payload.factura = {
        folio_dte: String(formSoporte.value.factura_numero).trim(),
        factura_numero: String(formSoporte.value.factura_numero).trim(),
        formato_detectado: formSoporte.value.formato_detectado,
        id_empresa_emisora: formSoporte.value.id_empresa_emisora,
        empresa_facturadora: formSoporte.value.empresa_facturadora,
        rut_emisor: formSoporte.value.rut_emisor,
        cliente_receptor_rut: formSoporte.value.cliente_receptor_rut || '',
        cliente_receptor_nombre: formSoporte.value.cliente_receptor_nombre || '',
        fecha_emision: formSoporte.value.fecha_facturacion,
        fecha_facturacion: formSoporte.value.fecha_facturacion,
        fecha_vencimiento: formSoporte.value.fecha_vencimiento || null,
        monto_exento: exento,
        monto_neto: neto,
        monto_iva: iva,
        monto_total: total,
        monto_bruto: total,
        numero_oc_referenciada: formSoporte.value.numero_oc_referenciada || null,
        reports_referenciados: formSoporte.value.reports_referenciados || [],
        ots_referenciadas: formSoporte.value.ots_referenciadas || [],
        modalidad_facturacion: formSoporte.value.modalidad_facturacion,
        archivo_url: formSoporte.value.archivo_url || null,
        nombre_archivo: formSoporte.value.nombre_archivo || null
      };

      if (formSoporte.value.numero_oc_referenciada && !p.tiene_oc) {
        payload.oc = {
          numero_oc: String(formSoporte.value.numero_oc_referenciada).trim(),
          fecha_emision: formSoporte.value.fecha_facturacion,
          monto_neto: neto
        };
      }
    }

    await api.post(`/operaciones/edp/proyecto/${p.id_proyecto}/soporte-documental`, payload);
    await cargarDatos();
    const actualizado = procesosRaw.value.find(x => x.id_proyecto === p.id_proyecto);
    const edpGuardado = idEdpTarget
      ? (actualizado?.estados_pago_lista || []).find(e => Number(e.id_edp) === Number(idEdpTarget))
      : (actualizado?.estados_pago_lista || [])[0] || null;
    const saldoEdpRestante = edpGuardado ? Number(edpGuardado.saldo_pendiente_edp || 0) : Number(actualizado?.saldo_pendiente_facturar || 0);

    if (actualizado && saldoEdpRestante > 0 && !esCierre) {
      abrirModalDoc('DTE', actualizado, edpGuardado || null);
    } else {
      modalDoc.value.visible = false;
    }

    if (esServicioInterno) {
      emit('notificar', `Servicio #${p.codi_proyecto || p.id_proyecto} compensado y cerrado como Servicio Interno ($0 saldo).`);
    } else if (edpGuardado?.aprobado_contabilidad || edpGuardado?.firma_2_contabilidad) {
      emit('notificar', `✅ Factura DTE #${payload.factura.folio_dte} cargada. Al contar ya con Aprobación FES de Contabilidad, el EDP quedó Facturado Conforme.`);
    } else {
      emit('notificar', `🧾 Factura DTE #${payload.factura.folio_dte} (${payload.factura.empresa_facturadora}) cargada correctamente. Queda pendiente la Aprobación Formal FES de Contabilidad (Maritza Seguel).`);
    }
  } catch (err) {
    console.error('[PerspectivaContabilidad] Error guardando DTE:', err);
    alert('Error al guardar: ' + (err.response?.data?.message || err.message));
  } finally {
    guardandoSoporte.value = false;
  }
}

async function eliminarFacturaDte(dte) {
  if (!modalDoc.value.proceso) return;
  const p = modalDoc.value.proceso;
  try {
    await api.delete(`/operaciones/edp/proyecto/${p.id_proyecto}/dte/${dte.id_dte || dte.folio_dte}`);
    await cargarDatos();
    const actualizado = procesosRaw.value.find(x => x.id_proyecto === p.id_proyecto);
    if (actualizado) {
      modalDoc.value.proceso = actualizado;
    }
  } catch (err) {
    console.error('[PerspectivaContabilidad] Error eliminando DTE:', err);
  }
}

function exportarExcelActivo() {
  const wb = XLSX.utils.book_new();
  const fechaStr = new Date().toISOString().split('T')[0];

  if (submenuActivo.value === 'procesos') {
    const rows = procesosFiltradosTabla.value.map(p => ({
      'Código OT': p.codi_proyecto,
      'Empresa Holding': p.empresa_emisora,
      'Cliente': p.cliente_nombre,
      'RUT Cliente': p.cliente_rut,
      'Ejecutivo Comercial': p.vendedor_nombre || 'Sin Asignar',
      'Obra / Faena': p.obra_nombre,
      'Fecha Inicio': p.fecha_inicio || '',
      '1. Comprometido Neto ($)': p.monto_comprometido,
      'N° OC Cliente': p.numero_oc || (p.requiere_oc_hes ? 'PENDIENTE OC' : 'EXENTA'),
      '2. Devengado Reports ($)': p.monto_devengado_reports,
      'Reports Validados': `${p.reports_validados}/${p.total_reports}`,
      'Horas Facturables': p.horas_facturables,
      '3. Cerrado ITS Neto ($)': p.monto_its_neto,
      'Costos Operacionales ITS ($)': p.monto_its_costos,
      'Folio ITS': p.folio_its || '',
      '4. Emitido EDP Neto ($)': p.monto_edp_neto,
      'Cant. EDPs': (p.estados_pago_lista || []).length,
      'Folios EDPs': (p.estados_pago_lista || []).map(e => e.numero_edp).filter(Boolean).join(', '),
      'Firmas Electrónicas FE': `${contarFirmasEdp(p)}/2`,
      '5. Facturado DTE Neto ($)': p.monto_facturado_neto,
      'Folio DTE SII': p.factura_numero || '',
      'Saldo por Facturar ($)': p.saldo_pendiente_facturar,
      'Desviación vs Cotizado ($)': p.variacion_edp_vs_cotizado || 0,
      'Estado Contable': p.semaforo_label
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    XLSX.utils.book_append_sheet(wb, ws, 'Avance_Procesos');

    const rowsEdps = [];
    for (const p of procesosFiltradosTabla.value) {
      for (const edp of (p.estados_pago_lista || [])) {
        const foliosDte = (edp.facturas_dte || []).map(d => d.folio_dte).filter(Boolean).join(', ') || edp.folio_factura_erp || '';
        rowsEdps.push({
          'Código OT': p.codi_proyecto,
          'Cliente': p.cliente_nombre,
          'Folio EDP': edp.numero_edp,
          'Modalidad': etiquetaModalidadEdp(edp.tipo_emision),
          'Estado EDP': edp.estado_edp,
          'Inicio Corte': edp.fecha_corte_inicio || '',
          'Fin Corte': edp.fecha_corte_fin || '',
          'Reports': edp.total_reportes_agrupados || 0,
          '1° Firma Ctl': (edp.firma_1_analista || edp.visado_hito_1) ? 'SÍ' : 'NO',
          '2° Firma Conta': edp.firma_2_contabilidad ? 'SÍ' : 'NO',
          'Monto Neto EDP ($)': Number(edp.monto_neto || 0),
          'Facturado EDP ($)': Number(edp.monto_facturado_edp || 0),
          'Saldo Pendiente EDP ($)': Number(edp.saldo_pendiente_edp || 0),
          'Folios DTE': foliosDte
        });
      }
    }
    const wsEdps = XLSX.utils.json_to_sheet(
      rowsEdps.length > 0 ? rowsEdps : [{ 'Detalle': 'Sin EDPs emitidos para los filtros actuales' }]
    );
    XLSX.utils.book_append_sheet(wb, wsEdps, 'Detalle_EDPs_y_DTEs');

    XLSX.writeFile(wb, `GSP_Contabilidad_Procesos_${fechaStr}.xlsx`);
  } else if (submenuActivo.value === 'operadores') {
    // Hoja1: Formato exacto Horas Operadores.xlsx + Tipo Línea + Horas Máquina/Flete + Report Validado [SÍ / NO]
    const rowsHoja1 = jornadasPersonalFiltradas.value.map(d => ({
      'Orden': d.orden || d.codi_proyecto,
      'Fecha': d.fecha,
      'Trabajador': d.trabajador,
      'Rol': d.rol,
      'Tipo Linea': d.tipo_linea_label || (d.tipo_linea === 'HORA_FLETE' ? 'Hora Flete' : (d.tipo_linea === 'FIJO_RIGGER' ? 'Fijo / Rigger' : 'Hora Máquina')),
      'Vehiculo': d.vehiculo,
      'Patente': d.patente || d.equipo_patente,
      'Valor Hrs Operador': d.valor_hora_operador,
      'Nombre CLiente': d.cliente_nombre,
      'Report': d.report_nro || d.id_reporte,
      'Folio Físico': d.folio_fisico || '',
      'Valor Hora Servcio': d.valor_hora_servicio,
      'Horas Maquina': Number(d.horas_maq_reales ?? d.horas_maq ?? 0),
      'Horas Flete': Number(d.horas_flete || 0),
      'Horas': Number(d.horas || d.horas_totales || 0),
      'Horas Viático': d.horas_viatico_str || (d.horas_viatico !== undefined ? d.horas_viatico : ''),
      'Valor Viático': d.valor_viatico || d.viatico_estimado_clp || 0,
      'Total Servicio': d.total_servicio,
      'Total Operador': d.total_operador,
      'Factura Nro': d.factura_nro || '',
      'Report Validado': (d.report_validado ?? d.its_validado) ? 'SÍ' : 'NO'
    }));
    const rowsRes = trabajadoresFiltrados.value.map(t => ({
      'Trabajador': t.nombre_completo,
      'RUT': t.rut,
      'Rol': t.rol,
      'Empresa': t.empresa_holding,
      'OTs Atendidas': t.ots_count,
      'Días Trabajados': t.dias_trabajados,
      'Valor Hora Operador Ref ($)': t.valor_hora_operador_ref,
      'Horas Normales': t.horas_normales,
      'Horas Sobretiempo': t.horas_sobretiempo,
      'Horas Maquina': Number(t.horas_maquina ?? t.horas_maq_totales ?? 0),
      'Horas Flete': Number(t.horas_flete ?? 0),
      'Horas Totales': Number(t.horas_totales || 0),
      'Total Servicio ($)': t.total_servicio_clp,
      'Total Operador ($)': t.total_operador_clp,
      'Viáticos ($)': t.viaticos_clp,
      'Report Validado': t.report_validado_label || t.its_validado_label || 'NO'
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rowsHoja1), 'Hoja1');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rowsRes), 'Consolidado_Personal');
    XLSX.writeFile(wb, `Horas_Operadores_${fechaStr}.xlsx`);
  } else if (submenuActivo.value === 'equipos') {
    const rowsEq = equiposFiltrados.value.map(eq => ({
      'Patente': eq.patente,
      'Equipo / Modelo': eq.nombre_equipo,
      'Tipo': eq.tipo_equipo,
      'Empresa Holding': eq.empresa_holding,
      'OTs Atendidas': eq.ots_atendidas,
      'Días Operados': eq.dias_operados,
      'Horas Facturables': eq.horas_facturables,
      '1. Comprometido ($)': eq.venta_comprometida_neto,
      '2. Devengado ($)': eq.venta_devengada_neto,
      '4. Emitido EDP ($)': eq.venta_edp_neto,
      '5. Facturado DTE ($)': eq.venta_facturada_neto,
      'Costos Directos ITS ($)': eq.costos_directos_its,
      'Margen Contribución ($)': eq.margen_contribucion_clp,
      'Margen (%)': eq.margen_contribucion_pct
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rowsEq), 'Ventas_Por_Equipo');
    XLSX.writeFile(wb, `GSP_Reporte_Ventas_Por_Grua_Equipo_${fechaStr}.xlsx`);
  } else if (submenuActivo.value === 'combustible') {
    // Hoja2 y sistema homologados con Combustible Enero 2026.xlsx
    const rowsHoja2 = resumenCombustibleFiltrado.value.map(v => ({
      'Tipo Vehiculo': v.tipo_vehiculo,
      'Patente': v.patente,
      'Suma de Litros': v.suma_litros,
      'Suma de Total $': v.suma_total_clp
    }));
    const rowsSistema = cargasCombustibleFiltradas.value.map(c => ({
      'Fecha': c.fecha,
      'Guia': c.guia,
      'Llenado Con': c.llenado_con,
      'Litros': c.litros,
      'Precio': c.precio,
      'Hrs. Inicial': c.hrs_inicial,
      'Hrs. Final': c.hrs_final,
      'Total Horas.': c.total_horas,
      'Km. Inicial': c.km_inicial,
      'Km. Final': c.km_final,
      'Total Km': c.total_km,
      'Hrs G Inicial': c.hrs_g_inicial,
      'Hrs G Final': c.hrs_g_final,
      'Total Hrs G': c.total_hrs_g,
      'Total $': c.total_clp,
      'Rendi Km.': c.rendi_km,
      'Rendi Hrs.': c.rendi_hrs,
      'Rendi Hrs G.': c.rendi_hrs_g,
      'Patente': c.patente,
      'Tipo Vehiculo': c.tipo_vehiculo,
      'Modelo': c.modelo,
      'Marca': c.marca,
      'Año': c.anio,
      'Operador': c.operador,
      'Nro Interno': c.nro_interno,
      'Sucursal': c.sucursal,
      'Fecha y hora Ingreso Sistema': c.fecha_ingreso,
      'Rut Empresa': c.rut_empresa
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rowsHoja2), 'Hoja2');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rowsSistema), 'sistema');
    XLSX.writeFile(wb, `Combustible_${fechaStr}.xlsx`);
  } else if (submenuActivo.value === 'bodega') {
    // Hoja2 y Sistema homologados con Salidas bodega enero - marzo 2026.xlsx
    const rowsHoja2 = resumenBodegaRaw.value.map(c => ({
      'Cuenta Contable': c.cuenta_contable,
      'ENERO': c.enero,
      'FEBRERO': c.febrero,
      'MARZO': c.marzo,
      'OTROS MESES': c.otros_meses,
      'Total general': c.total_general
    }));
    const rowsSistema = salidasBodegaFiltradas.value.map(s => ({
      'CODIGO': s.codigo,
      'PRODUCTO': s.producto,
      'FECHA': s.fecha,
      'MES': s.mes,
      'DETALLE': s.detalle,
      'NRO DCTO': s.nro_dcto,
      'CANTIDAD': s.cantidad,
      'PRECIO UNITARIO': s.precio_unitario,
      'TOTAL': s.total,
      'CENTRO DE COSTO': s.centro_costo,
      'EMPRESA': s.empresa,
      'CUENTA CONTABLE': s.cuenta_contable,
      'RETIRA': s.retira
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rowsHoja2), 'Hoja2');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rowsSistema), 'Sistema');
    XLSX.writeFile(wb, `Salidas_bodega_${fechaStr}.xlsx`);
  } else if (submenuActivo.value === 'rh') {
    const rowsRh = anexosRhFiltrados.value.map(a => ({
      'Folio Anexo': a.folio_anexo,
      'Fecha Emisión': a.fecha_emision,
      'Vigencia Hasta': a.fecha_hasta,
      'Ciudad': a.ciudad_emision,
      'Empresa Empleadora': a.empresa_empleadora_nombre,
      'Razón Social Empleador': a.empresa_empleadora_razon_social,
      'RUT Empleador': a.empresa_empleadora_rut,
      'Nombre Trabajador': a.trabajador_nombre,
      'RUT Trabajador': a.trabajador_rut,
      'Cargo en Obra': a.trabajador_cargo,
      'Proyecto / Obra': a.proyecto_obra,
      'Empresa Cliente': a.empresa_cliente,
      'RUT Cliente': a.rut_cliente,
      'Ubicación Obra': a.ubicacion_obra
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rowsRh), 'Anexos_Contrato_RH');
    XLSX.writeFile(wb, `Anexos_Contrato_RH_${fechaStr}.xlsx`);
  }
}

function exportarPlanillaServicios() {
  const wb = XLSX.utils.book_new();
  const fechaStr = new Date().toISOString().split('T')[0];
  const fDesde = fechaDesdePersonal.value;
  const fHasta = fechaHastaPersonal.value;
  const mesActivo = mesFiltroActivo.value;

  const cumpleFiltroPeriodo = (row) => {
    const fecha = row?.fecha || '';
    if (fDesde || fHasta) {
      if (fDesde && fecha && fecha < fDesde) return false;
      if (fHasta && fecha && fecha > fHasta) return false;
      return true;
    }
    if (mesActivo && mesActivo !== 'ALL_6M') {
      if (!fecha) return false;
      return extraerMesKey(fecha) === mesActivo;
    }
    return true;
  };

  const viaticosRaw = serviciosSabanaRaw.value?.hoja_viaticos || [];
  const serviciosRaw = serviciosSabanaRaw.value?.hoja_servicios || [];

  const rowsViaticos = viaticosRaw
    .filter(cumpleFiltroPeriodo)
    .map(v => ({
      'chofer': v.chofer,
      'nombreclie': v.nombreclie,
      'orden': v.orden,
      'fecha': v.fecha,
      'Horas reales': v.horas_reales,
      'Horas Viático': v.horas_viatico !== undefined ? v.horas_viatico : v.horas_reales,
      'Valor Viático': v.valor_viatico,
      'Valor': v.valor_viatico,
      'rigger': v.rigger || ''
    }));

  const COLS_SERVICIOS_43 = [
    'fecha', 'orden', 'nombreclie', 'chofer', 'horasalida', 'kmsalida', 'horosalida', 'nivelcsali',
    'horallegad', 'kmllegad', 'horollegad', 'horatermi', 'kmtermi', 'horotermi', 'horallegap',
    'kmllegap', 'horollegap', 'Horas reales', 'Horas Viático', 'Valor Viático', 'Valor', 'usuario', 'fechacrea', 'tipo', 'vehiculo',
    'patente', 'valorhorao', 'accesorio', 'daccesorio', 'rigger', 'reports', 'folio_fisico', 'inicial', 'final',
    'horas', 'valorhora', 'kminicial', 'kmfinal', 'kilometros', 'valortrasl', 'totahxv',
    'facturado', 'vxkm', 'valorhorae', 'horaextras', 'esta'
  ];

  const rowsServicios = serviciosRaw
    .filter(cumpleFiltroPeriodo)
    .map(r => {
      const obj = {};
      for (const col of COLS_SERVICIOS_43) {
        obj[col] = r[col] !== undefined ? r[col] : '';
      }
      return obj;
    });

  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(rowsViaticos, {
      header: ['chofer', 'nombreclie', 'orden', 'fecha', 'Horas reales', 'Horas Viático', 'Valor Viático', 'Valor', 'rigger']
    }),
    'Hoja1'
  );
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(rowsServicios, { header: COLS_SERVICIOS_43 }),
    'SERVICIOS 102026'
  );
  XLSX.writeFile(wb, `SERVICIOS_${fechaStr}.xlsx`);
}

function formatearFechaLegible(fechaStr) {
  if (!fechaStr) return '';
  const s = String(fechaStr).trim();
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  return s;
}

function limpiarNombrePestanaExcel(nombre, usados) {
  let clean = String(nombre || 'Trabajador')
    .replace(/[\\/?*\[\]:]/g, '')
    .trim()
    .slice(0, 28);
  if (!clean) clean = 'Trabajador';
  let finalName = clean;
  let counter = 1;
  while (usados.has(finalName.toLowerCase())) {
    const sufijo = `_${counter}`;
    finalName = `${clean.slice(0, 28 - sufijo.length)}${sufijo}`;
    counter++;
  }
  usados.add(finalName.toLowerCase());
  return finalName;
}

// REQ-1194: Exportación Excel Exacta "Formato Revisión Omar / Cierre RRHH"
// Clona 1:1 la estructura de Contabilidad/reportes contabilidad/Horas Operadores.xlsx
// Hoja 1: Consolidado_RRHH + 1 Hoja Individual por cada Trabajador con fórmulas dinámicas y resumen agrupado
async function exportarExcelFormatoOmarRRHH() {
  try {
    const ExcelJSModule = await import('exceljs');
    const ExcelJS = ExcelJSModule.default || ExcelJSModule;
    const wb = new ExcelJS.Workbook();
    wb.creator = 'LeanGlobal GSP';
    wb.created = new Date();

    const FONT_TITLE = { name: 'Calibri', size: 12, bold: true, color: { argb: 'FFFFFFFF' } };
    const FONT_HEADER = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    const FONT_DATA = { name: 'Calibri', size: 10, color: { argb: 'FF0F172A' } };
    const FONT_BOLD = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF0F172A' } };
    const FILL_TITLE = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
    const FILL_HEADER = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
    const FILL_SUBHEADER = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF334155' } };
    const FILL_TOTAL = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
    const FILL_HIGHLIGHT = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF3C7' } };
    const FILL_ZEBRA = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
    const BORDER_THIN = {
      top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      right: { style: 'thin', color: { argb: 'FFCBD5E1' } }
    };
    const BORDER_TOTAL = {
      top: { style: 'medium', color: { argb: 'FF334155' } },
      left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      bottom: { style: 'double', color: { argb: 'FF0F172A' } },
      right: { style: 'thin', color: { argb: 'FFCBD5E1' } }
    };
    const FMT_CLP = '$ #,##0';
    const FMT_HRS = '#,##0.0';
    const FMT_INT = '#,##0';
    const escFormulaStr = (s) => String(s ?? '').replace(/"/g, '""');
    const safeSheetRef = (name) => `'${String(name).replace(/'/g, "''")}'`;

    let rangoNombre = 'Completo';
    if (fechaDesdePersonal.value && fechaHastaPersonal.value) {
      rangoNombre = `${fechaDesdePersonal.value}_a_${fechaHastaPersonal.value}`;
    } else if (fechaDesdePersonal.value) {
      rangoNombre = `desde_${fechaDesdePersonal.value}`;
    } else if (fechaHastaPersonal.value) {
      rangoNombre = `hasta_${fechaHastaPersonal.value}`;
    } else {
      rangoNombre = new Date().toISOString().slice(0, 10);
    }

    // 1. Crear primero la pestaña Consolidado_RRHH (se puebla al final con enlaces inter-hoja)
    const wsConsolidado = wb.addWorksheet('Consolidado_RRHH');

    // 2. Agrupar jornadas filtradas por identidad canónica del trabajador (id_user -> RUT -> nombre normalizado)
    const jornadasPorTrabajador = new Map();
    const nombreDisplayPorKey = new Map();
    for (const d of jornadasPersonalFiltradas.value) {
      const wKey = getWorkerIdentityKey(d);
      const nombreNorm = String(d.trabajador || 'TRABAJADOR').trim().replace(/\s+/g, ' ');
      if (!jornadasPorTrabajador.has(wKey)) {
        jornadasPorTrabajador.set(wKey, []);
        nombreDisplayPorKey.set(wKey, nombreNorm);
      } else if (nombreNorm.length > (nombreDisplayPorKey.get(wKey) || '').length) {
        nombreDisplayPorKey.set(wKey, nombreNorm);
      }
      jornadasPorTrabajador.get(wKey).push(d);
    }

    const trabajadorKeysOrdenadas = Array.from(jornadasPorTrabajador.keys()).sort((a, b) =>
      (nombreDisplayPorKey.get(a) || '').localeCompare(nombreDisplayPorKey.get(b) || '')
    );
    const pestanasUsadas = new Set(['consolidado_rrhh']);
    const metaPorTrabajador = new Map();

    // 3. Una hoja individual por cada trabajador (identidad única)
    for (const wKey of trabajadorKeysOrdenadas) {
      const nombreTrabajador = nombreDisplayPorKey.get(wKey) || 'TRABAJADOR';
      const jornadasTrabajador = jornadasPorTrabajador.get(wKey).slice().sort((a, b) => {
        const fA = String(a.fecha || '');
        const fB = String(b.fecha || '');
        if (fA !== fB) return fA.localeCompare(fB);
        const oA = String(a.orden || a.codi_proyecto || '');
        const oB = String(b.orden || b.codi_proyecto || '');
        return oA.localeCompare(oB);
      });

      const sheetName = limpiarNombrePestanaExcel(nombreTrabajador, pestanasUsadas);
      const ws = wb.addWorksheet(sheetName);

      // Fila 1: Título A1:Q1
      ws.mergeCells('A1:Q1');
      const titleCell = ws.getCell('A1');
      titleCell.value = nombreTrabajador.toUpperCase();
      titleCell.font = FONT_TITLE;
      titleCell.fill = FILL_TITLE;
      titleCell.alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };
      ws.getRow(1).height = 24;

      // Fila 2: En blanco
      ws.getRow(2).height = 8;

      // Fila 3: Encabezados exactos A..Q
      const headersTrab = [
        'Orden',
        'Fecha',
        'Vehiculo',
        'Patente',
        'Valor Hrs Operador',
        'Nombre Cliente',
        'Report',
        'Valor Hora Servicio',
        'Horas',
        'Horas Maq',
        'Total Servicio',
        'Total Operador',
        'Factura Nro',
        'Validado Yiara',
        'Hrs Dobles / Ajuste',
        'Obs. Revisión',
        'Folio Físico'
      ];
      const headerRow = ws.getRow(3);
      headerRow.values = headersTrab;
      headerRow.height = 26;
      for (let c = 1; c <= 17; c++) {
        const cell = headerRow.getCell(c);
        cell.font = FONT_HEADER;
        cell.fill = FILL_HEADER;
        cell.border = BORDER_THIN;
        cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      }

      // Filas 4 .. N: Detalle cronológico
      let sumHoras = 0;
      let sumHorasMaq = 0;
      let sumHorasDobles = 0;
      let sumTotalServ = 0;
      let sumTotalOp = 0;
      const startDataRow = 4;

      for (let i = 0; i < jornadasTrabajador.length; i++) {
        const d = jornadasTrabajador[i];
        const excelRow = startDataRow + i;
        const valHoraOp = Number(d.valor_hora_operador || 0);
        const horas = Number(d.horas || d.horas_totales || 0);
        const horasMaq = Number(d.horas_maq_reales ?? d.horas_maq ?? 0);
        const horasDobles = Math.max(0, Number(d.horas_dobles || 0));
        const totServ = Number(d.total_servicio || 0);
        const totOp = Number(d.total_operador || 0);

        sumHoras += horas;
        sumHorasMaq += horasMaq;
        sumHorasDobles += horasDobles;
        sumTotalServ += totServ;
        sumTotalOp += totOp;

        const colLVal = valHoraOp > 0
          ? { formula: `(I${excelRow}+O${excelRow})*E${excelRow}`, result: totOp }
          : totOp;

        const row = ws.getRow(excelRow);
        row.values = [
          d.orden || d.codi_proyecto || '',
          formatearFechaLegible(d.fecha),
          d.vehiculo || 'GRUA',
          d.patente || d.equipo_patente || 'S/P',
          valHoraOp,
          d.cliente_nombre || '',
          d.report_nro || d.id_reporte || '',
          Number(d.valor_hora_servicio || 0),
          horas,
          horasMaq,
          totServ,
          colLVal,
          d.factura_nro || '',
          (d.report_validado ?? d.its_validado) ? 'SÍ' : 'NO',
          horasDobles,
          d.es_madrugada_nocturno
            ? `[MADRUGADA ${d.hora_inicio || '--:--'}-${d.hora_termino || '--:--'}] ${d.obs_rrhh || ''}`.trim()
            : (d.obs_rrhh || ''),
          d.folio_fisico || ''
        ];

        const isEven = i % 2 === 1;
        for (let c = 1; c <= 17; c++) {
          const cell = row.getCell(c);
          cell.font = FONT_DATA;
          cell.border = BORDER_THIN;
          if (isEven) cell.fill = FILL_ZEBRA;
          if (c === 5 || c === 8 || c === 11 || c === 12) {
            cell.numFmt = FMT_CLP;
            cell.alignment = { horizontal: 'right', vertical: 'middle' };
          } else if (c === 9 || c === 10 || c === 15) {
            cell.numFmt = FMT_HRS;
            cell.alignment = { horizontal: 'right', vertical: 'middle' };
          } else if (c === 2 || c === 4 || c === 7 || c === 13 || c === 14 || c === 17) {
            cell.alignment = { horizontal: 'center', vertical: 'middle' };
          } else {
            cell.alignment = { horizontal: 'left', vertical: 'middle', wrapText: c === 6 || c === 16 };
          }
        }
      }

      const lastDataRow = jornadasTrabajador.length > 0 ? (startDataRow + jornadasTrabajador.length - 1) : startDataRow;
      const rowTotales = lastDataRow + 2;

      metaPorTrabajador.set(wKey, {
        sheetName,
        totRow: rowTotales
      });

      // Fila Totales
      const totRow = ws.getRow(rowTotales);
      totRow.height = 22;
      totRow.getCell(8).value = 'Totales';
      totRow.getCell(8).alignment = { horizontal: 'right', vertical: 'middle' };
      totRow.getCell(9).value = { formula: `SUM(I${startDataRow}:I${lastDataRow})`, result: Number(sumHoras.toFixed(1)) };
      totRow.getCell(9).numFmt = FMT_HRS;
      totRow.getCell(9).alignment = { horizontal: 'right', vertical: 'middle' };
      totRow.getCell(10).value = { formula: `SUM(J${startDataRow}:J${lastDataRow})`, result: Number(sumHorasMaq.toFixed(1)) };
      totRow.getCell(10).numFmt = FMT_HRS;
      totRow.getCell(10).alignment = { horizontal: 'right', vertical: 'middle' };
      totRow.getCell(11).value = { formula: `SUM(K${startDataRow}:K${lastDataRow})`, result: sumTotalServ };
      totRow.getCell(11).numFmt = FMT_CLP;
      totRow.getCell(11).alignment = { horizontal: 'right', vertical: 'middle' };
      totRow.getCell(12).value = { formula: `SUM(L${startDataRow}:L${lastDataRow})`, result: sumTotalOp };
      totRow.getCell(12).numFmt = FMT_CLP;
      totRow.getCell(12).alignment = { horizontal: 'right', vertical: 'middle' };
      for (let c = 8; c <= 12; c++) {
        const cell = totRow.getCell(c);
        cell.font = FONT_BOLD;
        cell.fill = FILL_TOTAL;
        cell.border = BORDER_TOTAL;
      }
      totRow.getCell(15).value = { formula: `SUM(O${startDataRow}:O${lastDataRow})`, result: Number(sumHorasDobles.toFixed(1)) };
      totRow.getCell(15).numFmt = FMT_HRS;
      totRow.getCell(15).alignment = { horizontal: 'right', vertical: 'middle' };
      totRow.getCell(15).font = FONT_BOLD;
      totRow.getCell(15).fill = FILL_TOTAL;
      totRow.getCell(15).border = BORDER_TOTAL;

      // Bloque RESUMEN
      const rowResumenTitle = rowTotales + 1;
      ws.mergeCells(`A${rowResumenTitle}:D${rowResumenTitle}`);
      const resTitleCell = ws.getCell(`A${rowResumenTitle}`);
      resTitleCell.value = 'RESUMEN';
      resTitleCell.font = FONT_HEADER;
      resTitleCell.fill = FILL_HEADER;
      resTitleCell.alignment = { horizontal: 'center', vertical: 'middle' };
      resTitleCell.border = BORDER_THIN;
      ws.getRow(rowResumenTitle).height = 20;

      const rowResumenHeader = rowResumenTitle + 1;
      const resHdrRow = ws.getRow(rowResumenHeader);
      resHdrRow.height = 22;
      ['EQUIPO', 'HORAS', 'VALOR HRS OPERADOR', 'TOTAL'].forEach((lbl, idx) => {
        const cell = resHdrRow.getCell(idx + 1);
        cell.value = lbl;
        cell.font = FONT_HEADER;
        cell.fill = FILL_SUBHEADER;
        cell.border = BORDER_THIN;
        cell.alignment = { horizontal: 'center', vertical: 'middle' };
      });

      // Indicadores destacados a la derecha para lectura rápida RRHH (Tessa)
      ws.mergeCells(`G${rowResumenHeader}:H${rowResumenHeader}`);
      const lblTotHrs = ws.getCell(`G${rowResumenHeader}`);
      lblTotHrs.value = 'TOTAL HORAS';
      lblTotHrs.font = FONT_HEADER;
      lblTotHrs.fill = FILL_SUBHEADER;
      lblTotHrs.border = BORDER_THIN;
      lblTotHrs.alignment = { horizontal: 'right', vertical: 'middle' };
      ws.getCell(`H${rowResumenHeader}`).border = BORDER_THIN;

      const valTotHrs = ws.getCell(`I${rowResumenHeader}`);
      valTotHrs.value = { formula: `I${rowTotales}`, result: Number(sumHoras.toFixed(1)) };
      valTotHrs.numFmt = FMT_HRS;
      valTotHrs.font = FONT_BOLD;
      valTotHrs.fill = FILL_HIGHLIGHT;
      valTotHrs.border = BORDER_TOTAL;
      valTotHrs.alignment = { horizontal: 'right', vertical: 'middle' };

      const lblTotClp = ws.getCell(`K${rowResumenHeader}`);
      lblTotClp.value = 'TOTAL';
      lblTotClp.font = FONT_HEADER;
      lblTotClp.fill = FILL_SUBHEADER;
      lblTotClp.border = BORDER_THIN;
      lblTotClp.alignment = { horizontal: 'right', vertical: 'middle' };

      const valTotClp = ws.getCell(`L${rowResumenHeader}`);
      valTotClp.value = { formula: `L${rowTotales}`, result: sumTotalOp };
      valTotClp.numFmt = FMT_CLP;
      valTotClp.font = FONT_BOLD;
      valTotClp.fill = FILL_HIGHLIGHT;
      valTotClp.border = BORDER_TOTAL;
      valTotClp.alignment = { horizontal: 'right', vertical: 'middle' };

      // Agrupación por Patente || Vehiculo (sin filtrar por tarifa E para evitar desfase si RRHH edita un día, ej. hora doble)
      const mapaEquipos = new Map();
      for (const d of jornadasTrabajador) {
        const veh = d.vehiculo || 'GRUA';
        const pat = d.patente || d.equipo_patente || 'S/P';
        const keyEq = `${pat}||${veh}`;
        if (!mapaEquipos.has(keyEq)) {
          mapaEquipos.set(keyEq, {
            patente: pat,
            vehiculo: veh,
            equipoLabel: `${pat} ${veh}`.trim(),
            horas: 0,
            totalOperador: 0
          });
        }
        const entry = mapaEquipos.get(keyEq);
        entry.horas += Number(d.horas || d.horas_totales || 0);
        entry.totalOperador += Number(d.total_operador || 0);
      }

      const startResRow = rowResumenHeader + 1;
      let curResRow = startResRow;
      let totalHorasResumen = 0;
      let totalOperadorResumen = 0;

      for (const eq of mapaEquipos.values()) {
        const h = Number(eq.horas.toFixed(1));
        const subtotal = Math.round(eq.totalOperador);
        const valorHoraEfectivo = h > 0 ? Math.round(subtotal / h) : 0;
        totalHorasResumen += h;
        totalOperadorResumen += subtotal;

        const r = ws.getRow(curResRow);
        r.getCell(1).value = eq.equipoLabel;
        r.getCell(1).alignment = { horizontal: 'left', vertical: 'middle' };
        r.getCell(2).value = {
          formula: `SUMIFS($I$${startDataRow}:$I$${lastDataRow},$D$${startDataRow}:$D$${lastDataRow},"${escFormulaStr(eq.patente)}",$C$${startDataRow}:$C$${lastDataRow},"${escFormulaStr(eq.vehiculo)}")`,
          result: h
        };
        r.getCell(2).numFmt = FMT_HRS;
        r.getCell(2).alignment = { horizontal: 'right', vertical: 'middle' };
        r.getCell(3).value = {
          formula: `IF(B${curResRow}>0,D${curResRow}/B${curResRow},0)`,
          result: valorHoraEfectivo
        };
        r.getCell(3).numFmt = FMT_CLP;
        r.getCell(3).alignment = { horizontal: 'right', vertical: 'middle' };
        r.getCell(4).value = {
          formula: `SUMIFS($L$${startDataRow}:$L$${lastDataRow},$D$${startDataRow}:$D$${lastDataRow},"${escFormulaStr(eq.patente)}",$C$${startDataRow}:$C$${lastDataRow},"${escFormulaStr(eq.vehiculo)}")`,
          result: subtotal
        };
        r.getCell(4).numFmt = FMT_CLP;
        r.getCell(4).alignment = { horizontal: 'right', vertical: 'middle' };
        for (let c = 1; c <= 4; c++) {
          const cell = r.getCell(c);
          cell.font = FONT_DATA;
          cell.border = BORDER_THIN;
        }
        curResRow++;
      }

      const endResRow = curResRow > startResRow ? curResRow - 1 : startResRow;
      const resTotRow = ws.getRow(curResRow);
      resTotRow.height = 22;
      resTotRow.getCell(1).value = 'Total';
      resTotRow.getCell(1).alignment = { horizontal: 'left', vertical: 'middle' };
      resTotRow.getCell(2).value = curResRow > startResRow
        ? { formula: `SUM(B${startResRow}:B${endResRow})`, result: Number(totalHorasResumen.toFixed(1)) }
        : 0;
      resTotRow.getCell(2).numFmt = FMT_HRS;
      resTotRow.getCell(2).alignment = { horizontal: 'right', vertical: 'middle' };
      resTotRow.getCell(3).value = null;
      resTotRow.getCell(4).value = curResRow > startResRow
        ? { formula: `SUM(D${startResRow}:D${endResRow})`, result: totalOperadorResumen }
        : 0;
      resTotRow.getCell(4).numFmt = FMT_CLP;
      resTotRow.getCell(4).alignment = { horizontal: 'right', vertical: 'middle' };
      for (let c = 1; c <= 4; c++) {
        const cell = resTotRow.getCell(c);
        cell.font = FONT_BOLD;
        cell.fill = FILL_TOTAL;
        cell.border = BORDER_TOTAL;
      }

      // Anchos de las 17 columnas A..Q
      const widthsTrab = [16, 12, 18, 14, 18, 30, 14, 18, 11, 12, 16, 16, 14, 15, 20, 26, 14];
      widthsTrab.forEach((w, idx) => { ws.getColumn(idx + 1).width = w; });
      ws.views = [{ state: 'frozen', ySplit: 3 }];
      ws.pageSetup = { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 };
    }

    // 4. Poblar Consolidado_RRHH (Pestaña 1) con enlaces inter-hoja y fila TOTALES
    wsConsolidado.mergeCells('A1:M1');
    const cTitle = wsConsolidado.getCell('A1');
    cTitle.value = `CONSOLIDADO HORAS OPERADORES Y RIGGERS — RRHH (${rangoNombre})`;
    cTitle.font = FONT_TITLE;
    cTitle.fill = FILL_TITLE;
    cTitle.alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };
    wsConsolidado.getRow(1).height = 26;
    wsConsolidado.getRow(2).height = 8;

    const headersCons = [
      'Trabajador',
      'RUT',
      'Rol',
      'Empresa',
      'OTs',
      'Días',
      'Hrs Máquina',
      'Hrs Flete',
      'Hrs Totales',
      'Valor Hora Ref ($)',
      'Total Operador ($)',
      'Viáticos ($)',
      'Estado Validación'
    ];
    const cHdrRow = wsConsolidado.getRow(3);
    cHdrRow.values = headersCons;
    cHdrRow.height = 26;
    for (let c = 1; c <= 13; c++) {
      const cell = cHdrRow.getCell(c);
      cell.font = FONT_HEADER;
      cell.fill = FILL_HEADER;
      cell.border = BORDER_THIN;
      cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    }

    const startConsRow = 4;
    let sumOts = 0, sumDias = 0, sumHrsMaqC = 0, sumHrsFleteC = 0, sumHrsTotC = 0, sumTotOpC = 0, sumViatC = 0;

    trabajadoresFiltrados.value.forEach((t, idx) => {
      const excelRow = startConsRow + idx;
      const meta = metaPorTrabajador.get(getWorkerIdentityKey(t));
      const ref = meta ? safeSheetRef(meta.sheetName) : null;

      const ots = Number(t.ots_count || 0);
      const dias = Number(t.dias_trabajados || 0);
      const hrsMaq = Number(t.horas_maquina ?? 0);
      const hrsFlete = Number(t.horas_flete ?? 0);
      const hrsTot = Number(t.horas_totales ?? 0);
      const vHoraRef = Number(t.valor_hora_operador_ref || 0);
      const totOp = Number(t.total_operador_clp || 0);
      const viat = Number(t.viaticos_clp || 0);

      sumOts += ots;
      sumDias += dias;
      sumHrsMaqC += hrsMaq;
      sumHrsFleteC += hrsFlete;
      sumHrsTotC += hrsTot;
      sumTotOpC += totOp;
      sumViatC += viat;

      const row = wsConsolidado.getRow(excelRow);
      row.values = [
        t.nombre_completo,
        t.rut || 'S/R',
        t.rol || 'OPERADOR',
        t.empresa_holding || 'Grúas San Pablo',
        ots,
        dias,
        ref ? { formula: `${ref}!J${meta.totRow}`, result: hrsMaq } : hrsMaq,
        hrsFlete,
        ref ? { formula: `${ref}!I${meta.totRow}`, result: hrsTot } : hrsTot,
        vHoraRef,
        ref ? { formula: `${ref}!L${meta.totRow}`, result: totOp } : totOp,
        viat,
        t.report_validado_label || t.its_validado_label || 'NO'
      ];

      const isEven = idx % 2 === 1;
      for (let c = 1; c <= 13; c++) {
        const cell = row.getCell(c);
        cell.font = FONT_DATA;
        cell.border = BORDER_THIN;
        if (isEven) cell.fill = FILL_ZEBRA;
        if (c === 5 || c === 6) {
          cell.numFmt = FMT_INT;
          cell.alignment = { horizontal: 'right', vertical: 'middle' };
        } else if (c === 7 || c === 8 || c === 9) {
          cell.numFmt = FMT_HRS;
          cell.alignment = { horizontal: 'right', vertical: 'middle' };
        } else if (c === 10 || c === 11 || c === 12) {
          cell.numFmt = FMT_CLP;
          cell.alignment = { horizontal: 'right', vertical: 'middle' };
        } else if (c === 2 || c === 3 || c === 13) {
          cell.alignment = { horizontal: 'center', vertical: 'middle' };
        } else {
          cell.alignment = { horizontal: 'left', vertical: 'middle' };
        }
      }
    });

    const lastConsRow = trabajadoresFiltrados.value.length > 0
      ? (startConsRow + trabajadoresFiltrados.value.length - 1)
      : startConsRow;
    const totConsRowIdx = trabajadoresFiltrados.value.length > 0 ? lastConsRow + 1 : startConsRow;
    const cTotRow = wsConsolidado.getRow(totConsRowIdx);
    cTotRow.height = 24;
    cTotRow.getCell(1).value = 'TOTALES';
    cTotRow.getCell(1).alignment = { horizontal: 'left', vertical: 'middle' };

    if (trabajadoresFiltrados.value.length > 0) {
      const sumSpecs = [
        [5, 'E', sumOts, FMT_INT],
        [6, 'F', sumDias, FMT_INT],
        [7, 'G', Number(sumHrsMaqC.toFixed(1)), FMT_HRS],
        [8, 'H', Number(sumHrsFleteC.toFixed(1)), FMT_HRS],
        [9, 'I', Number(sumHrsTotC.toFixed(1)), FMT_HRS],
        [11, 'K', sumTotOpC, FMT_CLP],
        [12, 'L', sumViatC, FMT_CLP]
      ];
      for (const [colIdx, colLtr, val, fmt] of sumSpecs) {
        const cell = cTotRow.getCell(colIdx);
        cell.value = { formula: `SUM(${colLtr}${startConsRow}:${colLtr}${lastConsRow})`, result: val };
        cell.numFmt = fmt;
        cell.alignment = { horizontal: 'right', vertical: 'middle' };
      }
    }
    for (let c = 1; c <= 13; c++) {
      const cell = cTotRow.getCell(c);
      cell.font = FONT_BOLD;
      cell.fill = FILL_HIGHLIGHT;
      cell.border = BORDER_TOTAL;
    }

    const widthsCons = [32, 14, 14, 24, 10, 10, 13, 13, 13, 18, 18, 16, 18];
    widthsCons.forEach((w, idx) => { wsConsolidado.getColumn(idx + 1).width = w; });
    wsConsolidado.views = [{ state: 'frozen', ySplit: 3 }];
    wsConsolidado.autoFilter = 'A3:M3';
    wsConsolidado.pageSetup = { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 };

    const fileName = `Horas_Operadores_Revision_Omar_${rangoNombre}.xlsx`;
    const buffer = await wb.xlsx.writeBuffer();
    const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    emit('notificar', `Planilla ${fileName} generada exitosamente con fórmulas vivas y formato ejecutivo RRHH.`);
  } catch (err) {
    console.error('[PerspectivaContabilidad] Error generando Excel RRHH con ExcelJS:', err);
    emit('notificar', 'Error al generar la planilla Excel de RRHH.');
  }
}

// =========================================================================
// LÓGICA SUBMENÚ 6: RH — ANEXO DE CONTRATO POR CAMBIO DE OBRA (REQ-1094)
// =========================================================================
const empresaEmpleadoraActivaRh = computed(() => {
  const id = Number(formAnexoRh.value.id_empresa_empleadora || 9);
  return catalogoEmpresasHoldingRh.find(e => e.id_empresa === id) || catalogoEmpresasHoldingRh[0];
});

const padronTrabajadoresCombinadoRh = computed(() => {
  const map = new Map();
  for (const u of padronTrabajadoresRhRaw.value) {
    const k = `U-${u.id_user}`;
    map.set(k, {
      key_unico: k,
      id_user: u.id_user,
      nombre_completo: u.nombre_completo,
      rut: u.rut || '',
      cargo: u.cargo || 'OPERADOR GRUA TELESCOPICA'
    });
  }
  for (const t of resumenTrabajadoresRaw.value) {
    const existsByName = Array.from(map.values()).some(
      x => x.nombre_completo.toUpperCase() === String(t.nombre_completo || '').toUpperCase()
    );
    if (!existsByName && t.nombre_completo) {
      const k = `R-${t.key || t.nombre_completo}`;
      map.set(k, {
        key_unico: k,
        id_user: t.id_user || null,
        nombre_completo: t.nombre_completo,
        rut: t.rut !== 'S/R' ? (t.rut || '') : '',
        cargo: t.rol === 'RIGGER' ? 'RIGGER CALIFICADO' : 'OPERADOR GRUA TELESCOPICA'
      });
    }
  }
  return Array.from(map.values()).sort((a, b) => a.nombre_completo.localeCompare(b.nombre_completo));
});

const anexosRhFiltrados = computed(() => {
  const q = busquedaTexto.value.trim().toLowerCase();
  if (!q) return anexosRhRaw.value;
  return anexosRhRaw.value.filter(a =>
    (a.folio_anexo || '').toLowerCase().includes(q) ||
    (a.trabajador_nombre || '').toLowerCase().includes(q) ||
    (a.trabajador_rut || '').toLowerCase().includes(q) ||
    (a.trabajador_cargo || '').toLowerCase().includes(q) ||
    (a.proyecto_obra || '').toLowerCase().includes(q) ||
    (a.empresa_cliente || '').toLowerCase().includes(q) ||
    (a.ubicacion_obra || '').toLowerCase().includes(q) ||
    (a.empresa_empleadora_nombre || '').toLowerCase().includes(q)
  );
});

function fmtFechaGuionCL(dateStr) {
  if (!dateStr) return '—';
  const s = String(dateStr).trim();
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  return s;
}

function seleccionarEmpresaEmpleadoraRh(idEmp) {
  formAnexoRh.value.id_empresa_empleadora = Number(idEmp || 9);
}

// REQ-1193: Tripulación detectada en el proyecto/OT seleccionado (cruza tripulacion_ot, detalleJornadasRaw y reports_lista con padrón)
const tripulacionProyectoSeleccionadoRh = computed(() => {
  if (!proyectoSeleccionadoIdRh.value) return [];
  const idProy = Number(proyectoSeleccionadoIdRh.value);
  const p = procesosRaw.value.find(x => Number(x.id_proyecto) === idProy);
  const codiProy = (p?.codi_proyecto || '').trim().toLowerCase();

  const mapa = new Map();

  function registrar(nombre, rol, rut, idUserParam = null, cargoParam = null) {
    if (!nombre) return;
    const cleanName = String(nombre).trim();
    if (!cleanName || cleanName === 'Sin Asignar') return;
    const norm = cleanName.toUpperCase();
    if (mapa.has(norm)) return;

    // Buscar en padrón combinado para obtener RUT y Cargo oficiales si están disponibles
    const enPadron = padronTrabajadoresCombinadoRh.value.find(
      x => x.nombre_completo.toUpperCase() === norm ||
           (rut && x.rut && x.rut.replace(/[^0-9kK]/g, '').toUpperCase() === String(rut).replace(/[^0-9kK]/g, '').toUpperCase())
    );

    const cargoOficial = cargoParam || enPadron?.cargo || (rol === 'RIGGER' ? 'RIGGER CALIFICADO' : 'OPERADOR GRUA TELESCOPICA');
    const rutOficial = enPadron?.rut || rut || '';
    const idUserOficial = idUserParam || enPadron?.id_user || null;

    mapa.set(norm, {
      key_unico: enPadron?.key_unico || (idUserOficial ? `U-${idUserOficial}` : `TRIP-${norm}`),
      id_user: idUserOficial,
      nombre_completo: norm,
      rut: rutOficial,
      cargo: cargoOficial,
      rol: rol || (cargoOficial.includes('RIGGER') ? 'RIGGER' : 'OPERADOR')
    });
  }

  // 1. REQ-1193: Registrar primero personal programado/asignado a la OT antes de operar (tpry_rel_persona)
  if (p && Array.isArray(p.tripulacion_ot)) {
    for (const per of p.tripulacion_ot) {
      registrar(per.nombre_completo, per.rol, per.rut, per.id_user, per.cargo);
    }
  }

  // 2. Extraer desde detalleJornadasRaw (jornadas de la OT)
  for (const d of detalleJornadasRaw.value) {
    const matchId = d.id_proyecto && Number(d.id_proyecto) === idProy;
    const matchCod = codiProy && (
      (d.codi_proyecto && String(d.codi_proyecto).toLowerCase() === codiProy) ||
      (d.orden && String(d.orden).toLowerCase() === codiProy)
    );
    if (matchId || matchCod) {
      registrar(d.trabajador, d.rol, d.rut);
    }
  }

  // 3. Extraer desde reports_lista del proyecto (soportando tanto operador como operador_nombre)
  if (p && Array.isArray(p.reports_lista)) {
    for (const rep of p.reports_lista) {
      const opName = rep.operador || rep.operador_nombre;
      const rigName = rep.rigger || rep.rigger_nombre;
      const chofName = rep.chofer || rep.chofer_nombre;
      if (opName) registrar(opName, 'OPERADOR', rep.operador_rut);
      if (rigName) registrar(rigName, 'RIGGER', rep.rigger_rut);
      if (chofName) registrar(chofName, 'OPERADOR', rep.chofer_rut);
    }
  }

  return Array.from(mapa.values()).sort((a, b) => a.nombre_completo.localeCompare(b.nombre_completo));
});

function autocompletarDesdeTripulacionRh(trip) {
  if (!trip) return;
  formAnexoRh.value.id_user = trip.id_user || null;
  formAnexoRh.value.trabajador_nombre = (trip.nombre_completo || '').toUpperCase();
  if (trip.rut) formAnexoRh.value.trabajador_rut = trip.rut;
  if (trip.cargo) formAnexoRh.value.trabajador_cargo = trip.cargo.toUpperCase();
  trabajadorSeleccionadoIdRh.value = trip.key_unico || '';
}

function onAutocompletarTrabajadorRh() {
  const found = padronTrabajadoresCombinadoRh.value.find(x => x.key_unico === trabajadorSeleccionadoIdRh.value);
  if (!found) return;
  formAnexoRh.value.id_user = found.id_user || null;
  formAnexoRh.value.trabajador_nombre = (found.nombre_completo || '').toUpperCase();
  if (found.rut) formAnexoRh.value.trabajador_rut = found.rut;
  if (found.cargo) formAnexoRh.value.trabajador_cargo = found.cargo.toUpperCase();
}

function onAutocompletarProyectoRh() {
  const idProy = Number(proyectoSeleccionadoIdRh.value);
  const p = procesosRaw.value.find(x => Number(x.id_proyecto) === idProy);
  if (!p) return;
  formAnexoRh.value.id_proyecto = p.id_proyecto;
  formAnexoRh.value.codi_proyecto = p.codi_proyecto || '';
  formAnexoRh.value.proyecto_obra = (p.obra_nombre || p.codi_proyecto || '').toUpperCase();
  formAnexoRh.value.empresa_cliente = (p.cliente_nombre || '').toUpperCase();
  formAnexoRh.value.rut_cliente = p.cliente_rut && p.cliente_rut !== 'S/R' ? p.cliente_rut : '';
  formAnexoRh.value.ubicacion_obra = p.obra_direccion || p.obra_nombre || 'Faena Cliente';
  if (p.id_empresa && [9, 7, 8, 11].includes(Number(p.id_empresa))) {
    formAnexoRh.value.id_empresa_empleadora = Number(p.id_empresa);
  }
  if (p.fecha_termino) {
    formAnexoRh.value.fecha_hasta = String(p.fecha_termino).slice(0, 10);
  } else if (p.fecha_inicio) {
    formAnexoRh.value.fecha_hasta = String(p.fecha_inicio).slice(0, 10);
  }
}

function limpiarFormularioAnexoRh() {
  trabajadorSeleccionadoIdRh.value = '';
  proyectoSeleccionadoIdRh.value = '';
  formAnexoRh.value = {
    id_empresa_empleadora: Number(formAnexoRh.value.id_empresa_empleadora || 9),
    ciudad_emision: 'Temuco',
    fecha_emision: hoyIsoStr,
    id_user: null,
    trabajador_nombre: '',
    trabajador_rut: '',
    trabajador_cargo: 'OPERADOR GRUA TELESCOPICA',
    id_proyecto: null,
    codi_proyecto: '',
    proyecto_obra: '',
    empresa_cliente: '',
    rut_cliente: '',
    ubicacion_obra: '',
    fecha_hasta: hoyIsoStr
  };
}

function cargarAnexoEnFormularioRh(anx) {
  formAnexoRh.value = {
    id_empresa_empleadora: Number(anx.id_empresa_empleadora || 9),
    ciudad_emision: anx.ciudad_emision || 'Temuco',
    fecha_emision: anx.fecha_emision || hoyIsoStr,
    id_user: anx.id_user || null,
    trabajador_nombre: anx.trabajador_nombre || '',
    trabajador_rut: anx.trabajador_rut || '',
    trabajador_cargo: anx.trabajador_cargo || 'OPERADOR GRUA TELESCOPICA',
    id_proyecto: anx.id_proyecto || null,
    codi_proyecto: anx.codi_proyecto || '',
    proyecto_obra: anx.proyecto_obra || '',
    empresa_cliente: anx.empresa_cliente || '',
    rut_cliente: anx.rut_cliente || '',
    ubicacion_obra: anx.ubicacion_obra || '',
    fecha_hasta: anx.fecha_hasta || hoyIsoStr
  };
}

function abrirPdfAnexoRh(anx) {
  if (!anx?.id_doc && !anx?.url_pdf) return;
  const url = anx.url_pdf || `/api/archivo/ver/${anx.id_doc}`;
  window.open(resolverUrlArchivo(url), '_blank');
}

async function generarYDescargarAnexoRh() {
  const f = formAnexoRh.value;
  if (!f.trabajador_nombre.trim() || !f.trabajador_rut.trim() || !f.trabajador_cargo.trim() || !f.proyecto_obra.trim() || !f.empresa_cliente.trim() || !f.ubicacion_obra.trim()) {
    alert('Por favor completa todos los campos obligatorios: Nombre, RUT y Cargo del empleado, Proyecto/Obra, Empresa Cliente y Ubicación.');
    return;
  }

  // REQ-1193: Pre-apertura sincrónica de pestaña emergente para evitar bloqueo en Chrome/Edge
  let popupWin = null;
  try {
    popupWin = window.open('', '_blank');
    if (popupWin) {
      popupWin.document.write(`
        <!DOCTYPE html>
        <html lang="es">
          <head>
            <meta charset="utf-8">
            <title>Generando Anexo de Contrato - Grúas San Pablo</title>
            <style>
              body { background: #0a0f1d; color: #f1f5f9; font-family: system-ui, -apple-system, sans-serif; display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100vh; margin: 0; text-align: center; }
              .spinner { width: 44px; height: 44px; border: 4px solid rgba(245, 158, 11, 0.2); border-top-color: #f59e0b; border-radius: 50%; animation: spin 0.8s linear infinite; margin-bottom: 20px; }
              @keyframes spin { to { transform: rotate(360deg); } }
              h2 { font-size: 18px; margin: 0 0 8px 0; color: #fbbf24; font-weight: 800; letter-spacing: 0.5px; }
              p { font-size: 13px; color: #94a3b8; margin: 0; }
            </style>
          </head>
          <body>
            <div class="spinner"></div>
            <h2>Generando PDF Oficial de Anexo de Contrato...</h2>
            <p>Por favor espera un momento mientras se estampa la firma y se archiva en la biblioteca.</p>
          </body>
        </html>
      `);
      popupWin.document.close();
    }
  } catch (e) {
    console.warn('[PerspectivaContabilidad] No se pudo pre-abrir ventana emergente:', e);
  }

  // Sanitizar trabajador_rut quitando puntos antes de enviar en payload
  const rutSanitizado = String(f.trabajador_rut || '').replace(/\./g, '').trim();
  const payload = {
    ...f,
    trabajador_rut: rutSanitizado
  };

  generandoAnexoRh.value = true;
  try {
    const res = await api.post('/operaciones/edp/anexos-contrato', payload);
    if (res.data?.success && res.data.data) {
      if (Array.isArray(res.data.data.anexos)) {
        anexosRhRaw.value = res.data.data.anexos;
      } else {
        await cargarDatos();
      }
      const nuevoAnexo = res.data.data.anexo;
      if (nuevoAnexo) {
        const urlRel = nuevoAnexo.url_pdf || ('/api/archivo/ver/' + nuevoAnexo.id_doc);
        const resolvedUrl = resolverUrlArchivo(urlRel);
        if (popupWin && !popupWin.closed) {
          popupWin.location.href = resolvedUrl;
        } else {
          abrirPdfAnexoRh(nuevoAnexo);
        }
      } else if (popupWin && !popupWin.closed) {
        popupWin.close();
      }
      emit('notificar', `Anexo de Contrato (${nuevoAnexo?.folio_anexo || 'RH'}) generado, archivado en Biblioteca de Persona y abierto para impresión.`);
    } else {
      if (popupWin && !popupWin.closed) popupWin.close();
    }
  } catch (err) {
    if (popupWin && !popupWin.closed) {
      try { popupWin.close(); } catch (_) {}
    }
    console.error('[PerspectivaContabilidad] Error generando anexo RH:', err);
    const msg = err.response?.data?.message || err.message;
    const det = err.response?.data?.error;
    alert('Error al generar el Anexo de Contrato: ' + msg + (det ? ` (${det})` : ''));
  } finally {
    generandoAnexoRh.value = false;
  }
}

async function eliminarAnexoRh(anx) {
  if (!anx?.id_cert) return;
  try {
    const res = await api.delete(`/operaciones/edp/anexos-contrato/${anx.id_cert}`);
    if (res.data?.success && Array.isArray(res.data.data?.anexos)) {
      anexosRhRaw.value = res.data.data.anexos;
    } else {
      await cargarDatos();
    }
  } catch (err) {
    console.error('[PerspectivaContabilidad] Error eliminando anexo RH:', err);
  }
}

function aplicarPresetGlobal(id) {
  presetFechaGlobal.value = id;
  mesFiltroActivo.value = 'ALL_6M';
  const hoy = new Date();
  if (id === 'MES_ACTUAL') {
    const ini = new Date(hoy.getFullYear(), hoy.getMonth(), 1);
    fechaDesdeGlobal.value = isoCont(ini);
    fechaHastaGlobal.value = isoCont(hoy);
  } else if (id === 'MES_ANTERIOR') {
    const prevIni = new Date(hoy.getFullYear(), hoy.getMonth() - 1, 1);
    const prevFin = new Date(hoy.getFullYear(), hoy.getMonth(), 0);
    fechaDesdeGlobal.value = isoCont(prevIni);
    fechaHastaGlobal.value = isoCont(prevFin);
  } else {
    fechaDesdeGlobal.value = '';
    fechaHastaGlobal.value = '';
  }
  fechaDesdePersonal.value = fechaDesdeGlobal.value;
  fechaHastaPersonal.value = fechaHastaGlobal.value;
  cargarDatos();
}

function onChangeFechaGlobal() {
  if (fechaDesdeGlobal.value && fechaHastaGlobal.value && fechaDesdeGlobal.value > fechaHastaGlobal.value) {
    const tmp = fechaDesdeGlobal.value;
    fechaDesdeGlobal.value = fechaHastaGlobal.value;
    fechaHastaGlobal.value = tmp;
  }
  presetFechaGlobal.value = (!fechaDesdeGlobal.value && !fechaHastaGlobal.value) ? 'TODO_6M' : 'CUSTOM';
  mesFiltroActivo.value = 'ALL_6M';
  fechaDesdePersonal.value = fechaDesdeGlobal.value;
  fechaHastaPersonal.value = fechaHastaGlobal.value;
  cargarDatos();
}

function onSelectMesFiltro() {
  if (mesFiltroActivo.value === 'ALL_6M') {
    presetFechaGlobal.value = 'TODO_6M';
    fechaDesdeGlobal.value = '';
    fechaHastaGlobal.value = '';
  } else {
    const [y, m] = mesFiltroActivo.value.split('-').map(Number);
    if (y && m) {
      const ini = new Date(y, m - 1, 1);
      const fin = new Date(y, m, 0);
      fechaDesdeGlobal.value = isoCont(ini);
      fechaHastaGlobal.value = isoCont(fin);
      presetFechaGlobal.value = 'CUSTOM';
    }
  }
  fechaDesdePersonal.value = fechaDesdeGlobal.value;
  fechaHastaPersonal.value = fechaHastaGlobal.value;
  cargarDatos();
}

function onChangeFechaPersonal() {
  if (fechaDesdePersonal.value && fechaHastaPersonal.value && fechaDesdePersonal.value > fechaHastaPersonal.value) {
    const tmp = fechaDesdePersonal.value;
    fechaDesdePersonal.value = fechaHastaPersonal.value;
    fechaHastaPersonal.value = tmp;
  }
  fechaDesdeGlobal.value = fechaDesdePersonal.value;
  fechaHastaGlobal.value = fechaHastaPersonal.value;
  presetFechaGlobal.value = (!fechaDesdePersonal.value && !fechaHastaPersonal.value) ? 'TODO_6M' : 'CUSTOM';
  mesFiltroActivo.value = 'ALL_6M';
  cargarDatos();
}

function limpiarFechasPersonal() {
  fechaDesdePersonal.value = '';
  fechaHastaPersonal.value = '';
  aplicarPresetGlobal('TODO_6M');
}

async function cargarDatos() {
  cargando.value = true;
  try {
    const params = {};
    if (fechaDesdeGlobal.value) params.fecha_desde = fechaDesdeGlobal.value;
    if (fechaHastaGlobal.value) params.fecha_hasta = fechaHastaGlobal.value;
    if (navStore.activeEmpresa && Number(navStore.activeEmpresa) > 0) {
      params.id_empresa = Number(navStore.activeEmpresa);
    }
    const res = await api.get('/operaciones/edp/perspectiva-contabilidad', { params });
    if (res.data?.success && res.data.data) {
      kpisBackend.value = res.data.data.kpis || null;
      procesosRaw.value = res.data.data.procesos || [];
      resumenTrabajadoresRaw.value = res.data.data.horas_personal?.resumen_trabajadores || [];
      detalleJornadasRaw.value = res.data.data.horas_personal?.detalle_jornadas || [];
      resumenEquiposRaw.value = res.data.data.ventas_equipos?.resumen_equipos || [];
      resumenCombustibleRaw.value = res.data.data.combustible_flota?.resumen_vehiculos || [];
      detalleCombustibleRaw.value = res.data.data.combustible_flota?.detalle_cargas || [];
      resumenBodegaRaw.value = res.data.data.salidas_bodega?.resumen_cuentas || [];
      detalleBodegaRaw.value = res.data.data.salidas_bodega?.detalle_salidas || [];
      anexosRhRaw.value = res.data.data.rh_anexos?.anexos || [];
      padronTrabajadoresRhRaw.value = res.data.data.rh_anexos?.padron_trabajadores || [];
      serviciosSabanaRaw.value = res.data.data.servicios_sabana || { hoja_viaticos: [], hoja_servicios: [] };
    }
  } catch (error) {
    console.error('[PerspectivaContabilidad] Error al cargar datos:', error);
  } finally {
    cargando.value = false;
  }
}

// Reaccionar automáticamente al selector global de empresa del Topbar superior (App.vue)
watch(
  () => navStore.activeEmpresa,
  () => {
    cargarDatos();
  }
);

const modalViajeRrhhAbierto = ref(false);
const viajeRrhhContext = ref(null);

function abrirModalViajeRrhhDesdeContabilidad(d) {
  viajeRrhhContext.value = {
    id_proyecto: d.id_proyecto,
    codi_proyecto: d.orden || d.codi_proyecto || `OT-${d.id_proyecto}`,
    viaje_inicial: {
      id_log_desplazamiento: d.id_log_desplazamiento,
      id_equipo: d.id_equipo,
      id_user_chofer: d.id_user_chofer,
      fecha_operativa: d.fecha,
      hora_salida_fmt: d.hora_inicio || '',
      hora_llegada_fmt: d.hora_termino || '',
      colacion_minutos: Number(d.colacion_minutos || 0),
      horas_viaje_pagar: Number(d.horas_flete ?? d.horas ?? 0),
      valor_hora_chofer: Number(d.valor_hora_operador || 7000),
      viatico_monto_clp: Number(d.valor_viatico ?? d.viatico_estimado_clp ?? 0),
      folio_fisico: d.folio_fisico || '',
      id_doc_respaldo: d.id_doc_respaldo || null,
      obs_rrhh: d.obs_rrhh || '',
      validado_rrhh: Boolean(d.validado_rrhh),
      codigo_fes_rrhh: d.codigo_fes || null,
      es_madrugada_nocturno: Boolean(d.es_madrugada_nocturno)
    },
    fecha_sugerida: d.fecha || '',
    id_equipo_sugerido: d.id_equipo || null,
    id_user_sugerido: d.id_user_chofer || null
  };
  modalViajeRrhhAbierto.value = true;
}

onMounted(() => {
  cargarDatos();
});
</script>
