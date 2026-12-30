# 🏛️ REGISTRO DE LIBERACIONES Y MEJORAS (RELEASE LOG) - GRÚAS SAN PABLO (GSP)

Este archivo contiene el historial detallado de versiones y mejoras liberadas en los ambientes del Ecosistema GSP (Web, PWA y Backend).

## [Portal Web GSP & Backend API] - Versión 2.0.68 (Frontend) / 2.0.67 (Backend) (DEV) - Edición RRHH Directa y Desarchivo Controlado en Biblioteca REF (`REQ-1278` / `SUP-20261229-02` / `SPEC-44 §10`, `SPEC-088 §6.19`)
- **Ambiente:** `dev` (SOLO DEV — `lg-gsp-dev`, `sch_leangsp`, PM2 ID 10; sin DDL de BD; PROD NO intervenido)
- **Fecha:** 2026-12-30
- **Requerimiento Backlog:** `REQ-1278` — Habilitación en Biblioteca REF (`Documentos.vue`) de edición RRHH directa en modo `SOLO_LIQUIDACION_RRHH` (ej. marcar domingos con Horas Dobles de `REQ-1276`, ajustar viáticos o corregir Operador/Rigger con PIN FES sin desarchivar) y acción explícita de desarchivo controlado sin alterar estado comercial (`6`/`7`), ITS, EDP ni Facturas DTE:
  1. **Specs Maestras (`44_gestor_documental_dimensional_tree_spec.md` §10, `88_jornada_canonica_report_diario_spec.md` §6.19):** Contrato E2E de 5 eslabones con RBAC estricto (`ADMIN` / `ADMINISTRADOR` / `GSP_ADMIN`, `GSP_APROB` y `controlflota@arriendosanpablo.cl`, excluyendo `GSP_PROG` genérico).
  2. **Backend (`proyectoRoutes.js`, `proyectosController.js`):** Nuevo endpoint `POST /api/proyectos/:id/desarchivar-biblioteca` con JWT criptográfico (`resolverUsuarioRbacProyecto`), validación RBAC (`HTTP 403 SOLO_AUTORIZADOS_DESARCHIVAR_BIBLIOTECA`), motivo obligatorio $\ge 10$ caracteres (`HTTP 400 MOTIVO_DESARCHIVO_REQUERIDO`), validación de archivo (`HTTP 409 PROYECTO_NO_ARCHIVADO`) y auditoría inmutable en `json_field.biblioteca_desarchivo_v1[]`, preservando intactos `id_proyecto_estado`, ITS, EDP y DTE.
  3. **Frontend (`ModalVisorReport.vue`, `Documentos.vue`):** Nuevo prop `soloRrhhForzado` y `esBloqueadoComercial` en `ModalVisorReport.vue` para bloquear campos comerciales/terreno y `folio_fisico` en OTs archivadas; botones `🧾 Editar RRHH` (en Etapa 4 `CASO C` con recarga automática vía `@report-validado`) y `↩️ Desarchivar` con modal de confirmación y motivo en `Documentos.vue`.

## [Portal Web GSP & Backend API] - Versión 2.0.67 (Frontend) / 2.0.66 (Backend) (DEV & PROD) - Atributo "Horas Dobles" para Operador en Report Diario PMO y Planilla Excel RRHH (`REQ-1276` / `SPEC-088 §6.19`, `SPEC-105 §15.2`)
- **Ambiente:** `dev` y `prod` (`lg-gsp-dev` / `lg-gsp-prod`, `sch_leangsp` / `sch_leangsp_prod`, PM2 ID 10 / PM2 ID 13; sin DDL de BD ni modificaciones al ITS, EDP ni PDFs comerciales)
- **Fecha:** 2026-12-29
- **Requerimiento Backlog:** `REQ-1276` — Registro de horas dobles adicionales (ej. domingo/festivo) exclusivamente para el Operador desde la tarjeta de Report Diario en PMO, trasladadas a la columna `O` (`Hrs Dobles / Ajuste`) de la Planilla Excel RRHH:
  1. **Specs Maestras (`88_jornada_canonica_report_diario_spec.md` §6.19, `105_reportes_contabilidad_horas_combustible_y_bodega_spec.md` §15.2):** Contrato E2E de 5 eslabones con aislamiento estricto frente a Rigger, viáticos físicos e ITS.
  2. **Backend (`reportDiarioController.js`, `estadoPagoController.js`):** Persistencia en `ajustes_analista.liquidacion_personal_dia` (`horas_dobles_operador`, `monto_dobles_total`), inclusión en `cambioLiquidacionRrhh` (edición post-cierre con PIN FES), exposición de `horas_dobles` en filas `HORA_MAQUINA` del Operador (`0` en `HORA_FLETE`, `RIGGER` y `VIAJE`) y suma en `total_operador` / `mapaTrabajadores`.
  3. **Frontend (`ModalVisorReport.vue`, `PerspectivaContabilidad.vue`):** Nuevo input numérico `Hrs Dobles` (`step="0.5"`, `min="0"`) en Fila 1 (`OPERADOR`) de Sección 3 sin afectar `horasTotalesLiqOperador`; Columna `O` (`Hrs Dobles / Ajuste`) poblada en pestañas individuales del Excel RRHH, fórmula `L=(I+O)*E` y `SUM(O...)` en fila `Totales`.
  4. **Hotfix Quirúrgico Anti-Duplicados RRHH (`REQ-1277`, sin incremento de versión para evitar recarga forzada en navegadores conectados):** Homologación de nombres canónicos a 3 partes normalizadas (`name_frst + apellido_pat + apellido_mat`) en `estadoPagoController.js`, emisión de `id_user` en todas las filas de `detalleJornadasPersonal` y agrupación canónica por `id_user` → RUT normalizado → nombre normalizado en Backend (`mapaTrabajadores`) y Frontend (`PerspectivaContabilidad.vue`: `trabajadoresFiltrados`, `jornadasPorTrabajador`, `metaPorTrabajador`), consolidando roles (`OPERADOR / CHOFER`).

## [Portal Web GSP] - Versión 2.0.66 (DEV & PROD) - Planilla Excel RRHH Estilizada con Fórmulas Vivas `SUMIFS` (`REQ-1275` / `SPEC-105 §15`) + Fix Relevo Máquina Pocuro (`80fff64`)
- **Ambiente:** `dev` y `prod` (`lg-gsp-dev` / `lg-gsp-prod`; backend y DDL de BD NO intervenidos, preservando `SUP-20261228-01` y `REQ-1273` intactos)
- **Fecha:** 2026-12-28
- **Requerimiento Backlog:** `REQ-1275` — Homologación de `Planilla Horas RRHH (Fórmulas) (.xlsx)` con la planilla validada por Gerencia/RRHH usando `ExcelJS` en Frontend:
  1. **Spec Maestra (`105_reportes_contabilidad_horas_combustible_y_bodega_spec.md` §15):** Contrato E2E de 5 eslabones actualizado con agrupación `RESUMEN` por `Patente + Vehículo`.
  2. **Frontend (`PerspectivaContabilidad.vue`, `package.json`):** Migración de `exportarExcelFormatoOmarRRHH()` a `exceljs` con import dinámico (`code-splitting` Vite), eliminación del botón duplicado en Submenú 2 y renombre a `Planilla Horas RRHH (Fórmulas) (.xlsx)`, `Consolidado_RRHH` como Pestaña 1 con enlaces inter-hoja (`='HOJA'!J/I/L{totRow}`) y fila `TOTALES` con `SUM(...)`, bloque `RESUMEN` agrupado por `Patente + Vehículo` (sin filtrar por tarifa `$E`, evitando desfase si RRHH edita un día a hora doble) con `B=SUMIFS($I...)`, `C=IF(B>0,D/B,0)` y `D=SUMIFS($L...)`, indicadores destacados `TOTAL HORAS` / `TOTAL`, formatos `$ #,##0` / `#,##0.0`, estilos visuales, panel congelado e impresión horizontal.
  3. **Fix Relevo Máquina (`GestorOportunidades.vue`, commit `80fff64`):** Corrección en `confirmarRelevoMaquina` reemplazando `cargarDatosProyecto(targetId)` (inexistente) por `cargarDatosCotizacion()`.

## [Portal Web GSP y Backend API] - Versión 2.0.65 (DEV & PROD) - Blindaje Defensivo RBAC Anti-Descarte Silencioso y Seed Idempotente 15 Roles Canónicos (`REQ-1274` / `SUP-20261224-01` / `SPEC-106 §4`)
- **Ambiente:** `dev` y `prod` (`sch_leangsp` / `sch_leangsp_prod`, `lg-gsp-dev` / `lg-gsp-prod`, PM2 ID 10 / PM2 ID 13)
- **Fecha:** 2026-12-24
- **Requerimiento Backlog:** `REQ-1274` — Mejora defensiva derivada de `SUP-20261224-01` (Eduardo Aguirre `id_user = 66` / `GSP_BODEGA`):
  1. **Spec Maestra (`106_rbac_transversal_roles_operativos_spec.md` §2, §4):** Catálogo actualizado a 15 roles canónicos reales y contrato E2E de 5 eslabones.
  2. **Frontend (`MantenedorRoles.vue`, `RbacMatrixDialog.vue`, `EditUsuarioDialog.vue`):** Reemplazo de `.filter(Boolean)` silencioso por validación explícita con alerta y aborto de guardado ante códigos inexistentes en `tsec_roles`, más retención del modal ante error.
  3. **Backend (`ensureCanonicalRoles.js`, `20261224_seed_15_roles_canonicos_spec106.sql`, `index.js`, `usuarioModel.js`, `usuarioController.js`):** Seed idempotente de los 15 roles canónicos al arranque (case-insensitive sobre `'Admin'`, `id_empresa = 1`, sin esquema hardcodeado) y rechazo `HTTP 422` (`INVALID_ROLE_ID`) ante IDs de rol inexistentes en `updUsuarioRoles`.

## [Portal Web GSP y Backend API] - Versión 2.0.64 (DEV) - Fase 1 Integridad Reports/Correlativos + Fase 2 Multi-Viajes, Madrugada y Traslados Desacoplados RRHH (`REQ-1273` / `SUP-20261223-02` / `SPEC-088 §6.17–§6.18`, `SPEC-105 §14`)
- **Ambiente:** `dev` (SOLO DEV — rama `dev`, `sch_leangsp`, `lg-gsp-dev`, PM2 ID 10; PROD NO intervenido)
- **Fecha:** 2026-12-23
- **Requerimiento Backlog:** `REQ-1273` — Remediación estructural unificada de Fase 1 (`SUP-20261223-02`, OT `GSP-2612-00186` / `OT 35` / `OT 292`) y Fase 2 (Servicio 186 Somicervic: múltiples viajes/día, fechas desacopladas grúa vs. camión, traslados de madrugada `00:00–06:00 America/Santiago`, cero `FLT-*` en EDP):
  1. **Specs Maestras (`88_jornada_canonica_report_diario_spec.md` §6.17–§6.18, `105_reportes_contabilidad_horas_combustible_y_bodega_spec.md` §14):** Consolidación Spec-Driven de 5 eslabones E2E con extensión relacional 1:1 `tequ_log_desplazamiento_rrhh`.
  2. **BD DEV (`sch_leangsp`):** Datafix `OT 35` (`#305` anulado) y `OT 292` (renumeración `1..N`); script PROD preparado (`ejecucion/bd/20261223_prod_datafix_sup20261223_02.sql`, NO ejecutado); DDL `ejecucion/bd/20261223_dev_multi_viajes_rrhh_spec105.sql` creando `tequ_log_desplazamiento_rrhh` (298 filas backfill) y semilla `tpar_tarifa_operador` (`TRACTOCAMION / CAMA BAJA = 7000`).
  3. **Backend (`reportDiarioController.js`, `viajeModel.js`, `viajeController.js`, `viajeRoutes.js`, `controlVivoController.js`, `estadoPagoController.js`):** Helper compartido `reenumerarCronologicoProyectoEquipo`; bloqueo único en `regularizarReporteManual` por `(id_proyecto, COALESCE(id_equipo, 0), fecha_reporte::date)`; eliminación de inserts `FLT-*` en `tedp_reporte_avance` / `tits_jornada_detalle`; endpoints PMO multi-tramo con validación PIN FES (`Admin`/`GSP_APROB`/`controlflota@arriendosanpablo.cl`) y bloqueo Base64 (`HTTP 422`); expansión de fechas y `viajes_dia` en Control en Vivo; y Pass 1/Pass 2 independientes en `getPerspectivaContabilidad`.
  4. **Frontend (`ControlOperativoVivo.vue`, `ModalViajeTramoRrhh.vue`, `PerspectivaContabilidad.vue`):** Eliminación de fallbacks cross-fecha en `abrirVisorReportDirecto`, nuevo modal compartido `ModalViajeTramoRrhh.vue` (upload LG-Storage `modulo: 'reportes'`, madrugada/medianoche, PIN FES), chips `viajes_dia` en Control en Vivo, edición `VIA-*` y columna `P` `[MADRUGADA HH:MM-HH:MM]` en Excel Omar RRHH.

## [Portal Web GSP y Backend API] - Versión 2.0.63 (DEV & PROD) - Rebaja Autónoma sin OT Batch Multi-SKU (`REQ-1272` / `SPEC-017 §5`)
- **Ambiente:** `dev` y `prod`
- **Fecha:** 2026-12-22
- **Requerimiento Backlog:** `REQ-1272` — Ampliación del módulo `Rebaja sin OT` para permitir seleccionar e ingresar múltiples SKUs con sus cantidades en una lista/carrito dentro de la misma operación, generando un único folio correlativo `RSO-YYMM-XXXX` en transacción atómica:
  - **[Spec Maestra (`.agents/specs/17_wms_inventario_spec.md` §5)]**: Contrato batch `lineas[]` (`1..50` ítems) con retrocompatibilidad unitaria.
  - **[Backend (`inventarioController.js`, `inventarioModel.js`)]**: Validación de pares únicos `(id_producto, id_ubicacion)` en lote, bloqueo pesimista ordenado `FOR UPDATE OF s` sobre `tinv_stock` y registro atómico multi-asiento en `tinv_movimiento` bajo un único folio `RSO-YYMM-XXXX`.
  - **[Frontend (`DespachoConsumoView.vue`)]**: Carrito multi-SKU con `+ Agregar a la Lista`, tabla editable inline de cantidades, totalizador PMP del lote y envío batch en `Modal Rebaja Autónoma sin OT`.

## [Portal Web GSP y Backend API] - Versión 2.0.62 (DEV & PROD) - Relevo de Máquina + Operador en Terreno, Matriz PMO y Tarifa Diferenciada RRHH (`REQ-1271` / `SPEC-022 §14`, `SPEC-088`, `SPEC-105`)
- **Ambiente:** `dev` y `prod`
- **Fecha:** 2026-12-21
- **Requerimiento Backlog:** `REQ-1271` — Soporte integral de relevo físico de máquina + operador en faena (ej. `GSP-2612-00177` 50 TON Humberto Concha → 70 TON Héctor Rueda):
  1. **Principio Comercial Mandante (`SPEC-022 §14`):** En cobro al cliente (ITS ingresos / EDP / Facturación) manda siempre lo vendido en cotización (`50 TON`), sin alterar tarifas ni cantidades pactadas al cliente.
  2. **Backend (`asignacionRecursosController.js`, `asignacionRecursosRoutes.js`, `controlVivoController.js`, `itsController.js`, `proyectoModel.js`, `reportDiarioPdfService.js`):** Registro de relevo de máquina en `tpry_rel_equipo` (`id_rel_equipo_origen`, `motivo_asignacion`, `es_relevo_maquina`) manteniendo visibles ambas máquinas y operadores para Reportes, Control Vivo, Matriz PMO y RRHH, con tarifa diferenciada por máquina física real operada en relevos.
  3. **Frontend (`GestorOportunidades.vue`, `ControlOperativoVivo.vue`, `ModalVisorReport.vue`, `ModalITS.vue`):** Flujo UI de relevo máquina + operador, visibilidad dual en Matriz PMO / Control Vivo y selector de pareja máquina-operador en reportes.

## [Portal Web GSP y Backend API] - Versión 2.0.61 (DEV) - Prioridad Absoluta y Sincronización de `JORNADAS RESPALDADAS` (`dias_respaldados_override`) en 3 Modos PDF y Web (`REQ-1270` / `SPEC-038 §21`)
- **Ambiente:** `dev` (SOLO DEV — rama `dev`, `sch_leangsp`, `lg-gsp-dev`, PM2 ID 10)
- **Fecha:** 2026-12-21
- **Requerimiento Backlog:** `REQ-1270` — Corrección estructural de 4 niveles para que el override manual `JORNADAS RESPALDADAS` (`dias_respaldados_override`) prevalezca en Carátula Web, Motor SSOT, Guardado de Fechas/Ajustes y en los 3 modos del PDF Oficial (`RENTAL`, `NO_HORARIO`, `HORARIO`):
  1. **Backend (`estadoPagoController.js`):** Sincronización transaccional de `dias_liquidados` y `dias_arriendo_cobrados` (en EDPs sin reports) dentro de `actualizarFechasEdp` y `guardarAjustesTesoreria` (con recálculo `Auto` cuando `dias_respaldados_override = null`); prioridad de `dias_respaldados_override` en `construirEdpDataDinamicoParaBorrador` y `regenerarPdfSelladoDesdeCongelado`; y parseo seguro de `dias_liquidados` JSONB (`number` u objeto `{ total_dias }`).
  2. **Motor SSOT y Resumen (`motorValorizacionService.js`, `reportDiarioController.js`):** Prioridad de `dias_respaldados_override` sobre `periodo_rental.dias_cobrados` en `calcularLiquidacionProyecto`; selección y exposición de `dias_arriendo_cobrados` y `dias_liquidados` en `getResumenEDP`.
  3. **PDF Oficial (`edpPdfService.js`):** Paridad en los 3 bloques (`RENTAL`, `NO_HORARIO`, `HORARIO`) respetando `dias_respaldados_override` (incluido `0` explícito) y parseo seguro de `dias_liquidados`.
  4. **Frontend (`ModalCaratulaEDP.vue`):** Priorización de `dias_respaldados_override` en `rentalPeriodoInfo.diasCobrados` y sincronización en memoria tras `guardarFechasEdp`.
- **Especificación Técnica:**
  - **[Spec Maestra (`.agents/specs/38_liquidacion_edp_y_facturacion_spec.md` §21 `INV-EDP-29`)]**
  - **[Backend (`estadoPagoController.js`, `motorValorizacionService.js`, `reportDiarioController.js`, `edpPdfService.js`)]**
  - **[Frontend (`ModalCaratulaEDP.vue`)]**

## [Backend API] - Versión 2.0.60 (DEV) - Datos Bancarios Paramétricos por Empresa en Cotización PDF (`REQ-1269` / `SPEC-016 §27`)
- **Ambiente:** `dev` (SOLO DEV — rama `dev`, `sch_leangsp`, PM2 ID 10)
- **Fecha:** 2026-12-21
- **Requerimiento Backlog:** `REQ-1269` — Eliminación del bloque bancario hardcodeado de Arriendo San Pablo EIRL en `proyectoModel.generarCotizacionVersion`. Las cuentas corrientes ahora se parametrizan por empresa en `tpar_empresas.json_field.datos_bancarios` (Opción A, sin DDL) para las 4 empresas del holding (`7` Bestmaq, `8` Logística del Sur, `9` San Pablo, `11` Royal Rental), con renderizado dinámico de 1 columna (`colspan="2"` para Royal Rental Itaú `230812135`) o 2 columnas por fila, escape HTML, y fail-safe estricto (omite bloque si no hay cuentas, sin fallback a San Pablo).
- **Especificación Técnica:**
  - **[Spec Maestra (`.agents/specs/16_crm_gestor_oportunidades_spec.md` §27, §35.2)]**
  - **[BD DEV (`sch_leangsp`)]**: Seed idempotente `ejecucion/backend_remoto/src/database/20261221_req1269_tpar_empresas_datos_bancarios.sql` (merge `jsonb` sin pisar `puntos_contacto`).
  - **[Backend (`proyectoModel.js`, `empresasController.js`)]**: Renderizado dinámico `1..N` cuentas desde `tpar_empresas.json_field.datos_bancarios`, uso estricto de `p.id_empresa`, y merge defensivo de `json_field` en `PUT /api/empresas/:id`.

## [Portal Web GSP y Backend API] - Versión 2.0.60 (Frontend) / `2.0.59` (Backend) (DEV & PROD) - Desacople Total de Liquidación RRHH y Edición de Operador/Rigger con PIN FES (`REQ-1268` / `SPEC-088 INV-14`)
- **Ambiente:** `dev` y `prod`
- **Fecha:** 2026-12-19
- **Requerimiento Backlog:** `REQ-1268` — Corrección estructural del incidente reportado por Yiara Mendoza (`REP-GSP-2612-00119-D3`):
  1. Unificación del estado concluido del ITS únicamente en `('CONCLUIDO', 'APROBADO', 'RECIBIDO_CONTABILIDAD')`, eliminando falsos bloqueos `409 INMUTABILIDAD_COSTOS_ITS` cuando el ITS está en `EN_REVISION_OPERACIONES` o `EN_REVISION_CONTABILIDAD`.
  2. Habilitación permanente de edición interna RRHH (`liquidacion_personal_dia`: viáticos, horas faena/flete a pagar, valor hora) y corrección de `id_user_operador` / `id_user_rigger` con PIN FES para perfiles autorizados (`Admin` y `GSP_APROB` + `controlflota@arriendosanpablo.cl`; excluido `GSP_PROG`), aun cuando exista EDP emitido o ITS concluido por Contabilidad, sin alterar montos/horas comerciales del EDP ni reenviar correos/WhatsApp al cliente.
  3. Sincronización condicional al ITS: si el ITS no está concluido por Contabilidad, actualiza `tits_costo_operacional` (incluyendo cambio in-place de `id_personal`/`nombre_personal` ante cambio de operador/rigger); si ya está concluido por Contabilidad, guarda únicamente en `tedp_reporte_avance` manteniendo sellado el ITS.
- **Especificación Técnica:**
  - **[Spec Maestra (`.agents/specs/88_jornada_canonica_report_diario_spec.md` §6.2 `INV-14`, §6.15)]**
  - **[Backend (`reportDiarioController.js`, `estadoPagoController.js`)]**: `validarReportDiario` (`SOLO_LIQUIDACION_RRHH` + RBAC `tsec_user_roles`), `sincronizarLiquidacionReportEnIts` y `COALESCE` seguro de `operador_nombre`/`rigger_nombre` en `getPerspectivaContabilidad`.
  - **[Frontend (`ModalVisorReport.vue`)]**: `esAutorizadoRrhhFes` (`Admin` / `GSP_APROB`), `puedeEditarRrhh`, `puedeEditarTripulacionRrhh`, selectores de operador/rigger en modo solo RRHH, detección en `esLiquidacionPersonalModificada` y textos claros para ITS abierto vs. concluido.

## [Portal Web GSP y Backend API] - Versión 2.0.59 (Frontend) / `2.0.58` (Backend) (DEV & PROD) - Corrección Estructural RBAC Paso 2 ITS, SoD y Fail-Closed (`REQ-1267` / `SPEC-046 §17`)
- **Ambiente:** `dev` y `prod`
- **Fecha:** 2026-12-18
- **Requerimiento Backlog:** `REQ-1267` — Corrección estructural del incidente de roles en Paso 2 de ITS (`V°B° Jefatura de Operaciones`): retiro de `GSP_PROG (31)` de Paso 2 (compartido con secretarias), asignación de `GSP_APROB (32)` a Yiara Mendoza (`id_user = 65`) en DEV y PROD, exclusión explícita de `SECRETARIA (38)` salvo `ADMIN (1)`, regla de Segregación de Funciones (`SoD`) `firmante_paso_2 !== firmante_paso_1` salvo `ADMIN`, validación JWT en `getFlujoITS` y `firmarFesITS`, y cierre `fail-closed` en `ModalITS.vue`.
- **Especificación Técnica:**
  - **[Spec Maestra (`.agents/specs/46_informe_termino_servicio_its_spec.md` §17)]**
  - **[BD DEV & PROD (`sch_leangsp`, `sch_leangsp_prod`)]**: Asignación `id_rol = 32` (`GSP_APROB`) a `id_user = 65` en `tsec_user_roles`.
  - **[Backend (`itsController.js`)]**: `evaluarPermisoFirmaPasoITS`, `getFlujoITS` y `firmarFesITS`.
  - **[Frontend (`ModalITS.vue`)]**: `puedeFirmarPasoActual`, `cargarFlujo` y renderizado de `motivo_bloqueo_firma`.

## [Portal Web GSP y Backend API] - Versión 2.0.58 (Frontend) / `2.0.57` (Backend) (DEV & PROD Light) - Estabilización Multi-Ciclo ITS, Visor PDF por Ciclo y Candado Anti-Vaciado (`REQ-1266` / `SPEC-046 §16.2`)
- **Ambiente:** `dev` (`HEAD`) y `prod` (build aislado sobre `8f405e8` sin `REQ-1265`)
- **Fecha:** 2026-12-18
- **Requerimiento Backlog:** `REQ-1266` — Corrección estructural de 4 bugs ITS: (B1) propagación de `req.query` (`id_its`) en `getPreviewPdf` para mostrar el PDF exacto del ciclo seleccionado, (B2) eliminación de apertura automática de `-002` al concluir Paso 3 FES, (B3) eliminación de aliasing `jornadas = jorRes.rows` y exclusión de `id_reporte_avance` de ciclos cerrados en `getITS`, y (B4) candado anti-vaciado en `ModalITS.vue` (`itsCargadoOk`) y `itsController.guardarITS` (`HTTP 409 GUARDADO_VACIO_BLOQUEADO`), más datafix transversal en `sch_leangsp_prod`.
- **Especificación Técnica:**
  - **[Spec Maestra (`.agents/specs/46_informe_termino_servicio_its_spec.md` §16.1-16.2)]**
  - **[Backend (`itsController.js`)]**: `getPreviewPdf`, `firmarFesITS`, `getITS` y `guardarITS`.
  - **[Frontend (`ModalITS.vue`)]**: Guard `itsCargadoOk` en `cargarITS`, `guardar`, botones de cabecera y `abrirPrevisualizacionPdf`.
  - **[BD PROD (`sch_leangsp_prod`)]**: Respaldo `bak_20261218_*`, eliminación de 16 `-002` espurios y fila duplicada `6079` en `id_its=94`, y restauración de cabecera + 11 jornadas (`$5.950.000`) en `LDS-2612-00010` (`id_its=77`).

## [Portal Web GSP y Backend API] - Versión 2.0.57 (Frontend) / `2.0.56` (Backend) (DEV) - Rebaja Autónoma sin OT en Bodega (`REQ-1265` / `SPEC-017 §5`)
- **Ambiente:** `dev` (SOLO DEV — rama `dev`)
- **Fecha:** 2026-12-18
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev`, `/home/nodeadmin/proyectos/lean-services-gsp` (PM2 ID 10) y esquema PostgreSQL `sch_leangsp`
- **Requerimiento Backlog:** `REQ-1265` — Implementación E2E de la tercera pestaña `Rebaja sin OT` en Despacho WMS para rebajar insumos de limpieza, insumos generales y EPPs transitorios con autorización por correo, respaldo documental opcional en `LG-Storage`, RBAC estricto (`GSP_BODEGA`, `ADMIN`, `ADMINISTRADOR`) y trazabilidad completa en Kardex sin contaminar mermas ni OTs de Taller.
- **Especificación Técnica:**
  - **[Spec Maestra (`.agents/specs/17_wms_inventario_spec.md` §5)]**: Contrato E2E de 5 eslabones para `SALIDA_AUTONOMA` / `REBAJA_SIN_OT`.
  - **[BD DEV (`ejecucion/bd/20261218_req1265_rebaja_sin_ot_bodega_dev.sql`)]**: Ampliación de `tinv_movimiento` (`categoria_consumo`, `receptor_area_persona`, `autorizado_por_nombre`, `autorizado_por_correo`, `fecha_autorizacion`, `id_doc_autorizacion` FK a `tfmg_file`), `CHECK` con `SALIDA_AUTONOMA` y secuencia `seq_tinv_rebaja_sin_ot_folio`.
  - **[Backend (`inventarioRoutes.js`, `inventarioController.js`, `inventarioModel.js`)]**: Rutas `GET`/`POST /api/inventario/rebajas-sin-ot` con `verifyToken` + `verificarUsuarioJwtRequest` (RBAC `GSP_BODEGA`, `ADMIN`, `ADMINISTRADOR`), rechazo `HTTP 422` ante Base64 o datos faltantes, bloqueo pesimista `FOR UPDATE OF s` sobre stock `LIBRE`, folio `RSO-YYMM-XXXX` y exposición en `getKardexMovimientos`.
  - **[Frontend (`DespachoConsumoView.vue`, `ProductosView.vue`)]**: Pestaña dedicada `Rebaja sin OT`, modal con carga opcional a `POST /v1/storage/upload` (`modulo = 'general'`), bitácora filtrable con `Ver Respaldo` (`/api/archivo/ver/:id_doc_autorizacion`) y renderizado enriquecido en Kardex por producto.

## [Portal Web GSP] - Versión 2.0.56 (Frontend) (DEV) - Dashboard Ejecutivo: Popovers Teleport en los 6 KPIs sin solapamiento (`SPEC-138`)
- **Ambiente:** `dev` (SOLO DEV — rama `dev`)
- **Fecha:** 2026-12-17
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev`
- **Requerimiento Backlog:** `REQ-1264` — Corrección de stacking context (`<Teleport to="body">` con `z-[9999]`) y `shrink-0` en íconos `Info` para los 6 KPIs superiores de `Dashboard.vue`, evitando solapamiento bajo tarjetas adyacentes con `hover:brightness-110`.

## [Portal Web GSP] - Versión 2.0.55 (Frontend) (DEV) - Dashboard Ejecutivo: Tooltips Visuales con Definición y Fórmula en los 6 KPIs (`SPEC-138`)
- **Ambiente:** `dev` (SOLO DEV — rama `dev`)
- **Fecha:** 2026-12-17
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev`
- **Requerimiento Backlog:** `REQ-1263` — Incorporación de popovers UI visuales (`Info` + glass dark card) en los 6 KPIs superiores de `Dashboard.vue`, reemplazando los tooltips nativos planos y explicando qué representa cada indicador y su fórmula exacta.

## [Portal Web GSP] - Versión 2.0.54 (Frontend) (DEV) - Dashboard Ejecutivo: KPI 3 "Devengado sin Facturar", Desglose EDP y Tooltips de Fórmula (`SPEC-138`)
- **Ambiente:** `dev` (SOLO DEV — rama `dev`)
- **Fecha:** 2026-12-17
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev`
- **Requerimiento Backlog:** `REQ-1262` — Corrección semántica y comercial en KPI 3 del Dashboard Ejecutivo: renombrado a `3. Devengado sin Facturar`, reemplazo de referencias internas al ITS por `Sin EDP` vs `En EDP` (prefactura) usando `monto_edp_neto`, y tooltips explicativos con definición y fórmula exacta.
- **Especificación Técnica:**
  - **[Spec Maestra (`.agents/specs/138_dashboard_ejecutivo_comercial_y_rentabilidad_flota_spec.md`)]**: Definición formal de KPI 3 (`Devengado sin Facturar`: `MAX(0, Devengado - Facturado)` con desglose `Sin EDP` / `En EDP`).
  - **[Frontend (`Dashboard.vue`)]**: Actualización de `kpisPulso` (`devengadoSinFacturar`, `sinEdp`, `enEdpSinFacturar`, `devengadoSinFacturarPct`) y tooltips en tarjeta y sub-indicadores.

## [Portal Web GSP y Backend API] - Versión 2.0.53 (Frontend) / `2.0.55` (Backend) (DEV) - Hoja 2 Resumen Diario en PDF EDP, Saneamiento Sesión Yiara Mendoza y Mensajes Claros de Expiración (`REQ-1261`)
- **Ambiente:** `dev` (SOLO DEV — rama `dev`)
- **Fecha:** 2026-12-17
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev`, `/home/nodeadmin/proyectos/lean-services-gsp` (PM2 ID 10) y esquema PostgreSQL `sch_leangsp`
- **Requerimiento Backlog:** `REQ-1261` — Reincorporación de Hoja 2 (Resumen Diario de Reports Firmados mostrando exclusivamente `Horas Firmadas`, sin sobretiempo ni montos diarios) únicamente en el PDF oficial del EDP; corrección de selección de usuario ante colisiones en login/Google SSO manteniendo vigencia `24h`; y estandarización de respuestas/alertas claras ante expiración de sesión.
- **Especificación Técnica:**
  - **[Spec Maestra (`.agents/specs/38_liquidacion_edp_y_facturacion_spec.md` §20)]**: Contrato de Hoja 2 exclusivo PDF y regla `Valor Fijo`.
  - **[Backend (`edpPdfService.js`, `authModel.js`, `authController.js`, `authMiddleware.js`, `estadoPagoController.js`)]**: Tabla `RESUMEN DIARIO DE REPORTS FIRMADOS` como Página 2 desacoplada de `omitirAnexoResumenHtml`; filtro `activo = true` y orden `flag_proc_enrol ASC, id_user ASC`; `expiresAt` (`24h`) en login; `401` real en `generarPdfEdp` borrador expirado y mensajes sin jerga técnica.
  - **[Frontend (`authSession.js`, `useAuth.js`, `api.js`, `ModalCaratulaEDP.vue`, `ModalITS.vue`)]**: Validación `gsp_token_exp_${env}` sobre tokens AES cifrados, interceptor `401` ampliado sin alertas técnicas concurrentes y textos amigables en apertura de PDFs y modales.
  - **[BD DEV (`sch_leangsp.tsec_users`)]**: Desactivación de registro colisionado `id_user = 104` dejando a `id_user = 65` (Yiara Mendoza) como única titular activa de `controlflota@arriendosanpablo.cl` (confirmado también en solo lectura sobre PROD).

## [Portal Web GSP y Backend API] - Versión `2.0.52` (Frontend) / `2.0.54` (Backend) (DEV) - Selector Flota en Costos ITS, Detalle Homologado + COPEC, Segmentación Operador Flete/Report, Firma Paso 2 Control de Gestión y Paridad Revisión Ejecutiva (`REQ-1260`)
- **Ambiente:** `dev` (SOLO DEV — rama `dev`)
- **Fecha:** 2026-12-17
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev`, `/home/nodeadmin/proyectos/lean-services-gsp` (PM2 ID 10) y esquema PostgreSQL `sch_leangsp`
- **Requerimiento Backlog:** `REQ-1260` — Implementación de los 5 acuerdos operativos ITS de la reunión 16-Dic-2026: (1) selector `PATENTE` priorizando equipos OT + flota completa `tequ_equipo`, (2) campos COPEC/comprobantes intactos + `Detalle / Observación` editable e impreso en PDF, (3) segmentación de `Costo Valor Hora Operador` en 2 líneas del período (`Flete / Traslado` vs. `Horas Report`), (4) habilitación de firma/devolución Paso 2 (`EN_REVISION_OPERACIONES`) para `GSP_PROG` (`id_rol = 31` / Yiara Mendoza) + limpieza de pasos previos rechazados, y (5) corrección de `Total Venta Neta` (`total_ingresos_facturables`) y `Margen Bruto` (`margen_porcentaje`) en `Revisión Ejecutiva`.
- **Especificación Técnica:**
  - **[Spec Maestra (`.agents/specs/46_informe_termino_servicio_its_spec.md` §17)]** + Minuta `2026-12-16`.
  - **[Backend (`itsController.js`, `reportDiarioController.js`, `itsPdfService.js`)]**: Catálogo `flota_equipos` en `getITS`; `construirPropuestaPersonalSegmentada` (2 líneas por período `FLETE` / `REPORT`); alineación `reportDiarioController`; `id_rol IN (1, 10, 31, 32)` en `getFlujoITS` y `firmarFesITS` Paso 2 + reset de pasos rechazados previos al aprobar Paso 1; impresión PDF de `concepto_detalle`, `numero_oc` y tramo operador.
  - **[Frontend (`ModalITS.vue`)]**: Corrección `total_ingresos_facturables` / `margen_porcentaje`, `<optgroup>` OT + Flota en costos, inputs editables `concepto_detalle`, selector de tramo + botón `↻ Re-proponer Flete + Report` y `syncActiveEnvSession()`.

## [Portal Web GSP y Backend API] - Versión `2.0.51` (Frontend) / `2.0.53` (Backend) (DEV) - Gobernanza "Cero Cierres Autónomos", Multi-Ciclo ITS (`PARCIAL`/`MENSUAL`/`DEFINITIVO`), Recálculo Incremental y Paso a Biblioteca desde Kanban (`REQ-1256`)
- **Ambiente:** `dev` (SOLO DEV — rama `dev`)
- **Fecha:** 2026-12-17
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev`, `/home/nodeadmin/proyectos/lean-services-gsp` (PM2 ID 10) y esquema PostgreSQL `sch_leangsp`
- **Requerimiento Backlog:** `REQ-1256` — Eliminación total de cierres autónomos desde ITS y Facturación/EDP (Opción B); centralización exclusiva de cierre operativo (`5 -> 6`), paso a Biblioteca REF desde última columna del Kanban (`6/7 -> archivado_biblioteca = true`) y reapertura (`6/Biblioteca -> 5`) en Control de Gestión (Yiara) y `ADMIN` (Opción A); soporte multi-ciclo ITS (`PARCIAL`, `MENSUAL`, `DEFINITIVO`) con rango de fechas y botón `🔄 Recalcular / Incorporar Reports` en borradores; y `candadoCostosIts` granular por jornada/ITS vinculado (sin tocar PWA).
- **Especificación Técnica:**
  - **[Specs Maestras (`.agents/specs/46_informe_termino_servicio_its_spec.md` §16, `88_jornada_canonica_report_diario_spec.md` §6.15, `38_liquidacion_edp_y_facturacion_spec.md` §19, `20_torre_de_control_spec.md` §7.2-7.3)]** + Minuta oficial `2026-12-17`.
  - **[BD DEV (`ejecucion/backend_remoto/src/database/20261217_req1256_gobernanza_cierres_multi_its_dev.sql`)]**: Columnas `modalidad_cierre`, `ciclo_correlativo`, `periodo_inicio`, `periodo_fin`, `es_consolidado_mensual` e índice `idx_tits_informe_proy_ciclo`.
  - **[Backend (`itsController.js`, `itsRoutes.js`, `reportDiarioController.js`, `estadoPagoController.js`, `proyectosController.js`, `proyectoModel.js`, `viajeModel.js`, `viajeController.js`, `controlVivoController.js`, `comprasModel.js`, `refBibliotecaService.js`, `slaAuditorService.js`, `itsPdfService.js`)]**: Cero cierres autónomos en `firmarFesITS`, `firmarPasoEdp`, `guardarSoporteDocumentalEDP`, `actualizarEstadoEdp` y `cerrarFacturacion`; apertura automática/asistida de ciclo `-002/-003` y recálculo incremental `POST /recalcular`; `candadoCostosIts` granular por `tits_jornada_detalle.id_reporte_avance`; RBAC estricto Yiara/Admin en cierre operativo y reapertura permitida con ITS `CONCLUIDO`.
  - **[Frontend (`ModalITS.vue`, `GestorOportunidades.vue`, `Torre.vue`)]**: Tira de ciclos ITS, modalidad + fechas + botón `🔄 Recalcular / Incorporar Reports`, botón verde exclusivo Yiara/Admin, botón `📚 Pasar a Biblioteca` en última columna del Kanban y ficha OT, y retiro de cierres visuales por `estado_its === 'CONCLUIDO'`.

## [Portal Web GSP y Backend API] - Versión 2.0.50 (Frontend) / `2.0.52` (Backend) (DEV) - Inmutabilidad Atómica de PDFs y Detalle de Estados de Pago (EDP) Firmados con FES (`SPEC-038 §19 INV-EDP-28`)
- **Ambiente:** `dev` (SOLO DEV — rama `dev`)
- **Fecha:** 2026-12-17
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev`, `/home/nodeadmin/proyectos/lean-services-gsp` (PM2 ID 10) y esquema PostgreSQL `sch_leangsp`
- **Requerimiento Backlog:** `REQ-1259` — Congelamiento atómico de líneas (`tedp_estado_pago_detalle`), snapshot (`snapshot_conciliacion_json` sin Base64) y PDF oficial sellado en `LG-Storage` (`id_doc_pdf_edp`) al firmar Hito 1 FES; lectura inmutable post-firma; regeneración sellada en Hito 2 FES / DTE / reversa contable; y bloqueo estricto de mutaciones post-Hito 1.
- **Especificación Técnica:**
  - **[Spec Maestra (`.agents/specs/38_liquidacion_edp_y_facturacion_spec.md` `v3.11.0`, `§19 / INV-EDP-28`)]**: Alineación de `INV-EDP-02.2`, `§2.2`, `§5` y contrato E2E de 5 eslabones.
  - **[Backend (`estadoPagoController.js`, `motorValorizacionService.js`, `itsController.js`)]**: `congelarYSellarHito1` + `guardarPdfEdpEnStorage` (`LG-Storage` `modulo = 'reportes'`, `tfmg_file` `EDP_OFICIAL`); `servirPdfInmutableDesdeStorage` y `reconstruirEdpDataDesdeCongelado` en `generarPdfEdp` (con lazy seal histórico sin invocar `crm_v1`); bloqueo `409 EDP_FIRMADO_INMUTABLE` en mutadores y re-firma Hito 1; regeneración sellada en Hito 2, DTE post-Hito 2 y `QUITAR_APROBACION_CONTA`; limpieza de `snapshot_conciliacion_json` en `DEVOLVER` / `A_BORRADOR` / `reversarITS`; y lectura congelada en `calcularLiquidacionProyecto`.
  - **[Frontend (`ModalCaratulaEDP.vue`, `Documentos.vue`)]**: Bloqueo visual de edición de líneas, fechas, observaciones, `config-dossier`, `excluirAnexosDossier` y re-firma Hito 1 cuando `edpVisadoHito1 === true`, y vinculación de `id_doc_pdf_edp` en Biblioteca Documental.

## [Portal Web GSP, PWA y Backend API] - Versión `2.0.49` (Frontend) / `2.0.16` (PWA) / `2.0.51` (Backend) (DEV) - Remediación Arquitectónica SSOT E2E de Modalidades de Cobro, Fallbacks `||` sobre `0`, Clasificador Comercial y Cuadratura ITS/EDP/BI (`SPEC-016`, `SPEC-038`, `SPEC-046`, `SPEC-088`, `SPEC-105`)
- **Ambiente:** `dev` (SOLO DEV — rama `dev`)
- **Fecha:** 2026-12-17
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev`, `/home/nodeadmin/proyectos/lean-services-gsp` (PM2 ID 10) y esquema PostgreSQL `sch_leangsp`
- **Requerimiento Backlog:** `REQ-1258` — Remediación SSOT E2E de clasificación comercial (`VALOR_FIJO`, `VALOR_FIJO_DIARIO`, `VALOR_FIJO_MENSUAL`, `HORA_EFECTIVA`, `HRS_DIA_MIN`, `HRS_MES_MIN`, `TRASLADO_*`), erradicación de fallbacks `||` sobre `0`, eliminación de `/ 2` en `Solo Traslado` y `/ 9` en Contabilidad, contrato canónico `resumen_operativo_edp` y cuadratura Web = BD = PDF.
- **Especificación Técnica:**
  - **[Specs Maestras (`.agents/specs/16`, `38`, `46`, `88`, `105`)]**: Consolidación de taxonomía cerrada de 10 códigos `unidadCanon` (`<= 20` chars), contrato `resumen_operativo_edp`, regla Hoja 2 de horas firmadas en modalidades no horarias y resguardo `CHECK` en `tits_jornada_detalle`.
  - **[Backend (`lineaCobroUnico.js`, `clasificadorLineasComercialesService.js`, `motorValorizacionService.js`, `reportDiarioController.js`, `reportDiarioPdfService.js`, `proyectoModel.js`, `controlVivoController.js`, `estadoPagoController.js`, `edpPdfService.js`, `itsController.js`, `itsPdfService.js`, `dashboardEjecutivoController.js`)]**: Clasificación SSOT sin colapsar `Valor Fijo Diario` / `Mensual` / `Hora Efectiva`; preservación de `0` con `parseNumStrict`/`??`; `_despacharCopiaMandante` actualizado; `getResumenEDP` y `generarPdfEdp` emitiendo `resumen_operativo_edp`; `itsController` con resguardo `CHECK` vía `jornadas_meta` y `100%` en `Solo Traslado`; Contabilidad sin `valUnit / 9` manteniendo intacto RRHH (`horas_faena_pagar ?? horas_operadas`); y Dashboard BI alineado.
  - **[Frontend & PWA (`ModalVisorReport.vue`, `ReportDiarioIzaje.vue`, `viajeOfflineSync.js`, `ModalCaratulaEDP.vue`, `ModalITS.vue`, `GestorOportunidades.vue`, `Torre.vue`)]**: Habilitación de `Hora Efectiva`, retiro de `'Diario'` ambiguo, candado preventivo `SPEC-129`, simetría borrador vs guardado en ITS, consumo de `resumen_operativo_edp` en Carátula Web y preservación de `0` en sincronización offline y validación PMO.

## [Portal Web GSP y Backend API] - Versión 2.0.48 (Frontend) / `2.0.50` (Backend) (DEV) - Fix Pre-Producción: Sesión JWT/Blob en Dashboard BI, Nombres de Operadores en Regularización Manual y Selector de Flota en Visor Report (`SPEC-138 §5`, `SPEC-088 §6.14`)
- **Ambiente:** `dev` (SOLO DEV — rama `dev`)
- **Fecha:** 2026-12-14
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev`, `/home/nodeadmin/proyectos/lean-services-gsp` (PM2 ID 10) y esquema PostgreSQL `sch_leangsp`
- **Requerimiento Backlog:** `REQ-1255` — Corrección estructural de 3 defectos pre-producción en `dev`: expiración de sesión sin redirección al exportar BI Data Warehouse (`.xlsx`), operadores desplegados por ID (`Usuario #62`, `Usuario #9`) en modal `Regularizar Reporte Diario Físico`, y selector `Grúa Móvil / Patente` vacío en modo edición de `ModalVisorReport.vue`.
- **Especificación Técnica:**
  - **[Specs Maestras (`.agents/specs/138_dashboard_ejecutivo_comercial_y_rentabilidad_flota_spec.md` §5, `.agents/specs/88_jornada_canonica_report_diario_spec.md` §6.14)]**: Contratos E2E de autenticación Dashboard BI + errores `Blob`, resolución nominal de tripulación en regularización y edición de equipo en Report Diario.
  - **[Backend (`dashboardEjecutivoRoutes.js`, `authMiddleware.js`, `reportDiarioController.js`)]**: Middleware `verifyToken` en `/ejecutivo` y `/equipo/:id_equipo/costo-fijo`; respuesta `401` con códigos canónicos (`TOKEN_FALTANTE`, `TOKEN_NO_DESCIFRABLE`, `TOKEN_EXPIRADO`, `TOKEN_FIRMA_INVALIDA`); concatenación segura de nombres SQL ante `apellido_pat NULL`; y exposición de `equipo_patente`/`equipo_modelo` en `reportActualizado` de `validarReportDiario`.
  - **[Frontend (`api.js`, `Dashboard.vue`, `Login.vue`, `GestorOportunidades.vue`, `ModalVisorReport.vue`)]**: Interceptor `async` para parsear errores JSON dentro de `Blob` y redirigir a `/login?expired=1`; manejo limpio en `Dashboard.vue` y aviso en `Login.vue`; resolución nominal en cascada (`resumen` + `usuarios` + `usuariosCatalogoTodos` + `reportsProyecto`) en `tripulacionAsignada` y `listaOperadoresParaRegularizar`; y corrección `/tequ-equipos` + `flotaEquiposOpciones` + `equipoMostrado` + `restablecerAjustes` en `ModalVisorReport.vue`.

## [Portal Web GSP y Backend API] - Versión 2.0.47 (Frontend) / `2.0.49` (Backend) (DEV) - Ampliación Edición Completa en EDP, Totalizadores KPI desde Líneas Cobradas y Blindaje Anti-Reversión (`SPEC-038 §17 INV-EDP-26`)
- **Ambiente:** `dev` (SOLO DEV — rama `dev`)
- **Fecha:** 2026-12-14
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev`, `/home/nodeadmin/proyectos/lean-services-gsp` (PM2 ID 10) y esquema PostgreSQL `sch_leangsp`
- **Requerimiento Backlog:** `REQ-1254` — Habilitación de edición completa en Estados de Pago (incluyendo `Subtotal Neto` manual, override/recálculo de KPI `Horas Facturables` desde líneas cobradas sin sobretiempo rígido y protección contra reversiones al guardar fechas/observaciones).
- **Especificación Técnica:**
  - **[Spec Maestra (`.agents/specs/38_liquidacion_edp_y_facturacion_spec.md` §17 `INV-EDP-26`)]**: Contrato E2E de 5 eslabones para edición libre integral y totalizadores reactivos Web/PDF.
  - **[BD DEV (`ejecucion/bd/20261214_req1254_ampliacion_edicion_completa_edp_dev.sql`)]**: Columnas `horas_facturables_override`, `horas_sobretiempo_override`, `monto_sobretiempo_override` en `tedp_estado_pago` y `subtotal_manual` en `tedp_estado_pago_detalle` (`sch_leangsp`).
  - **[Backend (`motorValorizacionService.js`, `estadoPagoController.js`, `reportDiarioController.js`, `edpPdfService.js`)]**: Soporte completo de `subtotal_manual`, recálculo uniforme `cantidad × valorUnitario` en edición manual sin exclusiones por nombre de unidad, actualización de `resumen_financiero.horas_facturables_totales` y KPIs del PDF Oficial desde líneas cobradas/overrides.
  - **[Frontend (`ModalCaratulaEDP.vue`)]**: Edición directa de las 6 columnas (incl. `Subtotal Neto ($)` con botón `↺`), inputs `Horas Facturables` / `Hrs Sobretiempo` en barra de parámetros, tarjetas KPI reactivas en vivo y blindaje anti-reversión en `watch(props.edpData)`, `guardarFechasEdp` y `guardarObservacionesEdp`.

## [Portal Web GSP y Backend API] - Versión 2.0.46 (Frontend) / `2.0.48` (Backend) (DEV) - Remediación de Observaciones QA en DEV (`DEV-04`, `DEV-08`, `DEV-10`, `DEV-12`, `DEV-17`, Contabilidad, Comercial y PMO)
- **Ambiente:** `dev` (SOLO DEV — rama `dev`)
- **Fecha:** 2026-12-14
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev`, `/home/nodeadmin/proyectos/lean-services-gsp` (PM2 ID 10) y esquema PostgreSQL `sch_leangsp`
- **Requerimiento Backlog:** `REQ-1253` — Corrección integral de hallazgos reportados en pruebas de usuario en DEV sobre Reports Valor Fijo, PDFs de cliente, Reversa FES, Filtros de Fecha, Maniobras Comercial, Contabilidad y Matriz PMO.
- **Especificación Técnica:**
  - **[Specs Maestras (`.agents/specs/16`, `38`, `46`, `88`, `105`, `138`)]**: Actualización contractual de reglas de report manual sin operador, exclusión de medidores internos en PDFs de cliente, firma FES en reversa, filtros de fecha independientes, maniobras comerciales, vendedor en contabilidad, cambio de empresa en cotización y buscadores PMO.
  - **[BD DEV (`ejecucion/bd/20261214_bloque_a_dev04_report_manual_operador_nullable_dev.sql`)]**: `ALTER TABLE tedp_reporte_avance ALTER COLUMN id_user_operador DROP NOT NULL` en `sch_leangsp`.
  - **[Backend (`reportDiarioController.js`, `reportDiarioPdfService.js`, `edpPdfService.js`, `itsController.js`, `estadoPagoController.js`, `dashboardEjecutivoController.js`, `proyectosController.js`, `proyectoModel.js`)]**: Soporte `SIN_OPERADOR` / operador opcional en reports manuales y Valor Fijo, supresión de horómetros/odómetros en PDFs de cliente (Report y EDP), normalización/validación PIN FES en reversa ITS/EDP, filtros de fecha autónomos, exposición de Vendedor en Contabilidad, persistencia de maniobras comerciales y cambio de empresa en cotización.
  - **[Frontend (`ModalVisorReport.vue`, `ModalITS.vue`, `ModalCaratulaEDP.vue`, `PerspectivaContabilidad.vue`, `MatrizSeguimientoComercial.vue`, `GestorOportunidades.vue`, `Dashboard.vue`, `ControlOperativoVivo.vue`, `Torre.vue`)]**: Integración visual y funcional de todas las correcciones anteriores en consola web DEV.

## [Portal Web GSP y Backend API] - Versión 2.0.45 (Frontend) / `2.0.47` (Backend) (DEV) - `[COM-01]` Persistencia y Blindaje Anti-Reversión al Re-cotizar (`V1 -> V2`) (`SPEC-016 §19.3`)
- **Ambiente:** `dev` (SOLO DEV — rama `dev`)
- **Fecha:** 2026-12-14
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev`, `/home/nodeadmin/proyectos/lean-services-gsp` (PM2 ID 10) y esquema PostgreSQL `sch_leangsp`
- **Requerimiento Backlog:** `REQ-1252` (`[COM-01]`) — Corrección estructural de persistencia al generar y enviar nuevas versiones de cotización (`V2` en PDF pero `V1` en Estructurador/BD) y protección contra sobreescritura cruzada.
- **Especificación Técnica:**
  - **[Spec Maestra (`.agents/specs/16_crm_gestor_oportunidades_spec.md` §19.3.4)]**: Contrato E2E de 5 eslabones del invariante anti-reversión al re-cotizar.
  - **[Backend (`proyectoModel.js`, `proyectosController.js`)]**: Sincronización completa de `lineas_operativas_vigentes`, `lineas_servicio`, `snapshot_comercial.lines`, `es_valor_fijo` (simétrico `true/false`), `pisoMinimo` y `version_cotizacion_vigente_operaciones` al promover `ENVIADA_VIGENTE` en cualquier estado (`1..8`); bloqueo de salto directo `estadoDB <= 2 -> estado >= 4`; protección de `ENVIADA_VIGENTE.lineas_snapshot` ante guardados en `estadoActual >= 4` sin nuevo envío; y reinicio de `ejecucion_v1.subtab_activa = 'validacion'` en `reversarACotizacion`.
  - **[Frontend (`GestorOportunidades.vue`)]**: Corrección de desempaquetado `res.data?.proyecto || res.data` en `onEmailSent` con rehidratación inmediata de `lines.value` y `snapshotComercial.value`; reconciliación en `cargarDatosCotizacion` contra `ENVIADA_VIGENTE.lineas_snapshot`; y preservación de `version_cotizacion_vigente_operaciones` e `historial_reversos_verificacion` en `buildPayload`.

## [Portal Web GSP y Backend API] - Versión `2.0.44` (Frontend) / `2.0.46` (Backend) (DEV) - Fix Mantenimiento 2: Certificados de Operatividad y Mantenimiento (`TAL-03` / `DEV-20`) (`SPEC-67 §19`)
- **Ambiente:** `dev` (SOLO DEV — rama `dev`)
- **Fecha:** 2026-12-12
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev`, `/home/nodeadmin/proyectos/lean-services-gsp` (PM2 ID 10) y esquema PostgreSQL `sch_leangsp`
- **Requerimiento Backlog:** `REQ-1250` (`TAL-03` / `DEV-20`) — Remediación estructural del error `401` ("Token JWT válido requerido para emitir constancias.") al emitir constancias en DEV.
- **Especificación Técnica:**
  - **[Spec Maestra (`.agents/specs/67_mantenimiento_enterprise_spec.md` §19.4 & §19.5)]**: Contrato de verificación JWT estricta (`_jwtVerified`), códigos diagnósticos `401` y aislamiento de sesión por ambiente.
  - **[Backend (`authMiddleware.js`, `mantenimientoRoutes.js`, `mantenimientoController.js`, `certificadoOperatividadPdfService.js`)]**: Endurecimiento de `verificarUsuarioJwtRequest` (sin aceptar `jwt.decode` ni `x-user-id` de `authOrFallback`), compatibilidad Node 14/16 sin `?.`/`??`, códigos `TOKEN_FALTANTE` / `TOKEN_NO_DESCIFRABLE` / `TOKEN_EXPIRADO` / `TOKEN_FIRMA_INVALIDA` / `USUARIO_INACTIVO` / `USUARIO_NO_EXISTE`, y sincronización completa de `9e24fcd` en `PM2 ID 10`.
  - **[Frontend (`authSession.js`, `useAuth.js`, `api.js`, `router/index.js`, `Sidebar.vue`, `Enrolamiento.vue`, `ModalEmitirConstanciaEquipo.vue`)]**: Aislamiento de claves `localStorage` por ambiente (`dev`/`qa`/`prod`) para evitar colisión de tokens entre `/lg-gsp-prod` y `/lg-gsp-dev`, interceptor HTTP `401` (excluyendo `PIN_INVALIDO`) y botón `"Renovar Sesión"` en el modal de constancias.

## [Portal Web GSP, PWA y Backend API] - Versión `2.0.44` (Frontend) / `2.0.15` (PWA) / `2.0.46` (Backend) (DEV) - Fix Mantenimiento 1: Taller OTs (`TAL-01` y `TAL-05`) (`SPEC-67 §20`)
- **Ambiente:** `dev` (SOLO DEV — rama `dev`)
- **Fecha:** 2026-12-12
- **Requerimiento Backlog:** `REQ-1249` — Corrección estructural de buscador de repuestos WMS desde OT de Taller (`TAL-01`) y corrección de km/horómetro por un valor más bajo (`TAL-05`).
- **Especificación Técnica:**
  - **[Spec Maestra (`.agents/specs/67_mantenimiento_enterprise_spec.md` §20)]**: Contrato E2E de 5 eslabones para `TAL-01` y `TAL-05`.
  - **[BD (`ejecucion/bd/20261212_req1249_fix_taller_tal01_tal05_dev.sql`)]**: Aseguramiento idempotente de `tequ_equipo.fecha_ajuste_medidor_manual`, `id_user_ajuste_medidor`, tabla `tmnt_equipo_medidor_log` y permisos `GRANT` en `sch_leangsp`.
  - **[Backend (`inventarioRoutes.js`, `inventarioController.js`, `inventarioModel.js`, `mantenimientoModel.js`, `mantenimientoController.js`)]**: Fallback JWT tolerante en `GET /inventario/*` con `id_empresa = 9`, búsqueda tokenizada multi-palabra en `getProductos`, corrección de `actualizarMedidoresEquipoManual` (remoción de `updated_at` inexistente, validación `>= 0`) y soporte de rectificación a la baja con motivo + confirmación en `actualizarMedidoresInicio`.
  - **[Frontend Web & PWA (`MantenimientoView.vue`, `HojaVidaEquipoView.vue`, `TallerOtDetalleView.vue`)]**: Precarga de catálogo WMS en modal de repuestos, estado vacío/error explícito, lectura actual en BD y confirmación obligatoria al rectificar km/horómetro a la baja en Radar, Hoja de Vida y Medidores de Entrada OT.

## [Portal Web GSP y Backend API] - Versión `2.0.42` (Frontend) / `2.0.44` (Backend) (DEV) - Fix Mantenimiento 3: Despacho de Solicitudes de Taller (`BOD-01`) y Datos Completos de Facturación de Proveedores en Compras/OC (`BOD-03`) (`SPEC-095 §7`, `SPEC-087 §4.3.2`)
- **Ambiente:** `dev` (SOLO DEV — rama `dev`)
- **Fecha de Despliegue:** 2026-12-12
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev`, `/home/nodeadmin/proyectos/lean-services-gsp` (PM2 ID 10) y esquema PostgreSQL `sch_leangsp`
- **Requerimiento Backlog:** `REQ-1251` — Fix Mantenimiento 3: Bodega y Adquisiciones (`BOD-01` y `BOD-03`, observaciones Alfonso Porperello)
- **Especificación Técnica:**
  - **[Specs Maestras (`.agents/specs/95_flujo_solicitud_taller_y_despacho_bodega_spec.md` §7, `87_requerimientos_internos_aprobador_movil_gerencia_y_compras_spec.md` §4.3.2)]**: Invariantes de despacho WMS para solicitudes de taller y contrato de 5 eslabones E2E de facturación de proveedores.
  - **[BD DEV (`ejecucion/bd/20261212_req1251_bod01_bod03_proveedores_facturacion_dev.sql`)]**: Ampliación idempotente de `tcmp_proveedor` y `tcmp_orden_compra` en `sch_leangsp` con backfill histórico de giro, dirección, comuna, ciudad y email de facturación.
  - **[Backend (`inventarioModel.js`, `comprasModel.js`, `comprasController.js`, `comprasRoutes.js`)]**: Remediación de `despacharLineaOt` habilitando rebaja/despacho total o parcial de ítems solicitados desde Taller (`SOLICITADO`/`PARCIAL`); persistencia/enriquecimiento de datos de facturación en proveedores y OCs, endpoint `PUT /api/compras/proveedores/:id_proveedor` e impresión en documento A4 oficial (`html-print`).
  - **[Frontend (`ComprasOcView.vue`, `DespachoConsumoView.vue`, `RecepcionMaterialesView.vue`, `AprobacionGerenciaView.vue`)]**: Modal Directorio de Proveedores (alta/edición), campos completos de facturación y autocompletado en emisión de OC y recepción directa, exportación CSV Laudus enriquecida y badge de solicitudes de taller pendientes en Despacho a OT.

## [Portal Web GSP y Backend API] - Versión `2.0.41` (Frontend) / `2.0.43` (Backend) (DEV) - DEV-23: Respeto Determinista de `cantidad × tarifa` en Edición Manual de Líneas Horarias Mínimas (`SPEC-038 §12 INV-EDP-22`)
- **Ambiente:** `dev` (SOLO DEV — rama `dev`)
- **Fecha:** 2026-12-11
- **Requerimiento Backlog:** `REQ-1246` (`DEV-23`) — Corrección Doble Equipo / subtotal duplicado en `Horas Diarias Minima` y `Horas Mes Minimas`. Caso testigo `LDS-2612-00004` (`EDP-199-01`).
- **Especificación Técnica:**
  - **[Spec Maestra (`.agents/specs/38_liquidacion_edp_y_facturacion_spec.md` §12 `INV-EDP-22`)]**: En edición manual toda unidad horaria (`HORA`/`HRS`, incluidas mínimas diarias y mensuales) calcula `Math.round(cantidad × valorUnitario)`; excluye `TRASLADO`, `FLETE`, `FIJO`, `ALZADA`, `MENSUAL` y `DIARIO` puro.
  - **[Frontend (`ModalCaratulaEDP.vue`)]**: `calcularSubtotalLinea` prioriza la regla de edición manual antes del bloque `DIARIO`/`DIA` y del fallback de horas facturables; el input de `unidad` invoca `marcarTarifaEditada`.
  - **[Backend (`estadoPagoController.js` — `guardarEdicionManualEdp`)]**: `esHoraDirecta` reconoce `HRS` y las unidades mínimas; recalcula `cantidad × precio_unitario` de forma determinista para `tedp_estado_pago_detalle` y totales de `tedp_estado_pago`.
  - **[PDF (`edpPdfService.js`)]**: `esUnidadHora` reconoce `HRS`, imprimiendo `N.N hrs` para `Hrs Diarias Min.` / `Hrs Mes Min.`.
- **Nota:** el código ya estaba en el commit `84d0ac9`; este bloque documenta versión y trazabilidad. Barrido SQL transversal y prueba empírica del caso testigo pendientes.

## [Portal Web GSP y Backend API] - Versión `2.0.40` (Frontend) / `2.0.42` (Backend) (DEV) - DEV-17: Reversión Controlada y Auditable de ITS y EDP con Candado Tributario DTE y Trazabilidad FES (`SPEC-046 §15`, `SPEC-038 §16`)
- **Ambiente:** `dev` (SOLO DEV — rama `feature/etapa2a-vinculo-cotizador`)
- **Fecha de Despliegue:** 2026-12-11
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev`, `/home/nodeadmin/proyectos/lean-services-gsp` (PM2 ID 10) y esquema PostgreSQL `sch_leangsp`
- **Requerimiento Backlog:** `REQ-1245` (`DEV-17`) — Reversión Controlada y Auditable de ITS y EDP con Candado Tributario DTE, RBAC Estricto `SOLO ADMIN` y Notificación `SOLO CORREO`
- **Especificación Técnica:**
  - **[Specs Maestras (`.agents/specs/46_informe_termino_servicio_its_spec.md` §15, `38_liquidacion_edp_y_facturacion_spec.md` §16)]**: Invariantes `INV-ITS-REV-01..05` e `INV-EDP-25` con 5 eslabones E2E completos.
  - **[BD DEV (`ejecucion/bd/20261211_dev17_reversa_controlada_its_edp_dev.sql`, `schema.prisma`)]**: Creación idempotente de `sch_leangsp.tcfg_reversa_documento_log` con `snapshot_firmas_prev` JSONB e índices por proyecto, ITS y EDP.
  - **[Backend (`itsRoutes.js`, `itsController.js`, `itsPdfService.js`, `estadoPagoRoutes.js`, `estadoPagoController.js`, `reportDiarioController.js`)]**: Reversión controlada de ITS concluido a `EN_CORRECCION` (desacople EDP por defecto para costos internos, preservación histórica en `tfes_signatures` con evento `'REVERSA'`, reinicio de pasos `1 ➔ 2 ➔ 3`, candado `ITS_CONCLUIDO_INMUTABLE`); reversión controlada de EDP en 2 niveles (`QUITAR_APROBACION_CONTA` y `A_BORRADOR`) con Candado Tributario Estricto ante DTE activo; desvinculación gobernada de DTE cerrado con motivo/Nota de Crédito + PIN FES; validación JWT criptográfica `SOLO ADMIN` y notificaciones SMTP `SOLO CORREO` (cero WhatsApp).
  - **[Frontend (`ModalITS.vue`, `ModalCaratulaEDP.vue`, `GestorOportunidades.vue`)]**: Botones y submodales de reversión FES exclusivos para Administrador, desbloqueo reactivo de `:readonly` en Kanban, acción `Desvincular (FES)` sobre facturas DTE de EDPs cerrados e historial auditable de reversiones en consola.

## [Portal Web GSP y Backend API] - Versión `2.0.39` (Frontend) / `2.0.41` (Backend) (DEV) - DEV-20: Constancias Oficiales de Operatividad y de Mantenimiento (`SPEC-67 §19`, `SPEC-044 §9`, `LG-Storage` + `wkhtmltopdf`)
- **Ambiente:** `dev` (SOLO DEV — rama `feature/etapa2a-vinculo-cotizador`)
- **Fecha de Despliegue:** 2026-12-11
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev`, `/home/nodeadmin/proyectos/lean-services-gsp` (PM2 ID 10) y esquema PostgreSQL `sch_leangsp`
- **Requerimiento Backlog:** `REQ-1244` (`DEV-20`) — Constancias Oficiales de Operatividad y de Mantenimiento homologadas 1:1 con muestras del cliente
- **Especificación Técnica:**
  - **[Specs Maestras (`.agents/specs/67_mantenimiento_enterprise_spec.md` §19, `44_gestor_documental_dimensional_tree_spec.md` §9)]**: Contrato E2E de 5 eslabones para ambas modalidades (`CONSTANCIA DE OPERATIVIDAD` y `CONSTANCIA DE MANTENIMIENTO NRO XXXX`) con almacenamiento `LG-Storage` (cero Base64 en BD).
  - **[BD (`ejecucion/bd/20261211_dev20_certificados_operatividad_mantenimiento_dev.sql`, `schema.prisma`)]**: Secuencia `seq_tmnt_constancia_mant_nro` (`1367`), columnas de modalidad, snapshots de equipo, detalle de mantención, `id_doc_firma`, parámetros `cert_*` y backfill de snapshots en `sch_leangsp`.
  - **[Backend (`certificadoOperatividadPdfService.js`, `mantenimientoModel.js`, `mantenimientoController.js`, `mantenimientoRoutes.js`)]**: Compilador A4 `wkhtmltopdf`, persistencia en `/u05/LeanDocs/GSP/{env}/certificados/...` + `tfmg_file`, endpoint de respaldo `/pdf`, configuración de firmante `/certificados-config/firmante`, verificación JWT (`verificarUsuarioJwtRequest`) y candado `HTTP 422` anti-Base64.
  - **[Frontend (`ModalEmitirConstanciaEquipo.vue`, `MantenimientoView.vue`, `HojaVidaEquipoView.vue`, `Documentos.vue`)]**: Modal unificado, botón en Radar de Flota y en Ficha de OT Cerrada, subida de rúbrica `LG-Storage` e indexación automática en `Dimensión 2: Flota y Equipos` (`dim-equipos`).

## [Portal Web GSP y Backend API] - Versión `2.0.38` (Frontend) / `2.0.40` (Backend) (DEV) - DEV-21: Data Warehouse O2C, Reloj de Hitos de Proceso y Exportación Excel BI Incremental para Power BI (`SPEC-138 §3`)
- **Ambiente:** `dev` (SOLO DEV — rama `feature/etapa2a-vinculo-cotizador`)
- **Fecha de Despliegue:** 2026-12-11
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev`, `/home/nodeadmin/proyectos/lean-services-gsp` (PM2 ID 10) y esquema PostgreSQL `sch_leangsp`
- **Requerimiento Backlog:** `REQ-1243` (`DEV-21`) — Data Warehouse / Capa Analítica O2C y Exportación Excel Multi-Hoja Inmutable para Power BI
- **Especificación Técnica:**
  - **[Spec Maestra (`.agents/specs/138_dashboard_ejecutivo_comercial_y_rentabilidad_flota_spec.md` §3)]**: Contrato E2E de 5 eslabones e invariantes `INV-BI-01..04` (4 hojas separadas por grano, esquema inmutable *Append-Only* `v1.0`, regla de *"Listo para Facturar"* condicionada a `requiere_oc_hes` + carga de OC y KPIs en días corridos con 2 decimales).
  - **[BD (`ejecucion/bd/20261211_dev21_datawarehouse_hitos_bi_dev.sql`)]**: Creación de tabla relacional `tpry_hito_proceso` en `sch_leangsp` e inyección idempotente de backfill histórico determinista sin esquemas hardcodeados.
  - **[Backend (`biDataWarehouseService.js`, `proyectoModel.js`, `asignacionRecursosController.js`, `estadoPagoController.js`, `dashboardEjecutivoController.js`, `dashboardEjecutivoRoutes.js`)]**: Captura automática de timestamps de transiciones de estado (`1..8, 99`), asignación inicial/confirmada de recursos y carga de OC, junto con el endpoint protegido `GET /api/operaciones/dashboard/exportar-bi-excel` que genera el libro `.xlsx` (`00_Diccionario_BI`, `01_Negocios_O2C`, `02_EDP_Facturacion`, `03_Reports_SLA`).
  - **[Frontend (`Dashboard.vue`)]**: Botón `Exportar BI (.xlsx)` en el encabezado del Dashboard Ejecutivo BI con descarga binaria directa.

## [Portal Web GSP y Backend API] - Versión `2.0.37` (Frontend) / `2.0.39` (Backend) (DEV) - DEV-19: KPIs y Gráficos de Barras de Magnitud de Facturación Pendiente en Dashboard Ejecutivo BI (`SPEC-038 §16`)
- **Ambiente:** `dev` (SOLO DEV — rama `feature/etapa2a-vinculo-cotizador`)
- **Fecha de Despliegue:** 2026-12-11
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev`, `/home/nodeadmin/proyectos/lean-services-gsp` (PM2 ID 10) y esquema PostgreSQL `sch_leangsp`
- **Requerimiento Backlog:** `REQ-1242` (`DEV-19`) — Apertura de Pendiente por Facturar (`LISTO_FACTURAR` vs. `ESPERANDO_OC`) en magnitudes
- **Especificación Técnica:**
  - **[Spec Maestra (`.agents/specs/38_liquidacion_edp_y_facturacion_spec.md` §16)]**: Invariante `INV-EDP-25` de corte temporal estricto `[desde, hasta]`, lectura SSOT de OC Mandante en `tpry_proyecto.json_field` y representación cuantitativa en barras (`Highcharts 12`).
  - **[Backend (`dashboardEjecutivoController.js`)]**: Cálculo de saldo pendiente por facturar por proyecto y ejecutivo dentro de `[desde, hasta]`, separado en `LISTO_FACTURAR` vs. `ESPERANDO_OC`, exponiendo `comercial.pendiente_facturar` y totales por ejecutivo.
  - **[Frontend (`Dashboard.vue`)]**: Nueva tarjeta KPI `4. Pendiente Facturar` en Pulso Global (6 KPIs), gráficos Highcharts de barras de magnitud (`1C-A` por categoría y `1C-B` por ejecutivo comercial con cross-filtering) y columnas `Espera OC` y `Listo Facturar` en tabla auditable por ejecutivo.

## [Portal Web GSP y Backend API] - Versión `2.0.35` (Frontend) / `2.0.38` (Backend) (DEV) - Remediación Estructural Unificada Fase 1 (`H-01` a `H-04`) (`SPEC-016 §34`, `SPEC-022 §13`, `SPEC-038 §15`, `SPEC-105 §10`)
- **Ambiente:** `dev` (SOLO DEV — rama `feature/etapa2a-vinculo-cotizador`)
- **Fecha de Despliegue:** 2026-12-10
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev`, `/home/nodeadmin/proyectos/lean-services-gsp` (PM2 ID 10) y esquema PostgreSQL `sch_leangsp`
- **Requerimiento Backlog:** `REQ-1241` — Cierre Estructural Auditoría Cero Confianza Fase 1 (`H-01`, `H-02`, `H-03`, `H-04`)
- **Especificación Técnica:**
  - **[Specs Maestras (`.agents/specs/16_crm_gestor_oportunidades_spec.md` §34, `22_asignacion_recursos_db_spec.md` §13, `38_liquidacion_edp_y_facturacion_spec.md` §15, `105_reportes_contabilidad_horas_combustible_y_bodega_spec.md` §10)]**: Contrato E2E de integridad de fechas Preventa vs. Ejecución, verificación criptográfica JWT estricta, corte temporal anti-arrastre en `tits_jornada_detalle` y gobernanza BD.
  - **[H-01 — Fechas Kanban, Cardex 3D e Invariante `fecha_plan_fin >= fecha_plan_ini` (`Torre.vue`, `GestorOportunidades.vue`, `proyectoModel.js`, `cotizacionExpressController.js`, `20261210_h01_saneamiento_fechas_proyectos_dev.sql`)]**: Exposición de alias `fechaEjecRango`, `fechaVenta`, `equipo`, `operador`, `rigger` en `getFichaOperativa`; eliminación de falso fallback a `fecha_creacion` (`'Por definir'` cuando no existe fecha); cadena comercial completa + prevalencia relacional de `tpry_rel_equipo` en `estado >= 5`; invariante `fecha_plan_fin >= fecha_plan_ini` en UI, Backend y saneamiento SQL en `sch_leangsp`.
  - **[H-02 — Blindaje RBAC/JWT (`authMiddleware.js`, `proyectosController.js`, `estadoPagoController.js`, `visitaTerrenoController.js`, `PanelVisitaManual.vue`)]**: Helper compartido `verificarUsuarioJwtRequest` (`decryptToken` + `jwt.verify`); erradicación de `jwt.decode` sin firma, `x-user-id` y `req.body.id_user` para decisiones RBAC; exigencia de sesión JWT (`HTTP 401`) en `archivar-biblioteca`, `cerrar-operacion`, `reabrir-operacion` y `POST/DELETE /api/visitas/manual/*`.
  - **[H-03 — Cierre Arrastre Histórico en `Devengado` (`estadoPagoController.js`)]**: Filtrado temporal `[fecha_desde, fecha_hasta]` sobre `tits_jornada_detalle` (`j.fecha::date`) y neutralización de `itsRow` / `itsJornadas` fuera de rango en `getPerspectivaContabilidad`.
  - **[H-04 — Gobernanza BD DEV (`sch_leangsp.tcfg_backlog` y `tcfg_releases`)]**: Regularización idempotente de `REQ-1236`, `REQ-1237`, `REQ-1241` y releases `v2.0.28`, `v2.0.31`, `v2.0.32`, `v2.0.35`.

## [Portal Web GSP y Backend API] - Versión `2.0.34` (Frontend) / `2.0.37` (Backend) (DEV) - Gestión y Carga Digital de Visitas Técnicas Manuales en Control de Flota y CRM (`SPEC-016 §33`, `SPEC-044 §8`, `SPEC-041 §7`)
- **Ambiente:** `dev` (SOLO DEV — rama `feature/etapa2a-vinculo-cotizador`)
- **Fecha de Despliegue:** 2026-12-10
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev`, `/home/nodeadmin/proyectos/lean-services-gsp` (PM2 ID 10) y esquema PostgreSQL `sch_leangsp`
- **Requerimiento Backlog:** `REQ-1240` — Minuta `2026-12-03 §2.8` (Jorge Ponce / Control de Flota — Dominique Torres)
- **Especificación Técnica:**
  - **[Specs Maestras (`.agents/specs/16_crm_gestor_oportunidades_spec.md` §33, `44_gestor_documental_dimensional_tree_spec.md` §8, `41_gestion_avanzada_visitas_terreno_spec.md` §7)]**: Contrato E2E de 5 Eslabones para visitas técnicas realizadas en papel con almacenamiento estricto `LG-Storage` (`id_doc`, cero Base64).
  - **[BD (`20261210_spec016_visitas_manuales_dev.sql`, `schema.prisma`)]**: Nueva tabla `sch_leangsp.tpry_visita_manual` con FK `id_doc_pdf` (1 PDF escaneado) e `id_doc_foto_1..3` (hasta 3 fotografías) hacia `tfmg_file`.
  - **[Backend (`visitaManualPdfService.js`, `visitaTerrenoController.js`, `visitaTerrenoRoutes.js`, `proyectoModel.js`)]**: Generación `wkhtmltopdf` A4 imprimible en blanco o pre-llenada (`GET /api/visitas/manual/plantilla-pdf`), endpoints `/api/visitas/manual`, `/api/visitas/manual/proyecto/:id_proyecto`, `POST /api/visitas/manual/:id_proyecto` (con rechazo `HTTP 422` ante Base64 o >3 fotos) y `DELETE /api/visitas/manual/:id_visita_manual`.
  - **[Frontend (`PanelVisitaManual.vue`, `Torre.vue`, `ControlOperativoVivo.vue`, `GestorOportunidades.vue`, `Documentos.vue`)]**: Descarga de plantilla PDF en blanco/obra, subida vía `FormData` a `POST /v1/storage/upload` (`modulo='ot'`), integración en Torre de Control de Flota, Control en Vivo, Gestor de Oportunidades e indexación automática en `Documentos.vue` Etapa 1 y Biblioteca REF.

## [Portal Web GSP y Backend API] - Versión `2.0.33` (Frontend) / `2.0.36` (Backend) (DEV) - Integración E2E de Matriz de Maniobras y Aparejos (Visita Técnica ➔ Comercial ➔ OT) (`SPEC-016 §32`, `SPEC-022 §12`, `SPEC-033 §3.6`)
- **Ambiente:** `dev` (SOLO DEV — rama `feature/etapa2a-vinculo-cotizador`)
- **Fecha de Despliegue:** 2026-12-10
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev`, `/home/nodeadmin/proyectos/lean-services-gsp` (PM2 ID 10) y esquema PostgreSQL `sch_leangsp`
- **Requerimiento Backlog:** `REQ-1239` — Minuta `2026-12-03 §2.7` (Jorge Ponce)
- **Especificación Técnica:**
  - **[Specs Maestras (`.agents/specs/16_crm_gestor_oportunidades_spec.md` §32, `22_asignacion_recursos_db_spec.md` §12, `33_ot_pdf_versionamiento_y_despacho_spec.md` §3.6)]**: Definición E2E de herencia SSOT de la Matriz de Maniobras y Aparejos desde `tsrv_survey` (`id_template = 80`) hacia Preventa Comercial, Operaciones (Validación + Asignación OT) y PDF oficial de Orden de Trabajo.
  - **[Backend (`visitaManiobraService.js`, `proyectoModel.js`)]**: Parser unificado de 8/9 segmentos y selector canónico de visita completada; exposición de `visita_maniobra_ssot` en `getProyectoById`; herencia automática de aparejos desde visita en `generarOTVersion` e incorporación de la Sección `5. Matriz Técnica de Maniobra, Carga & Condiciones de Terreno` en el PDF oficial de la OT.
  - **[Frontend (`VisitaManiobraResumen.vue`, `GestorOportunidades.vue`)]**: Visualización estructurada de la Matriz de Maniobras y Aparejos en Comercial (`activeTab === 'terreno'`), Operaciones Validación (`validacion`) y Asignación OT (`asignacion`), sincronización 1-clic, corrección de `aparejos_bloqueados_survey` y persistencia en `confirmarAsignacionOT()`.

## [Portal Web GSP y Backend API] - Versión 2.0.32 (Frontend) / 2.0.35 (Backend) (DEV) - Desacople de Comentarios Internos Comerciales y Bitácora General Heredable E2E (`SPEC-016 §31`)
- **Ambiente:** `dev` (SOLO DEV — rama `feature/etapa2a-vinculo-cotizador`)
- **Fecha de Despliegue:** 2026-12-10
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev`, `/home/nodeadmin/proyectos/lean-services-gsp` (PM2 ID 10) y esquema PostgreSQL `sch_leangsp`
- **Requerimiento Backlog:** `REQ-1238` — Minuta `2026-12-03 §2.6` (Jorge Ponce)
- **Especificación Técnica:**
  - **[Spec Maestra (`.agents/specs/16_crm_gestor_oportunidades_spec.md` §15.1, §21.2, §31)]**: Definición E2E en 5 eslabones del desacople en 3 conceptos independientes: `Observaciones de Cotización` (público cliente/PDF), `Comentario Interno Comercial` (privado vendedores con RBAC) y `Bitácora General Heredable` (`Preventa ➔ OT ➔ Ejecución ➔ Cierre`).
  - **[BD (`20261210_spec016_desacople_comentarios_y_bitacora_dev.sql`, `schema.prisma`)]**: Incorporación idempotente de `observaciones_cotizacion` y `comentario_interno_comercial` en `sch_leangsp.tpry_proyecto` y creación de tabla `sch_leangsp.tpry_proyecto_bitacora`.
  - **[Backend (`proyectoModel.js`, `proyectosController.js`, `proyectoRoutes.js`, `cotizacionExpressController.js`, `aprobacionGerenciaModel.js`)]**: Impresión exclusiva de `observaciones_cotizacion` en PDF de cotización (`generarCotizacionVersion`), blindaje RBAC de `comentario_interno_comercial` para perfiles autorizados (`ADMIN`, `ADM_COM`, `COMERCIAL`), y endpoints `GET/POST /api/proyectos/:id/bitacora`.
  - **[Frontend (`ProyectoBitacoraPanel.vue`, `GestorOportunidades.vue`)]**: Ruptura del espejo de notas internas en descripción técnica, separación explícita de campos en Preventa e integración transversal de la Bitácora General Heredable en todas las pestañas de Preventa y Operaciones/PMO.

## [Portal Web GSP y Backend API] - Versión `2.0.31` (Frontend) / `2.0.34` (Backend) (DEV) - Folio Físico Editable (7 Caracteres) + Estandarización de Horómetros y Odómetros Chasis vs. Superestructura (`SPEC-088 §6.11-§6.12`, `SPEC-105 §10`)
- **Ambiente:** `dev` (SOLO DEV — rama `feature/etapa2a-vinculo-cotizador`)
- **Fecha de Despliegue:** 2026-12-10
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev`, `/home/nodeadmin/proyectos/lean-services-gsp` (PM2 ID 10) y esquema PostgreSQL `sch_leangsp`
- **Requerimiento Backlog:** `REQ-1236` (`DEV-07`) y `REQ-1237` (`DEV-08`) — Minuta `2026-12-03 §2.3 y §2.4`
- **Especificación Técnica:**
  - **[Specs Maestras (`.agents/specs/88_jornada_canonica_report_diario_spec.md` §6.11-§6.12, `105_reportes_contabilidad_horas_combustible_y_bodega_spec.md` §10)]**: Definición E2E de `folio_fisico VARCHAR(7)` y estandarización metrológica de `horometro_inicio/termino` (Chasis), `odometro_inicio/termino` (Chasis) y `horometro_superestructura_ini/fin` (Superestructura).
  - **[BD (`20261210_spec088_folio_fisico_y_medidores_superestructura_dev.sql`)]**: Incorporación idempotente de `folio_fisico VARCHAR(7)`, `horometro_superestructura_ini NUMERIC(10,2)` y `horometro_superestructura_fin NUMERIC(10,2)` en `sch_leangsp.tedp_reporte_avance`.
  - **[Backend (`reportDiarioController.js`, `controlVivoController.js`, `estadoPagoController.js`, `reportDiarioPdfService.js`, `edpPdfService.js`)]**: Validación `<= 7` chars y modo rápido `solo_folio_fisico`, persistencia de medidores Chasis/Superestructura y sincronización diferenciada hacia `tequ_equipo.horometro_chasis_acumulado` / `horometro_grua_acumulado`, propagación a Control en Vivo y Contabilidad/Combustible, y bloque `3.B. Control Metrológico de Flota` + `FOLIO FÍSICO` en PDF Oficial.
  - **[Frontend (`ModalVisorReport.vue`, `GestorOportunidades.vue`, `ControlOperativoVivo.vue`, `PerspectivaContabilidad.vue`, `Torre.vue`)]**: Campo editable `Folio Físico` (`maxlength="7"`), renombrado a `Horómetro de Chasis` / `Odómetro de Chasis`, tarjeta/inputs independientes de `Horómetro de Superestructura`, regularización manual completa y exportación de `Folio Físico` en Excel RRHH (`Horas_Operadores_Revision_Omar_*.xlsx` Col `Q`, `Horas_Operadores_*.xlsx`, `SERVICIOS_*.xlsx`).

## [Portal Web GSP y Backend API] - Versión `2.0.30` (Frontend) / `2.0.33` (Backend) (DEV) - Corrección Estructural de Filtro Temporal `fecha_desde..fecha_hasta` en Paneles de Indicadores KPI (`SPEC-038 §15`, `SPEC-105 §10`, `SPEC-138 §1.3`)
- **Ambiente:** `dev` (SOLO DEV — rama `feature/etapa2a-vinculo-cotizador`)
- **Fecha de Despliegue:** 2026-12-10
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev`, `/home/nodeadmin/proyectos/lean-services-gsp` (PM2 ID 10) y esquema PostgreSQL `sch_leangsp`
- **Requerimiento Backlog:** `REQ-1235` (cierra brechas de `REQ-1215` — Minuta `2026-12-03 §2.1`)
- **Especificación Técnica:**
  - **[Specs Maestras (`.agents/specs/38_liquidacion_edp_y_facturacion_spec.md` §15, `105_reportes_contabilidad_horas_combustible_y_bodega_spec.md` §10, `138_dashboard_ejecutivo_comercial_y_rentabilidad_flota_spec.md` §1.3)]**: Reglas deterministas de corte temporal por hito en `[fecha_desde, fecha_hasta]` sin acumulados históricos y con zona horaria `America/Santiago`.
  - **[Backend (`estadoPagoController.js`, `dashboardEjecutivoController.js`)]**:
    - `getPerspectivaContabilidad`: filtrado SQL `[fechaDesde, fechaHasta]` en reports, EDPs, DTEs y salidas de bodega; atribución por hito (`esDelPeriodoComercial`, `itsEnPeriodo`) evitando que proyectos antiguos arrastren ventas, reports, ITS, EDPs, DTEs, equipos o combustible fuera de rango hacia las 5 tarjetas KPI y submenús.
    - `getDashboardEjecutivo`: exclusión de `JORNADA_EN_CURSO`, `es_reporte_interno` y proyectos internos en Flota cuando `incluir_internos=false`, bloqueo de arrastre de ITS previo a `Devengado` cuando `repsP.length === 0`, y `AT TIME ZONE 'America/Santiago'` en filtros de fecha.
  - **[Frontend (`PerspectivaContabilidad.vue`, `MatrizSeguimientoComercial.vue`, `Dashboard.vue`)]**:
    - `PerspectivaContabilidad.vue`: selector de rango `fechaDesdeGlobal` – `fechaHastaGlobal` y presets (`Mes Actual`, `Mes Anterior`, `Todo (6M)`) con envío de `fecha_desde`, `fecha_hasta` e `id_empresa` en `cargarDatos()`.
    - `MatrizSeguimientoComercial.vue`: envío de `fecha_desde` y `fecha_hasta` al endpoint desde presets e inputs para acotar las 6 tarjetas KPI O2C al rango real.
    - `Dashboard.vue`: sincronización con `navStore.activeEmpresa` y limpieza de `ejecutivoSeleccionado` obsoleto al recargar período.
  - *(Trazabilidad histórica: se deja constancia de que `REQ-1215`, aplicado el 03-12-2026 sobre `dashboardEjecutivoController.js`, queda consolidado y completado junto a este release).*

## [Portal Web GSP y Backend API] - Versión `2.0.29` (Frontend) / `2.0.32` (Backend) (DEV) - Exclusión Estricta de Biblioteca/Desestimadas en Seguimiento Comercial y Matriz PMO + Separación/Botón Etapa de Cotización (`SPEC-016 §30`, `SPEC-038 §13 INV-EDP-23`)
- **Ambiente:** `dev` (SOLO DEV — rama `feature/etapa2a-vinculo-cotizador`)
- **Fecha de Despliegue:** 2026-12-10
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev`, `/home/nodeadmin/proyectos/lean-services-gsp` (PM2 ID 10) y esquema PostgreSQL `sch_leangsp`
- **Requerimiento Backlog:** `REQ-1234` (`SPEC-016 §30`, `SPEC-038 §13 INV-EDP-23`)
- **Especificación Técnica:**
  - **[Specs Maestras (`.agents/specs/16_crm_gestor_oportunidades_spec.md` §30, `38_liquidacion_edp_y_facturacion_spec.md` §13)]**: Documentación E2E de la exclusión estricta de `archivado_biblioteca = true` y estados desestimados (`99` / `6` con motivo) en Seguimiento Comercial y Matriz PMO, junto con la separación de Etapa de Cotización (`1, 2`) respecto del flujo principal EDP (`>= 3`).
  - **[Backend (`estadoPagoController.js`, `proyectoModel.js`, `proyectosController.js`, `reportDiarioController.js`, `controlVivoController.js`)]**:
    - `getPerspectivaContabilidad`: exclusión estricta de `id_proyecto_estado >= 99` y desestimadas (`motivo_desestimacion` / `razon_no_asignada`); soporte de `incluir_archivados=false` filtrando `archivado_biblioteca = true` antes de procesos y KPIs; exposición del arreglo separado `cotizaciones[]` y `kpis_cotizaciones` para estados `1` y `2` con RBAC por cartera.
    - `proyectoModel.getProyectos` / `proyectosController.getProyectos`: soporte opcional de `excluir_archivados` y `excluir_no_ganadas` preservando `Documentos.vue` y modal de No Ganadas.
    - `getPendientesAnalista` y `getControlVivoDia`: exclusión estricta de `archivado_biblioteca = true`, `id_proyecto_estado >= 99` y desestimadas en todas las sub-vistas y KPIs de Matriz PMO.
  - **[Frontend (`MatrizSeguimientoComercial.vue`, `Torre.vue`)]**:
    - `MatrizSeguimientoComercial.vue`: solicita `incluir_archivados=false`, excluye estrictamente `archivado_biblioteca` y estados `<3` o `>=99` de Seguimiento Comercial y Matriz PMO (reemplazando el toggle de archivados por acceso directo `📚 Biblioteca REF ↗` hacia `/documentos?dim=biblioteca`), e incorpora el botón/pestaña **`📝 Etapa de Cotización`** con KPIs y tabla independientes del flujo EDP.
    - `Torre.vue`: exclusión estricta de `archivado_biblioteca` en Kanban, `proyectosActivosPMO` y `kpisGantt`, soporte de `?etapa=cotizacion` y refresco unificado ante `@archivado`.

## [Portal Web GSP y Backend API] - Versión 2.0.28 (Frontend) / 2.0.31 (Backend) (DEV) - Biblioteca & Estándar REF 4 Hitos, Detalle Archivados, RBAC Estricto y Desbloqueo `260015` (`SPEC-038 §13.4`, `SPEC-044 §7`, `SPEC-046 §14`)
- **Ambiente:** `dev` (SOLO DEV — rama `feature/etapa2a-vinculo-cotizador`)
- **Fecha de Despliegue:** 2026-12-10
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev`, `/home/nodeadmin/proyectos/lean-services-gsp` (PM2 ID 10) y esquema PostgreSQL `sch_leangsp`
- **Requerimiento Backlog:** `REQ-1233` (`SPEC-038 §13.4`, `SPEC-044 §7`, `SPEC-046 §14`)
- **Especificación Técnica:**
  - **[Specs Maestras (`.agents/specs/38_liquidacion_edp_y_facturacion_spec.md` §13.4, `44_gestor_documental_dimensional_tree_spec.md` §7, `46_informe_termino_servicio_its_spec.md` §14)]**: Consolidación del Estándar REF (4 Hitos obligatorios `[R][I][E][F]`), detalle y ubicación de archivados en Biblioteca, RBAC exclusivo Yiara Mendoza y `ADMIN`, y desbloqueo administrativo de jornadas `JORNADA_EN_CURSO` huérfanas + archivo histórico pre-REF.
  - **[Backend (`refBibliotecaService.js`, `estadoPagoController.js`, `proyectosController.js`, `proyectoModel.js`, `reportDiarioController.js`)]**:
    - Nuevo servicio SSOT `refBibliotecaService.js` (`evaluarPilaresREF` + `esUsuarioAutorizadoBiblioteca`) restringido exclusivamente a `ADMIN` y Yiara Mendoza (`id_user = 65` / `controlflota@` / `ymendoza@`), cerrando la fuga previa por `GSP_PROG` genérico o tokens `PMO`/`CONTROL`.
    - Simetría completa entre `getPerspectivaContabilidad` y `archivarProyectoBiblioteca` (detección real de `JORNADA_EN_CURSO`, exigencia de `codigo_validacion_fes` en reports, 3 partes en ITS, 2 firmas FES Hito 1 + Hito 2 en EDP, y DTE saldo `$0`).
    - Persistencia de `codigo_validacion_fes` y `fecha_firma_fes` al regularizar respaldo físico en `reportDiarioController.adjuntarRespaldoFisico`.
    - Enriquecimiento de `facturas_dte` en `getEstadosPagoPorProyecto`, soporte `forzar_cierre_jornadas_abiertas` en `proyectoModel.cerrarOperacionProyecto` y canal auditado `archivo_historico_excepcional` en `archivarProyectoBiblioteca`.
  - **[Frontend (`MatrizSeguimientoComercial.vue`, `Documentos.vue`, `Sidebar.vue`, `GestorOportunidades.vue`)]**:
    - Desglose de activos vs archivados en KPI 6, bucket `ARCHIVADOS` para inspeccionar el detalle completo sin perder filas y botón `📚 Biblioteca ↗` hacia `/documentos?dim=biblioteca&id_proyecto=...`.
    - Nueva dimensión `5. Biblioteca de Procesos Cerrados (Estándar REF 4/4)` en `Documentos.vue` con totalizador neto, deep-linking automático y corrección de desestructuración ITS, EDP y facturas multi-DTE.
    - Acceso directo `Biblioteca REF` en `Sidebar.vue` y opción controlada en modal `Finalizar Servicio / Desmovilizar` (`GestorOportunidades.vue`) para anular/cerrar jornadas huérfanas en PWA.

## [Portal Web GSP y Backend API] - Versión `2.0.28` (Frontend) / `2.0.14` (PWA) (DEV) - Mejoras Integrales de Inventario (Bodega WMS) y Taller (Mantenimiento)
- **Ambiente:** `dev` (SOLO DEV — rama `mejoras_inventario_taller` rebaseada sobre `2618294` / `v2.0.27`)
- **Fecha de Despliegue:** 2026-12-10
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev`, `/var/www/html/pwa-gsp-dev`, `/home/nodeadmin/proyectos/lean-services-gsp` (PM2 ID 10) y esquema PostgreSQL `sch_leangsp`
- **Requerimiento Backlog:** `REQ-1184` (`SPEC-048`, `SPEC-067`, `SPEC-079`, `SPEC-087`, `SPEC-090`, `SPEC-091`, `SPEC-092`, `SPEC-093`, `SPEC-095`, `SPEC-096`, `SPEC-097`)
- **Especificación Técnica:**
  - **[BD (`20261210_mejoras_inventario_taller_ddl.sql`)]**: `tcmp_proveedor`, columnas de trazabilidad de compras/bajas en `tinv_recepcion` y `tinv_movimiento`, hitos horarios y entregas parciales en `tmnt_ot_repuesto`, actualización de `fn_chk_cierre_ot()`, pautas `PMK10000`–`PMK80000`, `tmnt_equipo_medidor_log`, `tmnt_ot_asignacion_log` y `tmnt_certificado_operabilidad`.
  - **[Backend (`inventario*`, `compras*`, `mantenimiento*`)]**: Fix de filtrado por `id_producto` en `GET /inventario/existencias`, endpoints de bajas (`GET/POST /inventario/bajas`), memoria de proveedores (`GET/POST /compras/proveedores`), historial Kardex completo con factura/proveedor/valor unitario de compra, entregas parciales e hitos horarios en OT, `PUT` en ítems de OT, reasignación de mecánico con motivo, ajuste manual de horómetros/km, pautas por km y certificados de operabilidad.
  - **[Frontend & PWA (`DespachoConsumoView.vue`, `ExistenciasYBajasView.vue`, `ComprasOcView.vue`, `RecepcionMaterialesView.vue`, `ProductosView.vue`, `MantenimientoView.vue`, `HojaVidaEquipoView.vue`, `TallerOtDetalleView.vue`)]**: UI completa para los 13 requerimientos de Bodega y Taller.

## [Portal Web GSP y Backend API] - Versión `2.0.27` (Frontend) / `2.0.30` (Backend) (DEV) - Bloqueo Estricto "PDF Oficial" EDP sin Firma Hito 1 FES (`SPEC-038 INV-EDP-12 Opción B`) y Cierre Residual Adjuntos Report (`SPEC-088 §6.9`)
- **Ambiente:** `dev` (SOLO DEV — rama `feature/etapa2a-vinculo-cotizador`)
- **Fecha de Despliegue:** 2026-12-10
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev`, `/home/nodeadmin/proyectos/lean-services-gsp` (PM2 ID 10) y esquema PostgreSQL `sch_leangsp`
- **Requerimiento Backlog:** `REQ-1232` (`SPEC-038 INV-EDP-12` Opción B & `SPEC-088 §6.9`)
- **Especificación Técnica:**
  - **[Specs Maestras (`.agents/specs/38_liquidacion_edp_y_facturacion_spec.md`, `.agents/specs/88_jornada_canonica_report_diario_spec.md`)]**: Actualización de `INV-EDP-12` (fuente única `id_user_firma_1 IS NOT NULL AND UPPER(estado_edp) <> 'BORRADOR'`, bloqueo total de `PDF Oficial` pre-Hito 1 incluido `ADMIN`, y `?preview_borrador=1` exclusivo Control de Gestión y Contabilidad/Tesorería en Carátula) y §6.9 (cierre residual en `eliminarDocumentoDia`, `ModalVisorReport.vue`, `adjuntarRespaldoFisico` y `regularizarReporteManual`).
  - **[Backend (`estadoPagoController.js`, `reportDiarioController.js`, `controlVivoController.js`)]**:
    - `generarPdfEdp`: candado fail-closed `HTTP 403 EDP_NO_VISADO` cuando `!tieneVisacionHito1` sin `?preview_borrador=1` emitido por Control de Gestión (`31, 32, 35`) o Contabilidad/Tesorería (`6, 33`), eliminando bypass `ADMIN` y `esAmbienteDev`.
    - `getPendientesAnalista`: exposición de `id_user_firma_1` en `ots_liquidacion`.
    - `controlVivoController.js` & `reportDiarioController.js`: inicialización garantizada de `privacidad_pdf.docs_incluidos_pdf` en `adjuntarDocumentoDia`, invalidación `id_doc_pdf = NULL` y limpieza de `docs_incluidos_pdf` en `eliminarDocumentoDia`, eliminación del fallback `idDocFinal` en `adjuntarRespaldoFisico` y sincronización en `regularizarReporteManual`.
  - **[Frontend (`GestorOportunidades.vue`, `Torre.vue`, `ModalCaratulaEDP.vue`, `MatrizSeguimientoComercial.vue`, `PerspectivaContabilidad.vue`, `Documentos.vue`, `ModalVisorReport.vue`)]**:
    - Ocultamiento de `PDF Oficial` y enlaces directos antes de Firma 1 FES para todos los perfiles (incluido `ADMIN`), restringiendo `Previsualizar` (`&preview_borrador=1`) a Control de Gestión y Contabilidad/Tesorería dentro de `ModalCaratulaEDP.vue`.
    - En `ModalVisorReport.vue`, eliminación de asignación local de `nuevoDoc.id_doc` en `id_doc_pdf` y fallback de `urlPdfOficial` a `/operaciones/report/:id/pdf` para recompilación automática.

## [Portal Web GSP y Backend API] - Versión `2.0.19-p7` (HOTFIX AISLADO PROD + FORWARD-PORT DEV) - Flota Completa Multi-Tramo y Ribbon de 3 Días en Tarjeta PMO `Control Operativo en Vivo` (`SPEC-022 §11` & `SPEC-088 §6.10`)
- **Ambiente:** `prod` (línea base aislada `prod-v2.0.19` + `p1..p6`, sin arrastrar `Etapa 1`/`Etapa 2A` de DEV) & forward-port a `dev`
- **Fecha de Despliegue:** 2026-12-09
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-prod`, `/home/nodeadmin/proyectos/lean-services-gsp-prod` (PM2 ID 13) y esquema PostgreSQL `sch_leangsp_prod`
- **Requerimiento Backlog:** `REQ-1231` (`SPEC-022 §11`, `SPEC-088 §6.10` — Caso Testigo `GSP-2612-00132` Surlat Industrial)
- **Especificación Técnica:**
  - **[Backend (`controlVivoController.js`)]**: Exposición íntegra en `s.equipos` de todos los vehículos y tramos activos (`PRINCIPAL` + `TRASLADO_AUXILIAR`, sin amputar equipos de fechas anteriores/posteriores a `fechaConsulta`), resolución 1:1 de chofer por `id_rel_equipo`, expansión del `Ribbon de Jornadas` al rango operativo completo de la OT (`07/12` al `09/12` = 3 días), desacoplamiento de `esEquipoFaena` para camiones plataforma auxiliares y evaluación aislada de `candado_activo` únicamente contra los días propios de cada grúa.
  - **[Frontend (`ControlOperativoVivo.vue`)]**: Barra `Flota Asignada (N equipos)` mostrando patente, tramo (`Ida` / `Ret`) y conductor corto, selección por `uid_equipo_pmo`, sincronización automática día $\leftrightarrow$ vehículo/conductor al navegar el Ribbon de 3 días y búsqueda por todas las patentes/choferes.

## [Portal Web GSP y Backend API] - Versión `2.0.19-p6` (HOTFIX AISLADO PROD + FORWARD-PORT DEV) - Persistencia Multi-Tramo de Traslados/Retornos en OT, Campo `Horas Traslado` y Propagación Multipatente/Choferes a Matriz PMO y Contabilidad/RRHH (`SPEC-022 §11` & `SPEC-105 §9`)
- **Ambiente:** `prod` (desplegado desde línea base aislada `prod-v2.0.19` + `p1..p5`, sin arrastrar `Etapa 1`/`Etapa 2A` de DEV) & forward-port a `dev`
- **Fecha de Despliegue:** 2026-12-09
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-prod`, `/home/nodeadmin/proyectos/lean-services-gsp-prod` (PM2 ID 13) y esquema PostgreSQL `sch_leangsp_prod`
- **Requerimiento Backlog:** `REQ-1231` (`SPEC-022 §11`, `SPEC-105 §9` — Caso Testigo `GSP-2612-00132` Surlat Industrial, Puntos 16 y 17)
- **Especificación Técnica:**
  - **[Specs Maestras (`.agents/specs/22_asignacion_recursos_db_spec.md` §11, `.agents/specs/105_reportes_contabilidad_horas_combustible_y_bodega_spec.md` §9)]**:
    - Formalización de los 5 Eslabones E2E para tramos auxiliares `IDA_VUELTA`, `SOLO_IDA` y `SOLO_RETORNO`, captura explícita de `horas_plan` por Operaciones (cero fallbacks inventados), visibilidad multipatente PMO y motor jerárquico de horas/fechas/patente de Choferes de Transporte.
  - **[Backend (`asignacionRecursosController.js`, `estadoPagoController.js`)]**:
    - `guardarAsignacionOperativa` y `_obtenerResumenAsignacionesInterno`: identidad por `id_rel_equipo` en `TRASLADO_AUXILIAR` (permitiendo múltiples tramos sobre un mismo camión/chofer sin colapso), persistencia de `horas_plan` y `json_field` (`modalidad_traslado`, `tipo`, `subcategoria`, `uid_linea_comercial`, `unidad`, `cantidad`, `valor_unitario`, `is_linea_base`, `chofer_id`), registro de choferes con `orden_turno` secuencial y `json_field.id_rel_equipo`, y preservación de borradores sin patente en `ejecucion_v1.equipos_extra_borrador`.
    - `getPerspectivaContabilidad`: exposición de `equipos_patentes`, `equipos_asignados_resumen` y `personas_asignadas_resumen` para Matriz PMO; selección de `id_equipo`, `orden_turno`, `fecha_plan_ini`, `fecha_plan_fin`, `horas_plan` y `json_field` en `personasPorProyecto`; inclusión de `TRASLADO_AUXILIAR` y `PLATAFORMA` en `equiposTransporte`; y resolución por SSOT Relacional (patente exacta del chofer, fecha real según `modalidad_traslado` y `horas_plan` digitadas) cuando no exista viaje GPS válido con `fecha_salida_patio`.
  - **[Frontend (`GestorOportunidades.vue`, `MatrizSeguimientoComercial.vue`, `Torre.vue`)]**:
    - Input `Horas Traslado` (`horas_plan`), botones `+ Tramo Retorno` y `+ Agregar Camión / Tramo`, helpers `buildEquiposAuxiliaresPayload` e `hydrateEquiposExtraFromApi` en los 3 flujos de guardado y carga `/resumen`, blindaje anti-sobrescritura en `sincronizarTrasladosComerciales` y `propagarFechasPlanificadas`, y visualización/búsqueda de todas las patentes activas y choferes en Matriz PMO y Kanban.
  - **[Datafix (`sch_leangsp_prod`)]**:
    - Normalización de metadatos relacionales en `id_proyecto = 228` (`GSP-2612-00132`: `KDYS.90-1` `SOLO_IDA` `07/12` Hardy Cares; `DRCX. 62- 6` `SOLO_RETORNO` `09/12` Eduardo Mesas, con `horas_plan = NULL` para digitación de Operaciones) y enlace transversal `id_rel_equipo` en asignaciones activas de `Chofer Transporte`.

## [Portal Web GSP y Backend API] - Versión 2.0.26 (DESPLEGADA EN DEV — Sincronizada bajo FE v2.0.27 / BE v2.0.30) - Etapa 2A: Roundtrip Idempotente Cotizador CRM (`2A.1`) + Vínculo Relacional `uid_linea_comercial` <-> Patente (`2A.2`)
- **Ambiente:** `dev` (SOLO DEV — rama `feature/etapa2a-vinculo-cotizador`; sin pase a PROD)
- **Fecha de Despliegue:** 2026-12-10 *(preparada originalmente el 2026-12-09 y sincronizada en DEV junto a los módulos backend pendientes bajo la línea vigente `FE v2.0.27 / BE v2.0.30`)*
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev`, `/home/nodeadmin/proyectos/lean-services-gsp` (PM2 ID 10) y esquema PostgreSQL `sch_leangsp` (`scripts/sync_etapa2a_y_backend_dev_v2030.cjs`)
- **Requerimientos Asociados:** `REQ-1229` (`2A.1` / `SPEC-016 §29.5`), `REQ-1230` (`2A.2` / `SPEC-022 §10`, `SPEC-088 §6.8`, `SPEC-046 §13.3`, `SPEC-038 §14.3`)
- **Especificación Técnica:**
  - **[Paquete `2A.1` (`REQ-1229` — Roundtrip Idempotente CRM + `_uid` Estable)]**:
    - `GestorOportunidades.vue` (`2A.1-A..D`) y `proyectoModel.js`: generación e hidratación estable de `_uid` en `crm_v1.lineas_servicio` y `lineas_operativas_vigentes`; preservación idempotente de `Valor Fijo Diario`, `Valor Fijo Mensual`, `Hora Efectiva`, `Horas Diarias Minimas`, `Horas Mes Minimas` y `TRASLADO*` sin degradación a `Valor Fijo` cantidad `1`; resumen legible sin `× 8 hrs/día` / `× 180 hrs/mes` en tarifas fijas periódicas; Prioridad 0 por `_uid` en `_mergeAsignacionesOperativas`.
  - **[Paquete `2A.2` (`REQ-1230` — Vínculo Relacional `uid_linea_comercial` <-> Patente: Multimáquina `I15` y Relevo `I14`)]**:
    - `scripts/deploy_etapa2a_v2026_dev.cjs`: DDL aditivo (`tpry_rel_equipo.uid_linea_comercial`, `rol_nodo`, índice por `(id_proyecto, uid_linea_comercial)`) + backfill determinista sin cruces ambiguos para `sch_leangsp`.
    - `GestorOportunidades.vue` (`2A.2-A..C`) y `asignacionRecursosController.js`: exclusión de ítems sin patente (`OTROS`/`ACCESORIOS`) en `linesEquiposPrincipales`, envío y rehidratación por `uid_linea_comercial` y `id_rel_equipo`, y aislamiento por `uid_linea_comercial` del corte de fecha en relevos de OTs multimáquina.
    - `clasificadorLineasComercialesService.js`, `reportDiarioController.js`, `reportDiarioPdfService.js`, `controlVivoController.js`: Prioridad 1 por `uid_linea_comercial` en `resolverPrincipalYModalidadOT` con respaldo `SELECT re.*` seguro pre-migración.
    - `itsController.js`: Prioridad 1 por `uid_linea_comercial` en `resolverLineaEquipoComercial` y soporte de auto-inicialización para OTs multimáquina híbridas (`Horas Diarias Minimas` + `Valor Fijo`).
    - `motorValorizacionService.js` y `estadoPagoController.js`: Prioridad 0 por `uid_linea_comercial` en `conciliarEdpProyectoCanonica`, bloqueo anti-robo de patentes vinculadas y consolidación determinista de relevos `I14` (`equipos_relevo_ids`) incluso dentro de OTs multimáquina `I15`.
    - Pruebas offline (`ejecucion/backend_remoto/src/utils/__tests__/etapa2aVinculoCotizador.test.js` y `clasificadorLineasComerciales.test.js`): 100% PASS.

## [Portal Web GSP y Backend API] - Versión 2.0.25 (DEV ONLY) - Desacople Visual y Relacional E2E en Reports de Servicios a `Valor Fijo` (`SPEC-088 INV-10`)
- **Ambiente:** `dev` (SOLO DEV — sin pase a PROD)
- **Fecha de Despliegue:** 2026-12-09
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev`, `/home/nodeadmin/proyectos/lean-services-gsp` (PM2 ID 10) y esquema PostgreSQL `sch_leangsp`
- **Requerimientos Asociados:** `REQ-1228` (`SPEC-088 INV-10`)
- **Especificación Técnica:**
  - **[Spec Maestra (`.agents/specs/88_jornada_canonica_report_diario_spec.md`)]**:
    - Completitud de los 5 Eslabones E2E en `INV-10` para servicios a `Valor Fijo`: `horas_facturables = 0.00`, `horas_sobretiempo = 0.00`, `horas_minimas = 0.00`, `unidad_cobro = 'VALOR_FIJO'` preservando `horas_operadas` intactas para RRHH/viáticos.
  - **[Backend (`reportDiarioController.js`, `motorValorizacionService.js`, `clasificadorLineasComerciales.test.js`)]**:
    - Blindaje de todas las escrituras a `tedp_reporte_avance` (`guardarInicioJornada`, `ejecutarRolloverJornadasProyecto`, `guardarReportDiario`, `validarReportDiario`, `regularizarReporteManual`, `getReportContexto`) para forzar `horas_facturables = 0`, `horas_sobretiempo = 0`, `horas_minimas = 0` y `unidad_cobro = 'VALOR_FIJO'` cuando la modalidad es `'VALOR_FIJO'`, preservando `horas_operadas` para `construirLiquidacionPersonalDiaReport` e `itsController.js`.
    - En `conciliarEdpProyectoCanonica`: fuerza `hFact = 0` y `hST = 0` cuando `modalidad === 'VALOR_FIJO'` o `unidad_cobro === 'VALOR_FIJO'`, garantizando `total_horas_facturables === 0` y renderizado de `VALOR FIJO / SUMA ALZADA` en `edpPdfService.js`, con test unitario de regresión en `clasificadorLineasComerciales.test.js`.
  - **[Frontend (`ModalVisorReport.vue`, `GestorOportunidades.vue`)]**:
    - `ModalVisorReport.vue`: tarjeta #5 rotulada `📋 Modalidad de Cobro` con texto `Valor Fijo` (sin input manual en `modoAjuste`) y pie `Suma Alzada OT · Operadas Xh (RRHH)`; tarjeta #6 con `Suma Alzada OT (Sin sobretiempo)`; modal PIN FES con `Modalidad Cobro: Valor Fijo (Suma Alzada)`; `horasFacturablesCalculadas = 0`.
    - `GestorOportunidades.vue` (Sub-tab 6): `esOtValorFijoReports` y KPI `📋 Horas Operadas (RRHH)` + badge `Valor Fijo` en celda `FACTURABLES`.
  - **[Datafix `sch_leangsp`]**:
    - Saneamiento de reports activos `VALOR_FIJO` con `horas_facturables > 0` (excluyendo EDPs `FACTURADO_CONFORME`), con respaldo JSON y preservación íntegra de `horas_operadas`.

## [Backend API & BD — Asignación Operativa OT] - Versión 2.0.29 (DEV) / Patch `2.0.19-p6` (PROD) - Ampliación `VARCHAR(255)` en `rol_equipo` / `rol_asignado` y Guard Transaccional (`SPEC-022 §3`)
- **Ambiente:** `prod` & `dev`
- **Fecha de Despliegue:** 2026-12-09
- **Ruta de Despliegue:** `/home/nodeadmin/proyectos/lean-services-gsp-prod` (PM2 ID 13) y `/home/nodeadmin/proyectos/lean-services-gsp` (PM2 ID 10)
- **Requerimientos Asociados:** `REQ-1231` (`SPEC-022 §3`)
- **Especificación Técnica:**
  - **[BD (`tpry_rel_equipo`, `tpry_rel_persona`)]**: `ALTER TABLE` ampliando `rol_equipo`, `rol_asignado` y `turnos_plan` a `VARCHAR(255)` para evitar fallos `22001` en descripciones largas (`GSP-2611-00072`).
  - **[Backend (`asignacionRecursosController.js`)]**: Sanitización `.slice(0, 255)` en `guardarAsignacionOperativa`.

## [Backend API & Catálogo BD] - Versión 2.0.28 (DEV) / Patch `2.0.19-p5` (PROD) - Subcategorías Grúas Telescópicas `500 TON` a `1500 TON` (`SPEC-022 §10`)
- **Ambiente:** `prod` & `dev`
- **Fecha de Despliegue:** 2026-12-09
- **Ruta de Despliegue:** `/home/nodeadmin/proyectos/lean-services-gsp-prod` (PM2 ID 13) y `/home/nodeadmin/proyectos/lean-services-gsp` (PM2 ID 10)
- **Requerimientos Asociados:** `REQ-1229` (`SPEC-022 §10`)
- **Especificación Técnica:**
  - **[BD (`tequ_subcategoria`, `tpar_tarifa_operador`)]**: Inserción de `GRUA 500 TON` hasta `GRUA 1500 TON` bajo `GRUAS TELESCOPICAS` (`id_categoria = 40`) y referencia operador `$20.000/hr` (ref. `400 TON`).
  - **[Backend (`tequEquipoModel.js`, `tarifasOperadorService.js`)]**: Ordenamiento numérico ascendente por tonelaje en `getCategorias` y registro explícito `500`–`1500 TON` en `TARIFAS_MAESTRAS_OPERADOR`.

## [Backend API — PDF Report Diario & Anexos] - Versión 2.0.27 (DEV) / Patch `2.0.19-p4` (PROD) - Inclusión Garantizada de Adjuntos Físicos en Report, Kanban y EDP (`SPEC-088 §6.9`)
- **Ambiente:** `prod` & `dev` *(Parche quirúrgico aislado en `PROD` sobre `reportDiarioPdfService.js` y `controlVivoController.js`)*
- **Fecha de Despliegue:** 2026-12-09
- **Ruta de Despliegue:** `/home/nodeadmin/proyectos/lean-services-gsp-prod` (PM2 ID 13) y `/home/nodeadmin/proyectos/lean-services-gsp` (PM2 ID 10)
- **Requerimientos Asociados:** `REQ-1228` (`SPEC-088 §6.9`)
- **Especificación Técnica:**
  - **[Backend (`controlVivoController.js`)]**: Se elimina la escritura del adjunto crudo dentro de `tedp_reporte_avance.id_doc_pdf` (`COALESCE(id_doc_pdf, $1)`); al adjuntar un respaldo se registra en `docs_incluidos_pdf` y se invalida `id_doc_pdf = NULL` para recompilar el PDF oficial completo.
  - **[Backend (`reportDiarioPdfService.js`)]**: Se restringe el bloqueo `MISMO_ID_DOC_PDF_ACTIVO` exclusivamente a `REPORT_DIARIO` / `Report_Diario_*`, evitando descartar fotos y PDFs adjuntos (`DOCUMENTO_JORNADA`).
  - **[Datafix `sch_leangsp_prod`]**: Regeneración de `id_doc_pdf` multipágina para los 42 reports de diciembre afectados (incluido `#380` `GSP-2612-00125`).

## [Backend API — Acreditación y Credenciales QR] - Versión 2.0.24 (DEV) / Patch `2.0.19-p3` (PROD) - Resolución de Credenciales QR Públicas `/trabajador/:rut` (`SPEC-022 §9`)
- **Ambiente:** `prod` & `dev`
- **Fecha de Despliegue:** 2026-12-08
- **Ruta de Despliegue:** `/home/nodeadmin/proyectos/lean-services-gsp-prod` (PM2 ID 13) y `/home/nodeadmin/proyectos/lean-services-gsp` (PM2 ID 10)
- **Requerimientos Asociados:** `REQ-1227` (`SPEC-022 §9`)
- **Especificación Técnica:**
  - **[Backend (`acreditacionModel.js`)]**:
    - `getPersonalAcreditacion`: uso de `COALESCE(u.id_empresa, 9) = 9` para evitar que trabajadores activos sin `id_empresa` queden ocultos para nómina y QR público.
    - `getPersonalByRut`: priorización de registro `activo = true` y lectura relacional desde `tsec_certificados_persona`.
  - **[Datafix `sch_leangsp_prod`]**:
    - Consolidación de certificados y referencias operativas hacia los registros titulares activos de **José Soto (`100`)**, **Rodrigo Sepúlveda (`51`)**, **Jorge Saavedra (`87`)**, **Ernesto Ríos (`9`)**, **César Estay (`91`)** y **Daniel Sepúlveda (`8`)**, preservando 100% intactos los links QR físicos impresos.

## [Backend API — Workers] - Versión 2.0.23 (DEV) / Patch `2.0.19-p2` (PROD) - Desactivación de Worker Automático de Alertas SLA 13:00 hrs (`WORKER-SLA`)
- **Ambiente:** `prod` & `dev`
- **Fecha de Despliegue:** 2026-12-07
- **Ruta de Despliegue:** `/home/nodeadmin/proyectos/lean-services-gsp-prod` (PM2 ID 13) y `/home/nodeadmin/proyectos/lean-services-gsp` (PM2 ID 10)
- **Requerimientos Asociados:** `REQ-1226` (`SPEC-088 §6.7`)
- **Especificación Técnica:**
  - **[Backend (`index.js`, `slaAuditorService.js`)]**:
    - Desactivación por defecto del `setInterval` de `WORKER-SLA` (`13:00 hrs`, correos y WhatsApp a Jorge Ponce y Yiara Mendoza) salvo configuración explícita `ENABLE_SLA_WORKER=true`, más doble candado en `slaAuditorService.ejecutarAlertasSLA`, manteniendo operativos `WORKER-ROLLOVER` y `WORKER-MNT`.

## [Backend API — Generador PDF Report Diario] - Versión 2.0.22 (DEV) / Patch `2.0.19-p1` (PROD) - Supresión de "Total Facturable / Para Estado Pago" en PDF de Servicios a Valor Fijo (`SPEC-088 INV-10` / `GSP-2612-00130`)
- **Ambiente:** `prod` & `dev` *(Parche quirúrgico aislado en `reportDiarioPdfService.js` de PROD sin arrastrar módulos exclusivos de rama DEV)*
- **Fecha de Despliegue:** 2026-12-07
- **Ruta de Despliegue:** `/home/nodeadmin/proyectos/lean-services-gsp-prod` (PM2 ID 13) y `/home/nodeadmin/proyectos/lean-services-gsp` (PM2 ID 10), esquemas `sch_leangsp_prod` y `sch_leangsp`
- **Requerimientos Asociados:** `REQ-1225` (`SPEC-088 INV-10`)
- **Especificación Técnica:**
  - **[Backend (`reportDiarioPdfService.js`)]**:
    - Cuando `esValorFijo === true`, la tabla `3. Liquidación de Jornada y Tiempos de Servicio` reemplaza el encabezado `Total Facturable` por `Horas Operadas`, imprime `${horasOperadas} hrs` con subtítulo `Respaldo Técnico` (suprimiendo `Para Estado Pago`) y rotula `Sobretiempo` como `No aplica` (`Modalidad Valor Fijo`).
  - **[Regeneración Documental (`sch_leangsp_prod` & `sch_leangsp`)]**:
    - Limpieza de caché `id_doc_pdf = NULL` y regeneración certificada del PDF oficial de `REP-GSP-2612-00130-D1` (`#389`, Catamutún Energía) y reports `VALOR_FIJO` abiertos.

## [Portal Web GSP y Backend API] - Versión 2.0.21 - WP-1: Cierre Quirúrgico de Brechas G1..G6 en Report Diario, ITS, Motor Único y EDP
- **Ambiente:** `dev` (SOLO DEV — rama `feature/etapa1-lineas-negocio`, sin pase a PROD)
- **Fecha de Despliegue:** 2026-12-07
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev`, `/home/nodeadmin/proyectos/lean-services-gsp` (PM2 ID 10) y esquema PostgreSQL `sch_leangsp`
- **Requerimientos Asociados:** `REQ-1220` (`SPEC-088 §6.6`, `SPEC-046 §13 INV-ITS-SSOT-02`, `SPEC-038 §14 INV-EDP-24`)
- **Especificación Técnica:**
  - **[Servicio SSOT & Motor (`clasificadorLineasComercialesService.js`, `motorValorizacionService.js`, `clasificadorLineasComerciales.test.js`)]**:
    - Exposición de `lineasSecundariasVariables` (Casos `I9`/`I11`) y `sinMaquinaRaiz` (Casos `P1 id=31` Solo Rigger y `OTROS id=81`).
    - Delegación lazy (sin ciclos `require`) de `esLineaEquipoEdp` y `esLineaTrasladoEdp` al clasificador SSOT; erradicación de fallbacks `|| 8` y `Math.max(1, ...)` en contratos mensuales/fijos; soporte de `itsRow` en `esValorFijoPlano` y adicionales fijos en `detalles_pdf`.
  - **[ITS Web/PDF & Report Diario (`itsController.js`, `itsPdfService.js`, `reportDiarioController.js`, `ModalVisorReport.vue`, `ModalITS.vue`)]**:
    - Persistencia y rehidratación de `snapshot_comercial_ssot` en `tits_informe_termino.categorias_sin_costo` preservando ortogonalidad entre `valor_fijo_principal` y `valor_adicionales_fijos` en Caso `I8` y paridad PDF sin doble conteo.
    - Recálculo de `horas_facturables` y `horas_sobretiempo` al restaurar modalidad en `validarReportDiario` y eliminación de `4.0` hardcoded en `ModalVisorReport.vue`.
  - **[EDP & Contabilidad (`ModalCaratulaEDP.vue`, `estadoPagoController.js`)]**:
    - Desglose individual en `sincronizarCobroDesdeIts` para Caso `I8` (principal fijo + adicionales fijos) y Caso `I9` (secundarias variables), delegación SSOT en `buscarHorasMinimasParaReporte` y mapeo de `unidad_cobro` a etiquetas `<= 20` caracteres en `tedp_estado_pago_detalle`.

## [Portal Web GSP y Backend API] - Versión 2.0.20 - Etapa 1: Clasificador Jerárquico SSOT de Líneas Comerciales (SPEC-129) en Report Diario, ITS y EDP
- **Ambiente:** `dev` (SOLO DEV — rama `feature/etapa1-lineas-negocio` para revisión con Jorge, sin pase a PROD)
- **Fecha de Despliegue:** 2026-12-06
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev`, `/home/nodeadmin/proyectos/lean-services-gsp` (PM2 ID 10) y esquema PostgreSQL `sch_leangsp`
- **Requerimientos Asociados:** `REQ-1219` (`SPEC-016 §29`, `SPEC-088 §6.6`, `SPEC-046 §13`, `SPEC-038 §14 INV-EDP-24`, `SPEC-129`)
- **Especificación Técnica:**
  - **[Servicio SSOT & Pruebas (`clasificadorLineasComercialesService.js`, `clasificadorLineasComerciales.test.js`)]**:
    - Clasificador jerárquico único con vocabulario `SPEC-129` (`RAIZ`, `PERSONAL`, `ACCESORIO`, `TRASLADO`, `OTROS`, `HIJO_COMERCIAL`, `APOYO_OPERATIVO`), códigos de unidad cerrados (`HRS_DIA_MIN`, `HRS_MES_MIN`, `HORA_EFECTIVA`, `VALOR_FIJO`, `TRASLADO_*`, `TARIFA_KM`) y switch `MODO_CLASIFICADOR_LINEAS` (`SHADOW` / `ACTIVE`, activo en DEV).
    - Auditoría en modo sombra sobre los 214 proyectos reales clonados desde PROD antes de su activación en DEV.
  - **[Backend (`proyectoModel.js`, `reportDiarioController.js`, `reportDiarioPdfService.js`, `controlVivoController.js`, `itsController.js`, `itsPdfService.js`)]**:
    - Resolución SSOT del equipo principal operativo y de su modalidad/piso mínimo contractual (inmunidad ante líneas `PERSONAL`, `ACCESORIO` o `TRASLADO` a `VALOR_FIJO`, y ante inversión de orden comercial `I4` o caso inverso `I9`).
    - Restauración bidireccional al validar Report Diario PMO (`validarReportDiario`) y segregación explícita de `valor_adicionales_fijos` y `lineas_adicionales_fijas` en ITS y PDF ITS.
  - **[Frontend (`ModalITS.vue`, `ModalCaratulaEDP.vue`)]**:
    - Protección de `es_valor_fijo` en ITS cuando existen adicionales fijos sobre un servicio por hora, cuadratura exacta de totales ITS y preservación de líneas individuales adicionales en `sincronizarCobroDesdeIts` hacia EDP.

## [Portal Web GSP y Backend API] - Versión 2.0.19 - Homologación de Ambientes, Inclusión Garantizada de Hoja Verde en Dossier EDP/Correo y Consolidación v2.0.18 + REQ-1217
- **Ambiente:** `dev` (previo a pase controlado `prod-v2.0.19`)
- **Fecha de Despliegue:** 2026-12-05
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev`, `/home/nodeadmin/proyectos/lean-services-gsp` (PM2 ID 10) y esquema PostgreSQL `sch_leangsp`
- **Requerimientos Asociados:** `REQ-1218` (`SPEC-038 INV-EDP-10`, `SPEC-088 INV-12`), `REQ-1216`, `REQ-1217`, `SPEC-022 §8`
- **Especificación Técnica:**
  - **[Backend (`reportDiarioPdfService.js`, `edpPdfService.js`, `motorValorizacionService.js`, `estadoPagoController.js`, `reportDiarioController.js`)]**:
    - Corrección de `[ANTI-DRAFT-LOCK]` (`esBorradorReportObsoleto` y `resolverAnexosDelReporte`) para permitir hojas verdes y respaldos físicos autorizados explícitamente en `privacidad_pdf.docs_incluidos_pdf` aun cuando tengan `tipo_doc = 'REPORT_DIARIO'` o prefijo `Report_Diario_`, manteniendo bloqueo estricto contra `rep.id_doc_pdf` (bucle recursivo) y borradores digitales sin FES.
    - Alineación de `incluir_anexos_dossier = true` por defecto en emisión, auto-materialización, visor y despacho por correo de EDPs.
    - Corrección de URL de descarga PDF en `despacharEdpCliente` usando `notificacionService.getBaseUrls().BASE_URL_WEB`.
  - **[Frontend (`ModalCaratulaEDP.vue`, `GestorOportunidades.vue`, `Torre.vue`)]**:
    - `excluirAnexosDossier = ref(false)` y `formEmitirCorte.excluir_anexos_dossier = false` por defecto para incluir respaldos autorizados en Dossier EDP.
    - Vista inicial `'comercial'` para perfiles `COMERCIAL`/`ADM_COM` sin rol PMO en `Torre.vue`.
  - **[Base de Datos (`sch_leangsp`)]**:
    - `ALTER TABLE tedp_estado_pago ALTER COLUMN incluir_anexos_dossier SET DEFAULT true` + regularización de EDPs con `incluir_anexos_dossier = false`.

## [Backend API] - Versión 2.0.14 - Inmunidad de Modalidad en Report Diario ante Cotizaciones Mixtas (Grúa por Horas + Rigger/Flete Valor Fijo)
- **Ambiente:** `prod` & `dev`
- **Fecha de Despliegue:** 2026-12-04
- **Ruta de Despliegue:** `/home/nodeadmin/proyectos/lean-services-gsp-prod` (PM2 ID 13) / `lean-services-gsp` (PM2 ID 10) y esquemas PostgreSQL `sch_leangsp_prod` / `sch_leangsp`
- **Requerimientos Asociados:** `REQ-1217` (`SPEC-088 INV-9`)
- **Especificación Técnica:**
  - **[Backend (`reportDiarioController.js`)]**:
    - Incorporación de `esLineaEquipoReport` y `esUnidadFijaReport` dentro de `esModalidadValorFijoOT` para evaluar exclusivamente líneas de equipo/grúa principal, excluyendo líneas de `PERSONAL`/`RIGGER` y `TRASLADO`/`FLETE`, e impidiendo que un Rigger o Flete en `Valor Fijo` contamine la modalidad horaria (`HRS_DIA`/`HRS_MES`) y el piso mínimo contractual del Report Diario.
  - **[Datafix Transversal (`sch_leangsp_prod` & `sch_leangsp`)]**:
    - Regularización atómica con respaldo `bak_req1217_*` de los 15 reports afectados en PROD (`GSP-2612-00124 #357`, `GSP-2612-00105`, `GSP-2611-00070`, `GSP-2611-00006`) y los 9 reports en DEV.

## [Portal Web GSP y Backend API] - Versión 2.0.18 - Matriz Ejecutiva de Seguimiento Comercial Order-to-Cash (O2C), Despacho de EDP al Mandante y Cierre 4 Pilares a Biblioteca
- **Ambiente:** `prod` & `dev`
- **Fecha de Despliegue:** 2026-12-04
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-prod` y `/var/www/html/lg-gsp-dev`, `/home/nodeadmin/proyectos/lean-services-gsp-prod` (PM2 ID 13) / `lean-services-gsp` (PM2 ID 10) y esquemas PostgreSQL `sch_leangsp_prod` / `sch_leangsp`
- **Requerimientos Asociados:** `REQ-1216` (`SPEC-038` §13 `INV-EDP-23` / Minuta `2026-12-03` §2.9)
- **Especificación Técnica:**
  - **[Base de Datos (`sch_leangsp`)]**:
    - Columnas `fecha_envio_cliente`, `id_user_envio_cliente` en `tedp_estado_pago` y `archivado_biblioteca`, `fecha_archivo_biblioteca`, `id_user_archivo_biblioteca` en `tpry_proyecto`.
  - **[Backend (`estadoPagoRoutes.js`, `estadoPagoController.js`, `proyectoRoutes.js`, `proyectosController.js`, `proyectoModel.js`)]**:
    - Endpoint `POST /api/operaciones/edp/:id_edp/despachar-cliente` con candado `INV-EDP-12` y correo corporativo al mandante.
    - Endpoint `POST /api/proyectos/:id/archivar-biblioteca` exclusivo para `Yiara Mendoza` (`GSP_PROG`) y `ADMIN` con validación dura de los 4 Pilares (`Reports FES`, `ITS Concluido`, `EDP Aprobado`, `Factura DTE Saldo $0`).
    - Blindaje RBAC por cartera (`COMERCIAL`), ocultamiento de costos internos ITS para perfiles comerciales y métricas SLA/Aging en `getPerspectivaContabilidad`.
  - **[Frontend (`MatrizSeguimientoComercial.vue`, `Torre.vue`, `Sidebar.vue`, `Documentos.vue`)]**:
    - Nueva vista matricial O2C con 6 KPIs clicables de excepción, 9 columnas ejecutivas, subida de OC vía `FormData` (cero Base64), envío de EDP al cliente, unificación de la antigua Sub-vista 4 PMO y sello `Certificado 4/4` en `Documentos.vue`.

## [Portal Web GSP y Backend API] - Versión 2.0.17 - Cálculo Determinista de Líneas Manuales por Hora Directa en EDP (`CASO-20261203-01` / `EDP-118-01`)
- **Ambiente:** `prod` & `dev`
- **Fecha de Despliegue:** 2026-12-03
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-prod` y `/var/www/html/lg-gsp-dev`, `/home/nodeadmin/proyectos/lean-services-gsp-prod` (PM2 ID 13) / `lean-services-gsp` (PM2 ID 10) y esquemas PostgreSQL `sch_leangsp_prod` / `sch_leangsp`
- **Requerimientos Asociados:** `REQ-1214` (`SPEC-038` §12 `INV-EDP-22` / `CASO-20261203-01`)
- **Especificación Técnica:**
  - **[Frontend Carátula EDP (`ModalCaratulaEDP.vue`)]**:
    - Separación explícita en `calcularSubtotalLinea` para líneas con unidad de hora directa (`Horas` / `Hora Efectiva`, excluyendo `MINIMA`/`DIARIA`/`MES`), multiplicando `Math.round(valUnit * cant)` sin heredar `resumen_financiero.horas_facturables_totales`.
  - **[Backend (`estadoPagoController.js`)]**:
    - En `guardarAjustesTesoreria`, validación determinista `Math.round(cant * valU)` para líneas de hora directa antes de persistir `tedp_estado_pago_detalle`.
  - **[Datafix Producción (`sch_leangsp_prod`)]**:
    - Regularización de `EDP-118-01` (`id_edp = 57`, `GSP-2611-00061`): líneas `124, 125, 126` corregidas a `$617.500`, `$855.000`, `$855.000` (Neto `$2.947.500`, Bruto `$3.507.525`) y anulación de los 4 reports espurios `195, 239, 240, 241`.

## [Portal Web GSP y Backend API] - Versión 2.0.16 - Erradicación Total de `edp_ajustes_v1` en `tpry_proyecto.json_field`, Persistencia 100% Relacional de Borradores/Jornadas/Edición Manual y Reparación Crítica de Emisión EDP
- **Ambiente:** `prod` & `dev` (Pase a Producción Oficial Certificado)
- **Fecha de Despliegue:** 2026-12-02
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-prod` y `/var/www/html/lg-gsp-dev`, `/home/nodeadmin/proyectos/lean-services-gsp-prod` (PM2 ID 13) / `lean-services-gsp` (PM2 ID 10) y esquemas PostgreSQL `sch_leangsp_prod` / `sch_leangsp`
- **Requerimientos Asociados:** `REQ-1213` (`SPEC-038` §11 `INV-EDP-21`)
- **Especificación Técnica:**
  - **[Base de Datos Relacional (`sch_leangsp.tedp_estado_pago`)]**:
    - Incorporación de columnas `edicion_manual_lineas BOOLEAN NOT NULL DEFAULT false` y `dias_respaldados_override INTEGER NULL`, backfill de `snapshot_conciliacion_json` a columnas relacionales y migración/erradicación del 100% de `edp_ajustes_v1` en `tpry_proyecto.json_field` (`id_proyecto = 62` $\to$ `EDP-062-01` `BORRADOR`, `0` registros con `edp_ajustes_v1`).
  - **[Backend Relacional, Motor SSOT y PDF (`estadoPagoRoutes.js`, `estadoPagoController.js`, `motorValorizacionService.js`, `reportDiarioController.js`, `edpPdfService.js`)]**:
    - Corrección crítica `ReferenceError: idProyectoNum` $\to$ `idProy` en `emitirCorteEdp` y eliminación de columna inexistente `updated_at` en `actualizarConfigDossierEdp`.
    - Helper transaccional `asegurarEdpBorradorRelacional` (0% JSON en `tpry_proyecto`), nuevos endpoints `PUT /:id_edp/jornadas` y `DELETE /:id_edp/edicion-manual`, soporte `dias_respaldados_override` en fechas/PDF, sincronización `1:1` de `lineas_conciliadas` con `tedp_estado_pago_detalle` y normalización `extraerIsoDiaReporte` para cálculo exacto de días únicos.
  - **[Frontend Carátula EDP (`ModalCaratulaEDP.vue`)]**:
    - Erradicación total de referencias a `edp_ajustes_v1`, selector por checkboxes de jornadas en borrador, control `Jornadas Respaldadas`, botón `[ 🔄 Restaurar desde Cotización ]`, actualización reactiva de `id_edp` al auto-materializar y corrección de `sincronizarCobroDesdeIts` para traslados múltiples.

## [Portal Web GSP y Backend API] - Versión 2.0.15 - Desacople Estructural entre Subida de Factura DTE y Aprobación Formal FES de Contabilidad (`P1-3`)
- **Ambiente:** `prod` & `dev` (Promocionado en código PROD con `v2.0.16`, certificado E2E en DEV)
- **Fecha de Despliegue:** 2026-12-02
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-prod` y `/var/www/html/lg-gsp-dev`, `/home/nodeadmin/proyectos/lean-services-gsp-prod` (PM2 ID 13) / `lean-services-gsp` (PM2 ID 10) y esquemas PostgreSQL `sch_leangsp_prod` / `sch_leangsp`
- **Requerimientos Asociados:** `REQ-1212` (P1-3 de `REQ-1210` — `SPEC-038` §10 `INV-EDP-20`)
- **Especificación Técnica:**
  - **[Backend & Segregación de Funciones (`estadoPagoController.js`, `reportDiarioController.js`, `edpPdfService.js`)]**:
    - Helper `esUsuarioAprobadorContabilidad` y `calcularSubestadoContabilidadEdp` con conjunción ortogonal (`FACTURADO_CONFORME` exige `id_user_firma_2 IS NOT NULL` y cobertura DTE).
    - `guardarSoporteDocumentalEDP`: elimina la auto-aprobación; cuando falta firma FES de Maritza Seguel mantiene `EN_CONTABILIDAD` (`paso_actual = 2`) y notifica por correo a Contabilidad.
    - `firmarPasoEdp`: compuerta SoD fail-closed `HTTP 403 SEGREGACION_FUNCIONES_CONTA` para perfiles operativos de facturación y habilitación de firma Hito 2 tanto antes como después de subir DTEs.
    - `edpPdfService.js`: Sección 4 Columna 2 renderiza los 4 estados independientes (Aprobado+Facturado, Aprobado sin DTE, DTE Cargado pendiente firma, Pendiente).
    - Datafix SQL idempotente en `sch_leangsp`: regularizados `id_edp IN (49, 50, 52, 53)` a `EN_CONTABILIDAD` (`paso_actual = 2`).
  - **[Frontend Contabilidad & Carátula (`PerspectivaContabilidad.vue`, `ModalCaratulaEDP.vue`)]**:
    - Separación visual de `2°Conta` y carga DTE, semáforo `PENDIENTE_APROBACION_CONTA`, eliminación de auto-apertura de modal de firma al subir factura y controles contextuales por rol (`Catalina Rain` vs `Maritza Seguel`).

## [Portal Web GSP y Backend API] - Versión 2.0.14 - Soporte Integral Multi-EDP y Multi-Factura DTE por Servicio Mensual en Perspectiva Contabilidad (`P0-2`)
- **Ambiente:** `prod` & `dev` (Promocionado en código PROD con `v2.0.16`, certificado E2E en DEV)
- **Fecha de Despliegue:** 2026-12-02
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-prod` y `/var/www/html/lg-gsp-dev`, `/home/nodeadmin/proyectos/lean-services-gsp-prod` (PM2 ID 13) / `lean-services-gsp` (PM2 ID 10) y esquemas PostgreSQL `sch_leangsp_prod` / `sch_leangsp`
- **Requerimientos Asociados:** `REQ-1211` (P0-2 de `REQ-1210` — `SPEC-038` §9 `INV-EDP-19`, `SPEC-105` §8)
- **Especificación Técnica:**
  - **[Backend Contabilidad, Multi-EDP y Datafix Relacional (`estadoPagoController.js`)]**:
    - `getPerspectivaContabilidad`: exclusión estricta de `EMITIDO_INFORMATIVO` y `ANULADO`, indexación `dtesPorEdp`, enriquecimiento por cada EDP (`monto_facturado_edp`, `saldo_pendiente_edp`, `facturas_dte`, `visado_hito_1`, `habilitado_facturar_edp`), semáforo multi-EDP e imputación exacta de `factura_nro` por `ra.id_edp` en `Horas Operadores` y `Planilla SERVICIOS`.
    - `guardarSoporteDocumentalEDP`: validación fail-closed `EDP_PROYECTO_MISMATCH` y `EDP_DESTINO_REQUERIDO` cuando existen 2 o más EDPs `DE_COBRO` pendientes, con cierre exclusivo sobre `targetEdp.id_edp`.
    - Datafix SQL idempotente en `sch_leangsp`: regularización en `tedp_factura_dte` de `EDP-036-01` (folio `9911901`, `OT #36` Metco).
  - **[Frontend Perspectiva Contabilidad (`PerspectivaContabilidad.vue`)]**:
    - Opción A en tabla principal: chips individuales por EDP y sub-fila expandible con desglose completo de cortes, DTEs por EDP y acciones 1-clic (`PDF EDP`, `Carátula`, `+ Facturar EDP`).
    - Modal DTE con insignia `numero_edp` en historial y selector obligatorio de EDP destino (`formSoporte.id_edp`) con recálculo reactivo de saldo.
    - Exportación Excel de Procesos enriquecida con hoja `Detalle_EDPs_y_DTEs`.
  - **[Enrutamiento y Carátula Multi-Corte (`Torre.vue`, `ModalCaratulaEDP.vue`, `GestorOportunidades.vue`, `ControlOperativoVivo.vue`)]**:
    - Propagación de `?id_edp=` en apertura, actualización y Deep Links, más barra conmutadora de cortes en `ModalCaratulaEDP.vue`.

## [Portal Web GSP y Backend API] - Versión 2.0.13 - Categoría Rental Diario y Mensual (Sin Operador, Cobro Corrido Base 30 Días y Reportes Internos Opcionales)
- **Ambiente:** `prod` & `dev` (Pase a Producción Oficial — Web, Backend y PWA)
- **Fecha de Despliegue:** 2026-12-02
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-prod` / `lg-gsp-dev`, `/var/www/html/pwa-gsp-prod` / `pwa-gsp-dev`, `/home/nodeadmin/proyectos/lean-services-gsp-prod` (PM2 ID 13) / `lean-services-gsp` (PM2 ID 10) y esquemas PostgreSQL `sch_leangsp_prod` / `sch_leangsp`
- **Requerimientos Asociados:** `REQ-1209` (`SPEC-016` §28, `SPEC-022` §7, `SPEC-038` §8 `INV-EDP-17`, `SPEC-046` §12, `SPEC-088` §6.5 `INV-17`)
- **Especificación Técnica:**
  - **[Motor Único de Valorización y Liquidación Corrida (`motorValorizacionService.js`)]**:
    - Exportación de helpers canónicos `esLineaRental`, `esProyectoRental` y `calcularDiasCalendarioUtc`.
    - Exclusión estructural de registros con `es_reporte_interno === true` en `reportsActivos` comerciales y consultas SQL.
    - Soporte de liquidación corrida sin report diario para `Valor Fijo Diario` (`D * tarifa`) y `Valor Fijo Mensual` con regla contractual estricta `1 Mes = 30 Días` más proporcional de días extras (`(mesesComp * valUnit) + Math.round(diasExt * (valUnit / 30))`) tanto en `PARCIAL_AVANCE` como en `CIERRE_MENSUAL`.
    - Exposición de `es_rental` y `periodo_rental` con soporte de `dias_arriendo_cobrados`, `fechaCorteInicio` y `fechaCorteFin`.
  - **[Estados de Pago, PDF Oficial, ITS y Contabilidad (`estadoPagoController.js`, `edpPdfService.js`, `itsController.js`, `itsPdfService.js`)]**:
    - `emitirCorteEdp` habilita `reportes_ids: []` en OTs `RENTAL` validando `fecha_corte_inicio`/`fecha_corte_fin` y persistiendo `tedp_estado_pago.dias_arriendo_cobrados`.
    - `firmarPasoEdp`, `guardarSoporteDocumentalEDP` y `getPerspectivaContabilidad` excluyen `es_reporte_interno`, mantienen OTs en `Estado 5` durante cortes parciales/mensuales y exponen semáforo `EN_ARRIENDO_RENTAL`.
    - `edpPdfService.js` e `itsPdfService.js` excluyen reportes internos de tablas/anexos e imprimen el bloque ejecutivo de `Resumen de Período de Arriendo Corrido (Modalidad Rental — Sin Operador)`.
    - `itsController.js` hidrata automáticamente filas y totales de `Arriendo Corrido RENTAL` cuando existen 0 jornadas comerciales.
  - **[Operación, Asignación sin Operador y Reportes Internos (`reportDiarioController.js`, `asignacionRecursosController.js`, `proyectoModel.js`)]**:
    - `guardarReport` soporta `es_reporte_interno = true` cerrando en 1 paso como `REGISTRO_INTERNO` sin firma mandante.
    - `asignacionRecursosController.js` expone `es_rental`/`sin_operador` eximiendo operador titular obligatorio.
    - `proyectoModel.js` auto-cierra reportes internos en `cerrarOperacionProyecto` para evitar bloqueos `409 JORNADAS_ABIERTAS` y formatea régimen `RENTAL (Sin Operador)` y base 30 días en cotización/OT PDF.
  - **[Frontend Web & PWA (`GestorOportunidades.vue`, `EstructuradorArbolServicios.vue`, `ModalCaratulaEDP.vue`, `ModalITS.vue`, `PerspectivaContabilidad.vue`, `Torre.vue`, `ControlOperativoVivo.vue`, `ReportDiarioIzaje.vue`)]**:
    - Preventa y Estructurador con botón `+ RENTAL`, toggle `Sin Operador (Rental)` y unidades `Valor Fijo Diario`/`Valor Fijo Mensual`.
    - Emisión de EDP Rental por período sin reports con vista previa matemática en vivo base 30 días y visualización en carátula EDP, ITS, Contabilidad, Torre Kanban y Control Operativo Vivo.
    - PWA `ReportDiarioIzaje.vue` con switch `Registro Interno Administrativo (Sin firma cliente — Opcional)` y cierre administrativo en 1 paso.

## [Portal Web GSP y Backend API] - Versión 2.0.12 - Ajustes Menores: Cierre Administrativo por Servicio Interno en Contabilidad y Bloque de Datos Bancarios en Cotización PDF
- **Ambiente:** `prod` & `dev` (Pase a Producción Oficial Certificado)
- **Fecha de Despliegue:** 2026-11-30
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-prod` y `/var/www/html/lg-gsp-dev`, `/home/nodeadmin/proyectos/lean-services-gsp-prod` (PM2 ID 13) y esquemas PostgreSQL `sch_leangsp_prod` / `sch_leangsp`
- **Requerimientos Asociados:** `REQ-1208` (`SPEC-038` §7 `INV-EDP-13`, `SPEC-016` §27)
- **Especificación Técnica:**
  - **[Cierre Administrativo por Servicio Interno / Compensación Contable (`INV-EDP-13`, `estadoPagoController.js` & `PerspectivaContabilidad.vue`)]**:
    - Prohibición estricta de insertar folios DTE ficticios o facturas fantasmas en `tedp_factura_dte`.
    - Selector en modal DTE con 4ta opción `SERVICIO_INTERNO` que oculta el formulario tributario y solicita de forma obligatoria la glosa de compensación interna.
    - Actualización transaccional de `tedp_estado_pago` marcando `estado_edp = 'CERRADO_INTERNO'`, `folio_factura_erp = 'SERVICIO INTERNO'`, fecha y glosa en `observacion_devolucion`.
    - Vinculación atómica de reportes diarios huérfanos (`id_edp IS NULL -> targetEdp.id_edp`) garantizando `libres = 0` y habilitando el paso a `id_proyecto_estado = 7` (Facturado / Cerrado Administrativo).
    - En `getPerspectivaContabilidad`, recalcula `saldo_pendiente_facturar = 0` y asigna semáforo `Servicio Interno (Compensado $0)`, excluyendo el monto de la deuda pendiente de cobranza.
    - Preservación íntegra de las horas trabajadas y viáticos de operadores y riggers en las planillas de RRHH.
  - **[Bloque Canónico de Datos para Transferencia Bancaria en Cotización PDF (`SPEC-016` §27, `proyectoModel.js`)]**:
    - Recuadro formal bimodal con borde sólido insertado antes del footer confidencial en `generarCotizacionVersion`.
    - Despliegue paralelo de cuentas corrientes: Scotiabank (`3640004917`) y Santander (`92158136`), ambas bajo razón social `ARRIENDO SAN PABLO EIRL` (RUT `52.004.162-1`).
    - Pie de comprobante con correo del ejecutivo comercial asignado y copia obligatoria a `gerencia@arriendosanpablo.cl`.

## [Ecosistema GSP v2.0.11 (Portal Web & Backend)] - Desglose Contable Dual de Pensiones y Alojamiento en ITS y PDF Oficial: Costo Propio GSP vs. Gasto Reembolsable Mandante / Passthrough
- **Ambiente:** `prod` & `dev` (Paridad completa Local = DEV = PROD)
- **Fecha de Despliegue:** 2026-12-02
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-prod` y `/var/www/html/lg-gsp-dev`, `/home/nodeadmin/proyectos/lean-services-gsp-prod` (PM2 ID 13) / `lean-services-gsp` (PM2 ID 10) y esquemas PostgreSQL `sch_leangsp_prod` / `sch_leangsp`
- **Requerimientos Asociados:** `REQ-1207` (`SPEC-046` §11 `INV-PEN-01..05`)
- **Especificación Técnica:**
  - **[Pureza del Costo Propio GSP y Protección del Margen Operacional (`INV-PEN-01`, `itsController.js`)]**:
    - `tits_costo_operacional.monto_total` almacena exclusivamente el Costo Propio Neto asumido por GSP (`monto_total_gsp`).
    - Recálculo determinista en `tits_informe_termino.total_costos_operacionales`, `utilidad_bruta` y `margen_porcentaje` reflejando la rentabilidad pura de la grúa, sin castigos artificiales por gastos reembolsables mandante.
  - **[Clasificación Determinista y Soporte `MONTO_DIRECTO` (`INV-PEN-02`, `itsController.js`, `ModalITS.vue`)]**:
    - Helper `calcularDesgloseFilaPension(row, crmPensiones)` que clasifica cada sub-concepto según `crm_pensiones`.
    - Soporte completo para registros consolidados de compras / órdenes de compra (`MONTO_DIRECTO`, ej. `OC-994` de Inarco en OT 35).
    - Invariante de cuadratura: $\text{monto\_egreso\_terreno} = \text{monto\_total\_gsp} + \text{monto\_total\_cliente}$.
  - **[Prohibición de Supresión y Paridad en PDF Oficial (`INV-PEN-03` & `INV-PEN-04`, `itsPdfService.js`)]**:
    - Fila visible y computable en PDF si `_pen.egreso > 0`.
    - Bloque de Pensiones enriquecido con columnas duales `Costo GSP ($)` y `Mandante ($)`, etiquetas contextuales `(GSP)` / `(Mandante)`, y `<tfoot>` con sumatoria por columnas.
    - Cuadro B (Resumen de Costos Operacionales) presenta `4. Pensiones y Alojamiento (Cargo GSP)`, sub-fila subordinada `↳ Pensiones a Reembolsar Mandante (OC)` y líneas de conciliación `GASTOS REEMBOLSABLES MANDANTE` y `TOTAL EGRESOS DESEMBOLSADOS TERRENO`.
  - **[Consola Web Reactiva (`ModalITS.vue`)]**:
    - Cabecera Sección 3 con desglose triple en vivo: `Costo GSP: $X` · `Reembolsable Mandante (OC): $Y` · `Total Egresos Terreno: $Z`.
    - Tabla dinámica con pie `<tfoot>` totalizador y mensaje explicativo esmeralda.
    - Cuadro de P&L B con conciliación passthrough sin distorsión de utilidad ni margen.

## [Ecosistema GSP v2.0.10 (Portal Web & Backend)] - Gobernanza de Cierre Operativo Explícito y Desacoplamiento Administrativo (OT / EDP / ITS / RRHH)
- **Ambiente:** `prod` & `dev` (Código alineado en PROD con `v2.0.16`, certificado E2E en DEV)
- **Fecha de Despliegue:** 2026-12-02
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-prod` y `/var/www/html/lg-gsp-dev`, `/home/nodeadmin/proyectos/lean-services-gsp-prod` (PM2 ID 13) / `lean-services-gsp` (PM2 ID 10) y esquemas PostgreSQL `sch_leangsp_prod` / `sch_leangsp`
- **Requerimientos Asociados:** `REQ-1206` (`SPEC-020` §7 `INV-CIERRE-01..04`, `SPEC-035`, `SPEC-038` v3.3.0 `INV-EDP-04` & `INV-EDP-16`, `SPEC-046` §2.1 & §6.3, `SPEC-142`)
- **Especificación Técnica:**
  - **[Permanencia Determinista en Ejecución y Prohibición de Heurísticas (`SPEC-020` `INV-CIERRE-01` & `INV-CIERRE-02`, `Torre.vue`)]**:
    - Toda OT en `id_proyecto_estado = 5` permanece en la Columna de Ejecución / Faena durante toda la vigencia física del servicio, prohibiéndose transicionar o proyectar `Estado 5 -> 6/7` por expiración de `fecha_plan_fin`, cuota `duracion_plan`, retorno de equipo en `tequ_log_desplazamiento`, borradores de ITS o facturación DTE parcial/mensual.
    - Regla determinista `esFinalizadoOperacional(p)` y píldora discreta de EDPs emitidos/facturados en la Columna de Ejecución mientras la OT sigue activa.
  - **[Únicas Dos Vías Válidas de Cierre Operativo (`SPEC-020` `INV-CIERRE-03`, `SPEC-046`, `SPEC-142`)]**:
    - **Vía A (Acción Operativa Explícita):** `POST /api/proyectos/:id/cerrar-operacion` (Operaciones/PMO/Admin) validando 0 jornadas `JORNADA_EN_CURSO` (`409 Conflict`), persistiendo `json_field.ejecucion_v1.cierre_operativo`, finalizando asignaciones en `tpry_rel_equipo`, liberando equipos sin otra OT activa en `Estado 5` y cerrando viajes pendientes; más `POST /api/proyectos/:id/reabrir-operacion` por excepción (Admin / Jefatura Operaciones, motivo $\ge 10$ caracteres, bloqueado si ITS `CONCLUIDO`).
    - **Vía B (ITS Definitivo):** Exclusivamente la firma electrónica FES del Paso 3 (`estado_its = 'CONCLUIDO'`) eleva la OT a `Estado 6`; estados preliminares del ITS (`BORRADOR`, `EN_CORRECCION`, `EN_REVISION_OPERACIONES`, `EN_REVISION_CONTABILIDAD`) son puramente analíticos.
  - **[Desacoplamiento de Retorno Individual por Equipo (`SPEC-035`, `viajeModel.registrarLlegada`)]**:
    - El arribo `RETORNO` libera únicamente al equipo individual (`DISPONIBLE` en `tequ_equipo`) y registra `ejecucion_v1.ultimo_retorno_equipo`, sin mutar jamás `tpry_proyecto.id_proyecto_estado = 6`.
  - **[Desacoplamiento Administrativo EDP y Facturación DTE (`SPEC-038` v3.3.0 `INV-EDP-04` & `INV-EDP-16`, `estadoPagoController.js`, `GestorOportunidades.vue`, `ModalCaratulaEDP.vue`)]**:
    - `CIERRE_MENSUAL` y `PARCIAL_AVANCE` establecen `cerrar_ot_al_facturar = false` por defecto (`TERMINO_ANTICIPADO` mantiene `true`). Al facturar conforme (`FACTURADO_CONFORME`), si la OT sigue en `Estado 5` y `!cerrar_ot_al_facturar`, permanece en `Estado 5` aunque existan `0` reports libres.
    - Guardas en `emitirCorteEdp`, `firmarPasoEdp` y `guardarSoporteDocumentalEDP`, switch desmarcado por defecto en `GestorOportunidades.vue` y badge `OT Activa en Faena (Este EDP no cierra la operación)` en `ModalCaratulaEDP.vue`.

## [Ecosistema GSP v2.0.9 (Portal Web & Backend)] - Estandarización y Completitud Relacional de Exportaciones Contabilidad/RRHH: Inclusión de Riggers Asignados sin Reporte, Chóferes de Tracto/Cama Baja y Cálculo Canónico de Horas Viático
- **Ambiente:** `dev` (Certificación E2E Pre-Producción) y `prod`
- **Fecha de Despliegue:** 2026-11-30 10:35:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev`, `/home/nodeadmin/proyectos/lean-services-gsp` (PM2 ID 10) y esquemas PostgreSQL `sch_leangsp` / `sch_leangsp_prod`
- **Requerimientos Asociados:** `REQ-1205` (`SPEC-105` v2.1 §2.4, §5, §6)
- **Especificación Técnica:**
  - **[Inclusión Relacional Obligatoria de Riggers Asignados (`SPEC-105` §2.4, `estadoPagoController.js`)]**:
    - Cruce estructural con `tpry_rel_persona`: todo trabajador con rol de Rigger asignado a una OT activa figura en la sábana general de servicios (`hojaServicios`), en el detalle de jornadas (`detalleJornadasPersonal`) y en la hoja de viáticos (`hojaViaticos`), erradicando la omisión por valor `NULL` en `tedp_reporte_avance.id_user_rigger` (casos testigo José Arriagada en OT 63 / Negocio 21 y OT 74 / Negocio 28).
  - **[Incorporación de Chóferes y Flota de Transporte Tractos/Camas Bajas (`SPEC-105` §2.4, `estadoPagoController.js`)]**:
    - Extracción de dotación de chóferes y equipos de apoyo logístico desde `tpry_rel_persona` y `tpry_rel_equipo` cruzando con `tequ_log_desplazamiento` y fechas de faena, garantizando la presencia de chóferes como Luis Mercado y tractos como `RWJL.23-K` (caso testigo Negocio 47 / OT 97) en las planillas de Contabilidad antes de cualquier discriminación de datos.
  - **[Fórmula Canónica de Horas de Viático y Columnas de Pago (`SPEC-105` §2.4, `estadoPagoController.js`, `PerspectivaContabilidad.vue`)]**:
    - Implementación de la fórmula acordada con Dirección de Operaciones: $\text{Horas Viático} = \text{Hora Término Faena} - \text{Hora Llegada Faena} - \text{Tiempo Colación}$.
    - Incorporación de las columnas `Horas Viático` y `Valor Viático` en la exportación Excel (`SERVICIOS_{fecha}.xlsx` y `Horas_Operadores_{fecha}.xlsx`) sobre reportes validados PMO sin supeditar al cierre del ITS.
  - **[Preservación Intacta de Interfaz de Usuario (`SPEC-105` §2.4, `PerspectivaContabilidad.vue`)]**:
    - Mantenimiento estricto de los botones y vistas de `PerspectivaContabilidad.vue` según la orden explícita del usuario (exclusión de punto D).

## [Ecosistema GSP v2.0.8 (Portal Web, PWA & Backend)] - Estabilización Integral Post-Feedback Operaciones: Paridad 1:1 Personal en PDF ITS, Desglose Comercial EDP, Folio Único `REP-{OT}-D{Día}`, Doble Candado RRHH/EDP, Edición de Fechas, Rollover `12h` Nocturno y Despacho `Opt-In`
- **Ambiente:** `dev` (Certificación E2E Pre-Producción)
- **Fecha de Despliegue:** 2026-11-28 17:35:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev`, `/var/www/html/pwa-gsp-dev`, `/home/nodeadmin/proyectos/lean-services-gsp` (PM2 ID 10) y esquema PostgreSQL `sch_leangsp`
- **Requerimientos Asociados:** `REQ-1203` (`SPEC-046` §10, `SPEC-038` v3.2.0 `INV-EDP-14..15`, `SPEC-088` §6 `INV-13..16`, `SPEC-066` §5.2, `SPEC-140` v2.0)
- **Especificación Técnica:**
  - **[Paridad 1:1 de Personal Asignado entre Modal ITS y PDF Oficial (`SPEC-046` §10.1, `itsController.js`, `itsPdfService.js`)]**:
    - Recolección multi-operador/conductor/rigger deduplicada (`.filter(...)`) y Regla Cero Huérfanos para garantizar que el 100% de las personas visibles en `asignaciones.personal` se impriman en el PDF del ITS.
  - **[Restauración de Desglose Horario, Subtítulo Comercial y Saneamiento de `1.00 GL` en EDP (`SPEC-038` `INV-EDP-14`, `motorValorizacionService.js`, `estadoPagoController.js`, `edpPdfService.js`, `ModalCaratulaEDP.vue`)]**:
    - Preservación y auto-reparación de glosas comerciales descriptivas (`${tipo} — ${subcategoria}` + subtítulo `${descripcion}`), unidad `Horas`, cantidad `${hrs} hrs` y tarifa unitaria `$/hr`, erradicando filas placeholder genéricas `1.00 GL`.
  - **[Folio Canónico Único `REP-{OT}-D{Día}` (`SPEC-088` `INV-13`, `reportDiarioController.js`, `reportDiarioPdfService.js`, `itsController.js`, `ModalITS.vue`, `ModalVisorReport.vue`)]**:
    - Unificación de la nomenclatura del Report Diario en encabezado PDF, sello operativo inferior, visor web y tabla Sección 2 del ITS, más normalización SQL en `tits_jornada_detalle`.
  - **[Doble Candado Independiente Comercial EDP vs. Costos ITS + Sincronización Transaccional (`SPEC-088` `INV-14`, `reportDiarioController.js`, `ModalVisorReport.vue`)]**:
    - Desacople entre `candado_comercial_edp` (protege horas/cobro al cliente) y `candado_costos_its` (gobierna Sección 3 RRHH/flete/viáticos hasta el cierre contable del ITS), permitiendo guardar con PIN FES y propagando automáticamente los costos al ITS abierto.
  - **[Edición Gobernada de Fechas en Report Diario y Carátula EDP (`SPEC-088` `INV-15` & `SPEC-038` `INV-EDP-15`)]**:
    - Habilitación de `<input type="date">` para `fecha_reporte` en `ModalVisorReport.vue` (con reenumeración segura `1..N`) y endpoint `PUT /api/operaciones/edp/:id_edp/fechas` para `fecha_emision`, `fecha_corte_inicio` y `fecha_corte_fin` en `ModalCaratulaEDP.vue` sin desfase UTC.
  - **[Rollover Automático por Tope de Turno de `12 Horas` y Protección de Turnos Nocturnos (`SPEC-088` `INV-16`, `reportDiarioController.js`, `ReportDiarioIzaje.vue`, `Surveys.vue`, `ControlOperativoVivo.vue`)]**:
    - Jornadas activas `< 12 horas` desde su inicio permanecen 100% abiertas al cruzar medianoche (soportando cálculo `+1 día` ej. `21:00 -> 08:00`); jornadas `>= 12 horas` y días previos omitidos pasan a `CERRADO_POR_DEFECTO` sin bloqueos `409` en la PWA.
  - **[Despacho Discrecional `Opt-In` al Mandante (`SPEC-140` v2.0, `ModalVisorReport.vue`, `reportDiarioController.js`)]**:
    - Casillas de Correo y WhatsApp separadas e inicializadas siempre en `false` por defecto, más endpoint manual diferido `POST /api/operaciones/report/:id/despachar-cliente`.

## [Portal Web GSP & Backend v2.0.7] - Contingencia Urgente Cierre Mensual: Edición Libre Integral en ITS y Sincronización 1-Clic en Estados de Pago (EDP)
- **Ambiente:** `prod` & `dev`
- **Fecha de Despliegue:** 2026-11-27 18:22:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-prod`, `/var/www/html/lg-gsp-dev`, `/home/nodeadmin/proyectos/lean-services-gsp-prod` (PM2 ID 13), `/home/nodeadmin/proyectos/lean-services-gsp` (PM2 ID 10) y esquemas PostgreSQL `sch_leangsp_prod` y `sch_leangsp`
- **Requerimientos Asociados:** `REQ-1202` (`SPEC-046` Sección 9, `SPEC-038` v3.1.0 `INV-EDP-13`, `INV-ITS-100PCT`)
- **Especificación Técnica:**
  - **[Erradicación de Candados y Ceros Forzados en ITS (`REQ-1202`, `ModalITS.vue`, `itsController.js`, `itsPdfService.js`)]**:
    - Parámetros simultáneos de tarificación en Sección 1: habilitación editable conjunta de `Horas Mínimas`, `Valor Hora`, `Valor Fijo` y `Valor Flete` sin exclusión mutua.
    - Subtotales libres por jornada en Sección 2: imputación de montos directos (`j.subtotal_manual`) en camiones, apoyos y fijos sin forzar ceros en filas 2..N.
    - Glosas personalizadas por fila (`glosa_fila`) con persistencia en `categorias_sin_costo.edicion_libre_v1.glosas_filas` y renderizado nítido en Web y PDF oficial de ITS.
    - Cuadratura exacta de 3 bolsas de ingreso (`total_ingresos_horas`, `total_ingresos_fijo`, `total_ingresos_fletes`) sumando siempre al `100.0%` sin saldos residuales ni textos engañosos.
  - **[Sincronización 1-Clic y Edición Completa de Líneas en EDP (`REQ-1202`, `ModalCaratulaEDP.vue`, `estadoPagoController.js`, `edpPdfService.js`)]**:
    - Apertura de gobernanza RBAC en `guardarAjustesTesoreria`: habilitación de Control de Gestión (Yiara Mendoza, `id_user = 65`) y Operaciones (Jorge Ponce, `jponce@`) para modificar y ajustar líneas de cobro.
    - Botón `[ 📥 Sincronizar cobro desde ITS ]` en Carátula EDP para trasladar instantáneamente los montos y glosas del ITS aprobado a las líneas del Estado de Pago.
    - Editor libre de líneas: agregar (`+`), eliminar (papelera), editar glosas, unidad, cantidad, precio unitario y subtotal manual.
    - Persistencia relacional en `tedp_estado_pago_detalle` y actualización de cabecera en `tedp_estado_pago` con bandera `snapshot_conciliacion_json->'edicion_manual_lineas' = true`, respetada íntegramente por el generador de PDF Dossier (`generarPdfEdp`).
  - **[Certificación Empírica E2E Caso Testigo Proyecto 62 (`GSP-2611-00020`)]**:
    - Fila 1 Grúa 55 ton: `$250.000` (Fijo).
    - Fila 2 Rampla traslado 2 contenedores: `$200.000` (Flete).
    - Fila 3 Camión plano apoyo 1 contenedor: `$200.000` (Apoyo).
    - Total verificado: `$650.000` al 100%, generación de PDF ITS y Dossier EDP ejecutados con éxito vía `wkhtmltopdf` en servidor DEV.

## [Ecosistema GSP v2.0.6] - Pase Oficial a Producción: Migración Relacional EDP (Grupo 1 y 2), Dossier Ejecutivo sin Anexos, Consistencia 100% en Fletes, RBAC Comercial Pre-Hito 1 FES y Saneamiento de Cola de Viajes PWA
- **Ambiente:** `prod` y `dev`
- **Fecha de Despliegue:** 2026-11-26 21:05:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-prod`, `/var/www/html/pwa-gsp`, `/home/nodeadmin/proyectos/lean-services-gsp-prod` y esquemas PostgreSQL `sch_leangsp_prod` y `sch_leangsp`
- **Requerimientos Asociados:** `REQ-1198` (`SPEC-038`, `SPEC-088`), `REQ-1199` (`SPEC-038`), `REQ-1200` (`SPEC-038`), `REQ-1201` (`SPEC-029`, `SPEC-142`)
- **Especificación Técnica:**
  - **[Migración Relacional Estructural EDP y Purga JSON (`SPEC-141`, `SPEC-038` - `INV-EDP-07..12`)]**:
    - Materialización completa de 12 EDPs que vivían en JSON puro (`tpry_proyecto.json_field`) hacia tablas relacionales (`tedp_estado_pago`, `tedp_estado_pago_detalle`, `tedp_estado_pago_reporte`, `tedp_factura_dte`). Total en producción: 30 EDPs relacionales, 69 reportes vinculados, 12 DTEs enlazados.
    - Purga limpia y definitiva de llaves residuales en `json_field`.
  - **[Control Discrecional de Anexos en Dossier EDP (`REQ-1198`, `INV-EDP-10`, `INV-12`)]**:
    - Modo Ejecutivo con checkbox `[✓] Excluir respaldos escaneados y adjuntos secundarios (Dossier Ejecutivo para Cliente)` (marcado por defecto).
    - Endpoint `PUT /api/operaciones/edp/:id/config-dossier` para persistir la preferencia en `tedp_estado_pago.incluir_anexos_dossier`.
    - Generador de Dossier fusiona carátula formal con reportes en 1 página limpia (sin firmas redundantes ni anexos secundarios), suprimiendo borradores obsoletos.
  - **[Erradicación de Regla 50/50 en Traslados/Fletes (`REQ-1199`, `INV-EDP-11`)]**:
    - Eliminación de la imputación fraccionada `0.5`. Todo flete/traslado devenga al 100% pactado cuando `incluir_traslado = true`.
  - **[Gobernanza RBAC Comercial Pre-Hito 1 FES (`REQ-1200`, `INV-EDP-12`)]**:
    - Bloqueo en UI y backend con `HTTP 403 EDP_NO_VISADO` para perfil comercial en EDPs borrador sin visación de Control de Gestión (Yiara Mendoza).
  - **[Saneamiento de Cola de Viajes PWA y Precedencia Diaria (`REQ-1201`, `INV-VIAJE-01..04`)]**:
    - Precedencia cronológica en PWA: viajes `IDA` del día actual tienen prioridad sobre retornos pendientes.
    - Cierre administrativo PMO en 1 clic (`POST /api/operaciones/viaje/cerrar-administrativo/:id_log`). Saneamiento total de 7 viajes zombies en base de datos.

## [Portal Web GSP & Backend v2.0.5] - Resolución Integral de Casos EDP y PMO: Liberación de Correlativo en Anulación de Reports, Consistencia Web de Traslados y Aislamiento de Deducciones en Avance Parcial
- **Ambiente:** `dev` (Bloqueo de Producción activo por instrucción expresa)
- **Fecha de Despliegue:** 2026-11-26 09:35:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev`, `/home/nodeadmin/proyectos/lean-services-gsp` y esquema PostgreSQL `sch_leangsp`
- **Requerimientos Asociados:** `REQ-1197` (`SPEC-038`, `SPEC-142`)
- **Especificación Técnica:**
  - **[Liberación de Correlativo y Reenumeración Segura en Anulación de Reports — Caso 1 OT 0004 (`REQ-1197`, `controlVivoController.js`, `reportDiarioController.js`, `SPEC-142` - `INV-ANUL-01`)]**:
    - Erradicación definitiva del error `23505 (unique_violation)` sobre la restricción `uq_tedp_proyecto_dia_equipo` al anular reports desde Torre de Control PMO o Visor de Report.
    - Seteo obligatorio de `dia_correlativo = NULL` en reportes con `estado_reporte = 'ANULADO'`, preservando el correlativo ordinal previo en auditoría forense (`ajustes_analista->'anulacion_pmo'->'dia_correlativo_previo'`).
    - Despeje mediante offset negativo temporal (`dia_correlativo = -id_reporte_avance`) antes de ejecutar el re-ranking de $1..N$ con `ROW_NUMBER()`, garantizando anulación y reordenamiento libre de colisiones.
  - **[Consistencia y Proyección Relacional de Traslados en Carátula Web — Caso 2 OT 135 (`REQ-1197`, `reportDiarioController.js`, `motorValorizacionService.js`, `SPEC-038` - `INV-EDP-08`)]**:
    - Incorporación de `e.incluir_traslado` en la consulta `SELECT` sobre `tedp_estado_pago` en `getResumenEDP`.
    - Transmisión obligatoria del parámetro `incluirTraslado` hacia `calcularLiquidacionProyecto`, suprimiendo líneas de flete/traslado en la Carátula Web (`ModalCaratulaEDP.vue`) cuando el corte fue emitido desmarcando el flete logístico ($200.000 neto devengado vs $450.000 con flete).
  - **[Aislamiento de Deducciones en Modalidad Avance Parcial — Caso 3 Inarco EDP-027-08 (`REQ-1197`, `motorValorizacionService.js`, `edpPdfService.js`, `estadoPagoController.js`, `ModalCaratulaEDP.vue`, `SPEC-038` - `INV-EDP-09`)]**:
    - En modalidad `PARCIAL_AVANCE`, anulación total de deducciones de EDPs anteriores (`montoDescuentoEdpAnteriores = 0`) y fijación de `montoAcumuladoObraNeto = totalNetoCalculado`.
    - Condicionamiento estricto del bloque de deducciones históricas en PDF a la modalidad `CIERRE_MENSUAL`. En `PARCIAL_AVANCE`, el PDF oficial imprime exclusivamente la línea devengada del corte ($1.750.000 neto), IVA 19% ($332.500) y Total Bruto ($2.082.500), sin arrastrar deducciones de EDPs previos ni acumulados confusos de faena.
    - En la Carátula Web, ocultamiento automático de la tarjeta superior de deducciones y del bloque acumulativo en el pie de tabla de servicios conciliados.

## [Portal Web GSP & Backend v2.0.5] - Reparación Estructural Generador de Anexos RH (Caso Rosen / LG-Storage), Cierre Mensual RRHH con Horas Validadas FES Yiara y Descarga Excel Revisión Omar
- **Ambiente:** `dev` (Bloqueo de Producción activo por instrucción expresa)
- **Fecha de Despliegue:** 2026-11-24 23:00:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev`, `/home/nodeadmin/proyectos/lean-services-gsp` y esquema PostgreSQL `sch_leangsp`
- **Requerimientos Asociados:** `REQ-1193` (`SPEC-144`), `REQ-1194` (`SPEC-144`)
- **Especificación Técnica:**
  - **[Reparación Estructural Generador de Anexos RH — Caso Rosen y LG-Storage (`REQ-1193`, `estadoPagoController.js`, `PerspectivaContabilidad.vue`)]**:
    - Erradicación de errores en cascada PostgreSQL `42846` (incompatibilidad de tipos json/jsonb en concatenación) y `23505` (violación de clave única por colisión de secuencias en `tsec_certificados_persona`).
    - Eliminado el bloqueo por truncamiento de `name_doc_orig` VARCHAR(100) al registrar el documento físico en `tfmg_file` siguiendo el estándar canónico `LG-Storage`.
    - Resincronización automática idempotente y saneamiento de tipo documental `'Anexo de Contrato de Trabajo (Cambio de Obra)'` en `tsec_tipos_certificado_persona`.
    - En `PerspectivaContabilidad.vue` (Submenú 6 - RH), prevención de bloqueo de popups de Chrome/Edge mediante apertura previa sincrónica de ventana con template corporativo y redirección limpia al stream del PDF (`resolverUrlArchivo`). Detección automática y píldoras clicables para autocompletar con 1 solo clic la tripulación asignada a la OT (`tpry_rel_persona`).
  - **[Cierre Mensual RRHH con Horas Validadas FES Yiara y Descarga Excel Revisión Omar (`REQ-1194`, `PerspectivaContabilidad.vue`, `estadoPagoController.js`)]**:
    - Integración de selector de 3 estados para validación FES de Control de Gestión (`Solo Validados (Firma Yiara)` por defecto, `Pendientes`, `Todos`) en Submenú 2 (Operadores y Tripulación), sincronizando KPIs, consolidado por trabajador y descargas.
    - Banner interactivo de alerta ámbar ante presencia de jornadas pendientes de validación FES por Yiara Mendoza con botón de retorno rápido.
    - Consumo estricto de horas reales de faena (`horas_maq_reales ?? horas_maq`) respetando horas devengadas en terreno.
    - Generador y exportador exacto `exportarExcelFormatoOmarRRHH` (.xlsx) clonando fielmente la estructura física de `Horas Operadores.xlsx`: Hoja 1 (`Consolidado_RRHH`) ejecutiva y hojas individuales por trabajador con fórmulas dinámicas (`Col L = Col I * Col E`), totales SUM, matriz resumen de faena por patente/tarifa y columnas preparadas para impresión y ajuste manual de sobretiempos y horas dobles por Omar Ghiselini.

## [Portal Web GSP, Backend & PWA v2.0.4] - Motor Valor Fijo Piso Cero, Gobernanza Temporal de Flota en Reportes, Depuración ITS y Despacho Omnicanal Mandante
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-11-23 22:30:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev`, `/var/www/html/pwa-gsp-dev`, `/home/nodeadmin/proyectos/lean-services-gsp` y esquema PostgreSQL `sch_leangsp`
- **Requerimientos Asociados:** `REQ-1191` (`SPEC-140`), `REQ-1192` (`SPEC-088`, `SPEC-022`, `SPEC-125`)
- **Especificación Técnica:**
  - **[Motor de Contratación Valor Fijo (`reportDiarioController.js`, `reportDiarioPdfService.js`)]**: Implementada resolución rigurosa de modalidad de cobro `VALOR_FIJO` / `SUMA_ALZADA`. Erradicado el piso forzado hardcodeado de 8.0 horas (`piso = 0.00`, `unidad_cobro = 'VALOR_FIJO'`). En el PDF oficial de Report Diario, se muestra formalmente "Sin mínimo diario (Modalidad: Valor Fijo — Suma alzada pactada en OT)" y horas mínimas `0.00`.
  - **[Gobernanza Temporal de Asignación de Flota (`reportDiarioController.js`, `ModalVisorReport.vue`, `ReportDiarioIzaje.vue`)]**: Filtrado estricto por período `[fecha_plan_ini, fecha_plan_fin]` según la `fecha_reporte`. En `ModalVisorReport.vue` (Momento 3), se incorpora selector editable de flota activa para rectificación por PMO con firma FES, vinculando relacionalmente en `tpry_rel_equipo` y actualizando trazabilidad en `ajustes_analista`. En PWA, recarga reactiva de contexto al cambiar fecha en Fase 1.
  - **[Motor de Consolidación ITS (`itsController.js`)]**: Exclusión determinista de trayectos cancelados/anulados (`estado_trayecto NOT IN ('CANCELADO', 'ANULADO')`) y de equipos sustituidos/cancelados en `tpry_rel_equipo`, garantizando conteo unificado y fidelidad de maquinaria operativa.
  - **[Despacho Omnicanal Mandante (`reportDiarioController.js`, `ModalVisorReport.vue`, `notificacionService.js`)]**: Panel interactivo en `ModalVisorReport.vue` con checkbox `[x] Enviar copia oficial al Mandante`, input de correo prellenado desde CRM de preventa y badge de WhatsApp. Al firmar con PIN FES, despacho dual resiliente (Email B2B con PDF adjunto + WhatsApp con link seguro de descarga), con intercepción sandbox en DEV (`sgajardoc@gmail.com` y `+56936483259`) y persistencia auditable en `ajustes_analista.despacho_mandante`.

## [Portal Web GSP & Backend v2.0.3] - Estados de Pago Parciales, Trazabilidad de Días Liquidados en Web, Inmutabilidad de Reportes y Carátula Acumulativa Transparente
- **Ambiente:** `prod` & `dev`
- **Fecha de Despliegue:** 2026-11-23 18:30:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-prod`, `/var/www/html/lg-gsp-dev`, `/home/nodeadmin/proyectos/lean-services-gsp-prod`, `/home/nodeadmin/proyectos/lean-services-gsp` y esquemas PostgreSQL `sch_leangsp_prod` y `sch_leangsp`
- **Requerimientos Asociados:** `REQ-1190` (`SPEC-139`)
- **Especificación Técnica:** Arquitectura y lógica end-to-end para Estados de Pago Parciales, conciliación multi-corte y trazabilidad de jornadas:
  - **[Base de Datos (`sch_leangsp`)]**: Incorporadas 13 columnas en `sch_leangsp.tedp_estado_pago` (`correlativo_edp`, `tipo_emision`, `cerrar_ot_al_facturar`, `excepcion_piso_minimo`, `motivo_excepcion`, `dias_liquidados`, `horas_periodo`, `horas_acumuladas_fecha`, `monto_acumulado_obra_neto`, `monto_descuento_edp_anteriores`, `edps_anteriores_json`, `flujo_fes_json`, `snapshot_conciliacion_json`), índice relacional `idx_tedp_reporte_avance_id_edp` e índice de unicidad activa `uq_tedp_proy_numero_activo`.
  - **[Motor de Valorización (`motorValorizacionService.js`)]**: Soporte canónico para `PARCIAL_AVANCE` (cobro estricto de horas reales trabajadas sin piso mínimo mensual de 180 hrs), deducción acumulativa de EDPs previos facturados (`monto_descuento_edp_anteriores`), y preservación estricta de modalidades `Valor Fijo`, `GRUPO_A_COBRO_UNICO` y `TRASLADOS 50/50`.
  - **[Controladores Backend (`estadoPagoController.js`, `reportDiarioController.js`, `controlVivoController.js`)]**: Nuevos endpoints `POST /api/operaciones/edp/emitir-corte` y `POST /api/operaciones/edp/:id_edp/anular-borrador`. Candado duro de inmutabilidad (`HTTP 409 Conflict`) ante intentos de editar o mutar reportes vinculados a un EDP activo. En Hito 2 de firmas FES (Contabilidad), las emisiones de `PARCIAL_AVANCE` mantienen la OT activa (`id_proyecto_estado = 6`), cerrándola únicamente en cortes finales o cierres mensuales.
  - **[Frontend CRM & Control de Gestión (`GestorOportunidades.vue`)]**:
    1. Sub-tab 6: Barra de filtros rápidos EDP (`Todos`, `⚪ Disponibles`, `🟢 Con EDP`), selector múltiple de jornadas disponibles y botón CTA reactivo `[ ⚡ Emitir Corte / Estado de Pago (X Días) ]`.
    2. Tabla de reports: Columna `Estado de Pago (EDP)` con chips interactivos (`🟢 Facturado`, `🔵 En Contabilidad`, `🟡 Borrador`) con enlace directo a la carátula y checkboxes para jornadas disponibles.
    3. Sub-tab 7: Tira horizontal multi-EDP con navegación entre cortes y pie de tabla `<tfoot>` con desglose acumulativo transparente (`Subtotal Acumulado Obra` - `Deducción EDPs Anteriores` = `Saldo Neto Período`).
    4. Modal `modalEmitirCorteEDP`: Resumen previo de días/horas y selección de modalidad (`Avance Parcial`, `Cierre Mensual`, `Término Anticipado` con motivo obligatorio).
  - **[Carátula y Visores (`ModalCaratulaEDP.vue`, `ModalVisorReport.vue`)]**: Badges de modalidad en cabecera, cuadro acumulativo transparente en tarjetas y pie de tabla, botón de acción `[ 🗑️ Anular Borrador y Liberar Días ]` para EDPs no facturados, y badge de inmutabilidad `🔒 Liquidado en EDP` en el visor de report diario con bloqueo del modo edición.

## [Portal Web GSP & Backend v2.0.2] - Optimización O(1) de Flota Gantt, Hotfix Anexo de Contrato RH y Modo Estructurador Clásico Exclusivo
- **Ambiente:** `prod` & `dev`
- **Fecha de Despliegue:** 2026-11-21 23:59:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-prod`, `/var/www/html/lg-gsp-dev`, `/home/nodeadmin/proyectos/lean-services-gsp-prod` y `/home/nodeadmin/proyectos/lean-services-gsp`
- **Requerimientos Asociados:** `REQ-1188`
- **Especificación Técnica:** Estabilización y rendimiento post-despliegue `v2.0.1`:
  - **[Optimización de Rendimiento Flota Gantt (`Torre.vue`)]**: Pre-indexación en memoria `indiceGanttOperacional` ($O(P + R)$) con lookup $O(1)$ por celda (`eq.eventosPorDia[dia.fechaStr]`) en lugar de 9 invocaciones a `getEventoEquipoEnDia` por celda, reduciendo millones de evaluaciones de `getFichaOperativa` a un solo pase y desactivando el cómputo fuera de la pestaña Gantt. Corregido `ReferenceError: targetDate is not defined` y ruta 404 `/mantenimiento/flota` → `/mantenimiento/flota/radar`.
  - **[Hotfix Anexo de Contrato RH (`estadoPagoController.js`)]**: Cast explícito `(COALESCE(json_data::jsonb, '{}'::jsonb) || jsonb_build_object('cargo', $2::text))::json` en `generarAnexoContratoRH`, resolviendo el error PostgreSQL `42846`.
  - **[Estructurador de Servicios Clásico Exclusivo (`GestorOportunidades.vue`)]**: Ocultamiento del modo experimental Árbol por Servicios (`puedeUsarEstructuradorArbol = false`), forzando `modoEstructurador = 'clasico'`.

## [Ecosistema GSP v2.0.1 — Portal Web, PWA & Backend] - SSOT Dinámica en Contratos de Arriendo, Envío Gestionable de Copia EDP a Mandante y Depuración de Anexos
- **Ambiente:** `prod` & `dev`
- **Fecha de Despliegue:** 2026-11-20 22:38:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-prod`, `/var/www/html/pwa-gsp-prod` y `/home/nodeadmin/proyectos/lean-services-gsp-prod/src`
- **Requerimientos Asociados:** `REQ-1187`
- **Especificación Técnica:** Hito Mayor de Arquitectura v2.0.1 — Consolidación de SSOT Relacional para Contratos de Arriendo de Maquinaria, Flexibilización del Flujo FES de Aprobación de EDP y Homologación Integral de Versiones en Todo el Ecosistema:
  - **[SSOT Relacional Dinámica en Contratos de Arriendo (`proyectoModel.js`)]**: Refactorización de `obtenerHtmlContratoArriendo` para resolver en vivo la maquinaria asignada (`tpry_rel_equipo` + `tequ_equipo`) y los operadores designados (`tpry_rel_persona` + `tsec_users`), filtrando estados `CANCELADO` y `REEMPLAZADO`. Los contratos generados o regenerados reflejan con fidelidad las sustituciones de máquinas y cambios de tripulación sin persistir datos obsoletos de preventa.
  - **[Envío de Copia de EDP Gestionable al Mandante (`estadoPagoController.js` & `ModalCaratulaEDP.vue`)]**: Incorporación en la carátula de firma (Paso 1 - Control de Gestión) de un control lateral con checkbox `[x] Enviar copia al Cliente`, campo de texto prellenado con la casilla del cliente y validación reactiva de formato. Al firmar con PIN FES, el backend despacha el correo formal con el PDF oficial adjunto hacia la casilla especificada (o suprime el envío si se desmarca) y audita la acción en `edp_flujo_v1.historial`.
  - **[Depuración de Anexos en Dossier de Facturación EDP (`estadoPagoController.js` & `ModalCaratulaEDP.vue`)]**: Supresión íntegra del anexo de tabla de horómetros a petición de clientes y filtrado estricto del anexo de reportes diarios firmados para excluir jornadas no laboradas (`dias_laborales_override = false`), entregando un expediente documental limpio y certificado.
  - **[Hito Mayor de Versión Ecosistema 2.0.1 (`package.json`)]**: Homologación sincronizada de la versión canónica `2.0.1` en Portal Web, PWA Móvil y Backend Node.js, erradicando discrepancias numéricas en todo el stack.


## [Portal Web GSP v1.0.225, PWA v1.0.69 & Backend v1.0.230] - Estabilización Integral de Contingencia + Blindaje Sandbox Notificaciones DEV
- **Ambiente:** `dev` (Estabilización Pre-Certificación Conjunta con Cliente)
- **Fecha de Despliegue:** 2026-11-17 23:18:00 (-03:00)
- **Ruta de Despliegue:** `/home/nodeadmin/proyectos/lean-services-gsp/src` (PM2 ID 10), `/var/www/html/lg-gsp-dev`, `/var/www/html/pwa-gsp-dev` y esquema `sch_leangsp`
- **Requerimientos Asociados:** `REQ-1185` (Actualización SSOT `SPEC-016`, `SPEC-033`, `SPEC-034`, `SPEC-040`, `SPEC-046`, `SPEC-052`, `SPEC-055`)
- **Especificación Técnica:** Plan Maestro de Contingencia Operacional — Erradicación de Dependencias JSON en los 4 Eslabones, Estabilización de Firma Manual Táctil y Desacople de Candados en PWA, Motor Único de Liquidación `UI = API = PDF` en ITS y EDP, y Candado Duro Sandbox de Notificaciones en `DEV`:
  - **[Sandbox de Notificaciones Email & WhatsApp en `DEV` (`messageModel.js`, `notificacionService.js`, `proyectos.js`, `cotizacionExpressController.js`)]**: Intercepción en capa de transporte en entorno `DEV` redirigiendo el 100% de correos salientes exclusivamente a `sgajardoc@gmail.com` (suprimiendo `CC`/`BCC` a terceros e informando destinatarios originales en el cuerpo) y el 100% de mensajes WhatsApp exclusivamente a `+56936483259`.
  - **[Base de Datos `sch_leangsp` (`20261117_contingencia_blindaje_relacional_dev.sql`)]**: Incorporadas columnas `id_doc_*` en `tedp_reporte_avance`, columnas relacionales `id_linea_servicio`/`activo` en `tpry_rel_equipo` y `tpry_rel_persona`, índice único parcial `uq_tedp_proy_dia_eq_activo` y alineación de las 114 secuencias PostgreSQL tras clonado desde producción.
  - **[Blindaje Relacional en OTs y Asignaciones (`proyectoModel.js`, `asignacionRecursosController.js`)]**: Consulta prioritaria a `tpry_rel_equipo` y `tpry_rel_persona` filtrando `NOT IN ('CANCELADO', 'REEMPLAZADO')` en `generarOTVersion`, `solicitarVbGerencia`, `getProyectoById` y `updateProyecto` (con reestructuración comercial en pausa).
  - **[Firma Táctil Infalible, Contingencia y Retorno Autónomo en PWA (`SignatureField.vue`, `ReportDiarioIzaje.vue`, `Surveys.vue`, `reportDiarioController.js`)]**: Protección contra reinicio de canvas por decimales en móviles, contrato dual (`cliente_firma_canvas_base64` optimizado + `id_doc_firma_cliente` con resolución desde `tfmg_file` + `contingencia_sin_firma`), retiro de candados secuenciales en Actas 360° BSM/Royal y nuevo endpoint idempotente `POST /api/operaciones/report/retorno-autonomo`.
  - **[Motor Único Canónico en ITS y EDP (`motorValorizacionService.js`, `itsController.js`, `itsPdfService.js`, `estadoPagoController.js`, `edpPdfService.js`, `ModalCaratulaEDP.vue`, `ModalITS.vue`)]**: Centralización de `conciliarEdpProyectoCanonica` por `id_equipo` real (Horas, Diario, Mensual, Valor Fijo, Traslados), paridad `UI = API = PDF` en `itsPdfService.js` eliminando falsos positivos de Valor Fijo por Rigger y hardcodes de 9 hrs, y corrección de `formatDateCL` sin desfase UTC (`16/11` permanece `16/11`).

## [Portal Web GSP & Backend] - Versión 1.0.228
- **Ambiente:** `prod` (Hotfix / Blindaje Canónico)
- **Fecha de Despliegue:** 2026-11-17 11:15:00 (-03:00)
- **Ruta de Despliegue:** `/home/nodeadmin/proyectos/lean-services-gsp-prod/src`
- **Requerimientos Asociados:** `REQ-1184` (`SPEC-136`)
- **Especificación Técnica:** Blindaje Canónico Anti-Resurrección y Erradicación Integral de Dependencias Operativas de JSON en la Cadena Completa (OT, Reportes Diarios, EDP e ITS):
  - **[Corrección y Blindaje de Asignaciones (`asignacionRecursosController.js`)]**: Subsanada la consulta SQL en `getAsignacionesEquipo`, `getAsignacionesPersona` y `getResumenAsignacionesProyecto` filtrando inequívocamente `estado_real NOT IN ('CANCELADO', 'REEMPLAZADO')` con parámetros `$1` limpios.
  - **[Resolución Temporal e Idempotencia en Reportes Diarios (`reportDiarioController.js`)]**: 
    1. En `regularizarReporteManual`, resolución temporal de máquinas consultando `tpry_rel_equipo` según la fecha de la jornada, erradicando el fallback ciego a la máquina de la preventa.
    2. Incorporada compuerta de unicidad e idempotencia: si el reporte para el día y equipo ya existe en estado no anulado, actualiza y consolida la evidencia física en lugar de insertar filas duplicadas.
    3. En `getReportContexto`, filtrados los equipos `REEMPLAZADO` y erradicada la vinculación artificial de choferes desde `json_field`.
  - **[Desacople de Flota y Costos en ITS (`itsController.js`)]**: Flota auditada y dotación humana consultadas directamente de `tpry_rel_equipo`, `tpry_rel_persona`, `tequ_log_desplazamiento` y `tedp_reporte_avance`, eliminando fallbacks obsoletos a `ejecucion_v1.tripulacion_asignada` y `operaciones_v1`.
  - **[Conciliación Relacional de Horas en EDP (`estadoPagoController.js`)]**: Horas facturables agregadas por `id_equipo` real persistido en los reportes, asociándolas a las tarifas respectivas de cada máquina y evitando la duplicación ciega de horas en servicios con sustitución de maquinaria.

## [PWA Terreno GSP] - Versión 2.0.5
- **Ambiente:** `prod` & `dev-v2`
- **Fecha de Despliegue:** 2026-12-28 18:55:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/pwa-gsp-prod`, `/var/www/html/pwa-gsp-dev-v2`
- **Requerimientos Asociados:** `REQ-1188` (`SPEC-130 §7.10`)
- **Especificación Técnica:** Cierre Integral `SPEC-130 §7`:
  - **[Eliminación de Bloqueos de Receptor en `ActaEntregaRetiroV2.vue`]**: Removidas las validaciones bloqueantes de `receptor_nombre`, `receptor_rut` y `receptor_cargo` (se mantienen contrato/horómetro y fotos 360°).
  - **[Hidratación `Outbox > Respaldo Silencioso` en 9/9 Hojas]**: Invertido el orden de hidratación en `TerminoViajeV2`, `CargaCombustibleV2`, `PlanIzajeV2`, `ActaEntregaRetiroV2`, `AstV2`, `VisitaTerrenoV2` y `PatioV2` (igualando a `ReportDiarioV2` e `InicioViajeV2`).
  - **[Saneamiento de Numeración `REQ-1184..1188`]**: Resuelta colisión con `REQ-1183` del commit `82e0d66`.
  - **[Alineación DEV V2 + PROD + Git Checkpoint]**: Ambos entornos alineados en `v2.0.5` con commit semántico local en `rediseno_app_ui`.

## [PWA Terreno GSP] - Versión 2.0.4
- **Ambiente:** `prod`
- **Fecha de Despliegue:** 2026-12-28 18:30:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/pwa-gsp-prod`
- **Requerimientos Asociados:** `REQ-1187` (`SPEC-130 §7.9`)
- **Especificación Técnica:** `scrollTo` Automático de Errores en los 8 Formularios Restantes y Eliminación de Bloqueo de Firma en Acta de Entrega/Retiro:
  - **[`scrollTo` Universal en Error (`InicioViajeV2`, `TerminoViajeV2`, `CargaCombustibleV2`, `AstV2`, `PlanIzajeV2`, `VisitaTerrenoV2`, `ActaEntregaRetiroV2`, `PatioV2`)]**: Watcher reactivo sobre `feedbackError` que ejecuta `window.scrollTo({ top: 0, behavior: 'smooth' })`, asegurando que el operador siempre vea el mensaje de validación y el botón azul nunca parezca inactivo.
  - **[Eliminación de Bloqueo por Firma (`ActaEntregaRetiroV2.vue`)]**: Removida la exigencia bloqueante de firma manuscrita en `validarFormularioActa()` (se mantienen las fotos obligatorias y el límite normativo `85%` de `PlanIzajeV2.vue`).

## [PWA Terreno GSP] - Versión 2.0.3
- **Ambiente:** `prod` & `dev-v2`
- **Fecha de Despliegue:** 2026-12-28 17:20:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/pwa-gsp-prod`, `/var/www/html/pwa-gsp-dev-v2`
- **Requerimientos Asociados:** `REQ-1186` (`SPEC-130 §7.8`)
- **Especificación Técnica:** Visualización explícita del Rigger asignado en las tarjetas de `MisServiciosV2.vue` y `DetalleOtV2.vue`:
  - **[UI Móvil (`MisServiciosV2.vue`, `DetalleOtV2.vue`)]**: Se renderiza `Rigger: {{ ot.rigger_nombre }}` bajo el operador cuando la OT tiene rigger asignado en `tpry_rel_persona` (ya mapeado por `pwaV2Service.js`), resolviendo el reporte de terreno en OT `#GSP-2611-00006` (José Soto + Alfonso Maldonado).

## [PWA Terreno GSP] - Versión 2.0.2
- **Ambiente:** `prod` & `dev-v2`
- **Fecha de Despliegue:** 2026-12-28 15:10:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/pwa-gsp-prod`, `/var/www/html/pwa-gsp-dev-v2`, `/etc/nginx/default.d/base.conf`
- **Requerimientos Asociados:** `REQ-1185` (`SPEC-130 §7.7`)
- **Especificación Técnica:** Auto-Actualización Real de Service Worker y Auto-Rescate Zero-Touch ante `ChunkLoadError` sin Pérdida de Datos Locales:
  - **[Auto-Update y Rescate en `registerServiceWorker.js`]**: Envío de `SKIP_WAITING` + `controllerchange` con recarga única controlada (`sessionStorage`), sondeo de `registration.update()` cada 10 min y al volver la pestaña a primer plano (`visibilitychange`), y captura global de `unhandledrejection` por `ChunkLoadError` / `Loading chunk` que desregistra únicamente el Service Worker viejo y recarga preservando intactos `localStorage` e `IndexedDB` (`GSP_OFFLINE_DB_V2`).
  - **[Auto-Rescate en Nginx (`/var/www/html/pwa-gsp-prod/sw-rescue.js` + `/etc/nginx/default.d/base.conf`)]**: Para cualquier chunk `.js` inexistente en `/pwa-gsp-prod/js/` (clientes atrapados en bundles previos como `554.1ee118b3.js`), Nginx devuelve el micro-script JS de rescate (`Content-Type: application/javascript; Cache-Control: no-store`) en vez de `index.html`, desregistrando el SW viejo y recargando automáticamente a `v2.0.2` sin requerir ninguna acción del operador ni borrar su report local.

## [PWA Terreno GSP] - Versión 2.0.1
- **Ambiente:** `prod` & `dev-v2`
- **Fecha de Despliegue:** 2026-12-28 14:05:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/pwa-gsp-prod`, `/var/www/html/pwa-gsp-dev-v2`, `/var/www/html/lg-gsp-prod/manual_operador_terreno_gsp.html`
- **Requerimientos Asociados:** `REQ-1184` (`SPEC-130 §7`)
- **Especificación Técnica:** Endurecimiento Post-Cutover de Terreno, Eliminación de Borradores Manuales, Cero Bloqueos en Report Diario y Blindaje UX/RBAC:
  - **[Eliminación de "Guardar borrador" y Auto-Respaldo Silencioso (`syncV2.js`, `HojaLayoutV2.vue`, `PendientesV2.vue`, `MisServiciosV2.vue`, `DetalleOtV2.vue`, 9 hojas + `CotizadorExpressV2.vue`)]**: Se elimina el botón manual `"Guardar borrador"`, el banner `"Quedó a medias"`, las píldoras `"Borrador"` y la sección `"Borradores sin terminar"`. `totalPendingCount` cuenta únicamente `outboxCount` real. Un `watch` con debounce (`650 ms`) respalda silenciosamente en IndexedDB (`GSP_OFFLINE_DB_V2`, sin pérdida de datos previos) por si entra una llamada o se cierra la pestaña.
  - **[Cero Bloqueos por Firma, Nombre o RUT en Report Diario (`ReportDiarioV2.vue`)]**: Eliminados los bloqueos obligatorios por falta de firma manuscrita, `cliente_nombre`, `cliente_rut` y `motivo_sin_firma_cliente` en `executeSubmit()`. `isModoCierre` solo activa `COMPLETO_CIERRE` cuando tanto `hora_termino` como `horometro_termino` están presentes; de lo contrario envía `PARCIAL_INICIO` directo al servidor. `showError()` ejecuta `window.scrollTo({ top: 0, behavior: 'smooth' })` para evitar apariencia de botón inactivo.
  - **[Blindaje Táctil `BottomNavV2.vue`]**: Migración de los 6 `<router-link>` a `<button type="button" @contextmenu.prevent>` con `-webkit-touch-callout: none` y `select-none`, eliminando el menú contextual de enlace en Android Chrome.
  - **[Purga Estricta RBAC (`usePermisosV2.js`, `LoginV2.vue`, `App.vue`)]**: Precedencia autoritativa de `rolesIds` por `id_user`, limpieza de `ID_ROL` legacy en `perfil` y sincronización reactiva con evento `'gsp:roles-updated'` para que operadores `GSP_EJEC` vean únicamente `Operaciones` y `Pendientes`.
  - **[Manual del Operador (`manual_operador_terreno_gsp.html`)]**: Actualizados textos, FAQ, cartilla imprimible y prompts de voz (`es-CL`) alineados al flujo sin borradores manuales.

## [Portal Web GSP & Backend] - Versión 1.0.224
- **Ambiente:** `prod` & `dev`
- **Fecha de Despliegue:** 2026-11-16 17:50:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-prod`, `/home/nodeadmin/proyectos/lean-services-gsp-prod/src`
- **Requerimientos Asociados:** `REQ-1182` (`SPEC-135` / `CASO-20261116-05`)
- **Especificación Técnica:** Hotfix Quirúrgico en Producción para Sanitización de Fechas y Supresión de Riggers Fantasmas en OT:
  - **[Restricción de Rango en Inputs de Fecha (`GestorOportunidades.vue`)]**: Incorporación de límites `min="2024-01-01"` y `max="2035-12-31"` en inputs `<input type="date">` de planificación operativa, impidiendo la captura de años fuera de rango (como `202616`).
  - **[Sanitización Determinista Local de Fechas (`GestorOportunidades.vue`)]**: Implementada función `sanitizarFechaLocal` antes de invocar `toISOString()`, evitando excepciones no controladas `RangeError: Invalid time value` que interrumpían la sincronización de asignaciones con PostgreSQL.
  - **[Formateador Determinista Anti-Corrupción (`Torre.vue`)]**: Regex de extracción canónica de 4 dígitos de año en `formatIsoToDdMmYyyy`, erradicando la deformación visual de fechas `/11/202616 ➔ 16/11/2026`.
  - **[Supresión de Reinyección Forzosa de Riggers (`proyectoModel.js`)]**: Eliminada la restauración automática de `prevEjec.rigger_id` cuando `crm.requiere_rigger` es falso o no fue asignado rigger, y omisión estricta de riggers en la dotación de la OT PDF (`generarOTVersion`) cuando la cotización no lo exige.

## [Portal Web GSP & Backend] - Versión 1.0.223
- **Ambiente:** `prod` & `dev`
- **Fecha de Despliegue:** 2026-11-12 18:38:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-prod`, `/home/nodeadmin/proyectos/lean-services-gsp-prod/src`, `/var/www/html/lg-gsp-dev` y `/home/nodeadmin/proyectos/lean-services-gsp/src`
- **Requerimientos Asociados:** `REQ-1166` (`SPEC-128`)
- **Especificación Técnica:** Invariante Estructural de Líneas de Cobro Único (Valor Fijo y Traslados) en Cotizaciones, ITS y Estados de Pago:
  - **[Módulo de Utilidad Backend Canónica (`lineaCobroUnico.js`)]**: Implementadas las funciones `isLineaCobroUnico(linea)`, `normalizarLineaCobroUnico(linea)` y `calcularSubtotalLinea(linea)` para forzar de forma determinista `cantidad = 1`, `subtotal = valorUnitario` y prevenir multiplicaciones espurias en cualquier servicio de tipo `TRASLADOS` o modalidad `Valor Fijo`.
  - **[Estructurador Comercial & Gestor de Oportunidades (`EstructuradorArbolServicios.vue`, `GestorOportunidades.vue`)]**: Ocultado el campo de ingreso de cantidad cuando la línea es `TRASLADOS` o `Valor Fijo`, mostrando la etiqueta informativa "Cobro Único", forzando `cantidad = 1` y preestableciendo `cantidad = 1` por omisión en ramas hijas de traslado.
  - **[Carátula y PDF de Estado de Pago (`ModalCaratulaEDP.vue`, `estadoPagoController.js`, `reportDiarioController.js`)]**: Normalización estricta en el cómputo de la carátula y el generador de PDF del EDP para líneas de cobro único a `1 × valor_unitario`, eliminando la multiplicación por número de días u orómetros reportados en servicios pactados a suma alzada (Caso 002 Plaenge).
  - **[Consolidación y P&L de ITS (`itsController.js`, `ModalITS.vue`)]**: Blindaje del cálculo de fletes y servicios a valor fijo en el Informe de Término de Servicio, evitando particiones artificiales por día y reconociendo el total acordado sin requerir desglose horario cuando no aplica.
  - **[Saneamiento y Respaldo en BD (`sch_leangsp_prod`, `sch_leangsp`)]**: Saneamiento de proyectos afectados (Negocio 002 Plaenge id 31, Negocio 005 Besalco id 34 ITS 10, y Negocio 031 Pocuro id 77) con respaldo automático previo en tabla de auditoría `_backup_spec128_proyectos`.

## [Portal Web GSP & Backend] - Versión 1.0.222
- **Ambiente:** `prod` & `dev`
- **Fecha de Despliegue:** 2026-11-12 16:12:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-prod`, `/home/nodeadmin/proyectos/lean-services-gsp-prod/src`, `/var/www/html/lg-gsp-dev` y `/home/nodeadmin/proyectos/lean-services-gsp/src`
- **Requerimientos Asociados:** `REQ-1165` (`SPEC-127`)
- **Especificación Técnica:** Rediseño de Flujo de Estados de Pago (2 Hitos FES: Control de Gestión ➔ Contabilidad), Carga y Certificación de Factura Laudus, Deep Link Contextual y Devolución con Observaciones:
  - **[Circuito EDP 2 Hitos sin Comercial]**: Al firmar Yiara Mendoza el Hito 1 (Control de Gestión), el EDP pasa directamente a etapa `EN_CONTABILIDAD` (`paso_actual = 2`). En el Hito 2, Contabilidad (Maritza Seguel) genera la factura en Laudus, sube el PDF DTE en el sistema (con lectura automática de folio, RUTs y montos) y firma con PIN FES (`firma_2_contabilidad`) certificando la carga (`FACTURADO_CONFORME`), con validación dura `INV-EDP-CONTA-01` que exige factura cargada antes de firmar.
  - **[Notificación Multidestinatario con Deep Link y PDF]**: Soporte de `CC` en `notificacionService.despacharEmailSmtp` y envío automático al firmar el Hito 1 a Contabilidad (Maritza Seguel), Responsable Comercial de la OT, Gerencia (Omar Ghiselini), Coordinador de Operaciones (Jonathan Castillo) y Operaciones (Jorge Ponce), con copia (`CC`) a Yiara Mendoza, incluyendo Deep Link contextual (`/torre?view=contabilidad&id_proyecto=:id&accion=caratula`) y enlace directo al PDF del EDP firmado (`/api/operaciones/edp/proyecto/:id/pdf`).
  - **[Devolución con Observaciones y PDF Oficial]**: Submodal estructurado en `ModalCaratulaEDP.vue` para que Contabilidad rechace/devuelva el EDP con observaciones obligatorias a Control de Gestión (`OBSERVADO_CONTABILIDAD`, limpiando `firma_1_analista` y notificando con Deep Link a Yiara Mendoza), más actualización de `Torre.vue`, `PerspectivaContabilidad.vue` y recuadro 2 de `edpPdfService.js`.

## [Portal Web GSP & Backend] - Versión 1.0.221
- **Ambiente:** `prod` (Hotfix Backend Quirúrgico) & `dev` (Web + Backend)
- **Fecha de Despliegue:** 2026-11-12 14:33:00 (-03:00)
- **Ruta de Despliegue:** `/home/nodeadmin/proyectos/lean-services-gsp-prod/src/controllers/estadoPagoController.js`, `/home/nodeadmin/proyectos/lean-services-gsp/src/controllers/estadoPagoController.js` y `/var/www/html/lg-gsp-dev`
- **Requerimientos Asociados:** `REQ-1164` (`SPEC-126` / `CASO-20261112-04`)
- **Especificación Técnica:** Hotfix Crítico en Circuito de Firma FES de Estado de Pago (`estadoPagoController.js`):
  1. **Corrección de Columna SQL `id_usuario_creacion` en `firmarPasoEdp` (`estadoPagoController.js`):**
     - Corregido el `LEFT JOIN` sobre `tpry_proyecto` en `POST /api/operaciones/edp/firmar-paso` (`L1044`), reemplazando la columna inexistente `p.id_user_crea` por la columna real `p.id_usuario_creacion`. Se erradica el error PostgreSQL `42703` (`HTTP 500: Error al procesar paso de firma del EDP`) que bloqueaba la emisión de firma FES del Hito 1 (Control de Gestión) y la habilitación para facturar DTE.
  2. **Normalización Criptográfica Hexadecimal de PIN FES (`estadoPagoController.js`):**
     - Normalizada la comparación SHA-256 (`String(pass_fes).trim().toLowerCase() !== String(usuario.pass_hash_fes).trim().toLowerCase()`) en `firmarComercialEdp` (`L853`) y `firmarPasoEdp` (`L1025`).

## [Portal Web & Backend GSP] - Versión 1.0.220
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-11-12 12:20:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev` y `/home/nodeadmin/proyectos/lean-services-gsp/src`
- **Requerimientos Asociados:** `REQ-1162`, `REQ-1163`
- **Especificación Técnica:** Persistencia de Horas a Facturar en PDF/Visor y Segmentación de Observaciones de Validación vs Observaciones para Mandante:
  1. **Persistencia y Sincronización de Horas Facturables (`reportDiarioPdfService.js` & `ModalVisorReport.vue`):**
     - Corregido el servicio PDF para evaluar prioritariamente el ajuste manual de horas a facturar (`ajustes_analista.valores_ajustados.horas_facturables ?? horas_facturables`), eliminando el override con horas operadas en contratos mensuales sin mínimo diario.
     - Corregido el cómputo reactivo `horasFacturablesCalculadas` en el visor modal para respetar el valor manual guardado incluso cuando `modoAjuste = false`, garantizando que al recargar o regresar de la previsualización del PDF no se revierta al cálculo automático.
  2. **Segmentación de Observaciones Internas vs Observaciones para el Cliente (`ModalVisorReport.vue` & `reportDiarioController.js` & `reportDiarioPdfService.js`):**
     - Incorporado en la tarjeta de Control de Gestión / Auditoría FES el campo independiente *"Observaciones para el Cliente (Visible en PDF Oficial)"* debajo de las observaciones internas de validación/justificación FES (Caso 005 Besalco).
     - Despliegue en Sección 4 del PDF oficial (*"4. Detalle de Maniobras de Izaje & Observaciones"*) del bloque complementario *"Observaciones para el Mandante / Control de Gestión"*, manteniendo estrictamente confidencial la justificación interna de validación FES.
     - Persistencia y reemisión de PDF oficial con ambas capas de notas al certificar con PIN FES.

## [Portal Web GSP] - Versión 1.0.219
- **Ambiente:** `prod`
- **Fecha de Despliegue:** 2026-11-12 11:07:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-prod`
- **Requerimientos Asociados:** `REQ-1161`
- **Especificación Técnica:** Incorporación de Subcategoría CAMIONETA en Traslados y Filtro de Flota Sugerida (`GestorOportunidades.vue`):
  1. **Incorporación de Subcategoría CAMIONETA en Traslados (`GestorOportunidades.vue`):**
     - Añadida `{ id_subcategoria: 906, nombre_subcategoria: 'CAMIONETA' }` al catálogo de la categoría `TRASLADOS`, permitiendo seleccionar directamente vehículos menores/apoyo en cotizaciones y órdenes de trabajo sin obligar a seleccionar Camión Plataforma (Caso 028 Comaza Lautaro - Héctor Beltrán / Jorge Ponce).
  2. **Resolución Semántica de Flota Sugerida (`GestorOportunidades.vue`):**
     - Al seleccionar `subcategoria = 'CAMIONETA'` (o `ESCOLTA / GUÍA`), el selector clasifica automáticamente en *"🎯 Equipos Sugeridos"* todas las camionetas activas de la flota (Maxus, Silverado, Poer, Jimny, Hilux, L-200), delegando la búsqueda especializada en `getEquiposFiltradosPorLinea`.

## [Portal Web GSP] - Versión 1.0.218
- **Ambiente:** `prod`
- **Fecha de Despliegue:** 2026-11-11 23:59:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-prod`
- **Requerimientos Asociados:** `REQ-1158`
- **Especificación Técnica:** Rotulación Canónica "Días de Arriendo" e Inclusión de Rango Fechas Inicio/Fin en Carátula EDP (`ModalCaratulaEDP.vue`):
  1. **Rotulación Canónica "Días de Arriendo" (`ModalCaratulaEDP.vue`):**
     - Sustituido el término impropio "Jornadas de Faena" por la denominación contractual canónica del giro de la empresa: `"Días de Arriendo"`.
  2. **Incorporación Dinámica de Rango de Fechas Inicio y Fin (`ModalCaratulaEDP.vue`):**
     - Añadido el cómputo reactivo `periodoArriendoTexto` que extrae la fecha de inicio y término a partir de las jornadas validadas de reports (o de las fechas maestras del proyecto), desplegando en la tarjeta: `📅 DD/MM/AAAA` (para servicios de 1 día) o `📅 DD/MM/AAAA al DD/MM/AAAA` (para arriendos multi-día).

## [Portal Web GSP] - Versión 1.0.217
- **Ambiente:** `prod`
- **Fecha de Despliegue:** 2026-11-11 23:32:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-prod`
- **Requerimientos Asociados:** `REQ-1157`
- **Especificación Técnica:** Contextualización Semántica de Tarjetas Comerciales en Carátula EDP para Modalidades a Valor Fijo (`ModalCaratulaEDP.vue`):
  1. **Inclusión de Leyenda Explícita "No aplica tarificación por hora" (`ModalCaratulaEDP.vue`):**
     - En la tarjeta "Horas Facturables", cuando la modalidad de contratación es `"Valor Fijo"` / `"Suma Alzada"`, se suprime la cifra engañosa de horas a cobrar (ej. 8.0 hrs) y se despliega explícitamente: `"No aplica tarificación por hora"` con subtítulo `"Tarifa Plana / Suma Alzada"`.
  2. **Supresión de Sobretiempos y Ajuste de Jornadas (`ModalCaratulaEDP.vue`):**
     - La tarjeta de "Sobretiempo Extra" pasa a indicar `"No aplica"` con subtítulo `"Servicio a Valor Fijo"`, eliminando cualquier sugerencia de recargo horario para el cliente mandante.
     - La tarjeta de "Días Operados" se rotula como `"Jornadas de Faena"` y en los respaldos de firma de terreno se despliega `"Respaldo de Ejecución"`, ratificando que el documento acredita la entrega conforme del servicio pactado a precio cerrado.

## [Portal Web GSP] - Versión 1.0.216
- **Ambiente:** `prod`
- **Fecha de Despliegue:** 2026-11-11 20:07:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-prod`
- **Requerimientos Asociados:** `REQ-1156`
- **Especificación Técnica:** Corrección de Lógica de Cálculo en Modal de Carátula y Firma FES de EDP (`ModalCaratulaEDP.vue`):
  1. **Alineación con Subtotales Canónicos del Backend (`ModalCaratulaEDP.vue`):**
     - Se prioriza el subtotal canónico devuelto por el backend (`linea.subtotal_calculado`) cuando no existe edición manual activa en modo ajuste de tesorería (`!modoAjusteTesoreria.value`), asegurando cuadratura exacta entre la pantalla principal del EDP y la carátula de firma.
  2. **Protección Estricta para Modalidades de Valor Fijo y Contratos Mensuales (`ModalCaratulaEDP.vue`):**
     - Corregida la función `calcularSubtotalLinea(linea)` para que líneas con modalidad `"Valor Fijo"`, `"Fijo"` o `"Suma Alzada"` calculen su subtotal estrictamente como $\text{tarifa unitaria} \times \text{cantidad}$ ($1.000.000), erradicando la multiplicación anómala por las 8.0 horas de la faena que inflaba el subtotal a $8.000.000 (caso testigo `GSP-2611-00003`).
     - Protegidas también las líneas de modalidad mensual (`"MES"` / `"MENSUAL"`) para evitar multiplicaciones distorsionadas por horas de faena.

## [Portal Web GSP & Backend] - Versión 1.0.215
- **Ambiente:** `prod`
- **Fecha de Despliegue:** 2026-11-11 18:48:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-prod`, `/home/nodeadmin/proyectos/lean-services-gsp-prod`
- **Requerimientos Asociados:** `REQ-1155`
- **Especificación Técnica:** Alineación Integral del Motor de Ingresos y Conciliación Financiera en Estado de Pago (EDP) sin Afectar ITS (`reportDiarioController.js` y `estadoPagoController.js`):
  1. **Motor de Cálculo de Ingresos Comercial en EDP (`reportDiarioController.js`):**
     - Homologada la extracción de tarifas desde `lineas_operativas_vigentes` de CRM, reconociendo categorías compuestas como `CAMIONES` y `CAMION PLUMA`.
     - Implementado el soporte para modalidad mensual (`esMensualOT`): erradicación de pisos mínimos diarios ficticios (`horas_minimas: 0` $\to$ `"Sin mín. (Mensual)"`) y eliminación de sobretiempos falsos por jornada en contratos mensuales.
     - Cálculo exacto del subtotal devengado por cada jornada ($\text{horas} \times \text{tarifa pactada}$), eliminando los subtotales en `$0`.
     - Liquidación precisa de fletes devengados (regla 50% ida / 50% retorno) y supresión del recargo hardcodeado de \$50.000 de sobretiempo.
  2. **Consistencia en Emisión PDF de EDP (`estadoPagoController.js`):**
     - Sincronizada la lectura de `lineas_operativas_vigentes` y la clasificación universal de equipos en `generarPdfEdp`, garantizando cuadratura entre la vista web y el documento impreso del mandante.

## [Portal Web GSP & Backend] - Versión 1.0.214
- **Ambiente:** `prod`
- **Fecha de Despliegue:** 2026-11-11 17:55:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-prod`, `/home/nodeadmin/proyectos/lean-services-gsp-prod`
- **Requerimientos Asociados:** `REQ-1154`
- **Especificación Técnica:** Supresión de Tabla de Auditoría Amarilla y Eliminación de Columna "Horas Efectivas" en PDF Oficial (`reportDiarioPdfService.js`):
  1. **Supresión Definitiva de Tabla de Auditoría Amarilla en PDF Oficial (`reportDiarioPdfService.js`):**
     - Eliminada por completo la sección *"7. REGISTRO DE AUDITORÍA & AJUSTES DE CONTROL DE GESTIÓN"* (bloque `tablaAuditoriaHtml`) del PDF oficial entregable al cliente mandante, garantizando que los ajustes internos de Control de Gestión y telemetría no se expongan en el documento final.
  2. **Eliminación de Columna "Horas Efectivas" en Sección 3 (`reportDiarioPdfService.js`):**
     - Suprimida la cabecera `<th>Horas Efectivas</th>` y su celda de contenido `<td>${horasOperadas} hrs</td>` de la tabla de Liquidación de Jornada, manteniendo una estructura limpia orientada exclusivamente a los horarios de servicio, colación, piso mínimo contractual, total facturable y sobretiempo.

## [Portal Web GSP & Backend] - Versión 1.0.213
- **Ambiente:** `prod`
- **Fecha de Despliegue:** 2026-11-11 16:48:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-prod`, `/home/nodeadmin/proyectos/lean-services-gsp-prod`
- **Requerimientos Asociados:** `REQ-1153`
- **Especificación Técnica:** Hotfix Crítico de Columna `mimetype` en `tfmg_file` y Robustecimiento de Selección de Adjuntos en PDF (`reportDiarioPdfService.js` y `ModalVisorReport.vue`):
  1. **Corrección de Columna SQL `mimetype` en `tfmg_file` (`reportDiarioPdfService.js`):**
     - Corregido el nombre de columna de `mime_type` a `mimetype` (sin guion bajo) en las consultas SQL de resolución de archivos y fotos (`tfmg_file`). Dicho error provocaba `error: no existe la columna «mime_type»` en PostgreSQL, bloqueando la resolución de adjuntos e impidiendo que los documentos (como imágenes JPEG o PDFs) se incorporaran al informe.
     - Verificado empíricamente con el caso real de OT `GSP-2611-00005` Día 5 (Documento ID 1801): el motor `wkhtmltopdf` generó exitosamente el PDF con un tamaño de 525 KB incluyendo el anexo fotográfico completo en alta resolución.
  2. **Robustecimiento de Checkbox de Inclusión en Frontend (`ModalVisorReport.vue`):**
     - Actualizado `toggleDocEnPdf(doc.id_doc, $event.target.checked)` para enlazar directamente el valor booleano del evento nativo del checkbox, evitando desincronizaciones de estado entre el click de la etiqueta y el arreglo `privacidadPdf.docs_incluidos_pdf`.

## [Portal Web GSP & Backend] - Versión 1.0.212
- **Ambiente:** `prod`
- **Fecha de Despliegue:** 2026-11-11 16:35:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-prod`, `/home/nodeadmin/proyectos/lean-services-gsp-prod`
- **Requerimientos Asociados:** `REQ-1152`
- **Especificación Técnica:** Corrección Estructural de Anexos Documentales e Inclusión Polimórfica de Fotos en PDF Oficial (`reportDiarioPdfService.js` y `ModalVisorReport.vue`):
  1. **Corrección de Columna SQL y Ruta Canónica en `tfmg_file` (`reportDiarioPdfService.js`):**
     - Corregido el nombre de columna en la consulta PostgreSQL de `name_doc_save` (inexistente) a `name_doc_interno` (columna oficial del estándar de almacenamiento LeanGlobal), eliminando el fallo silencioso que impedía adjuntar cualquier imagen o archivo seleccionado en `privacidad.docs_incluidos_pdf`.
     - Implementado el resolvedor canónico `resolveStoragePath(fRow.path_doc, fRow.name_doc_interno)` para asegurar la lectura exacta en el sistema de archivos Linux.
  2. **Resolución Polimórfica de Fotos de Tablero / Horómetro (`reportDiarioPdfService.js`):**
     - Implementada la función `resolverFotoComoDataUri()` para soportar fotografías provistas tanto en Base64 nativo (`data:image/`), como vía URLs de storage (`/v1/storage/view/:id`), IDs numéricos de `tfmg_file` o rutas físicas en disco.
  3. **Trazabilidad Reactiva y Clarificación UI (`ModalVisorReport.vue`):**
     - Incorporada la propiedad computada `esPrivacidadModificada` dentro de `hayModificaciones`, garantizando que marcar o desmarcar cualquier adjunto u horómetro active el botón de guardado con PIN FES.
     - Clarificada la etiqueta de la casilla del horómetro a `[x] ✓ Adjuntar en PDF Mandante` / `[ ] ✗ No adjuntar en PDF`.

## [Portal Web GSP & Backend] - Versión 1.0.211
- **Ambiente:** `prod`
- **Fecha de Despliegue:** 2026-11-11 13:50:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-prod`, `/home/nodeadmin/proyectos/lean-services-gsp-prod`
- **Requerimientos Asociados:** `REQ-1151`
- **Especificación Técnica:** Soporte Urgencias Report Diario - Acuerdos Reunión Yara Mendoza 11-Nov 13:14 (`reportDiarioPdfService.js` y `ModalVisorReport.vue`):
  1. **Inclusión Integral de Evidencias Fotográficas y Anexos en PDF Oficial (`reportDiarioPdfService.js`):**
     - Corregida la resolución de anexos en el motor de renderizado de PDF oficial para iterar sobre la totalidad del arreglo `privacidad.docs_incluidos_pdf` consultando `tfmg_file` en lugar de esperar un único identificador aislado.
     - Conversión automática de imágenes a Base64 e inclusión en `anexosImagenes` del informe oficial.
     - Incorporación de respaldo automático de `foto_horometro` hacia `fotoIni` cuando se solicita incluir foto inicial y viene registrada desde terreno en la PWA.
  2. **Editabilidad de Horas a Facturar para Redondeo Contable (`ModalVisorReport.vue`):**
     - Habilitado input numérico interactivo para el campo `horas_facturables` en la tarjeta "💰 A Facturar" cuando el analista se encuentra en modo ajuste.
     - Integración del valor en `formAjustes` y en la detección reactiva de modificaciones (`esHorasFacturablesModificadas` y `hayModificaciones`).
     - Incorporación de botón "Auto" para restablecer de forma inmediata el cálculo automático basado en base mínima y horas computables al mandante.
     - Despacho y persistencia directa en PostgreSQL mediante la validación con firma PIN FES en el endpoint `/operaciones/reports/:id/ajustar`.

## [Portal Web GSP] - Versión 1.0.210
- **Ambiente:** `prod`
- **Fecha de Despliegue:** 2026-11-11 12:40:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-prod`
- **Requerimientos Asociados:** `REQ-1150`
- **Especificación Técnica:** Hotfix Crítico de Apertura de Reportes Diarios Digitales (`ModalVisorReport.vue` y `Torre.vue`):
  1. **Corrección de Referencia Faltante `reactive` (`ModalVisorReport.vue`):**
     - Corregido `ReferenceError: reactive is not defined` importando formalmente `reactive` desde `'vue'`. Dicha omisión provocaba una excepción fatal no controlada durante el ciclo `setup()` del componente, impidiendo que el visor se montara al hacer clic en cualquier botón de auditoría.
  2. **Teleportación Global al Body (`ModalVisorReport.vue`):**
     - Envuelto el contenedor raíz del modal en `<Teleport to="body">` para romper el confinamiento de contexto de apilamiento CSS generado por ancestros con `transform` y animaciones (`animate-fadeIn`), garantizando que la superposición modal ocupe la totalidad del viewport (`fixed inset-0 z-[100]`).
  3. **Activación Explícita de Modo Auditoría Interactiva (`Torre.vue`):**
     - Pasados explícitamente los atributos `:readonly="false"` y `:modo-edicion-inicial="true"` en la invocación de `ModalVisorReport` dentro de la Torre de Control para abrir inmediatamente el formulario interactivo al presionar "Auditar y Validar".

## [Portal Web GSP & Backend] - Versión 1.0.209
- **Ambiente:** `prod`
- **Fecha de Despliegue:** 2026-11-11 11:58:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-prod`
- **Requerimientos Asociados:** `REQ-1149`
- **Especificación Técnica:** Desbloqueo y Habilitación de Modo Edición en Reportes Diarios Digitales desde Control Operativo Vivo e Inbox PMO (`ModalVisorReport.vue` y `ControlOperativoVivo.vue`):
  1. **Apertura Directa en Modo Edición (`ModalVisorReport.vue`):**
     - Incorporada la propiedad reactiva `modoEdicionInicial` (por defecto `true`). Al abrir el Report Diario desde `Auditar y Validar` en Torre de Control o `Report D1` en Control Operativo Vivo, el visor se inicializa con `modoAjuste = true`, desplegando de inmediato los campos interactivos de horarios, horómetros, odómetros, tripulación y standby para su auditoría y ajuste sin requerir clics adicionales.
     - Blindaje del parseo defensivo de `ajustes_analista` para formatos string u objeto provenientes de la base de datos PostgreSQL.
  2. **Resolución de Bloqueo en Apertura desde Control Operativo Vivo (`ControlOperativoVivo.vue`):**
     - Sustituida la regla restrictiva de fecha en `buscarReportDelDia` por resolución escalonada: búsqueda por `id_reporte_avance`, normalización ISO a 10 caracteres (`YYYY-MM-DD`), coincidencia por correlativo de día o selección del reporte único de la OT.
     - Generación de borrador contextual en memoria en caso de que aún no exista fila previa en base de datos para la jornada, garantizando que el botón `[ 📋 Report D1 ]` siempre abra el formulario editable para registrar la auditoría operativa.

## [Portal Web GSP & Backend] - Versión 1.0.208
- **Ambiente:** `prod`
- **Fecha de Despliegue:** 2026-11-11 11:25:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-prod`, `/home/nodeadmin/proyectos/lean-services-gsp-prod`
- **Requerimientos Asociados:** `REQ-1148`
- **Especificación Técnica:** Ajustes Operativos y Gobernanza en ITS (Eliminación Viático Sec 2 PDF, Recomendación Universal Viáticos, Editabilidad Yara) y Desbloqueo de Reportes en Matriz PMO (`controlVivoController.js`, `itsPdfService.js`, `itsController.js`, `ModalITS.vue`):
  1. **Hotfix Desbloqueo Reportes Matriz PMO (`controlVivoController.js`):**
     - **Resolución de Error SQL en Observaciones:** Eliminada la referencia a la columna inexistente `updated_at = NOW()` en `tedp_reporte_avance` que causaba error HTTP 500 al guardar observaciones y bloqueaba la apertura de reportes en la bandeja de entrada PMO.
  2. **Eliminación de Columna Viático en Sección 2 PDF (`itsPdfService.js`):**
     - **Ajuste de Tabla de Control de Flota:** Eliminada la columna `Viático ($)` (cabecera, fila y celda de totalizador), reduciendo el ancho total a 13 columnas (`colspan="13"`). La liquidación financiera de viáticos queda centralizada exclusivamente en la Sección 3 (Costos Operacionales).
  3. **Recomendación Automática Universal de Horas de Viático (`ModalITS.vue` e `itsController.js`):**
     - **Cálculo de Desplazamiento Total:** Las horas de viático ahora calculan automáticamente el tiempo total de desplazamiento desde la salida hasta el retorno a la base descontando colación (`diffMinutes(hora_salida, hora_retorno) - colacion_minutos`), aplicando universalmente a faenas, fletes y traslados sin forzar 0.
  4. **Gobernanza RBAC de Editabilidad en Front (`ModalITS.vue`):**
     - **Control Exclusivo para Yara Mendoza:** Habilitada la edición manual de las columnas `Hrs Servicio` y `Hrs Viáticos` exclusivamente para el perfil de Yara Mendoza (`ymendoza@gruassanpablo.com` / `id_user = 65`), con recálculo dinámico en caliente de los totales del ITS, manteniéndose en modo solo lectura para el resto de usuarios.

## [Portal Web GSP & Backend] - Versión 1.0.207
- **Ambiente:** `dev` & `prod`
- **Fecha de Despliegue:** 2026-11-10 16:05:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-prod`, `/home/nodeadmin/proyectos/lean-services-gsp-prod`
- **Requerimientos Asociados:** `REQ-1147` (`SPEC-098 v1.1.0`)
- **Especificación Técnica:** Filtro de Privacidad Granular para Fotografías y Documentos en PDF Oficial de Report Diario y Corrección Crítica en ModalITS (`reportDiarioPdfService.js`, `reportDiarioController.js`, `ModalVisorReport.vue`, `ModalITS.vue`):
  1. **REQ-1147 (Filtro de Privacidad y Selección Granular en PDF Report — SPEC-098 v1.1.0):**
     - **Resguardo de Telemetría Interna (INV-PRIV-01):** Fotografías de tablero, horómetro y odómetro capturadas en terreno se excluyen por defecto del PDF oficial del cliente para proteger la información interna de flota de GSP. Solo se incorporan si el analista activa explícitamente el flag en la consola de validación.
     - **Selección Granular en UI (ModalVisorReport.vue):** Incorporados switches interactivos en Bloque 2 para Foto Inicio y Término (`[ ] Incluir en PDF Mandante`) y casillas individuales por fila en Bloque 2.B (`Documentos y Fotografías del Día`).
     - **Persistencia y Motor PDF (reportDiarioPdfService.js & reportDiarioController.js):** Persistencia estructurada en `tedp_reporte_avance.ajustes_analista.privacidad_pdf` y filtrado condicional en `resolverAnexosDelReporte`.
  2. **Hotfix ModalITS (TypeError formatPesos is not a function):**
     - **Corrección en ModalITS.vue:** Sustitución de `formatPesos` por `formatMoneda` en tarjeta de resumen financiero (líneas 297 y 301) y declaración de alias defensivo `const formatPesos = formatMoneda;`, restaurando la apertura inmediata del formulario de ITS en Torre de Control (Caso Ferrocarriles del Pacífico `GSP-2611-00001`).

## [PWA GSP & Backend] - Versión 1.0.65 (PWA) / 1.0.207 (Backend)
- **Ambiente:** `dev` & `prod`
- **Fecha de Despliegue:** 2026-11-10 11:45:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/pwa-gsp-prod/`, `/var/www/html/pwa-gsp-dev/`, `/home/nodeadmin/proyectos/lean-services-gsp-prod` & `/home/nodeadmin/proyectos/lean-services-gsp`
- **Requerimientos Asociados:** `REQ-1143` (`SPEC-006`), `REQ-1145` (`SPEC-065`)
- **Especificación Técnica:** Deshabilitación temporal de la regla de validación de odómetro incremental en PWA (`ViajeConductor.vue`) y backend (`reportDiarioController.js`, `viajeModel.js`), saneamiento correctivo en base de datos de lecturas corruptas de kilometraje en la flota (`tequ_equipo`, `tequ_log_desplazamiento`), e incremento formal de versión a `v1.0.65` para forzar la actualización de caché del Service Worker en los dispositivos móviles de los operadores en terreno.

## [Portal Web GSP & Backend] - Versión 1.0.206
- **Ambiente:** `dev` & `prod`
- **Fecha de Despliegue:** 2026-11-09 20:50:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev`, `/var/www/html/lg-gsp-prod`, `/home/nodeadmin/proyectos/lean-services-gsp-prod` & `/home/nodeadmin/proyectos/lean-services-gsp`
- **Requerimientos Asociados:** `REQ-1144` (`SPEC-125`), `REQ-1137` (`SPEC-125`), `REQ-1140` (`SPEC-124`)
- **Casos de Soporte Vinculados:** `CASO-20261109-05`
- **Especificación Técnica:** Gobernanza Integral del ITS en Servicios a Valor Fijo (Suma Alzada), Regla Determinista de Flota con Report/Viaje, Campos de Registro de Viaje, Glosas Operacionales de Sección 3 y Resolución 100% Relacional ("Cero Parches" / Cero Hardcoding) (`GestorOportunidades.vue`, `proyectoModel.js`, `itsController.js`, `itsPdfService.js`, `ModalITS.vue`, BD PostgreSQL):
  1. **REQ-1144 (Preventa y Servicios a Valor Fijo en ITS — SPEC-125 / CASO-20261109-05):**
     - **Supresión de Líneas Fantasma de Rigger ($0):** En `GestorOportunidades.vue` (`onRequiereRiggerChange`) y `proyectoModel.js` (`generarCotizacionVersion`), marcar `"Con Rigger"` en una línea de grúa registra el atributo operativo sin insertar líneas comerciales separadas a `$0` ni heredarle el monto global del negocio en el ITS.
     - **Modalidad Contractual `Valor Fijo (Suma Alzada)`:** En `itsController.js` e `itsPdfService.js`, los contratos a `Valor Fijo` (`VALOR_FIJO` / `SUMA_ALZADA` / `SERVICIO`) operan con `horas_minimas_diarias = 0`, imprimiendo en Sección 1 `SERVICIO VALOR FIJO (SUMA ALZADA)`, `NO APLICA (VALOR FIJO)` y `$1.000.000 (VALOR FIJO)`, y en Sección 2 `HRS REPORT = 00:00` (`Valor Fijo (S/Mín.)`).
  2. **REQ-1144 (Regla Determinista de Flota con Report/Viaje y Campos de Registro de Viaje — SPEC-125):**
     - **Exclusión de Semirremolques sin Motor:** En `itsController.js` e `itsPdfService.js`, la Sección 2 despliega únicamente vehículos motorizados que posean un Report Diario (`tedp_reporte_avance`) y/o un Registro de Viaje (`tequ_log_desplazamiento`) activo, excluyendo semirremolques, plataformas o camas bajas sin motor (`id_subcategoria = 84` / `JC.2796-2`).
     - **Campos `tipo_viaje` y `comentario_viaje`:** Incorporados los controles editables de `Tipo de Viaje` (`IDA_Y_RETORNO`, `SOLO_IDA`, `SOLO_RETORNO`, `APOYO_CONTRAPESOS`) y `Comentario / Glosa del Viaje` (`obs_termino`) en `ModalITS.vue` e `itsPdfService.js`, y ampliado el constraint `tits_jornada_detalle_tipo_servicio_check` en PostgreSQL para admitir `'REGISTRO_VIAJE'`.
  3. **REQ-1144 & REQ-1137 (Glosas Operacionales de Sección 3, Rol Rigger y Resolución 100% Relacional Cero Hardcoding — SPEC-125):**
     - **Movilización Dual (`Tipo + Glosa`):** Separación e impresión simultánea de `tipo_movilizacion` y `ruta_detalle` (`[Tipo Movilización] — [Glosa / Ruta]`) en Web y PDF sin sobrescritura.
     - **Condición Editable en Viático de Alimentación:** Columna `Condición Movimiento Día` (`concepto_detalle`) habilitada como campo editable con sugerencias `<datalist>` en `ModalITS.vue` y reflejada en el PDF Oficial.
     - **Preservación de Rol `RIGGER` y Formato Reloj `hh:mm`:** Conservación estricta del rol `RIGGER` (`$0` sueldo fijo mensual / `tarifa_no_aplica = true`), exclusión de choferes de camión en sugerencia automática de viáticos (`REQ-1137`), formato reloj `hh:mm` en todas las tablas y erradicación del 100% de patentes y nombres hardcodeados en código fuente.

## [Portal Web GSP & Backend] - Versión 1.0.205
- **Ambiente:** `dev` & `prod`
- **Fecha de Despliegue:** 2026-11-09 14:35:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev`, `/var/www/html/lg-gsp-prod`, `/home/nodeadmin/proyectos/lean-services-gsp-prod` & `/home/nodeadmin/proyectos/lean-services-gsp`
- **Requerimientos Asociados:** `REQ-1135` (`SPEC-121`), `REQ-1136` (`SPEC-122`), `REQ-1139` (`CASO-20261109-04`)
- **Casos de Soporte Vinculados:** `CASO-20261109-04`, `CASO-20261109-05`, `CASO-20261109-06`
- **Especificación Técnica:** Proyección Temporal de Servicios Mensuales en Flota Gantt, Layout a Dos Paneles con PDF Amplio y Consola de Decisión en ModalITS, y Auditoría Forense de Salida de Planta en OT 17 (`Torre.vue`, `ModalITS.vue`, BD PostgreSQL):
  1. **REQ-1135 (Proyección de Servicios Mensuales y Multiequipo en Flota Gantt — SPEC-121 / CASO-20261109-05):**
     - **Resolución Operativa Real:** En `Torre.vue`, `getEventoEquipoEnDia` consume determinísticamente la ventana contractual calculada por `getFichaOperativa(p)` (`fechaEjecIniIso` a `fechaEjecFinIso`), subsanando el desfase con las columnas planas de cabecera en servicios mensuales (caso Inarco `GSP-2611-00006` y `GSP-2611-1830-001` de noviembre de 2026).
     - **Asociación Exhaustiva de Flota:** Enriquecida `getFichaOperativa` con `equiposIds = Array.from(allEqIds)`, permitiendo proyectar barras de faena para equipos asignados mediante `lineas_servicio`, `recursos_asignados`, `flota_traslado_ids` o `equipos_ids`.
     - **Visibilidad Permanente:** Los equipos con contratos mensuales se mantienen visibles aun con el toggle *"Ocultar sin movimiento"* activo.
  2. **REQ-1136 (Reestructuración Layout a Dos Paneles y Visor PDF Amplio en ModalITS — SPEC-122 / CASO-20261109-06):**
     - **Acuerdo Formal de Reunión Cumplido:** Erradicada la compresión vertical del visor documental. Implementado layout de 2 columnas en modo revisión ejecutiva (`esModoRevisionEjecutiva`):
       - *Panel Izquierdo:* Visor PDF formalizado y firmado en Paso 1 (Yiara Mendoza) en alta resolución y aspecto vertical de hoja técnica (`w-full h-full`), con accesos directos `🔄 Actualizar` y `↗ Abrir en Pestaña`.
       - *Panel Derecho Lateral:* Consola de decisión ejecutiva (`w-[380px]`) con tarjeta financiera resumida, caja de observaciones directas de revisión/devolución, historial cronológico de transiciones y botones destacados `🔏 Aprobar ITS con PIN FES` y `❌ Devolver con Observaciones`.
     - **Altura Forzada:** Asignada altura fija `h-[94vh]` en el contenedor modal durante la revisión para asegurar óptima ergonomía visual.
  3. **REQ-1139 (Auditoría Forense Determinista Salida de Planta OT 17 — CASO-20261109-04):**
     - Auditoría en `sch_leangsp_prod` constató que el operador Nicolás Ceballos (`id_user = 45`) registró salida de patio (08:20:35 CLT) y llegada a faena (08:21:09 CLT) en el Log #53 con exactamente 34 segundos de diferencia y odómetro idéntico (618.888 km).
     - Confirmado que los datos jamás se perdieron; el reporte #52 se sincronizó a las 11:00:33 CLT con 9.00 horas operativas. Ficha canónica emitida en `Soporte/CASO-20261109-04_Auditoria_Forense_OT17_Salida_Planta_Nicolas_Ceballos.md`.

## [Portal Web GSP & Backend] - Versión 1.0.204
- **Ambiente:** `dev` & `prod`
- **Fecha de Despliegue:** 2026-11-09 10:55:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev`, `/var/www/html/lg-gsp-prod`, `/home/nodeadmin/proyectos/lean-services-gsp-prod` & `/home/nodeadmin/proyectos/lean-services-gsp`
- **Requerimientos Asociados:** `REQ-1134` (`SPEC-120`)
- **Casos de Soporte Vinculados:** `CASO-20261109-01`, `CASO-20261109-02`, `CASO-20261109-03`
- **Especificación Técnica:** Normalización de Costos Directos en ITS, Resguardo DDL en Backlog y Reseteo Preventivo de Odómetros en Flota (`ModalITS.vue`, `backlogController.js`, BD PostgreSQL):
  1. **REQ-1134 (Normalización y Eliminación Reactiva en Sección 3 de ModalITS — SPEC-120 / CASO-20261109-03):**
     - **Desenvolvimiento Seguro de Reactividad:** Implementada la función pura `normalizarCatKey` en `ModalITS.vue` para resolver identificadores de categoría suministrados tanto como `RefImpl` reactivos (`$setup.tabCostoActiva`) como primitivas `String`.
     - **Corrección Botón Basurero:** En `eliminarItemCosto`, resolución de clave canónica normalizada para ejecutar determinísticamente `.splice(idx, 1)` y disparar `recalcularTotales()` sin evaluar a `undefined`.
     - **Homologación de Diccionarios Frontend-Backend:** Mapeo bidireccional entre la nomenclatura de base de datos (`subcontrato_flete`, `gastos_extra`) y el estado del cliente (`subcontratacion_flete`, `gastos_extraordinarios`), blindando igualmente `agregarItemCosto`, `toggleDeclararSinCosto`, `getEstadoCategoria`, `getSubtotalCategoria` y `necesitaColumnaOC`.
  2. **CASO-20261109-02 (Erradicación de DDL en Tiempo de Ejecución y Ajuste de Ownership en tcfg_backlog):**
     - Removida la sentencia `ALTER TABLE` evaluada en cada petición dentro de `ensureTables()` en `backlogController.js`, aislando la API de tickets a operaciones DML (`SELECT`, `INSERT`, `UPDATE`).
     - Transferido el ownership de las tablas `tcfg_backlog` y `tcfg_releases` a `usr_leangsp_prod` y `usr_leangsp` con privilegios completos.
  3. **CASO-20261109-01 (Desbloqueo de Odómetro y Calibración en Flota General):**
     - Reseteado a `0.00` el `odometro_acumulado` en `sch_leangsp_prod.tequ_equipo` y `sch_leangsp.tequ_equipo` para la Grúa Telescópica Liebherr LTM-1055 (Equipo 36, `CCCB.38-1`) operada por Claudio Gallardo en OT 62 y Tadano GT 750EL (Equipo 43, `TYGC.45-1`), eliminando odómetros residuales de prueba mock que bloqueaban el registro de salida en faena.

## [Portal Web GSP & Backend] - Versión 1.0.203
- **Ambiente:** `dev` & `prod`
- **Fecha de Despliegue:** 2026-11-08 22:00:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev`, `/var/www/html/lg-gsp-prod`, `/home/nodeadmin/proyectos/lean-services-gsp-prod` & `/home/nodeadmin/proyectos/lean-services-gsp`
- **Requerimientos Asociados:** `REQ-1132` (`SPEC-061` v2.0), `REQ-1133` (`SPEC-061` v2.1)
- **Especificación Técnica:** Rediseño UX Torre PMO y Agrupación Jerárquica por OT en Reports Diarios (`Torre.vue` y `estadoPagoController.js`):
  1. **REQ-1132 (Rediseño UX Torre PMO, Unificación Kanban, Vista Cardex, Flota Gantt e Invariante Contable):**
     - **Unificación Kanban:** Eliminada la vista simple y unificada `Kanban + Filtros` como vista única `Kanban`, integrando la barra de fechas con fichas disponibles.
     - **Renombrado Vista Cardex:** Erradicado el término engañoso "3D" en toda la interfaz, formalizándose como `Vista Cardex`.
     - **Flota Gantt:** Incorporados 5 KPIs superiores (Equipos con movimiento, sin movimiento, OTs activas, horas operadas y devengado valorizado), filtro de fechas Desde-Hasta, toggle Ocultar sin movimiento, acordeón colapsable por categoría operativa y columna Devengado ($) computada de reports reales.
     - **Invariante Contable Nov 2026:** En `estadoPagoController.js`, corregido cómputo de líneas globales/diarias y distribución de horas para garantizar que el Devengado no sobrepase el Comprometido contractual.
  2. **REQ-1133 (Agrupación Jerárquica por OT en Bandeja de Reports Diarios):**
     - En la bandeja `1. Reports Diarios` de Torre PMO (`pmoVistaSecundaria === 'pendientes_reports'`), erradicada la grilla plana. Los reportes se agrupan en nivel 1 bajo la OT con cabecera de datos ejecutivos (código OT, cliente mandante, faena, rango de fechas, conteo de reports, horas facturables/operadas y botón directo `🏢 Abrir OT`).
     - En nivel 2, las fechas de cada report cuelgan ordenadas cronológicamente bajo su respectiva OT (`↳ Fecha · Día correlativo #N`), con acceso a su PDF oficial con firma FES y visor de auditoría.
     - Botón `📂 Expandir OTs / 📁 Colapsar OTs` y contador reactivo de OTs agrupadas.

## [Portal Web GSP & Backend] - Versión 1.0.202
- **Ambiente:** `dev` & `prod`
- **Fecha de Despliegue:** 2026-11-07 18:15:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev`, `/var/www/html/lg-gsp-prod`, `/home/nodeadmin/proyectos/lean-services-gsp-prod` & `/home/nodeadmin/proyectos/lean-services-gsp`
- **Requerimientos Asociados:** `REQ-1127` (`SPEC-116`), `REQ-1128` (`SPEC-117`), `REQ-1129` (`SPEC-118`), `REQ-1131` (`SPEC-119`)
- **Especificación Técnica:** Estabilización Ejecutiva y Resolución de Fondo Cero Parches (ITS, Viáticos RER/Riggers, Colación, Backlog Multimedia y Combustible Convoy):
  1. **REQ-1127 (Modo de Revisión Ejecutiva en ITS):** En `ModalITS.vue`, para pasos de supervisión directiva (Paso 2 Operaciones y Paso 3 Contabilidad), se bloquea la edición de datos operativos y se despliega directamente el visor completo del PDF oficial firmado con PIN FES en Paso 1 (Yiara Mendoza), acompañado de barra ejecutiva con botones `Aprobar ITS (PIN FES)` y `Devolver con Observaciones`.
  2. **REQ-1128 & Erradicación de Fallbacks de Colación:**
     - En `controlVivoController.js` y `reportDiarioController.js`, erradicados fallbacks `colacion || 1.0` y `diffMin - 60`, preservando estrictamente `0` colación.
     - En `reportDiarioController.js` y `itsController.js`, implementado fallback dinámico desde `ejecV1.tripulacion_asignada` hacia `tedp_reporte_avance.id_user_rigger` y `nombre_rigger`, garantizando la liquidación obligatoria de viáticos para Riggers / RER según escala tabular ($7.000 base 8h, +$1.000/h extra, tope $18.000).
     - **Datafix Masivo en Producción:** Actualizados los reportes de OT 35 (Inarco) asignando a Alfonso Maldonado (`id_user = 21`) con $8.000 diarios, y barrido transversal ejecutado en toda la base de datos (OTs 30, 31, 32, 35, 44, 51, 62).
  3. **REQ-1129 (Soporte Multimedia en Backlog):** Agregada columna `adjuntos JSONB DEFAULT '[]'::jsonb` en `tcfg_backlog` (DEV y PROD). En `BacklogView.vue`, incorporada captura directa de capturas de pantalla pegadas con `Ctrl+V`, selector de archivos, miniaturas con borrado y visor modal Lightbox en alta resolución.
  4. **REQ-1131 (Combustible Multiequipo por OT y Hitos Excel):** En `itsController.js`, enlace multiequipo `(cs.id_proyecto = $1 OR ld.id_proyecto = $1)` para capturar combustible de ramplas y vehículos de apoyo (caso Besalco). En `estadoPagoController.js`, erradicada máscara estática `18:00` en Excel Combustible, formateando los hitos con la marca temporal real en huso `America/Santiago`.
  5. **Alineación de Secuencias PostgreSQL:** Secuencias de todas las tablas en `sch_leangsp_prod` y `sch_leangsp` sincronizadas con sus valores máximos de ID.

## [Portal Web GSP & Backend] - Versión 1.0.201
- **Ambiente:** `dev` & `prod`
- **Fecha de Despliegue:** 2026-11-06 17:55:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev`, `/var/www/html/lg-gsp-prod`, `/var/www/html/lg-gsp`, `/home/nodeadmin/proyectos/lean-services-gsp-prod` & `/home/nodeadmin/proyectos/lean-services-gsp`
- **Requerimientos Asociados:** `REQ-1125` (`SPEC-115`)
- **Especificación Técnica:** Resolución de Piso Mínimo Contractual en Reportes Diarios e ITS para Modalidad Mensual (`controlVivoController.js`, `reportDiarioPdfService.js`, `itsController.js`, `itsPdfService.js`):
  1. **Eliminación de Imposición de 8.0 Horas Diarias en Servicios Mensuales:** En servicios con modalidad mensual (`HRS_MES` / `Horas Mes Mínimas`), `resolverPisoMinimoContractual` retorna `0.0`, imputando las horas reales de trabajo (`horas_facturables = horas_operadas`) y anulando sobretiempos diarios espurios (`horas_sobretiempo = 0.0`), acumulando las horas al bolsón mensual pactado en la OT.
  2. **Actualización de Plantillas PDF de Report Diario e ITS:** Inclusión de la leyenda *"Sin mínimo diario (Modalidad Mensual — X hrs/mes pactadas en OT)"* en Sección 2 y Sección 3 del Report Diario oficial, y liquidación en base a horas operadas efectivas en el ITS.
  3. **Datafix y Regeneración Física de 13 PDFs en Producción:** Regularización de los 13 reportes de las OTs 27, 35 y 36 en `sch_leangsp_prod.tedp_reporte_avance` (Día 5 de Inarco con 6.0 hrs facturables exactas) y regeneración de los archivos físicos en `/u05/LeanDocs/GSP/prod/reports/`.

## [Portal Web GSP & Backend] - Versión 1.0.200
- **Ambiente:** `dev` & `prod`
- **Fecha de Despliegue:** 2026-11-05 18:45:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev`, `/var/www/html/lg-gsp-prod`, `/var/www/html/lg-gsp`, `/home/nodeadmin/proyectos/lean-services-gsp-prod`, `/home/nodeadmin/proyectos/lean-services-gsp-dev` & `/home/nodeadmin/proyectos/lean-services-gsp`
- **Requerimientos Asociados:** `REQ-1124` (`SPEC-078`)
- **Especificación Técnica:** Ajustes al ITS Real (Referencia `GSP-2611-00001` FEPASA): Marcador `Servicio Urbano` / `Servicio Rural` en Sección 2, Columnas `HRS SERVICIO` (según régimen Urbano/Rural) y `HRS VIÁTICOS` (Puerta a Puerta Universal) en Web y PDF, y Corrección de Colación `0m` y Hora de `RETORNO` en el PDF Oficial (`itsController.js`, `ModalITS.vue`, `itsPdfService.js`):
  1. **Marcador de Régimen `Servicio Urbano` / `Servicio Rural` en Sección 2 (`ModalITS.vue` e `itsPdfService.js`):**
     - Incorporación del marcador visual `Servicio Urbano` o `Servicio Rural` junto al badge de `# Jornadas Activas` en el encabezado de la Sección 2 de `ModalITS.vue` y en el título de la Sección 3 del PDF Oficial.
  2. **Renombramiento de `HRS REALES` a `HRS SERVICIO` con Aplicación de Política Urbano/Rural e Incorporación de Columna `HRS VIÁTICOS` (`itsController.js` y `ModalITS.vue`):**
     - **`HRS SERVICIO`:** Cálculo según política comercial de cobro: en régimen `URBANO` desde `SALIDA` (Planta San Pablo) hasta `TÉRMINO` (Fin faena en obra) menos `COLACIÓN` (`13:00 - 07:30 - 0m = 05:30 hrs` en `GSP-2611-00001`), y en régimen `RURAL` desde `LLEGADA` (Llegada a obra) hasta `TÉRMINO` menos `COLACIÓN`, con recálculo inmediato al alternar el selector Urbano/Rural.
     - **`HRS VIÁTICOS`:** Nueva columna universal (independiente de si es Urbano o Rural) calculada puerta a puerta desde `SALIDA` (Salida de Planta San Pablo) hasta `RETORNO` (Retorno a Planta San Pablo) menos `COLACIÓN` (`13:51 - 07:30 - 0m = 06:21 hrs` en `GSP-2611-00001`), con precisión de 2 decimales (`.toFixed(2)`) para preservar el minuto exacto en formato reloj `HH:mm`.
  3. **Corrección de Colación `0m`, Columna `RETORNO` y Columnas `HRS SERVICIO` / `HRS VIÁTICOS` en el PDF Oficial (`itsPdfService.js`):**
     - Eliminación del fallback erróneo `|| 60` sobre `colacion_minutos` que transformaba `0` minutos en `60m`, normalización de hitos horarios a `HH:mm` e incorporación de las columnas `RETORNO` (`13:51`), `HRS SERVICIO` (`05:30 h`) y `HRS VIÁTICOS` (`06:21 h`) con sus respectivos subtotales en la Sección 3 y Anexo 7 del PDF Oficial.

## [Portal Web GSP & Backend] - Versión 1.0.199
- **Ambiente:** `dev` & `prod`
- **Fecha de Despliegue:** 2026-11-05 12:50:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev`, `/var/www/html/lg-gsp-prod`, `/var/www/html/lg-gsp`, `/home/nodeadmin/proyectos/lean-services-gsp-prod`, `/home/nodeadmin/proyectos/lean-services-gsp-dev` & `/home/nodeadmin/proyectos/lean-services-gsp`
- **Requerimientos Asociados:** `REQ-1120`, `REQ-1121`, `REQ-1122`, `REQ-1123` (`SPEC-065`, `SPEC-078`, `SPEC-047`)
- **Especificación Técnica:** Proyección y Edición de `obs_validador` del Report Diario en la Tarjeta de Torre PMO (`REQ-1120`), Visualización de Horas en Formato Reloj `HH:mm` (`REQ-1121`), Restricción del Resumen Ejecutivo Financiero del ITS exclusivamente para el Perfil `SECRETARIA` con Firma FES y Notificación a Yiara (`REQ-1122`), y Automatización de Notificación por Email con Link al PDF Firmado de Visita a Terreno (`id_template = 80`) (`REQ-1123`):
  1. **Visualización y Edición Sincronizada de `obs_validador` (Observaciones de Validación del Report Diario) en la Tarjeta de Torre PMO (`REQ-1120` — `controlVivoController.js`, `ControlOperativoVivo.vue`, `ModalVisorReport.vue`):**
     - Proyección del campo `tedp_reporte_avance.obs_validador` (`Observaciones de Validación` ingresado por la Analista de Control de Gestión en `ModalVisorReport.vue`) dentro de cada día de `franja_multidia`, desplegándolo en la parte inferior del día seleccionado de la tarjeta PMO (`ControlOperativoVivo.vue`) con badge `💬` en la cinta de días para lectura inmediata de RRHH (Tesalia Malatesta) y Operaciones (Jorge Ponce / Yiara Mendoza), y habilitando su edición bidireccional tanto en `ControlOperativoVivo.vue` (`clave_actividad === 'OBS_VALIDADOR'` en `overrideHitoActividad`) como en `ModalVisorReport.vue` (`guardarObsValidadorDirecto`).
  2. **Visualización de Duraciones y Totales Horarios en Formato Reloj `HH:mm` (`REQ-1121` — `ModalITS.vue`, `ItsTransicionView.vue`, `ModalVisorReport.vue`, `itsPdfService.js`):**
     - Incorporación de `formatHorasHHMM` para representar las horas operadas, horas facturables, sobretiempo, liquidación de operador y totales de jornadas en formato reloj `HH:mm` (ej. `05:30 hrs` en lugar de `5.5 hrs`), preservando internamente los valores numéricos exactos para el cálculo financiero.
  3. **Restricción del Resumen Ejecutivo Financiero del ITS exclusivamente para el Perfil `SECRETARIA` + Firma FES y Notificación a Yiara (`REQ-1122` — `ModalITS.vue`, `ItsTransicionView.vue`, `itsController.js`):**
     - Ocultamiento exclusivo para el perfil `SECRETARIA` (`esRolSecretaria` / `rolActivo === 'SECRETARIA'`, manteniendo visibilidad completa para `OPERACIONES_EJEC` y demás roles operativos) del panel izquierdo de Balance Financiero / P&L (Venta Neta, Costos consolidados, Utilidad Bruta y Margen %), habilitación de firma FES en el Paso 1 (`Elaboración`) para usuario autenticado y notificación automática por correo/WhatsApp a **Yiara Mendoza** (`ymendoza@arriendosanpablo.cl`, `id_user = 65`) y Jefatura de Operaciones.
  4. **Automatización de Notificaciones por Correo al Firmar Visita a Terreno (`id_template = 80`) (`REQ-1123` — `signatureController.js`):**
     - Al completarse la firma FES y sellado PDF (`postSignature3`) de un survey con `id_template = 80` (Informe de Visita a Terreno), actualización automática de `tpry_proyecto.estado_solicitud_visita = 'COMPLETADA'` y despacho de notificación por correo electrónico con enlace directo al PDF oficial firmado (`/api/v1/storage/view/{id_doc}`) y acceso al negocio en CRM al Ejecutivo Comercial asignado, Operaciones y Gerencia.

## [Portal Web GSP & Backend] - Versión 1.0.198
- **Ambiente:** `dev` & `prod`
- **Fecha de Despliegue:** 2026-11-05 12:00:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev`, `/var/www/html/lg-gsp-prod`, `/var/www/html/lg-gsp`, `/home/nodeadmin/proyectos/lean-services-gsp-prod`, `/home/nodeadmin/proyectos/lean-services-gsp-dev` & `/home/nodeadmin/proyectos/lean-services-gsp`
- **Requerimientos Asociados:** `REQ-1117`, `REQ-1118`, `REQ-1119` (`SPEC-065`, `SPEC-078`)
- **Especificación Técnica:** Saneamiento de Horarios Validados, Retorno a Planta y Suma Reactiva Manual en ITS (`REQ-1117` — Caso FEPASA `GSP-2611-00001`), Asignación Dinámica de Operadores por Rango de Fechas en Torre PMO (`REQ-1118` — Caso Besalco `GSP-2611-00005`), y Captura/Visualización del Hito `LLEGADA_BASE` en Retorno (`REQ-1119` — Caso Gerardo Barthou `GSP-2611-00003`):
  1. **Prioridad de Horarios Validados, Despliegue de `hora_retorno` y Suma Reactiva Manual en ITS (`REQ-1117` — `itsController.js`, `ModalITS.vue`):**
     - Prioridad determinista de horarios validados por Operaciones (`ajustes_analista.valores_ajustados` y `control_vivo_overrides`) por sobre la marcación GPS cruda del chofer (`07:30` en lugar de `08:35` en FEPASA `GSP-2611-00001`), recálculo de `horas_reales` (`5.5` hrs), resolución integral de `hora_retorno` (`13:52`), preservación de ediciones/inserciones manuales en `costo_hora_operador` y `alimentacion` aún cuando `validado_rrhh` sea verdadero, y edición reactiva de horarios y `Hrs Flete` en `ModalITS.vue` sin reducir pisos mínimos validados.
  2. **Resolución Dinámica de Operadores por Rango de Fechas en Torre PMO (`REQ-1118` — `controlVivoController.js`, `ControlOperativoVivo.vue`):**
     - Evaluación por fecha (`fechaRef`) en `resolverOperadorDeEquipo` y `resolverOperadorAsignado` contra `lineas_servicio[].turnos_operadores` (`fecha_ini <= fechaRef <= fecha_fin`) y `ejecucion_v1.tripulacion_asignada` (`fecha_plan_ini <= fechaRef <= fecha_plan_fin`), inyectando `operador` y `telefono_operador` por día en `franja_multidia` y en `ControlOperativoVivo.vue` (mostrando a Isis Osses el `2026-11-03` y a Mario Concha del `2026-11-04` al `2026-11-06` en `GSP-2611-00005` Besalco).
  3. **Captura y Visualización del Hito `LLEGADA_BASE` en Retorno y Filtro de Equipos Reemplazados (`REQ-1119` — `controlVivoController.js`):**
     - Incorporación del hito `LLEGADA_BASE` (`Llegada a planta (fin retorno)`, `fecha_llegada_patio`) en días `UNICO` y `TERMINO` con sincronización en `tequ_log_desplazamiento` y blindaje retrocompatible, más exclusión de equipos fantasma reemplazados cuando existe asignación formal en `tpry_rel_equipo` (desplegando la grúa `PJYY.20-1` con salida faena `16:00` y llegada a planta `16:42` en `GSP-2611-00003` Gerardo Barthou).

## [Portal Web GSP & Backend] - Versión 1.0.197
- **Ambiente:** `dev` & `prod`
- **Fecha de Despliegue:** 2026-11-04 16:20:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev`, `/var/www/html/lg-gsp-prod`, `/var/www/html/lg-gsp`, `/home/nodeadmin/proyectos/lean-services-gsp-prod`, `/home/nodeadmin/proyectos/lean-services-gsp-dev` & `/home/nodeadmin/proyectos/lean-services-gsp`
- **Requerimientos Asociados:** `REQ-1116` (`Servicio 0012`)
- **Especificación Técnica:** Visualización Resaltada de `Programado / A Disponibilidad` en Preventa y Edición/Asignación de `Condición del Servicio` y `Alimentación / Viáticos` en `2. Validación & Diff` de Operaciones (`GestorOportunidades.vue`):
  1. **Resaltado Visual y Persistencia de `Condición del Servicio` en Preventa:**
     - Incorporación de estilo activo con borde/fondo ámbar (`bg-amber-500/20 border-amber-400 text-amber-300`) e indicador `✓` en las opciones `Programado` y `A Disponibilidad` de Preventa, garantizando su visibilidad aún cuando el formulario esté bloqueado (`<fieldset :disabled="isBloqueadoComercial">`) tras enviarse a Operaciones, y normalización de su lectura desde `crm_v1`, `snapshot_comercial` y `cotizaciones_historicas`.
  2. **Edición de `Programado / A Disponibilidad` y Asignación de `Alimentación / Viáticos` en `2. Validación & Diff` de Operaciones:**
     - Incorporación en `2. Validación & Diff` (debajo de `Pestaña B: Estructurador de Servicios`) del bloque editable `1. Condición del Servicio (Validación Operaciones)` y `2. Indicadores de Traslado, Alimentación y Alojamiento`, permitiendo a Operaciones corregir `Programado / A Disponibilidad` y asignar/modificar `Alimentación`, `Traslado` y `Alojamiento` con trazabilidad de diferencias (`hasDiff`).

## [Portal Web GSP, PWA & Backend] - Versión 1.0.196 (PWA 1.0.63)
- **Ambiente:** `dev` & `prod`
- **Fecha de Despliegue:** 2026-11-04 16:00:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev`, `/var/www/html/lg-gsp-prod`, `/var/www/html/lg-gsp`, `/var/www/html/lg-gsp-dev/pwa`, `/var/www/html/lg-gsp-prod/pwa`, `/home/nodeadmin/proyectos/lean-services-gsp-prod`, `/home/nodeadmin/proyectos/lean-services-gsp-dev` & `/home/nodeadmin/proyectos/lean-services-gsp`
- **Requerimientos Asociados:** `REQ-1113`, `REQ-1114`, `REQ-1115`, `SPEC-016 v4.6.0`
- **Especificación Técnica:** Eliminación de Piso Mínimo Diario en Reports de Servicios Mensuales y Regularización de Report Existente (`REQ-1113`), Aumento Integral de Tipografía en PDF de Orden de Trabajo con `--disable-smart-shrinking` (`REQ-1114`), e Ingreso de Cotización a Nombre de Otro Ejecutivo y Reasignación de Ejecutivo Responsable por Administrador (`REQ-1115`):
  1. **Reports de Servicios Mensuales sin Piso Mínimo Diario y Regularización de Report Existente (`REQ-1113` — `reportDiarioController.js`, `reportDiarioPdfService.js`, `ReportDiarioIzaje.vue`, `ModalVisorReport.vue`, `GestorOportunidades.vue`):**
     - En servicios con modalidad mensual (`unidad` que contiene `'MES'`, ej. `Horas Mes Minimas` / `Horas Mensuales Minimas` como `GSP-2611-00007` METTCO SPA), `resolverPisoMinimoContractualOT` retorna `0` (sin mínimo diario), `horas_facturables = totalComputable` (`horas_operadas + horas_standby_cliente`) y `horas_sobretiempo = 0`, acumulando las horas reales hacia la bolsa mensual.
     - Actualización del PDF oficial del Reporte Diario (`reportDiarioPdfService.js`) para imprimir `Sin mínimo diario (Modalidad Mensual — Acumula horas reales al mes)` en la Sección 2 (`Piso Mínimo Contractual`) y `Sin mín. diario / Acumula mensual` en la Sección 3 (`Piso Mínimo OT`).
     - Regularización en `tedp_reporte_avance` (`DEV` y `PROD`) de los reports de servicios mensuales que tenían `horas_minimas = 8.0` y regeneración de su PDF oficial en `tfmg_file`.
  2. **Aumento Integral del Tamaño de Letra en la Orden de Trabajo (OT) y Regeneración de OTs Vigentes (`REQ-1114` — `proyectoModel.js`):**
     - Incremento de tamaños de fuente en toda la plantilla HTML de `generarOTVersion` (`body: 14px`, `.ot-title: 24px`, `.ot-code: 16px`, `.section-title: 14px`, `.info-grid` y `table.data-table`: `13.5px`, `Descripción del Servicio (Preventa)` e `Instrucciones & Observaciones`: `15px` bold, textos inline `13px–14px`) e incorporación del flag `--disable-smart-shrinking` en `wkhtmltopdf`, más regeneración en disco de los PDFs de las OTs vigentes en `DEV` y `PROD`.
  3. **Ingreso de Cotización por Usuario A a Nombre de Usuario B y Reasignación de Ejecutivo Responsable por Administrador (`REQ-1115` — `GestorOportunidades.vue`, `proyectosController.js`, `proyectoModel.js`):**
     - Selector de `Ejecutivo Comercial Responsable` en `GestorOportunidades.vue` (en el badge superior del header y en `1. Datos de la Oportunidad` fuera del `fieldset` bloqueado) que permite a cualquier usuario A ingresar una cotización a nombre de un ejecutivo B, y habilita a usuarios con perfil Administrador (`esUsuarioAdministrador`) a reasignar el ejecutivo responsable de cualquier proceso comercial en curso (persistiendo inmediatamente `id_usuario_creacion` en `tpry_proyecto` y `id_vendedor`, `vendedor_nombre`, `vendedor_email`, `vendedor_telefono` en `json_field.crm_v1`).

## [Portal Web GSP & Backend] - Versión 1.0.195
- **Ambiente:** `dev` & `prod`
- **Fecha de Despliegue:** 2026-11-04 14:40:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev`, `/var/www/html/lg-gsp-prod`, `/var/www/html/lg-gsp`, `/home/nodeadmin/proyectos/lean-services-gsp-prod`, `/home/nodeadmin/proyectos/lean-services-gsp-dev` & `/home/nodeadmin/proyectos/lean-services-gsp`
- **Requerimientos Asociados:** `REQ-1112`, `CASO-20261104-02`
- **Especificación Técnica:** Restauración Forense de `GSP-2611-00001` (`id_proyecto = 30`, `PLANTA FEPASA`), Blindaje Anti-Regresión de Estado y Preservación de `ejecucion_v1` / `cotizaciones_historicas` ante Pestañas Obsoletas, Corrección de Columna `codigo_interno` en Asignaciones de Equipos y Verificador Automático de Versión Web vs. Servidor (`REQ-1112` / `CASO-20261104-02`):
  1. **Restauración Forense de `GSP-2611-00001` (`id_proyecto = 30`, `PLANTA FEPASA`) en `sch_leangsp_prod`:**
     - Restitución de `id_proyecto_estado = 5` (con proyección automática a `6` Cierre/ITS por tener Report Diario `id_reporte_avance = 10` validado con PDF `id_doc_pdf = 1527`), reconstrucción íntegra de `json_field.ejecucion_v1` (Grúa 70 Ton `id_equipo = 39` `TLXF.37-9`, Operador `id_user = 94` Osvaldo Balboa, Rigger `id_user = 13` Matías Barrales, `ot_versiones` `V1` a `V5` `id_doc = 1573`, `preparacion_salida`, `plan_diario`), fusión de `cotizaciones_historicas` (`v2` `id_doc = 1504` + `v1` `id_doc = 1326`) y poblado de `tpry_asignacion_equipo` / `tpry_asignacion_persona`.
  2. **Candado Anti-Regresión en Backend (`proyectoModel.updateProyecto` & `asignacionRecursosController.js`) y Frontend (`GestorOportunidades.onEmailSent`):**
     - En `proyectoModel.updateProyecto`: bloqueo de regresión de `id_proyecto_estado` (`estadoDB > 1 && estadoEntrante < estadoDB`), preservación profunda de `ejecucion_v1` y claves raíz (`dossier_documentos`, `control_vivo_overrides`, `dias_laborales_override`, `contrato_arriendo`), y fusión no destructiva por `version` de `cotizaciones_historicas`.
     - En `GestorOportunidades.onEmailSent`: pre-sincronización con `GET /proyectos/:id` antes de ejecutar `PUT /proyectos/:id` al enviar una cotización por correo.
     - En `asignacionRecursosController.getAsignacionesEquipo`: corrección de `e.codigo_interno AS codigo_equipo` en `tequ_equipo`.
  3. **Verificador Automático de Versión Web vs. Servidor (`App.vue`, `backlogController.getVersion`, `backlogRoutes.js`):**
     - Nuevo endpoint `GET /api/backlog/version` sin caché (`Cache-Control: no-store`) y guardián reactivo en `App.vue` que compara `__APP_VERSION__` al iniciar, navegar, recuperar foco/visibilidad de pestaña y cada 3 minutos, recargando automáticamente (`window.location.reload()`) cuando detecta una nueva versión en el servidor.

## [PWA GSP & Backend] - Versión 1.0.195 (PWA 1.0.62)
- **Ambiente:** `dev` & `prod`
- **Fecha de Despliegue:** 2026-11-04 15:18:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev/pwa`, `/var/www/html/lg-gsp-prod/pwa`, `/var/www/html/lg-gsp/pwa`, `/home/nodeadmin/proyectos/lean-services-gsp-prod` & `/home/nodeadmin/proyectos/lean-services-gsp`
- **Requerimientos Asociados:** `REQ-1106`, `REQ-1107`, `REQ-1108`, `SPEC-016 v4.6.0`
- **Especificación Técnica:** Eliminación de Referencia a Carlos Mendoza / Tarjeta Copec en Punto 5 de los Servicios (`REQ-1106`), Integración Automática de Documentos y Fotos Adjuntos al Final del PDF Oficial como Páginas de Anexo (`REQ-1107`) y Limpieza de Prellenado del Horómetro en PWA y Backend (`REQ-1108`):
  1. **Eliminación de Referencia a Carlos Mendoza y Tarjeta Copec en Punto 5 (`REQ-1106` — `GestorOportunidades.vue`, `proyectoModel.js`):**
     - Eliminada la solicitud estática de `Carlos Mendoza` (`HW-8842`, `#COPEC-8492`) en `solicitudesCopecPendientes` (`GestorOportunidades.vue`) y reemplazada la glosa `(Carga con Tarjeta Copec en ruta)` por `(Incluido en tarifa del servicio)` en la Sección `5. Suministros, Observaciones & Seguridad en Faena` del PDF de la Orden de Trabajo (`proyectoModel.js`).
  2. **Integración Automática de Documentos y Fotos Adjuntos al Final del PDF Oficial como Anexo (`REQ-1107` — `reportDiarioPdfService.js`, `reportDiarioController.js`):**
     - Implementación de `resolverAnexosDelReporte(data)` en `reportDiarioPdfService.js` para incorporar automáticamente al final del PDF oficial del Reporte Diario cualquier imagen (`JPG/PNG/WebP` o fotografías de horómetro/tablero) como páginas A4 de Anexo (`ANEXO DOCUMENTAL Y EVIDENCIA ADJUNTA`) y fusionar mediante `pdf-lib` cualquier documento `.pdf` adjunto en `tfmg_file` (`id_doc_evidencia`).
     - Actualización de `adjuntarRespaldoFisico` y `obtenerPdfReportDiario` en `reportDiarioController.js` para compilar y servir siempre el PDF oficial integrado con sus anexos.
  3. **Limpieza Total del Prellenado del Horómetro en PWA y Backend (`REQ-1108` — `ReportDiarioIzaje.vue`, `reportDiarioController.js`):**
     - Eliminado el prellenado de `horometroInicio` y `horometroTermino` y los botones `Usar sugerido` en `ReportDiarioIzaje.vue`, y anulado `horometro_sugerido: null` en `obtenerContextoProyecto` (`reportDiarioController.js`), obligando al operador a digitar manualmente la lectura real del equipo.

## [Portal Web GSP & Backend] - Versión 1.0.194
- **Ambiente:** `dev` & `prod`
- **Fecha de Despliegue:** 2026-11-04 14:10:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev`, `/var/www/html/lg-gsp-prod`, `/var/www/html/lg-gsp`, `/home/nodeadmin/proyectos/lean-services-gsp-prod`, `/home/nodeadmin/proyectos/lean-services-gsp-dev` & `/home/nodeadmin/proyectos/lean-services-gsp`
- **Requerimientos Asociados:** `REQ-1110`, `REQ-1111`, `SPEC-016 v4.6.0`
- **Especificación Técnica:** Solución Estructural de Relevos de Operador por Fecha en un Mismo Equipo, Especificación de Tramo de Traslado (`Solo Ida — Retiro Pendiente`), Aumento de Tamaño de Letra en OT, Saneamiento de Preventa/OT `005` (`GSP-2611-00005`) (`REQ-1110`) y Nuevo Formato de 3 Indicadores de Viáticos (`Traslado`, `Alimentación`, `Alojamiento`) con Verificación Operativa y Convivencia V1/V2 (`REQ-1111`):
  1. **Relevos de Operador por Fecha en un Único Equipo (`turnos_operadores`), Tramo de Traslado (`modalidad_traslado`), Tipografía 13px en OT y Saneamiento de `GSP-2611-00005` (`REQ-1110` — `GestorOportunidades.vue`, `proyectoModel.js`):**
     - Eliminación de la 3ª línea fantasma a `$0` (`is_linea_base: false`) en `GSP-2611-00005` (`id_proyecto = 34`, Natalia Ghisellini), restituyendo las 2 líneas originales ($880.000 Neto).
     - Soporte de múltiples turnos/relevos de operador (`turnos_operadores: [{ operador_id, fecha_ini, fecha_fin }]`) sobre un único `id_equipo` en Flota Principal (`+ Relevo`), bloqueo de duplicidad del mismo `id_equipo` en dos filas distintas de Sección 1, e impresión consolidada en `3. Flota & Convoy` y `4. Dotación Humana` del PDF de la OT (ej. Grúa Horquilla `KKFG-50-6` con Isis Osses el `2026-11-03` y Mario Concha del `2026-11-04` al `2026-11-05`).
     - Selector explícito de `Tramo` (`modalidad_traslado`: `IDA_VUELTA`, `SOLO_IDA`, `SOLO_RETORNO`) en `2. Equipos de Traslado & Choferes` e impresión de `SOLO IDA — Entrega en Obra (Retiro Pendiente)` en el PDF de la OT (ej. Claudio Gallardo en Camión Plataforma `DRCX. 62- 6`).
     - Incremento del tamaño de letra en el PDF de la Orden de Trabajo (`body: 12px`, tablas `11.5px`, y `Descripción del Servicio (Preventa)` e `Instrucciones & Observaciones` en `13px` bold).
  2. **Tabla de 3 Indicadores (`Traslado`, `Alimentación`, `Alojamiento`), Verificación Operativa de Jonathan y Convivencia V1/V2 (`REQ-1111` — `GestorOportunidades.vue`, `proyectoModel.js`):**
     - Reemplazo del desglose heredado de GeralSoft (`Desayuno`, `Almuerzo`, `Cena`) por la tabla de **3 indicadores** (**`Traslado`**, **`Alimentación`**, **`Alojamiento`**) en Condiciones Comerciales, Verificación Operativa de Jonathan antes de emitir la OT y PDFs de Cotización y Orden de Trabajo.
     - Estrategia de convivencia determinista mediante discriminador `formato_viaticos: 'V2_3_INDICADORES'` vs `'V1_5_ITEMS'` y escritura espejo (`Dual-Write` hacia `desayuno_costeado`, `almuerzo_costeado`, `cena_costeado`) para preservar intactos los servicios anteriores ya configurados.

## [Backend GSP] - Versión 1.0.193
- **Ambiente:** `dev` & `prod`
- **Fecha de Despliegue:** 2026-11-04 11:50:00 (-03:00)
- **Ruta de Despliegue:** `/home/nodeadmin/proyectos/lean-services-gsp-prod`, `/home/nodeadmin/proyectos/lean-services-gsp-dev` & `/home/nodeadmin/proyectos/lean-services-gsp`
- **Requerimientos Asociados:** `REQ-1105`, `SPEC-016 v4.5.0 §21.3`
- **Especificación Técnica:** Corrección de Visualización de Horas Mínimas y Políticas de Cobro por Equipo/Patente en la Orden de Trabajo (OT) Excluyendo Personal Certificado y Traslados (`proyectoModel.generarOTVersion`):
  1. **Filtrado Determinista de Categorías de Equipos (`esLineaPersonalOT` & `esLineaTrasladoOT`):**
     - Exclusión estricta de `PERSONAL CERTIFICADO` (`RIGGER`, `PREVENCIONISTA`, `SUPERVISOR`) y `TRASLADOS` (`TRASLADO`, `FLETE`) en el cálculo de piso mínimo y flota principal de la OT, eliminando además la evaluación por texto libre `l.descripcion` en `isTrasladoOrLogistica`.
  2. **Listado Completo de Equipos con su Política de Cobro por Patente (`formatearPoliticaCobroLinea`):**
     - Impresión de todos los equipos asignados con su patente (`[PATENTE]`) y su unidad real de cobro (`Horas Mes Minimas`, `Horas Diarias Minimas` o `Valor Fijo`) en `Piso Mínimo Contractual` (Sección 2) e incorporación de la columna `Política Cobro / Piso Mínimo` en la tabla `3. Flota & Convoy de Equipos Asignados` del PDF de la OT.

## [Portal Web GSP & Backend] - Versión 1.0.192
- **Ambiente:** `dev` & `prod`
- **Fecha de Despliegue:** 2026-11-04 11:32:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev`, `/var/www/html/lg-gsp-prod`, `/var/www/html/lg-gsp`, `/home/nodeadmin/proyectos/lean-services-gsp-prod` & `/home/nodeadmin/proyectos/lean-services-gsp-dev`
- **Requerimientos Asociados:** `REQ-1103`, `REQ-1104`, `SPEC-016 v4.4.0`
- **Especificación Técnica:** Eliminación de Prellenados y Opción `"No Aplica"` en Condiciones de Servicio y Alimentación/Pensiones (`REQ-1103`) y Obligatoriedad de Descripción del Servicio en Preventa con Herencia Automática a la Orden de Trabajo OT (`REQ-1104`):
  1. **Condiciones del Servicio y Alimentación/Pensiones Obligatorias Sin Prellenado ni `"No Aplica"` (`REQ-1103` — `GestorOportunidades.vue`, `proyectoModel.js`):**
     - Inicialización en blanco (`''`) de `comercial.condicion_servicio` (`Programado` vs `A Disponibilidad`) y de los 5 campos de `comercial.pensiones` (`Alojamiento`, `Desayuno`, `Almuerzo`, `Cena`, `Traslado Personal`).
     - Eliminación de la opción `<option value="NA">No Aplica (N/A)</option>` y del badge `"⚠️ NO APLICA (Servicio de 1 Día)"`, exigiendo definir explícitamente si cada ítem es `Costeado por Cliente` o `Costeado por San Pablo`.
     - Resaltado visual en rojo cuando falta seleccionar cualquiera de los 6 campos, exposición directa en el panel del Estructurador de Servicios y en la pestaña `Condiciones Comerciales`, hidratación sin valores prellenados por defecto en `cargarDatosCotizacion` y validación obligatoria en `validarDatosPreventaParaCotizar()`.
  2. **Obligatoriedad de Descripción del Servicio en Preventa y Herencia Automática a la OT (`REQ-1104` — `GestorOportunidades.vue`, `proyectoModel.js`):**
     - Sincronización bidireccional entre `opportunity.descripcion` (`Descripción del Servicio / Faena *`) y `siteVisit.detalle_servicio` (`Detalle del Servicio a realizar *`), con advertencia explícita al comercial de que dicha descripción se reflejará directamente en la Orden de Trabajo (OT) para el operador.
     - Validación obligatoria tanto en `guardarEnPreventa()` como en `validarDatosPreventaParaCotizar()`.
     - Visualización destacada de la descripción comercial heredada en la vista `3. Asignación Recursos OT` (`GestorOportunidades.vue`) e impresión de la fila **`Descripción del Servicio (Preventa):`** en el PDF oficial de la Orden de Trabajo (`proyectoModel.generarOTVersion`).

## [Portal Web GSP & Backend] - Versión 1.0.191
- **Ambiente:** `dev` & `prod`
- **Fecha de Despliegue:** 2026-11-04 09:50:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev`, `/var/www/html/lg-gsp-prod`, `/var/www/html/lg-gsp`, `/home/nodeadmin/proyectos/lean-services-gsp-prod` & `/home/nodeadmin/proyectos/lean-services-gsp`
- **Requerimientos Asociados:** `REQ-1091`
- **Especificación Técnica:** Sincronización de `codi_user` al Actualizar Email en Mantenedor de Usuarios (`usuarioModel.js`), Priorización de `email` en Login (`authModel.js`), Refresco Automático de Roles en `localStorage` (`Sidebar.vue`) y Restitución de Permisos de Consola para Dominique Torres (`id_user = 90`, `alogistica@arriendosanpablo.cl`) y Alfonso Porperello (`id_user = 10`, `alfonsoporperello@gmail.com`):
  1. **Sincronización de `codi_user` con `email` en `updUsuarioDatos` (`usuarioModel.js` & `authModel.js`):**
     - En `updUsuarioDatos`, actualización simultánea de `codi_user = COALESCE($3, email, codi_user)` al modificar el correo de un usuario.
     - En `getUserByEmail`, priorización explícita de la coincidencia por `LOWER(email) = LOWER($1)` antes que `codi_user`.
     - Normalización en `sch_leangsp_prod.tsec_users` y `sch_leangsp.tsec_users` (`UPDATE tsec_users SET codi_user = LOWER(TRIM(email))`), eliminando la colisión donde `id_user = 10` (`Alfonso Porperello`) retenía `codi_user = 'alogistica@arriendosanpablo.cl'` e interceptaba el inicio de sesión de **Dominique Torres** (`id_user = 90`).
  2. **Sincronización de Roles RBAC en Sesión Activa y Habilitación de Consola (`Sidebar.vue`, `tsec_user_roles`):**
     - Actualización reactiva de `localStorage.user.roles` desde `loadUserRoles()` en `Sidebar.vue` y restitución de roles de consola (`ADMIN`, `COORD`, `GSP_PROG`) para Alfonso Porperello (`id_user = 10`) y Dominique Torres (`id_user = 90`).

## [Portal Web GSP & Backend] - Versión 1.0.190
- **Ambiente:** `dev` & `prod`
- **Fecha de Despliegue:** 2026-11-04 02:20:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev`, `/var/www/html/lg-gsp-prod`, `/var/www/html/lg-gsp`, `/home/nodeadmin/proyectos/lean-services-gsp-prod` & `/home/nodeadmin/proyectos/lean-services-gsp-dev`
- **Requerimientos Asociados:** `REQ-2239`, `REQ-2178`, `REQ-2127`, `REQ-1099`, `REQ-1098`
- **Especificación Técnica:** Limpieza de Registro de Cambio / Recuadro Amarillo en Report de `GSP-2611-00004` (`id_reporte_avance = 3`, `id_proyecto = 33`), Habilitación Permanente del Botón `📎 Adjuntar Documento` al Auditar Reports (`ModalVisorReport.vue`), Inclusión de Máquinas Auxiliares y de Flete en Filtros/Buscador del Kanban (`Torre.vue`) y Actualización de Respuestas Oficiales en `tcfg_backlog`:
  1. **Saneamiento de Registro de Cambio y Regeneración de PDF en `GSP-2611-00004` (`REQ-2239` — `tedp_reporte_avance`, `ModalVisorReport.vue`):**
     - Limpieza de `ajustes_analista` (`modificado: false`, eliminación de `valores_originales` donde figuraba Osvaldo Balboa y `valores_ajustados`) en `id_reporte_avance = 3` (`id_proyecto = 33`), preservando intacta la liquidación de RRHH de **Omar Patricio Fuentes (`id_user = 97`)** y regenerando el PDF oficial del Report Diario sin recuadro amarillo de cambio.
     - Eliminación de la condición `v-if="!readonly"` sobre el botón **`📎 Adjuntar Documento`** en `ModalVisorReport.vue`, dejándolo siempre disponible al auditar o abrir el report desde cualquier vista.
  2. **Soporte de Máquinas Auxiliares / Fletes en Filtros y Buscador del Kanban (`REQ-2178` — `Torre.vue`):**
     - Incorporación del arreglo `equiposNombres` en `getFichaOperativa(p)`, exponiendo en `opcionesEquiposKanban`, `coincideFiltrosKanbanPro` y `busquedaKanban` tanto los equipos principales como los tracto camiones/camas bajas de traslado (`DRCX.62-0` en `GSP-2611-00005`).
  3. **Actualización y Respuesta Oficial en Backlog (`tcfg_backlog` en `PROD` y `DEV`):**
     - Cierre a estado `Implementado` con nota oficial `"Respuesta LeanGlobal: Incidente ya atendido anteriormente por requerimiento levantado por Jorge..."` en los tickets `REQ-2239`, `REQ-2178` y `REQ-2127` (y homologación de `REQ-1098` / `REQ-1099`).

## [Portal Web GSP & Backend] - Versión 1.0.189
- **Ambiente:** `dev` & `prod`
- **Fecha de Despliegue:** 2026-11-04 00:58:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev`, `/var/www/html/lg-gsp-prod`, `/var/www/html/lg-gsp`, `/home/nodeadmin/proyectos/lean-services-gsp-prod` & `/home/nodeadmin/proyectos/lean-services-gsp-dev`
- **Requerimientos Asociados:** `REQ-1102`, `CASO-20261103-05`, `SPEC-065 §4.1`, `SPEC-046`
- **Especificación Técnica:** Reparación Integral de Valorización Comercial en ITS (`ModalITS.vue`, `itsController.js`), Piso Mínimo Contractual por Unidad Real en PDF de Orden de Trabajo (`proyectoModel.js`), Apertura Directa del PDF Oficial de la OT en `PMO > Control en Vivo` (`ControlOperativoVivo.vue`, `controlVivoController.js`) y Resumen de Horas Mensuales/Diarias en `3. Asignación Recursos OT` (`GestorOportunidades.vue`, `Torre.vue`):
  1. **Blindaje de Parámetros Comerciales Base y Valorización de Traslados en ITS (`itsController.js`, `ModalITS.vue`):**
     - Eliminación de la sobrescritura `valor_flete_pactado = totalIngFletes` en `recalcularTotales()` e `itsController.getITS`, preservando íntegro el parámetro comercial cotizado (`$200.000` en `GSP-2611-00007`) en la Sección 1.
     - Vinculación de `VENTA NETA PROYECTADA` en la Sección 1 al monto neto comercial proyectado (`(horas_minimas_pactadas * valor_hora_pactado) + valor_flete_pactado` = `$10.640.000`), manteniendo `total_ingresos_facturables` estrictamente para la liquidación real de jornadas ejecutadas (sin alterar EDPs ni ITS cerrados).
     - Valorización al `100%` en tramo único cuando la línea comercial de traslado tiene explícitamente `unidad === 'TRASLADO IDA'` o `'TRASLADO RETORNO'`, conservando el `50% / 50%` para `TRASLADO IDA/VUELTA`.
  2. **Piso Mínimo Contractual según Unidad del Estructurador en PDF de la OT (`proyectoModel.js`):**
     - Resolución dinámica de `pisoMinimoTexto` en `generarOTVersion`: imprime `180 hrs mensuales mínimas (1 Mes)` para unidades mensuales (`Horas Mes Minimas`), `X hrs diarias mínimas (N Días)` para unidades diarias y `Servicio a Valor Fijo Convenido` para valor fijo. Regeneración de `OT-GSP-2611-00007V4-55.pdf` (`id_doc = 1532`).
  3. **Botón `📄 Abrir OT` en `PMO > Control en Vivo` (`ControlOperativoVivo.vue`, `controlVivoController.js`):**
     - Exposición de `ot_id_doc` y `ot_url` desde `ejecucion_v1.ot_versiones` en `controlVivoController.js` y apertura directa del PDF oficial de la OT en nueva pestaña (`/api/v1/storage/view/:id_doc`).
  4. **Visualización de Unidades Mensuales/Diarias en `3. Asignación Recursos OT` y `familia_servicio` en Kanban (`GestorOportunidades.vue`, `Torre.vue`):**
     - Implementación de `formatResumenCantidadLinea(line)` mostrando `1 Mes × 180 hrs/mes (Horas Mes Minimas)` o `1 Día × 9 hrs/día (Horas Diarias Minimas)` y sincronización automática de `familia_servicio` con la subcategoría/categoría real de la línea principal.

## [Portal Web GSP] - Versión 1.0.188
- **Ambiente:** `dev` & `prod`
- **Fecha de Despliegue:** 2026-11-03 23:00:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev`, `/var/www/html/lg-gsp-prod`, `/var/www/html/lg-gsp`, `/home/nodeadmin/proyectos/lean-services-gsp-prod/frontend_dist` & `/home/nodeadmin/proyectos/lean-services-gsp-dev/frontend_dist`
- **Requerimientos Asociados:** `REQ-1101`, `CASO-20261103-05`, `SPEC-016 v4.3.0`
- **Especificación Técnica:** Taxonomía Determinista de Líneas del Estructurador por Categoría/Subcategoría (erradicación de inferencia por descripción libre `l.descripcion`) y Resolución Integral de Equipo y Operador en `Kanban + Filtros` (`GestorOportunidades.vue`, `Torre.vue`), más normalización en base de datos de `GSP-2611-00007` (`id_proyecto = 36`, `METTCO SPA — PLANTA FERRERO- FUNDO CARACAS`) y `GSP-2611-00005` (`id_proyecto = 34`):
  1. **Taxonomía Determinista de Líneas en `GestorOportunidades.vue` (`isPersonalLine`, `isTrasladoLine`, `esLineaPlataforma`, `sincronizarTrasladosComerciales`):**
     - Eliminación de `desc.includes('OPERADOR' | 'RIGGER' | 'PREVENCIONISTA' | 'SUPERVISOR')` en `isPersonalLine(l)`, impidiendo que una línea de maquinaria (`CAMIONES — CAMION PLUMA` o `GRUA HORQUILLA`) cuya descripción incluya *"CON OPERADOR"* o *"CON RIGGER"* sea ocultada de `1. FLOTA PRINCIPAL & OPERADORES DE SERVICIO`.
     - Eliminación de coincidencias por descripción libre en `isTrasladoLine(l)`, `esLineaPlataforma(line)` y `sincronizarTrasladosComerciales()` (erradicando `desc.includes('CONTRAPESO' | 'CLIENTE' | 'TERCERO' | 'MAQUINARIA')` y `opportunity.value?.tipo_caso === 5`).
     - Matriz de 5 reglas en `sincronizarTrasladosComerciales()` gobernada 100% por `Categoría` y `Subcategoría`: cuando en la Sección 1 solo hay `CAMIONES` autopropulsados (ej. `CAMION PLUMA`), o cuando la subcategoría de traslado es de Grúa/Pluma, la línea comercial de traslado se oculta de la Sección 2 (`2. EQUIPOS DE TRASLADO & CHOFERES`). Documentado en `SPEC-065 §4.1`, `SPEC-016 §20.3`, `guia_asignacion_recursos_traslados_y_reports.html` y `tratamiento_riggers_y_prevencionistas_estructurador.html`.
     - Asignación del rol `'Operador Camión Pluma'` en `tripulacionAsignada` y `getOperadorAsignadoAEquipo` evaluando `line.tipo` y `line.subcategoria`, e hidratación reactiva de `linesEquiposPrincipales[0]` desde `ejecucion_v1.equipo_id` / `operador_id`.
  2. **Resolución Integral de Equipo y Operador en `Torre.vue` (`getFichaOperativa` y `getHitoAsignacion`):**
     - Restricción de `esSoloRigger` a líneas cuya categoría sea de personal (`if (t !== '' && !t.includes('PERSONAL')) return false`).
     - Incorporación de fallback a `ej.equipos_extra` (`id_equipo` y `chofer_id`) y expresión `/operador|chofer|conductor/i` en `tripulacion_asignada`, además de mostrar la subcategoría de la primera línea de maquinaria cuando aún no hay patente asignada.
  3. **Normalización en Base de Datos (`sch_leangsp_prod`):**
     - `GSP-2611-00007` (`id_proyecto = 36`): Vinculación titular de `id_equipo = 56` (`RSPL.82-3 - SINOTRUK C7H8X4 440 EV FORESTAL`) y `id_user = 9` (`Ernesto Israel Rios`) en `lineas_servicio[0]`, `ejecucion_v1.equipo_id`/`operador_id`, limpieza de `ejecucion_v1.equipos_extra = []`, `tpry_rel_equipo` (`CAMIONES - CAMION PLUMA`) y `tpry_rel_persona` (`Operador Camión Pluma`).

## [Portal Web GSP & Backend] - Versión 1.0.187
- **Ambiente:** `dev` & `prod`
- **Fecha de Despliegue:** 2026-11-03 21:45:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev`, `/var/www/html/lg-gsp-prod`, `/var/www/html/lg-gsp`, `/home/nodeadmin/proyectos/lean-services-gsp-prod` & `/home/nodeadmin/proyectos/lean-services-gsp`
- **Requerimientos Asociados:** `REQ-1100`, `CASO-20261103-04`, `SPEC-016 v4.2.0`
- **Especificación Técnica:** Gobernanza del Estructurador Comercial ("Tratamiento de Riggers y Prevencionistas en el Estructurador"), Vigencia de Versiones de Cotización en Servicios en Operación y Herencia Unificada de Piso Mínimo en Report Diario (`GestorOportunidades.vue`, `DocumentacionView.vue`, `tratamiento_riggers_y_prevencionistas_estructurador.html`, `centro_documentacion_gsp.html`, `proyectoModel.js`, `controlVivoController.js`, `reportDiarioController.js`), más normalización del negocio `GSP-2611-00001` (`id_proyecto = 30`, `FERROCARRILES DE PACIFICO S.A. - PLANTA FEPASA`, `id_reporte_avance = 10` con `9.00 hrs` mínimas y PDF `id_doc_pdf = 1526`):
  1. **Tratamiento de Riggers y Prevencionistas en el Estructurador (`GestorOportunidades.vue`):**
     - En Preventa, marcar `Requiere Rigger = SÍ` o `Prevencionista Certificado = SÍ` genera inmediatamente el registro en el Estructurador de Servicios.
     - El ejecutivo comercial puede eliminar libremente ese registro desde el Estructurador cuando por motivos comerciales no se cobra aparte (sin apagar el requerimiento operativo para Operaciones y sin re-inyección automática al reabrir o hidratar el negocio mediante guard `if (isHydrating.value) return`).
  2. **Saneamiento Automático de Glosa al Cambiar Categoría / Subcategoría (`onTipoChange` / `onSubcategoriaChange`):**
     - Limpieza automática de descripciones por defecto de otra categoría (`"Servicio de Rigger Certificado"`, `"Servicio de Prevencionista Certificado"`) y sugerencia de glosa coherente con el equipo seleccionado.
  3. **Control de Vigencia de Cotizaciones en Servicios en Operación (`Estado >= 3`):**
     - Habilitación de edición comercial y generación de nuevas versiones (`v2`, `v3`) en servicios en operación sin retroceder el estado operativo, sin volver a pedir `"Generar Requerimiento"` y sin bloquear viajes ni Reports Diarios.
     - Alerta explícita al comercial indicando que mientras la nueva versión no sea enviada formalmente (`[ENVIAR COTIZACIÓN]`), permanece como `🟠 Borrador (No Válida hasta Enviar)` y el Report Diario se rige por la última cotización enviada (`🟢 Vigente en Operaciones`). Al enviarla formalmente, se sincronizan en caliente (`hot-sync`) las tarifas y horas mínimas preservando `equipo_asignado_id`, `operador_asignado_id` y `rigger_asignado_id`.
  4. **Resolución Unificada de Horas Mínimas (`pisoMinimo`) y Documentación Web Integrada:**
     - Resolución dinámica de `horas_minimas` desde la cotización enviada vigente en `controlVivoController.overrideHitoActividad` y `reportDiarioController.regularizarReporteManual`.
     - Publicación de la especificación interactiva `"Tratamiento de Riggers y Prevencionistas en el Estructurador"` en el Centro de Documentación Web (`tratamiento_riggers_y_prevencionistas_estructurador.html`) y acceso directo desde el Estructurador de Servicios.

## [Portal Web GSP & Backend] - Versión 1.0.186
- **Ambiente:** `dev` & `prod`
- **Fecha de Despliegue:** 2026-11-03 16:15:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev`, `/var/www/html/lg-gsp-prod`, `/var/www/html/lg-gsp`, `/home/nodeadmin/proyectos/lean-services-gsp-dev`, `/home/nodeadmin/proyectos/lean-services-gsp-prod` & `/home/nodeadmin/proyectos/lean-services-gsp`
- **Requerimientos Asociados:** `REQ-1099`, `CASO-20261103-03`, `SPEC-057 v1.3`
- **Especificación Técnica:** Corrección integral de Control Manual en Matriz PMO (`ControlOperativoVivo.vue`, `ModalVisorReport.vue`, `controlVivoController.js`, `controlVivoRoutes.js`, `reportDiarioController.js`) y normalización de `GSP-2611-00004` (`METTCO SPA`, `id_proyecto = 33`):
  1. **Vinculación Estricta por Fecha Calendario (`YYYY-MM-DD`) y Cálculo de `dia_correlativo` según Calendario Laboral:**
     - Implementación de `calcularDiaCorrelativoCalendario` en `overrideHitoActividad` para calcular `dia_correlativo` en base al índice real de la fecha en `diasHabilesLista` (`diasHabilesLista.indexOf(fechaOperativa) + 1`), eliminando la dependencia del orden cronológico en que se digiten los días.
     - Emparejamiento estricto por `fecha_reporte_iso === fDia` en `calcularActividadesDia` y `abrirVisorReportDirecto`, impidiendo que al abrir `Report D1 (29/10)` se muestre el reporte de otra fecha (`02/11`).
  2. **No-Cierre Automático al Ingresar solo Inicio de Jornada y Soporte de Limpieza a `--:--` (`En ejecución`):**
     - Eliminación del fallback a `rDia.fecha_registro` / `device_timestamp` en `calcularActividadesDia` cuando `fecha_termino_servicio IS NULL`, y persistencia en `estado_reporte = 'JORNADA_EN_CURSO'` al registrar solo `REPORT_INICIO`.
     - Incorporación del botón `🗑️` (`Dejar espacio vacío --:--`) en el editor inline de `ControlOperativoVivo.vue` (`limpiarHito`) y en `ModalVisorReport.vue` (`🗑️ --:--`), permitiendo dejar el término de jornada vacío (`--:--`) para servicios en ejecución.
  3. **Botón Transversal `"📎 Adjuntar Documento"` Asociado al Día (`POST /api/operaciones/control-vivo/adjuntar-documento-dia`):**
     - Incorporación del botón **`📎 Adjuntar Documento`** tanto en la sección de horarios del día seleccionado en `ControlOperativoVivo.vue` como en la barra superior y tarjeta lateral de `ModalVisorReport.vue` (`Report Día X`), permitiendo adjuntar cualquier documento o fotografía de situaciones ocurridas durante el servicio y dejándolo vinculado al día específico (`fecha` / `dia_correlativo`) y al dossier documental de la OT.

## [Portal Web GSP, Backend & PWA Terreno] - Versión 1.0.185 (PWA v1.0.60)
- **Ambiente:** `dev` & `prod`
- **Fecha de Despliegue:** 2026-11-03 10:35:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/pwa-gsp-prod`, `/var/www/html/pwa-gsp`, `/var/www/html/pwa-gsp-dev`, `/home/nodeadmin/proyectos/lean-services-gsp-prod`, `/home/nodeadmin/proyectos/lean-services-gsp-dev` & `/home/nodeadmin/proyectos/lean-services-gsp`
- **Requerimientos Asociados:** `REQ-1097`, `CASO-20261103-01`
- **Especificación Técnica:** Resolución determinista de Operador/Chofer por Equipo en OTs Multi-Equipo (`GSP-2611-00005` — Parque Costanera), normalización de patente en viajes activos y **Cámara WebRTC In-App con Persistencia Reactiva de Borrador** en Registro de Viaje (`ViajeConductor.vue`, `ReportDiarioIzaje.vue`, `controlVivoController.js`, `reportDiarioController.js`, `viajeModel.js`):
  1. **Resolución Determinista de Operador por Equipo en Control en Vivo y Reportes (`controlVivoController.js`, `reportDiarioController.js`, `viajeModel.js`):**
     - Implementación de `resolverOperadorDeEquipo(idEqNum)` en `controlVivoController.js` cruzando `crm.lineas_servicio`, `ejec.tripulacion_asignada` (`equipo_asignado_id`), `ejec.equipos_extra` (`chofer_id`), `ejec.preparacion_salida.inspecciones_patio`, `tpry_rel_persona` y `tequ_log_desplazamiento`, eliminando la condición `SIN OPERADOR` en `KKFG-50- 6`.
     - Eliminación del `ORDER BY re.id_equipo ASC LIMIT 1` en `getReportsPendientesUsuario` y construcción de mapa `eqToUserMap` / `userToEqMap` en `getReportContexto`, garantizando que en OTs multi-máquina cada operador/chofer reciba exclusivamente su patente asignada (`Claudio Gallardo -> DRCX. 62- 6`, `Isis Osses -> KKFG-50- 6`).
     - Uso de `COALESCE(v.patente, e.patente, 'S/P') AS patente` en `viajeModel.getViajeActivoPorUsuario` y `getViajesPorProyecto`, autocompletado de patente desde `tequ_equipo` en `crearOObtenerViaje` y deduplicación de viajes activos por `(id_proyecto, id_equipo, tipo_trayecto)`.
  2. **Cámara WebRTC In-App y Persistencia Instantánea de Borrador en Android (`ViajeConductor.vue`, `ReportDiarioIzaje.vue`):**
     - Reemplazo de `<input type="file" capture="environment">` por un **Modal de Cámara WebRTC In-App** (`navigator.mediaDevices.getUserMedia`) con captura directa a `<canvas>` JPEG comprimido (1280px, calidad 0.78), impidiendo que Android abra la Activity externa de Cámara y mate la pestaña de Chrome en segundo plano por OOM.
     - Persistencia reactiva automática (`watch` profundo sobre `formSalida`, `formLlegada` y `formCombustible`) en `localStorage` (`gsp_borrador_viaje_${token}` y `gsp_borrador_viaje_pry_${id_proyecto}_eq_${id_equipo}`), restaurando odómetro, horómetro y fotos ante cualquier recarga del navegador.

## [Portal Web GSP & Backend] - Versión 1.0.184
- **Ambiente:** `dev` & `prod`
- **Fecha de Despliegue:** 2026-11-03 01:05:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev`, `/var/www/html/lg-gsp-prod`, `/var/www/html/lg-gsp`, `/home/nodeadmin/proyectos/lean-services-gsp-dev`, `/home/nodeadmin/proyectos/lean-services-gsp-prod` & `/home/nodeadmin/proyectos/lean-services-gsp`
- **Requerimientos Asociados:** `REQ-1094`, `SPEC-105 §3`
- **Especificación Técnica:** Implementación del Submenú `6. RH` en Perspectiva Contabilidad (`PerspectivaContabilidad.vue`, `estadoPagoController.js`, `estadoPagoRoutes.js`) para la Generación e Impresión de **Anexos de Contrato de Trabajo por Cambio de Obra** Multi-Empresa con Persistencia Dual (Segmento `6. RH` + Biblioteca Documental de la Persona):
  1. **Emisión Multi-Empresa del Holding:**
     - Selector interactivo de cualquiera de las 4 empresas hermanas como empleador legal (`9: Grúas San Pablo / LUIS OMAR GHISELLINI JARA EIRL`, `7: Bestmaq / SOCIEDAD COMERCIALIZADORA BESTMAQ LIMITADA`, `8: Logística del Sur / SOCIEDAD DE TRANSPORTES LOGISTICA DEL SUR LIMITADA`, `11: Royal Rental / ARRIENDO ROYAL RENTAL LIMITADA`) con inyección de logo corporativo en Base64, Razón Social, RUT y domicilio comercial.
  2. **Formulario Interactivo + Vista Previa A4 en Vivo + Generación PDF (`wkhtmltopdf`):**
     - Captura de datos del empleado (`Nombre Completo`, `RUT`, `Cargo a desempeñar`) con autocompletado opcional desde la nómina (`tsec_users`) y datos del servicio (`Proyecto / Obra`, `Empresa Cliente`, `RUT Cliente`, `Ubicación de la Obra`, `Ciudad`, `Fecha Emisión` y `Fecha Hasta`) con autocompletado opcional desde proyectos/OTs.
     - Compilación del documento legal `ANEXO CONTRATO DE TRABAJO — CAMBIO DE OBRA` (Artículos 11 y 12 del Código del Trabajo, `Página 1 de 1`) listo para imprimir.
  3. **Doble Persistencia Automática (`Biblioteca de Personas` + `Segmento 6. RH`):**
     - Registro físico en `/u05/LeanDocs/anexos_contrato/`, inserción en `tfmg_file` y vinculación automática en `tsec_certificados_persona` bajo el tipo `'Anexo de Contrato de Trabajo (Cambio de Obra)'`, quedando inmediatamente disponible en la **Biblioteca Documental (`3. Dimensión Personas & Tripulación`)** como documento de la persona y en la tabla histórica del segmento **`6. RH`**.

## [Portal Web GSP] - Versión 1.0.183
- **Ambiente:** `dev` & `prod`
- **Fecha de Despliegue:** 2026-11-02 22:30:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev`, `/var/www/html/lg-gsp-prod` & `/var/www/html/lg-gsp`
- **Requerimientos Asociados:** `REQ-1096`, `SPEC-016 v4.1.0`
- **Especificación Técnica:** Implementación de Triple Vista Comparativa del Tablero Kanban en Torre de Control (`Torre.vue`) para Gestión de Alta Densidad ("Full Sucursal"):
  1. **Vista 1 — `🗂️ Tablero Kanban` (`activeView = 'kanban'`):**
     - Conservación 100% intacta de la vista original de 6 columnas operativas.
  2. **Vista 2 — `⚡ Kanban + Filtros` (`activeView = 'kanban_filtros'`):**
     - Barra de Comando y Filtros Multicriterio con selector dual de fecha (`Fecha Ejecución` vs. `Fecha Venta`), presets rápidos (`Todas`, `Hoy`, `Mañana`, `Esta Semana`, `Este Mes`), rango `Desde / Hasta`, y filtros reactivos por **Operador** (incluyendo `Sin Operador Asignado`), **Rigger** (incluyendo `Servicio Solo Rigger` y `Falta Rigger`), **Equipo / Patente**, **Cliente** y **Ejecutivo Comercial**, además de toggle de densidad (`Detallada` vs. `Compacta Full Sucursal`).
     - Tarjetas en fase operativa enriquecidas con visualización explícita de **Cliente, Fechas (Inicio ➔ Término de Ejecución y Venta), Operador, Rigger y Equipo/Patente**.
  3. **Vista 3 — `🗄️ Cardex 3D` (`activeView = 'kardex'`):**
     - Mueble Tarjetero 3D indexado por columna con perspectiva CSS3 (`perspective: 1100px`, `preserve-3d`), donde en estado de reposo solo se asoma la ceja superior con el **Número del Negocio (`codi_proyecto`) y el Cliente**.
     - Elevación dinámica 3D (`Pop-Up 3D`) de las fichas coincidentes en la medida en que el usuario selecciona criterios por **Fecha de Ejecución, Fecha de Venta, Píldoras de Fechas con Fichas, Operador, Rigger, Equipo o Cliente** (o al pasar el cursor / tocar una pestaña), desplegando todos los detalles operativos de la tarjeta.

## [Portal Web GSP & Backend] - Versión 1.0.182
- **Ambiente:** `dev` & `prod`
- **Fecha de Despliegue:** 2026-11-02 19:25:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev`, `/var/www/html/lg-gsp-prod`, `/var/www/html/lg-gsp`, `/home/nodeadmin/proyectos/lean-services-gsp-dev`, `/home/nodeadmin/proyectos/lean-services-gsp-prod` & `/home/nodeadmin/proyectos/lean-services-gsp`
- **Requerimientos Asociados:** `REQ-1090`, `CASO-20261102-04`, `SPEC-016 v4.0.0`
- **Especificación Técnica:** Soporte Integral E2E para Modalidad de Servicio Exclusivo de Personal Certificado / Solo Rigger (Sin Maquinaria) desde Asignación OT hasta Informe de Término de Servicio (ITS) (`GestorOportunidades.vue`, `reportDiarioController.js`, `controlVivoController.js`, `itsController.js`):
  1. **Asignación de Recursos y Bypass Exento de Flota (`GestorOportunidades.vue`):**
     - Eliminación de placeholders dummy (`'CRN-DEFAULT'`, `'OP-101'`, `'RIG-201'`) al inicializar y persistir OTs sin maquinaria.
     - Habilitación de asignación de `Rigger` interno y externo (`➕ Ext`) en Sección 3 (`Especialistas & Personal Técnico en Terreno`) con sincronización en `tpry_rel_persona` cuando `linesEquiposPrincipales.length === 0`.
     - Incorporación de tarjeta de exención de flota en `5. Control de Flota & Despacho`, semáforos `statusSegmento2` / `statusSegmento3` en `'GREEN'` y avance directo a `6. Reportes Diarios de Izaje` mediante `finalizarPreparacionSalida()`.
  2. **Regularización de Reportes Diarios y Control en Vivo sin Equipo (`reportDiarioController.js`, `controlVivoController.js`):**
     - Preservación de `id_equipo = NULL` en `regularizarReporteManual` cuando la OT no posee equipos en `tpry_rel_equipo` (sin fallback al equipo `35`) y vinculación del Rigger asignado en `id_user_rigger` / `id_user_operador`.
     - Visualización de `patente: 'PERSONAL'`, `tipo_equipo: 'SERVICIO RIGGER / ESPECIALISTA'` y datos del especialista asignado en `controlVivoController.js`.
  3. **Liquidación Exacta en ITS para Servicios de Personal a Valor Fijo (`itsController.js`):**
     - Detección de `esValorFijoComercial` (`unidad === 'Valor Fijo'`, `'Jornada'`, `'Día'`) para valorizar `horas_report = 1.0`, `tipo_servicio = 'Valor Fijo / Jornada'` y `subtotal = valorUnitario` (`$450.000` en `GSP-2611-00002`), evitando sobre-facturación por multiplicación de horas.
     - Supresión de fila duplicada de `OPERADOR` en `construirPropuestaPersonalDiaria` cuando `id_user_operador === id_user_rigger` en servicios exclusivos de Rigger.

## [Portal Web GSP, PWA & Backend] - Versión 1.0.181 (PWA v1.0.59)
- **Ambiente:** `dev` & `prod`
- **Fecha de Despliegue:** 2026-11-02 17:02:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev`, `/var/www/html/lg-gsp-prod`, `/var/www/html/lg-gsp`, `/var/www/html/pwa-gsp-dev`, `/var/www/html/pwa-gsp-prod`, `/home/nodeadmin/proyectos/lean-services-gsp-dev`, `/home/nodeadmin/proyectos/lean-services-gsp-prod` & `/home/nodeadmin/proyectos/lean-services-gsp`
- **Requerimientos Asociados:** `REQ-1476`, `REQ-1546`, `SPEC-006 v1.5`
- **Especificación Técnica:** Blindaje Transversal Estrictamente Incremental (No-Regresión) de Medidores de Horómetro (Grúa / Chasis) y Odómetro en Mantenimiento, Hoja de Ruta y Report Diario (`mantenimientoModel.js`, `viajeModel.js`, `reportDiarioController.js`, `MantenimientoView.vue`, `ViajeConductor.vue`, `ReportDiarioIzaje.vue`, `TallerOtDetalleView.vue`):
  1. **Mantenimiento y Taller (`mantenimientoModel.js`, `MantenimientoView.vue`, `TallerOtDetalleView.vue`):**
     - Validación de no-regresión en `crearOt` contra `tequ_equipo` (`horometro_grua_acumulado`, `horometro_chasis_acumulado`, `odometro_acumulado`), en `actualizarMedidoresInicio` contra `GREATEST(ot_inicio, tequ_acumulado)` y en `cerrarOt` contra los medidores de inicio de la OT.
     - Sincronización monótona con `GREATEST` en `tequ_equipo` y eliminación del `.catch()` silencioso en `TallerOtDetalleView.vue`.
  2. **Hoja de Ruta / Desplazamiento (`viajeModel.js`, `ViajeConductor.vue`):**
     - Retorno de `odometro_acumulado` y `horometro_chasis_acumulado` en `getViajePorToken` con precarga automática en `ViajeConductor.vue`.
     - Bloqueo de lecturas regresivas en `registrarSalida` (contra acumulado de flota) y en `registrarLlegada` (contra lecturas de salida de patio), actualizando `tequ_equipo` con `GREATEST`.
  3. **Report Diario de Izaje (`reportDiarioController.js`, `ReportDiarioIzaje.vue`):**
     - Bloqueo en `guardarInicioJornada` cuando `horometro_inicio` es menor al máximo histórico (`GREATEST(horometro_grua_acumulado, MAX(horometro_termino))`) y en `guardarReportDiario` cuando `horometro_termino < horometro_inicio`, sincronizando `tequ_equipo` con `GREATEST` en ambos momentos.

## [Portal Web GSP & Backend] - Versión 1.0.180
- **Ambiente:** `dev` & `prod`
- **Fecha de Despliegue:** 2026-11-02 16:36:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev`, `/var/www/html/lg-gsp-prod`, `/var/www/html/lg-gsp`, `/home/nodeadmin/proyectos/lean-services-gsp-dev` & `/home/nodeadmin/proyectos/lean-services-gsp-prod`
- **Requerimientos Asociados:** `REQ-1088`, `REQ-1089`
- **Especificación Técnica:** Corrección de Teléfono del Ejecutivo Comercial a Cargo y Optimización de Tamaño del Logo de Grúas San Pablo en PDF de Cotización (`proyectoModel.js`, `GestorOportunidades.vue`, `logo-sanpablo.png`):
  1. **Resolución Dinámica del Teléfono del Comercial a Cargo (`REQ-1088` — `proyectoModel.js`, `GestorOportunidades.vue`):**
     - Resolución automática del ejecutivo comercial a cargo en `generarCotizacionVersion` consultando `tsec_users` por correo (`vendedor_email`), nombre (`vendedor_nombre`) o creador (`id_usuario_creacion`) para obtener su teléfono real (`movil` / `json_data`) en formato `+56 9 XXXX XXXX`, eliminando el número fijo de Omar Ghisellini (`+56 9 9443 7725`) y reflejando el número del comercial en el recuadro de cotización (`Fono Ejecutivo`), membrete y pie de página.
     - Persistencia de `vendedor_telefono` en `crm_v1` desde `buildPayload()` en `GestorOportunidades.vue`.
  2. **Ajuste de Proporción y Tamaño del Logo de Grúas San Pablo (`REQ-1089` — `logo-sanpablo.png`, `proyectoModel.js`):**
     - Recorte lossless de los márgenes transparentes laterales vacíos (~64% del ancho original) en `logo-sanpablo.png` (`420x146 px` útiles) y ampliación de las dimensiones del contenedor de logo en el encabezado del PDF (`width: 205px; max-width: 215px; max-height: 95px; object-fit: contain;`).

## [Portal Web GSP] - Versión 1.0.179
- **Ambiente:** `dev` & `prod`
- **Fecha de Despliegue:** 2026-11-02 16:06:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev`, `/var/www/html/lg-gsp-prod` & `/var/www/html/lg-gsp`
- **Requerimientos Asociados:** `REQ-1087`
- **Especificación Técnica:** Carga y Visualización Directa de Orden de Compra (OC / HES) del Cliente en Preventa Comercial (`GestorOportunidades.vue`):
  1. **Panel de Carga y Enlace Directo en Preventa Comercial (`⚙️ Requerimientos Comerciales`):**
     - Despliegue automático del panel **Orden de Compra (OC / HES) Cliente** justo debajo del selector `Requiere OC / HES` cuando `opportunity.requiere_oc_hes === true` o existen OCs registradas (`ordenesCompra.length > 0`).
     - Incorporación del botón **`📎 + Subir OC Cliente`** (`abrirModalNuevaOC`) y listado de OCs cargadas con enlace directo **`📄 Ver OC ↗`** (`getFullStaticUrl(oc.archivo.url)`) siempre disponible para su consulta posterior en Preventa y Operaciones.
  2. **Auto-Guardado en Preventa (`guardarOC`):**
     - Soporte para auto-inicializar el proyecto en preventa (`POST /proyectos/preventa`) si el ejecutivo comercial sube la OC antes del primer guardado manual y ya seleccionó al cliente mandante.

## [Portal Web & Backend GSP] - Versión 1.0.178
- **Ambiente:** `dev` & `prod`
- **Fecha de Despliegue:** 2026-11-02 16:02:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev`, `/var/www/html/lg-gsp-prod`, `/var/www/html/lg-gsp`, `/home/nodeadmin/proyectos/lean-services-gsp` & `/home/nodeadmin/proyectos/lean-services-gsp-prod`
- **Requerimientos Asociados:** `REQ-1086` (`CASO-20261102-03`)
- **Especificación Técnica:** Depuración de Usuarios Administrativos (`Admin` / `COORD`) en RBAC, Asignación Determinista de `GSP_EJEC` en Personal Externo y Exclusión de Riggers/Operadores/Técnicos en Copia Conforme (CC) de Cotizaciones y Selectores de Gestión (`acreditacionModel.js`, `ModalEnviarCotizacion.vue`, `GestorOportunidades.vue`):
  1. **Saneamiento RBAC en Base de Datos (`sch_leangsp_prod` & `sch_leangsp`):**
     - Eliminación de asignaciones residuales `id_rol = 1` (`Admin`) e `id_rol = 31` (`GSP_PROG`) en cuentas de riggers externos y operadores (`id_user IN (10, 11, 13, 46)`), acotando el rol `Admin` activo exclusivamente a **Omar Ghiselini**, **Jorge Ponce** y **Sergio Gajardo**.
  2. **Asignación Exclusiva de `GSP_EJEC` al Crear Personal Externo (`acreditacionModel.js`):**
     - En `crearPersonalExterno`, purga preventiva de cualquier rol previo en `tsec_user_roles` para el `id_user` creado e inserción determinista del rol `GSP_EJEC`.
  3. **Blindaje de Copia Conforme (CC) y Destinatarios de Gestión (`ModalEnviarCotizacion.vue`, `GestorOportunidades.vue`):**
     - Exclusión estricta de cuentas con `is_externo === true`, correos `rigger.ext.*` y cargos operativos o de taller (`operador`, `rigger`, `chofer`, `técnico`, `mecanico`, `mantencion`).

## [Portal Web & Backend GSP] - Versión 1.0.177
- **Ambiente:** `dev` & `prod`
- **Fecha de Despliegue:** 2026-11-02 15:03:00 (-03:00)
- **Ruta de Despliegue:** `/home/nodeadmin/proyectos/lean-services-gsp` & `/home/nodeadmin/proyectos/lean-services-gsp-prod`
- **Requerimientos Asociados:** `REQ-1085` (`CASO-20261102-02`)
- **Especificación Técnica:** Blindaje de Duración en Servicios Mensuales (`Horas Mes Minimas` / Rango de Fechas), Apertura Manual de Inicio de Jornada (`JORNADA_EN_CURSO`) sin Cierre Prematuro a Terminado, y Restricción de `Flete Solo Retorno` en ITS (`proyectoModel.js`, `reportDiarioController.js`, `itsController.js`):
  1. **Cálculo de `duracion_plan` para Servicios Mensuales y por Rango de Fechas (`proyectoModel.js`, `reportDiarioController.js`):**
     - Ampliación de la subconsulta `cupo.duracion_plan` en `getProyectos` y de `calcularCupoDiasHabiles` para considerar `cantidad_meses * 30`, la diferencia real entre `fecha_plan_fin` y `fecha_plan_ini` de las líneas de servicio, y la diferencia entre `crm_v1.fecha_hora_termino` y `crm_v1.fecha_hora_inicio`.
     - Protección de `horas_minimas` diarias en unidades mensuales (`Horas Mes Minimas`) para no interpretar el piso mensual (`170 hrs/mes`) como mínimo de una jornada diaria (`8.0 hrs/día`).
  2. **Apertura Manual de Inicio de Jornada sin Cierre Prematuro (`reportDiarioController.js`):**
     - En `regularizarReporteManual`, cuando Control de Gestión ingresa únicamente el inicio de jornada (sin `horometro_termino` ni documento físico adjunto), el registro se persiste como `estado_reporte = 'JORNADA_EN_CURSO'` y `estado_jornada = 'JORNADA_EN_CURSO'` con `fecha_termino_servicio = NULL`, evitando que se contabilice como jornada cerrada antes del cierre real del día.
  3. **Inyección Condicional de `Flete Solo Retorno` en ITS (`itsController.js`):**
     - En `getITS`, la fila automática `Flete Solo Retorno` (`FLE-RET`) solo se incorpora cuando existe un viaje de retorno real registrado en `tequ_log_desplazamiento` (`tipo_trayecto IN ('RETORNO', 'IDA_Y_VUELTA')` o tiempos de salida de faena / llegada a patio), manteniendo únicamente `Flete Solo Ida` (`FLE-IDA`) mientras el equipo continúa operando en obra.

## [PWA Terreno GSP] - Versión 1.0.58
- **Ambiente:** `prod`
- **Fecha de Despliegue:** 2026-11-02 12:26:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/pwa-gsp-prod`
- **Requerimientos Asociados:** `REQ-1084` (`CASO-20261102-01`)
- **Especificación Técnica:** Visibilidad de Visitas Técnicas a Terreno y Protocolos Asignados (`Template 80`) en el Panel Principal `Operación` (`/surveys`) de la PWA (`surveys.vue`):
  1. **Restitución Condicional de Bloque C (`v-if="filteredSurveys.length > 0"` en `surveys.vue`):**
     - Habilitación reactiva de la sección **Visitas Técnicas a Terreno & Protocolos Asignados** en `/surveys` cuando el coordinador u operador autenticado tiene visitas técnicas o formularios pendientes asignados en `tflw_flow_step` / `tsrv_survey`, mostrando folio del negocio (`codi_proyecto`), nombre de obra/cliente y botón directo **`INICIAR / COMPLETAR VISITA A TERRENO`**.

## [Portal Web GSP] - Versión 1.0.176
- **Ambiente:** `dev` & `prod`
- **Fecha de Despliegue:** 2026-11-02 14:25:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev`, `/var/www/html/lg-gsp-prod` & `/var/www/html/lg-gsp`
- **Requerimientos Asociados:** `REQ-1824`
- **Especificación Técnica:** Despliegue Visual de Fines de Semana y Festivos en Rojo (`SÁB FDS` / `DOM FDS` / `FERIADO`) en el Ribbon de Jornadas con Control Independiente `[+]` / `[✕]` para Habilitar o Excluir Días Laborales (`controlVivoController.js`, `ControlOperativoVivo.vue`):
  1. **Calendario Corrido con Sábados, Domingos y Feriados de Chile (`controlVivoController.js`):**
     - Incorporación de `FERIADOS_CHILE_FIJOS`, `FERIADOS_CHILE_MOVILES`, `evaluarNaturalezaDiaCalendario` y `getCalendarioCompletoRibbon` para desplegar en `franja_multidia` todos los días del calendario (incluyendo fines de semana y festivos intermedios y adyacentes al término).
     - Por defecto, Lunes a Viernes no festivos son `es_laboral: true` (`D1..DN`), mientras que Sábados (`SÁB FDS`), Domingos (`DOM FDS`) y Feriados (`FERIADO`) se marcan como `es_laboral: false` (`estado: 'no_laboral'`).
     - Soporte de `clave_actividad === 'TOGGLE_DIA_LABORAL'` en `overrideHitoActividad` para persistir `dias_laborales_override[fecha]` en `tpry_proyecto.json_field`.
  2. **Cápsulas en Rojo y Separación de Selección vs. Cambio de Estado Laboral (`ControlOperativoVivo.vue`):**
     - Renderizado en rojo (`bg-red-950/80 border-red-500/80`) de los días No Laborales (`🚫 SÁB FDS`, `🚫 DOM FDS`, `🚫 FERIADO` • `No Lab`).
     - Separación estricta de acciones: el clic sobre el cuerpo de la cápsula (`seleccionarDia`) únicamente selecciona la jornada para auditar y editar sus horas/hitos, mientras que el botón independiente `[+]` (en días No Laborales) o `[✕]` (en días Laborales) en la esquina superior derecha permite habilitar o deshabilitar el día como laboral sin interferir con la edición de horas.

## [Portal Web GSP] - Versión 1.0.175
- **Ambiente:** `dev` & `prod`
- **Fecha de Despliegue:** 2026-11-02 13:45:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev`, `/var/www/html/lg-gsp-prod` & `/var/www/html/lg-gsp`
- **Requerimientos Asociados:** `REQ-1824`
- **Especificación Técnica:** Alineación de Cálculo de Días Laborales en Ribbon de Matriz PMO y Planificación OT (`controlVivoController.js`, `GestorOportunidades.vue`):
  1. **Cálculo Determinista sin Desfase Horario ni Pérdida de Jornadas (`controlVivoController.js`):**
     - Incorporación de `formatLocalIsoDate` y `generarNDiasHabilesDesde` para evitar desplazamientos UTC al formatear fechas `YYYY-MM-DD`, preservar jornadas programadas en fin de semana cuando el rango recae en Sábado/Domingo y calcular automáticamente la fecha de término en base a los días contratados (`cantidad_dias` o cierre de mes en `Horas Mes Minimas`) cuando `fecha_fin_plan` aún no ha sido ingresada.
  2. **Inferencia de Fecha de Término Comercial y Plan Diario en Operaciones (`GestorOportunidades.vue`):**
     - Actualización de `obtenerFechasComercialesDefecto` y `generarPlanDiario` para proyectar automáticamente los días hábiles contratados (`maxDias` o término de mes en `Horas Mes Minimas`) desde `iniFecha` y soportar servicios o requerimientos internos ejecutados en fin de semana.

## [Portal Web GSP] - Versión 1.0.174
- **Ambiente:** `dev` & `prod`
- **Fecha de Despliegue:** 2026-11-02 13:26:00 (-03:00)
- **Ruta de Despliegue:** `/home/nodeadmin/proyectos/lean-services-gsp` & `/home/nodeadmin/proyectos/lean-services-gsp-prod`
- **Requerimientos Asociados:** `REQ-1547`
- **Especificación Técnica:** Eliminación de Lecturas de Horómetro y Odómetro del Documento PDF del Report Diario (`reportDiarioPdfService.js`):
  1. **Ocultamiento en Documento PDF de Descarga y Despacho a Cliente (`buildReportDiarioHtml`):**
     - Eliminación de la tabla de `Horómetro Motor` y `Odómetro Chasis` de la Sección 3 (renombrada a `3. Liquidación de Jornada y Tiempos de Servicio`) y retiro de la fila `Horómetro Motor` de `tablaAuditoriaHtml`, manteniendo intactos los indicadores horarios facturables y conservando la persistencia en BD (`tedp_reporte_avance` / `tequ_log_desplazamiento`) para control interno y Mantenimiento.

## [Portal Web GSP] - Versión 1.0.173
- **Ambiente:** `dev` & `prod`
- **Fecha de Despliegue:** 2026-11-02 13:15:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev`, `/var/www/html/lg-gsp-prod` & `/var/www/html/lg-gsp`
- **Requerimientos Asociados:** `REQ-1773`, `REQ-1740`
- **Especificación Técnica:** Incorporación de Modalidad `TRASLADO RETORNO` en Estructurador Comercial / Generador de Viajes y Campo Nombre de la Obra Vacío por Defecto:
  1. **Opción `TRASLADO RETORNO` en Estructurador Comercial y Generador de Viajes (`REQ-1773` — `GestorOportunidades.vue`, `viajeModel.js`):**
     - Incorporación de la opción `TRASLADO RETORNO` en los selectores de unidad/modalidad cuando el tipo de línea es `TRASLADOS` (tanto en Pestaña 1 Preventa Comercial como en Pestaña 2 Validación & Diff).
     - Preservación de la modalidad `TRASLADO RETORNO` en la hidratación y sincronización de líneas comerciales (`cargarDatosCotizacion`, `sincronizarTrasladosComerciales`).
     - Actualización de `calcularDevengadoTraslado` para devengar el 100% de una línea `TRASLADO RETORNO` al registrarse el retorno efectivo.
     - Incorporación de `resolverTipoTrayectoEquipo` en frontend e `inferirTipoTrayectoDesdeLineas` en `viajeModel.js` (`getViajePorToken`, `registrarSalida`, `crearOObtenerViaje`) para instanciar automáticamente el viaje con `tipo_trayecto = 'RETORNO'`.
  2. **Campo Nombre de la Obra / Faena Vacío por Defecto (`REQ-1740` — `GestorOportunidades.vue`):**
     - En `cargarDatosCotizacion`, eliminación del fallback `|| p.nombre_proyecto` al hidratar `siteVisit.value.obra_nombre`, garantizando que el campo **Nombre de la Obra / Faena** inicie vacío (`''`) hasta que sea ingresado explícitamente.

## [Portal Web GSP] - Versión 1.0.172
- **Ambiente:** `dev` & `prod`
- **Fecha de Despliegue:** 2026-11-02 00:35:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev`, `/var/www/html/lg-gsp-prod` & `/var/www/html/lg-gsp`
- **Requerimientos Asociados:** `REQ-1083` (`SPEC-016 v3.9.0`)
- **Especificación Técnica:** Nuevo Formato de Serial del Negocio (`codi_proyecto` / `identificador_formal`) con Secuencia Continua de 5 Dígitos (`[PREFIJO]-[YYMM]-[SECUENCIAL_5_DIGITOS]`):
  1. **Estandarización de Serial en 5 Dígitos sin ID de Cliente (`proyectoModel.js`):**
     - Eliminación del segmento `id_cliente` del identificador del negocio y ampliación del correlativo a 5 dígitos con relleno de ceros a la izquierda (`padStart(5, '0')`), generando el formato canónico `GSP-2611-00001` (`BMQ-2611-00001`, `LDS-2611-00001`, `RYL-2611-00001`, `INT-2611-00001`).
  2. **Secuencia Continua Histórica por Prefijo (`tpry_correlativos`):**
     - Almacenamiento e incremento atómico en `tpry_correlativos` utilizando la clave continua `anio_mes = '0000'` por `prefijo`, asegurando que el secuencial `00001..99999` nunca se reinicie al cambiar de mes o año mientras el código impreso refleja el `${anio_mes}` (`YYMM`) real de creación.
  3. **Validación Regex Retrocompatible (`proyectosController.js`):**
     - Actualización del patrón `isFormalCode` en `createProyecto`, `createProyectoPreventa` y `updateProyecto` a `/^(GSP|BMQ|LDS|RYL|PRY|INT)-\d{4}(?:-\d+)?-\d{3,5}$/`, aceptando el nuevo serial de 5 dígitos y preservando compatibilidad con códigos históricos de 3 dígitos.

## [Portal Web GSP] - Versión 1.0.171
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-10-30 14:15:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev`
- **Requerimientos Asociados:** `REQ-1082` (`SPEC-016 v3.8.0`)
- **Especificación Técnica:** Redefinición del Estructurador Comercial en Modalidad Autónoma, Diferimiento de Política Urbana / Rural a Verificación de Operaciones con Facultad de Devolución a Comercial, y Ajuste de Reglas de Cobro al Cliente e Incentivos al Operador:
  1. **Estructuración Libre en Preventa Comercial (`GestorOportunidades.vue` & `proyectoModel.js`):**
     - Eliminación de los cuadros rígidos de casos comerciales (`Caso 1` a `Caso 5`) en el Estructurador de Preventa, habilitando la configuración libre de líneas de servicio y conservando `distancia_km` como antecedente para Operaciones.
     - En el PDF de Cotización, inclusión de la cláusula contractual general de cómputo de horas para ambas políticas sin pre-encasillar un régimen rígido antes de Operaciones.
  2. **Definición de Política Operacional y Devolución a Comercial (`GestorOportunidades.vue`):**
     - Incorporación del **Panel de Definición de Política Operacional (`Política Urbana` / `Política Rural`)** en `2. Validación & Diff` de Operaciones junto con el antecedente de distancia (`km`) y botón directo **`↩️ Devolver a Preventa Comercial`** (`volverACotizar`).
  3. **Cobro al Cliente e Incentivos de Horas al Operador (`tarifasOperadorService.js`, `reportDiarioController.js`, `itsController.js` & `ModalVisorReport.vue`):**
     - **Política Urbana (`URBANO`):** Se cobra al cliente desde la salida de la base hasta el término del servicio en obra; al operador no se le paga traslado de equipo (`horas_flete_pagar = 0`), considerando únicamente las horas reportadas (`horas_faena_pagar = horasRealesEquipo`).
     - **Política Rural (`RURAL`):** Se cobra al cliente desde el inicio hasta el término del servicio en obra; al operador, si las horas reales son menores a las mínimas, el traslado cubre primero la brecha hasta las mínimas y solo se paga la diferencia positiva por sobre las horas mínimas.

## [PWA GSP] - Versión 1.0.57
- **Ambiente:** `dev` & `prod`
- **Fecha de Despliegue:** 2026-10-30 13:33:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/pwa-gsp-dev` & `/var/www/html/pwa-gsp-prod`
- **Requerimientos Asociados:** `REQ-1079` (`SPEC-049 v1.3.0`)
- **Especificación Técnica:** Corrección de Falso Positivo de Acta de Plataforma en Grúas (`BMQ-`), Hidratación de Horario de Inicio en Término de Report y Edición Libre de Relojes Numéricos (`HH : MM`):
  1. **Exclusión Estricta de Grúas en Flujo de Plataformas (`ViajeConductor.vue`):**
     - En `esServicioPlataformaBsm`, se excluyen explícitamente `GRUA`, `PLUMA` y `HORQUILLA` y se retira la condición genérica `cod.startsWith('BMQ')`, garantizando que al confirmar llegada del Viaje de Ida en servicios de grúas se presente el botón verde documentado (`📋 PASO 2: INICIAR REPORT DIARIO DE FAENA ➔`).
  2. **Sincronización de Horario de Inicio al Abrir Término de Report (`ReportDiarioIzaje.vue`):**
     - Incorporación de `sincronizarCajasHora()` al hidratar `jornada_activa` en `cargarContexto()`, asegurando que el bloque `HORARIO DE INICIO DE FAENA` muestre la hora registrada sin caer en `00 : 00`.
  3. **Edición Numérica Fluida sin Bloqueo Reactivo en `HH : MM` (`ReportDiarioIzaje.vue`):**
     - Reemplazo de propiedades `computed` con fallback inmediato por `ref` editables independientes (`horaInicioHH`, `horaInicioMM`, `horaTerminoHH`, `horaTerminoMM`) con `@focus="$event.target.select()"`, permitiendo borrar y digitar `08`, `12`, etc. libremente y normalizando a 2 dígitos en `@blur` y al guardar.

## [Portal Web GSP] - Versión 1.0.170
- **Ambiente:** `dev` & `prod`
- **Fecha de Despliegue:** 2026-10-28 17:12:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev` & `/var/www/html/lg-gsp-prod`
- **Requerimientos Asociados:** `REQ-1081` (`SPEC-057 v1.2` / `SPEC-078` / `SPEC-105`)
- **Especificación Técnica:** Anticipación de Verificación de Costos de Personal y Viáticos en el Report Diario, Traspaso Automático al ITS, Filtro por Rango de Fechas ("Desde - Hasta") y Columna "Report Validado" en Perspectiva Contabilidad:
  1. **Liquidación Diaria de Personal y Viáticos en Report Diario (`ModalVisorReport.vue` & `reportDiarioController.js`):**
     - Incorporación de la **Sección 3: Liquidación Diaria de Personal y Viáticos (RRHH / Remuneraciones)** en el visor del Report Diario, pre-calculando régimen (`URBANO` $\le 30\text{ km}$ vs. `RURAL` $> 30\text{ km}$), horas faena, horas flete, valor hora sugerido por tabulador (`tpar_tarifa_operador`) y viático diario de alimentación (Operador y Rigger).
     - Al certificar con PIN FES (`POST /api/operaciones/report/:id/validar`), el sistema guarda `liquidacion_personal_dia` con `validado_rrhh: true` en `tedp_reporte_avance.ajustes_analista`.
  2. **Traspaso Automático del Report Diario al ITS (`itsController.js` & `ModalITS.vue`):**
     - `construirPropuestaPersonalDiaria` toma automáticamente los valores ya verificados en cada Report Diario (`liquidacion_report`) para poblar las pestañas *Hora Operador* y *Viático Alimentación* del ITS con indicador `✓ Report`.
  3. **Cierre Mensual RRHH Independiente del ITS, Filtro "Desde - Hasta" y Columna "Report Validado" (`estadoPagoController.js` & `PerspectivaContabilidad.vue`):**
     - Habilitación de filtro de rango de fechas (`Desde - Hasta`) sobre el Submenú `2. Horas Operadores / Riggers` con recálculo reactivo del consolidado por trabajador.
     - Reemplazo de la última columna `ITS Validado` por **`Report Validado`** (`SÍ` / `PARCIAL` / `NO`) tanto en la vista web como en la exportación `.xlsx`.



## [PWA GSP] - Versión 1.0.56
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-10-27 15:37:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/pwa-gsp-dev` & `/var/www/html/lg-gsp-dev/manual_operador_terreno_gsp.html`
- **Requerimientos Asociados:** `REQ-1079` (`SPEC-049 v1.3.0`)
- **Especificación Técnica:** Simplificación Operativa de la APP por Ámbito, Desacople Nativo de Hoja de Viaje, Rediseño de Inicio/Término de Report Diario y Corrección de Cálculo Standby:
  1. **Limpieza por Ámbito y Contraste (`App.vue` & `Surveys.vue`):**
     - Restricción del tab inferior `Taller` a roles de bodega/taller/administración (`v-if="esBodegaOTaller"`).
     - En vista de Operaciones: resumen superior en 2 columnas (`Viajes` y `Reports`), eliminación de `Control de Portón & Patio`, `Visita Técnica a Terreno`, `Checklists & Protocolos Asignados`, tarjetas duplicadas de `Taller` y `Cotizador Express` (manteniéndolo en tab Comercial).
     - Sincronización del tema claro/oscuro en Vuetify y aumento de tamaño de fuente en botones de acción.
  2. **Desacople Nativo de Hoja de Viaje (`ViajeConductor.vue`, `viajeOfflineSync.js` & `router/index.js`):**
     - Incorporación nativa de `/viaje/:token` dentro de la APP Móvil sin redireccionar a la consola Web.
     - En Llegada a Faena: eliminación del enlace externo de ayuda, eliminación del registro de Horómetro Superestructura, eliminación de observaciones opcionales de ruta, botón único `CONFIRMAR LLEGADA` y tarjeta de cierre limpia.
  3. **Rediseño de Report Diario (`ReportDiarioIzaje.vue`):**
     - Cabecera `INICIO REPORT` / `TERMINO DE REPORT` con indicador `DD/MM/YYYY (DIA Y DE X)` y patente única del equipo asignado.
     - En `INICIO REPORT`: ingreso numérico directo de hora (`HH : MM`), `Horómetro Superestructura` obligatorio con botón único `FOTO HOROMETRO SUPERESTRUCTURA` y botón `GUARDAR INICIO REPORT`.
     - En `TERMINO DE REPORT`: horario de inicio modificable (ocultando horómetro inicial), ingreso numérico de hora de término (`HH : MM`), resumen en 2 indicadores (`HORA REPORT` y `HORA COLACIÓN`), etiquetas `STAND BY CLIENTE COBRABLE` (sin rebajar `HORA REPORT`) y `STAND BY SAN PABLO FALLA EQUIPO SIN COBRO CLIENTE`, `Horómetro Superestructura` obligatorio con botón único `FOTO HOROMETRO SUPERESTRUCTURA`, eliminación de `Horómetro Chasis` y `Notas Mecánicas / Taller GSP`, y botón final `TERMINO DE REPORT`.
  4. **Consistencia Documental (`manual_operador_terreno_gsp.html`):**
     - Homologación de la matriz oficial de instrumentos, cartilla imprimible y simulador interactivo paso a paso.

## [Portal Web GSP] - Versión 1.0.168
- **Ambiente:** `dev` & `prod`
- **Fecha de Despliegue:** 2026-10-26 20:40:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev` & `/var/www/html/lg-gsp-prod`
- **Requerimientos Asociados:** `REQ-1078` (`SPEC-103 v1.2`)
- **Especificación Técnica:** Corrección Estricta de la Sección 4 del PDF Oficial de Estado de Pago (Erradicación Total de "Conformidad Mandante" y Restricción a 2 Firmas FES 100% Internas):
  1. **Alineación con la Realidad Operativa de GSP (`edpPdfService.js`):**
     - Eliminación definitiva del recuadro espurio "Conformidad Mandante" heredado de plantillas legacy en la Sección 4 del PDF del EDP. El cliente mandante no firma ni estampa conformidad en el EDP interno de cobro (su conformidad de horas se suscribe exclusivamente en el Report Diario de faena en terreno).
     - La Sección 4 se estructura de forma canónica y limpia en **2 únicas columnas internas (50% y 50%)**:
       * Columna 1 (50%): `1. Control de Gestión` — Emisión y Conciliación FES (Yara).
       * Columna 2 (50%): `2. Despacho Comercial` — V°B° y Despacho Oficial FES (Ejecutivo Comercial).
     - La referencia a la Orden de Compra (OC / HES) se mantiene en la cabecera de datos del cliente (Sección 1), donde corresponde como atributo comercial y administrativo.
  2. **Ajuste de Textos en Carátula Web (`ModalCaratulaEDP.vue`):**
     - Reemplazo de etiquetas ambiguas de conformidad por visación y despacho comercial directo.

## [Portal Web GSP] - Versión 1.0.167 / [PWA GSP] - Versión 1.0.55
- **Ambiente:** `dev` & `prod`
- **Fecha de Despliegue:** 2026-10-26 20:20:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev`, `/var/www/html/lg-gsp-prod`, `/var/www/html/pwa-gsp-dev` & `/var/www/html/pwa-gsp-prod`
- **Requerimientos Asociados:** `REQ-1077` (`SPEC-092 v1.1`, `SPEC-006 v1.1`, `SPEC-095 v1.1`, `SPEC-096 v1.1`)
- **Especificación Técnica:** Compromisos Reunión Seguimiento Inventario y Mantenimiento (Bloque 1 — Buscador Predictivo en Recepción WMS, Diferencias `Δ` de Medidores en Vista 360°, Segregación de Valorización Taller vs. Bodega e Impresión de OTM en 1 Sola Página A4):
  1. **Buscador Predictivo en Recepción de Materiales (Paso 3) y Claridad Compra en Terreno (Paso 1) (`RecepcionMaterialesView.vue` / `SPEC-092 v1.1`):**
     - Incorporación de buscador predictivo en tiempo real en cada línea del Paso 3 de Recepción WMS, permitiendo buscar entre los 2.854 ítems del catálogo por nombre, SKU o familia con visualización de unidad, stock actual y PMP vigente, más botón `[Cambiar]` para rectificar selección.
     - Clarificación explícita del botón `Compra en Terreno / Proveedor Directo` y creación rápida de proveedor inline en el Paso 1.
  2. **Cálculo Automático de Diferencias (`Δ`) de Horómetros y Odómetros en Vista 360° (`tequEquipoModel.js` & `Vista360.vue` / `SPEC-006 v1.1`):**
     - Cálculo en SQL (`LEFT JOIN LATERAL` sobre `tope_horometros` y `tmnt_orden_trabajo`) de `horometro_grua_anterior`, `delta_horometro_grua`, `horometro_chasis_anterior`, `delta_horometro_chasis`, `odometro_anterior`, `delta_odometro_km` y `ultimo_horometro_service`.
     - Despliegue visual de píldoras de incremento (`Δ +X hrs` y `Δ +X km`) con tooltip de lectura anterior en la tabla de Gestión de Flota y en la Ficha 360° del equipo.
  3. **Segregación de Valorización (`$ CLP`) entre Taller y Adquisiciones/Bodega (`MantenimientoView.vue` & `TallerOtDetalleView.vue` / `SPEC-095 v1.1`):**
     - Eliminación del input manual `Costo Unitario CLP (Neto)` en la solicitud/registro de repuestos y compras en terreno desde Taller (Web y PWA), delegando la valorización neta y registro de factura/OC exclusivamente a Adquisiciones/Bodega (`adquisiciones@arriendosanpablo.cl`).
  4. **Ajuste de Impresión de Orden de Trabajo (OTM) a 1 Sola Página A4 (`MantenimientoView.vue` / `SPEC-096 v1.1`):**
     - Eliminación del salto de página forzado (`page-break-before: always`) y compactación integral de `#printable-pauta-ot` (`@page { size: A4 portrait; margin: 7mm; }`) para que cabecera, triple medidor, pauta de actividades, líneas de hallazgos en terreno, repuestos y firmas quepan en **1 sola hoja A4**.

## [Portal Web GSP] - Versión 1.0.166
- **Ambiente:** `dev` & `prod`
- **Fecha de Despliegue:** 2026-10-26 20:15:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev` & `/var/www/html/lg-gsp-prod`
- **Requerimientos Asociados:** `REQ-1076` (`SPEC-103 v1.1`)
- **Especificación Técnica:** Desacople Total del Circuito de Firmas FES del Estado de Pago (2 Hitos: Control de Gestión ➔ Despacho Comercial con Liberación Directa de Facturación):
  1. **Erradicación Definitiva de la 2° Firma Contable en el Circuito EDP:**
     - Eliminación de la firma obligatoria de Maritza Seguel en `firmarPasoEdp` (`estadoPagoController.js`).
     - Al visar Control de Gestión (Yara) con su Firma FES (Hito 1), el EDP se libera de forma automática e inmediata:
       * **A Facturación:** `habilitado_facturar = true` (si el servicio no requiere OC o ya cuenta con OC cargada), notificando por correo a Contabilidad (`mseguel@arriendosanpablo.cl`) para emitir la factura DTE sin bloqueos de firmas.
       * **A Comercial:** Habilitación directa para firmar y despachar formalmente el EDP al Mandante (`paso_actual = 2`).
  2. **Actualización de Sección 4 en PDF Oficial del EDP (`edpPdfService.js`):**
     - Transición de 4 columnas a **3 columnas canónicas**:
       * Columna 1 (33%): `1. Control de Gestión` (Conciliación de Reports y Emisión FES).
       * Columna 2 (33%): `2. Despacho Comercial` (V°B° Comercial y Envío Oficial FES).
       * Columna 3 (34%): `3. Conformidad Mandante` (Cliente Mandante y Respaldo OC/HES).
     - Erradicación total del recuadro "2. Validación Contable" en el pie de firmas impreso.
  3. **Simplificación Visual en Interfaz Web (`ModalCaratulaEDP.vue` y `Torre.vue`):**
     - En `ModalCaratulaEDP.vue`: Rediseño de la cabecera de hitos a 2 Hitos FES (`Hito 1 • Control de Gestión` ➔ `Hito 2 • Despacho Comercial`) más tarjeta desacoplada informativa de estado de facturación contable (`🟢 Listo para Facturar DTE` vs `⏳ Falta OC`).
     - En `Torre.vue`: Homologación de píldoras a `1° Ctl.Gest ➔ 2° Despacho` y evaluación de condición de facturación vinculada a la firma de Control de Gestión.

## [Portal Web GSP] - Versión 1.0.165
- **Ambiente:** `dev` & `prod`
- **Fecha de Despliegue:** 2026-10-26 19:20:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev` & `/var/www/html/lg-gsp-prod`
- **Requerimientos Asociados:** `REQ-1075` (`SPEC-103`)
- **Especificación Técnica:** Desacople Total del Estado de Pago, Cuadre Tensacon (Erradicación ST $65.000) y Regla de Protección Comercial Horas Mínimas en PDF:
  1. **Erradicación del Defecto Tensacon (`GSP-2610-233-004`):**
     - Eliminación definitiva de tarifa quemada `$65.000` y doble cobro de sobretiempo en `estadoPagoController.js`.
     - Cuadre matemático exacto: 38 hrs a $150.000/hr ($5.700.000) + traslado ($950.000) = $6.650.000 Neto, calzando 100% con el ITS ($0 descalce).
  2. **Regla de Protección Comercial en PDF (`edpPdfService.js`):**
     - Si alguna jornada registra horas trabajadas < horas mínimas pactadas (`horas_operadas < horas_minimas`), el PDF del cliente oculta el desglose horario de turnos y despliega certificación ejecutiva de liquidación a piso mínimo contratado.
     - Inclusión visible del Ejecutivo Comercial (`vendedor_nombre`) en la carátula oficial del EDP.
  3. **Desacople de Facturación y SoD Contable (`PerspectivaContabilidad.vue`):**
     - Eliminación de la pestaña `[ 🟡 Mi Firma EDP ]` y del botón de visación contable en Columna 5.
     - Consolidación en 4 bandejas operativas limpias: `[ 🟢 Por Facturar ]`, `[ ⏳ Retenidas por OC ]`, `[ ✅ Facturadas ]` y `[ 🌐 Todas las OTs ]`.
     - Inclusión de la columna `Ejecutivo Comercial` en la exportación Excel para liquidación de comisiones.

## [Portal Web GSP] - Versión 1.0.164
- **Ambiente:** `dev` & `prod`
- **Fecha de Despliegue:** 2026-10-26 16:40:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev` & `/var/www/html/lg-gsp-prod`
- **Requerimientos Asociados:** `REQ-1071` (`SPEC-096`, `SPEC-097`, `CASO-20261026-01`)
- **Especificación Técnica:** Sincronización Omnicanal E2E de Triple Medidor (Horómetro Grúa, Horómetro Chasis y Odómetro), Rediseño Full-Workspace de OTM y Habilitación de Flota Completa Multi-Empresa (110 Activos y Camionetas) en Radar de Taller:
  1. **Sincronización Multi-Fuente de Triple Medidor en BD (`sch_leangsp_prod` y `sch_leangsp`):**
     - Corrección de `fn_sync_equipo_odohoro()` sin esquema en duro y vinculación de las 5 fuentes operativas (`tedp_reporte_avance`, `tequ_log_desplazamiento`, `tmnt_ot`, `tmnt_aviso` y `tsrv_survey`) hacia `tequ_equipo` (`horometro_grua_acumulado`, `horometro_chasis_acumulado`, `odometro_acumulado`, `fecha_ultima_lectura`, `fuente_ultima_lectura`).
  2. **Despliegue Visual del Triple Medidor (`Vista360.vue`, `MantenimientoView.vue`, `HojaVidaEquipoView.vue`):**
     - Visualización diferenciada de Horómetro Grúa, Horómetro Chasis y Odómetro (km) más fuente y fecha de última lectura en el Inventario Maestro 360°, Radar de Flota y Hoja de Vida del Equipo.
  3. **Habilitación de Flota Completa Multi-Empresa y Camionetas (`mantenimientoModel.js` — `CASO-20261026-01`):**
     - Eliminación del filtro restrictivo `WHERE e.id_empresa = $1` en `getRadarFlota`, `getHojaVidaEquipo` y `getKpis`, habilitando los 110 equipos corporativos (incluyendo las camionetas `CTA-214` a `CTA-226` registradas en `CERRO DOROTEA LTDA` `4852`, más activos de `LOGISTICA DEL SUR`, `BESTMAQ` y `ROYAL RENTAL`) con etiqueta descriptiva enriquecida (`código · subcategoría · marca modelo`).
  4. **Rediseño Full-Workspace Modal OTM, Inspección de Salida y Usuario Creador Real (`MantenimientoView.vue`, `mantenimientoController.js`):**
     - Ampliación de la OTM a modal de pantalla completa (`SPEC-097`), pestaña de Inspección de Salida & Liberación, registro web de Averías y atribución del `id_user` autenticado real en la creación de OTs.

## [Portal Web GSP] - Versión 1.0.163
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-10-26 15:30:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev`
- **Requerimientos Asociados:** `REQ-1074` (`SPEC-102`)
- **Especificación Técnica:** Segregación Estricta de Funciones (SoD) en Perspectiva Contabilidad: Carga Exclusiva de OC por Comercial, Apertura Directa de Factura DTE sin Diálogos y Habilitación Condicional de Facturación:
  1. **Segregación de Responsabilidad de Orden de Compra (OC Mandante):**
     - La responsabilidad de cargar y asociar la Orden de Compra (OC/HES) queda atribuida exclusivamente al área Comercial (en ficha de OT / Cotización / 3° Firma FES de conformidad).
     - Se retira de la vista de Contabilidad cualquier botón o diálogo para cargar OCs de mandantes.
     - En la Columna 5 ("Acción Requerida"), cuando falta la OC y el cliente la exige, se muestra un indicador informativo de bloqueo no interactivo: `[ ⏳ Bloqueado: Falta OC (Comercial) ]` indicando el ejecutivo responsable.
     - En la Columna 3 ("Respaldo Documental"), `Falta OC` y `Exenta OC` se visualizan como etiquetas informativas de solo lectura.
     - La bandeja superior se renombra formalmente a `[ ⏳ Retenidas por OC (Z) ]` para monitoreo de cartera demorada por gestión comercial.
  2. **Apertura Directa de Factura DTE (Cero Diálogos en Existentes):**
     - Al hacer clic en un servicio ya facturado (`[ 📄 Ver Factura DTE #XXXXX ↗ ]`), se abre directamente el archivo PDF oficial en una nueva pestaña sin desplegar modales ni formularios de subida.
     - El diálogo modal de subida con dropzone solo se despliega cuando el servicio está pendiente y efectivamente listo para ser facturado (`[ 🧾 Cargar Factura DTE ($X.XXX.XXX) ]`).
  3. **Habilitación Determinista de Facturación:**
     - Si el servicio está exento de OC (`requiere_oc_hes = false`), el botón de carga de DTE se habilita de inmediato una vez visado el EDP sin requerir gestión de Comercial.
     - Si el servicio requiere OC, el botón se habilita automáticamente en cuanto Comercial suba el documento correspondiente.

## [Portal Web GSP] - Versión 1.0.162
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-10-26 14:30:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev`
- **Requerimientos Asociados:** `REQ-1073` (`SPEC-102`)
- **Especificación Técnica:** Rediseño UX/UI de Perspectiva Contabilidad — Bandejas Operativas por Tarea, Primary Call-to-Action y Diagrama de Secuencia Oficial en Web Documental:
  1. **Bandejas de Trabajo por Tarea (Task Buckets con Contadores Reactivos):**
     - Sustitución de los filtros planos por 5 pestañas operativas: `[ 🟢 Por Facturar (X) ]`, `[ 🟡 Mi Firma EDP (Y) ]`, `[ ⏳ Esperando OC (Z) ]`, `[ ✅ Facturadas (W) ]` y `[ 🌐 Todas (N) ]`.
     - Permite que el usuario de Contabilidad visualice instantáneamente sus obligaciones pendientes de cobro y visación en menos de 2 segundos.
  2. **Rediseño de la Tabla de Procesos a 5 Columnas con Primary Call to Action:**
     - Columna 1: Proceso, mandante, semana y mini-gráfico de 5 barras con enlace a Cotización PDF.
     - Columna 2: Compromiso vs Devengo con horas de operación y acceso a Reports Diarios FES.
     - Columna 3: Respaldo Documental con micro-indicadores compactos de salud para OC Mandante, ITS, Expediente EDP y circuito de 3 firmas FES.
     - Columna 4: Saldo neto por facturar y variación porcentual vs cotizado.
     - Columna 5: **ACCIÓN REQUERIDA (1 CLIC)**: Botón primario sólido destacado por estado (`[ 🧾 Subir Factura DTE ($X.XXX.XXX) ]`, `[ ✍️ Visar EDP (2° Firma) ]`, `[ ⚠️ Cargar OC Mandante ]` o `[ ✅ 100% Facturado ]`).
  3. **Incorporación del Diagrama de Secuencia Oficial en la Web Documental:**
     - Inclusión del diagrama de secuencia Mermaid oficial de segregación de funciones (Faena ➔ Control de Gestión ➔ Contabilidad ➔ Comercial ➔ Mandante) en `manual_contabilidad_edp_y_facturacion_gsp.html` y `manual_perspectiva_contabilidad_bi_y_facturacion_gsp.html` con renderizado SVG dinámico.

## [Portal Web GSP] - Versión 1.0.161
- **Ambiente:** `dev` & `prod`
- **Fecha de Despliegue:** 2026-10-26 13:30:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev` & `/var/www/html/lg-gsp-prod`
- **Requerimientos Asociados:** `REQ-1070` (`SPEC-101`), `REQ-078` (`SPEC-078`)
- **Especificación Técnica:** Portal Web GSP v1.0.161: Apertura Directa de Cotización Comercial en PDF Certificado, Blindaje Fail-Closed Anti-Descalce Tributario en DTE e Integración Maestra de Tarifas de Operador en ITS:
  1. **Apertura de Cotización Comercial PDF Oficial (`PerspectivaContabilidad.vue`, `estadoPagoRoutes.js`, `estadoPagoController.js`):**
     - Al hacer clic en el código de la OT (`GSP-XXXX-XXXX-XXX`) en la primera columna de la Perspectiva Contabilidad, se abre directamente en una nueva pestaña el PDF oficial de la Cotización Comercial con membresía, sellos y condiciones pactadas (`GET /api/operaciones/edp/proyecto/:id/cotizacion-pdf`), cumpliendo el estándar de solo PDFs certificados (cero vistas web).
  2. **Blindaje Fail-Closed Anti-Descalce Tributario (`dtePdfParserService.js`, `estadoPagoController.js`, `PerspectivaContabilidad.vue`):**
     - Normalización estricta de RUTs sin puntos ni guiones para validación cruzada.
     - Bloqueo determinista (HTTP 400 y alerta modal) si el emisor no pertenece al holding autorizado (Grúas San Pablo `52.004.162-1`, Bestmaq `76.209.534-3`, Logística del Sur `76.218.576-8`, Royal Rental `78.254.535-3`).
     - Bloqueo determinista (HTTP 400 y alerta modal) si el RUT receptor del DTE no calza exactamente con el RUT cliente de la OT.
     - Eliminación de fallbacks ciegos y persistencia con `cliente_receptor_rut`.
  3. **Integración de Tarifas Maestras de Operadores en ITS (`tarifasOperadorService.js`, `itsController.js`, `ModalITS.vue`):**
     - Precarga automática de 19 tarifas horarias maestras según tipo de grúa y tonelaje (70t a \$6.000/hr, traslado a misma tarifa del servicio).
     - Auditoría con banner ámbar (`⚠️ Tarifa Modificada por Control de Gestión` / `Auditoría: Yara`) ante cualquier ajuste manual.

## [Portal Web GSP] - Versión 1.0.160
- **Ambiente:** `dev` & `prod`
- **Fecha de Despliegue:** 2026-10-25 23:10:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev` & `/var/www/html/lg-gsp-prod`
- **Requerimientos Asociados:** `REQ-1070` (`SPEC-101`)
- **Especificación Técnica:** Portal Web GSP v1.0.160: Reconocimiento Automático de Facturas PDF (Laudus ERP / Portal SII), Facturación Múltiple por Proceso (`1 OT -> N Facturas DTE`), Gestión de Cuotas y Arriendos Mensuales:
  1. **Motor de Reconocimiento Automático de Facturas PDF (`dtePdfParserService.js`):**
     - Parser determinista nativo con inflado zlib en Node.js (0 dependencias externas pesadas).
     - Identificación automática de la empresa emisora del holding por RUT (`52.004.162-1` Grúas San Pablo / Laudus ERP; `76.209.534-3` Bestmaq / Portal SII; `76.218.576-8` Logística del Sur / Portal SII; `78.254.535-3` Royal Rental / Portal SII).
     - Extracción precisa de Folio DTE, Fecha de Emisión, Fecha de Vencimiento, Monto Exento, Neto, IVA 19%, Monto Total Bruto, OCs referenciadas, Reports y OTs citadas.
  2. **Facturación Múltiple por Proceso (`1 OT -> N Facturas DTE`):**
     - Soporte para asociar múltiples DTEs a una misma OT para cubrir anticipos, pagos parciales en cuotas o cortes mensuales de arriendo continuo.
     - Modalidades admitidas: `PARCIAL_CUOTA`, `MENSUALIDAD`, `CIERRE_TOTAL`.
     - Recálculo dinámico en cuenta corriente del proyecto: Monto comprometido, devengado en reports, exigible en EDP, facturado neto acumulado y saldo restante por facturar.
  3. **Perspectiva Contabilidad en Torre de Control (`PerspectivaContabilidad.vue`):**
     - Dropzone de carga inteligente de facturas PDF con autocompletado y validación de campos.
     - Tabla de historial de facturas asociadas a cada OT con enlace directo al PDF original y opción de desvinculación con recálculo en vivo.
     - Indicadores visuales en la tabla de procesos (`100% Cierre`, `Parcial (X DTEs)`, `Arriendo Mensual`).

## [Portal Web GSP] - Versión 1.0.159
- **Ambiente:** `dev` & `prod`
- **Fecha de Despliegue:** 2026-10-25 19:05:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev` & `/var/www/html/lg-gsp-prod`
- **Requerimientos Asociados:** `REQ-1069` (`SPEC-100`)
- **Especificación Técnica:** Portal Web GSP v1.0.159: Nueva Perspectiva Contabilidad en Torre de Control (`Torre.vue` y `PerspectivaContabilidad.vue`), Embudo Financiero E2E de 5 Variables, Gráficos Ejecutivos y 3 Submenús con Exportación Nativa Multi-Hoja a Excel (`.xlsx`):
  1. **Nuevo Contexto `💼 Perspectiva Contabilidad` en `Torre.vue`:** Cuarta perspectiva ejecutiva integrada en el selector superior de la Torre de Control junto a *Tablero Kanban*, *Matriz PMO* y *Perspectiva Temporal (Flota Gantt)*.
  2. **Cabecera Ejecutiva con los 5 KPIs del Embudo Financiero E2E (`GET /api/operaciones/edp/perspectiva-contabilidad`):**
     - `① Comprometido (Cotizaciones Ganadas / OTs)` ($ CLP neto + cantidad de OTs adjudicadas).
     - `② Devengado en Terreno (Reports Diarios)` ($ CLP neto + N° reports emitidos/validados + horas operadas).
     - `③ Cerrado en ITS (Gestión Interna)` ($ CLP neto ingresos + costos internos + N° ITS concluidos/revisión).
     - `④ Emitido en EDP (Prefactura Cliente)` ($ CLP neto + cuántos están `🟢 Listos para Facturar`).
     - `⑤ Facturado DTE (SII) & Brecha` ($ CLP facturado + saldo pendiente por facturar).
  3. **Bloque Gráfico Ejecutivo:**
     - **Gráfico 1:** Cascada / Embudo de Conversión Financiera E2E (`Comprometido ➔ Devengado Reports ➔ Cerrado ITS ➔ Emitido EDP ➔ Facturado DTE`) con barras proporcionales y % de conversión sobre lo comprometido.
     - **Gráfico 2:** Distribución interactiva por Estado Contable de Procesos (*Listos para Facturar Inmediatamente*, *EDP Validado — Esperando OC*, *Devengando en Faena / Circuito EDP*, *Facturados Conforme*).
  4. **3 Submenús Operativos con Exportación Nativa a Excel (`.xlsx`):**
     - **Submenú 1 — `📑 1. Avance y Calce por Proceso`:** Tabla de cuadratura proceso por proceso mostrando simultáneamente las 5 variables, las 3 firmas FES del EDP (`① Ctl.G`, `② Conta`, `③ Com.`), condición de OC, variación de calce (`$ EDP vs $ Cotizado`), acciones directas (`📑 EDP`, `📄 PDF`, `📊 ITS`, `💳 Facturar`) y exportación a Excel (`Calce_Procesos_Contabilidad_GSP_*.xlsx`).
     - **Submenú 2 — `👷 2. Reporte de Horas de Operadores / Riggers`:** Sábana consolidada por trabajador y detalle diario por report (`horas_normales`, `horas_sobretiempo`, `horas_totales`, `viaticos_clp`) con descarga de Excel de 2 hojas (`Resumen_Trabajadores` y `Detalle_Jornadas_Diarias`).
     - **Submenú 3 — `🚜 3. Reporte de Ventas por Grúa / Equipo`:** Sábana de facturación y rendimiento por activo de la flota (`patente`, `modelo`, `ots_atendidas`, `horas_facturables`, `venta_comprometida_neto`, `venta_devengada_neto`, `venta_edp_neto`, `venta_facturada_neto`, `costos_directos_its`, `margen_contribucion`) con descarga de Excel de 2 hojas (`Resumen_Ventas_Equipos` y `Detalle_Equipos_Por_OT`).

## [Portal Web GSP] - Versión 1.0.158
- **Ambiente:** `dev` & `prod`
- **Fecha de Despliegue:** 2026-10-25 16:50:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev` & `/var/www/html/lg-gsp-prod`
- **Requerimientos Asociados:** `REQ-1068` (`SPEC-099`)
- **Especificación Técnica:** Portal Web GSP v1.0.158: Desacoplamiento Estructural ITS/EDP, Circuito de 3 Hitos de Firma FES del Estado de Pago, Carga de OC por Comercial con Constancia a Contabilidad y Homologación de Distancia / Pensiones:
  1. **Homologación de Distancia Estimada (`distancia_km`) y Pensiones (Cotización -> OT -> ITS):** Propagación y visualización explícita de los kilómetros estimados comerciales y la cláusula de responsabilidad de alojamiento/alimentación (Cliente vs GSP) en Cotización (PDF), OT (PDF y vista operativa) e ITS (PDF y `ModalITS.vue`).
  2. **Desacoplamiento Estructural entre ITS (Costos Internos) y EDP (Prefactura Comercial):** Eliminación del bloqueo que exigía `estado_its === 'CONCLUIDO'` o `itsAprobadoPorOperaciones` para abrir la Carátula del EDP, emitir el PDF del EDP o registrar la Factura DTE en `GestorOportunidades.vue`, `Torre.vue` y `estadoPagoController.js`.
  3. **Circuito de 3 Hitos de Firma FES del Estado de Pago (`POST /api/operaciones/edp/firmar-paso`):**
     - **Hito 1 — Control de Gestión (Yara):** Verifica que estén todos los Reports Diarios registrados y genera el EDP con su Firma FES (`firma_1_analista`), notificando a Contabilidad.
     - **Hito 2 — Contabilidad (Maritza / Tesorería):** Revisa tarifas/valores del EDP, puede devolver con observaciones a Control de Gestión (`accion = 'DEVOLVER'`) o validar y firmar con PIN FES (`firma_2_contabilidad`), notificando al Comercial responsable.
     - **Hito 3 — Comercial Responsable:** Recibe el EDP validado por Contabilidad y lo firma y despacha al Cliente Mandante (`firma_3_comercial`).
     - **PDF Oficial del EDP (`edpPdfService.js`):** Estampa las 4 columnas de certificación en la Sección 4 (*1. Control de Gestión*, *2. Validación Contable*, *3. Despacho Comercial*, *4. Respaldo OC / Mandante*).
  4. **Carga de Orden de Compra (OC / HES) por el Comercial con Constancia Automática a Contabilidad:** Habilitación del Paso 3 (`③ Respaldo OC`) en `GestorOportunidades.vue` y del Bloque 1 en `ModalCaratulaEDP.vue` para que el Comercial suba la OC con su archivo PDF, enviando automáticamente copia/constancia por correo a Contabilidad (`mseguel@arriendosanpablo.cl`).
  5. **Regla Determinista de Habilitación Inmediata para Facturar (Doble Gatillo):** Evalúa `habilitado_facturar = Boolean(edpValidado && (!requiere_oc_hes || tiene_oc))` y dispara alerta inmediata `🟢 LISTO PARA FACTURAR INMEDIATAMENTE` a Contabilidad apenas se cumplen ambas condiciones.
  6. **Nuevo Segmento en el Centro de Documentación Oficial (`manual_contabilidad_edp_y_facturacion_gsp.html`, `centro_documentacion_gsp.html` y `DocumentacionView.vue`):** Incorporación del Módulo 10 interactivo e imprimible en A4 sobre Desacoplamiento ITS/EDP, Circuito de 3 Hitos FES, Carga de OC con Copia a Contabilidad y Matriz del Doble Gatillo de Facturación, con botón de acceso rápido `💳 Contabilidad & EDP` en la barra superior de Documentación.

## [Portal Web GSP] - Versión 1.0.157
- **Ambiente:** `dev` & `prod`
- **Fecha de Despliegue:** 2026-10-24 17:10:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev` & `/var/www/html/lg-gsp-prod`
- **Requerimientos Asociados:** `REQ-1067` (`SPEC-098`)
- **Especificación Técnica:** Portal Web GSP v1.0.157: Disponibilidad E2E de Archivos PDF para Reportes Diarios de Izaje (Emisión Automática en App, Sello FES y Acceso Directo en Gestor Documental y CRM):
  1. **Acceso Directo a PDF en Gestor Documental (`Documentos.vue`):** El botón principal "Abrir ↗" y el clic sobre el nombre del reporte abren directamente el archivo PDF binario en una nueva pestaña del navegador (`window.open`). Incorporación de botón secundario `✏️ Formulario Web` para auditoría interactiva mediante `ModalVisorReport`.
  2. **Acceso Directo en CRM Operaciones (`GestorOportunidades.vue`):** En la columna de acciones del cronograma de reports (Pestaña 6), el botón principal pasa a ser `📄 PDF` (apertura directa de documento oficial) y el botón secundario `👁️ Auditar` (apertura de modal web).
  3. **Backend Motor de Emisión PDF en Terreno (`reportDiarioPdfService.js`):** Soporte visual para Nivel 1 (Faena / Terreno con membrete "REGISTRO OPERATIVO DE FAENA — PENDIENTE DE AUDITORÍA PMO" y firma táctil) y Nivel 2 (Oficina PMO con sello verde criptográfico FES y hash SHA-256).
  4. **Backend Transaccional Inmediato (`reportDiarioController.js`):** Compilación y archivado inmediato del PDF en `guardarReportDiario` (PWA) vinculando `id_doc_pdf` a `tedp_reporte_avance` en Momento 2.
  5. **Endpoint Canónico de Auto-Reparación y Streaming (`reportDiarioRoutes.js`):** Exposición de ruta `GET /api/operaciones/report/:id/pdf` para entrega garantizada de PDF con auto-reparación transparente.
  6. **Auditoría y Regularización en Base de Datos:** Backfill retroactivo de 100% de los reportes históricos en `sch_leangsp_prod` (23/23) y `sch_leangsp` (35/35), garantizando 0 reportes sin PDF.

## [Portal Web GSP] - Versión 1.0.156
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-10-22 00:10:00 (-03:00)
- **Ruta de Despliegue Dev:** `/var/www/html/lg-gsp-dev` & `/home/nodeadmin/proyectos/lean-services-gsp`
- **Requerimientos Asociados:** `REQ-1066` (`SPEC-094`)
- **Especificación Técnica:** Portal Web GSP v1.0.156: Reingeniería Enterprise de Traspasos & Traslados entre Bodegas (`TraspasosTrasladosView.vue`) y Erradicación Total de Alertas en Mantenimiento (`MantenimientoView.vue`):
  1. **Reingeniería Integral de Traspasos entre Bodegas (`TraspasosTrasladosView.vue`):** Erradicación absoluta de datos mock (`TRP-0007`, `TRP-0006`, etc.) y alertas `alert(...)`. Conexión nativa con backend transaccional y tablas PostgreSQL `tinv_traspaso` y `tinv_traspaso_linea`.
  2. **4 KPIs Ejecutivos en Tiempo Real:** Guías en Tránsito Activo, Traspasos Recibidos Conforme, Unidades en Ruta y Carga Valorizada ($ CLP al PMP oficial).
  3. **Trazabilidad de Ruta y Stepper de 4 Etapas:** Visualización clara de etapas: Preparado en Pañol ➔ Despachado con GDI ➔ En Tránsito (Transporte en ruta con chofer y patente) ➔ Recibido y Ubicado en Destino.
  4. **Modal Centrado de Emisión de Guías GDI:** Selector de bodega origen, tipo de traspaso (Interbodega vs Interempresa), bodega/empresa destino, chofer, patente, y grilla interactiva para agregar repuestos desde casilleros con stock físico disponible validado.
  5. **Modal Centrado de Recepción Física en Destino:** Asignación individual del casillero de estantería receptora (`tinv_ubicacion`) para cada ítem, con incremento atómico de stock e inserción de asiento `ENTRADA_TRASPASO` en Kardex inmutable.
  6. **Extensión DDL No Destructiva en BD:** Secuencia de folios `seq_tinv_traspaso_folio`, columnas para número de guía (`GDI-XXXX`), transportista, patente y fechas de trazabilidad. Creación de ubicaciones de recepción en Bodega 2 (Antofagasta) y Bodega 3 (Móvil San Bernardo).
  7. **Pulido Enterprise en Mantenimiento (`MantenimientoView.vue`):** Erradicación de los 14 cuadros emergentes `alert(...)` del navegador (medidores, fotos 360°, hallazgos, insumos WMS y compra directa), sustituidos por el sistema de toasts no bloqueantes (`mostrarToast`). Cero alteraciones a la lógica operativa de OTs, medidores o BD.

## [Portal Web GSP] - Versión 1.0.155
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-10-21 22:15:00 (-03:00)
- **Ruta de Despliegue Dev:** `/var/www/html/lg-gsp-dev`
- **Requerimientos Asociados:** `REQ-1065` (`SPEC-093`)
- **Especificación Técnica:** Portal Web GSP v1.0.155: Reingeniería Enterprise de Despacho a OT & Devolución de Sobrantes WMS Outbound (`DespachoConsumoView.vue`):
  1. **Erradicación del Simulador de Smartphone:** Eliminación definitiva de la maqueta de teléfono Android simulado en vista de escritorio, suprimiendo animaciones, emojis y alerts de navegador.
  2. **Supresión Absoluta de Datos Mock y Banners Internos:** Eliminación de los arrays mock `otsReservas`, `pwaSteps`, `devolucionQty * 6900` y de los carteles técnicos `Resuelve: M5, M6, C6`.
  3. **Tarjetas de KPIs Ejecutivos en Tiempo Real:** 4 indicadores clave en cabecera: OTs en Taller Activas (`tmnt_ot`), Líneas Despachadas Hoy (Kardex `SALIDA_OT`), Costo Imputado a Flota ($ CLP) y Sobrantes Devueltos ($ CLP).
  4. **Pestaña 1 · Salida a OT (Picking & Imputación Real):** Selector lateral de OTs de taller activas, ficha del activo con horómetros y técnico, grilla de repuestos entregados, y Modal Centrado de Despacho desde Racks con búsqueda de repuestos, selección de casillero con stock físico disponible (`tinv_stock`) e imputación transaccional con Kardex inmutable.
  5. **Pestaña 2 · Devolución de Sobrantes a Bodega (Crédito a OT):** Bitácora de repuestos despachados desde pañol WMS, y Modal Centrado de Devolución con selector de casillero de reingreso, crédito contable automático que rebaja el costo total de la OT y asiento `DEVOLUCION_OT`.
  6. **Blindaje de Backend (`inventarioModel.js` & `inventarioRoutes.js`):** Corrección de columna `estado` en vez de `estado_despacho`, recálculo de `costo_total` en `tmnt_ot_repuesto`, y nuevo endpoint `GET /api/inventario/consumos-ot`.

## [Portal Web GSP] - Versión 1.0.154
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-10-21 21:40:00 (-03:00)
- **Ruta de Despliegue Dev:** `/var/www/html/lg-gsp-dev`
- **Requerimientos Asociados:** `REQ-1062` (`SPEC-090`)
- **Especificación Técnica:** Portal Web GSP v1.0.154: Reingeniería Enterprise del Maestro de Existencias & Catálogo (`ProductosView.vue` & `Sidebar.vue`):
  1. **Supresión Definitiva del Drawer Lateral:** Erradicación total de la ventana deslizante lateral derecha, reemplazada por el **Modal Enterprise Centrado del Formulario Único de Existencias · Expediente Maestro 360°**, 100% alineado con la experiencia de usuario del resto del sistema.
  2. **Tarjetas de KPIs Ejecutivos Superiores:** Incorporación de 5 indicadores en tiempo real: Total SKUs en Catálogo, Familias Activas, Existencias Físicas Totales consolidadas, Valorización Total del Inventario ($ CLP PMP) y Artículos con Saldo Cero / Quiebre.
  3. **Barra de Búsqueda y Filtros Enterprise:** Reemplazo de la botonera horizontal desbordada por una barra ejecutiva con buscador universal (SKU, nombre, legado, OEM), dropdown de Familias, dropdown de Criticidad y segmented control de stock (`[ Con Existencias (> 0) ]` | `[ Sin Stock (0 UN) ]` | `[ Todo el Catálogo ]`).
  4. **Alineación de Nomenclatura en Menú (`Sidebar.vue`):** Renombrado canónico de la opción 2 a `2. Maestro de Existencias` y de la opción 1 a `1. Bodegas & Ubicaciones`.
  5. **Depuración de Textos de Desarrollo:** Eliminación de notas internas de desarrollo en pantallas operativas visibles para usuarios finales.

## [Portal Web GSP] - Versión 1.0.153
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-10-21 19:35:00 (-03:00)
- **Ruta de Despliegue Dev:** `/var/www/html/lg-gsp-dev`
- **Requerimientos Asociados:** `REQ-1062` (`SPEC-090`)
- **Especificación Técnica:** Portal Web GSP v1.0.153: Reingeniería Enterprise de Experiencia de Usuario en Inventario & WMS (Navegación Persistente, Auditoría de Racks, Dualidad de QRs y Expediente 360° de Existencias):
  1. **Navegación Persistente y Erradicación de "Lite" (`Sidebar.vue` & `navStore.js`):** Menú renombrado oficialmente a `Inventario & WMS`. Persistencia de estado expandido en `localStorage` (`gsp_sidebar_collapsed`) e interactividad permanente de grupos desplegados (`isGroupOpen`), erradicando el autocierre accidental durante tareas de almacén.
  2. **Reingeniería del Mapa de Bodegas (`BodegasView.vue`):** Supresión definitiva de la pestaña técnica "Migración de Ubicaciones Legadas". Dualidad de QRs: cada repuesto en la celda del rack cuenta con botón individual para imprimir su etiqueta térmica adhesiva (`[ 🏷️ SKU ]`), y la sección inferior rotula con precisión la etiqueta física de viga del casillero (`UB:E1-C2`).
  3. **Expediente 360° de la Existencia:** Modal interactivo accesible al hacer clic sobre cualquier repuesto en rack o tabla, con desglose de saldos (Físico, Reservado para OTs, Disponible Neto, PMP) y línea de tiempo histórica del Kardex inmutable (`tinv_movimiento`).
  4. **Formateo Humano de Cantidades:** Supresión de decimales absurdos en unidades discretas (`formatCantidad`: `7 UN`, `0 UN` en vez de `7.0000 UN`), filtros operativos `[ Con Stock Físico (> 0) ]` vs `[ Todo el Catálogo ]`, y tablas 100% interactivas con cursor pointer.

## [Portal Web GSP] - Versión 1.0.152 & [PWA GSP] - Versión 1.0.54 (Backend `mantenimientoController.js` & `mantenimientoModel.js`)
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-10-21 08:50:00 (-03:00)
- **Ruta de Despliegue Dev:** `/var/www/html/lg-gsp-dev`, `/var/www/html/pwa-gsp-dev` & `/home/nodeadmin/proyectos/lean-services-gsp`
- **Requerimientos Asociados:** `REQ-1061` (`SPEC-089`)
- **Especificación Técnica:** Portal Web GSP v1.0.152 & PWA GSP v1.0.54: Integración Híbrida Mantenimiento Flota e Inventario WMS-Lite (Descuento Atómico de Stock, Kardex inmutable `SALIDA_OT` / `DEVOLUCION_OT`, Compra Directa Local en Terreno y Escáner QR PWA):
  1. **Modelo Híbrido Transaccional en Base de Datos (`sch_leangsp.tmnt_ot_repuesto`):** Extensión no destructiva agregando `origen_insumo` (`BODEGA_WMS` vs `COMPRA_DIRECTA`), `id_ubicacion`, `id_movimiento_kardex` y `numero_documento_compra`. Soporta de manera nativa la coexistencia de repuestos oficiales de pañol central con compras directas de faena/terreno.
  2. **Máquina Transaccional Atómica y Kardex Inmutable (`mantenimientoModel.js` & `mantenimientoController.js`):** En modo `BODEGA_WMS`, validación estricta de saldo físico en `tinv_stock` (retorna `400 STOCK_INSUFICIENTE` si saldo < requerido), decremento atómico de cantidad física, e inserción inmutable en `tinv_movimiento` (`SALIDA_OT`, documento `OT-<id_ot>`). Al eliminar un insumo de bodega, reversión automática con incremento de stock físico y emisión de asiento `DEVOLUCION_OT` enlazando el ID de movimiento original reversado. En modo `COMPRA_DIRECTA`, imputación directa de costo sin alterar Kardex.
  3. **Consola Web (`MantenimientoView.vue`):** Modal de repuesto híbrido con selector superior `[ 📦 Desde Bodega WMS ]` vs `[ 📝 Compra Directa / Faena ]`, buscador reactivo con debounce conectado a `/api/inventario/productos`, ficha de stock en pañol en tiempo real y costo PMP vigente protegido, más badges de procedencia en la grilla de materiales de la OT.
  4. **App PWA Móvil (`TallerOtDetalleView.vue`):** Segmented control táctil en Tab 3 Insumos, integración directa con `QrBarcodeScannerModal` para lectura de etiquetas de repuestos QR/código de barras, buscador con autocompletado y validación de stock máximo, y registro diferenciado de insumos con badges semánticos `[📦 BODEGA WMS: SKU]` y `[📝 COMPRA LOCAL]`.
  5. **Verificación Empírica Automatizada (`scripts/test_hibrido_backend_dev.cjs`):** Suite completa validada contra DEV con 100% de éxito en control de saldo insuficiente, consumo de bodega con rebaja de stock y asiento Kardex, imputación de compra directa externa, detalle enriquecido de OT y reversión/devolución limpia de existencias.

## [PWA GSP] - Versión 1.0.53 (Backend `reportDiarioController.js`)
- **Ambiente:** `prod` & `dev`
- **Fecha de Despliegue:** 2026-10-20 22:35:00 (-03:00)
- **Ruta de Despliegue Dev:** `/var/www/html/pwa-gsp-dev` & `/home/nodeadmin/proyectos/lean-services-gsp`
- **Ruta de Despliegue Prod:** `/var/www/html/pwa-gsp-prod` & `/home/nodeadmin/proyectos/lean-services-gsp-prod`
- **Requerimientos Asociados:** `REQ-1060` (`SPEC-088`, `CASO-20261020-01`)
- **Especificación Técnica:** PWA GSP v1.0.53: Máquina de Estados Canónica y Resolución Determinista de Jornada Activa E2E en Report Diario de Izaje (`ReportDiarioIzaje.vue`, `Surveys.vue` y `reportDiarioController.js`):
  1. **Función Canónica Única `resolverJornadaActiva` en Backend (`reportDiarioController.js`):** Unificación de la resolución de equipo y jornada abierta en los 4 endpoints del ciclo (`getReportContexto`, `getReportsPendientesUsuario`, `guardarInicioJornada` y `guardarReportDiario`) con validación estricta de pertenencia del equipo a las grúas de la OT (`tpry_rel_equipo` / `lineas_servicio`), autocorrigiendo la desalineación entre el equipo del viaje de traslado (`tequ_log_desplazamiento`) y la grúa asignada a la OT (`id_equipo_seleccionado`, `equipo_corregido: true`).
  2. **Ignorado Determinista de Huérfanos Confirmados y Zona Horaria Local (`America/Santiago`):** Los registros en `JORNADA_EN_CURSO` de fechas anteriores para los cuales ya existe un reporte cerrado en la misma OT, equipo y fecha son ignorados automáticamente, erradicando el reciclaje infinito de registros huérfanos en `guardarInicioJornada` y bloqueando con `409 JORNADA_ANTERIOR_ABIERTA` la sobreescritura silenciosa de jornadas legítimamente no cerradas.
  3. **Adopción de Jornada Abierta en Cierre y Cero Fallbacks Silenciosos:** En `guardarReportDiario`, si el payload llega sin `id_reporte_avance`, se busca y adopta mediante `UPDATE` la jornada abierta de hoy antes de insertar, impidiendo duplicados y nuevos huérfanos. Se eliminan por completo los fallbacks silenciosos (`|| 1`, `|| 55`, `SELECT ... FROM tequ_equipo ORDER BY id_equipo ASC LIMIT 1` y patentes hardcodeadas).
  4. **Sincronización Canónica y Respaldo Local en PWA (`ReportDiarioIzaje.vue` y `Surveys.vue`):** Navegación con `id_reporte_avance` desde `Surveys.vue`, adopción obligatoria de `d.id_equipo_seleccionado` y `router.replace` en `ReportDiarioIzaje.vue`, respaldo local `gsp_jornada_activa_<id_proyecto>` en `localStorage`, bloqueo del paso a Momento 2 sin `id_reporte_avance` confirmado por servidor, y tarjeta de reintento explícita ante error de red al cargar contexto.
  5. **Hard Gate QA E2E (`scripts/qa_e2e_jornada_req1060.cjs`):** Suite automatizada de 14 casos de prueba E2E (`TC-01` a `TC-14`) ejecutada contra DEV con resultado **14/14 PASA (100%)** previo a la promoción a Producción.

## [Portal Web GSP] - Versión 1.0.151 & [PWA GSP] - Versión 1.0.52
- **Ambiente:** `prod` & `dev`
- **Fecha de Despliegue:** 2026-10-20 21:30:00 (-03:00)
- **Ruta de Despliegue Dev:** `/var/www/html/lg-gsp-dev` & `/var/www/html/pwa-gsp-dev`
- **Ruta de Despliegue Prod:** `/var/www/html/lg-gsp-prod` & `/var/www/html/pwa-gsp-prod`
- **Requerimientos Asociados:** `REQ-1059` (`SPEC-087`)
- **Especificación Técnica:** Portal Web GSP v1.0.151 & PWA GSP v1.0.52: Requerimientos Internos, Aprobador Móvil de Gerencia con Links a Cotización/OT, Módulo de Compras Multi-Empresa, Filtro Transversal de Usuarios Activos y Homologación Integral en Producción:
  1. **Requerimientos Internos (`INT-YYMM-XXX`):** Ingreso directo al Kanban de Operaciones (Columna 3) desde `ModalRequerimientoInterno.vue` con campo abierto para detalle de movimiento ("Otro") y ruta de origen/destino en texto libre. Distinción visual ámbar en `Torre.vue`, `ViajeConductor.vue` y `Surveys.vue`.
  2. **Aprobación Gerencial Complementaria al Confirmar Asignación OT:** Disparo automático al confirmar la asignación de recursos (`Confirmar Asignación OT ➔ Preparación de Salida`), enviando Web Token de 1 solo uso a Gerencia con enlaces directos a la Cotización y a la OT asignada (`APROBADO`, `APROBADO_CON_OBS`, `RECHAZADO`).
  3. **Módulo de Compras Multi-Empresa (`ComprasOcView.vue`):** Solicitudes de pedido (`SP-YYMM-XXXX`), emisión de Órdenes de Compra por las 4 Razones Sociales (`OC-GSP`, `OC-RYL`, `OC-BMQ`, `OC-LDS`), visación móvil de Gerencia e imputación a ITS / Laudus ERP.
  4. **Filtro Transversal de Usuarios Activos:** Bloqueo de selección y asignación de usuarios inactivos (`activo = false`) en todos los selectores operativos y endpoints de asignación.
  5. **Homologación Integral en Producción (`sch_leangsp_prod`):** Sincronización completa de DDL (126 tablas, 0 diferencias de columnas y secuencias), catálogos maestros (bodegas, ubicaciones, 2.854 productos, 286 acreditaciones de personal, roles y templates de taller) y despliegue certificado en DEV y PROD.

## [Portal Web GSP] - Versión 1.0.150
- **Ambiente:** `prod` & `dev`
- **Fecha de Despliegue:** 2026-10-19 12:35:00 (-03:00)
- **Ruta de Despliegue Dev:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Ruta de Despliegue Prod:** `/var/www/html/lg-gsp-prod` (URL: `https://servidor.leanglobal.cl/lg-gsp-prod/`)
- **Requerimientos Asociados:** `REQ-1058` (`SPEC-066 Master`)
- **Especificación Técnica:** Portal Web GSP v1.0.150: Soporte Mono-Equipo y Pareo Resiliente de Patentes en Cálculo de Ingresos y Mano de Obra en ITS Transición (`ItsTransicionView.vue`):
  1. **Asociación Determinista Mono-Equipo:** Cuando el servicio tiene 1 solo equipo asignado (como en la Cotización 11308 de Tracto Camión), el total de horas reportadas de todas las jornadas registradas se multiplica directamente por la tarifa horaria del equipo (`valor_hora`), garantizando que no se pierdan los ingresos facturables si la celda de patente en las jornadas quedó en blanco o con diferencias tipográficas.
  2. **Pareo Resiliente y Normalizado para Multi-Equipo:** Para servicios con más de una máquina, se normalizan las patentes (removiendo espacios, guiones y caracteres no alfanuméricos) y se implementa una tarifa fallback (primer equipo con tarifa > 0) para jornadas sin patente explícita.
  3. **Homologación en Costo de Operador y Generador Oficial de PDF:** Se replica la misma resiliencia en el cómputo de mano de obra (`manoObraCalculada`) y en la exportación de documentos oficiales en PDF (`generarHtmlDocumentoOficial`), asegurando coherencia al 100% entre pantalla, balance de utilidad y PDF descargable.
  4. **Gobernanza y Hard Gate:** Elevación SemVer a Web `v1.0.150` en `package.json`, registro en `Gestión/tareas.md` (`REQ-1058`), sincronización en PostgreSQL (`sch_leangsp` y `sch_leangsp_prod`), y despliegue certificado en DEV y PROD.

## [Portal Web GSP] - Versión 1.0.149
- **Ambiente:** `prod` & `dev`
- **Fecha de Despliegue:** 2026-10-18 14:55:00 (-03:00)
- **Ruta de Despliegue Dev:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Ruta de Despliegue Prod:** `/var/www/html/lg-gsp-prod` (URL: `https://servidor.leanglobal.cl/lg-gsp-prod/`)
- **Requerimientos Asociados:** `REQ-1057` (`SPEC-086 Rev. 2`)
- **Especificación Técnica:** Portal Web GSP v1.0.149: Reestructuración Canónica del Expediente E2E de Procesos y OTs en Gestor Documental (`Documentos.vue`):
  1. **Alineación con el Ciclo Real de Izaje Industrial (5 Etapas Canónicas):** Normalización de la estructura documental en 5 fases operativas deterministas: (1) Comercial & Preventa (cotizaciones y visitas a terreno), (2) Asignación de Recursos & Orden de Trabajo (OTs formales con asignación de grúa y tripulación), (3) Logística, Despacho y Acreditaciones (hojas de ruta, odómetros, y acreditaciones técnicas de flota y laborales de personas), (4) Operación en Faena (reportes diarios de izaje firmados en terreno y respaldos físicos escaneados), y (5) Cierre Técnico, Liquidación & Facturación (informes ITS, carátulas de EDP y facturas DTE).
  2. **Condicionalidad Estricta de Arriendo de Plataformas (Etapa 6):** Desacoplamiento conceptual entre Izaje y Arriendo puro de maquinaria. La etapa `6. Arriendo de Plataformas & Contratos Especiales` (Contratos de arriendo FES y Actas 360° de Entrega y Retiro) queda estrictamente oculta para proyectos de izaje, mostrándose únicamente si la OT registra efectivamente arriendo de plataformas o maquinaria sin operador.
  3. **Jerarquía Limpia en Lista de Clientes (Nivel 1):** Presentación minimalista y sin sobrecarga de cómputo en el primer nivel del árbol (`X procesos` por cliente) sin forzar conteo errático ni apertura prematura de documentos antes del clic del usuario.
  4. **Contadores Dinámicos de Etapas:** Sustitución de etiquetas fijas de "7 Etapas" por indicador adaptativo `X de Y Etapas Activas` (donde Y es 5 para izaje regular o 6 cuando se activan contratos/actas de plataformas).
  5. **Gobernanza y Hard Gate:** Elevación SemVer a Web `v1.0.149` en `package.json`, registro en `Gestión/tareas.md` (`REQ-1057`), sincronización de catálogo en PostgreSQL (`sch_leangsp` y `sch_leangsp_prod`), compilación limpia Vite (`build:dev` y `build:prod`) y despliegue certificado con HTTP 200 OK en DEV y PROD.

## [Portal Web GSP] - Versión 1.0.148 & [PWA GSP] - Versión 1.0.51
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-10-17 18:50:00 (-03:00)
- **Rutas de Despliegue:** `/var/www/html/lg-gsp-dev` y `/var/www/html/pwa-gsp-dev`
- **Requerimientos Asociados:** `REQ-1056` (`SPEC-085`)
- **Especificación Técnica:** Portal Web GSP v1.0.148 & PWA GSP v1.0.51: Integración Multicanal del Centro de Documentación y Manuales Oficiales del Ecosistema GSP:
  1. **Matriz Oficial de Marcadores en Documentación Web (`manual_operador_terreno_gsp.html`):** Actualización de la matriz canónica con las 5 columnas estándar (`reg-horom equipo`, `rego odo equipo`, `reg odo superestructura`, `reg combustible equipo`, `reg combuslible superestructura`) para los 6 hitos de viaje y report diario con reglas de obligatoriedad, standby y balance de patio.
  2. **Visor Responsivo Embebido en Web CRM (`DocumentacionView.vue` y `router/index.js`):** Nueva ruta `/documentacion` con visor iframe integrado, selector rápido de documentos y botón de apertura externa maximizada.
  3. **Acceso Canónico en Barra Lateral (`Sidebar.vue`):** Incorporación del ítem de primer nivel `Centro de Documentación` con ícono `BookOpen` de Lucide.
  4. **Accesos Directos en PWA Móvil del Operador (`App.vue`):** Botón táctil en barra superior y sección de "Documentación Oficial" en tarjeta de Mi Perfil para acceder de inmediato al Manual del Operador en Terreno y Manual de Plataformas 360°.
  5. **Asistencia Contextual en Hoja de Ruta (`ViajeConductor.vue`):** Enlace dinámico `[ 📖 ¿Dudas con los marcadores? Ver Matriz Oficial ]` en bloques de registro de Salida y Llegada.
  6. **Despliegue Certificado de 15 Manuales (`deploy_docs.cjs`):** Sincronización completa de los 15 manuales y guías interactivas en el servidor DEV con HTTP 200 OK.

## [Portal Web GSP] - Versión 1.0.147
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-10-16 17:15:00 (-03:00)
- **Ruta de Despliegue Web Dev:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Requerimientos Asociados:** `REQ-1054` (`SPEC-083`)
- **Especificación Técnica:** Portal Web GSP v1.0.147: Normalización Global de Almacenamiento (LG-Storage Standard), Saneamiento de Base de Datos DEV/PROD, Regla Canónica de Gobernanza y Doble Indexación en Biblioteca Documental (`Documentos.vue`):
  1. **Saneamiento Absoluto de Esquemas SQL (`actaPlataformaModel.js` y `actaPlataformaController.js`):** Eliminación total del prefijo hardcodeado `sch_leangsp.`, delegando la resolución de tablas exclusivamente al `search_path` que inyecta `postgresPool.js` para garantizar paridad y prevenir contaminación cruzada o fallos 500 al migrar a Producción (`sch_leangsp_prod`).
  2. **Normalización de Módulos de Almacenamiento:** Normalización canónica de `relDir` a `buildStoragePath('GSP', 'actas')` sin anidar IDs de proyecto dentro del nombre de módulo.
  3. **Regla Canónica Permanente de Gobernanza (`.agents/rules/storage_and_database_governance.md`):** Establecimiento formal de los 3 candados duros: Prohibición de esquemas hardcodeados en SQL, catálogo cerrado de módulos en `buildStoragePath`, y contrato de doble indexación en la biblioteca.
  4. **Doble Indexación en Biblioteca Documental (`Documentos.vue`):** Enriquecimiento de la Dimensión Flota & Equipos (`dim-equipos`) para que cada máquina liste sus certificados, actas 360° (Entrega y Retiro) y contratos de arriendo; integración de actas relacionales (`tope_acta_plataforma`) en la Dimensión Procesos OTs (`dim-procesos`); y carga reactiva de reports diarios (`reportsProyectosCache`).
  5. **Verificación Empírica:** Despliegue en DEV verificado empíricamente con HTTP 200 OK en `https://servidor.leanglobal.cl/lg-gsp-dev/` y en `https://servidor.leanglobal.cl/lg-gsp-dev/api/operaciones/acta-plataforma`.

## [Portal Web GSP] - Versión 1.0.146
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-10-16 14:35:00 (-03:00)
- **Ruta de Despliegue Web Dev:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Requerimientos Asociados:** `REQ-1052` (`SPEC-082`)
- **Especificación Técnica:** Portal Web GSP v1.0.146: Perspectiva Web de Plataformas, Contrato Legal en 3 Páginas a 10px, Visibilidad Transversal del Estado Contractual, Historial de Versiones, Bloque B de Actas 360° en CRM e Indexación en Biblioteca Documental:
  1. **Contrato Legal en 3 Páginas a 10px (`proyectoModel.js`):** Diagramación natural a 3 carillas con tipografía exacta a 10px legible en smartphones sin reducción forzada (`smart-shrinking` neutralizado). Pág 1: Cláusulas 1 a 6; Pág 2: Cláusulas 7 a 14 y Comparecencia; Pág 3: Anexo y Firmas.
  2. **Visibilidad y Semáforo Contractual Transversal (`GestorOportunidades.vue`):** Badge interactivo de estado de contrato en el Cockpit Header y botón permanente `[ 📜 Contrato & Actas 360° ]` en la barra superior transversal (`SUBTABS BAR`) accesible en Preventa y Operaciones.
  3. **Historial de Versiones del Contrato (`GestorOportunidades.vue`):** Visualizador de versiones (v1, v2...) con folio, semáforo de estado (FIRMADO DIGITAL FES / PENDIENTE / BORRADOR), receptor/firmante y enlace directo al PDF oficial.
  4. **Bloque B: Actas 360° de Terreno (`GestorOportunidades.vue`):** Integración de módulo de Actas de Entrega y Retiro dentro del tab de Contratos con horómetros, combustible, checklist, firmas, fotos y enlaces de descarga.
  5. **Indexación en Biblioteca Documental (`Documentos.vue`):** Registro dimensional automático de contratos (con sus versiones) y de Actas 360° de Plataformas (Entrega y Retiro) en el árbol por Proyecto y en el buscador global.

## [Portal Web GSP] - Versión 1.0.145
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-10-16 11:55:00 (-03:00)
- **Ruta de Despliegue Web Dev:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Requerimientos Asociados:** `REQ-1051` (`SPEC-081 Sección 6`)
- **Especificación Técnica:** Portal Web GSP v1.0.145: Homologación del Modelo Canónico de Actas en Hoja de Ruta (`ViajeConductor.vue`), Desbloqueo Dinámico del Candado SPEC-081 y Reconocimiento de Estados PostgreSQL (`RECIBIDA_CONFORME` y `CERRADA_FINAL`):
  1. **Alineación con Contrato de Datos de la API (`consultarEstadoActaBsm`):** Corrección en el desempaquetado del payload de `/operaciones/acta-plataforma/proyecto/:id_proyecto` leyendo directamente el objeto `resp.acta`.
  2. **Reconocimiento de Estados de Sellado:** Mapeo estricto contra los estados canónicos de base de datos (`sch_leangsp.tope_acta_plataforma`), validando `retiro_sellado = true` ante `RECIBIDA_CONFORME`, `CERRADA_FINAL` o existencia de PDF final firmado (`id_file_pdf_final`), liberando inmediatamente el candado y habilitando el botón de inicio de retorno a patio.

## [Portal Web GSP] - Versión 1.0.144
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-10-16 11:45:00 (-03:00)
- **Ruta de Despliegue Web Dev:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Requerimientos Asociados:** `REQ-1051` (`SPEC-081 Sección 6`)
- **Especificación Técnica:** Portal Web GSP v1.0.144: Corrección de Excepción No Controlada en Hoja de Ruta de Retorno (`ViajeConductor.vue`), Declaración e Inicialización Reactiva de Candado BSM y Sincronización Automática de Actas:
  1. **Prevención de `TypeError` en Renderizado:** Sustitución de accesos directos por encadenamiento opcional (`!actaBsm?.retiro_sellado`) en la alerta del candado y en la directiva `:disabled` del botón de inicio de retorno a patio.
  2. **Inicialización Reactiva de `actaBsm`:** Declaración explícita del objeto reactivo `actaBsm` (`ref({ entrega_sellada: false, retiro_sellado: false })`) en `<script setup>`, evitando fallos fatales en tiempo de ejecución de Vue 3 compilado para producción.
  3. **Consulta Asíncrona de Estado de Actas (`consultarEstadoActaBsm`):** Implementación de consulta automática al endpoint `/operaciones/acta-plataforma/proyecto/:id_proyecto` durante el ciclo de vida `onMounted` para proyectos con servicios de plataformas, garantizando que el candado de seguridad SPEC-081 se evalúe con el estado real del acta en servidor.

## [PWA GSP] - Versión 1.0.50
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-10-16 11:10:00 (-03:00)
- **Ruta de Despliegue PWA Dev:** `/var/www/html/pwa-gsp-dev` (URL: `https://servidor.leanglobal.cl/pwa-gsp-dev/`)
- **Requerimientos Asociados:** `REQ-1051` (`SPEC-081 Sección 6`)
- **Especificación Técnica:** PWA GSP v1.0.50: Minimalismo Operativo, Desaparición Automática de Actas Concluidas y Coherencia de Viaje de Retorno en Bloque A:
  1. **Desaparición Automática de Tarjeta BSM (`Surveys.vue`):** Se implementó `actasPlataformaConcluidas = entregaSellada && retiroSellado`. Al estar ambas actas concluidas en el servidor, el módulo de actas desaparece completamente de la pantalla principal de la PWA, manteniendo la consola de operaciones limpia de documentos finalizados.
  2. **Unificación de Trayectos en Bloque A (`Surveys.vue`):** Se suprimió definitivamente el botón redundante de viaje dentro de la tarjeta de actas. El viaje de retorno a patio (`tipo_trayecto = 'RETORNO'`) se inicializa automáticamente y se renderiza en la tarjeta superior de Desplazamiento & Traslado (`viajeActivo`), con destino "Base / Patio GSP" y botón de acción coherente `Iniciar Viaje de Retorno a Patio (Hoja de Ruta) ➔`.

## [PWA GSP] - Versión 1.0.49
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-10-16 10:35:00 (-03:00)
- **Ruta de Despliegue PWA Dev:** `/var/www/html/pwa-gsp-dev` (URL: `https://servidor.leanglobal.cl/pwa-gsp-dev/`)
- **Requerimientos Asociados:** `REQ-1050` (`SPEC-081 Sección 5`)
- **Especificación Técnica:** PWA GSP v1.0.49: Visibilidad Condicional de Módulo BSM por Asignación, Higiene Visual en Galería de Fotos y Corrección Tipográfica de Labels en Horómetros:
  1. **Visibilidad Condicional de Tarjeta BSM (`Surveys.vue`):** Se incorporó `v-if="tienePlataformaAsignada"`. El módulo de Plataformas 360° solo se renderiza si el operador o chofer cuenta con una OT de plataformas asignada (`id_proyecto` con equipo tipo plataforma o acta previa), suprimiéndose completamente para operadores de grúas o faenas sin arriendo de maquinaria.
  2. **Higiene de UX en Galería de Fotos (`Surveys.vue`):** Eliminación del botón verde superior redundante `[+ Agregar Foto Adicional]` tanto en Entrega como en Retiro, concentrando la experiencia de carga exclusivamente en los 6 slots base y en la tarjeta dinámica inferior al pie de las miniaturas.
  3. **Corrección de Sobreposición en Horómetros (`Surveys.vue`):** Supresión de placeholders redundantes en `horometro_in` y `horometro_out`, evitando el choque visual con la etiqueta flotante de reposo en Vuetify 3, e incorporación de `persistent-placeholder` en `numero_contrato`.

## [PWA GSP] - Versión 1.0.48
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-10-16 10:15:00 (-03:00)
- **Ruta de Despliegue PWA Dev:** `/var/www/html/pwa-gsp-dev` (URL: `https://servidor.leanglobal.cl/pwa-gsp-dev/`)
- **Requerimientos Asociados:** `REQ-1049` (`SPEC-081`)
- **Especificación Técnica:** PWA GSP v1.0.48: Unificación UX de Viajes de Traslado, Ocultamiento Automático de Tarjeta de Desplazamiento al Arribar a Faena y Sincronización Reactiva de Contadores Operativos:
  1. **Ocultamiento de Tarjeta Superior al Completar Arribo (`Surveys.vue`):** Se implementó el computed `tieneViajeEnCurso` que valida estrictamente estados `ASIGNADO` y `EN_RUTA`. Al registrar el chofer la llegada a obra (`ARRIBADO`), la tarjeta de *Desplazamiento & Traslado* desaparece automáticamente de la pantalla principal, dejando despejada la interfaz para las operaciones en faena (Acta de Entrega 360° y Reports Diarios).
  2. **Actualización Reactiva del Contador de Cabecera (`Surveys.vue`):** El badge superior de *Viajes* pasa inmediatamente al estado verde `Al Día` una vez arribado el camión en lugar de permanecer en `Asignado`.
  3. **Eliminación de Acción Duplicada en Bloque BSM (`Surveys.vue`):** Supresión definitiva del botón de viaje redundante dentro de la tarjeta de arriendo de plataformas, centralizando el ciclo de actas 360° y habilitando en verde `1. Acta Entrega 360° ➔` en forma determinista.

## [PWA GSP] - Versión 1.0.47 & [Portal Web GSP] - Versión 1.0.143
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-10-15 18:25:00 (-03:00)
- **Ruta de Despliegue PWA Dev:** `/var/www/html/pwa-gsp-dev` (URL: `https://servidor.leanglobal.cl/pwa-gsp-dev/`)
- **Ruta de Despliegue Web Dev:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Requerimientos Asociados:** `REQ-1048` (`SPEC-081`)
- **Especificación Técnica:** PWA GSP v1.0.47 & Portal Web GSP v1.0.143: Persistencia Relacional en PostgreSQL (`tope_acta_plataforma`), Generador Oficial de PDF A4 Puppeteer (`actaPlataformaPdfService.js`), Checklist de 19 Ítems 100% Visible, Galería 360° con 6 Slots Base + Fotos Dinámicas Ilimitadas y Tarjeta de Descarga en Torre de Control:
  1. **Persistencia Relacional y Servicio PDF en Backend (`sch_leangsp.tope_acta_plataforma`):** Creación de tabla oficial con FKs, índices y constraints en PostgreSQL. Microservicio `actaPlataformaPdfService.js` con Puppeteer para compilar PDF A4 oficial con logos dinámicos (Bestmaq, Royal Rental, GSP, Logística del Sur), matriz de 19 ítems con badges `[SI] [NO] [NA]`, galería de evidencias, firmas y registro en `tfmg_file`.
  2. **Checklist 360° de 19 Ítems sin Scroll Forzado (`Surveys.vue`):** Desbloqueo de contenedor CSS que limitaba la visualización a 5 ítems (`overflow-hidden` y `max-height: 230px`), garantizando la visibilidad completa de los 19 ítems del acta oficial.
  3. **Registro Fotográfico 360° con 6 Vistas Base + Extras Dinámicos (`Surveys.vue`):** Reemplazo de las 4 fotos genéricas por 6 slots obligatorios (`Frontal`, `Posterior`, `Lateral Izquierdo`, `Lateral Derecho`, `Mandos / Canastillo`, `Horómetro / Placa`) más botón dinámico `+ Agregar Foto Adicional` sin límite de capturas.
  4. **Emisión Directa y Enlaces a PDF Oficial (`Surveys.vue` y `GestorOportunidades.vue`):** Rediseño de botones a `💾 Emitir y Guardar Acta de Entrega 360°` y `💾 Emitir y Guardar Acta de Retiro 360°`, despacho al backend, hidratación automática en recarga y botones de acceso directo `📄 Ver Acta Oficial (PDF)` tanto en la PWA como en el Portal Web de Torre de Control (Sub-tab 6 Reports).

## [PWA GSP] - Versión 1.0.46 & [Portal Web GSP] - Versión 1.0.142
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-10-15 16:30:00 (-03:00)
- **Ruta de Despliegue PWA Dev:** `/var/www/html/pwa-gsp-dev` (URL: `https://servidor.leanglobal.cl/pwa-gsp-dev/`)
- **Ruta de Despliegue Web Dev:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Requerimientos Asociados:** `REQ-1047` (`SPEC-081`)
- **Especificación Técnica:** PWA GSP v1.0.46 & Portal Web GSP v1.0.142: Creación y Sincronización Automática del Viaje de Traslado de Camión de Apoyo, Candado Operacional Estricto sobre el Acta de Entrega 360° hasta Completar el Viaje de Ida, y Adaptación Limpia del Registro de Viaje Nativo (`ViajeConductor.vue`) para Traslado de Plataformas:
  1. **Sincronización Automática de Viajes en Asignación de OT (`GestorOportunidades.vue`):** Al confirmar la asignación de recursos (`confirmarAsignacionOT` / `finalizarPreparacionSalida`), se invoca automáticamente `POST /operaciones/viaje/asignar` para cada equipo o camión de apoyo con chofer asignado en `ejecucion_v1.equipos_extra`, creando el registro en `tlog_desplazamiento` sin requerir pasos manuales adicionales. Asimismo, `getOperadorAsignadoAEquipo()` retorna `null` para líneas de Plataformas sin heredar el `operador_id` general.
  2. **Detección del Viaje del Proyecto Activo y Creación Automática Resiliente en PWA (`Surveys.vue`):** `cargarDatosRealesPlataformaBsm()` se ejecuta automáticamente en `onMounted`, consulta `/tequ-equipos` (resolviendo `PAD-22` / `JLG 450 AJ` y `DXGG.17-7` / `VOLVO FH`), prioriza la OT más reciente (`BMQ-2610-4851-001`, ID `111`), y obtiene/auto-provisiona el viaje de traslado del proyecto (`GET /viajes/proyecto/:id` + fallback `POST /operaciones/viaje/asignar`), superando la duplicidad de IDs de `lguser` en DEV (`id_user = 53` vs `59`).
  3. **Candado Estricto Pre-Entrega y Secuencia Operacional Obligatoria (`Surveys.vue`):** El botón y el formulario del **Paso 2 (Acta de Entrega 360°)** permanecen estrictamente bloqueados (`:disabled="!viajeIdaPlataformaCompletado"`) mientras el **Paso 1 (Viaje de Traslado de Ida en Camión `DXGG.17-7`)** no haya registrado su **Llegada a Faena (`ARRIBADO`)**. Una vez sellada el Acta de Entrega 360°, se habilita el **Paso 3 (Acta de Retiro 360°)**, y tras sellar el Acta de Retiro se habilita el **Paso 4 (Viaje de Retorno en Camión)**.
  4. **Adaptación Limpia de `ViajeConductor.vue` para Camión de Traslado de Plataforma:** Eliminación de la barra superior duplicada de formularios; detección automática de `esServicioPlataformaBsm` para omitir la exigencia de `Horómetro Grúa (Superestructura)` y no disparar el modal de Reporte Diario de Izaje al arribar a faena, mostrando en su lugar el botón directo `PASO 2: COMPLETAR ACTA DE ENTREGA 360° DE PLATAFORMA (PWA) ➔`.

## [PWA GSP] - Versión 1.0.45 & [Portal Web GSP] - Versión 1.0.141
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-10-15 15:40:00 (-03:00)
- **Ruta de Despliegue PWA Dev:** `/var/www/html/pwa-gsp-dev` (URL: `https://servidor.leanglobal.cl/pwa-gsp-dev/`)
- **Ruta de Despliegue Web Dev:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Requerimientos Asociados:** `REQ-1047` (`SPEC-081`)
- **Especificación Técnica:** PWA GSP v1.0.45 & Portal Web GSP v1.0.141: Corrección Integral de Estructurador (`Valor Fijo` sin pedir unidades), Visor de Contrato Firmado FES + Biblioteca Documental, Asignación de Plataformas sin Operador, Reutilización del Registro de Viaje Nativo (`/viaje/:token`), Cabecera de Acta 360° con Datos Reales (solo `N° Contrato` manual) y Modal 100% Opaco en PWA:
  1. **Estructurador (`Valor Fijo` Suma Alzada sin pedir cantidad):** En `GestorOportunidades.vue`, cuando la unidad de cobro es `Valor Fijo`, se oculta el campo `Cantidad` (mostrando `Suma Alzada (Valor Fijo)`), fijando `cantidad = 1` y `Subtotal = Valor Unitario`.
  2. **Contrato de Arrendamiento Firmado FES y Biblioteca Documental (`GestorOportunidades.vue` y `Documentos.vue`):** Hidratación y preservación de `json_field.contrato_arriendo` al cargar y guardar la OT; botón directo `📄 Ver Contrato Firmado (PDF)` y refresco automático al abrir la pestaña `CONTRATO`; e incorporación de `1B. Contrato de Arrendamiento de Maquinaria (Firmado FES o Emitido)` en la Biblioteca Documental (`4. Dimensión Clientes & Procesos Comerciales OTs`).
  3. **Asignación de Recursos OT — Plataformas sin Operador (`GestorOportunidades.vue`):** Las líneas de servicio correspondientes a Plataformas (`ALZA HOMBRE` / `PLATAFORMA` / `MANLIFT` / `TIJERA` / `ARTICULADA`) se arriendan sin operador, ocultando el selector de operador y excluyéndolas de la exigencia de tripulación.
  4. **Reutilización Exclusiva del Registro de Viaje Existente (`Surveys.vue` y `ViajeConductor.vue`):** Eliminación total de formularios paralelos inventados (`Paso 1A` / `Paso 2B`) en `Surveys.vue`, vinculando el botón directamente al Registro de Viaje existente (`abrirViajeNativo(viajeActivo.token_viaje)`).
  5. **Cabecera del Acta 360° con Datos Reales y Modal 100% Opaco (`Surveys.vue` y `ViajeConductor.vue`):** Eliminación de todos los textos placeholder ficticios; carga automática de `Arrendatario / Cliente`, `RUT`, `Obra / Dirección`, `Equipo / Modelo` y `Patente / Código` en modo solo lectura desde la OT real, dejando únicamente `N° Contrato` como campo de ingreso manual, y aplicación de estilos sólidos opacos (`#0b1120 !important; opacity: 1 !important;`) en Vuetify 3.

## [PWA GSP] - Versión 1.0.44 & [Portal Web GSP] - Versión 1.0.140
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-10-15 14:35:00 (-03:00)
- **Ruta de Despliegue PWA Dev:** `/var/www/html/pwa-gsp-dev` (URL: `https://servidor.leanglobal.cl/pwa-gsp-dev/`)
- **Ruta de Despliegue Web Dev:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Requerimientos Asociados:** `REQ-1047` (`SPEC-081`)
- **Especificación Técnica:** PWA GSP v1.0.44 & Portal Web GSP v1.0.140: Registro de Entrega de Plataformas BSM 360°, Retorno Asíncrono y Candado Obligatorio de Acta de Recuperación 360° (`Surveys.vue` y `ViajeConductor.vue`):
  1. **Flujo de Viaje de Ida y Acta de Entrega 360° (`Surveys.vue` y `ViajeConductor.vue`):**
     - Al concluir el viaje de traslado de ida (`ARRIBADO_FAENA`), el chofer levanta el **Acta de Entrega de Plataforma 360°** con lectura de `HOROM. IN`, nivel de combustible/batería (`0` a `4/4`), evaluación de los **19 ítems oficiales BSM / Royal Rental** en columna `ENTREGA` (`SI`, `NO`, `NA`), **4 fotografías 360° obligatorias** (`Frontal`, `Posterior`, `Lateral Izquierdo`, `Lateral Derecho / Canastillo`) y **Firma Manual en Canvas del Cliente** con **Nombre, RUT y Cargo** (`Recibido por`).
  2. **Candado Obligatorio Previo al Viaje de Retorno Asíncrono (`Surveys.vue` y `ViajeConductor.vue`):**
     - En el retiro de la plataforma, la activación del **Viaje de Retorno (`Iniciar Retorno / Salida de Faena`)** permanece bloqueada hasta completar y sellar el **Acta de Recuperación / Retiro 360°** (`HOROM. OUT`, nivel de combustible/batería, 19 ítems en columna `RECEPCIÓN`, 4 fotografías 360° y Firma Manual del Cliente con Nombre, RUT y Cargo).

## [Portal Web GSP] - Versión 1.0.139
- **Ambiente:** `prod` & `dev`
- **Fecha de Despliegue:** 2026-10-15 07:15:00 (-03:00)
- **Ruta de Despliegue Dev:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Ruta de Despliegue Prod:** `/var/www/html/lg-gsp-prod` (URL: `https://servidor.leanglobal.cl/lg-gsp-prod/`)
- **Requerimientos Asociados:** `REQ-1046` (Spec 16 Sección 15.2)
- **Especificación Técnica:** Portal Web GSP v1.0.139: Restauración 100% Literal del Texto Legal Validado por Abogados y Formato Original del Anexo de Contrato de Arrendamiento de Maquinaria (Plataforma) en 2 Páginas:
  1. **Restauración 100% Literal e Íntegra de las 14 Cláusulas Legales (`proyectoModel.js`):**
     - Restitución palabra por palabra y coma por coma de la totalidad del texto jurídico oficial validado por los abogados (`contrato ejemplo arriendo plataformas.Pdf`), en diagramación de 1 sola columna a ancho completo y con el cuadro de comparecencia original (`ARRENDATARIO` y `ARRENDADOR`) al pie de la Página 1.
     - Compresión de espacios vacíos exclusivamente mediante CSS (`font-size: 6.85px`, `line-height: 1.16`, márgenes `7mm 9mm`) sin alterar ni resumir una sola palabra del instrumento legal.
  2. **Restauración del Formato Original Exacto del Anexo (`proyectoModel.js`):**
     - Reconstrucción fiel de la Página 2 conforme a la página 4 del documento original: barra negra `ANEXO CONTRATO DE ARRIENDAMIENTO DE MAQUINARIA (PLATAFORMA)`, cajas superiores `FECHA` y `CONTRATO NUMERO`, recuadros `ARRENDADOR` y `ARRENDATARIA` con sus 5 filas originales (`RAZON SOCIAL`, `RUT`, `DIRECCION`, `REPRESENTADA POR SR.`, `RUT`), barra negra `CONDICIONES PARTICULARES` y recuadro contenedor con `1.- INDIVIDUALIZACION DE LA MAQUINARIA`, `B.- DURACION DEL CONTRATO`, `C.- RENTA DEL ARRENDAMIENTO`, `D.- LUGAR DE USO DE LA MAQUINARIA :`, `E.- MANTENIMIENTO POR ARRENDADOR :`, `F.- OBSERVACIONES 1 :` y `FIRMA REPRESENTANTE` al pie izquierdo.
  3. **Gobernanza y Hard Gate:**
     - Elevación SemVer a `v1.0.139` en `package.json`, registro en `Gestión/tareas.md` (`REQ-1046`), sincronización en PostgreSQL (`tcfg_backlog` y `tcfg_releases`) en `sch_leangsp` y `sch_leangsp_prod`, y verificación empírica del PDF de 2 páginas en DEV y PROD con HTTP 200 OK.

## [Portal Web GSP] - Versión 1.0.138
- **Ambiente:** `prod` & `dev`
- **Fecha de Despliegue:** 2026-10-14 22:55:00 (-03:00)
- **Ruta de Despliegue Dev:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Ruta de Despliegue Prod:** `/var/www/html/lg-gsp-prod` (URL: `https://servidor.leanglobal.cl/lg-gsp-prod/`)
- **Requerimientos Asociados:** `REQ-1045` (SPEC-079)
- **Especificación Técnica:** Portal Web GSP v1.0.138: Gestión Dinámica de Parámetros Operacionales para Ciclos Preventivos (Horómetro / Odómetro / Radar):
  1. **Configuración Dinámica de Parámetros Operacionales (`MantenimientoView.vue`):**
     - Habilitación de la pestaña "PARÁMETROS OPERACIONALES" con panel de control para:
       * **Intervalo Base Horómetro Grúas (`pm_intervalo_base_horas`):** Ciclo estándar configurable (default 250 hrs).
       * **Anticipación Alerta Radar (`pm_ventana_alerta_horas`):** Ventana de advertencia previa (default 25 hrs antes) para activar semáforo amarillo (Próximo).
       * **Intervalo Odómetro Carretera (`pm_intervalo_odometro_km`):** Ciclo de rodadura para camiones y ramplas (default 10.000 km).
       * **Tarifa Mano de Obra HH (`tarifa_hh_default`):** Costo interno por hora hombre de mecánico (default $15.000 CLP).
       * **Umbral Financiero OT (`umbral_costo_ot_clp`):** Límite presupuestario para notificaciones omnicanal (default $2.000.000 CLP).
       * **Alerta Certificación Bureau Veritas / Dictuc (`cert_alerta_dias`):** Días de anticipación para advertir vencimiento de certificación técnica de izaje (default 30 días).
     - Botón `[💾 Guardar Parámetros de Taller]` con actualización reactiva inmediata del Radar de Flota sin requerir recargar la página.
  2. **Motor Backend Multi-Tenant y Alertas Dinámicas (`mantenimientoModel.js`, `mantenimientoController.js`, `mantenimientoAlertasService.js`):**
     - `getRadarFlota()` consulta dinámicamente `tmnt_parametro` para calcular umbrales de alerta (`alerta_preventiva_horas = intervalo_base - ventana_alerta`).
     - `actualizarParametro()` soporta actualización atómica en lote (`{ parametros: { ... } }`) bajo clave `id_empresa`.
     - `ejecutarAlertasMantenimiento()` sincronizado con los parámetros institucionales persistidos en base de datos.
  3. **Gobernanza y Hard Gate:**
     - Elevación SemVer a `v1.0.138` en `package.json`, registro en `Gestión/tareas.md` (`REQ-1045`), sincronización en PostgreSQL (`tcfg_backlog` y `tcfg_releases`) en `sch_leangsp` y `sch_leangsp_prod`, y despliegue certificado en DEV y PROD con HTTP 200 OK.

## [PWA GSP] - Versión 1.0.43
- **Ambiente:** `prod` & `dev`
- **Fecha de Despliegue:** 2026-10-14 22:05:00 (-03:00)
- **Ruta de Despliegue Dev:** `/var/www/html/pwa-gsp-dev` (URL: `https://servidor.leanglobal.cl/pwa-gsp-dev/`)
- **Ruta de Despliegue Prod:** `/var/www/html/pwa-gsp-prod` (URL: `https://servidor.leanglobal.cl/pwa-gsp-prod/`)
- **Requerimientos Asociados:** `REQ-1044` (Incidencia Terreno OT 16 / Soporte Robert Rodríguez)
- **Especificación Técnica:** PWA GSP v1.0.43: Resiliencia Operativa Report Diario, Hora de Inicio Rectificable en Terreno y Navegación Flexible a Momento 2:
  1. **Hora de Inicio Rectificable en Terreno (`ReportDiarioIzaje.vue`):**
     - Sustitución del texto estático de solo lectura `form.hora_inicio` por un campo interactivo `<input type="time">` con badge visual `✏️ Hora Rectificable`.
     - Permite al operador ajustar con exactitud su hora real de llegada a faena (p. ej. 08:30 hrs) al momento de cerrar la jornada vespertina, sin quedar atado a valores por defecto o discrepancias del inicio de faena.
  2. **Navegación Flexible a Momento 2 sin Bloqueo de Horómetro Base (`ReportDiarioIzaje.vue`):**
     - En `irAMomento2()`, si el horómetro de inicio no fue capturado o se desincronizó en el dispositivo, el sistema toma automáticamente el `horometro_base` del equipo seleccionado (`equipoSeleccionado.horometro_base`) en vez de bloquear al operador con advertencias de error, permitiéndole avanzar a Momento 2 y proceder a la captura del horómetro de término y firmas FES con el mandante.
  3. **Regularización Operativa Base de Datos Producción (`sch_leangsp_prod`):**
     - Eliminación de registro huérfano ID 15 y ajuste de correlativo del reporte emitido ID 17 a `dia_correlativo = 2` para la OT 16 (`GSP-2610-233-016`).
     - Vinculación canónica del equipo `DZXL.21-0` (ID 33) y del operador Robert Rodríguez (ID 49) a la OT 16 en `tpry_rel_equipo`, `tpry_rel_persona` y `tedp_reporte_avance`, dejando la OT lista para emitir el Día 3 sin anomalías.
  4. **Gobernanza y Hard Gate:**
     - Elevación SemVer a `v1.0.43` en `package.json`, registro en `Gestión/tareas.md` (`REQ-1044`), sincronización en PostgreSQL (`tcfg_backlog` y `tcfg_releases`) en `sch_leangsp` y `sch_leangsp_prod`, y despliegue certificado en DEV y PROD con HTTP 200 OK.

## [Portal Web GSP] - Versión 1.0.137
- **Ambiente:** `prod` & `dev`
- **Fecha de Despliegue:** 2026-10-14 20:55:00 (-03:00)
- **Ruta de Despliegue Dev:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Ruta de Despliegue Prod:** `/var/www/html/lg-gsp-prod` (URL: `https://servidor.leanglobal.cl/lg-gsp-prod/`)
- **Requerimientos Asociados:** `REQ-1036`, `REQ-1037`, `REQ-1038` (Spec 16 — Sección 15)
- **Especificación Técnica:** Portal Web GSP v1.0.137: Parametrización Multi-Empresa de Contrato de Plataformas, Título Explícito `(Plataforma)` y Fecha de Término Exacta (Erradicación de `"A CONVENIR"`):
  1. **Parametrización Multi-Empresa del Arrendador y del Cliente Arrendatario (`REQ-1036`):**
     - Selector interactivo en pestaña `CONTRATO` de `GestorOportunidades.vue` para elegir libremente cualquiera de las 4 razones sociales del holding (`11: Royal Rental`, `9: Grúas San Pablo`, `7: Bestmaq`, `8: Logística del Sur`) sin restricción por empresa emisora original, permitiendo arrendar plataformas bajo la empresa donde el cliente posea línea de crédito o registro de proveedor activo.
     - Resolución dinámica de logo en Base64, razón social, RUT y domicilio legal del arrendador y arrendatario en `proyectoModel.js` y `proyectosController.js`.
  2. **Título Explícito con `(Plataforma)` en UI, PDF y Notificaciones (`REQ-1037`):**
     - Actualización de encabezados en `GestorOportunidades.vue`, `FirmarContratoView.vue`, notificaciones por correo/WhatsApp (`proyectosController.js`) y PDF de 2 páginas (`proyectoModel.js`) a `CONTRATO DE ARRENDAMIENTO DE MAQUINARIA (PLATAFORMA)`, `CONDICIONES GENERALES DE ARRIENDO (PLATAFORMA)`, `ANEXO CONTRATO DE ARRENDAMIENTO (PLATAFORMA)` y `CONDICIONES PARTICULARES DE ARRIENDO DE MAQUINARIA (PLATAFORMA)`.
  3. **Fecha de Término Explícita y Erradicación de `"A CONVENIR"` (`REQ-1038`):**
     - Incorporación de selectores de `Fecha Inicio Arriendo` y `Fecha Término Exacta` en `GestorOportunidades.vue`, auto-hidratados desde las fechas y plazos (días/meses) de la cotización comercial, con validación obligatoria previa a previsualizar o despachar el contrato.
     - Erradicación definitiva del literal `'A CONVENIR'` en `proyectoModel.js` y formateo explícito `DD-MM-YYYY`, resguardando íntegramente el rigor de las 14 cláusulas contractuales.
  4. **Gobernanza y Hard Gate:**
     - Elevación SemVer a `v1.0.137` en `package.json`, registro en `Gestión/tareas.md`, sincronización en PostgreSQL (`tcfg_backlog` y `tcfg_releases`) en `sch_leangsp` y `sch_leangsp_prod`, y despliegue certificado en DEV y PROD con HTTP 200 OK.

## [Portal Web GSP] - Versión 1.0.136
- **Ambiente:** `prod` & `dev`
- **Fecha de Despliegue:** 2026-10-14 18:55:00 (-03:00)
- **Ruta de Despliegue Dev:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Ruta de Despliegue Prod:** `/var/www/html/lg-gsp-prod` (URL: `https://servidor.leanglobal.cl/lg-gsp-prod/`)
- **Requerimientos Asociados:** `REQ-1040`, `REQ-1041`, `REQ-1043` (SPEC-077 & SPEC-078)
- **Especificación Técnica:** Portal Web GSP v1.0.136: Rectificación de Operador/Rigger en Reportes Emitidos (Caso Tensacon), Tab Viático Alimentación y Apertura Detallada de Costos en Resumen Ejecutivo de ITS Final:
  1. **Rectificación de Operador y Rigger en Reportes Diarios, Asignación OT e ITS (`REQ-1043` / SPEC-077):**
     - **Rectificación Unitaria (`reportDiarioController.js`, `ModalVisorReport.vue`):** Endpoint `PUT /api/reports/:idReporte/rectificar-personal` y panel interactivo en el visor del reporte diario para corregir Operador y/o Rigger en un reporte específico con motivo de auditoría en `datos_operacion_json.historial_rectificaciones_personal`.
     - **Propagación Masiva desde OT (`reportDiarioController.js`, `GestorOportunidades.vue`):** Endpoint `POST /api/reports/proyecto/:idProyecto/propagar-personal` y opción de propagación retroactiva por rango de fechas (`Desde` / `Hasta`) al guardar la asignación de recursos de la OT.
     - **Refresco Automático en ITS (`itsController.js`):** Actualización de `id_user_operador` en jornadas existentes del ITS en estado `BORRADOR` / `RECHAZADO` al abrir la liquidación.
  2. **Tab "Viático Alimentación" en Sección 3 de Costos del ITS Final (`REQ-1040` / SPEC-078):**
     - Incorporación de la categoría `alimentacion` (`ALIMENTACION`) como primer tab de la Sección 3 de `ModalITS.vue` (10 categorías auditables), con formato idéntico al ITS de Transición (`Fecha`, `Nombre Personal`, `Concepto`, `Monto ($)` y `Declarar Sin Costo`), manteniendo intacto el tab de `Pensiones`.
  3. **Apertura Detallada en Resumen Ejecutivo de ITS Final (`REQ-1041` / SPEC-078):**
     - Desglose completo de **A. Resumen de Ingresos Totales (Venta)** y **B. Resumen de Costos Operacionales (Egresos)** con monto (`$`) y `% sobre la Venta` por cada categoría en la Sección 4 de `ModalITS.vue` y en la Sección 2 del PDF oficial (`itsPdfService.js`).
  4. **Gobernanza y Hard Gate:**
     - Elevación SemVer a `v1.0.136` en `package.json`, registro en `Gestión/tareas.md`, sincronización en PostgreSQL (`tcfg_backlog` y `tcfg_releases`) en `sch_leangsp` y `sch_leangsp_prod`, y despliegue certificado en DEV y PROD con HTTP 200 OK.

## [Portal Web GSP] - Versión 1.0.135
- **Ambiente:** `prod` & `dev`
- **Fecha de Despliegue:** 2026-10-14 15:30:00 (-03:00)
- **Ruta de Despliegue Dev:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Ruta de Despliegue Prod:** `/var/www/html/lg-gsp-prod` (URL: `https://servidor.leanglobal.cl/lg-gsp-prod/`)
- **Requerimientos Asociados:** `REQ-1042` (SPEC-076)
- **Especificación Técnica:** Portal Web GSP v1.0.135: Optimización Diagramación Contratos 2 Páginas y UI Consola Web:
  1. **Diagramación Continua y Paginación Optimizada 2 Páginas (`proyectoModel.js`):**
     - Erradicación definitiva de cortes de página rígidos y artificiales que dejaban más del 60% de espacios en blanco por carilla.
     - **Página 1:** Encabezado con logo corporativo + 14 cláusulas legales íntegras en formato de doble columna legal (`column-count: 2`) + Cuadro formal de comparecencia y firmas (FES digital Arrendatario y Arrendador).
     - **Página 2:** Anexo de Condiciones Particulares con tabla comparativa de las partes, individualización técnica de la maquinaria (Serie, Motor, Modelo, Marca, Año, Propietario), condiciones operativas (plazos, tarifas, lugar faena, mantenimiento, observaciones) y cuadro de conformidad de las partes.
  2. **Actualización de Etiquetas UI (`GestorOportunidades.vue` y `FirmarContratoView.vue`):**
     - Botón de previsualización en CRM actualizado a `[ Previsualizar (2 Págs) ]`.
     - Título de sección de maquinaria actualizado a `(Anexo Pág 2)`.
     - Encabezado de visor en pantalla de firma actualizado a `📜 Texto Íntegro del Contrato (2 Páginas)`.
  3. **Gobernanza y Hard Gate:**
     - Elevación SemVer a `v1.0.135` en `package.json`, registro en `Gestión/tareas.md` (`REQ-1042`), sincronización en base de datos PostgreSQL (`tcfg_backlog` y `tcfg_releases`) en `sch_leangsp` y `sch_leangsp_prod`, y verificación empírica de 2 páginas con HTTP 200 OK en DEV y PROD.

## [Portal Web GSP] - Versión 1.0.134
- **Ambiente:** `prod` & `dev`
- **Fecha de Despliegue:** 2026-10-14 14:55:00 (-03:00)
- **Ruta de Despliegue Dev:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Ruta de Despliegue Prod:** `/var/www/html/lg-gsp-prod` (URL: `https://servidor.leanglobal.cl/lg-gsp-prod/`)
- **Requerimientos Asociados:** `REQ-1041` (SPEC-076)
- **Especificación Técnica:** Portal Web GSP v1.0.134: Almacenamiento Canónico LG-Storage, Previsualización Resiliente Anti-Popups y Despacho Dual de Contratos:
  1. **Almacenamiento Canónico LG-Storage (`proyectoModel.js`):**
     - Integración de `buildStoragePath('GSP', 'contratos')` y `STORAGE_ROOT` (`/u05/LeanDocs/`).
     - Almacenamiento físico de los contratos en `/u05/LeanDocs/GSP/{env}/contratos/{YYYY}/{MM}/{folio}.pdf` y registro en `tfmg_file.path_doc` con la ruta relativa POSIX estándar.
     - Preservación de copia de seguridad local en `public/contratos/` para retrocompatibilidad total.
  2. **Resolución Resiliente y Fallback Multi-Directorio (`storageConfig.js` y `archivoController.js`):**
     - Incorporación de soporte y candidateDirs para contratos en DEV y PROD.
     - Detección determinista de rutas físicas tanto bajo `/u05/LeanDocs/` como en `public/contratos/`, subsanando el error 404 en `/api/archivo/ver/1467`.
  3. **Previsualización Resiliente Anti-Bloqueo de Popups (`GestorOportunidades.vue`):**
     - Apertura preventiva de pestaña previa a la llamada asíncrona de compilación (`wkhtmltopdf`), evitando el bloqueo nativo de popups en Chrome/Safari.
     - Feedback reactivo de carga en el botón `[ Previsualizar (4 Págs) ]` con spinner y estado disabled durante la generación.
  4. **Despacho Dual y WhatsApp Web Directo:**
     - Botón `[ 💬 WhatsApp Web ]` directamente interactivo con auto-despacho y sanitización telefónica E.164 (`569...`), permitiendo envío inmediato sin retrasos de cifrado E2E de WhatsApp.
  5. **Gobernanza y Hard Gate:**
     - Versión `v1.0.134` en `package.json`, registro en `Gestión/tareas.md` (`REQ-1041`), sincronización en base de datos PostgreSQL (`tcfg_backlog` y `tcfg_releases`) en `sch_leangsp` y `sch_leangsp_prod`, y certificación HTTP 200 OK en DEV y PROD.

## [Portal Web GSP] - Versión 1.0.133
- **Ambiente:** `prod` & `dev`
- **Fecha de Despliegue:** 2026-10-14 14:20:00 (-03:00)
- **Ruta de Despliegue Dev:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Ruta de Despliegue Prod:** `/var/www/html/lg-gsp-prod` (URL: `https://servidor.leanglobal.cl/lg-gsp-prod/`)
- **Requerimientos Asociados:** `REQ-1040` (SPEC-074)
- **Especificación Técnica:** Portal Web GSP v1.0.133: Estabilización Taller Enterprise: Resolución Multi-Esquema de Técnicos (42 Usuarios), Alerta Roja de Parada de Máquina en Terreno, Banner de Avisos en Bandeja de OTs y Auto-Refresco Reactivo en Consola Web:
  1. **Resolución Multi-Esquema de Técnicos (`mantenimientoModel.js`):**
     - Eliminación de prefijo hardcodeado `sch_leangsp.` en consulta `getTecnicos` y soporte multi-tenant `WHERE (u.id_empresa = $1 OR u.id_empresa IS NULL) AND u.activo = true`.
     - Carga exitosa de los 42 miembros del equipo de GSP ordenados por categoría de taller en los selectores de OTM de la PWA móvil y consola web.
  2. **Tira de Alerta Roja Superior en Consola Web (`MantenimientoView.vue`):**
     - Detección inmediata de avisos de avería en terreno pendientes. Despliegue de banner rojo prioritario si existe `PARADA_MAQUINA` con botón de acción directa `[Atender Aviso ➔]`.
  3. **Banner Informativo en Bandeja de OTs:**
     - Callout destacado sobre los filtros de OTs que notifica de avisos pendientes listos para su conversión a orden de trabajo.
  4. **Sincronización Reactiva Automática (Auto-Polling):**
     - Ejecución en segundo plano cada 30 segundos (`setInterval`) para mantener la consola sincronizada en tiempo real con lo reportado en faena desde la PWA.
  5. **Gobernanza y Hard Gate:**
     - Elevación SemVer a `v1.0.133` en `package.json`, registro en `Gestión/tareas.md` (`REQ-1040`), registro en base de datos PostgreSQL (`tcfg_backlog` y `tcfg_releases`) en `sch_leangsp` y `sch_leangsp_prod`, y certificación HTTP 200 OK en DEV y PROD.

## [PWA GSP] - Versión 1.0.42
- **Ambiente:** `prod` & `dev`
- **Fecha de Despliegue:** 2026-10-14 13:50:00 (-03:00)
- **Ruta de Despliegue Dev:** `/var/www/html/pwa-gsp-dev` (URL: `https://servidor.leanglobal.cl/pwa-gsp-dev/`)
- **Ruta de Despliegue Prod:** `/var/www/html/pwa-gsp-prod` (URL: `https://servidor.leanglobal.cl/pwa-gsp-prod/`)
- **Requerimientos Asociados:** `REQ-1038` (SPEC-073)
- **Especificación Técnica:** PWA GSP v1.0.42: Rediseño Modular Taller Móvil (Patrón Operación), Acceso Prioritario Google Workspace SSO, Eliminación de Surveys Residuales, Habilitación de Concurrencia de OTMs en Flota y Migración DDL Mantenimiento Enterprise en Producción:
  1. **Acceso Prioritario con Google Workspace SSO (`Login.vue`):**
     - Botón corporativo oficial de inicio de sesión con Google Workspace (`@arriendosanpablo.cl`) colocado en primer plano protagónico.
     - Formulario tradicional de usuario y contraseña subordinado y colapsable mediante enlace discreto para contingencias de conectividad o soporte técnico.
  2. **Rediseño Modular Canónico en 3 Bloques (`TallerHomeView.vue`):**
     - Adopción íntegra de la arquitectura visual de la pestaña Operación (`Surveys.vue`) estructurada en 3 tarjetas modulares con barra de acento superior, íconos temáticos y chips de estado:
       - *Bloque 1: APERTURA DE TRABAJOS* ➔ **Nueva Orden de Trabajo (OTM)** (Botón ancho full-width `➕ Abrir Nueva Orden de Trabajo (OTM) ➔` con modal y autocompletado reactivo de flota).
       - *Bloque 2: ALERTAS DE TERRENO* ➔ **Aviso de Avería / Falla** (Botón ancho full-width `🚨 Reportar Falla o Avería Urgente ➔` con captura fotográfica in situ).
       - *Bloque 3: TRABAJOS EN CURSO* ➔ **Bandeja de OTMs Activas** (Buscador reactivo integrado por patente, código interno o síntoma, chips de estado `Todas`, `En Proceso` y `Abiertas`, y listado directo de órdenes con botón `Atender OT ➔`).
  3. **Erradicación Total de Sección de Surveys Residuales:**
     - Eliminación definitiva del bloque `"Inspecciones Obligatorias de Grúa (Surveys)"` (Checklists 501 y 502) que generaba confusión operativa.
  4. **Habilitación de Concurrencia de OTMs en Backend (`mantenimientoModel.js`):**
     - Supresión del error bloqueante `EQUIPO_CON_OT_ACTIVA` en `crearOt`. El sistema ahora permite registrar y gestionar múltiples órdenes de trabajo activas en paralelo para una misma máquina.
  5. **Migración DDL Mantenimiento Enterprise en Producción (`sch_leangsp_prod`):**
     - Creación de tablas operativas faltantes en Producción: `tmnt_aviso`, `tmnt_hallazgo`, `tmnt_pauta_tarea`, `tmnt_ot_estado_log`, `tmnt_ot_survey` y `tmnt_parametro`.
     - Alteración de `tequ_equipo` y `tmnt_ot` con columnas operacionales (`tiene_doble_horometro`, `estado_mnt`, `prioridad`, `equipo_detenido`).
     - Sincronización masiva de horómetros y odómetros en los 110 equipos de la flota productiva.
  6. **Gobernanza y Hard Gate:**
     - Bump a `v1.0.42` en `package.json`, registro en `Gestión/tareas.md` (`REQ-1038`), sincronización en base de datos PostgreSQL (`sch_leangsp` y `sch_leangsp_prod`), compilación limpia Vite/Vue CLI (0 errores) y despliegue certificado con HTTP 200 OK en DEV y PROD.

## [Portal Web GSP] - Versión 1.0.132
- **Ambiente:** `prod` & `dev`
- **Fecha de Despliegue:** 2026-10-14 13:20:00 (-03:00)
- **Ruta de Despliegue Dev:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Ruta de Despliegue Prod:** `/var/www/html/lg-gsp-prod` (URL: `https://servidor.leanglobal.cl/lg-gsp-prod/`)
- **Requerimientos Asociados:** `REQ-1039` (TSK-COT-05 / SPEC-016)
- **Especificación Técnica:** Portal Web GSP v1.0.132: Hotfix & Estabilidad Módulo de Contrato de Arriendo: Visor Completo de Documento (4 Páginas), Despacho Omnicanal Automático (Cliente + CC Ejecutivo + WhatsApp) y Sincronización de Esquema Backend:
  1. **Visor Completo del Contrato en Portal Público Móvil (`FirmarContratoView.vue`):**
     - Despliegue visual estructurado e íntegro de las 4 páginas del contrato de arrendamiento (Págs 1 a 3 con las 14 cláusulas legales exhaustivas y tabla comparativa; Pág 4 con Anexo de Condiciones Particulares y ficha técnica de la máquina) para lectura obligatoria del cliente antes de firmar.
     - Incorporación de botón destacado `[📥 Descargar Borrador PDF]` para revisión legal externa previa.
     - Casilla de verificación de consentimiento legal obligatorio: *"He leído atentamente y acepto íntegramente las 14 cláusulas del contrato de arrendamiento y sus condiciones particulares"*.
  2. **Centro de Despacho Omnicanal Automático (`POST /api/proyectos/:id/contrato/despachar`):**
     - Sustitución de copia manual de enlace por envío automatizado y simultáneo vía Nodemailer y microservicio WhatsApp Baileys:
       - **Correo al Cliente:** Plantilla B2B formal con logo institucional del emisor, individualización de la maquinaria y botón `[ 📝 REVISAR Y FIRMAR CONTRATO DIGITAL ]`.
       - **Copia al Ejecutivo Comercial (CC):** Despacho automático a la casilla del vendedor asignado (`crm.vendedor_email` o usuario logueado).
       - **WhatsApp al Mandante:** Mensaje formal directo con enlace seguro al portal público de firma.
       - **Respaldos de Contingencia:** Botones secundarios para apertura directa de WhatsApp Web y copiado de enlace al portapapeles.
  3. **Auto-Sincronización en CRM Preventa (`GestorOportunidades.vue`):**
     - Sincronización automática de Nombre, RUT, Cargo, ✉️ Correo Electrónico y 📱 Teléfono Móvil desde el contacto seleccionado en la oportunidad comercial.
  4. **Alineación de Esquema y Módulos Backend:**
     - Corrección de columnas SQL en consultas a `tpry_proyecto` (`codi_proyecto`, `nombre_proyecto`, `tpar_empresas`).
     - Importación formal de módulos `path`, `fs`, `child_process.exec` y `archivoModel` en `proyectoModel.js` para firma FES determinista con `wkhtmltopdf`.
     - Retorno de `html_contrato` en `obtenerContratoPorToken` para alimentación reactiva del visor público.
  5. **Gobernanza y Hard Gate:**
     - Elevación SemVer a `1.0.132` en `package.json`, registro en `Gestión/tareas.md` (Tarea 20 / `REQ-1039`) e inserción en `tcfg_backlog` y `tcfg_releases` (`sch_leangsp` y `sch_leangsp_prod`).

## [Portal Web GSP] - Versión 1.0.131
- **Ambiente:** `prod` & `dev`
- **Fecha de Despliegue:** 2026-10-14 11:37:00 (-03:00)
- **Ruta de Despliegue Dev:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Ruta de Despliegue Prod:** `/var/www/html/lg-gsp-prod` (URL: `https://servidor.leanglobal.cl/lg-gsp-prod/`)
- **Requerimientos Asociados:** `REQ-1037` (TSK-COT-04 / SPEC-016)
- **Especificación Técnica:** Portal Web GSP v1.0.131: Módulo Oficial de Contrato de Arrendamiento y Formalización FES/Física en Preventa Comercial:
  1. **Sustitución de Pestaña Bitácora & Alertas por Contrato & Formalización:**
     - Eliminación de la 5ª pestaña inerte en el CRM `GestorOportunidades.vue` e integración de un panel completo para la emisión, seguimiento y formalización de contratos de arrendamiento de maquinaria (plataformas de elevación, alzahombres, grúas).
  2. **Motor Determinístico de Generación PDF de 4 Páginas (`wkhtmltopdf`):**
     - Compilación estándar en `proyectoModel.js` con las 4 páginas requeridas: Págs 1 a 3 con las 14 cláusulas legales exhaustivas y tabla comparativa de comparecencia (Holding Arrendador vs Mandante Arrendatario); Pág 4 con el Anexo de Condiciones Particulares e individualización de la maquinaria (Serie, Motor, Modelo, Marca, Año, Faena, Tarifa pactada). Cumplimiento estricto del estándar de la empresa con `xvfb-run wkhtmltopdf`.
  3. **Portal Móvil de Firma Digital FES (`FirmarContratoView.vue`):**
     - Portal público móvil responsive con Touch Canvas HTML5 para que el mandante firme con el dedo desde su celular (`/#/firmar-contrato?token=...`).
     - Token criptográfico de seguridad de un solo uso con vigencia de 72 horas, estampado de firma en PDF, registro de auditoría legal (IP, User-Agent, fecha/hora) y descarga inmediata del PDF suscrito.
  4. **Soporte de Firma Física / Manual Tradicional:**
     - Botón de descarga de PDF pre-llenado para impresión tradicional en papel y formulario de carga de documento escaneado/fotografiado con guardado en `tfmg_file`.
  5. **Gobernanza y Hard Gate:**
     - Registro formal en `sch_leangsp.tcfg_backlog` y `sch_leangsp_prod.tcfg_backlog` (`REQ-1037`), sincronización en `tcfg_releases` (`1.0.131`) y verificación HTTP 200 OK en DEV y PROD.

## [Portal Web GSP] - Versión 1.0.130
- **Ambiente:** `prod` & `dev`
- **Fecha de Despliegue:** 2026-10-13 19:58:00 (-03:00)
- **Ruta de Despliegue Dev:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Ruta de Despliegue Prod:** `/var/www/html/lg-gsp-prod` (URL: `https://servidor.leanglobal.cl/lg-gsp-prod/`)
- **Requerimientos Asociados:** `REQ-1031`, `REQ-1032`, `REQ-1033`, `REQ-1034`, `REQ-1035`, `REQ-1036`
- **Especificación Técnica:** Portal Web GSP v1.0.130: Soporte Comercial CRM: Flexibilización de Viáticos, Camión Plataforma y Cotizador PDF Paramétrico (SPEC-075):
  1. **Flexibilización de Viáticos y Alimentación en Servicios de 1 Día (REQ-1031 / TSK-SOP-01):**
     - Se eliminó el bloqueo y el forzado automático a `'NA'` en el bloque de pensiones/viáticos cuando el servicio es de 1 jornada. Los ejecutivos comerciales ahora pueden definir con total libertad si el cliente costea o no el almuerzo, desayuno, cena o traslado, reflejándose en la cotización comercial.
  2. **Incorporación de Subcategoría "Camión Plataforma" en Traslados (REQ-1032 / TSK-SOP-02):**
     - Se integró la subcategoría `CAMIÓN PLATAFORMA` (ID 905) bajo la categoría `TRASLADOS` (99). En la asignación de equipos de la línea de oportunidad, se filtran automáticamente camiones planos y ramplas de transporte para el traslado de alzahombres y plataformas articuladas.
  3. **Protección Anti-Autofill del Navegador en Formulario CRM (REQ-1033 / TSK-SOP-03):**
     - Se resolvieron los incidentes donde Chrome sobrescribía o eliminaba el teléfono y datos del contacto al buscar clientes mediante atributos `autocomplete="new-password"`, `data-lpignore="true"` y nombres de campos desambiguados.
  4. **Metadatos de Ejecutivo Comercial y Fono en PDF Oficial (REQ-1034 / TSK-COT-01):**
     - El encabezado de la cotización formal en PDF ahora incluye dinámicamente el nombre completo y teléfono directo del ejecutivo comercial responsable (`crm.vendedor_nombre` o usuario asignado en `tsec_users`), agilizando el contacto directo de los mandantes.
  5. **Parametrización y Branding Dinámico de Empresa Emisora (REQ-1035 / TSK-COT-02):**
     - Se corrigió la resolución de la empresa emisora en el backend (`proyectoModel.js`), vinculando la columna real `tpry_proyecto.id_empresa` con `tpar_empresas` y el diccionario paramétrico de emisores (Royal Rental `11`, Bestmaq `7`, Logística del Sur `8`, San Pablo `9`), desplegando el membrete, razón social, RUT y logo oficial correspondiente.
  6. **Supresión de Cláusula de Régimen Urbano en Caso 5 (REQ-1036 / TSK-COT-03):**
     - En cotizaciones tipo Caso 5 (Partidas Abiertas / Alzahombres y Plataformas), se suprime la cláusula de régimen urbano (≤ 30 km) y se cataloga operacionalmente como `ESPECIAL / PLATAFORMAS (Partidas Abiertas)`.

## [Portal Web GSP] - Versión 1.0.129
- **Ambiente:** `prod` & `dev`
- **Fecha de Despliegue:** 2026-10-13 11:55:00 (-03:00)
- **Ruta de Despliegue Dev:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Ruta de Despliegue Prod:** `/var/www/html/lg-gsp-prod` (URL: `https://servidor.leanglobal.cl/lg-gsp-prod/`)
- **Requerimientos Asociados:** `REQ-633`, `REQ-704`, `REQ-735`
- **Especificación Técnica:** Portal Web GSP v1.0.129: Mejoras de Usabilidad en Estructurador CRM: Selector de Tonelaje (10T), Formato Monetario y Descripciones Limpias (SPEC-074):
  1. **Selector de Tonelaje en Saltos de 10T (REQ-633):**
     - En `getSubcategoriesForType`, para categoría `GRUAS TELESCOPICAS`, se despliega el listado completo y ordenado numéricamente de 10 en 10 toneladas (40T, 50T, 55T, 60T, 70T, 75T, 80T, 90T, 100T, ..., 400T), resolviendo la restricción que impedía cotizar tonelajes nominales específicos y eliminando el desorden alfabético.
  2. **Formato Monetario con Separador de Miles (REQ-704):**
     - Formateo reactivo en inputs de precio/valor unitario con adornador `$`, separación de miles con punto (`es-CL`) y prevención de errores de digitación en Preventa Comercial y visualización en Operaciones.
  3. **Descripciones Limpias y Validación Obligatoria (REQ-735):**
     - Inicialización limpia de líneas con placeholder instructivo, ensanchamiento de columna a 280px y validación bloqueante antes de guardar en Preventa y cotizar formalmente.

## [Portal Web GSP] - Versión 1.0.128
- **Ambiente:** `prod` & `dev`
- **Fecha de Despliegue:** 2026-10-13 11:22:00 (-03:00)
- **Ruta de Despliegue Dev:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Ruta de Despliegue Prod:** `/var/www/html/lg-gsp-prod` (URL: `https://servidor.leanglobal.cl/lg-gsp-prod/`)
- **Requerimientos Asociados:** `REQ-1030`
- **Especificación Técnica:** Portal Web GSP v1.0.128: Tipificación y Edición Libre de Trayectos de Viaje en ITS Transición y Desacoplamiento DEV/PROD (SPEC-066 Master):
  1. **Edición Libre y Sugerencias de Trayectos en Reporte de Costos:**
     - En jornadas operativas (`costos.jornadas`), se reemplazó el selector rígido por un control interactivo de entrada libre (`<input v-model="j.tipo_servicio" list="tipos-servicio-jornada-list" ... />`) permitiendo ingresar cualquier texto descriptivo.
     - Se incorporó la lista de sugerencias rápidas (`datalist`) con: `Ida y Vuelta`, `Solo Ida`, `Solo Vuelta`, `Flete Ida y Vuelta`, `Flete Solo Ida`, `Flete Solo Retorno`, `Hora`, `Fijo` y `Standby`.
     - En la subtabla de traslado (`costos.horas_traslado`), se vinculó `<datalist id="conceptos-traslado-list">` con opciones análogas de trayecto (`Chofer Cama Baja (Solo Ida / Solo Vuelta / Ida y Vuelta)`, `Tracto Contrapesos (...)`, `Traslado (...)`) y edición libre.
  2. **Desacoplamiento Estricto de Entornos DEV y PROD:**
     - Compilación y empaquetado diferenciado: `npm run build:dev` para DEV (apuntando a `/lg-gsp-dev/`) y `npm run build` para PROD (apuntando a `/lg-gsp-prod/`).
     - Erradicación definitiva del bucle de redirección hacia PROD al ingresar a rutas de DEV (`https://servidor.leanglobal.cl/lg-gsp-dev/its-transicion`).
  3. **Consolidación de Informes en Producción:**
     - Sincronización íntegra de los 14 borradores de Yiara y los 4 informes de Jorge Ponce, consolidando 19 informes en la base de datos de producción (`sch_leangsp_prod.tits_transicion_historial`).

## [Portal Web GSP] - Versión 1.0.127
- **Ambiente:** `prod` & `dev`
- **Fecha de Despliegue:** 2026-10-13 10:15:00 (-03:00)
- **Ruta de Despliegue Dev:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Ruta de Despliegue Prod:** `/var/www/html/lg-gsp-prod` (URL: `https://servidor.leanglobal.cl/lg-gsp-prod/`)
- **Requerimientos Asociados:** `REQ-1029`
- **Especificación Técnica:** Portal Web GSP v1.0.127: Asistente Automático de Migración de Informes Locales a la Nube PostgreSQL (SPEC-066 Master):
  1. **Backup Preventivo Inmutable:** Creación automática de copia local inmutable (`its_transicion_historial_backup_seguridad`) para blindar los datos locales de cada usuario contra pérdidas accidentales.
  2. **Detección Determinista de Pendientes:** Escaneo inteligente en cliente que compara registros locales contra la base de datos de producción (`/operaciones/its/transicion/list`).
  3. **Banner Superior No Invasivo:** Visualización del conteo de informes locales no compartidos con detalle de cotizaciones detectadas.
  4. **Migración por Lotes con 1 Clic:** Subida masiva asistida a PostgreSQL mediante `POST /operaciones/its/transicion/save` asociando elaborador, jornadas y costos completos.
  5. **Herramienta de Respaldo JSON:** Descarga directa de archivo `.json` con los informes locales como salvaguarda adicional.

## [Portal Web GSP] - Versión 1.0.126
- **Ambiente:** `prod` & `dev`
- **Fecha de Despliegue:** 2026-10-13 09:40:00 (-03:00)
- **Ruta de Despliegue Dev:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Ruta de Despliegue Prod:** `/var/www/html/lg-gsp-prod` (URL: `https://servidor.leanglobal.cl/lg-gsp-prod/`)
- **Requerimientos Asociados:** `REQ-1028`
- **Especificación Técnica:** Portal Web GSP v1.0.126: Colaboración Universal, Visibilidad Multi-Usuario y Autoguardado en Nube de Informes de Término de Servicio (ITS Transición) (SPEC-066 Master):
  1. **Autoguardado Inmediato en Servidor:**
     - Al seleccionar y comenzar a elaborar un ITS desde la Matriz Operativa de Conciliación, se registra de inmediato el estado `BORRADOR` en PostgreSQL (`tits_transicion_historial`) con el usuario en sesión (`id_usuario_elaborador`).
  2. **Trazabilidad en Vivo en Matriz de Conciliación:**
     - Despliegue del autor en el badge de estado (`🟡 BORRADOR (👤 [Nombre])`) y habilitación del botón `[✏️ Continuar]` accesible para toda la organización.
  3. **Backend Controller Enriquecido:**
     - Integración de joins en `listarItsTransicion` (`tsec_users`) para resolver identidades legibles de elaborador, verificador y aprobador.
  4. **Erradicación de Silenciamiento de Errores y Aislamiento Local:**
     - Validación estricta de respuesta en `guardarInformeConEstado` y centralización de observaciones en `data_json` de PostgreSQL.
  5. **Gobernanza:** Sincronización en `Gestión/tareas.md` (`REQ-1028`), `package.json` (`v1.0.126`) y compilación limpia Vite 0 errores.

## [Portal Web GSP] - Versión 1.0.125
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-10-11 19:50:00 (-03:00)
- **Ruta de Despliegue Dev:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Requerimientos Asociados:** `REQ-1027`
- **Especificación Técnica:** Portal Web GSP v1.0.125: Visualización de Evidencias Iniciales (Antes), Cierre con Evidencias de Solución (Después), Resolución Técnica de Hallazgos en Subtab de OT y Normalización Backend (SPEC-072):
  1. **Visualización en Subtab "Hallazgos en esta OT":**
     - Despliegue interactivo de miniaturas fotográficas de evidencia de detección ("Antes") con visor modal a pantalla completa (`abrirPreviewFotoWeb`).
     - Despliegue estructurado de la resolución técnica (decisión, solución aplicada, responsable y fecha/hora) junto a miniaturas fotográficas de la reparación final ("Después").
  2. **Acción de Resolución Técnica In Situ:**
     - Botón `[ 🛠️ Resolver ]` habilitado dentro del subtab de la orden de trabajo para resolver anomalías detectadas sin abandonar el expediente de la grúa.
     - Recarga reactiva mediante `abrirDetalleOt()` para reflejar el estado `CERRADO` y los metadatos de auditoría al instante.
  3. **Normalización en Backend (`mantenimientoModel.js`):**
     - Actualización de `getOtById` para resolver `usuario_reporta` y `usuario_cierra` desde `tsec_users`.
     - Parseo determinista de `fotos` y `fotos_cierre` asegurando entrega de estructuras JSON normalizadas hacia el cliente.
  4. **Gobernanza y Hard Gate:** Sincronización en `tcfg_backlog` (`REQ-1027`) y `tcfg_releases` (`v1.0.125`) en PostgreSQL DEV (`sch_leangsp`).

## [PWA Taller Móvil GSP] - Versión 1.0.41
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-10-11 19:50:00 (-03:00)
- **Ruta de Despliegue Dev:** `/var/www/html/pwa-gsp-dev` (URL: `https://servidor.leanglobal.cl/pwa-gsp-dev/`)
- **Requerimientos Asociados:** `REQ-1027`
- **Especificación Técnica:** PWA Taller Móvil v1.0.41: Integración Completa de Evidencias Fotográficas Antes/Después y Cierre de Hallazgos en Detalle de OTM (SPEC-072):
  1. **Captura y Visualización Móvil de Hallazgos:**
     - Captura de fotos de anomalías en terreno vía cámara y galería en el detalle de la OT (`TallerOtDetalleView.vue`).
     - Miniaturas fotográficas con `resolverFotoUrl()` para evitar errores 404 en el path relativo.
  2. **Resolución Móvil de Hallazgos en Terreno:**
     - Modal de resolución técnica para mecánicos con selección de decisión, solución ejecutada y evidencia fotográfica de término ("Después").
  3. **Gobernanza y Hard Gate:** Sincronización en `tcfg_backlog` (`REQ-1027`) y `tcfg_releases` (`v1.0.41`) en PostgreSQL DEV (`sch_leangsp`).

## [PWA Taller Móvil GSP] - Versión 1.0.39
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-10-11 15:25:00 (-03:00)
- **Ruta de Despliegue Dev:** `/var/www/html/pwa-gsp-dev` (URL: `https://servidor.leanglobal.cl/pwa-gsp-dev/`)
- **Requerimientos Asociados:** `REQ-1024`, `REQ-1025`
- **Especificación Técnica:** PWA Taller Móvil v1.0.39: Corrección de Resolución de Fotos 360°, Tareas Base Obligatorias en OTMs, Selector de Técnicos RBAC Priorizado y Erradicación de Solapamiento en Aviso de Avería (SPEC-071):
  1. **Resolución Determinista de Fotos 360° en PWA:**
     - Enlace de ranuras de imágenes a través de `resolverFotoUrl(fotos360[slot.key])`, erradicando el error 404 al resolver la ruta relativa `/api/v1/storage/view/:id` contra la URL canónica de la API en el subpath `/lg-gsp-dev/api/`.
     - Asignación reactiva de ranuras (`fotos360.value = { ...fotos360.value, [slotKey]: ... }`) y soporte tolerante para deserialización de `fotos_recepcion_360` desde PostgreSQL o almacenamiento local.
  2. **Selector de Técnicos con Priorización RBAC y Etiquetas Semánticas:**
     - Integración de listado ordenado por roles de taller (`GSP_TALLER_EJEC`, `MECANICO`) con iconos descriptivos (`🛠️`, `👷`, `👤`) y subtítulo de función.
  3. **Erradicación del Solapamiento Tipográfico en Aviso de Falla:**
     - Desacoplamiento de etiquetas HTML en bloque (`<label class="text-[11px] font-bold ...">`) y uso de `hide-details` en `<v-autocomplete>`, `<v-select>` y `<v-textarea>`, eliminando la colisión del label flotante con placeholders y textos ingresados.
  4. **Gobernanza y Hard Gate:** Sincronización en `tcfg_backlog` (`REQ-1024`, `REQ-1025`) y `tcfg_releases` (`v1.0.39`) en PostgreSQL DEV (`sch_leangsp`).

## [Portal Web GSP] - Versión 1.0.122
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-10-11 15:25:00 (-03:00)
- **Ruta de Despliegue Dev:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Requerimientos Asociados:** `REQ-1025`
- **Especificación Técnica:** Portal Web GSP v1.0.122: Resolución Determinista de Fotos 360°, Tareas Base en OTMs, Notificaciones Omnicanal de Parada de Máquina y Asignación de Mecánicos (SPEC-071):
  1. **Resolución de Archivos 360° en Consola Web:**
     - Renderizado de slots y modal de ampliación fotográfica utilizando `resolverFotoUrl(fotos360Web[slot.key])`.
     - Asignación reactiva de slots y sanitización robusta al cargar detalles de OT.
  2. **Inyección de Tareas Mínimas Base en Creación de OTMs:**
     - Inyección obligatoria de las 4 tareas estructuradas de taller para grúas en órdenes de trabajo que no cuenten con pauta preventiva previa o actividades manuales, evitando OTs vacías.
  3. **Notificación Omnicanal al Asignar Técnico (Email + WhatsApp):**
     - Despacho transaccional mediante `notificacionService` con deep link directo a la orden en PWA (`/taller/ot/:id`).
  4. **Alerta Urgente por Parada de Máquina a Administradores:**
     - Despacho inmediato de correo y WhatsApp a roles administradores ante avisos con criticidad `PARADA_MAQUINA`.
  5. **Gobernanza y Hard Gate:** Sincronización en `tcfg_backlog` (`REQ-1025`) y `tcfg_releases` (`v1.0.122`) en PostgreSQL DEV (`sch_leangsp`).

## [PWA Taller Móvil GSP] - Versión 1.0.38
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-10-11 14:20:00 (-03:00)
- **Ruta de Despliegue Dev:** `/var/www/html/pwa-gsp-dev` (URL: `https://servidor.leanglobal.cl/pwa-gsp-dev/`)
- **Requerimientos Asociados:** `REQ-1024`, `REQ-1025`
- **Especificación Técnica:** Taller Móvil PWA: Ficha QR Oficial, Medidores de Entrada/Cierre (Doble Horómetro & Odómetro), Fotos 360°, Aviso de Avería y Nueva OTM General (SPEC-071):
  1. **Aviso de Falla 100% Simétrico y Correlativo Automático:**
     - Normalización de payload en `TallerHomeView.vue` (`descripcion_sintoma` y `descripcion`), sincronizado con backend (`mantenimientoController.js` y `mantenimientoModel.js`).
     - Generación automática de folio canónico correlativo anual (`AV-YYYY-XXXX`) en base de datos para satisfacer la restricción NOT NULL de `tmnt_aviso`.
     - Selector de activo convertido a `v-autocomplete` interactivo con búsqueda en vivo.
  2. **Botón [➕ Nueva OTM] Superior Operativo:**
     - Implementación de `abrirNuevaOtModalGeneral()` y vinculación con selector `v-autocomplete` de equipos de la flota (`radarFlota`).
     - Precarga automática de horómetros acumulados (Grúa, Chasis, Odómetro) según el activo seleccionado.
  3. **Buscador de Equipos con Autocompletado Inteligente:**
     - Reemplazo del input plano por `v-autocomplete` enriquecido que despliega patente, código interno (`GPT-135`), marca, modelo y tonelaje.
     - Botones de acción directa en el desplegable: `[ 📄 Ficha QR ]`, `[ ➕ Abrir OT ]` y `[ ⏱️ Atender OT ]`.
  4. **Ficha QR Oficial en Tiempo Real (`FichaEquipoPublica.vue`):**
     - Modal interactivo con visor iframe a `https://servidor.leanglobal.cl/lg-gsp-dev/equipo/:patente` y botón `[ ↗ Abrir QR ]` para consulta de RT, Permiso, SOAP, Tablas de carga y certificaciones Bureau Veritas.
  5. **Medidores de Entrada y Salida (Doble Horómetro & Odómetro):**
     - Tarjeta de ingreso en OT con captura de Horómetro Grúa, Horómetro Chasis (grúas bicomponente) y Odómetro con botón `[ 💾 Guardar Medidores de Entrada ]` y endpoint `PUT /ots/:id/medidores-inicio`.
     - Cierre supervisado con validación de no-regresión (`cierre >= inicio`), selección de estado resultante y firma con PIN FES.
  6. **Inspección Visual 360° de Recepción:**
     - Pestaña táctil `📸 Fotos 360° (X/6)` con los 6 slots normados (Frente, Lateral Izquierdo, Lateral Derecho, Posterior, Tablero de Medidores, Pluma/Gancho), captura directa de cámara, miniaturas con visor modal a pantalla completa, eliminación y persistencia en Storage oficial.
  7. **Gobernanza y Hard Gate:** Sincronización en `tcfg_backlog` (`REQ-1024`, `REQ-1025`) y `tcfg_releases` (`v1.0.38`) en PostgreSQL DEV (`sch_leangsp`).

## [Portal Web GSP] - Versión 1.0.121
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-10-11 13:35:00 (-03:00)
- **Ruta de Despliegue Dev:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Requerimientos Asociados:** `REQ-1025`
- **Especificación Técnica:** Consola Web Desktop: Simetría Integral de Mantenimiento según SPEC-071:
  1. **Panel de Medidores de Entrada / Recepción:**
     - Tarjeta interactiva en detalle de OT con inputs numéricos para Horómetro Grúa (`horometro_grua_inicio`), Horómetro Chasis (`horometro_chasis_inicio`) y Odómetro (`odometro_inicio`).
     - Botón `[ 💾 Guardar Medidores de Entrada ]` consumiendo `PUT /api/mantenimiento/ots/:id/medidores-inicio`.
  2. **Inspección Visual 360° de Recepción:**
     - Subpestaña `📸 Fotos 360° (X/6)` con los 6 slots reglamentarios (Frente, Lateral Izquierdo, Lateral Derecho, Posterior, Tablero de Medidores, Pluma/Gancho).
     - Subida oficial a Storage (`POST /v1/storage/upload`), persistencia en PostgreSQL (`POST /api/mantenimiento/ots/:id/fotos-360`), miniaturas con zoom a pantalla completa y eliminación.
  3. **Ficha QR Oficial en Cabecera y Radar de Flota:**
     - Botón `[ 📄 Ficha QR Oficial ]` en la barra superior de la OT y en cada fila del radar de grúas.
     - Modal con iframe canónico `https://servidor.leanglobal.cl/lg-gsp-dev/equipo/:patente` y botón `[ ↗ Abrir en Nueva Pestaña ]`.
  4. **Gobernanza y Hard Gate:** Sincronización en `tcfg_backlog` (`REQ-1025`) y `tcfg_releases` (`v1.0.121`) en PostgreSQL DEV (`sch_leangsp`).

## [Portal Web GSP] - Versión 1.0.120
- **Ambiente:** `prod` & `dev`
- **Fecha de Despliegue:** 2026-10-10 13:30:00 (-03:00)
- **Ruta de Despliegue Dev:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Ruta de Despliegue Prod:** `/var/www/html/lg-gsp-prod` (URL: `https://servidor.leanglobal.cl/lg-gsp-prod/`)
- **Requerimientos Asociados:** `REQ-1022`
- **Especificación Técnica:** Bóveda Corporativa de Planillas GeraldSoft, Ingesta Incremental con Deduplicación (Upsert) y Matriz de Conciliación Geralsoft ⇄ ITS (SPEC-070):
  1. **Bóveda Corporativa Centralizada en la Nube:**
     - Tarjeta destacada en cabecera visible para todas las sesiones y usuarios con el estado de las planillas activas en el servidor (`CONTROLES` y `ORDENES`), fecha y hora exacta de sincronización, nombre del usuario que subió la versión (`usuario_nombre`) y total de registros.
     - Botón de sincronización manual instantánea `[🔄 Sincronizar Bóveda]` y modal con bitácora histórica de todas las cargas realizadas.
  2. **Ingesta Incremental Inteligente (Deduplicación & Upsert):**
     - Selector interactivo entre **Fusión Incremental Diaria (Upsert)** y **Reemplazo Total del Período**.
     - Comparación por clave natural (`cotizacion` + `orden` + `fecha` + `patente` + `item`) que anexa nuevos registros y actualiza existentes sin pérdida destructiva de datos previos.
     - Reporte estadístico post-carga: número de nuevos registros agregados, actualizados y total consolidado en el servidor.
  3. **Matriz Operativa de Conciliación Geralsoft ⇄ ITS (Pipeline de Servicios):**
     - KPIs ejecutivos en cabecera: Total de Servicios, ⚪ Pendientes de ITS, 🟡 En Trámite / Firmas FES, 🔴 Observados, 🟢 Concluidos.
     - Filtros de estado por pestañas y buscador en vivo por cotización, mandante o equipo.
     - Tabla interactiva con semáforos: botón directo `[+ Elaborar ITS]` para servicios sin liquidar (con auto-poblado instantáneo), `[✏️ Continuar]` para borradores/trámites y `[👁️ Ver PDF]` para informes concluidos.
  4. **Gobernanza y Hard Gate:** Sincronización en `tcfg_backlog` (`REQ-1022`) y `tcfg_releases` (`v1.0.120`) en bases de datos PostgreSQL de DEV y PROD (`sch_leangsp` y `sch_leangsp_prod`).

## [Portal Web GSP] - Versión 1.0.119
- **Ambiente:** `prod` & `dev`
- **Fecha de Despliegue:** 2026-10-09 17:15:00 (-03:00)
- **Ruta de Despliegue Dev:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Ruta de Despliegue Prod:** `/var/www/html/lg-gsp-prod` (URL: `https://servidor.leanglobal.cl/lg-gsp-prod/`)
- **Requerimientos Asociados:** `REQ-1021`
- **Especificación Técnica:** Apertura Integral de Costos Operacionales en ITS Sección 3 y Resumen 4 (Homologación Sistema Jorge):
  1. **Apertura de los 9 Rubros Canónicos en Sección 3:**
     - Desglose individual de cada rubro con encabezado gris `#f1f5f9`, total en pesos y soporte para N° de OC en Pensiones, Personal Externo y Subcontratos.
     - Formato de tabla estructurada para ítems con registros y mensaje estándar `Sin registros de gastos en este ítem ($0)` para ítems vacíos:
       1. `⬢ VIATICO ALIMENTACION PERSONAL`
       2. `⬢ PEAJES Y TAG DE RUTA`
       3. `⬢ PENSIONES Y ALOJAMIENTO FAENA`
       4. `⬢ MOVILIZACION PERSONAL (PASAJES, UBER, TAXI, TRANSFER)`
       5. `⬢ PERSONAL EXTERNO / RIGGERS DE APOYO`
       6. `⬢ PAGO FERIADOS Y BONOS`
       7. `⬢ SUBCONTRATACION FLETE EXTERNO`
       8. `⬢ GASTOS EXTRAORDINARIOS`
       9. `⬢ COSTO VALOR HORA OPERADOR (HORAS REPORT)` (Equipo, Categoría Maestra, Valor Hora, Horas Report y Total Operador).
  2. **Apertura de 8 Conceptos en Tabla B del Resumen Financiero (Sección 4):**
     - Sustitución de la consolidación de "Otros Costos Operativos Faena" por la apertura de las 8 líneas canónicas de egresos (`1. Viáticos Alimentación`, `2. Peajes y Tag`, `3. Pensiones y Alojamiento`, `4. Movilización Personal`, `5. Personal Externo y Feriados`, `6. Subcontratación Flete Externo`, `7. Gastos Extraordinarios` y `8. Costo Valor Hora Operador`) con desglose de `MONTO ($)` y `% S/ VENTA`.
  3. **Gobernanza y Hard Gate:** Sincronización en `tcfg_backlog` (`REQ-1021`) y `tcfg_releases` (`v1.0.119`) en bases de datos PostgreSQL de DEV y PROD (`sch_leangsp` y `sch_leangsp_prod`).

## [Portal Web GSP] - Versión 1.0.118
- **Ambiente:** `prod` & `dev`
- **Fecha de Despliegue:** 2026-10-09 15:20:00 (-03:00)
- **Ruta de Despliegue Dev:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Ruta de Despliegue Prod:** `/var/www/html/lg-gsp-prod` (URL: `https://servidor.leanglobal.cl/lg-gsp-prod/`)
- **Requerimientos Asociados:** `REQ-1020`
- **Especificación Técnica:** Corrección de Firma FES Elaborador y Reposición de Vista Previa PDF:
  1. **Resolución Multicriterio de Usuario Firmante:**
     - Corrección en backend (`itsController.js`) para resolver el usuario por `id_user`, `id_usuario`, o búsqueda por RUT de firmante (`firmante_rut`), con fallback inteligente hacia el registro de Yiara Mendoza (`id_user = 65`) y compatibilidad con `pin_fes`, `pin_hash` y `pin`.
     - Homologación en los tres métodos de firma FES: `firmarElaboradorItsTransicion`, `validarAdminItsTransicion` y `aprobarContabilidadItsTransicion`.
     - Regularización de estado `activo = true` para el usuario 65 en `sch_leangsp_prod.tsec_users`.
  2. **Reposición del Botón "Ver Informe PDF" Antes de Firmar:**
     - Reincorporación del botón `👁️ Ver Informe PDF` (`abrirVentanaImpresionOficial()`) en la barra de acciones de la Sección 4 para estados `BORRADOR` y `OBSERVADO`.
     - Inclusión del botón `👁️ Ver Informe PDF` en el pie de la ventana modal FES (`modalFesAbierto`), permitiendo a la analista/secretaria revisar el documento oficial antes de estampar su PIN.
  3. **Gobernanza y Hard Gate:** Sincronización en `tcfg_backlog` (`REQ-1020`) y `tcfg_releases` (`v1.0.118`) en bases de datos PostgreSQL de DEV y PROD (`sch_leangsp` y `sch_leangsp_prod`).

## [Portal Web GSP] - Versión 1.0.117
- **Ambiente:** `prod` & `dev`
- **Fecha de Despliegue:** 2026-10-09 14:45:00 (-03:00)
- **Ruta de Despliegue Dev:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Ruta de Despliegue Prod:** `/var/www/html/lg-gsp-prod` (URL: `https://servidor.leanglobal.cl/lg-gsp-prod/`)
- **Requerimientos Asociados:** `REQ-1019`
- **Especificación Técnica:** Tarifario Dinámico de Mano de Obra por Categoría de Equipo según Sistema Jorge (SPEC-069):
  1. **Catálogo Maestro de Tarifas Canónicas:**
     - Adopción íntegra de la matriz de tarifas horarias de operador del sistema de referencia de Jorge (`viaticos-pensiones.js` y `storage.js`):
       - `GRUA HORQUILLA`: $3.000 / hr
       - `CAMION PLUMA`: $5.000 / hr
       - `CAMION PLUMA 10 TON`: $5.000 / hr
       - `MANITU / TELEHANDLER`: $5.000 / hr
       - `GRUA TELESCOPICA 70 TON`: $6.000 / hr
       - `GRUA TELESCOPICA 80 TON`: $7.000 / hr
       - `TRACTOCAMION`: $7.000 / hr
       - `GRUA TELESCOPICA 100 TON`: $8.000 / hr
       - `GRUA TELESCOPICA 220 TON`: $12.000 / hr
       - `OTRA MAQUINARIA / GRUA GENERAL`: $8.500 / hr
  2. **Auto-Detección y Selector Interactivo de Categoría:**
     - Función inteligente `detectarTarifaYCatSugerida` para asignar automáticamente categoría y tarifa base según la subcategoría o tonelaje del equipo extraído de la cotización/OT GeraldSoft.
     - Selector interactivo `<select>` en la columna "Categoría Maestra" de la tabla de Mano de Obra en Sección 3 de ITS Transición, permitiendo reclasificar la máquina en tiempo real y actualizando la tarifa horaria sugerida.
  3. **Sobreescritura Manual y Recálculo Reactivo:**
     - Conservación de los inputs numéricos editables para horas y tarifa horaria por operador, permitiendo ajustes específicos sin perder la selección de categoría maestra.
     - Homologación idéntica en el visor web y en la generación de PDF oficial (`generarHtmlDocumentoOficial`).
  4. **Gobernanza y Hard Gate:** Sincronización en `tcfg_backlog` (`REQ-1019`) y `tcfg_releases` (`v1.0.117`) en bases de datos PostgreSQL de DEV y PROD (`sch_leangsp` y `sch_leangsp_prod`).

## [Portal Web GSP] - Versión 1.0.116
- **Ambiente:** `prod` & `dev`
- **Fecha de Despliegue:** 2026-10-09 13:45:00 (-03:00)
- **Ruta de Despliegue Dev:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Ruta de Despliegue Prod:** `/var/www/html/lg-gsp-prod` (URL: `https://servidor.leanglobal.cl/lg-gsp-prod/`)
- **Requerimientos Asociados:** `REQ-1018`
- **Especificación Técnica:** Corrección Cálculo Mano de Obra Operador y Persistencia Servidor de Planillas GeraldSoft (SPEC-068):
  1. **Corrección de Cálculo de Mano de Obra por Máquina ($111.000 vs $222.000):**
     - Asignación determinista de tarifa sugerida base de `$3.000/hr` para la categoría `GRUA HORQUILLA` (ej. patente `KKFG50`).
     - Vinculación estrictamente reactiva e inmediata entre los inputs de edición (`costos.tarifas_operadores_override` y `costos.horas_operadores_override`) y el subtotal de la fila y general: $3.000 \times 37.0\text{ hrs} = \$111.000\text{ CLP}$.
     - Homologación de la fórmula exacta en la compilación y renderizado de PDF oficial (`generarHtmlDocumentoOficial`).
  2. **Persistencia de Planillas GeraldSoft en Servidor:**
     - Creación de tabla relacional `tits_geraldsoft_planillas` en `sch_leangsp` (DEV) y `sch_leangsp_prod` (PROD) con indexación por tipo y estado activo.
     - Endpoints REST `/api/operaciones/its/transicion/planillas/activas` (GET) y `/api/operaciones/its/transicion/planillas/subir` (POST).
     - Precarga automática en `onMounted` de `ItsTransicionView.vue`, auto-poblando el selector de cotizaciones y OTs del período al ingresar a la plataforma sin requerir recargas repetitivas por sesión.
     - Persistencia automática de nuevos archivos Excel subidos por cualquier usuario (Secretaria, Analista o Administrador).
     - Banner informativo de estado de sincronización de planillas en el servidor.
  3. **Gobernanza y Hard Gate:** Sincronización en `tcfg_backlog` y `tcfg_releases` en bases de datos PostgreSQL de DEV y PROD (`sch_leangsp` y `sch_leangsp_prod`).

## [Portal Web GSP] - Versión 1.0.115
- **Ambiente:** `prod` & `dev`
- **Fecha de Despliegue:** 2026-10-09 12:15:00 (-03:00)
- **Ruta de Despliegue Dev:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Ruta de Despliegue Prod:** `/var/www/html/lg-gsp-prod` (URL: `https://servidor.leanglobal.cl/lg-gsp-prod/`)
- **Requerimientos Asociados:** `REQ-1017`
- **Especificación Técnica:** Flujo de Aprobaciones ITS Transición, Gobernanza Tripartita, Firmas FES y Notificaciones con Deep Link (SPEC-067):
  1. **Gobernanza de Roles RBAC y Enrolamiento:** Incorporación del rol `SECRETARIA` (`id_rol = 38`) en `tsec_roles`, homologación de Yiara Mendoza con rol Analista (`id_rol = 31`) y soporte para delegación de digitación de planillas GeraldSoft.
  2. **Flujo Tripartito de Estados FES:**
     - **Etapa 1 (Elaboración):** Secretaria o Analista confecciona el informe y estampa la firma FES de elaboración (`firmar-elaborador`) avanzando a `PENDIENTE_VERIFICACION`.
     - **Etapa 2 (Verificación Operativa - Rol ADMINISTRADOR):** Validación exclusiva por Administrador de Operaciones con facultades para editar, devolver al elaborador con observaciones obligatorias (`devolver`) o validar con PIN FES (`validar-admin`) transicionando a `PENDIENTE_CONTABILIDAD`.
     - **Etapa 3 (Aprobación Financiera - Rol CONTABILIDAD):** Visto bueno de Contabilidad & Finanzas con posibilidad de editar costos, devolver al elaborador o aprobar definitivo con PIN FES (`aprobar-contabilidad`) avanzando a `APROBADO`.
  3. **Notificaciones Omnicanal (Email B2B + WhatsApp) con Deep Link Contextual:** En cada transición de estado se genera un despacho dual enriquecido hacia el actor de la siguiente etapa con enlace directo hacia la pantalla de ITS Transición contextualizada con folio y cotización.
  4. **Erradicación del Pie Estático:** Sustitución integral del cuadro estático en duro por 3 casillas dinámicas oficiales FES (Elaboró, Verificó, Aprobó) con sellos digitales, códigos FES, marcas de tiempo RFC 3161 y bitácora de observaciones resueltas en el visor web y en la compilación PDF con wkhtmltopdf.
  5. **Gobernanza y Hard Gate:** Sincronización en `tcfg_backlog` y `tcfg_releases` en bases de datos PostgreSQL de DEV y PROD (`sch_leangsp` y `sch_leangsp_prod`).

## [Portal Web GSP] - Versión 1.0.114
- **Ambiente:** `prod` & `dev`
- **Fecha de Despliegue:** 2026-10-09 11:06:00 (-03:00)
- **Ruta de Despliegue Dev:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Ruta de Despliegue Prod:** `/var/www/html/lg-gsp-prod` (URL: `https://servidor.leanglobal.cl/lg-gsp-prod/`)
- **Requerimientos Asociados:** `REQ-1016`
- **Especificación Técnica:** Módulo ITS Transición y Liquidación Relacional en Producción:
  1. **Persistencia Relacional en Producción:** Creación determinista de tabla `sch_leangsp_prod.tits_transicion_historial` con secuencia, índices y permisos para `usr_leangsp_prod`.
  2. **Controlador Backend Dinámico Multiesquema:** Adaptación de consultas SQL en `itsController.js` para usar nombres no cualificados (`tits_transicion_historial`, `tfmg_file`), resolviendo automáticamente el esquema según el contexto (`sch_leangsp_prod` en PROD y `sch_leangsp` en DEV via `SET search_path`).
  3. **Endpoints REST Activos en Producción (PM2 ID 13):** Registro y despliegue de `/api/operaciones/its/transicion/list`, `/api/operaciones/its/transicion/guardar` y `/api/operaciones/its/compilar-pdf`.
  4. **Frontend Compilado v1.0.114:** Generación de bundle de producción con Vite (`index-l_NNQtft.js`), despliegue a `/var/www/html/lg-gsp-prod/` y verificación HTTP 200 OK.
  5. **Gobernanza y Hard Gate:** Sincronización en `tcfg_backlog` y `tcfg_releases` en bases de datos PostgreSQL de DEV y PROD.

## [Portal Web GSP] - Versión 1.0.109
- **Ambiente:** `prod` & `dev`
- **Fecha de Despliegue:** 2026-10-07 22:05:00 (-03:00)
- **Ruta de Despliegue Dev:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Ruta de Despliegue Prod:** `/var/www/html/lg-gsp-prod` (URL: `https://servidor.leanglobal.cl/lg-gsp-prod/`)
- **Requerimientos Asociados:** `REQ-1011`
- **Especificación Técnica:** SPEC-065 (Matriz Logística de Asignación de Recursos, Desacoplamiento de Traslados, Ciclo de Viajes y Emisión de Reports):
  1. **Desacoplamiento de Traslados de Grúas Autopropulsadas:** Erradicación de la asignación vehicular independiente para grúas móviles telescópicas y camiones pluma en Pestaña C del CRM (`GestorOportunidades.vue`). El ítem comercial de traslado es una tarifa de cobro que subsume el desplazamiento bajo el operador de izaje.
  2. **Supresión de Inserción Forzada Rural:** Eliminación de la creación automática de filas de `CAMA BAJA` en servicios rurales ($>30\text{ km}$), limitando `equipos_extra` a traslados con necesidad física auxiliar.
  3. **Logística de Contrapesos en 4 Trayectos:** Homologación de líneas de contrapesos como `TRACTO CONTRAPESOS` con sugerencia de `Chofer Transporte`, desacoplado de la estadía multi-día de la grúa.
  4. **Protección e Inmutabilidad de Roles (Spec 65 §4):** Salvaguarda estricta en `confirmarAsignacionOT` (`mapPersonas`), garantizando que un `Operador Grúa` o `Rigger` jamás pueda ser sobreescrito o degradado a `Chofer`.
  5. **Concentración Documental y Trazabilidad Art. 25 bis:** Exclusión de reportes diarios para camiones auxiliares, concentrando la firma en el Report de Izaje principal e integrando fórmulas de horas de conducción.
- **Detalle de Mejoras y Cambios:**
  - **[PORTAL WEB CRM] (`GestorOportunidades.vue`):** Refactor de `sincronizarTrasladosComerciales`, `tripulacionAsignada` y deduplicación con prioridad de rol en `confirmarAsignacionOT`.
  - **[DOCUMENTACIÓN OFICIAL WEB]:** Creación del Módulo 6 en `centro_documentacion_gsp.html` y manual interactivo `guia_asignacion_recursos_traslados_y_reports.html` en DEV y PROD.
  - **[SOPORTE Y BASE DE DATOS] (`sch_leangsp_prod`):** Regularización de OT 4 (Tensacon / Planta Ferrero), cierre de viaje 3 y restitución de rol a `Operador Grúa` para Robert Rodríguez (`49`).
  - **[GOBERNANZA]:** Registro formal de `REQ-1010` y sincronización en BD PostgreSQL (`tcfg_backlog` y `tcfg_releases`).

## [Portal Web & PWA GSP] - Versión 1.0.107
- **Ambiente:** `prod` & `dev`
- **Fecha de Despliegue:** 2026-10-07 12:50:00 (-03:00)
- **Ruta de Despliegue Dev:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Ruta de Despliegue Prod:** `/var/www/html/lg-gsp-prod` (URL: `https://servidor.leanglobal.cl/lg-gsp-prod/`)
- **Requerimientos Asociados:** `REQ-1009` (Hotfix Enlace PDF Cotizador Express y Formato de Mensajería WhatsApp)
- **Especificación Técnica:** Resolución de Ruta del PDF de Cotización Express y Formato de Mensajería WhatsApp:
  1. **Inyección Dinámica de Prefijo de Proxy Nginx (`envPrefix`):** Modificación en `cotizacionExpressController.js` para resolver dinámicamente `/lg-gsp-prod` o `/lg-gsp-dev` antes de la ruta del archivo `/api/archivo/ver/:id`, erradicando el error HTTP 404 al intentar descargar el presupuesto oficial desde WhatsApp o desde el botón de la PWA.
  2. **Homologación de Ubicación en el Mensaje:** Concatenación inteligente de `obra_nombre` y `obra_comuna` separados por coma y espacio, impidiendo cadenas pegadas en el texto de WhatsApp y asignando una descripción limpia y formal al proyecto.
- **Detalle de Mejoras y Cambios:**
  - **[BACKEND / COTIZADOR EXPRESS] (`cotizacionExpressController.js`):** Construcción canónica de `pdfFullUrl` con `process.env.APP_BASE_URL` y `envPrefix`, y formateo de `ubicacionLimpia` en `textoWsp` y `nombreProyectoFinal`.
  - **[GOBERNANZA]:** Sincronización en `tcfg_backlog` y `tcfg_releases` en bases de datos PostgreSQL de desarrollo y producción (`sch_leangsp` y `sch_leangsp_prod`).

## [Portal Web GSP] - Versión 1.0.106
- **Ambiente:** `prod` & `dev`
- **Fecha de Despliegue:** 2026-10-07 12:25:00 (-03:00)
- **Ruta de Despliegue Dev:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Ruta de Despliegue Prod:** `/var/www/html/lg-gsp-prod` (URL: `https://servidor.leanglobal.cl/lg-gsp-prod/`)
- **Requerimientos Asociados:** `REQ-1008` (Hotfix Visibilidad Control en Vivo OTs en Faena & Transición ITS)
- **Especificación Técnica:** Resiliencia de Consultas y Auditoría Operacional en Vivo para OTs en Faena y Servicios en Transición Documental (Caso Altumaq SA):
  1. **Inclusión de Estados Operativos Críticos:** Ampliación del filtro de estados de proyectos en `controlVivoController.js` para incluir `id_proyecto_estado IN (4, 5, 6, 7, 8)`, erradicando la exclusión inadvertida de OTs en estado 7 (`En Faena`) y 8 (`Finalizado Operacional`).
  2. **Resolución de Brecha Temporal en Servicios de Corta Duración:** Inclusión de condiciones multidimensionales de fecha que contemplan la actividad del día consultado: rango planificado, emisión de reportes diarios, desplazamientos/viajes de ida/retorno, inspecciones de patio preoperacionales, elaboración o firma de ITS, y servicios activos en faena/ruta cuya conclusión formal no ocurrió antes de la fecha consultada.
  3. **Auditoría Efectiva de SLA 13:00 hrs:** Garantiza que los servicios que concluyeron faena el día hábil anterior se mantengan visibles en el monitor del día siguiente para alertar y controlar el cumplimiento del SLA de emisión de ITS a las 13:00 hrs.
- **Detalle de Mejoras y Cambios:**
  - **[BACKEND / CONTROL EN VIVO] (`controlVivoController.js`):** Refactor integral de la consulta `proySql` en `getControlVivo` incorporando estados 7 y 8, y cláusulas `EXISTS` para reportes, viajes, inspecciones e ITS en la fecha consultada.
  - **[GOBERNANZA]:** Verificación y certificación determinista sobre base de datos PostgreSQL de producción (`sch_leangsp_prod`).

## [Portal Web GSP] - Versión 1.0.105
- **Ambiente:** `prod` & `dev`
- **Fecha de Despliegue:** 2026-10-07 11:05:00 (-03:00)
- **Ruta de Despliegue Dev:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Ruta de Despliegue Prod:** `/var/www/html/lg-gsp-prod` (URL: `https://servidor.leanglobal.cl/lg-gsp-prod/`)
- **Requerimientos Asociados:** `REQ-1007` (Visión Gráfica Comparativa del Devengado & Monto Total Cotizado CRM)
- **Especificación Técnica:** Centro Gráfico Comparativo del Devengado (Core IFRS 15) e Integración del Pipeline Comercial Cotizado E2E:
  1. **Integración del Monto Total Cotizado ($29.649.999 CLP):** Incorporación del valor total de propuestas comerciales activas en CRM (39 cotizaciones en Gestor de Oportunidades) en la banda superior de KPIs (cuadrícula ejecutiva de 6 dimensiones) y como Paso 0 en el Pipeline E2E.
  2. **Erradicación de Barras Horizontales Planas:** Sustitución de las barras planas por un módulo visual comparativo multidimensional con 3 perspectivas clave mediante switcher de pestañas.
  3. **Perspectiva 1 - Columnas E2E (Funnel de Valor):** Gráfico de 6 columnas verticales calibradas sobre escala Y (0% a 100%) mostrando la conversión completa: Cotizado ($29.6M / 100%) ➔ En Faena ($12.4M / 42%) ➔ Con ITS ➔ EDP Visado ➔ Esperando OC ($12.2M / 41% Cuello de Botella con resplandor y badge animado) ➔ Facturado SII ($170K / 0.6%).
  4. **Perspectiva 2 - 4 Pilares Macro de Caja:** 4 columnas volumétricas de contraste directo (Cotizado CRM, Devengado Faena, Brecha Descalce Retenido y Facturación DTE).
  5. **Perspectiva 3 - Descalce por Mandante:** Gráfico comparativo segmentado por cliente mandante (Pocuro, Asenav, Dfan, etc.) evidenciando a qué clientes presionar por OCs.
  6. **Drill-down y Filtrado Reactivo:** Filtrado instantáneo de la tabla de OTs retenidas al hacer clic en cualquier fase o cliente, con indicador activo y botón de limpieza de filtros.
- **Detalle de Mejoras y Cambios:**
  - **[FRONTEND / DASHBOARD EJECUTIVO] (`Dashboard.vue`):** Refactor integral del bloque de Balanza y Pipeline; adición de imports `FileText`, `Building2`, `X`; reactividad completa en `statsPipelineReal`, `pipelineEstaciones`, `columnasComparativasE2E` y `clientesComparativa`.
  - **[BACKEND / GOBERNANZA]:** Validación estricta con datos 100% reales de PostgreSQL (`sch_leangsp`), sin multiplicadores aproximados ni mock data.

## [Portal Web GSP] - Versión 1.0.104
- **Ambiente:** `prod` & `dev`
- **Fecha de Despliegue:** 2026-10-07 10:15:00 (-03:00)
- **Ruta de Despliegue Dev:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Ruta de Despliegue Prod:** `/var/www/html/lg-gsp-prod` (URL: `https://servidor.leanglobal.cl/lg-gsp-prod/`)
- **Requerimientos Asociados:** `REQ-1006` (Dashboard Directivo BI, Telemetría en Vivo & Versión Beta)
- **Especificación Técnica:** Consola Directiva de Business Intelligence (BI) y Control Operacional en Tiempo Real para Dirección General:
  1. **Banner Oficial de Versión Beta:** Indicador superior prominente de versión beta v0.9 en fase de calibración de métricas con Control de Gestión (Yiara Mendoza) y Dirección.
  2. **Cálculo Transaccional Real del Devengado (IFRS 15):** Suma determinista de ingresos devengados sobre proyectos en ejecución y concluidos ($12.434.999 CLP reales) y balanza del descalce ($12.264.999 CLP retenidos en 16 OTs de faena).
  3. **Waffle Chart / Heatmap de Flota (110 Equipos):** Matriz compacta de los 110 activos con 5 estados cromáticos vivos (Operando, En Ruta, Disponible, Taller, Bloqueado por Documentos), filtros por familia y tarjeta reactiva de telemetría.
  4. **Feed de Alertas Accionables y Mantenimiento:** Detección de revisiones técnicas vencidas en 51 equipos, OTs pendientes de OC mandante y radar de inspecciones registradas.
- **Detalle de Mejoras y Cambios:**
  - **[FRONTEND / DASHBOARD EJECUTIVO] (`Dashboard.vue`):** Rediseño total de la consola principal integrando pipeline de 5 fases de devengado, balanza financiera con drill-down a OTs retenidas, matriz waffle de 110 equipos y alertas directivas en 1 clic.
  - **[GOBERNANZA Y REGLAS DE NEGOCIO]:** Erradicación total de números simulados o datos inventados de maqueta; conexión directa a endpoints de catálogo de equipos (`/tequ-equipos`), proyectos (`/proyectos`), usuarios y control en vivo.

## [Portal Web GSP / PWA] - Versión 1.0.103
- **Ambiente:** `prod` & `dev`
- **Fecha de Despliegue:** 2026-10-06 22:40:00 (-03:00)
- **Ruta de Despliegue Dev:** `/var/www/html/pwa-gsp-dev` (URL: `https://servidor.leanglobal.cl/pwa-gsp-dev/`)
- **Ruta de Despliegue Prod:** `/var/www/html/pwa-gsp-prod` (URL: `https://servidor.leanglobal.cl/pwa-gsp-prod/`)
- **Requerimientos Asociados:** `REQ-994` (Hotfix Visual & Segregación RBAC)
- **Especificación Técnica:** Rediseño Ergonómico Integral del Cotizador Express Móvil y Segregación Estricta RBAC para Perfiles Admin/Comercial (`Spec 64 v1.2.0`):
  1. **Solución Definitiva a Superposición de Textos:** Separación física estricta entre etiquetas HTML superiores y placeholders de inputs (`<v-text-field>`), erradicando las etiquetas flotantes de Vuetify 3 que colisionaban con el texto sugerido.
  2. **Compatibilidad Visual y Alto Contraste Bi-Tema:** Adaptabilidad nativa tanto en modo claro como en modo oscuro con fondos sobrios (`bg-white` / `bg-slate-900`), cabecera industrial navy `#0b1426`, botones ámbar contrastados y estado activo/deshabilitado con tipografía visible en todo momento.
  3. **Segregación Estricta RBAC (Admin / Comercial):** Erradicación del banner de cotizaciones del flujo operativo de conductores y operadores de terreno (`GSP_EJEC`). Acceso exclusivo condicionado a perfiles `Admin`, `ADM_COM`, `COMERCIAL` o gerenciales mediante computed reactivo `esAdminOComercial`.
  4. **Navegación Móvil de 1 Toque:** Inclusión de pestaña dedicada `[ ⚡ Cotizador ]` en la barra de navegación inferior fija (`v-bottom-navigation` en `App.vue`) visible únicamente para usuarios autorizados, y protección de ruta con Navigation Guard en `router/index.js`.
- **Detalle de Mejoras y Cambios:**
  - **[FRONTEND / PWA CONSOLA MAESTRA] (`Surveys.vue`):** Restitución del menú principal operativo a su flujo limpio y enfocado; la tarjeta comercial solo se muestra condicionalmente si el usuario tiene privilegios comerciales/admin.
  - **[FRONTEND / PWA NAVEGACIÓN] (`App.vue` & `router/index.js`):** Inclusión de pestaña dinámica en la barra inferior para perfiles comerciales y validación `requireAdminOrCom` en guards de ruta.
  - **[FRONTEND / COTIZADOR EXPRESS] (`CotizadorExpress.vue`):** Rediseño completo con selector segmented, tarjetas táctiles de grúas y plumas, stepper de días ergonómico, desglose financiero proforma y pantalla de confirmación optimizada.

## [Portal Web GSP / PWA] - Versión 1.0.102
- **Ambiente:** `prod` & `dev`
- **Fecha de Despliegue:** 2026-10-06 22:20:00 (-03:00)
- **Ruta de Despliegue Dev:** `/var/www/html/pwa-gsp-dev` (URL: `https://servidor.leanglobal.cl/pwa-gsp-dev/`)
- **Ruta de Despliegue Prod:** `/var/www/html/pwa-gsp-prod` (URL: `https://servidor.leanglobal.cl/pwa-gsp-prod/`)
- **Requerimientos Asociados:** `REQ-994`
- **Especificación Técnica:** Cotizador Express Móvil en Terreno (APP PWA), Despacho WhatsApp y PDF Oficial Simétrico (`Spec 64 v1.1.0`): Módulo mobile-first de alta velocidad que permite cotizar servicios de izaje en terreno en menos de 60 segundos con despacho directo al cliente por WhatsApp (enlace `wa.me` con mensaje formal y descarga directa del PDF oficial). Simetría estructural absoluta con `tpry_proyecto` y `json_field.crm_v1.lineas_servicio` para que las cotizaciones puedan ser tratadas, visualizadas, auditadas y convertidas a OT desde el CRM Web de escritorio (`GestorOportunidades.vue`) y la Torre de Control (`Torre.vue`). Catálogo formal de 7 grúas móviles telescópicas (40t a 250t) y 3 camiones pluma (10t a 25t), auto-guardado de prospectos en `tpar_empresas` y `tpar_contactos`, condiciones contractuales estándar con piso mínimo de 9 horas diarias y validez estricta de 5 días hábiles.
- **Detalle de Mejoras y Cambios:**
  - **[BACKEND / NORMALIZADOR CANÓNICO - REQ-994] (`cotizacionExpressController.js` & `proyectoRoutes.js`):**
    - `GET /api/proyectos/express/catalogo`: Entrega catálogo unificado de familias (`GRUAS TELESCOPICAS`, `CAMIONES`), capacidades, tarifas diarias sugeridas (CLP) y piso mínimo (9 hrs/día).
    - `POST /api/proyectos/express/cotizar`: Resuelve cliente mandante o crea prospecto provisional en `tpar_empresas`, auto-guarda contacto en `tpar_contactos`, genera `codi_proyecto` oficial (`GSP-YYMM-CLIENT-XXX`), normaliza `lineas_servicio` idéntico al CRM de escritorio (`_uid`, `tipo`, `unidad`, `pisoMinimo: 9`, `subtotal`, `is_linea_base: true`), inserta en `tpry_proyecto` con `id_proyecto_estado = 2` (Cotización Enviada), compila el PDF oficial formal mediante `proyecto.generarCotizacionVersion` y genera el link nativo de WhatsApp.
  - **[FRONTEND / PWA TERRENO - REQ-994] (`CotizadorExpress.vue`, `Surveys.vue`, `router/index.js`):**
    - Wizard táctil optimizado de 3 pasos: 1) Mandante y Faena predictivos, 2) Selección de Equipo, Días de Servicio y Flete de Traslado opcional con recálculo dinámico en vivo, 3) Resumen Financiero y Emisión.
    - Pantalla de éxito con botón maestro de despacho a WhatsApp (`mdi-whatsapp`), visor de PDF oficial y botones de salida ágil.
    - Tarjeta de acceso rápido destacada `⚡ Cotizador Express en Terreno` en la consola maestra móvil (`Surveys.vue`) y ruta `/cotizador-express`.
  - **[GOBERNANZA Y REGLAS DE DOMINIO]:**
    - Erradicación absoluta de grúas torre y su emoji en todo el flujo, aplicando rigurosamente los íconos de grúas móviles (`🚜`) y camiones pluma (`🚛`).
    - Cumplimiento de la regla de validez estricta de 5 días hábiles y piso mínimo contractual de 9 horas diarias.

## [Portal Web GSP] - Versión 1.0.101
- **Ambiente:** `prod` & `dev`
- **Fecha de Despliegue:** 2026-10-06 21:40:00 (-03:00)
- **Ruta de Despliegue Dev:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Ruta de Despliegue Prod:** `/var/www/html/lg-gsp-prod` (URL: `https://servidor.leanglobal.cl/lg-gsp-prod/`)
- **Requerimientos Asociados:** `REQ-1004`
- **Especificación Técnica:** Transición Determinista Kanban Columna 5 (Operaciones) ➔ Columna 6 (Contabilidad), Apertura Directa en Subpestaña 7 y Sincronización Backend ITS-Proyecto - Caso Altumac (`Spec 38 v1.1.0`): Resolución integral de la anomalía donde OTs con faena concluida o ITS visado (como Altumac GSP-2610-4671-002) permanecían visibles en la columna de operaciones. Implementación del helper canónico `esFinalizadoOperacional`, filtro de exclusión mutua entre Columna 5 y Columna 6, redirección al hacer clic a `subtab: 'liquidacion'`, proyección de ITS en consulta de proyectos (`proyectoModel.js`) y sincronización atómica de `id_proyecto_estado >= 6` en V°B° de ITS (`itsController.js`, `Torre.vue`).
- **Detalle de Mejoras y Cambios:**
  - **[ANÁLISIS FORENSE Y DIAGNÓSTICO DE CAUSA RAÍZ - REQ-1004]:**
    - Se identificó la causa exacta planteada por Jorge Ponce respecto al servicio Altumac (terminación 02 / `GSP-2610-4671-002`):
      1. En `Torre.vue`, la Columna 5 ("En Ejecución / Faena", Operaciones) ejecutaba `return [6, 7].includes(st)`, reteniendo en la vista operativa a todas las OTs con faena finalizada (`st === 6`) o facturada (`st === 7`).
      2. La Columna 6 ("Finalizado / Devengado", Contabilidad) filtraba exclusivamente por `Number(p.id_proyecto_estado) === 8`. Dado que el estado final en el dominio GSP es `7` (`Facturado / Concluido`), el estado `8` nunca se cumplía, dejando la columna permanentemente vacía.
      3. Al hacer clic en las tarjetas de Columna 6, se ejecutaba `@click="abrirProyecto(p.id_proyecto, 'dossier_acreditacion')"`, enviando erróneamente al usuario a la acreditación de portería en lugar de la mesa de liquidación contable.
      4. `proyectoModel.js` no realizaba join con `tits_informe_termino`, por lo que las tarjetas desconocían `estado_its` y `folio_its`.
      5. `itsController.js` no elevaba el `id_proyecto_estado` a `>= 6` al firmar el V°B° de Operaciones o Contabilidad.
  - **[FRONTEND / TORRE DE CONTROL PMO & KANBAN - REQ-1004] (`Torre.vue`):**
    - **Helper Canónico `esFinalizadoOperacional(p)`:** Identifica de forma determinista si un proyecto culminó su fase de terreno o se encuentra en contabilidad (`st >= 6 && st < 99` sin desestimación, `estado_its IN ('EN_REVISION_CONTABILIDAD', 'CONCLUIDO')`, `estado_financiero IN ('DEVENGADO_PENDIENTE_FACTURA', 'FACTURADO_CONFORME')`, `its_v1.concluido` o `ejecucion_finalizada`).
    - **Columna 5 ("En Ejecución / Faena" - Operaciones):** Excluye inmediatamente a cualquier proyecto que califique en `esFinalizadoOperacional(p)` y solo muestra OTs activas en terreno (`st === 5 && estaEnFaena(p)`).
    - **Columna 6 ("Finalizado / Contabilidad"):** Agrupa automáticamente todos los proyectos que cumplen `esFinalizadoOperacional(p)`, visualiza badges cromáticos financieros, folio ITS y al hacer clic navega directamente a la **Subpestaña 7: `7. Valorización, ITS & Facturación`** (`subtab: 'liquidacion'`).
    - **Navegación PMO y KPIs:** `getSubTabSugeridaPMO` sugiere `'liquidacion'` para proyectos finalizados y el KPI `pendientesFacturacion` audita proyectos concluidos no facturados sin depender de estados fantasma.
  - **[BACKEND / MODELO Y CONTROLADOR - REQ-1004] (`proyectoModel.js` & `itsController.js`):**
    - En `proyectoModel.js`, incorporación de `LEFT JOIN LATERAL` hacia `tits_informe_termino` seleccionando `id_its`, `folio_its` y `estado_its`.
    - En `itsController.js`, sincronización atómica relacional en BD `UPDATE tpry_proyecto SET id_proyecto_estado = GREATEST(id_proyecto_estado, 6)` al visar el ITS en Paso 2 y Paso 3.

## [Portal Web GSP] - Versión 1.0.100
- **Ambiente:** `prod` & `dev`
- **Fecha de Despliegue:** 2026-10-06 21:00:00 (-03:00)
- **Ruta de Despliegue Dev:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Ruta de Despliegue Prod:** `/var/www/html/lg-gsp-prod` (URL: `https://servidor.leanglobal.cl/lg-gsp-prod/`)
- **Requerimientos Asociados:** `REQ-1003`
- **Especificación Técnica:** Resolución y Blindaje del Bucle de Redirección en Retorno de Faena a Base - Caso Finning Puerto Montt / Natalia (`Spec 49 v1.2.1`): Erradicación del loop infinito entre Viaje de Retorno y Report Diario mediante asignación determinista de `tipo_trayecto`, segregación de timestamps para retorno (`fecha_salida_faena` y `fecha_llegada_patio`), supresión de llamadas a `abrirFormularioReport()` al arribar a base, y estado de servicio operacionalmente concluido (`ViajeConductor.vue`, `Surveys.vue`, `viajeModel.js`).
- **Detalle de Mejoras y Cambios:**
  - **[ANÁLISIS FORENSE Y DIAGNÓSTICO DE CAUSA RAÍZ - REQ-1003]:**
    - Se identificó la causa exacta del incidente reportado por Jorge Ponce en el Proyecto 3 (Finning Puerto Montt): En `ViajeConductor.vue`, la variable reactiva `viaje.value.tipo_trayecto` no era poblada en `onMounted` a partir de `dbViaje.tipo_trayecto`, quedando indefinida (`undefined`).
    - Toda la lógica condicional `viaje.tipo_trayecto === 'RETORNO'` fallaba a `false`, tratando el viaje de retorno como si fuera de salida/ida.
    - Al confirmar el arribo a base en `ejecutarLlegadaFaena`, la función caía en la rama `else` y ejecutaba `abrirFormularioReport()`.
    - La vista de Report Diario detectaba que el número de reports alcanzaba los días contratados (`dia >= dias_planificados`) y desplegaba el modal bloqueante invitando a retornar a base con el token `vj-ret-3-44-...`. Al hacer clic, el operador volvía al viaje que lo enviaba nuevamente al report, atrapándolo en un bucle cerrado.
  - **[FRONTEND / HOJA DE CONDUCTOR - REQ-1003] (`ViajeConductor.vue`):**
    - **Detección Determinista:** Inicialización y asignación explícita de `tipo_trayecto: (dbViaje.tipo_trayecto === 'RETORNO' || tokenViaje.includes('ret')) ? 'RETORNO' : 'IDA'`.
    - **Timestamps Segregados:** Asignación de `timestamp_inicio` desde `fecha_salida_faena` y `timestamp_llegada` desde `fecha_llegada_patio` para viajes de retorno.
    - **Ruptura Definitiva del Bucle:** En `ejecutarLlegadaFaena`, se actualiza el estado a `CONCLUIDO`, se suprime cualquier invocación a `abrirFormularioReport()`, se notifica al conductor con alerta de servicio concluido conforme y se despliega el botón directo `[ 🏠 VOLVER A MIS SERVICIOS (MENÚ PRINCIPAL) ➔ ]`.
  - **[FRONTEND / PWA CONSOLA MAESTRA - REQ-1003] (`Surveys.vue`):**
    - `estadoPaso3ViajeRetorno` incorpora soporte para `v.estado_trayecto === 'CONCLUIDO'`, reconociendo el retorno como `COMPLETADO`.
    - `proximaAccionFlujo` muestra la tarjeta triunfal de servicio finalizado y equipo disponible (`deshabilitado: true`), evitando reentradas a formularios de terreno.
  - **[BACKEND / MODELO OPERACIONAL - REQ-1003] (`viajeModel.js`):**
    - Inclusión de `CONCLUIDO` en la cláusula de ordenamiento ponderado `CASE` de `getViajeActivoPorUsuario`, garantizando coherencia de prioridad entre DEV y PROD.

## [Portal Web GSP] - Versión 1.0.99
- **Ambiente:** `prod` & `dev`
- **Fecha de Despliegue:** 2026-10-06 20:30:00 (-03:00)
- **Ruta de Despliegue Dev:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Ruta de Despliegue Prod:** `/var/www/html/lg-gsp-prod` (URL: `https://servidor.leanglobal.cl/lg-gsp-prod/`)
- **Requerimientos Asociados:** `REQ-1002`
- **Especificación Técnica:** Matriz Fotográfica Desacoplada por Instrumento en Terreno, Manual Operativo Visual y Locución Chilena es-CL (`Spec 49 v1.2.0`): Persistencia independiente de fotos de odómetro, horómetro camión, horómetro grúa y combustible; erradicación del término técnico "PWA" por "APP" o "Tu Aplicación en el Celular", incorporación de síntesis de voz en español de Chile (`es-CL`) y manual interactivo paso a paso para operadores con afiche de cabina (`tequ_log_desplazamiento`, `viajeModel.js`, `viajeController.js`, `ViajeConductor.vue`, `manual_operador_terreno_gsp.html`).
- **Detalle de Mejoras y Cambios:**
  - **[BASE DE DATOS / DDL - REQ-1002]:** Creación de columnas de persistencia fotográfica independiente en `tequ_log_desplazamiento`: `foto_odometro_salida_path`, `foto_horometro_salida_path`, `foto_odometro_llegada_path`, `foto_horometro_camion_llegada_path` y `foto_horometro_grua_llegada_path` en esquemas `sch_leangsp` (DEV) y `sch_leangsp_prod` (PROD).
  - **[BACKEND / PERSISTENCIA Y HANDOFF - REQ-1002] (`viajeModel.js` & `viajeController.js`):**
    - Desestructuración y persistencia atómica en BD de fotos separadas para odómetro y horómetro camión tanto en `registrarSalida` como en `registrarLlegada`.
    - Handoff automático de `foto_horometro_grua_llegada_path` hacia `foto_tablero_inicio` en `tedp_reporte_avance` garantizando trazabilidad probatoria del inicio de faena.
  - **[FRONTEND / APP DEL OPERADOR - REQ-1002] Desacople Multi-Foto (`ViajeConductor.vue`):**
    - **Salida:** Exige y permite 2 fotografías independientes (Foto 1: Odómetro del camión, Foto 2: Horómetro del camión), incluyendo botón opcional de atajo ergonómico si ambos instrumentos comparten la misma pantalla digital.
    - **Llegada a Faena:** Exige 4 fotografías independientes estructuradas por bloque: Foto 1 Odómetro, Foto 2 Horómetro Camión, Foto 3 Horómetro Grúa (cabina de izaje LICCON), y Foto 4 Nivel de Combustible.
    - **Retorno y Llegada a Base:** Exige 2 fotos en salida de obra y 3 fotos al ingresar a Base Central San Pablo.
  - **[DOCUMENTACIÓN Y UX - REQ-1002] Manual Visual y Voz es-CL (`manual_operador_terreno_gsp.html`):**
    - Erradicación total y absoluta de la sigla "PWA" en textos, manuales y botones, denominándose exclusivamente **"APP"** o **"Tu Aplicación en el Celular"**.
    - Implementación de síntesis y locución de voz con motor Web Speech API configurado en español de Chile (`es-CL`) para guiar auditivamente al operador de terreno.
    - Publicación de la Matriz Oficial de Instrumentos y afiche técnico de cabina imprimible en DEV y PROD.

## [Portal Web GSP] - Versión 1.0.98
- **Ambiente:** `prod` & `dev`
- **Fecha de Despliegue:** 2026-10-06 16:30:00 (-03:00)
- **Ruta de Despliegue Dev:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Ruta de Despliegue Prod:** `/var/www/html/lg-gsp-prod` (URL: `https://servidor.leanglobal.cl/lg-gsp-prod/`)
- **Requerimientos Asociados:** `REQ-1001`
- **Especificación Técnica:** Optimización Cinemática de Hoja de Ruta, Matriz Canónica de Instrumentos 5x3 y Flujo Multi-Día en Terreno (`Spec 49 v1.1.0`): Erradicación de odómetro en faena, herencia automática de horómetro de superestructura en días intermedios, habilitación de Horómetro Grúa en Llegada a Faena y Candado Duro de Retorno a Base (`viajeModel.js`, `viajeController.js`, `reportDiarioController.js`, `ViajeConductor.vue`, `ReportDiarioIzaje.vue`, `Surveys.vue`, `tequ_log_desplazamiento`)
- **Detalle de Mejoras y Cambios:**
  - **[BASE DE DATOS / DDL - REQ-1001]:** Incorporación de columna `horometro_grua_inicial numeric` en tabla `tequ_log_desplazamiento` tanto en esquemas `sch_leangsp` (DEV) como `sch_leangsp_prod` (PROD).
  - **[BACKEND / TRASLADO & HANDOFF - REQ-1001] Persistencia y Pre-carga de Grúa (`viajeModel.js` & `viajeController.js`):**
    - `registrarLlegada` persiste formalmente `horometro_grua_inicial` en el log de desplazamiento carretero.
    - `procesarHandoffTraslado` pre-inicializa de inmediato el `horometro_inicio` de la grúa en `tedp_reporte_avance` al certificar la llegada del convoy a la faena del cliente mandante.
  - **[BACKEND / REPORT - REQ-1001] Contexto de Flota Precargado (`reportDiarioController.js`):**
    - `getReportContexto` incluye `v.horometro_grua_inicial AS horometro_grua_llegada` en `eqSql`, priorizando dicha lectura para sugerir el horómetro inicial del izaje en el Día 1.
  - **[FRONTEND WEB / HOJA DE CONDUCTOR - REQ-1001] Ergonomía de Cabina (`ViajeConductor.vue`):**
    - Modal de Llegada solicita `horometro_grua` (Horómetro de Superestructura) únicamente cuando el convoy arriba a faena (`tipo_trayecto !== 'RETORNO'`), manteniéndolo oculto en salida y ruta.
    - Pre-carga automática de la grúa en la apertura del formulario de report diario.
  - **[PWA / REPORT DIARIO - REQ-1001] Erradicación de Odómetro y Flujo Multi-Día (`ReportDiarioIzaje.vue`):**
    - Erradicación total de inputs y fotografías de odómetro en faena (Momento 1 y Momento 2), eliminando fricción con el supervisor/mandante en obra que solo fiscaliza horas de grúa.
    - Soporte multi-día para Día > 1: el equipo pernocta en la obra y no registra desplazamiento cinemático; el operador cuenta con botón de inicio rápido que solo estampa la hora de inicio y hereda automáticamente el horómetro de superestructura del día previo sin requerir fotografías obligatorias de inicio.
  - **[PWA / CONSOLA MAESTRA - REQ-1001] Desbloqueo Condicional de Retorno (`Surveys.vue`):**
    - `proximaAccionFlujo` y `estadoPaso3ViajeRetorno` mantienen el Retorno a Base en estado de espera en días intermedios (`dia_a_reportar < dias_planificados`), habilitando el Retorno únicamente al concluir el último report planificado.

## [Portal Web GSP] - Versión 1.0.97
- **Ambiente:** `prod` & `dev`
- **Fecha de Despliegue:** 2026-10-06 14:30:00 (-03:00)
- **Ruta de Despliegue Dev:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Ruta de Despliegue Prod:** `/var/www/html/lg-gsp-prod` (URL: `https://servidor.leanglobal.cl/lg-gsp-prod/`)
- **Requerimientos Asociados:** `REQ-1000`
- **Especificación Técnica:** Cierre de Brecha Operacional E2E: Ingesta Automática de Horas Manuales desde Torre de Control a Report Diario (`tedp_reporte_avance`), Normalización de Evidencias Físicas Escaneadas/Fotográficas en Pestaña 6 CRM, Visualización en Visor Digital y Proyección Fluida de Jornadas de Izaje a Mesa ITS (`controlVivoController.js`, `reportDiarioController.js`, `reportDiarioRoutes.js`, `itsController.js`, `GestorOportunidades.vue`, `ModalVisorReport.vue`)
- **Detalle de Mejoras y Cambios:**
  - **[BACKEND / TORRE - REQ-1000] Ingesta Automática y Upsert en Reporte Diario (`controlVivoController.js`):**
    - Ante edición manual de `REPORT_INICIO` o `REPORT_TERMINO` en Torre de Control sin reporte previo, se ejecuta `UPSERT` en `tedp_reporte_avance` calculando `horas_operadas`, `horas_facturables` y `horas_sobretiempo`, asignando token oficial `REG-${id_proyecto}-D${diaCorr}-${random}`, estado `REGULARIZADO_MANUAL`, y metadata `requiere_evidencia_fisica = true`.
    - Corrección de sincronización de `SALIDA_BASE` y `LLEGADA_FAENA` hacia `tequ_log_desplazamiento` (eliminando dependencia de tabla inexistente `tvia_viaje`).
  - **[BACKEND / ARCHIVOS - REQ-1000] Normalización de Evidencias Físicas y Regularización (`reportDiarioController.js` & `reportDiarioRoutes.js`):**
    - Nuevo endpoint `POST /api/operaciones/report/:id/adjuntar-respaldo-fisico`: recibe archivo escaneado o foto (PDF, PNG, JPG), guarda en storage con tipo `REPORT_FISICO_RESPALDO` en `tfmg_file`, vincula `id_doc_pdf`, pasa el reporte a `VALIDADO_ANALISTA` y `evidencia_fisica_adjunta = true`.
    - Nuevo endpoint `POST /api/operaciones/report/regularizar-manual`: permite cargar una jornada física completa desde el CRM con horas, horómetros y documento adjunto.
  - **[BACKEND / ITS - REQ-1000] Proyección a Mesa ITS (`itsController.js`):**
    - Mapeo de reportes regularizados como jornadas con `tipo_respaldo = 'FISICO_MANUAL'` y `url_comprobante = '/api/v1/storage/view/' + id_doc_pdf`, garantizando que la grúa aparezca en la grilla valorizada respetando la tarifa de la cotización ($500.000/hr) junto a los fletes.
  - **[FRONTEND / CRM - REQ-1000] Pestaña 6 y Visor de Report (`GestorOportunidades.vue` & `ModalVisorReport.vue`):**
    - Botón `[ ➕ Regularizar Reporte Físico ]` en Pestaña 6 para registro manual de reportes.
    - Badges de estado en tabla: `📄 Doc Físico OK` (verde), `⚠️ Regularizado Manual` (ámbar si falta evidencia), `✅ Validado FES` y `⏳ Pendiente Terreno`.
    - Acciones de fila: botón `[ 📎 Adjuntar Doc ]` con modal interactivo para subir el respaldo escaneado firmado por el mandante, y botón `[ 📄 Doc ]` para visualizar el documento directamente.
    - Soporte completo en `ModalVisorReport.vue` para visualizar reportes regularizados con su respaldo documental.

## [Portal Web GSP] - Versión 1.0.96
- **Ambiente:** `prod` & `dev`
- **Fecha de Despliegue:** 2026-10-06 13:30:00 (-03:00)
- **Ruta de Despliegue Dev:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Ruta de Despliegue Prod:** `/var/www/html/lg-gsp-prod` (URL: `https://servidor.leanglobal.cl/lg-gsp-prod/`)
- **Requerimientos Asociados:** `REQ-999`
- **Especificación Técnica:** Manejo de Excepciones Operacionales: Torre de Control ➔ Mesa ITS ➔ Liquidación EDP, Vías A y B, Sello PDF Oficial y Portal de Documentación (`ControlOperativoVivo.vue`, `ModalITS.vue`, `itsPdfService.js`, `centro_documentacion_gsp.html`, `politica_manejo_excepciones_gsp.html`)
- **Detalle de Mejoras y Cambios:**
  - **[WEB / TORRE - REQ-999] Marcaje Visual de Regularización en Torre de Control (`ControlOperativoVivo.vue`):**
    - Identificación automática de hitos modificados manualmente sin telemetría ni report móvil (`act.override && !act.hora_real_original`).
    - Despliegue de insignia de alerta `⚠️ Req. Regularización` junto al engranaje de configuración para visibilidad inmediata de Yiara.
    - Envío de `{ requiere_regularizacion: true }` en el payload de `POST /operaciones/control-vivo/override-hito`.
  - **[WEB / ITS - REQ-999] Vías Alternativas de Liquidación en Mesa ITS (`ModalITS.vue`):**
    - Botones de acción dedicados: `[📄 + Doc Físico (Vía A)]` (`agregarJornadaDocFisico`) para adjuntar respaldo escaneado o físico y `[⚖️ + Piso Mínimo (Vía B)]` (`agregarJornadaPisoMinimo`) para invocar cobro por standby o piso garantizado.
    - Badges cromáticos diferenciados en grilla de jornadas: `🟢 FES` (Terreno digital), `📄 Doc Físico` (Regularizado Vía A) y `⚖️ Piso Mín.` (Vía B contractual).
  - **[BACKEND - REQ-999] Sello Formal en PDF Oficial ITS (`itsPdfService.js`):**
    - Renderizado de estampas de auditoría: `[📄 DOC FÍSICO REGULARIZADO]` con cita al folio o anexo de respaldo, o `[⚖️ PISO MÍNIMO CONTRACTUAL (STANDBY)]` citando cláusula de horas mínimas contractuales.
  - **[DOCUMENTACIÓN - REQ-999] Centro de Documentación y Política Nº 04:**
    - Despliegue del portal centralizado `centro_documentacion_gsp.html` y la Política de Manejo de Excepciones `politica_manejo_excepciones_gsp.html` bajo estándar formal de roles y cargos.

## [Portal Web GSP] - Versión 1.0.95
- **Ambiente:** `prod` & `dev`
- **Fecha de Despliegue:** 2026-10-06 10:15:00 (-03:00)
- **Ruta de Despliegue Dev:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Ruta de Despliegue Prod:** `/var/www/html/lg-gsp-prod` (URL: `https://servidor.leanglobal.cl/lg-gsp-prod/`)
- **Requerimientos Asociados:** `REQ-998`
- **Especificación Técnica:** Simplificación y Unificación de Flujo en Terreno PWA: Consola Maestra 1-2-3 (Viaje Ida ➔ Report Faena ➔ Retorno a Base), Detección de Jornada en Curso y Erradicación de Quiebres UX (`Surveys.vue`, `ViajeConductor.vue`, `ReportDiarioIzaje.vue`, `reportDiarioController.js`, `viajeModel.js`)
- **Detalle de Mejoras y Cambios:**
  - **[PWA - REQ-998] Consola Maestra de Terreno Unificada (`Surveys.vue`):**
    - Unificación de las tarjetas separadas y desarticuladas ("Registro de Viaje" y "Report Diario") en una única **Consola de Flujo Continuo del Servicio Activo**.
    - Stepper didáctico 1-2-3 con micro-estados visuales: `[1. Viaje a Faena] ➔ [2. Report Faena] ➔ [3. Retorno Base]`, indicando con íconos y contrastes cromáticos el estado de cada etapa (Pendiente, En Ruta, Arribado/Firmado).
    - Botón de Acción Rápida Único ("👉 TU PRÓXIMA ACCIÓN"): Botón de 58px de altura con texto inequívoco que le dice al operador exactamente qué hacer en cada instante (Iniciar Viaje, Registrar Llegada, Iniciar Jornada de Faena, Finalizar & Firmar Report, o Iniciar Viaje de Retorno).
    - Selector compacto para alternar entre OTs en caso de que el operador cuente con más de una orden activa.
  - **[WEB / PWA - REQ-998] Hoja de Conductor y Cierres de Traslado (`ViajeConductor.vue`):**
    - Distinción nítida entre Arribo a Faena (Ida) y Arribo a Base Central San Pablo (Retorno).
    - En Arribo a Faena: Banner verde `🏁 Traslado Arribado a Faena` y botón principal `[ 📋 PASO 2: INICIAR REPORT DIARIO DE FAENA ➔ ]`, acompañado de botón de navegación a la Home.
    - En Arribo a Patio Base San Pablo: Erradicación del botón erróneo de report diario; pantalla de confirmación triunfal `🏁 Retorno a Base Central San Pablo Concluido`, equipo en estado `DISPONIBLE` y botón directo `[ 🏠 VOLVER A MIS SERVICIOS (MENÚ PRINCIPAL) ➔ ]`.
    - Enrutamiento dinámico `urlHomePwa` respetando prefijos de ambientes DEV y PROD sin pérdida de sesión.
  - **[PWA - REQ-998] Modal de Término de Faena e Inicio de Retorno (`ReportDiarioIzaje.vue`):**
    - Incorporación de botón secundario de retorno seguro al Menú Principal en el diálogo modal de confirmación de última jornada y apertura de retorno.
  - **[BACKEND - REQ-998] Auditoría de Jornadas y Priorización de Viajes (`reportDiarioController.js` & `viajeModel.js`):**
    - Endpoint `/reports/usuario/pendientes`: Detección en tiempo real de reportes con `estado_reporte = 'JORNADA_EN_CURSO'` para retornar flag `jornada_en_curso: true/false`, permitiendo a la UI conmutar instantáneamente entre "Iniciar Jornada" y "Finalizar & Firmar con Mandante".
    - `viajeModel.getViajeActivoPorUsuario`: Implementación de ordenamiento ponderado `CASE`, priorizando viajes de retorno y de ida pendientes o en ruta sobre registros históricos concluidos.

## [Portal Web GSP] - Versión 1.0.94
- **Ambiente:** `prod` & `dev`
- **Fecha de Despliegue:** 2026-10-06 10:00:00 (-03:00)
- **Ruta de Despliegue Dev:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Ruta de Despliegue Prod:** `/var/www/html/lg-gsp-prod` (URL: `https://servidor.leanglobal.cl/lg-gsp-prod/`)
- **Requerimientos Asociados:** `REQ-997`
- **Especificación Técnica:** Operaciones Críticas: Enrolamiento Rápido de Rigger Externo en Asignación de Recursos (`GestorOportunidades.vue`) y Corrección/Carga Manual de Horas de Hitos en Torre de Control en Vivo (`ControlOperativoVivo.vue` & `controlVivoController.js`)
- **Detalle de Mejoras y Cambios:**
  - **[CASO 1 / REQ-997] Enrolamiento Rápido de Rigger Externo:**
    - Se agregó el botón `[➕ Ext]` junto al selector de Rigger en la pestaña de Asignación de Recursos OT.
    - Se implementó mini-modal flotante con captura de Nombre, RUT, Móvil/WhatsApp y Empresa Proveedora.
    - Nuevo endpoint backend `POST /api/acreditacion/personal/externo` que registra al especialista en `tsec_users` con flag `is_externo: true`, rol `Rigger`, lo autoselecciona de inmediato y lo sincroniza en `usuarios.value` y `tpry_rel_persona`.
    - Distinción visual con badge `🏢 EXT` para personal subcontratado.
  - **[CASO 2 / REQ-997] Corrección y Carga Manual de Horas de Hitos en Control en Vivo:**
    - Soporte interactivo inline en cada fila de actividad planificada en la tarjeta de `ControlOperativoVivo.vue`.
    - Yiara y Administradores pueden hacer clic sobre `--:--` o el botón lápiz `✏️` para ingresar la hora real (`HH:mm`) y confirmarla con `[✓]`.
    - Nuevo endpoint backend `POST /api/operaciones/control-vivo/override-hito` que persiste el ajuste en `tpry_proyecto.json_field->'control_vivo_overrides'`, sincroniza marcas en `tvia_viaje` / `tedp_reporte_avance` y recalcula los semáforos al instante sin matar ni interrumpir la PWA del operador en terreno.

## [Portal Web GSP] - Versión 1.0.93
- **Ambiente:** `prod` & `dev`
- **Fecha de Despliegue:** 2026-10-05 22:45:00 (-03:00)
- **Ruta de Despliegue Dev:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Ruta de Despliegue Prod:** `/var/www/html/lg-gsp-prod` (URL: `https://servidor.leanglobal.cl/lg-gsp-prod/`)
- **Requerimientos Asociados:** `REQ-996`
- **Especificación Técnica:** Control y Usabilidad del Estructurador Comercial: Candado de Distancia, Reubicación de Agregar Línea, Inmutabilidad en Etapas Concluidas y Botones Contextuales de Aplicación de Casos (`GestorOportunidades.vue`)
- **Detalle de Mejoras y Cambios:**
  - **[WEB - REQ-996] Candado Duro de Casos según Distancia:**
    - Bloqueo determinista de Casos 1 y 2 (Régimen Urbano $\le 30$ km) cuando la distancia a faena es mayor a 30 km (Régimen Rural), y viceversa para Casos 3 y 4.
    - Se agregaron guardias lógicas en `seleccionarYAplicarCaso` e inhabilitación física de clics (`cursor-not-allowed`) para evitar selecciones erróneas.
  - **[WEB - REQ-996] Reubicación de "+ Agregar Línea":**
    - Se retiró el botón del encabezado superior `Líneas de Servicio a Cotizar` y se integró directamente en la franja horizontal de acción operativa (encima de la tabla de servicios), con fondo índigo destacado y alineación ergonómica.
  - **[WEB - REQ-996] Inmutabilidad Estricta de Preventa Comercial en Etapas 3+ y 5:**
    - Se incorporó la clase `pointer-events-none opacity-80 select-none` en los `fieldset` comerciales de las columnas izquierda y derecha, asegurando que tablas, botones y tarjetas no reciban clics cuando el proyecto está en Operaciones (`isModoOperaciones`).
    - Se implementaron guardias estrictas en `agregarLinea`, `eliminarLinea`, `seleccionarYAplicarCaso` y `aplicarConfiguracionCaso` para impedir mutaciones desde cualquier evento.
  - **[WEB - REQ-996] Eliminación de "Re-Aplicar Configuración" y Botones Individuales por Tarjeta:**
    - Se eliminó el botón ambiguo `[⚡ Re-Aplicar Configuración Caso X]` de la franja horizontal.
    - Cada una de las 5 tarjetas de caso ahora incorpora en su esquina inferior derecha un botón explícito: `[⬇️ Aplicar Caso]` cuando está disponible, o `[✓ Caso Activo]` cuando ya está seleccionado.

## [Portal Web GSP] - Versión 1.0.92
- **Ambiente:** `prod` & `dev`
- **Fecha de Despliegue:** 2026-10-05 20:50:00 (-03:00)
- **Ruta de Despliegue Dev:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Ruta de Despliegue Prod:** `/var/www/html/lg-gsp-prod` (URL: `https://servidor.leanglobal.cl/lg-gsp-prod/`)
- **Requerimientos Asociados:** `REQ-995`
- **Especificación Técnica:** Corrección de Falsos Positivos en Validación & Auditoría Diff de Requerimientos Operativos (GestorOportunidades.vue)
- **Detalle de Mejoras y Cambios:**
  - **[WEB - REQ-995] Normalización de Unidades de Traslado (`GestorOportunidades.vue`):**
    - Se incorporó soporte explícito para unidades compuestas `'TRASLADO IDA'` y `'TRASLADO IDA/VUELTA'` en el mapeador de carga de proyectos (`cargarProyecto`), evitando la mutación a `'Valor Fijo'` o `'Traslado'` genérico.
    - Se implementó normalización insensible a caracteres especiales y espacios en `hasDiff('equipo_unidad')`, eliminando falsas observaciones en traslados cotizados originalmente.
  - **[WEB - REQ-995] Reconciliación de Líneas Originales de Preventa (`isOriginalLine`):**
    - Se extendió la verificación de líneas originales incorporando como respaldo canónico el arreglo de `crm_v1.lineas_servicio` de la oportunidad comercial, garantizando que líneas de personal certificado (Rigger, Prevencionista) no se clasifiquen como "Nueva Línea Operativa" ni disparen falsas observaciones cuando no han sufrido alteraciones.

## [PWA, Backend API, Base de Datos & Web] - Versión 1.0.91
- **Ambiente:** `prod` & `dev`
- **Fecha de Despliegue:** 2026-10-05 16:15:00 (-03:00)
- **Ruta de Despliegue Prod:** `/var/www/html/lg-gsp-prod` (URL: `https://servidor.leanglobal.cl/lg-gsp-prod/`)
- **PWA Prod:** `/var/www/html/pwa-gsp-prod` (URL: `https://servidor.leanglobal.cl/pwa-gsp-prod/`)
- **Ruta de Despliegue Dev:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **PWA Dev:** `/var/www/html/pwa-gsp-dev` (URL: `https://servidor.leanglobal.cl/pwa-gsp-dev/`)
- **Requerimientos Asociados:** `REQ-993`
- **Especificación Técnica:** Evidencias Fotográficas Separadas de Horómetro y Odómetro en Report Diario Móvil (PWA) + Simulador Web Interactivo de Cotización (Spec 64)
- **Detalle de Mejoras y Cambios:**
  - **[PWA - REQ-993] Registro y Fotos Separadas de Horómetros y Odómetros (`ReportDiarioIzaje.vue`):**
    - Se incorporaron slots de captura fotográfica e inputs numéricos completamente independientes tanto en el **Momento 1 (Inicio de Jornada en Faena)** como en el **Momento 2 (Término de Jornada)**.
    - Se resolvió la limitación física de terreno donde el horómetro (horas de motor/torreta) y el odómetro (tacógrafo de cabina en km) están en consolas físicamente separadas.
    - Botones dedicados: `📸 Tomar Foto Horómetro Superestructura` (Obligatoria) y `📸 Tomar Foto Odómetro Chasis` (con validación reactiva obligatoria si se registra kilometraje).
    - Mantenida la foto de horómetro de chasis para equipos bimotor.
  - **[BACKEND - REQ-993] Persistencia y Homologación de Evidencias (`reportDiarioController.js`):**
    - Ingesta y almacenamiento de `foto_odometro_inicio`, `foto_odometro_termino`, `odometro_inicio` y `odometro_termino` en endpoints `POST /operaciones/report/inicio-jornada` y `POST /operaciones/report/guardar`.
    - Consulta reactiva en `getReportsPorProyecto` y `getReportContexto` para precarga en caso de reapertura o contingencia.
  - **[BASE DE DATOS - REQ-993] DDL en PostgreSQL DEV y PROD:**
    - Columnas `foto_odometro_inicio TEXT` y `foto_odometro_termino TEXT` creadas y comentadas en `sch_leangsp.tedp_reporte_avance` y `sch_leangsp_prod.tedp_reporte_avance`.
  - **[WEB - SIMULADOR INTERACTIVO] Walkthrough Interactivo de Generación de Cotizaciones:**
    - Generación del artefacto interactivo `simulador_cotizacion_web.html` y publicación en `ejecucion/frontend/public/simulador_cotizacion.html` con cursor virtual animado, typing realista, selección de grúa en estructurador comercial y renderizado visual del PDF formal de 5 días hábiles.

## [PWA, Portal Web GSP y Nginx] - Versión 1.0.86
- **Ambiente:** `prod` & `dev`
- **Fecha de Despliegue Producción:** 2026-10-05 01:20:00 (-03:00)
- **Fecha de Despliegue Dev:** 2026-10-05 01:20:00 (-03:00)
- **Ruta de Despliegue Prod:** `/var/www/html/lg-gsp-prod` (URL: `https://servidor.leanglobal.cl/lg-gsp-prod/`)
- **PWA Prod:** `/var/www/html/pwa-gsp-prod` (URL: `https://servidor.leanglobal.cl/pwa-gsp-prod/`)
- **Ruta de Despliegue Dev:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **PWA Dev:** `/var/www/html/pwa-gsp-dev` (URL: `https://servidor.leanglobal.cl/pwa-gsp-dev/`)
- **Requerimiento Backlog:** `REQ-045`
- **Especificación Técnica:** Corrección de Enrutamiento PWA a Hoja de Ruta de Conductor y Desacoplamiento de Estados de Despacho
- **Detalle de Mejoras y Cambios (Resolución del Disconnect PWA ➔ Web):**
  - **[BUGFIX/PWA] Dinamización de Enlace de Viaje en PWA (`Surveys.vue:893-898`):**
    - Se corrigió `abrirViajeNativo(token)` que redirigía estáticamente a `${baseOrigin}/lg-gsp-dev/viaje/${token}` incluso cuando el usuario operaba en la PWA de producción (`/pwa-gsp-prod/`).
    - Ahora detecta dinámicamente el prefijo de ambiente (`/pwa-gsp-prod` o `/lg-gsp-prod`) y redirige hacia `${baseOrigin}/lg-gsp-prod/viaje/${token}`, garantizando que las peticiones HTTP (`/operaciones/viaje/:token/salida`) se ejecuten contra el backend y base de datos de producción (`sch_leangsp_prod`).
  - **[BUGFIX/NGINX] Redirección Global de Rutas de Viaje Móvil (`/etc/nginx/default.d/base.conf`):**
    - Se corrigió la regla `location /viaje/` en Nginx que redirigía con código HTTP 301 permanente hacia `/lg-gsp-dev/viaje/$1`.
    - Actualizada para redirigir limpiamente hacia `/lg-gsp-prod/viaje/$1`.
  - **[BUGFIX/WEB] Claridad Visual de Estados y Odómetros en Despacho (`GestorOportunidades.vue:2011-2035`):**
    - Se desacopló la lógica del badge de viaje: si el convoy fue asignado en patio pero el conductor aún no registra odómetro de salida (`estado_trayecto === 'ASIGNADO'`), se visualiza `🟡 SALIDA PENDIENTE` en vez del falso `🔵 EN RUTA` parpadeante.
    - Se corrigió el placeholder `|| 0` por `!= null ? val : '---'` en odómetros y horómetros, eliminando la confusa cifra de 0 KM previa a la salida.
    - El chip de PIN ahora valida la presencia real de `pin_hash` o `km_inicial` (`🔐 PIN Validado ✅` vs `🔐 PIN Pendiente`), eliminando el texto estático engañoso.

## [Portal Web GSP, PWA y Backend API] - Versión 1.0.85
- **Ambiente:** `prod` & `dev`
- **Fecha de Despliegue Producción:** 2026-10-05 00:40:00 (-03:00)
- **Fecha de Despliegue Dev:** 2026-10-05 00:40:00 (-03:00)
- **Ruta de Despliegue Prod:** `/var/www/html/lg-gsp-prod` (URL: `https://servidor.leanglobal.cl/lg-gsp-prod/`)
- **Backend Servicio Prod:** `lean-services-gsp-prod` (PM2 ID 13, puerto 3016)
- **Ruta de Despliegue Dev:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Backend Servicio Dev:** `lean-services-gsp` (PM2 ID 10, puerto 3006)
- **PWA Prod:** `/var/www/html/pwa-gsp-prod` (URL: `https://servidor.leanglobal.cl/pwa-gsp-prod/`)
- **PWA Dev:** `/var/www/html/pwa-gsp-dev` (URL: `https://servidor.leanglobal.cl/pwa-gsp-dev/`)
- **Requerimiento Backlog:** `REQ-044`
- **Especificación Técnica:** Auditoría Exhaustiva de URLs, Endpoints y Storage Paths (Limpieza Total de Hardcoding)
- **Detalle de Mejoras y Cambios (Zero Hardcoding & Total Dynamic Routing):**
  - **[FRONTEND] Limpieza y Dinamización de Enlaces y Endpoints:**
    - `ModalCaratulaEDP.vue`: Reemplazadas URLs fijas `servidor.leanglobal.cl/lg-gsp` por llamadas directas con `apiAxios.post('/operaciones/edp/firmar-comercial')` y resolución dinámica de dossier PDF y archivos adjuntos según el entorno activo (`/lg-gsp-prod/api` vs `/lg-gsp-dev/api`).
    - `ModalITS.vue`: Función `resolverUrlArchivo` dinamizada para usar el prefijo del ambiente activo (`/lg-gsp-prod` o `/lg-gsp-dev`), eliminando fallback fijo a `lg-gsp-dev`.
    - `ModalMapaViaje.vue`: Enlace a "Abrir Hoja Conductor" parametrizado con `urlHojaConductor` dinámico (`/lg-gsp-prod/viaje/:token` en producción).
    - `AcreditacionDrawer.vue`: Eliminadas peticiones crudas a `lg-gsp/api`; reemplazadas por `apiAxios.get` y `apiAxios.put` con autenticación y enrutamiento dinámico.
    - `GestorOportunidades.vue`: 
      - Despacho de WhatsApp dinamizado con `wspBase` (`/lg-gsp-prod/whatsapp/enviar` en producción y `/lg-gsp-dev/whatsapp/enviar` en desarrollo).
      - Enlaces de hoja de viaje de conductor (`getLinkViajeOperador`, `abrirModalDespachoWhatsApp`, `copiarEnlaceViaje`, `abrirWebViaje`) dirigidos dinámicamente según el entorno.
      - Descarga de PDF de EDP (`descargarDossierPdfEDP`) y enlaces en listados de OT migrados a resolución canónica `getFullStaticUrl`.
    - `Vista360.vue`: Generación de código QR para equipos dirigida dinámicamente a `/lg-gsp-prod/equipo/:patente` en producción.
    - `ListadosMinsal.vue` y `ListadosRecss.vue`: Eliminadas URLs residuales hacia `transmac-dev`; fotos vinculadas al backend activo mediante `apiAxios.defaults.baseURL`.
  - **[BACKEND] Dinamización de Rutas de Validación, PDF y Almacenamiento:**
    - `archivoController.js`: Validación de documentos (`validacionUrl`) y fallback de carpeta pública parametrizados según `process.env.APP_ENV` y `process.cwd()`.
    - `itsController.js`: `validacionUrl` dinamizada hacia `/lg-gsp-prod/validador-doc` o `/lg-gsp-dev/validador-doc`.
    - `reportDiarioController.js`: `validacionUrl` y `linkPdfCompleto` generados dinámicamente con prefijo de entorno y endpoint canónico `/api/archivo/ver/:id_doc`.
    - `reportDiarioPdfService.js`: Fallback de validación TSA en pie de página ajustado dinámicamente según `APP_ENV`.
    - `estadoPagoController.js`: URL de PDF de EDP generada con prefijo correspondiente al entorno.
    - `exportService.js`: `resolveBaseWebUrl()` parametrizado según `APP_ENV`.
    - `proyectoModel.js` e `itsPdfService.js`: Detección de carpeta `public` para logos priorizando `process.cwd()` de la instancia en ejecución.
    - `storageConfig.js`: Candidatos de directorios para búsqueda de archivos actualizados para incluir `process.cwd()/public`.
    - `notificacionService.js`: Endpoint de fallback HTTPS para WhatsApp ajustado a `/lg-gsp-prod/whatsapp/enviar` en producción.
    - `signatureController.js`: `VALIDATION_URL` dinamizada con `envPrefix`.
  - **[PWA] Aislamiento de Ambiente y Dinamismo en Cliente Móvil:**
    - `services/api.js`: Implementado `resolveApiBase()` dinámico que detecta automáticamente si la PWA se ejecuta bajo `/pwa-gsp-prod/` o `/pwa-gsp-dev/`, garantizando que las llamadas a la API siempre coincidan con el entorno servido sin depender de variables fijas.
    - `App.vue`: Watcher de conectividad ajustado con la misma resolución dinámica.
    - `.env.production` y `.env.prod`: Configurados formalmente para apuntar a producción (`/pwa-gsp-prod/` y `/lg-gsp-prod/api`, con `VUE_APP_TENANT_CODE=gsp`).
    - `EquiposMoviles.vue`: Eliminado fallback hardcodeado a `pwa-transmac-dev`; previsualización de archivos migrada a `/archivo/ver/:id`.
    - `Inspeccion.vue` y `useFlujoAprobacion.js`: Sustituido código duro `'transmac'` y usuario fijo `1` por `process.env.VUE_APP_TENANT_CODE || 'gsp'` y usuario autenticado en sesión.

## [Portal Web GSP, Base de Datos y Backend API] - Versión 1.0.84
- **Ambiente:** `prod` & `dev`
- **Fecha de Despliegue Producción:** 2026-10-05 00:15:00 (-03:00)
- **Fecha de Despliegue Dev:** 2026-10-05 00:15:00 (-03:00)
- **Ruta de Despliegue Prod:** `/var/www/html/lg-gsp-prod` (URL: `https://servidor.leanglobal.cl/lg-gsp-prod/`)
- **Backend Servicio Prod:** `lean-services-gsp-prod` (PM2 ID 13, puerto 3016)
- **Ruta de Despliegue Dev:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Backend Servicio Dev:** `lean-services-gsp` (PM2 ID 10, puerto 3006)
- **Requerimiento Backlog:** `REQ-043`
- **Especificación Técnica:** Gobernanza RBAC y Protocolo de Notificaciones
- **Detalle de Mejoras y Cambios (Corrección de Destinatario Omar Ghiselini y Aislamiento de Almacenamiento):**
  - **[BD/RBAC] Corrección de Roles y Creación de Usuario Omar Ghiselini:**
    - Se identificó que `OMAR SOFFIA REYES` (user 46) es un operador de grúa (`cargo: "Operador"`). Se le retiró el rol `Admin` y se le asignó el rol `GSP_EJEC` (Operador).
    - Se creó/activó a `Omar Ghiselini` (`omar.ghiselini@arriendosanpablo.cl` / `omar.ghisellini@arriendosanpablo.cl`) con cargo `Director General` y rol `Admin` tanto en `sch_leangsp_prod` como en `sch_leangsp`.
  - **[FRONTEND/NOTIFICACIONES] Actualización de Propuestas de Envío:**
    - En `ModalEnviarCotizacion.vue`, se reemplazó cualquier sugerencia de Omar Soffia por **Omar Ghiselini (Director)**. Al consultar dinámicamente los administradores por API, ahora se propone de forma nativa a Omar Ghiselini.
    - En `GestorOportunidades.vue`, se actualizaron los destinatarios institucionales en copia a `omar.ghiselini@arriendosanpablo.cl`.
  - **[STORAGE/BACKEND] Aislamiento Estricto de Almacenamiento:**
    - Corregido `storageConfig.js` para respetar `process.env.APP_ENV` en lugar de caer en el fallback `'dev'`.
    - Documentos generados en producción ahora se almacenan bajo `/u05/LeanDocs/GSP/prod/...` y se sirven bajo `https://servidor.leanglobal.cl/lg-gsp-prod/api/archivo/ver/:id_doc`.

## [Portal Web GSP y Backend API] - Versión 1.0.81
- **Ambiente:** `prod` & `dev`
- **Fecha de Despliegue Producción:** 2026-10-04 18:30:00 (-03:00)
- **Fecha de Despliegue Dev:** 2026-10-04 18:30:00 (-03:00)
- **Ruta de Despliegue Prod:** `/var/www/html/lg-gsp-prod` (URL: `https://servidor.leanglobal.cl/lg-gsp-prod/`)
- **Backend Servicio Prod:** `lean-services-gsp-prod` (PM2 ID 13, puerto 3016)
- **Ruta de Despliegue Dev:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Backend Servicio Dev:** `lean-services-gsp` (PM2 ID 10, puerto 3006)
- **Requerimiento Backlog:** `REQ-042`
- **Especificación Técnica:** `.agents/specs/52_notificaciones_omnichannel_deep_linking_spec.md` y `.agents/specs/63_control_operativo_vivo_hibrido_spec.md`
- **Detalle de Mejoras y Cambios (Parametrización Estricta de Ambiente en Notificaciones y WhatsApp):**
  - **[BACKEND/PARAMETRIZACIÓN] Discriminación Canónica de Entorno en `notificacionService.js`:**
    - Detección de ambiente `esAmbienteProduccion()` basada en `APP_ENV === 'prod'`, `NODE_ENV === 'production'` o esquema `sch_leangsp_prod`.
    - URLs canónicas ajustadas a `/lg-gsp-prod` y `/pwa-gsp-prod` en producción, y `/lg-gsp-dev` y `/pwa-gsp-dev` en desarrollo.
    - Inyección automática del prefijo `🟡 [DEV / PRUEBAS]` en el asunto de correos y `🟡 *[SIMULACIÓN DEV / PRUEBAS]*` al inicio de mensajes de WhatsApp en desarrollo para evitar movilizaciones o reportes erróneos en terreno.
    - Dinamización del esquema `${SCHEMA}.tnot_notification_log` en el registro de auditoría transaccional.
  - **[BACKEND/AUDITORÍA] Parametrización en `slaAuditorService.js`:**
    - Generación de Deep Link contextual hacia la Torre de Control mediante `notificacionService.construirDeepLink({ ruta: 'torre' })`, eliminando URL fija a DEV.
    - Dinamización del esquema `${SCHEMA}.tedp_reporte_avance` en la consulta del auditor de SLA.
  - **[FRONTEND/PARAMETRIZACIÓN] Enlace Directo a Operador en `ControlOperativoVivo.vue`:**
    - El enlace directo de WhatsApp (`https://wa.me/...`) detecta el entorno de ejecución (`-dev` o `localhost`) e inyecta `🟡 [PRUEBAS DEV / NO REAL]` al mensaje preformateado.
  - **[FRONTEND/PARAMETRIZACIÓN] Hoja de Ruta en `ModalDespachoWhatsApp.vue`:**
    - La URL de la hoja de ruta conmuta dinámicamente entre `/lg-gsp-prod/viaje/` y `/lg-gsp-dev/viaje/` según la ruta activa.
    - Inyección de advertencia de pruebas en el texto de recordatorio y despacho para entornos de desarrollo.

---

## [Portal Web GSP y Backend API] - Versión 1.0.80
- **Ambiente:** `prod` & `dev`
- **Fecha de Despliegue Producción:** 2026-10-04 18:05:00 (-03:00)
- **Fecha de Despliegue Dev:** 2026-10-03 16:15:00 (-03:00)
- **Ruta de Despliegue Prod:** `/var/www/html/lg-gsp-prod` (URL: `https://servidor.leanglobal.cl/lg-gsp-prod/`)
- **Backend Servicio Prod:** `lean-services-gsp-prod` (PM2 ID 13, puerto 3016)
- **Ruta de Despliegue Dev:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Backend Servicio Dev:** `lean-services-gsp` (PM2 ID 10, puerto 3006)
- **Requerimiento Backlog:** `REQ-042`
- **Especificación Técnica:** `.agents/specs/63_control_operativo_vivo_hibrido_spec.md`
- **Detalle de Mejoras y Cambios (Soporte Multi-Equipo en Control Operativo en Vivo con la OT como Driver):**
  - **[ARQUITECTURA/DECISIÓN] La OT como Driver Unificado:**
    - Se preserva la Orden de Trabajo (OT) como entidad principal de monitoreo en el tablero de Control Operativo en Vivo, evitando la dispersión de tarjetas y manteniendo el agrupador comercial y operacional.
  - **[FEAT/UI] Selector Interactivo de Flota Asignada en Tarjeta y Drawer (`ControlOperativoVivo.vue`):**
    - Para OTs que involucran múltiples equipos (ej.: grúas telescópicas + camiones pluma + camas bajas + escoltas, como en OT 98 con 4 máquinas y OT 76 con 3 máquinas), la tarjeta incorpora una botonera de píldoras interactivas con ícono por tipo de máquina (`🚜` Izaje / `🚛` Transporte), código de patente/modelo y micro-semáforo individual de estado.
    - Las OTs mono-equipo (caso estándar) se mantienen 100% limpias sin selectores redundantes.
    - Al hacer click en cualquier máquina de la flota asignada, la tarjeta y el Drawer de Timeline Intradía conmutan en tiempo real:
      1. El nombre completo y modelo del equipo.
      2. El operador o chofer asignado con su botón directo de WhatsApp (`https://wa.me/...`) y mensaje contextualizado con la máquina y la OT.
      3. La mini-franja multi-día `[R][R][▶][ ][FIN]` con el contador de reportes de esa máquina.
      4. El desglose detallado de actividades Plan vs Real de esa máquina específica.
  - **[BACKEND/MULTI-EQUIPO] Ingesta y Rollup de Flota en Endpoint (`controlVivoController.js`):**
    - Ingesta combinada de flota desde `crm_v1.lineas_servicio` y `sch_leangsp.tpry_rel_equipo` (precargada en batch por proyecto).
    - Resolución individual del operador asignado (`operador_asignado_id`, `tripulacion_asignada` y catálogo de usuarios).
    - Discriminación inteligente de ciclo operativo (`esEquipoFaena`): Grúas y equipos de izaje evalúan reports de terreno (`REPORT_INICIO` y `REPORT_TERMINO`); equipos de transporte evalúan ciclo de desplazamiento (`INSPECCION_PATIO`, `SALIDA_BASE`, `LLEGADA_FAENA`, `VIAJE_RETORNO`) sin disparar falsas alarmas de reporte de inicio.
    - Rollup del semáforo global de la OT (`estado_global`) tomando la peor condición de sus máquinas (`PRI_SEMAFORO`).
    - Alertas in-web enriquecidas con la patente del equipo afectado (`OT (PATENTE): mensaje`).
  - **[FEAT/SEARCH] Búsqueda Global en Flota Completa:**
    - El buscador superior de la vista ahora filtra coincidencias no solo por OT o cliente, sino también buscando en las patentes, modelos y nombres de operadores de todos los equipos asignados a la OT.

---

## [Portal Web GSP y Backend API] - Versión 1.0.79
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-10-03 15:30:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Backend Servicio:** `lean-services-gsp` (PM2 ID 10, puerto 3006)
- **Requerimiento Backlog:** `REQ-042`
- **Especificación Técnica:** `.agents/specs/63_control_operativo_vivo_hibrido_spec.md`
- **Detalle de Correcciones y Optimizaciones (Resolución de Operador, Grúa, Reportes y Candado en Control Vivo):**
  - **[BACKEND/FIX] Remoción del Filtro Destructivo de Flete en Reportes (`controlVivoController.js` y `reportDiarioController.js`):**
    - Se eliminó el filtro erróneo `AND COALESCE(incluye_flete_independiente, false) = false` que excluía todos los reportes operacionales legítimos (los cuales por estándar de facturación ITS tienen `incluye_flete_independiente = true`).
    - La exclusión de fletes puros se formaliza estrictamente mediante el discriminador canónico `(token_report IS NULL OR token_report NOT LIKE 'FLT-%')`.
  - **[BACKEND/RESOLUTION] Resolución Canónica de Operadores y Equipos:**
    - Precarga e indexación de catálogos `sch_leangsp.tsec_users` y `sch_leangsp.tequ_equipo` en memoria antes de evaluar OTs del día.
    - Resolución del operador asignado (`Jorge Ponce`, `+56977501322`) a partir de `id_user` en `tripulacion_asignada`, `operador_id` o líneas de servicio CRM.
    - Resolución del equipo y modelo (`GRUAS TELESCOPICAS · VCTR.81-9 (ATF 50 G3)`) a partir de `equipo_asignado_id`.
  - **[BACKEND/ALGORITHM] Cálculo Consolidado de Días y Candado Operacional:**
    - `totalDiasOT` considera ahora dinámicamente `Math.max(1, diasHabilesLista.length, maxDiaReport)` reflejando exactamente los reportes emitidos en terreno (3/3).
    - El candado operacional reconoce inmediatamente los servicios concluidos (`estado_global = 'terminado'`), silenciando alarmas rojas falsas en OTs completadas con éxito.
    - Normalización de las actividades de inicio y término con `fecha_inicio_servicio` y `fecha_termino_servicio` cuando el reporte está validado por analista.

---

## [Portal Web GSP y Backend API] - Versión 1.0.78
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-10-03 15:00:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Backend Servicio:** `lean-services-gsp` (PM2 ID 10, puerto 3006)
- **Requerimiento Backlog:** `REQ-042`
- **Especificación Técnica:** `.agents/specs/63_control_operativo_vivo_hibrido_spec.md`
- **Detalle de Mejoras y Cambios (Control Operativo en Vivo: Opción 3 Híbrida, Semáforos Cromáticos 5 Estados, Candado por OT y Sanación de Datos):**
  - **[FEAT/UI] Opción 3 Híbrida: Matriz de Tarjetas de Servicios del Día + Slide-Over Timeline Intradía (`ControlOperativoVivo.vue`):**
    - Integrado como sub-vista prioritaria en Torre de Control PMO (`Torre.vue` -> `pmoVistaSecundaria = 'control_vivo'`).
    - Cabecera con Reloj Oficial de Chile (`America/Santiago`, UTC-3), indicador de Ventana Operativa activa (07:00 a 20:00), cuenta regresiva de auto-refresco cada 5 minutos (300 s) y botón de actualización manual puramente icónico `🔄` (con animación de rotación, sin texto ni palabras desalineadas).
    - Campana interactiva de Notificaciones In-Web con badge de conteo y popup modal para auditar y marcar alertas leídas individualmente o en lote.
    - Barra de KPIs cromáticos filtrables al click: Total OTs, Rojo (crítico / vencido con pulsación), Amarillo (riesgo próximo < 1h), Azul (planificado > 1h), Verde (cumplido en tiempo), Negro (realizado tarde), Candado (concluido) y Sin Plan.
    - Grid de tarjetas de servicios ordenadas automáticamente por orden de severidad de excepción, incluyendo:
      - Encabezado con OT, ID de negocio, cliente, obra y equipo.
      - Operador con enlace directo a WhatsApp (`https://wa.me/...`) y mensaje preformateado.
      - **Mini-Franja Multi-Día `[R][R][▶][ ][FIN]`** con seguimiento del avance del servicio día a día.
      - Desglose de actividades según el tipo de día (Día 1 / Único: Inspección patio, Salida patio, Llegada faena, Report inicio, Report término, Retorno base; Días intermedios: Reportes diarios).
      - Cálculo automático de desfases en minutos (`+35 min retraso`, `OK`, etc.).
      - Botones de acción rápida: Ver Report oficial (`ModalVisorReport`), Abrir Expediente OT (`GestorOportunidades`) y Ver Timeline.
    - **Slide-Over Drawer Lateral con Timeline Intradía:** Línea de tiempo continua de 07:00 a 20:00 con marcador interactivo `NOW` y visualización de hitos planificados vs reales.
  - **[FEAT/ASIGNACION] Configuración de Horarios y Plan Diario Reactivo en Asignación (`GestorOportunidades.vue`):**
    - Campo específico para hora de llegada a faena planificada (`hora_llegada_plan`, default `09:30`).
    - Generación y persistencia reactiva de `plan_diario` (días hábiles entre `fecha_salida_plan` y `fecha_fin_plan`) en `json_field.ejecucion_v1.plan_diario`.
    - Badge en cabecera con el conteo de días hábiles calculados.
  - **[BACKEND/API] Endpoint Consolidado del Monitor y Alertas In-Web:**
    - Creado `/api/operaciones/control-vivo` con agregación en tiempo real de proyectos, viajes, surveys e inspecciones de portón (Template 79).
    - Creados `/api/operaciones/control-vivo/notificaciones`, `/notificaciones/:id/leida` y `/notificaciones/marcar-todas`.
    - Tabla en base de datos PostgreSQL: `sch_leangsp.tnot_notification_web`.
  - **[BACKEND/SECURITY] Candado Operativo Fail-Closed por Días Hábiles de OT (`reportDiarioController.js`):**
    - Funciones canónicas `calcularCupoDiasHabiles` y `getReportesConsumidosOT` con exclusión estricta de reportes FLETE.
    - Bloqueo duro con HTTP 403 `SERVICIO_CONCLUIDO` cuando se intenta emitir un reporte adicional habiendo completado los días contratados.
    - Manejo en App Conductor (`ViajeConductor.vue`) y PWA (`ReportDiarioIzaje.vue`) para descartar de la cola offline y no atascar la sincronización.
  - **[DATA/AUDIT] Sellado de Auditoría y Resiliencia Offline:**
    - Registro de `fecha_transmision_termino` al momento exacto de transmitir el Report Diario (Momento 2).
    - Soporte de `device_timestamp` en salida, llegada y reportes para trazabilidad offline verídica.
  - **[CLEAN] Limpieza y Normalización:**
    - Erradicación de placeholders fijos (`VCTR.81-9`, `Jorge Ponce`) en `Torre.vue`.
    - Depuración de endpoints y verificación de 0 regresiones.

---

## [Portal Web GSP y Backend API] - Versión 1.0.77
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-10-03 13:08:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Backend Servicio:** `lean-services-gsp` (PM2 ID 10, puerto 3006)
- **Requerimiento Backlog:** `REQ-041`
- **Especificación Técnica:** `.agents/specs/62_edp_fechas_horas_colacion_y_formato_email_spec.md`
- **Detalle de Mejoras y Cambios (Alineación Estricta al Alcance Original, Supresión de Registro de Horarios de Colación, Horarios Nativos de Faena y Contraste Email RFC):**
  - **[SCOPE/DB] Alineación Estricta de Alcance y Reversión de Base de Datos:**
    - Reversión total de cualquier registro de horarios de colación (`hora_inicio_colacion` y `hora_termino_colacion`) fuera de scope. Columnas eliminadas de PostgreSQL (`sch_leangsp.tedp_reporte_avance`).
    - En App Móvil (`ViajeConductor.vue`) y Torre PMO (`ModalVisorReport.vue`): Erradicación completa de los inputs y campos de horas de inicio/fin de colación, manteniendo exclusivamente la duración en minutos pactada en el alcance contractual.
    - En Dossier EDP (Anexo 2) y Report Diario PDF: Despliegue sobrio y verídico con únicamente la duración registrada (`Colación: 1.0 hr` o `Sin colación (0 hrs)`), sin campos vacíos ni simulación de intervalos horarios.
  - **[PDF/EDP] Horarios de Inicio y Término de Faena en Anexo 1:**
    - Formateo limpio en celda `whitespace-nowrap font-mono` (`08:00 - 18:00` / `08:00 - 19:00`) derivado con precisión de los timestamps existentes `fecha_inicio_servicio` y `fecha_termino_servicio` en zona horaria chilena (`America/Santiago`, UTC-3), sin valores vacíos ni desbordes.
    - Derivación automática de período de corte de la Carátula de EDP desde las fechas de los reportes.
  - **[EMAIL/RFC] Contraste Alto y Legibilidad en Solicitud de Modificación de EDP:**
    - Estilos inline prioritarios (`!important`) en `.content-box` y etiquetas en cian brillante (`#38bdf8`), datos en blanco puro (`#ffffff`) y montos en verde esmeralda (`#34d399`), asegurando legibilidad en todos los clientes webmail y móviles.

---

## [Portal Web GSP y Backend API] - Versión 1.0.76
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-10-03 12:45:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Backend Servicio:** `lean-services-gsp` (PM2 ID 10, puerto 3006)
- **Requerimiento Backlog:** `REQ-040`
- **Especificación Técnica:** `.agents/specs/62_edp_fechas_horas_colacion_y_formato_email_spec.md`
- **Detalle de Mejoras y Cambios (Corrección Integral Dossier EDP: Horarios de Faena, Rango de Colación y Contraste de Email RFC):**
  - **[PDF/EDP] Reparación de Fechas y Horarios en Dossier EDP (Anexo 1):**
    - Erradicación definitiva de los marcadores vacíos `-- : -- - -- : --` y saltos de línea antiestéticos en la columna "Horario" mediante extracción de `hora_inicio` y `hora_termino` y clase `whitespace-nowrap` con fallback UTC-3 `America/Santiago`.
    - Período de facturación en Carátula se deriva automáticamente de las fechas mínimas y máximas de los reportes en caso de no existir cortes persistidos.
  - **[DATA/EDP] Captura y Visualización Formal del Intervalo de Colación (Anexo 2):**
    - Nuevas columnas en base de datos PostgreSQL (`sch_leangsp.tedp_reporte_avance`): `hora_inicio`, `hora_termino`, `hora_inicio_colacion` y `hora_termino_colacion`. Backfill histórico aplicado sobre OT 103 (`GSP-2609-1933-014`).
    - En App Conductor (`ViajeConductor.vue`): Inputs de rango horario de colación (`<input type="time">`) condicionados a duración, sincronizados bidireccionalmente con los botones de minutos y transmitidos en el sellado FES.
    - En Torre PMO (`ModalVisorReport.vue`): Soporte completo para auditar y modificar `hora_inicio_colacion` y `hora_termino_colacion` en ajustes de analista.
    - En Dossier EDP (Anexo 2) y Report Diario PDF: Presentación estandarizada `Faena: 08:00 a 18:00 | Colación: 13:00 a 14:00 (1.0 hr)` (o `Sin colación (0 hrs)` si es 0).
  - **[EMAIL/RFC] Contraste Alto y Legibilidad Garantizada en Solicitud de Modificación de EDP:**
    - Erradicación de texto ilegible en clientes de correo mediante estilos inline prioritarios (`!important`) en `.content-box` de `messageModel.js`.
    - En `estadoPagoController.js`: Reescritura del cuerpo del email RFC con etiquetas en cian brillante (`#38bdf8`), datos en blanco puro (`#ffffff`), montos en verde esmeralda (`#34d399`) y justificación en bloque gris oscuro contrastado (`#14171f`).

---

## [Portal Web GSP y Backend API] - Versión 1.0.75
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-10-02 19:48:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Backend Servicio:** `lean-services-gsp` (PM2 ID 10, puerto 3006)
- **Requerimiento Backlog:** `REQ-039`
- **Especificación Técnica:** `.agents/specs/61_gantt_flota_metricas_estados_y_navegacion_spec.md`
- **Detalle de Mejoras y Cambios (Rediseño Perspectiva Temporal de Flota Gantt, Métricas de Gestión y Erradicación Cockpit):**
  - **[UI/CLEAN] Erradicación Total de Términos Desalineados ("Cockpit"):**
    - En `Torre.vue` (cabecera PMO), eliminación del texto `Actualizar Cockpit` y sustitución por botón de actualización puramente icónico `🔄`, compacto y estilizado en azul/slate (`title="Actualizar datos"`).
    - Limpieza de todos los comentarios y etiquetas en interfaz con dicha palabra.
  - **[FEAT/GANTT] Métricas de Gestión y Productividad por Equipo en Fila Fija (`Torre.vue` vista `gantt`):**
    - **Inspecciones Realizadas:** Nueva columna sticky `Inspecc.` que calcula las inspecciones y checklists de cada equipo (`📋 X`), integrando la subconsulta SQL de `tsrv_survey` en `tequEquipoModel.js` y las inspecciones preoperacionales de patio activas.
    - **Producción Económica ($):** Nueva columna sticky `Producido ($)` que calcula con precisión los ingresos netos devengados o facturados de cada máquina (`formatMoneda(eq.totalProducido)`), computando líneas de servicio con asignación de equipo y OTs donde el equipo figure como grúa principal, excluyendo cancelados.
    - **Productividad OEE (%):** Columna sticky `OEE %` con indicador numérico y barra gráfica de ocupación temporal.
  - **[FEAT/GANTT] Matriz de Barras Temporales con 4 Estados Cromáticos Contrastados e Interactividad:**
    - 🟦 **Reservado / Programado:** Azul (`bg-blue-600`) / Cian en faena activa (`bg-cyan-600`).
    - 🟩 **Ya Ejecutado:** Verde Esmeralda (`bg-emerald-600`).
    - ⬛ **Cancelado:** Gris Pizarra con tachado (`bg-slate-700` `line-through`).
    - 🟧 **En Mantenimiento:** Ámbar / Naranja fuego (`bg-amber-600`).
    - 🟥 **Colisión Horaria:** Rojo intenso pulsante (`bg-red-600` `animate-pulse`).
    - **Navegación 1-Clic a la OT:** Al hacer clic en cualquier barra temporal se redirige inmediatamente a la OT correspondiente (`abrirProyecto(evento.proyectoId, subtab)`), con apertura contextual en ejecución o comercial.
  - **[BE/EQUIPOS] Subconsulta SQL de Inspecciones en Catálogo de Equipos (`tequEquipoModel.js`):**
    - Se incorporó subconsulta correlacionada `cant_inspecciones` sobre `sch_leangsp.tsrv_survey` por ID de equipo y patente en `getEquipos()`, desplegado en producción en PM2 `lean-services-gsp`.

---

## [Portal Web GSP y Backend API] - Versión 1.0.74
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-10-02 19:25:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Backend Servicio:** `lean-services-gsp` (PM2 ID 10, puerto 3006)
- **Requerimiento Backlog:** `REQ-038`
- **Especificación Técnica:** `.agents/specs/60_aislamiento_control_financiero_kanban_vs_pmo_spec.md`
- **Detalle de Mejoras y Cambios (Aislamiento de Control Financiero: Modo Solo Lectura en Kanban vs Edición Exclusiva en PMO):**
  - **[ARCH/KANBAN] Inmutabilidad Financiera y Modo Solo Lectura en Tablero Kanban (`GestorOportunidades.vue`):**
    - Paso 1 (ITS): Se preserva `ModalITS` en modo de solo lectura estricta (`:readonly="true"`).
    - Paso 2 (EDP): Se bloquea la edición invocando `ModalCaratulaEDP` con `:solo-lectura="true"`.
    - Paso 3 (OC Mandante): Se retiran los botones de subida física (`+ Adjuntar OC`) y acción de asunción; se eliminan los botones de borrado de OC. Se añade banner indicativo de solo lectura y visor de OCs con enlace directo a PDF.
    - Paso 4 (Facturación DTE): Erradicación completa de los inputs interactivos de número de factura, fecha, HES y del botón maestro de cierre contable (`Declarar Facturada & Cerrar`). Se implementa ficha ejecutiva de solo lectura con banner informativo que deriva la gestión a la Torre de Control PMO.
  - **[FEAT/PMO] Edición y Cierre Exclusivo en la Torre de Control PMO (`Torre.vue` - Sub-vista 3 `pendientes_edp`):**
    - El botón de acción en la grilla fue reemplazado por `[ 🧾 Carátula & Facturar PMO ➔ ]`, abriendo `ModalCaratulaEDP` directamente en el Cockpit del Analista sin redirigir al CRM.
    - Invocación de `ModalCaratulaEDP` con `:solo-lectura="false"`, facultando a Tesorería (Pamela) y Administrador (Sergio) para ajustar tarifas, cargar archivos de OC y Factura DTE y pulsar `[ 🏁 Declarar Facturado & Concluir ]`.
  - **[COMP/EDP] ModalCaratulaEDP Resiliente y Multifuncional (`ModalCaratulaEDP.vue`):**
    - Nuevo prop `soloLectura: Boolean` que conmuta entre el modo de auditoría visual (Kanban) y el modo de gestión operativa financiera (PMO).
    - Bloqueo de edición de tarifas y ocultamiento de formularios cuando `soloLectura` está activo.

---

## [Portal Web GSP y Backend API] - Versión 1.0.73
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-10-02 18:55:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Backend Servicio:** `lean-services-gsp` (PM2 ID 10, puerto 3006)
- **Requerimiento Backlog:** `REQ-037`
- **Especificación Técnica:** `.agents/specs/59_edp_gobernanza_permisos_admin_y_solicitud_cambio_rfc_spec.md`
- **Detalle de Mejoras y Cambios (Soporte Documental OC/Factura, Permisos Globales Admin Sergio Gajardo, Flujo RFC y Fallback Resiliente WhatsApp):**
  - **[FEAT/DOCS] Soporte Documental Completo de OC y Factura en Carátula de EDP (`ModalCaratulaEDP.vue`):**
    - Módulo integral de Cierre y Soporte Documental: Subida física de archivos binarios (PDF o imagen de Orden de Compra y PDF de Factura DTE) mediante estándar `leanglobal_file_storage_standard` a `/api/v1/storage/upload`.
    - Ingreso manual estructurado de metadatos de cobranza: N° OC, fecha de emisión y monto neto; N° Factura, fecha de facturación, monto neto, monto bruto e incidencias/observaciones.
    - Botón de salvaguarda `[ ⚖️ Sin OC (Asumir EDP) ]` para negocios ejecutados sin orden formal de compra previa.
    - Botón formal `[ 🏁 Declarar Facturado & Concluir ]` que actualiza el estado del proyecto a `7` (`FACTURADO / CONCLUIDO`) y persiste los datos en `ordenes_compra`, `oc_v1` y `liquidacion_v1`.
  - **[FEAT/ADMIN] Permisos Globales de Edición para Administrador y Gobernanza RFC:**
    - Habilitación de facultades plenas de edición de tarifas y ajustes contables en `ModalCaratulaEDP.vue` y endpoint `POST /api/operaciones/edp/ajustes-tesoreria` para el Administrador del Sistema (`sgajardoc@gmail.com`, `id_rol: 1`).
    - Flujo de Solicitud de Cambio (RFC de EDP) para perfiles analistas o comerciales sin permisos de modificación, con submodal estructurado y registro auditable en `tpry_proyecto.json_field -> edp_solicitudes_ajuste`.
    - Endpoints backend `POST /api/operaciones/edp/solicitar-modificacion` y `POST /api/operaciones/edp/resolver-solicitud-modificacion` con resolución de estados (`APLICADA` / `DESCARTADA`).
  - **[FIX/NOTIF] Diagnóstico de Entrega de WhatsApp y Fallback Resiliente Omnicanal (`notificacionService.js`):**
    - Diagnóstico de la causa raíz de entrega: el servicio intentaba conectar a `http://127.0.0.1:3085/enviar` en entornos locales donde no hay microservicio Baileys local.
    - Implementación de arquitectura multi-endpoint con conmutación por error (failover) transparente hacia el endpoint público HTTPS `https://servidor.leanglobal.cl/lg-gsp-dev/whatsapp/enviar`.
    - Normalización automática de números telefónicos chilenos (E.164) y resolución cruzada de campos `movil`, `fono` y `telefono` desde `tsec_users`.

---

## [Portal Web GSP y Backend API] - Versión 1.0.72
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-10-02 15:15:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Backend Servicio:** `lean-services-gsp` (PM2 ID 10, puerto 3006)
- **Requerimiento Backlog:** `REQ-036`
- **Especificación Técnica:** `.agents/specs/58_torre_control_pmo_avance_global_y_herencia_estados_spec.md`
- **Detalle de Mejoras y Cambios (Gobernanza de PDFs Oficiales, Barra de Avance Global y Herencia Retrospectiva de Estados):**
  - **[FEAT/PMO] Acceso y Descarga Directa de PDFs Oficiales de ITS y EDP:**
    - Se agregó el botón rojo estándar `📄 PDF` en la columna Acción de la Sub-vista 2 (Informes de Término de Servicio - ITS) y se transformó el Folio ITS en un enlace interactivo con apertura directa a `/operaciones/its/preview-pdf/:id_proyecto`.
    - Se incorporó el botón `📄 Ver EDP` en la columna Acción de la Sub-vista 3 (Pipeline EDP & Facturación) y se habilitó el badge `🔓 EDP Liberado` como acceso directo al PDF de Carátula y Dossier de cobro en `/operaciones/edp/proyecto/:id_proyecto/pdf`.
  - **[FEAT/METRICAS] Barra de Avance Global del Negocio (0% a 100%):**
    - Se incorporó la columna "Avance Global" en la Matriz de Hitos (Sub-vista 4) con cálculo ponderado de 7 hitos (`getAvanceNegocio(p)`), degradado continuo (`from-blue-500 to-emerald-400`), porcentaje monospace contrastado y etiqueta de fase en tiempo real.
  - **[FEAT/LOGICA] Principio de Herencia Retrospectiva de Estados (Lifecycle-Aware Inheritance):**
    - Erradicación de falsas alarmas y alertas rojas críticas en servicios ejecutados:
      - *Asignación:* Rescate jerárquico de equipo y operador desde reportes reales de faena (`VCTR.81-9`, Jorge Ponce) y flota master.
      - *Acreditación:* Conmutación a `No Requerida` si `requiere_acreditacion = false`, o a estado neutro `Superada en Faena` para servicios terminados.
      - *Salida Patio:* Conmutación automática a `✓ Completado` al detectar reportes validados o ITS cerrado.
      - *OC Mandante:* Transición a `⚖️ Asumir EDP (S/OC)` en ámbar de Tesorería para servicios de urgencia concluidos sin OC formal.
      - *Programación:* Restauración reactiva de fechas planificadas desde la cotización y los reportes de terreno.
    - El negocio 014 refleja un avance global consolidado del **96% • Listo Facturar**.

---

## [Portal Web GSP y Backend API] - Versión 1.0.71
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-10-02 13:05:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Backend Servicio:** `lean-services-gsp` (PM2 ID 10, puerto 3006)
- **Requerimiento Backlog:** `REQ-035`
- **Especificación Técnica:** `.agents/specs/46_informe_termino_servicio_its_spec.md` y `.agents/specs/57_ciclo_integral_reports_its_edp_y_facturacion_spec.md`
- **Detalle de Mejoras y Cambios (Filas Físicas de Flete en Sección 2, Tarifa Estándar Operador $10.000 y Sanitización Universal de Fechas):**
  - **[FEAT/OPS] Filas Físicas de Traslados (Fletes) en Grilla de Servicios (Sección 2):**
    - Los fletes ya no son un número flotante en cabecera ni un fantasma en el P&L: ahora figuran como registros físicos concretos en la tabla de jornadas (`Flete Solo Ida` por $200.000 y `Flete Solo Retorno` por $200.000), totalizando los 5 ítems de servicio de la OT 014 (Ida + Día 1 + Día 2 + Día 3 + Retorno).
    - Desacople matemático en el motor de cálculo: las filas de tipo flete no suman a las horas grúa de faena (que se mantienen en 28 hrs exactas), pero sí aportan al `total_ingresos_fletes` ($400.000) y al total facturable ($2.780.000).
    - Inclusión del botón `[ 🚚 + Agregar Flete ]` en la barra de herramientas de Sección 2 para permitir la inserción ágil de tramos de traslado con tarifa pre-calculada.
  - **[FEAT/COSTOS] Tarifa Estándar de Hora Operador ($10.000 / hr) y Asignación de Tripulación Real:**
    - Erradicación definitiva de registros residuales de prueba (Nicolás Ceballos) y asociación automática del tripulante real de la OT (Jorge Ponce en grúa ATF 50 G3 `VCTR.81-9`).
    - Fijación de la tarifa unitaria estándar acordada con gerencia en **$10.000 / hr** (28 horas efectivas = $280.000).
    - Selector desplegable de operador en la grilla de costos que auto-completa el personal asignado al proyecto.
  - **[BUGFIX/UI] Sanitización Universal de Fechas en Todas las Categorías de Costo:**
    - Normalización estricta de fechas con `TO_CHAR(fecha, 'YYYY-MM-DD')` en SQL y sanitización `.split('T')[0]` en `cargarITS` de `ModalITS.vue`, erradicando por completo el placeholder vacío `dd-mm-aaaa` en inputs de fecha HTML5.

---

## [Portal Web GSP] - Versión 1.0.70
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-10-02 12:35:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Requerimiento Backlog:** `REQ-034`
- **Especificación Técnica:** `.agents/specs/46_informe_termino_servicio_its_spec.md` y `.agents/specs/57_ciclo_integral_reports_its_edp_y_facturacion_spec.md`
- **Detalle de Mejoras y Cambios (Conciliación Reactiva ITS, Reparación de Fechas, Flete y Valorización por Ítem):**
  - **[FEAT/BACKEND] Conciliación Reactiva Automática de Jornadas (`getITS`):**
    - Se resolvió la causa raíz por la cual un ITS guardado en borrador preliminar mantenía congelada la jornada inicial ignorando los nuevos reportes validados de terreno.
    - `getITS` consulta deterministamente todos los reportes de `sch_leangsp.tedp_reporte_avance` del proyecto y, si el ITS está en estado editable (`BORRADOR` o `BORRADOR_INCREMENTAL`), incorpora automáticamente los días pendientes (Día 2 y Día 3 de OT 103), actualiza las horas validadas y FES, y sincroniza las 28 horas totales.
  - **[BUGFIX/FORMAT] Formateo Estricto de Fecha HTML5 (`YYYY-MM-DD`):**
    - Se corrigió la máscara vacía `dd-mm-aaaa` en los `<input type="date">`. En base de datos se formatea con `TO_CHAR(jd.fecha, 'YYYY-MM-DD')` y en frontend se sanitiza con `.split('T')[0]`.
  - **[FEAT/FINANZAS] Valorización por Fila y Columnas de Tarifa y Subtotal:**
    - Se agregaron las columnas `Tarifa $/hr` y `Subtotal ($)` en la tabla de jornadas tanto en el frontend web (`ModalITS.vue`) como en el documento PDF oficial (`itsPdfService.js`).
    - Cada jornada exhibe su tarifa individual (por defecto `$85.000`) y su subtotal calculado (ej: 9h = `$765.000`, 10h = `$850.000`, 9h = `$765.000`).
    - Se agregaron las columnas `tarifa_hora` y `subtotal` a la tabla relacional `sch_leangsp.tits_jornada_detalle` para persistencia idempotente en `guardarITS`.
  - **[BUGFIX/COMERCIAL] Corrección de Flete Pactado ($400.000 Ida + Retorno):**
    - Se ajustó el parser de líneas CRM para considerar el subtotal de la línea de traslado ($400.000) en lugar de truncar por cantidad unitaria ($200.000). El ITS concilia el flete completo pactado (Ida + Retorno faena, 41 km Pitrufquén).
    - Venta Neta Facturable Total consolidada: Horas ($2.380.000) + Flete ($400.000) = **$2.780.000**.

---

## [Portal Web GSP] - Versión 1.0.69
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-10-02 10:15:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Requerimiento Backlog:** `REQ-033`
- **Especificación Técnica:** `.agents/specs/52_notificaciones_omnichannel_deep_linking_spec.md` y `.agents/specs/57_ciclo_integral_reports_its_edp_y_facturacion_spec.md`
- **Detalle de Mejoras y Cambios (Acotamiento de Destinatarios y Gobernanza de Notificaciones):**
  - **[FEAT/CRM] Modal Generar Requerimiento Acotado a Gestión (Flujo 1):**
    - Se reemplazó la iteración sobre `usuariosEnroladosFes` por `usuariosNotificablesGestion`, excluyendo del listado a los más de 30 operarios y riggers de faena.
    - Pre-selección por defecto acotada al Coordinador de Operaciones (`logistica@arriendosanpablo.cl`) y Comercial creador de la preventa (`id_usuario_creacion`).
  - **[FEAT/CRM] Modal Aprobar Requerimiento con Despacho Estricto a Seleccionados (Flujo 2):**
    - Listado en modal confinado a personal de gestión y comercial.
    - Pre-selección por defecto acotada al Comercial creador y Coordinador de Operaciones.
    - Despacho de notificaciones vía correo electrónico restringido única y exclusivamente a los destinatarios con casillas activas seleccionadas en el modal.
  - **[BACKEND/ITS] Restricción Canónica en Paso 3 de ITS (Flujo 3):**
    - Erradicación de la consulta amplia por roles `(31, 32, 33, 35, 36)`.
    - Envío acotado deterministamente a 4 destinatarios canónicos: Analista elaborador (`its.id_user_elaborado`), Jefatura que visó (`its.id_user_aprobado` / `logistica@arriendosanpablo.cl`), Contabilidad (`mseguel@arriendosanpablo.cl` / `id_user`) y Comercial dueño de la OT (`tpry_proyecto.id_usuario_creacion`).
  - **[BACKEND/OPS] Validación de Report Diario (Flujo 4):**
    - Mantenimiento expreso de la copia de notificación al correo del operador asignado (`rep.op_email`) junto con Analista y Logística.

---

## [Backend API GSP] - Parche Crítico Filtrado PWA (REQ-032)
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-10-01 18:50:00 (-03:00)
- **Servicio:** `lean-services-gsp` (PM2 ID 10, puerto 3006)
- **Requerimiento Backlog:** `REQ-032`
- **Especificación Técnica:** `.agents/specs/57_ciclo_integral_reports_its_edp_y_facturacion_spec.md`
- **Detalle de Mejoras y Cambios (Filtrado Estricto de Reports Pendientes por Tripulante):**
  - **[BUGFIX/OPS] Erradicación de Fuga de OTs por Búsqueda Difusa LIKE:**
    - Se reemplazó la condición `p.json_field::text LIKE '%' || $1::text || '%'` en `reportDiarioController.js` por consulta determinista JSONB sobre `operador_id`, `rigger_id`, array `tripulacion_asignada`, `lineas_servicio` de cotización y `tedp_reporte_avance`.
    - Resuelve la fuga que provocaba que operadores como Robert (ID 50) visualizaran OTs ajenas asignadas a Jorge (como la OT 103) debido a coincidencias de texto como "50 TON" o cifras numéricas en el cuerpo del JSON.

---

## [Portal Web GSP] - Versión 1.0.68
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-10-01 18:25:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Requerimiento Backlog:** `REQ-031`
- **Especificación Técnica:** `.agents/specs/57_ciclo_integral_reports_its_edp_y_facturacion_spec.md`
- **Detalle de Mejoras y Cambios (Ocultamiento Condicional de Rigger en Visor Web de Reports):**
  - **[FEAT/UI] Ocultamiento Total de Tarjeta Rigger:**
    - La tarjeta `🦺 Rigger / Asistente` en `ModalVisorReport.vue` se condiciona con `tieneRigger`. Si la OT o report no cuenta con Rigger asignado (`id_user_rigger` nulo o 'S/R'), la tarjeta se remueve al 100% y la grilla se ajusta fluidamente a 3 columnas.

---

## [PWA GSP - Grúas San Pablo] - Versión 1.0.33
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-10-01 18:25:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/pwa-gsp-dev` (URL: `https://servidor.leanglobal.cl/pwa-gsp-dev/`)
- **Requerimiento Backlog:** `REQ-031`
- **Especificación Técnica:** `.agents/specs/57_ciclo_integral_reports_its_edp_y_facturacion_spec.md`
- **Detalle de Mejoras y Cambios (Erradicación de Rigger por Defecto en PWA Terreno):**
  - **[FEAT/OPS] Eliminación de Fallback Hardcodeado de Rigger:**
    - Se eliminó el retorno forzado `'JOSE ARRIAGADA'` de la propiedad reactiva `riggerNombre`. Si la OT no incluye un especialista con rol Rigger asignado, retorna `null`.
  - **[FEAT/UI] Ocultamiento de Etiqueta Rigger en los 3 Pasos del Formulario:**
    - Las etiquetas `Rig: {{ riggerNombre }}` en el encabezado, en la confirmación de inicio y en la certificación final de jornada se condicionan con `v-if="riggerNombre"`, ocultándose limpiamente.

---

## [Portal Web GSP] - Versión 1.0.67
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-10-01 18:05:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Requerimiento Backlog:** `REQ-023`
- **Especificación Técnica:** `.agents/specs/57_ciclo_integral_reports_its_edp_y_facturacion_spec.md`
- **Detalle de Mejoras y Cambios (Cockpit PMO Unificado con Accesos Directos a Reports, ITS, EDP y Matriz de Hitos):**
  - **[FEAT/PMO] Barra de Navegación de 4 Sub-vistas en Torre de Control PMO:**
    - `1. Reports Diarios Inbox`: Bandeja de entrada unificada de reports diarios de terreno con filtros (Pendientes, Con Ajustes, Validados), badges de SLA y botón directo `[Auditar y Validar ➔]` con apertura del visor interactivo.
    - `2. Informes de Término (ITS)`: Bandeja de OTs en curso con conteo de reports validados vs pendientes, estado del circuito de firmas FES y botón `[Gestionar ITS ➔]`.
    - `3. Pipeline EDP & Facturación`: Reconciliación de OTs concluidas con acceso directo a Carátula EDP mandante y facturación CRM.
    - `4. Matriz Hitos Global OT`: Matriz de 7 hitos operativos con trazabilidad en tiempo real.
  - **[FEAT/PMO] KPIs Ejecutivos del Analista de Operaciones:**
    - Indicadores interactivos de Reports por Validar, Reports con Ajustes, OTs sin ITS, ITS en Firmas FES y EDPs Listos para Facturación con redirección contextual inmediata.

---

## [Portal Web GSP] - Versión 1.0.66
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-10-01 16:30:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Requerimiento Backlog:** `REQ-021`
- **Especificación Técnica:** `.agents/specs/57_ciclo_integral_reports_its_edp_y_facturacion_spec.md`
- **Detalle de Mejoras y Cambios (Ciclo Integral Reports, ITS, EDP y Facturación - Spec 57):**
  - **[FEAT/FES] Validación de Report Diario con PIN FES y Auditoría Horaria:**
    - Submodal interactivo de 4 casillas para firma PIN FES en `ModalVisorReport.vue` con validación SHA-256; normalización horaria `America/Santiago` y visualización de horario original vs ajustado con badge `[AJUSTADO]`.
  - **[FEAT/ITS] Doble Firma FES en ITS y Anexo Vinculante:**
    - Doble validación técnica FES (Paso 1 Analista, Paso 2 Jorge Ponce) y compilación automática de reportes diarios aprobados en Sección 7.
  - **[FEAT/EDP] Hard Gate Determinista y Restricción de Tarifas Exclusiva de Tesorería:**
    - Bloqueo de carátula EDP si no cuenta con visto bueno técnico; modificación de tarifas y descuentos reservada exclusivamente a Pamela / Tesorería.
  - **[FEAT/FACTURACIÓN] Botón Cliente Sin OC para Cierre Continuo:**
    - Opción directa para avanzar a Facturación DTE asumiendo el valor liquidado del EDP ante ausencia de orden de compra formal.

---

## [PWA GSP - Grúas San Pablo] - Versión 1.0.32
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-10-01 16:30:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/pwa-gsp-dev` (URL: `https://servidor.leanglobal.cl/pwa-gsp-dev/`)
- **Requerimiento Backlog:** `REQ-025`
- **Especificación Técnica:** `.agents/specs/57_ciclo_integral_reports_its_edp_y_facturacion_spec.md`
- **Detalle de Mejoras y Cambios (PWA Terreno: Regla de Cómputo de Inicio y Filtrado de Pendientes):**
  - **[FEAT/OPS] Regla de Cómputo de Inicio de Servicio (Momento 1 Urbano vs Rural):**
    - Cómputo base a base para servicios urbanos (≤ 30 km) y portón a portón para faenas rurales (> 30 km), con cobro de flete según cotización comercial.
  - **[FEAT/UX] Filtrado Reactivo de OTs Pendientes en Home PWA (`Surveys.vue`):**
    - Ocultamiento automático de OTs concluidas o con jornadas completadas para evitar doble reporte en terreno.
  - **[FEAT/SECURITY] Hard Gate Backend HTTP 403:**
    - Bloqueo determinista ante intentos de generar reports sobre OTs concluidas.

---

## [Portal Web GSP] - Versión 1.0.65
- **Ambiente:** `dev` / `prod`
- **Fecha de Despliegue:** 2026-09-30 21:15:00 (-03:00) [Dev] / 2026-09-30 21:17:00 (-03:00) [Prod]
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`) & `/var/www/html/lg-gsp-prod` (URL: `https://servidor.leanglobal.cl/lg-gsp-prod/`)
- **Requerimiento Backlog:** `REQ-020`
- **Especificación Técnica:** `.agents/specs/56_ajustes_operacionales_segunda_sesion_marcha_blanca_spec.md`
- **Detalle de Mejoras y Cambios (Sincronización Reactiva de Operador Reasignado en Despacho e Inspecciones de Patio):**
  - **[BUGFIX/DESPACHO] Prioridad Canónica de Asignación en Despacho (`getNombreOperadorAsignado`):**
    - Se invirtió la prioridad de resolución de operador en Sub-tab 5: el operador asignado a la grúa en la OT (`opTrip?.id_user` de Sub-tab 2) es ahora la autoridad primaria sobre cualquier dato histórico en `ins.operador_id`, eliminando el desfase visual reportado en el caso GSP-2609-4855-008.
  - **[FEAT/REASIGNACIÓN] Sincronización Automática en Guardado de Asignación (`guardarCambiosAsignacion`):**
    - Al pulsar `[💾 Guardar Modificaciones]` en Sub-tab 2, el sistema sincroniza automáticamente `preparacionSalidaState.inspecciones_patio` con los operadores actualizados de la OT antes de persistir el payload.
    - Si la inspección ya contaba con un Survey creado (`id_survey`), el sistema invoca de forma reactiva `PUT /survey/UpdPlan/:id_survey` reasignando el responsable en `tsrv_survey` de la base de datos para que la PWA móvil del nuevo operador reciba la tarea de inmediato.
  - **[REACTIVIDAD] Sincronización en Entrada a Despacho (`sincronizarInspeccionesPWA`):**
    - Verificación y actualización automática de operador en `sincronizarInspeccionesPWA` ante discrepancias entre la asignación de la OT y la inspección de patio, garantizando consistencia bidireccional continua.

---

## [Portal Web GSP] - Versión 1.0.64
- **Ambiente:** `dev` / `prod`
- **Fecha de Despliegue:** 2026-09-30 18:35:00 (-03:00) [Dev] / 2026-09-30 20:07:00 (-03:00) [Prod]
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`) & `/var/www/html/lg-gsp-prod` (URL: `https://servidor.leanglobal.cl/lg-gsp-prod/`)
- **Requerimiento Backlog:** `REQ-019`
- **Especificación Técnica:** `.agents/specs/56_ajustes_operacionales_segunda_sesion_marcha_blanca_spec.md`
- **Detalle de Mejoras y Cambios (Ajuste Dimensional Layout y Scroll Horizontal):**
  - **[UI/UX] Erradicación de Scroll Horizontal Innecesario en Asignación:**
    - Incorporación de `table-fixed` a la tabla matriz de Asignación en `GestorOportunidades.vue`, forzando el ajuste estricto al 100% del ancho del viewport sin desbordes.
    - Rebalanceo canónico de columnas de cabecera: `Recurso (22%)`, `Equipo (25%)`, `Operador & Rigger (28%)`, `Ventana (21%)`, `Acciones (4%)` sumando 100%.
  - **[CSS/LAYOUT] Blindaje de Anchos y Truncamiento de Texto:**
    - Inyección de clases `min-w-0`, `w-full` y `truncate` en selectores y celdas de las tres secciones (Flota Principal, Traslados y Especialistas).
    - Compactación semántica del badge de mayor prestación: `Equipo Mayor Capacidad (Tarifa Respaldada)` con tooltip explicativo completo en `title="..."`.

---

## [Portal Web GSP] - Versión 1.0.63
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-09-30 15:45:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Requerimiento Backlog:** `REQ-018`
- **Especificación Técnica:** `.agents/specs/56_ajustes_operacionales_segunda_sesion_marcha_blanca_spec.md`
- **Detalle de Mejoras y Cambios (Hotfix Operacional Marcha Blanca):**
  - **[BUGFIX/OPS] Purga Total de Prevencionista Fantasma (Caso GSP-2609-3707-013):**
    - Exclusión incondicional de cualquier prevencionista (incluso con `id_user` histórico en BD) si la cotización no demanda prevencionista (`requiere_prevencionista !== true`).
  - **[BUGFIX/UX] Erradicación de Rigger Duplicado en Sección 3 Especialistas:**
    - Exclusión total de Riggers en la Sección 3 (*Especialistas & Personal Técnico en Terreno*); el Rigger vive única y exclusivamente en la Grúa Principal bajo el Operador.
  - **[BUGFIX/DESPACHO] Resolución de Nombre Real del Operador en Sub-tab 5:**
    - Conexión determinista de `getOperadorAsignadoAEquipo` con `linesEquiposPrincipales` y cruce con el catálogo maestro de `usuarios.value`, corrigiendo la etiqueta que mostraba *"Sin Operador Asignado"* pese a tener semáforo verde.

---

## [Portal Web GSP] - Versión 1.0.62
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-09-30 14:35:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Requerimiento Backlog:** `REQ-017`
- **Especificación Técnica:** `.agents/specs/56_ajustes_operacionales_segunda_sesion_marcha_blanca_spec.md`
- **Detalle de Mejoras y Cambios (Ajustes Operacionales Segunda Sesión Marcha Blanca):**
  - **[BUGFIX/OPS] Erradicación de Prevencionista Fantasma (Caso GSP-2609-3707-013):**
    - Purga de inicialización estática de `especialistasTerreno` en `GestorOportunidades.vue`.
    - Despliegue condicional de especialistas APR única y exclusivamente si `requiere_prevencionista === true` o si la cotización incluye líneas de prevención, eliminando slots vacíos.
  - **[FEAT/WORKFLOW] Reasignación Centralizada en Sub-tab 2 (Asignación) y Bloqueo en Despacho:**
    - Desbloqueo de interactividad en Sub-tab 2 tras confirmación de OT (`isAsignacionConfirmada`) mediante botón explícito `[🔄 Reasignar Recursos / Actualizar OT]`, recalculando acreditaciones en tiempo real.
    - Bloqueo en modo solo lectura de selectores de recursos en Sub-tab 5 (Despacho), preservando la integridad del proceso operativo.
  - **[FEAT/UX] Vinculación Rigger Anidado Bajo Operador/Conductor:**
    - Integración de selector y semáforo de Rigger como sub-registro en la celda del Operador de la Grúa Principal (`linesEquiposPrincipales[0]`) sin saturar la tabla con columnas adicionales.
    - Soporte multi-grúa: el rigger se asocia a la grúa principal, salvo que comercialmente se hayan vendido 2 o más riggers.
  - **[FEAT/OPS] Filtro Inclusivo con Separador y Aviso de Mayor Prestación:**
    - Agrupación del selector de grúas en dos niveles `<optgroup>`: `🎯 Equipos Sugeridos (Compromiso Comercial)` y `🚜 Flota Alternativa / Mayores Prestaciones`.
    - Despliegue de banner/badge de advertencia `[⚠️ Equipo de Mayor Capacidad (Alternativa Operativa — Tarifa Comercial Respaldada)]` ante selección de grúas de mayor tonelaje.

---

## [Portal Web GSP] - Versión 1.0.61
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-09-29 22:30:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Requerimiento Backlog:** `REQ-016`
- **Detalle de Mejoras y Cambios (Marcha Blanca Comercial Temuco):**
  - **[SECURITY/RBAC] Restricción de Scope Comercial y Depuración de Roles (Obs #4):**
    - **PostgreSQL (`sch_leangsp`):** Purga de 24 roles legacy de Transmac/Codelco y consolidación de los 9 roles oficiales GSP (`Admin`, `USR-CONSENT`, `GSP_PROG`, `GSP_APROB`, `GSP_CONTA`, `GSP_EJEC`, `ADM_COM`, `COMERCIAL`, `COORD`).
    - **Backend (`authController.js`, `authMiddleware.js`, `proyectosController.js`, `proyectoModel.js`):** Inyección de roles en JWT/sesión y cláusula determinista `WHERE p.id_usuario_creacion = $id_user` para el rol `COMERCIAL`. Los roles `Admin`, `ADM_COM` y `COORD` acceden al tablero global.
    - **Frontend (`Torre.vue`):** Refresco dinámico de roles desde BD (`cargarRolesFrescos()`), filtrado reactivo de tarjetas y badges semánticos de Scope (`[👤 Scope: Mis Cotizaciones]`, `[🌐 Scope: Global]`, `[🏗️ Scope: Coordinación]`).
    - **Mantenedor de Usuarios (`EditUsuarioDialog.vue` y `RbacMatrixTable.vue`):** Layout Split de 2 columnas fijas (`max-w-[1380px]`) a pantalla completa, eliminando scrollbars externos y presentando los 9 roles GSP en tarjetas de una línea.
  - **[FEAT/NOTIFICATIONS] Notificaciones y Distribución Parametrizada de Cotizaciones (Obs #6):**
    - **Backend (`messageModel.js`, `messageController.js`):** Soporte y paso de cabecera `cc` en `nodemailer`.
    - **Frontend (`ModalEnviarCotizacion.vue`):** Distribución estricta: `Para:` Cliente; `CC:` Comercial Emisor (`currentUser.email`) + Coordinadores de Operaciones (`COORD` / `logistica@arriendosanpablo.cl`) + Administradores (`Admin` / Sergio, Jorge, Omar). Trazabilidad de `usuario_envio` activo.
  - **[FEAT/COMMERCIAL] Diferenciación "Ida" e "Ida/Vuelta" en Traslados y Regla Devengado 50/50 (Obs #2):**
    - Desbloqueo del `<select>` de unidad en categoría `TRASLADOS` (`TRASLADO IDA` / `TRASLADO IDA/VUELTA`) en `GestorOportunidades.vue`.
    - Motor de imputación en *Sub-tab 6 Reports*: 50% devengado al completar viaje a faena y 50% remanente retenido hasta el viaje de retorno a base.
  - **[FEAT/COMMERCIAL] Deshabilitación Automática de Pensiones en 1 Día (Obs #3):**
    - Detección reactiva `esServicioUnDia` en `GestorOportunidades.vue`, forzando automáticamente `'NA'` en conceptos de pensiones y viáticos con banner informativo.
  - **[FEAT/OPERATIONS] Persistencia de Fecha, Hora y Reasignación en Viajes y Visitas (Obs #5):**
    - Persistencia de fecha y hora programada en `tequ_log_desplazamiento` y `tsrv_survey`, evitando desfases UTC y habilitando reprogramación de recursos sin pérdida de trazabilidad.

---

## [Portal Web GSP] - Versión 1.0.60
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-09-29 15:55:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Requerimiento Backlog:** `REQ-015`
- **Detalle de Mejoras y Cambios:**
  - **[BUGFIX/BACKEND] Idempotencia y Resiliencia de Tokens de Asignación de Visita a Terreno (`visitaTerrenoController.js`):**
    - Preservación y reutilización determinista del token activo cuando el proyecto se encuentra en estado `PENDIENTE_ASIGNACION`, impidiendo que reenvíos de notificación o correcciones de dirección invaliden enlaces previos en correos y WhatsApp.
    - Soporte multi-token histórico en `json_field->'crm_v1'->'tokens_historicos'` consultado transparentemente en `getDatosVisita` y `asignarVisita`. Los enlaces antiguos conservan su validez mientras la solicitud no haya sido asignada o firmada (un solo uso garantizado tras el cierre).
  - **[FEAT/UX] Adaptabilidad Ergonómica del Estructurador en Pantallas de 13" (`GestorOportunidades.vue`):**
    - **Modo Expandido 1-Clic:** Incorporación de botón toggle `[◀ Maximizar Ancho (13")]` / `[▶ Mostrar Datos Cliente]` en la barra de pestañas, permitiendo colapsar el panel lateral izquierdo para que el Estructurador ocupe el 100% del viewport útil (+1000px en notebooks de 13").
    - **Activación de Desplazamiento Horizontal:** Remoción de `.scrollbar-hide` y `overflow-hidden` que bloqueaban visualmente la barra de desplazamiento en Windows/Chrome, habilitando `overflow-x-auto` nativo con riel fluido.
    - **Optimización Dimensional de Columnas:** Eliminación del atributo `w-full` en la cabecera de *Descripción / Equipo* que inflaba desmedidamente el ancho de la tabla, y compactación de anchos mínimos de columnas a 850px base.
    - **Homologación Operativa:** Aplicación de scroll horizontal y anchos compactos en la Pestaña B de Operaciones para coherencia en todo el ciclo de vida de la cotización.

---

## [Portal Web GSP] - Versión 1.0.59
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-09-28 22:45:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Requerimiento Backlog:** `REQ-014`
- **Detalle de Mejoras y Cambios:**
  - **[FEAT/AUTH] Redirección Directa de Login al Kanban Operativo (`useAuth.js`):**
    - Redirección automática de usuarios autenticados hacia la Torre de Control (`torre`), eliminando la pantalla intermedia del dashboard.
  - **[FEAT/UX] Erradicación de Falsa Alerta de Cambios Sin Guardar (`GestorOportunidades.vue`):**
    - Detección reactiva de modo hidratación (`isHydrating`) e inmutabilidad en etapas operativas (>= 3). En Validación, Patio y Faena no se dispara advertencia errónea al volver a la Torre.
  - **[FEAT/UI] Estandarización de Tarjetas del Kanban (`Torre.vue`):**
    - Formato comercial uniforme en todas las etapas operativas: Cliente, Proyecto, Familia de Servicio / Objetivo del Proyecto, Vendedor, Monto y Fecha, eliminando asignaciones rígidas de una sola persona.
  - **[FEAT/UI] Jerarquía Visual y Rediseño de Asignación de Recursos (`GestorOportunidades.vue`):**
    - **Títulos Unificados:** Estandarización a azul técnico corporativo (`text-blue-400 font-bold uppercase`) en todas las secciones, sub-bloques y matriz de aparejos.
    - **Indentación y Árbol de Recursos:** Desplazamiento `pl-8` y guía visual vertical `border-l-2 border-slate-700/60` en las filas hijas para diferenciar inmediatamente el agrupador de sus recursos asignados.
    - **Depuración Visual:** Erradicación de candados (`🔒`), guiones huérfanos (`—`) y emojis distractores (`🚜`, `📋`, `💬`, `⛓️`, `⚡`, `📄`) en columnas de acción y celdas no aplicables, dejando la interfaz 100% limpia.
    - **Cromatismo Unificado:** Homologación estricta de categorías a azul corporativo (`text-blue-400 font-mono`) eliminando amarillos disonantes en flota principal.
    - **Consistencia Semántica:** Corrección del título de aparejos a `Matriz de Aparejos & Implementos de Izaje` (eliminación del prefijo erróneo `3.`) y etiqueta de `Requerimientos de Izaje`.
  - **[GOVERNANCE/DEV] Candado Determinista de Despliegue (Hard Gate):**
    - Implementación de compuerta obligatoria en `deploy_web_now.js` que impide físicamente la conexión SSH si no se ha incrementado `package.json`, si falta el registro en `RELEASE_LOG.md` o si el `REQ` no está completado en `Gestión/tareas.md`.

---

## [PWA GSP - Grúas San Pablo] - Versión 1.0.29
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-09-26 20:30:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/pwa-gsp-dev` (URL: `https://servidor.leanglobal.cl/pwa-gsp-dev/`)
- **Requerimiento Backlog:** `REQ-013`
- **Detalle de Mejoras y Cambios:**
  - **[FEAT/VALIDATION] Verificación Inteligente de Horómetro Motor (`ReportDiarioIzaje.vue`):**
    - **Cálculo y Propuesta Automática:** Al definir la hora de término y colación, el sistema calcula de forma reactiva el `horometroPropuesto` ($\text{horómetro inicial} + \text{horas efectivas}$) y lo sugiere con un chip interactivo *"💡 Usar Sugerido"*, autocompletándolo si el campo está vacío.
    - **Alerta de Horómetro Inferior:** Si se digita un valor menor al inicial, el input se torna rojo con pulsación de error y bloquea el botón para pasar a la firma del mandante.
    - **Alerta de Horómetro Disparado / Outlier:** Si la diferencia excede significativamente el tiempo de faena (posible digitación accidental del odómetro del chasis), se despliega una advertencia visual prominente con botón para *"Reemplazar por Sugerido"* en un solo clic y cuadro de confirmación de seguridad.
  - **[FEAT/CORE] Corrección de Base Mínima y Sobretiempo en Report:**
    - Ajuste de base contractual a 8.0 hrs estándar (o la estipulada en la OT), garantizando que las 9.0 horas efectivas generen exactamente **+1.0 hr** de sobretiempo y **9.0 hrs** a facturar con desglose transparente.

---

## [Portal Web GSP] - Versión 1.0.57
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-09-26 20:30:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Requerimiento Backlog:** `REQ-013`
- **Detalle de Mejoras y Cambios:**
  - **[FEAT/BACKEND] Extracción Dinámica de Piso Mínimo Contractual (`reportDiarioController.js`):**
    - Lectura contractual fidedigna desde `crm_v1.lineas_servicio` de la OT vinculada al equipo/grúa asignado (ej: 8 hrs para Grúa 75 Ton), con fallback general a 8.0 hrs en vez del valor de 4.0 hrs.
    - Recálculo forzado y asegurado de `horas_sobretiempo` y `horas_facturables` en el endpoint de guardado ante cualquier desfase de clientes antiguos.
  - **[FEAT/UX] Desglose Transparente y Alerta de Horómetro en Visor Web (`ModalVisorReport.vue`):**
    - Enriquecimiento de las tarjetas de resumen: *A Facturar* desglosa explícitamente `Base 8.0h + ST +1.0h`, y *Sobretiempo* clarifica `Excedente sobre base 8.0h`.
    - Detección reactiva de anomalías en el horómetro del motor en la web con badge `⚠️ Posible Odómetro` para el analista revisor.
  - **[DATA/FIX] Saneamiento del Report Día 1 (OT 98 / Equipo 43):**
    - Ajuste en base de datos para Report ID 14: `horas_minimas: 8.00`, `horas_sobretiempo: 1.00`, `horas_facturables: 9.00` y horómetro final corregido a `4185.00`.

---

## [PWA GSP - Grúas San Pablo] - Versión 1.0.28
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-09-26 19:35:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/pwa-gsp-dev` (URL: `https://servidor.leanglobal.cl/pwa-gsp-dev/`)
- **Especificación Técnica:** `Spec 55` (`.agents/specs/55_desacoplamiento_viaje_report_y_rediseño_home_pwa_spec.md`)
- **Requerimiento Backlog:** `REQ-012`
- **Detalle de Mejoras y Cambios:**
  - **[FEAT/UX] Rediseño Integral de Vista Principal PWA (`Surveys.vue`):**
    - Organización canónica estructurada en tres tarjetas de identidad visual unificada (fondo gradiente oscuro `#0b1426` a `#17264a`, bordes sutiles y tipografía clara):
      1. **Control de Portón & Patio:** Mantenido intacto como primera prioridad operativa de acceso a instalaciones.
      2. **Registro de Viaje:** Acceso directo a la Hoja de Ruta del Conductor con indicador y animación parpadeante (`animate-pulse`) en rojo o ámbar cuando el conductor tiene un viaje asignado pendiente por iniciar (`ASIGNADO`) o en trayecto (`EN_RUTA`).
      3. **Ingreso de Report Diario:** Acceso directo a la gestión de faena con alerta parpadeante cuando existe actividad pendiente o maquinaria arribada a obra.
    - **Ocultamiento de Ruido Visual:** Se ocultó de la vista principal la sección *"Registrar Inspección/Checklist"*, selects de filtros redundantes y buscador de protocolos, focalizando al operador 100% en sus tareas operativas críticas.

---

## [Portal Web GSP] - Versión 1.0.56
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-09-26 19:35:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Especificación Técnica:** `Spec 55` (`.agents/specs/55_desacoplamiento_viaje_report_y_rediseño_home_pwa_spec.md`)
- **Requerimiento Backlog:** `REQ-012`
- **Detalle de Mejoras y Cambios:**
  - **[FEAT/OPERACIONES] Desacoplamiento de Viaje y Report Diario (`ViajeConductor.vue`):**
    - La vista de viaje del conductor concluye su ciclo de transporte al registrar la llegada a faena (odómetro final, horómetro final, combustible y foto de tablero), mostrando un banner de viaje completado y enlace directo a la PWA (`/pwa-gsp-dev/`) para la gestión de reportes diarios, sin incrustar el formulario multi-día dentro del viaje carretero.
  - **[FEAT/OPERACIONES] Carga Directa de Combustible en Ruta (Cero Validación de Tarjeta):**
    - Se transformó el modal de combustible (`modalCombustible`) de un flujo de 3 pasos (solicitar tarjeta, esperar aprobación de torre, rendir) a un formulario directo de 1 solo paso: Estanque Abastecido (Chasis, Grúa, Reserva), Odómetro, Horómetro, Litros Cargados, Monto y Foto del Voucher.
    - Registro inmediato con `id_autorizacion_copec: 'DIRECTO'` tanto en local/IndexedDB como en backend PostgreSQL.

---

## [PWA GSP - Grúas San Pablo] - Versión 1.0.26
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-09-24 13:10:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/pwa-gsp-dev` (URL: `https://servidor.leanglobal.cl/pwa-gsp-dev/`)
- **Detalle de Mejoras y Cambios:**
  - **[FEAT/MOBILE] Empaquetado APK Nativo Android (GSP TWA):**
    - Saneamiento completo de residuos heredados de otros tenants y configuración del envoltorio nativo `gsp-twa`.
    - Homologación de `twa-manifest.json` y `app/build.gradle` con la identidad oficial de GSP (`cl.leanglobal.pwa_lg_gsp_dev.twa`, nombre *GSP - Grúas San Pablo*, launcher *GSP Operaciones*, URLs `/pwa-gsp-dev/` y paleta dark theme `#18181b` / `#09090b`).
    - Automatización del script de preparación `scripts/prepare-apk.ps1` (`npm run apk:prepare`), versionando y empaquetando `app-release-signed.apk` y `app-release-signed-1.0.26.apk`.
  - **[FEAT/UX] Botón de Descarga APK en Pantalla de Acceso (`Login.vue`):**
    - Habilitación del bloque y botón corporativo *"Descargar App GSP (APK)"* para operadores y conductores en terreno desde dispositivos móviles.

---

## [Portal Web GSP] - Versión 1.0.55
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-09-25 19:35:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Especificación Técnica:** `Spec 54` (`.agents/specs/54_consolidacion_viajes_fletes_y_report_diario_spec.md`)
- **Requerimiento Backlog:** `REQ-011`
- **Detalle de Mejoras y Cambios:**
  - **[FEAT/MOBILE] Control de Combustible Multi-Estanque y Captura Fotográfica de Marcador (`ViajeConductor.vue`):**
    - Despliegue dinámico y explícito de campos de combustible según la configuración técnica del equipo (`esGruaBimotor`: Estanque Chasis y Estanque Grúa/Superestructura). Erradicación de combos y botones de fracciones.
    - Captura fotográfica obligatoria del marcador de combustible tanto en Salida de Patio como en Llegada a Faena.
  - **[FEAT/OPERACIONES] Vinculación Estricta a Base Mínima Comercial del Estructurador:**
    - Lectura contractual directa de `pisoMinimo` desde `lineas_servicio` de la OT en `viajeModel.js`. Erradicación de pisos ficticios hardcodeados.
  - **[FEAT/BACKEND] Handoff Automático de Hito de Traslado a Estructurador y Report Diario (`viajeController.js`):**
    - Al confirmar la llegada a faena, la línea de servicio `TRASLADO` en el estructurador comercial de la OT se transiciona automáticamente a estado `CUMPLIDO`.
    - Inyección desatendida del registro de viaje en el Report Diario (`tedp_reporte_avance`) y en la liquidación ITS (`tits_jornada_detalle`) como `Flete Solo Ida` con sus horas y odómetros reales.
  - **[FEAT/OPERACIONES] Desacoplamiento de Horas en Report Diario e ITS (`ModalITS.vue` y PWA):**
    - El Report Diario inicia su cómputo de faena a partir de la hora de llegada a la obra (`fecha_llegada_faena`), desacoplando estrictamente el tramo de carretera del servicio de izaje.
    - Motor de cálculo de horas condicional en ITS: liquidación exacta de fletes carreteros según tramos (`Flete Solo Ida`, `Flete Solo Retorno`, `Flete Ida y Retorno`) sin aplicarles el piso mínimo de 8 horas contractuales de faena.
  - **[CLEANUP/UI] Depuración de Telemetría Teórica en Hoja de Ruta (`ModalMapaViaje.vue`):**
    - Remoción de tarjeta de velocidades teóricas promedio y máxima, focalizando la vista en bitácora, odómetros, combustible y traza cartográfica limpia.

---

## [Portal Web GSP] - Versión 1.0.54
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-09-25 11:35:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Detalle de Mejoras y Cambios:**
  - **[BUGFIX/TELEMETRÍA] Erradicación de Coordenadas Fallback Espurias en Registro de Viaje (`viajeOfflineSync.js`):**
    - Eliminación de la coordenada por defecto de Chillán (`-36.6172, -72.1148`) en `currentGpsState` que se inyectaba espuriamente al reabrir la app antes de que el GPS satelital obtuviera su primer fix.
    - Inicialización estricta en `null` y validación mandatoria de `fuente === 'GPS_REAL'` antes de emitir cualquier ping automático a la API.
    - Higienización y purga de coordenadas contaminadas en el log histórico de la máquina `TYGC.45-1` (id_log 12) en base de datos PostgreSQL, restaurando el trazado directo y fidedigno Temuco ➔ Valdivia por Ruta 5 Sur.
    - Corrección de fallback de inicialización cartográfica en `ModalMapaViaje.vue`.

---

## [Portal Web GSP] - Versión 1.0.53
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-09-24 21:20:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Requerimiento Backlog:** `REQ-010`
- **Detalle de Mejoras y Cambios:**
  - **[FEAT/UX] Optimización Full-Width y Ampliación de Vista Backlog & Marcha Blanca (`BacklogView.vue`):**
    - Erradicación de la restricción rígida `max-w-7xl`, permitiendo el aprovechamiento íntegro del ancho de la pantalla en monitores amplios.
    - Ensanchamiento de las columnas de la tabla de requerimientos y remoción del clamping `max-w-lg` en las descripciones técnicas.
    - Adaptación responsiva de tarjetas de release y rediseño de alta amplitud visual.
  - **[DATA/DB] Sincronización Automática de Catálogo de Releases y Backlog en PostgreSQL:**
    - Registro persistente de los 10 requerimientos (`REQ-001` a `REQ-010`) y los 7 releases (`v1.0.47` a `v1.0.53`) en las tablas `sch_leangsp.tcfg_backlog` y `sch_leangsp.tcfg_releases`.
    - Actualización preventiva de semillas en `backlogController.js` para blindar la inicialización ante reinicios de servidor.

---

## [Portal Web GSP] - Versión 1.0.52
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-09-24 20:30:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Especificación Gobernadora:** `Spec 16: Sección 13.6 - Desacoplamiento Total entre Despacho de Viaje e Inspección de Pre-Uso`
- **Requerimiento Backlog:** `REQ-009`
- **Detalle de Mejoras y Cambios:**
  - **[FEAT/OPERACIONES] Desacoplamiento Total de Salida de Patio (`GestorOportunidades.vue`):**
    - Botón de acción rápida directo `[ 🚀 Despachar Viaje ]` en la cabecera de cada equipo asignado en Subpestaña 5 "Control de Flota & Despacho", permitiendo el despacho inmediato e independiente del convoy sin requerir la apertura previa del checklist de pre-uso (Template 81).
    - Desbloqueo incondicional del selector de conductor/operador (`:disabled` removido).
    - Flexibilización del Stepper "Estado Pase Terreno" (`🟢 PASE LIBERADO 2/2`) gobernado por el despacho del convoy.
    - Remoción de alertas y compuertas bloqueantes en `finalizarPreparacionSalida()`, permitiendo que el proyecto avance a faena mientras la documentación técnica avanza asíncronamente.

---

## [Portal Web GSP] - Versión 1.0.51
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-09-24 19:45:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Especificación Gobernadora:** `Spec 16: Sección 13 / Spec 53: Visor de Mapa de Telemetría GPS con OpenStreetMap y Pantalla Completa`
- **Requerimientos Backlog:** `REQ-007`, `REQ-008`
- **Detalle de Mejoras y Cambios:**
  - **[FEAT/CARTOGRAFÍA] Visor de Telemetría GPS Cero API Key (`ModalMapaViaje.vue`):**
    - Erradicación definitiva de CartoDB y su marca de agua restrictiva. Adopción de Leaflet con OpenStreetMap (calles por defecto), Esri Satélite HD y Esri Topográfico 100% gratuitos con switcher flotante de 3 estados.
    - Modo Pantalla Completa inmersivo (`100vw × 100vh`) con redibujado forzado (`map.invalidateSize()`).
    - Panel de bitácora cronológica colapsible (`[ 📋 Ocultar/Ver Bitácora ]`) que amplía el mapa al 100% del modal.
    - Navegación interactiva por hitos con animación `flyTo` a zoom 17 y popups descriptivos de odómetro, horómetro y velocidad.
  - **[FIX/CRM] Corrección Autofill y Desbloqueo de Teléfono en Contactos (`GestorOportunidades.vue`):**
    - Desbloqueo de edición de teléfono y correo para contactos preexistentes (`:readonly` eliminado), persistencia reactiva en `autoGuardarContactoManual` y directivas CSS anti-autofill en modo oscuro.
  - **[FEAT/WHATSAPP] Módulo de Desvinculación de Sesión Baileys:**
    - Incorporación de endpoint `/desvincular` en microservicio WhatsApp (puerto 3085) y botón de purga en panel `/admin` para regeneración instantánea de QR.

---

## [Ecosistema GSP - Web, PWA & Backend] - Versión 1.0.50
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-09-24 12:40:00 (-03:00)
- **Rutas de Despliegue:**
  - Frontend Web: `/var/www/html/lg-gsp-dev` (`https://servidor.leanglobal.cl/lg-gsp-dev/`)
  - Frontend PWA: `/var/www/html/pwa-gsp-dev` (`https://servidor.leanglobal.cl/pwa-gsp-dev/`)
  - Backend PM2: `lean-services-gsp` (ID 10, `/home/nodeadmin/proyectos/lean-services-gsp`)
- **Especificación Gobernadora:** `Spec 52: Sistema de Notificaciones Omnicanal (Email + WhatsApp) con Deep Linking Contextual`
- **Requerimiento Backlog:** `REQ-006`
- **Detalle de Mejoras y Cambios:**
  - **[FEAT/OMNICANAL] Servicio Unificado de Notificaciones (`notificacionService.js`):** Despacho concurrente por Correo Transaccional SMTP y WhatsApp (Microservicio Baileys en puerto 3085) para transiciones operativas críticas (Asignación/Reasignación de Visita a Terreno, V°B° Jefatura de ITS, Recepción Contable y Observaciones de Rechazo).
  - **[FEAT/UX] Deep Linking Contextual con Cero Pérdida de Intención:** Preservación de query parameters en Vue Router (`router.beforeEach`) ante sesiones expiradas y restauración automática post-login (`useAuth.js`), navegando directamente al proyecto, sub-pestaña y paso activo (`/crm?id_proyecto=XX&subtab=YY&paso=ZZ`).
  - **[FEAT/PWA] Deep Linking de Terreno en Hash Routing:** Enrutamiento directo a inspecciones de terreno (`/#/inspeccion?id_survey=XX`) con carga reactiva autónoma y encadenamiento de firmas FES.
  - **[AUDIT/DATA] Tabla de Auditoría Transaccional:** Registro persistente en `sch_leangsp.tnot_notification_log` para trazabilidad completa de cada notificación enviada (Email y WhatsApp con E.164 sanitizado).
  - **[CLEANUP] Purga de Tenant Residual:** Eliminación del 100% de referencias cruzadas a otros tenants en modelos y controladores del backend.

---

## [Portal Web GSP] - Versión 1.0.47
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-09-23 13:48:00 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Detalle de Mejoras y Cambios:**
  - **[FEAT/UX] Buscador Omnibox Reactivo en Tablero Kanban (Spec 16 - Sec 11):** Incorporación de barra de búsqueda multi-criterio en tiempo real en la cabecera de `Torre.vue` (N° Cotización, Cliente, Vendedor, Obra/Faena, Recursos), con contador reactivo de coincidencias, tecla de escape rápida (`Esc`) y filtros computados concurrentes.
  - **[FEAT/UX] Visibilidad Universal del Ejecutivo Comercial (Spec 16 - Sec 12):** Micro-etiqueta reactiva `👤 [Ejecutivo]` desplegada en las 6 columnas del Kanban (`Torre.vue`), badge fijo en la barra superior del proceso y campo informativo en Sección 1 Datos de la Oportunidad (`GestorOportunidades.vue`).
  - **[DATA/FIX] Saneamiento Canónico a `tpry_proyecto.id_usuario_creacion`:** Corrección del modelo de datos para alinear la clave foránea real de PostgreSQL, asegurando que jamás viaje `null` desde el frontend y resolviendo los nombres completos concatenando `name_frst` + `apellido_pat` desde `tsec_users`.

---

## [Portal Web GSP] - Versión 1.0.36
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-09-09 16:21:38 (-03:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Detalle de Mejoras y Cambios:**
  - **[FEAT/UX] Stepper de Cierre Económico en 4 Pasos Nativos (Sub-Tab 7):** Sustitución del modal superpuesto por una experiencia secuencial fluida a pantalla completa dividida en 4 fases (`① ITS ➔ ② EDP ➔ ③ Respaldo OC ➔ ④ Factura DTE`) con botones contextuales de avance y retroceso.
  - **[FIX] Estructura y Balanceo DOM en CRM:** Corrección de etiquetas de cierre en `GestorOportunidades.vue`, garantizando 0 errores en compilación de producción con Vite.
  - **[DOCS] Arquitectura FES & Generación PDF para ITS:** Formalización del diseño técnico en `bosquejo_firma.md` bajo los estándares `leanglobal_approval_flow_standard` y `generar_pdf_fes_sin_survey`.

## [Backend GSP] - Versión 1.0.36
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-09-09 16:21:38 (-03:00)
- **Proceso PM2:** `lean-services-gsp` (ID 10)
- **Ruta Remota:** `/home/nodeadmin/proyectos/lean-services-gsp`
- **Detalle de Mejoras y Cambios:**
  - **[FEAT] Sincronización de Servicios & PDFs:** Actualización de `proyectoModel.js` con cálculo contextual determinista por tipo de unidad (`Horas Diarias Minimas`, `Horas Mes Minimas`, `Traslado`, `Valor Fijo`) y normalización idempotente en `asignacionRecursosController.js`.
  - **[PERF] Reinicio en Caliente PM2:** Proceso ID 10 reiniciado con verificación empírica HTTP 200 en endpoints públicos de la API.

---

## [Portal Web GSP] - Versión 1.0.29
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-08-18 16:12:02 (-04:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Detalle de Mejoras y Cambios:**
  - **[FEAT/UX]** **DataGrid Operacional B2B en Asignación de Recursos (Pestaña C):** Reestructuración de alta densidad estilo Excel/Airtable con módulos separados para Flota (Equipos Principales y Apoyo) y Tripulación/Personal, micro-badges de semáforo inline, barra de tiempos compacta con propagación rápida y matriz de aparejos en cuadrícula compacta de 4 columnas.

## [Backend GSP] - Versión 1.0.29
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-08-18 16:12:02 (-04:00)
- **Proceso PM2:** `lean-services-gsp` (ID 10)
- **Ruta Remota:** `/home/nodeadmin/proyectos/lean-services-gsp`
- **Detalle de Mejoras y Cambios:**
  - **[PERF]** **Optimización de Servicios:** Soporte determinista para persistencia y sincronización de recursos asignados a la OT.

## [Portal Web GSP] - Versión 1.0.28
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-08-18 15:45:51 (-04:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Detalle de Mejoras y Cambios:**
  - **[FIX]** **Estructurador de Servicios & Grúas Telescópicas:** Homologación del mapeo de categorías canónicas (`GRUAS TELESCOPICAS`, `CAMIONES`, `PLATAFORMAS`, etc.) para renderizado determinista en Preventa y Operaciones / Validación Diff.
  - **[FIX]** **Estilos de Listas Desplegables (<select>):** Aplicado fondo oscuro `#0a0f1e` y texto blanco `#f8fafc` en todas las opciones de los menús desplegables para eliminar la invisibilidad de texto blanco sobre fondo blanco.

## [Backend GSP] - Versión 1.0.28
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-08-18 15:45:51 (-04:00)
- **Proceso PM2:** `lean-services-gsp` (ID 10)
- **Ruta Remota:** `/home/nodeadmin/proyectos/lean-services-gsp`
- **Detalle de Mejoras y Cambios:**
  - **[FIX]** **Consistencia de Categorías:** Sincronización completa con el catálogo maestro de equipos de la base de datos.

## [Portal Web GSP] - Versión 1.0.27
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-08-18 15:18:14 (-04:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Detalle de Mejoras y Cambios:**
  - **[FIX]** **Flujo de Visita a Terreno & Firma FES:** Resuelta la captura y envío de detalle de servicio, contacto y resolución determinista de coordinador al solicitar y firmar visitas a terreno con PIN FES.
  - **[FEAT]** **Limpieza de Preventa:** Eliminado el ticket legacy 'Se ejecutó Visita a Terreno (Registrar datos aquí)' consolidando el flujo directo de visitas del proyecto.

## [Backend GSP] - Versión 1.0.27
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-08-18 15:18:14 (-04:00)
- **Proceso PM2:** `lean-services-gsp` (ID 10)
- **Ruta Remota:** `/home/nodeadmin/proyectos/lean-services-gsp`
- **Detalle de Mejoras y Cambios:**
  - **[FIX]** **Visitas a Terreno & Coordinación:** Persistencia integral de campos comerciales (`obra_nombre`, `obra_direccion`, `obra_ciudad`, `detalle_servicio`, `contacto_nombre`, `contacto_telefono`, `contacto_email`) en `json_field.crm_v1`, formato limpio en correo HTML y fallback automático de coordinador en `asignarVisita`.

## [Portal Web GSP] - Versión 1.0.26
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-08-18 12:25:55 (-04:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Detalle de Mejoras y Cambios:**
  - **[FEAT]** **Flags de Operación en Preventa:** Implementados los 4 flags de preventa (`Requiere Acreditación`, `Servicio incluye Traslado`, `Requiere Rigger`, `Prevencionista Certificado`) con sincronización bidireccional en el estructurador y presencia explícita en la cotización PDF.
  - **[FEAT]** **Proyección de Costos de Pensiones:** Apertura modular de alimentación en 3 conceptos individuales (Desayuno, Almuerzo, Cena) totalizando 5 items con selección de pagador y valorización monetaria.
  - **[FEAT]** **Acuerdos Comerciales Dinámicos:** Eliminación del encabezado general estático y preservación determinista de modificaciones manuales guardadas en preventa.

## [Backend GSP] - Versión 1.0.26
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-08-18 12:25:55 (-04:00)
- **Proceso PM2:** `lean-services-gsp` (ID 10)
- **Ruta Remota:** `/home/nodeadmin/proyectos/lean-services-gsp`
- **Detalle de Mejoras y Cambios:**
  - **[FEAT]** **Plantilla PDF de Cotización:** Impresión explícita de los 4 flags de condiciones operativas y soporte para esquemas enriquecidos de preventa y pensiones.

## [Portal Web & Backend GSP] - Versión 1.0.24
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-08-07 01:13:25 (-04:00)
- **Ruta de Despliegue Web:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Proceso PM2 Backend:** `lean-services-gsp` (ID 10)
- **Detalle de Mejoras y Cambios:**
  - **[FEAT] Identidad Google Workspace OAuth 2.0:** Autenticación federada corporativa exclusiva para dominios `@arriendosanpablo.cl` y correos autorizados. Eliminada autenticación legacy `@transmac.cl` y sockets POP3.
  - **[FEAT] Rediseño UI Split-Screen Industrial (`Login.vue`):** Interfaz dark mode de alto impacto con fotografía industrial de grúas en faena, telemetría IoT (`99.8% Disponibilidad Flota`, `Estándar ISO 45001 / Rigging Level 5`) y botón de Google integrado limpiamente sin marcos dobles.
  - **[FIX] Generación & Render de Consentimiento FES (Template 500):** Restaurada la clasificación `id_tipo_srv = 0` ('Consentimiento') en PostgreSQL y la consulta API con `LEFT JOIN`, produciendo PDFs de consentimiento 100% poblados con texto legal y metadatos de protocolo.
  - **[FEAT] Asignación Automática de Rol `USR-CONSENT` (id_rol 3):** Removido el desplegable manual de roles del frontend en enrolamiento e implementada inserción automática transparente en `tsec_user_roles` al registrar usuario.

---

## [Portal Web GSP] - Versión 1.0.22
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-08-03 15:35:42 (-04:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Detalle de Mejoras y Cambios:**
  - **[FEAT]** **Ordenamiento de Columnas:** Implementada lógica interactiva para ordenar de forma ascendente/descendente las columnas (ID, Email, Nombre, Rut, Empresa, Estado, Cargo, Nacimiento, FES) al clickear sus encabezados en la grilla de usuarios.

## [Backend GSP] - Versión 1.0.22
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-08-03 15:35:42 (-04:00)
- **Proceso PM2:** `lean-services-gsp` (ID 10)
- **Ruta Remota:** `/home/nodeadmin/proyectos/lean-services-gsp`
- **Detalle de Mejoras y Cambios:**
  - **[FIX]** **Integridad de Datos en BD:** Saneado el mapeo de los 4 administradores enrolados principales en PostgreSQL asignándoles `id_empresa = 9` para consistencia con el filtro de multi-tenant de GSP.

## [Portal Web GSP] - Versión 1.0.21
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-08-03 14:30:35 (-04:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Detalle de Mejoras y Cambios:**
  - **[FEAT]** **Ordenamiento de Columnas:** Implementada lógica interactiva para ordenar de forma ascendente/descendente las columnas (ID, Email, Nombre, Rut, Empresa, Estado, Cargo, Nacimiento, FES) al clickear sus encabezados en la grilla de usuarios.

## [Backend GSP] - Versión 1.0.21
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-08-03 14:30:35 (-04:00)
- **Proceso PM2:** `lean-services-gsp` (ID 10)
- **Ruta Remota:** `/home/nodeadmin/proyectos/lean-services-gsp`
- **Detalle de Mejoras y Cambios:**
  - **[FIX]** **Integridad de Datos en BD:** Saneado el mapeo de los 4 administradores enrolados principales en PostgreSQL asignándoles `id_empresa = 9` para consistencia con el filtro de multi-tenant de GSP.

## [Portal Web GSP] - Versión 1.0.20
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-08-03 11:38:59 (-04:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Detalle de Mejoras y Cambios:**
  - **[FEAT]** **Ordenamiento de Columnas:** Implementada lógica interactiva para ordenar de forma ascendente/descendente las columnas (ID, Email, Nombre, Rut, Empresa, Estado, Cargo, Nacimiento, FES) al clickear sus encabezados en la grilla de usuarios.

## [Backend GSP] - Versión 1.0.20
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-08-03 11:38:59 (-04:00)
- **Proceso PM2:** `lean-services-gsp` (ID 10)
- **Ruta Remota:** `/home/nodeadmin/proyectos/lean-services-gsp`
- **Detalle de Mejoras y Cambios:**
  - **[FIX]** **Integridad de Datos en BD:** Saneado el mapeo de los 4 administradores enrolados principales en PostgreSQL asignándoles `id_empresa = 9` para consistencia con el filtro de multi-tenant de GSP.

## [Portal Web GSP] - Versión 1.0.19
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-07-30 16:46:52 (-04:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Detalle de Mejoras y Cambios:**
  - **[FEAT]** **Ordenamiento de Columnas:** Implementada lógica interactiva para ordenar de forma ascendente/descendente las columnas (ID, Email, Nombre, Rut, Empresa, Estado, Cargo, Nacimiento, FES) al clickear sus encabezados en la grilla de usuarios.

## [Backend GSP] - Versión 1.0.19
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-07-30 16:46:52 (-04:00)
- **Proceso PM2:** `lean-services-gsp` (ID 10)
- **Ruta Remota:** `/home/nodeadmin/proyectos/lean-services-gsp`
- **Detalle de Mejoras y Cambios:**
  - **[FIX]** **Integridad de Datos en BD:** Saneado el mapeo de los 4 administradores enrolados principales en PostgreSQL asignándoles `id_empresa = 9` para consistencia con el filtro de multi-tenant de GSP.

## [Portal Web GSP] - Versión 1.0.18
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-07-30 16:37:49 (-04:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Detalle de Mejoras y Cambios:**
  - **[FEAT]** **Ordenamiento de Columnas:** Implementada lógica interactiva para ordenar de forma ascendente/descendente las columnas (ID, Email, Nombre, Rut, Empresa, Estado, Cargo, Nacimiento, FES) al clickear sus encabezados en la grilla de usuarios.

## [Backend GSP] - Versión 1.0.18
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-07-30 16:37:49 (-04:00)
- **Proceso PM2:** `lean-services-gsp` (ID 10)
- **Ruta Remota:** `/home/nodeadmin/proyectos/lean-services-gsp`
- **Detalle de Mejoras y Cambios:**
  - **[FIX]** **Integridad de Datos en BD:** Saneado el mapeo de los 4 administradores enrolados principales en PostgreSQL asignándoles `id_empresa = 9` para consistencia con el filtro de multi-tenant de GSP.

## [Portal Web GSP] - Versión 1.0.17
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-07-30 11:56:21 (-04:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Detalle de Mejoras y Cambios:**
  - **[FEAT]** **Ordenamiento de Columnas:** Implementada lógica interactiva para ordenar de forma ascendente/descendente las columnas (ID, Email, Nombre, Rut, Empresa, Estado, Cargo, Nacimiento, FES) al clickear sus encabezados en la grilla de usuarios.

## [Backend GSP] - Versión 1.0.17
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-07-30 11:56:21 (-04:00)
- **Proceso PM2:** `lean-services-gsp` (ID 10)
- **Ruta Remota:** `/home/nodeadmin/proyectos/lean-services-gsp`
- **Detalle de Mejoras y Cambios:**
  - **[FIX]** **Integridad de Datos en BD:** Saneado el mapeo de los 4 administradores enrolados principales en PostgreSQL asignándoles `id_empresa = 9` para consistencia con el filtro de multi-tenant de GSP.

## [Portal Web GSP] - Versión 1.0.16
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-07-28 14:02:00 (-04:00)
- **Ruta Web CRM:** `/var/www/html/lg-gsp-dev/` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Detalle de Mejoras y Cambios:**
  - **[FIX]** **Visor de Encuesta (verSurveyPrint):** Corregido fallo en la carga del protocolo que dejaba en blanco encuestas guardadas (ej. Survey 193). Se incorporó `encodeURIComponent` en la consulta por nombre de cliente (`name_empresa_cliente`) y aislamiento `try/catch` en peticiones secundarias de logos y usuario ejecutor para evitar interrupciones de renderizado.

---

## [Portal Web GSP & PWA] - Versión 1.0.15
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-07-28 13:09:30 (-04:00)
- **Ruta Web CRM:** `/var/www/html/lg-gsp-dev/` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Ruta PWA:** `/var/www/html/pwa-gsp-dev/` (URL: `https://servidor.leanglobal.cl/pwa-gsp-dev/`)
- **Detalle de Mejoras y Cambios:**
  - **[FIX]** **Control de Cambios (Diffs) en Preventa:** Restringida la alerta y formateo de modificaciones (línea roja y valores originales) para que opere exclusivamente en la etapa "En Preparación Operaciones" (`id_proyecto_estado === 3`), permitiendo edición limpia en etapa "Cotización".
  - **[FIX]** **Plantilla HTML de Correos B2B:** Eliminado el saludo inicial repetido y el párrafo final redundante de despedida.
  - **[FIX]** **Obra y Versión Dinámicas:** Inyectado el objeto completo del proyecto (`buildPayload()`) al modal de envíos para resolver correctamente el nombre real de la obra (`siteVisit.obra_nombre`) y el número de versión enviado (`v5`, `v25`, etc.).

---

## [Portal Web GSP & PWA] - Versión 1.0.14
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-07-28 12:25:00 (-04:00)
- **Ruta Web CRM:** `/var/www/html/lg-gsp-dev/` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Ruta PWA:** `/var/www/html/pwa-gsp-dev/` (URL: `https://servidor.leanglobal.cl/pwa-gsp-dev/`)
- **Detalle de Mejoras y Cambios:**
  - **[FEAT]** **Visor Web de Inspecciones (`/versurveyprint`):** Integrada la ruta e iframe de previsualización de reportes de visitas a terreno en el Vue Router y Web CRM.
  - **[FEAT]** **Correos B2B Enriquecidos:** Estandarizado el despacho de cotizaciones vía `POST /message` con maquetas HTML comerciales responsivas de tarjetas corporativas.
  - **[FIX]** **Resolución Paramétrica de Logos en PDF:** Incorporada la resolución física de `logo-sanpablo.png` desde la carpeta `/public` del backend con permisos de `nodeadmin`.

## [Backend GSP] - Versión 1.0.14
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-07-28 12:25:00 (-04:00)
- **Proceso PM2:** `lean-services-gsp` (ID 10)
- **Ruta Remota:** `/home/nodeadmin/proyectos/lean-services-gsp`
- **Detalle de Mejoras y Cambios:**
  - **[FIX]** **Logos en PDFs de Cotizaciones:** Corregida la ruta de lectura de logos en `proyectoModel.js` a la carpeta local del proyecto con fallback dinámico in-memory.

---

## [Portal Web GSP] - Versión 1.0.13
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-07-22 23:27:33 (-04:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Detalle de Mejoras y Cambios:**
  - **[FEAT]** **Ordenamiento de Columnas:** Implementada lógica interactiva para ordenar de forma ascendente/descendente las columnas (ID, Email, Nombre, Rut, Empresa, Estado, Cargo, Nacimiento, FES) al clickear sus encabezados en la grilla de usuarios.

## [Backend GSP] - Versión 1.0.13
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-07-22 23:27:33 (-04:00)
- **Proceso PM2:** `lean-services-gsp` (ID 10)
- **Ruta Remota:** `/home/nodeadmin/proyectos/lean-services-gsp`
- **Detalle de Mejoras y Cambios:**
  - **[FIX]** **Integridad de Datos en BD:** Saneado el mapeo de los 4 administradores enrolados principales en PostgreSQL asignándoles `id_empresa = 9` para consistencia con el filtro de multi-tenant de GSP.

## [Portal Web GSP] - Versión 1.0.12
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-07-22 17:52:59 (-04:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Detalle de Mejoras y Cambios:**
  - **[FEAT]** **Expediente de Personal:** Rediseño del modal de edición del especialista liberando el 100% de la columna derecha para los certificados y trasladando la carga de archivos a un sub-modal flotante blur.
  - **[FEAT]** **Navegación e Interacción:** Unificada la grilla de personal con la de equipos eliminando el botón 'Editar', haciendo la fila cliqueable y añadiendo el chevron de navegación.
  - **[FEAT]** **Descarga de PDFs:** Habilitados botones para abrir de forma directa los archivos PDF reales del personal almacenados en el servidor Centos.

## [Backend GSP] - Versión 1.0.12
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-07-22 17:52:59 (-04:00)
- **Proceso PM2:** `lean-services-gsp` (ID 10)
- **Ruta Remota:** `/home/nodeadmin/proyectos/lean-services-gsp`
- **Detalle de Mejoras y Cambios:**
  - **[FIX]** **Normalización de Parámetros:** Corregida la utilidad `dbQuery` para sanitizar el prefijo de guion bajo en parámetros como `_id_empresa` y evitar excepciones de Postgres.
  - **[FIX]** **Acreditación Model:** Corregido el mapeo de certificados de personal cambiando `cp.documento_url` por la columna real `cp.id_doc` en PostgreSQL.
  - **[FEAT]** **Semáforos HSEC:** Implementados los cuatro estados de alertas de vigencias HSEC (Verde, Amarillo, Rojo, Gris) idénticos a los criterios de flota de equipos.
  - **[FEAT]** **Carga de Archivos Históricos:** Ejecutada subida automatizada vía SSH de los 287 archivos PDF reales de trabajadores registrando su respectivo `id_doc` en Postgres.

## [Portal Web GSP] - Versión 1.0.11
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-07-22 15:55:39 (-04:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Detalle de Mejoras y Cambios:**
  - **[FEAT]** **Expediente de Personal:** Rediseño del modal de edición del especialista liberando el 100% de la columna derecha para los certificados y trasladando la carga de archivos a un sub-modal flotante blur.
  - **[FEAT]** **Navegación e Interacción:** Unificada la grilla de personal con la de equipos eliminando el botón 'Editar', haciendo la fila cliqueable y añadiendo el chevron de navegación.
  - **[FEAT]** **Descarga de PDFs:** Habilitados botones para abrir de forma directa los archivos PDF reales del personal almacenados en el servidor Centos.

## [Backend GSP] - Versión 1.0.11
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-07-22 15:55:39 (-04:00)
- **Proceso PM2:** `lean-services-gsp` (ID 10)
- **Ruta Remota:** `/home/nodeadmin/proyectos/lean-services-gsp`
- **Detalle de Mejoras y Cambios:**
  - **[FIX]** **Acreditación Model:** Corregido el mapeo de certificados de personal cambiando `cp.documento_url` por la columna real `cp.id_doc` en PostgreSQL.
  - **[FEAT]** **Semáforos HSEC:** Implementados los cuatro estados de alertas de vigencias HSEC (Verde, Amarillo, Rojo, Gris) idénticos a los criterios de flota de equipos.
  - **[FEAT]** **Carga de Archivos Históricos:** Ejecutada subida automatizada vía SSH de los 287 archivos PDF reales de trabajadores registrando su respectivo `id_doc` en Postgres.

## [Portal Web GSP] - Versión 1.0.10
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-07-22 11:49:12 (-04:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Detalle de Mejoras y Cambios:**
  - **[FIX]** **Layout Público GSP:** Configurado el router-view en App.vue para renderizar de manera limpia la ficha pública sin layouts de barra lateral o cabeceras de la consola.
  - **[FIX]** **Ficha Equipo GSP:** Reescrita FichaEquipoPublica.vue para que consuma de manera nativa los endpoints de flota y certificados del backend de GSP en vez de Transmac, ajustando el pie de página.

## [Backend GSP] - Versión 1.0.10
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-07-22 11:49:12 (-04:00)
- **Proceso PM2:** `lean-services-gsp` (ID 10)
- **Ruta Remota:** `/home/nodeadmin/proyectos/lean-services-gsp`
- **Detalle de Mejoras y Cambios:**
  - **[FIX]** **Mantenimiento:** Sincronizado el reinicio del servidor de backend de GSP.

## [Portal Web GSP] - Versión 1.0.9
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-07-21 13:28:54 (-04:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Detalle de Mejoras y Cambios:**
  - **[FIX]** **Layout Público GSP:** Configurado el router-view en App.vue para renderizar de manera limpia la ficha pública sin layouts de barra lateral o cabeceras de la consola.
  - **[FIX]** **Ficha Equipo GSP:** Reescrita FichaEquipoPublica.vue para que consuma de manera nativa los endpoints de flota y certificados del backend de GSP en vez de Transmac, ajustando el pie de página.

## [Backend GSP] - Versión 1.0.9
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-07-21 13:28:54 (-04:00)
- **Proceso PM2:** `lean-services-gsp` (ID 10)
- **Ruta Remota:** `/home/nodeadmin/proyectos/lean-services-gsp`
- **Detalle de Mejoras y Cambios:**
  - **[FIX]** **Mantenimiento:** Sincronizado el reinicio del servidor de backend de GSP.

## [Portal Web GSP] - Versión 1.0.8
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-07-21 13:21:39 (-04:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Detalle de Mejoras y Cambios:**
  - **[FIX]** **Ficha QR Pública GSP:** Corregida la URL del código QR para redireccionar al portal de GSP (/lg-gsp-dev/equipo/{patente}) en lugar de Transmac.
  - **[FIX]** **Coherencia Tipográfica en Vista 360:** Normalizados los pesos de letra (reemplazando font-black por font-bold) y removidas cursivas e imposiciones de mayúsculas en marca/modelo para alinearse estéticamente con el modal de edición.

## [Backend GSP] - Versión 1.0.8
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-07-21 13:21:39 (-04:00)
- **Proceso PM2:** `lean-services-gsp` (ID 10)
- **Ruta Remota:** `/home/nodeadmin/proyectos/lean-services-gsp`
- **Detalle de Mejoras y Cambios:**
  - **[FIX]** **Mantenimiento:** Sincronizado el reinicio del servidor de backend de GSP para propagar las correcciones del modelo de flota.

## [Portal Web GSP] - Versión 1.0.7
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-07-21 13:13:15 (-04:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Detalle de Mejoras y Cambios:**
  - **[FEAT]** **Filtro Multi-Empresa Reactivo:** Vinculado el selector de empresa de la barra superior con las consultas de proyectos de la Torre de Control, incorporando la opción 'Todas las empresas'.
  - **[FEAT]** **CRUD de Equipos y Certificados:** Integrado el nuevo modal unificado `ModalCrearEditarEquipo.vue` para el registro, edición de maquinaria y carga/gestión digital de sus documentos en la Vista 360.

## [Backend GSP] - Versión 1.0.7
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-07-21 13:13:15 (-04:00)
- **Proceso PM2:** `lean-services-gsp` (ID 10)
- **Ruta Remota:** `/home/nodeadmin/proyectos/lean-services-gsp`
- **Detalle de Mejoras y Cambios:**
  - **[FEAT]** **Filtro de Empresa Dinámico:** Ajustado el controlador de proyectos para permitir consultar el total consolidado de empresas cuando se selecciona 'all'.
  - **[FEAT]** **API de Equipos normalizada:** Actualizado el backend de equipos para persistir campos técnicos normalizados de la migración y proveer catálogo de tipos de certificados.

## [Portal Web GSP] - Versión 1.0.6
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-07-21 12:50:43 (-04:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Detalle de Mejoras y Cambios:**
  - **[FEAT]** **Filtro Multi-Empresa Reactivo:** Vinculado el selector de empresa de la barra superior con las consultas de proyectos de la Torre de Control, incorporando la opción 'Todas las empresas'.
  - **[FEAT]** **CRUD de Equipos y Certificados:** Integrado el nuevo modal unificado `ModalCrearEditarEquipo.vue` para el registro, edición de maquinaria y carga/gestión digital de sus documentos en la Vista 360.

## [Backend GSP] - Versión 1.0.6
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-07-21 12:50:43 (-04:00)
- **Proceso PM2:** `lean-services-gsp` (ID 10)
- **Ruta Remota:** `/home/nodeadmin/proyectos/lean-services-gsp`
- **Detalle de Mejoras y Cambios:**
  - **[FEAT]** **Filtro de Empresa Dinámico:** Ajustado el controlador de proyectos para permitir consultar el total consolidado de empresas cuando se selecciona 'all'.
  - **[FEAT]** **API de Equipos normalizada:** Actualizado el backend de equipos para persistir campos técnicos normalizados de la migración y proveer catálogo de tipos de certificados.

## [Portal Web GSP] - Versión 1.0.5
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-07-21 12:46:06 (-04:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Detalle de Mejoras y Cambios:**
  - **[FEAT]** **Filtro Multi-Empresa Reactivo:** Vinculado el selector de empresa de la barra superior con las consultas de proyectos de la Torre de Control, incorporando la opción 'Todas las empresas'.
  - **[FEAT]** **CRUD de Equipos y Certificados:** Integrado el nuevo modal unificado `ModalCrearEditarEquipo.vue` para el registro, edición de maquinaria y carga/gestión digital de sus documentos en la Vista 360.

## [Backend GSP] - Versión 1.0.5
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-07-21 12:46:06 (-04:00)
- **Proceso PM2:** `lean-services-gsp` (ID 10)
- **Ruta Remota:** `/home/nodeadmin/proyectos/lean-services-gsp`
- **Detalle de Mejoras y Cambios:**
  - **[FEAT]** **Filtro de Empresa Dinámico:** Ajustado el controlador de proyectos para permitir consultar el total consolidado de empresas cuando se selecciona 'all'.
  - **[FEAT]** **API de Equipos normalizada:** Actualizado el backend de equipos para persistir campos técnicos normalizados de la migración y proveer catálogo de tipos de certificados.

## [Portal Web GSP] - Versión 1.0.4
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-07-21 12:39:32 (-04:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Detalle de Mejoras y Cambios:**
  - **[FEAT]** **Filtro Multi-Empresa Reactivo:** Vinculado el selector de empresa de la barra superior con las consultas de proyectos de la Torre de Control, incorporando la opción 'Todas las empresas'.
  - **[FEAT]** **CRUD de Equipos y Certificados:** Integrado el nuevo modal unificado `ModalCrearEditarEquipo.vue` para el registro, edición de maquinaria y carga/gestión digital de sus documentos en la Vista 360.

## [Backend GSP] - Versión 1.0.4
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-07-21 12:39:32 (-04:00)
- **Proceso PM2:** `lean-services-gsp` (ID 10)
- **Ruta Remota:** `/home/nodeadmin/proyectos/lean-services-gsp`
- **Detalle de Mejoras y Cambios:**
  - **[FEAT]** **Filtro de Empresa Dinámico:** Ajustado el controlador de proyectos para permitir consultar el total consolidado de empresas cuando se selecciona 'all'.
  - **[FEAT]** **API de Equipos normalizada:** Actualizado el backend de equipos para persistir campos técnicos normalizados de la migración y proveer catálogo de tipos de certificados.

## [Portal Web GSP] - Versión 1.0.3
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-07-21 12:16:14 (-04:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Detalle de Mejoras y Cambios:**
  - **[FIX]** **Independización del Tema en Consola:** Reemplazada la clave genérica 'theme' por 'gsp-theme' en el localStorage del portal para evitar interferencias estéticas (menú lateral en color blanco) causadas por la selección de tema en aplicaciones hermanas del mismo dominio.

## [Backend GSP] - Versión 1.0.3
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-07-21 12:16:14 (-04:00)
- **Proceso PM2:** `lean-services-gsp` (ID 10)
- **Ruta Remota:** `/home/nodeadmin/proyectos/lean-services-gsp`
- **Detalle de Mejoras y Cambios:**
  - **[FEAT]** **Mantenimiento:** Sincronizado el reinicio del servidor de backend de GSP.

## [Portal Web GSP] - Versión 1.0.2
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-07-21 11:59:30 (-04:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Detalle de Mejoras y Cambios:**
  - **[FIX]** **Eliminación de Mapas en Cotizaciones:** Ocultado el elemento gráfico del mapa Yandex en la previsualización e impresión de cotizaciones para mostrar exclusivamente Latitud y Longitud en formato de texto.
  - **[FEAT]** **Tabla de Estructurador de Servicios:** Integrado el desglose completo de líneas de servicio (Tarifas Comerciales) y totales de cotización en el reporte de impresión de cotizaciones.

## [Backend GSP] - Versión 1.0.2
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-07-21 11:59:30 (-04:00)
- **Proceso PM2:** `lean-services-gsp` (ID 10)
- **Ruta Remota:** `/home/nodeadmin/proyectos/lean-services-gsp`
- **Detalle de Mejoras y Cambios:**
  - **[FEAT]** **Estructurador de Servicios:** Sincronizado el segmento estructurador y las líneas de servicio cotizadas reales en la creación de cotizaciones.

## [Portal Web GSP] - Versión 1.0.1
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-07-20 22:32:50 (-04:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Detalle de Mejoras y Cambios:**
  - **[FEAT]** **Semáforos por Máxima Severidad:** Implementada agregación por riesgo (Rojo > Amarillo > Verde > Gris).
  - **[FIX]** **URL Singular de Archivos:** Ajustada la ruta de previsualización a `/api/archivo/ver/:id`.

## [Backend GSP] - Versión 1.0.1
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-07-20 22:32:50 (-04:00)
- **Proceso PM2:** `lean-services-gsp` (ID 10)
- **Ruta Remota:** `/home/nodeadmin/proyectos/lean-services-gsp`
- **Detalle de Mejoras y Cambios:**
  - **[FEAT]** **Evaluación SQL en `tequEquipoModel.getEquipos()`:** Agregada evaluación por máxima severidad en la carga inicial de flota.
  - **[FEAT]** **Endpoint de Archivos Físicos:** Expuesta la ruta `/api/archivo/ver/:id` leyendo de `/u05/LeanDocs/GSP/Equipos/`.

## [Portal Web GSP] - Versión 1.0.1
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-07-20 22:20:00 (-04:00)
- **Ruta de Despliegue:** `/var/www/html/lg-gsp-dev` (URL: `https://servidor.leanglobal.cl/lg-gsp-dev/`)
- **Detalle de Mejoras y Cambios:**
  - **[FEAT]** **Semáforos de Severidad Estricta en Flota:** Implementado cálculo dinámico en PostgreSQL que asigna estados por máxima severidad: Rojo (Vencido < HOY), Amarillo (Alerta <= 30 días), Verde (Vigente > 30 días) y Gris (Sin Documentos ✕).
  - **[FIX]** **Ruta de Visualización de Documentos:** Corregida la URL de previsualización en `Vista360.vue` al prefijo singular `/api/archivo/ver/:id` para abrir de forma directa los PDFs escaneados desde `/u05/LeanDocs/GSP/Equipos/`.
  - **[FEAT]** **Sincronización de KPIs y Filtros:** Actualizadas las tarjetas del encabezado ("Total Flota", "A Vencer", "Vencidos") y botones de filtro para considerar la severidad combinada de certificados legales y generales.

## [Backend GSP] - Versión 1.0.1
- **Ambiente:** `dev`
- **Fecha de Despliegue:** 2026-07-20 22:20:00 (-04:00)
- **Proceso PM2:** `lean-services-gsp` (ID 10)
- **Ruta Remota:** `/home/nodeadmin/proyectos/lean-services-gsp`
- **Detalle de Mejoras y Cambios:**
  - **[FEAT]** **Evaluación SQL en `tequEquipoModel.js`:** Incorporadas expresiones `CASE` con `FILTER (WHERE ...)` en la función `getEquipos()` para calcular el semáforo `estado_doc_legal` y `estado_doc_gral` directamente en la base de datos PostgreSQL.
  - **[FEAT]** **Servicio de Lectura de Archivos:** Incorporado `verArchivoById` en `archivoController.js` y expuesto `/api/archivo/ver/:id` en `archivoRoutes.js`.
