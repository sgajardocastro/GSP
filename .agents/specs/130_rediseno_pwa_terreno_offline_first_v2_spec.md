# SPEC-130 (v2.0 Ejecutable): Plan de Trabajo a Detalle Absoluto — Rediseño Estructural PWA Terreno (`pwa-gsp-dev-v2`) & Árbol Completo Offline-First

- **Estado:** Especificación Ejecutable Lista para Agentes Livianos (Zero-Ambiguity Spec)
- **Ecosistema:** Holding Grúas San Pablo (`Grúas San Pablo` `id=9`, `Bestmaq` `id=7`, `Logística del Sur` `id=8`, `Royal Rental` `id=11`)
- **Worktree Activo:** `C:\Users\sgaja\.gemini\antigravity\worktrees\Propuesta Gestión Operación Grúas\rediseno_app_ui`
- **Frontend PWA V2 (Paralelo en DEV):** `https://servidor.leanglobal.cl/pwa-gsp-dev-v2/` (`/var/www/html/pwa-gsp-dev-v2/`)
- **PWA V1 Intacta (NO TOCAR):** `https://servidor.leanglobal.cl/pwa-gsp-dev/` (`/var/www/html/pwa-gsp-dev/`)
- **Backend Compartido DEV:** `https://servidor.leanglobal.cl/lg-gsp-dev/api` (`138.255.103.18:3006`, PM2 ID `10` `lean-services-gsp`, PostgreSQL schema `sch_leangsp`)

---

## 0. Guardrails Constitucionales Inviolables (Leer Antes de Tocar 1 Línea)

Todo agente ejecutor que trabaje sobre este plan **DEBE** cumplir sin excepción estas 10 reglas:

1. **Formato Visual Único (Stitch Light — Cero Modo Oscuro):**
   - Toda la app `pwa-gsp-dev-v2` (incluyendo **Login**, **Shell**, **Mis Servicios**, **Detalle de OT**, **Pendientes** y **TODAS las hojas hijas**) se renderiza **exclusivamente** en el nuevo formato visual claro Stitch:
     - Fondo app: `#F4F6FA`
     - Tarjetas: `#FFFFFF` con borde `#CBD5E1` (`rounded-2xl`)
     - Primario marino San Pablo: `#161E70` (contenedor suave `#EEF1FA`, texto oscuro `#0B1C30`, texto secundario `#464651`)
     - Naranjo acento San Pablo: `#E8681A`
     - Semánticos: Éxito `#006E2D` sobre `#DCFCE7`; Ámbar `#904D00` sobre `#FEF3C7`; Info/Web `#00174B` sobre `#DBEAFE` con borde `#2563EB`; Error `#991B1B` sobre `#FEE2E2`
   - **PROHIBIDO** incluir switch día/noche (`toggleTheme` / `dark`), clases oscuras `#0b1120` / `#060a14` o navegar hacia rutas legacy V1 (`/surveys`, `/viaje/:token`, `/reportDiario`, `/inspeccion`, `/login` oscuro).
2. **Cero CDNs Externos:**
   - **PROHIBIDO** cargar `fonts.googleapis.com`, `Material Symbols` por red o scripts externos (salvo GIS `accounts.google.com/gsi/client` cuando hay red, con degradación limpia sin red). Usar `@mdi/font` local (`v-icon` `mdi-*`) y `src/assets/logo-sanpablo.png`.
3. **Aislamiento Total respecto a V1 y a Producción:**
   - **PROHIBIDO** modificar `.env.production`, `sch_leangsp_prod`, PM2 ID `13` o `/var/www/html/pwa-gsp-dev/`.
   - **PROHIBIDO** levantar el backend Node en la máquina local (`npm run dev` / `npm start` en backend). Todo apunta a `https://servidor.leanglobal.cl/lg-gsp-dev/api`.
   - En `ejecucion/pwa/`, `node_modules` ya existe como junction hacia el repo principal; **NO ejecutar `npm install`** salvo que falte un paquete inexistente (no se requiere instalar ningún paquete nuevo).
4. **Cero Candados Secuenciales entre Operaciones:**
   - `Inicio de Viaje`, `Término de Viaje`, `Carga de Combustible`, `Report Diario`, `AST` y `Plan de Izaje & Rigging` **NO dependen unos de otros**.
   - Un operador puede registrar `Término de Viaje` aunque nunca haya registrado `Inicio de Viaje` (o aunque el inicio siga en cola offline).
   - `Carga de Combustible` está **SIEMPRE disponible** en primer nivel de la OT.
   - `Report Diario` es un **único formulario continuo de escritura** (NO dividido en 2 botones separados) y jamás exige haber completado un viaje previo.
5. **Operaciones Condicionales solo por Pre-Asignación de Operaciones:**
   - `Visita a Terreno`, `Acta de Entrega` y `Acta de Retiro` **NO pueden crearse espontáneamente** por el operador. Solo aparecen en `DetalleOtV2` si Operaciones las asignó previamente a la OT, y una vez enviadas quedan bloqueadas como `Cerrada`.
6. **100% Offline-First Real con Checkpointing por Foto y Cero Botón Manual:**
   - Toda foto o firma se comprime inmediatamente a `Blob` JPEG/PNG (`comprimirImagenABlob`, máx `1024px`, calidad `0.72`, ~90–140 KB) y se guarda en IndexedDB (`GSP_OFFLINE_DB_V2`). **PROHIBIDO** guardar fotos Base64 en `localStorage`.
   - **PROHIBIDO** poner botones manuales `"Sincronizar"` o `"Reintentar"`. El motor `networkSignalPool.js` + `incrementalOutboxEngine.js` sube foto por foto automáticamente al detectar conectividad real.
   - Los borradores (`store_drafts`) **SOLO** se guardan cuando el usuario pulsa explícitamente `"Guardar borrador"` (máximo 1 borrador por `(id_proyecto, action_key, target_date)`).
   - Mientras un ítem está en `estado_sync === 'SINCRONIZANDO'` (`Subiendo ahora`), **NO es tocable/editable**.
   - Si el usuario edita un ítem que estaba en `"Esperando señal"` (`PENDIENTE` / `ERROR_REINTENTABLE`), al volver a enviarlo a la cola debe confirmar en un modal simple: `"¿Actualizar registro en cola de envío?"`.
7. **Regla de las 4 Empresas del Holding:**
   - Las 4 empresas (`Grúas San Pablo` `9`, `Bestmaq` `7`, `Logística del Sur` `8`, `Royal Rental` `11`) tienen exactamente las **mismas propiedades operacionales**. **PROHIBIDO** segmentar vistas o botones por empresa (`GSP` vs `Rental`).
8. **Regla de Ventana de 4 Días y Cierre Web (Yara):**
   - `MisServiciosV2` muestra solo `Hoy + 3 días atrás` (sin pestaña de Históricos).
   - Los días anteriores sin report son **solo informativos** (`"Sin report en app · Cierre por Control de Gestión"`).
   - Los reports cerrados por Yara desde la Web muestran rastro explícito con candado: **`Report DD/MM cerrado desde Web`** tanto en la tarjeta de OT como arriba del `Detalle de OT` (sin scroll), y bloquean esa fecha en `ReportDiarioV2` en modo solo lectura.
9. **Fuera de Alcance (Control de Cambio):**
   - **NO implementar** `Ingresar Traslado` (hitos intermedios libres, CC-1) ni `Adjuntar Gasto` (rendición de gastos/boletas, CC-2).
10. **Prohibición Global de Emoji:**
    - Está **terminantemente prohibido** usar el carácter Unicode `\uD83C\uDFD7` en cualquier archivo `.vue`, `.js`, `.md`, comentario o texto UI.

---

## 1. Estado Actual Ya Construido vs Trabajo por Ejecutar

### 1.1. Archivos V2 Ya Existentes en el Worktree (Base Operativa)
- `ejecucion/pwa/.env.dev.v2` (`VUE_APP_BASE_URL=/pwa-gsp-dev-v2/`, `VUE_APP_PWA_V2=true`, `VUE_APP_API_BASE_URL=https://servidor.leanglobal.cl/lg-gsp-dev/api`)
- `ejecucion/pwa/package.json` (script `"build:dev:v2": "vue-cli-service build --mode dev.v2"`)
- `ejecucion/pwa/vue.config.js` (Workbox regex corregido para `-dev` y `-prod`)
- `ejecucion/pwa/src/offline/dbOfflineV2.js` (`GSP_OFFLINE_DB_V2`: `store_catalogos`, `store_drafts`, `store_outbox`)
- `ejecucion/pwa/src/offline/networkSignalPool.js`
- `ejecucion/pwa/src/offline/incrementalOutboxEngine.js`
- `ejecucion/pwa/src/store/syncV2.js`
- `ejecucion/pwa/src/components/v2/AppHeaderV2.vue`, `SyncStatusPillV2.vue`, `BottomNavV2.vue`, `CrashRescueV2.vue`
- `ejecucion/pwa/src/services/pwaV2Service.js`
- `ejecucion/pwa/src/views/v2/MisServiciosV2.vue`, `DetalleOtV2.vue`, `PendientesV2.vue`
- `ejecucion/backend_remoto/src/controllers/reportDiarioController.js` + `routes/reportDiarioRoutes.js` (`GET /api/reports/pwa-v2/servicios-ventana`)

### 1.2. Mapa Exacto de Archivos a Crear / Modificar por Fase

| Fase | Tipo | Ruta Relativa desde Worktree | Propósito Exacto |
| :--- | :--- | :--- | :--- |
| **Fase 1** | Modificar | `ejecucion/backend_remoto/src/controllers/reportDiarioController.js` | Ampliar `getServiciosVentanaPwaV2` con detección exacta en BD de `Visita a Terreno` (`tsrv_survey` tpl `80`), `Acta de Entrega` y `Acta de Retiro` pre-asignadas, `AST` (`tsrv_survey` tpl `77`), `Plan de Izaje` (`tope_plan_izaje`), lecturas acumuladas del equipo y estado de viajes ida/retorno. |
| **Fase 1** | Modificar | `ejecucion/backend_remoto/src/models/viajeModel.js` | Agregar métodos desacoplados e idempotentes `registrarInicioViajePwaV2`, `registrarTerminoViajePwaV2` y `registrarCombustiblePwaV2` resueltos por `(id_proyecto, id_equipo, tipo_trayecto, client_uuid)` sin exigir `token_viaje` previo ni bloquear si el inicio no existe aún. |
| **Fase 1** | Modificar | `ejecucion/backend_remoto/src/controllers/viajeController.js` | Exponer controladores `registrarInicioPwaV2`, `registrarTerminoPwaV2`, `registrarCombustiblePwaV2` y `getResumenViajesProyectoPwaV2`. |
| **Fase 1** | Modificar | `ejecucion/backend_remoto/src/routes/viajeRoutes.js` | Montar rutas aditivas `/pwa-v2/inicio`, `/pwa-v2/termino`, `/pwa-v2/combustible` y `/pwa-v2/proyecto/:id_proyecto`. |
| **Fase 1** | Modificar | `ejecucion/backend_remoto/src/controllers/reportDiarioController.js` + `routes/reportDiarioRoutes.js` | Agregar endpoint unificado idempotente `POST /api/reports/pwa-v2/guardar-unificado` que soporta guardado parcial (solo inicio) o guardado completo (inicio + término + firma/contingencia) en un único contrato sin candados. |
| **Fase 2** | Modificar | `ejecucion/pwa/src/offline/dbOfflineV2.js` | Agregar `getDraftV2(draftKey)`, `getOutboxItemV2(clientUuid)` y soporte de `Blob` nativo en `store_drafts` (sin `JSON.stringify` que destruye `Blob`s) + flag de reemplazo confirmado de ítem en cola. |
| **Fase 2** | Modificar | `ejecucion/pwa/src/offline/incrementalOutboxEngine.js` | Soportar `fieldPath` con índices de arreglo (ej. `fotos_entrega.0.id_doc`, `body_exec` gallery injection para surveys dinámicos) y callback post-sync para refrescar caché local de la OT. |
| **Fase 2** | Crear | `ejecucion/pwa/src/components/v2/HojaLayoutV2.vue` | Layout estándar Stitch Light para todas las hojas V2: barra superior `"Volver a OT"`, chip `OT #XXXX · Patente`, banner de estado en cola/borrador, slot principal, modal de confirmación al sobrescribir registro en cola y barra inferior fija (`Guardar borrador` + `Guardar y enviar`). |
| **Fase 2** | Crear | `ejecucion/pwa/src/components/v2/PhotoSlotV2.vue` | Capturador fotográfico Stitch Light (usa `abrirCamaraWebRTC` con fallback `<input type="file" accept="image/*" capture="environment">`), comprime al instante a `Blob` (`1024px`, `0.72`), muestra miniatura con `URL.createObjectURL` y botón rehacer/eliminar. |
| **Fase 2** | Crear | `ejecucion/pwa/src/components/v2/PinFesInputV2.vue` | Teclado/input numérico limpio de 4 dígitos (`inputmode="numeric"`, `maxlength="4"`) con helper `hashPinSha256(pin)` compatible con `ViajeConductor.vue`. |
| **Fase 2** | Crear | `ejecucion/pwa/src/components/v2/SignaturePadV2.vue` | Lienzo táctil HTML5 Canvas (`touch-action: none`, trazo `#0B1C30`) en tarjeta blanca Stitch con botón `"Limpiar firma"`, exportando `Blob` PNG + `dataUrl` para vista previa. |
| **Fase 3** | Crear | `ejecucion/pwa/src/views/v2/LoginV2.vue` | Login completo en formato Stitch Light: logo oficial `logo-sanpablo.png`, ingreso Email/RUT + Contraseña (`/auth/login-email`, resolución de RUT `/usuarios/mail-rut/:rut`, bypass DEV `sgajardoc@gmail.com` / `MauricioOCavieresR@gmail.com`), botón Google GIS, precarga de `fetchServiciosVentanaV2()` y redirección a `/v2/servicios`. |
| **Fase 3** | Modificar | `ejecucion/pwa/src/components/v2/AppHeaderV2.vue` | Agregar menú compacto de usuario con opción `"Cerrar sesión"` limpia hacia `/v2/login` (conservando intacta la píldora `SyncStatusPillV2` 100% pasiva). |
| **Fase 4** | Crear | `ejecucion/pwa/src/views/v2/InicioViajeV2.vue` | Hoja V2 desacoplada **1. Inicio de Viaje** (dirección `IDA` Patio→Cliente o `RETORNO` Cliente→Patio, Odómetro + foto, Horómetro camión + foto, % Combustible salida en IDA, PIN FES 4 dígitos, GPS no bloqueante). |
| **Fase 4** | Crear | `ejecucion/pwa/src/views/v2/TerminoViajeV2.vue` | Hoja V2 desacoplada **2. Término de Viaje** (destino `FAENA_CLIENTE` o `PATIO_GSP`, Odómetro final + foto, Horómetro camión final + foto, % Combustible llegada en retorno a patio, observación opcional, PIN FES 4 dígitos, GPS no bloqueante; funciona aunque no exista Inicio previo). |
| **Fase 4** | Crear | `ejecucion/pwa/src/views/v2/CargaCombustibleV2.vue` | Hoja V2 independiente **3. Carga de Combustible** (SIEMPRE disponible: selector de estanque `ESTANQUE_CHASIS` / `SUPERESTRUCTURA_GRUA` / `AUXILIAR_RESERVA`, Litros, Monto CLP, Odómetro, Horómetro, Foto Voucher/Surtidor + Foto Tablero opcional, Observación). |
| **Fase 5** | Crear | `ejecucion/pwa/src/views/v2/ReportDiarioV2.vue` | Hoja V2 **4. Report Diario (Formulario Único Continuo)**: permite llenar solo bloque de Inicio (y guardarlo/subirlo o mantenerlo offline), completarlo al término con lecturas finales + colación/standby + firma mandante (o contingencia sin firma), o llenarlo entero de una sola vez al final del día. Modo solo lectura si `CERRADO_WEB`. |
| **Fase 6** | Crear | `ejecucion/pwa/src/components/v2/SurveyRendererV2.vue` | Motor dinámico de renderizado de `segmentos[].attributes[]` de BD en formato Stitch Light para todos los `attr.type` reales auditados en GSP (`textField` incl. `SYSTEM`, `number`, `decimal`, `datePicker`, `dateHourPicker`, `textArea`, `labelLine*`, `newLine`, `comboBox`, `checkList`, `photoCheck`, `photoCapture`, `geoLocation`, `signature`). |
| **Fase 6** | Crear | `ejecucion/pwa/src/views/v2/VisitaTerrenoV2.vue` | Hoja V2 condicional **Visita a Terreno** (`id_template = 80`) sobre `SurveyRendererV2.vue`, hidratada desde BD/caché IndexedDB, envío offline-first a `/survey/:id` + `/survey/UpdFechaEjecFin/:id` + `/exportar/generar`, bloqueo `Cerrada` al enviar. |
| **Fase 6** | Crear | `ejecucion/pwa/src/views/v2/AstV2.vue` | Hoja V2 base **AST — Análisis Seguro de Trabajo** (`id_template = 77` `TMPL-GSP-AST-SIMPLE`) pre-sembrada con OT/Faena/Patente/Operador sobre `SurveyRendererV2.vue`, 100% offline-first (crea/actualiza survey al sincronizar sin bloquear sin red). |
| **Fase 7** | Crear | `ejecucion/pwa/src/views/v2/PlanIzajeV2.vue` | Hoja V2 base **Plan de Izaje & Rigging** en formato Stitch Light: geometría (`elemento_izar`, `radio_max_m`, `largo_pluma_m`, `angulo_deg`), memoria de cálculo reactiva en vivo (límite duro 85.0%), cuadrilla + PIN FES 4 dígitos, cola offline hacia `POST /operaciones/plan-izaje/guardar` y visor de PDF oficial si ya existe. |
| **Fase 7** | Crear | `ejecucion/pwa/src/views/v2/ActaEntregaRetiroV2.vue` | Hoja V2 condicional **Acta de Entrega** (`modo=ENTREGA`) y **Acta de Retiro** (`modo=RETIRO`) en formato Stitch Light: cabecera real OT + N° contrato, horómetro + % petróleo/batería, 19 ítems oficiales `SI/NO/NA` con botón `"Marcar todos SI"`, grilla de 6 fotos 360° obligatorias + extras (`Blob` en IndexedDB), firma canvas cliente + PIN FES 4 dígitos, envío offline-first a `/operaciones/acta-plataforma/guardar-entrega` o `guardar-retiro`, bloqueo `Cerrada` al enviar. |
| **Fase 8** | Modificar | `ejecucion/pwa/src/services/pwaV2Service.js`, `ejecucion/pwa/src/views/v2/DetalleOtV2.vue`, `ejecucion/pwa/src/views/v2/MisServiciosV2.vue`, `ejecucion/pwa/src/views/v2/PendientesV2.vue`, `ejecucion/pwa/src/router/index.js`, `ejecucion/pwa/src/App.vue` | Conectar todas las rutas `/v2/...`, redirigir `/login` y `/` en modo V2 a `LoginV2.vue`, actualizar grilla de `DetalleOtV2` con las acciones exactas aprobadas y prohibir cualquier escape a rutas V1. |

---

## 2. Especificación Exacta de Contratos Backend Aditivos (Fase 1)

> **Regla de Oro Backend:** Todos los cambios en `ejecucion/backend_remoto/` son **100% aditivos** bajo prefijos `/pwa-v2/...`. Ningún endpoint consumido por la PWA V1 (`pwa-gsp-dev`) ni por la Web (`lg-gsp-dev`) cambia su firma ni su comportamiento.

### 2.1. Actualización de `GET /api/reports/pwa-v2/servicios-ventana`
- **Archivo:** `ejecucion/backend_remoto/src/controllers/reportDiarioController.js` (función `getServiciosVentanaPwaV2`).
- **Query Params:** `id_user` (obligatorio), `dias_atras` (default `3`, rango `1..7`).
- **Corrección de Reglas de Pre-Asignación y Metadatos Reales por OT (`id_proyecto`):**
  1. **Visita a Terreno (`tiene_visita_terreno`, `id_survey_visita`, `visita_cerrada`):**
     - Consultar `sch_leangsp.tsrv_survey` donde `id_proyecto = ANY($1) AND id_template = 80 AND estado_srv <> 'CANCELADO'`.
     - `tiene_visita_terreno = true` **SOLO** si existe una fila en `tsrv_survey` (`id_template = 80`) asignada al proyecto (`id_user = $id_user` o asignada a la OT).
     - `id_survey_visita = row.id_survey`.
     - `visita_cerrada = ['VERIFICACION', 'APROBADO', 'TERMINADO', 'EJECUTADO'].includes(String(row.estado_srv || '').toUpperCase())`.
  2. **Acta de Entrega y Acta de Retiro (`tiene_acta_entrega`, `acta_entrega_cerrada`, `tiene_acta_retiro`, `acta_retiro_cerrada`, `acta_resumen`):**
     - Consultar `sch_leangsp.tope_acta_plataforma` por `id_proyecto = ANY($1)` **Y** evaluar el `json_field` del proyecto:
     - **Regla de Pre-Asignación desde Operaciones:** Una OT tiene asignación de Actas (`esAsignacionActa = true`) **SOLO** cuando Operaciones configuró la OT con:
       - Flag explícito `json_field->'operaciones_v1'->>'requiere_acta_entrega' = 'true'` o `json_field->'ejecucion_v1'->'acta_plataforma_360'` presente, **O**
       - Fila existente en `sch_leangsp.tope_acta_plataforma` para `id_proyecto`, **O**
       - Línea de servicio asignada en `json_field->'crm_v1'->'lineas_servicio'` de arriendo de maquinaria/plataforma sin operador (`linea_servicio = 'RENTAL'` o `sin_operador = true` o descripción `PLATAFORMA ELEVADORA / TIJERA / ARTICULADA / ALZAHOMBRE / MANLIFT`) con equipo y chofer/operador programado por Operaciones en `tpry_rel_persona` / `ejecucion_v1`. *(Eliminar el parche anterior que miraba `codi_proyecto.includes('RYL')`)*.
     - Estados independientes:
       - `tiene_acta_entrega = esAsignacionActa`
       - `acta_entrega_cerrada = Boolean(actaRow && ['ENTREGADA', 'EMITIDA_ENTREGA', 'RECIBIDA_CONFORME', 'CERRADA_FINAL'].includes(actaRow.estado))`
       - `tiene_acta_retiro = Boolean(esAsignacionActa && (acta_entrega_cerrada || jf.operaciones_v1?.requiere_acta_retiro === true))`
       - `acta_retiro_cerrada = Boolean(actaRow && ['RECIBIDA_CONFORME', 'CERRADA_FINAL'].includes(actaRow.estado))`
  3. **Estado de Viajes, Combustible, AST, Plan de Izaje y Semilla Offline:**
     - Incluir en cada objeto `ot` de `ots[]`:
       ```json
       {
         "id_proyecto": 293,
         "codi_proyecto": "V2-GSP-2612-00166",
         "id_empresa": 9,
         "empresa_holding": "Grúas San Pablo",
         "id_empresa_cliente": 14,
         "cliente_nombre": "Constructora Pocuro Sur",
         "cliente_rut": "76.123.456-7",
         "faena_nombre": "Obra Parque Residencial Temuco",
         "obra_direccion": "Av. Recabarren 03450, Temuco",
         "operador_nombre": "Sergio Gajardo",
         "id_user_operador": 55,
         "id_user_rigger": null,
         "rigger_nombre": null,
         "rol_operador": "OPERADOR",
         "id_equipo": 42,
         "equipo_nombre": "GRUAS TELESCOPICAS · GROVE · GMK-4100L",
         "tipo_equipo": "GRUAS TELESCOPICAS",
         "patente": "LHYT-88",
         "odometro_acumulado": 12450,
         "horometro_chasis_acumulado": 3120.5,
         "horometro_grua_acumulado": 5410.2,
         "horas_minimas": 8,
         "numero_contrato": "CTR-2026-0166",
         "fecha_desde": "2026-12-14",
         "fecha_hasta": "2026-12-18",
         "horario": "08:00 - 17:30 hrs",
         "viaje_estado": {
           "ultimo_inicio": { "tipo_trayecto": "IDA", "fecha": "2026-12-14T07:45:00Z", "km_inicial": 12400, "horometro_inicial": 3118.0 },
           "ultimo_termino": { "destino": "FAENA_CLIENTE", "fecha": "2026-12-14T08:30:00Z", "km_final": 12450, "horometro_final": 3120.5 },
           "cargas_combustible_count": 1
         },
         "tiene_visita_terreno": false,
         "id_survey_visita": null,
         "visita_cerrada": false,
         "tiene_acta_entrega": false,
         "acta_entrega_cerrada": false,
         "tiene_acta_retiro": false,
         "acta_retiro_cerrada": false,
         "acta_resumen": null,
         "plan_izaje_resumen": { "firmado": false, "folio_plan": null, "url_pdf": null },
         "ast_hoy": { "completado": false, "id_survey": null },
         "reports_ventana": {
           "2026-12-14": { "estado": "CERRADO_WEB", "origen_web": true, "id_reporte_avance": 910 },
           "2026-12-15": { "estado": "SIN_REPORT", "origen_web": false, "id_reporte_avance": null }
         }
       }
       ```
     - Además, devolver en la raíz del response `templates_seed: { ast_77: <body_seed tpl 77>, visita_80: <body_seed tpl 80> }` para que `pwaV2Service.js` lo guarde en `store_catalogos` (`v2_templates_seed`) y el operador pueda abrir y llenar un **AST** o **Visita a Terreno** incluso si entró en terreno sin haber precargado plantillas antes.

