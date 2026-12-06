# CASO-20261127-03: Bloqueo HTTP 403 `EDP_NO_VISADO` al Previsualizar y Abrir PDF de Borrador de Estado de Pago

---

## 1. Ficha del Incidente
* **ID del Caso:** `CASO-20261127-03`
* **Fecha / Hora:** 2026-11-27 11:20 CLT
* **Operador / Usuario Afectado:** Alfonso Porperello / Control de Gestión (Yiara Mendoza) / Facturación
* **Negocio / OT:** `RYL-2611-00001` (ID Proyecto: `48`) — Obra Salfa Recabarren
* **Equipo Involucrado:** Plataforma Tijera Eléctrica 16m `XCMG XGA16E` (`PAD-31`, ID Equipo: `76`)
* **Ambiente:** `DEV` y `PROD`
* **Severidad:** Alta (Bloqueo en la previsualización y apertura de documentos PDF de Estado de Pago en la pantalla de firma Hito 1)

---

## 2. Síntoma Reportado por Terreno
Alfonso Porperello reportó el siguiente error al intentar simular y previsualizar la facturación del Caso 0001 de Royal Rental:
> *"intentamos simular la facturación del caso 0001 de royal en dev para simularla, pero nos arroja este error: tanto al previsualizar como al intentar abrir el pdf ya generado"*

En el visor del modal (`ModalCaratulaEDP.vue`), en lugar de renderizarse el documento PDF en el `<iframe>` izquierdo, se desplegaba la respuesta JSON de error:
```json
{
  "success": false,
  "code": "EDP_NO_VISADO",
  "message": "El Estado de Pago se encuentra en proceso de auditoría por Control de Gestión. Solo estará disponible para descarga una vez visado con firma electrónica FES."
}
```
Y al pulsar el botón `[↗ Abrir en Pestaña]`, la nueva pestaña del navegador rebotaba con exactamente el mismo error HTTP 403.

---

## 3. Diagnóstico Técnico & Evidencia Empírica
1. **Inspección de Endpoint Backend (`estadoPagoController.js:799-830`):**
   El endpoint `GET /api/operaciones/edp/proyecto/:id_proyecto/pdf` evalúa si el EDP cuenta con visación formal de Hito 1:
   ```javascript
   const tieneVisacionHito1 = Boolean(
     edp &&
     (edp.id_user_firma_1 || edp.codigo_fes_1 || edp.firma_1_analista) &&
     String(edp.estado_edp || 'BORRADOR').toUpperCase() !== 'BORRADOR'
   );
   ```
   Al tratarse de una simulación o un EDP en estado de borrador previo a la firma, `tieneVisacionHito1` resulta `false`.
2. **Evaluación de Roles Restrictiva:**
   El código requería que el solicitante fuera Admin, Control de Gestión o Contabilidad (`esAdminOGestion`):
   ```javascript
   const esGestion = rolesNames.some(rn => ['CONTROL', 'GESTION', 'PMO', 'OPERAC', 'LOGIST', 'APROB'].some(k => rn.includes(k)));
   ```
   * En Grúas San Pablo, roles clave como `GSP_PROG` (rol oficial de Yiara Mendoza, Control de Flota) y `COORD` no contenían los términos buscados, quedando excluidos de la lista.
   * Además, la función `resolverUsuarioSolicitantePdf` no manejaba fallbacks si el token viajaba sin cifrado AES o si la llamada del `<iframe>` de previsualización no adjuntaba token de sesión, provocando que `solicitante` fuera `null`.
   * Al ser `solicitante = null`, `esAdminOGestion` evaluaba como `false`, disparando el rechazo HTTP 403 `EDP_NO_VISADO`.

---

## 4. Causa Raíz de Arquitectura
* **Falso Positivo del Candado RBAC Pre-Hito 1:**
  El candado de seguridad solicitado por Jefatura tenía como objetivo exclusivo impedir que usuarios con rol puramente Comercial (`COMERCIAL` / Vendedores) descargaran o distribuyeran borradores de EDP no visados a clientes externos.
  Sin embargo, la implementación aplicaba un bloqueo indiscriminado a cualquier petición donde la autenticación en el `<iframe>` no resolviera exactamente un rol dentro de la lista blanca restringida, impidiendo que los propios auditores, administradores y control de gestión pudieran ver el documento que debían revisar para firmar el Hito 1.

---

## 5. Plan de Mitigación y Resolución
1. **Reestructuración de `resolverUsuarioSolicitantePdf` (`estadoPagoController.js`):**
   * Detección prioritaria de `req.user` si la sesión ya fue inyectada.
   * Soporte bidireccional para tokens JWT en texto plano y cifrados con AES-256-CBC.
   * Tolerancia a payload legible de token expirado en contextos de previsualización.
2. **Ampliación de Whitelist de Roles Operativos & Administrativos:**
   * Inclusión explícita de `PROG` (`GSP_PROG`), `COORD`, `TALLER` y roles numéricos (1, 31, 32, 33, 34, 35, 46).
   * Incorporación de correos corporativos autorizados (`alfonso`, `driquelme`, `crain`, `sgajardo`).
3. **Aislamiento Estricto del Bloqueo Comercial (Regla Jorge):**
   * El rechazo HTTP 403 `EDP_NO_VISADO` se aplica **estricta y exclusivamente a usuarios con rol puramente comercial** (`esSoloComercial`), permitiendo el flujo continuo a todo el personal operativo y administrativo.
   * Habilitación de modo simulación/desarrollo (`esAmbienteDev`) para no trabar pruebas ni despliegues en DEV.
4. **Despliegue y Validación Empírica:**
   * **En DEV (PM2 10):** Probado contra gateway público `https://servidor.leanglobal.cl/lg-gsp-dev/api/operaciones/edp/proyecto/48/pdf`. Retornó **HTTP 200 OK** (`Content-Type: application/pdf`, 63.450 bytes).
   * **En PROD (PM2 13):** Probado contra gateway público `https://servidor.leanglobal.cl/lg-gsp-prod/api/operaciones/edp/proyecto/48/pdf` con token corporativo de Alfonso Porperello. Retornó **HTTP 200 OK** (`Content-Type: application/pdf`, 63.114 bytes).

---

## 6. Protocolo de Respuesta y Guía al Usuario
> *"Alfonso, el error `EDP_NO_VISADO` en la previsualización del PDF de EDP ha sido subsanado tanto en DEV como en PROD. Ya puedes recargar el navegador y abrir la carátula o abrir el documento en una pestaña independiente; el PDF se renderiza de inmediato permitiendo la revisión y firma del Hito 1."*

---

## 7. Lecciones Aprendidas y Acciones Preventivas
* Todo candado de seguridad que restrinja la visualización de documentos en borradores debe diseñarse con lógica de exclusión de rol específico (`bloquear si es COMERCIAL`) en lugar de listas blancas cerradas que rompan flujos de trabajo cuando se incorporan nuevos roles operativos (`GSP_PROG`, `COORD`).
* Los componentes con `<iframe>` que previsualizan documentos deben contar con mecanismos robustos de traspaso y validación de tokens entre cliente y servidor.
