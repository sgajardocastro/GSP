# 📑 ESPECIFICACIÓN TÉCNICA Y FUNCIONAL CANÓNICA: REPORTES OPERATIVO-CONTABLES EN PERSPECTIVA CONTABILIDAD (HORAS OPERADORES CON REPORT VALIDADO FES, ANEXOS RH LG-STORAGE, COMBUSTIBLE, BODEGA Y SÁBANA GENERAL COMPLETA)

- **ID Especificación:** `SPEC-105`
- **Requerimientos Backlog:** `REQ-1080`, `REQ-1081`, `REQ-1094`, `REQ-1193`, `REQ-1194`, `REQ-1205`, `REQ-1210` (P0-2), `REQ-1231`
- **Versión:** `v2.3`
- **Ambientes de Despliegue:** `DEV` (`sch_leangsp`) y `PROD` (`sch_leangsp_prod`)
- **Fecha:** 2026-12-02
- **Estado:** APROBADO E IMPLEMENTACIÓN EN CURSO (DEV)

---

## 1. Propósito y Contexto de Negocio

Integrar y robustecer en el módulo **`Perspectiva Contabilidad`** (`PerspectivaContabilidad.vue` y `estadoPagoController.js`) los reportes operativo-contables de costos, insumos y capital humano requeridos por Contabilidad, Gerencia y RRHH:
1. Homologación de columnas, fórmulas y hojas de exportación Excel (`.xlsx`) a las planillas reales de trabajo de Contabilidad y Operaciones (`Horas Operadores.xlsx`, `Combustible Enero 2026.xlsx` y `Salidas bodega enero - marzo 2026.xlsx`).
2. Implementación de **cierre mensual de remuneraciones y horas de personal (`REQ-1081`, `REQ-1194`)** gobernado por las horas reales de trabajo visadas por Control de Gestión con firma FES (PIN de Yiara Mendoza), desacoplado del estado del ITS y blindado contra pisos comerciales no auditados (`horas_facturables`).
3. Formato canónico de exportación de **`Horas Operadores.xlsx` para la revisión en papel de don Omar Ghiselini**, estructurado en hojas individuales por operador, columnas canónicas de auditoría, fórmulas interactivas de recálculo manual y bloque resumen consolidado por equipo.
4. Solución estructural de fondo para el **Generador de Anexos de Contrato de Trabajo por Cambio de Obra (`REQ-1094`, `REQ-1193`)**, adaptado 100% al estándar transversal `leanglobal_file_storage_standard` (`LG-Storage`), con auto-recuperación ante desalineación de secuencias (`23505`), sanitización de tipos de datos (`VARCHAR(10)`), anti-bloqueo de ventanas emergentes (popups) y autocompletado inteligente de tripulación por OT.
5. **Estandarización y completitud relacional de exportaciones para Contabilidad y RRHH (`REQ-1205`):** Inclusión exhaustiva de la dotación completa de personal (operadores, riggers y chóferes) y flota (grúas y tractocamiones) desde `tpry_rel_persona` y `tpry_rel_equipo`, erradicando la omisión de riggers sin selección de parte diario (`id_user_rigger = NULL`) o de chóferes de logística sin partes de izaje, e integrando la fórmula de viáticos acordada con Operaciones.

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

### 2.4. Sábana General de Servicios y Recursos Operativos Completos (`REQ-1205`)
- **Fuentes Primarias Relacionales:**
  1. `tpry_rel_persona` (Dotación de personal asignada a la OT: Operadores, Riggers, Chóferes Cama Baja/Tracto, Mecánicos).
  2. `tpry_rel_equipo` (Flota de equipos asignada a la OT: Grúas móviles, Camiones pluma, Tractocamiones, Camas bajas, Escoltas).
  3. `tedp_reporte_avance` (Partes diarios de izaje de grúa y horas validadas en PMO).
  4. `tequ_log_desplazamiento` (Bitácora de traslados y viajes de tractocamiones y logística).
- **Regla de Inclusión de Riggers Asignados:**
  - Todo trabajador con rol `Rigger` asignado en `tpry_rel_persona` a una OT con actividad en el rango consultado **DEBE figurar** en la sábana general de servicios y en el detalle de jornadas.
  - Si el operador cerró el parte diario (`tedp_reporte_avance`) sin asociar al rigger (`id_user_rigger IS NULL`), el sistema **NO lo excluye**: extrae la asignación desde `tpry_rel_persona`, vinculándolo al servicio de la máquina principal de la OT en dicha fecha con su rol y tarifa correspondiente.
- **Regla de Inclusión de Chóferes y Equipos de Transporte:**
  - Los chóferes asignados a tractocamiones y transporte de contrapesos (`CHOFER`, `CHOFER CAMA BAJA`, etc.) en `tpry_rel_persona` no llenan reportes diarios de izaje de grúa.
  - El sistema extrae su asignación desde `tpry_rel_persona` y `tpry_rel_equipo`, cruzando con los viajes registrados en `tequ_log_desplazamiento` de la patente asignada.
  - Esto garantiza que tanto la patente del tracto/cama baja como el chófer figuren en la sábana para que Contabilidad y RRHH dispongan de la totalidad de vehículos, patentes y personal antes de cualquier discriminación o filtro.
- **Fórmula Canónica de Horas de Viático (Acuerdo Dirección de Operaciones / Jorge Ponce):**
  $$\text{Horas Viático} = \text{Hora Término Faena} - \text{Hora Llegada a Faena} - \text{Tiempo Colación}$$
  - Se calcula a partir de `hora_termino_servicio` (o `hora_termino_faena`), `hora_llegada_faena` (o `hora_inicio_servicio`) y el tiempo real de colación en horas (`tiempo_colacion_minutos / 60`).
  - Si el reporte validado tiene `tiempo_colacion = 0`, se respeta el `0` (prohibido fallbacks artificiales de 60 min).
  - La exportación incluye dos columnas dedicadas:
    - `Horas Viático`: Cantidad de horas calculadas según la fórmula anterior.
    - `Valor Viático`: Monto monetario resultante del viático validado o tarifa correspondiente.
  - Este cálculo opera sobre reportes validados en PMO, sin supeditarse al cierre del ITS.
- **Gobernanza de Interfaz de Usuario (Exclusión Punto D):**
  - La interfaz de usuario `PerspectivaContabilidad.vue` mantiene sus botones actuales (`Excel Revisión Omar / RRHH`, `Exportar Excel`, `Planilla SERVICIOS`) sin alteraciones.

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
| `GET` | `/api/operaciones/edp/perspectiva-contabilidad` | Retorna los 5 submenús contables con filtrado `desde-hasta`, soporte de horas reales visadas con firma FES, completitud relacional de dotación (riggers y chóferes de transporte multi-tramo desde `tpry_rel_persona` y `tpry_rel_equipo`), fórmula de horas viático y exclusión de anulados | `REQ-1080`, `REQ-1081`, `REQ-1194`, `REQ-1205`, `REQ-1231` |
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
4. **Comprobación de Sábana Completa de Recursos Operativos (`REQ-1205`):**
   - **Caso Testigo 1 (OT 63 / Negocio 21):** José Arriagada (Rigger) debe figurar en la sábana descargada con su rol y OT asociada, aun con `id_user_rigger = NULL` en el parte diario.
   - **Caso Testigo 2 (OT 74 / Negocio 28):** José Arriagada (Rigger) debe figurar en la sábana descargada.
   - **Caso Testigo 3 (OT 97 / Negocio 47):** Luis Mercado (Chófer Cama Baja) y tracto `RWJL.23-K` deben figurar en la sábana descargada.
   - **Caso Testigo 4 (Cuadratura de Viáticos):** Las columnas `Horas Viático` y `Valor Viático` deben coincidir exactamente con $(\text{Término} - \text{Llegada}) - \text{Colación}$ sobre reportes validados.
5. **Cero Impacto en Archivos Ajenos:**
   - Verificación de aislamiento estricto de git diff en el repositorio.

---

## 7. Gobernanza del Motor Único de Valorización en Perspectiva Contabilidad y Cuadratura Cabecera-Detalle EDP (`SPEC-130`)

1. **Fuente Única para `Monto Cotizado / Comprometido`:**
   - Queda terminantemente prohibido reimplementar fórmulas manuales (`valUnit * hrs * dias * cant`) o rescatar subtotales/totales históricos (`l.subtotal`, `crm_v1.totales.neto`) cuando existan líneas de servicio en la OT.
   - Todo cálculo de `Monto Cotizado` en `getPerspectivaContabilidad` (`estadoPagoController.js`), `itsController.js` y `lineaCobroUnico.js` debe delegar obligatoriamente en `calcularSubtotalNodo(linea)` de `motorValorizacionService.js` (`SPEC-130`):
     - `Horas Mes Minimas`: $\text{meses} \times \text{bolsaHoras} \times \text{valorUnitario}$ (jamás multiplicado por `cantidad_dias`).
     - `Horas Diarias Minimas`: $\text{dias} \times \text{horasMinimas} \times \text{valorUnitario}$ (sin duplicar `cantidad` $\times$ `cantidad_dias`).
     - `Cobros Únicos / Traslados / Valor Fijo`: $1 \times \text{valorUnitario}$.
2. **No Truncamiento de Sobretiempo Real sobre Piso Mínimo:**
   - En contratos con líneas por tiempo (`Horas Diarias Minimas`, `Horas Mes Minimas`, `Hora Efectiva`), el `Monto Liquidado` devengado por `conciliarEdpProyectoCanonica` puede superar legítimamente al `Monto Cotizado` cuando las horas reales operadas exceden el piso mínimo o bolsa mensual pactada. El tope al monto comprometido solo aplica en contratos `100% Suma Alzada / Valor Fijo` sin líneas horarias.
3. **Cuadratura Estricta Cabecera vs. Detalle en Estados de Pago (`tedp_estado_pago`):**
   - Cuando un EDP activo posea líneas detalladas reales en `tedp_estado_pago_detalle`, el neto líquido del corte corresponde deterministamente a `GREATEST(0, SUM(monto_subtotal) - COALESCE(monto_descuento_edp_anteriores, 0) - COALESCE(descuento_tesoreria, 0))` (coincidiendo 1:1 con `tedp_estado_pago.monto_neto`), evitando inflar cortes `CIERRE_MENSUAL` donde `SUM(monto_subtotal)` representa la base bruta acumulada antes de deducir avances previos (`EDP-036-02`).

---

