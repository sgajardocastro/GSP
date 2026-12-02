# SPEC-139: Estados de Pago Parciales, Trazabilidad de Días Liquidados en Web, Inmutabilidad de Reportes y Carátula Acumulativa

| Metadato | Detalle |
| :--- | :--- |
| **Código Requerimiento** | `REQ-1190` |
| **Versión Especificación** | 1.0.0 |
| **Versión Sistema** | v2.0.3 |
| **Módulos Afectados** | Operaciones, CRM (GestorOportunidades), Finanzas (EDP, ModalCaratulaEDP), Terreno/PWA (Report Diario) |
| **Base de Datos** | Esquema PostgreSQL `sch_leangsp` (DEV) $\to$ `sch_leangsp_prod` (PROD post-QA) |
| **Caso Testigo Real** | Caso 007 METTCO SpA (`GSP-2611-00007`, `id_proyecto = 36`) |
| **Estado** | APROBADO POR EL CLIENTE (Yiara Mendoza, Alfonso Porperrello, Jorge Ponce) |

---

## 1. Contexto y Justificación del Negocio

### 1.1 El Problema Raíz
En contratos de arriendo o servicios mensuales de grúas y camiones pluma pactados con bolsa mensual mínima de horas (típicamente 180 horas/mes):
1. **Cobro Inflexible de Piso Mínimo en Cortes Intermedios:** Si el cliente requiere un estado de pago parcial (por ejemplo, del día 1 al día 15 acumulando 118 horas reales operadas), el motor valorizaba forzosamente las 180 horas mínimas contractuales. Esto impedía emitir facturaciones de avance proporcionales a las horas efectivamente trabajadas.
2. **Falta de Trazabilidad Visual de Jornadas:** En la consola web (`GestorOportunidades.vue`, Paso 2) no existía visibilidad de qué días/reportes ya habían sido procesados en un EDP previo versus cuáles permanecían pendientes o disponibles.
3. **Riesgo de Doble Cobro:** Al no estar vinculados de manera unívoca los reportes a su respectivo EDP en base de datos (`tedp_reporte_avance.id_edp`), existía el riesgo de reprocesar o alterar días ya facturados.
4. **Falta de Carátula y Resumen Acumulativo Transparente:** El cliente mandante necesita un cuadro formal transparente que certifique:
   $$\text{Monto Bruto Acumulado a la Fecha} - \text{Total Estados de Pago Anteriores Facturados} = \text{Saldo Neto a Facturar en el Período}$$
5. **Cierre Indebido de OTs:** Al facturar un EDP en Laudus (Hito 2 FES), el sistema forzaba el cierre del proyecto (`id_proyecto_estado = 7`), impidiendo seguir registrando reportes u operando la grúa en contratos que continuaban vigentes.

---

## 2. Invariante Absoluto de Negocio ("No Tocar Valores Fijos")

Queda estrictamente prohibido alterar la lógica operativa y financiera de:
1. Modalidades `Valor Fijo`, `Fijo`, `Suma Alzada` (`GRUPO_A_COBRO_UNICO`).
2. `Valor Fijo Diario`, `Valor Fijo Semanal`, `Valor Fijo Mensual`.
3. `TRASLADOS` (regla canónica 50% ida / 50% retorno).
4. `Acta Rental 360°` (entrega/devolución de plataformas).

La presente especificación aplica **únicamente a servicios medidos por tiempo/horas** (en especial contratos mensuales con o sin horas mínimas pactadas) y su interacción con estados de pago parciales y acumulativos.

---

## 3. Modelo Conceptual de Tipos de Emisión EDP

Se definen tres modalidades de corte en `tedp_estado_pago.tipo_emision`:

| Modalidad | Comportamiento Horas Mínimas | Efecto en la OT al Facturar (Hito 2) | Propósito de Negocio |
| :--- | :--- | :--- | :--- |
| `PARCIAL_AVANCE` | **NO aplica piso de 180 hrs**. Liquida estrictamente $\sum \text{horas reales facturables}$ del período seleccionado. | **NO CIERRA LA OT**. `id_proyecto_estado` permanece en ejecución (`6`). | Avance quincenal/semanal de horas trabajadas para flujo de caja. |
| `CIERRE_MENSUAL` | **Aplica piso de 180 hrs** si $\sum \text{horas acumuladas} < 180\text{ hrs}$. Descuenta EDPs anteriores. | Cierra el período mensual. Cierra la OT si el contrato concluyó o renueva ciclo. | Liquidación mensual contractual completa. |
| `TERMINO_ANTICIPADO` | **Excepción auditable**. Permite no aplicar el piso con justificación comercial (`motivo_excepcion`). | **CIERRA LA OT** definitivamente (`id_proyecto_estado = 7`). | Finalización prematura acordada del servicio. |

