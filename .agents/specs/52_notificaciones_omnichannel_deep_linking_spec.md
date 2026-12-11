# Especificación Técnica N° 52: Sistema de Notificaciones Omnicanal (Email + WhatsApp), Deep Linking Contextual y Motor de Notificaciones Resumidas (Digest Ejecutivo — DEV-18)

* **Código de Especificación**: `Spec 52`
* **Archivo**: `.agents/specs/52_notificaciones_omnichannel_deep_linking_spec.md`
* **Versión**: `2.0.0` *(v1.0.0: 24-Sep-2026 Omnicanal + Deep Linking | v2.0.0: 11-Dic-2026 Consolidación DEV-18 / REQ-1242 Notificaciones Resumidas)*
* **Fecha Última Actualización**: `11 de Diciembre de 2026`
* **Autor / Responsable**: Sergio Gajardo / Arquitectura de Software LeanGlobal
* **Módulos Afectados (v1.0.0 + v2.0.0 DEV-18)**:
  * Base de Datos PostgreSQL: `tnot_notification_log`, `tnot_preferencia_resumen`, `tnot_digest_queue`, `tnot_digest_ejecucion` (`src/database/migrations/20261211_dev18_notificaciones_resumen.sql`)
  * Backend Core & Workers (`ejecucion/backend_remoto`): `index.js`, `src/services/notificacionService.js`, `src/services/notificacionDigestService.js` *(nuevo)*, `src/services/slaAuditorService.js`, `src/services/mantenimientoAlertasService.js`
  * Backend Controladores & Rutas (`ejecucion/backend_remoto`): `src/routes/notificacionesRoutes.js`, `src/controllers/notificacionesController.js`, `src/controllers/itsController.js`, `src/controllers/reportDiarioController.js`, `src/controllers/estadoPagoController.js`, `src/controllers/signatureController.js`, `src/controllers/mantenimientoController.js`, `src/controllers/proyectosController.js`, `src/controllers/visitaTerrenoController.js`, `src/controllers/comprasController.js`, `src/models/aprobacionGerenciaModel.js`
  * Frontend Web (`ejecucion/frontend`): `src/router/index.js`, `src/composables/useAuth.js`, `src/views/CRM/GestorOportunidades.vue`, `src/views/Torre.vue`, `src/views/Mantenedores.vue`, `src/components/mantenedores/MantenedorNotificacionesResumen.vue` *(nuevo)*
  * Frontend PWA (`ejecucion/pwa`): `src/router/index.js`, `src/views/Inspeccion.vue`, `src/views/FirmaElectronica.vue`, `src/views/Login.vue`
  * Microservicios: `gsp-whatsapp` (Baileys en puerto 3085)
* **Especificaciones Relacionadas**:
  * `Spec 16`: CRM Gestor de Oportunidades y Pipeline
  * `Spec 19`: Envío de Cotización por Email y Control de Versiones
  * `Spec 38`: Liquidación EDP y Facturación DTE (Unificada)
  * `Spec 41`: Gestión Avanzada de Visitas a Terreno y Asignación Dinámica
  * `Spec 46`: Informe de Término de Servicio (ITS) y Flujo de Firmas FES
  * `Spec 50`: Despacho WhatsApp desde Torre de Control y Captura Telefónica
  * `Spec 88`: Jornada Canónica y Report Diario de Faena

---

## 1. Diagnóstico y Necesidad Operativa

### 1.1. Contexto Actual
El ecosistema de Grúas San Pablo ha venido operando las notificaciones bajo un esquema exclusivamente basado en correo electrónico (gobernado históricamente por la `Spec 19`). Si bien el flujo de enrolamiento FES funciona correctamente hacia la web, las notificaciones transaccionales asociadas a cambios de estado operativos adolecen de severas limitaciones de experiencia de usuario (UX) y eficacia de campo.

### 1.2. Deficiencias Detectadas
1. **Descontextualización de Enlaces (Ausencia de Deep Links)**:
   * En `visitaTerrenoController.js` (asignación y reasignación de visitas), el botón de acción apunta a la raíz de la PWA (`https://servidor.leanglobal.cl/pwa-gsp-dev/`). El inspector en terreno aterriza en la pantalla inicial y debe buscar manualmente su inspección.
   * En `itsController.js` (liquidación, V°B° jefatura y recepción contable), las notificaciones apuntan a la raíz del frontend web (`https://servidor.leanglobal.cl/lg-gsp-dev/`). La jefatura o contabilidad aterriza en el Dashboard genérico y debe navegar por el CRM, buscar la cotización, abrir la Sub-tab 7 y localizar el ITS.
   * En `signatureModel.js`, persisten referencias residuales a URLs de otros tenants (`lg-transmac-dev/`).

2. **La "Doble Falla de la Web" ante Sesión Expirada**:
   * **Falla A (Pérdida de Parámetros)**: Si el usuario pulsa un enlace contextual sin sesión activa en el navegador, el guard de Vue Router (`router.beforeEach`) detecta ausencia de token y ejecuta `next({ name: 'login' })`, descartando los query parameters (`id_proyecto`, `subtab`, `paso`).
   * **Falla B (Redirección Forzada)**: Al autenticarse exitosamente (Google OAuth o credenciales), `useAuth.js` ejecuta `router.push({ name: 'dashboard' })`, anulando el destino original.

3. **Inoperancia del Correo Electrónico en Terreno**:
   * En faenas mineras, industriales y de izaje, operadores de grúa, riggers, choferes e inspectores de terreno no leen correos en sus teléfonos durante el servicio.
   * La tasa de apertura de email en campo es inferior al 30% con demoras de 4 a 12 horas.
   * WhatsApp presenta una tasa de apertura superior al 95% con respuesta en menos de 2 minutos.
   * El microservicio `gsp-whatsapp` (puerto 3085, PM2 id 17) ya se encuentra desplegado y conectado a la red de WhatsApp vía Baileys, pero su uso ha estado restringido a la Torre de Control (`Spec 50`), sin integrarse a los flujos transaccionales de visitas, firmas e ITS.

---

## 2. Arquitectura de Resolución del Deep Linking

### 2.1. Resolución Integral de la Doble Falla en Vue Router

```mermaid
sequenceDiagram
    autonumber
    actor U as Usuario (Jefatura / Inspector / Contabilidad)
    participant N as Notificación (Email / WhatsApp)
    participant G as Vue Router Guard (beforeEach)
    participant L as useAuth / Login.vue
    participant V as Vista Destino (GestorOportunidades / Inspeccion)

    U->>N: Clic en enlace contextual
    Note over N: URL: /crm?id_proyecto=104&subtab=liquidacion&paso=its
    N->>G: Solicita navegación con query params
    alt Token NO existe o expiró
        G->>L: Redirige a /login?redirect=%2Fcrm%3Fid_proyecto%3D104%26subtab%3Dliquidacion%26paso%3Dits
        U->>L: Autenticación (Google Workspace o PIN/Password)
        L->>L: Extrae route.query.redirect
        L->>V: router.push(route.query.redirect)
    else Token VÁLIDO en localStorage
        G->>V: Acceso directo concedido
    end
    V->>V: Monta vista, selecciona proyecto 104, activa subtab 'liquidacion' y paso 'its'
    V-->>U: Presenta inmediatamente el documento y botón de firma FES
```

### 2.2. Implementación en Frontend Web (`ejecucion/frontend`)

1. **`src/router/index.js` — Guard con Preservación de Intención**:
   ```javascript
   router.beforeEach((to, from, next) => {
     const token = localStorage.getItem('token');
     const isPublic = to.name === 'login' || to.meta?.layout === 'public' || to.meta?.layout === 'print';

     if (!token && !isPublic) {
       return next({
         name: 'login',
         query: { redirect: to.fullPath }
       });
     }
     next();
   });
   ```

2. **`src/composables/useAuth.js` — Retorno Contextual Post-Login**:
   ```javascript
   const handleLoginSuccess = (data) => {
     localStorage.setItem('token', data.token);
     localStorage.setItem('user', JSON.stringify(data.user));

     const isEnrolPending = data.user?.flag_proc_enrol === true || data.user?.flag_proc_enrol === 't';
     if (isEnrolPending) {
       return router.push({ name: 'enrolamiento' });
     }

     const redirectUrl = route?.query?.redirect;
     if (redirectUrl && typeof redirectUrl === 'string' && redirectUrl.startsWith('/')) {
       router.push(redirectUrl);
     } else {
       router.push({ name: 'dashboard' });
     }
   };
   ```

3. **`src/views/CRM/GestorOportunidades.vue` — Consumo de Parámetros**:
   * Interpreta `route.query.id_proyecto` cargando la cotización/proyecto correspondiente.
   * Si `route.query.subtab` está presente (`validacion`, `asignacion`, `preparacion_salida`, `reports`, `liquidacion`), conmuta `topTab = 'operaciones'` y `operacionesSubTab = route.query.subtab`.
   * Si `route.query.paso` está presente dentro de liquidación (`its`, `edp`, `oc`, `factura`), activa `pasoCierreActivo = route.query.paso`.

