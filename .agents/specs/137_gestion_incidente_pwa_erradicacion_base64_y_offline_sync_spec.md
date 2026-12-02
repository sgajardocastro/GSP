# SPEC-137: Gestión Integral del Incidente PWA (Survey #49), Diagnóstico Forense y Arquitectura Definitiva de Erradicación de Base64 y Sincronización Offline

> **Identificador:** SPEC-137  
> **Título:** Gestión de Incidente Crítico PWA, Auditoría Forense de Persistencia y Estándar de Sincronización Offline con Storage API  
> **Fecha de Emisión:** 20 de Noviembre de 2026  
> **Estado:** FASE 1 COMPLETADA (CONTENCIÓN EN PROD) / FASE 2 Y 3 EN ESPECIFICACIÓN TÉCNICA  
> **Ambiente Afectado:** Producción (`sch_leangsp_prod`, PWA `v1.0.72`) y Desarrollo (`sch_leangsp`)  
> **Servidor:** `138.255.103.18` (PM2 IDs 13 `lean-services-gsp-prod` y 10 `lean-services-gsp`)  
> **Módulos Involucrados:** Visitas a Terreno / Checklists / AST (`tsrv_survey`), Report Diario (`tedp_reporte_avance`), Hojas de Ruta / Viajes (`tequ_log_desplazamiento`), Gastos y Comprobantes (`tedp_costos_servicio`, `tits_costo_operacional`), Actas 360° (`tope_acta_plataforma`).

---

## 1. Bitácora Cronológica del Incidente Crítico

### 1.1. Detección y Reporte de Terreno
- **Hora:** 15:55 CLT.
- **Contexto:** En el servicio de faena correspondiente a la Orden de Trabajo terminada en `0066` (`GSP-2611-00066`, ID `124`), un supervisor/operador completó en terreno una **Visita a Terreno** (Survey ID `49`) con 5 evidencias fotográficas obligatorias.
- **Síntoma:** Al presionar el botón `"Pasar a Flujo de Aprobación"` en la PWA móvil (`v1.0.72`), la aplicación arrojó el cuadro de diálogo modal bloqueante:
  ```text
  servidor.leanglobal.cl dice:
  Error al guardar antes de proceder.
  ```
- **Impacto Operacional:** Bloqueo total de la firma electrónica FES y de la aprobación de la visita técnica para dar curso a las operaciones de la grúa.

---

### 1.2. Diagnóstico Técnico y Causa Raíz (RCA)

El análisis forense en los logs del backend Node.js (`/root/.pm2/logs/lean-services-gsp-prod-error.log`) reveló el siguiente rastro de fallo en la petición HTTP:

```log
PUT /lg-gsp-prod/api/survey/49 500 13.911 ms - 150
error: sintaxis de entrada no válida para tipo json
    at Parser.parseErrorMessage (/var/www/vhosts/.../node_modules/pg-protocol/dist/parser.js:305:11)
    detail: 'El carácter «v» es un literal inesperado en el string.'
```

#### Análisis de la Cadena de Falla:
1. **Límite de Ingesta en `express-fileupload`:**  
   El backend Node.js inicializaba el middleware con sus parámetros por defecto:
   ```javascript
   app.use(fileUpload()); // Límite predeterminado de busboy: fieldSize = 1MB (1,048,576 bytes)
   ```
2. **Volumen del Payload `body_exec`:**  
   La encuesta #49 contenía 5 fotografías en formato Base64 incrustadas dentro del JSON `body_exec`, sumando un peso total de **1,167,050 bytes (~1.17 MB)**.
3. **Truncamiento Físico del Buffer:**  
   Al procesar el stream multipart/form-data o URL-encoded, `busboy` truncó silenciosamente el campo `body_exec` en el byte exacto `1,048,576`. La cadena JSON quedó cortada abruptamente en medio de una fotografía:
   ```text
   ...vuxKv9  <-- (Faltaron las comillas de cierre y las llaves finales '"}')
   ```
4. **Fallo en PostgreSQL:**  
   La sentencia `UPDATE sch_leangsp_prod.tsrv_survey SET body_exec = $1 ...` envió una cadena rota a una columna tipificada como `JSON`, haciendo fallar la transacción con `HTTP 500`.

---

### 1.3. Contención Inmediata Desplegada en Producción y DEV

Para desbloquear inmediatamente la faena sin pérdida de información para el operador, se ejecutó una intervención en dos niveles:

