# CASO-20261123-01: Error 500 al Generar PDF de Anexo de Contrato por Colisión de Secuencia en Tipos de Certificado RH

---

## 1. Ficha del Incidente

- **ID del Caso:** `CASO-20261123-01`
- **Fecha / Hora:** 2026-11-23 12:00 CLT
- **Operador / Usuario Afectado:** Jefatura Contabilidad & Recursos Humanos (`_id_empresa = 9`)
- **Negocio / OT:** Emisión y Registro de Anexos de Contrato de Trabajo (Cambio de Obra) en EDP / RH
- **Equipo Involucrado:** No Aplica (Módulo Documental RH)
- **Ambiente:** Producción (`sch_leangsp_prod`) y Desarrollo (`sch_leangsp`)
- **Severidad:** Alta (Bloqueo en la generación y descarga de Anexos de Contrato de Trabajo)
- **Estado:** `RESUELTO Y ALINEADO EN PROD Y DEV (Cero Parches)`

---

## 2. Síntoma Reportado por Terreno / Usuario

Al pulsar «Generar Anexo de Contrato» en la consola web de Contabilidad / Recursos Humanos, la interfaz capturó un fallo y arrojó en la consola del navegador:
```text
POST https://servidor.leanglobal.cl/lg-gsp-prod/api/operaciones/edp/anexos-contrato?_id_empresa=9 500 (Internal Server Error)
[PerspectivaContabilidad] Error generando anexo RH
```

La respuesta cruda del servidor en la pestaña Network de DevTools indicó:
```json
{
  "success": false,
  "message": "Error al generar el Anexo de Contrato de Trabajo",
  "error": "llave duplicada viola restricción de unicidad «tsec_tipos_certificado_persona_pkey»"
}
```

---

## 3. Diagnóstico Técnico & Evidencia Empírica

1. **Inspección de Endpoint Backend:**
   En `ejecucion/backend_remoto/src/controllers/estadoPagoController.js`, la función `generarAnexoContratoTrabajo` invoca en su inicio:
   ```javascript
   const idTipoCert = await asegurarTipoCertificadoAnexoObra(db);
   ```
   Dicha función busca si existe un tipo de certificado cuyo nombre coincida con `%ANEXO%CAMBIO DE OBRA%`. Al no existir en la base de datos de producción, procedía a insertarlo:
   ```sql
   INSERT INTO tsec_tipos_certificado_persona (nombre_tipo, obligatorio, es_empresa_dependiente)
   VALUES ('Anexo de Contrato de Trabajo (Cambio de Obra)', false, true)
   RETURNING id_tipo_certificado_persona;
   ```

2. **Auditoría SQL en PostgreSQL (`sch_leangsp_prod`):**
   Al auditar la tabla y su secuencia asociada:
   ```sql
   SELECT MAX(id_tipo_certificado_persona) FROM sch_leangsp_prod.tsec_tipos_certificado_persona;
   -- Resultado: 52

   SELECT last_value, is_called 
   FROM sch_leangsp_prod.tsec_tipos_certificado_persona_id_tipo_certificado_persona_seq;
   -- Resultado: last_value = 3, is_called = true
   ```

3. **Causa del Fallo:**
   Debido a inserciones históricas con claves primarias explícitas provenientes de migraciones o scripts iniciales, la tabla tenía IDs hasta el `52`. Sin embargo, la secuencia automática de PostgreSQL había quedado congelada en `3`.
   Al ejecutar el `INSERT` sin especificar ID, `nextval()` generó el valor `4`, el cual ya pertenecía al registro existente `"Examen Psicotécnico PST"`, disparando el error `23505` (violación de clave primaria).

---

## 4. Causa Raíz de Arquitectura (Software / BD)

- **Desalineación de Secuencias Relacionales:**
  Las tablas maestras pobladas mediante semillas SQL con IDs estáticos provocan desfasajes entre el valor interno del generador de secuencia (`pg_class` relkind = `'S'`) y el verdadero `MAX(columna_id)`.
