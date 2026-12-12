# 🔧 SPEC 67 — MANTENIMIENTO DE FLOTA ENTERPRISE (OTs de Taller, Hallazgos, Pautas, Liberación y PWA Taller)

> **Estado:** ✅ APROBADA (Autorización explícita del usuario 10-Oct-2026, Opción B).
> **Supersede:** Spec 48 §6, §7, §9, §10, §11, §12 y §14 (dominio Mantenimiento). **Spec 48 queda vigente solo para Inventario WMS-Lite.**
> **Esquema:** `sch_leangsp` (DEV). Producción fuera de alcance de esta spec.
> **Fuente de buenas prácticas:** Informe del asesor `maintenance_senior_advisor` (ISO 55000, ISO 14224, EN 13306/15341, SMRP, ASME B30.5, ISO 9927-1, Ley 16.744, DS 40, DS 594).

---

## 0. Principios inmutables

1. **Segregación de dominios (se mantiene Spec 48 §1.0):** OT de Mantenimiento (`tmnt_ot`, folio `MNT-YYMM-XXX`, costo interno) ≠ OT Comercial (`tpry_*`, ingreso). Solo la *reportería* puede cruzar costo vs ingreso; nunca se mezclan tablas ni flujos.
2. **Cero datos falsos:** prohibido mock, valores por defecto de equipo, fallback local silencioso, certificación ficticia o PIN fijo. Si la API falla → error visible, nada se registra.
3. **El código y la BD real mandan:** los nombres de columna de esta spec son los que usa hoy `mantenimientoModel.js` (`numero_ot`, `descripcion_falla`, `fecha_creacion`, `tmnt_ot_actividad.descripcion`, `tmnt_ot_hh.horas/tarifa`, `tmnt_ot_servicio_ext.costo/numero_documento_compra`, `id_actividad`, `id_hh`, `id_servicio_ext`, `id_cierre`). El paso 1 (consulta de solo lectura en DEV) confirma el DDL antes de migrar; toda migración es idempotente (`IF NOT EXISTS`).
4. **Reutilización obligatoria (sin servicios paralelos):**
   - Autenticación: `src/middleware/authMiddleware.js` → `verifyToken` (inyecta `req.user` con `id_user`, `id_empresa`, `roles[]` desde `tsec_user_roles`/`tsec_roles.name_rol`).
   - PIN: Firma Electrónica Simple existente, `tsec_users.pass_hash_fes` (SHA-256 de PIN 4 dígitos), mismo algoritmo que `reportDiarioController.js` L1292-1317.
   - Notificaciones: `src/services/notificacionService.js` (EMAIL + WHATSAPP, deep links, `tnot_notification_log`).
   - Checklists: motor de surveys `tsrv_templates` / `tsrv_survey` con tipos de atributo verificados en Template 79: `textField`, `comboBox`, `photoCapture`, `matrizCheck`.
   - Certificaciones de equipo: documentación existente `TEQU_DOCUMENTACION_EQUIPO` (no se crea tabla nueva de certificados; paso 1 verifica columna de vencimiento).
   - Scheduler: patrón `setInterval` ya usado en `index.js` para `slaAuditorService`.

---

## 1. Roles (RBAC estándar LeanGlobal, `tsec_roles.name_rol`)

| Rol | Persona | Permisos |
|---|---|---|
| `GSP_TALLER_PROG` | **Jefe de Taller** | Abrir/planificar/asignar OTs, programar, gestionar backlog, registrar avisos, decidir hallazgos C2–C4, editar parámetros y pautas, ver costos y KPIs, anular OT ABIERTA sin consumos. |
| `GSP_TALLER_APROB` | **Supervisor** | Todo lo de PROG + decidir hallazgos **C1**, cerrar/liberar OT con PIN FES, definir estado resultante del equipo (incl. FUERA_DE_SERVICIO), anular OT con consumos. |
| `GSP_TALLER_EJEC` | **Mecánico** | Ver sus OTs, completar checklists PRE/POST, avanzar actividades, registrar HH propias, registrar hallazgos con foto, registrar materiales **sin costo**, firmar. **No ve costos.** |

- Roles administradores globales existentes de la plataforma conservan acceso total (lectura de KPIs).
- Regla de segregación: quien **cierra/libera** (APROB) debe ser **distinto** de quien registró la última actividad completada. Si es la misma persona → HTTP 422 `SEGREGACION_FUNCIONES`.
- Si un usuario no tiene ninguno de estos roles → HTTP 403 en `/api/mantenimiento/*`.

---

## 2. Parámetros (`tmnt_parametro`, editables por Jefe de Taller)

| Clave | Valor inicial | Uso |
|---|---|---|
| `capacidad_mecanicos` | **5** | Backlog en semanas |
| `capacidad_horas_dia` | **8** | Backlog en semanas |
| `capacidad_dias_semana` | **5** | Backlog en semanas |
| `factor_disponibilidad_hh` | 0.85 | Capacidad efectiva = 5 × 8 × 5 × 0.85 = **170 h/semana** |
| `tarifa_hh_default` | **15000** (provisional) | Precarga tarifa al imputar HH (editable por PROG/APROB) |
| `umbral_costo_ot_clp` | **2000000** | Notificación de cierre sobre umbral |
| `pm_ventana_proxima_pct` | 10 | Pauta "PRÓXIMA" si faltan ≤ 10 % del intervalo base (25 h) |
| `ot_envejecida_dias_correctiva` | 7 | Aging / notificación |
| `ot_envejecida_dias_espera_repuestos` | 3 | Aging / notificación |
| `ot_envejecida_dias_general` | 15 | Aging / notificación |
| `cert_alerta_dias` | `60,30,15,7` | Alertas de certificación |

---

## 3. Modelo de datos

### 3.1 `tmnt_ot` (ALTER ADD COLUMN IF NOT EXISTS)
| Columna | Tipo | Regla |
|---|---|---|
| `prioridad` | SMALLINT NOT NULL DEFAULT 3 CHECK (1..4) | 1 Emergencia (<4 h) · 2 Urgente (<24 h) · 3 Programable (<7 d) · 4 Oportunidad |
| `equipo_detenido` | BOOLEAN NOT NULL DEFAULT false | Obligatorio informar en CORRECTIVO |
| `fecha_hora_detencion` | TIMESTAMPTZ NULL | Requerido si `equipo_detenido=true` |
| `fecha_hora_liberacion` | TIMESTAMPTZ NULL | Se fija al cerrar con liberación |
| `sistema_falla` | VARCHAR(3) NULL CHECK (catálogo §5.1) | Obligatorio al cerrar CORRECTIVO |
| `modo_falla` | VARCHAR(25) NULL CHECK (catálogo §5.2) | Obligatorio al cerrar CORRECTIVO |
| `causa_falla` | VARCHAR(25) NULL CHECK (catálogo §5.3) | Obligatorio al cerrar CORRECTIVO |
| `codigo_pauta` | VARCHAR(10) NULL CHECK ('PM250','PM500','PM1000','PM2000','ANUAL') | Obligatorio si PREVENTIVO |
| `id_aviso_origen` | BIGINT NULL FK `tmnt_aviso` | OT generada desde aviso |
| `id_hallazgo_origen` | BIGINT NULL FK `tmnt_hallazgo` | OT derivada de hallazgo |
| `motivo_anulacion` | TEXT NULL | Obligatorio si ANULADA |
| `id_user_creador` | BIGINT NULL | Desde token |
| `estado` | CHECK ampliado | `ABIERTA`,`EN_PROCESO`,`ESPERA_REPUESTOS`,`CERRADA`,`ANULADA` |
| Índice | UNIQUE (`id_empresa`,`numero_ot`) | Si no existe |

### 3.2 `tmnt_ot_cierre` (ALTER ADD COLUMN IF NOT EXISTS)
`id_user_cierre BIGINT`, `diagnostico_final TEXT NOT NULL`, `estado_equipo_resultante VARCHAR(30) CHECK ('OPERATIVO','OPERATIVO_CON_RESTRICCION','FUERA_DE_SERVICIO')`, `restriccion_texto TEXT`, `requiere_recertificacion BOOLEAN DEFAULT false`, `checklist_liberacion JSONB`, `id_survey_post BIGINT NULL`. Columnas existentes se conservan (`usuario_cierre` pasa a guardar el nombre real del token; `observacion_final` recibe el diagnóstico).

### 3.3 `tmnt_ot_hh` / `tmnt_ot_repuesto` / `tmnt_ot_actividad` (ALTER)
- `tmnt_ot_hh.id_tecnico BIGINT NULL` (FK lógica `tsec_users`); `nombre_tecnico` se llena desde el usuario. `rut_tecnico` desde `tsec_users.rut`.
- `tmnt_ot_repuesto.id_user_registro BIGINT NULL`; si lo registra un EJEC, `costo_unitario` queda 0 y `pendiente_valorizar=true` (nueva col BOOLEAN DEFAULT false) hasta que PROG/APROB lo valorice. **No se puede cerrar con materiales pendientes de valorizar** (`MATERIAL_SIN_VALORIZAR`).
- `tmnt_ot_actividad.id_user_completa BIGINT NULL`, `fecha_inicio` (si no existe), `foto_url TEXT NULL`.

### 3.4 `tequ_equipo` (ALTER, compatibilidad con módulos existentes)
- **No se alteran los valores actuales de `tequ_equipo.estado`** (`OPERATIVO`, `EN_MANTENCION`, `DISPONIBLE`) usados por Asignación/Operaciones.
- Nuevas: `estado_mnt VARCHAR(30) DEFAULT 'OPERATIVO' CHECK ('OPERATIVO','OPERATIVO_CON_RESTRICCION','EN_MANTENCION','FUERA_DE_SERVICIO')`, `restriccion_operacion TEXT NULL`.
- Mapeo: `FUERA_DE_SERVICIO` o `EN_MANTENCION` ⇒ `estado='EN_MANTENCION'` (queda excluido de asignación); `OPERATIVO` u `OPERATIVO_CON_RESTRICCION` ⇒ `estado='OPERATIVO'`. La restricción se muestra en la ficha del equipo.
- El equipo pasa a `EN_MANTENCION` cuando la OT pasa a `EN_PROCESO` o si `equipo_detenido=true` al abrir (no al crear una OT programada a futuro).

### 3.5 Tablas nuevas (CREATE TABLE IF NOT EXISTS)

**`tmnt_hallazgo`**: `id_hallazgo BIGSERIAL PK`, `id_empresa`, `id_equipo`, `id_ot_origen` (FK tmnt_ot), `sistema` (§5.1), `componente VARCHAR(150)`, `modo_falla` (§5.2), `descripcion TEXT`, `criticidad ('C1','C2','C3','C4')`, `afecta_izaje BOOLEAN`, `fotos JSONB` (≥1 URL), `decision ('RESUELTO_EN_OT','OT_DERIVADA','BACKLOG','RESTRICCION_OPERACION','FUERA_DE_SERVICIO')`, `restriccion_texto`, `id_ot_derivada`, `fecha_limite DATE`, `requiere_recertificacion BOOLEAN DEFAULT false`, `estado ('ABIERTO','EN_GESTION','CERRADO','DESCARTADO') DEFAULT 'ABIERTO'`, `id_user_reporta`, `fecha_registro`, `id_user_decide`, `fecha_decision`, `id_user_cierra`, `fecha_cierre`, `foto_cierre`, `motivo_descarte`.

