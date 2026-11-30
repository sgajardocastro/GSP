# 📐 ESPECIFICACIÓN MAESTRA CANÓNICA UNIFICADA (SPEC-038 v3.0): CICLO INTEGRAL DE ESTADOS DE PAGO (EDP), CONCILIACIÓN MULTI-CORTE, DOSSIER PDF Y FACTURACIÓN DTE LAUDUS

- **Documento Maestro:** `38_liquidacion_edp_y_facturacion_spec.md` (`SPEC-038`)
- **Versión:** `v3.3.0` (Gobernanza de Cierre Operativo Explícito y Desacoplamiento Administrativo OT / EDP / ITS / RRHH — `REQ-1206` — 30 de Noviembre de 2026)
- **Estado:** **ÚNICA FUENTE DE VERDAD VIGENTE DEL DOMINIO EDP & FACTURACIÓN**
- **Especificaciones Absorbidas y Depreciadas por este Documento:** `SPEC-013`, `SPEC-027` *(sección EDP)*, `SPEC-040`, `SPEC-057` *(secciones 3.5 y 3.6 EDP/Facturación)*, `SPEC-059`, `SPEC-062`, `SPEC-099` *(sección EDP)*, `SPEC-103`, `SPEC-126`, `SPEC-127`, `SPEC-139`, `SPEC-141`.
- **Esquemas PostgreSQL:** `sch_leangsp` (`DEV`) / `sch_leangsp_prod` (`PROD`)
- **Archivos Gobernados:**
  - Backend: `ejecucion/backend_remoto/src/services/motorValorizacionService.js`, `ejecucion/backend_remoto/src/controllers/estadoPagoController.js`, `ejecucion/backend_remoto/src/services/edpPdfService.js`, `ejecucion/backend_remoto/src/models/estadoPagoModel.js`, `ejecucion/backend_remoto/src/controllers/reportDiarioController.js`.
  - Frontend: `ejecucion/frontend/src/views/CRM/GestorOportunidades.vue` (Subpestaña 7, Pasos 2-4), `ejecucion/frontend/src/components/Operaciones/ModalCaratulaEDP.vue`, `ejecucion/frontend/src/views/Torre.vue`, `ejecucion/frontend/src/components/Operaciones/PerspectivaContabilidad.vue`.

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
2. Queda prohibido persistir o leer estados de flujo de EDP (`edp_flujo_v1`, `liquidacion_v1`, `liquidacion_guardada`, `facturas_dte`) dentro de `tpry_proyecto.json_field`. En `tedp_estado_pago`, las columnas JSON heredadas (`edps_anteriores_json`, `snapshot_conciliacion_json`, `flujo_fes_json`, `facturas_dte`) permanecen en `NULL` en toda nueva operación.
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

### `INV-EDP-10`: Control Discrecional de Anexos en Dossier Oficial EDP y Candado Anti-Borradores *(Ref. `REQ-1198` / doc `REQ-1197`)*
1. **Base de Datos (`tedp_estado_pago`):**
   - La tabla maestra incorpora `incluir_anexos_dossier BOOLEAN NOT NULL DEFAULT false`.
   - Por defecto (`false`), todo nuevo Estado de Pago se emite en **Modo Dossier Ejecutivo para Cliente** (excluyendo respaldos escaneados y adjuntos secundarios).
2. **Interfaz de Usuario Web (`ModalCaratulaEDP.vue` y `ModalEmitirCorte` en `GestorOportunidades.vue`):**
   - Ambos modales presentan el checkbox reactivo:
     `[✓] Excluir respaldos escaneados y adjuntos secundarios (Dossier Ejecutivo para Cliente)`
   - Marcado `true` por defecto (`incluir_anexos_dossier = false`), permitiendo conmutar dinámicamente entre Modo Ejecutivo y Modo Extendido (con respaldo adjunto).
