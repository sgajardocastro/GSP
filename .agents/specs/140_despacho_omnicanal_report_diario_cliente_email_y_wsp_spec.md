# SPEC-140 (v2.0): Despacho Omnicanal Discrecional (`Opt-In` Estricto) de Report Diario Validado al Mandante (Email B2B Independiente + WhatsApp Independiente + Envío Manual Diferido)

---

## 1. Resumen Ejecutivo y Alcance (`Actualizado REQ-1203 — 28-Nov-2026`)

- **Códigos de Requerimiento:** `REQ-1191` (origen) / **`REQ-1203` (v2.0 — Supresión de envío automático en horarios inhábiles y separación por clic explícito)**
- **Módulo Afectado:** Control Operativo Vivo / Validación de Reportes Diarios (`ModalVisorReport.vue`), Backend de Reportes (`reportDiarioController.js`) y Servicio de Notificaciones (`notificacionService.js`).
- **Regla de Negocio Vigente (`v2.0` — Reemplaza pre-marcado automático `v1.0`):**
  - Control de Gestión suele validar Reports Diarios de noche, fines de semana o domingos. **Queda estrictamente prohibido pre-marcar en `true` el envío al cliente mandante al abrir un Report o al abrir el panel de firma FES.**
  - **1. `Opt-In` Estricto (`false` por defecto siempre):** Tanto el envío por Correo como el envío por WhatsApp parten **desmarcados (`false`) por defecto** en toda validación o re-validación. Si el analista solo ingresa su PIN FES y firma, **CERO mensajes (ni correo ni WhatsApp) salen hacia el cliente**.
  - **2. Separación Independiente de Canales (2 Checks con Clic Explícito):** Se desacopla el antiguo check único en dos casillas independientes dentro del panel de firma FES:
    - `[ ] ✉️ Enviar copia PDF por Correo al Mandante` (despliega input editable de casillas separadas por coma).
    - `[ ] 📱 Enviar aviso con link PDF por WhatsApp al Mandante` (despliega input editable de teléfono móvil).
  - **3. Despacho Manual Diferido en 1 Clic sobre Report ya Validado (`POST /api/operaciones/report/:id/despachar-cliente`):** En la vista principal de un Report ya validado (`esValidado === true`), se incorpora un botón/popover **`[ 📤 Enviar copia al Cliente ]`** que permite enviar el PDF oficial por Correo y/o WhatsApp en horario hábil con un clic explícito, **sin necesidad de volver a firmar con PIN FES**.
  - **4. Bloqueo Total en Ajustes Internos RRHH (`SPEC-088 INV-14`):** Cuando el analista guarda únicamente ajustes de la Sección 3 (Flete / Viáticos internos de personal sobre un report liquidado o validado), los controles de despacho al mandante se ocultan en UI y el backend fuerza `enviar_email_cliente = false` y `enviar_wsp_cliente = false`.

---

## 2. Criterios de Aceptación Vigentes (Gherkin)

### Escenario 1: Validación Dominical o Nocturna sin Molestar al Cliente (Comportamiento por Defecto)
- **Dado** que el Analista valida un Report Diario un domingo a las 22:30 hrs sobre una OT que tiene correo y teléfono de cliente en CRM,
- **Cuando** abre el panel de Firma FES e ingresa su PIN de 4 dígitos sin tocar las casillas de despacho,
- **Entonces** ambas casillas (`Enviar por Correo` y `Enviar por WhatsApp`) están **desmarcadas (`false`)**, el reporte queda validado y firmado con su PDF en el Dossier, y **ningún WhatsApp ni correo es enviado al cliente**.

### Escenario 2: Selección Independiente de Canal al Validar (Solo Correo o Solo WhatsApp o Ambos)
- **Dado** que el Analista desea notificar al mandante al momento de firmar en horario hábil,
- **Cuando** marca explícitamente `[x] Enviar por Correo` y deja desmarcado `[ ] Enviar por WhatsApp` (o viceversa),
- **Entonces** el backend despacha **únicamente** el canal marcado y registra la trazabilidad exacta por canal en `ajustes_analista.despacho_mandante`.

### Escenario 3: Envío Manual Diferido en Horario Hábil (Sin Re-Firmar Report)
- **Dado** que un Report Diario ya fue validado con PIN FES el fin de semana sin envío al cliente,
- **Cuando** el lunes a las 09:00 hrs el Analista abre el visor del Report y pulsa `[ 📤 Enviar copia al Cliente ]`, selecciona Correo y/o WhatsApp y confirma con clic,
- **Entonces** `POST /api/operaciones/report/:id/despachar-cliente` envía el PDF oficial ya certificado por el canal elegido y actualiza el badge de trazabilidad de envío sin regenerar ni alterar la firma FES.

---

## 3. Especificación E2E (5 Eslabones)

1. **Captura en UI (`ModalVisorReport.vue`):**
   - Estado reactivo `notifCliente = ref({ enviar_email: false, enviar_whatsapp: false, email: '', telefono: '' })`. Al cambiar de reporte o abrir el modal, `enviar_email` y `enviar_whatsapp` se inicializan **siempre en `false`** (hidratando `email` y `telefono` desde la OT solo como valores listos en los inputs si el usuario decide marcarlos).
   - Panel de despacho diferido en tarjeta de Report Validado (`esValidado && !modoAjuste`) con botón `📤 Enviar al Cliente`.
2. **Contrato API (`reportDiarioController.js` & rutas de operaciones):**
   - `POST /api/operaciones/report/:id/validar`: recibe `enviar_email_cliente: Boolean` (`default false`), `enviar_wsp_cliente: Boolean` (`default false`), `cliente_email`, `cliente_telefono`.
   - Nuevo endpoint **`POST /api/operaciones/report/:id/despachar-cliente`**: recibe `{ enviar_email: Boolean, enviar_whatsapp: Boolean, cliente_email: String, cliente_telefono: String }`, exige que el report tenga PDF oficial (`id_doc_pdf` o lo compila si falta en validado), despacha por los canales solicitados y persiste trazabilidad.
3. **Persistencia en PostgreSQL (`tedp_reporte_avance.ajustes_analista`):**
   - Guarda en `ajustes_analista.despacho_mandante` el historial/estado por canal (`email`, `whatsapp`, fecha y usuario que ejecutó el clic).
4. **Visualización Interna Web (`ModalVisorReport.vue`):**
   - Muestra badges claros si ya fue enviado (`✉️ Correo enviado` / `📱 WhatsApp enviado`) o `Sin envío externo al cliente`.
5. **Salida en Correo / WhatsApp y Sandboxing:**
   - Mantiene intacto el candado de sandbox en `DEV` (`sgajardoc@gmail.com` y `+56936483259`) y despacho real en `PROD` únicamente bajo acción explícita del usuario.
