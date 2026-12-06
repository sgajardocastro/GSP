# 📝 Minuta de Reunión: Cierre Mensual de Horas Reales RRHH Visadas FES, Formato de Descarga Excel para Revisión Gerencial y Reparación de Anexos de Contrato por Cambio de Obra (Caso Rosen)

- **Fecha y Hora:** Lunes 23 de noviembre de 2026 (`CLT / GMT-03:00`).
- **Proyecto:** Plataforma de Gestión Operativa, Comercial y Financiera — **Grúas San Pablo (GSP)**.
- **Participantes Asistentes:**
  - **Tesalia de Lourdes Malatesta Espinoza** — Gerente de Recursos Humanos, Grúas San Pablo (`tmalatesta@arriendosanpablo.cl` / `tesalia@arriendosanpablo.cl`).
  - **Jorge Ponce** — Gerente General / Operaciones, Grúas San Pablo (`jponce@arriendosanpablo.cl`).
  - **Sergio Gajardo** — Director de Proyecto y Arquitecto Principal, LeanGlobal (`sgajardoc@gmail.com`).
- **Stakeholders / Comité de Escalamiento Mencionados:**
  - **Omar Ghiselini** — Gerencia / Revisión y visación física/impresa de horas de operadores en papel.
  - **Alfonso Porperrello** — Product Manager GSP / Coordinación Operativa.
  - **Yiara Mendoza** — Control de Gestión y Facturación GSP (Firma FES de validación de reports diarios de terreno).
  - **Mandante METTCO ("Medco")** — Caso de facturación parcial y estado de pago resuelto exitosamente el 23-Nov.
  - **Cliente Rosen** — Caso testigo de error en generación de anexo de contrato de trabajo por cambio de obra.
