# SPEC-131: Especificación Ejecutable a Detalle Total — Hardening Post-Reunión, Cero Prellenado Manual, Corrección de Contratos Outbox y Preparación Piloto `pwa-gsp-dev-v2` (Meta 28-Dic)

- **Estado:** Especificación Ejecutable Llave en Mano para IA Liviana (Zero-Ambiguity / Copy-Paste Ready)
- **Origen:** Acuerdos reunión **"Revisión Seguimiento"** (16-dic-2026, Jorge Ponce & Sergio Gajardo) + Auditoría de Contratos V2
- **Worktree:** `C:\Users\sgaja\.gemini\antigravity\worktrees\Propuesta Gestión Operación Grúas\rediseno_app_ui`
- **URL Piloto DEV V2:** `https://servidor.leanglobal.cl/pwa-gsp-dev-v2/` (`/var/www/html/pwa-gsp-dev-v2/`)
- **Backend DEV:** `https://servidor.leanglobal.cl/lg-gsp-dev/api` (`138.255.103.18:3006`, PM2 ID `10`, PostgreSQL `sch_leangsp`)
- **Registro Maestro de Despliegue:** `.agents/specs/130_manifest_despliegue_v2.md`

---

## 0. Reglas Estrictas para el Agente Liviano (NO VIOLAR)

1. **PROHIBIDO usar el emoji de grúa de construcción (`\uD83C\uDFD7`)** en código, comentarios, logs o respuestas.
2. **PROHIBIDO tocar Producción o V1:** No modificar `.env.production`, `sch_leangsp_prod`, PM2 `13`, ni `/var/www/html/pwa-gsp-dev/`.
3. **PROHIBIDO levantar backend local** (`npm run dev` / `npm start` en backend).
4. **CERO PIN FES:** Ninguna vista V2 debe pedir ni validar PIN FES de 4 dígitos.
5. **CERO PRELLENADO DE HORÓMETROS / ODÓMETROS:** Todos los campos numéricos de horómetro y odómetro en `ReportDiarioV2`, `InicioViajeV2`, `TerminoViajeV2`, `CargaCombustibleV2` y `ActaEntregaRetiroV2` **DEBEN iniciar vacíos** para obligar al operador a digitar la lectura real del tablero. Los valores acumulados del equipo solo pueden mostrarse como texto informativo pasivo debajo del input (`"Última lectura registrada: X"`).
6. **PowerShell 5.1 en Windows:** No usar `&&` (usar `;`), no usar `node -e` con comillas anidadas complejas (escribir scripts temporales `.cjs` en la carpeta `scratch/` de la conversación).
7. **Actualizar siempre `.agents/specs/130_manifest_despliegue_v2.md`** al finalizar si se toca cualquier archivo adicional.

---

## 1. Resumen Exacto de los 7 Pasos a Ejecutar en Orden

