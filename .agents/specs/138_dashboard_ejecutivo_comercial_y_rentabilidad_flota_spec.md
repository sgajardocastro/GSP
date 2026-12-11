# SPEC-138: Dashboard Ejecutivo BI — Embudo Comercial & Productividad / Rentabilidad de Flota

- **Requerimiento Backlog:** `REQ-1189`, `REQ-1215` (Corte Temporal Estricto KPIs)
- **Fecha actualización:** 2026-12-03
- **Ambiente objetivo:** `DEV` (`sch_leangsp`, `/lg-gsp-dev/`) — previo a paso formal a `PROD`
- **Alcance:** Transformación integral del Dashboard principal (`/dashboard`) desde tablas planas tipo Excel hacia una experiencia ejecutiva de Business Intelligence (lectura en 5 segundos, *Progressive Disclosure* en 3 capas, gráficos interactivos Highcharts 12 con *cross-filtering* y *drill-down* limpio), con foco riguroso en la **Productividad Real de los Equipos**.

---

## 1. Arquitectura de Datos (Backend — `dashboardEjecutivoController.js`)

### 1.1 `GET /api/operaciones/dashboard/ejecutivo`
- **Parámetros:** `desde`, `hasta`, `id_empresa`, `incluir_internos`.
- **Perspectiva 1 — Comercial por Ejecutivo:**
  - Atribuido a `crm_v1.id_vendedor` / `crm_v1.vendedor_nombre` normalizado sin duplicados, con fallback a `id_usuario_creacion`.
  - Etapas cuantificadas: `Cotizado -> Materializado en Venta -> Devengado en Reports -> Con ITS -> Con EDP -> Facturado DTE`.
  - Ratios clave: `ratio_cierre_pct`, `ratio_monto_pct`, `ratio_facturado_pct`.
- **Perspectiva 2 — Flota & Productividad de Equipos:**
  - Extraído de `tedp_reporte_avance` (`horas_operadas`, `horas_facturables`, `horas_sobretiempo`, `horas_standby_cliente`, `horas_standby_gsp`), cruzado con `tpry_proyecto`, `tits_costo_operacional`, `tmnt_ot*` y `tequ_equipo.json_data->>'costo_fijo_mensual'`.
  - **Métricas por equipo (`equipos[]`):**
    - `dias_trabajados`: Conteo de días distintos con reports en el período.
    - `utilizacion_pct`: `(dias_trabajados / dias_habiles) * 100`.
    - `horas_facturables`: Horas cobrables (mínimo de jornada o base contractual + sobretiempo).
    - `horas_operadas`: Horas de operación efectiva de máquina.
    - `horas_sobretiempo`: Horas extra sobre la jornada pactada.
    - `horas_standby_cliente`: Horas de espera cobrables al mandante.
    - `horas_standby_gsp`: Horas muertas / fallas imputables a GSP (pérdida directa de productividad).
    - `produccion_neta`: Devengado acumulado en el período según reports y líneas comerciales.
    - `costo_operacional`: Costos de faena ITS (`tits_costo_operacional`).
    - `costo_mantenimiento`: Costos taller (`tmnt_ot*` repuestos, servicios externos, HH).
    - `costo_fijo_mensual`: Parámetro configurable en `json_data`.
    - `costo_fijo_periodo`: Prorrateo del costo fijo según días calendario del período.
    - `costo_total`: `costo_operacional + costo_mantenimiento + costo_fijo_periodo`.
    - `margen_neto`: `produccion_neta - costo_total`.
    - `margen_pct`: `(margen_neto / produccion_neta) * 100` (o `-100%` si no produjo y tuvo costos).
    - **Productividad Horaria (`$/hr`):** `produccion_neta / horas_facturables` (tarifa media efectiva realizada).
    - **Costo Horario (`$/hr`):** `costo_total / horas_facturables`.
    - **Margen Horario (`$/hr`):** `productividad_hora - costo_hora`.
    - **Productividad Diaria (`$/día`):** `produccion_neta / dias_trabajados`.
    - **Intensidad de Jornada (`hrs/día`):** `horas_facturables / dias_trabajados`.
    - **Factor Eficiencia Cobro (`%`):** `(horas_facturables / horas_operadas) * 100`.
  - **Totales y Promedios de Flota (`flota.totales`):**
    - `total_equipos`, `equipos_activos`, `produccion_neta`, `costo_total`, `margen_neto`, `margen_pct`.
    - `horas_facturables`, `horas_operadas`, `horas_sobretiempo`, `horas_standby_cliente`, `horas_standby_gsp`.
    - `productividad_hora_promedio`: `produccion_neta / horas_facturables`.
    - `costo_hora_promedio`: `costo_total / horas_facturables`.
    - `margen_hora_promedio`: `productividad_hora_promedio - costo_hora_promedio`.
    - `produccion_dia_promedio`: `produccion_neta / dias_trabajados_totales`.
    - `horas_dia_promedio`: `horas_facturables / dias_trabajados_totales`.

