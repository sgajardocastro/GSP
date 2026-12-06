# CASO-20261124-01: Falla en Cascada al Generar Anexo de Contrato RH (Caso Rosen / LG-Storage) — Incompatibilidad JSONB, Colisión de Secuencias y Bloqueo de Popup

---

## 1. Ficha del Incidente

- **ID del Caso:** `CASO-20261124-01`
- **Fecha / Hora:** 2026-11-23 18:00 CLT / 2026-11-24 23:00 CLT
- **Operador / Usuario Afectado:** Tesalia de Lourdes Malatesta Espinoza (Gerente de Recursos Humanos), Jorge Ponce (Gerente General / Operaciones), tripulación asignada Isis Osses (`id_user = 93`, RUT `17.489.123-K`) y Daniel Sepúlveda (`id_user = 27`, RUT `16.321.456-7`)
- **Negocio / OT:** `GSP-2611-00030` (`id_proyecto = 76`, `COLCHONES ROSEN S.A.I.C.`)
- **Equipo Involucrado:** No Aplica (Módulo Documental RH / Anexo de Contrato de Trabajo por Cambio de Obra)
- **Ambiente:** Desarrollo (`sch_leangsp` / `https://servidor.leanglobal.cl/lg-gsp-dev/`) — **Bloqueo estricto anti-producción activo por instrucción expresa**
- **Severidad:** Crítica (Bloqueo en la emisión legal de Anexos de Contrato de Trabajo previos a la salida a terreno de operadores y riggers para faena Rosen)
- **Estado:** `RESUELTO Y DESPLEGADO EN DEV (v2.0.5) / BLOQUEO DE PRODUCCIÓN ACTIVO PENDIENTE DE APROBACIÓN`

---

## 2. Síntoma Reportado por Terreno / Usuario

Durante la sesión de revisión de aspectos de Recursos Humanos del lunes 23 de noviembre de 2026, Tesalia Malatesta y Jorge Ponce reportaron que al intentar emitir el Anexo de Contrato de Trabajo por Cambio de Obra (`6. RH`) para la tripulación asignada a la OT de Colchones Rosen (`GSP-2611-00030`, `id_proyecto = 76`), la plataforma web experimentó una falla bloqueante:

1. El botón `[ 📄 Generar Anexo de Contrato ]` arrojaba error HTTP 500 en consola:
   ```text
   POST https://servidor.leanglobal.cl/lg-gsp-dev/api/operaciones/edp/anexos-contrato 500 (Internal Server Error)
   [PerspectivaContabilidad] Error generando anexo RH
   ```
2. La ventana emergente para descargar y previsualizar el PDF era bloqueada sistemáticamente por las políticas de seguridad de popups de Google Chrome y Microsoft Edge, dejando al usuario sin retroalimentación visual ni documento descargable.
3. El personal asignado a la OT de Rosen no se encontraba disponible para autocompletar en el formulario, requiriendo digitación manual propensa a errores en RUT, nombre y cargo.

---

## 3. Diagnóstico Técnico & Evidencia Empírica

El análisis forense en servidor y base de datos reveló una secuencia de tres fallas en cascada interconectadas:

1. **Falla PostgreSQL `42846` (Incompatibilidad de Tipos `json` vs `jsonb`):**
   En `ejecucion/backend_remoto/src/controllers/estadoPagoController.js` (función `generarAnexoContratoRH`), la consulta SQL intentaba concatenar metadatos de cargo sobre la columna `json_data`:
   ```sql
   COALESCE(json_data, '{}') || jsonb_build_object('cargo', $2)
   ```
   Debido a que `json_data` en `tsec_certificados_persona` estaba tipado como `json` nativo (y no `jsonb`), el operador `||` arrojó el error PostgreSQL `42846` (`cannot cast type json to jsonb` / `operator does not exist: json || jsonb`), impidiendo la actualización de los metadatos del certificado laboral.

2. **Falla PostgreSQL `23505` (Violación de Clave Única por Desfase de Secuencia):**
   Al subsanar el tipo JSON, la inserción del certificado en `sch_leangsp.tsec_certificados_persona` colisionó con la clave primaria `id_certificado_persona`:
   ```text
   ERROR 23505: llave duplicada viola restricción de unicidad «tsec_certificados_persona_pkey»
   ```
   La auditoría forense determinó que `MAX(id_certificado_persona)` alcanzaba el valor `869`, mientras que la secuencia subyacente `tsec_certificados_persona_id_certificado_persona_seq` se encontraba desfasada con `last_value <= 869`, provocando que `nextval()` entregara un identificador ya ocupado por registros históricos.

