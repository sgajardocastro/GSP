# Especificación Técnica: Gestor de Oportunidades y Cotizaciones B2B (Spec 16)
**Versión:** 5.0.0 (Consolidación SDD — REQ-1109: Rediseño Estructural en Árbol por Líneas de Servicio — Arquitectura de 2 Capas Servicio/Recurso, Proyección Dual-Write Retrocompatible y Feature Flag de Desacople en DEV — 05-Nov-2026)

## 1. Objetivo y Alcance
Transformar el enfoque básico de "simulador de tarifas" en una herramienta **Enterprise (Gestor de Oportunidades & Pipeline Operacional)** capaz de estructurar negocios de alto valor (High-Ticket B2B). Este módulo modela de forma determinística la complejidad operativa, técnica y financiera desde la captación del prospecto comercial hasta la transferencia formal a Operaciones (Asignación de Recursos, Acreditaciones y Preparación de Salida en Patio).

---

## 2. Modelo Canónico de Datos: `Oportunidad Comercial / OT`
El objeto de oportunidad no es solo una tarifa por horas, sino un expediente integral comercial, técnico y relacional respaldado en PostgreSQL (`tpry_proyecto`, `tpry_rel_persona`, `tpry_rel_equipo`):

```javascript
{
  id_proyecto: 69,
  id_empresa_emisora: "9", // SAN PABLO, BESTMAQ, LOGISTICA DEL SUR, ROYAL RENTAL
  id_proyecto_estado: 4,   // FSM Canónica: 1..8, 99
  rut_cliente: "76.123.456-7",
  razon_social: "CONSTRUCTORA POCURO SPA",
  contacto_nombre: "Juan Pérez",
  contacto_telefono: "+56 9 8765 4321",
  contacto_email: "jperez@pocuro.cl",
  tipo_pago: "transferencia", // efectivo, transferencia, credito, debito, cheque, otros
  prioridad: "normal",        // normal, alta
  
  // 1. Matriz de Requerimientos Comerciales Mandatorios (Flags Booleanos y Distancia Vial)
  requiere_oc_hes: true,
  requiere_acreditacion: true,
  distancia_km: 85,             // Antecedente comercial de distancia vial de IDA desde Casa Matriz (Panamericana Sur Km 678, Temuco)
  regimen_operacional: "RURAL", // Definido en Verificación de Operaciones (Pestaña 2): "URBANO" | "RURAL"
  requiere_rigger: true,
  requiere_prevencionista: false,
  cliente_pone_combustible: false,

  // 2. Viabilidad y Faena (Site Visit / Maniobra)
  siteVisit: {
    obra_nombre: "Montaje Estructura Parada de Planta 2026",
    obra_direccion: "Ruta 5 Sur Km 450",
    obra_ciudad: "Laja",
    fecha_hora_inicio: "2026-09-01T08:00",
    fecha_hora_termino: "2026-09-02T18:00",
    peso_carga: "45 Ton",
    radios_trabajo: "18 m",
    alturas_trabajo: "24 m",
    tipo_carga: "Vigas de Acero Estructural",
    volumen_carga: "Medio"
  },

  // 3. Estructurador de Servicios (Líneas Comerciales Base Canónicas)
  lines: [
    {
      _uid: "line-base-101",
      id_item: 1,
      tipo: "GRUAS TELESCOPICAS",
      subcategoria: "220 TON",
      descripcion: "Grúa Telescópica 220 Ton",
      unidad: "Horas Diarias Minimas",
      pisoMinimo: 8.0,
      cantidad: 2, // 2 jornadas / días
      valorUnitario: 120000, // $/hora (Subtotal = 2 * 8 * 120.000 = $1.920.000)
      equipo_asignado_id: "HW-8842",
      operador_asignado_id: 101,
      fecha_plan_ini: "2026-09-01",
      fecha_plan_fin: "2026-09-02",
      is_linea_base: true
    },
    {
      _uid: "line-base-102",
      id_item: 2,
      tipo: "TRASLADOS",
      subcategoria: "CAMA BAJA",
      descripcion: "Servicio de Traslado / Flete",
      unidad: "Traslado",
      pisoMinimo: 0,
      cantidad: 1,
      valorUnitario: 500000,
      is_linea_base: true
    }
  ],

  // 4. Asignaciones Operacionales de Recursos (Pestaña C / OT)
  operacionesAssignment: {
    fecha_salida_plan: "2026-09-01",
    hora_salida_plan: "07:00",
    fecha_fin_plan: "2026-09-02",
    hora_fin_plan: "19:00",
    equipos_extra: [
      {
        _uid: "ex-1724205500-12345",
        tipo: "TRASLADOS",
        subcategoria: "CAMA BAJA",
        id_equipo: 5,
        chofer_id: 205,
        rol: "Cama Baja #1",
        fecha_plan_ini: "2026-09-01",
        fecha_plan_fin: "2026-09-02"
      }
    ],
    aparejos: {
      estrobos: true,
      eslingas: true,
      grilletes: true,
      pulpos_cadena: false,
      cadenas: false,
      balancines: false,
      canastillos: false,
      otros_accesorios: false
    }
  }
}
```

---

## 3. UI / UX: Diseño de Interfaz y Reglas Visuales

La pantalla principal (`GestorOportunidades.vue`) se organiza en dos macro-paneles:

---

### 📋 3.1. Panel Izquierdo: Parametrización Comercial y 6 Flags Obligatorios
Valida la información mercantil de preventa antes de permitir la emisión de cotizaciones formales:

1. **Empresa Emisora (`id_empresa_emisora`):** Selector obligatorio (`SAN PABLO`, `BESTMAQ`, `LOGISTICA DEL SUR`, `ROYAL RENTAL`).
2. **Mandante (Autocomplete `tpar_empresas`):**
   - Búsqueda reactiva por Razón Social o RUT.
   - Autocompleta: Razón Social, RUT, Dirección Comercial y Giro.
3. **Contacto Mandante:** Selector (`contacto_id`) que rellena Nombre, Teléfono y Correo.
4. **Tipo de Pago:** Selector (`transferencia`, `credito`, `efectivo`, `debito`, `cheque`, `otros`).
5. **Matriz de Requerimientos Comerciales y Control de Distancia Vial:**
   - **`distancia_km` (Input Numérico de Ida — Antecedente para Operaciones):** Distancia vial estimada de IDA desde Casa Matriz (Panamericana Sur Km 678, Temuco). En Preventa Comercial se registra como antecedente obligatorio sin imponer bloqueos de casos sobre el estructurador.
   - **`requiere_oc_hes`:** Bloquea facturación final hasta carga de OC formal.
   - **`requiere_acreditacion`:** Habilita matriz documental de faena en Operaciones.
   - **`requiere_rigger`:** Sincronizado bidireccionalmente con `PERSONAL CERTIFICADO ➔ RIGGER`.
   - **`requiere_prevencionista`:** Sincronizado bidireccionalmente con `PERSONAL CERTIFICADO ➔ PREVENCIONISTA`.
   - **`cliente_pone_combustible`:** Exigencia contractual explícita reflejada en el PDF de cotización.

---

### 🏗️ 3.2. Panel Derecho: Pestaña 1 (Site Visit & Viabilidad)
- **Ventana Operativa Obligatoria:** `fecha_inicio_plan` + `hora_inicio_plan` y `fecha_fin_plan` + `hora_fin_plan`. Bloqueante para emitir cotización.
- **Datos de Faena:** Nombre de Obra, Dirección y Comuna/Ciudad.
- **Ingeniería de Maniobra y Dimensiones Explícitas (Feedback Natalia Giselini):**
  - Desglose de cubicación en **3 campos numéricos independientes**: `Largo (m) × Ancho (m) × Alto (m)`.
  - Cálculo reactivo automático en vivo: \( \text{Volumen} = \text{Largo} \times \text{Ancho} \times \text{Alto} \) en \( \text{m}^3 \).
  - Detalle de Servicio, Tipo de Carga, Peso (Ton), Radios y Alturas de Trabajo.
- **Precarga de Contacto en Faena:** Al marcar `[x] Requiere Visita a Terreno`, el sistema precarga por defecto el nombre, teléfono y correo del contacto comercial principal (`contacto_nombre`, `contacto_telefono`, `contacto_email`), permitiendo editarlo únicamente si el receptor en obra es diferente.
- **Auto-Guardado (Upsert) de Contactos:** Al ingresar manualmente un nuevo contacto sin ID en la libreta, se registra automáticamente en `tpar_contactos` asociado a la empresa cliente para su reutilización futura.
- **Gestión de Inspecciones Previas en Preventa:**
  - Despliegue de tarjetas de visita asociadas (`visitasDelProyecto`) respetando estrictamente el ciclo de vida oficial (ver Sección 3.7).
  - Eliminación definitiva de botones legacy de importación arbitraria (`[ Cargar ]`).

---

### 📍 3.7. Gestión Canónica de Visitas Técnicas a Terreno (Pestaña 1 y Pestaña 2)
La gestión de visitas técnicas a terreno (Template 80: `Visita Terreno`) opera de forma determinística bajo los estándares del motor de flujos (`tsrv_survey` / `tflw_*`):

#### 1. Ciclo de Vida y Visibilidad de Acciones por Estado Real:
| Estado Real BD (`estado_srv`) | Badge Visual | Botones Habilitados | Acciones Prohibidas / Ocultas |
| :--- | :---: | :--- | :--- |
| **`PLANIFICADO` / `Creado` / `Asignada`** | 🟡 `PLANIFICADO` | `[ 🔄 Reasignar ]` | ❌ Cero `Ver Web` (no iniciada)<br>❌ Cero `PDF Informe` (no existe) |
| **`En Proceso` / `En Ejecución`** | 🔵 `EN PROCESO` | `[ 🌐 Ver Web ]` | ❌ Cero `Reasignar` (en faena)<br>❌ Cero `PDF Informe` (no concluida) |
| **`VERIFICACION` / `APROBADO`** | 🟢 `APROBADO` / `VERIFICACIÓN` | `[ 🌐 Ver Web ]`<br>`[ 📄 PDF Informe ]` | ❌ **Prohibido Reasignar** (inspección concluida y formalizada) |

#### 2. Reglas de Invarianza y Persistencia:
1. **Invariante de Existencia:** Si existen registros en `tsrv_survey` asociados al proyecto (`visitasDelProyecto.length > 0`) o respaldos digitalizados en `tpry_visita_manual` (`visitasManualesProyecto.length > 0`), el sistema fuerza reactivamente `siteVisit.visita_terreno = true` e impide de forma absoluta la visualización del banner *"Comercial no requirió visita"*.
2. **Persistencia Transaccional al Asignar:** Al confirmar la asignación de inspector desde la web (`asignarInspectorWeb`), además de emitir `POST /api/survey` con Template 80, se persiste inmediatamente `visita_terreno = true` en `tpry_proyecto.json_field.crm_v1` (`PUT /api/proyectos/:id`) garantizando la permanencia del estado tras cerrar sesión o reingresar.
3. **Reasignación Oficial:** Toda reasignación de técnico inspector se ejecuta mediante el endpoint canónico del core `PUT /survey/UpdPlan/:id` con `{ id_user: nuevo_id }` y registro de traza en `header_exec`.
4. **Convivencia con Visitas Técnicas Manuales en Papel (`REQ-1240`):** Cuando el levantamiento en terreno se ejecuta en formato impreso sin aplicación móvil, su descarga de formulario oficial en blanco y la carga digital de **1 PDF escaneado + hasta 3 fotografías** se rigen por la **Sección 33** (`tpry_visita_manual` + `LG-Storage` `id_doc`).

---

### 🔍 3.8. Pestaña 2: Validación & Diff (Auditoría de Antecedentes y Limpieza de Traza)
Permite al Coordinador de Operaciones auditar la cotización enviada por Comercial frente a las condiciones reales de ejecución:
1. **Definición Obligatoria de Política Operacional (`URBANO` / `RURAL`) y Facultad de Devolución a Comercial:**
   - **Respuesta Obligatoria de Operaciones (Cero Preselección Automática en `id_proyecto_estado = 3`):** El Coordinador de Operaciones revisa el antecedente `distancia_km` registrado por Comercial y debe seleccionar **obligatoriamente** en el sistema si al servicio se le aplica la **Política Urbana (`URBANO`)** o la **Política Rural (`RURAL`)** (`operacionesAssignment.regimen_operacional`, con flag `regimen_operacional_confirmado = true` persistido en `json_field.ejecucion_v1` y `json_field.crm_v1`). No se permite preseleccionar automáticamente por distancia ni autorizar el requerimiento hacia `3. Asignación de Recursos` sin esta respuesta explícita.
   - **Devolución a Comercial con Motivo de Rechazo y Fecha de Devolución:** Si al revisar los antecedentes el Coordinador detecta que la estructura cotizada no se ajusta a la realidad operativa del servicio (ej. omisión de un flete, equipo de apoyo o condición necesaria), dispone del botón directo **`[ ↩️ Devolver a Preventa Comercial ]`** (`volverACotizar`), registrando obligatoriamente el **Motivo de Rechazo (`motivo_reverso_verificacion`)**, la **Fecha de Devolución (`fecha_reverso_verificacion`)** y el **Usuario (`usuario_reverso_verificacion`)**, visibles en alerta destacada tanto en `1. Preventa Comercial` como en `2. Validación & Diff`.
2. **Limpieza de Traza Visual (Cero Etiquetas Invasivas):**
   - **Líneas Nuevas:** Si la línea fue agregada posteriormente (`!isOriginalLine`), se marca únicamente con un badge sobrio `[ + Nueva Línea ]`, eliminando de raíz cajas tachadas innecesarias.
   - **Campos Modificados:** Se destacan sutilmente con borde de advertencia (`border-amber-500/50`) y tooltip contextual nativo `title="Valor Preventa: ..."` al pasar el cursor, preservando la legibilidad limpia de la celda.
3. **Gestión de Visitas Técnicas Obligatorias:** Si Comercial no solicitó visita pero la criticidad de la maniobra lo amerita, Operaciones dispone del botón directo `[ 📍 Exigir Visita Técnica Obligatoria ]`.

---

### 💰 3.3. Estructurador de Servicios Contextual (`lines`)
El estructurador de servicios opera en dos modalidades idénticas y sincronizadas: en Pestaña 1 (Preventa Comercial) y en Pestaña 2 (Validación Técnica Operaciones). Su diseño obedece al principio de **Inputs Contextuales por Tipo de Cobro**, garantizando que el usuario solo ingrese las magnitudes físicas requeridas por la modalidad de contratación pactada.

#### 1. Cabecera Oficial de la Grilla (Frontend CRM):
| Unidad de Cobro | Cantidad(es) | Valor Unitario | Subtotal |
| :--- | :--- | :---: | :---: |

#### 2. Catálogo Cerrado de Unidades Canónicas en Estructurador (Vigente `REQ-1258`) y Reglas de Captura:
> **Actualización SSOT (`REQ-1258`):** Se amplía y cierra el catálogo oficial de unidades de medida disponibles en el Estructurador (`unidadesMedidaDisponibles`), se incorpora **`Hora Efectiva`** (sin piso mínimo), se retira la etiqueta ambigua **`Diario`** para nuevas cotizaciones en favor de **`Valor Fijo Diario`** (manteniendo homologación automática retrocompatible al abrir OTs históricas), se desglosan las modalidades de traslado (`Traslado Ida`, `Traslado Vuelta`, `Traslado Ida y Vuelta`) y se formaliza el candado de combinaciones válidas **`SPEC-129`** (ver detalle E2E completo en **§36**).

1. **`Hora Efectiva` (`HORA_EFECTIVA` — Cobro por Hora Real Sin Piso Mínimo):**
   - **Campos Requeridos:**
     * `Días` (`cantidad_dias`): Referencia de planificación $\ge 1$. Default: $1$.
     * `Horas` (`cantidad_horas`): Estimación comercial horaria ($> 0$), con **`pisoMinimo = 0`** fijado y oculto (no garantiza piso mínimo diario de $8\text{ hrs}$).
     * `Valor Unitario` (`valor_unitario`): Tarifa pactada por hora efectiva trabajada ($\$/\text{hora}$ neto).
   - **Fórmula Matemática Determinística:**
     $$\text{Subtotal} = \text{cantidad\_dias} \times \text{cantidad\_horas} \times \text{valor\_unitario}$$

2. **`Horas Dia Minimas` / `Horas Diarias Minimas` (`HRS_DIA_MIN` — Operación Diaria con Piso Garantizado):**
   - **Campos Requeridos:**
     * `Días` (`cantidad_dias`): Número entero entre $1$ y $30$. Default: $1$.
     * `Horas` (`cantidad_horas` / `pisoMinimo`): Horas mínimas diarias garantizadas por jornada, entre $1$ y $24$. Default: $8$.
     * `Valor Unitario` (`valor_unitario`): Tarifa pactada en pesos chilenos por hora de servicio ($\$/\text{hora}$ neto).
   - **Fórmula Matemática Determinística:**
     $$\text{Subtotal} = \text{cantidad\_dias} \times \text{cantidad\_horas} \times \text{valor\_unitario}$$

3. **`Horas Mes Minimas` (`HRS_MES_MIN` — Arriendo/Servicio Mensual por Bolsa de Horas):**
   - **Campos Requeridos:**
     * `Meses` (`cantidad_meses`): Número entero $\ge 1$. Default: $1$.
     * `Horas` (`cantidad_horas` / `pisoMinimo`): Horas mínimas mensuales pactadas, $> 1$. Default: $180$.
     * `Valor Unitario` (`valor_unitario`): Tarifa pactada por hora de servicio ($\$/\text{hora}$ neto).
   - **Fórmula Matemática Determinística:**
     $$\text{Subtotal} = \text{cantidad\_meses} \times \text{cantidad\_horas} \times \text{valor\_unitario}$$

4. **`Valor Fijo` (`VALOR_FIJO` — Servicio Global Cerrado / Suma Alzada):**
   - **Campos Requeridos:**
     * `Cantidad` (`cantidad`): Unidades de servicio $\ge 1$. Default: $1$. **`pisoMinimo = 0`**.
     * `Valor Unitario` (`valor_unitario`): Tarifa pactada por el servicio global ($\$$ neto).
   - **Fórmula Matemática Determinística:**
     $$\text{Subtotal} = \text{cantidad} \times \text{valor\_unitario}$$

5. **`Valor Fijo Diario` (`VALOR_FIJO_DIARIO` — Tarifa Plana por Jornada / Día):**
   - **Campos Requeridos:**
     * `Días` (`cantidad_dias` / `cantidad`): Días pactados $\ge 1$. **`pisoMinimo = 0`** (sin multiplicar por $8\text{ hrs}$).
     * `Valor Unitario` (`valor_unitario`): Tarifa plana diaria ($\$/\text{día}$ neto).
   - **Fórmula Matemática Determinística:**
     $$\text{Subtotal} = \text{cantidad\_dias} \times \text{valor\_unitario}$$

6. **`Valor Fijo Mensual` (`VALOR_FIJO_MENSUAL` — Canon Mensual Plano):**
   - **Campos Requeridos:**
     * `Meses` (`cantidad_meses` / `cantidad`): Períodos mensuales $\ge 1$ (`1 mes = 30 días` en `RENTAL`). **`pisoMinimo = 0`** (sin multiplicar por $180\text{ hrs}$).
     * `Valor Unitario` (`valor_unitario`): Canon mensual plano ($\$/\text{mes}$ neto).
   - **Fórmula Matemática Determinística:**
     $$\text{Subtotal} = \text{cantidad\_meses} \times \text{valor\_unitario}$$

7. **`Traslado Ida`, `Traslado Vuelta` y `Traslado Ida y Vuelta` (`TRASLADO_IDA`, `TRASLADO_VUELTA`, `TRASLADO_IDA_VUELTA`):**
   - **Campos Requeridos:**
     * `Cantidad` (`cantidad`): Número de traslados $\ge 1$. Default: $1$. **`pisoMinimo = 0`**.
     * `Valor Unitario` (`valor_unitario`): Tarifa pactada por el traslado ($\$$ neto). En líneas únicas de traslado se cobra al **$100\%$** (prohibido dividir `/ 2`).
   - **Fórmula Matemática Determinística:**
     $$\text{Subtotal} = \text{cantidad} \times \text{valor\_unitario}$$

#### 4. Regla de Asociación Estricta por Categoría y Matriz `SPEC-129`:
- **Categoría `TRASLADOS` / `Solo Traslado`:** Si `line.tipo === 'TRASLADOS'` o `linea_negocio === 'SOLO_TRASLADO'`, solo se permiten unidades de traslado (`Traslado Ida`, `Traslado Vuelta`, `Traslado Ida y Vuelta`) o `Valor Fijo`; **se bloquean unidades horarias o mensuales** (`validarReglaMatrizSpec129`).
- **Categoría `RENTAL`:** Solo admite `Valor Fijo Diario` o `Valor Fijo Mensual` (`REQ-1209`, `SPEC-129`); **se bloquean unidades horarias**.
- **Desbloqueo:** En categorías de izaje con operador, el selector habilita las opciones válidas del catálogo cerrado e inicializa `pisoMinimo = 0` automáticamente cuando se elige una unidad no horaria o `Hora Efectiva`.

#### 3. Estructura y Renderizado en el Documento Oficial PDF (`proyectoModel.js`):
La tabla de servicios del PDF de cotización debe reflejar idéntica consistencia visual y matemática con la grilla del CRM:
- **Cabecera Oficial PDF:**
  `Item | Descripción del Servicio | Unidad de Cobro | Cantidad(es) / Base | Tarifa Unitario | Subtotal (Neto)`
- **Orden Canónico de Columnas (Espejo de la Web):**
  1. `Item`: Correlativo numérico (1, 2, 3...).
  2. `Descripción del Servicio`: Título destacado con `Categoría — Subcategoría` en negrita, seguido de la `Descripción` comercial limpia. Queda estrictamente prohibido imprimir variables de depuración interna o campos vacíos (`FECHA PLAN INI`, `OPERADOR ASIGNADO ID`, etc.).
  3. `Unidad de Cobro`: Nombre formal de la modalidad pactada (`Hora Efectiva`, `Horas Dia Minimas`, `Horas Mes Minimas`, `Valor Fijo`, `Valor Fijo Diario`, `Valor Fijo Mensual`, `Traslado Ida`, `Traslado Vuelta`, `Traslado Ida y Vuelta`).
  4. `Cantidad(es) / Base`:
     * Para `Hora Efectiva`: Imprime horas estimadas sin glosa de piso mínimo (oculta `Piso Mínimo: 8 hrs` cuando `piso === 0`).
     * Para `Horas Dia Minimas` / `Horas Diarias Minimas`: Imprime exactamente `${dias} ${dias === 1 ? 'Día' : 'Días'} × ${horas} hrs/día`.
     * Para `Horas Mes Minimas`: Imprime exactamente `${meses} ${meses === 1 ? 'Mes' : 'Meses'} × ${horas} hrs/mes`.
     * Para `Valor Fijo Diario`: Imprime `${dias} ${dias === 1 ? 'Día' : 'Días'}`.
     * Para `Valor Fijo Mensual`: Imprime `${meses} ${meses === 1 ? 'Mes' : 'Meses'}` (indicando base 30 días en `RENTAL`).
     * Para `Traslado*`: Imprime `${cant} ${cant === 1 ? 'Viaje' : 'Viajes'}`.
     * Para `Valor Fijo`: Imprime `${cant} ${cant === 1 ? 'Servicio' : 'Servicios'}`.
  5. `Tarifa Unitario`:
     * Para modalidades por hora (`Hora Efectiva`, `Horas Dia Minimas`, `Horas Mes Minimas`): Imprime explícitamente el sufijo de tiempo: `$ Tarifa / hr`.
     * Para modalidades fijas/periódicas (`Valor Fijo`, `Valor Fijo Diario`, `Valor Fijo Mensual`, `Traslado*`): Imprime `$ Tarifa` (con sufijo `/ día` o `/ mes` cuando corresponda).
  6. `Subtotal (Neto)`: Monto neto final de la fila.
- **Consistencia de Sumatorias:** La suma de los subtotales calculados por línea coincide al $100\%$ con el `Total Neto` del documento, erradicando divergencias entre la grilla del CRM y el PDF impreso.

---

### 🛡️ 3.9. Guardián de Navegación por Estado (Routing Guard) y Normalización Resiliente

#### 1. Regla de Inmutabilidad de Navegación por Estado (State-Based Routing Guard):
- Si el proyecto se encuentra en `id_proyecto_estado < 3` (Estado 1: Oportunidad / Preventa Comercial):
  * El Gestor de Oportunidades se inicializa SIEMPRE y de forma obligatoria en `topTab = 'comercial'`.
  * Queda estrictamente prohibido abrir o renderizar vistas operacionales (`validacion`, `asignacion`, `acreditaciones`, `preparacion_salida`, `reports`, `liquidacion`), aun cuando vengan forzadas por parámetros de consulta en la URL (`?subtab=reports`).
  * El watcher reactivo de la ruta (`route.query.subtab`) evalúa `id_proyecto_estado`: si es menor a $3$, fuerza determinísticamente `topTab.value = 'comercial'` y aborta cualquier redirección operacional.

#### 2. Fallback Determinístico en Torre de Control (`Torre.vue`):
- Al hacer clic sobre cualquier tarjeta de la **Columna 1 (Preventa Comercial / Requerimiento Registrado)**, la llamada a navegación debe ser explícita: `abrirProyecto(p.id_proyecto, 'comercial')`.
- En la función global `abrirProyecto(id, subtab = null)`, el fallback por defecto ante la ausencia de parámetro `subtab` debe ser obligatoriamente `'comercial'`, **quedando terminantemente prohibido usar fallbacks operacionales como `'reports'`**.

#### 3. Protocolo de Carga Resiliente y Normalización de Flota (`cargarDatosCotizacion`):
- Al parsear el array `crm.lineas_servicio` almacenado en `json_field`:
  1. Se debe garantizar la declaración obligatoria en el scope de la variable `let mappedTipo = l.tipo || ''`.
  2. Dicha variable debe normalizarse contra el catálogo maestro de equipos (`GRUAS TELESCOPICAS`, `CAMIONES`, `GRUA HORQUILLA`, `MANIPULADOR TELESCOPICO`, `VEHICULOS LIVIANOS`, `PLATAFORMAS`, `TRASLADOS`, `ACCESORIOS`, `PERSONAL CERTIFICADO`, `OTROS`).
  3. Mapeo transparente de datos legados (`REQ-1258`):
     * Etiquetas legacy `'Horas'`, `'Hora'`, `'Hrs'`: si la línea trae `pisoMinimo > 0` (o `horas_minimas > 0`), se homologa a `Horas Dia Minimas` (`HRS_DIA_MIN`) conservando su piso pactado; si `pisoMinimo === 0` (o nulo/vacío sin piso), se homologa a `Hora Efectiva` (`HORA_EFECTIVA`), quedando estrictamente prohibido inventar `8.0` por defecto.
     * Etiquetas legacy `'Diario'`, `'Jornada'`, `'Turno'`, `'Por Dia'` se homologan automáticamente a `Valor Fijo Diario` (`VALOR_FIJO_DIARIO`) con `pisoMinimo = 0`.
     * Etiquetas legacy `'Mensual'` (sin `'Hora'`/`'Hrs'`) se homologan a `Valor Fijo Mensual` (`VALOR_FIJO_MENSUAL`); `'Horas Mensuales Minimas'` / `'Horas Mes Minimas'` se homologan a `Horas Mes Minimas` (`HRS_MES_MIN`).
     * Etiquetas legacy `'Flete'`, `'Viaje'`, `'Traslados'` / `'Traslado'` se homologan a `Traslado Ida y Vuelta` / `Traslado Ida` / `Traslado Vuelta` según correspondencia.
     * Cualquier otra unidad desconocida se transforma a `Valor Fijo` (`VALOR_FIJO`).
  4. Ninguna inconsistencia de datos legados en la base de datos puede provocar un `ReferenceError` ni abortar la inicialización de la pantalla.

---

---

### 🏨 3.4. Matriz de Responsabilidad de Gastos de Pensión (Pestaña 2)
Define la cobertura institucional sin campos monetarios:
1. `Alojamiento`, `Desayuno`, `Almuerzo`, `Cena`, `Traslado de Personal`.
2. Opciones canónicas: `CLIENTE` | `SAN_PABLO` | `NO_APLICA`.

---

### 🚜 3.5. Pestaña 3: Asignación de Recursos OT (Tabla Única de Alta Densidad)
Implementa el estándar de **alta densidad lineal** con una sola cabecera global y 3 segmentos operacionales perfectamente homologados:

#### 1. Cabecera Global Única (`<thead>`):
- `RECURSO / REQUERIMIENTO` (22%): Línea comercial base o concepto operativo.
- `EQUIPO / VEHÍCULO ASIGNADO` (30%): Selector de máquina con insignia semafórica de acreditación (🟢/🟡/🔴).
- `OPERADOR / PERSONAL ASIGNADO` (26%): Selector de personal agrupado con sugerencias inteligentes por cargo + insignia (🟢/🟡/🔴).
- `VENTANA PLANIFICADA` (18%): Rango inline `[ YYYY-MM-DD ➔ YYYY-MM-DD ]`.
- `ACC` (4%): Candado 🔒 (si es línea base comercial protegida) o 🗑️ (si es recurso adicional).

#### 2. Segmentos Operacionales Homólogos (Row Dividers):
- **🚜 Segmento 1: Flota Principal & Operadores de Servicio:** Grúas telescópicas, camiones pluma, grúas horquilla y maquinaria con su operador en la misma fila. Botón `+ Agregar Equipo`.
- **🚚 Segmento 2: Segmento Equipos Traslado & Choferes (Logística):** Camas bajas, ramplas, tractocamiones y camionetas escolta con su respectivo chofer/escolta. **Estructura idéntica y homóloga al Segmento 1** (línea base muestra título + subtítulo técnico; línea agregada muestra 2 dropdowns apilados de Categoría y Subcategoría sin campos de texto arbitrarios). Botón `+ Equipo Traslado`.
- **👷 Segmento 3: Especialistas & Personal Técnico en Terreno:** Riggers certificados, prevencionistas y supervisores en tierra (columna de equipo deshabilitada como `— (Personal en Tierra) —`). Botón `+ Añadir Especialista`.