| Paso | Archivo(s) | Qué corrige / implementa exactamente |
| :--- | :--- | :--- |
| **Paso 1** | `ejecucion/pwa/src/views/v2/InicioViajeV2.vue` | 1) Elimina prellenado de `km_inicial` y `horometro_inicial`. 2) Corrige imports rotos (`addToOutboxV2` / `getUserIdFromStorage` no existen en `dbOfflineV2.js`) conectando `useSyncV2Store()` (`syncStore.saveDraft`, `syncStore.queueOperation`, `syncStore.replaceQueuedOperation`, `buildDraftKey`, `url: '/viajes/pwa-v2/inicio'`). |
| **Paso 2** | `ejecucion/pwa/src/views/v2/TerminoViajeV2.vue` | Mantiene `km_final` y `horometro_final` vacíos (`null`) y corrige imports rotos conectando `useSyncV2Store()` con `buildDraftKey` y `url: '/viajes/pwa-v2/termino'`. |
| **Paso 3** | `ejecucion/pwa/src/views/v2/CargaCombustibleV2.vue` | 1) Elimina prellenado de `odometro` y `horometro`. 2) Permite `monto >= 0` (surtidor interno `0`). 3) Corrige imports rotos conectando `useSyncV2Store()` con `buildDraftKey` y `url: '/viajes/pwa-v2/combustible'`. |
| **Paso 4** | `ejecucion/pwa/src/views/v2/PlanIzajeV2.vue` | 1) Corrige props/eventos de `HojaLayoutV2` (`:title`, `:subtitle`, `:ot`, `@back`, `@save-draft`, `@submit`) y elimina botón duplicado + `localStorage`. 2) Alinea payload exacto con `planIzajeRoutes.js` (`operador: { nombre }`, `rigger: { nombre }`, `supervisor: { nombre }`, `id_equipo`). |
| **Paso 5** | `ejecucion/pwa/src/views/v2/ActaEntregaRetiroV2.vue` | 1) Corrige props/eventos de `HojaLayoutV2` y elimina botón duplicado. 2) Valida `horometro` (sin prellenar), 6 fotos 360° base y firma manuscrita (`SignaturePadV2`). 3) Alinea nombres exactos de payload con `actaPlataformaController.js` (`checklist_entrega`/`checklist_retiro`, `fotos_entrega`/`fotos_retiro`, `receptor_entrega_*`/`receptor_retiro_*`, `obs_entrega`/`obs_retiro`, `id_doc_firma_*`). |
| **Paso 6** | `ejecucion/pwa/src/views/v2/VisitaTerrenoV2.vue` y `AstV2.vue` | 1) En `VisitaTerrenoV2.vue`: cambia fallback GPS vacío de `''` a `null` (`{ lat: null, lng: null }`) para evitar error SQL `numeric` en `tsrv_survey`. 2) En `AstV2.vue`: asegura `id_tipo_srv: Number(templateMeta.value.id_tipo_srv \|\| 2)` e `id_empresa_cliente: Number(ot.value?.id_empresa_cliente \|\| ot.value?.id_empresa \|\| 9)`. |
| **Paso 7** | Nginx `/etc/nginx/default.d/base.conf` + Build `dev.v2` + Deploy + E2E | 1) Configura `Cache-Control: no-store` para `index.html` y `service-worker.js` en `/pwa-gsp-dev-v2/`. 2) Compila `npm run build:dev:v2` (0 warnings de exports faltantes, 0 errores). 3) Despliega `dist/` a `/var/www/html/pwa-gsp-dev-v2/`. 4) Ejecuta script E2E verificando todos los endpoints contra `sch_leangsp`. |

---

## 2. Instrucciones Exactas Archivo por Archivo

### Paso 1 — Reescribir `<script>` y referencias de lectura en `ejecucion/pwa/src/views/v2/InicioViajeV2.vue`

1. Lee `ejecucion/pwa/src/views/v2/InicioViajeV2.vue` completo primero.
2. Verifica en el `<template>` de `InicioViajeV2.vue`:
   - Debajo del input de `form.km_inicial`, si `ot.odometro_acumulado > 0`, muestra solo texto informativo:
     `<p v-if="ot.odometro_acumulado" class="text-[11px] font-semibold text-[#464651] mt-1">Última lectura registrada: {{ ot.odometro_acumulado }} km</p>`
   - Debajo del input de `form.horometro_inicial`, si `ot.horometro_chasis_acumulado > 0`, muestra solo texto informativo:
     `<p v-if="ot.horometro_chasis_acumulado" class="text-[11px] font-semibold text-[#464651] mt-1">Última lectura registrada: {{ ot.horometro_chasis_acumulado }} hrs</p>`
   - Asegúrate de que `HojaLayoutV2` reciba `:title="'Inicio de Viaje'"`, `:subtitle="'Registro de salida hacia faena o retorno a base'"`, `:ot="ot"`, `:saving-draft="savingDraft"`, `:submitting="submitting"`, `:is-uploading-locked="isUploadingLocked"`, `:has-existing-queued="hasExistingQueued"`, `submit-label="Registrar Inicio de Viaje"`, `@back="goBack"`, `@save-draft="saveDraft"`, `@submit="onSubmit"`.
3. Reemplaza el bloque `<script>...</script>` por `<script setup>` usando **exclusivamente** estos imports y contratos reales:
   - `import { computed, onMounted, reactive, ref } from 'vue'`
   - `import { useRoute, useRouter } from 'vue-router'`
   - `import HojaLayoutV2 from '@/components/v2/HojaLayoutV2.vue'`
   - `import PhotoSlotV2 from '@/components/v2/PhotoSlotV2.vue'`
   - `import { useSyncV2Store } from '@/store/syncV2'`
   - `import { buildDraftKey, getCatalogoV2 } from '@/offline/dbOfflineV2'`
   - `import { fetchServiciosVentanaV2, formatYmdLocal, getUserIdFromStorage } from '@/services/pwaV2Service'`
