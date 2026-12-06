# 📝 Minuta de Reunión: Revisión de KPIs, Rediseño App Móvil, Folios Físicos, CRM, Visitas Manuales y Cierre de Procesos

**Fecha:** 03 de Diciembre de 2026  
**Hora:** Por confirmar en registro (CLT / GMT-03:00)  
**Proyecto:** Plataforma de Gestión Operativa, Comercial y Financiera — Grúas San Pablo (GSP)  
**Participantes Asistentes:**  
*   **Jorge Ponce** (Gerente General / Operaciones — Grúas San Pablo — `jponce@arriendosanpablo.cl`)  
*   **Sergio Gajardo** (Director de Proyecto / Arquitecto Senior — LeanGlobal — `sgajardoc@gmail.com`)  

**Stakeholders / Equipo Mencionado en la Sesión:**  
*   **Tesalia Malatesta** (Gerente de RRHH — Grúas San Pablo)  
*   **Maritza** (Contabilidad / Control de Gestión — Grúas San Pablo)  
*   **Alfonso Porperrello** (Product Manager / Operaciones — Grúas San Pablo)  
*   **Yiara Mendoza** (Analista PMO / Control de Gestión — Grúas San Pablo)  
*   **Jonathan** (Operaciones — Grúas San Pablo)  
*   **Dominic** (Control de Flota — Grúas San Pablo)  
*   **Claudio** (Operador — Grúas San Pablo)  
*   **Omar / Leonel / Cristian** (Coordinación operativa en terreno y taller)  

