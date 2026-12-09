# Especificación Técnica 22: Modelamiento de Base de Datos para Asignación de Recursos (Personas y Equipos) a Proyectos

> **Estado:** ESPECIFICACIÓN APROBADA  
> **Ubicación Oficial:** `.agents/specs/22_asignacion_recursos_db_spec.md`  
> **Módulo:** Operaciones / Gestión de Proyectos (`tpry_`)  
> **Tablas Relacionadas:** `tpry_proyecto`, `tsec_users`, `tequ_equipo`, `tpry_rel_persona`, `tpry_rel_equipo`

---

## 1. Resumen Ejecutivo
Esta especificación técnica define el modelamiento de datos para la asignación de recursos (personas y equipos) a los proyectos en Grúas San Pablo (GSP) bajo la metodología **Spec-Driven** y los estándares de arquitectura de LeanGlobal.

El diseño alinea la arquitectura con el esquema real de la base de datos y la convención de nomenclatura del producto:
- **Personas:** Registradas en `tsec_users` (`id_user INT`).
- **Equipos:** Registrados en `tequ_equipo` (`id_equipo INT`).
- **Proyectos:** Registrados en `tpry_proyecto` (`id_proyecto INT`).
- **Nomenclatura Estándar de Fechas:** `fecha_plan_ini`, `fecha_plan_fin`, `fecha_real_ini`, `fecha_real_fin`.

Se definen dos nuevas tablas transaccionales: **`tpry_rel_persona`** y **`tpry_rel_equipo`**, utilizando claves foráneas tipo `INT` e identificadores subrogados `SERIAL`, asegurando la integridad referencial y el seguimiento temporal de la planificación versus la ejecución real.

---

## 2. Diagrama Entidad-Relación (ER)

```mermaid
erDiagram
    tpry_proyecto ||--o{ tpry_rel_persona : "asigna personal"
    tpry_proyecto ||--o{ tpry_rel_equipo : "asigna equipos"
    tsec_users ||--o{ tpry_rel_persona : "es asignado"
    tsec_users ||--o{ tpry_rel_equipo : "registra (creación)"
    tequ_equipo ||--o{ tpry_rel_equipo : "es asignado"

    tsec_users {
        int id_user PK
        string name_frst
        string apellido_pat
    }

    tequ_equipo {
        int id_equipo PK
        string codigo_equipo
        string patente
    }

    tpry_proyecto {
        int id_proyecto PK
        string nombre_proyecto
    }

    tpry_rel_persona {
        serial id_rel_persona PK
        int id_proyecto FK
        int id_user FK
        string rol_asignado
        timestamp fecha_plan_ini
        timestamp fecha_plan_fin
        string turnos_plan
        numeric horas_plan
        timestamp fecha_real_ini
        timestamp fecha_real_fin
        numeric horas_reales
        string estado_real
        text observaciones
        jsonb json_field
        int id_user_creacion FK
        timestamp fecha_creacion
        timestamp fecha_actualizacion
    }

    tpry_rel_equipo {
        serial id_rel_equipo PK
        int id_proyecto FK
        int id_equipo FK
        string rol_equipo
        timestamp fecha_plan_ini
        timestamp fecha_plan_fin
        string turnos_plan
        numeric horas_plan
        timestamp fecha_real_ini
        timestamp fecha_real_fin
        numeric horas_reales
        string estado_real
        text observaciones
        jsonb json_field
        int id_user_creacion FK
        timestamp fecha_creacion
        timestamp fecha_actualizacion
    }
```

---

## 3. Sentencias DDL de PostgreSQL (Oficiales)

