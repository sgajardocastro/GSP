# 📝 Minuta de Reunión: Contingencia de Cierre Mensual — Habilitación de Edición Libre en ITS y Sincronización Compatible con Estados de Pago (EDP)

- **Fecha y Hora:** Viernes 27 de noviembre de 2026, 11:30 hrs (`CLT / GMT-03:00`)
- **Proyecto:** Plataforma Integral de Operaciones, Control de Flota y Facturación — **Grúas San Pablo (GSP)** / LeanGlobal
- **Participantes Asistentes:**
  - **Jorge Ponce** — Gerente de Operaciones, Grúas San Pablo (`jponce@arriendosanpablo.cl`)
  - **Sergio Gajardo** — Director de Proyecto & Arquitectura, LeanGlobal (`sgajardoc@gmail.com`)
- **Stakeholders / Comité Operativo Mencionados:**
  - **Yiara Mendoza** — Analista de Control de Gestión / PMO, Grúas San Pablo (`controlflota@arriendosanpablo.cl`)
  - **Alfonso Porperrello** — Product Manager / Contraparte Operativa GSP
  - **Omar & Wilson** — Coordinación Operativa de Grúas y Transporte (Caso testigo ID 20)
  - **Maritza Seguel / Pamela Seguel** — Contabilidad, Facturación DTE Laudus y Tesorería GSP