1. **Apertura de Límites en el Servidor (`index.js`):**  
   Se configuró el middleware `express-fileupload` para tolerar cargas operacionales pesadas de contingencia:
   ```javascript
   app.use(fileUpload({
     limits: {
       fieldSize: 50 * 1024 * 1024, // 50 MB para campos de texto / JSON
       fileSize: 50 * 1024 * 1024   // 50 MB para archivos
     }
   }));
   ```
2. **Blindaje en el Modelo de Datos (`surveyModel.js`):**  
   Se modificaron las funciones `updateSurveyFields`, `updateSurveyFieldsFechaEjecFin` y `updateSurveyBodyExecOnly` para parsear el string a un objeto JSON puro antes de interactuar con el cliente de PostgreSQL:
   ```javascript
   let bodyExecJson = body_exec;
   if (typeof body_exec === 'string') {
     try {
       bodyExecJson = JSON.parse(body_exec);
     } catch (parseErr) {
       console.error('[surveyModel] Error parseando body_exec:', parseErr.message);
     }
   }
   ```
3. **Reinicio de Servicios:**  
   Se reiniciaron los procesos PM2 ID 13 (`prod`, puerto 3016) y ID 10 (`dev`, puerto 3006).
4. **Verificación de Éxito en Terreno:**  
   - A las **17:01 CLT**, el operador reintentó la operación. El endpoint `PUT /lg-gsp-prod/api/survey/49` respondió `HTTP 200`.
   - A las **17:03:42 CLT**, se firmó electrónicamente con FES #52 y la encuesta ID `49` alcanzó el estado canónico **`APROBADO`**.

---

## 2. Auditoría Forense Integral en Base de Datos de Producción

Tras contener el incidente, se ejecutó una auditoría exhaustiva en la base de datos `leangsp_prod` (esquema `sch_leangsp_prod`) para detectar todas las columnas de texto, varchar, json y jsonb que contuvieran cadenas con cabecera `data:image%`.

### 2.1. Matriz de Hallazgos por Módulo

| Módulo Operativo | Tabla / Vista | Columna Afectada | Tipo de Dato | Filas con Base64 | Tamaño Máximo Detectado | Diagnóstico Arquitectónico |
| :--- | :--- | :--- | :---: | :---: | :---: | :--- |
| **Visitas / Inspecciones / AST** | `tsrv_survey` | `body_exec` | `json` | **6** | **1,167,050 bytes** | **VULNERABLE:** El fallback en `FotoCheck.vue` escribe el base64 en `f.url`. |
| **Report Diario de Izaje** | `tedp_reporte_avance` | `foto_tablero_termino` | `text` | **30** | **296,335 bytes** | **VULNERABLE:** Fallback de upload guarda base64 en crudo en la BD. |
| **Report Diario de Izaje** | `tedp_reporte_avance` | `foto_horometro` | `text` | **30** | **296,335 bytes** | **VULNERABLE:** Fallback de upload guarda base64 en crudo en la BD. |
| **Report Diario de Izaje** | `tedp_reporte_avance` | `foto_tablero_inicio` | `text` | **31** | **272,883 bytes** | **VULNERABLE:** Fallback de upload guarda base64 en crudo en la BD. |
| **Report Diario de Izaje** | `tedp_reporte_avance` | `cliente_firma_canvas_base64` | `text` | **45** | **21,778 bytes** | **DEUDA:** Firma manuscrita en base64 en vez de archivo/SVG. |
| **Hojas de Ruta / Viajes** | `tequ_log_desplazamiento` | `foto_horometro_salida_path` | `varchar` | **29** | **202,763 bytes** | **VULNERABLE:** Campo llamado `_path` almacena base64 en vez de URL/ID. |
| **Hojas de Ruta / Viajes** | `tequ_log_desplazamiento` | `foto_odometro_llegada_path` | `varchar` | **27** | **193,827 bytes** | **VULNERABLE:** Persistencia en crudo ante falla de upload. |
| **Hojas de Ruta / Viajes** | `tequ_log_desplazamiento` | `foto_tablero_llegada_path` | `varchar` | **27** | **193,827 bytes** | **VULNERABLE:** Persistencia en crudo ante falla de upload. |
| **Hojas de Ruta / Viajes** | `tequ_log_desplazamiento` | `foto_horometro_camion_llegada_path` | `varchar` | **27** | **191,963 bytes** | **VULNERABLE:** Persistencia en crudo ante falla de upload. |
| **Hojas de Ruta / Viajes** | `tequ_log_desplazamiento` | `combustible_llegada` | `varchar` | **12** | **182,437 bytes** | **VULNERABLE:** Foto de nivel de estanque guardada en columna de combustible. |
| **Hojas de Ruta / Viajes** | `tequ_log_desplazamiento` | `foto_odometro_salida_path` | `varchar` | **29** | **179,827 bytes** | **VULNERABLE:** Persistencia en crudo ante falla de upload. |
| **Hojas de Ruta / Viajes** | `tequ_log_desplazamiento` | `foto_tablero_salida_path` | `varchar` | **29** | **179,827 bytes** | **VULNERABLE:** Persistencia en crudo ante falla de upload. |
| **Costos / Viáticos / Peajes** | `tedp_costos_servicio` | `archivo_comprobante_path` | `text` | **21** | **166,779 bytes** | **VULNERABLE:** Boletas y comprobantes de combustible/peaje en base64. |
| **Costos / Operacional ITS** | `tits_costo_operacional` | `archivo_comprobante_url` | `text` | **3** | **130,419 bytes** | **VULNERABLE:** Comprobantes operacionales en base64. |
| **Proyectos** | `tpry_proyecto` | `json_field` | `json` | **1** | **700,332 bytes** | **DEUDA:** Payload histórico de proyecto con imágenes embebidas. |
| **Actas 360° (Entrega/Retiro)** | `tope_acta_plataforma` | `fotos_entrega` / `fotos_retiro` | `jsonb` | **0** | N/A | **CORRECTO:** Cumple estándar oficial con `id_doc` y `url_path`. |
| **Plan de Izaje** | `tope_plan_izaje` | `firma_operador_json`, etc. | `jsonb` | **0** | N/A | **CORRECTO:** Solo almacena metadatos y referencias `id_file_pdf`. |

