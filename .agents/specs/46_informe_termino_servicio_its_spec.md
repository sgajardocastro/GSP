# 📐 Especificación Canónica: Informe de Término de Servicio (ITS) (Spec 46)

**Documento:** `46_informe_termino_servicio_its_spec.md`  
**Ecosistema:** Grúas San Pablo (GSP) / LeanGlobal Platform  
**Módulo:** Torre de Control CRM / Liquidación de Operaciones (`GestorOportunidades.vue` & `ModalITS.vue`)  
**Subpestaña Asociada:** Subpestaña 7: `7. Valorización, ITS & Facturación` (Paso 1 del Pipeline Canónico)  
**Fase de Dominio:** Fases 5 & 6 - Cierre Técnico, Liquidación Interna de Costos y Determinación de Margen (`id_proyecto_estado = 6` exclusivamente al concluir Paso 3 FES, ref. `REQ-1206`)  
**Estado:** `CANÓNICO VIGENTE`  
**Última Actualización:** 18 de Diciembre de 2026 (`REQ-1267`: Corrección RBAC Paso 2 ITS — retiro de `GSP_PROG (31)` de Paso 2, asignación de `GSP_APROB (32)` a Control de Gestión / Yiara Mendoza, exclusión de `SECRETARIA (38)`, Segregación de Funciones `SoD` Paso 1 ≠ Paso 2 salvo `ADMIN`, cierre `fail-closed` y validación JWT en `getFlujoITS`/`firmarFesITS`; `REQ-1266`; `DEV-17` / `REQ-1242`)  

---

## 0. 🏛️ Antecedente de Análisis Inicial: Maqueta Jorge Ponce vs. Sistema GSP

Este documento nace del análisis funcional y técnico realizado sobre la maqueta conceptual desarrollada por **Jorge Ponce** (Gerente General) en `index ITS.html` y su especificación por prompt (7 de Septiembre de 2026), contrastada con el sistema oficial de Grúas San Pablo en `sch_leangsp` y Vue 3.

### 0.1. Matriz de Contraste y Diagnóstico de Brechas (Gaps)

| Dimensión / Módulo | Maqueta de Jorge Ponce (`index ITS.html` / Prompt) | Sistema GSP / LeanGlobal Actual (`sch_leangsp` / Vue 3) | Brecha Identificada (Gap) y Resolución |
| :--- | :--- | :--- | :--- |
| **Rol en el Flujo** | Documento **interno de liquidación técnico-económica** previa a facturar. Contrasta horas pactadas/reales vs. costos de terreno para obtener margen. | El sistema saltaba directo desde los Reports Diarios (Pestaña 6) a la Carátula de EDP Mandante (Paso 2), omitiendo el análisis de costos internos. | **Brecha 1 Resuelta:** Se formaliza el ITS como el **Paso 1 indispensable** del pipeline. El ITS es la auditoría interna; el EDP es la cuenta de cobro mandante. |
| **Identificación & Header** | • `FOLIO N° ITS-XXXX (v1.0)` con versionamiento.<br>• Selector de contexto: `[ Servicio Urbano / Servicio Rural ]`.<br>• Badge referencial: `Cotización #XXXX` / `OT XXXX`.<br>• Acciones: `Guardar Avances`, `Guardar y Volver`, `Descargar PDF`. | Solo existe el código general `GSP-XXXX-XXXX-XXX`. No existía folio correlativo ni selector de contexto. | **Brecha 2 Resuelta:** Se incorpora generación de `FOLIO ITS-XXXX` correlativo y selector de contexto operativo (`Urbano` vs `Rural`). |
| **Datos Generales & Asignación** | • Metadatos comerciales editables en vivo (Valor hora pactado, valor flete pactado).<br>• Subtabla de asignación con Pills de rol: `OPERADOR` vs `OPERADOR EXTERNO`, `RIGGER` vs `RIGGER EXTERNO`.<br>• Botones de V°B° por campo. | Los datos comerciales y de recursos existen en `tpry_proyecto` y `tpry_rel_*`, pero dispersos entre Pestaña 1 y Pestaña C. | **Brecha 3 Resuelta:** Se consolida una tarjeta resumen en cabecera del ITS con toggle rápido para recursos propios vs. subcontratados/externos. |
| **Control de Flota y Horas** | • Tabla cronológica multi-día.<br>• Selector `TIPO SERVICIO` (8 opciones).<br>• Salida, Llegada, Término, Retorno.<br>• Paso rápido de Colación (`▼ 01:00 ▲`).<br>• `HRS REALES` vs `HRS REPORT` (editable en ámbar).<br>• **Ocultar/Tachar fila** (descarte para no facturar sin borrar registro).<br>• Subtotales por patente. | Los datos reales existen en `tedp_reporte_avance` (PWA con firmas Canvas y GPS), pero no se volcaban en una grilla de liquidación editable. | **Gran Ventaja GSP:** No se digita a mano; **se auto-puebla desde los Reports validados en terreno**, permitiendo al analista ajustar `HRS REPORT` o tachar/ocultar filas con 1 clic. |
| **Costos Operacionales (Contabilidad)** | **8 categorías dinámicas independientes:**<br>1. Viático Alimentación<br>2. Peajes y TAG<br>3. Pensiones y Alojamiento (desglose: Desayuno, Almuerzo, Cena, Cama, Traslado)<br>4. Personal Externo (con N° OC)<br>5. Pago Feriados y Bonos<br>6. Subcontratación Flete (con N° OC)<br>7. Gastos Extraordinarios<br>8. Costo Valor Hora Operador ($\text{Tarifa Maestra} \times \text{Hrs}$). | Spec 27 (`tedp_costos_servicio`) solo contemplaba 6 categorías genéricas (`COMBUSTIBLE`, `VIATICOS`, etc.). | **Brecha 4 Resuelta:** Se adopta el modelo contable completo de **8 categorías de Jorge**, incluyendo el desglose pormenorizado de pensiones y el costo de horas de operador. |
| **Balance Económico (P&L)** | Consola en 2 paneles:<br>• Financiero: Venta vs Costos, Utilidad Bruta ($) y Margen % reactivos.<br>• Observaciones: Textarea con botones de 1-clic `[ Urbano ]` y `[ Rural ]` + modal de edición. | No existía cálculo de utilidad interna ni margen real en tiempo real ni plantillas de observación. | **Brecha 5 Resuelta:** Se implementa la consola con tarjetas reactivas de P&L y el inyector de plantillas de texto `[ Urbano ]` / `[ Rural ]`. |
| **Firmas y Trazabilidad** | Triple firma interna en pie de documento:<br>1. `ELABORADO POR`<br>2. `APROBADO POR`<br>3. `RECIBIDO POR (CONTABILIDAD)` | Solo existía `usuario_cierre_id` al momento de facturar. | **Brecha 6 Resuelta:** Se incorpora el bloque de triple visto bueno interno (Daniela / Richard / Maritza). |
| **Salida Documental** | Generación de informe PDF de auditoría interna (`ITS-XXXX.pdf`). | Solo generaba PDF de Cotización, Carátula EDP y Dossier. | **Brecha 7 Resuelta:** Se implementa la plantilla PDF oficial de ITS para control de gestión de Gerencia. |

---

## 1. 📌 Resumen Ejecutivo y Propósito de Negocio

El **Informe de Término de Servicio (ITS)** es el instrumento oficial interno de Grúas San Pablo para:
1. **Auditar el cumplimiento operativo:** Cotejar los reportes de terreno (PWA) contra lo cotizado y programado.
2. **Imputar todos los costos directos reales:** Registrar gastos de viáticos, peajes, pensiones, personal externo, feriados, subcontrataciones y costo de horas operador asignadas a la OT.
3. **Calcular la rentabilidad real inmediata:** Producir el balance de **Utilidad Bruta ($)** y **Margen Operacional (%)** del servicio antes de emitir cobro alguno.
4. **Alimentar el Paso 2 (EDP Mandante):** Una vez aprobado internamente el ITS, los datos de horas facturables y fletes fluyen automáticamente hacia la Carátula de Estado de Pago (Spec 38).

---

## 2. 🔄 Flujo Operativo y Ubicación en el Pipeline

El ITS corresponde al **Paso 1** de la Subpestaña 7 (`GestorOportunidades.vue`):

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│               PIPELINE DE VALORIZACIÓN, LIQUIDACIÓN Y FACTURACIÓN (SUBPESTAÑA 7)       │
└────────────────────────────────────────────────────────────────────────────────────────┘
                                             │
  PASO ①: ITS (INFORME DE TÉRMINO DE SERVICIO - SPEC 46) ◄── [ESTE MÓDULO]
  ┌──────────────────────────────────────────────────────────────────────────────────────┐
  │  • Auto-población de jornadas desde reports validados PWA (Spec 34).                 │
  │  • Ajuste de Hrs Report facturables y opción de tachar/ocultar filas.                │
  │  • Imputación de Costos Directos en 8 tablas dinámicas.                              │
  │  • Balance Financiero en vivo: Venta Neta vs Costo Directo ➔ Utilidad Bruta & Margen.│
  │  • Plantillas de Observación de 1-clic: [ Urbano ] / [ Rural ].                      │
  │  • Triple V°B° interno: Elaborado ➔ Aprobado ➔ Recibido Contabilidad.                │
  │  • Salida: PDF Oficial ITS para Gerencia y pase expedito al Paso 2.                  │
  └─────────────────────────────────────────┬────────────────────────────────────────────┘
                                             │ (Datos Validados)
                                             ▼
  PASO ②: EDP MANDANTE (SPEC 38) ──► PASO ③: RESPALDO OC ──► PASO ④: FACTURACIÓN DTE
```

### 2.1. Gobernanza de Estados Preliminares ITS vs. Cierre Operativo de OT (`REQ-1206` / `INV-CIERRE-02` & `INV-CIERRE-03`)
- **Naturaleza Puramente Analítica de los Estados Preliminares:** Los estados preliminares del ITS (`BORRADOR`, `BORRADOR_INCREMENTAL`, `EN_CORRECCION`, `EN_REVISION_OPERACIONES` y `EN_REVISION_CONTABILIDAD`) cumplen una función estrictamente analítica de auditoría interna de costos, jornadas y márgenes operacionales (`P&L`), y **jamás** alteran ni promueven `tpry_proyecto.id_proyecto_estado = 5` (`SPEC-020` `INV-CIERRE-02`).
- **Exclusividad de la Firma FES Paso 3 (`CONCLUIDO`) como Vía B de Cierre Operativo:** En el circuito de firmas FES (`POST /api/operaciones/its/firmar-paso` / `firmarFesITS`), ni el guardado de borradores, ni la firma del Paso 1, ni la firma del Paso 2 (`EN_REVISION_CONTABILIDAD`) cierran la OT. **Exclusivamente** la firma electrónica FES del **Paso 3 (`orden === 3`, `estado_its = 'CONCLUIDO'`)** constituye la **Vía B de Cierre Operativo** (`SPEC-020` `INV-CIERRE-03`), promoviendo la OT a `id_proyecto_estado = 6`, cerrando viajes pendientes en `tequ_log_desplazamiento` y activando `candado_costos_its` (`SPEC-046` §10.2). Si una OT debe cerrarse operativamente antes de concluir el ITS, debe ejecutarse la **Vía A** (`POST /api/proyectos/:id/cerrar-operacion`).

---

## 3. 🖥️ Especificación Detallada de la Interfaz (`ModalITS.vue`)

El componente modal se despliega al presionar el botón `[ 📄 Generar / Editar Informe Término de Servicio (ITS) ]` en el Paso 1 de la Subpestaña 7.

### 3.1. Cabecera (Header) y Acciones Globales
- **Identificadores:**
  - Logotipo institucional de Grúas San Pablo / Arriendos San Pablo.
  - Título central: `INFORME TÉRMINO DE SERVICIO`.
  - Selector de Contexto: Dropdown con opciones `[ Servicio Urbano ]` y `[ Servicio Rural ]`.
  - Folio y Versión: Badge `FOLIO N° ITS-{ID_PROYECTO}-{CORRELATIVO} (v1.0)` (formato monoespaciado).
  - Referencia de Origen: Badges interactivos vinculados `Cotización #{COD_COTIZACION}` y `OT #{CODI_PROYECTO}`.
- **Barra de Acciones Globales:**
  - `[ 💾 Guardar Avances ]`: Guarda los cambios en `json_field->'its_v1'` sin cerrar la vista.
  - `[ 💾 Guardar y Volver ]`: Guarda y cierra el modal retornando a la Subpestaña 7.
  - `[ 🖨️ Descargar PDF ITS ]`: Genera y abre el informe oficial formateado para impresión o archivo.
  - `[ ✕ ]`: Cierre de la vista modal (advierte si hay cambios sin guardar).

### 3.2. Sección 1: Datos del Servicio Integral (Metadatos & Asignación)
- **Bloque A - Parámetros Comerciales:**
  - `Cliente` y `RUT Cliente` (solo lectura).
  - `Empresa Facturadora` (ej. Grúas San Pablo SpA / Bestmaq SpA) y `Ejecutivo Comercial`.
  - `Fechas del Servicio` (Inicio y Término real) y `Comuna / Ciudad de la Obra`.
  - `Horas Mínimas Pactadas` (extraídas de las líneas de la cotización comercial).
  - `Valor Hora Pactado ($/hr)`: Input editable en vivo con formato moneda CLP.
  - `Valor Flete / Traslado ($)`: Input editable en vivo con formato moneda CLP.
- **Bloque B - Subtabla de Asignación de Recursos:**
  - Lista los equipos involucrados (Patente, Modelo, Capacidad Tonelaje).
  - Muestra tripulación asignada con selector de tipo Pill:
    - Operador: `[ OPERADOR PROPIO ]` (Azul) vs `[ OPERADOR EXTERNO ]` (Púrpura).
    - Rigger: `[ RIGGER PROPIO ]` (Azul) vs `[ RIGGER EXTERNO ]` (Púrpura).
  - Checkmarks individuales de `V°B°` para auditoría visual.