**`tmnt_aviso`** (avisos de avería reales, reemplaza el mock): `id_aviso BIGSERIAL PK`, `id_empresa`, `folio_aviso` (`AV-YYMM-XXX`), `id_equipo`, `ubicacion TEXT`, `criticidad ('PARADA_MAQUINA','DEGRADADO','OBSERVACION')`, `descripcion TEXT`, `horometro NUMERIC`, `fotos JSONB`, `id_user_reporta`, `fecha_reporte`, `estado ('PENDIENTE','CON_OT','DESCARTADO')`, `id_ot`, `motivo_descarte`.

**`tmnt_pauta_tarea`** (plantillas de tareas por pauta, genéricas iniciales para ajuste de Jorge): `id_pauta_tarea BIGSERIAL PK`, `id_empresa`, `codigo_pauta`, `familia_equipo VARCHAR(50) DEFAULT 'GENERICA'`, `descripcion`, `horas_estimadas`, `orden`, `activo`.

**`tmnt_ot_estado_log`**: `id_log BIGSERIAL PK`, `id_ot`, `estado_anterior`, `estado_nuevo`, `id_user`, `motivo`, `fecha`.

**`tmnt_ot_survey`**: `id_ot_survey BIGSERIAL PK`, `id_ot`, `id_survey` (FK lógica `tsrv_survey`), `tipo ('PRE','POST')`, `estado_resultado`, `fecha`. UNIQUE (`id_ot`,`tipo`).

**`tmnt_parametro`**: `id_empresa`, `clave`, `valor TEXT`, `fecha_actualizacion`, `id_user`. PK (`id_empresa`,`clave`).

---

## 4. Máquina de estados de la OT

```mermaid
stateDiagram-v2
    [*] --> ABIERTA : POST /ots
    ABIERTA --> EN_PROCESO : Checklist PRE completo (o primera actividad iniciada tras PRE)
    EN_PROCESO --> ESPERA_REPUESTOS : PROG/APROB con motivo
    ESPERA_REPUESTOS --> EN_PROCESO : PROG/APROB
    EN_PROCESO --> CERRADA : POST /cerrar (gates §6 + PIN FES APROB)
    ABIERTA --> ANULADA : PROG sin consumos / APROB con consumos (motivo obligatorio)
    EN_PROCESO --> ANULADA : APROB (motivo obligatorio)
```
- Toda transición se registra en `tmnt_ot_estado_log`.
- `CERRADA` y `ANULADA` son **inmutables**: cualquier POST/PUT/DELETE sobre actividades, materiales, HH, servicios, hallazgos de esa OT → HTTP 422 `OT_CERRADA_INMUTABLE`.
- `ANULADA` se excluye de todos los KPIs.

---

## 5. Taxonomía de fallas (ISO 14224 simplificada para grúas)

**5.1 Sistema:** `MOT` Motor/tren potencia · `TRA` Transmisión/ejes/dirección · `FRE` Frenos · `HID` Hidráulico · `PLU` Pluma/telescópico/plumín · `IZA` Izaje (winche, tambor, freno winche, cable, poleas, gancho) · `GIR` Giro · `EST` Estabilizadores · `ELE` Eléctrico/electrónico · `SEG` Dispositivos de seguridad (LMI/PAT, anti-two-block, fines de carrera, alarmas) · `CHA` Chasis/cabina · `NEU` Neumáticos · `OTR` Otros.

**5.2 Modo:** `FUGA`, `ROTURA_FISURA`, `DESGASTE`, `DEFORMACION`, `CORROSION`, `FALLA_ELECTRICA`, `INDICACION_ERRONEA`, `RUIDO_VIBRACION`, `SOBRECALENTAMIENTO`, `NO_OPERA`, `OPERACION_ERRATICA`, `OTRO`.

**5.3 Causa (solo cierre CORRECTIVO):** `DESGASTE_NORMAL`, `FALTA_MANTENIMIENTO`, `OPERACION_INCORRECTA`, `DEFECTO_MATERIAL`, `MONTAJE_INCORRECTO`, `CONTAMINACION`, `DANO_EXTERNO`, `DESCONOCIDA`.

---

## 6. Reglas duras (HTTP 422 salvo indicación)

| Código | Regla |
|---|---|
| `EQUIPO_CON_OT_ACTIVA` | No se abre OT si el equipo tiene otra OT en `ABIERTA`/`EN_PROCESO`/`ESPERA_REPUESTOS`. |
| `EQUIPO_REQUERIDO` | `id_equipo` obligatorio y debe pertenecer a `req.user.id_empresa`. |
| `PAUTA_REQUERIDA` | PREVENTIVO exige `codigo_pauta`. |
| `DETENCION_REQUERIDA` | CORRECTIVO exige `equipo_detenido` explícito; si true, `fecha_hora_detencion`. |
| `OT_CERRADA_INMUTABLE` | Ver §4. |
| `PRE_CHECKLIST_REQUERIDO` | No pasa a EN_PROCESO sin survey PRE vinculado y completo. |
| `OT_CON_ACTIVIDADES_PENDIENTES` | No cierra con actividades ≠ COMPLETADA. **Se elimina `forzar_cierre`.** |
| `HALLAZGO_SIN_DECISION` | No cierra con hallazgos `ABIERTO` sin decisión. |
| `HALLAZGO_CRITICO_ABIERTO` | No se libera como OPERATIVO/CON_RESTRICCION si existe hallazgo C1 sin cerrar en el equipo. C1 solo admite `RESUELTO_EN_OT` o `FUERA_DE_SERVICIO`. |
| `MATERIAL_SIN_VALORIZAR` | No cierra con materiales `pendiente_valorizar=true`. |
| `POST_CHECKLIST_REQUERIDO` | No cierra sin survey POST vinculado y completo. |
| `CAUSA_FALLA_REQUERIDA` | CORRECTIVO exige sistema, modo y causa al cerrar. |
| `HOROMETRO_INVALIDO` | `horometro_cierre` obligatorio y ≥ `horometro_inicio`. |
| `RESTRICCION_REQUERIDA` | `OPERATIVO_CON_RESTRICCION` exige `restriccion_texto`. |
| `RECERTIFICACION_PENDIENTE` | Si `requiere_recertificacion=true`, el estado resultante se fuerza a `FUERA_DE_SERVICIO` (motivo "Pendiente certificación"). |
| `SEGREGACION_FUNCIONES` | §1. |
| `PIN_INVALIDO` (401) / `PIN_NO_ENROLADO` (400) | Validación FES contra `pass_hash_fes` del **usuario autenticado** con rol APROB. |
| 403 `ROL_NO_AUTORIZADO` | Acción fuera del rol (§1). |

**Criterio de re-certificación (sugerido automáticamente, confirmado por APROB):** hallazgo o falla en sistemas `PLU`, `IZA`, `GIR`, `EST`, `SEG` con componente portante o dispositivo de seguridad intervenido, o incidente (sobrecarga, volcamiento, golpe estructural).

---

## 7. Hallazgos — flujo y matriz

1. EJEC registra (foto ≥1, sistema, componente, modo, criticidad propuesta, `afecta_izaje`).
2. PROG (C2–C4) o APROB (C1) confirma criticidad y decide (`decision`). Quien decide ≠ quien reporta.
3. Efectos de la decisión:
   - `RESUELTO_EN_OT` → crea actividad en la OT actual vinculada al hallazgo; el hallazgo se cierra al completarse la actividad (foto de cierre).
   - `OT_DERIVADA` → crea OT CORRECTIVA con `id_hallazgo_origen` (respeta `EQUIPO_CON_OT_ACTIVA`: si la OT origen sigue abierta, la derivada queda creada en `ABIERTA` con `fecha_programada` posterior y se valida al cierre de la origen — **excepción explícita**: OT derivada de hallazgo no bloquea por la OT origen).
   - `BACKLOG` → `fecha_limite` obligatoria; prohibido en C1.
   - `RESTRICCION_OPERACION` → `restriccion_texto` obligatorio; se aplica al equipo al cerrar; prohibido en C1.
   - `FUERA_DE_SERVICIO` → equipo `estado_mnt=FUERA_DE_SERVICIO` inmediato.

| Nivel | Criterio | Decisiones permitidas | Plazo | Notificación |
|---|---|---|---|---|
| **C1** | Riesgo a personas / integridad de izaje / incumplimiento legal | RESUELTO_EN_OT, FUERA_DE_SERVICIO | Inmediato | WhatsApp + email a Jefe de Taller y Supervisor |
| **C2** | Afecta función, puede escalar | RESUELTO_EN_OT, OT_DERIVADA, RESTRICCION_OPERACION | ≤ 72 h | Email + in-app Jefe de Taller |
| **C3** | Degradación sin impacto inmediato | Todas excepto FUERA_DE_SERVICIO | ≤ 30 d | Digest diario |
| **C4** | Cosmético | BACKLOG, RESUELTO_EN_OT, DESCARTADO | Próxima PM | Ninguna |

---

## 8. Plan preventivo cíclico (genérico, ajustable por Jorge)

- Último PM del equipo = `MAX(horometro_cierre)` de OTs **PREVENTIVO CERRADA** con `codigo_pauta` ≠ `ANUAL` (corrige el error actual de contar correctivas).
- Próximo hito = `(FLOOR(ultimo_pm / 250) + 1) × 250`. Código de pauta del hito = mayor de {2000, 1000, 500, 250} que divida el hito.
- Estado: `VENCIDA` si `horometro_actual ≥ hito`; `PROXIMA` si `hito − horometro_actual ≤ 25`; `AL_DIA` en otro caso; `SIN_DATO` si no hay horómetro.
- `ANUAL`: `VENCIDA` si no hay PREVENTIVO `ANUAL` cerrada en 365 días; `PROXIMA` si faltan ≤ 30 días.
- Horómetro actual = `MAX(último horometro_termino de tedp_reporte_avance, último horometro_cierre de tmnt_ot)` del equipo.
- Al abrir PREVENTIVO, se inyectan tareas de `tmnt_pauta_tarea` de la pauta **y de las pautas menores** (PM500 incluye PM250, etc.).

**Tareas genéricas iniciales (seed):**
- **PM250:** cambio aceite motor y filtro; filtro combustible y drenaje separador de agua; engrase general (pluma, pasadores, corona de giro); inspección visual de fugas hidráulicas; inspección de cable, poleas y gancho; verificación LMI/PAT y anti-two-block; niveles (refrigerante, hidráulico, reductores).
- **PM500 (+PM250):** filtros de aire primario; filtros de retorno hidráulico; aceite de reductores de winche y giro (revisión/relleno); torque pernos de corona de giro; inspección de frenos del carrier.
- **PM1000 (+PM500):** aceite de transmisión y diferenciales; filtro de aire secundario; muestra de aceite hidráulico para análisis; inspección de desgaste de telescópicos y patines; baterías y sistema de carga.
- **PM2000 (+PM1000):** cambio aceite hidráulico y respiraderos; aceite de reductores de winche y giro; inspección estructural detallada de pluma y soldaduras; calibración de LMI/PAT.
- **ANUAL:** inspección estructural completa y preparación para certificación de tercero; revisión de documentación del equipo.

---

## 9. Checklists PRE y POST (motor de surveys)

