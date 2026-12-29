# SPEC-132: Especificación Integral Ejecutable — Consolidación Piloto PWA V2 (`pwa-gsp-dev-v2`): Hardening Operativo, Menú Superior Condicional por Rol, Preventa, Checklist de Patio V2 y Reingeniería Canónica de Cotizador Express V2

- **Estado:** APROBADA PARA EJECUCIÓN INMEDIATA EN DEV (`2026-12-17`)
- **Worktree:** `C:\Users\sgaja\.gemini\antigravity\worktrees\Propuesta Gestión Operación Grúas\rediseno_app_ui`
- **URL Piloto DEV V2:** `https://servidor.leanglobal.cl/pwa-gsp-dev-v2/` (`/var/www/html/pwa-gsp-dev-v2/`)
- **Backend DEV:** `https://servidor.leanglobal.cl/lg-gsp-dev/api` (`138.255.103.18:3006`, PM2 ID `10`, PostgreSQL `sch_leangsp`)
- **Registro Maestro de Despliegue:** `.agents/specs/130_manifest_despliegue_v2.md`
- **Especificaciones Integradas:** `SPEC-043`, `SPEC-064`, `SPEC-128`, `SPEC-129`, `SPEC-130`, `SPEC-131`

---

## 1. Alcance Cerrado de los 3 Bloques

### Bloque A — Hardening Operativo Piloto (`SPEC-131` íntegro)
1. **Cero prellenado de horómetros y odómetros:** En `InicioViajeV2.vue`, `TerminoViajeV2.vue`, `CargaCombustibleV2.vue`, `ReportDiarioV2.vue`, `ActaEntregaRetiroV2.vue` y `PatioV2.vue`, todos los inputs numéricos de horómetro/odómetro inician vacíos (`''`). Las lecturas acumuladas (`odometro_acumulado`, `horometro_chasis_acumulado`, `horometro_grua_acumulado`) se muestran exclusivamente como texto pasivo de referencia debajo del campo.
2. **Corrección de contratos Outbox (`syncV2`) y `HojaLayoutV2`:**
   - Eliminar imports inexistentes (`addToOutboxV2`, `getUserIdFromStorage` desde `dbOfflineV2.js`) en `InicioViajeV2.vue`, `TerminoViajeV2.vue` y `CargaCombustibleV2.vue`, conectándolos a `useSyncV2Store()`, `buildDraftKey` y `getUserIdFromStorage` (`@/services/pwaV2Service`).
   - En `CargaCombustibleV2.vue`, permitir `monto >= 0` (surtidor interno `$0`) y `target_date` único por carga (`${todayYmd}_${Date.now()}`) para soportar múltiples cargas diarias independientes.
   - En `PlanIzajeV2.vue` y `ActaEntregaRetiroV2.vue`, alinear props/eventos con `HojaLayoutV2` (`:title`, `:subtitle`, `:ot`, `@back`, `@save-draft`, `@submit`), eliminar botones duplicados y alinear payloads con `planIzajeRoutes.js` y `actaPlataformaController.js`.
   - En `VisitaTerrenoV2.vue` (`extractGeoFromBody` -> `{ lat: null, lng: null }`) y `AstV2.vue` (`id_tipo_srv: 2`, `id_empresa_cliente` numérico).
3. **Anti-Caché Service Worker en Nginx DEV + Vigencia de OTs Piloto:**
   - Configurar `Cache-Control: no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0` en `/pwa-gsp-dev-v2/service-worker.js` y `/pwa-gsp-dev-v2/index.html` dentro de `/etc/nginx/default.d/base.conf`.
   - Extender `fecha_plan_fin` de las OTs testigo de `sch_leangsp` (`292`, `293`, `294`, `295`) hasta `2026-12-24` para cubrir las pruebas de Alfonso del viernes 18, fin de semana 19–20 y semana del 21 de diciembre.

---

### Bloque B — Menú Superior Condicional por Rol + Preventa (`Estados 1, 2, 3`) + Checklist de Patio V2 (`Template 79`)

#### B.1. Matriz RBAC y Barra/Menú Superior Condicional (`usePermisosV2.js` + `AppHeaderV2.vue` + `router/index.js`)
- **Operador / Chofer / Rigger exclusivo (`GSP_EJEC`, `id_rol = 34`, sin roles administrativos/comerciales/taller):**
  - Ve **únicamente** `Mis Servicios` (`/v2/servicios`) y `Pendientes` (`/v2/pendientes`). Cero botones extra en cabecera.