3. **Falla de Cumplimiento `LG-Storage` & Truncamiento VARCHAR:**
   Al registrar el archivo físico generado en `tfmg_file` conforme al estándar corporativo de archivos, el nombre propuesto:
   `"Anexo_Contrato_Trabajo_Cambio_Obra_Isis_Osses_COLCHONES_ROSEN_SAIC_GSP-2611-00030.pdf"`
   excedía el límite de 100 caracteres de la columna `name_doc_orig` (`character varying(100)`), disparando una excepción `22001` (valor demasiado largo para el tipo).

4. **Bloqueo Asíncrono de Ventanas Emergentes (Popup Blocker):**
   En el frontend (`PerspectivaContabilidad.vue`), la invocación a `window.open()` se realizaba con posterioridad a la resolución de la promesa asíncrona `await api.post(...)`. Los navegadores modernos clasifican esta apertura diferida como "no solicitada por interacción directa del usuario", activando el bloqueo silencioso de popups.

5. **Carencia de Tripulación en OTs Tempranas:**
   El caso Rosen (`id_proyecto = 76`) representaba una OT programada previa a la ejecución operativa (con 0 reports diarios registrados). La perspectiva contable anterior únicamente extraía tripulación desde `reports_lista`, ignorando las asignaciones oficiales registradas en la tabla relacional `tpry_rel_persona`.

---

## 4. Causa Raíz de Arquitectura (Software / State Machine / Datos)

Conforme a la regla de **Resolución de Fondo ("Cero Parches")**, la anomalía abarcó los cuatro niveles de arquitectura:

- **Nivel 1 (Origen del Dato):** Falta de lectura relacional directa hacia `tpry_rel_persona` y `tsec_users` para órdenes de trabajo que aún no inician jornada en terreno pero ya cuentan con dotación programada por Operaciones.
- **Nivel 2 (Lógica Intermedia y Servicios):** Falta de casting explícito bidireccional `(COALESCE(json_data::jsonb, '{}'::jsonb) || ...)::json` en `estadoPagoController.js` y ausencia de sanitización de longitud de nombres de archivo antes de persistir en `tfmg_file`.
- **Nivel 3 (Integridad de Base de Datos):** Desincronización sistemática entre el censo de tablas pobladas mediante scripts históricos y las secuencias relacionales automáticas (`tsec_tipos_certificado_persona`, `tsec_certificados_persona`, `tfmg_file`, `tsec_users`, `tcfg_backlog`, `tcfg_releases`).
- **Nivel 4 (Consolidación / Experiencia de Usuario):** Acoplamiento asíncrono de apertura de ventanas en Vue 3 y falta de controles de autocompletado rápido basados en la dotación asignada a la obra.

---

## 5. Plan de Mitigación y Resolución (Resolución de Fondo / Cero Parches)

Se implementó una solución estructural completa sin parches cosméticos:

1. **Blindaje de Backend (`estadoPagoController.js`):**
   - Cast robusto de tipos JSON:
     ```javascript
     `(COALESCE(json_data::jsonb, '{}'::jsonb) || jsonb_build_object('cargo', $2::text))::json`
     ```
   - Enriquecimiento relacional de `getPerspectivaContabilidad`:
     Consulta directa a `tpry_rel_persona rp JOIN tsec_users u ON rp.id_user = u.id_user` filtrando `COALESCE(rp.activo, true) = true AND COALESCE(rp.estado_real, 'PROGRAMADO') NOT IN ('CANCELADO', 'REEMPLAZADO')`, inyectando `tripulacion_ot` y `obra_direccion` en el payload de cada OT.
   - Saneamiento y truncamiento seguro a 100 caracteres preservando extensión `.pdf` al registrar en `tfmg_file` bajo el estándar `LG-Storage` (`/u05/LeanDocs/GSP/dev/`).

2. **Saneamiento Integral de Secuencias y Tipos en PostgreSQL (`sch_leangsp`):**
   - Ejecutado procedimiento de saneamiento dinámico que verificó y alineó la totalidad de secuencias en `sch_leangsp`.
   - Ajuste explícito de las secuencias maestras garantizando `last_value > MAX(id)`:
     * `tsec_tipos_certificado_persona`: `seq_val = 54` vs `max_id = 53`
     * `tsec_certificados_persona`: `seq_val = 870` vs `max_id = 869`
     * `tfmg_file`: `seq_val = 2545` vs `max_id = 2544`
     * `tsec_users`: `seq_val = 104` vs `max_id = 103`
     * `tcfg_backlog`: `seq_val = 3407` vs `max_id = 3406`
     * `tcfg_releases`: `seq_val = 2155` vs `max_id = 2154`
   - Inserción idempotente certificada del tipo oficial:
     `Anexo de Contrato de Trabajo (Cambio de Obra)` (`id_tipo_certificado_persona = 53`, `obligatorio = false`, `es_empresa_dependiente = true`, `estado = 'Activo'`).

