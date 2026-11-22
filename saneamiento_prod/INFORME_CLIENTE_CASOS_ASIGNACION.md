# Informe de Casos a Resolver — Asignación de Equipos y Personal
## Plataforma de Gestión de Operaciones · Grúas San Pablo

| | |
|---|---|
| **Fecha** | 21-11-2026 |
| **Ambiente** | Producción |
| **Alcance** | Vínculo operador/chofer/rigger ↔ equipo en todos los servicios registrados |
| **Elaborado por** | LeanGlobal |

---

## 1. Contexto

La nueva versión de la plataforma necesita saber, para cada servicio, **qué persona opera qué equipo**. Ese dato no está registrado de forma estructurada en la mayoría de los servicios ya creados: el sistema conoce los equipos y las personas de cada servicio por separado, pero no siempre la relación entre ellos.

Para reconstruirlo **sin suponer nada**, revisamos todos los servicios contra tres fuentes, en este orden de prioridad (definido por Grúas San Pablo):

1. **Report Diario de Izaje** firmado (lo que realmente se ejecutó en terreno). **Esta fuente manda.**
2. **Orden de Trabajo (OT) vigente** emitida (última versión del PDF entregado).
3. Datos de planificación comercial, usados solo como referencia y siempre sujetos a confirmación.

### Resumen

| Resultado | Asignaciones |
|---|---|
| Resueltas automáticamente con evidencia (Report u OT) | **64** |
| Requieren decisión de Grúas San Pablo (este informe) | **29** |
| Riggers sin equipo, quedan como personal de faena (confirmar) | **3** |
| Servicios con OT emitida y sin personal registrado | **6** |
| **Total de asignaciones revisadas** | **96** |

> **Mientras no se resuelvan estos casos, no se modificará ningún dato de los servicios involucrados.**

---

## Índice de casos

| Caso | Tema | Cantidad | Urgencia |
|---|---|---|---|
| A | Servicios con OT emitida y sin personal registrado | 6 servicios | **Alta** (hay servicios en faena) |
| B | La OT emitida no coincide con el Report Diario | 3 | Alta (impacta documentos entregados) |
| C | Una persona aparece en más de un equipo | 7 | Media |
| D | Asignación respaldada solo por la planificación comercial | 15 | Media |
| E | Personas sin evidencia de participación | 6 | Media |
| F | Modificación manual reciente que contradice la OT | 1 | Alta |
| G | Riggers sin equipo (personal de faena) | 3 | Baja (confirmación) |

---

## Caso A — Servicios con OT emitida y sin personal registrado

**Situación:** existe una OT emitida con flota y tripulación, pero en el sistema no hay personas asignadas al servicio. En los servicios marcados con "0 equipos", la aplicación móvil del operador **no muestra la grúa**.

### A.1 **INT-2611-00020 — Sucursal puerto montt** · Cliente: Interno · Estado: Completado
- **OT vigente:** V1 del 14-11-2026 (OT-INT-2611-00020V1-216.pdf)
- **Flota según la OT:** PJYY.20-1 → JORGE EDUARDO SAAVEDRA SAAVEDRA Saavedra
- **Tripulación según la OT:** JORGE EDUARDO SAAVEDRA SAAVEDRA Saavedra (Operador Grúa / Equipo) (persona no registrada como usuario)
- **Equipos registrados en el sistema:** ninguno
- **Reports Diarios:** sin reports

### A.2 **GSP-2611-00051 — OFICINA CENTRAL** · Cliente: FINNING CHILE S.A. · Estado: Desplazamiento
- **OT vigente:** V9 del 17-11-2026 (OT-GSP-2611-00051V9-278.pdf)
- **Flota según la OT:** CCCB.38-1 → Nicolas Ceballos Llancaqueo
- **Tripulación según la OT:** Nicolas Ceballos Llancaqueo (Operador Grúa / Equipo)
- **Equipos registrados en el sistema:** ninguno
- **Reports Diarios:** 16-11-2026 CCCB.38-1 (op: Nicolas Ceballos)

### A.3 **RYL-2611-00003 — COLEGIO PUMAHUE** · Cliente: SOC EDUCACIONAL TEMUCO S A · Estado: En Faena · FACTURADO_CONFORME
- **OT vigente:** V3 del 14-11-2026 (OT-RYL-2611-00003V3-209.pdf)
- **Flota según la OT:** PTE-86 → Sin Operador Asignado
- **Tripulación según la OT:** sin tripulación
- **Equipos registrados en el sistema:** PTE-86
- **Reports Diarios:** 16-11-2026 PTE-86 (op: -)