- Templates nuevos en `tsrv_templates` (id_empresa 9, mismo `id_flow_tmpl` que Template 79, a confirmar en paso 1): `TMPL-GSP-MNT-PRE` y `TMPL-GSP-MNT-POST`, con tipos ya existentes (`textField`, `comboBox`, `photoCapture`, `matrizCheck`).
- **PRE (recepción y seguridad):** OT/patente; horómetro + foto display; fotos condición inicial; pluma recogida/apoyada, sin carga, estabilizadores recogidos; motor detenido, llave retirada, freno y cuñas; LOTO por mecánico; energía cero verificada (hidráulica/acumuladores, eléctrica, potencial); AST/ART firmado; permisos especiales (altura/caliente/confinado: SI/NO/N/A); EPP; herramientas y elementos de levante con código de color.
- **POST (liberación):** torque de pernos intervenidos; niveles y sin fugas tras presurizar; guardas reinstaladas; orden, limpieza y residuos peligrosos; retiro de LOTO; prueba funcional sin carga de todos los movimientos y frenos; LMI/PAT, anti-two-block, fines de carrera, mínimo 2 vueltas de cable, indicadores, alarmas/luces; cable inspeccionado si se intervino; horómetro final + foto; fotos post.
- Respuesta "MALO/NO" en ítems de seguridad del POST ⇒ el survey queda `CON_OBSERVACIONES` y bloquea el cierre (`POST_CHECKLIST_REQUERIDO`) hasta registrar hallazgo y decisión.
- El cierre en consola muestra el resumen del POST y exige además: estado resultante, diagnóstico, horómetro de cierre, (CORRECTIVO) sistema/modo/causa, re-certificación SI/NO, PIN FES. `checklist_liberacion` guarda el snapshot.

---

## 10. KPIs (`GET /api/mantenimiento/kpis?desde&hasta&id_equipo`, calculados en SQL; excluye ANULADA)

| KPI | Fórmula |
|---|---|
| Disponibilidad mecánica | (HC − HD) / HC; HC = días × 24 × N° equipos activos; HD = Σ horas de OTs con equipo detenido (`fecha_hora_detencion`→`fecha_hora_liberacion`, fallback `fecha_creacion`→`fecha_cierre_real`/now) recortadas al período |
| Disponibilidad instantánea | equipos con `estado_mnt` ∈ (OPERATIVO, OPERATIVO_CON_RESTRICCION) / equipos activos |
| Fuera de servicio | N° equipos `estado_mnt=FUERA_DE_SERVICIO` |
| Pautas vencidas / próximas | Conteo según §8 |
| Backlog (h y semanas) | Σ `horas_estimadas` actividades ≠ COMPLETADA en OTs abiertas / 170 |
| OTs > 7 días | Conteo por tipo y tramo (0–2, 3–7, 8–15, 16–30, >30) |
| Costo del mes | Σ materiales + HH + servicios de OTs cerradas en el período (desglosado) |
| % Preventivo | HH (PREVENTIVO+PREDICTIVO) / HH totales |
| MTTR (MDT) | Σ (liberación − detención) de CORRECTIVAS cerradas con detención / N° |
| MTBF | HO / N° fallas (CORRECTIVO con `equipo_detenido=true`); HO desde `tedp_reporte_avance` |
| Reincidencia | CORRECTIVAS del mismo equipo y mismo `sistema_falla` abiertas ≤ 30 d tras otra / total CORRECTIVAS |
| Cumplimiento de programa | OTs cerradas ≤ fin de semana de `fecha_programada` / OTs programadas en la semana |
| Precisión estimación | Σ HH reales / Σ horas estimadas (OTs cerradas) |
| Costo por hora operada | Costo período / HO período, por equipo |
| Calidad del dato | % CORRECTIVAS cerradas con sistema+modo+causa |
| Hallazgos abiertos por criticidad | Conteo C1–C4 |
| Certificaciones por vencer | Desde `TEQU_DOCUMENTACION_EQUIPO` (≤ 60 d / vencidas) |

---

## 11. Notificaciones (vía `notificacionService`, log en `tnot_notification_log`)

- Destinatarios = usuarios activos con el rol indicado en la empresa (email y teléfono de `tsec_users`; columna de teléfono confirmada en paso 1). Sin teléfono → solo email.
- Deduplicación: mismo evento + entidad + destinatario no se repite en 24 h (consulta a `tnot_notification_log`). Silencio 21:00–07:00 (America/Santiago) excepto eventos críticos.
- Scheduler: `setInterval` cada 15 min en `index.js` invocando `mantenimientoAlertasService.auditar()`; digest diario 07:30.

| Evento | Disparador | Rol destinatario | Canal |
|---|---|---|---|
| `MNT_HALLAZGO_C1` | Registro de hallazgo C1 | Jefe de Taller, Supervisor | WhatsApp + Email (crítico) |
| `MNT_EQUIPO_FUERA_SERVICIO` | Cambio a FUERA_DE_SERVICIO | Jefe de Taller, Supervisor | WhatsApp + Email (crítico) |
| `MNT_AVISO_PARADA` | Aviso `PARADA_MAQUINA` | Jefe de Taller, Supervisor | WhatsApp + Email (crítico) |
| `MNT_OT_ASIGNADA` | `id_tecnico_responsable` asignado | Mecánico asignado | WhatsApp (+ deep link PWA) |
| `MNT_OT_LISTA_CIERRE` | Actividades completas + POST completo | Supervisor | WhatsApp |
| `MNT_PM_VENCIDA` | Pauta VENCIDA (1×/día) | Jefe de Taller | Email; WhatsApp si > +10 % |
| `MNT_PM_PROXIMA` | Pauta PRÓXIMA | Jefe de Taller | Digest diario email |
| `MNT_OT_ENVEJECIDA` | Umbrales §2 | Jefe de Taller | Digest diario email |
| `MNT_CERT_POR_VENCER` | 60/30/15/7 d y vencida | Jefe de Taller, Supervisor | Email; WhatsApp ≤ 7 d |
| `MNT_CIERRE_SOBRE_UMBRAL` | Costo OT > $2.000.000 | Supervisor | Email |
| `MNT_EQUIPO_LIBERADO` | Cierre con liberación | Jefe de Taller | Email |

- Deep links: Web `{TENANT_BASE_URL_WEB}/mantenimiento?id_ot={id}` y `/mantenimiento/equipo/{id_equipo}`; PWA `{TENANT_BASE_URL_PWA}/taller/ot/{id_ot}` (formato exacto según `notificacionService` existente).
- En DEV los mensajes WhatsApp llevan prefijo `[DEV]` (comportamiento ya existente en el servicio).

---

## 12. API REST `/api/mantenimiento` (todas con `verifyToken`; `id_empresa` SOLO desde `req.user`)

| Método | Ruta | Rol mínimo |
|---|---|---|
| GET | `/ots` (filtros tipo, estado, prioridad, id_equipo, search) | EJEC (solo asignadas) / PROG |
| GET | `/ots/:id` (sin costos para EJEC) | EJEC / PROG |
| POST | `/ots` | PROG |
| PUT | `/ots/:id` (planificación: prioridad, técnico, fecha_programada, descripción) | PROG |
| POST | `/ots/:id/transicion` `{estado, motivo}` | PROG (ANULADA según §4) |
| POST | `/ots/:id/cerrar` | APROB |
| POST/PUT/DELETE | `/ots/:id/actividades[/:idActividad]` | EJEC (estado) / PROG (crear/eliminar) |
| POST/PUT/DELETE | `/ots/:id/materiales[/:idRepuesto]` (PUT = valorizar) | EJEC registra / PROG valoriza y elimina |
| POST/DELETE | `/ots/:id/hh[/:idHh]` | EJEC (propias) / PROG |
| POST/DELETE | `/ots/:id/servicios-externos[/:idServicioExt]` | PROG |
| GET/POST | `/ots/:id/hallazgos` · PUT `/hallazgos/:id/decision` · PUT `/hallazgos/:id/cerrar` | EJEC registra / PROG-APROB decide |
| GET | `/hallazgos` (backlog global) | PROG |
| GET/POST | `/avisos` · POST `/avisos/:id/generar-ot` · PUT `/avisos/:id/descartar` | EJEC registra / PROG gestiona |
| POST | `/ots/:id/checklist` `{tipo, id_survey}` (vincula survey PRE/POST) | EJEC |
| GET | `/flota/radar` (estado_mnt, pauta §8, OT activa, certificación real, hallazgos abiertos) | PROG |
| GET | `/equipos/:id/hoja-vida` | PROG |
| GET | `/kpis` | PROG |
| GET/PUT | `/parametros` · GET/POST/PUT `/pautas-tareas` | PROG |
| GET | `/tecnicos` (usuarios con rol EJEC) | PROG |

Rutas antiguas (`/actividades/:id/estado`, `/materiales/:id`, `/hh/:id`, `/servicios-externos/:id`) se reemplazan por las anidadas con validación de empresa + estado de OT.

---

## 13. Consola web (corporativa)

**Eliminar:** banner "Regla de Dominio", badge "GSP ENTERPRISE", emojis, numeración de pestañas, "Estado FSM", badges "Fase 1", `animate-pulse`, gradientes, `hover:scale`, exceso de `font-black/uppercase/font-mono`, "PIN de prueba", todos los mocks y fallbacks.
**Estilo:** colores solo semánticos (rojo FS/crítico/vencido · ámbar alerta/restricción/espera · verde operativo/al día · azul en proceso · gris cerrada/anulada); tipo de mantención con badge neutro + icono lucide; cifras `tabular-nums` alineadas a la derecha; `font-mono` solo folios/patentes; tablas compactas con encabezado fijo, paginación y exportar Excel; estados vacíos y de error explícitos.

**Estructura `/mantenimiento`:** pestañas **Resumen · Órdenes de trabajo · Flota y pautas · Avisos · Hallazgos y backlog · Parámetros** (Parámetros solo PROG).
- **Resumen:** 6 tarjetas (Disponibilidad, Fuera de servicio, Pautas vencidas, Backlog semanas, OTs > 7 d, Costo del mes) con variación vs período anterior; lista "Requiere atención" (C1 abiertos, detenidos, vencidas, certificaciones ≤ 30 d, OTs envejecidas); distribución de estado de flota; Top 10 equipos por costo y por horas detenidas; tabla de KPIs secundarios.
- **OTs:** tabla (Folio, Equipo, Tipo, Pauta, Prioridad, Estado, Técnico, Avance, Antigüedad, Costo) + vista Kanban opcional.
- **Ficha OT:** cabecera fija (estado, equipo, prioridad, técnico, costo acumulado, acciones según rol) y secciones: Checklist PRE · Actividades · Hallazgos · Materiales · Mano de obra · Servicios externos · Checklist POST · Cierre y liberación.
- **Modal Nueva OT:** equipo obligatorio (buscador, sin valor por defecto), tipo, pauta (PREVENTIVO), prioridad, equipo detenido + fecha/hora (CORRECTIVO), horómetro (precargado del radar, editable), descripción, técnico responsable, fecha programada.
- **Modal Cierre:** resumen de costos, resumen POST, gates en vivo (✓/✗ por regla §6), estado resultante, restricción, diagnóstico, horómetro, sistema/modo/causa (CORRECTIVO), re-certificación, PIN FES.
- **Hoja de vida `/mantenimiento/equipo/:id`:** cabecera (patente, modelo, capacidad, estado_mnt + restricción, horómetro, próxima pauta, certificación real), pestañas Historial OTs · Costos (mensual y CLP/h) · Fallas por sistema (Pareto) · Hallazgos · Documentos/Certificados.

---

## 14. PWA Taller (`/taller`, rol `GSP_TALLER_EJEC`)

- **Mis OTs** (asignadas, ordenadas por prioridad) y **escaneo QR** del equipo (QR de flota existente) → abre OT activa del equipo o permite **registrar aviso**.
- **Ficha OT móvil:** iniciar checklist PRE (survey) → actividades (iniciar/completar con observación y foto) → registrar HH propias → registrar material (sin costo) → registrar hallazgo con cámara → checklist POST → firma técnico.
- **Offline:** cola en IndexedDB con `client_uuid` (idempotencia en backend por columna `client_uuid` UNIQUE en actividades/HH/materiales/hallazgos/avisos), fotos comprimidas (≤1600 px, JPEG 0.7), indicador "pendiente de sincronizar". Se reutiliza el mecanismo offline existente de la PWA si aplica (verificar en implementación).

