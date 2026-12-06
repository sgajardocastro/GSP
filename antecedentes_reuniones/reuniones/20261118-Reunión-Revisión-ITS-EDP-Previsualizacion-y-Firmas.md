# 📝 Minuta de Reunión: Estandarización de Previsualización PDF sin Firma Obligatoria, Homologación de Cálculo ITS/EDP y Corrección de Persistencia en Casos 044 y 046

- **Fecha y Hora:** Miércoles 18 de noviembre de 2026 (`CLT / GMT-03:00`).
- **Proyecto:** Plataforma de Gestión Operativa y Liquidación de Servicios — **Grúas San Pablo (GSP)**.
- **Participantes Asistentes:**
  - **Jorge Ponce** — Jefe de Operaciones, Grúas San Pablo (`jponce@arriendosanpablo.cl`).
  - **Alfonso Porperrello** — Product Manager / Coordinación Operativa GSP (`alfonsoporperello@gmail.com`).
  - **Yiara Mendoza / Control Flota** — Control de Gestión y Facturación GSP (`controlflota@arriendosanpablo.cl` / `ymendoza@arriendosanpablo.cl`).
  - **Sergio Gajardo** — Director de Proyecto y Arquitecto Principal, LeanGlobal (`sgajardoc@gmail.com`).
- **Stakeholders / Comité de Escalamiento Mencionados:**
  - **Nicolás Ceballos** — Programa de control de tecnologías de información (reportado conforme).
  - **Inarco** — Mandante operativo (procesos cerrados exitosamente el día anterior).
  - **Departamento de Contabilidad GSP** — Destinatario final de los estados de pago y reportes validados.