3. **API y Visor Web (`estadoPagoController.js`):**
   - Nuevo endpoint dedicado **`PUT /api/operaciones/edp/:id_edp/config-dossier`** para persistir `incluir_anexos_dossier` y regenerar de inmediato la vista previa en el Visor Web.
   - `POST /api/operaciones/edp/emitir-corte` y `GET /api/operaciones/edp/:id_edp/pdf` propagan el flag `excluirAnexos = !Boolean(edp.incluir_anexos_dossier)`.
4. **Estructura Determinista del PDF Oficial (`edpPdfService.js` y `reportDiarioPdfService.js`):**
   - **Hojas `1..N`:** Carátula Ejecutiva y Liquidación Financiera del EDP.
   - **Anexo de Reports Diarios:** Exactamente **`1` plana oficial FES** por cada reporte diario validado del corte (con sello FES verde de Control de Gestión), **`0` páginas residuales** en Modo Ejecutivo (`excluirAnexos = true`).
   - **Candado Anti-Draft Inmutable (Modo Extendido):** Cuando `incluir_anexos_dossier = true` (`excluirAnexos = false`), `reportDiarioPdfService.js` (`INV-12` en `SPEC-088`) prohíbe concatenar como respaldo secundario cualquier PDF preliminar de Report Diario, carente de firma `FES-REP-` o con OT/fecha/correlativo discrepante.

### `INV-EDP-11`: Erradicación de Regla 50/50 en Traslados/Fletes y Consistencia Comercial al 100% *(Ref. `REQ-1199` / doc `REQ-1198`)*
1. **Regla Única de Devengo de Fletes (`motorValorizacionService.js`):**
   - Todo ítem comercial de traslado o flete (`Traslado Ida/Vuelta`, `Traslado Ida`, `Traslado Retorno`, `Valor Fijo`, `Global`) devenga obligatoriamente el **100% de la cantidad pactada (`1`) y el 100% del valor unitario** siempre que `incluir_traslado !== false`, sin depender del estado de viajes GPS en `tequ_log_desplazamiento`.
2. **Prohibición Absoluta de Liquidación Fraccionada 50%:**
   - Queda terminantemente prohibido liquidar `0.5` o `50%` sobre ítems de traslado en `motorValorizacionService.js`, `tedp_estado_pago_detalle`, `ModalCaratulaEDP.vue`, Visor Web y `edpPdfService.js`.
   - En cortes sucesivos del mismo proyecto, si el 100% del flete ya fue devengado en un corte previo activo, `fleteYaCobrado` deduce el `100%` completo impidiendo doble cobro.

### `INV-EDP-12`: Gobernanza RBAC en EDP — Candado Pre-Hito 1 FES para Perfil Comercial *(Ref. `REQ-1200` / doc `REQ-1199`)*
1. **Condición del Candado:**
   - Mientras un Estado de Pago se encuentre en `estado_edp = 'BORRADOR'` o carezca de firma FES de Hito 1 (`id_user_firma_1 IS NULL`), el documento se considera en revisión interna de Control de Gestión y **no ha sido liberado comercialmente**.
2. **Bloqueo en UI Web (`ModalCaratulaEDP.vue` / `GestorOportunidades.vue`):**
   - Los usuarios con perfil **`COMERCIAL`** ven bloqueada la previsualización y los botones de descarga PDF, desplegándose el aviso explícito:
     `⏳ En Revisión por Control de Gestión (Yiara Mendoza) — Documento no disponible hasta visación FES`.
3. **Bloqueo Fail-Closed en Backend (`estadoPagoController.js`):**
   - Tanto **`GET /api/operaciones/edp/:id_edp/pdf`** como **`GET /api/operaciones/edp/proyecto/:id_proyecto/pdf`** validan el rol del usuario autenticado y el estado del Hito 1 FES: si el usuario posee perfil `COMERCIAL` y el EDP está en `BORRADOR` o `id_user_firma_1 IS NULL`, responden **`HTTP 403 Forbidden`** con payload `{ success: false, code: 'EDP_NO_VISADO', error: 'En Revisión por Control de Gestión — Documento no disponible hasta visación FES' }`.