```sql
-- ==============================================================================
-- Tabla: tpry_rel_persona (Asignación de Personal a Proyectos)
-- ==============================================================================
CREATE TABLE tpry_rel_persona (
    id_rel_persona SERIAL PRIMARY KEY,
    id_proyecto INT NOT NULL,
    id_user INT NOT NULL,
    rol_asignado VARCHAR(100),
    fecha_plan_ini TIMESTAMP WITH TIME ZONE NOT NULL,
    fecha_plan_fin TIMESTAMP WITH TIME ZONE NOT NULL,
    turnos_plan VARCHAR(100),
    horas_plan NUMERIC(8,2),
    fecha_real_ini TIMESTAMP WITH TIME ZONE,
    fecha_real_fin TIMESTAMP WITH TIME ZONE,
    horas_reales NUMERIC(8,2),
    estado_real VARCHAR(50) DEFAULT 'PROGRAMADO',
    observaciones TEXT,
    json_field JSONB DEFAULT '{}'::jsonb,
    id_user_creacion INT,
    fecha_creacion TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    fecha_actualizacion TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    
    CONSTRAINT fk_tpry_rel_persona_proyecto FOREIGN KEY (id_proyecto) REFERENCES tpry_proyecto(id_proyecto) ON DELETE CASCADE,
    CONSTRAINT fk_tpry_rel_persona_user FOREIGN KEY (id_user) REFERENCES tsec_users(id_user) ON DELETE RESTRICT,
    CONSTRAINT fk_tpry_rel_persona_creacion FOREIGN KEY (id_user_creacion) REFERENCES tsec_users(id_user) ON DELETE SET NULL,
    CONSTRAINT chk_fechas_plan_persona CHECK (fecha_plan_fin >= fecha_plan_ini),
    CONSTRAINT chk_fechas_real_persona CHECK (fecha_real_fin >= fecha_real_ini)
);

CREATE INDEX idx_tpry_rel_persona_proyecto ON tpry_rel_persona(id_proyecto);
CREATE INDEX idx_tpry_rel_persona_user ON tpry_rel_persona(id_user);
CREATE INDEX idx_tpry_rel_persona_fechas_plan ON tpry_rel_persona(fecha_plan_ini, fecha_plan_fin);

COMMENT ON TABLE tpry_rel_persona IS 'Asignación de personal (tsec_users) a proyectos con seguimiento de planificación y ejecución real.';

-- ==============================================================================
-- Tabla: tpry_rel_equipo (Asignación de Equipos a Proyectos)
-- ==============================================================================
CREATE TABLE tpry_rel_equipo (
    id_rel_equipo SERIAL PRIMARY KEY,
    id_proyecto INT NOT NULL,
    id_equipo INT NOT NULL,
    rol_equipo VARCHAR(100),
    fecha_plan_ini TIMESTAMP WITH TIME ZONE NOT NULL,
    fecha_plan_fin TIMESTAMP WITH TIME ZONE NOT NULL,
    turnos_plan VARCHAR(100),
    horas_plan NUMERIC(8,2),
    fecha_real_ini TIMESTAMP WITH TIME ZONE,
    fecha_real_fin TIMESTAMP WITH TIME ZONE,
    horas_reales NUMERIC(8,2),
    estado_real VARCHAR(50) DEFAULT 'PROGRAMADO',
    observaciones TEXT,
    json_field JSONB DEFAULT '{}'::jsonb,
    id_user_creacion INT,
    fecha_creacion TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    fecha_actualizacion TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    
    CONSTRAINT fk_tpry_rel_equipo_proyecto FOREIGN KEY (id_proyecto) REFERENCES tpry_proyecto(id_proyecto) ON DELETE CASCADE,
    CONSTRAINT fk_tpry_rel_equipo_equipo FOREIGN KEY (id_equipo) REFERENCES tequ_equipo(id_equipo) ON DELETE RESTRICT,
    CONSTRAINT fk_tpry_rel_equipo_creacion FOREIGN KEY (id_user_creacion) REFERENCES tsec_users(id_user) ON DELETE SET NULL,
    CONSTRAINT chk_fechas_plan_equipo CHECK (fecha_plan_fin >= fecha_plan_ini),
    CONSTRAINT chk_fechas_real_equipo CHECK (fecha_real_fin >= fecha_real_ini)
);

CREATE INDEX idx_tpry_rel_equipo_proyecto ON tpry_rel_equipo(id_proyecto);
CREATE INDEX idx_tpry_rel_equipo_equipo ON tpry_rel_equipo(id_equipo);
CREATE INDEX idx_tpry_rel_equipo_fechas_plan ON tpry_rel_equipo(fecha_plan_ini, fecha_plan_fin);

COMMENT ON TABLE tpry_rel_equipo IS 'Asignación de maquinarias y equipos (tequ_equipo) a proyectos con seguimiento de planificación y ejecución real.';
```

---

## 4. Consultas SQL Estándar

