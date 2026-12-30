-- ==============================================================================
-- Migración Idempotente: Trigger SSOT Relacional -> JSONB en tedp_reporte_avance
-- Origen: SUP-20261230-02 (SPEC-088 §6.20 / INV-18)
-- Reglas:
--   * CERO esquemas hardcodeados (aplicable a DEV sch_leangsp y PROD sch_leangsp_prod
--     fijando previamente SET search_path TO <esquema>, public).
--   * Usa TG_TABLE_SCHEMA dinámico para resolver tsec_users incluso si un cliente
--     externo actualiza tedp_reporte_avance sin SET search_path.
--   * Las columnas relacionales (id_user_operador, id_user_rigger) son la ÚNICA
--     fuente de verdad: cuando existe ajustes_analista->'liquidacion_personal_dia'
--     (tipo objeto), sobreescribe atómicamente id_user_operador, operador_nombre,
--     id_user_rigger, rigger_nombre y tiene_rigger con los nombres oficiales a
--     3 partes normalizadas de tsec_users.
-- ==============================================================================

CREATE OR REPLACE FUNCTION fn_sync_tedp_reporte_avance_liq_personal()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_op_nombre TEXT := NULL;
  v_rig_nombre TEXT := NULL;
  v_liq JSONB;
BEGIN
  IF NEW.ajustes_analista IS NULL
     OR NOT (NEW.ajustes_analista ? 'liquidacion_personal_dia')
     OR jsonb_typeof(NEW.ajustes_analista->'liquidacion_personal_dia') <> 'object' THEN
    RETURN NEW;
  END IF;

  IF NEW.id_user_operador IS NOT NULL THEN
    EXECUTE format(
      $q$
        SELECT COALESCE(
          NULLIF(REGEXP_REPLACE(TRIM(CONCAT_WS(' ', u.name_frst, u.apellido_pat, u.apellido_mat)), '\s+', ' ', 'g'), ''),
          NULLIF(TRIM(u.email), ''),
          'Operador'
        )
        FROM %I.tsec_users u
        WHERE u.id_user = $1
        LIMIT 1
      $q$,
      TG_TABLE_SCHEMA
    )
    INTO v_op_nombre
    USING NEW.id_user_operador;

    IF v_op_nombre IS NULL THEN
      v_op_nombre := 'Operador';
    END IF;
  END IF;

  IF NEW.id_user_rigger IS NOT NULL THEN
    EXECUTE format(
      $q$
        SELECT COALESCE(
          NULLIF(REGEXP_REPLACE(TRIM(CONCAT_WS(' ', u.name_frst, u.apellido_pat, u.apellido_mat)), '\s+', ' ', 'g'), ''),
          NULLIF(TRIM(u.email), ''),
          'Rigger'
        )
        FROM %I.tsec_users u
        WHERE u.id_user = $1
        LIMIT 1
      $q$,
      TG_TABLE_SCHEMA
    )
    INTO v_rig_nombre
    USING NEW.id_user_rigger;

    IF v_rig_nombre IS NULL THEN
      v_rig_nombre := 'Rigger';
    END IF;
  END IF;

  v_liq := (NEW.ajustes_analista->'liquidacion_personal_dia') || jsonb_build_object(
    'id_user_operador', NEW.id_user_operador,
    'operador_nombre', v_op_nombre,
    'id_user_rigger', NEW.id_user_rigger,
    'rigger_nombre', v_rig_nombre,
    'tiene_rigger', (NEW.id_user_rigger IS NOT NULL)
  );

  NEW.ajustes_analista := jsonb_set(
    NEW.ajustes_analista,
    '{liquidacion_personal_dia}',
    v_liq,
    false
  );

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_tedp_reporte_avance_liq_personal ON tedp_reporte_avance;

CREATE TRIGGER trg_sync_tedp_reporte_avance_liq_personal
BEFORE INSERT OR UPDATE ON tedp_reporte_avance
FOR EACH ROW
EXECUTE FUNCTION fn_sync_tedp_reporte_avance_liq_personal();
