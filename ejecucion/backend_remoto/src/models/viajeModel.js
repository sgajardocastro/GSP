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

function resolverOffsetChileIso(fechaIso = '') {
  try {
    const refDate = /^\d{4}-\d{2}-\d{2}$/.test(String(fechaIso))
      ? new Date(`${fechaIso}T12:00:00Z`)
      : new Date();
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Santiago',
      timeZoneName: 'shortOffset'
    }).formatToParts(refDate);
    const tz = parts.find(p => p.type === 'timeZoneName')?.value || 'GMT-3';
    const m = tz.match(/GMT([+-])(\d{1,2})(?::(\d{2}))?/i);
    if (m) {
      const sign = m[1];
      const hh = String(m[2]).padStart(2, '0');
      const mm = String(m[3] || '00').padStart(2, '0');
      return `${sign}${hh}:${mm}`;
    }
  } catch (_) {}
  return '-03:00';
}

function sumarDiasYmd(fechaIso, dias = 1) {
  const [y, m, d] = String(fechaIso).split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + dias));
  return dt.toISOString().slice(0, 10);
}

function construirIntervaloViajeChile({ fecha_operativa, hora_salida, hora_llegada, colacion_minutos = 0 }) {
  const fOp = /^\d{4}-\d{2}-\d{2}$/.test(String(fecha_operativa || '').trim())
    ? String(fecha_operativa).trim()
    : new Date().toLocaleDateString('en-CA', { timeZone: 'America/Santiago' });
  const hSal = /^\d{2}:\d{2}/.test(String(hora_salida || '').trim()) ? String(hora_salida).trim().slice(0, 5) : '08:00';
  const hLleg = /^\d{2}:\d{2}/.test(String(hora_llegada || '').trim()) ? String(hora_llegada).trim().slice(0, 5) : hSal;

  const [sH, sM] = hSal.split(':').map(Number);
  const [lH, lM] = hLleg.split(':').map(Number);
  const salMin = sH * 60 + sM;
  const llegMin = lH * 60 + lM;
  const cruzaMedianoche = llegMin < salMin;
  const fLleg = cruzaMedianoche ? sumarDiasYmd(fOp, 1) : fOp;

  const offSal = resolverOffsetChileIso(fOp);
  const offLleg = resolverOffsetChileIso(fLleg);
  const tsSalida = new Date(`${fOp}T${hSal}:00${offSal}`);
  const tsLlegada = new Date(`${fLleg}T${hLleg}:00${offLleg}`);

  const colMin = (colacion_minutos !== undefined && colacion_minutos !== null && !Number.isNaN(Number(colacion_minutos)))
    ? Math.max(0, Math.round(Number(colacion_minutos)))
    : 0;
  const diffBrutoMs = Math.max(0, tsLlegada.getTime() - tsSalida.getTime());
  const diffNetoMs = Math.max(0, diffBrutoMs - colMin * 60000);
  const horasReales = Number((diffBrutoMs / 3600000).toFixed(2));
  const horasNetas = Number((diffNetoMs / 3600000).toFixed(2));
  const esMadrugada = Boolean(cruzaMedianoche || salMin < 360 || (llegMin > 0 && llegMin <= 360));

  return {
    fecha_operativa: fOp,
    hora_salida: hSal,
    hora_llegada: hLleg,
    cruza_medianoche: cruzaMedianoche,
    ts_salida_iso: tsSalida.toISOString(),
    ts_llegada_iso: tsLlegada.toISOString(),
    colacion_minutos: colMin,
    horas_viaje_reales: horasReales,
    horas_viaje_netas: horasNetas,
    es_madrugada_nocturno: esMadrugada
  };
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
  async crearOObtenerViaje({ id_proyecto, id_equipo, id_user_chofer, patente, tipo_trayecto, token_viaje, fecha_programada, forzar_nuevo_tramo = false }) {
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
    const checkRes = forzar_nuevo_tramo
      ? { rows: [] }
      : await db.query(checkSql, [token, id_proyecto || null, id_equipo || null, tipoTrayectoFinal]);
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

  // 7. Listar viajes por proyecto (Para el CRM y Control en Vivo — incluye extensión RRHH 1:1)
  async getViajesPorProyecto(id_proyecto) {
    const sql = `
      SELECT 
        v.*,
        COALESCE(v.patente, e.patente, 'S/P') AS patente,
        COALESCE(NULLIF(TRIM(COALESCE(u.name_frst, '') || ' ' || COALESCE(u.apellido_pat, '')), ''), 'Sin Conductor') AS chofer_nombre,
        u.email AS chofer_email,
        e.tipo_equipo,
        e.modelo,
        e.marca,
        COALESCE(rig.rigger_nombre, '') AS rigger_nombre,
        COALESCE(comb.total_litros, 0) AS total_litros,
        COALESCE(comb.total_gasto, 0) AS total_gasto,
        ext.id_rel_equipo,
        COALESCE(ext.origen_registro, 'PWA_V1') AS origen_registro,
        ext.client_uuid,
        ext.id_viaje_padre,
        COALESCE(ext.orden_tramo, 1) AS orden_tramo,
        ext.origen_tipo,
        ext.origen_nombre,
        ext.destino_tipo,
        ext.destino_nombre,
        COALESCE(
          to_char(ext.fecha_operativa, 'YYYY-MM-DD'),
          to_char(COALESCE(ext.fecha_salida_efectiva, v.fecha_salida_patio, v.fecha_salida_faena, v.fecha_llegada_faena, v.fecha_llegada_patio, v.fecha_programada, v.fecha_registro) AT TIME ZONE 'America/Santiago', 'YYYY-MM-DD')
        ) AS fecha_operativa_iso,
        ext.fecha_salida_efectiva,
        ext.fecha_llegada_efectiva,
        to_char(COALESCE(ext.fecha_salida_efectiva, v.fecha_salida_patio, v.fecha_salida_faena) AT TIME ZONE 'America/Santiago', 'HH24:MI') AS hora_salida_cl,
        to_char(COALESCE(ext.fecha_llegada_efectiva, v.fecha_llegada_faena, v.fecha_llegada_patio) AT TIME ZONE 'America/Santiago', 'HH24:MI') AS hora_llegada_cl,
        COALESCE(ext.colacion_minutos, 0) AS colacion_minutos,
        ext.horas_viaje_reales,
        ext.horas_viaje_pagar,
        ext.valor_hora_chofer,
        ext.viatico_monto_clp,
        COALESCE(ext.es_madrugada_nocturno, false) AS es_madrugada_nocturno,
        ext.folio_fisico,
        ext.id_doc_respaldo,
        ext.obs_rrhh,
        COALESCE(ext.validado_rrhh, false) AS validado_rrhh,
        ext.id_user_validador_rrhh,
        ext.fecha_validacion_rrhh,
        ext.codigo_fes_rrhh,
        COALESCE(ext.anulado, false) AS anulado
      FROM tequ_log_desplazamiento v
      LEFT JOIN tequ_log_desplazamiento_rrhh ext ON ext.id_log_desplazamiento = v.id_log_desplazamiento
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
        AND COALESCE(ext.anulado, false) = false
        AND COALESCE(v.estado_trayecto, '') <> 'ANULADO'
      ORDER BY COALESCE(ext.fecha_operativa, (COALESCE(ext.fecha_salida_efectiva, v.fecha_salida_patio, v.fecha_salida_faena, v.fecha_registro) AT TIME ZONE 'America/Santiago')::date) ASC,
               COALESCE(ext.orden_tramo, 1) ASC,
               v.id_log_desplazamiento ASC;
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
        AND COALESCE((p.json_field->'ejecucion_v1'->'cierre_operativo'->>'cerrado')::boolean, false) = false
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
  async crearViajeRetorno({ id_proyecto, id_equipo, id_user_chofer, patente, forzar_nuevo_tramo = false }) {
    if (!id_proyecto) throw new Error('id_proyecto es requerido para viaje de retorno');

    if (!forzar_nuevo_tramo) {
      const checkSql = `
        SELECT d.* FROM tequ_log_desplazamiento d
        LEFT JOIN tequ_log_desplazamiento_rrhh ext ON ext.id_log_desplazamiento = d.id_log_desplazamiento
        WHERE d.id_proyecto = $1 
          AND (d.id_equipo = $2 OR $2 IS NULL)
          AND COALESCE(ext.anulado, false) = false
          AND COALESCE(d.estado_trayecto, '') <> 'ANULADO'
          AND (d.tipo_trayecto IN ('RETORNO', 'IDA_Y_VUELTA') OR d.fecha_llegada_patio IS NOT NULL)
        ORDER BY d.id_log_desplazamiento DESC LIMIT 1;
      `;
      const checkRes = await db.query(checkSql, [id_proyecto, id_equipo || null]);
      if (checkRes.rows.length > 0) {
        return checkRes.rows[0];
      }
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
    const res = await db.query(insertSql, [id_proyecto, id_equipo || null, id_user_chofer || null, pat, token]);
    return res.rows[0];
  },

  // 10. SPEC-105 §14 / SPEC-088 §6.18 (REQ-1273): Obtener tarifa base SSOT para Chofer de Transporte
  async obtenerTarifaBaseChoferTracto(conn = db) {
    try {
      const r = await conn.query(
        `SELECT valor_hora FROM tpar_tarifa_operador
         WHERE activo = true AND UPPER(categoria_equipo) LIKE '%TRACTOCAMION%'
         ORDER BY id_tarifa_operador ASC LIMIT 1`
      );
      if (r.rows.length > 0 && Number(r.rows[0].valor_hora) > 0) {
        return Math.round(Number(r.rows[0].valor_hora));
      }
    } catch (_) {}
    return 7000;
  },

  // 11. Crear tramo de viaje independiente (1..N mismo equipo/día, madrugada, retorno desacoplado o multipunto)
  async crearViajeTramoPmo(payload = {}) {
    const {
      id_proyecto,
      id_equipo = null,
      id_rel_equipo = null,
      id_user_chofer = null,
      patente = null,
      tipo_trayecto = 'IDA',
      origen_registro = 'WEB_PMO',
      client_uuid = null,
      id_viaje_padre = null,
      orden_tramo = null,
      origen_tipo = null,
      origen_nombre = null,
      destino_tipo = null,
      destino_nombre = null,
      fecha_operativa,
      hora_salida,
      hora_llegada,
      colacion_minutos = 0,
      horas_viaje_pagar = null,
      valor_hora_chofer = null,
      viatico_monto_clp = null,
      folio_fisico = null,
      id_doc_respaldo = null,
      obs_rrhh = null,
      km_inicial = null,
      km_final = null,
      horometro_inicial = null,
      horometro_final = null,
      validacion_fes = null
    } = payload;

    if (!id_proyecto) throw new Error('id_proyecto es requerido');

    const client = await db.connect();
    try {
      await client.query('BEGIN');

      if (client_uuid) {
        const dup = await client.query(
          `SELECT d.*, ext.orden_tramo, ext.fecha_operativa, ext.horas_viaje_reales, ext.horas_viaje_pagar,
                  ext.valor_hora_chofer, ext.viatico_monto_clp, ext.es_madrugada_nocturno,
                  ext.validado_rrhh, ext.codigo_fes_rrhh, ext.folio_fisico, ext.id_doc_respaldo, ext.obs_rrhh
           FROM tequ_log_desplazamiento_rrhh ext
           JOIN tequ_log_desplazamiento d ON d.id_log_desplazamiento = ext.id_log_desplazamiento
           WHERE ext.client_uuid = $1 LIMIT 1`,
          [String(client_uuid).trim()]
        );
        if (dup.rows.length > 0) {
          await client.query('COMMIT');
          return { viaje: dup.rows[0], idempotent: true };
        }
      }

      const intervalo = construirIntervaloViajeChile({
        fecha_operativa,
        hora_salida,
        hora_llegada,
        colacion_minutos
      });

      let patFinal = patente || null;
      if (!patFinal && id_equipo) {
        const eqRes = await client.query('SELECT patente FROM tequ_equipo WHERE id_equipo = $1', [id_equipo]);
        if (eqRes.rows[0]?.patente) patFinal = eqRes.rows[0].patente;
      }

      const tipoUpper = ['IDA', 'RETORNO', 'IDA_Y_VUELTA', 'INTERNO_OBRAS'].includes(String(tipo_trayecto || '').toUpperCase())
        ? String(tipo_trayecto).toUpperCase()
        : 'IDA';

      let ordenTramoFinal = orden_tramo ? Number(orden_tramo) : 0;
      if (!ordenTramoFinal) {
        const ordRes = await client.query(
          `SELECT COALESCE(MAX(COALESCE(ext.orden_tramo, 1)), 0) + 1 AS next_tramo
           FROM tequ_log_desplazamiento d
           LEFT JOIN tequ_log_desplazamiento_rrhh ext ON ext.id_log_desplazamiento = d.id_log_desplazamiento
           WHERE d.id_proyecto = $1
             AND COALESCE(d.id_equipo, 0) = COALESCE($2::int, 0)
             AND COALESCE(ext.fecha_operativa, (COALESCE(d.fecha_salida_patio, d.fecha_salida_faena, d.fecha_registro) AT TIME ZONE 'America/Santiago')::date) = $3::date
             AND COALESCE(ext.anulado, false) = false
             AND COALESCE(d.estado_trayecto, '') <> 'ANULADO'`,
          [id_proyecto, id_equipo ? Number(id_equipo) : null, intervalo.fecha_operativa]
        );
        ordenTramoFinal = Number(ordRes.rows[0]?.next_tramo || 1);
      }

      const tarifaBase = await viajeModel.obtenerTarifaBaseChoferTracto(client);
      const hrsPagarFinal = (horas_viaje_pagar !== null && horas_viaje_pagar !== undefined && String(horas_viaje_pagar).trim() !== '')
        ? Math.max(0, Number(Number(horas_viaje_pagar).toFixed(2)))
        : intervalo.horas_viaje_netas;
      const valHoraFinal = (valor_hora_chofer !== null && valor_hora_chofer !== undefined && String(valor_hora_chofer).trim() !== '')
        ? Math.max(0, Math.round(Number(valor_hora_chofer)))
        : tarifaBase;
      const viaticoFinal = (viatico_monto_clp !== null && viatico_monto_clp !== undefined && String(viatico_monto_clp).trim() !== '')
        ? Math.max(0, Math.round(Number(viatico_monto_clp)))
        : (hrsPagarFinal > 0 ? 15000 : 0);

      const esRetorno = tipoUpper === 'RETORNO';
      const tokenViaje = `vj_pmo_${id_proyecto}_${id_equipo || 0}_t${ordenTramoFinal}_${crypto.randomBytes(4).toString('hex')}`;

      const insDesp = await client.query(
        `INSERT INTO tequ_log_desplazamiento (
           id_proyecto, id_equipo, id_user_chofer, patente, tipo_trayecto, estado_trayecto, token_viaje,
           fecha_programada,
           fecha_salida_patio, fecha_llegada_faena,
           fecha_salida_faena, fecha_llegada_patio,
           km_inicial, km_final, horometro_inicial, horometro_final,
           obs_termino, pings_ruta
         ) VALUES (
           $1, $2, $3, $4, $5, 'FINALIZADO', $6,
           $7::timestamptz,
           CASE WHEN $9::boolean THEN NULL ELSE $7::timestamptz END,
           CASE WHEN $9::boolean THEN NULL ELSE $8::timestamptz END,
           CASE WHEN $9::boolean THEN $7::timestamptz ELSE NULL END,
           CASE WHEN $9::boolean THEN $8::timestamptz ELSE NULL END,
           $10, $11, $12, $13,
           $14, '[]'::jsonb
         ) RETURNING *`,
        [
          id_proyecto,
          id_equipo ? Number(id_equipo) : null,
          id_user_chofer ? Number(id_user_chofer) : null,
          patFinal || 'S/P',
          tipoUpper,
          tokenViaje,
          intervalo.ts_salida_iso,
          intervalo.ts_llegada_iso,
          esRetorno,
          km_inicial !== null && km_inicial !== '' ? Number(km_inicial) : null,
          km_final !== null && km_final !== '' ? Number(km_final) : null,
          horometro_inicial !== null && horometro_inicial !== '' ? Number(horometro_inicial) : null,
          horometro_final !== null && horometro_final !== '' ? Number(horometro_final) : null,
          obs_rrhh || `Tramo #${ordenTramoFinal} (${tipoUpper}) registrado desde Control Operativo`
        ]
      );

      const idLog = insDesp.rows[0].id_log_desplazamiento;
      const codigoFesFinal = validacion_fes?.validado
        ? `FES-VIA-${idLog}-${Date.now().toString(36).toUpperCase()}`
        : null;
      const folioClean = folio_fisico ? String(folio_fisico).trim().toUpperCase().slice(0, 7) : null;

      const insExt = await client.query(
        `INSERT INTO tequ_log_desplazamiento_rrhh (
           id_log_desplazamiento, id_proyecto, id_rel_equipo, origen_registro, client_uuid,
           id_viaje_padre, orden_tramo, origen_tipo, origen_nombre, destino_tipo, destino_nombre,
           fecha_operativa, fecha_salida_efectiva, fecha_llegada_efectiva,
           colacion_minutos, horas_viaje_reales, es_madrugada_nocturno,
           folio_fisico, id_doc_respaldo, horas_viaje_pagar, valor_hora_chofer, viatico_monto_clp,
           obs_rrhh, validado_rrhh, id_user_validador_rrhh, fecha_validacion_rrhh, codigo_fes_rrhh
         ) VALUES (
           $1, $2, $3, $4, $5,
           $6, $7, $8, $9, $10, $11,
           $12::date, $13::timestamptz, $14::timestamptz,
           $15, $16, $17,
           $18, $19, $20, $21, $22,
           $23, $24, $25, $26, $27
         ) RETURNING *`,
        [
          idLog,
          id_proyecto,
          id_rel_equipo ? Number(id_rel_equipo) : null,
          origen_registro || 'WEB_PMO',
          client_uuid ? String(client_uuid).trim() : null,
          id_viaje_padre ? Number(id_viaje_padre) : null,
          ordenTramoFinal,
          origen_tipo || null,
          origen_nombre || null,
          destino_tipo || null,
          destino_nombre || null,
          intervalo.fecha_operativa,
          intervalo.ts_salida_iso,
          intervalo.ts_llegada_iso,
          intervalo.colacion_minutos,
          intervalo.horas_viaje_reales,
          intervalo.es_madrugada_nocturno,
          folioClean || null,
          id_doc_respaldo ? Number(id_doc_respaldo) : null,
          hrsPagarFinal,
          valHoraFinal,
          viaticoFinal,
          obs_rrhh || null,
          Boolean(validacion_fes?.validado),
          validacion_fes?.validado ? Number(validacion_fes.id_user_validador) : null,
          validacion_fes?.validado ? new Date().toISOString() : null,
          codigoFesFinal
        ]
      );

      await client.query('COMMIT');
      return {
        viaje: {
          ...insDesp.rows[0],
          ...insExt.rows[0],
          fecha_operativa_iso: intervalo.fecha_operativa,
          hora_salida_cl: intervalo.hora_salida,
          hora_llegada_cl: intervalo.hora_llegada
        },
        idempotent: false
      };
    } catch (e) {
      await client.query('ROLLBACK').catch(() => {});
      throw e;
    } finally {
      client.release();
    }
  },

  // 12. Actualizar tramo de viaje existente y su extensión RRHH
  async actualizarViajeTramoPmo(id_log_desplazamiento, payload = {}) {
    if (!id_log_desplazamiento) throw new Error('id_log_desplazamiento es requerido');
    const client = await db.connect();
    try {
      await client.query('BEGIN');
      const curRes = await client.query(
        `SELECT d.*,
                ext.id_rel_equipo, ext.origen_registro, ext.id_viaje_padre, ext.orden_tramo,
                ext.origen_tipo, ext.origen_nombre, ext.destino_tipo, ext.destino_nombre,
                to_char(ext.fecha_operativa, 'YYYY-MM-DD') AS fecha_op_iso,
                to_char(COALESCE(ext.fecha_salida_efectiva, d.fecha_salida_patio, d.fecha_salida_faena) AT TIME ZONE 'America/Santiago', 'HH24:MI') AS h_sal_cl,
                to_char(COALESCE(ext.fecha_llegada_efectiva, d.fecha_llegada_faena, d.fecha_llegada_patio) AT TIME ZONE 'America/Santiago', 'HH24:MI') AS h_lleg_cl,
                ext.colacion_minutos, ext.horas_viaje_reales, ext.horas_viaje_pagar,
                ext.valor_hora_chofer, ext.viatico_monto_clp, ext.folio_fisico, ext.id_doc_respaldo,
                ext.obs_rrhh, ext.validado_rrhh, ext.id_user_validador_rrhh, ext.fecha_validacion_rrhh, ext.codigo_fes_rrhh
         FROM tequ_log_desplazamiento d
         LEFT JOIN tequ_log_desplazamiento_rrhh ext ON ext.id_log_desplazamiento = d.id_log_desplazamiento
         WHERE d.id_log_desplazamiento = $1
         FOR UPDATE OF d`,
        [id_log_desplazamiento]
      );
      if (curRes.rows.length === 0) {
        await client.query('ROLLBACK');
        return null;
      }
      const cur = curRes.rows[0];

      const fOp = payload.fecha_operativa || cur.fecha_op_iso || new Date().toLocaleDateString('en-CA', { timeZone: 'America/Santiago' });
      const hSal = payload.hora_salida || cur.h_sal_cl || '08:00';
      const hLleg = payload.hora_llegada || cur.h_lleg_cl || hSal;
      const colMin = payload.colacion_minutos !== undefined ? payload.colacion_minutos : (cur.colacion_minutos ?? 0);

      const intervalo = construirIntervaloViajeChile({
        fecha_operativa: fOp,
        hora_salida: hSal,
        hora_llegada: hLleg,
        colacion_minutos: colMin
      });

      const idEq = payload.id_equipo !== undefined ? (payload.id_equipo ? Number(payload.id_equipo) : null) : cur.id_equipo;
      const idChof = payload.id_user_chofer !== undefined ? (payload.id_user_chofer ? Number(payload.id_user_chofer) : null) : cur.id_user_chofer;
      let patFinal = payload.patente || cur.patente || 'S/P';
      if (idEq && Number(idEq) !== Number(cur.id_equipo)) {
        const eqRes = await client.query('SELECT patente FROM tequ_equipo WHERE id_equipo = $1', [idEq]);
        if (eqRes.rows[0]?.patente) patFinal = eqRes.rows[0].patente;
      }

      const tipoUpper = payload.tipo_trayecto
        ? (['IDA', 'RETORNO', 'IDA_Y_VUELTA', 'INTERNO_OBRAS'].includes(String(payload.tipo_trayecto).toUpperCase())
            ? String(payload.tipo_trayecto).toUpperCase()
            : (cur.tipo_trayecto || 'IDA'))
        : (cur.tipo_trayecto || 'IDA');
      const esRetorno = tipoUpper === 'RETORNO';

      const upDesp = await client.query(
        `UPDATE tequ_log_desplazamiento
         SET id_equipo = $1,
             id_user_chofer = $2,
             patente = $3,
             tipo_trayecto = $4,
             fecha_salida_patio = CASE WHEN $7::boolean THEN NULL ELSE $5::timestamptz END,
             fecha_llegada_faena = CASE WHEN $7::boolean THEN NULL ELSE $6::timestamptz END,
             fecha_salida_faena = CASE WHEN $7::boolean THEN $5::timestamptz ELSE NULL END,
             fecha_llegada_patio = CASE WHEN $7::boolean THEN $6::timestamptz ELSE NULL END,
             obs_termino = COALESCE($8, obs_termino)
         WHERE id_log_desplazamiento = $9
         RETURNING *`,
        [
          idEq,
          idChof,
          patFinal,
          tipoUpper,
          intervalo.ts_salida_iso,
          intervalo.ts_llegada_iso,
          esRetorno,
          payload.obs_rrhh !== undefined ? payload.obs_rrhh : null,
          id_log_desplazamiento
        ]
      );

      const tarifaBase = await viajeModel.obtenerTarifaBaseChoferTracto(client);
      const hrsPagar = (payload.horas_viaje_pagar !== undefined && payload.horas_viaje_pagar !== null && String(payload.horas_viaje_pagar).trim() !== '')
        ? Math.max(0, Number(Number(payload.horas_viaje_pagar).toFixed(2)))
        : intervalo.horas_viaje_netas;
      const valHora = (payload.valor_hora_chofer !== undefined && payload.valor_hora_chofer !== null && String(payload.valor_hora_chofer).trim() !== '')
        ? Math.max(0, Math.round(Number(payload.valor_hora_chofer)))
        : (cur.valor_hora_chofer ?? tarifaBase);
      const viatico = (payload.viatico_monto_clp !== undefined && payload.viatico_monto_clp !== null && String(payload.viatico_monto_clp).trim() !== '')
        ? Math.max(0, Math.round(Number(payload.viatico_monto_clp)))
        : (cur.viatico_monto_clp ?? (hrsPagar > 0 ? 15000 : 0));
      const folioClean = payload.folio_fisico !== undefined
        ? (payload.folio_fisico ? String(payload.folio_fisico).trim().toUpperCase().slice(0, 7) : null)
        : (cur.folio_fisico || null);
      const idDocResp = payload.id_doc_respaldo !== undefined
        ? (payload.id_doc_respaldo ? Number(payload.id_doc_respaldo) : null)
        : (cur.id_doc_respaldo || null);

      const valFes = payload.validacion_fes;
      const validadoRrhhFinal = valFes?.validado ? true : Boolean(cur.validado_rrhh);
      const valUserFinal = valFes?.validado ? Number(valFes.id_user_validador) : (cur.id_user_validador_rrhh || null);
      const valFechaFinal = valFes?.validado ? new Date().toISOString() : (cur.fecha_validacion_rrhh || null);
      const codigoFesFinal = valFes?.validado
        ? `FES-VIA-${id_log_desplazamiento}-${Date.now().toString(36).toUpperCase()}`
        : (cur.codigo_fes_rrhh || null);

      const upExt = await client.query(
        `INSERT INTO tequ_log_desplazamiento_rrhh (
           id_log_desplazamiento, id_proyecto, id_rel_equipo, origen_registro,
           id_viaje_padre, orden_tramo, origen_tipo, origen_nombre, destino_tipo, destino_nombre,
           fecha_operativa, fecha_salida_efectiva, fecha_llegada_efectiva,
           colacion_minutos, horas_viaje_reales, es_madrugada_nocturno,
           folio_fisico, id_doc_respaldo, horas_viaje_pagar, valor_hora_chofer, viatico_monto_clp,
           obs_rrhh, validado_rrhh, id_user_validador_rrhh, fecha_validacion_rrhh, codigo_fes_rrhh, updated_at
         ) VALUES (
           $1, $2, $3, $4,
           $5, $6, $7, $8, $9, $10,
           $11::date, $12::timestamptz, $13::timestamptz,
           $14, $15, $16,
           $17, $18, $19, $20, $21,
           $22, $23, $24, $25, $26, NOW()
         )
         ON CONFLICT (id_log_desplazamiento) DO UPDATE SET
           id_rel_equipo = EXCLUDED.id_rel_equipo,
           orden_tramo = EXCLUDED.orden_tramo,
           origen_tipo = COALESCE(EXCLUDED.origen_tipo, tequ_log_desplazamiento_rrhh.origen_tipo),
           origen_nombre = COALESCE(EXCLUDED.origen_nombre, tequ_log_desplazamiento_rrhh.origen_nombre),
           destino_tipo = COALESCE(EXCLUDED.destino_tipo, tequ_log_desplazamiento_rrhh.destino_tipo),
           destino_nombre = COALESCE(EXCLUDED.destino_nombre, tequ_log_desplazamiento_rrhh.destino_nombre),
           fecha_operativa = EXCLUDED.fecha_operativa,
           fecha_salida_efectiva = EXCLUDED.fecha_salida_efectiva,
           fecha_llegada_efectiva = EXCLUDED.fecha_llegada_efectiva,
           colacion_minutos = EXCLUDED.colacion_minutos,
           horas_viaje_reales = EXCLUDED.horas_viaje_reales,
           es_madrugada_nocturno = EXCLUDED.es_madrugada_nocturno,
           folio_fisico = EXCLUDED.folio_fisico,
           id_doc_respaldo = EXCLUDED.id_doc_respaldo,
           horas_viaje_pagar = EXCLUDED.horas_viaje_pagar,
           valor_hora_chofer = EXCLUDED.valor_hora_chofer,
           viatico_monto_clp = EXCLUDED.viatico_monto_clp,
           obs_rrhh = EXCLUDED.obs_rrhh,
           validado_rrhh = EXCLUDED.validado_rrhh,
           id_user_validador_rrhh = EXCLUDED.id_user_validador_rrhh,
           fecha_validacion_rrhh = EXCLUDED.fecha_validacion_rrhh,
           codigo_fes_rrhh = EXCLUDED.codigo_fes_rrhh,
           updated_at = NOW()
         RETURNING *`,
        [
          id_log_desplazamiento,
          cur.id_proyecto,
          payload.id_rel_equipo !== undefined ? (payload.id_rel_equipo ? Number(payload.id_rel_equipo) : null) : (cur.id_rel_equipo || null),
          cur.origen_registro || 'WEB_PMO',
          payload.id_viaje_padre !== undefined ? (payload.id_viaje_padre ? Number(payload.id_viaje_padre) : null) : (cur.id_viaje_padre || null),
          payload.orden_tramo ? Number(payload.orden_tramo) : Number(cur.orden_tramo || 1),
          payload.origen_tipo ?? cur.origen_tipo ?? null,
          payload.origen_nombre ?? cur.origen_nombre ?? null,
          payload.destino_tipo ?? cur.destino_tipo ?? null,
          payload.destino_nombre ?? cur.destino_nombre ?? null,
          intervalo.fecha_operativa,
          intervalo.ts_salida_iso,
          intervalo.ts_llegada_iso,
          intervalo.colacion_minutos,
          intervalo.horas_viaje_reales,
          intervalo.es_madrugada_nocturno,
          folioClean,
          idDocResp,
          hrsPagar,
          valHora,
          viatico,
          payload.obs_rrhh !== undefined ? payload.obs_rrhh : (cur.obs_rrhh || null),
          validadoRrhhFinal,
          valUserFinal,
          valFechaFinal,
          codigoFesFinal
        ]
      );

      await client.query('COMMIT');
      return {
        ...upDesp.rows[0],
        ...upExt.rows[0],
        fecha_operativa_iso: intervalo.fecha_operativa,
        hora_salida_cl: intervalo.hora_salida,
        hora_llegada_cl: intervalo.hora_llegada
      };
    } catch (e) {
      await client.query('ROLLBACK').catch(() => {});
      throw e;
    } finally {
      client.release();
    }
  },

  // 13. Certificar/Validar viaje para RRHH con firma PIN FES
  async marcarValidacionRrhhViaje(id_log_desplazamiento, {
    id_user_validador,
    horas_viaje_pagar,
    valor_hora_chofer,
    viatico_monto_clp,
    folio_fisico,
    obs_rrhh
  } = {}) {
    const client = await db.connect();
    try {
      await client.query('BEGIN');
      const baseRes = await client.query(
        `SELECT d.*, ext.horas_viaje_reales, ext.horas_viaje_pagar AS ext_hrs_pagar,
                ext.valor_hora_chofer AS ext_val_hora, ext.viatico_monto_clp AS ext_viatico,
                ext.folio_fisico AS ext_folio, ext.obs_rrhh AS ext_obs,
                ext.fecha_operativa AS ext_fecha_op
         FROM tequ_log_desplazamiento d
         LEFT JOIN tequ_log_desplazamiento_rrhh ext ON ext.id_log_desplazamiento = d.id_log_desplazamiento
         WHERE d.id_log_desplazamiento = $1`,
        [id_log_desplazamiento]
      );
      if (baseRes.rows.length === 0) {
        await client.query('ROLLBACK');
        return null;
      }
      const b = baseRes.rows[0];
      const tarifaBase = await viajeModel.obtenerTarifaBaseChoferTracto(client);

      let hrsRealesCalc = b.horas_viaje_reales !== null && b.horas_viaje_reales !== undefined ? Number(b.horas_viaje_reales) : 0;
      if (hrsRealesCalc <= 0) {
        const sTs = b.fecha_salida_patio || b.fecha_salida_faena;
        const lTs = b.fecha_llegada_faena || b.fecha_llegada_patio;
        if (sTs && lTs) {
          hrsRealesCalc = Math.max(0, Number(((new Date(lTs) - new Date(sTs)) / 3600000).toFixed(2)));
        }
      }

      const hrsFinal = (horas_viaje_pagar !== undefined && horas_viaje_pagar !== null && String(horas_viaje_pagar).trim() !== '')
        ? Math.max(0, Number(Number(horas_viaje_pagar).toFixed(2)))
        : (b.ext_hrs_pagar !== null && b.ext_hrs_pagar !== undefined ? Number(b.ext_hrs_pagar) : hrsRealesCalc);
      const valHoraFinal = (valor_hora_chofer !== undefined && valor_hora_chofer !== null && String(valor_hora_chofer).trim() !== '')
        ? Math.max(0, Math.round(Number(valor_hora_chofer)))
        : (b.ext_val_hora ?? tarifaBase);
      const viaticoFinal = (viatico_monto_clp !== undefined && viatico_monto_clp !== null && String(viatico_monto_clp).trim() !== '')
        ? Math.max(0, Math.round(Number(viatico_monto_clp)))
        : (b.ext_viatico ?? (hrsFinal > 0 ? 15000 : 0));
      const folioFinal = folio_fisico !== undefined
        ? (folio_fisico ? String(folio_fisico).trim().toUpperCase().slice(0, 7) : null)
        : (b.ext_folio || null);
      const obsFinal = obs_rrhh !== undefined ? obs_rrhh : (b.ext_obs || null);
      const codigoFes = `FES-VIA-${id_log_desplazamiento}-${Date.now().toString(36).toUpperCase()}`;

      const upExt = await client.query(
        `INSERT INTO tequ_log_desplazamiento_rrhh (
           id_log_desplazamiento, id_proyecto, fecha_operativa,
           horas_viaje_reales, horas_viaje_pagar, valor_hora_chofer, viatico_monto_clp,
           folio_fisico, obs_rrhh,
           validado_rrhh, id_user_validador_rrhh, fecha_validacion_rrhh, codigo_fes_rrhh, updated_at
         ) VALUES (
           $1, $2, COALESCE($3::date, (COALESCE($4::timestamptz, CURRENT_TIMESTAMP) AT TIME ZONE 'America/Santiago')::date),
           $5, $6, $7, $8,
           $9, $10,
           true, $11, NOW(), $12, NOW()
         )
         ON CONFLICT (id_log_desplazamiento) DO UPDATE SET
           horas_viaje_pagar = EXCLUDED.horas_viaje_pagar,
           valor_hora_chofer = EXCLUDED.valor_hora_chofer,
           viatico_monto_clp = EXCLUDED.viatico_monto_clp,
           folio_fisico = EXCLUDED.folio_fisico,
           obs_rrhh = EXCLUDED.obs_rrhh,
           validado_rrhh = true,
           id_user_validador_rrhh = EXCLUDED.id_user_validador_rrhh,
           fecha_validacion_rrhh = NOW(),
           codigo_fes_rrhh = EXCLUDED.codigo_fes_rrhh,
           updated_at = NOW()
         RETURNING *`,
        [
          id_log_desplazamiento,
          b.id_proyecto,
          b.ext_fecha_op || null,
          b.fecha_salida_patio || b.fecha_salida_faena || b.fecha_registro || null,
          hrsRealesCalc,
          hrsFinal,
          valHoraFinal,
          viaticoFinal,
          folioFinal,
          obsFinal,
          id_user_validador,
          codigoFes
        ]
      );

      await client.query('COMMIT');
      return { ...b, ...upExt.rows[0] };
    } catch (e) {
      await client.query('ROLLBACK').catch(() => {});
      throw e;
    } finally {
      client.release();
    }
  },

  // 14. Anulación lógica auditada de un viaje / tramo
  async anularViajeTramoPmo(id_log_desplazamiento, { id_user = null, motivo = 'Anulado por Control de Gestión' } = {}) {
    const client = await db.connect();
    try {
      await client.query('BEGIN');
      const obsCol = await viajeModel.resolverColumnaObservacionViaje(client);
      const traza = `[${new Date().toISOString()}] ANULADO_PMO: ${motivo}${id_user ? ` (Usuario #${id_user})` : ''}`;
      const upDesp = await client.query(
        `UPDATE tequ_log_desplazamiento
         SET estado_trayecto = 'ANULADO',
             ${obsCol} = CASE WHEN COALESCE(${obsCol}, '') = '' THEN $2 ELSE ${obsCol} || E'\n' || $2 END
         WHERE id_log_desplazamiento = $1
         RETURNING *`,
        [id_log_desplazamiento, traza]
      );
      if (upDesp.rows.length === 0) {
        await client.query('ROLLBACK');
        return null;
      }
      await client.query(
        `INSERT INTO tequ_log_desplazamiento_rrhh (id_log_desplazamiento, id_proyecto, anulado, motivo_anulacion, updated_at)
         VALUES ($1, $2, true, $3, NOW())
         ON CONFLICT (id_log_desplazamiento) DO UPDATE SET
           anulado = true,
           motivo_anulacion = EXCLUDED.motivo_anulacion,
           updated_at = NOW()`,
        [id_log_desplazamiento, upDesp.rows[0].id_proyecto, motivo]
      );
      await client.query('COMMIT');
      return upDesp.rows[0];
    } catch (e) {
      await client.query('ROLLBACK').catch(() => {});
      throw e;
    } finally {
      client.release();
    }
  },

  // [PWA-V2] Endpoints desacoplados Inicio / Termino / Combustible
  async registrarInicioViajePwaV2({
    client_uuid,
    id_proyecto,
    id_equipo,
    id_user_chofer,
    tipo_trayecto = 'IDA',
    km_inicial,
    horometro_inicial,
    combustible_salida,
    id_doc_foto_odometro_salida,
    id_doc_foto_horometro_salida,
    pin_hash,
    latitud,
    longitud,
    device_timestamp
  }) {
    const cleanUuid = String(client_uuid || crypto.randomBytes(12).toString('hex')).replace(/[^a-zA-Z0-9]/g, '');
    const tokenDeterminista = 'v2_' + cleanUuid.slice(0, 24);
    const tipoFinal = String(tipo_trayecto || 'IDA').toUpperCase() === 'RETORNO' ? 'RETORNO' : 'IDA';
    const deviceTs = device_timestamp ? new Date(device_timestamp) : new Date();

    // Idempotencia por tokenDeterminista
    const dupRes = await db.query(
      'SELECT * FROM tequ_log_desplazamiento WHERE token_viaje = $1 LIMIT 1',
      [tokenDeterminista]
    );
    if (dupRes.rows.length > 0) {
      return { viaje: dupRes.rows[0], idempotent: true };
    }

    const fotoOdoPath = id_doc_foto_odometro_salida ? `/api/v1/storage/view/${Number(id_doc_foto_odometro_salida)}` : null;
    const fotoHoroPath = id_doc_foto_horometro_salida ? `/api/v1/storage/view/${Number(id_doc_foto_horometro_salida)}` : null;
    const fotoTableroPath = fotoOdoPath || fotoHoroPath;
    const combJson = combustible_salida !== undefined && combustible_salida !== null
      ? JSON.stringify(typeof combustible_salida === 'object' ? combustible_salida : { nivel: String(combustible_salida) })
      : null;

    // Actualizar acumulados de equipo sin bloqueo (cero throw si es menor)
    let pat = 'S/P';
    if (id_equipo) {
      try {
        const eqRes = await db.query(
          'SELECT patente, COALESCE(odometro_acumulado, 0) AS odo, COALESCE(horometro_chasis_acumulado, 0) AS h_chasis FROM tequ_equipo WHERE id_equipo = $1',
          [id_equipo]
        );
        if (eqRes.rows.length > 0) {
          pat = eqRes.rows[0].patente || 'S/P';
          if (km_inicial !== undefined && km_inicial !== null && Number(km_inicial) < Number(eqRes.rows[0].odo)) {
            console.warn(`[PWA-V2] Odómetro inicio (${km_inicial}) < acumulado (${eqRes.rows[0].odo}) para equipo ${id_equipo}`);
          }
          if (horometro_inicial !== undefined && horometro_inicial !== null && Number(horometro_inicial) < Number(eqRes.rows[0].h_chasis)) {
            console.warn(`[PWA-V2] Horómetro inicio (${horometro_inicial}) < acumulado (${eqRes.rows[0].h_chasis}) para equipo ${id_equipo}`);
          }
        }
        await db.query(
          `UPDATE tequ_equipo
           SET odometro_acumulado = GREATEST(COALESCE(odometro_acumulado, 0), COALESCE($1::numeric, 0)),
               horometro_chasis_acumulado = GREATEST(COALESCE(horometro_chasis_acumulado, 0), COALESCE($2::numeric, 0)),
               fecha_ultima_lectura = CURRENT_TIMESTAMP,
               fuente_ultima_lectura = 'PWA_V2_SALIDA'
           WHERE id_equipo = $3`,
          [km_inicial || 0, horometro_inicial || 0, id_equipo]
        );
      } catch (eqErr) {
        console.warn('[PWA-V2] Aviso actualizando equipo en inicio:', eqErr.message);
      }
    }

    // Buscar si existe fila ASIGNADO sin salida
    const asigRes = await db.query(
      `SELECT id_log_desplazamiento FROM tequ_log_desplazamiento
       WHERE id_proyecto = $1
         AND ($2::int IS NULL OR id_equipo = $2)
         AND COALESCE(tipo_trayecto, 'IDA') = $3
         AND estado_trayecto = 'ASIGNADO'
         AND fecha_salida_patio IS NULL
         AND fecha_salida_faena IS NULL
       ORDER BY id_log_desplazamiento DESC LIMIT 1`,
      [id_proyecto, id_equipo || null, tipoFinal]
    );

    let viajeRow;
    if (asigRes.rows.length > 0) {
      const upRes = await db.query(
        `UPDATE tequ_log_desplazamiento
         SET id_user_chofer = COALESCE($1, id_user_chofer),
             km_inicial = $2,
             horometro_inicial = $3,
             combustible_salida = COALESCE($4::jsonb, combustible_salida),
             foto_odometro_salida_path = COALESCE($5, foto_odometro_salida_path),
             foto_horometro_salida_path = COALESCE($6, foto_horometro_salida_path),
             foto_tablero_salida_path = COALESCE($7, foto_tablero_salida_path),
             pin_hash = COALESCE($8, pin_hash),
             device_timestamp_salida = $9::timestamp,
              fecha_salida_patio = CASE WHEN $10::text = 'IDA' THEN COALESCE(fecha_salida_patio, $9::timestamp) ELSE fecha_salida_patio END,
              fecha_salida_faena = CASE WHEN $10::text = 'RETORNO' THEN COALESCE(fecha_salida_faena, $9::timestamp) ELSE fecha_salida_faena END,
              latitud_salida_patio = CASE WHEN $10::text = 'IDA' THEN COALESCE($11::numeric, latitud_salida_patio) ELSE latitud_salida_patio END,
              longitud_salida_patio = CASE WHEN $10::text = 'IDA' THEN COALESCE($12::numeric, longitud_salida_patio) ELSE longitud_salida_patio END,
              latitud_salida_faena = CASE WHEN $10::text = 'RETORNO' THEN COALESCE($11::numeric, latitud_salida_faena) ELSE latitud_salida_faena END,
              longitud_salida_faena = CASE WHEN $10::text = 'RETORNO' THEN COALESCE($12::numeric, longitud_salida_faena) ELSE longitud_salida_faena END,
             estado_trayecto = 'EN_RUTA'
         WHERE id_log_desplazamiento = $13
         RETURNING *`,
        [
          id_user_chofer || null,
          km_inicial ?? null,
          horometro_inicial ?? null,
          combJson,
          fotoOdoPath,
          fotoHoroPath,
          fotoTableroPath,
          pin_hash || null,
          deviceTs,
          tipoFinal,
          latitud ?? null,
          longitud ?? null,
          asigRes.rows[0].id_log_desplazamiento
        ]
      );
      viajeRow = upRes.rows[0];
    } else {
      const insRes = await db.query(
        `INSERT INTO tequ_log_desplazamiento (
           id_proyecto, id_equipo, id_user_chofer, patente, tipo_trayecto, estado_trayecto, token_viaje,
           km_inicial, horometro_inicial, combustible_salida,
           foto_odometro_salida_path, foto_horometro_salida_path, foto_tablero_salida_path,
           pin_hash, device_timestamp_salida,
           fecha_salida_patio, fecha_salida_faena,
           latitud_salida_patio, longitud_salida_patio,
           latitud_salida_faena, longitud_salida_faena,
           pings_ruta
         ) VALUES (
           $1, $2, $3, $4, $5::text, 'EN_RUTA', $6,
           $7, $8, $9::jsonb,
           $10, $11, $12,
           $13, $14::timestamp,
           CASE WHEN $5::text = 'IDA' THEN $14::timestamp ELSE NULL END,
           CASE WHEN $5::text = 'RETORNO' THEN $14::timestamp ELSE NULL END,
           CASE WHEN $5::text = 'IDA' THEN $15::numeric ELSE NULL END,
           CASE WHEN $5::text = 'IDA' THEN $16::numeric ELSE NULL END,
           CASE WHEN $5::text = 'RETORNO' THEN $15::numeric ELSE NULL END,
           CASE WHEN $5::text = 'RETORNO' THEN $16::numeric ELSE NULL END,
           '[]'::jsonb
         ) RETURNING *`,
        [
          id_proyecto,
          id_equipo || null,
          id_user_chofer || null,
          pat,
          tipoFinal,
          tokenDeterminista,
          km_inicial ?? null,
          horometro_inicial ?? null,
          combJson,
          fotoOdoPath,
          fotoHoroPath,
          fotoTableroPath,
          pin_hash || null,
          deviceTs,
          latitud ?? null,
          longitud ?? null
        ]
      );
      viajeRow = insRes.rows[0];
    }

    try {
      const jsonKey = tipoFinal === 'RETORNO' ? 'retorno_iniciado' : 'viaje_iniciado';
      await db.query(
        `UPDATE tpry_proyecto
         SET json_field = jsonb_set(COALESCE(json_field, '{}'::jsonb), $1::text[], 'true'::jsonb, true)
         WHERE id_proyecto = $2`,
        [['ejecucion_v1', jsonKey], id_proyecto]
      );
    } catch (ePry) {
      console.warn('[PWA-V2] Aviso actualizando json_field en inicio:', ePry.message);
    }

    return { viaje: viajeRow, idempotent: false };
  },

  // 11. PWA V2: Término de Viaje Desacoplado e Idempotente (SPEC-130 §2.2.B)
  async registrarTerminoViajePwaV2({
    client_uuid,
    id_proyecto,
    id_equipo,
    id_user_chofer,
    destino_llegada = 'FAENA_CLIENTE',
    km_final,
    horometro_final,
    combustible_llegada,
    id_doc_foto_odometro_llegada,
    id_doc_foto_horometro_llegada,
    obs_termino,
    pin_hash,
    latitud,
    longitud,
    device_timestamp
  }) {
    const esRetorno = String(destino_llegada || 'FAENA_CLIENTE').toUpperCase() === 'PATIO_GSP';
    const tipoFinal = esRetorno ? 'RETORNO' : 'IDA';
    const estadoFinal = esRetorno ? 'CONCLUIDO' : 'ARRIBADO';
    const cleanUuid = String(client_uuid || crypto.randomBytes(12).toString('hex')).replace(/[^a-zA-Z0-9]/g, '');
    const tokenDeterminista = 'v2_fin_' + cleanUuid.slice(0, 20);
    const deviceTs = device_timestamp ? new Date(device_timestamp) : new Date();

    const dupRes = await db.query(
      'SELECT * FROM tequ_log_desplazamiento WHERE token_viaje = $1 LIMIT 1',
      [tokenDeterminista]
    );
    if (dupRes.rows.length > 0) {
      return { viaje: dupRes.rows[0], idempotent: true };
    }

    const fotoOdoPath = id_doc_foto_odometro_llegada ? `/api/v1/storage/view/${Number(id_doc_foto_odometro_llegada)}` : null;
    const fotoHoroPath = id_doc_foto_horometro_llegada ? `/api/v1/storage/view/${Number(id_doc_foto_horometro_llegada)}` : null;
    const fotoTableroPath = fotoOdoPath || fotoHoroPath;
    const combJson = combustible_llegada !== undefined && combustible_llegada !== null
      ? JSON.stringify(typeof combustible_llegada === 'object' ? combustible_llegada : { nivel: String(combustible_llegada) })
      : null;

    let pat = 'S/P';
    if (id_equipo) {
      try {
        const eqRes = await db.query('SELECT patente FROM tequ_equipo WHERE id_equipo = $1', [id_equipo]);
        if (eqRes.rows.length > 0) pat = eqRes.rows[0].patente || 'S/P';
        await db.query(
          `UPDATE tequ_equipo
           SET odometro_acumulado = GREATEST(COALESCE(odometro_acumulado, 0), COALESCE($1::numeric, 0)),
               horometro_chasis_acumulado = GREATEST(COALESCE(horometro_chasis_acumulado, 0), COALESCE($2::numeric, 0)),
               fecha_ultima_lectura = CURRENT_TIMESTAMP,
               fuente_ultima_lectura = 'PWA_V2_LLEGADA'
           WHERE id_equipo = $3`,
          [km_final || 0, horometro_final || 0, id_equipo]
        );
      } catch (eqErr) {
        console.warn('[PWA-V2] Aviso actualizando equipo en término:', eqErr.message);
      }
    }

    const openRes = await db.query(
      `SELECT id_log_desplazamiento FROM tequ_log_desplazamiento
       WHERE id_proyecto = $1
         AND ($2::int IS NULL OR id_equipo = $2)
         AND COALESCE(tipo_trayecto, 'IDA') = $3
         AND estado_trayecto IN ('ASIGNADO', 'EN_RUTA')
       ORDER BY id_log_desplazamiento DESC LIMIT 1`,
      [id_proyecto, id_equipo || null, tipoFinal]
    );

    let viajeTerminado;
    if (openRes.rows.length > 0) {
      const upRes = await db.query(
        `UPDATE tequ_log_desplazamiento
         SET id_user_chofer = COALESCE($1, id_user_chofer),
             km_final = $2,
             horometro_final = $3,
             combustible_llegada = COALESCE($4::jsonb, combustible_llegada),
             foto_odometro_llegada_path = COALESCE($5, foto_odometro_llegada_path),
             foto_horometro_camion_llegada_path = COALESCE($6, foto_horometro_camion_llegada_path),
             foto_tablero_llegada_path = COALESCE($7, foto_tablero_llegada_path),
             obs_termino = COALESCE($8, obs_termino),
             pin_hash = COALESCE($9, pin_hash),
             device_timestamp_llegada = $10::timestamp,
              fecha_llegada_faena = CASE WHEN $11::text = 'IDA' THEN $10::timestamp ELSE fecha_llegada_faena END,
              fecha_llegada_patio = CASE WHEN $11::text = 'RETORNO' THEN $10::timestamp ELSE fecha_llegada_patio END,
              latitud_llegada_faena = CASE WHEN $11::text = 'IDA' THEN COALESCE($12::numeric, latitud_llegada_faena) ELSE latitud_llegada_faena END,
              longitud_llegada_faena = CASE WHEN $11::text = 'IDA' THEN COALESCE($13::numeric, longitud_llegada_faena) ELSE longitud_llegada_faena END,
              latitud_llegada_patio = CASE WHEN $11::text = 'RETORNO' THEN COALESCE($12::numeric, latitud_llegada_patio) ELSE latitud_llegada_patio END,
              longitud_llegada_patio = CASE WHEN $11::text = 'RETORNO' THEN COALESCE($13::numeric, longitud_llegada_patio) ELSE longitud_llegada_patio END,
             estado_trayecto = $14
         WHERE id_log_desplazamiento = $15
         RETURNING *`,
        [
          id_user_chofer || null,
          km_final ?? null,
          horometro_final ?? null,
          combJson,
          fotoOdoPath,
          fotoHoroPath,
          fotoTableroPath,
          obs_termino || 'Arribo verificado con éxito',
          pin_hash || null,
          deviceTs,
          tipoFinal,
          latitud ?? null,
          longitud ?? null,
          estadoFinal,
          openRes.rows[0].id_log_desplazamiento
        ]
      );
      viajeTerminado = upRes.rows[0];
    } else {
      const insRes = await db.query(
        `INSERT INTO tequ_log_desplazamiento (
           id_proyecto, id_equipo, id_user_chofer, patente, tipo_trayecto, estado_trayecto, token_viaje,
           km_final, horometro_final, combustible_llegada,
           foto_odometro_llegada_path, foto_horometro_camion_llegada_path, foto_tablero_llegada_path,
           obs_termino, pin_hash, device_timestamp_llegada,
           fecha_llegada_faena, fecha_llegada_patio,
           latitud_llegada_faena, longitud_llegada_faena,
           latitud_llegada_patio, longitud_llegada_patio,
           pings_ruta
         ) VALUES (
           $1, $2, $3, $4, $5::text, $6, $7,
           $8, $9, $10::jsonb,
           $11, $12, $13,
           $14, $15, $16::timestamp,
           CASE WHEN $5::text = 'IDA' THEN $16::timestamp ELSE NULL END,
           CASE WHEN $5::text = 'RETORNO' THEN $16::timestamp ELSE NULL END,
           CASE WHEN $5::text = 'IDA' THEN $17::numeric ELSE NULL END,
           CASE WHEN $5::text = 'IDA' THEN $18::numeric ELSE NULL END,
           CASE WHEN $5::text = 'RETORNO' THEN $17::numeric ELSE NULL END,
           CASE WHEN $5::text = 'RETORNO' THEN $18::numeric ELSE NULL END,
           '[]'::jsonb
         ) RETURNING *`,
        [
          id_proyecto,
          id_equipo || null,
          id_user_chofer || null,
          pat,
          tipoFinal,
          estadoFinal,
          tokenDeterminista,
          km_final ?? null,
          horometro_final ?? null,
          combJson,
          fotoOdoPath,
          fotoHoroPath,
          fotoTableroPath,
          obs_termino || 'Arribo verificado con éxito',
          pin_hash || null,
          deviceTs,
          latitud ?? null,
          longitud ?? null
        ]
      );
      viajeTerminado = insRes.rows[0];
    }

    if (esRetorno && id_proyecto) {
      try {
        await db.query(
          `UPDATE tpry_proyecto
           SET json_field = jsonb_set(COALESCE(json_field, '{}'::jsonb), '{ejecucion_v1,retorno_concluido}', 'true'::jsonb, true)
           WHERE id_proyecto = $1`,
          [id_proyecto]
        );
      } catch (eRet) {
        console.warn('[PWA-V2] Aviso marcando retorno_concluido:', eRet.message);
      }
    }

    return { viaje: viajeTerminado, idempotent: false };
  },

  // 12. PWA V2: Carga de Combustible Desacoplada e Idempotente (SPEC-130 §2.2.C)
  async registrarCombustiblePwaV2({
    client_uuid,
    id_proyecto,
    id_equipo,
    tipo_estanque = 'ESTANQUE_CHASIS',
    litros,
    monto,
    odometro,
    horometro,
    numero_comprobante,
    id_doc_foto_voucher,
    id_doc_foto_tablero,
    observacion
  }) {
    const cleanUuid = String(client_uuid || crypto.randomBytes(12).toString('hex')).replace(/[^a-zA-Z0-9-]/g, '');
    const uuidTag = `[UUID:${cleanUuid}]`;

    const dupRes = await db.query(
      `SELECT * FROM tedp_costos_servicio
       WHERE id_proyecto = $1
         AND categoria_costo = 'COMBUSTIBLE'
         AND observacion LIKE '%' || $2 || '%'
       ORDER BY id_costo DESC LIMIT 1`,
      [id_proyecto, uuidTag]
    );
    if (dupRes.rows.length > 0) {
      return { costo: dupRes.rows[0], idempotent: true };
    }

    let idLogDesplazamiento = null;
    try {
      const logRes = await db.query(
        `SELECT id_log_desplazamiento FROM tequ_log_desplazamiento
         WHERE id_proyecto = $1 AND ($2::int IS NULL OR id_equipo = $2)
         ORDER BY id_log_desplazamiento DESC LIMIT 1`,
        [id_proyecto, id_equipo || null]
      );
      if (logRes.rows.length > 0) {
        idLogDesplazamiento = logRes.rows[0].id_log_desplazamiento;
      }
    } catch (_) {}

    const voucherPath = id_doc_foto_voucher ? `/api/v1/storage/view/${Number(id_doc_foto_voucher)}` : null;
    const tableroPath = id_doc_foto_tablero ? `/api/v1/storage/view/${Number(id_doc_foto_tablero)}` : null;
    const obsFinal = [observacion || '', uuidTag].filter(Boolean).join(' ').trim();
    const idAutCopec = numero_comprobante ? `${numero_comprobante}_DIRECTO_V2` : 'DIRECTO_V2';

    const insRes = await db.query(
      `INSERT INTO tedp_costos_servicio (
         id_proyecto, id_log_desplazamiento, categoria_costo, monto_costo, litros_combustible,
         kilometraje_odometro, horometro_odometro, tipo_estanque,
         id_autorizacion_copec, numero_comprobante, archivo_comprobante_path, foto_tablero_path,
         observacion, estado_autorizacion
       ) VALUES ($1, $2, 'COMBUSTIBLE', $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, 'APROBADO')
       RETURNING *`,
      [
        id_proyecto,
        idLogDesplazamiento,
        Number(monto || 0),
        Number(litros || 0),
        odometro ?? null,
        horometro ?? null,
        tipo_estanque || 'ESTANQUE_CHASIS',
        idAutCopec,
        numero_comprobante || null,
        voucherPath,
        tableroPath,
        obsFinal
      ]
    );

    return { costo: insRes.rows[0], idempotent: false };
  },

  // 13. PWA V2: Resumen de Viajes y Cargas de Combustible por Proyecto (SPEC-130 §2.2.D)
  async getResumenViajesProyectoPwaV2(id_proyecto) {
    const viajesRes = await db.query(
      `SELECT v.*, COALESCE(v.patente, e.patente, 'S/P') AS patente
       FROM tequ_log_desplazamiento v
       LEFT JOIN tequ_equipo e ON v.id_equipo = e.id_equipo
       WHERE v.id_proyecto = $1
       ORDER BY v.id_log_desplazamiento DESC`,
      [id_proyecto]
    );
    const combRes = await db.query(
      `SELECT id_costo, id_proyecto, id_log_desplazamiento, categoria_costo, monto_costo,
              litros_combustible, kilometraje_odometro, horometro_odometro, tipo_estanque,
              id_autorizacion_copec, numero_comprobante, archivo_comprobante_path, foto_tablero_path,
              observacion, estado_autorizacion, fecha_registro
       FROM tedp_costos_servicio
       WHERE id_proyecto = $1 AND categoria_costo = 'COMBUSTIBLE'
       ORDER BY id_costo DESC`,
      [id_proyecto]
    );
    return {
      viajes: viajesRes.rows,
      cargas_combustible: combRes.rows
    };
  }
};

module.exports = viajeModel;
