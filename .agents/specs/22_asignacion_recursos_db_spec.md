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
    rol_asignado VARCHAR(255),
    fecha_plan_ini TIMESTAMP WITH TIME ZONE NOT NULL,
    fecha_plan_fin TIMESTAMP WITH TIME ZONE NOT NULL,
    turnos_plan VARCHAR(255),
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
    rol_equipo VARCHAR(255),
    fecha_plan_ini TIMESTAMP WITH TIME ZONE NOT NULL,
    fecha_plan_fin TIMESTAMP WITH TIME ZONE NOT NULL,
    turnos_plan VARCHAR(255),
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
   - Reforzado por `REQ-1257` (`SPEC-025 §4`): índices `UNIQUE` parciales en `tsec_users` sobre `email`, `codi_user` y `rut` normalizado para `COALESCE(activo, true) = true` y validación `HTTP 409` en Backend/Frontend.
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


---

## 10. Catálogo Extendido de Subcategorías de Grúas Telescópicas (`40 TON` – `1500 TON`) (`REQ-1229`)

1. **Catálogo Paramétrico (`tequ_categoria = 40` `'GRUAS TELESCOPICAS'`):**
   - El maestro `tequ_subcategoria` incorpora la escala extendida de alto tonelaje hasta `1500 TON` (`GRUA 500 TON`, `GRUA 600 TON`, `GRUA 700 TON`, `GRUA 800 TON`, `GRUA 900 TON`, `GRUA 1000 TON`, `GRUA 1100 TON`, `GRUA 1200 TON`, `GRUA 1300 TON`, `GRUA 1400 TON`, `GRUA 1500 TON`), con `estado = 'Activo'`.
   - `tequEquipoModel.getCategorias` ordena las subcategorías numéricamente por tonelaje ascendente (`40 TON` $\to$ `1500 TON`) para asegurar despliegue natural en Cotizador Comercial (`GestorOportunidades.vue`), Ficha de Equipos (`ModalCrearEditarEquipo.vue`) y Asignación de Recursos.

2. **Tabulador Operador de Referencia (`tpar_tarifa_operador` / `tarifasOperadorService.js`):**
   - Para el rango `500 TON` – `1500 TON`, se registra como tarifa de operador de referencia el tramo superior vigente de `400 TON` (`$20.000/hr`), manteniendo la tarificación comercial libre a cargo del Ejecutivo Comercial en la cotización.

---

## 11. Sección Estructural: Persistencia Multi-Tramo de Equipos Auxiliares/Traslados (Ida/Retorno), Horas de Traslado y Visibilidad Multipatente PMO (`REQ-1231`)

1. **Propósito de Negocio:**
   - Garantizar que una Orden de Trabajo (OT) soporte múltiples tramos independientes de equipos auxiliares y de traslado (ej. `IDA_VUELTA`, `SOLO_IDA`, `SOLO_RETORNO`), incluso utilizando un mismo camión y/o chofer en fechas distintas, capturando las horas de traslado digitadas por Operaciones sin fallbacks artificiales y propagando todas las patentes y tripulaciones activas hacia PMO, PDF OT y Contabilidad/RRHH (`SPEC-105`).

