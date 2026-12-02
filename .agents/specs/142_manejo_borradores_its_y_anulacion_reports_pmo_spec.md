# SPEC-142: Manejo de Borradores de Cierre ITS y Anulación / Reenumeración de Reports en Servicio desde PMO

- **ID:** SPEC-142
- **Estado:** APROBADO PARA EJECUCIÓN EN DEV
- **Fecha:** 2026-11-30 *(Actualizado por `REQ-1206`)*
- **Dependencias:** SPEC-139, SPEC-141, SPEC-020 (`INV-CIERRE-01..04`)

---

## 1. Objetivo Operacional

Garantizar tres reglas de integridad transversal entre Torre PMO (`ControlOperativoVivo.vue`), Bandeja de Reports, Cierre ITS y Tablero Kanban (`Torre.vue`):

1. **Anulación de Reports desde la PMO con Reenumeración 1..N:**
   - Al pulsar `[✕]` en la cápsula de un día del Ribbon PMO (`ControlOperativoVivo.vue`):
     - Si el día tiene un report con `0 horas` o sin término (`JORNADA_EN_CURSO` / abierto por equivocación), el sistema consulta si desea anularlo y marcar el día como sin servicio.
     - Si el día tiene un report con horas operadas (`> 0 hrs`) o firma de cliente, pero **no** está en un EDP emitido, el sistema permite anularlo exigiendo una **advertencia/confirmación reforzada** que informe explícitamente las horas registradas/firma que se están archivando.
     - Al aceptar, en una transacción atómica PostgreSQL:
       1. Se archiva el report (`estado_reporte = 'ANULADO'`, `estado_jornada = 'ANULADO'`, `dia_correlativo = NULL`, conservando auditoría forense con `dia_correlativo_previo` en `ajustes_analista.anulacion_pmo`). Jamás se hace `DELETE` físico de `tedp_reporte_avance`.
       2. Si existe un ITS en `BORRADOR` o `EN_CORRECCION`, se limpia su fila vinculada en `tits_jornada_detalle`.
       3. Se marca `dias_laborales_override[fecha] = false` y se limpian overrides en `control_vivo_overrides[fecha]`.
       4. Se reenumeran automáticamente `dia_correlativo = 1..N` en orden cronológico (`ORDER BY fecha_reporte ASC, id_reporte_avance ASC`) para los reports activos restantes de la OT (excluyendo `ANULADO` y `FLT-%`).
   - Todas las consultas de lectura (PMO, PWA Operador, Expediente CRM/OT, Bandeja Analista y Kanban) excluyen estrictamente `COALESCE(estado_reporte, '') = 'ANULADO'`.

### 1.1. Invariante de Unicidad y Liberación de Correlativo en Reports Anulados (`INV-ANUL-01`)
1. **Liberación Inmediata de `dia_correlativo`:**
   - Al marcar un reporte diario como `estado_reporte = 'ANULADO'` (en `controlVivoController.overrideHitoActividad` o `reportDiarioController.anularReportDiario`), se debe setear obligatoriamente:
     ```sql
     SET estado_reporte = 'ANULADO',
         estado_jornada = 'ANULADO',
         dia_correlativo = NULL
     ```
   - El número de día original se almacena como auditoría forense inmutable en:
     `ajustes_analista->'anulacion_pmo'->>'dia_correlativo_previo'`.
2. **Blindaje contra la restricción `uq_tedp_proyecto_dia_equipo`:**
   - En PostgreSQL, la restricción de unicidad de la tabla ignora las filas con `dia_correlativo IS NULL`, impidiendo colisiones cuando el día siguiente ocupe ese número.
3. **Reenumeración Transaccional Segura:**
   - Para reenumerar los reportes activos restantes sin colisiones intermedias entre registros vivos durante la ejecución del `UPDATE`, la reasignación se realiza utilizando un desfase temporal o numeración transaccional determinista antes de asignar el valor final de $1..N$.

