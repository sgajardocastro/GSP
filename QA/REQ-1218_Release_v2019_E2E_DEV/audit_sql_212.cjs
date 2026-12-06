const fs = require('fs');
const path = require('path');
const { Pool } = require(path.resolve(__dirname, '../../ejecucion/backend_remoto/node_modules/pg'));

const pool = new Pool({
  connectionString: 'postgresql://usr_leangsp:usr_gsp_123@servidor.leanglobal.cl:5432/postgres'
});

(async () => {
  try {
    await pool.query('SET search_path TO sch_leangsp, public');
    const pry = await pool.query(`
      SELECT id_proyecto, codi_proyecto, nombre_proyecto, id_proyecto_estado,
             json_field->'crm_v1'->>'regimen_operacional' AS regimen,
             json_field->'crm_v1'->>'distancia_km' AS distancia_km,
             json_field->'crm_v1'->>'total_neto' AS total_neto_crm,
             json_field->'crm_v1'->'lineas_servicio' AS lineas_servicio
      FROM tpry_proyecto WHERE id_proyecto = 214
    `);

    const relEq = await pool.query(`SELECT id_rel_equipo, id_equipo, rol_equipo, fecha_plan_ini, fecha_plan_fin FROM tpry_rel_equipo WHERE id_proyecto = 214`);
    const relPer = await pool.query(`SELECT id_rel_persona, id_user, rol_asignado, fecha_plan_ini, fecha_plan_fin FROM tpry_rel_persona WHERE id_proyecto = 214`);
    const rep = await pool.query(`
      SELECT id_reporte_avance, id_proyecto, id_edp, id_user_operador, id_user_rigger, id_equipo,
             unidad_cobro, horas_minimas, horas_operadas, horas_facturables, horas_sobretiempo, horas_colacion,
             horometro_inicio, horometro_termino, estado_reporte, estado_jornada, codigo_validacion_fes,
             id_doc_pdf, id_doc_foto_inicio, id_doc_foto_termino, id_doc_firma_cliente,
             ajustes_analista
      FROM tedp_reporte_avance WHERE id_proyecto = 214
    `);
    const edp = await pool.query(`
      SELECT id_edp, id_proyecto, numero_edp, correlativo_edp, incluir_anexos_dossier,
             monto_neto, monto_iva, monto_total, edp_flujo_estado, codigo_fes_1,
             snapshot_conciliacion_json
      FROM tedp_estado_pago WHERE id_proyecto = 214
    `);
    const its = await pool.query(`
      SELECT id_transicion, id_proyecto, estado_its, codigo_fes_elaborador
      FROM tits_transicion_historial WHERE id_proyecto = 212
    `).catch(e => ({ rows: [{ error: e.message }] }));

    const files = await pool.query(`
      SELECT id_doc, modulo, path_relativo, mime_type, tamano_bytes, fecha_subida
      FROM tfmg_file WHERE id_doc IN (2711, 2712, 2713, 2714, 2715, 2716)
      ORDER BY id_doc
    `).catch(e => ({ rows: [{ error: e.message }] }));

    const out = {
      proyecto: pry.rows[0],
      rel_equipo: relEq.rows,
      rel_persona: relPer.rows,
      reporte_avance: rep.rows[0],
      estado_pago: edp.rows[0],
      its: its.rows,
      files: files.rows
    };
    fs.writeFileSync(path.join(__dirname, 'evidencia_sql_212.json'), JSON.stringify(out, null, 2));
    console.log('SQL AUDIT SAVED:', JSON.stringify(out, null, 2));
  } finally {
    await pool.end();
  }
})();
