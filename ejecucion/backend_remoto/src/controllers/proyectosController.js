const ProyectoModel = require("../models/proyectoModel.js");
const EquipoProyectoModel = require("../models/equipoProyectoModel.js"); // ✅ nuevo
const pool = require("../config/postgresPool.js");
const notificacionService = require("../services/notificacionService.js");
const { esUsuarioAutorizadoBiblioteca, evaluarPilaresREF } = require("../services/refBibliotecaService.js");
const { verificarUsuarioJwtRequest } = require("../middleware/authMiddleware.js");

const proyecto = new ProyectoModel();
const equipoProyecto = new EquipoProyectoModel();

async function resolverUsuarioRbacProyecto(req) {
  return verificarUsuarioJwtRequest(req, pool, { permitirQueryToken: false });
}

/**
 * Determina si el usuario autenticado puede ver/editar Comentario Interno Comercial (SPEC-016 §31 / REQ-1238).
 */
async function esPerfilComercialAutorizado(req) {
  const tokenRoles = Array.isArray(req.user?.roles) ? req.user.roles.map(r => String(r || '').toUpperCase()) : [];
  if (tokenRoles.some(r => ['ADMIN', 'ADM_COM', 'COMERCIAL'].includes(r))) return true;
  if ([1, 19, 46, 55].includes(Number(req.user?.id_user))) return true;
  const rbac = await resolverUsuarioRbacProyecto(req).catch(() => null);
  if (rbac && Array.isArray(rbac.rolesNames)) {
    return rbac.rolesNames.some(r => ['ADMIN', 'ADM_COM', 'COMERCIAL'].includes(r));
  }
  return false;
}

function tryParseJson(val) {
  if (val == null || val === "") return null;
  if (typeof val === "object") return val; // ya es json
  if (typeof val !== "string") return null;

  try {
    return JSON.parse(val);
  } catch {
    return "__INVALID__";
  }
}

function mapPgError(err) {
  const code = err?.code;              // ej: 23505, 23503, etc.
  const constraint = err?.constraint;  // ej: uq_equipo_por_proyecto
  const detail = err?.detail || "";
  const message = err?.message || "";

  // UNIQUE
  if (code === "23505") {
    if (constraint === "uq_equipo_por_proyecto") {
      return {
        status: 409,
        error: "Ya existe un equipo con ese nombre en este proyecto.",
        meta: { constraint }
      };
    }
    return {
      status: 409,
      error: "Conflicto por dato duplicado.",
      meta: { constraint, detail }
    };
  }

  // FK
  if (code === "23503") {
    return {
      status: 409,
      error: "No se pudo guardar: referencia inválida (FK). Revisa proyecto/líder/usuario_creación.",
      meta: { constraint, detail }
    };
  }

  // NOT NULL
  if (code === "23502") {
    return {
      status: 400,
      error: "Faltan campos obligatorios.",
      meta: { constraint, detail }
    };
  }

  return {
    status: 500,
    error: message || "Error interno.",
    meta: { code, constraint, detail }
  };
}

