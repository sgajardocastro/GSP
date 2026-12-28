# SPEC-130 — Registro Maestro de Despliegue y Cambios (PWA Terreno V2)

Este documento mantiene el inventario exacto de **todos los componentes modificados que ya están en uso (V1 / PROD)** y **todos los componentes nuevos** creados para `pwa-gsp-dev-v2`, con el objetivo de ejecutar el futuro pase a Producción sin omitir ningún archivo ni romper la operación vigente.

- **Rama / Worktree:** `rediseno_app_ui`
- **Entorno DEV paralelo:** `https://servidor.leanglobal.cl/pwa-gsp-dev-v2/` (`/var/www/html/pwa-gsp-dev-v2/`)
- **Backend DEV compartido:** `https://servidor.leanglobal.cl/lg-gsp-dev/api` (`/home/nodeadmin/proyectos/lean-services-gsp/src/`, PM2 `10`, schema `sch_leangsp`)

---

## A. Componentes YA EN USO Modificados — Backend (`ejecucion/backend_remoto/src/`)

> Todos los cambios en el backend son **100% aditivos** o **retrocompatibles** con V1 y Web. Ningún endpoint existente cambió su contrato requerido para V1.

| Archivo | Qué se modificó exactamente | Impacto en V1 / Web en uso |
| :--- | :--- | :--- |
| `controllers/authController.js` | **Aplicado en DEV:** En `loginGoogle`, se agregó soporte retrocompatible para `{ access_token }` (flujo popup `google.accounts.oauth2.initTokenClient` validado contra `oauth2.googleapis.com/tokeninfo` + `userinfo` con `allowedAudiences`) manteniendo `{ credential }` (`id_token`). | **Retrocompatible 100%:** Web y PWA V1 (`credential`) siguen operando sin cambios. |
| `controllers/reportDiarioController.js` | Se agregaron `getServiciosVentanaPwaV2` y `guardarReportUnificadoPwaV2`. Se eliminaron prefijos duros `sch_leangsp.` (`SPEC-133`) y el `2026-12-28` se desplegó en DEV (`PM2 10`) y PROD (`PM2 13`) el cálculo dinámico `COALESCE(MAX(dia_correlativo), 0) + 1` para evitar colisión `uq_tedp_proyecto_dia_equipo` en OTs multi-día. | **Cero impacto en V1:** endpoints nuevos bajo prefijo `/pwa-v2/`. |
| `controllers/cotizacionExpressController.js` | Reingeniería canónica (`SPEC-132`): catálogo multi-empresa desde BD (`tequ_categoria`/`tequ_subcategoria` + 4 empresas holding), cálculo único vía `motorValorizacionService`/`lineaCobroUnico` (cero distorsión 9×), inserción relacional en `tpry_linea_servicio`, consulta real en `tsec_users` y WhatsApp dinámico por empresa emisora. | **Retrocompatible 100%:** mantiene `familias` legacy y soporte a `CotizadorExpress.vue` V1. |
| `routes/reportDiarioRoutes.js` | Se montaron las rutas `/pwa-v2/servicios-ventana` y `/pwa-v2/guardar-unificado`. | **Cero impacto en V1:** rutas nuevas aditivas. |
| `models/viajeModel.js` | Se agregaron `registrarInicioViajePwaV2`, `registrarTerminoViajePwaV2`, `registrarCombustiblePwaV2` y `getResumenViajesProyectoPwaV2` (desacoplados e idempotentes por `client_uuid`). | **Cero impacto en V1:** métodos nuevos; `registrarSalida` y `registrarLlegada` V1 intactos. |
| `controllers/viajeController.js` | Se agregaron `registrarInicioPwaV2`, `registrarTerminoPwaV2`, `registrarCombustiblePwaV2` y `getResumenViajesProyectoPwaV2`. | **Cero impacto en V1:** controladores nuevos. |
| `routes/viajeRoutes.js` | Se montaron `/pwa-v2/inicio`, `/pwa-v2/termino`, `/pwa-v2/combustible` y `/pwa-v2/proyecto/:id_proyecto`. **Planificado en `SPEC-133`:** mover `/pwa-v2/*` antes de `/:token` para evitar captura de `"pwa-v2"` como `:token`. | **Cero impacto en V1:** rutas nuevas aditivas. |
| `routes/planIzajeRoutes.js` | **Planificado en `SPEC-133`:** en `POST /api/plan-izaje/:id/cerrar`, aceptar `id_doc_firma_supervisor` desde Outbox Storage API y alinear las propiedades de `pdfData` con `planIzajePdfService.js` (`folio_plan`, `codi_proyecto`, `equipo_nombre`, `equipo_patente`, `cliente_faena`, `operador_nombre`, `rigger_nombre`, `empresa.logoBase64`). | **Retrocompatible 100%:** mantiene `firma_supervisor_base64` para V1/Web y repara generación PDF oficial. |
| `controllers/actaPlataformaController.js` | En `guardarEntrega` y `guardarRetiro`, se agregó soporte opcional para `f.id_doc`, `id_doc_firma_entrega` e `id_doc_firma_retiro` vía `obtenerDataUriDesdeDoc` (cuando las fotos ya vienen pre-subidas por Storage API). | **Retrocompatible 100%:** si V1 envía Base64 (`data` / `firma_entrega_base64`), sigue funcionando exactamente igual. |
| `controllers/mantenimientoController.js` | **Planificado en `SPEC-130 §6.2`:** en `cerrarOt`, permitir `skip_pin_v2: true` sin exigir `data.pin` de 4 dígitos desde PWA V2. | **Retrocompatible 100%:** si `skip_pin_v2` no viene (V1 / Web), mantiene validación de `pin`. |
| `models/mantenimientoModel.js` | **Planificado en `SPEC-130 §6.2`:** en `cerrarOt`, generar sello SHA-256 por sesión OAuth2 cuando `data.skip_pin_v2 === true` sin pedir PIN FES manual. | **Retrocompatible 100%:** cierre V1 / Web con PIN FES intacto. |

