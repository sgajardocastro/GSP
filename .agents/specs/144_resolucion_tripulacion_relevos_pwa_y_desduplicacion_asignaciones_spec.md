# SPEC-144: Resolución Determinista de Tripulación en PWA por Sesión Activa/Vigencia Temporal y Erradicación de Duplicación en Guardado de Relevos

- **ID de Especificación:** `SPEC-144`
- **Requerimiento Asociado:** `REQ-1203`
- **Fecha:** 2026-11-28
- **Estado:** EN REVISIÓN / LISTO PARA APROBACIÓN
- **Módulos Afectados:**
  - PWA Móvil: `ejecucion/pwa/src/views/ReportDiarioIzaje.vue`
  - Backend API: `ejecucion/backend_remoto/src/controllers/reportDiarioController.js`
  - Backend API: `ejecucion/backend_remoto/src/controllers/asignacionRecursosController.js`
  - Frontend Web CRM: `ejecucion/frontend/src/views/CRM/GestorOportunidades.vue`
  - Base de Datos: `sch_leangsp_prod.tpry_rel_persona`

---

## 1. Problema Operacional y Contexto Forense

En servicios donde la tripulación se rota por turnos o relevos (como en la OT `GSP-2611-00088`, Proyecto ID 161, Constructora Ingevec - Ampliación Portal Temuco), se manifestaron dos fallas sistémicas críticas:

1. **La PWA no reconoce al operador de relevo logueado:**
   - Nicolás Ceballos (`id_user: 45`) fue enviado a faena en lugar de Humberto Contreras.
   - Nicolás inicia sesión en su teléfono móvil, entra a la PWA y abre la pantalla de *Término de Report (Día 1 de 3, 28/11/2026)*.
   - En pantalla, la tarjeta de tripulación sigue mostrando `Op: HUMBERTO CONTRERAS` y al emitir el report, este se atribuye a Humberto en lugar de Nicolás.
   - **Causa Raíz:** En `ReportDiarioIzaje.vue`, la propiedad computada `operadorNombre` y el helper `resolverIdOperador()` ejecutan un `.find()` sobre la lista de tripulantes sin contrastar contra la identidad del usuario logueado (`idUserSesion()`). Además, el endpoint `/api/operaciones/report/contexto/:id_proyecto` devuelve los operadores históricos ordenados por ID de inserción sin filtrar por la fecha del turno (`fecha_plan_ini` / `fecha_plan_fin`).

2. **Multiplicación y acumulación infinita de relevos en la Consola Web (47 filas):**
   - Al inspeccionar la asignación del proyecto 161 en la consola web, aparecieron 47 filas de operadores alternados entre Humberto Contreras y Nicolás Ceballos.
   - **Causa Raíz:** Desacople entre el array `turnos_operadores` del frontend (que incluye al titular en la posición 0) y el backend `guardarAsignacionOperativa`, que vuelve a insertar la posición 0 como un relevo adicional (`orden_turno: 2`). A su vez, la sentencia de purga en `asignacionRecursosController.js` solo verificaba si `id_user` existía en los nuevos turnos, no por `(id_equipo, orden_turno)`, por lo que ninguna fila zombi era eliminada y en cada guardado se sumaban nuevas filas a la base de datos.

---

## 2. Invariantes del Negocio (SSOT)

### Invariante INV-REP-RELEVO-01: Precedencia Absoluta de la Sesión Activa en la PWA
> *Si el usuario que tiene iniciada la sesión en la PWA (`idUserSesion()`) está asignado formalmente como Operador, Chofer o Conductor a la OT (en cualquier orden de turno), la PWA DEBE resolverlo obligatoriamente a él como el operador activo del Report Diario, estampando su nombre en la tarjeta visual y su `id_user` en el registro `tedp_reporte_avance.id_user_operador`.*

### Invariante INV-REP-RELEVO-02: Resolución Temporal por Fecha de Turno (Fallback Fail-Safe)
> *Si la PWA es consultada por un usuario que no es el operador en faena (por ejemplo, un supervisor o prevencionista), la resolución del operador debe evaluarse según el rango de fechas (`fecha_reporte BETWEEN fecha_plan_ini AND fecha_plan_fin`). El titular solo opera como fallback supletorio si no existe ningún relevo vigente para ese día.*

