// FASE 2: genera SQL de carga (backfill) de tpry_rel_persona.id_equipo SOLO para filas OK del dry-run.
// Idempotente: WHERE id_equipo IS NULL + verificacion de que la fila sigue siendo la misma persona/proyecto.
// Uso: node fase2_generar_backfill.cjs <schema>   (sch_leangsp para DEV, sch_leangsp_prod para PROD)
const fs = require('fs'); const path = require('path');
const schema = process.argv[2];
if (!['sch_leangsp', 'sch_leangsp_prod'].includes(schema)) { console.error('schema invalido'); process.exit(1); }
const d = JSON.parse(fs.readFileSync(path.join(__dirname, '../saneamiento_prod/dryrun_rel_persona.json'), 'utf8'));
const ok = d.rows.filter(r => r.estado === 'OK' && r.propuesto && r.id_equipo_actual == null);
const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
const bak = `${schema}._bak_${stamp}_rel_persona_pre_backfill`;
let sql = `-- Backfill id_equipo en tpry_rel_persona (${ok.length} filas con evidencia Report/OT) - generado ${new Date().toISOString()}
\\set ON_ERROR_STOP on
BEGIN;
CREATE TABLE IF NOT EXISTS ${bak} AS SELECT * FROM ${schema}.tpry_rel_persona;
SELECT 'respaldo' AS paso, count(*) FROM ${bak};
CREATE TEMP TABLE _bf (id_rel_persona int, id_proyecto int, id_user int, id_equipo int, fuente text) ON COMMIT DROP;
INSERT INTO _bf VALUES
${ok.map(r => `  (${r.id_rel_persona}, ${r.id_proyecto}, ${r.id_user}, ${r.propuesto}, '${r.fuente}')`).join(',\n')};
-- Validacion: el equipo debe estar asignado al proyecto en tpry_rel_equipo
DO $$ DECLARE n int; BEGIN
  SELECT count(*) INTO n FROM _bf b WHERE NOT EXISTS (SELECT 1 FROM ${schema}.tpry_rel_equipo re WHERE re.id_proyecto=b.id_proyecto AND re.id_equipo=b.id_equipo);
  IF n > 0 THEN RAISE EXCEPTION 'Abortado: % filas con equipo no asignado al proyecto', n; END IF;
END $$;
WITH upd AS (
  UPDATE ${schema}.tpry_rel_persona rp
     SET id_equipo = b.id_equipo,
         fecha_actualizacion = NOW(),
         json_field = COALESCE(rp.json_field, '{}'::jsonb) || jsonb_build_object('backfill_id_equipo', jsonb_build_object('fuente', b.fuente, 'fecha', NOW()::text, 'lote', '${stamp}'))
    FROM _bf b
   WHERE rp.id_rel_persona = b.id_rel_persona AND rp.id_proyecto = b.id_proyecto AND rp.id_user = b.id_user
     AND rp.id_equipo IS NULL
  RETURNING rp.id_rel_persona)
SELECT 'actualizadas' AS paso, count(*) FROM upd;
SELECT 'omitidas (ya tenian equipo o cambiaron)' AS paso, count(*) FROM _bf b JOIN ${schema}.tpry_rel_persona rp ON rp.id_rel_persona=b.id_rel_persona WHERE rp.id_equipo IS DISTINCT FROM b.id_equipo;
SELECT 'nulos restantes' AS paso, count(*) FROM ${schema}.tpry_rel_persona WHERE id_equipo IS NULL;
COMMIT;
`;
const rollback = `-- ROLLBACK del backfill ${stamp}: restaura id_equipo previo solo en filas marcadas por este lote
\\set ON_ERROR_STOP on
BEGIN;
UPDATE ${schema}.tpry_rel_persona rp SET id_equipo = b.id_equipo, json_field = rp.json_field - 'backfill_id_equipo'
  FROM ${bak} b WHERE rp.id_rel_persona = b.id_rel_persona AND rp.json_field->'backfill_id_equipo'->>'lote' = '${stamp}';
SELECT 'nulos tras rollback' AS paso, count(*) FROM ${schema}.tpry_rel_persona WHERE id_equipo IS NULL;
COMMIT;
`;
const out = path.join(__dirname, '../saneamiento_prod');
fs.writeFileSync(path.join(out, `backfill_${schema}_${stamp}.sql`), sql);
fs.writeFileSync(path.join(out, `rollback_backfill_${schema}_${stamp}.sql`), rollback);
console.log(`OK ${ok.length} filas -> backfill_${schema}_${stamp}.sql (+ rollback)`);
