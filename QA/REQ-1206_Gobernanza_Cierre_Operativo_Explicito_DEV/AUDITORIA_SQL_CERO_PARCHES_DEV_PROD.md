# AUDITORÍA SQL Y SANEAMIENTO "CERO PARCHES" — REQ-1206 (v2.0.10)

- **Requerimiento:** `REQ-1206` — Gobernanza de Cierre Operativo Explícito y Desacoplamiento Administrativo (OT / EDP / ITS / RRHH)
- **Fecha de Ejecución:** `2026-11-30T14:36:11.070Z`
- **Ambiente Saneado:** **DEV** (`sch_leangsp`, Backend PM2 ID 10 puerto `3006`, Web `/lg-gsp-dev/`, bundle `index-DGh-sEtU.js`)
- **Ambiente Diagnosticado (SOLO LECTURA):** **PROD** (`sch_leangsp_prod`, cero mutaciones ejecutadas)

---

## 1. Resumen Ejecutivo de Despliegue y Saneamiento DEV

| Componente / Indicador | Resultado |
| --- | --- |
| **Bundle Frontend DEV** | `index-DGh-sEtU.js` / `index-BjGL92pj.css` (verificado `/lg-gsp-dev/`, 0 referencias a `/lg-gsp-prod/`) |
| **Backend DEV (6 archivos)** | Subidos a `/home/nodeadmin/proyectos/lean-services-gsp/` y validados con `node --check` (0 errores) |
| **PM2 ID 10 & API 3006** | Reiniciado y `online`; `GET http://127.0.0.1:3006/api/auth/roles` -> **HTTP 200** |
| **Web Pública DEV** | `https://servidor.leanglobal.cl/lg-gsp-dev/` -> **HTTP 200** |
| **OTs DEV en Estado 6/7 (sin ITS CONCLUIDO) ANTES** | **11** |
| **OTs DEV revertidas a Estado 5** | **10** (`145, 108, 95, 92, 90, 86, 75, 56, 44, 31`) |
| **OTs DEV preservadas en Estado 6** | **1** (`146 (RECIBIDO_CONTABILIDAD)`) |
| **OTs DEV en Estado 5 limpiadas de `retorno_concluido` legacy** | **10** (`107, 103, 97, 91, 77, 73, 68, 53, 32, 28`) |
| **OTs DEV en Estado 6/7 (sin ITS CONCLUIDO) DESPUÉS** | **1** (únicamente OT `146` preservada) |
| **OTs DEV con flag `retorno_concluido` remanente DESPUÉS** | **0** |
| **EDPs `CIERRE_MENSUAL` abiertos con `cerrar_ot_al_facturar=true` DEV (ANTES -> DESPUÉS)** | **0 -> 0** |
| **Hard Gate DEV (`tcfg_backlog` / `tcfg_releases`)** | `REQ-1206` = `Implementado` / `v2.0.10` sincronizado en `sch_leangsp` |

---

## 2. Snapshot DEV ANTES del Saneamiento (`sch_leangsp`)

Query de captura: `p.id_proyecto_estado IN (6, 7) AND (p.json_field->>'motivo_desestimacion') IS NULL AND UPPER(COALESCE(its.estado_its, '')) != 'CONCLUIDO'`.