### Invariante INV-ASIG-02: Idempotencia y Desduplicación Estricta de Relevos
> *Toda operación de guardado en `tpry_rel_persona` debe ser atómica e idempotente por `(id_proyecto, id_equipo, orden_turno)`. Queda estrictamente prohibido que el operador titular se duplique dentro de los relevos (`orden_turno >= 2`), y cualquier fila histórica de relevo que sea quitada de la interfaz debe ser eliminada físicamente (si no tiene reports) o marcada en estado `REEMPLAZADO` (si tiene trazabilidad ejecutada).*

---

## 3. Arquitectura de Solución por Componente

### 3.1. Frontend PWA (`ReportDiarioIzaje.vue`)
- Modificar `operadorNombre` y `resolverIdOperador()`:
  1. Extraer el ID del usuario en sesión mediante `idUserSesion()`.
  2. Evaluar si `uidSesion` coincide con algún registro en `personas.value` con rol de operador (`OPERADOR`, `CHOFER`, `CONDUCTOR`, `MAQUINISTA`).
  3. Si hay match, retornar inmediatamente al operador logueado.
  4. Si no hay match de sesión, buscar en `personas.value` aquel operador cuyo `fecha_ini` y `fecha_fin` contengan a `form.fecha_reporte`.
  5. Fallback final: titular o primer operador del equipo.

### 3.2. Backend API (`reportDiarioController.js` — `getReportContexto`)
- Enriquecer la consulta SQL de `tpry_rel_persona`:
  1. Incluir `rp.fecha_plan_ini`, `rp.fecha_plan_fin`, `rp.orden_turno`, `rp.id_equipo`.
  2. Incorporar en el payload los atributos de vigencia temporal para cada persona.
  3. Ordenar los resultados priorizando:
     - Coincidencia con `fecha_reporte` solicitada (`CURRENT_DATE BETWEEN fecha_plan_ini AND fecha_plan_fin`).
     - Orden de turno (`orden_turno ASC`).
     - Coincidencia con `id_user` solicitante.

### 3.3. Backend API (`asignacionRecursosController.js` — `guardarAsignacionOperativa`)
- Saneamiento de `incomingPersonasMap`:
  1. Validar que si `eqP.turnos_operadores` viene poblado desde la interfaz, se descarte la posición 0 si esta coincide con `eqP.operador_asignado_id`.
  2. Ajustar el bucle de asignación de turnos para que `orden_turno` sea determinista $2..N$.
  3. Corregir la consulta de conciliación para que detecte filas zombis evaluando la clave compuesta `(id_equipo, orden_turno, id_user)` y purgue las filas sobrantes.

### 3.4. Frontend CRM (`GestorOportunidades.vue`)
- En la hidratación de `resumen.equipos_principales`:
  - Asegurar que al cargar `turnos_operadores`, la posición 0 corresponda estrictamente al titular y las posiciones subsecuentes a los relevos, sin reinyectar arrays desfasados.

### 3.5. Base de Datos de Producción (`sch_leangsp_prod.tpry_rel_persona`)
- Datafix de saneamiento para la OT 88 (`id_proyecto = 161`):
  1. Eliminar las 47 filas duplicadas en `tpry_rel_persona`.
  2. Insertar/Alinear limpiamente:
     - Grúa `VCTR.81-9` (`id_equipo = 35` aprox).
     - Operador Titular: Nicolás Ceballos (`id_user = 45`), `orden_turno = 1`, `estado_real = 'PROGRAMADO'`.
     - Rigger: Diego Opazo, `orden_turno = 1`.
     - Humberto Contreras: `REEMPLAZADO` (sin vigencia activa).

---

## 4. Matriz de Verificación y Criterios de Aceptación E2E

| Caso de Prueba | Entrada | Comportamiento Esperado | Criterio de Éxito |
| :--- | :--- | :--- | :--- |
| **TC-01: Lectura PWA Nicolás Ceballos** | Login con cuenta de Nicolás (`id_user: 45`) y apertura de OT 88. | La tarjeta de tripulación muestra `Op: NICOLAS CEBALLOS`. | HTTP 200 en contexto y nombre visible en pantalla sin Humberto. |
| **TC-02: Emisión y Firma de Report** | Nicolás completa término de jornada y firma. | `tedp_reporte_avance.id_user_operador = 45` y firma FES a nombre de Nicolás Ceballos. | Verificación en BD `sch_leangsp_prod`. |
| **TC-03: Guardado en Consola Web** | Entrar a OT 88 en CRM, editar observaciones y pulsar Guardar. | `tpry_rel_persona` mantiene exactamente 2 filas (1 operador, 1 rigger) sin duplicarse a 3 o 47. | Conteo `COUNT(*) = 2` en BD. |