---

## 15. Archivos a intervenir (orden de ejecución)

| # | Archivo | Acción |
|---|---|---|
| 0 | `.agents/specs/67_mantenimiento_enterprise_spec.md` | Crear (este documento aprobado) |
| 1 | Consulta solo lectura DDL DEV (`tmnt_*`, `tequ_equipo`, `TEQU_DOCUMENTACION_EQUIPO`, `tsec_users`, `tsec_roles`, `tsrv_templates` id 79) | SSH/BD lectura |
| 2 | `ejecucion/bd/20261010_mnt_enterprise.sql` | Crear + ejecutar en DEV (idempotente) |
| 3 | `ejecucion/bd/seed_mnt_enterprise.sql` (roles, parámetros, pautas, templates PRE/POST) | Crear + ejecutar en DEV |
| 4 | `backend_remoto/src/models/mantenimientoModel.js` | Reescribir |
| 5 | `backend_remoto/src/controllers/mantenimientoController.js` | Reescribir |
| 6 | `backend_remoto/src/routes/mantenimientoRoutes.js` | Reescribir (verifyToken + RBAC) |
| 7 | `backend_remoto/src/services/mantenimientoAlertasService.js` | Crear |
| 8 | `backend_remoto/index.js` | Agregar scheduler (bloque acotado) |
| 9 | `frontend/src/views/MantenimientoView.vue` | Reescribir |
| 10 | `frontend/src/views/mantenimiento/*.vue` (FichaOt, ModalNuevaOt, ModalCierre, HojaVidaEquipo, KpiResumen) | Crear |
| 11 | `frontend/src/router/index.js` | Agregar ruta hoja de vida |
| 12 | `pwa/src/views/taller/*.vue` + `pwa/src/router/index.js` | Crear / agregar rutas |
| 13 | Build frontend y PWA (0 errores), `git pull` + `pm2 restart 10` DEV, pruebas E2E §16 | Verificación |
| 14 | `Gestión/tareas.md`, `RELEASE_LOG.md`, `package.json`, `tcfg_backlog` | Gobernanza |

---

## 16. Verificación empírica (criterio de "terminado")

1. Llamadas sin token a `/api/mantenimiento/*` → 403.
2. Usuario EJEC no ve costos ni puede cerrar → 403.
3. Abrir OT en equipo con OT activa → 422 `EQUIPO_CON_OT_ACTIVA`.
4. Ciclo PREVENTIVO PM250 completo: PRE → actividades → material EJEC sin costo → valorización PROG → HH → POST → cierre con PIN FES real → equipo `OPERATIVO`, pauta recalculada.
5. Ciclo CORRECTIVO con hallazgo C1: intentar liberar OPERATIVO → 422 `HALLAZGO_CRITICO_ABIERTO`; decidir FUERA_DE_SERVICIO → equipo excluido de asignación; notificación WhatsApp/email registrada en `tnot_notification_log`.
6. PIN incorrecto → 401; misma persona completa y cierra → 422 `SEGREGACION_FUNCIONES`.
7. Modificar OT CERRADA → 422 `OT_CERRADA_INMUTABLE`.
8. KPIs devuelven valores coherentes con los datos de prueba.
9. PWA: escanear QR → OT → registrar hallazgo con foto offline → sincroniza sin duplicar.
10. Build Vite frontend y PWA con 0 errores; captura visual de consola y PWA.

---

## 17. Puntos abiertos (no bloquean; quedan parametrizados)

- Confirmar interpretación **5 mecánicos × 8 h × 5 días**.
- Confirmar **tarifa HH** (provisional $15.000).
- Usuarios reales para los 3 roles (enrolamiento) y teléfono para WhatsApp.
- Validación posterior de matriz C1–C4, checklists y tareas de pauta por Dayana y Jorge (ajuste por datos, sin código).


---

## 18. Actualización v1.1 (2026-12-10): Base Taller (`TAL-02` a `TAL-07`)
- **Propagación Unificada de Medidores Manuales (`TAL-05`):** En `getHojaVidaEquipo`, `getRadarFlota` y `getOtById`, `horometro_actual` respeta `e.fecha_ajuste_medidor_manual`: cuando no es `NULL`, toma `GREATEST(COALESCE(e.horometro_grua_acumulado, 0), COALESCE((SELECT MAX(GREATEST(COALESCE(rep.horometro_termino, 0), COALESCE(rep.horometro_inicio, 0))) FROM tedp_reporte_avance rep WHERE rep.id_equipo = e.id_equipo AND COALESCE(rep.estado_reporte, '') <> 'ANULADO' AND COALESCE(rep.fecha_termino_servicio, rep.fecha_registro) > e.fecha_ajuste_medidor_manual), 0))`. Ambos modales de actualización manual muestran el historial `GET /equipo/:id/medidores-log`.
- **Pautas por KM (`TAL-04`):** Se amplía `tmnt_ot.codigo_pauta` a `VARCHAR(25)` para pautas por horas (`PM*`) y por kilómetros (`PMK*`) tanto en Web (`MantenimientoView.vue`) como en PWA (`TallerHomeView.vue`), validando y mostrando `odometro_inicio` en bandeja, cabecera e impresión.
- **Edición/Eliminación E2E (`TAL-02`) y Observaciones (`TAL-06`):** `editarServicioExt` actualiza la columna canónica `descripcion_servicio` y `numero_documento_compra`. Tanto Web (`MantenimientoView.vue`, refrescando vía `recargarSelectedOt()` + `fetchRealData()`) como PWA (`TallerOtDetalleView.vue`) permiten editar y eliminar Actividades, Materiales, HH y Servicios Externos en OTs no cerradas/anuladas, así como editar `observaciones` (`PUT /ots/:id/observaciones`) e imprimirlas en `#printable-pauta-ot`.
- **Certificados de Operatividad y Mantenimiento (`TAL-03`):** La especificación base preliminar de `v1.1` queda **absorbida y reemplazada íntegramente por la §19 (`DEV-20`)** tras la inspección de las muestras oficiales entregadas por el cliente.

---

## 19. Especificación Exhaustiva `DEV-20` (v1.2 — 2026-12-11): Constancias Oficiales de Operatividad y de Mantenimiento (`LG-Storage` + `wkhtmltopdf` + Indexación Dimensional)

> **Muestras Oficiales Auditadas del Cliente:**
> 1. `Mantenimiento/Certificado Operatividad.pdf` ➔ **`CONSTANCIA DE OPERATIVIDAD`** (Modalidad `OPERATIVIDAD`).
> 2. `Mantenimiento/Certificado de mantenimiento CCCB-38.pdf` ➔ **`CONSTANCIA DE MANTENIMIENTO / NRO {correlativo}`** (Modalidad `MANTENIMIENTO`).
> **Estándares Vinculantes:** `.agents/AGENTS.md` (Art. 1, 3, 4, 5, 7, 8), `leanglobal_file_storage_standard`, `leanglobal_gestor_documental_dimensional_standard` (`SPEC-044 §9`), `gsp_pdf_and_email_standards`.

### 19.1 Diagnóstico de Brechas sobre la Implementación Preliminar (`WP-06` / `TAL-03`)
1. **Dos documentos formales distintos:** El cliente opera dos constancias diferenciadas (**Constancia de Operatividad** y **Constancia de Mantenimiento** con `NRO` correlativo visible y cuadro `Detalle Mantención`), no un certificado único genérico con checklist de sistemas.
2. **Datos del equipo incompletos en SQL previo:** `getHtmlPrintCertificadoOperabilidad` en `mantenimientoModel.js` omitía `e.numero_serie`, `e.tipo_equipo` y `cat.nombre_categoria`, requeridos en las 6 filas exactas de la tabla `Datos del Equipo:` (`Tipo`, `Patente`, `Marca`, `Modelo`, `Nro de Serie`, `Codigo Interno`).
3. **Incumplimiento previo de `LG-Storage` y `wkhtmltopdf`:** `emitirCertificadoOperabilidad` dejaba `id_doc_pdf = NULL` y abría una vista HTML con `window.print()`, sin compilar PDF A4 mediante `wkhtmltopdf`, sin escribir en `/u05/LeanDocs/GSP/{env}/certificados/{YYYY}/{MM}/{uuid}.pdf` y sin registrar el binario en `tfmg_file`.
4. **Ausencia en Gestor Documental Dimensional (`Documentos.vue`):** Las constancias emitidas no aparecían en `Dimensión 2: Flota y Equipos` (`dim-equipos`).
5. **Soporte de Rúbrica del Jefe de Mantenimiento:** La muestra `CCCB-38.pdf` incluye rúbrica manuscrita digitalizada sobre la línea de firma de `Alan Sarpi`, la cual debe almacenarse como `id_doc` en `tfmg_file` (cero Base64 en BD) e hidratarse en memoria al compilar el PDF.

---

### 19.2 Eslabón 3 — Persistencia Relacional PostgreSQL (`sch_leangsp` DEV)

> **Regla Constitucional Art. 5:** En código Node.js (`models`, `controllers`, `services`) está **PROHIBIDO** escribir prefijos de esquema (`sch_leangsp.`). El esquema solo se declara en `SET search_path TO sch_leangsp, public;` al inicio del archivo DDL de migración.

#### 19.2.1 Migración SQL Idempotente (`ejecucion/bd/20261211_dev20_certificados_operatividad_mantenimiento_dev.sql`)
1. **Secuencia correlativa para `CONSTANCIA DE MANTENIMIENTO` (`NRO XXXX`):**
   ```sql
   SET search_path TO sch_leangsp, public;

   CREATE SEQUENCE IF NOT EXISTS seq_tmnt_constancia_mant_nro START WITH 1367 INCREMENT BY 1;
   ```
   *(Inicia en `1367` para continuar inmediatamente después de la muestra real `NRO 1366` del equipo `CCCB38` / `GPT-118`).*

2. **Ampliación Relacional de `tmnt_certificado_operabilidad`:**
   ```sql
   ALTER TABLE tmnt_certificado_operabilidad
       ALTER COLUMN resumen_trabajos DROP NOT NULL;

   ALTER TABLE tmnt_certificado_operabilidad
       ADD COLUMN IF NOT EXISTS tipo_certificado        VARCHAR(25) NOT NULL DEFAULT 'OPERATIVIDAD',
       ADD COLUMN IF NOT EXISTS nro_constancia          INTEGER NULL,
       ADD COLUMN IF NOT EXISTS tipo_equipo_snapshot    VARCHAR(100) NULL,
       ADD COLUMN IF NOT EXISTS patente_snapshot        VARCHAR(30) NULL,
       ADD COLUMN IF NOT EXISTS marca_snapshot          VARCHAR(100) NULL,
       ADD COLUMN IF NOT EXISTS modelo_snapshot         VARCHAR(100) NULL,
       ADD COLUMN IF NOT EXISTS numero_serie_snapshot   VARCHAR(100) NULL,
       ADD COLUMN IF NOT EXISTS codigo_interno_snapshot VARCHAR(50) NULL,
       ADD COLUMN IF NOT EXISTS tipo_mante_texto        VARCHAR(100) NULL,
       ADD COLUMN IF NOT EXISTS fecha_mantencion        DATE NULL,
       ADD COLUMN IF NOT EXISTS horometro_prox_mantto   NUMERIC(12,2) NULL,
       ADD COLUMN IF NOT EXISTS odometro_prox_km        NUMERIC(12,2) NULL,
       ADD COLUMN IF NOT EXISTS lugar_mantencion        VARCHAR(120) NULL DEFAULT 'Temuco',
       ADD COLUMN IF NOT EXISTS id_doc_firma            BIGINT NULL;

   DO $$
   BEGIN
       IF NOT EXISTS (
           SELECT 1 FROM pg_constraint
           WHERE conname = 'chk_tmnt_cert_op_tipo'
             AND conrelid = 'tmnt_certificado_operabilidad'::regclass
       ) THEN
           ALTER TABLE tmnt_certificado_operabilidad
               ADD CONSTRAINT chk_tmnt_cert_op_tipo
               CHECK (tipo_certificado IN ('OPERATIVIDAD', 'MANTENIMIENTO'));
       END IF;
   END $$;

   CREATE INDEX IF NOT EXISTS idx_tmnt_cert_op_tipo
       ON tmnt_certificado_operabilidad (tipo_certificado, fecha_emision DESC);

   CREATE INDEX IF NOT EXISTS idx_tmnt_cert_op_doc_pdf
       ON tmnt_certificado_operabilidad (id_doc_pdf)
       WHERE id_doc_pdf IS NOT NULL;
   ```

