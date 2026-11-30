const db = require('../config/dbConfig');
const crypto = require('crypto');
const { config } = require('../config/config');

const CAMPOS_FOTO_VIAJE = [
  'foto_tablero_salida_path',
  'foto_tablero_llegada_path',
  'foto_odometro_salida_path',
  'foto_horometro_salida_path',
  'foto_odometro_llegada_path',
  'foto_horometro_camion_llegada_path',
  'foto_horometro_grua_llegada_path'
];

function normalizarRutaFotoViaje(val) {
  if (!val) return null;
  let str = String(val).trim();
  if (!str) return null;
  if (str.startsWith('data:') || str.startsWith('blob:')) return str;
  const isProdEnv =
    process.env.APP_ENV === 'prod' ||
    process.env.NODE_ENV === 'production' ||
    process.env.DB_SCHEMA === 'sch_leangsp_prod' ||
    (config && config.dbSchema === 'sch_leangsp_prod');
  const envPrefix = isProdEnv ? '/lg-gsp-prod' : '/lg-gsp-dev';
  const baseOrigin = (process.env.APP_BASE_URL || 'https://servidor.leanglobal.cl').replace(/\/$/, '');

  if (str.startsWith('/api/')) {
    str = `${baseOrigin}${envPrefix}${str}`;
  } else if (str.startsWith('https://servidor.leanglobal.cl/api/')) {
    str = `${baseOrigin}${envPrefix}/api/${str.slice('https://servidor.leanglobal.cl/api/'.length)}`;
  } else if (str.startsWith('http://servidor.leanglobal.cl/api/')) {
    str = `${baseOrigin}${envPrefix}/api/${str.slice('http://servidor.leanglobal.cl/api/'.length)}`;
  }
  return str.replace(/\/api\/api\//g, '/api/');
}

function normalizarFotosViajeRow(viaje) {
  if (!viaje || typeof viaje !== 'object') return viaje;
  const out = { ...viaje };
  for (const k of CAMPOS_FOTO_VIAJE) {
    if (k in out) {
      out[k] = normalizarRutaFotoViaje(out[k]);
    }
  }
  if (Array.isArray(out.cargas_combustible)) {
    out.cargas_combustible = out.cargas_combustible.map(c => (c ? {
      ...c,
      archivo_comprobante_path: normalizarRutaFotoViaje(c.archivo_comprobante_path),
      foto_tablero_path: normalizarRutaFotoViaje(c.foto_tablero_path)
    } : c));
  }
  return out;
}

function inferirTipoTrayectoDesdeLineas(lineas, idEquipo) {
  if (!Array.isArray(lineas)) return 'IDA';
  const lineaEq = lineas.find(l =>
    l && l.tipo === 'TRASLADOS' && String(l.equipo_asignado_id || l.id_equipo || '') === String(idEquipo || '')
  );
  if (lineaEq && String(lineaEq.unidad || '').toUpperCase().includes('RETORNO')) {
    return 'RETORNO';
  }
  const lineasTraslado = lineas.filter(l => l && l.tipo === 'TRASLADOS');
  if (lineasTraslado.length > 0 && lineasTraslado.every(l => String(l.unidad || '').toUpperCase().includes('RETORNO'))) {
    return 'RETORNO';
  }
  return 'IDA';
}

const viajeModel = {
  // 1.3 Resolver dinámicamente el proyecto y equipo a partir del token (sin importar formato)
  async resolverContextoPorToken(token) {
    if (!token) return { id_proyecto: null, id_equipo: null };

    // Formatos soportados:
    // vj_74_42_hash | vj-74-42-hash | vj-gsp26082856042-42-hash
    const raw = token.replace(/^vj[-_]/i, '');
    const parts = raw.split(/[-_]/);

    let idPry = null;
    let idEq = null;

    if (parts.length >= 2) {
      const part1 = parts[0].trim();
      const part2 = parts[1].trim();

      // 1. Resolver Equipo
      const eqNum = parseInt(part2, 10);
      if (!isNaN(eqNum)) {
        idEq = eqNum;
      } else {
        const eqRes = await db.query('SELECT id_equipo FROM tequ_equipo WHERE patente ILIKE $1 LIMIT 1', [part2]);
        if (eqRes.rows.length > 0) idEq = eqRes.rows[0].id_equipo;
      }

      // 2. Resolver Proyecto
      const pryNum = parseInt(part1, 10);
      if (!isNaN(pryNum) && String(pryNum) === part1) {
        idPry = pryNum;
      } else {
        const cleanCodi = part1.toLowerCase().replace(/[^a-z0-9]/g, '');
        const pryRes = await db.query(`
          SELECT id_proyecto FROM tpry_proyecto 
          WHERE LOWER(REPLACE(codi_proyecto, '-', '')) LIKE '%' || $1 || '%'
             OR LOWER(REPLACE(nombre_proyecto, '-', '')) LIKE '%' || $1 || '%'
          ORDER BY id_proyecto DESC LIMIT 1;
        `, [cleanCodi]);
        if (pryRes.rows.length > 0) idPry = pryRes.rows[0].id_proyecto;
      }
    }

    return { id_proyecto: idPry, id_equipo: idEq };
  },

  // 1. Obtener viaje completo por token (con fallback dinámico por token de proyecto/equipo)
  async getViajePorToken(token) {
    if (!token) throw new Error('Token requerido');

    // 1.1 Buscar primero si ya existe un registro de log de desplazamiento
    const sql = `
      SELECT 
        v.id_log_desplazamiento,
        v.id_proyecto,
        v.id_equipo,
        v.id_user_chofer,
        COALESCE(v.patente, e.patente, 'S/P') AS patente,
        v.tipo_trayecto,
        v.fecha_salida_patio,
        v.fecha_llegada_faena,
        v.fecha_salida_faena,
        v.fecha_llegada_patio,
        v.latitud_salida_patio,
        v.longitud_salida_patio,
        v.latitud_llegada_faena,
        v.longitud_llegada_faena,
        v.km_inicial,
        v.km_final,
        v.horometro_inicial,
        v.horometro_final,
        v.foto_tablero_salida_path,
        v.foto_tablero_llegada_path,
        v.foto_odometro_salida_path,
        v.foto_horometro_salida_path,
        v.foto_odometro_llegada_path,
        v.foto_horometro_camion_llegada_path,
        v.foto_horometro_grua_llegada_path,
        v.estado_trayecto,
        v.token_viaje,
        v.obs_termino,
        COALESCE(v.pings_ruta, '[]'::jsonb) AS pings_ruta,
        v.combustible_salida,
        v.combustible_llegada,
        p.json_field->'crm_v1'->'lineas_servicio' AS lineas_servicio,
        p.nombre_proyecto,
        p.codi_proyecto,
        COALESCE(p.es_interno, (p.json_field->'crm_v1'->>'es_requerimiento_interno')::boolean, false) AS es_interno,
        COALESCE(p.sucursal_origen, p.json_field->'crm_v1'->>'sucursal_origen') AS sucursal_origen,
        COALESCE(p.sucursal_destino, p.json_field->'crm_v1'->>'sucursal_destino') AS sucursal_destino,
        COALESCE(p.tipo_movimiento_interno, p.json_field->'crm_v1'->>'tipo_movimiento_interno') AS tipo_movimiento_interno,
        COALESCE(p.json_field->'crm_v1'->>'modalidad_trayecto', 'IDA_Y_VUELTA') AS modalidad_trayecto,
        COALESCE(
          p.json_field->'crm_v1'->'siteVisit'->>'obra_nombre',
          p.json_field->'crm_v1'->'opportunity'->>'nombre_obra',
          p.json_field->>'obra_nombre',
          p.json_field->'ejecucion_v1'->'cliente'->>'obra',
          p.nombre_proyecto
        ) AS obra_nombre,
        COALESCE(
          p.json_field->'crm_v1'->'siteVisit'->>'obra_direccion',
          p.json_field->'crm_v1'->'siteVisit'->>'direccion',
          p.json_field->'crm_v1'->'opportunity'->>'direccion_obra',
          p.json_field->'crm_v1'->'opportunity'->>'direccion',
          p.json_field->>'direccion_obra',
          p.json_field->'ejecucion_v1'->'cliente'->>'direccion_faena',
          'Faena Operacional GSP'
        ) AS obra_direccion,
        COALESCE(u.name_frst || ' ' || u.apellido_pat, u_alt.name_frst || ' ' || u_alt.apellido_pat, 'Conductor Asignado') AS chofer_nombre,
        COALESCE(u.email, u_alt.email) AS chofer_email,
        COALESCE(e.tipo_equipo, 'GRUAS TELESCOPICAS') AS tipo_equipo,
        COALESCE(e.modelo, 'Maquinaria de Izaje') AS modelo,
        COALESCE(e.marca, 'GSP') AS marca,
        COALESCE(e.odometro_acumulado, 0) AS odometro_acumulado,
        COALESCE(e.horometro_chasis_acumulado, 0) AS horometro_chasis_acumulado,
        COALESCE(e.horometro_grua_acumulado, 0) AS horometro_grua_acumulado
      FROM tequ_log_desplazamiento v
      JOIN tpry_proyecto p ON v.id_proyecto = p.id_proyecto
      LEFT JOIN tequ_equipo e ON v.id_equipo = e.id_equipo
      LEFT JOIN tsec_users u ON v.id_user_chofer = u.id_user
      LEFT JOIN tpry_rel_persona rp ON rp.id_proyecto = v.id_proyecto 
        AND (rp.id_equipo = v.id_equipo OR v.id_equipo IS NULL)
        AND COALESCE(rp.estado_real, 'PROGRAMADO') NOT IN ('CANCELADO', 'REEMPLAZADO')
        AND rp.orden_turno = 1
      LEFT JOIN tsec_users u_alt ON u_alt.id_user = rp.id_user
      WHERE v.token_viaje = $1;
    `;
    const res = await db.query(sql, [token]);
    if (res.rows.length > 0) {
      const viaje = res.rows[0];
      const fuelSql = `
        SELECT 
          id_costo,
          id_log_desplazamiento,
          categoria_costo,
          monto_costo,
          litros_combustible,
          kilometraje_odometro,
          horometro_odometro,
          tipo_estanque,
          id_autorizacion_copec,
          numero_comprobante,
          archivo_comprobante_path,
          foto_tablero_path,
          observacion,
          fecha_registro
        FROM tedp_costos_servicio
        WHERE id_log_desplazamiento = $1
        ORDER BY id_costo ASC;
      `;
      const fuelRes = await db.query(fuelSql, [viaje.id_log_desplazamiento]);
      viaje.cargas_combustible = fuelRes.rows;
      viaje.cantidad_estanques = (viaje.tipo_equipo && viaje.tipo_equipo.toUpperCase().includes('GRUA')) ? 2 : 1;
      if (viaje.lineas_servicio && Array.isArray(viaje.lineas_servicio)) {
        const lineaEq = viaje.lineas_servicio.find(l => l.tipo?.toUpperCase().includes('GRUA') || l.equipo_asignado_id === viaje.id_equipo);
        viaje.piso_minimo_estructurador = Number(lineaEq?.pisoMinimo || lineaEq?.cantidad_horas || lineaEq?.horas || 8);
      } else {
        viaje.piso_minimo_estructurador = 8;
      }

      if (viaje.tipo_trayecto === 'RETORNO') {
        viaje.destino_nombre = viaje.sucursal_origen ? `Sucursal GSP ${viaje.sucursal_origen}` : 'Sucursal Temuco - Base GSP';
        viaje.destino_direccion = viaje.sucursal_origen ? `Base Operativa ${viaje.sucursal_origen}` : 'Camino Labranza KM 9.5, Temuco';
        viaje.origen_nombre = viaje.sucursal_destino ? `Sucursal GSP ${viaje.sucursal_destino}` : (viaje.obra_nombre || 'Faena Mandante');
        viaje.origen_direccion = viaje.sucursal_destino ? `Base Operativa ${viaje.sucursal_destino}` : (viaje.obra_direccion || 'Dirección de Faena');
      } else {
        viaje.origen_nombre = viaje.sucursal_origen ? `Sucursal GSP ${viaje.sucursal_origen}` : 'Sucursal Temuco - Base GSP';
        viaje.origen_direccion = viaje.sucursal_origen ? `Base Operativa ${viaje.sucursal_origen}` : 'Camino Labranza KM 9.5, Temuco';
        viaje.destino_nombre = viaje.sucursal_destino ? `Sucursal GSP ${viaje.sucursal_destino}` : viaje.obra_nombre;
        viaje.destino_direccion = viaje.sucursal_destino ? `Base Operativa ${viaje.sucursal_destino}` : viaje.obra_direccion;
      }

      return normalizarFotosViajeRow(viaje);
    }

    // 1.2 Si no existe aún la fila con ese token exacto, resolver por proyecto/equipo y verificar si existe viaje activo en BD
    const { id_proyecto, id_equipo } = await viajeModel.resolverContextoPorToken(token);
    if (id_proyecto && id_equipo) {
      const altTokenRes = await db.query(
        `SELECT token_viaje FROM tequ_log_desplazamiento WHERE id_proyecto = $1 AND id_equipo = $2 AND token_viaje IS NOT NULL AND token_viaje <> $3 ORDER BY id_log_desplazamiento DESC LIMIT 1`,
        [id_proyecto, id_equipo, token]
      );
      if (altTokenRes.rows.length > 0 && altTokenRes.rows[0].token_viaje) {
        return await viajeModel.getViajePorToken(altTokenRes.rows[0].token_viaje);
      }
    }
    if (id_proyecto) {
      const infoSql = `
        SELECT 
          p.id_proyecto,
          p.nombre_proyecto,
          p.codi_proyecto,
          COALESCE(p.es_interno, (p.json_field->'crm_v1'->>'es_requerimiento_interno')::boolean, false) AS es_interno,
          COALESCE(p.sucursal_origen, p.json_field->'crm_v1'->>'sucursal_origen') AS sucursal_origen,
          COALESCE(p.sucursal_destino, p.json_field->'crm_v1'->>'sucursal_destino') AS sucursal_destino,
          COALESCE(p.tipo_movimiento_interno, p.json_field->'crm_v1'->>'tipo_movimiento_interno') AS tipo_movimiento_interno,
          COALESCE(p.json_field->'crm_v1'->>'modalidad_trayecto', 'IDA_Y_VUELTA') AS modalidad_trayecto,
          COALESCE(
            p.json_field->'crm_v1'->'siteVisit'->>'obra_nombre',
            p.json_field->'crm_v1'->'opportunity'->>'nombre_obra',
            p.json_field->>'obra_nombre',
            p.json_field->'ejecucion_v1'->'cliente'->>'obra',
            p.nombre_proyecto
          ) AS obra_nombre,
          COALESCE(
            p.json_field->'crm_v1'->'siteVisit'->>'obra_direccion',
            p.json_field->'crm_v1'->'siteVisit'->>'direccion',
            p.json_field->'crm_v1'->'opportunity'->>'direccion_obra',
            p.json_field->'crm_v1'->'opportunity'->>'direccion',
            p.json_field->>'direccion_obra',
            p.json_field->'ejecucion_v1'->'cliente'->>'direccion_faena',
            'Faena Operacional GSP'
          ) AS obra_direccion,
          e.id_equipo,
          e.patente,
          COALESCE(e.tipo_equipo, 'GRUAS TELESCOPICAS') AS tipo_equipo,
          COALESCE(e.modelo, 'Maquinaria de Izaje') AS modelo,
          COALESCE(e.marca, 'GSP') AS marca,
          COALESCE(e.odometro_acumulado, 0) AS odometro_acumulado,
          COALESCE(e.horometro_chasis_acumulado, 0) AS horometro_chasis_acumulado,
          COALESCE(e.horometro_grua_acumulado, 0) AS horometro_grua_acumulado,
          u.id_user AS id_user_chofer,
          COALESCE(u.name_frst || ' ' || u.apellido_pat, 'Conductor Asignado') AS chofer_nombre,
          p.json_field->'crm_v1'->'lineas_servicio' AS lineas_servicio
        FROM tpry_proyecto p
        LEFT JOIN tequ_equipo e ON e.id_equipo = $2
        LEFT JOIN tpry_rel_persona rp ON rp.id_proyecto = p.id_proyecto 
          AND (rp.id_equipo = $2 OR $2 = 0)
          AND COALESCE(rp.estado_real, 'PROGRAMADO') NOT IN ('CANCELADO', 'REEMPLAZADO')
          AND (rp.rol_asignado ILIKE '%OPERADOR%' OR rp.rol_asignado ILIKE '%CHOFER%')
        LEFT JOIN tsec_users u ON u.id_user = rp.id_user
        WHERE p.id_proyecto = $1
        ORDER BY rp.orden_turno ASC LIMIT 1;
      `;
      const infoRes = await db.query(infoSql, [id_proyecto, id_equipo || 0]);
      if (infoRes.rows.length > 0) {
        const row = infoRes.rows[0];
        let pisoMin = 8;
        if (row.lineas_servicio && Array.isArray(row.lineas_servicio)) {
          const lEq = row.lineas_servicio.find(l => l.tipo?.toUpperCase().includes('GRUA') || l.equipo_asignado_id === row.id_equipo);
          pisoMin = Number(lEq?.pisoMinimo || lEq?.cantidad_horas || lEq?.horas || 8);
        }
        return {
          id_log_desplazamiento: null,
          id_proyecto: row.id_proyecto,
          id_equipo: row.id_equipo || null,
          id_user_chofer: row.id_user_chofer || null,
          patente: row.patente || 'S/P',
          tipo_trayecto: inferirTipoTrayectoDesdeLineas(row.lineas_servicio, row.id_equipo),
          fecha_salida_patio: null,
          fecha_llegada_faena: null,
          fecha_salida_faena: null,
          fecha_llegada_patio: null,
          latitud_salida_patio: null,
          longitud_salida_patio: null,
          latitud_llegada_faena: null,
          longitud_llegada_faena: null,
          km_inicial: null,
          km_final: null,
          horometro_inicial: null,
          horometro_final: null,
          foto_tablero_salida_path: null,
          foto_tablero_llegada_path: null,
          estado_trayecto: 'ASIGNADO',
          token_viaje: token,
          obs_termino: null,
          pings_ruta: [],
          nombre_proyecto: row.nombre_proyecto,
          codi_proyecto: row.codi_proyecto,
          es_interno: row.es_interno,
          sucursal_origen: row.sucursal_origen,
          sucursal_destino: row.sucursal_destino,
          tipo_movimiento_interno: row.tipo_movimiento_interno,
          modalidad_trayecto: row.modalidad_trayecto,
          obra_nombre: row.obra_nombre,
          obra_direccion: row.obra_direccion,
          origen_nombre: row.sucursal_origen ? `Sucursal GSP ${row.sucursal_origen}` : 'Sucursal Temuco - Base GSP',
          origen_direccion: row.sucursal_origen ? `Base Operativa ${row.sucursal_origen}` : 'Camino Labranza KM 9.5, Temuco',
          destino_nombre: row.sucursal_destino ? `Sucursal GSP ${row.sucursal_destino}` : row.obra_nombre,
          destino_direccion: row.sucursal_destino ? `Base Operativa ${row.sucursal_destino}` : row.obra_direccion,
          chofer_nombre: row.chofer_nombre || 'Sergio Gajardo',
          tipo_equipo: row.tipo_equipo,
          modelo: row.modelo,
          marca: row.marca,
          odometro_acumulado: Number(row.odometro_acumulado || 0),
          horometro_chasis_acumulado: Number(row.horometro_chasis_acumulado || 0),
          horometro_grua_acumulado: Number(row.horometro_grua_acumulado || 0),
          cantidad_estanques: (row.tipo_equipo && row.tipo_equipo.toUpperCase().includes('GRUA')) ? 2 : 1,
          lineas_servicio: row.lineas_servicio || [],
          piso_minimo_estructurador: pisoMin,
          cargas_combustible: []
        };
      }
    }

    return null;
  },

  // 2. Registrar Salida de Patio (Paso 1 - Con Creación/Insert Garantizado)
  async registrarSalida({ token_viaje, id_proyecto, id_equipo, id_user_chofer, km_inicial, horometro_inicial, combustible_salida, foto_salida, foto_odometro_salida, foto_horometro_salida, pin_hash, latitud, longitud, device_timestamp }) {
    if (!token_viaje) throw new Error('token_viaje requerido');

    const deviceTs = device_timestamp ? new Date(device_timestamp) : null;

    // 2.1 Verificar si ya existe fila para este token
    const checkSql = `SELECT id_log_desplazamiento, id_equipo FROM tequ_log_desplazamiento WHERE token_viaje = $1;`;
    const checkRes = await db.query(checkSql, [token_viaje]);

    let eqIdVal = id_equipo || (checkRes.rows[0] ? checkRes.rows[0].id_equipo : null);
    if (!eqIdVal) {
      const ctxEq = await viajeModel.resolverContextoPorToken(token_viaje);
      eqIdVal = ctxEq.id_equipo;
    }
    if (eqIdVal) {
      const eqAcumRes = await db.query(
        `SELECT COALESCE(odometro_acumulado, 0) AS odo, COALESCE(horometro_chasis_acumulado, 0) AS h_chasis
         FROM tequ_equipo WHERE id_equipo = $1`,
        [eqIdVal]
      );
      if (eqAcumRes.rows.length > 0) {
        const acum = eqAcumRes.rows[0];
        // REQ-1143 / SPEC-006 v1.6: Deshabilitación temporal de excepción bloqueante en odómetro de salida
        if (km_inicial !== undefined && km_inicial !== null && Number(km_inicial) > 0 && Number(acum.odo) > 0 && Number(km_inicial) < Number(acum.odo)) {
          console.warn(`[REQ-1143] Odómetro de salida (${km_inicial} km) menor al acumulado (${acum.odo} km) para equipo ${eqIdVal}. Se permite registro temporalmente.`);
        }
        if (horometro_inicial !== undefined && horometro_inicial !== null && Number(horometro_inicial) > 0 && Number(acum.h_chasis) > 0 && Number(horometro_inicial) < Number(acum.h_chasis)) {
          console.warn(`[REQ-1185] Horómetro de salida (${horometro_inicial} hrs) menor al acumulado (${acum.h_chasis} hrs) para equipo ${eqIdVal}. Restricción bloqueante deshabilitada.`);
        }
      }
      await db.query(
        `UPDATE tequ_equipo
         SET odometro_acumulado = GREATEST(COALESCE(odometro_acumulado, 0), COALESCE($1::numeric, 0)),
             horometro_chasis_acumulado = GREATEST(COALESCE(horometro_chasis_acumulado, 0), COALESCE($2::numeric, 0)),
             fecha_ultima_lectura = CURRENT_TIMESTAMP,
             fuente_ultima_lectura = 'VIAJE_SALIDA'
         WHERE id_equipo = $3`,
        [km_inicial || 0, horometro_inicial || 0, eqIdVal]
      );
    }

    if (checkRes.rows.length > 0) {
      // Ya existía -> Actualizar
      const updateSql = `
        UPDATE tequ_log_desplazamiento
        SET 
          km_inicial = $1,
          horometro_inicial = $2,
          foto_tablero_salida_path = COALESCE($3, $10, foto_tablero_salida_path),
          foto_odometro_salida_path = COALESCE($10, $3, foto_odometro_salida_path),
          foto_horometro_salida_path = COALESCE($11, foto_horometro_salida_path),
          pin_hash = $4,
          fecha_salida_patio = CASE WHEN tipo_trayecto = 'RETORNO' THEN fecha_salida_patio ELSE COALESCE(fecha_salida_patio, CURRENT_TIMESTAMP) END,
          fecha_salida_faena = CASE WHEN tipo_trayecto = 'RETORNO' THEN COALESCE(fecha_salida_faena, CURRENT_TIMESTAMP) ELSE fecha_salida_faena END,
          device_timestamp_salida = COALESCE(device_timestamp_salida, $5, CURRENT_TIMESTAMP),
          latitud_salida_patio = CASE WHEN tipo_trayecto = 'RETORNO' THEN latitud_salida_patio ELSE COALESCE(latitud_salida_patio, $6) END,
          longitud_salida_patio = CASE WHEN tipo_trayecto = 'RETORNO' THEN longitud_salida_patio ELSE COALESCE(longitud_salida_patio, $7) END,
          latitud_salida_faena = CASE WHEN tipo_trayecto = 'RETORNO' THEN COALESCE(latitud_salida_faena, $6) ELSE latitud_salida_faena END,
          longitud_salida_faena = CASE WHEN tipo_trayecto = 'RETORNO' THEN COALESCE(longitud_salida_faena, $7) ELSE longitud_salida_faena END,
          combustible_salida = COALESCE(combustible_salida, $8),
          estado_trayecto = CASE WHEN estado_trayecto IN ('ARRIBADO', 'LLEGADO', 'CONCLUIDO') THEN estado_trayecto ELSE 'EN_RUTA' END
        WHERE token_viaje = $9
        RETURNING *;
      `;
      const res = await db.query(updateSql, [
        km_inicial,
        horometro_inicial || null,
        foto_salida || null,
        pin_hash || null,
        deviceTs,
        latitud || null,
        longitud || null,
        combustible_salida ? JSON.stringify(combustible_salida) : null,
        token_viaje,
        foto_odometro_salida || null,
        foto_horometro_salida || null
      ]);
      const viajeActualizado = res.rows[0];

      if (viajeActualizado.id_proyecto) {
        try {
          if (viajeActualizado.tipo_trayecto === 'RETORNO') {
            await db.query(
              `UPDATE tpry_proyecto 
               SET json_field = jsonb_set(
                     COALESCE(json_field, '{}'::jsonb),
                     '{ejecucion_v1,retorno_iniciado}',
                     'true'::jsonb,
                     true
                   )
               WHERE id_proyecto = $1;`,
              [viajeActualizado.id_proyecto]
            );
          } else {
            await db.query(
              `UPDATE tpry_proyecto 
               SET id_proyecto_estado = 5,
                   json_field = jsonb_set(
                     jsonb_set(
                       COALESCE(json_field, '{}'::jsonb),
                       '{ejecucion_v1,viaje_iniciado}',
                       'true'::jsonb,
                       true
                     ),
                     '{ejecucion_v1,preparacion_salida,preparacion_finalizada}',
                     'true'::jsonb,
                     true
                   )
               WHERE id_proyecto = $1;`,
              [viajeActualizado.id_proyecto]
            );
          }
        } catch (ePry) {
          console.warn('Error al actualizar estado del proyecto en salida:', ePry.message);
        }
      }

      return normalizarFotosViajeRow(viajeActualizado);
    } else {
      // NO existía -> INSERT DIRECTO GARANTIZADO
      let idPry = id_proyecto;
      let idEq = id_equipo;
      let pat = 'S/P';

      if (!idPry || !idEq) {
        const ctx = await viajeModel.resolverContextoPorToken(token_viaje);
        if (!idPry) idPry = ctx.id_proyecto;
        if (!idEq) idEq = ctx.id_equipo;
      }

      if (idEq) {
        const eqRes = await db.query('SELECT patente FROM tequ_equipo WHERE id_equipo = $1', [idEq]);
        if (eqRes.rows.length > 0) pat = eqRes.rows[0].patente;
      }

      let tipoTrayectoInsert = 'IDA';
      if (idPry) {
        try {
          const pRes = await db.query(`SELECT json_field->'crm_v1'->'lineas_servicio' AS lineas_servicio FROM tpry_proyecto WHERE id_proyecto = $1`, [idPry]);
          if (pRes.rows.length > 0) {
            tipoTrayectoInsert = inferirTipoTrayectoDesdeLineas(pRes.rows[0].lineas_servicio, idEq);
          }
        } catch (e) {}
      }

      const insertSql = `
        INSERT INTO tequ_log_desplazamiento (
          id_proyecto,
          id_equipo,
          id_user_chofer,
          patente,
          tipo_trayecto,
          estado_trayecto,
          token_viaje,
          km_inicial,
          horometro_inicial,
          combustible_salida,
          foto_tablero_salida_path,
          foto_odometro_salida_path,
          foto_horometro_salida_path,
          pin_hash,
          fecha_salida_patio,
          device_timestamp_salida,
          latitud_salida_patio,
          longitud_salida_patio,
          pings_ruta
        ) VALUES (
          $1, $2, $3, $4, $16, 'EN_RUTA', $5,
          $6, $7, $8, COALESCE($9, $14), COALESCE($14, $9), $15, $10, CURRENT_TIMESTAMP, COALESCE($11, CURRENT_TIMESTAMP), $12, $13, '[]'::jsonb
        ) RETURNING *;
      `;
      const res = await db.query(insertSql, [
        idPry,
        idEq,
        id_user_chofer || null,
        pat,
        token_viaje,
        km_inicial,
        horometro_inicial || null,
        combustible_salida ? JSON.stringify(combustible_salida) : null,
        foto_salida || null,
        pin_hash || null,
        deviceTs,
        latitud || null,
        longitud || null,
        foto_odometro_salida || null,
        foto_horometro_salida || null,
        tipoTrayectoInsert
      ]);
      const viajeNuevo = res.rows[0];

      if (viajeNuevo.id_proyecto) {
        try {
          await db.query(
            `UPDATE tpry_proyecto 
             SET id_proyecto_estado = 5,
                 json_field = jsonb_set(
                   jsonb_set(
                     COALESCE(json_field, '{}'::jsonb),
                     '{ejecucion_v1,viaje_iniciado}',
                     'true'::jsonb,
                     true
                   ),
                   '{ejecucion_v1,preparacion_salida,preparacion_finalizada}',
                   'true'::jsonb,
                   true
                 )
             WHERE id_proyecto = $1;`,
            [viajeNuevo.id_proyecto]
          );
        } catch (ePry) {
          console.warn('Error al elevar estado del proyecto:', ePry.message);
        }
      }

      return normalizarFotosViajeRow(viajeNuevo);
    }
  },

  // 3. Registrar Ping de GPS para un viaje específico
  async registrarPingViaje(token_viaje, { latitud, longitud, velocidad_kmh }) {
    const pingObj = {
      lat: Number(latitud) || null,
      lng: Number(longitud) || null,
      kmh: Number(velocidad_kmh || 0),
      ts: new Date().toISOString()
    };
    const sql = `
      UPDATE tequ_log_desplazamiento
      SET pings_ruta = COALESCE(pings_ruta, '[]'::jsonb) || $1::jsonb
      WHERE token_viaje = $2
      RETURNING *;
    `;
    const res = await db.query(sql, [JSON.stringify([pingObj]), token_viaje]);
    if (res.rows.length === 0) throw new Error('Viaje no encontrado para registrar ping');
    return res.rows[0];
  },

  // 4. Registrar Llegada a Faena o Llegada a Patio (Paso 3)
  async registrarLlegada({
    token_viaje,
    km_final,
    horometro_final,
    horometro_grua_inicial,
    combustible_llegada,
    foto_llegada,
    foto_odometro_llegada,
    foto_horometro_camion_llegada,
    foto_horometro_grua_llegada,
    pin_hash,
    latitud,
    longitud,
    obs_termino,
    device_timestamp
  }) {
    const deviceTs = device_timestamp ? new Date(device_timestamp) : null;
    const prevViajeRes = await db.query(
      `SELECT id_equipo, km_inicial, horometro_inicial FROM tequ_log_desplazamiento WHERE token_viaje = $1`,
      [token_viaje]
    );
    if (prevViajeRes.rows.length > 0) {
      const pv = prevViajeRes.rows[0];
      // REQ-1143 / SPEC-006 v1.6: Deshabilitación temporal de excepción bloqueante en odómetro de llegada
      if (km_final !== undefined && km_final !== null && pv.km_inicial !== null && Number(km_final) < Number(pv.km_inicial)) {
        console.warn(`[REQ-1143] Odómetro de llegada (${km_final} km) menor a salida (${pv.km_inicial} km) en viaje ${token_viaje}. Se permite registro temporalmente.`);
      }
      if (horometro_final !== undefined && horometro_final !== null && pv.horometro_inicial !== null && Number(horometro_final) < Number(pv.horometro_inicial)) {
        console.warn(`[REQ-1185] Horómetro de llegada (${horometro_final} hrs) menor a salida (${pv.horometro_inicial} hrs) en viaje ${token_viaje}. Restricción bloqueante deshabilitada.`);
      }
      if (pv.id_equipo) {
        await db.query(
          `UPDATE tequ_equipo
           SET odometro_acumulado = GREATEST(COALESCE(odometro_acumulado, 0), COALESCE($1::numeric, 0)),
               horometro_chasis_acumulado = GREATEST(COALESCE(horometro_chasis_acumulado, 0), COALESCE($2::numeric, 0)),
               fecha_ultima_lectura = CURRENT_TIMESTAMP,
               fuente_ultima_lectura = 'VIAJE_LLEGADA'
           WHERE id_equipo = $3`,
          [km_final || 0, horometro_final || 0, pv.id_equipo]
        );
      }
    }
    const sql = `
      UPDATE tequ_log_desplazamiento
      SET 
        km_final = $1,
        horometro_final = $2,
        foto_tablero_llegada_path = COALESCE($3, $12, foto_tablero_llegada_path),
        foto_odometro_llegada_path = COALESCE($12, $3, foto_odometro_llegada_path),
        foto_horometro_camion_llegada_path = COALESCE($13, foto_horometro_camion_llegada_path),
        foto_horometro_grua_llegada_path = COALESCE($14, foto_horometro_grua_llegada_path),
        pin_hash = $4,
        fecha_llegada_faena = CASE WHEN tipo_trayecto = 'RETORNO' THEN fecha_llegada_faena ELSE CURRENT_TIMESTAMP END,
        fecha_llegada_patio = CASE WHEN tipo_trayecto = 'RETORNO' THEN CURRENT_TIMESTAMP ELSE fecha_llegada_patio END,
        device_timestamp_llegada = COALESCE($5, CURRENT_TIMESTAMP),
        latitud_llegada_faena = CASE WHEN tipo_trayecto = 'RETORNO' THEN latitud_llegada_faena ELSE $6 END,
        longitud_llegada_faena = CASE WHEN tipo_trayecto = 'RETORNO' THEN longitud_llegada_faena ELSE $7 END,
        latitud_llegada_patio = CASE WHEN tipo_trayecto = 'RETORNO' THEN $6 ELSE latitud_llegada_patio END,
        longitud_llegada_patio = CASE WHEN tipo_trayecto = 'RETORNO' THEN $7 ELSE longitud_llegada_patio END,
        obs_termino = $8,
        combustible_llegada = $9,
        horometro_grua_inicial = COALESCE($10, horometro_grua_inicial),
        estado_trayecto = CASE WHEN tipo_trayecto = 'RETORNO' THEN 'CONCLUIDO' ELSE 'ARRIBADO' END
      WHERE token_viaje = $11
      RETURNING *;
    `;
    const res = await db.query(sql, [
      km_final,
      horometro_final || null,
      foto_llegada || null,
      pin_hash || null,
      deviceTs,
      latitud || null,
      longitud || null,
      obs_termino || 'Arribo verificado con éxito',
      combustible_llegada ? JSON.stringify(combustible_llegada) : null,
      horometro_grua_inicial || null,
      token_viaje,
      foto_odometro_llegada || null,
      foto_horometro_camion_llegada || null,
      foto_horometro_grua_llegada || null
    ]);
    if (res.rows.length === 0) throw new Error('Viaje no encontrado para registrar llegada');
    const viajeTerminado = res.rows[0];

    // Si es viaje de RETORNO concluido en patio, liberar el equipo específico y registrar hito informativo sin cerrar la OT (REQ-1206)
    if (viajeTerminado.tipo_trayecto === 'RETORNO') {
      try {
        if (viajeTerminado.id_equipo) {
          await db.query(
            `UPDATE tequ_equipo 
             SET estado = 'DISPONIBLE' 
             WHERE id_equipo = $1;`,
            [viajeTerminado.id_equipo]
          );
        }
        if (viajeTerminado.id_proyecto) {
          const infoRetorno = JSON.stringify({
            id_equipo: viajeTerminado.id_equipo || null,
            fecha: new Date().toISOString()
          });
          await db.query(
            `UPDATE tpry_proyecto 
             SET json_field = jsonb_set(
               jsonb_set(
                 COALESCE(json_field, '{}'::jsonb),
                 '{ejecucion_v1}',
                 COALESCE(json_field->'ejecucion_v1', '{}'::jsonb),
                 true
               ),
               '{ejecucion_v1,ultimo_retorno_equipo}',
               $2::jsonb,
               true
             )
             WHERE id_proyecto = $1;`,
            [viajeTerminado.id_proyecto, infoRetorno]
          );
        }
      } catch (eCierre) {
        console.warn('[Retorno] Error liberando equipo o registrando retorno:', eCierre.message);
      }
    }

    return normalizarFotosViajeRow(viajeTerminado);
  },

  // 5. Registrar Carga de Combustible (Copec)
  async registrarCombustible({ token_viaje, tipo_estanque, litros, monto, foto_voucher, foto_tablero, id_autorizacion_copec, odometro, horometro, observacion }) {
    const viajeRes = await db.query(`SELECT id_proyecto, id_log_desplazamiento FROM tequ_log_desplazamiento WHERE token_viaje = $1`, [token_viaje]);
    if (viajeRes.rows.length === 0) throw new Error('Viaje no encontrado');
    const { id_proyecto, id_log_desplazamiento } = viajeRes.rows[0];

    const sql = `
      INSERT INTO tedp_costos_servicio (
        id_proyecto,
        id_log_desplazamiento,
        categoria_costo,
        monto_costo,
        litros_combustible,
        kilometraje_odometro,
        horometro_odometro,
        tipo_estanque,
        id_autorizacion_copec,
        numero_comprobante,
        archivo_comprobante_path,
        foto_tablero_path,
        observacion,
        estado_autorizacion
      ) VALUES ($1, $2, 'COMBUSTIBLE', $3, $4, $5, $6, $7, $8, $8, $9, $10, $11, 'APROBADO')
      RETURNING *;
    `;
    const res = await db.query(sql, [
      id_proyecto,
      id_log_desplazamiento,
      monto || 0,
      litros || 0,
      odometro || null,
      horometro || null,
      tipo_estanque || 'ESTANQUE_CHASIS',
      id_autorizacion_copec || null,
      foto_voucher || null,
      foto_tablero || null,
      observacion || null
    ]);
    return res.rows[0];
  },

  // 6. Crear o Asignar Viaje desde CRM
  async crearOObtenerViaje({ id_proyecto, id_equipo, id_user_chofer, patente, tipo_trayecto, token_viaje, fecha_programada }) {
    let choferFinal = id_user_chofer || null;
    if (!choferFinal && id_proyecto) {
      try {
        const chRes = await db.query(
          `SELECT id_user FROM tpry_rel_persona 
           WHERE id_proyecto = $1 AND (id_equipo = $2 OR $2 IS NULL) 
             AND COALESCE(estado_real, 'PROGRAMADO') NOT IN ('CANCELADO', 'REEMPLAZADO')
             AND (rol_asignado ILIKE '%OPERADOR%' OR rol_asignado ILIKE '%CHOFER%')
           ORDER BY orden_turno ASC LIMIT 1`,
          [id_proyecto, id_equipo || null]
        );
        if (chRes.rows.length > 0) choferFinal = chRes.rows[0].id_user;
      } catch (_) {}
    }

    const token = token_viaje || `vj_${id_proyecto}_${id_equipo}_${crypto.randomBytes(4).toString('hex')}`;

    let patenteFinal = patente || null;
    if (!patenteFinal && id_equipo) {
      try {
        const eqPatRes = await db.query(`SELECT patente FROM tequ_equipo WHERE id_equipo = $1 LIMIT 1`, [id_equipo]);
        if (eqPatRes.rows.length > 0 && eqPatRes.rows[0].patente) {
          patenteFinal = eqPatRes.rows[0].patente;
        }
      } catch (e) {}
    }

    let tipoTrayectoFinal = tipo_trayecto || 'IDA';
    if (!tipo_trayecto && id_proyecto) {
      try {
        const pRes = await db.query(`SELECT json_field->'crm_v1'->'lineas_servicio' AS lineas_servicio FROM tpry_proyecto WHERE id_proyecto = $1`, [id_proyecto]);
        if (pRes.rows.length > 0) {
          tipoTrayectoFinal = inferirTipoTrayectoDesdeLineas(pRes.rows[0].lineas_servicio, id_equipo);
        }
      } catch (e) {}
    }

    // Verificar si ya existe registro con este token_viaje o viaje activo (ASIGNADO / EN_RUTA) para (id_proyecto, id_equipo, tipo_trayecto)
    const checkSql = `
      SELECT id_log_desplazamiento
      FROM tequ_log_desplazamiento
      WHERE token_viaje = $1
         OR (
           id_proyecto = $2
           AND id_equipo = $3
           AND COALESCE(tipo_trayecto, 'IDA') = $4
           AND estado_trayecto IN ('ASIGNADO', 'EN_RUTA')
         )
      ORDER BY id_log_desplazamiento DESC
      LIMIT 1;
    `;
    const checkRes = await db.query(checkSql, [token, id_proyecto || null, id_equipo || null, tipoTrayectoFinal]);
    if (checkRes.rows.length > 0) {
      const updateSql = `
        UPDATE tequ_log_desplazamiento
        SET id_user_chofer = COALESCE($1, id_user_chofer),
            patente = COALESCE($2, patente),
            fecha_programada = COALESCE($3, fecha_programada),
            tipo_trayecto = COALESCE($5, tipo_trayecto)
        WHERE id_log_desplazamiento = $4
        RETURNING *;
      `;
      const upRes = await db.query(updateSql, [
        choferFinal || null,
        patenteFinal,
        fecha_programada || null,
        checkRes.rows[0].id_log_desplazamiento,
        tipoTrayectoFinal
      ]);
      return upRes.rows[0];
    }

    const insertSql = `
      INSERT INTO tequ_log_desplazamiento (
        id_proyecto, id_equipo, id_user_chofer, patente, tipo_trayecto,
        estado_trayecto, token_viaje, fecha_programada, pings_ruta
      ) VALUES ($1, $2, $3, $4, $5, 'ASIGNADO', $6, $7, '[]'::jsonb)
      RETURNING *;
    `;
    const res = await db.query(insertSql, [
      id_proyecto,
      id_equipo || null,
      choferFinal || null,
      patenteFinal,
      tipoTrayectoFinal,
      token,
      fecha_programada || null
    ]);
    return res.rows[0];
  },

  // 7. Listar viajes por proyecto (Para el CRM)
  async getViajesPorProyecto(id_proyecto) {
    const sql = `
      SELECT 
        v.*,
        COALESCE(v.patente, e.patente, 'S/P') AS patente,
        COALESCE(u.name_frst || ' ' || u.apellido_pat, 'Sin Conductor') AS chofer_nombre,
        u.email AS chofer_email,
        e.tipo_equipo,
        e.modelo,
        e.marca,
        COALESCE(rig.rigger_nombre, '') AS rigger_nombre,
        COALESCE(comb.total_litros, 0) AS total_litros,
        COALESCE(comb.total_gasto, 0) AS total_gasto
      FROM tequ_log_desplazamiento v
      LEFT JOIN tsec_users u ON v.id_user_chofer = u.id_user
      LEFT JOIN tequ_equipo e ON v.id_equipo = e.id_equipo
      LEFT JOIN LATERAL (
        SELECT u_rig.name_frst || ' ' || u_rig.apellido_pat AS rigger_nombre
        FROM tpry_rel_persona rp_rig
        JOIN tsec_users u_rig ON rp_rig.id_user = u_rig.id_user
        WHERE rp_rig.id_proyecto = v.id_proyecto
          AND (rp_rig.id_equipo = v.id_equipo OR rp_rig.id_equipo IS NULL)
          AND rp_rig.rol_asignado ILIKE '%RIGGER%'
          AND COALESCE(rp_rig.estado_real, 'PROGRAMADO') NOT IN ('CANCELADO', 'REEMPLAZADO')
        ORDER BY rp_rig.orden_turno ASC
        LIMIT 1
      ) rig ON TRUE
      LEFT JOIN (
        SELECT id_log_desplazamiento, SUM(litros_combustible) AS total_litros, SUM(monto_costo) AS total_gasto
        FROM tedp_costos_servicio
        WHERE categoria_costo = 'COMBUSTIBLE'
        GROUP BY id_log_desplazamiento
      ) comb ON v.id_log_desplazamiento = comb.id_log_desplazamiento
      WHERE v.id_proyecto = $1
      ORDER BY v.id_log_desplazamiento DESC;
    `;
    const res = await db.query(sql, [id_proyecto]);
    return res.rows.map(normalizarFotosViajeRow);
  },

  // 8. Obtener viaje activo o arribado para un usuario conductor (PWA)
  async getViajeActivoPorUsuario(id_user_chofer, options = {}) {
    const idProyectoPreferido = options?.id_proyecto ? Number(options.id_proyecto) : null;
    const params = idProyectoPreferido ? [id_user_chofer, idProyectoPreferido] : [id_user_chofer];
    const orderByPreferido = idProyectoPreferido
      ? 'CASE WHEN ld.id_proyecto = $2 THEN 0 ELSE 1 END ASC,'
      : '';

    const sql = `
      SELECT 
        ld.id_log_desplazamiento,
        ld.id_proyecto,
        ld.id_equipo,
        COALESCE(ld.patente, e.patente, 'S/P') AS patente,
        ld.tipo_trayecto,
        ld.estado_trayecto,
        ld.token_viaje,
        ld.fecha_programada,
        ld.fecha_salida_patio,
        ld.fecha_llegada_faena,
        ld.km_inicial,
        ld.km_final,
        ld.horometro_inicial,
        ld.horometro_final,
        p.nombre_proyecto,
        p.codi_proyecto,
        COALESCE(p.json_field->>'obra_nombre', p.json_field->'ejecucion_v1'->'cliente'->>'obra', p.nombre_proyecto) AS obra_nombre,
        COALESCE(p.json_field->>'cliente_nombre', p.json_field->'ejecucion_v1'->'cliente'->>'razon_social', 'Mandante GSP') AS cliente_nombre,
        COALESCE(p.json_field->>'direccion_obra', p.json_field->'ejecucion_v1'->'cliente'->>'direccion_faena', 'Faena Operacional GSP') AS obra_direccion,
        COALESCE(e.tipo_equipo, 'GRUAS TELESCOPICAS') AS tipo_equipo,
        COALESCE(e.modelo, 'Maquinaria de Izaje') AS modelo,
        COALESCE(e.marca, 'GSP') AS marca,
        COALESCE(e.odometro_acumulado, 0) AS odometro_acumulado,
        COALESCE(e.horometro_chasis_acumulado, 0) AS horometro_chasis_acumulado,
        COALESCE(e.horometro_grua_acumulado, 0) AS horometro_grua_acumulado
      FROM tequ_log_desplazamiento ld
      JOIN tpry_proyecto p ON ld.id_proyecto = p.id_proyecto
      LEFT JOIN tequ_equipo e ON ld.id_equipo = e.id_equipo
      WHERE ld.id_user_chofer = $1
        AND COALESCE(p.id_proyecto_estado, 0) IN (2, 3, 4, 5)
        AND COALESCE(ld.estado_trayecto, '') != 'FINALIZADO'
        AND NOT EXISTS (
          SELECT 1 FROM tits_informe_termino ti
          WHERE ti.id_proyecto = ld.id_proyecto AND ti.estado_its = 'CONCLUIDO'
        )
      ORDER BY
        ${orderByPreferido}
        CASE
          WHEN ld.tipo_trayecto = 'IDA' AND (
            ld.estado_trayecto = 'EN_RUTA'
            OR (COALESCE(ld.fecha_programada, ld.fecha_registro) AT TIME ZONE 'America/Santiago')::date = (NOW() AT TIME ZONE 'America/Santiago')::date
            OR EXISTS (
              SELECT 1 FROM tedp_reporte_avance ra
              WHERE ra.id_proyecto = ld.id_proyecto
                AND ra.fecha_reporte = (NOW() AT TIME ZONE 'America/Santiago')::date
                AND COALESCE(ra.estado_reporte, '') != 'ANULADO'
            )
          ) THEN 1
          WHEN ld.tipo_trayecto = 'IDA' THEN 2
          WHEN ld.tipo_trayecto = 'RETORNO' AND ld.estado_trayecto = 'EN_RUTA' THEN 3
          ELSE 4
        END ASC,
        ld.id_log_desplazamiento DESC
      LIMIT 1;
    `;
    const res = await db.query(sql, params);
    return normalizarFotosViajeRow(res.rows[0] || null);
  },

  async resolverColumnaObservacionViaje(conn = db) {
    try {
      const colRes = await conn.query(`
        SELECT column_name
        FROM information_schema.columns
        WHERE table_name = 'tequ_log_desplazamiento'
          AND column_name IN ('observaciones_ruta', 'obs_termino')
      `);
      const cols = new Set((colRes.rows || []).map(r => r.column_name));
      if (cols.has('observaciones_ruta')) return 'observaciones_ruta';
    } catch (_) {}
    return 'obs_termino';
  },

  // 8.B Cierre masivo de viajes pendientes al concluir una OT / ITS
  async cerrarViajesPendientesPorProyecto(id_proyecto, { id_user_cierre = null, motivo = 'CIERRE_AUTOMATICO_OT_CONCLUIDA', dbClient = null } = {}) {
    if (!id_proyecto) return [];
    const conn = dbClient || db;
    const obsCol = await viajeModel.resolverColumnaObservacionViaje(conn);
    const traza = `[${new Date().toISOString()}] ${motivo}${id_user_cierre ? ` (Usuario #${id_user_cierre})` : ''}`;

    const sql = `
      UPDATE tequ_log_desplazamiento
      SET estado_trayecto = 'FINALIZADO',
          fecha_llegada_faena = CASE WHEN COALESCE(tipo_trayecto, 'IDA') = 'IDA' THEN COALESCE(fecha_llegada_faena, NOW()) ELSE fecha_llegada_faena END,
          fecha_llegada_patio = CASE WHEN tipo_trayecto = 'RETORNO' THEN COALESCE(fecha_llegada_patio, NOW()) ELSE fecha_llegada_patio END,
          ${obsCol} = CASE WHEN COALESCE(${obsCol}, '') = '' THEN $2 ELSE ${obsCol} || E'\n' || $2 END
      WHERE id_proyecto = $1
        AND COALESCE(estado_trayecto, 'ASIGNADO') IN ('ASIGNADO', 'EN_RUTA')
      RETURNING *;
    `;
    const res = await conn.query(sql, [id_proyecto, traza]);
    return res.rows || [];
  },

  // 8.C Cierre administrativo individual de viaje por Control de Gestión PMO
  async cerrarViajeAdministrativo(id_log_desplazamiento, { id_user_cierre = null, motivo = 'Cierre administrativo Control de Gestión PMO', fecha_cierre = null } = {}) {
    if (!id_log_desplazamiento) return null;
    const obsCol = await viajeModel.resolverColumnaObservacionViaje(db);
    let tsCierre = fecha_cierre ? new Date(fecha_cierre) : new Date();
    if (Number.isNaN(tsCierre.getTime())) tsCierre = new Date();
    const traza = `[${new Date().toISOString()}] CIERRE_ADMIN_PMO: ${motivo}${id_user_cierre ? ` (Usuario #${id_user_cierre})` : ''}`;

    const sql = `
      UPDATE tequ_log_desplazamiento
      SET estado_trayecto = 'FINALIZADO',
          fecha_llegada_faena = CASE WHEN COALESCE(tipo_trayecto, 'IDA') = 'IDA' THEN COALESCE(fecha_llegada_faena, $2) ELSE fecha_llegada_faena END,
          fecha_llegada_patio = CASE WHEN tipo_trayecto = 'RETORNO' THEN COALESCE(fecha_llegada_patio, $2) ELSE fecha_llegada_patio END,
          ${obsCol} = CASE WHEN COALESCE(${obsCol}, '') = '' THEN $3 ELSE ${obsCol} || E'\n' || $3 END
      WHERE id_log_desplazamiento = $1
      RETURNING *;
    `;
    const res = await db.query(sql, [id_log_desplazamiento, tsCierre.toISOString(), traza]);
    return normalizarFotosViajeRow(res.rows[0] || null);
  },

  // 9. Crear o Asignar Viaje de Retorno al emitir el último Report Diario (REQ-988)
  async crearViajeRetorno({ id_proyecto, id_equipo, id_user_chofer, patente }) {
    if (!id_proyecto) throw new Error('id_proyecto es requerido para viaje de retorno');

    // Verificar si ya existe un viaje de retorno para este proyecto y equipo
    const checkSql = `
      SELECT * FROM tequ_log_desplazamiento 
      WHERE id_proyecto = $1 
        AND (id_equipo = $2 OR $2 IS NULL)
        AND (tipo_trayecto IN ('RETORNO', 'IDA_Y_VUELTA') OR fecha_llegada_patio IS NOT NULL)
      ORDER BY id_log_desplazamiento DESC LIMIT 1;
    `;
    const checkRes = await db.query(checkSql, [id_proyecto, id_equipo || null]);
    if (checkRes.rows.length > 0) {
      return checkRes.rows[0];
    }

    let pat = patente || 'S/P';
    if (!patente && id_equipo) {
      const eqRes = await db.query('SELECT patente FROM tequ_equipo WHERE id_equipo = $1', [id_equipo]);
      if (eqRes.rows.length > 0) pat = eqRes.rows[0].patente;
    }

    const token = `vj-ret-${id_proyecto}-${id_equipo || 0}-${crypto.randomBytes(3).toString('hex')}`;
    const insertSql = `
      INSERT INTO tequ_log_desplazamiento (
        id_proyecto, id_equipo, id_user_chofer, patente, tipo_trayecto,
        estado_trayecto, token_viaje, pings_ruta, fecha_programada
      ) VALUES ($1, $2, $3, $4, 'RETORNO', 'ASIGNADO', $5, '[]'::jsonb, CURRENT_TIMESTAMP)
      RETURNING *;
    `;
    const res = await db.query(insertSql, [id_proyecto, id_equipo || null, id_user_chofer || 55, pat, token]);
    return res.rows[0];
  }
};

module.exports = viajeModel;
