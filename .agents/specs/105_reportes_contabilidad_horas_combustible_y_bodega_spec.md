# 📑 ESPECIFICACIÓN TÉCNICA Y FUNCIONAL CANÓNICA: REPORTES OPERATIVO-CONTABLES EN PERSPECTIVA CONTABILIDAD (HORAS OPERADORES CON REPORT VALIDADO FES, ANEXOS RH LG-STORAGE, COMBUSTIBLE Y BODEGA)

- **ID Especificación:** `SPEC-105`
- **Requerimientos Backlog:** `REQ-1080`, `REQ-1081`, `REQ-1094`, `REQ-1193`, `REQ-1194`
- **Versión:** `v2.0`
- **Ambientes de Despliegue:** `DEV` (`sch_leangsp`) y `PROD` (`sch_leangsp_prod`)
- **Fecha:** 2026-11-24
- **Estado:** APROBADO E IMPLEMENTACIÓN EN CURSO (DEV)

---

## 1. Propósito y Contexto de Negocio

Integrar y robustecer en el módulo **`Perspectiva Contabilidad`** (`PerspectivaContabilidad.vue` y `estadoPagoController.js`) los reportes operativo-contables de costos, insumos y capital humano requeridos por Contabilidad, Gerencia y RRHH:
1. Homologación de columnas, fórmulas y hojas de exportación Excel (`.xlsx`) a las planillas reales de trabajo de Contabilidad y Operaciones (`Horas Operadores.xlsx`, `Combustible Enero 2026.xlsx` y `Salidas bodega enero - marzo 2026.xlsx`).
2. Implementación de **cierre mensual de remuneraciones y horas de personal (`REQ-1081`, `REQ-1194`)** gobernado por las horas reales de trabajo visadas por Control de Gestión con firma FES (PIN de Yiara Mendoza), desacoplado del estado del ITS y blindado contra pisos comerciales no auditados (`horas_facturables`).
3. Formato canónico de exportación de **`Horas Operadores.xlsx` para la revisión en papel de don Omar Ghiselini**, estructurado en hojas individuales por operador, columnas canónicas de auditoría, fórmulas interactivas de recálculo manual y bloque resumen consolidado por equipo.
4. Solución estructural de fondo para el **Generador de Anexos de Contrato de Trabajo por Cambio de Obra (`REQ-1094`, `REQ-1193`)**, adaptado 100% al estándar transversal `leanglobal_file_storage_standard` (`LG-Storage`), con auto-recuperación ante desalineación de secuencias (`23505`), sanitización de tipos de datos (`VARCHAR(10)`), anti-bloqueo de ventanas emergentes (popups) y autocompletado inteligente de tripulación por OT.

---

## 2. Detalle de Reportes Contables y Motores de Cálculo

### 2.1. Reporte 1 (Submenú 2): Horas de Operadores y Riggers (`REQ-1081`, `REQ-1194`)
- **Fuente Primaria:** `tedp_reporte_avance` (`ajustes_analista.liquidacion_personal_dia` validado por el Analista con PIN FES), cruzado con `tpry_proyecto`, `tits_informe_termino`, `tequ_equipo` y catálogo `tpar_tarifa_operador`.
- **Filtro de Fechas (`Desde - Hasta`):** Rango de fechas `YYYY-MM-DD` (con botón rápido `Mes Actual`) que filtra estrictamente por la fecha de ejecución del Report Diario (`tedp_reporte_avance.fecha_reporte`).
- **Filtro `Solo Validados Firma Yiara` (Por Defecto `true`):**
  - Permite a RRHH (Tesalia) y Gerencia liquidar sueldos únicamente sobre jornadas que cuenten con validación formal de Control de Gestión (`validado_analista === true` o `validado_rrhh === true` o presencia de `codigo_validacion_fes`).
  - Al desactivar el filtro, el sistema expone en color de alerta las jornadas pendientes de validación para requerir la firma de Yiara antes del corte mensual.
- **Exclusión de Reportes Anulados y Jornadas Incompletas:**
  - Se excluyen rigurosamente todos los reportes con `COALESCE(estado_reporte, '') = 'ANULADO'`.
  - Se excluyen jornadas abiertas en terreno sin cierre operativo (`estado_jornada = 'JORNADA_EN_CURSO'` y `fecha_termino_servicio IS NULL`).