- **Perfiles con ámbitos adicionales (Barra de acceso rápido condicional / Menú de Ámbitos en `AppHeaderV2.vue`):**
  - **`Checklist de Patio` (`/v2/patio`):** Visible para `Admin` (`1`), `GSP_PROG` (`31`), `GSP_APROB` (`32`), `COORD` (`37`), `GSP_TALLER_*` (`45, 46, 47`) o palabra clave `PATIO`.
  - **`Cotizador Express` (`/v2/cotizador`):** Visible para `Admin` (`1`), `ADM_COM` (`35`), `COMERCIAL` (`36`), `GSP_APROB` (`32`) y correos autorizados (`verificarEsAdminOComercial`).
  - **`Taller Móvil` (`/taller`):** Visible para `Admin` (`1`) y `GSP_TALLER_*` (`45, 46, 47`). Cuando se abre `/taller` en modo V2, `AppHeaderV2` muestra acceso directo para volver a `Mis Servicios` (`/v2/servicios`).
  - **`BodegaScannerView` (`/bodega`):** **Estrictamente oculto y bloqueado en PWA V2** (redirige a `/v2/servicios` en `beforeEach`) por contener datos demo hardcodeados.

#### B.2. Visitas Técnicas de Preventa (`id_proyecto_estado IN (1, 2, 3)`) en `getServiciosVentanaPwaV2`
- En `ejecucion/backend_remoto/src/controllers/reportDiarioController.js` (`getServiciosVentanaPwaV2`):
  - Además de las OTs operativas (`id_proyecto_estado IN (4, 5, 6)` asignadas en `tpry_rel_persona`), consultar proyectos en **Preventa Comercial (`id_proyecto_estado IN (1, 2, 3)`)** donde exista un `tsrv_survey` activo (`id_template = 80`, `COALESCE(estado_srv, '') <> 'CANCELADO'`) asignado a `id_user` (`s.id_user = $1` o `s.id_user_creacion = $1`).
  - Retornar esas oportunidades con `es_preventa_visita: true`, `id_proyecto_estado`, `tiene_visita_terreno: true`, `id_survey_visita`, `visita_cerrada`, `fecha_desde: todayYmd`, `fecha_hasta: todayYmd` y además incluir `patio_79: tplPatio ? tplPatio.body_seed : null` dentro de `templates_seed` para disponibilidad offline inmediata del Checklist de Patio.
  - En `MisServiciosV2.vue` y `DetalleOtV2.vue`:
    - Si `ot.es_preventa_visita === true`, mostrar badge `Preventa · Visita Técnica` y en `DetalleOtV2.vue` desplegar únicamente la acción **`Visita a Terreno`** (ocultando Viajes, Combustible, Report Diario, AST y Plan de Izaje, que no aplican a una oportunidad comercial sin OT operativa).

