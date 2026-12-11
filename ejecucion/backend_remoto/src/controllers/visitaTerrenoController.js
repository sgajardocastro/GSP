const pool = require('../config/postgresPool');
const crypto = require('crypto');
const MessageModel = require('../models/messageModel');
const notificacionService = require('../services/notificacionService');
const { generarPlantillaVisitaManualPdf } = require('../services/visitaManualPdfService');
const { verificarUsuarioJwtRequest } = require('../middleware/authMiddleware');
const messageModel = new MessageModel();

/**
 * Helper para pre-sembrar datos de cliente, obra y contacto en el body_exec del Template 80
 */
function preSembrarBodyTemplate80(seedOrExec, proyecto, crm, contacto, observaciones) {
    let body = seedOrExec;
    if (typeof body === 'string') {
        try { body = JSON.parse(body); } catch (_) { body = { segmentos: [] }; }
    }
    if (!body || typeof body !== 'object') body = { segmentos: [] };
    if (!Array.isArray(body.segmentos)) body.segmentos = [];

    const dirObra = crm.obra_direccion || crm.direccion || proyecto.direccion || '';
    const nomObra = crm.obra_nombre || proyecto.nombre_proyecto || '';
    const cliNombre = proyecto.cliente_nombre || crm.cliente_nombre || '';
    const cliRut = proyecto.cliente_rut || crm.cliente_rut || '';
    const ctoNombre = contacto.nombre || crm.contacto_nombre || '';
    const ctoFono = contacto.telefono || crm.contacto_telefono || '';
    const ctoEmail = contacto.email || crm.contacto_email || '';
    const obsText = observaciones || crm.comentarios_visita_coordinador || 'No especificado';

    body.segmentos.forEach(seg => {
        if (Array.isArray(seg.attributes)) {
            // Filtrar campo innecesario de referencia
            seg.attributes = seg.attributes.filter(attr => {
                const l = (attr.label || '').toUpperCase();
                return !l.includes('REFERENCIA DE LA DIRECCION');
            });

            const segLabel = (seg.label || '').toUpperCase();
            const isGeneral = segLabel.includes('GENERAL') || segLabel.includes('DATOS GENERALES') || segLabel.includes('1.');

            if (isGeneral) {
                let hasComentariosCoord = false;
                seg.attributes.forEach(attr => {
                    const l = (attr.label || '').toUpperCase();
                    if ((l.includes('RAZON') || l.includes('SOCIAL')) && !l.includes('RUTA')) {
                        attr.default = cliNombre;
                    }
                    if ((l === 'RUT' || l.includes('RUT EMPRESA') || l.includes('RUT CLIENTE') || l.includes('RUT DEL CLIENTE')) && !l.includes('RUTA')) {
                        attr.default = cliRut;
                    }
                    if (l.includes('NOMBRE DE LA OBRA') || (l.includes('OBRA') && !l.includes('DIRECCION') && !l.includes('GEOLOCALIZACION'))) {
                        attr.default = nomObra;
                    }
                    if (l.includes('DIRECCION') || l.includes('DIRECCIÓN')) {
                        attr.default = dirObra;
                    }
                    if (l.includes('CONTACTO EN TERRENO') || (l.includes('CONTACTO') && !l.includes('TELEFONO') && !l.includes('CORREO') && !l.includes('ELECTRONICO'))) {
                        attr.default = ctoNombre;
                    }
                    if (l.includes('TELEFONO') || l.includes('TELÉFONO') || l.includes('CELULAR')) {
                        attr.default = ctoFono;
                    }
                    if (l.includes('CORREO') || l.includes('EMAIL') || l.includes('ELECTRÓNICO')) {
                        attr.default = ctoEmail;
                    }
                    if (l.includes('COMENTARIOS DEL COORDINADOR') || l.includes('INSTRUCCIONES DEL COORDINADOR') || l.includes('COMENTARIO')) {
                        attr.default = obsText;
                        hasComentariosCoord = true;
                    }
                    if (attr.type === 'geoLocation' && crm.coordenadas_mapa) {
                        attr.default = crm.coordenadas_mapa;
                    }
                });

                if (!hasComentariosCoord) {
                    seg.attributes.push({
                        label: 'COMENTARIOS DEL COORDINADOR',
                        type: 'textField',
                        nullable: true,
                        roles: ['SYSTEM'],
                        default: obsText
                    });
                }
            }
        }
    });

    return body;
}

/**
 * 1. GET /api/operaciones/visita/proyecto/:id_proyecto (y /api/visitas/proyecto/:id_proyecto)
 * Retorna todas las visitas (1:N) asociadas al proyecto consultando tsrv_survey
 */
const getVisitasProyecto = async (req, res) => {
    try {
        const { id_proyecto } = req.params;
        if (!id_proyecto) {
            return res.status(400).json({ error: "Falta id_proyecto" });
        }

        // 1. Obtener datos del proyecto para contexto de preventa y contacto sugerido
        const pryRes = await pool.query(`
            SELECT p.id_proyecto, p.nombre_proyecto, p.codi_proyecto, p.json_field, p.estado_solicitud_visita,
                   p.id_empresa_cliente, e.razon_social as cliente_nombre, e.rut_empresa as cliente_rut
            FROM tpry_proyecto p
            LEFT JOIN tpar_empresas e ON p.id_empresa_cliente = e.id_empresa
            WHERE p.id_proyecto = $1
        `, [Number(id_proyecto)]);

        if (pryRes.rowCount === 0) {
            return res.status(404).json({ error: "Proyecto no encontrado" });
        }

        const pry = pryRes.rows[0];
        let jf = pry.json_field;
        if (typeof jf === 'string') {
            try { jf = JSON.parse(jf); } catch (_) { jf = {}; }
        }
        const crm = jf?.crm_v1 || {};

        // 2. Obtener todas las visitas (1:N) asociadas a este proyecto con id_template = 80
        const surveyRes = await pool.query(`
            SELECT 
                s.id_survey,
                s.id_proyecto,
                s.id_template,
                s.id_user,
                s.estado_srv,
                s.header_exec,
                s.body_exec,
                s.fecha_plan_ini,
                s.fecha_plan_fin,
                s.fecha_real_ini,
                s.fecha_real_fin,
                s.latitud,
                s.longitud,
                s.fecha_upload,
                u.name_frst,
                u.apellido_pat,
                u.apellido_mat,
                u.email as tecnico_email,
                u.movil as tecnico_fono
            FROM tsrv_survey s
            LEFT JOIN tsec_users u ON s.id_user = u.id_user
            WHERE s.id_proyecto = $1 AND s.id_template = 80
            ORDER BY s.id_survey ASC
        `, [Number(id_proyecto)]);

        const visitas = surveyRes.rows.map((row, idx) => {
            let header = row.header_exec;
            if (typeof header === 'string') {
                try { header = JSON.parse(header); } catch (_) { header = {}; }
            }
            if (!header || typeof header !== 'object') header = {};

            const tecnicoNombre = row.name_frst 
                ? `${row.name_frst} ${row.apellido_pat || ''} ${row.apellido_mat || ''}`.trim()
                : 'Sin Asignar';

            const contactoObra = header.contacto_obra || {};

            return {
                id_survey: row.id_survey,
                nro_visita: header.nro_visita || (idx + 1),
                tipo_visita: header.tipo_visita || (idx === 0 ? 'INICIAL' : 'REPLANTEO_MANIOBRA'),
                origen: header.origen || 'OPERACIONES',
                estado_srv: row.estado_srv || 'PLANIFICADO',
                id_user: row.id_user,
                tecnico_nombre: tecnicoNombre,
                tecnico_email: row.tecnico_email,
                tecnico_fono: row.tecnico_fono,
                fecha_plan_ini: row.fecha_plan_ini,
                fecha_plan_fin: row.fecha_plan_fin,
                fecha_real_ini: row.fecha_real_ini,
                fecha_real_fin: row.fecha_real_fin,
                contacto_nombre: contactoObra.nombre || crm.contacto_nombre || null,
                contacto_telefono: contactoObra.telefono || crm.contacto_telefono || null,
                contacto_email: contactoObra.email || crm.contacto_email || null,
                observaciones: header.observaciones || header.justificacion || '',
                historial_asignaciones: header.historial_asignaciones || [],
                pdf_url: `/api/servicio/exportar/${row.id_survey}`,
                latitud: row.latitud,
                longitud: row.longitud
            };
        });

        const visitaSolicitadaComercial = Boolean(
            crm.visita_terreno === true || 
            crm.visita_terreno === 'true' || 
            (pry.estado_solicitud_visita && pry.estado_solicitud_visita !== 'SIN_SOLICITAR')
        );

        const visitasSolicitadasManual = [];
        let visitasManuales = [];
        try {
            const vmRes = await pool.query(`
                SELECT vm.*,
                       p.codi_proyecto,
                       pdf.name_doc_orig AS pdf_nombre,
                       f1.name_doc_orig AS foto_1_nombre, f1.mimetype AS foto_1_mimetype,
                       f2.name_doc_orig AS foto_2_nombre, f2.mimetype AS foto_2_mimetype,
                       f3.name_doc_orig AS foto_3_nombre, f3.mimetype AS foto_3_mimetype
                FROM tpry_visita_manual vm
                LEFT JOIN tpry_proyecto p ON vm.id_proyecto = p.id_proyecto
                LEFT JOIN tfmg_file pdf ON vm.id_doc_pdf = pdf.id_doc
                LEFT JOIN tfmg_file f1 ON vm.id_doc_foto_1 = f1.id_doc
                LEFT JOIN tfmg_file f2 ON vm.id_doc_foto_2 = f2.id_doc
                LEFT JOIN tfmg_file f3 ON vm.id_doc_foto_3 = f3.id_doc
                WHERE vm.id_proyecto = $1 AND vm.activo = true
                ORDER BY vm.fecha_visita DESC, vm.id_visita_manual DESC
            `, [Number(id_proyecto)]);
            visitasManuales = vmRes.rows.map(formatearVisitaManualRow);
        } catch (errVm) {
            console.warn('[getVisitasProyecto] No se pudieron cargar visitas_manuales:', errVm.message);
        }
        void visitasSolicitadasManual;

        return res.status(200).json({
            success: true,
            data: {
                id_proyecto: pry.id_proyecto,
                nombre_proyecto: pry.nombre_proyecto,
                codi_proyecto: pry.codi_proyecto,
                cliente_nombre: pry.cliente_nombre,
                cliente_rut: pry.cliente_rut,
                estado_solicitud_visita: pry.estado_solicitud_visita,
                visita_solicitada_comercial: visitaSolicitadaComercial,
                contacto_sugerido: {
                    nombre: crm.contacto_nombre || null,
                    telefono: crm.contacto_telefono || null,
                    email: crm.contacto_email || null
                },
                visitas,
                visitas_manuales: visitasManuales
            }
        });
    } catch (err) {
        console.error("Error en getVisitasProyecto:", err);
        return res.status(500).json({ error: err.message });
    }
};

/**
 * 2. POST /api/operaciones/visita/asignar-web
 * Asigna técnico y fecha a una visita a terreno directamente desde la consola web
 */