- **Enlaces y Registros Oficiales:**
  - **Evento de Calendario:** [Reqs EDP / ITS — Google Calendar](https://calendar.google.com/calendar/event?eid=MGZtMTlyOWRzdGMxNG50aDRwa25iYTUyY2ggc2dhamFyZG9jQG0)
  - **Transcripción Oficial Google Docs:** [Transcripción Oficial Sesión 18-Nov-2026](https://docs.google.com/document/d/1qwNZJf8Zd_rE2g7gi6h4Pw2SHeT7VXq9qxTsdc-loTo/edit?usp=drive_web&tab=t.timotsyir7ba)

---

## 🎯 1. Resumen Ejecutivo y Contexto 360°

Sesión de revisión técnica y operativa celebrada entre el equipo de Operaciones / Control de Gestión de Grúas San Pablo (Jorge Ponce, Alfonso Porperrello, Yiara Mendoza) y LeanGlobal (Sergio Gajardo) para evaluar el comportamiento del sistema y definir la solución definitiva a las discrepancias observadas en los documentos de cierre operativo (**Informe de Término de Servicio - ITS**) y de liquidación (**Estados de Pago - EDP**).

Se constató que la operación comercial básica (cotizaciones y requerimientos) y el cierre de faenas activas (caso Inarco y control de TI por Nicolás Ceballos) están funcionando de manera estable y con mayor tranquilidad que el mes anterior. Sin embargo, se identificó una fricción crítica de experiencia de usuario y consistencia documental: **la obligatoriedad de firmar un documento para poder visualizar los cambios en el archivo PDF**, lo que bloquea las revisiones previas de Operaciones y Contabilidad. Asimismo, se analizaron fallas específicas de persistencia y cálculo en los casos testigo **044** y **046** (elementos eliminados que reaparecen, error al guardar y omisión de valores de flete/traslado en la previsualización del EDP).

Los 4 ejes estructurales acordados fueron:
1. **Descarte de Parches Transitorios:** Rechazo categórico a implementar informes semanales de transición provisionales; resolución de fondo directa en la arquitectura.
2. **Previsualización de PDF en Tiempo Real (Draft sin Firma Obligatoria):** Permitir generar y previsualizar el PDF del ITS y EDP con los cambios guardados, reservando la firma exclusivamente para el cierre y formalización legal.
3. **Persistencia Limpia de Modificaciones y Eliminaciones (Caso 046):** Corregir la lógica de guardado para que los ítems eliminados (combustible, segunda sección) no reaparezcan al recargar la interfaz.
4. **Homologación de Criterios de Cálculo `Web = PDF = Contabilidad` (Casos 044 y 046):** Alinear el motor de cálculo para reflejar fielmente horas mínimas base, fletes y traslados sin dualidad de criterios.
5. **Cronograma y Despliegue en DEV:** Saneamiento en DEV, importación de datos productivos y validación conjunta comprometida para hoy entre las 15:00 y las 16:00 hrs.

---

## 📌 2. Acuerdos, Decisiones de Negocio y Reglas de Arquitectura

### Matriz de Estado de Decisiones

- **✅ Decisiones Acordadas (En Firme):**
  1. **Previsualización de PDF Previa a la Firma:** En ITS y EDP, el usuario podrá visualizar el PDF en cualquier momento con los cambios guardados (estado borrador / previsualización). La firma (FES / manual) no será requerida para auditar el documento en pantalla ([00:10:05](https://docs.google.com/document/d/1qwNZJf8Zd_rE2g7gi6h4Pw2SHeT7VXq9qxTsdc-loTo/edit?tab=t.timotsyir7ba#heading=h.1vyducnabei4)).
  2. **Descarte de Informe Semanal Transitorio:** No se crearán formatos paralelos ni planillas intermedias; la plataforma oficial es el único canal ([00:04:24](https://docs.google.com/document/d/1qwNZJf8Zd_rE2g7gi6h4Pw2SHeT7VXq9qxTsdc-loTo/edit?tab=t.timotsyir7ba#heading=h.18s52vumiots)).
  3. **Corrección de Persistencia en ITS (Caso 046):** Los ítems eliminados en la interfaz (combustible, adicionales de segunda sección) deben eliminarse físicamente o marcarse `es_oculta = true` / borrarse en `tits_jornada_detalle` sin reaparecer tras recargar ([00:18:30](https://docs.google.com/document/d/1qwNZJf8Zd_rE2g7gi6h4Pw2SHeT7VXq9qxTsdc-loTo/edit?tab=t.timotsyir7ba#heading=h.xs28decvoo4c)).
  4. **Homologación de Traslados y Fletes en EDP (Caso 046):** El cálculo y previsualización del EDP debe reflejar exactamente los valores de flete pactados y los desplazamientos realizados, cuadrando la pantalla con el PDF que recibe Contabilidad ([00:23:26](https://docs.google.com/document/d/1qwNZJf8Zd_rE2g7gi6h4Pw2SHeT7VXq9qxTsdc-loTo/edit?tab=t.timotsyir7ba#heading=h.f7wttnitox7a)).
  5. **Descarte del Caso 029 (Sigma):** Al existir sospecha de intervención manual previa, se descarta como caso de referencia y se adoptan los casos 044 y 046 como testigos canónicos ([00:15:10](https://docs.google.com/document/d/1qwNZJf8Zd_rE2g7gi6h4Pw2SHeT7VXq9qxTsdc-loTo/edit?tab=t.timotsyir7ba#heading=h.f7nhhuiuus9j)).
  6. **Importación de Datos `PROD -> DEV` y Ventana de Validación:** Importar el volcado productivo a desarrollo y entregar entre las 15:00 y las 16:00 hrs para pruebas conjuntas ([00:30:19](https://docs.google.com/document/d/1qwNZJf8Zd_rE2g7gi6h4Pw2SHeT7VXq9qxTsdc-loTo/edit?tab=t.timotsyir7ba#heading=h.qgafavyb7yu8)).
- **⏳ Decisiones Sujetas a Validación / Escalamiento:**
  1. **Validación de Cierre con Contabilidad:** Certificar con el equipo contable que el desglose de fletes y horas mínimas en el EDP 046 cumple con el estándar de facturación una vez reflejado en DEV.

---

### 2.1. Descarte de Soluciones Transitorias y Enfoque en Casos Prioritarios
- **Fuente:** [Transcripción Oficial Sesión 18-Nov-2026 - [00:04:24]](https://docs.google.com/document/d/1qwNZJf8Zd_rE2g7gi6h4Pw2SHeT7VXq9qxTsdc-loTo/edit?tab=t.timotsyir7ba#heading=h.18s52vumiots)
- **Decisión / Regla de Negocio:** Se rechaza de forma unánime la propuesta de mantener un informe de trabajo semanal de transición. La ingeniería se focaliza en resolver la dualidad en el cálculo y la discrepancia entre la vista web y el documento PDF oficial.
- **Impacto en Plataforma / Arquitectura (Spec-Driven):** Se ratifica la arquitectura única Spec-Driven sin ramas paralelas ni parches manuales.

### 2.2. Previsualización PDF sin Firma Obligatoria (Caso 044 - ITS 4404)
- **Fuente:** [Transcripción Oficial Sesión 18-Nov-2026 - [00:06:27]](https://docs.google.com/document/d/1qwNZJf8Zd_rE2g7gi6h4Pw2SHeT7VXq9qxTsdc-loTo/edit?tab=t.timotsyir7ba#heading=h.r4eervuph9yg) y [[00:10:05]](https://docs.google.com/document/d/1qwNZJf8Zd_rE2g7gi6h4Pw2SHeT7VXq9qxTsdc-loTo/edit?tab=t.timotsyir7ba#heading=h.1vyducnabei4)
- **Decisión / Regla de Negocio:** En el Caso 044 (ITS 4404), las 6 horas mínimas modificadas en pantalla no se traspasaban al PDF porque el sistema requería obligatoriamente estampar una firma para compilar el documento. Se acuerda desacoplar la generación de la vista previa del acto de firma: cualquier cambio guardado debe impactar inmediatamente en el PDF previsualizado.
- **Impacto en Plataforma / Arquitectura (Spec-Driven):**
  - **`Spec 46` (ITS) y `Spec 40` (EDP):** El endpoint de generación/descarga de PDF (`GET /api/its/:id/pdf` y `GET /api/estado-pago/:id/pdf`) debe compilar dinámicamente con los datos guardados en base de datos aunque `firma_aprobador` o `firma_cliente` sea `null`, mostrando una marca de agua `"BORRADOR / PREVISUALIZACIÓN"` si no está firmado, y la versión formal final cuando se estampe la firma.
  - En la interfaz web (`ModalITS.vue` y `ModalCaratulaEDP.vue`), se añade botón explícito **"Previsualizar PDF"** accesible antes del flujo de firma.

### 2.3. Persistencia de Eliminación y Guardado en ITS (Caso 046)
- **Fuente:** [Transcripción Oficial Sesión 18-Nov-2026 - [00:18:30]](https://docs.google.com/document/d/1qwNZJf8Zd_rE2g7gi6h4Pw2SHeT7VXq9qxTsdc-loTo/edit?tab=t.timotsyir7ba#heading=h.xs28decvoo4c) y [[00:20:59]](https://docs.google.com/document/d/1qwNZJf8Zd_rE2g7gi6h4Pw2SHeT7VXq9qxTsdc-loTo/edit?tab=t.timotsyir7ba#heading=h.hp1ac8feuslx)
- **Decisión / Regla de Negocio:** En el Caso 046 en DEV (8 hrs mínimas a $90.000), el sistema arrojó error al intentar guardar el ITS y los ítems eliminados (combustible y segunda sección) volvieron a aparecer al recargar. Se define que el guardado debe ser atómico y respetar la supresión de elementos secundarios.
- **Impacto en Plataforma / Arquitectura (Spec-Driven):**
  - Auditoría de `itsController.js`: corregir el método de sincronización de `tits_jornada_detalle` para que elimine físicamente los registros excluidos o persista `es_oculta = true`, y sanear la hidratación para no resucitar elementos desde snapshots JSON antiguos.
  - Gestión de errores con respuestas claras (`HTTP 400/500`) evitando fallos silenciosos.

### 2.4. Homologación de Fletes y Traslados en EDP (Caso 046)
- **Fuente:** [Transcripción Oficial Sesión 18-Nov-2026 - [00:23:26]](https://docs.google.com/document/d/1qwNZJf8Zd_rE2g7gi6h4Pw2SHeT7VXq9qxTsdc-loTo/edit?tab=t.timotsyir7ba#heading=h.f7wttnitox7a) y [[00:28:13]](https://docs.google.com/document/d/1qwNZJf8Zd_rE2g7gi6h4Pw2SHeT7VXq9qxTsdc-loTo/edit?tab=t.timotsyir7ba#heading=h.dyzvcu3vwjey)
- **Decisión / Regla de Negocio:** En el EDP del Caso 046, los valores de flete y traslados no se reflejaban correctamente en la previsualización del sistema frente a los reportes y lo enviado a Contabilidad. Se acuerda unificar la fórmula de traslados en el motor de cálculo.
- **Impacto en Plataforma / Arquitectura (Spec-Driven):**
  - `motorValorizacionService.js`: verificación del mapeo de traslados (`detalle_traslados`) vinculando las cotizaciones comerciales con los registros reales de `tequ_log_desplazamiento` y las jornadas de traslado de `tits_jornada_detalle`.
  - Asegurar consistencia matemática: `Total EDP = Horas Faena + Horas Sobretiempo + Fletes/Traslados + Otros Servicios - Descuentos`.

### 2.5. Descarte de Casos Contaminados (Caso 029 - Sigma)
- **Fuente:** [Transcripción Oficial Sesión 18-Nov-2026 - [00:15:10]](https://docs.google.com/document/d/1qwNZJf8Zd_rE2g7gi6h4Pw2SHeT7VXq9qxTsdc-loTo/edit?tab=t.timotsyir7ba#heading=h.f7nhhuiuus9j)
- **Decisión / Regla de Negocio:** El Caso 029 (Sigma, valor cercano a $1.200.000) se descarta formalmente como referencia de pruebas debido a sospecha fundada de ajustes manuales previos. La validación se centrará en los casos limpios 044 y 046.
- **Impacto en Plataforma / Arquitectura (Spec-Driven):** Se registran 044 y 046 como casos testigo oficiales en la suite de pruebas QA.

---

## 🤝 3. Compromisos y Próximos Pasos (Plan de Acción / TODOs)

| # | Tarea / Entregable | Responsable | Organización | Fecha Límite / Hito | Estado |
| :---: | :--- | :--- | :---: | :---: | :---: |
| 1 | **Implementar previsualización de PDF sin firma obligatoria en ITS y EDP** (desacoplar generación de PDF de la firma, con marca de borrador si aplica). | Sergio Gajardo / Célula | LeanGlobal | 18-Nov-2026 (14:30 hrs) | En curso |
| 2 | **Corregir guardado y persistencia de eliminación en ITS (Caso 046)** (evitar que combustible y secciones suprimidas reaparezcan). | Sergio Gajardo / Célula | LeanGlobal | 18-Nov-2026 (15:00 hrs) | Pendiente |
| 3 | **Homologar cálculo de fletes y traslados en EDP (Caso 046)** en `motorValorizacionService` para cuadratura `Web = PDF = Contabilidad`. | Sergio Gajardo / Célula | LeanGlobal | 18-Nov-2026 (15:30 hrs) | Pendiente |
| 4 | **Importar base de datos productiva hacia DEV (`sch_leangsp`)** con secuencias sincronizadas para certificar los casos reales 044 y 046. | Sergio Gajardo / BD | LeanGlobal | 18-Nov-2026 (15:45 hrs) | Pendiente |
| 5 | **Sesión de pruebas y validación conjunta en ambiente DEV** con casos 044 y 046. | Jorge Ponce / Alfonso Porperrello / Yiara Mendoza / Sergio Gajardo | GSP / LeanGlobal | 18-Nov-2026 (16:00 hrs) | Convocada |

---

## 📅 4. Siguiente Reunión e Hito de Gobernanza

- **Fecha y Hora:** Miércoles 18 de noviembre de 2026, 16:00 hrs (`CLT / GMT-03:00`).
- **Participantes Convocados:** Jorge Ponce, Alfonso Porperrello, Yiara Mendoza y Sergio Gajardo.
- **Foco Principal de la Sesión:** Validación interactiva en DEV (`lg-gsp-dev`) de los Casos 044 (previsualización PDF sin firma en ITS) y 046 (guardado limpio sin reaparición de eliminados y cuadratura de fletes/traslados en EDP), previo a la autorización del despliegue a Producción.
