# 📋 ESPECIFICACIÓN TÉCNICA: MÓDULO WMS-LITE (INVENTARIO Y BODEGAS)

> **Módulo**: Inventario WMS-Lite  
> **Sistema**: Grúas San Pablo (GSP) / LeanGlobal  
> **Código Requerimiento**: RF-WMS-01 a RF-WMS-07  
> **Esquema DB**: `sch_leangsp`  

---

## 1. Alcance Funcional Explicito

El módulo WMS-Lite gestiona el ciclo completo de inventario físico de repuestos, insumos y herramientas en bodegas de cada empresa (`id_empresa`), integrando:
1. Maestro de Bodegas por empresa y sucursal.
2. Catálogo unificado de productos/repuestos con prefijo de SKU de 4 letras.
3. Control de existencias físicas por lote o serie con trazabilidad de Orden de Compra (OC).
4. Movimientos de inventario (Ingreso, Despacho, Traspaso, Baja).
5. Traspaso entre bodegas con estado En Tránsito.
6. Despacho directo a Orden de Trabajo (OT) previa validación de código de barras.
7. Alertas de stock crítico según nivel mínimo configurado.

---

## 2. Definición Detallada de Campos y Restricciones

### A. Tabla: `tinv_bodega`
- `id_bodega` (BIGSERIAL PRIMARY KEY)
- `id_empresa` (BIGINT NOT NULL — Tenant Scope)
- `id_sucursal` (BIGINT NOT NULL — FK a Sucursales GSP)
- `nombre` (VARCHAR(100) NOT NULL — Nombre único por empresa)
- `consolida_stock` (BOOLEAN DEFAULT true)
- `estado` (VARCHAR(30) DEFAULT 'ACTIVO' CHECK (ACTIVO, INACTIVO))
- `fecha_registro` (TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP)

### B. Tabla: `tinv_producto`
- `id_producto` (BIGSERIAL PRIMARY KEY)
- `id_empresa` (BIGINT NOT NULL — Tenant Scope)
- `codigo_fabricante` (VARCHAR(100) NOT NULL)
- `nombre` (VARCHAR(255) NOT NULL)
- `prefijo_sku` (VARCHAR(4) NOT NULL — CHECK 4 letras MAYÚSCULAS)
- `marca` (VARCHAR(100) NOT NULL)
- `tipo_repuesto` (VARCHAR(50) NOT NULL)
- `estado` (VARCHAR(30) DEFAULT 'ACTIVO' CHECK (ACTIVO, INACTIVO))
- `fecha_registro` (TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP)
- Restricción: `UNIQUE (id_empresa, codigo_fabricante)`

### C. Tabla: `tinv_existencia`
- `id_existencia` (BIGSERIAL PRIMARY KEY)
- `id_empresa` (BIGINT NOT NULL — Tenant Scope)
- `id_producto` (BIGINT NOT NULL FK `tinv_producto`)
- `id_bodega` (BIGINT NOT NULL FK `tinv_bodega`)
- `sku` (VARCHAR(50) NOT NULL)
- `codigo_barras` (VARCHAR(100) NOT NULL)
- `costo_adquisicion` (NUMERIC(15,2) NOT NULL — CHECK > 0 `COSTO_CERO_NO_PERMITIDO`)
- `numero_oc` (VARCHAR(50) NOT NULL — CHECK NOT NULL / NOT EMPTY `OC_REQUERIDA`)
- `numero_factura` (VARCHAR(50) NULL)
- `cantidad_disponible` (INTEGER NOT NULL DEFAULT 1 CHECK >= 0)
- `estado` (VARCHAR(30) DEFAULT 'DISPONIBLE' CHECK (DISPONIBLE, EN_TRANSITO, ASIGNADA, BAJA))
- `ubicacion_fisica` (VARCHAR(100) NULL)
- `fecha_ingreso` (TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP)

---

## 3. Reglas de Negocio Duras (Backend Validations HTTP 422)

1. **`COSTO_CERO_NO_PERMITIDO`**: No se puede registrar ningún ingreso a bodega con `costo_adquisicion <= 0`.
2. **`OC_REQUERIDA`**: El campo `numero_oc` es estrictamente obligatorio para ingresar existencias a bodega.
3. **`REPUESTO_NO_CORRESPONDE`**: Al despachar repuestos a una OT, el código de barras escaneado debe corresponder a un producto planificado en esa OT.
4. **`SCOPE_EMPRESA_NO_AUTORIZADO`**: Todo query valida `id_empresa = req.user.id_empresa`.

---

## 4. Endpoints REST API (`/api/inventario`)