### 2.2. Endpoints Desacoplados de Viaje y Combustible (`viajeModel.js` / `viajeController.js` / `viajeRoutes.js`)

#### A) `POST /api/viajes/pwa-v2/inicio`
- **Propósito:** Registrar un **Inicio de Viaje** sin requerir `token_viaje` previo.
- **Request JSON:**
  ```json
  {
    "client_uuid": "uuid-v4-generado-en-pwa",
    "id_proyecto": 293,
    "id_equipo": 42,
    "id_user_chofer": 55,
    "tipo_trayecto": "IDA",
    "km_inicial": 12450,
    "horometro_inicial": 3120.5,
    "combustible_salida": "75%",
    "id_doc_foto_odometro_salida": 4401,
    "id_doc_foto_horometro_salida": 4402,
    "pin_hash": "sha256_64_hex",
    "latitud": -38.7359,
    "longitud": -72.5904,
    "device_timestamp": "2026-12-16T08:05:00.000Z"
  }
  ```
- **Lógica SQL Exacta en `viajeModel.registrarInicioViajePwaV2`:**
  1. Determinar `tokenDeterminista = 'v2_' + client_uuid.replace(/[^a-zA-Z0-9]/g, '').slice(0, 24)`.
  2. **Idempotencia:** Buscar en `tequ_log_desplazamiento` si ya existe `token_viaje = tokenDeterminista`. Si existe, retornar esa fila (`200 OK`, cero duplicados).
  3. Si existe un registro `ASIGNADO` (sin `fecha_salida_patio` ni `fecha_salida_faena`) para `(id_proyecto, id_equipo, tipo_trayecto)`, actualizarlo con los datos de salida y setear `estado_trayecto = 'EN_RUTA'`.
  4. Si no existe, hacer `INSERT INTO tequ_log_desplazamiento` con `tipo_trayecto` (`'IDA'` = Salida desde Patio GSP hacia Cliente; `'RETORNO'` = Salida de Retorno desde Cliente hacia Patio GSP), `estado_trayecto = 'EN_RUTA'`, `foto_odometro_salida_path = '/api/v1/storage/view/' || id_doc_foto_odometro_salida`, `foto_horometro_salida_path = '/api/v1/storage/view/' || id_doc_foto_horometro_salida`, `fecha_salida_patio` (si `IDA`) o `fecha_salida_faena` (si `RETORNO`).
  5. **Regla Cero Bloqueo de Horómetro/Odómetro:** Actualizar `tequ_equipo` con `GREATEST(...)` igual que `registrarSalida`, pero **NO lanzar `throw new Error` bloqueante** si el horómetro digitado en terreno es ligeramente distinto al acumulado (registrar `console.warn` igual que REQ-1143 para que un registro offline jamás rebote con HTTP 500 en la cola).

#### B) `POST /api/viajes/pwa-v2/termino`
- **Propósito:** Registrar un **Término de Viaje** de forma 100% independiente (incluso si el operador olvidó hacer `Inicio de Viaje` o si el inicio aún viene viajando en otro dispositivo).
- **Request JSON:**
  ```json
  {
    "client_uuid": "uuid-v4-generado-en-pwa",
    "id_proyecto": 293,
    "id_equipo": 42,
    "id_user_chofer": 55,
    "destino_llegada": "FAENA_CLIENTE",
    "km_final": 12498,
    "horometro_final": 3122.1,
    "combustible_llegada": null,
    "id_doc_foto_odometro_llegada": 4403,
    "id_doc_foto_horometro_llegada": 4404,
    "obs_termino": "Llegada conforme a planta",
    "pin_hash": "sha256_64_hex",
    "latitud": -38.7512,
    "longitud": -72.6120,
    "device_timestamp": "2026-12-16T09:20:00.000Z"
  }
  ```
- **Lógica SQL Exacta en `viajeModel.registrarTerminoViajePwaV2`:**
  1. Mapear `destino_llegada`: `'FAENA_CLIENTE'` → `tipo_trayecto = 'IDA'`, `estadoFinal = 'ARRIBADO'`; `'PATIO_GSP'` → `tipo_trayecto = 'RETORNO'`, `estadoFinal = 'CONCLUIDO'`.
  2. Buscar último viaje abierto (`estado_trayecto IN ('ASIGNADO', 'EN_RUTA')`) para `(id_proyecto, id_equipo, tipo_trayecto)` ordenado por `id_log_desplazamiento DESC LIMIT 1`.
  3. **Si existe viaje abierto:** hacer `UPDATE tequ_log_desplazamiento` completando `km_final`, `horometro_final`, fotos de llegada, `pin_hash`, `device_timestamp_llegada`, `obs_termino` y `estado_trayecto = estadoFinal`.
  4. **Si NO existe viaje abierto (desacople total):** hacer `INSERT INTO tequ_log_desplazamiento` creando directamente el registro de arribo con `token_viaje = 'v2_fin_' + client_uuid.slice(0, 20)`, `tipo_trayecto`, `estado_trayecto = estadoFinal`, `km_final`, `horometro_final`, fotos de llegada y `obs_termino` (sin fallar jamás con `'Viaje no encontrado'`).
  5. Ejecutar `viajeController.procesarHandoffTraslado(viajeTerminado, viajeTerminado.token_viaje)` en bloque `try/catch` no bloqueante y actualizar `tequ_equipo` (`GREATEST`). *(Nota: en retorno a patio V2, NO forzar cierre prematuro de `id_proyecto_estado = 6` si la OT aún tiene vigencia futura; solo marcar `ejecucion_v1.retorno_concluido = true`)*.

#### C) `POST /api/viajes/pwa-v2/combustible`
- **Propósito:** Registrar **Carga de Combustible** en cualquier momento de la OT (antes, durante o después del viaje, o en faena multi-día sin viaje).
- **Request JSON:**
  ```json
  {
    "client_uuid": "uuid-v4-generado-en-pwa",
    "id_proyecto": 293,
    "id_equipo": 42,
    "id_user": 55,
    "tipo_estanque": "ESTANQUE_CHASIS",
    "litros": 185.5,
    "monto": 215000,
    "odometro": 12470,
    "horometro": 3121.0,
    "numero_comprobante": "COPEC-99812",
    "id_doc_foto_voucher": 4405,
    "id_doc_foto_tablero": 4406,
    "observacion": "Carga en ruta Ruta 5 Sur",
    "device_timestamp": "2026-12-16T08:40:00.000Z"
  }
  ```
- **Lógica SQL Exacta en `viajeModel.registrarCombustiblePwaV2`:**
  1. **Idempotencia:** Verificar en `tedp_costos_servicio` si ya existe una fila con `id_proyecto = $1 AND categoria_costo = 'COMBUSTIBLE' AND numero_comprobante = $client_uuid_tag` (guardar `id_autorizacion_copec = numero_comprobante || 'DIRECTO_V2'` y concatenar `[UUID:client_uuid]` al final de `observacion` o verificar por `archivo_comprobante_path` / `observacion LIKE '%[UUID:' || $client_uuid || ']%'`). Si ya existe, devolver la fila existente (`200 OK`).
  2. Buscar opcionalmente el último `id_log_desplazamiento` de `(id_proyecto, id_equipo)` (`LEFT` lookup). Si no hay ningún viaje creado para la OT, `id_log_desplazamiento = NULL` (la columna en `tedp_costos_servicio` acepta `NULL` y está vinculada por `id_proyecto`).
  3. Hacer `INSERT INTO tedp_costos_servicio` con `id_proyecto`, `id_log_desplazamiento` (o `NULL`), `categoria_costo = 'COMBUSTIBLE'`, `monto_costo = monto`, `litros_combustible = litros`, `kilometraje_odometro = odometro`, `horometro_odometro = horometro`, `tipo_estanque`, `archivo_comprobante_path = id_doc_foto_voucher ? '/api/v1/storage/view/' + id_doc_foto_voucher : null`, `foto_tablero_path = id_doc_foto_tablero ? '/api/v1/storage/view/' + id_doc_foto_tablero : null`, `estado_autorizacion = 'APROBADO'`.

#### D) `GET /api/viajes/pwa-v2/proyecto/:id_proyecto`
- Retorna `{ success: true, viajes: [...], cargas_combustible: [...] }` del proyecto (incluyendo cargas de `tedp_costos_servicio WHERE id_proyecto = $1 AND categoria_costo = 'COMBUSTIBLE'`) para mostrar el historial reciente dentro de la OT.

### 2.3. Endpoint Unificado Idempotente de Report Diario (`POST /api/reports/pwa-v2/guardar-unificado`)
- **Archivo:** `ejecucion/backend_remoto/src/controllers/reportDiarioController.js` + `routes/reportDiarioRoutes.js`.
- **Por qué un endpoint unificado:** El usuario definió que el `Report Diario` es un **único formulario de escritura** que el operador puede guardar al inicio de la jornada (parcial: solo datos de inicio), completar al final de la jornada, o llenar completo de una sola vez. Si trabaja sin señal todo el día, en la mañana puede guardar el inicio y en la tarde completarlo.
- **Modos soportados en `POST /api/reports/pwa-v2/guardar-unificado` (`modo_guardado: 'PARCIAL_INICIO' | 'COMPLETO_CIERRE'`):**
  1. **Bloqueo duro si ya está `CERRADO_WEB`:** Consultar `tedp_reporte_avance` para `(id_proyecto, fecha_reporte)` (excluyendo `FLT-%`). Si existe registro con `estado_reporte IN ('VALIDADO_ANALISTA', 'REGULARIZADO_MANUAL')` o `ajustes_analista->>'origen' = 'REGULARIZACION_MANUAL_PMO'`, retornar `200 { success: true, ignored_web_closed: true, message: 'Report ya cerrado desde Web por Control de Gestión' }` (retorna `200` para que el Outbox lo retire limpiamente sin ciclar en error eterno).
  2. **Upsert natural por `(id_proyecto, COALESCE(id_equipo, 0), fecha_reporte)` (excluyendo `FLT-%`):**
     - Buscar si ya existe fila en `tedp_reporte_avance` para ese proyecto, equipo y `fecha_reporte::date`.
     - **Si `modo_guardado === 'PARCIAL_INICIO'`:**
       - Si ya existe fila ya `FINALIZADA` / `FIRMADO_CLIENTE`, no sobrescribir el cierre; devolver la fila existente.
       - Si existe en `JORNADA_EN_CURSO`, actualizar `hora_inicio`, `horometro_inicio`, `id_doc_foto_inicio` / `foto_tablero_inicio`.
       - Si no existe, insertar fila con `estado_reporte = 'JORNADA_EN_CURSO'`, `estado_jornada = 'EN_CURSO'`, `token_report = 'RPTV2-' + client_uuid.slice(0,18)`.
       - **IMPORTANTE V2:** NO rechazar con `409 JORNADA_ANTERIOR_ABIERTA` (en V2 los días anteriores los cierra Yara desde Web; un día anterior sin cerrar jamás puede bloquear que el operador registre el report de hoy).
     - **Si `modo_guardado === 'COMPLETO_CIERRE'`:**
       - Si existe fila `JORNADA_EN_CURSO` para `(id_proyecto, id_equipo, fecha_reporte)`, delegar internamente o ejecutar el `UPDATE` completo de cierre (`hora_inicio`, `hora_termino`, `horas_colacion`, `horas_operadas`, `horas_minimas`, `horas_facturables`, `horas_sobretiempo`, `horas_standby_cliente`, `horas_standby_gsp`, `motivo_standby`, `horometro_inicio`, `horometro_termino`, `id_doc_foto_inicio`, `id_doc_foto_termino`, `id_doc_firma_cliente`, `observacion_trabajo`, `notas_mecanicas_gsp`, `cliente_nombre`, `cliente_rut`, `cliente_cargo`, `contingencia_sin_firma`, `motivo_sin_firma_cliente`, `estado_reporte = contingencia_sin_firma ? 'PENDIENTE_REVISION' : 'FIRMADO_CLIENTE'`, `estado_jornada = 'FINALIZADA'`), actualizando `tequ_equipo.horometro_grua_acumulado` y sincronizando ITS si existe.
       - Si no existe fila previa (el operador llenó todo de una sola vez), hacer el `INSERT` directo completo de una sola pasada (misma lógica de `guardarReportDiario` línea 2017 de `reportDiarioController.js`).

---

## 3. Especificación Exacta del Motor Offline-First V2 (Fase 2)

### 3.1. Mejoras Obligatorias en `ejecucion/pwa/src/offline/dbOfflineV2.js`
1. **Preservación de `Blob` Binarios en `store_drafts` y `store_outbox`:**
   - IndexedDB clona nativamente objetos `Blob` mediante Structured Clone Algorithm.
   - En `saveDraftV2(draft)`: **NO usar `JSON.parse(JSON.stringify(draft.payload))`**, porque eso convierte `Blob` en `{}` vacío. Guardar `payload` y `blobs: { [slotKey]: Blob }` directamente como objetos planos clonables por IndexedDB (desenvolviendo proxies de Vue con `toRaw()`).
2. **Nuevos helpers exportados en `dbOfflineV2.js`:**
   - `getDraftV2(draftKey)` → obtiene 1 borrador exacto por `draft_key`.
   - `findOutboxByActionV2(idProyecto, actionKey, targetDate = '')` → busca si ya existe un registro en `store_outbox` para esa combinación.
   - `replaceOutboxItemV2(existingUuid, newItem)` → reemplaza un ítem que estaba en `PENDIENTE` o `ERROR_REINTENTABLE` tras confirmación explícita del usuario (si el ítem pasó a `SINCRONIZANDO` en el intertanto, lanza error controlado `'ITEM_SINCRONIZANDO_BLOQUEADO'`).

### 3.2. Mejoras Obligatorias en `ejecucion/pwa/src/offline/incrementalOutboxEngine.js`
1. **Soporte de `unit.targetType` en `op.units[]`:**
   Cada unidad binaria en `op.units` tendrá la forma:
   ```js
   {
     key: 'foto_odometro_salida',
     blob: Blob,               // JPEG/PNG comprimido; se pone en null apenas obtiene id_doc
     status: 'PENDING',        // 'PENDING' | 'SYNCED'
     id_doc: null,
     meta: { modulo: 'viajes', tipo_doc: 'FOTO_ODOMETRO', name_doc_orig: 'odo_salida.jpg' },
     fieldPath: 'id_doc_foto_odometro_salida', // soporta rutas anidadas y arrays: 'fotos_entrega.0.url_data'
     transform: 'ID_DOC'       // 'ID_DOC' | 'STORAGE_VIEW_URL' | 'ARCHIVO_VER_URL' | 'SURVEY_GALLERY_ITEM'
   }
   ```
   - `ID_DOC` → inyecta `Number(idDoc)` (usado por `ReportDiarioV2`, `InicioViajeV2`, `TerminoViajeV2`, `CargaCombustibleV2`).
   - `STORAGE_VIEW_URL` → inyecta `'/api/v1/storage/view/' + idDoc`.
   - `ARCHIVO_VER_URL` → inyecta `'/api/archivo/ver/' + idDoc` (usado por `ActaEntregaRetiroV2`, actualizando `actaPlataformaController.js` para aceptar `id_doc` además de `dataUri` Base64).
   - `SURVEY_GALLERY_ITEM` → inyecta `{ base64: '', id_doc: idDoc, url: '/api/v1/storage/view/' + idDoc, nombre: 'foto_' + idDoc + '.jpg' }` dentro del atributo correspondiente de `body_exec.segmentos[sIdx].attributes[aIdx].galeria[gIdx]` antes de enviar el survey a `/survey/`.
2. **Despacho Multi-Paso (`op.steps`) para Surveys (`VisitaTerrenoV2` y `AstV2`):**
   - Si `op.steps` está definido (array de llamadas secuenciales), `incrementalOutboxEngine.js` ejecuta primero el checkpointing de todos los `Blob`s en `op.units`, y luego ejecuta paso por paso `op.steps` guardando `step.completed = true` y `lastResult` (por ejemplo, Paso 1: `POST /survey/` crea `id_survey` si era un AST nuevo offline; Paso 2: `PUT /survey/UpdFechaEjecFin/:id_survey`; Paso 3: `POST /exportar/generar`). Si la red cae entre el Paso 1 y el Paso 2, al volver la señal retoma en el Paso 2 usando el `id_survey` ya persistido, sin duplicar el survey.

### 3.3. Componentes Primitivos Compartidos V2 (`src/components/v2/`)

1. **`HojaLayoutV2.vue`:**
   - **Props:**
     - `title` (`String`, requerido)
     - `subtitle` (`String`, default `''`)
     - `ot` (`Object`, resumen de OT con `code`, `company`, `client`, `plate`, `equipment`)
     - `fechaBadge` (`String`, opcional, ej. `'Hoy 16/12'` para Report Diario)
     - `readonly` (`Boolean`, default `false`)
     - `readonlyMessage` (`String`, default `''`)
     - `isUploadingLocked` (`Boolean`, default `false` — si el registro correspondiente está en `SINCRONIZANDO`, deshabilita inputs y muestra aviso azul `"Subiendo ahora al servidor · No editable durante el envío"`)
     - `hasExistingQueued` (`Boolean`, default `false` — activa modal de confirmación antes de emitir `@submit`)
     - `savingDraft` (`Boolean`), `submitting` (`Boolean`), `submitLabel` (`String`, default `'Guardar registro'`), `hideDraftButton` (`Boolean`, default `false`)
   - **Eventos:** `@back`, `@save-draft`, `@submit`.
   - **Regla de Borrador Explícito:** Si el usuario toca `"Volver a OT"` (`@back`), **NO se guarda borrador automáticamente**. Solo `@save-draft` invoca `saveDraftV2(...)` y muestra toast `"Borrador guardado en este equipo"`.
   - **Modal de Confirmación de Cola:** Cuando `hasExistingQueued === true` y el usuario pulsa el botón primario, abre un diálogo limpio Stitch Light:
     - Título: `"Confirmar actualización en cola"`
     - Texto: `"Este registro está pendiente de envío. ¿Deseas reemplazarlo en la cola con estas correcciones?"`
     - Botones: `"Cancelar"` (`border-[#94A3B8]`) y `"Sí, actualizar en cola"` (`bg-[#161E70] text-white`).

2. **`PhotoSlotV2.vue`:**
   - **Props:** `modelValue` (`Object`: `{ blob: Blob|null, previewUrl: String, id_doc: Number|null }`), `label` (`String`), `required` (`Boolean`), `disabled` (`Boolean`).
   - **Comportamiento:**
     - Botón grande `min-h-[88px]` en fondo `#F8FAFC` con borde punteado `#94A3B8` (o borde verde `#006E2D` cuando ya tiene foto).
     - Intenta primero `abrirCamaraWebRTC({ titulo: label, maxDimension: 1024, quality: 0.72 })`; si el dispositivo/permiso rechaza o el usuario elige archivo, dispara `<input type="file" accept="image/*" capture="environment">`.
     - Convierte inmediatamente a `Blob` con `comprimirImagenABlob(raw, 1024, 0.72)` y emite `{ blob, previewUrl: URL.createObjectURL(blob), id_doc: null }`.

3. **`PinFesInputV2.vue`:**
   - **Props:** `modelValue` (`String`), `label` (`String`, default `'PIN de Firma Electrónica Simple (4 dígitos)'`), `disabled` (`Boolean`).
   - **UI:** Tarjeta blanca con ícono `mdi-shield-key-outline` en `#161E70`, input `type="password"` `inputmode="numeric"` `pattern="[0-9]*"` `maxlength="4"` con `tracking-[0.6em] text-2xl font-mono font-extrabold text-center text-[#0B1C30] bg-[#F4F6FA] border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl h-14`.
   - **Helper exportado:** `export async function hashPinFesV2(pin)` → SHA-256 hex vía `crypto.subtle.digest('SHA-256', ...)` con fallback JS puro si el contexto no tuviera WebCrypto.

4. **`SignaturePadV2.vue`:**
   - **Props:** `modelValue` (`Object`: `{ blob: Blob|null, previewUrl: String, hasStroke: Boolean }`), `label` (`String`), `disabled` (`Boolean`).
   - **UI:** Recuadro blanco `border-2 border-[#94A3B8] rounded-2xl` con línea guía punteada inferior `"Firme aquí con el dedo"`, `<canvas height="150">` (`touch-action: none`), y al levantar el trazo (`pointerup`) genera `canvas.toBlob(blob => ..., 'image/png')` emitiendo `{ blob, previewUrl: canvas.toDataURL('image/png'), hasStroke: true }`. Botón `"Limpiar firma"` arriba a la derecha.

---

## 4. Especificación Exacta de Cada Vista y Hoja V2 (Fases 3 a 8)

### 4.1. `LoginV2.vue` (`/v2/login`) — Fase 3
- **Ruta:** `/v2/login` (y en modo `isPwaV2Mode()`, `/` y `/login` redirigen o montan `LoginV2.vue`).
- **Diseño Stitch Light:**
  - Fondo `#F4F6FA`, centrado vertical móvil `max-w-md mx-auto px-5 py-8`.
  - Cabecera de marca: tarjeta superior o bloque limpio con `src="@/assets/logo-sanpablo.png"` (`h-14 object-contain`), título `"Operación en Terreno"`, subtítulo `"Holding Grúas San Pablo · Bestmaq · Logística del Sur · Royal Rental"`.
  - Píldora de red pasiva arriba (`En línea` verde vs `Sin señal` gris).
  - **Formulario Principal (Tarjeta `#FFFFFF` `border-[#CBD5E1]` `rounded-2xl` `p-5`):**
    1. Campo `"Correo o RUT"` (`v-model="username"`, `min-h-[52px]`, autocompletado y normalización de RUT idéntica a `Login.vue` líneas 305–354).
    2. Campo `"Contraseña"` (`v-model="password"`, toggle mostrar/ocultar ojo `mdi-eye-outline`, oculto automáticamente si `esLoginBypass` es `true` para `sgajardoc@gmail.com` o `MauricioOCavieresR@gmail.com` en ambiente DEV).
    3. Botón primario `"Ingresar"` (`w-full min-h-[56px] rounded-2xl bg-[#161E70] text-white font-extrabold text-base`).
    4. Separador `"o ingresa con tu cuenta corporativa"` y contenedor `ref="googleBtnRef"` para Google Identity Services (`GOOGLE_CLIENT_ID = '961053663096-s2a3uhics25fg1h0b20ocmqlqi3tvvdu.apps.googleusercontent.com'`). Si está sin señal, oculta el botón Google con nota `"Ingreso Google requiere internet"`.
  - **Contratos de Autenticación Exactos (100% compatibles con `Login.vue`):**
    1. Si `!navigator.onLine` y ya existe `localStorage.getItem('perfil')` con `auth: true` y `userDetail.id_user`: entra directo a `/v2/servicios`.
    2. Si `esLoginBypass` (en DEV): obtiene usuario desde `/servicio/leanglobal/obtenerUsuarios` por email (o fallback `id_user = 55` para `sgajardoc@gmail.com` / `id_user = 1` para `MauricioOCavieresR@gmail.com`), puebla `userDetailStore.userDetail` y `localStorage.setItem('perfil', ...)`.
    3. Login normal: `POST /auth/login-email` `{ email: resolvedEmail, password }` → guarda `localStorage.setItem('token', token)` → `POST /auth/users/email` `{ email }` → guarda `userDetailStore.userDetail` + `localStorage.setItem('perfil', ...)`.
    4. Login Google: `POST /auth/login-google` `{ token: credential }` (fallback `POST /auth/google/login` `{ id_token: credential }`) → misma hidratación de sesión.
    5. Post-login (no bloqueante, máx 4 seg): llama `await fetchServiciosVentanaV2()` para dejar precalentado `store_catalogos` en IndexedDB y navega con `router.replace('/v2/servicios')`.

---

### 4.2. `DetalleOtV2.vue` (`/v2/ot/:id`) — Grilla Exacta de Acciones Desacopladas
Actualizar `DetalleOtV2.vue` para reemplazar las etiquetas provisorias (`Salida de Base`, `Llegada a Base`, `Checklists y Seguridad`) y todo `router.push` hacia V1 por las **rutas V2 definitivas**:

#### Acciones Base (Siempre visibles en toda OT de cualquiera de las 4 empresas):
1. **`Inicio de Viaje`** (`action_key: 'inicio_viaje'`)
   - Ícono: `mdi-truck-fast-outline`
   - Ruta: `/v2/ot/:id/viaje/inicio`
   - Candado: **Ninguno** (`locked: false`). Si ya hubo un inicio hoy, muestra chip informativo suave `"Último: HH:MM"` pero permite registrar un nuevo tramo (ej. inicio de retorno).
2. **`Término de Viaje`** (`action_key: 'termino_viaje'`)
   - Ícono: `mdi-map-marker-check-outline`
   - Ruta: `/v2/ot/:id/viaje/termino`
   - Candado: **Ninguno** (`locked: false`). Jamás exige haber hecho `Inicio de Viaje` antes.
3. **`Carga de Combustible`** (`action_key: 'combustible'`)
   - Ícono: `mdi-gas-pump-outline`
   - Ruta: `/v2/ot/:id/combustible`
   - Candado: **Ninguno** (`locked: false` — **SIEMPRE disponible**; muestra contador `"N cargas"` si `cargas_combustible_count > 0`).
4. **`Report Diario`** (`action_key: 'report'`)
   - Ícono: `mdi-file-document-edit-outline`
   - Ruta: `/v2/ot/:id/report?fecha=YYYY-MM-DD`
   - Candado: **Únicamente** `locked: true` (o apertura en modo vista solo lectura) si `reports_ventana[selectedFecha].estado === 'CERRADO_WEB'`, mostrando chip azul `[candado] Cerrado desde Web`. Si está `EN_CURSO` (guardado al inicio de la jornada), muestra chip ámbar `"Jornada iniciada · Completar"`. Si está `ENVIADO_APP`, muestra chip verde `"Enviado"`.