2. **Los 5 Eslabones E2E Obligatorios (`REQ-1231`):**

   - **Eslabón 1 — Captura en UI (`GestorOportunidades.vue` — Sección 2: Equipos de Apoyo y Traslado):**
     - **Soporte Multi-Tramo Independiente:** En la Sección 2 de asignación operativa, cada equipo auxiliar/traslado representa un tramo independiente con modalidad explícita (`IDA_VUELTA`, `SOLO_IDA`, `SOLO_RETORNO`), permitiendo registrar más de un tramo sobre un mismo camión y/o chofer en fechas distintas (por ejemplo, tramo de ida al inicio de la faena y tramo de retorno al término).
     - **Botones de Acción Explícitos:** Se habilitan los controles **`+ Tramo Retorno`** y **`+ Agregar Camión / Tramo`** para crear o desdoblar tramos auxiliares independientes sin sobreescribir registros previos.
     - **Campo Numérico Explícito `Horas Traslado` (`horas_plan`):** Input numérico digitado por el rol autorizado de Operaciones/Programación (RBAC). Si Operaciones no digita un valor, el campo permanece explícitamente en `NULL` (**cero fallbacks inventados**, prohibido autocompletar pisos comerciales como `8.0`).
     - **Validaciones Bloqueantes:** `fecha_plan_fin >= fecha_plan_ini` por tramo; `horas_plan >= 0` cuando se informe un valor numérico.
     - **Inmutabilidad de Fechas y Tramos Existentes:** Las funciones `propagarFechasPlanificadas()` y `sincronizarTrasladosComerciales()` tienen estrictamente prohibido sobreescribir o destruir fechas, modalidades, `horas_plan` o tramos ya configurados por Operaciones sobre auxiliares existentes.

   - **Eslabón 2 — Contrato API (`PUT /api/proyectos/:id/asignaciones/operativa` y `GET /api/proyectos/:id/asignaciones/resumen`):**
     - Tanto el payload de escritura (`PUT /api/proyectos/:id/asignaciones/operativa`) como la respuesta de lectura (`GET /api/proyectos/:id/asignaciones/resumen`) envían y retornan por cada equipo auxiliar la estructura completa:
       - `id_rel_equipo` (identificador único del tramo en `tpry_rel_equipo`)
       - `id_equipo`
       - `chofer_id`
       - `rol_equipo` / `descripcion`
       - `fecha_plan_ini`
       - `fecha_plan_fin`
       - `horas_plan` (`number | null`, preservando `null` si no fue digitado)
       - `modalidad_traslado` (`'IDA_VUELTA' | 'SOLO_IDA' | 'SOLO_RETORNO'`)
       - `tipo`
       - `subcategoria`
       - `uid_linea_comercial`
       - `unidad`
       - `cantidad`
       - `valorUnitario`
       - `is_linea_base` (`boolean`)
     - **Preservación de Borradores Sin Patente:** Los tramos auxiliares aún en planificación sin patente física seleccionada se preservan en `tpry_proyecto.json_field.ejecucion_v1.equipos_extra_borrador` conteniendo exclusivamente metadatos ligeros de planificación (**prohibido almacenar cadenas Base64 o binarios**, en cumplimiento estricto del Estándar `LG-Storage`).

   - **Eslabón 3 — Persistencia Relacional PostgreSQL (sin prefijos de esquema):**
     - **Tabla `tpry_rel_equipo` (`seccion_asignacion = 'TRASLADO_AUXILIAR'`):**
       - Cada tramo auxiliar posee identidad única por su clave primaria `id_rel_equipo` (permitiendo múltiples filas activas para el mismo `(id_proyecto, id_equipo)` en tramos y fechas distintas).
       - Persistencia tipada en columnas relacionales: `fecha_plan_ini`, `fecha_plan_fin`, `horas_plan` (`NUMERIC(8,2)`, `NULL` si no fue digitado), `rol_equipo`, `seccion_asignacion = 'TRASLADO_AUXILIAR'`, `uid_linea_comercial`, `estado_real`.
       - Persistencia complementaria en `json_field` (`JSONB`):
         `{ "modalidad_traslado": "...", "tipo": "...", "subcategoria": "...", "uid_linea_comercial": "...", "unidad": "...", "cantidad": ..., "valor_unitario": ..., "is_linea_base": true|false, "chofer_id": ... }`.
     - **Tabla `tpry_rel_persona` (`rol_asignado = 'Chofer Transporte'`):**
       - Persistencia de un registro por tramo asignado al chofer con `orden_turno` secuencial por `(id_user, id_equipo)` para distinguir múltiples traslados del mismo conductor y camión en la misma OT.
       - Persistencia de `id_equipo`, `fecha_plan_ini`, `fecha_plan_fin` y `horas_plan` (`NUMERIC(8,2)`).
       - Persistencia en `json_field` (`JSONB`): `{ "id_rel_equipo": <int>, "modalidad_traslado": "<modalidad>" }`, garantizando el vínculo 1:1 entre el chofer y su tramo físico en `tpry_rel_equipo`.
     - Todas las sentencias SQL omiten prefijos de esquema (`sch_leangsp.` prohibido).

   - **Eslabón 4 — Visualización Interna en Consola Web PMO (`Torre.vue`, `MatrizSeguimientoComercial.vue` y `ControlOperativoVivo.vue`):**
     - **Tablero Kanban y Matriz PMO (`Torre.vue` y `MatrizSeguimientoComercial.vue`):** El listado de proyectos y consultas operativas exponen el arreglo completo **`equipos_patentes`**, incluyendo TODAS las patentes activas (`PRINCIPAL` + `TRASLADO_AUXILIAR`, excluyendo `estado_real IN ('CANCELADO', 'REEMPLAZADO')`), junto con la dotación completa en **`personas_asignadas_resumen`** (Operadores, Riggers y Choferes de Transporte con sus respectivos tramos). Ambas vistas despliegan y permiten filtrar/buscar por cualquiera de las patentes activas y tripulantes asignados a la OT.
     - **Tarjeta PMO en Control Operativo en Vivo (`ControlOperativoVivo.vue` + `GET /api/operaciones/control-vivo` en `controlVivoController.js`):**
       - `s.equipos` expone **TODOS** los vehículos y tramos activos (`activo = true`, `COALESCE(estado_real, 'PROGRAMADO') NOT IN ('CANCELADO', 'REEMPLAZADO')`) provenientes de `tpry_rel_equipo`, ordenados con `PRINCIPAL` primero y luego `TRASLADO_AUXILIAR` por fecha/`id_rel_equipo`, **sin descartar** equipos asignados a días anteriores o posteriores a `fechaConsulta` dentro de la misma OT.
       - Cuando un mismo `id_equipo` ejecuta múltiples tramos separados (filas distintas de `id_rel_equipo`, por ejemplo Ida `07/12` y Retorno `09/12`), cada entrada preserva su identidad única `id_rel_equipo`, su `modalidad_traslado` (`SOLO_IDA`, `SOLO_RETORNO`, `IDA_VUELTA`), su rango `[fecha_ini_cl, fecha_fin_cl]` y su chofer exacto resuelto mediante `tpry_rel_persona.json_field.id_rel_equipo`.
       - El **`Ribbon de Jornadas`** de la tarjeta PMO abarca el rango operativo completo de la OT (`MIN(fecha_ini_cl)` a `MAX(fecha_fin_cl)` de `tpry_rel_equipo` unido con `[fecha_salida_plan, fecha_fin_plan]`), mientras que el candado de reports diarios (`candado_activo`) de cada grúa (`es_equipo_faena = true`) se evalúa **exclusivamente** contra los días propios de operación de esa grúa (sin exigir reports falsos ni generar alertas rojas en días exclusivos de traslado auxiliar).

   - **Eslabón 5 — Salida Documental / Reportabilidad (PDF OT y Motor de Horas Contabilidad/RRHH):**
     - **PDF Oficial de Orden de Trabajo (OT):** Imprime el desglose íntegro de todos los equipos auxiliares y tramos de traslado (`IDA_VUELTA`, `SOLO_IDA`, `SOLO_RETORNO`) con su patente, chofer asignado, rango de fechas del tramo y `horas_plan`.
     - **Motor de Horas Contabilidad / RRHH (`SPEC-105`):** `getPerspectivaContabilidad` y la exportación Excel RRHH consumen los tramos desde `tpry_rel_equipo` y `tpry_rel_persona` (`id_rel_equipo`, `id_equipo`, `orden_turno`, `fecha_plan_ini`, `fecha_plan_fin`, `horas_plan`, `modalidad_traslado`) para imputar exactamente la patente, fecha de traslado y horas planificadas a cada Chofer de Transporte cuando no exista telemetría PWA de desplazamiento.


