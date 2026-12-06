-- ============================================================================
-- Migración: 20261117_contingencia_blindaje_relacional_dev.sql
-- Esquema objetivo EXCLUSIVO: sch_leangsp (DEV)
-- PROHIBIDO ejecutar sobre sch_leangsp_prod (PROD)
-- Ticket / Hito: REQ-1185 — Contingencia Estabilización Operacional (17-Nov-2026)
-- Idempotente 100% (IF NOT EXISTS / guardias dinámicas)
-- ============================================================================

BEGIN;

-- 1. Blindaje relacional en sch_leangsp.tpry_rel_equipo
ALTER TABLE sch_leangsp.tpry_rel_equipo
  ADD COLUMN IF NOT EXISTS id_linea_servicio BIGINT,
  ADD COLUMN IF NOT EXISTS activo BOOLEAN NOT NULL DEFAULT TRUE;

CREATE INDEX IF NOT EXISTS idx_tpry_rel_equipo_linea
  ON sch_leangsp.tpry_rel_equipo (id_linea_servicio);

-- 2. Blindaje relacional en sch_leangsp.tpry_rel_persona
ALTER TABLE sch_leangsp.tpry_rel_persona
  ADD COLUMN IF NOT EXISTS id_linea_servicio BIGINT,
  ADD COLUMN IF NOT EXISTS activo BOOLEAN NOT NULL DEFAULT TRUE;

CREATE INDEX IF NOT EXISTS idx_tpry_rel_persona_linea
  ON sch_leangsp.tpry_rel_persona (id_linea_servicio);

-- 3. Blindaje de columnas en sch_leangsp.tpry_linea_servicio (si existe)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.tables
    WHERE table_schema = 'sch_leangsp'
      AND table_name = 'tpry_linea_servicio'
  ) THEN
    ALTER TABLE sch_leangsp.tpry_linea_servicio
      ADD COLUMN IF NOT EXISTS activo BOOLEAN NOT NULL DEFAULT TRUE,
      ADD COLUMN IF NOT EXISTS orden INT DEFAULT 1,
      ADD COLUMN IF NOT EXISTS id_categoria INT,
      ADD COLUMN IF NOT EXISTS id_subcategoria INT;
  END IF;
END $$;

-- 4. Columnas documentales en sch_leangsp.tedp_reporte_avance (contrato dual Base64 + tfmg_file)
ALTER TABLE sch_leangsp.tedp_reporte_avance
  ADD COLUMN IF NOT EXISTS id_doc_foto_inicio BIGINT,
  ADD COLUMN IF NOT EXISTS id_doc_foto_termino BIGINT,
  ADD COLUMN IF NOT EXISTS id_doc_foto_odometro_inicio BIGINT,
  ADD COLUMN IF NOT EXISTS id_doc_foto_odometro_termino BIGINT,
  ADD COLUMN IF NOT EXISTS id_doc_firma_cliente BIGINT;

-- 5. Auditoría, respaldo (_bak) y saneamiento de reportes diarios activos duplicados
DO $$
DECLARE
  v_dup_groups INT := 0;
  v_anulados INT := 0;