4. Reglas obligatorias dentro del `<script setup>` de `InicioViajeV2.vue`:
   - `const idProyecto = Number(route.params.id)`
   - `const todayYmd = formatYmdLocal()`
   - `const draftKey = buildDraftKey(idProyecto, 'inicio_viaje', todayYmd)`
   - `form.km_inicial = ''` y `form.horometro_inicial = ''` (**JAMÁS** asignar `encontrada.odometro_acumulado` ni `encontrada.horometro_chasis_acumulado` a `form`!).
   - `const existingItem = computed(() => syncStore.findQueuedAction(idProyecto, 'inicio_viaje', todayYmd))`
   - `const hasExistingQueued = computed(() => Boolean(existingItem.value))`
   - `const isUploadingLocked = computed(() => syncStore.isActionUploading(idProyecto, 'inicio_viaje', todayYmd))`
   - En `onMounted`:
     1. Cargar `catalogo = await getCatalogoV2('v2_servicios_ventana')`; si está vacío llamar `await fetchServiciosVentanaV2()`. Asignar `ot.value`.
     2. Cargar borrador `const draft = await syncStore.loadDraft(draftKey)`. Si existe `draft?.payload`, restaurar campos escalares y si existen `draft.blobs?.foto_odometro` / `draft.blobs?.foto_horometro` (`instanceof Blob`), reconstruir `{ blob, previewUrl: URL.createObjectURL(blob), id_doc: null }`.
   - En `saveDraft`:
     ```js
     await syncStore.saveDraft({
       draft_key: draftKey,
       id_proyecto: idProyecto,
       ot_code: ot.value?.code || `OT #${idProyecto}`,
       action_key: 'inicio_viaje',
       target_date: todayYmd,
       label: 'Inicio de Viaje',
       route_path: route.fullPath,
       payload: {
         tipo_trayecto: form.tipo_trayecto,
         km_inicial: form.km_inicial,
         horometro_inicial: form.horometro_inicial,
         combustible_salida: form.combustible_salida,
         observacion: form.observacion
       },
       blobs: {
         ...(form.foto_odometro?.blob instanceof Blob ? { foto_odometro: form.foto_odometro.blob } : {}),
         ...(form.foto_horometro?.blob instanceof Blob ? { foto_horometro: form.foto_horometro.blob } : {})
       }
     })
     ```
   - En `onSubmit`:
     - Validar `Number(form.km_inicial) > 0`, `form.horometro_inicial !== '' && form.horometro_inicial !== null && Number(form.horometro_inicial) >= 0`, foto odómetro presente y foto horómetro presente.
     - Construir `op`:
       ```js
       const op = {
         client_uuid: clientUuid,
         id_proyecto: idProyecto,
         ot_code: ot.value?.code || `OT #${idProyecto}`,
         action_key: 'inicio_viaje',
         target_date: todayYmd,
         draft_key: draftKey,
         label: 'Inicio de Viaje',
         route_path: route.fullPath,
         method: 'POST',
         url: '/viajes/pwa-v2/inicio',
         payload,
         units
       }
       ```
     - Si `existingItem.value && existingItem.value.estado_sync !== 'SINCRONIZANDO'`, llamar `await syncStore.replaceQueuedOperation(existingItem.value.client_uuid, op)`; si no, llamar `await syncStore.queueOperation(op)`.
     - Navegar a `/v2/ot/${idProyecto}`.

---

### Paso 2 — Actualizar `ejecucion/pwa/src/views/v2/TerminoViajeV2.vue`

1. Lee `ejecucion/pwa/src/views/v2/TerminoViajeV2.vue` completo.
2. Aplica exactamente el mismo patrón limpio con `<script setup>` del Paso 1:
   - **Cero prellenado** en `form.km_final = ''` y `form.horometro_final = ''` (mostrar `ot.odometro_acumulado` y `ot.horometro_chasis_acumulado` solo como texto guía pasivo debajo de los inputs).
   - Eliminar cualquier import de `addToOutboxV2` o `getUserIdFromStorage` desde `dbOfflineV2.js`.
   - Usar `useSyncV2Store()`, `buildDraftKey(idProyecto, 'termino_viaje', todayYmd)` y `getUserIdFromStorage` desde `@/services/pwaV2Service`.
   - En `saveDraft`: guardar `blobs: { foto_odometro, foto_horometro }` con `syncStore.saveDraft(...)`.
   - En `onSubmit`: armar `op` con `action_key: 'termino_viaje'`, `target_date: todayYmd`, `draft_key: draftKey`, `method: 'POST'`, `url: '/viajes/pwa-v2/termino'`, `payload` (`pin_hash: null`) y `units` (`id_doc_foto_odometro_llegada`, `id_doc_foto_horometro_llegada`, `transform: 'ID_DOC'`). Usar `replaceQueuedOperation` si `existingItem.value` existe o `queueOperation` si es nuevo, y volver a `/v2/ot/${idProyecto}`.

---

### Paso 3 — Actualizar `ejecucion/pwa/src/views/v2/CargaCombustibleV2.vue`

1. Lee `ejecucion/pwa/src/views/v2/CargaCombustibleV2.vue` completo.
2. **Eliminar el prellenado** de `form.odometro` y `form.horometro` (líneas 197–202). Deben iniciar vacíos (`''`), mostrando `ot.odometro_acumulado` y `ot.horometro_chasis_acumulado` solo como texto informativo debajo de cada input.
3. Eliminar imports inexistentes (`addToOutboxV2`, `getUserIdFromStorage` desde `dbOfflineV2.js`) y conectar `useSyncV2Store()`, `buildDraftKey(idProyecto, 'combustible', todayYmd)` y `getUserIdFromStorage` desde `@/services/pwaV2Service`.
4. Validación en `onSubmit`:
   - `Number(form.litros) > 0`
   - `form.monto !== '' && form.monto !== null && Number(form.monto) >= 0` (permite `$0` para carga en surtidor interno de patio)
   - `(Number(form.odometro) > 0 || Number(form.horometro) > 0)` (al menos una lectura digitada manualmente)
   - `form.foto_voucher?.blob || form.foto_voucher?.id_doc` obligatorio.
5. En `onSubmit`, usar `await syncStore.queueOperation(...)` con `url: '/viajes/pwa-v2/combustible'`, `action_key: 'combustible'`, `target_date: `${todayYmd}_${Date.now()}`` (para permitir **N cargas de combustible independientes en el mismo día** sin pisarse entre sí, salvo que se haya abierto específicamente un borrador existente), `draft_key: draftKey`, y navegar a `/v2/ot/${idProyecto}`.

---

### Paso 4 — Corregir `ejecucion/pwa/src/views/v2/PlanIzajeV2.vue`

1. Lee `ejecucion/pwa/src/views/v2/PlanIzajeV2.vue` completo.
2. Corrige `<HojaLayoutV2>` en el `<template>` con los nombres exactos de props y eventos de `HojaLayoutV2.vue`:
   ```html
   <HojaLayoutV2
     title="Plan de Izaje & Rigging"
     subtitle="Memoria de cálculo reactiva · Límite normativo 85%"
     :ot="ot"
     :saving-draft="savingDraft"
     :submitting="guardando"
     :is-uploading-locked="isUploadingLocked"
     :has-existing-queued="hasExistingQueued"
     submit-label="Guardar Plan de Izaje"
     @back="volverAtras"
     @save-draft="guardarBorrador"
     @submit="guardarPlanIzaje"
   >
   ```
3. Elimina del interior del `<template>` el botón duplicado `"Guardar y Encolar Plan de Izaje"` (deja solo el enlace `Ver PDF Plan de Izaje Oficial` si `urlPdfOficial` existe, ya que el botón primario vive en el footer fijo de `HojaLayoutV2`). Reemplaza cualquier emoji por `<v-icon>` (`mdi-alert-outline`, `mdi-file-pdf-box`).
4. En `<script setup>`:
   - Usa `const idProyectoNum = computed(() => Number(route.params.id || 0))` y `const draftKey = computed(() => buildDraftKey(idProyectoNum.value, 'plan_izaje', todayYmd))`.
   - Elimina `localStorage.setItem(draftKey.value, ...)` y usa `await syncStore.saveDraft(...)` / `await syncStore.loadDraft(draftKey.value)` (incluyendo `firmaBlob` en `blobs.firma` si `SignaturePadV2` tiene trazo).
   - En `onMounted`: carga `ot` desde `getCatalogoV2('v2_servicios_ventana')` (o `fetchServiciosVentanaV2()`), precarga `form.operador_nombre = ot.value?.operatorName || ''` y `form.rigger_nombre = ot.value?.rigger_nombre || ''`, e intenta `GET /operaciones/plan-izaje/proyecto/${idProyectoNum.value}` si `navigator.onLine` (guardando en `saveCatalogoV2('v2_plan_izaje_' + idProyectoNum.value, data)` y poblando `urlPdfOficial` si existe `data.url_pdf`).
   - En `guardarPlanIzaje`:
     - Si `utilizacionPorcentaje.value > 85.0` o `Number(form.capacidad_tabla_kg) <= 0`, mostrar error en banner Stitch rojo (`#FEE2E2` / `#991B1B`) y abortar.
     - Si `!form.elemento_izar?.trim() || !form.operador_nombre?.trim()`, mostrar error y abortar.
     - Construir `payload` 100% compatible con `ejecucion/backend_remoto/src/routes/planIzajeRoutes.js` (líneas 128–146):
       ```js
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
         pin_fes: ''
       }
       ```
     - Encolar con `syncStore.queueOperation` (o `replaceQueuedOperation` si ya estaba en cola) con `url: '/operaciones/plan-izaje/guardar'`, `method: 'POST'`, `draft_key: draftKey.value`, y volver a `/v2/ot/${idProyectoNum.value}`.