---

## 12. Herencia de Matriz de Maniobras y Aparejos desde Visita Técnica hacia Asignación OT (`REQ-1239` — 10-Dic-2026)

1. **Regla de Herencia SSOT en `3. Asignación Recursos OT` (`GestorOportunidades.vue`):**
   - La visita técnica canónica del proyecto (`visita_maniobra_ssot`, proveniente de `tsrv_survey` `id_template = 80`) alimenta tanto el resumen técnico visible en `Referencia: Levantamiento Visita a Terreno` (equipo sugerido, rigger, parámetros de carga/radios/altura/maniobra, condiciones de terreno/tendido eléctrico/ruta y recomendaciones) como la pre-carga automática de `operacionesAssignment.implementos_survey` mientras el coordinador no haya guardado modificaciones explícitas con datos reales.
   - `buildPayload()` **no** debe fijar `aparejos_bloqueados_survey: true` cuando la matriz de aparejos está completamente vacía; dicho candado solo se activa cuando existen ítems marcados como requeridos o con detalle no vacío.
   - Al ejecutar `confirmarAsignacionOT()`, además del guardado relacional `PUT /api/proyectos/:id/asignaciones/operativa`, se persisten los cambios de `implementos_survey` y `observaciones_operaciones` en `tpry_proyecto` para garantizar que Patio, Operaciones y `generarOTVersion` lean la última versión confirmada.
   - En `proyectoModel.generarOTVersion()`, si `ejecucion_v1.implementos_survey` / `aparejos_asignados_json` no tiene elementos activos, el generador hereda automáticamente `visita_maniobra_ssot.matriz.aparejos` desde PostgreSQL (`tsrv_survey`) antes de recurrir a textos genéricos.