- **Regla de Cálculo de Horas y Erradicación de Fallback Comercial (`REQ-1194`):**
  - Las horas a liquidar al trabajador (`hrsMaqPagar`) corresponden a:
    1. `liqRep.horas_faena_pagar` (si fue validado y ajustado por el analista).
    2. En su defecto, `rep.horas_operadas` (horas reales de faena).
    3. **Prohibición Constitucional:** Queda terminantemente prohibido utilizar el piso comercial convenido con el cliente (`rep.horas_facturables`, ej. mínimo 8 hrs) para pagarle al operador si éste operó un número inferior de horas reales y el analista no lo acreditó explícitamente.
  - Se calcula y expone el campo `horas_maq_reales` (`Number(rep.horas_operadas || 0)`) de manera independiente a `horas_maq` (`hrsMaqPagar`).
- **Enriquecimiento del Detalle Diario de Jornadas:**
  Cada registro de `detalleJornadasPersonal` expone:
  - `validado_fes`: Booleano que refleja la verificación de Control de Gestión.
  - `codigo_fes`: Hash de firma electrónica (ej. `FES-ANX-XXXX` o `COD-FES-...`).
  - `hora_inicio`: Hora de inicio de faena (`HH:MM`).
  - `hora_termino`: Hora de término de faena (`HH:MM`).
  - `horas_maq_reales`: Horas operadas netas en terreno.
  - `viatico_estimado_clp`: Viático acordado o liquidado por el analista.

### 2.2. Reporte 2 (Submenú 4): Control de Combustible y Rendimientos (`Combustible.xlsx`)
- **Fuente Primaria:** Cruce de ítems `COMBUSTIBLE` en `tits_costo_item`, lecturas de medidores en `tedp_reporte_avance` / `tequ_log_desplazamiento` y maestro `tequ_equipo`.
- **Transparencia de Brecha de Datos:** Alerta visible sobre la captura pendiente de `N° Guía`, `Litros` y `Precio $/L` en formularios de terreno para el cálculo automatizado de rendimientos (`Rendi Km`, `Rendi Hrs`).

### 2.3. Reporte 3 (Submenú 5): Salidas de Bodega y Centros de Costo (`Salidas bodega.xlsx`)
- **Fuente Primaria:** Kardex WMS (`tinv_movimiento`) e imputaciones a órdenes de taller (`tmnt_ot_repuesto`).
- **Estructura:** Matriz de costos por Cuenta Contable provisional y patente/OT.

---

## 3. Formato de Exportación Excel: `Horas Operadores.xlsx` para Revisión en Papel de Don Omar (`REQ-1194`)

Para dar soporte a la auditoría visual impresa en papel que realiza mensualmente don Omar Ghiselini, el botón de exportación genera un archivo `.xlsx` (`Horas_Operadores_Revision_Omar_{rango}.xlsx`) con las siguientes directrices técnicas:

1. **Una Pestaña por Operador:**
   - Cada operador con jornadas en el período seleccionado recibe una pestaña independiente.
   - El nombre de la pestaña se normaliza a un máximo de 31 caracteres (límite del estándar Excel), removiendo caracteres prohibidos (`\ / ? * [ ] :`).
   - Se incluye una pestaña inicial general `Consolidado General` con el resumen de todo el personal.
2. **Encabezado de la Hoja de Operador (Filas 1 a 3):**
   - **Fila 1:** Nombre completo del operador en celda `A1` (en negrita, tamaño destacado).
   - **Fila 2:** Fila en blanco de separación.
   - **Fila 3 (Encabezados Canónicos):**
     `["Orden", "Fecha", "Vehiculo", "Patente", "Valor Hrs Operador", "Nombre Cliente", "Report", "Valor Hora Servicio", "Horas", "Horas Maq", "Total Servicio", "Total Operador", "Factura Nro", "Validado Yiara", "Hrs Dobles / Ajuste", "Obs. Revisión"]`