---

### Paso 5 — Corregir `ejecucion/pwa/src/views/v2/ActaEntregaRetiroV2.vue`

1. Lee `ejecucion/pwa/src/views/v2/ActaEntregaRetiroV2.vue` completo.
2. Corrige `<HojaLayoutV2>` en el `<template>` con las props y eventos reales:
   ```html
   <HojaLayoutV2
     :title="modo === 'retiro' ? 'Acta de Retiro de Equipo' : 'Acta de Entrega de Equipo'"
     subtitle="Inspección oficial de 19 ítems y registro fotográfico 360°"
     :ot="ot"
     :saving-draft="savingDraft"
     :submitting="guardando"
     :is-uploading-locked="isUploadingLocked"
     :has-existing-queued="hasExistingQueued"
     :submit-label="modo === 'retiro' ? 'Emitir y cerrar Acta de Retiro' : 'Emitir y cerrar Acta de Entrega'"
     @back="volverAtras"
     @save-draft="guardarBorrador"
     @submit="solicitarConfirmacionCierre"
   >
   ```
   - Elimina el botón duplicado interno `"Guardar y Encolar Acta..."`.
   - Agrega un modal limpio Stitch Light de confirmación definitiva (`"Una vez enviada, el Acta quedará cerrada y no podrá volver a editarse. ¿Confirmar envío?"`) igual que en `VisitaTerrenoV2.vue`.
   - **Cero prellenado de Horómetro:** `form.horometro_in = ''` y `form.horometro_out = ''` inician vacíos. En modo `retiro`, si `ot.acta_resumen?.horometro_in` existe, muéstralo solo como etiqueta de referencia `"Horómetro Entrega registrado: X hrs"`.