const asignarVisitaWeb = async (req, res) => {
    try {
        const {
            id_proyecto,
            id_survey,
            id_user_tecnico,
            fecha_programada,
            contacto_nombre,
            contacto_telefono,
            contacto_email,
            observaciones
        } = req.body;

        if (!id_proyecto || !id_user_tecnico || !fecha_programada) {
            return res.status(400).json({ error: "Faltan parámetros requeridos: id_proyecto, id_user_tecnico y fecha_programada son obligatorios" });
        }

        // 1. Obtener proyecto y cliente
        const pryRes = await pool.query(`
            SELECT p.id_proyecto, p.nombre_proyecto, p.codi_proyecto, p.json_field, p.id_empresa_cliente,
                   e.razon_social as cliente_nombre, e.rut_empresa as cliente_rut
            FROM tpry_proyecto p
            LEFT JOIN tpar_empresas e ON p.id_empresa_cliente = e.id_empresa
            WHERE p.id_proyecto = $1
        `, [Number(id_proyecto)]);

        if (pryRes.rowCount === 0) {
            return res.status(404).json({ error: "Proyecto no encontrado" });
        }

        const pry = pryRes.rows[0];
        let jf = pry.json_field;
        if (typeof jf === 'string') {
            try { jf = JSON.parse(jf); } catch (_) { jf = {}; }
        }
        if (!jf || typeof jf !== 'object') jf = {};
        if (!jf.crm_v1) jf.crm_v1 = {};
        if (!jf.operaciones_v1) jf.operaciones_v1 = {};
        if (!Array.isArray(jf.operaciones_v1.visitas)) jf.operaciones_v1.visitas = [];

        const crm = jf.crm_v1;

        // 2. Obtener datos del técnico inspector
        const userRes = await pool.query(`
            SELECT id_user, name_frst, apellido_pat, apellido_mat, email, movil AS fono
            FROM tsec_users
            WHERE id_user = $1
        `, [Number(id_user_tecnico)]);

        if (userRes.rowCount === 0) {
            return res.status(404).json({ error: "Técnico inspector no encontrado" });
        }

        const tecnico = userRes.rows[0];
        const tecnicoNombre = `${tecnico.name_frst || ''} ${tecnico.apellido_pat || ''}`.trim();
        const asignadoPor = req.user?.name_frst ? `${req.user.name_frst} ${req.user.apellido_pat || ''}`.trim() : 'Coordinador Operaciones Web';

        let resolvedSurveyId = id_survey ? Number(id_survey) : null;

        // Si no vino id_survey explícito, verificar si ya existe un survey PLANIFICADO/Creado para este proyecto
        if (!resolvedSurveyId) {
            const existingSrvRes = await pool.query(`
                SELECT id_survey FROM tsrv_survey 
                WHERE id_proyecto = $1 AND id_template = 80 AND estado_srv NOT IN ('EJECUTADO', 'CANCELADO')
                ORDER BY id_survey DESC LIMIT 1
            `, [Number(id_proyecto)]);
            if (existingSrvRes.rowCount > 0) {
                resolvedSurveyId = existingSrvRes.rows[0].id_survey;
            }
        }

        const contactoPayload = {
            nombre: contacto_nombre || crm.contacto_nombre || '',
            telefono: contacto_telefono || crm.contacto_telefono || '',
            email: contacto_email || crm.contacto_email || ''
        };

        if (resolvedSurveyId) {
            // Actualizar survey existente
            const srvRowRes = await pool.query(`
                SELECT header_exec, body_exec FROM tsrv_survey WHERE id_survey = $1
            `, [resolvedSurveyId]);

            let headerExec = {};
            let bodyExec = {};

            if (srvRowRes.rowCount > 0) {
                headerExec = srvRowRes.rows[0].header_exec;
                if (typeof headerExec === 'string') {
                    try { headerExec = JSON.parse(headerExec); } catch (_) { headerExec = {}; }
                }
                bodyExec = srvRowRes.rows[0].body_exec;
            }

            if (!headerExec || typeof headerExec !== 'object') headerExec = {};
            if (!Array.isArray(headerExec.historial_asignaciones)) headerExec.historial_asignaciones = [];

            headerExec.historial_asignaciones.push({
                id_user: Number(id_user_tecnico),
                tecnico_nombre: tecnicoNombre,
                fecha_asignacion: new Date().toISOString(),
                asignado_por: asignadoPor,
                tipo_accion: "ASIGNACION_WEB"
            });

            headerExec.contacto_obra = contactoPayload;
            headerExec.observaciones = observaciones || headerExec.observaciones || '';

            const bodyPoblado = preSembrarBodyTemplate80(bodyExec, pry, crm, contactoPayload, observaciones);

            await pool.query(`
                UPDATE tsrv_survey
                SET id_user = $1,
                    estado_srv = 'PLANIFICADO',
                    fecha_plan_ini = $2,
                    fecha_plan_fin = $2,
                    header_exec = $3,
                    body_exec = $4
                WHERE id_survey = $5
            `, [
                Number(id_user_tecnico),
                fecha_programada,
                JSON.stringify(headerExec),
                JSON.stringify(bodyPoblado),
                resolvedSurveyId
            ]);
        } else {
            // Crear nuevo registro tsrv_survey con template 80
            const tmplRes = await pool.query(`
                SELECT body_seed, header_seed, approval_seed, id_flow_tmpl 
                FROM tsrv_templates 
                WHERE id_template = 80
            `);

            let bodySeed = { segmentos: [] };
            let headerSeed = {};
            let approvalSeed = {};
            let idFlowTmpl = 1;

            if (tmplRes.rowCount > 0) {
                const t = tmplRes.rows[0];
                bodySeed = typeof t.body_seed === 'string' ? JSON.parse(t.body_seed) : (t.body_seed || { segmentos: [] });
                headerSeed = typeof t.header_seed === 'string' ? JSON.parse(t.header_seed) : (t.header_seed || {});
                approvalSeed = typeof t.approval_seed === 'string' ? JSON.parse(t.approval_seed) : (t.approval_seed || {});
                idFlowTmpl = Number(t.id_flow_tmpl) || 1;
            }

            const headerExec = {
                nro_visita: 1,
                tipo_visita: 'INICIAL',
                origen: 'ASIGNACION_WEB',
                contacto_obra: contactoPayload,
                observaciones: observaciones || '',
                historial_asignaciones: [
                    {
                        id_user: Number(id_user_tecnico),
                        tecnico_nombre: tecnicoNombre,
                        fecha_asignacion: new Date().toISOString(),
                        asignado_por: asignadoPor,
                        tipo_accion: "CREACION_ASIGNACION_WEB"
                    }
                ]
            };

            const bodyPoblado = preSembrarBodyTemplate80(bodySeed, pry, crm, contactoPayload, observaciones);

            const insRes = await pool.query(`
                INSERT INTO tsrv_survey (
                    id_tipo_srv, id_template, id_user, id_user_creacion, id_empresa_cliente,
                    estado_srv, header_seed, body_seed, approval_seed, header_exec, body_exec, approval_exec,
                    fecha_plan_ini, fecha_plan_fin, latitud, longitud, id_proyecto, id_flow_tmpl
                ) VALUES (
                    2, 80, $1, $2, $3,
                    'PLANIFICADO', $4, $5, $6, $7, $8, $9,
                    $10, $11, $12, $13, $14, $15
                ) RETURNING id_survey;
            `, [
                Number(id_user_tecnico),
                req.user?.id_user || 1,
                pry.id_empresa_cliente,
                JSON.stringify(headerSeed),
                JSON.stringify(bodySeed),
                JSON.stringify(approvalSeed),
                JSON.stringify(headerExec),
                JSON.stringify(bodyPoblado),
                JSON.stringify(approvalSeed),
                fecha_programada,
                fecha_programada,
                crm.coordenadas_mapa?.lat || null,
                crm.coordenadas_mapa?.lng || null,
                Number(id_proyecto),
                idFlowTmpl
            ]);

            resolvedSurveyId = insRes.rows[0].id_survey;
        }

        // 3. Actualizar snapshot en tpry_proyecto
        const idxSnapshot = jf.operaciones_v1.visitas.findIndex(v => Number(v.id_survey) === Number(resolvedSurveyId));
        const visitSnapshot = {
            id_survey: resolvedSurveyId,
            nro_visita: 1,
            tipo_visita: 'INICIAL',
            estado: 'PLANIFICADO',
            id_user: Number(id_user_tecnico),
            tecnico_nombre: tecnicoNombre,
            fecha_programada: fecha_programada,
            pdf_url: `/api/servicio/exportar/${resolvedSurveyId}`
        };

        if (idxSnapshot >= 0) {
            jf.operaciones_v1.visitas[idxSnapshot] = visitSnapshot;
        } else {
            jf.operaciones_v1.visitas.push(visitSnapshot);
        }

        crm.visita_tecnico_asignado = Number(id_user_tecnico);
        crm.fecha_visita_programada = fecha_programada;
        if (contacto_nombre) crm.contacto_nombre = contacto_nombre;
        if (contacto_telefono) crm.contacto_telefono = contacto_telefono;
        if (contacto_email) crm.contacto_email = contacto_email;

        await pool.query(`
            UPDATE tpry_proyecto
            SET estado_solicitud_visita = 'ASIGNADA',
                token_visita = NULL,
                json_field = $1
            WHERE id_proyecto = $2
        `, [JSON.stringify(jf), Number(id_proyecto)]);

        // 4. Despachar notificación por correo al técnico inspector
        // 4. Despachar notificación omnicanal (Email + WhatsApp) al técnico inspector con Deep Link PWA
        try {
            const dirObra = crm.obra_direccion || 'No especificada';
            const fStr = new Date(fecha_programada).toLocaleString('es-CL');

            const contenido = `
              <div style="background: #14171f; border: 1px solid rgba(255, 255, 255, 0.05); border-radius: 14px; padding: 20px; margin-bottom: 20px;">
                <div style="margin-bottom: 12px; font-size: 14px;"><span style="font-weight: 700; color: #38bdf8; display: inline-block; width: 140px;">Cliente:</span> <span style="color: #ffffff; font-weight: bold;">${pry.cliente_nombre || 'N/A'}</span></div>
                <div style="margin-bottom: 12px; font-size: 14px;"><span style="font-weight: 700; color: #38bdf8; display: inline-block; width: 140px;">Proyecto:</span> <span style="color: #ffffff; font-weight: bold;">${pry.nombre_proyecto || 'N/A'}</span></div>
                <div style="margin-bottom: 12px; font-size: 14px;"><span style="font-weight: 700; color: #38bdf8; display: inline-block; width: 140px;">Cód. Cotización:</span> <span style="color: #ffffff; font-weight: bold;">${pry.codi_proyecto || 'N/A'}</span></div>
                <div style="margin-bottom: 12px; font-size: 14px;"><span style="font-weight: 700; color: #38bdf8; display: inline-block; width: 140px;">Fecha Programada:</span> <span style="color: #34d399; font-weight: bold;">${fStr}</span></div>
                <div style="margin-bottom: 12px; font-size: 14px;"><span style="font-weight: 700; color: #38bdf8; display: inline-block; width: 140px;">Contacto en Obra:</span> <span style="color: #ffffff;">${contactoPayload.nombre} (${contactoPayload.telefono})</span></div>
                <div style="margin-bottom: 12px; font-size: 14px;"><span style="font-weight: 700; color: #38bdf8; display: inline-block; width: 140px;">Dirección Obra:</span> <span style="color: #ffffff;">${dirObra}</span></div>
                ${observaciones ? `<div style="margin-bottom: 0; font-size: 14px;"><span style="font-weight: 700; color: #38bdf8; display: inline-block; width: 140px;">Instrucciones:</span> <span style="color: #fbbf24;">${observaciones}</span></div>` : ''}
              </div>
              <p style="color: #94a3b8; font-size: 13px; text-align: center;">Ingresa a la aplicación móvil PWA para completar la encuesta técnica en terreno.</p>
            `;

            const wspMensaje = `👷 *Grúas San Pablo — Nueva Visita Técnica Asignada*\n\n¡Hola ${tecnicoNombre}! Se te ha asignado una inspección en terreno:\n\n📋 *Cotización:* ${pry.codi_proyecto || pry.nombre_proyecto}\n🏢 *Cliente:* ${pry.cliente_nombre || 'N/A'}\n📍 *Obra:* ${dirObra}\n📅 *Fecha:* ${fStr}\n👤 *Contacto:* ${contactoPayload.nombre} (${contactoPayload.telefono})\n${observaciones ? `💬 *Instrucciones:* ${observaciones}\n` : ''}\n📲 *Ingresa directamente a tu inspección aquí:*`;

            await notificacionService.despacharNotificacion({
                evento: 'ASIGNACION_VISITA_TECNICA',
                canales: ['EMAIL', 'WHATSAPP'],
                destinatario: {
                    nombre: tecnicoNombre,
                    email: tecnico.email,
                    telefono: tecnico.fono
                },
                deepLink: {
                    tipoApp: 'PWA',
                    ruta: 'inspeccion',
                    params: { id_survey: resolvedSurveyId }
                },
                emailData: {
                    asunto: `👷 Asignación de Visita a Terreno - ${pry.codi_proyecto || pry.nombre_proyecto}`,
                    titulo: "Nueva Visita Técnica Asignada",
                    subtitulo: `Estimado(a) ${tecnicoNombre}, se te ha asignado la inspección técnica en terreno para la siguiente obra:`,
                    contenido,
                    botonTexto: "ABRIR SURVEY EN PWA"
                },
                wspData: {
                    mensaje: wspMensaje
                }
            });
        } catch (mailErr) {
            console.warn("[asignarVisitaWeb] Error despachando notificación omnicanal:", mailErr.message);
        }

        return res.status(200).json({
            success: true,
            message: "Visita técnica asignada exitosamente en web y notificada al inspector.",
            id_survey: resolvedSurveyId,
            id_proyecto: Number(id_proyecto),
            estado_srv: "PLANIFICADO"
        });
    } catch (err) {
        console.error("Error en asignarVisitaWeb:", err);
        return res.status(500).json({ error: err.message });
    }
};

