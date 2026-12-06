# CASO-20261127-02: Fallo de Simulación Financiera EDP en Caso Royal Rental 0001 por Ruta Faltante en PROD y ReferenceError en DEV

---

## 1. Ficha del Incidente

- **ID del Caso:** `CASO-20261127-02`
- **Fecha / Hora:** 2026-11-27 10:30 CLT
- **Usuario Afectado:** Administración, Control de Gestión y Comercial (Maritza Seguel / Yiara Mendoza / Jorge).
- **Negocio / OT:** OT `RYL-2611-00001` (`id_proyecto = 48`, "obra salfa recabarren", Empresa Emisora: Royal Rental Ltda., `id_empresa = 11`).
- **Módulos Involucrados:** Carátula de Estado de Pago (Modal Emitir Corte EDP), Perspectiva Contabilidad y Motor de Conciliación (`motorValorizacionService.js`).
- **Ambiente:** Producción (`PROD`) y Desarrollo (`DEV`).
- **Severidad:** Alta (Imposibilidad de previsualizar y simular cortes de Estado de Pago en PROD).
- **Estado:** `RESUELTO Y DESPLEGADO EN PROD Y DEV` (Backend `v2.0.6`).

---

## 2. Síntoma Reportado por el Usuario

El usuario reportó un incidente al intentar simular la facturación del negocio `RYL-2611-00001` ("Caso 0001 de Royal"):
> *"Incidente en prod: intentamos simular la facturación del caso 0001 de royal en dev para simularla, pero nos arroja este error. Diagnosticar, reparar en dev y si funciona promover a prod."*

Al intentar abrir las opciones de corte en la Carátula EDP para proyectar los montos de cobro del primer report diario validado de la faena, el sistema devolvía error en pantalla y no cargaba las opciones `PARCIAL_AVANCE`, `CIERRE_MENSUAL` ni `TERMINO_ANTICIPADO`.

---

## 3. Diagnóstico Técnico & Evidencia Empírica

1. **Inspección en Producción (PM2 Proceso 13 - `lean-services-gsp-prod`):**
   - Al ejecutar una llamada de prueba hacia el endpoint que consume el frontend (`POST /api/operaciones/report/edp/simular-opciones`), el servidor retornó un error HTTP 404:
     ```text
     Cannot POST /api/operaciones/report/edp/simular-opciones
     ```
   - Al revisar `src/routes/reportDiarioRoutes.js` en PROD, se constató que la ruta `/edp/simular-opciones` **no había sido declarada** en Producción, a pesar de que el controlador (`reportDiarioController.simularOpcionesCorte`) sí estaba implementado.

2. **Inspección en Desarrollo (PM2 Proceso 10 - `lean-services-gsp`):**
   - En el log de errores de DEV (`/home/nodeadmin/.pm2/logs/lean-services-gsp-error.log`), se halló la siguiente traza:
     ```text
     [EDP Simular Opciones] Error: ReferenceError: devengadoFlete is not defined
         at /home/nodeadmin/proyectos/lean-services-gsp/src/services/motorValorizacionService.js:1497:54
         at Array.forEach (<anonymous>)
         at conciliarEdpProyectoCanonica (/home/nodeadmin/proyectos/lean-services-gsp/src/services/motorValorizacionService.js:1282:21)
         at calcularLiquidacionProyecto (/home/nodeadmin/proyectos/lean-services-gsp/src/services/motorValorizacionService.js:1948:24)
         at async simularOpcionesCorte (/home/nodeadmin/proyectos/lean-services-gsp/src/controllers/reportDiarioController.js:3881:55)
     ```
   - La variable `devengadoFlete` estaba declarada con `let` dentro del bloque condicional `if (esTraslado)`, por lo que al iterar las líneas de equipo (arriendo de grúa) se producía un `ReferenceError` al intentar evaluar `devengadoFlete === 0` fuera de alcance.

3. **Hallazgo Adicional en `reportDiarioController.js`:**
   - En la función `rectificarTripulacionProyecto` (líneas 4660 a 4830), se detectaron 7 invocaciones a `pool.query` cuando el cliente de PostgreSQL importado en el módulo es `db`, provocando `ReferenceError: pool is not defined` cada vez que el Comercial reasignaba tripulaciones desde el CRM.

---

## 4. Causa Raíz de Arquitectura

1. **Desfase de Despliegue de Rutas entre Ambientes:**
   La ruta `/edp/simular-opciones` correspondiente a la especificación de simulación en vivo de EDP (SPEC-139 / REQ-1190) fue agregada en el archivo de rutas de DEV, pero no se incluyó en el checkpoint de sincronización hacia `reportDiarioRoutes.js` de PROD.
