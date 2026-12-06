# 🛠️ CASO-20261128-02: Resolución de Operador de Relevo en PWA y Multiplicación de 47 Turnos en Consola Web

---

## 1. Ficha del Incidente

- **ID del Caso:** `CASO-20261128-02`
- **Fecha / Hora:** 2026-11-28 18:38 CLT
- **Operador / Usuario Afectado:** Nicolás Ceballos (`id_user: 45`) / Alfonso Porperello (`id_user: 10`)
- **Negocio / OT:** OT `GSP-2611-00088` (Proyecto ID `161`, Constructora Ingevec S.A., Ampliación Portal Temuco)
- **Equipo Involucrado:** TADANO ATF 50 G3 (`VCTR.81-9`, ID `35`)
- **Ambiente:** Producción (`PROD`) y Desarrollo (`DEV`)
- **Severidad:** Crítica (Riesgo de firma legal y emisión de Report Diario con operador incorrecto en faena)
- **Estado:** `RESUELTO Y DESPLEGADO EN PROD Y DEV (PWA + WEB + BACKEND + BD)`

---

## 2. Síntoma Reportado por Terreno

1. **Terreno / Operador (Nicolás Ceballos):** Al ingresar a la PWA móvil en faena Temuco para completar el término del Report Diario Día 1 (28/11/2026), la cabecera de tripulación mostraba de forma fija e inmutable:
   ```
   TRIPULACIÓN
   Op: HUMBERTO CONTRERAS
   Rig: DIEGO OPAZO
   ```
   a pesar de que Nicolás Ceballos estaba asignado a la faena tras reemplazar a Humberto Contreras el día 27/11. Nicolás se encontraba bloqueado de firmar para no suplantar a Humberto.

2. **Jefatura de Operaciones (Alfonso Porperello):** Al ingresar a la consola web (`/crm?id_proyecto=161&subtab=reports`) para auditar la asignación del proyecto, la sección de relevos de la grúa mostraba un acumulado anómalo de **47 selectores de operadores de relevo** (`OP 2` hasta `OP 27+`), alternando repetidamente entre Humberto Alexis Contreras y Nicolás Antonio Ceballos.

---

## 3. Diagnóstico Técnico & Evidencia Empírica

1. **Auditoría en Base de Datos (`sch_leangsp_prod.tpry_rel_persona`):**
   - Se encontraron **49 registros** para el proyecto 161.
   - De estos 49 registros, 47 correspondían al rol `OPERADOR_GRUA`, todos con el mismo equipo (`id_equipo: 35`), generados por duplicaciones sucesivas al guardar la OT desde la interfaz web.
   - En `tedp_reporte_avance`, el reporte #212 (creado automáticamente para el día 28/11/2026) tenía registrado `id_user_operador = 35` (Humberto Contreras).

2. **Auditoría en Backend (`asignacionRecursosController.js`):**
   - Al guardar la asignación (`guardarAsignacionOperativa`), el titular se guardaba con `orden_turno: 1`.
   - Luego, el bucle de `turnos_operadores` recorría el array enviado por el frontend (el cual incluía al titular en la posición 0) e insertaba al titular de nuevo en `orden_turno: 2` y al primer relevo en `orden_turno: 3`.
   - Además, la condición de purga de registros antiguos comparaba únicamente `pPer.id_user === inP.id_user`, por lo que nunca eliminaba registros existentes con el mismo usuario pero diferente orden, provocando una acumulación exponencial en cada guardado.

3. **Auditoría en Frontend PWA (`ReportDiarioIzaje.vue`):**
   - La función `operadorNombre` y `resolverIdOperador()` ejecutaban un `.find(p => p.rol_asignado.includes('OPERADOR'))` sobre el listado devuelto por la API `/api/operaciones/report/contexto/161`.
   - La API ordenaba por `orden_turno ASC`, retornando a Humberto en primer lugar. La PWA seleccionaba ciegamente el primer operador retornado, ignorando completamente quién era el usuario autenticado (`idUserSesion()`) y si la fecha del reporte coincidía con las fechas de inicio/fin del turno asignado.

---

## 4. Causa Raíz de Arquitectura

1. **Falta de Invariante de Sesión Activa en PWA (`INV-REP-RELEVO-01`):** La PWA no priorizaba al operador logueado cuando este formaba parte de la tripulación de la OT, delegando la selección al orden arbitrario de filas en el array devuelto por el backend.
2. **Falta de Validación por Rango de Fechas del Reporte (`INV-REP-RELEVO-02`):** La PWA no contrastaba la `fecha_reporte` del reporte en pantalla contra el rango `fecha_plan_ini` y `fecha_plan_fin` de los relevos asignados.
3. **Desalineación de Contrato Titular vs Relevos (`INV-ASIG-02`):** El frontend web mantenía en `turnos_operadores` al titular en el índice 0, y el backend re-insertaba dicho índice como relevo adicional en cada guardado, sin purgar los órdenes de turno previos por clave compuesta `(id_equipo, orden_turno)`.

