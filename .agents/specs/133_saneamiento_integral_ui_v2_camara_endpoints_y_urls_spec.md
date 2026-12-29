# SPEC-133 — Plan Maestro de Ejecución para IA Liviana: Saneamiento Integral PWA Terreno V2 (Cámara Stitch Light, Aislamiento V1 y Conexión Total de Endpoints)

- **Estado:** Aprobado por Usuario (`1.- B. 2.- Si.`, `2026-12-18`)
- **Diseñado para:** Ejecución determinista con **IA Liviana** (agentes secuenciales o subagentes paralelos `self` + verificador `browser` con `Model: "flash"`).
- **Workspace:** `C:\Users\sgaja\.gemini\antigravity\worktrees\Propuesta Gestión Operación Grúas\rediseno_app_ui`
- **Entorno Destino Exclusivo:** DEV (`https://servidor.leanglobal.cl/pwa-gsp-dev-v2/` y `https://servidor.leanglobal.cl/lg-gsp-dev/api`, PM2 ID `10`, PostgreSQL schema `sch_leangsp`).

---

## 0. Reglas Inviolables para el Agente Ejecutor Liviano

1. **Shell Windows PowerShell 5.1:** Está **PROHIBIDO** encadenar comandos con `&&` o `||`. Usa `;` y verifica códigos de salida. Todo script Node temporal debe guardarse como `.cjs` en la carpeta `scratch/` de la conversación (jamás usar `node -e` multilínea con comillas anidadas en PowerShell).
2. **Bloqueo de Entornos:** Está **ESTRICTAMENTE PROHIBIDO**:
   - Levantar backend local (`npm start`, `npm run dev`, `nodemon`).
   - Tocar Producción (`PM2 13`, `sch_leangsp_prod`, `.env.production`, `/var/www/html/pwa-gsp-prod/`).
   - Tocar la PWA V1 desplegada en `/var/www/html/pwa-gsp-dev/`.
3. **Prohibición de Emoji:** Nunca incluir el emoji de grúa de construcción en código, comentarios, logs ni respuestas.
4. **Cero Parches / Cero Invenciones:** Ejecuta **exactamente** los bloques `Target` / `Replacement` y archivos completos especificados en los Paquetes 1 a 5. No inventes botones de bypass, formularios de login alternativos ni campos fuera de este documento.
5. **Protección del Backend DEV (`v2.0.55`):** Antes de subir cualquiera de los 3 archivos backend del Paquete 1 al servidor DEV (`138.255.103.18`, puerto SSH `1295`), aplica únicamente las ediciones puntuales aquí descritas sobre los archivos ya sincronizados en `ejecucion/backend_remoto/src/` (que ya contienen `v2.0.53 + V2`), verifica `node -c` en cada uno y súbelos por SFTP reiniciando únicamente `pm2 restart 10`.

---

## Mapa de Paralelización (Sin Colisión de Archivos)

Los **Paquetes 1, 2, 3 y 4** no comparten ningún archivo entre sí y pueden ejecutarse en paralelo mediante 4 subagentes livianos (`TypeName: "self"`, `Workspace: "inherit"`) o en secuencia estricta, seguidos obligatoriamente por el **Paquete 5** (Build + Deploy + Certificación E2E):

| Paquete | Responsabilidad | Archivos Exactos que Toca |
| :--- | :--- | :--- |
| **Paquete 1** | Backend DEV: orden de rutas `/viajes/pwa-v2/*`, neutralidad de schema SQL y firma/datos PDF en Plan de Izaje | `ejecucion/backend_remoto/src/routes/viajeRoutes.js`<br>`ejecucion/backend_remoto/src/controllers/reportDiarioController.js`<br>`ejecucion/backend_remoto/src/routes/planIzajeRoutes.js` |
| **Paquete 2** | Cámara In-App Stitch Light V2 (`CameraModalV2.vue`) + erradicación de modo oscuro e interceptor cámara V1 | `ejecucion/pwa/src/components/v2/CameraModalV2.vue` *(nuevo)*<br>`ejecucion/pwa/src/components/v2/PhotoSlotV2.vue`<br>`ejecucion/pwa/src/main.js`<br>`ejecucion/pwa/public/index.html`<br>`ejecucion/pwa/src/assets/tailwind.css` |
| **Paquete 3** | Ocultamiento de Taller V1 (Opción B), blindaje de escapes en Router V2 y helper canónico de URLs Media/PDF | `ejecucion/pwa/src/services/pwaV2Service.js`<br>`ejecucion/pwa/src/composables/usePermisosV2.js`<br>`ejecucion/pwa/src/components/v2/AppHeaderV2.vue`<br>`ejecucion/pwa/src/router/index.js` |
| **Paquete 4** | Conexión fina de hojas aguas abajo (`DetalleOtV2`, `ReportDiarioV2`, `SurveyRendererV2`, `PlanIzajeV2`, `ActaEntregaRetiroV2`) | `ejecucion/pwa/src/views/v2/DetalleOtV2.vue`<br>`ejecucion/pwa/src/views/v2/ReportDiarioV2.vue`<br>`ejecucion/pwa/src/components/v2/SurveyRendererV2.vue`<br>`ejecucion/pwa/src/views/v2/PlanIzajeV2.vue`<br>`ejecucion/pwa/src/views/v2/ActaEntregaRetiroV2.vue` |
| **Paquete 5** | Auditoría estática, compilación limpia `build:dev:v2`, despliegue DEV (`PM2 10` + Nginx) y certificación E2E API + Browser `390×844` | Scripts en `scratch/` + deploy a `/home/nodeadmin/proyectos/lean-services-gsp/src/` y `/var/www/html/pwa-gsp-dev-v2/` |

---

## PAQUETE 1 — Backend DEV (Rutas, Esquema SQL y Plan de Izaje)

### Tarea 1.1 — Corregir colisión `/:token/combustible` vs `/pwa-v2/combustible` en `viajeRoutes.js`
- **Archivo:** `ejecucion/backend_remoto/src/routes/viajeRoutes.js`
- **Causa del bug actual:** `router.post('/:token/combustible', ...)` está en la línea 17 antes de `router.post('/pwa-v2/combustible', ...)` en la línea 35, por lo que Express interpreta `pwa-v2` como `:token` y devuelve `HTTP 500: Viaje no encontrado`.
- **Reemplazar el contenido completo de `ejecucion/backend_remoto/src/routes/viajeRoutes.js` por:**

```javascript
const express = require('express');
const router = express.Router();
const viajeController = require('../controllers/viajeController');
const reportDiarioController = require('../controllers/reportDiarioController');

// 1. Endpoints Desacoplados PWA V2 (DEBEN ir antes de /:token para evitar colisión de parámetros)
router.post('/pwa-v2/inicio', viajeController.registrarInicioPwaV2);
router.post('/pwa-v2/termino', viajeController.registrarTerminoPwaV2);
router.post('/pwa-v2/combustible', viajeController.registrarCombustiblePwaV2);
router.get('/pwa-v2/proyecto/:id_proyecto', viajeController.getResumenViajesProyectoPwaV2);

// 2. Acceso Móvil por Usuario (PWA V1)
router.get('/usuario/activo', viajeController.getViajeActivo);
router.get('/usuario/:id_user/activo', viajeController.getViajeActivo);

// 2.B Cierre Administrativo PMO (REQ-1201)
router.post('/cerrar-administrativo/:id_log', viajeController.cerrarViajeAdministrativo);
router.post('/:id_log/cerrar-administrativo', viajeController.cerrarViajeAdministrativo);

// 3. Gestión desde CRM / Torre de Control
router.post('/asignar', viajeController.crearOAsignarViaje);
router.get('/proyecto/:id_proyecto', viajeController.getViajesPorProyecto);

// 4. Acceso Móvil por Token (Público / PWA V1 — rutas parametrizadas al final)
router.get('/:token', viajeController.getViajePorToken);
router.post('/:token/salida', viajeController.registrarSalida);
router.post('/:token/combustible', viajeController.registrarCombustible);
router.post('/:token/llegada', viajeController.registrarLlegada);
router.post('/:token/ping', viajeController.registrarPing);

// Alias de compatibilidad hacia el servicio canónico de Report Diario
router.post('/:token/reporte-diario', (req, res, next) => {
  req.body.token_viaje = req.params.token;
  return reportDiarioController.guardarReportDiario(req, res, next);
});

module.exports = router;
```