### A.4 **INT-2611-00021 — Sucursal puerto montt** · Cliente: Interno · Estado: Completado
- **OT vigente:** V4 del 18-11-2026 (OT-INT-2611-00021V4-292.pdf)
- **Flota según la OT:** GRDV-72-3 → DANIEL SEPULVEDA HENRIQUEZ · DXGG.17-7 → DANIEL SEPULVEDA HENRIQUEZ
- **Tripulación según la OT:** DANIEL SEPULVEDA HENRIQUEZ (Operador Grúa / Equipo) (persona no registrada como usuario)
- **Equipos registrados en el sistema:** ninguno
- **Reports Diarios:** sin reports

### A.5 **GSP-2611-00028 — PLANTA COMASA LAUTARO** · Cliente: J&J MAESJA SPA · Estado: Completado
- **OT vigente:** V12 del 12-11-2026 (OT-GSP-2611-00028V12-193.pdf)
- **Flota según la OT:** SKYJ.61-8 → HECTOR BELTRAN BAIER · RKVZ-61-0 → LUIS MERCADO
- **Tripulación según la OT:** HECTOR BELTRAN BAIER (Operador Grúa / Equipo) · LUIS MERCADO (Chofer Cama Baja / Transporte) · JOSE ARRIAGADA SALAMANCA (Rigger / Señalero Certificado)
- **Equipos registrados en el sistema:** ninguno
- **Reports Diarios:** 12-11-2026 SKYJ.61-8 (op: HECTOR BELTRAN)

### A.6 **GSP-2611-00046 — molinera temuco** · Cliente: SUM & SERVICE SPA · Estado: En Faena · FACTURADO_CONFORME
- **OT vigente:** V4 del 15-11-2026 (OT-GSP-2611-00046V4-221.pdf)
- **Flota según la OT:** CCCB.38-1 → Nicolas Ceballos Llancaqueo
- **Tripulación según la OT:** Nicolas Ceballos Llancaqueo (Operador Grúa / Equipo) · JOSE ESPINOZA (Rigger / Señalero Certificado)
- **Equipos registrados en el sistema:** ninguno
- **Reports Diarios:** 16-11-2026 CCCB.38-1 (op: Nicolas Ceballos, rigger: JOSE ESPINOZA)

**Opciones para cada servicio:**
1. **Cargar personal y equipos desde la OT vigente** (recomendado para los servicios en faena o en desplazamiento).
2. **Cerrar como histórico** sin cargar datos (el servicio queda consultable, pero no operable en la aplicación).
3. Cargar con otra asignación que indique Grúas San Pablo.

**Decisión de Grúas San Pablo:**

| Servicio | Opción (1/2/3) | Observación |
|---|---|---|
| INT-2611-00020 | | |
| GSP-2611-00051 | | |
| RYL-2611-00003 | | |
| INT-2611-00021 | | |
| GSP-2611-00028 | | |
| GSP-2611-00046 | | |

---

## Caso B — La OT emitida no coincide con el Report Diario

**Situación:** la OT entregada indica un equipo, pero el Report Diario firmado muestra que la persona operó otro. Según la regla acordada, **el sistema registrará lo del Report**. Así, la OT en poder del mandante queda con un equipo distinto al que se ejecutó.

| # | Servicio | Persona | Equipo en OT vigente | Equipo en Report | OT vigente | Reports de la persona |
|---|---|---|---|---|---|---|
| B.1 | GSP-2611-00007 — PLANTA FERRERO- FUNDO CARACAS | Ernesto Rios Contreras (Operador Camión Pluma) | RSPL.82-3 | **TRPS.20-8** | V13 del 05-11-2026 (OT-GSP-2611-00007V13-141.pdf) | 06-11-2026 TRPS.20-8 (op: Ernesto  Rios); 07-11-2026 TRPS.20-8 (op: Ernesto  Rios); 09-11-2026 TRPS.20-8 (op: Ernesto  Rios); 10-11-2026 TRPS.20-8 (op: Ernesto  Rios); 11-11-2026 TRPS.20-8 (op: Ernesto  Rios); 12-11-2026 TRPS.20-8 (op: Ernesto  Rios); 13-11-2026 TRPS.20-8 (op: Ernesto  Rios); 14-11-2026 TRPS.20-8 (op: Ernesto  Rios); 16-11-2026 TRPS.20-8 (op: Ernesto  Rios); 17-11-2026 TRPS.20-8 (op: Ernesto  Rios); 18-11-2026 TRPS.20-8 (op: Ernesto  Rios); 19-11-2026 TRPS.20-8 (op: Ernesto  Rios) |
| B.2 | GSP-2611-00029 — PLANTA INDUSTRIALIZADORA SYGMA | JORGE EDUARDO SAAVEDRA SAAVEDRA Saavedra (Operador Grúa) | GDZG.36-4 | **TLXF.37-9** | V9 del 19-11-2026 (OT-GSP-2611-00029V9-303.pdf) | 16-11-2026 TLXF.37-9 (op: JORGE EDUARDO SAAVEDRA SAAVEDRA) |
| B.3 | GSP-2611-00060 — MONTAJE DE ANTEBNA  | Nicolas Ceballos Llancaqueo (Operador Grúa) | VCTR.81-9 | **CCCB.38-1** | V11 del 21-11-2026 (OT-GSP-2611-00060V11-320.pdf) | 21-11-2026 CCCB.38-1 (op: Nicolas Ceballos, rigger: JOSE ARRIAGADA) |