---

## B. Componentes YA EN USO Modificados — Frontend PWA (`ejecucion/pwa/`)

| Archivo | Qué se modificó exactamente | Impacto en V1 (`pwa-gsp-dev` / `pwa-gsp-prod`) |
| :--- | :--- | :--- |
| `package.json` | Se agregó el script `"build:dev:v2": "vue-cli-service build --mode dev.v2"`. | **Cero impacto en V1:** `build:dev` y `build:prod` intactos. |
| `vue.config.js` | Se corrigió regex de Workbox `runtimeCaching` línea 63 a `/lg-gsp(-dev\|-prod)?\/api\//` y resolución de `publicPath`. | **Mejora segura en V1 y V2:** Workbox ahora cachea correctamente GETs de API en `-dev` y `-prod`. |
| `registerServiceWorker.js` | Se reemplazó el `confirm()` bloqueante en inglés por actualización no intrusiva. | **Mejora segura en V1 y V2:** evita bloqueos de pantalla en terreno. |
| `tailwind.config.js` | Configuración de contenido/utilidades para estilos Stitch Light. | **Retrocompatible.** |
| `App.vue` | Renderizado condicional `v-if="isPwaV2"` con `AppHeaderV2`, `BottomNavV2` (visible en todas las rutas `/v2/*` excepto hojas con `meta.hideBottomNavV2`), `CrashRescueV2` y (**planificado en `SPEC-130 §7.5`**) sincronización reactiva de `rolesIds`/`rolesNames` limpios por `id_user` con evento `gsp:roles-updated`. | **Aislado por `isPwaV2`:** si `VUE_APP_PWA_V2 !== 'true'` y el path no empieza con `/pwa-gsp-dev-v2`, renderiza el `App.vue` V1 intacto. |
| `src/router/index.js` | Se registraron las rutas `/v2/*` (incluyendo `/v2/patio` y `/v2/cotizador`), redirección de `/cotizador-express` a `/v2/cotizador`, bloqueo de `/bodega` y `/taller` (`SPEC-133`) en modo V2 y guardias RBAC en `beforeEach` condicionales a `isPwaV2Mode()`. | **Aislado por `isPwaV2Mode()`:** en modo V1 navega normal a `/surveys`, `/taller`, `/login`, etc. |
| `src/main.js` | **Planificado en `SPEC-133`:** desactivar `instalarInterceptorGlobalCamaraInApp()` y remover clase global `dark` cuando `isPwaV2Mode` es `true`. | **Aislado por `isPwaV2Mode`:** en V1 mantiene el interceptor global de cámara y modo dark. |
| `public/index.html` | **Planificado en `SPEC-133`:** inicializar `<html>` y `<meta name="theme-color">` dinámicamente en Stitch Light (`#f9f9fe`) cuando corre en modo V2. | **Aislado por `VUE_APP_PWA_V2` / path `/pwa-gsp-*-v2`:** en V1 conserva `class="dark"` y `#0f172a`. |
| `src/assets/tailwind.css` | **Planificado en `SPEC-133`:** acotar `color-scheme: dark !important` en `input[type="date"\|"time"\|"datetime-local"]` a `html.dark`, y forzar `color-scheme: light` fuera de `html.dark`. | **Aislado por `html.dark`:** V1 conserva datepickers dark; V2 obtiene datepickers nativos claros. |