module.exports = {
  getProyectos: async (req, res) => {
    try {
      // Priorizar el parámetro de consulta explicitamente enviado desde el cliente
      let id_empresa = req.query?._id_empresa !== undefined ? req.query._id_empresa : (req.user?.id_empresa || null);
      if (id_empresa === 'all' || id_empresa === '0' || id_empresa === 0 || id_empresa === 'null') {
        id_empresa = null;
      }

      // Evaluación de Scope RBAC:
      // Roles con acceso global: Admin, ADM_COM, COORD, roles operacionales GSP (o usuarios clave autorizados)
      const roles = Array.isArray(req.user?.roles) ? req.user.roles : [];
      const isAdminOrGlobal = roles.some(r => ['Admin', 'ADM_COM', 'COORD', 'GSP_PROG', 'GSP_APROB', 'GSP_CONTA'].includes(r)) || [1, 19, 46, 55].includes(Number(req.user?.id_user));
      
      let scope = null;
      if (!isAdminOrGlobal && roles.includes('COMERCIAL')) {
        // Comercial restringido a ver únicamente sus propios procesos comerciales de todas las empresas
        scope = {
          solo_propios: true,
          id_user: req.user?.id_user
        };
      }

      const options = {
        excluir_archivados: String(req.query?.excluir_archivados || '').toLowerCase() === 'true',
        excluir_no_ganadas: String(req.query?.excluir_no_ganadas || '').toLowerCase() === 'true'
      };
      const proyectosRaw = await proyecto.getProyectos(id_empresa, scope, options);
      const puedeVerComentarioInterno = await esPerfilComercialAutorizado(req);
      const proyectos = (proyectosRaw || []).map(p => proyecto.sanitizarProyectoPorRol(p, { puedeVerComentarioInterno }));
      return res.status(200).json({ 
        message: "Proyectos obtenidos correctamente", 
        proyectos,
        scope: scope ? 'COMERCIAL_PROPIOS' : 'GLOBAL'
      });
    } catch (err) {
      console.error("Error en getProyectos:", err);
      return res.status(500).json({ error: err.message });
    }
  },

  getProyectoById: async (req, res) => {
    try {
      const { id } = req.params;
      const prj = await proyecto.getProyectoById(id);

      if (!prj) return res.status(404).json({ error: "Proyecto no existe" });

      // Verificación de Scope RBAC para COMERCIAL
      if (req.user) {
        const roles = Array.isArray(req.user.roles) ? req.user.roles : [];
        const isAdminOrGlobal = roles.some(r => ['Admin', 'ADM_COM', 'COORD', 'GSP_PROG', 'GSP_APROB', 'GSP_CONTA'].includes(r)) || [1, 19, 46, 55].includes(Number(req.user?.id_user));
        if (!isAdminOrGlobal && roles.includes('COMERCIAL')) {
          const jfPrj = typeof prj.json_field === 'string' ? (tryParseJson(prj.json_field) || {}) : (prj.json_field || {});
          const idVend = Number(jfPrj?.crm_v1?.id_vendedor || 0);
          if (Number(prj.id_usuario_creacion) !== Number(req.user.id_user) && idVend !== Number(req.user.id_user)) {
            return res.status(403).json({ error: "Acceso denegado: Solo tiene permisos para consultar sus propias cotizaciones." });
          }
        }
      }

      const puedeVerComentarioInterno = await esPerfilComercialAutorizado(req);
      const proyectoSanitizado = proyecto.sanitizarProyectoPorRol(prj, { puedeVerComentarioInterno });
      return res.status(200).json({ message: "Proyecto obtenido correctamente", proyecto: proyectoSanitizado });
    } catch (err) {
      console.error("Error en getProyectoById:", err);
      return res.status(500).json({ error: err.message });
    }
  },

  createProyecto: async (req, res) => {
    try {
      let codi_proyecto = req.body.codi_proyecto;
      const isFormalCode = codi_proyecto && /^(GSP|BMQ|LDS|RYL|PRY|INT)-\d{4}(?:-\d+)?-\d{3,5}$/.test(codi_proyecto);
      if (!isFormalCode) {
        const id_empresa = req.body.id_empresa || req.user?.id_empresa;
        const id_cliente = req.body.id_empresa_cliente || null;
        if (id_empresa) {
          codi_proyecto = await proyecto.generarCodigoTransaccional(id_empresa, id_cliente);
        }
      }

      const puedeVerComentarioInterno = await esPerfilComercialAutorizado(req);
      const targetUserCreacion = req.body.id_usuario_creacion || req.body.id_user_creacion || req.user?.id_user || null;
      const payload = {
        ...req.body,
        codi_proyecto,
        id_usuario_creacion: targetUserCreacion,
        id_user_creacion: targetUserCreacion,
      };
      if (!puedeVerComentarioInterno) {
        delete payload.comentario_interno_comercial;
      }

      const nuevo = await proyecto.createProyecto(payload);

      return res.status(201).json({
        message: "Proyecto creado correctamente",
        proyecto: proyecto.sanitizarProyectoPorRol(nuevo, { puedeVerComentarioInterno })
      });
    } catch (err) {
      console.error("Error en createProyecto:", err);
      return res.status(500).json({ error: err.message });
    }
  },

  // ✅ POST: Crear oportunidad comercial en preventa (RF-4.3)
  createProyectoPreventa: async (req, res) => {
    try {
      // Usa el id_empresa enviado desde la UI (si existe rol global) o fuerza el del usuario actual
      const id_empresa = req.body.id_empresa || req.user?.id_empresa;
      
      if (!id_empresa) {
        return res.status(400).json({ error: "Falta id_empresa para generar la cotización." });
      }

      let codi_proyecto = req.body.codi_proyecto;
      const isFormalCode = codi_proyecto && /^(GSP|BMQ|LDS|RYL|PRY|INT)-\d{4}(?:-\d+)?-\d{3,5}$/.test(codi_proyecto);
      if (!isFormalCode) {
        const id_cliente = req.body.id_empresa_cliente || null;
        codi_proyecto = await proyecto.generarCodigoTransaccional(id_empresa, id_cliente);
      }

      // REQ-1113: Permitir que un usuario A ingrese una cotización asignada a un ejecutivo responsable B
      const puedeVerComentarioInterno = await esPerfilComercialAutorizado(req);
      const targetUserCreacion = req.body.id_usuario_creacion || req.body.id_user_creacion || req.user?.id_user || null;
      const payload = {
        ...req.body,
        id_empresa,
        codi_proyecto,
        id_usuario_creacion: targetUserCreacion,
        id_user_creacion: targetUserCreacion,
        id_proyecto_estado: 1, // 1 = "Oportunidad Registrada"
      };
      if (!puedeVerComentarioInterno) {
        delete payload.comentario_interno_comercial;
      }

      const nuevo = await proyecto.createProyecto(payload);

      return res.status(201).json({
        message: "Oportunidad registrada exitosamente",
        proyecto: proyecto.sanitizarProyectoPorRol(nuevo, { puedeVerComentarioInterno })
      });
    } catch (err) {
      console.error("Error en createProyectoPreventa:", err);
      return res.status(500).json({ error: err.message });
    }
  },

  updateProyecto: async (req, res) => {
    try {
      const { id } = req.params;

      const existing = await proyecto.getProyectoById(id);
      if (!existing) {
        return res.status(404).json({ error: "Proyecto no encontrado" });
      }

      let codi_proyecto = req.body.codi_proyecto || existing.codi_proyecto;
      const isFormalCode = codi_proyecto && /^(GSP|BMQ|LDS|RYL|PRY|INT)-\d{4}(?:-\d+)?-\d{3,5}$/.test(codi_proyecto);
      const id_cliente = req.body.id_empresa_cliente || existing.id_empresa_cliente || null;
      const cambioEmpresaEmisora =
        req.body.id_empresa !== undefined &&
        req.body.id_empresa !== null &&
        req.body.id_empresa !== '' &&
        Number(req.body.id_empresa) !== Number(existing.id_empresa) &&
        Number(existing.id_proyecto_estado || 1) <= 2 &&
        !String(existing.codi_proyecto || '').startsWith('INT-');

      if (cambioEmpresaEmisora) {
        codi_proyecto = await proyecto.generarCodigoTransaccional(Number(req.body.id_empresa), id_cliente);
      } else if (!isFormalCode) {
        const id_empresa = req.body.id_empresa || existing.id_empresa || req.user?.id_empresa;
        if (id_empresa) {
          codi_proyecto = await proyecto.generarCodigoTransaccional(id_empresa, id_cliente);
        }
      }

      const puedeVerComentarioInterno = await esPerfilComercialAutorizado(req);
      const payload = {
        ...req.body,
        codi_proyecto,
        id_usuario_creacion: req.body.id_usuario_creacion ?? req.body.id_user_creacion ?? null,
        id_user_creacion: req.body.id_usuario_creacion ?? req.body.id_user_creacion ?? null,
        id_user_modificacion: req.body.id_user_modificacion ?? req.user?.id_user ?? null,
      };
      if (cambioEmpresaEmisora && payload.json_field) {
        const jfObj = typeof payload.json_field === 'string'
          ? (() => { try { return JSON.parse(payload.json_field); } catch (_) { return null; } })()
          : payload.json_field;
        if (jfObj && jfObj.crm_v1 && typeof jfObj.crm_v1 === 'object') {
          const histPrev = Array.isArray(jfObj.crm_v1.historial_codigos_empresa)
            ? jfObj.crm_v1.historial_codigos_empresa
            : (Array.isArray(existing.json_field?.crm_v1?.historial_codigos_empresa) ? existing.json_field.crm_v1.historial_codigos_empresa : []);
          payload.json_field = {
            ...jfObj,
            crm_v1: {
              ...jfObj.crm_v1,
              historial_codigos_empresa: [
                ...histPrev,
                {
                  codigo_anterior: existing.codi_proyecto,
                  id_empresa_anterior: existing.id_empresa,
                  id_empresa_nueva: Number(req.body.id_empresa),
                  fecha: new Date().toISOString()
                }
              ]
            }
          };
        }
      }
      if (!puedeVerComentarioInterno) {
        delete payload.comentario_interno_comercial;
      }

      const updated = await proyecto.updateProyecto(id, payload);

      if (!updated) return res.status(404).json({ error: "No se pudo actualizar. Proyecto no encontrado" });

      return res.status(200).json({
        message: "Proyecto actualizado correctamente",
        proyecto: proyecto.sanitizarProyectoPorRol(updated, { puedeVerComentarioInterno })
      });
    } catch (err) {
      console.error("Error en updateProyecto:", err);
      return res.status(500).json({ error: err.message });
    }
  },

  // SPEC-016 §31 (REQ-1238): Bitácora General Heredable E2E
  getBitacoraProyecto: async (req, res) => {
    try {
      const { id } = req.params;
      const prj = await proyecto.getProyectoById(id);
      if (!prj) return res.status(404).json({ error: "Proyecto no encontrado" });

      const bitacora = await proyecto.listarBitacoraProyecto(id);
      return res.status(200).json({
        id_proyecto: Number(id),
        bitacora
      });
    } catch (err) {
      console.error("Error en getBitacoraProyecto:", err);
      return res.status(500).json({ error: err.message });
    }
  },

  postBitacoraProyecto: async (req, res) => {
    try {
      const { id } = req.params;
      const prj = await proyecto.getProyectoById(id);
      if (!prj) return res.status(404).json({ error: "Proyecto no encontrado" });

      const usuario = await resolverUsuarioRbacProyecto(req);
      const { mensaje, etapa_proceso, tipo_registro, categoria, metadatos_json } = req.body || {};

      if (!mensaje || !String(mensaje).trim()) {
        return res.status(400).json({ error: "Debe ingresar un mensaje para registrar en la bitácora." });
      }

      const rolPrincipal = usuario?.rolesNames?.length > 0
        ? usuario.rolesNames.join(', ')
        : (Array.isArray(req.user?.roles) ? req.user.roles.join(', ') : 'USUARIO');

      const entrada = await proyecto.registrarEntradaBitacoraProyecto(id, {
        id_user: usuario?.id_user || req.user?.id_user || null,
        usuario_nombre: usuario?.nombre_usuario || req.user?.nombre || req.user?.email || 'Usuario Sistema',
        rol_usuario: rolPrincipal,
        etapa_proceso: etapa_proceso || 'PREVENTA',
        tipo_registro: tipo_registro || 'COMENTARIO',
        categoria: categoria || 'GENERAL',
        mensaje,
        metadatos_json
      });

      return res.status(201).json({
        message: "Anotación registrada en bitácora general.",
        entrada
      });
    } catch (err) {
      console.error("Error en postBitacoraProyecto:", err);
      return res.status(err.status || 500).json({ error: err.message });
    }
  },

  deleteProyecto: async (req, res) => {
    try {
      const { id } = req.params;

      const deleted = await proyecto.deleteProyecto(id);

      if (!deleted) return res.status(404).json({ error: "Proyecto no encontrado" });

      return res.status(200).json({ message: "Proyecto eliminado correctamente", deleted });
    } catch (err) {
      console.error("Error en deleteProyecto:", err);
      return res.status(500).json({ error: err.message });
    }
  },

  // ✅ POST: crear equipo dentro de proyecto
  crearEquipoProyecto: async (req, res) => {
    try {
      const {
        id_proyecto,
        nombre_equipo,
        descripcion_equipo,
        id_usuario_lider,
        estado_equipo,
        id_usuario_creacion,
        json_field
      } = req.body;

      // ✅ validaciones mínimas
      if (!id_proyecto || Number(id_proyecto) <= 0) {
        return res.status(400).json({ error: "id_proyecto es requerido y debe ser válido" });
      }
      if (!nombre_equipo || !String(nombre_equipo).trim()) {
        return res.status(400).json({ error: "nombre_equipo es requerido" });
      }

      const parsedJson = tryParseJson(json_field);
      if (parsedJson === "__INVALID__") {
        return res.status(400).json({ error: "json_field debe ser un JSON válido (o venir como objeto)" });
      }

      const payload = {
        id_proyecto: Number(id_proyecto),
        nombre_equipo: String(nombre_equipo).trim(),
        descripcion_equipo: (descripcion_equipo ?? "").toString().trim() || null,
        id_usuario_lider: id_usuario_lider ? Number(id_usuario_lider) : null,
        estado_equipo: (estado_equipo ?? "ACTIVO").toString().trim() || "ACTIVO",
        id_usuario_creacion: id_usuario_creacion ?? null,
        json_field: parsedJson, // null u objeto
      };

      const nuevo = await equipoProyecto.crearEquipoProyecto(payload);

      return res.status(201).json({
        message: "Equipo creado correctamente",
        equipo: nuevo
      });
    } catch (err) {
      console.error("Error en crearEquipoProyecto:", err);

      const mapped = mapPgError(err);
      return res.status(mapped.status).json({
        error: mapped.error,
        ...(mapped.meta ? { meta: mapped.meta } : {})
      });
    }
  },

  generarCotizacion: async (req, res) => {
    try {
      const { id } = req.params;
      const { monto } = req.body;

      if (!id || Number(id) <= 0) {
        return res.status(400).json({ error: "id_proyecto es requerido y debe ser válido" });
      }

      const result = await proyecto.generarCotizacionVersion(id, monto);

      return res.status(200).json({
        message: "Versión de cotización generada exitosamente",
        cotizacion: result.cotizacion,
        proyecto: result.proyecto
      });
    } catch (err) {
      console.error("Error en generarCotizacion:", err);
      return res.status(500).json({ error: err.message });
    }
  },

  generarOT: async (req, res) => {
    try {
      const { id } = req.params;

      if (!id || Number(id) <= 0) {
        return res.status(400).json({ error: "id_proyecto es requerido y debe ser válido" });
      }

      const result = await proyecto.generarOTVersion(id);

      return res.status(200).json({
        message: "Versión de Orden de Trabajo generada exitosamente",
        ot: result.ot,
        proyecto: result.proyecto
      });
    } catch (err) {
      console.error("Error en generarOT:", err);
      return res.status(500).json({ error: err.message });
    }
  },

  enviarOT: async (req, res) => {
    try {
      const { id } = req.params;
      const payload = req.body || {};

      if (!id || Number(id) <= 0) {
        return res.status(400).json({ error: "id_proyecto es requerido y debe ser válido" });
      }

      const result = await proyecto.enviarOT(id, payload);

      return res.status(200).json({
        message: result.message,
        despacho: result.despacho
      });
    } catch (err) {
      console.error("Error en enviarOT:", err);
      return res.status(500).json({ error: err.message });
    }
  },

  // ✅ POST: Reversar cotización desde Verificación a Preventa Comercial con Motivo y Notificación Interna (REQ-990)
  reversarACotizacion: async (req, res) => {
    try {
      const { id } = req.params;
      const { motivo, payload } = req.body;

      if (!id || Number(id) <= 0) {
        return res.status(400).json({ error: "id_proyecto es requerido y debe ser válido" });
      }

      if (!motivo || typeof motivo !== 'string' || motivo.trim().length < 5) {
        return res.status(400).json({ error: "El motivo de la devolución es obligatorio (mínimo 5 caracteres)." });
      }

      const existing = await proyecto.getProyectoById(id);
      if (!existing) {
        return res.status(404).json({ error: "Proyecto no encontrado" });
      }

      const currentUser = req.user || {};
      const fechaNow = new Date().toISOString();
      const motivoTexto = motivo.trim();

      // Fusionar json_field existente con los datos de reverso
      const existingJson = typeof existing.json_field === 'object' && existing.json_field !== null ? existing.json_field : {};
      const crmV1 = { ...(existingJson.crm_v1 || {}) };
      
      const usuarioReversoObj = {
        id_user: currentUser.id_user || null,
        nombre: currentUser.name_frst ? `${currentUser.name_frst} ${currentUser.apellido_pat || ''}`.trim() : (currentUser.nombre || 'Operaciones')
      };
      crmV1.motivo_reverso_verificacion = motivoTexto;
      crmV1.fecha_reverso_verificacion = fechaNow;
      crmV1.usuario_reverso_verificacion = usuarioReversoObj;
      const historialPrevio = Array.isArray(crmV1.historial_reversos_verificacion) ? crmV1.historial_reversos_verificacion : [];
      const nuevoHistorialReversos = [
        ...historialPrevio,
        {
          motivo: motivoTexto,
          fecha: fechaNow,
          usuario: usuarioReversoObj
        }
      ];

      // Si el cliente mandó un payload con cambios adicionales de la UI:
      const mergedPayload = {
        ...(payload || {}),
        id_proyecto_estado: 2, // ESTADOS_DB.COTIZANDO
        allowStateRegression: true,
        id_user_modificacion: currentUser.id_user || null,
        json_field: {
          ...existingJson,
          ...(payload?.json_field || {}),
          crm_v1: {
            ...crmV1,
            ...(payload?.json_field?.crm_v1 || {}),
            motivo_reverso_verificacion: motivoTexto,
            fecha_reverso_verificacion: fechaNow,
            usuario_reverso_verificacion: usuarioReversoObj,
            historial_reversos_verificacion: nuevoHistorialReversos,
            regimen_operacional: '',
            regimen_operacional_confirmado: false
          },
          ejecucion_v1: {
            ...(existingJson.ejecucion_v1 || {}),
            ...(payload?.json_field?.ejecucion_v1 || {}),
            subtab_activa: 'validacion',
            regimen_operacional: '',
            regimen_operacional_confirmado: false
          }
        }
      };

      const updated = await proyecto.updateProyecto(id, mergedPayload);

      // Notificación Omnicanal Interna (Email + WhatsApp)
      // Cumpliendo leanglobal_notification_standard: Cero contacto con el cliente mandante
      try {
        const idEjecutivo = crmV1.id_ejecutivo_comercial || existing.id_user_responsable || existing.id_usuario_creacion;
        const codiPry = existing.codi_proyecto || `PRY-${id}`;
        const nombreCliente = existing.nombre_empresa_cliente || existing.cliente || 'Cliente';
        const nombreReversor = currentUser.name_frst ? `${currentUser.name_frst} ${currentUser.apellido_pat || ''}`.trim() : 'Equipo de Operaciones';

        // Buscar usuarios internos para notificar: ejecutivo responsable + jefatura y PMO
        const targetIds = [19, 65, 66]; // Jorge Ponce, Yiara Mendoza, Omar Ghiselini
        if (idEjecutivo && !targetIds.includes(Number(idEjecutivo))) {
          targetIds.push(Number(idEjecutivo));
        }

        const usersRes = await pool.query(
          `SELECT id_user, name_frst, apellido_pat, email, movil AS fono FROM tsec_users WHERE id_user = ANY($1::int[])`,
          [targetIds]
        );

        const fechaFormateada = new Date().toLocaleString('es-CL', { timeZone: 'America/Santiago' });
        const asuntoNotif = `⚠️ Negocio Reversado a Preventa Comercial: ${codiPry} — ${nombreCliente}`;

        for (const u of usersRes.rows) {
          if (!u.email && !u.fono) continue;

          const destNombre = `${u.name_frst || ''} ${u.apellido_pat || ''}`.trim() || 'Estimado Colaborador';
          const canalesDest = [];
          if (u.email) canalesDest.push('EMAIL');
          if (u.fono) canalesDest.push('WHATSAPP');

          const mensajeWsp = `⚠️ *[GSP] Negocio Reversado a Preventa Comercial*\n\n` +
            `Hola ${destNombre},\n` +
            `El requerimiento fue devuelto desde la etapa de *Verificación Operativa* a *Preventa Comercial*.\n\n` +
            `📋 *Proyecto:* ${codiPry}\n` +
            `🏢 *Cliente:* ${nombreCliente}\n` +
            `👤 *Devuelto por:* ${nombreReversor}\n` +
            `📅 *Fecha:* ${fechaFormateada}\n\n` +
            `📝 *Motivo de Devolución:*\n"${motivoTexto}"\n\n` +
            `👉 *Acción requerida:* Por favor revisar y ajustar la cotización en el CRM.`;

          const emailHtml = `
            <div style="font-family: Arial, sans-serif; color: #1e293b; max-width: 600px; margin: 0 auto; background-color: #ffffff; padding: 24px; border-radius: 12px; border: 1px solid #e2e8f0;">
              <h2 style="color: #d97706; margin-bottom: 8px;">⚠️ Negocio Reversado a Preventa Comercial</h2>
              <p style="color: #64748b; font-size: 14px; margin-top: 0;">Estimado(a) <strong>${destNombre}</strong>,</p>
              <p>Se informa que el siguiente requerimiento ha sido devuelto desde <strong>Verificación Operativa</strong> a <strong>Preventa Comercial</strong> para ajustes o corrección:</p>
              
              <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 16px; margin: 20px 0;">
                <p style="margin: 4px 0;"><strong>Código Proyecto:</strong> <span style="color: #0284c7; font-weight: bold;">${codiPry}</span></p>
                <p style="margin: 4px 0;"><strong>Cliente Mandante:</strong> ${nombreCliente}</p>
                <p style="margin: 4px 0;"><strong>Devuelto por:</strong> ${nombreReversor}</p>
                <p style="margin: 4px 0;"><strong>Fecha y Hora:</strong> ${fechaFormateada}</p>
              </div>

              <div style="background-color: #fef3c7; border-left: 4px solid #f59e0b; padding: 14px; border-radius: 4px; margin: 20px 0;">
                <p style="margin: 0 0 6px 0; font-weight: bold; color: #92400e;">Motivo de la Devolución:</p>
                <p style="margin: 0; color: #78350f; font-style: italic; font-size: 14px;">"${motivoTexto}"</p>
              </div>

              <p style="font-size: 12px; color: #94a3b8; margin-top: 20px; border-top: 1px solid #e2e8f0; padding-top: 12px;">
                🔒 <em>Nota de confidencialidad: Esta es una notificación interna exclusiva para el equipo de Grúas San Pablo. El cliente mandante no ha recibido este aviso.</em>
              </p>
            </div>
          `;

          await notificacionService.despacharNotificacion({
            evento: 'PROYECTO_REVERSADO_A_COMERCIAL',
            canales: canalesDest,
            destinatario: {
              nombre: destNombre,
              email: u.email,
              telefono: u.fono
            },
            deepLink: {
              tipoApp: 'WEB',
              ruta: 'crm',
              params: { id_proyecto: id }
            },
            emailData: {
              asunto: asuntoNotif,
              titulo: 'Negocio Reversado a Comercial',
              subtitulo: `${codiPry} — ${nombreCliente}`,
              contenido: emailHtml,
              botonTexto: 'ABRIR EN CRM'
            },
            wspData: {
              mensaje: mensajeWsp
            }
          });
        }
      } catch (notifErr) {
        console.error("[Reverso] Error al enviar notificaciones internas (no bloqueante):", notifErr);
      }

      return res.status(200).json({
        success: true,
        message: "Proyecto devuelto a Preventa Comercial exitosamente y notificado al equipo interno.",
        proyecto: updated
      });
    } catch (err) {
      console.error("Error en reversarACotizacion:", err);
      return res.status(500).json({ error: err.message });
    }
  },

  // =========================================================================
  // CONTRATO & FORMALIZACIÓN (REQ-1037 / TSK-COT-04)
  // =========================================================================

  generarContratoPdf: async (req, res) => {
    try {
      const { id } = req.params;
      const datosExtra = req.body || {};
      const resultado = await proyecto.generarContratoArriendoVersion(id, datosExtra);
      return res.status(200).json({
        success: true,
        message: "PDF de Contrato de Arriendo generado exitosamente",
        contrato: resultado.contrato
      });
    } catch (err) {
      console.error("Error en generarContratoPdf:", err);
      return res.status(500).json({ success: false, error: err.message });
    }
  },

  generarTokenFirmaContrato: async (req, res) => {
    try {
      const { id } = req.params;
      const { representante_nombre, representante_rut, representante_cargo, representante_telefono, representante_email, id_empresa_arrendador, fecha_inicio, fecha_termino } = req.body || {};
      const crypto = require('crypto');
      const token = crypto.randomBytes(24).toString('hex');
      const client = await pool.connect();
      try {
        const queryProy = 'SELECT id_proyecto, codi_proyecto, json_field FROM tpry_proyecto WHERE id_proyecto = $1';
        const resP = await client.query(queryProy, [id]);
        if (resP.rowCount === 0) {
          return res.status(404).json({ success: false, error: "Proyecto no encontrado" });
        }
        const p = resP.rows[0];
        const jsonField = p.json_field || {};
        const crm = jsonField.crm_v1 || {};
        const contrato = crm.contrato || {};

        contrato.token_firma = {
          token,
          estado: 'PENDIENTE',
          creado_at: new Date().toISOString(),
          expira_at: new Date(Date.now() + 72 * 3600 * 1000).toISOString()
        };
        if (representante_nombre) contrato.representante_nombre = representante_nombre;
        if (representante_rut) contrato.representante_rut = representante_rut;
        if (representante_cargo) contrato.representante_cargo = representante_cargo;
        if (representante_telefono) contrato.representante_telefono = representante_telefono;
        if (representante_email) contrato.representante_email = representante_email;
        if (id_empresa_arrendador) contrato.id_empresa_arrendador = Number(id_empresa_arrendador);
        if (fecha_inicio) contrato.fecha_inicio = fecha_inicio;
        if (fecha_termino) contrato.fecha_termino = fecha_termino;

        crm.contrato = contrato;
        jsonField.crm_v1 = crm;

        await client.query('UPDATE tpry_proyecto SET json_field = $1 WHERE id_proyecto = $2', [jsonField, id]);
        
        return res.status(200).json({
          success: true,
          token,
          contrato
        });
      } finally {
        client.release();
      }
    } catch (err) {
      console.error("Error en generarTokenFirmaContrato:", err);
      return res.status(500).json({ success: false, error: err.message });
    }
  },

  despacharContrato: async (req, res) => {
    try {
      const { id } = req.params;
      const { 
        representante_nombre, 
        representante_rut, 
        representante_cargo, 
        representante_telefono, 
        representante_email, 
        vendedor_email,
        id_empresa_arrendador,
        fecha_inicio,
        fecha_termino
      } = req.body || {};

      const crypto = require('crypto');
      const token = crypto.randomBytes(24).toString('hex');
      const client = await pool.connect();
      let p = null;
      try {
        const queryProy = 'SELECT id_proyecto, codi_proyecto, nombre_proyecto, json_field FROM tpry_proyecto WHERE id_proyecto = $1';
        const resP = await client.query(queryProy, [id]);
        if (resP.rowCount === 0) {
          return res.status(404).json({ success: false, error: "Proyecto no encontrado" });
        }
        p = resP.rows[0];
        const jsonField = p.json_field || {};
        const crm = jsonField.crm_v1 || {};
        const contrato = crm.contrato || {};

        contrato.token_firma = {
          token,
          estado: 'PENDIENTE',
          creado_at: new Date().toISOString(),
          expira_at: new Date(Date.now() + 72 * 3600 * 1000).toISOString()
        };
        if (representante_nombre) contrato.representante_nombre = representante_nombre;
        if (representante_rut) contrato.representante_rut = representante_rut;
        if (representante_cargo) contrato.representante_cargo = representante_cargo;
        if (representante_telefono) contrato.representante_telefono = representante_telefono;
        if (representante_email) contrato.representante_email = representante_email;
        if (id_empresa_arrendador) contrato.id_empresa_arrendador = Number(id_empresa_arrendador);
        if (fecha_inicio) contrato.fecha_inicio = fecha_inicio;
        if (fecha_termino) contrato.fecha_termino = fecha_termino;
        contrato.estado = 'ENVIADO_FES';

        crm.contrato = contrato;
        jsonField.crm_v1 = crm;

        await client.query('UPDATE tpry_proyecto SET json_field = $1 WHERE id_proyecto = $2', [jsonField, id]);
      } finally {
        client.release();
      }

      // Construcción del enlace canónico de firma pública
      const notificacionService = require('../services/notificacionService');
      const isProd = process.env.APP_ENV === 'prod' || process.env.NODE_ENV === 'production';
      const baseUrlWeb = isProd 
        ? 'https://servidor.leanglobal.cl/lg-gsp-prod' 
        : 'https://servidor.leanglobal.cl/lg-gsp-dev';
      const urlFirma = `${baseUrlWeb}/firmar-contrato?token=${token}`;

      const folio = p.json_field?.crm_v1?.contrato?.folio || `CTR-2026-${String(id).padStart(4, '0')}`;

      // 1. Envío por Correo Electrónico (Nodemailer SMTP B2B)
      let emailEnviado = false;
      let errorEmail = null;
      const emailDestino = representante_email || p.json_field?.crm_v1?.contacto_email;
      const emailEjecutivo = vendedor_email || p.json_field?.crm_v1?.vendedor_email;

      if (emailDestino && emailDestino.includes('@')) {
        try {
          const resMail = await notificacionService.despacharEmailSmtp({
            para: emailDestino,
            cc: (emailEjecutivo && emailEjecutivo.includes('@') && emailEjecutivo !== emailDestino) ? emailEjecutivo : undefined,
            asunto: `Contrato de Arrendamiento de Maquinaria (Plataforma) - Folio ${folio}`,
            titulo: 'Firma Digital de Contrato de Arrendamiento (Plataforma)',
            subtitulo: `Estimado(a) ${representante_nombre || 'Cliente'}:`,
            contenido: `
              <p>Le compartimos el enlace oficial para la revisión íntegra y firma digital (FES) del Contrato de Arrendamiento de Maquinaria (Plataforma) correspondiente a <strong>${p.nombre_proyecto || folio}</strong>.</p>
              <div style="background: rgba(255,255,255,0.05); padding: 14px; border-radius: 8px; border-left: 4px solid #f59e0b; margin: 15px 0;">
                <strong>Folio Contrato:</strong> ${folio}<br>
                <strong>Representante Mandante:</strong> ${representante_nombre || 'Representante Autorizado'}<br>
                <strong>Vigencia del Enlace:</strong> 72 horas continuas
              </div>
              <p>Al hacer clic en el botón inferior podrá revisar en su pantalla las 14 cláusulas del contrato, las condiciones particulares del equipo y estampar su firma digital directamente con su dedo o puntero táctil.</p>
            `,
            botonTexto: '📝 REVISAR Y FIRMAR CONTRATO DIGITAL',
            botonUrl: urlFirma
          });
          emailEnviado = resMail.success;
          if (!resMail.success) errorEmail = resMail.error;
        } catch (errM) {
          errorEmail = errM.message;
        }
      } else {
        errorEmail = 'No se especificó un correo de cliente válido';
      }

      // 2. Envío por WhatsApp (Microservicio Baileys)
      let wspEnviado = false;
      let errorWsp = null;
      const telDestino = representante_telefono || p.json_field?.crm_v1?.contacto_telefono;
      if (telDestino) {
        try {
          const msgWsp = `Estimado(a) ${representante_nombre || 'Cliente'}, le compartimos el enlace oficial para revisar y firmar digitalmente el Contrato de Arrendamiento de Maquinaria (Plataforma) ${folio}:\n\n${urlFirma}\n\nFavor ingresar para leer las 14 cláusulas y firmar en su celular (vigencia: 72 horas).`;
          const resWsp = await notificacionService.despacharWhatsAppHttp({
            telefono: telDestino,
            mensaje: msgWsp
          });
          wspEnviado = resWsp.success;
          if (!resWsp.success) errorWsp = resWsp.error;
        } catch (errW) {
          errorWsp = errW.message;
        }
      } else {
        errorWsp = 'No se especificó un teléfono de cliente válido';
      }

      return res.status(200).json({
        success: true,
        token,
        url_firma: urlFirma,
        folio,
        despacho: {
          email_enviado: emailEnviado,
          email_destinatario: emailDestino || 'No especificado',
          email_copia: emailEjecutivo || null,
          error_email: errorEmail,
          wsp_enviado: wspEnviado,
          wsp_telefono: telDestino || 'No especificado',
          error_wsp: errorWsp
        }
      });
    } catch (err) {
      console.error("Error en despacharContrato:", err);
      return res.status(500).json({ success: false, error: err.message });
    }
  },

  obtenerContratoPorToken: async (req, res) => {
    try {
      const { token } = req.params;
      if (!token) return res.status(400).json({ success: false, error: "Token requerido" });

      const client = await pool.connect();
      try {
        const query = `
          SELECT p.id_proyecto, p.codi_proyecto, p.nombre_proyecto, p.id_empresa_cliente, p.json_field,
                 e.razon_social AS mandante_razon_social, e.rut_empresa AS mandante_rut
          FROM tpry_proyecto p
          LEFT JOIN tpar_empresas e ON e.id_empresa = p.id_empresa_cliente
          WHERE p.json_field->'crm_v1'->'contrato'->'token_firma'->>'token' = $1
             OR p.json_field->'crm_v1'->'contrato'->>'token_publico' = $1
        `;
        const resP = await client.query(query, [token]);
        if (resP.rowCount === 0) {
          return res.status(404).json({ success: false, error: "Token de firma inválido o inexistente" });
        }
        const p = resP.rows[0];
        const crm = p.json_field?.crm_v1 || {};
        const contrato = crm.contrato || {};
        const tokenInfo = contrato.token_firma || {
          token: contrato.token_publico,
          estado: (contrato.estado === 'FIRMADO' || contrato.estado === 'FIRMADO_DIGITAL' || contrato.estado === 'FIRMADO_FISICO') ? 'FIRMADO' : 'PENDIENTE'
        };

        if (tokenInfo.estado === 'FIRMADO') {
          return res.status(400).json({ 
            success: false, 
            ya_firmado: true,
            error: "Este contrato ya ha sido firmado previamente.",
            contrato
          });
        }

        if (tokenInfo.expira_at && new Date(tokenInfo.expira_at) < new Date()) {
          return res.status(410).json({ 
            success: false, 
            expirado: true,
            error: "El enlace de firma ha expirado (plazo máximo 72 horas)." 
          });
        }

        const items = crm.cotizaciones_v1?.[0]?.items || [];
        const itemMaq = items[0] || {};

        let htmlContrato = '';
        try {
          const dataHtml = await proyecto.obtenerHtmlContratoArriendo(p.id_proyecto);
          htmlContrato = dataHtml.htmlContent || '';
        } catch (eHtml) {
          console.warn("No se pudo compilar html_contrato para visor:", eHtml.message);
        }

        return res.status(200).json({
          success: true,
          proyecto: {
            id_proyecto: p.id_proyecto,
            codi_proyecto: p.codi_proyecto,
            nombre_proyecto: p.nombre_proyecto,
            mandante_razon_social: p.mandante_razon_social || crm.razon_social || crm.cliente_nombre || 'Cliente Mandante',
            mandante_rut: p.mandante_rut || crm.rut_cliente || crm.cliente_rut || 'Sin RUT'
          },
          contrato: {
            folio: contrato.folio,
            estado: contrato.estado,
            id_empresa_arrendador: contrato.id_empresa_arrendador || null,
            fecha_inicio: contrato.fecha_inicio || '',
            fecha_termino: contrato.fecha_termino || '',
            representante_nombre: contrato.representante_nombre || '',
            representante_rut: contrato.representante_rut || '',
            representante_cargo: contrato.representante_cargo || 'Representante Legal',
            representante_telefono: contrato.representante_telefono || '',
            representante_email: contrato.representante_email || '',
            equipo_nombre: itemMaq.descripcion || 'Plataforma / Equipo de Elevación',
            tarifa_pactada: itemMaq.total ? `$${Number(itemMaq.total).toLocaleString('es-CL')}` : 'Según cotización',
            url_pdf: contrato.url_pdf
          },
          html_contrato: htmlContrato
        });
      } finally {
        client.release();
      }
    } catch (err) {
      console.error("Error en obtenerContratoPorToken:", err);
      return res.status(500).json({ success: false, error: err.message });
    }
  },

  firmarContratoPublico: async (req, res) => {
    try {
      const { token } = req.params;
      const { nombre, rut, cargo, firma_base64 } = req.body;

      if (!token) return res.status(400).json({ success: false, error: "Token requerido" });
      if (!nombre || !rut || !firma_base64) {
        return res.status(400).json({ success: false, error: "Nombre, RUT y firma gráfica son obligatorios" });
      }

      const client = await pool.connect();
      let idPry = null;
      try {
        const query = `
          SELECT p.id_proyecto, p.json_field
          FROM tpry_proyecto p
          WHERE p.json_field->'crm_v1'->'contrato'->'token_firma'->>'token' = $1
             OR p.json_field->'crm_v1'->'contrato'->>'token_publico' = $1
        `;
        const resP = await client.query(query, [token]);
        if (resP.rowCount === 0) {
          return res.status(404).json({ success: false, error: "Token de firma inválido o inexistente" });
        }
        const p = resP.rows[0];
        idPry = p.id_proyecto;
        const crm = p.json_field?.crm_v1 || {};
        const contrato = crm.contrato || {};
        const tokenInfo = contrato.token_firma || {
          token: contrato.token_publico,
          estado: (contrato.estado === 'FIRMADO' || contrato.estado === 'FIRMADO_DIGITAL' || contrato.estado === 'FIRMADO_FISICO') ? 'FIRMADO' : 'PENDIENTE'
        };

        if (tokenInfo.estado === 'FIRMADO') {
          return res.status(400).json({ success: false, error: "Este contrato ya fue firmado" });
        }
        if (tokenInfo.expira_at && new Date(tokenInfo.expira_at) < new Date()) {
          return res.status(410).json({ success: false, error: "El enlace de firma ha expirado" });
        }
      } finally {
        client.release();
      }

      const ip = req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'IP_DESCONOCIDA';
      const userAgent = req.headers['user-agent'] || 'USER_AGENT_DESCONOCIDO';
      const fechaFirma = new Date();

      const resultado = await proyecto.generarContratoArriendoVersion(idPry, {
        representante_nombre: nombre,
        representante_rut: rut,
        representante_cargo: cargo || 'Representante Legal',
        firma_cliente_base64: firma_base64,
        ip_firmante: ip,
        user_agent_firmante: userAgent,
        fecha_firma: fechaFirma
      });

      const clientUpdate = await pool.connect();
      try {
        const resP2 = await clientUpdate.query('SELECT json_field FROM tpry_proyecto WHERE id_proyecto = $1', [idPry]);
        const jf = resP2.rows[0].json_field || {};
        if (jf.crm_v1?.contrato) {
          if (!jf.crm_v1.contrato.token_firma) {
            jf.crm_v1.contrato.token_firma = {
              token: token,
              creado_at: new Date().toISOString()
            };
          }
          jf.crm_v1.contrato.token_firma.estado = 'FIRMADO';
          jf.crm_v1.contrato.token_firma.firmado_at = fechaFirma.toISOString();
          jf.crm_v1.contrato.token_firma.ip = ip;
          jf.crm_v1.contrato.token_firma.user_agent = userAgent;
          jf.crm_v1.contrato.estado = 'FIRMADO_DIGITAL';
          jf.crm_v1.contrato.token_publico = token;
        }
        await clientUpdate.query('UPDATE tpry_proyecto SET json_field = $1 WHERE id_proyecto = $2', [jf, idPry]);
      } finally {
        clientUpdate.release();
      }

      return res.status(200).json({
        success: true,
        message: "Contrato firmado y registrado exitosamente con plena validez digital",
        contrato: resultado.contrato
      });
    } catch (err) {
      console.error("Error en firmarContratoPublico:", err);
      return res.status(500).json({ success: false, error: err.message });
    }
  },

  // =========================================================================
  // SPEC 87: REQUERIMIENTOS INTERNOS (INT-YYMM-XXX) Y V°B° GERENCIA (OMAR)
  // =========================================================================

  crearRequerimientoInterno: async (req, res) => {
    try {
      const body = req.body || {};
      const currentUser = req.user || {};
      const nombreSolicita = body.solicitante_nombre || body.nombre_solicita || (currentUser.name_frst ? `${currentUser.name_frst} ${currentUser.apellido_pat || ''}`.trim() : 'Coordinación Operaciones');

      const result = await proyecto.crearRequerimientoInterno({
        ...body,
        id_empresa: body.id_empresa || currentUser.id_empresa || 9,
        id_usuario_creacion: body.id_usuario_creacion ?? body.id_user_creacion ?? currentUser.id_user ?? null,
        solicitante_nombre: nombreSolicita
      });

      return res.status(201).json({
        success: true,
        message: "Requerimiento Interno creado exitosamente en Preparación Operaciones",
        proyecto: result.proyecto,
        folio: result.proyecto.codi_proyecto,
        token: result.token || null,
        url_aprobacion: result.url_aprobacion || null
      });
    } catch (err) {
      console.error("Error en crearRequerimientoInterno:", err);
      return res.status(500).json({ success: false, error: err.message });
    }
  },

  solicitarVbGerencia: async (req, res) => {
    try {
      const { id } = req.params;
      if (!id || Number(id) <= 0) {
        return res.status(400).json({ success: false, error: "id_proyecto inválido" });
      }

      const body = req.body || {};
      const currentUser = req.user || {};
      const nombreSolicita = body.nombre_solicita || body.solicitante_nombre || (currentUser.name_frst ? `${currentUser.name_frst} ${currentUser.apellido_pat || ''}`.trim() : 'Ejecutivo GSP');

      const result = await proyecto.solicitarVbGerencia(Number(id), {
        ...body,
        id_usuario_solicita: body.id_usuario_solicita ?? currentUser.id_user ?? null,
        nombre_solicita: nombreSolicita
      });

      return res.status(200).json({
        success: true,
        message: "Solicitud de V°B° enviada a Gerencia (Omar) con enlace de 1 solo uso",
        proyecto: result.proyecto,
        token: result.token,
        token_uuid: result.token_uuid,
        url_aprobacion: result.url_aprobacion,
        url_completa: result.url_completa
      });
    } catch (err) {
      console.error("Error en solicitarVbGerencia:", err);
      return res.status(err.status || 500).json({ success: false, error: err.message });
    }
  },

  // REQ-1206: Cierre Operativo Explícito de OT (Estado 5 -> Estado 6)
  cerrarOperacionProyecto: async (req, res) => {
    try {
      const idProyecto = Number(req.params.id);
      if (!idProyecto || idProyecto <= 0) {
        return res.status(400).json({ success: false, error: "id_proyecto inválido" });
      }

      const usuario = await resolverUsuarioRbacProyecto(req);
      if (!usuario) {
        return res.status(401).json({ success: false, error: "Usuario no autenticado o inactivo." });
      }

      const { esUsuarioAutorizadoBiblioteca } = require('../services/refBibliotecaService');
      const autorizado = esUsuarioAutorizadoBiblioteca(usuario);

      if (!autorizado) {
        return res.status(403).json({
          success: false,
          error: "Acceso denegado: solo Control de Gestión (Yiara Mendoza) o Administración pueden cerrar esta OT."
        });
      }

      const { observacion, fecha_desmovilizacion, forzar_cierre_jornadas_abiertas, motivo_cierre_jornadas } = req.body || {};
      const data = await proyecto.cerrarOperacionProyecto(idProyecto, {
        id_user: usuario.id_user,
        nombre_usuario: usuario.nombre_usuario,
        observacion,
        fecha_desmovilizacion,
        forzar_cierre_jornadas_abiertas: Boolean(forzar_cierre_jornadas_abiertas),
        motivo_cierre_jornadas: motivo_cierre_jornadas || ''
      });

      return res.status(200).json({
        success: true,
        message: "Operación de la OT cerrada explícitamente (Estado 6) y equipos liberados.",
        data
      });
    } catch (err) {
      console.error("Error en cerrarOperacionProyecto:", err);
      if (err.statusCode === 409) {
        return res.status(409).json({
          success: false,
          codigo: err.codigo || 'CONFLICTO_CIERRE_OT',
          error: err.message,
          jornadas_abiertas: err.jornadas_abiertas || []
        });
      }
      if (err.statusCode === 400) {
        return res.status(400).json({
          success: false,
          codigo: err.codigo || 'DATOS_INVALIDOS',
          error: err.message
        });
      }
      if (err.statusCode === 404) {
        return res.status(404).json({ success: false, error: err.message });
      }
      return res.status(500).json({ success: false, error: err.message });
    }
  },

  // REQ-1206: Reapertura Excepcional de Operación de OT (Estado 6 -> Estado 5)
  reabrirOperacionProyecto: async (req, res) => {
    try {
      const idProyecto = Number(req.params.id);
      if (!idProyecto || idProyecto <= 0) {
        return res.status(400).json({ success: false, error: "id_proyecto inválido" });
      }

      const usuario = await resolverUsuarioRbacProyecto(req);
      if (!usuario) {
        return res.status(401).json({ success: false, error: "Usuario no autenticado o inactivo." });
      }

      const { esUsuarioAutorizadoBiblioteca } = require('../services/refBibliotecaService');
      const autorizado = esUsuarioAutorizadoBiblioteca(usuario);

      if (!autorizado) {
        return res.status(403).json({
          success: false,
          error: "Acceso denegado: solo Control de Gestión (Yiara Mendoza) o Administración pueden reabrir una OT cerrada."
        });
      }

      const motivo = String(req.body?.motivo || '').trim();
      if (motivo.length < 10) {
        return res.status(400).json({
          success: false,
          error: "Debe ingresar un motivo de reapertura de al menos 10 caracteres."
        });
      }

      const data = await proyecto.reabrirOperacionProyecto(idProyecto, {
        id_user: usuario.id_user,
        nombre_usuario: usuario.nombre_usuario,
        motivo
      });

      return res.status(200).json({
        success: true,
        message: "Operación de la OT reabierta exitosamente (Estado 5).",
        data
      });
    } catch (err) {
      console.error("Error en reabrirOperacionProyecto:", err);
      if (err.statusCode === 409) {
        return res.status(409).json({
          success: false,
          codigo: err.codigo || 'CONFLICTO_REAPERTURA_OT',
          error: err.message
        });
      }
      if (err.statusCode === 400) {
        return res.status(400).json({
          success: false,
          codigo: err.codigo || 'DATOS_INVALIDOS',
          error: err.message
        });
      }
      if (err.statusCode === 404) {
        return res.status(404).json({ success: false, error: err.message });
      }
      return res.status(500).json({ success: false, error: err.message });
    }
  },

  // REQ-1216 / REQ-1233 (SPEC-038 §13.4): Cierre Certificado Estándar REF 4 Hitos hacia Biblioteca (Exclusivo Yiara Mendoza y ADMIN)
  archivarProyectoBiblioteca: async (req, res) => {
    try {
      const idProyecto = Number(req.params.id);
      if (!idProyecto || idProyecto <= 0) {
        return res.status(400).json({ success: false, error: "id_proyecto inválido" });
      }

      const usuario = await resolverUsuarioRbacProyecto(req);
      if (!usuario) {
        return res.status(401).json({ success: false, error: "Usuario no autenticado o inactivo." });
      }

      if (!esUsuarioAutorizadoBiblioteca(usuario)) {
        return res.status(403).json({
          success: false,
          code: 'SOLO_AUTORIZADOS_BIBLIOTECA',
          error: "Acceso denegado: solo Yiara Mendoza o Administración pueden cerrar y enviar procesos a Biblioteca."
        });
      }

      const pRes = await pool.query(`
        SELECT p.id_proyecto, p.codi_proyecto, p.id_proyecto_estado, p.json_field, p.archivado_biblioteca,
               its.id_its, its.estado_its, its.id_flow, its.id_user_elaborado, its.id_user_aprobado, its.id_user_recibido, its.codigo_validacion_fes,
               CASE WHEN its.id_flow IS NOT NULL THEN (
                 SELECT COUNT(*)::int FROM tflw_flow_steps fs WHERE fs.id_flow = its.id_flow AND fs.estado = 'APROBADO'
               ) ELSE NULL END AS its_pasos_aprobados
        FROM tpry_proyecto p
        LEFT JOIN LATERAL (
          SELECT i.id_its, i.estado_its, i.id_flow, i.id_user_elaborado, i.id_user_aprobado, i.id_user_recibido, i.codigo_validacion_fes
          FROM tits_informe_termino i
          WHERE i.id_proyecto = p.id_proyecto
          ORDER BY i.id_its DESC
          LIMIT 1
        ) its ON TRUE
        WHERE p.id_proyecto = $1
        LIMIT 1
      `, [idProyecto]);

      if (pRes.rows.length === 0) {
        return res.status(404).json({ success: false, error: "Proyecto no encontrado" });
      }

      const prj = pRes.rows[0];
      const jf = typeof prj.json_field === 'string' ? (tryParseJson(prj.json_field) || {}) : (prj.json_field || {});
      const crmV1 = jf.crm_v1 || {};
      const lineas = crmV1.lineas_operativas_vigentes || crmV1.lineas_servicio || jf.lines || [];
      const esRental = Array.isArray(lineas) && lineas.some(l =>
        String(l?.tipo || l?.categoria || '').toUpperCase().includes('RENTAL') ||
        Boolean(l?.sin_operador)
      );

      const repRes = await pool.query(`
        SELECT id_reporte_avance, estado_reporte, estado_jornada, es_reporte_interno, id_edp, codigo_validacion_fes
        FROM tedp_reporte_avance
        WHERE id_proyecto = $1
      `, [idProyecto]);

      const edpRes = await pool.query(`
        SELECT e.id_edp, e.estado_edp, e.naturaleza_edp, e.monto_neto, e.folio_factura_erp,
               e.id_user_firma_1, e.firma_1_analista, e.id_user_firma_2, e.firma_2_contabilidad,
               COALESCE((SELECT SUM(d.monto_neto) FROM tedp_factura_dte d WHERE d.id_edp = e.id_edp), 0) AS suma_dte,
               COALESCE((SELECT COUNT(*) FROM tedp_factura_dte d WHERE d.id_edp = e.id_edp), 0) AS cnt_dte
        FROM tedp_estado_pago e
        WHERE e.id_proyecto = $1
          AND COALESCE(e.estado_edp, '') NOT IN ('ANULADO', 'EMITIDO_INFORMATIVO')
          AND COALESCE(e.naturaleza_edp, 'DE_COBRO') = 'DE_COBRO'
      `, [idProyecto]);

      const dteRes = await pool.query(`
        SELECT d.id_factura_dte, d.id_edp, d.monto_neto
        FROM tedp_factura_dte d
        JOIN tedp_estado_pago e ON d.id_edp = e.id_edp
        WHERE e.id_proyecto = $1
          AND COALESCE(e.estado_edp, '') NOT IN ('ANULADO', 'EMITIDO_INFORMATIVO')
          AND COALESCE(e.naturaleza_edp, 'DE_COBRO') = 'DE_COBRO'
      `, [idProyecto]);

      const pilaresEval = evaluarPilaresREF({
        id_proyecto_estado: prj.id_proyecto_estado,
        cierre_operativo_cerrado: Boolean(jf?.ejecucion_v1?.cierre_operativo?.cerrado),
        es_rental: esRental,
        reports: repRes.rows || [],
        its: prj.id_its ? {
          id_its: prj.id_its,
          estado_its: prj.estado_its,
          id_user_elaborado: prj.id_user_elaborado,
          id_user_aprobado: prj.id_user_aprobado,
          id_user_recibido: prj.id_user_recibido,
          codigo_validacion_fes: prj.codigo_validacion_fes
        } : null,
        its_pasos_aprobados: prj.its_pasos_aprobados,
        edps: edpRes.rows || [],
        dtes: dteRes.rows || []
      });

      const { archivo_historico_excepcional = false, motivo_cierre_historico = '' } = req.body || {};

      if (!pilaresEval.listo_archivar) {
        if (archivo_historico_excepcional === true) {
          const motivoHist = String(motivo_cierre_historico || '').trim();
          if (motivoHist.length < 15) {
            return res.status(400).json({
              success: false,
              code: 'MOTIVO_HISTORICO_REQUERIDO',
              error: 'El cierre histórico excepcional pre-REF requiere un motivo de al menos 15 caracteres.'
            });
          }
          if (Number(pilaresEval.detalle?.en_curso_count || 0) > 0) {
            return res.status(409).json({
              success: false,
              code: 'JORNADAS_ABIERTAS',
              error: 'No se puede archivar históricamente mientras existan jornadas en curso en PWA sin cerrar o anular.'
            });
          }
          if (!pilaresEval.detalle?.op_cerrada && !pilaresEval.factura_ok) {
            return res.status(422).json({
              success: false,
              code: 'LEGADO_NO_CERRADO',
              error: 'El archivo histórico excepcional exige que la operación esté cerrada/desmovilizada o facturada conforme.'
            });
          }
          const jfHist = {
            ...jf,
            biblioteca_historico_v1: {
              excepcional_pre_ref: true,
              motivo: motivoHist,
              id_user: usuario.id_user,
              nombre_usuario: usuario.nombre_usuario,
              fecha: new Date().toISOString(),
              pilares_al_archivar: pilaresEval
            }
          };
          const updHist = await pool.query(`
            UPDATE tpry_proyecto
            SET archivado_biblioteca = true,
                fecha_archivo_biblioteca = COALESCE(fecha_archivo_biblioteca, NOW()),
                id_user_archivo_biblioteca = COALESCE(id_user_archivo_biblioteca, $1),
                id_proyecto_estado = CASE WHEN id_proyecto_estado < 6 THEN 6 ELSE id_proyecto_estado END,
                json_field = $2::jsonb
            WHERE id_proyecto = $3
            RETURNING id_proyecto, codi_proyecto, archivado_biblioteca, fecha_archivo_biblioteca, id_user_archivo_biblioteca
          `, [usuario.id_user, JSON.stringify(jfHist), idProyecto]);

          return res.status(200).json({
            success: true,
            historico_excepcional: true,
            message: `Proceso histórico ${prj.codi_proyecto} regularizado y archivado en Biblioteca.`,
            ...updHist.rows[0],
            pilares: pilaresEval
          });
        }

        return res.status(422).json({
          success: false,
          code: 'PILARES_INCOMPLETOS',
          error: `No es posible enviar la OT ${prj.codi_proyecto} a Biblioteca porque faltan hitos REF obligatorios: ${pilaresEval.faltantes.join('; ')}.`,
          pilares: {
            reports_ok: pilaresEval.reports_ok,
            its_ok: pilaresEval.its_ok,
            edp_ok: pilaresEval.edp_ok,
            factura_ok: pilaresEval.factura_ok
          },
          faltantes: pilaresEval.faltantes
        });
      }

      const updRes = await pool.query(`
        UPDATE tpry_proyecto
        SET archivado_biblioteca = true,
            id_proyecto_estado = CASE WHEN id_proyecto_estado < 7 THEN 7 ELSE id_proyecto_estado END,
            fecha_archivo_biblioteca = COALESCE(fecha_archivo_biblioteca, NOW()),
            id_user_archivo_biblioteca = COALESCE(id_user_archivo_biblioteca, $1)
        WHERE id_proyecto = $2
        RETURNING id_proyecto, codi_proyecto, id_proyecto_estado, archivado_biblioteca, fecha_archivo_biblioteca, id_user_archivo_biblioteca
      `, [usuario.id_user, idProyecto]);

      return res.status(200).json({
        success: true,
        message: `Proceso ${prj.codi_proyecto} certificado (REF 4/4) y archivado en Biblioteca.`,
        ...updRes.rows[0],
        pilares: {
          reports_ok: pilaresEval.reports_ok,
          its_ok: pilaresEval.its_ok,
          edp_ok: pilaresEval.edp_ok,
          factura_ok: pilaresEval.factura_ok
        }
      });
    } catch (err) {
      console.error("Error en archivarProyectoBiblioteca:", err);
      return res.status(500).json({ success: false, error: err.message });
    }
  },

  // REQ-1278: Desarchivo controlado desde Biblioteca REF preservando estado comercial, ITS, EDP y DTE
  desarchivarProyectoBiblioteca: async (req, res) => {
    try {
      const idProyecto = Number(req.params.id);
      if (!idProyecto || idProyecto <= 0) {
        return res.status(400).json({ success: false, error: "id_proyecto inválido" });
      }

      const usuario = await resolverUsuarioRbacProyecto(req);
      if (!usuario) {
        return res.status(401).json({ success: false, error: "Usuario no autenticado o inactivo." });
      }

      const rolesNorm = (Array.isArray(usuario.rolesNames) ? usuario.rolesNames : []).map(r => String(r || '').trim().toUpperCase());
      const esAdmin = rolesNorm.some(r => ['ADMIN', 'ADMINISTRADOR', 'GSP_ADMIN'].includes(r));
      const esAprob = rolesNorm.includes('GSP_APROB');
      const esYiara = String(usuario.email || '').trim().toLowerCase() === 'controlflota@arriendosanpablo.cl';

      if (!esAdmin && !esAprob && !esYiara) {
        return res.status(403).json({
          success: false,
          code: 'SOLO_AUTORIZADOS_DESARCHIVAR_BIBLIOTECA',
          error: "Acceso denegado: solo Jefatura / Control de Gestión (GSP_APROB) o Administración pueden desarchivar procesos desde Biblioteca REF."
        });
      }

      const motivo = String(req.body?.motivo || '').trim();
      if (motivo.length < 10) {
        return res.status(400).json({
          success: false,
          code: 'MOTIVO_DESARCHIVO_REQUERIDO',
          error: "Debe ingresar un motivo de desarchivo de al menos 10 caracteres."
        });
      }

      const pRes = await pool.query(`
        SELECT id_proyecto, codi_proyecto, id_proyecto_estado, archivado_biblioteca, fecha_archivo_biblioteca, id_user_archivo_biblioteca, json_field
        FROM tpry_proyecto
        WHERE id_proyecto = $1
        LIMIT 1
      `, [idProyecto]);

      if (pRes.rows.length === 0) {
        return res.status(404).json({ success: false, error: "Proyecto no encontrado" });
      }

      const prj = pRes.rows[0];
      if (Boolean(prj.archivado_biblioteca) !== true) {
        return res.status(409).json({
          success: false,
          code: 'PROYECTO_NO_ARCHIVADO',
          error: "El proceso no se encuentra archivado en Biblioteca REF."
        });
      }

      const jfRaw = typeof prj.json_field === 'string' ? (tryParseJson(prj.json_field) || {}) : (prj.json_field || {});
      const jf = (jfRaw && typeof jfRaw === 'object') ? jfRaw : {};
      const prevHist = Array.isArray(jf.biblioteca_desarchivo_v1) ? jf.biblioteca_desarchivo_v1 : [];
      const eventoAuditoria = {
        id_user: usuario.id_user,
        nombre_usuario: usuario.nombre_usuario,
        email: usuario.email,
        motivo,
        fecha: new Date().toISOString(),
        estado_conservado: Number(prj.id_proyecto_estado),
        fecha_archivo_previa: prj.fecha_archivo_biblioteca || null
      };
      const jfNuevo = { ...jf, biblioteca_desarchivo_v1: [...prevHist, eventoAuditoria] };

      const updRes = await pool.query(`
        UPDATE tpry_proyecto
        SET archivado_biblioteca = false,
            json_field = $1::jsonb
        WHERE id_proyecto = $2
        RETURNING id_proyecto, codi_proyecto, id_proyecto_estado, archivado_biblioteca, fecha_archivo_biblioteca
      `, [JSON.stringify(jfNuevo), idProyecto]);

      return res.status(200).json({
        success: true,
        message: `Proceso ${prj.codi_proyecto} desarchivado de Biblioteca REF sin alterar estado comercial, ITS, EDP ni facturación.`,
        data: { ...updRes.rows[0], auditoria: eventoAuditoria }
      });
    } catch (err) {
      console.error("Error en desarchivarProyectoBiblioteca:", err);
      return res.status(500).json({ success: false, error: err.message });
    }
  },
  _noopFirmarLog: (res, err) => {
    if (false) {
      return res.status(500).json({ success: false, error: err.message });
    }
  }
};