3. **Parámetros Corporativos y de Firmante en `tmnt_parametro` (`id_empresa = 9`):**
   Insertar con `ON CONFLICT (id_empresa, clave) DO NOTHING` las siguientes claves editables:
   | `clave` | `valor` inicial | Propósito |
   |---|---|---|
   | `cert_emisor_razon_social` | `Arriendo de Maquinaria San Pablo` | Línea 1 membrete derecho y sujeto de párrafos legales |
   | `cert_emisor_giro` | `Arriendo de Maquinaria` | Línea 2 membrete derecho |
   | `cert_emisor_direccion` | `Kilometro 9,5 Camino a Labranza` | Línea 3 membrete derecho |
   | `cert_emisor_ciudad` | `Temuco` | Línea 4 membrete derecho y default de `lugar_mantencion` |
   | `cert_emisor_contacto` | `Email: contacto@arriendosanpablo.cl - Celular: +5694437725` | Línea 5 membrete derecho |
   | `cert_emisor_web` | `www.arriendosanpablo.cl` | Pie de página centrado en azul |
   | `cert_destinatario_default` | `SAN PABLO CONTROL DE SERVICIO INTERNO` | Valor por defecto del bloque `SEÑORES ... PRESENTE` |
   | `cert_firmante_nombre` | `Alan Sarpi` | Nombre precargado bajo la línea de firma |
   | `cert_firmante_cargo_operatividad` | `Jefe de Mantenimiento` | Cargo por defecto en `CONSTANCIA DE OPERATIVIDAD` |
   | `cert_firmante_cargo_mantenimiento` | `Jefe Departamento de Mantención` | Cargo por defecto en `CONSTANCIA DE MANTENIMIENTO` |
   | `cert_firmante_id_doc_firma` | `""` (vacío hasta subir PNG/JPG) | `id_doc` entero en `tfmg_file` de la rúbrica digitalizada del firmante |

4. **Backfill de Snapshots para Registros Previos (`Datafix Sistémico Art. 3.3`):**
   El mismo script DDL debe actualizar cualquier fila previa existente en `tmnt_certificado_operabilidad` poblando `patente_snapshot`, `marca_snapshot`, `modelo_snapshot`, `numero_serie_snapshot`, `codigo_interno_snapshot` y `tipo_equipo_snapshot` desde `tequ_equipo` (+ `tequ_categoria`/`tequ_marca`/`tequ_modelo`) donde estén `NULL`, además de otorgar `GRANT ALL PRIVILEGES` a `usr_leangsp` y `usrpglgbl`.

5. **Sincronización de `ejecucion/bd/prisma/schema.prisma`:**
   Declarar/actualizar el modelo `tmnt_certificado_operabilidad` con todas las columnas tipadas anteriores para mantener paridad documental del esquema.

---

### 19.3 Eslabón 5 — Salida en Documentos Oficiales PDF (`wkhtmltopdf` + `LG-Storage`)

Crear el servicio dedicado **`ejecucion/backend_remoto/src/services/certificadoOperatividadPdfService.js`** (siguiendo el patrón probado de `visitaManualPdfService.js` e `itsController.js`):

#### 19.3.1 Resolución de Activos Gráficos en Memoria (Cero Base64 en BD)
1. **Logo Corporativo según `id_empresa`:**
   - Mapa canónico:
     - `9`: `'logo-sanpablo.png'`
     - `7`: `'logo-bestmaq.png'`
     - `8`: `'logo-logisticadelsur.png'` (fallback `'logo-logistica.png'`)
     - `11`: `'logo-royalrental.png'` (fallback `'logo-royal.png'`)
   - Buscar en `[path.join(process.cwd(), 'public', file), path.join('/home/nodeadmin/proyectos/lean-services-gsp/public', file)]` y convertir con `fs.readFileSync(p).toString('base64')` a `data:image/png;base64,...` únicamente en RAM.
2. **Rúbrica del Firmante (`id_doc_firma`):**
   - Si `cert.id_doc_firma` es un entero positivo, consultar `SELECT path_doc, name_doc_interno, mimetype FROM tfmg_file WHERE id_doc = $1`.
   - Resolver ruta física en disco mediante `resolveStoragePath(row.path_doc, row.name_doc_interno)` de `src/config/storageConfig.js`.
   - Si el archivo existe en disco, leerlo en RAM y generar `data:${mimetype};base64,...` para inyectarlo en `<img class="firma-img" />` justo sobre la línea de firma. Si `id_doc_firma` es `NULL` o no existe, dejar el espacio limpio sobre la línea (tal como en `Certificado Operatividad.pdf`).

#### 19.3.2 Maquetación HTML/CSS A4 Fiel 1:1 a las Muestras del Cliente
- **Configuración de página `wkhtmltopdf`:**
  `--enable-local-file-access --load-error-handling ignore --load-media-error-handling ignore --page-size A4 --orientation Portrait --margin-top 14mm --margin-bottom 14mm --margin-left 18mm --margin-right 18mm`
  *(En Linux ejecutar con `xvfb-run --server-args="-screen 0 794x1123x24" wkhtmltopdf ...`; en `win32` ejecutar `wkhtmltopdf ...`).*
- **Tipografía y colores:** `font-family: Arial, Helvetica, sans-serif; color: #000000; background: #ffffff;`.
- **Estructura común superior (ambas modalidades):**
  1. **Membrete (tabla HTML 2 columnas sin bordes — compatible 100% con WebKit `wkhtmltopdf`):**
     - `td` izquierdo (`width: 44%`, `vertical-align: middle`): `<img src="${logoDataUri}" style="max-height: 68px; max-width: 230px;" />`.
     - `td` derecho (`width: 56%`, `vertical-align: top`, `font-size: 9.5pt`, `line-height: 1.32`, texto alineado a la izquierda):
       ```html
       <div>Razón Social: ${esc(emisor.razon_social)}</div>
       <div>Giro: ${esc(emisor.giro)}</div>
       <div>Dirección: ${esc(emisor.direccion)}</div>
       <div>Ciudad: ${esc(emisor.ciudad)}</div>
       <div>${esc(emisor.contacto)}</div>
       ```
  2. **Título Central (`margin: 22px 0 18px 0; text-align: center; font-size: 13pt; font-weight: bold; text-transform: uppercase;`):**
     - Si `tipo_certificado === 'OPERATIVIDAD'`:
       `CONSTANCIA DE OPERATIVIDAD`
     - Si `tipo_certificado === 'MANTENIMIENTO'`:
       `CONSTANCIA DE MANTENIMIENTO`<br>`NRO &nbsp;${esc(cert.nro_constancia || cert.id_certificado_op)}`
  3. **Bloque Destinatario y Fecha:**
     - Izquierda (`font-size: 11.5pt; font-weight: bold; text-transform: uppercase; line-height: 1.3;`):
       `SEÑORES`<br>`${esc((cert.cliente_destinatario || 'SAN PABLO CONTROL DE SERVICIO INTERNO').toUpperCase())}`<br>`PRESENTE`
       *(Si `cert.faena_proyecto` está presente y no vacío, agregar línea opcional discreta bajo `PRESENTE`: `<div style="font-size:9.5pt;font-weight:normal;text-transform:none;margin-top:2px;">Faena / Obra: ${esc(cert.faena_proyecto)}</div>`).*
     - Derecha (`text-align: right; font-size: 10pt; margin: 6px 0 10px 0;`):
       `Fecha: ${formatDdMmYyyySlash(cert.fecha_emision)}` *(formato `DD/MM/YYYY`, ej. `09/11/2026`)*.
  4. **Tabla `Datos del Equipo:` (`width: 100%; border-collapse: collapse; margin-bottom: 24px; font-size: 10pt;`):**
     - Fila encabezado: `<th colspan="2" style="background:#e5e7eb; border:1px solid #111827; text-align:left; padding:4px 8px; font-weight:bold;">Datos del Equipo:</th>`
     - 6 filas con `border: 1px solid #111827; padding: 3.5px 8px;` (col 1 `width: 26%`, col 2 `width: 74%`):
       - `Tipo:` | `${esc(cert.tipo_equipo_snapshot || 'Grúa')}`
       - `Patente:` | `${esc(cert.patente_snapshot || '-')}`
       - `Marca:` | `${esc(cert.marca_snapshot || '-')}`
       - `Modelo:` | `${esc(cert.modelo_snapshot || '-')}`
       - `Nro de Serie:` | `${esc(cert.numero_serie_snapshot || '0000')}`
       - `Codigo Interno:` | `${esc(cert.codigo_interno_snapshot || '-')}`