5. **`AST — Análisis Seguro de Trabajo`** (`action_key: 'ast'`)
   - Ícono: `mdi-shield-check-outline`
   - Ruta: `/v2/ot/:id/ast`
   - Candado: **Ninguno** (`locked: false`). Muestra `"Enviado hoy"` si `ot.ast_hoy?.completado`.
6. **`Plan de Izaje & Rigging`** (`action_key: 'plan_izaje'`)
   - Ícono: `mdi-Axis-arrow` / `mdi-compass-rose` (`mdi-ruler-square`)
   - Ruta: `/v2/ot/:id/plan-izaje`
   - Candado: **Ninguno** (`locked: false`). Muestra `"Firmado FES"` si `ot.plan_izaje_resumen?.firmado`.

#### Acciones Condicionales (SOLO aparecen si Operaciones las pre-asignó a la OT):
7. **`Visita a Terreno`** (`action_key: 'visita_terreno'`, visible solo si `ot.tiene_visita_terreno === true`)
   - Ícono: `mdi-clipboard-text-search-outline`
   - Ruta: `/v2/ot/:id/visita-terreno`
   - Candado: `locked: true` cuando `ot.visita_cerrada === true` (o cuando ya fue enviada a `store_outbox` en el dispositivo), con chip `[candado] Cerrada` — **no se puede volver a abrir para editar**.
8. **`Acta de Entrega`** (`action_key: 'acta_entrega'`, visible solo si `ot.tiene_acta_entrega === true`)
   - Ícono: `mdi-handshake-outline`
   - Ruta: `/v2/ot/:id/acta/entrega`
   - Candado: `locked: true` cuando `ot.acta_entrega_cerrada === true` (o ya encolada en Outbox), con chip `[candado] Cerrada`.
9. **`Acta de Retiro`** (`action_key: 'acta_retiro'`, visible solo si `ot.tiene_acta_retiro === true`)
   - Ícono: `mdi-truck-check-outline`
   - Ruta: `/v2/ot/:id/acta/retiro`
   - Candado: `locked: true` cuando `ot.acta_retiro_cerrada === true` (o ya encolada en Outbox), con chip `[candado] Cerrada`.

> **Bloqueo Universal durante Subida:** Si para cualquier `action_key` existe un ítem en `syncStore.outboxItems` con `estado_sync === 'SINCRONIZANDO'`, el botón muestra chip azul `"Subiendo..."` y al tocarlo muestra toast `"Este registro se está subiendo ahora mismo y no se puede tocar."`

---

### 4.3. Hoja 1: `InicioViajeV2.vue` (`/v2/ot/:id/viaje/inicio`) — Fase 4
- **Draft Key:** `buildDraftKey(idProyecto, 'inicio_viaje', todayYmd)`
- **Campos Exactos del Formulario (Stitch Light):**
  1. **Selector de Sentido del Viaje (2 tarjetas grandes `min-h-[60px]`):**
     - Opción A (`tipo_trayecto = 'IDA'`): `"Salida desde Patio GSP hacia Cliente"` (Muestra destino: `ot.faena`).
     - Opción B (`tipo_trayecto = 'RETORNO'`): `"Retorno desde Cliente hacia Patio GSP"` (Muestra origen: `ot.faena` → Base GSP).
  2. **Odómetro de Salida (KM) \*:** `<input type="number" inputmode="decimal">` + nota de referencia suave `"Última lectura registrada: X km"` (jamás prellenado ni bloqueante si difiere) + `PhotoSlotV2` `"Foto Odómetro Salida *"`.
  3. **Horómetro Camión / Chasis (HRS) \*:** `<input type="number" step="0.1" inputmode="decimal">` + `PhotoSlotV2` `"Foto Horómetro Salida *"`.
  4. **Nivel de Combustible de Salida (%)** *(visible cuando `tipo_trayecto === 'IDA'`)*: chips rápidos `25%`, `50%`, `75%`, `100%`.
  5. **Firma Electrónica Simple (FES) \*:** `PinFesInputV2` (4 dígitos).
- **Validación para `"Iniciar viaje"` (`@submit`):**
  - `tipo_trayecto` en `['IDA', 'RETORNO']`, `odometro > 0`, `foto_odometro.blob` presente, `horometro >= 0` (no vacío), `foto_horometro.blob` presente, `pin.length === 4`.
- **Encolado Offline-First (`enqueueOutboxV2`):**
  - Captura GPS con timeout máximo `3500ms` (si falla o está en modo avión, `latitud: null, longitud: null`).
  - Hashea PIN con `hashPinFesV2(pin)`.
  - `url: '/viajes/pwa-v2/inicio'`, `method: 'POST'`.
  - `units`:
    - `{ fieldPath: 'id_doc_foto_odometro_salida', blob: fotoOdo.blob, transform: 'ID_DOC', meta: { modulo: 'viajes', tipo_doc: 'FOTO_ODOMETRO', name_doc_orig: 'odo_inicio.jpg' } }`
    - `{ fieldPath: 'id_doc_foto_horometro_salida', blob: fotoHoro.blob, transform: 'ID_DOC', meta: { modulo: 'viajes', tipo_doc: 'FOTO_HOROMETRO', name_doc_orig: 'horo_inicio.jpg' } }`
  - Elimina borrador `deleteDraftV2(draftKey)`, dispara `syncStore.triggerSync()` en segundo plano (sin `await` bloqueante si no hay red) y vuelve a `/v2/ot/:id` con aviso `"Inicio de viaje guardado en el equipo."`.

---

### 4.4. Hoja 2: `TerminoViajeV2.vue` (`/v2/ot/:id/viaje/termino`) — Fase 4
- **Draft Key:** `buildDraftKey(idProyecto, 'termino_viaje', todayYmd)`
- **Cero dependencia de `InicioViajeV2`:** Abre siempre limpia y funcional aunque nunca se haya registrado inicio. Si en IndexedDB o en `ot.viaje_estado.ultimo_inicio` figura un inicio reciente `IDA`, preselecciona por comodidad `destino_llegada = 'FAENA_CLIENTE'`, pero el operador puede cambiarlo con 1 toque.
- **Campos Exactos del Formulario:**
  1. **Destino de Llegada (2 tarjetas grandes `min-h-[60px]`):**
     - `'FAENA_CLIENTE'`: `"Llegada a Faena del Cliente"` (`ot.faena`)
     - `'PATIO_GSP'`: `"Llegada a Patio / Base GSP"`
  2. **Odómetro de Término (KM) \*:** numérico + `PhotoSlotV2` `"Foto Odómetro Llegada *"`.
  3. **Horómetro Camión / Chasis (HRS) \*:** decimal + `PhotoSlotV2` `"Foto Horómetro Llegada *"`.
  4. **Nivel de Combustible al Retornar (%)** *(solo si `destino_llegada === 'PATIO_GSP'`)*: chips `25%`, `50%`, `75%`, `100%`.
  5. **Observación de Llegada (opcional):** `<textarea rows="2">`.
  6. **Firma Electrónica Simple (FES) \*:** `PinFesInputV2` (4 dígitos).
- **Encolado Offline-First:**
  - `url: '/viajes/pwa-v2/termino'`, `method: 'POST'`, `units` para `id_doc_foto_odometro_llegada` y `id_doc_foto_horometro_llegada` (`transform: 'ID_DOC'`).

---

### 4.5. Hoja 3: `CargaCombustibleV2.vue` (`/v2/ot/:id/combustible`) — Fase 4
- **Draft Key:** `buildDraftKey(idProyecto, 'combustible', todayYmd)`
- **Siempre disponible:** Permite registrar 1 o N cargas en el mismo día (cada envío genera un nuevo `client_uuid` independiente en `store_outbox`).
- **Campos Exactos del Formulario:**
  1. **Estanque Abastecido \* (chips/tarjetas seleccionables):**
     - `ESTANQUE_CHASIS` → `"Chasis / Camión"`
     - `SUPERESTRUCTURA_GRUA` → `"Superestructura Grúa"`
     - `AUXILIAR_RESERVA` → `"Auxiliar / Reserva"`
  2. **Litros Cargados \*:** `<input type="number" step="0.1" inputmode="decimal">` (`> 0`).
  3. **Monto Total (CLP) \*:** `<input type="number" inputmode="numeric">` (`>= 0`, permite `0` si es surtidor interno de patio con observación).
  4. **N° Voucher / Guía / Autorización Copec (opcional):** texto corto.
  5. **Odómetro actual (KM) y Horómetro actual (HRS):** 2 columnas numéricas (al menos uno requerido).
  6. **Foto Voucher / Surtidor \*:** `PhotoSlotV2` obligatorio.
  7. **Foto Tablero (opcional):** `PhotoSlotV2` opcional.
  8. **Observación (opcional):** texto corto.
- **Encolado Offline-First:**
  - `url: '/viajes/pwa-v2/combustible'`, `method: 'POST'`.
  - `units`: `id_doc_foto_voucher` (obligatorio) e `id_doc_foto_tablero` (si se tomó), ambos con `modulo: 'viajes'`, `tipo_doc: 'COMPROBANTE_COMBUSTIBLE'` y `transform: 'ID_DOC'`.

---

### 4.6. Hoja 4: `ReportDiarioV2.vue` (`/v2/ot/:id/report?fecha=YYYY-MM-DD`) — Fase 5
- **Regla Fundamental del Usuario:** **NO separar en dos opciones.** Es un **único formulario continuo de escritura** en una sola pantalla clara con 3 secciones apiladas verticalmente:
  - **Sección A — Inicio de Jornada:**
    - `Hora Inicio Faena` (`HH:MM`, selector limpio de 2 cajas numéricas `00..23` : `00..59`, default `08:00`).
    - `Horómetro Superestructura Inicial (HRS)` (`inputmode="decimal"`, **jamás prellenado** según REQ-1108; muestra debajo solo texto guía `"Último registrado: X hrs"`).
    - `Foto Horómetro Inicial` (`PhotoSlotV2`).
  - **Sección B — Término de Jornada y Horas:**
    - `Hora Término Faena` (`HH:MM`, vacío por defecto hasta que el operador quiera llenar el término; botón rápido `"Usar hora actual"`).
    - `Colación (minutos)`: chips rápidos `0 min`, `30 min`, `60 min` (default `60`).
    - `Horómetro Superestructura Término (HRS)` (`inputmode="decimal"`, jamás prellenado; muestra alerta visual si `< horometro_inicio` o si el delta supera `20 hrs`).
    - `Foto Horómetro Término` (`PhotoSlotV2`).
    - Acordeón colapsable `"Trabajo Realizado y Observaciones"` (abierto si tiene datos):
      - `Trabajo Realizado / Observaciones` (`observacion_trabajo`)
      - `Notas Mecánicas Internas GSP` (`notas_mecanicas_gsp`)
      - *(Acuerdo 22/12/2026: `Horas Standby Cliente`, `Horas Standby GSP` y `Motivo Standby` permanecen ocultos temporalmente en la UI con `v-if="false"`, preservando intacta su lógica, `payload` y columnas en BD hasta confirmación de Jorge Ponce).*
    - **Resumen Calculado en Vivo** (misma fórmula exacta de `ReportDiarioIzaje.vue` líneas 1310–1346): `Horas Efectivas`, `Mínimo Contractual`, `Facturables`, `Sobretiempo`.
  - **Sección C — Recepción del Mandante (Al cerrar el día):**
    - Toggle limpio: `"Cliente ausente en faena (Contingencia sin firma)"`.
    - Si **NO** es contingencia:
      - `Nombre Supervisor Mandante *` (mín. 3 caracteres)
      - `RUT Mandante *` (mín. 8 caracteres, formateador RUT chileno)
      - `Cargo en Obra` (default `'Supervisor en Obra'`)
      - `SignaturePadV2` `"Firma Manuscrita del Mandante *"`
    - Si **SÍ** es contingencia:
      - `Motivo de cierre sin firma *` (mín. 5 caracteres).

- **Comportamiento Inteligente del Botón Primario (Un Solo Formulario, Dos Momentos Naturales):**
  1. **Si el operador llenó solo la Sección A (Inicio)** y dejó `horometro_termino` / firma vacíos (porque es la mañana):
     - El botón primario dice: **`"Guardar avance de inicio"`**.
     - Al pulsarlo:
       - Guarda una copia local persistente en `store_catalogos` (`v2_report_jornada_${idProyecto}_${fecha}`) incluyendo el `Blob` de la foto inicial para que al abrir el mismo formulario en la tarde (con o sin internet) los datos de inicio ya estén ahí listos para completar la Sección B y C.
       - Además encola en `store_outbox` una operación `POST /reports/pwa-v2/guardar-unificado` con `modo_guardado: 'PARCIAL_INICIO'`. Si tiene señal, el servidor queda enterado al instante de que inició jornada; si no tiene señal, queda en el dispositivo sin dar ningún error y el operador puede abrir el formulario en la tarde y completarlo igual.
  2. **Si el operador completó Inicio + Término + Firma Mandante (o Contingencia)** —ya sea completando en la tarde lo que inició en la mañana, o haciendo todo de una sola vez al final del día—:
     - El botón primario dice: **`"Guardar y cerrar Report Diario"`**.
     - Al pulsarlo:
       - Valida Sección A + Sección B + Sección C (si `horometro_termino < horometro_inicio`, muestra aviso en rojo impidiendo error de tipeo; si el incremento es anómalo `> 20 hrs`, pide confirmación).
       - Si había un envío `PARCIAL_INICIO` aún sin subir en `store_outbox` para ese `(idProyecto, fecha)`, lo fusiona/reemplaza automáticamente por el envío completo `modo_guardado: 'COMPLETO_CIERRE'` hacia `POST /reports/pwa-v2/guardar-unificado` con las 3 unidades binarias (`id_doc_foto_inicio`, `id_doc_foto_termino`, `id_doc_firma_cliente`).
  3. **Modo Solo Lectura cuando `CERRADO_WEB`:**
     - Si `ot.reports_ventana[fecha]?.estado === 'CERRADO_WEB'`, `ReportDiarioV2.vue` abre con banner azul superior `[candado] Report cerrado desde Web por Control de Gestión`, todos los campos en `readonly` y sin botones de edición.

---

### 4.7. Motor `SurveyRendererV2.vue` + Hojas `VisitaTerrenoV2.vue` y `AstV2.vue` — Fase 6

#### A) `SurveyRendererV2.vue`
Renderizador limpio en **formato Stitch Light** para plantillas dinámicas definidas en PostgreSQL (`tsrv_templates` / `tsrv_survey.body_exec`). Soporta **todos** los tipos reales verificados en `Template 80` (`Visita a Terreno`) y `Template 77` (`AST Simple`), más los tipos base de `Inspeccion.vue`:

| `attr.type` en BD | Renderizado Exacto en Stitch Light (`SurveyRendererV2.vue`) | Regla de Validación (`nullable === false`) |
| :--- | :--- | :--- |
| `textField` con `roles: ['SYSTEM']` | Bloque informativo gris claro `bg-[#F4F6FA] border border-[#CBD5E1] rounded-xl p-3` (solo lectura, muestra `attr.default` pre-sembrado por Operaciones). | No bloquea al operador (es dato de sistema). |
| `textField` editable | Input Stitch `bg-white border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl min-h-[48px] px-3.5` ligado a `attr.default`. | `String(attr.default \|\| '').trim() !== ''` |
| `number` | Input numérico entero (`inputmode="numeric"`) ligado a `attr.default`. | `attr.default !== '' && attr.default !== null && !isNaN(Number(attr.default))` |
| `decimal` | Input decimal (`inputmode="decimal"`, respeta `attr.cantiDec \|\| 2`) ligado a `attr.default`. | Igual que `number`. |
| `datePicker` | `<input type="date">` Stitch ligado a `attr.default` (default hoy `YYYY-MM-DD` si viene vacío en AST). | `Boolean(attr.default)` |
| `dateHourPicker` | `<input type="datetime-local">` Stitch ligado a `attr.default`. | `Boolean(attr.default) && attr.default !== 'sysdatehhmm'` |
| `textArea` | `<textarea rows="3">` Stitch ligado a `attr.default`. | `String(attr.default \|\| '').trim() !== ''` |
| `labelLine`, `labelLineH1..H5`, `newLine` | Subtítulo de sección en `#161E70` (`font-extrabold text-xs uppercase tracking-wide`) o divisor `<hr class="border-[#E2E8F0]">`. | Informativo (`true`). |
| `comboBox` | Selector de opciones grandes o `<select>` nativo estilizado Stitch ligado a `attr.values.selected` (sincronizando `attr.default = val`), leyendo `attr.values.options` (`value \|\| id`, `label`). | `Boolean(attr.values?.selected)` |
| `checkList` | Lista de filas `attr.checkBoby[]` con botones segmentados para `item.options` (`SI` verde, `NO` rojo, `NA` gris) + campo observación si `item.obs !== undefined`. | Todos los ítems con `nullable !== true` tienen `item.default !== ''`. |
| `photoCheck` | Tarjeta Stitch con pregunta `attr.label`, botones grandes para `attr.options` (`SI` / `NO`), campo opcional `"Observación"` (`attr.obs`) y botón `"+ Foto evidencia"` que guarda `Blob`s en un mapa reactivo `mediaBlobs` indexado por `segIdx_attrIdx_fotoIdx`. | `String(attr.default \|\| '').trim() !== ''` |
| `photoCapture` | Grilla de hasta `attr.maxFotos \|\| 3` fotos usando `PhotoSlotV2` + campo `attr.obs`. | Si `nullable === false`: al menos `attr.obligatorioFotos \|\| 1` foto. |
| `geoLocation` | Tarjeta con botón `"Capturar ubicación GPS actual"` (`navigator.geolocation.getCurrentPosition`, timeout 5s) mostrando latitud/longitud tabulares; si ya venía pre-sembrada de Operaciones permite actualizarla. | Si `nullable === false`: `lat` y `lng` presentes. |
| `signature` | `SignaturePadV2` guardando el `Blob` PNG para subirlo o incrustar DataURL compacto (`max 600px`) en `attr.default`. | Si `nullable === false`: trazo realizado. |

- **Navegación por Segmentos:** Acordeones limpios Stitch con contador `completados / obligatorios` por segmento (verde `#DCFCE7` cuando el segmento está completo, ámbar `#FEF3C7` cuando faltan obligatorios). Al pulsar enviar con campos faltantes, abre automáticamente el primer segmento incompleto y hace scroll al campo faltante.

#### B) `VisitaTerrenoV2.vue` (`/v2/ot/:id/visita-terreno`)
- **Precondición:** Solo accesible si `ot.tiene_visita_terreno === true` (`ot.id_survey_visita`). Si `ot.visita_cerrada === true` (o ya fue encolada para cierre), redirige a `/v2/ot/:id` con aviso `"La Visita a Terreno ya fue enviada y está cerrada."`.
- **Hidratación Offline-First:**
  1. Intenta leer borrador `buildDraftKey(idProyecto, 'visita_terreno', String(ot.id_survey_visita))`.
  2. Si no hay borrador, consulta `GET /servicio/leanglobal/procesosSurveyDetail?id_survey=${ot.id_survey_visita}` (y guarda copia en `store_catalogos` bajo `v2_survey_detail_${id_survey_visita}`). Si está sin señal, cae a `store_catalogos` o a `templates_seed.visita_80` pre-sembrado con los datos de `ot`.
- **Envío y Cierre Inmutable:**
  - Al pulsar `"Enviar y cerrar Visita a Terreno"`, pide confirmación `"Una vez enviada, la Visita a Terreno quedará cerrada y no podrá volver a editarse. ¿Confirmar envío?"`.
  - Encola en `store_outbox` con `units` (todas las fotos `Blob` capturadas en `photoCheck` / `photoCapture` con `transform: 'SURVEY_GALLERY_ITEM'`) y `steps`:
    1. `PUT /survey/UpdFechaEjecFin/${id_survey_visita}` (`FormData` con `estado_srv = 'VERIFICACION'`, `body_exec`, `fecha_real_ini`, `fecha_ejec_fin`, `latitud`, `longitud`).
    2. `POST /exportar/generar` (`FormData` con `idInspeccion = id_survey_visita`, `tenant_code = 'gsp'`, `modulo = 'inspecciones'`, `id_user`).
  - Marca localmente `ot.visita_cerrada = true` en `store_catalogos` para que el candado `Cerrada` sea instantáneo incluso estando offline.

#### C) `AstV2.vue` (`/v2/ot/:id/ast`)
- **Hidratación Offline-First:**
  - Carga la semilla de `id_template = 77` (`TMPL-GSP-AST-SIMPLE`) desde `store_catalogos` (`v2_templates_seed.ast_77`, o `GET /servicio/leanglobal/obtenerTemplates?id_template=77` si online).
  - Pre-siembra automáticamente el Segmento 1 con los datos reales de la OT:
    - `Código del Proyecto / N° OT` = `ot.codi_proyecto`
    - `Fecha de Evaluación` = `todayYmd`
    - `Nombre de Faena / Obra` = `ot.faena`
    - `Patente del Equipo / Grúa` = `ot.plate`
    - `Nombre del Operador` = `ot.operatorName`
- **Envío Offline-First:**
  - Encola en `store_outbox` con `units` (`SURVEY_GALLERY_ITEM`) y `steps`:
    1. `POST /survey/` creando el survey `id_template: 77`, `id_proyecto: ot.id_proyecto`, `id_user: uid`, `estado_srv: 'VERIFICACION'`, `body_exec`.
    2. `POST /exportar/generar` con el `id_survey` retornado por el Paso 1.

---

### 4.8. Hoja 7: `PlanIzajeV2.vue` (`/v2/ot/:id/plan-izaje`) — Fase 7
- **Diseño Stitch Light:**
  - Hidrata desde `GET /operaciones/plan-izaje/proyecto/${idProyecto}` (cacheado en `store_catalogos` bajo `v2_plan_izaje_${idProyecto}`). Si está offline, usa caché o precarga desde `ot`.
  - **Tarjeta 1 — Geometría de Maniobra:**
    - `Elemento / Carga a Izar *` (`elemento_izar`)
    - 3 columnas: `Radio Máx R (m)` (`radio_max_m`), `Largo Pluma L (m)` (`largo_pluma_m`), `Ángulo (°)` (`angulo_deg`), más `Viento (km/h)` opcional.
  - **Tarjeta 2 — Memoria de Cálculo Reactiva (kg):**
    - `1. Peso Neto Carga (kg)`, `2. Peso Gancho / Pasteca (kg)`, `3. Peso Yugo / Separador (kg)`, `4. Eslingas / Grilletes (kg)`.
    - `Capacidad Bruta según Tabla (kg) *`.
    - **Indicador de Seguridad en Vivo (Límite Mandatorio 85.0%):**
      - Calcula `pesoBrutoTotal = neto + gancho + yugo + aparejos` y `utilizacion = (pesoBrutoTotal / capacidadTabla) * 100`.
      - Barra de progreso Stitch: Verde (`<= 75%`), Ámbar (`75.1% .. 85.0%`), Rojo bloqueado (`> 85.0%` con mensaje `"MANIOBRA BLOQUEADA POR SEGURIDAD: Supera el 85% permitido"`).
  - **Tarjeta 3 — Cuadrilla Responsable y Firma FES:**
    - `Operador` (precargado con `ot.operatorName`), `Rigger Calificado`, `Supervisor / Jefe Maniobra`.
    - `PinFesInputV2` (4 dígitos).
  - Si ya existe `url_pdf` y hay red, muestra botón secundario `"Ver PDF Plan de Izaje Oficial (A4)"`.
  - **Envío Offline-First:** `enqueueOutboxV2` hacia `POST /operaciones/plan-izaje/guardar` con el payload exacto de `planIzajeRoutes.js` líneas 128–146.

---

### 4.9. Hoja 8: `ActaEntregaRetiroV2.vue` (`/v2/ot/:id/acta/:modo`) — Fase 7
- **Parámetro `:modo`:** `'entrega'` (`ENTREGA`) o `'retiro'` (`RETIRO`).
- **Precondición Estricta:**
  - Si `modo === 'entrega'` y (`!ot.tiene_acta_entrega` o `ot.acta_entrega_cerrada`): bloquea edición y redirige a `/v2/ot/:id`.
  - Si `modo === 'retiro'` y (`!ot.tiene_acta_retiro` o `ot.acta_retiro_cerrada`): bloquea edición y redirige a `/v2/ot/:id`.
  - **Cero candado con Viaje de Traslado:** No exige haber completado un viaje antes.
