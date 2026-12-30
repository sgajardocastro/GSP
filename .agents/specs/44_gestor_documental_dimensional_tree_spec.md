# 📐 Especificación Spec-Driven: Gestor Documental Dimensional Multi-Eje (GSP)

> **Identificador:** SPEC-44  
> **Módulo:** Core / Consola Web Frontend (`ejecucion/frontend/src/views/Documentos.vue`)  
> **Aplica a:** Ecosistema Grúas San Pablo (Consola Web B2B & PWA)  
> **Estado:** 🟢 Implementado y Verificado (100% Datos y Documentos Reales en BD)  
> **Fecha de Actualización:** 2026-09-07  

---

## 📌 1. Visión y Propósito

El **Gestor Documental Dimensional Multi-Eje** de Grúas San Pablo (`/documentos`) unifica todo el patrimonio documental de la compañía en una sola vista jerárquica de árbol sin fragmentación.

El principio fundacional del diseño es:
1. **Un documento físico (`tfmg_file`) vive una sola vez** en el servidor de almacenamiento, pero el usuario puede acceder a él desde la dimensión de negocio en la que esté operando.
2. **Cero Mocks y Cero Documentos Inventados:** Todos los archivos mostrados provienen de registros reales con sus llaves foráneas (`id_doc`) apuntando al endpoint oficial de entrega de archivos binarios `https://servidor.leanglobal.cl/lg-gsp/api/archivo/ver/:id_doc`.
3. **Árbol Unificado en 1 Sola Columna:** Sin divisiones artificiales de 2 columnas ni grillas laterales desproporcionadas. La jerarquía completa se despliega verticalmente ocupando el 100% del ancho útil.

---

## 🏛️ 2. Arquitectura de Navegación y Jerarquía Visual

La interfaz se estructura en un árbol colapsable de 3 a 4 niveles con semáforos compactos inmediatos:

```
┌────────────────────────────────────────────────────────────────────────────────────────────────────────┐
│  GESTOR DOCUMENTAL DIMENSIONAL — GRÚAS SAN PABLO                                                       │
│  [ 🏛️ TODAS ]  [ 🏛️ EMPRESA ]  [ 🚜 FLOTA Y EQUIPOS ]  [ 👷 PERSONAS ]  [ 🏢 CLIENTES Y PROCESOS ]     │
│  [ 🔍 Filtrar por equipo, persona, OT o documento... ]  [ 🟢 Vigentes | 🟡 Por Vencer | 🔴 Vencidos ▾ ]  │
├────────────────────────────────────────────────────────────────────────────────────────────────────────┤
│ ▾ 🚜 2. Dimensión Flota y Equipos                                      🟢 280  🟡 6  🔴 3  [110 Equipos]│
│   ▾ 🚛 GRÚAS TELESCÓPICAS                                               🟢 145  🟡 2  🔴 1  [24 unidades]│
│     ▾ 🚚 BGDF.90-4 • LIEBHERR LTM-1220                                  🟢 6   🟡 1  🔴 0   [7 docs]     │
│       ├── 📕 Permiso de Circulación 2026.pdf       (Municipal)   🟢 Vigente (2027-03-31)    [ Abrir ↗ ]│
│       ├── 📕 Seguro Obligatorio SOAP 2026.pdf      (BCI)         🟢 Vigente (2027-03-31)    [ Abrir ↗ ]│
│       ├── 📕 Revisión Técnica y Gases PRT.pdf      (Movicenter)  🟡 Por Vencer (14d)        [ Abrir ↗ ]│
│       └── 📕 Certificado Inspección de Gancho.pdf  (Cesmec)      🟢 Permanente              [ Abrir ↗ ]│
│                                                                                                        │
│ ▾ 🏢 4. Dimensión Clientes & Procesos Comerciales OTs                  🟢 47   🟡 0  🔴 0   [26 OTs]    │
│   ▾ 🏭 CARTULINAS CMPC S.A.                                             🟢 9   🟡 0  🔴 0   [1 servicio] │
│     ▾ 📋 GSP-2608-2856-042: Montaje Cartulinas CMPC                     🟢 9   🟡 0  🔴 0   [9 docs]     │
│       ├── 📕 GSP-2608-2856-042V3-147.pdf (Cotización Comercial v3)       🟢 Permanente      [ Abrir ↗ ]│
│       ├── 📕 GSP-2608-2856-042V2-146.pdf (Cotización Comercial v2)       🟢 Permanente      [ Abrir ↗ ]│
│       ├── 📕 OT-GSP-2608-2856-042V2-7.pdf (Orden de Trabajo Formal v2)  🟢 Permanente      [ Abrir ↗ ]│
│       ├── 📕 Informe Visita Técnica #261 (Template 80).pdf               🟢 Permanente      [ Abrir ↗ ]│
│       └── 📋 Report Diario Izaje - Día 1 (VPSR.26-1).pdf (Jornada PWA)   🟢 Firmado         [ Abrir ↗ ]│
└────────────────────────────────────────────────────────────────────────────────────────────────────────┘
```