3. **Filas de Datos (Filas 4 a N):**
   - Orden cronológico ascendente (`fecha` ASC, `orden` ASC).
   - Formato de fechas legible `DD-MM-YYYY`.
   - **Total Operador (Columna L):** Fórmula interactiva Excel `{ t: 'n', f: 'I' + row + '*E' + row, v: totalOperador }` cuando `valor_hora_operador > 0`, permitiendo que cualquier corrección manual de horas en papel/Excel recalcule automáticamente el valor a pagar.
   - **Validado Yiara (Columna N):** `SÍ` / `NO`.
   - **Hrs Dobles / Ajuste (Columna O) y Obs. Revisión (Columna P):** Celdas limpias destinadas a anotaciones manuscritas o ajustes de jornada por parte de Gerencia y RRHH.
4. **Fila de Totales (Fila N+2):**
   - Columna H: `"Totales"`
   - Columnas I, J, K, L: Fórmulas interactivas `=SUM(I4:I{N})`, `=SUM(J4:J{N})`, `=SUM(K4:K{N})`, `=SUM(L4:L{N})`.
5. **Bloque `RESUMEN` por Equipo (Filas N+3 a M):**
   - Fila N+3: Título `RESUMEN` con combinación de celdas (`merges` `A..D`).
   - Fila N+4: Sub-encabezados `["EQUIPO", "HORAS", "VALOR HRS OPERADOR", "TOTAL"]`.
   - Filas N+5 a M: Agrupación de jornadas del trabajador por máquina y tarifa horaria (`[patente + ' ' + vehiculo, sumaHoras, tarifa, sumaTotal]`).
   - Fila M+1: Total final del bloque `["Total", granTotalHoras, null, granTotalPagar]`.
6. **Dimensionamiento Visual:** Anchos de columnas preconfigurados (`ws['!cols']`) para impresión directa en hoja horizontal/vertical sin truncar texto.

---

## 4. Submenú `6. RH`: Generador de Anexos de Contrato de Trabajo por Cambio de Obra (`REQ-1094`, `REQ-1193`)

### 4.1. Marco Legal y Empresas Empleadoras Soportadas
Emisión formal de **Anexos de Contrato de Trabajo por Cambio de Obra** (Artículos 11 y 12 del Código del Trabajo de Chile) en **1 página A4 estricta (`Página 1 de 1`)** para las 4 empresas del holding:
- **Grúas San Pablo (`id_empresa = 9`):** `LUIS OMAR GHISELLINI JARA EIRL` — RUT `52.004.162-1`.
- **Bestmaq (`id_empresa = 7`):** `SOCIEDAD COMERCIALIZADORA BESTMAQ LIMITADA` — RUT `76.209.534-3`.
- **Logística del Sur (`id_empresa = 8`):** `SOCIEDAD DE TRANSPORTES LOGISTICA DEL SUR LIMITADA` — RUT `76.218.576-8`.
- **Royal Rental (`id_empresa = 11`):** `ARRIENDO ROYAL RENTAL LIMITADA` — RUT `78.254.535-3`.

### 4.2. Arquitectura de Almacenamiento Estándar `LG-Storage` (`leanglobal_file_storage_standard`)
- **Directorio Relativo Canónico:** Generado mediante `buildStoragePath('GSP', 'anexos_contrato')`, produciendo la estructura POSIX:
  `GSP/{ambiente}/anexos_contrato/{año}/{mes}` (ej. `GSP/dev/anexos_contrato/2026/11`).
- **Persistencia en Base de Datos (`tfmg_file`):**
  - `path_doc`: Almacena única y exclusivamente la ruta relativa POSIX (`relStorageDir`). Queda estrictamente prohibido persistir rutas absolutas del sistema operativo (`/u05/LeanDocs/...` o `C:\...`).
  - `name_doc_orig`: Nombre descriptivo acotado preventivamente a 240 caracteres (`.slice(0, 240)`) para garantizar compatibilidad con `VARCHAR(255)`.
  - `name_doc_interno`: Nombre unívoco timestamped: `Anexo_Cambio_Obra_{RUT}_{timestamp}.pdf`.
  - `tipo_doc`: `'ANEXO_CONTRATO_RH'`.
  - `mimetype`: `'application/pdf'`.
- **Resolución de Archivos Físicos:** Se realiza dinámicamente mediante `resolveStoragePath(path_doc, name_doc_interno)` con soporte para `STORAGE_ROOT` (`/u05/LeanDocs`) y fallback en desarrollo local (`os.tmpdir()`).
- **Metadatos Desacoplados:** Se genera un archivo complementario `{fullPdfPath}.meta.json` conteniendo el payload íntegro de generación (folio, sociedad, trabajador, cliente, faena, fechas).

