const crypto = require('crypto');
const viajeModel = require('../models/viajeModel');
const estadoPagoModel = require('../models/estadoPagoModel');

function contieneBase64Prohibido(obj, depth = 0) {
  if (!obj || depth > 4) return false;
  if (typeof obj === 'string') {
    const s = obj.trim();
    return s.startsWith('data:image/') || s.startsWith('data:application/pdf;base64') || s.startsWith('data:octet-stream;base64');
  }
  if (Array.isArray(obj)) return obj.some(item => contieneBase64Prohibido(item, depth + 1));
  if (typeof obj === 'object') return Object.values(obj).some(val => contieneBase64Prohibido(val, depth + 1));
  return false;
}

async function verificarPinFesRrhhViaje(dbConn, { id_user_validador, pin, pin_hash }) {
  const uid = Number(id_user_validador || 0);
  if (!uid) {
    return { ok: false, status: 400, error: 'id_user_validador es requerido para firmar con PIN FES.' };
  }
  const pinRaw = pin ? String(pin).trim() : '';
  const hashIn = pin_hash ? String(pin_hash).trim() : '';
  if (!pinRaw && !hashIn) {
    return { ok: false, status: 400, error: 'El PIN de 4 dígitos para Firma Electrónica Simple (FES) es obligatorio.' };
  }

  const uRes = await dbConn.query(
    `SELECT u.id_user, u.name_frst, u.apellido_pat, u.email, u.pass_hash_fes,
            COALESCE(ARRAY_AGG(UPPER(r.name_rol)) FILTER (WHERE r.name_rol IS NOT NULL), '{}') AS roles
     FROM tsec_users u
     LEFT JOIN tsec_user_roles ur ON ur.id_user = u.id_user
     LEFT JOIN tsec_roles r ON r.id_rol = ur.id_rol AND COALESCE(r.activo, true) = true
     WHERE u.id_user = $1
     GROUP BY u.id_user`,
    [uid]
  );
  if (uRes.rows.length === 0) {
    return { ok: false, status: 404, error: 'Usuario validador no encontrado.' };
  }
  const user = uRes.rows[0];
  const roles = Array.isArray(user.roles) ? user.roles : [];
  const emailLower = String(user.email || '').trim().toLowerCase();
  const autorizadoRbac =
    roles.includes('ADMIN') ||
    roles.includes('GSP_APROB') ||
    emailLower === 'controlflota@arriendosanpablo.cl';

  if (!autorizadoRbac) {
    return {
      ok: false,
      status: 403,
      code: 'FORBIDDEN_RRHH_FES',
      error: 'FORBIDDEN_RRHH_FES: Su perfil no está autorizado para certificar horas de viaje RRHH con PIN FES (requiere GSP_APROB o Admin).'
    };
  }
  if (!user.pass_hash_fes) {
    return { ok: false, status: 400, error: 'El usuario no tiene un PIN FES enrolado en su cuenta.' };
  }
  const computedHash = hashIn || crypto.createHash('sha256').update(pinRaw.toLowerCase()).digest('hex');
  if (computedHash.toLowerCase() !== String(user.pass_hash_fes).toLowerCase()) {
    return { ok: false, status: 401, error: 'PIN de Firma Electrónica Simple (FES) incorrecto.' };
  }
  return {
    ok: true,
    user,
    id_user_validador: user.id_user,
    nombre_validador: `${user.name_frst || ''} ${user.apellido_pat || ''}`.trim() || user.email
  };
}