4. **`src/views/Torre.vue` — Apertura Automática desde Enlace**:
   * Si la Torre de Control se invoca con `?id_proyecto=XX`, en `onMounted` ejecuta `abrirProyecto(route.query.id_proyecto, route.query.subtab)`.

### 2.3. Implementación en PWA Terreno (`ejecucion/pwa`)

1. **Estructura Hash**:
   * Deep link canónico: `https://servidor.leanglobal.cl/pwa-gsp-dev/#/inspeccion?id_survey=XX`
   * Deep link de firmas: `https://servidor.leanglobal.cl/pwa-gsp-dev/#/firmas?id_survey=XX`
2. **Carga Reactiva Directa en `Inspeccion.vue`**:
   * Si `route.query.id_survey` existe y el store local `surveyDetail` no contiene los datos del survey, el componente ejecuta de forma autónoma `GET /api/survey/:id_survey`, precarga la estructura en memoria y renderiza la encuesta de visita a terreno sin obligar al técnico a buscar en la lista.

---

## 3. Matriz Canónica de Eventos, Canales y Deep Links

| ID Evento | Suceso / Transición | Destinatario | Canales | Aplicación | Deep Link Canónico |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **EVT-01** | Enrolamiento FES Usuario | Usuario nuevo | Email + WhatsApp | Web Pública | `/enrolamiento?email={email}&rut={rut}` |
| **EVT-02** | Asignación de Visita a Terreno | Inspector Técnico | **WhatsApp + Email** | PWA Terreno | `/#/inspeccion?id_survey={id_survey}` |
| **EVT-03** | Reasignación de Visita | Nuevo Inspector | **WhatsApp + Email** | PWA Terreno | `/#/inspeccion?id_survey={id_survey}` |
| **EVT-04** | Solicitud de Visita desde Preventa | Coordinador Operaciones | Email + WhatsApp | Web Pública | `/asignar-visita/{token}` |
| **EVT-05** | Firma FES Requerida en Survey | Mandante / Supervisor | **WhatsApp + Email** | PWA Terreno | `/#/firmas?id_survey={id_survey}` |
| **EVT-06** | Cotización Ganada pasa a OT | Operaciones / Planificador | Email | Web Privada | `/crm?id_proyecto={id}&subtab=asignacion` |
| **EVT-07** | ITS Liquidado listo para V°B° | Jefatura Operaciones (Richard) | **WhatsApp + Email** | Web Privada | `/crm?id_proyecto={id}&subtab=liquidacion&paso=its` |
| **EVT-08** | ITS Aprobado (Recepción Contable) | Contabilidad / Facturación | Email + WhatsApp | Web Privada | `/crm?id_proyecto={id}&subtab=liquidacion&paso=factura` |
| **EVT-09** | ITS Rechazado con Observaciones | Analista Operativo | **WhatsApp + Email** | Web Privada | `/crm?id_proyecto={id}&subtab=liquidacion&paso=its` |
| **EVT-10** | Hoja de Ruta / Despacho Contrapesos | Chofer de Camión | **WhatsApp Exclusivo**| Web Móvil | `/viaje/{token}` |
| **EVT-11** | Inicio Faena / Report Diario | Operador de Grúa | **WhatsApp** | PWA Terreno | `/#/reportDiario?id_proyecto={id}` |

---

## 4. Arquitectura Backend: Microservicio `notificacionService.js`

Se establece un servicio unificado en `ejecucion/backend_remoto/src/services/notificacionService.js` que desacopla a los controladores de la lógica de construcción de correos y WhatsApp.

### 4.1. Responsabilidades del Servicio
1. **Generador Canónico de URLs**: Centraliza las variables `BASE_URL_WEB` (`https://servidor.leanglobal.cl/lg-gsp-dev`) y `BASE_URL_PWA` (`https://servidor.leanglobal.cl/pwa-gsp-dev`).
2. **Normalizador Telefónico**: Convierte números locales chilenos (`912345678`, `+56 9 1234 5678`) al estándar E.164 requerido por Baileys (`56912345678`).
3. **Despachador Concurrente**: Ejecuta el envío vía SMTP (`MessageModel.js`) y vía HTTP hacia el bot local de WhatsApp (`http://127.0.0.1:3085/enviar`), capturando errores de forma independiente para que un fallo en WhatsApp no impida el envío de correo y viceversa.

### 4.2. Estructura de Mensajes WhatsApp
Los mensajes deben poseer diseño conciso, títulos claros en negrita y enlace visible:

```text
⚡ *GRÚAS SAN PABLO — OPERACIONES*
----------------------------------------
Estimado(a) *{nombre}*, se requiere su gestión:

📋 *Asunto:* {asunto}
🏗️ *Proyecto:* {codigo_proyecto} — {cliente}
📌 *Detalle:* {detalle}

Acceda directamente mediante el siguiente enlace:
👉 {deep_link}
----------------------------------------
_Mensaje automático del Sistema GSP_
```

---

## 5. Matriz de Seguridad y Privacidad

1. **Validación de Sesión y Expiración**: Los deep links que conducen a áreas privadas respetan el ciclo de vida del JWT. Si el token expiró, la pantalla de login solicita credenciales y reanuda la navegación hacia la URL protegida.
2. **Protección de Enlaces Públicos**: Los enlaces de asignación de visita (`/asignar-visita/{token}`) y hoja de ruta (`/viaje/{token}`) emplean tokens criptográficos UUIDv4 con expiración temporal o por un solo uso, evitando accesos indebidos.
3. **RBAC en Pantallas de Destino**: Si un usuario con rol de técnico hace clic en un deep link de facturación o ITS, el router y la API bloquean la vista y devuelven código `403 Forbidden`.

---

## 6. Fases de Despliegue y Validación

1. **Fase 1**: Implementación del guard con memoria `redirect` en `frontend` y `pwa`.
2. **Fase 2**: Creación de `notificacionService.js` en backend y conexión con `gsp-whatsapp`.
3. **Fase 3**: Refactorización de controladores (`visitaTerrenoController.js`, `itsController.js`, `signatureModel.js`, `surveyModel.js`).
4. **Fase 4**: Pruebas integrales de flujo en caliente (verificación de llegada simultánea de correo y WhatsApp con aterrizaje contextual).
5. **Fase 5**: Registro en el Backlog ejecutivo (`REQ-006`) y publicación en el Release Log (`v1.0.50`).

---

## 7. DEV-18 (`REQ-1242`): Motor de Notificaciones Resumidas (Digest Ejecutivo Omnicanal)

### 7.1. Objetivo de Negocio y Reglas Rectoras Aprobadas
El crecimiento transaccional de GSP (validación de decenas de Reports Diarios, hitos de CRM/OT, firmas de Visitas Técnicas, pasos de ITS, copias `CC` en EDP/OC y alertas SLA) generó fatiga de notificaciones individuales 1-a-1 sobre perfiles ejecutivos y de supervisión.

Se establece una separación arquitectónica estricta en **dos naturalezas de despacho**:

1. **Naturaleza Operativa / Bloqueante (`INMEDIATA`):**
   * Se despacha **en tiempo real (1-a-1)** porque el destinatario debe ejecutar una acción operativa inmediata o desbloquear un flujo en línea (ej. conductor/operador/rigger asignado a OT o salida de viaje, inspector asignado a visita técnica, técnico de taller asignado a OT, cliente mandante, contabilidad cuando debe recepcionar/facturar, elaborador cuando le rechazan/observan un ITS o EDP).
   * **Excepciones Operativas Críticas (`SIEMPRE_INMEDIATA` incluso para destinatarios en Modo Resumen):**
     1. **Paradas de Máquina y Seguridad Crítica de Flota:** `MNT_PARADA_MAQUINA`, `MNT_HALLAZGO_CRITICO_C1`, `MNT_OT_CRITICA_CREADA`.
     2. **Vistos Buenos (V°B°) de Gerencia en Línea:** `SOLICITUD_VB_GERENCIA_TOKEN` (`aprobacionGerenciaModel.js`) y `OC_VB_GERENCIA_OMAR` (`comprasController.js`).
     3. **Firma o Corrección Bloqueante donde el usuario es el Responsable Directo del Paso Activo (`esResponsableAccionDirecta: true`):**
        * En el circuito de **ITS (`itsController.js`)**: la notificación inmediata llega **únicamente al usuario/rol responsable que debe estampar su firma FES en ese paso específico** (o corregir un rechazo). Todos los demás involucrados o supervisores reciben el hito consolidado en su Resumen.
        * En **EDP (`estadoPagoController.js`)**: si Contabilidad devuelve un EDP observado a Control de Gestión (`Yiara Mendoza`) para corrección y re-firma, para ella es **Inmediata** (`esResponsableAccionDirecta: true`), mientras que las copias informativas (`Jorge`, `Omar`, `Alfonso`) van al Resumen.