---

## 4. Arquitectura de Base de Datos (PostgreSQL)

### 4.1 Extensión de `sch_leangsp.tedp_estado_pago`
Se agregan los siguientes atributos para soportar correlativos, trazabilidad y contabilidad acumulativa:

```sql
ALTER TABLE sch_leangsp.tedp_estado_pago 
  ADD COLUMN IF NOT EXISTS correlativo_edp integer DEFAULT 1,
  ADD COLUMN IF NOT EXISTS tipo_emision character varying(50) DEFAULT 'CIERRE_MENSUAL',
  ADD COLUMN IF NOT EXISTS cerrar_ot_al_facturar boolean DEFAULT true,
  ADD COLUMN IF NOT EXISTS excepcion_piso_minimo boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS motivo_excepcion text,
  ADD COLUMN IF NOT EXISTS dias_liquidados jsonb DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS horas_periodo numeric(10,2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS horas_acumuladas_fecha numeric(10,2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS monto_acumulado_obra_neto numeric(14,2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS monto_descuento_edp_anteriores numeric(14,2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS edps_anteriores_json jsonb DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS flujo_fes_json jsonb DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS snapshot_conciliacion_json jsonb DEFAULT '{}'::jsonb;
```

### 4.2 Extensión e Integridad de `sch_leangsp.tedp_reporte_avance`
Se asegura la columna relacional `id_edp` hacia `tedp_estado_pago(id_edp)`:

```sql
ALTER TABLE sch_leangsp.tedp_reporte_avance
  ADD COLUMN IF NOT EXISTS id_edp integer REFERENCES sch_leangsp.tedp_estado_pago(id_edp) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_tedp_reporte_avance_id_edp 
  ON sch_leangsp.tedp_reporte_avance(id_edp);
```

### 4.3 Restricción de Unicidad y Estado
Un proyecto puede tener múltiples EDPs históricos facturados (`FACTURADO_CONFORME`), pero como máximo **un único EDP activo en trámite** (`BORRADOR`, `EN_CONTABILIDAD`, `OBSERVADO_CONTABILIDAD`):

```sql
CREATE UNIQUE INDEX IF NOT EXISTS uq_tedp_proy_numero_activo
  ON sch_leangsp.tedp_estado_pago(id_proyecto, numero_edp)
  WHERE estado_edp != 'ANULADO';
```

---

## 5. Lógica Intermedia y Motor de Valorización (`motorValorizacionService.js`)

### 5.1 Función Canónica `conciliarEdpProyectoCanonica`
Se extiende la firma de la función:
```javascript
export async function conciliarEdpProyectoCanonica(
  client, 
  idProyecto, 
  reportesValidados, 
  cotizacionLineas, 
  options = {}
)
```
Donde `options` contiene:
- `idEdp`: ID del estado de pago actual (si ya existe o está en borrador).
- `modoEdp`: `'PARCIAL_AVANCE' | 'CIERRE_MENSUAL' | 'TERMINO_ANTICIPADO'`.
- `excepcionPisoMinimo`: booleano para omitir forzosamente el piso de horas mínimas.
- `reportesIdsSeleccionados`: arreglo de IDs de reportes incluidos en este corte.
- `edpsAnteriores`: lista de EDPs previos aprobados o facturados del mismo proyecto.