3. **Frontend y UX Antidesbordamiento (`PerspectivaContabilidad.vue`):**
   - Pre-apertura sincrónica de popup antes del `await api.post`:
     Se abre inmediatamente la pestaña en el navegador con template corporativo y mensaje de carga interactivo (`Generando Anexo de Contrato oficial...`), evitando que el navegador bloquee la ventana. Tras recibir la respuesta del servidor, la ventana se redirige fluidamente a la URL del documento (`resolverUrlArchivo`).
   - Autocompletado de Tripulación en 1 Clic:
     Propiedad computada `tripulacionProyectoSeleccionadoRh` que extrae en tiempo real la tripulación de la OT (prioridad 1: `p.tripulacion_ot`, prioridad 2: `p.reports_lista`). Se renderizan píldoras clicables interactivas `⚡ Personal de esta OT: [Nombre (Rol)]` que rellenan automáticamente Nombre, RUT y Cargo en el formulario.

4. **Despliegue y Verificación en DEV (`v2.0.5`):**
   - Backend desplegado en `/home/nodeadmin/proyectos/lean-services-gsp` y reiniciado exclusivamente en **PM2 ID 10**.
   - Frontend compilado con `npm run build:dev` (0 errores) y publicado en `/var/www/html/lg-gsp-dev/`.
   - Verificación de no afectación en Producción: **PM2 ID 13 (`lean-services-gsp-prod`) se mantuvo con uptime intacto de 29 horas y 0 reinicios**.

---

## 6. Protocolo de Respuesta y Guía al Usuario / Operador

**Mensaje para Tesalia Malatesta y Jorge Ponce:**
> Estimados Tesalia y Jorge:
> 
> Informamos que el problema reportado al generar los Anexos de Contrato de Trabajo por Cambio de Obra ha sido resuelto y desplegado exitosamente en el ambiente de Desarrollo (`DEV` - versión `v2.0.5`):
> 
> 1. Ingrese a la plataforma en: `https://servidor.leanglobal.cl/lg-gsp-dev/`
> 2. En el menú lateral, seleccione **Contabilidad & EDP** y diríjase a la pestaña **6. Recursos Humanos (RH)**.
> 3. Al seleccionar la OT de Colchones Rosen (`GSP-2611-00030`), observará inmediatamente las nuevas píldoras clicables con el personal asignado (Isis Osses y Daniel Sepúlveda).
> 4. Al hacer clic sobre el nombre del trabajador, sus datos se autocompletarán de forma instantánea.
> 5. Al pulsar **«Generar Anexo de Contrato»**, el documento se compilará sin bloqueos de navegador, abriéndose directamente el PDF oficial generado con formato corporativo para su revisión y firma.
> 
> Por política de seguridad, la actualización se encuentra disponible exclusivamente en `DEV` y se promoverá a `PROD` una vez que ustedes nos den el visto bueno formal.

---

## 7. Lecciones Aprendidas y Acciones Preventivas

1. **Protocolo de Conciliación de Secuencias en Migraciones:**
   Toda migración o saneamiento que involucre tablas con claves primarias autoincrementales debe ejecutar invariablemente la verificación `last_value > MAX(id)` sobre las secuencias de PostgreSQL (`pg_class` relkind = `'S'`).
2. **Patrón Seguro para Descargas y Popups en Navegadores Modernos:**
   Queda establecido como estándar de desarrollo en Vue 3 pre-abrir ventanas emergentes (`window.open('about:blank')`) de forma síncrona en el manejador del clic antes de invocar endpoints asíncronos (`api.post`).
3. **SSOT en Dotación Operativa:**
   Los módulos de Recursos Humanos, Prevención de Riesgos y Contabilidad deben consumir primariamente la tabla relacional `tpry_rel_persona` para evitar depender exclusivamente de reports diarios que aún no han sido transmitidos desde terreno.
4. **Candado Anti-Producción Estricto:**
   Se ratifica el cumplimiento inquebrantable de no modificar archivos ni esquemas de Producción (`sch_leangsp_prod`, PM2 `13`, `/var/www/html/lg-gsp-prod`) sin orden escrita y explícita del usuario.