#### B.3. Checklist Autónomo de Patio en Stitch Light (`PatioV2.vue` — `/v2/patio`)
- Implementa `SPEC-043` en estética 100% **Stitch Light V2** y **Offline-First** reutilizando `HojaLayoutV2` y `SurveyRendererV2`:
  1. **Selector Superior de Portón (sin duplicar horómetro/odómetro en la apertura):**
     - Botones táctiles de alto contraste Stitch Light: **`ENTRADA A PATIO`** (verde `#006E2D` / `#DCFCE7`) vs **`SALIDA A FAENA`** (naranja `#E8681A` / `#FEF3C7`).
     - Buscador reactivo de flota por patente, marca, modelo o categoría alimentado desde `GET /operaciones/patio/equipos` y persistido en `store_catalogos` (`v2_patio_equipos`) para funcionar 100% sin señal.
     - Campo opcional `N° OT / Referencia` y `Observación de portón`.
  2. **Cuerpo Técnico Completo (`Template 79` — 8 Segmentos en `SurveyRendererV2`):**
     - Pre-siembra automática del Segmento 0 (`TIPO DE MOVIMIENTO`, `PLACA PATENTE / EQUIPO`, `CATEGORÍA DEL EQUIPO`, `SUBCATEGORÍA / MODELO`, `NOMBRE OPERADOR / INSPECTOR`, `NÚMERO DE OT / PROYECTO (OPCIONAL)`) al elegir movimiento/equipo.
     - Segmento 7 (`Horómetro`, `Odómetro`, `Observaciones`, `Firma Digital Operador / Inspector`) inicia con horómetro y odómetro **vacíos** (`''`), mostrando última lectura del equipo solo como referencia informativa, y captura firma táctil manuscrita (`SignaturePadV2` integrado en `SurveyRendererV2`), **cero PIN FES**.
  3. **Persistencia Offline-First (`store_drafts` + `store_outbox`):**
     - Guardado explícito de borrador en `store_drafts` (`buildDraftKey(0, 'patio_79', patente || 'borrador')`).
     - Al enviar: sube fotos de evidencia (`check.units`) por `incrementalOutboxEngine` y ejecuta `steps`:
       1. `POST /survey/` (`id_template: 79`, `id_tipo_srv: 2`, `id_proyecto: idProyectoResuelto || 94`, `id_empresa_cliente: idEmpresaEquipo || 9`, `estado_srv: 'VERIFICACION'`, `header_exec`, `body_exec`).
       2. `POST /exportar/generar` (`idInspeccion: '$prev.idSurvey'`, `modulo: 'inspecciones'`) para generar el PDF oficial del Checklist de Patio.

---

### Bloque C — Reingeniería Canónica y Stitch Light de Cotizador Express V2 (`CotizadorExpressV2.vue` + `cotizacionExpressController.js`)

#### C.1. Corrección Estructural Backend (`ejecucion/backend_remoto/src/controllers/cotizacionExpressController.js`)
1. **`GET /api/proyectos/express/catalogo` conectado a PostgreSQL real:**
   - Consulta `tpar_empresas` para las **4 empresas emisoras del holding** (`9: Grúas San Pablo`, `7: Bestmaq`, `8: Logística del Sur`, `11: Royal Rental`).
   - Consulta `tequ_categoria`, `tequ_subcategoria` y conteo de equipos activos en `tequ_equipo` agrupados en las **4 Líneas de Negocio Canónicas (`SPEC-129` / `SPEC-130`)**:
     - `IZAJE` (`OT-MANIOBRA`): Grúas Telescópicas (`40T`..`400T`), Camiones Pluma, Grúas Horquilla, Manipuladores Telescópicos.
     - `RENTAL` (`OT-RENTAL`): Plataformas Articuladas, Telescópicas y Tijeras (Diésel / Eléctricas) sin operador.
     - `TRANSPORTE` (`OT-FLETE`): Tractocamión / Cama Baja / Camión Plataforma / Camioneta Apoyo.
     - `PROFESIONAL` (`OT-STAFF`): Rigger Certificado, Prevencionista APR, Supervisor / Plan de Izaje.
   - Expone las **Unidades de Cobro Canónicas** del motor único (`motorValorizacionService.js`):
     1. `'Horas Diarias Minimas'` (`Días × Piso Hrs/Día × Tarifa $/Hora`)
     2. `'Valor Fijo Diario'` (`Días × Tarifa $/Día`, `piso_minimo_horas = 0`)
     3. `'Valor Fijo'` (`Cobro Único 1 × Valor Suma Alzada`, `cantidad = 1`, `piso_minimo_horas = 0` — `SPEC-128`)
     4. `'Valor Fijo Mensual'` (`Meses × Tarifa $/Mes`, `piso_minimo_horas = 0`)
     5. `'Horas Mes Minimas'` (`Meses × Bolsa 180 Hrs/Mes × Tarifa $/Hora`)
   - Mantiene retrocompatibilidad en la respuesta (`familias` legacy + `empresas_holding`, `lineas_negocio`, `unidades_canonicas`) para no romper `CotizadorExpress.vue` de V1.