4. **Roles Habilitados y Liberación:**
   - Los perfiles **`ADMIN`**, **`SUPER_ADMIN`**, **`CONTROL_GESTION` / `PMO` / `OPERACIONES`** y **`CONTABILIDAD` / `TESORERIA`** mantienen acceso íntegro de previsualización y descarga incluso en estado `BORRADOR`.
   - Una vez estampada la firma FES del Hito 1 (`id_user_firma_1 IS NOT NULL`), el backend y la UI liberan automáticamente la descarga oficial para `COMERCIAL` y habilitan los enlaces de despacho por correo al cliente mandante.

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
       3. Actualiza `tedp_estado_pago` (`monto_subtotal_base`, `descuento_tesoreria`, `motivo_descuento`, `id_user_ajuste_tesoreria`, `monto_neto`, `monto_iva`, `monto_total`, `snapshot_conciliacion_json = jsonb_build_object('edicion_manual_lineas', true, 'editado_por', nombre_ajuste, 'fecha_edicion', NOW())`, `updated_at = NOW()`).
     - **Fallback Pre-Emisión (cuando aún no existe corte en `tedp_estado_pago`):** Guarda `edp_ajustes_v1` con `edicion_manual_lineas: true` y `lineas_ajustadas` en `tpry_proyecto.json_field`, y al ejecutar `POST /api/operaciones/edp/emitir-corte` (`emitirCorteEdp`) materializa esas líneas en `tedp_estado_pago_detalle` + `snapshot_conciliacion_json = '{"edicion_manual_lineas":true}'::jsonb`.
4. **Eslabón 4 y 5 — Respeto Absoluto en Motor SSOT, Visor Web, PDF Oficial, Contabilidad y BI (`motorValorizacionService.js` & `estadoPagoController.js`):**
   - En `calcularLiquidacionProyecto` (`motorValorizacionService.js`):
     - Incluye `e.snapshot_conciliacion_json`, `e.descuento_tesoreria`, `e.motivo_descuento`, `e.id_user_ajuste_tesoreria` y `e.monto_subtotal_base` al consultar `tedp_estado_pago`.
     - Si `targetEdp` posee `snapshot_conciliacion_json?.edicion_manual_lineas === true` (y existen filas en `tedp_estado_pago_detalle` para `targetEdp.id_edp`), **NO sobreescribe las líneas con `crm_v1.lineas_servicio`**: construye `lineas_conciliadas`, `detalles_pdf` y `resumen_financiero` directamente desde las filas persistidas en `tedp_estado_pago_detalle` + `targetEdp.descuento_tesoreria`.
     - Igualmente, si no hay `targetEdp` pero `ajustesTesoreria?.edicion_manual_lineas === true && Array.isArray(ajustesTesoreria.lineas_ajustadas)` tiene filas, `conciliarEdpProyectoCanonica` construye `lineas_conciliadas`, `detalles_pdf` y `resumen_financiero` desde `ajustesTesoreria.lineas_ajustadas`.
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
- **Identificación y Corte:** `id_edp` (PK), `id_proyecto` (FK `tpry_proyecto`), `numero_edp`, `correlativo_edp`, `naturaleza_edp` (`'DE_COBRO' | 'INFORMATIVO'`), `tipo_emision` (`'PARCIAL_AVANCE' | 'CIERRE_MENSUAL' | 'TERMINO_ANTICIPADO'`), `cerrar_ot_al_facturar`, `incluir_traslado BOOLEAN NOT NULL DEFAULT true`, `incluir_anexos_dossier BOOLEAN NOT NULL DEFAULT false`, `fecha_emision`, `fecha_corte_inicio`, `fecha_corte_fin` (`CHECK fecha_corte_fin >= fecha_corte_inicio`), `dias_liquidados`, `horas_periodo`, `horas_acumuladas_fecha`.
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
2. **Hito 2 — Contabilidad y Facturación (Maritza Seguel):**
   - **Camino A (Facturar y Firmar):** Sube 1 o $N$ PDFs de Factura Laudus (`/parsear-dte-pdf` + `/soporte-documental` $\to$ `tedp_factura_dte`).
     - Si $0 < \sum \text{Neto DTE} < \text{Neto EDP}$ $\to$ `FACTURACION_PARCIAL`.
     - Si $\sum \text{Neto DTE} \ge \text{Neto EDP}$ (o cierre expreso con firma Paso 2) $\to$ `FACTURADO_CONFORME` (`paso_actual = 3`). Requiere al menos 1 DTE cargado (`INV-EDP-CONTA-01`). Notifica al Comercial con el PDF de la factura adjunto.
   - **Camino B (Devolver con Observaciones):** Acción `DEVOLVER` con motivo obligatorio $\to$ estado `OBSERVADO_CONTABILIDAD`, `paso_actual = 1`, limpia firma 1 y notifica a Yiara Mendoza con Deep Link directo para corrección y re-firma, **preservando intacta** la columna `observaciones` del corte.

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
     - **Modo Ejecutivo (`incluir_anexos_dossier = false`, por defecto):** Hojas `1..N` Carátula + **`1` plana oficial FES** por cada report diario validado (sello FES verde de Control de Gestión) y **`0` páginas residuales** (excluye respaldos escaneados y adjuntos secundarios).
     - **Modo Extendido (`incluir_anexos_dossier = true`):** Adjunta respaldos físicos/escaneados validados sujeto al **Candado Anti-Draft Loop (`INV-12`)**, prohibiendo concatenar PDFs con estructura de Report Diario preliminar, sin sello `FES-REP-` o con OT/fecha/correlativo discrepante.

