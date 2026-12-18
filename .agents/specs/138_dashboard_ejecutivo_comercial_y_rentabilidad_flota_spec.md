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
3. **Devengado sin Facturar:** Alerta ejecutiva en ámbar/rojo que mide `MAX(0, Devengado Terreno - Facturado Neto)` con tooltip explicativo (significado + fórmula) y desglose comercial hacia el cliente en `Sin EDP` (`MAX(0, Devengado - Monto EDP)`) vs `En EDP` (`MAX(0, Monto EDP - Facturado DTE)`), excluyendo el ITS (control interno).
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

---

## 3. Data Warehouse O2C, Reloj Relacional de Hitos de Proceso y Exportación Excel BI Incremental para Power BI (`DEV-21` / `REQ-1243`)

### 3.1 Propósito de Negocio y Reglas Invariantes BI (`INV-BI`)
1. **`INV-BI-01` (Separación Estricta de Granularidad en 4 Hojas):** Para impedir duplicación de montos y distorsión estadística en Power BI, el libro Excel `.xlsx` separa rigurosamente las entidades en 4 hojas relacionales vinculadas por `id_proyecto` e `id_edp`:
   - `00_Diccionario_BI`: Metadatos auto-documentados de versión, hoja, posición, columna, tipo de dato y regla de cálculo.
   - `01_Negocios_O2C`: Grano estricto **`1 fila = 1 id_proyecto`** (análisis estadístico de tasas de conversión comercial, tiempos de ciclo por etapa BPM, SLA de asignación Operaciones, SLA promedio de revisión de reports, respuesta de Contabilidad y facturación).
   - `02_EDP_Facturacion`: Grano estricto **`1 fila = 1 id_edp`** de cobro no anulado (trazabilidad por corte de Estado de Pago, condición OC y facturas DTE).
   - `03_Reports_SLA`: Grano estricto **`1 fila = 1 id_reporte_avance`** operativo no anulado (trazabilidad diaria de cierre en terreno vs. validación PMO y cumplimiento SLA 13:00 hrs del día siguiente).
2. **`INV-BI-02` (Contrato de Esquema Inmutable *Append-Only* `v1.0`):** Power BI vincula consultas Power Query (`M`) por nombre exacto y orden posicional. Queda terminantemente prohibido renombrar, eliminar, cambiar tipo o alterar la posición (`1..N`) de las columnas definidas en `SCHEMA_VERSION = '1.0'`. Toda nueva columna evolutiva deberá agregarse exclusivamente al final (derecha) incrementando la versión menor (`1.1`, `1.2`, etc.).
3. **`INV-BI-03` (Unidad Uniforme de Tiempos de Ciclo):** Todos los indicadores de demora/duración entre hitos se expresan en **días corridos con 2 decimales** (`ROUND(EXTRACT(EPOCH FROM (ts_fin - ts_ini)) / 86400.0, 2)`), retornando `null` (celda vacía en Excel, nunca `0` falso) cuando el hito final aún no ocurre o cuando la diferencia fuese inválida.
4. **`INV-BI-04` (Definición Canónica de *"Listo para Facturar"*):**
   - Un Estado de Pago de cobro (`COALESCE(naturaleza_edp, 'DE_COBRO') = 'DE_COBRO'` y `COALESCE(estado_edp, '') <> 'ANULADO'`) entra al circuito contable al estamparse la Firma 1 de Control de Gestión (`fecha_firma_1 IS NOT NULL`).
   - Si el negocio **NO requiere Orden de Compra** (`requiere_oc_hes = false` o `oc_v1.asumido_sin_oc = true`): `ts_listo_para_facturar = fecha_firma_1`.
   - Si el negocio **SÍ requiere Orden de Compra** (`requiere_oc_hes = true` y no `asumido_sin_oc`):
     - Con OC cargada (`tiene_oc = true`): `ts_listo_para_facturar = GREATEST(fecha_firma_1, ts_carga_oc)`.
     - Sin OC cargada (`tiene_oc = false`): `ts_listo_para_facturar = NULL` (clasificado como `BLOQUEADO_ESPERANDO_OC`, sin imputar demora a Contabilidad).