### Tarea 1.2 — Eliminar `sch_leangsp.` hardcodeado en `reportDiarioController.js`
- **Archivo:** `ejecucion/backend_remoto/src/controllers/reportDiarioController.js`
- **Instrucción exacta:** En la sección final del archivo (desde `// 11. Bandeja PWA V2:` hasta `module.exports = reportDiarioController;`, aproximadamente líneas `7171–7979`), reemplazar todas las ocurrencias del prefijo literal `sch_leangsp.` por cadena vacía `""` (para que `FROM sch_leangsp.tpry_proyecto`, `sch_leangsp.tedp_reporte_avance`, `sch_leangsp.tsrv_survey`, `sch_leangsp.tequ_equipo`, `sch_leangsp.tfmg_file`, etc. queden como `tpry_proyecto`, `tedp_reporte_avance`, `tsrv_survey`, `tequ_equipo`, `tfmg_file`, usando el `search_path` activo del pool tanto en DEV `sch_leangsp` como en PROD `sch_leangsp_prod`).
- **Verificación obligatoria post-edición:** Ejecutar búsqueda en `reportDiarioController.js` desde la línea `7170` al final confirmando `0` ocurrencias de `sch_leangsp.`.

### Tarea 1.3 — Conectar `id_doc_firma_supervisor` y datos reales del PDF en `planIzajeRoutes.js`
- **Archivo:** `ejecucion/backend_remoto/src/routes/planIzajeRoutes.js`
- **Edición 1 (`Target` en destructuring de `POST /guardar`, líneas ~141–147):**
```javascript
      aparejos = [],
      operador = {},
      rigger = {},
      supervisor = {},
      id_doc_firma_supervisor = null,
      pin_fes = ''
    } = req.body;
```
- **Edición 2 (`Target` en construcción de `firmaSup` y `pdfData`, líneas ~214–252):**
  Reemplazar:
```javascript
    const firmaOp = buildFesSignature(operador, 'Operador Grúa');
    const firmaRig = buildFesSignature(rigger, 'Rigger Calificado');
    const firmaSup = buildFesSignature(supervisor, 'Jefe Maniobra / Supervisor');

    // Generar PDF Oficial A4 con Croquis Vectorial SVG
    const relDir = buildStoragePath('GSP', 'surveys', process.env.APP_ENV || 'dev');
    const targetDir = path.join(STORAGE_ROOT, relDir);
    if (!fs.existsSync(targetDir)) fs.mkdirSync(targetDir, { recursive: true });

    const pdfFileName = `Plan_Izaje_OT_${id_proyecto}_${Date.now()}.pdf`;
    const pdfFullPath = path.join(targetDir, pdfFileName);

    const pdfData = {
      folio: folioPlan,
      ot_codigo: `OT-${id_proyecto}`,
      fecha_hora: timestampStr,
      cliente: pry.cliente_nombre || crm.razon_social || pry.nombre_proyecto || 'Cliente Industrial',
      locacion: crm.obra_direccion || pry.direccion || pry.nombre_proyecto || 'Faena Operacional',
      grua_modelo: equipoObj.marca ? `${equipoObj.marca} ${equipoObj.modelo || ''}`.trim() : (req.body.grua_modelo || 'Liebherr LTM 1090-4.2 (90 Ton)'),
      grua_patente: equipoObj.patente || req.body.grua_patente || 'S/P',
      contrapeso_ton: req.body.contrapeso_ton || '22.5 Ton (100%)',
      estabilizadores: req.body.estabilizadores || '100% Extendidos (8.0m x 7.5m)',
      elemento_izar,
      viento_kmh,
      radio_max_m,
      largo_pluma_m,
      angulo_deg,
      peso_neto_kg: pNeto,
      peso_gancho_kg: pGancho,
      peso_yugo_kg: pYugo,
      peso_aparejos_kg: pAparejos,
      capacidad_tabla_kg: capTablaKg,
      aparejos: Array.isArray(aparejos) && aparejos.length > 0 ? aparejos : undefined,
      operador: firmaOp,
      rigger: firmaRig,
      supervisor: firmaSup,
      logoBase64
    };
```
  Por:
```javascript
    const firmaOp = buildFesSignature(operador, 'Operador Grúa');
    const firmaRig = buildFesSignature(rigger, 'Rigger Calificado');
    const idDocFirmaSupNum = Number(id_doc_firma_supervisor || supervisor?.id_doc_firma || 0) || null;
    const firmaSup = {
      ...buildFesSignature(supervisor, 'Jefe Maniobra / Supervisor'),
      id_doc_firma: idDocFirmaSupNum,
      url_firma: idDocFirmaSupNum ? `/api/v1/storage/view/${idDocFirmaSupNum}` : null
    };

    // Generar PDF Oficial A4 con Croquis Vectorial SVG
    const relDir = buildStoragePath('GSP', 'surveys', process.env.APP_ENV || 'dev');
    const targetDir = path.join(STORAGE_ROOT, relDir);
    if (!fs.existsSync(targetDir)) fs.mkdirSync(targetDir, { recursive: true });

    const pdfFileName = `Plan_Izaje_OT_${id_proyecto}_${Date.now()}.pdf`;
    const pdfFullPath = path.join(targetDir, pdfFileName);

    const clienteLabel = pry.cliente_nombre || crm.razon_social || pry.nombre_proyecto || 'Cliente Industrial';
    const locacionLabel = crm.obra_direccion || pry.direccion || pry.nombre_proyecto || 'Faena Operacional';
    const gruaModeloLabel = equipoObj.marca ? `${equipoObj.marca} ${equipoObj.modelo || ''}`.trim() : (req.body.grua_modelo || 'Grúa Móvil Telescópica');
    const gruaPatenteLabel = equipoObj.patente || req.body.grua_patente || 'S/P';

    const pdfData = {
      folio: folioPlan,
      folio_plan: folioPlan,
      ot_codigo: pry.codi_proyecto || `OT-${id_proyecto}`,
      codi_proyecto: pry.codi_proyecto || `OT-${id_proyecto}`,
      fecha_hora: timestampStr,
      cliente: clienteLabel,
      locacion: locacionLabel,
      cliente_faena: `${clienteLabel} · ${locacionLabel}`,
      grua_modelo: gruaModeloLabel,
      equipo_nombre: gruaModeloLabel,
      grua_patente: gruaPatenteLabel,
      equipo_patente: gruaPatenteLabel,
      contrapeso_ton: req.body.contrapeso_ton || '22.5 Ton (100%)',
      estabilizadores: req.body.estabilizadores || '100% Extendidos (8.0m x 7.5m)',
      elemento_izar,
      viento_kmh,
      radio_max_m,
      largo_pluma_m,
      angulo_deg,
      peso_neto_kg: pNeto,
      peso_gancho_kg: pGancho,
      peso_yugo_kg: pYugo,
      peso_aparejos_kg: pAparejos,
      capacidad_tabla_kg: capTablaKg,
      aparejos: Array.isArray(aparejos) && aparejos.length > 0 ? aparejos : undefined,
      aparejos_detalle: Array.isArray(aparejos) && aparejos.length > 0 ? aparejos : undefined,
      operador: firmaOp,
      operador_nombre: firmaOp.nombre,
      operador_rut: firmaOp.rut,
      rigger: firmaRig,
      rigger_nombre: firmaRig.nombre,
      rigger_rut: firmaRig.rut,
      supervisor: firmaSup,
      prevencionista_nombre: supervisor?.nombre ? `${supervisor.nombre} · Supervisor` : 'Supervisor en Terreno',
      empresa: { logoBase64 },
      logoBase64
    };
```
- **Verificación de sintaxis obligatoria:** `node -c` sobre `viajeRoutes.js`, `reportDiarioController.js` y `planIzajeRoutes.js` debe salir con código `0`.