| ID OT | Código | Cliente | Estado Previo | ITS | Retorno Legacy | Cierre Op. | Reports Libres / Total | Jornadas En Curso | EDPs Asociados |
| --- | --- | --- | :---: | --- | :---: | :---: | :---: | :---: | --- |
| 146 | `GSP-2611-91202` | FORESTAL MININCO S.A. | 6 | RECIBIDO_CONTABILIDAD | null | null | 0 / 1 | 0 | EDP-146-01 (PARCIAL_AVANCE / BORRADOR / cerrar=false) |
| 145 | `GSP-2611-91201` | FORESTAL MININCO S.A. | 6 | BORRADOR | null | null | 0 / 1 | 0 | EDP-145-01 (PARCIAL_AVANCE / BORRADOR / cerrar=false) |
| 108 | `GSP-2611-00054` | FERROCARRILES DE  PACIFICO S.A | 6 | SIN_ITS | true | null | 0 / 1 | 0 | EDP-108-01 (PARCIAL_AVANCE / FACTURADO_CONFORME / cerrar=false); EDP-INFO-108-01 (PARCIAL_AVANCE / EMITIDO_INFORMATIVO / cerrar=false) |
| 95 | `GSP-2611-00046` | SUM & SERVICE SPA | 7 | BORRADOR | true | null | 1 / 1 | 0 | Sin EDPs |
| 92 | `GSP-2611-00044` | OD ASESORIA LOGISTICA INTEGRAL SPA | 7 | BORRADOR | null | null | 1 / 1 | 0 | Sin EDPs |
| 90 | `RYL-2611-00003` | SOC EDUCACIONAL TEMUCO S A | 7 | SIN_ITS | null | null | 1 / 1 | 1 | Sin EDPs |
| 86 | `GSP-2611-00039` | CONSTRUCTORA JOMAR LIMITADA | 7 | SIN_ITS | null | null | 0 / 2 | 0 | EDP-086-01 (PARCIAL_AVANCE / BORRADOR / cerrar=false) |
| 75 | `GSP-2611-00029` | CONSTRUCTORA SYGMA SPA | 7 | BORRADOR | true | null | 1 / 1 | 0 | Sin EDPs |
| 56 | `GSP-2611-00017` | CONSTRUCTORA CARRAN S.A | 7 | SIN_ITS | true | null | 1 / 1 | 0 | Sin EDPs |
| 44 | `GSP-2611-00012` | INTERCHILE CLIMA S.A | 7 | EN_REVISION_OPERACIONES | null | null | 1 / 1 | 0 | Sin EDPs |
| 31 | `GSP-2611-00002` | INVERSIONES E INMOBILIARIA PLAENGE CHILE LTDA | 7 | SIN_ITS | null | null | 2 / 2 | 2 | Sin EDPs |

---

## 3. Acciones de Saneamiento Aplicadas en DEV (`sch_leangsp`)

Se crearon previamente las tablas de respaldo `sch_leangsp._bkp_req1206_tpry_proyecto` y `sch_leangsp._bkp_req1206_tedp_estado_pago`.

### 3.1 OTs Revertidas a `id_proyecto_estado = 5` y Limpieza de Flag Legacy

| ID OT | Código | Estado Previo -> Nuevo | Motivo Documentado en `ejecucion_v1.saneamiento_req1206` |
| --- | --- | :---: | --- |
| 145 | `GSP-2611-91201` | 6 -> 5 | EDPs unicamente PARCIAL_AVANCE o BORRADOR con cerrar_ot_al_facturar=false |
| 108 | `GSP-2611-00054` | 6 -> 5 | EDPs unicamente PARCIAL_AVANCE o BORRADOR con cerrar_ot_al_facturar=false; flag legacy retorno_concluido=true sin cierre_operativo ni ITS CONCLUIDO |
| 95 | `GSP-2611-00046` | 7 -> 5 | reports_libres=1 sin EDP FACTURADO_CONFORME; flag legacy retorno_concluido=true sin cierre_operativo ni ITS CONCLUIDO |
| 92 | `GSP-2611-00044` | 7 -> 5 | reports_libres=1 sin EDP FACTURADO_CONFORME |
| 90 | `RYL-2611-00003` | 7 -> 5 | reports_libres=1 sin EDP FACTURADO_CONFORME; mantiene 1 jornada(s) JORNADA_EN_CURSO abiertas |
| 86 | `GSP-2611-00039` | 7 -> 5 | EDPs unicamente PARCIAL_AVANCE o BORRADOR con cerrar_ot_al_facturar=false |
| 75 | `GSP-2611-00029` | 7 -> 5 | reports_libres=1 sin EDP FACTURADO_CONFORME; flag legacy retorno_concluido=true sin cierre_operativo ni ITS CONCLUIDO |
| 56 | `GSP-2611-00017` | 7 -> 5 | reports_libres=1 sin EDP FACTURADO_CONFORME; flag legacy retorno_concluido=true sin cierre_operativo ni ITS CONCLUIDO |
| 44 | `GSP-2611-00012` | 7 -> 5 | reports_libres=1 sin EDP FACTURADO_CONFORME |
| 31 | `GSP-2611-00002` | 7 -> 5 | reports_libres=2 sin EDP FACTURADO_CONFORME; mantiene 2 jornada(s) JORNADA_EN_CURSO abiertas |

### 3.2 OTs en `id_proyecto_estado = 5` con Limpieza de Flag Legacy `retorno_concluido`

