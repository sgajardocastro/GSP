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
  - Endpoint directo para anulación individual con el mismo candado EDP (`409`) y reenumeración automática `1..N` en la OT.

---

## 3. Referencia Cruzada: Cierre de Viajes Pendientes en Conclusión de ITS (`SPEC-029` / `INV-VIAJE-01..04`)

- En concordancia con `SPEC-029` (`INV-VIAJE-01` y `INV-VIAJE-04`, ref. `REQ-1201`), al aprobar y firmar el cierre definitivo del ITS (`estado_its = 'CONCLUIDO'` y promoción de la OT a `id_proyecto_estado = 6`), los viajes pendientes (`ASIGNADO` / `EN_RUTA`) de esa OT en `tequ_log_desplazamiento` se cierran administrativamente a `FINALIZADO` de forma automática, y Control de Gestión (Yiara Mendoza) dispone además del cierre administrativo manual en 1 clic (`POST /api/operaciones/viaje/cerrar-administrativo/:id_log`) desde Torre de Control / Visor de Viajes.