### 4.1 Personal Asignado a un Proyecto
```sql
SELECT 
    rp.id_rel_persona,
    p.nombre_proyecto,
    u.name_frst || ' ' || u.apellido_pat AS nombre_completo,
    rp.rol_asignado,
    rp.fecha_plan_ini,
    rp.fecha_plan_fin,
    rp.estado_real
FROM 
    tpry_rel_persona rp
INNER JOIN tpry_proyecto p ON rp.id_proyecto = p.id_proyecto
INNER JOIN tsec_users u ON rp.id_user = u.id_user
WHERE 
    rp.id_proyecto = $1
ORDER BY 
    rp.fecha_plan_ini ASC;
```

### 4.2 Equipos Asignados a un Proyecto
```sql
SELECT 
    re.id_rel_equipo,
    p.nombre_proyecto,
    e.codigo_equipo,
    e.patente,
    re.rol_equipo,
    re.fecha_plan_ini,
    re.fecha_plan_fin,
    re.estado_real
FROM 
    tpry_rel_equipo re
INNER JOIN tpry_proyecto p ON re.id_proyecto = p.id_proyecto
INNER JOIN tequ_equipo e ON re.id_equipo = e.id_equipo
WHERE 
    re.id_proyecto = $1
ORDER BY 
    re.fecha_plan_ini ASC;
```

---

## 5. Payloads JSON Estándar para API REST

### 5.1 Asignar Persona (`POST /api/proyectos/:id_proyecto/asignaciones/personas`)
```json
{
  "id_proyecto": 101,
  "id_user": 505,
  "rol_asignado": "Operador Grúa",
  "fecha_plan_ini": "2026-08-10T08:00:00-04:00",
  "fecha_plan_fin": "2026-08-20T18:00:00-04:00",
  "turnos_plan": "5x2 Dia",
  "horas_plan": 90.00,
  "estado_real": "PROGRAMADO",
  "id_user_creacion": 20,
  "observaciones": "Requiere certificación de rigger al día."
}
```

### 5.2 Asignar Equipo (`POST /api/proyectos/:id_proyecto/asignaciones/equipos`)
```json
{
  "id_proyecto": 101,
  "id_equipo": 302,
  "rol_equipo": "Grúa Principal",
  "fecha_plan_ini": "2026-08-10T08:00:00-04:00",
  "fecha_plan_fin": "2026-08-20T18:00:00-04:00",
  "turnos_plan": "Diurno",
  "horas_plan": 90.00,
  "estado_real": "PROGRAMADO",
  "id_user_creacion": 20,
  "json_field": {
    "accesorios": ["estrobos", "eslingas de 5T"]
  }
}
```

---

## 6. Invariantes Temporales de Asignación y Protocolo de Reemplazos (Cero Solapamientos)

### 6.1 Invariante de Vigencia Temporal Estricta
1. Toda fila en `tpry_rel_equipo` y `tpry_rel_persona` tiene un intervalo temporal delimitado por:
   $$[\text{fecha\_plan\_ini}, \text{fecha\_plan\_fin}]$$
2. **Prohibición de Solapamiento en Rol Principal:** En una misma fecha calendario $D$, no pueden coexistir dos equipos activos en rol `PRINCIPAL` en la misma OT, a menos que la cotización comercial especifique explícitamente una dotación multi-grúa simultánea.
3. **Filtro Temporal en PWA de Terreno (Conductor / Operador):** Al consultar los equipos o viajes disponibles para una OT en una fecha $D$, el backend (`reportDiarioController.js` y `viajeController.js`) debe exigir estrictamente:
   $$D \in [\text{to\_char}(\text{re.fecha\_plan\_ini}, \text{'YYYY-MM-DD'}), \text{to\_char}(\text{re.fecha\_plan\_fin}, \text{'YYYY-MM-DD'})]$$
   y `COALESCE(re.estado_real, 'PROGRAMADO') NOT IN ('CANCELADO', 'REEMPLAZADO')`. Ningún equipo fuera de vigencia puede ser seleccionado u operado en terreno.

### 6.2 Protocolo Atómico de Reemplazo / Sustitución de Recursos
Cuando Operaciones o Patio decide sustituir una máquina o trabajador por avería, mantenimiento o ajuste operativo en una fecha de corte $T_{\text{corte}}$:
1. **Recorte del Recurso Saliente:**
   - La fila existente en `tpry_rel_equipo` (o `tpry_rel_persona`) pasa a `estado_real = 'REEMPLAZADO'`.
   - Su fecha de término se acorta atómicamente: `fecha_plan_fin = T_{\text{corte}}` (o `fecha_real_fin = T_{\text{corte}}`).
