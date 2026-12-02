# SPEC-143: SSOT Relacional de Recursos Operativos (Operador, Rigger y Equipos) en Tablero Kanban

- **ID:** SPEC-143
- **Estado:** APROBADO PARA EJECUCIÓN EN DEV
- **Fecha:** 2026-11-24
- **Dependencias:** SPEC-22, SPEC-142

---

## 1. Objetivo Operacional

Garantizar que las tarjetas del Tablero Kanban (`Torre.vue`) reflejen de forma fiel, automática y en tiempo real las asignaciones operativas de personas y equipos realizadas en la Etapa 4 (Asignación de Recursos / Operaciones), eliminando la dependencia de claves residuales en `json_field.ejecucion_v1`:

1. **SSOT Relacional Inviolable:**
   - La Única Fuente de la Verdad (SSOT) para operadores, riggers, choferes y maquinaria/camionetas asignadas reside en las tablas relacionales `sch_leangsp.tpry_rel_persona` y `sch_leangsp.tpry_rel_equipo` (gestionadas por `asignacionRecursosController.js`).
   - Dado que el controlador de asignaciones purga deliberadamente las claves operativas de `json_field.ejecucion_v1` (`- 'operador_id' - 'rigger_id' - 'equipo_id' ...`) para evitar datos desfasados, el modelo de lectura de proyectos debe alimentar estas relaciones directamente a la vista.

2. **Cero Impacto en Proyectos Históricos (Fallback Híbrido):**
   - Proyectos anteriores a la arquitectura relacional que aún dependan exclusivamente de `json_field.ejecucion_v1` continuarán visualizándose correctamente mediante una resolución en cascada (Prioridad 1: Relacional -> Prioridad 2: JSON legacy).

---

## 2. Contratos de Datos y Arquitectura

### 2.1 Backend: `proyectoModel.js` (`getProyectos`)

En la consulta principal de proyectos (`SELECT ... FROM tpry_proyecto p`), incorporar dos subconsultas agregadas vía `LEFT JOIN LATERAL` que retornen arrays JSONB:

```sql
LEFT JOIN LATERAL (
  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'id_rel_persona', rp.id_rel_persona,
      'id_user', rp.id_user,
      'id_equipo', rp.id_equipo,
      'rol_asignado', rp.rol_asignado,
      'orden_turno', rp.orden_turno,
      'estado_real', rp.estado_real,
      'nombre_completo', COALESCE(NULLIF(TRIM(COALESCE(u.name_frst, '') || ' ' || COALESCE(u.apellido_pat, '')), ''), NULLIF(u.email, ''), 'Usuario #' || u.id_user)
    ) ORDER BY rp.orden_turno ASC, rp.id_rel_persona ASC
  ) FILTER (WHERE rp.id_rel_persona IS NOT NULL), '[]'::jsonb) AS personas_asignadas
  FROM tpry_rel_persona rp
  JOIN tsec_users u ON rp.id_user = u.id_user
  WHERE rp.id_proyecto = p.id_proyecto
    AND UPPER(COALESCE(rp.estado_real, 'PROGRAMADO')) != 'CANCELADO'
) rel_per ON true

LEFT JOIN LATERAL (
  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'id_rel_equipo', re.id_rel_equipo,
      'id_equipo', re.id_equipo,
      'rol_equipo', re.rol_equipo,
      'seccion_asignacion', re.seccion_asignacion,
      'genera_report_diario', re.genera_report_diario,
      'estado_real', re.estado_real,
      'patente', e.patente,
      'marca', e.marca,
      'modelo', e.modelo,
      'codigo_interno', e.codigo_interno
    ) ORDER BY (re.seccion_asignacion = 'PRINCIPAL' OR re.genera_report_diario = true) DESC, re.id_rel_equipo ASC
  ) FILTER (WHERE re.id_rel_equipo IS NOT NULL), '[]'::jsonb) AS equipos_asignados
  FROM tpry_rel_equipo re
  JOIN tequ_equipo e ON re.id_equipo = e.id_equipo
  WHERE re.id_proyecto = p.id_proyecto
    AND UPPER(COALESCE(re.estado_real, 'PROGRAMADO')) != 'CANCELADO'
) rel_eq ON true
```

Los campos resultantes `personas_asignadas` y `equipos_asignados` se proyectan directamente en el payload de cada proyecto.

### 2.2 Frontend: `Torre.vue` (`getFichaOperativa(p)`)

En la función de extracción de datos de la tarjeta Kanban:

1. **Equipo / Maquinaria:**
   - Si `Array.isArray(p.equipos_asignados) && p.equipos_asignados.length > 0`:
     - Seleccionar equipo prioritario (`genera_report_diario === true` o `seccion_asignacion === 'PRINCIPAL'` o el primer elemento).
     - Construir etiqueta formal: `[PATENTE] MODELO / NOMBRE`.
     - Agregar todas las patentes asociadas al array `equiposNombres`.
   - Si no hay datos relacionales, ejecutar fallback sobre `ej.equipo_id`, `crm.lineas_servicio`, etc.

2. **Operador:**
   - Si `Array.isArray(p.personas_asignadas)`:
     - Buscar coincidencia con regex `/operador|chofer|conductor/i` en `rol_asignado`.
     - Si existe, asignar `operadorNombre = persona.nombre_completo`.
   - Si no hay coincidencia relacional, ejecutar fallback sobre `ej.operador_id`, `ej.chofer_id`, etc.

3. **Rigger:**
   - Si `Array.isArray(p.personas_asignadas)`:
     - Buscar coincidencia con regex `/rigger/i` en `rol_asignado`.
     - Si existe, asignar `riggerNombre = persona.nombre_completo`.
   - Si no hay coincidencia relacional, ejecutar fallback sobre `ej.rigger_id`, `especialistas_terreno`, etc.

---

## 3. Criterios de Aceptación (DEV)

1. En el endpoint `GET /api/proyectos`, cada objeto incluye las propiedades `personas_asignadas` y `equipos_asignados` con sus arrays poblados cuando el proyecto tenga asignaciones activas en `tpry_rel_persona` y `tpry_rel_equipo`.
2. En el Tablero Kanban (`Torre.vue`), las tarjetas en columnas operativas (3, 4, 5 y 6) muestran con tipografía e ícono correctos el operador asignado (ej: `👷 Operador: VICTOR MARQUEZ`), el rigger asignado (ej: `🦺 Rigger: CRISTOBAL BECERRA`) y la patente asignada (ej: `[VCTS.14-9] LTM-1070`), dejando atrás las etiquetas de alerta `⚠️ Sin Operador` y `⚠️ Falta Rigger`.
3. No se produce ninguna regresión en proyectos con asignaciones puramente comerciales o previas al módulo relacional.