- `GET /api/inventario/bodegas` — Listado de bodegas filtradas por `id_empresa`.
- `POST /api/inventario/bodegas` — Creación de bodega.
- `PUT /api/inventario/bodegas/:id` — Actualización de bodega.
- `GET /api/inventario/productos` — Catálogo de productos paginado.
- `POST /api/inventario/productos` — Registro de nuevo producto.
- `GET /api/inventario/existencias` — Stock físico en bodegas.
- `POST /api/inventario/existencias/ingresar` — Ingreso de existencias (Aplica validaciones duras HTTP 422).
- `POST /api/inventario/existencias/baja` — Registro de baja con motivo obligatorio.
- `POST /api/inventario/traspasos` — Inicio de traspaso entre bodegas.
- `POST /api/inventario/traspasos/:id/recibir` — Confirmación de recepción de traspaso.
- `POST /api/inventario/despacho` — Despacho de material imputado a OT.
- `GET /api/inventario/alertas/stock` — Reporte de productos bajo nivel mínimo.

---

## 5. Rebaja Autónoma sin OT (`Rebaja sin OT` — Insumos Generales, Limpieza y EPPs Transitorios)

Módulo dedicado en Bodega para rebajar stock libre sin requerir una Orden de Trabajo (ej. útiles de aseo, insumos generales y entrega transitoria de EPPs previa al futuro módulo de pedidos de Prevencionista), dejando trazabilidad nominal obligatoria de quién autorizó por correo y respaldo documental opcional vía `LG-Storage`.

### Checklist Obligatorio de 5 Eslabones E2E

1. **Eslabón 1 — Captura en UI (`DespachoConsumoView.vue`, `/inventario/despacho`):**
   - Tercera pestaña dedicada **`Rebaja sin OT`** (junto a `Salida a OT` y `Devolución a Bodega`, sin tocar ni mezclar la lógica de imputación a OT).
   - **RBAC:** Acceso exclusivo para roles **`GSP_BODEGA`** y **`ADMIN` / `ADMINISTRADOR`**.
   - **Campos del formulario / modal:**
     - Existencia (`id_producto` × `id_ubicacion` con stock `LIBRE > 0`) y `cantidad` (> 0 y ≤ disponible).
     - `categoria_consumo`: `INSUMO_LIMPIEZA` (*Insumo General / Limpieza*) | `EPP_TRANSITORIO` (*EPP — Transitorio previo a Prevencionista*).
     - `receptor_area_persona` *(obligatorio)*: persona que retira o área destino.
     - `autorizado_por_nombre` *(obligatorio)* y `autorizado_por_correo` *(opcional/recomendado)* + `fecha_autorizacion` *(default fecha actual)*.
     - **Respaldo de correo (`id_doc_autorizacion`):** carga opcional (`.pdf`, `.png`, `.jpg`, `.eml`, `.msg`) vía `POST /v1/storage/upload` (`modulo = 'general'`), prohibido Base64.
     - `observaciones` *(obligatorio)*.

2. **Eslabón 2 — Contrato API (`/api/inventario/rebajas-sin-ot`):**
   - `GET /api/inventario/rebajas-sin-ot` — Lista el historial de rebajas sin OT filtrable por texto/categoría/fechas, exponiendo `id_doc_autorizacion` y `/api/archivo/ver/:id_doc_autorizacion`.
   - `POST /api/inventario/rebajas-sin-ot` — Registra atómicamente la rebaja (`tipo_movimiento = 'SALIDA_AUTONOMA'`, `documento_tipo = 'REBAJA_SIN_OT'`, folio `RSO-YYMM-XXXX`) validando RBAC (`GSP_BODEGA` / `ADMIN`), stock `LIBRE` con `FOR UPDATE OF s`, rechazo `HTTP 422` ante Base64 o datos obligatorios faltantes.

3. **Eslabón 3 — Persistencia Relacional PostgreSQL (`tinv_movimiento`):**
   - Columnas agregadas en `tinv_movimiento`:
     - `categoria_consumo VARCHAR(40) NULL`
     - `receptor_area_persona VARCHAR(150) NULL`
     - `autorizado_por_nombre VARCHAR(150) NULL`
     - `autorizado_por_correo VARCHAR(150) NULL`
     - `fecha_autorizacion DATE NULL`
     - `id_doc_autorizacion INTEGER NULL REFERENCES tfmg_file(id_doc) ON DELETE SET NULL`
   - Descuenta `tinv_stock.cantidad_fisica` (`LIBRE`) y registra `costo_unitario_pmp`, `stock_anterior`, `stock_posterior`, sin contaminar `BAJA_INVENTARIO` (mermas/scrap) ni costos de OTs de Taller.

4. **Eslabón 4 — Visualización Interna en Consola Web:**
   - Bitácora dedicada dentro de la pestaña **`Rebaja sin OT`** mostrando folio, fecha, producto/SKU, casillero, cantidad, categoría (`Insumo` / `EPP`), quién retira, **Autorizado por**, ejecutor en Bodega, impacto PMP y botón `Ver Respaldo` si existe `id_doc_autorizacion`.
   - Visibilidad automática en el Historial Kardex por producto (`getKardexMovimientos`).

5. **Eslabón 5 — Respaldo Documental (`LG-Storage`):**
   - Descarga/visualización directa del correo o captura de autorización en 1 clic mediante `/api/archivo/ver/:id_doc_autorizacion` (`tfmg_file`).