2. **Alta del Recurso Entrante:**
   - Se inserta la nueva fila con el recurso sustituto en `estado_real = 'PROGRAMADO'`.
   - Su fecha de inicio arranca exactamente en: `fecha_plan_ini = T_{\text{corte}}`.
3. **Propagación en Cascada a Terreno:**
   - **En Viajes (`tequ_log_desplazamiento`):** Si existía un viaje de salida abierto para el equipo reemplazado que no operó físicamente en faena, se marca como `CANCELADO`. Si el viaje de retorno fue registrado erróneamente con la patente anterior, se reasigna automáticamente al nuevo equipo que efectivamente retornó a patio.
   - **En Reportes Diarios (`tedp_reporte_avance`):** Cualquier reporte en borrador o `PENDIENTE_VALIDACION` de esa fecha se actualiza atómicamente con el nuevo `id_equipo` sustituto.

---

## 7. Excepción de Operador Titular y Acreditación en Servicios RENTAL (`REQ-1209`)

1. **Regla de Negocio (`sin_operador = true`):**
   - En proyectos u órdenes de trabajo cuyas líneas de servicio correspondan a categoría `RENTAL` (`linea_servicio = 'RENTAL'` y/o `sin_operador = true`), el equipo principal asignado en `tpry_rel_equipo` **NO exige** la asignación de `Operador Titular` en `tpry_rel_persona` ni acreditación documental de operador para habilitar el avance operativo hacia **Ejecución (`Estado 5`)**.
   - **Excepción de Traslado:** Únicamente cuando el proyecto contemple una línea activa de traslado/flete (ida o retorno), el sistema exige asignar el camión de transporte y su conductor acreditado para ejecutar el despacho o retiro.

2. **Los 5 Eslabones E2E (`REQ-1209` — Asignación de Recursos):**
   - **Eslabón 1 — Captura en UI (Subpestaña 2 Asignación y Subpestaña 3 Acreditaciones):**
     - Desbloquea la confirmación de asignación y el avance a `Estado 5 (En Ejecución)` sin exigir `id_user_operador` en líneas `RENTAL` (`sin_operador = true`), manteniendo la exigencia de chofer/camión solo si existe línea de traslado.
   - **Eslabón 2 — Contrato API (`POST /api/proyectos/:id/asignacion`, `PUT /api/proyectos/:id/estado`):**
     - Las validaciones de transición a `Estado 5` evalúan el flag `sin_operador` / `linea_servicio === 'RENTAL'` antes de exigir operador titular en `tpry_rel_persona`.
   - **Eslabón 3 — Persistencia Relacional PostgreSQL (`tpry_rel_equipo`, `tpry_rel_persona`):**
     - `tpry_rel_equipo` registra el equipo principal asignado con su vigencia `[fecha_plan_ini, fecha_plan_fin]` y `id_user_operador = NULL` legítimo cuando `sin_operador = true`, sin filas huérfanas ni operadores ficticios en `tpry_rel_persona`.
   - **Eslabón 4 — Visualización Interna en Consola Web:**
     - En Kanban, Subpestaña 2/3 y Control en Vivo, el recurso principal `RENTAL` se muestra como `Sin Operador (Modalidad RENTAL)` sin alertas falsas de "Falta Operador" ni bloqueo de acreditación de operador.
   - **Eslabón 5 — Salida en Documentos Oficiales PDF / Correo:**
     - En actas de entrega/retiro y documentos operativos de OTs `RENTAL`, se lista el equipo entregado y, de corresponder, el transportista del traslado, omitiendo campos de operador cuando `sin_operador = true`.


---

## 8. Gobernanza de Fechas de Cabecera (`tpry_proyecto.fecha_plan_ini` / `fecha_plan_fin`) como SSOT Relacional