- **Cuerpo específico según `tipo_certificado`:**
  - **Caso A: `tipo_certificado === 'OPERATIVIDAD'`:**
    1. Párrafo principal (`text-align: justify; font-size: 11.5pt; line-height: 1.48; margin-bottom: 22px;`):
       `<strong>${esc(emisor.razon_social)}:</strong> Constata que equipo mencionado cumple con las condiciones operativas, y deja constancia que la capacidad mecánica y la operacional del equipo se encuentra apto para ser operado en forma eficiente y segura, de acuerdo a sus capacidades y especificaciones técnicas.`
    2. Si `cert.observaciones_tecnicas` tiene texto no vacío:
       `<p style="text-align:justify; font-size:10.5pt; line-height:1.45; margin-bottom:18px;"><strong>Observaciones Técnicas:</strong> ${esc(cert.observaciones_tecnicas)}</p>`
    3. Párrafo de extensión (`font-size: 10.5pt; margin-bottom: 22px;`):
       `Se extiende el presente documento para los fines que el cliente estime conveniente.`
    4. Despedida (`font-size: 10.5pt; margin-bottom: 48px;`):
       `Sin otro particular se despide.`

  - **Caso B: `tipo_certificado === 'MANTENIMIENTO'`:**
    1. Párrafo principal (`text-align: justify; font-size: 11.5pt; line-height: 1.45; margin-bottom: 20px;`):
       `<strong>${esc(emisor.razon_social)}:</strong> Constata que este equipo y sus componentes están en perfecto estado, con mantención al día y totalmente operativo. Este documento se extiende a petición del cliente para efectos de seguridad y prevención de riesgos en faena.`
    2. Tabla `Detalle Mantención:` (`width: 100%; border-collapse: collapse; border: 1px solid #111827; margin-bottom: 22px; font-size: 9.5pt;`):
       - Fila 1: `<th colspan="6" style="background:#e5e7eb; border:1px solid #111827; text-align:left; padding:4px 8px; font-weight:bold;">Detalle Mantención:</th>`
       - Fila 2 (6 `th` con `background:#e5e7eb; border-top:1px solid #111827; border-bottom:1px solid #111827; padding:4px 6px; text-align:center; font-weight:bold;`):
         `Tipo Mante` | `Fecha Mante` | `Hro Actual` | `Km Actual` | `Hro Prox - Mantto` | `Km Prox - Mantto`
       - Fila 3 (6 `td` con `padding:6px 6px 4px 6px; text-align:center;`):
         - `${esc(cert.tipo_mante_texto || '-')}`
         - `${formatDdMmYyyyDash(cert.fecha_mantencion || cert.fecha_emision)}` *(formato `DD-MM-YYYY`, ej. `07-11-2026`)*
         - `${formatMilesPunto(cert.horometro_grua)}` *(ej. `14.437`)*
         - `${cert.odometro_km !== null && cert.odometro_km !== undefined ? Math.round(Number(cert.odometro_km)) : '-'}` *(ej. `34449`)*
         - `${cert.horometro_prox_mantto ? formatMilesPunto(cert.horometro_prox_mantto) : '-'}` *(ej. `14.755`)*
         - `${cert.odometro_prox_km ? Math.round(Number(cert.odometro_prox_km)) : '-'}` *(ej. `49187`)*
       - Fila 4: `<td colspan="6" style="padding:3px 8px 6px 8px; text-align:left;">Lugar de Mantención: ${esc(cert.lugar_mantencion || emisor.ciudad || 'Temuco')}</td>`
    3. Si `cert.observaciones_tecnicas` tiene texto no vacío:
       `<p style="text-align:justify; font-size:10.5pt; line-height:1.42; margin-bottom:16px;"><strong>Observaciones Técnicas:</strong> ${esc(cert.observaciones_tecnicas)}</p>`
    4. Párrafo de descargo legal (`text-align: justify; font-size: 11.5pt; line-height: 1.45; margin-bottom: 18px;`):
       `<strong>${esc(emisor.razon_social)}.</strong> Con la emisión de esta constancia no se hace responsable de ningún tipo de accidentes y/o fallas que puedan ocurrir como producto de las múltiples variables que implica la operación del mismo y solo se ha limitado a emitir una carta a solicitud del cliente.`
    5. Despedida (`font-size: 10.5pt; margin-bottom: 24px;`):
       `Sin otro particular se despide.`

- **Bloque de Firma y Pie de Página (común a ambas modalidades):**
  ```html
  <div style="margin-top: 28px; text-align: left;">
    <div style="min-height: 56px; display: flex; align-items: flex-end;">
      ${firmaDataUri ? `<img src="${firmaDataUri}" style="max-height: 58px; max-width: 220px; display: block; margin-left: 12px; margin-bottom: 2px;" />` : ''}
    </div>
    <div style="width: 260px; border-top: 1px solid #111827; padding-top: 5px; font-size: 10.5pt; line-height: 1.35;">
      <div>${esc(cert.nombre_firmante)}</div>
      <div>${esc(cert.cargo_firmante)}</div>
    </div>
  </div>
  <div style="position: fixed; bottom: 0; left: 0; right: 0; text-align: center; font-size: 10.5pt; font-weight: bold; color: #0033cc;">
    ${esc(emisor.web)}
  </div>
  ```

#### 19.3.3 Almacenamiento Físico `LG-Storage` y Registro en `tfmg_file`
1. Ruta relativa POSIX obligatoria: `const path_relativo = buildStoragePath('GSP', 'certificados');` (catálogo cerrado oficial `'certificados'`, ej. `GSP/dev/certificados/2026/12`).
2. Nombre interno físico en `/u05/LeanDocs/${path_relativo}/`: `${uuidv4()}.pdf`.
3. Nombre original legible (`name_doc_orig`):
   - En `OPERATIVIDAD`: `Constancia_Operatividad_${patente}_${folio_certificado}.pdf`
   - En `MANTENIMIENTO`: `Constancia_Mantenimiento_NRO_${nro_constancia}_${patente}.pdf`
4. Registro en `tfmg_file` vía `archivoModel.insertarTfmgFile(tipoDocTfmg, 'application/pdf', nameOrig, fileNameInterno, path_relativo, idUser, 'EMITIDO')`, donde `tipoDocTfmg` es `'CONSTANCIA_OPERATIVIDAD'` o `'CONSTANCIA_MANTENIMIENTO'`.
5. Actualización inmediata en `tmnt_certificado_operabilidad`: `UPDATE tmnt_certificado_operabilidad SET id_doc_pdf = $1 WHERE id_certificado_op = $2`.

---

### 19.4 Eslabón 2 — Contratos API Backend (`/api/mantenimiento/*`)

1. **Autenticación y RBAC Criptográfico (`H-02` / `authMiddleware.js` / `REQ-1250`):**
   - Los endpoints de mutación (`POST /equipo/:id/certificados-operabilidad` y `PUT /certificados-config/firmante`) DEBEN validar el token mediante `verificarUsuarioJwtRequest(req)` de `src/middleware/authMiddleware.js`.
   - `verificarUsuarioJwtRequest` **no acepta** `req.user` pre-poblado por `authOrFallback` (ni `jwt.decode`, ni `x-user-id`) salvo que porte la marca criptográfica interna `req.user._jwtVerified === true`; en caso contrario, valida firma y vigencia (`decryptToken` + `jwt.verify`) y expone en `HTTP 401` un `code` diagnóstico explícito (`TOKEN_FALTANTE`, `TOKEN_NO_DESCIFRABLE`, `TOKEN_EXPIRADO`, `TOKEN_FIRMA_INVALIDA`, `TOKEN_SIN_USUARIO`, `USUARIO_INACTIVO`, `USUARIO_NO_EXISTE`).
   - Roles autorizados para emitir o configurar firmante: `GSP_TALLER_PROG`, `GSP_TALLER_APROB` o roles administradores globales (`ADMIN`, `SUPER_ADMIN`, `SUPERADMIN`, `ADMINISTRADOR`, `GSP_ADMIN`, `GERENCIA`, `OPERACIONES_ADMIN`). Si el usuario solo posee `GSP_TALLER_EJEC` (Mecánico) ➔ `HTTP 403 { success: false, code: 'ROL_NO_AUTORIZADO', error: 'Solo Jefe de Taller o Supervisor pueden emitir constancias oficiales.' }`.
   - En Frontend (`src/utils/authSession.js`, `src/services/api.js`, `src/router/index.js`, `src/composables/useAuth.js`), la sesión `localStorage` se aísla por ambiente (`dev`, `qa`, `prod`) para evitar colisión de tokens en el mismo origen `https://servidor.leanglobal.cl`, y `apiAxios` intercepta `HTTP 401` de sesión inválida/expirada (excluyendo `PIN_INVALIDO`) para limpiar la sesión del ambiente activo y redirigir a re-autenticación limpia.

2. **`GET /api/mantenimiento/equipo/:id/certificado-preview`** (Lectura enriquecida):
   - Retorna `HTTP 200`:
     ```json
     {
       "success": true,
       "data": {
         "equipo": {
           "id_equipo": 42,
           "id_empresa": 9,
           "tipo_equipo_resuelto": "Grúa",
           "patente": "CCCB38",
           "marca": "LIEBHERR",
           "modelo": "LTM - 1055",
           "numero_serie": "0000",
           "codigo_interno": "GPT-118",
           "horometro_actual": 14437,
           "horometro_chasis_actual": 0,
           "odometro_actual": 34449
         },
         "sugerencia_mantenimiento": {
           "siguiente_nro_constancia": 1367,
           "id_ot_referencia": 18,
           "numero_ot_referencia": "MNT-2611-018",
           "tipo_mante_texto": "Cada 250 horas",
           "fecha_mantencion": "2026-11-07",
           "horometro_actual": 14437,
           "odometro_actual": 34449,
           "horometro_prox_mantto": 14687,
           "odometro_prox_km": 44449,
           "lugar_mantencion": "Temuco"
         },
         "firmante_config": {
           "nombre_firmante": "Alan Sarpi",
           "cargo_operatividad": "Jefe de Mantenimiento",
           "cargo_mantenimiento": "Jefe Departamento de Mantención",
           "id_doc_firma": 1890,
           "destinatario_default": "SAN PABLO CONTROL DE SERVICIO INTERNO"
         },
         "clientes_sugeridos": [
           "SAN PABLO CONTROL DE SERVICIO INTERNO"
         ],
         "ultima_ot_cerrada": { "...": "..." },
         "hallazgos_c1_abiertos": [],
         "bloqueado_emision": false,
         "motivo_bloqueo": null
       }
     }
     ```
   - **Fórmula determinista para `sugerencia_mantenimiento`:**
     - Buscar última OT `PREVENTIVO` en estado `CERRADA` del equipo (fallback: última OT `CERRADA` de cualquier tipo).
     - Si la OT tiene `codigo_pauta`, buscar en `tmnt_pauta_tarea` su `unidad_medicion` (`HORAS` o `KM`) e `intervalo_valor` (fallback `pm_intervalo_base_horas = 250` y `pm_intervalo_odometro_km = 10000` en `tmnt_parametro`).
     - `tipo_mante_texto`: si la pauta es por KM ➔ `` `Cada ${Number(intervaloKm).toLocaleString('es-CL')} km` ``; si es por HORAS ➔ `` `Cada ${Math.round(intervaloHoras)} horas` ``.
     - `fecha_mantencion`: `ultima_ot_preventiva.fecha_cierre_real::date` o `CURRENT_DATE`.
     - `horometro_prox_mantto`: `(ultimo_horometro_service > 0 ? ultimo_horometro_service : horometro_actual) + intervaloHoras` (si el resultado quedara menor a `horometro_actual`, usar `horometro_actual + intervaloHoras`).
     - `odometro_prox_km`: `(ultimo_odometro_service > 0 ? ultimo_odometro_service : odometro_actual) + intervaloKm` (si `odometro_actual === 0` y `ultimo_odometro_service === 0`, sugerir `intervaloKm`).
     - `siguiente_nro_constancia`: `SELECT GREATEST(COALESCE((SELECT MAX(nro_constancia) FROM tmnt_certificado_operabilidad), 1366) + 1, last_value) FROM seq_tmnt_constancia_mant_nro` (sin consumir `nextval` en el preview!).
     - `clientes_sugeridos`: lista deduplicada comenzando con `'SAN PABLO CONTROL DE SERVICIO INTERNO'`, seguida del cliente del proyecto activo del equipo (`tpry_rel_equipo` -> `tpry_proyecto` -> `tpar_empresas.razon_social`) y `SELECT DISTINCT COALESCE(NULLIF(TRIM(razon_social),''), name_empresa) FROM tpar_empresas WHERE flag_externo = true ORDER BY 1 LIMIT 50`.

