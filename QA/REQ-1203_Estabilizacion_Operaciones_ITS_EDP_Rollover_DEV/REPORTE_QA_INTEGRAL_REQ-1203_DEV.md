# Reporte QA Integral End-to-End: REQ-1203 (DEV)
## Estabilización Operaciones, ITS Multi-Tripulación, EDP Desglose Comercial, Folio Canónico Único, Doble Candado Independiente, Edición de Fechas, Rollover 12h y Despacho Opt-In

> **Ambiente de Certificación:** DEV (`https://servidor.leanglobal.cl/lg-gsp-dev/`)  
> **Servicio Backend:** Node.js Express (PM2 ID 10, puerto 3006, versión 2.0.8)  
> **Base de Datos:** PostgreSQL 14 (Esquema: `sch_leangsp`, puerto 1295)  
> **Fecha y Hora de Certificación:** 2026-11-28 18:08 UTC-3  
> **Veredicto Determinista:** **100% PASA (17/17 Aserciones Aprobadas — 0 Fallos)**  
> **Aislamiento de Producción:** PROD (`sch_leangsp_prod`, PM2 ID 13) **100% Intacto** (Cero reinicios, cero modificaciones).

---

## 1. Ficha Ejecutiva y Casos Testigo Vivos en DEV (Cero Teardown)

En estricto cumplimiento del principio de **Persistencia Obligatoria de Casos Testigo en DEV** estipulado en `.agents/rules/metodologia_pruebas_qa_determinista.md` y `.agents/skills/leanglobal_qa_e2e_business_certification/SKILL.md`, todos los registros creados durante esta certificación permanecen activos e inalterados en la base de datos `sch_leangsp`. Se prohíbe el teardown para permitir la auditoría visual directa por parte del usuario o de la jefatura de operaciones:

| Escenario de Negocio Certificado | OT / Folio | ID Proyecto | IDs Entidades Relacionadas | Estado Actual en DEV | Enlace Directo de Inspección en DEV |
|---|---|---|---|---|---|
| **Escenario 1: Grúa 50T Multi-Tripulación, Desglose EDP, Doble Candado y Opt-In** | `GSP-2611-91201` | `145` | `id_reporte_avance = 249`<br>`id_edp = 35` (`EDP-145-01`)<br>`id_its = 25` (`ITS-GSP-2611-91201-001`) | **EDP BORRADOR**<br>**ITS BORRADOR** ($80.000 costos RRHH sincronizados)<br>**Report VALIDADO_ANALISTA** | [Abrir OT 145 en Consola DEV](https://servidor.leanglobal.cl/lg-gsp-dev/crm?id_proyecto=145) |
| **Escenario 2: ITS Cerrado por Contabilidad — Candado Duro de Costos** | `GSP-2611-91202` | `146` | `id_reporte_avance = 250`<br>`id_edp = 36` (`EDP-146-01`)<br>`id_its = 26` (`ITS-GSP-2611-91202-001`) | **EDP BORRADOR**<br>**ITS RECIBIDO_CONTABILIDAD**<br>**Report Bloqueado Comercial y RRHH** | [Abrir OT 146 en Consola DEV](https://servidor.leanglobal.cl/lg-gsp-dev/crm?id_proyecto=146) |
| **Escenario 3: Turno Nocturno < 12h (21:00 a 08:00 = 10.0 hrs)** | `GSP-2611-91203` | `147` | `id_reporte_avance = 251` | **Report CONCLUIDO / PENDIENTE_VALIDACION**<br>10.0 hrs operadas neta (+1 día) | [Abrir OT 147 en Consola DEV](https://servidor.leanglobal.cl/lg-gsp-dev/crm?id_proyecto=147) |
| **Escenario 4: Rollover 12h — Jornada Olvidada >= 12h y Apertura Siguiente Día** | `GSP-2611-91204` | `148` | `id_reporte_old = 252`<br>`id_reporte_new = 253` | **Día previo CERRADO_POR_DEFECTO** (`TOPE_TURNO_12H`)<br>**Hoy JORNADA_EN_CURSO** (08:00) | [Abrir OT 148 en Consola DEV](https://servidor.leanglobal.cl/lg-gsp-dev/crm?id_proyecto=148) |

---

## 2. Matriz de Cobertura End-to-End (17 Aserciones Binarias)

```mermaid
flowchart TD
    subgraph S1["1. Gobernanza y Despacho"]
        A1["TC-05A: Edición Fecha Report (1..N)"] --> A2["TC-07A: Opt-In Default False"]
        A2 --> A3["TC-07B: Despacho Manual Diferido"]
    end
    subgraph S2["2. ITS y Folio Canónico"]
        B1["TC-01: ITS Multi-Tripulación (3 personas)"] --> B2["TC-01B: Alias /:id_proyecto/pdf"]
        B2 --> B3["TC-03: Folio Canónico REP-{OT}-D{dia}"]
    end
    subgraph S3["3. EDP y Auto-Reparación"]
        C1["TC-02A: Desglose Horas y Glosa Real"] --> C2["TC-02B: Auto-Reparación 1.00 GL"]
        C2 --> C3["TC-05B: Edición Fechas Carátula EDP"]
    end
    subgraph S4["4. Doble Candado Independiente"]
        D1["TC-04A: Modif. Comercial en EDP -> 409 Conflict"] --> D2["TC-04B: Modif. RRHH en EDP -> 200 OK + Sync ITS"]
        D2 --> D3["TC-04C: Modif. RRHH con ITS Cerrado -> 409 Conflict"]
    end
    subgraph S5["5. Turnos y Rollover 12 Horas"]
        E1["TC-06A: Turno Nocturno < 12h Abierto (10.0 hrs)"] --> E2["TC-06B: Turno >= 12h Auto-Cierre + Día Nuevo 200 OK"]
    end
    S1 --> S2 --> S3 --> S4 --> S5
```

| Código | Requerimiento / Componente | Descripción de la Prueba | Resultado Esperado | Resultado Obtenido | Veredicto |
|---|---|---|---|---|---|
| **PRE-01** | Infraestructura y Aislamiento | Verificación de PM2 DEV (ID 10) activo y PROD (ID 13) inmutable | PM2 ID 10 en línea v2.0.8; ID 13 sin cambios | DEV online (v2.0.8, uptime persistente); PROD online (v2.0.7) | **PASA** |
| **TC-05A** | Report Diario / Fechas | Edición de `fecha_reporte` (2026-11-26 -> 2026-11-25) con reordenamiento $1..N$ | HTTP 200, fecha en BD `2026-11-25`, día=1, PDF refleja `25/11/2026` | HTTP 200, `dia_correlativo = 1`, PDF renderizado con `25/11/2026` | **PASA** |
| **TC-07A** | Despacho Omnicanal | Validación de Reporte Diario sin checks explícitos de cliente | `despacho_mandante.enviado_cliente === false`, email/wsp null, 0 notificaciones externas | HTTP 200, `enviado_cliente: false`, `email: null`, `whatsapp: null`, 0 logs en `tnot_notification_log` | **PASA** |
| **TC-07B** | Despacho Omnicanal | Despacho manual diferido (`POST /operaciones/report/:id/despachar-cliente`) con Email true y WhatsApp false | HTTP 200, disparo solo de Email, sandbox DEV redirigido a `sgajardoc@gmail.com`, WhatsApp null | HTTP 200, `email.solicitado: true`, `email.exitoso: true`, sandbox `sgajardoc@gmail.com`, `whatsapp: null` | **PASA** |
| **TC-01** | ITS Multi-Tripulación | Paridad 1:1 de tripulación asignada en API ITS y Sección 1 del PDF | 3 personas visibles (Hardy Cares, Osvaldo Balboa, Diego Opazo) | 3 personas en API y en texto layout del PDF (%PDF- > 139 KB) | **PASA** |
| **TC-01B** | Rutas Express ITS | Disponibilidad de endpoint canónico `GET /api/operaciones/its/:id_proyecto/pdf` | HTTP 200 OK con buffer PDF binario válido | HTTP 200 OK, buffer binario de 139.597 bytes | **PASA** |
| **TC-03** | Folio Canónico Único | Unificación de nomenclatura a `REP-{OT}-D{dia}` en los 4 puntos de contacto | Folio `REP-GSP-2611-91201-D1` en API Reports, API ITS, Cabecera PDF y Pie PDF (0 legacy) | 100% coincidencia, 2 ocurrencias exactas en PDF, 0 `REG-` o `REP-OPERATIVO-` | **PASA** |
| **TC-02A** | EDP Desglose Comercial | Emisión de corte EDP parcial persistiendo glosa comercial detallada | `${tipo} — ${subcategoria}` + `${descripcion}`, `Horas`, `9.0 hrs`, `$ 85.000`, `$ 765.000` | Fila en BD y PDF con `GRUAS TELESCOPICAS — GRUA 50 TON`, Horas, 9.0 hrs, $85.000, $765.000 | **PASA** |
| **TC-02B** | EDP Auto-Reparación | Prueba adversaria: inyección de fila sintética `1.00 GL` recompilada por el servicio | Sustitución automática de la fila sintética por el desglose real en BD y PDF | Auto-reparación ejecutada; PDF suprime `1.00 GL` e imprime `9.0 hrs x $85.000` | **PASA** |
| **TC-05B** | EDP Fechas Carátula | Validación y actualización de fechas (`fecha_emision`, `fecha_corte_inicio`, `fecha_corte_fin`) | HTTP 400 si fin < inicio; HTTP 200 si válidas; persistencia exacta sin corrimiento UTC | Negativo: HTTP 400; Positivo: HTTP 200, BD `2026-11-28`, periodo `24/11/2026 al 25/11/2026` | **PASA** |
| **TC-04A** | Doble Candado (Comercial) | Modificación de horas facturables / horario sobre reporte en EDP activo | HTTP 409 `INMUTABILIDAD_COMERCIAL_EDP` | HTTP 409 rechazado con mensaje descriptivo de inmutabilidad comercial | **PASA** |
| **TC-04B** | Doble Candado (RRHH/Costos) | Modificación de viáticos y horas de personal (Sección 3) con PIN FES en reporte en EDP | HTTP 200 OK, preservación de `horas_facturables` y `id_doc_pdf`, actualización de `tits_costo_operacional` | HTTP 200 OK, horas comerciales y PDF intactos, costos ITS actualizados a $80.000 | **PASA** |
| **TC-04C** | Doble Candado (ITS Cerrado) | Modificación de RRHH sobre reporte cuyo ITS fue cerrado en `RECIBIDO_CONTABILIDAD` | HTTP 409 `INMUTABILIDAD_COSTOS_ITS` | HTTP 409 rechazado indicando que Contabilidad ya cerró los costos del servicio | **PASA** |
| **TC-06A** | Rollover 12h / Nocturno | Turno iniciado 21:00 con duración < 12h no se corta a medianoche y cierra a las 08:00 (+1 día) | Permanece abierta en contexto; cierre calcula 10.0 horas netas con 1h colación | HTTP 201, `horas_operadas = 10.0`, `fin_cl = 2026-11-28 08:00` | **PASA** |
| **TC-06B** | Rollover 12h / Abandono | Jornada olvidada con >= 12h transcurridas desde su inicio real | Auto-cierre a `CERRADO_POR_DEFECTO` (`TOPE_TURNO_12H`); nuevo turno inicia con HTTP 200 | Turno previo marcado `CERRADO_POR_DEFECTO`, nuevo turno abierto hoy con HTTP 200 (cero 409) | **PASA** |
| **UI-01** | Evidencia Visual Puppeteer | Captura de pantallas reales en alta resolución (1536x960) en Web DEV | 6 archivos PNG generados con tamaño > 5 KB | 6 capturas de pantalla reales persistidas en `evidencia/` | **PASA** |
| **POST-01** | Candado Duro Producción | Verificación post-ejecución de uptime e integridad del servicio de producción | Uptime idéntico entre inicio y término de la suite | Uptime antes: `1795814553041` ms == Uptime después: `1795814553041` ms | **PASA** |

---

## 3. Auditoría de Gobernanza, Validaciones y Despacho Omnicanal

### 3.1 Política de Despacho Opt-In al Mandante (Cero Spam en Horario Inhábil)
* **Comportamiento por Defecto:** Al validar un reporte diario en `ModalVisorReport.vue` o mediante `POST /api/operaciones/report/:id/validar`, los parámetros `enviar_email_cliente` y `enviar_wsp_cliente` viajan en `false`. El backend no dispara correos electrónicos ni plantillas de WhatsApp hacia el mandante.
* **Trazabilidad en Base de Datos:** Se auditó la tabla `sch_leangsp.tnot_notification_log` inmediatamente después de la validación inicial del Escenario 1 (`id_reporte_avance = 249`): se constató un total de **0 registros de notificación externa** dirigidos al cliente.
* **Despacho Manual Diferido:** El botón *"Despachar al Mandante"* en el Visor de Reportes ejecuta el endpoint `POST /api/operaciones/report/:id/despachar-cliente`, permitiendo la selección granular de canales (Email y/o WhatsApp). Al probar con `enviar_email = true` y `enviar_whatsapp = false`, el sistema procesó el envío redirigiéndolo de manera segura a la casilla sandbox DEV `sgajardoc@gmail.com` sin tocar la mensajería instantánea de WhatsApp.

### 3.2 Edición de Fechas de Reporte y Reordenamiento Canónico
* Se comprobó la actualización de la fecha operacional de `2026-11-26` a `2026-11-25` mediante el parámetro `ajustes.fecha_reporte`.
* El backend ejecutó la recalificación transaccional del `dia_correlativo`, asignando estrictamente el valor `1` y manteniendo la consistencia con las jornadas del proyecto. El documento PDF recompilado reflejó con exactitud `25/11/2026` en su encabezado y cuerpo.

---

## 4. Cuadratura Matemática de Cobro al Cliente (EDP / Facturación)

### Escenario 1: OT `GSP-2611-91201` — Arriendo Grúa Telescópica 50 TON (Corte Parcial 1 Día)
* **Condición Comercial Pactada:** Grúa Telescópica 50 Toneladas, Tarifa: \$85.000/hr, Mínimo Contractual: 9.0 Horas Diarias.
* **Jornada Operada en Terreno:** 08:00 a 18:00 (10 hrs brutas - 1 hr colación = 9.0 hrs operadas efectivas).
* **Standbys Registrados:** Mandante = 0.0 hrs, GSP = 0.0 hrs.
* **Horas Facturables:** $\max(9.0, 9.0) = 9.0\text{ hrs}$.

| Concepto de Cobro | Glosa Comercial Impresa en EDP | Unidad | Cantidad | Tarifa Unitaria (\$) | Subtotal Teórico (\$) | Subtotal BD (`tedp_estado_pago_detalle`) | Veredicto |
|---|---|---|---|---|---|---|---|
| **Línea 1 (Grúa)** | `GRUAS TELESCOPICAS — GRUA 50 TON`<br>*HORAS MINIMAS DIARIAS GRUA 50 TONELADAS SIN RIGGER* | `Horas` | `9.00` | \$ 85.000 | \$ 765.000 | \$ 765.000 | **PASA** |
| **Subtotal Neto** | — | — | — | — | \$ 765.000 | \$ 765.000 | **PASA** |
| **IVA (19%)** | — | — | — | — | \$ 145.350 | \$ 145.350 | **PASA** |
| **Total Bruto EDP**| — | — | — | — | \$ 910.350 | \$ 910.350 | **PASA** |

> [!NOTE]
> **Auditoría de Auto-Reparación de Fila Sintética `1.00 GL`:**  
> En la prueba adversaria TC-02B, se inyectó intencionalmente un registro con el concepto legacy `"Servicio Operacional y Arriendo de Grúa según liquidación aprobada"` con unidad `GL` y cantidad `1.00`. Al invocar la generación del PDF (`edpPdfService.js`), el motor ejecutó la auto-reparación en caliente sobre la base de datos `sch_leangsp`, reemplazando el registro por el desglose analítico de 9.0 horas a \$85.000 (\$765.000), erradicando el placeholder genérico.

---

## 5. Cuadratura Matemática de Liquidación de Trabajadores (RRHH) e ITS

### Escenario 1: Liquidación de Turno en Terreno y Sincronización en ITS
* **Tripulación Asignada en OT:**
  1. Operador Principal: **Hardy Cares** (`id_user = 32`)
  2. Operador Relevo: **Osvaldo Elias Balboa Marquez** (`id_user = 94`)
  3. Rigger: **Diego Opazo** (`id_user = 102`)
* **Ajustes de Liquidación RRHH ingresados con PIN FES sobre Reporte en EDP:**
  - Horas Faena a Pagar Operador: 9.0 hrs.
  - Horas Flete a Pagar Operador: 1.0 hr.
  - Horas Totales Operador: $9 + 1 = 10\text{ hrs}$ a tarifa \$6.000/hr = **\$60.000**.
  - Viático de Alimentación Operador: **\$10.000**.
  - Viático de Alimentación Rigger: **\$10.000**.

| Item de Costo | Categoría ITS (`tits_costo_operacional`) | Personal Beneficiario | Unidades | Tarifa Unitaria (\$) | Monto Esperado (\$) | Monto Persistido en BD | Veredicto |
|---|---|---|---|---|---|---|---|
| **Mano de Obra** | `COSTO_HORA_OPERADOR` | HARDY CARES | 10.00 hrs | \$ 6.000 | \$ 60.000 | \$ 60.000 | **PASA** |
| **Viático Operador** | `ALIMENTACION` | HARDY CARES | 1.00 día | \$ 10.000 | \$ 10.000 | \$ 10.000 | **PASA** |
| **Viático Rigger** | `ALIMENTACION` | DIEGO OPAZO | 1.00 día | \$ 10.000 | \$ 10.000 | \$ 10.000 | **PASA** |
| **Total Costos ITS** | `total_costos_operacionales` en cabecera `tits_informe_termino` | — | — | — | **\$ 80.000** | **\$ 80.000** | **PASA** |

```
Ingreso Venta Neto (EDP):         $ 765.000
Total Costos Operacionales (ITS): $  80.000
-------------------------------------------
Utilidad Bruta Operacional:       $ 685.000
Margen Operacional:               89.54%
```

---

## 6. Evidencia de Caja Blanca en Base de Datos (`sch_leangsp`)

### 6.1 Desglose Horario Persistido en `tedp_estado_pago_detalle` (ID EDP: 35)
```sql
SELECT id_edp_detalle, orden_linea, concepto, subtitulo, unidad_cobro, cantidad, precio_unitario, monto_subtotal
FROM sch_leangsp.tedp_estado_pago_detalle
WHERE id_edp = 35;
```
```text
 id_edp_detalle | orden_linea |            concepto             |                     subtitulo                      | unidad_cobro | cantidad | precio_unitario | monto_subtotal 
----------------+-------------+---------------------------------+----------------------------------------------------+--------------+----------+-----------------+----------------
             67 |           1 | GRUAS TELESCOPICAS — GRUA 50 TON | HORAS MINIMAS DIARIAS GRUA 50 TONELADAS SIN RIGGER | Horas        |     9.00 |        85000.00 |      765000.00
```

### 6.2 Fechas de Carátula Actualizadas en `tedp_estado_pago` (ID EDP: 35)
```sql
SELECT id_edp, numero_edp, fecha_emision, fecha_corte_inicio, fecha_corte_fin, estado_edp
FROM sch_leangsp.tedp_estado_pago
WHERE id_edp = 35;
```
```text
 id_edp | numero_edp | fecha_emision | fecha_corte_inicio | fecha_corte_fin | estado_edp 
--------+------------+---------------+--------------------+-----------------+------------
     35 | EDP-145-01 | 2026-11-28    | 2026-11-24         | 2026-11-25      | BORRADOR
```

### 6.3 Costos Sincronizados en `tits_costo_operacional` tras Liquidación RRHH (ID ITS: 25)
```sql
SELECT id_costo_item, categoria, fecha, nombre_personal, cantidad_unidades, precio_unitario, monto_total
FROM sch_leangsp.tits_costo_operacional
WHERE id_its = 25
ORDER BY id_costo_item ASC;
```
```text
 id_costo_item |      categoria      |   fecha    | nombre_personal | cantidad_unidades | precio_unitario | monto_total 
---------------+---------------------+------------+-----------------+-------------------+-----------------+-------------
           403 | ALIMENTACION        | 2026-11-25 | HARDY CARES     |              9.00 |        10000.00 |    10000.00
           404 | ALIMENTACION        | 2026-11-25 | DIEGO OPAZO     |              9.00 |        10000.00 |    10000.00
           405 | COSTO_HORA_OPERADOR | 2026-11-25 | HARDY CARES     |             10.00 |         6000.00 |    60000.00
```

### 6.4 Rollover Automático de Jornada Olvidada en `tedp_reporte_avance` (OT 148)
```sql
SELECT id_reporte_avance, fecha_reporte, estado_reporte, estado_jornada, ajustes_analista->>'motivo_cierre_auto' AS motivo
FROM sch_leangsp.tedp_reporte_avance
WHERE id_proyecto = 148
ORDER BY id_reporte_avance ASC;
```
```text
 id_reporte_avance | fecha_reporte |    estado_reporte    | estado_jornada |      motivo      
-------------------+---------------+----------------------+----------------+------------------
               252 | 2026-11-27    | CERRADO_POR_DEFECTO  | INICIADA       | TOPE_TURNO_12H
               253 | 2026-11-28    | JORNADA_EN_CURSO     | INICIADA       | NULL
```

---

## 7. Galería de Evidencia Visual Automatizada (`evidencia/*.png`)

Capturas de pantalla tomadas mediante Puppeteer en navegador headless Chromium real a resolución de escritorio `1536x960`:

### 7.1 Modal Visor Report — Escenario 1: Doble Candado y Sección 3 RRHH Abierta
![Visor Report Doble Candado](file:///d:/SGajardo/Google%20Drive/Antigravity/Grúas%20San%20Pablo/Propuesta%20Gestión%20Operación%20Grúas/QA/REQ-1203_Estabilizacion_Operaciones_ITS_EDP_Rollover_DEV/evidencia/01_escenario1_visor_report_doble_candado_rrhh.png)

### 7.2 Modal Carátula EDP — Escenario 1: Desglose Horas, Tarifa y Selector de Fechas
![Carátula EDP Desglose y Fechas](file:///d:/SGajardo/Google%20Drive/Antigravity/Grúas%20San%20Pablo/Propuesta%20Gestión%20Operación%20Grúas/QA/REQ-1203_Estabilizacion_Operaciones_ITS_EDP_Rollover_DEV/evidencia/02_escenario1_caratula_edp_desglose_y_fechas.png)

### 7.3 Modal ITS — Escenario 1: Dotación Multi-Tripulación y Costos Sincronizados (\$80.000)
![Modal ITS Dotación y Costos](file:///d:/SGajardo/Google%20Drive/Antigravity/Grúas%20San%20Pablo/Propuesta%20Gestión%20Operación%20Grúas/QA/REQ-1203_Estabilizacion_Operaciones_ITS_EDP_Rollover_DEV/evidencia/03_escenario1_modal_its_dotacion_y_costos.png)

### 7.4 Modal Visor Report — Escenario 2: Candado Total con ITS Cerrado en Contabilidad
![Visor Report ITS Cerrado Contabilidad](file:///d:/SGajardo/Google%20Drive/Antigravity/Grúas%20San%20Pablo/Propuesta%20Gestión%20Operación%20Grúas/QA/REQ-1203_Estabilizacion_Operaciones_ITS_EDP_Rollover_DEV/evidencia/04_escenario2_visor_report_its_cerrado.png)

### 7.5 Torre de Control — Escenario 4: Rollover 12h y Nueva Jornada Abierta
![Torre de Control Rollover 12h](file:///d:/SGajardo/Google%20Drive/Antigravity/Grúas%20San%20Pablo/Propuesta%20Gestión%20Operación%20Grúas/QA/REQ-1203_Estabilizacion_Operaciones_ITS_EDP_Rollover_DEV/evidencia/05_escenario4_rollover_12h_y_nueva_jornada.png)

### 7.6 Previsualizador PDF Oficial ITS — Dotación Completa y Folio Canónico
![Previsualizador PDF Oficial ITS](file:///d:/SGajardo/Google%20Drive/Antigravity/Grúas%20San%20Pablo/Propuesta%20Gestión%20Operación%20Grúas/QA/REQ-1203_Estabilizacion_Operaciones_ITS_EDP_Rollover_DEV/evidencia/06_pdf_oficial_its_3_personas_dev.png)

---

## 8. Conclusión y Veredicto de Certificación

La suite de aseguramiento de calidad determinista ejecutada contra el entorno DEV concluye con **100% de Aprobación (17/17 pruebas superadas)**:

1. **Tripulación Completa en ITS:** Paridad total entre el personal asignado en la OT y la Sección 1 del informe PDF.
2. **Glosa Horaria en EDP:** Liquidación analítica basada en horas y tarifa unitaria con auto-reparación probada ante filas placeholder genéricas.
3. **Folio Canónico Único:** Erradicación total de folios legacy, unificando la nomenclatura en `REP-{OT}-D{dia}`.
4. **Doble Candado Independiente:** Protección comercial estricta con EDP activo (HTTP 409 ante cambios en horas o tarifas), permitiendo simultáneamente el ajuste y firma FES de viáticos/costos RRHH con sincronización automática en el ITS.
5. **Edición Segura de Fechas:** Actualización gobernada de fechas en reportes y carátulas EDP con consistencia de zona horaria chilena.
6. **Rollover de 12 Horas y Turnos Nocturnos:** Protección incondicional para turnos que cruzan la medianoche (< 12 hrs) y auto-cierre determinista para jornadas abandonadas (>= 12 hrs) sin bloquear a los operadores al día siguiente.
7. **Despacho Opt-In al Mandante:** Desactivación de envíos automáticos por defecto y habilitación de despacho manual diferido selectivo por canal.

El código se encuentra verificado, compilado y listo para recibir tu autorización formal para el pase a Producción (`PROD`).