1. **Regla de Negocio Única (Cero Fechas en `json_field`):**
   - **En Fase Preventa / Cotización (`id_proyecto_estado < 5` y sin asignaciones activas en `tpry_rel_equipo`):** La única fuente válida es la fecha de servicio registrada en Preventa/Cotización, persistida directamente en las columnas relacionales `tpry_proyecto.fecha_plan_ini` y `tpry_proyecto.fecha_plan_fin`.
   - **En Fase Operaciones / OT (`tpry_rel_equipo` / `tpry_rel_persona` activos):** Las fechas válidas corresponden a la asignación real de recursos en `tpry_rel_equipo.fecha_plan_ini` / `fecha_plan_fin` (y `tpry_rel_persona`). Al guardar la asignación operativa, el backend propaga atómicamente `MIN(fecha_plan_ini)` y `MAX(fecha_plan_fin)` hacia `tpry_proyecto`.
   - **Prohibición de Lectura desde `json_field`:** El tablero Kanban (`Torre.vue`) y los módulos de PMO/Contabilidad tienen prohibido leer fechas de ejecución desde `json_field.ejecucion_v1.fecha_salida_plan` o `json_field.crm_v1.fecha_hora_inicio`.

2. **Los 5 Eslabones E2E:**
   - **Eslabón 1 — Captura en UI (`GestorOportunidades.vue`):** `buildPayload()` envía siempre `fecha_plan_ini` y `fecha_plan_fin` normalizados (validando año `2024..2035`) a partir de `siteVisit.fecha_hora_inicio` / `fecha_hora_termino` (con respaldo en `opportunity.fecha_tentativa`).
   - **Eslabón 2 — Contrato API (`POST /api/proyectos`, `PUT /api/proyectos/:id`, `PUT /api/proyectos/:id/asignaciones/operativa`):** Recibe `fecha_plan_ini` y `fecha_plan_fin` en el root del payload y, en asignación operativa, recalcula automáticamente desde `tpry_rel_equipo` / `tpry_rel_persona`.
   - **Eslabón 3 — Persistencia Relacional PostgreSQL (`tpry_proyecto`):** `fecha_plan_ini` y `fecha_plan_fin` nunca nacen en `NULL` cuando existe fecha de servicio y se mantienen sincronizadas con `tpry_rel_equipo` al pasar a Operaciones.
   - **Eslabón 4 — Visualización Interna en Consola Web (`Torre.vue`, PMO, Contabilidad):** `getFichaOperativa(p)` en `Torre.vue` lee exclusivamente `p.fecha_plan_ini`, `p.fecha_plan_fin` y `p.fecha_creacion`.
   - **Eslabón 5 — Salida en Documentos Oficiales PDF / Correo:** Las cotizaciones y OTs utilizan las fechas relacionales consistentes con la etapa comercial u operativa vigente.


---

## 9. Gobernanza de Identidad Única de Personal y Portal Público de Credenciales QR (`REQ-1227`)

1. **Inmutabilidad de URLs QR Físicas:**
   - Las tarjetas físicas impresas apuntan a la ruta pública `/lg-gsp-prod/trabajador/<rutClean>` (sin puntos ni guión, ej. `/lg-gsp-prod/trabajador/120573179`). Estas URLs son contratos físicos inmutables y toda resolución debe soportarse dinámicamente en base de datos y backend sin modificar ni reimprimir credenciales.

2. **Regla de Unicidad e Integridad en `tsec_users`:**
   - Todo trabajador operativo de GSP debe contar con **un único registro activo titular** por RUT normalizado (`UPPER(REGEXP_REPLACE(rut, '[^0-9kK]', '', 'g'))`) con `activo = true` e `id_empresa = 9` (`SAN PABLO`).
   - Queda prohibido dejar certificados (`tsec_certificados_persona`) colgados en registros antiguos `activo = false` mientras la operación (faena, `tpry_rel_persona`, `tedp_reporte_avance`) apunta a un segundo `id_user` duplicado con `id_empresa IS NULL`.

