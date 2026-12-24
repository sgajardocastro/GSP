const db = require('../config/postgresPool');

const acreditacionModel = {
  // Obtener todas las acreditaciones activas para el Kanban de Torre de Control
  async getAcreditacionesKanban() {
    const sql = `
      SELECT 
        a.id_acreditacion,
        a.id_proyecto,
        p.nombre_proyecto,
        p.codi_proyecto,
        c.name_empresa AS nombre_cliente,
        a.estado_acreditacion,
        a.porcentaje_avance,
        a.fecha_inicio,
        a.fecha_aprobacion_final,
        com.name_frst || ' ' || com.apellido_pat AS nombre_comercial,
        ana.name_frst || ' ' || ana.apellido_pat AS nombre_analista,
        COUNT(d.id_acreditacion_doc) AS total_docs,
        COUNT(CASE WHEN d.estado_doc = 'APROBADO' THEN 1 END) AS docs_aprobados,
        COUNT(CASE WHEN d.estado_doc = 'RECHAZADO' THEN 1 END) AS docs_rechazados
      FROM tpry_acreditacion a
      JOIN tpry_proyecto p ON a.id_proyecto = p.id_proyecto
      LEFT JOIN tpar_empresas c ON p.id_empresa_cliente = c.id_empresa
      LEFT JOIN tsec_users com ON a.id_user_comercial = com.id_user
      LEFT JOIN tsec_users ana ON a.id_user_analista = ana.id_user
      LEFT JOIN tpry_acreditacion_doc d ON a.id_acreditacion = d.id_acreditacion
      GROUP BY a.id_acreditacion, p.id_proyecto, p.nombre_proyecto, p.codi_proyecto, c.name_empresa, com.name_frst, com.apellido_pat, ana.name_frst, ana.apellido_pat
      ORDER BY a.updated_at DESC
    `;
    const result = await db.query(sql);
    return result.rows;
  },

  // Obtener nómina de personal para la vista Acreditación Personal
  async getPersonalAcreditacion(q = '') {
    let whereClause = "WHERE u.activo = true AND COALESCE(u.id_empresa, 9) = 9";
    const params = [];

    if (q && q.trim() !== '') {
      params.push(`%${q.trim()}%`);
      whereClause += ` AND (
        UPPER(u.name_frst) LIKE UPPER($1) OR 
        UPPER(u.apellido_pat) LIKE UPPER($1) OR 
        UPPER(u.rut) LIKE UPPER($1) OR
        UPPER(COALESCE(u.json_data->>'cargo', '')) LIKE UPPER($1)
      )`;
    }

    const sql = `
      SELECT 
        u.id_user,
        TRIM(COALESCE(u.name_frst,'') || ' ' || COALESCE(u.name_sec,'') || ' ' || COALESCE(u.apellido_pat,'') || ' ' || COALESCE(u.apellido_mat,'')) AS nombre,
        u.rut,
        COALESCE(u.json_data->>'cargo', 'Operador') AS rol,
        u.email,
        u.movil,
        u.activo,
        MIN(CASE WHEN tp.obligatorio = true THEN cp.fecha_vencimiento END) AS "fechaControl",
        
        CASE
          WHEN COUNT(CASE WHEN tp.obligatorio = true AND cp.id_certificado_persona IS NULL THEN 1 END) > 0 THEN 'sin_documentos'
          WHEN COUNT(CASE WHEN tp.obligatorio = true AND cp.fecha_vencimiento < CURRENT_DATE THEN 1 END) > 0 THEN 'bloqueado'
          WHEN COUNT(
            CASE 
              WHEN tp.obligatorio = true AND cp.fecha_vencimiento <= CURRENT_DATE + INTERVAL '30 days' THEN 1 
            END
          ) > 0 THEN 'por_vencer'
          ELSE 'habilitado'
        END AS estado

      FROM tsec_users u
      LEFT JOIN tsec_certificados_persona cp ON u.id_user = cp.id_user
      LEFT JOIN tsec_tipos_certificado_persona tp ON cp.id_tipo_certificado_persona = tp.id_tipo_certificado_persona
      ${whereClause}
      GROUP BY u.id_user
      ORDER BY u.id_user DESC
    `;

    const { rows } = await db.query(sql, params);
    
    // Formatear fechas si existen para frontend
    return rows.map(r => ({
      ...r,
      fechaControl: r.fechaControl ? r.fechaControl.toISOString().split('T')[0] : 'S/I'
    }));
  },

  // Obtener detalle completo de expediente de trabajador
  async getPersonalDetail(id_user) {
    const userSql = `
      SELECT 
        u.id_user,
        u.rut,
        u.email,
        u.name_frst,
        u.name_sec,
        u.apellido_pat,
        u.apellido_mat,
        u.movil,
        u.activo,
        u.json_data
      FROM tsec_users u
      WHERE u.id_user = $1
    `;
    const checkUser = await db.query(userSql, [id_user]);
    if (checkUser.rows.length === 0) return null;

    const user = checkUser.rows[0];
    user.cargo = 'Operador';
    try {
      if (user.json_data && user.json_data.cargo) {
        user.cargo = user.json_data.cargo;
      }
    } catch (e) {}

    const certsSql = `
      SELECT 
        cp.id_certificado_persona as id_cert,
        cp.id_tipo_certificado_persona,
        tp.nombre_tipo,
        tp.obligatorio,
        COALESCE(tp.es_empresa_dependiente, false) AS es_empresa_dependiente,
        cp.id_empresa,
        emp.name_empresa AS empresa_emisora,
        cp.fecha_emision,
        cp.fecha_vencimiento,
        cp.id_doc,
        cp.observaciones,
        CASE 
          WHEN cp.fecha_vencimiento IS NULL THEN 'Vigente'
          WHEN cp.fecha_vencimiento < CURRENT_DATE THEN 'Vencido'
          WHEN cp.fecha_vencimiento <= CURRENT_DATE + INTERVAL '30 days' THEN 'Por Vencer'
          ELSE 'Vigente'
        END AS estado_vigencia
      FROM tsec_certificados_persona cp
      JOIN tsec_tipos_certificado_persona tp ON cp.id_tipo_certificado_persona = tp.id_tipo_certificado_persona
      LEFT JOIN tpar_empresas emp ON cp.id_empresa = emp.id_empresa
      WHERE cp.id_user = $1
      ORDER BY cp.fecha_vencimiento DESC NULLS FIRST, cp.id_certificado_persona DESC
    `;
    const certsRes = await db.query(certsSql, [id_user]);
    
    // El frontend espera id_certificado_persona o id_cert, mapearemos ambos
    const certificados = certsRes.rows.map(c => ({
      ...c,
      id_certificado_persona: c.id_cert,
      fecha_vencimiento: c.fecha_vencimiento ? c.fecha_vencimiento.toISOString().split('T')[0] : null,
      fecha_emision: c.fecha_emision ? c.fecha_emision.toISOString().split('T')[0] : null
    }));

    return {
      ...user,
      certificados
    };
  },

  // Obtener trabajador por RUT (normalizando guiones y puntos)
  async getPersonalByRut(rutParam) {
    const cleanRut = (rutParam || '').replace(/[^0-9kK]/g, '').toUpperCase();
    const sqlUser = `
      SELECT 
        u.id_user,
        u.name_frst,
        u.name_sec,
        u.apellido_pat,
        u.apellido_mat,
        u.rut,
        u.email,
        u.movil,
        COALESCE(u.json_data->>'cargo', 'Operador') AS cargo,
        u.activo,
        u.json_data
      FROM tsec_users u
      WHERE UPPER(REGEXP_REPLACE(COALESCE(u.rut, ''), '[^0-9kK]', '', 'g')) = $1
      ORDER BY (u.activo IS TRUE) DESC, (u.id_empresa = 9) DESC, u.id_user DESC
      LIMIT 1
    `;
    const resUser = await db.query(sqlUser, [cleanRut]);
    if (resUser.rows.length === 0) return null;
    const user = resUser.rows[0];

    const certsSql = `
      SELECT 
        cp.id_certificado_persona AS id_cert,
        cp.id_certificado_persona AS id_certificado,
        cp.id_tipo_certificado_persona,
        tp.nombre_tipo,
        tp.obligatorio,
        cp.fecha_emision,
        cp.fecha_vencimiento,
        cp.id_doc,
        cp.observaciones
      FROM tsec_certificados_persona cp
      JOIN tsec_tipos_certificado_persona tp ON cp.id_tipo_certificado_persona = tp.id_tipo_certificado_persona
      WHERE cp.id_user = $1
      ORDER BY cp.fecha_vencimiento DESC NULLS FIRST, cp.id_certificado_persona DESC
    `;
    const certsRes = await db.query(certsSql, [user.id_user]);
    const certificados = certsRes.rows.map(c => ({
      ...c,
      fecha_vencimiento: c.fecha_vencimiento ? c.fecha_vencimiento.toISOString().split('T')[0] : null,
      fecha_emision: c.fecha_emision ? c.fecha_emision.toISOString().split('T')[0] : null
    }));

    return {
      ...user,
      certificados
    };
  },

  // Actualizar datos básicos de trabajador
  async updatePersonalDetail(id_user, data) {
    const { name_frst, name_sec, apellido_pat, apellido_mat, rut, email, movil, cargo, activo } = data;
    const rutClean = String(rut || '').replace(/[^0-9kK]/g, '').toUpperCase();
    const rutNorm = rutClean.length >= 2 ? `${rutClean.slice(0, -1)}-${rutClean.slice(-1)}`.slice(0, 10) : rutClean.slice(0, 10);
    const rutComp = String(rut || '').replace(/[.\-\s]+/g, '').trim().toUpperCase();
    const emailNorm = String(email || '').trim().toLowerCase() || null;
    const esActivo = activo !== false;

    if (esActivo) {
      if (emailNorm) {
        const qE = await db.query(
          `SELECT id_user, name_frst, apellido_pat FROM tsec_users WHERE COALESCE(activo, true) = true AND LOWER(TRIM(COALESCE(email, ''))) = $1 AND id_user <> $2 LIMIT 1`,
          [emailNorm, id_user]
        );
        if (qE.rows.length > 0) {
          const c = qE.rows[0];
          const err = new Error(`El correo ${emailNorm} ya está asignado al usuario activo #${c.id_user} (${`${c.name_frst || ''} ${c.apellido_pat || ''}`.trim()}).`);
          err.statusCode = 409;
          throw err;
        }
      }
      if (rutComp) {
        const qR = await db.query(
          `SELECT id_user, name_frst, apellido_pat FROM tsec_users WHERE COALESCE(activo, true) = true AND UPPER(REGEXP_REPLACE(TRIM(COALESCE(rut, '')), '[.\\-\\s]+', '', 'g')) = $1 AND id_user <> $2 LIMIT 1`,
          [rutComp, id_user]
        );
        if (qR.rows.length > 0) {
          const c = qR.rows[0];
          const err = new Error(`El RUT ${rutNorm || rut} ya está registrado en el usuario activo #${c.id_user} (${`${c.name_frst || ''} ${c.apellido_pat || ''}`.trim()}).`);
          err.statusCode = 409;
          throw err;
        }
      }
    }

    const check = await db.query('SELECT json_data FROM tsec_users WHERE id_user = $1', [id_user]);
    const currentJson = check.rows[0]?.json_data || {};
    currentJson.cargo = cargo || currentJson.cargo || 'Operador';

    const sql = `
      UPDATE tsec_users
      SET name_frst = $2,
          name_sec = $3,
          apellido_pat = $4,
          apellido_mat = $5,
          rut = $6,
          email = $7,
          codi_user = COALESCE($7, codi_user),
          movil = $8,
          activo = $9,
          json_data = $10,
          fecha_actualizacion = NOW()
      WHERE id_user = $1
      RETURNING *
    `;
    const res = await db.query(sql, [id_user, name_frst || '', name_sec || '', apellido_pat || '', apellido_mat || '', rutNorm || '', emailNorm, movil || '', esActivo, JSON.stringify(currentJson)]);
    return res.rows[0];
  },

  // Vincular certificado a expediente de trabajador
  async addPersonalCertificado(id_user, certData) {
    const { id_tipo_certificado_persona, fecha_emision, fecha_vencimiento, observaciones, id_doc, id_empresa } = certData;

    const sql = `
      INSERT INTO tsec_certificados_persona (
        id_user, id_tipo_certificado_persona, fecha_emision, fecha_vencimiento, id_doc, observaciones, id_empresa
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING id_certificado_persona as id_cert
    `;
    const { rows } = await db.query(sql, [
      id_user, id_tipo_certificado_persona, 
      fecha_emision || null, 
      fecha_vencimiento || null, 
      id_doc || null, 
      observaciones || null,
      id_empresa || null
    ]);

    // Actualizar json_data temporalmente por retrocompatibilidad visual si se necesita (opcional, pero la query lee la tabla)
    await db.query('UPDATE tsec_users SET fecha_actualizacion = NOW() WHERE id_user = $1', [id_user]);

    return { id_cert: rows[0].id_cert };
  },

  // Eliminar certificado de expediente
  async deleteCertificado(id_user, id_cert) {
    const sql = `
      DELETE FROM tsec_certificados_persona
      WHERE id_certificado_persona = $1 AND id_user = $2
    `;
    const { rowCount } = await db.query(sql, [id_cert, id_user]);
    
    if (rowCount > 0) {
      await db.query('UPDATE tsec_users SET fecha_actualizacion = NOW() WHERE id_user = $1', [id_user]);
      return true;
    }
    return false;
  },

  // Obtener maestro de tipos de certificados de persona
  async getTiposCertificadoPersona() {
    try {
      const sql = `
        SELECT id_tipo_certificado_persona, nombre_tipo, obligatorio, COALESCE(es_empresa_dependiente, false) AS es_empresa_dependiente
        FROM tsec_tipos_certificado_persona
        ORDER BY obligatorio DESC, nombre_tipo ASC
      `;
      const { rows } = await db.query(sql);
      return rows;
    } catch (err) {
      console.warn("Error leyendo tsec_tipos_certificado_persona, retornando fallback. Error:", err.message);
      return [
        { id_tipo_certificado_persona: 1, nombre_tipo: 'Cédula de Identidad', obligatorio: true },
        { id_tipo_certificado_persona: 2, nombre_tipo: 'Certificado de Antecedentes', obligatorio: true },
        { id_tipo_certificado_persona: 3, nombre_tipo: 'Examen Preocupacional / Salud', obligatorio: true },
        { id_tipo_certificado_persona: 4, nombre_tipo: 'Licencia de Conducir', obligatorio: false },
        { id_tipo_certificado_persona: 5, nombre_tipo: 'Certificado de Especialidad (Rigger, Operador, etc)', obligatorio: true },
        { id_tipo_certificado_persona: 6, nombre_tipo: 'Contrato de Trabajo GSP / Anexos', obligatorio: true },
        { id_tipo_certificado_persona: 7, nombre_tipo: 'Inducción de Seguridad HSEC', obligatorio: false }
      ];
    }
  },

  // Obtener detalle de expediente por id_acreditacion
  async getDetalleAcreditacion(id_acreditacion) {
    const sqlHead = `
      SELECT 
        a.*,
        p.nombre_proyecto,
        p.codi_proyecto,
        COALESCE(c.name_empresa, 'Cliente GSP') AS nombre_cliente
      FROM tpry_acreditacion a
      JOIN tpry_proyecto p ON a.id_proyecto = p.id_proyecto
      LEFT JOIN tpar_empresas c ON p.id_empresa_cliente = c.id_empresa
      WHERE a.id_acreditacion = $1
    `;
    const resHead = await db.query(sqlHead, [id_acreditacion]);
    if (resHead.rows.length === 0) return null;

    const sqlDocs = `
      SELECT 
        d.*,
        f.name_file_original,
        f.name_file_disk,
        f.path_file
      FROM tpry_acreditacion_doc d
      LEFT JOIN tfmg_file f ON d.id_doc = f.id_doc
      WHERE d.id_acreditacion = $1
      ORDER BY d.id_acreditacion_doc ASC
    `;
    const resDocs = await db.query(sqlDocs, [id_acreditacion]);

    return {
      encabezado: resHead.rows[0],
      documentos: resDocs.rows
    };
  },

  // Subir o actualizar documento
  async subirDocumento(id_acreditacion_doc, id_doc) {
    const sql = `
      UPDATE tpry_acreditacion_doc
      SET id_doc = $2, estado_doc = 'SUBIDO', updated_at = NOW()
      WHERE id_acreditacion_doc = $1
      RETURNING *
    `;
    const result = await db.query(sql, [id_acreditacion_doc, id_doc]);
    await this.recalcularAvance(result.rows[0].id_acreditacion);
    return result.rows[0];
  },

  // Auditar documento por Analista de Gestión (Aprobar / Rechazar)
  async auditarDocumento(id_acreditacion_doc, estado_doc, observacion_analista, id_user_analista) {
    const sql = `
      UPDATE tpry_acreditacion_doc
      SET estado_doc = $2, observacion_analista = $3, updated_at = NOW()
      WHERE id_acreditacion_doc = $1
      RETURNING *
    `;
    const result = await db.query(sql, [id_acreditacion_doc, estado_doc, observacion_analista]);
    const doc = result.rows[0];

    // Asignar analista al encabezado si no estaba asignado
    if (id_user_analista) {
      await db.query(`UPDATE tpry_acreditacion SET id_user_analista = $2 WHERE id_acreditacion = $1 AND id_user_analista IS NULL`, [doc.id_acreditacion, id_user_analista]);
    }

    await this.recalcularAvance(doc.id_acreditacion);
    return doc;
  },

  // Recalcular avance porcentual y estado global del expediente
  async recalcularAvance(id_acreditacion) {
    const sqlCount = `
      SELECT 
        COUNT(*) AS total,
        COUNT(CASE WHEN estado_doc = 'APROBADO' THEN 1 END) AS aprobados,
        COUNT(CASE WHEN estado_doc = 'RECHAZADO' THEN 1 END) AS rechazados
      FROM tpry_acreditacion_doc
      WHERE id_acreditacion = $1
    `;
    const resCount = await db.query(sqlCount, [id_acreditacion]);
    const { total, aprobados, rechazados } = resCount.rows[0];

    const totalInt = parseInt(total) || 0;
    const aprobadosInt = parseInt(aprobados) || 0;
    const rechazadosInt = parseInt(rechazados) || 0;

    const porcentaje = totalInt > 0 ? Math.round((aprobadosInt / totalInt) * 100) : 0;
    let nuevoEstado = 'EN_TRAMITE';

    if (porcentaje === 100) {
      nuevoEstado = 'ACREDITADO_OK';
    } else if (rechazadosInt > 0) {
      nuevoEstado = 'OBSERVADO';
    }

    const sqlUpdate = `
      UPDATE tpry_acreditacion
      SET porcentaje_avance = $2, 
          estado_acreditacion = $3,
          fecha_aprobacion_final = (CASE WHEN $3 = 'ACREDITADO_OK' THEN NOW() ELSE fecha_aprobacion_final END),
          updated_at = NOW()
      WHERE id_acreditacion = $1
    `;
    await db.query(sqlUpdate, [id_acreditacion, porcentaje, nuevoEstado]);
  },

  // Obtener documentos institucionales de una empresa del grupo (Opción A en tfmg_file)
  async getDocumentosEmpresa(id_empresa) {
    const sql = `
      SELECT 
        f.id_doc,
        f.name_doc_orig,
        f.name_doc_interno,
        f.mimetype,
        f.fecha_creacion,
        f.id_proceso AS id_empresa,
        emp.name_empresa,
        emp.rut_empresa,
        '/api/archivo/ver/' || f.id_doc AS url_visor
      FROM tfmg_file f
      JOIN tpar_empresas emp ON f.id_proceso = emp.id_empresa
      WHERE f.tipo_doc = 'DOC_EMPRESA' 
        AND f.id_proceso = $1
        AND (f.estado IS NULL OR f.estado != 'ELIMINADO')
      ORDER BY f.fecha_creacion DESC
    `;
    const { rows } = await db.query(sql, [id_empresa]);
    return rows;
  },

  // Registrar o asociar documento institucional a una empresa
  async subirDocumentoEmpresa({ id_empresa, id_doc, id_user }) {
    const sql = `
      UPDATE tfmg_file 
      SET tipo_doc = 'DOC_EMPRESA',
          id_proceso = $1,
          id_user = COALESCE($3, id_user),
          estado = 'ACTIVO'
      WHERE id_doc = $2
      RETURNING *
    `;
    const { rows } = await db.query(sql, [id_empresa, id_doc, id_user || null]);
    return rows[0];
  },

  // Dar de baja documento de empresa
  async eliminarDocumentoEmpresa(id_doc, id_empresa) {
    const sql = `
      UPDATE tfmg_file
      SET estado = 'ELIMINADO'
      WHERE id_doc = $1 AND id_proceso = $2 AND tipo_doc = 'DOC_EMPRESA'
    `;
    const { rowCount } = await db.query(sql, [id_doc, id_empresa]);
    return rowCount > 0;
  },

  // REQ-997 / Caso 1: Enrolar especialista o rigger externo de faena rápidamente en tsec_users
  async crearPersonalExterno(data) {
    const { nombre, rut, movil, email, empresa_proveedora, cargo = 'Rigger' } = data;
    const partes = (nombre || '').trim().split(/\s+/);
    const name_frst = partes[0] || 'Personal';
    const apellido_pat = partes.slice(1).join(' ') || 'Externo';

    let rutFinal = (rut || '').trim().toUpperCase();
    if (!rutFinal) {
      rutFinal = 'EXT-' + Math.floor(100000 + Math.random() * 900000);
    }

    const cleanRut = rutFinal.replace(/[^0-9kK]/g, '').toUpperCase();
    const existing = await db.query(
      `SELECT id_user, name_frst, apellido_pat, rut, email, movil, json_data 
       FROM tsec_users 
       WHERE COALESCE(activo, true) = true
         AND UPPER(REGEXP_REPLACE(COALESCE(rut, ''), '[^0-9kK]', '', 'g')) = $1
       ORDER BY COALESCE(flag_proc_enrol, false) ASC, id_user ASC
       LIMIT 1`,
      [cleanRut]
    );

    const proveedorFinal = (empresa_proveedora || '').trim() || 'Subcontratista Externo';
    const movilFinal = (movil || '').trim() || null;
    const emailFinal = (email || '').trim().toLowerCase() || `rigger.ext.${Date.now()}@arriendosanpablo.cl`;

    if (existing.rows.length === 0 && emailFinal) {
      const qEmailExt = await db.query(
        `SELECT id_user, name_frst, apellido_pat FROM tsec_users WHERE COALESCE(activo, true) = true AND LOWER(TRIM(COALESCE(email, ''))) = $1 LIMIT 1`,
        [emailFinal]
      );
      if (qEmailExt.rows.length > 0) {
        const c = qEmailExt.rows[0];
        const err = new Error(`El correo ${emailFinal} ya está asignado al usuario activo #${c.id_user} (${`${c.name_frst || ''} ${c.apellido_pat || ''}`.trim()}).`);
        err.statusCode = 409;
        throw err;
      }
    }

    if (existing.rows.length > 0) {
      const row = existing.rows[0];
      const jsonAct = typeof row.json_data === 'object' && row.json_data !== null ? row.json_data : {};
      jsonAct.cargo = cargo;
      jsonAct.is_externo = true;
      jsonAct.empresa_proveedora = proveedorFinal;

      await db.query(
        `UPDATE tsec_users 
         SET activo = true,
             movil = COALESCE($2, movil),
             json_data = $3,
             fecha_actualizacion = NOW()
         WHERE id_user = $1`,
        [row.id_user, movilFinal, JSON.stringify(jsonAct)]
      );

      const nombreCompleto = `${row.name_frst} ${row.apellido_pat}`.trim();
      return {
        id_user: row.id_user,
        nombre_user: nombreCompleto,
        name_user: nombreCompleto,
        name_frst: row.name_frst,
        apellido_pat: row.apellido_pat,
        rut: row.rut,
        email: row.email,
        movil: movilFinal || row.movil,
        cargo,
        activo: true,
        is_externo: true,
        empresa_proveedora: proveedorFinal
      };
    }

    const jsonData = {
      cargo,
      is_externo: true,
      empresa_proveedora: proveedorFinal,
      fecha_registro: new Date().toISOString()
    };

    const sql = `
      INSERT INTO tsec_users (
        name_frst,
        apellido_pat,
        rut,
        email,
        movil,
        id_empresa,
        activo,
        flag_proc_enrol,
        codi_user,
        json_data,
        fecha_creacion,
        fecha_actualizacion
      ) VALUES ($1, $2, $3, $4, $5, 9, true, false, $3, $6, NOW(), NOW())
      RETURNING id_user, name_frst, apellido_pat, rut, email, movil, id_empresa, activo, json_data
    `;

    const res = await db.query(sql, [
      name_frst,
      apellido_pat,
      rutFinal,
      emailFinal,
      movilFinal,
      JSON.stringify(jsonData)
    ]);

    const row = res.rows[0];
    await db.query('DELETE FROM tsec_user_roles WHERE id_user = $1', [row.id_user]);
    await db.query(
      `INSERT INTO tsec_user_roles (id_user, id_rol)
       SELECT $1, id_rol FROM tsec_roles WHERE UPPER(name_rol) = 'GSP_EJEC' LIMIT 1`,
      [row.id_user]
    );
    const nombreCompleto = `${row.name_frst} ${row.apellido_pat}`.trim();
    return {
      id_user: row.id_user,
      nombre_user: nombreCompleto,
      name_user: nombreCompleto,
      name_frst: row.name_frst,
      apellido_pat: row.apellido_pat,
      rut: row.rut,
      email: row.email,
      movil: row.movil,
      cargo,
      activo: true,
      is_externo: true,
      empresa_proveedora: proveedorFinal
    };
  }
};

module.exports = acreditacionModel;