3. **`POST /api/mantenimiento/equipo/:id/certificados-operabilidad`** (Emisión Transaccional + PDF `LG-Storage`):
   - **Payload de Entrada:**
     ```json
     {
       "tipo_certificado": "OPERATIVIDAD | MANTENIMIENTO",
       "nro_constancia": 1367,
       "id_ot_referencia": 18,
       "fecha_emision": "2026-12-11",
       "fecha_vencimiento": null,
       "cliente_destinatario": "SAN PABLO CONTROL DE SERVICIO INTERNO",
       "faena_proyecto": "",
       "tipo_equipo_snapshot": "Grua",
       "numero_serie_snapshot": "062174",
       "codigo_interno_snapshot": "GPT-117",
       "horometro_grua": 14437,
       "horometro_chasis": 0,
       "odometro_km": 34449,
       "tipo_mante_texto": "Cada 350 horas",
       "fecha_mantencion": "2026-11-07",
       "horometro_prox_mantto": 14755,
       "odometro_prox_km": 49187,
       "lugar_mantencion": "Temuco",
       "observaciones_tecnicas": "",
       "nombre_firmante": "Alan Sarpi",
       "cargo_firmante": "Jefe Departamento de Mantención",
       "id_doc_firma": 1890
     }
     ```
   - **Validaciones Bloqueantes (`HTTP 422`):**
     - `BASE64_PROHIBIDO_LG_STORAGE`: Escaneo recursivo de `req.body`; si cualquier string contiene `data:image/` o `data:application/pdf` ➔ `HTTP 422`.
     - `SEGURIDAD_OPERACIONAL`: Si `bloqueado_emision === true` (`FUERA_DE_SERVICIO` o hallazgo `C1` abierto/en gestión) ➔ `HTTP 422`.
     - `TIPO_CERTIFICADO_INVALIDO`: Si `tipo_certificado` no es `'OPERATIVIDAD'` ni `'MANTENIMIENTO'` ➔ `HTTP 422`.
     - Reglas exclusivas si `tipo_certificado === 'MANTENIMIENTO'`:
       - `tipo_mante_texto` obligatorio (mínimo 3 caracteres).
       - `fecha_mantencion` obligatoria (formato `YYYY-MM-DD` válido).
       - `lugar_mantencion` obligatorio (default `'Temuco'`).
       - Si `horometro_prox_mantto` viene informado (`> 0`) y es `< horometro_grua` ➔ `HTTP 422 PROX_HOROMETRO_MENOR_ACTUAL`.
       - Si `odometro_prox_km` viene informado (`> 0`) y es `< odometro_km` ➔ `HTTP 422 PROX_KM_MENOR_ACTUAL`.
       - Si `nro_constancia` no viene informado, consumir `nextval('seq_tmnt_constancia_mant_nro')`; si viene informado manualmente, verificar que no exista otro certificado `MANTENIMIENTO` con ese mismo `nro_constancia` en la empresa (si existe ➔ `HTTP 422 NRO_CONSTANCIA_DUPLICADO`) y avanzar la secuencia con `setval('seq_tmnt_constancia_mant_nro', GREATEST(curr, nro_constancia), true)`.
   - **Folio interno (`folio_certificado`):**
     - `OPERATIVIDAD` ➔ `CERT-OP-YYMM-XXXX` (usando `seq_tmnt_cert_operabilidad`).
     - `MANTENIMIENTO` ➔ `CERT-MNT-YYMM-${nro_constancia}` (único y legible).
   - **Compilación y Persistencia Indivisible:**
     - Insertar fila en `tmnt_certificado_operabilidad`.
     - Invocar `certificadoOperatividadPdfService.generarYGuardarPdfCertificado(certRow, user)` que compila con `wkhtmltopdf`, guarda en `/u05/LeanDocs/GSP/{env}/certificados/{YYYY}/{MM}/{uuid}.pdf` e inserta en `tfmg_file`.
     - Actualizar `tmnt_certificado_operabilidad.id_doc_pdf = doc.id_doc`.
     - Retornar `HTTP 201` con `data: { ...certActualizado, id_doc_pdf: doc.id_doc, url_view: '/api/v1/storage/view/' + doc.id_doc }`.

4. **`GET /api/mantenimiento/equipo/:id/certificados-operabilidad`:**
   - `SELECT c.*, f.name_doc_orig, f.path_doc FROM tmnt_certificado_operabilidad c LEFT JOIN tfmg_file f ON f.id_doc = c.id_doc_pdf WHERE c.id_equipo = $1 ORDER BY c.id_certificado_op DESC`.

5. **`GET /api/mantenimiento/certificados-operabilidad/:idCert/pdf` (Endpoint de Respaldo / Regeneración On-Demand):**
   - Si el certificado ya tiene `id_doc_pdf` cuyo archivo físico existe en `LG-Storage`, redirige o transmite el binario PDF (`Content-Type: application/pdf`, `Content-Disposition: inline; filename="..."`).
   - Si es un registro histórico previo a `DEV-20` con `id_doc_pdf IS NULL`, compila en ese instante el PDF con `certificadoOperatividadPdfService`, lo persiste en `tfmg_file` + `tmnt_certificado_operabilidad.id_doc_pdf` y entrega el PDF compilado.
   - *(El endpoint legado `GET /certificados-operabilidad/:idCert/html-print` se mantiene redirigiendo o devolviendo el HTML nuevo para no romper enlaces antiguos, pero toda la UI consumirá `getStorageUrl(cert.id_doc_pdf)` o `/pdf`).*

6. **`PUT /api/mantenimiento/certificados-config/firmante`:**
   - Permite guardar en `tmnt_parametro` (`UPSERT` sobre `(id_empresa, clave)`) los valores `cert_firmante_nombre`, `cert_firmante_cargo_operatividad`, `cert_firmante_cargo_mantenimiento` y `cert_firmante_id_doc_firma` (rechazando Base64 con `HTTP 422`).

---

### 19.5 Eslabones 1 y 4 — Interfaz de Usuario en Consola Web y Doble Indexación Documental

#### 19.5.1 `ejecucion/frontend/src/views/MantenimientoView.vue`
1. **Puntos de Apertura del Modal (`abrirModalCertificadoOperabilidad(idEquipo, opts = {})`):**
   - **Punto A (Radar de Flota / Pestaña Flota y Pautas):** Botón `Emitir Constancia` en cada fila de equipo (`opts = { tipoInicial: 'OPERATIVIDAD' }`).
   - **Punto B (Ficha de OT Cerrada — `selectedOt.ot?.estado === 'CERRADA'`):** Nuevo botón destacado en la cabecera de la Ficha OT: `Emitir Constancia` (`opts = { tipoInicial: selectedOt.ot.tipo_mantenimiento === 'PREVENTIVO' ? 'MANTENIMIENTO' : 'OPERATIVIDAD', otReferencia: selectedOt.ot }`), precargando `id_ot_referencia`, fecha de cierre y medidores de esa OT.
2. **Rediseño del Modal `showCertificadoOpModal`:**
   - **Banner de bloqueo (`bloqueado_emision`):** Si el equipo está `FUERA_DE_SERVICIO` o tiene hallazgos `C1` abiertos, bloquea el formulario mostrando el motivo exacto.
   - **Selector de Tipo de Documento (2 pestañas/cards superiores):**
     - `Constancia de Operatividad` (muestra resumen del texto oficial de aptitud operativa).
     - `Constancia de Mantenimiento` (activa `NRO` correlativo + grilla `Detalle Mantención`).
   - **Tarjeta Resumen `Datos del Equipo` (6 campos):** Muestra `Patente`, `Marca`, `Modelo` en lectura y permite verificar/ajustar `Tipo` (ej. `Grua`), `Nro de Serie` y `Código Interno` en caso de que el maestro tenga un dato vacío.
   - **Destinatario y Fechas:**
     - Input `Cliente Destinatario (SEÑORES ... PRESENTE)` con `<datalist>` alimentado por `clientes_sugeridos` y botón rápido `Uso Interno San Pablo` que rellena `'SAN PABLO CONTROL DE SERVICIO INTERNO'`.
     - `Fecha de Emisión` (`type="date"`, default hoy) y `Fecha de Vencimiento` (`type="date"`, opcional — nota explicativa: *"Dejar vacío para constancia Permanente"*).
     - `Faena / Proyecto (Opcional)`.
   - **Bloque Condicional `Detalle Mantención` (visible solo cuando `tipo_certificado === 'MANTENIMIENTO'`):**
     - `NRO Correlativo` (`type="number"`, precargado con `siguiente_nro_constancia`, editable).
     - `Tipo Mante` (`type="text"`, precargado ej. `Cada 250 horas` / `Cada 350 horas`, con chips rápidos `Cada 250 horas`, `Cada 350 horas`, `Cada 500 horas`, `Cada 10.000 km`).
     - `Fecha Mante` (`type="date"`, precargada desde última OT cerrada).
     - `Hro Actual` (`type="number"`, precargado con `horometro_actual`).
     - `Km Actual` (`type="number"`, precargado con `odometro_actual`).
     - `Hro Prox - Mantto` (`type="number"`, precargado con `horometro_prox_mantto`).
     - `Km Prox - Mantto` (`type="number"`, precargado con `odometro_prox_km`).
     - `Lugar de Mantención` (`type="text"`, precargado `'Temuco'`).
   - **Observaciones Técnicas Adicionales (Opcional, colapsable/discreto):** Para notas extraordinarias; vacío por defecto para conservar redacción limpia 1:1 con los PDFs oficiales.
   - **Bloque Firmante y Rúbrica Digital (`LG-Storage`):**
     - `Nombre Firmante` (precargado `'Alan Sarpi'`).
     - `Cargo Firmante` (cambia automáticamente entre `'Jefe de Mantenimiento'` y `'Jefe Departamento de Mantención'` al alternar el tipo de constancia, permaneciendo editable).
     - Selector de archivo PNG/JPG opcional `"Subir / Actualizar Rúbrica de Firma"`: sube el archivo mediante `FormData` a `POST /v1/storage/upload` (`tenant_code: 'GSP'`, `modulo: 'certificados'`, `tipo_doc: 'FIRMA_JEFE_MANTENCION'`), recibe `id_doc`, muestra miniatura con `getStorageUrl(id_doc)` y guarda la configuración por defecto vía `PUT /mantenimiento/certificados-config/firmante`.
   - **Acción de Emisión y Apertura:**
     - Al pulsar `Emitir PDF Oficial`, llama a `POST /mantenimiento/equipo/${id_equipo}/certificados-operabilidad`.
     - Al recibir `201 Created`, abre inmediatamente el PDF real con `window.open(getStorageUrl(cert.id_doc_pdf), '_blank')` y refresca la lista de constancias emitidas del equipo.
   - **Listado inferior en el mismo modal (`Constancias Emitidas de este Equipo`):** Muestra las últimas constancias emitidas con folio/`NRO`, tipo, fecha, destinatario y botón `Abrir PDF` (`getStorageUrl(c.id_doc_pdf)` o fallback `/api/mantenimiento/certificados-operabilidad/${c.id_certificado_op}/pdf`).

#### 19.5.2 `ejecucion/frontend/src/views/mantenimiento/HojaVidaEquipoView.vue`
- Homologar el modal `showCertHvModal` con los mismos campos, selector `OPERATIVIDAD | MANTENIMIENTO`, subida `LG-Storage` de rúbrica y validaciones que `MantenimientoView.vue` (o extraer un componente compartido **`ejecucion/frontend/src/components/mantenimiento/ModalEmitirConstanciaEquipo.vue`** invocado por ambas vistas para cumplir **DRY / Cero Duplicación**).
- En la pestaña `Ficha Técnica & Certificaciones`, listar cada registro de `certificadosOperabilidad` mostrando badge de tipo (`OPERATIVIDAD` o `MANTENIMIENTO NRO ${cert.nro_constancia}`), destinatario, fecha, horómetro/km y botón `Ver PDF Oficial` usando `getStorageUrl(cert.id_doc_pdf)` (fallback al endpoint `/pdf` si `id_doc_pdf` fuera nulo).

