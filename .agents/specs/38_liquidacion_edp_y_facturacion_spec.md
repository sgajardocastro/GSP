# 📐 ESPECIFICACIÓN MAESTRA CANÓNICA UNIFICADA (SPEC-038 v3.0): CICLO INTEGRAL DE ESTADOS DE PAGO (EDP), CONCILIACIÓN MULTI-CORTE, DOSSIER PDF Y FACTURACIÓN DTE LAUDUS

- **Documento Maestro:** `38_liquidacion_edp_y_facturacion_spec.md` (`SPEC-038`)
- **Versión:** `v3.11.0` (Prioridad Absoluta y Sincronización Bidireccional de `dias_respaldados_override` en Guardado, Motor SSOT, Web y los 3 Modos PDF `RENTAL`/`NO_HORARIO`/`HORARIO` — `INV-EDP-29` — 21 de Diciembre de 2026)
- **Estado:** **ÚNICA FUENTE DE VERDAD VIGENTE DEL DOMINIO EDP & FACTURACIÓN**
- **Especificaciones Absorbidas y Depreciadas por este Documento:** `SPEC-013`, `SPEC-027` *(sección EDP)*, `SPEC-040`, `SPEC-057` *(secciones 3.5 y 3.6 EDP/Facturación)*, `SPEC-059`, `SPEC-062`, `SPEC-099` *(sección EDP)*, `SPEC-103`, `SPEC-126`, `SPEC-127`, `SPEC-139`, `SPEC-141`.
- **Esquemas PostgreSQL:** `sch_leangsp` (`DEV`) / `sch_leangsp_prod` (`PROD`)
- **Archivos Gobernados:**
  - Backend: `ejecucion/backend_remoto/src/routes/estadoPagoRoutes.js`, `ejecucion/backend_remoto/src/services/motorValorizacionService.js`, `ejecucion/backend_remoto/src/controllers/estadoPagoController.js`, `ejecucion/backend_remoto/src/services/edpPdfService.js`, `ejecucion/backend_remoto/src/models/estadoPagoModel.js`, `ejecucion/backend_remoto/src/controllers/reportDiarioController.js`, `ejecucion/backend_remoto/src/routes/proyectoRoutes.js`, `ejecucion/backend_remoto/src/controllers/proyectosController.js`, `ejecucion/backend_remoto/src/models/proyectoModel.js`.
  - Frontend: `ejecucion/frontend/src/views/CRM/GestorOportunidades.vue` (Subpestaña 7, Pasos 2-4), `ejecucion/frontend/src/components/Operaciones/ModalCaratulaEDP.vue`, `ejecucion/frontend/src/views/Torre.vue`, `ejecucion/frontend/src/components/Operaciones/PerspectivaContabilidad.vue`, `ejecucion/frontend/src/components/Operaciones/MatrizSeguimientoComercial.vue`, `ejecucion/frontend/src/components/Sidebar.vue`, `ejecucion/frontend/src/views/Documentos.vue`.

> **REGLA CONSTITUCIONAL DE DOMINIO ÚNICO:** Queda terminantemente prohibido crear nuevos archivos `.md` separados para cambios, parches o evoluciones de Estados de Pago (EDP), su Carátula Web, su PDF Oficial o su Facturación DTE. Toda modificación presente o futura sobre EDP debe actualizar **este único archivo (`38_liquidacion_edp_y_facturacion_spec.md`)** manteniendo trazabilidad completa E2E (`Base de Datos -> Motor -> Controlador -> UI Web -> PDF Oficial`).

---

## 1. Principios Rectores e Invariantes de Dominio (`INV-EDP`)

### `INV-EDP-01`: Desacoplamiento Total ITS vs. EDP
1. El **Informe de Término de Servicio (ITS)** es un instrumento interno de costos y márgenes operacionales (`SPEC-046` / `SPEC-142`), mientras que el **Estado de Pago (EDP)** es el instrumento comercial-contable de cobro (o avance informativo) frente al mandante.
2. **NO existe candado bloqueante del ITS sobre el EDP:** Control de Gestión (Yiara Mendoza) puede emitir, previsualizar y firmar un EDP apenas los Reports Diarios del corte estén cerrados/validados, sin esperar a que el ITS esté concluido.
3. En cortes parciales (`PARCIAL_AVANCE`), las horas cerradas en un eventual ITS **jamás** sobreescriben la suma real de los reports incluidos en el corte.

### `INV-EDP-02`: Arquitectura 100% Relacional (Cero JSON Monolítico de EDP en `tpry_proyecto`)
1. Cardinalidad oficial:
   - `1 Proyecto (OT)` $\to$ `N Estados de Pago` (`tedp_estado_pago`).
   - `1 Estado de Pago` $\leftrightarrow$ `M Reportes Diarios` (`tedp_estado_pago_reporte` + `tedp_reporte_avance.id_edp`).
   - `1 Estado de Pago` $\to$ `K Líneas de Detalle` (`tedp_estado_pago_detalle`).
   - `1 Estado de Pago` $\to$ `F Facturas DTE` (`tedp_factura_dte`).
2. Queda **terminantemente prohibido** persistir o leer estados de flujo, borradores o ajustes de EDP (`edp_ajustes_v1`, `edp_flujo_v1`, `liquidacion_v1`, `liquidacion_guardada`, `facturas_dte`) dentro de `tpry_proyecto.json_field`. En `tedp_estado_pago`, las columnas JSON heredadas (`edps_anteriores_json`, `snapshot_conciliacion_json`, `flujo_fes_json`, `facturas_dte`, `ajustes_tesoreria`) permanecen estrictamente en `NULL` en toda nueva operación (`INV-EDP-21`).
3. Excepción acotada a nivel OT: Las **Órdenes de Compra (`OC / HES`)** del cliente pertenecen a la OT comercial y continúan leyéndose/registrándose en el repositorio documental del proyecto (`ordenes_compra` / `oc_v1`) con constancia automática a Contabilidad.

### `INV-EDP-03`: Bifurcación `DE_COBRO` vs. `INFORMATIVO`
1. **`DE_COBRO` (Por defecto):**
   - Folio: `EDP-{id_proyecto_3d}-{correlativo_2d}` (ej. `EDP-033-02`).
   - **Bloqueo de Jornadas (Alcance Estricto Comercial — `SPEC-088 INV-14`):** Vincula `tedp_reporte_avance.id_edp = id_edp` y registra snapshot en `tedp_estado_pago_reporte`. Ningún reporte con `id_edp` activo (no anulado) puede modificar sus **atributos comerciales de cobro al mandante** (`fecha_reporte`, `id_equipo`, `hora_inicio`, `hora_termino`, `horas_colacion`, `horas_facturables`, `horas_sobretiempo`, ni su PDF oficial cara al cliente — `HTTP 409 INMUTABILIDAD_EDP`), eliminarse desde PMO (`HTTP 409`) ni incluirse en otro EDP `DE_COBRO` (`HTTP 409 CONFLICTO_EDP`). Los **costos internos de RRHH y viáticos** (`liquidacion_personal_dia`, Sección 3 del Report Diario) NO alteran el EDP y se rigen de forma independiente por el candado contable del ITS (`candado_costos_its` en `SPEC-046` §10.2 y `SPEC-088 INV-14`).
   - **Circuito FES:** 2 Hitos internos (`1° Control de Gestión` $\to$ `2° Contabilidad Laudus`).
   - **Impacto Acumulativo:** Suma a base cobrada y se deduce en cortes posteriores del mismo contrato.
2. **`INFORMATIVO`:**
   - Folio: `EDP-INFO-{id_proyecto_3d}-{correlativo_2d}`.
   - **Libertad de Jornadas:** Registra trazabilidad **únicamente** en `tedp_estado_pago_reporte`, dejando `tedp_reporte_avance.id_edp = NULL`. Permite incluir cualquier jornada (incluso ya cobrada) sin bloqueo `409`, y deja las jornadas libres para futuros EDPs `DE_COBRO`.
   - **Hito Único:** Finaliza en `EMITIDO_INFORMATIVO` al visar Control de Gestión (Paso 1), con opción de envío por correo al mandante. **Jamás** entra a la bandeja de Contabilidad, **no** admite Facturas DTE (`HTTP 400`) y **no** descuenta saldos en cortes posteriores.

### `INV-EDP-04`: Modalidades de Emisión (`tipo_emision`) y Regla de Cierre de OT *(Actualizado por `REQ-1206`)*
| `tipo_emision` | Regla sobre Bolsa / Piso Mensual (ej. 180 hrs) | `cerrar_ot_al_facturar` (Por defecto) | Efecto sobre `tpry_proyecto.id_proyecto_estado` al Facturar Conforme (`FACTURADO_CONFORME`) |
| :--- | :--- | :---: | :--- |
| `PARCIAL_AVANCE` | **Suprime piso mensual**. Cobra exactamente $\sum \text{horas facturables reales}$ de los reports del corte. | `false` | **NO cierra la OT** (`id_proyecto_estado` permanece en `5` mientras continúe activa en terreno/ejecución). |
| `CIERRE_MENSUAL` | **Aplica piso contractual mensual** ($\max(\text{bolsa}, \sum \text{horas acumuladas})$) y descuenta EDPs previos. | `false` | **Permanece en `5` si la OT sigue operativamente activa**, incluso si en ese instante existen `0` reports libres. Solo pasa a `7` (`Facturado`) si la OT ya estaba cerrada operativamente (`>= 6`) o si el corte marcó cierre explícito por retiro definitivo (`cerrar_ot_al_facturar = true`) y no quedan reports libres ni otros EDPs pendientes. |
| `TERMINO_ANTICIPADO` | **Suprime piso mensual por excepción auditable** (exige `motivo_excepcion` $\ge 10$ caracteres). | `true` | Cierra definitivamente la OT en `7` (`Facturado`) al facturar conforme (si no quedan otros EDPs pendientes). |

### `INV-EDP-05`: Exclusión Estricta de Líneas Auxiliares Operativas No Comerciales y Consolidación de Relevo
1. En `motorValorizacionService.js` (`conciliarEdpProyectoCanonica`), antes de clasificar equipos o líneas comerciales (`lineasFiltradas`), **se deben excluir obligatoriamente**:
   - Líneas fantasma de personal/rigger a `$0` (`esLineaRiggerFantasmaEdp`).
   - **Toda línea auxiliar inyectada operativamente en asignación/terreno que NO pertenezca al acuerdo comercial base con tarifa:** cualquier elemento con `is_linea_base === false` y tarifa unitaria $\le 0$, o con identificador auxiliar `_uid` prefijado en `'rel-eq-'` o `'op-'` cuya tarifa unitaria sea $\le 0$, o descripción `'Equipo Traslado'` con tarifa $\le 0$.
2. **Propósito Crítico (Caso METTCO `OT #33` / `EDP-033-02`):**
   - Cuando una obra tiene **1 línea comercial contratada** (ej. *Arriendo Mensual Camión Pluma a `$58.000/hr`*) y durante la ejecución operan **2 o más máquinas físicas distintas por relevo o reemplazo** (ej. día `03/11` con `TRPS.20-8` = `9.0 hrs` y día `12/11` con `RSPL.82-3` = `10.0 hrs`, sean días correlativos o no correlativos), la exclusión de la fila auxiliar operativa a `$0` garantiza que:
     1. **No aparezca ninguna fila espuria a `$0`** en la Carátula Web ni en el PDF Oficial del EDP.
     2. `lineasEquipo.length` sea `1`, activando deterministamente `esRelevoSecuencialUnicaLinea = true` y consolidando la totalidad de las horas de ambos equipos sobre la línea comercial contratada (`9.0 + 10.0 = 19.0 hrs × $58.000 = $1.102.000`), cuadrando 1:1 con el KPI superior `TOTAL HORAS FACTURABLES`.

### `INV-EDP-06`: Invariante de Valores Fijos, Traslados y No Doble Cobro *(Actualizado por `INV-EDP-11`)*
1. **Valores Fijos (`GRUPO_A_COBRO_UNICO`):** `cantidad = 1`, `subtotal = valorUnitario` (jamás se multiplica por días ni horas).
2. **Traslados (`TRASLADO IDA`, `TRASLADO RETORNO`, `TRASLADO IDA/VUELTA`):**
   - *(Regla histórica 50/50 derogada por `INV-EDP-11`)*: Todo ítem comercial de traslado/flete devenga el **100% de la cantidad pactada (`1`) y 100% del valor unitario** cuando `incluir_traslado !== false`, sin depender de viajes GPS en `tequ_log_desplazamiento`. Prohibido liquidar `0.5` o `50%`.
   - **Deducción en Cortes Parciales:** Si en un corte previo (`FACTURADO_CONFORME`, `FACTURACION_PARCIAL` o `EN_CONTABILIDAD`, o en `BORRADOR` activo anterior del mismo proyecto al emitir un segundo corte) ya se cobró el traslado, los cortes siguientes descuentan `fleteYaCobrado` para impedir duplicar el cobro logístico.
3. **Cero Números Quemados en Sobretiempo:** Las `horas_facturables` de cada report ya consolidan horas base + sobretiempo a tarifa pactada; jamás se suma un recargo hardcodeado salvo ajuste explícito de Tesorería (`sobretiempo_override`).

### `INV-EDP-07`: Trazabilidad y Visibilidad E2E de Observaciones del EDP (San Pablo + Cliente)
1. **Persistencia Separada de Firma FES:**
   - La tabla `tedp_estado_pago` dispone de la columna dedicada **`observaciones TEXT`** para almacenar la observación general/comercial del Estado de Pago ingresada al emitir el corte (o editada desde la Carátula Web), completamente independiente de `obs_firma_1` (nota interna del acto de firma FES Paso 1) y de `obs_firma_2` (nota de firma FES Paso 2).
   - Si `motivo_excepcion` existe (en `TERMINO_ANTICIPADO`), se expone igualmente de forma transparente junto a las observaciones del corte.
   - Firmar el Paso 1 con PIN FES (`firmarPasoEdp`) **jamás borra ni sobrescribe** `tedp_estado_pago.observaciones`. Si al firmar el Paso 1 la analista escribe una observación adicional o edita la observación del EDP, se preserva `observaciones` y en `obs_firma_1` queda la constancia de firma.
2. **Edición en Carátula Web (`ModalCaratulaEDP.vue`):**
   - En `ModalCaratulaEDP.vue` existe una sección visible **"📝 Observaciones del Estado de Pago (Visible para San Pablo y Cliente en PDF)"**:
     - Muestra en todo momento el texto de `observaciones` (y `motivo_excepcion` si aplica).
     - Mientras el EDP no esté cerrado en `FACTURADO_CONFORME` y no esté en `soloLectura` (Kanban), Control de Gestión (Yiara), Tesorería (Pamela) o Administración pueden editar y guardar la observación (`PUT /api/operaciones/edp/:id_edp/observaciones` o `POST /api/operaciones/edp/:id_edp/estado`), actualizando de inmediato el PDF.
3. **Renderizado Obligatorio en Página 1 del PDF Oficial (`edpPdfService.js`):**
   - Cuando el EDP posee `observaciones` (o `motivo_excepcion`), `buildEdpHtml` **renderiza obligatoriamente en la Página 1 (Carátula Ejecutiva)**, inmediatamente debajo de la tabla `3. LIQUIDACIÓN FINANCIERA DEL ESTADO DE PAGO` y antes del bloque `4. CERTIFICACIÓN Y EMISIÓN DE ESTADO DE PAGO`, un recuadro formal titulado **`OBSERVACIONES DEL ESTADO DE PAGO`**, dejando constancia visible tanto para Grúas San Pablo como para el Cliente Mandante.

### `INV-EDP-08`: Control Discrecional de Cobro de Traslados en Cortes Parciales (Bolsa Logística Independiente)
1. **Regla de Separación Horas vs. Flete:**
   - En modalidades de avance parcial (`tipo_emision = 'PARCIAL_AVANCE'`), el cobro de la línea comercial de Traslado (`TRASLADO IDA`, `TRASLADO RETORNO` o `TRASLADO IDA/VUELTA`) **NO es forzoso ni automático** por el solo hecho de que existan reportes de equipo en faena (`hayReportesEnFaena`).
   - Se respeta la libertad comercial de pactar cortes quincenales o de avance donde el cliente paga exclusivamente las horas operadas (ej. 2 días = 2.0 hrs a $100.000 = $200.000), postergando el cobro del traslado para un corte específico o para el cierre final.
2. **Control en Modal Emitir Corte (`incluir_traslado`):**
   - Cuando el proyecto contenga al menos una línea de Traslado/Flete, el modal `ModalEmitirCorte` despliega una casilla de verificación explícita:
     `[ ] Incluir cobro de Traslado / Flete en este corte (Pactado: $XXX.XXX)`
   - **Regla de Inicialización:**
     - Si en el conjunto de reportes seleccionados para el corte **NO existe ningún reporte ni registro de viaje del camión de traslado/plataforma**, la casilla se inicializa **desmarcada (`false`)**.
     - Si la analista la marca, se factura el tramo correspondiente (50% ida o 100% si ya retornó). Si la deja desmarcada, el flete devengado para ese EDP es estrictamente **`$0`**, no se inserta línea de flete en `tedp_estado_pago_detalle` y el saldo íntegro del traslado permanece disponible en la bolsa del proyecto para liquidarse posteriormente.
3. **Persistencia Relacional en BD y Proyección en Vistas:**
   - La tabla `tedp_estado_pago` almacena la columna booleana `incluir_traslado BOOLEAN DEFAULT true` para gobernar el recálculo determinista en borradores y vistas.
   - En `motorValorizacionService.js` (`calcularLiquidacionProyecto`) y `reportDiarioController.js` (`getResumenEDP`), la consulta SQL sobre `tedp_estado_pago` **debe incluir obligatoriamente `e.incluir_traslado` en la cláusula SELECT**.
   - Al cargar un EDP existente por `options.idEdp`, el motor debe evaluar deterministamente:
     `incluirTraslado = Boolean(targetEdp.incluir_traslado)`.
   - Si `incluir_traslado === false`:
     - Queda estrictamente prohibido que `motorValorizacionService` inyecte la línea de traslado en `lineas_conciliadas` o sume su valor a `resumen_financiero.total_neto`.
     - La respuesta devuelta a `ModalCaratulaEDP.vue` debe reflejar idénticas líneas y montos que las guardadas en `tedp_estado_pago_detalle`, garantizando cuadratura matemática 1:1 entre lo que ve el usuario en pantalla y lo que genera el PDF oficial.

### `INV-EDP-09`: Aislamiento Total de Deducciones Acumulativas en Modalidad `PARCIAL_AVANCE`
1. **Separación de Lógicas de Emisión:**
   - La modalidad `PARCIAL_AVANCE` factura estricta y exclusivamente las horas trabajadas en las jornadas seleccionadas.
   - Queda estrictamente prohibido aplicar deducciones de facturación anterior (`edpsAnteriores`) o acumular montos históricos de obra en Estados de Pago de tipo `PARCIAL_AVANCE`.
2. **Persistencia en Base de Datos (`estadoPagoController.js` / `motorValorizacionService.js`):**
   - Cuando `tipo_emision === 'PARCIAL_AVANCE'`:
     - `monto_descuento_edp_anteriores = 0`
     - `edps_anteriores_json = NULL`
     - `monto_acumulado_obra_neto = montoNeto` (el neto devengado en el corte).
3. **Renderizado en Carátula PDF Oficial (`edpPdfService.js`):**
   - El bloque de saldos acumulativos:
     - `(+) TOTAL ACUMULADO EN OBRA A LA FECHA`
     - `(-) Menos Facturado Anteriormente en EDP-XX`
     - `(=) LÍQUIDO NETO A FACTURAR EN ESTE PERÍODO`
     **SOLO** se renderiza cuando `tipo_emision === 'CIERRE_MENSUAL'` y `montoDescuentoPrevio > 0`.
   - Para todo `PARCIAL_AVANCE`, el pie de la tabla financiera muestra limpiamente:
     - `SUBTOTAL NETO A FACTURAR:` $\sum \text{líneas de corte}$
     - `I.V.A. (19%):` $19\%$
     - `TOTAL GENERAL A FACTURAR (BRUTO):` $\text{Neto} + \text{IVA}$
4. **Renderizado en Modal Web (`ModalCaratulaEDP.vue`):**
   - La sección `(-) Deducción Previos` se oculta automáticamente si `edpData?.tipo_emision === 'PARCIAL_AVANCE'`.

### `INV-EDP-10`: Inclusión Garantizada de Hoja Verde / Respaldos Autorizados y Control Discrecional en Dossier EDP *(Ref. `REQ-1198` / Actualizado por `REQ-1218` v2.0.19)*
1. **Base de Datos (`tedp_estado_pago`):**
   - La tabla maestra incorpora `incluir_anexos_dossier BOOLEAN NOT NULL DEFAULT true`.
   - Por defecto (`true`), todo nuevo Estado de Pago se emite en **Modo Dossier Completo con Respaldos Autorizados** (incluyendo las hojas verdes escaneadas/adjuntas y fotografías autorizadas por Control de Gestión en `ajustes_analista.privacidad_pdf.docs_incluidos_pdf`), manteniendo la opción de conmutar a Modo Ejecutivo (`false`).
2. **Interfaz de Usuario Web (`ModalCaratulaEDP.vue` y `ModalEmitirCorte` en `GestorOportunidades.vue`):**
   - Ambos modales presentan el checkbox reactivo:
     `[ ] Excluir respaldos escaneados y adjuntos secundarios (Dossier Ejecutivo para Cliente)`
   - Desmarcado (`false`) por defecto (`incluir_anexos_dossier = true`), permitiendo conmutar dinámicamente entre Modo Completo con Hoja Verde (por defecto) y Modo Ejecutivo.
3. **API, Visor Web y Correo (`estadoPagoController.js`):**
   - El endpoint **`PUT /api/operaciones/edp/:id_edp/config-dossier`** persiste `incluir_anexos_dossier` y regenera de inmediato la vista previa en el Visor Web.
   - `POST /api/operaciones/edp/emitir-corte`, `asegurarEdpBorradorRelacional`, `firmarPasoEdp` (auto-materialización) y `GET /api/operaciones/edp/:id_edp/pdf` propagan por defecto `incluir_anexos_dossier = true` (`excluirAnexos = edp?.incluir_anexos_dossier === false` cuando no se fuerza por query param), garantizando que los enlaces enviados por correo (`firmarPasoEdp` y `despacharEdpCliente`) incluyan la Hoja Verde autorizada.
4. **Estructura Determinista del PDF Oficial (`edpPdfService.js` y `reportDiarioPdfService.js`):**
   - **Hojas `1..N`:** Carátula Ejecutiva y Liquidación Financiera del EDP.
   - **Anexo de Reports Diarios:** **`1` plana oficial FES** por cada reporte diario validado del corte (sello FES verde de Control de Gestión) seguida de las **hojas verdes y respaldos autorizados** en `privacidad_pdf.docs_incluidos_pdf` (`incluir_anexos_dossier = true` por defecto), o **`0` páginas residuales** si el analista marca explícitamente Modo Ejecutivo (`excluirAnexos = true`).
   - **Candado Anti-Draft Inmutable (`INV-12` en `SPEC-088`):** Prohíbe concatenar el propio `rep.id_doc_pdf` activo (anti-bucle recursivo) o cualquier PDF generado por el sistema sin sello `FES-REP-` / con OT o día discrepante, pero **permite expresamente** las hojas verdes y respaldos autorizados en `docs_incluidos_pdf` aunque lleven `tipo_doc = 'REPORT_DIARIO'` o nombre `Report_Diario_...`.

### `INV-EDP-11`: Erradicación de Regla 50/50 en Traslados/Fletes y Consistencia Comercial al 100% *(Ref. `REQ-1199` / doc `REQ-1198`)*
1. **Regla Única de Devengo de Fletes (`motorValorizacionService.js`):**
   - Todo ítem comercial de traslado o flete (`Traslado Ida/Vuelta`, `Traslado Ida`, `Traslado Retorno`, `Valor Fijo`, `Global`) devenga obligatoriamente el **100% de la cantidad pactada (`1`) y el 100% del valor unitario** siempre que `incluir_traslado !== false`, sin depender del estado de viajes GPS en `tequ_log_desplazamiento`.
2. **Prohibición Absoluta de Liquidación Fraccionada 50%:**
   - Queda terminantemente prohibido liquidar `0.5` o `50%` sobre ítems de traslado en `motorValorizacionService.js`, `tedp_estado_pago_detalle`, `ModalCaratulaEDP.vue`, Visor Web y `edpPdfService.js`.
   - En cortes sucesivos del mismo proyecto, si el 100% del flete ya fue devengado en un corte previo activo, `fleteYaCobrado` deduce el `100%` completo impidiendo doble cobro.

### `INV-EDP-12`: Bloqueo Estricto de "PDF Oficial" EDP sin Firma Hito 1 FES — Opción B *(Actualizado)*
1. **Condición Única de Liberación (Eslabón 3 — PostgreSQL):**
   - Fuente única de liberación: `tedp_estado_pago.id_user_firma_1 IS NOT NULL AND UPPER(estado_edp) <> 'BORRADOR'`.
   - Mientras un Estado de Pago no exista emitido o carezca de Firma Electrónica Simple Hito 1 (`id_user_firma_1 IS NULL` o `UPPER(estado_edp) = 'BORRADOR'`), el documento **NO está visado ni liberado**.
2. **Bloqueo Estricto en UI Web (Eslabones 1 y 4 — `GestorOportunidades.vue`, `Torre.vue`, `ModalCaratulaEDP.vue`, `MatrizSeguimientoComercial.vue`, `PerspectivaContabilidad.vue`, `Documentos.vue`):**
   - El botón público/directo **`PDF Oficial`** queda **oculto/bloqueado para todos los perfiles operativos y comerciales, incluido `ADMIN`**, mientras `!tieneVisacionHito1`, desplegándose el badge bloqueante:
     `⏳ Pendiente Firma FES (Control de Gestión) — PDF Oficial disponible tras visación`.
   - En `ModalCaratulaEDP.vue`, la acción **`Previsualizar`** (borrador de trabajo interno vía `?preview_borrador=1`) queda restringida **exclusivamente** a **Control de Gestión** (`id_rol IN (31, 32, 35)`, `GSP_PROG`/`PMO`/`CONTROL`/`GESTION`, `id_user = 65`, `controlflota@`) y **Contabilidad/Tesorería** (`id_rol IN (6, 33)`, `GSP_CONTA`/`CONTA`/`TESOR`, `mseguel@`, `pamela`, `crain@`, `bmartinez@`). El botón `PDF Oficial ↗` permanece oculto hasta que exista `id_user_firma_1`.
3. **Bloqueo Fail-Closed en Backend (Eslabón 2 — `estadoPagoController.js`):**
   - Tanto **`GET /api/operaciones/edp/:id_edp/pdf`** como **`GET /api/operaciones/edp/proyecto/:id_proyecto/pdf`** validan `tieneVisacionHito1`: cuando `!tieneVisacionHito1`, si el request no incluye **`?preview_borrador=1`** emitido por un usuario autenticado con rol **Control de Gestión** o **Contabilidad/Tesorería**, responden **`HTTP 403 Forbidden`** con payload `{ success: false, code: 'EDP_NO_VISADO', error: 'EDP pendiente de Firma FES por Control de Gestión' }` (aplicando también a **`ADMIN`** y **`COMERCIAL`**, sin excepciones por ambiente `DEV` ni ausencia de token).
4. **Liberación Post-Firma 1 FES (Eslabones 4 y 5):**
   - Solo tras estampar la firma FES del Hito 1 (`id_user_firma_1 IS NOT NULL` y `estado_edp <> 'BORRADOR'`), la UI y la API habilitan el botón `PDF Oficial` en Gestor de Oportunidades, Torre Kanban, Matriz O2C, Perspectiva Contabilidad, Biblioteca Documental y Carátula EDP, así como el despacho por correo al cliente mandante.

### `INV-EDP-13`: Edición Libre Integral de Líneas de Cobro en EDP, Desbloqueo RBAC para Control de Gestión/Operaciones y Sincronización 1-Clic desde ITS *(Ref. `REQ-1202` — Minuta 27-Nov-2026)*
1. **Propósito de Negocio:**
   - Resolver operativamente las discrepancias provenientes del configurador comercial permitiendo que **Control de Gestión (`Yiara Mendoza`)**, **Jefatura de Operaciones (`Jorge Ponce`)**, **Contabilidad/Tesorería (`Maritza / Pamela Seguel`)** y **Administración (`Sergio Gajardo`)** puedan editar libremente las líneas de cobro del Estado de Pago y sincronizar en 1 clic lo liquidado en el ITS (`SPEC-046` Sección 9), garantizando cuadratura matemática 1:1 en **Carátula Web, PDF Oficial (`wkhtmltopdf`), Perspectiva Contabilidad y Dashboard Ejecutivo BI**.
2. **Eslabón 1 — Gobernanza RBAC y Editor Completo en `ModalCaratulaEDP.vue`:**
   - `esHabilitadoEdicion` se habilita (mientras `!esFacturado && !soloLectura`) para:
     - `ADMIN` (`id_rol = 1`, `sgajardo`, `admin`)
     - `CONTABILIDAD / TESORERÍA` (`id_rol IN (6, 33)`, `pamela`, `mseguel`, `CONTA`, `TESOR`)
     - `CONTROL DE GESTIÓN / PMO` (`id_rol IN (31, 32, 35)`, `controlflota@arriendosanpablo.cl`, `id_user = 65`, `PMO`, `CONTROL`, `GESTION`)
     - `JEFATURA OPERACIONES` (`jponce@arriendosanpablo.cl`, `OPERAC`, `APROB`)
   - En la cabecera de `📋 Detalle de Servicios & Tarifas Conciliadas` se incorporan dos botones de acción directa (visibles para `esHabilitadoEdicion` cuando `!esFacturado && !soloLectura`):
     1. **`[ 📥 Sincronizar cobro desde ITS ]`:** Consulta `GET /api/operaciones/its/:id_proyecto`, activa el modo edición y construye automáticamente `lineasEditables` a partir de las partidas activas del ITS (desglosando líneas por equipo/jornada/camión/valor fijo/traslado o las 3 bolsas limpias del ITS cuando tiene override manual de resumen, cuadrando exactamente al centavo con `its.total_ingresos_facturables`).
     2. **`[ ✏️ Editar Líneas y Montos ]` / `[ 💾 Guardar Líneas en EDP ]`:** En modo edición, cada fila de `lineasEditables` permite editar:
        - `Concepto / Descripción` (`l.descripcion`) y `Subtítulo / Glosa` (`l.subtitulo`)
        - `Categoría` (`l.tipo`)
        - `Unidad` (`l.unidad`, ej. `Horas`, `Valor Fijo`, `Traslado Ida/Vuelta`, `Camión Apoyo`, `GL`)
        - `Cantidad` (`l.cantidad`, numérico decimal ej. `1`, `2`, `8.5`)
        - `Tarifa Unitaria ($)` (`l.valorUnitario`)
        - `Subtotal Neto ($)` (`l.subtotal_calculado`, editable directamente con flag `l._subtotalManual = true`; al cambiar `cantidad` o `valorUnitario` recalcula `Math.round(cantidad * valorUnitario)` salvo edición directa del subtotal)
        - Botones **`[ + Agregar Línea de Cobro ]`** y **`[ 🗑️ Eliminar ]`** por fila, más el descuento global opcional (`descuentoTesoreria` + `motivoDescuentoTesoreria`).
3. **Eslabón 2 y 3 — Contrato API y Persistencia Relacional (`estadoPagoController.js`):**
   - `POST /api/operaciones/edp/ajustes-tesoreria` (`guardarAjustesTesoreria`):
     - Autoriza los mismos 4 perfiles RBAC (`ADMIN`, `CONTA/TESOR`, `PMO/CONTROL_GESTION`, `OPERACIONES`) y rechaza `HTTP 409` únicamente si el EDP ya está cerrado en `FACTURADO_CONFORME`.
     - Recibe `{ id_proyecto, id_edp, id_user, lineas_ajustadas, descuento_global, motivo_ajuste }`.
     - **Persistencia Relacional cuando existe `tedp_estado_pago` activo (`targetEdp`):**
       1. En transacción `BEGIN ... COMMIT`, ejecuta `DELETE FROM tedp_estado_pago_detalle WHERE id_edp = $1` e inserta en orden (`1..K`) cada fila de `lineas_ajustadas` en `tedp_estado_pago_detalle` (`id_edp`, `orden_linea`, `concepto`, `subtitulo`, `unidad_cobro`, `cantidad`, `precio_unitario`, `monto_subtotal`).
       2. Calcula `subtotalBase = SUM(monto_subtotal)` de las líneas guardadas; si `tipo_emision === 'PARCIAL_AVANCE'`, `nuevoNeto = Math.max(0, Math.round(subtotalBase - descuentoNum))`; si es `CIERRE_MENSUAL`, descuenta `monto_descuento_edp_anteriores`; calcula `nuevoIva = Math.round(nuevoNeto * 0.19)` y `nuevoTotal = nuevoNeto + nuevoIva`.
       3. Actualiza `tedp_estado_pago` (`monto_subtotal_base`, `descuento_tesoreria`, `motivo_descuento`, `id_user_ajuste_tesoreria`, `monto_neto`, `monto_iva`, `monto_total`, `edicion_manual_lineas = true`, `id_doc_pdf_edp = NULL`, manteniendo `snapshot_conciliacion_json = NULL`).
     - **Auto-Materialización Relacional cuando `id_edp` es `null` (`Derogación Total de edp_ajustes_v1` — `INV-EDP-21`):** Si la OT aún no posee un EDP activo en `tedp_estado_pago`, `guardarAjustesTesoreria` invoca `asegurarEdpBorradorRelacional` para crear el registro `BORRADOR` en `tedp_estado_pago` + `tedp_estado_pago_detalle` + `tedp_estado_pago_reporte`. **Queda terminantemente prohibido escribir o leer `edp_ajustes_v1` en `tpry_proyecto.json_field`.**
4. **Eslabón 4 y 5 — Respeto Absoluto en Motor SSOT, Visor Web, PDF Oficial, Contabilidad y BI (`motorValorizacionService.js` & `estadoPagoController.js`):**
   - En `calcularLiquidacionProyecto` (`motorValorizacionService.js`):
     - Incluye `e.edicion_manual_lineas`, `e.dias_respaldados_override`, `e.descuento_tesoreria`, `e.motivo_descuento`, `e.id_user_ajuste_tesoreria` y `e.monto_subtotal_base` al consultar `tedp_estado_pago`.
     - Si `targetEdp` posee `Boolean(targetEdp.edicion_manual_lineas) === true` (o fallback histórico de solo lectura `targetEdp?.snapshot_conciliacion_json?.edicion_manual_lineas === true`) y existen filas en `tedp_estado_pago_detalle` para `targetEdp.id_edp`, **NO sobreescribe las líneas con `crm_v1.lineas_servicio`**: construye **simultáneamente `lineas_conciliadas`, `detalles_pdf` y `resumen_financiero`** desde las filas persistidas en `tedp_estado_pago_detalle` + `targetEdp.descuento_tesoreria` (`INV-EDP-21`).
   - En `generarPdfEdp` (`estadoPagoController.js`, líneas `1152-1166`):
     - Si `edp?.snapshot_conciliacion_json?.edicion_manual_lineas === true && detallesPersistidos.length > 0`, usa **obligatoriamente `detallesPersistidos`** (incluso en estado `BORRADOR`, `EN_CONTABILIDAD` u `OBSERVADO_CONTABILIDAD`), garantizando que el PDF descargado o previsualizado muestre al centavo las mismas líneas, glosas, cantidades y totales editados por Yiara en la Carátula Web.

### `INV-EDP-14`: Prohibición de Glosas Genéricas `1.00 GL` en Servicios Horarios, Restauración del Desglose Comercial y Saneamiento Masivo SQL *(Ref. `REQ-1203` — 28-Nov-2026)*
1. **Causa Raíz Resuelta:**
   - Se prohíbe en todo el flujo de EDP colapsar servicios cotizados por hora o líneas comerciales descriptivas en una fila genérica sintética `"Servicio Operacional y Arriendo de Grúa según liquidación aprobada"` con `unidad_cobro = 'GL'`, `cantidad = 1.00` y `precio_unitario = monto_neto` (como ocurrió en `EDP-GSP-2611-00053-1` tras el backfill de `v2.0.6`).
