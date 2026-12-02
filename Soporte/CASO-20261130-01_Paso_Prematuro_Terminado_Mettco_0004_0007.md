# 🛠️ CASO-20261130-01: Paso Prematuro a Terminado / Contabilidad en OTs METTCO (0004 y 0007) por Detección Indebida de Borrador ITS

---

## 1. Ficha del Incidente

- **ID del Caso:** `CASO-20261130-01`
- **Fecha / Hora:** 2026-11-30 09:11 CLT
- **Operador / Usuario Afectado:** Omar Fuentes (`id_user: 97`) / Claudio Gallardo (`id_user: 62`) / Control de Gestión PMO (Torre de Control)
- **Negocio / OT:** 
  - `GSP-2611-00004` (`id_proyecto: 33`, METTCO SPA, Planta Ferrero - Fundo Caracas)
  - `GSP-2611-00007` (`id_proyecto: 36`, METTCO SPA, Planta Ferrero - Fundo Caracas)
- **Equipos Involucrados:** Camión Pluma Constellation (`RSPL.82-3` / `TRPS.20-8`)
- **Ambiente:** Producción (`PROD`) y Desarrollo (`DEV`)
- **Severidad:** Alta (Procesos en plena ejecución activa movidos a bandeja de Finalizado / Contabilidad)
- **Estado:** `RESUELTO Y VERIFICADO EN PRODUCCIÓN (Columna 5: En Ejecución / Faena)`

---

## 2. Síntoma Reportado por Terreno / Jefatura

En la mañana del lunes 30 de noviembre de 2026, la jefatura detectó que en el tablero Kanban de Torre de Control:
- Los dos proyectos activos de METTCO SPA (`GSP-2611-00004` y `GSP-2611-00007`) aparecían listados dentro de la **Columna 6 ("FINALIZADO / CONTABILIDAD")**.
- Ambos proyectos siguen en faena activa en Planta Ferrero (Fundo Caracas) con operadores trabajando y emitiendo reportes diarios.

---

## 3. Diagnóstico Técnico & Causa Raíz

1. **Estado en Base de Datos PostgreSQL (`sch_leangsp_prod.tpry_proyecto`):**
   - Para ambos proyectos, `p.id_proyecto_estado` se encontraba físicamente en **`5`** (*En Ejecución / Terreno*).
   - Ninguno de los dos proyectos había sido mutado físicamente en la tabla relacional.

2. **Causa Raíz de Inferencia en Backend (`proyectoModel.js`):**
   - En el servidor de Producción, la consulta `getProyectos` evaluaba:
     ```sql
     WHEN p.id_proyecto_estado = 5 AND (
       its.id_its IS NOT NULL
       OR ...
     ) THEN 6
     ```
   - El 26 de noviembre, el analista de operaciones abrió la pestaña de liquidación y generó un borrador de ITS para ambos proyectos (`id_its = 24` para el proyecto 33, e `id_its = 23` para el proyecto 36), quedando ambos en `estado_its = 'BORRADOR'`.
   - Al cumplirse la condición `its.id_its IS NOT NULL` en la consulta `getProyectos`, el backend mutaba el estado en tiempo de ejecución de `5` a `6`, entregando a la Torre de Control `id_proyecto_estado = 6`.

3. **Inconsistencia entre Entornos:**
   - La versión corregida del modelo que restringe el paso a terminado únicamente cuando el ITS está concluido (`UPPER(COALESCE(its.estado_its, '')) IN ('CONCLUIDO', 'APROBADO')`) se encontraba en el repositorio pero no había sido desplegada al servidor remoto de producción.

---

## 4. Plan de Mitigación y Resolución de Fondo

1. **Despliegue del Modelo Homologado en DEV y PROD (`proyectoModel.js`):**
   - Se reemplazó la condición restrictiva en la subconsulta de estado de `proyectoModel.js`:
     ```sql
     UPPER(COALESCE(its.estado_its, '')) IN ('CONCLUIDO', 'APROBADO')
     ```
     Un simple borrador (`BORRADOR` o `EN_ELABORACION`) ya no muta el proyecto a Terminado.
   - Se protegieron los filtros de viajes de retorno exigiendo fecha de llegada efectiva a patio (`fecha_llegada_patio IS NOT NULL`).

2. **Reinicio de Servicios:**
   - Se reiniciaron los procesos PM2 ID `10` (DEV) e ID `13` (PROD). Ambos quedaron en estado `online` (0 errores).

3. **Verificación Empírica:**
   - Se consultó directamente la API de Producción `http://127.0.0.1:3016/api/proyectos`:
     - `GSP-2611-00004` (ID 33): `id_proyecto_estado = 5`. Clasificación Torre: **Columna 5: En Ejecución / Faena**.
     - `GSP-2611-00007` (ID 36): `id_proyecto_estado = 5`. Clasificación Torre: **Columna 5: En Ejecución / Faena**.
   - Ninguno de los dos aparece en Finalizado / Contabilidad.

---

## 5. Protocolo de Respuesta al Usuario

> "Ambos proyectos de METTCO (`GSP-2611-00004` y `GSP-2611-00007`) ya están de vuelta en la **Columna 5: En Ejecución / Faena** de la Torre de Control.
> 
> **Por qué pasó:** Cuando se abrió la pestaña de liquidación el 26 de noviembre, el sistema generó un borrador de ITS. El backend en producción tenía una regla que consideraba 'finalizado' a cualquier proyecto que tuviera un registro de ITS, sin importar que fuera un simple borrador. Se corrigió y desplegó la regla para que solo pase a Terminado cuando el ITS esté **CONCLUIDO** o **APROBADO** por Jefatura."