| ID OT | Código | Estado | Motivo Documentado en `ejecucion_v1.saneamiento_req1206` |
| --- | --- | :---: | --- |
| 107 | `GSP-2611-00053` | 5 | Limpieza flag legacy retorno_concluido=true en OT abierta (Estado 5) sin ITS CONCLUIDO |
| 103 | `GSP-2611-00051` | 5 | Limpieza flag legacy retorno_concluido=true en OT abierta (Estado 5) sin ITS CONCLUIDO |
| 97 | `GSP-2611-00047` | 5 | Limpieza flag legacy retorno_concluido=true en OT abierta (Estado 5) sin ITS CONCLUIDO |
| 91 | `GSP-2611-00043` | 5 | Limpieza flag legacy retorno_concluido=true en OT abierta (Estado 5) sin ITS CONCLUIDO |
| 77 | `GSP-2611-00031` | 5 | Limpieza flag legacy retorno_concluido=true en OT abierta (Estado 5) sin ITS CONCLUIDO |
| 73 | `GSP-2611-00027` | 5 | Limpieza flag legacy retorno_concluido=true en OT abierta (Estado 5) sin ITS CONCLUIDO |
| 68 | `GSP-2611-00025` | 5 | Limpieza flag legacy retorno_concluido=true en OT abierta (Estado 5) sin ITS CONCLUIDO |
| 53 | `INT-2611-00008` | 5 | Limpieza flag legacy retorno_concluido=true en OT abierta (Estado 5) sin ITS CONCLUIDO |
| 32 | `GSP-2611-00003` | 5 | Limpieza flag legacy retorno_concluido=true en OT abierta (Estado 5) sin ITS CONCLUIDO |
| 28 | `INT-2611-001` | 5 | Limpieza flag legacy retorno_concluido=true en OT abierta (Estado 5) sin ITS CONCLUIDO |

### 3.3 OTs Preservadas (Clasificación Explícita)

| ID OT | Código | Estado Preservado | Estado ITS | Motivo |
| --- | --- | :---: | --- | --- |
| 146 | `GSP-2611-91202` | 6 | RECIBIDO_CONTABILIDAD | Preservada en estado 6 por tener ITS en RECIBIDO_CONTABILIDAD (flujo de revisión contable en curso) |

### 3.4 Snapshot DEV DESPUÉS del Saneamiento (`sch_leangsp`)

- **OTs remanentes en estado 6/7 sin ITS CONCLUIDO:** 1
  - OT `146` (`GSP-2611-91202`): Estado `6`, ITS `RECIBIDO_CONTABILIDAD` (preservada explícitamente)
- **Filas en `tpry_proyecto` con `retorno_concluido` remanente:** 0
- **EDPs `CIERRE_MENSUAL` abiertos con `cerrar_ot_al_facturar = true`:** 0
- **Total OTs con traza auditable `ejecucion_v1.saneamiento_req1206`:** 20

---

## 4. Diagnóstico Clasificado en PRODUCCIÓN (`sch_leangsp_prod` — SOLO LECTURA)

> **Nota de Gobernanza:** Toda la información de esta sección proviene estrictamente de consultas `SELECT` de solo lectura. No se ejecutó ninguna mutación ni despliegue sobre Producción.

### 4.1 Distribución por Clasificación de las 26 OTs Candidatas en PROD

| Clasificación | Cantidad |
| --- | :---: |
| `EN_ESTADO_6_CON_EDP_EN_CONTABILIDAD (retorno legacy / en proceso)` | 10 |
| `FACTURADO_CONFORME_SERVICIO_CORTO (CIERRE_MENSUAL cerrar_ot=true)` | 10 |
| `ANOMALIA_EN_CONTABILIDAD_EN_EST_7 (sin facturar)` | 1 |
| `FACTURADO_CONFORME_CON_JORNADA_EN_CURSO (revisar cierre)` | 2 |
| `RETORNO_LEGACY_SIN_EDP (candidata a revision/reapertura)` | 2 |
| `ANOMALIA_PARCIAL_AVANCE_EN_EST_7 (cerrar_ot=false)` | 1 |

### 4.2 Inventario Completo de OTs en Estado 6/7 sin ITS `CONCLUIDO` en PROD (26 filas)