### 3.3. Sección 2: Control de Flota y Validación de Horas (Jornadas de Terreno)
Grilla cronológica multi-día alimentada automáticamente desde `sch_leangsp.tedp_reporte_avance`:
- **Columnas:**
  1. `FECHA`: Fecha de la faena (`DD/MM/YYYY`).
  2. `N° OT`: Código de la orden de trabajo.
  3. `TIPO SERVICIO`: Selector desplegable con 8 categorías canónicas:
     - `Hora`
     - `Mensual`
     - `Fijo`
     - `Flete Ida y Retorno`
     - `Flete Solo Ida`
     - `Flete Solo Retorno`
     - `Visita Terreno`
     - `Interno`
  4. `PATENTE`: Equipo que operó la jornada.
  5. `SALIDA`, `LLEGADA`, `TÉRMINO`, `RETORNO`: Inputs de tiempo militar (`HH:MM`).
  6. `COLACIÓN`: Selector de paso rápido en bloques de 30 minutos (`▼ 01:00 ▲` / `30m`, `45m`, `60m`, `90m`).
  7. `HRS REALES`: Cálculo automático neto:
     $$\text{Hrs Reales} = (\text{Hora Término} - \text{Hora Llegada}) - \text{Colación}$$
  8. `HRS REPORT`: Horas facturables efectivas. Precargadas desde el report firmado del cliente. Si el analista edita este valor, se resalta con fondo ámbar (`bg-amber-500/20 text-amber-300`).
  9. `N° REPORT`: Correlativo del reporte físico o token del report digital.
  10. `V°B°`: Checkbox de conciliación del analista.
  11. `ACCIONES`:
      - `[ + Fila ]`: Inserta una jornada o ajuste extraordinario.
      - `[ 👁️ Ocultar / Mostrar ]`: Permite **tachar/ocultar la fila** (`class="row-oculta line-through opacity-55"`). Las filas ocultas se excluyen del cálculo de horas facturables sin perder el registro histórico de faena.
- **Totales de Sección:**
  - Subtotales agrupados por patente (`TOTAL PATENTE: XX.X hrs`).
  - Badge general destacado: `Total Horas Report Facturables: XX.X hrs`.

### 3.4. Sección 3: Planilla de Costos Operacionales Directos (Las 9 Categorías Canónicas)
Compuesta por 9 categorías dinámicas con auditoría individual, soporte de comprobantes fotográficos y persistencia en `sch_leangsp.tits_costo_operacional`:

1. **Combustible en Ruta y Faena:**
   - **Traza Multiestanque Independiente:** Cada estanque se gestiona por separado sin ocultamiento, permitiendo trazabilidad física exacta:
     * *Estanque Chasis (Traslado):* Consumo de motor de desplazamiento en ruta.
     * *Estanque Superestructura (Grúa Telescópica):* Consumo del motor superior o toma de fuerza en maniobras de izaje.
     * *Auxiliar / Bidón Faena:* Cargas de bidón o equipos menores de apoyo.
   - **Restricción Estricta de Patentes:** El selector desplegable de patentes muestra **única y exclusivamente las patentes y equipos asignados a la OT**. Queda prohibido imputar combustible a patentes ajenas.
   - **Comprobante Fotográfico / Voucher Copec:** Cada registro permite adjuntar imagen de la boleta/voucher Copec, desplegando de inmediato una miniatura visible en la celda con zoom interactivo (lightbox).
   - **Sincronización PWA Offline-First:** Las cargas ejecutadas en ruta mediante la PWA de conductores se sincronizan automáticamente con origen `🛰️ PWA`, odómetro de carga y voucher respaldado.
   - **Costo Único:** El costo total de combustible se audita como una sola cifra consolidada en el balance.

2. **Gastos de Movilización (Pasajes / Uber / Taxi / Transfer):**
   - **Restricción Estricta de Personal:** Solo pueden imputarse gastos al **personal y tripulación asignada a la OT** (Operador, Rigger, Conductor escolta).
   - **Desplegable de Tipo de Movilización:** `Uber / Taxi`, `Pasaje Bus Interurbano`, `Pasaje Aéreo`, `Transfer Aeropuerto/Terminal`, `Otro Gasto de Traslado`.
   - **Comprobante Fotográfico:** Soporte de miniatura y visor ampliado de boletas y vouchers de transporte.

3. **Peajes y TAG de Ruta:**
   - Columnas: `Fecha`, `Patente` (restringida a equipos asignados), `N° Comprobante`, `Personal`, `Detalle / Ruta`, `Comprobante Fotográfico`, `Monto ($)`.

4. **Pensiones y Alojamiento Faena (Alimentación Consolidada):**
   - **Eliminación de la Categoría "Alimentación":** Los viáticos de alimentación quedan extirpados como categoría independiente y se gestionan íntegramente dentro de Pensiones (Desayuno, Almuerzo, Cena).
   - **Condiciones Comerciales CRM Predefinidas e Inmutables:** Los ítems de pensión se precargan directamente desde las condiciones comerciales pactadas en la cotización comercial (`crm_v1` / `tits_informe_termino.crm_pensiones`):
     * Desayuno: `[ A cargo GSP ]` o `[ A cargo Mandante ]`
     * Almuerzo: `[ A cargo GSP ]` o `[ A cargo Mandante ]`
     * Cena: `[ A cargo GSP ]` o `[ A cargo Mandante ]`
     * Alojamiento: `[ A cargo GSP ]` o `[ A cargo Mandante ]`
     * Traslado Interno: `[ A cargo GSP ]` o `[ A cargo Mandante ]`
   - **Inmutabilidad en ITS:** No son seleccionables ni alterables por el analista en la fila del ITS; vienen predefinidos contractualmente.
   - **Regla Financiera en el Balance P&L:** Los montos marcados como *A cargo del Mandante* se auditan y documentan en la tabla y en el reporte final, pero **NO se restan de la Utilidad Bruta de GSP** (no merman la rentabilidad del servicio).

5. **Personal Externo / Riggers de Apoyo:**
   - Columnas: `Fecha`, `N° OC Cabecera`, `Personal`, `Detalle / Función`, `Monto ($)`.

6. **Pago Feriados y Bonos:**
   - Columnas: `Fecha`, `Personal Asignado`, `Detalle / Concepto`, `Monto ($)`.

7. **Subcontratación Flete Externo:**
   - Columnas: `Fecha`, `N° OC Cabecera`, `Proveedor / Detalle Flete`, `Monto ($)`.

8. **Gastos Extraordinarios:**
   - Columnas: `Fecha`, `Detalle del Gasto` (Vulcanización, Insumos menores, Faena), `Monto ($)`.

9. **Costo Valor Hora Operador:**
   - Columnas: `Fecha`, `Patente`, `Operador`, `Valor Hora ($)`, `Horas Report`, `Total Costo Operador ($)`.
   - Cálculo multiplicativo: $\text{Valor Hora} \times \text{Horas Report}$.

---

### 3.5. Sección 4: Consola de Resultado Económico (P&L) y Observaciones

#### Panel Izquierdo: Balance Financiero (Venta vs. Costos)
- **Ingresos Facturables (Venta Neta):**
  - Subtotal Horas Trabajadas ($\text{Valor Hora} \times \text{Horas Report}$).
  - Subtotal Fletes Pactados.
  - Total Venta Neta (Base 100%).
- **Costos Directos de Terreno:**
  - Desglose consolidado de las 9 categorías oficiales.
  - Total Costos Operacionales Directos.
- **Resultado Operacional:**
  - **Utilidad Bruta ($):** $\text{Venta Neta} - \text{Total Costos Directos GSP}$.
  - **Margen Operacional (%):** $(\text{Utilidad Bruta} / \text{Venta Neta}) \times 100$.

#### Panel Derecho: Observaciones con Inyección de Plantillas
- Botones de 1-clic: `[ 🏢 Urbano ]` y `[ 🚜 Rural ]`.
- Textarea amplio para auditoría final y observaciones de liquidación.

#### Regla de Interfaz Web (`ModalITS.vue`): Exclusión de Widget de Triple Firma
- **La vista web del ITS NO contiene botones interactivos ni cajas de Triple Firma FES.**
- El modal es una **consola operativa de auditoría y cálculo**. La validación y aprobación formal se rige mediante el documento PDF oficial emitido y el flujo de estados gobernado por Spec 47.

#### Regla Terminológica e Iconográfica Inviolable:
- **PROHIBICIÓN TOTAL DE ICONOS DE GRÚAS TORRE / CONSTRUCCIÓN (`🏗️`):** Grúas San Pablo opera única y exclusivamente con **Grúas Telescópicas Móviles de Alto Tonelaje**. Queda prohibido el uso de emojis, figuras o terminología asociada a grúas pluma de edificación habitacional. Toda referencia en UI y reportes utiliza denominación industrial precisa (*Grúa Telescópica*, *Superestructura*, *Chasis*).

---

## 4. 🧮 Motor de Cálculo Reactivo y Fórmulas Matemáticas

Cualquier cambio en la grilla de horas, tarifas o tablas de costos dispara reactivamente el recálculo sin latencia:

$$\text{Ingreso Horas} = \text{Tarifa Hora Pactada} \times \sum \text{Hrs Report}_{\text{filas activas}}$$

$$\text{Ingreso Fletes} = \sum \text{Valores Flete Pactados}$$

$$\text{Total Ingresos Facturables} = \text{Ingreso Horas} + \text{Ingreso Fletes}$$

$$\text{Total Costos} = \sum_{k=1}^{9} \text{Subtotal Categoría}_k$$

$$\text{Utilidad Bruta} = \text{Total Ingresos Facturables} - \text{Total Costos}$$

$$\text{Margen \%} = \begin{cases} \left( \dfrac{\text{Utilidad Bruta}}{\text{Total Ingresos Facturables}} \right) \times 100 & \text{si Total Ingresos} > 0 \\ 0.0 & \text{si Total Ingresos} \le 0 \end{cases}$$

### Persistencia Debounced (Guardado Fluido)
Las modificaciones en inputs de texto o montos utilizan un temporizador diferido (`debounce` de 400ms) para persistir en backend y `localStorage`, evitando congelamiento del cursor y llamadas HTTP redundantes.

---

## 5. 🗄️ Modelo de Datos y Persistencia Relacional PostgreSQL (sch_leangsp)

Para asegurar integridad referencial, consistencia contable y auditoría estricta de costos y utilidades, toda la persistencia del ITS se estructura en **3 tablas relacionales normalizadas** en el esquema `sch_leangsp`:

### 5.1. Cabecera del ITS: `sch_leangsp.tits_informe_termino`
```sql
CREATE TABLE IF NOT EXISTS sch_leangsp.tits_informe_termino (
    id_its BIGSERIAL PRIMARY KEY,
    id_proyecto INT NOT NULL REFERENCES sch_leangsp.tpry_proyecto(id_proyecto) ON DELETE RESTRICT,
    folio_its VARCHAR(50) NOT NULL UNIQUE, -- ej: 'ITS-2608-001'
    version INT NOT NULL DEFAULT 1,
    tipo_contexto VARCHAR(20) NOT NULL CHECK (tipo_contexto IN ('URBANO', 'RURAL')),
    
    -- Tarifas comerciales pactadas de liquidación
    horas_minimas_pactadas NUMERIC(6, 2) NOT NULL DEFAULT 8.00,
    valor_hora_pactado NUMERIC(14, 2) NOT NULL DEFAULT 0,
    valor_flete_pactado NUMERIC(14, 2) NOT NULL DEFAULT 0,
    
    -- Balance Económico Consolidado (Auditoría Financiera)
    total_horas_report NUMERIC(8, 2) NOT NULL DEFAULT 0,
    total_ingresos_horas NUMERIC(14, 2) NOT NULL DEFAULT 0,
    total_ingresos_fletes NUMERIC(14, 2) NOT NULL DEFAULT 0,
    total_ingresos_facturables NUMERIC(14, 2) NOT NULL DEFAULT 0,
    total_costos_operacionales NUMERIC(14, 2) NOT NULL DEFAULT 0,
    utilidad_bruta NUMERIC(14, 2) NOT NULL DEFAULT 0,
    margen_porcentaje NUMERIC(6, 2) NOT NULL DEFAULT 0,
    
    -- Observaciones y Plantilla
    plantilla_tipo VARCHAR(20) DEFAULT 'URBANO' CHECK (plantilla_tipo IN ('URBANO', 'RURAL', 'PERSONALIZADA')),
    observaciones TEXT,
    
    -- Máquina de Estados & Triple Firma Interna
    estado_its VARCHAR(30) NOT NULL DEFAULT 'BORRADOR' 
        CHECK (estado_its IN ('BORRADOR', 'ELABORADO', 'APROBADO_OPERACIONES', 'RECIBIDO_CONTABILIDAD')),
    
    id_user_elaborado INT REFERENCES sch_leangsp.tsec_users(id_user),
    fecha_elaborado TIMESTAMP WITH TIME ZONE,
    
    id_user_aprobado INT REFERENCES sch_leangsp.tsec_users(id_user),
    fecha_aprobado TIMESTAMP WITH TIME ZONE,
    
    id_user_recibido INT REFERENCES sch_leangsp.tsec_users(id_user),
    fecha_recibido TIMESTAMP WITH TIME ZONE,
    
    fecha_creacion TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    fecha_actualizacion TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_tits_informe_proy ON sch_leangsp.tits_informe_termino(id_proyecto);
CREATE INDEX IF NOT EXISTS idx_tits_informe_folio ON sch_leangsp.tits_informe_termino(folio_its);
CREATE INDEX IF NOT EXISTS idx_tits_informe_estado ON sch_leangsp.tits_informe_termino(estado_its);
```