const viajeController = {
  // 1. Obtener datos del viaje por token (Público / PWA)
  async getViajePorToken(req, res) {
    try {
      const { token } = req.params;
      const viaje = await viajeModel.getViajePorToken(token);
      if (!viaje) {
        return res.status(404).json({ error: 'Viaje no encontrado o token inválido' });
      }
      res.json(viaje);
    } catch (err) {
      console.error('Error al obtener viaje por token:', err);
      res.status(500).json({ error: err.message });
    }
  },

  // 2. Registrar Salida de Patio (Paso 1)
  async registrarSalida(req, res) {
    try {
      const { token } = req.params;
      const {
        km_inicial,
        horometro_inicial,
        combustible_salida,
        foto_salida,
        foto_odometro_salida,
        foto_horometro_salida,
        pin_hash,
        latitud,
        longitud,
        id_proyecto,
        id_equipo,
        id_user_chofer,
        device_timestamp
      } = req.body;

      if (!km_inicial || !pin_hash) {
        return res.status(400).json({ error: 'Odómetro y PIN son requeridos para iniciar salida' });
      }

      const actualizado = await viajeModel.registrarSalida({
        token_viaje: token,
        id_proyecto,
        id_equipo,
        id_user_chofer,
        km_inicial,
        horometro_inicial,
        combustible_salida,
        foto_salida,
        foto_odometro_salida,
        foto_horometro_salida,
        pin_hash,
        latitud,
        longitud,
        device_timestamp
      });

      res.json({ success: true, message: 'Salida de patio registrada exitosamente', data: actualizado });
    } catch (err) {
      console.error('Error registrando salida:', err);
      res.status(500).json({ error: err.message });
    }
  },

  // 3. Registrar Carga de Combustible (Copec)
  async registrarCombustible(req, res) {
    try {
      const { token } = req.params;
      const {
        tipo_estanque,
        litros,
        monto,
        foto_voucher,
        foto_tablero,
        id_autorizacion_copec,
        odometro,
        horometro,
        observacion
      } = req.body;

      const costoRegistrado = await viajeModel.registrarCombustible({
        token_viaje: token,
        tipo_estanque,
        litros,
        monto,
        foto_voucher,
        foto_tablero,
        id_autorizacion_copec,
        odometro,
        horometro,
        observacion
      });

      res.status(201).json({ success: true, message: 'Carga de combustible registrada exitosamente', data: costoRegistrado });
    } catch (err) {
      console.error('Error registrando combustible:', err);
      res.status(500).json({ error: err.message });
    }
  },

  // 4. Registrar Llegada a Faena (Paso 3)
  async registrarLlegada(req, res) {
    try {
      const { token } = req.params;
      const {
        km_final,
        horometro_final,
        horometro_grua,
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
      } = req.body;

      if (!km_final || !pin_hash) {
        return res.status(400).json({ error: 'Odómetro de llegada y PIN son requeridos' });
      }

      const hGrua = horometro_grua || horometro_grua_inicial || null;

      const actualizado = await viajeModel.registrarLlegada({
        token_viaje: token,
        km_final,
        horometro_final,
        horometro_grua_inicial: hGrua,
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
      });

      // Handoff Automático del Traslado (Requerimiento 3 / Spec 54 & Spec 49)
      if (actualizado && actualizado.id_proyecto) {
        try {
          await viajeController.procesarHandoffTraslado(actualizado, token);
        } catch (handoffErr) {
          console.warn('[Handoff Traslado] Error en handoff automático:', handoffErr.message);
        }
      }

      res.json({ success: true, message: 'Llegada a faena registrada exitosamente', data: actualizado });
    } catch (err) {
      console.error('Error registrando llegada:', err);
      res.status(500).json({ error: err.message });
    }
  },

  // 5. Ping de Telemetría GPS
  async registrarPing(req, res) {
    try {
      const { token } = req.params;
      const { latitud, longitud, velocidad_kmh } = req.body;

      const data = await viajeModel.registrarPingViaje(token, {
        latitud,
        longitud,
        velocidad_kmh
      });

      res.json({ success: true, message: 'Ping registrado', data });
    } catch (err) {
      console.error('Error registrando ping de viaje:', err);
      res.status(500).json({ error: err.message });
    }
  },

  // 6. Crear o Asignar Viaje desde el CRM
  async crearOAsignarViaje(req, res) {
    try {
      const {
        id_proyecto,
        id_equipo,
        id_user_chofer,
        patente,
        tipo_trayecto,
        token_viaje,
        fecha_programada,
        fecha_inspeccion_plan,
        hora_inspeccion_plan
      } = req.body;
      if (!id_proyecto || !id_equipo) {
        return res.status(400).json({ error: 'id_proyecto e id_equipo son requeridos' });
      }

      let fProg = fecha_programada || null;
      if (!fProg && fecha_inspeccion_plan) {
        const hora = (hora_inspeccion_plan && hora_inspeccion_plan.trim()) ? hora_inspeccion_plan.trim() : '08:00';
        fProg = `${fecha_inspeccion_plan}T${hora.length === 5 ? hora + ':00' : hora}`;
      }

      const viaje = await viajeModel.crearOObtenerViaje({
        id_proyecto,
        id_equipo,
        id_user_chofer,
        patente,
        tipo_trayecto,
        token_viaje,
        fecha_programada: fProg
      });

      res.status(201).json({ success: true, data: viaje });
    } catch (err) {
      console.error('Error al crear o asignar viaje:', err);
      res.status(500).json({ error: err.message });
    }
  },

  // 7. Listar Viajes de un Proyecto (CRM)
  async getViajesPorProyecto(req, res) {
    try {
      const { id_proyecto } = req.params;
      const viajes = await viajeModel.getViajesPorProyecto(id_proyecto);
      res.json(viajes);
    } catch (err) {
      console.error('Error al listar viajes por proyecto:', err);
      res.status(500).json({ error: err.message });
    }
  },

  // 8. Consultar viaje activo asignado a un usuario (PWA)
  async getViajeActivo(req, res) {
    try {
      const id_user = req.params?.id_user || req.user?.id_user || req.query.id_user;
      if (!id_user) {
        return res.status(400).json({ error: 'id_user es requerido' });
      }

      const id_proyecto = req.query?.id_proyecto ? Number(req.query.id_proyecto) : null;
      const viaje = await viajeModel.getViajeActivoPorUsuario(id_user, { id_proyecto });
      res.json({ activo: !!viaje, data: viaje });
    } catch (err) {
      console.error('Error al consultar viaje activo:', err);
      res.status(500).json({ error: err.message });
    }
  },

  // 8.B Cierre administrativo de viaje desde Control de Gestión PMO (REQ-1201)
  async cerrarViajeAdministrativo(req, res) {
    try {
      const idLog = Number(req.params.id_log || req.params.id_log_desplazamiento);
      if (!idLog) {
        return res.status(400).json({ success: false, error: 'id_log es requerido y debe ser numérico' });
      }
      const { id_user_cierre, id_user, motivo, fecha_cierre } = req.body || {};
      const userCierre = id_user_cierre || id_user || req.user?.id_user || null;

      const actualizado = await viajeModel.cerrarViajeAdministrativo(idLog, {
        id_user_cierre: userCierre,
        motivo: motivo || 'Cierre administrativo Control de Gestión PMO',
        fecha_cierre: fecha_cierre || null
      });

      if (!actualizado) {
        return res.status(404).json({ success: false, error: 'Viaje no encontrado' });
      }

      return res.status(200).json({
        success: true,
        message: 'Viaje cerrado administrativamente por Control de Gestión PMO.',
        data: actualizado
      });
    } catch (err) {
      console.error('Error en cierre administrativo de viaje:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
  },

  // 9. Handoff Automático: Cumplimiento de TRASLADO en Estructurador e Inyección en Report Diario / ITS
  async procesarHandoffTraslado(actualizado, token) {
    const db = require('../config/dbConfig');
    const idPry = actualizado.id_proyecto;
    if (!idPry) return;

    // 9.1 Obtener proyecto y estructurador
    const pryRes = await db.query('SELECT id_proyecto, codi_proyecto, json_field FROM tpry_proyecto WHERE id_proyecto = $1', [idPry]);
    if (pryRes.rows.length === 0) return;

    const proyecto = pryRes.rows[0];
    const jf = proyecto.json_field || {};
    const lineas = jf.crm_v1?.lineas_servicio || [];

    let lineaModificada = false;
    for (const l of lineas) {
      const tipo = (l.tipo || '').toUpperCase();
      const desc = (l.descripcion || '').toUpperCase();
      if (tipo.includes('TRASLADO') || desc.includes('TRASLADO') || desc.includes('FLETE')) {
        l.cumplido = true;
        l.estado = 'CUMPLIDO';
        l.fecha_cumplido = actualizado.fecha_llegada_faena || new Date().toISOString();
        l.token_viaje = token;
        l.id_log_desplazamiento = actualizado.id_log_desplazamiento;
        lineaModificada = true;
      }
    }

    if (lineaModificada) {
      await db.query('UPDATE tpry_proyecto SET json_field = $1 WHERE id_proyecto = $2', [JSON.stringify(jf), idPry]);
      console.log(`[Handoff Traslado] Ítem TRASLADO marcado como CUMPLIDO en OT ${proyecto.codi_proyecto}`);
    }

    // SPEC-088 §6.18 / SPEC-105 §14 (REQ-1273):
    // Se retira la inyección automática de filas 'FLT-*' en tedp_reporte_avance y tits_jornada_detalle.
    // Los viajes viven exclusivamente en tequ_log_desplazamiento (+ tequ_log_desplazamiento_rrhh) sin contaminar los Reports comerciales de faena.

    // 9.4 Pre-inicializar Horómetro Inicial de Grúa en Report Diario de Faena (Spec 49)
    if (actualizado.tipo_trayecto !== 'RETORNO' && actualizado.horometro_grua_inicial && actualizado.id_equipo) {
      try {
        const fechaHoy = new Date().toISOString().split('T')[0];
        const horaLleg = actualizado.fecha_llegada_faena 
          ? new Date(actualizado.fecha_llegada_faena).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false }) 
          : '08:30';
        const fGrua = actualizado.foto_horometro_grua_llegada_path || null;
        
        await db.query(`
          UPDATE tedp_reporte_avance
          SET horometro_inicio = $1,
              hora_inicio_faena = COALESCE(hora_inicio_faena, $2),
              foto_tablero_inicio = COALESCE(foto_tablero_inicio, $6)
          WHERE id_proyecto = $3 AND id_equipo = $4 AND fecha_reporte = $5 AND (token_report IS NULL OR token_report NOT LIKE 'FLT-%');
        `, [Number(actualizado.horometro_grua_inicial), horaLleg, idPry, actualizado.id_equipo, fechaHoy, fGrua]);
        console.log(`[Handoff Traslado] Horómetro Inicial de Grúa pre-cargado: ${actualizado.horometro_grua_inicial} hrs con foto en OT ${idPry}`);
      } catch (errRep) {
        console.warn('[Handoff Traslado] Advertencia pre-cargando horómetro de grúa:', errRep.message);
      }
    }
  },

  // 10. SPEC-105 §14 / SPEC-088 §6.18 (REQ-1273): Registrar nuevo viaje/tramo independiente (1..N mismo equipo/día, madrugada, retorno)
  async crearViajeTramoPmo(req, res) {
    try {
      if (contieneBase64Prohibido(req.body)) {
        return res.status(422).json({
          success: false,
          error: 'LG_STORAGE_VIOLATION: Está prohibido enviar archivos o imágenes en Base64. Suba el archivo a /api/v1/storage/upload y envíe id_doc_respaldo.'
        });
      }
      const { id_proyecto, folio_fisico, pin, pass_fes, pin_hash, pass_hash_fes, id_user_validador } = req.body || {};
      if (!id_proyecto) {
        return res.status(400).json({ success: false, error: 'id_proyecto es requerido' });
      }
      if (folio_fisico && String(folio_fisico).trim().length > 7) {
        return res.status(400).json({ success: false, error: 'El Folio Físico no puede exceder los 7 caracteres.' });
      }

      let validacionFes = null;
      if (pin || pass_fes || pin_hash || pass_hash_fes) {
        const db = require('../config/dbConfig');
        const checkFes = await verificarPinFesRrhhViaje(db, {
          id_user_validador: id_user_validador || req.user?.id_user,
          pin: pin || pass_fes,
          pin_hash: pin_hash || pass_hash_fes
        });
        if (!checkFes.ok) {
          return res.status(checkFes.status).json({ success: false, code: checkFes.code, error: checkFes.error });
        }
        validacionFes = { validado: true, id_user_validador: checkFes.id_user_validador };
      }

      const out = await viajeModel.crearViajeTramoPmo({
        ...req.body,
        validacion_fes: validacionFes
      });

      return res.status(out.idempotent ? 200 : 201).json({
        success: true,
        idempotent: out.idempotent,
        message: validacionFes?.validado
          ? 'Viaje registrado y certificado con PIN FES para RRHH.'
          : 'Viaje registrado exitosamente.',
        data: out.viaje
      });
    } catch (err) {
      console.error('[crearViajeTramoPmo] Error:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
  },

  // 11. Editar viaje/tramo existente (y opcionalmente certificar con PIN FES en el mismo paso)
  async actualizarViajeTramoPmo(req, res) {
    try {
      if (contieneBase64Prohibido(req.body)) {
        return res.status(422).json({
          success: false,
          error: 'LG_STORAGE_VIOLATION: Está prohibido enviar archivos o imágenes en Base64. Suba el archivo a /api/v1/storage/upload y envíe id_doc_respaldo.'
        });
      }
      const idLog = Number(req.params.id_log || req.params.id_log_desplazamiento);
      if (!idLog) {
        return res.status(400).json({ success: false, error: 'id_log numérico es requerido' });
      }
      const { folio_fisico, pin, pass_fes, pin_hash, pass_hash_fes, id_user_validador } = req.body || {};
      if (folio_fisico && String(folio_fisico).trim().length > 7) {
        return res.status(400).json({ success: false, error: 'El Folio Físico no puede exceder los 7 caracteres.' });
      }

      let validacionFes = null;
      if (pin || pass_fes || pin_hash || pass_hash_fes) {
        const db = require('../config/dbConfig');
        const checkFes = await verificarPinFesRrhhViaje(db, {
          id_user_validador: id_user_validador || req.user?.id_user,
          pin: pin || pass_fes,
          pin_hash: pin_hash || pass_hash_fes
        });
        if (!checkFes.ok) {
          return res.status(checkFes.status).json({ success: false, code: checkFes.code, error: checkFes.error });
        }
        validacionFes = { validado: true, id_user_validador: checkFes.id_user_validador };
      }

      const actualizado = await viajeModel.actualizarViajeTramoPmo(idLog, {
        ...req.body,
        validacion_fes: validacionFes
      });
      if (!actualizado) {
        return res.status(404).json({ success: false, error: 'Viaje no encontrado' });
      }
      return res.status(200).json({
        success: true,
        message: validacionFes?.validado
          ? 'Viaje actualizado y validado con PIN FES para RRHH.'
          : 'Viaje actualizado exitosamente.',
        data: actualizado
      });
    } catch (err) {
      console.error('[actualizarViajeTramoPmo] Error:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
  },

  // 12. Validar viaje con PIN FES para liquidación RRHH (SPEC-105 §14)
  async validarViajeRrhhFes(req, res) {
    try {
      const idLog = Number(req.params.id_log || req.params.id_log_desplazamiento);
      if (!idLog) {
        return res.status(400).json({ success: false, error: 'id_log numérico es requerido' });
      }
      const { pin, pass_fes, pin_hash, pass_hash_fes, id_user_validador, folio_fisico } = req.body || {};
      if (folio_fisico && String(folio_fisico).trim().length > 7) {
        return res.status(400).json({ success: false, error: 'El Folio Físico no puede exceder los 7 caracteres.' });
      }

      const db = require('../config/dbConfig');
      const checkFes = await verificarPinFesRrhhViaje(db, {
        id_user_validador: id_user_validador || req.user?.id_user,
        pin: pin || pass_fes,
        pin_hash: pin_hash || pass_hash_fes
      });
      if (!checkFes.ok) {
        return res.status(checkFes.status).json({ success: false, code: checkFes.code, error: checkFes.error });
      }

      const validado = await viajeModel.marcarValidacionRrhhViaje(idLog, {
        ...req.body,
        id_user_validador: checkFes.id_user_validador
      });
      if (!validado) {
        return res.status(404).json({ success: false, error: 'Viaje no encontrado' });
      }
      return res.status(200).json({
        success: true,
        message: `Viaje #${idLog} certificado con PIN FES (${validado.codigo_fes_rrhh}) para RRHH.`,
        data: validado
      });
    } catch (err) {
      console.error('[validarViajeRrhhFes] Error:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
  },

  // 13. Anular viaje/tramo de forma lógica y auditada
  async anularViajeTramoPmo(req, res) {
    try {
      const idLog = Number(req.params.id_log || req.params.id_log_desplazamiento);
      if (!idLog) {
        return res.status(400).json({ success: false, error: 'id_log numérico es requerido' });
      }
      const { id_user, motivo } = req.body || {};
      const anulado = await viajeModel.anularViajeTramoPmo(idLog, {
        id_user: id_user || req.user?.id_user || null,
        motivo: motivo || 'Anulado por Control de Gestión PMO'
      });
      if (!anulado) {
        return res.status(404).json({ success: false, error: 'Viaje no encontrado' });
      }
      return res.status(200).json({
        success: true,
        message: `Viaje #${idLog} anulado correctamente.`,
        data: anulado
      });
    } catch (err) {
      console.error('[anularViajeTramoPmo] Error:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
  },

  // [PWA-V2] Endpoints desacoplados Inicio / Termino / Combustible
  async registrarInicioPwaV2(req, res) {
    try {
      const { id_proyecto } = req.body;
      if (!id_proyecto) {
        return res.status(400).json({ success: false, error: 'id_proyecto es requerido' });
      }
      const result = await viajeModel.registrarInicioViajePwaV2({
        ...req.body,
        id_user_chofer: req.body.id_user_chofer || req.user?.id_user || null
      });
      return res.status(200).json({
        success: true,
        idempotent: result.idempotent,
        data: result.viaje
      });
    } catch (err) {
      console.error('[PWA-V2] Error en registrarInicioPwaV2:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
  },

  // 11. PWA V2: Término de Viaje Desacoplado (SPEC-130 §2.2.B)
  async registrarTerminoPwaV2(req, res) {
    try {
      const { id_proyecto } = req.body;
      if (!id_proyecto) {
        return res.status(400).json({ success: false, error: 'id_proyecto es requerido' });
      }
      const result = await viajeModel.registrarTerminoViajePwaV2({
        ...req.body,
        id_user_chofer: req.body.id_user_chofer || req.user?.id_user || null
      });

      if (result.viaje && result.viaje.id_proyecto) {
        try {
          await viajeController.procesarHandoffTraslado(result.viaje, result.viaje.token_viaje);
        } catch (handoffErr) {
          console.warn('[PWA-V2] Aviso en procesarHandoffTraslado:', handoffErr.message);
        }
      }

      return res.status(200).json({
        success: true,
        idempotent: result.idempotent,
        data: result.viaje
      });
    } catch (err) {
      console.error('[PWA-V2] Error en registrarTerminoPwaV2:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
  },

  // 12. PWA V2: Carga de Combustible Desacoplada (SPEC-130 §2.2.C)
  async registrarCombustiblePwaV2(req, res) {
    try {
      const { id_proyecto } = req.body;
      if (!id_proyecto) {
        return res.status(400).json({ success: false, error: 'id_proyecto es requerido' });
      }
      const result = await viajeModel.registrarCombustiblePwaV2(req.body);
      return res.status(200).json({
        success: true,
        idempotent: result.idempotent,
        data: result.costo
      });
    } catch (err) {
      console.error('[PWA-V2] Error en registrarCombustiblePwaV2:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
  },

  // 13. PWA V2: Resumen de Viajes y Cargas de Combustible por Proyecto (SPEC-130 §2.2.D)
  async getResumenViajesProyectoPwaV2(req, res) {
    try {
      const { id_proyecto } = req.params;
      if (!id_proyecto) {
        return res.status(400).json({ success: false, error: 'id_proyecto es requerido' });
      }
      const resumen = await viajeModel.getResumenViajesProyectoPwaV2(Number(id_proyecto));
      return res.status(200).json({
        success: true,
        ...resumen
      });
    } catch (err) {
      console.error('[PWA-V2] Error en getResumenViajesProyectoPwaV2:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
  }
};

module.exports = viajeController;