### 1.2 `PATCH /api/operaciones/dashboard/equipo/:id_equipo/costo-fijo`
- Persiste `costo_fijo_mensual` en `tequ_equipo.json_data`. El frontend aplica actualización optimista en memoria recalculando costos y márgenes de inmediato.

### 1.3 Gobernanza Estricta de Corte Temporal (`desde` .. `hasta`) — `REQ-1215` & Refuerzo `REQ-1235`
Para evitar la contaminación de KPIs con acumulados históricos al consultar rangos acotados (ej. `2026-12-01` al `2026-12-03`), cada entidad del endpoint `GET /api/operaciones/dashboard/ejecutivo` debe filtrarse y atribuirse **estrictamente por la fecha propia de su hito** dentro de `[desde, hasta]` usando zona horaria `America/Santiago` (`AT TIME ZONE 'America/Santiago'`) en campos timestamp:
1. **Cotizaciones y Ventas (`tpry_proyecto`):**
   - Sólo se contabilizan (`cotizaciones_count`, `monto_cotizado_neto`, `ventas_count`, `monto_vendido_neto`) los proyectos cuya fecha comercial (`to_char(COALESCE(p.fecha_plan_ini, p.fecha_creacion) AT TIME ZONE 'America/Santiago', 'YYYY-MM-DD')`) esté estrictamente dentro de `[desde, hasta]`.
   - Si un proyecto de un período anterior tiene movimiento operativo o financiero (Reports, ITS, EDP o DTE) dentro de `[desde, hasta]`, dicho movimiento se contabiliza en su respectiva etapa dentro del período **sin arrastrar ni sumar** la cotización ni la venta histórica al período consultado.
2. **Reports, Devengado en Terreno y Flota (`tedp_reporte_avance`):**
   - Filtrado SQL estricto: `COALESCE(r.estado_reporte, '') NOT IN ('ANULADO', 'JORNADA_EN_CURSO') AND COALESCE(r.es_reporte_interno, false) = false AND (r.fecha_reporte::date BETWEEN $1::date AND $2::date)`.
   - **Simetría de Internos en Flota (`REQ-1235`):** Cuando `incluir_internos = false`, `flota.equipos` y `flota.totales` deben excluir los reports pertenecientes a proyectos internos (`es_interno = true` o `INT-*`) o fuera de `proysMap` (`id_empresa`), manteniendo simetría 1:1 con `comercial`.
   - El monto devengado comercial del período se calcula estrictamente desde la producción de los reports del período (`calcularDevengadoLineaEquipo` sobre los reports de `[desde, hasta]`). Si `repsP.length === 0`, solo se considera `its.total_ingresos` como devengado del período cuando la OT no posee reports en períodos previos (evitando arrastrar producción de meses anteriores al Devengado del mes en curso por emisión tardía del ITS).
3. **Informes de Término de Servicio (`tits_informe_termino`):**
   - Filtrado SQL estricto: `COALESCE(estado_its, '') != 'ANULADO' AND (fecha_creacion AT TIME ZONE 'America/Santiago')::date BETWEEN $1::date AND $2::date`.
4. **Estados de Pago (`tedp_estado_pago`):**
   - Filtrado SQL estricto: `COALESCE(e.estado_edp, '') != 'ANULADO' AND COALESCE(e.naturaleza_edp, 'DE_COBRO') != 'INFORMATIVO' AND (COALESCE(e.fecha_corte_fin, e.fecha_emision) AT TIME ZONE 'America/Santiago')::date BETWEEN $1::date AND $2::date`.
   - Prohibición de imputación sintética: si no existen registros en `tedp_estado_pago` dentro de `[desde, hasta]` (`edpsP.length === 0`), **no** se deben contar ni sumar montos desde ITS concluidos como si fueran EDPs emitidos (`edp_count = 0`).
5. **Facturas DTE (`tedp_factura_dte`) y Costos Operacionales ITS (`tits_costo_operacional`):**
   - Prohibido el uso de cláusulas permisivas `fecha IS NULL OR ...` que inyectan registros sin fecha en todos los períodos.
   - `tedp_factura_dte`: exigir `d.fecha_emision IS NOT NULL AND d.fecha_emision::date BETWEEN $1::date AND $2::date`.
   - `tits_costo_operacional`: filtrar por `COALESCE(c.fecha, (it.fecha_creacion AT TIME ZONE 'America/Santiago')::date) BETWEEN $1::date AND $2::date` y `COALESCE(it.estado_its, '') != 'ANULADO'`.