BEGIN
  SELECT COUNT(*)
  INTO v_dup_groups
  FROM (
    SELECT id_proyecto, dia_correlativo, COALESCE(id_equipo, 0) AS eq_key
    FROM sch_leangsp.tedp_reporte_avance
    WHERE estado_reporte != 'ANULADO'
    GROUP BY id_proyecto, dia_correlativo, COALESCE(id_equipo, 0)
    HAVING COUNT(*) > 1
  ) dup;

  IF v_dup_groups > 0 THEN
    CREATE TABLE IF NOT EXISTS sch_leangsp.tedp_reporte_avance_dup_20261117_bak AS
    SELECT *, NOW() AS bak_created_at
    FROM sch_leangsp.tedp_reporte_avance
    WHERE 1 = 0;

    WITH ranked AS (
      SELECT
        r.id_reporte_avance,
        ROW_NUMBER() OVER (
          PARTITION BY r.id_proyecto, r.dia_correlativo, COALESCE(r.id_equipo, 0)
          ORDER BY
            CASE WHEN r.estado_reporte = 'VALIDADO_ANALISTA' THEN 0 ELSE 1 END,
            CASE WHEN r.cliente_firma_canvas_base64 IS NOT NULL AND r.cliente_firma_canvas_base64 <> '' THEN 0 ELSE 1 END,
            CASE WHEN r.id_doc_firma_cliente IS NOT NULL THEN 0 ELSE 1 END,
            r.id_reporte_avance DESC
        ) AS rn,
        COUNT(*) OVER (
          PARTITION BY r.id_proyecto, r.dia_correlativo, COALESCE(r.id_equipo, 0)
        ) AS grp_cnt
      FROM sch_leangsp.tedp_reporte_avance r
      WHERE r.estado_reporte != 'ANULADO'
    ),
    ins_bak AS (
      INSERT INTO sch_leangsp.tedp_reporte_avance_dup_20261117_bak
      SELECT r.*, NOW()
      FROM sch_leangsp.tedp_reporte_avance r
      JOIN ranked rk ON rk.id_reporte_avance = r.id_reporte_avance
      WHERE rk.grp_cnt > 1
        AND NOT EXISTS (
          SELECT 1 FROM sch_leangsp.tedp_reporte_avance_dup_20261117_bak b
          WHERE b.id_reporte_avance = r.id_reporte_avance
        )
    ),
    upd_dup AS (
      UPDATE sch_leangsp.tedp_reporte_avance r
      SET estado_reporte = 'ANULADO',
          obs_validador = COALESCE(r.obs_validador || ' | ', '') || 'ANULADO_AUTO_DUP_20261117'
      FROM ranked rk
      WHERE r.id_reporte_avance = rk.id_reporte_avance
        AND rk.grp_cnt > 1
        AND rk.rn > 1
      RETURNING r.id_reporte_avance
    )
    SELECT COUNT(*) INTO v_anulados FROM upd_dup;

    RAISE NOTICE 'Grupos duplicados detectados: %, filas redundantes anuladas: %', v_dup_groups, v_anulados;
  ELSE
    RAISE NOTICE 'Sin duplicados activos en sch_leangsp.tedp_reporte_avance (0 grupos).';
  END IF;
END $$;

-- 6. Índice único parcial por (id_proyecto, dia_correlativo, COALESCE(id_equipo, 0)) activo
CREATE UNIQUE INDEX IF NOT EXISTS uq_tedp_proy_dia_eq_activo
  ON sch_leangsp.tedp_reporte_avance (id_proyecto, dia_correlativo, COALESCE(id_equipo, 0))
  WHERE estado_reporte != 'ANULADO';

-- 7. Sincronización masiva de todas las secuencias (SERIAL / nextval) en sch_leangsp
DO $$
DECLARE
  rec RECORD;
  v_seq_name TEXT;
  v_max_val BIGINT;
  v_count INT := 0;
BEGIN
  FOR rec IN
    SELECT
      c.table_name,
      c.column_name,
      substring(c.column_default FROM 'nextval\(''([^'']+)''') AS seq_ref
    FROM information_schema.columns c
    WHERE c.table_schema = 'sch_leangsp'
      AND c.column_default LIKE '%nextval%'
    ORDER BY c.table_name, c.column_name
  LOOP
    v_seq_name := rec.seq_ref;
    IF v_seq_name IS NOT NULL THEN
      EXECUTE format(
        'SELECT GREATEST(COALESCE(MAX(%I), 1), 1) FROM sch_leangsp.%I',
        rec.column_name,
        rec.table_name
      ) INTO v_max_val;

      EXECUTE format('SELECT setval(%L::regclass, %s, true)', v_seq_name, v_max_val);
      v_count := v_count + 1;
    END IF;
  END LOOP;

  RAISE NOTICE 'Secuencias sincronizadas en sch_leangsp: %', v_count;
END $$;

COMMIT;