### 5.2. Control de Flota y Detalle de Jornadas: `sch_leangsp.tits_jornada_detalle`
```sql
CREATE TABLE IF NOT EXISTS sch_leangsp.tits_jornada_detalle (
    id_jornada BIGSERIAL PRIMARY KEY,
    id_its BIGINT NOT NULL REFERENCES sch_leangsp.tits_informe_termino(id_its) ON DELETE CASCADE,
    id_reporte_avance BIGINT REFERENCES sch_leangsp.tedp_reporte_avance(id_reporte_avance) ON DELETE SET NULL,
    
    fecha DATE NOT NULL,
    numero_ot VARCHAR(50) NOT NULL,
    id_equipo INT REFERENCES sch_leangsp.tequ_equipo(id_equipo),
    patente VARCHAR(20) NOT NULL,
    
    tipo_servicio VARCHAR(30) NOT NULL CHECK (
        tipo_servicio IN ('Hora', 'Mensual', 'Fijo', 'Flete Ida y Retorno', 'Flete Solo Ida', 'Flete Solo Retorno', 'Visita Terreno', 'Interno')
    ),
    
    hora_salida TIME,
    hora_llegada TIME,
    hora_termino TIME,
    hora_retorno TIME,
    colacion_minutos INT NOT NULL DEFAULT 60,
    
    horas_reales NUMERIC(5, 2) NOT NULL DEFAULT 0,
    horas_report NUMERIC(5, 2) NOT NULL DEFAULT 0, -- Horas facturables aprobadas
    numero_report VARCHAR(50),                     -- Token digital o correlativo físico
    
    es_oculta BOOLEAN NOT NULL DEFAULT FALSE,       -- TRUE si se tachó/excluyó del cobro
    vb_conciliado BOOLEAN NOT NULL DEFAULT FALSE,
    orden INT NOT NULL DEFAULT 0,
    
    fecha_registro TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_tits_jornada_its ON sch_leangsp.tits_jornada_detalle(id_its);
CREATE INDEX IF NOT EXISTS idx_tits_jornada_rep ON sch_leangsp.tits_jornada_detalle(id_reporte_avance);
CREATE INDEX IF NOT EXISTS idx_tits_jornada_fec ON sch_leangsp.tits_jornada_detalle(fecha, patente);
```

### 5.3. Costos Operacionales Directos (Las 9 Categorías Canónicas): `sch_leangsp.tits_costo_operacional`
```sql
CREATE TABLE IF NOT EXISTS sch_leangsp.tits_costo_operacional (
    id_costo_item BIGSERIAL PRIMARY KEY,
    id_its BIGINT NOT NULL REFERENCES sch_leangsp.tits_informe_termino(id_its) ON DELETE CASCADE,
    
    categoria VARCHAR(30) NOT NULL CHECK (
        categoria IN (
            'COMBUSTIBLE',
            'MOVILIZACION',
            'PEAJES', 
            'PENSIONES', 
            'PERSONAL_EXTERNO', 
            'FERIADOS', 
            'SUBCONTRATO_FLETE', 
            'GASTOS_EXTRA', 
            'COSTO_HORA_OPERADOR'
        )
    ),
    
    fecha DATE NOT NULL,
    id_personal INT REFERENCES sch_leangsp.tsec_users(id_user),
    nombre_personal VARCHAR(150),
    id_equipo INT REFERENCES sch_leangsp.tequ_equipo(id_equipo),
    patente VARCHAR(20),
    
    -- Combustible Multi-Estanque (Grúas Telescópicas)
    tipo_estanque VARCHAR(50) CHECK (tipo_estanque IN ('PRINCIPAL_CHASIS', 'SUPERESTRUCTURA_GRUA', 'AUXILIAR_BIDON')),
    
    -- Trazabilidad Contable y Respaldo OC
    numero_oc VARCHAR(50),
    concepto_detalle TEXT NOT NULL,
    ruta_detalle VARCHAR(255),
    
    -- Tipo de liquidación y montos
    tipo_calculo VARCHAR(20) DEFAULT 'MONTO_DIRECTO' CHECK (tipo_calculo IN ('MONTO_DIRECTO', 'HORA_OPERADOR', 'DESGLOSE_PENSION')),
    cantidad_unidades NUMERIC(8, 2) NOT NULL DEFAULT 1,
    precio_unitario NUMERIC(14, 2) NOT NULL DEFAULT 0,
    monto_total NUMERIC(14, 2) NOT NULL DEFAULT 0,            -- Costo imputable a GSP (afecta P&L)
    monto_total_cliente NUMERIC(14, 2) NOT NULL DEFAULT 0,    -- Costo a cargo de Mandante (auditable, no afecta P&L GSP)
    
    -- Desglose Específico para Categoría PENSIONES
    monto_desayuno NUMERIC(12, 2) DEFAULT 0,
    monto_almuerzo NUMERIC(12, 2) DEFAULT 0,
    monto_cena NUMERIC(12, 2) DEFAULT 0,
    monto_alojamiento NUMERIC(12, 2) DEFAULT 0,
    monto_traslado NUMERIC(12, 2) DEFAULT 0,
    
    -- Respaldo de Comprobante / Voucher / Fotografía
    archivo_comprobante_url TEXT,
    id_archivo_comprobante INT REFERENCES sch_leangsp.tfmg_archivo(id_archivo),
    origen_registro VARCHAR(30) DEFAULT 'MANUAL',             -- 'MANUAL' o 'PWA_CONVOY'
    
    fecha_registro TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_tits_costo_its ON sch_leangsp.tits_costo_operacional(id_its);
CREATE INDEX IF NOT EXISTS idx_tits_costo_cat ON sch_leangsp.tits_costo_operacional(id_its, categoria);
CREATE INDEX IF NOT EXISTS idx_tits_costo_fecha ON sch_leangsp.tits_costo_operacional(fecha);
CREATE INDEX IF NOT EXISTS idx_tits_costo_oc ON sch_leangsp.tits_costo_operacional(numero_oc);
CREATE INDEX IF NOT EXISTS idx_tits_costo_pat ON sch_leangsp.tits_costo_operacional(patente);
```

---

## 6. 🔌 Especificación de Endpoints Backend

### 6.1. `GET /api/operaciones/its/:id_proyecto`
- **Propósito:** Consulta relacional de la cabecera `tits_informe_termino`, sus jornadas `tits_jornada_detalle` y costos `tits_costo_operacional`. Si no existe ITS previo, auto-inicializa la cabecera e importa las jornadas desde `tedp_reporte_avance`.
- **Respuesta:**
```json
{
  "success": true,
  "data": {
    "its": { "id_its": 1, "folio_its": "ITS-2608-001", "tipo_contexto": "RURAL", "utilidad_bruta": 1100000, "margen_porcentaje": 73.33 },
    "jornadas": [ ... ],
    "costos": {
      "alimentacion": [ ... ],
      "peajes": [ ... ],
      "pensiones": [ ... ],
      "personal_externo": [ ... ],
      "feriados": [ ... ],
      "subcontratacion_flete": [ ... ],
      "gastos_extraordinarios": [ ... ],
      "costo_hora_operador": [ ... ]
    }
  }
}
```

### 6.2. `POST /api/operaciones/its/guardar`
- **Propósito:** Actualiza de forma transaccional (`BEGIN ... COMMIT`) la cabecera, sincroniza las filas de jornadas y las 8 categorías de costos.
- **Body:** `{ id_proyecto, cabecera, jornadas, costos }`.
- **Respuesta:** `{ success: true, message: 'ITS guardado exitosamente en base de datos relacional', folio_its }`.

### 6.3. `POST /api/operaciones/its/firmar-paso`
- **Propósito:** Registra relacionalmente el paso de firma electrónica FES en el flujo de 3 pasos (`BORRADOR` / `EN_CORRECCION` $\to$ Paso 1 `EN_REVISION_OPERACIONES` $\to$ Paso 2 `EN_REVISION_CONTABILIDAD` $\to$ Paso 3 `CONCLUIDO`, o devolución a `EN_CORRECCION`).
- **Regla de Impacto sobre la OT (`REQ-1206` / `INV-CIERRE-02` & `INV-CIERRE-03`):**
  - Los estados preliminares (`BORRADOR`, `EN_CORRECCION`, `EN_REVISION_OPERACIONES`, `EN_REVISION_CONTABILIDAD`) son puramente analíticos de costos y márgenes; **jamás** modifican `tpry_proyecto.id_proyecto_estado = 5`.
  - **Exclusivamente** al completarse la firma FES del **Paso 3 (`orden === 3`, `estado_its = 'CONCLUIDO'`)**, se ejecuta la **Vía B de Cierre Operativo**, promoviendo `tpry_proyecto.id_proyecto_estado = 6` (si seguía en `5`), cerrando viajes pendientes (`FINALIZADO`) y sellando `candado_costos_its`.

### 6.4. `GET /api/operaciones/its/:id_proyecto/pdf`
- **Propósito:** Genera y transmite el PDF oficial del ITS utilizando Puppeteer con el layout institucional de Grúas San Pablo, consultando directamente las tablas relacionales.

---

## 7. 🧪 Matriz de Verificación y Criterios de Aceptación QA (Gherkin)

```gherkin
Feature: Liquidación Técnico-Económica del Servicio (Informe de Término de Servicio - ITS)
  Como Analista de Operaciones y Jefa de Contabilidad
  Quiero liquidar las horas reales trabajadas y contrastarlas contra los costos directos de faena
  Para conocer la utilidad real del servicio antes de emitir el Estado de Pago al mandante

  Scenario: QA-ITS-01 Auto-población de jornadas desde reports validados
    Given que la OT "GSP-2608-4851-030" tiene 2 reports diarios validados en terreno en Pestaña 6
    When el Analista abre el modal "Informe Término de Servicio (ITS)"
    Then la tabla de jornadas debe mostrar automáticamente 2 filas con fecha, patente, horarios y horas report
    And el subtotal de horas facturables debe ser la suma de los reports activos

  Scenario: QA-ITS-02 Ocultamiento/Tachado de jornada sin eliminar historial
    Given que una jornada de grúa no pudo operar por lluvia y se acordó no cobrar al cliente
    When el Analista presiona el botón "Ocultar Fila" en dicha jornada
    Then la fila debe mostrarse tachada con badge "OCULTA" y estilo atenuado
    And las horas de esa fila deben restarse de inmediato del "Total Horas Report Facturables"
    And los datos originales no deben borrarse de la base de datos

  Scenario: QA-ITS-03 Cálculo reactivo en vivo de Utilidad Bruta y Margen %
    Given que el total de ingresos facturables es $1.500.000
    When el Analista ingresa $150.000 en Peajes y $250.000 en Pensiones
    Then el Total de Costos Operacionales debe actualizarse a $400.000 en tiempo real
    And la Utilidad Bruta debe reflejar exactamente $1.100.000 en color verde esmeralda
    And el Margen % debe mostrar 73.33% sin recargar la página

  Scenario: QA-ITS-04 Inyección de plantillas de observación de 1-clic
    Given que el campo de observaciones se encuentra vacío
    When el usuario presiona el botón "[ Urbano ]"
    Then el textarea debe poblarse instantáneamente con la estructura de observaciones urbanas
    And el sistema debe auto-guardar en diferido (debounce 400ms)

  Scenario: QA-ITS-05 Flujo de triple firma interna
    Given que el ITS ha sido completado por Daniela Soto
    When Richard Sepúlveda presiona "Aprobar ITS"
    Then el estado de firma del ITS pasa a "APROBADO_OPERACIONES"
    And se habilita la recepción formal para Maritza Seguel en Contabilidad
    And el Paso 2 (EDP Mandante) recibe el balance de horas para generar la Carátula Oficial
```

---

## 8. 🔗 Extensiones Evolutivas y Especificaciones Complementarias del Dominio ITS