2. **Eslabón 1, 2 y 3 — Motor, Persistencia en `tedp_estado_pago_detalle` y Sincronización ITS (`motorValorizacionService.js`, `estadoPagoController.js`, `ModalCaratulaEDP.vue`):**
   - Al emitir corte (`emitirCorteEdp`), recalcular borrador o reconstruir líneas desde `conciliarEdpProyectoCanonica`:
     - **`concepto`:** `${tipo} — ${subcategoria}` de la línea comercial (ej. `GRUAS TELESCOPICAS — GRUA 50 TON`).
     - **`subtitulo`:** `${descripcion}` comercial íntegra pactada en cotización (ej. `HORAS MINIMAS DIARIAS GRUA 50 TONELADAS SIN RIGGER`).
     - **`unidad_cobro`:** `'Horas'` para servicios horarios/mensuales por hora, `'Valor Fijo'` para sumas alzadas, `'Traslado'` para fletes.
     - **`cantidad`:** Total numérico exacto de horas facturables del corte (ej. `9.0` o `18.5`), jamás `1.00` cuando existe tarificación horaria.
     - **`precio_unitario`:** Valor unitario por hora pactado (ej. `$85.000` o `$80.000`), jamás el subtotal total de la línea.
     - **`monto_subtotal`:** `Math.round(cantidad * precio_unitario)`.
   - En `generarPdfEdp` (`estadoPagoController.js`):
     - `detallesPersistidos` de `tedp_estado_pago_detalle` **NO** puede pisar a `conciliacion.detalles_pdf` si la fila persistida contiene el texto placeholder heredado `'Servicio Operacional y Arriendo de Grúa según liquidación aprobada'` (o glosa genérica `1.00 GL` sin `edicion_manual_lineas === true`). En tal caso, toma `conciliacion.detalles_pdf` (si cuadra con `edp.monto_neto`) y auto-repara `tedp_estado_pago_detalle`.
   - En `sincronizarCobroDesdeIts` (`ModalCaratulaEDP.vue`):
     - Cruza los equipos/jornadas del ITS con las líneas comerciales de la OT (`lineas_cotizadas` / `crm_v1.lineas_servicio`) para poblar `descripcion` (`${tipo} — ${subcategoria}`), `subtitulo` (`${descripcion}` comercial), `unidad = 'Horas'`, `cantidad = horas` y `valorUnitario = tarifa_hora`, evitando textos genéricos cuando existe glosa comercial.
3. **Eslabón 4 y 5 — Formato Visual en Carátula Web y PDF Oficial (`edpPdfService.js`):**
   - En `buildEdpHtml` (`edpPdfService.js`), cada fila de `3. LIQUIDACIÓN FINANCIERA DEL ESTADO DE PAGO` renderiza:
     - Línea principal en negrita (`concepto`) + segunda línea descriptiva gris (`subtitulo`, cuando exista).
     - Columna `UNIDAD`: `Horas` (o la unidad comercial de la línea).
     - Columna `CANTIDAD`: si `unidad_cobro` contiene `'HORA'`, se imprime formateada como **`${Number(cantidad).toFixed(1)} hrs`** (ej. `9.0 hrs`, `18.5 hrs`); si es ítem unitario (`Valor Fijo`, `Traslado`), se imprime entero limpio (`1`).
     - Columna `TARIFA UNITARIA`: valor unitario formateado CLP (`$ 85.000`), y `SUBTOTAL NETO`: subtotal CLP (`$ 765.000`).
4. **Saneamiento Masivo SQL en Base de Datos (`Mandato Cero Parches`):**
   - Se ejecuta auditoría y remediación SQL atómica (con respaldo previo) en `sch_leangsp` (`DEV`) y `sch_leangsp_prod` (`PROD`) sobre todos los registros de `tedp_estado_pago_detalle` que posean el concepto sintético `'Servicio Operacional y Arriendo de Grúa según liquidación aprobada'`, reemplazándolos por sus líneas detalladas reales calculadas con `conciliarEdpProyectoCanonica` (preservando `monto_neto`, `monto_iva` y `monto_total` cuadrados al peso).

### `INV-EDP-15`: Edición Gobernada de Fechas en Carátula de Estado de Pago (`ModalCaratulaEDP.vue` & `estadoPagoController.js`) *(Ref. `REQ-1203` — 28-Nov-2026)*
1. **Eslabón 1 — Captura en UI (`ModalCaratulaEDP.vue`):**
   - Mientras `!esFacturado && !soloLectura` y el usuario posea rol habilitado (`esHabilitadoEdicion`: Control de Gestión/PMO, Jefatura de Operaciones, Contabilidad/Tesorería, Administración), la Carátula del EDP permite editar mediante controles `<input type="date">`:
     - **`fecha_emision`** (`Fecha de Emisión`)
     - **`fecha_corte_inicio`** y **`fecha_corte_fin`** (`Período de Cobro`, con validación bloqueante `fecha_corte_fin >= fecha_corte_inicio`).
2. **Eslabón 2 y 3 — Contrato API y Persistencia Relacional (`estadoPagoController.js`):**
   - Endpoint **`PUT /api/operaciones/edp/:id_edp/fechas`** (y soportado transaccionalmente dentro de `POST /api/operaciones/edp/ajustes-tesoreria`):
     - Valida RBAC, rechaza `HTTP 409` si `estado_edp === 'FACTURADO_CONFORME'` y valida `fecha_corte_fin >= fecha_corte_inicio` (`HTTP 400` si se viola).
     - Actualiza en `tedp_estado_pago`: `fecha_emision`, `fecha_corte_inicio`, `fecha_corte_fin` y `updated_at = NOW()` sin Zona Horaria desplazada (`DATE` / `YYYY-MM-DD`).
3. **Eslabón 4 y 5 — Visualización en Consola Web y PDF Oficial (`edpPdfService.js`):**
   - Refresca instantáneamente el iframe de previsualización y los encabezados de `ModalCaratulaEDP.vue`, imprimiendo las fechas actualizadas en el Banner (`Fecha Emisión: DD/MM/YYYY`) y en la Caja 2 (`Período Cobro: DD/MM/YYYY al DD/MM/YYYY`) del PDF Oficial.

### `INV-EDP-16`: Desacoplamiento Administrativo y Continuidad Operativa en Estado 5 — `INV-CIERRE-04` *(Ref. `REQ-1206` — 30-Nov-2026)*
1. **Principio Rector (Continuidad de Faena en `Estado 5`):**
   - En servicios prolongados o con cortes mensuales/parciales, la emisión y facturación DTE de uno o más EDPs es un evento **administrativo-contable**, completamente desacoplado del estado físico de la operación en terreno (`SPEC-020` `INV-CIERRE-01..04`).
   - El hecho de haber facturado todos los reports generados hasta la fecha de corte (`0` reports libres en ese instante) **NO** implica término de servicio ni habilita cerrar la OT desde Contabilidad cuando la operación continúa abierta en `id_proyecto_estado = 5`.
2. **Guardas Obligatorias en Backend (`estadoPagoController.js`):**
   - **`emitirCorteEdp` (`POST /api/operaciones/edp/emitir-corte`):**
     - Inicializa `cerrar_ot_al_facturar` según `INV-EDP-04`: `false` por defecto para `PARCIAL_AVANCE` y `CIERRE_MENSUAL` (salvo envío explícito `cerrar_ot_al_facturar: true` por retiro definitivo en campo); `true` por defecto para `TERMINO_ANTICIPADO`.
   - **`firmarPasoEdp` (`POST /api/operaciones/edp/firmar-paso`) y `guardarSoporteDocumentalEDP` (`POST /api/operaciones/edp/soporte-documental`):**
     - Al alcanzar `FACTURADO_CONFORME`, **prohibido** promover `tpry_proyecto.id_proyecto_estado` desde `5` a `7` (o `6`) cuando `cerrar_ot_al_facturar === false`.
     - La transición a `id_proyecto_estado = 7` (`Facturado`) se ejecuta únicamente si:
       1. No existen reports activos libres sin EDP ni otros EDPs activos pendientes de facturación, **Y**
       2. Se cumple al menos una condición operativa habilitante: la OT ya se encontraba cerrada operativamente (`tpry_proyecto.id_proyecto_estado >= 6` por Vía A o Vía B de `SPEC-020 INV-CIERRE-03`) **o** el EDP posee `cerrar_ot_al_facturar === true` explícito.
     - En cualquier otro caso, si la OT está en `id_proyecto_estado = 5`, permanece estrictamente en **`5` (En Ejecución / Faena)** habilitada para continuar recibiendo Reports Diarios PWA y futuros cortes de EDP.
3. **Controles de Interfaz Web (`GestorOportunidades.vue` & `ModalCaratulaEDP.vue`):**
   - **`GestorOportunidades.vue` (`ModalEmitirCorte`):** El switch/checkbox `[ ] Cerrar OT al facturar este EDP (Solo retiro definitivo de obra)` se inicializa **desmarcado (`false`) por defecto** tanto en `PARCIAL_AVANCE` como en `CIERRE_MENSUAL`, marcándose automáticamente en `true` únicamente en `TERMINO_ANTICIPADO`.
   - **`ModalCaratulaEDP.vue`:** Cuando la OT asociada permanece operativamente activa (`id_proyecto_estado === 5` o `!edp.cerrar_ot_al_facturar`), despliega en cabecera un badge informativo explícito: **`OT Activa en Faena (Este EDP no cierra la operación)`**.

---

## 2. Modelo Físico de Datos Relacional (`sch_leangsp` / `sch_leangsp_prod`)

### 2.1. Tabla Maestra `tedp_estado_pago`
Columnas canónicas activas:
- **Identificación y Corte:** `id_edp` (PK), `id_proyecto` (FK `tpry_proyecto`), `numero_edp`, `correlativo_edp`, `naturaleza_edp` (`'DE_COBRO' | 'INFORMATIVO'`), `tipo_emision` (`'PARCIAL_AVANCE' | 'CIERRE_MENSUAL' | 'TERMINO_ANTICIPADO'`), `cerrar_ot_al_facturar`, `incluir_traslado BOOLEAN NOT NULL DEFAULT true`, `incluir_anexos_dossier BOOLEAN NOT NULL DEFAULT true`, `edicion_manual_lineas BOOLEAN NOT NULL DEFAULT false`, `dias_respaldados_override INTEGER NULL`, `fecha_emision`, `fecha_corte_inicio`, `fecha_corte_fin` (`CHECK fecha_corte_fin >= fecha_corte_inicio`), `dias_liquidados`, `horas_periodo`, `horas_acumuladas_fecha`.
- **Montos y Saldos:** `monto_subtotal_base`, `descuento_tesoreria`, `motivo_descuento`, `id_user_ajuste_tesoreria`, `monto_acumulado_obra_neto`, `monto_descuento_edp_anteriores`, `monto_neto`, `monto_iva`, `monto_total`.
- **Observaciones y Excepciones del Documento (Visibles en Web y PDF):**
  - `observaciones TEXT` *(Observación del corte / situación operativa o comercial visible para San Pablo y el Cliente)*.
  - `excepcion_piso_minimo BOOLEAN`, `motivo_excepcion TEXT`.
- **Máquina de Estados y Circuito FES:**
  - `estado_edp`: `'BORRADOR' | 'EMITIDO_INFORMATIVO' | 'EN_CONTABILIDAD' | 'OBSERVADO_CONTABILIDAD' | 'FACTURACION_PARCIAL' | 'FACTURADO_CONFORME' | 'ANULADO'`.
  - `paso_actual`: `1` (Control de Gestión), `2` (Contabilidad), `3` (Cerrado/Facturado).
  - **Firma 1 (Control de Gestión):** `id_user_firma_1`, `fecha_firma_1`, `codigo_fes_1`, `obs_firma_1`, `copia_cliente_enviada`, `email_cliente_copia`.
  - **Firma 2 (Contabilidad):** `id_user_firma_2`, `fecha_firma_2`, `codigo_fes_2`, `obs_firma_2`, `folio_factura_erp`, `fecha_facturacion_erp`, `archivo_factura_pdf_path`.
  - **Devolución Contable:** `id_user_devolucion`, `fecha_devolucion`, `motivo_devolucion`.
  - **Anulación:** `anulado_por`, `fecha_anulacion`, `motivo_anulacion`.

### 2.2. Tabla de Líneas Conciliadas `tedp_estado_pago_detalle`
- `id_edp_detalle` (PK), `id_edp` (FK `ON DELETE CASCADE`), `orden_linea`, `tipo_item`, `id_equipo`, `concepto`, `subtitulo`, `unidad_cobro`, `cantidad`, `precio_unitario`, `monto_subtotal`.
- **Regla de Sincronización en Borrador:** Si el EDP se encuentra en `BORRADOR` u `OBSERVADO_CONTABILIDAD`, la generación de PDF y el visor recalculan con `conciliarEdpProyectoCanonica` y sincronizan `tedp_estado_pago` + `tedp_estado_pago_detalle` para no servir jamás montos obsoletos. Una vez `FACTURADO_CONFORME`, el snapshot financiero queda sellado e inmutable.

### 2.3. Tabla Puente `tedp_estado_pago_reporte`
- `PRIMARY KEY (id_edp, id_reporte_avance)`, `horas_operadas_snap`, `horas_facturables_snap`, `horas_sobretiempo_snap`, `tarifa_hora_aplicada`, `subtotal_jornada_neto`, `created_at`.

### 2.4. Tabla Multi-Factura `tedp_factura_dte`
- `id_factura_dte` (PK), `id_edp` (FK `ON DELETE CASCADE`), `id_proyecto` (FK), `folio_dte`, `tipo_dte`, `rut_emisor`, `razon_social_emisor`, `rut_receptor`, `razon_social_receptor`, `fecha_emision`, `fecha_vencimiento`, `monto_neto`, `monto_iva`, `monto_total`, `archivo_url`, `nombre_archivo`, `formato_detectado`, `observaciones`, `registrado_por`, `created_at`.

---

## 3. Circuito Operacional, Gobernanza RBAC y Notificaciones

### 3.1. Separación Kanban vs. Torre PMO
- **Tablero Kanban (`GestorOportunidades.vue`):** En la Subpestaña 7, Comercial puede seleccionar jornadas para consulta/emisión de cortes según permisos y subir **Órdenes de Compra (`OC / HES`)** en el Paso 3 (disparando constancia por correo a Contabilidad). La edición de tarifas/descuentos y la carga fiscal de Facturas DTE son de **solo lectura** en Kanban y se operan en **Torre PMO / Perspectiva Contabilidad**.

### 3.2. Gobernanza de Edición Económica, Sincronización ITS y Solicitudes RFC (`INV-EDP-13`)
- **Edición Directa de Líneas, Tarifas y Descuentos (`POST /api/operaciones/edp/ajustes-tesoreria`):** Habilitada (mientras `estado_edp != 'FACTURADO_CONFORME'`) para **Control de Gestión (`Yiara Mendoza` / `GSP_PMO`)**, **Jefatura de Operaciones (`Jorge Ponce`)**, **Contabilidad y Tesorería (`Maritza / Pamela Seguel` / `GSP_CONTA`)** y **Administración del Sistema (`id_rol = 1` / `sgajardoc@gmail.com`)**, incluyendo sincronización en 1 clic desde el ITS y persistencia relacional en `tedp_estado_pago_detalle` + `tedp_estado_pago`.
- **Solicitud de Modificación (`RFC` — `POST /api/operaciones/edp/solicitar-modificacion`):** Los perfiles comerciales o en modo consulta disponen del botón `[ 📝 Solicitar Modificación de EDP ]`, que registra la solicitud y notifica por Email (alto contraste) y WhatsApp con Deep Link directo a Control de Gestión, Tesorería y Administración.

### 3.3. Circuito de 2 Hitos FES (`POST /api/operaciones/edp/firmar-paso`)
1. **Hito 1 — Control de Gestión (Yiara Mendoza):**
   - Valida con PIN FES (`SHA-256` normalizado `trim().toLowerCase()`).
   - Incluye control opcional `[x] Enviar copia al Cliente` con input editable de correo del mandante.
   - Si es `INFORMATIVO` $\to$ queda en `EMITIDO_INFORMATIVO` (fin del circuito).
   - Si es `DE_COBRO` $\to$ pasa a `EN_CONTABILIDAD` (`paso_actual = 2`) y envía correo oficial a Contabilidad (`Maritza Seguel`), Comercial responsable (`tpry_proyecto.id_usuario_creacion`), Gerencia (`Omar Ghiselini`), Coordinación (`Jonathan Castillo`) y Operaciones (`Jorge Ponce`), con `CC` a `Yiara Mendoza`, adjuntando Deep Link directo a Contabilidad (`/torre?view=contabilidad&id_proyecto={id}&id_edp={id_edp}&accion=caratula`) y enlace al PDF.
2. **Hito 2 — Contabilidad y Facturación (Desacoplado en 2 Dimensiones Ortogonales — `INV-EDP-20` / `REQ-1212`):**
   - **Dimensión A — Subida de Factura(s) DTE Laudus (`Catalina Rain` / Equipo Facturación y Contabilidad — `POST /soporte-documental`):**
     - Sube 1 o $N$ PDFs de Factura Laudus/SII (`/parsear-dte-pdf` + `/soporte-documental` $\to$ `tedp_factura_dte` con trazabilidad de `registrado_por`).
     - **Prohibición de Auto-Aprobación:** Subir facturas **jamás** estampa `id_user_firma_2` ni auto-aprueba el EDP en `FACTURADO_CONFORME` si aún no existe firma FES de Contabilidad (`id_user_firma_2 IS NULL`). Mientras falte dicha firma, el EDP permanece en `EN_CONTABILIDAD` (si $\sum \text{Neto DTE} \ge \text{Neto EDP}$) o `FACTURACION_PARCIAL` (si $0 < \sum \text{Neto DTE} < \text{Neto EDP}$), notificando a `Maritza Seguel` para su aprobación formal. Si el EDP **ya** contaba con `id_user_firma_2 IS NOT NULL` previo y la factura cubre el 100% del neto, pasa deterministamente a `FACTURADO_CONFORME` (`paso_actual = 3`).
   - **Dimensión B — Aprobación Formal FES de Contabilidad (`Maritza Seguel` / Jefatura Contabilidad o Administración — `POST /firmar-paso` con `paso = 2`):**
     - Restringida por Segregación de Funciones (`HTTP 403 SEGREGACION_FUNCIONES_CONTA` para perfiles operativos de facturación como `Catalina Rain` / `Brenda Martínez`).
     - **Orden Libre Sin Bloqueo Cruzado:** Maritza puede aprobar con su PIN FES **antes** de que Catalina emita/suba la factura (dejando `id_user_firma_2` estampado en `EN_CONTABILIDAD` y avisando a Catalina para facturar) **o después** de que Catalina haya subido la factura (pasando a `FACTURADO_CONFORME` si el saldo DTE está cubierto, o `FACTURACION_PARCIAL` si es parcial).
   - **Camino Alternativo (Devolver con Observaciones):** Acción `DEVOLVER` (exclusiva de Aprobador Contabilidad y bloqueada con `HTTP 409` si existen DTEs activos sin desvincular) con motivo obligatorio $\to$ estado `OBSERVADO_CONTABILIDAD`, `paso_actual = 1`, limpia firmas 1 y 2 y notifica a Yiara Mendoza con Deep Link directo, **preservando intacta** la columna `observaciones` del corte.

---

## 4. Estructura Canónica del Dossier PDF Oficial (`edpPdfService.js` — `wkhtmltopdf`)

Motor exclusivo: `xvfb-run wkhtmltopdf` (0% Puppeteer), tamaño A4 vertical:

1. **Página 1 — Carátula Ejecutiva:**
   - **Membrete Multi-Empresa:** Logo Base64 y datos tributarios dinámicos de la sociedad emisora (`tpry_proyecto.id_empresa` $\to$ `tpar_empresas`).
   - **Banner Principal:** Naturaleza (`ESTADO DE PAGO` vs `ESTADO DE AVANCE INFORMATIVO`), Correlativo (`N° X`), Modalidad (`AVANCE PARCIAL`, `CIERRE MENSUAL`, `TÉRMINO ANTICIPADO`), Folio (`EDP-XXX-YY`), Código OT, Respaldo ITS (si existe) y Fecha de Emisión.
   - **Cajas 1 y 2:** Datos del Cliente Mandante (Razón Social, RUT, Contacto, Condición de Pago, N° OC/HES) y Datos de Faena y Período (Obra, Ubicación, Período de Cobro `DD/MM/YYYY al DD/MM/YYYY`, Ejecutivo Comercial, Folio(s) DTE si ya facturado).
   - **Banda de 3 KPIs Operativos:** `Jornadas Respaldadas (N DÍAS)` | `Desglose Horas (Base + Extra)` | `= Total Horas Facturables`.
   - **Sección 3 — Tabla de Liquidación Financiera:**
     - Únicamente líneas comerciales reales conciliadas (0 filas auxiliares operativas `is_linea_base = false` a `$0`), con horas consolidadas de todos los equipos que ejecutaron el servicio (incluyendo relevos).
     - Descuento de Tesorería (si aplica) y Cuadro Acumulativo de Saldos (`Total Acumulado Obra` $-$ `EDPs Anteriores` $=$ `Líquido Neto a Facturar`, `IVA 19%`, `Total Bruto`).
   - **Bloque de Observaciones del Estado de Pago (Renderizado Condicional cuando existe `edp.observaciones` o `edp.motivo_excepcion`):**
     - Recuadro formal visible en Página 1 debajo de la tabla financiera y encima del cuadro de firmas:
       - Título: `OBSERVACIONES / NOTAS DEL ESTADO DE PAGO`
       - Contenido: Texto íntegro de `edp.observaciones` (respetando saltos de línea) y, si aplica `TERMINO_ANTICIPADO`, `Motivo Término Anticipado: {motivo_excepcion}`.
   - **Sección 4 — Certificación FES Interna (2 Columnas al 50%):**
     - Columna 1: `1. Control de Gestión` (Nombre, Hash `codigo_fes_1`, Fecha).
     - Columna 2: `2. Contabilidad y Facturación` (Nombre, Folio(s) DTE, Hash `codigo_fes_2`, Fecha; en modo `INFORMATIVO` indica `Exento de Facturación DTE`).
2. **Páginas 2+ — Anexo de Respaldos Firmados en Terreno (`INV-EDP-10` & `INV-12`):**
   - Fichas de cada Report Diario incluido en el corte (excluyendo días con `dias_laborales_override = false` y sin tabla redundante de horómetros).
   - Horarios formateados en `America/Santiago` (`HH:MM`), duración de colación (`1.0 hrs` / `30 min` / `Sin colación` — nunca hora de inicio/fin de colación), observaciones de terreno y estampa de Firma Manuscrita del receptor mandante (o sello de Contingencia Autorizada sin Firma + coordenadas GPS).
   - **Control `excluirAnexos` (`incluir_anexos_dossier`):**
     - **Modo Completo con Hoja Verde (`incluir_anexos_dossier = true`, por defecto):** Hojas `1..N` Carátula + **`1` plana oficial FES** por cada report diario validado + **hojas verdes y respaldos físicos/escaneados autorizados** en `privacidad_pdf.docs_incluidos_pdf`, sujeto al **Candado Anti-Draft Loop (`INV-12`)**, prohibiendo concatenar el propio `rep.id_doc_pdf` o PDFs preliminares sin sello `FES-REP-` o con OT/día discrepante.
     - **Modo Ejecutivo (`incluir_anexos_dossier = false`, opcional):** Excluye respaldos escaneados y adjuntos secundarios, entregando exclusivamente Carátula + `1` plana oficial FES por report diario (`0` páginas residuales).

---

## 5. Matriz de Endpoints Oficiales (`/api/operaciones/edp/*`)

| Método | Ruta | Propósito |
| :--- | :--- | :--- |
| `GET` | `/api/operaciones/edp/proyecto/:id_proyecto` | Lista todos los EDPs del proyecto (`estados_pago`), reportes disponibles y reportes liquidados (incluyendo `observaciones`, `incluir_traslado` e `incluir_anexos_dossier`). |
| `POST` | `/api/operaciones/edp/emitir-corte` | Emite un corte `DE_COBRO` o `INFORMATIVO`, guarda `observaciones`, `incluir_traslado` e `incluir_anexos_dossier`, calcula con `calcularLiquidacionProyecto` y vincula reportes. |
| `PUT` | `/api/operaciones/edp/:id_edp/config-dossier` | Actualiza `tedp_estado_pago.incluir_anexos_dossier` (`INV-EDP-10`) y refresca la configuración del Dossier PDF Oficial. |
| `PUT` | `/api/operaciones/edp/:id_edp/observaciones` | Actualiza `tedp_estado_pago.observaciones` mientras el EDP no esté cerrado en `FACTURADO_CONFORME`. |
| `PUT` | `/api/operaciones/edp/:id_edp/fechas` | Actualiza `fecha_emision`, `fecha_corte_inicio`, `fecha_corte_fin` y `dias_respaldados_override` en `tedp_estado_pago` (`INV-EDP-15` & `INV-EDP-21`). |
| `PUT` | `/api/operaciones/edp/:id_edp/jornadas` | Actualiza relacionalmente las jornadas (`reportes_ids`) vinculadas a un EDP en `BORRADOR` u `OBSERVADO_CONTABILIDAD` (`tedp_estado_pago_reporte` + `tedp_reporte_avance.id_edp`) y recalcula si `edicion_manual_lineas = false` (`INV-EDP-21`). |
| `DELETE` | `/api/operaciones/edp/:id_edp/edicion-manual` | Limpia `edicion_manual_lineas = false` en un EDP no facturado y regenera `tedp_estado_pago_detalle` desde la cotización vigente y los reports del corte (`INV-EDP-21`). |
| `POST` | `/api/operaciones/edp/:id_edp/anular-borrador` | Anula un EDP sin DTEs activos y libera sus reportes (`id_edp = NULL`). |
| `GET` | `/api/operaciones/edp/:id_edp/pdf` | Compila y entrega el PDF Oficial de un EDP específico (recalculando si sigue en `BORRADOR`). Aplica candado RBAC `HTTP 403 EDP_NO_VISADO` a perfil `COMERCIAL` si `id_user_firma_1 IS NULL` o `BORRADOR` (`INV-EDP-12`). |
| `GET` | `/api/operaciones/edp/proyecto/:id_proyecto/pdf` | Compila el PDF del EDP activo del proyecto (acepta `?id_edp=`). Aplica el mismo candado RBAC `HTTP 403 EDP_NO_VISADO` (`INV-EDP-12`). |
| `POST` | `/api/operaciones/edp/firmar-paso` | Ejecuta Firma FES Paso 1 (Control de Gestión), Paso 2 (Contabilidad) o `DEVOLVER`, sin sobrescribir `tedp_estado_pago.observaciones`. |
| `POST` | `/api/operaciones/edp/soporte-documental` | Registra OC comercial o Factura DTE en `tedp_factura_dte` recalculando saldo y estado (`FACTURACION_PARCIAL` / `FACTURADO_CONFORME`). |
| `DELETE` | `/api/operaciones/edp/:id_edp/dte/:id_factura_dte` | Elimina una Factura DTE errónea antes del cierre FES de Contabilidad y recalcula el estado del EDP. |
| `POST` | `/api/operaciones/edp/parsear-dte-pdf` | Extrae automáticamente folio, RUTs, fecha y montos desde el PDF de Laudus/SII. |
| `POST` | `/api/operaciones/edp/parsear-oc-pdf` | Extrae datos de OC y alerta discrepancias de RUT frente al cliente de la OT. |
| `POST` | `/api/operaciones/edp/ajustes-tesoreria` | Persiste líneas editadas, fechas, observaciones o descuentos **exclusivamente en `tedp_estado_pago` + `tedp_estado_pago_detalle`** (auto-materializando `BORRADOR` si `id_edp = null`, `0%` uso de `tpry_proyecto.json_field` — `INV-EDP-21`). |
| `POST` | `/api/operaciones/edp/solicitar-modificacion` | Crea solicitud formal `RFC` y notifica por Email + WhatsApp con Deep Link. |
| `POST` | `/api/operaciones/edp/resolver-solicitud-modificacion` | Marca una solicitud `RFC` como `APLICADA` o `DESCARTADA`. |

---

## 6. Criterios de Certificación QA Determinista Vigentes

1. **Cuadratura de Horas en Relevos y Días No Correlativos (`INV-EDP-05`):** En `OT #33` (`GSP-2611-00004` — METTCO, `EDP-033-02` con días `03/11` de `9.0 hrs` en `TRPS.20-8` y `12/11` de `10.0 hrs` en `RSPL.82-3`), el motor ignora la fila auxiliar `rel-eq-56` (`is_linea_base: false`, `$0`), elimina la 3ª fila a `$0` del cuadro financiero y cobra exactamente **`19.0 hrs (Parcial) × $58.000 = $1.102.000`** (+ traslado aplicable), cuadrando al 100% con el KPI superior `= 19.0 HRS FACTURABLES`.
2. **Visibilidad y Persistencia de Observaciones del Corte (`INV-EDP-07`):** Toda observación ingresada al emitir un corte o editada en `ModalCaratulaEDP.vue` persiste en `tedp_estado_pago.observaciones`, sobrevive intacta a la firma FES del Paso 1, es visible y editable en la Carátula Web para San Pablo y se imprime en la Página 1 del PDF Oficial para el cliente.
3. **Aislamiento `DE_COBRO` vs `INFORMATIVO` y Multi-DTE (`INV-EDP-03`):** Cortes informativos no bloquean jornadas ni pasan a Contabilidad; cortes de cobro bloquean jornadas (`409`), descuentan saldos acumulados y soportan múltiples facturas DTE en `tedp_factura_dte`.
4. **Dossier Completo con Hoja Verde vs Ejecutivo y Candado Anti-Draft (`INV-EDP-10` & `INV-12`):** Con `incluir_anexos_dossier = true` (por defecto), el PDF Oficial descargado y el enlace enviado por correo contienen carátula + 1 plana FES por report validado + hojas verdes/respaldos autorizados en `docs_incluidos_pdf` (sin bloquear archivos con `tipo_doc = 'REPORT_DIARIO'` que no sean `rep.id_doc_pdf` ni borradores sin FES); al desactivar `incluir_anexos_dossier = false` vía `PUT /config-dossier`, entrega carátula + exactamente 1 plana FES por report (`0` páginas residuales).
5. **Consistencia Comercial al 100% en Traslados/Fletes (`INV-EDP-11`):** Todo traslado/flete incluido (`incluir_traslado !== false`) devenga `cantidad = 1` y `100%` del valor unitario en UI, BD y PDF, sin liquidaciones `0.5` / `50%`.
6. **Gobernanza RBAC Pre-Hito 1 FES (`INV-EDP-12`):** Perfil `COMERCIAL` recibe bloqueo visual en UI y `HTTP 403 EDP_NO_VISADO` en ambos endpoints `/pdf` mientras el EDP esté en `BORRADOR` o `id_user_firma_1 IS NULL`; al firmar Hito 1 FES, la descarga se libera deterministamente.

---

## 7. Cierre Administrativo por Servicio Interno / Compensación Contable (`INV-EDP-13` / `REQ-1208`)

1. **Principio Fundamental (`INV-EDP-13`):**  
   Todo servicio ejecutado en terreno con maquinaria y tripulación propia que corresponda a movimientos internos de flota (traslados entre bases, mantenciones, apoyos de patio o servicios a empresas relacionadas del holding sin emisión de DTE tributario a terceros) puede liquidarse y cerrarse contablemente mediante la modalidad **`SERVICIO_INTERNO`** sin ingresar una factura tributaria falsa ni alterar la recaudación del SII/Laudus.

2. **Prohibición Absoluta de Facturas Fantasmas en Base de Datos:**  
   Queda **TERMINANTEMENTE PROHIBIDO** insertar registros ficticios en `tedp_factura_dte` (ej. folios `0`, `INTERNO`, `COMPENSADO` o montos inventados) para intentar forzar el cierre contable de un servicio interno.

3. **Mecanismo de Cierre en EDP y Persistencia Relacional:**  
   - En el endpoint `POST /api/operaciones/edp/soporte-documental`, cuando `modalidad_facturacion === 'SERVICIO_INTERNO'`:
     - El payload requiere obligatoriamente: `motivo_compensacion` (glosa no vacía con al menos 5 caracteres) y `declarar_facturado = true`.
     - Se actualiza el EDP objetivo marcando: `estado_edp = 'CERRADO_INTERNO'`, `paso_actual = 3`, `folio_factura_erp = 'SERVICIO INTERNO'` y se almacena la glosa en `observacion_devolucion` con fecha y usuario responsable.
     - **CERO inserciones en `tedp_factura_dte`**.
   - En `getPerspectivaContabilidad()`:
     - El EDP con `estado_edp === 'CERRADO_INTERNO'` recalcula `saldo_pendiente_facturar = 0`.
     - Semáforo contable: `semaforoContable = 'SERVICIO_INTERNO'`, etiqueta `Servicio Interno (Compensado $0)`.
     - Se excluye automáticamente de la cartera de cuentas por cobrar y saldo pendiente por facturar de Contabilidad.

4. **Transición Controlada de la OT (Estado 7):**  
   - Al marcarse el EDP como `CERRADO_INTERNO`, si la OT no tiene jornadas abiertas en curso (`libres = 0`) ni otros EDPs pendientes, transiciona deterministamente a **`id_proyecto_estado = 7` (Facturado / Cerrado Administrativo)**.

5. **Protección Integral de RRHH y Control de Gestión:**  
   - Las horas de trabajo, sobretiempos y viáticos devengados por los operadores, riggers y choferes en los reports de terreno se mantienen 100% íntegros y liquidables en la sábana de RRHH (`PerspectivaContabilidad.vue` y `sabana_servicios`), sin verse disminuidos ni anulados por el hecho de ser un servicio interno.
   - En el ITS, los costos operacionales reales de maquinaria y combustible se conservan para reflejar con veracidad el costo de la flota.

---

## 8. Liquidación RENTAL Diario y Mensual — Cobro Corrido Multi-Corte (`INV-EDP-17` / `REQ-1209`)

1. **Principio Fundamental (`INV-EDP-17`):**
   - Las OTs de categoría `RENTAL` (`linea_servicio = 'RENTAL'`, `sin_operador = true`) se liquidan por **período calendario corrido** sin requerir reports diarios de faena.
   - Se permite emitir Estados de Pago (`DE_COBRO` o `INFORMATIVO`) con **`reportes_ids: []`**, respaldados por el linaje probatorio **`Período Contractual Rental`**.

2. **Fórmulas Deterministas y Soporte Multi-Corte Mensual:**
   - **Base Mensual Inmutable (`1 mes = 30 días`):**
     - Para `Valor Fijo Diario`: $\text{Monto} = \text{dias\_arriendo\_cobrados} \times \text{tarifa\_diaria}$.
     - Para `Valor Fijo Mensual`:
       $$\text{meses\_enteros} = \left\lfloor \frac{\text{dias\_arriendo\_cobrados}}{30} \right\rfloor, \quad \text{dias\_extras} = \text{dias\_arriendo\_cobrados} \bmod 30$$
       $$\text{Monto} = \text{meses\_enteros} \times \text{tarifa\_mensual} + \text{round}\!\left(\frac{\text{dias\_extras}}{30} \times \text{tarifa\_mensual}\right)$$
   - **Multi-Corte Mensual Sin Cerrar la OT (`Estado 5`):**
     - Una OT `RENTAL` de larga duración puede emitir múltiples cortes parciales mensuales (ej. Corte 1: días 1–30, Corte 2: días 31–60) manteniendo la OT en **`id_proyecto_estado = 5` (En Ejecución)** mientras siga en arriendo.
     - Cada nuevo corte descuenta determinísticamente los días/montos ya cobrados en cortes `DE_COBRO` previos no anulados (`estado_edp <> 'ANULADO'`).