| ID OT | Código | Cliente | Est. | ITS | Retorno Legacy | En Curso | EDPs | Clasificación |
| --- | --- | --- | :---: | --- | :---: | :---: | --- | --- |
| 151 | `GSP-2611-00081` | SOCIEDAD CONSTRUCTORA COSALPA LTDA | 6 | EN_REVISION_CONTABILIDAD | true | 0 | EDP-151-01 (CIERRE_MENSUAL / EN_CONTABILIDAD / cerrar=true) | `EN_ESTADO_6_CON_EDP_EN_CONTABILIDAD (retorno legacy / en proceso)` |
| 136 | `GSP-2611-00073` | BESALCO DESARROLLOS INMOBILIARIOS S.A | 7 | EN_REVISION_CONTABILIDAD | null | 0 | EDP-GSP-2611-00073-1 (CIERRE_MENSUAL / FACTURADO_CONFORME / cerrar=true) | `FACTURADO_CONFORME_SERVICIO_CORTO (CIERRE_MENSUAL cerrar_ot=true)` |
| 117 | `GSP-2611-00060` | PRODARK SPA | 7 | EN_REVISION_CONTABILIDAD | true | 0 | EDP-GSP-2611-00060-1 (CIERRE_MENSUAL / FACTURADO_CONFORME / cerrar=true) | `FACTURADO_CONFORME_SERVICIO_CORTO (CIERRE_MENSUAL cerrar_ot=true)` |
| 108 | `GSP-2611-00054` | FERROCARRILES DE  PACIFICO S.A | 6 | SIN_ITS | true | 0 | EDP-GSP-2611-00054-1 (CIERRE_MENSUAL / EN_CONTABILIDAD / cerrar=true) | `EN_ESTADO_6_CON_EDP_EN_CONTABILIDAD (retorno legacy / en proceso)` |
| 107 | `GSP-2611-00053` | CONSTRUCTORA CARRAN S.A | 6 | EN_REVISION_CONTABILIDAD | true | 0 | EDP-GSP-2611-00053-1 (CIERRE_MENSUAL / EN_CONTABILIDAD / cerrar=true) | `EN_ESTADO_6_CON_EDP_EN_CONTABILIDAD (retorno legacy / en proceso)` |
| 104 | `GSP-2611-00052` | CATAMUTUN ENERGIA | 6 | SIN_ITS | null | 0 | EDP-GSP-2611-00052-1 (CIERRE_MENSUAL / EN_CONTABILIDAD / cerrar=true) | `EN_ESTADO_6_CON_EDP_EN_CONTABILIDAD (retorno legacy / en proceso)` |
| 103 | `GSP-2611-00051` | FINNING CHILE S.A. | 6 | SIN_ITS | true | 0 | EDP-GSP-2611-00051-1 (CIERRE_MENSUAL / EN_CONTABILIDAD / cerrar=true) | `EN_ESTADO_6_CON_EDP_EN_CONTABILIDAD (retorno legacy / en proceso)` |
| 102 | `GSP-2611-00050` | BESALCO DESARROLLOS INMOBILIARIOS S.A | 7 | SIN_ITS | null | 0 | EDP-GSP-2611-00050-1 (CIERRE_MENSUAL / EN_CONTABILIDAD / cerrar=true) | `ANOMALIA_EN_CONTABILIDAD_EN_EST_7 (sin facturar)` |
| 97 | `GSP-2611-00047` | SUM & SERVICE SPA | 6 | SIN_ITS | true | 0 | EDP-GSP-2611-00047-1 (CIERRE_MENSUAL / EN_CONTABILIDAD / cerrar=true) | `EN_ESTADO_6_CON_EDP_EN_CONTABILIDAD (retorno legacy / en proceso)` |
| 95 | `GSP-2611-00046` | SUM & SERVICE SPA | 7 | BORRADOR | true | 0 | EDP-GSP-2611-00046-1 (CIERRE_MENSUAL / FACTURADO_CONFORME / cerrar=true) | `FACTURADO_CONFORME_SERVICIO_CORTO (CIERRE_MENSUAL cerrar_ot=true)` |
| 92 | `GSP-2611-00044` | OD ASESORIA LOGISTICA INTEGRAL SPA | 7 | BORRADOR | null | 0 | EDP-GSP-2611-00044-1 (CIERRE_MENSUAL / FACTURADO_CONFORME / cerrar=true) | `FACTURADO_CONFORME_SERVICIO_CORTO (CIERRE_MENSUAL cerrar_ot=true)` |
| 91 | `GSP-2611-00043` | J&J MAESJA SPA | 7 | EN_REVISION_CONTABILIDAD | true | 0 | EDP-GSP-2611-00043-1 (CIERRE_MENSUAL / FACTURADO_CONFORME / cerrar=true) | `FACTURADO_CONFORME_SERVICIO_CORTO (CIERRE_MENSUAL cerrar_ot=true)` |
| 90 | `RYL-2611-00003` | SOC EDUCACIONAL TEMUCO S A | 7 | SIN_ITS | null | 1 | EDP-RYL-2611-00003-1 (CIERRE_MENSUAL / FACTURADO_CONFORME / cerrar=true) | `FACTURADO_CONFORME_CON_JORNADA_EN_CURSO (revisar cierre)` |
| 87 | `GSP-2611-00040` | INGETEC CONSTRUCCIONES SPA | 7 | EN_REVISION_CONTABILIDAD | null | 0 | EDP-GSP-2611-00040-1 (CIERRE_MENSUAL / FACTURADO_CONFORME / cerrar=true) | `FACTURADO_CONFORME_SERVICIO_CORTO (CIERRE_MENSUAL cerrar_ot=true)` |
| 86 | `GSP-2611-00039` | CONSTRUCTORA JOMAR LIMITADA | 7 | SIN_ITS | null | 0 | EDP-GSP-2611-00039-1 (CIERRE_MENSUAL / FACTURADO_CONFORME / cerrar=true) | `FACTURADO_CONFORME_SERVICIO_CORTO (CIERRE_MENSUAL cerrar_ot=true)` |
| 77 | `GSP-2611-00031` | CONSTRUCTORA POCURO SPA | 6 | BORRADOR | true | 0 | EDP-GSP-2611-00031-1 (CIERRE_MENSUAL / EN_CONTABILIDAD / cerrar=true) | `EN_ESTADO_6_CON_EDP_EN_CONTABILIDAD (retorno legacy / en proceso)` |
| 75 | `GSP-2611-00029` | CONSTRUCTORA SYGMA SPA | 7 | BORRADOR | true | 0 | EDP-GSP-2611-00029-1 (CIERRE_MENSUAL / FACTURADO_CONFORME / cerrar=true) | `FACTURADO_CONFORME_SERVICIO_CORTO (CIERRE_MENSUAL cerrar_ot=true)` |
| 73 | `GSP-2611-00027` | CATAMUTUN ENERGIA | 6 | EN_REVISION_CONTABILIDAD | true | 0 | EDP-GSP-2611-00027-1 (CIERRE_MENSUAL / EN_CONTABILIDAD / cerrar=true) | `EN_ESTADO_6_CON_EDP_EN_CONTABILIDAD (retorno legacy / en proceso)` |
| 68 | `GSP-2611-00025` | CANADA HOUSE SPA | 6 | SIN_ITS | true | 0 | EDP-GSP-2611-00025-1 (CIERRE_MENSUAL / EN_CONTABILIDAD / cerrar=true) | `EN_ESTADO_6_CON_EDP_EN_CONTABILIDAD (retorno legacy / en proceso)` |
| 56 | `GSP-2611-00017` | CONSTRUCTORA CARRAN S.A | 7 | SIN_ITS | true | 0 | EDP-GSP-2611-00017-1 (CIERRE_MENSUAL / FACTURADO_CONFORME / cerrar=true) | `FACTURADO_CONFORME_SERVICIO_CORTO (CIERRE_MENSUAL cerrar_ot=true)` |
| 53 | `INT-2611-00008` | - | 6 | SIN_ITS | true | 0 | Sin EDPs | `RETORNO_LEGACY_SIN_EDP (candidata a revision/reapertura)` |
| 44 | `GSP-2611-00012` | INTERCHILE CLIMA S.A | 7 | EN_REVISION_OPERACIONES | null | 0 | EDP-GSP-2611-00012-1 (PARCIAL_AVANCE / FACTURADO_CONFORME / cerrar=false) | `ANOMALIA_PARCIAL_AVANCE_EN_EST_7 (cerrar_ot=false)` |
| 34 | `GSP-2611-00005` | BESALCO DESARROLLOS INMOBILIARIOS S.A | 7 | EN_REVISION_CONTABILIDAD | null | 0 | EDP-GSP-2611-00005-1 (CIERRE_MENSUAL / FACTURADO_CONFORME / cerrar=true) | `FACTURADO_CONFORME_SERVICIO_CORTO (CIERRE_MENSUAL cerrar_ot=true)` |
| 32 | `GSP-2611-00003` | GERARD BARTHOU | 6 | BORRADOR | true | 0 | EDP-032-01 (CIERRE_MENSUAL / EN_CONTABILIDAD / cerrar=true) | `EN_ESTADO_6_CON_EDP_EN_CONTABILIDAD (retorno legacy / en proceso)` |
| 31 | `GSP-2611-00002` | INVERSIONES E INMOBILIARIA PLAENGE CHILE LTDA | 7 | SIN_ITS | null | 2 | EDP-GSP-2611-00002-1 (CIERRE_MENSUAL / FACTURADO_CONFORME / cerrar=true) | `FACTURADO_CONFORME_CON_JORNADA_EN_CURSO (revisar cierre)` |
| 28 | `INT-2611-001` | - | 6 | SIN_ITS | true | 0 | Sin EDPs | `RETORNO_LEGACY_SIN_EDP (candidata a revision/reapertura)` |