3. Validación obligatoria antes de abrir el modal de confirmación:
   - En `entrega`: `form.numero_contrato.trim() !== ''`, `form.horometro_in !== '' && Number(form.horometro_in) >= 0`.
   - En `retiro`: `form.horometro_out !== '' && Number(form.horometro_out) >= 0`.
   - Las **6 fotos 360° obligatorias** (`slotsFotos360`) tienen `fotosMap[slot.key]?.blob || fotosMap[slot.key]?.id_doc`.
   - `form.receptor_nombre.trim().length >= 3`, `form.receptor_rut.trim().length >= 8`, `form.receptor_cargo.trim().length >= 2`.
   - Firma manuscrita del cliente (`firmaCliente.value?.blob || firmaCliente.value?.hasStroke`).
4. Construcción **EXACTA** de `payload` y `units` para `ejecucion/backend_remoto/src/controllers/actaPlataformaController.js`:
   - Compilar arreglo `todasLasFotos` = los 6 slots de `slotsFotos360` + `fotosAdicionales.value.filter(f => f?.blob || f?.id_doc)` donde cada elemento lleva `{ label, blob, id_doc }`.
   - Si `modo.value === 'entrega'`:
     - `url = '/operaciones/acta-plataforma/guardar-entrega'`
     - `payload`:
       ```js
       {
         id_proyecto: Number(idProyecto.value),
         id_equipo: Number(ot.value?.id_equipo || 1),
         id_camion: null,
         id_desplazamiento_ida: null,
         numero_contrato: form.numero_contrato.trim(),
         horometro_in: Number(form.horometro_in),
         combustible_in: form.combustible_in,
         checklist_entrega: itemsChecklist.value.map((it, idx) => ({
           id: idx + 1,
           item: it.nombre,
           valor: it.estado
         })),
         fotos_entrega: todasLasFotos.map((f) => ({
           label: f.label,
           id_doc: f.id_doc || null
         })),
         obs_entrega: form.observaciones.trim(),
         receptor_entrega_nombre: form.receptor_nombre.trim(),
         receptor_entrega_rut: form.receptor_rut.trim(),
         receptor_entrega_cargo: form.receptor_cargo.trim(),
         id_doc_firma_entrega: firmaCliente.value?.id_doc || null
       }
       ```
     - `units`:
       - Por cada `f` con `f.blob instanceof Blob` en índice `idx`:
         `{ key: 'foto_ent_' + idx, blob: f.blob, status: 'PENDING', id_doc: null, meta: { modulo: 'actas', tipo_doc: 'EVIDENCIA_FOTOGRAFICA', name_doc_orig: 'acta_ent_' + idx + '.jpg' }, fieldPath: 'fotos_entrega.' + idx + '.id_doc', transform: 'ID_DOC' }`
       - Si `firmaCliente.value?.blob instanceof Blob`:
         `{ key: 'firma_ent', blob: firmaCliente.value.blob, status: 'PENDING', id_doc: null, meta: { modulo: 'actas', tipo_doc: 'FIRMA', name_doc_orig: 'firma_entrega.png' }, fieldPath: 'id_doc_firma_entrega', transform: 'ID_DOC' }`
   - Si `modo.value === 'retiro'`:
     - `url = '/operaciones/acta-plataforma/guardar-retiro'`
     - `payload`:
       ```js
       {
         id_proyecto: Number(idProyecto.value),
         id_desplazamiento_retorno: null,
         horometro_out: Number(form.horometro_out),
         combustible_out: form.combustible_out,
         checklist_retiro: itemsChecklist.value.map((it, idx) => ({
           id: idx + 1,
           item: it.nombre,
           valor: it.estado
         })),
         fotos_retiro: todasLasFotos.map((f) => ({
           label: f.label,
           id_doc: f.id_doc || null
         })),
         obs_retiro: form.observaciones.trim(),
         receptor_retiro_nombre: form.receptor_nombre.trim(),
         receptor_retiro_rut: form.receptor_rut.trim(),
         receptor_retiro_cargo: form.receptor_cargo.trim(),
         id_doc_firma_retiro: firmaCliente.value?.id_doc || null
       }
       ```
     - `units` análogos con `fieldPath: 'fotos_retiro.' + idx + '.id_doc'` e `'id_doc_firma_retiro'`.
   - Encolar con `syncStore.queueOperation(...)`, actualizar `v2_servicios_ventana` en `store_catalogos` marcando `acta_entrega_cerrada = true` (y `tiene_acta_retiro = true` tras cerrar entrega!) o `acta_retiro_cerrada = true`, y volver a `/v2/ot/${idProyecto.value}`.