---

## 🌳 3. Especificación de las 4 Dimensiones Canónicas

### 3.1 Dimensión 1: Empresa & Holding (`dim-empresa`)
* **Fuente de Datos:** Sociedades del grupo San Pablo registradas en la plataforma (`id_empresa`: 9: Grúas San Pablo SpA, 7: Bestmaq Arriendos, 8: Logística del Sur, 11: Royal Rental).
* **Nivel 1:** Razón Social y RUT de la sociedad.
* **Archivos:** Expediente legal y tributario (E-RUT, Constitución, F-29, Accidentabilidad Mutual).

### 3.2 Dimensión 2: Flota y Equipos (`dim-equipos`)
* **Fuente de Datos:** Endpoint `GET /tequ-equipos` (110 equipos reales) y carga concurrente masiva con `GET /tequ-equipos/:id/certificados`.
* **Nivel 1 (Categoría):** Agrupación por categoría técnica (`nombre_categoria` o `tipo_equipo`): Grúas Telescópicas, Camiones Pluma, Plataformas, Tractocamiones, Cama Bajas, Alza Hombres, etc.
* **Nivel 2 (Equipo por Patente):** Nodo individual `{patente} • {marca} {modelo}`.
* **Hojas (Archivos Reales):** 289 certificados reales vinculados en `sch_leangsp.tequ_certificados_equipo` y `tfmg_file` (Permiso de Circulación, SOAP, Revisión Técnica PRT, Certificación de Izaje y Carga, Inspección de Gancho/Pasteca, Cables de Acero).

### 3.3 Dimensión 3: Personas y Tripulación (`dim-personas`)
* **Fuente de Datos:** Endpoint `GET /servicio/leanglobal/obtenerUsuarios` (colaboradores registrados) y carga concurrente con `GET /acreditacion/personal/:id`.
* **Nivel 1 (Cargo / Especialidad):** Agrupación por rol operativo (Operadores de Grúa Móvil, Riggers / Señaleros, Conductores Cama Baja, Supervisores de Maniobra, Prevencionistas de Riesgos HSEC).
* **Nivel 2 (Colaborador):** Nodo individual `{nombre} {apellido_pat} — RUT: {rut}`.
* **Hojas (Archivos Reales):** 286 certificados reales vinculados en `sch_leangsp.tsec_certificados_persona` y `tfmg_file` (Licencia Municipal A4/D, Exámenes Ocupacionales de Altura Física, Certificación de Competencias Laborales, Contrato de Trabajo, Registro de Inducción ODI, Entrega de EPP).