## 8. Desglose Multi-EDP / Multi-Factura DTE en Perspectiva Contabilidad e Imputación Exacta de Factura por Report (`REQ-1210` — P0-2 / Ref. `SPEC-038 §9 INV-EDP-19`)

1. **Modelo Visual en Submenú `1. Procesos` (`PerspectivaContabilidad.vue` — Opción A):**
   - Se mantiene **1 fila maestra por OT/Servicio**, incorporando en la Columna 3 chips individuales por cada EDP `DE_COBRO` activo (`estados_pago_lista`, excluyendo `ANULADO` y `EMITIDO_INFORMATIVO`) y un botón desplegable que expande una **sub-fila de Cuenta Corriente Multi-EDP** con el detalle individual de cada corte (`numero_edp`, `tipo_emision`, período, firmas FES, `monto_neto`, `monto_facturado_edp`, `saldo_pendiente_edp`, píldoras de `facturas_dte` de ese EDP y botones directos `[ 📄 PDF EDP ↗ ]`, `[ 🔏 Carátula ]` y `[ 🧾 + Facturar EDP ]`).
2. **Selector Obligatorio de EDP Destino al Cargar Facturas DTE:**
   - En el Modal `DTE`, toda carga de factura muestra el selector de Estado de Pago Destino (`formSoporte.id_edp`), preseleccionado si se invocó desde la sub-fila de un EDP concreto o si solo existe `1` EDP pendiente de facturación, y **obligatorio sin preselección** cuando existen `2` o más EDPs pendientes en el servicio. El saldo sugerido y el umbral de cierre se calculan contra `saldo_pendiente_edp` del corte seleccionado, enviando `id_edp` en `POST /api/operaciones/edp/proyecto/:id_proyecto/soporte-documental`.
3. **Trazabilidad Exacta de `Factura Nro` por Jornada en Submenú `2. Horas Operadores` y `Planilla SERVICIOS` (`estadoPagoController.getPerspectivaContabilidad`):**
   - La consulta `repsRes` selecciona `ra.id_edp`.
   - En servicios con EDPs emitidos (`estados_pago_lista.length > 0`), cada jornada (`detalleJornadasPersonal` y `hojaServicios`) recibe en `factura_nro` / `facturado` **exclusivamente el(los) folio(s) DTE del `id_edp` al cual pertenece ese report (`ra.id_edp`)**.
   - Los reports que aún permanecen libres (`ra.id_edp IS NULL`) o asociados a un EDP sin factura (`BORRADOR` / `EN_CONTABILIDAD`) muestran `factura_nro = ''` y `facturado = 'N'` (`esta = 'V'` o `'P'`), erradicando la contaminación de folios de meses anteriores sobre jornadas nuevas en curso.
4. **Exportación Excel Multi-EDP (`GSP_Contabilidad_Procesos_{fecha}.xlsx`):**
   - Incorpora hoja secundaria **`Detalle_EDPs_y_DTEs`** con `1` fila por cada Estado de Pago emitido y sus facturas DTE asociadas, preservando intacta la hoja principal `Avance_Procesos`.

---

## 9. Motor de Horas de Choferes de Transporte en `getPerspectivaContabilidad` y Excel RRHH (`REQ-1231` — Ref. `SPEC-022 §11`)

1. **Objetivo Estructural:**
   - Garantizar que los Choferes de Transporte asignados a tramos auxiliares/traslados (`IDA_VUELTA`, `SOLO_IDA`, `SOLO_RETORNO`) reciban en `getPerspectivaContabilidad` (`GET /api/operaciones/edp/perspectiva-contabilidad`) y en la exportación Excel RRHH (`Horas_Operadores_Revision_Omar_{rango}.xlsx` / `Planilla SERVICIOS`) la **patente exacta de su camión**, la **fecha real de su tramo de traslado** y las **horas reales o planificadas por Operaciones**, tanto cuando operan con telemetría PWA activa como cuando los viajes se cierran administrativamente sin telemetría de patio.

2. **Los 5 Eslabones E2E Obligatorios (`REQ-1231`):**

   - **Eslabón 1 — Captura en UI (`GestorOportunidades.vue` — Sección 2 & `PerspectivaContabilidad.vue`):**
     - Operaciones/Programación digita explícitamente el campo **`Horas Traslado`** (`horas_plan`), modalidad (`IDA_VUELTA`, `SOLO_IDA`, `SOLO_RETORNO`), fechas del tramo (`fecha_plan_ini`, `fecha_plan_fin`), camión y chofer en Sección 2 de `GestorOportunidades.vue` (ver `SPEC-022 §11`).
     - En `PerspectivaContabilidad.vue`, Contabilidad/RRHH consulta el Submenú `2. Horas Operadores` y ejecuta la descarga `Excel Revisión Omar / RRHH` y `Planilla SERVICIOS` filtrando por rango `desde` – `hasta`.

   - **Eslabón 2 — Contrato API (`GET /api/operaciones/edp/perspectiva-contabilidad`):**
     - El endpoint retorna en `detalleJornadasPersonal` y `hojaServicios` los registros correspondientes a cada tramo de Chofer de Transporte junto a operadores y riggers, exponiendo patente resuelta del camión asignado al tramo, fecha efectiva del tramo, `horas_maq` / `horas_traslado`, tarifa horaria y estado de validación.

   - **Eslabón 3 — Persistencia y Consulta Relacional PostgreSQL (sin prefijos de esquema):**
     - **Inclusión en `equiposTransporte` (`tpry_rel_equipo` + `tequ_equipo` + `tequ_subcategoria`):**
       - Se incluyen explícitamente todos los equipos asignados con `re.seccion_asignacion = 'TRASLADO_AUXILIAR'` y/o subcategorías de transporte/apoyo (`TRACTO`, `CAMION`, `CAMA`, `PLATAFORMA`, `RAMPLA`, `APOYO`).
       - Se excluyen estrictamente registros inactivos: `COALESCE(re.estado_real, 'PROGRAMADO') NOT IN ('CANCELADO', 'REEMPLAZADO')`.
     - **Selección Obligatoria en `tpry_rel_persona` (`rp`):**
       - La consulta relacional sobre `tpry_rel_persona` selecciona obligatoriamente:
         `rp.id_rel_persona`, `rp.id_equipo`, `rp.orden_turno`, `rp.fecha_plan_ini`, `rp.fecha_plan_fin`, `rp.horas_plan`, `rp.json_field`.
       - Todas las consultas SQL operan sin prefijo de esquema (`search_path` activo del ambiente).
     - **Motor de Resolución Jerárquica de Choferes de Transporte (2 Prioridades Deterministas):**
       - **Prioridad 1 — Telemetría PWA Válida (`tequ_log_desplazamiento`):**
         - Aplica cuando existe registro en `tequ_log_desplazamiento` asociado al viaje del chofer/equipo con `fecha_salida_patio IS NOT NULL` y horas reales `> 0`. Se utilizan la patente, fecha y horas reales de desplazamiento registradas por la PWA en terreno.
       - **Prioridad 2 — SSOT Relacional (cuando la PWA está pausada o el viaje fue cerrado administrativamente sin `fecha_salida_patio`):**
         - **Resolución Exacta de Patente del Chofer:** Se resuelve exclusivamente siguiendo la cadena relacional:
           `chof.json_field.id_rel_equipo` $\to$ `tpry_rel_equipo.id_equipo` (o fallback directo `chof.id_equipo`) $\to$ `tequ_equipo.patente`.
           **PROHIBICIÓN ABSOLUTA:** Queda terminantemente prohibido asignar `equiposTransporte[0]` por defecto a todos los choferes de una OT.
         - **Resolución Exacta de Fechas del Traslado:** Se deriva de `[chof.fecha_plan_ini, chof.fecha_plan_fin]` según `modalidad_traslado` (`chof.json_field.modalidad_traslado ?? relEquipo.json_field.modalidad_traslado`):
           - `SOLO_IDA` $\to$ `chof.fecha_plan_ini`
           - `SOLO_RETORNO` $\to$ `chof.fecha_plan_fin`
           - `IDA_VUELTA` $\to$ rango del tramo `[chof.fecha_plan_ini, chof.fecha_plan_fin]`
           - **PROHIBICIÓN ABSOLUTA:** Queda terminantemente prohibido clonar la fecha del report diario (`tedp_reporte_avance.fecha_reporte`) de la grúa principal sobre los tramos de Chofer de Transporte.
         - **Resolución de `horas_traslado`:** Se toma estrictamente desde `chof.horas_plan ?? relEquipo.horas_plan` digitadas por Operaciones (`0` si ambos son `NULL`). **PROHIBICIÓN ABSOLUTA:** Queda prohibido inventar pisos falsos (ej. `8.0`, `horas_facturables`) cuando Operaciones dejó `horas_plan` en `NULL`.

   - **Eslabón 4 — Visualización Interna en Consola Web (`PerspectivaContabilidad.vue`):**
     - En Submenú `2. Horas Operadores`, cada tramo del Chofer de Transporte se visualiza con su patente propia (nunca cruzada con la de otro camión), fecha exacta según su `modalidad_traslado` y `horas_traslado` consistentes con Prioridad 1 o Prioridad 2, respetando el filtro de rango `desde` – `hasta`.

   - **Eslabón 5 — Salida Documental y Exportación Excel RRHH (`Horas_Operadores_Revision_Omar_{rango}.xlsx` y `Planilla SERVICIOS`):**
     - En la pestaña individual de cada Chofer de Transporte dentro de `Horas_Operadores_Revision_Omar_{rango}.xlsx`, en `Consolidado General` y en `Planilla SERVICIOS`, cada tramo genera su fila ordenada cronológicamente con la patente del equipo auxiliar correspondiente, la fecha efectiva del tramo (`SOLO_IDA`, `SOLO_RETORNO`, `IDA_VUELTA`), las `horas_traslado` exactas (`0` si `horas_plan IS NULL` sin telemetría) y el recálculo automático `=I{row}*E{row}` para revisión de Gerencia y liquidación de RRHH.

---

## 10. Trazabilidad de `Folio Físico` (`DEV-07` / `REQ-1236`) y Medidores Chasis vs. Superestructura (`DEV-08` / `REQ-1237`)