2. **Naturaleza Ejecutiva / Informativa / Supervisión (`RESUMEN_DIGEST`):**
   * Para los usuarios configurados en **Modo Resumen**, los eventos informativos, copias de seguimiento y alertas periódicas **NO se despachan en el acto**; se persisten en `tnot_digest_queue` y se consolidan en **dos cortes diarios fijos**.

### 7.2. Parámetros Funcionales Canónicos (Invariantes DEV-18)

| Parámetro | Definición Vinculante |
| :--- | :--- |
| **INV-DIGEST-01 (Horarios de Corte)** | Exactamente **2 cortes diarios**: **`09:00` hrs** y **`18:00` hrs** en zona horaria `America/Santiago`. |
| **INV-DIGEST-02 (Canales del Resumen)** | **1 Correo Electrónico HTML consolidado** (agrupado por categorías con tabla de OTs/folios y Deep Links individuales) **+ 1 Mensaje Corto por WhatsApp** (solo conteo ejecutivo por categoría y link a Torre de Control). Ambos configurables por usuario en `tnot_preferencia_resumen` (activos por defecto). |
| **INV-DIGEST-03 (Nómina Inicial Modo Resumen)** | Seed determinista obligatorio para los **4 destinatarios oficiales**: **Jorge Ponce**, **Yiara Mendoza**, **Omar Ghiselini** y **Alfonso Porperello** (resueltos dinámicamente contra `tsec_users` sin quemar `id_user` numéricos fijos en código). |
| **INV-DIGEST-04 (Silencio ante Cola Vacía)** | Si en el corte de las `09:00` o `18:00` hrs un usuario tiene `0` registros `PENDIENTE` en `tnot_digest_queue`, **queda prohibido enviarle correos o WhatsApps vacíos** ("0 novedades"). |
| **INV-DIGEST-05 (Idempotencia Diaria de Corte)** | Cada `(fecha_corte_cl, slot_corte, id_user_destino)` para slots automáticos (`'09:00'`, `'18:00'`) posee índice `UNIQUE` en `tnot_digest_ejecucion`. Es matemáticamente imposible despachar dos veces el mismo corte aunque PM2 reinicie o el intervalo evalúe múltiples veces dentro de la ventana horaria. |
| **INV-DIGEST-06 (Visibilidad Estricta en ITS)** | En `itsController.js`, las transiciones de firma envían notificación inmediata **exclusivamente** al responsable que debe firmar ese paso (Paso 2: aprobador operativo; Paso 3: Contabilidad). Se elimina `id_user = 19` de la query de Contabilidad (L5013), se suprime el correo redundante de auto-confirmación al elaborador (L4953) y toda copia a elaborador/jefatura/gerencia/supervisión se enruta vía `naturaleza: 'INFORMATIVA'` al Resumen. |
| **INV-DIGEST-07 (Desacople de `CC` Masivos en SMTP)** | En `estadoPagoController.js` y `reportDiarioController.js`, queda prohibido incluir correos de usuarios en Modo Resumen dentro del arreglo `cc` o `Set` de `despacharEmailSmtp`. Antes de enviar un correo inmediato al Cliente o a Contabilidad, el helper `separarDestinatariosResumen()` extrae a los destinatarios en Modo Resumen y encola su copia en `tnot_digest_queue`. |
| **INV-DIGEST-08 (Aislamiento Sandbox DEV)** | Todo envío ejecutado en ambiente **DEV** continúa pasando sin excepción por el interceptor Sandbox de `messageModel.js` (`DEV_REDIRECT_EMAIL`) y `notificacionService.js` (`DEV_REDIRECT_PHONE` + `isQaSilentActive()`), garantizando cero impactos a teléfonos o casillas reales durante desarrollo y certificación QA. |

---

## 8. Checklist Constitucional de 5 Eslabones E2E (DEV-18)

1. **Eslabón 1 — Captura en UI (Input):**
   * **Vista:** `ejecucion/frontend/src/views/Mantenedores.vue` ➔ Nueva pestaña `Notificaciones & Resumen` (`id: 'notificaciones'`, icono `Bell`) que monta `ejecucion/frontend/src/components/mantenedores/MantenedorNotificacionesResumen.vue`.
   * **Permisos RBAC:** Lectura y edición restringidas a usuarios con rol administrativo (`GSP_ADMIN`, `ADMINISTRADOR`, `Admin`, `GERENCIA_ADMIN`).
   * **Controles y Validaciones Bloqueantes:**
     * Tabla de configuración de usuarios en Modo Resumen (permitiendo activar/desactivar `modo_resumen_activo`, `recibir_email_resumen`, `recibir_wsp_resumen`, `corte_09`, `corte_18` y agregar/quitar usuarios internos de `tsec_users`).
     * **Validación Bloqueante UI + API (`HTTP 422`):** Si `modo_resumen_activo === true`, es obligatorio que `recibir_email_resumen === true` y al menos un corte (`corte_09` o `corte_18`) esté activo.
     * Botón administrativo `Ejecutar Corte Ahora` (con selector `MANUAL` / `09:00` / `18:00` y filtro opcional por usuario) para validación QA y despacho bajo demanda.

2. **Eslabón 2 — Contrato API (Payloads y Endpoints):**
   * Montados bajo `/api/notificaciones` en `ejecucion/backend_remoto/src/routes/notificacionesRoutes.js` protegidos con `authMiddleware`:
     * `GET /api/notificaciones/preferencias-resumen`
     * `PUT /api/notificaciones/preferencias-resumen/:id_user`
     * `GET /api/notificaciones/resumen/cola`
     * `GET /api/notificaciones/resumen/historial`
     * `POST /api/notificaciones/resumen/ejecutar`
     * `POST /api/notificaciones/evento-operacional` *(para centralizar notificaciones internas emitidas desde `GestorOportunidades.vue` sin usar `POST /message` crudo)*

3. **Eslabón 3 — Persistencia Relacional PostgreSQL (Cero Esquemas Hardcodeados):**
   * Tablas relacionales en el esquema activo (`SET search_path` resuelto por `postgresPool.js`, prohibido prefijar `sch_leangsp.` en SQL nuevo):
     * `tnot_preferencia_resumen` (configuración por `id_user` FK `tsec_users`).
     * `tnot_digest_queue` (eventos retenidos pendientes/enviados con `id_proyecto`, `categoria`, `dedup_key`, `url_deep_link`).
     * `tnot_digest_ejecucion` (registro transaccional e idempotente de cada corte `09:00`, `18:00` o `MANUAL`).

4. **Eslabón 4 — Visualización Interna en Consola Web:**
   * En `MantenedorNotificacionesResumen.vue`:
     * **Sección 1 (KPIs Superiores):** Total ítems `PENDIENTE` para próximo corte, próximo horario programado (`09:00` o `18:00` hrs Chile), total usuarios activos en Modo Resumen y último corte ejecutado.
     * **Sección 2 (Matriz de Destinatarios):** Estado en vivo por usuario (Jorge, Yiara, Omar, Alfonso y cualquier usuario agregado) con contador de eventos retenidos hoy.
     * **Sección 3 (Sub-tabs `Cola Pendiente` y `Historial de Cortes`):** Tabla auditable con hora, categoría, OT/Folio, resumen, enlace directo (`deep_link`) y estado de entrega Email/WhatsApp.

5. **Eslabón 5 — Salida en Correo HTML Corporativo y WhatsApp Ejecutivo:**
   * **Email Consolidado:** Generado con `messageModel.obtenerPlantillaHTML(...)`, agrupado por bloques temáticos con tabla limpia y botón individual `Abrir` por cada registro + botón global a Torre de Control.
   * **WhatsApp Resumen Corto:** 1 único mensaje compacto por corte con conteo por categoría activa (`> 0`), aviso de detalle en correo y link canónico a `{BASE_URL_WEB}/torre`.

---

## 9. Modelo de Datos Relacional y DDL Exacto (Eslabón 3)

Archivo de migración a crear: `ejecucion/backend_remoto/src/database/migrations/20261211_dev18_notificaciones_resumen.sql` *(y ejecutado de forma idempotente al iniciar `notificacionDigestService.ensureDigestTablesAndSeed()`)*.

> **REGLA CONSTITUCIONAL ARTÍCULO 5:** Prohibido escribir `sch_leangsp.` o `sch_leangsp_prod.` en el SQL. Todas las sentencias usan nombres de tabla limpios sobre el `search_path` del pool.