### 5.2 Algoritmo de Liquidación
1. **Filtrado de Reportes:** Se evalúan únicamente los reportes del período actual (o los que tienen `id_edp == options.idEdp` o están seleccionados).
2. **Evaluación de Bolsa / Horas Mínimas:**
   - Si `options.modoEdp === 'PARCIAL_AVANCE'` o `options.excepcionPisoMinimo === true`:
     $$\text{horasCobrar} = \text{horasRealesPeriodo}$$
     $$\text{pisoMinimoAplicado} = \text{false}$$
   - Si `options.modoEdp === 'CIERRE_MENSUAL'` (y no es excepción):
     $$\text{horasTotalesAcumuladas} = \sum \text{horas EDPs anteriores} + \text{horasRealesPeriodo}$$
     $$\text{horasCobrar} = \max(\text{horasTotalesAcumuladas}, \text{pisoMinimoContractual}) - \sum \text{horas EDPs anteriores}$$
3. **Cálculo de Descuentos Acumulativos:**
   - Total facturado en EDPs anteriores: $\text{MontoPrevio} = \sum \text{monto\_neto de EDPs anteriores facturados}$.
   - Monto líquido a cobrar en este EDP:
     $$\text{MontoNetoPeriodo} = \text{MontoBrutoAcumuladoObra} - \text{MontoPrevio}$$

---

## 6. Endpoints y Controladores Backend

### 6.1 `POST /api/operaciones/edp/emitir-corte`
Permite a Control de Gestión (Yiara) emitir un nuevo EDP parcial o de cierre para un proyecto.
- **Payload:**
  ```json
  {
    "id_proyecto": 36,
    "tipo_emision": "PARCIAL_AVANCE",
    "reportes_ids": [1801, 1802, 1805],
    "excepcion_piso_minimo": false,
    "motivo_excepcion": null,
    "observaciones": "Corte de avance quincenal"
  }
  ```
- **Acciones Atómicas:**
  1. Verifica que ningún reporte del arreglo esté ya asignado a un EDP activo distinto (`HTTP 409 Conflict`).
  2. Genera el siguiente correlativo para el proyecto (`EDP-036-01`, `EDP-036-02`, etc.).
  3. Inserta registro en `tedp_estado_pago` en estado `BORRADOR` con `paso_actual = 1`.
  4. Actualiza `tedp_reporte_avance.id_edp = nuevo_id_edp` para todos los reportes seleccionados.
  5. Retorna el nuevo EDP conciliado.

### 6.2 `POST /api/operaciones/edp/:id_edp/anular-borrador`
Permite descartar un borrador de EDP antes de su firma definitiva o ante observaciones.
- **Acciones:**
  1. Verifica que el EDP esté en `BORRADOR` o `OBSERVADO_CONTABILIDAD`. (Si ya fue firmado en Hito 2 por Contabilidad, retorna `HTTP 403 Forbidden`).
  2. Libera todos los reportes asociados:
     ```sql
     UPDATE sch_leangsp.tedp_reporte_avance 
     SET id_edp = NULL 
     WHERE id_edp = $1;
     ```
  3. Marca `tedp_estado_pago.estado_edp = 'ANULADO'`.
  4. Retorna `HTTP 200 OK` con los IDs de reportes liberados.

### 6.3 Candado Duro de Inmutabilidad en Reportes (`reportDiarioController.js`)
En `actualizarReporteDiario` o cualquier mutación de jornada:
- Se consulta si el reporte tiene `id_edp` vinculado y dicho EDP tiene `estado_edp IN ('BORRADOR', 'EN_CONTABILIDAD', 'FACTURADO_CONFORME')`.
- Si se intenta editar horas, operadores o tarifas de un reporte vinculado, el backend rechaza de forma determinista con:
  ```json
  {
    "success": false,
    "error": "INMUTABILIDAD_EDP: Este reporte se encuentra liquidado en el Estado de Pago EDP-XXX y no puede ser modificado. Para editarlo, anule el borrador del EDP en Control de Gestión."
  }
  ```

### 6.4 `POST /api/operaciones/edp/firmar-paso`
- **Paso 1 (Control de Gestión - Yiara):** Pasa a `EN_CONTABILIDAD`. Notifica a Contabilidad y Gerencia.
- **Paso 2 (Contabilidad - Maritza Seguel):** Carga DTE y firma con PIN.
  - Si `tipo_emision === 'PARCIAL_AVANCE'`, **NO CIERRA EL PROYECTO** (`id_proyecto_estado` se mantiene en `6`).
  - Si `cerrar_ot_al_facturar === true` (`CIERRE_MENSUAL` o `TERMINO_ANTICIPADO`), actualiza `id_proyecto_estado = 7` (`CONCLUIDO_ADMINISTRATIVAMENTE`).

