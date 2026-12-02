# 📋 Bitácora Compacta de Incidentes en Producción (PROD)

> **Propósito:** Memoria técnica liviana de incidentes resueltos en Producción (`sch_leangsp_prod` / `PM2 ID 13`).  
> **Protocolo para Agentes:**
> 1. Al iniciar un chat nuevo de soporte, leer **este archivo primero** antes de explorar el repositorio.
> 2. Al cerrar cualquier incidente en PROD, **agregar 1 fila** a esta tabla para mantener el historial al día y poder descartar el chat sin perder contexto.

---

### ⚡ Referencia Rápida de Entorno (PROD vs DEV)
* **PROD:** `PM2 ID 13` (`lean-services-gsp-prod`) · Puerto `3016` · Esquema `sch_leangsp_prod` · Ruta `/home/nodeadmin/proyectos/lean-services-gsp-prod/`
* **DEV:** `PM2 ID 10` (`lean-services-gsp`) · Puerto `3010` · Esquema `sch_leangsp` · Ruta `/home/nodeadmin/proyectos/lean-services-gsp-dev/`
* **Usuarios Clave:** Yiara Mendoza (`id_user = 65`), Wilson Navarrete (`id_user = 64`), Ernesto Ríos (`id_user = 9`), Claudio Gallardo (`id_user = 62`).

---

| Fecha | Caso / OT | Síntoma | Causa Raíz | Solución Aplicada (Archivo / BD) | Estado |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `30/11` | `GSP-2611-00004` (`id=33`), `GSP-2611-00007` (`id=36`) — METTCO | Proyectos activos en faena aparecían en Columna 6 (*Finalizado / Contabilidad*) | `proyectoModel.js` (`getProyectos`) infería estado `6` solo por existir borrador ITS (`its.id_its IS NOT NULL`) | Restringido a `estado_its IN ('CONCLUIDO', 'APROBADO')` y retorno con `fecha_llegada_patio IS NOT NULL` ([CASO-20261130-01](file:///d:/SGajardo/Google%20Drive/Antigravity/Grúas%20San%20Pablo/Propuesta%20Gestión%20Operación%20Grúas/Soporte/CASO-20261130-01_Paso_Prematuro_Terminado_Mettco_0004_0007.md)) | ✅ Resuelto |
| `30/11` | `GSP-2611-00007` (`id=36`), Report `#159` (Día 14, `20/11`) | Figuraba Claudio Gallardo (`62`) en vez de Ernesto Ríos (`9`), bloqueado por `EDP #23` | Operador mal asignado al cierre; candado EDP impedía editar desde UI | Datafix en `tedp_reporte_avance` (`id_user_operador=9`), `tits_costo_operacional` (`id_personal=9`) y regenerado PDF `id_doc=2875` ([CASO-20261130-02](file:///d:/SGajardo/Google%20Drive/Antigravity/Grúas%20San%20Pablo/Propuesta%20Gestión%20Operación%20Grúas/Soporte/CASO-20261130-02_Datafix_Report_159_Operador_Claudio_Gallardo_A_Ernesto_Rios_OT_00007.md)) | ✅ Resuelto |
| `30/11` | `GSP-2611-00028` (`id=74`) — Maesja | Yiara firmó Paso 1 (`EDP #26`), pero Comercial no veía la OT en Pipeline EDP | `reportDiarioController.js:2403` (`getPendientesAnalista`) tenía `LIMIT 50`; OT 74 estaba en posición 61 | Elevado límite de `50` a `300` en `reportDiarioController.js` (PROD `PM2 13` y DEV `PM2 10`) | ✅ Resuelto |
| `01/12` | `GSP-2611-00007` (`id=36`), Report `#190` (Día 18, `25/11`) | Cerrado por defecto (`9h`, Claudio Gallardo), sin foto física y bloqueado por `EDP #23` (DTE `14740`) | Cierre automático `TOPE_TURNO_12H` previo a entrega de talonario físico `N° 0138216` | Imagen subida a `LG-Storage` (`id_doc=2922`), normalizado a `10h` (`08:30-19:30`, `1h` colación, Ernesto Ríos `9`), PDF regenerado (`id_doc_pdf=2923`) sin alterar `EDP #23` / DTE `14740` | ✅ Resuelto |
| `01/12` | `GSP-2611-1830-001` (`id=27`) — Inarco | Error `nginx 50x` (timeout 504) al abrir `/api/operaciones/edp/proyecto/27/pdf` | `edpPdfService.js:862` compilaba los 26 reports secuencialmente con Chromium/wkhtmltopdf (>60s) | Paralelizada compilación de reports en lotes de 5 (`BATCH_SIZE = 5`) en `edpPdfService.js` | ✅ Resuelto |
| `01/12` | Contabilidad (4 casos): `00006`, `1830-001`, `00004`, `00047` | `Monto Cotizado` inflado (`$383M` / `$12B` / `$10B`) y `EDP #13` (`00047`) con cabecera `$61.88M` vs DTE `$4.36M` | `estadoPagoController.js:4500` multiplicaba bolsas mensuales por `dias`; `id_edp=13` tenía cabecera desactualizada | Unificado cálculo a `calcularSubtotalNodo` (`motorValorizacionService.js`), datafix exclusivo en `id_edp=13` (`$4.360.000`, `Saldo $0`) y agregada col `es_reporte_interno` en PROD | ✅ Resuelto |
| `01/12` | Emisión de Corte Parcial EDP (`emitirCorteEdp`) | `Error al emitir corte EDP: transacción abortada, las órdenes serán ignoradas...` | `estadoPagoController.js:522` pasaba `client` (dentro de `BEGIN`) a `calcularLiquidacionProyecto`, cuyos `try/catch` internos abortaban la tx de PostgreSQL | Cambiado a `calcularLiquidacionProyecto(idProy, db, ...)` (pool de solo lectura fuera de `BEGIN...COMMIT`) | ✅ Resuelto |