- **Campos Exactos en Stitch Light (conservando el 100% del contrato de `actaPlataformaController.js`):**
  1. **Cabecera Oficial OT (Solo lectura + N° Contrato editable):**
     - Cliente / Arrendatario, RUT, Obra / Dirección, Equipo / Patente.
     - `N° Contrato *` (`numero_contrato`, precargado desde `ot.numero_contrato` o `actaPrevia.numero_contrato`; solo lectura en `RETIRO`).
  2. **Lecturas del Equipo:**
     - En `ENTREGA`: `Horómetro Entrada (HOROM. IN) *` + selector `Petróleo / Batería IN (%) *` (`100% (Lleno)` .. `5%`).
     - En `RETIRO`: muestra `HOROM. IN` de referencia + `Horómetro Retiro (HOROM. OUT) *` + selector `Petróleo / Batería OUT (%) *`.
  3. **Checklist Oficial de 19 Ítems (`CATALOGO_19_ITEMS_BSM` idéntico a `Surveys.vue` líneas 2344–2364):**
     - Botón rápido arriba `"Marcar todos SI"` + botones `SI` / `NO` / `NA` por fila (en `RETIRO` muestra al lado `(Entrega: SI)` para comparar).
  4. **Evidencia Fotográfica 360° (6 fotos base obligatorias + botón `"+ Foto adicional"`):**
     - `1. Vista Frontal`, `2. Vista Posterior`, `3. Lateral Izquierdo`, `4. Lateral Derecho`, `5. Mandos / Canastillo`, `6. Horómetro / Placa`.
     - Cada slot usa `PhotoSlotV2` almacenando `Blob` en IndexedDB (`GSP_OFFLINE_DB_V2`), jamás en `localStorage`.
  5. **Observaciones de Obra:** `<textarea rows="2">`.
  6. **Conformidad del Cliente en Obra \*:**
     - `Nombre Completo *`, `RUT *`, `Cargo en Obra *` + `SignaturePadV2` (firma manual del cliente).
  7. **Firma FES Operador/Chofer \*:** `PinFesInputV2` (4 dígitos).
- **Ajuste Aditivo Mínimo en `actaPlataformaController.js` (para evitar mandar 8 fotos en Base64 por JSON):**
  - En `guardarEntrega` (línea 127) y `guardarRetiro` (línea 299), además de aceptar `f.data` (Base64 legacy V1), aceptar `f.id_doc` (ya subido 1 a 1 por `incrementalOutboxEngine.js` a `/api/v1/storage/upload` con checkpointing!): si viene `f.id_doc`, hidratar `url_data` con `await obtenerDataUriDesdeDoc(f.id_doc)` (función que **ya existe** en `actaPlataformaController.js` línea 24) para generar el PDF oficial sin volver a escribir el archivo en disco. Hacer exactamente lo mismo si viene `id_doc_firma_entrega` / `id_doc_firma_retiro`.
  - Así el envío de un Acta con 6–10 fotos tiene **checkpointing foto por foto** real ante cortes de señal 3G y mantiene V1 100% intacto.
- **Cierre Inmutable:** Al confirmar envío, marca `ot.acta_entrega_cerrada = true` (o `ot.acta_retiro_cerrada = true`) en `store_catalogos` y regresa a `/v2/ot/:id`.

---

### 4.10. Rutas Completas en `ejecucion/pwa/src/router/index.js` — Fase 8
En modo `isPwaV2Mode()`:
- `/` y `/login` → redirigen a `/v2/login` (si no autenticado) o `/v2/servicios` (si autenticado).
- Guardia V2 estricta en `router.beforeEach`: si `isPwaV2Mode() === true` y alguna navegación intenta ir a `/surveys`, `/reportDiario`, `/viaje/:token` o `/inspeccion`, redirigir automáticamente a `/v2/servicios` para garantizar que **ningún enlace o botón lleve jamás a la app antigua**.
- Tabla completa de rutas V2:
  - `/v2/login` → `LoginV2.vue` (`meta: { requireAuth: false, hideChromeV2: true }`)
  - `/v2/servicios` → `MisServiciosV2.vue` (`meta: { requireAuth: true }`)
  - `/v2/pendientes` → `PendientesV2.vue` (`meta: { requireAuth: true }`)
  - `/v2/ot/:id` → `DetalleOtV2.vue` (`meta: { requireAuth: true, hideBottomNavV2: true }`)
  - `/v2/ot/:id/viaje/inicio` → `InicioViajeV2.vue` (`meta: { requireAuth: true, hideBottomNavV2: true }`)
  - `/v2/ot/:id/viaje/termino` → `TerminoViajeV2.vue` (`meta: { requireAuth: true, hideBottomNavV2: true }`)
  - `/v2/ot/:id/combustible` → `CargaCombustibleV2.vue` (`meta: { requireAuth: true, hideBottomNavV2: true }`)
  - `/v2/ot/:id/report` → `ReportDiarioV2.vue` (`meta: { requireAuth: true, hideBottomNavV2: true }`)
  - `/v2/ot/:id/ast` → `AstV2.vue` (`meta: { requireAuth: true, hideBottomNavV2: true }`)
  - `/v2/ot/:id/plan-izaje` → `PlanIzajeV2.vue` (`meta: { requireAuth: true, hideBottomNavV2: true }`)
  - `/v2/ot/:id/visita-terreno` → `VisitaTerrenoV2.vue` (`meta: { requireAuth: true, hideBottomNavV2: true }`)
  - `/v2/ot/:id/acta/:modo` → `ActaEntregaRetiroV2.vue` (`meta: { requireAuth: true, hideBottomNavV2: true }`)

---

## 5. Secuencia de Ejecución Paso a Paso para Agentes Livianos

Cada paquete está diseñado con fronteras limpias de archivos para poder delegarse secuencialmente o en paralelo a agentes livianos (`flash` / `inherit`) sin colisiones de edición:

### Paquete 1 — Backend DEV Aditivo & Datos Testigo Pre-Asignados (Requiere SSH DEV al finalizar)
- **Archivos exclusivos:**
  - `ejecucion/backend_remoto/src/models/viajeModel.js`
  - `ejecucion/backend_remoto/src/controllers/viajeController.js`
  - `ejecucion/backend_remoto/src/routes/viajeRoutes.js`
  - `ejecucion/backend_remoto/src/controllers/reportDiarioController.js`
  - `ejecucion/backend_remoto/src/routes/reportDiarioRoutes.js`
  - `ejecucion/backend_remoto/src/controllers/actaPlataformaController.js`
- **Tareas:**
  1. Implementar `getServiciosVentanaPwaV2` enriquecido (Sección 2.1) + `guardarReportUnificadoPwaV2` (Sección 2.3).
  2. Implementar `/api/viajes/pwa-v2/inicio`, `/termino`, `/combustible` y `/proyecto/:id_proyecto` (Sección 2.2).
  3. Soportar `id_doc` pre-subido en `actaPlataformaController.js` (`guardarEntrega` y `guardarRetiro`) manteniendo soporte Base64 V1.
  4. Preparar datos testigo auditables en `sch_leangsp` para las 4 OTs V2 del usuario `id_user = 55` (`292`, `293`, `294`, `295`):
     - Asignar 1 `Visita a Terreno` (`tsrv_survey`, `id_template = 80`, `estado_srv = 'PLANIFICADO'`) a la OT `295` (`V2-GSP-2612-00169`).
     - Marcar pre-asignación de `Acta de Entrega` (`operaciones_v1.requiere_acta_entrega = true`) en la OT `294` (`V2-RYL-2612-00011`), dejando las OTs `292` y `293` sin acta para verificar la visibilidad condicional real.
  5. Subir los 6 archivos a `/home/nodeadmin/proyectos/lean-services-gsp/src/`, reiniciar `pm2 restart 10` y verificar `HTTP 200` en cada endpoint con script Node/HTTP.

### Paquete 2 — Motor Offline-First V2 + Primitivos UI Stitch Light
- **Archivos exclusivos:**
  - `ejecucion/pwa/src/offline/dbOfflineV2.js`
  - `ejecucion/pwa/src/offline/incrementalOutboxEngine.js`
  - `ejecucion/pwa/src/store/syncV2.js`
  - `ejecucion/pwa/src/components/v2/HojaLayoutV2.vue`
  - `ejecucion/pwa/src/components/v2/PhotoSlotV2.vue`
  - `ejecucion/pwa/src/components/v2/PinFesInputV2.vue`
  - `ejecucion/pwa/src/components/v2/SignaturePadV2.vue`
- **Criterio de salida:** Preservación real de `Blob` en IndexedDB, checkpointing con `ID_DOC` / `ARCHIVO_VER_URL` / `SURVEY_GALLERY_ITEM`, despacho multi-step `op.steps` y modal de confirmación al actualizar un ítem en cola.

### Paquete 3 — `LoginV2.vue` y Header V2 con Cierre de Sesión
- **Archivos exclusivos:**
  - `ejecucion/pwa/src/views/v2/LoginV2.vue`
  - `ejecucion/pwa/src/components/v2/AppHeaderV2.vue`
- **Criterio de salida:** Login Stitch Light con `logo-sanpablo.png`, RUT/Email + Password, bypass DEV, Google GIS, entrada directa offline si hay sesión previa y cero modo oscuro.

### Paquete 4 — Hojas Desacopladas de Viaje y Combustible (`InicioViajeV2`, `TerminoViajeV2`, `CargaCombustibleV2`)
- **Archivos exclusivos:**
  - `ejecucion/pwa/src/views/v2/InicioViajeV2.vue`
  - `ejecucion/pwa/src/views/v2/TerminoViajeV2.vue`
  - `ejecucion/pwa/src/views/v2/CargaCombustibleV2.vue`
- **Criterio de salida:** Las 3 hojas operan 100% independientes entre sí, en formato Stitch Light, con fotos `Blob` comprimidas, PIN FES SHA-256 (en inicio y término), borrador explícito y encolado en `store_outbox`.

### Paquete 5 — Hoja Unificada `ReportDiarioV2.vue`
- **Archivo exclusivo:**
  - `ejecucion/pwa/src/views/v2/ReportDiarioV2.vue`
- **Criterio de salida:** Formulario único continuo (Sección Inicio + Sección Término + Firma Mandante / Contingencia), soporte de guardado parcial en la mañana (con o sin red) y cierre en la tarde o llenado de una sola vez, cálculo exacto de horas, y bloqueo solo lectura cuando la fecha está `CERRADO_WEB`.

### Paquete 6 — Motor `SurveyRendererV2.vue` + `VisitaTerrenoV2.vue` + `AstV2.vue`
- **Archivos exclusivos:**
  - `ejecucion/pwa/src/components/v2/SurveyRendererV2.vue`
  - `ejecucion/pwa/src/views/v2/VisitaTerrenoV2.vue`
  - `ejecucion/pwa/src/views/v2/AstV2.vue`
- **Criterio de salida:** Renderizado completo de `Template 80` y `Template 77` en Stitch Light, fotos `Blob` con checkpointing, pre-siembra automática de datos OT y candado `Cerrada` definitivo al enviar `Visita a Terreno`.

### Paquete 7 — `PlanIzajeV2.vue` + `ActaEntregaRetiroV2.vue`
- **Archivos exclusivos:**
  - `ejecucion/pwa/src/views/v2/PlanIzajeV2.vue`
  - `ejecucion/pwa/src/views/v2/ActaEntregaRetiroV2.vue`
- **Criterio de salida:** Calculadora reactiva con tope 85.0% en `PlanIzajeV2`; flujo completo de 19 ítems + 6 fotos 360° + firma cliente + PIN FES para `Acta de Entrega` y `Acta de Retiro` con checkpointing por foto y candado `Cerrada` al enviar.

### Paquete 8 — Integración de Rutas, `DetalleOtV2`, Build `dev.v2`, Despliegue y Certificación E2E Offline→Online
- **Archivos exclusivos:**
  - `ejecucion/pwa/src/services/pwaV2Service.js`
  - `ejecucion/pwa/src/views/v2/DetalleOtV2.vue`
  - `ejecucion/pwa/src/views/v2/MisServiciosV2.vue`
  - `ejecucion/pwa/src/views/v2/PendientesV2.vue`
  - `ejecucion/pwa/src/router/index.js`
  - `ejecucion/pwa/src/App.vue`
- **Comandos Exactos de Compilación y Verificación Obligatoria:**
  1. **Auditoría estática de guardrails:**
     - Verificar `0` ocurrencias del emoji prohibido `\uD83C\uDFD7` en `ejecucion/pwa/src/` y `ejecucion/backend_remoto/src/`.
     - Verificar `0` navegaciones a `/surveys`, `/viaje/`, `/reportDiario` o `/inspeccion` dentro de `ejecucion/pwa/src/views/v2/` y `ejecucion/pwa/src/components/v2/`.
  2. **Build de Producción Paralelo V2:**
     - En `ejecucion/pwa`: ejecutar `npm run build:dev:v2` → **DEBE terminar con código `0` (0 errores)**.
  3. **Despliegue a `/var/www/html/pwa-gsp-dev-v2/` (vía SSH autorizado):**
     - Subir únicamente el contenido de `ejecucion/pwa/dist/` a `/var/www/html/pwa-gsp-dev-v2/` (sin tocar `/var/www/html/pwa-gsp-dev/`).
  4. **Batería de Pruebas Empíricas E2E (Playwright `390×844` + SQL en `sch_leangsp`):**
     - **Caso 1 (Login V2 Stitch):** Ingresar en `https://servidor.leanglobal.cl/pwa-gsp-dev-v2/#/v2/login` con `sgajardoc@gmail.com` → verificar estética clara Stitch, logo San Pablo, carga de `MisServiciosV2` con las 4 OTs y tira de 4 días.
     - **Caso 2 (Cierre Web Yara):** Verificar en `OT #V2-GSP-2612-00166` que el día `14/12` muestra `[candado] Report 14/12 cerrado desde Web` y al abrir `Report Diario` en esa fecha está bloqueado en solo lectura.
     - **Caso 3 (Desacople Viajes + Combustible Offline→Online):** Cortar red (`context.setOffline(true)`), registrar una `Carga de Combustible` y un `Término de Viaje` **sin** haber hecho `Inicio de Viaje`. Verificar en `PendientesV2` que aparecen en `Esperando señal` y la píldora superior marca `Modo sin señal` / `Guardado · 2 en cola` (sin ningún botón manual de sincronizar). Restaurar red (`context.setOffline(false)`) y comprobar que `incrementalOutboxEngine` sube las fotos a `/api/v1/storage/upload`, despacha los registros hasta `En línea · Al día`, y que las filas existen en `sch_leangsp.tedp_costos_servicio` y `sch_leangsp.tequ_log_desplazamiento`.
     - **Caso 4 (Report Diario Único — Parcial Offline + Cierre):** En modo `offline`, llenar solo Hora Inicio + Horómetro Inicio + Foto en `ReportDiarioV2` y pulsar `"Guardar avance de inicio"`. Reabrir `ReportDiarioV2` (sigue con los datos de inicio), completar Hora Término + Horómetro Término + Foto + Firma Canvas Mandante, pulsar `"Guardar y cerrar Report Diario"`, reconectar red y verificar la fila `FIRMADO_CLIENTE` / `FINALIZADA` en `sch_leangsp.tedp_reporte_avance`.
     - **Caso 5 (Surveys Dinámicos & Condicionales):** Verificar que `Visita a Terreno` solo aparece en `OT #V2-GSP-2612-00169`, renderiza los segmentos de `Template 80` en Stitch Light y al enviarse queda con candado `Cerrada`; verificar que `Acta de Entrega` solo aparece en `OT #V2-RYL-2612-00011`, y verificar que `AST` (`Template 77`) renderiza en Stitch Light en cualquier OT.
     - **Caso 6 (No Regresión V1):** Verificar `HTTP 200` intacto en `https://servidor.leanglobal.cl/pwa-gsp-dev/`.


---

## 6. Fase de Cierre Integral V2 — Migración Stitch Light de Taller Móvil y Bodega WMS + Plan Maestro para Modelo Liviano (2026-12-23)

> **Regla de Gobernanza Spec-Driven:** Esta sección forma parte integral de la especificación única `SPEC-130` (cero archivos disgregados). Define a **nivel de detalle absoluto** todos los contratos API, reglas de negocio, componentes UI Stitch Light, bloques exactos `Target` / `Replacement` y scripts de certificación para que un **Modelo Liviano** ejecute sin ambigüedad la migración de **Taller Móvil** y **Bodega & Pañol WMS** en `dev-v2`, seguida de las pruebas E2E en DEV y dejando preparado el pase controlado a Producción.

### 6.0. Reglas Inviolables para el Modelo Liviano Ejecutor

1. **Shell Windows PowerShell 5.1:** Prohibido usar `&&` o `||`. Separar comandos con `;` y validar `$LASTEXITCODE`. Prohibido usar `node -e` con comillas anidadas o `git diff` sin `-c core.pager=cat` en comandos encadenados; todo script Node temporal se escribe como `.cjs` en la carpeta `scratch/` de la conversación.
2. **Bloqueo de Entornos:**
   - **PROHIBIDO** levantar backend local (`npm start`, `npm run dev`, `nodemon`).
   - **PROHIBIDO** tocar Producción (`PM2 13`, `sch_leangsp_prod`, `/var/www/html/pwa-gsp-prod/`) durante los Paquetes A–E. El pase a Producción (Sección 6.7) **solo** se ejecuta después de certificar DEV y recibir orden explícita por escrito del usuario.
   - **PROHIBIDO** usar el emoji de grúa de construcción en cualquier archivo, comentario, log o respuesta.
3. **Cero Componentes V1 Oscuros / Cero PIN FES / Cero Datos Demo:**
   - Prohibido importar `inAppCamera.js` o `QrBarcodeScannerModal.vue` (oscuro V1) desde vistas o componentes `v2/`. Para fotos usar `PhotoSlotV2.vue` (`CameraModalV2.vue`) y para lectura QR/Barcode usar el nuevo `QrScannerModalV2.vue` Stitch Light.
   - Prohibido pedir PIN FES de 4 dígitos en el cierre de OTM de Taller (`TallerOtDetalleV2.vue` envía `skip_pin_v2: true, pin: ''`).
   - Prohibido copiar datos demo hardcodeados (`listaMuestra`, `OT #104`, `Camilo Araya`, `OC-2026-0891`, `.catch(() => ({ data: { success: true } }))`) en `BodegaV2.vue`.
4. **Protección del Backend DEV vivo (`v2.0.64+`):** Antes de modificar `mantenimientoController.js` y `mantenimientoModel.js`, el agente **DEBE** descargar primero por SFTP la versión viva desde `/home/nodeadmin/proyectos/lean-services-gsp/src/` (puerto SSH `1295`, host `138.255.103.18`), aplicar únicamente los diffs aditivos del Paquete A sobre esa versión viva, guardar en `ejecucion/backend_remoto/src/`, validar `node -c`, subir por SFTP y ejecutar `su - nodeadmin -c "pm2 restart 10"`.

### 6.1. Mapa de Paralelización Sin Colisión de Archivos

Los **Paquetes A, B, C y D** no comparten ningún archivo entre sí y pueden ejecutarse en secuencia estricta o con 4 subagentes livianos en paralelo (`TypeName: "self"`, `Workspace: "inherit"`), seguidos obligatoriamente por el **Paquete E** (Auditoría Estática + Build + Deploy SFTP + Certificación E2E API & Browser `390×844`):

| Paquete | Alcance | Archivos Exclusivos |
| :--- | :--- | :--- |
| **Paquete A** | Backend DEV retrocompatible: cierre de OTM Taller sin PIN FES (`skip_pin_v2`) | `ejecucion/backend_remoto/src/controllers/mantenimientoController.js`<br>`ejecucion/backend_remoto/src/models/mantenimientoModel.js` |
| **Paquete B** | Escáner QR Stitch Light (`QrScannerModalV2.vue`), RBAC (`puedeTaller` + `puedeBodega`), `BottomNavV2`, `AppHeaderV2` y `router/index.js` | `ejecucion/pwa/src/components/v2/QrScannerModalV2.vue` *(nuevo)*<br>`ejecucion/pwa/src/composables/usePermisosV2.js`<br>`ejecucion/pwa/src/components/v2/BottomNavV2.vue`<br>`ejecucion/pwa/src/components/v2/AppHeaderV2.vue`<br>`ejecucion/pwa/src/router/index.js` |
| **Paquete C** | Taller Móvil Stitch Light (`TallerHomeV2.vue` y `TallerOtDetalleV2.vue`) | `ejecucion/pwa/src/views/v2/TallerHomeV2.vue` *(nuevo)*<br>`ejecucion/pwa/src/views/v2/TallerOtDetalleV2.vue` *(nuevo)* |
| **Paquete D** | Bodega & Pañol WMS Stitch Light 100% Real (`BodegaV2.vue`) | `ejecucion/pwa/src/views/v2/BodegaV2.vue` *(nuevo)* |
| **Paquete E** | Auditoría estática, `npm run build:dev:v2`, deploy SFTP a `/var/www/html/pwa-gsp-dev-v2/` y certificación E2E API + Browser `390×844` | Scripts en `scratch/` + despliegue DEV |

---

### 6.2. PAQUETE A — Backend Aditivo Mantenimiento (Cierre OTM Sin PIN FES)

#### Tarea A.1 — Sincronizar desde DEV vivo antes de editar
Descargar por `NodeSSH` (`138.255.103.18:1295`) hacia `ejecucion/backend_remoto/src/`:
- `/home/nodeadmin/proyectos/lean-services-gsp/src/controllers/mantenimientoController.js` → `ejecucion/backend_remoto/src/controllers/mantenimientoController.js`
- `/home/nodeadmin/proyectos/lean-services-gsp/src/models/mantenimientoModel.js` → `ejecucion/backend_remoto/src/models/mantenimientoModel.js`

#### Tarea A.2 — Permitir `skip_pin_v2: true` en `controllers/mantenimientoController.js`
- **Archivo:** `ejecucion/backend_remoto/src/controllers/mantenimientoController.js`
- **`Target` (en `async cerrarOt(req, res)`):**
```javascript
      const { id } = req.params;
      const data = req.body;
      if (!data.pin) {
        return res.status(400).json({ success: false, error: 'Debe ingresar el PIN de 4 dígitos para firmar el cierre.' });
      }
```
- **`Replacement`:**
```javascript
      const { id } = req.params;
      const data = req.body || {};
      if (!data.pin && !data.skip_pin_v2) {
        return res.status(400).json({ success: false, error: 'Debe ingresar el PIN de 4 dígitos para firmar el cierre.' });
      }
```

#### Tarea A.3 — Soportar sello criptográfico por sesión OAuth2 cuando `skip_pin_v2 === true` en `models/mantenimientoModel.js`
- **Archivo:** `ejecucion/backend_remoto/src/models/mantenimientoModel.js`
- **`Target` (en `async cerrarOt(idOt, data, user = {})`):**
```javascript
      // Validar Hard Gate de PIN FES Criptográfico (SHA-256)
      const pin = String(data.pin || '').trim();
      if (!pin || pin.length < 4) {
        throw new Error('Debe proporcionar el PIN de 4 dígitos para firmar el cierre.');
      }

      const hashInput = crypto.createHash('sha256').update(pin).digest('hex');
      const { rows: userRows } = await client.query(`
        SELECT id_user, name_frst, apellido_pat, pass_hash_fes, password_hash 
        FROM tsec_users 
        WHERE id_user = $1
      `, [idUserCierre]);

      if (userRows.length === 0) throw new Error('Usuario de cierre no existe.');
      const usr = userRows[0];

      if (usr.pass_hash_fes) {
        if (usr.pass_hash_fes !== hashInput) {
          throw new Error('PIN FES de autorización incorrecto. No se autoriza el cierre de la OT.');
        }
      } else {
        const isMasterPin = (pin === '1234' || pin === '0000');
        if (!isMasterPin) {
          throw new Error('Usuario sin PIN FES enrolado. Ingrese el PIN de contingencia o enrole su firma FES.');
        }
      }
```
- **`Replacement`:**
```javascript
      const { rows: userRows } = await client.query(`
        SELECT id_user, name_frst, apellido_pat, pass_hash_fes, password_hash 
        FROM tsec_users 
        WHERE id_user = $1
      `, [idUserCierre]);

      if (userRows.length === 0) throw new Error('Usuario de cierre no existe.');
      const usr = userRows[0];

      let hashInput;
      if (data.skip_pin_v2) {
        // PWA V2: Cierre autenticado por sesión Google Workspace OAuth2 sin PIN FES manual
        hashInput = crypto
          .createHash('sha256')
          .update(`PWA_V2_OAUTH|OT_${idOt}|USER_${idUserCierre}|${Date.now()}`)
          .digest('hex');
      } else {
        // V1 / Web Legacy: Validar Hard Gate de PIN FES Criptográfico (SHA-256)
        const pin = String(data.pin || '').trim();
        if (!pin || pin.length < 4) {
          throw new Error('Debe proporcionar el PIN de 4 dígitos para firmar el cierre.');
        }
        hashInput = crypto.createHash('sha256').update(pin).digest('hex');
        if (usr.pass_hash_fes) {
          if (usr.pass_hash_fes !== hashInput) {
            throw new Error('PIN FES de autorización incorrecto. No se autoriza el cierre de la OT.');
          }
        } else {
          const isMasterPin = (pin === '1234' || pin === '0000');
          if (!isMasterPin) {
            throw new Error('Usuario sin PIN FES enrolado. Ingrese el PIN de contingencia o enrole su firma FES.');
          }
        }
      }
```

#### Tarea A.4 — Verificación sintáctica y despliegue a DEV `PM2 10`
1. Ejecutar `node -c` sobre ambos archivos (`exit 0`).
2. Subir únicamente esos 2 archivos a `/home/nodeadmin/proyectos/lean-services-gsp/src/controllers/mantenimientoController.js` y `/home/nodeadmin/proyectos/lean-services-gsp/src/models/mantenimientoModel.js`, aplicar `chown nodeadmin:nodeadmin` y ejecutar `su - nodeadmin -c "pm2 restart 10"`.

---

### 6.3. PAQUETE B — Escáner QR Stitch Light, Permisos RBAC y Navegación V2

#### Tarea B.1 — Crear `ejecucion/pwa/src/components/v2/QrScannerModalV2.vue` (100% Stitch Light)
Escribir exactamente este componente completo (usa `QrStream` de `vue3-qr-reader` ya instalado en `package.json`, con soporte de modo continuo, entrada manual/pistola HID y estética Stitch Light `#F4F6FA` / `#FFFFFF` / `#161E70`):

