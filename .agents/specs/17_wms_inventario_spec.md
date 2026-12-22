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
   - **Campos del formulario / modal (soporte Batch Multi-SKU):**
     - **Lista/Tabla de Ítems a Rebajar (`1..50` líneas por envío):** buscador reactivo por SKU/nombre + casillero (`id_ubicacion` con stock `LIBRE > 0`) + `cantidad` (> 0 y ≤ disponible) con botón `+ Agregar a la Lista`, tabla editable inline de ítems agregados, subtotal PMP por línea y totalizador del retiro (evitando pares duplicados `id_producto × id_ubicacion` en el mismo lote).
     - `categoria_consumo`: `INSUMO_LIMPIEZA` (*Insumo General / Limpieza*) | `EPP_TRANSITORIO` (*EPP — Transitorio previo a Prevencionista*).
     - `receptor_area_persona` *(obligatorio)*: persona que retira o área destino.
     - `autorizado_por_nombre` *(obligatorio)* y `autorizado_por_correo` *(opcional/recomendado)* + `fecha_autorizacion` *(default fecha actual)*.
     - **Respaldo de correo (`id_doc_autorizacion`):** carga opcional (`.pdf`, `.png`, `.jpg`, `.eml`, `.msg`) vía `POST /v1/storage/upload` (`modulo = 'general'`), prohibido Base64.
     - `observaciones` *(obligatorio)*.

2. **Eslabón 2 — Contrato API (`/api/inventario/rebajas-sin-ot`):**
   - `GET /api/inventario/rebajas-sin-ot` — Lista el historial de rebajas sin OT filtrable por texto/categoría/fechas, exponiendo `id_doc_autorizacion` y `/api/archivo/ver/:id_doc_autorizacion`.
   - `POST /api/inventario/rebajas-sin-ot` — Registra atómicamente en una sola transacción (`BEGIN ... COMMIT`) el lote `lineas: [{ id_producto, id_ubicacion, cantidad, categoria_consumo? }]` (con retrocompatibilidad para payload unitario `{ id_producto, id_ubicacion, cantidad }`), generando un único folio correlativo `RSO-YYMM-XXXX` compartido por todas las líneas del retiro (`tipo_movimiento = 'SALIDA_AUTONOMA'`, `documento_tipo = 'REBAJA_SIN_OT'`), validando RBAC (`GSP_BODEGA` / `ADMIN` / `ADMINISTRADOR`), stock `LIBRE` con `FOR UPDATE OF s` ordenado determinísticamente por `(id_producto, id_ubicacion)` y rechazo `HTTP 422` ante Base64, líneas duplicadas o datos obligatorios faltantes.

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

---

### 5.1. Ampliación Batch Multi-SKU (`REQ-1272` — Retiro Conjunto en `Rebaja sin OT`)

Para agilizar retiros semanales o conjuntos de múltiples insumos/EPPs sin romper la atomicidad del Kardex ni la lógica de `Salida a OT`:

1. **Aislamiento de Dominio:**
   - Aplica exclusivamente a la 3ª pestaña **`Rebaja sin OT`** de `DespachoConsumoView.vue` (`/inventario/despacho`) y al endpoint `/api/inventario/rebajas-sin-ot`. No altera `Salida a OT` (`tmnt_ot*`), `Devolución a Bodega` ni `BAJA_INVENTARIO`.

2. **Flujo UI del Carrito Multi-SKU (`DespachoConsumoView.vue`):**
   - **Selección y Agregado:** El usuario busca por SKU/nombre entre productos con `stock_disponible ?? stock_fisico > 0`, selecciona un casillero con `disponible = cantidad_fisica - cantidad_reservada > 0`, ingresa `cantidad` (`> 0` y `<= disponible`) y presiona **`+ Agregar a la Lista`**.
   - **Acumulación sin Duplicados:** Si el mismo par `(id_producto, id_ubicacion)` ya está en el carrito, suma la cantidad validando que el acumulado no supere `disponible` (en caso contrario muestra toast de error y bloquea el agregado).
   - **Tabla Editable del Lote (`Ítems en esta Rebaja (N)`):** Muestra `SKU / Producto`, `Casillero`, `Disponible`, `Cantidad` editable inline (`> 0` y `<= disponible`), `Subtotal PMP` y acción `Quitar ✕`, más totalizador **`Total Lote PMP`**.
   - **Cabecera Compartida y Envío:** `categoria_consumo` (`INSUMO_LIMPIEZA` | `EPP_TRANSITORIO`), `receptor_area_persona` *, `autorizado_por_nombre` *, `autorizado_por_correo` *(opcional)*, `fecha_autorizacion` * *(default hoy)*, respaldo opcional `LG-Storage` (`id_doc_autorizacion`) y `observaciones` *. El botón **`Confirmar Rebaja sin OT (N ítem/s)`** envía un único `POST /api/inventario/rebajas-sin-ot`.

