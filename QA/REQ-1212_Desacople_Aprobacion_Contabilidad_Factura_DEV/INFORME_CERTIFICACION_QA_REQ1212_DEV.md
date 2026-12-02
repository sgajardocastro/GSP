# Informe de Certificación QA Acotada (Cero Confianza) — REQ-1212 (P1-3): Desacople entre Subida de Factura DTE y Aprobación Formal FES de Contabilidad (DEV)

- **Fecha de Ejecución:** 2026-12-02
- **Ambiente Certificado:** DEV (`https://servidor.leanglobal.cl/lg-gsp-dev/` | API: `https://servidor.leanglobal.cl/lg-gsp-dev/api` | BD: `sch_leangsp`)
- **Versión Desplegada:** `v2.0.15` (`REQ-1212` — `SPEC-038 §10 INV-EDP-20`)
- **Alcance:** Acotado exclusivamente a los flujos intervenidos en `P1-3` (Catalina Rain `id_user=88` vs Maritza Seguel `id_user=61`, orden directo e inverso, compuerta SoD `403`, datafix `sch_leangsp`, UI Chromium y PDF).
- **Veredicto Final:** **APROBADO**

---

## 1. Verificación de Datafix SQL en `sch_leangsp` (`DEV`)

| `id_edp` | `numero_edp` | `estado_edp` | `paso_actual` | `id_user_firma_1` | `id_user_firma_2` | Observación |
| :---: | --- | --- | :---: | :---: | :---: | --- |
| `2` | `EDP-036-01` | `FACTURADO_CONFORME` | `3` | `NULL` | `NULL` | Histórico pre-FES preservado intacto |
| `40` | `EDP-162-01` | `FACTURADO_CONFORME` | `3` | `65` | `61` | Firmado formalmente por Maritza Seguel (intacto) |
| `49` | `EDP-176-01` | `EN_CONTABILIDAD` | `2` | `65` | `NULL` | Regularizado desde auto-aprobación previa |
| `50` | `EDP-177-01` | `EN_CONTABILIDAD` | `2` | `65` | `NULL` | Regularizado desde auto-aprobación previa |
| `52` | `EDP-180-01` | `EN_CONTABILIDAD` | `2` | `65` | `NULL` | Regularizado desde auto-aprobación previa |
| `53` | `EDP-181-01` | `EN_CONTABILIDAD` | `2` | `65` | `NULL` | Regularizado desde auto-aprobación previa |

---

## 2. Matriz de Casos de Prueba E2E Ejecutados sobre DEV (`id_edp = 48` / `EDP-175-01`, restaurado tras la prueba)

