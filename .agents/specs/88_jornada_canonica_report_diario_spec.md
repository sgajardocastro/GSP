# SPEC-088: Identidad canónica de la jornada del Report Diario (cierre garantizado)

- **Requerimiento:** `REQ-1060`
- **Caso origen:** `CASO-20261020-01` (Robert Rodríguez, OT `GSP-2610-233-016`, grúa `DZXL.21-0` id 33). Antecedentes: `CASO-20261007-01`, `CASO-20261008-01`, `CASO-20261014-01`.
- **Versiones objetivo:** PWA `v1.0.53` + Backend API (controller `reportDiarioController.js`).
- **Estado:** Aprobado por el usuario ("aplica el plan que propones", 2026-10-20 22:08).
- **Checkpoint previo:** commit `261e436`, tag `checkpoint-pre-req1060-jornada-canonica`.

---

## 1. Problema (evidencia empírica)

### 1.1 Logs nginx PROD del 20-10-2026 (operador id 49)
| Hora | Llamada | Observación |
|---|---|---|
| 16:02:09 | `GET /reports/usuario/pendientes?id_user=49` | La consola resuelve la OT 16 con `id_equipo=45` (viaje `vj-16-45-nr3c3`, IDA/ASIGNADO) |
| 16:02:23 | `GET /operaciones/report/contexto/16?id_equipo=45` | La vista busca la jornada por equipo 45 |
| 16:02:59 | `POST /operaciones/report/inicio-jornada` | Se guarda con equipo **33** (`equipoSeleccionado` cae a `equipos[0]` porque 45 no está en `tpry_rel_equipo`) |
| 19:18:49 | `GET /operaciones/report/contexto/16?id_equipo=45` | `WHERE id_equipo = 45 AND JORNADA_EN_CURSO` = 0 filas, así que muestra **Momento 1 en blanco** |
| 19:24:44 | `POST /operaciones/report/inicio-jornada` | El operador reingresa el inicio y se sobrescribe el registro 22 |
| 19:29:54 | `POST /operaciones/report/guardar` | Cierra el registro 22 |

### 1.2 Estado de la OT 16 en PROD
| id | Fecha | Día | Observación |
|---|---|---|---|
| 16 | 13-10 | 1 | OK |
| 17 | 14-10 | 2 | Regularizado a mano el 14-10 |
| 23 | 15-10 | **1** | Creado por INSERT al cerrar; dejó huérfano al registro 22 |
| 26 | 16-10 | **1** | INSERT al cerrar (mismo patrón) |
| 27 | 19-10 | **1** | INSERT al cerrar (mismo patrón) |
| 22 | 20-10 | **1** | Creado el **15-10 10:23** como huérfano y reciclado cada mañana por `inicio-jornada` (UPDATE sin filtro de fecha) |

**Conclusión:** el problema ocurrió **todos los días** desde el 15-10. Además, `dia_correlativo` quedó en 1 porque se calcula con los reportes del equipo 45, que no tiene ninguno.

### 1.3 Causa raíz
1. Hay tres definiciones distintas de "jornada activa": la consola filtra solo por OT, la vista por OT + equipo de la URL, y el guardado de inicio por OT + equipo del selector.
2. Hay tres fuentes distintas de `id_equipo`: el viaje del chofer, `lineas_servicio` del CRM y `tpry_rel_equipo`.
3. Hay valores por defecto silenciosos: `equipos[0]`, el equipo inventado `BGDF.90-4`, "el primer equipo de la flota", `id_user_operador || 1` y `|| 55`.
4. `/report/guardar` sin `id_reporte_avance` siempre hace INSERT, aunque exista una jornada abierta. Eso genera duplicados y huérfanos.
5. Ninguna búsqueda filtra por fecha, así que una jornada huérfana se recicla otro día.

---

## 2. Definiciones canónicas (invariantes)

- **INV-1 (estado canónico):** una jornada está abierta si y solo si `estado_reporte = 'JORNADA_EN_CURSO'`. `estado_jornada` es informativo. Ejemplo: el registro 5 de la OT 2 está `VALIDADO_ANALISTA` y por lo tanto NO está abierto.
- **INV-2 (huérfano confirmado):** es una jornada abierta cuya `fecha_reporte` es anterior a hoy (America/Santiago) y para la que ya existe, en la misma OT y equipo, un reporte cerrado (`estado_reporte <> 'JORNADA_EN_CURSO'`) con la misma `fecha_reporte`. El resolvedor la ignora y la registra en log (`[REQ-1060][HUERFANO]`). No se borra ni se modifica (cero SQL manual).
- **INV-3 (identidad):** la identidad de la jornada es `id_reporte_avance`. El `id_equipo` canónico de una jornada es el de su propio registro.
- **INV-4 (equipo canónico de la OT):** el orden de prioridad es:
  1. el equipo de la jornada abierta resuelta;
  2. el `id_equipo` solicitado, si pertenece a la lista de equipos de la OT;
  3. el primer equipo de la lista de la OT, que se arma con `tpry_rel_equipo`, luego `ejecucion_v1.equipos_asignados` y luego `crm_v1.lineas_servicio[tipo GRUA].equipo_asignado_id`.
  
  Si no hay equipos, la lista queda vacía y la UI bloquea con un mensaje explícito. Se **elimina** el fallback "primer equipo de toda la flota".
- **INV-5 (no duplicados):** `/report/guardar` sin `id_reporte_avance` adopta la jornada abierta de la misma OT y equipo canónico (UPDATE) en vez de insertar otra.
- **INV-6 (rollover por ventana máxima de turno de 12 hrs sin bloqueo matinal — *Actualizado por `INV-16` en `REQ-1203`*):** `/report/inicio-jornada` actualiza una jornada abierta si pertenece al mismo turno activo. Mientras una jornada en `JORNADA_EN_CURSO` lleve **menos de `12 horas` desde su hora real de inicio (`fecha_inicio_servicio`)**, permanece 100% abierta y en curso (protegiendo turnos nocturnos que cruzan las `00:00 hrs`). Si superó las `12 horas` sin cerrarse, el motor ejecuta automáticamente el **Cierre por Defecto (`INV-16`)** y habilita la nueva jornada sin bloqueo `409`.
- **INV-7 (fecha local):** toda fecha por defecto se calcula en `America/Santiago`; no se usa `toISOString().split('T')[0]` en este flujo.
- **INV-8 (usuario real):** `id_user_operador` sale de la persona con rol OPERADOR de la OT; si no hay, se usa el usuario autenticado de la PWA (`localStorage.perfil.id_user`). Nunca `1` ni `55`. Si el backend no puede resolverlo, responde 400.
- **INV-9 (herencia de modalidad comercial y cero horas mínimas en Valor Fijo, con inmunidad ante líneas mixtas — *Actualizado por `REQ-1217`*):** el Report Diario hereda la modalidad de la cotización comercial (`tpry_proyecto.json_field.crm_v1.lineas_operativas_vigentes` o `lineas_servicio`).
  - **Filtro estricto de líneas de equipo/grúa:** `esModalidadValorFijoOT` evalúa **exclusivamente** las líneas correspondientes a equipos/grúas principales (excluyendo líneas de `PERSONAL`/`RIGGER` y `TRASLADO`/`FLETE`). Si la grúa principal está pactada por horas (`HORA`, `MINIMA`, `MES`), el Report Diario mantiene modalidad horaria (`HRS_DIA` o `HRS_MES`) y su `pisoMinimo` contractual, **aun cuando la misma cotización incluya un Rigger, Flete o ítem adicional en `Valor Fijo`** (los cuales se liquidan exclusivamente en ITS/EDP).
  - Solo si la línea de equipo/grúa correspondiente tiene `unidad == 'Valor Fijo'` / `'Global'` / `'Suma Alzada'` (o `pisoMinimo == 0` sin tarificación horaria):
    - `tedp_reporte_avance.horas_minimas` se persiste obligatoriamente como `0.0`.
    - `tedp_reporte_avance.unidad_cobro` se persiste como `'VALOR_FIJO'`.
    - Queda estrictamente prohibido que `resolverPisoMinimoContractualOT` retorne un fallback de `8.0` horas para servicios pactados a suma alzada o sin piso pactado explícito.
- **INV-10 (desacople de cobro al mandante vs liquidación de RRHH — *Actualizado por `REQ-1225` y completado E2E en `REQ-1228`*):** en servicios a Valor Fijo (`esValorFijo === true` / `unidad_cobro = 'VALOR_FIJO'`), el Report Diario, el motor EDP y sus salidas documentales omiten toda leyenda o imputación de "Piso mínimo contractual", "Total Facturable", "Para Estado Pago" y "Horas a Facturar", manteniendo intactas las horas operadas reales para liquidación de personal de terreno (RRHH):
  - **Eslabón 1 — Captura UI (`ModalVisorReport.vue` & PWA):** cuando `esValorFijo` es verdadero, `horasFacturablesCalculadas` retorna `0` y `esHorasFacturablesModificadas` retorna `false`; en el visor web, la tarjeta #5 se rotula `📋 Modalidad de Cobro` mostrando **`Valor Fijo`** (suprimiendo el input manual de `horas_facturables` incluso en `modoAjuste`) con pie `Suma Alzada OT · Operadas ${formatHorasHHMM(horasOperacionReal)}h (RRHH)`; la tarjeta #6 (`⚡ Sobretiempo`) muestra pie `Suma Alzada OT (Sin sobretiempo)`; y el resumen del modal de firma PIN FES imprime `Modalidad Cobro: Valor Fijo (Suma Alzada)`.
  - **Eslabón 2 — Contrato API & Motor (`reportDiarioController.js` & `motorValorizacionService.js`):** en todas las escrituras de `tedp_reporte_avance` (`guardarInicioJornada`, `ejecutarRolloverJornadasProyecto`, `guardarReportDiario`, `validarReportDiario`, `regularizarReporteManual`, `getReportContexto`), cuando la modalidad resuelta (`modalidadCobroOT` / `modalidadCobroAdmin` / `unidad_cobro`) es `'VALOR_FIJO'`, se persiste deterministamente `horas_facturables = 0.00`, `horas_sobretiempo = 0.00`, `horas_minimas = 0.00` y `unidad_cobro = 'VALOR_FIJO'`, preservando `horas_operadas` intacto para `construirLiquidacionPersonalDiaReport` e `itsController.js` (pago de operador/rigger y viáticos RRHH). En `motorValorizacionService.conciliarEdpProyectoCanonica`, cuando `modalidad === 'VALOR_FIJO'` o `unidad_cobro === 'VALOR_FIJO'`, se fuerza `hFact = 0` y `hST = 0` manteniendo `efectivas` en `totalHorasOperadas`, garantizando `total_horas_facturables === 0` incluso sobre filas históricas.
  - **Eslabón 3 — Persistencia Relacional PostgreSQL (`tedp_reporte_avance`):** las filas activas de servicios `VALOR_FIJO` almacenan `unidad_cobro = 'VALOR_FIJO'`, `horas_minimas = 0.00`, `horas_facturables = 0.00` y `horas_sobretiempo = 0.00`, conservando `horas_operadas` con el tiempo real operado en faena.
  - **Eslabón 4 — Visualización Interna Consola Web (`GestorOportunidades.vue` Sub-tab 6):** mediante `esOtValorFijoReports` (verdadero si existen reports activos con `unidad_cobro` que incluya `'FIJO'`, o si no hay reports horarios y la línea principal comercial de la OT es `Valor Fijo`), la tarjeta KPI acumulada reemplaza `💰 Horas a Facturar` por **`📋 Horas Operadas (RRHH)`** con valor `resumenKpiReports.totalOperadas` `HRS` y subtítulo `Σ Operadas Faena (Suma Alzada OT)`; y la columna `FACTURABLES` de la tabla imprime el badge **`Valor Fijo`** cuando `unidad_cobro` incluye `'FIJO'`.
  - **Eslabón 5 — Salida Documentos Oficiales PDF (`reportDiarioPdfService.js` & `edpPdfService.js`):** en `reportDiarioPdfService.js`, la tabla `3. Liquidación de Jornada y Tiempos de Servicio` rotula `Horas Operadas` (`${horasOperadas} hrs` / `Respaldo Técnico`) y `Sobretiempo: No aplica` (`Modalidad Valor Fijo`); y en `edpPdfService.js` (`L724`), al garantizar `totalHorasFacturables === 0`, la carátula PDF del EDP renderiza el bloque contractual **`VALOR FIJO / SUMA ALZADA`** con respaldo de días/registros validados.