3. **Contrato API de Entrada (`POST /api/inventario/rebajas-sin-ot`):**
   - **Payload Batch Canónico (`1..50` ítems):**
     ```json
     {
       "lineas": [
         { "id_producto": 101, "id_ubicacion": 3, "cantidad": 2, "categoria_consumo": "INSUMO_LIMPIEZA" },
         { "id_producto": 205, "id_ubicacion": 4, "cantidad": 5, "categoria_consumo": "INSUMO_LIMPIEZA" }
       ],
       "categoria_consumo": "INSUMO_LIMPIEZA",
       "receptor_area_persona": "Juan Pérez / Taller Central",
       "autorizado_por_nombre": "Alfonso Porperrello",
       "autorizado_por_correo": "aporperello@arriendosanpablo.cl",
       "fecha_autorizacion": "2026-12-22",
       "id_doc_autorizacion": 3668,
       "observaciones": "Entrega semanal de insumos de aseo y guantes"
     }
     ```
   - **Retrocompatibilidad Unitaria:** Si `body.lineas` no viene informado pero llegan `id_producto`, `id_ubicacion` y `cantidad` en raíz, el controlador normaliza automáticamente a un arreglo `lineas` de 1 elemento.

4. **Catálogo Cerrado de Rechazos `HTTP 422` (y Auth `401`/`403`):**
   - `401` (`TOKEN_FALTANTE` / `TOKEN_NO_DESCIFRABLE` / `TOKEN_EXPIRADO` / `TOKEN_FIRMA_INVALIDA` / `USUARIO_INACTIVO` / `USUARIO_NO_EXISTE`) vía `verifyToken` + `verificarUsuarioJwtRequest`.
   - `403 ROL_NO_AUTORIZADO` si el usuario en `tsec_user_roles` no posee al menos uno de `GSP_BODEGA`, `ADMIN` o `ADMINISTRADOR`.
   - `422 BASE64_PROHIBIDO_LG_STORAGE` si cualquier campo contiene `data:<mime>;base64,`.
   - `422 LINEAS_OBLIGATORIAS` (0 ítems) / `422 MAX_LINEAS_EXCEDIDO` (> 50 ítems).
   - `422 ID_PRODUCTO_OBLIGATORIO` / `422 ID_UBICACION_OBLIGATORIO` / `422 CANTIDAD_INVALIDA` / `422 CATEGORIA_CONSUMO_INVALIDA`.
   - `422 LINEAS_DUPLICADAS_EN_LOTE` si se repite el mismo par `(id_producto, id_ubicacion)` dentro de `lineas[]`.
   - `422 RECEPTOR_OBLIGATORIO` / `422 AUTORIZADO_POR_OBLIGATORIO` / `422 CORREO_AUTORIZADOR_INVALIDO` / `422 FECHA_AUTORIZACION_INVALIDA` / `422 OBSERVACIONES_OBLIGATORIO` / `422 ID_DOC_AUTORIZACION_INVALIDO`.
   - `422 DOC_AUTORIZACION_NO_EXISTE` (FK `tfmg_file` inexistente) / `422 PRODUCTO_NO_ENCONTRADO` / `422 STOCK_INSUFICIENTE`.

5. **Atomicidad Transaccional y Contrato de Salida (`HTTP 201`):**
   - Toda la operación corre en una sola transacción `BEGIN ... COMMIT`.
   - Las líneas se ordenan determinísticamente por `(id_producto ASC, id_ubicacion ASC)` antes de bloquear `tinv_stock` (`estado_stock = 'LIBRE' FOR UPDATE OF s`) para prevenir deadlocks.
   - Se valida el stock de **todas** las líneas antes de ejecutar cualquier `UPDATE`/`INSERT`; si falla una línea, `ROLLBACK` total sin rebajas parciales.
   - Se consume **una sola vez** `nextval('seq_tinv_rebaja_sin_ot_folio')` generando un folio único `RSO-YYMM-XXXX` compartido por todos los asientos `SALIDA_AUTONOMA` / `REBAJA_SIN_OT` del lote en `tinv_movimiento` (sin requerir nueva DDL).
   - **Respuesta `HTTP 201`:**
     ```json
     {
       "success": true,
       "data": {
         "documento_folio": "RSO-2612-0002",
         "total_lineas": 2,
         "valor_total_lote": 18500,
         "items": [ { "id": 34, "sku": "...", "cantidad_rebajada": 2, "valor_total": 6500, "...": "..." } ]
       },
       "message": "Rebaja autónoma RSO-2612-0002 (2 ítems) registrada exitosamente."
     }
     ```
     *(Incluye además los campos del primer ítem en la raíz de `data` para retrocompatibilidad).*

6. **Bitácora, Kardex (`ProductosView.vue`) y Reverso:**
   - En `GET /api/inventario/rebajas-sin-ot` y `GET /api/inventario/kardex`, cada ítem del lote queda individualizado por producto/casillero compartiendo el `documento_folio` `RSO-YYMM-XXXX`, con sus metadatos de receptor, autorizador y enlace `/api/archivo/ver/:id_doc_autorizacion`, siendo reversible individualmente mediante `reversarMovimiento`.