2. **Cero Cierres Anticipados por Borradores de ITS (`REQ-1206` / `INV-CIERRE-02` & `INV-CIERRE-03`):**
   - Abrir una previsualización PDF o guardar un borrador de ITS (`BORRADOR`, `BORRADOR_INCREMENTAL`, `EN_CORRECCION`, `EN_REVISION_OPERACIONES`) **jamás** promueve la OT a `Finalizado` (`id_proyecto_estado = 6`).
   - La OT permanece activa en `Ejecución / Faena` (`id_proyecto_estado = 5`) hasta la aprobación y firma definitiva del cierre (`estado_its = 'CONCLUIDO'`) o cierre operativo explícito (`POST /api/proyectos/:id/cerrar-operacion`).
   - En `itsController.firmarFesITS`, el paso 2 (`orden === 2`, `EN_REVISION_CONTABILIDAD`) **no** eleva `tpry_proyecto.id_proyecto_estado = 6`; esa elevación ocurre exclusivamente en el paso 3 (`orden === 3`, `CONCLUIDO`).

3. **Seguridad Contable Inviolable (Protección de EDP Emitidos):**
   - Cualquier report vinculado a un Estado de Pago no anulado —sea vía `tedp_reporte_avance.id_edp` (`BORRADOR`, `OBSERVADO_CONTABILIDAD`, `EN_CONTABILIDAD`, `FACTURACION_PARCIAL`, `FACTURADO_CONFORME`) o vía `tedp_estado_pago_reporte` (`EMITIDO_INFORMATIVO` u otros con `estado_edp != 'ANULADO'`)— está bloqueado con `HTTP 409 Conflict` frente a anulación, eliminación u override de horas/día laboral.

---

## 2. Contratos de API e Invariantes

- **`POST /api/operaciones/control-vivo/override-hito` (`clave_actividad: 'TOGGLE_DIA_LABORAL'`, `es_laboral: false`):**
  - Parámetros soportados: `{ id_proyecto, id_equipo, fecha, clave_actividad: 'TOGGLE_DIA_LABORAL', es_laboral: false, confirmar_anulacion_report?: boolean, motivo?: string }`.
  - Si existe report bloqueado por EDP -> `409 Conflict` con `{ success: false, codigo: 'BLOQUEADO_POR_EDP', numero_edp, estado_edp, error }`.
  - Si existe report activo y `!confirmar_anulacion_report` -> `200 OK` con `{ success: false, requires_confirmation: true, requiere_advertencia_reforzada: Boolean(horas > 0 || firmado), report_detectado: { id_reporte_avance, dia_correlativo, fecha_reporte_iso, estado_reporte, horas_operadas, horas_facturables, tiene_firma_cliente } }`.
  - Si `!report` o `confirmar_anulacion_report === true` -> ejecuta archivado + override no laboral + reenumeración `1..N` y retorna `{ success: true, report_anulado_id, reports_reenumerados }`.
- **`POST /api/operaciones/report/:id/anular`:**
  - Endpoint directo para anulación individual con el mismo candado EDP (`409 BLOQUEADO_POR_EDP`) y reenumeración automática `1..N` en la OT.
  - **Firma FES Obligatoria:** Requiere `{ motivo, pass_fes }` (hash SHA-256 del PIN de 4 dígitos del usuario autenticado, validado contra `tsec_users.pass_hash_fes`). Si falta el motivo o el PIN es incorrecto/no enrolado, rechaza con `400`/`401`.
  - **Trazabilidad Forense FES:** Al ejecutar la anulación, persiste en `ajustes_analista.anulacion_pmo` el objeto `fes_anulacion`: `{ codigo_fes, id_user, firmante_nombre, firmante_email, fecha_firma }`.
  - **Puntos de Invocación UI (Consistencia PMO ↔ Kanban):**
    1. Columna **Acciones** de la tabla Reports en `GestorOportunidades.vue` (`subtab=reports`), deshabilitado visualmente si el report ya pertenece a un EDP activo.
    2. Botón administrativo `Anular Report (FES)` dentro de `ModalVisorReport.vue`.
    - Ambos disparan un modal de confirmación con motivo obligatorio + PIN FES y refrescan inmediatamente tanto la lista del Kanban como la vista PMO (`ControlOperativoVivo.vue`), manteniendo el día como laboral en PMO si existe otro report activo en esa fecha.

---

## 3. Referencia Cruzada: Cierre de Viajes Pendientes en Conclusión de ITS (`SPEC-029` / `INV-VIAJE-01..04`)