**Opciones:**
1. **Registrar según el Report y reemitir la OT** con el equipo real (recomendado si el servicio se factura con esa OT).
2. Registrar según el Report sin reemitir la OT (queda la diferencia documentada en este informe).
3. Revisar el Report (si el Report está equivocado, se corrige y se aplica la OT).

| Caso | Opción (1/2/3) | Observación |
|---|---|---|
| B.1 | | |
| B.2 | | |
| B.3 | | |

---

## Caso C — Una persona aparece en más de un equipo

**Situación:** la OT o los Reports muestran a la misma persona en dos o más equipos del mismo servicio (por ejemplo, tractocamión y rampla, cambio de equipo o relevo).

| # | Servicio | Persona | Equipos en OT | Equipos en Report | Equipos en planificación comercial | Reports de la persona |
|---|---|---|---|---|---|---|
| C.1 | GSP-2611-00003 — GRARDO BARTHOU SERVICIO PERSONAL | LUIS MERCADO (Operador Camión Pluma) | RWJL.23-K/JC.2796-2 | - | RWJL.23-K/JC.2796-2 | sin reports |
| C.2 | GSP-2611-00004 — PLANTA FERRERO - FUNDO CARACAS | OMAR FUENTES CASTILLO (Chofer Cama Baja) | RSPL.82-3 | RSPL.82-3/TRPS.20-8 | - | 29-10-2026 TRPS.20-8 (op: OMAR FUENTES); 30-10-2026 TRPS.20-8 (op: OMAR FUENTES); 02-11-2026 TRPS.20-8 (op: OMAR FUENTES); 03-11-2026 TRPS.20-8 (op: OMAR FUENTES); 04-11-2026 TRPS.20-8 (op: OMAR FUENTES); 05-11-2026 TRPS.20-8 (op: OMAR FUENTES); 06-11-2026 RSPL.82-3 (op: OMAR FUENTES); 07-11-2026 RSPL.82-3 (op: OMAR FUENTES); 09-11-2026 RSPL.82-3 (op: OMAR FUENTES); 10-11-2026 RSPL.82-3 (op: OMAR FUENTES); 11-11-2026 RSPL.82-3 (op: OMAR FUENTES); 12-11-2026 RSPL.82-3 (op: OMAR FUENTES); 13-11-2026 RSPL.82-3 (op: OMAR FUENTES); 14-11-2026 RSPL.82-3 (op: OMAR FUENTES); 16-11-2026 RSPL.82-3 (op: OMAR FUENTES); 17-11-2026 RSPL.82-3 (op: OMAR FUENTES); 18-11-2026 RSPL.82-3 (op: OMAR FUENTES); 19-11-2026 RSPL.82-3 (op: OMAR FUENTES) |
| C.3 | GSP-2611-00007 — PLANTA FERRERO- FUNDO CARACAS | Claudio GALLARDO Valenzuela (Operador Camión Pluma) | RSPL.82-3 | TRPS.20-8/RSPL.82-3 | RSPL.82-3 | 04-11-2026 RSPL.82-3 (op: Claudio GALLARDO); 05-11-2026 RSPL.82-3 (op: Claudio GALLARDO); 20-11-2026 TRPS.20-8 (op: Claudio GALLARDO) |
| C.4 | INT-2611-00005 — Sucursal TEMUCO | HARDY CARES AGUILERA (Operador Camión Pluma) | - | - | KDYS.90-1/HXHW42-0 | sin reports |
| C.5 | INT-2611-00010 — Sucursal FINNING PADRE LAS CASA | DANIEL SEPULVEDA HENRIQUEZ (Operador Camión Pluma) | DXGG.17-7/JJ - 6008-8 | - | DXGG.17-7/JJ - 6008-8 | sin reports |
| C.6 | GSP-2611-00029 — PLANTA INDUSTRIALIZADORA SYGMA | HARDY CARES AGUILERA (Chofer Cama Baja) | TLXF.37-9/JH - 8534-0/KDYS.90-1 | - | TLXF.37-9/JH - 8534-0/KDYS.90-1 | sin reports |
| C.7 | RYL-2611-00006 — PLANTA CCU PILLALELBUN | LUIS MERCADO (Chofer Cama Baja) | PAD-28/RWJL.23-K | - | PAD-28/RWJL.23-K | sin reports |