---

## PAQUETE 2 — Capturador Fotográfico Stitch Light V2 y Limpieza Global Modo Claro

### Tarea 2.1 — Crear componente nuevo `CameraModalV2.vue` (100% Stitch Light, WebRTC In-App Zero RAM Eviction)
- **Archivo nuevo:** `ejecucion/pwa/src/components/v2/CameraModalV2.vue`
- **Escribir exactamente este contenido completo:**

```vue
<template>
  <Teleport to="body">
    <div
      v-if="modelValue"
      data-gsp-camera-v2="true"
      role="dialog"
      aria-modal="true"
      :aria-label="title"
      class="fixed inset-0 z-[9999] bg-[#F4F6FA] text-[#0B1C30] flex flex-col justify-between select-none"
    >
      <!-- Cabecera Stitch Light -->
      <header class="bg-white border-b-2 border-[#CBD5E1] px-4 py-3 shadow-xs">
        <div class="max-w-md mx-auto flex items-center justify-between gap-2">
          <div class="min-w-0">
            <div class="text-[11px] font-extrabold uppercase tracking-wider text-[#161E70]">
              Captura Fotográfica
            </div>
            <h2 class="text-sm font-extrabold text-[#0B1C30] truncate">
              {{ title }}
            </h2>
          </div>

          <div class="flex items-center gap-2 shrink-0">
            <button
              v-if="cameraReady"
              type="button"
              class="min-h-[40px] px-3 rounded-xl bg-[#EEF1FA] border border-[#CBD5E1] text-xs font-extrabold text-[#161E70] inline-flex items-center gap-1.5 active:scale-[0.98]"
              @click="toggleFacingMode"
            >
              <v-icon size="16" color="#161E70">mdi-camera-flip-outline</v-icon>
              <span>Girar</span>
            </button>

            <button
              type="button"
              class="min-h-[40px] px-3 rounded-xl bg-white border-2 border-[#94A3B8] text-xs font-extrabold text-[#0B1C30] inline-flex items-center gap-1 active:scale-[0.98]"
              @click="closeModal"
            >
              <v-icon size="16" color="#0B1C30">mdi-close</v-icon>
              <span>Cerrar</span>
            </button>
          </div>
        </div>
      </header>

      <!-- Visor WebRTC en tarjeta Stitch Light -->
      <main class="flex-1 w-full max-w-md mx-auto px-4 py-3 flex flex-col items-center justify-center overflow-hidden">
        <div class="relative w-full h-full max-h-[64vh] rounded-2xl border-2 border-[#CBD5E1] bg-white shadow-sm overflow-hidden flex items-center justify-center">
          <video
            v-show="cameraReady && !cameraFallbackMsg"
            ref="videoRef"
            autoplay
            playsinline
            muted
            class="w-full h-full object-contain bg-[#0B1C30]/5"
          />

          <div
            v-if="startingCamera"
            class="p-6 flex flex-col items-center justify-center gap-2.5 text-center"
          >
            <span class="w-7 h-7 rounded-full border-3 border-[#161E70] border-t-transparent animate-spin" />
            <p class="text-xs font-extrabold text-[#0B1C30]">
              Activando cámara del dispositivo...
            </p>
          </div>

          <div
            v-else-if="cameraFallbackMsg"
            class="p-6 flex flex-col items-center justify-center gap-3 text-center max-w-xs"
          >
            <div class="w-12 h-12 rounded-2xl bg-[#EEF1FA] border border-[#CBD5E1] flex items-center justify-center">
              <v-icon size="26" color="#161E70">mdi-image-plus-outline</v-icon>
            </div>
            <p class="text-sm font-extrabold text-[#0B1C30] leading-snug">
              {{ cameraFallbackMsg }}
            </p>
            <p class="text-xs font-semibold text-[#464651] leading-relaxed">
              Usa el botón inferior para adjuntar una fotografía desde tu galería o archivos sin perder los datos del formulario.
            </p>
          </div>
        </div>
      </main>

      <!-- Pie de acciones Stitch Light -->
      <footer class="bg-white border-t-2 border-[#CBD5E1] px-4 py-3.5 pb-safe">
        <div class="max-w-md mx-auto flex flex-col gap-2.5">
          <button
            v-if="cameraReady && !cameraFallbackMsg"
            type="button"
            class="w-full min-h-[52px] rounded-2xl bg-[#161E70] hover:bg-[#0F1554] text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-sm active:scale-[0.99]"
            @click="captureFrame"
          >
            <v-icon size="20" color="#FFFFFF">mdi-camera</v-icon>
            <span>Capturar Fotografía</span>
          </button>

          <button
            type="button"
            class="w-full min-h-[48px] rounded-2xl bg-[#F4F6FA] hover:bg-[#E2E8F0] border-2 border-[#CBD5E1] text-[#0B1C30] text-xs font-extrabold inline-flex items-center justify-center gap-2 active:scale-[0.99]"
            @click="openGalleryPicker"
          >
            <v-icon size="18" color="#161E70">mdi-folder-image</v-icon>
            <span>Adjuntar desde Galería o Archivos</span>
          </button>

          <input
            ref="galleryInputRef"
            type="file"
            accept="image/*"
            data-bypass-inapp="true"
            class="hidden"
            @change="onGalleryFileSelected"
          >
        </div>
      </footer>
    </div>
  </Teleport>
</template>

<script setup>
import { onBeforeUnmount, ref, watch } from 'vue'

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  title: { type: String, default: 'Fotografía de Respaldo' }
})

const emit = defineEmits(['update:modelValue', 'captured'])

const videoRef = ref(null)
const galleryInputRef = ref(null)
const startingCamera = ref(false)
const cameraReady = ref(false)
const cameraFallbackMsg = ref('')
const facingMode = ref('environment')
let activeStream = null

function stopStream () {
  if (activeStream) {
    try {
      activeStream.getTracks().forEach((t) => t.stop())
    } catch (_) {
      // ignore track stop error
    }
    activeStream = null
  }
  cameraReady.value = false
}

async function startCamera () {
  stopStream()
  cameraFallbackMsg.value = ''

  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    cameraFallbackMsg.value = 'Cámara directa no disponible en este navegador.'
    return
  }

  startingCamera.value = true
  try {
    let stream = null
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: facingMode.value },
          width: { ideal: 1280 },
          height: { ideal: 960 }
        },
        audio: false
      })
    } catch (_) {
      stream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: false
      })
    }

    activeStream = stream
    if (videoRef.value) {
      videoRef.value.srcObject = stream
      await videoRef.value.play().catch(() => {})
    }
    cameraReady.value = true
  } catch (_) {
    cameraFallbackMsg.value = 'Permiso de cámara no habilitado o cámara en uso.'
  } finally {
    startingCamera.value = false
  }
}

function toggleFacingMode () {
  facingMode.value = facingMode.value === 'environment' ? 'user' : 'environment'
  startCamera()
}

function captureFrame () {
  const video = videoRef.value
  if (!video || !video.videoWidth || !video.videoHeight) {
    openGalleryPicker()
    return
  }
  const canvas = document.createElement('canvas')
  canvas.width = video.videoWidth
  canvas.height = video.videoHeight
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
  canvas.toBlob(
    (blob) => {
      stopStream()
      emit('update:modelValue', false)
      if (blob) {
        emit('captured', blob)
      }
    },
    'image/jpeg',
    0.85
  )
}

function openGalleryPicker () {
  if (!galleryInputRef.value) return
  galleryInputRef.value.value = ''
  galleryInputRef.value.click()
}

function onGalleryFileSelected (event) {
  const file = event.target?.files?.[0]
  if (!file) return
  stopStream()
  emit('update:modelValue', false)
  emit('captured', file)
}

function closeModal () {
  stopStream()
  emit('update:modelValue', false)
}

watch(
  () => props.modelValue,
  (isOpen) => {
    if (isOpen) {
      startCamera()
    } else {
      stopStream()
    }
  }
)

onBeforeUnmount(() => {
  stopStream()
})
</script>
```