---

## 13. Prevalencia Relacional de Fechas en `estado >= 5` y Presentación en `Torre.vue` (`REQ-1241` / `H-01`)

1. **Exposición de Fechas Relacionales en `proyectoModel.getProyectos` / `getProyectoById`:**
   - El arreglo JSON `equipos_asignados` proveniente de `tpry_rel_equipo` (excluyendo `CANCELADO`) incluye `fecha_plan_ini` y `fecha_plan_fin` por cada equipo asignado.
2. **Prevalencia Relacional en `estado >= 5`:**
   - En `proyectoModel.updateProyecto`, cuando `estadoDB >= 5` (o `final_id_proyecto_estado >= 5`) y existan filas activas en `tpry_rel_equipo` con `fecha_plan_ini IS NOT NULL`, `tpry_proyecto.fecha_plan_ini` y `tpry_proyecto.fecha_plan_fin` se sincronizan con `[MIN(fecha_plan_ini), MAX(COALESCE(fecha_plan_fin, fecha_plan_ini))]` (garantizando siempre `fecha_plan_fin >= fecha_plan_ini`).
3. **Presentación Unificada Kanban y Cardex 3D (`Torre.vue`):**
   - `getFechaInicioProyecto(p)` y `getFechaFinProyecto(p)` priorizan el rango relacional de `equipos_asignados` cuando `Number(p.id_proyecto_estado) >= 5`, y en caso contrario siguen `p.fecha_plan_ini/fin`, `crm_v1.fecha_hora_inicio/termino`, `crm_v1.fecha_tentativa`, `lineas_operativas_vigentes`/`lineas_servicio` y `ejecucion_v1.fecha_salida_plan/fin_plan`.
   - `getFichaOperativa(p)` nunca usa `p.fecha_creacion` como fecha de ejecución (muestra `'Por definir'` si no hay fecha planificada/comercial) y expone `fechaEjecRango`, `fechaVenta`, `equipo`, `operador` y `rigger` para el renderizado íntegro del modo Cardex 3D.

---

## 14. Relevo de Máquina + Operador (Intradía o Multidía) sobre Misma Línea Comercial y Principio Comercial Mandante (21-Dic-2026)