### 3.2 Los 5 Eslabones E2E (`DEV-21` / `REQ-1243`)

1. **Eslabón 1 — Captura en UI y Sellado Transparente de Hitos:**
   - **Cero fricción en formularios operativos:** Los usuarios comerciales, de operaciones, terreno y contabilidad continúan operando sus pantallas habituales (`GestorOportunidades.vue`, PWA, `Torre.vue`, `ModalCaratulaEDP.vue`, `PerspectivaContabilidad.vue`); el backend intercepta y sella automáticamente los timestamps de cambio de estado sin requerir inputs adicionales.
   - **Acción de Exportación en `Dashboard.vue`:** Botón **`Exportar BI (.xlsx)`** en la cabecera superior del Dashboard Ejecutivo BI, accesible para perfiles con acceso al módulo Dashboard (`ADMIN`, Gerencia, Control de Gestión, Coordinación Operaciones, Comercial/Contabilidad según RBAC vigente), respetando `id_empresa` e `incluir_internos`, descargando por defecto el universo histórico completo de la empresa activa (`alcance=historico`, recomendado para Power BI) o permitiendo corte acotado cuando se solicite por parámetro.

2. **Eslabón 2 — Contrato API:**
   - **Endpoint:** `GET /api/operaciones/dashboard/exportar-bi-excel` (protegido con `verifyToken` en `dashboardEjecutivoRoutes.js`, al igual que `GET /ejecutivo` y `PATCH /equipo/:id_equipo/costo-fijo`).
   - **Query Params:**
     - `id_empresa` (opcional, entero: filtra empresa emisora o todas si se omite).
     - `incluir_internos` (opcional, `'true' | 'false'`, default `'false'`).
     - `alcance` (opcional, `'historico' | 'periodo'`, default `'historico'`).
     - `desde`, `hasta` (`YYYY-MM-DD`, aplicados cuando `alcance = 'periodo'`).
   - **Respuesta:** Binario `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet` con header `Content-Disposition: attachment; filename="GSP_DataWarehouse_BI_v1.0_YYYY-MM-DD.xlsx"`.

3. **Eslabón 3 — Persistencia Relacional PostgreSQL (`tpry_hito_proceso` — Cero Esquemas Hardcodeados):**
   - **Tabla `tpry_hito_proceso`:**
     - `id_hito BIGSERIAL PRIMARY KEY`
     - `id_proyecto INTEGER NOT NULL REFERENCES tpry_proyecto(id_proyecto) ON DELETE CASCADE`
     - `codigo_hito VARCHAR(50) NOT NULL` *(Catálogo: `OPORTUNIDAD_CREADA`, `COTIZACION_ENVIADA`, `HANDOFF_OPERACIONES_E3`, `VALIDACION_OPERACIONES_APROBADA_E4`, `PRIMER_RECURSO_ASIGNADO`, `ASIGNACION_CONFIRMADA_E5`, `DESPLAZAMIENTO_E6`, `EN_FAENA_E7`, `COMPLETADO_E8`, `CERRADA_NO_GANADA_E99`, `REVERSO_A_COTIZACION_E2`, `OC_CLIENTE_CARGADA`)*
     - `estado_anterior INTEGER NULL`
     - `estado_nuevo INTEGER NULL`
     - `id_user INTEGER NULL`
     - `origen VARCHAR(20) NOT NULL DEFAULT 'SISTEMA'` *(`'SISTEMA'` | `'BACKFILL'`)*
     - `metadatos JSONB NOT NULL DEFAULT '{}'::jsonb`
     - `fecha_hito TIMESTAMPTZ NOT NULL DEFAULT NOW()`
   - **Puntos de Sellado Automático en Backend:**
     - `proyectoModel.js` (`createProyecto`, `updateProyecto`): registra `OPORTUNIDAD_CREADA`, `COTIZACION_ENVIADA` cuando aumentan los eventos de envío, y el hito de transición cada vez que `final_id_proyecto_estado` difiere de `estadoDB` (`3`, `4`, `5`, `6`, `7`, `8`, `99`, o reverso a `2`).
     - `asignacionRecursosController.js`: registra `PRIMER_RECURSO_ASIGNADO` al insertar el primer equipo o persona activa del proyecto y `ASIGNACION_CONFIRMADA_E5` cuando `confirmar_ot === true`.
     - `estadoPagoController.js`: registra `OC_CLIENTE_CARGADA` al persistir una Orden de Compra en soporte documental.
   - **Backfill Determinista Inicial (`20261211_dev21_datawarehouse_hitos_bi_dev.sql`):** Reconstruye de forma idempotente (`origen = 'BACKFILL'`) los hitos históricos de los proyectos existentes en `sch_leangsp` a partir de `tpry_proyecto.fecha_creacion`, `cotizaciones_historicas` / `tcot_historial_envio`, `MIN/MAX(fecha_creacion)` de `tpry_rel_equipo` y `tpry_rel_persona`, `tequ_log_desplazamiento`, `tedp_reporte_avance`, `oc_v1.fecha_registro` y `fecha_modificacion` para `id_proyecto_estado = 99`.