### Tarea 2.2 — Actualizar `PhotoSlotV2.vue` para usar `CameraModalV2.vue` y `resolveBackendUrlV2` (cero `inAppCamera.js`)
- **Archivo:** `ejecucion/pwa/src/components/v2/PhotoSlotV2.vue`
- **Reemplazar el contenido completo de `PhotoSlotV2.vue` por:**

```vue
<template>
  <div class="flex flex-col gap-1.5">
    <div class="flex items-center justify-between gap-2">
      <span class="text-xs font-extrabold text-[#0B1C30]">
        {{ label }}
        <span v-if="required" class="text-[#991B1B]">*</span>
      </span>
      <span
        v-if="hasPhoto"
        class="text-[11px] font-extrabold text-[#006E2D] inline-flex items-center gap-1"
      >
        <v-icon size="14" color="#006E2D">mdi-check-circle</v-icon>
        Lista
      </span>
    </div>

    <!-- Vista previa con foto cargada -->
    <div
      v-if="hasPhoto"
      class="rounded-2xl border-2 border-[#006E2D] bg-[#F8FAFC] p-2.5 flex flex-col gap-2.5"
    >
      <div class="relative w-full h-44 rounded-xl overflow-hidden bg-slate-200 border border-[#CBD5E1]">
        <img
          :src="resolvedPreviewUrl"
          :alt="label"
          class="w-full h-full object-cover block"
        >
      </div>

      <div v-if="!disabled" class="flex items-center gap-2">
        <button
          type="button"
          class="flex-1 min-h-[42px] rounded-xl bg-white border border-[#94A3B8] text-xs font-extrabold text-[#0B1C30] inline-flex items-center justify-center gap-1.5"
          @click="capturePhoto"
        >
          <v-icon size="16" color="#161E70">mdi-camera-retake-outline</v-icon>
          <span>Rehacer</span>
        </button>
        <button
          type="button"
          class="min-h-[42px] px-3.5 rounded-xl bg-[#FEE2E2] border border-[#FCA5A5] text-xs font-extrabold text-[#991B1B] inline-flex items-center justify-center gap-1"
          @click="clearPhoto"
        >
          <v-icon size="16" color="#991B1B">mdi-delete-outline</v-icon>
          <span>Quitar</span>
        </button>
      </div>
    </div>

    <!-- Boton vacio de captura -->
    <button
      v-else
      type="button"
      :disabled="disabled || processing"
      class="w-full min-h-[88px] rounded-2xl bg-[#F8FAFC] border-2 border-dashed border-[#94A3B8] px-4 py-3 flex flex-col items-center justify-center gap-1.5 text-center disabled:opacity-50 active:scale-[0.99]"
      @click="capturePhoto"
    >
      <v-icon size="26" color="#161E70">
        {{ processing ? 'mdi-loading' : 'mdi-camera-outline' }}
      </v-icon>
      <span class="text-xs font-extrabold text-[#161E70]">
        {{ processing ? 'Procesando imagen...' : 'Tomar o adjuntar foto' }}
      </span>
      <span v-if="required" class="text-[11px] font-semibold text-[#464651]">
        Fotografía obligatoria
      </span>
    </button>

    <p v-if="errorMsg" class="text-[11px] font-bold text-[#991B1B]">
      {{ errorMsg }}
    </p>

    <CameraModalV2
      v-model="showCameraModal"
      :title="label || 'Fotografía de Respaldo'"
      @captured="processRawSource"
    />
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, ref } from 'vue'
import CameraModalV2 from '@/components/v2/CameraModalV2.vue'
import { comprimirImagenABlob } from '@/utils/pwaStorageHelper'
import { resolveBackendUrlV2 } from '@/services/pwaV2Service'

const props = defineProps({
  modelValue: {
    type: Object,
    default: () => ({ blob: null, previewUrl: '', id_doc: null })
  },
  label: { type: String, default: 'Fotografía' },
  required: { type: Boolean, default: false },
  disabled: { type: Boolean, default: false }
})

const emit = defineEmits(['update:modelValue'])

const showCameraModal = ref(false)
const processing = ref(false)
const errorMsg = ref('')
let ownedObjectUrl = ''

function revokeOwnedUrl () {
  if (ownedObjectUrl) {
    try {
      URL.revokeObjectURL(ownedObjectUrl)
    } catch (_) {
      // ignore revoke error
    }
    ownedObjectUrl = ''
  }
}

onBeforeUnmount(() => {
  revokeOwnedUrl()
})

const hasPhoto = computed(() => {
  const mv = props.modelValue
  return Boolean(mv && (mv.blob || mv.previewUrl || mv.id_doc))
})

const resolvedPreviewUrl = computed(() => {
  const mv = props.modelValue
  if (!mv) return ''
  if (mv.previewUrl) {
    if (mv.previewUrl.startsWith('blob:') || mv.previewUrl.startsWith('data:')) {
      return mv.previewUrl
    }
    return resolveBackendUrlV2(mv.previewUrl, 'storage')
  }
  if (mv.id_doc) return resolveBackendUrlV2(mv.id_doc, 'storage')
  return ''
})

async function processRawSource (source) {
  if (!source) return
  processing.value = true
  errorMsg.value = ''
  try {
    const blob = await comprimirImagenABlob(source, 1024, 0.72)
    if (!blob) {
      errorMsg.value = 'No se pudo procesar la fotografía.'
      return
    }
    revokeOwnedUrl()
    const previewUrl = URL.createObjectURL(blob)
    ownedObjectUrl = previewUrl
    emit('update:modelValue', {
      blob,
      previewUrl,
      id_doc: null
    })
  } catch (err) {
    errorMsg.value = err?.message || 'Error al comprimir la imagen.'
  } finally {
    processing.value = false
  }
}

function capturePhoto () {
  if (props.disabled || processing.value) return
  errorMsg.value = ''
  showCameraModal.value = true
}

function clearPhoto () {
  if (props.disabled) return
  revokeOwnedUrl()
  errorMsg.value = ''
  emit('update:modelValue', {
    blob: null,
    previewUrl: '',
    id_doc: null
  })
}
</script>
```

### Tarea 2.3 — Desactivar interceptor cámara V1 y `confirm()` en inglés en `src/main.js`
- **Archivo:** `ejecucion/pwa/src/main.js`
- **Edición 1 (`Target` líneas 21–24):**
```javascript
import { instalarInterceptorGlobalCamaraInApp } from './utils/inAppCamera'

instalarInterceptorGlobalCamaraInApp()
```
  **`Replacement`:**