### 3.4 Dimensión 4: Clientes & Procesos Comerciales OTs (`dim-procesos`)
* **Fuente de Datos:** Endpoint `GET /proyectos`, `GET /survey/visitas-terreno`, `GET /visitas/manual` (`REQ-1240` / `SPEC-016 §33`) y `GET /operaciones/report/proyecto/:id_proyecto`.
* **Nivel 1 (Cliente Mandante):** Empresa Mandante (Constructora Pocuro, Cartulinas CMPC, Inmobiliaria Nueva Italia, Constructora Worner, Besalco, LeanGlobal, etc.).
* **Nivel 2 (Proceso Comercial / OT):** Nodo individual `{codi_proyecto}: {nombre_proyecto}`.
* **Hojas (Archivos Reales Integrados):**
  1. **📄 Cotizaciones Comerciales Históricas:** Extraídas de `json_field.crm_v1.cotizaciones_historicas` (v1, v2, v3) con vínculo directo al PDF binario (`/api/archivo/ver/:id_doc`).
  2. **📋 Órdenes de Trabajo Formales:** Extraídas de `json_field.ejecucion_v1.ot_versiones` con su PDF oficial emitido.
  3. **📍 Informes de Visitas Técnicas a Terreno (Digitales + Manuales Escaneadas):**
     * **Digitales (`tsrv_survey`, Template 80):** Informes formalizados en PDF asociados a la OT.
     * **Manuales Digitalizadas (`tpry_visita_manual`, `REQ-1240`):** **1 PDF escaneado** de la visita manual firmada (`id_doc_pdf`) y **hasta 3 fotografías de respaldo** (`id_doc_foto_1..3`) almacenados vía `LG-Storage` (`tfmg_file`, `/api/v1/storage/view/:id_doc`, cero Base64 en BD).
  4. **📝 Reportes Diarios Digitales de Izaje:** Jornadas reportadas desde la PWA móvil con horas efectivas, horómetros y estampa de firma Canvas del supervisor mandante.

---

## 🚦 4. Motor Determinístico de Vigencias y Semáforos Inline

En cada nodo del árbol (Dimensión Raíz, Grupo/Categoría, Entidad y Archivo) se calculan recursivamente los conteos en tres estados:
* 🟢 **Vigentes:** Documento con fecha de caducidad superior a 30 días o documento permanente / inmutable (`fecha_vencimiento = 'Permanente'`).
* 🟡 **Por Vencer (Alerta Temprana):** Vence en los próximos 30 días (`0 <= dias <= 30`).
* 🔴 **Vencidos:** Fecha de vencimiento anterior al día de hoy (`dias < 0`).

**Regla Visual Inviolable:**
Los semáforos se presentan como badges compactos en fuente monoespaciada (`🟢 N  🟡 N  🔴 N`) a la derecha inmediata del nombre del ítem, sin bordes pesados ni fondos invasivos.

---

## 👁️ 5. Protocolo de Apertura y Visualización de Archivos

1. **Documentos PDF Oficiales (Certificados, Cotizaciones, OTs, Visitas a Terreno):**
   * Se invocan con `window.open('https://servidor.leanglobal.cl/lg-gsp/api/archivo/ver/' + id_doc, '_blank')`.
   * Apertura nativa en nueva pestaña para auditoría rápida y descarga sin perder la posición en el árbol.
2. **Reportes Diarios Digitales de Izaje:**
   * Al hacer clic en `[ Abrir ↗ ]`, el sistema levanta el componente interactivo `<ModalVisorReport />`.
   * Permite inspeccionar en pantalla la carátula formal, tiempos de faena, colación, sobretiempos, geolocalización GPS y la estampa con la firma Canvas del supervisor cliente.

---

## ⚙️ 6. Trazabilidad y Verificación Técnica

* **Componente Fuente:** `ejecucion/frontend/src/views/Documentos.vue`
* **Compilación:** `npx vite build` — **0 errores** (Bundle de producción certificado).
* **Ruta Activa Local:** `http://localhost:5174/lg-gsp-dev/documentos`
* **Ruta Activa Remota:** `https://servidor.leanglobal.cl/lg-gsp-dev/documentos`