**Opciones:**
1. **Registrar a la persona en todos los equipos indicados**, por turno o período (recomendado: refleja lo ocurrido).
2. Registrarla solo en el equipo principal (indicar cuál).

| Caso | Opción (1/2) | Equipo principal si elige 2 |
|---|---|---|
| C.1 | | |
| C.2 | | |
| C.3 | | |
| C.4 | | |
| C.5 | | |
| C.6 | | |
| C.7 | | |

---

## Caso D — Asignación respaldada solo por la planificación comercial

**Situación:** no hay Report Diario ni OT que vincule a la persona con un equipo. Solo la planificación comercial del servicio lo sugiere. No se aplicará sin confirmación.

### D.1 Operadores asignados a "camioneta arriendo" en movimientos internos (9)

| # | Servicio | Persona | Rol registrado | Equipo sugerido | Equipos del servicio | OT vigente |
|---|---|---|---|---|---|---|
| D.1.1 | INT-2611-00001 — Sucursal CUNCO | CLAUDIO ALEJANDRO PEREIRA YAÑEZ YAÑEZ | Operador Grúa | camioneta arriendo | camioneta arriendo | V3 del 04-11-2026 (OT-INT-2611-00001V3-95.pdf) |
| D.1.2 | INT-2611-00003 — Sucursal SANTIAGO | JUAN JOSE ESPINOZA SAAVEDRA | Operador Grúa | camioneta arriendo | camioneta arriendo | V3 del 04-11-2026 (OT-INT-2611-00003V3-103.pdf) |
| D.1.3 | INT-2611-00011 — Sucursal FUNDO CARACAS | RODRIGO SEPULVEDA RUBILAR | Operador Camión Pluma | camioneta arriendo | camioneta arriendo | V1 del 06-11-2026 (OT-INT-2611-00011V1-145.pdf) |
| D.1.4 | INT-2611-00013 — Sucursal PARQUE COSTANERA | DANIEL SEPULVEDA HENRIQUEZ | Operador Camión Pluma | camioneta arriendo | camioneta arriendo | V2 del 09-11-2026 (OT-INT-2611-00013V2-157.pdf) |
| D.1.5 | INT-2611-00015 — Sucursal TEMUCO | LEONEL EDUARDO VERGARA GALLARDO | Operador Camión Pluma | camioneta arriendo | camioneta arriendo | V1 del 10-11-2026 (OT-INT-2611-00015V1-162.pdf) |
| D.1.6 | INT-2611-00018 — Sucursal padre las casa | LEONEL EDUARDO VERGARA GALLARDO | Operador Camión Pluma | camioneta arriendo | camioneta arriendo | V1 del 13-11-2026 (OT-INT-2611-00018V1-205.pdf) |
| D.1.7 | INT-2611-00019 — Sucursal SUCURSAL VALDIVIA | VICTOR FREDDY RUIZ RIFFO | Operador Camión Pluma | camioneta arriendo | camioneta arriendo | V1 del 13-11-2026 (OT-INT-2611-00019V1-206.pdf) |
| D.1.8 | INT-2611-00022 — Sucursal FUNDO CARACAS | HARDY CARES AGUILERA | Operador Camión Pluma | camioneta arriendo | camioneta arriendo | V1 del 17-11-2026 (OT-INT-2611-00022V1-258.pdf) |
| D.1.9 | INT-2611-00025 — Sucursal curacautin | CLAUDIO ALEJANDRO PEREIRA YAÑEZ YAÑEZ | Operador Camión Pluma | camioneta arriendo | camioneta arriendo | sin OT |