```javascript
import { instalarInterceptorGlobalCamaraInApp } from './utils/inAppCamera'

const isPwaV2Runtime =
  process.env.VUE_APP_PWA_V2 === 'true' ||
  (typeof window !== 'undefined' && (
    window.location.pathname.startsWith('/pwa-gsp-dev-v2') ||
    window.location.pathname.startsWith('/pwa-gsp-prod-v2')
  ))

if (!isPwaV2Runtime) {
  instalarInterceptorGlobalCamaraInApp()
}
```
- **Edición 2 (`Target` líneas 51–66):**
```javascript
// Manejar actualización del service worker
document.addEventListener('swUpdated', (event) => {
  const registration = event.detail

  if (confirm('New content is available, would you like to refresh the page?')) {
    if (registration.waiting) {
      registration.waiting.postMessage({ type: 'SKIP_WAITING' })

      registration.waiting.addEventListener('statechange', (e) => {
        if (e.target.state === 'activated') {
          window.location.reload()
        }
      })
    }
  }
})
```
  **`Replacement`:**
```javascript
// Activar nuevo Service Worker de forma silenciosa sin bloquear al operador con confirm() en inglés
document.addEventListener('swUpdated', (event) => {
  const registration = event.detail
  if (registration && registration.waiting) {
    registration.waiting.postMessage({ type: 'SKIP_WAITING' })
  }
})
```

### Tarea 2.4 — Impedir clase `.dark` en `public/index.html` cuando corre PWA V2
- **Archivo:** `ejecucion/pwa/public/index.html`
- **`Target` (líneas 10–19):**
```html
    <script>
      (function() {
        const saved = localStorage.getItem('theme') || 'dark';
        if (saved === 'dark') {
          document.documentElement.classList.add('dark');
        } else {
          document.documentElement.classList.remove('dark');
        }
      })();
    </script>
```
- **`Replacement`:**
```html
    <script>
      (function() {
        var p = (window.location && window.location.pathname) || '';
        var isV2 = p.indexOf('/pwa-gsp-dev-v2') === 0 || p.indexOf('/pwa-gsp-prod-v2') === 0 || '<%= process.env.VUE_APP_PWA_V2 %>' === 'true';
        if (isV2) {
          document.documentElement.classList.remove('dark');
          return;
        }
        var saved = localStorage.getItem('theme') || 'dark';
        if (saved === 'dark') {
          document.documentElement.classList.add('dark');
        } else {
          document.documentElement.classList.remove('dark');
        }
      })();
    </script>
```

### Tarea 2.5 — Acotar `color-scheme: dark` en `src/assets/tailwind.css` solo a `.dark`
- **Archivo:** `ejecucion/pwa/src/assets/tailwind.css`
- **`Target` (líneas 63–67):**
```css
input[type="date"],
input[type="time"],
input[type="datetime-local"] {
  color-scheme: dark !important;
}
```
- **`Replacement`:**
```css
html:not(.dark) input[type="date"],
html:not(.dark) input[type="time"],
html:not(.dark) input[type="datetime-local"] {
  color-scheme: light !important;
}

.dark input[type="date"],
.dark input[type="time"],
.dark input[type="datetime-local"] {
  color-scheme: dark !important;
}
```

---

## PAQUETE 3 — Ocultamiento Taller V1 (Opción B), Blindaje Router V2 y Helper URLs Media/PDF

### Tarea 3.1 — Agregar `resolveBackendUrlV2` en `src/services/pwaV2Service.js`
- **Archivo:** `ejecucion/pwa/src/services/pwaV2Service.js`
- **`Target` (líneas 13–19):**
```javascript
export function formatYmdLocal (date = new Date()) {
```
- **`Replacement` (insertar `resolveBackendUrlV2` justo antes de `formatYmdLocal`):**
```javascript
/**
 * Resuelve cualquier id_doc o ruta relativa (/api/v1/storage/view/..., /api/archivo/ver/...)
 * contra el baseURL real del backend (/lg-gsp-dev/api o /lg-gsp-prod/api), evitando 404 en raíz.
 */
export function resolveBackendUrlV2 (rawPathOrIdDoc, kind = 'storage') {
  if (rawPathOrIdDoc === null || rawPathOrIdDoc === undefined || rawPathOrIdDoc === '') return ''
  const str = String(rawPathOrIdDoc).trim()
  if (!str) return ''
  if (str.startsWith('blob:') || str.startsWith('data:') || /^https?:\/\//i.test(str)) {
    return str
  }

  const apiBase = String(api.defaults.baseURL || 'https://servidor.leanglobal.cl/lg-gsp-dev/api').replace(/\/+$/, '')
  const envRoot = apiBase.replace(/\/api$/i, '')

  if (/^\d+$/.test(str)) {
    return kind === 'archivo'
      ? `${apiBase}/archivo/ver/${str}`
      : `${apiBase}/v1/storage/view/${str}`
  }

  if (str.startsWith('/lg-gsp-')) {
    const originMatch = envRoot.match(/^https?:\/\/[^/]+/i)
    const origin = originMatch ? originMatch[0] : 'https://servidor.leanglobal.cl'
    return `${origin}${str}`
  }

  if (str.startsWith('/api/')) {
    return `${envRoot}${str}`
  }

  const cleanRel = str.startsWith('/') ? str : `/${str}`
  return `${apiBase}${cleanRel}`
}

export function formatYmdLocal (date = new Date()) {
```

### Tarea 3.2 — Deshabilitar módulo Taller en `src/composables/usePermisosV2.js` (Opción B piloto)
- **Archivo:** `ejecucion/pwa/src/composables/usePermisosV2.js`
- **`Target` (líneas 217–224):**
```javascript
  const puedeTaller = Boolean(
    esAdmin ||
    matchesAnyRoleId(roleIds, TALLER_ROLE_IDS_V2) ||
    matchesAnyKeyword(roleNames, TALLER_ROLE_KEYWORDS_V2)
  )

  const tieneModulosExtra = Boolean(puedePatio || puedeCotizador || puedeTaller)
```
- **`Replacement`:**
```javascript
  // SPEC-133 Opción B: Taller Móvil permanece oculto en PWA V2 hasta su migración a Stitch Light
  const puedeTaller = false

  const tieneModulosExtra = Boolean(puedePatio || puedeCotizador)
```

### Tarea 3.3 — Remover accesos a `/taller` en `src/components/v2/AppHeaderV2.vue`
- **Archivo:** `ejecucion/pwa/src/components/v2/AppHeaderV2.vue`
- **Edición 1 (`Target` líneas 39–46):** Eliminar el `<v-list-item v-if="permisos.puedeTaller" ... @click="router.push('/taller')" />`.
- **Edición 2 (`Target` líneas 105–116):** Eliminar el `<button v-if="permisos.puedeTaller" ... @click="router.push('/taller')"> ... Taller </button>`.
- **Edición 3 (`Target` líneas 134–139):**
```javascript
const isPatioRoute = computed(() => route.path.startsWith('/v2/patio'))
const isCotizadorRoute = computed(() => route.path.startsWith('/v2/cotizador'))
const isTallerRoute = computed(() => route.path.startsWith('/taller'))
const isOperacionesRoute = computed(() =>
  !isPatioRoute.value && !isCotizadorRoute.value && !isTallerRoute.value
)
```
  **`Replacement`:**
```javascript
const isPatioRoute = computed(() => route.path.startsWith('/v2/patio'))
const isCotizadorRoute = computed(() => route.path.startsWith('/v2/cotizador'))
const isOperacionesRoute = computed(() =>
  !isPatioRoute.value && !isCotizadorRoute.value
)
```

