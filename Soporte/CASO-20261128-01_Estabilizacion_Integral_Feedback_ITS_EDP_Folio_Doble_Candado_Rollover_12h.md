# 🛠️ CASO-20261128-01: Estabilización Integral Post-Feedback Operaciones (Personal PDF ITS, Glosas Comerciales EDP, Folio Único `REP-{OT}-D{Día}`, Doble Candado RRHH/EDP, Edición de Fechas, Rollover `12h` Nocturno y Despacho `Opt-In`)

---

## 1. Ficha del Incidente

- **ID del Caso:** `CASO-20261128-01`
- **Fecha / Hora:** `2026-11-28 15:53:00 (-03:00)`
- **Operador / Usuario Afectado:** Jorge Ponce (Jefatura de Operaciones), Alfonso Porperrello (Operaciones), Yiara Mendoza (Control de Gestión / PMO, `id_user = 65`), Claudio Gallardo y José Arriagada (Terreno)
- **Negocio / OT:** `GSP-2611-00061` (ITS Personal), `GSP-2611-00053` vs `GSP-2611-00031` (EDP Glosas/Horas), `GSP-2611-00088` (Folio Report), `GSP-2611-00043` (`Report #151` Doble Candado RRHH) y Flota Multi-Día en Terreno
- **Equipo Involucrado:** Liebherr LTM-1055 (`CCCB.38-1`), Liebherr LTM-1070 (`TLXF.37-9`) y Flota General GSP
- **Ambiente:** Producción (`PROD`) y Desarrollo (`DEV`)
- **Severidad:** Alta (Impacto en presentación de Estados de Pago a clientes, liquidación interna RRHH/ITS y operación diaria en PWA)

---

## 2. Síntoma Reportado por Terreno y Operaciones

Tras la liberación de `v2.0.6` / `v2.0.7`, Jefatura de Operaciones y Control de Gestión reportaron 7 observaciones operacionales:
1. **Personal en PDF de ITS (`OT GSP-2611-00061` y `00088`):** En el Modal del ITS aparecían todos los recursos asignados (`HARDY CARES`, `OSVALDO BALBOA`, `DIEGO OPAZO`), pero al descargar el PDF oficial del ITS se omitía al segundo operador (`HARDY CARES`).
2. **Formato Degradado en PDF de EDP (`OT GSP-2611-00053` vs `OT GSP-2611-00031`):** El nuevo EDP mostraba una glosa genérica `"Servicio Operacional y Arriendo de Grúa según liquidación aprobada"`, unidad `GL`, cantidad `1.00` y tarifa igual al neto total (`$765.000`), perdiendo el desglose comercial descriptivo, las horas reales (`9.0 hrs`) y el valor hora (`$85.000/hr`).
3. **Triple Nomenclatura de Folio para un Mismo Report Diario (`OT GSP-2611-00088`):** Un mismo reporte figuraba como `REP-GSP-2611-00088-D1` en la cabecera del PDF, `REP-OPERATIVO-210` en el sello inferior y `REG-161-D1-0733` en la tabla del ITS.
4. **Bloqueo al Guardar Ajustes de Flete y Viáticos RRHH con PIN FES (`OT GSP-2611-00043`, `Report #151`):** Al editar horas de flete del operador (`2 -> 1`) y viáticos (`$10.000`) en la Sección 3 del Report Diario e ingresar el PIN FES, el sistema rechazaba el guardado por estar el reporte asociado a un EDP.
5. **Imposibilidad de Corregir Fechas:** Tanto en el Visor del Report Diario como en la Carátula del EDP las fechas eran texto plano fijo no editable.
6. **Bloqueo Matinal en Cambio de Día en PWA Terreno (con resguardo de Turnos Nocturnos):** Cuando un operador olvidaba cerrar el report del día anterior o trabajaba con vale físico, el sistema bloqueaba el inicio del nuevo día (`HTTP 409`) obligando a Yiara Mendoza a intervenir manualmente, requiriéndose avance automático sin cortar turnos nocturnos en curso (`< 12 horas`).
7. **Envío Automático de WhatsApp al Cliente en Horarios Inhábiles:** Al validar reportes de noche o domingo, el checkbox de envío al cliente venía pre-marcado en `true` disparando WhatsApp y correo de inmediato.

---

## 3. Diagnóstico Técnico & Evidencia Empírica

1. **ITS PDF (`itsController.js` & `itsPdfService.js`):** La construcción de `tripulacion_str` utilizaba variables singulares (`let operadorNombre = ''`) y `.find(...)` en lugar de `.filter(...)`, descartando al segundo operador asignado en `tpry_rel_persona`.
2. **EDP `1.00 GL` (`estadoPagoController.js`):** La migración relacional de `v2.0.6` insertó una fila sintética placeholder en `tedp_estado_pago_detalle` con concepto `'Servicio Operacional y Arriendo de Grúa según liquidación aprobada'`, y `generarPdfEdp` priorizaba `detallesPersistidos` sobre `conciliacion.detalles_pdf` por cuadrar con `edp.monto_neto`.
3. **Folios Dispares (`reportDiarioPdfService.js`, `reportDiarioController.js`, `itsController.js`):** Tres generadores distintos construían códigos separados en vez de usar una función canónica única.
4. **Candado Monolítico EDP (`reportDiarioController.js:2667`):** `validarReportDiario` evaluaba `if (rep.id_edp)` al inicio rechazando con `HTTP 409` cualquier actualización, incluso cuando solo cambiaba `liquidacion_personal_dia` (costos internos RRHH/ITS).
5. **Fechas Estáticas (`ModalVisorReport.vue` & `ModalCaratulaEDP.vue`):** Ausencia de `<input type="date">` en `formAjustes` y carencia de endpoint `PUT /api/operaciones/edp/:id_edp/fechas`.
6. **Secuencia `Fail-Closed` (`SPEC-088 INV-6` & `SPEC-066 §5.2`):** `guardarInicioJornada` bloqueaba con `409` jornadas anteriores sin evaluar tope horario de turno, y las restas horarias sin `+24h` fallaban en cruces de medianoche (`21:00 -> 08:00`).
7. **Pre-marcado en `ModalVisorReport.vue:2148`:** `notifCliente.value = { enviar: Boolean(cliEmail) }` activaba en `true` por defecto el envío simultáneo de Correo + WhatsApp.