```sql
-- 1. Tabla de Preferencias de Modo Resumen por Usuario
CREATE TABLE IF NOT EXISTS tnot_preferencia_resumen (
  id_preferencia SERIAL PRIMARY KEY,
  id_user INTEGER NOT NULL UNIQUE REFERENCES tsec_users(id_user) ON DELETE CASCADE,
  modo_resumen_activo BOOLEAN NOT NULL DEFAULT TRUE,
  recibir_email_resumen BOOLEAN NOT NULL DEFAULT TRUE,
  recibir_wsp_resumen BOOLEAN NOT NULL DEFAULT TRUE,
  corte_09 BOOLEAN NOT NULL DEFAULT TRUE,
  corte_18 BOOLEAN NOT NULL DEFAULT TRUE,
  emails_alias JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_by INTEGER NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 2. Tabla de Ejecuciones de Corte (Candado de Idempotencia 09:00 y 18:00)
CREATE TABLE IF NOT EXISTS tnot_digest_ejecucion (
  id_ejecucion SERIAL PRIMARY KEY,
  fecha_corte_cl DATE NOT NULL,
  slot_corte VARCHAR(20) NOT NULL CHECK (slot_corte IN ('09:00', '18:00', 'MANUAL')),
  id_user_destino INTEGER NOT NULL REFERENCES tsec_users(id_user) ON DELETE CASCADE,
  total_items INTEGER NOT NULL DEFAULT 0,
  email_enviado BOOLEAN NOT NULL DEFAULT FALSE,
  wsp_enviado BOOLEAN NOT NULL DEFAULT FALSE,
  resultado_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  executed_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_tnot_digest_slot_diario
  ON tnot_digest_ejecucion (fecha_corte_cl, slot_corte, id_user_destino)
  WHERE slot_corte IN ('09:00', '18:00');

-- 3. Cola Transaccional de Eventos Retenidos para Resumen
CREATE TABLE IF NOT EXISTS tnot_digest_queue (
  id_digest_item BIGSERIAL PRIMARY KEY,
  id_user_destino INTEGER NOT NULL REFERENCES tsec_users(id_user) ON DELETE CASCADE,
  email_destino VARCHAR(180) NOT NULL,
  telefono_destino VARCHAR(40) NULL,
  nombre_destino VARCHAR(180) NULL,
  evento VARCHAR(80) NOT NULL,
  categoria VARCHAR(40) NOT NULL CHECK (categoria IN (
    'COMERCIAL_OT',
    'VISITAS_TERRENO',
    'REPORT_DIARIO_SLA',
    'ITS_LIQUIDACION',
    'EDP_FACTURACION',
    'MANTENIMIENTO_FLOTA',
    'OTROS'
  )),
  id_proyecto INTEGER NULL,
  codi_proyecto VARCHAR(80) NULL,
  folio_referencia VARCHAR(100) NULL,
  cliente_nombre VARCHAR(220) NULL,
  titulo_corto VARCHAR(250) NOT NULL,
  resumen_linea TEXT NOT NULL,
  url_deep_link TEXT NOT NULL,
  dedup_key VARCHAR(220) NULL,
  payload_original JSONB NOT NULL DEFAULT '{}'::jsonb,
  estado VARCHAR(25) NOT NULL DEFAULT 'PENDIENTE' CHECK (estado IN (
    'PENDIENTE', 'PROCESANDO', 'ENVIADO', 'DESCARTADO', 'ERROR'
  )),
  id_ejecucion INTEGER NULL REFERENCES tnot_digest_ejecucion(id_ejecucion) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  sent_at TIMESTAMPTZ NULL
);

CREATE INDEX IF NOT EXISTS idx_tnot_digest_queue_pendiente
  ON tnot_digest_queue (estado, id_user_destino, created_at ASC);

CREATE UNIQUE INDEX IF NOT EXISTS uq_tnot_digest_dedup_pendiente
  ON tnot_digest_queue (id_user_destino, dedup_key)
  WHERE estado = 'PENDIENTE' AND dedup_key IS NOT NULL;
```

### 9.1. Algoritmo de Seed Determinista para los 4 Destinatarios Oficiales
Al ejecutarse `ensureDigestTablesAndSeed()` en `notificacionDigestService.js`, se sincronizan de forma idempotente (`ON CONFLICT (id_user) DO UPDATE SET emails_alias = EXCLUDED.emails_alias` sin pisar cambios manuales previos de `modo_resumen_activo`) los 4 perfiles ejecutivos requeridos:

1. **Jorge Ponce:**
   * Match en `tsec_users`: `LOWER(TRIM(email)) IN ('j.poncenavarrete@gmail.com', 'jponce@arriendosanpablo.cl', 'jponce@gruassanpablo.cl') OR (LOWER(COALESCE(name_frst,'')) LIKE 'jorge%' AND LOWER(COALESCE(apellido_pat,'')) LIKE 'ponce%')`
   * `emails_alias`: `["j.poncenavarrete@gmail.com", "jponce@arriendosanpablo.cl", "jponce@gruassanpablo.cl"]`
2. **Yiara Mendoza:**
   * Match en `tsec_users`: `LOWER(TRIM(email)) IN ('controlflota@arriendosanpablo.cl', 'ymendoza@arriendosanpablo.cl') OR (LOWER(COALESCE(name_frst,'')) LIKE 'yiara%' AND LOWER(COALESCE(apellido_pat,'')) LIKE 'mendoza%')`
   * `emails_alias`: `["controlflota@arriendosanpablo.cl", "ymendoza@arriendosanpablo.cl"]`
3. **Omar Ghiselini:**
   * Match en `tsec_users`: `LOWER(TRIM(email)) LIKE 'omar.ghiselini@%' OR LOWER(TRIM(email)) LIKE '%ghisellini%' OR (LOWER(COALESCE(name_frst,'')) LIKE '%omar%' AND LOWER(COALESCE(apellido_pat,'')) LIKE 'ghisel%')`
   * `emails_alias`: `["omar.ghiselini@arriendosanpablo.cl", "gerencia@gruassanpablo.cl"]`
4. **Alfonso Porperello:**
   * Match en `tsec_users`: `LOWER(TRIM(email)) IN ('alfonsoporperello@gmail.com') OR (LOWER(COALESCE(name_frst,'')) LIKE 'alfonso%' AND LOWER(COALESCE(apellido_pat,'')) LIKE 'porper%')`
   * `emails_alias`: `["alfonsoporperello@gmail.com"]`

> **Nota sobre alias múltiples:** Si en `tsec_users` existieran 2 filas históricas activas para la misma persona (ej. dos correos distintos de Jorge), el resolver canónico agrupa hacia la cuenta principal activa (priorizando `activo = true`, `movil IS NOT NULL` y menor/último `id_user` válido) e inyecta todos los correos conocidos en `emails_alias`, de modo que un solo ejecutivo reciba **1 único resumen consolidado** y nunca dos resúmenes paralelos en casillas distintas.

---

## 10. Catálogo Exhaustivo de Clasificación de Eventos y Reglas de Enrutamiento

### 10.1. Matriz Maestra de Eventos del Sistema

