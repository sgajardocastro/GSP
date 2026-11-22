-- Backfill id_equipo en tpry_rel_persona (64 filas con evidencia Report/OT) - generado 2026-11-21T23:33:47.794Z
\set ON_ERROR_STOP on
BEGIN;
CREATE TABLE IF NOT EXISTS sch_leangsp_prod._bak_20261121_rel_persona_pre_backfill AS SELECT * FROM sch_leangsp_prod.tpry_rel_persona;
SELECT 'respaldo' AS paso, count(*) FROM sch_leangsp_prod._bak_20261121_rel_persona_pre_backfill;
CREATE TEMP TABLE _bf (id_rel_persona int, id_proyecto int, id_user int, id_equipo int, fuente text) ON COMMIT DROP;
INSERT INTO _bf VALUES
  (1, 27, 24, 38, 'REPORT'),
  (15, 27, 91, 38, 'REPORT'),
  (12, 28, 96, 89, 'REPORT'),
  (9, 30, 94, 39, 'REPORT'),
  (22, 32, 49, 45, 'REPORT'),
  (23, 32, 13, 45, 'REPORT'),
  (7, 34, 93, 58, 'REPORT'),
  (8, 34, 62, 75, 'OT_PDF'),
  (21, 34, 44, 58, 'REPORT'),
  (3, 35, 100, 42, 'REPORT'),
  (4, 35, 21, 42, 'REPORT'),
  (19, 36, 9, 57, 'REPORT'),
  (16, 40, 98, 89, 'OT_PDF'),
  (20, 43, 45, 35, 'REPORT'),
  (26, 44, 33, 39, 'REPORT'),
  (27, 44, 38, 39, 'REPORT'),
  (29, 48, 93, 140, 'REPORT'),
  (30, 49, 93, 75, 'REPORT'),
  (31, 50, 32, 82, 'OT_PDF'),
  (33, 52, 32, 85, 'OT_PDF'),
  (34, 53, 45, 89, 'OT_PDF'),
  (35, 54, 32, 82, 'OT_PDF'),
  (42, 56, 45, 35, 'REPORT'),
  (38, 60, 18, 85, 'OT_PDF'),
  (39, 62, 62, 36, 'REPORT'),
  (40, 62, 40, 79, 'OT_PDF'),
  (41, 62, 32, 75, 'REPORT'),
  (43, 62, 38, 36, 'REPORT'),
  (69, 63, 62, 43, 'REPORT'),
  (64, 68, 45, 35, 'REPORT'),
  (65, 68, 38, 35, 'REPORT'),
  (45, 70, 40, 79, 'OT_PDF'),
  (47, 72, 95, 94, 'OT_PDF'),
  (59, 73, 13, 39, 'REPORT'),
  (60, 73, 62, 39, 'REPORT'),
  (71, 75, 87, 39, 'REPORT'),
  (72, 75, 85, 39, 'REPORT'),
  (49, 76, 27, 75, 'OT_PDF'),
  (52, 76, 32, 63, 'OT_PDF'),
  (53, 76, 8, 75, 'OT_PDF'),
  (50, 77, 45, 35, 'REPORT'),
  (109, 83, 35, 39, 'OT_PDF'),
  (89, 86, 101, 39, 'REPORT'),
  (90, 86, 45, 39, 'REPORT'),
  (98, 91, 62, 39, 'REPORT'),
  (99, 91, 38, 39, 'REPORT'),
  (68, 92, 44, 59, 'REPORT'),
  (84, 97, 87, 53, 'REPORT'),
  (85, 97, 101, 53, 'REPORT'),
  (87, 97, 102, 53, 'REPORT'),
  (91, 97, 40, 79, 'OT_PDF'),
  (86, 102, 44, 58, 'REPORT'),
  (95, 104, 62, 36, 'REPORT'),
  (96, 104, 38, 36, 'REPORT'),
  (97, 105, 32, 69, 'REPORT'),
  (101, 107, 45, 35, 'REPORT'),
  (102, 108, 87, 36, 'REPORT'),
  (103, 108, 102, 36, 'REPORT'),
  (107, 117, 45, 36, 'REPORT'),
  (108, 117, 38, 36, 'REPORT'),
  (112, 118, 94, 36, 'OT_PDF'),
  (115, 118, 32, 85, 'OT_PDF'),
  (105, 123, 18, 86, 'OT_PDF'),
  (106, 128, 80, 89, 'OT_PDF');
-- Validacion: el equipo debe estar asignado al proyecto en tpry_rel_equipo
DO $$ DECLARE n int; BEGIN
  SELECT count(*) INTO n FROM _bf b WHERE NOT EXISTS (SELECT 1 FROM sch_leangsp_prod.tpry_rel_equipo re WHERE re.id_proyecto=b.id_proyecto AND re.id_equipo=b.id_equipo);
  IF n > 0 THEN RAISE EXCEPTION 'Abortado: % filas con equipo no asignado al proyecto', n; END IF;
END $$;
WITH upd AS (
  UPDATE sch_leangsp_prod.tpry_rel_persona rp
     SET id_equipo = b.id_equipo,
         fecha_actualizacion = NOW(),
         json_field = COALESCE(rp.json_field, '{}'::jsonb) || jsonb_build_object('backfill_id_equipo', jsonb_build_object('fuente', b.fuente, 'fecha', NOW()::text, 'lote', '20261121'))
    FROM _bf b
   WHERE rp.id_rel_persona = b.id_rel_persona AND rp.id_proyecto = b.id_proyecto AND rp.id_user = b.id_user
     AND rp.id_equipo IS NULL
  RETURNING rp.id_rel_persona)
SELECT 'actualizadas' AS paso, count(*) FROM upd;
SELECT 'omitidas (ya tenian equipo o cambiaron)' AS paso, count(*) FROM _bf b JOIN sch_leangsp_prod.tpry_rel_persona rp ON rp.id_rel_persona=b.id_rel_persona WHERE rp.id_equipo IS DISTINCT FROM b.id_equipo;
SELECT 'nulos restantes' AS paso, count(*) FROM sch_leangsp_prod.tpry_rel_persona WHERE id_equipo IS NULL;
COMMIT;