3. **Los 5 Eslabones E2E (`INV-EDP-17` — EDP RENTAL):**
   - **Eslabón 1 — Captura en UI (`SubpestanaLiquidacion.vue` / `ModalCaratulaEDP.vue`):**
     - Para OTs `RENTAL`, habilita la emisión directa sin seleccionar reports (`reportes_ids = []`), solicitando `fecha_corte_inicio`, `fecha_corte_fin` y `dias_arriendo_cobrados` (con pre-cálculo automático de días corridos inclusivos y deducción de cortes previos).
     - En `PerspectivaContabilidad.vue`, exhibe el semáforo **`EN_ARRIENDO_RENTAL`** mientras la OT `RENTAL` permanezca activa en `Estado 5`.
   - **Eslabón 2 — Contrato API (`POST /api/operaciones/edp/emitir`, `GET /api/operaciones/edp/contabilidad`):**
     - `POST /api/operaciones/edp/emitir` acepta `reportes_ids: []` cuando la OT es `RENTAL`, recibiendo `fecha_corte_inicio`, `fecha_corte_fin` y `dias_arriendo_cobrados`, validando solapamientos y aplicando la fórmula diaria o mensual (`base 30 días + proporcional (dias_extras / 30) * tarifa_mensual`).
     - Asigna linaje probatorio `Período Contractual Rental` y mantiene `tpry_proyecto.id_proyecto_estado = 5` en cortes parciales mientras no exista cierre de operación.
   - **Eslabón 3 — Persistencia Relacional PostgreSQL (`tedp_estado_pago`):**
     - Columna `tedp_estado_pago.dias_arriendo_cobrados NUMERIC(10,2)` junto a `fecha_corte_inicio`, `fecha_corte_fin` y `monto_neto` calculado.
   - **Eslabón 4 — Visualización Interna en Consola Web:**
     - `ModalCaratulaEDP.vue` muestra el detalle del período corrido (`fecha_corte_inicio` a `fecha_corte_fin`), `dias_arriendo_cobrados`, el linaje `Período Contractual Rental` y el historial de cortes previos descontados. Contabilidad visualiza el semáforo `EN_ARRIENDO_RENTAL`.
   - **Eslabón 5 — Salida en Documentos Oficiales PDF / Correo (`edpPdfService.js`):**
     - Para EDPs `RENTAL`, `edpPdfService.js` renderiza la tabla **"Detalle de Período de Arriendo Corrido"** (período, días corridos cobrados, tarifa diaria/mensual base 30 días y monto neto), **omitiendo por completo** cualquier tabla vacía de jornadas de operador y excluyendo `100%` cualquier reporte interno (`es_reporte_interno = true`).
     - **Invariante de Banda KPI para Servicios `VALOR_FIJO` y Días Calendario Únicos (`INV-EDP-18`):**
       1. El conteo de días respaldados en la cabecera KPI del PDF de EDP se calcula sobre **fechas calendario únicas** (`COUNT(DISTINCT fecha_reporte::date)` de `reportsComerciales`), nunca sobre el número bruto de filas cuando operan múltiples equipos en una misma fecha.
       2. Cuando el EDP corresponde exclusivamente a conceptos de Suma Alzada / Valor Fijo / Traslados (`totalHorasFacturables === 0` y ninguna línea tiene unidad horaria), `edpPdfService.js` oculta las cajas `0.0 HRS BASE + 0.0 HRS EXTRA` y `= 0.0 HRS FACTURABLES`, mostrando `Días de Servicio en Faena`, `Modalidad Contractual: VALOR FIJO / SUMA ALZADA` y `Respaldo Operativo`.
       3. En `asignacionRecursosController.js` y `reportDiarioController.ejecutarRolloverAutomaticoJornadas`, todo equipo con rol de transporte auxiliar (`Cama Baja`, `Tracto`, `Camioneta`, `Flete`, `Traslado`, `Escolta`) fuerza `genera_report_diario = false`, impidiendo la creación automática de reports `CERRADO_POR_DEFECTO` sobre camiones de traslado.

---

## 9. Gobernanza Multi-EDP y Multi-Factura DTE por Servicio Mensual / Avance en Perspectiva Contabilidad (`INV-EDP-19` / `REQ-1210` — P0-2)

### 9.1. Diagnóstico Forense y Hallazgos Empíricos de Base de Datos (`sch_leangsp` — Caso Metco `OT #36` / `GSP-2611-00007` y Barrido Transversal)
1. **Caso Testigo Real Auditado (`id_proyecto = 36` / `GSP-2611-00007` — `METTCO SPA` — `PLANTA FERRERO- FUNDO CARACAS`, referido operativamente como negocio `007 / 7007`):**
   - Contrato mensual activo en `id_proyecto_estado = 5`: `1 × CAMION PLUMA` (`180 hrs mínimas mensuales × $58.000 = $10.440.000`) + `1 × TRASLADO IDA/VUELTA` (`$200.000`), con `22` reports activos (`14` vinculados a EDPs y `8` libres).
   - Registra **3 EDPs `DE_COBRO` activos** simultáneos en `tedp_estado_pago`:
     - `id_edp = 2` (`EDP-036-01`, `PARCIAL_AVANCE`, `2026-11-04..2026-11-11`, `6` reports): `monto_neto = $2.043.000`, `estado_edp = 'FACTURADO_CONFORME'`, `folio_factura_erp = '9911901'`, **pero `0` filas en `tedp_factura_dte`** (único registro legacy sin respaldo relacional en `tedp_factura_dte` detectado en todo `sch_leangsp`).
     - `id_edp = 3` (`EDP-036-02`, `CIERRE_MENSUAL`, `2026-11-12..2026-11-17`, `5` reports): `monto_neto = $8.597.000` (`$10.640.000` base acumulada $-$ `$2.043.000` deducido de `EDP-036-01`), `estado_edp = 'BORRADOR'`, `0` DTEs.
     - `id_edp = 5` (`EDP-036-03`, `PARCIAL_AVANCE`, `2026-11-18..2026-11-20`, `3` reports): `monto_neto = $1.606.500`, `estado_edp = 'BORRADOR'`, `0` DTEs.
2. **Universo Transversal Multi-EDP / Multi-DTE Detectado en `sch_leangsp` (`DEV`):**
   - `OT #27` (`GSP-2611-1830-001` — Tren Alameda): `6` EDPs `DE_COBRO` + `3` EDPs con `naturaleza_edp = 'DE_COBRO'` pero `estado_edp = 'EMITIDO_INFORMATIVO'` (`EDP-027-01`, `EDP-027-03`, `EDP-027-06`) que contaminaban la suma de EDPs cobrables + `4` DTEs.
   - `OT #33` (`GSP-2611-00004` — `METTCO SPA`): `3` EDPs `DE_COBRO` (`EDP-033-01`, `EDP-033-02`, `EDP-033-03`).
   - `OT #108` (`GSP-2611-00054` — Ferrocarriles): `1` EDP `DE_COBRO` con `2` Facturas DTE (`F1-QA-20`, `F2-QA-20`) + `1` EDP `INFORMATIVO`.
   - `OT #177` (`GSP-2612-00083`) y `OT #181` (`GSP-2612-00087` — Rental Mensual): `2` EDPs `DE_COBRO` cada una (`EDP-01` `FACTURADO_CONFORME` `$1.500.000` con DTE `#9912092` + `EDP-02` `BORRADOR` `$400.000`).
3. **Seis Brechas Estructurales a Erradicar (`INV-EDP-19`):**
   1. **Colapso visual y de estado a un único `edpPrincipalRel`:** `getPerspectivaContabilidad` colapsaba los $N$ EDPs de una OT en un solo `edpPrincipalRel`, y `PerspectivaContabilidad.vue` mostraba un único botón sintético `EDP-{id_proyecto}` sin desglose por corte.
   2. **Subida de DTE sin selector de EDP Destino (`id_edp`):** `PerspectivaContabilidad.vue` invocaba `POST /operaciones/edp/proyecto/:id_proyecto/soporte-documental` sin `id_edp`, dejando que el backend eligiera heurísticamente un corte.
   3. **Pérdida de `id_edp` al abrir `ModalCaratulaEDP.vue` desde `Torre.vue` o Deep Link:** `Torre.vue` llamaba `abrirCaratulaEdpPMO(p.id_proyecto)` ignorando `id_edp` tanto en el evento `@abrir-edp` como en `onEdpActualizadoPMO` y en `route.query.id_edp`, y `ModalCaratulaEDP.vue` carecía de barra de conmutación rápida cuando `estados_pago.length > 1`.
   4. **Contaminación de `EMITIDO_INFORMATIVO` en `edpsBdRes`:** Registros históricos con `estado_edp = 'EMITIDO_INFORMATIVO'` entraban al cálculo de `monto_edp_neto` porque solo se filtraba `naturaleza_edp != 'INFORMATIVO'`.
   5. **Descuadre contable por folio ERP legacy sin fila en `tedp_factura_dte` (`EDP-036-01`):** Al coexistir un EDP con `folio_factura_erp` sin fila en `tedp_factura_dte` junto a nuevos EDPs con DTEs relacionales, el monto facturado de `EDP-036-01` se sobreescribía o desaparecía.
   6. **Estampado global erróneo de `factura_nro` sobre todos los reports de la OT:** En `getPerspectivaContabilidad` (`repsRes`), no se seleccionaba `ra.id_edp` y se estampaba `facturaNumero` (todos los folios del proyecto) sobre todas las jornadas del servicio, marcando falsamente como facturados los reports de meses posteriores aún en borrador o libres.

---

### 9.2. Definición Exhaustiva de los 5 Eslabones E2E (`INV-EDP-19`)

#### Eslabón 1 — Captura en UI (`PerspectivaContabilidad.vue` & `ModalCaratulaEDP.vue`)
1. **Selector Obligatorio de EDP Destino en Modal de Facturas DTE (`PerspectivaContabilidad.vue`, `modalDoc.tipo === 'DTE'`):**
   - **Perfiles Habilitados (RBAC):** `CONTABILIDAD / TESORERÍA` (`id_rol IN (6, 33)`), `ADMIN / SUPER_ADMIN` (`id_rol = 1`), `CONTROL DE GESTIÓN / PMO` (`id_rol IN (31, 32, 35)`) y `JEFATURA OPERACIONES`.
   - **Universo de EDPs Elegibles (`edpsFacturablesModal`):** Lista de `modalDoc.proceso.estados_pago_lista` con `naturaleza_edp === 'DE_COBRO'`, `estado_edp !== 'ANULADO'`, `estado_edp !== 'EMITIDO_INFORMATIVO'` y `estado_edp !== 'CERRADO_INTERNO'`. Se priorizan visualmente los pendientes de facturar (`saldo_pendiente_edp > 0` o `estado_edp !== 'FACTURADO_CONFORME'`), permitiendo seleccionar también un EDP con `FACTURACION_PARCIAL` o adjuntar una factura complementaria.
   - **Regla de Preselección e Interacción (`formSoporte.id_edp`):**
     - Si `abrirModalDoc('DTE', proceso, edpObjetivo)` recibe un `edpObjetivo` explícito (clic desde la sub-fila expandida de un EDP concreto), inicializa `formSoporte.id_edp = edpObjetivo.id_edp`.
     - Si se abre a nivel de fila OT y existe **exactamente `1` EDP pendiente de facturación** (`edpsPendientesFacturar.length === 1`), inicializa automáticamente `formSoporte.id_edp = edpsPendientesFacturar[0].id_edp`.
     - Si existen **`2` o más EDPs pendientes de facturación** y no se indicó `edpObjetivo`, `formSoporte.id_edp` inicia en `null` (`""`), desplegando en el `<select>` el placeholder obligatorio `-- Seleccione el Estado de Pago (EDP) a facturar * --` con borde ámbar de atención.
   - **Recálculo Reactivo al Cambiar `formSoporte.id_edp` (`onCambioEdpDestinoModal`):**
     - Si aún no se ha parseado un PDF (`!formSoporte.reconocido_auto`), actualiza `formSoporte.monto_facturado = edpSel.saldo_pendiente_edp > 0 ? edpSel.saldo_pendiente_edp : edpSel.monto_neto`, recalcula `monto_iva` (`19%`) y `monto_total`, y ajusta la comparación de `cubreTotal` en `onSeleccionarPdfFactura` contra el **`saldo_pendiente_edp` del EDP seleccionado** (nunca contra el saldo global de toda la OT).
   - **Validación Bloqueante en Botón Guardar:**
     - Cuando `formSoporte.modalidad_facturacion !== 'SERVICIO_INTERNO'`, el botón `Guardar y Asociar Factura DTE` permanece **deshabilitado (`:disabled`)** si `!formSoporte.id_edp` (cuando la OT tiene EDPs emitidos) o si `!formSoporte.factura_numero`. Si la OT no posee ningún EDP `DE_COBRO` emitido, muestra aviso bloqueante indicando que Control de Gestión debe emitir primero el corte EDP.
2. **Conmutador de Cortes EDP en Cabecera de `ModalCaratulaEDP.vue`:**
   - Cuando `(edpData?.estados_pago || []).length > 1`, renderiza bajo la cabecera principal una barra horizontal de píldoras clicables con todos los cortes del proyecto (`EDP-036-01 · $2.043.000 · Facturado`, `EDP-036-02 · $8.597.000 · Borrador`, etc.), resaltando el `idEdpActivo` actual y emitiendo `@seleccionar-edp="edp.id_edp"` al hacer clic en otro corte.

#### Eslabón 2 — Contratos API (`estadoPagoController.js` & `reportDiarioController.js`)
1. **`GET /api/operaciones/edp/perspectiva-contabilidad` (`estadoPagoController.getPerspectivaContabilidad`):**
   - En `repsRes` (consulta SQL `tedp_reporte_avance`, L4071), añade **`ra.id_edp`** al `SELECT`.
   - En `edpsBdRes` (consulta SQL `tedp_estado_pago`, L4352-4353), aplica filtro estricto:
     ```sql
     WHERE COALESCE(e.estado_edp, '') NOT IN ('ANULADO', 'EMITIDO_INFORMATIVO')
       AND COALESCE(e.naturaleza_edp, 'DE_COBRO') = 'DE_COBRO'
     ```
   - Indexa `dtesPorEdp` (`Map<Number, Array<DTE>>`) además de `dtesPorProyecto`, garantizando en cada factura `id_edp` y `numero_edp`.
   - Para cada EDP `e` de `edpsPorProyecto.get(p.id_proyecto)` construye un objeto enriquecido canónico en `estados_pago_lista`:
     ```json
     {
       "id_edp": 2,
       "id_proyecto": 36,
       "correlativo_edp": 1,
       "numero_edp": "EDP-036-01",
       "tipo_emision": "PARCIAL_AVANCE",
       "naturaleza_edp": "DE_COBRO",
       "estado_edp": "FACTURADO_CONFORME",
       "paso_actual": 3,
       "fecha_corte_inicio": "2026-11-04",
       "fecha_corte_fin": "2026-11-11",
       "total_reportes_agrupados": 6,
       "monto_neto": 2043000,
       "monto_iva": 388170,
       "monto_total": 2431170,
       "monto_facturado_edp": 2043000,
       "saldo_pendiente_edp": 0,
       "folio_factura_erp": "9911901",
       "facturas_dte": [],
       "facturas_count": 1,
       "firma_1_analista": {},
       "firma_2_contabilidad": null,
       "observacion_devolucion": null,
       "visado_hito_1": true,
       "habilitado_facturar_edp": false
     }
     ```
     *Regla matemática exacta por EDP:*
     - `dtesEdp = dtesPorEdp.get(Number(e.id_edp)) || []`
     - `sumaDtesEdp = dtesEdp.reduce((acc, f) => acc + Math.round(Number(f.monto_neto || 0)), 0)`
     - `tieneFolioLegacySinDte = dtesEdp.length === 0 && Boolean(e.folio_factura_erp) && e.folio_factura_erp !== 'SERVICIO INTERNO' && e.estado_edp === 'FACTURADO_CONFORME'`
     - `monto_facturado_edp = e.estado_edp === 'CERRADO_INTERNO' ? 0 : (sumaDtesEdp > 0 ? sumaDtesEdp : (tieneFolioLegacySinDte ? Math.round(Number(e.monto_neto || 0)) : 0))`
     - `saldo_pendiente_edp = e.estado_edp === 'CERRADO_INTERNO' ? 0 : Math.max(0, Math.round(Number(e.monto_neto || 0)) - monto_facturado_edp)`
     - `visado_hito_1 = Boolean(e.id_user_firma_1 || e.firma_1_analista || ['EN_CONTABILIDAD', 'FACTURACION_PARCIAL', 'FACTURADO_CONFORME'].includes(e.estado_edp))`
     - `habilitado_facturar_edp = Boolean(e.estado_edp !== 'CERRADO_INTERNO' && !['OBSERVADO_CONTABILIDAD', 'DEVUELTO_CONTABILIDAD'].includes(e.estado_edp) && (e.estado_edp !== 'FACTURADO_CONFORME' || saldo_pendiente_edp > 0) && (!requiereOcHes || tieneOc))`
   - **Totales Agregados del Proyecto con Precisión Multi-EDP:**
     - `edps_count = edpsProyectoLista.length`
     - `edps_facturados_count = edpsProyectoLista.filter(e => e.estado_edp === 'FACTURADO_CONFORME' || e.estado_edp === 'CERRADO_INTERNO').length`
     - `edps_pendientes_facturar_count = edpsProyectoLista.filter(e => e.estado_edp !== 'FACTURADO_CONFORME' && e.estado_edp !== 'CERRADO_INTERNO').length`
     - Cuando `edpsProyectoLista.length > 0`:
       - `montoEdpEmitido = sumaEdpsNeto` ($\sum \text{e.monto\_neto}$ de todos los EDPs `DE_COBRO` activos del proyecto).
       - `montoFacturadoNeto = edpsProyectoLista.reduce((acc, e) => acc + e.monto_facturado_edp, 0)` (garantizando que ningún EDP facturado se pierda ni pise a otro).
       - `saldoPendienteFacturar = edpsProyectoLista.reduce((acc, e) => acc + e.saldo_pendiente_edp, 0)`.
       - `saldo_exigible_inmediato = edpsProyectoLista.filter(e => e.habilitado_facturar_edp && e.visado_hito_1).reduce((acc, e) => acc + e.saldo_pendiente_edp, 0)`.
     - **Semáforo Contable Multi-EDP (`semaforo_contable` / `semaforo_label`):**
       - Si `edpsProyectoLista.length > 1`:
         - Si `todosEdpsFacturados && Number(p.id_proyecto_estado) >= 6 && reportsLibresCount === 0` $\to$ `FACTURADO` (`100% Facturado (${edps_count} EDPs · ${facturasDteLista.length || edps_facturados_count} DTE)`).
         - Si `todosEdpsFacturados && (Number(p.id_proyecto_estado) === 5 || reportsLibresCount > 0)` $\to$ `FACTURACION_PARCIAL` o `MENSUAL_AL_DIA_EN_FAENA` (`Cortes Emitidos Facturados (${edps_facturados_count}/${edps_count} EDPs) · Continúa en Faena`).
         - Si `edps_facturados_count > 0 && edps_pendientes_facturar_count > 0` $\to$ `FACTURACION_PARCIAL` (`Multi-EDP: ${edps_facturados_count}/${edps_count} Facturados · Saldo EDP $${saldoPendienteFacturar.toLocaleString('es-CL')}`).
   - **Imputación Exacta de `factura_nro` por Report (`Submenú 2` y `Planilla SERVICIOS`):**
     - Para cada `rep` de `repsProyecto`:
       - Si `rep.id_edp` existe en `edpsMapById`: `facturaReport = foliosDteDelEdp(rep.id_edp) || (edpRow.folio_factura_erp !== 'SERVICIO INTERNO' ? edpRow.folio_factura_erp : '') || ''`.
       - Si `rep.id_edp IS NULL`:
         - Si la OT tiene `edpsProyectoLista.length === 0` y `tieneFacturasEmitidas` (caso histórico sin EDP formal): usa `facturaNumero`.
         - Si la OT opera con EDPs (`edpsProyectoLista.length > 0`): `facturaReport = ''` (en `detalleJornadasPersonal`) y `facturado = 'N'`, `esta = reportValidadoFlag ? 'V' : 'P'` (en `hojaServicios`). **Prohibido estampar facturas de meses anteriores a jornadas nuevas no liquidadas.**
2. **`POST /api/operaciones/edp/proyecto/:id_proyecto/soporte-documental` y `POST /api/operaciones/edp/soporte-documental` (`estadoPagoController.guardarSoporteDocumentalEDP`):**
   - Acepta `{ id_proyecto, id_edp, id_user, oc, factura, declarar_facturado, modalidad_facturacion, motivo_compensacion }`.
   - **Validación de Integridad Relacional Cruzada (Fail-Closed):**
     - Si viene `requestedIdEdp`: verifica `Number(targetEdp.id_proyecto) === Number(id_proyecto)`; si no coincide, rechaza con **`HTTP 400 Bad Request`**: `{ success: false, code: 'EDP_PROYECTO_MISMATCH', message: 'El Estado de Pago seleccionado no pertenece a esta Orden de Trabajo.' }`.
     - Si **NO** viene `requestedIdEdp` al subir una `factura`: consulta cuántos EDPs `DE_COBRO` activos (`estado_edp NOT IN ('ANULADO', 'EMITIDO_INFORMATIVO', 'CERRADO_INTERNO', 'FACTURADO_CONFORME')`) existen en `id_proyecto`. Si existen **`2` o más** (o si hay $\ge 2$ EDPs `DE_COBRO` en total y ninguno predefinido), rechaza con **`HTTP 400 Bad Request`**: `{ success: false, code: 'EDP_DESTINO_REQUERIDO', message: 'Este servicio posee múltiples Estados de Pago activos. Debe seleccionar explícitamente a qué EDP se asocia la factura DTE.' }`.
   - **Cálculo de Cierre Exclusivo del EDP Seleccionado:**
     - `esCierreTotalEdp`: cuando `modalidad_facturacion === 'CIERRE_TOTAL'` o `declarar_facturado === true` o `sumaNetoEdp >= montoNetoEdp`, cierra en `FACTURADO_CONFORME` **únicamente `targetEdp.id_edp`**, dejando intactos los demás EDPs (`BORRADOR`, `EN_CONTABILIDAD`, `FACTURACION_PARCIAL`) del mismo servicio mensual.
     - En `modalidad_facturacion === 'MENSUALIDAD'`: si `sumaNetoEdp >= montoNetoEdp`, ese corte mensual (`targetEdp`) queda `FACTURADO_CONFORME`, mientras la OT permanece en `id_proyecto_estado = 5` (`INV-EDP-16`) abierta para los meses siguientes.
3. **`GET /api/operaciones/report/edp/resumen/:id_proyecto?id_edp=:id_edp` (`reportDiarioController.getResumenEDP`):**
   - Ya soporta `?id_edp=`; `Torre.vue` propaga obligatoriamente `?id_edp=${idEdp}` cuando `idEdp` esté definido.

#### Eslabón 3 — Persistencia Relacional PostgreSQL y Datafix Sistémico (`sch_leangsp` / `sch_leangsp_prod`)
1. **Esquema Relacional (Sin DDL destructivo; 100% compatible con tablas vigentes):**
   - `tedp_estado_pago` (`1 OT -> N EDPs`) + `tedp_factura_dte` (`1 EDP -> F Facturas DTE`, FK `id_edp` y FK `id_proyecto`) + `tedp_reporte_avance.id_edp`.
2. **Datafix SQL Sistémico Idempotente (`Mandato Constitucional Artículo 3.3`):**
   - Se ejecuta consulta de auditoría e inserción idempotente sobre todo registro en `tedp_estado_pago` que cumpla:
     - `COALESCE(estado_edp, '') != 'ANULADO'`
     - `folio_factura_erp IS NOT NULL AND TRIM(folio_factura_erp) != '' AND folio_factura_erp != 'SERVICIO INTERNO'`
     - `NOT EXISTS (SELECT 1 FROM tedp_factura_dte d WHERE d.id_edp = e.id_edp)`
   - En `DEV` (`sch_leangsp`), regulariza `id_edp = 2` (`EDP-036-01`, `OT #36` `GSP-2611-00007` — `METTCO SPA`), insertando en `tedp_factura_dte`:
     - `id_edp = 2`, `id_proyecto = 36`, `folio_dte = '9911901'`, `tipo_dte = 33`,
     - `rut_emisor = '52.004.162-1'`, `razon_social_emisor = 'Grúas San Pablo'`,
     - `rut_receptor` y `razon_social_receptor` desde `tpar_empresas` de `OT #36` (`METTCO SPA`),
     - `fecha_emision = COALESCE(e.fecha_facturacion_erp, e.fecha_emision, CURRENT_DATE)`,
     - `monto_neto = 2043000`, `monto_iva = 388170`, `monto_total = 2431170`, `formato_detectado = 'REGULARIZACION_ERP'`, `observaciones = 'Backfill relacional REQ-1210 desde tedp_estado_pago.folio_factura_erp'`.

#### Eslabón 4 — Visualización Interna en Consola Web (`PerspectivaContabilidad.vue`, `Torre.vue`, `ModalCaratulaEDP.vue`)
1. **Tabla Principal de Procesos (`PerspectivaContabilidad.vue` — Opción A Aprobada: 1 Fila Maestra por OT + Chips por EDP + Sub-fila Expandible):**
   - **Columna 3 (Respaldo Documental $\to$ Fila 2: Expedientes EDP):**
     - **Caso `0` EDPs emitidos:** Muestra badge tenue `Sin EDP emitido` (o acceso a previsualización preliminar si existen reports validados).
     - **Caso `1` EDP emitido (`p.estados_pago_lista.length === 1`):** Muestra el botón con el folio real `📑 {{ edp.numero_edp }} ↗` (invocando `/api/operaciones/edp/${edp.id_edp}/pdf`), acompañado de sus badges `1°Ctl` y `2°Conta` y, si tiene DTEs, chip `🧾 {{ edp.facturas_count }} DTE`.
     - **Caso `>= 2` EDPs emitidos (`p.estados_pago_lista.length > 1`):**
       - Renderiza chips compactos individuales por cada EDP con semáforo cromático de estado:
         - Verde esmeralda (`FACTURADO_CONFORME`): `{{ edp.numero_edp }} ✓ #{{ edp.folio_factura_erp }}`
         - Púrpura (`FACTURACION_PARCIAL`): `{{ edp.numero_edp }} 🟣 Parcial`
         - Ámbar (`EN_CONTABILIDAD` / visado Hito 1): `{{ edp.numero_edp }} ⏳ Conta`
         - Rojo (`OBSERVADO_CONTABILIDAD`): `{{ edp.numero_edp }} ↩️ Obs`
         - Gris pizarra (`BORRADOR`): `{{ edp.numero_edp }} 📝 Borr.`
       - Renderiza botón desplegable **`[ ▾ Desglosar {{ p.estados_pago_lista.length }} EDPs / {{ p.facturas_count }} Facturas ]`** que alterna `filasExpandidas[p.id_proyecto]`.
   - **Sub-fila Expandible de Cuenta Corriente Multi-EDP (`<tr v-if="filasExpandidas[p.id_proyecto]">` con `colspan="5"`):**
     - Renderiza `v-for="p in procesosFiltradosTabla"` envolviendo en `<template :key="p.id_proyecto">` la `<tr>` principal y la `<tr>` expandible condicional con una sub-tabla limpia (`bg-[#060a14] border-y border-amber-500/25`) donde **cada fila es 1 EDP real del servicio**:
       1. **Corte / Período:** `{{ edp.numero_edp }}` + badge modalidad (`Mensual` / `Avance` / `Término`) + rango `{{ edp.fecha_corte_inicio }} al {{ edp.fecha_corte_fin }}` + `({{ edp.total_reportes_agrupados }} reports)`.
       2. **Circuito FES:** Badges `1° Control Gestión` y `2° Contabilidad`.
       3. **Montos del Corte:** `Neto EDP: {{ fmtCLP(edp.monto_neto) }}` | `Facturado: {{ fmtCLP(edp.monto_facturado_edp) }}` | `Saldo EDP: {{ fmtCLP(edp.saldo_pendiente_edp) }}`.
       4. **Facturas DTE Asociadas a este EDP:** Lista de píldoras `🧾 #{{ dte.folio_dte }} ({{ fmtCLP(dte.monto_neto) }}) ↗` (clic abre el PDF de esa factura si tiene `archivo_url`, o el Modal DTE en su defecto).
       5. **Acciones 1-Clic por EDP:**
          - `[ 📄 PDF EDP ↗ ]` $\to$ `abrirPdfEdpIndividual(edp.id_edp)` (`/api/operaciones/edp/${edp.id_edp}/pdf`).
          - `[ 🔏 Carátula ]` $\to$ `$emit('abrir-edp', { ...p, id_edp: edp.id_edp })` (abre `ModalCaratulaEDP` posicionado exactamente en ese `id_edp`).
          - `[ 🧾 + Facturar EDP ]` (visible si `edp.saldo_pendiente_edp > 0` y `edp.estado_edp !== 'CERRADO_INTERNO'` y `(!p.requiere_oc_hes || p.tiene_oc)`) $\to$ `abrirModalDoc('DTE', p, edp)` (abre Modal DTE con ese `id_edp` preseleccionado y su saldo precargado).
   - **Columna 5 (Acción Requerida a Nivel Fila OT):**
     - Cuando `p.estados_pago_lista.length > 1`, si existen EDPs pendientes de facturar, muestra botón primario `🧾 Cargar Factura Laudus` (con indicador `{{ p.edps_pendientes_facturar_count }} EDP pend.`) y, si además ya existen facturas cargadas en cortes anteriores (`p.facturas_count > 0`), muestra acceso rápido secundario `📄 Ver {{ p.facturas_count }} DTE(s) / Desglose` para no ocultar jamás las facturas previas mientras el mes siguiente está en curso.
   - **Modal Historial y Carga de Facturas DTE (`modalDoc.tipo === 'DTE'`):**
     - **Bloque 2 (Historial):** Cada factura exhibe insignia **`📑 {{ dte.numero_edp || ('EDP #' + dte.id_edp) }}`**.
     - **Bloque 3 (Carga):** Incorpora arriba el **Selector Obligatorio de EDP Destino (`formSoporte.id_edp`)** con período, neto, ya facturado y saldo pendiente de cada corte elegible, enviando `id_edp: Number(formSoporte.value.id_edp)` en el payload de `POST /operaciones/edp/proyecto/:id_proyecto/soporte-documental`.
2. **Enrutamiento Exacto en `Torre.vue`, `ModalCaratulaEDP.vue`, `GestorOportunidades.vue` y `ControlOperativoVivo.vue`:**
   - `Torre.vue`:
     - `@abrir-edp="(p) => abrirCaratulaEdpPMO(p.id_proyecto, p.id_edp || p.edp_pendiente_conta?.id_edp || null)"`
     - `abrirCaratulaEdpPMO(idProyecto, idEdp = null)` invoca `GET /operaciones/report/edp/resumen/${idProyecto}${idEdp ? '?id_edp=' + idEdp : ''}`.
     - `onEdpActualizadoPMO` preserva `?id_edp=${edpDataPMO.value?.id_edp || ''}` al refrescar.
     - En `<ModalCaratulaEDP>`, vincula `@seleccionar-edp="(nuevoIdEdp) => abrirCaratulaEdpPMO(edpDataPMO?.proyecto?.id_proyecto || edpDataPMO?.id_proyecto, nuevoIdEdp)"` (y análogo en `GestorOportunidades.vue` / `ControlOperativoVivo.vue` si el usuario conmuta de corte).
     - En Deep Link (`accionParam === 'caratula' || accionParam === 'edp'`), pasa `route.query.id_edp ? Number(route.query.id_edp) : null` a `abrirCaratulaEdpPMO`.

#### Eslabón 5 — Salida en Documentos Oficiales PDF, Excel y Notificaciones
1. **PDF Oficial por Corte EDP (`GET /api/operaciones/edp/:id_edp/pdf`):**
   - Cada EDP de un servicio mensual compila su propio expediente PDF aislado con sus jornadas, su liquidación (`PARCIAL_AVANCE` o `CIERRE_MENSUAL` con deducción de EDPs anteriores) y **exclusivamente los folios DTE asociados a ese `id_edp`**.
2. **Exportación Excel Contable (`PerspectivaContabilidad.vue` $\to$ `exportarExcelActivo`):**
   - En `GSP_Contabilidad_Procesos_{fecha}.xlsx`:
     - Hoja 1 (`Avance_Procesos`): añade columnas `Cant. EDPs` y `Folios EDPs` manteniendo cuadratura exacta.
     - Hoja 2 (`Detalle_EDPs_y_DTEs`): desglosa **1 fila por cada EDP emitido** con período, estado, firmas, monto neto EDP, monto facturado EDP, saldo pendiente EDP y folios DTE asociados.
3. **Notificación por Correo al Ejecutivo Comercial y Deep Links:**
   - Al cargar cada factura DTE sobre un corte (`guardarSoporteDocumentalEDP`), el correo indica explícitamente el `Estado de Pago: EDP-XXX-YY` imputado y adjunta el PDF de dicha factura; los Deep Links `?id_edp=` abren el corte exacto en consola.

---

### 9.3. Plan de Ejecución Modular para Agentes Livianos (Work Packages sin Colisión de Archivos)

| Paquete | Rol Agente Liviano | Archivos Exclusivos Autorizados | Entregable y Verificación |
| :--- | :--- | :--- | :--- |
| **`WP-1`** | Backend & SQL Datafix Specialist | `ejecucion/backend_remoto/src/controllers/estadoPagoController.js` + Script SQL idempotente sobre `sch_leangsp` | 1) Datafix idempotente de `EDP-036-01` (`folio_factura_erp = '9911901'` $\to$ fila relacional en `tedp_factura_dte`).<br>2) `getPerspectivaContabilidad`: exclusión `EMITIDO_INFORMATIVO`, `dtesPorEdp`, enriquecimiento de `estados_pago_lista`, semáforo multi-EDP e imputación de `factura_nro` por `ra.id_edp`.<br>3) `guardarSoporteDocumentalEDP`: validación `EDP_PROYECTO_MISMATCH` y `EDP_DESTINO_REQUERIDO` cuando hay $\ge 2$ EDPs pendientes.<br>4) Verificación `node --check` exit `0`. |
| **`WP-2`** | Frontend Contabilidad Specialist | `ejecucion/frontend/src/components/Operaciones/PerspectivaContabilidad.vue` | 1) Opción A en tabla: chips por EDP + botón toggle + sub-fila expandible con tabla de EDPs, DTEs por EDP y 3 acciones 1-clic (`PDF EDP`, `Carátula`, `+ Facturar EDP`).<br>2) Modal DTE: insignia `numero_edp` en historial + selector obligatorio `formSoporte.id_edp` con recálculo reactivo de `saldo_pendiente_edp` y envío de `id_edp` en payload.<br>3) Hoja `Detalle_EDPs_y_DTEs` en exportación Excel de Procesos. |
| **`WP-3`** | Frontend Carátula & Routing Specialist | `ejecucion/frontend/src/views/Torre.vue`, `ejecucion/frontend/src/components/Operaciones/ModalCaratulaEDP.vue`, `ejecucion/frontend/src/views/CRM/GestorOportunidades.vue`, `ejecucion/frontend/src/components/Operaciones/ControlOperativoVivo.vue` | 1) `Torre.vue`: `abrirCaratulaEdpPMO(idProyecto, idEdp)` propagando `?id_edp=`, preservación en `onEdpActualizadoPMO` y lectura de `route.query.id_edp` en Deep Link.<br>2) `ModalCaratulaEDP.vue`: barra superior de píldoras para conmutar entre cortes cuando `estados_pago.length > 1` (`@seleccionar-edp`) y soporte en contenedores padre.<br>3) Build Vite `npm run build` con `exit code 0`. |
| **`WP-4`** | QA E2E Business Specialist *(Independiente)* | `QA/REQ-1210_Multi_EDP_Facturacion_Contabilidad_DEV/` *(Pruebas reales contra DEV)* | Certificación Cero Confianza sobre **Caso Real Metco `OT #36` (`GSP-2611-00007`)**, `OT #27`, `OT #108` y `OT #181` en DEV: capturas reales Chromium de fila expandida multi-EDP, subida/asociación de factura a un EDP específico con selector, verificación Caja Blanca PostgreSQL (`tedp_estado_pago` + `tedp_factura_dte`), conmutación de cortes en `ModalCaratulaEDP` y cuadratura matemática `UI = API = BD = PDF = Excel`. |