3. **Los 5 Eslabones E2E (`REQ-1227` — Credenciales QR y Nómina de Personal):**
   - **Eslabón 1 — Captura en UI (`ModalCrearEditarPersonal.vue`, `FichaTrabajadorPublica.vue`):**
     - La generación de QR normaliza el RUT (`replace(/[^0-9kK]/g, '').toUpperCase()`) hacia `/trabajador/:rut`. La vista pública `FichaTrabajadorPublica.vue` consume `/acreditacion/personal` y `/acreditacion/personal/:id` para desplegar ficha y certificados.
   - **Eslabón 2 — Contrato API (`GET /api/acreditacion/personal`, `GET /api/acreditacion/personal/rut/:rut`):**
     - `getPersonalAcreditacion` filtra `WHERE u.activo = true AND COALESCE(u.id_empresa, 9) = 9`, evitando que trabajadores creados sin `id_empresa` queden ocultos en nómina y QR.
     - `getPersonalByRut` prioriza `u.activo = true` y `u.id_empresa = 9` y consulta los certificados vigentes desde la tabla relacional `tsec_certificados_persona` (no desde `json_data.certificados`).
   - **Eslabón 3 — Persistencia Relacional PostgreSQL (`tsec_users`, `tsec_certificados_persona`, `tpry_rel_persona`):**
     - Consolidación atómica de certificados hacia el `id_user` operativo activo y asignación explícita de `id_empresa = 9` y `activo = true`, desactivando duplicados fantasma.
   - **Eslabón 4 — Visualización Interna en Consola Web:**
     - El módulo de Acreditación Personal y Asignación de Recursos muestra la nómina consolidada sin duplicados ni ocultamiento de trabajadores activos.
   - **Eslabón 5 — Salida Pública en Credencial QR (`/trabajador/:rut`):**
     - Al escanear el QR impreso, la ficha pública carga nombre completo, RUT, cargo, estado y el listado íntegro de certificados desde `tsec_certificados_persona` con enlace de descarga a `/api/archivo/ver/:id_doc`.

---

## 10. Vínculo Relacional Línea Comercial $\leftrightarrow$ Equipo (`uid_linea_comercial` y `rol_nodo`, `REQ-1230`)

1. **Extensión Aditiva en `tpry_rel_equipo`:**
   - Columnas: `uid_linea_comercial VARCHAR(80)` y `rol_nodo VARCHAR(30) DEFAULT 'RAIZ'`, más índice `idx_tpry_rel_equipo_proy_uid_linea (id_proyecto, uid_linea_comercial)`.
2. **Reglas de Negocio Multimáquina (`I15`) vs. Relevo (`I14`):**
   - **Multimáquina (`I15`):** Cada línea comercial principal (`RAIZ`) distinta (`_uid` único) vincula su patente asignada mediante `uid_linea_comercial = l._uid` (`rol_nodo = 'RAIZ'`). Al reemplazar un equipo en una OT multimáquina, el recorte de fecha de corte de relevo en `guardarAsignacionOperativa` se aísla estrictamente por `uid_linea_comercial` sin alterar la fecha de inicio de otras máquinas paralelas.
   - **Relevo (`I14`):** Cuando una máquina principal falla y es sustituida por otra sobre la misma línea comercial, el equipo saliente queda en `estado_real = 'REEMPLAZADO'` y el entrante en `'PROGRAMADO'`, **ambos compartiendo exactamente el mismo `uid_linea_comercial`**.
   - **Exclusión en Sub-tab 2 (`linesEquiposPrincipales`):** Los ítems sin patente (`OTROS`, `ACCESORIOS`, cobros documentales sin equipo) quedan excluidos de la grilla de asignación de patentes principales, y `GestorOportunidades.vue` rehidrata `equipos_principales` por `uid_linea_comercial` (no por índice ciego `[idx]`).
3. **Los 5 Eslabones E2E (`REQ-1230`):**
   - **Captura UI (`GestorOportunidades.vue`):** Envía `id_rel_equipo`, `uid_linea_comercial` y `rol_nodo` en los 3 llamados a `PUT /api/proyectos/:id/asignaciones/operativa` y rehidrata por `uid_linea_comercial`.
   - **API (`asignacionRecursosController.js`):** Acepta, persiste y retorna `uid_linea_comercial` y `rol_nodo` en `getAsignacionesEquipo`, `crearAsignacionEquipo`, `guardarAsignacionOperativa` y `_obtenerResumenAsignacionesInterno`.
   - **Persistencia (`tpry_rel_equipo`):** Columnas `uid_linea_comercial`, `rol_nodo` e índice compuesto por proyecto y línea comercial.
   - **Consola Web & PDF:** Reports, Control en Vivo, ITS y EDP resuelven tarifa y piso mínimo por `uid_linea_comercial` sin cruzar máquinas ni tarifas.
