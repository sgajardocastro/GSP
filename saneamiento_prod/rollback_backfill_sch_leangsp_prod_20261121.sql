-- ROLLBACK del backfill 20261121: restaura id_equipo previo solo en filas marcadas por este lote
\set ON_ERROR_STOP on
BEGIN;
UPDATE sch_leangsp_prod.tpry_rel_persona rp SET id_equipo = b.id_equipo, json_field = rp.json_field - 'backfill_id_equipo'
  FROM sch_leangsp_prod._bak_20261121_rel_persona_pre_backfill b WHERE rp.id_rel_persona = b.id_rel_persona AND rp.json_field->'backfill_id_equipo'->>'lote' = '20261121';
SELECT 'nulos tras rollback' AS paso, count(*) FROM sch_leangsp_prod.tpry_rel_persona WHERE id_equipo IS NULL;
COMMIT;