- **INV-11 (invariante de fecha en selección de grúa PWA):** la PWA de terreno (`Surveys.vue` y `ReportDiarioIzaje.vue`) solo ofrece para iniciar o visualizar jornadas aquellas grúas cuya vigencia en `tpry_rel_equipo` contemple la fecha actual (`fecha_hoy_cl BETWEEN fecha_plan_ini AND fecha_plan_fin`) y cuyo estado no sea `REEMPLAZADO` ni `CANCELADO`.
- **INV-12 (Pureza Documental, Inclusión de Hoja Verde Autorizada y Candado Duro Anti-Draft Loop en `reportDiarioPdfService.js` — Ref. `REQ-1198` / Actualizado por `REQ-1218`):**
  - La generación de PDF de Report Diario acepta el parámetro explícito `excluirAnexos` (por defecto heredado desde `incluir_anexos_dossier` del EDP o `false` para incluir respaldos autorizados): cuando `excluirAnexos === true`, omite la concatenación de respaldos escaneados/adjuntos secundarios, entregando exclusivamente la plana oficial sellada con FES (`FES-REP-`).
  - **Candado Duro Anti-Draft Loop (Inmutable, sin falsos positivos sobre Hoja Verde):** Incluso en modo completo (`excluirAnexos === false`), `reportDiarioPdfService.js` prohíbe concatenar como anexo cualquier archivo PDF que:
    1. Corresponda al propio `rep.id_doc_pdf` actualmente activo del reporte (anti-bucle recursivo).
    2. Presente estructura de Report Diario digital generado por el sistema (`Report Diario Digital` / `FOLIO: REP-` / `CERTIFICACION DIGITAL ANALISTA PMO`) **y** carezca de sello `FES-REP-` o tenga OT (`codi_proyecto`) o `dia_correlativo` discrepante respecto del Report Diario oficial en curso.
  - **Prohibición de bloqueo ciego por nombre/tipo (`REQ-1218`):** Queda prohibido descartar un archivo autorizado explícitamente en `privacidad_pdf.docs_incluidos_pdf` únicamente por tener `tipo_doc === 'REPORT_DIARIO'` o nombre `Report_Diario_...` cuando corresponde a una hoja verde escaneada/adjunta (sin estructura de borrador digital del sistema ni coincidir con `rep.id_doc_pdf`).
  - Todo anexo que incumpla las condiciones de pureza se descarta automáticamente con traza de auditoría en log (`[ANTI-DRAFT-LOCK]`), impidiendo bucles recursivos o inclusión de borradores obsoletos en el Dossier EDP.

---

## 3. Diseño

### 3.1 Backend: función única `resolverJornadaActiva(id_proyecto, { id_reporte_avance, id_equipo, id_user })`
1. Si viene `id_reporte_avance` y la fila es de la OT y está abierta, la retorna.
2. Obtiene todas las jornadas abiertas de la OT (INV-1), con `fecha_reporte_str` (`YYYY-MM-DD`) y `hora_inicio_str` (`HH24:MI` en America/Santiago). Descarta los huérfanos confirmados (INV-2).
3. Elige en este orden:
   - la que coincide con `id_equipo`;
   - si queda una sola, esa (corrige el equipo);
   - si hay varias, la del operador `id_user`;
   - si sigue siendo ambiguo, retorna `null` y la lista `abiertas`.
4. Retorna `{ jornada, abiertas, huerfanos }`, con la marca `es_dia_anterior` según la fecha local.

La usan `getReportContexto`, `getReportsPendientesUsuario`, `guardarInicioJornada` y `guardarReportDiario`.

### 3.2 Backend: endpoints
- **`GET /operaciones/report/contexto/:id_proyecto?id_equipo&id_reporte_avance&id_user`**
  - Equipo canónico según INV-4; `dia_sugerido` se calcula con el equipo canónico.
  - Nuevos campos de respuesta: `id_equipo_solicitado`, `equipo_corregido` (boolean), `jornadas_abiertas` (array) y `fecha_hoy` (America/Santiago).
- **`GET /reports/usuario/pendientes`**
  - Una fila por OT (se deduplica por `id_proyecto`).
  - El `id_equipo` del ítem se toma, en orden, de: jornada abierta, `tpry_rel_equipo`, viaje y CRM.
  - Nuevo campo `id_reporte_avance_activo`; `jornada_datos` incluye `id_equipo`.
- **`POST /operaciones/report/inicio-jornada`**
  - Valida `id_equipo` (400 si falta).
  - Usa el resolvedor por OT + equipo. Si hay una jornada abierta del mismo día, hace UPDATE (idempotente). Si es de un día anterior, responde 409 `JORNADA_ANTERIOR_ABIERTA` (INV-6). Si no hay, hace INSERT.
- **`POST /operaciones/report/guardar`**
  - Sin `id_reporte_avance`, adopta la jornada abierta (INV-5) y lo registra en log `[REQ-1060][ADOPCION]`.
  - Se reemplaza `|| 55` por un 400.
  - La fecha por defecto pasa a ser local.

### 3.3 PWA: consola `Surveys.vue`
- `abrirReportDiario(idProyecto, idEquipo, idReporteAvance)` agrega `&id_reporte_avance=` cuando existe. Todos los botones de Report pasan `r.id_reporte_avance_activo`.

### 3.4 PWA: `ReportDiarioIzaje.vue`
1. Lee `route.query.id_reporte_avance`. Si no viene, usa el respaldo local `gsp_jornada_activa_<id_proyecto>`.
2. `cargarContexto` envía `id_equipo`, `id_reporte_avance` e `id_user`. **Siempre** adopta `d.id_equipo_seleccionado` como equipo canónico y hace `router.replace` del query.
3. Hidrata `form.fecha_reporte` y `form.hora_inicio` desde `fecha_reporte_str` y `hora_inicio_str` de la jornada. Si `es_dia_anterior`, muestra un aviso con la fecha.
4. Si falla el contexto, muestra un estado de error con el botón **Reintentar**, y Momento 1 y Momento 2 quedan deshabilitados (`errorContexto`). No se muestran valores por defecto que puedan confundir al operador.
5. `equipoSeleccionado` ya no inventa equipos: retorna el canónico o `null`. La UI muestra "OT sin equipo asignado" y bloquea el guardado.
6. Al guardar el inicio, persiste el respaldo local `{ id_reporte_avance, id_equipo, fecha_reporte }`. Al sellar el report, lo elimina.
7. Ir a Momento 2 sin `idReporteAvanceActivo` queda bloqueado con el mensaje "Primero guarda el Inicio de Jornada". Es un bloqueo de identidad, no de datos: el horómetro y la foto siguen siendo opcionales según SPEC-084.
8. `id_user_operador` según INV-8. La fecha por defecto es local (INV-7).
9. Si hay varias `jornadas_abiertas` y ninguna resuelta, muestra un aviso para elegir el equipo con los chips.

---

## 4. Fuera de alcance (requieren decisión del usuario)
- Índice único parcial en BD (opción B, no autorizada).
- Corrección de `dia_correlativo` histórico de la OT 16 (registros 22, 23, 26 y 27).
- Cierre administrativo del registro 21 (OT 23, operador 62, abierto desde el 15-10, sin reporte cerrado ese día): con esta versión se le presentará al operador para cerrarlo.
- Cambios en la consola web (`ViajeConductor.vue`, que aún envía `|| 55` desde el cliente).

---

## 5. Criterios de aceptación / prueba E2E (`scripts/qa_e2e_jornada_req1060.cjs`, contra DEV)
Fixture aislado en `sch_leangsp`: OT de prueba `QA-REQ1060-E2E`, equipo A en `tpry_rel_equipo` y viaje del operador con equipo B distinto (reproduce el CASO-14 y el CASO-20). Al terminar se limpia.

| TC | Escenario | Esperado |
|---|---|---|
| TC-01 | Consola: pendientes del operador | 1 fila por OT; `id_equipo` = A (no B) |
| TC-02 | Contexto con `id_equipo=B` (equipo del viaje) | `id_equipo_seleccionado`=A, `equipo_corregido`=true, sin jornada |
| TC-03 | Inicio de jornada con A | 200, `JORNADA_EN_CURSO` |
| TC-04 | **Reingreso** con contexto `?id_equipo=B` (sin id) | `jornada_activa.id_reporte_avance` = el del TC-03 |
| TC-05 | Reingreso con `?id_reporte_avance` | Misma jornada |
| TC-06 | Consola tras el inicio | `id_reporte_avance_activo` = el del TC-03 |
| TC-07 | Doble inicio el mismo día | Mismo id (UPDATE), 1 sola abierta |
| TC-08 | Guardar sin `id_reporte_avance` | Adopta (mismo id), 0 abiertas, 0 duplicados |
| TC-09 | Huérfano confirmado de un día anterior | Ignorado por el resolvedor |
| TC-10 | Abierta de un día anterior + acceso/inicio de hoy (`INV-16`) | Auto-cierra día previo en `CERRADO_POR_DEFECTO` y habilita `200 OK` inicio del día actual sin bloqueo `409` |
| TC-11 | Inicio sin `id_equipo` | 400 |
| TC-12 | Guardar sin `id_user_operador` resoluble | 400 (no 55) |
| TC-13 | Día siguiente | `dia_sugerido` = día calendario / correlativo siguiente |

Gate: **100% PASA** en DEV antes de desplegar a PROD. Además: build de la PWA con 0 errores y HTTP 200 en DEV y PROD.

---