/**
 * 3. POST /api/operaciones/visita/:id_survey/reasignar
 * Reasigna el inspector técnico por imprevistos operativos antes de la ejecución
 */
const reasignarVisita = async (req, res) => {
    try {
        const { id_survey } = req.params;
        const { id_user_nuevo, motivo, fecha_programada } = req.body;

        if (!id_survey || !id_user_nuevo) {
            return res.status(400).json({ error: "Faltan parámetros: id_survey e id_user_nuevo son obligatorios" });
        }

        // 1. Obtener la visita actual
        const srvRes = await pool.query(`
            SELECT s.id_survey, s.id_proyecto, s.id_user, s.estado_srv, s.header_exec, s.fecha_plan_ini,
                   p.nombre_proyecto, p.codi_proyecto, p.json_field, e.razon_social as cliente_nombre
            FROM tsrv_survey s
            LEFT JOIN tpry_proyecto p ON s.id_proyecto = p.id_proyecto
            LEFT JOIN tpar_empresas e ON p.id_empresa_cliente = e.id_empresa
            WHERE s.id_survey = $1
        `, [Number(id_survey)]);

        if (srvRes.rowCount === 0) {
            return res.status(404).json({ error: "Visita no encontrada" });
        }

        const survey = srvRes.rows[0];

        // Validar que no esté ejecutada
        if (['EJECUTADO', 'FINALIZADO'].includes(survey.estado_srv)) {
            return res.status(400).json({ error: "No es posible reasignar una visita técnica que ya se encuentra ejecutada." });
        }

        // 2. Obtener datos del nuevo técnico inspector
        const userRes = await pool.query(`
            SELECT id_user, name_frst, apellido_pat, email, movil AS fono
            FROM tsec_users
            WHERE id_user = $1
        `, [Number(id_user_nuevo)]);

        if (userRes.rowCount === 0) {
            return res.status(404).json({ error: "Nuevo técnico inspector no encontrado" });
        }

        const nuevoTecnico = userRes.rows[0];
        const nuevoTecnicoNombre = `${nuevoTecnico.name_frst || ''} ${nuevoTecnico.apellido_pat || ''}`.trim();
        const reasignadoPor = req.user?.name_frst ? `${req.user.name_frst} ${req.user.apellido_pat || ''}`.trim() : 'Coordinador Operaciones';

        let headerExec = survey.header_exec;
        if (typeof headerExec === 'string') {
            try { headerExec = JSON.parse(headerExec); } catch (_) { headerExec = {}; }
        }
        if (!headerExec || typeof headerExec !== 'object') headerExec = {};
        if (!Array.isArray(headerExec.historial_asignaciones)) headerExec.historial_asignaciones = [];

        headerExec.historial_asignaciones.push({
            id_user_anterior: survey.id_user,
            id_user_nuevo: Number(id_user_nuevo),
            tecnico_nuevo_nombre: nuevoTecnicoNombre,
            motivo: motivo || "Reasignación operacional por imprevistos",
            fecha_reasignacion: new Date().toISOString(),
            reasignado_por: reasignadoPor,
            fecha_programada: fecha_programada || survey.fecha_plan_ini
        });

        // Actualizar survey
        const fechaIni = fecha_programada || survey.fecha_plan_ini;
        await pool.query(`
            UPDATE tsrv_survey
            SET id_user = $1,
                fecha_plan_ini = $2,
                fecha_plan_fin = $2,
                header_exec = $3
            WHERE id_survey = $4
        `, [Number(id_user_nuevo), fechaIni, JSON.stringify(headerExec), Number(id_survey)]);

        // 3. Actualizar snapshot en tpry_proyecto si existe id_proyecto
        if (survey.id_proyecto) {
            let jf = survey.json_field;
            if (typeof jf === 'string') {
                try { jf = JSON.parse(jf); } catch (_) { jf = {}; }
            }
            if (jf && typeof jf === 'object') {
                if (!jf.operaciones_v1) jf.operaciones_v1 = {};
                if (!Array.isArray(jf.operaciones_v1.visitas)) jf.operaciones_v1.visitas = [];

                const idx = jf.operaciones_v1.visitas.findIndex(v => Number(v.id_survey) === Number(id_survey));
                if (idx >= 0) {
                    jf.operaciones_v1.visitas[idx].id_user = Number(id_user_nuevo);
                    jf.operaciones_v1.visitas[idx].tecnico_nombre = nuevoTecnicoNombre;
                    if (fecha_programada) jf.operaciones_v1.visitas[idx].fecha_programada = fecha_programada;
                }
                if (jf.crm_v1) {
                    jf.crm_v1.visita_tecnico_asignado = Number(id_user_nuevo);
                    if (fecha_programada) jf.crm_v1.fecha_visita_programada = fecha_programada;
                }

                await pool.query(`
                    UPDATE tpry_proyecto SET json_field = $1 WHERE id_proyecto = $2
                `, [JSON.stringify(jf), Number(survey.id_proyecto)]);
            }
        }

        // 4. Despachar notificación omnicanal (Email + WhatsApp) al nuevo técnico inspector con Deep Link PWA
        try {
            const fStr = fechaIni ? new Date(fechaIni).toLocaleString('es-CL') : 'A coordinar';
            const contenido = `
              <div style="background: #14171f; border: 1px solid rgba(255, 255, 255, 0.05); border-radius: 14px; padding: 20px; margin-bottom: 20px;">
                <div style="margin-bottom: 12px; font-size: 14px;"><span style="font-weight: 700; color: #38bdf8; display: inline-block; width: 140px;">Cliente:</span> <span style="color: #ffffff; font-weight: bold;">${survey.cliente_nombre || 'N/A'}</span></div>
                <div style="margin-bottom: 12px; font-size: 14px;"><span style="font-weight: 700; color: #38bdf8; display: inline-block; width: 140px;">Proyecto:</span> <span style="color: #ffffff; font-weight: bold;">${survey.nombre_proyecto || 'N/A'}</span></div>
                <div style="margin-bottom: 12px; font-size: 14px;"><span style="font-weight: 700; color: #38bdf8; display: inline-block; width: 140px;">Cód. Cotización:</span> <span style="color: #ffffff; font-weight: bold;">${survey.codi_proyecto || 'N/A'}</span></div>
                <div style="margin-bottom: 12px; font-size: 14px;"><span style="font-weight: 700; color: #38bdf8; display: inline-block; width: 140px;">Fecha Programada:</span> <span style="color: #34d399; font-weight: bold;">${fStr}</span></div>
                <div style="margin-bottom: 0; font-size: 14px;"><span style="font-weight: 700; color: #38bdf8; display: inline-block; width: 140px;">Motivo Cambio:</span> <span style="color: #fbbf24;">${motivo || 'Reasignación operativa de faena'}</span></div>
              </div>
              <p style="color: #94a3b8; font-size: 13px; text-align: center;">Accede a la PWA para consultar los antecedentes de la inspección.</p>
            `;

            const wspMensaje = `🔄 *Grúas San Pablo — Reasignación de Visita a Terreno*\n\n¡Hola ${nuevoTecnicoNombre}! Se te ha reasignado la siguiente inspección:\n\n📋 *Cotización:* ${survey.codi_proyecto || survey.nombre_proyecto}\n🏢 *Cliente:* ${survey.cliente_nombre || 'N/A'}\n📅 *Fecha:* ${fStr}\n⚠️ *Motivo:* ${motivo || 'Reasignación operativa de faena'}\n\n📲 *Ingresa directamente a tu inspección aquí:*`;

            await notificacionService.despacharNotificacion({
                evento: 'REASIGNACION_VISITA_TECNICA',
                canales: ['EMAIL', 'WHATSAPP'],
                destinatario: {
                    nombre: nuevoTecnicoNombre,
                    email: nuevoTecnico.email,
                    telefono: nuevoTecnico.fono
                },
                deepLink: {
                    tipoApp: 'PWA',
                    ruta: 'inspeccion',
                    params: { id_survey: id_survey }
                },
                emailData: {
                    asunto: `🔄 Reasignación de Visita a Terreno - ${survey.codi_proyecto || survey.nombre_proyecto}`,
                    titulo: "Reasignación de Visita a Terreno",
                    subtitulo: `Estimado(a) ${nuevoTecnicoNombre}, se te ha reasignado la siguiente inspección técnica:`,
                    contenido,
                    botonTexto: "ABRIR SURVEY EN PWA"
                },
                wspData: {
                    mensaje: wspMensaje
                }
            });
        } catch (mErr) {
            console.warn("[reasignarVisita] Error despachando notificación omnicanal:", mErr.message);
        }

        return res.status(200).json({
            success: true,
            message: "Visita técnica reasignada con éxito al nuevo técnico inspector.",
            id_survey: Number(id_survey),
            id_user: Number(id_user_nuevo),
            tecnico_nombre: nuevoTecnicoNombre
        });
    } catch (err) {
        console.error("Error en reasignarVisita:", err);
        return res.status(500).json({ error: err.message });
    }
};

/**
 * 4. POST /api/operaciones/visita/crear-operaciones
 * Creación autónoma de visita técnica por operaciones o subsecuente en modelo 1:N
 */