---

## 10. Desacople Estructural entre Subida de Factura DTE (Facturación / Catalina) y Aprobación Formal FES de Contabilidad (Maritza Seguel) (`INV-EDP-20` / `REQ-1212` — P1-3)

### 10.1. Diagnóstico Forense de Código y Base de Datos (`sch_leangsp`)
1. **Actores Reales Identificados en `tsec_users` / `tsec_user_roles`:**
   - **Aprobación Formal Contable (Jefatura Contabilidad — "Maricha"):** `Maritza Seguel` (`id_user = 61`, `mseguel@arriendosanpablo.cl`, rol `33:GSP_CONTA`, PIN FES activo), más supervisión financiera (`Pamela Sandoval`, `id_user = 4`) y `Administración` (`id_rol = 1`: `Sergio Gajardo` `id_user = 55`, `Omar Ghiselini` `id_user = 2`, `Jorge Ponce` `id_user = 3`, `lguser` `id_user = 1`).
   - **Operación de Emisión y Carga de Facturas DTE ("Catalina"):** `Catalina Rain` (`id_user = 88`, `crain@arriendosanpablo.cl`, rol `33:GSP_CONTA`) y `Brenda Martínez` (`id_user = 89`, `bmartinez@arriendosanpablo.cl`, rol `33:GSP_CONTA`).
2. **Cuatro Fallas Estructurales Detectadas que Causaban la Auto-Aprobación:**
   - **Falla 1 (`estadoPagoController.guardarSoporteDocumentalEDP`, L3666-3672):** Al subir una factura DTE con `sumaNetoEdp >= montoNetoEdp` o `modalidad_facturacion === 'CIERRE_TOTAL'`, el controlador forzaba inmediatamente `estado_edp = 'FACTURADO_CONFORME'` y `paso_actual = 3` (e incluso cerraba la OT en `id_proyecto_estado = 7`) **con `id_user_firma_2 = NULL`**, sin que Maritza Seguel hubiese aprobado ni firmado con PIN FES. En `sch_leangsp` (`DEV`), la auditoría detectó 4 EDPs del circuito FES moderno (`id_edp IN (49, 50, 52, 53)`) en estado `FACTURADO_CONFORME` con `id_user_firma_1 = 65` pero `id_user_firma_2 = NULL`.
   - **Falla 2 (`estadoPagoController.firmarPasoEdp`, L2907-2912 & `ModalCaratulaEDP.vue`, L3444):** El Hito 2 FES bloqueaba con `HTTP 400` a Maritza si aún no existía una factura DTE cargada (`facturasEdp.length === 0`), impidiendo el flujo donde Maritza aprueba primero el EDP para autorizar a Catalina a emitir la factura en Laudus, y carecía de validación de Segregación de Funciones (SoD) sobre `paso = 2`.
   - **Falla 3 (`PerspectivaContabilidad.vue`, L3332-3340):** Tras guardar una factura en `guardarFacturaDte`, el frontend auto-invocaba `emit('abrir-edp', actualizado)` y pedía al operador de carga firmar con PIN FES, mezclando el rol de subida documental con el de aprobación contable.
   - **Falla 4 (`ModalCaratulaEDP.vue`, L2228 & L310 & L2326):** `esFacturado` evaluaba únicamente `estadoEdpActual === 'FACTURADO_CONFORME'` sin verificar `firma_2_contabilidad`, exhibiendo falsamente `✓ Facturado y Firmado FES (Maritza Seguel)` cuando nadie había firmado el Hito 2.

---

### 10.2. Máquina de Estados Ortogonal en Contabilidad (`INV-EDP-20`)

Se mantiene intacto el catálogo canónico de `tedp_estado_pago.estado_edp` (garantizando 0 regresiones en `motorValorizacionService`, `controlVivoController` y `reportDiarioController`), gobernando el paso a `'FACTURADO_CONFORME'` mediante la **conjunción estricta de las 2 dimensiones independientes**:

$$\text{FACTURADO\_CONFORME} \iff \underbrace{(\text{id\_user\_firma\_2 IS NOT NULL})}_{\text{Aprobación FES Contabilidad (Maritza)}} \;\land\; \underbrace{(\text{cnt\_dte} > 0 \;\land\; (\sum \text{Neto DTE} \ge \text{Neto EDP} \lor \text{cierre\_expreso}))}_{\text{Carga Tributaria DTE Laudus (Catalina)}}$$

| Escenario | `id_user_firma_2` (Maritza) | `tedp_factura_dte` (Catalina) | `estado_edp` (BD) | `paso_actual` | `subestado_contabilidad` (API) | Etiqueta Visual en Consola Web |
| :--- | :---: | :---: | :--- | :---: | :--- | :--- |
| **E0: Recién visado por Yiara** | `NULL` | `0` DTEs | `'EN_CONTABILIDAD'` | `2` | `'PENDIENTE_REVISION_Y_FACTURA'` | `⏳ En Contabilidad: Pend. Aprobación y Factura` |
| **E1: Maritza aprueba primero** | **`NOT NULL`** | `0` DTEs | `'EN_CONTABILIDAD'` | `2` | `'APROBADO_CONTA_PENDIENTE_FACTURA'` | `✅ Aprobado Maritza · ⏳ Pendiente Subir Factura` |
| **E2: Catalina sube DTE parcial** | `NULL` / `NOT NULL` | `$0 < \text{suma} < \text{neto}` | `'FACTURACION_PARCIAL'` | `2` | `firma_2 ? 'FACTURACION_PARCIAL_APROBADA' : 'FACTURACION_PARCIAL_SIN_APROBAR'` | `🟣 Fact. Parcial + (✔ Aprob. Maritza / ⏳ Falta Aprob. Maritza)` |
| **E3: Catalina sube 100% DTE primero** | **`NULL`** | $\text{suma} \ge \text{neto}$ | **`'EN_CONTABILIDAD'`** | **`2`** | **`'FACTURA_CARGADA_PENDIENTE_APROBACION'`** | `🧾 Factura Cargada · 🔏 Pendiente Aprobación Maritza` |
| **E4: Ambos hitos cumplidos** | **`NOT NULL`** | $\text{suma} \ge \text{neto}$ | **`'FACTURADO_CONFORME'`** | **`3`** | `'FACTURADO_Y_APROBADO_CONFORME'` | `✅ 100% Facturado y Aprobado Contabilidad (FES)` |

*(Excepción de retrocompatibilidad histórica de solo lectura: EDPs migrados antes del circuito FES que posean simultáneamente `id_user_firma_1 IS NULL`, `id_user_firma_2 IS NULL` y `estado_edp = 'FACTURADO_CONFORME'`, como `EDP-036-01`, conservan su condición histórica cerrada sin exigir re-firma retroactiva).*

---

### 10.3. Definición Exhaustiva de los 5 Eslabones E2E (`INV-EDP-20`)

#### Eslabón 1 — Captura en UI y Segregación de Funciones (`PerspectivaContabilidad.vue` & `ModalCaratulaEDP.vue`)
1. **Helper Canónico de Segregación de Funciones en Frontend (`esAprobadorContabilidad`):**
   - Evalúa el usuario autenticado en sesión (`localStorage.user` / `authStore`):
     - Retorna **`true`** únicamente si:
       - Posee rol `Admin` (`id_rol === 1` o nombre `'ADMIN'` / `'SUPER_ADMIN'`), **O**
       - Su `id_user` es `61` (`Maritza Seguel`), `4` (`Pamela Sandoval`), `1`, `2`, `3`, `55`, **O**
       - Su `email` (normalizado en minúsculas) comienza con `'mseguel@'`, `'psandoval@'`, `'sgajardoc@'`, `'omar.ghiselini@'`, `'jponce@'` o `'lguser@'`.
     - Retorna **`false`** para perfiles operativos de facturación (`crain@arriendosanpablo.cl` / `id_user = 88`, `bmartinez@arriendosanpablo.cl` / `id_user = 89`) y para cualquier otro rol (`GSP_PROG`, `COMERCIAL`, `GSP_EJEC`).
2. **Captura de Factura DTE Desacoplada (Flujo Catalina Rain):**
   - **`PerspectivaContabilidad.vue` (`guardarFacturaDte`):**
     - Envía `id_user: currentUserId` en el payload de `POST /operaciones/edp/proyecto/:id_proyecto/soporte-documental`.
     - **Se elimina por completo** el bloque que auto-invocaba `emit('abrir-edp', actualizado)` al terminar de subir la factura.
     - Tras guardar: si aún queda saldo pendiente en ese EDP (`edpActualizado.saldo_pendiente_edp > 0` y no fue cierre parcial intencional), mantiene el modal DTE actualizado; si cubrió el monto del EDP, cierra el modal DTE y muestra mensaje contextual:
       - Si `edpActualizado.aprobado_contabilidad === false`: `"🧾 Factura DTE #${folio} cargada correctamente. Queda pendiente la Aprobación Formal FES de Contabilidad (Maritza Seguel)."`
       - Si `edpActualizado.aprobado_contabilidad === true`: `"✅ Factura DTE #${folio} cargada. Al contar ya con Aprobación FES de Contabilidad, el EDP quedó Facturado Conforme."`
   - **`ModalCaratulaEDP.vue` (Formulario Carga Factura y Tarjeta Hito 2):**
     - El formulario de carga de factura se mantiene visible y habilitado mientras `!soloLectura && !esFacturado` (donde `esFacturado = estadoEdpActual === 'FACTURADO_CONFORME' && aprobadoContabilidad`).
     - El botón `[ 🧾 Guardar y Asociar Factura DTE ]` invoca `guardarFacturaYConcluir(false)` (**sin** prompt de declarar cerrado el EDP y **sin** cerrar el EDP si falta firma de Maritza).
     - El botón combinado `[ 🔏 Guardar Factura y Aprobar EDP (FES) ]` se renderiza **únicamente si `esAprobadorContabilidad === true`**.
3. **Captura de Aprobación / Devolución FES Hito 2 (Flujo Maritza Seguel):**
   - En **`ModalCaratulaEDP.vue`** (Tarjeta `Hito 2 • Contabilidad (Maritza Seguel)` y Modal Previsualización):
     - Si `esAprobadorContabilidad === true`:
       - El botón **`[ 🔏 Aprobar EDP Contabilidad (FES) ]`** (`abrirModalPinFes(2)`) está **habilitado desde que existe Hito 1 (`flujoEdp?.firma_1_analista`) y `!aprobadoContabilidad`**, **tenga o no facturas DTE cargadas** (se elimina en `abrirModalPinFes` el bloqueo `if (pasoTarget === 2 && !tieneFacturaSubidaModal.value) return`).
       - Si ya tiene `aprobadoContabilidad === true` pero el EDP aún no está en `FACTURADO_CONFORME`, muestra badge `✔ Aprobado por {{ nombre_firmante }} (Pendiente Factura DTE)`.
       - El botón **`[ ↩️ Rechazar / Devolver EDP a Yiara con Observación ]`** está habilitado para `esAprobadorContabilidad` mientras `!esFacturado && facturasEdp.length === 0` (si existen DTEs cargados y desea devolver, indica primero desvincular la factura DTE).
     - Si `esAprobadorContabilidad === false` (ej. sesión de `Catalina Rain`):
       - El botón de Firma FES Hito 2 y el botón de Devolución se reemplazan/deshabilitan con un indicador claro: **`🔒 Aprobación FES exclusiva de Contabilidad (Maritza Seguel)`**, dejando 100% habilitado el botón **`[ 📤 Subir PDF Factura Laudus ]`**.

#### Eslabón 2 — Contratos API y Reglas de Negocio en Backend (`estadoPagoController.js` & `reportDiarioController.js`)
1. **Helper Backend `esUsuarioAprobadorContabilidad(authUser, dbUserRow, rolesRows)` en `estadoPagoController.js`:**
   - Resuelve el usuario autenticado mediante `resolverUsuarioSolicitantePdf(req, db)`. Si existe `authUser`, su identidad prevalece sobre `req.body.id_user` (impidiendo suplantación por payload).
   - Autoriza `true` únicamente si `rolesIds.includes(1)` (`Admin`), o `id_user IN (1, 2, 3, 4, 55, 61)`, o `email` en `['mseguel@arriendosanpablo.cl', 'psandoval@arriendosanpablo.cl', 'sgajardoc@gmail.com', 'omar.ghiselini@arriendosanpablo.cl', 'jponce@arriendosanpablo.cl', 'lguser@arriendosanpablo.cl']`.
   - Deniega explícitamente (`false`) a `crain@arriendosanpablo.cl` (`id_user = 88`), `bmartinez@arriendosanpablo.cl` (`id_user = 89`) y demás usuarios.
2. **`guardarSoporteDocumentalEDP` (`POST /api/operaciones/edp/soporte-documental` y `/proyecto/:id_proyecto/soporte-documental`):**
   - Obtiene `effectiveUserId = authUser?.id_user || (id_user ? Number(id_user) : null)` y lo persiste en `tedp_factura_dte.registrado_por`.
   - Tras insertar/actualizar en `tedp_factura_dte`:
     - Evalúa `tieneAprobacionConta = Boolean(targetEdp.id_user_firma_2 || targetEdp.firma_2_contabilidad)`.
     - Evalúa `cubreMontoEdp = (montoNetoEdp > 0 && sumaNetoEdp >= montoNetoEdp) || Boolean(declarar_facturado || modalidad === 'CIERRE_TOTAL')`.
     - **Cálculo determinista de `nuevoEstadoEdp` y `nuevoPasoEdp`:**
       - Si `tieneAprobacionConta && cubreMontoEdp`:
         `nuevoEstadoEdp = 'FACTURADO_CONFORME'`, `nuevoPasoEdp = 3`.
       - Si `!cubreMontoEdp && sumaNetoEdp > 0`:
         `nuevoEstadoEdp = 'FACTURACION_PARCIAL'`, `nuevoPasoEdp = 2`.
       - Si `!tieneAprobacionConta && cubreMontoEdp`:
         **`nuevoEstadoEdp = (targetEdp.id_user_firma_1 || targetEdp.firma_1_analista || targetEdp.estado_edp === 'EN_CONTABILIDAD') ? 'EN_CONTABILIDAD' : (targetEdp.estado_edp || 'EN_CONTABILIDAD')`**, **`nuevoPasoEdp = 2`**. *(Jamás `'FACTURADO_CONFORME'` ni `paso_actual = 3`, y jamás cierra `tpry_proyecto` en `7`)*.
     - En el `UPDATE tedp_estado_pago`, agrega `id_doc_pdf_edp = NULL` para regenerar el PDF con el nuevo folio DTE, preservando intactos `id_user_firma_2`, `fecha_firma_2`, `codigo_fes_2` y `obs_firma_2`.
     - **Notificación Interna Automática a Maritza Seguel:** Cuando `!tieneAprobacionConta` y se registra una nueva factura DTE, despacha correo SMTP no bloqueante a `mseguel@arriendosanpablo.cl` indicando que `${nombreRegistrador}` cargó la Factura DTE `#${folioLimpio}` en `${targetEdpFinal.numero_edp}` (`${proyecto.codi_proyecto}`) y que el EDP se encuentra listo para su **Aprobación Formal FES en Contabilidad** (con Deep Link directo `?view=contabilidad&id_proyecto=${id_proyecto}&id_edp=${targetEdpFinal.id_edp}&accion=caratula`).
3. **`eliminarFacturaDteEdp` (`DELETE /api/operaciones/edp/:id_edp/dte/:id_factura_dte`):**
   - Mantiene bloqueo `HTTP 403` únicamente cuando `edp.estado_edp === 'FACTURADO_CONFORME' && Boolean(edp.id_user_firma_2)`.
   - Al recalcular `nuevoEstadoEdp` sobre las facturas remanentes:
     - Si `facturasRemanentes.length === 0`: `nuevoEstadoEdp = (edp.id_user_firma_1 || edp.id_user_firma_2) ? 'EN_CONTABILIDAD' : 'BORRADOR'`, `nuevoPaso = (edp.id_user_firma_1 || edp.id_user_firma_2) ? 2 : 1`.
     - Si `facturasRemanentes.length > 0`: `nuevoEstadoEdp = (montoNetoEdp > 0 && sumaNeto >= montoNetoEdp && Boolean(edp.id_user_firma_2)) ? 'FACTURADO_CONFORME' : 'FACTURACION_PARCIAL'`, `nuevoPaso = nuevoEstadoEdp === 'FACTURADO_CONFORME' ? 3 : 2`.
     - Invalida `id_doc_pdf_edp = NULL`.
4. **`firmarPasoEdp` (`POST /api/operaciones/edp/firmar-paso` cuando `paso = 2` o acción `DEVOLVER`):**
   - **Compuerta SoD (Fail-Closed):** Si `pasoNum === 2` o `accion === 'DEVOLVER'`, verifica `esUsuarioAprobadorContabilidad`. Si es `false`, responde **`HTTP 403 Forbidden`**:
     `{ success: false, code: 'SEGREGACION_FUNCIONES_CONTA', message: 'Segregación de Funciones: Su usuario está habilitado para la gestión de Facturas DTE, pero la Aprobación Formal FES o Devolución de Contabilidad corresponde exclusivamente a Jefatura de Contabilidad (Maritza Seguel) o Administración.' }`.
   - **Compuerta Hito 1 Previo:** Si `!(targetEdp.id_user_firma_1 || targetEdp.firma_1_analista)`, responde **`HTTP 409 Conflict`** (`code: 'FALTA_FIRMA_HITO_1'`).
   - **Rama `accion === 'DEVOLVER'`:**
     - Verifica si existen facturas DTE en `tedp_factura_dte` para `targetEdp.id_edp`: si `cnt > 0`, responde **`HTTP 409 Conflict`** (`code: 'EDP_CON_FACTURAS_ACTIVAS'`, indicando desvincular primero la factura DTE antes de devolver el EDP a Control de Gestión).
     - Limpia tanto Hito 1 como Hito 2 (`id_user_firma_2 = NULL, fecha_firma_2 = NULL, codigo_fes_2 = NULL, obs_firma_2 = NULL, id_doc_pdf_edp = NULL`) y pasa a `OBSERVADO_CONTABILIDAD` (`paso_actual = 1`).
   - **Rama `accion === 'FIRMAR'` en `pasoNum === 2` (Sin exigir DTE previo):**
     - Consulta `facturasEdp` en `tedp_factura_dte WHERE id_edp = $1`.
     - Calcula `sumaNetoDte` y `montoNetoTarget = Math.round(Number(targetEdp.monto_neto || 0))`.
     - Determina estado resultante:
       - Si `facturasEdp.length === 0`: `nuevoEstadoEdp = 'EN_CONTABILIDAD'`, `nuevoPasoEdp = 2`.
       - Si `facturasEdp.length > 0 && (sumaNetoDte >= montoNetoTarget || forzar_cierre_edp === true)`: `nuevoEstadoEdp = 'FACTURADO_CONFORME'`, `nuevoPasoEdp = 3`.
       - Si `facturasEdp.length > 0 && sumaNetoDte < montoNetoTarget && !forzar_cierre_edp`: `nuevoEstadoEdp = 'FACTURACION_PARCIAL'`, `nuevoPasoEdp = 2`.
     - Actualiza `tedp_estado_pago` grabando `id_user_firma_2`, `fecha_firma_2 = NOW()`, `codigo_fes_2`, `obs_firma_2`, `estado_edp = nuevoEstadoEdp`, `paso_actual = nuevoPasoEdp`, `id_doc_pdf_edp = NULL`.
     - Si `facturasEdp.length === 0`, despacha correo SMTP informativo a `crain@arriendosanpablo.cl` (Catalina Rain, resuelto dinámicamente desde `tsec_users`) indicando que Contabilidad (`${nombreUsuario}`) aprobó con Firma FES el `${targetEdp.numero_edp}` y puede proceder a emitir y cargar la Factura DTE en Laudus.
     - Si `nuevoEstadoEdp === 'FACTURADO_CONFORME'`, evalúa transición de OT a `Estado 7` conforme a `INV-EDP-16`.
5. **Enriquecimiento de `getPerspectivaContabilidad` (`estadoPagoController.js`) y `getResumenEDP` (`reportDiarioController.js`):**
   - En las consultas de `tedp_factura_dte`, agrega `LEFT JOIN tsec_users u_reg ON d.registrado_por = u_reg.id_user` exponiendo `registrado_por_nombre` (ej. `"CATALINA RAIN"`).
   - En cada EDP de `estados_pago_lista` y en `reconstruirFlujoEdpRelacional`, expone:
     - `aprobado_contabilidad`: `Boolean(e.id_user_firma_2 || firma2Rel || (!e.id_user_firma_1 && e.estado_edp === 'FACTURADO_CONFORME'))`
     - `subestado_contabilidad`: según la tabla de `§10.2`.
   - A nivel proyecto en `getPerspectivaContabilidad`:
     - `todos_edps_aprobados_conta`: `edpsProyectoLista.length > 0 && edpsProyectoLista.every(e => e.aprobado_contabilidad || e.estado_edp === 'CERRADO_INTERNO')`
     - `edps_pendientes_aprobacion_conta_count`: cantidad de EDPs activos no internos con `!e.aprobado_contabilidad && (e.visado_hito_1 || e.facturas_count > 0)`.
     - `esCierreTotalFacturado`: exige adicionalmente `todos_edps_aprobados_conta === true`.
     - Si todos los montos DTE están cargados (`saldoPendienteFacturar === 0` y `tieneFacturasEmitidas`) **pero `!todos_edps_aprobados_conta`**:
       - `semaforo_contable = 'PENDIENTE_APROBACION_CONTA'`
       - `semaforo_label = 'Factura DTE Cargada — Pendiente Aprobación FES Contabilidad (Maritza)'`.

#### Eslabón 3 — Persistencia Relacional PostgreSQL y Datafix Sistémico (`sch_leangsp`)
1. **Persistencia 100% Relacional:**
   - Aprobación Contable en `tedp_estado_pago` (`id_user_firma_2`, `fecha_firma_2`, `codigo_fes_2`, `obs_firma_2`).
   - Carga de Facturas en `tedp_factura_dte` (`registrado_por`, `folio_dte`, `monto_neto`, `archivo_url`, `created_at`).
2. **Datafix SQL Sistémico Idempotente en `sch_leangsp` (`Mandato Artículo 3.3`):**
   - Audita y regulariza en transacción todos los EDPs del circuito FES moderno que quedaron auto-cerrados sin firma de Contabilidad:
     ```sql
     UPDATE tedp_estado_pago
     SET estado_edp = CASE
           WHEN COALESCE((SELECT SUM(d.monto_neto) FROM tedp_factura_dte d WHERE d.id_edp = tedp_estado_pago.id_edp), 0) < COALESCE(monto_neto, 0)
                AND COALESCE((SELECT COUNT(*) FROM tedp_factura_dte d WHERE d.id_edp = tedp_estado_pago.id_edp), 0) > 0
           THEN 'FACTURACION_PARCIAL'
           ELSE 'EN_CONTABILIDAD'
         END,
         paso_actual = 2,
         id_doc_pdf_edp = NULL
     WHERE estado_edp = 'FACTURADO_CONFORME'
       AND id_user_firma_1 IS NOT NULL
       AND id_user_firma_2 IS NULL
       AND firma_2_contabilidad IS NULL;
     ```
   - En `DEV` (`sch_leangsp`), esto sanea de inmediato `id_edp IN (49, 50, 52, 53)` (pasándolos a `'EN_CONTABILIDAD'`, `paso_actual = 2` con su DTE cargado y pendientes de la firma FES de Maritza), mientras que `id_edp = 40` (`EDP-162-01`, firmado por `id_user_firma_2 = 61` Maritza Seguel) y `id_edp = 2` (`EDP-036-01`, histórico migrado `id_user_firma_1 IS NULL`) permanecen intactos en `'FACTURADO_CONFORME'`.

#### Eslabón 4 — Visualización Interna en Consola Web (`PerspectivaContabilidad.vue` & `ModalCaratulaEDP.vue`)
1. **Tabla Principal y Sub-fila Multi-EDP en `PerspectivaContabilidad.vue`:**
   - **Badges Separados en Columna 3 y Sub-fila:**
     - `2°Conta`: verde (`2°Conta ✓`) **solo** si `firma_2_contabilidad` (o `aprobado_contabilidad`) es `true`; ámbar (`2°Conta ⏳`) cuando la factura ya fue subida por Catalina pero falta la firma de Maritza; rojo (`2°Conta ↩️`) si fue observado; gris (`2°Conta ·`) si aún no entra.
     - Chip de EDP en multi-EDP distingue visualmente:
       - `FACTURADO_CONFORME` + `aprobado_contabilidad`: verde `EDP-XX ✓ #Folio`
       - Con factura cargada pero `!aprobado_contabilidad`: cian/ámbar `EDP-XX 🧾 #Folio · ⏳ Falta Firma Conta`
       - Aprobado por Maritza sin factura aún (`aprobado_contabilidad && facturas_count === 0`): esmeralda/azul `EDP-XX ✓ Aprob. Conta · Pend. DTE`.
   - **Columna 4 (Saldo por Facturar):**
     - Si `saldo_pendiente_facturar <= 0` y `p.facturado`, distingue:
       - Si `p.todos_edps_aprobados_conta`: `100% Facturado` (verde esmeralda).
       - Si `!p.todos_edps_aprobados_conta`: `Factura Cargada` (cian) + subtítulo ámbar `⏳ Pend. Aprobación Conta`.
   - **Columna 5 (Acción Requerida Contextual por Rol):**
     - Si `p.semaforo_contable === 'PENDIENTE_APROBACION_CONTA'` (o factura 100% cargada sin firma de Maritza):
       - Para `esAprobadorContabilidad` (Maritza / Admin): Botón primario ámbar/esmeralda **`🔏 Aprobar EDP Contabilidad (FES)`** + botón secundario `📄 Ver Factura DTE #... ↗`.
       - Para `!esAprobadorContabilidad` (Catalina): Badge informativo **`⏳ Pendiente Aprobación Maritza`** + botones `📄 Ver Factura DTE ↗` y `✏️ Gestionar DTE`.
     - Si el EDP está en `EN_CONTABILIDAD` sin factura:
       - Muestra `🧾 Cargar Factura Laudus` (habilitado para Catalina y Maritza).
       - Y si `!p.todos_edps_aprobados_conta`: para `esAprobadorContabilidad` muestra `🔏 Aprobar / Devolver EDP (FES)`; para Catalina muestra nota sutil `Aprobación FES: Maritza Seguel`.
   - **Modal Historial DTE (`modalDoc.tipo === 'DTE'`):**
     - Muestra en cada factura quién la cargó (`Subida por: {{ dte.registrado_por_nombre || 'Facturación' }}`) y el estado de aprobación contable del EDP al que pertenece (`✔ Aprobado Maritza` vs `⏳ Pendiente Aprobación Maritza`).

#### Eslabón 5 — Salida en Documentos Oficiales PDF (`edpPdfService.js`) y Correos
1. **Cuadro de Firmas en Página 1 del PDF Oficial (`edpPdfService.js`, Sección 4, Columna 2):**
   - Renderiza con fidelidad jurídica las 4 combinaciones:
     - Con `f2Contabilidad?.codigo_fes` y con factura(s): `✓ APROBACIÓN FES Y FACTURACIÓN LAUDUS` + `${f2Contabilidad.nombre_firmante} · Fact. #${folios}` + hash `codigo_fes` + fecha.
     - Con `f2Contabilidad?.codigo_fes` y sin factura aún: `✓ APROBADO CONTABILIDAD (FES)` + `${f2Contabilidad.nombre_firmante} · Autorizado para Facturar` + hash `codigo_fes` + fecha.
     - Sin `f2Contabilidad?.codigo_fes` pero con factura(s) registrada(s): `🧾 Factura DTE #${folios} Registrada` + `Pendiente Firma FES Aprobación Contabilidad`.
     - Sin firma ni factura: `Pendiente Aprobación FES y Facturación Contabilidad`.

---

### 10.4. Plan de Ejecución Secuencial para Agentes Livianos (`REQ-1212` — P1-3)

| Paquete | Rol Agente Liviano | Archivos Exclusivos Autorizados | Entregable y Verificación |
| :--- | :--- | :--- | :--- |
| **`WP-1`** | Backend, PDF & SQL Datafix Specialist | `ejecucion/backend_remoto/src/controllers/estadoPagoController.js`, `ejecucion/backend_remoto/src/controllers/reportDiarioController.js`, `ejecucion/backend_remoto/src/services/edpPdfService.js` + Script SQL idempotente sobre `sch_leangsp` | 1) Helper `esUsuarioAprobadorContabilidad` con `resolverUsuarioSolicitantePdf` y bloqueo SoD `HTTP 403 SEGREGACION_FUNCIONES_CONTA` en `firmarPasoEdp(paso=2/DEVOLVER)`.<br>2) Desacople en `guardarSoporteDocumentalEDP` y `eliminarFacturaDteEdp` (prohibido pasar a `FACTURADO_CONFORME` sin `id_user_firma_2`; `registrado_por` desde token/body; notificación a Maritza).<br>3) Permitir `firmarPasoEdp(paso=2)` con `0` DTEs (`APROBADO_CONTA_PENDIENTE_FACTURA` + aviso a Catalina) y con DTEs (`FACTURADO_CONFORME`).<br>4) Exponer `aprobado_contabilidad`, `subestado_contabilidad`, `registrado_por_nombre` y `PENDIENTE_APROBACION_CONTA` en `getPerspectivaContabilidad` y `getResumenEDP`.<br>5) Actualizar `edpPdfService.js` Sección 4 Columna 2.<br>6) Ejecutar Datafix SQL idempotente en `sch_leangsp` (`id_edp IN (49,50,52,53)`) + `node --check` exit `0`. |
| **`WP-2`** | Frontend Contabilidad & Carátula Specialist | `ejecucion/frontend/src/components/Operaciones/PerspectivaContabilidad.vue`, `ejecucion/frontend/src/components/Operaciones/ModalCaratulaEDP.vue` | 1) Helper `esAprobadorContabilidad` en ambos componentes.<br>2) `PerspectivaContabilidad.vue`: eliminar auto-apertura de firma al guardar DTE, separar visualmente `2°Conta` de `DTE`, acciones diferenciadas para Catalina vs Maritza, semáforo `PENDIENTE_APROBACION_CONTA` y `registrado_por_nombre` en historial DTE.<br>3) `ModalCaratulaEDP.vue`: `esFacturado` exigiendo `aprobadoContabilidad`, desbloqueo de `abrirModalPinFes(2)` sin factura previa para Maritza, ocultamiento de botones de aprobación FES para perfiles de solo facturación (Catalina) y separación limpia de `Guardar y Asociar Factura DTE`.<br>4) Compilación `npm run build:dev` exit `0`. |
| **`WP-3`** | Release Governance & Deploy DEV | `ejecucion/frontend/package.json` (`v2.0.15`), `Gestión/tareas.md` (`REQ-1212`), `RELEASE_LOG.md` + Despliegue `DEV` (`deploy_web_now.js` / PM2 ID `10`) | Superación de Hard Gate determinista, sincronización de `dist_dev` y backend en `/home/nodeadmin/proyectos/lean-services-gsp` y reinicio limpio de PM2 ID `10`. |
| **`WP-4`** | QA E2E Business Specialist *(Independiente)* | `QA/REQ-1212_Desacople_Aprobacion_Contabilidad_Factura_DEV/` | Certificación Cero Confianza probando con tokens reales de **Catalina Rain (`id_user=88`)** y **Maritza Seguel (`id_user=61`)** en DEV:<br>- **TC-01:** Catalina sube factura 100% $\to$ EDP NO pasa a `FACTURADO_CONFORME` (`EN_CONTABILIDAD`, `subestado = FACTURA_CARGADA_PENDIENTE_APROBACION`, `id_user_firma_2 = NULL`).<br>- **TC-02:** Catalina intenta firmar Paso 2 o Devolver $\to$ rechazado con **HTTP 403 `SEGREGACION_FUNCIONES_CONTA`** y bloqueado en UI.<br>- **TC-03:** Maritza aprueba con su PIN FES sobre EDP con factura de Catalina $\to$ pasa a `FACTURADO_CONFORME` con `id_user_firma_2 = 61`.<br>- **TC-04 (Orden inverso):** Maritza aprueba con PIN FES un EDP **antes** de subir factura (`0` DTEs) $\to$ queda `APROBADO_CONTA_PENDIENTE_FACTURA` (`id_user_firma_2 = 61`) $\to$ luego Catalina sube la factura 100% $\to$ pasa automáticamente a `FACTURADO_CONFORME`.<br>- Capturas reales Chromium de ambas sesiones (Catalina vs Maritza) + evidencia SQL y PDF. |



---

## 11. Erradicación Total de `edp_ajustes_v1` en `tpry_proyecto.json_field`, Persistencia 100% Relacional de Borradores/Jornadas/Edición Manual y Reparación Crítica de Emisión EDP (`INV-EDP-21` / `REQ-1213`)

### 11.1. Diagnóstico Forense de Código, Logs de Servidor y Base de Datos (`Caso Testigo OT #118 GSP-2611-00061` + Barrido Transversal DEV/PROD)

La auditoría empírica sobre el caso reportado por Control de Gestión (`OT #118` / `GSP-2611-00061` — `OLEOTOP S.A.` — `PLANTA OLEOTOP FREIRE`) y el barrido transversal en `sch_leangsp` (`DEV`) y `sch_leangsp_prod` (`PROD`) identificaron **6 fallas estructurales de raíz**:

1. **Violación de `INV-EDP-02` por Persistencia y Lectura de `edp_ajustes_v1` en `tpry_proyecto.json_field`:**
   - Cuando una OT aún no tenía fila en `tedp_estado_pago` (`id_edp === null`), `guardarAjustesTesoreria` (`estadoPagoController.js:2068-2094`) escribía `lineas_ajustadas`, `observaciones`, `fecha_emision`, `fecha_corte_inicio` y `fecha_corte_fin` dentro de `tpry_proyecto.json_field->'edp_ajustes_v1'`.
   - A su vez, `generarPdfEdp` (`estadoPagoController.js:1270`), `getPerspectivaContabilidad` (`estadoPagoController.js:4964, 4982, 5097`), `calcularLiquidacionProyecto` (`motorValorizacionService.js:2168`) y `conciliarEdpProyectoCanonica` (`motorValorizacionService.js:1692-1744`) leían `jf.edp_ajustes_v1` y **sobrescribían por completo** las líneas comerciales vigentes de `crm_v1.lineas_servicio`.
   - En `OT #118`, esto dejó atrapada la fila `"Servicio Valor Fijo / Suma Alzada"` (`$120.000`) impidiendo que el cambio realizado por el usuario en la cotización de origen (`TRASLADOS` / `CANASTILLO` = `$120.000`) tuviera efecto alguno.
   - Adicionalmente, `guardarAjustesTesoreria` (`L2042-2050`) escribía metadatos JSON en `tedp_estado_pago.snapshot_conciliacion_json`, contradiciendo `INV-EDP-02` (que exige `NULL` en toda columna JSON legacy de `tedp_estado_pago`).