#### 3. Propagación Global de Tiempos:
- Toolbar superior con `Salida Base` ➔ `Término Faena` y botón **`⚡ Propagar Fechas`**, actualizando en cascada todas las filas del servicio.

---

### 🚦 3.6. Micro-Diálogo de Inspección de Acreditaciones (Inspect-on-Click)
Al hacer clic sobre cualquier insignia semafórica (🟢 `VIG`, 🟡 `VNC`, 🔴 `VNC`):
- Se abre una modal reactiva de alta resolución con el expediente de documentos del equipo o trabajador.
- Muestra el nombre formal del documento, fecha de expiración, días restantes y estado de vigencia.

---

## 4. Origen de Datos de Categorías, Subcategorías y Reglas de Derivación Semántica

Para garantizar fidelidad absoluta con la Base de Datos PostgreSQL y evitar inconsistencias entre conceptos comerciales y activos físicos:

### 4.1. Catálogo Oficial de Categorías en PostgreSQL (Post-Purga)
Se eliminaron de la base de datos las 5 categorías legacy (`1: Equipo (Grúa)`, `2: Equipo (Apoyo)`, `3: Personal`, `4: Escolta`, `5: Otros`) y sus 14 subcategorías. El catálogo canónico activo en `sch_leangsp.tequ_categoria` queda conformado por:

| ID BD | Nombre Categoría Oficial | Total Subcategorías | Activos Principales |
| :---: | :--- | :---: | :--- |
| **40** | `GRUAS TELESCOPICAS` | 11 | Liebherr, Tadano, Grove, XCMG (40T a 250T) |
| **62** | `CAMIONES` | 5 | Tractocamiones, Camiones Pluma, Plataformas, Semirremolques |
| **65** | `GRUA HORQUILLA` | 1 | Hyster y grúas de horquilla |
| **70** | `MANIPULADOR TELESCOPICO` | 1 | Bobcat y manipuladores |
| **72** | `VEHICULOS LIVIANOS` | 4 | Camionetas (Maxus, Silverado, Poer), Jeeps, Furgones, Cuatrimotos |
| **102** | `PLATAFORMAS` | 6 | Plataformas articuladas y alzacargas (Snorkel, Genie) |
| **150** | `OTROS` | 1 | Equipamiento y accesorios generales |
| **151** | `PERSONAL CERTIFICADO` | 4 | Riggers, Operadores, Prevencionistas, Supervisores |

### 4.2. Categorías Sintéticas / Operacionales Inyectadas en Frontend
Existen 3 conceptos operacionales indispensables para estructurar la cotización y la faena que no representan una máquina individual en `tequ_categoria`:
1. **`TRASLADOS` (Logística de Transporte):**
   - Subcategorías: `CAMA BAJA`, `RAMPLA`, `TRACTO CAMIÓN`, `ESCOLTA / GUÍA`.
   - Gobernado reactivamente por la **Matriz de 4 Casos Canónicos** según la distancia estimada de ida (`distancia_km`) y la configuración de contrapesos.
   - Sincronizado automáticamente hacia el Segmento 2 de Asignación OT como línea base protegida (`is_linea_base: true`).
2. **`PERSONAL CERTIFICADO` (Especialistas en Tierra):**
   - Subcategorías: `RIGGER`, `OPERADOR`, `PREVENCIONISTA`, `OTROS`.
   - Vinculado bidireccionalmente a los flags `requiere_rigger` y `requiere_prevencionista`.
3. **`OTROS` (Conceptos Varios):**
   - Subcategoría: `OTROS`.

---

### 4.3. Regla de Derivación Semántica por Subcategoría (`TRASLADOS`)
En la base de datos física (`tequ_equipo`), las máquinas de apoyo logístico residen en sus categorías mecánicas reales:
* Camas Bajas, Ramplas y Tracto Camiones residen bajo la categoría **`CAMIONES`** (subcategorías `SEMIREMOLQUE`, `TRACTOCAMION`, `CAMION PLATAFORMA`).
* Camionetas Escolta/Guía residen bajo la categoría **`VEHICULOS LIVIANOS`** (subcategorías `CAMIONETA`, `JEEP`).

Por ende, cuando una línea comercial o recurso de traslado posee categoría **`TRASLADOS`**, la función de filtrado de flota `getEquiposFiltradosPorLinea(line)` **omite el filtro estricto por nombre de categoría** y aplica una **resolución semántica directa por subcategoría sobre todo el parque de flota**:

| Subcategoría Seleccionada | Criterio de Búsqueda en Flota (`tequ_equipo`) | Modelos y Patentes Resueltas |
| :--- | :--- | :--- |
| **`CAMA BAJA`** | Subcategoría `SEMIREMOLQUE` con modelos `SR-CB`, `SRTCB`, `NOOTEBOOM`, `TREMAC`, `SCHILGER`, `BATEA` | Camas bajas cuello de cisne y remolques de carga pesada |
| **`RAMPLA`** | Subcategoría `SEMIREMOLQUE` con modelos `SRPL`, `SRBSCO`, `GOREN`, `RANDOM`, `TORMESOL` o `CAMION PLATAFORMA` | Ramplas abiertas y semirremolques planos (14.2m) |
| **`TRACTO CAMIÓN`** | Subcategoría `TRACTOCAMION` | Cabezales Scania G500A, Volvo FH, Sinotruk C7H, Mercedes New Actros |
| **`ESCOLTA / GUÍA`** | Categoría `VEHICULOS LIVIANOS` con subcategoría `CAMIONETA` o `JEEP` | Camionetas 4x4 Maxus T60, Great Wall Poer, Silverado, Jimny (excluye furgones y cuatrimotos) |
| *(Sin subcategoría)* | Categorías logísticas `CAMIONES` (Semirremolques/Tractos) y `VEHICULOS LIVIANOS` (Camionetas) | Todo el parque de transporte y escolta logístico |

---

### 4.4. Estructuración Comercial Libre y Diferimiento de Política Urbana / Rural a Operaciones (Acuerdo Jorge Ponce - 30-Oct-2026)
1. **Estructuración Libre en Preventa:** En `1. Preventa Comercial`, se eliminan los 4 casos guiados y sus bloqueos estructurales. El ejecutivo comercial configura con total autonomía las líneas de servicio que requiere la operación (horas de grúa, fletes de contrapesos o equipos, camiones complementarios, valor fijo, etc.).
2. **Duplicación Interna de Distancia ($D \times 2$):** El vendedor digita la distancia de IDA (`distancia_km`) como antecedente para Operaciones. El backend y el ITS multiplican por 2 para el costeo logístico de ida y vuelta.
3. **Definición en Operaciones:** El régimen operacional (`URBANO` o `RURAL`) se determina en la etapa `2. Validación & Diff` por el Coordinador de Operaciones.

---

### 4.5. Regla de Homologación Absoluta en Segmento 2 (Traslados)
Para mantener consistencia total con el Segmento 1 (Flota Principal):
1. **Línea Base Cotizada (`is_linea_base = true`):**
   - Muestra el título comercial (`Servicio de Traslado / Flete`).
   - Muestra la ficha técnica inline: `[TIPO] • [SUBCATEGORÍA] • [CANTIDAD] [UNIDAD]`.
   - Bloqueo de eliminación con icono `🔒`.
2. **Línea Agregada en Operaciones (`is_linea_base = false`):**
   - Muestra dos selectores apilados full-width:
     1. Dropdown Categoría (`TRASLADOS`, `CAMIONES`, `VEHICULOS LIVIANOS`, etc.).
     2. Dropdown Subcategoría (`CAMA BAJA`, `RAMPLA`, `TRACTO CAMIÓN`, `ESCOLTA / GUÍA`).
   - Queda estrictamente prohibido incluir inputs de texto libre o comentarios arbitrarios (`rol = "Cama Baja #1"`).
   - Botón de eliminación activo `🗑️`.
3. **Columna de Equipo:** Dropdown reactivo filtrado por `getEquiposFiltradosPorLinea` con semáforo de acreditación (🟢/🟡/🔴).
4. **Columna de Personal:** Dropdown reactivo con optgroup `🎯 Choferes Sugeridos` y `👷 Resto de Personal Activo` con semáforo de acreditación (🟢/🟡/🔴).

---

### 4.6. Regla de Segregación para `PERSONAL CERTIFICADO`
Cuando una línea pertenece a `PERSONAL CERTIFICADO` (detectada por `isPersonalLine(line)`):
1. Se segrega automáticamente hacia la **Sección 3 (Especialistas & Personal Técnico en Terreno)**.
2. La columna de equipo físico se **deshabilita** con la etiqueta `— (Personal en Tierra) —`.
3. El selector de personal muestra sugerencias agrupadas según el cargo (`Rigger`, `Prevencionista`, `Supervisor Faena`, `Maniobrista`).
4. Queda excluida de los selectores de vehículos de la Sección 1 y Sección 2.

---

### 4.7. Estándar de Inspección de Salida de Patio (Template 76: `TMPL-GSP-CHK-EQUIPOS`)
1. **Responsable de la Inspección:** Se elimina el campo redundante de texto `NOMBRE OPERADOR` en el Segmento 1 (`DATOS GENERALES`). La trazabilidad y responsabilidad técnica recae directamente en el usuario autenticado en la plataforma que ejecuta el formulario de inspección.
2. **Conformidad y Firma Electrónica:** Se elimina el lienzo de firma manual `FIRMA DEL OPERADOR` en el Segmento 8 (`CIERRE Y FIRMAS`), manteniendo únicamente `OBSERVACIONES GENERALES`. La conformidad técnica y legal se formaliza exclusivamente a través del flujo **FES con PIN (Firma Electrónica Simple)**.

---

## 5. FSM Relacional Canónica y Candados de Etapas (`id_proyecto_estado`)

```
[ 1: OPORTUNIDAD ] ──▶ [ 2: COTIZANDO ] ──▶ [ 3: VALIDACION_DIFF ]
                                                    │
[ 5: PREPARACION_PATIO ] ◀── [ 4: ASIGNACION_RECURSOS ] ◀┘
             │
             ├──▶ [ 6: DESPLAZAMIENTO ] ──▶ [ 7: EN_FAENA ] ──▶ [ 8: COMPLETADO ]
             │
             └──▶ [ 99: NO_GANADA ] (Desestimación Comercial)
```

| Estado | Nombre Oficial | Sub-tab Gestor | Modo | Comportamiento |
| :---: | :--- | :--- | :---: | :--- |
| **1** | `OPORTUNIDAD` | `1. Preventa Comercial` | 🟢 Editable | Edición comercial libre |
| **2** | `COTIZANDO` | `1. Preventa Comercial` | 🟢 Editable | Generación de cotización formal |
| **3** | `VALIDACION_DIFF` | `2. Validación & Diff` | 🟢 Editable | Comparador de requerimientos vs cotización |
| **4** | `ASIGNACION_RECURSOS` | `3. Asignación Recursos OT` | 🟢 Editable | Asignación de flota, tripulación y aparejos |
| **5** | `PREPARACION_PATIO` | `5. Preparación Salida` | 🟢 Editable | Checklist de patio, auditoría de acreditaciones |
| **6** | `DESPLAZAMIENTO` | Operaciones (Ruta) | 🟢 Editable | Convoy en tránsito |
| **7** | `EN_FAENA` | Operaciones (PWA) | 🟢 Editable | Ejecución de maniobra, AST y FES |
| **8** | `COMPLETADO` | Cierre Operacional | 🔒 Solo Lectura | Liquidación y facturación |
| **99** | `NO_GANADA` | Histórico / Archivo | 🔒 Solo Lectura | Motivo de pérdida comercial |

### Reglas de Divulgación Progresiva:
1. **Etapas Futuras ($> N$):** Bloqueadas con candado 🔒 (`disabled`).
2. **Etapa Activa ($= N$):** 100% editable con botones contextuales de avance.
3. **Etapas Previas ($< N$):** Solo lectura inmutable (`disabled`), con banner de etapa concluida.
4. **Excepción de Retorno:** Botón **`Devolver a Preventa Comercial`** devuelve el proyecto al Estado 2 con auditoría.

---

## 6. Compuertas Determinísticas de Calidad (Quality Gates)

### 6.1. Compuerta A: Validación Mandatoria para Generar Cotización PDF
Exige:
- Cliente Mandante seleccionado (`rut_cliente`).
- Nombre y Teléfono de Contacto obligatorios.
- Tipo de Pago definido.
- 6 Flags de requerimientos con valor explícito (`true`/`false`, no `null`).
- Descripción de faena no vacía.
- Datos de Obra (Nombre, Dirección, Ciudad) completos.
- Ventana Operativa exacta (Inicio y Término con fecha y hora).
- Mínimo 1 línea de servicio con Categoría y Subcategoría válidas.

### 6.2. Compuerta B: Validación Mandatoria para Transferir a Operaciones (`VALIDACION_DIFF`)
Exige:
- Cumplimiento 100% de la Compuerta A.
- Existencia de al menos 1 versión de cotización PDF generada.
- Registro fehaciente de despacho por correo al cliente (`evento_envio`, `enviada === true`).

---

## 7. Suite de Pruebas E2E (Gherkin/BDD)