## 6. Evolución Estructural `REQ-1203` (28-Nov-2026): Folio Canónico Único, Doble Candado Independiente (EDP vs. ITS), Edición de Fecha de Report y Rollover Diario Automático

### 6.1. `INV-13`: Folio Canónico Único Universal del Report Diario (`REP-{OT}-D{Día}`)
1. **Regla de Identidad Visual y Documental:**
   - Todo Report Diario de faena posee un **único folio canónico de negocio**:
     $$\text{folio\_report} = \text{REP-}\{\text{codi\_proyecto}\}\text{-D}\{\text{dia\_correlativo}\}$$
     *(Ejemplo: `REP-GSP-2611-00088-D1`)*.
   - Queda terminantemente prohibido mostrar al usuario o imprimir en PDFs nomenclaturas dispares como `REG-{id_proyecto}-D{dia}-{timestamp}`, `REP-OPERATIVO-{id_reporte_avance}` o `DOC-FIS-{id_reporte_avance}`.
2. **Los 5 Eslabones E2E del Folio Único:**
   - **UI / Consola Web (`ModalVisorReport.vue`, `ModalITS.vue`, `ControlOperativoVivo.vue`):** Cabecera del visor de Report y columna `N° REPORT` en Sección 2 del ITS despliegan siempre `REP-{codi_proyecto}-D{dia_correlativo}`.
   - **API (`reportDiarioController.js`, `itsController.js`):** Todos los endpoints de listado/contexto/ITS exponen `folio_report = REP-${codi_proyecto}-D${dia_correlativo}` y `regularizarReporteManual` deja de generar prefijos `REG-{id_proyecto}-...` visibles como número de report.
   - **Persistencia PostgreSQL (`tedp_reporte_avance`, `tits_jornada_detalle`):** `tits_jornada_detalle.numero_report` almacena el folio canónico `REP-{codi_proyecto}-D{dia}` (saneándose mediante SQL los registros existentes con `REG-...` o `DOC-FIS-...`).
   - **PDF Oficial (`reportDiarioPdfService.js` & `itsPdfService.js`):**
     - Esquina superior derecha del PDF de Report Diario: `FOLIO: REP-{codi_proyecto}-D{dia_correlativo}`.
     - Recuadro inferior derecho del PDF de Report Diario: cuando aún no está certificado FES, muestra el mismo `REP-{codi_proyecto}-D{dia_correlativo}` (`Registro Operativo en Faena`); cuando está certificado FES, muestra el folio `REP-{codi_proyecto}-D{dia_correlativo}` y debajo el código de verificación legal `Sello FES: FES-REP-...`.

### 6.2. `INV-14`: Doble Candado Independiente por Dominio de Negocio (`candado_comercial_edp` vs. `candado_costos_its` — *Actualizado por `REQ-1268`*)
1. **Separación Estructural de Dominios en el Report Diario:**
   - **Dominio Comercial (Cobro al Cliente $\to$ EDP):** Abarca `fecha_reporte`, `id_equipo`, `hora_inicio`, `hora_termino`, `horas_colacion`, `horas_standby_cliente`, `horas_standby_gsp`, `horas_operadas`, `horas_facturables`, `horas_sobretiempo`, horómetros, odómetros, `observaciones_cliente` y el PDF oficial cara al mandante (`id_doc_pdf`).
     - Se bloquea con **`candado_comercial_edp = true`** cuando `rep.id_edp IS NOT NULL` (o figura en `tedp_estado_pago_reporte` de un EDP `DE_COBRO` no anulado).
   - **Dominio Interno de Costos y RRHH (Pago de Personal $\to$ Excel de Servicios / Remuneraciones / ITS):** Abarca exclusivamente la **Sección 3 (`liquidacion_personal_dia`)** (`horas_faena_pagar`, `horas_flete_pagar`, `horas_totales_pagar`, `precio_unitario`, `monto_viatico_operador`, `horas_totales_rigger`, `monto_viatico_rigger`) **y la corrección interna de trabajador asignado (`id_user_operador`, `id_user_rigger`)**.
     - El **ITS** se considera sellado por Contabilidad (`candado_costos_its = true` para efectos de propagación al ITS) **únicamente** cuando `tits_informe_termino.estado_its IN ('CONCLUIDO', 'APROBADO', 'RECIBIDO_CONTABILIDAD')`. Los estados en curso o revisión (`BORRADOR`, `EN_CORRECCION`, `EN_REVISION_OPERACIONES`, `EN_REVISION_CONTABILIDAD`) **NO** bloquean ni son sellados de Contabilidad.
     - Para perfiles autorizados (**Control de Gestión / Yiara Mendoza (`GSP_APROB`) y Administración (`Admin`)**; excluido `GSP_PROG`) certificando con **PIN FES**, la edición de `liquidacion_personal_dia` y `id_user_operador` / `id_user_rigger` permanece **siempre habilitada** hasta el cierre mensual de remuneraciones, incluso con EDP emitido o ITS `CONCLUIDO`:
       - Si el ITS **no** está concluido por Contabilidad, sincroniza automáticamente al ITS activo.
       - Si el ITS **ya está concluido** por Contabilidad, guarda igualmente en el Report Diario (reflejándose de inmediato en `PerspectivaContabilidad` y Excel RRHH / `Planilla SERVICIOS`) **sin alterar el ITS ya sellado**, ni el EDP comercial, ni el PDF/notificaciones al cliente.
2. **Los 5 Eslabones E2E del Doble Candado:**
   - **Eslabón 1 — UI (`ModalVisorReport.vue`):**
     - `getReportsPorProyecto` y `getPendientesAnalista` retornan `estado_its` y `bloqueado_costos_its` (`['CONCLUIDO', 'APROBADO', 'RECIBIDO_CONTABILIDAD']`) junto a `bloqueado_por_edp`.
     - Si `esLiquidadoEdp === true` (o si `esCostosItsCerrado === true` para perfil autorizado `Admin` / `GSP_APROB` / `controlflota@arriendosanpablo.cl`): los campos comerciales permanecen bloqueados (`🔒 Liquidado en EDP`), mientras que los selectores de **Operador / Rigger** y la **Sección 3 (RRHH / Viáticos)** permanecen editables con botón **`Guardar Liquidación RRHH con PIN FES`** (ocultando el envío de copia al cliente).
     - Para perfiles no autorizados cuando `esCostosItsCerrado === true`: la Sección 3 queda `disabled` con badge `🔒 Costos cerrados en ITS Contabilidad`.
   - **Eslabón 2 — API (`reportDiarioController.js`):**
     - En `POST /api/operaciones/report/:id/validar` y `POST /api/operaciones/report/:id/liquidacion-rrhh`:
       - Si `candado_comercial_edp === true` y el payload intenta modificar campos comerciales (distintos de `liquidacion_personal_dia`, `id_user_operador`, `id_user_rigger`), responde `HTTP 409 INMUTABILIDAD_COMERCIAL_EDP`.
       - Si el cambio es exclusivamente sobre `liquidacion_personal_dia` y/o `id_user_operador` / `id_user_rigger`:
         - Valida PIN FES y rol en `tsec_user_roles` (`Admin`, `GSP_APROB` o `controlflota@arriendosanpablo.cl`; excluye `GSP_PROG`) cuando `candado_costos_its === true` (respondiendo `HTTP 403 FORBIDDEN_RRHH_FES` si no está autorizado).
         - Permite el guardado (`HTTP 200 OK`) sin exigir ITS abierto.
   - **Eslabón 3 — Persistencia Transaccional y Propagación Condicional al ITS (`PostgreSQL`):**
     - En una misma transacción SQL:
       1. Actualiza `tedp_reporte_avance.ajustes_analista.liquidacion_personal_dia` y las columnas relacionales `id_user_operador` / `id_user_rigger` (cuando cambien), registrando sello FES de ajuste RRHH (`codigo_fes_rrhh`, `fecha_ajuste_rrhh`, `usuario_ajuste_rrhh`, delta anterior $\to$ nuevo), **sin tocar columnas comerciales ni regenerar `id_doc_pdf` cuando `candado_comercial_edp === true`**.
       2. Si existe un ITS abierto (`estado_its NOT IN ('CONCLUIDO', 'APROBADO', 'RECIBIDO_CONTABILIDAD')`), sincroniza automáticamente `tits_costo_operacional` (actualizando `id_personal` / `nombre_personal` in-place si cambió operador/rigger) y recalcula totales en `tits_informe_termino`. Si el ITS está concluido, omite la sincronización sin error (`its_sincronizado: false`).
   - **Eslabón 4 y 5 — Visualización Interna, Excel RRHH y Documentos PDF:**
     - El PDF Oficial del Report Diario cara al cliente y el EDP permanecen intactos; `PerspectivaContabilidad`, `Horas_Operadores_Revision_Omar_*.xlsx`, `Horas_Operadores_*.xlsx` y `SERVICIOS_*.xlsx` reflejan de inmediato el nuevo operador/rigger, horas y viáticos.

### 6.3. `INV-15`: Edición Gobernada de `fecha_reporte` en el Visor del Report Diario
1. **Eslabón 1 — UI (`ModalVisorReport.vue`):**
   - Cuando el analista activa `modoAjuste = true` y `!esLiquidadoEdp`, el campo `Fecha` en la cabecera/bloque de edición se convierte en un `<input type="date" v-model="formAjustes.fecha_reporte" />`.
2. **Eslabón 2 y 3 — API y Persistencia (`reportDiarioController.js`):**
   - `validarReportDiario` recibe `ajustes.fecha_reporte` (`YYYY-MM-DD`). Si `candado_comercial_edp === true`, rechaza `409`. En caso contrario:
     - Actualiza `tedp_reporte_avance.fecha_reporte = $fecha::date` y recompone `fecha_inicio_servicio` y `fecha_termino_servicio` sobre la nueva fecha en zona `America/Santiago`.
     - Registra trazabilidad en `ajustes_analista` (`valores_originales.fecha_reporte` $\to$ `valores_ajustados.fecha_reporte`).
     - Reordena `dia_correlativo` ($1..N$) de los reportes activos del equipo/proyecto de forma segura (liberando temporalmente para respetar `uq_tedp_proy_dia_eq_activo`) y sincroniza `tits_jornada_detalle.fecha` si existe ITS en borrador.
3. **Eslabón 4 y 5 — Web y PDF Oficial:**
   - Regenera el PDF Oficial del Report Diario con la fecha corregida y el folio actualizado, refrescando de inmediato Torre de Control, ITS y Visor Web.

### 6.4. `INV-16`: Rollover Automático por Tope de Turno de `12 Horas`, Protección de Turnos Nocturnos y Cierre por Defecto de Días sin Reporte
1. **Propósito Operacional:**
   - Eliminar toda dependencia de intervención manual de Control de Flota (Yiara Mendoza) cuando un operador olvidó cerrar su jornada o no ingresó el reporte en la PWA, **resguardando íntegramente los turnos nocturnos en curso que cruzan las `00:00 hrs`** bajo la regla laboral/operativa de que ningún turno supera las **`12 horas`**.