2. **Bug Bloqueante en Emisión de Corte (`estadoPagoController.js:834` — `ReferenceError: idProyectoNum is not defined`):**
   - En `emitirCorteEdp`, la variable declarada en el controlador es `idProy` (`L636`), pero en `L834` se invocó `[idProyectoNum]`.
   - Como consecuencia, **todo intento de emitir un corte `DE_COBRO`** lanzaba `ReferenceError: idProyectoNum is not defined` justo antes del `COMMIT`, ejecutando `ROLLBACK` en PostgreSQL (`0` filas insertadas en `tedp_estado_pago` para `OT #118`), impidiendo validar/emitir el EDP y dejando la vista previa anclada a los `7` reportes totales del proyecto en lugar de las `2` jornadas seleccionadas.
3. **Bug SQL en Configuración de Dossier (`estadoPagoController.js:1731` — columna inexistente `updated_at`):**
   - `actualizarConfigDossierEdp` ejecutaba `SET incluir_anexos_dossier = $1, updated_at = NOW()` sobre `tedp_estado_pago`, tabla que **no posee** columna `updated_at` (`PostgreSQL Error 42703`), fallando con `HTTP 500`.
4. **Desincronización entre `detalles_pdf` y `lineas_conciliadas` al Editar Manualmente un EDP Relacional (`motorValorizacionService.js:2248-2277`):**
   - Cuando un EDP tenía líneas editadas manualmente en `tedp_estado_pago_detalle`, `calcularLiquidacionProyecto` reemplazaba `conciliacion.detalles_pdf = detallesManualPdf` y los totales de `resumen_financiero`, **pero dejaba intacto `conciliacion.lineas_conciliadas`** con las líneas sin editar.
   - Como `getResumenEDP` (`reportDiarioController.js:5251`) responde `lineas_cotizadas: liquidacion.lineas_conciliadas`, al guardar un cambio manual de concepto/glosa en `ModalCaratulaEDP.vue` y refrescar el modal, la tabla editable volvía a pisarse con las glosas antiguas, haciendo parecer que la edición manual "no pescaba" y careciendo además de un botón explícito para **restaurar las líneas desde la Cotización vigente**.
5. **Mapeo Incompleto en `sincronizarCobroDesdeIts` (`ModalCaratulaEDP.vue:2924-3000`):**
   - Al sincronizar desde ITS, `vFijo` forzaba el fallback `'Servicio Valor Fijo / Suma Alzada'` (`unidad: 'Valor Fijo'`, `tipo: 'EQUIPO'`) cuando el ítem comercial en cotización era de tipo `TRASLADOS` (ej. traslado de canastillo por `$120.000`), y el bloque de fletes usaba `.find()` tomando únicamente la primera línea de traslado (`$500.000`) e ignorando segundas líneas de traslado en la misma cotización.
6. **Fallo de Conteo de Días Únicos y Falta de Gestión de Jornadas en Carátula (`estadoPagoController.js:1186` & `edpPdfService.js:273-280`):**
   - En `generarPdfEdp`, `r.fecha_reporte` se entrega desde `node-postgres` como instancia `Date` (cuyo `String(r.fecha_reporte).slice(0, 10)` es `"Mon Nov 23"`), fallando el regex `/^\d{4}-\d{2}-\d{2}$/` en `edpPdfService.js:276` y cayendo en el fallback `reportsComerciales.length` (`7 DÍAS` incluyendo reportes `CERRADO_POR_DEFECTO` en `0.00 hrs` y duplicados de fecha, en vez de los días calendario únicos reales).
   - Además, una vez abierto el borrador en `ModalCaratulaEDP.vue`, el analista no disponía de controles directos para marcar/desmarcar qué reportes integran el corte ni de un campo relacional `dias_respaldados_override` para casos de término anticipado o regularización comercial.

**Inventario Completo del Barrido SQL (`json_field ? 'edp_ajustes_v1'`):**
- **`sch_leangsp` (`DEV`):** `1` registro afectado: `id_proyecto = 62` (`GSP-2611-00020` — `VISTA DEL CARMEN`, `0` EDPs emitidos).
- **`sch_leangsp_prod` (`PROD`):** `3` registros afectados:
  - `id_proyecto = 27` (`GSP-2611-1830-001`, `1` EDP activo ya emitido $\to$ basura residual en `json_field`).
  - `id_proyecto = 35` (`GSP-2611-00006`, `1` EDP activo ya emitido $\to$ basura residual en `json_field`).
  - `id_proyecto = 118` (`GSP-2611-00061` — `PLANTA OLEOTOP FREIRE`, `0` EDPs emitidos debido al rollback de `idProyectoNum`).

---

### 11.2. Definición Exhaustiva de los 5 Eslabones E2E (`INV-EDP-21` — Cero Cables Sueltos)

#### Eslabón 1 — Captura en UI (`ModalCaratulaEDP.vue`)
1. **Eliminación Absoluta de Referencias a `edp_ajustes_v1` en Frontend:**
   - En `ModalCaratulaEDP.vue` (`L2665, L2671, L2672, L2716`), se eliminan todas las lecturas a `nuevo?.proyecto?.json_field?.edp_ajustes_v1`.
   - `formFechasEdp` hidrata:
     - `fecha_emision`: desde `edpObj.fecha_emision || nuevo?.fecha_emision` (con fallback a fecha actual Santiago).
     - `fecha_corte_inicio`: desde `edpObj.fecha_corte_inicio || nuevo?.fecha_corte_inicio`.
     - `fecha_corte_fin`: desde `edpObj.fecha_corte_fin || nuevo?.fecha_corte_fin`.
     - `dias_respaldados_override`: desde `edpObj.dias_respaldados_override ?? nuevo?.dias_respaldados_override ?? ''` (entero opcional; vacío = cálculo automático por fechas únicas de los reportes del corte).
   - `descuentoTesoreria`, `motivoDescuentoTesoreria` y `observacionesEdpLocal` hidratan exclusivamente desde `nuevo?.edp_activo` / `nuevo` (columnas relacionales de `tedp_estado_pago`).
2. **Actualización Automática de `idEdpActivo` al Guardar sobre Proyecto sin EDP Previo:**
   - Cuando `idEdpActivo` es `null` y el usuario ejecuta `guardarFechasEdp`, `guardarObservacionesEdp` o `guardarAjustesTesoreria`, el backend auto-materializa el `BORRADOR` en `tedp_estado_pago` y retorna `data.id_edp`.
   - El frontend captura `const nuevoId = res.data?.data?.id_edp || data?.data?.id_edp`, asigna `if (props.edpData && nuevoId) props.edpData.id_edp = nuevoId` y emite `emit('edp-actualizado', { id_edp: nuevoId })` para que el contenedor recargue el resumen apuntando al nuevo `BORRADOR` relacional.
3. **Control Relacional de Fechas y `Jornadas Respaldadas` (`formFechasEdp`):**
   - En la barra `CONTROL DE FECHAS OFICIALES DEL EDP` (`L617-661`), junto a `Fecha de Emisión`, `Período de Cobro (Inicio)` y `Período de Cobro (Término)`, se agrega el campo numérico opcional:
     - Label: `🔢 Jornadas Respaldadas`
     - `<input type="number" min="0" step="1" v-model="formFechasEdp.dias_respaldados_override" placeholder="Auto (según reports)" />`
   - Al presionar `💾 Guardar Fechas`, envía `dias_respaldados_override: formFechasEdp.value.dias_respaldados_override === '' || formFechasEdp.value.dias_respaldados_override === null ? null : Number(formFechasEdp.value.dias_respaldados_override)` a `PUT /operaciones/edp/:id_edp/fechas` (o a `POST /operaciones/edp/ajustes-tesoreria` si `idEdpActivo` era `null`).
4. **Selector Directo de Jornadas del Corte en Borrador (`ModalCaratulaEDP.vue`):**
   - En el bloque `✍️ Respaldos de Terreno Firmados por el Mandante` (`L1007-1040`), cuando `esHabilitadoEdicion && !edpVisadoHito1 && !esFacturado && !soloLectura` y existen reportes candidatos en `edpData?.reportes_candidatos_corte` (reportes vinculados a este borrador + reportes libres del proyecto):
     - Cada tarjeta de reporte muestra un checkbox `<input type="checkbox" :value="rep.id_reporte_avance" v-model="reportesSeleccionadosBorrador" />` con su fecha, estado (`VALIDADO_ANALISTA` / `CERRADO_POR_DEFECTO`), patente y `horas_facturables`.
     - En la cabecera del bloque incluye botón **`[ 💾 Actualizar Jornadas de este EDP ]`** (`guardarJornadasBorradorEdp`), que invoca `PUT /api/operaciones/edp/${idEdpActivo}/jornadas` con `{ reportes_ids: reportesSeleccionadosBorrador }` (si `idEdpActivo` es `null`, primero materializa o llama a `POST /api/operaciones/edp/emitir-corte` en `BORRADOR` con esos `reportes_ids`), refrescando instantáneamente `Jornadas Respaldadas`, horas y PDF.
5. **Edición Manual de Líneas (`Concepto`, `Subtítulo`, `Categoría`, `Unidad`, `Cant.`, `Tarifa`) + Botón `[ 🔄 Restaurar desde Cotización ]`:**
   - En la cabecera de `📋 Detalle de Servicios & Tarifas Conciliadas` (`L755`), cuando `esHabilitadoEdicion && !esFacturado && !soloLectura`:
     - Si `edpData?.edp_activo?.edicion_manual_lineas === true`, muestra badge `✏️ Líneas Editadas Manualmente` y botón **`[ 🔄 Restaurar desde Cotización ]`** (`restaurarLineasDesdeCotizacion`), que invoca `DELETE /api/operaciones/edp/${idEdpActivo}/edicion-manual` y recarga las líneas frescas desde `crm_v1.lineas_servicio` + reportes del corte.
   - En `guardarAjustesTesoreria` (`L2832`), cada fila normalizada envía explícitamente `concepto: String(l.descripcion || l.concepto || '').trim()` además de `descripcion: String(l.descripcion || l.concepto || '').trim()`, `subtitulo: String(l.subtitulo || '').trim()`, `tipo: String(l.tipo || 'EQUIPO').trim()` y `unidad: String(l.unidad || l.unidad_cobro || 'Horas').trim()`.
   - En `sincronizarCobroDesdeIts` (`L2883-3000`):
     - `lineasComerciales` lee siempre `props.edpData?.proyecto?.json_field?.crm_v1?.lineas_servicio` como fuente primaria de glosas comerciales (no `lineas_cotizadas`, que puede traer líneas ya transformadas).
     - En el bloque `3. Fletes / Traslados` y `1. Valor Fijo`, cruza por monto exacto (`valorUnitario === vFijo` o `valorUnitario === vFlete`) sobre **todas** las líneas de `crm_v1.lineas_servicio` (incluyendo múltiples traslados como Grúa `$500.000` + Canastillo `$120.000`), preservando su `tipo` (`TRASLADOS`), `unidad` (`TRASLADO IDA/VUELTA`), `concepto` (`TRASLADOS — CAMIONETA` / `CANASTILLO`) y jamás inyectando `'Servicio Valor Fijo / Suma Alzada'` si la línea comercial corresponde a un traslado.

#### Eslabón 2 — Contratos API y Reglas de Negocio en Backend (`estadoPagoRoutes.js`, `estadoPagoController.js`, `reportDiarioController.js`, `motorValorizacionService.js`)
1. **Rutas Oficiales en `ejecucion/backend_remoto/src/routes/estadoPagoRoutes.js`:**
   - Registrar:
     ```js
     router.put('/:id_edp/jornadas', estadoPagoController.actualizarJornadasBorradorEdp);
     router.delete('/:id_edp/edicion-manual', estadoPagoController.restaurarLineasCotizacionEdp);
     ```
2. **Reparación de Bugs Críticos Bloqueantes en `estadoPagoController.js`:**
   - **Línea `830-835` (`emitirCorteEdp`):** Eliminar el query que referenciaba la variable inexistente `idProyectoNum` (o usar `idProy` únicamente si se limpia residual, aunque `edp_ajustes_v1` queda erradicado por datafix). En concreto, reemplazar `[idProyectoNum]` por `[idProy]`.
   - **Línea `1728-1735` (`actualizarConfigDossierEdp`):** Eliminar `, updated_at = NOW()` del `UPDATE tedp_estado_pago`, dejando `SET incluir_anexos_dossier = $1, id_doc_pdf_edp = NULL WHERE id_edp = $2`.
   - **Prohibición de Esquemas Hardcodeados (Artículo 5):** Ninguna consulta SQL en controladores o servicios puede llevar prefijos `sch_leangsp.` ni `sch_leangsp_prod.`.
3. **Helper Transaccional `asegurarEdpBorradorRelacional(client, idProyecto, params)` en `estadoPagoController.js`:**
   - Busca en `tedp_estado_pago` si existe un EDP activo editable para `idProyecto`:
     ```sql
     SELECT * FROM tedp_estado_pago
     WHERE id_proyecto = $1
       AND COALESCE(naturaleza_edp, 'DE_COBRO') = 'DE_COBRO'
       AND estado_edp IN ('BORRADOR', 'OBSERVADO_CONTABILIDAD')
     ORDER BY correlativo_edp DESC, id_edp DESC
     LIMIT 1
     ```
   - Si **no** existe:
     1. Calcula `nextCorr = COALESCE(MAX(correlativo_edp), 0) + 1` y `numeroEdp = 'EDP-' + String(idProyecto).padStart(3, '0') + '-' + String(nextCorr).padStart(2, '0')`.
     2. Selecciona como jornadas iniciales únicamente los reportes comerciales reales libres (**excluyendo** rollovers automáticos vacíos `CERRADO_POR_DEFECTO` con `horas_facturables <= 0`):
        ```sql
        SELECT id_reporte_avance, TO_CHAR(fecha_reporte, 'YYYY-MM-DD') AS fecha_iso,
               horas_operadas, horas_facturables, horas_sobretiempo
        FROM tedp_reporte_avance
        WHERE id_proyecto = $1
          AND id_edp IS NULL
          AND COALESCE(estado_reporte, '') != 'ANULADO'
          AND COALESCE(es_reporte_interno, false) = false
          AND NOT (COALESCE(estado_reporte, '') = 'CERRADO_POR_DEFECTO' AND COALESCE(horas_facturables, 0) <= 0)
        ORDER BY fecha_reporte ASC, id_reporte_avance ASC
        ```
     3. Calcula liquidación inicial con `calcularLiquidacionProyecto(idProyecto, db, { reportesIdsSeleccionados: repIds, modoEdp: 'CIERRE_MENSUAL', naturalezaEdp: 'DE_COBRO' })`.
     4. Inserta en `tedp_estado_pago` con `estado_edp = 'BORRADOR'`, `paso_actual = 1`, `edicion_manual_lineas = false`, `dias_liquidados = to_jsonb(fechasUnicasCount)` (respetando el tipo `jsonb` de `dias_liquidados`), y `edps_anteriores_json = NULL, snapshot_conciliacion_json = NULL, flujo_fes_json = NULL`.
     5. Inserta las líneas iniciales en `tedp_estado_pago_detalle` y vincula `repIds` en `tedp_estado_pago_reporte` + `tedp_reporte_avance.id_edp`.
   - Este mismo filtro de exclusión de `CERRADO_POR_DEFECTO` con `0` horas se aplica en la auto-materialización de `firmarPasoEdp` (`L2703-2709`).
4. **Refactorización 100% Relacional de `guardarAjustesTesoreria` (`POST /api/operaciones/edp/ajustes-tesoreria`):**
   - **Se elimina el bloque `else` completo (`L2066-2094`) que leía y escribía `edp_ajustes_v1` en `tpry_proyecto.json_field`.**
   - Si no llega `id_edp` (o no existe EDP activo no facturado), ejecuta transacción con `asegurarEdpBorradorRelacional` para obtener `edpRow`.
   - Si `Array.isArray(lineas_ajustadas) && lineas_ajustadas.length > 0`:
     - Reemplaza filas en `tedp_estado_pago_detalle` guardando `concepto`, `subtitulo`, `unidad_cobro`, `cantidad`, `precio_unitario`, `monto_subtotal`, `tipo_item`, y marca **`edicion_manual_lineas = true`** en `tedp_estado_pago` (**sin** escribir en `snapshot_conciliacion_json`, que permanece `NULL`).
   - Si `lineas_ajustadas` NO viene en el payload (ej. llamada solo para guardar fechas u observaciones), **NO** toca `tedp_estado_pago_detalle` ni cambia `edicion_manual_lineas`.
   - Actualiza en `tedp_estado_pago`: `observaciones` (cuando `observaciones !== undefined`), `fecha_emision`, `fecha_corte_inicio`, `fecha_corte_fin`, `dias_respaldados_override` (cuando venga definido), `descuento_tesoreria`, `motivo_descuento`, `id_user_ajuste_tesoreria`, `monto_subtotal_base`, `monto_neto`, `monto_iva`, `monto_total` e `id_doc_pdf_edp = NULL`.
   - Retorna en `res.json({ success: true, data: { ...ajusteRegistro, id_edp: edpRow.id_edp, numero_edp: edpRow.numero_edp, edicion_manual_lineas: nuevoFlagManual } })`.
5. **Nuevos Controladores `actualizarJornadasBorradorEdp` y `restaurarLineasCotizacionEdp` + Extensión de `actualizarFechasEdp`:**
   - **`actualizarFechasEdp` (`PUT /api/operaciones/edp/:id_edp/fechas`):** Acepta además `dias_respaldados_override` (`null` o entero $\ge 0$), actualizando `dias_respaldados_override` e `id_doc_pdf_edp = NULL` en `tedp_estado_pago`.
   - **`actualizarJornadasBorradorEdp` (`PUT /api/operaciones/edp/:id_edp/jornadas`):**
     - Verifica RBAC (`validarPermisoEdicionEdp`) y que `edp.estado_edp IN ('BORRADOR', 'OBSERVADO_CONTABILIDAD')` y `edp.id_user_firma_1 IS NULL` (de lo contrario `HTTP 409`).
     - Recibe `{ reportes_ids: number[] }`. Verifica que todos pertenezcan a `edp.id_proyecto`, no estén `ANULADO` y no estén tomados por **otro** EDP `DE_COBRO` distinto (`r.id_edp IS NULL OR r.id_edp = idEdp`).
     - En transacción `BEGIN ... COMMIT`:
       1. Libera reportes previos de este EDP: `UPDATE tedp_reporte_avance SET id_edp = NULL WHERE id_edp = $1` y `DELETE FROM tedp_estado_pago_reporte WHERE id_edp = $1`.
       2. Inserta los nuevos `reportes_ids` en `tedp_estado_pago_reporte` y, si `naturaleza_edp === 'DE_COBRO'`, vincula `UPDATE tedp_reporte_avance SET id_edp = $1 WHERE id_reporte_avance = ANY($2::bigint[])`.
       3. Si `!edp.edicion_manual_lineas`, recalcula `calcularLiquidacionProyecto` con `idEdp` y actualiza `tedp_estado_pago_detalle` y montos de `tedp_estado_pago`; si `edp.edicion_manual_lineas === true`, mantiene las líneas manuales intactas y solo actualiza `horas_periodo`, `dias_liquidados`, `fecha_corte_inicio`/`fecha_corte_fin` (si no fueron fijadas manualmente) e `id_doc_pdf_edp = NULL`.
   - **`restaurarLineasCotizacionEdp` (`DELETE /api/operaciones/edp/:id_edp/edicion-manual`):**
     - Verifica RBAC y que `estado_edp !== 'FACTURADO_CONFORME'`.
     - Pone `edicion_manual_lineas = false, snapshot_conciliacion_json = NULL, id_doc_pdf_edp = NULL` en `tedp_estado_pago`.
     - Recalcula `calcularLiquidacionProyecto(edp.id_proyecto, db, { idEdp })`, reemplaza `tedp_estado_pago_detalle` con las líneas frescas de la cotización vigente y actualiza `monto_subtotal_base`, `monto_neto`, `monto_iva`, `monto_total` en `tedp_estado_pago`.
6. **Erradicación de `edp_ajustes_v1` y Sincronización `1:1` de `lineas_conciliadas` en `motorValorizacionService.js`, `estadoPagoController.js` y `reportDiarioController.js`:**
   - **`motorValorizacionService.js`:**
     - En `L2070-2090` (consulta `tedp_estado_pago`), asegurar selección de `e.edicion_manual_lineas, e.dias_respaldados_override`.
     - En `L2168`: cambiar `const ajustesTesoreria = options.ajustesTesoreria || jf.edp_ajustes_v1 || null;` por `const ajustesTesoreria = options.ajustesTesoreria || null;` (**cero lectura de `jf.edp_ajustes_v1`**).
     - En `L2173`: evaluar `const tieneEdicionManualTarget = Boolean(targetEdp?.edicion_manual_lineas === true || targetEdp?.snapshot_conciliacion_json?.edicion_manual_lineas === true);`.
     - En `L2248-2277` (cuando `detallesPersistidosManuales.length > 0`): **además** de asignar `conciliacion.detalles_pdf = detallesManualPdf` y actualizar `conciliacion.resumen_financiero`, **construir y asignar obligatoriamente `conciliacion.lineas_conciliadas`**:
       ```js
       conciliacion.lineas_conciliadas = detallesPersistidosManuales.map((d, idx) => {
         const unid = String(d.unidad_cobro || 'Horas').trim();
         const cantNum = Number(parseFloat(String(d.cantidad ?? 1).replace(',', '.')) || 0);
         const valU = Number(d.precio_unitario || 0);
         const sub = Math.round(Number(d.monto_subtotal || 0));
         return {
           orden_linea: d.orden_linea || (idx + 1),
           tipo: d.tipo_item || 'EQUIPO',
           concepto: d.concepto || 'Servicio de Izaje',
           descripcion: d.concepto || 'Servicio de Izaje',
           subtitulo: d.subtitulo || '',
           unidad: unid,
           unidad_cobro: unid,
           cantidad: cantNum,
           valorUnitario: valU,
           valor_unitario: valU,
           valor_unitario_aplicado: valU,
           precio_unitario: valU,
           monto_subtotal: sub,
           subtotal_calculado: sub,
           _edicionManualRelacional: true
         };
       });
       ```
     - En `resumen_financiero`, si `targetEdp?.dias_respaldados_override !== null && targetEdp?.dias_respaldados_override !== undefined`, aplicar `conciliacion.resumen_financiero.dias_totales = Number(targetEdp.dias_respaldados_override)`.
   - **`estadoPagoController.js`:**
     - En `generarPdfEdp`:
       - `L1186`: añadir `TO_CHAR(r.fecha_reporte, 'YYYY-MM-DD') AS fecha_reporte_iso,` en el `SELECT` de `tedp_reporte_avance`.
       - `L1270`: cambiar `const ajustesTesoreria = jf.edp_ajustes_v1 || null;` por `const ajustesTesoreria = null;`.
       - `L1420`: cambiar `const tieneEdicionManual = Boolean(edp?.snapshot_conciliacion_json?.edicion_manual_lineas);` por `const tieneEdicionManual = Boolean(edp?.edicion_manual_lineas === true || edp?.snapshot_conciliacion_json?.edicion_manual_lineas === true);`.
       - `L1536-1556`: eliminar los fallbacks a `ajustesTesoreria?.fecha_*` y `ajustesTesoreria?.observaciones`, usando exclusivamente las columnas de `edp` (`tedp_estado_pago`) y pasando `dias_respaldados_override: edp?.dias_respaldados_override ?? null`.
     - En `getPerspectivaContabilidad` (`L4964, L4982, L5097`):
       - Eliminar toda referencia a `jf.edp_ajustes_v1` (`ajustesTesoreria: null`, `tieneOverrideTesoreria = edpsProyectoRaw.some(e => Boolean(e.edicion_manual_lineas))`, `descuentoTesoreria = Number(edpPrincipalRel?.descuento_tesoreria || 0)`).
   - **`reportDiarioController.js` (`getResumenEDP`):**
     - En `buildEdpsQuery` (`L4906-4925`), añadir `e.observaciones, COALESCE(e.edicion_manual_lineas, false) AS edicion_manual_lineas, e.dias_respaldados_override, TO_CHAR(e.fecha_emision, 'YYYY-MM-DD') AS fecha_emision_iso, TO_CHAR(e.fecha_corte_inicio, 'YYYY-MM-DD') AS fecha_corte_inicio_iso, TO_CHAR(e.fecha_corte_fin, 'YYYY-MM-DD') AS fecha_corte_fin_iso`.
     - En `L5051-5057`, agregar `edp_ajustes_v1: _depEdpAjustes,` a la desestructuración de saneamiento de `jfProyRaw`.
     - Exponer en `res.json.data`:
       - `observaciones: edpActivo?.observaciones || null`
       - `dias_respaldados_override: edpActivo?.dias_respaldados_override ?? null`
       - `edicion_manual_lineas: Boolean(edpActivo?.edicion_manual_lineas)`
       - `reportes_candidatos_corte`: arreglo de todos los reportes no anulados y no internos del proyecto con `{ id_reporte_avance, dia_correlativo, fecha_reporte: TO_CHAR(fecha_reporte,'YYYY-MM-DD'), estado_reporte, horas_facturables, id_edp, equipo_patente }` cuya propiedad `id_edp` sea `null` o igual a `edpActivo?.id_edp`, para poblar los checkboxes de selección de jornadas en `ModalCaratulaEDP.vue`.

#### Eslabón 3 — Persistencia Relacional PostgreSQL (`DDL Idempotente` + `Datafix Sistémico DEV y PROD`)
1. **Migración DDL Relacional Idempotente (ejecutar en `sch_leangsp` y, al autorizarse pase a PROD, en `sch_leangsp_prod`):**
   ```sql
   ALTER TABLE tedp_estado_pago
     ADD COLUMN IF NOT EXISTS edicion_manual_lineas BOOLEAN NOT NULL DEFAULT false,
     ADD COLUMN IF NOT EXISTS dias_respaldados_override INTEGER NULL;

   -- Backfill relacional desde snapshot_conciliacion_json histórico y limpieza del JSON
   UPDATE tedp_estado_pago
   SET edicion_manual_lineas = true,
       snapshot_conciliacion_json = NULL
   WHERE COALESCE((snapshot_conciliacion_json->>'edicion_manual_lineas')::boolean, false) = true;
   ```
2. **Datafix SQL Sistémico de Erradicación de `edp_ajustes_v1` (`Mandato Constitucional Artículo 3.3`):**
   - **Regla A — Proyectos que YA poseen EDP emitido en `tedp_estado_pago` (`PROD: id_proyecto IN (27, 35)`):**
     Eliminar la llave `edp_ajustes_v1` de `tpry_proyecto.json_field`:
     ```sql
     UPDATE tpry_proyecto p
     SET json_field = p.json_field - 'edp_ajustes_v1'
     WHERE p.json_field ? 'edp_ajustes_v1'
       AND EXISTS (
         SELECT 1 FROM tedp_estado_pago e
         WHERE e.id_proyecto = p.id_proyecto AND COALESCE(e.estado_edp, '') != 'ANULADO'
       );
     ```
   - **Regla B — Proyectos con `edp_ajustes_v1` y `0` EDPs emitidos (`DEV: id_proyecto = 62`; `PROD: id_proyecto = 118`):**
     En una única transacción atómica `BEGIN ... COMMIT`:
     1. Crear el registro `BORRADOR` en `tedp_estado_pago` trasladando `fecha_emision`, `fecha_corte_inicio`, `fecha_corte_fin`, `observaciones`, `descuento_tesoreria`, `motivo_descuento`, `id_user_ajuste_tesoreria`, totales netos/IVA/bruto y `edicion_manual_lineas = true` (`snapshot_conciliacion_json = NULL`).
     2. Insertar sus filas en `tedp_estado_pago_detalle` (en `PROD id_proyecto = 118`, corrigiendo además en el mismo acto la línea 1 de `$120.000` al concepto comercial de su cotización `TRASLADOS — CAMIONETA` / subtítulo `CANASTILLO` / unidad `TRASLADO IDA/VUELTA`, y vinculando únicamente las jornadas reales validadas `id_reporte_avance IN (162, 181)` del `23/11` y `24/11` o según confirmación operativa).
     3. Ejecutar `UPDATE tpry_proyecto SET json_field = json_field - 'edp_ajustes_v1' WHERE json_field ? 'edp_ajustes_v1';`.
   - **Invariante Post-Datafix Obligatorio:**
     `SELECT COUNT(*) FROM tpry_proyecto WHERE json_field ? 'edp_ajustes_v1';` **debe retornar exactamente `0`**.

#### Eslabón 4 — Visualización Interna en Consola Web (`ModalCaratulaEDP.vue`, `PerspectivaContabilidad.vue`, `Torre.vue`)
- **En `ModalCaratulaEDP.vue`:**
  - El KPI `Días de Arriendo` muestra `edpData?.resumen_financiero?.dias_totales` (que respeta `dias_respaldados_override` o las fechas únicas de los reportes seleccionados en el corte).
  - La tabla `Detalle de Servicios & Tarifas Conciliadas` refleja de forma inmediata y persistente cualquier cambio de concepto, subtítulo, unidad, cantidad o tarifa guardado en `tedp_estado_pago_detalle`, o bien las líneas frescas de la cotización tras pulsar `🔄 Restaurar desde Cotización`.
  - El botón `🔏 Validar Reports y Emitir EDP (Yiara)` firma el Hito 1 FES sobre el `id_edp` relacional sin errores `ReferenceError` ni bloqueos.
- **En `PerspectivaContabilidad.vue`:**
  - Todos los montos y estados leen `100%` desde `tedp_estado_pago` + `tedp_estado_pago_detalle` + `tedp_factura_dte`, con `0` lecturas a `tpry_proyecto.json_field->'edp_ajustes_v1'`.

#### Eslabón 5 — Salida en Documentos Oficiales PDF (`edpPdfService.js`)
1. **Normalización Determinista de Fechas para `diasUnicosRespaldados` (`edpPdfService.js:273-281`):**
   - Reemplazar el bloque frágil `String(r?.fecha_reporte_iso || r?.fecha_reporte || '').slice(0, 10)` por un extractor universal compatible con `Date`, `ISO string` y `YYYY-MM-DD`:
     ```js
     const extraerIsoDiaReporte = (rep) => {
       const raw = rep?.fecha_reporte_iso || rep?.fecha_reporte;
       if (!raw) return null;
       if (typeof raw === 'string') {
         const m = raw.trim().match(/^(\d{4}-\d{2}-\d{2})/);
         if (m) return m[1];
       }
       const d = raw instanceof Date ? raw : new Date(raw);
       if (!isNaN(d.getTime())) {
         if (d.getUTCHours() === 0 && d.getUTCMinutes() === 0 && d.getUTCSeconds() === 0) {
           return d.toISOString().slice(0, 10);
         }
         return d.toLocaleDateString('en-CA', { timeZone: 'America/Santiago' });
       }
       return null;
     };
     const fechasUnicasReports = new Set(
       reportsComerciales.map(extraerIsoDiaReporte).filter(Boolean)
     );
     const tieneOverrideDias = edp?.dias_respaldados_override !== null &&
       edp?.dias_respaldados_override !== undefined &&
       String(edp.dias_respaldados_override).trim() !== '' &&
       !Number.isNaN(Number(edp.dias_respaldados_override));
     const diasUnicosRespaldados = tieneOverrideDias
       ? Math.max(0, Math.round(Number(edp.dias_respaldados_override)))
       : (fechasUnicasReports.size > 0
           ? fechasUnicasReports.size
           : Math.max(reportsComerciales.length, Number(edp?.dias_totales || 0)));
     ```
2. **Paridad 1:1 en Página 1 del PDF:**
   - `Período Cobro`: `edp.fecha_corte_inicio` al `edp.fecha_corte_fin`.
   - `JORNADAS RESPALDADAS`: `${diasUnicosRespaldados} ${diasUnicosRespaldados === 1 ? 'DÍA' : 'DÍAS'}`.
   - `3. LIQUIDACIÓN FINANCIERA`: filas exactas de `tedp_estado_pago_detalle` (con el concepto y unidad editados o restaurados desde cotización).
   - `OBSERVACIONES DEL ESTADO DE PAGO`: texto íntegro de `edp.observaciones` (+ `edp.motivo_excepcion` si aplica).

---

### 11.3. Guía de Ejecución Paso a Paso para Agentes Livianos (`REQ-1213` — Zero Ambiguity)

> **INSTRUCCIONES ESTRICTAS PARA EL AGENTE EJECUTOR (`LOW` / `FLASH`):**
> 1. **Prohibido inventar nombres de tablas o columnas** y **prohibido escribir prefijos de esquema (`sch_leangsp.` / `sch_leangsp_prod.`)** dentro del código JS de backend (`Artículo 5`).
> 2. **Prohibido tocar cualquier archivo fuera de la tabla de Work Packages.**
> 3. **Prohibido usar el emoji de grúa de construcción en código, commits o reportes.**
> 4. **Todo el desarrollo y certificación se ejecuta primero en `DEV` (`sch_leangsp` / PM2 ID `10`).** No tocar `PROD` hasta recibir autorización explícita posterior a la certificación QA.

