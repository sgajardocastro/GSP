# 📝 Minuta de Reunión: Sesión de Contingencia — Pausa de Reestructuración Comercial, Réplica PROD->DEV y Estabilización Integral PWA / ITS / EDP

- **Fecha y Hora:** Martes 17 de noviembre de 2026 (`CLT / GMT-03:00`).
- **Proyecto:** Plataforma de Gestión Operativa y Liquidación de Servicios — **Grúas San Pablo (GSP)**.
- **Participantes Asistentes:**
  - **Jorge Ponce** — Jefe de Operaciones, Grúas San Pablo (`jponce@arriendosanpablo.cl`).
  - **Alfonso Porperrello** — Product Manager / Coordinación Operativa GSP (`alfonsoporperello@gmail.com`).
  - **Yiara Mendoza** — Control de Gestión y Facturación GSP (`ymendoza@arriendosanpablo.cl`).
  - **Sergio Gajardo** — Director de Proyecto y Arquitecto Principal, LeanGlobal (`sgajardoc@gmail.com`).
- **Stakeholders / Comité de Escalamiento Mencionados:**
  - **Gerencia General y Contabilidad GSP** — Destinatarios de la salida ITS y Dossier EDP.
  - **Operadores de Terreno y Riggers** — Usuarios finales de la PWA móvil (Viajes, Report Diario y Actas 360°).