2. **`POST /api/proyectos/express/cotizar` 100% alineado con `motorValorizacionService.js` + `tpry_linea_servicio` + `tsec_users`:**
   - **Resolución real del Ejecutivo Comercial en `tsec_users`:** Reemplaza el query roto a `tpar_usuarios` por consulta real a `tsec_users` (`name_frst`, `apellido_pat`, `email`, `movil`, `json_data`), aceptando `id_user` desde `req.user?.id_user` o `req.body?.id_user`, poblando `id_vendedor`, `vendedor_nombre`, `vendedor_email` y `vendedor_telefono` en `crm_v1` y `id_usuario_creacion` en `tpry_proyecto`.
   - **Cálculo Único Canónico (Cero Distorsión 9×):**
     - Importa `normalizarUnidad` y `calcularSubtotalNodo` desde `../services/motorValorizacionService` (con fallback a `../utils/lineaCobroUnico` si no existiera en local) para calcular el subtotal exacto de cada línea según su `unidad` real:
       - Si `unidad === 'Horas Diarias Minimas'`: `valor_unitario` es **Tarifa $/Hora**, `cantidad_dias = dias`, `cantidad_horas = horasMin`, `pisoMinimo = horasMin`, `subtotal = dias * horasMin * tarifaHora`.
       - Si `unidad === 'Valor Fijo Diario'`: `valor_unitario` es **Tarifa $/Día**, `cantidad = dias`, `cantidad_dias = dias`, `cantidad_horas = null`, `pisoMinimo = 0`, `subtotal = dias * tarifaDia`.
       - Si `unidad === 'Valor Fijo'`: `cantidad = 1`, `cantidad_dias = null`, `cantidad_horas = null`, `pisoMinimo = 0`, `subtotal = valorFijo` (`SPEC-128`).
       - Si `unidad === 'Valor Fijo Mensual'`: `cantidad = meses`, `cantidad_meses = meses`, `pisoMinimo = 0`, `subtotal = meses * tarifaMes`.
       - Si `unidad === 'Horas Mes Minimas'`: `cantidad = meses`, `cantidad_meses = meses`, `cantidad_horas = bolsaHoras` (`180`), `pisoMinimo = bolsaHoras`, `subtotal = meses * bolsaHoras * tarifaHora`.
     - Si `incluye_traslado === true`: agrega línea hija con `tipo: 'TRASLADOS'`, `rol_nodo: 'TRASLADO'`, `unidad` normalizada entre `'Traslado Ida/Vuelta'`, `'Traslado Ida'` o `'Traslado Vuelta'`, **`cantidad: 1` inmutable (`SPEC-128`)** y `subtotal = valor_traslado`.
   - **Persistencia Dual Relacional + JSON Simétrico (`SPEC-130` & `Etapa 2A`):**
     - Genera `_uid` canónico estable (`lin-${Date.now()}-1`, `lin-${Date.now()}-2`) y `rol_nodo` (`'RAIZ'`, `'TRASLADO'`).
     - Inserta `tpry_proyecto` con `id_empresa = id_empresa_emisora` (`9, 7, 8, 11`), `fecha_plan_ini`, `fecha_plan_fin` (`fecha_plan_fin >= fecha_plan_ini`), `observaciones_cotizacion`, `formato_viaticos: 'V2_3_INDICADORES'` (`REQ-1111`, con valores explícitos enviados por el comercial para `traslado`, `alimentacion`, `alojamiento`).
     - Inserta también las filas normalizadas en **`tpry_linea_servicio`** (dentro de `SAVEPOINT sp_linea_rel` para resiliencia total entre esquemas) vinculando `id_proyecto`, `id_linea_servicio_padre`, `linea_negocio`, `tipo_ot`, `rol_nodo`, `id_categoria`, `id_subcategoria`, `subcategoria`, `descripcion`, `unidad`, `cantidad`, `cantidad_dias`, `cantidad_horas`, `cantidad_meses`, `piso_minimo_horas`, `valor_unitario`, `subtotal` y `metadata_json: { uid_linea_comercial: _uid }`.
   - **Compilación PDF Oficial y Vigencia Consistente:**
     - Ejecuta `proyecto.generarCotizacionVersion(id_proyecto, totalNeto)` y marca la versión `V1` con `estado_vigencia: 'ENVIADA'` y `eventos_envio` inicial para que al abrirla en `GestorOportunidades.vue` cuadre 1:1 con `id_proyecto_estado = 2`.
   - **Mensaje WhatsApp Multi-Empresa + Candado Sandbox DEV:**
     - Usa la razón social / nombre comercial real de la empresa emisora seleccionada (`Grúas San Pablo`, `Bestmaq`, `Logística del Sur` o `Royal Rental`), detalla exactamente la unidad contratada (sin inventar `"9 hrs/día"` en un Valor Fijo o Mensual) y mantiene el candado Sandbox DEV (`DEV_REDIRECT_PHONE` en `DEV`, teléfono real del cliente en `PROD`).