1. **Propagación de `folio_fisico` en Contabilidad y RRHH (`estadoPagoController.js` & `PerspectivaContabilidad.vue`):**
   - `getPerspectivaContabilidad` selecciona `ra.folio_fisico`, `ra.horometro_superestructura_ini` y `ra.horometro_superestructura_fin` en `repsRes`.
   - `detalleJornadasPersonal` expone `folio_fisico` (`rep.folio_fisico || null`) y `hojaServicios` expone `folio_fisico`.
   - En la tabla de Submenú `2. Horas Operadores` de `PerspectivaContabilidad.vue`, se muestra el badge `Fís: {d.folio_fisico}` junto al botón del Report `#{{ d.report_nro || d.id_reporte }}`.
   - **Exportaciones Excel:**
     - `Horas_Operadores_Revision_Omar_{rango}.xlsx`: preserva intactas las 16 columnas canónicas `A..P` y la fórmula `=I{row}*E{row}` en columna `L`, agregando al final la columna dedicada **`Q`: `Folio Físico`** (`d.folio_fisico || ''`).
     - `Horas_Operadores_{fecha}.xlsx` (`Hoja1`): incluye columna `Folio Físico`.
     - `SERVICIOS_{fecha}.xlsx` (`SERVICIOS 102026`): incluye columna `folio_fisico`.
2. **Alineación Metrológica en Submenú `4. Combustible` (`estadoPagoController.js`):**
   - `detalleCargasCombustible` utiliza `rep.horometro_inicio/termino` como **Horómetro de Chasis** y toma `rep.horometro_superestructura_ini/fin` como fuente prioritaria para `hrs_g_inicial` / `hrs_g_final` (con fallback a `equipo_horo_grua` cuando el report no registre superestructura).

---

## 10. Filtro Temporal Global `Desde - Hasta` (`DEV-10`), Corte Determinista y Visibilidad de Ejecutivo Comercial en Perspectiva Contabilidad (`REQ-1235` / `REQ-1241`)

### 10.1. Filtro Temporal Abierto, Autoinversión y Sincronización Bidireccional (`DEV-10`)

1. **Eslabón 1 — Captura en UI (`PerspectivaContabilidad.vue`):**
   - La cabecera superior incorpora el control de rango de fechas **`fechaDesdeGlobal` (`fecha_desde`) – `fechaHastaGlobal` (`fecha_hasta`)**, botones rápidos (`Mes Actual`, `Mes Anterior`, `Todo (6M)`) y **botón `X` de limpieza** para vaciar ambos extremos (`fechaDesdeGlobal = ''`, `fechaHastaGlobal = ''`) y consultar el historial completo.
   - **Soporte de Rango Abierto y Autoinversión Determinista:** El usuario puede ingresar solo `fecha_desde` (desde esa fecha en adelante), solo `fecha_hasta` (hasta esa fecha inclusive), ambos extremos, o ninguno. Si `fecha_desde > fecha_hasta`, la UI autoinvierte ambos extremos de forma determinista antes de invocar la API.
   - **Sincronización Bidireccional con `2. Horas Operadores` (`fechaDesdePersonal` / `fechaHastaPersonal`):** Los filtros de fecha dentro de `2. Horas Operadores` se sincronizan bidireccionalmente con el rango global (`fechaDesdeGlobal` / `fechaHastaGlobal`) y disparan recarga real contra el backend al modificarse o limpiarse, evitando recortes locales desalineados respecto a los KPIs y exportaciones.
   - **Recarga Real desde Gráfico Mensual (`onClickGrupoGrafico`):** Al hacer clic sobre una barra mensual en el gráfico comparativo superior, `onClickGrupoGrafico(grupo)` actualiza el rango `[fechaDesdeGlobal, fechaHastaGlobal]` al mes seleccionado y ejecuta una recarga real contra el backend (en lugar de filtrar solo en memoria un rango previo distinto).
   - **Normalización Horaria `'America/Santiago'` en Frontend:** Todas las fechas de `procesos` y `cotizaciones` formateadas/evaluadas en JS en `PerspectivaContabilidad.vue` se normalizan explícitamente a la zona horaria `'America/Santiago'` (ej. `Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santiago' })`), prohibiendo conversiones UTC directas (`toISOString().slice(0, 10)`) que desplazan fechas nocturnas al día siguiente.

2. **Eslabón 2 — Contrato API (`GET /api/operaciones/edp/perspectiva-contabilidad`):**
   - El frontend envía `fecha_desde` (solo si tiene valor), `fecha_hasta` (solo si tiene valor) e `id_empresa` (cuando `navStore.activeEmpresa > 0`).
   - El backend valida estrictamente ambos parámetros contra `YYYY-MM-DD`, soporta rango abierto (solo `fechaDesde`, solo `fechaHasta`, ambos o ninguno), aplica autoinversión determinista en servidor si `fechaDesde > fechaHasta`, y retorna `data.kpis`, `data.procesos`, `data.cotizaciones`, `data.horas_personal`, `data.ventas_equipos`, `data.combustible_flota` y `data.salidas_bodega` acotados de manera simétrica.

3. **Eslabón 3 — Persistencia y Consultas PostgreSQL (`estadoPagoController.js`, sin esquema hardcodeado):**
   - Todas las consultas SQL operan sin prefijo de esquema (resuelto por `search_path`).
   - **Uso Consistente de `fechaDesde` / `fechaHasta` Validados:** Todo el controlador `getPerspectivaContabilidad` (incluyendo `repsRes`, `edpsBdRes`, `dtesBdRes`, `salidasKardexRes`, `salidasOtRepRes`, filtrado en memoria de `reports`, desplazamientos `tequ_log_desplazamiento`, tramos de choferes, `cotizaciones` y `jornadasPorItsMap`) utiliza exclusivamente las variables validadas y eventualmente autoinvertidas `fechaDesde` / `fechaHasta` (nunca `req.query.fecha_desde` / `fecha_hasta` sin normalizar).
   - Las comparaciones sobre columnas timestamp aplican `AT TIME ZONE 'America/Santiago'` y aceptan límites abiertos (`(fechaDesde ? f >= fechaDesde : true) && (fechaHasta ? f <= fechaHasta : true)`).
   - En el motor por proyecto (`for (const p of proyRes.rows)`), solo ingresan proyectos cuyo hito comercial (`fecha_ref`) esté en rango **o** que presenten actividad operativa/financiera real dentro del rango (`reports`, `ITS`, `EDP`, `DTE` o traslados/logística del período).
   - **Blindaje Anti-Arrastre de `tits_jornada_detalle` (`REQ-1241` / `H-03`):** Cuando existe al menos un límite temporal activo (`fechaDesde || fechaHasta`), `jornadasPorItsMap` filtra `j.fecha::date` contra los límites activos (`fechaDesde` / `fechaHasta`) e impide que proyectos que solo facturan/emiten EDP en el período reciban `itsRow` o `itsJornadas` de meses previos (`totalReports === 0 && !itsEnPeriodo` => `itsRow: null, itsJornadas: []`).

4. **Eslabón 4 — Visualización Interna en Consola Web (`PerspectivaContabilidad.vue`):**
   - Las **5 Tarjetas KPI** (`Comprometido`, `Devengado`, `Cerrado en ITS`, `Emitido en EDP`, `Facturado DTE`), el gráfico comparativo y los Submenús `1. Procesos`, `2. Horas Operadores`, `3. Ventas por Grúa`, `4. Combustible` y `5. Salidas de Bodega` muestran cifras 100% coherentes para cualquier rango abierto, cerrado o histórico completo.

5. **Eslabón 5 — Salidas Excel (`.xlsx`):**
   - Todas las exportaciones (`GSP_Contabilidad_Procesos_*.xlsx`, `Horas_Operadores_Revision_Omar_*.xlsx`, `Planilla SERVICIOS`, `Ventas_Equipos_*.xlsx`, `Combustible_*.xlsx`, `Salidas_Bodega_*.xlsx`) reflejan exactamente el rango efectivo validado (`fechaDesde` / `fechaHasta`, incluyendo rangos abiertos `desde_*`, `hasta_*` o `historico`) sin desfases de zona horaria.

---

### 10.2. Visibilidad, Búsqueda y Filtro por Ejecutivo Comercial (`p.vendedor_nombre`)

1. **Eslabón 1 — Captura y Filtros en UI (`PerspectivaContabilidad.vue`):**
   - **Buscador Omnibox:** Incluye `p.vendedor_nombre` dentro de los campos evaluados en la búsqueda de texto libre.
   - **Filtro Selector por Ejecutivo Comercial:** Selector desplegable opcional en la barra de filtros con valor por defecto **`TODOS`** y opciones derivadas dinámicamente de los ejecutivos presentes en `procesos` / `horas_personal` / `cotizaciones`.
2. **Eslabón 2 & 3 — Contrato API y Resolución SQL (`estadoPagoController.js`):**
   - `getPerspectivaContabilidad` resuelve y expone `vendedor_nombre` por proyecto (`crm_v1.vendedor_nombre || jf.vendedor_nombre || creador_nombre`) en `data.procesos`, `data.cotizaciones` y en cada registro de detalle de `data.horas_personal` (sin prefijos de esquema SQL).
3. **Eslabón 4 — Visualización Interna en Consola Web (`PerspectivaContabilidad.vue`):**
   - **Tabla `1. Procesos` (Columna 1):** Despliega visiblemente el nombre del **Ejecutivo Comercial** (`p.vendedor_nombre`) junto a la identificación del proceso/cliente.
   - **Tabla `2. Horas Operadores`:** Muestra el **Ejecutivo Comercial** (`d.vendedor_nombre`) en el detalle de cada jornada/tramo para trazabilidad rápida entre operación y gestión comercial (ej. seguimiento de OC pendiente).
4. **Eslabón 5 — Salida Excel (`.xlsx`):**
   - `GSP_Contabilidad_Procesos_*.xlsx` incluye la columna **`Ejecutivo Comercial`** (`p.vendedor_nombre || 'Sin Asignar'`) respetando el filtro de ejecutivo y rango temporal activo.

---

## 11. Remediación SSOT de Modalidades No Horarias, Eliminación de División `/ 9` en `Valor Hora Servicio` y Ratificación de Horas RRHH (`REQ-1258` — Solo DEV)