---

## 5. Matriz de Endpoints Oficiales (`/api/operaciones/edp/*`)

| Método | Ruta | Propósito |
| :--- | :--- | :--- |
| `GET` | `/api/operaciones/edp/proyecto/:id_proyecto` | Lista todos los EDPs del proyecto (`estados_pago`), reportes disponibles y reportes liquidados (incluyendo `observaciones`, `incluir_traslado` e `incluir_anexos_dossier`). |
| `POST` | `/api/operaciones/edp/emitir-corte` | Emite un corte `DE_COBRO` o `INFORMATIVO`, guarda `observaciones`, `incluir_traslado` e `incluir_anexos_dossier`, calcula con `calcularLiquidacionProyecto` y vincula reportes. |
| `PUT` | `/api/operaciones/edp/:id_edp/config-dossier` | Actualiza `tedp_estado_pago.incluir_anexos_dossier` (`INV-EDP-10`) y refresca la configuración del Dossier PDF Oficial. |
| `PUT` | `/api/operaciones/edp/:id_edp/observaciones` | Actualiza `tedp_estado_pago.observaciones` mientras el EDP no esté cerrado en `FACTURADO_CONFORME`. |
| `POST` | `/api/operaciones/edp/:id_edp/anular-borrador` | Anula un EDP sin DTEs activos y libera sus reportes (`id_edp = NULL`). |
| `GET` | `/api/operaciones/edp/:id_edp/pdf` | Compila y entrega el PDF Oficial de un EDP específico (recalculando si sigue en `BORRADOR`). Aplica candado RBAC `HTTP 403 EDP_NO_VISADO` a perfil `COMERCIAL` si `id_user_firma_1 IS NULL` o `BORRADOR` (`INV-EDP-12`). |
| `GET` | `/api/operaciones/edp/proyecto/:id_proyecto/pdf` | Compila el PDF del EDP activo del proyecto (acepta `?id_edp=`). Aplica el mismo candado RBAC `HTTP 403 EDP_NO_VISADO` (`INV-EDP-12`). |
| `POST` | `/api/operaciones/edp/firmar-paso` | Ejecuta Firma FES Paso 1 (Control de Gestión), Paso 2 (Contabilidad) o `DEVOLVER`, sin sobrescribir `tedp_estado_pago.observaciones`. |
| `POST` | `/api/operaciones/edp/soporte-documental` | Registra OC comercial o Factura DTE en `tedp_factura_dte` recalculando saldo y estado (`FACTURACION_PARCIAL` / `FACTURADO_CONFORME`). |
| `DELETE` | `/api/operaciones/edp/:id_edp/dte/:id_factura_dte` | Elimina una Factura DTE errónea antes del cierre FES de Contabilidad y recalcula el estado del EDP. |
| `POST` | `/api/operaciones/edp/parsear-dte-pdf` | Extrae automáticamente folio, RUTs, fecha y montos desde el PDF de Laudus/SII. |
| `POST` | `/api/operaciones/edp/parsear-oc-pdf` | Extrae datos de OC y alerta discrepancias de RUT frente al cliente de la OT. |
| `POST` | `/api/operaciones/edp/ajustes-tesoreria` | Guarda tarifas editadas o descuentos globales autorizados por Tesorería / Admin. |
| `POST` | `/api/operaciones/edp/solicitar-modificacion` | Crea solicitud formal `RFC` y notifica por Email + WhatsApp con Deep Link. |
| `POST` | `/api/operaciones/edp/resolver-solicitud-modificacion` | Marca una solicitud `RFC` como `APLICADA` o `DESCARTADA`. |