2. **Scoping Estricto de Variables en Conciliación Canónica:**
   En `motorValorizacionService.js`, la evaluación de exclusión discrecional de flete (`incluirTraslado === false`) referenciaba la variable `devengadoFlete` en lugar del subtotal calculado general `sub === 0`.
3. **Invocación a Instancia no Declarada (`pool` vs `db`):**
   El controlador `reportDiarioController.js` requería `../config/dbConfig` bajo el identificador `db`, pero el método `rectificarTripulacionProyecto` intentaba invocar `pool.query`.

---

## 5. Plan de Mitigación y Resolución

1. **Sincronización de Rutas en `reportDiarioRoutes.js` (DEV y PROD):**
   Se agregaron las rutas canónicas faltantes:
   ```javascript
   // 4.2 Anular report diario y reenumerar correlativos 1..N (SPEC-142)
   router.post('/:id/anular', reportDiarioController.anularReportDiario);

   // 5.1 Simulación rápida de opciones de corte EDP (SPEC-139 / REQ-1190)
   router.post('/edp/simular-opciones', reportDiarioController.simularOpcionesCorte);
   ```

2. **Aislamiento y Alcance Limpio en `motorValorizacionService.js`:**
   Se aseguró la condición canónica sin dependencias de variables de bloque:
   ```javascript
   if (esTraslado && (incluirTraslado === false || sub === 0) && lineasFiltradas.length > 1) {
     return;
   }
   ```

3. **Corrección de Referencias de BD en `reportDiarioController.js`:**
   Se corrigieron todas las llamadas `pool.query` $\rightarrow$ `db.query` y se ajustaron los nombres relacionales correctos de las tablas (`tequ_equipo`, `tpar_empresas`, `id_reporte_avance`).

4. **Reinicio de Procesos en PM2:**
   - DEV: `pm2 restart 10`
   - PROD: `pm2 restart 13`

---

## 6. Verificación Empírica y Pruebas Deterministas

Se ejecutó la prueba matemática y de integración real para el proyecto 48 (`RYL-2611-00001`) tanto en DEV como en PROD:

### Prueba en DEV (Puerto Local 3006):
```bash
curl -s -X POST http://127.0.0.1:3006/api/operaciones/report/edp/simular-opciones \
  -H "Content-Type: application/json" \
  -d '{"id_proyecto": 48, "reportes_ids": [35], "incluir_traslado": true}'
```
**Resultado:** `HTTP 200 OK`
```json
{
  "success": true,
  "id_proyecto": 48,
  "total_reportes_evaluados": 1,
  "data": {
    "PARCIAL_AVANCE": {
      "monto_subtotal": 1780000,
      "monto_neto": 1780000,
      "monto_iva": 338200,
      "monto_total": 2118200,
      "total_horas": 9,
      "modalidad": "VALOR_FIJO"
    },
    "CIERRE_MENSUAL": {
      "monto_subtotal": 1780000,
      "monto_neto": 1780000,
      "monto_iva": 338200,
      "monto_total": 2118200,
      "total_horas": 9,
      "modalidad": "VALOR_FIJO"
    },
    "TERMINO_ANTICIPADO": {
      "monto_subtotal": 1780000,
      "monto_neto": 1780000,
      "monto_iva": 338200,
      "monto_total": 2118200,
      "total_horas": 9,
      "modalidad": "VALOR_FIJO"
    }
  }
}
```

### Prueba en PROD (Gateway Público HTTPS):
```bash
curl -s -X POST https://servidor.leanglobal.cl/lg-gsp-prod/api/operaciones/report/edp/simular-opciones \
  -H "Content-Type: application/json" \
  -d '{"id_proyecto": 48, "incluir_traslado": true}'
```
**Resultado:** `HTTP 200 OK`
- Respuesta idéntica con cálculo exacto de `$1.780.000 neto` / `$2.118.200 bruto`.
- Cero errores nuevos en `/home/nodeadmin/.pm2/logs/lean-services-gsp-prod-error.log`.

---

## 7. Lecciones Aprendidas & Acciones Preventivas

1. **Auditoría de Rutas Previa a Despliegue de Frontend:**
   Cualquier endpoint que sea consumido por un nuevo modal o componente en el frontend (como `simular-opciones` en `GestorOportunidades.vue`) debe tener su ruta expuesta y auditada mediante `diff` entre DEV y PROD antes de dar por cerrada la característica.
2. **Convención Estricta de Instancias de BD:**
   En todo el backend de `lean-services-gsp`, la conexión compartida a PostgreSQL se importa bajo `const db = require('../config/dbConfig');`. Queda prohibido el uso de la variable residual `pool` no instanciada.