---

## 3. Análisis de Causa Raíz en el Frontend y Falla del Modo Offline

### 3.1. La Fuga de Base64 en `FotoCheck.vue` y `Inspeccion.vue`

El componente `FotoCheck.vue` implementa la subida de fotos comprimidas mediante canvas:
```javascript
// FotoCheck.vue (Líneas 280-308)
const dataArchivo = await uploadFileFromBase64(compressed, file.name, file.type);
const fileObj = dataArchivo?.data || dataArchivo?.archivo;

if (fileObj) {
  // Caso en línea: Guarda el id_doc y la URL de storage
  const nuevoObjeto = {
    base64: compressed,
    id_doc: fileObj.id_doc,
    url: getStorageUrl(fileObj.id_doc),
    nombre: fileObj.name_doc_interno
  };
  emit('update:galeria', [...props.galeria, nuevoObjeto]);
} else {
  // Caso offline / falla de red: FALLBACK
  const nuevoObjeto = {
    base64: compressed,
    url: compressed, // <-- DEFECTO CRÍTICO: Guarda la dataUrl en 'url'
    nombre: file.name
  };
  emit('update:galeria', [...props.galeria, nuevoObjeto]);
}
```

Posteriormente, en `Inspeccion.vue`, la función de saneamiento antes de guardar era:
```javascript
// Inspeccion.vue (Líneas 5166-5173)
function stripBase64FromBodyExec(body) {
  const walk = (node) => {
    if (Array.isArray(node.galeria)) {
      node.galeria = node.galeria.map(f => ({
        base64: '',              // Limpiaba 'base64'
        url: f?.url || '',       // PERO CONSERVABA 'url' (que tenía la dataUrl)
        nombre: f?.nombre || ''
      }));
    }
    // ...
  };
}
```
**Resultado:** La función borraba la propiedad `base64`, pero dejaba intacta la propiedad `url` con los mismos 250 KB de imagen. Multiplicado por 5 fotos, el JSON superó el megabyte y provocó el incidente.

### 3.2. Diagnóstico del Modo Offline
El tratamiento offline actual en la PWA se encuentra **incompleto**:
1. **Existe:** Captura y compresión local de la imagen en memoria Vue para visualización.
2. **No existe:**
   - Persistencia local en almacenamiento durable (`IndexedDB`) en formato binario `Blob`.
   - Una **Cola de Sincronización Asíncrona (Upload Queue)**.
   - Un **Hook Pre-Submit** que garantice que, antes de enviar el formulario relacional al backend, todos los blobs locales pendientes hayan sido despachados al endpoint `/v1/storage/upload` y convertidos en `id_doc`.

---

## 4. Regla Canónica de Gobernanza: Prohibición Absoluta de Archivos en BD