2. **Reglas Deterministas de Rollover y Cierre por Defecto (Evaluación Continua + Lazy Rollover en API):**
   - **Regla A — Jornada en Curso Activa (`< 12 horas` desde `fecha_inicio_servicio`): NO SE CIERRA:**
     - Mientras una jornada haya sido iniciada (`estado_reporte = 'JORNADA_EN_CURSO'`) y lleve **menos de `12 horas` transcurridas desde su hora real de inicio (`fecha_inicio_servicio`)**, permanece **100% abierta y en curso**, incluso si ya cruzó las `00:00 hrs` hacia el día calendario siguiente (ej. turno nocturno iniciado a las `21:00 hrs` que finaliza a las `08:00 AM` = `11 horas`).
     - **Cálculo de Cruce de Medianoche (`+1 día`):** En PWA (`ReportDiarioIzaje.vue`), Backend (`reportDiarioController.js`) y PDF (`reportDiarioPdfService.js`), cuando `hora_termino < hora_inicio` (ej. `21:00` $\to$ `08:00`), `fecha_termino_servicio` se construye sobre `fecha_reporte + 1 día` (`+24h`), computando las horas reales positivas del turno nocturno.
   - **Regla B — Jornada Expirada por Tope de Turno (`>= 12 horas` desde `fecha_inicio_servicio`):**
     - Toda jornada en `JORNADA_EN_CURSO` que cumpla o supere las **`12 horas`** desde `fecha_inicio_servicio` sin haber sido cerrada (ej. turno diurno iniciado ayer a las `08:00 AM` que a las `20:00 hrs` cumplió 12 hrs; al día siguiente a las `08:00 AM` ya lleva 24 hrs) se cierra automáticamente en `estado_reporte = 'CERRADO_POR_DEFECTO'`, `estado_jornada = 'CONCLUIDO'`, asignando término base sugerido y marcando en `ajustes_analista`:
       `{ cierre_automatico_sistema: true, motivo_cierre_auto: 'TOPE_TURNO_12H', sin_firma_mandante: true, requiere_revision_pmo: true, fecha_cierre_auto }`.
     - Adicionalmente, si el operador en terreno necesita abrir una nueva jornada antes de cumplirse las 12 hrs porque no pudo firmar la anterior, dispone de la acción explícita *"Dejar pendiente para revisión PMO e iniciar nueva jornada"* (cero bloqueos `409`).
   - **Regla C — Días Operativos Anteriores sin Ningún Registro en PWA (`0` inicios):**
     - En OTs multi-día activas en faena (`id_proyecto_estado IN (4, 5)` sin retorno concluido), cualquier fecha operativa previa (`fecha < fecha_hoy_cl`) que haya concluido sin ninguna jornada abierta ni cerrada en `tedp_reporte_avance` genera automáticamente su registro en `estado_reporte = 'CERRADO_POR_DEFECTO'`, `estado_jornada = 'SIN_REPORTE_TERRENO'`, `horas_operadas = 0`, `horas_facturables = 0`, avanzando sola la PWA al día actual.
3. **Impacto en PWA (`Surveys.vue` y `ReportDiarioIzaje.vue`) y Control PMO:**
   - **PWA Operador:** Si tiene un turno activo `< 12 horas` (diurno o nocturno), entra directo a cerrarlo y firmarlo. Si el turno anterior ya superó las `12 horas` o ayer no se hizo report, amanece directo en la página del nuevo día sin bloqueos `409`.
   - **Control de Gestión (PMO) / EDP:** Los registros en `'CERRADO_POR_DEFECTO'` aparecen en Torre de Control / Control en Vivo con alerta ámbar `⚠️ Cierre por Defecto (Revisar / Papel)` y requieren validación PMO con PIN FES (o anulación si no hubo faena) antes de poder incluirse en un EDP `DE_COBRO`.

### 6.5. `INV-17`: Reporte Interno Administrativo Opcional en Servicios RENTAL (`REQ-1209`)
1. **Propósito Operacional:**
   - En servicios `RENTAL` (`sin_operador = true`), el cobro al mandante es corrido sin necesidad de reports comerciales. Sin embargo, Operaciones puede registrar de forma **100% opcional** un **Reporte Interno Administrativo** (`es_reporte_interno = true`) para trazabilidad interna de patio, entrega, inspección o soporte técnico.
2. **Los 5 Eslabones E2E (`REQ-1209` — Reporte Interno):**
   - **Eslabón 1 — Captura en UI (PWA y Consola Web):**
     - En OTs `RENTAL`, la creación de reportes es opcional (`0` reports requeridos). Si se registra un Reporte Interno Administrativo, permite **cierre directo en 1 paso sin firma del mandante**.
   - **Eslabón 2 — Contrato API (`reportDiarioController.js`, `proyectoController.js`):**
     - Los endpoints de creación/cierre aceptan `es_reporte_interno: true` omitiendo firma de cliente cuando aplica.
     - `cerrarOperacionProyecto` y las transiciones de estado **jamás bloquean** una OT `RENTAL` por ausencia de reports ni por existencia de reportes internos.
     - Los reportes con `es_reporte_interno = true` quedan **estrictamente excluidos** de la bolsa de cobros EDP (`estadoPagoController.js`).
   - **Eslabón 3 — Persistencia Relacional PostgreSQL (`tedp_reporte_avance`):**
     - Columna `tedp_reporte_avance.es_reporte_interno BOOLEAN NOT NULL DEFAULT false`.
     - Todo report comercial estándar mantiene `es_reporte_interno = false`; todo reporte administrativo interno persiste `es_reporte_interno = true`.
   - **Eslabón 4 — Visualización Interna en Consola Web:**
     - Torre de Control / Control en Vivo identifica los registros con `es_reporte_interno = true` mediante insignia `Reporte Interno (No Facturable)` y no levanta alertas de pendiente de cobro ni bloqueo de cierre.
   - **Eslabón 5 — Salida en Documentos Oficiales PDF / Correo (`edpPdfService.js`, `reportDiarioPdfService.js`):**
     - Los reportes con `es_reporte_interno = true` quedan **100% excluidos** de los PDFs oficiales de EDP y dossiers enviados al cliente.

### 6.6. Consolidación Etapa 1 SSOT de Modalidad y Restauración Bidireccional (`REQ-1219`)
1. **Clasificador Único Compartido (`clasificadorLineasComercialesService.js`):**
   - `reportDiarioController.js`, `controlVivoController.js` y `reportDiarioPdfService.js` **prohíben** mantener clasificadores locales independientes (`esLineaEquipoReport`, `lineaValorFijo`, etc.). Todos consumen `resolverPrincipalYModalidadOT(jsonField, idEquipo)` desde `clasificadorLineasComercialesService.js`.
   - Solo la línea principal (`RAIZ`) gobierna `unidad_cobro` y `horas_minimas` del Report Diario y la leyenda de piso mínimo en `reportDiarioPdfService.js`. Las líneas de `PERSONAL`, `ACCESORIO` (ej. Canastillo), `OTROS` y `TRASLADO` jamás alteran el Report del elemento principal, sin importar su unidad ni su orden en la cotización.
2. **Restauración Bidireccional en Re-Validación (`validarReportDiario` — `REQ-1219` / `REQ-1220`):**
   - Cuando un Report contaminado históricamente como `VALOR_FIJO` (`horas_minimas = 0`) pertenece en realidad a un elemento principal horario (`HRS_DIA` o `HRS_MES`), `validarReportDiario` restaura deterministamente `unidad_cobro` y `horas_minimas` al valor contractual del principal (`RAIZ`).
   - Si el validador PMO no ingresó un override explícito de `horas_facturables` distinto al valor contaminado previo, el backend recalcula automáticamente `horas_facturables = pisoContractualOT > 0 ? Math.max(pisoContractualOT, horas_operadas) : horas_operadas` y `horas_sobretiempo = pisoContractualOT > 0 ? Math.max(0, horas_operadas - pisoContractualOT) : 0`. En `ModalVisorReport.vue`, `baseMinima` retorna `0` en `VALOR_FIJO` o modalidad `MES`, usa `horas_minimas ?? horas_minimas_pactadas` si viene definido y mantiene `8.0` (nunca `4.0` hardcoded) como respaldo diario estándar.

### 6.7. Desactivación del Worker Automático de Alertas SLA 13:00 hrs (`REQ-1226`)
1. **Regla de Gobernanza Operativa:**
   - El worker automático `WORKER-SLA` (`index.js` + `slaAuditorService.ejecutarAlertasSLA`) que despachaba correos y mensajes WhatsApp individuales por OT a las `13:00 hrs` queda **desactivado por defecto en todos los ambientes (incluido Producción)** salvo habilitación explícita mediante la variable de entorno `ENABLE_SLA_WORKER=true`.
   - Se mantiene intacto el endpoint de auditoría de lectura (`auditarIncumplimientosSLA`) para consulta bajo demanda y permanecen operativos los demás workers (`WORKER-ROLLOVER` y `WORKER-MNT`).

### 6.8. Resolución Determinista por `uid_linea_comercial` — Prioridad 1 (`REQ-1230`)
1. **Prioridad #1 en `resolverPrincipalYModalidadOT(jsonField, targetIdEquipo, equiposRelacionales)` (`clasificadorLineasComercialesService.js`):**
   - Cuando existe `targetIdEquipo` y `equiposRelacionales` contiene registros de `tpry_rel_equipo` para ese `id_equipo` con `uid_linea_comercial IS NOT NULL` (prefiriendo filas activas y aceptando `REEMPLAZADO` para reports históricos de relevo), el motor busca la línea comercial exacta cuyo `_uid === uid_linea_comercial`.
   - Este vínculo determina de forma unívoca `unidad_cobro` y `horas_minimas` en `reportDiarioController.js` (`getReportContexto`, `guardarReportDiario`, `validarReportDiario`, `regularizarReporteManual`), `controlVivoController.js` y `reportDiarioPdfService.js`, incluso cuando coexisten dos máquinas de la misma familia (ej. dos Grúas Telescópicas de distinto tonelaje y piso mínimo) o modalidades híbridas (`Horas Diarias Minimas` + `Valor Fijo`).
   - Únicamente para registros históricos donde `uid_linea_comercial IS NULL`, se mantiene el fallback por `equipo_asignado_id`, compatibilidad de familia de equipo (`esCompatibleFamiliaEquipo`) y primera línea principal (`principales[0]`).