1. **Principio Comercial Mandante (Inviolable):**
   - **Lo que manda es lo que se vende en la cotización vigente (`crm_v1.lineas_operativas_vigentes` / `lineas_servicio`), NO lo que se asigna en Operaciones.**
   - Esta regla gobierna de forma absoluta tanto el **cobro al cliente** (ITS ingresos, EDP, Facturación DTE y PDF mandante) como la **tarifa horaria comprometida del operador en RRHH** (`tarifasOperadorService.resolverTarifaPorCotizacion` sobre la línea comercial vendida `uid_linea_comercial`).
   - En un relevo de máquina (ej. caso testigo `GSP-2612-00177`, venta `GRUA 50 TON` `$80.000/hr`, piso 8 hrs = `$640.000` neto; mañana `VCTR.81-9` 50T con `HUMBERTO CONTRERAS` y relevo ~15:00 hrs `TLXF.37-9` 70T con `HECTOR BELTRAN`):
     - La segunda máquina hereda el **mismo `uid_linea_comercial`** de la máquina saliente, sin crear una segunda línea comercial ni alterar tarifa ni piso mínimo vendido.
     - Ambas máquinas y ambos operadores permanecen visibles en la OT, en Torre de Control / Matriz PMO, en Reports Diarios y en RRHH, con su respectiva franja horaria y equipo físico real, manteniendo la tarifa de pago al operador gobernada por la línea vendida (`50 TON` = `$5.000/hr` para ambos, salvo ajuste manual auditado con PIN FES por Control de Gestión según `SPEC-088 INV-14`).

2. **Los 5 Eslabones E2E Obligatorios:**
   - **Eslabón 1 — Captura en UI (`GestorOportunidades.vue` — Sub-tab 5 `Preparación de Salida` / Excepciones de Flota, con acceso rápido desde Sub-tab 2):**
     - Conforme al Artículo 6 §3 de `AGENTS.md`, Sub-tab 5 incorpora el panel/modal **Registrar Relevo de Máquina + Operador** sobre una máquina principal existente (con enlace directo desde Sub-tab 2 cuando la OT aún no sale a terreno).
     - Campos obligatorios: máquina saliente (`id_rel_equipo_origen`), fecha y hora exacta de corte (`fecha_corte` + `hora_corte`, soportando relevo en el **mismo día calendario**), máquina entrante (`id_equipo_entrante`, sin bloquear si posee distinta capacidad nominal), operador entrante (`id_user_operador_entrante`), rigger (opcional) y motivo (`RELEVO_MAQUINA`, `REEMPLAZO_FALLA`, `DISPONIBILIDAD`).
     - Despliega aviso informativo permanente: *"Cobro al cliente y tarifa comercial protegidos según cotización vigente"*.
   - **Eslabón 2 — Contrato API (`POST /api/proyectos/:id/asignaciones/relevo-equipo` y `GET /api/proyectos/:id/asignaciones/resumen` en `asignacionRecursosController.js`):**
     - `POST /api/proyectos/:id/asignaciones/relevo-equipo` ejecuta en transacción SQL atómica:
       1. Marca la fila saliente en `tpry_rel_equipo` como `estado_real = 'REEMPLAZADO'`, recortando `fecha_plan_fin` al timestamp exacto `T_corte` (`America/Santiago`), **sin eliminarla físicamente** (aun si todavía no tiene report digital) y **sin forzar salto a día siguiente (`+1 día`)** cuando el corte es intradía.
       2. Inserta la nueva fila en `tpry_rel_equipo` con `estado_real = 'PROGRAMADO'`, `seccion_asignacion = 'PRINCIPAL'`, `genera_report_diario = true`, **mismo `uid_linea_comercial`**, `fecha_plan_ini = T_corte`, `fecha_plan_fin = fecha_fin_original`, `id_rel_equipo_origen = saliente.id_rel_equipo`, `motivo_asignacion = motivo`, `es_relevo_maquina = true`.
       3. Marca al operador saliente en `tpry_rel_persona` como `estado_real = 'REEMPLAZADO'` recortando `fecha_plan_fin = T_corte` (preservando su `id_equipo` saliente) e inserta al operador entrante en `tpry_rel_persona` vinculado al `id_equipo` entrante con `fecha_plan_ini = T_corte`, `orden_turno = 1`.
       4. Conserva intactos los viajes efectivos en `tequ_log_desplazamiento` de la máquina saliente.
     - `GET /api/proyectos/:id/asignaciones/resumen` retorna `equipos_principales` activos y el arreglo/trazabilidad de relevos (`equipos_relevo_historial` / marca `es_relevo_maquina`, `estado_real`, `franja_horaria`, `operador_asignado_id`, `operador_titular_nombre`) para que ambas máquinas y operadores sean visibles en la OT sin resucitar `CANCELADO`.
   - **Eslabón 3 — Persistencia Relacional PostgreSQL (`tpry_rel_equipo`, `tpry_rel_persona`, sin prefijos de esquema):**
     - Columnas aditivas en `tpry_rel_equipo`:
       - `id_rel_equipo_origen INT NULL REFERENCES tpry_rel_equipo(id_rel_equipo) ON DELETE SET NULL`
       - `motivo_asignacion VARCHAR(40) NOT NULL DEFAULT 'TITULAR'` (`'TITULAR' | 'RELEVO_MAQUINA' | 'REEMPLAZO_FALLA'`)
       - `es_relevo_maquina BOOLEAN NOT NULL DEFAULT false`
     - `tpry_rel_equipo.fecha_plan_ini` / `fecha_plan_fin` y `tpry_rel_persona.fecha_plan_ini` / `fecha_plan_fin` preservan hora exacta (`TIMESTAMPTZ`) para soportar dos tramos secuenciales en el mismo día calendario (`08:00–15:00` y `15:00–18:00`).
     - Invariante de `uid_linea_comercial`: toda cadena de relevo comparte exactamente el mismo `uid_linea_comercial`.
   - **Eslabón 4 — Visualización Interna Consola Web (`Torre.vue`, `ControlOperativoVivo.vue`, `GestorOportunidades.vue`):**
     - `proyectoModel.getProyectos` / `getProyectoById` y `controlVivoController.getControlVivo` incluyen filas `REEMPLAZADO` que pertenezcan a una cadena de relevo (`es_relevo_maquina = true` o referenciadas por `id_rel_equipo_origen` o con report/viaje efectivo), excluyendo únicamente `CANCELADO`.
     - En `Torre.vue` (Kanban / Matriz PMO) y `ControlOperativoVivo.vue` (tarjeta PMO), se muestran ambas patentes y ambos operadores con sus franjas horarias y distintivo de relevo (`Tramo 1 · Reemplazado` / `Tramo 2 · Relevo Activo`).
   - **Eslabón 5 — Salida Documental (PDF OT y Reportes Asociados):**
     - El PDF oficial de OT mantiene intacta la especificación comercial vendida (`GRUA 50 TON`) y muestra en la sección de Flota & Tripulación la trazabilidad de relevos (máquina saliente + operador saliente + horario de corte → máquina entrante + operador entrante).