| Código `evento` | Categoría Digest | Clasificación Base | Comportamiento Exacto para Usuarios en Modo Resumen (Jorge, Yiara, Omar, Alfonso) |
| :--- | :--- | :--- | :--- |
| `EVT-01_REENVIO_ENROLAMIENTO` / Enrolamiento / Clave FES | `OTROS` | `SIEMPRE_INMEDIATA` | Inmediata al usuario titular de la cuenta. |
| `ASIGNACION_VISITA_TECNICA` / `REASIGNACION_VISITA_TECNICA` / `VISITA_TECNICA_ASIGNADA` | `VISITAS_TERRENO` | `OPERATIVA_ACCION` | Inmediata al Inspector Técnico asignado a terreno. |
| `SOLICITUD_VISITA_COORDINADOR` | `VISITAS_TERRENO` | `OPERATIVA_ACCION` | Inmediata al Coordinador receptor del enlace de asignación. |
| `VISITA_TERRENO_COMPLETADA` | `VISITAS_TERRENO` | `INFORMATIVA` | **ENCOLAR EN RESUMEN** para Jorge, Yiara, Omar y Alfonso. *(Inmediata solo para el Ejecutivo Comercial dueño si no está en Modo Resumen)*. |
| `CRM_NUEVO_REQUERIMIENTO_OPERACIONES` | `COMERCIAL_OT` | `INFORMATIVA` | **ENCOLAR EN RESUMEN** para destinatarios en Modo Resumen; inmediata para planificador/coordinador operativo no sujeto a resumen. |
| `CRM_REQUERIMIENTO_APROBADO` / `CRM_REQUERIMIENTO_OBSERVADO_DIFF` | `COMERCIAL_OT` | `INFORMATIVA` | Inmediata al vendedor titular (si no está en Modo Resumen); **ENCOLAR EN RESUMEN** para Jorge, Yiara, Omar y Alfonso. |
| `PROYECTO_REVERSADO_A_COMERCIAL` | `COMERCIAL_OT` | `OPERATIVA_O_COPIA` | Inmediata (`esResponsableAccionDirecta: true`) al Ejecutivo Comercial titular que debe corregir la cotización; **ENCOLAR EN RESUMEN** para copias de supervisión (`targetIds` Jorge, Yiara, Omar). |
| `OT_ASIGNACION_TRIPULACION` / `OT_SALIDA_AUTORIZADA_VIAJE` / `OT_PREPARACION_PATIO` | `COMERCIAL_OT` | `OPERATIVA_ACCION` | **SIEMPRE INMEDIATA** al Operador, Rigger, Chofer y Coordinador de Patio. Cualquier copia interna a supervisión (`operaciones@` / comercial en resumen) va a **RESUMEN**. |
| `OT_CONFIRMADA_PREPARACION_PATIO` | `COMERCIAL_OT` | `INFORMATIVA` | **ENCOLAR EN RESUMEN** si el destinatario está en Modo Resumen. |
| `REPORT_DIARIO_MANDANTE_EMAIL` / `REPORT_DIARIO_MANDANTE_WHATSAPP` | `REPORT_DIARIO_SLA` | `EXTERNA_CLIENTE` | **SIEMPRE INMEDIATA** al Cliente Mandante (acción Opt-In). |
| `REPORT_DIARIO_VALIDADO_INTERNO` | `REPORT_DIARIO_SLA` | `INFORMATIVA` | **ENCOLAR EN RESUMEN** para Jorge y Yiara (reemplaza el envío individual por cada report validado en `reportDiarioController.js` L4866). |
| `SLA_INCUMPLIMIENTO_PMO_13HRS` | `REPORT_DIARIO_SLA` | `INFORMATIVA` | **ENCOLAR EN RESUMEN** (o 1 único despacho agrupado si `forzarConsolidadoInmediato: true`, prohibiendo el bucle de $N$ correos + $N$ WSP por OT). |
| `ITS_ELABORADO_VB_JEFATURA` / `ITS_TRANSICION_PENDIENTE_VERIFICACION` | `ITS_LIQUIDACION` | `CONDICIONAL_PASO` | **INMEDIATA (`esResponsableAccionDirecta: true`)** ÚNICAMENTE al responsable que debe visar/firmar el Paso 2. **ENCOLAR EN RESUMEN** para demás supervisores/gerencia y suprimir auto-correo redundante al elaborador. |
| `ITS_APROBADO_CONTABILIDAD` / `ITS_TRANSICION_PENDIENTE_CONTABILIDAD` | `ITS_LIQUIDACION` | `CONDICIONAL_PASO` | **INMEDIATA (`esResponsableAccionDirecta: true`)** ÚNICAMENTE a Contabilidad (`id_rol = 33` / Maritza). **ENCOLAR EN RESUMEN** para elaborador (Yiara) y supervisión. |
| `ITS_CONCLUIDO_EDP_AUTORIZADO` / `ITS_TRANSICION_APROBADO_FINAL` | `ITS_LIQUIDACION` | `INFORMATIVA` | **ENCOLAR EN RESUMEN** para Jorge, Yiara, Omar y Alfonso; inmediata para Contabilidad/Facturación o Comercial no sujeto a resumen. |
| `ITS_RECHAZADO_CORRECCION` / `ITS_TRANSICION_OBSERVADO` | `ITS_LIQUIDACION` | `OPERATIVA_ACCION` | **SIEMPRE INMEDIATA (`esResponsableAccionDirecta: true`)** al Analista elaborador que debe corregir el ITS. |
| `EDP_OBSERVADO_DEVUELTO` | `EDP_FACTURACION` | `CONDICIONAL_PASO` | **INMEDIATA** para Control de Gestión (`Yiara`) y firmante previo que debe subsanar el EDP; **ENCOLAR EN RESUMEN** para copias (`Jorge`, `Omar`, `Alfonso`). |
| `EDP_EMITIDO_INTERNO` / `EDP_FIRMADO_PASO1_COPIA` / `EDP_OC_REGISTRADA_COPIA` / `EDP_COPIA_DESPACHO_CLIENTE` | `EDP_FACTURACION` | `INFORMATIVA` | Correo principal inmediato a Cliente Mandante / Contabilidad (`Maritza`) / Facturación (`Catalina`). Copias de usuarios en Modo Resumen extraídas del `CC` y **ENCOLADAS EN RESUMEN**. |
| `EDP_SOLICITUD_MODIFICACION` | `EDP_FACTURACION` | `OPERATIVA_O_COPIA` | Inmediata a Contabilidad (`Maritza`) si requiere desbloqueo; **ENCOLAR EN RESUMEN** para destinatarios en Modo Resumen salvo flag `urgente: true`. |
| `SOLICITUD_VB_GERENCIA_TOKEN` / `OC_VB_GERENCIA_OMAR` | `COMERCIAL_OT` | `SIEMPRE_INMEDIATA` | **SIEMPRE INMEDIATA** (Email + WhatsApp con link 1 toque) a Omar / aprobador designado. **PROHIBIDO ENCOLAR.** |
| `MNT_PARADA_MAQUINA` / `MNT_HALLAZGO_CRITICO_C1` / `MNT_OT_CRITICA_CREADA` | `MANTENIMIENTO_FLOTA` | `SIEMPRE_INMEDIATA` | **SIEMPRE INMEDIATA** (Email + WhatsApp) incluso para Jorge, Omar, Alfonso y Yiara. **PROHIBIDO ENCOLAR.** |
| `MNT_OT_ASIGNADA` | `MANTENIMIENTO_FLOTA` | `OPERATIVA_ACCION` | **SIEMPRE INMEDIATA** al Técnico de Taller asignado. |
| `MNT_COSTO_SOBRE_UMBRAL` / `MNT_PM_VENCIDO` / `MNT_OT_ENVEJECIDA` / `MNT_CERT_POR_VENCER` | `MANTENIMIENTO_FLOTA` | `INFORMATIVA` | **ENCOLAR EN RESUMEN** para destinatarios en Modo Resumen (Alfonso, Jorge, Omar, Yiara). |

---

## 11. Arquitectura Backend Detallada (`ejecucion/backend_remoto`)

### 11.1. Nuevo Servicio Central: `src/services/notificacionDigestService.js`

Responsabilidades y funciones exportadas obligatorias:

1. **`SET EVENTOS_SIEMPRE_INMEDIATOS`:**
   ```javascript
   const EVENTOS_SIEMPRE_INMEDIATOS = new Set([
     'MNT_PARADA_MAQUINA',
     'MNT_HALLAZGO_CRITICO_C1',
     'MNT_OT_CRITICA_CREADA',
     'MNT_OT_ASIGNADA',
     'SOLICITUD_VB_GERENCIA_TOKEN',
     'OC_VB_GERENCIA_OMAR',
     'EVT-01_REENVIO_ENROLAMIENTO',
     'ASIGNACION_VISITA_TECNICA',
     'REASIGNACION_VISITA_TECNICA',
     'VISITA_TECNICA_ASIGNADA',
     'SOLICITUD_VISITA_COORDINADOR',
     'OT_ASIGNACION_TRIPULACION',
     'OT_SALIDA_AUTORIZADA_VIAJE',
     'ITS_RECHAZADO_CORRECCION',
     'ITS_TRANSICION_OBSERVADO',
     'REPORT_DIARIO_MANDANTE_EMAIL',
     'REPORT_DIARIO_MANDANTE_WHATSAPP'
   ]);
   ```

2. **`ensureDigestTablesAndSeed()`:**
   * Ejecuta idempotentemente el DDL de la Sección 9 (una vez por ciclo de vida del proceso con promesa cacheada `_initPromise`).
   * Ejecuta el seed idempotente de los 4 usuarios iniciales (**Jorge Ponce, Yiara Mendoza, Omar Ghiselini, Alfonso Porperello**).

3. **`resolverPreferenciaUsuario({ id_user, email })`:**
   * Busca en `tnot_preferencia_resumen p JOIN tsec_users u ON u.id_user = p.id_user` donde:
     * `($1::int IS NOT NULL AND p.id_user = $1)`
     * `OR ($2::text IS NOT NULL AND (LOWER(TRIM(u.email)) = LOWER(TRIM($2)) OR p.emails_alias @> to_jsonb(LOWER(TRIM($2))::text)))`
   * Retorna `{ aplicaModoResumen: Boolean, prefRow, userRow }`.

4. **`debeEncolarEnResumen(opts)`:**
   * Recibe `{ evento, destinatario, forzarInmediata, esResponsableAccionDirecta, naturaleza }`.
   * Si `forzarInmediata === true` o `esResponsableAccionDirecta === true` o `EVENTOS_SIEMPRE_INMEDIATOS.has(evento)` ➔ retorna `{ encolar: false }`.
   * Consulta `resolverPreferenciaUsuario({ id_user: destinatario?.id_user, email: destinatario?.email })`.
   * Si `prefRow && prefRow.modo_resumen_activo === true` ➔ retorna `{ encolar: true, prefRow, userRow }`.
   * En caso contrario ➔ retorna `{ encolar: false }`.