- **Enlaces y Registros Oficiales:**
  - **Transcripción Oficial Google Docs:** [Transcripción Oficial Sesión 17-Nov-2026](https://docs.google.com/document/d/1U4mBdHKDQi_3qP2tgEJxB7Ko22XaT59F7s5v6xWYT40/edit?usp=drive_web&tab=t.46hu5uit4ufv)

---

## 🎯 1. Resumen Ejecutivo y Contexto 360°

Sesión de contingencia operativa convocada para detener la dispersión de cambios sobre la reestructuración comercial y concentrar toda la capacidad de ingeniería en **estabilizar el flujo operacional productivo actual (`OT -> PWA -> Report Diario -> ITS -> EDP`)** usando un ambiente de desarrollo (`DEV`) fielmente replicado desde Producción (`PROD`). Se acordó un plan de acción inmediato (`REQ-1185`) para blindar la integridad relacional en PostgreSQL (`sch_leangsp`), eliminar errores de sincronización de fechas UTC y discrepancias entre pantalla, API y PDF en ITS/EDP, desbloquear la operación en terreno en PWA y garantizar la trazabilidad multi-máquina sin duplicidades.

Los ejes estructurales abordados fueron:
1. **Pausa Temporal de Reestructuración Comercial:** Suspensión temporal del despliegue de la nueva estructura por líneas de negocio en PROD hasta consolidar y estabilizar la operación vigente.
2. **Réplica Fiel `PROD -> DEV` y Sincronización de Secuencias:** Clonación de datos/código hacia DEV (`sch_leangsp`) con alineación integral de todas las secuencias (`SERIAL` / `nextval`) para evitar errores de llave duplicada (`23505`).
3. **Estabilización PWA en Terreno (`Report Diario`, `Actas 360°` y `Retorno Autónomo`):** Blindaje de unicidad multi-máquina, contrato dual de firma (`Base64` + `id_doc_firma_cliente` + `contingencia_sin_firma`), retiro de candados en Actas 360° y endpoint de retorno autónomo.
4. **Estabilización Financiera ITS y EDP (`motorValorizacionService`):** Unificación bajo un motor único de valorización garantizando paridad matemática `UI = API = PDF` y eliminación de desfases de fechas UTC.

---

## 📌 2. Acuerdos, Decisiones de Negocio y Reglas de Arquitectura

### Matriz de Estado de Decisiones

- **✅ Decisiones Acordadas (En Firme):**
  1. **Pausa de Reestructuración Comercial:** Se congela temporalmente el rollout de la reestructuración comercial en Producción para priorizar la estabilidad operacional diaria (`OT`, `PWA`, `Report Diario`, `ITS` y `EDP`).
  2. **Réplica `PROD -> DEV` (`sch_leangsp`):** Todo diagnóstico, migración DDL y prueba E2E de estabilización se ejecuta exclusivamente sobre el esquema DEV `sch_leangsp` (prohibida toda intervención directa en `sch_leangsp_prod` sin validación previa).
  3. **Estabilización PWA / Report Diario (`REQ-1185`):** Blindaje relacional en `tpry_rel_equipo`/`tpry_rel_persona` (`id_linea_servicio`, `activo`), índice único parcial `uq_tedp_proy_dia_eq_activo` en `tedp_reporte_avance` (soporte multi-máquina por día, cero duplicados), contrato dual de firma (`Base64` + `id_doc_firma_cliente` + `contingencia_sin_firma`), retiro de candados en Actas 360° y endpoint `POST /api/operaciones/report/retorno-autonomo`.
  4. **Estabilización ITS / EDP (`REQ-1185`):** Consolidación del cálculo en `motorValorizacionService` con paridad estricta `UI = API = PDF` y manejo de fechas locales (`America/Santiago`) sin desfase UTC.
- **⏳ Decisiones Sujetas a Validación / Escalamiento:**
  1. **Ventana de Paso a Producción:** Una vez certificadas las pruebas E2E en DEV (`lg-gsp-dev` / `pwa-gsp-dev`) por Yiara Mendoza, Alfonso Porperrello y Jorge Ponce, se coordinará la ventana de despliegue controlada a PROD.

### 2.1. Pausa de Reestructuración Comercial y Foco en Estabilización Operacional
- **Fuente:** [Transcripción Oficial Sesión 17-Nov-2026](https://docs.google.com/document/d/1U4mBdHKDQi_3qP2tgEJxB7Ko22XaT59F7s5v6xWYT40/edit?usp=drive_web&tab=t.46hu5uit4ufv)
- **Decisión / Regla de Negocio:** Operaciones y Control de Gestión (Jorge Ponce, Alfonso Porperrello, Yiara Mendoza) junto a LeanGlobal acuerdan pausar temporalmente los cambios de reestructuración comercial por líneas de negocio para concentrarse en corregir de fondo las fricciones operativas y de liquidación que afectan el cierre de servicios y la facturación.
- **Impacto en Plataforma / Arquitectura (Spec-Driven):** Se documenta el hito `REQ-1185` en las 6 especificaciones canónicas del flujo (`Specs 16, 33, 34, 40, 46, 55`) y se mantiene el feature flag comercial desacoplado sin impactar Producción.

### 2.2. Réplica `PROD -> DEV`, Blindaje Relacional y Sincronización de Secuencias
- **Fuente:** [Transcripción Oficial Sesión 17-Nov-2026](https://docs.google.com/document/d/1U4mBdHKDQi_3qP2tgEJxB7Ko22XaT59F7s5v6xWYT40/edit?usp=drive_web&tab=t.46hu5uit4ufv)
- **Decisión / Regla de Negocio:** Se replica el estado real de Producción hacia DEV (`sch_leangsp`) para reproducir y sanear de raíz los casos reales (incluyendo proyectos multi-máquina como Sygma ID 75) sin riesgo productivo.
- **Impacto en Plataforma / Arquitectura (Spec-Driven):**
  - Migración idempotente `ejecucion/bd/migrations/20261117_contingencia_blindaje_relacional_dev.sql` en `sch_leangsp`: columnas `id_linea_servicio` y `activo` + índices en `tpry_rel_equipo` y `tpry_rel_persona`; blindaje de `tpry_linea_servicio`; columnas `id_doc_*` en `tedp_reporte_avance`; índice único parcial `uq_tedp_proy_dia_eq_activo` y resincronización masiva de todas las secuencias (`setval(..., GREATEST(COALESCE(MAX(pk), 1), 1))`).

### 2.3. Estabilización de PWA, Report Diario, Actas 360° y Retorno Autónomo
- **Fuente:** [Transcripción Oficial Sesión 17-Nov-2026](https://docs.google.com/document/d/1U4mBdHKDQi_3qP2tgEJxB7Ko22XaT59F7s5v6xWYT40/edit?usp=drive_web&tab=t.46hu5uit4ufv)
- **Decisión / Regla de Negocio:** Los operadores en terreno no pueden quedar bloqueados por falta de firma presencial ni por candados rígidos en Actas 360° o retornos a base; al mismo tiempo, el sistema debe evitar duplicar reports de una misma máquina el mismo día mientras permite múltiples máquinas en una misma faena.
- **Impacto en Plataforma / Arquitectura (Spec-Driven):**
  - Contrato dual de firma táctil (`Base64` + `id_doc_firma_cliente`) y respaldo `contingencia_sin_firma` auditable.
  - Retiro de candados restrictivos en Actas 360° y habilitación de `POST /api/operaciones/report/retorno-autonomo`.
  - Validación relacional con `activo = TRUE` al resolver equipos y operadores asignados.

### 2.4. Estabilización de ITS y EDP: Motor Único y Fechas sin Desfase UTC
- **Fuente:** [Transcripción Oficial Sesión 17-Nov-2026](https://docs.google.com/document/d/1U4mBdHKDQi_3qP2tgEJxB7Ko22XaT59F7s5v6xWYT40/edit?usp=drive_web&tab=t.46hu5uit4ufv)
- **Decisión / Regla de Negocio:** Control de Gestión (Yiara Mendoza) requiere que las cifras vistas en pantalla web (ITS / EDP), las devueltas por API y las impresas en los PDF oficiales coincidan al 100%, y que las fechas de servicio no sufran corrimientos de un día por zona horaria UTC.
- **Impacto en Plataforma / Arquitectura (Spec-Driven):**
  - `motorValorizacionService` se consolida como fuente única de verdad financiera garantizando paridad `UI = API = PDF` en `Spec 46` (ITS) y `Spec 40` (Dossier EDP).
  - Normalización de fechas calendario en hora local (`America/Santiago`) en backend, PWA, frontend y generadores PDF.

---

## 🤝 3. Compromisos y Próximos Pasos (Plan de Acción / TODOs)

| # | Tarea / Entregable | Responsable | Organización | Fecha Límite / Hito | Estado |
| :---: | :--- | :--- | :---: | :---: | :---: |
| 1 | **Ejecutar migración DDL idempotente y alineación de secuencias en `sch_leangsp` (DEV)** (`20261117_contingencia_blindaje_relacional_dev.sql`). | Sergio Gajardo / Célula BD | LeanGlobal | Inmediato (17-Nov-2026) | En ejecución |
| 2 | **Actualizar las 6 especificaciones canónicas SSOT (`Specs 16, 33, 34, 40, 46, 55`)** con el delta `REQ-1185`. | Sergio Gajardo / Célula | LeanGlobal | Inmediato (17-Nov-2026) | En ejecución |
| 3 | **Desplegar en DEV ajustes Backend, Frontend y PWA (`REQ-1185`):** `motorValorizacionService`, `retorno-autonomo`, contrato dual firma/evidencias, retiro candados Actas 360° y fechas sin desfase UTC. | Sergio Gajardo / Célula | LeanGlobal | Inmediato (DEV) | En curso |
| 4 | **Certificar flujo E2E en DEV (`lg-gsp-dev` / `pwa-gsp-dev`)** validando multi-máquina (ej. Sygma ID 75), Report Diario, ITS y Dossier PDF EDP (`UI = API = PDF`). | Yiara Mendoza / Alfonso Porperrello / Jorge Ponce | GSP | Posterior a despliegue DEV | Pendiente |
| 5 | **Coordinar ventana controlada de paso a Producción (`PROD`)** tras aprobación explícita de DEV. | Sergio Gajardo / Jorge Ponce | LeanGlobal / GSP | Post-certificación DEV | Pendiente |

---

## 📅 4. Siguiente Reunión e Hito de Gobernanza

- **Fecha y Hora Propuesta:** Por confirmar tras término de pruebas integrales en DEV (`lg-gsp-dev` / `pwa-gsp-dev`).
- **Participantes Convocados:** Jorge Ponce, Alfonso Porperrello, Yiara Mendoza (GSP) y Sergio Gajardo (LeanGlobal).
- **Foco Principal de la Sesión:**
  1. Revisión de evidencia QA E2E en DEV sobre casos reales replicados desde PROD.
  2. Validación de paridad `UI = API = PDF` en ITS y Dossier EDP por parte de Yiara Mendoza.
  3. Autorización ejecutiva para despliegue controlado a Producción.