---

## 15. Cierre Automático de Vigencia en Relevos de Personal (`F - 1 día`) y Validación Anti-Solapamiento (`SUP-20261230-02` — 30-Dic-2026)

1. **Propósito Operacional:**
   - Erradicar el solapamiento de titulares/relevos activos en `tpry_rel_persona` para un mismo `(id_proyecto, id_equipo, rol_asignado)` (incidente origen `SUP-20261230-02` en `GSP-2611-00007`, donde el operador titular `orden_turno = 1` permaneció abierto hasta `2027-12-29` tras agregarse relevos el `13/12` y `22/12`, contaminando la herencia automática de `id_user_operador` en los reports diarios).

2. **Reglas Inviolables de Vigencia por `(id_proyecto, id_equipo, rol_asignado)`:**
   - **Normalización de Rol y Alcance:** Aplica a toda fila activa (`COALESCE(estado_real, 'PROGRAMADO') NOT IN ('CANCELADO', 'REEMPLAZADO')` y `COALESCE(activo, true) = true`) con `id_equipo IS NOT NULL`, agrupada por `(id_proyecto, id_equipo, rol_normalizado)` (`OPERADOR` / `RIGGER` / otros roles de equipo). **Excepción `SPEC-022 §11`:** Se excluyen únicamente los tramos independientes de `Chofer Transporte` en `TRASLADO_AUXILIAR` que posean distinto `json_field.id_rel_equipo`.
   - **Cierre Automático del Anterior (`F - 1 día`):** Al asignar o insertar un relevo con fecha de inicio `F` (`fecha_plan_ini::date = F`) para el mismo `(id_proyecto, id_equipo, rol_normalizado)`, el sistema cierra automáticamente la `fecha_plan_fin` del registro anterior abierto/solapado a **`(F - 1 día) 23:59:59` (`America/Santiago`)**, manteniendo la cadena de turnos estrictamente contigua y libre de traslapes.
   - **Compuerta de Integridad Temporal (`HTTP 409`):** Si `F <= prev.fecha_plan_ini::date` (imposible cerrar el anterior a `F - 1 día` sin violar `chk_fechas_plan_persona: fecha_plan_fin >= fecha_plan_ini`) o si tras normalizar persisten dos personas titulares solapadas en la misma fecha/equipo/rol, la API rechaza la operación con **`HTTP 409 CONFLICT`** (`SOLAPAMIENTO_VIGENCIA_PERSONA`) y mensaje accionable.
   - **Recorte al Archivar `REEMPLAZADO`:** Al marcar una fila de `tpry_rel_persona` como `REEMPLAZADO` durante `guardarAsignacionOperativa`, si existe un sucesor activo con inicio `F > prev.fecha_plan_ini::date`, se recorta también su `fecha_plan_fin = (F - 1 día) 23:59:59 America/Santiago`.