const crearVisitaOperaciones = async (req, res) => {
    try {
        const {
            id_proyecto,
            tipo_visita,
            id_user_tecnico,
            fecha_programada,
            justificacion
        } = req.body;

        if (!id_proyecto || !id_user_tecnico || !fecha_programada) {
            return res.status(400).json({ error: "Faltan parámetros: id_proyecto, id_user_tecnico y fecha_programada son obligatorios" });
        }

        // 1. Obtener proyecto y cliente
        const pryRes = await pool.query(`
            SELECT p.id_proyecto, p.nombre_proyecto, p.codi_proyecto, p.json_field, p.id_empresa_cliente,
                   e.razon_social as cliente_nombre, e.rut_empresa as cliente_rut
            FROM tpry_proyecto p
            LEFT JOIN tpar_empresas e ON p.id_empresa_cliente = e.id_empresa
            WHERE p.id_proyecto = $1
        `, [Number(id_proyecto)]);

        if (pryRes.rowCount === 0) {
            return res.status(404).json({ error: "Proyecto no encontrado" });
        }

        const pry = pryRes.rows[0];
        let jf = pry.json_field;
        if (typeof jf === 'string') {
            try { jf = JSON.parse(jf); } catch (_) { jf = {}; }
        }
        if (!jf || typeof jf !== 'object') jf = {};
        if (!jf.crm_v1) jf.crm_v1 = {};
        if (!jf.operaciones_v1) jf.operaciones_v1 = {};
        if (!Array.isArray(jf.operaciones_v1.visitas)) jf.operaciones_v1.visitas = [];

        const crm = jf.crm_v1;

        // 2. Determinar número de visita consecutivo (1:N)
        const countRes = await pool.query(`
            SELECT COUNT(*) as total FROM tsrv_survey 
            WHERE id_proyecto = $1 AND id_template = 80
        `, [Number(id_proyecto)]);

        const nro_visita = Number(countRes.rows[0].total) + 1;

        // 3. Obtener técnico inspector
        const userRes = await pool.query(`
            SELECT id_user, name_frst, apellido_pat, email, movil AS fono
            FROM tsec_users
            WHERE id_user = $1
        `, [Number(id_user_tecnico)]);

        if (userRes.rowCount === 0) {
            return res.status(404).json({ error: "Técnico inspector no encontrado" });
        }

        const tecnico = userRes.rows[0];
        const tecnicoNombre = `${tecnico.name_frst || ''} ${tecnico.apellido_pat || ''}`.trim();
        const asignadoPor = req.user?.name_frst ? `${req.user.name_frst} ${req.user.apellido_pat || ''}`.trim() : 'Coordinador Operaciones Web';

        // 4. Obtener Template 80
        const tmplRes = await pool.query(`
            SELECT body_seed, header_seed, approval_seed, id_flow_tmpl 
            FROM tsrv_templates 
            WHERE id_template = 80
        `);

        let bodySeed = { segmentos: [] };
        let headerSeed = {};
        let approvalSeed = {};
        let idFlowTmpl = 1;

        if (tmplRes.rowCount > 0) {
            const t = tmplRes.rows[0];
            bodySeed = typeof t.body_seed === 'string' ? JSON.parse(t.body_seed) : (t.body_seed || { segmentos: [] });
            headerSeed = typeof t.header_seed === 'string' ? JSON.parse(t.header_seed) : (t.header_seed || {});
            approvalSeed = typeof t.approval_seed === 'string' ? JSON.parse(t.approval_seed) : (t.approval_seed || {});
            idFlowTmpl = Number(t.id_flow_tmpl) || 1;
        }

        const tipoVisitaFinal = tipo_visita || (nro_visita === 1 ? 'INICIAL' : 'REPLANTEO_MANIOBRA');

        const contactoPayload = {
            nombre: crm.contacto_nombre || '',
            telefono: crm.contacto_telefono || '',
            email: crm.contacto_email || ''
        };

        const headerExec = {
            nro_visita,
            tipo_visita: tipoVisitaFinal,
            origen: 'CREACION_AUTONOMA_OPERACIONES',
            justificacion: justificacion || '',
            contacto_obra: contactoPayload,
            observaciones: justificacion || '',
            historial_asignaciones: [
                {
                    id_user: Number(id_user_tecnico),
                    tecnico_nombre: tecnicoNombre,
                    fecha_asignacion: new Date().toISOString(),
                    asignado_por: asignadoPor,
                    tipo_accion: "CREACION_AUTONOMA_OPERACIONES"
                }
            ]
        };

        const bodyPoblado = preSembrarBodyTemplate80(bodySeed, pry, crm, contactoPayload, justificacion);

        // 5. Insertar nueva visita 1:N
        const insRes = await pool.query(`
            INSERT INTO tsrv_survey (
                id_tipo_srv, id_template, id_user, id_user_creacion, id_empresa_cliente,
                estado_srv, header_seed, body_seed, approval_seed, header_exec, body_exec, approval_exec,
                fecha_plan_ini, fecha_plan_fin, latitud, longitud, id_proyecto, id_flow_tmpl
            ) VALUES (
                2, 80, $1, $2, $3,
                'PLANIFICADO', $4, $5, $6, $7, $8, $9,
                $10, $11, $12, $13, $14, $15
            ) RETURNING id_survey;
        `, [
            Number(id_user_tecnico),
            req.user?.id_user || 1,
            pry.id_empresa_cliente,
            JSON.stringify(headerSeed),
            JSON.stringify(bodySeed),
            JSON.stringify(approvalSeed),
            JSON.stringify(headerExec),
            JSON.stringify(bodyPoblado),
            JSON.stringify(approvalSeed),
            fecha_programada,
            fecha_programada,
            crm.coordenadas_mapa?.lat || null,
            crm.coordenadas_mapa?.lng || null,
            Number(id_proyecto),
            idFlowTmpl
        ]);

        const newSurveyId = insRes.rows[0].id_survey;

        // 6. Actualizar snapshot y bitácora en tpry_proyecto
        jf.operaciones_v1.visitas.push({
            id_survey: newSurveyId,
            nro_visita,
            tipo_visita: tipoVisitaFinal,
            estado: 'PLANIFICADO',
            id_user: Number(id_user_tecnico),
            tecnico_nombre: tecnicoNombre,
            fecha_programada: fecha_programada,
            pdf_url: `/api/servicio/exportar/${newSurveyId}`
        });

        if (!Array.isArray(jf.bitacora)) jf.bitacora = [];
        jf.bitacora.push({
            fecha: new Date().toISOString(),
            accion: `Creación de Visita #${nro_visita} (${tipoVisitaFinal}) por Operaciones`,
            usuario: asignadoPor,
            justificacion: justificacion || "Requerimiento de verificación operacional"
        });

        await pool.query(`
            UPDATE tpry_proyecto
            SET estado_solicitud_visita = 'ASIGNADA',
                json_field = $1
            WHERE id_proyecto = $2
        `, [JSON.stringify(jf), Number(id_proyecto)]);

        // 7. Despachar notificación omnicanal (Email + WhatsApp) al técnico inspector con Deep Link PWA
        try {
            const dirObra = crm.obra_direccion || 'No especificada';
            const fStr = new Date(fecha_programada).toLocaleString('es-CL');
            const contenido = `
              <div style="background: #14171f; border: 1px solid rgba(255, 255, 255, 0.05); border-radius: 14px; padding: 20px; margin-bottom: 20px;">
                <div style="margin-bottom: 12px; font-size: 14px;"><span style="font-weight: 700; color: #38bdf8; display: inline-block; width: 140px;">Cliente:</span> <span style="color: #ffffff; font-weight: bold;">${pry.cliente_nombre || 'N/A'}</span></div>
                <div style="margin-bottom: 12px; font-size: 14px;"><span style="font-weight: 700; color: #38bdf8; display: inline-block; width: 140px;">Proyecto:</span> <span style="color: #ffffff; font-weight: bold;">${pry.nombre_proyecto || 'N/A'}</span></div>
                <div style="margin-bottom: 12px; font-size: 14px;"><span style="font-weight: 700; color: #38bdf8; display: inline-block; width: 140px;">Cód. Cotización:</span> <span style="color: #ffffff; font-weight: bold;">${pry.codi_proyecto || 'N/A'}</span></div>
                <div style="margin-bottom: 12px; font-size: 14px;"><span style="font-weight: 700; color: #38bdf8; display: inline-block; width: 140px;">Tipo de Visita:</span> <span style="color: #38bdf8; font-weight: bold;">Visita #${nro_visita} (${tipoVisitaFinal})</span></div>
                <div style="margin-bottom: 12px; font-size: 14px;"><span style="font-weight: 700; color: #38bdf8; display: inline-block; width: 140px;">Fecha Programada:</span> <span style="color: #34d399; font-weight: bold;">${fStr}</span></div>
                <div style="margin-bottom: 12px; font-size: 14px;"><span style="font-weight: 700; color: #38bdf8; display: inline-block; width: 140px;">Dirección Obra:</span> <span style="color: #ffffff;">${dirObra}</span></div>
                ${justificacion ? `<div style="margin-bottom: 0; font-size: 14px;"><span style="font-weight: 700; color: #38bdf8; display: inline-block; width: 140px;">Justificación:</span> <span style="color: #fbbf24;">${justificacion}</span></div>` : ''}
              </div>
              <p style="color: #94a3b8; font-size: 13px; text-align: center;">Ingresa a la aplicación móvil PWA para gestionar el formulario de inspección.</p>
            `;

            const wspMensaje = `👷 *Grúas San Pablo — Nueva Visita Técnica #${nro_visita}*\n\n¡Hola ${tecnicoNombre}! Operaciones ha programado una nueva inspección en faena:\n\n📋 *Cotización:* ${pry.codi_proyecto || pry.nombre_proyecto}\n🏢 *Cliente:* ${pry.cliente_nombre || 'N/A'}\n🔍 *Tipo:* Visita #${nro_visita} (${tipoVisitaFinal})\n📍 *Obra:* ${dirObra}\n📅 *Fecha:* ${fStr}\n${justificacion ? `💬 *Detalle:* ${justificacion}\n` : ''}\n📲 *Ingresa directamente a tu inspección aquí:*`;

            await notificacionService.despacharNotificacion({
                evento: 'ASIGNACION_VISITA_TECNICA',
                canales: ['EMAIL', 'WHATSAPP'],
                destinatario: {
                    nombre: tecnicoNombre,
                    email: tecnico.email,
                    telefono: tecnico.fono
                },
                deepLink: {
                    tipoApp: 'PWA',
                    ruta: 'inspeccion',
                    params: { id_survey: newSurveyId }
                },
                emailData: {
                    asunto: `👷 Nueva Visita Técnica #${nro_visita} - ${pry.codi_proyecto || pry.nombre_proyecto}`,
                    titulo: `Nueva Visita Técnica Programada (#${nro_visita})`,
                    subtitulo: `Estimado(a) ${tecnicoNombre}, Operaciones ha agendado una nueva inspección técnica para faena:`,
                    contenido,
                    botonTexto: "ABRIR SURVEY EN PWA"
                },
                wspData: {
                    mensaje: wspMensaje
                }
            });
        } catch (mailErr) {
            console.warn("[crearVisitaOperaciones] Error despachando notificación omnicanal:", mailErr.message);
        }

        return res.status(201).json({
            success: true,
            message: `Visita #${nro_visita} (${tipoVisitaFinal}) creada exitosamente por Operaciones.`,
            id_survey: newSurveyId,
            nro_visita,
            tipo_visita: tipoVisitaFinal,
            estado_srv: "PLANIFICADO"
        });
    } catch (err) {
        console.error("Error en crearVisitaOperaciones:", err);
        return res.status(500).json({ error: err.message });
    }
};

/**
 * 5. Flujos originales por Token y Correo (Conserva 100% de compatibilidad)
 */