5. **`encolarEventoResumen(opts)`:**
   * Normaliza `categoria` a partir de `opts.categoria` o prefijo del `evento` (`ITS_*` ➔ `'ITS_LIQUIDACION'`, `EDP_*` ➔ `'EDP_FACTURACION'`, `VISITA_*` ➔ `'VISITAS_TERRENO'`, `REPORT_*` / `SLA_*` ➔ `'REPORT_DIARIO_SLA'`, `MNT_*` ➔ `'MANTENIMIENTO_FLOTA'`, `CRM_*` / `OT_*` / `PROYECTO_*` ➔ `'COMERCIAL_OT'`).
   * Extrae `id_proyecto`, `codi_proyecto`, `folio_referencia`, `cliente_nombre`, `titulo_corto`, `resumen_linea` (limpiando tags HTML de `emailData.subtitulo` / `emailData.contenido` a texto legible de máximo 240 caracteres si no viene `opts.digestMeta?.resumenLinea`) y `url_deep_link`.
   * Construye `dedup_key = opts.dedupKey || [evento, id_proyecto || '', folio_referencia || '', titulo_corto].join(':')`.
   * Ejecuta `INSERT INTO tnot_digest_queue (...) VALUES (...) ON CONFLICT (id_user_destino, dedup_key) WHERE estado = 'PENDIENTE' AND dedup_key IS NOT NULL DO UPDATE SET resumen_linea = EXCLUDED.resumen_linea, url_deep_link = EXCLUDED.url_deep_link, updated_payload... RETURNING id_digest_item`.

6. **`separarDestinatariosResumen(listaEmails = [], { emailsResponsablesDirectos = [] } = {})`:**
   * Helper diseñado para flujos que usan listas `para` y `cc` (como `estadoPagoController.js` y `reportDiarioController.js`).
   * Para cada correo en `listaEmails`:
     * Si está en `emailsResponsablesDirectos` (comparación lowercase trim), permanece en `inmediatos`.
     * Si pertenece a un usuario con `modo_resumen_activo = true`, se mueve al arreglo `paraResumen` (deduplicado por `id_user` para no encolar dos veces si venían dos alias del mismo usuario).
     * Si no está en Modo Resumen, permanece en `inmediatos`.
   * Retorna `{ inmediatos: string[], paraResumen: Array<{ id_user, email, nombre, telefono }> }`.

7. **`ejecutarCorteResumen({ slotCorte = 'MANUAL', idUserFiltro = null, forzar = false } = {})`:**
   * Obtiene la fecha actual en Chile (`fechaCorteCl`, formato `YYYY-MM-DD`) y hora local Chile (`HH:mm`) mediante `Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santiago', ... })`.
   * Consulta los usuarios con `modo_resumen_activo = true` que tengan el corte habilitado (`slotCorte === '09:00' ? corte_09 : slotCorte === '18:00' ? corte_18 : true`) y `($idUserFiltro IS NULL OR p.id_user = $idUserFiltro)`.
   * Por cada usuario elegible, abre transacción con `pool.connect()`:
     1. Si `slotCorte IN ('09:00', '18:00')` y `!forzar`, verifica si ya existe registro en `tnot_digest_ejecucion` para `(fechaCorteCl, slotCorte, id_user)`. Si ya existe, hace `CONTINUE` (idempotencia).
     2. Selecciona `SELECT * FROM tnot_digest_queue WHERE id_user_destino = $1 AND estado = 'PENDIENTE' ORDER BY categoria ASC, created_at ASC FOR UPDATE SKIP LOCKED`.
     3. **Regla `INV-DIGEST-04` (Cola Vacía):** Si `rows.length === 0`, libera transacción y **NO envía correo ni WhatsApp** (si es corte automático, no ensucia la bandeja del usuario; si se agregan ítems 10 minutos después dentro de la misma media hora, solo se sella el corte cuando despacha o al cerrar la ventana, o bien sella ejecución con `total_items = 0, email_enviado = false, wsp_enviado = false` únicamente en el minuto exacto `09:00` / `18:00` para garantizar un corte puntual limpio).
        * *Precisión determinista:* El worker evalúa cada 60 segundos; dispara cuando `(hora === 9 && minuto >= 0 && minuto <= 15)` para `'09:00'` y `(hora === 18 && minuto >= 0 && minuto <= 15)` para `'18:00'`, insertando primero `INSERT INTO tnot_digest_ejecucion (fecha_corte_cl, slot_corte, id_user_destino, total_items) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING RETURNING id_ejecucion`. Si `rows.length === 0`, igual registra `total_items = 0` (sin enviar email/WSP) para sellar el slot de las `09:00` o `18:00` en punto; todo evento que ocurra a las `09:05` queda retenido limpiamente para el corte de las `18:00`!
     4. Si `rows.length > 0`:
        * Renderiza el HTML consolidado por categorías (Sección 12.1) y, si `pref.recibir_email_resumen`, invoca `notificacionService.despacharEmailSmtp(...)`.
        * Renderiza el texto corto WhatsApp (Sección 12.2) y, si `pref.recibir_wsp_resumen && telefonoEfectivo`, invoca `notificacionService.despacharWhatsAppHttp(...)`.
        * Actualiza `tnot_digest_queue SET estado = 'ENVIADO', id_ejecucion = $idEjec, sent_at = CURRENT_TIMESTAMP WHERE id_digest_item = ANY($ids::bigint[])`.
        * Actualiza `tnot_digest_ejecucion` con `email_enviado`, `wsp_enviado`, `resultado_json` y registra auditoría en `tnot_notification_log` con evento `'DIGEST_EJECUTIVO_CONSOLIDADO'`.

8. **`iniciarWorkerDigest()` en `ejecucion/backend_remoto/index.js`:**
   * Se invoca al levantar el servidor (`app.listen`).
   * Siempre ejecuta `ensureDigestTablesAndSeed()` (tanto en DEV como en PROD) para que las tablas y el mantenedor estén operativos.
   * El `setInterval` automático cada `60 * 1000` ms solo despacha cortes por reloj cuando `isProd || process.env.ENABLE_DIGEST_WORKER === 'true'`. En DEV sin esa bandera, los cortes se disparan de forma controlada desde `POST /api/notificaciones/resumen/ejecutar` (UI o test QA).

### 11.2. Integración Transparente en `src/services/notificacionService.js`
En `despacharNotificacion(opts = {})`:
1. Antes de entrar a los bloques `// Canal EMAIL` y `// Canal WHATSAPP`, calcular `urlFinal = construirDeepLink(deepLink)`.
2. Invocar `const decision = await notificacionDigestService.debeEncolarEnResumen({ evento, destinatario, forzarInmediata: Boolean(opts.forzarInmediata), esResponsableAccionDirecta: Boolean(opts.esResponsableAccionDirecta), naturaleza: opts.naturaleza });`.
3. Si `decision.encolar === true`:
   * Llamar a `const item = await notificacionDigestService.encolarEventoResumen({ ...opts, evento, destinatario, urlFinal, userRow: decision.userRow });`
   * Registrar en `registrarLogAuditoria({ evento, canal: 'DIGEST_QUEUE', destinatario: decision.userRow?.email || emailDest, payload: { id_digest_item: item?.id_digest_item, urlFinal }, resultado: { queued: true } })`.
   * Retornar inmediatamente `{ success: true, queued_for_digest: true, id_digest_item: item?.id_digest_item, urlGenerada: urlFinal, resultados: { digest: item } }`.
4. Si `decision.encolar === false`, continuar exactamente con el despacho inmediato actual (Email y/o WhatsApp).

---

## 12. Diseño Exacto de Plantillas de Salida (Eslabón 5)

### 12.1. Correo Electrónico HTML Consolidado (09:00 y 18:00 hrs)
* **Asunto:** `[GSP] Resumen Ejecutivo de Operaciones (${slotLabel} hrs) — ${totalItems} actualizaciones` *(en DEV, `messageModel.js` antepone automáticamente `[SANDBOX DEV]`)*.
* **Título Cabecera (`obtenerPlantillaHTML`):** `Resumen Ejecutivo de Operaciones (${slotLabel} hrs)`
* **Subtítulo:** `Hola ${nombreDest}, aquí tienes el consolidado de ${totalItems} novedades registradas desde el último corte (${fechaFormateadaCl}).`
* **Cuerpo (`contenido` HTML):**
  * Tarjeta resumen superior con píldoras de conteo por categoría activa.
  * Bloques ordenados únicamente para las categorías con `items.length > 0`, en este orden canónico:
    1. `ITS y Liquidaciones de Servicio` (`ITS_LIQUIDACION`)
    2. `Estados de Pago y Facturación` (`EDP_FACTURACION`)
    3. `Reports Diarios y Alertas SLA` (`REPORT_DIARIO_SLA`)
    4. `Comercial, Preventa y Órdenes de Trabajo` (`COMERCIAL_OT`)
    5. `Visitas Técnicas a Terreno` (`VISITAS_TERRENO`)
    6. `Mantenimiento y Flota` (`MANTENIMIENTO_FLOTA`)
    7. `Otras Notificaciones` (`OTROS`)
  * Cada bloque renderiza una tabla HTML compatible con clientes de correo (estilos inline oscuros/corporativos coherentes con `messageModel.js`):
    * Columnas: **Hora (`HH:mm`)** | **OT / Folio** | **Cliente / Detalle** | **Acción** (`<a href="${item.url_deep_link}">Abrir &rarr;</a>`).