- **Riesgo Sistémico:**
  Si no se sanean en bloque todas las secuencias del esquema, cualquier inserción posterior en tablas asociadas como `tsec_certificados_persona`, `tfmg_file` o `tedp_reporte_avance` provocaría el mismo error 500 en cascada.

---

## 5. Plan de Mitigación y Resolución (Resolución de Fondo / Cero Parches)

Conforme a la regla canónica de **Resolución de Fondo y Prohibición Absoluta de Parches de Síntoma**, no se modificó el código para forzar un ID arbitrario. En su lugar, se diseñó e implementó un procedimiento almacenado dinámico en PostgreSQL para auditar y resincronizar la totalidad de las secuencias desalineadas:

```sql
CREATE OR REPLACE FUNCTION pg_temp.resync_schema_sequences(target_schema text) RETURNS void AS $func$
DECLARE
  rec RECORD;
  max_val BIGINT;
  seq_val BIGINT;
  cnt_fixed INT := 0;
BEGIN
  FOR rec IN
    SELECT 
      s.relname AS seq_name,
      t.relname AS table_name,
      a.attname AS column_name
    FROM pg_class s
    JOIN pg_depend d ON d.objid = s.oid AND d.classid = 'pg_class'::regclass AND d.deptype = 'a'
    JOIN pg_class t ON t.oid = d.refobjid
    JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = d.refobjsubid
    JOIN pg_namespace n ON n.oid = s.relnamespace
    WHERE s.relkind = 'S' AND n.nspname = target_schema
    ORDER BY s.relname
  LOOP
    EXECUTE format('SELECT COALESCE(MAX(%I), 0) FROM %I.%I', rec.column_name, target_schema, rec.table_name) INTO max_val;
    EXECUTE format('SELECT last_value FROM %I.%I', target_schema, rec.seq_name) INTO seq_val;

    IF seq_val <= max_val THEN
      PERFORM setval(format('%I.%I', target_schema, rec.seq_name), max_val + 1, false);
      cnt_fixed := cnt_fixed + 1;
    END IF;
  END LOOP;
  RAISE NOTICE 'TOTAL SECUENCIAS SINCRONIZADAS EN %: %', target_schema, cnt_fixed;
END;
$func$ LANGUAGE plpgsql;

SELECT pg_temp.resync_schema_sequences('sch_leangsp_prod');
SELECT pg_temp.resync_schema_sequences('sch_leangsp');
```

### Resultados de la Ejecución:
- **`sch_leangsp_prod` (Producción):** **59 secuencias resincronizadas**, incluyendo:
  - `tsec_tipos_certificado_persona`: sincronizada a `53`.
  - `tsec_certificados_persona`: sincronizada a `870`.
  - `tfmg_file`: sincronizada a `2555`.
  - `tedp_reporte_avance`: sincronizada a `169`.
  - `tequ_categoria`: sincronizada a `152`.
  - `tequ_equipo`: sincronizada a `143`.
- **`sch_leangsp` (Desarrollo):** **59 secuencias resincronizadas** de forma idéntica.

---

## 6. Protocolo de Respuesta y Guía al Usuario

El generador de secuencias en base de datos ya se encuentra totalmente regularizado y sincronizado por encima de los IDs máximos existentes.
El usuario puede pulsar nuevamente «Generar Anexo de Contrato» en la consola web de Contabilidad / RH; la creación del tipo documental y la generación del PDF se completará limpiamente sin errores 500.

---

## 7. Lecciones Aprendidas y Acciones Preventivas

1. **Protocolo en Ingestas y Migraciones con ID Explícito:**
   Cada script de migración, seeder o restauración SQL que asigne claves primarias explícitas debe finalizar obligatoriamente con la recalibración de su secuencia mediante `setval(..., (SELECT MAX(id) FROM tabla) + 1, false)`.
2. **Auditoría Preventiva Periódica:**
   Se incorporará esta función de resincronización en las rutinas de mantenimiento preventivo para blindar la base de datos ante cualquier desfase histórico residual.