- En concordancia con `SPEC-029` (`INV-VIAJE-01` y `INV-VIAJE-04`, ref. `REQ-1201`), al aprobar y firmar el cierre definitivo del ITS (`estado_its = 'CONCLUIDO'` y promoción de la OT a `id_proyecto_estado = 6`), los viajes pendientes (`ASIGNADO` / `EN_RUTA`) de esa OT en `tequ_log_desplazamiento` se cierran administrativamente a `FINALIZADO` de forma automática, y Control de Gestión (Yiara Mendoza) dispone además del cierre administrativo manual en 1 clic (`POST /api/operaciones/viaje/cerrar-administrativo/:id_log`) desde Torre de Control / Visor de Viajes.

---

## 4. Especificación E2E de 5 Eslabones: Anulación Individual con Firma FES y Compuerta Anti-Duplicados (`P1-4`)

### 4.1. Eslabón 1 — Captura en UI (Input y Validaciones Bloqueantes)
1. **Tabla de Reports en Kanban (`GestorOportunidades.vue`, `subtab=reports`):**
   - En la columna **Acciones** de cada fila (`rep.id_reporte_avance`), renderizar botón `🗑️ Anular`.
   - **Bloqueo visual:** Si `Boolean(rep.id_edp || rep.numero_edp || (Array.isArray(rep.edps_informativos) && rep.edps_informativos.length > 0))` es `true`, el botón queda `disabled` (`opacity-40 cursor-not-allowed`) con `title="Inmutabilidad EDP: Anule primero el borrador de EDP asociado"`.
2. **Visor Detallado de Report (`ModalVisorReport.vue`):**
   - En el pie de acciones (lado izquierdo, visible cuando `!readonly && reportLocal?.id_reporte_avance`), renderizar botón `🗑️ Anular Report (FES)`, deshabilitado si `esLiquidadoEdp` es `true`.
3. **Modal de Confirmación + Firma FES:**
   - Muestra resumen del registro (`#id_reporte_avance`, `Día dia_correlativo`, `Fecha`, `Patente/Equipo`, `Horas facturables`).
   - Campos obligatorios bloqueantes:
     - `motivo` (`string`, mínimo 5 caracteres tras `trim()`).
     - `pin` (`string` numérico exacto de 4 dígitos `/^\d{4}$/`).

### 4.2. Eslabón 2 — Contrato API (Payload Request / Response)
- **Endpoint:** `POST /api/operaciones/report/:id/anular` (`reportDiarioController.anularReportDiario`).
- **Request JSON:**
  ```json
  {
    "motivo": "Registro duplicado del día 23-11-2026 en faena",
    "pin": "1234",
    "pass_fes": "<opcional: sha256 hex de 64 chars>",
    "id_user": 10
  }
  ```
- **Reglas de Validación en Controlador:**
  1. `motivo` obligatorio (`>= 5` chars) ➔ si falta, `HTTP 400`.
  2. `pin` (4 dígitos) o `pass_fes`/`pin_hash`/`pass_hash_fes` (64 hex chars) obligatorio ➔ si falta, `HTTP 400`.
  3. Resolver usuario firmante (`req.body.id_user || req.user?.id_user`) en `tsec_users` (`id_user, name_frst, apellido_pat, rut, email, pass_hash_fes`). Si no tiene `pass_hash_fes` ➔ `HTTP 400`; si el SHA-256 no coincide (case-insensitive) ➔ `HTTP 401`.
  4. Candado contable EDP (`tedp_estado_pago` directo o vía `tedp_estado_pago_reporte` con `estado_edp != 'ANULADO'`) ➔ `HTTP 409` con `codigo: 'BLOQUEADO_POR_EDP'`.
- **Response `200 OK`:**
  ```json
  {
    "success": true,
    "message": "Reporte #177 (Día 17) anulado y certificado con FES. Correlativos reenumerados.",
    "data": {
      "id_reporte_avance": 177,
      "id_proyecto": 35,
      "codigo_fes": "FES-ANUL-177-A1B2C3D4",
      "dia_aun_tiene_reports_activos": true,
      "reports_reenumerados": []
    }
  }
  ```