const solicitarVisita = async (req, res) => {
    try {
        const { id_proyecto } = req.params;
        const { 
            email_coordinador, 
            id_coordinador, 
            contacto_nombre, 
            contacto_telefono, 
            contacto_email,
            obra_nombre,
            obra_direccion,
            obra_ciudad,
            coordenadas_mapa,
            detalle_servicio,
            fecha_visita_plan,
            hora_visita_plan,
            fecha_programada,
            fecha_visita,
            hora_visita
        } = req.body;

        if (!id_proyecto) {
            return res.status(400).json({ error: "Falta id_proyecto" });
        }

        const pryRes = await pool.query(`
            SELECT p.id_proyecto, p.nombre_proyecto, p.codi_proyecto, p.json_field, p.token_visita, p.estado_solicitud_visita, e.razon_social as cliente_nombre
            FROM tpry_proyecto p
            LEFT JOIN tpar_empresas e ON p.id_empresa_cliente = e.id_empresa
            WHERE p.id_proyecto = $1
        `, [id_proyecto]);

        if (pryRes.rowCount === 0) {
            return res.status(404).json({ error: "Proyecto no encontrado" });
        }

        const proyecto = pryRes.rows[0];
        let jsonField = typeof proyecto.json_field === 'string' ? JSON.parse(proyecto.json_field) : (proyecto.json_field || {});

        if (!jsonField.crm_v1) jsonField.crm_v1 = {};

        // Idempotencia y Resiliencia de Tokens de Visita:
        // Si el proyecto ya tiene un token_visita y su estado es PENDIENTE_ASIGNACION, se preserva el token.
        let token = (proyecto.estado_solicitud_visita === 'PENDIENTE_ASIGNACION' && proyecto.token_visita)
            ? proyecto.token_visita
            : crypto.randomUUID();

        // Respaldar en array de tokens válidos en json_field por máxima resiliencia ante reenvíos
        if (!Array.isArray(jsonField.crm_v1.tokens_historicos)) {
            jsonField.crm_v1.tokens_historicos = [];
        }
        if (proyecto.token_visita && !jsonField.crm_v1.tokens_historicos.includes(proyecto.token_visita)) {
            jsonField.crm_v1.tokens_historicos.push(proyecto.token_visita);
        }
        if (!jsonField.crm_v1.tokens_historicos.includes(token)) {
            jsonField.crm_v1.tokens_historicos.push(token);
        }

        // Resolver id_coordinador si no viene directamente y obtener datos para notificación omnicanal
        let resolvedCoordinadorId = id_coordinador ? Number(id_coordinador) : null;
        let coordinadorFono = null;
        let coordinadorNombre = 'Coordinador de Operaciones';
        let resolvedEmail = (email_coordinador || '').trim();
        if (resolvedCoordinadorId || email_coordinador) {
            const uRes = await pool.query(
                `SELECT id_user, movil as fono, CONCAT(name_frst, ' ', apellido_pat) as nombre, email, email_alternativo 
                 FROM tsec_users 
                 WHERE id_user = $1 OR LOWER(email) = LOWER($2) 
                 LIMIT 1`,
                [resolvedCoordinadorId || 0, (email_coordinador || '').trim()]
            );
            if (uRes.rowCount > 0) {
                resolvedCoordinadorId = uRes.rows[0].id_user;
                coordinadorFono = uRes.rows[0].fono;
                coordinadorNombre = uRes.rows[0].nombre?.trim() || coordinadorNombre;
                const emailPrincipal = uRes.rows[0].email || email_coordinador;
                const emailAlt = uRes.rows[0].email_alternativo;
                if (emailAlt && emailAlt.includes('@') && emailAlt.toLowerCase() !== emailPrincipal.toLowerCase()) {
                    resolvedEmail = `${emailPrincipal}, ${emailAlt}`;
                } else if (emailPrincipal) {
                    resolvedEmail = emailPrincipal;
                }
            }
        }

        if (resolvedCoordinadorId) jsonField.crm_v1.coordinador_visita = resolvedCoordinadorId;
        if (contacto_nombre !== undefined) jsonField.crm_v1.contacto_nombre = contacto_nombre;
        if (contacto_telefono !== undefined) jsonField.crm_v1.contacto_telefono = contacto_telefono;
        if (contacto_email !== undefined) jsonField.crm_v1.contacto_email = contacto_email;
        if (obra_nombre) jsonField.crm_v1.obra_nombre = obra_nombre;
        if (obra_direccion) jsonField.crm_v1.obra_direccion = obra_direccion;
        if (obra_ciudad) jsonField.crm_v1.obra_ciudad = obra_ciudad;
        if (coordenadas_mapa) jsonField.crm_v1.coordenadas_mapa = coordenadas_mapa;
        if (detalle_servicio) jsonField.crm_v1.detalle_servicio = detalle_servicio;

        const fPlan = fecha_visita_plan || fecha_visita || (fecha_programada ? fecha_programada.split('T')[0] : null);
        const hPlan = hora_visita_plan || hora_visita || (fecha_programada && fecha_programada.includes('T') ? fecha_programada.split('T')[1].substring(0, 5) : null);
        if (fPlan) jsonField.crm_v1.fecha_visita_plan = fPlan;
        if (hPlan) jsonField.crm_v1.hora_visita_plan = hPlan;
        if (fecha_programada || (fPlan && hPlan)) {
            jsonField.crm_v1.fecha_programada = fecha_programada || `${fPlan}T${hPlan}:00`;
        }

        await pool.query(`
            UPDATE tpry_proyecto
            SET token_visita = $1,
                estado_solicitud_visita = 'PENDIENTE_ASIGNACION',
                json_field = $2
            WHERE id_proyecto = $3
        `, [token, JSON.stringify(jsonField), id_proyecto]);

        // Enviar notificación omnicanal (Email + WhatsApp) al coordinador
        if (resolvedEmail) {
            const crm = jsonField.crm_v1 || {};
            const lat = coordenadas_mapa?.lat || crm.coordenadas_mapa?.lat;
            const lng = coordenadas_mapa?.lng || crm.coordenadas_mapa?.lng;
            const mapUrl = (lat && lng) ? `https://www.google.com/maps?q=${lat},${lng}` : null;
            const ubicacionHtml = mapUrl 
                ? `<a href="${mapUrl}" style="color: #38bdf8; font-weight: bold; text-decoration: underline;" target="_blank">Ver en Google Maps</a>`
                : `<span style="color: #ffffff;">${obra_direccion || crm.obra_direccion || 'No especificada'}</span>`;

            const titulo = "Solicitud de Visita a Terreno";
            const subtitulo = "Se ha solicitado asignar una visita a terreno para la siguiente cotización:";
            const descripcionServicio = detalle_servicio || crm.detalle_servicio || crm.descripcion || proyecto.nombre_proyecto || 'Sin descripción';
            const contactoNombreVal = contacto_nombre || crm.contacto_nombre || 'No especificado';
            const contactoTelefonoVal = (contacto_telefono || crm.contacto_telefono || '').trim();
            const contactoEmailVal = contacto_email || crm.contacto_email || 'No especificado';
            const fechaPlanVal = fPlan || crm.fecha_visita_plan || 'Por coordinar';
            const horaPlanVal = hPlan || crm.hora_visita_plan || '';

            const contactoDisplay = (contactoTelefonoVal && contactoTelefonoVal !== 'No especificado')
                ? `${contactoNombreVal} (${contactoTelefonoVal})`
                : contactoNombreVal;

            const contenido = `
              <div style="background: #14171f; border: 1px solid rgba(255, 255, 255, 0.05); border-radius: 14px; padding: 20px; margin-bottom: 20px;">
                <div style="margin-bottom: 12px; font-size: 14px;"><span style="font-weight: 700; color: #38bdf8; display: inline-block; width: 140px;">Cliente:</span> <span style="color: #ffffff; font-weight: bold;">${proyecto.cliente_nombre || 'N/A'}</span></div>
                <div style="margin-bottom: 12px; font-size: 14px;"><span style="font-weight: 700; color: #38bdf8; display: inline-block; width: 140px;">Proyecto:</span> <span style="color: #ffffff; font-weight: bold;">${proyecto.nombre_proyecto || 'N/A'}</span></div>
                <div style="margin-bottom: 12px; font-size: 14px;"><span style="font-weight: 700; color: #38bdf8; display: inline-block; width: 140px;">Cód. Cotización:</span> <span style="color: #ffffff; font-weight: bold;">${proyecto.codi_proyecto || 'N/A'}</span></div>
                <div style="margin-bottom: 12px; font-size: 14px;"><span style="font-weight: 700; color: #f59e0b; display: inline-block; width: 140px;">Fecha Sugerida:</span> <span style="color: #f59e0b; font-weight: bold;">${fechaPlanVal}${horaPlanVal ? ` a las ${horaPlanVal} hrs` : ''}</span></div>
                <div style="margin-bottom: 12px; font-size: 14px;"><span style="font-weight: 700; color: #38bdf8; display: inline-block; width: 140px;">Contacto Terreno:</span> <span style="color: #ffffff; font-weight: bold;">${contactoDisplay}</span></div>
                <div style="margin-bottom: 12px; font-size: 14px;"><span style="font-weight: 700; color: #38bdf8; display: inline-block; width: 140px;">Correo Contacto:</span> <span style="color: #ffffff;">${contactoEmailVal}</span></div>
                <div style="margin-bottom: 12px; font-size: 14px;"><span style="font-weight: 700; color: #38bdf8; display: inline-block; width: 140px;">Descripción:</span> <span style="color: #ffffff;">${descripcionServicio}</span></div>
                <div style="margin-bottom: 0; font-size: 14px;"><span style="font-weight: 700; color: #38bdf8; display: inline-block; width: 140px;">Ubicación:</span> ${ubicacionHtml}</div>
              </div>
              <p style="color: #94a3b8; font-size: 13px; text-align: center; margin-top: 15px;">Haga clic en el botón inferior para asignar al especialista y definir la fecha.</p>
            `;

            const wspMensaje = `📌 *Grúas San Pablo — Solicitud de Visita a Terreno*\n\n¡Hola ${coordinadorNombre}! El área comercial solicita asignar una inspección técnica:\n\n📋 *Cotización:* ${proyecto.codi_proyecto || proyecto.nombre_proyecto}\n🏢 *Cliente:* ${proyecto.cliente_nombre || 'N/A'}\n📅 *Fecha Sugerida:* ${fechaPlanVal}${horaPlanVal ? ` a las ${horaPlanVal} hrs` : ''}\n📍 *Ubicación:* ${obra_direccion || crm.obra_direccion || 'No especificada'}\n👤 *Contacto:* ${contactoDisplay}\n\n📲 *Asigna el técnico y la fecha aquí:*`;

            await notificacionService.despacharNotificacion({
                evento: 'SOLICITUD_VISITA_COORDINADOR',
                canales: coordinadorFono ? ['EMAIL', 'WHATSAPP'] : ['EMAIL'],
                destinatario: {
                    nombre: coordinadorNombre,
                    email: resolvedEmail,
                    telefono: coordinadorFono
                },
                deepLink: {
                    tipoApp: 'PUBLIC',
                    ruta: `asignar-visita/${token}`
                },
                emailData: {
                    asunto: `📌 Solicitud de Visita a Terreno - ${proyecto.codi_proyecto || proyecto.nombre_proyecto}`,
                    titulo,
                    subtitulo,
                    contenido,
                    botonTexto: "ASIGNAR VISITA"
                },
                wspData: {
                    mensaje: wspMensaje
                }
            });
        }

        return res.status(200).json({
            message: "Solicitud registrada con éxito. Notificación enviada al coordinador.",
            token_visita: token
        });
    } catch (err) {
        console.error("Error en solicitarVisita:", err);
        return res.status(500).json({ error: err.message });
    }
};

const getDatosVisita = async (req, res) => {
    try {
        const { token } = req.params;

        const pryRes = await pool.query(`
            SELECT p.id_proyecto, p.nombre_proyecto, p.codi_proyecto, p.json_field, p.id_empresa_cliente, e.razon_social as cliente_nombre, e.rut_empresa as cliente_rut
            FROM tpry_proyecto p
            LEFT JOIN tpar_empresas e ON p.id_empresa_cliente = e.id_empresa
            WHERE (p.token_visita = $1)
               OR (p.estado_solicitud_visita = 'PENDIENTE_ASIGNACION' AND (p.json_field->'crm_v1'->'tokens_historicos')::jsonb ? $1)
        `, [token]);

        if (pryRes.rowCount === 0) {
            return res.status(404).json({ error: "El enlace de asignación no es válido o ya fue utilizado." });
        }

        const pry = pryRes.rows[0];
        const jsonField = typeof pry.json_field === 'string' ? JSON.parse(pry.json_field) : (pry.json_field || {});
        const crm = jsonField.crm_v1 || {};

        let coordinadorData = null;
        if (crm.coordinador_visita) {
            const coordRes = await pool.query(`
                SELECT id_user, email, CONCAT(name_frst, ' ', apellido_pat) as nombre
                FROM tsec_users
                WHERE id_user = $1
            `, [crm.coordinador_visita]);

            if (coordRes.rowCount > 0) {
                coordinadorData = coordRes.rows[0];
            }
        }

        return res.status(200).json({
            proyecto: {
                id_proyecto: pry.id_proyecto,
                nombre_proyecto: pry.nombre_proyecto,
                codi_proyecto: pry.codi_proyecto,
                descripcion: crm.detalle_servicio || pry.descripcion || crm.descripcion || '',
                id_empresa_cliente: pry.id_empresa_cliente,
                cliente_nombre: pry.cliente_nombre || crm.cliente_nombre,
                cliente_rut: pry.cliente_rut,
                obra_nombre: crm.obra_nombre || pry.nombre_proyecto,
                obra_direccion: crm.obra_direccion || '',
                coordenadas_mapa: crm.coordenadas_mapa || null,
                contacto_nombre: crm.contacto_nombre || null,
                contacto_telefono: crm.contacto_telefono || null,
                contacto_email: crm.contacto_email || null,
                coordinador: coordinadorData
            }
        });
    } catch (err) {
        console.error("Error en getDatosVisita:", err);
        return res.status(500).json({ error: err.message });
    }
};