### 6.9. Integridad de Anexos Físicos en PDF Oficial del Report, Kanban y EDP (`REQ-1228`)
1. **Separación de Adjuntos vs `id_doc_pdf` (`controlVivoController.js`, `reportDiarioController.js`, `ModalVisorReport.vue`):**
   - Los endpoints de carga y regularización (`adjuntarDocumentoDia`, `adjuntarRespaldoFisico`, `regularizarReporteManual`) y el estado reactivo de `ModalVisorReport.vue` **jamás deben escribir** el `id_doc` de un archivo adjunto crudo en `tedp_reporte_avance.id_doc_pdf` (ni siquiera como fallback si falla la compilación PDF en `adjuntarRespaldoFisico`, donde debe quedar `NULL` para recompilación al vuelo).
   - Al adjuntarse un documento nuevo en `adjuntarDocumentoDia` (exista o no `privacidad_pdf` previo en `ajustes_analista`), se inicializa/incorpora automáticamente en `privacidad_pdf.docs_incluidos_pdf` y se limpia `id_doc_pdf = NULL` para forzar recompilación del PDF Oficial con el anexo incluido (reflejándose tanto en el Visor del Report, como en el Kanban y en el EDP).
   - Al desvincularse un documento en `eliminarDocumentoDia` (`controlVivoController.js`), se remueve el `id_doc` de `privacidad_pdf.docs_incluidos_pdf`, jamás se asigna otro adjunto crudo a `id_doc_pdf` y se invalida `id_doc_pdf = NULL` para forzar la recompilación limpia sin el anexo eliminado (manteniendo sincronía en `ModalVisorReport.vue`).
2. **Regla Anti-Bucle Recursivo en `reportDiarioPdfService.js` (`MISMO_ID_DOC_PDF_ACTIVO`):**
   - El bloqueo por bucle recursivo (`Number(fRow.id_doc) === Number(rep.id_doc_pdf)`) aplica **única y exclusivamente** cuando `fRow` corresponde a un PDF compilado del sistema (`tipo_doc === 'REPORT_DIARIO'` o prefijo `Report_Diario_`), prohibiendo descartar documentos adjuntos de jornada (`DOCUMENTO_JORNADA`), respaldos físicos o fotografías.

### 6.10. Ribbon Multi-Día y Selector de Flota en Control Operativo en Vivo para OTs con Tramos Logísticos Previos/Posteriores (`REQ-1231` — Ref. `SPEC-022 §11`)
1. **Alcance y Sincronización con `SPEC-022 §11` (`PROD v2.0.19-p7`):**
   - En `ControlOperativoVivo.vue` y `GET /api/operaciones/control-vivo` (`controlVivoController.js`), el selector de flota (`s.equipos`) y el `Ribbon de Jornadas` contemplan el ciclo logístico completo de la OT incluyendo tramos auxiliares previos o posteriores a los días de izaje (`SOLO_IDA`, `SOLO_RETORNO`, `IDA_VUELTA` definidos en `SPEC-022 §11`).
2. **Aislamiento de Exigibilidad de Report Diario vs. Flete Auxiliar (5 Eslabones E2E):**
   - **Eslabón 1 — UI (`ControlOperativoVivo.vue`):** El selector de flota de la tarjeta PMO muestra todos los vehículos/tramos activos (`PRINCIPAL` primero y luego `TRASLADO_AUXILIAR` ordenados por fecha/`id_rel_equipo`), y el `Ribbon de Jornadas` renderiza la línea de tiempo completa de la OT (`MIN(fecha_ini_cl)` a `MAX(fecha_fin_cl)` unido con `[fecha_salida_plan, fecha_fin_plan]`). Los días exclusivos de traslado auxiliar se distinguen operativamente y **no despliegan alertas rojas** de report faltante sobre la grúa principal.
   - **Eslabón 2 — Contrato API (`GET /api/operaciones/control-vivo`):** Retorna `s.equipos` sin filtrar fuera de `fechaConsulta` los tramos activos (`activo = true`, `estado_real NOT IN ('CANCELADO', 'REEMPLAZADO')`), preservando `id_rel_equipo`, `modalidad_traslado`, `[fecha_ini_cl, fecha_fin_cl]` y chofer resuelto vía `tpry_rel_persona.json_field.id_rel_equipo`. Para equipos de traslado auxiliar expone `genera_report_diario = false` (`es_equipo_faena = false`).
   - **Eslabón 3 — Persistencia / Evaluación Relacional (`tpry_rel_equipo`, `tpry_rel_persona`, `tedp_reporte_avance`):** El cálculo de `dias_totales` exigibles para report diario y la evaluación de `candado_activo` sobre cada grúa (`es_equipo_faena = true`) se restringen **estrictamente** al intervalo propio de operación en faena de esa grúa en `tpry_rel_equipo`. Los días exclusivos de flete auxiliar (`genera_report_diario = false`) jamás inflan `dias_totales` de reports exigibles a la grúa principal ni bloquean `candado_activo`.
   - **Eslabón 4 y 5 — Consola Web PMO y Trazabilidad de Cierre:** PMO visualiza en un único ribbon tanto los días de traslado como los días de izaje sin falsos bloqueos de cierre/EDP por días de puro flete, manteniendo íntegra la trazabilidad hacia Reports Diarios PDF, ITS y `SPEC-105`.

---

### 6.11. `DEV-07` (`REQ-1236`): Folio Físico Editable (7 Caracteres) en Report Diario
1. **Propósito Operacional (Minuta 03/12/2026 §2.3):**
   - Permitir el registro y trazabilidad del folio impreso en el talonario físico en papel (`folio_fisico VARCHAR(7)`) junto al correlativo interno autogenerado por el sistema (`REP-{codi_proyecto}-D{dia_correlativo}`), facilitando la cuadratura documental de RRHH (Tesalia / Maritza) y Control de Gestión.
2. **Los 5 Eslabones E2E Obligatorios (`REQ-1236`):**
   - **Eslabón 1 — Captura en UI (`ModalVisorReport.vue` y `GestorOportunidades.vue`):**
     - En `ModalVisorReport.vue`: campo editable `Folio Físico` con `maxlength="7"`, visible en lectura y edición. Se incluye en `Editar Datos Terreno` (validado con PIN FES) y además dispone de guardado administrativo rápido para reportes ya validados o liquidados en EDP (sin alterar horas, fechas ni montos facturables, dejando traza en `ajustes_analista`).
     - En `GestorOportunidades.vue` (Modal `Regularizar Reporte Diario Físico`): input `Folio Físico` (`maxlength="7"`, opcional) enviado en `FormData`.
   - **Eslabón 2 — Contrato API (`reportDiarioController.js`, `controlVivoController.js`, `estadoPagoController.js`):**
     - `validarReportDiario` (`POST /operaciones/report/:id/validar`), `regularizarReporteManual` (`POST /operaciones/report/regularizar-manual`), `guardarReportDiario` y `guardarInicioJornada` reciben, sanean (`trim().toUpperCase()`, `null` si vacío) y validan `folio_fisico.length <= 7` (rechazando con `HTTP 400` si excede 7 caracteres).
     - Se habilita soporte en `validarReportDiario` (o endpoint dedicado `PATCH /operaciones/report/:id/folio-fisico` / modo `solo_folio_fisico`) para actualizar `folio_fisico` sin violar la inmutabilidad financiera del EDP.
     - `getReportsPorProyecto`, `getPendientesAnalista`, `getControlVivo` (`histSql` + `franjaMultidiaEq`) y `getPerspectivaContabilidad` retornan `folio_fisico`.
   - **Eslabón 3 — Persistencia Relacional PostgreSQL (`tedp_reporte_avance`):**
     - Columna `tedp_reporte_avance.folio_fisico VARCHAR(7) NULL`. Todas las consultas SQL operan sin prefijo de esquema hardcodeado (`search_path` activo del ambiente).
   - **Eslabón 4 — Visualización Interna Consola Web (`GestorOportunidades.vue`, `ControlOperativoVivo.vue`, `PerspectivaContabilidad.vue`):**
     - `GestorOportunidades.vue` Sub-tab 6: muestra badge `Fís: {folio_fisico}` bajo/junto a `Día X #id`.
     - `ControlOperativoVivo.vue`: muestra `folio_fisico` en el pill/detalle de la jornada y en el botón `Report D...`.
     - `PerspectivaContabilidad.vue`: muestra `Folio Físico` en la tabla de Submenú `2. Horas Operadores` y lo propaga como columna dedicada `Folio Físico` en `Horas_Operadores_Revision_Omar_*.xlsx` (Col `Q`, preservando intactas `A..P` y fórmula `L = I*E`), `Horas_Operadores_*.xlsx` y `SERVICIOS_*.xlsx`.
   - **Eslabón 5 — Salida Documental PDF Oficial (`reportDiarioPdfService.js`):**
     - En la cabecera `.folio-col` de `buildReportDiarioHtml`, cuando `report.folio_fisico` tiene valor, se imprime explícitamente `FOLIO FÍSICO: {folio_fisico}` debajo de `FOLIO: {folioCanonico}`. Al actualizar `folio_fisico`, se invalida `id_doc_pdf = NULL` para recompilación fiel.

---

### 6.12. `DEV-08` (`REQ-1237`): Estandarización de Horómetros y Odómetros (Chasis vs. Superestructura)
1. **Propósito Operacional (Minuta 03/12/2026 §2.4):**
   - Eliminar la confusión histórica entre mediciones del camión/chasis y de la grúa/superestructura durante la digitación desde reportes físicos en papel.
2. **Convención Canónica Única de Columnas y Rótulos:**
   - **Horómetro de Chasis (Inicio / Término):** columnas existentes `tedp_reporte_avance.horometro_inicio` y `tedp_reporte_avance.horometro_termino`, sincronizadas con `tequ_equipo.horometro_chasis_acumulado`.
   - **Odómetro de Chasis (Inicio / Término):** columnas existentes `tedp_reporte_avance.odometro_inicio` y `tedp_reporte_avance.odometro_termino`, sincronizadas con `tequ_equipo.odometro_acumulado`.
   - **Horómetro de Superestructura (Inicio / Término):** nuevas columnas independientes `tedp_reporte_avance.horometro_superestructura_ini NUMERIC(10,2)` y `tedp_reporte_avance.horometro_superestructura_fin NUMERIC(10,2)`, sincronizadas con `tequ_equipo.horometro_grua_acumulado`.
