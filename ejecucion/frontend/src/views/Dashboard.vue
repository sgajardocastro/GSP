<template>
  <div class="min-h-screen bg-[#070b14] text-slate-200 p-4 md:p-6 space-y-5">
    <!-- =================================================================== -->
    <!-- HEADER COMPACTO: CONTEXTO, PERÍODO Y MODO DE LECTURA                -->
    <!-- =================================================================== -->
    <div class="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3 bg-[#0f1629] border border-white/10 rounded-2xl px-4 py-3.5 shadow-xl">
      <div class="flex items-center gap-3">
        <div class="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
          <BarChart3 class="w-5 h-5" />
        </div>
        <div>
          <h1 class="text-lg md:text-xl font-black tracking-tight text-white leading-tight">
            Dashboard Ejecutivo BI
          </h1>
          <p class="text-[11px] text-slate-400">
            Período <span class="font-mono text-slate-200">{{ periodoInfo.desde }}</span> al <span class="font-mono text-slate-200">{{ periodoInfo.hasta }}</span>
            · <span class="font-mono text-amber-300">{{ periodoInfo.dias_habiles }} días hábiles</span>
          </p>
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <!-- Switcher Empresa -->
        <div class="flex items-center bg-[#070b14] border border-white/10 rounded-xl p-1">
          <button
            v-for="emp in empresasDisponibles"
            :key="String(emp.id)"
            @click="cambiarEmpresa(emp.id)"
            class="px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all"
            :class="filtroEmpresa === emp.id ? 'bg-amber-500 text-black shadow' : 'text-slate-400 hover:text-white'"
          >
            {{ emp.label }}
          </button>
        </div>

        <!-- Presets Período -->
        <div class="flex items-center bg-[#070b14] border border-white/10 rounded-xl p-1">
          <button
            v-for="p in presetsPeriodo"
            :key="p.id"
            @click="aplicarPreset(p.id)"
            class="px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all"
            :class="presetActivo === p.id ? 'bg-blue-600 text-white shadow' : 'text-slate-400 hover:text-white'"
          >
            {{ p.label }}
          </button>
        </div>

        <!-- Rango Fechas -->
        <div class="flex items-center gap-1.5 bg-[#070b14] border border-white/10 rounded-xl px-2.5 py-1">
          <input
            v-model="fechaDesde"
            type="date"
            @change="presetActivo = 'custom'; cargarDashboard()"
            class="bg-transparent text-[11px] font-mono text-white focus:outline-none"
          />
          <span class="text-slate-500 text-xs">➔</span>
          <input
            v-model="fechaHasta"
            type="date"
            @change="presetActivo = 'custom'; cargarDashboard()"
            class="bg-transparent text-[11px] font-mono text-white focus:outline-none"
          />
          <button
            v-if="fechaDesde || fechaHasta"
            @click="limpiarFechas()"
            class="ml-0.5 px-1.5 py-0.5 rounded bg-rose-500/20 hover:bg-rose-500 text-rose-300 hover:text-white font-mono text-[10px] font-bold cursor-pointer transition-colors"
            title="Limpiar rango de fechas"
          >
            ✕
          </button>
        </div>

        <!-- Toggle Internos -->
        <label class="flex items-center gap-1.5 bg-[#070b14] border border-white/10 rounded-xl px-2.5 py-1.5 cursor-pointer select-none">
          <input v-model="incluirInternos" @change="cargarDashboard" type="checkbox" class="accent-amber-500 rounded" />
          <span class="text-[11px] font-semibold text-slate-300">Internos</span>
        </label>

        <!-- Switch $M / $ Exacto -->
        <div class="flex items-center bg-[#070b14] border border-white/10 rounded-xl p-1" title="Alternar cifras abreviadas ejecutivas ($M) o pesos exactos">
          <button
            @click="modoMoneda = 'compacto'"
            class="px-2 py-1 rounded-lg text-[11px] font-mono font-bold transition-all"
            :class="modoMoneda === 'compacto' ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-white'"
          >
            $M
          </button>
          <button
            @click="modoMoneda = 'exacto'"
            class="px-2 py-1 rounded-lg text-[11px] font-mono font-bold transition-all"
            :class="modoMoneda === 'exacto' ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-white'"
          >
            $ Exacto
          </button>
        </div>

        <button
          @click="exportarExcelBI"
          :disabled="exportandoBI"
          title="Descargar Data Warehouse BI completo (4 hojas esquema v1.0 inmutable para Power BI)"
          class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold transition-all shadow-sm"
        >
          <Download class="w-3.5 h-3.5" :class="exportandoBI ? 'animate-bounce' : ''" />
          <span>{{ exportandoBI ? 'Generando BI...' : 'Exportar BI (.xlsx)' }}</span>
        </button>

        <button
          @click="cargarDashboard"
          :disabled="cargando"
          class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-bold transition-all"
        >
          <RefreshCw class="w-3.5 h-3.5" :class="cargando ? 'animate-spin' : ''" />
          <span>{{ cargando ? 'Cargando' : 'Actualizar' }}</span>
        </button>
      </div>
    </div>

    <!-- MENSAJE DE ERROR -->
    <div v-if="errorMsg" class="bg-red-950/60 border border-red-500/40 text-red-200 rounded-xl px-4 py-3 text-xs font-mono flex items-center justify-between">
      <span>{{ errorMsg }}</span>
      <button @click="errorMsg = ''" class="text-red-300 hover:text-white"><X class="w-4 h-4" /></button>
    </div>

    <!-- =================================================================== -->
    <!-- CAPA 1: PULSO GLOBAL EN 3 SEGUNDOS (6 KPIs ACCIONABLES)             -->
    <!-- =================================================================== -->
    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
      <!-- KPI 1: Venta Cerrada vs Cotizado -->
      <div class="bg-[#0f1629] border border-blue-500/25 rounded-2xl p-4 flex flex-col justify-between relative">
        <div class="flex items-center justify-between gap-1">
          <div class="flex items-center gap-1.5">
            <span class="text-[10px] font-black uppercase tracking-wider text-blue-400">1. Venta Cerrada</span>
            <div class="relative group/tip inline-flex items-center">
              <Info class="w-3.5 h-3.5 text-slate-400 hover:text-blue-300 cursor-help transition-colors" />
              <div class="pointer-events-none opacity-0 invisible group-hover/tip:opacity-100 group-hover/tip:visible transition-all duration-150 absolute left-0 top-full mt-2 w-72 z-50 bg-[#0b1120]/95 backdrop-blur-md border border-blue-500/35 rounded-xl p-3 shadow-2xl text-left">
                <div class="text-[11px] font-bold text-blue-300 mb-1">1. Venta Cerrada</div>
                <p class="text-[11px] text-slate-300 leading-snug mb-2">Suma neta de cotizaciones adjudicadas o en ejecución dentro del período (compromiso comercial, aún no facturado).</p>
                <div class="bg-slate-900/90 border border-slate-700/70 rounded-lg px-2 py-1.5 text-[10px] font-mono text-cyan-300 leading-relaxed">
                  Σ Neto Cotizaciones (Estado ≥ 3)<br/>% Cierre = Ventas ÷ Cotizaciones
                </div>
              </div>
            </div>
          </div>
          <span class="px-2 py-0.5 rounded-full text-[10px] font-mono font-black bg-blue-500/15 text-blue-300 border border-blue-500/30">
            Cierre {{ totCom.ratio_cierre_pct }}%
          </span>
        </div>
        <div class="text-xl md:text-2xl font-black font-mono text-white mt-1.5" :title="fmtExacto(totCom.monto_vendido_neto)">
          {{ fmt(totCom.monto_vendido_neto) }}
        </div>
        <div class="mt-2 space-y-1">
          <div class="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
            <div class="h-full bg-blue-500 rounded-full" :style="{ width: `${Math.min(100, totCom.ratio_monto_pct)}%` }"></div>
          </div>
          <div class="flex justify-between text-[10px] font-mono text-slate-400">
            <span>{{ totCom.ventas_count }}/{{ totCom.cotizaciones_count }} cotiz.</span>
            <span :title="fmtExacto(totCom.monto_cotizado_neto)">de {{ fmt(totCom.monto_cotizado_neto) }}</span>
          </div>
        </div>
      </div>

      <!-- KPI 2: Devengado en Terreno -->
      <div class="bg-[#0f1629] border border-cyan-500/25 rounded-2xl p-4 flex flex-col justify-between relative">
        <div class="flex items-center justify-between gap-1">
          <div class="flex items-center gap-1.5">
            <span class="text-[10px] font-black uppercase tracking-wider text-cyan-400">2. Devengado Terreno</span>
            <div class="relative group/tip inline-flex items-center">
              <Info class="w-3.5 h-3.5 text-slate-400 hover:text-cyan-300 cursor-help transition-colors" />
              <div class="pointer-events-none opacity-0 invisible group-hover/tip:opacity-100 group-hover/tip:visible transition-all duration-150 absolute left-0 top-full mt-2 w-72 z-50 bg-[#0b1120]/95 backdrop-blur-md border border-cyan-500/35 rounded-xl p-3 shadow-2xl text-left">
                <div class="text-[11px] font-bold text-cyan-300 mb-1">2. Devengado Terreno</div>
                <p class="text-[11px] text-slate-300 leading-snug mb-2">Valorización neta del trabajo efectivamente ejecutado en faena según los Reports firmados del período.</p>
                <div class="bg-slate-900/90 border border-slate-700/70 rounded-lg px-2 py-1.5 text-[10px] font-mono text-cyan-300 leading-relaxed">
                  Σ Valorización Reports Firmados<br/>(según tarifa y modalidad cotizada)
                </div>
              </div>
            </div>
          </div>
          <span class="text-[10px] font-mono text-cyan-300 font-bold">{{ pctSobreVenta(totCom.monto_devengado_neto) }}% ejec.</span>
        </div>
        <div class="text-xl md:text-2xl font-black font-mono text-cyan-300 mt-1.5" :title="fmtExacto(totCom.monto_devengado_neto)">
          {{ fmt(totCom.monto_devengado_neto) }}
        </div>
        <div class="mt-2 flex items-center justify-between text-[11px] font-mono text-slate-400 pt-1 border-t border-white/5">
          <span>{{ totCom.reports_count }} reports firmados</span>
          <span class="text-purple-300 font-bold">{{ totCom.horas_reportadas }} hrs</span>
        </div>
      </div>

      <!-- KPI 3: DEVENGADO SIN FACTURAR (Alerta Ejecutiva) -->
      <div
        class="bg-[#0f1629] border rounded-2xl p-4 flex flex-col justify-between cursor-pointer transition-all hover:brightness-110 relative"
        :class="kpisPulso.devengadoSinFacturarPct >= 40 ? 'border-amber-500/50 bg-amber-950/10' : 'border-white/10'"
        @click="vistaActiva = 'comercial'; lenteEjecutivos = 'caja'"
      >
        <div class="flex items-center justify-between gap-1">
          <div class="flex items-center gap-1">
            <span class="text-[10px] font-black uppercase tracking-wider text-amber-400 flex items-center gap-1">
              <AlertTriangle class="w-3.5 h-3.5" />
              3. Devengado sin Facturar
            </span>
            <div class="relative group/tip inline-flex items-center" @click.stop>
              <Info class="w-3.5 h-3.5 text-slate-400 hover:text-amber-300 cursor-help transition-colors" />
              <div class="pointer-events-none opacity-0 invisible group-hover/tip:opacity-100 group-hover/tip:visible transition-all duration-150 absolute left-0 top-full mt-2 w-80 z-50 bg-[#0b1120]/95 backdrop-blur-md border border-amber-500/40 rounded-xl p-3 shadow-2xl text-left">
                <div class="text-[11px] font-bold text-amber-300 mb-1">3. Devengado sin Facturar</div>
                <p class="text-[11px] text-slate-300 leading-snug mb-2">Trabajo ejecutado en terreno (Reports) que aún no cuenta con Factura DTE emitida al cliente.</p>
                <div class="bg-slate-900/90 border border-slate-700/70 rounded-lg px-2 py-1.5 text-[10px] font-mono text-amber-200 leading-relaxed">
                  Total = MAX(0, Devengado − Facturado)<br/>
                  Sin EDP = MAX(0, Devengado − Monto EDP)<br/>
                  En EDP = MAX(0, Monto EDP − Facturado)
                </div>
              </div>
            </div>
          </div>
          <span class="px-2 py-0.5 rounded-full text-[10px] font-mono font-black bg-amber-500/20 text-amber-300">
            {{ kpisPulso.devengadoSinFacturarPct }}% deveng.
          </span>
        </div>
        <div class="text-xl md:text-2xl font-black font-mono text-amber-300 mt-1.5" :title="fmtExacto(kpisPulso.devengadoSinFacturar)">
          {{ fmt(kpisPulso.devengadoSinFacturar) }}
        </div>
        <div class="mt-2 flex items-center justify-between text-[10px] font-mono text-slate-300 pt-1 border-t border-white/5">
          <span class="text-rose-300" :title="fmtExacto(kpisPulso.sinEdp)">Sin EDP: {{ fmt(kpisPulso.sinEdp) }}</span>
          <span class="text-indigo-300" :title="fmtExacto(kpisPulso.enEdpSinFacturar)">En EDP: {{ fmt(kpisPulso.enEdpSinFacturar) }}</span>
        </div>
      </div>

      <!-- KPI 4: PENDIENTE POR FACTURAR (Listo Facturar vs Espera OC) -->
      <div
        class="bg-[#0f1629] border border-orange-500/30 rounded-2xl p-4 flex flex-col justify-between cursor-pointer transition-all hover:brightness-110 relative"
        @click="vistaActiva = 'comercial'"
      >
        <div class="flex items-center justify-between gap-1">
          <div class="flex items-center gap-1.5">
            <span class="text-[10px] font-black uppercase tracking-wider text-orange-300">4. Pendiente Facturar</span>
            <div class="relative group/tip inline-flex items-center" @click.stop>
              <Info class="w-3.5 h-3.5 text-slate-400 hover:text-orange-300 cursor-help transition-colors" />
              <div class="pointer-events-none opacity-0 invisible group-hover/tip:opacity-100 group-hover/tip:visible transition-all duration-150 absolute left-1/2 -translate-x-1/2 top-full mt-2 w-80 z-50 bg-[#0b1120]/95 backdrop-blur-md border border-orange-500/35 rounded-xl p-3 shadow-2xl text-left">
                <div class="text-[11px] font-bold text-orange-300 mb-1">4. Pendiente Facturar</div>
                <p class="text-[11px] text-slate-300 leading-snug mb-2">Saldo real pendiente de facturar calculado OT por OT en el período, distinguiendo lo listo para DTE vs lo retenido por falta de OC.</p>
                <div class="bg-slate-900/90 border border-slate-700/70 rounded-lg px-2 py-1.5 text-[10px] font-mono text-orange-200 leading-relaxed">
                  Σ Saldo por OT (EDP − DTE o Prod. − DTE)<br/>
                  Listo vs Esp. OC (si requiere OC sin cargar)
                </div>
              </div>
            </div>
          </div>
          <span class="px-2 py-0.5 rounded-full text-[10px] font-mono font-black bg-orange-500/15 text-orange-300 border border-orange-500/30">
            {{ totCom.pendiente_facturar_total_count || 0 }} OTs
          </span>
        </div>
        <div class="text-xl md:text-2xl font-black font-mono text-white mt-1.5" :title="fmtExacto(totCom.pendiente_facturar_total_neto)">
          {{ fmt(totCom.pendiente_facturar_total_neto) }}
        </div>
        <div class="mt-2 space-y-1">
          <div class="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden flex">
            <div
              class="h-full bg-emerald-500 transition-all"
              :style="{ width: `${totCom.pendiente_listo_facturar_pct || 0}%` }"
              :title="`Listo para Facturar: ${fmtExacto(totCom.pendiente_listo_facturar_neto)} (${totCom.pendiente_listo_facturar_count || 0} OTs)`"
            ></div>
            <div
              class="h-full bg-amber-500 transition-all"
              :style="{ width: `${totCom.pendiente_espera_oc_pct || 0}%` }"
              :title="`Espera de OC: ${fmtExacto(totCom.pendiente_espera_oc_neto)} (${totCom.pendiente_espera_oc_count || 0} OTs)`"
            ></div>
          </div>
          <div class="flex justify-between text-[10px] font-mono pt-0.5">
            <span class="text-emerald-300" :title="fmtExacto(totCom.pendiente_listo_facturar_neto)">
              Listo: {{ fmt(totCom.pendiente_listo_facturar_neto) }}
            </span>
            <span class="text-amber-300" :title="fmtExacto(totCom.pendiente_espera_oc_neto)">
              Esp. OC: {{ fmt(totCom.pendiente_espera_oc_neto) }}
            </span>
          </div>
        </div>
      </div>

      <!-- KPI 5: Facturado Neto -->
      <div class="bg-[#0f1629] border border-emerald-500/25 rounded-2xl p-4 flex flex-col justify-between relative">
        <div class="flex items-center justify-between gap-1">
          <div class="flex items-center gap-1.5">
            <span class="text-[10px] font-black uppercase tracking-wider text-emerald-400">5. Facturado Neto</span>
            <div class="relative group/tip inline-flex items-center">
              <Info class="w-3.5 h-3.5 text-slate-400 hover:text-emerald-300 cursor-help transition-colors" />
              <div class="pointer-events-none opacity-0 invisible group-hover/tip:opacity-100 group-hover/tip:visible transition-all duration-150 absolute right-0 top-full mt-2 w-72 z-50 bg-[#0b1120]/95 backdrop-blur-md border border-emerald-500/35 rounded-xl p-3 shadow-2xl text-left">
                <div class="text-[11px] font-bold text-emerald-300 mb-1">5. Facturado Neto</div>
                <p class="text-[11px] text-slate-300 leading-snug mb-2">Ingreso neto efectivamente facturado mediante documentos DTE emitidos en el período.</p>
                <div class="bg-slate-900/90 border border-slate-700/70 rounded-lg px-2 py-1.5 text-[10px] font-mono text-emerald-200 leading-relaxed">
                  Σ Monto Neto DTE (según fecha emisión)<br/>% Venta = Facturado ÷ Venta Cerrada
                </div>
              </div>
            </div>
          </div>
          <span class="text-[10px] font-mono text-emerald-300 font-bold">{{ totCom.facturas_count }} DTE</span>
        </div>
        <div class="text-xl md:text-2xl font-black font-mono text-emerald-400 mt-1.5" :title="fmtExacto(totCom.monto_facturado_neto)">
          {{ fmt(totCom.monto_facturado_neto) }}
        </div>
        <div class="mt-2 space-y-1">
          <div class="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
            <div class="h-full bg-emerald-500 rounded-full" :style="{ width: `${Math.min(100, totCom.ratio_facturado_pct)}%` }"></div>
          </div>
          <div class="flex justify-between text-[10px] font-mono text-slate-400">
            <span>{{ totCom.its_count }} ITS · {{ totCom.edp_count }} EDP</span>
            <span class="text-emerald-300">{{ totCom.ratio_facturado_pct }}% de venta</span>
          </div>
        </div>
      </div>

      <!-- KPI 6: Rentabilidad y Productividad Flota -->
      <div
        class="bg-[#0f1629] border rounded-2xl p-4 flex flex-col justify-between cursor-pointer transition-all hover:brightness-110 relative"
        :class="totFlota.margen_neto >= 0 ? 'border-emerald-500/25' : 'border-red-500/40'"
        @click="vistaActiva = 'flota'"
      >
        <div class="flex items-center justify-between gap-1">
          <div class="flex items-center gap-1.5">
            <span class="text-[10px] font-black uppercase tracking-wider text-slate-300">6. Margen & Prod. Flota</span>
            <div class="relative group/tip inline-flex items-center" @click.stop>
              <Info class="w-3.5 h-3.5 text-slate-400 hover:text-emerald-300 cursor-help transition-colors" />
              <div class="pointer-events-none opacity-0 invisible group-hover/tip:opacity-100 group-hover/tip:visible transition-all duration-150 absolute right-0 top-full mt-2 w-80 z-50 bg-[#0b1120]/95 backdrop-blur-md border border-emerald-500/35 rounded-xl p-3 shadow-2xl text-left">
                <div class="text-[11px] font-bold text-emerald-300 mb-1">6. Margen & Prod. Flota</div>
                <p class="text-[11px] text-slate-300 leading-snug mb-2">Utilidad operativa neta generada por la flota en el período descontando costos directos, taller y costo fijo prorrateado.</p>
                <div class="bg-slate-900/90 border border-slate-700/70 rounded-lg px-2 py-1.5 text-[10px] font-mono text-emerald-200 leading-relaxed">
                  Margen = Producción Flota − (Costos ITS + Taller + Costo Fijo Prorrateado)<br/>
                  % Margen = Margen ÷ Producción Flota
                </div>
              </div>
            </div>
          </div>
          <span
            class="px-2 py-0.5 rounded-full text-[10px] font-mono font-black"
            :class="totFlota.margen_neto >= 0 ? 'bg-emerald-500/15 text-emerald-300' : 'bg-red-500/20 text-red-300'"
          >
            Margen {{ totFlota.margen_pct }}%
          </span>
        </div>
        <div
          class="text-xl md:text-2xl font-black font-mono mt-1.5"
          :class="totFlota.margen_neto >= 0 ? 'text-emerald-300' : 'text-red-400'"
          :title="fmtExacto(totFlota.margen_neto)"
        >
          {{ fmt(totFlota.margen_neto) }}
        </div>
        <div class="mt-1 flex items-center justify-between text-[11px] font-mono">
          <span class="text-emerald-400 font-bold" :title="`Tarifa realizada promedio: ${fmtExacto(totFlota.productividad_hora_promedio)}/hr`">
            {{ fmt(totFlota.productividad_hora_promedio) }}/hr
          </span>
          <span class="text-slate-400" :title="`Margen horario neto promedio: ${fmtExacto(totFlota.margen_hora_promedio)}/hr`">
            Margen: <strong :class="totFlota.margen_hora_promedio >= 0 ? 'text-emerald-300' : 'text-rose-400'">{{ fmt(totFlota.margen_hora_promedio) }}/h</strong>
          </span>
        </div>
        <div class="mt-1.5 flex items-center justify-between text-[10px] font-mono text-slate-400 pt-1 border-t border-white/5">
          <span class="text-emerald-300 font-semibold">{{ totFlota.equipos_activos }} prod. · {{ totFlota.horas_facturables }}h</span>
          <span class="text-purple-300 font-bold">{{ totFlota.factor_eficiencia_cobro_pct }}% cobro</span>
        </div>
      </div>
    </div>

    <!-- =================================================================== -->
    <!-- SWITCHER DE ENFOQUE ANALÍTICO                                       -->
    <!-- =================================================================== -->
    <div class="flex flex-wrap items-center justify-between gap-3 bg-[#0f1629] border border-white/10 rounded-2xl p-2">
      <div class="flex flex-wrap items-center gap-1.5">
        <button
          @click="vistaActiva = 'comercial'"
          class="px-4 py-2 rounded-xl text-xs font-black tracking-wide transition-all flex items-center gap-2"
          :class="vistaActiva === 'comercial' ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/20' : 'text-slate-400 hover:text-white hover:bg-white/5'"
        >
          <Target class="w-4 h-4" />
          <span>1. Conversión Comercial & Caja</span>
          <span class="px-1.5 py-0.5 rounded bg-black/30 font-mono text-[10px]">{{ ejecutivos.length }} ejec.</span>
        </button>

        <button
          @click="vistaActiva = 'flota'"
          class="px-4 py-2 rounded-xl text-xs font-black tracking-wide transition-all flex items-center gap-2"
          :class="vistaActiva === 'flota' ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-600/20' : 'text-slate-400 hover:text-white hover:bg-white/5'"
        >
          <Wrench class="w-4 h-4" />
          <span>2. Productividad & Rentabilidad Flota</span>
          <span class="px-1.5 py-0.5 rounded bg-black/30 font-mono text-[10px]">{{ totFlota.equipos_activos }}/{{ totFlota.total_equipos }} eq.</span>
        </button>

        <button
          @click="vistaActiva = 'ambas'"
          class="px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5"
          :class="vistaActiva === 'ambas' ? 'bg-amber-500 text-black shadow' : 'text-slate-400 hover:text-white hover:bg-white/5'"
        >
          <Layers class="w-4 h-4" />
          <span>Vista Directorio (Ambas)</span>
        </button>
      </div>

      <div class="text-[11px] text-slate-400 px-2 hidden md:block">
        Haz clic en cualquier barra de los gráficos para filtrar el detalle inferior.
      </div>
    </div>

    <!-- =================================================================== -->
    <!-- MIRADA 1: CONVERSIÓN COMERCIAL & CAJA                               -->
    <!-- =================================================================== -->
    <section v-show="vistaActiva === 'comercial' || vistaActiva === 'ambas'" class="space-y-4">
      <!-- CAPA 2 (COMERCIAL): 2 GRÁFICOS INTERACTIVOS -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <!-- GRÁFICO 1A: PUENTE HORIZONTAL DE CONVERSIÓN Y FUGAS -->
        <div class="lg:col-span-5 bg-[#0f1629] border border-white/10 rounded-2xl p-4 shadow-xl flex flex-col">
          <div class="flex items-start justify-between gap-2 mb-2">
            <div>
              <h2 class="text-xs font-black uppercase tracking-wider text-white">
                Puente de Conversión y Fugas de Caja
              </h2>
              <p class="text-[11px] text-slate-400">
                <template v-if="ejecutivoObjSeleccionado">
                  Embudo individual de <strong class="text-amber-300">{{ ejecutivoObjSeleccionado.ejecutivo_nombre }}</strong>
                </template>
                <template v-else>
                  Caudal consolidado paso a paso (tramo rojo = caída respecto a la etapa previa)
                </template>
              </p>
            </div>
            <button
              v-if="ejecutivoSeleccionado"
              @click="ejecutivoSeleccionado = null"
              class="px-2.5 py-1 rounded-lg bg-amber-500/20 text-amber-300 hover:bg-amber-500/30 text-[10px] font-bold flex items-center gap-1 shrink-0"
            >
              <span>Ver Global</span>
              <X class="w-3 h-3" />
            </button>
          </div>

          <!-- Alerta automática del mayor cuello de botella -->
          <div
            v-if="mayorFugaEmbudo.perdida > 0"
            class="mb-2 px-3 py-1.5 rounded-xl bg-rose-500/10 border border-rose-500/25 flex items-center justify-between text-[11px]"
          >
            <span class="text-rose-200">
              Mayor freno: <strong>{{ mayorFugaEmbudo.transicion }}</strong>
            </span>
            <span class="font-mono font-black text-rose-400" :title="fmtExacto(mayorFugaEmbudo.perdida)">
              -{{ fmt(mayorFugaEmbudo.perdida) }} (-{{ mayorFugaEmbudo.pctCaida }}%)
            </span>
          </div>

          <div ref="refChartEmbudo" class="w-full h-[290px]"></div>
        </div>

        <!-- GRÁFICO 1B: RENDIMIENTO POR EJECUTIVO (2 LENTES) -->
        <div class="lg:col-span-7 bg-[#0f1629] border border-white/10 rounded-2xl p-4 shadow-xl flex flex-col">
          <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-2">
            <div>
              <h2 class="text-xs font-black uppercase tracking-wider text-white">
                Desempeño Comparativo por Ejecutivo Comercial
              </h2>
              <p class="text-[11px] text-slate-400">
                {{ lenteEjecutivos === 'cierre' ? 'Barra gris = Cotizado · Barra azul = Venta Materializada (clic para aislar)' : 'Devengado en faena vs Liquidación ITS vs Facturado por ejecutivo' }}
              </p>
            </div>

            <div class="flex items-center bg-[#070b14] border border-white/10 rounded-xl p-1 shrink-0">
              <button
                @click="lenteEjecutivos = 'cierre'"
                class="px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all"
                :class="lenteEjecutivos === 'cierre' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'"
              >
                Cierre Comercial
              </button>
              <button
                @click="lenteEjecutivos = 'caja'"
                class="px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all"
                :class="lenteEjecutivos === 'caja' ? 'bg-cyan-600 text-white' : 'text-slate-400 hover:text-white'"
              >
                Conversión a Caja
              </button>
            </div>
          </div>

          <div ref="refChartEjecutivos" class="w-full h-[320px]"></div>
        </div>
      </div>

      <!-- CAPA 2B (COMERCIAL / CONTABILIDAD): APERTURA DE PENDIENTE POR FACTURAR EN MAGNITUDES (BARRAS) -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <!-- GRÁFICO 1C-A: MAGNITUD POR CATEGORÍA (LISTO PARA FACTURAR VS ESPERA DE OC) -->
        <div class="lg:col-span-5 bg-[#0f1629] border border-white/10 rounded-2xl p-4 shadow-xl flex flex-col justify-between">
          <div>
            <div class="flex items-start justify-between gap-2 mb-2">
              <div>
                <h2 class="text-xs font-black uppercase tracking-wider text-white">
                  Apertura de Pendiente por Facturar (Magnitudes)
                </h2>
                <p class="text-[11px] text-slate-400">
                  <template v-if="ejecutivoObjSeleccionado">
                    Cartera pendiente de <strong class="text-amber-300">{{ ejecutivoObjSeleccionado.ejecutivo_nombre }}</strong> en el período
                  </template>
                  <template v-else>
                    Comparación en $ Neto y cantidad de OTs según disponibilidad de OC Mandante
                  </template>
                </p>
              </div>
              <div class="px-2.5 py-1 rounded-xl bg-[#070b14] border border-white/10 text-right shrink-0">
                <div class="text-[9px] uppercase tracking-wider text-slate-400 font-bold">Total Pendiente</div>
                <div class="text-xs font-black font-mono text-white" :title="fmtExacto(fuenteEmbudo.pendiente_facturar_total_neto)">
                  {{ fmt(fuenteEmbudo.pendiente_facturar_total_neto) }}
                  <span class="text-[10px] text-orange-300">({{ fuenteEmbudo.pendiente_facturar_total_count || 0 }})</span>
                </div>
              </div>
            </div>

            <div ref="refChartPendienteCat" class="w-full h-[230px]"></div>
          </div>

          <div class="grid grid-cols-2 gap-2.5 mt-2 pt-2 border-t border-white/10 font-mono">
            <div class="rounded-xl bg-emerald-950/25 border border-emerald-500/30 px-3 py-2">
              <div class="flex items-center justify-between text-[10px]">
                <span class="font-sans font-bold uppercase text-emerald-400">Listo para Facturar</span>
                <span class="text-emerald-300 font-bold">{{ fuenteEmbudo.pendiente_listo_facturar_count || 0 }} OTs</span>
              </div>
              <div class="text-sm md:text-base font-black text-emerald-300 mt-0.5" :title="fmtExacto(fuenteEmbudo.pendiente_listo_facturar_neto)">
                {{ fmt(fuenteEmbudo.pendiente_listo_facturar_neto) }}
              </div>
              <div class="text-[10px] text-slate-400">
                {{ fuenteEmbudo.pendiente_listo_facturar_pct || 0 }}% del saldo · Con OC o Exento
              </div>
            </div>

            <div class="rounded-xl bg-amber-950/25 border border-amber-500/30 px-3 py-2">
              <div class="flex items-center justify-between text-[10px]">
                <span class="font-sans font-bold uppercase text-amber-400">Espera de OC</span>
                <span class="text-amber-300 font-bold">{{ fuenteEmbudo.pendiente_espera_oc_count || 0 }} OTs</span>
              </div>
              <div class="text-sm md:text-base font-black text-amber-300 mt-0.5" :title="fmtExacto(fuenteEmbudo.pendiente_espera_oc_neto)">
                {{ fmt(fuenteEmbudo.pendiente_espera_oc_neto) }}
              </div>
              <div class="text-[10px] text-slate-400">
                {{ fuenteEmbudo.pendiente_espera_oc_pct || 0 }}% del saldo · Falta OC Cliente
              </div>
            </div>
          </div>
        </div>

        <!-- GRÁFICO 1C-B: MAGNITUD PENDIENTE POR FACTURAR POR EJECUTIVO COMERCIAL -->
        <div class="lg:col-span-7 bg-[#0f1629] border border-white/10 rounded-2xl p-4 shadow-xl flex flex-col">
          <div class="flex items-start justify-between gap-2 mb-2">
            <div>
              <h2 class="text-xs font-black uppercase tracking-wider text-white">
                Pendiente por Facturar por Ejecutivo Comercial
              </h2>
              <p class="text-[11px] text-slate-400">
                Barra verde = Listo para Facturar (Contabilidad) · Barra ámbar = A la Espera de Orden de Compra (Gestión Comercial)
              </p>
            </div>
            <button
              v-if="ejecutivoSeleccionado"
              @click="ejecutivoSeleccionado = null"
              class="px-2.5 py-1 rounded-lg bg-amber-500/20 text-amber-300 hover:bg-amber-500/30 text-[10px] font-bold flex items-center gap-1 shrink-0"
            >
              <span>Ver Global</span>
              <X class="w-3 h-3" />
            </button>
          </div>

          <div ref="refChartPendienteEjec" class="w-full h-[305px]"></div>
        </div>
      </div>

      <!-- CAPA 3 (COMERCIAL): TABLA DRILL-DOWN CON MICRO-BARRAS Y SUPRESIÓN DE CEROS -->
      <div class="bg-[#0f1629] border border-white/10 rounded-2xl overflow-hidden shadow-xl">
        <div class="px-4 py-3 border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <h3 class="text-xs font-black uppercase tracking-wider text-slate-200">
              Detalle Auditable por Ejecutivo
            </h3>
            <span
              v-if="ejecutivoObjSeleccionado"
              class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30"
            >
              <Filter class="w-3 h-3" />
              {{ ejecutivoObjSeleccionado.ejecutivo_nombre }}
              <button @click="ejecutivoSeleccionado = null" class="hover:text-white"><X class="w-3 h-3" /></button>
            </span>
          </div>
          <span class="text-[11px] text-slate-400">Clic en una fila para ver su puente de conversión arriba</span>
        </div>

        <div class="overflow-x-auto">
          <table class="w-full text-left text-xs border-collapse">
            <thead class="bg-[#070b14] text-slate-400 text-[10px] uppercase tracking-wider font-bold border-b border-white/10">
              <tr>
                <th class="py-2.5 px-4">Ejecutivo</th>
                <th class="py-2.5 px-3 text-right">Cotizado</th>
                <th class="py-2.5 px-3 text-right">Materializado</th>
                <th class="py-2.5 px-3 text-center">Ratio Cierre</th>
                <th class="py-2.5 px-3 text-right">Reports / Hrs</th>
                <th class="py-2.5 px-3 text-right">Devengado</th>
                <th class="py-2.5 px-3 text-right">Sin ITS (Retenido)</th>
                <th class="py-2.5 px-3 text-right">ITS / EDP</th>
                <th class="py-2.5 px-3 text-right text-amber-300">Espera OC</th>
                <th class="py-2.5 px-3 text-right text-emerald-300">Listo Facturar</th>
                <th class="py-2.5 px-4 text-right">Facturado</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-white/5">
              <tr
                v-for="ej in ejecutivosTabla"
                :key="ej.ejecutivo_key"
                @click="toggleEjecutivo(ej.ejecutivo_key)"
                class="cursor-pointer transition-colors"
                :class="ejecutivoSeleccionado === ej.ejecutivo_key ? 'bg-blue-600/15' : 'hover:bg-white/[0.03]'"
              >
                <td class="py-2.5 px-4 font-bold text-white">{{ ej.ejecutivo_nombre }}</td>

                <td class="py-2.5 px-3 text-right font-mono" :title="fmtExacto(ej.monto_cotizado_neto)">
                  <div :class="ej.monto_cotizado_neto > 0 ? 'text-slate-200 font-semibold' : 'text-slate-600'">
                    {{ fmt(ej.monto_cotizado_neto, true) }}
                  </div>
                  <div v-if="ej.cotizaciones_count > 0" class="text-[10px] text-slate-500">{{ ej.cotizaciones_count }} cot.</div>
                </td>

                <td class="py-2.5 px-3 text-right font-mono min-w-[130px]" :title="fmtExacto(ej.monto_vendido_neto)">
                  <div :class="ej.monto_vendido_neto > 0 ? 'text-blue-300 font-bold' : 'text-slate-600'">
                    {{ fmt(ej.monto_vendido_neto, true) }}
                  </div>
                  <div v-if="ej.monto_vendido_neto > 0" class="w-full bg-slate-800 h-1 rounded-full overflow-hidden mt-1">
                    <div class="h-full bg-blue-500 rounded-full" :style="{ width: `${pctRel(ej.monto_vendido_neto, maxVentaEjecutivo)}%` }"></div>
                  </div>
                </td>

                <td class="py-2.5 px-3 text-center font-mono">
                  <span
                    class="px-2 py-0.5 rounded-full text-[11px] font-black"
                    :class="ej.ratio_cierre_pct >= 50 ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30' : (ej.ratio_cierre_pct >= 25 ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30' : 'bg-slate-800 text-slate-400')"
                  >
                    {{ ej.ratio_cierre_pct }}%
                  </span>
                  <div class="text-[9px] text-slate-500 mt-0.5">{{ ej.ventas_count }}/{{ ej.cotizaciones_count }}</div>
                </td>

                <td class="py-2.5 px-3 text-right font-mono">
                  <template v-if="ej.reports_count > 0">
                    <div class="text-slate-200 font-semibold">{{ ej.reports_count }} rep</div>
                    <div class="text-[10px] text-purple-300">{{ ej.horas_reportadas }} h</div>
                  </template>
                  <span v-else class="text-slate-600">—</span>
                </td>

                <td class="py-2.5 px-3 text-right font-mono" :title="fmtExacto(ej.monto_devengado_neto)">
                  <span :class="ej.monto_devengado_neto > 0 ? 'text-cyan-300 font-bold' : 'text-slate-600'">
                    {{ fmt(ej.monto_devengado_neto, true) }}
                  </span>
                </td>

                <!-- Brecha Devengado sin ITS -->
                <td class="py-2.5 px-3 text-right font-mono" :title="fmtExacto(Math.max(0, ej.monto_devengado_neto - ej.monto_its_neto))">
                  <span
                    v-if="ej.monto_devengado_neto - ej.monto_its_neto > 0"
                    class="px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 font-bold"
                  >
                    {{ fmt(ej.monto_devengado_neto - ej.monto_its_neto) }}
                  </span>
                  <span v-else class="text-slate-600">—</span>
                </td>

                <td class="py-2.5 px-3 text-right font-mono">
                  <template v-if="ej.its_count > 0 || ej.edp_count > 0">
                    <div class="text-indigo-300 font-semibold">{{ ej.its_count }} ITS · {{ ej.edp_count }} EDP</div>
                    <div class="text-[10px] text-slate-400" :title="fmtExacto(ej.monto_edp_neto)">{{ fmt(ej.monto_edp_neto, true) }}</div>
                  </template>
                  <span v-else class="text-slate-600">—</span>
                </td>

                <td class="py-2.5 px-3 text-right font-mono" :title="fmtExacto(ej.pendiente_espera_oc_neto)">
                  <template v-if="ej.pendiente_espera_oc_neto > 0">
                    <div class="text-amber-300 font-bold">{{ fmt(ej.pendiente_espera_oc_neto) }}</div>
                    <div class="text-[10px] text-slate-400">{{ ej.pendiente_espera_oc_count }} OTs</div>
                  </template>
                  <span v-else class="text-slate-600">—</span>
                </td>

                <td class="py-2.5 px-3 text-right font-mono" :title="fmtExacto(ej.pendiente_listo_facturar_neto)">
                  <template v-if="ej.pendiente_listo_facturar_neto > 0">
                    <div class="text-emerald-300 font-bold">{{ fmt(ej.pendiente_listo_facturar_neto) }}</div>
                    <div class="text-[10px] text-slate-400">{{ ej.pendiente_listo_facturar_count }} OTs</div>
                  </template>
                  <span v-else class="text-slate-600">—</span>
                </td>

                <td class="py-2.5 px-4 text-right font-mono" :title="fmtExacto(ej.monto_facturado_neto)">
                  <template v-if="ej.monto_facturado_neto > 0">
                    <div class="text-emerald-400 font-black">{{ fmt(ej.monto_facturado_neto) }}</div>
                    <div class="text-[10px] text-slate-400">{{ ej.facturas_count }} DTE · {{ ej.ratio_facturado_pct }}%</div>
                  </template>
                  <span v-else class="text-slate-600">—</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </section>

    <!-- =================================================================== -->
    <!-- MIRADA 2: RENTABILIDAD, PRODUCTIVIDAD Y UTILIZACIÓN DE FLOTA        -->
    <!-- =================================================================== -->
    <section v-show="vistaActiva === 'flota' || vistaActiva === 'ambas'" class="space-y-4">
      <!-- CINTA EJECUTIVA DE PRODUCTIVIDAD Y RENDIMIENTO DE FLOTA -->
      <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 bg-[#0f1629] border border-white/10 rounded-2xl p-3 shadow-lg font-mono text-xs">
        <div class="flex flex-col justify-between p-2 rounded-xl bg-white/[0.02] border border-white/5">
          <span class="text-[9px] uppercase tracking-wider text-slate-400 font-bold">1. Prod. Horaria</span>
          <span class="text-emerald-400 font-black text-sm my-0.5" :title="fmtExacto(totFlota.productividad_hora_promedio)">
            {{ fmt(totFlota.productividad_hora_promedio) }}/hr
          </span>
          <span class="text-[10px] text-slate-500">Tarifa real de cobro</span>
        </div>

        <div class="flex flex-col justify-between p-2 rounded-xl bg-white/[0.02] border border-white/5">
          <span class="text-[9px] uppercase tracking-wider text-slate-400 font-bold">2. Costo Horario</span>
          <span class="text-rose-300 font-black text-sm my-0.5" :title="fmtExacto(totFlota.costo_hora_promedio)">
            {{ fmt(totFlota.costo_hora_promedio) }}/hr
          </span>
          <span class="text-[10px] text-slate-500">Op. + Mant. + Fijo</span>
        </div>

        <div class="flex flex-col justify-between p-2 rounded-xl bg-white/[0.02] border border-white/5">
          <span class="text-[9px] uppercase tracking-wider text-slate-400 font-bold">3. Margen Horario</span>
          <span class="font-black text-sm my-0.5" :class="totFlota.margen_hora_promedio >= 0 ? 'text-emerald-300' : 'text-rose-400'" :title="fmtExacto(totFlota.margen_hora_promedio)">
            {{ fmt(totFlota.margen_hora_promedio) }}/hr
          </span>
          <span class="text-[10px]" :class="totFlota.margen_neto >= 0 ? 'text-emerald-400/80' : 'text-rose-400/80'">{{ totFlota.margen_pct }}% retorno</span>
        </div>

        <div class="flex flex-col justify-between p-2 rounded-xl bg-white/[0.02] border border-white/5">
          <span class="text-[9px] uppercase tracking-wider text-slate-400 font-bold">4. Rendimiento / Día</span>
          <span class="text-cyan-300 font-black text-sm my-0.5" :title="fmtExacto(totFlota.produccion_dia_promedio)">
            {{ fmt(totFlota.produccion_dia_promedio) }}/día
          </span>
          <span class="text-[10px] text-slate-500">{{ totFlota.horas_dia_promedio }} hrs/salida prom.</span>
        </div>

        <div class="flex flex-col justify-between p-2 rounded-xl bg-white/[0.02] border border-white/5">
          <span class="text-[9px] uppercase tracking-wider text-slate-400 font-bold">5. Eficiencia Cobro</span>
          <span class="text-purple-300 font-black text-sm my-0.5">
            {{ totFlota.factor_eficiencia_cobro_pct }}%
          </span>
          <span class="text-[10px] text-slate-500">{{ totFlota.horas_facturables }}h fact / {{ totFlota.horas_operadas }}h op</span>
        </div>

        <div class="flex flex-col justify-between p-2 rounded-xl bg-white/[0.02] border border-white/5">
          <span class="text-[9px] uppercase tracking-wider text-slate-400 font-bold">6. Sobretiempo & Panne</span>
          <span class="text-amber-300 font-black text-sm my-0.5">
            +{{ totFlota.horas_sobretiempo }}h ST
          </span>
          <span class="text-[10px]" :class="totFlota.horas_standby_gsp > 0 ? 'text-rose-400 font-bold' : 'text-slate-500'">
            {{ totFlota.horas_standby_gsp > 0 ? `Pérdida GSP: ${totFlota.horas_standby_gsp}h` : '0h pérdida GSP' }}
          </span>
        </div>
      </div>

      <!-- CAPA 2 (FLOTA): HISTOGRAMA 5 TRAMOS + PANEL RENTABILIDAD & PRODUCTIVIDAD -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <!-- GRÁFICO 2A: HISTOGRAMA DE SALUD Y USO DE FLOTA (5 TRAMOS) -->
        <div class="lg:col-span-4 bg-[#0f1629] border border-white/10 rounded-2xl p-4 shadow-xl flex flex-col">
          <div class="flex items-start justify-between gap-2 mb-2">
            <div>
              <h2 class="text-xs font-black uppercase tracking-wider text-white">
                Distribución de Salud y Uso ({{ totFlota.total_equipos }} Equipos)
              </h2>
              <p class="text-[11px] text-slate-400">
                Separa máquinas productivas, patio sin costo y parados con gasto (clic para filtrar)
              </p>
            </div>
            <button
              v-if="tramoFlotaActivo"
              @click="tramoFlotaActivo = null"
              class="px-2 py-1 rounded-lg bg-amber-500/20 text-amber-300 text-[10px] font-bold flex items-center gap-1 shrink-0"
            >
              <span>Todos</span>
              <X class="w-3 h-3" />
            </button>
          </div>

          <div ref="refChartHistograma" class="w-full h-[320px]"></div>
        </div>

        <!-- GRÁFICO 2B: PANEL ANALÍTICO DE RENTABILIDAD Y PRODUCTIVIDAD (4 VISTAS) -->
        <div class="lg:col-span-8 bg-[#0f1629] border border-white/10 rounded-2xl p-4 shadow-xl flex flex-col">
          <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-2">
            <div>
              <h2 class="text-xs font-black uppercase tracking-wider text-white">
                {{ tituloGraficoRentabilidad }}
              </h2>
              <p class="text-[11px] text-slate-400">
                {{ subtituloGraficoRentabilidad }}
              </p>
            </div>

            <div class="flex flex-wrap items-center gap-1.5">
              <div v-if="modoGraficoFlota === 'pareto'" class="flex items-center bg-[#070b14] border border-white/10 rounded-xl p-1">
                <button
                  @click="modoPareto = 'equipos'"
                  class="px-2 py-0.5 rounded-lg text-[10px] font-bold"
                  :class="modoPareto === 'equipos' ? 'bg-slate-700 text-white' : 'text-slate-400'"
                >
                  Por Equipo
                </button>
                <button
                  @click="modoPareto = 'categorias'"
                  class="px-2 py-0.5 rounded-lg text-[10px] font-bold"
                  :class="modoPareto === 'categorias' ? 'bg-slate-700 text-white' : 'text-slate-400'"
                >
                  Por Categoría
                </button>
              </div>

              <div class="flex items-center bg-[#070b14] border border-white/10 rounded-xl p-1">
                <button
                  @click="modoGraficoFlota = 'productividad'"
                  class="px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all"
                  :class="modoGraficoFlota === 'productividad' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'"
                >
                  Productividad $/hr
                </button>
                <button
                  @click="modoGraficoFlota = 'divergente'"
                  class="px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all"
                  :class="modoGraficoFlota === 'divergente' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'"
                >
                  Héroes vs Costos
                </button>
                <button
                  @click="modoGraficoFlota = 'pareto'"
                  class="px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all"
                  :class="modoGraficoFlota === 'pareto' ? 'bg-amber-600 text-white' : 'text-slate-400 hover:text-white'"
                >
                  Pareto 80/20
                </button>
                <button
                  @click="modoGraficoFlota = 'cuadrantes'"
                  class="px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all"
                  :class="modoGraficoFlota === 'cuadrantes' ? 'bg-purple-600 text-white' : 'text-slate-400 hover:text-white'"
                >
                  Matriz $/hr vs Uso
                </button>
              </div>
            </div>
          </div>

          <div ref="refChartRentabilidad" class="w-full h-[320px]"></div>
        </div>
      </div>

      <!-- CAPA 3 (FLOTA): DRILL-DOWN INTERACTIVO DE EQUIPOS -->
      <div class="bg-[#0f1629] border border-white/10 rounded-2xl overflow-hidden shadow-xl">
        <div class="p-4 border-b border-white/10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div class="flex flex-wrap items-center gap-2">
            <h3 class="text-xs font-black uppercase tracking-wider text-white">
              Detalle por Equipo ({{ equiposFlotaFiltrados.length }} en vista)
            </h3>

            <!-- Chips de Cross-Filter activos -->
            <span
              v-if="tramoFlotaObj"
              class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30"
            >
              <Filter class="w-3 h-3" />
              {{ tramoFlotaObj.label }} ({{ tramoFlotaObj.count }})
              <button @click="tramoFlotaActivo = null" class="hover:text-white"><X class="w-3 h-3" /></button>
            </span>

            <span
              v-if="patenteSeleccionada"
              class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold bg-cyan-500/20 text-cyan-300 border border-cyan-500/30"
            >
              Patente: {{ patenteSeleccionada }}
              <button @click="patenteSeleccionada = null" class="hover:text-white"><X class="w-3 h-3" /></button>
            </span>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <select
              v-model="filtroCatFlota"
              class="bg-[#070b14] border border-white/10 rounded-xl px-3 py-1.5 text-xs text-white focus:outline-none"
            >
              <option value="TODOS">Todas las categorías</option>
              <option v-for="c in categoriasFlota" :key="c" :value="c">{{ c }}</option>
            </select>

            <input
              v-model="busquedaFlota"
              type="text"
              placeholder="Buscar patente o modelo..."
              class="bg-[#070b14] border border-white/10 rounded-xl px-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none w-44"
            />

            <label
              v-if="!tramoFlotaActivo"
              class="flex items-center gap-1.5 bg-[#070b14] border border-white/10 rounded-xl px-3 py-1.5 cursor-pointer select-none"
            >
              <input v-model="soloConMovimiento" type="checkbox" class="accent-cyan-400 rounded" />
              <span class="text-[11px] font-semibold text-slate-300">Ocultar inactivos $0</span>
            </label>

            <button
              @click="modoEdicionCostosFijos = !modoEdicionCostosFijos; editandoCostoEqId = null"
              class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-all"
              :class="modoEdicionCostosFijos ? 'bg-amber-500 text-black border-amber-400' : 'bg-[#070b14] text-slate-300 border-white/10 hover:text-white'"
            >
              <Pencil class="w-3.5 h-3.5" />
              <span>{{ modoEdicionCostosFijos ? 'Cerrar Edición Fijos' : 'Editar Costos Fijos' }}</span>
            </button>
          </div>
        </div>

        <div class="overflow-x-auto max-h-[560px]">
          <table class="w-full text-left text-xs border-collapse">
            <thead class="bg-[#070b14] text-slate-400 text-[10px] uppercase tracking-wider font-bold border-b border-white/10 sticky top-0 z-10">
              <tr>
                <th class="py-2.5 px-4 cursor-pointer hover:text-white" @click="ordenarFlota('patente')">Equipo</th>
                <th class="py-2.5 px-3 text-center cursor-pointer hover:text-white" @click="ordenarFlota('utilizacion_pct')">Utilización</th>
                <th class="py-2.5 px-3 text-right cursor-pointer hover:text-white" @click="ordenarFlota('productividad_hora')">Prod. $/hr</th>
                <th class="py-2.5 px-3 text-right cursor-pointer hover:text-white" @click="ordenarFlota('produccion_dia')">Prod. $/día</th>
                <th class="py-2.5 px-3 text-center cursor-pointer hover:text-white" @click="ordenarFlota('factor_eficiencia_cobro_pct')">Eficiencia Horas</th>
                <th class="py-2.5 px-3 text-right cursor-pointer hover:text-white" @click="ordenarFlota('produccion_neta')">Producción Total</th>
                <th class="py-2.5 px-3 text-right cursor-pointer hover:text-white" @click="ordenarFlota('costo_operacional')">Operación (ITS)</th>
                <th class="py-2.5 px-3 text-right cursor-pointer hover:text-white" @click="ordenarFlota('costo_mantenimiento')">Mantención</th>
                <th class="py-2.5 px-3 text-right cursor-pointer hover:text-white" @click="ordenarFlota('costo_fijo_mensual')">Fijo/Mes</th>
                <th class="py-2.5 px-3 text-right cursor-pointer hover:text-white" @click="ordenarFlota('costo_total')">Costo Total</th>
                <th class="py-2.5 px-4 text-right cursor-pointer hover:text-white" @click="ordenarFlota('margen_neto')">Margen Neto</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-white/5">
              <tr
                v-for="eq in equiposFlotaPaginados"
                :key="eq.id_equipo"
                class="group hover:bg-white/[0.03] transition-colors"
              >
                <td class="py-2.5 px-4">
                  <div class="flex items-center gap-2">
                    <span class="w-2 h-2 rounded-full shrink-0" :class="dotTramoClass(eq)"></span>
                    <span class="font-mono font-bold text-white">{{ eq.patente }}</span>
                  </div>
                  <div class="text-[10px] text-slate-400 truncate max-w-[200px] pl-4" :title="eq.nombre_equipo">{{ eq.nombre_equipo }}</div>
                </td>

                <!-- Utilización -->
                <td class="py-2.5 px-3 text-center font-mono">
                  <template v-if="eq.dias_trabajados > 0">
                    <div class="font-black" :class="eq.utilizacion_pct >= 60 ? 'text-emerald-400' : (eq.utilizacion_pct >= 30 ? 'text-cyan-300' : 'text-amber-300')">
                      {{ eq.utilizacion_pct }}%
                    </div>
                    <div class="w-16 mx-auto bg-slate-800 h-1.5 rounded-full overflow-hidden mt-0.5">
                      <div
                        class="h-full rounded-full"
                        :class="eq.utilizacion_pct >= 60 ? 'bg-emerald-500' : (eq.utilizacion_pct >= 30 ? 'bg-cyan-500' : 'bg-amber-500')"
                        :style="{ width: `${Math.min(100, eq.utilizacion_pct)}%` }"
                      ></div>
                    </div>
                    <div class="text-[10px] text-slate-400 mt-0.5">{{ eq.dias_trabajados }}d · {{ eq.horas_facturables }}h</div>
                  </template>
                  <span v-else class="text-slate-600">0%</span>
                </td>

                <!-- Prod. $/hr (Tarifa realizada) -->
                <td class="py-2.5 px-3 text-right font-mono" :title="`Tarifa: ${fmtExacto(eq.productividad_hora)}/hr | Costo: ${fmtExacto(eq.costo_hora)}/hr | Margen: ${fmtExacto(eq.margen_hora)}/hr`">
                  <template v-if="eq.productividad_hora > 0">
                    <div class="font-bold text-emerald-400">{{ fmt(eq.productividad_hora) }}/h</div>
                    <div class="text-[10px] text-slate-400">
                      Costo: <span class="text-rose-300">{{ fmt(eq.costo_hora) }}</span> ·
                      <strong :class="eq.margen_hora >= 0 ? 'text-emerald-300' : 'text-rose-400'">{{ fmt(eq.margen_hora) }}</strong>
                    </div>
                  </template>
                  <span v-else-if="eq.costo_hora > 0" class="text-rose-400 font-mono text-[11px]">
                    Costo: {{ fmt(eq.costo_hora) }}/h
                  </span>
                  <span v-else class="text-slate-600">—</span>
                </td>

                <!-- Prod. $/día -->
                <td class="py-2.5 px-3 text-right font-mono" :title="`Rendimiento: ${fmtExacto(eq.produccion_dia)}/día | ${eq.horas_por_dia} hrs/jornada`">
                  <template v-if="eq.produccion_dia > 0">
                    <div class="font-bold text-cyan-300">{{ fmt(eq.produccion_dia) }}/d</div>
                    <div class="text-[10px] text-slate-400">{{ eq.horas_por_dia }} hrs/salida</div>
                  </template>
                  <span v-else class="text-slate-600">—</span>
                </td>

                <!-- Eficiencia Horas (Cobro vs Operadas) -->
                <td class="py-2.5 px-3 text-center font-mono">
                  <template v-if="eq.horas_operadas > 0 || eq.horas_facturables > 0">
                    <div class="font-bold" :class="eq.factor_eficiencia_cobro_pct >= 100 ? 'text-purple-300' : 'text-amber-300'">
                      {{ eq.factor_eficiencia_cobro_pct }}%
                    </div>
                    <div class="text-[10px] text-slate-400">
                      {{ eq.horas_facturables }}h fact / {{ eq.horas_operadas }}h op
                    </div>
                    <div v-if="eq.horas_sobretiempo > 0" class="text-[9px] text-amber-400">
                      +{{ eq.horas_sobretiempo }}h ST
                    </div>
                    <div v-if="eq.horas_standby_gsp > 0" class="text-[9px] text-rose-400 font-bold">
                      Pérdida GSP: {{ eq.horas_standby_gsp }}h
                    </div>
                  </template>
                  <span v-else class="text-slate-600">—</span>
                </td>

                <!-- Producción con micro-barra -->
                <td class="py-2.5 px-3 text-right font-mono min-w-[125px]" :title="fmtExacto(eq.produccion_neta)">
                  <template v-if="eq.produccion_neta > 0">
                    <div class="font-bold text-emerald-400">{{ fmt(eq.produccion_neta) }}</div>
                    <div class="w-full bg-slate-800 h-1 rounded-full overflow-hidden mt-1">
                      <div class="h-full bg-emerald-500 rounded-full" :style="{ width: `${pctRel(eq.produccion_neta, maxProdEquipo)}%` }"></div>
                    </div>
                  </template>
                  <span v-else class="text-slate-600">—</span>
                </td>

                <!-- Costo Operación -->
                <td class="py-2.5 px-3 text-right font-mono" :title="fmtExacto(eq.costo_operacional)">
                  <span :class="eq.costo_operacional > 0 ? 'text-amber-300 font-semibold' : 'text-slate-600'">
                    {{ fmt(eq.costo_operacional, true) }}
                  </span>
                </td>

                <!-- Costo Mantención -->
                <td class="py-2.5 px-3 text-right font-mono" :title="fmtExacto(eq.costo_mantenimiento)">
                  <span :class="eq.costo_mantenimiento > 0 ? 'text-orange-300 font-semibold' : 'text-slate-600'">
                    {{ fmt(eq.costo_mantenimiento, true) }}
                  </span>
                </td>

                <!-- Costo Fijo Mensual (Edición Optimista sin recargar servidor) -->
                <td class="py-2.5 px-3 text-right font-mono">
                  <div v-if="modoEdicionCostosFijos || editandoCostoEqId === eq.id_equipo" class="flex items-center justify-end gap-1">
                    <input
                      :value="modoEdicionCostosFijos ? eq.costo_fijo_mensual : costoFijoDraft"
                      type="number"
                      min="0"
                      step="50000"
                      @change="(ev) => guardarCostoFijoOptimista(eq, ev.target.value)"
                      @keyup.esc="editandoCostoEqId = null"
                      class="w-28 bg-[#070b14] border border-amber-500/50 rounded-lg px-2 py-1 text-right text-xs text-white focus:outline-none focus:border-amber-400"
                    />
                    <button
                      v-if="!modoEdicionCostosFijos"
                      @click="editandoCostoEqId = null"
                      class="p-1 text-slate-400 hover:text-white"
                    >
                      <Check class="w-3.5 h-3.5 text-emerald-400" />
                    </button>
                  </div>
                  <div v-else class="inline-flex items-center justify-end gap-1.5">
                    <div class="text-right">
                      <div :class="eq.costo_fijo_mensual > 0 ? 'text-slate-200 font-semibold' : 'text-slate-600'">
                        {{ eq.costo_fijo_mensual > 0 ? `${fmt(eq.costo_fijo_mensual)}/m` : '—' }}
                      </div>
                      <div v-if="eq.costo_fijo_periodo > 0" class="text-[9px] text-slate-500">
                        Per: {{ fmt(eq.costo_fijo_periodo) }}
                      </div>
                    </div>
                    <button
                      @click="iniciarEdicionCostoFijo(eq)"
                      class="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-white/10 text-slate-400 hover:text-amber-300 transition-all"
                      title="Editar costo fijo mensual"
                    >
                      <Pencil class="w-3 h-3" />
                    </button>
                  </div>
                </td>

                <!-- Costo Total con mini-barra tricolor de composición -->
                <td class="py-2.5 px-3 text-right font-mono min-w-[115px]" :title="fmtExacto(eq.costo_total)">
                  <template v-if="eq.costo_total > 0">
                    <div class="font-bold text-rose-300">{{ fmt(eq.costo_total) }}</div>
                    <div class="w-full h-1 bg-slate-800 rounded-full overflow-hidden flex mt-1" title="Ámbar: Operación · Naranja: Mantención · Violeta: Fijo">
                      <div class="bg-amber-400 h-full" :style="{ width: `${(eq.costo_operacional / eq.costo_total) * 100}%` }"></div>
                      <div class="bg-orange-500 h-full" :style="{ width: `${(eq.costo_mantenimiento / eq.costo_total) * 100}%` }"></div>
                      <div class="bg-purple-400 h-full" :style="{ width: `${(eq.costo_fijo_periodo / eq.costo_total) * 100}%` }"></div>
                    </div>
                  </template>
                  <span v-else class="text-slate-600">—</span>
                </td>

                <!-- Margen Neto -->
                <td class="py-2.5 px-4 text-right font-mono" :title="fmtExacto(eq.margen_neto)">
                  <template v-if="eq.produccion_neta > 0 || eq.costo_total > 0">
                    <div class="font-black" :class="eq.margen_neto >= 0 ? 'text-emerald-400' : 'text-rose-400'">
                      {{ fmt(eq.margen_neto) }}
                    </div>
                    <div class="text-[10px]" :class="eq.margen_neto >= 0 ? 'text-emerald-300/75' : 'text-rose-300/80'">
                      {{ eq.margen_pct }}%
                    </div>
                  </template>
                  <span v-else class="text-slate-600">—</span>
                </td>
              </tr>

              <tr v-if="!cargando && equiposFlotaFiltrados.length === 0">
                <td colspan="11" class="py-8 text-center text-slate-500 italic">
                  Sin equipos para los filtros seleccionados.
                </td>
              </tr>
            </tbody>
            <tfoot v-if="equiposFlotaFiltrados.length > 0" class="bg-[#070b14] border-t border-white/15 font-mono text-xs font-black sticky bottom-0">
              <tr>
                <td class="py-3 px-4 text-amber-400 uppercase">Subtotal Vista ({{ equiposFlotaFiltrados.length }} eq.)</td>
                <td class="py-3 px-3 text-center text-cyan-300">{{ resumenFiltradoFlota.utilProm }}% prom.</td>
                <td class="py-3 px-3 text-right text-emerald-400" :title="fmtExacto(resumenFiltradoFlota.prodHoraProm)">
                  {{ fmt(resumenFiltradoFlota.prodHoraProm) }}/h
                </td>
                <td class="py-3 px-3 text-right text-cyan-300" :title="fmtExacto(resumenFiltradoFlota.prodDiaProm)">
                  {{ fmt(resumenFiltradoFlota.prodDiaProm) }}/d
                </td>
                <td class="py-3 px-3 text-center text-purple-300">
                  {{ resumenFiltradoFlota.eficCobro }}%
                </td>
                <td class="py-3 px-3 text-right text-emerald-400" :title="fmtExacto(resumenFiltradoFlota.prod)">{{ fmt(resumenFiltradoFlota.prod) }}</td>
                <td class="py-3 px-3 text-right text-amber-300" :title="fmtExacto(resumenFiltradoFlota.op)">{{ fmt(resumenFiltradoFlota.op, true) }}</td>
                <td class="py-3 px-3 text-right text-orange-300" :title="fmtExacto(resumenFiltradoFlota.mnt)">{{ fmt(resumenFiltradoFlota.mnt, true) }}</td>
                <td class="py-3 px-3 text-right text-slate-300" :title="fmtExacto(resumenFiltradoFlota.fijo)">{{ fmt(resumenFiltradoFlota.fijo, true) }}</td>
                <td class="py-3 px-3 text-right text-rose-300" :title="fmtExacto(resumenFiltradoFlota.costo)">{{ fmt(resumenFiltradoFlota.costo, true) }}</td>
                <td class="py-3 px-4 text-right" :class="resumenFiltradoFlota.margen >= 0 ? 'text-emerald-400' : 'text-rose-400'" :title="fmtExacto(resumenFiltradoFlota.margen)">
                  {{ fmt(resumenFiltradoFlota.margen) }}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>

        <!-- Expansor de filas para evitar sábana infinita por defecto -->
        <div v-if="equiposFlotaFiltrados.length > limiteFilasFlota" class="px-4 py-2.5 bg-[#070b14] border-t border-white/10 flex items-center justify-between text-xs">
          <span class="text-slate-400">
            Mostrando primeros <strong>{{ limiteFilasFlota }}</strong> de <strong>{{ equiposFlotaFiltrados.length }}</strong> equipos
          </span>
          <button
            @click="limiteFilasFlota = equiposFlotaFiltrados.length"
            class="px-3 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-white font-bold transition-all"
          >
            Mostrar los {{ equiposFlotaFiltrados.length }} equipos
          </button>
        </div>
      </div>
    </section>
  </div>
</template>

<script setup>
import { ref, computed, watch, nextTick, onMounted, onBeforeUnmount } from 'vue'
import Highcharts from 'highcharts'
import { BarChart3, RefreshCw, AlertTriangle, Target, Wrench, Layers, Filter, X, Pencil, Check, Download, Info } from 'lucide-vue-next'
import apiAxios from '../services/api'
import { navStore } from '../stores/navStore'

const hoy = new Date()
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const inicioMes = new Date(hoy.getFullYear(), hoy.getMonth(), 1)

// Contexto y filtros globales
const filtroEmpresa = ref(navStore.activeEmpresa || 9)
const empresasDisponibles = [
  { id: null, label: 'Todas' },
  { id: 9, label: 'Grúas San Pablo' },
  { id: 11, label: 'Royal Rental' },
  { id: 7, label: 'Bestmaq' },
  { id: 8, label: 'Logística Sur' }
]
const presetsPeriodo = [
  { id: 'mes', label: 'Mes actual' },
  { id: '30d', label: 'Últimos 30d' },
  { id: 'trim', label: 'Trimestre' },
  { id: 'anio', label: 'Todo 2026' }
]

const presetActivo = ref('mes')
const fechaDesde = ref(iso(inicioMes))
const fechaHasta = ref(iso(hoy))
const incluirInternos = ref(false)
const modoMoneda = ref('compacto') // 'compacto' | 'exacto'
const vistaActiva = ref('ambas') // 'comercial' | 'flota' | 'ambas'

// Controles analíticos e interactividad (Cross-Filtering)
const lenteEjecutivos = ref('cierre') // 'cierre' | 'caja'
const ejecutivoSeleccionado = ref(null)

const tramoFlotaActivo = ref(null)
const patenteSeleccionada = ref(null)
const modoGraficoFlota = ref('productividad') // 'productividad' | 'divergente' | 'pareto' | 'cuadrantes'
const modoPareto = ref('equipos') // 'equipos' | 'categorias'

const filtroCatFlota = ref('TODOS')
const busquedaFlota = ref('')
const soloConMovimiento = ref(true)
const sortKeyFlota = ref('margen_neto')
const sortAscFlota = ref(false)
const limiteFilasFlota = ref(15)

const modoEdicionCostosFijos = ref(false)
const editandoCostoEqId = ref(null)
const costoFijoDraft = ref(0)

// Estado de datos
const cargando = ref(false)
const errorMsg = ref('')
const periodoInfo = ref({ desde: fechaDesde.value, hasta: fechaHasta.value, dias_habiles: 22, dias_calendario: 30 })
const totCom = ref({
  cotizaciones_count: 0, monto_cotizado_neto: 0, ventas_count: 0, monto_vendido_neto: 0,
  ratio_cierre_pct: 0, ratio_monto_pct: 0, reports_count: 0, horas_reportadas: 0,
  monto_devengado_neto: 0, its_count: 0, monto_its_neto: 0, edp_count: 0, monto_edp_neto: 0,
  facturas_count: 0, monto_facturado_neto: 0, ratio_facturado_pct: 0,
  pendiente_facturar_total_neto: 0, pendiente_facturar_total_count: 0,
  pendiente_listo_facturar_neto: 0, pendiente_listo_facturar_count: 0,
  pendiente_espera_oc_neto: 0, pendiente_espera_oc_count: 0,
  pendiente_listo_facturar_pct: 0, pendiente_espera_oc_pct: 0
})
const ejecutivos = ref([])
const totFlota = ref({
  total_equipos: 0, equipos_activos: 0, produccion_neta: 0, costo_operacional: 0,
  costo_mantenimiento: 0, costo_fijo_periodo: 0, costo_total: 0,
  margen_neto: 0, margen_pct: 0, utilizacion_promedio_pct: 0,
  horas_facturables: 0, horas_operadas: 0, horas_sobretiempo: 0,
  horas_standby_cliente: 0, horas_standby_gsp: 0,
  productividad_hora_promedio: 0, costo_hora_promedio: 0, margen_hora_promedio: 0,
  produccion_dia_promedio: 0, horas_dia_promedio: 0, factor_eficiencia_cobro_pct: 0
})
const equiposFlota = ref([])

// Referencias DOM Highcharts (instancias fuera de Vue reactivity para máximo rendimiento)
const refChartEmbudo = ref(null)
const refChartEjecutivos = ref(null)
const refChartPendienteCat = ref(null)
const refChartPendienteEjec = ref(null)
const refChartHistograma = ref(null)
const refChartRentabilidad = ref(null)
const chartInstances = {
  embudo: null,
  ejecutivos: null,
  pendienteCat: null,
  pendienteEjec: null,
  histograma: null,
  rentabilidad: null
}
let resizeObs = null

// ─── FORMATEADORES EJECUTIVOS ───
const fmtExacto = (v) => {
  const n = Math.round(Number(v || 0))
  return (n < 0 ? '-$' : '$') + Math.abs(n).toLocaleString('es-CL')
}

const fmtCompacto = (v) => {
  const n = Math.round(Number(v || 0))
  const sign = n < 0 ? '-' : ''
  const abs = Math.abs(n)
  if (abs >= 1_000_000_000) return `${sign}$${(abs / 1_000_000_000).toFixed(2).replace('.', ',')}MM`
  if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(1).replace('.', ',')}M`
  if (abs >= 1_000) return `${sign}$${Math.round(abs / 1_000)}k`
  return `${sign}$${abs}`
}

const fmt = (v, zeroDash = false) => {
  const n = Math.round(Number(v || 0))
  if (zeroDash && n === 0) return '—'
  return modoMoneda.value === 'compacto' ? fmtCompacto(n) : fmtExacto(n)
}

const pctRel = (val, max) => (max > 0 ? Math.min(100, Math.round((Number(val || 0) / max) * 100)) : 0)
const pctSobreVenta = (val) => (totCom.value.monto_vendido_neto > 0 ? Number(((Number(val || 0) / totCom.value.monto_vendido_neto) * 100).toFixed(1)) : 0)

// ─── COMPUTEDS DE NEGOCIO (PULSO Y COMERCIAL) ───
const kpisPulso = computed(() => {
  const dev = Number(totCom.value.monto_devengado_neto || 0)
  const edp = Number(totCom.value.monto_edp_neto || 0)
  const fact = Number(totCom.value.monto_facturado_neto || 0)
  const devengadoSinFacturar = Math.max(0, dev - fact)
  const sinEdp = Math.max(0, dev - edp)
  const enEdpSinFacturar = Math.max(0, edp - fact)
  const devengadoSinFacturarPct = dev > 0 ? Number(((devengadoSinFacturar / dev) * 100).toFixed(1)) : 0
  return { devengadoSinFacturar, sinEdp, enEdpSinFacturar, devengadoSinFacturarPct }
})

const ejecutivoObjSeleccionado = computed(() =>
  ejecutivos.value.find((e) => e.ejecutivo_key === ejecutivoSeleccionado.value) || null
)

const fuenteEmbudo = computed(() => ejecutivoObjSeleccionado.value || totCom.value)

const etapasEmbudo = computed(() => {
  const s = fuenteEmbudo.value
  const raw = [
    { nombre: '1. Cotizado', monto: Number(s.monto_cotizado_neto || 0), count: `${s.cotizaciones_count || 0} cot.`, color: '#64748b' },
    { nombre: '2. Materializado', monto: Number(s.monto_vendido_neto || 0), count: `${s.ventas_count || 0} vtas.`, color: '#3b82f6' },
    { nombre: '3. Devengado', monto: Number(s.monto_devengado_neto || 0), count: `${s.reports_count || 0} rep.`, color: '#06b6d4' },
    { nombre: '4. Con ITS', monto: Number(s.monto_its_neto || 0), count: `${s.its_count || 0} ITS`, color: '#6366f1' },
    { nombre: '5. Con EDP', monto: Number(s.monto_edp_neto || 0), count: `${s.edp_count || 0} EDP`, color: '#a855f7' },
    { nombre: '6. Facturado', monto: Number(s.monto_facturado_neto || 0), count: `${s.facturas_count || 0} DTE`, color: '#10b981' }
  ]
  return raw.map((et, i) => {
    const prev = i === 0 ? et.monto : raw[i - 1].monto
    const fuga = i === 0 ? 0 : Math.max(0, prev - et.monto)
    const pctPaso = prev > 0 ? Number(((et.monto / prev) * 100).toFixed(1)) : (et.monto > 0 ? 100 : 0)
    return { ...et, fuga, pctPaso, prevNombre: i > 0 ? raw[i - 1].nombre : '' }
  })
})

const mayorFugaEmbudo = computed(() => {
  let max = { perdida: 0, transicion: '', pctCaida: 0 }
  for (let i = 1; i < etapasEmbudo.value.length; i++) {
    const cur = etapasEmbudo.value[i]
    const prev = etapasEmbudo.value[i - 1]
    if (cur.fuga > max.perdida && prev.monto > 0) {
      max = {
        perdida: cur.fuga,
        transicion: `${prev.nombre.slice(3)} ➔ ${cur.nombre.slice(3)}`,
        pctCaida: Number(((cur.fuga / prev.monto) * 100).toFixed(0))
      }
    }
  }
  return max
})

const maxVentaEjecutivo = computed(() => Math.max(1, ...ejecutivos.value.map((e) => Number(e.monto_vendido_neto || 0))))
const ejecutivosTabla = computed(() => ejecutivos.value)

const toggleEjecutivo = (key) => {
  ejecutivoSeleccionado.value = ejecutivoSeleccionado.value === key ? null : key
}

// ─── COMPUTEDS DE FLOTA (5 TRAMOS DE SALUD + PARETO + FILTROS) ───
const clasificarTramoEquipo = (eq) => {
  const u = Number(eq.utilizacion_pct || 0)
  const c = Number(eq.costo_total || 0)
  const p = Number(eq.produccion_neta || 0)
  if (u === 0 && p === 0 && c > 0) return 'PARADOS_CON_COSTO'
  if (u === 0 && p === 0 && c === 0) return 'SIN_MOVIMIENTO'
  if (u < 30) return 'SUBUTILIZADOS'
  if (u < 70) return 'OPERACION_MEDIA'
  return 'ALTA_DEMANDA'
}

const dotTramoClass = (eq) => {
  const t = clasificarTramoEquipo(eq)
  if (t === 'PARADOS_CON_COSTO') return 'bg-rose-500'
  if (t === 'SIN_MOVIMIENTO') return 'bg-slate-600'
  if (t === 'SUBUTILIZADOS') return 'bg-amber-400'
  if (t === 'OPERACION_MEDIA') return 'bg-cyan-400'
  return 'bg-emerald-400'
}

const tramosHistograma = computed(() => {
  const defs = [
    { id: 'PARADOS_CON_COSTO', label: 'Parados c/Costo (0%)', color: '#ef4444', count: 0, margen: 0 },
    { id: 'SIN_MOVIMIENTO', label: 'Sin Movimiento (0%)', color: '#475569', count: 0, margen: 0 },
    { id: 'SUBUTILIZADOS', label: 'Subutilizados (1-29%)', color: '#f59e0b', count: 0, margen: 0 },
    { id: 'OPERACION_MEDIA', label: 'Uso Medio (30-69%)', color: '#06b6d4', count: 0, margen: 0 },
    { id: 'ALTA_DEMANDA', label: 'Alta Demanda (70%+)', color: '#10b981', count: 0, margen: 0 }
  ]
  const map = new Map(defs.map((d) => [d.id, d]))
  for (const eq of equiposFlota.value) {
    const bucket = map.get(clasificarTramoEquipo(eq))
    if (bucket) {
      bucket.count += 1
      bucket.margen += Number(eq.margen_neto || 0)
    }
  }
  return defs
})

const conteoParadosConCosto = computed(() => tramosHistograma.value.find((t) => t.id === 'PARADOS_CON_COSTO')?.count || 0)
const tramoFlotaObj = computed(() => tramosHistograma.value.find((t) => t.id === tramoFlotaActivo.value) || null)

const categoriasFlota = computed(() => [...new Set(equiposFlota.value.map((e) => e.categoria).filter(Boolean))].sort())
const maxProdEquipo = computed(() => Math.max(1, ...equiposFlota.value.map((e) => Number(e.produccion_neta || 0))))

const tituloGraficoRentabilidad = computed(() => {
  if (modoGraficoFlota.value === 'productividad') return 'Ranking de Productividad Horaria ($/hr Producido vs $/hr Costo)'
  if (modoGraficoFlota.value === 'divergente') return 'Héroes vs Destructores de Margen (Producción vs Costos)'
  if (modoGraficoFlota.value === 'pareto') return `Curva de Pareto 80/20 de Producción (${modoPareto.value === 'equipos' ? 'Equipos Activos' : 'Categorías'})`
  return 'Matriz de Productividad: Utilización (%) vs Tarifa Realizada ($/hr)'
})

const subtituloGraficoRentabilidad = computed(() => {
  if (modoGraficoFlota.value === 'productividad') return 'Tarifa real de cobro por hora trabajada vs costo por hora de cada grúa activa (clic para aislar)'
  if (modoGraficoFlota.value === 'divergente') return 'Top 12 equipos más rentables + equipos con margen negativo (clic en barra para aislar)'
  if (modoGraficoFlota.value === 'pareto') return 'Identifica qué pocos activos o familias concentran el 80% de la producción'
  const activos = equiposFlota.value.filter((e) => e.produccion_neta > 0 || e.costo_total > 0 || e.dias_trabajados > 0).length
  const excluidos = Math.max(0, equiposFlota.value.length - activos)
  return `Mostrando ${activos} equipos con actividad (burbuja = producción total, color = margen neto)`
})

const equiposFlotaFiltrados = computed(() => {
  const q = busquedaFlota.value.trim().toLowerCase()
  const list = equiposFlota.value.filter((e) => {
    if (patenteSeleccionada.value && e.patente !== patenteSeleccionada.value) return false
    if (tramoFlotaActivo.value && clasificarTramoEquipo(e) !== tramoFlotaActivo.value) return false
    if (filtroCatFlota.value !== 'TODOS' && e.categoria !== filtroCatFlota.value) return false
    if (!tramoFlotaActivo.value && !patenteSeleccionada.value && soloConMovimiento.value && e.produccion_neta === 0 && e.costo_total === 0 && e.dias_trabajados === 0) {
      return false
    }
    if (q) {
      return (e.patente || '').toLowerCase().includes(q) || (e.nombre_equipo || '').toLowerCase().includes(q) || (e.categoria || '').toLowerCase().includes(q)
    }
    return true
  })

  const k = sortKeyFlota.value
  const dir = sortAscFlota.value ? 1 : -1
  return [...list].sort((a, b) => {
    if (typeof a[k] === 'string') return a[k].localeCompare(b[k]) * dir
    return (Number(a[k] || 0) - Number(b[k] || 0)) * dir
  })
})

const equiposFlotaPaginados = computed(() => equiposFlotaFiltrados.value.slice(0, limiteFilasFlota.value))

const resumenFiltradoFlota = computed(() => {
  const list = equiposFlotaFiltrados.value
  const acc = list.reduce(
    (t, e) => {
      t.prod += e.produccion_neta
      t.op += e.costo_operacional
      t.mnt += e.costo_mantenimiento
      t.fijo += e.costo_fijo_periodo
      t.costo += e.costo_total
      t.margen += e.margen_neto
      t.util += e.utilizacion_pct
      t.horasFact += e.horas_facturables
      t.horasOp += e.horas_operadas
      t.dias += e.dias_trabajados
      return t
    },
    { prod: 0, op: 0, mnt: 0, fijo: 0, costo: 0, margen: 0, util: 0, horasFact: 0, horasOp: 0, dias: 0 }
  )
  const utilProm = list.length ? Number((acc.util / list.length).toFixed(1)) : 0
  const prodHoraProm = acc.horasFact > 0 ? Math.round(acc.prod / acc.horasFact) : 0
  const prodDiaProm = acc.dias > 0 ? Math.round(acc.prod / acc.dias) : 0
  const eficCobro = acc.horasOp > 0 ? Number(((acc.horasFact / acc.horasOp) * 100).toFixed(1)) : 0
  return { ...acc, utilProm, prodHoraProm, prodDiaProm, eficCobro }
})

const ordenarFlota = (key) => {
  if (sortKeyFlota.value === key) sortAscFlota.value = !sortAscFlota.value
  else { sortKeyFlota.value = key; sortAscFlota.value = false }
}

// ─── MOTOR DE GRÁFICOS HIGHCHARTS 12 (DARK THEME) ───
const baseTheme = {
  chart: { backgroundColor: 'transparent', style: { fontFamily: 'Inter, system-ui, sans-serif' } },
  title: { text: null },
  credits: { enabled: false },
  tooltip: {
    backgroundColor: '#070b14',
    borderColor: 'rgba(255,255,255,0.15)',
    borderRadius: 10,
    style: { color: '#f1f5f9', fontSize: '11px' }
  }
}

const mountOrUpdate = (key, elRef, options) => {
  const el = elRef.value
  if (!el) return
  if (chartInstances[key]) {
    chartInstances[key].destroy()
    chartInstances[key] = null
  }
  chartInstances[key] = Highcharts.chart(el, options)
}

const renderComercialCharts = () => {
  if (vistaActiva.value !== 'comercial' && vistaActiva.value !== 'ambas') return

  // 1A. Puente de Conversión y Fugas
  const steps = etapasEmbudo.value
  mountOrUpdate('embudo', refChartEmbudo, {
    ...baseTheme,
    chart: { ...baseTheme.chart, type: 'bar', marginLeft: 105, marginRight: 20 },
    xAxis: {
      categories: steps.map((s) => s.nombre),
      lineColor: 'rgba(255,255,255,0.08)',
      labels: { style: { color: '#cbd5e1', fontSize: '11px', fontWeight: '700' } }
    },
    yAxis: {
      min: 0,
      gridLineColor: 'rgba(255,255,255,0.05)',
      title: { text: null },
      labels: {
        style: { color: '#64748b', fontSize: '10px' },
        formatter() { return fmtCompacto(this.value) }
      }
    },
    legend: {
      enabled: true,
      itemStyle: { color: '#94a3b8', fontSize: '10px', fontWeight: '600' }
    },
    plotOptions: {
      series: { stacking: 'normal', borderWidth: 0, borderRadius: 4 }
    },
    tooltip: {
      ...baseTheme.tooltip,
      shared: true,
      formatter() {
        const idx = this.points?.[0]?.point?.index ?? 0
        const st = steps[idx]
        if (!st) return ''
        let html = `<b>${st.nombre}</b> (${st.count})<br/>Alcanzado: <b>${fmtExacto(st.monto)}</b> (${st.pctPaso}% etapa previa)`
        if (st.fuga > 0) html += `<br/><span style="color:#fb7185">Caída vs ${st.prevNombre}: -${fmtExacto(st.fuga)}</span>`
        return html
      }
    },
    series: [
      {
        name: 'Fuga / No convertido respecto a etapa previa',
        data: steps.map((s) => ({ y: s.fuga })),
        color: 'rgba(244, 63, 94, 0.22)'
      },
      {
        name: 'Monto Alcanzado',
        data: steps.map((s) => ({ y: s.monto, color: s.color, customCount: s.count, customPct: s.pctPaso })),
        dataLabels: {
          enabled: true,
          inside: false,
          style: { color: '#e2e8f0', fontSize: '10px', fontWeight: '700', textOutline: 'none' },
          formatter() { return `${fmtCompacto(this.y)} (${this.point.customPct}%)` }
        }
      }
    ]
  })

  // 1B. Ejecutivos (Lente Cierre Bullet vs Lente Caja)
  const ejs = ejecutivos.value
  const cats = ejs.map((e) => e.ejecutivo_nombre)
  if (lenteEjecutivos.value === 'cierre') {
    mountOrUpdate('ejecutivos', refChartEjecutivos, {
      ...baseTheme,
      chart: { ...baseTheme.chart, type: 'bar', marginLeft: 135, marginRight: 55 },
      xAxis: {
        categories: cats,
        lineColor: 'rgba(255,255,255,0.08)',
        labels: { style: { color: '#e2e8f0', fontSize: '11px', fontWeight: '700' } }
      },
      yAxis: {
        min: 0,
        gridLineColor: 'rgba(255,255,255,0.05)',
        title: { text: null },
        labels: { style: { color: '#64748b', fontSize: '10px' }, formatter() { return fmtCompacto(this.value) } }
      },
      legend: { itemStyle: { color: '#94a3b8', fontSize: '10px' } },
      plotOptions: {
        bar: { grouping: false, borderWidth: 0, cursor: 'pointer' },
        series: {
          point: {
            events: {
              click() {
                const ej = ejs[this.index]
                if (ej) toggleEjecutivo(ej.ejecutivo_key)
              }
            }
          }
        }
      },
      tooltip: {
        ...baseTheme.tooltip,
        shared: true,
        formatter() {
          const ej = ejs[this.points?.[0]?.point?.index ?? 0]
          if (!ej) return ''
          return `<b>${ej.ejecutivo_nombre}</b><br/>Cotizado: <b>${fmtExacto(ej.monto_cotizado_neto)}</b> (${ej.cotizaciones_count})<br/><span style="color:#60a5fa">Materializado: <b>${fmtExacto(ej.monto_vendido_neto)}</b> (${ej.ventas_count})</span><br/><span style="color:#34d399">Ratio Cierre: <b>${ej.ratio_cierre_pct}%</b> (${ej.ratio_monto_pct}% en $)</span>`
        }
      },
      series: [
        {
          name: 'Cotizado (Esfuerzo)',
          data: ejs.map((e) => e.monto_cotizado_neto),
          color: 'rgba(148, 163, 184, 0.22)',
          pointPadding: 0.08,
          borderRadius: 5
        },
        {
          name: 'Venta Materializada',
          data: ejs.map((e) => ({
            y: e.monto_vendido_neto,
            color: ejecutivoSeleccionado.value === e.ejecutivo_key ? '#f59e0b' : '#3b82f6',
            ratio: e.ratio_cierre_pct
          })),
          pointPadding: 0.26,
          borderRadius: 4,
          dataLabels: {
            enabled: true,
            style: { color: '#f8fafc', fontSize: '10px', fontWeight: '800', textOutline: 'none' },
            formatter() { return `${fmtCompacto(this.y)} · ${this.point.ratio}%` }
          }
        }
      ]
    })
  } else {
    mountOrUpdate('ejecutivos', refChartEjecutivos, {
      ...baseTheme,
      chart: { ...baseTheme.chart, type: 'bar', marginLeft: 135 },
      xAxis: {
        categories: cats,
        lineColor: 'rgba(255,255,255,0.08)',
        labels: { style: { color: '#e2e8f0', fontSize: '11px', fontWeight: '700' } }
      },
      yAxis: {
        min: 0,
        gridLineColor: 'rgba(255,255,255,0.05)',
        title: { text: null },
        labels: { style: { color: '#64748b', fontSize: '10px' }, formatter() { return fmtCompacto(this.value) } }
      },
      legend: { itemStyle: { color: '#94a3b8', fontSize: '10px' } },
      plotOptions: {
        bar: { borderWidth: 0, borderRadius: 3, cursor: 'pointer' },
        series: {
          point: {
            events: {
              click() {
                const ej = ejs[this.index]
                if (ej) toggleEjecutivo(ej.ejecutivo_key)
              }
            }
          }
        }
      },
      tooltip: {
        ...baseTheme.tooltip,
        shared: true,
        formatter() {
          const ej = ejs[this.points?.[0]?.point?.index ?? 0]
          if (!ej) return ''
          return `<b>${ej.ejecutivo_nombre}</b><br/>Devengado: <b>${fmtExacto(ej.monto_devengado_neto)}</b><br/>Con ITS: <b>${fmtExacto(ej.monto_its_neto)}</b> (${ej.its_count})<br/>Facturado: <b>${fmtExacto(ej.monto_facturado_neto)}</b> (${ej.facturas_count} DTE)`
        }
      },
      series: [
        { name: 'Devengado Terreno', data: ejs.map((e) => e.monto_devengado_neto), color: '#06b6d4' },
        { name: 'Con ITS', data: ejs.map((e) => e.monto_its_neto), color: '#6366f1' },
        { name: 'Facturado', data: ejs.map((e) => e.monto_facturado_neto), color: '#10b981' }
      ]
    })
  }

  // 1C-A. Apertura de Pendiente por Facturar (Barras Verticales de Magnitud en $ Neto y OTs)
  const srcPend = fuenteEmbudo.value
  const catsPend = [
    {
      nombre: 'Listo para Facturar',
      subtitulo: 'Con OC cargada o Exento de OC',
      monto: Number(srcPend.pendiente_listo_facturar_neto || 0),
      count: Number(srcPend.pendiente_listo_facturar_count || 0),
      pct: Number(srcPend.pendiente_listo_facturar_pct || 0),
      color: '#10b981'
    },
    {
      nombre: 'A la Espera de OC',
      subtitulo: 'Retenido esperando Orden de Compra cliente',
      monto: Number(srcPend.pendiente_espera_oc_neto || 0),
      count: Number(srcPend.pendiente_espera_oc_count || 0),
      pct: Number(srcPend.pendiente_espera_oc_pct || 0),
      color: '#f59e0b'
    }
  ]

  mountOrUpdate('pendienteCat', refChartPendienteCat, {
    ...baseTheme,
    chart: { ...baseTheme.chart, type: 'column', marginTop: 28, marginBottom: 38 },
    xAxis: {
      categories: catsPend.map((c) => c.nombre),
      lineColor: 'rgba(255,255,255,0.08)',
      labels: { style: { color: '#e2e8f0', fontSize: '11px', fontWeight: '700' } }
    },
    yAxis: {
      min: 0,
      gridLineColor: 'rgba(255,255,255,0.05)',
      title: { text: null },
      labels: {
        style: { color: '#64748b', fontSize: '10px' },
        formatter() { return fmtCompacto(this.value) }
      }
    },
    legend: { enabled: false },
    plotOptions: {
      column: {
        borderWidth: 0,
        borderRadius: 6,
        maxPointWidth: 78,
        dataLabels: {
          enabled: true,
          inside: false,
          style: { color: '#f8fafc', fontSize: '11px', fontWeight: '800', textOutline: 'none' },
          formatter() {
            return `${fmt(this.y)} · ${this.point.customCount} OTs`
          }
        }
      }
    },
    tooltip: {
      ...baseTheme.tooltip,
      formatter() {
        const item = catsPend[this.point.index]
        if (!item) return ''
        return `<b>${item.nombre}</b><br/>` +
               `<span style="color:#94a3b8">${item.subtitulo}</span><br/>` +
               `Magnitud Neta: <b>${fmtExacto(item.monto)}</b><br/>` +
               `Servicios / OTs: <b>${item.count} OTs</b> (${item.pct}% del pendiente)`
      }
    },
    series: [
      {
        name: 'Pendiente por Facturar',
        data: catsPend.map((c) => ({
          y: c.monto,
          color: c.color,
          customCount: c.count,
          customPct: c.pct
        }))
      }
    ]
  })

  // 1C-B. Pendiente por Facturar desglosado por Ejecutivo Comercial (Barras Horizontales Agrupadas)
  const ejsConPend = ejs.filter((e) => Number(e.pendiente_facturar_total_neto || 0) > 0)
  const ejsRenderPend = ejsConPend.length > 0 ? ejsConPend : ejs
  mountOrUpdate('pendienteEjec', refChartPendienteEjec, {
    ...baseTheme,
    chart: { ...baseTheme.chart, type: 'bar', marginLeft: 135, marginRight: 55 },
    xAxis: {
      categories: ejsRenderPend.map((e) => e.ejecutivo_nombre),
      lineColor: 'rgba(255,255,255,0.08)',
      labels: { style: { color: '#e2e8f0', fontSize: '11px', fontWeight: '700' } }
    },
    yAxis: {
      min: 0,
      gridLineColor: 'rgba(255,255,255,0.05)',
      title: { text: null },
      labels: {
        style: { color: '#64748b', fontSize: '10px' },
        formatter() { return fmtCompacto(this.value) }
      }
    },
    legend: { itemStyle: { color: '#94a3b8', fontSize: '10px', fontWeight: '600' } },
    plotOptions: {
      bar: {
        borderWidth: 0,
        borderRadius: 3,
        cursor: 'pointer',
        dataLabels: {
          enabled: true,
          style: { color: '#e2e8f0', fontSize: '10px', fontWeight: '700', textOutline: 'none' },
          formatter() {
            if (!this.y || this.y <= 0) return ''
            return `${fmtCompacto(this.y)} (${this.point.customCount})`
          }
        }
      },
      series: {
        point: {
          events: {
            click() {
              const ej = ejsRenderPend[this.index]
              if (ej) toggleEjecutivo(ej.ejecutivo_key)
            }
          }
        }
      }
    },
    tooltip: {
      ...baseTheme.tooltip,
      shared: true,
      formatter() {
        const ej = ejsRenderPend[this.points?.[0]?.point?.index ?? 0]
        if (!ej) return ''
        return `<b>${ej.ejecutivo_nombre}</b><br/>` +
               `Total Pendiente: <b>${fmtExacto(ej.pendiente_facturar_total_neto)}</b> (${ej.pendiente_facturar_total_count || 0} OTs)<br/>` +
               `<span style="color:#34d399">Listo para Facturar: <b>${fmtExacto(ej.pendiente_listo_facturar_neto)}</b> (${ej.pendiente_listo_facturar_count || 0} OTs)</span><br/>` +
               `<span style="color:#fbbf24">A la Espera de OC: <b>${fmtExacto(ej.pendiente_espera_oc_neto)}</b> (${ej.pendiente_espera_oc_count || 0} OTs)</span>`
      }
    },
    series: [
      {
        name: 'Listo para Facturar',
        color: '#10b981',
        data: ejsRenderPend.map((e) => ({
          y: Number(e.pendiente_listo_facturar_neto || 0),
          customCount: Number(e.pendiente_listo_facturar_count || 0)
        }))
      },
      {
        name: 'A la Espera de OC',
        color: '#f59e0b',
        data: ejsRenderPend.map((e) => ({
          y: Number(e.pendiente_espera_oc_neto || 0),
          customCount: Number(e.pendiente_espera_oc_count || 0)
        }))
      }
    ]
  })
}

const renderFlotaCharts = () => {
  if (vistaActiva.value !== 'flota' && vistaActiva.value !== 'ambas') return

  // 2A. Histograma 5 Tramos de Salud
  const tramos = tramosHistograma.value
  mountOrUpdate('histograma', refChartHistograma, {
    ...baseTheme,
    chart: { ...baseTheme.chart, type: 'bar', marginLeft: 135, marginRight: 50 },
    xAxis: {
      categories: tramos.map((t) => t.label),
      lineColor: 'rgba(255,255,255,0.08)',
      labels: { style: { color: '#cbd5e1', fontSize: '10px', fontWeight: '700' } }
    },
    yAxis: {
      min: 0,
      gridLineColor: 'rgba(255,255,255,0.05)',
      title: { text: null },
      labels: { style: { color: '#64748b', fontSize: '10px' } }
    },
    legend: { enabled: false },
    plotOptions: {
      bar: {
        borderWidth: 0,
        borderRadius: 5,
        minPointLength: 6,
        cursor: 'pointer',
        point: {
          events: {
            click() {
              const tr = tramos[this.index]
              if (tr) {
                patenteSeleccionada.value = null
                tramoFlotaActivo.value = tramoFlotaActivo.value === tr.id ? null : tr.id
                limiteFilasFlota.value = 25
              }
            }
          }
        }
      }
    },
    tooltip: {
      ...baseTheme.tooltip,
      formatter() {
        const tr = tramos[this.point.index]
        return `<b>${tr.label}</b><br/>Equipos: <b>${tr.count}</b><br/>Margen Neto Acumulado: <b>${fmtExacto(tr.margen)}</b><br/><i>Clic para filtrar tabla</i>`
      }
    },
    series: [
      {
        name: 'Equipos',
        data: tramos.map((t) => ({
          y: t.count,
          color: tramoFlotaActivo.value && tramoFlotaActivo.value !== t.id ? 'rgba(100,116,139,0.3)' : t.color,
          margen: t.margen
        })),
        dataLabels: {
          enabled: true,
          style: { color: '#f8fafc', fontSize: '10px', fontWeight: '800', textOutline: 'none' },
          formatter() {
            return `${this.y} eq.${this.point.margen !== 0 ? ' · ' + fmtCompacto(this.point.margen) : ''}`
          }
        }
      }
    ]
  })

  // 2B. Panel de Rentabilidad y Productividad (4 modos)
  if (modoGraficoFlota.value === 'productividad') {
    const conActividad = [...equiposFlota.value]
      .filter((e) => e.horas_facturables > 0 && e.produccion_neta > 0)
      .sort((a, b) => b.productividad_hora - a.productividad_hora)
      .slice(0, 15)

    mountOrUpdate('rentabilidad', refChartRentabilidad, {
      ...baseTheme,
      chart: { ...baseTheme.chart, type: 'bar', marginLeft: 105, marginRight: 55 },
      xAxis: {
        categories: conActividad.map((e) => e.patente),
        lineColor: 'rgba(255,255,255,0.08)',
        labels: { style: { color: '#e2e8f0', fontSize: '10px', fontWeight: '700', fontFamily: 'monospace' } }
      },
      yAxis: {
        min: 0,
        gridLineColor: 'rgba(255,255,255,0.06)',
        title: { text: null },
        labels: { style: { color: '#64748b', fontSize: '10px' }, formatter() { return fmtCompacto(this.value) + '/h' } }
      },
      legend: { itemStyle: { color: '#94a3b8', fontSize: '10px' } },
      plotOptions: {
        bar: { borderWidth: 0, borderRadius: 4, cursor: 'pointer' },
        series: {
          point: {
            events: {
              click() {
                const eq = conActividad[this.index]
                if (eq) {
                  tramoFlotaActivo.value = null
                  patenteSeleccionada.value = patenteSeleccionada.value === eq.patente ? null : eq.patente
                }
              }
            }
          }
        }
      },
      tooltip: {
        ...baseTheme.tooltip,
        shared: true,
        formatter() {
          const eq = conActividad[this.points?.[0]?.point?.index ?? 0]
          if (!eq) return ''
          return `<b>${eq.patente}</b> — ${eq.nombre_equipo}<br/>` +
                 `Jornada: <b>${eq.dias_trabajados}d</b> · <b>${eq.horas_facturables}h fact</b> (${eq.horas_operadas}h op)<br/>` +
                 `<span style="color:#34d399">Productividad: <b>${fmtExacto(eq.productividad_hora)}/hr</b></span> (${fmtExacto(eq.produccion_dia)}/día)<br/>` +
                 `<span style="color:#fb7185">Costo Unitario: <b>${fmtExacto(eq.costo_hora)}/hr</b></span><br/>` +
                 `<b>Margen Horario: ${fmtExacto(eq.margen_hora)}/hr (${eq.margen_pct}%)</b>`
        }
      },
      series: [
        {
          name: 'Prod. $/hr (Tarifa Real)',
          data: conActividad.map((e) => ({
            y: e.productividad_hora,
            color: patenteSeleccionada.value === e.patente ? '#f59e0b' : '#10b981'
          })),
          dataLabels: {
            enabled: true,
            style: { color: '#f8fafc', fontSize: '10px', fontWeight: '800', textOutline: 'none' },
            formatter() { return fmtCompacto(this.y) + '/h' }
          }
        },
        {
          name: 'Costo $/hr',
          data: conActividad.map((e) => e.costo_hora),
          color: 'rgba(244, 63, 94, 0.65)'
        }
      ]
    })
  } else if (modoGraficoFlota.value === 'divergente') {
    const conActividad = [...equiposFlota.value].filter((e) => e.produccion_neta > 0 || e.costo_total > 0)
    const positivos = conActividad.filter((e) => e.margen_neto > 0).sort((a, b) => b.margen_neto - a.margen_neto).slice(0, 12)
    const negativos = conActividad.filter((e) => e.margen_neto < 0).sort((a, b) => a.margen_neto - b.margen_neto).slice(0, 5).reverse()
    const seleccion = [...positivos, ...negativos]

    mountOrUpdate('rentabilidad', refChartRentabilidad, {
      ...baseTheme,
      chart: { ...baseTheme.chart, type: 'bar', marginLeft: 90, marginRight: 30 },
      xAxis: {
        categories: seleccion.map((e) => e.patente),
        lineColor: 'rgba(255,255,255,0.08)',
        labels: { style: { color: '#e2e8f0', fontSize: '10px', fontWeight: '700', fontFamily: 'monospace' } }
      },
      yAxis: {
        gridLineColor: 'rgba(255,255,255,0.06)',
        plotLines: [{ value: 0, color: 'rgba(255,255,255,0.35)', width: 1 }],
        title: { text: null },
        labels: { style: { color: '#64748b', fontSize: '10px' }, formatter() { return fmtCompacto(this.value) } }
      },
      legend: { itemStyle: { color: '#94a3b8', fontSize: '10px' } },
      plotOptions: {
        series: {
          stacking: 'normal',
          borderWidth: 0,
          borderRadius: 3,
          cursor: 'pointer',
          point: {
            events: {
              click() {
                const eq = seleccion[this.index]
                if (eq) {
                  tramoFlotaActivo.value = null
                  patenteSeleccionada.value = patenteSeleccionada.value === eq.patente ? null : eq.patente
                }
              }
            }
          }
        }
      },
      tooltip: {
        ...baseTheme.tooltip,
        shared: true,
        formatter() {
          const eq = seleccion[this.points?.[0]?.point?.index ?? 0]
          if (!eq) return ''
          return `<b>${eq.patente}</b> — ${eq.nombre_equipo}<br/><span style="color:#34d399">Producción: <b>${fmtExacto(eq.produccion_neta)}</b></span><br/><span style="color:#fb7185">Costo Total: <b>-${fmtExacto(eq.costo_total)}</b></span><br/><b>Margen Neto: ${fmtExacto(eq.margen_neto)} (${eq.margen_pct}%)</b>`
        }
      },
      series: [
        { name: 'Producción (+)', data: seleccion.map((e) => e.produccion_neta), color: '#10b981' },
        { name: 'Costo Total (-)', data: seleccion.map((e) => -e.costo_total), color: '#f43f5e' }
      ]
    })
  } else if (modoGraficoFlota.value === 'pareto') {
    let items = []
    if (modoPareto.value === 'equipos') {
      items = equiposFlota.value
        .filter((e) => e.produccion_neta > 0)
        .sort((a, b) => b.produccion_neta - a.produccion_neta)
        .slice(0, 20)
        .map((e) => ({ key: e.patente, label: e.patente, valor: e.produccion_neta, costo: e.costo_total, isCat: false }))
    } else {
      const catMap = new Map()
      for (const e of equiposFlota.value) {
        const k = e.categoria || 'OTROS'
        if (!catMap.has(k)) catMap.set(k, { key: k, label: k, valor: 0, costo: 0, isCat: true })
        catMap.get(k).valor += e.produccion_neta
        catMap.get(k).costo += e.costo_total
      }
      items = [...catMap.values()].filter((x) => x.valor > 0 || x.costo > 0).sort((a, b) => b.valor - a.valor)
    }

    const totalProd = Math.max(1, items.reduce((s, x) => s + x.valor, 0))
    let acum = 0
    const pctAcum = items.map((x) => {
      acum += x.valor
      return Number(((acum / totalProd) * 100).toFixed(1))
    })

    mountOrUpdate('rentabilidad', refChartRentabilidad, {
      ...baseTheme,
      chart: { ...baseTheme.chart },
      xAxis: {
        categories: items.map((x) => x.label),
        labels: { style: { color: '#cbd5e1', fontSize: '10px', fontWeight: '700' } }
      },
      yAxis: [
        {
          min: 0,
          gridLineColor: 'rgba(255,255,255,0.05)',
          title: { text: null },
          labels: { style: { color: '#64748b', fontSize: '10px' }, formatter() { return fmtCompacto(this.value) } }
        },
        {
          min: 0,
          max: 100,
          opposite: true,
          gridLineWidth: 0,
          plotLines: [{ value: 80, color: '#f59e0b', dashStyle: 'ShortDash', width: 1.5, label: { text: '80%', style: { color: '#f59e0b', fontSize: '10px', fontWeight: '700' } } }],
          title: { text: null },
          labels: { format: '{value}%', style: { color: '#f59e0b', fontSize: '10px' } }
        }
      ],
      legend: { itemStyle: { color: '#94a3b8', fontSize: '10px' } },
      plotOptions: {
        series: {
          cursor: 'pointer',
          point: {
            events: {
              click() {
                const it = items[this.index]
                if (!it) return
                if (it.isCat) filtroCatFlota.value = filtroCatFlota.value === it.key ? 'TODOS' : it.key
                else patenteSeleccionada.value = patenteSeleccionada.value === it.key ? null : it.key
              }
            }
          }
        }
      },
      tooltip: {
        ...baseTheme.tooltip,
        shared: true
      },
      series: [
        { name: 'Producción', type: 'column', data: items.map((x) => x.valor), color: '#3b82f6', borderRadius: 4, borderWidth: 0 },
        ...(modoPareto.value === 'categorias'
          ? [{ name: 'Costo Total', type: 'column', data: items.map((x) => x.costo), color: '#f43f5e', borderRadius: 4, borderWidth: 0 }]
          : []),
        { name: '% Acumulado Pareto', type: 'spline', yAxis: 1, data: pctAcum, color: '#f59e0b', marker: { radius: 3 } }
      ]
    })
  } else {
    // Matriz $/hr vs Uso (Scatter): Utilización % (X) vs Productividad Horaria $/hr (Y)
    const pts = equiposFlota.value
      .filter((e) => e.horas_facturables > 0 && e.produccion_neta > 0)
      .map((e) => ({
        x: e.utilizacion_pct,
        y: e.productividad_hora,
        patente: e.patente,
        nombre: e.nombre_equipo,
        prod: e.produccion_neta,
        costo: e.costo_total,
        margen: e.margen_neto,
        costoHr: e.costo_hora,
        margenHr: e.margen_hora,
        horasFact: e.horas_facturables,
        horasOp: e.horas_operadas,
        color: e.margen_hora >= 0 ? (e.utilizacion_pct >= 30 ? '#10b981' : '#06b6d4') : '#ef4444'
      }))

    mountOrUpdate('rentabilidad', refChartRentabilidad, {
      ...baseTheme,
      chart: { ...baseTheme.chart, type: 'scatter', zoomType: 'xy' },
      xAxis: {
        min: 0,
        max: 100,
        gridLineWidth: 1,
        gridLineColor: 'rgba(255,255,255,0.04)',
        plotLines: [{ value: 30, color: 'rgba(255,255,255,0.2)', dashStyle: 'Dot', width: 1 }],
        title: { text: 'Utilización en días hábiles (%)', style: { color: '#94a3b8', fontSize: '10px' } },
        labels: { format: '{value}%', style: { color: '#94a3b8', fontSize: '10px' } }
      },
      yAxis: {
        gridLineColor: 'rgba(255,255,255,0.05)',
        plotLines: [{ value: totFlota.value.productividad_hora_promedio || 60000, color: '#f59e0b', dashStyle: 'ShortDash', width: 1.5, label: { text: 'Media Flota', style: { color: '#f59e0b', fontSize: '10px' } } }],
        title: { text: 'Tarifa Real de Cobro ($/hr)', style: { color: '#94a3b8', fontSize: '10px' } },
        labels: { style: { color: '#94a3b8', fontSize: '10px' }, formatter() { return fmtCompacto(this.value) + '/h' } }
      },
      legend: { enabled: false },
      plotOptions: {
        scatter: {
          cursor: 'pointer',
          marker: { radius: 7, symbol: 'circle' },
          dataLabels: {
            enabled: true,
            format: '{point.patente}',
            style: { color: '#cbd5e1', fontSize: '9px', fontWeight: '600', textOutline: 'none' },
            y: -8
          },
          point: {
            events: {
              click() {
                patenteSeleccionada.value = patenteSeleccionada.value === this.patente ? null : this.patente
              }
            }
          }
        }
      },
      tooltip: {
        ...baseTheme.tooltip,
        formatter() {
          const p = this.point
          return `<b>${p.patente}</b> — ${p.nombre}<br/>` +
                 `Utilización: <b>${p.x}%</b> (${p.horasFact}h fact / ${p.horasOp}h op)<br/>` +
                 `<span style="color:#34d399">Tarifa: <b>${fmtExacto(p.y)}/hr</b></span> · Costo: <b>${fmtExacto(p.costoHr)}/hr</b><br/>` +
                 `<b>Margen Horario: ${fmtExacto(p.margenHr)}/hr</b><br/>` +
                 `Producción Período: <b>${fmtExacto(p.prod)}</b>`
        }
      },
      series: [{ name: 'Equipos Activos', data: pts }]
    })
  }
}

const renderAllVisibleCharts = () => {
  nextTick(() => {
    renderComercialCharts()
    renderFlotaCharts()
  })
}

// ─── ACCIONES Y CARGA DE DATOS ───
const aplicarPreset = (id) => {
  presetActivo.value = id
  const now = new Date()
  fechaHasta.value = iso(now)
  if (id === 'mes') fechaDesde.value = iso(new Date(now.getFullYear(), now.getMonth(), 1))
  else if (id === '30d') { const d = new Date(now); d.setDate(d.getDate() - 29); fechaDesde.value = iso(d) }
  else if (id === 'trim') { const d = new Date(now); d.setDate(d.getDate() - 89); fechaDesde.value = iso(d) }
  else if (id === 'anio') fechaDesde.value = `${now.getFullYear()}-01-01`
  cargarDashboard()
}

const cambiarEmpresa = (id) => {
  filtroEmpresa.value = id
  navStore.activeEmpresa = id
  cargarDashboard()
}

const exportandoBI = ref(false)

const exportarExcelBI = async () => {
  if (exportandoBI.value) return
  exportandoBI.value = true
  errorMsg.value = ''
  try {
    const params = {
      alcance: 'historico',
      incluir_internos: incluirInternos.value ? 'true' : 'false'
    }
    if (filtroEmpresa.value) params.id_empresa = filtroEmpresa.value
    const response = await apiAxios.get('/operaciones/dashboard/exportar-bi-excel', {
      params,
      responseType: 'blob'
    })
    const disp = String(response.headers?.['content-disposition'] || '')
    const matchName = disp.match(/filename="?([^";]+)"?/i)
    const fileName = matchName?.[1] || `GSP_DataWarehouse_BI_v1.0_${iso(new Date())}.xlsx`
    const blob = new Blob([response.data], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    })
    const url = window.URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.setAttribute('download', fileName)
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.URL.revokeObjectURL(url)
  } catch (err) {
    if (err?.response?.status === 401) {
      return
    }
    errorMsg.value = 'No se pudo generar la planilla Data Warehouse BI (.xlsx). Verifique su sesión e intente nuevamente.'
    console.error('[EXPORTAR-BI-EXCEL]', err)
  } finally {
    exportandoBI.value = false
  }
}

const limpiarFechas = () => {
  fechaDesde.value = ''
  fechaHasta.value = ''
  presetActivo.value = 'todo'
  cargarDashboard()
}

const cargarDashboard = async () => {
  cargando.value = true
  errorMsg.value = ''
  try {
    if (fechaDesde.value && fechaHasta.value && fechaDesde.value > fechaHasta.value) {
      const tmp = fechaDesde.value
      fechaDesde.value = fechaHasta.value
      fechaHasta.value = tmp
    }
    const params = {
      incluir_internos: incluirInternos.value ? 'true' : 'false'
    }
    if (fechaDesde.value) params.desde = fechaDesde.value
    if (fechaHasta.value) params.hasta = fechaHasta.value
    if (!fechaDesde.value && !fechaHasta.value) params.todo = 'true'
    if (filtroEmpresa.value) params.id_empresa = filtroEmpresa.value
    const { data } = await apiAxios.get('/operaciones/dashboard/ejecutivo', { params })
    if (data?.success) {
      periodoInfo.value = data.periodo || periodoInfo.value
      totCom.value = data.comercial?.totales || totCom.value
      ejecutivos.value = data.comercial?.ejecutivos || []
      if (ejecutivoSeleccionado.value && !ejecutivos.value.some((e) => e.ejecutivo_key === ejecutivoSeleccionado.value)) {
        ejecutivoSeleccionado.value = null
      }
      totFlota.value = data.flota?.totales || totFlota.value
      equiposFlota.value = data.flota?.equipos || []
      renderAllVisibleCharts()
    } else {
      errorMsg.value = data?.message || 'No se pudo cargar el dashboard ejecutivo.'
    }
  } catch (err) {
    if (err?.response?.status === 401) {
      return
    }
    errorMsg.value = err?.response?.data?.error || err.message || 'Error cargando dashboard.'
  } finally {
    cargando.value = false
  }
}

// Edición optimista local de Costo Fijo Mensual (sin re-ejecutar las 7 queries del backend)
const iniciarEdicionCostoFijo = (eq) => {
  editandoCostoEqId.value = eq.id_equipo
  costoFijoDraft.value = Number(eq.costo_fijo_mensual || 0)
}

const recalcularTotalesFlotaLocal = () => {
  let prod = 0, op = 0, mnt = 0, fijo = 0, costo = 0, activos = 0, util = 0
  for (const eq of equiposFlota.value) {
    if (eq.dias_trabajados > 0) activos++
    prod += eq.produccion_neta
    op += eq.costo_operacional
    mnt += eq.costo_mantenimiento
    fijo += eq.costo_fijo_periodo
    costo += eq.costo_total
    util += eq.utilizacion_pct
  }
  const margen = prod - costo
  const hrsFact = Number(totFlota.value.horas_facturables || 0)
  const costoHrProm = hrsFact > 0 ? Math.round(costo / hrsFact) : 0
  const prodHrProm = totFlota.value.productividad_hora_promedio || (hrsFact > 0 ? Math.round(prod / hrsFact) : 0)
  totFlota.value = {
    ...totFlota.value,
    equipos_activos: activos,
    produccion_neta: prod,
    costo_operacional: op,
    costo_mantenimiento: mnt,
    costo_fijo_periodo: fijo,
    costo_total: costo,
    margen_neto: margen,
    margen_pct: prod > 0 ? Number(((margen / prod) * 100).toFixed(1)) : 0,
    utilizacion_promedio_pct: equiposFlota.value.length > 0 ? Number((util / equiposFlota.value.length).toFixed(1)) : 0,
    costo_hora_promedio: costoHrProm,
    margen_hora_promedio: prodHrProm - costoHrProm
  }
}

const guardarCostoFijoOptimista = async (eq, rawValue) => {
  const val = Math.max(0, Math.round(Number(rawValue || 0)))
  try {
    await apiAxios.patch(`/operaciones/dashboard/equipo/${eq.id_equipo}/costo-fijo`, { costo_fijo_mensual: val })
    const diasCal = Math.max(1, Number(periodoInfo.value.dias_calendario || 30))
    eq.costo_fijo_mensual = val
    eq.costo_fijo_periodo = Math.round(val * (diasCal / 30))
    eq.costo_total = eq.costo_operacional + eq.costo_mantenimiento + eq.costo_fijo_periodo
    eq.margen_neto = eq.produccion_neta - eq.costo_total
    eq.margen_pct = eq.produccion_neta > 0 ? Number(((eq.margen_neto / eq.produccion_neta) * 100).toFixed(1)) : (eq.costo_total > 0 ? -100 : 0)
    if (eq.horas_facturables > 0) {
      eq.costo_hora = Math.round(eq.costo_total / eq.horas_facturables)
      eq.margen_hora = (eq.productividad_hora || 0) - eq.costo_hora
    }
    editandoCostoEqId.value = null
    recalcularTotalesFlotaLocal()
    renderFlotaCharts()
  } catch (err) {
    errorMsg.value = 'No se pudo actualizar el costo fijo: ' + (err?.response?.data?.message || err.message)
  }
}

// Re-render reactivo de gráficos al cambiar controles visuales, moneda o selección
watch([vistaActiva, lenteEjecutivos, ejecutivoSeleccionado, modoMoneda], () => {
  nextTick(() => {
    renderComercialCharts()
    if (vistaActiva.value === 'flota' || vistaActiva.value === 'ambas') renderFlotaCharts()
    Object.values(chartInstances).forEach((c) => c && c.reflow())
  })
})

watch([modoGraficoFlota, modoPareto, tramoFlotaActivo], () => {
  nextTick(() => renderFlotaCharts())
})

watch(() => navStore.activeEmpresa, (nuevaEmp) => {
  const norm = nuevaEmp && Number(nuevaEmp) > 0 ? Number(nuevaEmp) : null
  if (filtroEmpresa.value !== norm) {
    filtroEmpresa.value = norm
    cargarDashboard()
  }
})

onMounted(() => {
  cargarDashboard()
  if (typeof ResizeObserver !== 'undefined') {
    resizeObs = new ResizeObserver(() => {
      Object.values(chartInstances).forEach((c) => c && c.reflow())
    })
    if (refChartEmbudo.value?.parentElement) resizeObs.observe(refChartEmbudo.value.parentElement)
  }
})

onBeforeUnmount(() => {
  if (resizeObs) resizeObs.disconnect()
  Object.keys(chartInstances).forEach((k) => {
    if (chartInstances[k]) {
      chartInstances[k].destroy()
      chartInstances[k] = null
    }
  })
})
</script>
