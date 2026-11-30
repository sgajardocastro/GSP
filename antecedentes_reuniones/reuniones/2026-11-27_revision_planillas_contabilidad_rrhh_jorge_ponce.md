# 📝 Minuta de Reunión: Revisión de Órdenes, Asignación de Chóferes/Riggers, Depuración de Planillas Contables y Cálculo de Viáticos RRHH

- **Fecha y Hora:** Viernes 27 de Noviembre de 2026, 17:19 GMT-03:00 (CLT)
- **Proyecto:** Ecosistema Grúas San Pablo (GSP) — Módulo Perspectiva Contabilidad y RRHH
- **Participantes Asistentes:**
  - **Jorge Ponce** (Gerente de Operaciones, Grúas San Pablo — `jponce@arriendosanpablo.cl`)
  - **Sergio Gajardo** (Líder Técnico & Arquitectura, LeanGlobal — `sgajardoc@gmail.com`)
- **Stakeholders Clave Mencionados:**
  - **Maritza Seguel** (Jefa de Contabilidad y Facturación — `mseguel@arriendosanpablo.cl`)
  - **Tesalia Malatesta** (Gerente de RRHH y Remuneraciones — `tmalatesta@arriendosanpablo.cl`)
  - **Yiara Mendoza** (Control de Gestión / PMO — `controlflota@arriendosanpablo.cl`)
  - **Jonathan Castillo** (Jefe de Operaciones / Programación)
  - **Claudio Gallardo** (Operaciones)
  - **Luis Mercado** (Chófer de Tractocamión / Transporte)
  - **José Arriagada / José Loyola** (Riggers de Faena)
  - **Claudio Canales** (Operador de Grúa)
