# 📄 Especificación Técnica: Autenticación e Identidad Google Workspace OAuth 2.0 (GSP Core)

## 📌 1. Visión General y Arquitectura de Identidad

Esta especificación norma el protocolo oficial de autenticación de usuarios para el ecosistema **Grúas San Pablo (GSP)** y la plataforma **LeanGlobal**.

### Principios Fundamentales:
1. **Google Workspace OAuth 2.0 (Federado):** Todos los usuarios del dominio corporativo `@arriendosanpablo.cl` y correos autorizados (`@gmail.com`) se autentican mediante el botón **"Continuar con Google"**.
2. **Autenticación en Cualquier Dispositivo:** En dispositivos o navegadores donde la cuenta corporativa no esté iniciada previamente, el popup oficial de Google ([accounts.google.com](https://accounts.google.com)) solicitará las credenciales directamente al usuario. **Jamás se capturan ni almacenan contraseñas de Google en formularios locales o tablas de la base de datos.**
3. **Cero Dependencia Legacy:** Queda estrictamente eliminada toda verificación basada en POP3 socket o conectores con el dominio `transmac.cl`.

---

## 🛠️ 2. Especificación de Componentes

### 2.1 Frontend (`Login.vue`)
- **Botón Google OAuth:** Prominente, invocando Google Identity Services (GIS).
- **Flujo Popup:** Google se encarga de resolver la identidad independientemente del estado de sesión del navegador.
- **Formulario Local:** Reservado únicamente para usuarios internos que posean credenciales asignadas en la plataforma.

### 2.2 Backend (`authController.js`)
- **Endpoint `POST /api/auth/loginGoogle`:**
  - Recibe `id_token` emitiendo la verificación a `https://oauth2.googleapis.com/tokeninfo`.
  - Valida dominios autorizados: `endsWith('@arriendosanpablo.cl')` o `endsWith('@gmail.com')`.
  - Emite token JWT firmado con expiración de 24h conteniendo `flag_proc_enrol`, `id_user`, `id_empresa`, `email` y `rut`.

---

## 🔒 3. Matriz de Seguridad y Excepciones

| Dominio | Método de Autenticación | Proveedor Identity |
| :--- | :--- | :--- |
| **`@arriendosanpablo.cl`** | Google OAuth 2.0 | Google Workspace |
| **`@gmail.com` (Autorizados)** | Google OAuth 2.0 | Google Account |
| **`@transmac.cl` (Legacy)** | **DEPRECADO / DESACTIVADO** | Ninguno |

---

## 🛡️ 4. Política de Unicidad de Identidad (`tsec_users`) y Blindaje de Login (`REQ-1257`)

1. **Reglas de Negocio:**
   - **RUT único activo:** Solo puede existir **1 usuario activo** (`COALESCE(activo, true) = true`) por RUT normalizado (sin puntos ni guion, almacenado en formato canónico `XXXXXXXX-DV`, máx. 10 caracteres).
   - **Correo (`email` y `codi_user`) único activo:** Solo puede existir **1 usuario activo** por `LOWER(TRIM(email))` y por `LOWER(TRIM(codi_user))`. Al desvincular un colaborador (`activo = false`), su historial permanece intacto y su correo queda liberado para reasignarse a un nuevo usuario activo.
2. **Los 5 Eslabones E2E (`REQ-1257`):**
   - **Eslabón 1 — Captura en UI (`MantenedorUsuarios.vue`, `MantenedorEnrolamiento.vue`, `MantenedorRoles.vue`, `EditUsuarioDialog.vue`, `EnrolamientoExcel.vue`, `ModalCrearEditarPersonal.vue`):** Esperar respuesta del backend antes de cerrar modales y desplegar alerta visible ante `HTTP 409` (`message || error`).
   - **Eslabón 2 — Contrato API (`POST /api/usuarios/inicioEnrolamiento`, `POST /api/usuarios/updUsuario`, `PUT /api/usuarios/enrolamiento`, `PUT /api/acreditacion/personal/:id`, `POST /api/acreditacion/personal/externo`):** Validación previa de unicidad de `email`, `codi_user` y `rut` normalizado (sin puntos ni guion) entre usuarios activos (`id_user <> $actual`), retornando `HTTP 409 Conflict` con `{ message, error, code, field, conflict_id_user }`. Blindaje de `authController.js` (`login`, `loginPorEmail`, `loginPorEmailInterno`, `loginGoogle`) y `authModel.js` (`login`, `getUserByEmail`) con `COALESCE(activo, true) = true` y `ORDER BY COALESCE(flag_proc_enrol, false) ASC, id_user ASC`.
   - **Eslabón 3 — Persistencia Relacional PostgreSQL (`tsec_users`):** Índices `UNIQUE` parciales `ux_tsec_users_email_activo`, `ux_tsec_users_codi_user_activo` y `ux_tsec_users_rut_activo` con filtro `WHERE COALESCE(activo, true) = true` y exclusión de vacíos/nulos.
   - **Eslabón 4 — Consola Web:** Mantenedores de Usuarios, Roles y Enrolamiento muestran estado real y bloquean colisiones sin sobrescrituras silenciosas.
   - **Eslabón 5 — Login Web / PWA:** Google OAuth y login clásico resuelven determinísticamente al usuario activo titular, impidiendo secuestro de sesión por duplicados o cuentas desactivadas.