### 4.3 EDPs `CIERRE_MENSUAL` Abiertos en PROD con `cerrar_ot_al_facturar = true` (22 filas)

Estos EDPs aún están en estado abierto (`EN_CONTABILIDAD`) y poseen `cerrar_ot_al_facturar = true` heredado del antiguo valor por defecto:

| ID EDP | ID OT | Código OT | Estado OT | N° EDP | Estado EDP | `cerrar_ot_al_facturar` |
| :---: | :---: | --- | :---: | --- | --- | :---: |
| 37 | 32 | `GSP-2611-00003` | 6 | `EDP-032-01` | EN_CONTABILIDAD | true |
| 36 | 154 | `GSP-2611-00084` | 5 | `EDP-154-01` | EN_CONTABILIDAD | true |
| 35 | 132 | `GSP-2611-00070` | 5 | `EDP-132-01` | EN_CONTABILIDAD | true |
| 34 | 133 | `GSP-2611-00071` | 5 | `EDP-133-01` | EN_CONTABILIDAD | true |
| 33 | 148 | `GSP-2611-00078` | 5 | `EDP-148-01` | EN_CONTABILIDAD | true |
| 32 | 151 | `GSP-2611-00081` | 6 | `EDP-151-01` | EN_CONTABILIDAD | true |
| 31 | 83 | `GSP-2611-00036` | 5 | `EDP-083-01` | EN_CONTABILIDAD | true |
| 28 | 107 | `GSP-2611-00053` | 6 | `EDP-GSP-2611-00053-1` | EN_CONTABILIDAD | true |
| 27 | 76 | `GSP-2611-00030` | 5 | `EDP-GSP-2611-00030-1` | EN_CONTABILIDAD | true |
| 26 | 74 | `GSP-2611-00028` | 5 | `EDP-GSP-2611-00028-1` | EN_CONTABILIDAD | true |
| 25 | 73 | `GSP-2611-00027` | 6 | `EDP-GSP-2611-00027-1` | EN_CONTABILIDAD | true |
| 24 | 51 | `GSP-2611-00015` | 5 | `EDP-GSP-2611-00015-1` | EN_CONTABILIDAD | true |
| 21 | 62 | `GSP-2611-00020` | 5 | `EDP-GSP-2611-00020-1` | EN_CONTABILIDAD | true |
| 18 | 108 | `GSP-2611-00054` | 6 | `EDP-GSP-2611-00054-1` | EN_CONTABILIDAD | true |
| 17 | 105 | `RYL-2611-00004` | 5 | `EDP-RYL-2611-00004-1` | EN_CONTABILIDAD | true |
| 16 | 104 | `GSP-2611-00052` | 6 | `EDP-GSP-2611-00052-1` | EN_CONTABILIDAD | true |
| 15 | 103 | `GSP-2611-00051` | 6 | `EDP-GSP-2611-00051-1` | EN_CONTABILIDAD | true |
| 14 | 102 | `GSP-2611-00050` | 7 | `EDP-GSP-2611-00050-1` | EN_CONTABILIDAD | true |
| 13 | 97 | `GSP-2611-00047` | 6 | `EDP-GSP-2611-00047-1` | EN_CONTABILIDAD | true |
| 8 | 77 | `GSP-2611-00031` | 6 | `EDP-GSP-2611-00031-1` | EN_CONTABILIDAD | true |
| 6 | 68 | `GSP-2611-00025` | 6 | `EDP-GSP-2611-00025-1` | EN_CONTABILIDAD | true |
| 5 | 63 | `GSP-2611-00021` | 5 | `EDP-GSP-2611-00021-1` | EN_CONTABILIDAD | true |

### 4.4 OTs en Estado 5 en PROD con Flag Legacy `retorno_concluido = true`

- Total detectado: **0** OTs (``).