### D.2 Otras asignaciones sugeridas (6)

| # | Servicio | Persona | Rol | Equipo sugerido | Equipos del servicio | OT vigente |
|---|---|---|---|---|---|---|
| D.2.1 | GSP-2611-00001 — PLANTA FEPASA | MATIAS BARRALES | Especialista | TLXF.37-9 | TLXF.37-9 | V6 del 17-11-2026 (OT-GSP-2611-00001V6-281.pdf) |
| D.2.2 | GSP-2611-00021 — CMPC SAN JAVIER, MAULE | JOSE ARRIAGADA SALAMANCA | Rigger | TYGC.45-1 | TYGC.45-1 | V2 del 16-11-2026 (OT-GSP-2611-00021V2-224.pdf) |
| D.2.3 | INT-2611-00017 — Sucursal temuco | ROBERT RODRIGUEZ ROA | Operador Grúa | PJYY.20-1 | PJYY.20-1 | sin OT |
| D.2.4 | GSP-2611-00036 — ampliacion portal temuco | DIEGO OPAZO | Rigger | TLXF.37-9 | TLXF.37-9 | V2 del 20-11-2026 (OT-GSP-2611-00036V2-312.pdf) |
| D.2.5 | INT-2611-00024 — Sucursal SUCURSAL VALDIVIA | VICTOR FREDDY RUIZ RIFFO | Operador Camión Pluma | RKVZ-60-2 | RKVZ-60-2 | V3 del 18-11-2026 (OT-INT-2611-00024V3-296.pdf) |
| D.2.6 | GSP-2611-00061 — PLANTA OLEOTOP FREIRE | DIEGO OPAZO | Rigger | CCCB.38-1 | CCCB.38-1, RKVZ-60-2 | V3 del 21-11-2026 (OT-GSP-2611-00061V3-325.pdf) |

**Opciones por fila:** (1) Confirmar el equipo sugerido · (2) Indicar otro equipo · (3) Sin equipo (personal de faena).

---

## Caso E — Personas sin evidencia de participación

**Situación:** la persona figura asignada al servicio, pero **no aparece en la OT vigente ni en ningún Report Diario**. Lo más probable es que haya sido reemplazada en una versión posterior de la OT.

| # | Servicio | Persona | Rol registrado | Equipos del servicio | OT vigente | Reports del servicio |
|---|---|---|---|---|---|---|
| E.1 | INT-2611-00001 — Sucursal CUNCO | CRISTOBAL BECERRA ARANEDA | Operador Grúa | camioneta arriendo | V3 del 04-11-2026 (OT-INT-2611-00001V3-95.pdf) | sin reports |
| E.2 | GSP-2611-00003 — GRARDO BARTHOU SERVICIO PERSONAL | JORGE EDUARDO SAAVEDRA SAAVEDRA Saavedra | Operador Grúa | PJYY.20-1, JC.2796-2, RWJL.23-K, RKVZ-60-2 | V8 del 04-11-2026 (OT-GSP-2611-00003V8-97.pdf) | 04-11-2026 PJYY.20-1 (op: ROBERT RODRIGUEZ, rigger: MATIAS BARRALES) |
| E.3 | GSP-2611-00004 — PLANTA FERRERO - FUNDO CARACAS | OSVALDO ELIAS BALBOA MARQUEZ Márquez | Operador Grúa | TRPS.20-8, RSPL.82-3 | V6 del 17-11-2026 (OT-GSP-2611-00004V6-282.pdf) | 29-10-2026 TRPS.20-8 (op: OMAR FUENTES); 30-10-2026 TRPS.20-8 (op: OMAR FUENTES); 02-11-2026 TRPS.20-8 (op: OMAR FUENTES); 03-11-2026 TRPS.20-8 (op: OMAR FUENTES); 04-11-2026 TRPS.20-8 (op: OMAR FUENTES); 05-11-2026 TRPS.20-8 (op: OMAR FUENTES); 06-11-2026 RSPL.82-3 (op: OMAR FUENTES); 07-11-2026 RSPL.82-3 (op: OMAR FUENTES); 09-11-2026 RSPL.82-3 (op: OMAR FUENTES); 10-11-2026 RSPL.82-3 (op: OMAR FUENTES); 11-11-2026 RSPL.82-3 (op: OMAR FUENTES); 12-11-2026 RSPL.82-3 (op: OMAR FUENTES); 13-11-2026 RSPL.82-3 (op: OMAR FUENTES); 14-11-2026 RSPL.82-3 (op: OMAR FUENTES); 16-11-2026 RSPL.82-3 (op: OMAR FUENTES); 17-11-2026 RSPL.82-3 (op: OMAR FUENTES); 18-11-2026 RSPL.82-3 (op: OMAR FUENTES); 19-11-2026 RSPL.82-3 (op: OMAR FUENTES) |
| E.4 | GSP-2611-00027 — PLANTA SURLAT PITRUFQUEN | HECTOR BELTRAN BAIER | Operador Grúa | TLXF.37-9 | V6 del 11-11-2026 (OT-GSP-2611-00027V6-184.pdf) | 12-11-2026 TLXF.37-9 (op: Claudio GALLARDO, rigger: MATIAS BARRALES) |
| E.5 | GSP-2611-00030 — planta rosen  | ISIS OSSES QUIJON | Operador Grúa | KSDW-48-2, DRCX. 62- 6 | V4 del 11-11-2026 (OT-GSP-2611-00030V4-172.pdf) | sin reports |
| E.6 | GSP-2611-00039 — CONDOMINIO LOMAS DEL LAGO | VICTOR MARQUEZ ARAYA | Operador Grúa | TLXF.37-9 | V13 del 17-11-2026 (OT-GSP-2611-00039V13-280.pdf) | 17-11-2026 TLXF.37-9 (op: Nicolas Ceballos, rigger: JOSE ESPINOZA); 18-11-2026 TLXF.37-9 (op: Nicolas Ceballos, rigger: JOSE ESPINOZA) |