const asignarVisita = async (req, res) => {
    try {
        const { token } = req.params;
        const { id_ejecutor, fecha_visita, id_coordinador, fes_pin_hash, comentarios_coordinador } = req.body;

        // 1. Obtener proyecto y resolver coordinador si no viene en el body
        const tokenPryRes = await pool.query(`
            SELECT p.id_proyecto, p.nombre_proyecto, p.codi_proyecto, p.id_empresa_cliente, p.json_field,
                   e.razon_social as cliente_nombre, e.rut_empresa as cliente_rut
            FROM tpry_proyecto p
            LEFT JOIN tpar_empresas e ON p.id_empresa_cliente = e.id_empresa
            WHERE (p.token_visita = $1)
               OR (p.estado_solicitud_visita = 'PENDIENTE_ASIGNACION' AND (p.json_field->'crm_v1'->'tokens_historicos')::jsonb ? $1)
        `, [token]);

        if (tokenPryRes.rowCount === 0) {
            return res.status(404).json({ error: "Token inválido o expirado" });
        }

        const pryRow = tokenPryRes.rows[0];
        const jField = typeof pryRow.json_field === 'string' ? JSON.parse(pryRow.json_field) : (pryRow.json_field || {});
        const crm = jField.crm_v1 || {};

        let resolvedCoordId = id_coordinador ? Number(id_coordinador) : (crm.coordinador_visita ? Number(crm.coordinador_visita) : null);

        // Fallback robusto: Si no viene en el body ni en json_field, resolver por el PIN hash FES del usuario
        if (!resolvedCoordId && fes_pin_hash) {
            const uPinRes = await pool.query(
                `SELECT id_user FROM tsec_users WHERE pass_hash_fes = $1 LIMIT 1`,
                [fes_pin_hash.trim()]
            );
            if (uPinRes.rowCount > 0) {
                resolvedCoordId = uPinRes.rows[0].id_user;
                if (!crm.coordinador_visita) {
                    crm.coordinador_visita = resolvedCoordId;
                }
            }
        }

        if (!id_ejecutor || !fecha_visita || !resolvedCoordId || !fes_pin_hash) {
            return res.status(400).json({ error: "Faltan datos requeridos (incluyendo Firma FES)" });
        }

        // 2. Validar FES PIN del coordinador
        const userRes = await pool.query(`SELECT pass_hash_fes, name_frst, apellido_pat FROM tsec_users WHERE id_user = $1`, [resolvedCoordId]);
        if (userRes.rowCount === 0) {
            return res.status(404).json({ error: "Usuario coordinador no encontrado." });
        }

        const realHash = userRes.rows[0].pass_hash_fes;
        if (!realHash || realHash.toLowerCase() !== fes_pin_hash.toLowerCase()) {
            return res.status(401).json({ error: "Firma Electrónica Simple inválida. PIN incorrecto." });
        }

        const asignadoPor = `${userRes.rows[0].name_frst || ''} ${userRes.rows[0].apellido_pat || ''}`.trim() || 'Coordinador de Operaciones';

        // 3. Obtener datos del especialista técnico asignado
        const userEjecRes = await pool.query(`
            SELECT id_user, name_frst, apellido_pat, apellido_mat, email, email_alternativo, movil AS fono
            FROM tsec_users
            WHERE id_user = $1
        `, [Number(id_ejecutor)]);

        if (userEjecRes.rowCount === 0) {
            return res.status(404).json({ error: "Especialista técnico no encontrado" });
        }

        const tecnico = userEjecRes.rows[0];
        const tecnicoNombre = `${tecnico.name_frst || ''} ${tecnico.apellido_pat || ''}`.trim();

        // 4. Instanciar o actualizar survey tsrv_survey con template 80
        let resolvedSurveyId = null;
        const existingSrvRes = await pool.query(`
            SELECT id_survey FROM tsrv_survey 
            WHERE id_proyecto = $1 AND id_template = 80 AND estado_srv NOT IN ('EJECUTADO', 'CANCELADO')
            ORDER BY id_survey DESC LIMIT 1
        `, [Number(pryRow.id_proyecto)]);

        if (existingSrvRes.rowCount > 0) {
            resolvedSurveyId = existingSrvRes.rows[0].id_survey;
        }

        const contactoPayload = {
            nombre: crm.contacto_nombre || '',
            telefono: crm.contacto_telefono || '',
            email: crm.contacto_email || ''
        };

        if (resolvedSurveyId) {
            const srvRowRes = await pool.query(`
                SELECT header_exec, body_exec FROM tsrv_survey WHERE id_survey = $1
            `, [resolvedSurveyId]);

            let headerExec = {};
            let bodyExec = {};

            if (srvRowRes.rowCount > 0) {
                headerExec = srvRowRes.rows[0].header_exec;
                if (typeof headerExec === 'string') {
                    try { headerExec = JSON.parse(headerExec); } catch (_) { headerExec = {}; }
                }
                bodyExec = srvRowRes.rows[0].body_exec;
            }

            if (!headerExec || typeof headerExec !== 'object') headerExec = {};
            if (!Array.isArray(headerExec.historial_asignaciones)) headerExec.historial_asignaciones = [];

            headerExec.historial_asignaciones.push({
                id_user: Number(id_ejecutor),
                tecnico_nombre: tecnicoNombre,
                fecha_asignacion: new Date().toISOString(),
                asignado_por: asignadoPor,
                tipo_accion: "ASIGNACION_TOKEN_PUBLICO"
            });

            headerExec.contacto_obra = contactoPayload;
            headerExec.observaciones = comentarios_coordinador || headerExec.observaciones || '';

            const bodyPoblado = preSembrarBodyTemplate80(bodyExec, pryRow, crm, contactoPayload, comentarios_coordinador);

            await pool.query(`
                UPDATE tsrv_survey
                SET id_user = $1,
                    estado_srv = 'Creado',
                    fecha_plan_ini = $2,
                    fecha_plan_fin = $2,
                    header_exec = $3,
                    body_exec = $4
                WHERE id_survey = $5
            `, [
                Number(id_ejecutor),
                fecha_visita,
                JSON.stringify(headerExec),
                JSON.stringify(bodyPoblado),
                resolvedSurveyId
            ]);
        } else {
            const tmplRes = await pool.query(`
                SELECT body_seed, header_seed, approval_seed, id_flow_tmpl 
                FROM tsrv_templates 
                WHERE id_template = 80
            `);

            let bodySeed = { segmentos: [] };
            let headerSeed = {};
            let approvalSeed = {};
            let idFlowTmpl = 1;

            if (tmplRes.rowCount > 0) {
                const t = tmplRes.rows[0];
                bodySeed = typeof t.body_seed === 'string' ? JSON.parse(t.body_seed) : (t.body_seed || { segmentos: [] });
                headerSeed = typeof t.header_seed === 'string' ? JSON.parse(t.header_seed) : (t.header_seed || {});
                approvalSeed = typeof t.approval_seed === 'string' ? JSON.parse(t.approval_seed) : (t.approval_seed || {});
                idFlowTmpl = Number(t.id_flow_tmpl) || 1;
            }

            const headerExec = {
                nro_visita: 1,
                tipo_visita: 'INICIAL',
                origen: 'ASIGNACION_TOKEN_PUBLICO',
                contacto_obra: contactoPayload,
                observaciones: comentarios_coordinador || '',
                historial_asignaciones: [
                    {
                        id_user: Number(id_ejecutor),
                        tecnico_nombre: tecnicoNombre,
                        fecha_asignacion: new Date().toISOString(),
                        asignado_por: asignadoPor,
                        tipo_accion: "CREACION_ASIGNACION_TOKEN_PUBLICO"
                    }
                ]
            };

            const bodyPoblado = preSembrarBodyTemplate80(bodySeed, pryRow, crm, contactoPayload, comentarios_coordinador);

            const insRes = await pool.query(`
                INSERT INTO tsrv_survey (
                    id_tipo_srv, id_template, id_user, id_user_creacion, id_empresa_cliente,
                    estado_srv, header_seed, body_seed, approval_seed, header_exec, body_exec, approval_exec,
                    fecha_plan_ini, fecha_plan_fin, latitud, longitud, id_proyecto, id_flow_tmpl
                ) VALUES (
                    2, 80, $1, $2, $3,
                    'Creado', $4, $5, $6, $7, $8, $9,
                    $10, $11, $12, $13, $14, $15
                ) RETURNING id_survey;
            `, [
                Number(id_ejecutor),
                resolvedCoordId,
                pryRow.id_empresa_cliente,
                JSON.stringify(headerSeed),
                JSON.stringify(bodySeed),
                JSON.stringify(approvalSeed),
                JSON.stringify(headerExec),
                JSON.stringify(bodyPoblado),
                JSON.stringify(approvalSeed),
                fecha_visita,
                fecha_visita,
                crm.coordenadas_mapa?.lat || null,
                crm.coordenadas_mapa?.lng || null,
                Number(pryRow.id_proyecto),
                idFlowTmpl
            ]);

            resolvedSurveyId = insRes.rows[0].id_survey;
        }

        // 5. Actualizar snapshot en tpry_proyecto
        if (!jField.operaciones_v1) jField.operaciones_v1 = { visitas: [] };
        if (!Array.isArray(jField.operaciones_v1.visitas)) jField.operaciones_v1.visitas = [];

        const idxSnapshot = jField.operaciones_v1.visitas.findIndex(v => Number(v.id_survey) === Number(resolvedSurveyId));
        const visitSnapshot = {
            id_survey: resolvedSurveyId,
            nro_visita: 1,
            tipo_visita: 'INICIAL',
            estado: 'Creado',
            id_user: Number(id_ejecutor),
            tecnico_nombre: tecnicoNombre,
            fecha_programada: fecha_visita,
            pdf_url: `/api/servicio/exportar/${resolvedSurveyId}`
        };

        if (idxSnapshot >= 0) {
            jField.operaciones_v1.visitas[idxSnapshot] = visitSnapshot;
        } else {
            jField.operaciones_v1.visitas.push(visitSnapshot);
        }

        crm.visita_tecnico_asignado = Number(id_ejecutor);
        crm.fecha_visita_programada = fecha_visita;
        if (comentarios_coordinador) {
            crm.comentarios_visita_coordinador = comentarios_coordinador;
        }

        await pool.query(`
            UPDATE tpry_proyecto
            SET estado_solicitud_visita = 'ASIGNADA',
                token_visita = NULL,
                json_field = $1
            WHERE id_proyecto = $2
        `, [JSON.stringify(jField), pryRow.id_proyecto]);

        // 6. Despachar notificación omnicanal (Email + WhatsApp) al técnico inspector
        try {
            const dirObra = crm.obra_direccion || 'No especificada';
            const fStr = new Date(fecha_visita).toLocaleString('es-CL');

            let resolvedEmailTecnico = (tecnico.email || '').trim();
            const emailAlt = tecnico.email_alternativo;
            if (emailAlt && emailAlt.includes('@') && emailAlt.toLowerCase() !== resolvedEmailTecnico.toLowerCase()) {
                resolvedEmailTecnico = `${resolvedEmailTecnico}, ${emailAlt}`;
            }

            const contenido = `
              <div style="background: #14171f; border: 1px solid rgba(255, 255, 255, 0.05); border-radius: 14px; padding: 20px; margin-bottom: 20px;">
                <div style="margin-bottom: 12px; font-size: 14px;"><span style="font-weight: 700; color: #38bdf8; display: inline-block; width: 140px;">Cliente:</span> <span style="color: #ffffff; font-weight: bold;">${pryRow.cliente_nombre || 'N/A'}</span></div>
                <div style="margin-bottom: 12px; font-size: 14px;"><span style="font-weight: 700; color: #38bdf8; display: inline-block; width: 140px;">Proyecto:</span> <span style="color: #ffffff; font-weight: bold;">${pryRow.nombre_proyecto || 'N/A'}</span></div>
                <div style="margin-bottom: 12px; font-size: 14px;"><span style="font-weight: 700; color: #38bdf8; display: inline-block; width: 140px;">Cód. Cotización:</span> <span style="color: #ffffff; font-weight: bold;">${pryRow.codi_proyecto || 'N/A'}</span></div>
                <div style="margin-bottom: 12px; font-size: 14px;"><span style="font-weight: 700; color: #38bdf8; display: inline-block; width: 140px;">Fecha Programada:</span> <span style="color: #34d399; font-weight: bold;">${fStr}</span></div>
                <div style="margin-bottom: 12px; font-size: 14px;"><span style="font-weight: 700; color: #38bdf8; display: inline-block; width: 140px;">Ubicación:</span> <span style="color: #ffffff;">${dirObra}</span></div>
                <div style="margin-bottom: 12px; font-size: 14px;"><span style="font-weight: 700; color: #38bdf8; display: inline-block; width: 140px;">Contacto Terreno:</span> <span style="color: #ffffff;">${contactoPayload.nombre || 'No especificado'} (${contactoPayload.telefono || ''})</span></div>
                <div style="margin-bottom: 12px; font-size: 14px;"><span style="font-weight: 700; color: #38bdf8; display: inline-block; width: 140px;">Observaciones:</span> <span style="color: #cbd5e1;">${comentarios_coordinador || 'Sin observaciones'}</span></div>
              </div>
              <p style="color: #94a3b8; font-size: 13px; text-align: center; margin-top: 15px;">La inspección técnica ya está disponible en su aplicación móvil PWA para iniciar el levantamiento.</p>
            `;

            const titulo = "Visita Técnica Asignada";
            const subtitulo = `Se te ha asignado la inspección técnica para el proyecto "${pryRow.nombre_proyecto || 'S/N'}".`;
            const wspMensaje = `🛠️ *Grúas San Pablo — Nueva Visita Técnica Asignada*\n\n¡Hola ${tecnicoNombre}! Se te ha asignado una inspección técnica en terreno:\n\n📋 *Cotización:* ${pryRow.codi_proyecto || pryRow.nombre_proyecto}\n🏢 *Cliente:* ${pryRow.cliente_nombre || 'N/A'}\n📅 *Fecha:* ${fStr}\n📍 *Ubicación:* ${dirObra}\n👤 *Contacto:* ${contactoPayload.nombre || 'N/A'} (${contactoPayload.telefono || ''})\n\n📲 *Abre la PWA para iniciar la inspección:*`;

            await notificacionService.despacharNotificacion({
                evento: 'VISITA_TECNICA_ASIGNADA',
                canales: tecnico.fono ? ['EMAIL', 'WHATSAPP'] : ['EMAIL'],
                destinatario: {
                    nombre: tecnicoNombre,
                    email: resolvedEmailTecnico,
                    telefono: tecnico.fono
                },
                deepLink: {
                    tipoApp: 'PWA',
                    ruta: 'surveys'
                },
                emailData: {
                    asunto: `🛠️ Visita Técnica Asignada - ${pryRow.codi_proyecto || pryRow.nombre_proyecto}`,
                    titulo,
                    subtitulo,
                    contenido,
                    botonTexto: "ABRIR EN PWA"
                },
                wspData: {
                    mensaje: wspMensaje
                }
            });
        } catch (notifErr) {
            console.error("Error al despachar notificación de visita técnica asignada:", notifErr);
        }

        return res.status(200).json({ 
            message: "Visita asignada y firmada con éxito. Notificación enviada al especialista.", 
            id_proyecto: pryRow.id_proyecto,
            id_survey: resolvedSurveyId 
        });
    } catch (err) {
        console.error("Error en asignarVisita:", err);
        return res.status(500).json({ error: err.message });
    }
};