---

## 4. Causa Raíz de Arquitectura (Software / State Machine / Datos)

- **Acoplamiento de Dominios:** El Report Diario alimenta dos flujos aguas abajo independientes (Cobro Comercial al Cliente vía **EDP** vs. Liquidación Interna de Costos/Remuneraciones vía **ITS**), los cuales estaban gobernados por un único candado comercial.
- **Prioridad de Placeholder de Migración sobre Motor Comercial:** En `tedp_estado_pago_detalle`, las filas sintéticas heredadas de backfill no estaban diferenciadas de las ediciones manuales humanas (`edicion_manual_lineas`).
- **Corte por Fecha Calendario vs. Duración Real de Turno:** El ciclo diario en terreno asumía jornadas diurnas dentro de un mismo día calendario sin contemplar ventana viva de turno de `12 horas` para servicios nocturnos.

---

## 5. Plan de Mitigación y Resolución (`REQ-1203` — Ecosistema `v2.0.8`)

1. **Especificaciones Maestras Actualizadas:** `SPEC-046` (§10), `SPEC-038` (`v3.2.0` `INV-EDP-14..15`), `SPEC-088` (§6 `INV-13..16`), `SPEC-066` (§5.2) y `SPEC-140` (`v2.0`).
2. **Paridad 1:1 en PDF ITS:** Recolección multi-operador/conductor/rigger con `.filter(...)` deduplicado y Regla Cero Huérfanos en `itsController.js` e `itsPdfService.js`.
3. **Restauración de Glosas y Horas en EDP + Saneamiento SQL:** Prioridad de `conciliacion.detalles_pdf` frente a filas placeholder `1.00 GL`, renderizado de `concepto` + `subtitulo` y `${hrs} hrs` en `edpPdfService.js`, y script de remediación atómica sobre `tedp_estado_pago_detalle`.
4. **Folio Único `REP-{OT}-D{Día}`:** Homologación total en PDFs, Visor Web, ITS y normalización SQL en `tits_jornada_detalle`.
5. **Doble Candado Independiente + Sync ITS:** Separación `candado_comercial_edp` vs `candado_costos_its` (`CONCLUIDO`/`APROBADO`/`RECIBIDO_CONTABILIDAD`), permitiendo guardar Sección 3 RRHH con PIN FES y sincronizando transaccionalmente `tits_costo_operacional` y `tits_informe_termino`.
6. **Edición de Fechas:** Habilitada en `ModalVisorReport.vue` (con reenumeración segura `1..N`) y en `ModalCaratulaEDP.vue` (`PUT /api/operaciones/edp/:id_edp/fechas` sin desfase UTC).
7. **Rollover `12 Horas` y Cruce de Medianoche:** Jornadas `< 12 horas` desde `fecha_inicio_servicio` permanecen abiertas (protegiendo turnos nocturnos `21:00 -> 08:00` con cálculo `+1 día`), mientras que jornadas `>= 12 horas` y días previos omitidos pasan a `CERRADO_POR_DEFECTO` sin bloqueo `409`.
8. **Despacho `Opt-In` Separado:** Casillas independientes `enviar_email_cliente` y `enviar_wsp_cliente` en `false` por defecto + botón manual diferido `POST /api/operaciones/report/:id/despachar-cliente`.

---

## 6. Protocolo de Respuesta y Guía al Usuario / Operador

- **Para Operadores en Terreno (PWA):** Si su turno nocturno sigue en curso (`< 12 horas` desde el inicio), al abrir la App en la mañana podrá registrar normalmente su hora de término y firma del supervisor. Si un día anterior no se ingresó o superó las 12 horas sin cierre, la App avanzará automáticamente al día actual sin bloqueos.
- **Para Control de Gestión / PMO y Operaciones:**
  - Pueden editar y firmar con PIN FES las horas faena/flete y viáticos de la Sección 3 del Report Diario incluso después de emitido el EDP al cliente (mientras Contabilidad no haya cerrado el ITS), actualizándose automáticamente el ITS.
  - Al validar reportes en horario nocturno o domingo, ningún correo ni WhatsApp saldrá al cliente a menos que marquen explícitamente la casilla correspondiente o usen el botón `Enviar copia al Cliente` en horario hábil.

---

## 7. Lecciones Aprendidas y Acciones Preventivas

1. **Separación Estricta de Candados por Proceso Aguas Abajo:** Nunca bloquear atributos internos de costos/RRHH con un candado comercial de facturación al cliente cuando ambos procesos tienen cierres asíncronos.
2. **Prohibición de Placeholders Genéricos en Migraciones Financieras:** Todo backfill relacional de documentos de cobro debe invocar el motor canónico de valorización para materializar las líneas comerciales reales y nunca textos genéricos `1.00 GL`.
3. **Evaluación de Turnos por Ventana Horaria Real (`12h`) y No por Reloj `00:00`:** En operaciones industriales continuas o nocturnas, las transiciones automáticas deben medirse desde `fecha_inicio_servicio` soportando nativamente el cruce de medianoche (`+24h`).