**Opciones:**
1. **Marcar como reemplazada** (se conserva en el historial y deja de figurar como activa). Recomendado.
2. Mantener activa e indicar su equipo.

| Caso | Opción (1/2) | Equipo si elige 2 |
|---|---|---|
| E.1 | | |
| E.2 | | |
| E.3 | | |
| E.4 | | |
| E.5 | | |
| E.6 | | |

---

## Caso F — Modificación manual reciente que contradice la OT

| | |
|---|---|
| **Servicio** | **GSP-2611-00061 — PLANTA OLEOTOP FREIRE** · Cliente: OLEOTOP S.A. · Estado: Completado |
| **Persona** | Jorge Ponce Navarrete (Chofer Cama Baja) |
| **Equipo registrado manualmente** | RKVZ-60-2 (registrado hoy, 21-11-2026) |
| **OT vigente** | V3 del 21-11-2026 (OT-GSP-2611-00061V3-325.pdf) |
| **Qué dice la OT** | El chofer de RKVZ-60-2 es **Hardy Cares Aguilera**. Jorge Ponce Navarrete figura en la tripulación **sin equipo asignado**. |
| **Reports** | sin reports |

**Opciones:** (1) Mantener la modificación manual y **reemitir la OT** · (2) Revertir y dejar a Jorge Ponce Navarrete sin equipo, según la OT · (3) Otra asignación.

**Decisión:** ______________________

---

## Caso G — Riggers sin equipo (personal de faena)

Riggers sin Report ni OT que los vincule a un equipo. Según la regla acordada, **quedan como personal de faena del servicio**, sin equipo. Solo se pide confirmar.

| # | Servicio | Persona | OT vigente | Reports del servicio |
|---|---|---|---|---|
| G.1 | GSP-2611-00002 — OPERA -PT014-2 OPERA | JOSE ARRIAGADA SALAMANCA | V6 del 12-11-2026 (OT-GSP-2611-00002V6-195.pdf) | 02-11-2026 ? (op: JOSE ARRIAGADA, rigger: JOSE ARRIAGADA); 03-11-2026 ? (op: JOSE ARRIAGADA, rigger: JOSE ARRIAGADA) |
| G.2 | GSP-2611-00015 — servicio de rigger certificado | CLAUDIO CANIO ARTEAGA | V4 del 13-11-2026 (OT-GSP-2611-00015V4-202.pdf) | sin reports |
| G.3 | GSP-2611-00027 — PLANTA SURLAT PITRUFQUEN | JOSE ARRIAGADA SALAMANCA | V6 del 11-11-2026 (OT-GSP-2611-00027V6-184.pdf) | 12-11-2026 TLXF.37-9 (op: Claudio GALLARDO, rigger: MATIAS BARRALES) |

**Confirmación:** ☐ De acuerdo  ☐ Indicar equipo: __________

---

## Anexo 1 — Asignaciones resueltas automáticamente (64)