- **Enlaces y Registros Oficiales:**
  - **Evento de Calendario:** [Revisión aspectos HR — Google Calendar](https://calendar.google.com/calendar/event?eid=MmIxaXUwY3UzODI1OTRiZm0yOW4xMjJwaHYgc2dhamFyZG9jQG0)
  - **Transcripción Oficial Google Docs:** [Transcripción Oficial Sesión 23-Nov-2026](https://docs.google.com/document/d/1mXUfNiyzBwXLjwtWYR2M0I7Q8gXI__dJ8XBtAxgxlQU/edit?usp=drive_web&tab=t.8cnluuggzib6)

---

## 🎯 1. Resumen Ejecutivo y Contexto 360°

Sesión ejecutiva y de alineación técnica sostenida entre la Gerencia de Recursos Humanos (**Tesalia Malatesta**), la Gerencia General / Operaciones (**Jorge Ponce**) de Grúas San Pablo y la Dirección de Proyecto de LeanGlobal (**Sergio Gajardo**). El propósito central fue afinar los mecanismos de cierre mensual de nómina correspondientes al período noviembre de 2026, estandarizar las exportaciones de horas hacia el departamento de RRHH y dar solución inmediata a una incidencia bloqueante detectada en el módulo de personal durante la emisión de anexos de contrato por cambio de obra (caso testigo cliente Rosen).

La sesión inició constatando la resolución exitosa y el despliegue en producción de la facturación parcial para el cliente **METTCO** (referido como "Medco" en la transcripción), hito liberado bajo `REQ-1190` / `SPEC-139` en la versión `v2.0.3`, permitiendo cortes por horas efectivas sin arrastrar pisos forzados de 180 horas ni cerrar prematuramente la orden de trabajo. A continuación, el foco se concentró en la necesidad de consolidar el primer cierre mensual de remuneraciones apoyado en la plataforma: Tesalia Malatesta y Jorge Ponce enfatizaron que el insumo base para el cálculo de sueldos e incentivos de operadores y riggers debe alimentarse exclusivamente de las **horas reales visadas con firma electrónica simple (FES) por Yiara Mendoza** en la auditoría diaria de reports, erradicando promedios no verificados o totales globales sin respaldo.

Asimismo, se abordó la exigencia de emitir un reporte de descarga en formato Excel con diseño limpio y simplificado, que sirva como documento de trabajo impreso para la revisión manual que realiza don **Omar Ghiselini**, permitiendo cotejar visualmente las horas normales y reservar espacio para el ajuste a mano alzada de jornadas especiales u horas dobles. Finalmente, Tesalia expuso el fallo crítico producido al intentar emitir desde la consola web un anexo de contrato de trabajo por cambio de obra en la faena Rosen, comprometiendo LeanGlobal una investigación exhaustiva y remediación de fondo para DEV y Producción.

Los 5 ejes estructurales acordados fueron:
1. **Consolidación de Horas Reales Visadas FES por Yiara:** Para el cierre mensual de noviembre, el reporte de RRHH debe considerar únicamente horas validadas formalmente en reports de terreno con firma PIN de Control de Gestión, sin aplicar pisos contractuales ficticios de clientes al pago de los trabajadores.
2. **Estrategia Pragmática para Cierre de Noviembre (Excel de Revisión para Omar Ghiselini):** Priorizar una exportación en Excel estructurada y legible para revisión en papel por parte de la alta gerencia (Omar), posponiendo cualquier automatización compleja de horas dobles en el motor algorítmico para una fase posterior con reglas de negocio estabilizadas.
3. **Formato Paramétrico de Planilla de Horas:** Incorporar en la exportación las columnas operativas canónicas (Fecha, OT, Cliente, Máquina/Patente, Operador/Rigger, Horas Reales Visadas, Valor Hora, Subtotal y Espacio de Observaciones/Ajustes) basado en los formatos históricos de Contabilidad.
4. **Reparación Urgente del Generador de Anexos de Contrato RH (Caso Rosen):** Subsanar el error de backend y compatibilidad de almacenamiento/PDF en la opción de Anexos por Cambio de Obra (`6. RH`), garantizando generación limpia, descarga en PDF y registro en el expediente del trabajador.
5. **Sesión de Seguimiento y Certificación:** Coordinar entrega y revisión interactiva en DEV para la tarde del martes 24 de noviembre de 2026.

---

## 📌 2. Acuerdos, Decisiones de Negocio y Reglas de Arquitectura

### Matriz de Estado de Decisiones

- **✅ Decisiones Acordadas (En Firme):**
  1. **Horas Reales Validadas como Única Fuente de Verdad para Remuneraciones:** Recursos Humanos procesará la nómina de noviembre exclusivamente sobre los reportes diarios que cuenten con visación y firma FES de Yiara Mendoza (`estado_reporte = 'VALIDADO_ANALISTA'`). No se admitirán horas estimadas ni pisos comerciales de 180 hrs que corresponden al cobro al mandante y no a la jornada efectiva laboral ([00:01:50](https://docs.google.com/document/d/1mXUfNiyzBwXLjwtWYR2M0I7Q8gXI__dJ8XBtAxgxlQU/edit?tab=t.8cnluuggzib6#heading=h.3ya9mirgi2rt) y [00:02:56](https://docs.google.com/document/d/1mXUfNiyzBwXLjwtWYR2M0I7Q8gXI__dJ8XBtAxgxlQU/edit?tab=t.8cnluuggzib6#heading=h.3zjditi5rkjr)).
  2. **Adopción de Formato Excel Simple para Revisión Física de Don Omar:** Para el cierre mensual de noviembre se dispondrá una exportación Excel adaptada al formato de revisión en mesa de Omar Ghiselini, permitiéndole verificar horas, subtotales y anotar manualmente eventuales recargos u horas dobles sin bloquear el cierre contable ([00:03:42](https://docs.google.com/document/d/1mXUfNiyzBwXLjwtWYR2M0I7Q8gXI__dJ8XBtAxgxlQU/edit?tab=t.8cnluuggzib6#heading=h.jitf9iqlqefk) y [00:04:48](https://docs.google.com/document/d/1mXUfNiyzBwXLjwtWYR2M0I7Q8gXI__dJ8XBtAxgxlQU/edit?tab=t.8cnluuggzib6#heading=h.sdr6yvgtxyar)).
  3. **Postergación de Lógica Automática de Horas Dobles:** Se descarta intervenir de emergencia el motor de remuneraciones con multiplicadores de horas dobles antes de fin de mes; se mantendrá la captura de horas reales y el ajuste manual temporal en planilla, modelando la automatización con calma para diciembre ([00:06:19](https://docs.google.com/document/d/1mXUfNiyzBwXLjwtWYR2M0I7Q8gXI__dJ8XBtAxgxlQU/edit?tab=t.8cnluuggzib6#heading=h.9mcma5m8t4f9) y [00:08:29](https://docs.google.com/document/d/1mXUfNiyzBwXLjwtWYR2M0I7Q8gXI__dJ8XBtAxgxlQU/edit?tab=t.8cnluuggzib6#heading=h.5xja2bfw9a7k)).
  4. **Corrección Estructural Urgente de Anexos RH (Caso Rosen):** Resolver de forma prioritaria el fallo en el endpoint y controlador de generación de anexos de contrato de trabajo (`generarAnexoContratoRH`), asegurando la correcta resolución de plantillas, reemplazo de variables legales y almacenamiento seguro del PDF en el expediente documental ([00:10:31](https://docs.google.com/document/d/1mXUfNiyzBwXLjwtWYR2M0I7Q8gXI__dJ8XBtAxgxlQU/edit?tab=t.8cnluuggzib6#heading=h.qrbytlw14vwp) y [00:14:05](https://docs.google.com/document/d/1mXUfNiyzBwXLjwtWYR2M0I7Q8gXI__dJ8XBtAxgxlQU/edit?tab=t.8cnluuggzib6#heading=h.df3qq8rnmyy0)).
  5. **Envío de Planilla de Referencia por Tesalia:** Tesalia remitirá por correo/WhatsApp el archivo Excel exacto que Omar utiliza habitualmente para auditar el cierre con el fin de homologar encabezados y fórmulas ([00:14:54](https://docs.google.com/document/d/1mXUfNiyzBwXLjwtWYR2M0I7Q8gXI__dJ8XBtAxgxlQU/edit?tab=t.8cnluuggzib6#heading=h.74krcniwg9j0)).
- **⏳ Decisiones Sujetas a Validación / Escalamiento:**
  1. **Reglamentación de Horas Dobles en Motor Backend:** Definir conjuntamente entre RRHH (Tesalia) y Gerencia de Operaciones (Jorge Ponce) la matriz estricta de cuándo aplica hora doble (faenas nocturnas específicas, domingos/festivos o turnos mineros) para su parametrización definitiva en el sistema durante diciembre.

---

### 2.1. Estados de Pago Parciales y Facturación METTCO (Corte Exitoso v2.0.3)
- **Fuentes:**
  - [[00:00:03] Apertura y confirmación de estados de pago parciales](https://docs.google.com/document/d/1mXUfNiyzBwXLjwtWYR2M0I7Q8gXI__dJ8XBtAxgxlQU/edit?tab=t.8cnluuggzib6#heading=h.weudubkbylnu)
  - [[00:01:05] Cierre operativo caso METTCO y cuadratura sin cierre de OT](https://docs.google.com/document/d/1mXUfNiyzBwXLjwtWYR2M0I7Q8gXI__dJ8XBtAxgxlQU/edit?tab=t.8cnluuggzib6#heading=h.k2j831r7pcfl)
- **Decisión / Regla de Negocio:** Se ratifica el correcto funcionamiento del nuevo mecanismo de corte parcial de Estado de Pago (`REQ-1190` / `SPEC-139`), aplicado sobre el caso testigo **METTCO** (`id_proyecto = 36`). El sistema permitió facturar las 118 horas efectivas del período sin arrastrar forzosamente el piso contractual mensual de 180 horas y sin provocar el cierre prematuro de la OT en el ERP contable, garantizando la trazabilidad de los días ya liquidados y liberando el resto de las jornadas para cobros futuros.
- **Impacto en Plataforma / Arquitectura (Spec-Driven):** Arquitectura validada en `sch_leangsp` con persistencia de `dias_liquidados` en `tedp_estado_pago` y candado `HTTP 409 Conflict` contra edición retroactiva de jornadas ya facturadas.

### 2.2. Cierre Mensual RRHH: Horas Reales Visadas FES por Yiara Mendoza
- **Fuentes:**
  - [[00:01:50] Base de cálculo de nómina y descarte de pisos comerciales](https://docs.google.com/document/d/1mXUfNiyzBwXLjwtWYR2M0I7Q8gXI__dJ8XBtAxgxlQU/edit?tab=t.8cnluuggzib6#heading=h.3ya9mirgi2rt)
  - [[00:02:56] Obligatoriedad de visación FES en cada reporte diario](https://docs.google.com/document/d/1mXUfNiyzBwXLjwtWYR2M0I7Q8gXI__dJ8XBtAxgxlQU/edit?tab=t.8cnluuggzib6#heading=h.3zjditi5rkjr)
- **Decisión / Regla de Negocio:** Recursos Humanos requiere una separación tajante entre la lógica de cobro al cliente (que puede considerar tarifas fijas mensuales o pisos mínimos de faena) y la lógica de pago de incentivos al personal operativo. El insumo de remuneraciones debe basarse única y exclusivamente en las **horas reales de operación de grúa ejecutadas por el operador**, debidamente auditadas y respaldadas con la **firma electrónica simple (PIN FES) de Yiara Mendoza** en su rol de Control de Gestión.
- **Impacto en Plataforma / Arquitectura (Spec-Driven):**
  - La consulta SQL de extracción de horas de personal para la sábana de remuneraciones debe aplicar el filtro estricto `ra.estado_reporte = 'VALIDADO_ANALISTA'` (o verificar existencia de firma en `ra.ajustes_analista->>'firma_analista'`).
  - Las horas imputables corresponden al campo `COALESCE((ra.ajustes_analista->'valores_ajustados'->>'horas_operadas')::numeric, ra.horas_operador, ra.horas_efectivas, 0)`, descartando cualquier piso mínimo comercial diario o mensual.

### 2.3. Formato de Descarga Excel para Revisión Gerencial (Don Omar Ghiselini)
- **Fuentes:**
  - [[00:03:42] Necesidad de soporte impreso para revisión de don Omar](https://docs.google.com/document/d/1mXUfNiyzBwXLjwtWYR2M0I7Q8gXI__dJ8XBtAxgxlQU/edit?tab=t.8cnluuggzib6#heading=h.jitf9iqlqefk)
  - [[00:04:48] Columnas requeridas y espacio para ajustes manuales](https://docs.google.com/document/d/1mXUfNiyzBwXLjwtWYR2M0I7Q8gXI__dJ8XBtAxgxlQU/edit?tab=t.8cnluuggzib6#heading=h.sdr6yvgtxyar)
  - [[00:05:39] Espacio y margen para anotación de horas dobles](https://docs.google.com/document/d/1mXUfNiyzBwXLjwtWYR2M0I7Q8gXI__dJ8XBtAxgxlQU/edit?tab=t.8cnluuggzib6#heading=h.t0s4ytmmy21d)
- **Decisión / Regla de Negocio:** Don Omar Ghiselini efectúa tradicionalmente la revisión de remuneraciones de manera física sobre hojas impresas, revisando línea por línea cada operador, servicio y horas devengadas. La plataforma debe proveer una exportación en Excel con formato limpio, tipografía legible y estructura de celdas apta para impresión en hoja carta/oficio. Se acuerda incluir una columna o margen reservado de observaciones para que don Omar pueda cotejar y estampar a mano alzada las anotaciones de horas dobles o bonos excepcionales.
- **Impacto en Plataforma / Arquitectura (Spec-Driven):**
  - Incorporar en el backend un endpoint parametrizado `GET /api/rrhh/liquidacion-horas/excel` que genere un archivo `.xlsx` (mediante biblioteca `xlsx` o `exceljs`), con estilos limpios: encabezados en color institucional, bordes de celda delgados, formatos numéricos de moneda y fecha sin decimales espurios, y fila de totales al pie de cada trabajador.
  - La estructura debe respetar los campos clave de la planilla histórica `Contabilidad/reportes contabilidad/Horas Operadores.xlsx`:
    `[Orden, Fecha, Vehículo, Patente, Operador, Report N°, Horas Reales Visadas, Valor Hora, Total a Pagar, Observaciones / Ajuste Manual]`.

### 2.4. Estrategia Pragmática de Datos: Cierre Simple en Noviembre y Automatización en Diciembre
- **Fuentes:**
  - [[00:06:19] Enfoque pragmático para el cierre de fin de mes](https://docs.google.com/document/d/1mXUfNiyzBwXLjwtWYR2M0I7Q8gXI__dJ8XBtAxgxlQU/edit?tab=t.8cnluuggzib6#heading=h.9mcma5m8t4f9)
  - [[00:08:29] Postergación de cálculo complejo de horas dobles en el backend](https://docs.google.com/document/d/1mXUfNiyzBwXLjwtWYR2M0I7Q8gXI__dJ8XBtAxgxlQU/edit?tab=t.8cnluuggzib6#heading=h.5xja2bfw9a7k)
- **Decisión / Regla de Negocio:** Modificar el motor interno de cálculo a días del cierre mensual para intentar inferir automáticamente qué horas corresponden a jornada ordinaria y cuáles a horas dobles (festivos/domingos) conlleva un alto riesgo de desestabilización operativa. Se acuerda unánimemente adoptar una postura pragmática: el sistema entregará la sábana consolidada con las horas reales verificadas por Yiara, y RRHH aplicará sobre la planilla el factor o ajuste de horas dobles para la nómina de noviembre. Durante las primeras semanas de diciembre, se definirá formalmente la especificación para automatizar dicho recargo en el sistema.
- **Impacto en Plataforma / Arquitectura (Spec-Driven):** Se congela el alcance del motor de liquidación en el cálculo base de horas validadas $\times$ tarifa contractual de operador, documentando en el backlog el requerimiento evolutivo `REQ-1194`.

### 2.5. Reparación Urgente: Generador de Anexos de Contrato por Cambio de Obra (Caso Rosen)
- **Fuentes:**
  - [[00:10:31] Detección de error al emitir anexo en caso Rosen](https://docs.google.com/document/d/1mXUfNiyzBwXLjwtWYR2M0I7Q8gXI__dJ8XBtAxgxlQU/edit?tab=t.8cnluuggzib6#heading=h.qrbytlw14vwp)
  - [[00:11:23] Módulo 6. RH y generación documental de personal](https://docs.google.com/document/d/1mXUfNiyzBwXLjwtWYR2M0I7Q8gXI__dJ8XBtAxgxlQU/edit?tab=t.8cnluuggzib6#heading=h.2fena9ersj0l)
  - [[00:12:43] Falla en la persistencia o descarga del archivo PDF](https://docs.google.com/document/d/1mXUfNiyzBwXLjwtWYR2M0I7Q8gXI__dJ8XBtAxgxlQU/edit?tab=t.8cnluuggzib6#heading=h.j1oaa5o1g06f)
  - [[00:14:05] Compromiso de resolución estructural inmediata](https://docs.google.com/document/d/1mXUfNiyzBwXLjwtWYR2M0I7Q8gXI__dJ8XBtAxgxlQU/edit?tab=t.8cnluuggzib6#heading=h.df3qq8rnmyy0)
- **Decisión / Regla de Negocio:** Tesalia Malatesta reportó que al intentar generar un anexo de contrato de trabajo por cambio de obra desde el módulo de Personal / RRHH para un operador asignado a la faena del cliente Rosen, el sistema arrojó error interno e impidió la descarga del documento. Esta funcionalidad es legalmente obligatoria para dar cumplimiento a los requerimientos de acreditación en faena y fiscalizaciones de la Dirección del Trabajo (DT).
- **Impacto en Plataforma / Arquitectura (Spec-Driven):**
  - Auditoría forense exhaustiva sobre `estadoPagoController.js:generarAnexoContratoRH` y las tablas de almacenamiento de documentos `tsec_certificados_persona` y `tfmg_file`.
  - Revisión del esquema de base de datos (`sch_leangsp`): verificación de longitudes de campo `VARCHAR`, posibles desbordamientos de columnas al concatenar nombres de obra o cliente extensos, secuencias de claves primarias desfasadas y compatibilidad con el conversor PDF (`wkhtmltopdf` / Puppeteer).
  - Integración estricta con el subsistema `LG-Storage` (`/u05/LeanDocs/GSP/Personas/` o `/Personal/`), registrando el archivo generado en `tfmg_file` con `id_doc` formal e indexándolo en la ficha del trabajador. Se formaliza bajo `REQ-1193`.

### 2.6. Compromiso de Seguimiento y Reenvío de Planilla Modelo
- **Fuentes:**
  - [[00:14:54] Coordinación de envío de archivo por Tesalia](https://docs.google.com/document/d/1mXUfNiyzBwXLjwtWYR2M0I7Q8gXI__dJ8XBtAxgxlQU/edit?tab=t.8cnluuggzib6#heading=h.74krcniwg9j0)
  - [[00:15:40] Cierre de sesión y cita para martes por la tarde](https://docs.google.com/document/d/1mXUfNiyzBwXLjwtWYR2M0I7Q8gXI__dJ8XBtAxgxlQU/edit?tab=t.8cnluuggzib6#heading=h.w6k10c8woy0j)
- **Decisión / Regla de Negocio:** Tesalia se comprometió a compartir a la brevedad el formato exacto de la planilla Excel de operadores que utiliza don Omar para asegurar la coincidencia visual de columnas. LeanGlobal se comprometió a desplegar la corrección del anexo de contrato en DEV y presentar el avance de la descarga de horas durante la tarde del martes 24 de noviembre.
- **Impacto en Plataforma / Arquitectura (Spec-Driven):** Hito de certificación en DEV agendado para el 24-Nov-2026 a las 17:00 hrs.

---

## 🤝 3. Compromisos y Próximos Pasos (Plan de Acción / TODOs)

| # | Tarea / Entregable | Responsable | Organización | Fecha Límite / Hito | Estado |
| :---: | :--- | :--- | :---: | :---: | :---: |
| 1 | **Enviar planilla Excel de referencia de revisión de Omar Ghiselini** para homologar columnas y estructura de salida de horas de operadores. | Tesalia Malatesta | Grúas San Pablo | 24-Nov-2026 (Mañana) | En curso |
| 2 | **Auditoría forense y reparación estructural de Generador de Anexos RH (`REQ-1193`)** en backend (`estadoPagoController.js`), esquema BD (`tfmg_file`, `tsec_certificados_persona`) y renderizado PDF probando caso Rosen. | Sergio Gajardo / Célula Backend | LeanGlobal | 24-Nov-2026 (15:00 hrs) | En curso |
| 3 | **Diseño y desarrollo de endpoint de exportación Excel de Horas Reales Visadas (`REQ-1194`)** con filtro de validación FES por Yiara, formato limpio para impresión y espacio de notas manuales. | Sergio Gajardo / Célula Fullstack | LeanGlobal | 24-Nov-2026 (16:30 hrs) | Pendiente |
| 4 | **Sesión de demostración y certificación interactiva en ambiente DEV** con Tesalia Malatesta y Jorge Ponce para validar Anexo Rosen y exportación de horas. | Tesalia Malatesta / Jorge Ponce / Sergio Gajardo | GSP / LeanGlobal | 24-Nov-2026 (17:00 hrs) | Convocada |
| 5 | **Levantamiento de especificación formal para horas dobles y recargos nocturnos/festivos** para automatización en motor backend durante diciembre de 2026. | Tesalia Malatesta / Jorge Ponce / Sergio Gajardo | GSP / LeanGlobal | 05-Dic-2026 | Planificado |

---

## 📅 4. Siguiente Reunión e Hito de Gobernanza

- **Fecha y Hora Propuesta:** Martes 24 de noviembre de 2026, 17:00 hrs (`CLT / GMT-03:00`).
- **Participantes Convocados:** Tesalia Malatesta, Jorge Ponce y Sergio Gajardo (con invitación abierta a Alfonso Porperrello y Yiara Mendoza).
- **Foco Principal de la Sesión:** Validación en vivo en el entorno de desarrollo (`https://servidor.leanglobal.cl/lg-gsp-dev/`) de la emisión y descarga del Anexo de Contrato por Cambio de Obra para el caso testigo de faena Rosen, y revisión de la maqueta de exportación Excel de horas de personal validadas con firma FES para el cierre de noviembre.