1. **Principio de Separación Estricta: Referencia Comercial vs. Liquidación Salarial RRHH:**
   - **Sueldos y Viáticos de Operadores, Riggers y Choferes (`horas_maq` / `hrsMaqPagar`):** Permanecen **100% intactos** leyendo exclusivamente `liqRep.horas_faena_pagar ?? rep.horas_operadas` (y `horas_traslado` para choferes de transporte según `REQ-1231`), con absoluta independencia de si la OT comercial cobra por `VALOR_FIJO`, `VALOR_FIJO_DIARIO`, `VALOR_FIJO_MENSUAL`, `HORA_EFECTIVA` (incluido override `A FACTURAR = 0`), `HRS_DIA_MIN` o `HRS_MES_MIN`.
   - **Prohibición Absoluta de División Arbitraria `/ 9` y Fallbacks `||`:** Queda terminantemente prohibido dividir el valor unitario por `9` (`valUnit / 9`) para calcular `Valor Hora Servicio` en `estadoPagoController.getPerspectivaContabilidad`, así como usar expresiones `||` que sobreescriban valores legítimos de `0` en horas facturables o colación.

2. **Matriz de Referencia Comercial por `unidadCanon` (`normalizarUnidadCanon` — `SPEC-016 §36.1`):**
   - **`HORA_EFECTIVA` / `HRS_DIA_MIN`:** `total_servicio_dia = horas_facturables * valUnit` (preservando `horas_facturables = 0` mediante `??`); `valor_hora_servicio = valUnit`.
   - **`HRS_MES_MIN` (Bolsa Mensual):** Valorización y devengado alineados con `motorValorizacionService` (`SPEC-130`), sin multiplicar por `9` ni por `cantidad_dias`.
   - **`VALOR_FIJO_DIARIO`:** El valor comercial referencial del día asistido es exactamente `valUnit` (`1` vez por fecha/equipo, nunca `valUnit / 9` y nunca multiplicado por `horas_operadas`); `horas_facturables` permanece en `0` mientras `horas_operadas` conserva las horas reales de faena para RRHH.
   - **`VALOR_FIJO` / `VALOR_FIJO_MENSUAL`:** Se prorratea referencialmente el monto contratado del servicio/mes entre los días asistidos (`valUnit * cantidad / diasAsistidos`), prohibiéndose multiplicar el canon mensual por las horas diarias operadas o dividir por `9`.
   - **`TRASLADO_IDA` / `TRASLADO_VUELTA` / `TRASLADO_IDA_VUELTA` (`SOLO_TRASLADO`):** Línea única se valora al $100\%$ de `cantidad * valUnit` (prohibido dividir `/ 2`).

3. **Los 5 Eslabones E2E (`REQ-1258` — Perspectiva Contabilidad y RRHH):**
   - **Eslabón 1 — Captura y Filtros en UI (`PerspectivaContabilidad.vue`):** Opera sobre el rango temporal validado (`fechaDesdeGlobal` – `fechaHastaGlobal`), filtro `Solo Validados Firma Yiara` y selector de ejecutivo sin alterar los botones oficiales (`Excel Revisión Omar / RRHH`, `Planilla SERVICIOS`, `Exportar Excel`).
   - **Eslabón 2 — Contrato API (`GET /api/operaciones/edp/perspectiva-contabilidad` en `estadoPagoController.js`):** Invoca `normalizarUnidadCanon` y el motor SSOT para exponer `detalleJornadasPersonal`, `hojaServicios` y `procesos` sin `valUnit / 9` y sin fallbacks `||` sobre `0`, manteniendo `horas_maq = liqRep.horas_faena_pagar ?? rep.horas_operadas` y `horas_maq_reales = rep.horas_operadas`.
   - **Eslabón 3 — Persistencia Relacional PostgreSQL (`tedp_reporte_avance`, `tpry_proyecto`, `tpry_rel_persona`, `tpry_rel_equipo`, sin prefijos de esquema):** Consulta `unidad_cobro`, `horas_operadas`, `horas_facturables`, `horas_minimas` y `ajustes_analista.liquidacion_personal_dia` bajo el `search_path` activo del ambiente (`sch_leangsp` en `DEV`).
   - **Eslabón 4 — Visualización Interna en Consola Web (`PerspectivaContabilidad.vue`):** En Submenú `1. Procesos` (`Devengado`) y Submenú `2. Horas Operadores`, las jornadas bajo `VALOR_FIJO_DIARIO`, `VALOR_FIJO_MENSUAL`, `VALOR_FIJO` o `HORA_EFECTIVA` muestran sus horas reales trabajadas intactas (`horas_maq`) y la referencia comercial sin distorsión `/ 9`.
   - **Eslabón 5 — Salidas Excel (`.xlsx`) (`Horas_Operadores_Revision_Omar_{rango}.xlsx` y `Planilla SERVICIOS`):** En la planilla de Don Omar, las columnas `Valor Hora Servicio` (`H`) y `Total Servicio` (`K`) reflejan la referencia comercial correcta según `unidadCanon` (eliminando `/ 9`), mientras `Horas` (`I`), `Horas Maq` (`J`) y la fórmula interactiva `Total Operador` (`L`: `=I{row}*E{row}`) liquidan exactamente `horas_faena_pagar ?? horas_operadas` para Operadores, Riggers y Choferes.

---

## 12. Unificación SSOT de Tarifas Operador bajo Principio Comercial Mandante y Visibilidad de Relevos en Contabilidad / RRHH (21-Dic-2026)

1. **Principio Comercial Mandante (Inviolable en Cobro Cliente y Pago Operador):**
   - **Lo que manda es lo que se vende en la cotización vigente (`crm_v1.lineas_operativas_vigentes` / `lineas_servicio`), NO lo que se asigna en Operaciones.**
   - En Contabilidad, ITS Costos y RRHH, **al operador se le paga la tarifa comprometida comercialmente** (`tarifasOperadorService.resolverTarifaPorCotizacion` alimentada desde `tpar_tarifa_operador` sobre la línea comercial `uid_linea_comercial` correspondiente), incluso cuando Operaciones haya despachado o relevado con una máquina de distinto tonelaje (ej. venta `GRUA 50 TON` con relevo de `GRUA 70 TON` → ambos operadores reciben tarifa sugerida de `50 TON` = `$5.000/hr`, salvo override manual explícito y auditado con PIN FES por Control de Gestión en Sección 3 del Report Diario).
   - **Erradicación de Motores Paralelos:** Queda terminantemente prohibido mantener tablas o escalas hardcodeadas locales como `resolverValorHoraOperadorDesdeLineas` en `estadoPagoController.js`. Todo el ecosistema (`reportDiarioController.js`, `itsController.js`, `estadoPagoController.js`) consume exclusivamente `tarifasOperadorService.js` y la tabla paramétrica `tpar_tarifa_operador` (`id_tarifa_operador`, `categoria_equipo`, `toneladas`, `valor_hora`).

2. **Los 5 Eslabones E2E Obligatorios:**
   - **Eslabón 1 — Captura y Filtros en UI (`PerspectivaContabilidad.vue`):**
     - Conserva intactos los filtros globales (`fechaDesdeGlobal`, `fechaHastaGlobal`, `Solo Validados Firma Yiara`, `Ejecutivo Comercial`) y los botones oficiales (`Excel Revisión Omar / RRHH`, `Planilla SERVICIOS`, `Exportar Excel`).
   - **Eslabón 2 — Contrato API (`GET /api/operaciones/edp/perspectiva-contabilidad` en `estadoPagoController.js` e `itsController.js`):**
     - `estadoPagoController.js` reemplaza `resolverValorHoraOperadorDesdeLineas` por `obtenerTarifasDesdeBD(db)` + `resolverTarifaPorCotizacion` (resuelto por la línea comercial asociada al `uid_linea_comercial` del equipo del report).
     - `eqRelAllRes` en `estadoPagoController.js` y `eqAsigRes` / `viajesRows` en `itsController.js` no descartan equipos con `estado_real = 'REEMPLAZADO'` que tengan relevo (`es_relevo_maquina = true` / `id_rel_equipo_origen`) o reports activos, asegurando que tanto el equipo saliente como el entrante aparezcan con su patente, operador y tramo en ITS Costos, `detalleJornadasPersonal` y `hojaServicios`.
     - En relevos intradía sobre una misma línea comercial, `total_servicio_dia` de referencia en `PerspectivaContabilidad` evita duplicar el piso mínimo diario en `Total Servicio` al consolidar ambos tramos del mismo día y `uid_linea_comercial`.
   - **Eslabón 3 — Persistencia Relacional PostgreSQL (`tpar_tarifa_operador`, `tedp_reporte_avance`, `tpry_rel_equipo`, `tpry_rel_persona`, `tits_costo_item`, sin prefijos de esquema):**
     - Consulta `tpar_tarifa_operador` usando sus columnas reales (`id_tarifa_operador`, `categoria_equipo`, `toneladas`, `valor_hora`, `activo = TRUE`).
     - `repsRes` expone `COALESCE(e.capacidad_maxima, 0) AS equipo_capacidad_ton` y `folio_report` desambiguado (`-T1`/`-T2`) cuando existan múltiples reports activos en la misma fecha.
     - En `tits_costo_item` (pestaña `Hora Operador`), se genera una fila independiente por cada operador/report del día (con su `id_equipo`, `patente`, `id_personal`, horas reales y `precio_unitario` = tarifa comprometida comercialmente o valor validado con PIN FES).
   - **Eslabón 4 — Visualización Interna Consola Web (`PerspectivaContabilidad.vue`):**
     - En Submenú `2. Horas Operadores`, ambos operadores del relevo aparecen listados con sus respectivas patentes (`VCTR.81-9` / `TLXF.37-9`), folios (`REP-...-D1-T1` / `REP-...-D1-T2`), horas reales trabajadas por cada uno y `Valor Hrs Operador` alineado a la tarifa comprometida comercialmente (`$5.000/hr` en `GSP-2612-00177`).
   - **Eslabón 5 — Salidas Excel (`.xlsx`) (`Horas_Operadores_Revision_Omar_{rango}.xlsx` y `SERVICIOS_*.xlsx`):**
     - Cada operador del relevo recibe su pestaña individual en `Horas_Operadores_Revision_Omar_{rango}.xlsx` con su patente real, folio `-T1`/`-T2`, horas reales, `Valor Hrs Operador` comprometido comercialmente (`$5.000/hr`), fórmula `=I{row}*E{row}` en columna `L` y bloque `RESUMEN` por `${patente} ${vehiculo}||${valorHoraOp}` totalmente cuadrado.

---

## 13. Integridad Inter-Período EDP ↔ Factura DTE y Desambiguación Visual de Desviación Comercial en Perspectiva Contabilidad (`SUP-20261223-01` — 23-Dic-2026)

### 13.1. Diagnóstico de Causa Raíz (Caso Testigo `GSP-2611-00061` — OLEOTOP S.A.)