Se incorporó la regla vinculante en el sistema de agentes (`.agents/rules/prohibicion_archivos_en_base_de_datos.md`):

```markdown
# PROHIBIDO ALMACENAR FOTOGRAFÍAS O ARCHIVOS DE CUALQUIER NATURALEZA EN LA BASE DE DATOS

1. Queda estrictamente prohibido persistir cadenas base64 ('data:image/...'), binarios o buffers en columnas de base de datos relacional (PostgreSQL).
2. Todo archivo debe residir exclusivamente en el sistema de archivos del servidor (/u05/LeanDocs/{tenant}/{env}/{modulo}/{YYYY}/{MM}/{file}).
3. Las tablas de base de datos solo deben almacenar la clave foránea entera id_doc apuntando a tfmg_file o URLs canónicas.
4. En modo offline, los archivos deben mantenerse en IndexedDB localmente y subirse a Storage API antes de emitir la transacción a la base de datos.
```

---

## 5. Arquitectura Definitiva y Plan de Implementación

La solución definitiva se estructura en tres pilares sin dependencias circulares:

```mermaid
flowchart TD
    subgraph PWA_Cliente["PWA Móvil (Cliente Offline-First)"]
        A["Captura Foto en Terreno"] --> B["Compresión Canvas (1024px, 70%)"]
        B --> C["Almacenamiento Local en IndexedDB\n(Blob binario + temp_uuid)"]
        C --> D["Vista Previa Inmediata en UI\n(URL.createObjectURL - 0 KB en JSON)"]
        D --> E{"¿Hay Conexión y Submit?"}
        E -- "No" --> C
        E -- "Sí" --> F["Cola de Sincronización Pre-Submit\n(POST /v1/storage/upload)"]
        F --> G["Reemplazo de temp_uuid por id_doc"]
        G --> H["Envío Payload Relacional Limpio\n(Solo id_doc y metadatos)"]
    end

    subgraph Backend_Interceptor["Backend Node.js (Defensa en Profundidad)"]
        H --> I["Interceptor Anti-Base64\n(sanitizeAndOffloadFiles)"]
        I --> J{"¿Detecta data:image en Payload?"}
        J -- "Sí (Falla en Cliente)" --> K["Auto-Offload de Emergencia:\nEscribe a /u05/LeanDocs e inserta en tfmg_file"]
        J -- "No" --> L["Proceder a Persistencia SQL"]
        K --> L
    end

    subgraph Storage_PostgreSQL["Almacenamiento y Base de Datos"]
        F --> M[("/u05/LeanDocs/GSP/...")]
        F --> N[("sch_leangsp_prod.tfmg_file\n(id_doc)")]
        L --> O[("Tablas de Negocio\ntsrv_survey / tedp_reporte_avance / tope_viaje\n(SOLO id_doc)")]
    end
```

---

### 5.1. Fase 1: Datafix de Saneamiento en Producción (Limpieza Inmediata)

Se implementará un script de migración y saneamiento (`scripts/saneamiento_base64_a_storage.cjs`) que:
1. Conecte a la base de datos `leangsp_prod`.
2. Itere sobre las filas identificadas en `tsrv_survey`, `tedp_reporte_avance`, `tequ_log_desplazamiento` y `tedp_costos_servicio`.
3. Para cada cadena que contenga `data:image/...`:
   - Decodifique el buffer binario.
   - Guarde el archivo físico en `/u05/LeanDocs/GSP/prod/{modulo}/{YYYY}/{MM}/{hash}.jpg`.
   - Inserte el registro en `sch_leangsp_prod.tfmg_file` y obtenga el `id_doc`.
   - Actualice la columna de base de datos reemplazando el base64 por el entero `id_doc` o la URL `/api/archivo/ver/:id_doc`.
4. En `tsrv_survey.body_exec`, reemplace todas las URLs base64 por las URLs limpias del visor de storage.
   - **Meta:** Reducir la fila 49 de 1.17 MB a menos de 15 KB y limpiar por completo las 100+ filas detectadas.

---

### 5.2. Fase 2: Red de Seguridad en Backend (Fail-Safe Interceptor)

Para garantizar que **nunca más** ingrese un base64 a PostgreSQL, se creará un helper centralizado en el backend:
`ejecucion/backend_remoto/src/utils/storageAutoOffload.js`