### Tarea 3.4 — Blindar escapes a vistas V1 (`/taller`, `/checklist`, `/firmas`, `/logout`) en `src/router/index.js`
- **Archivo:** `ejecucion/pwa/src/router/index.js`
- **`Target` (líneas 327–371):**
```javascript
    const isV1Escape =
      to.path === '/surveys' ||
      to.path.startsWith('/surveys/') ||
      to.path === '/reportDiario' ||
      to.path.startsWith('/reportDiario/') ||
      to.path === '/inspeccion' ||
      to.path.startsWith('/inspeccion/') ||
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
      if ((to.path === '/taller' || to.path.startsWith('/taller/')) && !perms.puedeTaller) {
        next({ path: '/v2/servicios' })
        return
      }
    }
```
- **`Replacement`:**
```javascript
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

---

## PAQUETE 4 — Conexión Fina de Hojas Aguas Abajo

### Tarea 4.1 — `DetalleOtV2.vue` (`ultimo_inicio.fecha` + eliminar etiqueta `'Firmado FES'`)
- **Archivo:** `ejecucion/pwa/src/views/v2/DetalleOtV2.vue`
- **Edición 1 (`Target` línea 257):**
```javascript
  const ultimoInicio = formatTimeShort(ot.value.viaje_estado?.ultimo_inicio)
```
  **`Replacement`:**
```javascript
  const ultimoInicio = formatTimeShort(ot.value.viaje_estado?.ultimo_inicio?.fecha || ot.value.viaje_estado?.ultimo_inicio)
```
- **Edición 2 (`Target` líneas 321–323):**
```javascript
      badge: badgeForAction('plan_izaje') || (ot.value.plan_izaje_resumen?.firmado
        ? { text: 'Firmado FES', icon: 'mdi-check-decagram-outline', cls: 'bg-[#DCFCE7] text-[#002109]' }
        : null)
```
  **`Replacement`:**
```javascript
      badge: badgeForAction('plan_izaje') || (ot.value.plan_izaje_resumen?.firmado
        ? { text: 'Emitido', icon: 'mdi-check-decagram-outline', cls: 'bg-[#DCFCE7] text-[#002109]' }
        : null)
```

### Tarea 4.2 — `ReportDiarioV2.vue` (URL canónica para firma hidratada desde servidor)
- **Archivo:** `ejecucion/pwa/src/views/v2/ReportDiarioV2.vue`
- **Edición 1 (`Target` líneas 534–538):**
```javascript
import {
  fetchServiciosVentanaV2,
  formatYmdLocal,
  getUserIdFromStorage
} from '@/services/pwaV2Service'
```
  **`Replacement`:**
```javascript
import {
  fetchServiciosVentanaV2,
  formatYmdLocal,
  getUserIdFromStorage,
  resolveBackendUrlV2
} from '@/services/pwaV2Service'
```
- **Edición 2 (`Target` líneas 917–924):**
```javascript
  } else if (data.id_doc_firma_cliente) {
    firmaCliente.value = {
      blob: null,
      previewUrl: `/api/v1/storage/view/${Number(data.id_doc_firma_cliente)}`,
      hasStroke: true,
      id_doc: Number(data.id_doc_firma_cliente)
    }
  }
```
  **`Replacement`:**
```javascript
  } else if (data.id_doc_firma_cliente) {
    firmaCliente.value = {
      blob: null,
      previewUrl: resolveBackendUrlV2(Number(data.id_doc_firma_cliente), 'storage'),
      hasStroke: true,
      id_doc: Number(data.id_doc_firma_cliente)
    }
  }
```

### Tarea 4.3 — `SurveyRendererV2.vue` (URL canónica para galería y fallback Stitch Light `v-else`)
- **Archivo:** `ejecucion/pwa/src/components/v2/SurveyRendererV2.vue`
- **Edición 1 (`Target` líneas 386–399):** Agregar bloque `v-else` justo después del bloque `<!-- 14. signature -->`:
```html
          <!-- 14. signature -->
          <div
            v-else-if="attr.type === 'signature'"
            class="flex flex-col gap-1.5"
          >
            <SignaturePadV2
              :model-value="getSignatureModel(attr)"
              :label="attr.nullable === false ? `${attr.label} *` : attr.label"
              :disabled="disabled"
              @update:model-value="onSignatureUpdate(attr, $event)"
            />
          </div>

          <!-- 15. Fallback Stitch Light para cualquier tipo futuro de atributo -->
          <template v-else>
            <label class="text-xs font-extrabold text-[#0B1C30]">
              {{ attr.label || 'Campo adicional' }}
              <span v-if="attr.nullable === false" class="text-[#991B1B]">*</span>
            </label>
            <input
              v-model="attr.default"
              type="text"
              :disabled="disabled"
              :placeholder="attr.placeholder || 'Ingrese valor'"
              class="w-full bg-white border-2 border-[#CBD5E1] focus:border-[#161E70] rounded-xl min-h-[48px] px-3.5 text-sm font-bold text-[#0B1C30] outline-none disabled:bg-[#F4F6FA] disabled:text-[#464651]"
            >
          </template>
```
- **Edición 2 (`Target` líneas 407–410):**
```javascript
import { computed, nextTick, reactive, ref, watch } from 'vue'
import PhotoSlotV2 from '@/components/v2/PhotoSlotV2.vue'
import SignaturePadV2 from '@/components/v2/SignaturePadV2.vue'
```
  **`Replacement`:**
```javascript
import { computed, nextTick, reactive, ref, watch } from 'vue'
import PhotoSlotV2 from '@/components/v2/PhotoSlotV2.vue'
import SignaturePadV2 from '@/components/v2/SignaturePadV2.vue'
import { resolveBackendUrlV2 } from '@/services/pwaV2Service'
```
- **Edición 3 (`Target` líneas 534–540):**
```javascript
  if (existing && (existing.id_doc || existing.url || existing.base64)) {
    return {
      blob: null,
      previewUrl: existing.url || existing.base64 || (existing.id_doc ? `/api/v1/storage/view/${existing.id_doc}` : ''),
      id_doc: existing.id_doc || null
    }
  }
```
  **`Replacement`:**
```javascript
  if (existing && (existing.id_doc || existing.url || existing.base64)) {
    const rawPreview = existing.base64 || existing.url || (existing.id_doc ? resolveBackendUrlV2(existing.id_doc, 'storage') : '')
    return {
      blob: null,
      previewUrl: rawPreview.startsWith('data:') ? rawPreview : resolveBackendUrlV2(rawPreview, 'storage'),
      id_doc: existing.id_doc || null
    }
  }
