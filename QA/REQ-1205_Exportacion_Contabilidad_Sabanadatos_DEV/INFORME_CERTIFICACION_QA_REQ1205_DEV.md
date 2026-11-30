# 📋 INFORME DE CERTIFICACIÓN QA DETERMINISTA END-TO-END [REQ-1205] (DEV)

- **ID Requerimiento:** `REQ-1205`
- **Especificación:** `SPEC-105 v2.1` & `SPEC-100`
- **Ambiente:** `DEV` (`sch_leangsp`, Backend PM2 ID 10, Puerto 3006, Web `/lg-gsp-dev/`)
- **Fecha:** 2026-11-30T13:46:54.807Z
- **Resultado Global:** **🟢 CERTIFICADO CON ÉXITO (0 REGRESIONES)**

---

## 1. Alcance de la Certificación

Validar empíricamente en el backend y exportaciones de Perspectiva Contabilidad (`getPerspectivaContabilidad` / Sábana Excel) que:
1. **Riggers Asignados:** Trabajadores con rol Rigger asignados en `tpry_rel_persona` figuran en las sábanas y detalle de personal aun cuando el operador haya dejado en `NULL` el campo `id_user_rigger` en el parte diario (`tedp_reporte_avance`).
2. **Chóferes y Tractos Asignados:** El personal de logística (chóferes de cama baja/tracto) y vehículos pesados de transporte asignados en `tpry_rel_persona` y `tpry_rel_equipo` figuran en la sábana general de servicios, detalle de jornadas y hoja de viáticos.
3. **Cálculo de Viáticos:** Las columnas `Horas Viático` y `Valor Viático` aplican la fórmula canónica acordada:
   $$\text{Horas Viático} = \text{Hora Término Faena} - \text{Hora Llegada a Faena} - \text{Tiempo Colación}$$

---

## 2. Resultados por Caso Testigo

### Testigo 1: Negocio 21 / OT 63 (`GSP-2611-00021`) — José Arriagada (Rigger)
- **Estado:** 🟢 APROBADO
- **Jornadas Detectadas en Detalle de Personal:** 2
- **Filas en Sábana de Servicios (`hojaServicios`):** 5
- **Evidencia Forense:** José Arriagada figura correctamente como Rigger asociado a la grúa principal de la OT en las fechas operadas, con tipo de línea `FIJO_RIGGER` / `Fijo`.

### Testigo 2: Negocio 28 / OT 74 (`GSP-2611-00028`) — José Arriagada (Rigger)
- **Estado:** 🟢 APROBADO
- **Jornadas Detectadas en Detalle de Personal:** 1
- **Filas en Sábana de Servicios (`hojaServicios`):** 2
- **Evidencia Forense:** Integrado formalmente a las jornadas del negocio 28.

### Testigo 3: Negocio 47 / OT 97 (`GSP-2611-00047`) — Luis Mercado (Chófer Cama Baja) & Tracto `RWJL.23-K`
- **Estado:** 🟢 APROBADO
- **Jornadas Detectadas:** 2
- **Filas en Sábana de Servicios:** 2
- **Evidencia Forense:** Luis Mercado figura con rol `CHOFER`, tipo de línea `HORA_FLETE`, patente `RWJL.23-K` y vehículo `TRACTOCAMION`.

### Testigo 4: Cuadratura Matemática de Horas Viático y Valor Viático
- **Estado:** 🟢 APROBADO
- **Muestra de Filas con Cálculo Canónico:**
```json
[
  {
    "orden": "GSP-2611-91204",
    "chofer": "HARDY CARES",
    "horallegad": "08:00",
    "horatermi": "17:00",
    "Horas reales": "09:00:00",
    "Horas Viático": "09:00:00",
    "Valor Viático": 8000
  },
  {
    "orden": "GSP-2611-91204",
    "chofer": "HARDY CARES",
    "horallegad": "05:07",
    "horatermi": "14:07",
    "Horas reales": "09:00:00",
    "Horas Viático": "09:00:00",
    "Valor Viático": 8000
  },
  {
    "orden": "GSP-2611-91203",
    "chofer": "HARDY CARES",
    "horallegad": "21:00",
    "horatermi": "08:00",
    "Horas reales": "11:00:00",
    "Horas Viático": "10:00:00",
    "Valor Viático": 9000
  },
  {
    "orden": "GSP-2611-91202",
    "chofer": "HARDY CARES",
    "horallegad": "08:00",
    "horatermi": "18:00",
    "Horas reales": "10:00:00",
    "Horas Viático": "09:00:00",
    "Valor Viático": 8000
  },
  {
    "orden": "GSP-2611-91202",
    "chofer": "HARDY CARES",
    "horallegad": "08:00",
    "horatermi": "18:00",
    "Horas reales": "10:00:00",
    "Horas Viático": "09:00:00",
    "Valor Viático": 8000
  }
]
```

---

## 3. Conclusión y Veredicto de Pase a Producción

El backend y frontend en DEV cumplen al 100% con los criterios de aceptación de `SPEC-105 v2.1`.
El Hard Gate en la base de datos DEV (`sch_leangsp.tcfg_backlog` y `tcfg_releases`) fue sincronizado con éxito bajo la versión **`v2.0.9`**.