---

## 5. Plan de Mitigación y Resolución

### A. Corrección en PWA (`ReportDiarioIzaje.vue`)
- Se actualizaron `operadorNombre` y `resolverIdOperador()`:
  - **Prioridad 1:** Si el usuario autenticado en sesión (`idUserSesion()`) está asignado al equipo con rol de operador/conductor/maquinista, se selecciona con prioridad absoluta.
  - **Prioridad 2:** Si el usuario logueado no es operador (ej: rigger o supervisor), se busca el operador cuyo turno esté vigente para la `fecha_reporte`.
  - **Prioridad 3:** Fallback al operador titular (`orden_turno === 1`).

### B. Corrección en Backend (`reportDiarioController.js` y `asignacionRecursosController.js`)
- En `reportDiarioController.js`: Se enriqueció `getReportContexto` proyectando `fecha_plan_ini`, `fecha_plan_fin` y `orden_turno`, ordenando con prioridad al operador logueado (`idUserReq`) y al turno vigente.
- En `asignacionRecursosController.js`: Se filtró el índice 0 de `turnos_operadores` si coincide con el titular, se desduplicaron las inserciones y se purgó cualquier fila huérfana de turnos previos por `(id_equipo, orden_turno)`.

### C. Corrección en Consola Web (`GestorOportunidades.vue`)
- Se incorporó filtro de deduplicación al hidratar `turnos_operadores` desde la API para evitar arrays con elementos duplicados en memoria.

### D. Saneamiento Quirúrgico en Base de Datos (`sch_leangsp_prod`)
- Se eliminaron las 49 filas zombies de `tpry_rel_persona` en el proyecto 161.
- Se insertó a Humberto Contreras (`id_user: 35`) con estado `REEMPLAZADO` para el día 27/11 (`2026-11-27 08:00` a `2026-11-27 23:59`).
- Se insertó a Nicolás Ceballos (`id_user: 45`) como titular activo `PROGRAMADO` (`2026-11-28 08:00` a `2026-11-30 18:00`, `orden_turno: 1`).
- Se verificó a Diego Opazo (`id_user: 102`) como Rigger activo `PROGRAMADO`.
- Se actualizó el reporte #212 (`2026-11-28`) en `tedp_reporte_avance` asignando `id_user_operador = 45` (Nicolás Ceballos).

### E. Despliegue y Reinicio
- PWA compilada y subida a `/var/www/html/pwa-gsp-prod` y `/var/www/html/pwa-gsp-dev`.
- Consola Web compilada y subida a `/var/www/html/lg-gsp-prod` y `/var/www/html/lg-gsp-dev`.
- Controladores backend actualizados en DEV y PROD.
- Reinicio de PM2 ID 10 (DEV) e ID 13 (PROD). Ambos en estado `online` (0 errores).

---

## 6. Protocolo de Respuesta y Guía al Usuario / Operador

### Mensaje para Nicolás Ceballos (Operador en Faena):
> "Estimado Nicolás, el reporte de hoy (28/11/2026) en la OT GSP-2611-00088 de Ingevec Portal Temuco ha sido regularizado a tu nombre. Por favor, refresca tu aplicación PWA en el celular (o ciérrala y vuelve a entrar). Verás que en la tarjeta de Tripulación ya aparece tu nombre (**Op: NICOLAS CEBALLOS**) y grúa **VCTR.81-9**. Ya puedes registrar tus horas de término y firmar el reporte con total tranquilidad."

### Mensaje para Alfonso Porperello (Jefatura de Operaciones):
> "Alfonso, la asignación de la OT 88 en la consola web ha sido completamente saneada. Se eliminaron las filas repetidas y se corrigió el origen que provocaba la acumulación de turnos al guardar. Nicolás Ceballos figura formalmente como titular de la grúa VCTR.81-9 para los días 28 al 30 de noviembre, y Humberto Contreras quedó registrado en el histórico como reemplazado el día 27."

---

## 7. Lecciones Aprendidas y Acciones Preventivas

1. **Invariante Obligatoria en PWA:** Toda vista de reporte en terreno debe consultar primero la identidad del usuario logueado (`idUserSesion()`) antes de cualquier fallback relacional para evitar la suplantación inadvertida de firmas entre operadores.
2. **Clave de Unicidad y Purga Determinista:** Las tablas de asignación (`tpry_rel_persona`) deben validar unicidad estricta por `(id_proyecto, id_equipo, orden_turno)` en lugar de permitir inserciones ciegas no reconciliadas.
3. **Pruebas de Ciclo E2E:** Cada guardado en la consola web debe probarse de forma determinista para asegurar que el guardado sucesivo sea idempotente (N guardados = misma cantidad de registros).