Se aplicarán salvo objeción. Fuente "Report" = Report Diario firmado; "OT" = OT vigente.

| Servicio | Persona | Rol | Equipo | Fuente |
|---|---|---|---|---|
| GSP-2611-1830-001 | CESAR ESTAY NOVA | Operador Grúa | STDD.68-4 | Report |
| GSP-2611-1830-001 | CESAR ESTAY Nova | Operador Grúa | STDD.68-4 | Report |
| INT-2611-001 | lucas Toro Zapata | Operador Grúa | RSPP.56-7 | Report |
| GSP-2611-00001 | OSVALDO ELIAS BALBOA MARQUEZ Márquez | Especialista | TLXF.37-9 | Report |
| GSP-2611-00003 | ROBERT RODRIGUEZ ROA | Operador Grúa | PJYY.20-1 | Report |
| GSP-2611-00003 | MATIAS BARRALES | Rigger | PJYY.20-1 | Report |
| GSP-2611-00005 | ISIS OSSES QUIJON | Operador Grúa | KKFG-50- 6 | Report |
| GSP-2611-00005 | Claudio GALLARDO Valenzuela | Chofer Cama Baja | DRCX. 62- 6 | OT |
| GSP-2611-00005 | MARIO CONCHA GODOY | Operador Grúa | KKFG-50- 6 | Report |
| GSP-2611-00006 | JOSE SOTO JOFRE | Operador Grúa | VPSR.26-1 | Report |
| GSP-2611-00006 | ALFONSO MALDONADO NAVARRETE | Rigger | VPSR.26-1 | Report |
| GSP-2611-00007 | Ernesto Rios Contreras | Operador Camión Pluma | TRPS.20-8 | Report |
| INT-2611-00002 | LUIS ALBERTO PINCHEIRA VASQUEZ | Operador Grúa | RSPP.56-7 | OT |
| INT-2611-00004 | Nicolas Ceballos Llancaqueo | Operador Grúa | VCTR.81-9 | Report |
| GSP-2611-00012 | HECTOR BELTRAN BAIER | Operador Grúa | TLXF.37-9 | Report |
| GSP-2611-00012 | JOSE ARRIAGADA SALAMANCA | Rigger | TLXF.37-9 | Report |
| RYL-2611-00001 | ISIS OSSES QUIJON | Chofer Cama Baja | PAD-31 | Report |
| RYL-2611-00002 | ISIS OSSES QUIJON | Chofer Cama Baja | DRCX. 62- 6 | Report |
| INT-2611-00006 | HARDY CARES AGUILERA | Operador Camión Pluma | KDYS.90-1 | OT |
| INT-2611-00007 | HARDY CARES AGUILERA | Operador Camión Pluma | RKVZ-60-2 | OT |
| INT-2611-00008 | Nicolas Ceballos Llancaqueo | Operador Camión Pluma | RSPP.56-7 | OT |
| INT-2611-00009 | HARDY CARES AGUILERA | Operador Camión Pluma | KDYS.90-1 | OT |
| GSP-2611-00017 | Nicolas Ceballos Llancaqueo | Operador Grúa | VCTR.81-9 | Report |
| INT-2611-00012 | LEONEL EDUARDO VERGARA GALLARDO | Operador Camión Pluma | RKVZ-60-2 | OT |
| GSP-2611-00020 | Claudio GALLARDO Valenzuela | Operador Grúa | CCCB.38-1 | Report |
| GSP-2611-00020 | LUIS MERCADO | Operador Camión Pluma | RWJL.23-K | OT |
| GSP-2611-00020 | HARDY CARES AGUILERA | Operador Camión Pluma | DRCX. 62- 6 | Report |
| GSP-2611-00020 | JOSE ARRIAGADA SALAMANCA | Rigger | CCCB.38-1 | Report |
| GSP-2611-00021 | Claudio GALLARDO Valenzuela | Operador Grúa | TYGC.45-1 | Report |
| GSP-2611-00025 | Nicolas Ceballos Llancaqueo | Operador Grúa | VCTR.81-9 | Report |
| GSP-2611-00025 | JOSE ARRIAGADA SALAMANCA | Rigger | VCTR.81-9 | Report |
| INT-2611-00014 | LUIS MERCADO | Operador Camión Pluma | RWJL.23-K | OT |
| INT-2611-00016 | MATIAS QUEUPUL SOTO | Operador Camión Pluma | TJVB.14-0 | OT |
| GSP-2611-00027 | MATIAS BARRALES | Rigger | TLXF.37-9 | Report |
| GSP-2611-00027 | Claudio GALLARDO Valenzuela | Operador Grúa | TLXF.37-9 | Report |
| GSP-2611-00029 | JORGE EDUARDO SAAVEDRA SAAVEDRA Saavedra | Operador Grúa | TLXF.37-9 | Report |
| GSP-2611-00029 |  | Rigger | TLXF.37-9 | Report |
| GSP-2611-00030 | DANIEL SEPULVEDA HENRIQUEZ | Operador Camión Pluma | DRCX. 62- 6 | OT |
| GSP-2611-00030 | HARDY CARES AGUILERA | Operador Grúa | KSDW-48-2 | OT |
| GSP-2611-00030 | DANIEL SEPULVEDA HENRIQUEZ | Chofer Cama Baja | DRCX. 62- 6 | OT |
| GSP-2611-00031 | Nicolas Ceballos Llancaqueo | Operador Grúa | VCTR.81-9 | Report |
| GSP-2611-00036 | HUMBERTO CONTRERAS ROMERO | Operador Grúa | TLXF.37-9 | OT |
| GSP-2611-00039 | JOSE ESPINOZA | Rigger | TLXF.37-9 | Report |
| GSP-2611-00039 | Nicolas Ceballos Llancaqueo | Operador Grúa | TLXF.37-9 | Report |
| GSP-2611-00043 | Claudio GALLARDO Valenzuela | Operador Grúa | TLXF.37-9 | Report |
| GSP-2611-00043 | JOSE ARRIAGADA SALAMANCA | Rigger | TLXF.37-9 | Report |
| GSP-2611-00044 | MARIO CONCHA GODOY | Operador Grúa | GVCW - 48-5 | Report |
| GSP-2611-00047 | JORGE EDUARDO SAAVEDRA SAAVEDRA Saavedra | Operador Grúa | VYRK.90-2 | Report |
| GSP-2611-00047 | JOSE ESPINOZA | Rigger | VYRK.90-2 | Report |
| GSP-2611-00047 | DIEGO OPAZO | Rigger | VYRK.90-2 | Report |
| GSP-2611-00047 | LUIS MERCADO | Chofer Cama Baja | RWJL.23-K | OT |
| GSP-2611-00050 | MARIO CONCHA GODOY | Operador Grúa | KKFG-50- 6 | Report |
| GSP-2611-00052 | Claudio GALLARDO Valenzuela | Operador Grúa | CCCB.38-1 | Report |
| GSP-2611-00052 | JOSE ARRIAGADA SALAMANCA | Rigger | CCCB.38-1 | Report |
| RYL-2611-00004 | HARDY CARES AGUILERA | Chofer Cama Baja | JH - 8534-0 | Report |
| GSP-2611-00053 | Nicolas Ceballos Llancaqueo | Operador Grúa | VCTR.81-9 | Report |
| GSP-2611-00054 | JORGE EDUARDO SAAVEDRA SAAVEDRA Saavedra | Operador Grúa | CCCB.38-1 | Report |
| GSP-2611-00054 | DIEGO OPAZO | Rigger | CCCB.38-1 | Report |
| GSP-2611-00060 | Nicolas Ceballos Llancaqueo | Operador Grúa | CCCB.38-1 | Report |
| GSP-2611-00060 | JOSE ARRIAGADA SALAMANCA | Rigger | CCCB.38-1 | Report |
| GSP-2611-00061 | OSVALDO ELIAS BALBOA MARQUEZ Márquez | Operador Grúa | CCCB.38-1 | OT |
| GSP-2611-00061 | HARDY CARES AGUILERA | Chofer Cama Baja | RKVZ-60-2 | OT |
| INT-2611-00026 | LEONEL EDUARDO VERGARA GALLARDO | Operador Camión Pluma | RKVZ-61-0 | OT |
| INT-2611-00027 | VICTOR FREDDY RUIZ RIFFO | Operador Camión Pluma | RSPP.56-7 | OT |

---

## Anexo 2 — Método

- Se revisaron **96 asignaciones** de personal y **61 OT vigentes** (última versión de cada servicio), leídas directamente desde los PDF emitidos.
- Se cruzaron con todos los Reports Diarios registrados.
- No se usaron reglas de suposición: si no hay evidencia, el caso se presenta en este informe.
- Ningún dato fue modificado durante este análisis.

---

**Validación Grúas San Pablo**

Nombre: ______________________  Cargo: ______________________  Fecha: ____ / ____ / ________  Firma: ______________________
