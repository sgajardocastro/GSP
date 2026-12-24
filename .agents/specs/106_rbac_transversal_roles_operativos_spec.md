# SPEC-106: Arquitectura RBAC Transversal, Segregación de Roles Operativos y Despliegue Gradual Cero Caídas (`REQ-1093` / `REQ-1274`)

**Estado:** Implementado en DEV (`v2.0.65`) — Etapa A + Blindaje Defensivo RBAC (`REQ-1274` / `SUP-20261224-01`)  
**Fecha:** 03 de Noviembre de 2026 (Actualizada: 24 de Diciembre de 2026)  
**Referencia Documental:** `DOC-RBAC-GSP-2026-V2` ([Propuesta_Estructura_Permisos_RBAC_GSP.pdf](file:///d:/SGajardo/Google%20Drive/Antigravity/Gr%C3%BAas%20San%20Pablo/Propuesta%20Gesti%C3%B3n%20Operaci%C3%B3n%20Gr%C3%BAas/Gesti%C3%B3n/Propuesta_Estructura_Permisos_RBAC_GSP.pdf)) y [Minuta 03-Nov-2026](file:///d:/SGajardo/Google%20Drive/Antigravity/Gr%C3%BAas%20San%20Pablo/Propuesta%20Gesti%C3%B3n%20Operaci%C3%B3n%20Gr%C3%BAas/antecedentes_reuniones/reuniones/20261103-Reuni%C3%B3n-Matriz-RBAC-Acreditaciones-Calendario-Flota-y-Filtros-Kanban.md)  
**Estándar Base:** `leanglobal_rbac_standard`

---

## 1. Objetivo y Contexto de Negocio

Implementar el modelo **RBAC (Control de Acceso Basado en Roles)** en la Consola Web y APP Móvil (PWA) de **Grúas San Pablo (GSP)** bajo un esquema de **Segregación de Funciones (SoD)** y **Mínimo Privilegio**, garantizando:
1. **Aislamiento Comercial Estricto de Mantenimiento e Inventario:** Los perfiles de Mantenimiento (`GSP_TALLER_APROB`, `GSP_TALLER_PROG`, `GSP_TALLER_EJEC`) e Inventario/Bodega (`GSP_BODEGA`) no tienen acceso al módulo Comercial (`/crm`), ni a cotizaciones, tarifas o Estados de Pago (`/edp`).
2. **Acceso de Mantenimiento a la OT Operativa exclusivamente como PDF:** El personal de Mantenimiento consulta la Orden de Trabajo (OT) únicamente como documento PDF oficial de solo lectura para conocer grúa asignada, accesorios, configuración de pluma/contrapesos, cliente, faena y fechas, sin edición comercial ni acceso a montos.
3. **Separación de Control de Gestión (`GSP_PROG` — Yiara) vs. Secretaría (`SECRETARIA` — Domi / Lady):** Conforme a lo acordado en sesión del 03-Nov-2026 entre Jorge Ponce y Sergio Gajardo, el rol de Control de Gestión y Análisis de Operaciones (`GSP_PROG`) posee alcance estratégico sobre Control Operativo PMO (`/control-vivo`), validación de Reportes Diarios, costos operativos en ITS (`/its`) y 1ra firma FES de EDP (`/edp`), separándose formalmente del perfil administrativo de Secretaría (`SECRETARIA`).
4. **Acreditación Personal y Documentación de Equipos (`GSP_PREV` — Dayana / Alfonso):** Habilita la carga y descarga en Acreditación Personal (`/acreditacion`), el Dossier de Acreditaciones por OT y la actualización documental de equipos en Vista Flota 360° (`/flota`) y Gestor Documental (`/documentos`).

---

## 2. Catálogo Oficial de 15 Roles Canónicos RBAC (`tsec_roles` ↔ `RbacMatrixTable.vue`)

| # | `name_rol` Canónico | `id_rol` Ref. DEV | `id_empresa` | Nombre del Perfil | Usuarios Tipo | Ruta Home | Alcance Operativo y Restricciones |
| :- | :--- | :-: | :-: | :--- | :--- | :--- | :--- |
| **1** | `Admin` | 1 | `1` | Dirección / Admin Global | Omar, Jorge, Tesalia, Sergio | `/` | Acceso irrestricto a los 12 módulos Web, Mantenedores, Backlog, BI y APP. *(Preserva Title Case histórico `'Admin'`).* |
| **2** | `ADM_COM` | 35 | `1` | Gerencia / Admin Comercial | Supervisión Comercial | `/crm` | Visibilidad global de cotizaciones de todos los vendedores (`scope = ALL`), clientes y tableros. |
| **3** | `COMERCIAL` | 36 | `1` | Ejecutivo Comercial | Carlos, Cristóbal, Guillermo | `/crm` | Filtro estricto `misNegocios` (`id_vendedor = id_user`). OTs/EDP solo lectura de su cartera. |
| **4** | `COORD` | 37 | `1` | Coordinador de Operaciones | Coordinación Técnica | `/proyectos` | Gestión y coordinación técnica de faenas, visitas a terreno y logística de recursos. |
| **5** | `GSP_APROB` | 32 | `1` | Jefe de Operaciones / Aprobador | Richard (Operaciones) | `/proyectos` | Torre de Control Kanban, Flota, Despacho, Acreditación, 2da Firma FES de EDP y Pizarra TV. |
| **6** | `GSP_PROG` | 31 | `1` | Control de Gestión & Análisis Op. | Yiara Mendoza | `/control-vivo` | Control Operativo PMO (validación horas/viáticos SLA 13:00), costos ITS, 1ra firma FES EDP. |
| **7** | `SECRETARIA` | 38 | `1` | Secretaría Operativa / Admin | Domi, Lady Morales | `/proyectos` | Apoyo administrativo en seguimiento de OTs, recepción de OC cliente, guías y documentos. |
| **8** | `GSP_PREV` | 49 | `1` | Prevención & Documentación | Dayana (Personal), Alfonso (Equipos) | `/acreditacion` | Acreditación Personal (Dayana), actualización documental de equipos en Flota 360° (Alfonso) y Gestor Documental. |
| **9** | `GSP_CONTA` | 33 | `1` | Contabilidad & Facturación | Maritza Seguel | `/edp` | Bandeja Financiera de EDPs visados, ingreso N° Factura SII, Hito 17 y Compras/OC. |
| **10** | `GSP_TALLER_APROB` | 46 | `1` | Jefe de Taller / Aprobador Mant. | Leonel Vergara | `/mantenimiento` | Flota 360°, Radar Horómetros, OTM y cierre FES. **Cero acceso Comercial; OT solo PDF.** |
| **11** | `GSP_TALLER_PROG` | 45 | `1` | Planificador de Mantenimiento | Planificador Taller | `/mantenimiento` | Programación de pautas preventivas, apertura OTM y seguimiento de flota. **OT solo PDF.** |
| **12** | `GSP_TALLER_EJEC` | 47 | `1` | Mecánico / Técnico de Taller | Mecánicos de Patio/Terreno | `/mantenimiento` | Ejecución OTM en APP Móvil, fotos 360°, medidores, avisos de falla y Pauta/OT en PDF. |
| **13** | `GSP_BODEGA` | 48 | `1` | Inventario WMS & Adquisiciones | Eduardo Aguirre, Alan Sarpi | `/inventario` | Bodegas WMS, recepción OC, despacho a OTM con costos unitarios CLP. **Cero acceso Comercial.** |
| **14** | `GSP_EJEC` | 34 | `1` | Operador / Rigger / Chofer | Operadores y Riggers | APP Móvil | **Sin Consola Web.** Exclusivo APP Móvil: Hoja de Viaje, Report Diario con firma y AST. |
| **15** | `USR-CONSENT` | 3 | `1` | Consentimiento Legal | Todos (Enrolamiento) | — | Rol transversal para firma de consentimiento legal durante el enrolamiento de usuarios móviles. |

---

## 3. Estrategia de Despliegue Gradual "Cero Caídas" (3 Etapas)

Para evitar bloqueos de usuarios activos durante la operación en producción (`Go-Live`):

### Etapa A: Catálogo de Roles en Mantenedor y Diagnóstico Nominal (100% Inofensiva)
- **Archivo intervenido:** `ejecucion/frontend/src/components/mantenedores/RbacMatrixTable.vue`.
- **Acción:** Incorporar las tarjetas interactivas de todos los roles operativos (`SECRETARIA`, `GSP_PREV`, `GSP_TALLER_APROB`, `GSP_TALLER_PROG`, `GSP_TALLER_EJEC`, `GSP_BODEGA`) y actualizar la descripción estratégica de `GSP_PROG` (*Control de Gestión & Análisis de Operaciones — Yiara*) en el diálogo de edición de usuarios (`EditUsuarioDialog.vue`), sin ocultar aún menús ni bloquear rutas.
- **Auditoría Nominal:** Consultar en modo solo lectura las tablas `tsec_roles`, `tsec_users` y `tsec_user_roles` para verificar qué roles tiene asignados hoy cada usuario operativo antes de activar cualquier filtro visual.

### Etapa B: Homologación de Mantenedor de Roles y Filtrado Aditivo en `Sidebar.vue`
- **Regla Multi-Rol Aditiva:** Un usuario con múltiples roles obtiene la **unión (suma)** de los módulos permitidos por cada uno de sus roles activos.
- **Refresco en Caliente:** `Sidebar.vue` consultará los roles vigentes del usuario autenticado para no depender únicamente de un `localStorage.user` antiguo.
- **Fallback Seguro:** Si un usuario administrativo aún no tiene roles específicos distintos de `USR-CONSENT`, se preserva un comportamiento controlado o se asignan previamente sus roles en BD.

### Etapa C: Guardias de Navegación (`router/index.js`) y Acceso OT Solo PDF para Mantenimiento
- Redirección automática al `homePath` de cada perfil operativo al ingresar a `/` o intentar acceder por URL directa a una ruta restringida (respetando siempre las rutas públicas y Magic Links `/viaje/:token`, `/aprobacion-gerencia/:token`, `/firmar`).
- Habilitación del visor/descarga directa del PDF oficial de la OT para los perfiles `GSP_TALLER_*` sin exponer el formulario comercial.

---

## 4. Blindaje Defensivo Anti-Descarte Silencioso y Seed Idempotente (`REQ-1274` / `SUP-20261224-01`)

Derivado del incidente `SUP-20261224-01` (Eduardo Aguirre, `id_user = 66`, rol `GSP_BODEGA`), donde `GSP_BODEGA` y `GSP_PREV` existían en `RbacMatrixTable.vue` pero faltaban en `tsec_roles` y el frontend los descartaba silenciosamente con `.filter(Boolean)`.

### Contrato E2E de 5 Eslabones

1. **Eslabón 1 — Captura en UI (Input):**
   - `MantenedorRoles.vue` (`onGuardarRbac`), `RbacMatrixDialog.vue` (`guardar`) y `EditUsuarioDialog.vue` (`guardar`) prohíben `.filter(Boolean)` silencioso al convertir códigos seleccionados a `id_rol`.
   - Si uno o más códigos seleccionados no existen en el catálogo cargado de `tsec_roles`, se aborta el guardado/emisión, **no** se cierra el modal y se despliega una alerta/banner explícito listando los códigos faltantes.
   - `EditUsuarioDialog.vue` mantiene un estado `localError` propio (combinado con `props.errorMessage`) además de `alert()`, cubriendo tanto a `MantenedorUsuarios.vue` como a `MantenedorEnrolamiento.vue`.
2. **Eslabón 2 — Contrato API (Payload):**
   - `POST /api/usuarios/updUsuario` (`usuarioController.js`) recibe `roles: number[]` y propaga códigos de error HTTP tipados (`err.statusCode`), devolviendo `HTTP 422` (`code: 'INVALID_ROLE_ID'`) cuando algún elemento no es entero positivo o no existe en `tsec_roles`.
3. **Eslabón 3 — Persistencia Relacional PostgreSQL:**
   - `tsec_roles` (sin prefijo de esquema; `search_path` resuelto por `postgresPool.js`) garantiza la presencia de los 15 roles canónicos mediante `ejecucion/backend_remoto/src/database/ensureCanonicalRoles.js` (invocado al arranque en `index.js` y ejecutable vía CLI) y el script SQL espejo `20261224_seed_15_roles_canonicos_spec106.sql`.
   - Toda inserción define explícitamente `id_empresa = 1`, `activo = true` y `flag_externo = false` (evitando el default `nextval('tsec_roles_id_empresa_seq')`) y valida existencia con `WHERE NOT EXISTS (SELECT 1 FROM tsec_roles WHERE UPPER(TRIM(name_rol)) = UPPER($1))` para respetar `'Admin'` sin duplicarlo.
   - `usuarioModel.js` (`updUsuarioRoles`) valida la existencia de todos los `id_rol` recibidos antes de ejecutar `DELETE`/`INSERT` sobre `tsec_user_roles`.
4. **Eslabón 4 — Visualización Interna en Consola Web:**
   - `MantenedorRoles.vue`, `MantenedorUsuarios.vue` y `MantenedorEnrolamiento.vue` reflejan los 15 roles canónicos sin pérdidas silenciosas y muestran feedback visible ante inconsistencias de catálogo.
5. **Eslabón 5 — Salida en Documentos Oficiales PDF / Correo / WhatsApp:**
   - No aplica modificación directa de plantillas PDF o mensajería; se preserva la integridad referencial `tsec_user_roles` ⋈ `tsec_roles` usada por firmas FES y notificaciones por rol.