---

## 📚 7. Sección Biblioteca de Procesos Cerrados REF y Corrección de Expediente 360° (`REQ-1233`)

1. **Nueva Sub-Vista / Dimensión Canónica `dim-biblioteca` (`📚 Biblioteca REF`):**
   * `Documentos.vue` incorpora el selector de dimensión **`📚 Biblioteca REF (N)`** filtrando exclusivamente los procesos con `archivado_biblioteca === true`, acompañados de una cinta de resumen con **Cantidad Archivada** y **Total Facturado Neto** (obtenido desde `GET /api/operaciones/edp/perspectiva-contabilidad` cuando el rol tenga acceso) para cuadrar 1:1 con el toggle `Archivados` de `Seguimiento Comercial`.
   * Cada fila `pry-{id_proyecto}` en Biblioteca y en `dim-procesos` exhibe los badges **REF `[R][I][E][F]`**, fecha de archivo, monto facturado y botón directo al expediente completo.
2. **Deep-Linking Directo desde Seguimiento Comercial (`/documentos?dim=biblioteca&id_proyecto=X`):**
   * Al recibir `route.query.dim` y `route.query.id_proyecto`, `Documentos.vue` activa automáticamente la dimensión solicitada, expande la carpeta del cliente (`clt-*`) y el nodo `pry-{id}`, y dispara la carga del expediente completo (`cargarExpedienteProyectoDirecto(id)`).
3. **Corrección de Desestructuración API en `cargarExpedienteProyectoDirecto`:**
   * **ITS:** Leer `itsRes.value?.data?.data || itsRes.value?.data` (y soportar `itsObj.estado_its`, `itsObj.fecha_recibido || itsObj.fecha_actualizacion`).
   * **EDPs:** Leer `edpRes.value?.data?.data?.estados_pago || (Array.isArray(edpRes.value?.data) ? edpRes.value.data : [])`.
   * **Facturas Multi-DTE:** Iterar `e.facturas_dte[]` (provenientes de `tedp_factura_dte` en `getEstadosPagoPorProyecto`) además del fallback legado `e.archivo_factura_pdf_path`, desplegando cada DTE en Etapa 5 con su folio y monto neto.

---

## 📋 8. Indexación de Visitas Técnicas Manuales y Fotografías de Respaldo (`REQ-1240` — `SPEC-016 §33`)

1. **Origen de Datos (`GET /api/visitas/manual`):**
   * En `fetchDatosDimensiones()`, `Documentos.vue` consulta en paralelo `GET /visitas/manual` (proveniente de la tabla relacional `tpry_visita_manual` con `activo = true` y joins a `tfmg_file`).
2. **Proyección en Etapa `1. Preventa & Comercial` (`dim-procesos` y `dim-biblioteca`):**
   * Por cada registro activo en `tpry_visita_manual` vinculado a `pry.id_proyecto`, se agregan a `filesProy` en `etapa_num: 1`:
     * **1 documento PDF escaneado:** `id_doc: vm.id_doc_pdf`, `url: '/api/v1/storage/view/' + vm.id_doc_pdf`, `tipo: 'Visita Técnica Manual Escaneada (VM-#' + vm.id_visita_manual + ')'`, `fecha_vencimiento: 'Permanente'`.
     * **Hasta 3 fotografías de respaldo:** Por cada `foto` presente en `vm.fotos` (`id_doc_foto_1..3`), se agrega una hoja con `id_doc: foto.id_doc`, `url: '/api/v1/storage/view/' + foto.id_doc`, `tipo: 'Fotografía ' + foto.slot + '/3 — Visita Técnica Manual (VM-#' + vm.id_visita_manual + ')'`, `fecha_vencimiento: 'Permanente'`.
   * Al reutilizar `mapFilesProyecto` en `dim-biblioteca`, todos los respaldos manuales quedan heredados automáticamente cuando el proceso pasa a Biblioteca REF.