// ==============================================================================
// VISITAS TÉCNICAS MANUALES (REQ-1240 / SPEC-016 §33 — LG-Storage / Cero Base64)
// ==============================================================================

function contieneBase64(val) {
    if (val === null || val === undefined) return false;
    if (typeof val === 'string') {
        const lower = val.toLowerCase();
        return lower.includes('data:image/') || lower.includes('data:application/pdf') || lower.includes(';base64,');
    }
    if (Array.isArray(val)) return val.some(contieneBase64);
    if (typeof val === 'object') return Object.values(val).some(contieneBase64);
    return false;
}

function formatearVisitaManualRow(r) {
    const fotos = [];
    if (r.id_doc_foto_1) {
        fotos.push({
            slot: 1,
            id_doc: Number(r.id_doc_foto_1),
            nombre: r.foto_1_nombre || 'Foto_1.jpg',
            mimetype: r.foto_1_mimetype || 'image/jpeg',
            url: `/api/v1/storage/view/${r.id_doc_foto_1}`
        });
    }
    if (r.id_doc_foto_2) {
        fotos.push({
            slot: 2,
            id_doc: Number(r.id_doc_foto_2),
            nombre: r.foto_2_nombre || 'Foto_2.jpg',
            mimetype: r.foto_2_mimetype || 'image/jpeg',
            url: `/api/v1/storage/view/${r.id_doc_foto_2}`
        });
    }
    if (r.id_doc_foto_3) {
        fotos.push({
            slot: 3,
            id_doc: Number(r.id_doc_foto_3),
            nombre: r.foto_3_nombre || 'Foto_3.jpg',
            mimetype: r.foto_3_mimetype || 'image/jpeg',
            url: `/api/v1/storage/view/${r.id_doc_foto_3}`
        });
    }
    return {
        id_visita_manual: Number(r.id_visita_manual),
        id_proyecto: Number(r.id_proyecto),
        codi_proyecto: r.codi_proyecto || null,
        id_survey_referencia: r.id_survey_referencia ? Number(r.id_survey_referencia) : null,
        fecha_visita: r.fecha_visita ? String(r.fecha_visita).split('T')[0] : null,
        id_user_inspector: r.id_user_inspector ? Number(r.id_user_inspector) : null,
        inspector_nombre: r.inspector_nombre || '',
        observaciones: r.observaciones || '',
        origen_carga: r.origen_carga || 'CONTROL_FLOTA',
        id_doc_pdf: Number(r.id_doc_pdf),
        pdf_nombre: r.pdf_nombre || `Visita_Manual_${r.id_visita_manual}.pdf`,
        pdf_url: `/api/v1/storage/view/${r.id_doc_pdf}`,
        id_doc_foto_1: r.id_doc_foto_1 ? Number(r.id_doc_foto_1) : null,
        id_doc_foto_2: r.id_doc_foto_2 ? Number(r.id_doc_foto_2) : null,
        id_doc_foto_3: r.id_doc_foto_3 ? Number(r.id_doc_foto_3) : null,
        fotos,
        id_user_carga: r.id_user_carga ? Number(r.id_user_carga) : null,
        usuario_carga_nombre: r.usuario_carga_nombre || 'Control de Flota',
        activo: r.activo !== false,
        created_at: r.created_at,
        updated_at: r.updated_at
    };
}

async function resolverUsuarioCarga(req) {
    const authUser = await verificarUsuarioJwtRequest(req, pool, { permitirQueryToken: false });
    if (!authUser || !authUser.id_user) {
        return null;
    }
    const rolPrincipal = (Array.isArray(authUser.rolesNames) && authUser.rolesNames[0]) ? authUser.rolesNames[0] : 'COORD';
    return {
        id_user: Number(authUser.id_user),
        nombre: authUser.nombre_usuario || authUser.email || `Usuario #${authUser.id_user}`,
        rol: String(rolPrincipal).toUpperCase()
    };
}

const descargarPlantillaManualPdf = async (req, res) => {
    try {
        const idProyecto = req.query?.id_proyecto ? Number(req.query.id_proyecto) : null;
        const forceDownload = req.query?.download === '1' || req.query?.download === 'true';
        const { buffer, filename } = await generarPlantillaVisitaManualPdf({ id_proyecto: idProyecto });

        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `${forceDownload ? 'attachment' : 'inline'}; filename="${filename}"`);
        res.setHeader('Content-Length', buffer.length);
        return res.status(200).send(buffer);
    } catch (err) {
        console.error('Error en descargarPlantillaManualPdf:', err);
        return res.status(500).json({ success: false, error: err.message });
    }
};

const listarVisitasManuales = async (req, res) => {
    try {
        const idProyecto = req.query?.id_proyecto ? Number(req.query.id_proyecto) : null;
        const params = [];
        let whereSql = 'WHERE vm.activo = true';
        if (idProyecto && !Number.isNaN(idProyecto)) {
            params.push(idProyecto);
            whereSql += ` AND vm.id_proyecto = $${params.length}`;
        }
        const { rows } = await pool.query(`
            SELECT vm.*,
                   p.codi_proyecto,
                   pdf.name_doc_orig AS pdf_nombre,
                   f1.name_doc_orig AS foto_1_nombre, f1.mimetype AS foto_1_mimetype,
                   f2.name_doc_orig AS foto_2_nombre, f2.mimetype AS foto_2_mimetype,
                   f3.name_doc_orig AS foto_3_nombre, f3.mimetype AS foto_3_mimetype
            FROM tpry_visita_manual vm
            LEFT JOIN tpry_proyecto p ON vm.id_proyecto = p.id_proyecto
            LEFT JOIN tfmg_file pdf ON vm.id_doc_pdf = pdf.id_doc
            LEFT JOIN tfmg_file f1 ON vm.id_doc_foto_1 = f1.id_doc
            LEFT JOIN tfmg_file f2 ON vm.id_doc_foto_2 = f2.id_doc
            LEFT JOIN tfmg_file f3 ON vm.id_doc_foto_3 = f3.id_doc
            ${whereSql}
            ORDER BY vm.fecha_visita DESC, vm.id_visita_manual DESC
        `, params);
        return res.status(200).json({
            success: true,
            data: rows.map(formatearVisitaManualRow)
        });
    } catch (err) {
        console.error('Error en listarVisitasManuales:', err);
        return res.status(500).json({ success: false, error: err.message });
    }
};

const getVisitasManualesProyecto = async (req, res) => {
    try {
        const idProyecto = Number(req.params.id_proyecto);
        if (!idProyecto || Number.isNaN(idProyecto)) {
            return res.status(400).json({ success: false, error: 'id_proyecto inválido' });
        }
        const { rows } = await pool.query(`
            SELECT vm.*,
                   p.codi_proyecto,
                   pdf.name_doc_orig AS pdf_nombre,
                   f1.name_doc_orig AS foto_1_nombre, f1.mimetype AS foto_1_mimetype,
                   f2.name_doc_orig AS foto_2_nombre, f2.mimetype AS foto_2_mimetype,
                   f3.name_doc_orig AS foto_3_nombre, f3.mimetype AS foto_3_mimetype
            FROM tpry_visita_manual vm
            LEFT JOIN tpry_proyecto p ON vm.id_proyecto = p.id_proyecto
            LEFT JOIN tfmg_file pdf ON vm.id_doc_pdf = pdf.id_doc
            LEFT JOIN tfmg_file f1 ON vm.id_doc_foto_1 = f1.id_doc
            LEFT JOIN tfmg_file f2 ON vm.id_doc_foto_2 = f2.id_doc
            LEFT JOIN tfmg_file f3 ON vm.id_doc_foto_3 = f3.id_doc
            WHERE vm.id_proyecto = $1 AND vm.activo = true
            ORDER BY vm.fecha_visita DESC, vm.id_visita_manual DESC
        `, [idProyecto]);

        return res.status(200).json({
            success: true,
            data: rows.map(formatearVisitaManualRow)
        });
    } catch (err) {
        console.error('Error en getVisitasManualesProyecto:', err);
        return res.status(500).json({ success: false, error: err.message });
    }
};