```

### Tarea 4.4 — `PlanIzajeV2.vue` (URL canónica `"Ver PDF"` + subida Outbox e hidratación de `firmaResponsable`)
- **Archivo:** `ejecucion/pwa/src/views/v2/PlanIzajeV2.vue`
- **Edición 1 (`Target` línea 244):**
```javascript
import { fetchServiciosVentanaV2, formatYmdLocal } from '@/services/pwaV2Service'
```
  **`Replacement`:**
```javascript
import { fetchServiciosVentanaV2, formatYmdLocal, resolveBackendUrlV2 } from '@/services/pwaV2Service'
```
- **Edición 2 (`Target` línea 261):**
```javascript
const firmaResponsable = ref({ blob: null, previewUrl: '', hasStroke: false })
```
  **`Replacement`:**
```javascript
const firmaResponsable = ref({ blob: null, previewUrl: '', hasStroke: false, id_doc: null })
```
- **Edición 3 (`Target` líneas 312–328 y 343–345):**
  Reemplazar `applyRemotePlanData`:
```javascript
function applyRemotePlanData (planObj) {
  if (!planObj) return
  if (planObj.url_pdf) {
    urlPdfOficial.value = resolveBackendUrlV2(planObj.url_pdf, 'archivo')
  }
  const p = planObj.plan || planObj
  if (p.elemento_izar && !form.elemento_izar) form.elemento_izar = p.elemento_izar
  if (p.radio_max_m !== undefined) form.radio_max_m = Number(p.radio_max_m || 0)
  if (p.largo_pluma_m !== undefined) form.largo_pluma_m = Number(p.largo_pluma_m || 0)
  if (p.angulo_deg !== undefined) form.angulo_deg = Number(p.angulo_deg || 0)
  if (p.viento_kmh !== undefined) form.viento_kmh = Number(p.viento_kmh || 0)
  if (p.peso_neto_kg !== undefined) form.peso_neto_kg = Number(p.peso_neto_kg || 0)
  if (p.peso_gancho_kg !== undefined) form.peso_gancho_kg = Number(p.peso_gancho_kg || 0)
  if (p.peso_yugo_kg !== undefined) form.peso_yugo_kg = Number(p.peso_yugo_kg || 0)
  if (p.peso_aparejos_kg !== undefined) form.peso_aparejos_kg = Number(p.peso_aparejos_kg || 0)
  if (p.capacidad_tabla_kg) form.capacidad_tabla_kg = Number(p.capacidad_tabla_kg)
  if (p.firma_operador_json?.nombre && !form.operador_nombre) form.operador_nombre = p.firma_operador_json.nombre
  if (p.firma_rigger_json?.nombre && !form.rigger_nombre) form.rigger_nombre = p.firma_rigger_json.nombre
  if (p.firma_supervisor_json?.nombre && !form.supervisor_nombre) form.supervisor_nombre = p.firma_supervisor_json.nombre
  if (p.firma_supervisor_json?.id_doc_firma && !firmaResponsable.value?.blob) {
    const idDocF = Number(p.firma_supervisor_json.id_doc_firma)
    firmaResponsable.value = {
      blob: null,
      previewUrl: resolveBackendUrlV2(idDocF, 'storage'),
      hasStroke: true,
      id_doc: idDocF
    }
  }
}
```
  Y en `onMounted` líneas 343–345 reemplazar:
```javascript
      if (found.plan_izaje_resumen?.url_pdf) {
        urlPdfOficial.value = resolveBackendUrlV2(found.plan_izaje_resumen.url_pdf, 'archivo')
      }
```
- **Edición 4 (`Target` líneas 436–467 en `guardarPlanIzaje`):**
```javascript
    const units = []
    if (firmaResponsable.value?.blob instanceof Blob) {
      units.push({
        key: 'firma_supervisor_plan',
        blob: firmaResponsable.value.blob,
        status: 'PENDING',
        id_doc: null,
        meta: { modulo: 'operaciones', tipo_doc: 'FIRMA_PLAN_IZAJE', name_doc_orig: `firma_plan_${idProyectoNum.value}.png` },
        fieldPath: 'id_doc_firma_supervisor',
        transform: 'ID_DOC'
      })
    }

    const payload = {
      id_proyecto: idProyectoNum.value,
      id_equipo: ot.value?.id_equipo || null,
      elemento_izar: form.elemento_izar.trim(),
      radio_max_m: Number(form.radio_max_m || 0),
      largo_pluma_m: Number(form.largo_pluma_m || 0),
      angulo_deg: Number(form.angulo_deg || 0),
      viento_kmh: Number(form.viento_kmh || 0),
      peso_neto_kg: Number(form.peso_neto_kg || 0),
      peso_gancho_kg: Number(form.peso_gancho_kg || 0),
      peso_yugo_kg: Number(form.peso_yugo_kg || 0),
      peso_aparejos_kg: Number(form.peso_aparejos_kg || 0),
      capacidad_tabla_kg: Number(form.capacidad_tabla_kg || 0),
      operador: { nombre: form.operador_nombre.trim() },
      rigger: { nombre: (form.rigger_nombre || '').trim() },
      supervisor: { nombre: (form.supervisor_nombre || '').trim() },
      id_doc_firma_supervisor: firmaResponsable.value?.id_doc || null,
      pin_fes: ''
    }

    const op = {
      id_proyecto: idProyectoNum.value,
      ot_code: ot.value?.code || `OT #${idProyectoNum.value}`,
      action_key: 'plan_izaje',
      target_date: todayYmd,
      draft_key: draftKey.value,
      label: 'Plan de Izaje & Rigging',
      route_path: route.fullPath,
      url: '/operaciones/plan-izaje/guardar',
      method: 'POST',
      payload,
      units
    }
```

### Tarea 4.5 — `ActaEntregaRetiroV2.vue` (Hidratar acta previa en modo `retiro` desde `/operaciones/acta-plataforma/proyecto/:id`)
- **Archivo:** `ejecucion/pwa/src/views/v2/ActaEntregaRetiroV2.vue`
- **Edición 1 (`Target` líneas 290–298):** Agregar `import api from '@/services/api'`.
- **Edición 2 (`Target` líneas 433–437 en `onMounted`):** Justo después de `if (found.numero_contrato && !form.numero_contrato) { form.numero_contrato = found.numero_contrato }`, agregar hidratación de respaldo para modo `retiro`:
```javascript
      if (modo.value === 'retiro' && (!form.numero_contrato || ot.value?.acta_resumen?.horometro_in === undefined)) {
        const cacheActaKey = `v2_acta_previa_${idProyecto.value}`
        let actaPrevia = null
        if (typeof navigator === 'undefined' || navigator.onLine) {
          try {
            const { data } = await api.get(`/operaciones/acta-plataforma/proyecto/${idProyecto.value}`, { timeout: 6000 })
            if (data?.acta) {
              actaPrevia = data.acta
              await saveCatalogoV2(cacheActaKey, actaPrevia)
            }
          } catch {
            actaPrevia = await getCatalogoV2(cacheActaKey)
          }
        } else {
          actaPrevia = await getCatalogoV2(cacheActaKey)
        }
        if (actaPrevia) {
          if (actaPrevia.numero_contrato && !form.numero_contrato) {
            form.numero_contrato = actaPrevia.numero_contrato
          }
          if (ot.value) {
            ot.value = {
              ...ot.value,
              acta_resumen: {
                ...(ot.value.acta_resumen || {}),
                horometro_in: actaPrevia.horometro_in ?? ot.value.acta_resumen?.horometro_in
              }
            }
          }
        }
      }
```

---

## PAQUETE 5 — Auditoría Estática, Despliegue DEV y Certificación E2E Determinista

### Tarea 5.1 — Script de Auditoría Estática (`scratch/verify_spec133_static.cjs`)
El agente ejecutor debe escribir y correr este script en `scratch/verify_spec133_static.cjs`, exigiendo salida **`SPEC133_STATIC_ERRORS: 0`**:

```javascript
const fs = require('fs');
const path = require('path');

const root = 'C:\\Users\\sgaja\\.gemini\\antigravity\\worktrees\\Propuesta Gestión Operación Grúas\\rediseno_app_ui';
const errors = [];

function read(rel) {
  return fs.readFileSync(path.join(root, rel), 'utf8');
}

// 1. Cero inAppCamera en todo views/v2 y components/v2
for (const dirRel of ['ejecucion/pwa/src/views/v2', 'ejecucion/pwa/src/components/v2']) {
  const fullDir = path.join(root, dirRel);
  for (const f of fs.readdirSync(fullDir)) {
    if (!f.endsWith('.vue') && !f.endsWith('.js')) continue;
    const content = fs.readFileSync(path.join(fullDir, f), 'utf8');
    if (content.includes('inAppCamera') || content.includes('abrirCamaraWebRTC')) {
      errors.push(`${dirRel}/${f} aún importa o invoca inAppCamera V1`);
    }
    if (content.includes('Firmado FES')) {
      errors.push(`${dirRel}/${f} aún contiene texto 'Firmado FES'`);
    }
  }
}