| Paquete | Rol Agente Liviano | Archivos Exclusivos Autorizados | Checklist Determinista de Tareas y Comandos de Verificación |
| :--- | :--- | :--- | :--- |
| **`WP-1`** | DB Migration & Backend Relacional Specialist | `ejecucion/backend_remoto/src/routes/estadoPagoRoutes.js`,<br>`ejecucion/backend_remoto/src/services/motorValorizacionService.js`,<br>`ejecucion/backend_remoto/src/controllers/estadoPagoController.js`,<br>`ejecucion/backend_remoto/src/controllers/reportDiarioController.js`,<br>`ejecucion/backend_remoto/src/services/edpPdfService.js` +<br>Script SQL idempotente sobre `sch_leangsp` (`DEV`) | **Paso 1.1 (SQL DEV `sch_leangsp`):** Ejecutar `ALTER TABLE tedp_estado_pago ADD COLUMN IF NOT EXISTS edicion_manual_lineas BOOLEAN NOT NULL DEFAULT false, ADD COLUMN IF NOT EXISTS dias_respaldados_override INTEGER NULL;`, backfill desde `snapshot_conciliacion_json`, migrar `id_proyecto = 62` de `edp_ajustes_v1` a fila `BORRADOR` en `tedp_estado_pago` + `tedp_estado_pago_detalle`, y eliminar `'edp_ajustes_v1'` de `tpry_proyecto.json_field`. Verificar `SELECT COUNT(*) FROM sch_leangsp.tpry_proyecto WHERE json_field ? 'edp_ajustes_v1'` = **`0`**.<br>**Paso 1.2 (`estadoPagoRoutes.js`):** Agregar `PUT /:id_edp/jornadas` y `DELETE /:id_edp/edicion-manual`.<br>**Paso 1.3 (`estadoPagoController.js`):** Corregir `[idProyectoNum]` $\to$ `[idProy]` en `L834`; quitar `updated_at = NOW()` en `L1731`; implementar `asegurarEdpBorradorRelacional` (excluyendo `CERRADO_POR_DEFECTO` con `0` hrs); refactorizar `guardarAjustesTesoreria` eliminando el bloque `else` de `edp_ajustes_v1` y usando `edicion_manual_lineas = true` (`snapshot_conciliacion_json = NULL`); extender `actualizarFechasEdp` con `dias_respaldados_override`; crear `actualizarJornadasBorradorEdp` y `restaurarLineasCotizacionEdp`; añadir `fecha_reporte_iso` en `generarPdfEdp` y eliminar toda referencia a `jf.edp_ajustes_v1` en `generarPdfEdp` y `getPerspectivaContabilidad`.<br>**Paso 1.4 (`motorValorizacionService.js`):** Eliminar `jf.edp_ajustes_v1` en `L2168`; leer `targetEdp.edicion_manual_lineas`; poblar `conciliacion.lineas_conciliadas` en `L2248-2277` cuando `detallesPersistidosManuales.length > 0`; aplicar `dias_respaldados_override` en `resumen_financiero.dias_totales`.<br>**Paso 1.5 (`reportDiarioController.js`):** Exponer `observaciones`, `edicion_manual_lineas`, `dias_respaldados_override` y `reportes_candidatos_corte` en `getResumenEDP`, saneando `edp_ajustes_v1` de `jfProyRaw`.<br>**Paso 1.6 (`edpPdfService.js`):** Implementar `extraerIsoDiaReporte` y `dias_respaldados_override` en `L273-281`.<br>**Verificación dura `WP-1`:**<br>- `node --check` sobre los 5 archivos JS = `exit 0`.<br>- `Select-String -Path "ejecucion\backend_remoto\src\**\*.js" -Pattern "idProyectoNum"` = `0` resultados.<br>- `Select-String -Path "ejecucion\backend_remoto\src\controllers\estadoPagoController.js" -Pattern "updated_at"` = `0` resultados. |
| **`WP-2`** | Frontend Carátula EDP Specialist | `ejecucion/frontend/src/components/Operaciones/ModalCaratulaEDP.vue` | **Paso 2.1:** Eliminar las 4 referencias a `edp_ajustes_v1` (`L2665, L2671, L2672, L2716`).<br>**Paso 2.2:** Agregar input `dias_respaldados_override` en `formFechasEdp` (`CONTROL DE FECHAS OFICIALES DEL EDP`) y enviarlo en `guardarFechasEdp` y `guardarAjustesTesoreria`.<br>**Paso 2.3:** Capturar `id_edp` retornado al guardar fechas/observaciones/líneas cuando `idEdpActivo` era `null` y refrescar con ese `id_edp`.<br>**Paso 2.4:** Agregar botón `[ 🔄 Restaurar desde Cotización ]` (`DELETE /operaciones/edp/${idEdpActivo}/edicion-manual`) cuando `edicion_manual_lineas === true`, y corregir `sincronizarCobroDesdeIts` para cruzar todas las líneas de `crm_v1.lineas_servicio` por monto/tipo sin pisar traslados con `'Servicio Valor Fijo / Suma Alzada'`.<br>**Paso 2.5:** Agregar selección por checkboxes de `reportes_candidatos_corte` + botón `[ 💾 Actualizar Jornadas de este EDP ]` (`PUT /operaciones/edp/${idEdpActivo}/jornadas`) mientras el EDP esté en `BORRADOR` u `OBSERVADO_CONTABILIDAD` sin firma Hito 1.<br>**Verificación dura `WP-2`:**<br>- `Select-String -Path "ejecucion\frontend\src\**\*.vue" -Pattern "edp_ajustes_v1"` = `0` resultados.<br>- `npm run build:dev` en `ejecucion/frontend` = `exit 0`. |
| **`WP-3`** | Release Governance & Deploy DEV | `Gestión/tareas.md` (`REQ-1213`),<br>`ejecucion/frontend/package.json` (`v2.0.16`),<br>`RELEASE_LOG.md` +<br>Despliegue a `DEV` (`deploy_web_now.js` + sync backend `/home/nodeadmin/proyectos/lean-services-gsp` + `pm2 restart 10`) | Cumplimiento de los 6 pasos del Artículo 7, validación del Hard Gate, subida de artefactos compilados y controladores a `DEV`, reinicio de `PM2 ID 10` (`lean-services-gsp`) y verificación de `0` errores en `/home/nodeadmin/.pm2/logs/lean-services-gsp-error.log`. |
| **`WP-4`** | QA E2E Business Specialist *(Independiente)* | `QA/REQ-1213_Erradicacion_JSON_EDP_y_Borrador_Relacional_DEV/` | Certificación Cero Confianza en `DEV` ejecutada por subagente independiente (`qa-business-specialist`) con capturas reales Chromium, SQL Caja Blanca en `sch_leangsp` y validación de PDF:<br>- **`TC-01 (Cero JSON en BD y Código):`** `SELECT COUNT(*) FROM sch_leangsp.tpry_proyecto WHERE json_field ? 'edp_ajustes_v1'` = `0`, y guardar ajustes sobre una OT sin EDP crea fila `BORRADOR` en `tedp_estado_pago` dejando `tpry_proyecto.json_field ? 'edp_ajustes_v1' = false` y `snapshot_conciliacion_json IS NULL`.<br>- **`TC-02 (Emisión de Corte sin Rollback):`** `POST /api/operaciones/edp/emitir-corte` seleccionando 2 jornadas responde `HTTP 201` y persiste `id_edp` con exactamente esas 2 jornadas.<br>- **`TC-03 (Edición Manual de Concepto/Glosa y Persistencia 1:1):`** Cambiar una fila de `'Servicio Valor Fijo / Suma Alzada'` a `'TRASLADOS — CAMIONETA'` / `'TRASLADO DE CANASTILLO'` (`$120.000`), guardar, cerrar y reabrir `ModalCaratulaEDP.vue` $\to$ mantiene el texto editado en UI, en `tedp_estado_pago_detalle` y en el PDF oficial.<br>- **`TC-04 (Restaurar desde Cotización):`** Modificar la cotización de origen, pulsar `[ 🔄 Restaurar desde Cotización ]` $\to$ `edicion_manual_lineas = false` y las líneas reflejan la cotización actualizada.<br>- **`TC-05 ( Selección de Jornadas, Override Días Respaldados y Observaciones):`** Ajustar a 2 jornadas respaldadas + línea de término anticipado + observación multi-línea $\to$ PDF Página 1 muestra exactamente `2 DÍAS`, período editado y recuadro `OBSERVACIONES DEL ESTADO DE PAGO`.<br>- **`TC-06 (Validación FES Hito 1):`** Firmar Hito 1 con PIN FES de Yiara Mendoza (`id_user = 65`) $\to$ pasa a `EN_CONTABILIDAD` (`paso_actual = 2`) sin errores. |

---

## 12. Cálculo Determinista de Líneas Manuales por Hora Directa (`INV-EDP-22` / `REQ-1214`)

### 12.1. Origen del Incidente (`CASO-20261203-01` — `GSP-2611-00061` / `EDP-118-01`)
Cuando Tesorería o Control de Gestión desglosa manualmente el cobro de una grúa por día en líneas con unidad **`Horas`** o **`Hora Efectiva`** (ej. `6.5`, `9`, `9` horas a `$95.000/hr`), la columna `cantidad` representa **directamente las horas de esa línea**, no días ni equipos.
Anteriormente, `calcularSubtotalLinea` en `ModalCaratulaEDP.vue` agrupaba todas las unidades que contenían `'HORA'` bajo la lógica de piso diario/mensual (`Horas Diarias Minimas`, `Horas Mes Minimas`), buscando `linea.horas_aplicadas` o `id_equipo`. Al estar ambos ausentes en líneas manuales, caía en `resumen_financiero.horas_facturables_totales` (`24.5 hrs`), multiplicando `24.5 × $95.000 = $2.327.500` repetidamente en las 3 líneas (`$7.602.500` neto en lugar de `$2.947.500`).

### 12.2. Regla Inviolable de Bifurcación por Unidad (`ModalCaratulaEDP.vue` & `estadoPagoController.js`)
1. **Eslabón 1 (UI `ModalCaratulaEDP.vue` — `calcularSubtotalLinea`):**
   - **Unidad de Hora Directa** (`unidad.includes('HORA') && !unidad.includes('MINIMA') && !unidad.includes('MÍNIMA') && !unidad.includes('DIARIA') && !unidad.includes('MES')`):
     $$\text{subtotal} = \text{round}(\text{valUnit} \times \text{cant})$$
     Queda **estrictamente prohibido** usar `resumen_financiero.horas_facturables_totales` o `cant * 8` en este tipo de unidad.
   - **Unidad de Piso Mínimo** (`Horas Diarias Minimas`, `Horas Mes Minimas`): conserva intacta la resolución por `horas_aplicadas`, `reports_validados` del equipo o `horas_facturables_totales`.
2. **Eslabón 2 (API `POST /api/operaciones/edp/ajustes-tesoreria` — `estadoPagoController.js`):**
   - Al persistir `lineas_ajustadas` en `tedp_estado_pago_detalle`, si la unidad es de hora directa (`HORA` sin `MINIMA`/`MÍNIMA`/`DIARIA`/`MES`) y `cant > 0 && valU > 0`, el backend calcula deterministamente `sub = Math.round(cant * valU)` sin confiar ciegamente en un `monto_subtotal` corrupto enviado por clientes cacheados.
   - **Ampliación DEV-23 (Caso `LDS-2612-00004` / `EDP-199-01`):** En edición manual (`_tarifaEditada === true`, `modoAjusteTesoreria === true` o `edicion_manual_lineas === true`) **toda unidad horaria** (`HORA` / `HRS`, incluidas `Horas Diarias Minimas`, `Hrs Diarias Min.`, `Horas Mes Minimas`, `Hrs Mes Min.`) calcula `monto_subtotal = Math.round(cantidad × valorUnitario)`, excluyendo únicamente `TRASLADO`, `FLETE`, `VALOR FIJO`/`SUMA ALZADA`, `MENSUAL` y `DIARIO` puro. Queda prohibido sustituir la `cantidad` digitada por `horas_aplicadas` o `horas_facturables_totales`. El bloque "Unidad de Piso Mínimo" anterior aplica solo a líneas NO editadas manualmente. El PDF (`edpPdfService.js`) imprime `HORA`/`HRS` como `N.N hrs`.
3. **Eslabón 3 (BD PostgreSQL):** Persistencia exacta en `tedp_estado_pago_detalle.monto_subtotal` y cuadratura en `tedp_estado_pago` (`monto_subtotal_base`, `monto_neto`, `monto_iva`, `monto_total`).
4. **Eslabón 4 y 5 (Consola Web y PDF `edpPdfService.js`):** Reflejo 1:1 de `tedp_estado_pago_detalle`.

---

## 13. Matriz Ejecutiva de Seguimiento Comercial Order-to-Cash (O2C), Despacho de EDP Visado al Mandante y Cierre Certificado 4 Pilares a Biblioteca (`INV-EDP-23` / `REQ-1216`)