3. **Los 5 Eslabones E2E Obligatorios (`SUP-20261230-02`):**
   - **Eslabón 1 — Captura en UI (`GestorOportunidades.vue` — Sub-tab 2 Asignación de Recursos):**
     - `agregarTurnoRelevoOperador(line)` y el cambio de `turno.fecha_ini` en turnos de relevo (`T2..TN`) recortan automáticamente `fecha_fin` del turno inmediatamente anterior a `fecha_ini - 1 día` (cuando `fecha_ini > turnoAnterior.fecha_ini`), manteniendo sincronizado el rango de la línea.
     - Validación bloqueante previa a `PUT /api/proyectos/:id/asignaciones/operativa` (`confirmarAsignacionOT` y `generarOT`): alerta e impide guardar si existen dos turnos con fechas solapadas (`iniA <= finB && iniB <= finA`) o `fecha_fin < fecha_ini` en el mismo equipo.
   - **Eslabón 2 — Contrato API (`asignacionRecursosController.js`):**
     - Helper transaccional compartido aplicado en `POST /api/proyectos/:id/asignaciones/personas` (`crearAsignacionPersona`) y `PUT /api/proyectos/:id/asignaciones/operativa` (`guardarAsignacionOperativa`):
       1. Ordena cronológicamente los turnos activos del grupo `(id_proyecto, id_equipo, rol_normalizado)` y cierra automáticamente cualquier `fecha_plan_fin >= F_siguiente` a `(F_siguiente - 1 día) 23:59:59 America/Santiago`.
       2. Valida cero solapamientos residuales y cero violaciones `fecha_plan_fin < fecha_plan_ini`; en caso de conflicto retorna `HTTP 409` con detalle de los rangos y personas en colisión.
   - **Eslabón 3 — Persistencia Relacional PostgreSQL (`tpry_rel_persona`, sin esquemas hardcodeados):**
     - Las columnas `fecha_plan_ini` y `fecha_plan_fin` (`TIMESTAMPTZ`) reflejan vigencias disjuntas por `(id_proyecto, id_equipo, rol_asignado)` respetando `chk_fechas_plan_persona`.
   - **Eslabón 4 — Visualización Interna Consola Web (`Torre.vue`, `ControlOperativoVivo.vue`, `GestorOportunidades.vue`):**
     - La resolución de operador vigente por fecha calendario (`getReportContexto`, `controlVivoController.js`) selecciona deterministamente al único titular vigente de esa fecha sin contaminación del operador previo.
   - **Eslabón 5 — Salida Documental / Reportabilidad (PDF OT y RRHH `SPEC-105`):**
     - El PDF de OT y los reportes diarios heredan el operador/rigger exacto de cada tramo calendario sin traslapes de vigencia.