Evidencia cruda: [evidencia_api.json](file:///d:/SGajardo/Google%20Drive/Antigravity/Gr%C3%BAas%20San%20Pablo/Propuesta%20Gesti%C3%B3n%20Operaci%C3%B3n%20Gr%C3%BAas/QA/REQ-1212_Desacople_Aprobacion_Contabilidad_Factura_DEV/evidencia_api.json)

| Caso | Operación Ejecutada | Resultado Esperado | Resultado Real Observado | Estado |
| :--- | :--- | :--- | :--- | :---: |
| **`TC-01`** | Catalina (`id_user=88`) sube DTE `QA-P13-8801` 100% (`$830.000`) | No auto-aprueba (`EN_CONTABILIDAD`, `paso_actual=2`, `id_user_firma_2=NULL`, `registrado_por=88`, semáforo `PENDIENTE_APROBACION_CONTA`) | HTTP `200`, `estado_edp = 'EN_CONTABILIDAD'`, `paso_actual = 2`, `id_user_firma_2 = null`, `registrado_por = 88`, `semaforo_contable = 'PENDIENTE_APROBACION_CONTA'`, `subestado_edp = 'FACTURA_CARGADA_PENDIENTE_APROBACION'` | **PASA** |
| **`TC-02`** | Catalina (`id_user=88`) intenta `firmarPasoEdp(paso=2, FIRMAR)` y `DEVOLVER` | Bloqueo fail-closed HTTP `403` `SEGREGACION_FUNCIONES_CONTA` | Ambas peticiones retornaron HTTP **`403`** con `code: 'SEGREGACION_FUNCIONES_CONTA'` | **PASA** |
| **`TC-03`** | Maritza (`id_user=61`) firma Hito 2 con PIN FES sobre el EDP con DTE cargado + `GET /pdf` | Pasa a `FACTURADO_CONFORME` (`paso_actual=3`, `id_user_firma_2=61`) y PDF HTTP `200` | HTTP `200`, `estado_edp = 'FACTURADO_CONFORME'`, `paso_actual = 3`, `id_user_firma_2 = 61`, `codigo_fes_2 = 'FES-EDP-P2-48-61-MX6L2IDP'`, PDF HTTP `200` (`49.807` bytes) | **PASA** |
| **`TC-04`** | **Orden inverso:** Maritza firma Hito 2 con `0` DTEs $\to$ Catalina sube DTE `QA-P13-8802` 100% | Tras Maritza: `EN_CONTABILIDAD` (`APROBADO_CONTA_PENDIENTE_FACTURA`). Tras Catalina: `FACTURADO_CONFORME` (`paso_actual=3`, `id_user_firma_2=61`) | Maritza HTTP `200` (`EN_CONTABILIDAD`, `subestado = 'APROBADO_CONTA_PENDIENTE_FACTURA'`, `aprobado = true`) $\to$ Catalina HTTP `200` (`FACTURADO_CONFORME`, `paso_actual = 3`, `id_user_firma_2 = 61`) | **PASA** |

---

## 3. Evidencia Visual Chromium (`Catalina Rain` vs `Maritza Seguel`)

1. **Sesión Catalina Rain (`PerspectivaContabilidad.vue`):** [01_catalina_fila_pendiente_aprobacion.png](file:///d:/SGajardo/Google%20Drive/Antigravity/Gr%C3%BAas%20San%20Pablo/Propuesta%20Gesti%C3%B3n%20Operaci%C3%B3n%20Gr%C3%BAas/QA/REQ-1212_Desacople_Aprobacion_Contabilidad_Factura_DEV/01_catalina_fila_pendiente_aprobacion.png)
2. **Sesión Catalina Rain (`ModalCaratulaEDP.vue`):** [02_catalina_caratula_bloqueo_fes.png](file:///d:/SGajardo/Google%20Drive/Antigravity/Gr%C3%BAas%20San%20Pablo/Propuesta%20Gesti%C3%B3n%20Operaci%C3%B3n%20Gr%C3%BAas/QA/REQ-1212_Desacople_Aprobacion_Contabilidad_Factura_DEV/02_catalina_caratula_bloqueo_fes.png)
3. **Sesión Maritza Seguel (`PerspectivaContabilidad.vue`):** [03_maritza_fila_aprobar_fes.png](file:///d:/SGajardo/Google%20Drive/Antigravity/Gr%C3%BAas%20San%20Pablo/Propuesta%20Gesti%C3%B3n%20Operaci%C3%B3n%20Gr%C3%BAas/QA/REQ-1212_Desacople_Aprobacion_Contabilidad_Factura_DEV/03_maritza_fila_aprobar_fes.png)
4. **Sesión Maritza Seguel (`ModalCaratulaEDP.vue`):** [04_maritza_caratula_habilitada_fes.png](file:///d:/SGajardo/Google%20Drive/Antigravity/Gr%C3%BAas%20San%20Pablo/Propuesta%20Gesti%C3%B3n%20Operaci%C3%B3n%20Gr%C3%BAas/QA/REQ-1212_Desacople_Aprobacion_Contabilidad_Factura_DEV/04_maritza_caratula_habilitada_fes.png)