### 4.3. Eslabón 3 — Persistencia Relacional PostgreSQL y Compuerta Anti-Duplicados en Origen
1. **Archivado Lógico con Sello FES (`tedp_reporte_avance`):**
   - Sin prefijos de esquema hardcodeados; dentro de transacción `BEGIN ... COMMIT`:
   - `estado_reporte = 'ANULADO'`, `estado_jornada = 'ANULADO'`, `dia_correlativo = NULL`.
   - En `ajustes_analista.anulacion_pmo`, persistir:
     - `anulado_por`, `id_user`, `rut_firmante`, `email_firmante`, `fecha_anulacion`, `motivo`, `horas_operadas_previas`, `estado_previo`, `dia_correlativo_previo` y sub-objeto `fes_anulacion: { codigo_fes, metodo: 'PIN_SHA256', fecha_firma }`.
2. **Sincronización con ITS y PMO (`tits_jornada_detalle` y `tpry_proyecto.json_field`):**
   - Elimina fila huérfana en `tits_jornada_detalle` si el ITS de la OT está en `BORRADOR`, `BORRADOR_INCREMENTAL` o `EN_CORRECCION`.
   - Verifica si queda otro report activo (`estado_reporte != 'ANULADO'`) para el mismo `(id_proyecto, fecha_reporte::date)`. Si **sí** queda otro report activo (caso de duplicado como `#177` frente a `#160`), **no** marca `dias_laborales_override[fecha] = false` en PMO, preservando el día como laboral activo.
   - Reenumera `dia_correlativo = 1..N` mediante paso previo negativo (`-id_reporte_avance`) particionado por `COALESCE(id_equipo, 0)` ordenado por `fecha_reporte::date ASC, id_reporte_avance ASC`.
3. **Compuerta Anti-Duplicados en Origen (`guardarReportDiario`):**
   - Antes del `if (id_reporte_avance)` en `guardarReportDiario`, si `!id_reporte_avance` y `fechaBase` está presente, consultar en `tedp_reporte_avance` si ya existe un registro activo (`COALESCE(estado_reporte, '') != 'ANULADO'` y `token_report NOT LIKE 'FLT-%'`) para `(id_proyecto, COALESCE(id_equipo, 0), fecha_reporte::date)`:
     - Si existe en estado editable (`JORNADA_EN_CURSO`, `CERRADO_POR_DEFECTO`, `PENDIENTE_VALIDACION`, `REGISTRO_INTERNO`) y sin `id_edp` activo, reasignar `id_reporte_avance = existente.id_reporte_avance` para actualizar ese mismo registro en vez de insertar un duplicado.
     - Si ya existe en `VALIDADO_ANALISTA` o bloqueado en EDP para el mismo `(id_proyecto, COALESCE(id_equipo, 0), fecha_reporte::date)` sin `forzar_segundo_turno === true`, retornar respuesta idempotente (`200 OK`, `duplicate_prevented: true`) con el registro existente sin crear fila duplicada.

### 4.4. Eslabón 4 — Visualización Interna en Consola Web (Consistencia Kanban ↔ PMO)
- Todas las consultas de listado (`obtenerReportsProyecto`, Bandeja Analista, Control Operativo en Vivo PMO y Cálculo de Carátula ITS/EDP) excluyen `COALESCE(estado_reporte, '') = 'ANULADO'`.
- Tras completarse `POST /api/operaciones/report/:id/anular`:
  - En `ModalVisorReport.vue`: emite evento `@report-anulado` y cierra el visor.
  - En `GestorOportunidades.vue`: recarga inmediatamente `cargarReportsProyecto()` y despacha `window.dispatchEvent(new CustomEvent('gsp:reports-updated', { detail: { id_proyecto } }))` para mantener sincronizada cualquier vista PMO activa.

### 4.5. Eslabón 5 — Salida en Documentos Oficiales PDF (Report, ITS y EDP)
- Un report `ANULADO` queda excluido de la matriz diaria del PDF de ITS (`itsPdfService.js`) y de las carátulas/anexos PDF de EDP (`edpPdfService.js`), mientras que los reports restantes adoptan su correlativo continuo `1..N` sin saltos de numeración.
