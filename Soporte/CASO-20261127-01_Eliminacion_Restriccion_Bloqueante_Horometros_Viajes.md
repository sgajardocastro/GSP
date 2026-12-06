# CASO-20261127-01: Bloqueo de Registro de Salida de Viajes por Validación Restrictiva de Horómetro Acumulado

---

## 1. Ficha del Incidente

- **ID del Caso:** `CASO-20261127-01`
- **Fecha / Hora:** 2026-11-27 09:50 CLT
- **Operador / Usuario Afectado:** Claudio Gallardo (`id_user = 62`), conductores y operadores en terreno.
- **Negocio / OT:** OT `GSP-2611-00088` (`id_proyecto = 161`) / `GSP-2611-00065` (`id_proyecto = 122`).
- **Equipo Involucrado:** Grúa Telescópica 70 Ton `TLXF.37-9` (Liebherr LTM-1070, `id_equipo = 39`).
- **Ambiente:** Producción (`PROD`) y Desarrollo (`DEV`).
- **Severidad:** Crítica (Bloqueo en terreno de registro de salida de viajes en PWA).
- **Estado:** `RESUELTO Y DESPLEGADO EN PROD Y DEV` (Backend `v2.0.6`).

---

## 2. Síntoma Reportado por Terreno

Al iniciar la jornada matutina del 27 de noviembre de 2026, el operador Claudio Gallardo no podía registrar la salida del viaje asignado en la aplicación móvil PWA para la grúa `TLXF.37-9`, arrojando error en pantalla (HTTP 500).

La jefatura y el usuario alertaron sobre el bloqueo y exigieron verificar por qué continuaba vigente la restricción bloqueante de horómetros en viajes si se había ordenado previamente eliminar cualquier validación obstructiva de telemetría.

---

## 3. Diagnóstico Técnico & Evidencia Empírica

1. **Inspección de Logs de Producción PM2 (Proceso 13 - `lean-services-gsp-prod`):**
   ```text
   Error registrando salida: Error: El Horómetro de salida (5167 hrs) no puede ser menor al último registro acumulado del equipo (55160158.00 hrs).
       at Object.registrarSalida (/home/nodeadmin/proyectos/lean-services-gsp-prod/src/models/viajeModel.js:396:17)
       at async registrarSalida (/home/nodeadmin/proyectos/lean-services-gsp-prod/src/controllers/viajeController.js:44:27)
   ```

2. **Auditoría en Base de Datos (`sch_leangsp_prod.tequ_equipo`):**
   - El equipo 39 (`TLXF.37-9`) registraba en la columna `horometro_chasis_acumulado` un valor anómalo de `55160158.00` horas.
   - En el histórico de viajes (`tequ_log_desplazamiento`), el viaje #150 registró accidentalmente un valor digitado de 8 dígitos (`55160158`), mientras que el horómetro real del equipo rondaba las 5.155 a 5.167 horas (viaje #131 anterior registró 5.155 hrs).

3. **Disparidad de Código Backend (`viajeModel.js` vs `reportDiarioController.js`):**
   - En `reportDiarioController.js` (líneas 966 y 2207), el requerimiento REQ-1185 había reemplazado exitosamente la excepción de horómetro por `console.warn`.
   - Sin embargo, en `viajeModel.js` (líneas 396 y 636), el requerimiento REQ-1143 solo había modificado el odómetro (`km_inicial`), manteniendo intacto el `throw new Error` sobre `horometro_inicial` y `horometro_final`.

---

## 4. Causa Raíz de Arquitectura

1. **Omisión de Homologación en Capa de Modelos de Desplazamiento:**
   La directriz corporativa de no bloquear la operación en terreno por inconsistencias de odómetros u horómetros se implementó parcialmente en los controladores de Reportes Diarios, pero no se propagó al modelo de viajes (`viajeModel.js`), donde persistía una validación estricta que abortaba la transacción ante cualquier desfase numérico.

2. **Vulnerabilidad de Línea Base Acumulada (`GREATEST`):**
   La lógica de actualización acumulada en `tequ_equipo` aplica `GREATEST(horometro_chasis_acumulado, $2)`, de modo que un solo error de digitación en terreno (ej. 8 dígitos en vez de 4) envenena permanentemente la línea base del equipo en la base de datos, bloqueando a perpetuidad cualquier intento futuro de registrar una salida válida si existe una restricción `throw new Error`.

---

## 5. Plan de Mitigación y Resolución

1. **Desactivación de Excepción Bloqueante en Código (`viajeModel.js`):**
   Se modificaron las líneas 396 y 636 en `src/models/viajeModel.js` tanto en DEV como en PROD:
   - Línea 396 (Salida de Viaje):
     ```javascript
     console.warn(`[REQ-1185] Horómetro de salida (${horometro_inicial} hrs) menor al acumulado (${acum.h_chasis} hrs) para equipo ${eqIdVal}. Restricción bloqueante deshabilitada.`);
     ```
   - Línea 636 (Llegada de Viaje):
     ```javascript
     console.warn(`[REQ-1185] Horómetro de llegada (${horometro_final} hrs) menor a salida (${pv.horometro_inicial} hrs) en viaje ${token_viaje}. Restricción bloqueante deshabilitada.`);
     ```

2. **Saneamiento Determinista de Datos en Base de Datos PROD (`sch_leangsp_prod`):**
   Se restauró el horómetro acumulado real de la grúa `TLXF.37-9` (`id_equipo = 39`):
   ```sql
   UPDATE sch_leangsp_prod.tequ_equipo 
   SET horometro_chasis_acumulado = 5155.00 
   WHERE id_equipo = 39;
   ```

3. **Reinicio de Servicios en PM2:**
   - DEV: Proceso ID 10 reiniciado y verificado.
   - PROD: Proceso ID 13 reiniciado y verificado (`uptime` estable, 0% CPU, 82 MB memoria).
   - Preservación estricta de la versión del sistema en `v2.0.6` sin incremento de versión.

---

## 6. Protocolo de Respuesta y Guía al Usuario / Operador

El operador Claudio Gallardo (y cualquier otro conductor) puede abrir normalmente la PWA y presionar **"Registrar Salida"** o **"Registrar Llegada"** con los datos reales del horómetro de la máquina. El sistema procesará y guardará el viaje sin generar ningún tipo de bloqueo ni error 500.

---

## 7. Lecciones Aprendidas y Acciones Preventivas

1. **Principio de Operación Continua en Terreno:**
   Ninguna validación de telemetría secundaria (odómetro, horómetro motor, horómetro grúa) debe abortar transacciones críticas de despacho u operación en faena. Cualquier discrepancia debe registrarse como warning/auditoría y permitir que el flujo de trabajo continúe.

2. **Auditoría Transversal de Cláusulas `throw new Error`:**
   Se mantendrá una regla estricta en el pipeline de desarrollo para auditar modelos y controladores y evitar la reintroducción de excepciones bloqueantes en flujos de terreno.