#### C.2. Nueva Vista `CotizadorExpressV2.vue` (`/v2/cotizador`) en Stitch Light
- Construida 100% en **Stitch Light V2** (`#F4F6FA`, tarjetas blancas `#FFFFFF`, azul `#161E70`, acento `#E8681A`, cero modo oscuro), en 3 pasos ágiles de 60 segundos:
  1. **Paso 1 — Empresa Emisora, Mandante y Faena:**
     - Selector de las **4 Empresas del Holding** (`Grúas San Pablo`, `Bestmaq`, `Logística del Sur`, `Royal Rental`).
     - Buscador predictivo de clientes sobre `/empresas` (con caché offline de lectura) + modo `+ Prospecto Rápido` (Razón Social, RUT opcional, Contacto, WhatsApp, Email opcional, Obra/Faena y Comuna, con `autocomplete="off"`).
  2. **Paso 2 — Línea de Negocio, Equipo/Subcategoría y Modalidad Canónica de Cobro:**
     - Selector de Línea (`Izaje`, `Plataformas / Rental`, `Transporte`, `Profesional`) y Subcategoría real de BD (`GRUA 40 TON`..`400 TON`, `CAMION PLUMA`, `GRUA HORQUILLA`, `PLATAFORMA ARTICULADA / TIJERA`, `TRACTOCAMION`, `RIGGER`, etc.).
     - Selector explícito de **Modalidad de Cobro Canónica**:
       - `Horas Diarias Minimas` -> pide `Días`, `Piso Hrs/Día (8h / 9h / 10h)` y `Tarifa $/Hora` -> muestra en vivo `Días × Hrs × $/Hora`.
       - `Valor Fijo Diario` -> pide `Días` y `Tarifa $/Día` -> muestra en vivo `Días × $/Día`.
       - `Valor Fijo` (Suma Alzada) -> bloquea cantidad en `1 Servicio (Cobro Único)` y pide `Valor Fijo Neto ($)`.
       - `Valor Fijo Mensual` -> pide `Meses` y `Tarifa $/Mes`.
       - `Horas Mes Minimas` -> pide `Meses`, `Bolsa Hrs/Mes (180)` y `Tarifa $/Hora`.
     - Switch de **Traslado / Movilización** (`Traslado Ida/Vuelta`, `Traslado Ida`, `Traslado Vuelta`) con `Cant = 1` fijo y monto editable.
     - Fecha estimada de inicio, condición (`Programado` / `A Disponibilidad`), combustible y matriz compacta de 3 viáticos (`V2_3_INDICADORES`: `Traslado`, `Alimentación`, `Alojamiento` -> `Cliente` / `Empresa`).
  3. **Paso 3 — Cuadratura Financiera Exacta, Emisión PDF Oficial y Despacho WhatsApp:**
     - Resumen matemático idéntico al motor backend (`Subtotal Servicio + Subtotal Traslado = Total Neto + IVA 19% = Total Bruto`), observaciones para el cliente (impresas en PDF) y pantalla de éxito con apertura directa del PDF oficial y botón de despacho por WhatsApp.

---

## 2. Matriz de Archivos Tocados (Control Estricto para Producción)

### Backend (`ejecucion/backend_remoto/src/`)
1. `controllers/reportDiarioController.js` (Modificado: Preventa estados `1..3` con `Template 80` + `patio_79` en `templates_seed` dentro de `getServiciosVentanaPwaV2`).
2. `controllers/cotizacionExpressController.js` (Modificado: catálogo BD multi-empresa + motor único canónico `motorValorizacionService` + inserción relacional `tpry_linea_servicio` + resolución `tsec_users`).

### Frontend PWA (`ejecucion/pwa/src/`)
- **Ya en uso modificados (con aislamiento `isPwaV2`):**
  1. `router/index.js` (agrega rutas `/v2/patio` y `/v2/cotizador`, bloquea `/bodega` en modo V2 y redirige `/cotizador-express` a `/v2/cotizador` en modo V2).
