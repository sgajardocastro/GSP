# 🛠️ CASO-20261130-02: Regularización Atómica (Datafix) Report Diario #159 - Cambio de Operador Claudio Gallardo a Ernesto Ríos en OT GSP-2611-00007

---

## 1. Ficha del Incidente

- **ID del Caso:** `CASO-20261130-02`
- **Fecha / Hora:** 2026-11-30 12:15 CLT
- **Operador Original (Erróneo):** Claudio Alexi Gallardo Valenzuela (`id_user: 62`, RUT `15858688-K`)
- **Operador Efectivo (Real):** Ernesto Israel Ríos Contreras (`id_user: 9`, RUT `12791404-4`)
- **Negocio / OT:** `GSP-2611-00007` (`id_proyecto: 36`, METTCO SPA, Planta Ferrero - Fundo Caracas)
- **Equipo Involucrado:** Camión Pluma Volkswagen Constellation 32.360 DC 4580 MM AZ12 8X4 (`TRPS.20-8`, `id_equipo: 57`)
- **Reporte Afectado:** Reporte Diario Día 14 (`id_reporte_avance: 159`, folio `REP-GSP-2611-00007-D14`, fecha faena: `20-11-2026`)
- **EDP Vinculado:** `EDP-GSP-2611-00007-1` (`id_edp: 23`, Estado de Pago Parcial Hito 1)
- **Ambiente:** Producción (`PROD`) y sincronizado en Desarrollo (`DEV`)
- **Severidad:** Alta (Bloqueo por candado comercial EDP en documento tributable/operacional ya firmado)
- **Estado:** `RESUELTO Y VERIFICADO AL 100% (DB, PDF Y COSTOS OPERACIONALES ITS)`

---

## 2. Síntoma Reportado por Terreno / Jefatura

Jefatura de Operaciones y Control de Gestión solicitaron asistencia técnica inmediata indicando:
> *"Sergio favor tu ayuda con este caso, el report de la OT GSP-2611-00007 del día 20/11 aparece Claudio Gallardo y debería aparecer Ernesto Ríos, no nos deja modificarlo ya que ya esta firmado el report e incorporado en un EDP parcial, favor tu ayuda con un datafix, se requiere que todos los documentos enlazados ese día figure Ernesto Ríos."*

En la interfaz de usuario de la Torre de Control (`VisorReportDiarioModal.vue`), el reporte figuraba con el candado comercial activo:
> *"Candado Comercial EDP Activo: Este reporte diario se encuentra liquidado en EDP-GSP-2611-00007-1. Sus horas facturables, fecha y PDF al mandante están protegidos."*
Esto deshabilitaba el botón `Editar Datos Terreno`, impidiendo cualquier corrección manual desde la interfaz de usuario.

---

## 3. Diagnóstico Técnico & Evidencia Empírica

1. **Estado en Base de Datos PostgreSQL (`sch_leangsp_prod`):**
   - Tabla `tedp_reporte_avance` (`id_reporte_avance = 159`):
     - `id_user_operador = 62` (Claudio Gallardo).
     - `ajustes_analista->'liquidacion_personal_dia'->'id_user_operador' = 62`.
     - `ajustes_analista->'liquidacion_personal_dia'->'operador_nombre' = 'Claudio  Gallardo'`.
     - `id_doc_pdf = 2865` (apuntaba al PDF antiguo generado con el nombre de Claudio Gallardo).
     - `id_edp = 23` (asociado al estado de pago parcial vigente).

2. **Impacto en Costos Operacionales ITS (`tits_costo_operacional`):**
   - Al haberse liquidado el día 14, el sistema había devengado los costos de personal en el Informe de Término de Servicio (ITS):
     - Ítem ID `2653`: Tipo `COSTO_HORA_OPERADOR`, monto `$29.750`, imputado a `id_personal = 62` (`CLAUDIO  GALLARDO`).
     - Ítem ID `2638`: Tipo `ALIMENTACION`, monto `$8.000`, imputado a `id_personal = 62` (`CLAUDIO  GALLARDO`).
   - Mantener esto distorsionaba la liquidación de remuneraciones, viáticos e incentivos de ambos trabajadores.

3. **Archivo PDF Físico Almacenado:**
   - La ruta física en el servidor `/u05/LeanDocs/GSP/prod/reports/2026/11/Report_Diario_OT_GSP-2611-00007_D15_1795277457084.pdf` contenía embebido el nombre "Claudio Alexi GALLARDO".

---

## 4. Plan de Mitigación y Ejecución del Datafix

Conforme a la regla de gobernanza y respaldo previo instruida por el usuario:

### Paso 1: Respaldo Completo de Tablas y Archivo Físico
- **Respaldo de BD:**
  ```sql
  CREATE TABLE sch_leangsp_prod.bak_rep159_reporte_avance_final AS 
  SELECT * FROM sch_leangsp_prod.tedp_reporte_avance WHERE id_reporte_avance = 159;

  CREATE TABLE sch_leangsp_prod.bak_rep159_costo_operacional_final AS 
  SELECT * FROM sch_leangsp_prod.tits_costo_operacional 
  WHERE id_its = 23 AND fecha_gasto = '2026-11-20' AND id_personal = 62;
  ```
- **Respaldo Físico del PDF:**
  Copiado a `/u05/LeanDocs/GSP/prod/reports/2026/11/Report_Diario_OT_GSP-2611-00007_D15_1795277457084.pdf.bak_1796051662433`.

### Paso 2: Actualización Atómica en PostgreSQL (PROD y DEV)
Se aplicó la transacción SQL:
```sql
BEGIN;

-- 1. Actualizar Operador en Reporte Diario y JSON de liquidación analista
UPDATE sch_leangsp_prod.tedp_reporte_avance 
SET 
  id_user_operador = 9,
  id_doc_pdf = NULL,
  ajustes_analista = jsonb_set(
    jsonb_set(
      COALESCE(ajustes_analista, '{}'::jsonb),
      '{liquidacion_personal_dia,id_user_operador}',
      '9'::jsonb,
      true
    ),
    '{liquidacion_personal_dia,operador_nombre}',
    '"Ernesto  Rios"'::jsonb,
    true
  )
WHERE id_reporte_avance = 159;

-- 2. Regularizar Costos Operacionales en ITS (Remuneraciones y Viáticos)
UPDATE sch_leangsp_prod.tits_costo_operacional
SET 
  id_personal = 9,
  nombre_personal = 'ERNESTO  RIOS'
WHERE id_its = 23 
  AND fecha_gasto = '2026-11-20' 
  AND id_personal = 62;

COMMIT;
```

### Paso 3: Regeneración y Certificación del PDF Oficial
- Se limpió el caché forzando `id_doc_pdf = NULL`.
- Se disparó la regeneración server-side mediante el endpoint oficial:
  `curl -s "http://127.0.0.1:3016/api/operaciones/report/159/pdf"`
- Se generó el nuevo documento `id_doc_pdf = 2875` registrado en `tfmg_file` y enlazado a `tedp_reporte_avance`.

---

## 5. Verificación Empírica & Auditoría Forense

1. **Inspección en Base de Datos:**
   - `id_user_operador`: `9` (Ernesto Israel Ríos Contreras).
   - `operador_nombre_user`: `Ernesto  Rios`.
   - `id_doc_pdf`: `2875`.
   - Costo Ítem 2653 (`COSTO_HORA_OPERADOR`, $29.750): Asignado a `id_personal = 9` (`ERNESTO  RIOS`).
   - Costo Ítem 2638 (`ALIMENTACION`, $8.000): Asignado a `id_personal = 9` (`ERNESTO  RIOS`).

2. **Auditoría Forense del PDF Generado (`pdftotext`):**
   - Búsqueda de coincidencia: `grep -E "Claudio|Gallardo|Ernesto|Rios|Ríos"`:
     - Coincidencia encontrada: **"Ernesto Rios"**.
     - Coincidencia "Claudio Gallardo": **0 resultados**. Erradicado totalmente del documento.

---

## 6. Protocolo de Respuesta al Usuario

> "El datafix para el Reporte Diario #159 (Día 14, 20/11/2026) de la OT `GSP-2611-00007` fue ejecutado y certificado con éxito en Producción.
> 
> 1. **Base de Datos Regularizada:** El operador del reporte fue asignado a Ernesto Israel Ríos Contreras (`id_user: 9`).
> 2. **Costos Operacionales ITS Alineados:** La HH de operador ($29.750) y la asignación de alimentación ($8.000) del día 20/11 en el ITS #23 fueron transferidas formalmente a Ernesto Ríos para no distorsionar el cálculo de viáticos y remuneraciones.
> 3. **PDF Oficial Regenerado:** Se emitió el nuevo PDF oficial (Documento #2875). La extracción forense confirmó que figura Ernesto Ríos en todo el documento.
> 4. **Respaldos de Seguridad:** Se crearon copias de seguridad de las tablas (`bak_rep159_reporte_avance_final` y `bak_rep159_costo_operacional_final`) y del PDF original previo a la modificación."