// 2. CameraModalV2 existe y es usado por PhotoSlotV2
if (!fs.existsSync(path.join(root, 'ejecucion/pwa/src/components/v2/CameraModalV2.vue'))) {
  errors.push('Falta CameraModalV2.vue');
}
if (!read('ejecucion/pwa/src/components/v2/PhotoSlotV2.vue').includes('CameraModalV2')) {
  errors.push('PhotoSlotV2.vue no usa CameraModalV2');
}

// 3. Taller oculto en AppHeaderV2 y bloqueado en router/index.js
if (read('ejecucion/pwa/src/components/v2/AppHeaderV2.vue').includes("'/taller'")) {
  errors.push('AppHeaderV2.vue aún expone enlace a /taller');
}
if (!read('ejecucion/pwa/src/router/index.js').includes("to.path === '/taller'")) {
  errors.push('router/index.js no bloquea escape a /taller en isV1Escape');
}

// 4. viajeRoutes.js tiene /pwa-v2/combustible antes de /:token/combustible
const vr = read('ejecucion/backend_remoto/src/routes/viajeRoutes.js');
if (vr.indexOf("'/pwa-v2/combustible'") > vr.indexOf("'/:token/combustible'")) {
  errors.push('viajeRoutes.js aún tiene /:token/combustible antes de /pwa-v2/combustible');
}

// 5. reportDiarioController.js sin sch_leangsp. en bloque V2
const rdc = read('ejecucion/backend_remoto/src/controllers/reportDiarioController.js');
const v2Idx = rdc.indexOf('getServiciosVentanaPwaV2');
if (v2Idx < 0 || rdc.slice(v2Idx).includes('sch_leangsp.')) {
  errors.push('reportDiarioController.js aún tiene sch_leangsp. hardcodeado en bloque V2');
}

console.log('SPEC133_STATIC_ERRORS:', errors.length);
if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}
```

### Tarea 5.2 — Despliegue de los 3 Archivos Backend a DEV y Reinicio `PM2 10`
1. Validar sintaxis local:
   - `node -c "ejecucion/backend_remoto/src/routes/viajeRoutes.js"`
   - `node -c "ejecucion/backend_remoto/src/controllers/reportDiarioController.js"`
   - `node -c "ejecucion/backend_remoto/src/routes/planIzajeRoutes.js"`
2. Subir por `NodeSSH` (`D:/SGajardo/Google Drive/Antigravity/Grúas San Pablo/Propuesta Gestión Operación Grúas/ejecucion/backend_remoto/node_modules/node-ssh`, host `138.255.103.18`, port `1295`, user `root`, pass `lgbl2025.`) únicamente esos 3 archivos hacia `/home/nodeadmin/proyectos/lean-services-gsp/src/...`, aplicar `chown -R nodeadmin:nodeadmin /home/nodeadmin/proyectos/lean-services-gsp/src` y ejecutar `su - nodeadmin -c "pm2 restart 10"`.

### Tarea 5.3 — Build Limpio y Despliegue de Frontend PWA V2 a DEV
1. En PowerShell 5.1:
   `Set-Location "ejecucion\pwa"; Remove-Item -Recurse -Force "dist" -ErrorAction SilentlyContinue; npm run build:dev:v2`
2. Subir `ejecucion/pwa/dist/` a `/var/www/html/pwa-gsp-dev-v2/` con `chown -R nginx:nginx /var/www/html/pwa-gsp-dev-v2 && chmod -R 755 /var/www/html/pwa-gsp-dev-v2` (reutilizando `deploy_pwa_dev_v2.cjs`) y verificar `HTTP 200` + cabeceras `Cache-Control: no-store` en `index.html` y `service-worker.js`.

### Tarea 5.4 — Certificación Empírica E2E de TODOS los Endpoints Aguas Abajo (`scratch/verify_spec133_api.cjs`)
Ejecutar prueba HTTP real contra `https://servidor.leanglobal.cl/lg-gsp-dev/api` verificando **todos** estos contratos sin excepción:
1. `GET /reports/pwa-v2/servicios-ventana?id_user=55&dias_atras=3` → `200 OK` (`ots.length >= 5`, `templates_seed.ast_77`, `patio_79`, `visita_80` presentes).
2. `GET /reports/pwa-v2/servicios-ventana?id_user=103&dias_atras=3` → `200 OK` (Alfonso con los mismos 5 casos piloto asignados).
3. `POST /viajes/pwa-v2/inicio` (`id_proyecto: 292`) → `200 OK`.
4. `POST /viajes/pwa-v2/combustible` (`id_proyecto: 292`, `monto: 0` surtidor patio y `monto: 45000` Copec) → **`200 OK`** (confirmando reparación del `500` anterior).
5. `POST /viajes/pwa-v2/termino` (`id_proyecto: 292`) → `200 OK`.
6. `GET /viajes/pwa-v2/proyecto/292` → `200 OK` (`viajes.length > 0` y `cargas_combustible.length > 0`).
7. `POST /reports/pwa-v2/guardar-unificado` (`PARCIAL_INICIO` en `id_proyecto: 292`) → `200 OK`.
8. `POST /operaciones/plan-izaje/guardar` (>85% utilización → `422`; <=85% utilización → `200 OK` + verificar que `https://servidor.leanglobal.cl/lg-gsp-dev${res.url_pdf}` responde `200 OK` con `application/pdf`).
9. `GET /operaciones/acta-plataforma/proyecto/293` → `200 OK`.
10. `GET /operaciones/patio/equipos` → `200 OK` (`count > 0`).
11. `GET /proyectos/express/catalogo` → `200 OK` (`empresas_holding.length === 4` y `lineas_negocio.length === 4`).

### Tarea 5.5 — Certificación Visual Móvil `390×844` con Subagente `browser` (`Model: "flash"`)
Invocar al subagente `browser` (`Model: "flash"`) en `https://servidor.leanglobal.cl/pwa-gsp-dev-v2/` (viewport `390×844`) para comprobar visualmente y tomar capturas de:
1. **Cabecera V2:** Solo aparecen `Operaciones`, `Patio` y `Cotizador` (cero botón `Taller`). Al navegar manualmente a `#/taller`, redirige inmediatamente a `#/v2/servicios`.
2. **Captura Fotográfica en `Inicio de Viaje` (`#/v2/ot/292/viaje/inicio`):** Al pulsar **"Tomar o adjuntar foto"**, se abre `CameraModalV2` en **Stitch Light** (fondo claro `#F4F6FA` / `#FFFFFF`, cabecera blanca con texto `#161E70`, botones `"Capturar Fotografía"` / `"Adjuntar desde Galería o Archivos"` en Stitch Light — **cero modal oscuro V1**).
3. **Recorrido Aguas Abajo Stitch Light:** Abrir `Término de Viaje`, `Carga de Combustible`, `Report Diario`, `AST`, `Plan de Izaje` (confirmando que `"Ver PDF"` apunta a `/lg-gsp-dev/api/archivo/ver/...`), `Acta de Entrega` (`#/v2/ot/293/acta/entrega`), `Visita a Terreno` (`#/v2/ot/296/visita-terreno`), `Patio` (`#/v2/patio`) y `Cotizador` (`#/v2/cotizador`), confirmando `0` errores de consola/red (`404`/`500`) y `0` componentes oscuros V1.