**Enlaces y Registros Oficiales:**  
*   📅 [Evento Google Calendar](https://calendar.google.com/calendar/event?eid=MjZucGljY2piNWpzNHAxZDJhYWdqaDk4NTkgc2dhamFyZG9jQG0)  
*   📄 [Transcripción Oficial de Google Docs](https://docs.google.com/document/d/1c-qJ-t9ZpauOQDa8pcEp3yLdarzhfi0WryeFrPlDGlo/edit?usp=drive_web&tab=t.yn03nhe6gyz7)  

---

## 🎯 1. Resumen Ejecutivo y Contexto 360°

Sesión de seguimiento y alineación operativa-técnica entre la Gerencia General de Grúas San Pablo (**Jorge Ponce**) y la Dirección de Proyecto de LeanGlobal (**Sergio Gajardo**). Durante la reunión se revisaron hallazgos críticos detectados en la operación diaria tras los últimos despliegues y se acordaron ajustes estructurales en cinco grandes frentes:

1. **Indicadores Clave de Rendimiento (KPIs) y Filtros Temporales:** Corrección del panel de indicadores para que los filtros de fecha acoten efectivamente los resultados al período consultado y no desplieguen acumulados históricos.
2. **Suspensión Temporal y Rediseño No Lineal de la App Móvil (PWA):** Pausa temporal del uso de la aplicación en terreno por parte de operadores debido a la fricción del flujo lineal obligatorio, acordando un rediseño con botones independientes junto a Alfonso.
3. **Trazabilidad de Reportes Físicos, Folios y Horómetros:** Incorporación de un campo editable de 7 caracteres para el folio del papel físico y estandarización semántica de mediciones (separando chasis y superestructura).
4. **Integridad Comercial, Kanban, Bitácora Interna y Visitas a Terreno:** Corrección de discrepancias de fechas en tarjetas Kanban, desacoplamiento entre observaciones públicas de cotización y comentarios/bitácora interna, traspaso de la matriz de maniobras hacia Comercial y OT, y digitalización de visitas manuales desde Control de Flota.
5. **Gobernanza de Cierre de Procesos y Visibilidad Comercial:** Restricción del cierre y archivo de procesos terminados en Biblioteca exclusivamente para el rol de Yiara Mendoza tras validar 4 hitos documentales, junto con una nueva vista simplificada de seguimiento para el equipo comercial.

---

## 📌 2. Acuerdos, Decisiones de Negocio y Reglas de Arquitectura

### Matriz de Estado de Decisiones

| N° | Categoría | Decisión / Acuerdo | Responsable | Estado |
| :---: | :--- | :--- | :---: | :---: |
| 1 | **KPIs / Indicadores** | Corregir filtro de fechas en panel KPI para restringir datos al rango seleccionado (sin acumulados históricos). | Sergio Gajardo | ✅ **Acordada** |
| 2 | **App Móvil (PWA)** | Suspender temporalmente el uso actual por operadores y rediseñar interfaz con flujo independiente (no lineal) junto a Alfonso. | Sergio Gajardo / Alfonso | ✅ **Acordada** |
| 3 | **Reportes / Trazabilidad** | Incorporar atributo editable de 7 caracteres para registrar el folio del reporte físico en papel. | Sergio Gajardo | ✅ **Acordada** |
| 4 | **Reportes / Metrología** | Renombrar campos actuales a horómetro/odómetro de chasis y agregar campo específico para horómetro de superestructura. | Sergio Gajardo | ✅ **Acordada** |
| 5 | **Kanban / Fechas** | Auditar y corregir error de mapeo entre fecha de preventa/cotización y fecha visible en tarjetas del tablero Kanban. | Sergio Gajardo | ✅ **Acordada** |
| 6 | **CRM / Bitácora** | Desacoplar observaciones de cotización (cliente) de comentarios internos de vendedores, creando además una bitácora general heredable. | Sergio Gajardo | ✅ **Acordada** |
| 7 | **Visitas ➔ CRM ➔ OT** | Integrar el resumen de la matriz de datos de aparejo/maniobras y requerimientos de visita en la vista comercial y en la OT. | Sergio Gajardo / Alfonso | ✅ **Acordada** |
| 8 | **Control de Flota** | Habilitar PDF descargable para visitas manuales y carga digital de documento escaneado + 3 fotografías en Control de Flota (Dominic). | Sergio Gajardo | ✅ **Acordada** |
| 9 | **Cierre / Biblioteca / RBAC** | Delegar exclusivamente en Yiara Mendoza el cierre y envío a Biblioteca previa verificación de Reportes, EDP, ITS y Factura. | Sergio Gajardo / Yiara | ✅ **Acordada** |
| 10 | **Módulo Comercial** | Crear vista simplificada para seguimiento comercial del estado de procesos; definir planificación detallada de cierres en próximas sesiones. | Sergio Gajardo / Equipo | ⏳ **Por Planificar / Diseñar** |

---

### Desglose Temático y Reglas de Arquitectura (Spec-Driven)

#### 2.1. Revisión de Horas y Filtros en Panel de KPIs
* **Marca de tiempo:** [`[00:00:23]`](https://docs.google.com/document/d/1c-qJ-t9ZpauOQDa8pcEp3yLdarzhfi0WryeFrPlDGlo/edit?tab=t.yn03nhe6gyz7#heading=h.oz2rmb7zcov6) – [`[00:03:39]`](https://docs.google.com/document/d/1c-qJ-t9ZpauOQDa8pcEp3yLdarzhfi0WryeFrPlDGlo/edit?tab=t.yn03nhe6gyz7#heading=h.9mbtujww31ka)
* **Regla de Negocio:** Tesalia descargó el archivo Excel de horas y lo entregó impreso a Marita para validación. Al revisar los KPIs filtrando por fecha (ej. desde el 1 de diciembre en adelante), la vista actual arroja acumulados históricos en vez de acotar los cálculos al rango seleccionado.
* **Impacto en Plataforma / Arquitectura:** Ajustar las consultas SQL y parámetros de filtrado temporal en el backend/frontend del módulo de indicadores para respetar estrictamente `fecha_desde` y `fecha_hasta`.

#### 2.2. Suspensión Temporal y Rediseño No Lineal de la App Móvil (PWA)
* **Marca de tiempo:** [`[00:05:13]`](https://docs.google.com/document/d/1c-qJ-t9ZpauOQDa8pcEp3yLdarzhfi0WryeFrPlDGlo/edit?tab=t.yn03nhe6gyz7#heading=h.gnq7pi8llmbi) – [`[00:06:12]`](https://docs.google.com/document/d/1c-qJ-t9ZpauOQDa8pcEp3yLdarzhfi0WryeFrPlDGlo/edit?tab=t.yn03nhe6gyz7#heading=h.3s2in7dm6nd4)
* **Regla de Negocio:** Se suspende temporalmente el uso de la PWA actual por parte de los operadores (caso reportado con Claudio), ya que el flujo lineal estricto (`Salida ➔ Llegada ➔ Término ➔ Retorno`) genera fricción y pérdida de tiempo en faena.
* **Impacto en Plataforma / Arquitectura:** Rediseñar junto con Alfonso la interfaz de la PWA (`ejecucion/pwa/`) para que los hitos/botones de salida, llegada, término y retorno operen de forma independiente y no secuencial, antes de retomar su despliegue gradual por operador.

#### 2.3. Trazabilidad de Folios Físicos (7 Caracteres) en Reportes
* **Marca de tiempo:** [`[00:13:15]`](https://docs.google.com/document/d/1c-qJ-t9ZpauOQDa8pcEp3yLdarzhfi0WryeFrPlDGlo/edit?tab=t.yn03nhe6gyz7#heading=h.msgpd05xrast) – [`[00:15:40]`](https://docs.google.com/document/d/1c-qJ-t9ZpauOQDa8pcEp3yLdarzhfi0WryeFrPlDGlo/edit?tab=t.yn03nhe6gyz7#heading=h.6ejpq6xky7nq)
* **Regla de Negocio:** Dado que los reportes físicos en papel tienen un folio impreso que no coincide con el correlativo interno autogenerado por el sistema, se requiere un campo editable de **7 caracteres** para digitar el folio físico del documento y mantener trazabilidad para RRHH y control interno.
* **Impacto en Plataforma / Arquitectura:** Actualizar la Spec Maestra del Dominio 3 ([88_jornada_canonica_report_diario_spec.md](file:///d:/SGajardo/Google%20Drive/Antigravity/Gr%C3%BAas%20San%20Pablo/Propuesta%20Gesti%C3%B3n%20Operaci%C3%B3n%20Gr%C3%BAas/.agents/specs/88_jornada_canonica_report_diario_spec.md)) incorporando la columna relacional `folio_fisico VARCHAR(7)` en los 5 eslabones E2E (UI, API, BD, Consola Web y salidas PDF/Excel).

#### 2.4. Estandarización de Horómetros y Odómetros (Chasis vs. Superestructura)
* **Marca de tiempo:** [`[00:18:09]`](https://docs.google.com/document/d/1c-qJ-t9ZpauOQDa8pcEp3yLdarzhfi0WryeFrPlDGlo/edit?tab=t.yn03nhe6gyz7#heading=h.vc6jdjr2ipl8) – [`[00:20:15]`](https://docs.google.com/document/d/1c-qJ-t9ZpauOQDa8pcEp3yLdarzhfi0WryeFrPlDGlo/edit?tab=t.yn03nhe6gyz7#heading=h.vkfw4ybyuruq)
* **Regla de Negocio:** Ante la suspensión temporal de la PWA y la digitación desde reportes físicos, la nomenclatura actual induce a errores al mezclar mediciones del camión/chasis con las de la grúa/superestructura. Se estandariza explícitamente: **Horómetro de Chasis**, **Odómetro de Chasis** y **Horómetro de Superestructura** (campo independiente).
* **Impacto en Plataforma / Arquitectura:** Actualizar etiquetas en UI, formularios de ingreso PMO/Admin, payload y documentos en [88_jornada_canonica_report_diario_spec.md](file:///d:/SGajardo/Google%20Drive/Antigravity/Gr%C3%BAas%20San%20Pablo/Propuesta%20Gesti%C3%B3n%20Operaci%C3%B3n%20Gr%C3%BAas/.agents/specs/88_jornada_canonica_report_diario_spec.md).

#### 2.5. Discrepancias de Fechas en Tarjetas del Tablero Kanban
* **Marca de tiempo:** [`[00:21:13]`](https://docs.google.com/document/d/1c-qJ-t9ZpauOQDa8pcEp3yLdarzhfi0WryeFrPlDGlo/edit?tab=t.yn03nhe6gyz7#heading=h.5k1ckhmz4e4b) – [`[00:23:36]`](https://docs.google.com/document/d/1c-qJ-t9ZpauOQDa8pcEp3yLdarzhfi0WryeFrPlDGlo/edit?tab=t.yn03nhe6gyz7#heading=h.sa4wtwd3a1z0)
* **Regla de Negocio:** La fecha de ejecución visible en las tarjetas del tablero Kanban no coincide con la fecha registrada en preventa comercial y cotización, generando confusión en la planificación de servicios.
* **Impacto en Plataforma / Arquitectura:** Auditar el mapeo de fechas entre CRM ([16_crm_gestor_oportunidades_y_pipeline_spec.md](file:///d:/SGajardo/Google%20Drive/Antigravity/Gr%C3%BAas%20San%20Pablo/Propuesta%20Gesti%C3%B3n%20Operaci%C3%B3n%20Gr%C3%BAas/.agents/specs/16_crm_gestor_oportunidades_y_pipeline_spec.md)) y la vista Kanban/OT ([22_asignacion_recursos_db_spec.md](file:///d:/SGajardo/Google%20Drive/Antigravity/Gr%C3%BAas%20San%20Pablo/Propuesta%20Gesti%C3%B3n%20Operaci%C3%B3n%20Gr%C3%BAas/.agents/specs/22_asignacion_recursos_db_spec.md)) eliminando desfases o fuentes de datos divergentes.

#### 2.6. Separación de Comentarios Internos y Bitácora General Heredable en CRM
* **Marca de tiempo:** [`[00:25:28]`](https://docs.google.com/document/d/1c-qJ-t9ZpauOQDa8pcEp3yLdarzhfi0WryeFrPlDGlo/edit?tab=t.yn03nhe6gyz7#heading=h.ju9lxxkhwzj7) – [`[00:29:02]`](https://docs.google.com/document/d/1c-qJ-t9ZpauOQDa8pcEp3yLdarzhfi0WryeFrPlDGlo/edit?tab=t.yn03nhe6gyz7#heading=h.4wjxvd6fr7jq)
* **Regla de Negocio:** Actualmente las observaciones comerciales y el comentario interno funcionan como espejo, exponiendo notas internas en la cotización enviada al cliente. Deben desacoplarse completamente:
  1. **Observaciones de Cotización:** Texto público visible para el cliente.
  2. **Comentario Interno Comercial:** Exclusivo para vendedores, nunca impreso en cotizaciones al mandante.
  3. **Bitácora General Heredable:** Registro de seguimiento transversal donde roles operativos/PMO (ej. Jonathan, Yiara) puedan dejar anotaciones trazables a lo largo de todo el ciclo de vida del negocio/OT.
* **Impacto en Plataforma / Arquitectura:** Modelado relacional y separación de campos en [16_crm_gestor_oportunidades_y_pipeline_spec.md](file:///d:/SGajardo/Google%20Drive/Antigravity/Gr%C3%BAas%20San%20Pablo/Propuesta%20Gesti%C3%B3n%20Operaci%C3%B3n%20Gr%C3%BAas/.agents/specs/16_crm_gestor_oportunidades_y_pipeline_spec.md) y herencia hacia la vista operativa de OT.

#### 2.7. Integración de Matriz de Maniobras y Aparejos (Visita Técnica ➔ Comercial ➔ OT)
* **Marca de tiempo:** [`[00:30:17]`](https://docs.google.com/document/d/1c-qJ-t9ZpauOQDa8pcEp3yLdarzhfi0WryeFrPlDGlo/edit?tab=t.yn03nhe6gyz7#heading=h.8l3pmicfkxt9) – [`[00:35:11]`](https://docs.google.com/document/d/1c-qJ-t9ZpauOQDa8pcEp3yLdarzhfi0WryeFrPlDGlo/edit?tab=t.yn03nhe6gyz7#heading=h.5mz2wxs5h7nq)
* **Regla de Negocio:** La matriz de aparejos, maniobras y requerimientos levantada en la visita a terreno debe trasladarse y mostrarse de forma visible tanto en el módulo comercial como al generar la Orden de Trabajo (OT) para el equipo operativo.
* **Impacto en Plataforma / Arquitectura:** Asegurar el flujo de lectura/herencia del resumen de maniobras desde la visita técnica hacia Comercial y el detalle de la OT.

#### 2.8. Gestión y Carga Digital de Visitas Técnicas Manuales (Control de Flota)
* **Marca de tiempo:** [`[00:36:24]`](https://docs.google.com/document/d/1c-qJ-t9ZpauOQDa8pcEp3yLdarzhfi0WryeFrPlDGlo/edit?tab=t.yn03nhe6gyz7#heading=h.15wyl9wixnfp) – [`[00:38:45]`](https://docs.google.com/document/d/1c-qJ-t9ZpauOQDa8pcEp3yLdarzhfi0WryeFrPlDGlo/edit?tab=t.yn03nhe6gyz7#heading=h.odi36xclyyci)
* **Regla de Negocio:** Mientras el personal no cuente con app móvil operativa para visitas a terreno, estas se levantan en papel. Para evitar que queden dispersas en correos electrónicos, se habilitará:
  * Un **formato PDF descargable** de visita técnica manual.
  * Un **espacio en Control de Flota** para que Dominic adjunte el PDF escaneado junto con **3 fotografías** de respaldo.
* **Impacto en Plataforma / Arquitectura:** Integrar carga bajo estándar `LG-Storage` (`id_doc` en `tfmg_file`, cero Base64 en BD) vinculada a la visita/oportunidad en Control de Flota.

#### 2.9. Cierre de Procesos Terminados (Biblioteca), RBAC y Vista Comercial Simplificada
* **Marca de tiempo:** [`[00:39:48]`](https://docs.google.com/document/d/1c-qJ-t9ZpauOQDa8pcEp3yLdarzhfi0WryeFrPlDGlo/edit?tab=t.yn03nhe6gyz7#heading=h.aaiil38q8yqj) – [`[00:40:59]`](https://docs.google.com/document/d/1c-qJ-t9ZpauOQDa8pcEp3yLdarzhfi0WryeFrPlDGlo/edit?tab=t.yn03nhe6gyz7#heading=h.4ctvopjpuhwo)
* **Regla de Negocio:**
  * El envío de procesos finalizados a la **Biblioteca** debe quedar restringido inicialmente a perfiles autorizados (específicamente **Yiara Mendoza**), evitando cierres prematuros sin validación.
  * Para ejecutar el cierre seguro se deben verificar **4 pilares**: **1) Reportes correctos**, **2) Estado de Pago (EDP)**, **3) Informe de Término de Servicio (ITS)** y **4) Factura**.
  * Adicionalmente, se habilitará una **vista simplificada para el equipo comercial** que muestre el estado actual y avance general de sus procesos.
* **Impacto en Plataforma / Arquitectura:** Control de acceso RBAC en transición a Biblioteca/Cierre y diseño de vista de solo lectura/seguimiento para rol Comercial.

*(Nota operativa fuera de alcance de software [`[00:08:21]`–`[00:10:46]`]: Coordinación interna de Jorge Ponce con Omar y Leonel para retiro de equipo en terreno en Temuco por falla de turbo, envío con camioneta escolta, personal de taller y limpieza posterior).*

---

## 🤝 3. Compromisos y Próximos Pasos (Plan de Acción / TODOs)

| # | Tarea / Entregable | Responsable | Organización | Fecha Límite / Hito | Estado |
| :---: | :--- | :--- | :---: | :---: | :---: |
| 1 | Corregir filtro de fechas en panel de indicadores (KPI) para respetar el rango seleccionado. | Sergio Gajardo | LeanGlobal | Próximo ciclo DEV | 🔄 **Pendiente** |
| 2 | Rediseñar con Alfonso el flujo de la PWA para independizar botones de llegada, salida, término y retorno (no lineal). | Sergio Gajardo / Alfonso | LeanGlobal / GSP | Por coordinar | 🔄 **Pendiente** |
| 3 | Incorporar campo editable de 7 caracteres para registrar el folio del reporte físico. | Sergio Gajardo | LeanGlobal | Próximo ciclo DEV | 🔄 **Pendiente** |
| 4 | Renombrar campos actuales a horómetro/odómetro de chasis y agregar campo de horómetro de superestructura. | Sergio Gajardo | LeanGlobal | Próximo ciclo DEV | 🔄 **Pendiente** |
| 5 | Investigar y corregir mapeo de fechas en tarjetas del tablero Kanban vs. preventa/cotización. | Sergio Gajardo | LeanGlobal | Próximo ciclo DEV | 🔄 **Pendiente** |
| 6 | Desacoplar comentarios internos de vendedores de la descripción pública de cotización e implementar bitácora heredable. | Sergio Gajardo | LeanGlobal | Próximo ciclo DEV | 🔄 **Pendiente** |
| 7 | Asegurar visibilidad del resumen de matriz de maniobras/aparejos de visita técnica en módulo comercial y OT. | Sergio Gajardo / Alfonso | LeanGlobal / GSP | Próximo ciclo DEV | 🔄 **Pendiente** |
| 8 | Habilitar PDF descargable para visitas manuales y carga de escaneo + 3 fotos en Control de Flota (Dominic). | Sergio Gajardo | LeanGlobal | Próximo ciclo DEV | 🔄 **Pendiente** |
| 9 | Implementar archivo de procesos terminados en Biblioteca restringido a Yiara (previa revisión de reportes, EDP, ITS y factura). | Sergio Gajardo | LeanGlobal | Próximo ciclo DEV | 🔄 **Pendiente** |
| 10 | Desarrollar vista simplificada de seguimiento de estado de procesos para el equipo comercial. | Sergio Gajardo | LeanGlobal | Próximo ciclo DEV | 🔄 **Pendiente** |
| 11 | Integrar los elementos de cierre de servicios y gestión de internos en una planificación detallada. | Sergio Gajardo | LeanGlobal | 04/12/2026 | 🔄 **Pendiente** |
| 12 | Organizar sesiones de trabajo para definir procedimientos más eficientes de cierre de servicios. | Jorge Ponce / Sergio Gajardo | GSP / LeanGlobal | Próxima semana | 📅 **Por Agendar** |

---

## 📅 4. Siguiente Reunión e Hito de Gobernanza

* **Fecha y Hora Propuesta:** Por confirmar (sesión de planificación de cierres y revisión de avances con Alfonso).
* **Participantes Convocados:** Jorge Ponce, Sergio Gajardo, Alfonso Porperrello y Yiara Mendoza (según frente de cierre).
* **Foco Principal de la Sesión:** Revisar la planificación de cierres de servicio, validar el diseño del flujo no lineal de la PWA con Alfonso y priorizar el despliegue en DEV de los ajustes de KPIs, folios físicos, bitácora CRM y carga manual de visitas.