---

## C. Componentes NUEVOS Creados — Frontend PWA V2 (`ejecucion/pwa/`)

### C.1. Configuración y Activos
- `ejecucion/pwa/.env.dev.v2`
- `ejecucion/pwa/src/assets/logo-sanpablo.png`

### C.2. Motor Offline-First, Store, Permisos y Servicios
- `ejecucion/pwa/src/offline/dbOfflineV2.js` (`GSP_OFFLINE_DB_V2` con soporte nativo de `Blob`s en `store_drafts` y `store_outbox`)
- `ejecucion/pwa/src/offline/networkSignalPool.js` (sondeo pasivo de señal real con backoff + jitter)
- `ejecucion/pwa/src/offline/incrementalOutboxEngine.js` (checkpointing foto por foto a `/api/v1/storage/upload` + despacho multi-paso `op.steps`)
- `ejecucion/pwa/src/store/syncV2.js` (Pinia store reactivo de cola Outbox y progreso; **en `SPEC-130 §7.3`**: `totalPendingCount = outboxCount` y `saveSilentRecovery` invisible sin ruido de borradores)
- `ejecucion/pwa/src/composables/usePermisosV2.js` (resolución estricta RBAC por rol; **en `SPEC-130 §7.5`**: precedencia autoritativa de `rolesIds` por `id_user` y listener `gsp:roles-updated`)
- `ejecucion/pwa/src/services/pwaV2Service.js` (normalización de OTs, ventana 4 días, preventa estados `1..3` y caché de `templates_seed`)

### C.3. Componentes UI Stitch Light (`src/components/v2/`)
- `AppHeaderV2.vue` (logo oficial San Pablo + menú operador con accesos condicionales por rol a Patio, Taller, Bodega y Cotizador + cierre de sesión)
- `SyncStatusPillV2.vue` (píldora 100% pasiva: `En línea · Al día`, `Guardado · N en cola`, `Subiendo X/Y`, `Modo sin señal`)
- `BottomNavV2.vue` (tab bar inferior fija filtrada por rol; **en `SPEC-130 §7.5`**: migrada de `<router-link>` a `<button type="button" @contextmenu.prevent>` con `select-none` para suprimir popup de vínculo en Android Chrome)
- `CrashRescueV2.vue` (pantalla de rescate ante error fatal sin pérdida de datos)
- `HojaLayoutV2.vue` (contenedor estándar de hojas con footer `sticky bottom-0`, reporte de error en cola + reintento y confirmación de reemplazo; **en `SPEC-130 §7.3`**: botón único primario full-width sin botón `"Guardar borrador"`)
- `CameraModalV2.vue` (visor de cámara WebRTC + galería 100% Vue Stitch Light que reemplaza el modal DOM dark de `inAppCamera.js` en toda la V2)
- `QrScannerModalV2.vue` (**planificado en `SPEC-130 §6.3`** — escáner QR/Barcode + entrada HID 100% Stitch Light que reemplaza `QrBarcodeScannerModal.vue` oscuro V1)
- `PhotoSlotV2.vue` (captura con `CameraModalV2` + resolución canónica de URLs `/lg-gsp-dev/api/...` + compresión inmediata a `Blob`)
- `PinFesInputV2.vue` *(deprecado / sin uso en formularios V2 por eliminación total de PIN FES)*
- `SignaturePadV2.vue` (canvas táctil PNG `Blob`)
- `SurveyRendererV2.vue` (motor dinámico Stitch Light para plantillas de BD `Template 80`, `Template 77` y `Template 79`)