3. **Los 5 Eslabones E2E Obligatorios (`REQ-1237`):**
   - **Eslabón 1 — Captura en UI (`ModalVisorReport.vue` y `GestorOportunidades.vue`):**
     - `ModalVisorReport.vue`: renombra las tarjetas actuales a **`Horómetro de Chasis`** y **`Odómetro de Chasis`** e incorpora tarjeta independiente **`Horómetro de Superestructura`** (Inicio / Término + `Δ Horas Superestructura`) con trazabilidad en `ajustes_analista` y bloque de auditoría operativa.
     - `GestorOportunidades.vue` (Modal `Regularizar Reporte Diario Físico`): inputs separados y rotulados explícitamente para **Horómetro de Chasis** (`horometro_inicio/termino`), **Odómetro de Chasis** (`odometro_inicio/termino`) y **Horómetro de Superestructura** (`horometro_superestructura_ini/fin`).
   - **Eslabón 2 — Contrato API (`reportDiarioController.js`, `controlVivoController.js`):**
     - `getReportContexto`, `guardarInicioJornada`, `guardarReportDiario`, `getReportsPorProyecto`, `getPendientesAnalista`, `validarReportDiario`, `regularizarReporteManual` y `getControlVivo` (`histSql`) aceptan, validan, persisten y retornan `horometro_superestructura_ini` y `horometro_superestructura_fin` junto a los campos de Chasis.
     - El correo de validación en `validarReportDiario` diferencia explícitamente `Horómetro de Chasis`, `Odómetro de Chasis` y `Horómetro de Superestructura`.
   - **Eslabón 3 — Persistencia Relacional PostgreSQL (`tedp_reporte_avance`):**
     - Columnas `horometro_superestructura_ini NUMERIC(10,2) NULL` y `horometro_superestructura_fin NUMERIC(10,2) NULL`.
   - **Eslabón 4 — Visualización Interna Consola Web (`GestorOportunidades.vue`, `Torre.vue`):**
     - `GestorOportunidades.vue` Sub-tab 6: tarjeta KPI rotulada `Horómetro de Chasis` y tabla con lectura clara diferenciada `Chasis` / `Superest.` / `Odom. Chasis`. `Torre.vue` rotula explícitamente `Chasis` / `Superest.` cuando exista valor.
   - **Eslabón 5 — Salida Documental PDF Oficial (`reportDiarioPdfService.js`, `edpPdfService.js`) — *Actualizado por `DEV-08` (14-Dic-2026)*:**
     - Por requerimiento comercial de privacidad frente a mandante (`DEV-08`), **queda prohibido imprimir lecturas de horómetros y odómetros** (ni `3.B. Control Metrológico de Flota (Chasis vs. Superestructura)` en `reportDiarioPdfService.js`, ni celdas `Chasis:` / `Superest.:` en `edpPdfService.js`) en los PDFs orientados al cliente de Report Diario y EDP.
     - Se conservan intactas las columnas relacionales en `tedp_reporte_avance` (`horometro_inicio/termino`, `odometro_inicio/termino`, `horometro_superestructura_ini/fin`) y su captura/visualización interna en `ModalVisorReport.vue`, `GestorOportunidades.vue` y `Torre.vue`.
     - Las fotografías de inicio/término mantienen el opt-in manual (`privacidad.incluir_foto_inicio = false`, `incluir_foto_termino = false` por defecto).
     - **Vigencia Prospectiva (Opción B):** La supresión metrológica aplica a todo PDF generado, revalidado o regenerado desde la entrada en vigencia de este cambio hacia adelante, sin purga retroactiva de `id_doc_pdf` históricos ya almacenados.

---

### 6.13. `DEV-04` (14-Dic-2026): Regularización Manual en OTs Valor Fijo, Roles Operativos Amplios y Nulabilidad de Operador
1. **Problema Raíz Resuelto:**
   - En OTs `Valor Fijo` o con personal asignado bajo roles distintos de `'OPERADOR'`/`'CHOFER'` (ej. `id_proyecto = 278` / `GSP-2612-00172` con `rol_asignado = 'Especialista Terreno'`, u OTs activas sin filas en `tpry_rel_persona`), `regularizarReporteManual` resolvía `id_user_operador = null` contra una columna `NOT NULL`, fallaba el parámetro huérfano `$22` en la rama `UPDATE` sobre días existentes, y el auto-vínculo en `tpry_rel_equipo` referenciaba la columna inexistente `fecha_registro` omitiendo `fecha_plan_ini`/`fecha_plan_fin` (`NOT NULL`).
2. **Los 5 Eslabones E2E Obligatorios (`DEV-04`):**
   - **Eslabón 1 — Captura en UI (`GestorOportunidades.vue` Sub-tab 6 & `ModalVisorReport.vue`):**
     - El modal `Regularizar Reporte Diario Físico` fusiona `equiposAsignados` (`tpry_rel_equipo`) con `reportsProyecto` para poblar el selector de equipo (preseleccionando equipo único cuando exista) e incorpora selector opcional **Operador / Especialista Responsable** desde `personalAsignado` (`tpry_rel_persona`), más la opción explícita `"Sin operador asignado (Valor Fijo / Arriendo)"`.
     - `ModalVisorReport.vue` evita abortos silenciosos cuando se abre sobre un borrador sintético sin `id_reporte_avance`, mostrando mensaje explícito para materializar primero el reporte.
   - **Eslabón 2 — Contrato API (`reportDiarioController.js`):**
     - `POST /api/operaciones/report/regularizar-manual` acepta `id_user_operador: number | null`. Si no viene explícito, resuelve en cascada: (a) `tpry_rel_persona` activa priorizando `OPERADOR`, `CHOFER`/`CONDUCTOR`, `ESPECIALISTA TERRENO` u otro rol operativo distinto de Rigger puro; (b) `tequ_log_desplazamiento.id_user_chofer`; (c) último `tedp_reporte_avance.id_user_operador` activo de la OT; (d) `NULL` legítimo.
     - La rama `UPDATE` de `regularizarReporteManual` mantiene alineación exacta de placeholders `$1..$N` (eliminando el parámetro huérfano `$22`).
     - El auto-vínculo en `tpry_rel_equipo` (`validarReportDiario` y `regularizarReporteManual`) inserta usando columnas reales (`id_proyecto`, `id_equipo`, `fecha_plan_ini`, `fecha_plan_fin`, `estado_real`, `activo`).
   - **Eslabón 3 — Persistencia Relacional PostgreSQL (`tedp_reporte_avance`):**
     - `tedp_reporte_avance.id_user_operador` es `INTEGER NULL` (manteniendo FK a `tsec_users`).
   - **Eslabón 4 — Visualización Interna Consola Web:**
     - `GestorOportunidades.vue`, `ControlOperativoVivo.vue` y `ModalVisorReport.vue` muestran `"Sin operador / Valor Fijo"` cuando `id_user_operador IS NULL` sin errores de renderizado.
   - **Eslabón 5 — Salida Documental PDF Oficial (`reportDiarioPdfService.js`):**
     - Cuando `id_user_operador IS NULL`, el PDF imprime `"N/A (Servicio Valor Fijo / Sin Operador)"` o el nombre del especialista asignado cuando exista.

---

### 6.14. Resolución Nominal de Tripulación en Regularización Manual y Selección Completa de Flota en Edición de Report (`REQ-1255`)
1. **Resolución Nominal de Operadores y Relevos en Regularización Manual (`GestorOportunidades.vue` & `reportDiarioController.js`):**
   - **Eslabón 1 (UI):** `GestorOportunidades.vue` mantiene un catálogo paralelo `usuariosCatalogoTodos` (incluyendo cuentas desactivadas únicamente para resolución histórica de nombres, sin afectar los selectores de nueva asignación filtrados a activos). `getNombrePersonaAsignada(userId, hintNombre)` resuelve en cascada: `hintNombre` → `usuarios` activos → `usuariosCatalogoTodos` → `'Usuario #' + userId`. La hidratación desde `GET /proyectos/:id/asignaciones/resumen` preserva `nombre_completo` / `operador_titular_nombre` / `rigger_nombre` / `chofer_nombre`, `tripulacionAsignada` puebla explícitamente `nombre` en todos sus segmentos (turnos de relevo, titular, rigger, choferes y especialistas), y `listaOperadoresParaRegularizar` cruza `tripulacionAsignada`, catálogos de usuarios y `reportsProyecto` (`r.operador_nombre`) sin mostrar `Usuario #ID` cuando exista nombre real.
   - **Eslabón 2 y 3 (API & BD):** `reportDiarioController.getReportsPorProyecto` resuelve `operador_nombre` con `COALESCE(NULLIF(TRIM(COALESCE(u_op.name_frst, '') || ' ' || COALESCE(u_op.apellido_pat, '')), ''), u_op.email, 'Operador')`, evitando perder el nombre cuando `apellido_pat` sea `NULL`.
2. **Edición de Patente / Equipo en Visor de Report (`ModalVisorReport.vue` & `reportDiarioController.js`):**
   - **Eslabón 1 (UI):** `ModalVisorReport.vue` (`cargarFlotaEquipos`) invoca `apiAxios.get('/tequ-equipos')` (sin prefijo `/api/` duplicado sobre `baseURL`). El selector `Grúa Móvil / Patente` en `modoAjuste = true` consume `flotaEquiposOpciones` (ordenado por patente y garantizando como respaldo la presencia del `id_equipo` actual del report); en lectura utiliza `equipoMostrado` con tachado de `valores_originales.equipo_patente` si fue ajustado; y `restablecerAjustes()` restaura también `folio_fisico`, `horometro_superestructura_ini` y `horometro_superestructura_fin`.
   - **Eslabón 2, 3, 4 y 5 (API, BD, Consola & PDF):** `validarReportDiario` persiste `id_equipo`, reenumera `dia_correlativo` de forma segura, regenera el PDF oficial con la patente actualizada y retorna `equipo_patente` y `equipo_modelo` en `reportActualizado` para sincronizar de inmediato el visor web y la tabla padre.

---

### 6.15. Candado Granular `candadoCostosIts` por Jornada / ITS Vinculado y Desacople RRHH (`REQ-1256` + `REQ-1268`)
- En `reportDiarioController.js` (`validarReportDiario`, `getReportsPorProyecto`, `getPendientesAnalista`, `sincronizarLiquidacionReportEnIts`), `candadoCostosIts` se evalúa exclusivamente por `id_reporte_avance` en `tits_jornada_detalle` unido a `tits_informe_termino` con `estado_its IN ('CONCLUIDO', 'APROBADO', 'RECIBIDO_CONTABILIDAD')` (excluyendo estados en revisión como `EN_REVISION_OPERACIONES` y `EN_REVISION_CONTABILIDAD`).
- Para perfiles autorizados (`Admin` y `GSP_APROB`, más `controlflota@arriendosanpablo.cl`; excluido `GSP_PROG`) certificando con PIN FES (`REQ-1268`), `SOLO_LIQUIDACION_RRHH` permite siempre editar `liquidacion_personal_dia` y corregir `id_user_operador` / `id_user_rigger`, sincronizando al ITS solo si el ITS no está concluido y preservando intactos EDP, PDF oficial y notificaciones al cliente.
- `getPendientesAnalista` y `slaAuditorService.js` utilizan `LEFT JOIN LATERAL (... ORDER BY id_its DESC LIMIT 1)` para evitar duplicación de OTs ante múltiples ciclos ITS.

---

### 6.16. Relevo Intradía de Máquina + Operador, Folio Desambiguado (`-T1`/`-T2`) y Prevalencia del Principio Comercial Mandante (21-Dic-2026)

