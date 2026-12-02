# Especificación Canónica SPEC-141: Motor Relacional Multi-Corte de Estados de Pago (EDP), Cobro vs. Informativo y Multi-Factura DTE

**Versión:** 1.0.0  
**Fecha:** 2026-11-24  
**Autor:** Antigravity Architect Team & LeanGlobal Engineering  
**Esquema Base de Datos:** `sch_leangsp` (DEV) / `sch_leangsp_prod` (PROD)  
**Módulos Afectados:** CRM Comercial, Control de Gestión (EDP), Facturación y Contabilidad, Gestor de Reportes Diarios  

---

## 1. Resumen Ejecutivo y Declaración de Propósito
Esta especificación erradica definitivamente el acoplamiento monolítico a nivel de Proyecto (`tpry_proyecto.json_field`) para los Estados de Pago (EDP), formalizando la relación canónica de **1 OT a N EDPs**, **1 EDP a N Facturas DTE**, y la bifurcación funcional entre **EDP de Cobro** y **EDP Informativo**.

Se garantiza la independencia de cálculo por corte, la deducción auditada de saldos anteriores (fletes fijos y anticipos), y la desvinculación de reportes diarios para EDPs de carácter meramente informativo (reporte de horas acumuladas sin bloqueo de facturación futura).

---

## 2. Invariantes de Negocio y Reglas de Dominio (INV-EDP)

### INV-EDP-1: Cardinalidad 1 OT $\to$ N EDPs y Delimitación Temporal Estricta
1. Una Orden de Trabajo (OT) puede generar múltiples EDPs a lo largo de su ciclo de vida operacional (cortes quincenales, mensuales, cierres parciales o cierre final).
2. Cada EDP posee un correlativo secuencial ascendente por OT (`correlativo_edp = 1, 2, 3...`) y un número legible unívoco (`EDP-{codi_proyecto}-{correlativo_edp}`).
3. Todo corte requiere obligatoriamente una fecha de inicio (`fecha_corte_inicio`) y una fecha de término (`fecha_corte_fin`), cumpliendo la restricción de integridad relacional:
   $$\text{fecha\_corte\_fin} \ge \text{fecha\_corte\_inicio}$$
4. El cálculo de avance y jornadas de un corte se circunscribe de forma estricta a los reportes diarios contenidos en el intervalo o vinculados explícitamente al `id_edp`. Queda terminantemente prohibido hacer fallback automático a todos los reportes del proyecto cuando no existan días seleccionados.

### INV-EDP-2: Naturaleza del EDP (`DE_COBRO` vs. `INFORMATIVO`)
Todo EDP emitido debe pertenecer a una de las dos naturalezas operacionales:
1. **`DE_COBRO` (Naturaleza por defecto):**
   - El objetivo es la liquidación financiera y facturación al cliente.
   - **Bloqueo de Jornadas:** Al emitirse o firmarse el EDP, se actualiza `sch_leangsp.tedp_reporte_avance.id_edp = $id_edp` para todos los reportes liquidados en el corte. Estos días quedan bloqueados y no pueden volver a ser liquidados en cortes posteriores.
   - **Circuito FES:** Requiere firma Paso 1 (Control de Gestión) y Paso 2 (Contabilidad).
   - **Impacto Financiero:** Afecta saldos acumulados de la obra (`monto_acumulado_obra_neto`) y se descuenta como base cobrada en cortes posteriores (`monto_descuento_edp_anteriores`).
   - **Integración ERP:** Se habilita para registro y carga de Facturas DTE de Laudus/SII.
2. **`INFORMATIVO`:**
   - El objetivo es emitir un estado de horas y avance formal al cliente (para control de obra, subcontratistas o inspección fiscal) **sin exigir facturación inmediata**.
   - **Libertad de Jornadas:** Los reportes del período se vinculan **únicamente** en la tabla puente `sch_leangsp.tedp_estado_pago_reporte`, manteniendo `sch_leangsp.tedp_reporte_avance.id_edp IS NULL`.
   - **Reutilización:** Dichos reportes diarios **permanecen libres** para ser incluidos posteriormente en un EDP `DE_COBRO`.
   - **Bypass de Facturación:** El EDP Informativo **no entra** en la bandeja de Contabilidad ni requiere carga de Facturas DTE en Laudus. Finaliza en Paso 1 con carátula y PDF formal indicando su naturaleza informativa.
   - **Saldos:** No genera saldo a favor ni deducciones en futuros cortes de cobro.

### INV-EDP-3: Cardinalidad 1 EDP $\to$ N Facturas DTE (Multi-Factura)
1. Un EDP de cobro puede ser respaldado por una o más Facturas Electrónicas (DTE).
2. Cada factura se registra de forma normalizada en la tabla relacional `sch_leangsp.tedp_factura_dte` con llave foránea directa `id_edp`.
3. Máquina de Estados de Facturación según cobertura de saldo:
   - Si $\sum \text{monto\_neto\_dte} = 0 \implies$ `EN_CONTABILIDAD` (o `PENDIENTE_FACTURA`).
   - Si $0 < \sum \text{monto\_neto\_dte} < \text{edp.monto\_neto} \implies$ `FACTURACION_PARCIAL`.
   - Si $\sum \text{monto\_neto\_dte} \ge \text{edp.monto\_neto} \implies$ `FACTURADO_CONFORME`.
   - Si el usuario marca cierre formal de facturación con saldo remanente menor (por ajuste o acuerdo comercial) $\implies$ `FACTURADO_CONFORME`.