---

### Paso 6 — Ajustes Puntuales SQL-Safe en `VisitaTerrenoV2.vue` y `AstV2.vue`

1. En `ejecucion/pwa/src/views/v2/VisitaTerrenoV2.vue`:
   - En `extractGeoFromBody` (línea ~175): cambiar `return { lat: '', lng: '' }` por `return { lat: null, lng: null }` y cuando sí existe coordenada retornar `{ lat: Number(attr.default.lat), lng: Number(attr.default.lng) }` (evita error PostgreSQL `invalid input syntax for type numeric: ""` en `tsrv_survey`).
2. En `ejecucion/pwa/src/views/v2/AstV2.vue`:
   - En `onSubmit` (líneas ~281–285): asegurar valores numéricos no nulos requeridos por `tsrv_survey`:
     - `id_tipo_srv: Number(templateMeta.value.id_tipo_srv || 2)`
     - `id_empresa_cliente: Number(ot.value?.id_empresa_cliente || ot.value?.id_empresa || 9)`
     - `id_user: Number(userId || 55)`
     - `id_user_creacion: Number(userId || 55)`

---

### Paso 7 — Anti-Caché Service Worker en Nginx DEV + Build + Deploy + Certificación E2E

1. **Actualizar Nginx DEV (`/etc/nginx/default.d/base.conf`) vía script Node SSH (`node-ssh` en puerto `1295`, host `138.255.103.18`, user `root`, pass `lgbl2025.`):**
   - Justo antes de `location /pwa-gsp-dev-v2/ {`, insertar (solo si no existe ya `location = /pwa-gsp-dev-v2/service-worker.js`):
     ```nginx
     location = /pwa-gsp-dev-v2/service-worker.js {
         alias /var/www/html/pwa-gsp-dev-v2/service-worker.js;
         add_header Cache-Control "no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0" always;
         expires off;
     }

     location = /pwa-gsp-dev-v2/index.html {
         alias /var/www/html/pwa-gsp-dev-v2/index.html;
         add_header Cache-Control "no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0" always;
         expires off;
     }
     ```
   - Ejecutar `nginx -t && systemctl reload nginx` y verificar con `curl -sI https://servidor.leanglobal.cl/pwa-gsp-dev-v2/service-worker.js` que devuelve `Cache-Control: no-store...` y `HTTP/1.1 200 OK` (o `HTTP/2 200`).