- **Origen de Negocio:** Minuta `antecedentes_reuniones/reuniones/2026-12-03_revision_kpi_app_folios_crm_cierre_jorge_ponce.md` (§2.9, TODOs #9 y #10) y Decisiones de Arquitectura aprobadas el `04-Dic-2026`.
- **Propósito:** Otorgar una vista matricial ejecutiva complementaria al Kanban operativo donde cada Ejecutivo Comercial (`COMERCIAL`) supervise de punta a punta únicamente su cartera adjudicada (*Order-to-Cash*), detecte alertas tempranas de SLA (*trabajos terminados sin EDP*, *EDPs emitidos no entregados al cliente*, *retenciones por falta de OC*, *listos para facturar*), gestione la carga de OC y el envío del EDP visado a su cliente, y donde Control de Gestión (`Yiara Mendoza` / `GSP_PROG`) y `ADMIN` ejecuten el **Cierre Certificado de 4 Pilares hacia Biblioteca**, jubilando la antigua Sub-vista 4 (`matriz_hitos`) de PMO.

### 13.1. Reglas de Negocio e Invariantes (`INV-EDP-23`)

1. **Alcance Estricto Desde OT Adjudicada (`id_proyecto_estado >= 3` y `< 99`):**
   - La matriz muestra exclusivamente procesos comerciales adjudicados (`id_proyecto_estado >= 3` y `< 99`), excluyendo cotizaciones en Preventa (`1, 2`), desestimadas (`99` — Biblioteca de Cotizaciones No Ganadas — o `6` con `motivo_desestimacion`/`razon_no_asignada`) y requerimientos internos (`INT-` / `es_requerimiento_interno`).
   - **Prohibición del filtro `st !== 6`:** Las OTs cuya faena terminó (`id_proyecto_estado IN (6, 7)` sin desestimación) permanecen **100% visibles** en el listado activo hasta que sean archivadas formalmente en Biblioteca (`archivado_biblioteca = true`).
   - **Exclusión Estricta de Biblioteca en Vistas Activas (`REQ-1234`):** Todo elemento enviado a Biblioteca (`archivado_biblioteca = true`) queda **estrictamente excluido** de **Seguimiento Comercial** (`MatrizSeguimientoComercial.vue`), de todas las sub-vistas y KPIs de **Matriz PMO** (`Torre.vue`, `ControlOperativoVivo`, `getPendientesAnalista`) y del **Kanban / Gantt** activo. La consulta de procesos archivados se realiza exclusivamente en la vista dedicada **Biblioteca REF** (`/documentos?dim=biblioteca`).
   - **Separación de Etapa de Cotización (`REQ-1234`):** La vista comercial simplificada (`MatrizSeguimientoComercial.vue`) separa mediante botón/pestaña dedicado **`📝 Etapa de Cotización`** los requerimientos en Preventa (`id_proyecto_estado IN (1, 2)`) respecto del flujo principal **`💼 Servicios en Ejecución & EDP`** (`>= 3`), evitando cualquier mezcla en KPIs o tablas O2C.
2. **Aislamiento RBAC por Cartera y Confidencialidad de Costos Internos (`SPEC-060` + `SPEC-106`):**
   - **Rol `COMERCIAL` (Restringido):** El backend filtra en servidor (fail-closed) devolviendo únicamente las filas donde el usuario autenticado es titular del negocio:
     `Number(p.id_usuario_creacion) === uid || Number(crmV1.id_vendedor) === uid || String(crmV1.vendedor_email || '').toLowerCase() === userEmail`.
   - **Supresión de Costos Internos ITS para Ventas:** Cuando el solicitante es `COMERCIAL` o `ADM_COM` (sin rol `ADMIN`, `GSP_PROG` ni `GSP_CONTA`), el backend **enmascara a `null`** los campos `monto_its_costos`, `its_utilidad_bruta` y `margen_its_pct` (remuneraciones/viáticos internos), exponiendo solo `estado_its` (`CONCLUIDO` / `SIN_ITS`) y montos comerciales de venta/EDP/DTE.
   - **Candado Pre-Hito 1 (`INV-EDP-12` Opción B):** Si un EDP está en `BORRADOR` o carece de Firma 1 FES (`id_user_firma_1 IS NULL`), el botón directo `PDF Oficial` permanece oculto/bloqueado para **todos** los perfiles (incluido `ADMIN` y `COMERCIAL`), y la previsualización interna (`?preview_borrador=1`) queda restringida exclusivamente a Control de Gestión y Contabilidad/Tesorería dentro de `ModalCaratulaEDP.vue`.
3. **Despacho / Reenvío de EDP Visado al Cliente Mandante (Habilitado para PMO, Admin y Comercial Titular):**
   - Todo EDP con `visado_hito_1 = true` puede ser enviado o reenviado formalmente por correo al cliente mandante tanto por Control de Gestión (`Yiara Mendoza` / `GSP_PROG`) y `ADMIN` como por `ADM_COM` o el `COMERCIAL` titular de esa OT, actualizando relacionalmente `copia_cliente_enviada = true`, `email_cliente_copia`, `fecha_envio_cliente = NOW()` e `id_user_envio_cliente`.
4. **Compuerta Determinista de 4 Pilares para Archivo en Biblioteca (Exclusivo Yiara Mendoza & `ADMIN`):**
   - Solo usuarios con perfil `GSP_PROG` (`Yiara Mendoza`, `id_user = 65`, `controlflota@`) o `ADMIN` (`id_rol = 1`, `ADMIN`, `sgajardo`, `jponce@`, `omar.ghiselini@`) pueden ejecutar el archivo a Biblioteca (`HTTP 403` para cualquier otro rol).
   - El backend rechaza con `HTTP 422 PILARES_INCOMPLETOS` si no se cumplen simultáneamente los **4 Pilares**:
     1. **`reports_ok` (Reportes Correctos):** Operación terminada (`id_proyecto_estado >= 6` o `its.estado_its = 'CONCLUIDO'` o `cierre_operativo.cerrado = true`), `0` jornadas `JORNADA_EN_CURSO`, `0` reportes comerciales pendientes de validar (`estado_reporte != 'VALIDADO_ANALISTA'`), y para servicios no-Rental al menos `1` reporte validado y `0` reportes libres sin EDP (`id_edp IS NULL`, salvo `SERVICIO_INTERNO`).
     2. **`its_ok` (Informe de Término de Servicio):** Existe registro en `tits_informe_termino` con `UPPER(COALESCE(estado_its, '')) = 'CONCLUIDO'`.
     3. **`edp_ok` (Estado de Pago):** Existe al menos `1` EDP `DE_COBRO` activo en `tedp_estado_pago`, `0` EDPs activos en `BORRADOR` / `OBSERVADO_CONTABILIDAD` / `DEVUELTO_CONTABILIDAD`, y todos los EDPs `DE_COBRO` activos cuentan con aprobación Contabilidad (`aprobado_contabilidad = true` o `estado_edp = 'CERRADO_INTERNO'`).
     4. **`factura_ok` (Factura DTE):** Si no es `CERRADO_INTERNO`, existe al menos `1` factura en `tedp_factura_dte` (o folio ERP histórico conforme) y `saldo_pendiente_facturar <= 0`.

---

### 13.2. Especificación de los 5 Eslabones Obligatorios E2E (`Cero Cables Sueltos`)

#### Eslabón 1 — Captura en UI (Inputs y Acciones por Rol en `MatrizSeguimientoComercial.vue`)
1. **Modal Rápido "Subir OC Cliente" (`COMERCIAL`, `ADM_COM`, `SECRETARIA`, `GSP_PROG`, `GSP_CONTA`, `ADMIN`):**
   - Permite seleccionar el archivo PDF de la OC enviándolo mediante **`FormData` (`multipart/form-data`, CERO Base64)** a `POST /api/operaciones/edp/parsear-oc-pdf` (`archivo`, `id_proyecto`), prellenando `numero_oc`, `fecha_emision` y `monto_neto`, y persistiéndolo con `POST /api/operaciones/edp/proyecto/:id_proyecto/soporte-documental`.
2. **Modal Rápido "Enviar / Reenviar EDP al Cliente" (`COMERCIAL` titular, `ADM_COM`, `GSP_PROG`, `ADMIN`):**
   - Disponible solo cuando el EDP tiene `visado_hito_1 === true`. Captura `email_destino` (prellenado con `email_cliente_copia || cliente_email`) y `mensaje_opcional`, invocando `POST /api/operaciones/edp/:id_edp/despachar-cliente`.
3. **Acción "📚 Enviar a Biblioteca" (`GSP_PROG` / Yiara Mendoza y `ADMIN`):**
   - Botón visible únicamente para `esAutorizadoBiblioteca === true`, habilitado cuando `pilares_biblioteca.total_cumplidos === 4` (con confirmación modal que resume Folio ITS, Folio(s) EDP y Folio(s) Factura DTE) invocando `POST /api/proyectos/:id_proyecto/archivar-biblioteca`.

#### Eslabón 2 — Contratos API (Payloads y Respuestas Exactas)
1. **`GET /api/operaciones/edp/perspectiva-contabilidad`** (`estadoPagoController.js`):
   - Acepta query params opcionales: `id_empresa`, `fecha_desde`, `fecha_hasta`, `incluir_archivados` (`'true'` / `'false'`). Cuando `incluir_archivados === 'false'` (usado por `MatrizSeguimientoComercial.vue` tanto en Seguimiento Comercial como en Matriz PMO), excluye estrictamente `archivado_biblioteca = true` antes de construir `procesos[]` y antes de acumular `kpis`. Para `PerspectivaContabilidad.vue` y `Documentos.vue` (`dim-biblioteca`), retorna `archivado_biblioteca = true` salvo que se envíe `incluir_archivados=false`. En **todos** los casos excluye `id_proyecto_estado >= 99` y desestimados (`motivo_desestimacion` / `razon_no_asignada`).
   - Retorna además de forma separada **`cotizaciones[]`** y **`kpis_cotizaciones`** para los requerimientos en Etapa de Cotización (`id_proyecto_estado IN (1, 2)`, sin internos, sin desestimados y sin `archivado_biblioteca = true`), aplicando el mismo RBAC por cartera.
   - Resuelve el usuario autenticado con `resolverUsuarioSolicitantePdf(req, db)`:
     - Si el usuario tiene rol `COMERCIAL` y NO posee roles globales (`ADMIN`, `ADM_COM`, `GSP_PROG`, `GSP_CONTA`, `COORD`), filtra `procesos` dejando únicamente su cartera propia.
     - Si el usuario es `COMERCIAL` o `ADM_COM` (sin `ADMIN`, `GSP_PROG`, `GSP_CONTA`), establece `monto_its_costos: null`, `margen_its_pct: null` y retorna `submenus` operativos vacíos (`horas_personal: []`, `combustible: []`, `bodega: []`) por principio de mínimo privilegio.
   - **Campos nuevos garantizados en cada objeto de `procesos[]`:**
     - `id_vendedor`: `Number(crmV1.id_vendedor || p.id_usuario_creacion || 0) || null`
     - `vendedor_email`: `String(crmV1.vendedor_email || p.creador_email || '').toLowerCase()`
     - `cliente_email`: `String(crmV1.contacto_email || crmV1.cliente_email || p.cliente_email_bd || '').trim().toLowerCase()`
     - `equipo_principal_patente`: primera patente activa de `equiposPorProyecto` o último report (`'S/P'` si aún no tiene)
     - `fase_operativa`: `'EN_PREPARACION' | 'EN_FAENA' | 'TERMINADA'`
     - `edp_entregado_cliente`: `Boolean` (`true` si todos los EDPs visados `DE_COBRO` tienen `copia_cliente_enviada === true` o `f3Comercial`)
     - `fecha_envio_cliente`: `ISO string | null` (de `edpPrincipalRel?.fecha_envio_cliente`)
     - `email_cliente_copia`: `string | null`
     - `dias_sin_edp`: entero $\ge 0$ cuando `fase_operativa === 'TERMINADA'` y `!edpVisadoAlguno` (`CURRENT_DATE - COALESCE(ultimo_report_fecha, fecha_termino)`)
     - `dias_edp_sin_enviar`: entero $\ge 0$ cuando existe EDP con `visado_hito_1 === true`, `!copia_cliente_enviada` y `!facturado` (`CURRENT_DATE - fecha_firma_1::date`)
     - `dias_esperando_oc`: entero $\ge 0$ cuando `requiere_oc_hes && !tiene_oc && !facturado`
     - `archivado_biblioteca`: `Boolean(p.archivado_biblioteca)`
     - `fecha_archivo_biblioteca`: `p.fecha_archivo_biblioteca || null`
     - `pilares_biblioteca`: `{ reports_ok: Boolean, its_ok: Boolean, edp_ok: Boolean, factura_ok: Boolean, total_cumplidos: 0..4, listo_archivar: Boolean }`
2. **`POST /api/operaciones/edp/:id_edp/despachar-cliente`** (`estadoPagoRoutes.js` $\to$ `estadoPagoController.despacharEdpCliente`):
   - **Request Body:** `{ "email_destino": "cliente@empresa.cl", "mensaje_adicional": "Texto opcional" }`
   - **Validaciones:**
     - `401` si token inválido; `404` si `id_edp` no existe o está `ANULADO`.
     - `403 BORRADOR_NO_VISADO` si `!edp.id_user_firma_1 && !['EN_CONTABILIDAD','FACTURACION_PARCIAL','FACTURADO_CONFORME','EMITIDO_INFORMATIVO'].includes(edp.estado_edp)`.
     - `403 ACCESO_DENEGADO` si el usuario no es `ADMIN`, `GSP_PROG` (`id_user = 65` / `controlflota@`), `ADM_COM` ni el `COMERCIAL` titular de la OT.
     - `400 EMAIL_INVALIDO` si `email_destino` no contiene `'@'`.
   - **Response `200`:** `{ "success": true, "id_edp": 49, "copia_cliente_enviada": true, "email_cliente_copia": "...", "fecha_envio_cliente": "..." }`.
3. **`POST /api/proyectos/:id/archivar-biblioteca`** (`proyectoRoutes.js` $\to$ `proyectosController.archivarProyectoBiblioteca`):
   - **Request Body:** `{ "observacion_cierre": "Opcional" }`
   - **Validaciones:**
     - `403 SOLO_AUTORIZADOS_BIBLIOTECA` si el usuario autenticado no es `Yiara Mendoza` (`id_user = 65` / `controlflota@` / rol `GSP_PROG`) ni `ADMIN`.
     - `422 PILARES_INCOMPLETOS` si cualquiera de los 4 pilares (`reports_ok`, `its_ok`, `edp_ok`, `factura_ok`) es `false`, devolviendo `{ success: false, code: 'PILARES_INCOMPLETOS', pilares: { ... }, faltantes: [...] }`.
   - **Response `200`:** `{ "success": true, "id_proyecto": 48, "archivado_biblioteca": true, "fecha_archivo_biblioteca": "..." }`.

#### Eslabón 3 — Persistencia Relacional PostgreSQL (`sch_leangsp` / `sch_leangsp_prod`)
Migración DDL 100% idempotente (sin almacenar JSON ni esquemas hardcodeados en el código de aplicación):
```sql
ALTER TABLE tedp_estado_pago
  ADD COLUMN IF NOT EXISTS fecha_envio_cliente TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS id_user_envio_cliente INTEGER NULL;

-- Backfill de fecha_envio_cliente para EDPs históricos que ya tenían copia_cliente_enviada = true
UPDATE tedp_estado_pago
SET fecha_envio_cliente = COALESCE(fecha_envio_cliente, fecha_firma_1, fecha_emision)
WHERE copia_cliente_enviada = true AND fecha_envio_cliente IS NULL;

ALTER TABLE tpry_proyecto
  ADD COLUMN IF NOT EXISTS archivado_biblioteca BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS fecha_archivo_biblioteca TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS id_user_archivo_biblioteca INTEGER NULL;
```
*(En `firmarPasoEdp` Paso 1 de `estadoPagoController.js`, cuando `copiaClienteValida === true`, actualizar también `fecha_envio_cliente = NOW(), id_user_envio_cliente = $1` para que todo envío nazca con timestamp desde el primer segundo).*

#### Eslabón 4 — Visualización Interna en Consola Web (`MatrizSeguimientoComercial.vue`, `Torre.vue`, `Sidebar.vue`, `Documentos.vue`)
1. **Nuevo Componente `ejecucion/frontend/src/components/Operaciones/MatrizSeguimientoComercial.vue`:**
   - **Barra de Filtros Ejecutiva:** Buscador omnibox (OT, cliente, faena, folio EDP/OC/DTE), rango de fechas (`Desde` / `Hasta` + presets `Todas`, `Este Mes`, `Mes Anterior`), selector `Ejecutivo Comercial` (visible y habilitado para `ADMIN`, `ADM_COM`, `GSP_PROG`, `GSP_CONTA`; oculto/fijo para `COMERCIAL`), y toggle `[ 📚 Archivados en Biblioteca (N) ]`.
   - **Cinta Superior de 6 KPIs Clicables (Task Buckets):**
     1. `En Ejecución` (`$ Comprometido` + sub-dato `$ Devengado`, filtra `fase_operativa !== 'TERMINADA' && !facturado`).
     2. `Terminados Sin EDP` (`$ Devengado sin EDP visado` + semáforo `dias_sin_edp`: `<=3d` verde, `4-7d` ámbar, `>7d` rojo).
     3. `EDP NO Entregado a Cliente` (`$ Neto EDP visado` con `!edp_entregado_cliente && !facturado` + semáforo `dias_edp_sin_enviar`: `<=1d` verde, `2-3d` ámbar, `>3d` rojo).
     4. `Retenidos por Falta OC` (`$ Saldo pendiente` donde `requiere_oc_hes && !tiene_oc && !facturado`).
     5. `Listos para Facturar` (`$ Saldo exigible inmediato` donde `habilitado_facturar && saldo_pendiente_facturar > 0`).
     6. `Facturado & Listos 4/4 Biblioteca` (`$ Facturado Neto` + píldora clicable `📚 X Listos 4/4` que filtra `pilares_biblioteca.listo_archivar && !archivado_biblioteca`).
   - **Tabla Matricial de 9 Columnas Sticky:**
     `1. OT / Cliente / Faena (+Vendedor)` | `2. Fechas & Aging SLA` | `3. Fase Operativa` | `4. Cotizado vs Real ($)` | `5. OC Mandante` | `6. Estado EDP & Entrega Cliente` | `7. Facturación DTE` | `8. 4 Pilares [R][I][E][F]` | `9. Acciones`.
   - **Columna 9 (Acciones seguras por rol):**
     - Botones PDF 1-clic en nueva pestaña: `[Cot]` (`/api/operaciones/edp/proyecto/:id/cotizacion-pdf?token=...`), `[EDP]` (`/api/operaciones/edp/:id_edp/pdf?token=...` solo si `visado_hito_1` o usuario autorizado a borradores), `[DTE]` (`archivo_url` de `facturas_dte`). *(Para `ADMIN` / `GSP_PROG` / `GSP_CONTA` mostrar también `[ITS]` `/api/operaciones/its/preview-pdf/:id?token=...`; ocultarlo para `COMERCIAL` / `ADM_COM` para resguardar costos internos).*
     - Botón `[📎 Subir OC]` cuando `requiere_oc_hes && !tiene_oc` (o para agregar nueva OC).
     - Botón `[📩 Enviar EDP]` cuando existe EDP con `visado_hito_1 === true` (destacado en ámbar cuando `!edp_entregado_cliente`).
     - Botón `[📚 A Biblioteca]` visible **únicamente** para `Yiara Mendoza` (`GSP_PROG`) y `ADMIN` cuando `!archivado_biblioteca`, habilitado solo si `pilares_biblioteca.listo_archivar === true` (si `< 4`, botón deshabilitado con tooltip detallando qué pilar falta).
2. **Integración en `Torre.vue`:**
   - Agregar botón **`📈 Seguimiento Comercial`** (`activeView = 'comercial'`) en el selector superior de vistas.
   - Ocultar con `v-if` los botones **`Matriz PMO`** y **`Contabilidad`** cuando el usuario sea `COMERCIAL` o `ADM_COM` sin roles `ADMIN`, `GSP_PROG`, `GSP_CONTA`, `COORD`.
   - Sincronizar `activeView` con `route.query.view` (`'comercial' | 'kanban' | 'kardex' | 'pmo' | 'gantt' | 'contabilidad'`). Si no viene `route.query.view` y el usuario es `COMERCIAL` o `ADM_COM` (sin `COORD` ni `GSP_PROG`), iniciar `activeView.value = 'comercial'`.
   - En `esFinalizadoOperacional(p)` (`Torre.vue:2404`), agregar al inicio: `if (Boolean(p.archivado_biblioteca) === true) return false` para que las OTs enviadas a Biblioteca salgan limpiamente de la Columna 6 del Kanban activo.
   - En `pmoVistaSecundaria === 'matriz_hitos'` (`Torre.vue:1601`), reemplazar la tabla antigua por `<MatrizSeguimientoComercial :embedded-pmo="true" @archivado="cargarProyectos" />`.
3. **Integración en `Sidebar.vue`:**
   - Incorporar ítem de primer nivel **`Seguimiento Comercial`** (`path: '/torre?view=comercial'`, icono `TrendingUp` o `FileCheck2` de `lucide-vue-next`, `allowedRoles: ['ADMIN', 'ADM_COM', 'COMERCIAL', 'GSP_PROG', 'GSP_CONTA']`) justo debajo de `Torre de Control Vista 360`, ajustando la condición de ítem activo para distinguir `route.query.view === 'comercial'` vs el resto de `/torre`.
4. **Sello en `Documentos.vue` (Dimensión 4 — Procesos OTs):**
   - Al renderizar nodos de proyectos en `dim-procesos`, si el proyecto tiene `archivado_biblioteca === true`, mostrar badge esmeralda **`📚 Certificado 4/4 Biblioteca`**.

#### Eslabón 5 — Salida en Documentos Oficiales PDF y Correo B2B (`estadoPagoController.js`)
- `despacharEdpCliente` reutiliza `notificacionService.despacharEmailSmtp` con la plantilla corporativa B2B de Grúas San Pablo (mismo estándar visual que el Paso 1 de `firmarPasoEdp` en `L3458-3480`), adjuntando el botón de descarga del PDF oficial firmado (`/api/operaciones/edp/${id_edp}/pdf`) y copiando en `cc` al ejecutivo comercial titular y a Control de Gestión (`controlflota@arriendosanpablo.cl`).

---

### 13.3. Guía de Ejecución Paso a Paso para Subagente Básico (`REQ-1216` — Zero Ambiguity)

> **REGLAS INVIOLABLES PARA EL SUBAGENTE EJECUTOR (`LOW` / `FLASH`):**
> 1. **PROHIBICIÓN DE EMOJI:** Nunca escribas el emoji de grúa de construcción en ningún archivo `.vue`, `.js`, `.md`, comentario ni mensaje de commit.
> 2. **CERO ESQUEMAS HARDCODEADOS EN JS:** En ningún archivo `.js` escribas `sch_leangsp.` ni `sch_leangsp_prod.`. Usa siempre nombres de tabla limpios (`tpry_proyecto`, `tedp_estado_pago`, etc.).
> 3. **CERO `tsec_roles.codi_rol` DIRECTO EN SQL:** La tabla `tsec_roles` usa `name_rol` (no asumas que existe columna `codi_rol`; usa `r.name_rol` o `COALESCE(to_jsonb(r)->>'codi_rol', r.name_rol)`).
> 4. **CERO BASE64 EN BD NI PAYLOADS NUEVOS:** La subida de OC en `MatrizSeguimientoComercial.vue` debe usar `FormData` (`multipart/form-data`) contra `POST /operaciones/edp/parsear-oc-pdf`.
> 5. **SOLO AMBIENTE `DEV`:** No modifiques `.env.production` ni despliegues a `PROD`. Todo trabajo y prueba es en `DEV` (`sch_leangsp` / `PM2 ID 10`).
> 6. **PROHIBIDO LEVANTAR BACKEND LOCAL:** Jamás ejecutes `npm start` o `npm run dev` del backend en la máquina local Windows.

| Paquete | Rol Ejecutor | Archivos Exclusivos Autorizados | Checklist Quirúrgico Paso a Paso y Verificación Determinista |
| :--- | :--- | :--- | :--- |
| **`WP-1`** | DB & Backend O2C Specialist | `ejecucion/backend_remoto/src/routes/estadoPagoRoutes.js`,<br>`ejecucion/backend_remoto/src/controllers/estadoPagoController.js`,<br>`ejecucion/backend_remoto/src/routes/proyectoRoutes.js`,<br>`ejecucion/backend_remoto/src/controllers/proyectosController.js`,<br>`ejecucion/backend_remoto/src/models/proyectoModel.js` +<br>Migración SQL en `DEV` (`sch_leangsp`) | **Paso 1.1 (SQL `DEV` `sch_leangsp`):** Ejecutar el bloque DDL idempotente del Eslabón 3 (`fecha_envio_cliente`, `id_user_envio_cliente` en `tedp_estado_pago`; `archivado_biblioteca`, `fecha_archivo_biblioteca`, `id_user_archivo_biblioteca` en `tpry_proyecto` + backfill).<br>**Paso 1.2 (`proyectoModel.js` & `proyectosController.js`):**<br>- En `proyectosController.js` (`getProyectos` L152 y `getProyectoById` L184), ampliar validación de cartera comercial para aceptar también `(prj.json_field->'crm_v1'->>'id_vendedor')::int = id_user` en `proyectoModel.getProyectos` y `getProyectoById`.<br>- En `proyectoRoutes.js` agregar `router.post('/:id/archivar-biblioteca', proyectoController.archivarProyectoBiblioteca);`.<br>- En `proyectosController.js` implementar `archivarProyectoBiblioteca`: autenticar usuario (vía `req.user` o desencriptando Bearer token igual que `authMiddleware`), verificar que sea `Yiara Mendoza` (`id_user === 65` / `controlflota@` / rol `GSP_PROG`) o `ADMIN` (`403` si no), ejecutar las 4 consultas SQL de validación de los **4 Pilares** (`reports_ok`, `its_ok`, `edp_ok`, `factura_ok`), devolver `422` con detalle si alguno falla, o actualizar `archivado_biblioteca = true, fecha_archivo_biblioteca = NOW(), id_user_archivo_biblioteca = $1` devolviendo `200`.<br>**Paso 1.3 (`estadoPagoRoutes.js` & `estadoPagoController.js`):**<br>- En `estadoPagoRoutes.js` registrar `router.post('/:id_edp/despachar-cliente', estadoPagoController.despacharEdpCliente);`.<br>- En `firmarPasoEdp` (`L3327` y `L3388`), cuando `copiaClienteValida === true`, guardar también `fecha_envio_cliente = NOW(), id_user_envio_cliente = $1`.<br>- En `edpsBdRes` dentro de `getPerspectivaContabilidad` (`L5054`), seleccionar `e.fecha_envio_cliente, e.id_user_envio_cliente`, y en `proyRes` (`L4761`) traer `u_crea.email AS creador_email` (`LEFT JOIN tsec_users u_crea ON p.id_usuario_creacion = u_crea.id_user`) y `clt.email_empresa` / contacto email de `crm_v1`.<br>- En `getPerspectivaContabilidad`, resolver solicitante con `resolverUsuarioSolicitantePdf(req, db)`: aplicar filtro RBAC de cartera si es `COMERCIAL` restringido; enmascarar `monto_its_costos = null` y `margen_its_pct = null` si es `COMERCIAL` o `ADM_COM` puro; y calcular en cada ítem de `procesos[]`: `id_vendedor`, `vendedor_email`, `cliente_email`, `equipo_principal_patente`, `fase_operativa`, `edp_entregado_cliente`, `fecha_envio_cliente`, `dias_sin_edp`, `dias_edp_sin_enviar`, `dias_esperando_oc`, `archivado_biblioteca`, `fecha_archivo_biblioteca` y `pilares_biblioteca`.<br>- Implementar `exports.despacharEdpCliente` validando candado `visado_hito_1` (`403` si borrador), RBAC (`ADMIN`, `GSP_PROG`, `ADM_COM` o `COMERCIAL` titular de esa OT), enviando correo con `notificacionService.despacharEmailSmtp` y actualizando `copia_cliente_enviada = true, email_cliente_copia, fecha_envio_cliente = NOW(), id_user_envio_cliente`.<br>**Verificación dura `WP-1`:** `node --check` en los 5 archivos JS = `exit 0`, y `0` ocurrencias de `sch_leangsp` en `ejecucion/backend_remoto/src/`. |
| **`WP-2`** | Frontend Matriz O2C & RBAC Specialist | `ejecucion/frontend/src/components/Operaciones/MatrizSeguimientoComercial.vue` *(nuevo componente Vue)*,<br>`ejecucion/frontend/src/views/Torre.vue`,<br>`ejecucion/frontend/src/components/Sidebar.vue`,<br>`ejecucion/frontend/src/views/Documentos.vue` | **Paso 2.1 (`MatrizSeguimientoComercial.vue`):** Construir componente autónomo dark-theme GSP consumiendo `GET /operaciones/edp/perspectiva-contabilidad` (filtrando `id_empresa` desde `navStore.activeEmpresa`), con los 6 KPIs clicables de excepción, buscador, filtro de fechas, selector de Ejecutivo (solo para perfiles globales), toggle `Archivados en Biblioteca`, tabla sticky de 9 columnas con checklist `[R][I][E][F]`, modal `Subir OC` con `FormData` (`POST /operaciones/edp/parsear-oc-pdf` + `POST /operaciones/edp/proyecto/:id/soporte-documental`), modal `Enviar EDP a Cliente` (`POST /operaciones/edp/:id_edp/despachar-cliente`) y botón `📚 A Biblioteca` exclusivo para Yiara (`id_user === 65` / `controlflota@` / rol `GSP_PROG`) y `ADMIN` (`POST /proyectos/:id/archivar-biblioteca`).<br>**Paso 2.2 (`Torre.vue`):**<br>- Importar `MatrizSeguimientoComercial.vue`.<br>- Agregar pestaña `📈 Seguimiento Comercial` (`activeView = 'comercial'`), ocultar `Matriz PMO` y `Contabilidad` para `COMERCIAL` / `ADM_COM` puros, inicializar `activeView` desde `route.query.view` (o `'comercial'` por defecto para `COMERCIAL` / `ADM_COM`), excluir `Boolean(p.archivado_biblioteca) === true` en `esFinalizadoOperacional(p)` (`L2404`), y reemplazar la tabla de `pmoVistaSecundaria === 'matriz_hitos'` (`L1601-1753`) por `<MatrizSeguimientoComercial :embedded-pmo="true" @archivado="cargarProyectos" />`.<br>**Paso 2.3 (`Sidebar.vue`):** Agregar enlace `Seguimiento Comercial` (`path: '/torre?view=comercial'`) con activo exacto por query param.<br>**Paso 2.4 (`Documentos.vue`):** Mostrar badge `📚 Certificado 4/4` en procesos con `archivado_biblioteca === true`.<br>**Verificación dura `WP-2`:** `npm run build:dev` en `ejecucion/frontend` = `exit 0` sin errores de compilación. |
| **`WP-3`** | Release Governance & Deploy DEV | `Gestión/tareas.md` (`REQ-1216`),<br>`ejecucion/frontend/package.json` (bump patch `v2.0.18`),<br>`RELEASE_LOG.md` | Registrar `REQ-1216` en `Gestión/tareas.md`, incrementar versión en `package.json`, documentar release en `RELEASE_LOG.md`, compilar frontend DEV, sincronizar backend en `/home/nodeadmin/proyectos/lean-services-gsp`, ejecutar `pm2 restart 10`, desplegar frontend DEV con `deploy_web_now.js` y sincronizar `sch_leangsp.tcfg_backlog` / `tcfg_releases`. |
| **`WP-4`** | QA E2E Business Specialist *(Independiente)* | `QA/REQ-1216_Matriz_Seguimiento_Comercial_y_Biblioteca_DEV/` | Certificación Cero Confianza en `DEV` por subagente independiente (`qa-business-specialist`):<br>- **`TC-01 (Scope RBAC Comercial & Ocultamiento Costos ITS):`** Autenticado como usuario `COMERCIAL`, `GET /api/operaciones/edp/perspectiva-contabilidad` retorna únicamente sus OTs adjudicadas (`>= 3`, incluyendo estado `6` y `7`), con `monto_its_costos === null`, y en `Torre.vue` abre por defecto `Seguimiento Comercial` sin mostrar `Matriz PMO` ni `Contabilidad`.<br>- **`TC-02 (Visibilidad Global + Filtro Ejecutivo para Gerencia/PMO):`** Autenticado como `ADMIN` o `Yiara Mendoza` (`id_user = 65`), visualiza todas las OTs adjudicadas, filtra por vendedor y clic en cada uno de los 6 KPIs filtra la tabla cuadrando montos 1:1.<br>- **`TC-03 (Despacho EDP Visado a Cliente vs Bloqueo Borrador):`** Intentar despachar un EDP en `BORRADOR` responde `HTTP 403`; despachar un EDP visado actualiza `tedp_estado_pago.copia_cliente_enviada = true` y `fecha_envio_cliente IS NOT NULL`, apagando la alerta `🟠 NO Entregado`.<br>- **`TC-04 (Subida OC Cliente Cero Base64):`** Subir PDF de OC desde la matriz vía `FormData` persiste `tiene_oc = true` sin cadenas `data:application/pdf` en BD.<br>- **`TC-05 (Candado Duro 4 Pilares y RBAC Biblioteca):`** Usuario `COMERCIAL` intentando `POST /api/proyectos/:id/archivar-biblioteca` recibe `HTTP 403`; Yiara intentando archivar una OT con `< 4` pilares recibe `HTTP 422 PILARES_INCOMPLETOS`; Yiara archivando una OT `4/4` persiste `archivado_biblioteca = true`, la retira de la Columna 6 del Kanban y la marca certificada en `Documentos.vue`. |

---

## 14. Desglose Multi-Fijo en Sincronización ITS $\to$ EDP — Etapa 1 (`REQ-1219`)

### `INV-EDP-24`: Preservación de Líneas Fijas Individuales desde ITS (`ModalCaratulaEDP.vue`) y Delegación SSOT en Motor (`REQ-1219` / `REQ-1220`)
1. Al ejecutar `sincronizarCobroDesdeIts` en `ModalCaratulaEDP.vue`, cuando `GET /operaciones/its/:id` entrega `lineas_adicionales_fijas[]` (ej. Rigger fijo + Canastillo fijo + otros adicionales fijos), el EDP genera **una línea individual por cada ítem** con su `descripcion`, `tipo`, `unidad`, `cantidad` y `monto_subtotal`, **prohibiéndose colapsar múltiples cobros fijos** en una única fila de `its.valor_fijo_pactado`. En Caso `I8` (`its.es_valor_fijo === true` + `lineas_adicionales_fijas[]`), emite `1` fila por `valor_fijo_principal` + `N` filas individuales por `lineas_adicionales_fijas[]` (y en Caso `I9`, preserva cualquier jornada secundaria con `tarifa_hora > 0` o `lineas_secundarias_variables`).
2. Solo si `lineas_adicionales_fijas` viene vacío (legacy) y existe `valor_fijo_pactado > 0`, se mantiene el fallback compatible de una fila fija.
3. En `motorValorizacionService.conciliarEdpProyectoCanonica`:
   - Delega `esLineaEquipoEdp` y `esLineaTrasladoEdp` a `clasificadorLineasComercialesService` (con `require` lazy para evitar ciclos), impidiendo que líneas de `ACCESORIO` (Canastillo), `PERSONAL` (Rigger) o `OTROS` ingresen como equipo principal aunque tengan `id_equipo`.
   - Queda prohibido aplicar `Math.max(1, ...)` o fallbacks `|| 8` sobre pisos `0` en contratos `HRS_MES` o `VALOR_FIJO` tanto en `horas_facturables` como en `detalle_jornadas`.
   - En `esValorFijoPlano` se reconoce `Boolean(itsRow)` como ejecución válida para servicios sin máquina raíz (`id=31` Solo Rigger, `id=81` Neumático) y el fallback `itsRow` en `detalles_pdf` preserva los adicionales fijos (`subtotalBase - ingHoras - ingFlete`).
   - En `estadoPagoController.js` (`tedp_estado_pago_detalle.unidad_cobro`, `VARCHAR(20)`), las unidades largas se mapean a etiquetas canónicas `<= 20` caracteres sin truncar palabras a la mitad.


### 14.3. Conciliación Determinista Relevo (`I14`) vs. Multimáquina (`I15`) por `uid_linea_comercial` (`REQ-1230`)
1. **Prioridad 0 en `conciliarEdpProyectoCanonica` (`motorValorizacionService.js`) y `estadoPagoController.js`:**
   - Al consultar `tpry_rel_equipo` (incluyendo filas `PROGRAMADO`, `FINALIZADO` y `REEMPLAZADO`), se construye `equiposIdsPorUidLinea` (`uid_linea_comercial -> Array<id_equipo>`).
   - **Caso `I15` (Multimáquina):** Cada línea comercial vinculada por `_uid` resuelve su propio `id_equipo` en Prioridad 0 sin depender del orden en BD ni mezclar tarifas entre equipos de la misma familia o modalidades híbridas (`Horas Diarias Minimas` + `Valor Fijo`). Además, toda línea no vinculada por `uid_linea_comercial` tiene prohibido reclamar un equipo cuyo `uid_linea_comercial` apunte a otra línea presente en `lineasEquipo`.
   - **Caso `I14` (Relevo por Falla):** Si una misma línea comercial (`uid_linea_comercial`) acumula más de un `id_equipo` (ej. `E1` `REEMPLAZADO` + `E2` `PROGRAMADO`), `obtenerDatosConsolidadosPorUidLinea(lUid)` consolida sus `horas_fact`, `horas_op`, `st` y fechas únicas bajo **1 sola línea conciliada** exponiendo `equipos_relevo_ids: eqIds`, incluso cuando ocurra dentro de una OT multimáquina.

---

### 13.4. Consolidación Estándar REF (4 Hitos), Detalle de Archivados en Biblioteca y RBAC Estricto (`REQ-1233`)

- **Origen de Negocio:** Minuta `antecedentes_reuniones/reuniones/2026-12-09_revision_filtros_biblioteca_ref_y_persistencia_ot_132.md` (§§2.2 y 2.3) y Minuta `2026-12-03` (§2.9).
- **Motor Único SSOT (`refBibliotecaService.js`):** Tanto `GET /api/operaciones/edp/perspectiva-contabilidad` como `POST /api/proyectos/:id/archivar-biblioteca` delegan la evaluación de los 4 hitos **REF** (`[R][I][E][F]`) en una única función pura compartida:
  1. **`R` — Reportes Diarios Validados con Firma FES Control de Gestión (`reports_ok`):**
     - Operación cerrada (`id_proyecto_estado >= 6` o `estado_its = 'CONCLUIDO'` o `cierre_operativo.cerrado = true`).
     - **`0` jornadas comerciales en `JORNADA_EN_CURSO`** (corrigiendo la ceguera previa de `getPerspectivaContabilidad`, que filtraba `JORNADA_EN_CURSO` en SQL antes de calcular pilares).
     - **`0` reportes comerciales pendientes** (`estado_reporte != 'VALIDADO_ANALISTA'`), y todo report `VALIDADO_ANALISTA` cuenta con `codigo_validacion_fes IS NOT NULL` (garantizado también en origen por `reportDiarioController.adjuntarRespaldoFisico`).
     - Para OTs no-Rental y no-`CERRADO_INTERNO`: al menos `1` reporte validado con FES y `0` reportes libres sin EDP (`id_edp IS NULL`).
  2. **`I` — ITS Concluido / Firmado 3 Partes (`its_ok`):**
     - Existe registro en `tits_informe_termino` con `UPPER(estado_its) = 'CONCLUIDO'` y respaldo de cierre de 3 partes (`id_user_elaborado`, `id_user_aprobado`, `id_user_recibido` o `3` pasos `APROBADO` en `tflw_flow_steps` / `codigo_validacion_fes` vigente; si existe `id_flow`, verificar los 3 pasos aprobados).
  3. **`E` — EDP Aprobado / Firmado 2 Partes (`edp_ok`):**
     - Existe al menos `1` EDP `DE_COBRO` activo en `tedp_estado_pago`, `0` en `BORRADOR` / `OBSERVADO_CONTABILIDAD` / `DEVUELTO_CONTABILIDAD`, y cada EDP activo es `CERRADO_INTERNO` o posee **ambas firmas FES** (Hito 1 Control de Gestión `id_user_firma_1` / `firma_1_analista` **y** Hito 2 Contabilidad `id_user_firma_2` / `firma_2_contabilidad`).
  4. **`F` — Factura DTE con Saldo Cero (`factura_ok`):**
     - `CERRADO_INTERNO`, o existe al menos `1` factura DTE (`tedp_factura_dte` o folio ERP histórico conforme), sin EDPs en `FACTURACION_PARCIAL` y con `saldo_pendiente_facturar <= 0`.
- **RBAC Estricto de Cierre a Biblioteca:**
  - La acción `📚 Enviar a Biblioteca` y el endpoint `POST /api/proyectos/:id/archivar-biblioteca` quedan restringidos **exclusivamente** a **Yiara Mendoza** (`id_user = 65` o email `controlflota@arriendosanpablo.cl` / `ymendoza@arriendosanpablo.cl`) y **`ADMIN`** (`id_rol = 1` o `name_rol = 'ADMIN'`). Se elimina el acceso por `GSP_PROG` genérico o tokens `PMO` / `CONTROL` en backend y frontend.
- **Exclusión Estricta en Seguimiento Comercial y Matriz PMO (`REQ-1234`):**
  - `MatrizSeguimientoComercial.vue` solicita `incluir_archivados=false` y filtra `!p.archivado_biblioteca`, `id_proyecto_estado >= 3 && id_proyecto_estado < 99` y `!motivo_desestimacion`/`!razon_no_asignada`. Se retira el despliegue/toggle de filas archivadas dentro de Seguimiento Comercial y Matriz PMO, dejando un acceso directo de navegación **`📚 Biblioteca REF ↗`** hacia `/documentos?dim=biblioteca` para consultar expedientes archivados.
  - En `Torre.vue`, `reportDiarioController.getPendientesAnalista` y `controlVivoController.getControlVivoDia`, se excluyen estrictamente `archivado_biblioteca = true`, `id_proyecto_estado >= 99` y desestimados.
- **Canal Excepcional Auditado para Legado Pre-REF (`260015` y Paquete Noviembre):**
  - Para servicios históricos anteriores al estándar REF facturados sin ITS completo, `POST /api/proyectos/:id/archivar-biblioteca` admite `{ archivo_historico_excepcional: true, motivo_cierre_historico: "..." }` (mín. 15 caracteres) **exclusivo para `ADMIN` / Yiara Mendoza**, exigiendo al menos operación cerrada (`>= 6` o desmovilizada) y factura/cierre financiero sin `JORNADA_EN_CURSO`, registrando auditoría explícita en `json_field.biblioteca_historico_v1`.

---

## 15. Gobernanza Estricta de Corte Temporal (`fecha_desde .. fecha_hasta`) en `getPerspectivaContabilidad` y Matriz O2C (`REQ-1235`)

- **Origen de Negocio:** Minuta [2026-12-03 §2.1](file:///d:/SGajardo/Google%20Drive/Antigravity/Gr%C3%BAas%20San%20Pablo/Propuesta%20Gesti%C3%B3n%20Operaci%C3%B3n%20Gr%C3%BAas/antecedentes_reuniones/reuniones/2026-12-03_revision_kpi_app_folios_crm_cierre_jorge_ponce.md#L59-L62).
- **Regla Inviolable:** Cuando `GET /api/operaciones/edp/perspectiva-contabilidad` reciba `fecha_desde` y/o `fecha_hasta` (`YYYY-MM-DD`), queda terminantemente prohibido contaminar los KPIs y arreglos retornados con acumulados históricos de proyectos anteriores.
- **Atribución Estricta por Fecha de Cada Hito en `[fecha_desde, fecha_hasta]`:**
  1. **Comprometido (`tpry_proyecto`):** Solo se suma en `kpiComprometidoNeto` / `kpiComprometidoOts` (y `procesos[]` comerciales atribuibles al período) cuando la fecha comercial (`COALESCE(p.fecha_plan_ini, p.fecha_creacion)` en zona `America/Santiago`) pertenece a `[fecha_desde, fecha_hasta]`. Un proyecto antiguo que solo ejecutó reports o facturó en el período participa en las etapas ejecutadas dentro del rango **sin arrastrar** su venta/compromiso histórico.
  2. **Devengado en Terreno (`tedp_reporte_avance`):** Solo se evalúan e indexan reports con `fecha_reporte` dentro de `[fecha_desde, fecha_hasta]` (`repsProyectoPeriodo`). Queda prohibido que `tieneReportsEnRango` arrastre reports de meses anteriores al cálculo de `montoDevengadoReports`, `horasFacturablesPry`, `kpiDevengadoNeto`, `kpiDevengadoReports` y `kpiDevengadoHoras`.
  3. **Cerrado en ITS (`tits_informe_termino`):** Solo se contabiliza en `kpiCerradoItsNeto`, `kpiCerradoItsCostos` y `kpiCerradoItsCount` si existe ITS no anulado con `fecha_creacion` (en zona `America/Santiago`) dentro de `[fecha_desde, fecha_hasta]`.
  4. **Emitido en EDP (`tedp_estado_pago`):** `edpsProyectoLista`, `kpiEmitidoEdpNeto`, `kpiEmitidoEdpCount` y `kpiListosFacturarNeto` acotan `tedp_estado_pago` (excluyendo `ANULADO` e `INFORMATIVO`) a `COALESCE(e.fecha_corte_fin, e.fecha_emision)` dentro de `[fecha_desde, fecha_hasta]`.
  5. **Facturado DTE (`tedp_factura_dte`):** `facturasDteLista`, `kpiFacturadoNeto`, `kpiFacturadoBruto` y `kpiFacturadoCount` acotan `tedp_factura_dte` a `d.fecha_emision` dentro de `[fecha_desde, fecha_hasta]`.
- **Simetría E2E en [MatrizSeguimientoComercial.vue](file:///d:/SGajardo/Google%20Drive/Antigravity/Gr%C3%BAas%20San%20Pablo/Propuesta%20Gesti%C3%B3n%20Operaci%C3%B3n%20Gr%C3%BAas/ejecucion/frontend/src/components/Operaciones/MatrizSeguimientoComercial.vue):**
  - Al seleccionar cualquier preset (`Todas`, `Este Mes`, `Mes Anterior`) o rango `fechaDesde` / `fechaHasta`, el componente debe enviar `fecha_desde` y `fecha_hasta` a `GET /operaciones/edp/perspectiva-contabilidad` para que las 6 tarjetas KPI O2C y la tabla reflejen exclusivamente el período consultado (sin acumulados históricos).
- **Cierre de Arrastre Histórico vía `tits_jornada_detalle` e `itsRow` (`REQ-1241` / `H-03`):**
  - En `getPerspectivaContabilidad`, cuando `tieneFiltroFecha` está activo (`fecha_desde` y/o `fecha_hasta`), la consulta a `tits_jornada_detalle` (`jornadasPorItsMap`) filtra estrictamente `j.fecha::date` dentro de `[fecha_desde, fecha_hasta]`. Además, si un proyecto entra al período únicamente por emisión de EDP o DTE (`totalReports === 0 && !itsEnPeriodo`), se entrega `itsRow: null` e `itsJornadas: []` a `conciliarEdpProyectoCanonica` (y `itsRow: null` si `!itsEnPeriodo` aunque existan reports en el mes) para impedir que jornadas o ITS de meses previos inflen `montoDevengadoReports` ni el KPI `2. Devengado`.
- **Verificación Criptográfica Estricta en `resolverUsuarioSolicitantePdf` (`REQ-1241` / `H-02`):**
  - Toda validación de identidad para `?preview_borrador=1`, despacho de EDP y RBAC de `getPerspectivaContabilidad` delega en `authMiddleware.verificarUsuarioJwtRequest(..., { permitirQueryToken: true })` (`decryptToken` + `jwt.verify`), prohibiendo cualquier fallback a `jwt.decode` sin verificación de firma.

---

## 16. KPIs y Gráficos de Barras de Magnitud de Facturación Pendiente en Dashboard Ejecutivo BI (`DEV-19` / `REQ-1242`)

- **Objetivo de Negocio:** Incorporar en el Dashboard Ejecutivo BI (`Dashboard.vue` / `GET /api/operaciones/dashboard/ejecutivo`) la visibilidad directa en magnitudes (`$` CLP Neto y cantidad de OTs) de lo **Pendiente por Facturar**, separado en las dos categorías operativas del reporte Excel de Contabilidad (`GSP_Contabilidad_Procesos_*.xlsx`):
  1. **`LISTO_FACTURAR` ("Listo para Facturar"):** Servicios adjudicados con saldo pendiente por facturar `> 0` en el rango `[desde, hasta]` que cuentan con Orden de Compra (`tiene_oc = true`) o no requieren OC/HES (`requiere_oc_hes = false`).
  2. **`ESPERANDO_OC` ("A la Espera de Orden de Compra"):** Servicios adjudicados con saldo pendiente por facturar `> 0` en el rango `[desde, hasta]` cuyo cliente exige OC/HES (`requiere_oc_hes = true`) y aún no registran OC (`tiene_oc = false`).
- **Invariantes Obligatorios (`INV-EDP-25`):**
  1. **Obediencia Estricta al Corte Temporal `[desde, hasta]`:** Todo cálculo de pendiente por facturar en `dashboardEjecutivoController.getDashboardEjecutivo` filtra estrictamente por `[desde, hasta]`, `id_empresa` e `incluir_internos`, excluyendo cotizaciones no adjudicadas (`id_proyecto_estado < 3`), proyectos cancelados/desestimados (`>= 99`, `motivo_desestimacion`, `razon_no_asignada`), proyectos archivados en Biblioteca (`archivado_biblioteca = true`) y servicios compensados (`CERRADO_INTERNO`).
  2. **Lectura SSOT de OC Mandante:** La existencia y obligatoriedad de OC del cliente se evalúa desde `tpry_proyecto.json_field` (`ordenes_compra`, `crm_v1.ordenes_compra`, `oc_v1.numero_oc`, `crm_v1.requiere_oc_hes ?? datos_generales.requiere_oc_hes`), prohibiéndose cruzar con `tcmp_orden_compra` (tabla exclusiva de OCs a proveedores).
  3. **Representación Visual de Magnitudes (Prohibición de Gráfico de Torta):** En `Dashboard.vue` (Highcharts 12), la apertura de facturación pendiente se representa exclusivamente mediante gráficos de barras/columnas cuantitativas (`column` por categoría global/filtrada y `bar` agrupado por Ejecutivo Comercial), complementados por la tarjeta KPI `4. Pendiente Facturar` en Pulso Global y las columnas `Espera OC` y `Listo Facturar` en la tabla de detalle por ejecutivo.

---

## 16. Reversión Controlada y Auditable de EDP y Desvinculación Gobernada de DTE (`DEV-17` / `REQ-1242` — `INV-EDP-25`)

- **Estado:** ESPECIFICADO PARA EJECUCIÓN EN `DEV` (Rama `feature/etapa2a-vinculo-cotizador`).
- **Decisiones de Negocio Validadas (Jorge Ponce — 10-Dic-2026):**
  1. **Perfiles Autorizados para Reversar:** **`SOLO ADMIN`** (exclusivamente perfil Administrador; se excluyen Gerencia, Contabilidad, Control de Gestión y Jefatura de Operaciones).
  2. **Desacople ITS / EDP:** **`OK`** (reversar ITS por costos internos mantiene intacto el EDP por defecto; ver `SPEC-046 §15`).
  3. **Notificación Automática:** **`SOLO CORREO`** (correo electrónico SMTP a Control de Gestión y Contabilidad con el motivo; **prohibido despachar WhatsApp**).

---

### 16.1. Invariante `INV-EDP-25`: Reglas de Reversión Controlada de EDP y Candado Tributario Estricto

1. **RBAC Estricto (`SOLO ADMIN` con JWT Criptográfico):**
   - Solo un usuario autenticado vía `authMiddleware.verificarUsuarioJwtRequest(req, client)` con `id_rol = 1` o `UPPER(TRIM(name_rol)) IN ('ADMIN', 'SUPER_ADMIN', 'ADMINISTRADOR', 'GSP_ADMIN')` en `tsec_user_roles`/`tsec_roles` puede ejecutar:
     - `POST /api/operaciones/edp/:id_edp/reversar` (`reversarEdp`), y
     - `DELETE /api/operaciones/edp/:id_edp/dte/:id_factura_dte` cuando el EDP ya estaba cerrado en `FACTURADO_CONFORME` con Firma 2 FES (`eliminarFacturaDteEdp`).
   - Cualquier otro rol recibe **`HTTP 403 Forbidden` (`code: 'SOLO_ADMIN_AUTORIZADO'`)**.
2. **Candado Tributario Estricto (Cero Reversa con DTE Activo):**
   - **Jamás** se puede reversar un EDP mientras posea al menos `1` registro en `tedp_factura_dte` (`COUNT(*) > 0`) o un folio ERP histórico activo en `FACTURADO_CONFORME` (`folio_factura_erp IS NOT NULL AND folio_factura_erp <> 'SERVICIO INTERNO'`). El backend rechaza con **`HTTP 409 Conflict` (`code: 'CANDADO_TRIBUTARIO_DTE_ACTIVO'`)**.
   - **Prevención de Deadlock tras Nota de Crédito / Factura Errónea:** Si un EDP ya cerrado en `FACTURADO_CONFORME` (con Firma 2 FES) tiene una factura errónea o anulada contablemente con Nota de Crédito, el perfil **`SOLO ADMIN`** dispone en la tabla de Facturas DTE de `ModalCaratulaEDP.vue` de la acción **`[ 🔓 Desvincular DTE (FES) ]`**, que exige **Motivo / N° Nota de Crédito obligatorio (`>= 10` caracteres) + PIN FES**, registra el snapshot completo de la factura en `tcfg_reversa_documento_log` (`tipo_documento = 'EDP_DTE'`, `nivel_reversa = 'DESVINCULAR_DTE_CERRADO'`), elimina el vínculo en `tedp_factura_dte`, retrocede `estado_edp` a `'EN_CONTABILIDAD'` (o `'FACTURACION_PARCIAL'` si quedan otras DTEs), baja `tpry_proyecto.id_proyecto_estado` de `7` a `6`, desmarca `archivado_biblioteca = false` y notifica por correo (`SOLO CORREO`) a Control de Gestión y Contabilidad. Una vez con `0` DTEs, queda habilitada la reversión del EDP (o la carga de la factura corregida).
3. **Dos Niveles Permitidos de Reversión de EDP (cuando `total_dtes === 0`):**
   - **Caso 1 — EDP en Contabilidad (solo Firma 1 de Control de Gestión, sin Firma 2, sin DTE; o `EMITIDO_INFORMATIVO`):**
     - Único destino permitido: **`modo_reversa = 'A_BORRADOR'`** (`nivel_reversa = 'EDP_CONTA_A_BORRADOR'`).
     - Efecto en `tedp_estado_pago`: `estado_edp = 'BORRADOR'`, `paso_actual = 1`, limpia columnas activas de Firma 1 (`id_user_firma_1 = NULL`, `fecha_firma_1 = NULL`, `codigo_fes_1 = NULL`, `obs_firma_1 = NULL`, `firma_1_analista = NULL`), limpia caché `id_doc_pdf_edp = NULL`, y deja constancia visible en `id_user_devolucion`, `fecha_devolucion = NOW()`, `motivo_devolucion = '[REVERSA ADMIN] ' + motivo`. Los reportes permanecen asignados al borrador para que Control de Gestión edite líneas/fechas/jornadas o lo anule con `anularBorradorEdp` liberando los días.
   - **Caso 2 — EDP Aprobado por Contabilidad (con `id_user_firma_2 IS NOT NULL` o `firma_2_contabilidad IS NOT NULL`, sin DTE):**
     - Permite al `ADMIN` elegir explícitamente entre:
       1. **`modo_reversa = 'QUITAR_APROBACION_CONTA'`** (`nivel_reversa = 'EDP_QUITAR_APROBACION_CONTA'`): Quita únicamente la aprobación de Contabilidad (limpia `id_user_firma_2`, `fecha_firma_2`, `codigo_fes_2`, `obs_firma_2`, `firma_2_contabilidad`, `folio_factura_erp`, `fecha_facturacion_erp`, `archivo_factura_pdf_path`, `id_doc_pdf_edp = NULL`), mantiene intacta la Firma 1 de Control de Gestión y deja el EDP en **`estado_edp = 'EN_CONTABILIDAD'`** (`paso_actual = 2`).
       2. **`modo_reversa = 'A_BORRADOR'`** (`nivel_reversa = 'EDP_APROBADO_A_BORRADOR'`): Devuelve el EDP completo a **`estado_edp = 'BORRADOR'`** (`paso_actual = 1`), limpiando Firma 1 y Firma 2 activas + `id_doc_pdf_edp = NULL` y registrando `motivo_devolucion = '[REVERSA ADMIN] ' + motivo`.
4. **Auditoría Forense Inmutable y Preservación de Firmas Previas:**
   - Antes de limpiar las columnas activas de `tedp_estado_pago`, se persiste obligatoriamente en `tcfg_reversa_documento_log` el objeto `snapshot_firmas_prev` con los datos íntegros de `firma_1` y `firma_2` (ID usuario, nombre, RUT, email, `codigo_fes`, `fecha_firma`, `observaciones`) y los montos (`monto_neto`, `monto_iva`, `monto_total`), garantizando trazabilidad histórica perpetua sin contaminar el PDF comercial cara al cliente mandante (`edpPdfService.js`).

---

### 16.2. Checklist de los 5 Eslabones E2E (`DEV-17` — Parte EDP & Modelo BD Compartido)

#### Eslabón 1 — Captura en UI (`ModalCaratulaEDP.vue`)
1. Definir `esSoloAdminReversa` evaluando estrictamente membresía exacta en `new Set(['ADMIN', 'SUPER_ADMIN', 'ADMINISTRADOR', 'GSP_ADMIN'])` sobre `currentUser` resuelto mediante `syncActiveEnvSession()` (`authSession.js`) — `roles` / `name_rol` / `id_rol === 1` — sin coincidencias parciales `.includes('admin')` ni listas de IDs de Contabilidad/Gerencia.
2. **Botón `[ ⏪ Reversar EDP ]`** en el footer y cabecera de hitos de `ModalCaratulaEDP.vue`:
   - Visible únicamente cuando `esSoloAdminReversa && idEdpActivo && !['BORRADOR', 'ANULADO'].includes(estadoEdpActual)`.
   - Si `facturasEdp.length > 0` (o existe folio ERP cerrado sin desvínculo): al pulsar o pasar el cursor informa el **Candado Tributario** y guía a desvincular primero la(s) Factura(s) DTE en la tabla inferior.
   - Si `facturasEdp.length === 0`: abre submodal **`Reversión Controlada de EDP (FES Admin)`** envuelto en `<Teleport to="body">` con `z-[10050]`:
     - Muestra badge visible `Firmando como Administrador: Nombre (email)` de la sesión JWT activa.
     - Si el EDP posee Firma 2 (`Boolean(flujoEdp?.firma_2_contabilidad || edpActivoObj?.id_user_firma_2)`), muestra selector de 2 niveles:
       - `QUITAR_APROBACION_CONTA`: *"Quitar solo aprobación de Contabilidad (vuelve a EN_CONTABILIDAD conservando Firma 1)"*.
       - `A_BORRADOR`: *"Devolver completo a BORRADOR para re-emisión o anulación por Control de Gestión"*.
     - Si el EDP solo posee Firma 1 (`EN_CONTABILIDAD` o `EMITIDO_INFORMATIVO`), fija `modo_reversa = 'A_BORRADOR'`.
     - Exige **`Motivo de la Reversión`** (`>= 10` caracteres) + **PIN FES de 4 dígitos** (`autocomplete="one-time-code"`, soporte `@paste` de 4 dígitos, normalización DOM en `@input`, autofoco `nextTick` y fallback SHA-256 puro en JS).
3. **Desvinculación Gobernada de DTE en EDP Cerrado (`ModalCaratulaEDP.vue`):**
   - En la tabla `Facturas DTE Cargadas en este EDP` (`L1363` y `L1387`), mostrar la columna `Acción` cuando `(!esFacturado && !soloLectura) || esSoloAdminReversa`.
   - Si `esFacturado && esSoloAdminReversa`, el botón dice **`🔓 Desvincular (FES)`** y abre submodal `<Teleport to="body">` con badge de firmante activo, **`Motivo / N° Nota de Crédito`** (`>= 10` caracteres) + **PIN FES (4 dígitos)** (con `@paste`, `autocomplete="one-time-code"` y autofoco), enviándolos en `DELETE /api/operaciones/edp/:id_edp/dte/:id_factura_dte` (`data: { motivo, pass_fes }`).

#### Eslabón 2 — Contratos API (`estadoPagoRoutes.js`, `estadoPagoController.js`, `reportDiarioController.js`)
1. **`POST /api/operaciones/edp/:id_edp/reversar`** (`estadoPagoController.reversarEdp`):
   - **Request:** `{ "modo_reversa": "A_BORRADOR" | "QUITAR_APROBACION_CONTA", "motivo": "Texto >= 10 chars", "pass_fes": "<sha256_hex_64 | pin_4_digitos>" }`.
   - **Validación FES Resiliente:** `verificarPinFesContraHash` soporta SHA-256 hex (64 chars), PIN crudo de 4 dígitos (hasheado en servidor) y bcrypt.
   - **Response `200 OK`:** `{ "success": true, "message": "...", "data": { "id_edp": 49, "numero_edp": "EDP-035-01", "estado_anterior": "EN_CONTABILIDAD", "estado_nuevo": "BORRADOR", "modo_reversa": "A_BORRADOR", "codigo_fes_reversa": "FES-REV-EDP-49-...", "edp_flujo_v1": { ... } } }`.
   - **Errores:** `400` (`MOTIVO_OBLIGATORIO` / `MODO_REVERSA_INVALIDO` / `SIN_PIN_FES`), `401` (`NO_AUTENTICADO` / `PIN_INVALIDO` indicando `email` de la sesión JWT activa para evitar expulsión en `api.js` y confusión entre cuentas), `403` (`SOLO_ADMIN_AUTORIZADO`), `404` (`EDP_NO_ENCONTRADO`), `409` (`CANDADO_TRIBUTARIO_DTE_ACTIVO` / `EDP_YA_EN_BORRADOR` / `EDP_SIN_FIRMA_CONTABILIDAD`).
2. **`DELETE /api/operaciones/edp/:id_edp/dte/:id_factura_dte`** (`estadoPagoController.eliminarFacturaDteEdp`):
   - Si `edp.estado_edp === 'FACTURADO_CONFORME' && Boolean(edp.id_user_firma_2)`: exige JWT `SOLO ADMIN` (`403` para cualquier otro rol) + `motivo` (`>= 10` chars) + `pass_fes` válido (`400`/`401`), audita en `tcfg_reversa_documento_log` y despacha correo (`SOLO CORREO`).
3. **`GET /api/operaciones/edp/proyecto/:id_proyecto/resumen`** (`reportDiarioController.getResumenEDP`):
   - Incluye `historial_reversas: Array` con los eventos de `tcfg_reversa_documento_log` asociados a `edpActivo.id_edp` (o al `id_proyecto` para `EDP`/`EDP_DTE`).

#### Eslabón 3 — Persistencia Relacional PostgreSQL (`ejecucion/bd/20261211_dev17_reversa_controlada_its_edp_dev.sql` & `schema.prisma`)
Migración DDL 100% idempotente para `sch_leangsp` (`DEV`):
```sql
BEGIN;

CREATE TABLE IF NOT EXISTS sch_leangsp.tcfg_reversa_documento_log (
  id_reversa             BIGSERIAL PRIMARY KEY,
  tipo_documento         VARCHAR(30) NOT NULL CHECK (tipo_documento IN ('ITS', 'EDP', 'EDP_DTE')),
  id_proyecto            INTEGER NOT NULL REFERENCES sch_leangsp.tpry_proyecto(id_proyecto) ON DELETE RESTRICT,
  id_its                 BIGINT NULL REFERENCES sch_leangsp.tits_informe_termino(id_its) ON DELETE SET NULL,
  id_edp                 BIGINT NULL REFERENCES sch_leangsp.tedp_estado_pago(id_edp) ON DELETE SET NULL,
  folio_documento        VARCHAR(80) NOT NULL,
  nivel_reversa          VARCHAR(40) NOT NULL,
  estado_anterior        VARCHAR(40) NOT NULL,
  estado_nuevo           VARCHAR(40) NOT NULL,
  motivo                 TEXT NOT NULL,
  id_user_ejecutor       INTEGER NOT NULL REFERENCES sch_leangsp.tsec_users(id_user),
  nombre_ejecutor        VARCHAR(180) NOT NULL,
  email_ejecutor         VARCHAR(180) NULL,
  codigo_fes_reversa     VARCHAR(100) NOT NULL,
  snapshot_firmas_prev   JSONB NOT NULL DEFAULT '{}'::jsonb,
  notificacion_correo_ok BOOLEAN NOT NULL DEFAULT false,
  destinatarios_correo   TEXT NULL,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tcfg_reversa_doc_proy
  ON sch_leangsp.tcfg_reversa_documento_log (id_proyecto, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_tcfg_reversa_doc_its
  ON sch_leangsp.tcfg_reversa_documento_log (id_its, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_tcfg_reversa_doc_edp
  ON sch_leangsp.tcfg_reversa_documento_log (id_edp, created_at DESC);

COMMIT;
```
*(En el código JavaScript de `itsController.js`, `estadoPagoController.js` y `reportDiarioController.js`, todas las consultas SQL usan estrictamente `tcfg_reversa_documento_log` **sin prefijo de esquema** conforme al Artículo 5 de `AGENTS.md`).*

#### Eslabón 4 — Visualización Interna en Consola Web (`ModalCaratulaEDP.vue`, `GestorOportunidades.vue`, `Torre.vue`, `PerspectivaContabilidad.vue`, `MatrizSeguimientoComercial.vue`)
- Al volver un EDP a `BORRADOR`, `INV-EDP-12` oculta automáticamente el botón `PDF Oficial` (reactivando el candado `EDP_NO_VISADO`) y habilita de inmediato para Control de Gestión la edición de líneas, fechas, jornadas o el botón `Anular Borrador y Liberar Días`.
- Al quitar solo la aprobación de Contabilidad (`EN_CONTABILIDAD`), se conserva `PDF Oficial` (porque mantiene Firma 1) y Contabilidad puede volver a revisar, devolver a Control de Gestión o re-aprobar con Firma 2.
- En `ModalCaratulaEDP.vue`, debajo de las tarjetas de Hito 1 / Hito 2, si `edpData?.historial_reversas?.length > 0`, se renderiza un bloque colapsable/compacto **`📜 Historial Auditable de Reversiones FES (Uso Interno)`** mostrando fecha/hora, administrador ejecutor, transición de estado, código FES, firmas históricas respaldadas y motivo.

#### Eslabón 5 — Salida en Documentos Oficiales PDF y Correo B2B (`SOLO CORREO`)
- **PDF Oficial EDP (`edpPdfService.js`):** Refleja limpiamente las firmas activas vigentes (`id_user_firma_1`, `id_user_firma_2`) sin exponer notas internas de reversión administrativa al cliente mandante. Por regla `DEV-08` (14-Dic-2026, vigencia prospectiva Opción B), el PDF de Carátula/Anexos EDP **omite toda lectura de horómetros u odómetros** (`Chasis:` / `Superest.:` y sección `3.B` en reports anexos). Si el EDP volvió a `BORRADOR`, `GET /api/operaciones/edp/:id_edp/pdf` queda nuevamente protegido con `HTTP 403 EDP_NO_VISADO` salvo `?preview_borrador=1` para Control de Gestión / Contabilidad (`INV-EDP-12`).
- **Correo Automático (`notificacionService.despacharEmailSmtp` — `SOLO CORREO`, CERO WhatsApp):**
  - Se envía a **Control de Gestión** (`controlflota@arriendosanpablo.cl` / `id_user = 65` + firmante Hito 1 previo) y **Contabilidad** (`mseguel@arriendosanpablo.cl` / `id_user = 61`, `crain@arriendosanpablo.cl` / `id_user = 88` + firmante Hito 2 previo), con `cc` al Administrador ejecutor, detallando folio EDP, OT, cliente, transición (`estado_anterior ➔ estado_nuevo`), motivo, código FES de reversa y botón con Deep Link a Torre de Control.

---

### 16.3. Guía de Ejecución Quirúrgica Paso a Paso para Agente Ejecutor (`DEV-17` / `REQ-1242` — Zero Ambiguity)

> **REGLAS INVIOLABLES PARA EL AGENTE EJECUTOR (`LOW` / `FLASH`):**
> 1. **PROHIBICIÓN ABSOLUTA DE EMOJI:** Jamás escribas el emoji de grúa de construcción en ningún archivo `.vue`, `.js`, `.sql`, `.md`, comentario ni commit.
> 2. **CERO ESQUEMAS HARDCODEADOS EN JS:** En ningún controlador/modelo `.js` escribas `sch_leangsp.` ni `sch_leangsp_prod.`. El pool resuelve `search_path` automáticamente.
> 3. **CERO CONFIANZA EN `req.body.id_user` PARA RBAC/PIN:** Resuelve siempre el usuario autenticado con `const { verificarUsuarioJwtRequest } = require('../middleware/authMiddleware');` y valida `pass_hash_fes` contra `usuarioJwt.id_user`.
> 4. **NOTIFICACIÓN `SOLO CORREO`:** Usa exclusivamente `notificacionService.despacharEmailSmtp(...)`. Queda **prohibido** invocar `despacharWhatsAppHttp` o pasar `'WHATSAPP'` en `canales`.
> 5. **SOLO AMBIENTE `DEV` y SIN BACKEND LOCAL:** No modifiques `.env.production`, no toques `sch_leangsp_prod`, y **nunca** ejecutes `npm start` / `npm run dev` del backend en Windows local.

| Paquete | Alcance Exacto de Archivos Autorizados | Instrucciones Quirúrgicas Paso a Paso y Verificación Determinista |
| :--- | :--- | :--- |
| **`WP-1` (BD DEV)** | `ejecucion/bd/20261211_dev17_reversa_controlada_its_edp_dev.sql` *(nuevo)*,<br>`ejecucion/bd/prisma/schema.prisma` | **1.1:** Crear el archivo SQL idempotente con la tabla `sch_leangsp.tcfg_reversa_documento_log` y sus 3 índices (`SPEC-038 §16.2` Eslabón 3).<br>**1.2:** Agregar el modelo `tcfg_reversa_documento_log` en `ejecucion/bd/prisma/schema.prisma`.<br>**1.3:** Ejecutar la migración únicamente contra la BD `DEV` (`sch_leangsp`) y verificar con `SELECT to_regclass('sch_leangsp.tcfg_reversa_documento_log');` que retorne `'tcfg_reversa_documento_log'`. |
| **`WP-2` (Backend ITS & EDP)** | `ejecucion/backend_remoto/src/routes/itsRoutes.js`,<br>`ejecucion/backend_remoto/src/controllers/itsController.js`,<br>`ejecucion/backend_remoto/src/services/itsPdfService.js`,<br>`ejecucion/backend_remoto/src/routes/estadoPagoRoutes.js`,<br>`ejecucion/backend_remoto/src/controllers/estadoPagoController.js`,<br>`ejecucion/backend_remoto/src/controllers/reportDiarioController.js` | **2.1 (`itsRoutes.js`):** Antes de `router.get('/:id_proyecto', ...)` (`L18`), registrar `router.post('/reversar', itsController.reversarITS);` y `router.post('/:id_proyecto/reversar', itsController.reversarITS);`.<br>**2.2 (`itsController.js`):**<br>- Importar `{ verificarUsuarioJwtRequest } = require('../middleware/authMiddleware')` y definir helper `esUsuarioSoloAdmin(u)` (`id_rol === 1` o `rolesNames` en `['ADMIN','SUPER_ADMIN','ADMINISTRADOR','GSP_ADMIN']`).<br>- En `getITS` (`L1567` y `L2800`), incluir `'EN_CORRECCION'` junto a `'BORRADOR'` y `'BORRADOR_INCREMENTAL'`.<br>- En `guardarITS` (`L3067`), consultar `estado_its` actual cuando `idIts` existe; si `UPPER(estado_its) IN ('CONCLUIDO','APROBADO','RECIBIDO_CONTABILIDAD')`, hacer `ROLLBACK` y responder `409` (`code: 'ITS_CONCLUIDO_INMUTABLE'`).<br>- En `getFlujoITS` (`L4740`), consultar `tcfg_reversa_documento_log WHERE id_its = $1 ORDER BY created_at DESC` (con `try/catch` seguro) y los EDPs activos `DE_COBRO` de `id_proyecto` con conteo de `tedp_factura_dte`, retornando `historial_reversas` y `resumen_edp_reversa: { tiene_edp_activo, edps_activos, bloqueado_por_dte }`.<br>- Implementar `reversarITS(req, res)` cumpliendo `INV-ITS-REV-01..05` (JWT `SOLO ADMIN`, motivo `>= 10` chars, SHA-256 PIN vs `tsec_users.pass_hash_fes`, desacople EDP por defecto `afectar_edp = false`, candado `409 EDP_CON_FACTURA_DTE` si `afectar_edp = true` con DTE, inserción `'REVERSA'` en `tfes_signatures` sin borrar firmas previas, reapertura de `tflw_flows`/`tflw_flow_steps`, reset de `tits_informe_termino` a `'EN_CORRECCION'` incrementando `version`, `archivado_biblioteca = false`, log en `tcfg_reversa_documento_log` y correo `SOLO CORREO` a Control de Gestión + Contabilidad).<br>**2.3 (`itsPdfService.js`):** En `L1210-1215`, detectar `const esReversa = ev.aprueba_rechaza === 'REVERSA';`, tratarlo con estilo de alerta (`esRechazo = ev.aprueba_rechaza === 'RECHAZA' || esReversa`) y etiqueta `'REVERSA ADMIN (FES)'`.<br>**2.4 (`estadoPagoRoutes.js` & `estadoPagoController.js` & `reportDiarioController.js`):**<br>- En `estadoPagoRoutes.js` (`L16`), registrar `router.post('/:id_edp/reversar', estadoPagoController.reversarEdp);`.<br>- En `estadoPagoController.js`, implementar `exports.reversarEdp` cumpliendo `INV-EDP-25` (JWT `SOLO ADMIN`, motivo `>= 10` chars, PIN FES, candado `409 CANDADO_TRIBUTARIO_DTE_ACTIVO` si hay filas en `tedp_factura_dte` o folio ERP cerrado, soporte de `'QUITAR_APROBACION_CONTA'` ➔ `'EN_CONTABILIDAD'` y `'A_BORRADOR'` ➔ `'BORRADOR'`, baja de `id_proyecto_estado` `7 -> 6`, `archivado_biblioteca = false`, snapshot completo en `tcfg_reversa_documento_log` y correo `SOLO CORREO` a Control de Gestión + Contabilidad).<br>- En `eliminarFacturaDteEdp` (`L4721`), cuando `edp.estado_edp === 'FACTURADO_CONFORME' && Boolean(edp.id_user_firma_2)`, permitirlo **únicamente** si `verificarUsuarioJwtRequest` es `SOLO ADMIN` y provee `motivo` (`>= 10` chars) + `pass_fes` válido (`403`/`400`/`401` en caso contrario), registrando `tipo_documento = 'EDP_DTE'` en `tcfg_reversa_documento_log`, `archivado_biblioteca = false` y correo `SOLO CORREO`.<br>- En `reportDiarioController.getResumenEDP` (`L5560`), consultar `tcfg_reversa_documento_log` para `edpActivo.id_edp` (en `try/catch`) y exponer `historial_reversas` en el JSON de respuesta.<br>**Verificación dura `WP-2`:** `node --check` en los 6 archivos `.js` = `exit 0`; `Select-String "sch_leangsp"` en los 6 archivos = `0` coincidencias; `Select-String "WHATSAPP"` en las funciones nuevas = `0` coincidencias. |
| **`WP-3` (Frontend Vue 3)** | `ejecucion/frontend/src/components/Operaciones/ModalITS.vue`,<br>`ejecucion/frontend/src/components/Operaciones/ModalCaratulaEDP.vue`,<br>`ejecucion/frontend/src/views/CRM/GestorOportunidades.vue` | **3.1 (`ModalITS.vue`):**<br>- Crear `computed` `esSoloAdminReversa` e `itsPuedeReversarse` (`esSoloAdminReversa && ['CONCLUIDO','APROBADO','RECIBIDO_CONTABILIDAD'].includes(estadoUpper)`, sin depender de `props.readonly`).<br>- Renderizar botón `[ ⏪ Reversar ITS a Corrección ]` en `<header>` y en `<aside>` (bajo tarjeta de ITS formalizado), más bloque compacto de `flujoData.historial_reversas` si tiene registros.<br>- Agregar modal `mostrarModalReversaIts` con selector `afectar_edp` (`false` por defecto; opción `true` bloqueada si `flujoData.resumen_edp_reversa?.bloqueado_por_dte`), `motivo` (`minlength=10`) y 4 cajas `PIN FES`, invocando `POST /operaciones/its/${resolvedIdProyecto}/reversar`, recargando datos/flujo y emitiendo `emit('actualizado', { estado_its: 'EN_CORRECCION' })`.<br>**3.2 (`GestorOportunidades.vue`):**<br>- En el `<ModalITS>` inline (`L3945-3952`), asegurar que `@actualizado` invoque un handler `onItsActualizadoKanban` que actualice `itsEstadoActual.value` (recargando `/operaciones/its/${activeProjectId}` + `cargarResumenEDP`) para que `:readonly="itsEstadoActual === 'CONCLUIDO'"` pase inmediatamente a `false` tras reversar.<br>**3.3 (`ModalCaratulaEDP.vue`):**<br>- Crear `computed` `esSoloAdminReversa` y `puedeReversarEdpAdmin` (`esSoloAdminReversa && idEdpActivo && !['BORRADOR','ANULADO'].includes(estadoEdpActual)`).<br>- Renderizar botón `[ ⏪ Reversar EDP ]` en el footer y en el bloque de Hitos FES, más panel `📜 Historial Auditable de Reversiones FES` cuando `edpData?.historial_reversas?.length > 0`.<br>- Si `facturasEdp.length > 0`, mostrar en el modal de reversa el aviso de **Candado Tributario** bloqueante, y en la tabla de `facturasEdp` (`L1363, L1387`) habilitar para `esSoloAdminReversa` (aun cuando `esFacturado === true`) el botón `🔓 Desvincular (FES)` con submodal de `Motivo / N° Nota de Crédito` + `PIN FES` contra `DELETE /operaciones/edp/${idEdp}/dte/${id_factura_dte}`.<br>- Si `facturasEdp.length === 0`, permitir elegir `QUITAR_APROBACION_CONTA` o `A_BORRADOR` (cuando tiene Firma 2) o `A_BORRADOR` (cuando solo tiene Firma 1), exigir `motivo` (`>= 10` chars) + `PIN FES` (`sha256Hex`), invocar `POST /operaciones/edp/${idEdp}/reversar` y emitir `emit('edp-actualizado')`.<br>**Verificación dura `WP-3`:** `npm run build:dev` en `ejecucion/frontend` = `exit 0` con `0` errores. |
| **`WP-4` (Release Gate & QA E2E)** | `Gestión/tareas.md`,<br>`ejecucion/frontend/package.json`,<br>`ejecucion/backend_remoto/package.json`,<br>`RELEASE_LOG.md`,<br>`QA/REQ-1242_DEV17_Reversa_Controlada_ITS_EDP_DEV/` | **4.1:** Verificar último `REQ-XXXX` en `Gestión/tareas.md` (asignar siguiente correlativo libre, ej. `REQ-1242`), incrementar versión patch en `package.json` (Frontend y Backend), registrar release en `RELEASE_LOG.md`, desplegar en `DEV` (`PM2 ID 10` + `deploy_web_now.js`) y sincronizar `sch_leangsp.tcfg_backlog` y `tcfg_releases`.<br>**4.2 (Certificación QA Independiente `qa-business-specialist`):**<br>- **`TC-01 (RBAC Estricto SOLO ADMIN):`** Usuarios de Contabilidad (`id_user = 61`), Control de Gestión (`id_user = 65`), Comercial y Operaciones reciben `HTTP 403 SOLO_ADMIN_AUTORIZADO` en `reversarITS`, `reversarEdp` y desvínculo DTE cerrado, y no ven los botones en UI.<br>- **`TC-02 (Reversa ITS Costos Internos — Desacople EDP):`** Admin reversa ITS `CONCLUIDO` con `afectar_edp = false` + motivo + PIN FES ➔ `estado_its = 'EN_CORRECCION'`, `tfes_signatures` conserva las 3 firmas previas + 1 fila `'REVERSA'`, `candado_costos_its` se desbloquea, el EDP asociado permanece intacto y se registra correo SMTP (`0` WhatsApp).<br>- **`TC-03 (Candado Tributario EDP & ITS con DTE):`** Intentar `reversarEdp` (o `reversarITS` con `afectar_edp = true`) sobre un EDP con fila en `tedp_factura_dte` responde `HTTP 409` sin mutar BD.<br>- **`TC-04 (Desvínculo DTE Admin FES + Reversa EDP 2 Niveles):`** Admin desvincula DTE con motivo NC + PIN FES (`0` DTEs restantes), ejecuta Nivel 1 (`QUITAR_APROBACION_CONTA` ➔ `EN_CONTABILIDAD` conservando Firma 1) y luego Nivel 2 (`A_BORRADOR` ➔ `BORRADOR`, bloqueando `PDF Oficial` según `INV-EDP-12`), verificando `tcfg_reversa_documento_log.snapshot_firmas_prev` y registro de correo SMTP (`0` WhatsApp). |

---

## 17. Ampliación de Edición Completa en EDP, Totalizadores de Horas Cobradas y Blindaje Anti-Reversión (`INV-EDP-26` / `REQ-1254` — 14-Dic-2026)

### 17.1. Definición del Invariante `INV-EDP-26` (Opción B — KPI de Horas Alimentado desde Líneas Cobradas + Override Editable)
1. **Edición Completa por Fila:** En `ModalCaratulaEDP.vue`, mientras `!esFacturado && !soloLectura` y `esHabilitadoEdicion === true`, el modo edición permite modificar libremente en cada fila de `lineasEditables`: `Concepto`, `Subtítulo / Glosa`, `Categoría`, `Unidad`, `Cantidad` (incluyendo `0` y decimales), `Tarifa Pactada ($)` y **`Subtotal Neto ($)`** directamente (`subtotal_manual = true`).
2. **Fórmula Determinista Sin Multiplicadores Ocultos:** Cuando una línea está en modo edición manual (`modoAjusteTesoreria`, `_tarifaEditada` o `edicion_manual_lineas === true`):
   - Si `subtotal_manual === true`, el subtotal es exactamente `Math.round(Number(monto_subtotal))`.
   - En caso contrario, el subtotal es siempre `Math.round(Number(cantidad) * Number(valorUnitario))`, sin caer jamás en multiplicaciones por `diasFaena` ni por `horas_facturables_totales` de los reports diarios, cualquiera sea el texto de `unidad` (incluyendo `Horas Diarias Minimas`, `Hrs Diarias Min.`, `Horas Mes Minimas`, `Valor Fijo`, `Traslado`).
3. **Totalizadores KPI Alimentados por las Líneas Cobradas del EDP (Cero Sobretiempo Rígido en Edición Manual):**
   - Cuando `edicion_manual_lineas === true`, el KPI `Horas Facturables` (tanto en Carátula Web como en el PDF Oficial) se calcula desde `tedp_estado_pago.horas_facturables_override` (si fue definido manualmente) o, en su defecto (`Auto`), desde la **suma de `cantidad` de todas las líneas horarias** (`unidad_cobro` que contenga `HORA` o `HRS`, excluyendo `TRASLADO`, `FLETE`, `FIJO`, `ALZADA`) persistidas en `tedp_estado_pago_detalle`.
   - Cuando `edicion_manual_lineas === true`, el desglose rígido de `Sobretiempo Extra` (`horas_sobretiempo_totales` y `monto_sobretiempo_neto`) se fija en `0` (salvo que exista `horas_sobretiempo_override` / `monto_sobretiempo_override` explícito) y se oculta la fila estática no editable `Sobretiempo de Izaje en Terreno` en `ModalCaratulaEDP.vue`, evitando cobros duplicados o cabeceras contradictorias frente al cliente (caso testigo `GSP-2612-00110` `11 hrs ➔ 9 hrs`).
4. **Blindaje Anti-Reversión en Carátula Web:**
   - Mientras `modoAjusteTesoreria === true`, ningún refresco reactivo de `props.edpData` puede sobreescribir en memoria `lineasEditables`, `descuentoTesoreria` ni `motivoDescuentoTesoreria`.
   - Pulsar `Guardar Fechas` o `Guardar Observaciones` mientras `modoAjusteTesoreria === true` redirige automáticamente a `guardarAjustesTesoreria`, persistiendo atómicamente líneas + descuentos + fechas + overrides + observaciones en una sola transacción sin perder cambios ni líneas recién traídas con `Sincronizar desde ITS`.

### 17.2. Contrato de 5 Eslabones E2E (`INV-EDP-26`)
1. **Eslabón 1 — Captura en UI (`ModalCaratulaEDP.vue`):**
   - Inputs editables en las 6 columnas de `Detalle de Servicios & Tarifas Conciliadas`, incluyendo `<input type="number">` para `Subtotal Neto ($)` con botón `↺` para restaurar cálculo `cantidad × tarifa`.
   - Campo opcional `Horas Facturables` (`horas_facturables_override`, placeholder `Auto`) en la barra de parámetros de carátula junto a `Jornadas Respaldadas` (`dias_respaldados_override`).
   - Tarjetas KPI superiores reactivas en tiempo real mientras el usuario edita `lineasEditables` o `horas_facturables_override`.
2. **Eslabón 2 — Contrato API (`estadoPagoController.js` & `reportDiarioController.js`):**
   - `POST /api/operaciones/edp/ajustes-tesoreria`: acepta `horas_facturables_override` (`number | null`), `horas_sobretiempo_override` (`number | null`), `monto_sobretiempo_override` (`number | null`) y por línea `subtotal_manual` (`boolean`) + `monto_subtotal` (`number`).
   - `PUT /api/operaciones/edp/:id_edp/fechas`: acepta opcionalmente `horas_facturables_override` y `horas_sobretiempo_override` junto a `dias_respaldados_override`.
   - `DELETE /api/operaciones/edp/:id_edp/edicion-manual`: limpia `edicion_manual_lineas = false`, `horas_facturables_override = NULL`, `horas_sobretiempo_override = NULL`, `monto_sobretiempo_override = NULL`.
   - `GET /api/operaciones/edp/proyecto/:id_proyecto/resumen`: retorna `horas_facturables_override`, `horas_sobretiempo_override`, `monto_sobretiempo_override` y por línea `subtotal_manual`.
3. **Eslabón 3 — Persistencia Relacional PostgreSQL (`tedp_estado_pago` & `tedp_estado_pago_detalle`):**
   - `tedp_estado_pago.horas_facturables_override NUMERIC(10,2) NULL`
   - `tedp_estado_pago.horas_sobretiempo_override NUMERIC(10,2) NULL`
   - `tedp_estado_pago.monto_sobretiempo_override NUMERIC(14,2) NULL`
   - `tedp_estado_pago_detalle.subtotal_manual BOOLEAN NOT NULL DEFAULT false`
4. **Eslabón 4 — Visualización Interna en Consola Web (`ModalCaratulaEDP.vue`, `GestorOportunidades.vue`, `Torre.vue`, `PerspectivaContabilidad.vue`):**
   - `motorValorizacionService.calcularLiquidacionProyecto` entrega `resumen_financiero.horas_facturables_totales`, `horas_sobretiempo_totales` y `total_neto` 100% alineados con `tedp_estado_pago_detalle` y los overrides persistidos.
5. **Eslabón 5 — Salida en Documento Oficial PDF (`edpPdfService.js` & `estadoPagoController.generarPdfEdp`):**
   - En `buildEdpHtml`, cuando `edp.horas_facturables_override != null` o `edp.edicion_manual_lineas === true`, `totalHorasFacturables` y `totalSobretiempo` toman los valores efectivos del EDP editado (en lugar de sumar `rep.horas_facturables`), cuadrando 1:1 el bloque KPI superior del PDF con la tabla `3. LIQUIDACIÓN FINANCIERA DEL ESTADO DE PAGO`.



## 19. Blindaje contra Cierres Autónomos desde Facturación y Paso a Biblioteca desde Columna Final Kanban (`REQ-1256`)
- **Prohibición de Transición `Estado 5 -> Estado 7` desde Facturación:** Ningún endpoint (`firmarPasoEdp`, `guardarSoporteDocumentalEDP`, `actualizarEstadoEdp`, `cerrarFacturacion`, `CERRADO_INTERNO`) puede promover una OT a `Estado 7` si `id_proyecto_estado < 6` o si existen reports libres, ciclos ITS abiertos o saldo pendiente por facturar `> 0`.
- **Paso a Biblioteca REF desde Columna 6 del Kanban (`Torre.vue`):** En las tarjetas de `Finalizado / Contabilidad`, Control de Gestión (`Yiara` / `ADMIN`) dispone del botón `📚 Pasar a Biblioteca` (`POST /api/proyectos/:id/archivar-biblioteca`), que valida los 4 pilares REF con saldo `$0`, marca `id_proyecto_estado = 7` + `archivado_biblioteca = true` y retira la tarjeta del Kanban activo.

## 20. Reincorporación de Hoja 2 en el PDF del EDP: Resumen Diario de Horas Firmadas (Exclusivo PDF)
1. **Alcance Estricto (Solo PDF, Cero Cambios en Carátula Web):**
   - `ModalCaratulaEDP.vue` conserva intacta su vista web ejecutiva actual sin agregar la tabla diaria.
   - La tabla resumen diaria se genera únicamente dentro del documento PDF oficial en `edpPdfService.js` (`buildEdpHtml`), inmediatamente después de la Carátula Ejecutiva (Página 1) mediante salto de página explícito (`page-break-before: always`), convirtiéndose en la **Página 2** del dossier, justo antes de los comprobantes individuales de Report Diario (Páginas `3+`).
2. **Condición de Renderizado y Desacople de `omitirAnexoResumenHtml`:**
   - La Hoja 2 se renderiza siempre que `reportsComerciales.length > 0`, **independientemente** del flag `omitirAnexoResumenHtml` (que solo controla la omisión de las fichas HTML individuales `anexosReportsHtml` para no duplicar los PDFs oficiales adjuntos).
   - Cuando el EDP no tiene reports diarios asociados (`reportsComerciales.length === 0`, ej. arriendos RENTAL sin reports), la Hoja 2 se omite para no imprimir una página en blanco.
3. **Columnas Obligatorias y Prohibición de Sobretiempo / Montos Diarios:**
   - Columnas exclusivas de la tabla: `Día / N°` (`Día N`), `Fecha`, `Folio Report` (`folio_fisico` o `REP-{OT}-D{N}`), `Equipo / Patente`, `Horario` (`HH:MM - HH:MM`), **`Horas Firmadas`** (`X.X hrs`) y `Receptor en Terreno`.
   - **Prohibido** incluir columnas de sobretiempo (`ST` / `+X hrs`), tarifas unitarias o montos monetarios (`$`) por día, evitando confusiones en servicios con piso mínimo o valor fijo.
   - **Regla de Horas Firmadas por Modalidad:** Por defecto muestra `horas_facturables` del report; si el servicio es `Valor Fijo` (`unidad_cobro = 'VALOR_FIJO'`) y `horas_facturables === 0` pero existen `horas_operadas > 0` firmadas en terreno, muestra `horas_operadas` (homologado con `reportDiarioPdfService.js`).
   - Fila totalizadora al pie con la cantidad de jornadas/reports firmados y la suma de `Horas Firmadas` (`X.X hrs`).
4. **Contrato de 5 Eslabones E2E:**
   - **Eslabón 1 (Captura UI):** Horas de inicio/término, firma mandante y receptor capturados en Report Diario (PWA / Regularización PMO).
   - **Eslabón 2 (Contrato API):** `GET /api/operaciones/edp/:id_edp/pdf` (`estadoPagoController.generarPdfEdp`) entrega `reports` completos con `fecha_reporte_iso`, `hora_inicio`, `hora_termino`, `patente`, `modelo`, `horas_facturables`, `horas_operadas` y receptor.
   - **Eslabón 3 (Persistencia PostgreSQL):** `tope_reporte_avance` / `tits_jornada_detalle` vinculados al `id_edp` / `id_its`.
   - **Eslabón 4 (Consola Web):** Sin cambios en `ModalCaratulaEDP.vue` por definición explícita de negocio.
   - **Eslabón 5 (Salida PDF):** `edpPdfService.js` (`buildEdpHtml` + `generarPdfEdpBuffer`) genera Página 1 (Carátula) + Página 2 (Resumen Diario de Horas Firmadas) + Páginas `3+` (Reports individuales oficiales).


---

## 21. Prioridad Absoluta y Sincronización Bidireccional de `JORNADAS RESPALDADAS` (`dias_respaldados_override`) en `RENTAL`, `NO_HORARIO` y `HORARIO` (`INV-EDP-29` — 21-Dic-2026)

1. **Invariante de Precedencia Única (0% Fallbacks Tramposos):**
   - Cuando `tedp_estado_pago.dias_respaldados_override` posee un entero válido (`>= 0`, incluido `0` explícito), **tiene prioridad absoluta** sobre `dias_arriendo_cobrados`, `periodo_rental.dias_cobrados`, `dias_liquidados`, `dias_totales` y el conteo de fechas de reportes en:
     - Motor SSOT (`motorValorizacionService.calcularLiquidacionProyecto`: `resumen_financiero.dias_totales` y `periodo_rental.dias_cobrados`).
     - Constructor PDF (`estadoPagoController.construirEdpDataDinamicoParaBorrador` y fallback histórico `regenerarPdfSelladoDesdeCongelado`: `diasArriendoEdpPdf`, `edpConsolidado.dias_arriendo_cobrados`, `edpConsolidado.dias_totales`).
     - Plantilla PDF Oficial (`edpPdfService.buildEdpHtml`) en los **3 modos KPI** (`RENTAL`, `NO_HORARIO`, `HORARIO`).
     - Carátula Web (`ModalCaratulaEDP.vue`: `diasArriendoDisplay` y `rentalPeriodoInfo.diasCobrados`).
   - Todo parseo de `tedp_estado_pago.dias_liquidados` (`jsonb`) debe usar un extractor seguro que soporte tanto números (`5`) como objetos JSON históricos (`{"total_dias": 1, "reportes_ids": [...]}`).
2. **Contrato de 5 Eslabones E2E (`Cero Cables Sueltos`):**
   - **Eslabón 1 (Captura UI — `ModalCaratulaEDP.vue`):** El campo `🔢 Jornadas Respaldadas` (`formFechasEdp.dias_respaldados_override`) envía entero `>= 0` o `null` (`Auto`) vía `guardarFechasEdp` (`PUT /operaciones/edp/:id_edp/fechas`) o `guardarAjustesTesoreria` (`POST /operaciones/edp/ajustes-tesoreria`), actualizando en memoria `dias_respaldados_override`, `dias_arriendo_cobrados` y `periodo_rental.dias_cobrados` y reflejando el cambio tanto en `Días de Arriendo` como en `Período de Arriendo Corrido (Rental)`.
   - **Eslabón 2 (Contrato API — `estadoPagoController.js` & `reportDiarioController.js`):**
     - `actualizarFechasEdp` y `guardarAjustesTesoreria` sincronizan en la misma transacción:
       - Si `dias_respaldados_override` es un entero `N >= 0`: persisten `dias_respaldados_override = N`, `dias_liquidados = to_jsonb(N::int)` y, cuando el EDP no tiene reports vinculados (`COUNT(tedp_estado_pago_reporte) = 0`), `dias_arriendo_cobrados = N::numeric`.
       - Si `dias_respaldados_override === null` (`Auto`): limpian `dias_respaldados_override = NULL` y recalculan `dias_liquidados` y `dias_arriendo_cobrados` desde los días calendario `[fecha_corte_inicio..fecha_corte_fin]` (si `0` reports) o desde las fechas únicas de los reports vinculados (`dias_arriendo_cobrados = NULL`).
     - `getResumenEDP` selecciona `e.dias_arriendo_cobrados` y `e.dias_liquidados` en `buildEdpsQuery` y expone `dias_arriendo_cobrados` en `data`.
   - **Eslabón 3 (BD PostgreSQL — `tedp_estado_pago`):** Consistencia 1:1 entre `dias_respaldados_override`, `dias_arriendo_cobrados` y `dias_liquidados`.
   - **Eslabón 4 (Consola Web):** Cuadratura entre tarjeta `Días de Arriendo` y tarjeta `Días Corridos Cobrados (Rental)`.
   - **Eslabón 5 (PDF Oficial — `edpPdfService.js`):**
     - **`RENTAL`:** `Días Corridos Liquidados` imprime `tieneOverrideDias ? diasUnicosRespaldados : (extraerEnteroDias(edp?.dias_arriendo_cobrados) ?? extraerEnteroDias(data?.periodo_rental?.dias_cobrados) ?? extraerEnteroDias(edp?.dias_liquidados) ?? extraerEnteroDias(edp?.dias_totales) ?? 1)` con `DÍA`/`DÍAS`.
     - **`NO_HORARIO`:** `Días de Servicio en Faena` imprime `tieneOverrideDias ? diasUnicosRespaldados : (diasUnicosRespaldados || 1)` con `DÍA`/`DÍAS` (respetando `0` explícito).
     - **`HORARIO`:** `Jornadas Respaldadas` imprime `diasUnicosRespaldados` con `DÍA`/`DÍAS`.