- **Registros y Enlaces Oficiales:**
  - **Transcripción Oficial Google Docs:** [Ver Transcripción en Google Docs](https://docs.google.com/document/d/1DZrSqzD14pl14-CRdP3HGjCf6rOBPREihL91kJR8LtA/edit?usp=drive_web&tab=t.k8r8kpbh7ql0)

---

## 🎯 1. Resumen Ejecutivo y Contexto 360°

Reunión de emergencia sostenida el viernes 27 de noviembre por la tarde para destrabar el cierre contable y de remuneraciones de fin de mes de noviembre de 2026. Se identificaron cuatro discrepancias operacionales críticas entre lo asignado en terreno y lo descargado en las sábanas de Excel por Contabilidad (Maritza) y RRHH (Tesalia):
1. **Omisión de dotación de transporte y riggers en las sábanas de exportación:** Chóferes de tractocamiones (ej. Luis Mercado en Negocio 47) y riggers asignados (ej. José Arriagada y José Loyola en Negocio 21) no figuran en las planillas descargadas.
2. **Cálculo incorrecto de viáticos de personal:** Se están utilizando horas reales de faena en lugar del cálculo específico de permanencia en obra, distorsionando los pagos a los trabajadores (ej. Claudio Canales).
3. **Duplicidad de botones en la interfaz de Contabilidad:** Maritza cuenta con múltiples botones de descarga que generan planillas confusas y redundantes.
4. **Desorden originado en preventa/comercial:** En Negocios 28 y 47 se detectaron líneas cargadas erróneamente en preventa (ej. grúa de 250 Ton despachada por una cotizada de 150 Ton, o plataformas cargadas en vez de traslados), lo que desalinea la asignación de transporte.

---

## 📌 2. Acuerdos, Decisiones de Negocio y Reglas de Arquitectura

### Matriz de Estado de Decisiones
| # | Decisión / Regla de Negocio | Estado | Impacto Técnico |
|---|---|---|---|
| **D1** | **Sábana Cruda 100% Inclusiva:** Las exportaciones no deben filtrar ni omitir vehículos ni personal asignado. | **✅ Acordada** | Backend `estadoPagoController.js` y Frontend `PerspectivaContabilidad.vue`. |
| **D2** | **Fórmula Canónica de Viáticos:** $\text{Horas Viático} = \text{Hora Término Faena} - \text{Hora Llegada a Faena} - \text{Colación}$. | **✅ Acordada** | Inyección de columnas `Horas Viático` y `Valor Viático` en sábana RRHH. |
| **D3** | **Desacople Definitivo de ITS para Pagos:** Sueldos y viáticos se liquidan desde el Reporte Diario validado en PMO. | **✅ Acordada** | Ratificación de arquitectura sin esperar cierre de ITS ni cobranza mandante. |
| **D4** | **Limpieza de Interfaz Contabilidad:** Supresión de botones redundantes de descarga en la vista contable. | **✅ Acordada** | Depuración de botones duplicados en `PerspectivaContabilidad.vue`. |

---

### Detalle de Reglas y Trazabilidad a la Transcripción

#### 2.1. Estandarización de Datos y Fin de Filtros Excluyentes en Sábanas (`[00:11:20]`)
* **Regla de Negocio:** El botón de descarga para Contabilidad y RRHH debe exponer la totalidad de los recursos asignados al servicio (grúas principales, grúas secundarias, tractocamiones, camas bajas, camionetas, operadores titulares, relevos, riggers y chóferes).
* **Criterio Técnico:** Queda prohibido aplicar cláusulas `WHERE rol = 'OPERADOR'` o amarrar la exportación únicamente al equipo principal. La discriminación o segmentación de datos la realiza el usuario en su tabla dinámica de Excel, no el motor de base de datos amputando filas.

#### 2.2. Inclusión Obligatoria de Chóferes de Transporte (Caso Negocio 47 — `[00:09:53]`)
* En faenas de grúas pesadas (ej. 250 Toneladas), los chóferes que trasladan contrapesos y accesorios (como Luis Mercado) deben figurar en la sábana con su patente asociada (`tequ_equipo`), su rol formal (`CHOFER` o `CONDUCTOR`) y sus horas de servicio registradas.

#### 2.3. Corrección de Visualización de Riggers (Caso Negocio 21 — `[00:26:41]`)
* En el Negocio 21 y expedientes similares, riggers formalmente asignados (José Arriagada, José Loyola) no se reflejaban en la descarga. La consulta SQL debe realizar `LEFT JOIN` a la totalidad de `tpry_rel_persona` y consolidar los reportes vinculados independientemente de si el rigger firmó como titular en `tedp_reporte_avance.id_user_rigger` o si está asignado a nivel de proyecto.

#### 2.4. Fórmula Oficial de Horas Viático y Valor Viático (`[00:16:24]`, `[00:17:33]`)
* El cálculo del viático para la planilla de Tesalia (RRHH) no debe tomar las `horas_operadas` de máquina. Se rige por la permanencia en obra:
  $$\text{Horas Viático} = \text{Hora Término Servicio} - \text{Hora Llegada a Faena} - \text{Tiempo Colación}$$
* En el archivo de exportación de personal se reemplazan las columnas ambiguas por:
  1. `Horas Viático` (formato decimal y HH:MM).
  2. `Valor Viático` ($ CLP imputable al trabajador según catálogo o ajuste analista).

#### 2.5. Depuración de Botones Redundantes en la Vista de Maritza (`[00:08:06]`)
* Se constató la presencia de botones duplicados en la pestaña contable (`PerspectivaContabilidad.vue`), como `"Planilla SERVICIOS (.xlsx)"`, `"Excel Revisión Omar / RRHH (.xlsx)"` y `"Exportar Excel (.xlsx)"`, que generan confusión operativa. Se simplificará a un botón único y maestro de sábana general más el reporte específico de don Omar.

---

## 🤝 3. Compromisos y Plan de Acción (TODOs)

| # | Compromiso / Tarea | Responsable | Organización | Estado | Requerimiento Asignado |
|---|---|---|---|---|---|
| **1** | Actualizar lógica de exportación en backend para incluir 100% de vehículos, patentes, chóferes y riggers. | Sergio Gajardo | LeanGlobal | Pendiente | `[REQ-1205]` |
| **2** | Incorporar columnas de `Horas Viático` y `Valor Viático` en la planilla de RRHH (Tesalia) según fórmula oficial. | Sergio Gajardo | LeanGlobal | Pendiente | `[REQ-1205]` |
| **3** | Eliminar botones redundantes o duplicados en la interfaz de Contabilidad (`PerspectivaContabilidad.vue`). | Sergio Gajardo | LeanGlobal | Pendiente | `[REQ-1205]` |
| **4** | Auditar en base de datos los casos testigo Negocios 21, 28 y 47 (riggers faltantes y chófer Luis Mercado). | Sergio Gajardo | LeanGlobal | En Diagnóstico | `[REQ-1205]` |
| **5** | Revisar incoherencia en gráfico semanal de facturación y arriendo distorsionado en noviembre. | Sergio Gajardo | LeanGlobal | Pendiente | Soporte BI |

---

## 📅 4. Siguiente Hito de Gobernanza
- **Hito:** Presentación del diagnóstico de base de datos de los Negocios 21, 28 y 47, aprobación de la especificación técnica `SPEC-105 v2.1` y plan de entrega para cierre de mes.