1. **Divergencia Inter-Período entre `edpsBdRes` y `dtesBdRes` (`estadoPagoController.js`):**
   - Cuando un servicio devenga y emite su Estado de Pago en un mes `M` (ej. `EDP-118-01` en noviembre por `$2.947.500`, frente a una cotización original de `$4.895.000`) y su Factura DTE se emite en el mes `M+1` (ej. `DTE #14786` en diciembre por `$2.947.500`):
     - Al filtrar por **Diciembre** (`fecha_desde=2026-12-01`, `fecha_hasta=2026-12-31`), `dtesBdRes` incluía el `DTE #14786`, haciendo entrar al proyecto a la tabla, pero `edpsBdRes` excluía `EDP-118-01` porque su `COALESCE(fecha_corte_fin, fecha_emision)` era de noviembre.
     - Con `edpsProyectoLista = []` y `montoDevengadoReports = 0`, el motor en `estadoPagoController.js` (`L7006–L7077`) caía al fallback `montoComprometido` (`$4.895.000`) y calculaba `saldoPendienteFacturar = $4.895.000 - $2.947.500 = $1.947.500`, dejando `todosEdpsAprobadosConta = false` y renderizando erróneamente `Sin EDP emitido` y los botones `Cargar Factura Laudus ($1.947.500)` + `Aprobar / Devolver EDP (FES)` en un negocio ya `100% Facturado`.
     - Simétricamente, al filtrar por **Noviembre**, `edpsBdRes` traía `EDP-118-01`, pero `dtesBdRes` excluía el `DTE #14786` de diciembre y `L6914–L6922` recalculaba `montoFacturadoEdp` desde `dtesPorEdp` (`0`), ignorando el `SUM(d2.monto_neto)` real de la subconsulta SQL.
2. **Ambigüedad Visual en Columna 4 (`PerspectivaContabilidad.vue`):**
   - Debajo de `100% Facturado ($2.947.500)`, la línea de variación comercial (`p.variacion_edp_vs_cotizado`) imprimía únicamente `$-1.947.500 (-39.8%)` en color ámbar sin rótulo descriptivo (solo mostraba la palabra `Desviación` cuando el valor era `$0`), provocando que usuarios de Contabilidad interpretaran la desviación frente a cotización como un saldo pendiente por facturar.

### 13.2. Invariantes de Negocio y Arquitectura (Cero Parches)

1. **Invariante 1 — Verdad Contable Inmutable de la Fila (Cuenta Corriente EDP ↔ DTE):**
   - Toda fila presente en Submenú `1. Procesos` debe conocer la totalidad de la relación `EDP ↔ DTE` de sus documentos involucrados, con independencia del mes seleccionado en el filtro:
     - Si entra un `DTE` emitido en el rango `[fechaDesde, fechaHasta]`, su `EDP` padre en `tedp_estado_pago` **DEBE** cargarse en `edpsBdRes`.
     - Si entra un `EDP` cuyo corte/emisión pertenece al rango `[fechaDesde, fechaHasta]`, todos sus `DTE` hijos en `tedp_factura_dte` **DEBEN** cargarse en `dtesBdRes`.
     - El cálculo de `montoFacturadoEdp` y `saldoPendienteEdp` por cada EDP debe respetar siempre el acumulado real de `tedp_factura_dte` (`Math.max(sumaDtesEdp, Number(e.monto_facturado_edp || 0))`), garantizando que un EDP 100% facturado jamás muestre saldo pendiente ficticio ni habilite `Cargar Factura Laudus`.
2. **Invariante 2 — Atribución Temporal Estricta en Tarjetas KPI del Período (Cero Doble Conteo):**
   - La hidratación cruzada `EDP ↔ DTE` sirve para la integridad de la fila y su estado contable, pero **NO debe inflar los KPIs de un mes ajeno**:
     - `edp_en_periodo` (`boolean`): `true` únicamente cuando `COALESCE(e.fecha_corte_fin, e.fecha_emision)` cae dentro de `[fechaDesde, fechaHasta]` (o cuando no hay filtro de fecha). Solo los EDPs con `edp_en_periodo = true` suman en el KPI **4. Emitido en EDP** (`monto_edp_periodo`).
     - `dte_en_periodo` (`boolean`): `true` únicamente cuando `d.fecha_emision` cae dentro de `[fechaDesde, fechaHasta]` (o cuando no hay filtro de fecha). Solo los DTEs con `dte_en_periodo = true` suman en el KPI **5. Facturado DTE** (`monto_facturado_periodo`, `facturas_periodo_count`).
     - **Condición de Pertenencia `enPeriodo` del Proyecto:** Un proyecto ingresa al listado filtrado solo si tiene al menos un hito propio dentro de `[fechaDesde, fechaHasta]` (`esDelPeriodoComercial || repsProyecto.length > 0 || itsEnPeriodo || tieneEdpEnPeriodo || tieneDteEnPeriodo || tieneViajesEnPeriodo`), evitando que la carga cruzada arrastre proyectos a meses sin actividad.
3. **Invariante 3 — Rótulo Explícito de Desviación Comercial:**
   - La variación `montoBaseComparacion - montoComprometido` debe rotularse siempre de forma explícita como `Desv. vs Cotiz.: ...` tanto cuando es `0` como cuando es positiva o negativa, con tooltip explicativo.

### 13.3. Los 5 Eslabones E2E Obligatorios

1. **Eslabón 1 — Captura y Filtros en UI (`PerspectivaContabilidad.vue`):**
   - Opera de forma transparente sobre los selectores existentes (`mesFiltroActivo`, `fechaDesdeGlobal`, `fechaHastaGlobal`, `ALL_6M`, presets mensuales y buscador), sin requerir pasos adicionales del usuario. Permisos RBAC vigentes de Contabilidad, Control de Gestión, Operaciones y Gerencia.
2. **Eslabón 2 — Contrato API (`GET /api/operaciones/edp/perspectiva-contabilidad` en `estadoPagoController.js`):**
   - Cada elemento de `data.procesos[]` mantiene todos sus campos actuales y añade los campos tipados de atribución temporal:
     - `edp_en_periodo` (`boolean`): indica si el proyecto tiene al menos un EDP propio del rango filtrado.
     - `monto_edp_periodo` (`number`, entero CLP): suma de `monto_neto` únicamente de los EDPs con `edp_en_periodo === true`.
     - `dte_en_periodo` (`boolean`): indica si el proyecto tiene al menos un DTE emitido dentro del rango filtrado.
     - `monto_facturado_periodo` (`number`, entero CLP): suma de `monto_neto` únicamente de los DTEs con `dte_en_periodo === true`.
     - `facturas_periodo_count` (`number`, entero): cantidad de DTEs con `dte_en_periodo === true`.
   - Cada elemento de `p.estados_pago_lista[]` incluye `edp_en_periodo` (`boolean`) y `total_dtes_edp` (`number`).
   - Cada elemento de `p.facturas_dte[]` incluye `dte_en_periodo` (`boolean`).
3. **Eslabón 3 — Persistencia y Consultas Relacionales PostgreSQL (`tedp_estado_pago`, `tedp_factura_dte`, sin esquema hardcodeado):**
   - Consultas ejecutadas sin prefijo de esquema (resueltas vía `search_path` en `sch_leangsp` / `sch_leangsp_prod`), vinculando relacionalmente `tedp_factura_dte.id_edp = tedp_estado_pago.id_edp`. No requiere migración DDL.
4. **Eslabón 4 — Visualización Interna en Consola Web (`PerspectivaContabilidad.vue`):**
   - En cualquier filtro mensual (ej. Noviembre, Diciembre o Todos los Periodos), `GSP-2611-00061` muestra consistentemente: chip `EDP-118-01` (`1°Ctl ✓`, `2°Conta ✓`, `1 DTE`), estado **`100% Facturado`** (`$2.947.500`), subtítulo explícito **`Desv. vs Cotiz.: -$1.947.500 (-39.8%)`** y botón **`Ver Factura DTE #14786 ↗`**, mientras `kpisCalculados` atribuye el EDP a noviembre y la factura DTE a diciembre sin duplicar montos.
5. **Eslabón 5 — Salida Documental / Exportación Oficial Excel (`GSP_Contabilidad_Procesos_*.xlsx`):**
   - La hoja `Avance_Procesos` exporta `'Saldo por Facturar ($)': 0` junto a la nueva columna explícita `'Desviación vs Cotizado ($)': p.variacion_edp_vs_cotizado || 0`, y la hoja `Detalle_EDPs_y_DTEs` incluye el desglose completo de `EDP-118-01` con `Facturado EDP ($): 2947500` y `Saldo Pendiente EDP ($): 0`.

---

### 13.4. Guía Quirúrgica de Implementación Paso a Paso (Para Ejecución Determinista)

#### Alcance Exacto de Archivos Autorizados (2 archivos de código)
1. `ejecucion/backend_remoto/src/controllers/estadoPagoController.js`
2. `ejecucion/frontend/src/components/Operaciones/PerspectivaContabilidad.vue`

---

#### Cambio 1: `ejecucion/backend_remoto/src/controllers/estadoPagoController.js` — Consultas `edpsBdRes` y `dtesBdRes` (Líneas `6503–6582`)

* **Reemplazar en `edpsBdRes` (`L6503–L6530`):**
  * Agregar en el `SELECT`:
    ```sql
    COALESCE((SELECT SUM(d2.monto_neto) FROM tedp_factura_dte d2 WHERE d2.id_edp = e.id_edp), 0) AS monto_facturado_edp,
    GREATEST(0, COALESCE(e.monto_neto, 0) - COALESCE((SELECT SUM(d3.monto_neto) FROM tedp_factura_dte d3 WHERE d3.id_edp = e.id_edp), 0)) AS saldo_pendiente_edp,
    (SELECT COUNT(*)::int FROM tedp_factura_dte d4 WHERE d4.id_edp = e.id_edp) AS total_dtes_edp,
    (
      ($1::date IS NULL OR (COALESCE(e.fecha_corte_fin, e.fecha_emision) AT TIME ZONE 'America/Santiago')::date >= $1::date)
      AND ($2::date IS NULL OR (COALESCE(e.fecha_corte_fin, e.fecha_emision) AT TIME ZONE 'America/Santiago')::date <= $2::date)
    ) AS edp_en_periodo,
    COUNT(r.id_reporte_avance) AS total_reportes_agrupados
    ```
  * Reemplazar la condición temporal del `WHERE` (`L6513–L6514`) por:
    ```sql
    AND (
      (
        ($1::date IS NULL OR (COALESCE(e.fecha_corte_fin, e.fecha_emision) AT TIME ZONE 'America/Santiago')::date >= $1::date)
        AND ($2::date IS NULL OR (COALESCE(e.fecha_corte_fin, e.fecha_emision) AT TIME ZONE 'America/Santiago')::date <= $2::date)
      )
      OR EXISTS (
        SELECT 1 FROM tedp_factura_dte df
        WHERE df.id_edp = e.id_edp
          AND df.fecha_emision IS NOT NULL
          AND ($1::date IS NULL OR df.fecha_emision::date >= $1::date)
          AND ($2::date IS NULL OR df.fecha_emision::date <= $2::date)
      )
    )
    ```
  * En la construcción de `edpNorm` (`L6521–L6525`), incluir:
    ```js
    const edpNorm = {
      ...edp,
      monto_facturado_edp: Math.round(Number(edp.monto_facturado_edp || 0)),
      saldo_pendiente_edp: Math.round(Number(edp.saldo_pendiente_edp || 0)),
      total_dtes_edp: Number(edp.total_dtes_edp || 0),
      edp_en_periodo: edp.edp_en_periodo !== false
    };
    ```