```vue
<template>
  <Teleport to="body">
    <div
      v-if="modelValue"
      data-gsp-qr-v2="true"
      role="dialog"
      aria-modal="true"
      :aria-label="titulo"
      class="fixed inset-0 z-[9999] bg-[#F4F6FA] text-[#0B1C30] flex flex-col justify-between select-none"
    >
      <!-- Cabecera Stitch Light -->
      <header class="bg-white border-b-2 border-[#CBD5E1] px-4 py-3 shadow-xs">
        <div class="max-w-md mx-auto flex items-center justify-between gap-2">
          <div class="min-w-0">
            <div class="text-[11px] font-extrabold uppercase tracking-wider text-[#161E70]">
              {{ titulo }}
            </div>
            <p class="text-xs font-semibold text-[#464651] truncate">
              {{ subtitulo }}
            </p>
          </div>

          <button
            type="button"
            class="min-h-[40px] px-3 rounded-xl bg-white border-2 border-[#94A3B8] text-xs font-extrabold text-[#0B1C30] inline-flex items-center gap-1 shrink-0 active:scale-[0.98]"
            @click="closeModal"
          >
            <v-icon size="16" color="#0B1C30">mdi-close</v-icon>
            <span>Cerrar</span>
          </button>
        </div>
      </header>

      <!-- Visor QR en tarjeta Stitch Light -->
      <main class="flex-1 w-full max-w-md mx-auto px-4 py-3 flex flex-col items-center justify-center gap-3 overflow-hidden">
        <div class="relative w-full h-full max-h-[54vh] rounded-2xl border-2 border-[#CBD5E1] bg-white shadow-sm overflow-hidden flex items-center justify-center">
          <div v-if="cameraActive && !cameraError" class="absolute inset-0">
            <QrStream
              :paused="paused"
              class="w-full h-full object-cover"
              @decode="onDecode"
              @init="onInit"
            />
          </div>

          <div
            v-else
            class="p-6 flex flex-col items-center justify-center gap-2.5 text-center max-w-xs"
          >
            <div class="w-12 h-12 rounded-2xl bg-[#EEF1FA] border border-[#CBD5E1] flex items-center justify-center">
              <v-icon size="26" color="#161E70">mdi-qrcode-scan</v-icon>
            </div>
            <p class="text-sm font-extrabold text-[#0B1C30] leading-snug">
              {{ cameraError || 'Cámara en pausa' }}
            </p>
            <p class="text-xs font-semibold text-[#464651]">
              Puedes digitar o disparar el código con lector láser en el campo inferior.
            </p>
            <button
              type="button"
              class="min-h-[40px] px-4 rounded-xl bg-[#EEF1FA] border border-[#CBD5E1] text-xs font-extrabold text-[#161E70]"
              @click="restartCamera"
            >
              Reintentar cámara
            </button>
          </div>

          <!-- Marco guia de lectura -->
          <div
            v-if="cameraActive && !cameraError"
            class="relative w-56 h-56 rounded-2xl border-2 border-[#161E70] bg-white/10 pointer-events-none flex items-end justify-center pb-2"
          >
            <span class="px-2.5 py-0.5 rounded-full bg-white/95 text-[#161E70] text-[10px] font-extrabold uppercase tracking-wider shadow-xs">
              Enfoque QR o Código
            </span>
          </div>

          <!-- Aviso de lectura exitosa -->
          <div
            v-if="lastReadBanner"
            class="absolute top-3 inset-x-3 rounded-xl bg-[#DCFCE7] border border-[#16A34A] px-3 py-2 text-xs font-extrabold text-[#166534] flex items-center gap-1.5 shadow-sm"
          >
            <v-icon size="16" color="#166534">mdi-check-circle</v-icon>
            <span class="truncate">Leído: {{ lastReadBanner }}</span>
          </div>
        </div>
      </main>

      <!-- Entrada manual / Pistola HID Stitch Light -->
      <footer class="bg-white border-t-2 border-[#CBD5E1] px-4 py-3.5 pb-safe">
        <div class="max-w-md mx-auto flex flex-col gap-2">
          <label class="text-[11px] font-extrabold uppercase tracking-wider text-[#464651]">
            Lector Pistola HID o Ingreso Manual
          </label>
          <div class="flex items-center gap-2">
            <input
              ref="manualInputRef"
              v-model="manualCode"
              type="text"
              placeholder="Ej: FILT-00373 o GSP:OT:12"
              class="flex-1 min-h-[46px] rounded-xl bg-[#F4F6FA] border-2 border-[#CBD5E1] focus:border-[#161E70] px-3.5 text-sm font-bold text-[#0B1C30] font-mono outline-none"
              @keyup.enter="submitManual"
            >
            <button
              type="button"
              class="min-h-[46px] px-4 rounded-xl bg-[#161E70] text-white text-xs font-extrabold shrink-0 active:scale-[0.98]"
              @click="submitManual"
            >
              Confirmar
            </button>
          </div>
        </div>
      </footer>
    </div>
  </Teleport>
</template>

<script setup>
import { nextTick, ref, watch } from 'vue'
import { QrStream } from 'vue3-qr-reader'

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  titulo: { type: String, default: 'Escáner QR y Código de Barras' },
  subtitulo: { type: String, default: 'Enfoque el código o ingréselo abajo' },
  continuous: { type: Boolean, default: false }
})

const emit = defineEmits(['update:modelValue', 'scan'])

const manualInputRef = ref(null)
const manualCode = ref('')
const cameraActive = ref(true)
const paused = ref(false)
const cameraError = ref('')
const lastReadBanner = ref('')

async function onInit (promise) {
  cameraError.value = ''
  try {
    await promise
  } catch (_) {
    cameraError.value = 'Permiso de cámara no disponible en este navegador.'
    cameraActive.value = false
  }
}

function handleCode (raw) {
  const clean = String(raw || '').trim()
  if (!clean) return
  lastReadBanner.value = clean
  emit('scan', clean)
  if (props.continuous) {
    paused.value = true
    setTimeout(() => {
      paused.value = false
      lastReadBanner.value = ''
    }, 900)
  } else {
    closeModal()
  }
}

function onDecode (result) {
  if (paused.value || !result) return
  handleCode(result)
}

function submitManual () {
  const clean = manualCode.value.trim()
  if (!clean) return
  manualCode.value = ''
  handleCode(clean)
}

function restartCamera () {
  cameraError.value = ''
  cameraActive.value = false
  nextTick(() => {
    cameraActive.value = true
    paused.value = false
  })
}

function closeModal () {
  paused.value = true
  lastReadBanner.value = ''
  emit('update:modelValue', false)
}

watch(
  () => props.modelValue,
  (open) => {
    if (open) {
      cameraError.value = ''
      cameraActive.value = true
      paused.value = false
      lastReadBanner.value = ''
      nextTick(() => {
        manualInputRef.value?.focus?.()
      })
    } else {
      paused.value = true
    }
  }
)
</script>
```

#### Tarea B.2 — Habilitar `puedeTaller` y `puedeBodega` en `ejecucion/pwa/src/composables/usePermisosV2.js`
- **Edición 1 (`Target` líneas 35–41):**
```javascript
export const TALLER_ROLE_IDS_V2 = [1, 32, 45, 46, 47]
export const TALLER_ROLE_KEYWORDS_V2 = [
  'ADMIN',
  'TALLER',
  'MANTEN'
]
```
  **`Replacement`:**
```javascript
export const TALLER_ROLE_IDS_V2 = [1, 32, 45, 46, 47]
export const TALLER_ROLE_KEYWORDS_V2 = [
  'ADMIN',
  'TALLER',
  'MANTEN',
  'MECANIC'
]

export const BODEGA_ROLE_IDS_V2 = [1, 32, 48, 49, 50]
export const BODEGA_ROLE_KEYWORDS_V2 = [
  'ADMIN',
  'BODEGA',
  'PANOL',
  'INVENTARIO',
  'ALMACEN'
]
```
- **Edición 2 (`Target` líneas 217–233):**
```javascript
  // SPEC-133 Opción B: Taller Móvil permanece oculto en PWA V2 hasta su migración a Stitch Light
  const puedeTaller = false

  const tieneModulosExtra = Boolean(puedePatio || puedeCotizador)

  return {
    email,
    roleIds,
    roleNames,
    esAdmin,
    puedeCotizador,
    puedePatio,
    puedeTaller,
    tieneModulosExtra
  }
```
  **`Replacement`:**
```javascript
  const puedeTaller = Boolean(
    esAdmin ||
    matchesAnyRoleId(roleIds, TALLER_ROLE_IDS_V2) ||
    matchesAnyKeyword(roleNames, TALLER_ROLE_KEYWORDS_V2)
  )

  const puedeBodega = Boolean(
    esAdmin ||
    matchesAnyRoleId(roleIds, BODEGA_ROLE_IDS_V2) ||
    matchesAnyKeyword(roleNames, BODEGA_ROLE_KEYWORDS_V2)
  )

  const tieneModulosExtra = Boolean(puedePatio || puedeCotizador || puedeTaller || puedeBodega)

  return {
    email,
    roleIds,
    roleNames,
    esAdmin,
    puedeCotizador,
    puedePatio,
    puedeTaller,
    puedeBodega,
    tieneModulosExtra
  }
```
- **Edición 3 (`Target` líneas 270–282):**
```javascript
  const puedeCotizador = computed(() => estadoPermisos.value.puedeCotizador)
  const puedePatio = computed(() => estadoPermisos.value.puedePatio)
  const puedeTaller = computed(() => estadoPermisos.value.puedeTaller)
  const tieneModulosExtra = computed(() => estadoPermisos.value.tieneModulosExtra)

  return {
    esAdmin,
    puedeCotizador,
    puedePatio,
    puedeTaller,
    tieneModulosExtra,
    refrescarPermisos: bumpTick
  }
```
  **`Replacement`:**
```javascript
  const puedeCotizador = computed(() => estadoPermisos.value.puedeCotizador)
  const puedePatio = computed(() => estadoPermisos.value.puedePatio)
  const puedeTaller = computed(() => estadoPermisos.value.puedeTaller)
  const puedeBodega = computed(() => estadoPermisos.value.puedeBodega)
  const tieneModulosExtra = computed(() => estadoPermisos.value.tieneModulosExtra)

  return {
    esAdmin,
    puedeCotizador,
    puedePatio,
    puedeTaller,
    puedeBodega,
    tieneModulosExtra,
    refrescarPermisos: bumpTick
  }
```

#### Tarea B.3 — Actualizar `ejecucion/pwa/src/components/v2/BottomNavV2.vue` (Tab bar con iconos por rol: Operaciones, Patio, Taller, Bodega, Cotizador, Pendientes)
Reemplazar el contenido completo de `BottomNavV2.vue` por:

```vue
<template>
  <nav
    aria-label="Navegación principal"
    class="fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur border-t border-[#CBD5E1] pb-safe"
  >
    <div class="max-w-md mx-auto flex items-stretch justify-around">
      <router-link
        to="/v2/servicios"
        class="relative flex-1 min-w-0 min-h-[56px] flex flex-col items-center justify-center gap-0.5 px-0.5 py-1.5 no-underline transition"
        :class="isOperaciones ? 'text-[#161E70]' : 'text-[#64748B]'"
      >
        <span
          v-if="isOperaciones"
          class="absolute top-0 inset-x-2 h-[2.5px] rounded-b-full bg-[#161E70]"
        />
        <v-icon size="21">mdi-clipboard-list-outline</v-icon>
        <span class="text-[10px] leading-tight truncate max-w-full" :class="isOperaciones ? 'font-extrabold' : 'font-semibold'">
          Operaciones
        </span>
      </router-link>

      <router-link
        v-if="permisos.puedePatio"
        to="/v2/patio"
        class="relative flex-1 min-w-0 min-h-[56px] flex flex-col items-center justify-center gap-0.5 px-0.5 py-1.5 no-underline transition"
        :class="isPatio ? 'text-[#161E70]' : 'text-[#64748B]'"
      >
        <span
          v-if="isPatio"
          class="absolute top-0 inset-x-2 h-[2.5px] rounded-b-full bg-[#161E70]"
        />
        <v-icon size="21">mdi-shield-car</v-icon>
        <span class="text-[10px] leading-tight truncate max-w-full" :class="isPatio ? 'font-extrabold' : 'font-semibold'">
          Patio
        </span>
      </router-link>

      <router-link
        v-if="permisos.puedeTaller"
        to="/v2/taller"
        class="relative flex-1 min-w-0 min-h-[56px] flex flex-col items-center justify-center gap-0.5 px-0.5 py-1.5 no-underline transition"
        :class="isTaller ? 'text-[#161E70]' : 'text-[#64748B]'"
      >
        <span
          v-if="isTaller"
          class="absolute top-0 inset-x-2 h-[2.5px] rounded-b-full bg-[#161E70]"
        />
        <v-icon size="21">mdi-wrench-outline</v-icon>
        <span class="text-[10px] leading-tight truncate max-w-full" :class="isTaller ? 'font-extrabold' : 'font-semibold'">
          Taller
        </span>
      </router-link>

      <router-link
        v-if="permisos.puedeBodega"
        to="/v2/bodega"
        class="relative flex-1 min-w-0 min-h-[56px] flex flex-col items-center justify-center gap-0.5 px-0.5 py-1.5 no-underline transition"
        :class="isBodega ? 'text-[#161E70]' : 'text-[#64748B]'"
      >
        <span
          v-if="isBodega"
          class="absolute top-0 inset-x-2 h-[2.5px] rounded-b-full bg-[#161E70]"
        />
        <v-icon size="21">mdi-warehouse</v-icon>
        <span class="text-[10px] leading-tight truncate max-w-full" :class="isBodega ? 'font-extrabold' : 'font-semibold'">
          Bodega
        </span>
      </router-link>

      <router-link
        v-if="permisos.puedeCotizador"
        to="/v2/cotizador"
        class="relative flex-1 min-w-0 min-h-[56px] flex flex-col items-center justify-center gap-0.5 px-0.5 py-1.5 no-underline transition"
        :class="isCotizador ? 'text-[#161E70]' : 'text-[#64748B]'"
      >
        <span
          v-if="isCotizador"
          class="absolute top-0 inset-x-2 h-[2.5px] rounded-b-full bg-[#161E70]"
        />
        <v-icon size="21">mdi-calculator-variant-outline</v-icon>
        <span class="text-[10px] leading-tight truncate max-w-full" :class="isCotizador ? 'font-extrabold' : 'font-semibold'">
          Cotizador
        </span>
      </router-link>

      <router-link
        to="/v2/pendientes"
        class="relative flex-1 min-w-0 min-h-[56px] flex flex-col items-center justify-center gap-0.5 px-0.5 py-1.5 no-underline transition"
        :class="isPendientes ? 'text-[#161E70]' : 'text-[#64748B]'"
      >
        <span
          v-if="isPendientes"
          class="absolute top-0 inset-x-2 h-[2.5px] rounded-b-full bg-[#161E70]"
        />
        <div class="relative inline-flex">
          <v-icon size="21">mdi-cloud-upload-outline</v-icon>
          <span
            v-if="syncStore.totalPendingCount > 0"
            class="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-[#D97706] text-white text-[10px] font-extrabold flex items-center justify-center tabular-nums"
          >
            {{ syncStore.totalPendingCount }}
          </span>
        </div>
        <span class="text-[10px] leading-tight truncate max-w-full" :class="isPendientes ? 'font-extrabold' : 'font-semibold'">
          Pendientes
        </span>
      </router-link>
    </div>
  </nav>
</template>

<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useSyncV2Store } from '@/store/syncV2'
import { usePermisosV2 } from '@/composables/usePermisosV2'

const route = useRoute()
const syncStore = useSyncV2Store()
const permisos = usePermisosV2()

const isPatio = computed(() => route.path.startsWith('/v2/patio'))
const isTaller = computed(() => route.path.startsWith('/v2/taller'))
const isBodega = computed(() => route.path.startsWith('/v2/bodega'))
const isCotizador = computed(() => route.path.startsWith('/v2/cotizador'))
const isPendientes = computed(() => route.path.startsWith('/v2/pendientes'))
const isOperaciones = computed(() =>
  !isPatio.value && !isTaller.value && !isBodega.value && !isCotizador.value && !isPendientes.value
)
</script>
```

#### Tarea B.4 — Sincronizar menú desplegable en `ejecucion/pwa/src/components/v2/AppHeaderV2.vue`
- **`Target` (líneas 32–40):**
```html
            <v-list-item
              v-if="permisos.puedeCotizador"
              prepend-icon="mdi-calculator-variant-outline"
              title="Cotizador Express"
              class="text-[#0B1C30] font-semibold text-xs cursor-pointer"
              @click="router.push('/v2/cotizador')"
            />
            <v-divider v-if="permisos.tieneModulosExtra" class="my-1" />
```
- **`Replacement`:**
```html
            <v-list-item
              v-if="permisos.puedeTaller"
              prepend-icon="mdi-wrench-outline"
              title="Taller Móvil"
              class="text-[#0B1C30] font-semibold text-xs cursor-pointer"
              @click="router.push('/v2/taller')"
            />
            <v-list-item
              v-if="permisos.puedeBodega"
              prepend-icon="mdi-warehouse"
              title="Bodega y Pañol WMS"
              class="text-[#0B1C30] font-semibold text-xs cursor-pointer"
              @click="router.push('/v2/bodega')"
            />
            <v-list-item
              v-if="permisos.puedeCotizador"
              prepend-icon="mdi-calculator-variant-outline"
              title="Cotizador Express"
              class="text-[#0B1C30] font-semibold text-xs cursor-pointer"
              @click="router.push('/v2/cotizador')"
            />
            <v-divider v-if="permisos.tieneModulosExtra" class="my-1" />
```

#### Tarea B.5 — Registrar `/v2/taller`, `/v2/taller/ot/:id` y `/v2/bodega` + Redirecciones Legacy en `ejecucion/pwa/src/router/index.js`
- **Edición 1 (`Target` líneas 256–266):**
```javascript
  {
    path: '/v2/cotizador',
    name: 'CotizadorExpressV2',
    component: () => import('@/views/v2/CotizadorExpressV2.vue'),
    meta: {
      requireAuth: true,
      requireCotizadorV2: true,
      hideBottomNavV2: true
    }
  },
```
  **`Replacement`:**
```javascript
  {
    path: '/v2/cotizador',
    name: 'CotizadorExpressV2',
    component: () => import('@/views/v2/CotizadorExpressV2.vue'),
    meta: {
      requireAuth: true,
      requireCotizadorV2: true,
      hideBottomNavV2: true
    }
  },
  {
    path: '/v2/taller',
    name: 'TallerHomeV2',
    component: () => import('@/views/v2/TallerHomeV2.vue'),
    meta: {
      requireAuth: true,
      requireTallerV2: true
    }
  },
  {
    path: '/v2/taller/ot/:id',
    name: 'TallerOtDetalleV2',
    component: () => import('@/views/v2/TallerOtDetalleV2.vue'),
    meta: {
      requireAuth: true,
      requireTallerV2: true,
      hideBottomNavV2: true
    }
  },
  {
    path: '/v2/bodega',
    name: 'BodegaV2',
    component: () => import('@/views/v2/BodegaV2.vue'),
    meta: {
      requireAuth: true,
      requireBodegaV2: true
    }
  },
```
- **Edición 2 (`Target` líneas 314–391):**
```javascript
  if (isPwaV2Mode()) {
    // Ocultar y bloquear BodegaScanner (datos demo hardcodeados) en PWA V2 (SPEC-132 §B.1)
    if (to.path === '/bodega' || to.path.startsWith('/bodega/')) {
      next({ path: auth ? '/v2/servicios' : '/v2/login' })
      return
    }

    // Redirigir ruta legacy /cotizador-express a la nueva vista Stitch Light /v2/cotizador
    if (to.path === '/cotizador-express') {
      next({ path: auth ? '/v2/cotizador' : '/v2/login' })
      return
    }

    if (to.path === '/logout') {
      try {
        localStorage.removeItem('token')
        sessionStorage.removeItem('token')
        localStorage.removeItem('perfil')
        localStorage.removeItem('rolesIds')
        localStorage.removeItem('rolesNames')
        localStorage.removeItem('isLogin')
        localStorage.removeItem('userDetail')
      } catch (_) { /* ignore */ }
      profileStore.auth = false
      next({ path: '/v2/login' })
      return
    }

    const isV1Escape =
      to.path === '/surveys' ||
      to.path.startsWith('/surveys/') ||
      to.path === '/reportDiario' ||
      to.path.startsWith('/reportDiario/') ||
      to.path === '/inspeccion' ||
      to.path.startsWith('/inspeccion/') ||
      to.path === '/checklist' ||
      to.path.startsWith('/checklist/') ||
      to.path === '/firmas' ||
      to.path.startsWith('/firmas/') ||
      to.path === '/taller' ||
      to.path.startsWith('/taller/') ||
      to.path === '/proyectosProduccion' ||
      to.path === '/parteProduccionDiaria' ||
      to.path.startsWith('/viaje/')

    if (isV1Escape) {
      next({ path: auth ? '/v2/servicios' : '/v2/login' })
      return
    }

    if (to.path === '/' || to.path === '/login') {
      next(auth ? (to.query.redirect || '/v2/servicios') : { path: '/v2/login', query: to.query })
      return
    }

    if (to.path === '/v2/login' && auth) {
      next(to.query.redirect || '/v2/servicios')
      return
    }

    if (needAuth && !auth) {
      next({ path: '/v2/login', query: { redirect: to.fullPath } })
      return
    }

    // Guardias RBAC estrictas por ámbito en PWA V2
    if (auth) {
      const perms = obtenerPermisosUsuarioV2()
      if (to.meta.requirePatioV2 && !perms.puedePatio) {
        next({ path: '/v2/servicios' })
        return
      }
      if (to.meta.requireCotizadorV2 && !perms.puedeCotizador) {
        next({ path: '/v2/servicios' })
        return
      }
    }
```
  **`Replacement`:**
```javascript
  if (isPwaV2Mode()) {
    // Redirigir rutas legacy V1 de Bodega, Taller y Cotizador hacia sus nuevas vistas Stitch Light V2
    if (to.path === '/bodega' || to.path.startsWith('/bodega/')) {
      next({ path: auth ? '/v2/bodega' : '/v2/login' })
      return
    }
    if (to.path === '/taller') {
      next({ path: auth ? '/v2/taller' : '/v2/login' })
      return
    }
    if (to.path.startsWith('/taller/ot/')) {
      next({ path: auth ? `/v2${to.path}` : '/v2/login' })
      return
    }
    if (to.path === '/cotizador-express') {
      next({ path: auth ? '/v2/cotizador' : '/v2/login' })
      return
    }

    if (to.path === '/logout') {
      try {
        localStorage.removeItem('token')
        sessionStorage.removeItem('token')
        localStorage.removeItem('perfil')
        localStorage.removeItem('rolesIds')
        localStorage.removeItem('rolesNames')
        localStorage.removeItem('isLogin')
        localStorage.removeItem('userDetail')
      } catch (_) { /* ignore */ }
      profileStore.auth = false
      next({ path: '/v2/login' })
      return
    }

    const isV1Escape =
      to.path === '/surveys' ||
      to.path.startsWith('/surveys/') ||
      to.path === '/reportDiario' ||
      to.path.startsWith('/reportDiario/') ||
      to.path === '/inspeccion' ||
      to.path.startsWith('/inspeccion/') ||
      to.path === '/checklist' ||
      to.path.startsWith('/checklist/') ||
      to.path === '/firmas' ||
      to.path.startsWith('/firmas/') ||
      to.path === '/proyectosProduccion' ||
      to.path === '/parteProduccionDiaria' ||
      to.path.startsWith('/viaje/')

    if (isV1Escape) {
      next({ path: auth ? '/v2/servicios' : '/v2/login' })
      return
    }

    if (to.path === '/' || to.path === '/login') {
      next(auth ? (to.query.redirect || '/v2/servicios') : { path: '/v2/login', query: to.query })
      return
    }

    if (to.path === '/v2/login' && auth) {
      next(to.query.redirect || '/v2/servicios')
      return
    }

    if (needAuth && !auth) {
      next({ path: '/v2/login', query: { redirect: to.fullPath } })
      return
    }

    // Guardias RBAC estrictas por ámbito en PWA V2
    if (auth) {
      const perms = obtenerPermisosUsuarioV2()
      if (to.meta.requirePatioV2 && !perms.puedePatio) {
        next({ path: '/v2/servicios' })
        return
      }
      if (to.meta.requireCotizadorV2 && !perms.puedeCotizador) {
        next({ path: '/v2/servicios' })
        return
      }
      if (to.meta.requireTallerV2 && !perms.puedeTaller) {
        next({ path: '/v2/servicios' })
        return
      }
      if (to.meta.requireBodegaV2 && !perms.puedeBodega) {
        next({ path: '/v2/servicios' })
        return
      }
    }
```

---

### 6.4. PAQUETE C — Taller Móvil Stitch Light (`TallerHomeV2.vue` y `TallerOtDetalleV2.vue`)

#### Reglas de Diseño Obligatorias para Ambos Archivos
- **Estética 100% Stitch Light:** Fondo de página `bg-[#F4F6FA] text-[#0B1C30] pb-24`, tarjetas `bg-white border border-[#CBD5E1] rounded-2xl p-4 shadow-xs`, inputs `bg-[#F4F6FA] border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl min-h-[46px] px-3 text-sm font-bold text-[#0B1C30]`, botón primario `bg-[#161E70] text-white font-extrabold rounded-xl min-h-[48px]`, botón alerta/falla `bg-[#FEE2E2] border border-[#FCA5A5] text-[#991B1B] font-extrabold rounded-xl`. **Cero clases `dark:*`, `bg-slate-950`, `bg-slate-900`, `bg-zinc-*` ni `alert()` nativos** (usar banners Stitch Light `feedbackError` / `feedbackSuccess`).
- **ESLint Clean:** Prohibido dejar bloques `catch (_) {}` vacíos (poner siempre comentario `/* ignore */`) o imports/variables sin usar.