* **Botón Principal Inferior:** `botonTexto: 'ABRIR TORRE DE CONTROL GSP'`, `botonUrl: '${BASE_URL_WEB}/torre'`.

### 12.2. Mensaje Corto de Resumen por WhatsApp
Un único mensaje compacto por usuario y corte (máximo 12 líneas, sin repetir el detalle de cada OT para no saturar el chat móvil):

```text
📊 *GRÚAS SAN PABLO — RESUMEN EJECUTIVO ({slotLabel} hrs)*
Hola *{nombreCorto}*, tienes *{totalItems}* novedades consolidadas en este corte:

{lineasCategoriasActivas}

📧 El detalle con enlaces directos por cada OT fue enviado a tu correo (*{emailDestino}*).
📲 *Torre de Control:*
{BASE_URL_WEB}/torre
```
Donde `{lineasCategoriasActivas}` incluye **solo** categorías con conteo `> 0`, por ejemplo:
* `• ITS / Liquidación: *3*`
* `• EDP / Facturación: *2*`
* `• Reports / SLA: *8*`
* `• Comercial / OTs: *1*`

---

## 13. Mapa Exacto de Intervención por Archivo (Guía Quirúrgica para el Agente Ejecutor)

El agente ejecutor DEBE intervenir únicamente los siguientes archivos y puntos exactos (cero modificaciones fuera de este alcance):

### 13.1. Base de Datos y Servicios Core Backend
1. **`ejecucion/backend_remoto/src/database/migrations/20261211_dev18_notificaciones_resumen.sql`** *(Crear)*:
   * Script DDL idempotente de la Sección 9 (sin esquemas hardcodeados).
2. **`ejecucion/backend_remoto/src/services/notificacionDigestService.js`** *(Crear)*:
   * Implementar todas las funciones especificadas en la Sección 11.1.
3. **`ejecucion/backend_remoto/src/services/notificacionService.js`** *(Editar)*:
   * Importar `notificacionDigestService` y agregar la compuerta de intercepción Digest al inicio de `despacharNotificacion` (Sección 11.2).
   * Soportar `opts.digestMeta` (`{ categoria, id_proyecto, codi_proyecto, folio_referencia, cliente_nombre, titulo_corto, resumen_linea, dedup_key }`) y `opts.esResponsableAccionDirecta` / `opts.forzarInmediata`.
   * Reemplazar `${SCHEMA}.tnot_notification_log` por `tnot_notification_log` limpio (cumplimiento Artículo 5).
4. **`ejecucion/backend_remoto/index.js`** *(Editar)*:
   * Inicializar `notificacionDigestService.iniciarWorkerDigest({ enableAutoSchedule: isProd || process.env.ENABLE_DIGEST_WORKER === 'true' })`.

### 13.2. Rutas y Controlador de Administración de Notificaciones
5. **`ejecucion/backend_remoto/src/controllers/notificacionesController.js`** *(Editar)*:
   * Conservar `getNotificaciones` y `tick` existentes para retrocompatibilidad, y añadir:
     * `getPreferenciasResumen(req, res)`
     * `updatePreferenciaResumen(req, res)` (validando `HTTP 422` si `modo_resumen_activo && (!recibir_email_resumen || (!corte_09 && !corte_18))`)
     * `getColaResumen(req, res)`
     * `getHistorialResumen(req, res)`
     * `ejecutarCorteManual(req, res)`
     * `despacharEventoOperacionalInterno(req, res)` (endpoint canónico consumido por `GestorOportunidades.vue`).
6. **`ejecucion/backend_remoto/src/routes/notificacionesRoutes.js`** *(Editar)*:
   * Montar los 6 endpoints anteriores con middleware de autenticación JWT (`authMiddleware`).

### 13.3. Refactorización Quirúrgica de Controladores Emisores de Spam
7. **`ejecucion/backend_remoto/src/controllers/itsController.js`** *(Editar — Regla `INV-DIGEST-06`)*:
   * **Flujo ITS Transición (~L3935-3970 `ITS_TRANSICION_PENDIENTE_VERIFICACION`):**
     * Marcar `esResponsableAccionDirecta: true` **únicamente** para el administrador/verificador operativo distinto del usuario elaborador (`adm.id_user !== idUsuarioActual` y excluyendo a `id_user = 65` / `ymendoza@` cuando Yiara es quien elaboró); si Yiara u otro ejecutivo en Modo Resumen figura como copia informativa, enviar con `esResponsableAccionDirecta: false, naturaleza: 'INFORMATIVA'`.
   * **Flujo ITS Transición (~L4054 `ITS_TRANSICION_OBSERVADO`):** Mantener `esResponsableAccionDirecta: true` al elaborador.
   * **Flujo ITS Transición (~L4228 `ITS_TRANSICION_PENDIENTE_CONTABILIDAD`):** Mantener `esResponsableAccionDirecta: true` únicamente a Contabilidad.
   * **Flujo ITS Transición (~L4403 `ITS_TRANSICION_APROBADO_FINAL`):** Pasar `naturaleza: 'INFORMATIVA', esResponsableAccionDirecta: false` + `digestMeta` con folio ITS, cliente y venta neta (para Jorge, Yiara, Omar y Alfonso se encolará automáticamente).
   * **Flujo ITS Estándar Paso 1 -> Paso 2 (~L4905-4965 `ITS_ELABORADO_VB_JEFATURA`):**
     * Separar destinatarios: el responsable de Jefatura de Operaciones que debe firmar el Paso 2 (excluyendo al propio usuario firmante del Paso 1 y excluyendo copias pasivas como Omar `id_user` 2/66 o Yiara `id_user` 65 si ella elaboró) recibe `esResponsableAccionDirecta: true`. Los demás involucrados reciben `esResponsableAccionDirecta: false, naturaleza: 'INFORMATIVA'` (van al Resumen).
     * Eliminar el envío SMTP suelto de auto-confirmación en ~L4953 (`"Confirmación: Has elaborado el ITS..."`).
   * **Flujo ITS Estándar Paso 2 -> Paso 3 (~L5009-5068 `ITS_APROBADO_CONTABILIDAD`):**
     * En la query SQL de ~L5013: cambiar `WHERE (ur.id_rol = 33 OR u.id_user IN (61, 19))` a `WHERE (ur.id_rol = 33 OR u.id_user = 61)` (quitando a `19` de Contabilidad) y pasar `esResponsableAccionDirecta: true` a Contabilidad.
     * Reemplazar el `despacharEmailSmtp` directo al analista elaborador (~L5054) por `notificacionService.despacharNotificacion({ evento: 'ITS_PASO2_APROBADO_INFO', naturaleza: 'INFORMATIVA', ... })` para que a Yiara le entre en su Resumen en vez de correo suelto.
   * **Flujo ITS Estándar Paso 3 Concluido (~L5129-5180 `ITS_CONCLUIDO_EDP_AUTORIZADO`):**
     * Pasar `naturaleza: 'INFORMATIVA', esResponsableAccionDirecta: false` y `digestMeta` completo (`id_proyecto`, `folio_referencia: its.folio_its`).
   * **Flujo ITS Rechazo (~L5282 `ITS_RECHAZADO_CORRECCION`):**
     * Pasar `esResponsableAccionDirecta: true` al analista elaborador que debe corregir.

8. **`ejecucion/backend_remoto/src/controllers/reportDiarioController.js`** *(Editar — Fin del Spam por Report Validado)*:
   * En ~L4860-4880 (al validar un Report Diario): reemplazar el bucle `despacharEmailSmtp` hacia `['logistica@arriendosanpablo.cl', 'j.poncenavarrete@gmail.com', validadorUser.email]` por llamadas a `notificacionService.despacharNotificacion({ evento: 'REPORT_DIARIO_VALIDADO_INTERNO', canales: ['EMAIL'], naturaleza: 'INFORMATIVA', digestMeta: { categoria: 'REPORT_DIARIO_SLA', id_proyecto, codi_proyecto: codiOT, folio_referencia: folioCanonico, titulo_corto: ... } })`. Si existe `nuevoOpEmail` (operador reasignado/notificado), mantener envío inmediato para el operador.
   * Mantener intacto el despacho Opt-In al Cliente Mandante (~L1291 y ~L1352).