* **Reemplazar en `dtesBdRes` (`L6532–L6571`):**
  * Agregar en el `SELECT`:
    ```sql
    SELECT d.*, e.numero_edp,
           NULLIF(TRIM(COALESCE(u_reg.name_frst, '') || ' ' || COALESCE(u_reg.apellido_pat, '')), '') AS u_reg_nombre,
           u_reg.email AS u_reg_email,
           (
             ($1::date IS NULL AND $2::date IS NULL) OR (
               d.fecha_emision IS NOT NULL
               AND ($1::date IS NULL OR d.fecha_emision::date >= $1::date)
               AND ($2::date IS NULL OR d.fecha_emision::date <= $2::date)
             )
           ) AS dte_en_periodo
    ```
  * Reemplazar la condición temporal del `WHERE` (`L6541–L6545`) por:
    ```sql
    AND (
      (($1::date IS NULL AND $2::date IS NULL) OR (
        d.fecha_emision IS NOT NULL
        AND ($1::date IS NULL OR d.fecha_emision::date >= $1::date)
        AND ($2::date IS NULL OR d.fecha_emision::date <= $2::date)
      ))
      OR (
        ($1::date IS NULL OR (COALESCE(e.fecha_corte_fin, e.fecha_emision) AT TIME ZONE 'America/Santiago')::date >= $1::date)
        AND ($2::date IS NULL OR (COALESCE(e.fecha_corte_fin, e.fecha_emision) AT TIME ZONE 'America/Santiago')::date <= $2::date)
      )
    )
    ```
  * En `dteNorm` (`L6561–L6571`), agregar `dte_en_periodo: dte.dte_en_periodo !== false`.

---

#### Cambio 2: `ejecucion/backend_remoto/src/controllers/estadoPagoController.js` — Filtro `enPeriodo`, Acumulado por EDP y KPIs del Período (`L6761–L6777`, `L6914–L6962`, `L7031–L7167`, `L7366–L7388`)

1. **En `L6761–L6777` (`enPeriodo`):**
   ```js
   const edpsProyectoPre = edpsPorProyecto.get(p.id_proyecto) || [];
   const dtesProyectoPre = dtesPorProyecto.get(p.id_proyecto) || [];
   const tieneEdpEnPeriodo = !tieneFiltroFecha || edpsProyectoPre.some(e => e.edp_en_periodo !== false);
   const tieneDteEnPeriodo = !tieneFiltroFecha || dtesProyectoPre.some(d => d.dte_en_periodo !== false);
   ```
   Y en `const enPeriodo = ...`, usar `tieneEdpEnPeriodo || tieneDteEnPeriodo` en lugar de `edpsProyectoPre.length > 0 || dtesProyectoPre.length > 0`.

2. **En `L6914–L6962` (`edpsProyectoLista`):**
   Garantizar que el monto facturado acumulado y conteo de DTEs del EDP nunca sean menores al total relacional real de BD:
   ```js
   const sumaDtesEdp = dtesEdp.reduce((acc, f) => acc + Math.round(Number(f.monto_neto || 0)), 0);
   const sumaDtesAcumEdp = Math.max(sumaDtesEdp, Math.round(Number(e.monto_facturado_edp || 0)));
   const cntDtesAcumEdp = Math.max(dtesEdp.length, Number(e.total_dtes_edp || 0));
   const montoNetoE = Math.round(Number(e.monto_neto || 0));
   const tieneFolioLegacySinDte = cntDtesAcumEdp === 0 && Boolean(e.folio_factura_erp) && e.folio_factura_erp !== 'SERVICIO INTERNO' && e.estado_edp === 'FACTURADO_CONFORME';
   const montoFacturadoEdp = e.estado_edp === 'CERRADO_INTERNO'
     ? 0
     : (sumaDtesAcumEdp > 0 ? sumaDtesAcumEdp : (tieneFolioLegacySinDte ? montoNetoE : 0));
   const saldoPendienteEdp = e.estado_edp === 'CERRADO_INTERNO'
     ? 0
     : Math.max(0, montoNetoE - montoFacturadoEdp);
   ```
   Pasar `sumaNetoDte: sumaDtesAcumEdp` y `cntDte: cntDtesAcumEdp` tanto a `reconstruirFlujoEdpRelacional` como a `calcularSubestadoContabilidadEdp(e, sumaDtesAcumEdp, cntDtesAcumEdp)`, y conservar `edp_en_periodo: e.edp_en_periodo !== false` y `facturas_count: cntDtesAcumEdp` en el objeto retornado.

3. **En `L7031–L7060` y `L7155–L7167` (Variables de atribución al período para KPIs):**
   Calcular:
   ```js
   const edpsEnPeriodoLista = tieneFiltroFecha
     ? edpsProyectoLista.filter(e => e.edp_en_periodo !== false)
     : edpsProyectoLista;
   const edpEnPeriodoFlag = tieneFiltroFecha ? edpsEnPeriodoLista.length > 0 : edpEmitido;
   const montoEdpPeriodo = tieneFiltroFecha
     ? Math.round(edpsEnPeriodoLista.reduce((acc, e) => acc + Number(e.monto_neto || 0), 0))
     : montoEdpEmitido;

   const facturasEnPeriodoLista = tieneFiltroFecha
     ? facturasDteLista.filter(f => f.dte_en_periodo !== false)
     : facturasDteLista;
   const facturasPeriodoCount = tieneFiltroFecha
     ? facturasEnPeriodoLista.length
     : Math.max(facturado && !todosEdpCerradoInterno ? 1 : 0, facturasDteLista.length);
   const dteEnPeriodoFlag = !tieneFiltroFecha || facturasPeriodoCount > 0;
   const montoFacturadoPeriodoNeto = tieneFiltroFecha
     ? (todosEdpCerradoInterno ? 0 : Math.round(facturasEnPeriodoLista.reduce((acc, f) => acc + (Number(f.monto_neto) || 0), 0)))
     : montoFacturadoNeto;
   const montoFacturadoPeriodoBruto = tieneFiltroFecha
     ? (todosEdpCerradoInterno ? 0 : Math.round(facturasEnPeriodoLista.reduce((acc, f) => acc + (Number(f.monto_total) || 0), 0)))
     : montoFacturadoBruto;
   ```
   Y en la acumulación de KPIs globales (`L7155–L7167`):
   ```js
   if (edpEnPeriodoFlag && montoEdpPeriodo > 0) {
     kpiEmitidoEdpNeto += montoEdpPeriodo;
     kpiEmitidoEdpCount += 1;
   }
   if (habilitadoFacturar) {
     kpiListosFacturarNeto += saldoPendienteFacturar > 0 ? saldoPendienteFacturar : montoEdpReferencia;
     kpiListosFacturarCount += 1;
   }
   if (facturado && !tieneEdpCerradoInterno && dteEnPeriodoFlag) {
     kpiFacturadoNeto += montoFacturadoPeriodoNeto;
     kpiFacturadoBruto += montoFacturadoPeriodoBruto;
     kpiFacturadoCount += Math.max(1, facturasPeriodoCount);
   }
   ```

4. **En `procesos.push({...})` (`L7366–L7390`):**
   Exponer los nuevos atributos junto a los existentes:
   ```js
   edp_en_periodo: edpEnPeriodoFlag,
   monto_edp_periodo: montoEdpPeriodo,
   dte_en_periodo: dteEnPeriodoFlag,
   monto_facturado_periodo: montoFacturadoPeriodoNeto,
   facturas_periodo_count: facturasPeriodoCount,
   ```

---

#### Cambio 3: `ejecucion/frontend/src/components/Operaciones/PerspectivaContabilidad.vue` (`L788–L796`, `L3080–L3091`, `L3956–L3958`)

1. **Columna 4 — Rótulo explícito de Desviación Comercial (`L788–L796`):**
   ```html
   <div
     class="text-[10px] font-mono mt-1"
     :class="p.variacion_edp_vs_cotizado > 0 ? 'text-cyan-300 font-bold' : (p.variacion_edp_vs_cotizado < 0 ? 'text-amber-300' : 'text-slate-500')"
     title="Diferencia comercial entre el monto final del EDP y la cotización original (no corresponde a saldo pendiente por facturar)"
   >
     {{ p.variacion_edp_vs_cotizado !== 0
       ? 'Desv. vs Cotiz.: ' + (p.variacion_edp_vs_cotizado > 0 ? '+' : '') + fmtCLP(p.variacion_edp_vs_cotizado) + ` (${p.variacion_pct}%)`
       : 'Desv. vs Cotiz.: $0'
     }}
   </div>
   ```

2. **KPIs reactivos `kpisCalculados` (`L3080–L3091`):**
   ```js
   if (p.edp_emitido && p.edp_en_periodo !== false) {
     const mEdpP = p.monto_edp_periodo !== undefined ? Number(p.monto_edp_periodo || 0) : Number(p.monto_edp_neto || 0);
     if (mEdpP > 0) {
       edpNeto += mEdpP;
       edpCount += 1;
     }
   }
   if (p.habilitado_facturar) {
     listosNeto += Number(p.saldo_pendiente_facturar > 0 ? p.saldo_pendiente_facturar : (p.monto_edp_referencia || 0));
     listosCount += 1;
   }
   if (p.facturado && p.edp_estado !== 'CERRADO_INTERNO' && p.semaforo_contable !== 'SERVICIO_INTERNO' && p.dte_en_periodo !== false) {
     const mFactP = p.monto_facturado_periodo !== undefined ? Number(p.monto_facturado_periodo || 0) : Number(p.monto_facturado_neto || 0);
     const cFactP = p.facturas_periodo_count !== undefined ? Number(p.facturas_periodo_count || 0) : (p.facturas_dte?.length || 1);
     if (mFactP > 0 || cFactP > 0) {
       factNeto += mFactP;
       factCount += Math.max(1, cFactP);
     }
   }
   ```