2. **Compilación Limpia PWA V2:**
   - Ejecutar en `ejecucion/pwa`: `npm run build:dev:v2`
   - **Criterio de éxito obligatorio:** Exit code `0`, **0 errores** y **0 warnings de `export '...' was not found in '@/offline/dbOfflineV2'`**.

3. **Despliegue a `/var/www/html/pwa-gsp-dev-v2/`:**
   - Subir `ejecucion/pwa/dist/` a `/var/www/html/pwa-gsp-dev-v2/` (sin tocar `/var/www/html/pwa-gsp-dev/`).

4. **Certificación Empírica E2E de Contratos contra DEV (`https://servidor.leanglobal.cl/lg-gsp-dev/api` y PostgreSQL `sch_leangsp`):**
   Escribir y ejecutar un script `e2e_full_suite_v2.cjs` en `scratch/` que verifique `HTTP 200/201` + fila real en `sch_leangsp` para:
   1. `GET /pwa-gsp-dev/` (`200`) y `GET /pwa-gsp-dev-v2/` (`200` + header `Cache-Control: no-store` en `service-worker.js`).
   2. `GET /api/reports/pwa-v2/servicios-ventana?id_user=55&dias_atras=3` (`200`, 4 OTs vigentes hoy).
   3. `POST /api/viajes/pwa-v2/inicio` (sin PIN FES, `pin_hash: null`) → `200` + fila en `tequ_log_desplazamiento`.
   4. `POST /api/viajes/pwa-v2/termino` (desacoplado, `pin_hash: null`) → `200` + fila `ARRIBADO` en `tequ_log_desplazamiento`.
   5. `POST /api/viajes/pwa-v2/combustible` → `200` + fila en `tedp_costos_servicio`.
   6. `POST /api/reports/pwa-v2/guardar-unificado` en 2 tiempos (`PARCIAL_INICIO` → `JORNADA_EN_CURSO`, seguido de `COMPLETO_CIERRE` → `FIRMADO_CLIENTE` / `FINALIZADA` sobre una fecha de prueba, limpiando solo la fila sintética al terminar para dejar limpias las OTs del piloto con Alfonso).
   7. `POST /api/operaciones/plan-izaje/guardar` (>85% rechaza `422`, <=85% aprueba `200` y genera PDF en `tope_plan_izaje`).
   8. Auditoría estática final: `0` ocurrencias de `\uD83C\uDFD7` en archivos modificados/nuevos, `0` ocurrencias de `PinFesInputV2` importado en `src/views/v2/`, y `0` prellenados de `odometro_acumulado` / `horometro_chasis_acumulado` / `horometro_grua_acumulado` en los `form` de `src/views/v2/`.

5. **Actualizar `.agents/specs/130_manifest_despliegue_v2.md`:**
   - Registrar el cambio de Nginx (`/etc/nginx/default.d/base.conf` con `Cache-Control: no-store` para `index.html` y `service-worker.js`) dentro de la sección **D. Checklist para Futuro Pase a Producción** para replicar exactamente la misma directiva anti-caché en `/pwa-gsp-prod/` cuando se haga el switch antes del 28 de diciembre.