#### 19.5.3 `ejecucion/frontend/src/views/Documentos.vue` (`SPEC-044 §9` — Doble Indexación en Dimensión Equipos)
- En `cargarCertificadosEquipoDirecto(idEquipo)`, agregar al `Promise.allSettled` la consulta `apiAxios.get('/mantenimiento/equipo/' + idEquipo + '/certificados-operabilidad')` (respetando Lazy Loading por equipo expandido y caché `certsEquiposCache`).
- Por cada constancia con `id_doc_pdf` (o usando fallback on-demand), inyectar en `docsFinales`:
  - `id_doc: c.id_doc_pdf`
  - `name: c.name_doc_orig || (c.tipo_certificado === 'MANTENIMIENTO' ? 'Constancia_Mantenimiento_NRO_' + (c.nro_constancia || c.id_certificado_op) + '.pdf' : 'Constancia_Operatividad_' + c.folio_certificado + '.pdf')`
  - `tipo: c.tipo_certificado === 'MANTENIMIENTO' ? 'Constancia de Mantenimiento (NRO ' + (c.nro_constancia || c.id_certificado_op) + ')' : 'Constancia de Operatividad (' + c.folio_certificado + ')'`
  - `emisor: 'Taller GSP — ' + (c.nombre_firmante || 'Jefe de Mantenimiento')`
  - `empresa_emisora: c.cliente_destinatario ? 'Destinatario: ' + c.cliente_destinatario : null`
  - `fecha_emision: c.fecha_emision ? String(c.fecha_emision).split('T')[0] : 'S/I'`
  - `fecha_vencimiento: c.fecha_vencimiento ? String(c.fecha_vencimiento).split('T')[0] : 'Permanente'`
  - `size: 'PDF Oficial'`

---

### 19.6 Lista Cerrada de Archivos a Intervenir (Alcance Instancia Única — Art. 2.11)

| # | Capa | Ruta Exacta del Archivo | Acción |
|---|---|---|---|
| 1 | Especificación | `.agents/specs/67_mantenimiento_enterprise_spec.md` | Consolidado (§18 y §19 `DEV-20`) |
| 2 | Especificación | `.agents/specs/44_gestor_documental_dimensional_tree_spec.md` | Consolidado (§9 indexación en `dim-equipos`) |
| 3 | Base de Datos DEV | `ejecucion/bd/20261211_dev20_certificados_operatividad_mantenimiento_dev.sql` | Crear migración idempotente + backfill snapshots |
| 4 | Prisma Schema | `ejecucion/bd/prisma/schema.prisma` | Sincronizar modelo `tmnt_certificado_operabilidad` |
| 5 | Backend PDF Service | `ejecucion/backend_remoto/src/services/certificadoOperatividadPdfService.js` | Crear compilador A4 `wkhtmltopdf` + persistencia `LG-Storage` (`tfmg_file`) |
| 6 | Backend Model | `ejecucion/backend_remoto/src/models/mantenimientoModel.js` | Actualizar preview, emisión, listado, regeneración PDF y config firmante |
| 7 | Backend Controller | `ejecucion/backend_remoto/src/controllers/mantenimientoController.js` | Validar JWT (`verificarUsuarioJwtRequest`), RBAC, candado anti-Base64 y endpoints PDF/config |
| 8 | Backend Routes | `ejecucion/backend_remoto/src/routes/mantenimientoRoutes.js` | Registrar `GET /certificados-operabilidad/:idCert/pdf` y `PUT /certificados-config/firmante` |
| 9 | Frontend Componente | `ejecucion/frontend/src/components/mantenimiento/ModalEmitirConstanciaEquipo.vue` | Crear modal unificado (Operatividad + Mantenimiento + Rúbrica `LG-Storage` + Historial) |
| 10 | Frontend Taller | `ejecucion/frontend/src/views/MantenimientoView.vue` | Integrar `<ModalEmitirConstanciaEquipo />` en Radar de Flota y en Ficha de OT Cerrada |
| 11 | Frontend Hoja Vida | `ejecucion/frontend/src/views/mantenimiento/HojaVidaEquipoView.vue` | Integrar `<ModalEmitirConstanciaEquipo />` y apertura PDF vía `getStorageUrl(id_doc_pdf)` |
| 12 | Frontend Gestor Doc | `ejecucion/frontend/src/views/Documentos.vue` | Indexar constancias del equipo en `cargarCertificadosEquipoDirecto` (`dim-equipos`) |
| 13 | Gobernanza Release | `Gestión/tareas.md`, `ejecucion/frontend/package.json`, `RELEASE_LOG.md` | Ciclo obligatorio de 6 pasos Art. 7 (`REQ-XXXX` + bump versión + `tcfg_backlog`/`tcfg_releases`) |

---

### 19.7 Protocolo de Verificación Empírica y Certificación QA E2E en DEV (Art. 8)
1. **Candado RBAC y Seguridad Operacional:**
   - Invocar `POST /api/mantenimiento/equipo/:id/certificados-operabilidad` sin JWT ➔ `HTTP 401`; con usuario rol `GSP_TALLER_EJEC` ➔ `HTTP 403 ROL_NO_AUTORIZADO`.
   - Invocar con payload que contenga `data:image/png;base64,...` ➔ `HTTP 422 BASE64_PROHIBIDO_LG_STORAGE`.
   - Invocar sobre equipo en `FUERA_DE_SERVICIO` o con hallazgo `C1` abierto ➔ `HTTP 422 SEGURIDAD_OPERACIONAL`.
2. **Caso Testigo Vivo 1 — `CONSTANCIA DE OPERATIVIDAD` (ej. Grúa Liebherr `PJYY20` / `GPT-117` o activo equivalente en `sch_leangsp`):**
   - Emitir desde `MantenimientoView.vue`, verificar `HTTP 201`, `id_doc_pdf IS NOT NULL` en `tmnt_certificado_operabilidad`, archivo físico existente en `/u05/LeanDocs/GSP/dev/certificados/...` sin cadenas Base64 en PostgreSQL, y contraste visual 1:1 del PDF resultante contra `Mantenimiento/Certificado Operatividad.pdf`.
3. **Caso Testigo Vivo 2 — `CONSTANCIA DE MANTENIMIENTO` (ej. Grúa Liebherr `CCCB38` / `GPT-118` o activo con OT preventiva cerrada en `sch_leangsp`):**
   - Subir imagen PNG de rúbrica vía `LG-Storage`, emitir constancia con `NRO` correlativo (`>= 1367`), `Tipo Mante`, `Fecha Mante`, `Hro Actual`, `Km Actual`, `Hro Prox - Mantto`, `Km Prox - Mantto` y `Lugar de Mantención: Temuco`.
   - Verificar en PDF compilado por `wkhtmltopdf` la presencia del título `CONSTANCIA DE MANTENIMIENTO / NRO ...`, las 6 filas de `Datos del Equipo:`, la tabla `Detalle Mantención:`, la cláusula de descargo legal, la rúbrica sobre la línea de firma y el pie azul `www.arriendosanpablo.cl`.
4. **Trazabilidad Transversal en 3 Vistas:**
   - Confirmar apertura del mismo `id_doc_pdf` (`GET /api/v1/storage/view/:id_doc` = `HTTP 200 application/pdf`) desde: (a) `MantenimientoView.vue`, (b) `HojaVidaEquipoView.vue` y (c) `Documentos.vue` (`Dimensión Flota y Equipos`).
5. **Persistencia Sin Teardown (Art. 8.5):** Ambos casos testigo deben permanecer vivos en `sch_leangsp` (DEV) con evidencia guardada en `QA/`.

---

## 20. Remediación `REQ-1249` (`TAL-01` y `TAL-05`) — Buscador de Repuestos WMS en OT y Rectificación a la Baja de Medidores

> **Alcance:** Rama `dev` y ambiente **DEV** (`sch_leangsp`).

### 20.1 `TAL-01` — Buscador de Repuestos WMS desde OT de Taller
1. **Eslabón 1 (Captura UI — `MantenimientoView.vue` y `TallerOtDetalleView.vue`):**
   - Al abrir el modal de registro de repuestos (`abrirModalNuevoRepuestoWeb`), precargar el catálogo WMS (`GET /api/inventario/productos`) en caché local y mostrar listado inicial al enfocar el buscador cuando el input esté vacío.
   - Al escribir en el buscador, ejecutar búsqueda reactiva (`GET /api/inventario/productos?search=...`) con fallback de filtrado local sobre el catálogo precargado si aplica.
   - Mostrar estado de error explícito (toast + mensaje visible en dropdown) ante HTTP `401`/`500` en lugar de silenciar excepciones, y mostrar mensaje vacío explícito cuando no haya coincidencias.
2. **Eslabón 2 (Contrato API — `inventarioRoutes.js`, `inventarioController.js`):**
   - En `inventarioRoutes.js`, homologar `id_empresa: req.user?.id_empresa || 9` y permitir lectura (`GET`) de catálogo de productos/bodegas/ubicaciones/existencias con decodificación JWT tolerante (mismo criterio que `mantenimientoRoutes.js`) manteniendo `HTTP 401` estricto para mutaciones (`POST/PUT/DELETE`).
   - En `inventarioController._getEmpresaId(req)`, evitar colisión con `_id_empresa=0` y resolver `> 0 ? ... : 9`.
3. **Eslabón 3 (Persistencia / SQL — `inventarioModel.js`):**
   - En `getProductos(empresaId, filtros)`: tokenizar `filtros.search` por espacios para búsqueda multi-palabra (`AND` entre tokens contra `nombre`, `sku`, `codigo_legado` y `tinv_producto_referencia`), filtrar `COALESCE(p.estado, 'ACTIVO') = 'ACTIVO'` por defecto y ordenar priorizando coincidencia exacta y stock disponible. Sin prefijos de esquema SQL.

### 20.2 `TAL-05` — Corrección de Odómetro (km) y Horómetros por un Valor Más Bajo
1. **Eslabón 1 (Captura UI — `MantenimientoView.vue`, `HojaVidaEquipoView.vue`, `TallerOtDetalleView.vue`):**
   - En los modales de ajuste manual de medidores (`showMedidoresEquipoModal` y `showMedidoresHvModal`), mostrar el valor actual en BD bajo cada input, deshabilitar `Propagar a BD` mientras `motivo.trim().length < 4` o falte marcar `confirmar_rectificacion_baja` cuando algún medidor baje respecto a su valor original, y recargar también `selectedOt` tras propagar.
   - En **Medidores de Entrada / Recepción en Taller** de una OT (`guardarMedidoresInicioWeb` en Web y `guardarMedidoresInicio` en PWA), cuando el usuario ingrese un valor menor al previo (`horometro_grua_inicio`, `horometro_chasis_inicio` u `odometro_inicio`), habilitar confirmación explícita de rectificación a la baja + motivo obligatorio (`>= 4` chars) en lugar de bloquear absolutamente.
2. **Eslabón 2 y 3 (API & BD — `mantenimientoModel.js` y `20261212_req1249_fix_taller_tal01_tal05_dev.sql`):**
   - En `actualizarMedidoresEquipoManual`: validar numéricamente (`Number.isFinite` y `>= 0`, permitiendo `0` explícito), remover `updated_at = NOW()` de `UPDATE tequ_equipo` para evitar fallos si la columna no existe en la tabla, actualizar `fecha_ajuste_medidor_manual = NOW()` y registrar en `tmnt_equipo_medidor_log`.
   - En `actualizarMedidoresInicio`: aceptar `{ confirmar_rectificacion_baja: true, motivo }` cuando haya reducción, propagar a `tequ_equipo` fijando `fecha_ajuste_medidor_manual = NOW()` y auditar en `tmnt_equipo_medidor_log`.
   - Migración SQL idempotente asegurando `tequ_equipo.fecha_ajuste_medidor_manual`, `tequ_equipo.id_user_ajuste_medidor`, `tmnt_equipo_medidor_log` y permisos `GRANT` en `sch_leangsp`.
3. **Eslabón 4 y 5 (Consola Web / PWA / PDF):**
   - Reflejo inmediato en Radar de Flota, Hoja de Vida, cabecera de OT e impresión de Pauta/Constancias.