```mermaid
flowchart TD
    UI["Frontend (6. RH)\nPerspectivaContabilidad.vue"] -->|"POST /anexos-contrato\nPayload estructurado"| API["Backend Express\nestadoPagoController.js"]
    API -->|"1. Sanitizar RUT y verificar"| USER["tsec_users\n(RUT VARCHAR 10 sin puntos)"]
    API -->|"2. Asegurar Tipo Doc"| TIPO["tsec_tipos_certificado_persona\n(Auto-fix 23505)"]
    API -->|"3. Compilar PDF A4 1-pág"| WK["wkhtmltopdf / xvfb-run\n(Template corporativo)"]
    API -->|"4. Registrar Archivo"| FMG["tfmg_file\n(LG-Storage relStorageDir)"]
    API -->|"5. Vincular a Persona"| CERT["tsec_certificados_persona\n(Biblioteca Documental)"]
    API -->|"6. Guardar Metadatos"| META["{archivo}.meta.json\n(Persistencia física en disco)"]
    API -->|"201 Created + nuevoAnexo"| UI
    UI -->|"Navegar pestaña previamente abierta"| POPUP["Pestaña Visor PDF\n(Sin bloqueo de popup)"]
```

### 4.3. Resiliencia de Secuencias PostgreSQL y Auto-Recuperación (`Error 23505`)
Para mitigar de forma definitiva incidentes de desincronización de secuencias como el observado en el caso Rosen (`23-Nov-2026`), el controlador implementa mecanismos de captura de error `23505` (`unique_violation`) con resincronización determinista en un único reintento:
1. **`asegurarTipoCertificadoAnexoObra`:**
   Si el `INSERT` en `tsec_tipos_certificado_persona` falla por colisión de PK:
   ```sql
   SELECT setval(
     pg_get_serial_sequence('tsec_tipos_certificado_persona', 'id_tipo_certificado_persona'),
     COALESCE((SELECT MAX(id_tipo_certificado_persona) FROM tsec_tipos_certificado_persona), 0) + 1,
     false
   );
   ```
2. **`tfmg_file`:**
   Si `insertarTfmgFile` falla por secuencia `tfmg_file_id_doc_seq`:
   ```sql
   SELECT setval(
     pg_get_serial_sequence('tfmg_file', 'id_doc'),
     COALESCE((SELECT MAX(id_doc) FROM tfmg_file), 0) + 1,
     false
   );
   ```
3. **`tsec_certificados_persona`:**
   Si el `INSERT` de vinculación documental falla por secuencia `tsec_certificados_persona_id_certificado_persona_seq`:
   ```sql
   SELECT setval(
     pg_get_serial_sequence('tsec_certificados_persona', 'id_certificado_persona'),
     COALESCE((SELECT MAX(id_certificado_persona) FROM tsec_certificados_persona), 0) + 1,
     false
   );
   ```

### 4.4. Sanitización e Integridad de Datos (`tsec_users`)
1. **Sanitización de RUT para `VARCHAR(10)`:**
   - La columna física `tsec_users.rut` tiene límite de 10 caracteres. Los RUTs con formato con puntos (`18.476.934-4`, 12 caracteres) provocaban fallos de longitud `22001`.
   - Se procesa `cleanRut` (removiendo todo caracter excepto números y K) y se formatea estrictamente como:
     `cleanRut.length >= 2 ? (cleanRut.slice(0, -1) + '-' + cleanRut.slice(-1)).slice(0, 10) : cleanRut.slice(0, 10)`.
2. **Casteo Seguro de `json_data` (`Error 42846`):**
   - Para prevenir incompatibilidad de tipos entre `json` y `jsonb`, toda actualización en `tsec_users` aplica casteo explícito:
     ```sql
     UPDATE tsec_users 
     SET json_data = (COALESCE(json_data::jsonb, '{}'::jsonb) || jsonb_build_object('cargo', $2::text))::json,
         fecha_actualizacion = NOW()
     WHERE id_user = $1;
     ```

