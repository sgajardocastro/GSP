# 🚫 REGLA CANÓNICA: PROHIBIDO ALMACENAR FOTOGRAFÍAS O ARCHIVOS DE CUALQUIER NATURALEZA EN LA BASE DE DATOS

> **Aplica a:** Backend Node.js, Frontend Web Vue 3, PWA Móvil Operador, Base de Datos PostgreSQL y Scripts de Integración.  
> **Estado:** Obligatorio, Inviolable y de Auditoría Bloqueante.

---

## 1. 🛑 Mandato Central de Prohibición Absoluta
**QUEDA TERMINANTEMENTE PROHIBIDO ALMACENAR FOTOGRAFÍAS, IMÁGENES, DOCUMENTOS, CADENAS BASE64 (`data:image/...`), BINARIOS O ARCHIVOS DE CUALQUIER NATURALEZA DENTRO DE COLUMNAS DE BASE DE DATOS.**

Esta prohibición aplica sin excepción a:
1. Columnas de texto (`text`, `varchar`, `char`).
2. Columnas estructuradas (`json`, `jsonb`).
3. Columnas binarias (`bytea`, `blob`).
4. Tablas transaccionales, tablas de auditoría, logs y vistas materializadas.

---

## 2. 🏛️ Estándar Arquitectónico Único de Almacenamiento (LG-Storage Standard)
El único mecanismo legítimo para vincular archivos en el ecosistema LeanGlobal es:
1. **Almacenamiento Físico en Disco:**  
   Ruta canónica: `/u05/LeanDocs/{tenant_code}/{app_env}/{modulo}/{YYYY}/{MM}/{filename_interno}`
2. **Registro de Metadatos (`tfmg_file`):**  
   Cada archivo subido genera un registro inmutable en `sch_leangsp_prod.tfmg_file` que entrega un entero único: `id_doc`.
3. **Persistencia Relacional Exclusiva por Referencia:**  
   En las tablas de negocio (visitas, viajes, reports, actas, costos, cotizaciones, etc.), SOLO se permite persistir:
   - La clave foránea entera `id_doc` (ej: `id_doc_foto_inicio`, `id_doc_odometro_llegada`, `id_file_pdf`).
   - O bien, en colecciones JSON de evidencias (ej: inspecciones, actas), arreglos de objetos que referencien exclusivamente metadatos ligeros:
     ```json
     [
       {
         "id_doc": 1673,
         "nombre": "evidencia_01.jpg",
         "url": "/api/archivo/ver/1673"
       }
     ]
     ```
   - **NUNCA** incluir campos `base64`, `dataUrl`, `data:image` ni buffers serializados dentro del JSON.

---

## 3. 📱 Mandato de Arquitectura Offline en PWA / Móvil
La falta de conectividad en terreno (faenas rurales, mineras, parques eólicos) no justifica en ningún caso la persistencia de base64 en la base de datos:
1. **Almacenamiento Local en IndexedDB:**  
   Cuando no exista conexión o el upload falle, la evidencia fotográfica debe persistirse localmente en el dispositivo como un `Blob` binario dentro de `IndexedDB` (tabla `offline_pending_files`) indexada por un UUID temporal local (`temp_uuid`).
2. **Pre-Flight Upload Pipeline:**  
   Ningún formulario operacional (Survey, Report Diario, Hoja de Ruta, Acta) puede ser enviado al backend conteniendo archivos sin procesar. Al recuperar conectividad (o antes del submit):
   - El worker/pipeline de subida procesa los blobs pendientes contra `POST /v1/storage/upload`.
   - Reemplaza los `temp_uuid` por los `id_doc` definitivos retornados por el servidor.
   - Envía el payload relacional limpio a la API.
3. **Prohibición de Fallback a Base64 en Payload:**  
   Queda prohibido el patrón anti-arquitectónico de asignar `obj.url = base64Compressed` como fallback para "no perder la foto" y enviarlo al backend.

---

## 4. 🛡️ Doble Candado en Backend (Defensa en Profundidad)
1. **Interceptor Pre-Persistencia:**  
   Los controladores y modelos del backend deben sanitizar e interceptar cualquier payload. Si se detecta un string con prefijo `data:image/` o firma base64:
   - Debe auto-desacoplarse inmediatamente a disco (`/u05/LeanDocs/...`).
   - Debe registrarse en `tfmg_file` y reemplazar la cadena por el `id_doc` correspondiente antes del query SQL.
2. **Validación de Bloqueo:**  
   Endpoints críticos deben rechazar con `HTTP 422 Unprocessable Entity` payloads que intenten inyectar cadenas base64 en columnas de texto o campos JSON.

---

## 5. 🔍 Auditoría Continua y Candado Pre-Deploy
Todo pase a producción debe ejecutar la consulta de verificación de integridad:
```sql
SELECT table_name, column_name 
FROM information_schema.columns 
WHERE table_schema = 'sch_leangsp_prod' 
  AND data_type IN ('text', 'json', 'jsonb', 'character varying');
-- Debe arrojar CERO filas que contengan 'data:image' en datos vivos.
```
Cualquier regresión que introduzca `data:image` en tablas maestras bloquea de inmediato la certificación QA y el despliegue.