- **Enlaces y Registros Oficiales:**
  - 📅 [Evento en Google Calendar — Reunión del 27 nov 2026 a las 11:30 GMT-03:00](https://calendar.google.com/calendar/event?eid=NHQ3cTYzdG9oOGNqa2wyaGU2dWdocWp0YjUgc2dhamFyZG9jQG0)
  - 📄 [Transcripción Oficial en Google Docs](https://docs.google.com/document/d/1NdUCr93T5SH_2KClnZeam-5jkL2yE83EVZXxIvIVAbs/edit?usp=drive_web&tab=t.tnpc9sq7i1yh)

---

## 🎯 1. Resumen Ejecutivo y Contexto 360°

Sesión ejecutiva de carácter urgente convocada por **Jorge Ponce** ante el bloqueo operativo en el cierre de facturación de fin de mes ocasionado por rigideces de cálculo en aproximadamente **20 Informes de Término de Servicio (ITS)** provenientes de configuraciones híbridas o incompletas del cotizador comercial. Debido a que la interfaz actual del ITS recalcula forzosamente subtotales, anula tarifas en filas de camiones/viajes y aplica exclusión binaria entre servicios por hora y valores fijos, **Yiara Mendoza** no puede corregir manualmente los montos reales acordados con los clientes ni visar los documentos hacia Contabilidad y Estados de Pago (EDP).

**Ejes estructurales abordados en la sesión:**
1. **Diagnóstico de Casos Reales Bloqueados (~20 OTs):** Análisis del caso testigo de negocio ID 20 (coordinado por Omar y Wilson) con servicio mixto de grúa, traslado de contenedores y camión plano.
2. **Distorsión Matemática en Cuadro de Ingresos y PDF del ITS:** Duplicidad visual y porcentajes incoherentes superiores al `100%` entre horas trabajadas y servicios a valor fijo.
3. **Flexibilización Inmediata (Edición Manual Libre en ITS):** Habilitación de edición manual directa en cabecera, equipos, filas de jornadas/fletes/camiones y resumen de ingresos (homologando la flexibilidad del módulo de transición).
4. **Compatibilidad Aguas Abajo con Estados de Pago (EDP):** Necesidad de que lo editado manualmente por Yiara en el ITS sea 100% trasladable y editable en la Carátula y PDF del Estado de Pago sin que el motor comercial vuelva a pisar los valores corregidos.
5. **Compromiso de Prioridad Máxima y Coordinación con Control de Gestión:** Despliegue prioritario en ambiente `DEV` para validación inmediata y destrabe de los casos acumulados junto a Yiara Mendoza.

---

## 📌 2. Acuerdos, Decisiones de Negocio y Reglas de Arquitectura

### Matriz de Estado de Decisiones
- **✅ Decisiones Acordadas (En Firme):**
  1. Habilitar con prioridad crítica la **edición manual libre de montos, tarifas, subtotales y conceptos en el ITS** (`ModalITS.vue`), eliminando las sobreescrituras automáticas que fuerzan `$0` o impiden combinar valores fijos, camiones de apoyo y fletes.
  2. Garantizar **compatibilidad directa e integridad matemática 1:1 hacia el Estado de Pago (EDP)** (`ModalCaratulaEDP.vue` + `edpPdfService.js`), permitiendo a Control de Gestión (Yiara Mendoza) sincronizar en 1 clic lo liquidado en el ITS y editar libremente líneas, glosas, cantidades y precios unitarios del EDP antes del cierre contable.
  3. Validar primero en entorno **`DEV` (`lg-gsp-dev`)** antes de promover a Producción.
- **⏳ Decisiones Sujetas a Seguimiento Operativo:**
  1. Coordinación directa con **Yiara Mendoza** para destrabar el lote de ~20 casos retenidos de cierre de mes una vez habilitada la funcionalidad.
  2. Refactorización estructural futura del configurador comercial de preventa (fuera de la contingencia inmediata de cierre mensual).

---

### 2.1. Caso Testigo de Servicios Mixtos / Híbridos y Bloqueo de Filas en `$0`
- **Marca de tiempo trazable:** [[00:01:42]](https://docs.google.com/document/d/1NdUCr93T5SH_2KClnZeam-5jkL2yE83EVZXxIvIVAbs/edit?tab=t.tnpc9sq7i1yh#heading=h.zh82lgkxqe7c)
- **Decisión / Regla de Negocio:** En operaciones reales como el negocio identificador `20` (coordinado por Omar y Wilson), un mismo servicio puede componerse de múltiples partidas fijas y logísticas combinadas que suman **`$650.000`** netos (ej. `$250.000` por movimiento de contenedores + `$200.000` por traslado de 2 contenedores + `$200.000` por camión plano de apoyo). El sistema no debe anular en `$0` las filas de camiones/traslados ni restringir el valor fijo únicamente a la primera fila de jornada.
- **Impacto en Plataforma / Arquitectura (`SPEC-046`):**
  - Se elimina la exclusión binaria `esServicioValorFijo` en `ModalITS.vue`, `itsController.js` e `itsPdfService.js`.
  - Se habilita edición directa de `Tarifa ($)` y `Subtotal ($)` por fila en todas las jornadas (incluyendo `Traslado`, `Registro de Viaje`, `Camión / Apoyo` y `Valor Fijo`) respetando el flag `subtotal_manual` sin reseteos automáticos en `recalcularTotales` ni al recargar `getITS`.

### 2.2. Corrección de Porcentajes e Ingresos Desglosados (`100.0%` Exacto) y Desbloqueo de Aprobación
- **Marcas de tiempo trazables:** [[00:03:30]](https://docs.google.com/document/d/1NdUCr93T5SH_2KClnZeam-5jkL2yE83EVZXxIvIVAbs/edit?tab=t.tnpc9sq7i1yh#heading=h.njr2svv7yq3z) y [[00:04:50]](https://docs.google.com/document/d/1NdUCr93T5SH_2KClnZeam-5jkL2yE83EVZXxIvIVAbs/edit?tab=t.tnpc9sq7i1yh#heading=h.x8qcxc9xkiim)
- **Decisión / Regla de Negocio:** Aunque inicialmente se había diseñado una lógica estricta conversada con Alfonso para impedir desviaciones respecto a la cotización, los errores de origen comercial dejan a **Yiara Mendoza** con las manos atadas sin poder aprobar ni corregir documentos que muestran porcentajes erróneos (ej. `$650.000` al `100%` en horas trabajadas más `$250.000` adicionales en servicio fijo en el PDF). El resumen de ingresos debe separar limpiamente las 3 bolsas (`Horas Trabajadas`, `Servicio / Valor Fijo` y `Fletes / Traslados`) sumando exactamente el `100%` tanto en Web como en PDF.
- **Impacto en Plataforma / Arquitectura (`SPEC-046`):**
  - Paridad estricta de 3 líneas de ingreso en Sección 4 de `ModalITS.vue` e `itsPdfService.js`: `ingresoHoras + ingresoFijo + ingresoFletes === total_ingresos_facturables (100.0%)`, con capacidad de override manual explícito persistido en `tits_informe_termino.categorias_sin_costo->'edicion_libre_v1'`.

### 2.3. Edición Libre Homologada al Modal de Transición y Sincronización hacia EDP
- **Marca de tiempo trazable:** [[00:06:02]](https://docs.google.com/document/d/1NdUCr93T5SH_2KClnZeam-5jkL2yE83EVZXxIvIVAbs/edit?tab=t.tnpc9sq7i1yh#heading=h.c6v7xi8ewnwd)
- **Decisión / Regla de Negocio:** Se acuerda habilitar edición libre de campos en el ITS (tal como operaba el formulario de transición) para modificar partidas simples como los `$200.000` de un camión o ajustar equipos/glosas, asegurando que dichos valores puedan reflejarse sin fricción en los Estados de Pago (`EDP`) para no frenar la facturación de cierre de mes.
- **Impacto en Plataforma / Arquitectura (`SPEC-038` — `INV-EDP-13`):**
  - Se amplía la gobernanza RBAC de edición de líneas de cobro del EDP (mientras no esté en `FACTURADO_CONFORME`) a **Control de Gestión (`Yiara Mendoza`)**, **Jefatura de Operaciones (`Jorge Ponce`)**, **Contabilidad/Tesorería (`Maritza / Pamela Seguel`)** y **Administración (`Sergio Gajardo`)**.
  - Se incorpora en `ModalCaratulaEDP.vue` edición completa de líneas (agregar/eliminar fila, editar concepto/subtítulo, unidad, cantidad, precio unitario y subtotal) y el botón **`📥 Sincronizar cobro desde ITS`**, persistiendo relacionalmente en `tedp_estado_pago_detalle` y `tedp_estado_pago` para garantizar cuadratura `Web = PDF = Contabilidad = Dashboard BI`.

---

## 🤝 3. Compromisos y Próximos Pasos (Plan de Acción / TODOs)

| # | Tarea / Entregable | Responsable | Organización | Fecha Límite / Hito | Estado |
| :-: | :--- | :--- | :--- | :--- | :---: |
| 1 | Especificar (`SPEC-046` & `SPEC-038`) e implementar en **`DEV`** la edición libre integral en `ModalITS.vue` + `itsController.js` + `itsPdfService.js` y la sincronización/edición completa de líneas en `ModalCaratulaEDP.vue` (`REQ-1202`). | Sergio Gajardo | LeanGlobal | 27-Nov-2026 (Urgente) | 🔄 En Ejecución |
| 2 | Certificar empíricamente en `DEV` el caso testigo híbrido (`$250.000` fijo + `$200.000` traslado contenedores + `$200.000` camión plano = `$650.000` al `100%`) verificando cuadratura entre ITS Web, ITS PDF, EDP Web, EDP PDF y Contabilidad. | Sergio Gajardo | LeanGlobal | 27-Nov-2026 | ⏳ Pendiente |
| 3 | Contactar y coordinar con **Yiara Mendoza** la revisión y regularización del lote de ~20 ITS pendientes de cierre mensual una vez validada la solución. | Sergio Gajardo / Yiara Mendoza | LeanGlobal / GSP | 27-Nov-2026 | ⏳ Pendiente |
| 4 | Informar avances y presentar validación a **Jorge Ponce** para autorizar paso controlado a Producción (`lg-gsp-prod`). | Sergio Gajardo | LeanGlobal | 27-Nov-2026 | ⏳ Pendiente |

---

## 📅 4. Siguiente Reunión e Hito de Gobernanza

- **Fecha y Hora Propuesta:** Viernes 27 de noviembre de 2026 (bloque tarde, sujeto a término de certificación en `DEV`).
- **Participantes Convocados:** Jorge Ponce (`jponce@arriendosanpablo.cl`), Yiara Mendoza (`controlflota@arriendosanpablo.cl`) y Sergio Gajardo (`sgajardoc@gmail.com`).
- **Foco Principal de la Sesión:** Validación en vivo sobre `DEV` de la edición libre de ITS y su traspaso 1:1 a Carátula/PDF de EDP para autorizar despliegue a Producción y destrabar la facturación del cierre de noviembre.