1. **Principio Comercial Mandante (Inviolable en Report Diario y RRHH):**
   - **Lo que manda es lo que se vende en la cotización vigente (`crm_v1.lineas_operativas_vigentes` / `lineas_servicio`), NO lo que se asigna en Operaciones.**
   - En todo Report Diario —incluyendo relevos intradía o multidía con máquinas de distinta capacidad nominal (ej. venta `GRUA 50 TON`, relevo con `GRUA 70 TON`)— tanto la **valorización comercial al cliente** (tarifa horaria, modalidad y piso mínimo único diario consolidado por `uid_linea_comercial`) como la **tarifa horaria sugerida al operador (`tarifasOperadorService.resolverTarifaPorCotizacion`)** se rigen estrictamente por la **línea comercial vendida** (`50 TON` = `$5.000/hr` para ambos operadores, salvo ajuste manual explícito y auditado con PIN FES en Sección 3 según `INV-14`).
   - Cada operador liquida exclusivamente sus **horas reales trabajadas** en su respectivo Report Diario (`horas_operadas` / `horas_faena_pagar`), nunca el piso mínimo comercial del otro tramo.

2. **Folio Canónico Desambiguado en Relevo Intradía (`INV-13` — Opción A):**
   - Cuando en una misma OT y fecha calendario existe un único Report activo, el folio canónico se mantiene intacto: `REP-{codi_proyecto}-D{dia_correlativo}`.
   - Cuando en una misma OT y fecha calendario coexisten **2 o más Reports activos de máquinas distintas** por relevo intradía (ej. `VCTR.81-9` en mañana y `TLXF.37-9` en tarde del `17-12-2026`), se ordenan cronológicamente por `fecha_inicio_servicio ASC, id_reporte_avance ASC` y reciben sufijo de tramo determinista:
     $$\text{folio\_report} = \text{REP-}\{\text{codi\_proyecto}\}\text{-D}\{\text{dia\_correlativo}\}\text{-T}\{\text{orden\_tramo}\}$$
     *(Ejemplo: `REP-GSP-2612-00177-D1-T1` para Humberto Contreras / `VCTR.81-9` y `REP-GSP-2612-00177-D1-T2` para Héctor Beltrán / `TLXF.37-9`).*

3. **Los 5 Eslabones E2E Obligatorios:**
   - **Eslabón 1 — Captura en UI (`GestorOportunidades.vue` Sub-tab 6, `ModalVisorReport.vue` y PWA `ReportDiarioIzaje.vue`):**
     - El modal `Regularizar Reporte Diario Físico` y la PWA permiten seleccionar cualquiera de las máquinas con vigencia en la `fecha_reporte` (incluyendo la máquina `REEMPLAZADO` cuyo tramo cubra esa fecha), sugiriendo automáticamente el operador asignado a ese `id_equipo` específico.
     - En `ModalVisorReport.vue` Sección 3, se muestra explícitamente el criterio `Tarifa Comprometida Comercialmente (Cotizado: GRUA 50 TON → $5.000/hr)` junto a la patente y modelo físico operado en ese report.
   - **Eslabón 2 — Contrato API (`reportDiarioController.js`, `tarifasOperadorService.js`, `motorValorizacionService.js`):**
     - `getReportsPorProyecto`, `getPendientesAnalista`, `getReportContexto`, `regularizarReporteManual` y `validarReportDiario` exponen `folio_report` con sufijo `-T1`/`-T2` cuando hay >1 report activo en la misma fecha, y seleccionan `e.capacidad_maxima AS equipo_capacidad` únicamente como metadato informativo / fallback extremo si no existiera línea comercial.
     - `construirLiquidacionPersonalDiaReport` invoca `resolverTarifaPorCotizacion` pasando la línea comercial resuelta por `uid_linea_comercial` (Prioridad 1 SSOT), asegurando que **lo vendido mande** incluso en OTs multimáquina o con relevo.
     - En consolidación comercial (`motorValorizacionService.conciliarEdpProyectoCanonica`), ambos reports del mismo `uid_linea_comercial` y misma fecha se suman en un único día calendario (`fechasContadas` deduplicado en reports y en `datosIts`), aplicando **un único piso mínimo diario** ($\max(\text{piso}, h_{T1} + h_{T2})$), prohibiéndose duplicar el piso mínimo a `16 hrs` por existir 2 reports en el mismo día.
   - **Eslabón 3 — Persistencia Relacional PostgreSQL (`tedp_reporte_avance`, sin prefijos de esquema):**
     - Cada tramo de relevo se persiste como fila independiente en `tedp_reporte_avance` con su propio `id_equipo`, `id_user_operador`, `fecha_inicio_servicio`, `fecha_termino_servicio` y `horas_operadas`, respetando el índice único `uq_tedp_proyecto_dia_equipo (id_proyecto, dia_correlativo, id_equipo) WHERE estado_reporte <> 'ANULADO'`.
     - `tits_jornada_detalle.numero_report` almacena el folio desambiguado `REP-...-D1-T1` / `REP-...-D1-T2` cuando aplica.
   - **Eslabón 4 — Visualización Interna Consola Web (`GestorOportunidades.vue` Sub-tab 6, `ControlOperativoVivo.vue`, `Torre.vue`):**
     - Sub-tab 6 y Control en Vivo despliegan ambos reports del día en filas/tarjetas diferenciadas mostrando patente, operador, franja horaria y folio `-T1`/`-T2`.
   - **Eslabón 5 — Salida Documental PDF Oficial (`reportDiarioPdfService.js`, `itsPdfService.js`, `edpPdfService.js`):**
     - Cada PDF de Report Diario imprime su folio desambiguado (`REP-...-D1-T1` / `REP-...-D1-T2`), la patente real y el operador real de ese tramo.
     - Los PDFs de ITS Ingresos y EDP liquidan el servicio estrictamente bajo la línea comercial vendida (`GRUA 50 TON`, `$80.000/hr`, piso único diario).

---

### 6.17. Unicidad por Fecha en Regularización Manual, Renumeración Cronológica Segura ante EDP y Aislamiento de Fecha en Visor Control en Vivo (`SUP-20261223-02` / `REQ-1273` — Fase 1)

1. **Propósito Operacional:**
   - Erradicar la duplicación de registros en una misma fecha (`CERRADO_POR_DEFECTO` + `REGULARIZADO_MANUAL`), el desorden de rótulos `Día 1..N` al cargar jornadas fuera de orden cronológico y el redireccionamiento erróneo del visor en Control en Vivo hacia reportes de días anteriores cuando el día clicado aún no tiene fila en `tedp_reporte_avance`.
2. **Los 5 Eslabones E2E Obligatorios (`SUP-20261223-02`):**
   - **Eslabón 1 — Captura en UI (`ControlOperativoVivo.vue`):**
     - En `abrirVisorReportDirecto(s, jornadaParam)`, cuando `fechaTarget` viene informada, `buscarReportDelDia` exige coincidencia estricta por `(fechaTarget, eqId)` (validando también `jornada.id_reporte_avance` contra esa fecha y equipo).
     - Queda estrictamente prohibido hacer fallback a `byFechaAny`, `byDia`, `lista.length === 1`, `byEqOnly` o `lista[0]`. Si la fecha seleccionada no posee report activo en BD para ese equipo, se inicializa un borrador limpio con `fecha_reporte = fechaTarget` en zona horaria `'America/Santiago'` (`INV-7`), y cuando el report existe se preserva su `rep.dia_correlativo` real.
   - **Eslabón 2 — Contrato API (`reportDiarioController.js`):**
     - `POST /api/operaciones/report/regularizar-manual` evalúa su compuerta anti-duplicados por `(id_proyecto, COALESCE(id_equipo, 0), fecha_reporte::date)` (adoptando y actualizando registros existentes de esa misma fecha si no están bloqueados por EDP) y corrige la referencia a columna inexistente `anulado` por `COALESCE(estado_reporte, '') != 'ANULADO'`.
     - `regularizarReporteManual` (`INSERT` y `UPDATE`), `ejecutarRolloverJornadasProyecto` (Regla C tras insertar `CERRADO_POR_DEFECTO`) y `validarReportDiario` ejecutan el helper compartido `reenumerarCronologicoProyectoEquipo`.
   - **Eslabón 3 — Persistencia Relacional PostgreSQL (`tedp_reporte_avance`, `tits_jornada_detalle`, sin prefijos de esquema):**
     - `reenumerarCronologicoProyectoEquipo` protege la inmutabilidad contable: jamás modifica `dia_correlativo` ni `id_doc_pdf` de filas bloqueadas en un EDP activo (`id_edp IS NOT NULL` o vínculo en `tedp_estado_pago_reporte` de un EDP `<> 'ANULADO'`).
     - Desaloja temporalmente a `-id_reporte_avance` únicamente las filas libres sin EDP que cambian de correlativo (evitando colisión con `uq_tedp_proyecto_dia_equipo`), les asigna la secuencia ascendente `1..N` (`ORDER BY fecha_reporte::date ASC, id_reporte_avance ASC`) saltando correlativos ocupados por filas con EDP, y sincroniza `tits_jornada_detalle.fecha` y `numero_report` en ITS abiertos (`estado_its NOT IN ('CONCLUIDO', 'APROBADO', 'RECIBIDO_CONTABILIDAD')`).
   - **Eslabón 4 — Visualización Interna Consola Web:**
     - `ControlOperativoVivo.vue`, `GestorOportunidades.vue` Sub-tab 6 y `ModalVisorReport.vue` despliegan `Día 1..N` ordenado por calendario real sin cruzar fechas entre cápsulas del Ribbon.
   - **Eslabón 5 — Salida Documental PDF Oficial (`reportDiarioPdfService.js`):**
     - Al cambiar `dia_correlativo` de un report libre, se invalida `id_doc_pdf = NULL` exclusivamente sobre las filas libres modificadas para recompilar el folio `REP-{codi_proyecto}-D{dia_correlativo}` actualizado, manteniendo intactos los PDFs ya sellados en EDP.

---

### 6.18. Separación Canónica de Dominios: Report Diario Comercial (`tedp_reporte_avance`) vs. Bitácora Multi-Viaje y Madrugada RRHH (`tequ_log_desplazamiento`) (`REQ-1273` — Fase 2)

1. **Principio de Separación Estricta de Dominios (Cero Hacks `0.00h`):**
   - **`tedp_reporte_avance` = Exclusivamente Operación en Faena Comercial (`genera_report_diario = true`):** Queda terminantemente prohibido inyectar filas `FLT-*` desde `viajeController.procesarHandoffTraslado`, crear reports con `horas_facturables = 0.00` o extender artificialmente las fechas u `horas_minimas` de la OT para registrar horas de conductores, viajes múltiples en el día o traslados de madrugada.
   - **`tequ_log_desplazamiento` = SSOT Única de Viajes, Traslados y Horas de Conductor (`1..N` por equipo × OT × día):** Soporta múltiples viajes independientes del mismo equipo a la misma obra en una misma fecha, retornos/salidas en fechas desacopladas de la grúa, horarios de madrugada (`00:00–06:00` / cruce de medianoche) y estructura multipunto (`id_viaje_padre`, `orden_tramo`, `origen_*`, `destino_*`, `client_uuid`) alineada con `pwa-v2`.