const registrarVisitaManual = async (req, res) => {
    const client = await pool.connect();
    try {
        const usuarioCarga = await resolverUsuarioCarga(req);
        if (!usuarioCarga) {
            return res.status(401).json({ success: false, error: 'Usuario no autenticado o sesión JWT inválida.' });
        }

        const idProyecto = Number(req.params.id_proyecto);
        if (!idProyecto || Number.isNaN(idProyecto)) {
            return res.status(400).json({ success: false, error: 'id_proyecto inválido' });
        }

        // 1. Doble Candado Anti-Base64 (Art. 4.4 AGENTS.md)
        if (contieneBase64(req.body)) {
            return res.status(422).json({
                success: false,
                code: 'BASE64_PROHIBIDO_LG_STORAGE',
                error: 'Prohibido enviar archivos en Base64. Suba primero mediante POST /api/v1/storage/upload y envíe únicamente id_doc.'
            });
        }

        const {
            fecha_visita,
            id_user_inspector = null,
            inspector_nombre = '',
            id_survey_referencia = null,
            observaciones = '',
            origen_carga = 'CONTROL_FLOTA',
            id_doc_pdf,
            fotos_id_docs,
            id_doc_foto_1 = null,
            id_doc_foto_2 = null,
            id_doc_foto_3 = null
        } = req.body || {};

        if (Array.isArray(id_doc_pdf) || !Number.isInteger(Number(id_doc_pdf)) || Number(id_doc_pdf) <= 0) {
            return res.status(400).json({
                success: false,
                error: 'Debe adjuntar exactamente 1 PDF escaneado válido (id_doc_pdf entero positivo).'
            });
        }
        const pdfDocId = Number(id_doc_pdf);

        let fotosList = [];
        if (Array.isArray(fotos_id_docs)) {
            if (fotos_id_docs.length > 3) {
                return res.status(422).json({
                    success: false,
                    code: 'MAXIMO_FOTOS_EXCEDIDO',
                    error: 'Solo se permiten hasta 3 fotografías de respaldo por visita manual.'
                });
            }
            fotosList = fotos_id_docs.map(x => Number(x)).filter(n => Number.isInteger(n) && n > 0);
        } else {
            fotosList = [id_doc_foto_1, id_doc_foto_2, id_doc_foto_3]
                .map(x => Number(x))
                .filter(n => Number.isInteger(n) && n > 0);
        }

        if (fotosList.length > 3) {
            return res.status(422).json({
                success: false,
                code: 'MAXIMO_FOTOS_EXCEDIDO',
                error: 'Solo se permiten hasta 3 fotografías de respaldo por visita manual.'
            });
        }
        if (fotosList.includes(pdfDocId) || new Set(fotosList).size !== fotosList.length) {
            return res.status(422).json({
                success: false,
                error: 'Los identificadores id_doc de PDF y fotografías no pueden repetirse.'
            });
        }

        const allDocIds = [pdfDocId, ...fotosList];
        const filesRes = await client.query(
            `SELECT id_doc, mimetype, name_doc_orig, name_doc_interno FROM tfmg_file WHERE id_doc = ANY($1::int[])`,
            [allDocIds]
        );
        const fileMap = new Map(filesRes.rows.map(f => [Number(f.id_doc), f]));

        const pdfRow = fileMap.get(pdfDocId);
        if (!pdfRow) {
            return res.status(422).json({ success: false, error: `El archivo PDF id_doc=${pdfDocId} no existe en tfmg_file.` });
        }
        const pdfMime = String(pdfRow.mimetype || '').toLowerCase();
        const pdfOrig = String(pdfRow.name_doc_orig || pdfRow.name_doc_interno || '').toLowerCase();
        if (!pdfMime.includes('pdf') && !pdfOrig.endsWith('.pdf')) {
            return res.status(422).json({ success: false, error: 'El respaldo principal debe ser un archivo PDF válido.' });
        }

        for (const fId of fotosList) {
            const fRow = fileMap.get(fId);
            if (!fRow) {
                return res.status(422).json({ success: false, error: `La fotografía id_doc=${fId} no existe en tfmg_file.` });
            }
            const fMime = String(fRow.mimetype || '').toLowerCase();
            const fOrig = String(fRow.name_doc_orig || fRow.name_doc_interno || '').toLowerCase();
            if (!fMime.startsWith('image/') && !/\.(jpg|jpeg|png|webp)$/.test(fOrig)) {
                return res.status(422).json({ success: false, error: `El archivo id_doc=${fId} debe ser una imagen (JPG, PNG o WEBP).` });
            }
        }

        const pryCheck = await client.query(
            `SELECT id_proyecto, codi_proyecto, json_field FROM tpry_proyecto WHERE id_proyecto = $1 FOR UPDATE`,
            [idProyecto]
        );
        if (pryCheck.rows.length === 0) {
            return res.status(404).json({ success: false, error: 'Proyecto no encontrado.' });
        }

        let inspectorNombreFinal = String(inspector_nombre || '').trim();
        const inspectorUserId = id_user_inspector ? Number(id_user_inspector) : null;
        if (!inspectorNombreFinal && inspectorUserId) {
            const uInsp = await client.query(`SELECT name_frst, apellido_pat, email FROM tsec_users WHERE id_user = $1 LIMIT 1`, [inspectorUserId]);
            if (uInsp.rows.length > 0) {
                inspectorNombreFinal = `${uInsp.rows[0].name_frst || ''} ${uInsp.rows[0].apellido_pat || ''}`.trim() || uInsp.rows[0].email;
            }
        }
        if (!inspectorNombreFinal) {
            inspectorNombreFinal = usuarioCarga.nombre || 'Inspector Terreno GSP';
        }

        await client.query('BEGIN');

        const insRes = await client.query(`
            INSERT INTO tpry_visita_manual (
                id_proyecto, id_survey_referencia, fecha_visita, id_user_inspector, inspector_nombre,
                observaciones, origen_carga, id_doc_pdf, id_doc_foto_1, id_doc_foto_2, id_doc_foto_3,
                id_user_carga, usuario_carga_nombre
            )
            VALUES ($1, $2, COALESCE($3::date, CURRENT_DATE), $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
            RETURNING *
        `, [
            idProyecto,
            id_survey_referencia ? Number(id_survey_referencia) : null,
            fecha_visita || null,
            inspectorUserId,
            inspectorNombreFinal,
            observaciones ? String(observaciones).trim() : null,
            String(origen_carga || 'CONTROL_FLOTA').slice(0, 40),
            pdfDocId,
            fotosList[0] || null,
            fotosList[1] || null,
            fotosList[2] || null,
            usuarioCarga.id_user,
            usuarioCarga.nombre
        ]);

        const created = insRes.rows[0];

        // Asegurar crm_v1.visita_terreno = true preservando el resto de json_field
        let jf = pryCheck.rows[0].json_field || {};
        if (typeof jf === 'string') {
            try { jf = JSON.parse(jf); } catch (_) { jf = {}; }
        }
        if (!jf || typeof jf !== 'object') jf = {};
        if (!jf.crm_v1 || typeof jf.crm_v1 !== 'object') jf.crm_v1 = {};
        jf.crm_v1.visita_terreno = true;
        await client.query(`UPDATE tpry_proyecto SET json_field = $1::jsonb WHERE id_proyecto = $2`, [JSON.stringify(jf), idProyecto]);

        // Si regulariza una visita programada pendiente en tsrv_survey, marcar traza en header_exec sin falsificar FES
        if (id_survey_referencia) {
            const srvRes = await client.query(
                `SELECT id_survey, estado_srv, header_exec FROM tsrv_survey WHERE id_survey = $1 AND id_proyecto = $2 LIMIT 1`,
                [Number(id_survey_referencia), idProyecto]
            );
            if (srvRes.rows.length > 0 && ['PLANIFICADO', 'Creado', 'Asignada'].includes(String(srvRes.rows[0].estado_srv || ''))) {
                let hExec = srvRes.rows[0].header_exec || {};
                if (typeof hExec === 'string') {
                    try { hExec = JSON.parse(hExec); } catch (_) { hExec = {}; }
                }
                hExec.regularizada_manual = true;
                hExec.id_visita_manual = created.id_visita_manual;
                hExec.fecha_regularizacion = new Date().toISOString();
                await client.query(
                    `UPDATE tsrv_survey SET estado_srv = 'VERIFICACION', header_exec = $1::jsonb WHERE id_survey = $2`,
                    [JSON.stringify(hExec), Number(id_survey_referencia)]
                );
            }
        }

        // Traza en Bitácora General Heredable
        try {
            await client.query(`
                INSERT INTO tpry_proyecto_bitacora (
                    id_proyecto, id_user, usuario_nombre, rol_usuario, etapa_proceso, tipo_registro, categoria, mensaje
                ) VALUES ($1, $2, $3, $4, 'VALIDACION_OT', 'SISTEMA', 'VISITA_MANUAL', $5)
            `, [
                idProyecto,
                usuarioCarga.id_user,
                usuarioCarga.nombre,
                usuarioCarga.rol,
                `Visita técnica manual digitalizada (VM-#${created.id_visita_manual}: PDF id_doc #${pdfDocId} + ${fotosList.length} foto(s)) — Inspector: ${inspectorNombreFinal}`
            ]);
        } catch (bitErr) {
            console.warn('[registrarVisitaManual] Aviso al insertar bitácora:', bitErr.message);
        }

        await client.query('COMMIT');

        const enriched = await pool.query(`
            SELECT vm.*,
                   p.codi_proyecto,
                   pdf.name_doc_orig AS pdf_nombre,
                   f1.name_doc_orig AS foto_1_nombre, f1.mimetype AS foto_1_mimetype,
                   f2.name_doc_orig AS foto_2_nombre, f2.mimetype AS foto_2_mimetype,
                   f3.name_doc_orig AS foto_3_nombre, f3.mimetype AS foto_3_mimetype
            FROM tpry_visita_manual vm
            LEFT JOIN tpry_proyecto p ON vm.id_proyecto = p.id_proyecto
            LEFT JOIN tfmg_file pdf ON vm.id_doc_pdf = pdf.id_doc
            LEFT JOIN tfmg_file f1 ON vm.id_doc_foto_1 = f1.id_doc
            LEFT JOIN tfmg_file f2 ON vm.id_doc_foto_2 = f2.id_doc
            LEFT JOIN tfmg_file f3 ON vm.id_doc_foto_3 = f3.id_doc
            WHERE vm.id_visita_manual = $1
            LIMIT 1
        `, [created.id_visita_manual]);

        return res.status(201).json({
            success: true,
            data: formatearVisitaManualRow(enriched.rows[0] || created)
        });
    } catch (err) {
        try { await client.query('ROLLBACK'); } catch (_) {}
        console.error('Error en registrarVisitaManual:', err);
        return res.status(500).json({ success: false, error: err.message });
    } finally {
        client.release();
    }
};

const eliminarVisitaManual = async (req, res) => {
    try {
        const usuario = await resolverUsuarioCarga(req);
        if (!usuario) {
            return res.status(401).json({ success: false, error: 'Usuario no autenticado o sesión JWT inválida.' });
        }
        const idVisitaManual = Number(req.params.id_visita_manual);
        if (!idVisitaManual || Number.isNaN(idVisitaManual)) {
            return res.status(400).json({ success: false, error: 'id_visita_manual inválido' });
        }
        const updRes = await pool.query(`
            UPDATE tpry_visita_manual
            SET activo = false, id_user_baja = $1, fecha_baja = NOW(), updated_at = NOW()
            WHERE id_visita_manual = $2 AND activo = true
            RETURNING *
        `, [usuario.id_user, idVisitaManual]);

        if (updRes.rows.length === 0) {
            return res.status(404).json({ success: false, error: 'Visita manual no encontrada o ya dada de baja.' });
        }

        const row = updRes.rows[0];
        try {
            await pool.query(`
                INSERT INTO tpry_proyecto_bitacora (
                    id_proyecto, id_user, usuario_nombre, rol_usuario, etapa_proceso, tipo_registro, categoria, mensaje
                ) VALUES ($1, $2, $3, $4, 'VALIDACION_OT', 'SISTEMA', 'VISITA_MANUAL', $5)
            `, [
                row.id_proyecto,
                usuario.id_user,
                usuario.nombre,
                usuario.rol,
                `Baja lógica de respaldo de visita técnica manual VM-#${idVisitaManual}.`
            ]);
        } catch (_) {}

        return res.status(200).json({ success: true, data: row });
    } catch (err) {
        console.error('Error en eliminarVisitaManual:', err);
        return res.status(500).json({ success: false, error: err.message });
    }
};

module.exports = {
    solicitarVisita,
    getDatosVisita,
    asignarVisita,
    getVisitasProyecto,
    asignarVisitaWeb,
    reasignarVisita,
    crearVisitaOperaciones,
    descargarPlantillaManualPdf,
    listarVisitasManuales,
    getVisitasManualesProyecto,
    registrarVisitaManual,
    eliminarVisitaManual
};