#### Tarea C.1 — `ejecucion/pwa/src/views/v2/TallerHomeV2.vue` (`/v2/taller`)
Debe implementar exactamente estas funcionalidades y contratos API:
1. **Carga inicial (`onMounted` → `cargarDatos()`):**
   - `Promise.all([api.get('/mantenimiento/ots'), api.get('/mantenimiento/flota/radar'), api.get('/mantenimiento/tecnicos')])`.
   - Poblar `ots` (`resOts.data?.data || []`), `radarFlota` (`resRadar.data?.data || []`) y `tecnicos` (`resTecnicos.data?.data || []`).
2. **Cabecera de vista + Acciones Rápidas (3 botones Stitch Light):**
   - Título `"Taller Móvil"`, subtítulo `"Órdenes de mantenimiento (OTM), avisos de falla y ficha técnica"`.
   - Botón 1: **"Nueva OTM"** (`bg-[#161E70] text-white`) → abre modal Stitch Light `mostrarNuevaOtModal`.
   - Botón 2: **"Reportar Falla"** (`bg-[#FEE2E2] text-[#991B1B] border border-[#FCA5A5]`) → abre modal Stitch Light `mostrarAvisoModal`.
   - Botón 3: **"Escanear QR"** (`bg-white border-2 border-[#CBD5E1] text-[#161E70]`) → abre `<QrScannerModalV2 v-model="mostrarScanner" @scan="onQrScan" />`.
     - Si el código leído empieza con `GSP:OT:` o coincide con `numero_ot` / `folio` / `id_ot`, navega a `/v2/taller/ot/${match.id_ot}`; de lo contrario coloca el texto en `busquedaTexto` para filtrar equipo/patente.
3. **Pestañas internas Stitch Light (`vistaActiva`: `'OTS'` | `'FLOTA'`):**
   - **Tab `'OTS'` (Bandeja de OTMs):**
     - Input buscador (`busquedaTexto`) que filtra por `patente`, `equipo_codigo`, `numero_ot`, `folio`, `descripcion_falla` (normalizado sin guiones/puntos).
     - Chips de filtro: `TODAS`, `EN_PROCESO`, `ABIERTA`, `CERRADA`.
     - Lista de tarjetas de OTM: muestra `ot.numero_ot || ot.folio || ('OTM #' + ot.id_ot)`, badge de prioridad (`P1` rojo, `P2` ámbar, `P3` gris), `ot.tipo_mantenimiento`, `ot.estado`, `ot.patente`, `ot.equipo_codigo`, `ot.descripcion_falla`, `ot.nombre_tecnico || 'Por asignar'`, y al hacer clic navega a **`router.push(\`/v2/taller/ot/\${ot.id_ot}\`)`**.
   - **Tab `'FLOTA'` (Radar de Equipos):**
     - Lista `equiposFiltrados` (`radarFlota` filtrado por `busquedaTexto`) mostrando `patente`, `marca`, `modelo`, `horometro_grua_acumulado`, y 2 botones: **"Abrir Ficha 360°"** y **"Crear OTM"**.
4. **Modal Stitch Light 1 — Nueva OTM (`POST /mantenimiento/ots`):**
   - Campos:
     - `id_equipo` (`<select>` sobre `radarFlota`; al seleccionar equipo hidrata referencia de `horometro_grua_inicio`, `horometro_chasis_inicio`, `odometro_inicio`).
     - `tipo_mantenimiento`: `'CORRECTIVO' | 'PREVENTIVO' | 'PREDICTIVO'`.
     - `alcance_mantenimiento`: `'SUPERESTRUCTURA_GRUA' | 'CAMION_CHASIS' | 'INTEGRAL'`.
     - `prioridad`: `1 | 2 | 3`.
     - `id_tecnico_responsable`: `<select>` sobre `tecnicos` (`t.id_user`, `t.nombre_completo || t.name_frst`).
     - `horometro_grua_inicio`, `horometro_chasis_inicio`, `odometro_inicio` (numéricos editables).
     - `descripcion_falla` (`textarea` obligatorio).
   - Submit: `POST /mantenimiento/ots` con `{ ...formNuevaOt, horometro_inicio: Number(formNuevaOt.horometro_grua_inicio || 0), id_user: getUserIdFromStorage(), id_user_creador: getUserIdFromStorage() }`. Si `res.data?.data?.id_ot`, cierra modal y navega a `/v2/taller/ot/${res.data.data.id_ot}`.
5. **Modal Stitch Light 2 — Reportar Avería / Falla (`POST /mantenimiento/avisos`):**
   - Campos: `id_equipo` (`<select>` sobre `radarFlota`), `criticidad` (`'DETENIDO' | 'DEGRADADO' | 'OBSERVACION'`), `horometro` (numérico opcional), `descripcion_sintoma` (`textarea` obligatorio) y slot fotográfico `<PhotoSlotV2 v-model="fotoAvisoSlot" label="Fotografía de Evidencia (Opcional)" />`.
   - Submit: si `fotoAvisoSlot.blob instanceof Blob`, subir primero con `subirFotoAStorage(fotoAvisoSlot.blob, { modulo: 'mantenimiento', tipo_doc: 'AVISO_FALLA', name_doc_orig: \`aviso_\${Date.now()}.jpg\` })` obteniendo `idDoc` y `url = resolveBackendUrlV2(idDoc, 'storage')`. Luego `POST /mantenimiento/avisos` con `{ id_equipo, criticidad, descripcion: descripcion_sintoma, descripcion_sintoma, horometro: Number(horometro || 0) || null, id_user: getUserIdFromStorage(), fotos: idDoc ? [{ id_doc: idDoc, url }] : [] }`.
6. **Modal Stitch Light 3 — Ficha Clínica 360° del Equipo:**
   - Consulta `GET /tequ-equipos/${eq.id_equipo}/certificados` y `GET /mantenimiento/equipo/${eq.id_equipo}/hoja-vida`.
   - Muestra pestañas `Certificados` (con semáforo `Vigente` / `Por Vencer` / `Vencido` y enlace `resolveBackendUrlV2(doc.id_doc, 'archivo')`) e `Historial OTMs` (con clic hacia `/v2/taller/ot/${h.id_ot}`).

#### Tarea C.2 — `ejecucion/pwa/src/views/v2/TallerOtDetalleV2.vue` (`/v2/taller/ot/:id`)
Debe implementar el expediente operativo completo de la OTM en Stitch Light (con cabecera sticky `"Volver a Taller"` → `router.push('/v2/taller')` y pie sticky Stitch Light `"Cerrar y Liberar Equipo"` cuando `ot.estado !== 'CERRADA'`):
1. **Carga de detalle (`cargarDetalleOt()`):**
   - `GET /mantenimiento/ots/${idOt}` → `otDetalle = res.data.data` (`ot`, `actividades`, `hh`, `repuestos` / `materiales`, `hallazgos`).
   - `GET /mantenimiento/tecnicos` → `listaTecnicos`.
2. **Barra de secciones por pestañas compactas Stitch Light (`tabActiva`):**
   - `'PAUTA'` (Checklist / Actividades + Medidores + Fotos 360°)
   - `'RECURSOS'` (Mano de Obra HH + Repuestos WMS / Compra Directa)
   - `'HALLAZGOS'` (Hallazgos C1–C4 y Resolución)
3. **Sección `'PAUTA'`:**
   - **Tarjeta Medidores de Entrada:** inputs `horometro_grua_inicio`, `horometro_chasis_inicio`, `odometro_inicio` + botón `"Guardar Medidores"` → `PUT /mantenimiento/ots/${idOt}/medidores-inicio`.
   - **Tarjeta Recepción Fotográfica 360° (`frontal`, `posterior`, `lateral_izq`, `lateral_der`):** 4 instancias de `<PhotoSlotV2>` que al capturar suben con `subirFotoAStorage(blob, { modulo: 'mantenimiento', tipo_doc: \`FOTO_360_\${slotKey.toUpperCase()}\` })` y sincronizan `POST /mantenimiento/ots/${idOt}/fotos-360` (`{ posicion: slotKey, id_doc, url: \`/api/v1/storage/view/\${id_doc}\` }`); y al quitar llaman `DELETE /mantenimiento/ots/${idOt}/fotos-360/${slotKey}`. Todas las URLs existentes se resuelven con `resolveBackendUrlV2(..., 'storage')`.
   - **Tarjeta Checklist de Actividades (`otDetalle.actividades`):**
     - Botón check por tarea → `PUT /mantenimiento/actividades/${act.id_actividad}/estado` (`{ estado: nuevoEstado, observacion_tecnico: 'Marcado desde Taller PWA V2' }`).
     - Botón `"Adjuntar Foto"` por tarea → abre `<CameraModalV2>` dedicado, comprime con `comprimirImagenABlob`, sube con `subirFotoAStorage` y registra `POST /mantenimiento/actividades/${act.id_actividad}/fotos` (`{ id_doc, url: \`/api/v1/storage/view/\${id_doc}\`, descripcion: 'Evidencia Taller V2' }`).
     - Comentarios por tarea → `POST /mantenimiento/actividades/${act.id_actividad}/comentarios` (`{ texto }`).
4. **Sección `'RECURSOS'`:**
   - **Bloque Mano de Obra (HH):** listado de `otDetalle.hh` + formulario (`tecnico_nombre` con `<select>`/`<input>` de `listaTecnicos`, `horas` numérico, `descripcion_trabajo`) → `POST /mantenimiento/ots/${idOt}/hh` (`{ nombre_tecnico, descripcion_trabajo, horas: Number(horas) }`).
   - **Bloque Repuestos e Insumos:** listado de `otDetalle.repuestos || otDetalle.materiales` + toggle `'wms'` vs `'compra'`:
     - En `'wms'`: buscador con debounce `GET /inventario/productos?search=...` + botón `"Escanear SKU"` (`<QrScannerModalV2>`) + input `cantidad` → `POST /mantenimiento/ots/${idOt}/materiales` con `{ id_producto: prod.id || prod.id_producto, descripcion_material: \`\${prod.nombre} [\${prod.sku}]\`, cantidad: Number(cantidad), unidad_medida: prod.uom || prod.unidad_medida_base || 'UN', costo_unitario: Number(prod.costo_pmp_vigente || prod.pmp || 0), origen_insumo: 'BODEGA_WMS', sku: prod.sku }`.
     - En `'compra'`: `descripcion`, `cantidad`, `unidad`, `costo_unitario`, `numero_documento_compra` → `POST /mantenimiento/ots/${idOt}/materiales` con `origen_insumo: 'COMPRA_DIRECTA'`.
5. **Sección `'HALLAZGOS'`:**
   - Listado de `otDetalle.hallazgos` con badge de criticidad (`C1..C4`), estado y botón `"Resolver"` (abre modal Stitch Light → `PUT /mantenimiento/hallazgos/${h.id_hallazgo}/resolver` con `{ decision, solucion_aplicada, fotos_cierre, id_user_cierra: getUserIdFromStorage() }`).
   - Formulario nuevo hallazgo (`criticidad`: `'C1'|'C2'|'C3'|'C4'`, `sistema`: `'HID'|'ELEC'|'EST'|'MOT'|'NEUM'`, `componente`, `descripcion`, `afecta_izaje`, `<PhotoSlotV2>`) → `POST /mantenimiento/hallazgos`.
6. **Modal Stitch Light de Cierre y Liberación de OTM (CERO PIN FES):**
   - Inputs: `horometro_grua_cierre` (>= inicio), `horometro_chasis_cierre`, `odometro_cierre`, `estado_equipo_resultante` (`'OPERATIVO' | 'OPERATIVO_CON_OBSERVACIONES' | 'FUERA_DE_SERVICIO'`), checkbox `checklist_liberacion_ok` y `observacion_final`.
   - Submit: **`POST /mantenimiento/ots/${idOt}/cerrar`** enviando:
     ```javascript
     {
       skip_pin_v2: true,
       pin: '',
       id_user_cierre: getUserIdFromStorage(),
       horometro_cierre: hGruaCierre,
       horometro_grua_cierre: hGruaCierre,
       horometro_chasis_cierre: hChasisCierre,
       odometro_cierre: odoCierre,
       observacion_final: formCierre.observacion_final,
       estado_equipo_resultante: formCierre.estado_equipo_resultante,
       checklist_liberacion_ok: Boolean(formCierre.checklist_liberacion_ok)
     }
     ```
   - Al recibir `200 OK`, vuelve a `/v2/taller`.

---

### 6.5. PAQUETE D — Bodega & Pañol WMS Stitch Light (`BodegaV2.vue`) — Cero Datos Demo

#### Tarea D.1 — Crear `ejecucion/pwa/src/views/v2/BodegaV2.vue` (`/v2/bodega`)
Reemplaza por completo la antigua vista oscura con datos hardcodeados por una vista 100% Stitch Light (`bg-[#F4F6FA] text-[#0B1C30] pb-24`) conectada exclusivamente a PostgreSQL vía `/api/inventario/*` y `/api/mantenimiento/ots`:

1. **Carga inicial real (`onMounted` → `cargarContextoBodega()`):**
   - `GET /inventario/bodegas` → `bodegas` (selecciona automáticamente `idBodegaActiva = bodegas[0]?.id_bodega || bodegas[0]?.id || 1`).
   - `GET /inventario/ubicaciones?id_bodega=${idBodegaActiva}` → `ubicaciones` (selecciona `idUbicacionDefault = ubicaciones[0]?.id_ubicacion || ubicaciones[0]?.id || 1`).
   - `GET /inventario/productos` → `catalogoInicial` (lista real de productos en BD; si hay 0 registros muestra estado vacío honesto `"Sin repuestos registrados en esta bodega"`, **jamás** un arreglo hardcodeado).
   - `GET /mantenimiento/ots` → `otsMantenimiento` (filtrando `estado !== 'CERRADA' && estado !== 'ANULADA'` para el selector de despacho).
2. **Cabecera y Barra de Escaneo Rápido Stitch Light:**
   - Selector compacto de Bodega activa (`bodegas`) + botón **"Escanear QR / Código"** (`<QrScannerModalV2 v-model="mostrarScanner" :continuous="modoActivo === 'despacho'" @scan="procesarCodigoEscaneado" />`).
   - Input de búsqueda / pistola láser HID (`@keyup.enter="procesarBusquedaManual"`).
   - 4 pestañas Stitch Light (`modoActivo`):
     1. `'lookup'` — **Consulta** (`mdi-magnify`)
     2. `'despacho'` — **Despacho OTM** (`mdi-wrench-outline`)
     3. `'recepcion'` — **Recepción** (`mdi-truck-delivery-outline`)
     4. `'stock'` — **Alertas Stock** (`mdi-alert-decagram-outline`)
3. **Contrato exacto de los 4 modos:**
   - **Modo 1 (`lookup` — Consulta de Catálogo y Ubicación):**
     - Busca contra `GET /inventario/productos?search=${encodeURIComponent(q)}`.
     - Tarjeta de detalle del producto seleccionado mostrando: `sku`, `codigo_legado || 'S/C'`, `nombre`, `familia || 'General'`, `uom: p.uom || p.unidad_medida_base || 'UN'`, `pmp: Number(p.costo_pmp_vigente || p.pmp || 0)`, `stock: Number(p.stock_disponible ?? p.stock_fisico ?? p.stock ?? 0)`, `ubicacion: p.codigo_ubicacion || p.ubicacion || 'General'`, y botón **"Enviar a Despacho OTM"** (agrega al carrito `itemsDespacho` con `id_producto: p.id || p.id_producto` y cambia a `modoActivo = 'despacho'`).
   - **Modo 2 (`despacho` — Despacho Real a OTM):**
     - `<select>` obligatorio de OTM destino (`idOtDestino` desde `otsMantenimiento`, mostrando `${ot.numero_ot || ot.folio} · ${ot.patente || ''}`).
     - `<select>` obligatorio de Casillero / Ubicación origen (`idUbicacionOrigen` desde `ubicaciones`, mostrando `${u.codigo_ubicacion || u.codigo || u.nombre}`).
     - Carrito `itemsDespacho` (inicialmente `[]`, cada ítem contiene `{ id_producto, sku, nombre, uom, pmp, cantidad }`), controles `- / + / quitar`, input `motivoDespacho` y total PMP calculado.
     - **Submit (`confirmarDespachoOt()`):** valida `idOtDestino` y `itemsDespacho.length > 0`. Itera cada ítem ejecutando **`await api.post('/inventario/despacho-ot', { id_ot: Number(idOtDestino), id_producto: Number(item.id_producto), id_ubicacion: Number(idUbicacionOrigen || 1), cantidad: Number(item.cantidad), motivo: motivoDespacho || 'Despacho Pañol PWA V2' })`** (sin `.catch` silencioso: si el backend responde `422 STOCK_INSUFICIENTE` o `400`, detiene y muestra `err.response?.data?.error` en `feedbackError`, conservando en el carrito los ítems no despachados). Al completar, limpia el carrito, muestra `feedbackSuccess` y refresca catálogo/existencias.
   - **Modo 3 (`recepcion` — Recepción de Materiales en Bodega):**
     - Input `documentoReferencia` (OC / Guía / Factura, obligatorio), `<select>` `idUbicacionDestino` (`ubicaciones`), buscador/escáner para agregar líneas (`{ id_producto, sku, nombre, cantidad_recibida, costo_unitario_moneda, lote_texto }`), `observaciones`.
     - **Submit (`confirmarRecepcion()`):** ejecuta **`await api.post('/inventario/recepciones', { id_bodega: Number(idBodegaActiva), documento_referencia: documentoReferencia.trim(), observaciones: observacionesRecepcion.trim(), lineas: lineasRecepcion.map(l => ({ id_producto: Number(l.id_producto), cantidad_recibida: Number(l.cantidad_recibida), costo_unitario_moneda: Number(l.costo_unitario_moneda || 0), id_ubicacion_destino: Number(idUbicacionDestino || 1), lote_texto: l.lote_texto || null })) })`**.
   - **Modo 4 (`stock` — Existencias y Alertas de Reposición):**
     - Consulta `GET /inventario/existencias?id_bodega=${idBodegaActiva}` y `GET /inventario/alertas/reposicion`, mostrando tarjetas Stitch Light con filtro rápido `"Todas"` vs `"Bajo mínimo"` (`alertas`).

---

### 6.6. PAQUETE E — Auditoría Estática, Build `dev.v2`, Despliegue DEV y Certificación E2E

#### Tarea E.1 — Auditoría Estática Obligatoria (`scratch/verify_v2_full_static.cjs`)
Escribir y ejecutar un script Node que verifique en `ejecucion/pwa/src/views/v2` y `ejecucion/pwa/src/components/v2`:
1. `0` ocurrencias de `inAppCamera`, `abrirCamaraWebRTC` o `QrBarcodeScannerModal` (solo se permite `CameraModalV2` y `QrScannerModalV2`).
2. `0` ocurrencias de `'Firmado FES'`, `'OC-2026-0891'`, `'Camilo Araya'`, `'OT #104'` o `listaMuestra`.
3. `0` ocurrencias de clases oscuras `bg-slate-950`, `bg-slate-900`, `bg-zinc-900`, `dark:bg-`.
4. `0` ocurrencias del emoji prohibido `\uD83C\uDFD7` en todo `ejecucion/pwa/src/` y `ejecucion/backend_remoto/src/`.
5. Existencia de `QrScannerModalV2.vue`, `TallerHomeV2.vue`, `TallerOtDetalleV2.vue` y `BodegaV2.vue`.
Debe imprimir **`V2_FULL_STATIC_ERRORS: 0`**.

#### Tarea E.2 — Compilación Limpia y Despliegue Rápido SFTP a DEV
1. En PowerShell 5.1:
   `Set-Location "ejecucion\pwa"; Remove-Item -Recurse -Force "dist" -ErrorAction SilentlyContinue; npm run build:dev:v2` (debe finalizar con `DONE Build complete`, exit `0`).
2. Ejecutar `node "C:\Users\sgaja\.gemini\antigravity\brain\cad69202-80e9-4337-b1e1-833df7413dce\scratch\deploy_pwa_dev_v2_sftp.cjs"` subiendo los chunks a `/var/www/html/pwa-gsp-dev-v2/` y confirmando `HTTPS index.html: 200 | Cache-Control: no-store`.

#### Tarea E.3 — Certificación E2E de Endpoints Taller + Bodega + Operaciones en DEV (`scratch/verify_v2_taller_bodega_api.cjs`)
Verificar contra `https://servidor.leanglobal.cl/lg-gsp-dev/api`:
1. Todos los 11 checks de Operaciones/Patio/Cotizador (`servicios-ventana`, `viajes/pwa-v2/*`, `reports/pwa-v2/guardar-unificado`, `plan-izaje/guardar`, `acta-plataforma`, `patio/equipos`, `express/catalogo`) → `200 OK`.
2. `GET /mantenimiento/ots` → `200 OK`.
3. `GET /mantenimiento/flota/radar` → `200 OK`.
4. `GET /mantenimiento/tecnicos` → `200 OK`.
5. `GET /inventario/bodegas` → `200 OK`.
6. `GET /inventario/ubicaciones?id_bodega=1` → `200 OK`.
7. `GET /inventario/productos` → `200 OK`.
8. `GET /inventario/existencias` → `200 OK`.

#### Tarea E.4 — Certificación Visual Móvil `390×844` con Subagente `browser` (`Model: "flash"`)
Invocar `browser` (`Model: "flash"`) en `https://servidor.leanglobal.cl/pwa-gsp-dev-v2/index.html?cb=<timestamp>` (`390×844`) verificando:
1. **Barra inferior (`BottomNavV2`):** Con usuario Admin (`Sergio Gajardo`), muestra los iconos alineados sin desborde horizontal: `Operaciones`, `Patio`, `Taller`, `Bodega`, `Cotizador`, `Pendientes`.
2. **Taller V2 (`#/v2/taller` y `#/v2/taller/ot/:id`):** 100% Stitch Light (cero tarjetas oscuras), abre modal `"Nueva OTM"`, abre `<QrScannerModalV2>` en Stitch Light, y en el detalle de una OTM el modal `"Cerrar y Liberar Equipo"` **NO** pide PIN FES.
3. **Bodega V2 (`#/v2/bodega`):** 100% Stitch Light, muestra productos reales de `/inventario/productos` (cero `OT #104` / `Camilo Araya`), cambia entre `Consulta`, `Despacho OTM`, `Recepción` y `Alertas Stock` con `0` errores de consola y `0` errores HTTP `404`/`500`.

---

### 6.7. Protocolo Determinista para el Posterior Pase a Producción (Ejecutar SOLO tras Orden Explícita del Usuario)

Una vez certificado el Paquete E en `dev-v2` y recibida la autorización explícita del usuario para pasar a Producción:

1. **Respaldos de Rollback (< 30s) en `138.255.103.18`:**
   - Respaldar `/var/www/html/pwa-gsp-prod` → `/var/www/html/pwa-gsp-prod_backup_YYYYMMDD_HHMM`.
   - Respaldar los **11 archivos** de la Sección A de `130_manifest_despliegue_v2.md` desde el directorio productivo de `PM2 13` hacia `/tmp/backup_gsp_prod_backend_YYYYMMDD_HHMM/`.
   - Verificar permisos `chown -R nodeadmin:nodeadmin /u05/LeanDocs/GSP/prod && chmod -R 775 /u05/LeanDocs/GSP/prod`.
2. **Merge Quirúrgico sobre Backend PROD (`PM2 13`):**
   - Descargar los 11 archivos vivos de `PM2 13`, fusionar únicamente los bloques aditivos V2 (igual que en `merge_and_deploy_viajes_dev.cjs`, sin pisar cambios productivos recientes), validar `node -c`, subir y ejecutar `su - nodeadmin -c "pm2 restart 13"`.
3. **Frontend PROD (`/pwa-gsp-prod/`) y Nginx PROD:**
   - Agregar `VUE_APP_PWA_V2=true` en `ejecucion/pwa/.env.production`.
   - Verificar en Nginx que `/pwa-gsp-prod/index.html` y `/pwa-gsp-prod/service-worker.js` sirvan `Cache-Control: no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0`.
   - Ejecutar `npm run build` en `ejecucion/pwa` y subir `dist/` a `/var/www/html/pwa-gsp-prod/`.
4. **Smoke Test en Producción:**
   - Confirmar `pm2 status 13` (`online`), `200 OK` en los endpoints GET de `/lg-gsp-prod/api` y carga móvil `390×844` de `https://servidor.leanglobal.cl/pwa-gsp-prod/`.


---

## 7. Plan de Ejecución Detallado Absoluto (Modelo Liviano): Eliminación de Borradores Manuales, Auto-Respaldo Invisible, Envío Directo Upsert y Blindaje UX/RBAC de Barra Inferior

> **Propósito de esta sección:** Entregar una especificación auto-contenida, determinista y sin ambigüedad para que un modelo liviano (`Hydrogen Medium` / `Flash`) ejecute el endurecimiento post-cutover de terreno sobre la PWA `v2.0.0`, eliminando por completo la confusión operativa de `"Guardar borrador"` detectada con operadores no tecnológicos en faena (caso real OT `#GSP-2611-00006` Inarco), blindando el menú contextual de `BottomNavV2` en Android Chrome y purgando residuos RBAC de `localStorage` para que operadores puros (`GSP_EJEC`) vean únicamente sus 2 pestañas (`Operaciones` y `Pendientes`).