---

## 🔧 9. Indexación Automática de Constancias de Operatividad y de Mantenimiento en `dim-equipos` (`DEV-20` — `SPEC-67 §19`)

1. **Fuente de Datos Lazy-Loaded (`GET /api/mantenimiento/equipo/:id/certificados-operabilidad`):**
   * En `cargarCertificadosEquipoDirecto(idEquipo)` de `Documentos.vue`, al expandir el nodo de un equipo en `Dimensión 2: Flota y Equipos` (`dim-equipos`), se ejecuta en paralelo dentro de `Promise.allSettled` la consulta a `/mantenimiento/equipo/${idEquipo}/certificados-operabilidad`, almacenando el resultado consolidado en `certsEquiposCache`.
2. **Cero Duplicación Física (`LG-Storage`):**
   * Cada constancia emitida por Taller (`OPERATIVIDAD` o `MANTENIMIENTO`) referencia directamente su `id_doc_pdf` en `tfmg_file` (`/u05/LeanDocs/GSP/{env}/certificados/{YYYY}/{MM}/{uuid}.pdf`) y se abre con el helper canónico `getStorageUrl(c.id_doc_pdf)`.
3. **Semáforo de Vigencia Dimensional:**
   * Si `c.fecha_vencimiento` es `NULL` ➔ se proyecta como `'Permanente'` (`🟢 Permanente`).
   * Si `c.fecha_vencimiento` está definida (`YYYY-MM-DD`) ➔ aplica el motor determinístico de 30 días de §4 (`🟢 Vigente` `> 30d`, `🟡 Por Vencer` `0..30d`, `🔴 Vencido` `< 0d`).

---

## 🧾 10. Edición RRHH Directa (`SOLO_LIQUIDACION_RRHH`) y Desarchivo Controlado en Biblioteca REF (`REQ-1278` — `SUP-20261229-02`)

1. **Principio de Negocio y Aislamiento Comercial:**
   * Cuando una OT ya fue archivada en **Biblioteca REF** (`archivado_biblioteca = true`), el servicio desaparece de Torre/Kanban y Control en Vivo, pero Control de Gestión (`GSP_APROB` / `controlflota@arriendosanpablo.cl`) o Administración (`ADMIN` / `ADMINISTRADOR` / `GSP_ADMIN`) puede necesitar ajustar atributos estrictamente internos de RRHH sobre un Report Diario (ej. marcar un domingo con **Horas Dobles** de `REQ-1276`, ajustar viáticos o corregir Operador/Rigger) **o bien devolver temporalmente la OT a bandejas activas sin retroceder su estado comercial (`6`/`7`) ni alterar ITS, EDP o Facturas DTE**.
   * **RBAC Estricto (simétrico con `REQ-1268`):** Habilitado exclusivamente para `ADMIN` / `ADMINISTRADOR` / `GSP_ADMIN`, `GSP_APROB` y `controlflota@arriendosanpablo.cl` (excluido `GSP_PROG` genérico y otros perfiles).