9. **`ejecucion/backend_remoto/src/controllers/estadoPagoController.js`** *(Editar — Regla `INV-DIGEST-07`)*:
   * En `EDP_SOLICITUD_MODIFICACION` (~L2550): pasar `digestMeta` y mantener `esResponsableAccionDirecta: true` solo para Contabilidad (`mseguel@`), dejando `naturaleza: 'INFORMATIVA'` para destinatarios en Modo Resumen.
   * En los despachos SMTP de ~L2793 (EDP Interno Pago Previo), ~L2819 (EDP Crédito Cliente + `ccInstitucionales`), ~L3233 (EDP Devuelto Observado: `emailYiara` y `emailFirmantePrevio` van en `emailsResponsablesDirectos` inmediatos, pero `ccDevolucionList` pasa por `separarDestinatariosResumen`), ~L3307 (Estado Avance Cliente + CC), ~L3389 (EDP Firmado Paso 1 -> Maritza Contabilidad va en `emailsResponsablesDirectos`, mientras Omar, Jorge y Yiara-CC pasan a `encolarEventoResumen`), ~L3708 (Despacho EDP Cliente + CC `controlflota@`) y ~L4558 (Constancia Recepción OC -> Maritza inmediata, `omar.ghiselini@` en CC pasa a `encolarEventoResumen`):
     * Usar `notificacionDigestService.separarDestinatariosResumen(...)` para limpiar los `CC` / `para` de usuarios en Modo Resumen y encolar sus copias en `tnot_digest_queue` con su `deepLink` y enlace al PDF del EDP.

10. **`ejecucion/backend_remoto/src/controllers/signatureController.js`** *(Editar)*:
    * En ~L868 (`VISITA_TERRENO_COMPLETADA`): corregir la estructura `contexto` -> `emailData` + `deepLink` canónicos de `notificacionService.despacharNotificacion`, marcando `esResponsableAccionDirecta: true` únicamente cuando `LOWER(d.email) === LOWER(srvRow.comercial_email)` (y solo si ese comercial no es un usuario en Modo Resumen; o `naturaleza: 'INFORMATIVA'` para todos los supervisores, de modo que Jorge, Yiara, Omar y Alfonso lo reciban en su Resumen).

11. **`ejecucion/backend_remoto/src/services/slaAuditorService.js`** *(Editar)*:
    * Refactorizar `ejecutarAlertasSLA`: eliminar el envío individual de Email + WhatsApp por cada OT dentro del `for (const ot of otsParaAlertar)`.
    * Encolar cada OT incumplida en `tnot_digest_queue` (`evento: 'SLA_INCUMPLIMIENTO_PMO_13HRS'`, `categoria: 'REPORT_DIARIO_SLA'`) para los destinatarios en Modo Resumen, y si se invoca con `forzar = true` desde UI de auditoría SLA, consolidar todas las OTs en **1 único correo tabular y 1 único WhatsApp resumen** por destinatario (cero bucle 1-a-1).

12. **`ejecucion/backend_remoto/src/controllers/mantenimientoController.js` y `src/services/mantenimientoAlertasService.js`** *(Editar)*:
    * En `mantenimientoController.js`:
      * `MNT_PARADA_MAQUINA` (~L632): añadir `forzarInmediata: true` (crítico en línea).
      * `MNT_OT_CRITICA_CREADA` (~L102) y `MNT_HALLAZGO_CRITICO_C1` (~L495): reparar la firma rota (`usuarioDestino` / `cuerpoHtml` / `mensajeWsp`) al contrato real de `despacharNotificacion` (`destinatario`, `emailData.contenido`, `wspData.mensaje`, `deepLink`) consultando a los responsables activos de Operaciones/Taller y marcando `forzarInmediata: true`.
      * `MNT_COSTO_SOBRE_UMBRAL` (~L228): reparar firma al contrato real con `naturaleza: 'INFORMATIVA'` (entra al Resumen de Gerencia/Operaciones).
    * En `mantenimientoAlertasService.js`:
      * Reparar firma de `MNT_PM_VENCIDO`, `MNT_OT_ENVEJECIDA`, `MNT_CERT_POR_VENCER` resolviendo destinatarios reales en Modo Resumen / Jefatura Taller con `naturaleza: 'INFORMATIVA'` y `dedup_key` diario para que se integren limpiamente al Resumen de las `09:00` y `18:00` hrs.

13. **`ejecucion/backend_remoto/src/controllers/proyectosController.js` y `comprasController.js`** *(Editar)*:
    * En `proyectosController.js` (~L609 `PROYECTO_REVERSADO_A_COMERCIAL`): marcar `esResponsableAccionDirecta: Number(u.id_user) === Number(idEjecutivo)` para que al vendedor que debe corregir la cotización le llegue inmediato, mientras que a `targetIds = [19, 65, 66]` (Jorge, Yiara, Omar) se les encole en Resumen (`naturaleza: 'INFORMATIVA'`).
    * En `comprasController.js` (~L222 `enviarVbOmar`): mantener envío inmediato incondicional (V°B° de Gerencia en línea).

### 13.4. Frontend Web (`ejecucion/frontend`)
14. **`ejecucion/frontend/src/views/CRM/GestorOportunidades.vue`** *(Editar)*:
    * Mantener intactos los envíos inmediatos a **Cliente** (`ModalEnviarCotizacion.vue` / `enviarCotizacionPorCorreo`, quitando solo el string estático `jponce@gruassanpablo.cl` si se inyectaba en CC), a **Tripulación** (Operador/Rigger/Chofer en ~L18606 y ~L19158) y a **Coordinador de Patio** (~L18642).
    * Reemplazar los avisos internos de pipeline (`~L12491` y `~L16570` Nuevo Requerimiento a Operaciones; `~L12583` y `~L16645` Requerimiento Aprobado / Con Observaciones Diff; `~L18563` OT Confirmada en Preparación; y la copia interna `operaciones@arriendosanpablo.cl` en `~L19155`) por llamadas a `POST /api/notificaciones/evento-operacional`, permitiendo que el backend enrute a Modo Resumen para Jorge, Yiara, Omar y Alfonso y audite todo en BD.
15. **`ejecucion/frontend/src/components/mantenedores/MantenedorNotificacionesResumen.vue`** *(Crear)* y **`ejecucion/frontend/src/views/Mantenedores.vue`** *(Editar)*:
    * Agregar la pestaña `Notificaciones & Resumen` en `Mantenedores.vue` con la gestión de preferencias, visor de cola pendiente, historial de cortes `09:00` / `18:00` y botón `Ejecutar Corte Ahora`.

---

## 14. Protocolo de Verificación y Certificación QA en DEV (Sin Tocar PROD)

1. **Restricciones Inviolables de Ejecución:**
   * **PROHIBIDO** levantar backend local (`npm run dev` / `node index.js` local). El backend corre exclusivamente en el servidor remoto DEV (`PM2 id 10` / `sch_leangsp`), y solo se despliega/reinicia en DEV tras autorización explícita del usuario.
   * **PROHIBIDO** tocar `.env.production`, `sch_leangsp_prod` o procesos de Producción.
   * **Compilación Frontend Limpia:** `npm run build` en `ejecucion/frontend` debe finalizar con `exit code 0`.

2. **Matriz de Pruebas Empíricas E2E (Caja Blanca SQL + API + UI):**
   * **Caso QA-01 (Seed de los 4 Ejecutivos):** Verificar en `tnot_preferencia_resumen` que Jorge Ponce, Yiara Mendoza, Omar Ghiselini y Alfonso Porperello existan con `modo_resumen_activo = true`, `recibir_email_resumen = true`, `recibir_wsp_resumen = true`, `corte_09 = true`, `corte_18 = true`.
   * **Caso QA-02 (Retención Efectiva de Eventos Informativos):** Disparar en DEV un evento `VISITA_TERRENO_COMPLETADA`, una validación de Report Diario (`REPORT_DIARIO_VALIDADO_INTERNO`) y una transición ITS donde Jorge/Yiara/Omar/Alfonso no son el firmante activo. Comprobar en `tnot_digest_queue` que se insertan con `estado = 'PENDIENTE'` y que **NO** se emitió SMTP/WhatsApp individual para ellos, mientras que el firmante activo (ej. Contabilidad en Paso 3 ITS o Tripulación en OT) **SÍ** recibió su notificación inmediata.
   * **Caso QA-03 (Bypass Inmediato Crítico):** Disparar en DEV un aviso `MNT_PARADA_MAQUINA` y una `SOLICITUD_VB_GERENCIA_TOKEN` (Omar). Comprobar en `tnot_notification_log` que ambos salieron **inmediatamente** por `EMAIL` + `WHATSAPP` (redirigidos al Sandbox DEV) y **NO** quedaron retenidos en `tnot_digest_queue`.
   * **Caso QA-04 (Ejecución de Corte Consolidado `09:00` / `18:00` e Idempotencia):** Invocar `POST /api/notificaciones/resumen/ejecutar` con `{ "slot_corte": "09:00" }`. Verificar:
     1. Que se envía **1 único correo HTML consolidado** y **1 único WhatsApp corto** por ejecutivo con ítems pendientes.
     2. Que los ítems pasan a `estado = 'ENVIADO'` con `id_ejecucion` poblado.
     3. Que al volver a invocar `{ "slot_corte": "09:00" }` el mismo día sin `forzar`, retorna `0` envíos duplicados gracias a `uq_tnot_digest_slot_diario` y `INV-DIGEST-04` (cola vacía = cero correos vacíos).
   * **Caso QA-05 (Consola Web `Mantenedores.vue`):** Captura visual de la pestaña `Notificaciones & Resumen` mostrando los 4 usuarios, contadores, cola e historial de cortes.