- **Componentes V2 existentes actualizados:**
  2. `components/v2/AppHeaderV2.vue` (integra barra/menú superior condicional por rol para `Checklist Patio`, `Cotizador` y `Taller`, invisible para operador puro).
  3. `services/pwaV2Service.js` (propaga `es_preventa_visita`, `id_proyecto_estado` y cachea `patio_79` + equipos patio).
  4. `views/v2/MisServiciosV2.vue` (badge `Preventa · Visita Técnica`).
  5. `views/v2/DetalleOtV2.vue` (modo focalizado solo `Visita a Terreno` cuando `es_preventa_visita === true`).
  6. `views/v2/InicioViajeV2.vue` (Bloque A: cero prellenado + `syncV2`).
  7. `views/v2/TerminoViajeV2.vue` (Bloque A: cero prellenado + `syncV2`).
  8. `views/v2/CargaCombustibleV2.vue` (Bloque A: cero prellenado + `syncV2` + N cargas).
  9. `views/v2/PlanIzajeV2.vue` (Bloque A: `HojaLayoutV2` + contrato `planIzajeRoutes`).
  10. `views/v2/ActaEntregaRetiroV2.vue` (Bloque A: `HojaLayoutV2` + cero prellenado + contrato `actaPlataformaController`).
  11. `views/v2/VisitaTerrenoV2.vue` (Bloque A: GPS `null`-safe + retorno inteligente en preventa).
  12. `views/v2/AstV2.vue` (Bloque A: `id_tipo_srv` / `id_empresa_cliente` numéricos).
- **Componentes V2 nuevos:**
  13. `composables/usePermisosV2.js` (resolución limpia RBAC por usuario para `Operador Puro` vs `Patio`, `Comercial`, `Taller`, `Admin`).
  14. `views/v2/PatioV2.vue` (Checklist de Patio `Template 79` en Stitch Light + Offline-First).
  15. `views/v2/CotizadorExpressV2.vue` (Cotizador Express Multi-Empresa Canónico en Stitch Light).

---

## 3. Criterios de Certificación Empírica E2E (Hard Gate antes de cerrar)
1. `npm run build:dev:v2` compila con **0 errores** y **0 warnings de exports faltantes**.
2. `https://servidor.leanglobal.cl/pwa-gsp-dev/` (`HTTP 200` intacto) y `https://servidor.leanglobal.cl/pwa-gsp-dev-v2/` (`HTTP 200` + `Cache-Control: no-store` en `service-worker.js` e `index.html`).
3. Prueba E2E automatizada contra `https://servidor.leanglobal.cl/lg-gsp-dev/api` y verificación caja blanca en `sch_leangsp`:
   - `Cotizador Express`:
     - Caso 1 (`Horas Diarias Minimas`, GSP `id=9`, 2 días × 9 hrs × `$120.000/hr` + Traslado `$450.000`) -> `Total Neto = $2.610.000` tanto en API, como en fila de `tpry_linea_servicio`, como en el HTML/PDF generado por `generarCotizacionVersion` (¡cero inflación 9×!).
     - Caso 2 (`Valor Fijo Diario`, Royal Rental `id=11`, Plataforma 5 días × `$85.000/día` + Traslado Ida `$120.000`) -> `Total Neto = $545.000` exacto en API, `tpry_linea_servicio` y PDF con membrete `ROYAL RENTAL`.
     - Caso 3 (`Valor Fijo` Suma Alzada, `cantidad` forzada a `1`, `$1.000.000`) -> `Total Neto = $1.000.000` inmutable (`SPEC-128`).
   - `Preventa Visita a Terreno`: oportunidad en `id_proyecto_estado = 1` con `tsrv_survey` `id_template = 80` aparece en `/reports/pwa-v2/servicios-ventana` con `es_preventa_visita: true`.
   - `Checklist de Patio` (`Template 79`): semilla `patio_79` entregada, `/operaciones/patio/equipos` `200 OK` y `POST /survey/` con `id_template = 79` `200 OK`.
   - `Viajes / Combustible / Report Diario / Plan de Izaje`: todos `200 OK` sin PIN FES y cero prellenados en código fuente.
4. Verificación visual en navegador móvil (`390×844`) de Menú por Rol, `PatioV2` y `CotizadorExpressV2`.
5. Actualización completa de `.agents/specs/130_manifest_despliegue_v2.md`.