2. **Los 5 Eslabones E2E Obligatorios (`REQ-1278`):**
   * **Eslabón 1 — Captura en UI (`Documentos.vue` & `ModalVisorReport.vue`):**
     * En el expediente E2E por OT (**Caso C**, Etapa 4 *Operación en Faena (Izaje)*), cada Report Diario (`file.rawReport`) muestra para perfiles autorizados el botón **`🧾 Editar RRHH`** (en OTs archivadas) o **`✏️ Formulario Web / RRHH`** (en OTs activas), abriendo `<ModalVisorReport />`.
     * Al abrir desde una OT con `archivado_biblioteca = true`, `Documentos.vue` pasa `:solo-rrhh-forzado="true"` a `ModalVisorReport.vue`, bloqueando edición de datos comerciales/terreno y despacho al mandante incluso si la OT fue archivada históricamente sin `id_edp`, exigiendo firma **PIN FES** en modo `SOLO_LIQUIDACION_RRHH`.
     * En la cabecera de cada OT archivada (`itemNode.archivado_biblioteca === true`), perfiles autorizados disponen además del botón **`↩️ Desarchivar`**, que levanta un modal de confirmación con campo obligatorio `Motivo` ($\ge 10$ caracteres) y aviso explícito de que se conservan intactos estado de OT, ITS, EDP y DTE.
   * **Eslabón 2 — Contrato API (`proyectoRoutes.js`, `proyectosController.js`, `reportDiarioController.js`):**
     * **Edición RRHH directa:** Reutiliza el endpoint canónico `POST /api/operaciones/report/:id/validar` con `solo_liquidacion_rrhh: true` y PIN FES (`SPEC-088 §6.15` y `§6.19`), sin bloquear por `archivado_biblioteca = true`.
     * **Desarchivo controlado:** Nuevo endpoint `POST /api/proyectos/:id/desarchivar-biblioteca` con JWT criptográfico (`resolverUsuarioRbacProyecto`), RBAC estricto (`HTTP 403 SOLO_AUTORIZADOS_DESARCHIVAR_BIBLIOTECA`), validación de `motivo` ($\ge 10$ caracteres, `HTTP 400 MOTIVO_DESARCHIVO_REQUERIDO`) y validación de que el proyecto se encuentre efectivamente archivado (`HTTP 409 PROYECTO_NO_ARCHIVADO`). Retorna `HTTP 200` con `{ success: true, id_proyecto, codi_proyecto, id_proyecto_estado, archivado_biblioteca: false, auditoria }`.
   * **Eslabón 3 — Persistencia Relacional PostgreSQL (`tpry_proyecto`, `tedp_reporte_avance`, sin DDL ni esquemas hardcodeados):**
     * `desarchivarProyectoBiblioteca` ejecuta `UPDATE tpry_proyecto SET archivado_biblioteca = false, json_field = $1::jsonb WHERE id_proyecto = $2` registrando auditoría inmutable en `json_field.biblioteca_desarchivo_v1[]` (`id_user`, `nombre_usuario`, `email`, `motivo`, `fecha`, `estado_conservado`, `fecha_archivo_previa`), **sin modificar** `id_proyecto_estado`, `tits_informe_termino`, `tedp_estado_pago` ni `tedp_factura_dte`.
     * La edición RRHH persiste en `tedp_reporte_avance.ajustes_analista.liquidacion_personal_dia` (y `id_user_operador`/`id_user_rigger`) sin alterar `id_edp`, ITS concluido ni `archivado_biblioteca`.
   * **Eslabón 4 — Visualización Interna Consola Web (`Documentos.vue`, `Torre.vue`, `ControlOperativoVivo.vue`):**
     * `<ModalVisorReport>` conectado a `@report-validado` en `Documentos.vue` refresca `expedientesProyectosCache` y `reportsProyectosCache` de inmediato tras guardar.
     * Al desarchivar, la OT sale de `dim-biblioteca` y vuelve a ser visible en `Torre.vue` / `ControlOperativoVivo.vue` en su estado original (`6`/`7`), pudiendo volver a archivarse con `📚 Pasar a Biblioteca`.
   * **Eslabón 5 — Salida en Documentos Oficiales PDF / Excel / Correo:**
     * Los PDFs comerciales sellados (Report Diario, ITS, EDP y DTE) y el despacho al cliente permanecen 100% intactos (cero envío de correos/WhatsApp al mandante).
     * Los cambios de `horas_dobles_operador` / viáticos / tripulación se reflejan de inmediato en `PerspectivaContabilidad.vue` y en la **Planilla Excel RRHH** (`SPEC-105 §15.2`).