2. **Los 5 Eslabones E2E Obligatorios (`REQ-1273` — Fase 2 en Dominio 3):**
   - **Eslabón 1 — Captura en UI (`ControlOperativoVivo.vue` + `ModalViajeTramoRrhh.vue`):**
     - Cada equipo de la OT dispone en Control en Vivo de la acción `+ Viaje / Traslado` y chips por cada tramo `viajes_dia` del día seleccionado para registrar, editar, anular o validar con PIN FES `1..N` viajes sin tocar `tedp_reporte_avance`.
   - **Eslabón 2 — Contrato API (`viajeController.js`, `reportDiarioController.js`, `controlVivoController.js`):**
     - `procesarHandoffTraslado` retira la inserción en `tedp_reporte_avance` (`FLT-*`) y `tits_jornada_detalle`, manteniendo el cumplimiento comercial del ítem `TRASLADO` en `tpry_proyecto.json_field` y la pre-carga opcional de horómetro inicial en jornada abierta.
     - `guardarReportDiario` no sobreescribe registros `WEB_PMO` ni `PWA_V2` de `tequ_log_desplazamiento`.
     - `GET /api/operaciones/control-vivo` expone `viajes_dia` en cada slot de `franja_multidia` y amplía el Ribbon a las `fecha_operativa` con viajes activos marcando `solo_traslado_logistico: true` cuando caen fuera del rango de faena de la grúa (cero falsas alertas rojas de report faltante).
   - **Eslabón 3 — Persistencia Relacional PostgreSQL (`tequ_log_desplazamiento` + extensión 1:1 `tequ_log_desplazamiento_rrhh` vs `tedp_reporte_avance`):**
     - `tedp_reporte_avance` conserva intacto `uq_tedp_proyecto_dia_equipo`; `tequ_log_desplazamiento` junto a su extensión relacional 1:1 `tequ_log_desplazamiento_rrhh` (`PK/FK id_log_desplazamiento`, propietario `usr_leangsp`) almacena cada viaje con `orden_tramo` incremental, `fecha_operativa`, `es_madrugada_nocturno`, `horas_viaje_pagar`, `validado_rrhh` y `codigo_fes_rrhh` (ver `SPEC-105 §14`).
   - **Eslabón 4 — Visualización Interna Consola Web (`ControlOperativoVivo.vue`):**
     - Los días exclusivos de traslado o con múltiples viajes muestran sus chips `VIA-{id}` (`HH:MM–HH:MM`, badge madrugada y check FES) separados del Report Diario de la grúa.
   - **Eslabón 5 — Salida Documental PDF Oficial (`reportDiarioPdfService.js`, `edpPdfService.js`):**
     - Ningún viaje ni hora de madrugada de `tequ_log_desplazamiento` genera PDF de Report Diario falso ni altera las horas facturables del EDP al mandante.

---

### 6.19. Atributo "Horas Dobles" Exclusivo de Operador (Solo RRHH / Sin Impacto en ITS) (`REQ-1276` — 29-Dic-2026)

1. **Principio de Negocio y Aislamiento:**
   - Permite registrar **horas dobles adicionales** (ej. domingos/festivos) **exclusivamente para el Operador** desde la tarjeta de Report Diario en Consola PMO, trasladándolas a la **Columna `O` (`Hrs Dobles / Ajuste`)** de la Planilla Excel RRHH (`SPEC-105 §15`).
   - Se valorizan al mismo `precio_unitario` que `Hrs Faena` y `Hrs Flete`: `monto_dobles_total = Math.round(horas_dobles_operador * precio_unitario)`.
   - **Aislamiento estricto:** NO aplica al Rigger, NO altera `horas_totales_pagar` (protege el cálculo automático de viático físico y evita heredar horas dobles al Rigger) y **NO modifica el ITS**, PDFs comerciales ni EDP.
2. **Los 5 Eslabones E2E Obligatorios (`REQ-1276`):**
   - **Eslabón 1 — Captura en UI (`ModalVisorReport.vue`):** Campo numérico `Hrs Dobles` (`step="0.5"`, `min="0"`, default `0`, respetando `0` sin fallback `||`) en Sección 3 (*Liquidación Diaria de Personal*), **Fila 1 (`OPERADOR`)** únicamente. Suma en `subtotalHoraOperadorLiq = Math.round((horasTotalesLiqOperador + horas_dobles_operador) * precio_unitario)` sin alterar `horasTotalesLiqOperador`.
   - **Eslabón 2 — Contrato API (`reportDiarioController.js`):** `POST /api/operaciones/report/:id/validar` recibe `liquidacion_personal_dia.horas_dobles_operador` (numérico `>= 0`). Incluido en `cambioLiquidacionRrhh` para habilitar edición `SOLO_LIQUIDACION_RRHH` con PIN FES incluso en reports con EDP o ITS ya cerrados (`INV-14`). `sincronizarLiquidacionReportEnIts` permanece intacto.
   - **Eslabón 3 — Persistencia Relacional PostgreSQL (`tedp_reporte_avance`, sin DDL):** Persiste en `ajustes_analista.liquidacion_personal_dia.horas_dobles_operador` y `ajustes_analista.liquidacion_personal_dia.monto_dobles_total`.
   - **Eslabón 4 — Visualización Interna Consola Web (`ModalVisorReport.vue`, `Documentos.vue`):** Visible en modo lectura y edición RRHH dentro de la fila `OPERADOR` tanto desde Control en Vivo / Ficha OT como directamente desde **Biblioteca REF** (`Documentos.vue` Etapa 4 con `:solo-rrhh-forzado="true"` para perfiles `ADMIN` / `GSP_APROB` / `controlflota@arriendosanpablo.cl`, `REQ-1278` / `SPEC-44 §10`). El ITS y la tabla web de Contabilidad permanecen intactos.
   - **Eslabón 5 — Salida Documental Excel / PDF (`PerspectivaContabilidad.vue`):** Exportado en Columna `O` (`Hrs Dobles / Ajuste`) de cada pestaña individual de operador (`#,##0.0`), sumado en `Totales` (`O{rowTotales} = SUM(O4:O{last})`) e integrado a `Total Operador` (`L = (I+O)*E`). PDFs de Report Diario, ITS y EDP no sufren cambios.

---

### 6.20. `INV-18`: SSOT Relacional → JSONB en `tedp_reporte_avance` mediante Trigger PostgreSQL Atómico y Homologación Nominal a 3 Partes (`SUP-20261230-02` — 30-Dic-2026)

1. **Principio Inviolable de Fuente Única de Verdad (SSOT Relacional):**
   - Las columnas relacionales **`tedp_reporte_avance.id_user_operador`** y **`tedp_reporte_avance.id_user_rigger`** constituyen la **ÚNICA Fuente de la Verdad** sobre la identidad de la tripulación de cada Report Diario.
   - Queda terminantemente prohibido que `ajustes_analista->'liquidacion_personal_dia'` mantenga IDs o nombres de operador/rigger divergentes respecto de dichas columnas relacionales (incidente origen `SUP-20261230-02`, donde ITS mostraba viáticos del JSONB mientras PMO y Contabilidad leían la columna relacional desfasada).
   - **Homologación Nominal Canónica a 3 Partes:** Todo nombre de operador o rigger persistido o proyectado desde `tsec_users` debe formatearse exactamente como:
     `NULLIF(REGEXP_REPLACE(TRIM(CONCAT_WS(' ', name_frst, apellido_pat, apellido_mat)), '\s+', ' ', 'g'), '')`
     *(con respaldo `email`, `'Operador'` / `'Rigger'` cuando corresponda).*

2. **Los 5 Eslabones E2E Obligatorios (`SUP-20261230-02`):**
   - **Eslabón 1 — Captura en UI (`ModalVisorReport.vue`):**
     - Al hidratar `formAjustes` al abrir un Report Diario, `id_user_operador` y `id_user_rigger` se toman **prioritariamente desde las columnas relacionales del registro (`newRep.id_user_operador` / `newRep.id_user_rigger`)**, prohibiéndose que un valor histórico en `ajustes_analista.valores_ajustados` pise la columna relacional vigente (ej. tras una edición `SOLO_LIQUIDACION_RRHH`).
   - **Eslabón 2 — Contrato API (`reportDiarioController.js`):**
     - Todas las rutas de escritura sobre `tedp_reporte_avance` (`guardarInicioJornada` `INSERT`/`UPDATE`, `guardarReportDiario`, `validarReportDiario` completo y `SOLO_LIQUIDACION_RRHH`, `regularizarReporteManual` `INSERT`/`UPDATE` respetando `NULL`/`SIN_OPERADOR`, `rectificarTripulacionProyecto` y `guardarReportUnificadoPwaV2` `PARCIAL_INICIO`/`COMPLETO_CIERRE`) actualizan siempre las columnas relacionales `id_user_operador` e `id_user_rigger` como paso primario.
     - `construirLiquidacionPersonalDiaReport`, `getReportsPorProyecto`, `getPendientesAnalista`, `validarReportDiario` y `rectificarTripulacionProyecto` utilizan el formato oficial de **3 partes normalizadas** (`name_frst`, `apellido_pat`, `apellido_mat`) y priorizan `rep.id_user_operador` / `rep.id_user_rigger` por sobre cualquier clave JSONB previa.
   - **Eslabón 3 — Persistencia Relacional PostgreSQL (`tedp_reporte_avance`, sin esquemas hardcodeados):**
     - Migración idempotente `ejecucion/backend_remoto/src/database/20261230_trigger_sync_tedp_liq_jsonb.sql` aplicable a DEV y PROD **sin prefijos de esquema hardcodeados**:
       - Función `fn_sync_tedp_reporte_avance_liq_personal()` + Trigger `trg_sync_tedp_reporte_avance_liq_personal` (`BEFORE INSERT OR UPDATE ON tedp_reporte_avance FOR EACH ROW`).
       - Cuando `NEW.ajustes_analista ? 'liquidacion_personal_dia'` (objeto JSONB), resuelve los nombres oficiales a 3 partes desde `%I.tsec_users` usando `TG_TABLE_SCHEMA` dinámico y sobreescribe atómicamente en la misma transacción: `id_user_operador`, `operador_nombre`, `id_user_rigger`, `rigger_nombre` y `tiene_rigger` (`NEW.id_user_rigger IS NOT NULL`).
       - Si no existe `liquidacion_personal_dia` en `NEW.ajustes_analista`, no altera el JSONB (`RETURN NEW`).
   - **Eslabón 4 — Visualización Interna Consola Web (`ControlOperativoVivo.vue`, `GestorOportunidades.vue`, `ModalVisorReport.vue`, `PerspectivaContabilidad.vue`):**
     - PMO, Visor de Report, ITS y Contabilidad/RRHH reflejan de forma 100% coherente el mismo operador, rigger y nombre oficial de 3 partes.
   - **Eslabón 5 — Salida Documental Oficial (PDF Report Diario, ITS y Excel RRHH):**
     - Al garantizar paridad atómica Relacional ↔ JSONB en BD, los PDFs oficiales de Report/ITS y las planillas Excel RRHH (`Horas_Operadores_Revision_Omar_*.xlsx`, `SERVICIOS_*.xlsx`) cuadran al 100% sin discrepancias de titular ni viáticos huérfanos.


