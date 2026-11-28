const db = require('../config/dbConfig');

const estadoPagoModel = {
  // 1. Desplazamiento & Telemetria GPS (tequ_log_desplazamiento)
  async registrarPingDesplazamiento({ id_proyecto, id_equipo, patente, tipo_trayecto, latitud, longitud, velocidad_kmh, evento, km_inicial, km_final }) {
    // Buscar si ya existe un trayecto en_ruta activo para este proyecto/equipo
    const checkSql = `
      SELECT id_log_desplazamiento, pings_ruta 
      FROM tequ_log_desplazamiento 
      WHERE id_proyecto = $1 AND estado_trayecto = 'EN_RUTA' 
      ORDER BY id_log_desplazamiento DESC LIMIT 1;
    `;
    const checkRes = await db.query(checkSql, [id_proyecto]);

    const pingObj = {
      lat: Number(latitud),
      lng: Number(longitud),
      kmh: Number(velocidad_kmh || 0),
      evento: evento || 'PING_RUTA',
      ts: new Date().toISOString()
    };

    if (checkRes.rows.length > 0 && evento !== 'INICIO_DESPLAZAMIENTO') {
      // Actualizar trayecto existente agregando el ping al arreglo JSONB
      const idLog = checkRes.rows[0].id_log_desplazamiento;
      let updateSql = `
        UPDATE tequ_log_desplazamiento
        SET pings_ruta = pings_ruta || $1::jsonb
      `;
      const params = [JSON.stringify([pingObj])];

      if (evento === 'LLEGADA_FAENA') {
        updateSql += `, fecha_llegada_faena = CURRENT_TIMESTAMP, latitud_llegada_faena = $2, longitud_llegada_faena = $3`;
        params.push(latitud, longitud);
      } else if (evento === 'SALIDA_FAENA') {
        updateSql += `, fecha_salida_faena = CURRENT_TIMESTAMP, latitud_salida_faena = $2, longitud_salida_faena = $3`;
        params.push(latitud, longitud);
      } else if (evento === 'LLEGADA_PATIO') {
        updateSql += `, fecha_llegada_patio = CURRENT_TIMESTAMP, latitud_llegada_patio = $2, longitud_llegada_patio = $3, km_final = $4, estado_trayecto = 'LLEGADO'`;
        params.push(latitud, longitud, km_final || null);
      }

      updateSql += ` WHERE id_log_desplazamiento = $${params.length + 1} RETURNING *;`;
      params.push(idLog);

      const res = await db.query(updateSql, params);
      return res.rows[0];
    } else {
      // Crear nuevo registro de trayecto
      const insertSql = `
        INSERT INTO tequ_log_desplazamiento (
          id_proyecto, id_equipo, patente, tipo_trayecto, 
          fecha_salida_patio, latitud_salida_patio, longitud_salida_patio,
          km_inicial, estado_trayecto, pings_ruta
        ) VALUES ($1, $2, $3, $4, CURRENT_TIMESTAMP, $5, $6, $7, 'EN_RUTA', $8::jsonb)
        RETURNING *;
      `;
      const res = await db.query(insertSql, [
        id_proyecto, id_equipo || null, patente || null, tipo_trayecto || 'IDA',
        latitud, longitud, km_inicial || null, JSON.stringify([pingObj])
      ]);
      return res.rows[0];
    }
  },

  // 2. Crear Reporte Diario en Terreno (tedp_reporte_avance)
  async crearReporteDiario(data) {
    const {
      id_proyecto, id_log_desplazamiento, id_user_operador, fecha_reporte,
      unidad_cobro, incluye_flete_independiente,
      fecha_inicio_servicio, fecha_termino_servicio,
      latitud_inicio_servicio, longitud_inicio_servicio,
      latitud_termino_servicio, longitud_termino_servicio,
      horas_operadas, horas_standby, horas_colacion, monto_devengado_dia,
      observacion_trabajo, cliente_nombre, cliente_rut, cliente_cargo, cliente_firma_canvas_base64
    } = data;

    const sql = `
      INSERT INTO tedp_reporte_avance (
        id_proyecto, id_log_desplazamiento, id_user_operador, fecha_reporte,
        unidad_cobro, incluye_flete_independiente,
        fecha_inicio_servicio, fecha_termino_servicio,
        latitud_inicio_servicio, longitud_inicio_servicio,
        latitud_termino_servicio, longitud_termino_servicio,
        horas_operadas, horas_standby, horas_colacion, monto_devengado_dia,
        observacion_trabajo, cliente_nombre, cliente_rut, cliente_cargo, cliente_firma_canvas_base64,
        estado_reporte
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, 'PENDIENTE_EDP'
      ) RETURNING *;
    `;

    const res = await db.query(sql, [
      id_proyecto, id_log_desplazamiento || null, id_user_operador, fecha_reporte || new Date().toISOString().split('T')[0],
      unidad_cobro || 'HRS_DIA', incluye_flete_independiente !== undefined ? incluye_flete_independiente : true,
      fecha_inicio_servicio || null, fecha_termino_servicio || null,
      latitud_inicio_servicio || null, longitud_inicio_servicio || null,
      latitud_termino_servicio || null, longitud_termino_servicio || null,
      horas_operadas || 0, horas_standby || 0, horas_colacion || 0, monto_devengado_dia || 0,
      observacion_trabajo || null, cliente_nombre || null, cliente_rut || null, cliente_cargo || null, cliente_firma_canvas_base64 || null
    ]);

    return res.rows[0];
  },

  // 3. Obtener Reportes Diarios de un Proyecto
  async getReportesDiariosPorProyecto(id_proyecto) {
    const sql = `
      SELECT r.*, u.name_frst || ' ' || u.apellido_pat AS nombre_operador
      FROM tedp_reporte_avance r
      LEFT JOIN tsec_users u ON r.id_user_operador = u.id_user
      WHERE r.id_proyecto = $1
      ORDER BY r.fecha_reporte DESC, r.id_reporte_avance DESC;
    `;
    const res = await db.query(sql, [id_proyecto]);
    return res.rows;
  },

  // 4. Crear Estado de Pago (EDP) agrupadador
  async crearEstadoPago({ id_proyecto, numero_edp, fecha_corte_inicio, fecha_corte_fin, reportes_ids, items_adicionales }) {
    let client = null;
    try {
      client = await db.connect();
      await client.query('BEGIN');

      // Obtener la suma del devengado de los reportes seleccionados
      let montoNetoReportes = 0;
      if (reportes_ids && reportes_ids.length > 0) {
        const sumRes = await client.query(`
          SELECT COALESCE(SUM(monto_devengado_dia), 0) AS total 
          FROM tedp_reporte_avance 
          WHERE id_reporte_avance = ANY($1::bigint[]);
        `, [reportes_ids]);
        montoNetoReportes = Number(sumRes.rows[0].total || 0);
      }

      // Sumar ítems adicionales si existen
      let montoAdicionales = 0;
      if (items_adicionales && Array.isArray(items_adicionales)) {
        montoAdicionales = items_adicionales.reduce((acc, it) => acc + Number(it.monto_subtotal || 0), 0);
      }

      const montoNetoTotal = montoNetoReportes + montoAdicionales;
      const montoIva = Math.round(montoNetoTotal * 0.19);
      const montoTotalBruto = montoNetoTotal + montoIva;

      // Insertar EDP
      const edpSql = `
        INSERT INTO tedp_estado_pago (
          id_proyecto, numero_edp, fecha_corte_inicio, fecha_corte_fin,
          monto_neto, monto_iva, monto_total, estado_edp
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'BORRADOR')
        RETURNING *;
      `;
      const edpRes = await client.query(edpSql, [
        id_proyecto, numero_edp, fecha_corte_inicio, fecha_corte_fin,
        montoNetoTotal, montoIva, montoTotalBruto
      ]);
      const nuevoEdp = edpRes.rows[0];

      // Vincular id_edp en los reportes liquidados
      if (reportes_ids && reportes_ids.length > 0) {
        await client.query(`
          UPDATE tedp_reporte_avance 
          SET id_edp = $1, estado_reporte = 'AGRUPADO_EDP' 
          WHERE id_reporte_avance = ANY($2::bigint[]);
        `, [nuevoEdp.id_edp, reportes_ids]);
      }

      // Insertar detalle de ítems adicionales si corresponden
      if (items_adicionales && items_adicionales.length > 0) {
        for (const item of items_adicionales) {
          await client.query(`
            INSERT INTO tedp_estado_pago_detalle (
              id_edp, concepto, unidad_cobro, cantidad, precio_unitario, monto_subtotal
            ) VALUES ($1, $2, $3, $4, $5, $6);
          `, [nuevoEdp.id_edp, item.concepto, item.unidad_cobro || 'FIJO', item.cantidad || 1, item.precio_unitario || 0, item.monto_subtotal || 0]);
        }
      }

      await client.query('COMMIT');
      return nuevoEdp;
    } catch (err) {
      if (client) {
        try { await client.query('ROLLBACK'); } catch (_) {}
      }
      throw err;
    } finally {
      if (client) client.release();
    }
  },

  // 5. Obtener Estados de Pago de un Proyecto (SPEC-141 / REQ-1190)
  async getEstadosPagoPorProyecto(id_proyecto) {
    const sql = `
      SELECT 
        e.id_edp,
        e.id_proyecto,
        e.numero_edp,
        e.correlativo_edp,
        COALESCE(e.naturaleza_edp, 'DE_COBRO') AS naturaleza_edp,
        COALESCE(e.es_pago_anticipado, false) AS es_pago_anticipado,
        e.tipo_emision,
        e.cerrar_ot_al_facturar,
        e.excepcion_piso_minimo,
        e.motivo_excepcion,
        e.fecha_emision,
        e.fecha_corte_inicio,
        e.fecha_corte_fin,
        e.monto_subtotal_base,
        e.descuento_tesoreria,
        e.monto_neto,
        e.monto_iva,
        e.monto_total,
        e.dias_liquidados,
        e.horas_periodo,
        e.horas_acumuladas_fecha,
        e.monto_acumulado_obra_neto,
        e.monto_descuento_edp_anteriores,
        e.observaciones,
        e.incluir_traslado,
        e.edps_anteriores_json,
        e.flujo_fes_json,
        e.snapshot_conciliacion_json,
        e.folio_factura_erp,
        e.fecha_facturacion_erp,
        e.archivo_factura_pdf_path,
        e.estado_edp,
        e.paso_actual,
        e.firma_1_analista,
        e.firma_2_contabilidad,
        e.firma_3_comercial,
        e.id_user_firma_1,
        e.fecha_firma_1,
        e.codigo_fes_1,
        e.obs_firma_1,
        e.copia_cliente_enviada,
        e.email_cliente_copia,
        e.id_user_firma_2,
        e.fecha_firma_2,
        e.codigo_fes_2,
        e.obs_firma_2,
        e.id_user_devolucion,
        e.fecha_devolucion,
        e.motivo_devolucion,
        e.id_doc_pdf_edp,
        e.facturas_dte,
        COALESCE((SELECT SUM(d2.monto_neto) FROM tedp_factura_dte d2 WHERE d2.id_edp = e.id_edp), 0) AS monto_facturado_edp,
        GREATEST(
          0,
          COALESCE(e.monto_neto, 0) - COALESCE((SELECT SUM(d3.monto_neto) FROM tedp_factura_dte d3 WHERE d3.id_edp = e.id_edp), 0)
        ) AS saldo_pendiente_edp,
        (
          SELECT COALESCE(json_agg(row_to_json(d)), '[]'::json)
          FROM (
            SELECT id_factura_dte, id_edp, folio_dte, fecha_emision, monto_neto, monto_iva, monto_total, archivo_url, nombre_archivo
            FROM tedp_factura_dte
            WHERE id_edp = e.id_edp
            ORDER BY id_factura_dte ASC
          ) d
        ) AS facturas_dte_relacionales,
        (
          SELECT COALESCE(array_agg(rep_id), ARRAY[]::bigint[])
          FROM (
            SELECT r.id_reporte_avance AS rep_id
            FROM tedp_reporte_avance r
            WHERE r.id_edp = e.id_edp AND COALESCE(r.estado_reporte, '') != 'ANULADO'
            UNION
            SELECT epr.id_reporte_avance AS rep_id
            FROM tedp_estado_pago_reporte epr
            WHERE epr.id_edp = e.id_edp
          ) u
        ) AS reportes_ids,
        (
          SELECT COUNT(DISTINCT rep_id)
          FROM (
            SELECT r.id_reporte_avance AS rep_id
            FROM tedp_reporte_avance r
            WHERE r.id_edp = e.id_edp AND COALESCE(r.estado_reporte, '') != 'ANULADO'
            UNION
            SELECT epr.id_reporte_avance AS rep_id
            FROM tedp_estado_pago_reporte epr
            WHERE epr.id_edp = e.id_edp
          ) u
        ) AS total_reportes_agrupados
      FROM tedp_estado_pago e
      WHERE e.id_proyecto = $1 AND COALESCE(e.estado_edp, '') != 'ANULADO'
      ORDER BY e.correlativo_edp ASC, e.id_edp ASC;
    `;
    const res = await db.query(sql, [id_proyecto]);
    return res.rows.map((r) => ({
      ...r,
      monto_facturado_edp: Number(r.monto_facturado_edp || 0),
      saldo_pendiente_edp: Number(r.saldo_pendiente_edp || 0),
      facturas_dte: Array.isArray(r.facturas_dte_relacionales) ? r.facturas_dte_relacionales : []
    }));
  },

  // 6. Adjuntar Factura ERP del Cliente
  async adjuntarFacturaErp(id_edp, { folio_factura_erp, fecha_facturacion_erp, archivo_factura_pdf_path, archivo_factura_xml_path }) {
    const sql = `
      UPDATE tedp_estado_pago
      SET folio_factura_erp = $1,
          fecha_facturacion_erp = $2,
          archivo_factura_pdf_path = $3,
          archivo_factura_xml_path = $4,
          estado_edp = 'FACTURADO'
      WHERE id_edp = $5
      RETURNING *;
    `;
    const res = await db.query(sql, [folio_factura_erp, fecha_facturacion_erp || new Date().toISOString().split('T')[0], archivo_factura_pdf_path || null, archivo_factura_xml_path || null, id_edp]);
    return res.rows[0];
  },

  // 7. Imputar Costo Operacional Real (Combustible, Viáticos, etc.)
  async imputarCostoServicio({ id_proyecto, id_edp, categoria_costo, monto_costo, litros_combustible, kilometraje_odometro, numero_comprobante, archivo_comprobante_path, observacion }) {
    const sql = `
      INSERT INTO tedp_costos_servicio (
        id_proyecto, id_edp, categoria_costo, monto_costo,
        litros_combustible, kilometraje_odometro, numero_comprobante,
        archivo_comprobante_path, observacion
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      RETURNING *;
    `;
    const res = await db.query(sql, [
      id_proyecto, id_edp || null, categoria_costo, monto_costo,
      litros_combustible || null, kilometraje_odometro || null,
      numero_comprobante || null, archivo_comprobante_path || null, observacion || null
    ]);
    return res.rows[0];
  },

  // 8. Visor 360° Margen Operacional
  async getVisor360Proyecto(id_proyecto) {
    const devRes = await db.query(`
      SELECT COALESCE(SUM(monto_devengado_dia), 0) AS devengado_total
      FROM tedp_reporte_avance
      WHERE id_proyecto = $1;
    `, [id_proyecto]);

    const costRes = await db.query(`
      SELECT categoria_costo, COALESCE(SUM(monto_costo), 0) AS total_categoria, COALESCE(SUM(litros_combustible), 0) AS total_litros
      FROM tedp_costos_servicio
      WHERE id_proyecto = $1
      GROUP BY categoria_costo;
    `, [id_proyecto]);

    const devengadoTotal = Number(devRes.rows[0]?.devengado_total || 0);
    const costosArray = costRes.rows;
    const costoTotal = costosArray.reduce((acc, c) => acc + Number(c.total_categoria || 0), 0);
    const margenMonto = devengadoTotal - costoTotal;
    const margenPorcentaje = devengadoTotal > 0 ? Math.round((margenMonto / devengadoTotal) * 100) : 0;

    return {
      id_proyecto,
      devengado_total: devengadoTotal,
      costo_total: costoTotal,
      margen_monto: margenMonto,
      margen_porcentaje: margenPorcentaje,
      desglose_costos: costosArray
    };
  }
};

module.exports = estadoPagoModel;