---

## 6. Criterios de Certificación QA Determinista Vigentes

1. **Cuadratura de Horas en Relevos y Días No Correlativos (`INV-EDP-05`):** En `OT #33` (`GSP-2611-00004` — METTCO, `EDP-033-02` con días `03/11` de `9.0 hrs` en `TRPS.20-8` y `12/11` de `10.0 hrs` en `RSPL.82-3`), el motor ignora la fila auxiliar `rel-eq-56` (`is_linea_base: false`, `$0`), elimina la 3ª fila a `$0` del cuadro financiero y cobra exactamente **`19.0 hrs (Parcial) × $58.000 = $1.102.000`** (+ traslado aplicable), cuadrando al 100% con el KPI superior `= 19.0 HRS FACTURABLES`.
2. **Visibilidad y Persistencia de Observaciones del Corte (`INV-EDP-07`):** Toda observación ingresada al emitir un corte o editada en `ModalCaratulaEDP.vue` persiste en `tedp_estado_pago.observaciones`, sobrevive intacta a la firma FES del Paso 1, es visible y editable en la Carátula Web para San Pablo y se imprime en la Página 1 del PDF Oficial para el cliente.
3. **Aislamiento `DE_COBRO` vs `INFORMATIVO` y Multi-DTE (`INV-EDP-03`):** Cortes informativos no bloquean jornadas ni pasan a Contabilidad; cortes de cobro bloquean jornadas (`409`), descuentan saldos acumulados y soportan múltiples facturas DTE en `tedp_factura_dte`.
4. **Dossier Ejecutivo vs Extendido y Candado Anti-Draft (`INV-EDP-10` & `INV-12`):** Con `incluir_anexos_dossier = false` (checkbox por defecto), el PDF Oficial contiene carátula + exactamente 1 plana FES por report validado (`0` páginas residuales); al activar `incluir_anexos_dossier = true` vía `PUT /config-dossier`, no concatena ningún PDF preliminar sin sello `FES-REP-` o discrepante.
5. **Consistencia Comercial al 100% en Traslados/Fletes (`INV-EDP-11`):** Todo traslado/flete incluido (`incluir_traslado !== false`) devenga `cantidad = 1` y `100%` del valor unitario en UI, BD y PDF, sin liquidaciones `0.5` / `50%`.
6. **Gobernanza RBAC Pre-Hito 1 FES (`INV-EDP-12`):** Perfil `COMERCIAL` recibe bloqueo visual en UI y `HTTP 403 EDP_NO_VISADO` en ambos endpoints `/pdf` mientras el EDP esté en `BORRADOR` o `id_user_firma_1 IS NULL`; al firmar Hito 1 FES, la descarga se libera deterministamente.