6. **Cero Esquemas Hardcodeados y Eslabones E2E:**
   - Todas las consultas SQL en `dashboardEjecutivoController.js` deben omitir el prefijo de esquema (resuelto por `search_path`).
   - El frontend ([Dashboard.vue](file:///d:/SGajardo/Google%20Drive/Antigravity/Gr%C3%BAas%20San%20Pablo/Propuesta%20Gesti%C3%B3n%20Operaci%C3%B3n%20Gr%C3%BAas/ejecucion/frontend/src/views/Dashboard.vue)) ya envía `desde` y `hasta`, observa cambios globales de `navStore.activeEmpresa` y limpia `ejecutivoSeleccionado` al recargar período.

---

## 2. Arquitectura Visual UX/BI en 3 Capas (`Dashboard.vue`)

### 2.1 Apertura y Visibilidad Inmediata
- **Vista por Defecto:** `vistaActiva = 'ambas'` (Directorio Ejecutivo: ambas secciones visibles sin pestañas ocultas que escondan la flota).
- **Selectores Superiores:** Permiten conmutar al instante a foco exclusivo `1. Comercial` o `2. Flota & Productividad`.

### 2.2 Capa 1 — Pulso Global Fijo (5 KPIs Accionables)
1. **Venta Materializada:** Monto cerrado, ratio de cierre `%` y micro-barra sobre lo cotizado.
2. **Devengado en Terreno:** Producción ejecutada respaldada por `reports` y `horas`.
3. **Caja Atrapada por Liquidar:** Alerta ejecutiva en ámbar/rojo con desglose de caja sin ITS vs en proceso EDP/factura.
4. **Facturado Neto:** DTEs emitidos y `%` facturado sobre venta materializada.
5. **Productividad & Margen de Flota:** Margen `$` y `%` neto, desglose de equipos productivos vs parados con costo, y píldora de **`Productividad Media $/hr`**.

### 2.3 Capa 2 — Diagnóstico Visual (`Highcharts 12` + Cross-Filtering)

#### Mirada 1: Comercial & Caja
- **Gráfico 1A — Puente Horizontal de Conversión y Fugas:** Caudal en 6 etapas (`Cotizado -> Materializado -> Devengado -> ITS -> EDP -> Facturado`) con destaque del mayor freno y modo individual al hacer clic en un ejecutivo.
- **Gráfico 1B — Desempeño Comparativo por Ejecutivo:** Conmutable entre *Cierre Comercial* (Bullet superpuesto) y *Conversión a Caja* (Devengado vs ITS vs Facturado).

#### Mirada 2: Flota, Productividad & Rentabilidad
- **Gráfico 2A — Histograma de Salud y Uso (5 Tramos Clicables):**
  1. `Parados con Costo (0% uso · Costo > $0)` (Rojo)
  2. `Sin Movimiento (0% uso · $0 costo)` (Slate)
  3. `Subutilizados (1–29% uso)` (Ámbar)
  4. `Operación Media (30–69% uso)` (Cyan)
  5. `Alta Demanda (70–100% uso)` (Esmeralda)
- **Gráfico 2B — Panel Analítico de Productividad & Margen (4 Vistas Conmutables):**
  1. **Productividad Horaria (`$/hr Producido` vs `$/hr Costo`):** Ranking comparativo de tarifa realizada vs costo unitario por hora de cada equipo activo.
  2. **Héroes vs Destructores:** Barras divergentes (`+Producción` vs `-Costo Total` con etiqueta de `Margen Neto`).
  3. **Curva de Pareto 80/20:** Concentración de producción por equipo o categoría con meta 80%.
  4. **Matriz de Productividad (Scatter 4 Cuadrantes):** `Utilización %` (X) vs `Productividad $/hr` (Y), con tamaño de burbuja proporcional al Margen y cuadrantes de valor (*Estrellas*, *Alto Ticket Puntual*, *Ocupación Engañosa*, *Drenaje*).

### 2.4 Capa 3 — Tablas Drill-Down Inteligentes
- **Tabla Comercial:** Detalle por ejecutivo con micro-barras y supresión de ceros.
- **Tabla de Flota & Productividad:**
  - Columnas ordenables: `Equipo`, `Utilización %`, `Prod. $/hr (Tarifa Real)`, `Prod. $/día`, `Eficiencia Horas (Op vs Fact / Standby)`, `Producción Total`, `Costos (Operación + Mantención + Fijo)` y `Margen Neto`.
  - Modo Edición de Costos Fijos con recálculo optimista local sin recargar el servidor.