### INV-EDP-4: Cero Contaminación ITS y Deducción de Fletes
1. **Aislamiento de Horas:** Si una OT cuenta con un Informe de Término de Servicio (ITS), las horas cerradas en dicho ITS aplican exclusivamente al cierre global. En un corte parcial (`PARCIAL_AVANCE`), las horas facturables son la sumatoria real de los reportes del corte, sin ser sobreescritas por el ITS.
2. **Cero Doble Cobro de Flete y Cargos Fijos:** Cuando una OT tiene cobros fijos únicos (como movilización/desmovilización de grúa), estos ítems se liquidan en el primer corte. En los cortes posteriores de tipo `PARCIAL_AVANCE`, el servicio de conciliación verifica los ítems facturados en cortes previos (`tedp_estado_pago_detalle`) y descuenta los cargos fijos ya cobrados para evitar duplicidad de cobro.

---

## 3. Modelo de Datos Relacional (DDL)

```sql
-- 1. Ampliación de columnas en sch_leangsp.tedp_estado_pago
ALTER TABLE sch_leangsp.tedp_estado_pago
  ADD COLUMN IF NOT EXISTS naturaleza_edp VARCHAR(20) NOT NULL DEFAULT 'DE_COBRO',
  ADD COLUMN IF NOT EXISTS es_pago_anticipado BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS motivo_descuento TEXT,
  ADD COLUMN IF NOT EXISTS id_user_ajuste_tesoreria INTEGER,
  ADD COLUMN IF NOT EXISTS id_user_firma_1 INTEGER,
  ADD COLUMN IF NOT EXISTS fecha_firma_1 TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS codigo_fes_1 VARCHAR(80),
  ADD COLUMN IF NOT EXISTS obs_firma_1 TEXT,
  ADD COLUMN IF NOT EXISTS copia_cliente_enviada BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS email_cliente_copia VARCHAR(180),
  ADD COLUMN IF NOT EXISTS id_user_firma_2 INTEGER,
  ADD COLUMN IF NOT EXISTS fecha_firma_2 TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS codigo_fes_2 VARCHAR(80),
  ADD COLUMN IF NOT EXISTS obs_firma_2 TEXT,
  ADD COLUMN IF NOT EXISTS id_user_devolucion INTEGER,
  ADD COLUMN IF NOT EXISTS fecha_devolucion TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS motivo_devolucion TEXT,
  ADD COLUMN IF NOT EXISTS id_doc_pdf_edp BIGINT;

ALTER TABLE sch_leangsp.tedp_estado_pago
  DROP CONSTRAINT IF EXISTS chk_tedp_naturaleza_edp,
  ADD CONSTRAINT chk_tedp_naturaleza_edp CHECK (naturaleza_edp IN ('DE_COBRO', 'INFORMATIVO'));

ALTER TABLE sch_leangsp.tedp_estado_pago
  DROP CONSTRAINT IF EXISTS chk_tedp_fechas_corte,
  ADD CONSTRAINT chk_tedp_fechas_corte CHECK (
    fecha_corte_fin IS NULL OR fecha_corte_inicio IS NULL OR fecha_corte_fin >= fecha_corte_inicio
  );

-- 2. Ampliación de detalle de ítems en sch_leangsp.tedp_estado_pago_detalle
ALTER TABLE sch_leangsp.tedp_estado_pago_detalle
  ADD COLUMN IF NOT EXISTS orden_linea INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS tipo_item VARCHAR(30) NOT NULL DEFAULT 'EQUIPO',
  ADD COLUMN IF NOT EXISTS id_equipo INTEGER,
  ADD COLUMN IF NOT EXISTS subtitulo TEXT;

-- 3. Tabla puente normalizada de vinculación de reportes por EDP
CREATE TABLE IF NOT EXISTS sch_leangsp.tedp_estado_pago_reporte (
  id_edp BIGINT NOT NULL REFERENCES sch_leangsp.tedp_estado_pago(id_edp) ON DELETE CASCADE,
  id_reporte_avance BIGINT NOT NULL REFERENCES sch_leangsp.tedp_reporte_avance(id_reporte_avance) ON DELETE CASCADE,
  horas_operadas_snap NUMERIC(8,2) NOT NULL DEFAULT 0,
  horas_facturables_snap NUMERIC(8,2) NOT NULL DEFAULT 0,
  horas_sobretiempo_snap NUMERIC(8,2) NOT NULL DEFAULT 0,
  tarifa_hora_aplicada NUMERIC(14,0) NOT NULL DEFAULT 0,
  subtotal_jornada_neto NUMERIC(14,0) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (id_edp, id_reporte_avance)
);

CREATE INDEX IF NOT EXISTS idx_tedp_epr_id_edp ON sch_leangsp.tedp_estado_pago_reporte(id_edp);
CREATE INDEX IF NOT EXISTS idx_tedp_epr_id_rep ON sch_leangsp.tedp_estado_pago_reporte(id_reporte_avance);

-- 4. Tabla normalizada de Facturas DTE (Multi-Factura por EDP)
CREATE TABLE IF NOT EXISTS sch_leangsp.tedp_factura_dte (
  id_factura_dte BIGSERIAL PRIMARY KEY,
  id_edp BIGINT NOT NULL REFERENCES sch_leangsp.tedp_estado_pago(id_edp) ON DELETE CASCADE,
  id_proyecto INTEGER NOT NULL REFERENCES sch_leangsp.tpry_proyecto(id_proyecto),
  folio_dte VARCHAR(50) NOT NULL,
  tipo_dte INTEGER NOT NULL DEFAULT 33,
  rut_emisor VARCHAR(20) NOT NULL,
  razon_social_emisor VARCHAR(200),
  rut_receptor VARCHAR(20) NOT NULL,
  razon_social_receptor VARCHAR(200),
  fecha_emision DATE NOT NULL,
  fecha_vencimiento DATE,
  monto_neto NUMERIC(14,0) NOT NULL,
  monto_iva NUMERIC(14,0) NOT NULL,
  monto_total NUMERIC(14,0) NOT NULL,
  archivo_url TEXT,
  nombre_archivo VARCHAR(255),
  formato_detectado VARCHAR(30) DEFAULT 'LAUDUS',
  observaciones TEXT,
  registrado_por INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tedp_dte_id_edp ON sch_leangsp.tedp_factura_dte(id_edp);
CREATE INDEX IF NOT EXISTS idx_tedp_dte_folio ON sch_leangsp.tedp_factura_dte(folio_dte);
```