3. **Exportación Excel `Avance_Procesos` (`L3956–L3958`):**
   ```js
   'Saldo por Facturar ($)': p.saldo_pendiente_facturar,
   'Desviación vs Cotizado ($)': p.variacion_edp_vs_cotizado || 0,
   'Estado Contable': p.semaforo_label
   ```

---

### 13.5. Protocolo de Verificación Empírica Post-Implementación

1. **Validación de sintaxis y compilación:**
   - Backend: `node -c ejecucion/backend_remoto/src/controllers/estadoPagoController.js` (`exit code 0`).
   - Frontend: `npx vite build --mode production --outDir dist_prod_tmp` y `npm run build:dev` en `ejecucion/frontend` (`exit code 0`; usar `dist_prod_tmp` si Google Drive bloquea `dist_prod/showcase_docs` en Windows, y eliminar `dist_prod_tmp` tras el despliegue).
2. **Prueba de Contrato API sobre Caso Testigo `GSP-2611-00061` (`OLEOTOP S.A.`):**
   - Consultar `getPerspectivaContabilidad` en cuatro escenarios de filtro:
     - **Escenario A (Diciembre: `fecha_desde=2026-12-01&fecha_hasta=2026-12-31`):** `GSP-2611-00061` debe retornar `edps_count: 1` (`EDP-118-01`), `facturado: true`, `monto_facturado_neto: 2947500`, `saldo_pendiente_facturar: 0`, `habilitado_facturar: false`, `semaforo_contable: 'FACTURADO'`, `variacion_edp_vs_cotizado: -1947500`, `edp_en_periodo: false`, `dte_en_periodo: true`.
     - **Escenario B (Noviembre: `fecha_desde=2026-11-01&fecha_hasta=2026-11-30`):** `GSP-2611-00061` debe retornar `saldo_pendiente_facturar: 0`, `semaforo_contable: 'FACTURADO'`, `edp_en_periodo: true`, `dte_en_periodo: false`.
     - **Escenario C (Histórico / Todos los Periodos: sin `fecha_desde`/`fecha_hasta`):** `GSP-2611-00061` debe retornar exactamente el mismo estado contable `FACTURADO` con `saldo_pendiente_facturar: 0`.
     - **Escenario D (Enero 2027: `fecha_desde=2027-01-01&fecha_hasta=2027-01-31`):** `GSP-2611-00061` **NO** debe aparecer en `data.procesos`.

---

## 14. Motor Unificado de Múltiples Viajes por Equipo/Día, Traslados Desacoplados, Horas de Madrugada, Firma FES RRHH y Preparación Multipunto `pwa-v2` (`REQ-1273` — 23-Dic-2026)

### 14.1. Problema Operativo Resuelto (Caso Origen: Servicio `186` Somicervic — Grúa `VYRK.90-2` + Camión `KDYS.90-1`)
1. Un mismo camión o equipo puede ejecutar **2 o más viajes independientes hacia la misma faena en una misma fecha calendario**.
2. Los camiones de apoyo y las grúas pueden trasladarse o retornar en **fechas distintas** y en **horarios de madrugada (`00:00–06:00` o cruzando medianoche)** sin requerir extender fechas/horas mínimas comerciales de la OT ni crear reports ficticios con `0.00h` facturables.
3. En `estadoPagoController.getPerspectivaContabilidad`, se corrigen 6 defectos históricos del bloque de choferes (`L8124–L8375`):
   - Eliminación del descarte global `if (yaRegistradoEnReps) continue;` cuando un trabajador operó máquina en un report y además realizó un viaje independiente en otro tramo/fecha.
   - Inclusión de viajes `RETORNO` (`fecha_salida_faena` → `fecha_llegada_patio`) y viajes registrados desde Consola PMO (`fecha_salida_efectiva` → `fecha_llegada_efectiva`) que antes se descartaban por exigir `fecha_salida_patio != null`.
   - Eliminación de la clonación diaria de `horas_plan` en rangos `IDA_VUELTA` multi-día sin telemetría.
   - Parametrización SSOT de la tarifa base `'TRACTOCAMION / CAMA BAJA'` (`$7.000/hr`) en `tpar_tarifa_operador` (editable por viaje con PIN FES) y viático sugerido (`$15.000` cuando `horas_viaje_pagar > 0`).
   - Exigencia real de validación FES (`validado_fes = Boolean(v.validado_rrhh)` y `codigo_fes = v.codigo_fes_rrhh`) para el filtro `Solo Validados Firma Yiara`, erradicando el `validado_fes: true` hardcodeado sin firma.
   - Separación de `id_reporte: null` vs `id_log_desplazamiento` para evitar que el clic sobre un viaje en `PerspectivaContabilidad.vue` abra el PDF de un Report Diario ajeno con el mismo ID numérico.

### 14.2. Los 5 Eslabones E2E Obligatorios (`REQ-1273`)

1. **Eslabón 1 — Captura y Validación en UI (`ModalViajeTramoRrhh.vue`, `ControlOperativoVivo.vue` y `PerspectivaContabilidad.vue`):**
   - Modal compartido `ModalViajeTramoRrhh.vue` accesible desde `+ Viaje / Traslado` y chips `VIA-{id}` en `ControlOperativoVivo.vue`, y al hacer clic sobre cualquier folio `VIA-...` en Submenú `2. Horas Operadores` de `PerspectivaContabilidad.vue`.
   - Captura equipo/patente, conductor, `tipo_trayecto` (`IDA`, `RETORNO`, `IDA_Y_VUELTA`, `INTERNO_OBRAS`), `fecha_operativa` (fecha local `America/Santiago` de inicio del viaje), `hora_salida`, `hora_llegada` (con cruce automático `+1 día` si `hora_llegada < hora_salida`), `colacion_minutos` (respetando `0`), `horas_viaje_pagar`, `valor_hora_chofer`, `viatico_monto_clp`, `folio_fisico` (`VARCHAR(7)`), respaldo opcional en `LG-Storage` (`id_doc_respaldo`, prohibido Base64) y `obs_rrhh`.
   - Validación RRHH con **PIN FES** restringida a roles autorizados (`Admin`, `GSP_APROB` o `controlflota@arriendosanpablo.cl`; excluido `GSP_PROG`), idéntica a `SPEC-088 INV-14`.

2. **Eslabón 2 — Contrato API (`viajeRoutes.js`, `viajeController.js`, `estadoPagoController.js`):**
   - `POST /api/operaciones/viaje/registrar-tramo` (alias `/api/viajes/tramo`): crea un nuevo tramo en `tequ_log_desplazamiento` sin colapsar viajes previos del mismo día/equipo; rechaza con `HTTP 422` cualquier payload con cadenas Base64; permite guardar como pendiente o validado con PIN FES en 1 paso.
   - `PUT /api/operaciones/viaje/:id_log/tramo`: actualiza datos operativos/RRHH del viaje.
   - `POST /api/operaciones/viaje/:id_log/validar-rrhh`: certifica con PIN FES (`tsec_users.pass_hash_fes` SHA-256) y RBAC (`HTTP 403 FORBIDDEN_RRHH_FES` si no autorizado), emitiendo sello `FES-VIA-{id_log}-{ts36}`.
   - `POST /api/operaciones/viaje/:id_log/anular`: baja lógica auditada (`anulado = true`, `estado_trayecto = 'ANULADO'`, `motivo_anulacion`).
   - `GET /api/operaciones/edp/perspectiva-contabilidad`: expone en `detalleJornadasPersonal`, `hojaViaticos` y `hojaServicios` todos los viajes activos no anulados con `id_reporte: null`, `id_log_desplazamiento`, `report_nro` (`VIA-{id}` o `VIA-{padre||id}-T{n}` si hay múltiples viajes en el mismo día/equipo), `es_madrugada_nocturno`, `folio_fisico`, `id_doc_respaldo`, `validado_fes` real y `codigo_fes`.

3. **Eslabón 3 — Persistencia Relacional PostgreSQL (`tequ_log_desplazamiento`, `tequ_log_desplazamiento_rrhh` y `tpar_tarifa_operador`, sin prefijos de esquema):**
   - Extensión relacional 1:1 `tequ_log_desplazamiento_rrhh` (`id_log_desplazamiento BIGINT PRIMARY KEY REFERENCES tequ_log_desplazamiento ON DELETE CASCADE`, compatible con privilegios `usr_leangsp` sin superusuario): `id_proyecto`, `id_rel_equipo`, `origen_registro`, `client_uuid` (índice único parcial `WHERE client_uuid IS NOT NULL`), `id_viaje_padre` (self-FK a `tequ_log_desplazamiento` para multipunto `pwa-v2`), `orden_tramo`, `origen_tipo`, `origen_nombre`, `destino_tipo`, `destino_nombre`, `fecha_operativa`, `fecha_salida_efectiva`, `fecha_llegada_efectiva`, `colacion_minutos`, `horas_viaje_reales`, `es_madrugada_nocturno`, `folio_fisico`, `id_doc_respaldo`, `horas_viaje_pagar`, `valor_hora_chofer`, `viatico_monto_clp`, `obs_rrhh`, `validado_rrhh`, `id_user_validador_rrhh`, `fecha_validacion_rrhh`, `codigo_fes_rrhh`, `anulado`, `motivo_anulacion`.
   - Registro paramétrico en `tpar_tarifa_operador`: `'TRACTOCAMION / CAMA BAJA'` (`toneladas = 0.00`, `valor_hora = 7000.00`, `activo = true`).

4. **Eslabón 4 — Visualización Interna en Consola Web (`PerspectivaContabilidad.vue` y `ControlOperativoVivo.vue`):**
   - En Submenú `2. Horas Operadores`, cada viaje independiente figura con su patente, conductor, franja `HH:MM–HH:MM`, badge `Madrugada` cuando `es_madrugada_nocturno === true`, badge `Fís: {folio_fisico}` cuando exista, estado real `✓ Validados Firma Yiara` / `⏳ Pendientes Validar` y apertura directa de `ModalViajeTramoRrhh.vue` al pulsar `VIA-...`.
   - En Submenú `1. Procesos`, los viajes de `tequ_log_desplazamiento` no alteran `Comprometido`, `Devengado`, `Emitido en EDP` ni `Saldo por Facturar`.

