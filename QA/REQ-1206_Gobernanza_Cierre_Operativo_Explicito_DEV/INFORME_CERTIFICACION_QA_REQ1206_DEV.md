# INFORME DE CERTIFICACIÓN QA END-TO-END (ZERO-TRUST) — `REQ-1206` (`v2.0.10`)

- **Requerimiento:** `REQ-1206` — *Gobernanza de Cierre Operativo Explícito y Desacoplamiento Administrativo (OT / EDP / ITS / RRHH)*
- **Versión Auditada:** `v2.0.10` (`SPEC-020`, `SPEC-035`, `SPEC-038` v3.3.0, `SPEC-046`, `SPEC-142`)
- **Ambiente Certificado:** **DEV** (`https://servidor.leanglobal.cl/lg-gsp-dev/` · API `http://127.0.0.1:3006` · PM2 ID `10` · PostgreSQL `sch_leangsp`)
- **Fecha / Hora Certificación:** `2026-11-30T15:05:32Z` (`30-Nov-2026 12:05 CL`)
- **Auditor Independiente:** `qa_business_specialist` (Protocolo Zero-Trust)
- **Veredicto Global:** **100% PASA — CERTIFICADO EN DEV (APTO PARA REVISIÓN Y AUTORIZACIÓN DE PASE A PROD)**

---

## 1. Ficha Ejecutiva y Tabla de Casos Testigo Vivos en DEV (Cero Teardown)

Todos los casos testigo provisionados durante la certificación permanecen **vivos y persistidos** en `sch_leangsp` para inspección humana directa en la plataforma DEV:

| Caso | Escenario Certificado (`INV-CIERRE`) | ID OT / Folio | Estado Final BD | Evidencia Clave Verificada | URL Directa DEV |
| :--- | :--- | :---: | :---: | :--- | :--- |
| **Caso 1** | Arriendo Mensual + Retorno de Camión Auxiliar (`INV-CIERRE-01` & `02`) | `160` / `GSP-2611-92139` | **`5`** (`En Ejecución`) | Eq. auxiliar `80` (`LWTZ.16-6`) -> `DISPONIBLE`; Grúa `40` -> `OPERATIVO`; OT sigue en `5` con `ultimo_retorno_equipo` | [Abrir Caso 1](https://servidor.leanglobal.cl/lg-gsp-dev/crm?id_proyecto=160&subtab=reports) |
| **Caso 2** | Fecha Plan Vencida + Cuota Reports Completa + ITS Borrador/Revisión (`INV-CIERRE-02`) | `161` / `GSP-2611-92239` | **`5`** (`En Ejecución`) | `fecha_plan_fin = 2026-11-15` (`< hoy`), `reports = 2 >= duracion_plan (2)`, ITS probado en `BORRADOR` / `EN_REVISION_OPERACIONES` / `EN_REVISION_CONTABILIDAD`, visible en `ots_liquidacion` PMO | [Abrir Caso 2](https://servidor.leanglobal.cl/lg-gsp-dev/crm?id_proyecto=161&subtab=reports) |
| **Caso 3** | Facturación Completa EDP Mensual (`CIERRE_MENSUAL`) + Continuidad OT + Contabilidad & RRHH (`INV-CIERRE-04`) | `162` / `GSP-2611-92339` | **`5`** (`En Ejecución`) | `EDP-162-01` (`id_edp=40`) `FACTURADO_CONFORME`, DTE `99120639`, `cerrar_ot_al_facturar=false`, `0` reports libres (`id_edp IS NULL`), visible en Columna 5 Kanban, Contabilidad, RRHH y PWA | [Abrir Caso 3 (Kanban)](https://servidor.leanglobal.cl/lg-gsp-dev/torre?view=kanban) · [Carátula EDP](https://servidor.leanglobal.cl/lg-gsp-dev/torre?view=pmo&id_proyecto=162&accion=caratula) |
| **Caso 4** | Cierre Operativo Explícito + Bloqueo `409` Jornada Abierta + RBAC Reapertura + Cierre Final (`INV-CIERRE-03`) | `163` / `GSP-2611-92439` | **`6`** (`Cerrada Operativa`) | `409 JORNADAS_ABIERTAS` -> cierre `200` (`Est 6`) -> reapertura `403` / `400` / `200` (`Est 5`) -> cierre final `200` (`Est 6`), Eq. `52` `DISPONIBLE`, viaje `FINALIZADO` | [Abrir Caso 4](https://servidor.leanglobal.cl/lg-gsp-dev/crm?id_proyecto=163&subtab=reports) |

### Indicadores Transversales Verificados

| Indicador | Resultado Medido |
| --- | --- |
| **Salud API DEV (`http://127.0.0.1:3006/api/auth/roles`)** | `HTTP 200 OK` |
| **Saneamiento SQL Previo DEV (`AUDITORIA_SQL_CERO_PARCHES_DEV_PROD.md`)** | `10` OTs revertidas `6/7 -> 5`, `10` flags `retorno_concluido` limpiados (`0` remanentes), `1` OT preservada (`146`), `0` EDPs `CIERRE_MENSUAL` abiertos con `cerrar_ot=true` |
| **Hard Gate BD (`sch_leangsp.tcfg_backlog` / `tcfg_releases`)** | `REQ-1206` = `Implementado` / `v2.0.10` sincronizado |
| **Errores Críticos UI Puppeteer (`pageerror` / `HTTP 5xx`)** | `0` errores JS de página / `0` respuestas HTTP `5xx` (1 recurso `404` no bloqueante en `/vite.svg`) |

---

## 2. Matriz de Cobertura End-to-End (API `127.0.0.1:3006` + Caja Blanca `sch_leangsp`)

| # | Caso / Prueba | Endpoint / Actor Real | Código HTTP | Resultado Esperado vs Obtenido | Veredicto |
| :-: | --- | --- | :---: | --- | :---: |
| 1 | Retorno camión auxiliar `80` (`LWTZ.16-6`) | `POST /api/viajes/vj-qa1206-c1-ret-.../llegada` | `200` | Eq. `80` = `DISPONIBLE`; Grúa `40` = `OPERATIVO`; OT `160` sigue en Estado `5` (`GET /api/proyectos`) | **PASA** |
| 2a | OT con fecha vencida + cuota reports + ITS `BORRADOR` | `GET /api/proyectos` & `GET /api/operaciones/report/pendientes-analista` (Yiara `65`) | `200` | OT `161` retorna `id_proyecto_estado = 5` y aparece en `ots_liquidacion` | **PASA** |
| 2b | OT `161` con ITS `EN_REVISION_OPERACIONES` | `GET /api/proyectos` & `pendientes-analista` | `200` | OT `161` retorna `id_proyecto_estado = 5` y aparece en `ots_liquidacion` | **PASA** |
| 2c | OT `161` con ITS `EN_REVISION_CONTABILIDAD` | `GET /api/proyectos` & `pendientes-analista` | `200` | OT `161` retorna `id_proyecto_estado = 5` y aparece en `ots_liquidacion` | **PASA** |
| 3a | Emisión corte `CIERRE_MENSUAL` sin `cerrar_ot_al_facturar` | `POST /api/operaciones/edp/emitir-corte` (Yiara `65`) | `201` | Crea `EDP-162-01` (`id_edp=40`) con `cerrar_ot_al_facturar = false` por defecto | **PASA** |
| 3b | Firma FES Paso 1 Control de Gestión | `POST /api/operaciones/edp/firmar-paso` (Yiara `65`) | `200` | `FES-EDP-P1-40-65-MX3E7UAG` -> `EN_CONTABILIDAD` (`paso_actual = 2`) | **PASA** |
| 3c | Registro Factura DTE Laudus `#99120639` | `POST /api/operaciones/edp/soporte-documental` (Maritza `61`) | `200` | Inserta DTE en `tedp_factura_dte` para `id_edp=40` ($1.530.000 neto) | **PASA** |
| 3d | Firma FES Paso 2 Contabilidad | `POST /api/operaciones/edp/firmar-paso` (Maritza `61`) | `200` | `estado_edp = 'FACTURADO_CONFORME'`, `0` reports libres, OT `162` **permanece en Estado `5`** | **PASA** |
| 3e | Continuidad Operativa PWA post-facturación | `GET /api/operaciones/report/usuario/pendientes?id_user=8` (Operador `8`) | `200` | OT `162` habilitada en `pendientes` (`dia_a_reportar = 3`) | **PASA** |
| 4a | Bloqueo cierre operativo con jornada `JORNADA_EN_CURSO` | `POST /api/proyectos/163/cerrar-operacion` (Jorge `3`) | `409` | Rechaza con `codigo = 'JORNADAS_ABIERTAS'`; OT `163` permanece en Estado `5` | **PASA** |
| 4b | Cierre operativo explícito tras cerrar jornada | `POST /api/proyectos/163/cerrar-operacion` (Jorge `3`) | `200` | OT `163` -> Estado `6`; `cierre_operativo.cerrado = true`; `rel_eq = FINALIZADO`; Eq `52 = DISPONIBLE`; viaje `FINALIZADO` | **PASA** |
| 4c | Reapertura denegada a Operador sin rol Admin/Jefatura | `POST /api/proyectos/163/reabrir-operacion` (Operador `8`) | `403` | Acceso denegado por RBAC; OT `163` sigue en Estado `6` | **PASA** |
| 4d | Reapertura rechazada con motivo `< 10` caracteres | `POST /api/proyectos/163/reabrir-operacion` (Jorge `3`) | `400` | Rechaza motivo `'corto'` exigiendo mínimo 10 caracteres | **PASA** |
| 4e | Reapertura excepcional válida por Jefatura/Admin | `POST /api/proyectos/163/reabrir-operacion` (Jorge `3`) | `200` | OT `163` vuelve a Estado `5`, `cierre_operativo.cerrado = false`, `historial_reaperturas` con 1 registro, `rel_eq = PROGRAMADO` | **PASA** |
| 4f | Segundo cierre definitivo post-reapertura | `POST /api/proyectos/163/cerrar-operacion` (Jorge `3`) | `200` | OT `163` queda persistida en Estado `6` con traza completa cierre + reapertura + cierre | **PASA** |

---

## 3. Gobernanza, RBAC y Validaciones Negativas (`409` / `403` / `400`)

1. **Guardia Transaccional `JORNADAS_ABIERTAS` (`HTTP 409`):** Al existir el reporte `#311` en estado `JORNADA_EN_CURSO`, `POST /api/proyectos/163/cerrar-operacion` abortó la transición retornando `HTTP 409` (`codigo: "JORNADAS_ABIERTAS"`, `jornadas_abiertas: 1`), preservando `id_proyecto_estado = 5`.
2. **Gobernanza RBAC Reapertura (`HTTP 403`):** El usuario `id_user = 8` (`GSP_EJEC`) recibió `HTTP 403` al invocar `POST /api/proyectos/163/reabrir-operacion`, validando que únicamente roles `[1, 32]` (`Admin` / `GSP_APROB` / Jefatura Operaciones) pueden reabrir una OT cerrada.
3. **Validación Estricta de Motivo (`HTTP 400`):** Con motivo `"corto"` (5 chars), el backend rechazó con `HTTP 400`, forzando justificación auditable $\ge 10$ caracteres persistida en `json_field.ejecucion_v1.historial_reaperturas`.

---

## 4. Cuadratura Financiera Contabilidad (`EDP-162-01`) y Paridad `UI = API = PDF`

Caso Testigo 3 (`OT 162` / `GSP-2611-92339`), 2 jornadas validadas (`2026-11-26` y `2026-11-27`, `08:00` a `18:00`, `1.0` hr colación = `9.0` hrs facturables/día; tarifa `$85.000/hr`):

| Concepto Financiero | Fórmula Teórica | BD (`tedp_estado_pago` & `tedp_factura_dte`) | API (`perspectiva-contabilidad`) | PDF (`GET /api/operaciones/edp/40/pdf`) | Veredicto |
| --- | --- | --- | --- | --- | :---: |
| **Horas Facturables** | $2 \text{ días} \times 9.0 \text{ hrs} = 18.0 \text{ hrs}$ | `18.0` hrs (`dias_liquidados = 2`) | `18.0` hrs | `18.0 HRS BASE + 0.0 HRS EXTRA = 18.0 HRS` | **PASA** |
| **Subtotal Neto** | $18.0 \times \$85.000 = \$1.530.000$ | `$1.530.000` | `$1.530.000` (`monto_facturado_neto`) | `SUBTOTAL NETO A FACTURAR: $ 1.530.000` | **PASA** |
| **IVA (19%)** | $\$1.530.000 \times 0.19 = \$290.700$ | `$290.700` | `$290.700` | `I.V.A. (19%): $ 290.700` | **PASA** |
| **Total Bruto** | $\$1.530.000 + \$290.700 = \$1.820.700$ | `$1.820.700` | `$1.820.700` | `TOTAL GENERAL A FACTURAR (BRUTO): $ 1.820.700` | **PASA** |
| **Folio DTE & Estado** | Factura Laudus `#99120639` | `FACTURADO_CONFORME` (`cerrar_ot_al_facturar=false`) | `facturado=true`, `edp_estado='FACTURADO_CONFORME'` | `Factura DTE Emitida: N° 99120639` | **PASA** |

---

## 5. Cuadratura RRHH (Remuneraciones / Viáticos) Aguas Abajo en Estado 5

Verificación directa sobre `GET http://127.0.0.1:3006/api/operaciones/edp/perspectiva-contabilidad` para `OT 162` (`GSP-2611-92339`), la cual **no posee ITS (`estado_its = 'SIN_ITS'`)** y **permanece en Estado `5`**:

- **`horas_personal.detalle_jornadas`:** Expone **`4`** filas (`2` días × Operador `DANIEL SEPULVEDA` + Rigger `JOSE ESPINOZA`), independientes del cierre de la OT y del ITS:
  - Ejemplo Día 2 (`id_reporte = 292`, `2026-11-27`): `horas_maq = 9`, `valor_hora_operador = $5.000`, `total_operador = $45.000`, `horas_viatico = 9` (`09:00:00` = `18:00 - 08:00 - 1h colación`), `valor_viatico = $8.000`, `estado_reporte = 'VALIDADO_ANALISTA'`, `codigo_fes = 'FES-QA1206-C3D2'`, `factura_nro = '99120639'`.
- **`servicios_sabana.hoja_servicios`:** Expone **`4`** filas completas con `orden = 'GSP-2611-92339'`, `chofer = 'DANIEL SEPULVEDA'`, `rigger = 'JOSE ESPINOZA'`, `"Horas reales": "10:00:00"`, `"Horas Viático": "09:00:00"`, `"Valor Viático": 8000`, `totahxv = 765000`, `facturado = '99120639'`, `esta = 'F'`.

---

## 6. Evidencia de Caja Blanca en Base de Datos (`sch_leangsp`)

```json
{
  "caso1_ot_160": {
    "id_proyecto_estado": 5,
    "ultimo_retorno_equipo": { "id_equipo": 80, "fecha": "2026-11-30T14:58:09.539Z" },
    "estado_auxiliar_80": "DISPONIBLE",
    "estado_grua_principal_40": "OPERATIVO",
    "estado_viaje": "CONCLUIDO"
  },
  "caso2_ot_161": {
    "id_proyecto_estado": 5,
    "fecha_plan_fin": "2026-11-15",
    "duracion_plan": 2,
    "reports_cerrados": 2,
    "estado_its": "BORRADOR"
  },
  "caso3_ot_162": {
    "id_proyecto_estado": 5,
    "id_edp": 40,
    "numero_edp": "EDP-162-01",
    "tipo_emision": "CIERRE_MENSUAL",
    "estado_edp": "FACTURADO_CONFORME",
    "cerrar_ot_al_facturar": false,
    "folio_factura_erp": "99120639",
    "reports_libres": 0,
    "dtes_count": 1
  },
  "caso4_ot_163": {
    "id_proyecto_estado": 6,
    "cierre_operativo": {
      "cerrado": true,
      "fecha_desmovilizacion": "2026-11-30",
      "id_user_cierre": 3,
      "observacion": "Cierre operativo definitivo post-reapertura QA-REQ1206"
    },
    "historial_reaperturas": [
      {
        "fecha": "2026-11-30T14:58:46.439Z",
        "id_user": 3,
        "motivo": "Reapertura excepcional por extensión de faena solicitada por mandante QA-REQ1206"
      }
    ],
    "rel_eq_estado": "FINALIZADO",
    "eq_estado_52": "DISPONIBLE"
  }
}
```

---

## 7. Galería de Evidencia Visual Real (Puppeteer sobre DEV `/lg-gsp-dev/`)

1. **Torre Kanban — Columna 5 (`En Ejecución / Faena`) con OT `162` (`GSP-2611-92339`) activa y píldora `EN FACTURACIÓN MENSUAL` (y OT `163` en Columna `Finalizado`):**  
   ![Torre Columna 5](01_torre_columna5_ot_activa_con_edp_facturado.png)

2. **GestorOportunidades Estado 5 (`GSP-2611-92339`) — Botón `Finalizar Servicio / Desmovilizar` y modal de confirmación abierto:**  
   ![Modal Cerrar Operación](02_gestor_ot_estado5_boton_y_modal_cerrar_operacion.png)

3. **Modal Emisión de Corte EDP (`GSP-2611-92239`) — `2. Cierre Mensual` con casilla *"Cerrar operativamente la OT al facturar..."* desmarcada por defecto:**  
   ![Modal Emitir Corte](03_modal_emitir_corte_switch_desmarcado_default.png)

4. **Carátula EDP (`EDP-162-01` · `GSP-2611-92339`) — Badge `OT ACTIVA EN FAENA (ESTE EDP NO CIERRA LA OPERACIÓN)` + DTE `#99120639` + Firmas FES Hito 1 y Hito 2:**  
   ![Carátula EDP](04_modal_caratula_edp_badge_ot_activa.png)

5. **GestorOportunidades Estado 6 (`GSP-2611-92439`) — Botón `Reabrir Operación (Volver a Faena)` visible y ausencia de botón de cierre:**  
   ![Estado 6 Reabrir](05_gestor_ot_estado6_cerrada_boton_reabrir.png)

---

## 8. Observaciones Zero-Trust Detectadas (Sin Maquillaje)

1. **Observación menor en `proyectoModel.js:3589` (`cerrarOperacionProyecto`):** Al cerrar operativamente una OT, la actualización de `tpry_rel_equipo.estado_real = 'FINALIZADO'` filtra `IN ('PROGRAMADO', 'EN_RUTA', 'EN_FAENA', 'ACTIVO')`. En `sch_leangsp` existen 4 registros legacy con `estado_real = 'CONFIRMADO'` (ej. OT `145`) que no caerían en ese `IN (...)` si se cerraran vía endpoint. No afecta a asignaciones estándar (`PROGRAMADO`, 82 filas), pero se deja consignado para eventual ampliación a `NOT IN ('FINALIZADO', 'CANCELADO', 'REEMPLAZADO')`.
2. **Aclaración visual UI vs BD en Caso Testigo 3:** En la grilla de planificación de `GestorOportunidades.vue` (`GSP-2611-92339`), la cabecera de filtro muestra `Disponibles (8)` por los cupos futuros del plan de `10` días (`cantidad_dias: 10`), mientras que en `tedp_reporte_avance` existen exactamente `2` reportes reales emitidos y **`0` reportes libres (`id_edp IS NULL`)**.
3. **Recurso estático `404` en DEV (`/vite.svg`):** La consola registró `404` sobre `https://servidor.leanglobal.cl/vite.svg` (ícono por defecto), sin impacto funcional (`0` `pageerror`, `0` errores `5xx`).