---

## 7. Experiencia de Usuario y Frontend

### 7.1 Consola CRM / Gestión de Oportunidades (`GestorOportunidades.vue`, Paso 2)
1. **Columna "Estado de Pago (EDP)":**
   - Si `id_edp IS NULL`: Checkbox habilitado + chip `⚪ Disponible`.
   - Si `id_edp` está en un borrador: Chip `🟡 Borrador EDP-XXX` (click abre detalle).
   - Si `id_edp` está facturado: Chip `🟢 EDP-XXX (Facturado)` (click abre visor del EDP).
2. **Barra de Control de Emisión:**
   - Filtros rápidos: `Todos`, `⚪ Disponibles`, `🟢 En EDP`.
   - Botón CTA: `[+ Emitir Corte / Estado de Pago]` (se activa al seleccionar 1 o más días disponibles).
   - Selector Modal o Drawer:
     - Tipo de emisión: `[x] Avance Parcial (Sin piso mensual)` / `[ ] Cierre Mensual (Con piso contractual)` / `[ ] Término Anticipado`.
     - Resumen previo: Días seleccionados, horas totales, monto preliminar.
3. **Tira Multi-EDP del Proyecto:**
   - Pestaña o acordeón con los EDPs emitidos del proyecto (`EDP-01`, `EDP-02`, etc.), su estado, monto y enlace a PDF.

### 7.2 Modal de Carátula EDP (`ModalCaratulaEDP.vue`)
1. **Selector de EDP Activo / Histórico:** Dropdown para cambiar entre cortes del proyecto.
2. **Cuadro Acumulativo de Liquidación Transparente:**
   - Subtotal acumulado a la fecha.
   - Descuento por EDPs anteriores pagados/facturados (con lista de folios y montos).
   - Saldo neto por facturar en el período actual.
3. **Acciones Disponibles:**
   - Si está en `BORRADOR` o `OBSERVADO`: Botón rojo `[🗑️ Anular Borrador y Liberar Días]`.

---

## 8. Generación de PDF Oficial (`edpPdfService.js`)

El PDF oficial del EDP se actualiza para incluir:
1. **Encabezado:** `"ESTADO DE PAGO N° 0X - [AVANCE PARCIAL | CIERRE MENSUAL]"`.
2. **Período de Facturación:** Fecha de inicio y fin de las jornadas liquidadas en este corte.
3. **Cuadro Acumulativo de Saldos:**
   - Total Valorizado Faena Acumulado: `\$XX.XXX.XXX`
   - Menos EDP N° 1 (Factura N° YYYY): `- \$ZZ.ZZZ.ZZZ`
   - **Total Neto a Facturar Este Período:** `\$WW.WWW.WWW`

---

## 9. Matriz de Verificación y QA Determinista (DEV)

| ID Prueba | Caso de Prueba | Resultado Esperado |
| :--- | :--- | :--- |
| **QA-139-01** | Emisión de EDP Parcial sobre METTCO (118 hrs) | Genera `EDP-036-01` valorizando exactamente 118 hrs $\times$ tarifa hora. NO calcula 180 hrs. |
| **QA-139-02** | Trazabilidad en Web de Jornadas Liquidadas | Los días 1 al 10 muestran chip `🟢 EDP-036-01`. Casillas de selección bloqueadas. |
| **QA-139-03** | Inmutabilidad de Reportes | Intentar editar un reporte vinculado retorna `HTTP 409 Conflict`. |
| **QA-139-04** | Facturación en Contabilidad sin cierre de OT | Al firmar Hito 2 en Contabilidad con DTE, `id_proyecto_estado` permanece en `6`. |
| **QA-139-05** | Emisión de Segundo Corte Acumulativo | `EDP-036-02` descuenta automáticamente el monto facturado en `EDP-036-01`. |
| **QA-139-06** | Anulación de Borrador | Al anular un borrador de EDP, los reportes regresan inmediatamente a `⚪ Disponible`. |
| **QA-139-07** | No-Regresión en Valores Fijos | OTs a Valor Fijo (Plaenge OT 31, Besalco OT 34) mantienen liquidación a suma alzada intacta. |