### 7.1. Principios de Diseño Innegociables (Contrato de Terreno)

1. **Cero Concepto de "Borrador" Visible para el Usuario:**
   - Un operador de grúa o chofer en faena **no tiene por qué distinguir** entre "base de datos local del celular" y "servidor central".
   - Se elimina el botón secundario **`"Guardar borrador"`** de `HojaLayoutV2.vue` (quedando **un único botón primario de ancho completo `w-full min-h-[52px]`** en el pie fijo de todas las hojas operativas).
   - Se eliminan todas las menciones y secciones visibles de borradores:
     - Fuera el banner amarillo `"Quedó a medias · Continuar borrador"` y la píldora `"Borrador"` en `MisServiciosV2.vue`.
     - Fuera la píldora `"Borrador"` en `DetalleOtV2.vue`.
     - Fuera la sección 3 `"Borradores sin terminar"` en `PendientesV2.vue`.
     - `totalPendingCount` en `syncV2.js` pasa a ser **`computed(() => outboxCount.value)`** (jamás suma `draftsCount`), eliminando la contradicción donde la cabecera decía `"En línea · Al día"` (verde) mientras la pestaña inferior `Pendientes` marcaba un badge naranja `1` por un borrador local que nunca iba a subir solo.
2. **Todo Botón Primario Encola Directamente al Servidor (`INSERT` o `UPDATE` Upsert Transparente):**
   - Cada vez que el operador presiona el único botón primario de una hoja (sea un avance parcial de mañana `PARCIAL_INICIO` en `ReportDiarioV2.vue` → `"Guardar Inicio de Jornada"`, o el cierre de tarde `COMPLETO_CIERRE` → `"Firmar y Enviar Report"`, o cualquier formulario de Viaje, Combustible, AST, Plan de Izaje, Acta o Patio), el registro **pasa directo a `store_outbox`**.
   - Si el teléfono tiene señal, el motor `incrementalOutboxEngine.js` lo sube de inmediato (`HTTP 200`, ejecutando `INSERT` o `UPDATE` idempotente en PostgreSQL y quedando visible al instante para Control de Gestión / Yiara).
   - Si el teléfono está en zona muerta sin señal, queda en `store_outbox` (`"Guardado · 1 en cola"`) y **se transmite solo en segundo plano** apenas vuelve el 4G/Wi-Fi, sin pedirle ninguna acción extra al trabajador.
3. **Auto-Respaldo Silencioso Invisible (`Silent Crash/Call Recovery`) en Segundo Plano:**
   - La tabla IndexedDB `store_drafts` **no se elimina a nivel técnico**, sino que se transforma en un **buffer invisible de recuperación ante interrupciones** (llamada telefónica entrante, cierre accidental de pestaña o batería agotada a mitad de llenado).
   - Cada una de las 9 hojas operativas guarda silenciosamente un snapshot con debounce (`650 ms`) mediante `syncStore.saveSilentRecovery(...)` cuando el usuario escribe o captura una foto/firma (siempre que `!readonly && !submitting && !isUploadingLocked`), **sin mostrar toasts, sin mostrar badges `"Borrador"`, ni alterar contadores**.
   - Si el operador sale a mitad de llenado sin presionar el botón primario y vuelve a entrar a esa misma acción, la hoja hidrata silenciosamente lo que llevaba escrito y sus fotos (`Blob`s), permitiéndole terminar y presionar el botón único de envío. Al encolarse en `store_outbox` (`queueOperation` / `replaceQueuedOperation`), `deleteDraftV2(op.draft_key)` limpia automáticamente el buffer silencioso.
4. **Cero Menú Contextual de Enlace (`<a>`) en `BottomNavV2.vue`:**
   - Ningún ítem de la barra inferior puede renderizarse como `<router-link>` (`<a href="...">`), porque en Android Chrome mantener el dedo 400 ms encima dispara el popup nativo `"Copiar dirección del vínculo / Abrir en el navegador Chrome"`. Todos los ítems deben ser `<button type="button">` con `@click="navegarA(...)"`, `@contextmenu.prevent` y `select-none` (`-webkit-touch-callout: none`).
5. **Purga y Aislamiento Estricto RBAC por `id_user` Activo:**
   - Ningún residuo de `localStorage` (`perfil.ID_ROL`, `userDetail.id_rol`, `rolesIds`, `rolesNames`) de sesiones previas o de PWA V1 puede contaminar `usePermisosV2.js`. Tanto en `LoginV2.vue` como en `App.vue` (al resolver `/servicio/leanglobal/obtenerUsuariosRoles` + `/servicio/leanglobal/obtenerRoles`), se sobrescriben `rolesIds` y `rolesNames` exclusivamente con los roles del `id_user` autenticado y se emite el evento global `window.dispatchEvent(new Event('gsp:roles-updated'))` para que `BottomNavV2` y `AppHeaderV2` reaccionen al instante.
6. **Restricciones Constitucionales de Ejecución:**
   - **PROHIBICIÓN ABSOLUTA** del emoji de grúa de construcción (`\uD83C\uDFD7`) en cualquier archivo, comentario, log o commit.
   - **Cero modificaciones de Backend:** Los endpoints `/pwa-v2/*` en DEV (`PM2 10`) y PROD (`PM2 13`) ya soportan upsert idempotente (`PARCIAL_INICIO` / `COMPLETO_CIERRE` con `dia_correlativo` dinámico y `client_uuid`). Todo este plan interviene únicamente Frontend PWA (`ejecucion/pwa/`) y el manual estático (`ejecucion/frontend/public/manual_operador_terreno_gsp.html`).
   - En Windows PowerShell 5.1 **no usar `&&` ni `rg`**; encadenar con `;` verificando `$LASTEXITCODE` y usar scripts Node `.cjs` o `Select-String`.

---

### 7.2. Mapa de Paquetes de Trabajo (Ejecución Secuencial o Swarm Coordinado)

| Paquete | Alcance Exacto | Archivos a Modificar | Dependencias |
| :--- | :--- | :--- | :--- |
| **PAQUETE F1** | Store `syncV2`, eliminación del botón `"Guardar borrador"` en `HojaLayoutV2` y eliminación de UI de borradores en `MisServiciosV2`, `DetalleOtV2` y `PendientesV2` | `ejecucion/pwa/src/store/syncV2.js`<br>`ejecucion/pwa/src/components/v2/HojaLayoutV2.vue`<br>`ejecucion/pwa/src/views/v2/PendientesV2.vue`<br>`ejecucion/pwa/src/views/v2/MisServiciosV2.vue`<br>`ejecucion/pwa/src/views/v2/DetalleOtV2.vue` | Ninguna |
| **PAQUETE F2** | Auto-respaldo invisible debounced (`650 ms`) y limpieza de `@save-draft` en las 9 hojas operativas + `CotizadorExpressV2` | `ejecucion/pwa/src/views/v2/ReportDiarioV2.vue`<br>`ejecucion/pwa/src/views/v2/InicioViajeV2.vue`<br>`ejecucion/pwa/src/views/v2/TerminoViajeV2.vue`<br>`ejecucion/pwa/src/views/v2/CargaCombustibleV2.vue`<br>`ejecucion/pwa/src/views/v2/AstV2.vue`<br>`ejecucion/pwa/src/views/v2/PlanIzajeV2.vue`<br>`ejecucion/pwa/src/views/v2/VisitaTerrenoV2.vue`<br>`ejecucion/pwa/src/views/v2/ActaEntregaRetiroV2.vue`<br>`ejecucion/pwa/src/views/v2/PatioV2.vue`<br>`ejecucion/pwa/src/views/v2/CotizadorExpressV2.vue` | Requiere `saveSilentRecovery` de **F1** |
| **PAQUETE F3** | Blindaje táctil de `BottomNavV2.vue` (`<button>` sin long-press link menu) + purga estricta RBAC en `LoginV2.vue`, `App.vue` y `usePermisosV2.js` | `ejecucion/pwa/src/components/v2/BottomNavV2.vue`<br>`ejecucion/pwa/src/composables/usePermisosV2.js`<br>`ejecucion/pwa/src/views/v2/LoginV2.vue`<br>`ejecucion/pwa/src/App.vue` | Independiente de F1/F2 |
| **PAQUETE F4** | Actualización del Manual del Operador (`manual_operador_terreno_gsp.html`), auditoría estática, build `dev.v2`, certificación visual `390×844` en DEV V2 y preparación de pase autorizado a PROD | `ejecucion/frontend/public/manual_operador_terreno_gsp.html`<br>`scratch/verify_spec130_sec7_static.cjs` | Requiere **F1 + F2 + F3** |

---

### 7.3. PAQUETE F1 — Motor `syncV2`, Pie Único en `HojaLayoutV2` y Eliminación Total de UI de Borradores

#### Tarea F1.1 — `ejecucion/pwa/src/store/syncV2.js`
1. **Contador de pendientes exclusivo para Outbox real:**
   - En la línea 32, cambiar:
     ```js
     const totalPendingCount = computed(() => outboxCount.value + draftsCount.value)
     ```
     por:
     ```js
     const totalPendingCount = computed(() => outboxCount.value)
     ```
2. **Método `saveSilentRecovery(draft)` sin recarga ruidosa de UI:**
   - Agregar la función asíncrona:
     ```js
     async function saveSilentRecovery (draft) {
       if (!draft || (!draft.draft_key && !draft.action_key)) return null
       try {
         return await saveDraftV2(draft)
       } catch (err) {
         console.warn('[syncV2] Aviso en auto-respaldo silencioso:', err)
         return null
       }
     }
     ```
   - Mantener `saveDraft` apuntando internamente a `saveSilentRecovery` por retrocompatibilidad (sin llamar a `refreshState()` para no ensuciar vistas reactivas), mantener `loadDraft(draftKey)` (`getDraftV2(draftKey)`) y `removeDraft(draftKey)` (`deleteDraftV2(draftKey)`), y exportar `saveSilentRecovery` en el objeto `return` del store.
   - En `refreshState()`, ya no es necesario poblar `draftItems.value` con `getAllDraftsV2()` para mostrarlos en UI: dejar `draftItems.value = []` y consultar solo `const q = await getPendingOutboxV2(); outboxItems.value = q` (esto además acelera `refreshState()` en móviles de gama media al no deserializar `Blob`s de `store_drafts` en cada cambio de pantalla).

#### Tarea F1.2 — `ejecucion/pwa/src/components/v2/HojaLayoutV2.vue`
1. **Eliminar el botón `"Guardar borrador"` del `<footer>` (líneas 118–126):**
   - Dejar dentro de `<div class="max-w-md mx-auto flex items-center">` **únicamente** el botón primario de envío ocupando el 100% del ancho (`w-full min-h-[52px] px-5 rounded-2xl bg-[#161E70] text-white text-sm font-extrabold flex items-center justify-center gap-2 disabled:opacity-50 active:scale-[0.99]`).
2. **Cambiar el default de `hideDraftButton` a `true`:**
   - Mantener las props `savingDraft` y `hideDraftButton: { type: Boolean, default: true }` en `defineProps` solo para no romper bindings residuales, pero **no renderizar ningún botón de borrador** bajo ninguna condición.

#### Tarea F1.3 — `ejecucion/pwa/src/views/v2/PendientesV2.vue`
1. **Condición de estado vacío (línea 9):**
   - Cambiar `v-if="uploadingItems.length === 0 && waitingItems.length === 0 && draftItems.length === 0"` por:
     ```html
     v-if="uploadingItems.length === 0 && waitingItems.length === 0"
     ```
   - Cambiar el texto del estado vacío (línea 12) a:
     ```text
     No hay envíos pendientes en cola. Todo está al día.
     ```
2. **Eliminar por completo la Sección 3 `"Borradores sin terminar"` (líneas 99–128) y `const draftItems` (línea 148):**
   - `PendientesV2.vue` queda dedicada única y exclusivamente a operaciones reales en tránsito hacia el servidor: **1. `Subiendo ahora`** y **2. `En cola de envío`** (con su botón `"Reintentar ahora"`).

#### Tarea F1.4 — `ejecucion/pwa/src/views/v2/MisServiciosV2.vue`
1. **Eliminar el banner amarillo `"Quedó a medias · Continuar borrador"` (líneas 62–87)**, el `computed` `latestDraft` (líneas 241–244) y la función `continuarBorrador` (líneas 317–324).
2. **Eliminar el badge `"Borrador"` de `otSyncBadge(ot)` (líneas 296–299):**
   - `otSyncBadge(ot)` solo debe retornar estado cuando la OT tiene un ítem real en `syncStore.outboxItems` (`Subiendo` / `En cola`) o estado real del servidor (`Cerrado desde Web` / `Enviado` / `En curso`: agregar `if (repToday?.estado === 'EN_CURSO') return { text: 'Jornada en curso', icon: 'mdi-play-circle-outline', cls: 'bg-[#DBEAFE] text-[#00174B]' }`).

#### Tarea F1.5 — `ejecucion/pwa/src/views/v2/DetalleOtV2.vue`
1. **Eliminar el retorno `"Borrador"` en `badgeForAction(actionKey)` (líneas 225–228):**
   - `badgeForAction(actionKey)` solo consulta `syncStore.outboxItems` (`Subiendo...` o `En cola`), más los estados de servidor ya existentes en `visibleActions` (`En curso`, `Cerrada`, `Registrado`, etc.).

---

### 7.4. PAQUETE F2 — Auto-Respaldo Invisible (`650 ms`) y Etiquetas Claras en las 9 Hojas Operativas + Cotizador

#### Patrón Estándar Obligatorio para las 9 Hojas con `<HojaLayoutV2>`
En cada una de las 9 vistas listadas abajo:
1. **En `<template>`:**
   - Quitar `:saving-draft="..."` y `@save-draft="..."` de `<HojaLayoutV2>`.
2. **En `<script setup>`:**
   - Importar `watch` y `onBeforeUnmount` desde `'vue'` (si aún no están importados).
   - Declarar `let autoSaveTimer = null` y `const hydratedReady = ref(false)` (activar `hydratedReady.value = true` al finalizar `onMounted` / hidratación inicial para no sobrescribir con vacío antes de hidratar).
   - Reemplazar la función manual `saveDraft` / `handleSaveDraft` / `onSaveDraft` / `guardarBorrador` (eliminando `feedbackSuccess.value = 'Borrador guardado...'` y `savingDraft.value = true`) por una función silenciosa `persistSilentRecovery()` invocada desde un helper `scheduleSilentRecovery()`:
     ```js
     function scheduleSilentRecovery () {
       if (!hydratedReady.value || submitting.value || isUploadingLocked.value) return
       if (autoSaveTimer) clearTimeout(autoSaveTimer)
       autoSaveTimer = setTimeout(() => {
         persistSilentRecovery()
       }, 650)
     }

     onBeforeUnmount(() => {
       if (autoSaveTimer) {
         clearTimeout(autoSaveTimer)
         autoSaveTimer = null
       }
     })
     ```
   - `persistSilentRecovery()` llama a `await syncStore.saveSilentRecovery({ draft_key, id_proyecto, ot_code, action_key, target_date, label, route_path, payload, blobs })` con exactamente el mismo `payload` y `blobs` que antes armaba el guardado manual, **solo si el usuario ya ingresó algún dato o foto** (no guardar cascarones 100% vacíos) y siempre que `!hasExistingQueued.value` (si ya hay un registro en `store_outbox`, la fuente de verdad es `existingItem` en `store_outbox` hasta que el usuario confirme reemplazarlo con el botón primario).
   - En `onMounted`, **invertir la prioridad de hidratación cuando existe `existingItem` en Outbox**:
     1. Primero: si existe `existingItem` (`store_outbox`), hidratar desde `existingItem` (porque es un envío real confirmado por el usuario pendiente de subir).
     2. Segundo: si no hay `existingItem`, revisar `const draft = await syncStore.loadDraft(draftKey)`; si existe, hidratar silenciosamente los campos y `Blob`s para que el operador retome exactamente donde quedó si lo interrumpió una llamada.
     3. Tercero: datos de servidor / plantilla semilla.

#### Detalle Específico por Archivo del Paquete F2

1. **`ejecucion/pwa/src/views/v2/ReportDiarioV2.vue`:**
   - Quitar `:saving-draft="savingDraft"` y `@save-draft="handleSaveDraft"` de `<HojaLayoutV2>`.
   - Mejorar `primaryButtonLabel` (líneas 829–833) para que sea inequívoco para el operador:
     ```js
     const primaryButtonLabel = computed(() => {
       return isModoCierre.value
         ? 'Firmar y Enviar Report Diario'
         : 'Guardar Inicio de Jornada'
     })
     ```
   - **Cero Bloqueos por Firma o Datos de Mandante (`upload-what-you-have`, `2026-12-28`):**
     - `isModoCierre` solo es `true` cuando el operador ingresó **tanto** `hora_termino` (`HH:MM`) **como** `horometro_termino`. Si tocó cualquier otro campo de Sección B/C sin completar el término, el botón azul envía `PARCIAL_INICIO` igual sin bloquear.
     - En `executeSubmit()`, se **eliminan** los bloqueos obligatorios por falta de firma manuscrita (`firmaCliente`), falta de `cliente_nombre`, falta de `cliente_rut` y falta de `motivo_sin_firma_cliente`. Si no hay firma o datos de cliente, el Report se envía tal cual al servidor (`COMPLETO_CIERRE` con `contingencia_sin_firma: true` implícito si no hay firma).
     - En `showError(msg)` (que solo aplica a los 2 controles mínimos reales: hora/horómetro inicial inválido o `horometro_termino < horometro_inicio`), ejecutar `window.scrollTo({ top: 0, behavior: 'smooth' })` para que el banner rojo siempre quede visible y el botón azul jamás parezca inactivo.
     - *(Ambos modos ya ejecutan `enqueueReportOperation('PARCIAL_INICIO')` o `enqueueReportOperation('COMPLETO_CIERRE')` directo contra `POST /reports/pwa-v2/guardar-unificado`, haciendo `INSERT` o `UPDATE` en el servidor apenas haya señal y limpiando `draftKey` al encolar).*
   - Observar con `watch([() => ({ ...form }), fotoInicio, fotoTermino, firmaCliente, horaIniH, horaIniM, horaFinH, horaFinM], scheduleSilentRecovery, { deep: true })` mientras `!isDisabled.value`.

2. **`ejecucion/pwa/src/views/v2/InicioViajeV2.vue`:**
   - Quitar `:saving-draft="savingDraft"` y `@save-draft="saveDraft"`.
   - `submit-label="Registrar Inicio de Viaje"`.
   - `watch(form, scheduleSilentRecovery, { deep: true })` guardando en `syncStore.saveSilentRecovery` cuando `form.km_inicial || form.horometro_inicial || form.observacion || form.foto_odometro?.blob || form.foto_horometro?.blob`.

3. **`ejecucion/pwa/src/views/v2/TerminoViajeV2.vue`:**
   - Quitar `:saving-draft="savingDraft"` y `@save-draft="saveDraft"`.
   - `submit-label="Registrar Término de Viaje"`.
   - `watch(form, scheduleSilentRecovery, { deep: true })` guardando cuando `form.km_final || form.horometro_final || form.obs_termino || form.foto_odometro?.blob || form.foto_horometro?.blob`.

4. **`ejecucion/pwa/src/views/v2/CargaCombustibleV2.vue`:**
   - Quitar `:saving-draft="savingDraft"` y `@save-draft="saveDraft"`.
   - `submit-label="Guardar Carga de Combustible"` (o mantener etiqueta primaria actual).
   - `watch(form, scheduleSilentRecovery, { deep: true })` guardando cuando `form.litros || form.monto || form.odometro || form.horometro || form.foto_voucher?.blob || form.foto_tablero?.blob`.

5. **`ejecucion/pwa/src/views/v2/AstV2.vue`:**
   - Quitar `:saving-draft="savingDraft"` y `@save-draft="onSaveDraft"`.
   - `watch([bodyExec, mediaMap], scheduleSilentRecovery, { deep: true })`.

6. **`ejecucion/pwa/src/views/v2/PlanIzajeV2.vue`:**
   - Quitar `:saving-draft="savingDraft"` y `@save-draft="guardarBorrador"`.
   - `watch([form, firmaResponsable], scheduleSilentRecovery, { deep: true })`.

7. **`ejecucion/pwa/src/views/v2/VisitaTerrenoV2.vue`:**
   - Quitar `:saving-draft="savingDraft"` y `@save-draft="onSaveDraft"`.
   - `watch([bodyExec, mediaMap], scheduleSilentRecovery, { deep: true })` mientras `!isReadonly.value`.

8. **`ejecucion/pwa/src/views/v2/ActaEntregaRetiroV2.vue`:**
   - Quitar `:saving-draft="savingDraft"` y `@save-draft="guardarBorrador"`.
   - `watch([form, itemsChecklist, fotosMap, fotosAdicionales, firmaCliente], scheduleSilentRecovery, { deep: true })` mientras `!isReadonly.value`.

9. **`ejecucion/pwa/src/views/v2/PatioV2.vue`:**
   - Quitar `:saving-draft="savingDraft"` y `@save-draft="onSaveDraft"`.
   - `watch([tipoMovimiento, equipoSeleccionado, otReferencia, obsPorton, bodyExec, mediaMap], scheduleSilentRecovery, { deep: true })`.

10. **`ejecucion/pwa/src/views/v2/CotizadorExpressV2.vue`:**
    - Si existe botón secundario `"Guardar borrador"` en el wizard comercial, reemplazar su llamada `syncV2.saveDraft(...)` por auto-guardado silencioso `watch([pasoActual, modoCliente, form], ...)` vía `syncV2.saveSilentRecovery(...)` y ocultar cualquier botón manual `"Guardar borrador"` para mantener consistencia 100% en toda la app V2.

---

### 7.5. PAQUETE F3 — Blindaje Táctil de `BottomNavV2.vue` y Purga Estricta RBAC (`usePermisosV2.js`, `LoginV2.vue`, `App.vue`)

#### Tarea F3.1 — `ejecucion/pwa/src/components/v2/BottomNavV2.vue` (Cero Popup Contextual en Android Chrome)
1. Reemplazar los **6 `<router-link to="...">...</router-link>`** por **`<button type="button">...</button>`**.
2. Importar `useRouter` junto a `useRoute` desde `'vue-router'`, instanciar `const router = useRouter()`, y crear:
   ```js
   function navegarA (path) {
     if (route.path !== path) {
       router.push(path)
     }
   }
   ```
3. En `<nav>` y en cada `<button type="button">`:
   - Agregar `@contextmenu.prevent` en `<nav>` y en cada `<button>`.
   - Agregar `@click="navegarA('/v2/...')"` en cada botón.
   - Agregar clases `select-none cursor-pointer bg-transparent border-0 outline-none` y estilo inline o bloque `<style scoped>`:
     ```css
     .gsp-bottom-nav,
     .gsp-bottom-nav button {
       -webkit-touch-callout: none;
       -webkit-user-select: none;
       user-select: none;
       -webkit-tap-highlight-color: transparent;
     }
     ```
   - De este modo, aunque el operador mantenga presionado el dedo 1 segundo sobre `Operaciones` o `Pendientes`, Android Chrome **jamás** abrirá el menú `"Copiar dirección del vínculo / Abrir en el navegador Chrome"` porque ya no existe ningún elemento `<a href>` en el DOM de la barra inferior.

#### Tarea F3.2 — `ejecucion/pwa/src/views/v2/LoginV2.vue` (Limpieza Total de Residuos V1 al Autenticar)
1. En `completarLoginBackend` (líneas 288–293), asegurar resolución robusta de `u` e `id_user`:
   ```js
   const email = res.data?.user?.email || res.data?.email || ''
   const authRes = email ? await apiAxios.post('/auth/users/email', { email }).catch(() => null) : null
   const rawFromEmail = Array.isArray(authRes?.data)
     ? authRes.data[0]
     : (authRes?.data?.user || authRes?.data?.data?.[0] || authRes?.data)
   const u = (rawFromEmail && typeof rawFromEmail === 'object' && (rawFromEmail.id_user || rawFromEmail.email))
     ? { ...(res.data?.user || {}), ...rawFromEmail }
     : (res.data?.user || { email })
   ```
2. En `guardarSesionLocal(token, userDetail)` (líneas 180–199):
   - **Antes** de escribir `perfil` y `userDetail`, limpiar explícitamente cualquier residuo previo de roles en `localStorage`:
     ```js
     localStorage.removeItem('rolesIds')
     localStorage.removeItem('rolesNames')
     ```
   - Al guardar `userDetail` limpio en `localStorage` y `userDetailStore.userDetail`, clonar sin campos heredados `ID_ROL`, `id_rol`, `NOMBRE_ROL`, `roles`, `rolesIds`, `rolesNames` salvo que provengan de la tabla oficial `obtenerUsuariosRoles` en `sincronizarRolesUsuario(idUser)`.
3. En `sincronizarRolesUsuario(idUser)` (líneas 158–178):
   - Incluso si `delUsuario` resulta vacío (`[]`), escribir `localStorage.setItem('rolesIds', '[]')` y `localStorage.setItem('rolesNames', '[]')`, y al finalizar emitir:
     ```js
     if (typeof window !== 'undefined') {
       window.dispatchEvent(new Event('gsp:roles-updated'))
     }
     ```