4. **Eslabón 4 — Visualización Interna en Consola Web:**
   - Disponible directamente en la barra de control superior de `Dashboard.vue` mediante el botón **`Exportar BI (.xlsx)`** con estado de carga reactivo (`Generando BI...`) y notificación de descarga limpia.

5. **Eslabón 5 — Salida en Documento Oficial Excel `.xlsx` Multi-Hoja (`biDataWarehouseService.js`):**
   - Generado en servidor mediante motor nativo OpenXML (`.xlsx`) con `zlib` de Node.js core (cero dependencias externas en servidor, cumpliendo Art. 2.6), encabezados fijos estilizados (`freezePane` + `autoFilter`), anchos de columna pre-ajustados (`<cols>`), tipos nativos numéricos (`t="n"`) para KPIs/montos (evitando números guardados como texto en Power BI), timestamps formateados en zona horaria `America/Santiago` (`YYYY-MM-DD HH:mm:ss`) y las 4 hojas congeladas bajo contrato `v1.0`:
     - **`00_Diccionario_BI`** (10 columnas fijas).
     - **`01_Negocios_O2C`** (68 columnas fijas en 5 bloques: Identificación/Dimensiones, Estado/Éxito/OC, Hitos Cronológicos BPM, KPIs de Ciclo en Días `2.50`, Volumetría/Montos CLP).
     - **`02_EDP_Facturacion`** (34 columnas fijas por Estado de Pago y su ciclo de OC, respuesta Contabilidad y DTE).
     - **`03_Reports_SLA`** (24 columnas fijas por Report Diario con demora de validación PMO y evaluación de SLA 13:00 hrs).

---

## 4. Alineación `DEV-10`: Rango Temporal Abierto, Autoinversión y Botón Limpiar `X` (`Dashboard.vue` + `dashboardEjecutivoController.js`)

1. **Eslabón 1 — Captura en UI (`Dashboard.vue`):**
   - El selector temporal superior (`fechaDesde`, `fechaHasta`) soporta **rango abierto**: solo `desde`, solo `hasta`, ambos extremos, o ambos vacíos (`todo = 'true'`).
   - Incorpora un **botón limpiar `X`** junto a las fechas cuando alguno de los dos extremos tiene valor, permitiendo vaciar ambos inputs y consultar todo el histórico (`todo=true`).
   - Si el usuario ingresa `fechaDesde > fechaHasta`, el cliente aplica **autoinversión determinista** (`[fechaDesde, fechaHasta] = [fechaHasta, fechaDesde]`) antes de consultar al backend.