---

## 4. Matriz de Estados y Transiciones

| Estado EDP | Naturaleza | Paso FES | DTEs Vinculados | Acción Permitida | Siguiente Estado |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `BORRADOR` | `DE_COBRO` / `INFORMATIVO` | 1 | 0 | Recalcular, anular borrador, firmar Paso 1 | `EN_CONTABILIDAD` (si de cobro) o `EMITIDO_INFORMATIVO` |
| `EMITIDO_INFORMATIVO` | `INFORMATIVO` | 1 | 0 | Ver PDF, descargar, anular (libera trazabilidad) | `ANULADO` |
| `EN_CONTABILIDAD` | `DE_COBRO` | 2 | 0 | Devolver con observación a Paso 1, firmar Paso 2 y asociar Factura DTE | `BORRADOR` (devolución) o `FACTURADO_CONFORME` / `FACTURACION_PARCIAL` |
| `FACTURACION_PARCIAL` | `DE_COBRO` | 2 | $\ge 1$ | Asociar factura DTE adicional, dar cierre conforme | `FACTURADO_CONFORME` |
| `FACTURADO_CONFORME` | `DE_COBRO` | 3 | $\ge 1$ | Ver PDF con DTEs, consultar trazabilidad inmutable | Inmutable |
| `ANULADO` | Cualquiera | - | 0 | Solo lectura (auditoría) | Inmutable |

---

## 5. Criterios de Aceptación y Certificación QA E2E (Fase 1 — Extirpación JSON y Trazabilidad N:M)
1. **Cero Escritura/Lectura JSON de EDP en Proyecto:** Queda prohibido leer o escribir `edp_flujo_v1`, `liquidacion_v1`, `liquidacion_guardada` o `facturas_dte` en `tpry_proyecto.json_field`. En `tedp_estado_pago`, los nuevos cortes persisten `edps_anteriores_json = NULL`, `snapshot_conciliacion_json = NULL` y `flujo_fes_json = NULL`.
2. **Caso Informativo y Memoria N:M:** Un EDP emitido como `INFORMATIVO` genera folio `EDP-INFO-{OT}-{N}`, se registra en `tedp_estado_pago_reporte`, permite incluir cualquier reporte (incluso días ya cobrados, sin bloqueo `409`), no pasa a bandeja de Contabilidad y deja `tedp_reporte_avance.id_edp IS NULL`. La grilla de reports expone `edps_informativos` para mostrar todos los informativos asociados junto al estado de cobro.
3. **Candado Exclusivo de Doble Cobro:** El rechazo `409 CONFLICTO_EDP` aplica única y exclusivamente cuando se intenta incluir un reporte en un segundo EDP `DE_COBRO` no anulado.
4. **Caso Multi-Factura DTE y Baja de DTE:** Un EDP de cobro al asociar una factura menor al neto pasa a `FACTURACION_PARCIAL`; al cubrir el total pasa a `FACTURADO_CONFORME`. Se habilita `DELETE /api/operaciones/edp/:id_edp/dte/:id_factura_dte` mientras el EDP no esté cerrado, y cada fila de reporte exhibe `folio_factura_erp` del EDP que lo cobró.
5. **Caso Anulación de Borrador:** Anular un EDP en `BORRADOR` u `OBSERVADO_CONTABILIDAD` sin facturas activas devuelve los reportes a estado libre (`id_edp = NULL`) de inmediato.