#### Tarea F3.3 — `ejecucion/pwa/src/App.vue` (Sincronización Continua de Roles Reales para Sesiones Ya Abiertas)
1. Muchos operadores en terreno (como José Soto) ya tienen sesión iniciada y no pasan por `LoginV2.vue` al recargar la app. En `App.vue`, `onMounted` ya ejecuta `await Promise.all([obtenerUsuariosRoles(), obtenerRoles()])` y calcula `userRolesList` filtrando estrictamente `String(r.id_user) === String(idUser)` (líneas 442–489).
2. Agregar un `watch` en `App.vue` inmediatamente después de `userRolesList`:
   ```js
   watch(
     [userRolesList, () => roles.value.length, () => rolesNombres.value.length, () => userDetailStore.userDetail?.id_user],
     ([lista, totalAsignaciones, totalCatalogoRoles, idUser]) => {
       if (!idUser || totalAsignaciones === 0 || totalCatalogoRoles === 0) return
       try {
         const cleanIds = lista.map((r) => Number(r.id_rol)).filter((n) => Number.isFinite(n) && n > 0)
         const cleanNames = lista.map((r) => String(r.name_rol || '').trim()).filter(Boolean)
         localStorage.setItem('rolesIds', JSON.stringify(cleanIds))
         localStorage.setItem('rolesNames', JSON.stringify(cleanNames))

         // Limpiar ID_ROL / NOMBRE_ROL legacy de perfil si no pertenecen a cleanIds (salvo admin por email)
         const rawPerfil = localStorage.getItem('perfil')
         if (rawPerfil) {
           const pf = JSON.parse(rawPerfil)
           if (pf && pf.ID_ROL && !cleanIds.includes(Number(pf.ID_ROL))) {
             delete pf.ID_ROL
             delete pf.id_rol
             delete pf.NOMBRE_ROL
             delete pf.NOMBRE_PERFIL
             delete pf.roles
             delete pf.rolesIds
             delete pf.rolesNames
             localStorage.setItem('perfil', JSON.stringify(pf))
           }
         }
         window.dispatchEvent(new Event('gsp:roles-updated'))
       } catch (e) {
         console.warn('[App] Aviso sincronizando roles locales:', e)
       }
     },
     { immediate: true }
   )
   ```
   *(Efecto inmediato en producción: apenas el teléfono de José Soto o cualquier otro operador con sesión abierta cargue el nuevo bundle, `App.vue` sobrescribirá cualquier `rolesIds`/`perfil.ID_ROL` basura de V1 con `[2, 34]` = `['USR-CONSENT', 'GSP_EJEC']` y colapsará instantáneamente la barra inferior a solo 2 botones amplios: `Operaciones` y `Pendientes`).*

#### Tarea F3.4 — `ejecucion/pwa/src/composables/usePermisosV2.js` (Listener Reactivo `gsp:roles-updated` y Precedencia de `rolesIds` Oficiales)
1. En `usePermisosV2()` (`onMounted` / `onBeforeUnmount`, líneas 268–280):
   - Suscribir y desuscribir `window.addEventListener('gsp:roles-updated', bumpTick)` además de `'storage'` y `'focus'`.
2. En `collectRoleTokens(sourceUd)` (líneas 104–160):
   - Si `localStorage.getItem('rolesIds')` existe y es un JSON array válido (ej. `[2, 34]`), usarlo como **fuente autoritativa exclusiva de IDs y nombres** (`rolesIds` + `rolesNames`) e **ignorar** campos sueltos legacy `perfil.ID_ROL`, `perfil.NOMBRE_ROL`, `storedUd.id_rol`, `storedUd.nombre_rol` que `usePermisosCotizador.js` V1 haya podido autocurar o dejar pegados en el pasado. Solo leer `perfil.ID_ROL` / `ud.id_rol` como fallback cuando `localStorage.getItem('rolesIds')` sea `null`.
   - Además, verificar en `App.vue` que `esAdminOComercial` (que llama a `verificarEsAdminOComercial` de V1) **no se ejecute o no mute `localStorage.perfil`** cuando `isPwaV2.value === true` (o proteger `esAdminOComercial` con `if (isPwaV2.value) return false`), evitando cualquier interferencia entre helpers V1 y V2.

---

### 7.6. PAQUETE F4 — Actualización del Manual del Operador, Auditoría Estática, Certificación DEV V2 y Pase Autorizado a PROD

#### Tarea F4.1 — `ejecucion/frontend/public/manual_operador_terreno_gsp.html`
Actualizar los textos y prompts de voz (`es-CL`) donde antes se mencionaba `"Guardar borrador"` o `"Borradores sin terminar"`:
1. **FAQ `"¿Qué pasa si no tengo señal o queda un envío en Pendientes?"` (línea 470):**
   - Reemplazar la mención a `"Guardar borrador"` por: *"La APP funciona 100% offline y respalda automáticamente lo que vas escribiendo por si entra una llamada. Al presionar el botón principal de envío aunque no tengas señal, el registro queda seguro en la pestaña inferior **Pendientes** y se sube solo apenas vuelve el 4G/Wi-Fi."*
2. **Cartilla imprimible Paso 9 (línea 576):**
   - Cambiar `"Verifica registros guardados sin señal o borradores"` por `"Verifica registros guardados sin señal en cola de envío"`.
3. **Slide 2 (`Paso 2: Detalle de OT`, líneas 625 y 630):**
   - Quitar `"lo que está en borrador"` / `"si ya tiene borrador guardado"` y dejar `"En curso"`, `"En cola"` o `"Cerrada"`.
4. **Slide 3 (`Paso 3: Inicio de Viaje`, líneas 644 y 650):**
   - Quitar `"puedes Guardar borrador o"` y dejar directamente `"presionas el botón único Registrar Inicio de Viaje (sin PIN)"`.
5. **Slide 6 y Slide 7 (`Report Diario`, líneas 703, 709, 723, 729):**
   - Alinear el nombre exacto del botón único con `ReportDiarioV2.vue`: **`Guardar Inicio de Jornada`** en la mañana (que sube de inmediato el inicio a Control de Gestión) y **`Firmar y Enviar Report Diario`** al cierre de tarde.
6. **Slide 8 (`Regla de Oro`, línea 751):**
   - Cambiar `"puedes usar 'Guardar borrador' en la barra inferior..."` por: *"Mientras completas cualquier formulario, la app respalda automáticamente tus datos y fotos en segundo plano por si recibes una llamada antes de enviar."*
7. **Slide 9 (`Paso 9: Modo Offline y Cola de Pendientes`, líneas 758–769):**
   - Cambiar título a `"Paso 9: Modo Offline y Cola Automática de Pendientes"`, quitar `"Borradores sin terminar"` y explicar que la app muestra únicamente los envíos reales que están subiendo o esperando señal.

#### Tarea F4.2 — Auditoría Estática Obligatoria (`scratch/verify_spec130_sec7_static.cjs`)
Crear y ejecutar un script Node que verifique con `0` fallos:
1. `0` ocurrencias de la cadena `'Guardar borrador'` en `ejecucion/pwa/src/components/v2/`, `ejecucion/pwa/src/views/v2/` y `ejecucion/frontend/public/manual_operador_terreno_gsp.html`.
2. `0` ocurrencias de `'Borradores sin terminar'` y `'Continuar borrador'` en `ejecucion/pwa/src/views/v2/` y `ejecucion/frontend/public/manual_operador_terreno_gsp.html`.
3. `0` ocurrencias de `<router-link` en `ejecucion/pwa/src/components/v2/BottomNavV2.vue`.
4. Presencia de `saveSilentRecovery` en `ejecucion/pwa/src/store/syncV2.js` y `computed(() => outboxCount.value)` en `totalPendingCount`.
5. Presencia de `gsp:roles-updated` en `LoginV2.vue`, `App.vue` y `usePermisosV2.js`.
6. `0` ocurrencias del emoji prohibido `\uD83C\uDFD7` en todos los archivos tocados.
Debe imprimir **`SPEC130_SEC7_STATIC_ERRORS: 0`**.

#### Tarea F4.3 — Build Limpio y Despliegue a DEV V2 (`/pwa-gsp-dev-v2/`)
1. En PowerShell 5.1:
   ```powershell
   Set-Location "ejecucion\pwa"; Remove-Item -Recurse -Force "dist" -ErrorAction SilentlyContinue; npm run build:dev:v2
   ```
   Confirmar `DONE Build complete` con `0` errores ESLint / Webpack.
2. Desplegar `dist/` a `/var/www/html/pwa-gsp-dev-v2/` con:
   ```powershell
   node "C:\Users\sgaja\.gemini\antigravity\brain\cad69202-80e9-4337-b1e1-833df7413dce\scratch\deploy_pwa_dev_v2_sftp.cjs"
   ```

#### Tarea F4.4 — Certificación Visual Móvil `390×844` en DEV V2 (`browser` subagent, `Model: "flash"`)
Invocar `browser` (`Model: "flash"`) sobre `https://servidor.leanglobal.cl/pwa-gsp-dev-v2/index.html?cb=<timestamp>` en viewport `390×844` y certificar los **5 criterios de aceptación**:
1. **Prueba RBAC Operador Puro (`id_user = 100` / rol `[2, 34]` = `['USR-CONSENT', 'GSP_EJEC']`, correo `josesotojofre1@gmail.com`):**
   - Al inyectar sesión con residuos legacy falsos en `perfil.ID_ROL = 1` + `rolesIds = [2, 34]`, `usePermisosV2` / `App.vue` purgan el residuo y **`BottomNavV2` muestra única y exclusivamente 2 pestañas amplias sin truncamiento (`Operaciones` y `Pendientes`)**, ocultando `Patio`, `Taller`, `Bodega` y `Cotizador`.
2. **Prueba RBAC Admin (`sgajardo@leanglobal.cl`):**
   - Muestra las 6 pestañas habilitadas en `BottomNavV2`.
3. **Prueba Anti-Popup Contextual en `BottomNavV2`:**
   - Inspección DOM confirma `0` etiquetas `<a>` dentro de `nav[aria-label="Navegación principal"]` (100% `<button type="button">` con `user-select: none` y `@contextmenu.prevent`).
4. **Prueba Botón Único + Auto-Respaldo Silencioso:**
   - Al abrir `Inicio de Viaje` y `Report Diario`, el pie fijo muestra **1 solo botón azul de ancho completo** (`Registrar Inicio de Viaje` / `Guardar Inicio de Jornada` o `Firmar y Enviar Report Diario`), **cero** botón `"Guardar borrador"`.
   - Al escribir un horómetro, esperar `800 ms`, salir a `Detalle OT` y volver a entrar:
     - En `Mis Servicios`, `Detalle OT` y `Pendientes` **NO** aparece ningún banner `"Quedó a medias"`, ni píldora `"Borrador"`, ni badge naranja `1` en `Pendientes`.
     - Al reabrir el formulario, el horómetro digitado se restaura silenciosamente en el input.
5. **Prueba Envío Directo Upsert (`PARCIAL_INICIO` → `HTTP 200`):**
   - Al presionar `"Guardar Inicio de Jornada"` con conexión, se encola en `store_outbox`, sube inmediatamente con `HTTP 200` a `/lg-gsp-dev/api/reports/pwa-v2/guardar-unificado`, limpia el auto-respaldo silencioso y deja la app en `"En línea · Al día"` con `0` pendientes.

#### Tarea F4.5 — Compilación y Pase a Producción (`/pwa-gsp-prod/` + Manual Operador) — SOLO TRAS AUTORIZACIÓN DEL USUARIO
Una vez verificado `5/5 PASS` en DEV V2 y autorizado el despliegue a Producción por el usuario:
1. Respaldar `/var/www/html/pwa-gsp-prod/` en el servidor remoto.
2. Compilar bundle productivo en `ejecucion/pwa`:
   ```powershell
   Set-Location "ejecucion\pwa"; Remove-Item -Recurse -Force "dist" -ErrorAction SilentlyContinue; npm run build
   ```
3. Subir `dist/` a `/var/www/html/pwa-gsp-prod/` mediante `deploy_pwa_prod_sftp.cjs` y desplegar el manual actualizado mediante `deploy_manual_operador_sftp.cjs`.
4. Ejecutar smoke test read-only sobre `https://servidor.leanglobal.cl/pwa-gsp-prod/` confirmando `HTTP 200`, `Cache-Control: no-store` en `index.html` y carga limpia del nuevo bundle `v2.0.0`.


### 7.7. Auto-Actualización Real de Service Worker y Auto-Rescate Zero-Touch ante `ChunkLoadError` (`v2.0.2` / `REQ-1184`)

1. **Causa Raíz Documentada (`2026-12-28 14:38`):**
   - Un teléfono atrapado en un Service Worker antiguo (`app.06612a3b.js`) solicitó el chunk eliminado `/pwa-gsp-prod/js/554.1ee118b3.js`.
   - Al no existir ese archivo y tener Nginx `try_files $uri $uri/ /pwa-gsp-prod/index.html;`, el servidor respondió `200 OK` con `index.html` (`2481` bytes, `text/html`), provocando `ChunkLoadError` y congelando la pantalla sin permitir operar.
2. **Solución de Fondo en Frontend (`ejecucion/pwa/src/registerServiceWorker.js`):**
   - En `updated(registration)`: envía `SKIP_WAITING` al SW en espera y ejecuta recarga única segura (`sessionStorage`).
   - En `registered(registration)`: invoca `registration.update()` cada 10 minutos y en `visibilitychange` (`visible`).
   - En `controllerchange`: recarga una vez para activar inmediatamente la nueva versión.
   - En `window.addEventListener('unhandledrejection')`: si detecta `ChunkLoadError`, `Loading chunk` o `Failed to fetch dynamically imported module`, desregistra únicamente el Service Worker y recarga preservando intactos **`localStorage`** e **`IndexedDB` (`GSP_OFFLINE_DB_V2`)**.
3. **Solución Zero-Touch en Nginx PROD (`/etc/nginx/default.d/base.conf` + `/var/www/html/pwa-gsp-prod/sw-rescue.js`):**
   - Cualquier petición a `/pwa-gsp-prod/js/*.js` inexistente (`! -f`) responde con `sw-rescue.js` (`Content-Type: application/javascript; Cache-Control: no-store, no-cache, must-revalidate, max-age=0`).
   - `sw-rescue.js` desregistra únicamente el Service Worker antiguo y recarga la página una sola vez (controlado por `sessionStorage`), **sin tocar `localStorage` ni `IndexedDB` (`GSP_OFFLINE_DB_V2`)**.


### 7.8. Visualización Explícita de Rigger Asignado en Tarjetas de OT (`v2.0.3` / `REQ-1185`)

- En `MisServiciosV2.vue` y `DetalleOtV2.vue`, renderizar `Rigger: {{ ot.rigger_nombre }}` (con ícono `mdi-account-tie-outline`) inmediatamente debajo del operador cuando `ot.rigger_nombre` esté presente.
- Fuente de datos: `tpry_rel_persona` → `getServiciosVentanaPwaV2` → `pwaV2Service.js` (`id_user_rigger`, `rigger_nombre`).


### 7.9. `scrollTo` Universal de Errores en los 8 Formularios Restantes y Eliminación de Bloqueo de Firma en Acta (`v2.0.4` / `REQ-1186`)

1. **Error Siempre Visible en los 8 Formularios V2:**
   - Agregar `watch(feedbackError, (val) => { if (val && typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' }) })` en:
     `InicioViajeV2.vue`, `TerminoViajeV2.vue`, `CargaCombustibleV2.vue`, `AstV2.vue`, `PlanIzajeV2.vue`, `VisitaTerrenoV2.vue`, `ActaEntregaRetiroV2.vue` y `PatioV2.vue`.
   - Garantiza que ante cualquier validación pendiente, la pantalla suba suavemente hasta el banner rojo de error y el botón azul nunca parezca inactivo.
2. **Eliminación de Bloqueo de Firma en `ActaEntregaRetiroV2.vue`:**
   - Se elimina la validación bloqueante de firma manuscrita (`firmaCliente`) en `validarFormularioActa()`, permitiendo emitir el Acta de Entrega/Retiro sin bloquear al operador cuando no se cuente con firma en pantalla.
   - Se mantienen las fotos obligatorias en Viajes/Combustible/Acta y el límite normativo de seguridad `85%` en `PlanIzajeV2.vue`.


### 7.10. Plan de Cierre Integral `v2.0.5` (Modelo Liviano): Hidratación `Outbox > Respaldo` en 7 Hojas, Cero Bloqueos de Receptor en Acta, Renumeración `REQ-1184..1188`, Alineación DEV V2 + PROD y `git commit`

> **Alcance explícito acordado (`2026-12-28`):**
> - **NO tocar** `CotizadorExpressV2.vue` ni ningún archivo de backend.
> - **PROHIBICIÓN ABSOLUTA** del emoji de grúa (`\uD83C\uDFD7`).
> - En PowerShell 5.1 **no usar `&&` ni `rg`**; usar `;` + `$LASTEXITCODE` y scripts `.cjs`.

#### PAQUETE C1 — Eliminación de Bloqueos de Receptor en `ActaEntregaRetiroV2.vue`
En `ejecucion/pwa/src/views/v2/ActaEntregaRetiroV2.vue`, dentro de `validarFormularioActa()` (líneas 647–656):
1. Eliminar los 3 `if` bloqueantes de datos del receptor del cliente:
   - `if (!form.receptor_nombre || form.receptor_nombre.trim().length < 3)`
   - `if (!form.receptor_rut || form.receptor_rut.trim().length < 8)`
   - `if (!form.receptor_cargo || form.receptor_cargo.trim().length < 2)`
2. Mantener intactos únicamente: `numero_contrato` / `horometro_in` (en `entrega`), `horometro_out` (en `retiro`) y las fotografías 360°. Si el receptor no está presente en terreno, el acta se emite igual sin trabar al operador.

#### PAQUETE C2 — Prioridad de Hidratación `Outbox > Respaldo Silencioso` en las 7 Hojas Restantes
Objetivo: que al reabrir cualquier hoja con un envío real en `store_outbox`, **siempre** se hidrate primero desde `existingItem.value` / `queuedItem.value`, y solo si no existe en Outbox se hidrate desde `loadDraft(draftKey)`.

1. **`ejecucion/pwa/src/views/v2/TerminoViajeV2.vue` (`onMounted`, líneas 204–255):**
   - Invertir el orden del bloque `try`: evaluar primero `if (existingItem.value) { ... }` (copiando `payload` + `units` de `foto_odometro_llegada` y `foto_horometro_llegada`) y colocar `const draft = await syncStore.loadDraft(draftKey)` dentro del `else { ... }`.
2. **`ejecucion/pwa/src/views/v2/CargaCombustibleV2.vue` (`onMounted`, líneas 240–291):**
   - Invertir el orden del bloque `try`: evaluar primero `if (existingItem.value) { ... }` (copiando `payload` + `units` de `foto_voucher` y `foto_tablero`) y colocar `const draft = await syncStore.loadDraft(draftKey)` dentro del `else { ... }`.
3. **`ejecucion/pwa/src/views/v2/PlanIzajeV2.vue` (`onMounted`, líneas 382–416):**
   - Invertir el orden del bloque `try`: evaluar primero `if (existingItem.value) { ... }` (copiando `qp` + `uFir` `firma_supervisor_plan`) y colocar `const draft = await syncStore.loadDraft(draftKey.value)` dentro del `else { ... }`.
4. **`ejecucion/pwa/src/views/v2/ActaEntregaRetiroV2.vue` (`onMounted`, líneas 474–551):**
   - Invertir el orden del bloque `try`: evaluar primero `if (existingItem.value) { ... }` (copiando `qp` + `units` `slot_*` y `firma_cliente`) y colocar `const draft = await syncStore.loadDraft(draftKey.value)` dentro del `else { ... }`.
5. **`ejecucion/pwa/src/views/v2/AstV2.vue` (`hydrate()`, líneas 193–210):**
   - Antes de `const draft = await syncV2.loadDraft(draftKey.value)`, agregar:
     ```js
     if (queuedItem.value?.payload?.body_exec) {
       bodyExec.value = parseJsonObj(queuedItem.value.payload.body_exec, { segmentos: [] })
       for (const u of (queuedItem.value.units || [])) {
         if (u?.key && u?.blob instanceof Blob) {
           mediaMap[u.key] = { blob: u.blob, previewUrl: URL.createObjectURL(u.blob), id_doc: null }
         }
       }
       return
     }
     ```
6. **`ejecucion/pwa/src/views/v2/VisitaTerrenoV2.vue` (`hydrate()`, líneas 217–233):**
   - Antes de `const draft = await syncV2.loadDraft(draftKey.value)`, agregar el mismo bloque `if (queuedItem.value?.payload?.body_exec)` restaurando `bodyExec.value = parseBodyExec(queuedItem.value.payload.body_exec)` y los `Blob`s de `queuedItem.value.units` en `mediaMap`, seguido de `return`.
7. **`ejecucion/pwa/src/views/v2/PatioV2.vue` (`hydrate()`, líneas 599–629):**
   - Antes de `const draft = await syncV2.loadDraft(draftKey.value)`, agregar:
     ```js
     if (queuedItem.value?.payload?.body_exec) {
       const qp = queuedItem.value.payload
       if (qp.header_exec?.tipo_movimiento) tipoMovimiento.value = qp.header_exec.tipo_movimiento
       if (qp.header_exec?.ot_referencia !== undefined) otReferencia.value = qp.header_exec.ot_referencia
       if (qp.header_exec?.observacion_porton !== undefined) obsPorton.value = qp.header_exec.observacion_porton
       bodyExec.value = parseJsonObj(qp.body_exec, { segmentos: [] })
       for (const u of (queuedItem.value.units || [])) {
         if (u?.key && u?.blob instanceof Blob) {
           mediaMap[u.key] = { blob: u.blob, previewUrl: URL.createObjectURL(u.blob), id_doc: null }
         }
       }
       syncSegmentoPorton()
       return
     }
     ```

#### PAQUETE C3 — Saneamiento de Numeración `REQ-1184..1188` y Gobernanza `v2.0.5`
Resolver la colisión con el commit previo `82e0d66` (que ya utilizó `REQ-1183` para `v1.0.225`):
1. **`Gestión/tareas.md`:**
   - Renumerar las entradas PWA V2 de hoy (`28-Dic-2026`):
     - `v2.0.1` → **`REQ-1184`** (antes `REQ-1183`)
     - `v2.0.2` → **`REQ-1185`** (antes `REQ-1184`)
     - `v2.0.3` → **`REQ-1186`** (antes `REQ-1185`)
     - `v2.0.4` → **`REQ-1187`** (antes `REQ-1186`)
   - Agregar nueva entrada **`140. [REQ-1188]`** (`[x]`, `v2.0.5`, `SPEC-130 §7.10`): hidratación `Outbox > Respaldo` en las 7 hojas restantes, eliminación de bloqueos de receptor en `ActaEntregaRetiroV2.vue`, saneamiento `REQ-1184..1188`, alineación DEV V2 + PROD a `v2.0.5` y commit semántico.
2. **`RELEASE_LOG.md`:**
   - Alinear los códigos `REQ` de `v2.0.1`..`v2.0.4` a `REQ-1184`..`REQ-1187` y anteponer bloque formal **`## [PWA Terreno GSP] - Versión 2.0.5`** vinculado a **`REQ-1188`** (`SPEC-130 §7.10`).
3. **`ejecucion/pwa/package.json`:**
   - Incrementar `"version": "2.0.4"` → **`"version": "2.0.5"`**.

#### PAQUETE C4 — Auditoría, Alineación DEV V2 + PROD (`v2.0.5`), Sync BD y `git commit`
1. **Auditoría Estática:**
   - Ejecutar `verify_spec130_sec7_static.cjs` → **`SPEC130_SEC7_STATIC_ERRORS: 0`**.
   - Ejecutar `neon_independent_audit.cjs` → confirmar **`outboxBeforeDraft: true`** y **`hasScrollTo: true`** en las **9/9** hojas operativas (`ReportDiarioV2`, `InicioViajeV2`, `TerminoViajeV2`, `CargaCombustibleV2`, `AstV2`, `PlanIzajeV2`, `VisitaTerrenoV2`, `ActaEntregaRetiroV2`, `PatioV2`).
2. **Compilación y Despliegue DEV V2 (`v2.0.5`):**
   - `Set-Location "ejecucion\pwa"; Remove-Item -Recurse -Force "dist" -ErrorAction SilentlyContinue; npm run build:dev:v2` (exit `0`).
   - Ejecutar `deploy_pwa_dev_v2_sftp.cjs` (`PWA_V2_DEPLOY_OK`, `HTTPS 200`, `Cache-Control: no-store`).
3. **Compilación y Despliegue PROD (`v2.0.5`):**
   - `Set-Location "ejecucion\pwa"; Remove-Item -Recurse -Force "dist" -ErrorAction SilentlyContinue; npm run build` (exit `0`).
   - Ejecutar `deploy_pwa_prod_sftp.cjs` (`PWA_PROD_DEPLOY_OK`, `HTTPS 200`, `Cache-Control: no-store`).
4. **Sincronización BD (`sch_leangsp_prod`) y Smoke Test:**
   - Actualizar `tcfg_backlog` y `tcfg_releases` en `sch_leangsp_prod` con `REQ-1184..1188` y `v2.0.1..v2.0.5` (restaurando/respetando `REQ-1183` si corresponde).
   - Ejecutar `prod_cutover_step4_smoke_readonly.cjs` → **`PROD_SMOKE_ALL_OK: true` (`9/9 PASS`)**.
   - Re-ejecutar `neon_independent_audit.cjs` confirmando ambos entornos (`pwa-gsp-prod` y `pwa-gsp-dev-v2`) en **`v2.0.5`**.
5. **Git Checkpoint Local (Paso 5 de `.agents` — SIN `git push`):**
   - `git add -A` y `git commit -m "chore(release): PWA Terreno v2.0.5 — SPEC-130 §7 completo (REQ-1184..REQ-1188)"` en la rama `rediseno_app_ui`.
   - Verificar `git status --short` limpio (`0` pendientes).