2. **Eslabón 2 — Contrato API (`GET /api/operaciones/dashboard/ejecutivo`):**
   - Query params: `desde` (`YYYY-MM-DD`, opcional), `hasta` (`YYYY-MM-DD`, opcional), `todo` (`'true' | 'false'`, enviado como `'true'` cuando ambos extremos están vacíos), `id_empresa`, `incluir_internos`.
   - **Prohibición de Fallback Silencioso sobre Extremos Parciales:** Cuando el cliente envía al menos un extremo (`desde` o `hasta`) o `todo='true'`, `dashboardEjecutivoController.js` **no** debe sobreescribir el límite omitido con `inicioMesStr` ni `hoyStr`. Solo usa el mes en curso por defecto cuando no viene `desde`, no viene `hasta` y `todo !== 'true'`.
   - Si llegan ambos extremos con `desde > hasta`, el servidor aplica **autoinversión determinista** antes de ejecutar las consultas SQL y calcular `diasHabilesPeriodo` / `diasCalendarioPeriodo`.
3. **Eslabón 3 — Persistencia y Consultas PostgreSQL (`dashboardEjecutivoController.js`, sin esquema hardcodeado):**
   - Todas las consultas (`tpry_proyecto`, `tedp_reporte_avance`, `tits_informe_termino`, `tedp_estado_pago`, `tedp_factura_dte`, `tits_costo_operacional`, `tmnt_ot*`) construyen predicados dinámicos según los extremos presentes (`>= $desde` y/o `<= $hasta`, o sin acotamiento cuando `todo === 'true'`), usando `AT TIME ZONE 'America/Santiago'` en columnas timestamp y sin prefijos de esquema.
4. **Eslabón 4 — Visualización Interna en Consola Web (`Dashboard.vue`):**
   - `periodoInfo` refleja con exactitud el rango abierto, cerrado o `Histórico Completo` devuelto por el backend, manteniendo consistentes los 5 KPIs, gráficos Highcharts 12 y tablas drill-down.
5. **Eslabón 5 — Salida Excel BI (`GET /api/operaciones/dashboard/exportar-bi-excel`):**
   - Cuando `alcance = 'periodo'`, respeta los mismos parámetros de rango abierto/autoinvertido (`desde`, `hasta`, `todo`), manteniendo coherencia matemática entre lo visualizado en pantalla y el libro `.xlsx` exportado.

---

## 5. Blindaje de Sesión JWT y Manejo de Errores `Blob` en Dashboard BI (`REQ-1255`)

1. **Cobertura Total de Rutas Dashboard (`dashboardEjecutivoRoutes.js`):**
   - Todas las rutas del módulo (`/ejecutivo`, `/exportar-bi-excel`, `/equipo/:id_equipo/costo-fijo`) exigen el middleware `verifyToken` para impedir que el Dashboard cargue con un JWT de 24h ya expirado.
2. **Contrato HTTP `401` Canónico (`authMiddleware.js` — `verifyToken`):**
   - Ausencia de header `Authorization`, formato distinto a `Bearer <token>`, fallo de descifrado AES o JWT expirado/inválido retornan **HTTP `401`** con payload estructurado `{ success: false, code, message }`, usando los códigos canónicos `TOKEN_FALTANTE`, `TOKEN_NO_DESCIFRABLE`, `TOKEN_EXPIRADO` y `TOKEN_FIRMA_INVALIDA`.
3. **Interceptor de Respuestas Binarias `Blob` (`api.js`):**
   - El interceptor de respuesta de `apiAxios` es asíncrono y, cuando `error.response.data instanceof Blob` (ej. `exportarExcelBI` con `responseType: 'blob'`), lee y parsea el texto JSON del `Blob` antes de evaluar `esFalloJwt`, garantizando limpieza de sesión (`clearAuthSession()`) y redirección automática a `/login?expired=1&redirect=...`.
4. **Experiencia en UI (`Dashboard.vue` & `Login.vue`):**
   - Ante un `401` de sesión expirada en `exportarExcelBI`, `Dashboard.vue` no muestra el banner rojo de error mientras ocurre la redirección al login; `Login.vue` despliega un aviso explícito cuando recibe `?expired=1`.