```javascript
/**
 * Detecta y desacopla automáticamente cualquier cadena base64 a archivo físico
 * antes de que la consulta SQL llegue a PostgreSQL.
 */
async function offloadBase64ToStorage(base64Str, tenantCode, modulo, originalName, idUser) {
  if (!base64Str || typeof base64Str !== 'string' || !base64Str.startsWith('data:image')) {
    return base64Str;
  }
  const buffer = Buffer.from(base64Str.split(',')[1], 'base64');
  const fileRecord = await storageService.guardarArchivoEnDisco({
    buffer,
    tenant_code: tenantCode,
    modulo: modulo,
    originalName: originalName || 'evidencia_offload.jpg',
    mimetype: 'image/jpeg',
    id_user: idUser || 1
  });
  return fileRecord.id_doc; // Retorna únicamente el id_doc entero
}
```
Este helper se integrará en:
- `surveyModel.js` (`updateSurveyFields`, `updateSurveyBodyExecOnly`).
- `reportDiarioModel.js` (`insertReporte`, `updateReporte`).
- `viajeModel.js` (`registrarSalida`, `registrarLlegada`).
- `costosModel.js` (`guardarCostoServicio`).

---

### 5.3. Fase 3: Arquitectura Offline Canónica en PWA Móvil

Se refactorizará el manejo de imágenes en la PWA bajo el estándar Offline-First:

1. **Almacenamiento Local en IndexedDB:**  
   Se implementará un almacén local en `idb` / `IndexedDB`:
   - Store: `offline_pending_evidences`.
   - Esquema: `{ temp_uuid, blob, original_name, modulo, metadata, timestamp }`.
2. **Desacople en UI:**  
   Al capturar una fotografía:
   - Se genera un `Blob` comprimido.
   - Se almacena en `IndexedDB` con un `temp_uuid`.
   - En el modelo Vue solo se registra `{ temp_uuid, url: URL.createObjectURL(blob), id_doc: null }`.
   - **Peso en el JSON reactivo:** Menos de 100 bytes (se eliminan por completo los strings base64 en memoria).
3. **Pre-Flight Upload Hook (Candado de Envío):**  
   Al presionar "Guardar" o "Aprobar":
   - El sistema evalúa: `const pendientes = await getPendingEvidences();`
   - Si existen evidencias pendientes:
     - Si hay conexión: El botón cambia de estado a `Subiendo evidencias (1 de 5)...` y las despacha concurrentemente a `/v1/storage/upload`.
     - Recibe los `id_doc`, sustituye los `temp_uuid` en el payload del formulario y elimina los blobs de IndexedDB.
     - Procede al envío del formulario relacional con `id_doc` limpios.
     - Si no hay conexión: El formulario se bloquea con aviso amigable: `"Se requieren subir 5 evidencias fotográficas. Por favor acérquese a una zona con señal para completar la sincronización."` (o se almacena la transacción completa en la cola local de IndexedDB para sincronización diferida atómica).

---

## 6. Criterios de Aceptación y Certificación QA

1. **QA-GATE-1 (Limpieza de BD):**  
   La consulta SQL de auditoría:
   ```sql
   SELECT count(*) FROM sch_leangsp_prod.tsrv_survey WHERE body_exec::text LIKE '%data:image%';
   SELECT count(*) FROM sch_leangsp_prod.tedp_reporte_avance WHERE foto_tablero_inicio LIKE '%data:image%';
   SELECT count(*) FROM sch_leangsp_prod.tequ_log_desplazamiento WHERE foto_odometro_salida_path LIKE '%data:image%';
   ```
   Debe retornar exactamente **0 filas** tras el pase de saneamiento.
2. **QA-GATE-2 (Prueba de Estrés Offline PWA):**  
   - Desconectar red / activar modo avión en PWA.
   - Capturar 5 fotografías en una inspección o visita técnica.
   - Verificar en consola que `body_exec` no contenga ninguna cadena base64.
   - Reconectar red y enviar: verificar que los 5 archivos se encuentren físicamente en `/u05/LeanDocs/GSP/...`, que existan 5 registros en `tfmg_file` y que la encuesta se guarde en Postgres con referencias limpias.
3. **QA-GATE-3 (Visualización 360°):**  
   - Los PDFs generados (Report Diario, Acta, Ficha de Visita) y las pantallas web de administración deben cargar todas las fotografías correctamente a través de la ruta `/api/archivo/ver/:id_doc`.

---

## 7. Registro de Versiones y Aprobaciones

- **v1.0 (2026-11-20 17:40 CLT):** Creación de especificación técnica tras resolución y contención del incidente Survey #49, auditoría de base de datos de producción y definición de la arquitectura de saneamiento y sincronización offline.