5. **Eslabón 5 — Salidas Documentales y Exportaciones Excel RRHH (`Horas_Operadores_Revision_Omar_*.xlsx`, `Horas_Operadores_*.xlsx`, `SERVICIOS_*.xlsx`):**
   - En `Horas_Operadores_Revision_Omar_*.xlsx`: preserva intactas las 17 columnas `A..Q` y la fórmula interactiva `=I{row}*E{row}` en Columna `L`, listando cada viaje en orden cronológico con su folio `VIA-...`, anotando `[MADRUGADA HH:MM-HH:MM]` + `obs_rrhh` en Columna `P` (`Obs. Revisión`) cuando `es_madrugada_nocturno === true` y `folio_fisico` en Columna `Q`.
   - Los PDFs comerciales cara al cliente (`Report Diario`, `ITS Ingresos`, `EDP`) permanecen `100%` aislados de estos registros internos de logística/RRHH.

---

## 15. Planilla Excel RRHH Estilizada con Fórmulas Vivas (`SUMIFS` / Enlaces Inter-Hoja / `ExcelJS`) para Gerencia RRHH (`REQ-1275` — 28-Dic-2026)

### 15.1. Propósito de Negocio
Homologar la exportación `Excel Revisión Omar / RRHH (.xlsx)` (`exportarExcelFormatoOmarRRHH` en `PerspectivaContabilidad.vue`) con la planilla validada por Gerencia/RRHH (`Horas_Operadores_Formato_Planilla_... VALIDADO POR JORGE P.xlsx`), incorporando **fórmulas vivas de Excel**, **enlaces inter-hoja en `Consolidado_RRHH`**, **bloque `RESUMEN` dinámico con `SUMIFS` + `TOTAL HORAS` / `TOTAL`** y **estilos visuales profesionales** mediante `exceljs` en Frontend (sin instalar paquetes en el servidor remoto).

### 15.2. Los 5 Eslabones E2E Obligatorios (`REQ-1275`)
1. **Eslabón 1 — Captura y Disparo en UI (`PerspectivaContabilidad.vue`):**
   - Se conserva el botón existente `Excel Revisión Omar / RRHH (.xlsx)` (`exportarExcelFormatoOmarRRHH`) y todos los filtros activos (`fechaDesdeGlobal`, `fechaHastaGlobal`, `Solo Validados Firma Yiara`, `Ejecutivo Comercial`, búsqueda).
   - Se muestra estado de carga/notificación al finalizar la descarga (`emit('notificar', ...)`).
2. **Eslabón 2 — Contrato API (Payload):**
   - `GET /api/operaciones/edp/perspectiva-contabilidad` (`estadoPagoController.js`): sin nuevos endpoints; expone adicionalmente `horas_dobles` en cada jornada `HORA_MAQUINA` del Operador (`0` en `HORA_FLETE`, `RIGGER` y `VIAJE`) y acumula `horas_dobles` / `monto_dobles_operador_clp` en `mapaTrabajadores` sumando `monto_dobles_total` en `total_operador` (`REQ-1276`).
   - **Identidad Canónica Anti-Duplicados (`REQ-1277` — 29-Dic-2026):** Todas las consultas de personal (Reports y Viajes/Choferes) construyen el nombre canónico desde `tsec_users` con 3 partes normalizadas (`REGEXP_REPLACE(TRIM(CONCAT_WS(' ', name_frst, apellido_pat, apellido_mat)), '\s+', ' ', 'g')`), emiten `id_user` en todas las filas de `detalleJornadasPersonal` (`HORA_MAQUINA`, `HORA_FLETE`, `RIGGER`, `VIAJE`), y tanto Backend (`mapaTrabajadores`) como Frontend (`trabajadoresFiltrados`, `jornadasPorTrabajador`, `metaPorTrabajador`) agrupan por clave única (`U-{id_user}` → `R-{rut_limpio}` → `N-{nombre_normalizado}`) consolidando roles si un trabajador operó como `OPERADOR` y `CHOFER`/`RIGGER` en el período.
3. **Eslabón 3 — Persistencia Relacional PostgreSQL:**
   - Sin cambios de esquema ni DDL (`sch_leangsp` / `sch_leangsp_prod` intactos).
4. **Eslabón 4 — Visualización Interna en Consola Web:**
   - La tabla en pantalla de Submenú `2. Horas Operadores / Riggers` no se altera; los totales en pantalla cuadran `1:1` con la fila `TOTALES` de `Consolidado_RRHH` y con cada pestaña individual.
5. **Eslabón 5 — Salida Documental Excel (`Horas_Operadores_Revision_Omar_{rango}.xlsx` vía `ExcelJS`):**
   - **Librería:** `exceljs` en `ejecucion/frontend/package.json`, importada dinámicamente (`const ExcelJS = ...`) dentro de `async function exportarExcelFormatoOmarRRHH()` para mantener *code-splitting* limpio en Vite.
   - **Hoja 1 (`Consolidado_RRHH`):**
     - Fila 1 (`A1:M1` combinada): Título corporativo con rango de fechas, fondo `#0F172A`, texto blanco negrita 12pt.
     - Fila 3 (`A3:M3`): Encabezados de las 13 columnas canónicas (`Trabajador`, `RUT`, `Rol`, `Empresa`, `OTs`, `Días`, `Hrs Máquina`, `Hrs Flete`, `Hrs Totales`, `Valor Hora Ref ($)`, `Total Operador ($)`, `Viáticos ($)`, `Estado Validación`), fondo `#1E293B`, texto blanco negrita, bordes finos, panel congelado (`ySplit: 3`) y autofiltro `A3:M3`.
     - Filas `4..N`: Por cada trabajador, si posee pestaña individual, enlazar mediante fórmula inter-hoja segura (`'NOMBRE_HOJA'!celda`, escapando comillas simples): `Hrs Máquina` (`= 'HOJA'!J{totRow}`), `Hrs Totales` (`= 'HOJA'!I{totRow}`), `Total Operador ($)` (`= 'HOJA'!L{totRow}`), entregando siempre el `result` numérico precalculado.
     - Fila `N+1` (`TOTALES`): Fórmulas `=SUM(col4:colN)` en `E` (`OTs`), `F` (`Días`), `G` (`Hrs Máquina`), `H` (`Hrs Flete`), `I` (`Hrs Totales`), `K` (`Total Operador ($)`), `L` (`Viáticos ($)`), estilizada con fondo `#FEF3C7`, negrita, borde superior medio e inferior doble.
   - **Pestañas Individuales por Trabajador (1 por operador/rigger/chofer):**
     - Conservan intactas las **17 columnas canónicas `A..Q`** (incluyendo `Horas Maq`, `Validado Yiara`, `Hrs Dobles / Ajuste`, `Obs. Revisión` con `[MADRUGADA HH:MM-HH:MM]` y `Folio Físico`).
     - Fila 1 (`A1:Q1` combinada): Nombre del trabajador en mayúsculas, fondo `#0F172A`, texto blanco negrita 12pt.
     - Fila 3 (`A3:Q3`): Cabeceras estilizadas (`#1E293B`, texto blanco negrita), panel congelado (`ySplit: 3`).
     - Filas `4..lastDataRow`: Detalle cronológico con `O{r}` (`Hrs Dobles / Ajuste`) = `Math.max(0, Number(d.horas_dobles || 0))` (formato `#,##0.0`, `REQ-1276`), `L{r}` = `{ formula: '(I{r}+O{r})*E{r}', result: totOp }` cuando `valHoraOp > 0` (si `valHoraOp === 0`, valor numérico `totOp`), bordes finos grises (`#CBD5E1`), formato moneda `$ #,##0` en columnas `E`, `H`, `K`, `L` y decimal `#,##0.0` en `I`, `J`, `O`.
     - Fila `rowTotales` (`lastDataRow + 2`): Etiqueta `'Totales'` en `H`, fórmulas `=SUM(...)` en `I`, `J`, `K`, `L` y `O` (`SUM(O{startDataRow}:O{lastDataRow})`) con resultado precalculado, negrita, fondo `#E2E8F0`, borde superior medio e inferior doble.
     - Bloque **`RESUMEN`** (a partir de `rowTotales + 1`):
       - Fila `rowResumenTitle`: Merge `A..D` con texto `'RESUMEN'`, fondo `#1E293B`, texto blanco negrita.
       - Fila `rowResumenHeader`:
         - `A..D`: `'EQUIPO'`, `'HORAS'`, `'VALOR HRS OPERADOR'`, `'TOTAL'` (fondo `#334155`, texto blanco negrita).
         - Indicadores destacados a la derecha para lectura rápida RRHH: `G` = `'TOTAL HORAS'` (etiqueta), `I` = `{ formula: 'I{rowTotales}', result: sumHoras }`; `K` = `'TOTAL'` (etiqueta), `L` = `{ formula: 'L{rowTotales}', result: sumTotalOp }`, ambos destacados con fondo `#FEF3C7`, negrita y borde medio.
       - Filas de detalle del resumen (agrupadas por `${patente}||${vehiculo}`, sin filtrar por tarifa `$E` para que ajustes manuales de valor hora —ej. domingos/hora doble— jamás excluyan filas ni desfasen el resumen respecto de `Totales`):
         - `A{r}`: `${patente} ${vehiculo}`
         - `B{r}`: `{ formula: 'SUMIFS($I$4:$I${last},$D$4:$D${last},"${pat}",$C$4:$C${last},"${veh}")', result: h }`
         - `C{r}`: `{ formula: 'IF(B{r}>0,D{r}/B{r},0)', result: valorHoraEfectivo }` (`$ #,##0` — tarifa exacta si es única, o promedio efectivo si hubo tarifas distintas en el período)
         - `D{r}`: `{ formula: 'SUMIFS($L$4:$L${last},$D$4:$D${last},"${pat}",$C$4:$C${last},"${veh}")', result: subtotal }` (`$ #,##0`)
       - Fila `Total` del resumen: `A` = `'Total'`, `B` = `{ formula: 'SUM(B{startRes}:B{endRes})', result: totalHorasResumen }`, `D` = `{ formula: 'SUM(D{startRes}:D{endRes})', result: totalOperadorResumen }`, estilizada con negrita, fondo `#E2E8F0` y bordes.