### 4.5. Eliminación Integral (`DELETE /api/estado-pago/anexos-contrato/:id_cert`)
Al solicitar la eliminación de un anexo de contrato:
1. Se consulta el certificado para obtener `id_doc`, `path_doc` y `name_doc_interno`.
2. Se resuelve la ruta física en disco mediante `resolveStoragePath` y se eliminan de forma segura tanto el PDF como el archivo complementario `.meta.json` (sin fallar si el archivo ya no existiera).
3. Se elimina el registro asociado en `tfmg_file`.
4. Se elimina el certificado en `tsec_certificados_persona`.
5. Se retorna el listado actualizado de anexos.

### 4.6. UX Frontend: Anti-Bloqueo de Popups y Autocompletado de Tripulación
1. **Patrón Anti-Popup:**
   - Antes de iniciar la llamada asíncrona (`await api.post('/operaciones/edp/anexos-contrato')`), el navegador abre una ventana sincrónica `const popupWin = window.open('', '_blank');` mostrando un mensaje de espera corporativo.
   - Una vez recibido el código HTTP `201`, la pestaña abierta navega directamente a la URL del visor PDF (`popupWin.location.href = urlPdf`).
   - En caso de error, la pestaña se cierra de forma transparente (`popupWin.close()`).
2. **Píldoras Clicables de Autocompletado:**
   - Al seleccionar una Orden de Trabajo en el formulario `6. RH`, el sistema analiza la tripulación asignada al proyecto (cruzando reportes diarios y recursos asignados en la OT).
   - Se despliegan píldoras de acción rápida `⚡ Personal de esta OT: [Nombre (Rol)]` que rellenan con 1 clic el Nombre, RUT y Cargo del trabajador.

---

## 5. Matriz de Endpoints y Contratos de Servicio

| Método | Endpoint | Descripción | Requerimiento |
|---|---|---|---|
| `GET` | `/api/operaciones/edp/perspectiva-contabilidad` | Retorna los 5 submenús contables con filtrado `desde-hasta`, soporte de horas reales visadas con firma FES, y exclusión de anulados | `REQ-1080`, `REQ-1081`, `REQ-1194` |
| `GET` | `/api/operaciones/edp/anexos-contrato` | Lista los anexos de contrato por cambio de obra emitidos, cruzando metadatos y Biblioteca de Personas | `REQ-1094`, `REQ-1193` |
| `POST` | `/api/operaciones/edp/anexos-contrato` | Genera y compila el PDF de anexo bajo `LG-Storage`, con auto-recuperación de secuencias `23505` y sanitización de RUT | `REQ-1094`, `REQ-1193` |
| `DELETE` | `/api/operaciones/edp/anexos-contrato/:id_cert` | Elimina el certificado, archivo en `tfmg_file` y archivos físicos en disco | `REQ-1094`, `REQ-1193` |

---

## 6. Procedimiento de Verificación y Criterios de Aceptación (QA)

1. **Compilación Backend Libre de Errores:**
   - Validación sintáctica estricta mediante `node -c ejecucion/backend_remoto/src/controllers/estadoPagoController.js` con exit code 0.
2. **Generación Exitosa de Anexo en Caso Testigo Rosen (`OT-76` / `GSP-2611-00030`):**
   - El personal asignado (`ISIS OSSES`, RUT `18.476.934-4` / `18476934-4`) debe autocompletarse mediante píldora rápida.
   - Emisión exitosa de anexo retornando HTTP 201.
   - Verificación de inserción en `tsec_tipos_certificado_persona`, `tfmg_file` (con ruta relativa `GSP/dev/anexos_contrato/2026/11`) y `tsec_certificados_persona`.
   - Verificación de persistencia de `.meta.json` y PDF descargable en visor web sin bloqueo de ventanas emergentes.
3. **Descarga de Planilla Excel de Horas para Revisión de Don Omar:**
   - Apertura de archivo descargado comprobando la existencia de hojas por operador individual.
   - Verificación de fórmulas `=I{row}*E{row}` en la columna `Total Operador`.
   - Verificación del bloque `RESUMEN` inferior con totales coincidentes.
   - Verificación de que horas de jornadas no validadas reflejan `horas_operadas` y nunca `horas_facturables`.
4. **Cero Impacto en Archivos Ajenos:**
   - Verificación de aislamiento estricto de git diff en el repositorio.