### C.4. Vistas y Hojas Operativas (`src/views/v2/`)
- `LoginV2.vue` (`/v2/login`)
- `MisServiciosV2.vue` (`/v2/servicios`)
- `DetalleOtV2.vue` (`/v2/ot/:id`)
- `PendientesV2.vue` (`/v2/pendientes`)
- `InicioViajeV2.vue` (`/v2/ot/:id/viaje/inicio`)
- `TerminoViajeV2.vue` (`/v2/ot/:id/viaje/termino`)
- `CargaCombustibleV2.vue` (`/v2/ot/:id/combustible`)
- `ReportDiarioV2.vue` (`/v2/ot/:id/report`)
- `AstV2.vue` (`/v2/ot/:id/ast`)
- `PlanIzajeV2.vue` (`/v2/ot/:id/plan-izaje`)
- `VisitaTerrenoV2.vue` (`/v2/ot/:id/visita-terreno`)
- `ActaEntregaRetiroV2.vue` (`/v2/ot/:id/acta/:modo`)
- `PatioV2.vue` (`/v2/patio` — Checklist autónomo de Entrada/Salida `Template 79` en Stitch Light y offline-first)
- `CotizadorExpressV2.vue` (`/v2/cotizador` — Cotizador Express multi-empresa canónico en Stitch Light)
- `TallerHomeV2.vue` (**planificado en `SPEC-130 §6.4`** — `/v2/taller`, bandeja OTMs, radar flota, apertura OTM, aviso de avería con `PhotoSlotV2` y ficha 360° en Stitch Light)
- `TallerOtDetalleV2.vue` (**planificado en `SPEC-130 §6.4`** — `/v2/taller/ot/:id`, medidores, fotos 360°, checklist actividades, HH, repuestos WMS/compra, hallazgos y cierre sin PIN FES en Stitch Light)
- `BodegaV2.vue` (**planificado en `SPEC-130 §6.5`** — `/v2/bodega`, consulta SKU/QR, despacho real a OTM, recepción en Kardex y alertas de stock en Stitch Light, cero datos demo)

---

## D. Checklist para Futuro Pase a Producción (NO Ejecutar sin Autorización)

1. **Backend PROD (`138.255.103.18`, PM2 `13`, schema `sch_leangsp_prod`):**
   - Descargar los **11 archivos** vigentes de `PM2 13` y fusionar quirúrgicamente los bloques aditivos de la **Sección A** (sin sobrescribir cambios productivos recientes), validar `node -c` y ejecutar `pm2 restart 13`.
   - Verificar que `GET /api/reports/pwa-v2/servicios-ventana`, `POST /api/viajes/pwa-v2/*` y `GET /api/proyectos/express/catalogo` responden `HTTP 200` sin afectar `V1`.
2. **Frontend PWA PROD + Nginx PROD:**
   - Merge de la rama `rediseno_app_ui` hacia la rama productiva (llevando los **9 archivos** de la **Sección B** + todos los archivos de la **Sección C**).
   - Configurar `.env.production` (cuando se decida reemplazar `pwa-gsp-prod`) con `VUE_APP_PWA_V2=true`.
   - Agregar directivas `Cache-Control: no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0` para `service-worker.js` e `index.html` en Nginx PROD (replicando las agregadas en `/etc/nginx/default.d/base.conf` para `/pwa-gsp-dev-v2/`).
   - Compilar y desplegar `dist/` en Nginx PROD.