```gherkin
Feature: Gestor de Oportunidades y Pipeline Operacional OT (Spec 16)
  Como Administrador de Operaciones y Comercial de Grúas San Pablo
  Quiero estructurar oportunidades comerciales y asignar recursos de faena
  Para garantizar cotizaciones rigurosas, inmutabilidad y asignación confiable

  Background:
    Given que el usuario está autenticado en la plataforma
    And ingresa al Gestor de Oportunidades para un proyecto nuevo
    And selecciona la Empresa Emisora "SAN PABLO"
    And selecciona el Mandante con RUT y Contacto válido

  Scenario: Bloqueo determinista de flags en null (Marcación Roja)
    Given que los 6 flags de requerimientos inician en estado null
    Then los 6 selectores deben mostrar borde rojo de advertencia
    When el usuario intenta hacer clic en "Generar Cotización"
    Then el sistema bloquea la acción indicando los campos pendientes
    When el usuario responde explícitamente SÍ o NO en los 6 selectores
    Then la marcación roja desaparece en su totalidad

  Scenario: Renderizado de Tabla Única de Alta Densidad en Asignación OT
    Given que el proyecto se encuentra en Estado 4 (ASIGNACION_RECURSOS)
    When el usuario accede a la pestaña "3. Asignación Recursos OT"
    Then se despliega una única cabecera global de 5 columnas
    And el Segmento 1 agrupa la flota principal con sus operadores
    And el Segmento 2 agrupa los transportes de traslado con sus choferes
    And el Segmento 3 agrupa los especialistas en tierra con vehículo deshabilitado

  Scenario: Adición reactiva de equipos con _uid único
    Given que el usuario presiona "+ Agregar Equipo" en la Sección 1
    Then se agrega inmediatamente una nueva fila editable
    And la nueva fila genera un _uid único impidiendo la reutilización de nodos DOM
    And los selectores de Categoría y Subcategoría consumen los maestros dinámicos de la BD

  Scenario: Inspección de acreditación al hacer clic en insignia semafórica
    Given una línea con un equipo asignado y semáforo "🟡 VNC"
    When el usuario hace clic sobre la insignia
    Then se abre el modal de Acreditaciones detallando las vigencias de revisión técnica, seguro y test de carga

  Scenario: Dimensionamiento de Carga en 3 Columnas y Cálculo Reactivo
    Given que el usuario está en la Pestaña "1. Preventa Comercial"
    When el usuario ingresa Largo "12.5", Ancho "2.4" y Alto "3.1"
    Then el sistema calcula automáticamente el volumen como "93.00 m³"
    And persiste la estructura en `json_field.crm_v1.dimensiones` al guardar

  Scenario: Precarga Automática de Contacto al Activar Visita a Terreno
    Given que la cotización tiene definidos "contacto_nombre", "contacto_telefono" y "contacto_email"
    When el usuario marca el checkbox "Requiere Visita a Terreno"
    Then los campos de contacto en obra se inicializan automáticamente con dichos valores
    And el usuario puede editarlos libremente si el receptor en obra es diferente

  Scenario: Auto-guardado (Upsert) de Nuevos Contactos
    Given que el usuario ingresa manualmente un contacto no existente en el dropdown
    When se guarda o actualiza la cotización
    Then el backend ejecuta un upsert en `tpar_contactos` asociándolo a la empresa cliente
    And el nuevo contacto queda disponible en el selector para futuras cotizaciones

  Scenario: Limpieza Visual de Traza Diff en Validación Operacional
    Given que el proyecto se encuentra en Estado 3 (VALIDACION_DIFF)
    When el usuario visualiza la tabla del estructurador
    Then las líneas agregadas muestran únicamente el badge "[ + Nueva Línea ]" sin etiquetas de texto tachado
    And los campos modificados presentan un borde ámbar con tooltip contextual nativo sin obstruir los inputs

  Scenario: Ciclo de Vida y Restricción Estricta de Botones en Visitas a Terreno
    Given una visita técnica en estado "APROBADO" o "VERIFICACION"
    When el usuario visualiza la tarjeta de la visita en Pestaña 1 o Pestaña 2
    Then se muestran los botones "[ 🌐 Ver Web ]" y "[ 📄 PDF Informe ]"
    And el botón "[ 🔄 Reasignar ]" se oculta completamente
    And el botón legacy "[ Cargar ]" no se renderiza en ninguna vista
    When la visita se encuentra en estado "PLANIFICADO" o "Creado"
  Scenario: Estructurador de Servicios con cálculo contextual por tipo de cobro
    Given que el usuario está en la Pestaña "1. Preventa Comercial" o "2. Validación & Diff"
    When selecciona la unidad "Horas Diarias Minimas" e ingresa Días "3", Horas "8" y Valor Unitario "120000"
    Then el subtotal de la fila se calcula reactivamente como "2880000" (3 * 8 * 120.000)
    When selecciona la unidad "Horas Mes Minimas" e ingresa Meses "2", Horas "180" y Valor Unitario "95000"
    Then el subtotal de la fila se calcula reactivamente como "34200000" (2 * 180 * 95.000)
    When selecciona la unidad "Traslado" e ingresa Cantidad "2" y Valor Unitario "500000"
    Then el subtotal de la fila se calcula reactivamente como "1000000" (2 * 500.000)
    When selecciona la unidad "Valor Fijo" e ingresa Cantidad "1" y Valor Unitario "1500000"
    Then el subtotal de la fila se calcula reactivamente como "1500000" (1 * 1.500.000)

  Scenario: Consistencia matemática determinística en PDF de Cotización
    Given una cotización con líneas de servicio configuradas
    When el usuario presiona "Generar Cotización PDF"
    Then el backend compila la tabla con columnas "Item | Descripción del Servicio | Unidad de Cobro | Cantidad(es) / Base | Tarifa Unitario | Subtotal (Neto)"
    And para líneas diarias imprime la unidad, "X Día(s) × Y hrs/día" y tarifa con sufijo "/ hr"
    And para líneas mensuales imprime la unidad, "X Mes(es) × Y hrs/mes" y tarifa con sufijo "/ hr"
    And la sumatoria de subtotales coincide al 100% con el Total Neto de la cotización

  Scenario: Guardián de Estado y Protección de Pestaña Preventa Comercial
    Given una oportunidad con id_proyecto_estado = 1 ("Requerimiento Registrado")
    When el usuario abre la oportunidad desde el Kanban de la Torre de Control
    Then el Gestor de Oportunidades se inicializa en topTab = "comercial" (Pestaña 1. Preventa Comercial)
    And no se renderiza ninguna vista de faena u operaciones aunque la URL contenga subtab="reports"
    And las pestañas 2 a 7 permanecen bloqueadas con candado de solo lectura o inaccesibles

  Scenario: Restricción estricta de Unidad de Cobro para categoría TRASLADOS
    Given que el usuario está en la Pestaña "1. Preventa Comercial" o "2. Validación & Diff"
    When el usuario selecciona la Categoría "TRASLADOS" en una línea de servicio
    Then la Unidad de Cobro se fija automáticamente en "Traslado"
    And el selector de Unidad de Cobro queda bloqueado para edición
    And la columna de Cantidad(es) despliega únicamente el campo numérico de "Cantidad" (>= 1)
    When el usuario cambia la Categoría a "GRUAS TELESCOPICAS"
    Then el selector de Unidad de Cobro se desbloquea
    And se restablece por defecto a "Horas Diarias Minimas" habilitando Días y Horas

---

## 8. Subpestaña 6: Control de Ejecución & Reports Diarios de Izaje en Faena

### 8.1. Propósito y Arquitectura
Una vez que el proyecto se encuentra en ejecución operacional (`id_proyecto_estado >= 5`), el Gestor de Oportunidades habilita la subpestaña **`6. Ejecución & Reports`** (`operacionesSubTab === 'reports'`).

Esta vista centraliza la auditoría técnica y financiera de la faena en tiempo real:
1. **Tarjetas de KPI Acumulado:**
   - **Días Operados:** Total de jornadas emitidas desde la PWA.
   - **Horas a Facturar:** Sumatoria de `horas_facturables` (`max(horas_operadas, horas_minimas)`).
   - **Sobretiempo Acumulado:** Sumatoria de `horas_sobretiempo` acumuladas por sobre la base diaria.
   - **Rango de Horómetro:** Trazabilidad de horómetro motor desde el inicio del Día 1 hasta el cierre del último día reportado.
   - **Conformidad Documental:** Conteo de reports validados vs pendientes por el analista.
2. **Tabla Cronológica Multi-Día (`sch_leangsp.tedp_reporte_avance`):**
   - Columnas: Día correlativo, Fecha, Horario real, Colación, Horas Efectivas, Horas Facturables, Horas Sobretiempo, Horómetros, Supervisor Mandante firmante, Estado (`✅ Validado` / `⏳ Pendiente`) y botón de acción `[ 👁️ VER ]`.
3. **Visor de Documento Digital y Validación (`ModalVisorReport.vue`):**
   - Visualización del documento oficial diario con estampa digital.
   - Renderizado del canvas de firma manuscrita capturada en terreno por el mandante.
   - Panel de aprobación con 1 clic para el Analista de Operaciones (`POST /api/operaciones/report/:id/validar`).
4. **Navegación Reactiva e Integración con Torre de Control:**
   - La vista responde automáticamente a parámetros de URL (`/crm?id_proyecto=XX&subtab=reports`).
   - El tablero Kanban de la Torre de Control (`Torre.vue`) redirige directamente a la subpestaña correspondiente mediante Vue Router.

---

## 9. Subpestaña 7: Valorización, ITS & Facturación (Pipeline de Cierre 4 Pasos — Modo Solo Lectura en Kanban)

### 9.1. Propósito y Arquitectura
Regulado formalmente por la **[Spec 38 (Subpestaña 7)](file:///d:/SGajardo/Google%20Drive/Antigravity/Gr%C3%BAas%20San%20Pablo/Propuesta%20Gesti%C3%B3n%20Operaci%C3%B3n%20Gr%C3%BAas/.agents/specs/38_liquidacion_edp_y_facturacion_spec.md)** y la **[Spec 60 (Aislamiento de Control Financiero)](file:///d:/SGajardo/Google%20Drive/Antigravity/Gr%C3%BAas%20San%20Pablo/Propuesta%20Gesti%C3%B3n%20Operaci%C3%B3n%20Gr%C3%BAas/.agents/specs/60_aislamiento_control_financiero_kanban_vs_pmo_spec.md)**. Se activa en el Gestor de Oportunidades (`operacionesSubTab === 'liquidacion'`) para proyectos con `id_proyecto_estado >= 5`.

> **Regla de Negocio Crítica:** En el Tablero Kanban y Gestor Comercial (`GestorOportunidades.vue`), **toda la información financiera opera en modo de solo lectura y auditoría visual**. La edición de tarifas, carga documental de OC y registro de Facturación DTE reside y opera **exclusivamente en la Torre de Control PMO (`Torre.vue` - Sub-vista 3)**.

Conecta de punta a punta la conciliación de faena con la facturación final mediante un **Pipeline Secuencial de 4 Pasos (Auditoría Visual en Kanban)**:
1. **Paso 1 - ITS (Informe Término de Servicio):** Control de costos directos (combustible, viáticos, peajes) y cálculo de margen de contribución real post-faena (`ModalITS.vue :readonly="true"`).
2. **Paso 2 - EDP Mandante:** Conciliación automática de jornadas de reports validados contra las tarifas pactadas y cálculo de sobretiempos. Apertura de Carátula Oficial (`ModalCaratulaEDP.vue :solo-lectura="true"`).
3. **Paso 3 - Respaldo OC Mandante:** Repositorio documental de Órdenes de Compra con enlace directo a ver PDF (`📄 Ver PDF`). Inmutable en Kanban: sin botones de carga ni borrado (administrado en PMO).
4. **Paso 4 - Factura DTE:** Ficha ejecutiva de solo lectura que detalla el folio DTE, fecha, montos devengados y observaciones contables, con derivación explícita a la Torre PMO para el ingreso fiscal y cierre contable.

---

## 10. Reglas de Cobro al Cliente (EDP) y Liquidación de Horas de Operadores (RRHH) según Política Definida en Operaciones

### 10.1. Impacto en el Cobro al Cliente y Facturación (Report Diario / EDP)
Al cierre del servicio, las horas efectivas a cobrar al cliente en el Estado de Pago (multiplicadas por la tarifa cotizada y respetando las horas mínimas pactadas) se contabilizan según la política definida por el Coordinador de Operaciones:
1. **Servicios Urbanos (`URBANO`):** Se cobra al cliente **desde la salida de la base de GSP (`hora_salida_patio` / `hora_salida`) hasta el término del servicio en obra (`hora_termino`)**, descontando colación y standby GSP, respetando las horas mínimas pactadas más los fletes o ítems adicionales cotizados.
2. **Servicios Rurales (`RURAL`):** Se cobra al cliente **desde el inicio del servicio en obra (`hora_inicio`) hasta el término del servicio en obra (`hora_termino`)**, descontando colación y standby GSP, respetando las horas mínimas pactadas más los fletes o ítems adicionales cotizados.

### 10.2. Impacto en el Costeo de Incentivos de los Trabajadores (RRHH — `tarifasOperadorService.js`)
La liquidación de horas de los operadores se calcula automáticamente según la política definida por Operaciones:
1. **Servicios Urbanos (`URBANO`):**
   - **No se paga traslado de equipo** (`horas_flete_pagar = 0`).
   - Únicamente se consideran las **horas de servicio reportadas** (`horas_faena_pagar = horasRealesEquipo`).
2. **Servicios Rurales (`RURAL`):**
   - **Si las horas reales de servicio en obra son menores a las horas mínimas (`horasRealesEquipo < horas_minimas`):** Las horas de traslado cubren primero el tramo faltante para enterar el mínimo, y **solo se paga la diferencia positiva** por sobre las horas mínimas:
     * `horas_faena_pagar = horas_minimas`
     * `horas_flete_pagar = max(0, (horasRealesEquipo + horasTraslado) - horas_minimas)`
   - **Si las horas reales de servicio en obra son iguales o mayores a las horas mínimas (`horasRealesEquipo >= horas_minimas`):** Se pagan las horas reales trabajadas en obra más las horas de traslado reportadas (`horas_faena_pagar = horasRealesEquipo`, `horas_flete_pagar = horasTraslado`).

---

## 11. Buscador Omnibox Reactivo en Tablero Kanban de Torre de Control

### 11.1. Propósito y Justificación Operacional
Para optimizar la localización de negocios durante la marcha blanca comercial y operativa, la Torre de Control (`Torre.vue`) incorpora en su cabecera un Buscador Omnibox Reactivo para el Tablero Kanban. Permite a vendedores y coordinadores filtrar en tiempo real las 6 columnas del tablero sin realizar desplazamientos manuales.

### 11.2. Criterios de Búsqueda Concurrente (Multi-Criterio)
El motor de filtrado evalúa concurrentemente los siguientes atributos normalizados (en minúsculas y sin distinción de tildes):
1. **N° de Cotización / Código de Proyecto:** `codi_proyecto` (formato canónico `[PREFIJO]-[YYMM]-[SECUENCIAL_5_DIGITOS]`, ej: `GSP-2611-00001`, con soporte retrocompatible para códigos históricos de 3 dígitos), `id_proyecto` numérico, `codigo_maestro` o `n_licitacion`.
2. **Cliente:** `nombre_cliente` (Razón Social), `contacto_nombre`, `contacto_email`.
3. **Vendedor / Ejecutivo Creador:** Identificación del usuario creador mediante el mapeo reactivo de `id_user_creacion` contra el catálogo `tsec_users` (`GET /api/usuarios`), `vendedor`, o `usuario_creacion`.
4. **Obra / Faena / Ubicación:** `nombre_proyecto`, `obra_nombre`, `obra_ciudad`.
5. **Recursos Asignados:** Patente de grúa (`patente_grua`) u operador (`operador_nombre`).

### 11.3. Comportamiento UI y Feedback
1. **Contador Dinámico:** Badge en la cabecera indicando `X de Y proyectos` coincidentes.
2. **Limpieza Inmediata:** Botón `✕` visible al escribir y atajo de teclado mediante tecla `Escape`.
3. **Micro-Etiqueta en Tarjeta:** Despliegue de `👤 [Nombre Vendedor]` en las tarjetas de la Columna 1 (Preventa) para confirmar la asignación comercial del negocio.

---

## 12. Trazabilidad y Visibilidad Universal del Ejecutivo Comercial

### 12.1. Regla de Negocio
Todo requerimiento u oportunidad comercial debe identificar de manera inequívoca y permanente al Ejecutivo Comercial (creador del proceso). Esta identidad debe ser visible en todas las etapas del ciclo de vida del negocio, tanto para el equipo comercial como para Operaciones y Contabilidad.

### 12.2. Presencia en UI
1. **Tarjetas Kanban (Torre.vue):** Las 6 columnas del tablero despliegan obligatoriamente `👤 [Nombre Ejecutivo]` en el cuerpo de cada tarjeta (debajo de la descripción o información de cliente/operación).
2. **Cabecera de Detalle (GestorOportunidades.vue):** La barra superior fija muestra permanentemente un badge identificador con el nombre del ejecutivo y la fecha de creación.
3. **Formulario de Preventa (GestorOportunidades.vue):** Sección 1 incluye el campo visual "Ejecutivo Comercial Responsable", pre-poblado con el usuario conectado en proyectos nuevos o con el creador original en proyectos guardados.

### 12.3. Persistencia
* `tpry_proyecto.id_user_creacion`: ID canónico en PostgreSQL.
* `json_field.crm_v1.vendedor_nombre`: Snapshot textual inmutable del nombre del ejecutivo comercial.
* `json_field.crm_v1.vendedor_email`: Correo electrónico del ejecutivo comercial.

---

## 13. Subpestaña 5: Control de Flota, Despacho y Visor de Telemetría GPS en Tiempo Real

### 13.1. Propósito y Conexión Operativa en el Gestor de Oportunidades
En la Subpestaña 5 **"Control de Flota & Despacho"** (`operacionesSubTab === 'preparacion_salida'`), habilitada para proyectos con `id_proyecto_estado >= 4`, el Gestor de Oportunidades centraliza:
1. **Inspección de Patio & Pre-uso:** Verificación técnica de los equipos asignados mediante Template 81.
2. **Despacho Operacional de Convoy:** Generación de la Hoja de Ruta (`/viaje/:token`), asignación de chofer/operador y despacho omnicanal (Email + WhatsApp).
3. **Monitoreo de Telemetría GPS en Vivo:** Acceso mediante el botón `[ 🛰️ Ver Mapa / Telemetría ]` (`verMapaViaje(viaje)`), que instancia el modal `ModalMapaViaje.vue`.

### 13.2. Arquitectura Cartográfica (Cero API Key)
Se erradica CartoDB (por su marca de agua de API Key requerida) y se adopta un esquema 100% abierto y gratuito mediante Leaflet:
* **Capa Base por Defecto (Calles OSM):** `https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png`.
* **Capa Satélite HD:** `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}` (Esri World Imagery).
* **Capa Topográfica:** `https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}` (Esri World Topo Map).
* **Conmutador de Capas:** Switcher flotante en la esquina inferior derecha (`[ 🗺️ Calles (OSM) ]`, `[ 🛰️ Satélite HD ]`, `[ ⛰️ Topográfico ]`) con conmutación reactiva inmediata sin reinicializar la instancia de Leaflet.

### 13.3. Ergonomía Visual en Torre de Control: Pantalla Completa & Bitácora Colapsible
Para permitir la inspección profunda de maniobras complejas, trayectos viales y accesos a faena:
1. **Modo Pantalla Completa Inmersivo:** Alternancia mediante botón `[ ⛶ Pantalla Completa ]` / `[ 🗗 Restaurar ]` (`100vw × 100vh`). Se fuerza el redibujado de teselas mediante `map.invalidateSize()` tras la transición.
2. **Panel de Bitácora Colapsible:** Control flotante `[ 📋 Ocultar/Ver Bitácora ]`. Al ocultar la bitácora cronológica, el visor del mapa se expande al 100% del ancho del modal (`col-span-12`), facilitando la vista panorámica de la ruta.
3. **Control de Centrado Rápido:** Botón flotante `[ 🎯 Centrar Ruta ]` que ejecuta `map.fitBounds` encuadrando toda la polilínea del trayecto con padding óptimo.

### 13.4. Navegación Interactiva por Hitos (Waypoints FlyTo)
Cada hito de la bitácora cronológica es interactivo:
* Clic en **1. Salida de Patio (Base GSP)**, **2. Telemetría en Ruta (Pings GPS)** o **4. Arribo a Faena** ejecuta una animación suave `map.flyTo([lat, lng], 17)` con duración de 1.2s.
* Abre automáticamente el popup descriptivo con datos de odómetro, horómetro, velocidad instantánea y estampa de tiempo.

### 13.5. Enrutamiento Canónico y Redirección Nginx
* **Nginx Reverse Proxy (`/etc/nginx/default.d/base.conf`):** Redirección permanente 301 (`/viaje/*` ➔ `/lg-gsp-dev/viaje/*`) resolviendo accesos de enlaces cortos desde dispositivos móviles.
* **PWA (`Surveys.vue`):** El método `abrirViajeNativo` construye la URL canónica `${baseOrigin}/lg-gsp-dev/viaje/${token}`.
* **Microservicio WhatsApp (Puerto 3085):** Panel `/admin` con endpoint `/desvincular` para purga de credenciales Baileys y regeneración inmediata de QR sin intervención manual de servidor.

### 13.6. Desacoplamiento Total entre Despacho de Viaje e Inspección de Pre-Uso
Para evitar cuellos de botella en la operación logística y permitir la salida ágil de la flota desde patio sin supeditar el despacho a la finalización del checklist de inspección:
1. **Despacho Inmediato e Independiente por Equipo:**
   * Cada equipo asignado en la Subpestaña 5 ("Control de Flota & Despacho") incorpora en su cabecera un botón de acción rápida `[ 🚀 Despachar Viaje ]` (o `[ 🗺️ Telemetría ]` si ya fue despachado).
   * Se ejecuta directamente `autorizarSalidaEquipo(eqId, false)` sin requerir la apertura ni ejecución previa de la inspección de pre-uso (Template 81).
2. **Desbloqueo Permanente del Selector de Operador/Conductor:**
   * Se elimina la restricción `:disabled` basada en `patio_programado`, permitiendo asignar o reasignar al chofer en cualquier momento del ciclo operativo.
3. **Pase a Terreno y Transición de Estados Flexibilizados:**
   * El indicador del Stepper "Estado Pase Terreno" se desacopla del requisito estricto de inspección (`statusSegmento2 === 'GREEN'`). Pasa a estado verde (`🟢 PASE LIBERADO 2/2`) cuando el despacho de convoy está completado (`statusSegmento3 === 'GREEN'`) o cuando la inspección está OK.
   * En `finalizarPreparacionSalida()`, se elimina el bloqueo que impedía avanzar el proyecto a faena sin el checklist de patio ejecutado, permitiendo que las operaciones en terreno inicien mientras la documentación técnica se completa de forma asíncrona.

---

## 14. Ajustes Operacionales de Marcha Blanca (REQ-017 / v1.0.62 / Consolidación Spec 56)

Durante las sesiones de validación operativa en vivo con Gerencia General y Operaciones, se incorporaron cuatro ajustes mayores al comportamiento de `GestorOportunidades.vue`:

### 14.1. Regla Anti-Fantasma en Especialistas de Terreno
1. `especialistasTerreno` se inicializa reactivamente como un arreglo vacío (`ref([])`).
2. Al cargar o inicializar una oportunidad comercial, se evalúan exclusivamente los requerimientos reales:
   * Si `opportunity.requiere_prevencionista === true` o existe línea comercial con subcategoría `PREVENCIONISTA` / `APR`, se habilita el slot de Prevencionista.
   * Si `opportunity.requiere_prevencionista === false` o nulo, se purgan de forma absoluta los slots huérfanos de prevencionista sin usuario.
3. Se mantiene el slot de Rigger únicamente si `opportunity.requiere_rigger === true` o si existe línea comercial correspondiente.

### 14.2. Centralización de Reasignación en Sub-tab 2 y Bloqueo en Despacho
1. **Sub-tab 2 (Asignación) — Desbloqueo y Reasignación Formal:**
   * Se elimina la clase `pointer-events-none` de la Sub-tab 2 en OTs confirmadas ($\ge 5$).
   * Presenta un encabezado informativo de estado confirmado con botón explícito: `[🔄 Reasignar Recursos / Actualizar OT]`.
   * El usuario puede modificar operadores, riggers o máquinas directamente desde la matriz de asignación. Al pulsar *"Guardar Reasignación"*, se actualiza la OT, se re-gatilla la verificación de acreditaciones (Sub-tab 3) y se sincronizan los viajes de despacho.
2. **Sub-tab 5 (Despacho) — Modo Solo Lectura de Recursos:**
   * En Despacho los selectores de recursos se inhabilitan (`disabled` o texto formateado tipo badge).
   * Despacho opera estrictamente como compuerta de salida física: confirmación de chofer/operador receptor, número de teléfono, generación de link PWA y despacho de WhatsApp. No se permiten alteraciones de asignación en esta etapa.

### 14.3. Rigger Anidado Bajo Operador / Conductor
1. **Ergonomía de Interfaz:** No se agrega una nueva columna que sature el ancho útil de la tabla.
2. **Ubicación:** Dentro de la celda de *Operador Asignado* de la *Flota Principal*, si la cotización exige Rigger (`opportunity.requiere_rigger === true`), se renderiza un sub-registro anidado inmediatamente bajo el selector del operador con selector de Rigger y semáforo de acreditación.
3. **Regla Multi-Grúa en Servicios Complejos:**
   * En maniobras con múltiples grúas cotizadas, el sub-registro de Rigger se presenta por defecto en la **Grúa Principal** (`linesEquiposPrincipales[0]`).
   * Únicamente si la cotización comercial incluye la venta de 2 o más Riggers, las líneas secundarias de grúa habilitarán también el sub-registro de Rigger correspondiente.
4. **Sincronización:** Al seleccionar el Rigger bajo la grúa, se sincroniza reactivamente con `operacionesAssignment.rigger_id` y con la tripulación de la OT para la emisión del PDF de despacho.

### 14.4. Filtro Inclusivo con Separador y Aviso de Mayor Prestación
1. **Agrupación en Dos Niveles (`getEquiposAgrupados`):**
   * El `<select>` de asignación de equipos se estructura en dos `<optgroup>` semánticos:
     - **Grupo 1 (`🎯 Equipos Sugeridos (Compromiso Comercial)`):** Grúas que cumplen con la subcategoría/tonelaje comercialmente pactado.
     - **Grupo 2 (`🚚 Flota Alternativa / Mayores Prestaciones`):** Toda la flota disponible en el maestro para cubrir indisponibilidades de última hora.
2. **Aviso de Mayor Prestación:**
   * Si el usuario selecciona un equipo perteneciente al Grupo 2 (*Alternativas / Mayores Prestaciones*), el sistema renderiza un banner informativo destacado bajo el selector:
     `[⚠️ Equipo de Mayor Capacidad (Alternativa Operativa — Tarifa Comercial Respaldada)]`.
   * Esto garantiza transparencia operativa sin alterar los montos de la cotización pactados con el cliente.

---

## 15. Formalización Contractual de Arriendos de Plataformas (REQ-1036 / REQ-1037 / REQ-1038)

### 15.1. Objetivo y Deprecación de UI
1. **Deprecación de Pestaña Inerte (Reemplazada por Contrato + Bitácora General Heredable en §31):** Se elimina de forma definitiva la antigua pestaña `Bitácora & Alertas` de `GestorOportunidades.vue`, la cual operaba únicamente como un formulario testimonial sin integración con la base de datos. En su lugar coexisten la pestaña **`CONTRATO & FORMALIZACIÓN`** y el panel transversal de **`Bitácora General Heredable`** respaldado por `tpry_proyecto_bitacora` (§31 / `REQ-1238`).
2. **Nueva Pestaña Oficial:** Se implementa en su lugar la pestaña **`CONTRATO & FORMALIZACIÓN`**, activa y accesible dentro del ciclo de preventa comercial.
3. **Criterio de Aplicabilidad y Parametrización Multi-Empresa (`REQ-1036`):**
   * El contrato está diseñado específicamente para servicios de arriendo de **Plataformas**, pero sin bloquear por empresa emisora: permite seleccionar libremente como **Arrendador** a cualquiera de las 4 sociedades del holding (`11: Royal Rental`, `9: Grúas San Pablo`, `7: Bestmaq`, `8: Logística del Sur`). Esto resuelve los casos comerciales en que un cliente arrienda una plataforma pero solo posee línea de crédito o registro de proveedor activo con Grúas San Pablo o Bestmaq.
   * El contrato adapta dinámicamente el Logo, Razón Social, RUT y Domicilio Legal de la sociedad Arrendadora elegida, así como todos los datos del Cliente Mandante (Arrendatario).
4. **Identificación Explícita `(Plataforma)` en el Título (`REQ-1037`):**
   * Tanto en la interfaz CRM, el portal público de firma digital FES, las notificaciones B2B como en el encabezado de las Páginas 1 y 2 del PDF, el título del instrumento debe explicitar entre paréntesis **`(Plataforma)`**: `CONTRATO DE ARRENDAMIENTO DE MAQUINARIA (PLATAFORMA)` / `CONDICIONES GENERALES DE ARRIENDO (PLATAFORMA)` y `ANEXO CONTRATO DE ARRENDAMIENTO (PLATAFORMA)`.

### 15.2. Estructura Documental y Template Canónico (Texto Legal 100% Literal en 2 Páginas Continuas)
El contrato de arriendo se autocompila a partir del expediente de la oportunidad comercial en 2 páginas exactas, manteniendo **100% intacto y literal (palabra por palabra, sin resumir ni parafrasear)** el texto validado por los abogados (`contrato ejemplo arriendo plataformas.Pdf`), comprimiendo únicamente los espacios vacíos mediante CSS (`font-size: 6.85px`, `line-height: 1.16`, márgenes `7mm 9mm` en 1 sola columna a ancho completo):

1. **Página 1 — Condiciones Generales de Arriendo (Plataforma) y Comparecencia:**
   * **Encabezado Paramétrico:** Incorpora el logo oficial de la empresa emisora del holding (según `id_empresa_arrendador`: Royal Rental, Grúas San Pablo, Bestmaq o Logística del Sur), el título `CONDICIONES GENERALES DE ARRIENDO (PLATAFORMA)`, `CONTRATO NUMERO` (`CTR-[AÑO]-[FOLIO]`) y `FECHA` (`DD-MM-YYYY`).
   * **14 Cláusulas Legales Canónicas (100% Literales e Íntegras en 1 Sola Columna):**
     1. *1.- Pago arriendo:* Texto literal íntegro sobre valor establecido en cotización aceptada antes del despacho.
     2. *2.- Entrega de la máquina:* Texto literal íntegro sobre entrega en domicilio señalado en Cotización, transporte de cargo de la Arrendataria, firma del “Acta de Entrega y Recepción de Maquinaria” o por dos testigos, aceptación tácita a la sola firma del Acta y despacho, inicio de cobros y responsabilidad por permiso de circulación, multas y daños a terceros.
     3. *3.- Aplicación:* Texto literal íntegro sobre uso exclusivo en lugar indicado en la Cotización, exención de garantía de aptitud, operación con personal idóneo y calificado, responsabilidad civil y penal por negligencia o dolo y autorización escrita para mover la máquina.
     4. *4.- Renta y otros pagos:* Texto literal íntegro sobre pago a 30 días en domicilio de la Arrendadora, plazo de 08 días corridos para reclamar factura (artículo 3 N° 2 Ley 19.983), interés máximo convencional por mora, mera tolerancia, pago total aún por caso fortuito o fuerza mayor, prevalencia de Condiciones Generales y cobro mínimo de 1 mes (tarifa mensual) o 2 semanas mínimas (tarifa semanal).
     5. *5.- Mantenimiento y reparaciones de cargo de la Arrendadora:* Texto literal íntegro sobre pautas de mantención, aviso de horas de operación, facilidades en terreno, cobro de traslados por falta de pases de ingreso a faena y pago de reparaciones por falta de aviso.
     6. *6.- Mantenimiento y reparaciones de cargo de la Arrendataria:* Texto literal íntegro sobre mantención diaria, prohibición de terceros no autorizados, costo total de reparaciones (mano de obra, traslado y repuestos aún por caso fortuito o fuerza mayor), pinchazos/cortes/elementos de desgaste, visación en estado de pago y pago de renta completa durante reparación por mal uso.
     7. *7- Responsabilidad:* Texto literal íntegro sobre responsabilidad civil desde la entrega hasta la restitución, prohibición absoluta de retención de la máquina, cobro de renta en caso de retención por autoridad o tercero, aviso de siniestro al día siguiente hábil, constancia en Carabineros o declaración jurada en notaría y obligación de alcoholemia.
     8. *8.- Lucro cesante:* Texto literal íntegro sobre exclusión absoluta de responsabilidad de la Arrendadora por lucro cesante aún por caso fortuito o fuerza mayor.
     9. *9.- Cesibilidad:* Texto literal íntegro sobre prohibición de ceder, enajenar o transferir los derechos del contrato.
     10. *10.- Propiedad:* Texto literal íntegro sobre reconocimiento de dominio, obligaciones `1.` y `2.` (conservación, aviso de embargos/medidas precautorias y oposición judicial) y prohibiciones `A.`, `B.` y `C.` (modificaciones, subarriendo/comodato, gravámenes).
     11. *11.- Garantía:* Texto literal íntegro sobre garantía del cumplimiento total y oportuno de todas y cada una de las obligaciones de la Arrendataria.
     12. *12.- Vigencia:* Texto literal íntegro sobre vigencia por el plazo de las Condiciones Particulares, paso a indefinido hasta aviso escrito con 10 días de anticipación y cobro del período total en caso de devolución anticipada.
     13. *13.- Término anticipado:* Texto literal íntegro sobre plazo de 10 días para subsanar incumplimiento, término unilateral de pleno derecho, causales `1.`, `2.` y `3.` (`A.`, `B.`, `C.`, `D.`), indemnización igual al total de rentas remanentes y costos de devolución.
     14. *14.- Restitución de la máquina:* Texto literal íntegro sobre entrega a la fecha de término conforme al “Acta de Entrega y Recepción de Maquinaria”, firma por dos testigos, pago de partes/piezas/accesorios faltantes o dañados más instalación y cómputo del tiempo de mora como tiempo arrendado.
   * **Pie de Página 1 (Comparecencia Original):**
     * Columna Izquierda (`ARRENDATARIO`): `EMPRESA`, `RUT`, `Representada Por: Sr(a)` y `C.I.`.
     * Columna Derecha (`ARRENDADOR`): `EMPRESA`, `RUT`, `Representada Por: Sr(a): LUIS OMAR GHISELLINI JARA` y `C.I.: 12.031.054-2`.

2. **Página 2 — Anexo Contrato de Arrendamiento de Maquinaria (Plataforma) — Condiciones Particulares (Formato Original):**
   * **Barra Negra Superior:** `ANEXO CONTRATO DE ARRIENDAMIENTO DE MAQUINARIA (PLATAFORMA)` seguida de los recuadros `FECHA` (izquierda) y `CONTRATO NUMERO` (derecha).
   * **Recuadros `ARRENDADOR` y `ARRENDATARIA`:** Cada uno con las 5 filas originales (`RAZON SOCIAL`, `RUT`, `DIRECCION`, `REPRESENTADA POR SR.`, `RUT`).
   * **Barra Negra Central:** `CONDICIONES PARTICULARES`.
   * **Recuadro Contenedor de Condiciones Particulares:**
     * `1.- INDIVIDUALIZACION DE LA MAQUINARIA`: 3 cajas con borde (`NRO DE SERIE` / `NRO DE MOTOR`, `MODELO` / `AÑO`, `MARCA` / `PROPIETARIO`).
     * `B.- DURACION DEL CONTRATO`: 2 cajas con borde (`FECHA DE INICIO` y `FECHA DE TERMINO` exacta conforme a `REQ-1038`).
     * `C.- RENTA DEL ARRENDAMIENTO`: 2 cajas con borde (`TARIFA NORMAL` / `MAXIMO DE HORAS` y `TIPO DE ARRIENDO`).
     * `D.- LUGAR DE USO DE LA MAQUINARIA :` con línea punteada.
     * `E.- MANTENIMIENTO POR ARRENDADOR :` con línea punteada.
     * `F.- OBSERVACIONES 1 :` con línea punteada.
     * **Firma de Aceptación al Pie Izquierdo:** Línea punteada única con `FIRMA REPRESENTANTE` (e imagen de firma digital FES cuando ha sido suscrito electrónicamente).

### 15.3. Modelo de Datos Canónico (`tpry_proyecto.json_field.contrato`)
Los metadatos de formalización se almacenan de forma estructurada en el expediente JSON de la oportunidad:

```javascript
{
  contrato: {
    folio: "CTR-2026-0256",
    estado: "PENDIENTE_FIRMA", // BORRADOR | ENVIADO_FES | FIRMADO_DIGITAL | FIRMADO_FISICO
    id_empresa_arrendador: 11, // 9: San Pablo, 11: Royal Rental, 7: Bestmaq, 8: Logística
    arrendador: {
      razon_social: "ARRIENDO ROYAL RENTAL LIMITADA",
      rut: "78.254.535-3",
      direccion: "Ruta S-30 Km 9.5 Labranza, Temuco",
      representante_nombre: "LUIS OMAR GHISELLINI JARA",
      representante_rut: "12.031.054-2"
    },
    arrendatario: {
      razon_social: "CONSTRUCTORA POCURO SPA",
      rut: "76.123.456-7",
      direccion: "Ruta 5 Sur Km 450, Laja",
      representante_nombre: "Juan Pérez González",
      representante_rut: "15.432.876-5",
      representante_cargo: "Administrador de Contrato",
      email_contacto: "jperez@pocuro.cl",
      telefono_contacto: "+56 9 8765 4321"
    },
    maquinaria: {
      marca: "XCMG",
      modelo: "XGA16E",
      anio: 2026,
      serie: "XUG0147ACSRL0132",
      motor: "7RE8931",
      propietario: "ARRIENDO ROYAL RENTAL LIMITADA"
    },
    condiciones: {
      fecha_inicio: "2026-10-15",
      fecha_termino: "2026-11-15",
      tipo_arriendo: "MENSUAL", // MENSUAL | SEMANAL | DIARIO
      tarifa_pactada: 1800000,
      piso_minimo_horas: 180,
      lugar_uso: "Faena Montaje Planta Laja",
      mantenimiento_acordado: "Preventivo según pauta a cargo de Arrendadora",
      observaciones: "Entrega sujeta a firma previa del presente instrumento"
    },
    // Trazabilidad FES / Firma
    firma_digital: {
      token_seguridad: "uuid-v4-token-de-un-solo-uso",
      token_expiracion: "2026-10-18T12:00:00Z",
      token_utilizado: false,
      firmado_por_nombre: "Juan Pérez González",
      firmado_por_rut: "15.432.876-5",
      firmado_por_cargo: "Administrador de Contrato",
      fecha_hora_firma: "2026-10-15T10:30:15-03:00",
      ip_firmante: "190.161.45.22",
      user_agent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)...",
      firma_png_base64: "data:image/png;base64,iVBORw0KGgo...",
      hash_documento_sha256: "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
      url_pdf_firmado: "/documentos/contratos/CTR-2026-0256_firmado.pdf"
    },
    firma_fisica: {
      cargado_por: "Wilson Navarrete",
      fecha_carga: null,
      url_pdf_escaneado: null
    }
  }
}
```

### 15.4. Flujo A — Firma Digital Móvil (FES con Web Token de 1 Solo Uso)
1. **Despacho Automático Omnicanal (Correo + WhatsApp):**
   * Desde la pestaña `Contrato & Formalización`, el comercial presiona `[🚀 Enviar Contrato para Firma (Correo & WhatsApp)]`.
   * El sistema genera el token criptográfico de 72 horas y ejecuta de forma simultánea:
     a) **Correo Electrónico al Cliente:** Envío transaccional vía Nodemailer (MessageModel) a la dirección del representante (`contrato.representante_email`), con plantilla oficial B2B, individualización del equipo, empresa emisora y botón de llamada a la acción: `[ 📝 REVISAR Y FIRMAR CONTRATO DIGITAL ]`.
     b) **Copia al Ejecutivo Comercial (CC):** Notificación automática a la casilla del vendedor responsable (`crm.vendedor_email` o usuario en sesión) para resguardo y trazabilidad operativa.
     c) **Notificación WhatsApp:** Despacho directo al teléfono móvil del cliente (`contrato.representante_telefono`) vía microservicio Baileys con mensaje personalizado y enlace directo.
     d) **Respaldos Interactivos:** Disponibilidad de botones secundarios `[📱 Abrir WhatsApp Web]` y `[📋 Copiar Enlace Directo]` para contingencias.

2. **Experiencia del Cliente (Portal Público Mobile-First con Lectura Completa):**
   * El cliente accede a la ruta pública `/firmar-contrato?token=[TOKEN]` desde cualquier dispositivo móvil o de escritorio sin login.
   * **Visor del Contrato Completo (4 Páginas Reales):** Antes de cualquier interacción de firma, el cliente visualiza el texto íntegro del contrato en alta legibilidad:
     - Páginas 1 a 3: Encabezado institucional con logo del holding emisor, N° de contrato, fecha y las **14 cláusulas legales completas**.
     - Página 4: Anexo de Condiciones Particulares con la individualización técnica de la máquina (Serie, Motor, Modelo, Marca, Año), faena de destino, tarifa y plazos.
   * **Descarga de Borrador:** Botón visible `[📥 Descargar Borrador en PDF]` para revisión legal externa previa.
   * **Casilla de Aceptación Obligatoria:** Checkbox interactivo: *"He leído atentamente y acepto íntegramente las 14 cláusulas del contrato de arrendamiento y sus condiciones particulares"*.
   * **Formulario de Identificación y Firma:** Campos para confirmar o corregir Nombre, RUT y Cargo del compareciente, junto a un canvas táctil HTML5 para estampar la firma manuscrita con el dedo o mouse.
   * **Botón de Formalización:** `[🔒 Confirmar y Firmar Contrato Digitalmente]`.

3. **Procesamiento y Sellado Determinístico:**
   * El backend invalida el token (`token_utilizado: true`).
   * Compila el PDF final oficial de 4 páginas mediante `xvfb-run wkhtmltopdf` estampando la firma gráfica y la leyenda "FIRMADO DIGITALMENTE (FES)".
   * Registra los metadatos de auditoría legal (IP pública, User-Agent, fecha/hora y hash).
   * Almacena el documento en el repositorio de archivos del proyecto (`contratos/CTR-[AÑO]-[FOLIO].pdf`).
   * Actualiza el estado del contrato en `GestorOportunidades.vue` a **`✅ Firmado Digitalmente (FES)`**.
   * El cliente recibe confirmación en pantalla con botón para descargar su copia suscrita en PDF inmediatamente.

### 15.5. Flujo B — Firma Física / Manual Tradicional
1. Para clientes o contratos que requieran trámite presencial o firma en papel físico:
   * Botón `[🖨️ Descargar PDF para Firma Física]`: Genera y descarga el PDF de 4 páginas con todos los campos pre-impresos, dejando vacías únicamente las líneas de firma manual y fecha.
2. Cuando el cliente retorna el documento firmado:
   * Botón `[📤 Subir Contrato Firmado]`: Permite al ejecutivo comercial adjuntar el PDF escaneado o fotografía legible del contrato suscrito.
   * El sistema guarda el documento, registra al usuario interno que efectuó la carga y actualiza el estado a **`📁 Firmado Físico / Cargado Manualmente`**.

### 15.6. Interfaz de Usuario en `GestorOportunidades.vue`
La pestaña `Contrato & Formalización` presenta tres paneles coordinados:
1. **Panel Superior (Control de Estado y Folio):**
   * Folio del contrato, insignia de estado con código de color (Gris: *Borrador*, Ámbar: *Pendiente de Firma*, Verde: *Firmado Digitalmente*, Azul: *Firmado Físico*).
2. **Panel Central (Ficha de las Partes y Maquinaria):**
   * Cuadros comparativos del Arrendador y Arrendatario con campos obligatorios para: Nombre Representante, RUT, Cargo, ✉️ Correo Electrónico y 📱 Teléfono Móvil (auto-sincronizados desde el contacto de preventa y editables).
   * Resumen técnico de la maquinaria asignada (con botón de previsualización en PDF).
3. **Panel Inferior (Centro de Despacho Omnicanal y Auditoría):**
   * Botón primario: `[🚀 Enviar Contrato para Firma (Correo & WhatsApp)]`.
   * Resumen de trazabilidad indicando el estado del despacho por canal (Correo cliente, Copia ejecutivo, WhatsApp).
   * Botones de contingencia para abrir WhatsApp Web y copiar enlace.
   * Ficha de auditoría legal post-firma con visor del documento final suscrito.

---

## 16. Nuevo Formato de Serial del Negocio (`codi_proyecto`) con Secuencia Continua de 5 Dígitos (REQ-1083 — 01-Nov-2026)

### 16.1. Regla de Negocio y Estructura Canónica
1. **Estructura Oficial (`[PREFIJO]-[YYMM]-[SECUENCIAL_5_DIGITOS]`):**
   - Se elimina el `id_cliente` intermedio del identificador del negocio (`codi_proyecto`) y se amplía el correlativo numérico de 3 a **5 dígitos con relleno de ceros a la izquierda (`00001` a `99999`)**.
   - Ejemplo canónico: **`GSP-2611-00001`** (`BMQ-2611-00001`, `LDS-2611-00001`, `RYL-2611-00001`, `INT-2611-00001`).
2. **Secuencia Continua Histórica por Prefijo (Sin Reinicio Mensual):**
   - El correlativo atómico en `tpry_correlativos` se almacena e incrementa bajo la clave continua `anio_mes = '0000'` por `prefijo`, garantizando que la numeración `00001..99999` sea estrictamente correlativa e ininterrumpida a lo largo del tiempo (sin reiniciarse al cambiar de mes o año).
   - El segmento visual `[YYMM]` impreso en `codi_proyecto` continúa reflejando el año y mes real de creación del negocio (`${yy}${mm}`).
3. **Validación Regex Retrocompatible (`proyectosController.js`):**
   - El patrón de reconocimiento de códigos formales se actualiza a `/^(GSP|BMQ|LDS|RYL|PRY|INT)-\d{4}(?:-\d+)?-\d{3,5}$/`, validando nativamente el nuevo estándar de 5 dígitos sin segmento de cliente y preservando compatibilidad con cualquier registro histórico de 3 dígitos.
4. **Propagación Automática en Cotizaciones PDF y Documentos:**
   - Las versiones de cotización (`${codi_proyecto}-V1`, `${codi_proyecto}-V2`) y las órdenes de trabajo (`OT-${codi_proyecto}`) adoptan automáticamente el nuevo serial (`GSP-2611-00001-V1`, `OT-GSP-2611-00001`).

---

## 17. Modalidad de Servicio Exclusivo de Personal Certificado / Solo Rigger (Sin Maquinaria) (REQ-1090 / CASO-20261102-04 — 02-Nov-2026)

### 17.1. Naturaleza del Negocio y Alcance
El ecosistema soporta órdenes de trabajo (OT) cuyo alcance comercial consiste exclusivamente en la provisión de **Personal Certificado en Terreno** (`tipo === 'PERSONAL CERTIFICADO'`, subcategorías `RIGGER`, `OPERADOR EXTERNO`, `PREVENCIONISTA DE RIESGOS`, `SUPERVISOR DE IZAJE`) sin arriendo de grúas ni camiones pluma (`linesEquiposPrincipales.length === 0`).

### 17.2. Asignación e Hidratación en Sub-Pestaña `3. Asignación` (Sección 3 — Especialistas & Personal Técnico en Terreno)
1. **Erradicación de Placeholders Ficticios (`CRN-DEFAULT`, `OP-101`, `RIG-201`):**
   - El objeto reactivo `operacionesAssignment` y el método `buildPayload()` nunca deben inyectar ni persistir strings ficticios (`'CRN-DEFAULT'`, `'OP-101'`, `'RIG-201'`). Cuando no existe recurso asignado, el valor canónico es `null`.
2. **Hidratación Determinística de Rigger en Servicios Sin Maquinaria:**
   - En servicios con grúas (`linesEquiposPrincipales.length > 0`), el Rigger se asigna en la tarjeta del equipo principal (Sección 1) y se excluye de `especialistasTerreno` (Sección 3) para evitar duplicidad.
   - En cambio, cuando `linesEquiposPrincipales.length === 0` (Servicio Solo Personal / Solo Rigger), `cargarDatosCotizacion()` **habilita y pobla automáticamente el cargo `Rigger` dentro de `especialistasTerreno` (Sección 3)** a partir de las líneas comerciales `PERSONAL CERTIFICADO` o del flag `requiere_rigger`, hidratando su `id_user` desde `ejecucion_v1.especialistas_terreno`, `ejecucion_v1.tripulacion_asignada`, `ejecucion_v1.rigger_id` o `tpry_rel_persona`.
3. **Enrolamiento Rápido de Rigger Externo (`+ Ext`) en Sección 3:**
   - La fila de `Rigger` en la Sección 3 incorpora el botón `[+ Ext]` (`abrirModalRiggerExterno(esp)`), permitiendo enrolar y asignar un Rigger externo en caliente aun cuando la OT no contenga maquinaria.
4. **Confirmación de Asignación (`confirmarAsignacionOT`):**
   - Resuelve `rigger_id` tanto desde `linesEquiposPrincipales[0]?.rigger_asignado_id` como desde el especialista con cargo `Rigger` en `especialistasTerreno`, sincronizándolo en `tpry_rel_persona` y `ejecucion_v1.tripulacion_asignada` sin exigir `id_equipo`.

### 17.3. Exención de Inspección de Flota y Pase Directo en `5. Control de Flota & Despacho` (`preparacion_salida`)
1. **Tarjeta de Exención de Flota en Columna 1:**
   - Cuando `equiposAsignadosLista.length === 0`, la Columna 1 (`1. Inspección Patio & Flota`) despliega una tarjeta informativa dedicada (**"Servicio Exclusivo de Personal Certificado en Terreno — Sin Maquinaria"**) que lista al Rigger/Especialista asignado e informa que la OT está exenta de Checklist de Salida de Patio (Template 76) y de Hoja de Ruta GPS de flota.
   - Los indicadores `statusSegmento2` y `statusSegmento3` evalúan automáticamente en `'GREEN'` siempre que exista al menos un integrante con `id_user` en `tripulacionAsignada`.
2. **Desbloqueo y Persistencia Determinística del Botón `finalizarPreparacionSalida`:**
   - El botón primario `[FINALIZAR PREPARACIÓN & LIBERAR FLOTA A EJECUCIÓN TERRENO]` solo se deshabilita cuando `preparacionSalidaState.preparacion_finalizada === true`.
   - Al ejecutar `finalizarPreparacionSalida()`, el sistema marca automáticamente `validacion_estricta = true`, `analista_revision_360 = true`, `analista_geocerca_activa = true` y `preparacion_finalizada = true`, actualiza `subtab_activa = 'reports'` y `subtab_actual_view = 'reports'` en `rawEjecucionJson` y `opportunity.json_field.ejecucion_v1` **antes** de invocar `buildPayload()` y `PUT /proyectos/:id`, navega a la sub-pestaña `6. Reportes Diarios de Izaje`, carga los reportes del proyecto y emite `emit('creada')` para que `Torre.vue` traslade de inmediato la tarjeta desde la Columna 4 (`EN PREPARACIÓN OPERACIONES`) hacia la Columna 5 (`EN EJECUCIÓN / FAENA`).

### 17.4. Soporte en Ejecución (`reports`), Control Operativo en Vivo e ITS
1. **Regularización y Reportes Diarios sin Equipo (`reportDiarioController.js`):**
   - En `regularizarReporteManual`, si el proyecto no registra equipos en `tpry_rel_equipo`, `id_equipo` se mantiene en `NULL` (queda prohibido asignar el fallback `id_equipo = 35`). El especialista/Rigger asignado en `tpry_rel_persona` se vincula en `id_user_rigger` e `id_user_operador`.
2. **Control Operativo en Vivo (`controlVivoController.js`):**
   - Cuando un proyecto en ejecución carece de maquinaria en `tpry_rel_equipo` pero posee personal asignado (`Rigger` / `Especialista`), la tarjeta viva expone `patente: 'PERSONAL'`, `tipo_equipo: 'SERVICIO RIGGER / ESPECIALISTA'` y el nombre real del especialista asignado.
3. **Liquidación Comercial y de Personal en ITS (`itsController.js`):**
   - Cuando la línea comercial está pactada bajo unidad `Valor Fijo` / `Jornada`, la jornada en el ITS se valoriza con `horas_report = 1.0`, `tipo_servicio = 'Valor Fijo / Jornada'` y `subtotal = valorUnitario` (evitando multiplicar la tarifa fija por las horas de presencia en obra).
   - Cuando en un reporte sin maquinaria el mismo especialista figura en `id_user_operador` e `id_user_rigger`, `itsController.js` lo consolida una única vez bajo `rol_personal = 'RIGGER'` para el cálculo de horas y viático de alimentación.

---

## 18. Triple Vista Comparativa de Tablero Kanban en Torre de Control (`Torre.vue` — REQ-1096 — 02-Nov-2026)

### 18.1. Objetivo de Usabilidad y Evaluación Comparativa ("Full Sucursal")
Con el propósito de resolver la búsqueda y contención visual cuando una sucursal opera a máxima capacidad ("Full Sucursal") y permitir evaluar en vivo las alternativas de experiencia de usuario, `Torre.vue` dispone en su selector principal de vistas de **3 modalidades de tablero Kanban contiguas**:

1. **`🗂️ Tablero Kanban` (`activeView = 'kanban'` — Vista Base Original):**
   - Conserva 100% intacta la estructura original de 6 columnas y sus tarjetas clásicas sin alteraciones.
2. **`⚡ Kanban + Filtros` (`activeView = 'kanban_filtros'` — Propuesta UX de Alta Densidad y Tarjetas Contextuales):**
   - Incorpora una **Barra de Comando y Filtros Multicriterio** que permite filtrar simultáneamente por:
     - **Tipo de Fecha (`FECHA_EJECUCION` vs. `FECHA_VENTA`)** con Presets rápidos (`Todos`, `Hoy`, `Mañana`, `Esta Semana`, `Este Mes`) y rango `Desde` / `Hasta`.
     - **Operador Asignado** (incluyendo filtro rápido `Sin Operador`).
     - **Rigger Asignado** (incluyendo filtros rápidos `Falta Rigger` y `Servicio Solo Rigger`).
     - **Equipo / Patente**, **Cliente Mandante** y **Ejecutivo Comercial**.
     - **Selector de Densidad (`Expandida` vs. `Compacta`)** y **Agrupación Intra-Columna por Horizonte de Fecha**.
   - En las columnas de **Fase Operativa (Columnas 3, 4 y 5)**, las tarjetas muestran explícitamente:
     - **Folio (`codi_proyecto`)** y **Cliente (`nombre_cliente`)** + **Obra**.
     - **Fechas Duales:** Ventana de Ejecución (`Inicio ➔ Término`) y Fecha de Venta/Cotización.
     - **Operador Asignado**, **Rigger Asignado** y **Equipo / Patente** (o insignia `SOLO RIGGER`).
3. **`🗄️ Cardex 3D` (`activeView = 'kardex'` — Mueble Tarjetero 3D con Elevación Dinámica de Fichas):**
   - Representa cada una de las 6 columnas operativas como un **cajón tarjetero indexado en perspectiva 3D (`CSS3 perspective / preserve-3d`)**.
   - **Estado Plegado en Cajón (Reposo):** Las tarjetas apiladas muestran en su ceja superior biselada únicamente el **Número del Negocio (`codi_proyecto`)** y el **Nombre del Cliente (`nombre_cliente`)**, permitiendo contener decenas de fichas por columna en una sola vista.
   - **Elevación 3D por Criterio (`Pop-Up 3D`):** En la medida en que el usuario selecciona un criterio en la barra superior (por **Fecha de Ejecución**, **Fecha de Venta**, **Píldora de Fecha específica del carrusel temporal**, **Operador**, **Rigger**, **Cliente** o búsqueda de texto) o interactúa con una ceja, las tarjetas que cumplen el criterio **se levantan físicamente en 3D fuera del cajón**, desplegando el detalle completo del servicio (**Fechas de Ejecución y Venta, Operador, Rigger, Equipo/Patente, Obra, Monto y acceso directo al expediente**).

---

## 19. Gobernanza del Estructurador Comercial, Ciclo de Vida de Rigger/Prevencionista, Vigencia de Versiones de Cotización en Operación y Herencia de Piso Mínimo (`REQ-1100` — 03-Nov-2026)

### 19.1. Ciclo de Vida de Rigger y Prevencionista en el Estructurador de Servicios
1. **Inyección Inicial en Preventa al Marcar el Check/Selector:**
   - Cuando el ejecutivo comercial marca manualmente `Requiere Rigger = SÍ` (`opportunity.requiere_rigger = true`) o `Prevencionista = SÍ` (`opportunity.requiere_prevencionista = true`) durante la estructuración comercial (`!isHydrating.value`), el **Estructurador de Servicios** agrega inmediatamente la fila comercial correspondiente (`PERSONAL CERTIFICADO — RIGGER` con descripción `"Servicio de Rigger Certificado"` o `PERSONAL CERTIFICADO — PREVENCIONISTA` con descripción `"Servicio de Prevencionista Certificado"`), siempre que no exista ya en `lines.value`.
2. **Eliminación Comercial Respetada y Desacoplada del Requerimiento Operativo:**
   - El ejecutivo comercial **puede eliminar libremente** la fila de `RIGGER` o `PREVENCIONISTA` desde el Estructurador de Servicios (mediante `eliminarLinea(idx)`) cuando, por motivos comerciales, dicho recurso está incluido en la tarifa de la grúa o no se cobra como ítem separado en la cotización PDF.
   - **Regla de No-Regresión Operativa:** Eliminar la fila comercial del Estructurador **NO desmarca** `opportunity.requiere_rigger = true` ni `opportunity.requiere_prevencionista = true`, de modo que Operaciones conserva intacta la instrucción de asignar un Rigger/Prevencionista a la maniobra.
   - **Prohibición de Re-Inyección Automática en Hidratación (`isHydrating` Guard):** Ambos `watch` (`opportunity.value.requiere_rigger` y `opportunity.value.requiere_prevencionista`) deben evaluar obligatoriamente `if (isHydrating.value) return;` en su primera línea. Queda estrictamente prohibido que al abrir un negocio existente, cambiar de pestaña o recargar `cargarDatosCotizacion()` el sistema vuelva a inyectar automáticamente la fila de Rigger o Prevencionista que el ejecutivo comercial decidió eliminar o excluir del itemizado.

### 19.2. Limpieza y Sugerencia Automática de Descripción al Cambiar Categoría o Subcategoría (`onTipoChange` / `onSubcategoriaChange`)
1. **Saneamiento al Cambiar `Categoría` (`onTipoChange`):**
   - Cuando el usuario cambia la categoría (`line.tipo`) de una fila existente en el Estructurador (por ejemplo, cambiando una fila de `PERSONAL CERTIFICADO` a `GRUAS TELESCOPICAS`), si `line.descripcion` contiene una glosa por defecto de otra categoría (`"Servicio de Rigger Certificado"`, `"Servicio de Prevencionista Certificado"`, `"Flete / Traslado "` o `"HORAS MINIMAS DIARIAS "`), el sistema **limpia automáticamente `line.descripcion`** para impedir que una grúa conserve por arrastre la glosa `"Servicio de Rigger Certificado"`.
2. **Sugerencia Automática al Seleccionar `Subcategoría` (`onSubcategoriaChange`):**
   - Al seleccionar una `Subcategoría` (`line.subcategoria`):
     - Si `line.tipo === 'GRUAS TELESCOPICAS'` o `'CAMIONES PLUMA'` y `line.descripcion` está vacía o contiene una plantilla previa (`"Servicio de Rigger Certificado"`, `"Servicio de Prevencionista Certificado"`, `"HORAS MINIMAS DIARIAS ..."`), se sugiere automáticamente `HORAS MINIMAS DIARIAS ${line.subcategoria}` (cuando la unidad es `Horas Diarias Minimas`) o `SERVICIO ${line.subcategoria}`.
     - Si `line.tipo === 'PERSONAL CERTIFICADO'` y `line.subcategoria === 'RIGGER'`, se sugiere `"Servicio de Rigger Certificado"`. Si `line.subcategoria === 'PREVENCIONISTA'`, se sugiere `"Servicio de Prevencionista Certificado"`.

### 19.3. Gobernanza de Versiones de Cotización para Servicios en Operación (`id_proyecto_estado >= 3`)
1. **Edición Comercial Controlada sin Regresión de Estado Operativo:**
   - Cuando un negocio ya se encuentra en fase operativa (`id_proyecto_estado >= 3`: Asignación, Preparación, En Ejecución o Cierre Técnico), la pestaña `1. Preventa Comercial` dispone del botón explícito **`[✏️ Modificar Cotización / Nueva Versión]`** (`modoEdicionComercialOperaciones`).
   - Al activarlo, se habilita la edición del Estructurador de Servicios y el botón **`[📄 Generar Nueva Versión Cotización]`** (`generarPDF`), manteniendo **oculto y bloqueado el botón `[Generar Requerimiento]`** (`estadoDbActual <= 2`).
   - **Invariante de Continuidad Operacional:** Generar o enviar una nueva versión de cotización sobre un servicio en operación **NUNCA retrocede `id_proyecto_estado` a `1` o `2`**, **NUNCA exige volver a pasar por `"Generar Requerimiento"`**, **NUNCA bloquea los registros de viaje (`tequ_log_desplazamiento`) de los operadores en la PWA** y **NUNCA elimina las asignaciones operativas (`tpry_rel_equipo`, `tpry_rel_persona`, `equipo_asignado_id`, `operador_asignado_id`, `rigger_asignado_id`)**.
2. **Snapshot por Versión y Condición de Vigencia Operativa (`BORRADOR_NO_ENVIADO` vs. `ENVIADA_VIGENTE`):**
   - Al invocar `generarCotizacionVersion` (`POST /api/proyectos/:id/generar-cotizacion`), cada versión registrada en `crm_v1.cotizaciones_historicas` almacena su propio `lineas_snapshot` (copia inmutable de las líneas comerciales de esa versión) y nace con `estado_vigencia: 'BORRADOR_NO_ENVIADO'`.
   - **Regla de Vigencia en Operación:** Si el proyecto ya está en Operación (`id_proyecto_estado >= 3`), mientras la nueva versión (`v2`, `v3`, etc.) **NO haya sido enviada formalmente al cliente** mediante **`[ENVIAR COTIZACIÓN]`**:
     - El sistema despliega una alerta explícita al ejecutivo comercial:
       > *"⚠️ Atención Comercial: Ha generado una nueva versión de cotización (vX) sobre un servicio que ya está en Operación. Mientras NO envíe formalmente esta cotización al cliente ([ENVIAR COTIZACIÓN]), esta versión NO tiene validez operativa y el Report Diario seguirá rigiéndose por la última cotización enviada."*
     - En `2. Control de Versiones & Envíos`, la versión no enviada exhibe la insignia **`🟠 BORRADOR SIN VALIDEZ OPERATIVA (PENDIENTE DE ENVÍO)`**, mientras la última versión enviada mantiene la insignia **`🟢 VIGENTE EN OPERACIONES (ENVIADA)`**.
     - El backend conserva en `crm_v1.lineas_operativas_vigentes` (y en la resolución de `horas_minimas` del Report Diario) la estructura de la **última cotización enviada formalmente**, de modo que un borrador no enviado jamás altera la operación en curso.
3. **Activación Automática en Caliente (`Hot-Sync`) al Enviar Formalmente la Nueva Cotización (`[ENVIAR COTIZACIÓN]`):**
   - El bloque `2. Control de Versiones & Envíos` y su botón **`[ENVIAR COTIZACIÓN]`** permanecen siempre habilitados, incluso cuando `isModoOperaciones` es `true`.
   - En el instante en que el ejecutivo comercial envía formalmente la nueva versión al cliente (`ModalEnviarCotizacion.vue` ➔ `onEmailSent` ➔ `PUT /api/proyectos/:id`):
     - La versión enviada pasa a `estado_vigencia = 'ENVIADA_VIGENTE'`.
     - El backend (`proyectoModel.updateProyecto`) actualiza `crm_v1.lineas_operativas_vigentes` con el `lineas_snapshot` de la versión recién enviada y sincroniza en caliente (`hot-sync`) los atributos comerciales (`descripcion`, `unidad`, `cantidad`, `cantidad_dias`, `cantidad_horas`, `pisoMinimo`, `valorUnitario`) en `crm_v1.lineas_servicio`, **preservando intactos** `equipo_asignado_id`, `operador_asignado_id`, `rigger_asignado_id`, `fecha_plan_ini` y `fecha_plan_fin`.
     - Asimismo, actualiza automáticamente `horas_minimas` y recalcula `horas_facturables = GREATEST(COALESCE(horas_operadas, 0), nuevo_piso_minimo)` en los registros abiertos/no validados de `tedp_reporte_avance` pertenecientes al proyecto.

4. **Contrato E2E de 5 Eslabones — Invariante Anti-Reversión al Re-cotizar (`[COM-01]` / `REQ-1252`):**
   - **Eslabón 1 (Captura UI — `GestorOportunidades.vue`):**
     - `onEmailSent` desempaqueta `res.data?.proyecto || res.data` tanto en `GET /proyectos/:id` como en `PUT /proyectos/:id` y rehidrata inmediatamente `lines.value`, `snapshotComercial.value`, `cotizaciones_historicas.value` y `opportunity.value.json_field.crm_v1`.
     - `cargarDatosCotizacion` reconcilia `lines.value` y `snapshotComercial.value.lines` contra `ENVIADA_VIGENTE.lineas_snapshot` cuando `estadoDb >= 3` sin borrador pendiente y `version_cotizacion_vigente_operaciones` sea inferior o ausente.
     - `buildPayload` preserva `version_cotizacion_vigente_operaciones` e `historial_reversos_verificacion`.
   - **Eslabón 2 (Contrato API — `proyectosController.js`, `proyectoModel.js`):**
     - `PUT /api/proyectos/:id` promueve `ENVIADA_VIGENTE` en cualquier estado (`1..8`), sincroniza `snapshot_comercial.lines`, `lineas_operativas_vigentes`, `lineas_servicio`, `es_valor_fijo` (simétrico `true/false`) y `pisoMinimo`; bloquea saltos directos de `estadoDB <= 2` hacia `estadoEntrante >= 4` (exigiendo paso por `3` Validación); impide que guardados en `estadoActual >= 4` sin nuevo envío pisen los atributos comerciales de `ENVIADA_VIGENTE.lineas_snapshot`; y `reversarACotizacion` reinicia `ejecucion_v1.subtab_activa = 'validacion'`.
   - **Eslabón 3 (Persistencia BD — `tpry_proyecto.json_field.crm_v1`, `tedp_reporte_avance`):** Garantía atómica de consistencia entre `cotizaciones_historicas[ENVIADA_VIGENTE].lineas_snapshot`, `lineas_servicio`, `lineas_operativas_vigentes`, `snapshot_comercial.lines`, `es_valor_fijo`, `pisoMinimo` y `tedp_reporte_avance.horas_minimas`.
   - **Eslabón 4 (Consola Web):** Estructurador de Servicios, Verificación Diff, Control en Vivo, ITS y Carátula EDP muestran la versión vigente sin regresión visual a `V1`.
   - **Eslabón 5 (Salida Documentos PDF / Correo):** PDF de Cotización, PDF Report Diario, PDF ITS y PDF EDP reflejan la misma modalidad y tarifas de la versión vigente.

### 19.4. Resolución Unificada de Horas Mínimas Contractuales (`pisoMinimo`) en Todas las Vías de Creación de Report Diario
1. Tanto `controlVivoController.overrideHitoActividad` (al crear o actualizar un reporte desde la Matriz PMO / Control en Vivo) como `reportDiarioController.regularizarReporteManual` y `reportDiarioController.getReportContexto` deben resolver `horas_minimas` dinámicamente desde la línea comercial vigente del equipo (priorizando `crm_v1.lineas_operativas_vigentes` o el `lineas_snapshot` de la última versión en `cotizaciones_historicas` con `eventos_envio` / `evento_envio`, y en su defecto `crm_v1.lineas_servicio`), extrayendo `Number(linea.pisoMinimo || linea.cantidad_horas)` y utilizando `8.0` únicamente como fallback de último recurso cuando no exista piso mínimo definido (`> 0 && <= 24`).

---

## 20. Taxonomía Determinista de Líneas por Categoría y Subcategoría — Prohibición de Inferencia por Descripción Libre (`REQ-1101` / `CASO-20261103-05` — 03-Nov-2026)

### 20.1. Regla Inviolable de Clasificación de Líneas Comerciales (`GestorOportunidades.vue` & `Torre.vue`)
1. **Prohibición de Evaluar `l.descripcion` para Clasificar el Tipo de Recurso:**
   - El campo `l.descripcion` en el Estructurador de Servicios es un texto comercial libre donde el ejecutivo redacta glosas como *"HORAS MÍNIMAS MENSUALES ARRIENDO DE CAMIÓN PLUMA CON OPERADOR"*, *"CON RIGGER CERTIFICADO"* o *"INCLUYE TRASLADO"*.
   - Queda **estrictamente prohibido** utilizar `l.descripcion` para determinar si una línea pertenece a:
     - **Sección 1 (`1. FLOTA PRINCIPAL & OPERADORES DE SERVICIO` — `linesEquiposPrincipales`)**
     - **Sección 2 (`2. EQUIPOS DE TRASLADO & CHOFERES (LOGÍSTICA)` — `isTrasladoLine`)**
     - **Sección 3 (`3. ESPECIALISTAS & PERSONAL TÉCNICO EN TERRENO` — `isPersonalLine`)**
     - **Modalidad Dry Lease (`PLATAFORMAS` — `esLineaPlataforma`)**
2. **Reglas Deterministas por Atributos Estructurados (`l.tipo`, `l.subcategoria`, `l.unidad`):**
   - **`isPersonalLine(l)`:** Retorna `true` única y exclusivamente cuando `l.tipo` es `'PERSONAL CERTIFICADO'` / `'PERSONAL'` (o cuando `l.tipo === ''` en registros legacy y `l.subcategoria` es `'RIGGER'`, `'PREVENCIONISTA'`, `'OPERADOR'` o `'SUPERVISOR'`). Si `l.tipo !== ''` (por ejemplo `'GRUAS TELESCOPICAS'`, `'CAMIONES'`, `'GRUA HORQUILLA'`, `'PLATAFORMAS'`, `'TRASLADOS'`), retorna siempre `false`.
   - **`isTrasladoLine(l)`:** Retorna `true` única y exclusivamente cuando `l.tipo` es `'TRASLADOS'` / `'TRASLADO'` / `'FLETE'` o cuando `l.unidad` corresponde a una unidad de traslado (`'TRASLADO IDA/VUELTA'`, `'TRASLADO SOLO IDA'`, `'TRASLADO SOLO RETORNO'`, `'TRASLADO'`, `'FLETE'`, `'VIAJE'`).
   - **`esLineaPlataforma(l)`:** Retorna `false` de inmediato si `l.tipo === 'TRASLADOS'`, `l.tipo === 'CAMIONES'` o `l.subcategoria.includes('CAMION PLATAFORMA')`, impidiendo confundir un camión plataforma logístico con una plataforma elevadora (manlift / tijera) Dry Lease.
   - **Rol de Operador para `CAMIONES — CAMION PLUMA`:** `tripulacionAsignada` y `getOperadorAsignadoAEquipo` evalúan `${line.tipo} ${line.subcategoria}` para asignar el cargo `'Operador Camión Pluma'` cuando corresponde a `CAMIONES` / `PLUMA`.

### 20.2. Resolución Integral de Equipo y Operador en `Torre.vue` (`getFichaOperativa` y `getHitoAsignacion`)
1. **Resolución de Equipo / Patente (`equipoNombre` / `equipoLabel`):**
   - Evalúa en orden de precedencia: `ej.equipo_id` ➔ `lineas.find(l => l.equipo_asignado_id)?.equipo_asignado_id` ➔ `ej.equipos_extra.find(ex => ex?.id_equipo)?.id_equipo` ➔ `ej.recursos_asignados?.equipos?.[0]`.
   - Si aún no existe patente asignada, resuelve la subcategoría de la primera línea comercial de maquinaria (`reqEquipoComercial`) antes de recurrir al valor por defecto de `crm.familia_servicio`.
2. **Resolución de Operador / Conductor (`operadorNombre` / `operadorLabel`):**
   - Evalúa en orden de precedencia: `ej.operador_id` ➔ `lineas.find(l => l.operador_asignado_id)?.operador_asignado_id` ➔ `ej.equipos_extra.find(ex => ex?.chofer_id)?.chofer_id` ➔ `ej.chofer_id` ➔ `ej.tripulacion_asignada.find(t => /operador|chofer|conductor/i.test(t.rol || t.cargo))?.id_user`.

### 20.3. Matriz Determinista de Visibilidad de Líneas `TRASLADOS` en Sección 2 (`sincronizarTrasladosComerciales`) — Cero Lectura de `descripcion`
Queda **estrictamente prohibido** evaluar el texto libre `l.descripcion` o depender de `opportunity.value?.tipo_caso === 5` para decidir si una línea de `Categoría = TRASLADOS` se muestra en la **Sección 2 (`2. EQUIPOS DE TRASLADO & CHOFERES`)**. La decisión se gobierna **100% por `Categoría (l.tipo)` y `Subcategoría (l.subcategoria)`**:

| # | Composición de Equipos Principales (Sección 1) | Línea en `Categoría = TRASLADOS` | ¿Se muestra en Sección 2 (Asignación de Vehículo + Chofer)? | Razón de Negocio |
| :--- | :--- | :--- | :---: | :--- |
| **1** | **Solo Camión (`Categoría = CAMIONES`, ej. `CAMION PLUMA`)** (sin Plataformas/Horquillas) | Cualquier subcategoría | **NO (`false`)** | El Camión Pluma es autopropulsado (viaja con su propio operador) y no lleva camión auxiliar de contrapesos. Su línea de traslado es solo cobro comercial. |
| **2** | **Grúa Telescópica (`Categoría = GRUAS TELESCOPICAS`)** | `Subcategoría` de Grúa (`GRUA ... TON`) | **NO (`false`)** | Es el cobro de movilización de la propia Grúa Telescópica (autopropulsada, viaja con su operador de Sección 1). |
| **3** | **Grúa Telescópica (`Categoría = GRUAS TELESCOPICAS`)** | `Subcategoría` de Camión Auxiliar (`CAMA BAJA`, `CAMIÓN PLATAFORMA`, `RAMPLA`, `TRACTOCAMIÓN`) | **SÍ (`true`)** | Cuando una Grúa Telescópica lleva además una línea de `TRASLADOS` con subcategoría `CAMA BAJA` / `CAMIÓN PLATAFORMA`, corresponde al camión auxiliar que transporta sus contrapesos/aparejos y requiere asignar vehículo + chofer. |
| **4** | **Equipos No Autopropulsados (`Categoría = PLATAFORMAS`, Alza Hombre, Horquilla)** | `Subcategoría` de Camión (`CAMA BAJA`, `CAMIÓN PLATAFORMA`) | **SÍ (`true`)** | Las plataformas/horquillas no se desplazan solas por carretera; requieren asignar el camión de traslado y su chofer en Sección 2. |
| **5** | **Ningún equipo en Sección 1** (`linesEquiposPrincipales.length === 0`, solo venta de `TRASLADOS`) | Cualquier subcategoría | **SÍ (`true`)** | Es un servicio de Flete/Transporte puro; requiere asignar en Sección 2 el camión y el chofer que hará el viaje. |

---

## 21. Eliminación de Prellenados en Condición del Servicio y Alimentación/Pensiones (`REQ-1103`) y Obligatoriedad de Descripción del Servicio con Herencia a la Orden de Trabajo (`REQ-1104` — 04-Nov-2026)

### 21.1. Condición del Servicio y Responsabilidad de Alimentación / Pensiones Sin Prellenado ni Opción `"No Aplica"` (`REQ-1103`)
1. **Inicialización en Blanco (`''`) por Defecto:**
   - El estado reactivo `comercial.value.condicion_servicio` debe inicializarse en blanco (`''`, nunca prellenado en `'programado'`).
   - Los 5 campos de `comercial.value.pensiones` (`alojamiento_costeado`, `desayuno_costeado`, `almuerzo_costeado`, `cena_costeado`, `traslado_costeado`) deben inicializarse en blanco (`''`, nunca prellenados en `'CLIENTE'` ni `'SAN_PABLO'`).
2. **Eliminación de la Opción `"No Aplica (N/A)"` y Alerta Visual en Rojo:**
   - Se elimina de los 5 selectores de pensiones la opción `<option value="NA">No Aplica (N/A)</option>` y el badge `"⚠️ NO APLICA (Servicio de 1 Día)"`.
   - Cada selector ofrece únicamente el placeholder `<option value="" disabled>-- Seleccionar (Obligatorio) --</option>`, `<option value="CLIENTE">Costeado por Cliente</option>` y `<option value="SAN_PABLO">Costeado por San Pablo</option>`.
   - Tanto `Condición del Servicio *` (`Programado` vs. `A Disponibilidad`) como cada uno de los 5 selectores de `Pensiones *` se marcan visualmente en rojo (`border-red-500/80 bg-red-500/10`) mientras permanezcan vacíos (`''`).
   - Además de la sub-pestaña `Condiciones Comerciales`, el bloque de `Condición del Servicio *` y `Alimentación, Estadía y Traslado Personal *` se expone directamente en el formulario principal de `1. Preventa Comercial` para que el vendedor lo complete sin omisiones antes de cotizar.
3. **Hidratación Estricta sin Fallbacks Prellenados (`cargarDatosCotizacion`):**
   - Al cargar un negocio existente, `comercial.value.condicion_servicio = crm.condicion_servicio || ''` y `comercial.value.moneda = crm.moneda || 'CLP'`.
   - Cada campo de `comercial.value.pensiones` se hidrata exclusivamente si su valor guardado es `'CLIENTE'` o `'SAN_PABLO'`; si está vacío o era `'NA'`, se mantiene en `''` para obligar al usuario a definirlo conscientemente.
4. **Compuerta de Validación Obligatoria (`validarDatosPreventaParaCotizar`):**
   - Antes de permitir `Generar Cotización PDF` o `Generar Requerimiento` hacia Operaciones, el sistema verifica obligatoriamente que `comercial.value.condicion_servicio` (`'programado'` o `'disponibilidad'`) y los 5 campos de `comercial.value.pensiones` (`'CLIENTE'` o `'SAN_PABLO'`) estén seleccionados.

### 21.2. Obligatoriedad de Descripción Técnica del Servicio en Preventa y Desacople de Comentarios (`REQ-1104` / Actualizado por `REQ-1238`)
1. **Separación Estricta respecto a Comentarios Internos (Actualización §31):**
   - Los campos `opportunity.value.descripcion` (`Descripción Técnica del Servicio / Faena *`) y `siteVisit.value.detalle_servicio` (`Detalle Técnico del Servicio a realizar *`) describen **exclusivamente el alcance técnico/operativo formal de la maniobra**, quedando prohibido instruir o mezclar allí notas internas comerciales (tarifas reservadas, autorizaciones de Uber, acuerdos internos de vendedores o viáticos confidenciales).
   - Toda nota comercial privada se registra en **Comentario Interno Comercial** (`comentario_interno_comercial`), las notas formales visibles para el mandante en **Observaciones de Cotización (Público / Cliente)** (`observaciones_cotizacion`), y la coordinación transversal con Operaciones/PMO en la **Bitácora General Heredable** (`tpry_proyecto_bitacora`).
   - Tanto `guardarEnPreventa()` como `validarDatosPreventaParaCotizar()` exigen que la descripción técnica del servicio no esté vacía.
2. **Herencia Automática en Pantalla (`3. Asignación Recursos OT`) y en el PDF Oficial de la OT (`proyectoModel.js`):**
   - En la sub-pestaña `3. Asignación Recursos OT` (`operacionesSubTab === 'asignacion'`), se despliega la descripción técnica del servicio heredada para el operador, complementada por la **Bitácora General Heredable** transversal (`Preventa ➔ OT ➔ Ejecución ➔ Cierre`), sin exponer jamás `comentario_interno_comercial` fuera del ámbito comercial autorizado.
### 21.3. Regla de Visualización de Horas Mínimas y Políticas de Cobro por Equipo/Patente en la Orden de Trabajo (`REQ-1105`)
1. **Exclusión Estricta de `Personal Certificado` y `Traslados` (`esLineaPersonalOT` / `esLineaTrasladoOT`):**
   - Al construir la Orden de Trabajo (`generarOTVersion` en `proyectoModel.js`), el sistema clasifica las líneas exclusivamente por `l.tipo` (`Categoría`) y `l.subcategoria` (`Subcategoría`), excluyendo de forma absoluta las categorías `PERSONAL CERTIFICADO` (`PERSONAL`, `RIGGER`, `PREVENCIONISTA`, `SUPERVISOR`) y `TRASLADOS` (`TRASLADO`, `FLETE`) y prohibiendo evaluar `l.descripcion`.
2. **Despliegue de Todos los Equipos con su Política de Cobro por Patente y Deduplicación Física:**
   - Para cada línea perteneciente a categorías de **Equipos** (`lineasEquiposOT`), se priorizan las líneas base comerciales (`is_linea_base !== false`) y se deduplica por patente (`_resolved_patente`), garantizando la regla **`1 Patente Física = 1 Política de Cobro Contractual`** (`Horas Mes Minimas` -> `X hrs mensuales mínimas (N Meses)`, `Horas Diarias Minimas` -> `X hrs diarias mínimas (N Días)`, `Valor Fijo` -> `Servicio a Valor Fijo Convenido`).
   - En la **Sección 2 (`Piso Mínimo Contractual`)** del PDF de la OT se imprimen todos los equipos principales distintos con su respectiva patente y política de cobro.
   - En la **Sección 3 (`3. Flota & Convoy de Equipos Asignados`)** del PDF de la OT (manteniendo sus 5 columnas canónicas: `N°`, `Equipo / Modelo`, `Patente (PPU)`, `Segmento`, `Operador / Chofer Asignado`), cada equipo principal se lista como `<Categoría> — <Subcategoría>` con segmento `Izaje Principal` y rol `(Operador)`, impidiendo que una patente de `Izaje Principal` (ej. Camión Pluma autopropulsado) se duplique o clasifique como `Traslado & Logística`.





---

## 22. Relevos de Operador por Fecha en un Mismo Equipo, Tramo de Traslado (`Solo Ida`), Nuevo Estándar de 3 Indicadores de Viáticos (`V2_3_INDICADORES`) y Limpieza de Glosa Copec (`REQ-1106`, `REQ-1110`, `REQ-1111` — 04-Nov-2026)

### 22.1. Relevos de Operador por Fecha en un Único Equipo (`turnos_operadores` — `REQ-1110`)
1. **Unicidad de Patente en Flota Principal y Arreglo `turnos_operadores`:**
   - Queda prohibido duplicar la misma máquina física (`id_equipo`) en dos filas distintas de `1. Flota Principal & Operadores de Servicio` para asignar un relevo de operador.
   - Cada línea de equipo principal admite el arreglo estructurado `turnos_operadores: [{ operador_id, fecha_ini, fecha_fin }]`, gestionable desde el botón **`+ Relevo`** en `3. Asignación Recursos OT`.
   - En el PDF de la Orden de Trabajo (`proyectoModel.generarOTVersion`), la tabla `3. Flota & Convoy de Equipos Asignados` consolida una única fila por patente y lista en la columna `Operador / Chofer Asignado` a cada operador con su ventana de fechas (`DD-MM-YYYY al DD-MM-YYYY`), mientras que `4. Dotación Humana & Tripulación de Faena` incorpora a todos los operadores de relevo.

### 22.2. Especificación de Tramo en Equipos de Traslado (`modalidad_traslado` — `REQ-1110`)
1. Cada vehículo en `2. Equipos de Traslado & Choferes (Logística)` dispone del selector `modalidad_traslado`:
   - `IDA_VUELTA`: **`Ida y Vuelta`**
   - `SOLO_IDA`: **`SOLO IDA — Entrega en Obra (Retiro Pendiente)`**
   - `SOLO_RETORNO`: **`SOLO RETORNO — Retiro desde Obra`**
2. Dicha glosa se imprime explícitamente en la columna `Segmento` de la Orden de Trabajo PDF (`Traslado (SOLO IDA — Entrega en Obra (Retiro Pendiente))`).

### 22.3. Nuevo Formato de 3 Indicadores de Viáticos (`Traslado`, `Alimentación`, `Alojamiento`) y Convivencia `V1` / `V2` (`REQ-1111`)
1. **Reemplazo del Desglose de 5 Ítems por 3 Indicadores Consolidados:**
   - El desglose heredado (`Desayuno`, `Almuerzo`, `Cena`, `Alojamiento`, `Traslado`) se reemplaza en Preventa, Operaciones y PDFs de Cotización y OT por **3 indicadores obligatorios**:
     1. **`Traslado`** (`traslado_costeado`: `'CLIENTE'` | `'SAN_PABLO'`)
     2. **`Alimentación`** (`alimentacion_costeado`: `'CLIENTE'` | `'SAN_PABLO'`)
     3. **`Alojamiento`** (`alojamiento_costeado`: `'CLIENTE'` | `'SAN_PABLO'`)
2. **Estrategia de Convivencia sin Migración Destructiva (`V2_3_INDICADORES` vs. `V1_5_ITEMS`):**
   - Todo registro nuevo o editado persiste `formato_viaticos: 'V2_3_INDICADORES'` y ejecuta escritura espejo (`Dual-Write`) copiando `alimentacion_costeado` hacia `desayuno_costeado`, `almuerzo_costeado` y `cena_costeado` para mantener compatibilidad total con ITS y RRHH.
   - Los servicios históricos con `formato_viaticos === 'V1_5_ITEMS'` que posean valores diferenciados entre desayuno, almuerzo y cena continúan renderizando su desglose original en los PDFs sin alteración.

### 22.4. Eliminación de Referencia Estática a Carlos Mendoza / Tarjeta Copec (`REQ-1106`)
1. Se elimina de `GestorOportunidades.vue` cualquier placeholder estático de solicitudes Copec (`Carlos Mendoza`, `HW-8842`, `#COPEC-8492`).
2. En la Sección `5. Elementos de Izaje, Logística & Suministros` del PDF de la Orden de Trabajo (`proyectoModel.generarOTVersion`), cuando el combustible es suministrado por Grúas San Pablo, se imprime exclusivamente:
   > **`Suministrado por Grúas San Pablo (Incluido en tarifa del servicio).`** (prohibida toda mención a `"Carga con Tarjeta Copec en ruta"`).

---

## 23. Blindaje Anti-Regresión de Estado Operativo, Preservación de `ejecucion_v1` ante Pestañas Obsoletas y Verificador Reactivo de Versión Web (`REQ-1112` / `CASO-20261104-02` — 04-Nov-2026)

### 23.1. Candado Anti-Regresión en `proyectoModel.updateProyecto`
1. **Prohibición de Retroceso de `id_proyecto_estado` por Payloads Obsoletos:**
   - Si el estado actual en base de datos es `estadoDB > 1` y un `PUT /api/proyectos/:id` envía un `id_proyecto_estado < estadoDB` (sin flag explícito de reversión administrativa `allow_state_rollback: true`), `updateProyecto` **bloquea el retroceso y conserva `estadoDB`**.
2. **Preservación Profunda de `ejecucion_v1` y Fusión No Destructiva de `cotizaciones_historicas`:**
   - Si un payload entrante desde una pestaña en modo Preventa envía `ejecucion_v1` vacío o sin `ot_versiones` / `equipo_id` cuando la base de datos ya los posee, el backend preserva íntegramente `currentJson.ejecucion_v1` y las claves raíz (`dossier_documentos`, `control_vivo_overrides`, `dias_laborales_override`, `contrato_arriendo`).
   - El arreglo `crm_v1.cotizaciones_historicas` se fusiona por `version` (`Map`), conservando los `eventos_envio` e `id_doc` existentes para que ninguna pestaña desactualizada pueda borrar versiones previas.
3. **Pre-Sincronización antes de Registrar Envío de Correo (`onEmailSent`):**
   - En `GestorOportunidades.vue`, antes de ejecutar `PUT /proyectos/:id` al enviar una cotización por correo, `onEmailSent` consulta `GET /proyectos/:id` para hidratar el `id_proyecto_estado` y `ejecucion_v1` vigentes en el servidor.

### 23.2. Verificador Automático de Versión Web vs. Servidor (`App.vue` & `GET /api/backlog/version`)
1. El endpoint público `GET /api/backlog/version` responde con cabeceras `Cache-Control: no-store, no-cache, must-revalidate` y expone la versión vigente de `package.json`.
2. `App.vue` verifica la versión al iniciar, en cada cambio de ruta (`router.afterEach`), al recuperar el foco/visibilidad de la pestaña (`visibilitychange` / `focus`) y cada 3 minutos, ejecutando `window.location.reload()` cuando detecta una versión nueva desplegada en el servidor.

---

## 24. Estándar Tipográfico de Alta Legibilidad en PDF de Orden de Trabajo (`REQ-1114`) e Ingreso/Reasignación de Ejecutivo Comercial Responsable (`REQ-1115` — 04-Nov-2026)

### 24.1. Tipografía Aumentada y `--disable-smart-shrinking` en PDF de Orden de Trabajo (`REQ-1114`)
1. En `proyectoModel.generarOTVersion`, la plantilla HTML A4 de la Orden de Trabajo aplica obligatoriamente la siguiente escala tipográfica de alta legibilidad para lectura en terreno e impresión física:
   - `body`: `font-size: 14px; line-height: 1.45;`
   - `.ot-title`: `font-size: 24px; font-weight: 900;`
   - `.ot-code`: `font-size: 16px;` y `.ot-version`: `font-size: 13px;`
   - `.section-title`: `font-size: 14px;`
   - Tablas `.info-grid` y `table.data-table`: `font-size: 13.5px;` (encabezados `th`: `12.5px`, etiquetas `.info-lbl`: `13px`)
   - Filas **`Descripción del Servicio (Preventa)`** e **`Instrucciones & Observaciones`**: `font-size: 15px; line-height: 1.5; font-weight: 700 / 600;`
2. El comando `wkhtmltopdf` incluye obligatoriamente el flag `--disable-smart-shrinking` para impedir que el motor reduzca proporcionalmente las fuentes al renderizar el documento A4.

### 24.2. Ingreso de Cotización por Usuario A a Nombre de Usuario B y Reasignación de Ejecutivo Responsable por Administrador (`REQ-1115`)
1. **Selección de Ejecutivo en Creación de Cotización (Usuario A $\rightarrow$ Usuario B):**
   - Al crear una nueva oportunidad/cotización (`!opportunity.id_proyecto`), el selector **`Ejecutivo Comercial Responsable`** (disponible tanto en el badge superior del header como en la sección `1. Datos de la Oportunidad`) está habilitado para cualquier usuario autenticado, permitiendo que un usuario A ingrese la cotización asignándola directamente a un ejecutivo B (`opportunity.id_usuario_creacion`).
2. **Reasignación de Ejecutivo Responsable en Procesos en Curso por Perfil Administrador (`esUsuarioAdministrador`):**
   - Para usuarios con rol Administrador (`ADMIN`, `SUPERADMIN`, `GSP_ADMIN`, `GERENCIA`, `GERENTE`, `DIRECTOR`), el selector **`Ejecutivo Comercial Responsable`** permanece habilitado en todo momento (ubicado fuera de `<fieldset :disabled="isBloqueadoComercial">`) sobre cualquier proceso comercial existente.
   - Al cambiar el ejecutivo responsable (`onCambiarEjecutivoResponsable`), el sistema actualiza de inmediato en PostgreSQL (`PUT /api/proyectos/:id` vía `proyectosController.js` y `proyectoModel.js`) tanto la columna `tpry_proyecto.id_usuario_creacion` como los atributos `id_vendedor`, `vendedor_nombre`, `vendedor_email` y `vendedor_telefono` en `json_field.crm_v1` y `snapshot_comercial`.
   - Asimismo, `proyectoModel.generarCotizacionVersion` resuelve el emisor comercial del PDF priorizando `crm.id_vendedor || p.id_usuario_creacion`.

---

## 25. Visualización Resaltada de `Programado / A Disponibilidad` en Preventa y Edición de `Condición del Servicio` + `Alimentación / Viáticos` en `2. Validación & Diff` de Operaciones (`REQ-1116` — Servicio `0012` — 04-Nov-2026)

### 25.1. Visibilidad Inequívoca de `Programado / A Disponibilidad` en Preventa (`GestorOportunidades.vue`)
1. En la sección `1. Condición del Servicio *` de Preventa, las opciones **`Programado`** (`'programado'`) y **`A Disponibilidad`** (`'disponibilidad'`) aplican clases reactivas de alto contraste (`border-amber-400 bg-amber-500/20 text-amber-200 font-bold shadow-sm` y badge **`✓`**) sobre la opción seleccionada.
2. Esto garantiza que, incluso cuando la oportunidad ya fue enviada como requerimiento a Operaciones y el `<fieldset :disabled="isBloqueadoComercial">` deshabilita los inputs nativos, el usuario vea de forma inmediata y clara qué opción marcó Preventa.
3. En `cargarDatosCotizacion`, la hidratación de `comercial.value.condicion_servicio` normaliza cualquier variante (`'programado'` / `'disponibilidad'` / `'disponible'`) leyendo en cascada desde `crm.condicion_servicio`, `crm.snapshot_comercial?.condicion_servicio` y el último snapshot de `crm.cotizaciones_historicas`.

### 25.2. Edición de `Programado / A Disponibilidad` y Asignación de `Alimentación / Viáticos` en `2. Validación & Diff` de Operaciones
1. En la sub-pestaña **`2. Validación & Diff`** de Operaciones (`operacionesSubTab === 'validacion'`), inmediatamente debajo de `Pestaña B: Estructurador de Servicios`, se dispone del panel interactivo **`Condición del Servicio & Asignación de Viáticos (Validación Operaciones)`** dividido en dos bloques editables:
   - **`1. Condición del Servicio (Validación Operaciones)`:** Permite a Operaciones corregir directamente entre **`Programado`** (`'programado'`) y **`A Disponibilidad`** (`'disponibilidad'`), mostrando en un badge superior lo que marcó originalmente Preventa (`Preventa marcó: Programado / A Disponibilidad`).
   - **`2. Indicadores de Traslado, Alimentación y Alojamiento`:** Permite a Operaciones asignar o modificar el responsable (`Costeado por Cliente` vs. `Costeado por San Pablo`) de **`Traslado`**, **`Alimentación`** (con sincronización automática `onChangeAlimentacionUnificada()` hacia `desayuno_costeado`, `almuerzo_costeado` y `cena_costeado`) y **`Alojamiento`**.
2. **Detección Reactiva de Diferencias (`hasDiff`):**
   - El computed `hasDiff` compara `comercial.value.condicion_servicio` y `comercial.value.pensiones` (`traslado_costeado`, `alimentacion_costeado`, `alojamiento_costeado`) contra `snapshotComercial.value`. Si Operaciones corrige la condición del servicio o modifica la alimentación/viáticos respecto a lo enviado por Preventa, se activa el indicador de diferencia (`Diff`) para habilitar el flujo de solicitud de `V°B° Comercial` o confirmación de validación operativa.

---

## 26. Rediseño Estructural del Cotizador Comercial: Vista de Árbol Liviana por Líneas de Servicio (`REQ-1109` — 05-Nov-2026)

### 26.1. Fundamento Arquitectónico: Separación entre "Línea de Servicio" (Capa 1) y "Recurso Físico" (Capa 2)
1. **Diagnóstico del Modelo Plano Anterior:**
   - El estructurador clásico (`lines: []`) modelaba la cotización únicamente a partir del catálogo físico de inventario (`tpar_categoria`: `GRUAS TELESCOPICAS`, `CAMIONES`, `GRUA HORQUILLA`, `TRASLADOS`, `PERSONAL CERTIFICADO`, `ACCESORIOS`).
   - Este enfoque confundía el **Sustantivo (el activo físico)** con el **Verbo (la solución de negocio contratada)**, impidiendo distinguir cuándo un mismo activo (ej. un `CAMION PLUMA` o una `CAMA BAJA`) se vendía como maniobra de izaje, como servicio de transporte de carga de un cliente, o como arriendo mensual en faena, y dejando huérfanos los fletes, equipos de apoyo y personal respecto del equipo primario al que asistían.
2. **Arquitectura Canónica de 2 Capas:**
   - **Capa 1 — La Línea de Servicio (Unidad de Trabajo / Solución Comercial):** Entidad ordenadora de primer nivel que define qué solución contrata el cliente, cuál es su naturaleza operativa (`tipo_ot`) y qué ramas contextuales habilita.
   - **Capa 2 — Los Recursos y Activos (`tpar_categoria` / `tpar_subcategoria`):** El nodo raíz (Equipo o Recurso Primario) y sus ramas subordinadas (`APOYO`, `TRASLADO`, `PERSONAL`, `ACCESORIO`) que materializan la ejecución de esa Unidad de Trabajo.

### 26.2. Catálogo Oficial de las 4 Líneas de Servicio y sus Recetas Contextuales

| Código Línea (`linea_servicio`) | Nombre Comercial | Tipo OT Handoff (`tipo_ot`) | Recurso Primario Típico (Nodo Raíz) | Política de Cobro Natural | Botones de Ramas Contextuales Directas (`├──` / `└──`) |
| :--- | :--- | :---: | :--- | :--- | :--- |
| **`TRANSPORTE`** | **Servicio de Transporte / Flete** | `OT-FLETE` | Cama Baja, Camión Rampa, Camión Pluma de Autocarga o Tractocamión (traslado de activo del cliente de Origen A $\rightarrow$ Destino B). | `Traslado Ida`, `Traslado Vuelta`, `Traslado Ida y Vuelta` o `Valor Fijo` | `[ + Camioneta Escolta ]`<br>`[ + Conductor Adicional ]`<br>`[ + Rampla / Flete Extra ]` |
| **`RENTAL`** | **Arriendo de Equipos (Rental)** | `OT-RENTAL` | Grúa Horquilla, Manipulador Telescópico, Plataforma o Grúa cedida en obra por período continuo sin operador. | `Valor Fijo Diario` o `Valor Fijo Mensual` (`1 mes = 30 días`, prohibido por horas según `REQ-1209`, `SPEC-129`, `REQ-1258`) | `[ + Flete de Entrega ]` (Día 1)<br>`[ + Flete de Retiro ]` (Pendiente aviso término)<br>`[ + Operador en Faena ]` |
| **`PROFESIONAL`** | **Servicios Profesionales** | `OT-STAFF` | Rigger Acreditado, Asesor en Prevención de Riesgos (APR / Sernageomin) o Supervisor Técnico. | `Horas Diarias Minimas` (Jornada) o `Valor Fijo` (Estudio) | `[ + Viático Alojamiento ]`<br>`[ + Viático Alimentación ]`<br>`[ + Traslado de Personal ]`<br>`[ + Plan de Rigging / Memoria ]` |
| **`IZAJE`** | **Servicio de Grúa / Izaje** | `OT-MANIOBRA` | Grúa Telescópica, Grúa Hidráulica o Camión Pluma en maniobra de levante y montaje. | `Horas Diarias Minimas` (con piso garantizado por jornada, ej. $8\text{ hrs}$) | `[ + Equipo de Apoyo (Contrapesos) ]`<br>`[ + Traslado Grúa ]`<br>`[ + Personal / Rigger ]`<br>`[ + Balancín / Canastillo ]` |

### 26.3. Diseño Visual y Experiencia de Usuario: Tree Table Liviana
1. **Principio de Ligereza Visual (Cero Saturación de Cajas):**
   - Queda prohibido anidar tarjetas pesadas o múltiples contenedores con bordes gruesos y fondos saturados.
   - Cada Unidad de Trabajo se presenta como una **Tabla Tipo Árbol (Tree Table)** sobria y continua:
     - **Cabecera Compacta de la Unidad:** Muestra el correlativo (`1`, `2`...), el badge de la Línea de Servicio (`TRANSPORTE`, `RENTAL`, `PROFESIONAL`, `IZAJE`), el título editable del servicio, el código de traspaso (`OT-FLETE`, `OT-RENTAL`, `OT-STAFF`, `OT-MANIOBRA`) y el `Subtotal Servicio`.
     - **Fila Raíz (Recurso Primario):** Destacada con indicador circular y etiqueta `Primario`. Permite seleccionar Categoría/Subcategoría desde `dbCategories`, definir la modalidad (`Horas Diarias Minimas`, `Horas Mes Minimas`, `Valor Fijo`, `Traslado`), ingresar las magnitudes físicas (Días/Meses $\times$ Horas o Cantidad) y la Tarifa Unitaria.
     - **Filas Hijas (Ramas Subordinadas):** Sangradas bajo el equipo primario con conectores tipográficos de árbol (`├──` para ramas intermedias y `└──` para la última rama), etiqueta de rol (`[Apoyo]`, `[Traslado]`, `[Personal]`, `[Accesorio]`), selectores o descripción editable, modalidad/unidad, cantidad, tarifa unitaria, subtotal calculado en vivo y botón `[✕]` para podar la rama.
     - **Barra de Ramas Directas:** Ubicada inmediatamente al pie de las ramas del equipo primario, exponiendo los botones contextuales livianos (`+ Equipo de Apoyo`, `+ Traslado`, `+ Personal`, `+ Accesorio`) según la Línea de Servicio.

### 26.4. Modelo de Datos Canónico: `crm_v1.servicios` y Proyección Dual-Write hacia `crm_v1.lineas_servicio`
Para garantizar **compatibilidad 100% hacia atrás (Zero Breaking Changes)** con todos los controladores backend, reportes financieros, ITS, Torre de Control y la PWA móvil (sin requerir migraciones DDL en PostgreSQL), se establece el patrón de **Persistencia Dual Sincronizada**:

1. **Estructura Jerárquica Canónica (`json_field.crm_v1.servicios`):**
```json
[
  {
    "id_servicio": "srv_1762350001_1",
    "linea_servicio": "IZAJE",
    "tipo_ot": "OT-MANIOBRA",
    "nombre_servicio": "Maniobra de Izaje Industrial con Grúa 70 Ton",
    "origen": "Casa Matriz Temuco",
    "destino": "Planta Celulosa Ránquil",
    "primario": {
      "id_linea": "lin_1762350001_root",
      "rol_arbol": "PRIMARIO",
      "tipo": "GRUAS TELESCOPICAS",
      "subcategoria": "70 TONELADAS",
      "descripcion": "Servicio de izaje con Grúa Telescópica 70 Ton",
      "unidad": "Horas Diarias Minimas",
      "cantidad_dias": 1,
      "cantidad_horas": 8,
      "cantidad_meses": 1,
      "cantidad": 1,
      "pisoMinimo": 8,
      "valor_unitario": 150000,
      "subtotal": 1200000
    },
    "ramas": [
      {
        "id_linea": "lin_1762350001_r1",
        "id_padre": "lin_1762350001_root",
        "rol_arbol": "TRASLADO",
        "tipo": "TRASLADOS",
        "subcategoria": "MOVILIZACIÓN GRÚA",
        "descripcion": "Movilización Grúa 70T (Temuco -> Ránquil)",
        "unidad": "TRASLADO IDA/VUELTA",
        "cantidad": 2,
        "valor_unitario": 120000,
        "subtotal": 240000
      },
      {
        "id_linea": "lin_1762350001_r2",
        "id_padre": "lin_1762350001_root",
        "rol_arbol": "APOYO",
        "tipo": "CAMIONES",
        "subcategoria": "CAMION RAMPLA",
        "descripcion": "Camión Rampla para 20 Ton de Contrapesos",
        "unidad": "Traslado",
        "cantidad": 1,
        "valor_unitario": 180000,
        "subtotal": 180000
      },
      {
        "id_linea": "lin_1762350001_r3",
        "id_padre": "lin_1762350001_root",
        "rol_arbol": "PERSONAL",
        "tipo": "PERSONAL CERTIFICADO",
        "subcategoria": "RIGGER",
        "descripcion": "Rigger Certificado de Maniobra",
        "unidad": "Horas Diarias Minimas",
        "cantidad_dias": 1,
        "cantidad_horas": 8,
        "cantidad": 1,
        "pisoMinimo": 8,
        "valor_unitario": 15000,
        "subtotal": 120000
      }
    ],
    "subtotal_servicio": 1740000
  }
]
```

2. **Proyección Aplanada Sincronizada (`json_field.crm_v1.lineas_servicio`):**
   - Toda modificación en el árbol `servicios` actualiza reactivamente `lines.value` (`crm_v1.lineas_servicio`) aplanando en orden determinista cada nodo `primario` seguido de sus `ramas`.
   - Cada elemento del arreglo plano conserva el 100% de las propiedades clásicas (`tipo`, `subcategoria`, `descripcion`, `unidad`, `cantidad_dias`, `cantidad_horas`, `cantidad_meses`, `cantidad`, `pisoMinimo`, `valor_unitario`, `subtotal`, `equipo_asignado_id`, `operador_asignado_id`) e incluye los metadatos de trazabilidad:
     - `id_linea`: Identificador único de la fila.
     - `id_servicio`: Identificador de la Unidad de Trabajo a la que pertenece.
     - `id_padre`: `null` para el nodo primario; `id_linea` del primario para las ramas hijas.
     - `rol_arbol`: `'PRIMARIO'` | `'APOYO'` | `'TRASLADO'` | `'PERSONAL'` | `'ACCESORIO'`.
     - `linea_servicio`: `'TRANSPORTE'` | `'RENTAL'` | `'PROFESIONAL'` | `'IZAJE'`.
     - `tipo_ot`: `'OT-FLETE'` | `'OT-RENTAL'` | `'OT-STAFF'` | `'OT-MANIOBRA'`.
   - Asimismo, `crm_v1.lineas_servicio_activas` almacena la lista de líneas presentes (ej. `["IZAJE", "TRANSPORTE"]`), manteniendo `crm_v1.familia_servicio` poblado con el equipo principal para compatibilidad con vistas legacy.

### 26.5. Clasificador Heurístico de Hidratación para Cotizaciones Históricas (Retrocompatibilidad)
Cuando se abre un proyecto histórico (ej. `GSP-2611-00001` a `00012`) o una cotización editada desde la vista clásica que posee `crm_v1.lineas_servicio` pero aún no cuenta con `crm_v1.servicios` (o cuyos ítems carecen de `id_servicio`):
1. El hidratador (`hidratarArbolDesdeLineasPlanas(lines)`) reconstruye automáticamente el árbol sin pérdida de información:
   - **Paso 1:** Si las filas ya traen `id_servicio` e `id_padre`, las agrupa directamente respetando su jerarquía exacta.
   - **Paso 2 (Legado puro sin `id_servicio`):**
     - Identifica como nodos `PRIMARIO` todas las filas de maquinaria principal (`!isPersonalLine(l) && !isTrasladoLine(l) && l.tipo !== 'ACCESORIOS'`).
     - Clasifica la `linea_servicio` del nodo primario según su naturaleza:
       - Si `l.unidad` contiene `'Mes'` $\rightarrow$ `'RENTAL'` (`OT-RENTAL`).
       - Si `l.tipo === 'CAMIONES'` y (`l.subcategoria` incluye `'CAMA BAJA'` o `'RAMPLA'` o `l.unidad === 'Traslado'`) $\rightarrow$ `'TRANSPORTE'` (`OT-FLETE`).
       - En cualquier otro caso de maquinaria $\rightarrow$ `'IZAJE'` (`OT-MANIOBRA`).
     - Si la cotización solo contiene filas de `TRASLADOS` (sin máquina), la primera fila de traslado se promueve como raíz de `'TRANSPORTE'` (`OT-FLETE`).
     - Si la cotización solo contiene filas de `PERSONAL CERTIFICADO`, la primera fila se promueve como raíz de `'PROFESIONAL'` (`OT-STAFF`).
     - Las filas secundarias de `TRASLADOS`, `PERSONAL CERTIFICADO` y `ACCESORIOS` se cuelgan como ramas hijas del primer equipo primario compatible.

### 26.6. Estrategia de Desacople y Convivencia en DEV (`Feature Flag` / Switch Dual)
Para permitir la validación operativa en el ambiente de desarrollo (`DEV`) junto a Gerencia de Operaciones sin alterar la operación diaria de los usuarios que continúan utilizando la tabla clásica:
1. **Interruptor de Modo (`modoEstructurador`: `'clasico'` | `'arbol'`):**
   - En la barra superior de la pestaña *"Estructurador de Servicios"* (Pestaña 1: Preventa Comercial) de `GestorOportunidades.vue`, se incorpora el conmutador visual:
     `Vista: [ 📋 Clásica (Plana) ] | [ 🌳 Árbol por Servicios ]`
2. **Guardia de Visibilidad (`puedeUsarEstructuradorArbol`):**
   - El conmutador y la vista en árbol se habilitan cuando se cumple cualquiera de las siguientes condiciones:
     - El sistema corre en ambiente de desarrollo (`import.meta.env.DEV`, `window.location.pathname.includes('/lg-gsp-dev')` o `localStorage.getItem('gsp_enable_tree_cotizador') === 'true'`).
     - El usuario autenticado corresponde a Gerencia / Dirección autorizada (`jponce@arriendosanpablo.cl`, `sgajardoc@gmail.com`) o posee rol de Administrador (`esUsuarioAdministrador`).
   - Para el resto de los usuarios en Producción, la interfaz inicia por defecto en `'clasico'` sin exponer el cambio hasta el cierre de la marcha blanca.
3. **Conmutación Instantánea Sin Pérdida (Round-Trip Safe):**
   - Cambiar de `'arbol'` a `'clasico'` o viceversa en cualquier momento sincroniza en memoria `serviciosArbol.value` $\leftrightarrow$ `lines.value`.
   - Todas las validaciones de guardado (`guardarOportunidad`), emisión de PDF (`generarPDF`) y paso a Operaciones (`generarRequerimiento`) operan indistintamente desde ambas vistas gracias a la proyección sincronizada en `lines.value`.

---

## 27. Bloque Canónico Paramétrico de Datos para Transferencia Bancaria en Cotización PDF (`REQ-1208` / Actualizado `REQ-1269`)

1. **Ubicación Canónica en el Documento:**
   - En el motor de compilación HTML-to-PDF (`generarCotizacionVersion` en `proyectoModel.js`), inmediatamente después de la sección de *Exclusiones y Condiciones Especiales* y previo al bloque de cierre confidencial (`footer`), se renderiza el recuadro formal de recaudación utilizando exclusivamente los datos bancarios de la empresa emisora (`tpry_proyecto.id_empresa`).

2. **Los 5 Eslabones E2E (`REQ-1269` — Parametrización Multiempresa):**
   - **Eslabón 1 — Captura / Gobierno de Datos:** Maestro de empresas del holding (`tpar_empresas`, `flag_externo = false`): `7` (Bestmaq), `8` (Logística del Sur), `9` (San Pablo), `11` (Royal Rental).
   - **Eslabón 2 — Contrato API (`empresasController.updateEmpresa`):** `PUT /api/empresas/:id` aplica merge defensivo sobre `json_field` (`(COALESCE(json_field::jsonb, '{}'::jsonb) || COALESCE($11::jsonb, '{}'::jsonb))::json`) para preservar `puntos_contacto` y `datos_bancarios` ante actualizaciones parciales o `null`.
   - **Eslabón 3 — Persistencia Relacional PostgreSQL (`tpar_empresas.json_field` — Opción A, sin DDL y sin prefijos de esquema):**
     - Llave `json_field.datos_bancarios` con estructura:
       ```json
       {
         "email_comprobante_cc": "gerencia@arriendosanpablo.cl",
         "cuentas": [
           {
             "orden": 1,
             "tipo_cuenta": "CUENTA CORRIENTE",
             "numero_cuenta": "3640004895",
             "banco": "SCOTIABANK",
             "rut": "76.209.534-3",
             "titular": "SOCIEDAD BESTMAQ LTDA."
           }
         ]
       }
       ```
     - Valores oficiales vigentes (fuente: Alfonso Porperello, 02-Dic-2026; sin alterar `razon_social` legal de cabecera):
       - **`id_empresa = 7` (`BESTMAQ`, RUT `76.209.534-3`, titular `SOCIEDAD BESTMAQ LTDA.`):** Scotiabank `3640004895` y Santander `92182053`.
       - **`id_empresa = 8` (`LOGISTICA DEL SUR`, RUT `76.218.576-8`, titular `TRANSP, ARRIENDOS INTEGRADOS LOGÍSTICOS DEL SUR LTDA.`):** Scotiabank `3640004887` y Santander `92180883`.
       - **`id_empresa = 11` (`ROYAL RENTAL`, RUT `78.254.535-3`, titular `ARRIENDO ROYAL RENTAL LTDA.`):** Itau `230812135` (1 sola cuenta).
       - **`id_empresa = 9` (`SAN PABLO`, RUT `52.004.162-1`, titular `ARRIENDO SAN PABLO EIRL`):** Scotiabank `3640004917` y Santander `92158136`.
       - `email_comprobante_cc`: `gerencia@arriendosanpablo.cl` para las 4 empresas.
   - **Eslabón 4 — Visualización Interna / Consola:** La lectura de `GET /api/empresas` expone `json_field.datos_bancarios` de forma directa sin modificar la interfaz web.
   - **Eslabón 5 — Salida en Documento Oficial PDF (`proyectoModel.generarCotizacionVersion`):**
     - **Cero hardcode / cero `if/else` por `id_empresa`:** Lee `emisorObjDB.json_field.datos_bancarios` usando `p.id_empresa` (eliminando referencia inexistente `p.id_empresa_emisora`).
     - **Renderizado dinámico (`1` o `2` columnas por fila):**
       - **1 cuenta** (ej. Royal Rental): `colspan="2"` ocupando `100%` del ancho sin borde vertical divisor ni celda vacía.
       - **2 cuentas** (ej. San Pablo, Bestmaq, Logística del Sur): 2 columnas de `50%` con divisor vertical `#1a202c`.
       - **3+ cuentas:** filas de 2 columnas; si la última queda impar, usa `colspan="2"`.
     - **Fail-safe estricto:** Si una empresa no tiene cuentas parametrizadas (`cuentas.length === 0`), **NO** hace fallback a Arriendo San Pablo EIRL; omite el bloque de transferencia y registra advertencia en logs.
     - **Fila inferior de comprobante:** `ENVIAR COMPROBANTE A: [email_ejecutivo_comercial] con copia a [email_comprobante_cc]`.
     - Todos los campos dinámicos se escapan contra HTML (`&`, `<`, `>`, `"`, `'`).

---

## 28. Categoría RENTAL Diario y Mensual — Cobro Corrido Sin Report (`REQ-1209`)

1. **Principio de Negocio Inmutable:**
   - **"Si es sin operador es RENTAL y se cobra de corrido sin Report."**
   - Todo servicio de arriendo de maquinaria o equipamiento sin operador (`sin_operador = true`, `linea_servicio = 'RENTAL'`) se estructura comercialmente para devengar por tiempo calendario corrido, sin requerir reports diarios de faena firmados por el mandante para su liquidación en ITS o EDP.

2. **Los 5 Eslabones E2E (`REQ-1209` — Preventa & Estructurador):**
   - **Eslabón 1 — Captura en UI (`GestorOportunidades.vue`):**
     - Categoría `RENTAL` seleccionable tanto en la **Vista Clásica (Plana)** como en la **Vista Árbol por Servicios** (conmutación round-trip segura entre `serviciosArbol` y `lines`).
     - Al seleccionar categoría `RENTAL` (o marcar `sin_operador = true`), la línea fija automáticamente `linea_servicio = 'RENTAL'`, `sin_operador = true` y habilita las unidades de cobro:
       - `Valor Fijo Diario`: `Subtotal = cantidad_dias * valor_unitario` (o `cantidad * dias * valor_unitario` según dotación).
       - `Valor Fijo Mensual`: `Subtotal = cantidad_meses * valor_unitario`, bajo la regla base fija inmutable **`1 mes = 30 días`**.
   - **Eslabón 2 — Contrato API (`POST /api/proyectos`, `PUT /api/proyectos/:id`):**
     - El payload de líneas de servicio (`items` / `servicios`) transporta explícitamente `categoria: 'RENTAL'`, `linea_servicio: 'RENTAL'`, `sin_operador: true`, `unidad_cobro` (`'Valor Fijo Diario'` | `'Valor Fijo Mensual'`), `cantidad`, `valor_unitario` y `subtotal`.
   - **Eslabón 3 — Persistencia Relacional PostgreSQL (`tequ_categoria`, `tequ_subcategoria`, `tpry_proyecto`):**
     - Catálogo maestro `tequ_categoria` con categoría activa `'RENTAL'` y sus subcategorías en `tequ_subcategoria` (`'EQUIPO RENTAL SIN OPERADOR'`, `'PLATAFORMA / ALZAHOMBRE RENTAL'`, `'GENERADOR / APOYO RENTAL'`).
     - Persistencia de la estructura comercial en `tpry_proyecto` y sus líneas asociadas preservando `linea_servicio = 'RENTAL'` y `sin_operador = true` en el handoff a Operaciones.
   - **Eslabón 4 — Visualización Interna en Consola Web:**
     - En el Gestor de Oportunidades y en Torre de Control, las OTs con líneas `RENTAL` exhiben el distintivo de modalidad `RENTAL (Sin Operador / Cobro Corrido)` con sus tarifas diaria o mensual (base 30 días).
   - **Eslabón 5 — Salida en Documentos Oficiales PDF / Correo (`generarCotizacionVersion`):**
     - La cotización PDF renderiza las líneas `RENTAL` indicando claramente la modalidad sin operador, la unidad (`Valor Fijo Diario` o `Valor Fijo Mensual (Base 30 días)`), el valor unitario y el subtotal neto.
     - **Invariante de Resolución No-Nula (`INV-COT-RENTAL-01`):** En `proyectoModel.generarCotizacionVersion` y `motorValorizacionService.calcularSubtotalNodo`, la lectura de `cantidad_dias`, `cantidad_meses` y `cantidad_horas` evalúa explícitamente `!== undefined && !== null` antes de hacer fallback a `cantidad` (o rango `fecha_plan_ini`..`fecha_plan_fin` en `Valor Fijo Diario`), y `utils/lineaCobroUnico.js` jamás clasifica unidades periódicas (`DIARI`, `DIA`, `SEMAN`, `MES`, `MENSUAL`) como cobro único.


---

## 29. Jerarquía Determinista de Líneas Comerciales — Etapa 1 Estándar (`REQ-1219`)

1. **Regla de Jerarquía en el Origen (`proyectoModel.js`):**
   - Al guardar o actualizar una cotización/proyecto, la determinación de modalidad y piso mínimo de la OT (`es_valor_fijo`, `pisoMinimo`) **jamás** depende del orden posicional de las filas ni de excluir únicamente `RIGGER`/`TRASLADO`.
   - Se delega en el clasificador único `clasificadorLineasComercialesService.js` usando el vocabulario `SPEC-129` (`RAIZ`, `PERSONAL`, `ACCESORIO`, `TRASLADO`, `OTROS`, `HIJO_COMERCIAL`, `APOYO_OPERATIVO`): solo la línea principal (`RAIZ`) define `pisoMinimo` y `es_valor_fijo` del equipo principal.
   - Si Comercial ingresa primero un `Canastillo` (`ACCESORIO`) o `Cargo Fijo` (`OTROS`) en `Valor Fijo` y luego una `Grúa` por `Horas Diarias Mínimas`, la OT preserva intacta la modalidad horaria y el piso mínimo de la grúa.
2. **Interruptor de Despliegue Seguro (`MODO_CLASIFICADOR_LINEAS`):**
   - `SHADOW` (calcula en paralelo y registra `[SHADOW-DIFF]` en logs sin alterar valores) $\to$ `ACTIVE` (aplica en DEV y tras validación en PROD).

### 29.5. Invariantes de Identidad de Línea y Roundtrip de Unidades (`REQ-1229`)
- **`INV-CRM-UID-01`:** Toda línea comercial creada o hidratada posee un identificador único estable `_uid` (formato `lin-<timestamp36>-<rand>` para líneas nuevas o `lin-<id_proyecto>-<idx>` para líneas históricas sin `_uid`). Ninguna edición comercial ni operativa puede eliminar `_uid`, y `_mergeAsignacionesOperativas` en `proyectoModel.js` aplica Prioridad 0 por `_uid` antes del fallback por índice `[idx]`.
- **`INV-CRM-ROUNDTRIP-01`:** Abrir una oportunidad existente en `GestorOportunidades.vue` y volver a guardarla sin editar líneas es una operación 100% idempotente para todas las unidades canónicas: `Horas Diarias Minimas`, `Horas Mes Minimas`, `Hora Efectiva`, `Valor Fijo`, `Valor Fijo Diario`, `Valor Fijo Mensual`, `TRASLADO IDA`, `TRASLADO RETORNO` y `TRASLADO IDA/VUELTA`. Queda prohibido degradar `Valor Fijo Diario`, `Valor Fijo Mensual` u `Hora Efectiva` a `Valor Fijo` cantidad `1`, así como inventar `× 8 hrs/día` o `× 180 hrs/mes` en tarifas fijas periódicas.

---

## 30. Separación de Etapa de Cotización vs. Flujo EDP y Exclusión Estricta de Biblioteca/Desestimadas en Vista Comercial (`REQ-1234` — 10-Dic-2026)

1. **Origen de Negocio:** Minutas `2026-12-03` (§2.9) y `2026-12-09` (§2.1).
2. **Separación Estricta de Pipelines en Vista Comercial (`MatrizSeguimientoComercial.vue` / `Torre.vue`):**
   - La vista **Seguimiento Comercial** (`activeView = 'comercial'`) mantiene por defecto el flujo principal **Servicios en Ejecución & EDP** (`id_proyecto_estado >= 3 AND id_proyecto_estado < 99`, excluyendo desestimadas `6` con `motivo_desestimacion`/`razon_no_asignada`, internas `INT-` y procesos enviados a Biblioteca `archivado_biblioteca = true`).
   - Se habilita un **botón/pestaña dedicado `📝 Etapa de Cotización`** (soportado además vía `?view=comercial&etapa=cotizacion`) que despliega de forma aislada los requerimientos en **Preventa / Cotización (`id_proyecto_estado IN (1, 2)`)**, excluyendo `99` (No Ganadas), desestimadas, internas y `archivado_biblioteca = true`.
   - **5 Eslabones E2E:**
     - **Eslabón 1 (UI):** Conmutador `💼 Servicios en Ejecución & EDP` vs. `📝 Etapa de Cotización` con KPIs propios (`Oportunidad (1)`, `Cotizando (2)`, `Enviadas`, `Pendientes de Envío`, `Monto Total Cotizado Neto`), buscador, filtro de ejecutivo/fechas, botón `+ Nueva Cotización`, acceso `Abrir en CRM` (`/crm?id_proyecto=...&subtab=comercial`) y `Ver PDF Cotización`.
     - **Eslabón 2 (API):** `GET /api/operaciones/edp/perspectiva-contabilidad` expone el nodo independiente `cotizaciones[]` y `kpis_cotizaciones` con el mismo scope RBAC (`esComercialRestringido`) y filtro de empresa/fechas, sin mezclarlos jamás en `procesos[]` ni en `kpis` de EDP/Contabilidad.
     - **Eslabón 3 (BD):** Lectura sobre `tpry_proyecto` (`id_proyecto_estado IN (1, 2)`, `COALESCE(archivado_biblioteca, false) = false`) + `tpar_empresas` + `tsec_users`.
     - **Eslabón 4 (Consola Web):** Renderizado limpio en `MatrizSeguimientoComercial.vue` sin contaminar los 6 task-buckets O2C de Estados de Pago.
     - **Eslabón 5 (PDF):** Acceso directo 1-clic a `/api/operaciones/edp/proyecto/:id/cotizacion-pdf`.

---

## 31. Desacople de Comentarios Internos Comerciales y Bitácora General Heredable (`REQ-1238` — 10-Dic-2026)

1. **Origen de Negocio:** Minuta `2026-12-03` (§2.6 — Jorge Ponce).
2. **Principio de Separación en 3 Conceptos Independientes:**
   - **Concepto 1 — Observaciones de Cotización (Público / Cliente):** Texto formal visible para el mandante, impreso en el PDF oficial de cotización (`generarCotizacionVersion`) y sin contaminación de notas internas.
   - **Concepto 2 — Comentario Interno Comercial (Privado Vendedores):** Campo privado exclusivo para perfiles comerciales/dirección (`ADMIN`, `ADM_COM`, `COMERCIAL`). **Jamás** se imprime en PDF de Cotización, **jamás** se imprime en PDF de OT, **jamás** se incluye en correos al cliente ni se devuelve en endpoints a perfiles no comerciales.
   - **Concepto 3 — Bitácora General Heredable (Trazabilidad E2E del Proceso):** Registro cronológico append-only donde vendedores y equipo operativo/PMO (ej. Jonathan, Yiara) registran anotaciones con usuario (`id_user`, `usuario_nombre`), rol (`rol_usuario`), etapa de origen (`PREVENTA`, `VALIDACION_OT`, `ASIGNACION`, `EJECUCION`, `CIERRE`) y fecha/hora (`created_at`), heredable y visible a lo largo de todo el ciclo de vida del negocio (`Preventa ➔ OT ➔ Ejecución ➔ Cierre`).
3. **Checklist de los 5 Eslabones E2E:**
   - **Eslabón 1 — Captura en UI (`GestorOportunidades.vue`, `ProyectoBitacoraPanel.vue`):**
     - En Preventa: se elimina el texto que inducía a escribir notas internas en `Descripción Técnica del Servicio / Faena *` (`opportunity.descripcion` / `siteVisit.detalle_servicio`), y se separan explícitamente:
       1. `Observaciones de Cotización (Público / Cliente)` (`observaciones_cotizacion`) con distintivo verde de visibilidad cliente/PDF.
       2. `Comentario Interno Comercial (Privado Vendedores)` (`comentario_interno_comercial`) con distintivo de candado privado, editable/visible únicamente por perfiles comerciales autorizados (`ADMIN`, `ADM_COM`, `COMERCIAL`).
     - En todo el ciclo (`Preventa`, `Validación & Diff`, `Asignación OT`, `Acreditaciones`, `Preparación Salida`, `Reports`, `Liquidación`): panel/drawer transversal `<ProyectoBitacoraPanel>` accesible en cabecera para leer historial y agregar anotaciones cronológicas.
   - **Eslabón 2 — Contrato API (`proyectosController.js`, `proyectoRoutes.js`, `cotizacionExpressController.js`):**
     - `POST /api/proyectos` y `PUT /api/proyectos/:id` aceptan `observaciones_cotizacion` y `comentario_interno_comercial` de forma independiente. Solo usuarios con rol autorizado (`ADMIN`, `ADM_COM`, `COMERCIAL`) reciben o modifican `comentario_interno_comercial` en `GET /api/proyectos`, `GET /api/proyectos/:id` y `PUT /api/proyectos/:id`.
     - `GET /api/proyectos/:id/bitacora` lista cronológicamente las entradas desde `tpry_proyecto_bitacora` (unificando de solo lectura eventuales registros históricos en `json_field.bitacora`).
     - `POST /api/proyectos/:id/bitacora` inserta una entrada inmutable con `id_user`, `usuario_nombre`, `rol_usuario`, `etapa_proceso`, `tipo_registro`, `categoria` y `mensaje`.
   - **Eslabón 3 — Persistencia Relacional PostgreSQL (`tpry_proyecto`, `tpry_proyecto_bitacora`):**
     - `tpry_proyecto.observaciones_cotizacion TEXT NULL` y `tpry_proyecto.comentario_interno_comercial TEXT NULL` (sin romper `observacion_proyecto` en registros legacy).
     - Tabla `tpry_proyecto_bitacora` con claves foráneas `id_proyecto -> tpry_proyecto(id_proyecto) ON DELETE CASCADE` e `id_user -> tsec_users(id_user)`, e índice `(id_proyecto, created_at DESC)`.
   - **Eslabón 4 — Visualización Interna en Consola Web (`GestorOportunidades.vue`, `Torre.vue`):**
     - `Torre.vue` y tarjetas comerciales jamás exponen `comentario_interno_comercial`.
     - Dentro de `GestorOportunidades.vue`, Comercial y Operaciones/PMO comparten la **Bitácora General Heredable** en todas las etapas hasta el cierre.
   - **Eslabón 5 — Salida en Documentos Oficiales PDF / Correo (`proyectoModel.js`, `ModalEnviarCotizacion.vue`, `aprobacionGerenciaModel.js`):**
     - `generarCotizacionVersion` imprime `observaciones_cotizacion` en sección pública **Observaciones de Cotización** (y nunca imprime `comentario_interno_comercial`).
     - `generarOTVersion` mantiene separadas las instrucciones operativas (`ejec.observaciones`) y jamás imprime `comentario_interno_comercial`.
     - `ModalEnviarCotizacion.vue` y `aprobacionGerenciaModel.js` nunca exponen `comentario_interno_comercial` en plantillas o tokens externos.


---

## 32. Integración E2E de Matriz de Maniobras y Aparejos (Visita Técnica ➔ Comercial ➔ OT) (`REQ-1239` — 10-Dic-2026)

1. **Origen de Negocio:** Minuta `2026-12-03` (§2.7 — Jorge Ponce).
2. **Principio Arquitectónico SSOT (Single Source of Truth desde `tsrv_survey` Template 80):**
   - La **Matriz de Maniobras y Aparejos** levantada en terreno (`tsrv_survey.body_exec` con `id_template = 80`) es la fuente canónica de requerimientos técnicos de izaje y aparejos del proyecto.
   - Si existen múltiples visitas en un mismo proyecto, la selección canónica (`seleccionarVisitaTecnicaCanon`) prioriza la inspección más reciente que posea levantamiento técnico completado (`APROBADO`, `VERIFICACION`, `En Proceso`, `En Ejecución` o mayor cantidad de respuestas técnicas en segmentos 2..8), evitando que una nueva visita `PLANIFICADO` / `Creado` recién creada oculte datos ya levantados.
   - El parser unificado (`visitaManiobraService.js`) soporta de forma retrocompatible tanto el esquema actual de 8 segmentos (`7. DATOS DE IMPLEMENTOS PARA EL SERVICIO` con `textField`) como variantes históricas de 9 segmentos (`photoCheck` + `textField` en par `i, i+1`).
3. **Checklist de los 5 Eslabones E2E:**
   - **Eslabón 1 — Captura en Origen (`Inspeccion.vue`, `tsrv_survey.body_exec`, `id_template = 80`):**
     - Segmentos capturados: `Datos Específicos` (`EQUIPO A DEFINIR`, `EL SERVICIO REQUIERE DE UN RIGGER`), `Datos Técnicos de la Ruta`, `Datos Técnicos del Espacio de Trabajo` (suelo, tuberías, tendido eléctrico, bases estabilizadoras, iluminación, visibilidad, clima), `Datos Técnicos de Izaje` (tipo/peso/volumen de carga, radios min/max, altura, tomas de izaje, puntos de amarre, tipo de maniobra, tándem), `Croquis Adicional` (alto/ancho/largo), `Datos de Implementos para el Servicio` (8 familias maestras de aparejos + observaciones) y `Recomendación y Pactos`.
   - **Eslabón 2 — Contrato API (`proyectoModel.js`, `visitaManiobraService.js`):**
     - `GET /api/proyectos/:id` (`proyectoModel.getProyectoById`) adjunta el objeto estructurado `visita_maniobra_ssot` (`{ total_visitas, visita_canonica, matriz }`) extraído directamente desde `tsrv_survey` (`id_template = 80`).
     - `POST /api/proyectos/:id/generar-ot` (`proyectoModel.generarOTVersion`) resuelve la fuente de maniobra y aparejos bajo jerarquía estricta de 3 niveles (`Operaciones activo [ejecucion_v1] -> Visita Técnica activa [tsrv_survey Template 80 / visita_maniobra_ssot] -> Comercial activo [crm_v1 / snapshot_comercial]`, detallada en `§35`), y compila la sección completa de Matriz Técnica de Maniobra en el PDF oficial de la OT.
   - **Eslabón 3 — Persistencia Relacional PostgreSQL (sin prefijos de esquema):**
     - Lectura desde `tsrv_survey` (`id_template = 80`), `tsec_users`, `vw_flow_last_doc` y `tfmg_file`; persistencia de ajustes operativos manuales de aparejos en `tpry_proyecto.json_field.ejecucion_v1` (`implementos_survey`, `aparejos_asignados_json`, `aparejos`, `observaciones`) tanto en `Guardar Cambios`, `Confirmar Asignación OT` (`confirmarAsignacionOT`), como previo a `generarPDFOT`.
     - Invariante de no-bloqueo prematuro: `aparejos_bloqueados_survey` solo se marca `true` cuando `implementos_survey` contiene al menos un ítem requerido o con detalle real.
   - **Eslabón 4 — Visualización en Consola Web (`VisitaManiobraResumen.vue`, `GestorOportunidades.vue`):**
     - **Comercial (`activeTab === 'terreno'`):** Despliega `<VisitaManiobraResumen>` inmediatamente bajo las tarjetas de visita con el resumen completo de equipo sugerido, rigger, parámetros de carga/izaje, condiciones de entorno/ruta, matriz de aparejos y recomendaciones, más botón opcional de importación 1-clic hacia la ficha comercial.
     - **Operaciones — Validación & Diff (`operacionesSubTab === 'validacion'`):** Despliega `<VisitaManiobraResumen>` en modo auditoría para contrastar la cotización frente al levantamiento técnico real de terreno.
     - **Operaciones — Asignación Recursos OT (`operacionesSubTab === 'asignacion'`):** Muestra el resumen técnico de maniobra en el bloque izquierdo (`Referencia: Levantamiento Visita a Terreno` o respaldo comercial según `§35`) y habilita en el bloque derecho (`Matriz de Aparejos & Implementos de Izaje`) la acción `Sincronizar desde Visita` (heredando automáticamente desde Comercial si Operaciones no tiene ítems activos ni existe visita técnica).
   - **Eslabón 5 — Salida en Documento Oficial PDF OT (`proyectoModel.js` -> `generarOTVersion`):**
     - El PDF oficial de la Orden de Trabajo incluye la sección **Matriz Técnica de Maniobra, Carga & Condiciones de Terreno** (Carga, Peso, Dimensiones, Radios, Altura, Tipo de Maniobra/Tándem, Tomas/Puntos de Amarre, Equipo y Rigger Sugerido en Visita, Condiciones de Suelo/Entorno/Tendido Eléctrico/Ruta y Recomendaciones) junto con la sección de **Elementos de Izaje, Aparejos & Suministros** resuelta bajo jerarquía estricta **Operaciones activo ➔ Visita Técnica activa ➔ Comercial activo** (`§35`).

---

## 33. Gestión y Carga Digital de Visitas Técnicas Manuales en Control de Flota y CRM (`LG-Storage` / Cero Base64) (`REQ-1240` — 10-Dic-2026)

### 33.1. Contexto de Negocio, Alcance Operativo y Gobernanza de Entorno
1. **Origen Contractual:** Minuta de reunión `antecedentes_reuniones/reuniones/2026-12-03_revision_kpi_app_folios_crm_cierre_jorge_ponce.md` (`§2.8`, marcas `[00:36:24]`–`[00:38:45]`, requerimiento de Jorge Ponce para Control de Flota — Dominique Torres, `id_user = 90`, roles `ADMIN` / `COORD` / `GSP_PROG`).
2. **Problema Estructural Resuelto:** Parte de las visitas técnicas a terreno se ejecutan en papel impreso porque el inspector o personal operativo no dispone de la PWA móvil en faena; los formularios escaneados y fotografías quedaban dispersos en correos electrónicos sin trazabilidad en la oportunidad/OT ni en el Gestor Documental.
3. **Delimitación de Entorno (Inmutable):**
   - Ejecución autorizada **exclusivamente en DEV**: esquema PostgreSQL `sch_leangsp`, servicio backend `PM2 ID 10` (`/home/nodeadmin/proyectos/lean-services-gsp`), portal web `/var/www/html/lg-gsp-dev` (`https://servidor.leanglobal.cl/lg-gsp-dev/`).
   - Prohibido modificar `.env.production`, `sch_leangsp_prod` o descartar cambios locales previos sin commit en el workspace (`git restore` prohibido).
4. **Arquitectura de Puntos de Entrada en "Control de Flota" y CRM:**
   - Debido a que `ControlOperativoVivo.vue` (`GET /api/operaciones/control-vivo`) filtra exclusivamente OTs activas en estados `4..8` y que la Sub-tab `5. Control de Flota & Despacho` en `GestorOportunidades.vue` está bloqueada hasta `id_proyecto_estado >= 5`, mientras que las visitas técnicas nacen mayoritariamente en **Preventa (`1, 2`)** y **Validación Operacional (`3`)** dentro de `Torre.vue` (`Torre de Control de Flota`), la solución monta un único componente reutilizable (`PanelVisitaManual.vue`) accesible de forma transversal en:
     1. **`Torre.vue` (Torre de Control de Flota):** Botón rápido en barra superior para descargar en 1 clic el **Formato PDF en Blanco** + acción/modal para gestionar Visitas Manuales sobre cualquier negocio/OT del tablero (`estados 1..8`).
     2. **`ControlOperativoVivo.vue` (Control en Vivo):** Botón rápido en cabecera para descargar el **Formato PDF en Blanco** + botón/modal en tarjeta de OT activa (`estados 4..8`) para visitas de replanteo o regularización documental.
     3. **`GestorOportunidades.vue`:**
        - **Comercial (`activeTab === 'terreno'`):** Descarga de plantilla PDF (en blanco o pre-llenada con datos de la obra) + carga/visualización de respaldos manuales.
        - **Operaciones Sub-tab `2. Validación & Diff` (`operacionesSubTab === 'validacion'`):** Integrado dentro del bloque `Gestión de Visitas Técnicas a Terreno`.
        - **Operaciones Sub-tab `3. Asignación Recursos OT` (`operacionesSubTab === 'asignacion'`):** Visualización en modo solo lectura (`:readonly="true"`) dentro del bloque `Referencia: Levantamiento Visita a Terreno`.
        - **Operaciones Sub-tab `5. Control de Flota & Despacho` (`operacionesSubTab === 'preparacion_salida'`):** Tarjeta dedicada de consulta y carga de respaldos de Visita Técnica Manual.

---

### 33.2. Especificación E2E de los 5 Eslabones Obligatorios (Cero Cables Sueltos)

#### Eslabón 1 — Captura en UI (`PanelVisitaManual.vue` y Vistas Anfitrionas)
1. **Componente Canónico Nuevo (`ejecucion/frontend/src/components/CRM/PanelVisitaManual.vue`):**
   - **Props:**
     - `idProyecto: { type: [Number, String], default: null }`
     - `codiProyecto: { type: String, default: '' }`
     - `nombreProyecto: { type: String, default: '' }`
     - `clienteNombre: { type: String, default: '' }`
     - `visitasSurvey: { type: Array, default: () => [] }` *(para vincular opcionalmente `id_survey_referencia` cuando una visita programada se resolvió en papel)*
     - `usuariosInspectores: { type: Array, default: () => [] }`
     - `readonly: { type: Boolean, default: false }`
     - `compacto: { type: Boolean, default: false }`
     - `origenCarga: { type: String, default: 'CONTROL_FLOTA' }` *(`'CONTROL_FLOTA' | 'TORRE_360' | 'CONTROL_VIVO' | 'CRM_TERRENO' | 'VALIDACION_OT'`)*
   - **Emits:** `['actualizado', 'requiere-guardar-proyecto']`.
   - **Acciones de Descarga de Plantilla Imprimible:**
     - Botón siempre disponible (incluso sin `idProyecto` guardado aún): **`📄 Descargar Formato PDF en Blanco`**, que abre/descarga `GET /api/visitas/manual/plantilla-pdf?download=1`.
     - Si `idProyecto` existe: botón adicional **`📋 PDF Pre-llenado con Obra`**, que invoca `GET /api/visitas/manual/plantilla-pdf?id_proyecto=${idProyecto}&download=1`.
   - **Formulario de Carga Digital (`!readonly`):**
     - Si `!idProyecto`, al intentar cargar archivos emite/solicita primero guardar la oportunidad en Preventa para contar con `id_proyecto` relacional válido.
     - **Campos de Metadatos:**
       - `fecha_visita` (`type="date"`, obligatorio, por defecto fecha actual en `America/Santiago` `YYYY-MM-DD`).
       - `id_user_inspector` (`select` opcional desde `usuariosInspectores` / `GET /api/usuarios`) + `inspector_nombre` (`input text`, autocompletado al elegir usuario o editable manualmente para personal operativo sin usuario de app; obligatorio al menos nombre o usuario).
       - `id_survey_referencia` (`select` opcional listando visitas `tsrv_survey` del proyecto en estado distinto de `APROBADO`, para dejar trazado si este papel regulariza la Visita `#id_survey`).
       - `observaciones` (`textarea` opcional, máx. 1000 caracteres, ej. conclusiones clave de acceso/terreno).
     - **Reglas Bloqueantes de Archivos (`LG-Storage` vía `FormData`):**
       - **1 PDF Escaneado Obligatorio (`accept=".pdf,application/pdf"`):**
         - Exactamente **1 archivo PDF** por registro de visita manual (tamaño máx. `25 MB`). Si el usuario selecciona otro PDF antes de guardar, reemplaza la selección previa en el estado local.
         - Se sube mediante `multipart/form-data` a **`POST /api/v1/storage/upload`** con campos:
           - `archivo`: `<File>`
           - `tenant_code`: `'GSP'`
           - `modulo`: `'ot'` *(valor estricto del catálogo cerrado Art. 4.2 `AGENTS.md`: `['contratos', 'actas', 'cotizaciones', 'ot', 'reportes', 'certificados', 'general']`; prohibido anidar IDs como `'ot/123'`)*
           - `tipo_doc`: `'VISITA_MANUAL_PDF'`
           - `name_doc_orig`: `file.name`
           - `id_user`: `usuarioActual.id_user`
         - Del response (`res.data?.data?.id_doc || res.data?.id_doc`) se captura únicamente el entero `id_doc_pdf`.
       - **Hasta 3 Fotografías de Respaldo Opcionales (`accept="image/jpeg,image/png,image/webp"`):**
         - Contador visible `Fotos de respaldo: N / 3`.
         - Validación bloqueante en UI: si el usuario selecciona archivos que harían superar `3` fotos en total, se bloquea el exceso mostrando alerta clara (`"Máximo 3 fotografías de respaldo por visita técnica manual"`), y el botón `+ Agregar Foto` se deshabilita cuando `fotosCargadas.length >= 3`.
         - Cada imagen válida (máx. `15 MB` c/u) se sube individualmente vía `FormData` a **`POST /api/v1/storage/upload`** con `tenant_code = 'GSP'`, `modulo = 'ot'`, `tipo_doc = 'VISITA_MANUAL_FOTO'`, almacenando en estado solo `{ id_doc, nombre }`.
         - Permite quitar cualquiera de las 3 fotos del borrador antes de confirmar el guardado.
       - **Prohibición Absoluta de Base64:** Prohibido usar `FileReader.readAsDataURL()` para enviar payloads al backend. El submit hacia `POST /api/visitas/manual/:id_proyecto` envía exclusivamente enteros `id_doc`.
   - **Listado / Galería de Visitas Manuales Registradas:**
     - Muestra cada visita manual activa del proyecto con folio visual `VM-#{id_visita_manual}`, fecha, inspector, quién la digitalizó (`usuario_carga_nombre`), observación, botón directo **`📕 Ver PDF Escaneado`** (`getStorageUrl(v.id_doc_pdf)`) y miniaturas/botones **`🖼️ Foto 1..3`** (`getStorageUrl(idFoto)`) que abren en nueva pestaña o lightbox limpio, más botón `🗑️ Dar de baja` (solo si `!readonly` y rol autorizado).
2. **RBAC de Carga y Baja:**
   - **Consulta y Descarga de Plantilla PDF en Blanco:** Todos los roles autenticados del portal (`ADMIN`, `COORD`, `GSP_PROG`, `PMO`, `COMERCIAL`, `ADM_COM`, `SECRETARIA`, `GERENCIA`, `CONTABILIDAD`).
   - **Carga Digital (`POST /api/visitas/manual/:id_proyecto`):** Perfiles de Control de Flota, Operaciones, PMO y Comercial (`ADMIN`, `COORD`, `GSP_PROG`, `PMO`, `SECRETARIA`, `ADM_COM`, `COMERCIAL`).
   - **Baja Lógica (`DELETE /api/visitas/manual/:id_visita_manual`):** `ADMIN`, `COORD`, `GSP_PROG`, `PMO`, `SECRETARIA`, `ADM_COM` o el mismo `id_user_carga`.

---

#### Eslabón 2 — Contrato API Backend (`visitaTerrenoRoutes.js`, `visitaTerrenoController.js`, `proyectoModel.js`)
Todas las rutas se montan bajo el prefijo existente **`/api/visitas`** (`ejecucion/backend_remoto/src/routes/index.js:60` -> `visitaTerrenoRoutes.js`). **Atención al orden de rutas en Express:** las rutas estáticas `/manual/...` DEBEN declararse antes de cualquier ruta parametrizada dinámica para evitar colisiones.

1. **`GET /api/visitas/manual/plantilla-pdf`**
   - **Query params opcionales:**
     - `id_proyecto` (`integer`, opcional): si se provee, precarga en el encabezado y Segmento 1 los datos del proyecto (`codi_proyecto`, `nombre_proyecto` / `obra_nombre`, `razon_social` y `rut_empresa` del cliente, `id_empresa` emisora para el logo corporativo, dirección de obra y nombre/teléfono/correo del contacto en terreno). Si no se provee, genera el formulario 100% en blanco con encabezado institucional de Grúas San Pablo (`id_empresa = 9`).
     - `download` (`'1' | 'true'`, opcional): si es `'1'` o `'true'`, responde con `Content-Disposition: attachment; filename="Formulario_Visita_Tecnica_Terreno_GSP.pdf"`; en caso contrario `inline`.
   - **Respuesta:** `200 OK`, `Content-Type: application/pdf`, buffer binario compilado por `visitaManualPdfService.generarPlantillaVisitaManualPdf({ id_proyecto })`. **No inserta filas basura en `tfmg_file`** en cada descarga del formato vacío.

2. **`GET /api/visitas/manual`**
   - **Query params opcionales:** `id_proyecto` (`integer`, opcional).
   - **Propósito:** Alimentar de forma liviana y sin `N+1` a `Documentos.vue` (Etapa 1 Preventa & Comercial y Biblioteca REF) y los contadores/badges en `Torre.vue`.
   - **Respuesta (`200 OK`):**
     ```json
     {
       "success": true,
       "data": [
         {
           "id_visita_manual": 1,
           "id_proyecto": 136,
           "codi_proyecto": "GSP-2612-00136",
           "id_survey_referencia": null,
           "fecha_visita": "2026-12-10",
           "id_user_inspector": 90,
           "inspector_nombre": "Dominique Torres",
           "observaciones": "Visita realizada con formato físico firmado por jefe de obra.",
           "origen_carga": "CONTROL_FLOTA",
           "id_doc_pdf": 4821,
           "pdf_nombre": "visita_firmada.pdf",
           "pdf_url": "/api/v1/storage/view/4821",
           "id_doc_foto_1": 4822,
           "id_doc_foto_2": 4823,
           "id_doc_foto_3": null,
           "fotos": [
             { "slot": 1, "id_doc": 4822, "nombre": "acceso_obra.jpg", "mimetype": "image/jpeg", "url": "/api/v1/storage/view/4822" },
             { "slot": 2, "id_doc": 4823, "nombre": "zona_izaje.jpg", "mimetype": "image/jpeg", "url": "/api/v1/storage/view/4823" }
           ],
           "id_user_carga": 90,
           "usuario_carga_nombre": "Dominique Torres",
           "created_at": "2026-12-10T21:30:00.000Z"
         }
       ]
     }
     ```

3. **`GET /api/visitas/manual/proyecto/:id_proyecto`**
   - Retorna `{ success: true, data: [...] }` filtrando `vm.id_proyecto = $1 AND vm.activo = true` con la misma estructura enriquecida por `LEFT JOIN tfmg_file` sobre `id_doc_pdf` e `id_doc_foto_1..3`.
   - Adicionalmente:
     - `visitaTerrenoController.getVisitasProyecto` (`GET /api/visitas/proyecto/:id_proyecto`) incorpora la propiedad `visitas_manuales: [...]` junto a `visitas: [...]`.
     - `proyectoModel.getProyectoById(id_proyecto)` adjunta `prj.visitas_manuales = [...]` (con `try/catch` resiliente que retorna `[]` si falla, igual que `visita_maniobra_ssot`).

4. **`POST /api/visitas/manual/:id_proyecto`**
   - **Request Body (`application/json`):**
     ```json
     {
       "fecha_visita": "2026-12-10",
       "id_user_inspector": 90,
       "inspector_nombre": "Dominique Torres",
       "id_survey_referencia": null,
       "observaciones": "Acceso por portón norte; suelo compactado apto para estabilizadores.",
       "origen_carga": "CONTROL_FLOTA",
       "id_doc_pdf": 4821,
       "fotos_id_docs": [4822, 4823]
     }
     ```
     *(También acepta `id_doc_foto_1`, `id_doc_foto_2`, `id_doc_foto_3` explícitos; si viene `fotos_id_docs`, mapea posiciones `[0..2]` a `id_doc_foto_1..3`).*
   - **Validaciones Deterministas y Doble Candado Anti-Base64 (Art. 4.4 `AGENTS.md`):**
     1. **Rechazo Base64 (`HTTP 422 Unprocessable Entity`):** Inspeccionar recursivamente `req.body`; si cualquier string contiene `data:image/`, `data:application/pdf` o `;base64,`, rechazar de inmediato con `{ success: false, code: 'BASE64_PROHIBIDO_LG_STORAGE', error: 'Prohibido enviar archivos en Base64. Suba primero mediante POST /api/v1/storage/upload y envíe únicamente id_doc.' }`.
     2. **Límite de Archivos (`HTTP 400` / `HTTP 422`):**
        - `id_doc_pdf` es obligatorio y entero positivo (`Number.isInteger(Number(id_doc_pdf)) && Number(id_doc_pdf) > 0`). Si viene un arreglo o falta, responder `HTTP 400`.
        - `fotos_id_docs` no puede exceder **3 elementos** (`length > 3` ➔ `HTTP 422` con mensaje `"Solo se permiten hasta 3 fotografías de respaldo por visita manual"`). Todos deben ser enteros positivos distintos entre sí y distintos de `id_doc_pdf`.
     3. **Verificación de Existencia y Tipo en `tfmg_file`:**
        - Consultar `SELECT id_doc, mimetype, name_doc_orig, name_doc_interno FROM tfmg_file WHERE id_doc = ANY($1::int[])`.
        - Verificar que `id_doc_pdf` exista y corresponda a un PDF (`mimetype ILIKE '%pdf%'` o `name_doc_orig ILIKE '%.pdf'`); de lo contrario `HTTP 422`.
        - Verificar que cada `id_doc_foto_i` no nulo exista y corresponda a imagen (`mimetype ILIKE 'image/%'` o extensión `.jpg|.jpeg|.png|.webp`); de lo contrario `HTTP 422`.
     4. **Efectos Colaterales Transaccionales:**
        - Insertar fila en `tpry_visita_manual`.
        - Asegurar en `tpry_proyecto` que `json_field.crm_v1.visita_terreno = true` (sin alterar `id_proyecto_estado` ni sobrescribir otras llaves de `json_field`).
        - Si `id_survey_referencia` fue informado y pertenece al mismo `id_proyecto` en estado `PLANIFICADO` / `Creado`, actualizar su `header_exec` registrando `{ regularizada_manual: true, id_visita_manual, fecha_regularizacion }` y `estado_srv = 'VERIFICACION'` (sin inventar firmas FES falsas).
        - Insertar registro automático en `tpry_proyecto_bitacora` (`id_proyecto`, `id_user`, `usuario_nombre`, `rol_usuario`, `etapa_proceso = 'VALIDACION_OT'`, `tipo_registro = 'SISTEMA'`, `categoria = 'VISITA_MANUAL'`, `mensaje = 'Visita técnica manual digitalizada (PDF id_doc #' + id_doc_pdf + ' + ' + cantFotos + ' foto(s)) — Inspector: ' + inspector_nombre`).
   - **Respuesta:** `201 Created` con `{ success: true, data: visitaManualEnriquecida }`.

5. **`DELETE /api/visitas/manual/:id_visita_manual`**
   - Ejecuta baja lógica `UPDATE tpry_visita_manual SET activo = false, id_user_baja = $1, fecha_baja = NOW(), updated_at = NOW() WHERE id_visita_manual = $2 RETURNING *` y registra constancia en `tpry_proyecto_bitacora`. Retorna `200 OK`.

---

#### Eslabón 3 — Persistencia Relacional PostgreSQL (`tpry_visita_manual`) y Regla de Esquema
1. **Regla Constitucional de SQL en Código Backend (Art. 5.1 `AGENTS.md`):**
   - En todos los controladores, modelos y servicios Node.js (`visitaTerrenoController.js`, `proyectoModel.js`, `visitaManualPdfService.js`), **queda terminantemente prohibido** prefijar `sch_leangsp.` o `sch_leangsp_prod.`. Toda consulta debe escribirse limpia (`FROM tpry_visita_manual`, `FROM tfmg_file`, `FROM tsrv_templates`), dejando que `postgresPool.js` resuelva `search_path`.
   - Únicamente el archivo físico de migración SQL (`ejecucion/bd/20261210_spec016_visitas_manuales_dev.sql`) apunta explícitamente a `sch_leangsp` para su ejecución controlada en DEV.
2. **DDL Canónico Idempotente (`ejecucion/bd/20261210_spec016_visitas_manuales_dev.sql`):**
   ```sql
   BEGIN;

   CREATE TABLE IF NOT EXISTS sch_leangsp.tpry_visita_manual (
     id_visita_manual      SERIAL PRIMARY KEY,
     id_proyecto           INTEGER NOT NULL REFERENCES sch_leangsp.tpry_proyecto(id_proyecto) ON DELETE CASCADE,
     id_survey_referencia  INTEGER NULL REFERENCES sch_leangsp.tsrv_survey(id_survey) ON DELETE SET NULL,
     fecha_visita          DATE NOT NULL DEFAULT CURRENT_DATE,
     id_user_inspector     INTEGER NULL REFERENCES sch_leangsp.tsec_users(id_user) ON DELETE SET NULL,
     inspector_nombre      VARCHAR(180) NOT NULL,
     observaciones         TEXT NULL,
     origen_carga          VARCHAR(40) NOT NULL DEFAULT 'CONTROL_FLOTA',
     id_doc_pdf            INTEGER NOT NULL REFERENCES sch_leangsp.tfmg_file(id_doc),
     id_doc_foto_1         INTEGER NULL REFERENCES sch_leangsp.tfmg_file(id_doc),
     id_doc_foto_2         INTEGER NULL REFERENCES sch_leangsp.tfmg_file(id_doc),
     id_doc_foto_3         INTEGER NULL REFERENCES sch_leangsp.tfmg_file(id_doc),
     id_user_carga         INTEGER NULL REFERENCES sch_leangsp.tsec_users(id_user) ON DELETE SET NULL,
     usuario_carga_nombre  VARCHAR(180) NULL,
     activo                BOOLEAN NOT NULL DEFAULT true,
     id_user_baja          INTEGER NULL REFERENCES sch_leangsp.tsec_users(id_user) ON DELETE SET NULL,
     fecha_baja            TIMESTAMPTZ NULL,
     created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
     updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
     CONSTRAINT chk_visita_manual_pdf_positivo CHECK (id_doc_pdf > 0)
   );

   CREATE INDEX IF NOT EXISTS idx_tpry_visita_manual_proyecto
     ON sch_leangsp.tpry_visita_manual (id_proyecto, activo, fecha_visita DESC);

   COMMIT;
   ```
3. **Modelo Prisma (`ejecucion/bd/prisma/schema.prisma`):**
   - Declarar `model tpry_visita_manual` reflejando exactamente las columnas anteriores (`id_visita_manual Int @id @default(autoincrement())`, `id_proyecto Int`, `id_survey_referencia Int?`, `fecha_visita DateTime @default(now()) @db.Date`, `id_user_inspector Int?`, `inspector_nombre String @db.VarChar(180)`, `observaciones String?`, `origen_carga String @default("CONTROL_FLOTA") @db.VarChar(40)`, `id_doc_pdf Int`, `id_doc_foto_1 Int?`, `id_doc_foto_2 Int?`, `id_doc_foto_3 Int?`, `id_user_carga Int?`, `usuario_carga_nombre String? @db.VarChar(180)`, `activo Boolean @default(true)`, `id_user_baja Int?`, `fecha_baja DateTime? @db.Timestamptz(6)`, `created_at DateTime @default(now()) @db.Timestamptz(6)`, `updated_at DateTime @default(now()) @db.Timestamptz(6)`).

---

#### Eslabón 4 — Visualización Interna y Trazabilidad en Gestor Documental (`Documentos.vue`, `Torre.vue`, `ControlOperativoVivo.vue`, `GestorOportunidades.vue`)
1. **Resolución de URLs en Frontend (`ejecucion/frontend/src/utils/storage.js`):**
   - Utilizar `getStorageUrl(id_doc)` (`/api/v1/storage/view/${id_doc}`) para abrir tanto el PDF escaneado como cualquiera de las 3 fotografías en pestaña nueva o visor modal, manteniendo compatibilidad total con `abrirDocumentoNuevaPestana` en `Documentos.vue`.
2. **Indexación Automática en `Documentos.vue` (Dimensión 4 `Clientes & Procesos OTs` + Dimensión 5 `Biblioteca REF`):**
   - En `fetchDatosDimensiones()`, añadir en `Promise.allSettled` la llamada `apiAxios.get('/visitas/manual')` almacenando el arreglo en `visitasManualesList.value`.
   - En la construcción de `filesProy` bajo **Etapa 1 (`etapa_num: 1`, `etapa_nombre: '1. Preventa & Comercial'`)**, inmediatamente después de `visitasTerrenoList` (`Documentos.vue:1510-1526`), iterar las visitas manuales del proyecto (`visitasManualesList.value.filter(vm => Number(vm.id_proyecto) === Number(pry.id_proyecto))`):
     - **Archivo Principal (PDF Escaneado):**
       ```javascript
       filesProy.push({
         etapa_num: 1,
         etapa_nombre: '1. Preventa & Comercial',
         etapa_icon: '💼',
         id_doc: vm.id_doc_pdf,
         url: `/api/v1/storage/view/${vm.id_doc_pdf}`,
         name: vm.pdf_nombre || `${cod}-Visita-Tecnica-Manual-VM${vm.id_visita_manual}.pdf`,
         tipo: `Visita Técnica Manual Escaneada (VM-#${vm.id_visita_manual})`,
         emisor: `Inspector: ${vm.inspector_nombre || 'Terreno GSP'}`,
         fecha_emision: vm.fecha_visita ? String(vm.fecha_visita).split('T')[0] : 'S/I',
         fecha_vencimiento: 'Permanente',
         size: 'PDF Escaneado'
       })
       ```
     - **Fotografías de Respaldo (1..3):** Por cada elemento en `vm.fotos` (o `id_doc_foto_1..3` no nulo):
       ```javascript
       filesProy.push({
         etapa_num: 1,
         etapa_nombre: '1. Preventa & Comercial',
         etapa_icon: '💼',
         id_doc: foto.id_doc,
         url: `/api/v1/storage/view/${foto.id_doc}`,
         name: foto.nombre || `${cod}-Visita-Manual-VM${vm.id_visita_manual}-Foto-${foto.slot}.jpg`,
         tipo: `Fotografía ${foto.slot}/3 — Visita Técnica Manual (VM-#${vm.id_visita_manual})`,
         emisor: `Cargado por: ${vm.usuario_carga_nombre || vm.inspector_nombre || 'Control de Flota'}`,
         fecha_emision: vm.fecha_visita ? String(vm.fecha_visita).split('T')[0] : 'S/I',
         fecha_vencimiento: 'Permanente',
         size: 'Foto Respaldo'
       })
       ```
   - Dado que `dim-biblioteca` (`Documentos.vue:2050-2065`) reutiliza `mapFilesProyecto.get(Number(pry.id_proyecto))`, todo respaldo manual queda automáticamente disponible también en **Biblioteca REF** al archivar la OT.
3. **Integración en `Torre.vue` y `ControlOperativoVivo.vue`:**
   - En **`Torre.vue`**:
     - Agregar en la barra superior de acciones rápidas (junto a `+ Req. Interno`) un botón compacto **`📋 Visita Manual / PDF`** que abre un modal liviano desde donde Dominique puede: (a) descargar inmediatamente el **Formato PDF Imprimible en Blanco**, o (b) seleccionar cualquier oportunidad/OT activa del listado `proyectos` (buscador por folio/cliente/obra, cubriendo estados `1..8`) y operar `<PanelVisitaManual>` sin tener que navegar por múltiples pestañas.
   - En **`ControlOperativoVivo.vue`**:
     - Agregar en la barra superior un botón **`📄 Plantilla Visita PDF`** (descarga directa del formato en blanco) y en el pie/acciones de cada tarjeta OT activa un botón compacto **`📍 Visita Manual`** que abre un modal con `<PanelVisitaManual :id-proyecto="s.id_proyecto" :codi-proyecto="s.codigo_ot || s.id_negocio" :nombre-proyecto="s.obra" :cliente-nombre="s.cliente" origen-carga="CONTROL_VIVO" />`.

---

#### Eslabón 5 — Formato PDF Oficial Imprimible en Blanco (`visitaManualPdfService.js` — `wkhtmltopdf`)
1. **Motor e Independencia de Archivos del Frontend:**
   - El backend remoto en `/home/nodeadmin/proyectos/lean-services-gsp` **no tiene acceso en disco** a `../frontend/src/components/CRM/Template_Visita_Terreno.json`.
   - Por lo tanto, `ejecucion/backend_remoto/src/services/visitaManualPdfService.js` DEBE:
     1. Consultar `SELECT name_template_srv, codi_template_srv, version, body_seed FROM tsrv_templates WHERE id_template = 80 LIMIT 1` (sin prefijo de esquema).
     2. Mantener embebida como constante `TEMPLATE_80_CANONICAL_SEED` la definición íntegra de los **8 segmentos** de `Template_Visita_Terreno.json` como respaldo determinista si `body_seed` viniera nulo o sin `segmentos`.
   - Compilación mediante `wkhtmltopdf` (`--page-size A4 --orientation Portrait --margin-top 8mm --margin-bottom 10mm --margin-left 9mm --margin-right 9mm --enable-local-file-access`), usando `xvfb-run --server-args="-screen 0 794x1123x24" wkhtmltopdf ...` en Linux y `wkhtmltopdf ...` directo si `process.platform === 'win32'`, escribiendo HTML/PDF temporales en `os.tmpdir()` y eliminándolos en bloque `finally`.
2. **Identidad Visual Corporativa GSP (`gsp_pdf_and_email_standards`):**
   - Resolver logo en memoria (`fs.readFileSync` -> `data:image/png;base64,...`) desde `path.join(process.cwd(), 'public', logoFile)` según `id_empresa` emisora (`9`: `logo-sanpablo.png`, `7`: `logo-bestmaq.png`, `8`: `logo-logistica.png`, `11`: `logo-royal.png`), con fallback a `LOGO_GSP_BASE64` para no fallar jamás si el archivo estático no existe.
   - Cabecera formal con título **`FORMULARIO OFICIAL DE VISITA TÉCNICA A TERRENO (LEVANTAMIENTO MANUAL)`**, código documental `TMPL-80 / REV. VIGENTE`, recuadro de `Folio Negocio / OT`, `Fecha Visita (___/___/202_)`, `Hora Inicio / Término` e `Inspector Técnico`.
3. **Regla Anti-`"undefined"` para los 10 Tipos de Atributos del Template 80 (Obligatoria):**
   En `Template_Visita_Terreno.json` existen 5 atributos cuyo título **no viene en `attr.label`** (`labelLine` usa `attr.text`; `comboBox` usa `attr.values.quest`). El motor HTML debe resolver siempre el título como `const titulo = attr.label || attr.values?.quest || attr.text || ''` y renderizar cada tipo según esta matriz exacta:

   | `attr.type` | Cómo obtener etiqueta / opciones | Renderizado Imprimible en Papel A4 |
   | :--- | :--- | :--- |
   | `labelLine` | `attr.text` (ej. *"DIMENSIONES DE LA CARGA"*, *"RADIO DE TRABAJO"*, *"INDICAR SI EN EL TRAYECTO... PUENTES DE MADERA..."*) | Subtítulo separador de ancho completo con fondo gris técnico suave (`#f1f5f9`), sin caja de respuesta vacía. |
   | `comboBox` | Pregunta en `attr.values.quest`; opciones en `attr.values.options[]` (`{ value, label }`) | Fila con la pregunta a la izquierda y casillas impresas para marcar a mano cada opción: `[  ] NATURAL   [  ] ASFALTO   [  ] HORMIGON   [  ] BASE ESTABILIZADORA COMPACTADA   [  ] OTRO` (y en Segmento 5: `[  ] BUENO   [  ] REGULAR   [  ] MALO`). |
   | `photoCheck` | `attr.label`; opciones `SI` / `NO` (`attr.options`) | Fila compacta con pregunta, casillas `[  ] SÍ   [  ] NO` y línea punteada derecha `Obs: ________________________` para anotación manual en terreno. |
   | `textField` | `attr.label` (con `attr.default` o dato precargado del proyecto si existe `?id_proyecto`, salvo `REFERENCIA DE LA DIRECCION` que puede mantenerse en blanco si no hay dato) | Celda con etiqueta en negrita y línea/caja de escritura de altura cómoda (`22px`) para letra manuscrita. |
   | `number` / `decimal` | `attr.label` | Caja de escritura numérica con unidad sugerida (`km`, `ton`, `m`, `cant.`) alineada para llenado manual. |
   | `geoLocation` | `attr.label` (`GEOLOCALIZACION OBRA`) | Dos casillas impresas `Latitud: _______________` / `Longitud: _______________` (pre-llenadas si el proyecto ya tiene coordenadas en CRM). |
   | `textArea` | `attr.label` (`OBSERVACIONES GENERALES DE APAREJOS & IZAJE`, `RECOMENDACIÓN Y PACTOS`) | Recuadro amplio con 4 líneas guía horizontales tenues para escritura extensa a mano. |
   | `photoCapture` | `attr.label` (Segmentos 5, 6 y 8) | Nota impresa de recordatorio en terreno: `📷 Capturar evidencia fotográfica en celular (adjuntar hasta 3 fotos al digitalizar en Control de Flota): [  ] Tomada`. |
   | `signature` + Cierre | `FIRMA DEL CLIENTE` (Segmento 8) + Firma Inspector GSP | En Segmento 6 incluir además un **recuadro cuadriculado de `65mm` de alto** para **Croquis Manual de Posicionamiento / Obstáculos**; y al cierre del Segmento 8 un bloque doble simétrico de **Firmas Físicas en Terreno**: **(1) Inspector Técnico GSP** (Nombre, RUT, Firma) y **(2) Cliente / Receptor en Obra** (Nombre, Cargo, RUT, Fecha/Hora, Firma/Timbre). |

---

### 33.3. Lista Cerrada Vinculante de 18 Archivos y Protocolo de Ejecución (`REQ-1240` — Solo DEV)

El agente ejecutor tiene autorización estricta únicamente sobre los siguientes **18 archivos** (Art. 2.11 y 2.12 `AGENTS.md`):

1. `.agents/specs/16_crm_gestor_oportunidades_spec.md` *(Consolidado en §3.7 y §33)*
2. `.agents/specs/44_gestor_documental_dimensional_tree_spec.md` *(Alineado en §3.4 y §8)*
3. `.agents/specs/41_gestion_avanzada_visitas_terreno_spec.md` *(Alineado en §7)*
4. `ejecucion/bd/20261210_spec016_visitas_manuales_dev.sql` *(Crear y aplicar únicamente sobre `sch_leangsp` en PostgreSQL DEV)*
5. `ejecucion/bd/prisma/schema.prisma` *(Agregar `model tpry_visita_manual`)*
6. `ejecucion/backend_remoto/src/services/visitaManualPdfService.js` *(Nuevo generador `wkhtmltopdf` A4 con los 8 segmentos y regla anti-`undefined`)*
7. `ejecucion/backend_remoto/src/controllers/visitaTerrenoController.js` *(Implementar `descargarPlantillaManualPdf`, `listarVisitasManuales`, `getVisitasManualesProyecto`, `registrarVisitaManual`, `eliminarVisitaManual` e integrar `visitas_manuales` en `getVisitasProyecto`)*
8. `ejecucion/backend_remoto/src/routes/visitaTerrenoRoutes.js` *(Declarar rutas `/manual/plantilla-pdf`, `/manual`, `/manual/proyecto/:id_proyecto`, `/manual/:id_proyecto`, `DELETE /manual/:id_visita_manual` antes de rutas dinámicas)*
9. `ejecucion/backend_remoto/src/models/proyectoModel.js` *(Adjuntar `prj.visitas_manuales` en `getProyectoById` sin prefijo de esquema)*
10. `ejecucion/backend_remoto/package.json` *(Incrementar versión `2.0.36` ➔ `2.0.37`)*
11. `ejecucion/frontend/src/components/CRM/PanelVisitaManual.vue` *(Nuevo componente modular de descarga PDF + carga `LG-Storage` 1 PDF + hasta 3 fotos)*
12. `ejecucion/frontend/src/views/CRM/GestorOportunidades.vue` *(Montar `<PanelVisitaManual>` en `terreno`, `validacion`, `preparacion_salida` y lectura en `asignacion`; reflejar `visitasManualesProyecto.length > 0` en invariante `visita_terreno`)*
13. `ejecucion/frontend/src/views/Torre.vue` *(Botón en barra superior `Visita Manual / PDF` + modal selector de oportunidad/OT con `<PanelVisitaManual>`)*
14. `ejecucion/frontend/src/views/Operaciones/ControlOperativoVivo.vue` *(Botón `Plantilla Visita PDF` en cabecera + acción/modal `Visita Manual` por tarjeta OT activa)*
15. `ejecucion/frontend/src/views/Documentos.vue` *(Cargar `GET /visitas/manual` e indexar PDF escaneado + hasta 3 fotos en Etapa `1. Preventa & Comercial` y `Biblioteca REF`)*
16. `ejecucion/frontend/package.json` *(Incrementar versión `2.0.33` ➔ `2.0.34`)*
17. `Gestión/tareas.md` *(Registrar ítem `186. [REQ-1240]` completado `[x]`)*
18. `RELEASE_LOG.md` *(Registrar bloque `## [Portal Web GSP y Backend API] - Versión 2.0.34 (Frontend) / 2.0.37 (Backend) (DEV)` vinculado a `REQ-1240`)*

#### Matriz de Verificación Empírica Obligatoria en DEV Post-Despliegue
| # | Caso de Prueba DEV | Verificación Esperada |
| :-: | :--- | :--- |
| **1** | **Descarga PDF en Blanco y Pre-llenado** | `GET /lg-gsp-dev/api/visitas/manual/plantilla-pdf` y `?id_proyecto=X` responden `HTTP 200`, `Content-Type: application/pdf` (`%PDF-1.4`), con los 8 segmentos completos y **0 apariciones** de la cadena `"undefined"`. |
| **2** | **Candado Anti-Base64 y Límites (Art. 4)** | `POST /api/visitas/manual/:id` con `data:image/png;base64,...` responde `HTTP 422`; envío con 4 fotos en `fotos_id_docs` responde `HTTP 422`. |
| **3** | **Carga Real `LG-Storage` (1 PDF + 3 Fotos)** | Subida vía `POST /api/v1/storage/upload` (`modulo='ot'`, `tenant_code='GSP'`) crea archivos físicos bajo `/u05/LeanDocs/GSP/dev/ot/YYYY/MM/` y registros en `sch_leangsp.tfmg_file`; `POST /api/visitas/manual/:id` responde `HTTP 201` guardando solo enteros `id_doc_pdf` e `id_doc_foto_1..3` en `sch_leangsp.tpry_visita_manual` y traza en `tpry_proyecto_bitacora`. |
| **4** | **Trazabilidad UI & Gestor Documental** | El PDF escaneado y las 3 fotos se visualizan vía `/api/v1/storage/view/:id_doc` (`HTTP 200`) desde `Torre.vue`, `ControlOperativoVivo.vue`, `GestorOportunidades.vue` y `Documentos.vue` (Dimensión 4 Etapa 1 y Biblioteca REF). |
| **5** | **Hard Gate & Gobernanza BD DEV** | `npm run build:dev` con `exit code 0`, `PM2 ID 10` online sin errores, `sch_leangsp.tcfg_backlog` con `REQ-1240 = 'Implementado'` y `sch_leangsp.tcfg_releases` sincronizado con `v2.0.34 / v2.0.37`. |

---

## 34. Integridad de Fechas Preventa vs. Ejecución (`REQ-1241` / `H-01`) y Blindaje RBAC/JWT (`H-02`)

1. **Cadena Determinista de Fechas Comerciales y Operativas (`H-01` — Eslabones 1..4):**
   - **Eslabón 1 (Captura en `GestorOportunidades.vue` & Cotizador Express):**
     - `buildPayload()` resuelve `fecha_plan_ini` desde `siteVisit.fecha_hora_inicio || opportunity.fecha_tentativa || lines[i].fecha_plan_ini` y `fecha_plan_fin` desde `siteVisit.fecha_hora_termino || lines[i].fecha_plan_fin || fecha_plan_ini`, imponiendo siempre `fecha_plan_fin >= fecha_plan_ini` y persistiendo `crm_v1.fecha_tentativa`.
     - En `cotizacionExpressController.cotizarExpress`, **queda prohibido** rellenar `fecha_plan_ini` con `new Date()` cuando `servicio.fecha_estimada_inicio` no fue informada: si no hay fecha estimada, se persiste `fecha_plan_ini = NULL` y `fecha_plan_fin = NULL` para que el Kanban exhiba `'Por definir'`. Cuando sí se informa fecha, se persiste `fecha_plan_ini`, `fecha_plan_fin >= fecha_plan_ini` y `crm_v1.fecha_hora_inicio / fecha_hora_termino`.
   - **Eslabón 2 & 3 (Persistencia en `proyectoModel.js`):**
     - En `createProyecto` y `updateProyecto` (`estadoDB < 5`), se resuelve la cadena comercial `fecha_plan_ini || crm.fecha_hora_inicio || crm.fecha_tentativa || lineas[0].fecha_plan_ini` (y `lineas_operativas_vigentes`), fallback `fecha_plan_fin -> fecha_plan_ini`, e invariante estricta `fecha_plan_fin >= fecha_plan_ini` en JS y en SQL (`UPDATE`).
     - Cuando `id_proyecto_estado >= 5` y existan filas activas en `tpry_rel_equipo` (`COALESCE(activo, true) = true` y `estado_real NOT IN ('CANCELADO', 'REEMPLAZADO')` con `fecha_plan_ini IS NOT NULL`), prevalece el rango relacional `MIN(fecha_plan_ini)` / `MAX(COALESCE(fecha_plan_fin, fecha_plan_ini))`.
   - **Eslabón 4 (Visualización Kanban y Cardex 3D en `Torre.vue`):**
     - `getFichaOperativa(p)` resuelve `rawEjecIni` / `rawEjecFin` mediante `getFechaInicioProyecto(p)` / `getFechaFinProyecto(p)` y **jamás** disfraza `p.fecha_creacion` como fecha de ejecución (cuando no hay fecha comercial ni operativa definida, muestra `'Por definir'`, manteniendo `fechaVenta` = `p.fecha_creacion`). Expone además los alias `fechaEjecRango`, `fechaVenta`, `equipo`, `operador`, `rigger` para el modo Cardex 3D.
2. **Blindaje Criptográfico RBAC/JWT en Proyectos y Visitas Manuales (`H-02`):**
   - `authMiddleware.verificarUsuarioJwtRequest` centraliza la validación estricta mediante `decryptToken` + `jwt.verify` contra `tsec_users` y `tsec_user_roles` (prohibido `jwt.decode` sin firma, `x-user-id` o `req.body.id_user` para decisiones RBAC).
   - `proyectosController.js` (`archivarProyectoBiblioteca`, `cerrarOperacionProyecto`, `reabrirOperacionProyecto`, `esPerfilComercialAutorizado`) y `visitaTerrenoController.js` (`POST /api/visitas/manual/:id_proyecto` y `DELETE /api/visitas/manual/:id_visita_manual`) exigen JWT verificado (`HTTP 401` si falta o es inválido en endpoints de mutación/cierre), y `PanelVisitaManual.vue` adjunta explícitamente `Authorization: Bearer ...` en `POST` y `DELETE`.

---

## 35. Captura Comercial de Maniobra & Aparejos (`DEV-12`) y Cambio de Empresa Emisora / Cliente Mandante en Cotizaciones Existentes

### 35.1. Captura Directa en Comercial de Especificación de Maniobra y Matriz de Aparejos (`DEV-12`)

Cuando una oportunidad avanza sin Visita Técnica previa (o requiere pre-definir criterios de izaje desde Preventa), Comercial puede capturar directamente la especificación técnica de maniobra y los aparejos requeridos, manteniendo trazabilidad íntegra hasta la Orden de Trabajo.

1. **Eslabón 1 — Captura en UI (`GestorOportunidades.vue`, pestaña `Datos Servicio & Visita` / `activeTab === 'terreno'`):**
   - **Especificación de Maniobra (Comercial):** Controles directos para capturar:
     - `tipo_maniobra` *(ej. Izaje Simple, Crítico, Montaje, Descarga)*
     - `es_tandem` *(Sí / No / Por definir)*
     - `tomas_izaje` *(descripción/cantidad de puntos de toma)*
     - `forma_tomar_carga` *(eslingado directo, balancín/viga separadora, grilletes, etc.)*
     - `puntos_amarre` *(detalle de puntos de sujeción de la carga)*
   - **Matriz de Aparejos Requeridos (Comercial):** Tabla estructurada sobre las **8 familias canónicas de `CATALOGO_MAESTRO_APAREJOS`**, permitiendo marcar estado requerido y detalle técnico por familia, junto al campo `observaciones_aparejos_comercial`.
   - **Acción `Importar desde Visita`:** Botón dedicado que copia hacia los campos comerciales la especificación de maniobra, matriz de aparejos y observaciones levantadas en `visita_maniobra_ssot` (`tsrv_survey` Template 80) para su revisión o ajuste comercial.

2. **Eslabón 2 — Contrato API (`POST /api/proyectos`, `PUT /api/proyectos/:id`, `GET /api/proyectos/:id`, `POST /api/proyectos/:id/generar-ot`):**
   - `GestorOportunidades.vue` (`buildPayload`) serializa la especificación de maniobra, la matriz de aparejos de las 8 familias y `observaciones_aparejos_comercial` dentro de `json_field.crm_v1` y los congela en `json_field.snapshot_comercial` al emitir/aprobar cotización o realizar handoff a Operaciones.
   - `proyectoModel.generarOTVersion(id_proyecto)` evalúa la fuente efectiva de maniobra y aparejos siguiendo una **jerarquía determinista estricta de 3 niveles**:
     1. **Operaciones activo (`ejecucion_v1`):** Ítems activos y parámetros confirmados en Asignación OT.
     2. **Visita Técnica activa (`visita_maniobra_ssot` / `tsrv_survey` Template 80):** Levantamiento técnico de terreno cuando Operaciones no registra ítems activos.
     3. **Comercial activo (`crm_v1` / `snapshot_comercial`):** Especificación de maniobra y matriz de aparejos capturadas en Comercial cuando no existe levantamiento operativo ni visita técnica activa.

3. **Eslabón 3 — Persistencia Relacional PostgreSQL (`tpry_proyecto`, sin prefijos de esquema):**
   - Persistido dentro de `tpry_proyecto.json_field.crm_v1` y respaldado en `tpry_proyecto.json_field.snapshot_comercial` sin prefijo de esquema en consultas SQL (resuelto por `search_path`).
   - **Regla de Herencia hacia Sub-tab 3 (`Asignación OT`):** Si Operaciones no tiene ítems activos en `ejecucion_v1.implementos_survey` ni existe visita técnica activa con matriz de maniobra, `GestorOportunidades.vue` hereda automáticamente los valores de maniobra y aparejos desde `crm_v1` / `snapshot_comercial` como propuesta editable en `ejecucion_v1`.

4. **Eslabón 4 — Visualización Interna en Consola Web (`GestorOportunidades.vue`):**
   - **Comercial (`activeTab === 'terreno'`):** Captura, edición y reimportación desde visita en vivo.
   - **Operaciones — Sub-tab `2. Validación & Diff` (`operacionesSubTab === 'validacion'`):** Contrasta explícitamente lo declarado por Comercial (`crm_v1` / `snapshot_comercial`) frente a la Visita Técnica (`visita_maniobra_ssot`) para visibilizar diferencias antes de confirmar paso a Asignación.
   - **Operaciones — Sub-tab `3. Asignación Recursos OT` (`operacionesSubTab === 'asignacion'`):** Muestra y precarga automáticamente los aparejos/maniobra heredados de Comercial cuando no existe visita técnica ni asignación previa en `ejecucion_v1`.

5. **Eslabón 5 — Salida en Documento Oficial PDF OT (`proyectoModel.generarOTVersion`):**
   - El PDF oficial de la Orden de Trabajo renderiza los bloques de **Especificación Técnica de Maniobra** (`tipo_maniobra`, `es_tandem`, `tomas_izaje`, `forma_tomar_carga`, `puntos_amarre`) y **Elementos de Izaje, Aparejos & Suministros** (`8 familias` + observaciones) obedeciendo la jerarquía estricta **Operaciones activo ➔ Visita Técnica activa ➔ Comercial activo**.

---

### 35.2. Cambio de Empresa Emisora (`id_empresa`) y Cliente Mandante (`id_empresa_cliente`) en Cotizaciones Existentes

Permite corregir o reasignar la empresa emisora del grupo (GSP, BMQ, LDS, RYL) y/o el cliente mandante sobre cotizaciones ya guardadas en Preventa, regenerando correlativo y asegurando consistencia documental hasta el PDF de OT.

1. **Eslabón 1 — Captura en UI (`GestorOportunidades.vue`):**
   - **Selector de Empresa Emisora (`id_empresa`):** Habilitado en oportunidades existentes mientras estén en etapa de Preventa/Cotización (`id_proyecto_estado <= 2`) y no correspondan a proyectos internos (`!codi_proyecto.startsWith('INT-')`).
   - **Buscador de Cliente Mandante (`id_empresa_cliente`):** Incorpora un botón limpiar **`X`** visible cuando existe un cliente seleccionado y el campo **no** está bloqueado (`!isClientLocked`), permitiendo limpiar la selección y buscar un nuevo cliente mandante.

2. **Eslabón 2 — Contrato API (`PUT /api/proyectos/:id` -> `proyectoModel.updateProyecto`):**
   - `updateProyecto(id_proyecto, data)` extrae y persiste explícitamente `id_empresa` e `id_empresa_cliente` recibidos en `data`.
   - **Regla de Regeneración Transaccional de `codi_proyecto`:** Cuando `id_empresa` cambia respecto a `currentPry.id_empresa` en un negocio que cumple `estadoDB <= 2` y `!String(currentPry.codi_proyecto || '').startsWith('INT-')`, `updateProyecto` invoca `generarCodigoTransaccional(nuevoIdEmpresa, ...)` para asignar el nuevo folio con el prefijo correspondiente (`9 -> GSP`, `7 -> BMQ`, `8 -> LDS`, `11 -> RYL`).

3. **Eslabón 3 — Persistencia Relacional PostgreSQL (`tpry_proyecto`, `tpar_empresas`, sin prefijos de esquema):**
   - `UPDATE tpry_proyecto` actualiza `id_empresa = COALESCE($n, id_empresa)`, `id_empresa_cliente` y el `codi_proyecto` regenerado dentro de la transacción de `updateProyecto`.
   - **Auditoría en `crm_v1.historial_codigos_empresa`:** Cada cambio de empresa emisora y regeneración de código agrega un registro inmutable en `tpry_proyecto.json_field.crm_v1.historial_codigos_empresa` con `{ fecha, id_empresa_anterior, id_empresa_nueva, codi_anterior, codi_nuevo, id_user }`.

4. **Eslabón 4 — Visualización Interna en Consola Web (`GestorOportunidades.vue`, `Torre.vue`, `Documentos.vue`):**
   - La ficha CRM, las tarjetas del tablero Kanban (`Torre.vue`) y la indexación del Gestor Documental (`Documentos.vue`) reflejan inmediatamente el nuevo `codi_proyecto`, el filtro por `navStore.activeEmpresa` y el nuevo Cliente Mandante (`tpar_empresas`).

5. **Eslabón 5 — Salida en Documentos Oficiales PDF (`proyectoModel.generarOTVersion` y Cotización PDF):**
   - `proyectoModel.generarOTVersion(id_proyecto)` consulta exclusivamente **`p.id_empresa`** (prohibido leer el campo inexistente `p.id_empresa_emisora`) contra `tpar_empresas` y el mapa de emisores (`EMISORES`) para imprimir razón social, RUT, dirección comercial y logo corporativo de la empresa emisora vigente. Los datos de transferencia bancaria se imprimen exclusivamente en el PDF de Cotización (`generarCotizacionVersion`) desde `tpar_empresas.json_field.datos_bancarios` (ver **§27**).

---

## 36. Remediación SSOT de Modalidades de Cobro, Taxonomía Canónica `unidadCanon`, Candado `SPEC-129` y Preservación de Ceros (`REQ-1258` — Solo DEV)

### 36.1. Matriz Canónica de 10 Códigos `unidadCanon` (`<= 20` caracteres para `VARCHAR(20)`)

Todo el ecosistema Comercial ➔ Clasificador ➔ Motor SSOT ➔ Reports ➔ ITS ➔ EDP ➔ Contabilidad/BI opera exclusivamente sobre los siguientes **10 códigos canónicos** (`clasificadorLineasComercialesService.js` y `motorValorizacionService.js`):

| Grupo | Código `unidadCanon` | Longitud | Etiqueta UI Estructurador | Alias BD Report (`tedp_reporte_avance.unidad_cobro`) | Comportamiento de Cobro y Horas |
| :--- | :--- | :---: | :--- | :--- | :--- |
| **Horaria** | `HORA_EFECTIVA` | 13 | `Hora Efectiva` | `HORA_EFECTIVA` | `pisoMinimo = 0`, `bolsa = 0`. Factura las horas reales operadas (`horas_facturables = horas_operadas`, respetando override `0`). |
| **Horaria** | `HRS_DIA_MIN` | 11 | `Horas Dia Minimas` | `HRS_DIA` | `pisoMinimo > 0` (ej. `8.0`). Aplica piso mínimo por jornada y sobretiempo sobre el piso. |
| **Horaria** | `HRS_MES_MIN` | 11 | `Horas Mes Minimas` | `HRS_MES` | `bolsa > 0` (ej. `180`). Cierre parcial por horas reales; cierre mensual garantiza bolsa mínima. |
| **Periódica / Plana** | `VALOR_FIJO` | 10 | `Valor Fijo` | `VALOR_FIJO` | No cobra por hora (`horas_facturables = 0`, `horas_operadas` intacto). `1` cobro plano por ítem (`cantidad * valor_unitario`). |
| **Periódica / Plana** | `VALOR_FIJO_DIARIO` | 17 | `Valor Fijo Diario` | `VALOR_FIJO_DIARIO` | No cobra por hora (`horas_facturables = 0`, `horas_operadas` intacto). Cobra `N` días asistidos/respaldados (o corridos en `RENTAL`) $\times$ `tarifaDiaria`. Nunca colapsa a cantidad `1` en `lineaCobroUnico.js`. |
| **Periódica / Plana** | `VALOR_FIJO_MENSUAL` | 18 | `Valor Fijo Mensual` | `VALOR_FIJO_MENSUAL` | No cobra por hora (`horas_facturables = 0`, `horas_operadas` intacto). Cobra `N` períodos mensuales (`dias/30` en `RENTAL`, nunca `180` horas). |
| **Logística** | `TRASLADO_IDA` | 12 | `Traslado Ida` | `TRASLADO_IDA` | Traslado único de ida; cobro al $100\%$ (`cantidad * tarifa`, prohibido dividir `/ 2`). |
| **Logística** | `TRASLADO_VUELTA` | 15 | `Traslado Vuelta` | `TRASLADO_VUELTA` | Traslado único de retorno; cobro al $100\%$ (`cantidad * tarifa`, prohibido dividir `/ 2`). |
| **Logística** | `TRASLADO_IDA_VUELTA` | 19 | `Traslado Ida y Vuelta` | `TRASLADO_IDA_VUELTA` | Traslado completo ida y vuelta en línea única; cobro al $100\%$ (`cantidad * tarifa`, prohibido dividir `/ 2`). |
| **Otros** | `OTRO` | 4 | *(Fallback controlado)* | `OTRO` | Ítems auxiliares no clasificados en los 9 códigos anteriores. |

- **Regla Inmutable para Etiquetas Legacy `'Horas'` / `'Hora'` / `'Hrs'` en OTs Históricas:**
  - Si la línea/proyecto trae `pisoMinimo > 0` (o `horas_minimas > 0`) $\rightarrow$ `HRS_DIA_MIN` (conserva su piso pactado).
  - Si trae `pisoMinimo === 0` (o nulo/vacío sin piso) $\rightarrow$ `HORA_EFECTIVA` (**prohibido inventar `8.0` por defecto**).

### 36.2. Los 5 Eslabones E2E de `REQ-1258` en Preventa, Estructurador y Torre

1. **Eslabón 1 — Captura en UI (`GestorOportunidades.vue`):**
   - **Catálogo Cerrado (`unidadesMedidaDisponibles`):** Habilita exactamente `'Hora Efectiva'`, `'Horas Dia Minimas'`, `'Horas Mes Minimas'`, `'Valor Fijo'`, `'Valor Fijo Diario'`, `'Valor Fijo Mensual'`, `'Traslado Ida'`, `'Traslado Vuelta'`, `'Traslado Ida y Vuelta'`.
   - **Retiro de `'Diario'` Ambiguo:** Se retira `'Diario'` suelto del selector de creación nueva en favor de `'Valor Fijo Diario'`. Al abrir cotizaciones históricas con `'Diario'`, se auto-homologa a `'Valor Fijo Diario'` (`VALOR_FIJO_DIARIO`).
   - **Cero Forzado en Modalidades Sin Piso y Eliminación de Fallbacks `||`:** Al seleccionar `'Hora Efectiva'`, `'Valor Fijo'`, `'Valor Fijo Diario'`, `'Valor Fijo Mensual'` o `'Traslado*'`, se fija y oculta/limpia `pisoMinimo = 0`. Todo lector numérico en frontend reemplaza `|| 4` / `|| 8` por coalescencia nula (`??`) preservando `pisoMinimo === 0`.
   - **Candado Preventivo `SPEC-129`:** Bloquea el guardado y el handoff a Operaciones con alerta descriptiva si alguna línea viola la matriz `SPEC-129` (ej. `RENTAL` con unidad horaria; `Solo Traslado` con unidad horaria o mensual).

2. **Eslabón 2 — Contrato API (`clasificadorLineasComercialesService.js`, `motorValorizacionService.js`, `lineaCobroUnico.js`, `proyectosController.js`, `proyectoModel.js`):**
   - **`lineaCobroUnico.js`:** `esUnidadCobroUnico()` evalúa primero si el texto normalizado contiene `'DIARIO'`, `\bDIA(S)?\b`, `'JORNADA'`, `'TURNO'`, `'MENSUAL'` o `\bMES(ES)?\b`; si los contiene retorna `false`, impidiendo que `'Valor Fijo Diario'` o `'Valor Fijo Mensual'` caigan en cobro único de cantidad `1`. Expone además los helpers puros `esUnidadValorFijoDiario(u)`, `esUnidadValorFijoMensual(u)`, `esUnidadHoraEfectiva(u)` y `esUnidadNoHoraria(u)`.
   - **`clasificadorLineasComercialesService.js`:** Expone `normalizarUnidadCanon(rawUnidad, contextoLinea)`, `clasificarLineasProyecto(...)` (poblando `modalidadPrincipal` exacta entre `'POR_HORA'`, `'HORA_EFECTIVA'`, `'BOLSA_MENSUAL'`, `'VALOR_FIJO'`, `'VALOR_FIJO_DIARIO'`, `'VALOR_FIJO_MENSUAL'`, `'SOLO_TRASLADO'`, `'RENTAL_DIARIO'`, `'RENTAL_MENSUAL'`, `'SOLO_RIGGER'`, más las banderas `tieneLineaHoraria` y `cobraPorHoraPrincipal`) y `validarReglaMatrizSpec129({ lineaNegocio, modalidadCobro, unidadCanon })`. Erradica fallbacks destructivos (`180` / `8.0`) usando `parseNumStrict` con `??`.
   - **`motorValorizacionService.js`:** Unifica `normalizarUnidad` con `normalizarUnidadCanon` y resuelve determinísticamente `resolverReglaComercialProyecto` y `valorizarProyecto` (`VALOR_FIJO_DIARIO` por días asistidos/corridos/cotizados; `VALOR_FIJO_MENSUAL` por `dias/30` en `RENTAL` o períodos mensuales con operador; `SOLO_TRASLADO` en línea única al `100%` sin división `/ 2`).

3. **Eslabón 3 — Persistencia Relacional PostgreSQL (`tpry_proyecto`, `tedp_reporte_avance`, sin prefijos de esquema):**
   - En `proyectoModel.updateProyecto`, se elimina la traba `if (nuevoPisoMinimoParaReports > 0)` para que al cambiar una OT abierta en DEV hacia `'Hora Efectiva'`, `'Valor Fijo'`, `'Valor Fijo Diario'` o `'Valor Fijo Mensual'` (`piso = 0`), los reports **abiertos no sellados en EDP (`id_edp IS NULL`)** actualicen automáticamente su `unidad_cobro`, `horas_minimas = 0` y `horas_facturables` correspondiente.
   - Todas las consultas SQL omiten prefijos de esquema (`search_path` activo).

4. **Eslabón 4 — Visualización Interna en Consola Web (`GestorOportunidades.vue`, `Torre.vue`):**
   - En `GestorOportunidades.vue` (Sub-tab 6 y grilla comercial), los badges de modalidad exhiben explícitamente `Fijo Diario` (`VALOR_FIJO_DIARIO`), `Fijo Mensual` (`VALOR_FIJO_MENSUAL`), `Valor Fijo` (`VALOR_FIJO`) y `Hora Efectiva` (`HORA_EFECTIVA`).
   - En `Torre.vue`, el cálculo de devengado en tarjetas respeta `VALOR_FIJO_DIARIO` (`tarifa * días`), `VALOR_FIJO_MENSUAL`, `VALOR_FIJO` y `0` explícito en `horas_facturables`.

5. **Eslabón 5 — Salida en Documentos Oficiales PDF / Correo (`proyectoModel.js`):**
   - Los generadores HTML/PDF de Cotización y Ficha OT imprimen etiquetas legibles para `Hora Efectiva`, `Valor Fijo Diario`, `Valor Fijo Mensual`, `Traslado Ida`, `Traslado Vuelta` y `Traslado Ida y Vuelta`, ocultando `Piso Mínimo: 8 hrs` cuando `piso === 0` y liquidando al `100%` la línea única de traslado sin divisiones `/ 2`.