1. **[SPEC-078](file:///d:/SGajardo/Google%20Drive/Antigravity/Gr%C3%BAas%20San%20Pablo/Propuesta%20Gesti%C3%B3n%20Operaci%C3%B3n%20Gr%C3%BAas/.agents/specs/78_its_final_viaticos_alimentacion_y_resumen_ejecutivo_costos_spec.md):** Marcador Urbano/Rural, columnas `HRS SERVICIO` y `HRS VIÁTICOS` (puerta a puerta), formato reloj `HH:mm` y cuadro resumen ejecutivo de costos.
2. **[SPEC-115](file:///d:/SGajardo/Google%20Drive/Antigravity/Gr%C3%BAas%20San%20Pablo/Propuesta%20Gesti%C3%B3n%20Operaci%C3%B3n%20Gr%C3%BAas/.agents/specs/115_resolucion_piso_minimo_mensual_reports_e_its_spec.md):** Eliminación de imposición de 8.0 horas diarias en servicios mensuales (`HRS_MES`).
3. **[SPEC-116](file:///d:/SGajardo/Google%20Drive/Antigravity/Gr%C3%BAas%20San%20Pablo/Propuesta%20Gesti%C3%B3n%20Operaci%C3%B3n%20Gr%C3%BAas/.agents/specs/116_flujo_aprobacion_its_modo_revision_ejecutiva_spec.md) & [SPEC-122](file:///d:/SGajardo/Google%20Drive/Antigravity/Gr%C3%BAas%20San%20Pablo/Propuesta%20Gesti%C3%B3n%20Operaci%C3%B3n%20Gr%C3%BAas/.agents/specs/122_reestructuracion_layout_y_visor_pdf_modal_its_spec.md):** Modo de Revisión Ejecutiva (Paso 2 Operaciones y Paso 3 Contabilidad) en layout de 2 paneles con visor PDF amplio y consola lateral de decisión FES.
4. **[SPEC-117](file:///d:/SGajardo/Google%20Drive/Antigravity/Gr%C3%BAas%20San%20Pablo/Propuesta%20Gesti%C3%B3n%20Operaci%C3%B3n%20Gr%C3%BAas/.agents/specs/117_viaticos_personal_rer_rigger_its_spec.md):** Liquidación automática de viáticos de alimentación para personal Rigger / RER.
5. **[SPEC-120](file:///d:/SGajardo/Google%20Drive/Antigravity/Gr%C3%BAas%20San%20Pablo/Propuesta%20Gesti%C3%B3n%20Operaci%C3%B3n%20Gr%C3%BAas/.agents/specs/120_normalizacion_costos_directos_y_eliminacion_reactiva_seccion3_its_spec.md):** Normalización de claves de categorías de costos directos y eliminación reactiva en Sección 3.
6. **[SPEC-121](file:///d:/SGajardo/Google%20Drive/Antigravity/Gr%C3%BAas%20San%20Pablo/Propuesta%20Gesti%C3%B3n%20Operaci%C3%B3n%20Gr%C3%BAas/.agents/specs/121_reimplementacion_its_transicion_con_viaticos_y_datos_produccion_spec.md):** Cuadro resumen de los 10 puntos conceptuales (incluyendo partidas en `$0`) e historial cronológico de rechazos FES.
7. **[SPEC-125](file:///d:/SGajardo/Google%20Drive/Antigravity/Gr%C3%BAas%20San%20Pablo/Propuesta%20Gesti%C3%B3n%20Operaci%C3%B3n%20Gr%C3%BAas/.agents/specs/125_its_servicios_valor_fijo_registro_viaje_y_glosas_operacionales_spec.md):** Gobernanza integral para servicios a Valor Fijo (Suma Alzada sin mínimo de horas ni líneas fantasma de Rigger a `$0`), regla determinista de despliegue de flota (exclusivamente vehículos motorizados con Report Diario o Registro de Viaje, excluyendo semirremolques sin motor), campos `tipo_viaje` y `comentario_viaje` en Registros de Viaje, persistencia simultánea de `tipo_movilizacion — ruta_detalle`, condición editable de movimiento diario en viáticos de alimentación, preservación del rol `RIGGER` (`$0` sueldo fijo) y formato reloj `hh:mm`.

---

## 9. 🔓 `REQ-1202` (27-Nov-2026): Edición Manual Libre Integral de ITS, Servicios Híbridos Multi-Ítem y Paridad Matemática 100% (`Web = BD = PDF = EDP`)

> **Origen Contractual:** [Minuta Reunión 27-Nov-2026 (Jorge Ponce & Sergio Gajardo)](file:///d:/SGajardo/Google%20Drive/Antigravity/Gr%C3%BAas%20San%20Pablo/Propuesta%20Gesti%C3%B3n%20Operaci%C3%B3n%20Gr%C3%BAas/antecedentes_reuniones/reuniones/2026-11-27_edicion_libre_its_y_sincronizacion_edp.md). Reemplaza toda restricción previa de exclusión binaria `Hora vs Valor Fijo` o reseteo forzoso a `$0` en filas de camiones/viajes/traslados.

### 9.1. Eslabón 1 — Captura en Interfaz Web (`ModalITS.vue`) y Gobernanza RBAC
1. **Roles Autorizados para Edición Libre (mientras `estado_its !== 'CONCLUIDO'`):**
   - **Control de Gestión / PMO:** Yiara Mendoza (`controlflota@arriendosanpablo.cl`, `GSP_PMO`, `id_user = 65`).
   - **Jefatura de Operaciones:** Jorge Ponce (`jponce@arriendosanpablo.cl`, `OPERACIONES`).
   - **Contabilidad y Tesorería:** Maritza Seguel / Pamela Seguel (`mseguel@`, `pamela`, `GSP_CONTA`).
   - **Administración:** Sergio Gajardo (`sgajardoc@`, `ADMIN`, `id_rol = 1`).
   - Si el ITS se encuentra en Paso 2 o Paso 3 de revisión ejecutiva (visor PDF lateral), los roles autorizados disponen de un botón **`[ ✏️ Editar Datos del ITS ]`** en la barra superior que conmuta al formulario editable completo para corregir montos/glosas y regenerar el PDF en caliente antes de firmar FES.
2. **Sección 1 — Parámetros Comerciales Simultáneos y Subtabla Editable de Equipos:**
   - Se elimina el `v-if="esServicioValorFijo"` excluyente en las tarjetas superiores: se muestran **simultáneamente** los 4 inputs editables:
     1. `Horas Mínimas Pactadas (hrs)`
     2. `Valor Hora Pactado ($/hr)`
     3. `Valor Servicio Fijo / Suma Alzada ($)` (`its.valor_fijo_pactado`)
     4. `Valor Flete / Traslado ($)` (`its.valor_flete_pactado`)
   - **Subtabla Editable de Recursos y Equipos (`equiposEditables`):** Debajo de los parámetros comerciales, la lista de equipos permite **editar en línea, agregar (`+ Agregar Equipo / Recurso`) y eliminar filas** con los campos: `Patente`, `Equipo / Subcategoría`, `Glosa Comercial`, `Hrs Mínimas` (texto libre ej. `8 HORAS DIARIAS` o `VALOR FIJO`), `Valor Hora / Monto ($)` y `Personal y Cargo Asignado`, reflejándose 1:1 en la tabla `1. DATOS DEL SERVICIO INTEGRAL` del PDF oficial.
3. **Sección 2 — Edición Libre Fila a Fila en Jornadas, Camiones y Fletes (Cero Reseteo a `$0`):**
   - **Selector `tipo_servicio` ampliado en UI:** Incluye `'Hora'`, `'Mensual'`, `'Valor Fijo'`, `'Camión / Apoyo'`, `'Traslado'`, `'Flete Ida y Retorno'`, `'Flete Solo Ida'`, `'Flete Solo Retorno'`, `'Registro de Viaje'`, `'Visita Terreno'`, `'Interno'`, más un input opcional compacto `glosa_fila` (ej. *"Movimiento contenedores"*, *"Camión plano apoyo"*) visible debajo del selector.
   - **Columna `Subtotal ($)` Editable Directamente:** Se reemplaza el texto estático `{{ formatMoneda(j.subtotal) }}` por un `<input type="number" v-model.number="j.subtotal" @input="onSubtotalManualInput(j)" />`.
   - **Erradicación Total de Sobreescrituras Destructivas en `recalcularTotales()` y `calcularHorasReales(j)`:**
     - **PROHIBIDO** ejecutar `j.tarifa_hora = 0; j.subtotal = 0;` cuando `tipo_servicio` sea `'Registro de Viaje'`, `'Traslado'` o `'Camión / Apoyo'`. Si el usuario ingresa `$200.000` en un camión o viaje, ese monto se conserva intacto.
     - **PROHIBIDO** poner `j.subtotal = 0` en la 2ª o $N$-ésima fila cuando exista `valor_fijo_pactado > 0`. Cada fila conserva su propio `j.subtotal` (`j.subtotal_manual ? Number(j.subtotal) : Math.round(hrs * tarifa)` para filas por hora, o `Number(j.subtotal ?? j.tarifa_hora ?? 0)` para filas fijas/fletes/camiones).
4. **Sección 4 — Cuadro `A. Resumen de Ingresos Totales (Venta)` con 3 Bolsas Exactas (Suma = `100.0%`):**
   - Muestra exactamente las **3 líneas canónicas** (idénticas al PDF):
     1. **`1. Ingresos Horas / Operación Equipos ($)`** (`its.total_ingresos_horas`)
     2. **`2. Ingreso por Servicio / Valor Fijo ($)`** (`its.total_ingresos_fijo`)
     3. **`3. Ingreso por Fletes / Traslados ($)`** (`its.total_ingresos_fletes`)
   - **Regla de Clasificación Automática por Fila Activa (`!j.es_oculta`):**
     - Filas con `tipo_servicio` en `['Flete Ida y Retorno', 'Flete Solo Ida', 'Flete Solo Retorno', 'Traslado']` $\to$ suman a **`total_ingresos_fletes`** (si la suma de filas de flete es `0` y no se ocultaron fletes explícitamente, usa `valor_flete_pactado` salvo override manual).
     - Filas con `tipo_servicio` en `['Valor Fijo', 'Fijo']` $\to$ suman a **`total_ingresos_fijo`** (si no hay filas marcadas como `Valor Fijo` pero `its.valor_fijo_pactado > 0`, usa `its.valor_fijo_pactado` salvo override manual).
     - Resto de filas operativas con cobro (`'Hora'`, `'Mensual'`, `'Camión / Apoyo'`, `'Registro de Viaje'` con cobro $> 0$, `'Visita Terreno'`) $\to$ suman a **`total_ingresos_horas`**.
   - **Override Manual Directo en Resumen:** Incluye un toggle **`[ ✏️ Ajustar montos de resumen manualmente ]`** que habilita inputs numéricos directos sobre las 3 bolsas (`ingreso_horas_manual`, `ingreso_fijo_manual`, `ingreso_fletes_manual`).
   - **Invariante Inquebrantable de Cuadratura (`INV-ITS-100PCT`):**
     $$\text{total\_ingresos\_facturables} = \text{total\_ingresos\_horas} + \text{total\_ingresos\_fijo} + \text{total\_ingresos\_fletes}$$
     Jamás una bolsa puede contener montos de otra ni sumar más de `100.0%` en porcentajes sobre venta.

### 9.2. Eslabón 2 y 3 — Contrato API y Persistencia Segura en PostgreSQL (`itsController.js`)
1. **Persistencia Sin Riesgo de Violación `CHECK` (`23514`) ni DDL:**
   - En `POST /api/operaciones/its/guardar` (`itsController.guardarITS`):
     - Se guarda en `tits_informe_termino.categorias_sin_costo` (columna `JSONB` existente en `sch_leangsp` y `sch_leangsp_prod`) el nodo estructurado **`edicion_libre_v1`**:
       ```json
       {
         "modo_edicion_libre": true,
         "es_valor_fijo": false,
         "valor_fijo_pactado": 250000,
         "total_ingresos_horas": 200000,
         "total_ingresos_fijo": 250000,
         "total_ingresos_fletes": 200000,
         "resumen_manual_activo": false,
         "equipos_override": [ ... ],
         "lineas_edp_sugeridas": [ ... ],
         "jornadas_meta": [
           {
             "orden": 1,
             "tipo_servicio_ui": "Camión / Apoyo",
             "glosa_fila": "Camión plano traslado apoyo",
             "tarifa_manual": true,
             "subtotal_manual": true,
             "subtotal_exacto": 200000,
             "tipo_viaje": "IDA Y VUELTA",
             "comentario_viaje": "",
             "conductor_nombre": "OMAR FUENTES",
             "operador_nombre": ""
           }
         ]
       }
       ```
     - Al insertar en `tits_jornada_detalle`, la columna física `tipo_servicio` mapea `'Camión / Apoyo'` $\to$ `'Hora'` (o `'Valor Fijo'` si no es horario) dentro de los valores permitidos por el `CHECK` de PostgreSQL, mientras que `tipo_servicio_ui`, `glosa_fila` y `subtotal_exacto` se restauran íntegramente desde `edicion_libre_v1.jornadas_meta` por `orden`.
     - En `tits_informe_termino`, `total_ingresos_horas` almacena `total_ingresos_horas` (o `horas + fijo` solo como respaldo legacy, pero `edicion_libre_v1.total_ingresos_horas` y `edicion_libre_v1.total_ingresos_fijo` gobiernan con precisión exacta), `total_ingresos_fletes` almacena la bolsa 3 y `total_ingresos_facturables` almacena la suma exacta de las 3 bolsas.
2. **Prohibición de Sobreescritura al Recargar (`GET /api/operaciones/its/:id_proyecto`):**
   - En `itsController.getITS` (líneas `1104-1283` y `1457-1516`):
     - **REGLA DE ORO:** Cuando `yaGuardadoEnBD === true` (y especialmente si existe `its.categorias_sin_costo?.edicion_libre_v1`), **`getITS` TIENE ESTRICTAMENTE PROHIBIDO**:
       1. Sobreescribir `j.tarifa_hora` o `j.subtotal` con valores de `crm_v1` o `valorFijoPactado`.
       2. Ejecutar el bucle destructivo `if (esValorFijoComercial ...)` que forzaba `j.tipo_servicio = 'Valor Fijo'; j.tarifa_hora = 0; j.subtotal = 0;` en las filas guardadas.
       3. Recalcular y pisar `its.total_ingresos_horas`, `its.total_ingresos_fijo`, `its.total_ingresos_fletes` o `its.total_ingresos_facturables` ignorando lo guardado por el usuario en la BD.
     - Si `edicion_libre_v1.equipos_override` contiene elementos, `asignaciones.equipos` retorna `equipos_override` tal cual fue editado por el usuario.

### 9.3. Eslabón 4 y 5 — Paridad Visual y Matemática en Consola Web y PDF Oficial (`itsPdfService.js`)
1. En `itsPdfService.js` (`buildItsHtml`):
   - **Sección 1 (Tabla de Equipos):** Si `its?.categorias_sin_costo?.edicion_libre_v1?.equipos_override?.length > 0`, renderiza exactamente esas filas editadas (`patente`, `subcategoria`, `glosa_comercial`, `horas_minimas`, `valor_hora_display`, `ots_asociadas`, `personal_tripulacion`) sin filtrar ni alterar textos. En la barra amarilla superior muestra `VALOR SERVICIO FIJO: $X` y `VALOR FLETE / TRASLADO: $Y` desde `its`.
   - **Sección 2 (Tabla de Jornadas):** Muestra `j.tipo_servicio_ui || j.tipo_servicio` más `j.glosa_fila` (si existe, en subtítulo compacto bajo el tipo de servicio).
   - **Sección 4 (`A. RESUMEN DE INGRESOS TOTALES (VENTA)`):**
     - Lee directamente de `edicion_libre_v1` (o campos homologados de `its`):
       - `ingresoHoras = Number(edLibre?.total_ingresos_horas ?? its?.total_ingresos_horas ?? 0)`
       - `ingresoFijo = Number(edLibre?.total_ingresos_fijo ?? (its?.es_valor_fijo ? 0 : 0))` *(sin volver a sumar `valorFijo` de `crm_v1` cuando ya está contenido o editado)*
       - `ingresoFletes = Number(edLibre?.total_ingresos_fletes ?? its?.total_ingresos_fletes ?? 0)`
       - `totalVenta = ingresoHoras + ingresoFijo + ingresoFletes`
     - Renderiza siempre las 3 filas (`1. Ingresos Horas / Equipos`, `2. Ingreso por Servicio Fijo`, `3. Ingreso por Fletes / Traslados`) garantizando que la suma de montos sea `totalVenta` y la suma de porcentajes sea exactamente **`100.0%`** (cero duplicidad `>100%`).


---

## 10. 👥 `REQ-1203` (28-Nov-2026): Paridad 1:1 de Dotación Completa en PDF Oficial ITS, Folio Canónico de Reports y Sincronización Transaccional desde Doble Candado RRHH

### 10.1. Invariante `INV-ITS-TRIPULACION-COMPLETA` (Paridad Modal Web = PDF Oficial en Personal Asignado)
1. **Eslabón 1 — Captura y Visualización en UI (`ModalITS.vue`):**
   - La franja `Recursos Asignados en Faena` muestra `asignaciones.equipos` y la totalidad de `asignaciones.personal` (operadores titulares, operadores de relevo, conductores de apoyo, riggers y personal agregado manualmente por PMO).
2. **Eslabón 2 y 3 — Contrato API y Consolidación Relacional (`itsController.js`):**
   - En `getITS` (`GET /api/operaciones/its/:id_proyecto`), `guardarITS` (`POST /api/operaciones/its/guardar`) y `generarPdfITS` (`GET /api/operaciones/its/:id_proyecto/pdf`):
     - **Queda terminantemente prohibido** usar variables escalares singulares (`let operadorNombre = ''`, `let conductorNombre = ''`, `let riggerNombre = ''`) ni búsquedas `.find(...)` que descarten al 2° o $N$-ésimo operador/conductor/rigger cuando un equipo tuvo relevo o múltiples operadores asignados (ej. casos `OT GSP-2611-00061` con `HARDY CARES` + `OSVALDO BALBOA` + `DIEGO OPAZO`, y `OT GSP-2611-00088` con `HUMBERTO CONTRERAS` + `NICOLAS CEBALLOS` + `DIEGO OPAZO`).
     - Se recolectan mediante `.filter(...)` (deduplicados por `id_user` y nombre normalizado) **todos** los operadores, conductores y riggers asociados a cada equipo desde `reports`, `tequ_log_desplazamiento`, `tpry_rel_persona` y `personal_manual_v1`.
     - **Regla de Cero Huérfanos de Dotación:** Cualquier integrante presente en `asignaciones.personal` que no haya quedado asociado a una patente específica se anexa automáticamente a la tripulación de la unidad principal (o fila de dotación general de faena si es servicio solo-personal), garantizando que **100% de los nombres visibles en el Modal ITS viajen al payload del PDF**.
3. **Eslabón 4 y 5 — Salida en PDF Oficial (`itsPdfService.js`) y Folio Canónico de Report (`INV-13`):**
   - En `itsPdfService.js` (`buildItsHtml`), la columna `PERSONAL Y CARGO ASIGNADO` de la Sección 1 renderiza la lista completa deduplicada `NOMBRE COMPLETO (CARGO)` de todos los integrantes de `asignaciones.personal` vinculados al equipo/faena, sin truncar a 1 persona por cargo.
   - En la Sección 2 (`CONTROL DE FLOTA Y VALIDACIÓN DE HORAS`), la columna `N° REPORT` muestra exclusivamente el folio canónico único **`REP-{codi_proyecto}-D{dia_correlativo}`** (definido en `SPEC-088 INV-13`), erradicando formatos `REG-{id}-D{dia}-{rand}` o `DOC-FIS-{id}`.

### 10.2. Recepción Transaccional de Ajustes RRHH desde Report Diario y `candado_costos_its` (`SPEC-088 INV-14`)
1. **Sincronización Automática Report Diario $\to$ ITS Abierto:**
   - Mientras el ITS de la OT **no** se encuentre cerrado definitivamente por Contabilidad (`estado_its NOT IN ('CONCLUIDO', 'APROBADO', 'RECIBIDO_CONTABILIDAD')`), todo ajuste de horas faena/flete de operador o viáticos de alimentación firmado con PIN FES en la Sección 3 de `ModalVisorReport.vue` propaga transaccionalmente los nuevos montos hacia el ITS activo de la OT (`tits_jornada_detalle` / `tits_costo_operacional` / recálculo de `total_costos_operacionales`, `utilidad_bruta` y `margen_porcentaje` en `tits_informe_termino`), manteniendo cuadratura inmediata para Contabilidad y RRHH.
2. **Activación del Candado de Costos (`candado_costos_its`):**
   - Una vez que Contabilidad aprueba/cierra el Hito 3 del ITS (`estado_its IN ('CONCLUIDO', 'APROBADO', 'RECIBIDO_CONTABILIDAD')`), quedan bloqueadas tanto la edición del ITS como la edición de la Sección 3 RRHH/Viáticos de todos los Reports Diarios de esa OT (`HTTP 409 INMUTABILIDAD_COSTOS_ITS`).

---

## 11. 🏨 `REQ-1207` (30-Nov-2026): Desglose Contable Dual de Pensiones y Alojamiento en ITS y PDF Oficial (Costo Propio GSP vs. Gasto Reembolsable Mandante / Passthrough) — `INV-PEN-01..05`

- **Caso Operacional de Origen:** `CASO-20261130-03` — OT `GSP-2611-00006` (`id_proyecto = 35`, Mandante: **CONSTRUCTORA INARCO S.A.**, Folio: `ITS-GSP-2611-00006-001 (v1)`, Orden de Compra Proveedor: `OC-994`, 40 registros diarios de pensión para `JOSE SOTO` y `ALFONSO MALDONADO`).
- **Estado:** APROBADO PARA EJECUCIÓN EN DEV
- **Alcance Estricto de Componentes Autorizados (Instancia Única):**
  1. `ejecucion/backend_remoto/src/controllers/itsController.js`
  2. `ejecucion/backend_remoto/src/services/itsPdfService.js`
  3. `ejecucion/frontend/src/components/Operaciones/ModalITS.vue`
  4. Gobernanza de Release & Backlog: `Gestión/tareas.md`, `RELEASE_LOG.md`, `ejecucion/frontend/package.json`, `ejecucion/backend_remoto/package.json`, `sch_leangsp.tcfg_backlog` y `sch_leangsp.tcfg_releases`.
- **Componentes Estrictamente Excluidos (Prohibido Modificar):**
  - `ejecucion/backend_remoto/src/controllers/estadoPagoController.js`
  - `ejecucion/frontend/src/components/Operaciones/ModalCaratulaEDP.vue`
  - `ejecucion/backend_remoto/src/controllers/dashboardEjecutivoController.js`
  - Variables `.env.production` durante desarrollo en DEV.

---

### 11.1. Diagnóstico Forense y Causa Raíz

En contratos industriales donde la cotización comercial CRM estipula que las pensiones son **`CLIENTE` ("A cargo Mandante")**, GSP gestiona operativamente el servicio emitiendo una Orden de Compra propia al hotel/proveedor (ej. `OC-994` por $2.800.000 para Inarco), pagando dicho monto como mandato de pago para su posterior recupero/reembolso ante el cliente.

1. **En Frontend (`ModalITS.vue`):**
   - `recalcularPension(it)` evaluaba `esGsp(key)` (`=== 'SAN_PABLO'`). Al detectar `'CLIENTE'`, enviaba los $70.000 a `it.monto_total_cliente` y fijaba `it.monto_total = 0`.
   - La cabecera sumaba solo `it.monto_total`, mostrando **`PENSIONES — SUBTOTAL: $ 0`** pese a existir 40 registros en la tabla.
   - La grilla no tenía `<tfoot>` de sumatorias por columna y el resumen financiero B mostraba `4. Pensiones y Alojamiento: $ 0 (0.0%)`.
2. **En Backend PDF (`itsPdfService.js`):**
   - `getRowAmount(r)` leía `r.monto_total`. Como era `0`, `filterCostRows` descartaba todas las filas (`pensionRows = []`).
   - El bloque `⬢ PENSIONES Y ALOJAMIENTO FAENA` no se renderizaba y la línea 4 del resumen salía `$0 (0.0%)`, eliminando la trazabilidad de la `OC-994`.
3. **En Backend Controlador (`itsController.js`):**
   - `getITS` no hidrataba `monto_total_gsp`, `monto_total_cliente` ni `monto_egreso_terreno` en `costos.pensiones`.
   - `obtenerPdfITS` no inyectaba explícitamente `crm_pensiones` al invocar `itsPdfService.generarPdfITS(...)`.

---

### 11.2. Invariantes de Dominio y Contabilidad (SSOT)

- **`INV-PEN-01` (Pureza del Costo Propio GSP y Protección del Margen):** `tits_costo_operacional.monto_total` (para `PENSIONES`) almacena exclusivamente el Costo Propio Neto asumido por GSP (`monto_total_gsp`). En consecuencia, `total_costos_operacionales`, `utilidad_bruta` y `margen_porcentaje` reflejan siempre la rentabilidad operacional pura de la grúa, sin castigos artificiales por gastos reembolsables mandante.
- **`INV-PEN-02` (Clasificación Determinista y Soporte `MONTO_DIRECTO`):** Sea `crmPensiones = proyecto.json_field?.crm_v1?.pensiones || proyecto.json_field?.crm_v1?.snapshot_comercial?.pensiones || {}`. Para cada sub-concepto $k \in \{\text{desayuno}, \text{almuerzo}, \text{cena}, \text{alojamiento}, \text{traslado}\}$, es Cargo Mandante si `UPPER(TRIM(crmPensiones[k + '_costeado'])) IN ('CLIENTE', 'MANDANTE')`; caso contrario es Cargo GSP. Si los 5 sub-campos son 0 y proviene de Compras (`tipo_calculo = 'MONTO_DIRECTO'`) con monto $> 0$, si todas las claves definidas en CRM son mandante, se clasifica en `monto_total_cliente`; caso contrario en `monto_total_gsp`. Siempre: $\text{monto\_egreso\_terreno} = \text{monto\_total\_gsp} + \text{monto\_total\_cliente}$.
- **`INV-PEN-03` (Prohibición de Supresión en PDF Oficial):** En `itsPdfService.js`, una fila de pensión es visible y computable si y solo si `monto_egreso_terreno > 0` (`monto_total_gsp > 0` o `monto_total_cliente > 0`). Queda prohibido filtrar evaluando solo `monto_total > 0`.
- **`INV-PEN-04` (Paridad Visual y Cuadratura Exacta 1:1):** En Web y PDF se exponen y cuadran al peso entero: 1) Pensiones Cargo GSP ($\sum \text{gsp}$), 2) Pensiones a Reembolsar Mandante ($\sum \text{cliente}$ con N° OC), 3) Total Egresos Pensión Terreno ($\sum \text{egreso}$), y 4) Total Egresos Desembolsados Terreno (Global OT).
- **`INV-PEN-05` (Retrocompatibilidad Instantánea "Cero Parches"):** El cálculo dual opera tanto al persistir como en tiempo de lectura (`getITS` y `generarPdfITS`), garantizando que todo ITS histórico en base de datos despliegue inmediatamente los montos duales correctos sin exigir re-digitación.

---

### 11.3. Especificación Técnica por Componente

#### 1. Backend (`itsController.js`)
- **Helper puro `calcularDesgloseFilaPension(row, crmPensiones)`:** Calcula `monto_total_gsp`, `monto_total_cliente` y `monto_egreso_terreno` según `crmPensiones` con soporte para desglose o `MONTO_DIRECTO`.
- **`sincronizarReportConIts`:** Aplica `calcularDesgloseFilaPension` sobre el registro diario, asignando `monto_total = desglose.monto_total_gsp`.
- **`obtenerItsPorProyecto` (`getITS`):** Resuelve `crmPensionesProyecto`, hidrata `monto_total_gsp`, `monto_total_cliente`, `monto_egreso_terreno` y `monto_total` en cada ítem de `costos.pensiones`, calcula `resumen_pensiones` (`total_gsp`, `total_mandante_reembolsable`, `total_egreso_terreno`, `ocs`) y los incluye en el payload `data` de respuesta junto con `crm_pensiones`.
- **`guardarITS`:** En el bucle de ítems, si `map.key === 'pensiones'`, recalcula el desglose dual, persiste `montoTot = desgPen.monto_total_gsp`, añade metadata `<!--AUDIT:{"monto_total_gsp":...,"monto_total_cliente":...,"monto_egreso_terreno":...}-->` en `concepto_detalle`, y asegura que `tits_informe_termino.total_costos_operacionales` sume exclusivamente costos propios GSP.
- **`obtenerPdfITS`:** Inyecta explícitamente `crm_pensiones` y `resumen_pensiones` en el objeto de datos pasado a `itsPdfService.generarPdfITS(...)`.

#### 2. Generador PDF (`itsPdfService.js`)
- **Resolución Dual:** Helper `calcularPensionRowPdf(r)` y filtro `pensionRows = filter(r => r._pen.egreso > 0)`.
- **Acumuladores:** `totPensionGsp`, `totPensionMandante`, `totPensionEgresoTerreno`, `totPension = totPensionGsp` y consolidación deduplicada de `ocPensionTexto`.
- **Bloque `⬢ PENSIONES Y ALOJAMIENTO FAENA`:** Badge `N° OC`, indicadores superiores `Costo GSP`, badge esmeralda `Reembolsable Mandante: $X` y `Total Egresos Terreno`. Columnas duales `Costo GSP ($)` y `Mandante ($)` con sub-etiquetas `(GSP)` / `(Mandante)` en comidas/alojamiento, más `<tfoot>` con sumatoria total por columna.
- **Cuadro Resumen B:** Ítem 4 muestra `Pensiones y Alojamiento (Cargo GSP): $totPensionGsp`. Si `totPensionMandante > 0`, concatena sub-fila `↳ Pensiones a Reembolsar Mandante (OC): $totPensionMandante (Reembolsable)` y al pie agrega filas de conciliación de desembolsos: `GASTOS REEMBOLSABLES MANDANTE` y `TOTAL EGRESOS DESEMBOLSADOS TERRENO`.

#### 3. Frontend Web (`ModalITS.vue`)
- **Hidratación y `recalcularPension`:** Fallback robusto a `crm_pensiones`, helper `esCargoMandantePension`, asignación de `monto_total_gsp`, `monto_total_cliente`, `monto_egreso_terreno` e `it.monto_total = totalGsp`.
- **Propiedades `computed`:** `subtotalPensionesGsp`, `subtotalPensionesMandante`, `subtotalPensionesEgresoTotal`, `ocsPensionesResumen` y `totalesColumnasPensiones`.
- **Cabecera Sección 3:** Desglose triple en pestaña activa: `Costo GSP: $X` · `Reembolsable Mandante (OC): $Y` · `Total Egresos Terreno: $Z`.
- **Grilla de Pensiones:** `<tfoot v-if="costos.pensiones.length > 0">` totalizando las 7 columnas de montos y nota explicativa esmeralda cuando hay reembolsable.
- **Resumen Financiero B y Revisión FES:** Desglose subordinado en ítem 4 y líneas de totalización de desembolsos de terreno tanto en el cuadro B como en la tarjeta lateral de firmas FES.

---

### 11.4. Mandato "Cero Parches": Auditoría SQL en Base de Datos

```sql
SELECT
  it.id_its, it.id_proyecto, p.codi_proyecto, it.folio_its, it.estado_its,
  COUNT(c.id_costo_item) AS filas_pension,
  SUM(COALESCE(c.monto_desayuno, 0) + COALESCE(c.monto_almuerzo, 0) + COALESCE(c.monto_cena, 0) + COALESCE(c.monto_alojamiento, 0) + COALESCE(c.monto_traslado, 0)) AS suma_desglose,
  SUM(COALESCE(c.monto_total, 0)) AS suma_monto_total_bd,
  STRING_AGG(DISTINCT COALESCE(c.numero_oc, ''), ', ') AS ocs,
  p.json_field->'crm_v1'->'pensiones' AS crm_pensiones
FROM tits_costo_operacional c
JOIN tits_informe_termino it ON it.id_its = c.id_its
JOIN tpry_proyecto p ON p.id_proyecto = it.id_proyecto
WHERE UPPER(c.categoria) = 'PENSIONES'
GROUP BY it.id_its, it.id_proyecto, p.codi_proyecto, it.folio_its, it.estado_its, p.json_field
ORDER BY it.id_its DESC;
```
Verificar que ningún registro con pensiones a cargo del mandante tenga inflado erróneamente `tits_informe_termino.total_costos_operacionales`. Si existen inconsistencias históricas, respaldar en `_bkp_req1207_pensiones` y sanear en bloque.

---

### 11.5. Matriz de Certificación QA E2E (`qa-business-specialist`)

- **TC-01 (Pensión 100% Reembolsable Mandante — Caso Inarco OT 35 / OC-994):** Cabecera Sección 3 con desglose triple, `<tfoot>` cuadrado, Cuadro B Web/PDF con `Costo GSP: $0 (0.0%)`, sub-fila `↳ Pensiones a Reembolsar Mandante (OC-994): $2.800.000` y `TOTAL EGRESOS DESEMBOLSADOS TERRENO`. Bloque en PDF oficial completo (`pdftotext` certifica presencia de `OC-994`, `JOSE SOTO`, `ALFONSO MALDONADO`). Cero distorsión en margen de la grúa.
- **TC-02 (Pensión 100% Costo GSP `SAN_PABLO`):** Suma directa a `total_costos_operacionales`, impacto normal en margen, PDF sin filas de reembolso.
- **TC-03 (Condición Mixta / OC `MONTO_DIRECTO`):** Cuadratura exacta $GSP + Mandante = Egreso$ tras guardar, recargar (F5) y compilar PDF.
- **TC-04 (Hard Gate):** `build:dev` con 0 errores, HTTP 200 en API y PDF, sincronización en `tareas.md`, `package.json`, `RELEASE_LOG.md`, `tcfg_backlog` (`REQ-1207`) y `tcfg_releases`.

---

## 12. Hidratación Determinista de Ingresos RENTAL Corrido Sin Reports (`REQ-1209`)

1. **Principio de Hidratación sin Reports Comerciales:**
   - Cuando una OT pertenece a categoría `RENTAL` (`linea_servicio = 'RENTAL'` / `sin_operador = true`) y posee **`0` reports comerciales** (`es_reporte_interno = false`), el motor del ITS (`itsController.js` / `itsService.js`) **no** arroja ingreso `$0` ni exige regularizar jornadas. En su lugar, hidrata determinísticamente el ingreso por arriendo corrido a partir del período `[fecha_inicio, fecha_termino]` (en días corridos inclusivos $D$):
     - **`Valor Fijo Diario`:**
       $$\text{Ingreso}_{\text{diario}} = D \times \text{tarifa\_diaria}$$
       donde $D = \text{días corridos inclusivos}$.
     - **`Valor Fijo Mensual` (regla fija inmutable `1 mes = 30 días`):**
       $$\text{Ingreso}_{\text{mensual}} = \left\lfloor \frac{D}{30} \right\rfloor \times \text{tarifa\_mensual} + \text{round}\!\left((D \bmod 30) \times \frac{\text{tarifa\_mensual}}{30}\right)$$

2. **Los 5 Eslabones E2E (`REQ-1209` — ITS RENTAL):**
   - **Eslabón 1 — Captura en UI (`ModalITS.vue` / Subpestaña 7):**
     - Permite generar y visualizar el borrador ITS en OTs `RENTAL` aun con `0` reports comerciales, mostrando el desglose de días corridos inclusivos $D$, tarifa diaria o mensual (base 30 días) y traslados aplicables.
   - **Eslabón 2 — Contrato API (`GET /api/operaciones/its/:idProyecto`, `POST /api/operaciones/its/generar`):**
     - Calcula y retorna el ingreso hidratado de arriendo corrido usando las fórmulas deterministas de `Valor Fijo Diario` y `Valor Fijo Mensual`, ignorando reportes internos (`es_reporte_interno = true`).
   - **Eslabón 3 — Persistencia Relacional PostgreSQL (`tits_informe_termino`):**
     - Persiste `total_ingresos` y el resumen de arriendo corrido en `tits_informe_termino` sin requerir filas falsas en `tits_jornada_detalle` ni en `tedp_reporte_avance`.
   - **Eslabón 4 — Visualización Interna en Consola Web:**
     - En el visor ITS (Paso 1, Paso 2 Operaciones y Paso 3 Contabilidad), el Cuadro de Ingresos exhibe la línea de `Arriendo Corrido RENTAL (D días)` con su cálculo exacto y cuadratura contra costos operacionales reales.
   - **Eslabón 5 — Salida en Documentos Oficiales PDF / Correo (`itsPdfService.js`):**
     - El PDF oficial del ITS imprime el bloque de ingresos `RENTAL` con el período corrido, cantidad de días $D$, tarifa unitaria y subtotal calculado, sin tablas vacías de jornadas de operador.
     - **Invariante de Distinción Mensual por Hora vs. Mensual Suma Fija (`INV-ITS-MES-01`):** Tanto `itsController.js` como `itsPdfService.js` distinguen estrictamente:
       1. **`Horas Mes Minimas` (Bolsa Mensual con Operador):** Imprime en `HRS MÍNIMAS` el piso mensual real (`"${hrsMes} HORAS MENSUALES"`, ej. `180 HORAS MENSUALES`) y en `VALOR HORA` la tarifa horaria (`"$58.000 / HR"`).
       2. **`Valor Fijo Mensual` (Rental / Suma Fija Mensual sin bolsa horaria):** Imprime `"MODALIDAD MENSUAL (BASE 30D)"` y `"$X.XXX.XXX / MES"`.


---

## 13. Desacople de Cobros Fijos Adicionales vs. Valor Fijo del Principal — Etapa 1 (`REQ-1219`)

1. **Principio de Separación (Cero Contaminación Cruzada):**
   - `itsController.js`, `itsPdfService.js` y `ModalITS.vue` consumen `resumirParametrosComercialesOT(jsonField)` desde `clasificadorLineasComercialesService.js`.
   - `its.es_valor_fijo` es `true` **únicamente** cuando el elemento principal (`RAIZ`) está pactado a `VALOR_FIJO`. La existencia de personal por hora (`PERSONAL` en `HORA_EFECTIVA`/`HRS_DIA_MIN`) **jamás** apaga `es_valor_fijo` del equipo principal (Caso I9).
   - Recíprocamente, cuando el equipo principal es horario (`HRS_DIA_MIN` o `HRS_MES_MIN`) y coexisten adicionales en `VALOR_FIJO` (`Rigger`, `Canastillo`, `ACCESORIO`, `OTROS`), `ModalITS.vue` **jamás** promueve la OT a `esServicioValorFijo = true`.
2. **Paridad 1:1 API $\leftrightarrow$ Modal ITS $\leftrightarrow$ PDF ITS:**
   - La API expone explícitamente `valor_fijo_pactado` (equipo principal si es fijo, o suma de adicionales fijos para retrocompatibilidad de guardado), `valor_adicionales_fijos` y `lineas_adicionales_fijas[]` (respetando `calcularSubtotalNodo(l)` con `cantidad`).
   - El Modal ITS (`ModalITS.vue`) y el PDF oficial (`itsPdfService.js`) cuadran al peso los ingresos de: (1) Horas del principal, (2) Valor fijo del principal (si aplica), (3) Adicionales fijos y (4) Fletes/Traslados.
3. **Invariante `INV-ITS-SSOT-02` (`REQ-1220` — Ortogonalidad en Caso I8 y Persistencia en Borrador):**
   - `valor_fijo_principal` (solo nodo `RAIZ` en `VALOR_FIJO`) y `valor_adicionales_fijos` (nodos `PERSONAL`, `ACCESORIO`, `OTROS` en `VALOR_FIJO`) son **aditivos y ortogonales**.
   - En Caso `I8` (`Grúa VALOR_FIJO` + `Rigger/Canastillo VALOR_FIJO`), `total_ingresos_facturables = valor_fijo_principal + valor_adicionales_fijos + total_ingresos_fletes`.
   - Al guardar un ITS en `tits_informe_termino` (`guardarITS`), `categorias_sin_costo.snapshot_comercial_ssot` persiste `{ es_valor_fijo, valor_fijo_principal, valor_adicionales_fijos, valor_fijo_pactado, lineas_adicionales_fijas }` para que al reabrir (`obtenerITS` con `id_its != null`) ambos campos se rehidraten sin pérdida ni doble conteo.
   - En `itsPdfService.js`, cuando `esValorFijo === true`, `ingresoHoras = 0` (si no hay `edicion_libre_v1` con horas explícitas) e `ingresoFijo = valor_fijo_principal + valor_adicionales_fijos`, garantizando `ingresoHoras + ingresoFijo + ingresoFletes === totalVenta` sin duplicar `valor_fijo_principal`.

### 13.3. Vínculo Determinista por `uid_linea_comercial` (Prioridad 1) y Multimáquina Híbrida (`REQ-1230`)
1. **Prioridad #1 en `resolverLineaEquipoComercial` (`itsController.js`):**
   - `getITS` y la auto-inicialización de jornadas cargan `uid_linea_comercial` y `rol_nodo` desde `tpry_rel_equipo` (prefiriendo filas no `REEMPLAZADO`, y aceptando `REEMPLAZADO` como respaldo para jornadas históricas de relevo).
   - Al resolver la línea comercial para un `id_equipo`, la **Prioridad 1** es el emparejamiento exacto `uid_linea_comercial === linea._uid`. Solo cuando `uid_linea_comercial IS NULL` se cae a Prioridad 2 (`equipo_asignado_id`) y Prioridad 3 (`esCompatibleFamiliaEquipo`).
2. **Soporte Multimáquina Híbrida en Auto-Inicialización (`REQ-1230`):**
   - Cuando en una misma OT coexisten máquinas principales con distinta modalidad (ej. Grúa 1 en `Horas Diarias Minimas` + Grúa 2 en `Valor Fijo`), `esValorFijoComercial` global es `false`, pero toda jornada cuya línea resuelta `lEqInit` tenga `normalizarCodUnidad(lEqInit.unidad || lEqInit.unidad_cobro) === 'VALOR_FIJO'` se auto-inicializa como `tipo_servicio = 'Valor Fijo'`, `tarifa_hora = 0` e imputa el `subtotal` fijo **únicamente en la primera jornada de esa línea (`!fijosPorLineaAplicadosSet.has(uidLineaEq)`)** y `0` en las jornadas subsecuentes de esa misma línea fija, sumando dicho monto en `total_ingresos_horas` (o bolsa fija correspondiente) para cuadrar al peso en multimáquina híbrida.

---

## 14. Cierre Operativo de Servicios Bloqueados por `JORNADA_EN_CURSO` Huérfana y Trazabilidad 3 Firmas FES para Estándar REF (`REQ-1233`)

1. **Desbloqueo Gobernado de `Finalizar Servicio / Desmovilizar` (`GestorOportunidades.vue` + `proyectoModel.cerrarOperacionProyecto`):**
   - **Frontend (`jornadasAbiertasEnCurso`):** Excluir explícitamente reportes internos (`es_reporte_interno === true`) para guardar paridad con el auto-cierre interno del backend.
   - **Resolución Administrativa de Jornadas Huérfanas en PWA:** Cuando una OT (ej. servicios históricos como `260015`) permanezca bloqueada en Estado `5` por filas comerciales abiertas en `JORNADA_EN_CURSO` que nunca fueron cerradas en PWA, el modal de `Finalizar Servicio / Desmovilizar` permite a perfiles autorizados (`ADMIN`, `GSP_APROB`, `COORD` o Yiara Mendoza `id_user = 65`) marcar la confirmación explícita **"Anular / cerrar administrativamente jornadas abiertas en PWA sin término"** enviando `forzar_cierre_jornadas_abiertas: true` y `motivo_cierre_jornadas` (mín. 10 caracteres) a `POST /api/proyectos/:id/cerrar-operacion`.
   - **Backend (`proyectoModel.cerrarOperacionProyecto`):** Si `forzar_cierre_jornadas_abiertas === true` (y el usuario está autorizado), antes de pasar a Estado `6`, marca esas filas `JORNADA_EN_CURSO` sin horas/término como `estado_reporte = 'ANULADO'`, `estado_jornada = 'ANULADO'` (preservando traza de auditoría en `obs_validador` / `ajustes_analista`), evitando el bloqueo permanente `409 JORNADAS_ABIERTAS`.
2. **Trazabilidad de 3 Firmas FES para Pilar `I` (REF):**
   - El pilar `I` del estándar REF exige `estado_its = 'CONCLUIDO'` respaldado por firma de las 3 partes (`id_user_elaborado`, `id_user_aprobado`, `id_user_recibido` o los 3 pasos `APROBADO` en `tflw_flow_steps` cuando exista `id_flow`).

---

## 15. Reversión Controlada y Auditable de ITS (`DEV-17` / `REQ-1242` — `INV-ITS-REV-01..05`)

- **Estado:** ESPECIFICADO PARA EJECUCIÓN EN `DEV` (Rama `feature/etapa2a-vinculo-cotizador`).
- **Aprobación de Reglas de Negocio (Jorge Ponce — 10-Dic-2026):**
  1. **Rol Autorizado para Reversar:** **`SOLO ADMIN`** (exclusivamente perfil Administrador en `tsec_user_roles` / `tsec_roles`; se excluyen Gerencia, Contabilidad, Control de Gestión y Jefatura de Operaciones).
  2. **Desacople por Defecto con EDP:** **`CONFIRMADO`** (la reversa de ITS mantiene intacto el EDP por defecto cuando el ajuste es solo de costos internos/viáticos).
  3. **Canal de Notificación Automática:** **`SOLO CORREO`** (exclusivamente correo electrónico SMTP a Control de Gestión y Contabilidad con el motivo; **cero WhatsApp**).

---

### 15.1. Invariantes de Dominio (`INV-ITS-REV`)

- **`INV-ITS-REV-01` (RBAC Estricto `SOLO ADMIN` con JWT Criptográfico):**
  - Tanto en Frontend (`ModalITS.vue`) como en Backend (`POST /api/operaciones/its/:id_proyecto/reversar`), la acción está restringida única y exclusivamente a usuarios autenticados mediante `authMiddleware.verificarUsuarioJwtRequest(req, client)` que posean en base de datos `id_rol = 1` o `UPPER(TRIM(name_rol)) IN ('ADMIN', 'SUPER_ADMIN', 'ADMINISTRADOR', 'GSP_ADMIN')`.
  - Queda prohibido confiar en `req.body.id_user`, `x-user-id` o `jwt.decode` sin firma. Cualquier otro perfil autenticado recibe **`HTTP 403 Forbidden` (`code: 'SOLO_ADMIN_AUTORIZADO'`)**.
- **`INV-ITS-REV-02` (Condición de Estado, Desacople EDP por Defecto y Candado Tributario):**
  - La reversión controlada aplica únicamente cuando el ITS ya se encuentra cerrado en `UPPER(estado_its) IN ('CONCLUIDO', 'APROBADO', 'RECIBIDO_CONTABILIDAD')` (si aún está en Paso 2 o Paso 3 pendiente, opera la devolución estándar del circuito).
  - **Modo por Defecto (`afectar_edp = false` — Ajuste de Costos Internos):** Reabre únicamente el ITS a `EN_CORRECCION` (liberando `candado_costos_its` tanto en `ModalITS.vue` como en la Sección 3 RRHH/Viáticos de `ModalVisorReport.vue`) y **mantiene 100% intacto el EDP** (no altera líneas de cobro, firmas FES ni facturas del cliente, ni retrocede `tpry_proyecto.id_proyecto_estado` desde `6` o `7` hacia `5`).
  - **Modo con Afectación de Cobro (`afectar_edp = true`):** Solo permite reabrir simultáneamente a `BORRADOR` el/los EDP(s) activos `DE_COBRO` de la OT si **ninguno** posee Facturas DTE cargadas en `tedp_factura_dte` (ni folio ERP cerrado en `FACTURADO_CONFORME`). Si existe al menos `1` DTE asociado, el backend rechaza toda la transacción con **`HTTP 409 Conflict` (`code: 'EDP_CON_FACTURA_DTE'`)**.
  - Si la OT tenía `tpry_proyecto.archivado_biblioteca = true`, al reversar el ITS se actualiza `archivado_biblioteca = false` para que la OT reaparezca en las bandejas activas de Control de Gestión y Contabilidad hasta completar nuevamente los 4 pilares REF.
- **`INV-ITS-REV-03` (Inmutabilidad Histórica de Firmas FES + Reinicio Limpio 1 ➔ 2 ➔ 3):**
  - **Prohibición absoluta de `DELETE` sobre `tfes_signatures`:** Las 3 firmas FES previas del circuito concluido permanecen intactas en `tfes_signatures`.
  - Se inserta un nuevo evento en `tfes_signatures` con `aprueba_rechaza = 'REVERSA'`, `metodo_autenticacion = 'PIN_FES_ADMIN'` y `observaciones = '[REVERSA ADMIN] ' + motivo`, más un registro forense completo en la tabla relacional `tcfg_reversa_documento_log` (con `snapshot_firmas_prev` JSONB).
  - Se reabre `tflw_flows` (`flow_tmpl_fase = 'EN PROCESO'`, `fecha_cierre = NULL`), se reinician los pasos en `tflw_flow_steps` (Paso `1` ➔ `'PENDIENTE'`, Pasos `2` y `3` ➔ `'EN ESPERA'`, limpiando `st.id_fes = NULL` en los pasos activos sin tocar `tfes_signatures`), y en `tits_informe_termino` se actualiza `estado_its = 'EN_CORRECCION'`, `version = COALESCE(version, 1) + 1`, limpiando las columnas de firmantes activos (`id_user_elaborado = NULL`, `fecha_elaborado = NULL`, `id_user_aprobado = NULL`, `fecha_aprobado = NULL`, `id_user_recibido = NULL`, `fecha_recibido = NULL`, `codigo_validacion_fes = NULL`).
- **`INV-ITS-REV-04` (Edición Habilitada en `EN_CORRECCION` y Bloqueo Backend en `CONCLUIDO`):**
  - En `itsController.getITS` (líneas `1567` y `2800`), `EN_CORRECCION` se incluye junto a `BORRADOR` y `BORRADOR_INCREMENTAL` como estado editable abierto (respetando `yaGuardadoEnBD` y `yaGuardoCostosUsuario` para no sobrescribir montos editados por el analista, pero permitiendo reflejar ajustes de RRHH sincronizados desde Report Diario).
  - En `itsController.guardarITS`, si el ITS en BD se encuentra en `UPPER(estado_its) IN ('CONCLUIDO', 'APROBADO', 'RECIBIDO_CONTABILIDAD')`, rechaza cualquier intento de guardado directo con **`HTTP 409 Conflict` (`code: 'ITS_CONCLUIDO_INMUTABLE'`)**, exigiendo pasar previamente por la reversión controlada FES.
- **`INV-ITS-REV-05` (Notificación Exclusiva `SOLO CORREO`):**
  - Tras el `COMMIT` de la reversión, se despacha notificación **exclusivamente por correo electrónico** (`notificacionService.despacharEmailSmtp`, **cero WhatsApp**) a **Control de Gestión** (`id_user = 65` / `controlflota@arriendosanpablo.cl` + elaborador previo) y **Contabilidad** (`id_user = 61` / `mseguel@arriendosanpablo.cl` + receptor previo / roles `6, 33`), con copia (`cc`) al Administrador ejecutor, indicando folio ITS, código OT, cliente, estado anterior ➔ `EN_CORRECCION`, motivo íntegro, código FES de reversa y botón con Deep Link directo.

---

### 15.2. Checklist de los 5 Eslabones E2E (`DEV-17` — Parte ITS)

1. **Eslabón 1 — Captura en UI (`ModalITS.vue` & `GestorOportunidades.vue`):**
   - En `ModalITS.vue`, definir `esSoloAdminReversa` evaluando estrictamente membresía en `['ADMIN', 'SUPER_ADMIN', 'ADMINISTRADOR', 'GSP_ADMIN']` sobre `usuarioActual.roles` / `name_rol` / `id_rol === 1`.
   - Cuando `esSoloAdminReversa && ['CONCLUIDO', 'APROBADO', 'RECIBIDO_CONTABILIDAD'].includes(String(its.estado_its || '').toUpperCase())` (**independiente** de `props.readonly`, dado que `GestorOportunidades.vue:3949` pasa `:readonly="itsEstadoActual === 'CONCLUIDO'"`), renderizar el botón **`[ ⏪ Reversar ITS a Corrección ]`** tanto en la barra superior (`<header>`) como en el panel lateral `<aside>` de revisión ejecutiva.
   - Al pulsarlo, abre submodal **`Reversión Controlada de ITS (FES Admin)`** (`<Teleport to="body">`) con:
     - Indicador visible de identidad autenticada (`Firmando como Administrador: Nombre (email)`) resuelta mediante `syncActiveEnvSession()` para evitar colisiones entre cuentas/ambientes.
     - Selector de alcance (por defecto `afectar_edp = false`: *"Solo Costos Internos — Mantiene intacto el EDP"*; opción secundaria `afectar_edp = true`: *"Afecta cobro al cliente — Reabrir también EDP a Borrador"*, deshabilitada visualmente con alerta roja si `resumen_edp_reversa.bloqueado_por_dte === true`).
     - Textarea obligatorio **`Motivo de la Reversión`** (mínimo 10 caracteres).
     - Input de **PIN FES de 4 dígitos** (`/^\d{4}$/`, con `autocomplete="one-time-code"`, soporte `@paste` de 4 dígitos, normalización estricta de DOM, autofoco `nextTick` y fallback SHA-256 puro en JS cuando `crypto.subtle` no esté disponible).
2. **Eslabón 2 — Contrato API (`itsRoutes.js` & `itsController.js`):**
   - **`POST /api/operaciones/its/:id_proyecto/reversar`** (y alias `POST /api/operaciones/its/reversar` antes de `/:id_proyecto`):
     - Request: `{ id_its?, motivo, pass_fes, afectar_edp?: boolean, id_edp?: number }`.
     - Validación FES resiliente (`verificarPinFesContraHash`): acepta SHA-256 hex (64 chars), PIN crudo de 4 dígitos (hasheado en servidor) y bcrypt (`$2a$/$2b$/$2y$`).
     - Response `200 OK`: `{ success: true, message, data: { id_its, folio_its, version, estado_anterior, estado_nuevo: 'EN_CORRECCION', codigo_fes_reversa, edps_reversados: [] } }`.
     - Errores deterministas: `400` (`MOTIVO_OBLIGATORIO` / `SIN_PIN_FES`), `401` (`NO_AUTENTICADO` / `PIN_INVALIDO` indicando el `email` de la sesión JWT activa para evitar confusión entre cuentas), `403` (`SOLO_ADMIN_AUTORIZADO`), `404` (`ITS_NO_ENCONTRADO`), `409` (`ITS_NO_CONCLUIDO` / `EDP_CON_FACTURA_DTE`).
   - **`GET /api/operaciones/its/flujo/:id_proyecto`**: enriquece `data` con `historial_reversas` (filas de `tcfg_reversa_documento_log` para ese `id_its`) y `resumen_edp_reversa` (`{ tiene_edp_activo, edps_activos, bloqueado_por_dte }`).
3. **Eslabón 3 — Persistencia Relacional PostgreSQL (`tcfg_reversa_documento_log`, `tits_informe_termino`, `tflw_flows`, `tflw_flow_steps`, `tfes_signatures`, `tpry_proyecto`):**
   - Tabla compartida de auditoría `tcfg_reversa_documento_log` (definida en migración `ejecucion/bd/20261211_dev17_reversa_controlada_its_edp_dev.sql` y `SPEC-038 §16.2`). Cero esquemas hardcodeados en consultas SQL dentro de controladores Node.js.
4. **Eslabón 4 — Visualización Interna en Consola Web (`ModalITS.vue` & `GestorOportunidades.vue`):**
   - Al completarse la reversión, `ModalITS.vue` recarga `cargarDatosITS()` + `cargarFlujoITS()` y emite `emit('actualizado', { estado_its: 'EN_CORRECCION' })`. En `GestorOportunidades.vue`, el listener `@actualizado` refresca `itsEstadoActual` (cambiando `:readonly` a `false`) y `cargarResumenEDP`, devolviendo de inmediato al usuario a la consola editable en estado `EN_CORRECCION` y mostrando una tarjeta/banner con el historial de reversiones (`historial_reversas`).
5. **Eslabón 5 — Salida en PDF Oficial ITS (`itsPdfService.js`) y Correo B2B (`notificacionService.js`):**
   - En `itsPdfService.js` (`buildItsHtml`, líneas `1209-1235`), la tabla `HISTORIAL CRONOLÓGICO DE FIRMAS, OBSERVACIONES Y RECHAZOS (TRAZABILIDAD FES)` reconoce `ev.aprueba_rechaza === 'REVERSA'`, imprimiendo el badge ámbar/rojo **`REVERSA ADMIN (FES)`** junto a las 3 firmas históricas previas, mientras las 3 casillas superiores de firma activa quedan en `⏳ PENDIENTE` hasta completar el nuevo ciclo `1 ➔ 2 ➔ 3`.
   - Envío de correo SMTP (`SOLO CORREO`) a Control de Gestión y Contabilidad con el motivo y Deep Link directo a `/crm?id_proyecto={id}&subtab=liquidacion&paso=its`.

---

## 16. Gobernanza "Cero Cierres Autónomos", Multi-Ciclo ITS (`PARCIAL`, `MENSUAL`, `DEFINITIVO`) y Recálculo Incremental (`REQ-1256` — Acuerdo 17-Dic-2026)

### 16.1. Reglas de Negocio Vinculantes
1. **Cero Cierres Autónomos (Opción B — Servicios Spot y Continuos):**
   - Ningún ITS (`PARCIAL`, `MENSUAL` o `DEFINITIVO`), ningún EDP/DTE facturado, ni retorno de camión o fecha planificada vencida puede mover `tpry_proyecto.id_proyecto_estado` fuera de `5` ni cerrar viajes en `tequ_log_desplazamiento`.
   - En `itsController.firmarFesITS` (`orden === 3`), concluir un ITS sella únicamente ese ciclo (`CONCLUIDO`), dejando `id_proyecto_estado` intacto.
2. **Responsabilidad Exclusiva de Cierre, Paso a Biblioteca y Reapertura en Control de Gestión (Yiara) + Admin (Opción A):**
   - **Cierre Operativo (`5 -> 6`):** Exclusivo de Yiara Mendoza (`GSP_PROG`) y `ADMIN` vía botón verde `🏁 Finalizar Servicio / Desmovilizar`.
   - **Paso a Biblioteca REF (`6/7 -> archivado_biblioteca = true`):** Exclusivo de Yiara Mendoza y `ADMIN` desde la última columna del Kanban (`Torre.vue`), ficha OT (`GestorOportunidades.vue`) o `MatrizSeguimientoComercial.vue`, exigiendo `4/4` pilares REF y saldo pendiente `$0`, retirando la tarjeta del Kanban activo.
   - **Reapertura (`6 / Biblioteca -> 5`):** Habilitada para Control de Gestión (`GSP_PROG`), Jefatura de Operaciones (`GSP_APROB`) y `ADMIN`, desarchivando (`archivado_biblioteca = false`) y retornando la OT a `Estado 5` aunque existan ITS `CONCLUIDO`.
3. **Modalidades, Rango de Fechas y Ciclos Sucesivos:**
   - Columnas en `tits_informe_termino`: `modalidad_cierre IN ('PARCIAL', 'MENSUAL', 'PARCIAL_MENSUAL', 'DEFINITIVO')`, `ciclo_correlativo INT`, `periodo_inicio DATE`, `periodo_fin DATE`, `es_consolidado_mensual BOOLEAN`.
   - Al concluir Paso 3 FES de un ITS, el ciclo queda sellado como `CONCLUIDO`. **No se crea automáticamente** ningún ciclo `-002`/`-003` en blanco; los ciclos sucesivos se abren **exclusivamente** a petición explícita mediante `+ Nuevo Ciclo ITS` (`POST /api/operaciones/its/:id_proyecto/nuevo-ciclo`), sin duplicar jornadas ni costos de ciclos ya cerrados.
4. **Botón `🔄 Recalcular / Incorporar Nuevos Reports` e Inmutabilidad de Firmados:**
   - Disponible exclusivamente en ciclos `BORRADOR` / `EN_CORRECCION` (`POST /api/operaciones/its/:id_proyecto/recalcular`). Incorpora nuevos `tedp_reporte_avance` del período, homologa unidades de cobro en el borrador y recalcula totales sin alterar documentos ya firmados ni glosas manuales previas.

### 16.2. Estabilización Multi-Ciclo, Visor PDF por Ciclo y Candado Anti-Vaciado (`REQ-1266` — 18-Dic-2026)
1. **Visor PDF Determinista por `id_its` (`getPreviewPdf`):** `GET /api/operaciones/its/preview-pdf/:id_proyecto` (y alias `/pdf`) propaga obligatoriamente `req.query` (`id_its`) hacia `getITS`, garantizando que al seleccionar un ciclo concluido (`-001`) el visor PDF renderice ese ciclo exacto y sus 3 sellos FES.
2. **Aislamiento de Hidratación sin Aliasing (`getITS`):** La detección de jornadas vacías (`sinJornadasPersistidas = jorRes.rows.length === 0`) usa un booleano inmutable y copia `[...jorRes.rows]` para evitar mutar `jorRes.rows.length` en el bucle de `reportsRows`. En multi-ciclo (`modalidad_cierre !== 'MENSUAL'`), se excluyen `id_reporte_avance` ya liquidados en otros ciclos cerrados/en revisión.
3. **Candado Anti-Vaciado (`ModalITS.vue` + `guardarITS`):**
   - Frontend bloquea `Guardar Avances`, `Guardar y Pasar a EDP`, `Guardar y Salir` y el autoguardado en `abrirPrevisualizacionPdf` mientras `cargando || !itsCargadoOk`.
   - Backend (`guardarITS`) rechaza con `HTTP 409 GUARDADO_VACIO_BLOQUEADO` si `!cabecera.id_its` resuelve un borrador previo con datos (`prev_jor > 0 || prev_cos > 0`) o si un guardado intenta vaciar simultáneamente jornadas y costos sin `confirmar_vaciado: true`.

---

## 17. Mejoras Operativas ITS — Selector Flota, Detalle Homologado, Segmentación Flete/Report, Firma Paso 2 Control de Gestión y Paridad Revisión Ejecutiva (`REQ-1260` — Acuerdos 16-Dic-2026)

### 17.1. Reglas de Negocio Vinculantes
1. **Selector `PATENTE` Priorizado (OT + Flota Completa):**
   - Todas las categorías de costos con asociación de vehículo/equipo (`peajes`, `combustible`, `costo_hora_operador`, `alimentacion`, `gastos_extraordinarios`) muestran `<select v-model="it.patente">` con dos `<optgroup>`:
     - **1.ª Prioridad (`Equipos asignados a la OT`):** Equipos presentes en `asignaciones.equipos`.
     - **2.ª Prioridad (`Flota completa GSP`):** Resto de equipos en `tequ_equipo` ordenados por patente, excluyendo los ya listados en la OT.
2. **Campos COPEC + `Detalle / Observación` Homologado en Web y PDF:**
   - Se preservan todos los campos de comprobante existentes (`numero_oc` / N.º Comprobante COPEC / Boleta, `archivo_comprobante_url` / Voucher, `tipo_estanque`, `litros`, desglose de comidas en `pensiones`).
   - Se habilita `concepto_detalle` editable en UI en las categorías faltantes (`combustible`, `pensiones`, `costo_hora_operador`, además de `movilizacion`, `alimentacion`, `peajes` y genéricos). El texto visible se separa limpiamente del bloque oculto `<!--AUDIT:{...}-->` sin perder trazabilidad.
   - El PDF oficial (`itsPdfService.js`) imprime `concepto_detalle` limpio en `pensiones`, `combustible` y `costo_hora_operador`, además de `numero_oc` (N.º Comprobante / COPEC / Boleta) en `combustible` y `movilizacion`.
3. **Segmentación `Costo Valor Hora Operador` (2 Líneas por Período: `Flete / Traslado` vs. `Horas Report`):**
   - Para ITS en estado editable sin edición manual guardada (`!costos_guardados_usuario`) o al invocar `Re-proponer Flete + Report`, el motor propone **2 líneas por operador/equipo en el período**:
     - **`Flete / Traslado` (`tramo_operador = 'FLETE'`):** Horas calculadas desde los traslados declarados en `tequ_log_desplazamiento` (calculando diferencias reales de trayecto cuando aplique o `horas_flete_pagar` del período).
     - **`Horas Report` (`tramo_operador = 'REPORT'`):** Horas efectivas/pagables provenientes de los reports diarios `tedp_reporte_avance` del período.
   - El usuario tiene potestad total para editar horas, valor hora, patente, `Detalle / Observación`, agregar nuevas líneas o eliminar cualquiera de ellas; al guardar (`costos_guardados_usuario = true`), las ediciones y eliminaciones prevalecen.
   - Se mantiene compatibilidad de lectura con ITS históricos que contengan filas diarias previas.
4. **Firma y Rechazo con Observaciones en Paso 2 (`EN_REVISION_OPERACIONES`) — RBAC Estricto, SoD y Fail-Closed (`REQ-1267`, corrige `REQ-1260`):**
   - **Roles Habilitados por Paso:**
     - **Paso 1 (`orden === 1`, Elaboración):** Abierto a Analista / Control de Gestión / Secretaría autenticada.
     - **Paso 2 (`orden === 2`, V°B° Jefatura de Operaciones):** Habilita **exclusivamente** `ADMIN` (`id_rol = 1`) y `GSP_APROB` (`id_rol = 32`, asignado a Jefatura de Operaciones y a Yiara Mendoza `id_user = 65`). Se **retira `GSP_PROG` (`31`)** (compartido con secretarias como `Karen Carrasco`, `Marcela Trujillo` y `María Vera`) y el rol inexistente `10`. Adicionalmente, cualquier usuario con rol `SECRETARIA` (`38`) que no posea `ADMIN` (`1`) queda excluido explícitamente de Paso 2.
     - **Paso 3 (`orden === 3`, Contabilidad):** Habilita exclusivamente `ADMIN` (`1`) y `GSP_CONTA` (`33`).
   - **Regla de Segregación de Funciones (`INV-ITS-SOD-01`):** En Paso 2 (`orden === 2`), el firmante debe ser distinto del usuario que elaboró/firmó el Paso 1 (`id_user !== its.id_user_elaborado` y `id_user !== paso1.id_user`), **salvo `ADMIN` (`id_rol = 1`)**. Si coincide, `getFlujoITS` devuelve `puede_firmar: false` con `motivo_bloqueo_firma` descriptivo y `firmarFesITS` rechaza con `HTTP 403` (`code: 'SOD_MISMO_FIRMANTE'`).
   - **Cierre `Fail-Closed` y Autenticación JWT (`INV-ITS-AUTH-01`):** `getFlujoITS` y `firmarFesITS` resuelven al usuario mediante `verificarUsuarioJwtRequest(req, client)` (eliminando el fallback `req.body.id_user || 1`). Si la consulta de flujo falla o no resuelve usuario en `orden > 1`, tanto backend como `ModalITS.vue` retornan `puede_firmar = false`.
   - Al reenviar desde Paso 1 hacia Paso 2 tras un rechazo previo, cualquier paso posterior (`orden > 2`) que hubiese quedado en `'RECHAZADO'` de un ciclo anterior se restablece a `'EN ESPERA'`.
5. **Paridad Panel `Revisión Ejecutiva` en `ModalITS.vue`:**
   - El panel lateral derecho lee `its.total_ingresos_facturables` y `its.margen_porcentaje` (erradicando `its.total_venta_neta` e `its.margen_operacional_porcentaje`) y preserva totales fidedignos al PDF en `EN_REVISION_OPERACIONES`, `EN_REVISION_CONTABILIDAD` y `CONCLUIDO`.

### 17.2. Contrato E2E de 5 Eslabones
1. **Eslabón 1 — Captura UI (`ModalITS.vue`):** Selector `<optgroup>` de patentes, inputs editables `concepto_detalle` en todas las pestañas de costos, tabla segmentada de `Costo Valor Hora Operador` (`Flete / Traslado` | `Horas Report`) con edición/eliminación/alta/re-propuesta, botones FES Paso 2 visibles únicamente cuando `puede_firmar === true` (respetando RBAC `1, 32` y SoD), mensaje claro de `motivo_bloqueo_firma` cuando aplica, y fallbacks `puede_firmar = false`.
2. **Eslabón 2 — Contrato API (`itsController.js` & `reportDiarioController.js`):** `GET /operaciones/its/:id_proyecto` retorna `flota_equipos` y `costo_hora_operador` segmentado; `POST /operaciones/its/guardar` preserva `concepto_detalle` limpio + tag `<!--AUDIT:...-->` y líneas editadas/eliminadas; `GET /operaciones/its/flujo/:id_proyecto` y `POST /operaciones/its/firmar-fes` autentican vía JWT (`verificarUsuarioJwtRequest`), validan `id_rol IN (1, 32)` sin `38` en Paso 2, `id_rol IN (1, 33)` en Paso 3, y aplican SoD (`firmante_paso_2 !== firmante_paso_1` salvo `ADMIN`).
3. **Eslabón 3 — Persistencia PostgreSQL (`tsec_user_roles`, `tits_costo_operacional`, `tflw_flow_steps`):** Asignación de `id_rol = 32` (`GSP_APROB`) a `id_user = 65` (Yiara Mendoza) en `sch_leangsp` y `sch_leangsp_prod`; metadata `tramo_operador` en `<!--AUDIT:{...}-->`. Cero esquemas hardcodeados.
4. **Eslabón 4 — Consola Web (`ModalITS.vue`):** Panel `Revisión Ejecutiva` cuadrando 100% con el visor PDF izquierdo para Jorge, Yiara y Maritza, y stepper sin falsos badges rojos de ciclos previos.
5. **Eslabón 5 — Salida PDF (`itsPdfService.js`):** Bloques `Combustible`, `Movilización`, `Pensiones` y `Costo Valor Hora Operador` reflejando `Detalle / Observación`, referencias COPEC/boleta y el desglose `Flete / Traslado` vs. `Horas Report`.


