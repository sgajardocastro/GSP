const pool = require('../config/postgresPool');
const { esProyectoRental } = require('../services/motorValorizacionService');
const { registrarHitoProceso } = require('../services/biDataWarehouseService');

function normalizarFechaPlan(val, defectoStr, horaDefecto = '08:00:00') {
    if (!val) return defectoStr;
    if (val instanceof Date) {
        if (isNaN(val.getTime())) return defectoStr;
        const yyyy = val.getFullYear();
        const mm = String(val.getMonth() + 1).padStart(2, '0');
        const dd = String(val.getDate()).padStart(2, '0');
        return `${yyyy}-${mm}-${dd} ${horaDefecto}`;
    }
    const str = String(val).trim();
    if (!str) return defectoStr;

    // Si viene en formato MM/DD/YYYY o DD/MM/YYYY
    const matchSlash = str.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    if (matchSlash) {
        const p1 = parseInt(matchSlash[1], 10);
        const p2 = parseInt(matchSlash[2], 10);
        const yyyy = matchSlash[3];
        let mm = String(p1).padStart(2, '0');
        let dd = String(p2).padStart(2, '0');
        if (p1 > 12) {
            dd = String(p1).padStart(2, '0');
            mm = String(p2).padStart(2, '0');
        }
        return `${yyyy}-${mm}-${dd} ${horaDefecto}`;
    }

    // Si ya viene con formato YYYY-MM-DD
    const matchIso = str.match(/^(\d{4}-\d{2}-\d{2})(.*)$/);
    if (matchIso) {
        let hora = matchIso[2].trim() || horaDefecto;
        if (hora.startsWith('T')) hora = hora.substring(1);
        if (hora.length === 5) hora += ':00';
        if (!hora) hora = horaDefecto;
        return matchIso[1] + ' ' + hora;
    }

    // Si viene en formato toString ej 'Thu Nov 19' o con año
    const conAnio = str.includes('202') ? str : (str + ' ' + (new Date().getFullYear()));
    const parsed = new Date(conAnio);
    if (!isNaN(parsed.getTime())) {
        const yyyy = parsed.getFullYear();
        const mm = String(parsed.getMonth() + 1).padStart(2, '0');
        const dd = String(parsed.getDate()).padStart(2, '0');
        return `${yyyy}-${mm}-${dd} ${horaDefecto}`;
    }

    return defectoStr;
}

function formatFechaYMD(val) {
    if (!val) return '';
    if (val instanceof Date) {
        if (isNaN(val.getTime())) return '';
        const yyyy = val.getFullYear();
        const mm = String(val.getMonth() + 1).padStart(2, '0');
        const dd = String(val.getDate()).padStart(2, '0');
        return `${yyyy}-${mm}-${dd}`;
    }
    const str = String(val).trim();
    const matchSlash = str.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    if (matchSlash) {
        const p1 = parseInt(matchSlash[1], 10);
        const p2 = parseInt(matchSlash[2], 10);
        const yyyy = matchSlash[3];
        let mm = String(p1).padStart(2, '0');
        let dd = String(p2).padStart(2, '0');
        if (p1 > 12) { dd = String(p1).padStart(2, '0'); mm = String(p2).padStart(2, '0'); }
        return `${yyyy}-${mm}-${dd}`;
    }
    const matchIso = str.match(/^(\d{4}-\d{2}-\d{2})/);
    if (matchIso) return matchIso[1];
    const parsed = new Date(str.includes('202') ? str : (str + ' ' + (new Date().getFullYear())));
    if (!isNaN(parsed.getTime())) {
        const yyyy = parsed.getFullYear();
        const mm = String(parsed.getMonth() + 1).padStart(2, '0');
        const dd = String(parsed.getDate()).padStart(2, '0');
        return `${yyyy}-${mm}-${dd}`;
    }
    return '';
}

function shiftDateYMD(ymd, deltaDays) {
    if (!ymd || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return null;
    const [y, m, d] = ymd.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
    return dt.toISOString().slice(0, 10);
}

function normalizarRolGrupoRelevo(rolAsignado) {
    const u = String(rolAsignado || '').trim().toUpperCase();
    if (u.includes('RIGGER')) return 'RIGGER';
    if (u.includes('OPERADOR')) return 'OPERADOR';
    if (u.includes('CHOFER') || u.includes('CONDUCTOR')) return 'CHOFER';
    return u || 'OTRO';
}

/**
 * SPEC-022 §15 (SUP-20261230-02):
 * Cierra automáticamente la fecha_plan_fin del registro anterior abierto/solapado a (F - 1 día) 23:59:59 America/Santiago
 * y valida que no queden dos titulares solapados para el mismo (id_proyecto, id_equipo, rol_asignado normalizado).
 * Excluye tramos auxiliares independientes de Chofer Transporte (json_field.id_rel_equipo distinto).
 */
async function normalizarYValidarVigenciasRelevoPersona(client, idPry, gruposPermitidosSet = null) {
    const resRows = await client.query(
        `SELECT rp.id_rel_persona,
                rp.id_user,
                rp.id_equipo,
                rp.rol_asignado,
                rp.orden_turno,
                rp.json_field,
                to_char(rp.fecha_plan_ini AT TIME ZONE 'America/Santiago', 'YYYY-MM-DD') AS ini_ymd,
                to_char(rp.fecha_plan_fin AT TIME ZONE 'America/Santiago', 'YYYY-MM-DD') AS fin_ymd
         FROM tpry_rel_persona rp
         WHERE rp.id_proyecto = $1
           AND rp.id_equipo IS NOT NULL
           AND COALESCE(rp.estado_real, 'PROGRAMADO') NOT IN ('CANCELADO', 'REEMPLAZADO')
           AND COALESCE(rp.activo, true) = true
         ORDER BY rp.fecha_plan_ini ASC, COALESCE(rp.orden_turno, 1) ASC, rp.id_rel_persona ASC
         FOR UPDATE OF rp`,
        [idPry]
    );

    const grupos = new Map();
    for (const row of resRows.rows) {
        const rolGrupo = normalizarRolGrupoRelevo(row.rol_asignado);
        const jf = (row.json_field && typeof row.json_field === 'object' && !Array.isArray(row.json_field)) ? row.json_field : {};
        // Excepción SPEC-022 §11: Chofer Transporte multi-tramo auxiliar vinculado a id_rel_equipo
        if (rolGrupo === 'CHOFER' && jf.id_rel_equipo) continue;

        const gKey = `${Number(row.id_equipo)}::${rolGrupo}`;
        if (gruposPermitidosSet && !gruposPermitidosSet.has(gKey)) continue;
        if (!grupos.has(gKey)) grupos.set(gKey, []);
        grupos.get(gKey).push({ ...row, rol_grupo: rolGrupo });
    }

    const recortesAplicados = [];

    for (const [gKey, lista] of grupos.entries()) {
        if (lista.length <= 1) continue;

        lista.sort((a, b) => {
            if (a.ini_ymd !== b.ini_ymd) return a.ini_ymd < b.ini_ymd ? -1 : 1;
            const oa = Number(a.orden_turno || 1);
            const ob = Number(b.orden_turno || 1);
            if (oa !== ob) return oa - ob;
            return Number(a.id_rel_persona) - Number(b.id_rel_persona);
        });

        for (let i = 0; i < lista.length; i++) {
            const cur = lista[i];
            if (!cur.ini_ymd || !cur.fin_ymd || cur.fin_ymd < cur.ini_ymd) {
                const err = new Error(`Rango de vigencia inválido en asignación de ${cur.rol_asignado || cur.rol_grupo}: inicio ${cur.ini_ymd || '?'} > fin ${cur.fin_ymd || '?'}.`);
                err.statusCode = 409;
                err.codigo = 'SOLAPAMIENTO_VIGENCIA_PERSONA';
                throw err;
            }
        }

        for (let i = 0; i < lista.length - 1; i++) {
            const prev = lista[i];
            const next = lista[i + 1];

            if (next.ini_ymd <= prev.ini_ymd) {
                const err = new Error(
                    `Solapamiento de vigencia en equipo #${prev.id_equipo} (${prev.rol_grupo}): dos asignaciones activas inician en la misma fecha (${prev.ini_ymd}) o fuera de orden. ` +
                    `Para relevo por tramo de días, la fecha de inicio del relevo debe ser estrictamente posterior al inicio del titular anterior (para relevo el mismo día con cambio de máquina use "Relevo de Máquina + Operador").`
                );
                err.statusCode = 409;
                err.codigo = 'SOLAPAMIENTO_VIGENCIA_PERSONA';
                throw err;
            }

            if (prev.fin_ymd >= next.ini_ymd) {
                const nuevoFinYmd = shiftDateYMD(next.ini_ymd, -1);
                if (!nuevoFinYmd || nuevoFinYmd < prev.ini_ymd) {
                    const err = new Error(
                        `No es posible cerrar la vigencia anterior (${prev.ini_ymd} a ${prev.fin_ymd}) antes del relevo (${next.ini_ymd}) en equipo #${prev.id_equipo} (${prev.rol_grupo}).`
                    );
                    err.statusCode = 409;
                    err.codigo = 'SOLAPAMIENTO_VIGENCIA_PERSONA';
                    throw err;
                }
                const corteTs = `${nuevoFinYmd} 23:59:59`;
                await client.query(
                    `UPDATE tpry_rel_persona
                     SET fecha_plan_fin = ($2::timestamp AT TIME ZONE 'America/Santiago'),
                         fecha_actualizacion = NOW()
                     WHERE id_rel_persona = $1`,
                    [prev.id_rel_persona, corteTs]
                );
                prev.fin_ymd = nuevoFinYmd;
                recortesAplicados.push({
                    id_rel_persona: prev.id_rel_persona,
                    grupo: gKey,
                    nuevo_fecha_plan_fin: nuevoFinYmd
                });
            }
        }

        // Validación final determinista: cero traslapes en el grupo
        for (let i = 0; i < lista.length - 1; i++) {
            const a = lista[i];
            const b = lista[i + 1];
            if (a.fin_ymd >= b.ini_ymd) {
                const err = new Error(
                    `Persiste solapamiento de vigencias en equipo #${a.id_equipo} (${a.rol_grupo}): [${a.ini_ymd}..${a.fin_ymd}] y [${b.ini_ymd}..${b.fin_ymd}].`
                );
                err.statusCode = 409;
                err.codigo = 'SOLAPAMIENTO_VIGENCIA_PERSONA';
                throw err;
            }
        }
    }

    return recortesAplicados;
}

async function resolverIdEquipoValido(client, rawId, hintTexto = '') {
    if (!rawId && !hintTexto) return null;

    // 1. Si viene un ID numérico, validar si existe directamente en tequ_equipo
    const parsed = parseInt(rawId, 10);
    if (!isNaN(parsed) && parsed > 0) {
        const direct = await client.query(`SELECT id_equipo FROM tequ_equipo WHERE id_equipo = $1`, [parsed]);
        if (direct.rows.length > 0) {
            return direct.rows[0].id_equipo;
        }
    }

    // 2. Si no existe por ID numérico directo o viene como patente / código (ej: 'PAD-28', 'HW-8842')
    const candidates = [rawId, hintTexto].filter(Boolean).map(s => String(s).trim().toUpperCase());
    for (const cand of candidates) {
        if (!cand) continue;
        const porPatente = await client.query(`
            SELECT id_equipo FROM tequ_equipo 
            WHERE UPPER(TRIM(patente)) = $1 
               OR UPPER(TRIM(codigo_interno)) = $1 
               OR UPPER(TRIM(numero_serie)) = $1
            LIMIT 1
        `, [cand]);
        if (porPatente.rows.length > 0) {
            return porPatente.rows[0].id_equipo;
        }
    }

    // 3. Coincidencia por subcadena / modelo (ej: 'Z62/40' o 'PAD-28')
    for (const cand of candidates) {
        if (!cand || cand.length < 3) continue;
        const porLike = await client.query(`
            SELECT id_equipo FROM tequ_equipo 
            WHERE UPPER(patente) LIKE '%' || $1 || '%'
               OR UPPER(modelo) LIKE '%' || $1 || '%'
            ORDER BY id_equipo ASC
            LIMIT 1
        `, [cand]);
        if (porLike.rows.length > 0) {
            return porLike.rows[0].id_equipo;
        }
    }

    // 4. Si parsed era un número desfasado (ej: 28) pero la patente termina en '-28' (ej: 'PAD-28')
    if (!isNaN(parsed) && parsed > 0) {
        const porNumeroPatente = await client.query(`
            SELECT id_equipo FROM tequ_equipo 
            WHERE UPPER(patente) LIKE '%-' || $1 
               OR UPPER(patente) LIKE '%' || $1 || '%'
            ORDER BY id_equipo ASC
            LIMIT 1
        `, [parsed]);
        if (porNumeroPatente.rows.length > 0) {
            return porNumeroPatente.rows[0].id_equipo;
        }
    }

    return null;
}

// GET /api/proyectos/:id/asignaciones/personas
const getAsignacionesPersona = async (req, res) => {
    try {
        const { id } = req.params;
        const result = await pool.query(
            `SELECT 
                rp.id_rel_persona,
                rp.id_user,
                rp.id_equipo,
                rp.orden_turno,
                p.nombre_proyecto,
                u.name_frst || ' ' || u.apellido_pat AS nombre_completo,
                u.email,
                rp.rol_asignado,
                rp.fecha_plan_ini,
                rp.fecha_plan_fin,
                rp.estado_real
            FROM 
                tpry_rel_persona rp
            INNER JOIN tpry_proyecto p ON rp.id_proyecto = p.id_proyecto
            INNER JOIN tsec_users u ON rp.id_user = u.id_user
            WHERE 
                rp.id_proyecto = $1
                AND COALESCE(rp.estado_real, 'PROGRAMADO') NOT IN ('CANCELADO', 'REEMPLAZADO')
            ORDER BY 
                rp.id_equipo ASC NULLS LAST, rp.orden_turno ASC, rp.fecha_plan_ini ASC`,
            [id]
        );
        res.status(200).json(result.rows);
    } catch (error) {
        console.error('Error al obtener asignaciones de personas:', error);
        res.status(500).json({ error: 'Error interno del servidor al obtener asignaciones de personas.' });
    }
};

// POST /api/proyectos/:id/asignaciones/personas (Idempotente + Cierre automático de vigencia anterior SPEC-022 §15)
const crearAsignacionPersona = async (req, res) => {
    const client = await pool.connect();
    try {
        const { id } = req.params;
        const { id_user, id_equipo, rol_asignado, orden_turno, fecha_plan_ini, fecha_plan_fin, turnos_plan, horas_plan, estado_real, id_user_creacion, observaciones } = req.body;

        const userCheck = await client.query(
            `SELECT activo, name_frst, apellido_pat FROM tsec_users WHERE id_user = $1`,
            [id_user]
        );
        if (userCheck.rowCount === 0 || userCheck.rows[0].activo === false) {
            return res.status(400).json({ error: 'No se puede asignar un usuario inactivo o inexistente.' });
        }

        const ord = Number(orden_turno) || 1;
        const eqId = id_equipo ? Number(id_equipo) : null;
        const idPry = parseInt(id, 10);

        await client.query('BEGIN');

        const existente = await client.query(
            `SELECT id_rel_persona FROM tpry_rel_persona 
             WHERE id_proyecto = $1 AND id_user = $2 AND COALESCE(id_equipo, 0) = COALESCE($3, 0) AND orden_turno = $4 AND estado_real = 'PROGRAMADO'`,
            [idPry, id_user, eqId, ord]
        );

        let result;
        if (existente.rows.length > 0) {
            result = await client.query(
                `UPDATE tpry_rel_persona 
                 SET rol_asignado = $1, fecha_plan_ini = $2, fecha_plan_fin = $3, 
                     turnos_plan = $4, horas_plan = $5, observaciones = $6,
                     fecha_actualizacion = NOW()
                 WHERE id_rel_persona = $7
                 RETURNING *`,
                [rol_asignado, fecha_plan_ini, fecha_plan_fin, turnos_plan, horas_plan, observaciones, existente.rows[0].id_rel_persona]
            );
        } else {
            result = await client.query(
                `INSERT INTO tpry_rel_persona 
                (id_proyecto, id_user, id_equipo, rol_asignado, orden_turno, fecha_plan_ini, fecha_plan_fin, turnos_plan, horas_plan, estado_real, id_user_creacion, observaciones)
                VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
                RETURNING *`,
                [idPry, id_user, eqId, rol_asignado, ord, fecha_plan_ini, fecha_plan_fin, turnos_plan, horas_plan, estado_real || 'PROGRAMADO', id_user_creacion, observaciones]
            );
            await registrarHitoProceso(client, {
                id_proyecto: idPry,
                codigo_hito: 'PRIMER_RECURSO_ASIGNADO',
                id_user: id_user_creacion || null,
                metadatos: { tipo: 'PERSONA', id_user },
                soloSiNoExiste: true
            });
        }

        // SPEC-022 §15: Cerrar automáticamente vigencia anterior a (F - 1 día) y validar cero solapamientos
        if (eqId) {
            const gKey = `${eqId}::${normalizarRolGrupoRelevo(rol_asignado)}`;
            await normalizarYValidarVigenciasRelevoPersona(client, idPry, new Set([gKey]));
        }

        await client.query('COMMIT');
        res.status(201).json(result.rows[0]);
    } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        if (error.statusCode === 409) {
            return res.status(409).json({ error: error.message, codigo: error.codigo || 'SOLAPAMIENTO_VIGENCIA_PERSONA' });
        }
        console.error('Error al crear asignación de persona:', error);
        res.status(500).json({ error: 'Error interno del servidor al crear asignación de persona.' });
    } finally {
        client.release();
    }
};

// DELETE /api/proyectos/:id/asignaciones/personas/:id_rel_persona
const eliminarAsignacionPersona = async (req, res) => {
    try {
        const { id, id_rel_persona } = req.params;
        
        // Candado de Hechos Consumados: Si tiene viaje o reporte, no eliminar físicamente
        const perCheck = await pool.query(`SELECT id_user, id_equipo FROM tpry_rel_persona WHERE id_rel_persona = $1 AND id_proyecto = $2`, [id_rel_persona, id]);
        if (perCheck.rows.length > 0) {
            const { id_user, id_equipo } = perCheck.rows[0];
            const hasTrip = await pool.query(`SELECT 1 FROM tequ_log_desplazamiento WHERE id_proyecto = $1 AND id_user_chofer = $2 LIMIT 1`, [id, id_user]);
            const hasReport = await pool.query(`SELECT 1 FROM tedp_reporte_avance WHERE id_proyecto = $1 AND id_user_operador = $2 LIMIT 1`, [id, id_user]);
            if (hasTrip.rows.length > 0 || hasReport.rows.length > 0) {
                // Marcar como REEMPLAZADO en lugar de borrar
                await pool.query(`UPDATE tpry_rel_persona SET estado_real = 'REEMPLAZADO', fecha_actualizacion = NOW() WHERE id_rel_persona = $1`, [id_rel_persona]);
                return res.status(200).json({ message: 'Personal con historial operacional archivado como REEMPLAZADO.' });
            }
        }

        const result = await pool.query(
            `DELETE FROM tpry_rel_persona 
             WHERE id_rel_persona = $1 AND id_proyecto = $2 
             RETURNING *`,
            [id_rel_persona, id]
        );
        if (result.rowCount === 0) {
            return res.status(404).json({ error: 'Asignación de persona no encontrada.' });
        }
        res.status(200).json({ message: 'Asignación de persona eliminada con éxito.' });
    } catch (error) {
        console.error('Error al eliminar asignación de persona:', error);
        res.status(500).json({ error: 'Error interno del servidor al eliminar asignación de persona.' });
    }
};

// GET /api/proyectos/:id/asignaciones/equipos
const getAsignacionesEquipo = async (req, res) => {
    try {
        const { id } = req.params;
        const result = await pool.query(
            `SELECT 
                re.id_rel_equipo,
                re.id_equipo,
                e.codigo_equipo,
                e.patente,
                e.modelo,
                e.tipo_equipo,
                re.rol_equipo,
                re.seccion_asignacion,
                re.genera_report_diario,
                re.fecha_plan_ini,
                re.fecha_plan_fin,
                re.estado_real,
                re.uid_linea_comercial,
                re.rol_nodo
            FROM 
                tpry_rel_equipo re
            INNER JOIN tequ_equipo e ON re.id_equipo = e.id_equipo
            WHERE 
                re.id_proyecto = $1
                AND COALESCE(re.estado_real, 'PROGRAMADO') NOT IN ('CANCELADO', 'REEMPLAZADO')
            ORDER BY 
                re.seccion_asignacion ASC, re.fecha_plan_ini ASC`,
            [id]
        );
        res.status(200).json(result.rows);
    } catch (error) {
        console.error('Error al obtener asignaciones de equipos:', error);
        res.status(500).json({ error: 'Error interno del servidor al obtener asignaciones de equipos.' });
    }
};

// POST /api/proyectos/:id/asignaciones/equipos (Idempotente)
const crearAsignacionEquipo = async (req, res) => {
    try {
        const { id } = req.params;
        const { id_equipo, rol_equipo, seccion_asignacion, genera_report_diario, fecha_plan_ini, fecha_plan_fin, turnos_plan, horas_plan, estado_real, id_user_creacion, json_field, observaciones, uid_linea_comercial = null, rol_nodo = 'RAIZ' } = req.body;

        const existente = await pool.query(
            `SELECT id_rel_equipo FROM tpry_rel_equipo 
             WHERE id_proyecto = $1 AND id_equipo = $2 AND estado_real = 'PROGRAMADO'`,
            [id, id_equipo]
        );

        let result;
        if (existente.rows.length > 0) {
            result = await pool.query(
                `UPDATE tpry_rel_equipo 
                 SET rol_equipo = $1, seccion_asignacion = $2, genera_report_diario = $3,
                     fecha_plan_ini = $4, fecha_plan_fin = $5, 
                     turnos_plan = $6, horas_plan = $7, observaciones = $8,
                     uid_linea_comercial = COALESCE($10, uid_linea_comercial),
                     rol_nodo = COALESCE($11, rol_nodo),
                     fecha_actualizacion = NOW()
                 WHERE id_rel_equipo = $9
                 RETURNING *`,
                [rol_equipo, seccion_asignacion || 'PRINCIPAL', genera_report_diario !== undefined ? genera_report_diario : true, fecha_plan_ini, fecha_plan_fin, turnos_plan, horas_plan, observaciones, existente.rows[0].id_rel_equipo, uid_linea_comercial, rol_nodo]
            );
        } else {
            result = await pool.query(
                `INSERT INTO tpry_rel_equipo 
                (id_proyecto, id_equipo, rol_equipo, seccion_asignacion, genera_report_diario, fecha_plan_ini, fecha_plan_fin, turnos_plan, horas_plan, estado_real, id_user_creacion, json_field, observaciones, uid_linea_comercial, rol_nodo)
                VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
                RETURNING *`,
                [id, id_equipo, rol_equipo, seccion_asignacion || 'PRINCIPAL', genera_report_diario !== undefined ? genera_report_diario : true, fecha_plan_ini, fecha_plan_fin, turnos_plan, horas_plan, estado_real || 'PROGRAMADO', id_user_creacion, json_field || '{}', observaciones, uid_linea_comercial, rol_nodo || 'RAIZ']
            );
            await registrarHitoProceso(pool, {
                id_proyecto: id,
                codigo_hito: 'PRIMER_RECURSO_ASIGNADO',
                id_user: id_user_creacion || null,
                metadatos: { tipo: 'EQUIPO', id_equipo },
                soloSiNoExiste: true
            });
        }
        res.status(201).json(result.rows[0]);
    } catch (error) {
        console.error('Error al crear asignación de equipo:', error);
        res.status(500).json({ error: 'Error interno del servidor al crear asignación de equipo.' });
    }
};

// DELETE /api/proyectos/:id/asignaciones/equipos/:id_rel_equipo
const eliminarAsignacionEquipo = async (req, res) => {
    try {
        const { id, id_rel_equipo } = req.params;
        
        // Candado de Hechos Consumados
        const eqCheck = await pool.query(`SELECT id_equipo FROM tpry_rel_equipo WHERE id_rel_equipo = $1 AND id_proyecto = $2`, [id_rel_equipo, id]);
        if (eqCheck.rows.length > 0) {
            const { id_equipo } = eqCheck.rows[0];
            const hasTrip = await pool.query(`SELECT 1 FROM tequ_log_desplazamiento WHERE id_proyecto = $1 AND id_equipo = $2 LIMIT 1`, [id, id_equipo]);
            const hasReport = await pool.query(`SELECT 1 FROM tedp_reporte_avance WHERE id_proyecto = $1 AND id_equipo = $2 LIMIT 1`, [id, id_equipo]);
            if (hasTrip.rows.length > 0 || hasReport.rows.length > 0) {
                await pool.query(`UPDATE tpry_rel_equipo SET estado_real = 'REEMPLAZADO', fecha_actualizacion = NOW() WHERE id_rel_equipo = $1`, [id_rel_equipo]);
                return res.status(200).json({ message: 'Equipo con historial operacional archivado como REEMPLAZADO.' });
            }
        }

        const result = await pool.query(
            `DELETE FROM tpry_rel_equipo 
             WHERE id_rel_equipo = $1 AND id_proyecto = $2 
             RETURNING *`,
            [id_rel_equipo, id]
        );
        if (result.rowCount === 0) {
            return res.status(404).json({ error: 'Asignación de equipo no encontrada.' });
        }
        res.status(200).json({ message: 'Asignación de equipo eliminada con éxito.' });
    } catch (error) {
        console.error('Error al eliminar asignación de equipo:', error);
        res.status(500).json({ error: 'Error interno del servidor al eliminar asignación de equipo.' });
    }
};

// PUT /api/proyectos/:id/asignaciones/operativa (ENDPOINT ATÓMICO TRANSACCIONAL ÚNICO)
const guardarAsignacionOperativa = async (req, res) => {
    const client = await pool.connect();
    try {
        const { id } = req.params;
        const {
            equipos_principales = [],
            equipos_auxiliares = [],
            especialistas = [],
            fecha_salida_plan,
            hora_salida_plan,
            fecha_fin_plan,
            hora_fin_plan,
            confirmar_ot = false
        } = req.body;

        const idPry = parseInt(id, 10);
        if (!idPry) return res.status(400).json({ error: 'ID de proyecto inválido.' });

        const userId = (req.user && req.user.id_user) || 1;
        const fIniDefecto = normalizarFechaPlan(fecha_salida_plan, new Date().toISOString(), hora_salida_plan || '08:00:00');
        const fFinDefecto = normalizarFechaPlan(fecha_fin_plan, fIniDefecto, hora_fin_plan || '18:00:00');

        await client.query('BEGIN');

        // Pre-resolución relacional canónica de equipos (tolerancia a IDs desfasados, patentes o códigos)
        const equiposPrincipalesResueltos = [];
        for (const eqP of equipos_principales) {
            const rawId = eqP.id_equipo || eqP.equipo_asignado_id;
            const hint = eqP.patente || eqP.modelo || eqP.descripcion || eqP.subcategoria || '';
            const eqId = await resolverIdEquipoValido(client, rawId, hint);
            if (eqId) {
                equiposPrincipalesResueltos.push({ ...eqP, id_equipo: eqId, equipo_asignado_id: eqId });
            }
        }

        const cleanNoBase64 = (v) => {
            if (typeof v !== 'string') return v;
            if (/^\s*data:/i.test(v) || /data:[^;,\s]+;base64/i.test(v)) return null;
            return v;
        };

        const auxConEquipo = [];
        const auxBorradorSinEquipo = [];
        for (const eqA of equipos_auxiliares) {
            const isObj = typeof eqA === 'object' && eqA !== null;
            const rawId = isObj ? eqA.id_equipo : eqA;
            const hasExplicitEqId = Number(rawId) > 0;
            const hint = isObj ? (eqA.patente || eqA.modelo || '') : '';
            const eqId = (hasExplicitEqId || (rawId && String(rawId).trim() !== '') || (hint && String(hint).trim() !== ''))
                ? await resolverIdEquipoValido(client, rawId, hint)
                : null;

            if (Number(eqId) > 0) {
                auxConEquipo.push(isObj ? { ...eqA, id_equipo: Number(eqId) } : { id_equipo: Number(eqId) });
            } else if (isObj) {
                const horasParsed = (eqA.horas_plan !== '' && eqA.horas_plan !== null && eqA.horas_plan !== undefined && !Number.isNaN(Number(eqA.horas_plan)))
                    ? Number(eqA.horas_plan)
                    : null;
                const draftItem = {
                    descripcion: cleanNoBase64(eqA.descripcion || eqA.rol_equipo || null),
                    rol_equipo: cleanNoBase64(eqA.rol_equipo || eqA.descripcion || null),
                    chofer_id: Number(eqA.chofer_id) > 0 ? Number(eqA.chofer_id) : null,
                    fecha_plan_ini: cleanNoBase64(eqA.fecha_plan_ini || null),
                    fecha_plan_fin: cleanNoBase64(eqA.fecha_plan_fin || null),
                    horas_plan: horasParsed,
                    modalidad_traslado: cleanNoBase64(eqA.modalidad_traslado) || 'IDA_VUELTA',
                    tipo: cleanNoBase64(eqA.tipo) || 'TRASLADOS',
                    subcategoria: cleanNoBase64(eqA.subcategoria || null),
                    uid_linea_comercial: cleanNoBase64(eqA.uid_linea_comercial || eqA._uid || null),
                    unidad: cleanNoBase64(eqA.unidad || null),
                    cantidad: eqA.cantidad ?? 1,
                    valorUnitario: eqA.valorUnitario ?? eqA.valor_unitario ?? null,
                    is_linea_base: Boolean(eqA.is_linea_base)
                };
                const tieneDatosConfigurados = Boolean(
                    draftItem.descripcion ||
                    draftItem.rol_equipo ||
                    draftItem.chofer_id ||
                    draftItem.fecha_plan_ini ||
                    draftItem.fecha_plan_fin ||
                    draftItem.horas_plan !== null ||
                    draftItem.subcategoria ||
                    draftItem.uid_linea_comercial ||
                    draftItem.valorUnitario !== null
                );
                if (tieneDatosConfigurados) {
                    auxBorradorSinEquipo.push(draftItem);
                }
            }
        }

        // 1. Obtener asignaciones previas para respetar candado de hechos consumados
        const prevEquiposRes = await client.query(
            `SELECT id_rel_equipo, id_equipo, seccion_asignacion, estado_real, activo, uid_linea_comercial, rol_nodo, fecha_plan_ini, fecha_plan_fin, horas_plan, json_field
             FROM tpry_rel_equipo
             WHERE id_proyecto = $1
               AND COALESCE(estado_real, 'PROGRAMADO') NOT IN ('CANCELADO', 'REEMPLAZADO')
               AND COALESCE(activo, true) = true`,
            [idPry]
        );
        const prevPersonasRes = await client.query(
            `SELECT id_rel_persona, id_user, id_equipo, rol_asignado, orden_turno, estado_real, activo, fecha_plan_ini, fecha_plan_fin, horas_plan, json_field
             FROM tpry_rel_persona
             WHERE id_proyecto = $1
               AND COALESCE(estado_real, 'PROGRAMADO') NOT IN ('CANCELADO', 'REEMPLAZADO')
               AND COALESCE(activo, true) = true`,
            [idPry]
        );

        // Conjunto de IDs entrantes válidos
        const incomingEqIds = new Set([
            ...equiposPrincipalesResueltos.map(e => e.id_equipo),
            ...auxConEquipo.map(e => e.id_equipo)
        ]);

        const incomingPersonasMap = new Map(); // key: `${id_user}_${id_equipo || 0}_${orden_turno}`
        
        // Recorrer equipos principales y sus tripulantes
        for (const eqP of equiposPrincipalesResueltos) {
            const eqId = eqP.id_equipo;
            if (!eqId) continue;
            
            const eqFIni = normalizarFechaPlan(eqP.fecha_plan_ini, fIniDefecto, '08:00:00');
            const eqFFin = normalizarFechaPlan(eqP.fecha_plan_fin, fFinDefecto, '18:00:00');

            // Operador Titular (Orden 1)
            const op1Id = parseInt(eqP.operador_asignado_id, 10);
            if (op1Id) {
                incomingPersonasMap.set(`${op1Id}_${eqId}_1`, {
                    id_user: op1Id, id_equipo: eqId, rol_asignado: 'Operador Grúa', orden_turno: 1,
                    fecha_plan_ini: eqFIni,
                    fecha_plan_fin: eqFFin
                });
            }

            // Operadores de Relevo (Orden 2+)
            if (Array.isArray(eqP.turnos_operadores)) {
                // SPEC-144 INV-ASIG-02: Descartar si el array del frontend trae en posición 0 al titular
                const relevosPuros = eqP.turnos_operadores.filter((t, idx) => {
                    const opId = parseInt(t.operador_id || t.id_user, 10);
                    if (!opId) return false;
                    if (idx === 0 && (opId === op1Id || t.es_titular)) return false;
                    return true;
                });

                relevosPuros.forEach((t, idx) => {
                    const opRelId = parseInt(t.operador_id || t.id_user, 10);
                    const ord = idx + 2;
                    if (opRelId) {
                        incomingPersonasMap.set(`${opRelId}_${eqId}_${ord}`, {
                            id_user: opRelId, id_equipo: eqId, rol_asignado: 'Operador Grúa', orden_turno: ord,
                            fecha_plan_ini: normalizarFechaPlan(t.fecha_ini, fIniDefecto, '08:00:00'),
                            fecha_plan_fin: normalizarFechaPlan(t.fecha_fin, fFinDefecto, '18:00:00')
                        });
                    }
                });
            }

            // Rigger vinculado al equipo
            const rigId = parseInt(eqP.rigger_asignado_id, 10);
            if (rigId) {
                incomingPersonasMap.set(`${rigId}_${eqId}_1_RIGGER`, {
                    id_user: rigId, id_equipo: eqId, rol_asignado: 'Rigger', orden_turno: 1,
                    fecha_plan_ini: eqFIni,
                    fecha_plan_fin: eqFFin
                });
            }
        }

        // Choferes de equipos auxiliares NO se pre-registran aquí; se registran en el Paso 4 con el relEquipoId real y orden_turno incremental.

        // Recorrer especialistas de terreno
        for (const esp of especialistas) {
            const espId = parseInt(esp.id_user, 10);
            if (espId) {
                const cargo = esp.cargo || 'Especialista Terreno';
                incomingPersonasMap.set(`${espId}_0_1_ESP`, {
                    id_user: espId, id_equipo: null, rol_asignado: cargo, orden_turno: 1,
                    fecha_plan_ini: normalizarFechaPlan(esp.fecha_plan_ini, fIniDefecto, '08:00:00'),
                    fecha_plan_fin: normalizarFechaPlan(esp.fecha_plan_fin, fFinDefecto, '18:00:00')
                });
            }
        }

        // Helper: sumar/restar días a YYYY-MM-DD
        const shiftDateIso = (ymd, deltaDays) => {
            if (!ymd || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return null;
            const [y, m, d] = ymd.split('-').map(Number);
            const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
            return dt.toISOString().slice(0, 10);
        };

        // 2. Gestionar eliminación o cierre temporal de asignaciones reemplazadas respetando Hechos Consumados
        let maxFechaCorteRelevoYMD = null;
        const corteRelevoPorUidLinea = new Map();
        for (const pEq of prevEquiposRes.rows) {
            if (pEq.seccion_asignacion === 'TRASLADO_AUXILIAR') continue;
            if (!incomingEqIds.has(pEq.id_equipo)) {
                const hasTrip = await client.query(`SELECT 1 FROM tequ_log_desplazamiento WHERE id_proyecto = $1 AND id_equipo = $2 LIMIT 1`, [idPry, pEq.id_equipo]);
                const maxRepRes = await client.query(
                    `SELECT MAX(to_char(fecha_reporte, 'YYYY-MM-DD')) AS max_fecha
                     FROM tedp_reporte_avance
                     WHERE id_proyecto = $1 AND id_equipo = $2 AND COALESCE(estado_reporte, '') != 'ANULADO'`,
                    [idPry, pEq.id_equipo]
                );
                const maxRepYMD = (maxRepRes.rows[0] && maxRepRes.rows[0].max_fecha) || null;
                if (hasTrip.rows.length > 0 || maxRepYMD) {
                    const prevIniYMD = formatFechaYMD(pEq.fecha_plan_ini);
                    const prevFinYMD = formatFechaYMD(pEq.fecha_plan_fin);
                    // Buscar si el equipo entrante trae una fecha_plan_ini posterior explícita (aislado por uid_linea_comercial en multimáquina)
                    const nuevosPrincipales = equiposPrincipalesResueltos.filter(ep => !prevEquiposRes.rows.some(r => r.id_equipo === ep.id_equipo));
                    const nuevosCandidatos = nuevosPrincipales.filter(ep =>
                        (ep.uid_linea_comercial && pEq.uid_linea_comercial)
                            ? String(ep.uid_linea_comercial).trim() === String(pEq.uid_linea_comercial).trim()
                            : true
                    );
                    const poolFechaNuevo = nuevosCandidatos.length > 0 ? nuevosCandidatos : nuevosPrincipales;
                    const nuevoIniExplicito = poolFechaNuevo
                        .map(ep => formatFechaYMD(ep.fecha_plan_ini))
                        .filter(d => d && (!prevIniYMD || d > prevIniYMD))
                        .sort()[0] || null;

                    let corteFinYMD = nuevoIniExplicito ? shiftDateIso(nuevoIniExplicito, -1) : maxRepYMD;
                    if (!corteFinYMD) {
                        const hoyChile = new Date(Date.now() - 3 * 3600 * 1000).toISOString().slice(0, 10);
                        corteFinYMD = shiftDateIso(hoyChile, -1) || prevIniYMD;
                    }
                    if (prevIniYMD && corteFinYMD && corteFinYMD < prevIniYMD) {
                        corteFinYMD = prevIniYMD;
                    }
                    if (prevFinYMD && corteFinYMD && corteFinYMD > prevFinYMD) {
                        corteFinYMD = prevFinYMD;
                    }
                    if (corteFinYMD) {
                        const keyCorteUid = (pEq.uid_linea_comercial && String(pEq.uid_linea_comercial).trim()) || '__LEGACY__';
                        const prevCorteUid = corteRelevoPorUidLinea.get(keyCorteUid);
                        if (!prevCorteUid || corteFinYMD > prevCorteUid) {
                            corteRelevoPorUidLinea.set(keyCorteUid, corteFinYMD);
                        }
                        if (!maxFechaCorteRelevoYMD || corteFinYMD > maxFechaCorteRelevoYMD) {
                            maxFechaCorteRelevoYMD = corteFinYMD;
                        }
                    }

                    if (corteFinYMD) {
                        const corteFinTs = `${corteFinYMD} 23:59:59`;
                        await client.query(
                            `UPDATE tpry_rel_equipo
                             SET estado_real = 'REEMPLAZADO',
                                 fecha_plan_fin = $2::timestamp AT TIME ZONE 'America/Santiago',
                                 fecha_actualizacion = NOW()
                             WHERE id_rel_equipo = $1`,
                            [pEq.id_rel_equipo, corteFinTs]
                        );
                    } else {
                        await client.query(`UPDATE tpry_rel_equipo SET estado_real = 'REEMPLAZADO', fecha_actualizacion = NOW() WHERE id_rel_equipo = $1`, [pEq.id_rel_equipo]);
                    }
                } else {
                    await client.query(`DELETE FROM tpry_rel_equipo WHERE id_rel_equipo = $1`, [pEq.id_rel_equipo]);
                }
            }
        }

        // Si hubo relevo de máquina y el nuevo equipo principal traía por defecto la fecha inicial vieja de la OT, ajustar su inicio al día siguiente del corte (aislado por uid_linea_comercial)
        if (corteRelevoPorUidLinea.size > 0) {
            for (const eqP of equiposPrincipalesResueltos) {
                const eraExistente = prevEquiposRes.rows.some(r => r.id_equipo === eqP.id_equipo);
                const keyEqUid = (eqP.uid_linea_comercial && String(eqP.uid_linea_comercial).trim()) || '__LEGACY__';
                const corteEspecificoYMD = corteRelevoPorUidLinea.get(keyEqUid)
                    || (!eqP.uid_linea_comercial ? maxFechaCorteRelevoYMD : null);
                if (!eraExistente && corteEspecificoYMD) {
                    const diaSiguienteRelevo = shiftDateIso(corteEspecificoYMD, 1);
                    const iniEqYMD = formatFechaYMD(eqP.fecha_plan_ini || fIniDefecto);
                    const finEqYMD = formatFechaYMD(eqP.fecha_plan_fin || fFinDefecto);
                    if (diaSiguienteRelevo && iniEqYMD && iniEqYMD <= corteEspecificoYMD && (!finEqYMD || diaSiguienteRelevo <= finEqYMD)) {
                        eqP.fecha_plan_ini = `${diaSiguienteRelevo} 00:00:00`;
                        for (const perVal of incomingPersonasMap.values()) {
                            const iniPerYMD = formatFechaYMD(perVal.fecha_plan_ini);
                            const finPerYMD = formatFechaYMD(perVal.fecha_plan_fin);
                            if (Number(perVal.id_equipo) === Number(eqP.id_equipo) && iniPerYMD && iniPerYMD <= corteEspecificoYMD && (!finPerYMD || diaSiguienteRelevo <= finPerYMD)) {
                                perVal.fecha_plan_ini = `${diaSiguienteRelevo} 08:00:00`;
                            }
                        }
                    }
                }
            }
        }

        for (const pPer of prevPersonasRes.rows) {
            const matchedIncoming = Array.from(incomingPersonasMap.values()).some(inP => inP.id_user === pPer.id_user && (inP.id_equipo || null) === (pPer.id_equipo || null));
            const matchedAuxChofer = auxConEquipo.some(a => Number(a.chofer_id) === Number(pPer.id_user) && Number(a.id_equipo) === Number(pPer.id_equipo));
            if (!matchedIncoming && !matchedAuxChofer) {
                const hasTrip = await client.query(`SELECT 1 FROM tequ_log_desplazamiento WHERE id_proyecto = $1 AND id_user_chofer = $2 LIMIT 1`, [idPry, pPer.id_user]);
                const maxRepPerRes = await client.query(
                    `SELECT MAX(to_char(fecha_reporte, 'YYYY-MM-DD')) AS max_fecha
                     FROM tedp_reporte_avance
                     WHERE id_proyecto = $1 AND id_user_operador = $2 AND COALESCE(estado_reporte, '') != 'ANULADO'`,
                    [idPry, pPer.id_user]
                );
                const maxRepPerYMD = (maxRepPerRes.rows[0] && maxRepPerRes.rows[0].max_fecha) || maxFechaCorteRelevoYMD || null;
                if (hasTrip.rows.length > 0 || maxRepPerYMD) {
                    if (maxRepPerYMD) {
                        const cortePerTs = `${maxRepPerYMD} 23:59:59`;
                        await client.query(
                            `UPDATE tpry_rel_persona
                             SET estado_real = 'REEMPLAZADO',
                                 fecha_plan_fin = $2::timestamp AT TIME ZONE 'America/Santiago',
                                 fecha_actualizacion = NOW()
                             WHERE id_rel_persona = $1`,
                            [pPer.id_rel_persona, cortePerTs]
                        );
                    } else {
                        await client.query(`UPDATE tpry_rel_persona SET estado_real = 'REEMPLAZADO', fecha_actualizacion = NOW() WHERE id_rel_persona = $1`, [pPer.id_rel_persona]);
                    }
                } else {
                    await client.query(`DELETE FROM tpry_rel_persona WHERE id_rel_persona = $1`, [pPer.id_rel_persona]);
                }
            }
        }

        // 3. Insertar o actualizar equipos principales (soporte multi-período por id_rel_equipo o coincidencia de franja)
        const usedRelEquipoIds = new Set();
        for (const eqP of equiposPrincipalesResueltos) {
            const eqId = eqP.id_equipo;
            if (!eqId) continue;
            const rol = String(eqP.descripcion || eqP.subcategoria || eqP.tipo || 'Grúa Principal').trim().slice(0, 255);
            const fIni = normalizarFechaPlan(eqP.fecha_plan_ini, fIniDefecto, '08:00:00');
            const fFin = normalizarFechaPlan(eqP.fecha_plan_fin, fFinDefecto, '18:00:00');

            let relId = eqP.id_rel_equipo ? parseInt(eqP.id_rel_equipo, 10) : null;
            if (!relId || !prevEquiposRes.rows.some(r => r.id_rel_equipo === relId)) {
                const match = prevEquiposRes.rows.find(r => r.id_equipo === eqId && !usedRelEquipoIds.has(r.id_rel_equipo));
                if (match) relId = match.id_rel_equipo;
            }

            const esRolTransporteAux = /(CAMA\s*BAJA|TRACTO|CAMIONETA|FLETE|TRASLADO|ESCOLTA)/i.test(String(rol || ''));
            const seccionFinal = esRolTransporteAux ? 'TRASLADO_AUXILIAR' : 'PRINCIPAL';
            const generaRepFinal = !esRolTransporteAux;
            const uidLinea = eqP.uid_linea_comercial ? String(eqP.uid_linea_comercial).trim().slice(0, 80) : null;
            const rolNodo = eqP.rol_nodo ? String(eqP.rol_nodo).trim().slice(0, 30) : (esRolTransporteAux ? 'APOYO_OPERATIVO' : 'RAIZ');

            if (relId && prevEquiposRes.rows.some(r => r.id_rel_equipo === relId)) {
                usedRelEquipoIds.add(relId);
                await client.query(`
                    UPDATE tpry_rel_equipo 
                    SET rol_equipo = $1, seccion_asignacion = $5, genera_report_diario = $6,
                        fecha_plan_ini = $2, fecha_plan_fin = $3,
                        uid_linea_comercial = COALESCE($7, uid_linea_comercial), rol_nodo = $8,
                        id_equipo = $9,
                        estado_real = 'PROGRAMADO', fecha_actualizacion = NOW()
                    WHERE id_rel_equipo = $4;
                `, [rol, fIni, fFin, relId, seccionFinal, generaRepFinal, uidLinea, rolNodo, eqId]);
            } else {
                const ins = await client.query(`
                    INSERT INTO tpry_rel_equipo (id_proyecto, id_equipo, rol_equipo, seccion_asignacion, genera_report_diario, fecha_plan_ini, fecha_plan_fin, estado_real, id_user_creacion, uid_linea_comercial, rol_nodo)
                    VALUES ($1, $2, $3, $7, $8, $4, $5, 'PROGRAMADO', $6, $9, $10)
                    RETURNING id_rel_equipo;
                `, [idPry, eqId, rol, fIni, fFin, userId, seccionFinal, generaRepFinal, uidLinea, rolNodo]);
                if (ins.rows[0]) usedRelEquipoIds.add(ins.rows[0].id_rel_equipo);
            }
        }

        // 4. Insertar o actualizar equipos auxiliares (soporte multi-tramo con id_rel_equipo único por tramo y registro diferido de chofer)
        const auxCountByEqId = new Map();
        for (const aux of auxConEquipo) {
            const eqIdNum = Number(aux.id_equipo);
            if (eqIdNum > 0) auxCountByEqId.set(eqIdNum, (auxCountByEqId.get(eqIdNum) || 0) + 1);
        }
        const choferTurnoCounter = new Map();

        for (const aux of auxConEquipo) {
            const eqId = Number(aux.id_equipo);
            if (!eqId) continue;
            const rol = (cleanNoBase64(aux.descripcion || aux.rol_equipo || aux.subcategoria || aux.tipo) || 'Vehículo Traslado Auxiliar').trim().slice(0, 255);
            const fIni = normalizarFechaPlan(aux.fecha_plan_ini, fIniDefecto, '08:00:00');
            const fFin = normalizarFechaPlan(aux.fecha_plan_fin, fFinDefecto, '18:00:00');
            const fIniYmd = formatFechaYMD(fIni);

            let prevRel = null;
            if (Number(aux.id_rel_equipo) > 0) {
                prevRel = prevEquiposRes.rows.find(r =>
                    Number(r.id_rel_equipo) === Number(aux.id_rel_equipo) &&
                    !usedRelEquipoIds.has(r.id_rel_equipo)
                ) || null;
            } else {
                const tramosEsteEq = auxCountByEqId.get(eqId) || 0;
                prevRel = prevEquiposRes.rows.find(r =>
                    !usedRelEquipoIds.has(r.id_rel_equipo) &&
                    r.seccion_asignacion === 'TRASLADO_AUXILIAR' &&
                    Number(r.id_equipo) === eqId &&
                    fIniYmd && formatFechaYMD(r.fecha_plan_ini) === fIniYmd
                ) || null;
                if (!prevRel && tramosEsteEq === 1) {
                    prevRel = prevEquiposRes.rows.find(r =>
                        !usedRelEquipoIds.has(r.id_rel_equipo) &&
                        r.seccion_asignacion === 'TRASLADO_AUXILIAR' &&
                        Number(r.id_equipo) === eqId
                    ) || null;
                }
            }

            const horasPlanAux = (aux.horas_plan !== '' && aux.horas_plan !== null && aux.horas_plan !== undefined && !Number.isNaN(Number(aux.horas_plan)))
                ? Number(aux.horas_plan)
                : null;

            const prevJfObj = (prevRel?.json_field && typeof prevRel.json_field === 'object' && !Array.isArray(prevRel.json_field))
                ? prevRel.json_field
                : {};
            const uidLineaAuxRaw = cleanNoBase64(aux.uid_linea_comercial || aux._uid) || null;
            const uidLineaAuxCol = uidLineaAuxRaw ? String(uidLineaAuxRaw).trim().slice(0, 80) : null;
            const rolNodoAux = aux.rol_nodo ? String(aux.rol_nodo).trim().slice(0, 30) : 'APOYO_OPERATIVO';

            const jsonFieldAux = {
                ...prevJfObj,
                modalidad_traslado: cleanNoBase64(aux.modalidad_traslado) || 'IDA_VUELTA',
                tipo: cleanNoBase64(aux.tipo) || 'TRASLADOS',
                subcategoria: cleanNoBase64(aux.subcategoria) || null,
                uid_linea_comercial: uidLineaAuxRaw,
                unidad: cleanNoBase64(aux.unidad) || null,
                cantidad: aux.cantidad ?? 1,
                valor_unitario: aux.valorUnitario ?? aux.valor_unitario ?? null,
                is_linea_base: Boolean(aux.is_linea_base),
                chofer_id: Number(aux.chofer_id) > 0 ? Number(aux.chofer_id) : null
            };

            let relEquipoId = null;
            if (prevRel) {
                const estadoRealAux = (prevRel.estado_real && !['CANCELADO', 'REEMPLAZADO'].includes(String(prevRel.estado_real).toUpperCase()))
                    ? prevRel.estado_real
                    : 'PROGRAMADO';
                const upd = await client.query(`
                    UPDATE tpry_rel_equipo
                    SET id_equipo = $1,
                        rol_equipo = $2,
                        seccion_asignacion = 'TRASLADO_AUXILIAR',
                        genera_report_diario = false,
                        rol_nodo = $9,
                        uid_linea_comercial = COALESCE($10, uid_linea_comercial),
                        fecha_plan_ini = $3,
                        fecha_plan_fin = $4,
                        horas_plan = $5,
                        json_field = $6::jsonb,
                        activo = true,
                        estado_real = $7,
                        fecha_actualizacion = NOW()
                    WHERE id_rel_equipo = $8
                    RETURNING id_rel_equipo;
                `, [eqId, rol, fIni, fFin, horasPlanAux, JSON.stringify(jsonFieldAux), estadoRealAux, prevRel.id_rel_equipo, rolNodoAux, uidLineaAuxCol]);
                relEquipoId = upd.rows[0]?.id_rel_equipo || prevRel.id_rel_equipo;
            } else {
                const ins = await client.query(`
                    INSERT INTO tpry_rel_equipo (
                        id_proyecto, id_equipo, rol_equipo, seccion_asignacion, genera_report_diario,
                        fecha_plan_ini, fecha_plan_fin, horas_plan, json_field, activo, estado_real, id_user_creacion,
                        uid_linea_comercial, rol_nodo
                    )
                    VALUES ($1, $2, $3, 'TRASLADO_AUXILIAR', false, $4, $5, $6, $7::jsonb, true, 'PROGRAMADO', $8, $9, $10)
                    RETURNING id_rel_equipo;
                `, [idPry, eqId, rol, fIni, fFin, horasPlanAux, JSON.stringify(jsonFieldAux), userId, uidLineaAuxCol, rolNodoAux]);
                relEquipoId = ins.rows[0]?.id_rel_equipo || null;
            }
            if (relEquipoId) usedRelEquipoIds.add(relEquipoId);

            const chId = parseInt(aux.chofer_id, 10);
            if (chId > 0 && relEquipoId) {
                const chKey = `${chId}_${eqId}`;
                const turnoChofer = (choferTurnoCounter.get(chKey) || 0) + 1;
                choferTurnoCounter.set(chKey, turnoChofer);
                incomingPersonasMap.set(`${chId}_${eqId}_${turnoChofer}_CHOFER`, {
                    id_user: chId,
                    id_equipo: eqId,
                    rol_asignado: 'Chofer Transporte',
                    orden_turno: turnoChofer,
                    fecha_plan_ini: fIni,
                    fecha_plan_fin: fFin,
                    horas_plan: horasPlanAux,
                    json_field: {
                        id_rel_equipo: relEquipoId,
                        modalidad_traslado: jsonFieldAux.modalidad_traslado
                    }
                });
            }
        }

        // Limpieza de equipos auxiliares dados de baja (incluso si otra fila del mismo id_equipo sigue activa en otro tramo)
        for (const prevEq of prevEquiposRes.rows) {
            if (
                prevEq.seccion_asignacion === 'TRASLADO_AUXILIAR' &&
                prevEq.activo !== false &&
                !usedRelEquipoIds.has(prevEq.id_rel_equipo)
            ) {
                await client.query(`
                    UPDATE tpry_rel_equipo
                    SET activo = false,
                        estado_real = 'CANCELADO',
                        fecha_actualizacion = NOW()
                    WHERE id_rel_equipo = $1
                `, [prevEq.id_rel_equipo]);
            }
        }

        // 5. Insertar o actualizar personas asignadas
        const usedRelPersonaIds = new Set();
        for (const per of incomingPersonasMap.values()) {
            const rolUpper = String(per.rol_asignado || '').toUpperCase();
            const esChoferPer = rolUpper.includes('CHOFER') || rolUpper.includes('CONDUCTOR');
            let match = null;

            if (esChoferPer && per.json_field?.id_rel_equipo) {
                match = prevPersonasRes.rows.find(r =>
                    !usedRelPersonaIds.has(r.id_rel_persona) &&
                    Number(r.id_user) === Number(per.id_user) &&
                    r.json_field &&
                    Number(r.json_field.id_rel_equipo) === Number(per.json_field.id_rel_equipo) &&
                    (String(r.rol_asignado || '').toUpperCase().includes('CHOFER') || String(r.rol_asignado || '').toUpperCase().includes('CONDUCTOR'))
                ) || null;
            }

            if (!match) {
                match = prevPersonasRes.rows.find(r =>
                    Number(r.id_user) === Number(per.id_user) &&
                    (r.id_equipo ? Number(r.id_equipo) : null) === (per.id_equipo ? Number(per.id_equipo) : null) &&
                    String(r.rol_asignado || '').toUpperCase() === rolUpper &&
                    Number(r.orden_turno || 1) === Number(per.orden_turno || 1) &&
                    !usedRelPersonaIds.has(r.id_rel_persona)
                ) || null;
            }

            if (!match && esChoferPer) {
                match = prevPersonasRes.rows.find(r =>
                    Number(r.id_user) === Number(per.id_user) &&
                    (r.id_equipo ? Number(r.id_equipo) : null) === (per.id_equipo ? Number(per.id_equipo) : null) &&
                    (String(r.rol_asignado || '').toUpperCase().includes('CHOFER') || String(r.rol_asignado || '').toUpperCase().includes('CONDUCTOR')) &&
                    Number(r.orden_turno || 1) === Number(per.orden_turno || 1) &&
                    !usedRelPersonaIds.has(r.id_rel_persona)
                ) || null;
            }

            const relPerId = match ? match.id_rel_persona : null;
            const horasPlanPer = (per.horas_plan !== undefined && per.horas_plan !== null && !Number.isNaN(Number(per.horas_plan)))
                ? Number(per.horas_plan)
                : null;
            const prevPerJf = (match?.json_field && typeof match.json_field === 'object' && !Array.isArray(match.json_field))
                ? match.json_field
                : {};
            const perJfMerged = (per.json_field && typeof per.json_field === 'object' && !Array.isArray(per.json_field))
                ? { ...prevPerJf, ...per.json_field }
                : prevPerJf;

            if (relPerId) {
                usedRelPersonaIds.add(relPerId);
                await client.query(`
                    UPDATE tpry_rel_persona 
                    SET rol_asignado = $1, orden_turno = $2, fecha_plan_ini = $3, fecha_plan_fin = $4,
                        horas_plan = $5, json_field = $6::jsonb, activo = true,
                        estado_real = 'PROGRAMADO', fecha_actualizacion = NOW()
                    WHERE id_rel_persona = $7;
                `, [per.rol_asignado ? String(per.rol_asignado).trim().slice(0, 255) : 'Operador', per.orden_turno || 1, per.fecha_plan_ini, per.fecha_plan_fin, horasPlanPer, JSON.stringify(perJfMerged), relPerId]);
            } else {
                const ins = await client.query(`
                    INSERT INTO tpry_rel_persona (id_proyecto, id_user, id_equipo, rol_asignado, orden_turno, fecha_plan_ini, fecha_plan_fin, horas_plan, json_field, activo, estado_real, id_user_creacion)
                    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, true, 'PROGRAMADO', $10)
                    RETURNING id_rel_persona;
                `, [idPry, per.id_user, per.id_equipo, per.rol_asignado ? String(per.rol_asignado).trim().slice(0, 255) : 'Operador', per.orden_turno, per.fecha_plan_ini, per.fecha_plan_fin, horasPlanPer, JSON.stringify(perJfMerged), userId]);
                if (ins.rows[0]) usedRelPersonaIds.add(ins.rows[0].id_rel_persona);
            }
        }

        // SPEC-144 INV-ASIG-02 + SPEC-022 §15: Purga estricta de asignaciones huérfanas y recorte temporal al archivar REEMPLAZADO
        for (const pPer of prevPersonasRes.rows) {
            if (!usedRelPersonaIds.has(pPer.id_rel_persona)) {
                const hasTrip = await client.query(`SELECT 1 FROM tequ_log_desplazamiento WHERE id_proyecto = $1 AND id_user_chofer = $2 LIMIT 1`, [idPry, pPer.id_user]);
                const hasRep = await client.query(`SELECT 1 FROM tedp_reporte_avance WHERE id_proyecto = $1 AND id_user_operador = $2 AND COALESCE(estado_reporte, '') != 'ANULADO' LIMIT 1`, [idPry, pPer.id_user]);
                if (hasTrip.rows.length > 0 || hasRep.rows.length > 0) {
                    const prevIniYmd = formatFechaYMD(pPer.fecha_plan_ini);
                    const pRolGrupo = normalizarRolGrupoRelevo(pPer.rol_asignado);
                    const sucesores = Array.from(incomingPersonasMap.values())
                        .filter(inP =>
                            Number(inP.id_equipo || 0) === Number(pPer.id_equipo || 0) &&
                            normalizarRolGrupoRelevo(inP.rol_asignado) === pRolGrupo
                        )
                        .map(inP => formatFechaYMD(inP.fecha_plan_ini))
                        .filter(d => d && (!prevIniYmd || d > prevIniYmd))
                        .sort();
                    const corteReempYmd = sucesores.length > 0 ? shiftDateYMD(sucesores[0], -1) : null;
                    if (corteReempYmd && (!prevIniYmd || corteReempYmd >= prevIniYmd)) {
                        await client.query(
                            `UPDATE tpry_rel_persona
                             SET estado_real = 'REEMPLAZADO',
                                 fecha_plan_fin = ($2::timestamp AT TIME ZONE 'America/Santiago'),
                                 fecha_actualizacion = NOW()
                             WHERE id_rel_persona = $1`,
                            [pPer.id_rel_persona, `${corteReempYmd} 23:59:59`]
                        );
                    } else {
                        await client.query(`UPDATE tpry_rel_persona SET estado_real = 'REEMPLAZADO', fecha_actualizacion = NOW() WHERE id_rel_persona = $1`, [pPer.id_rel_persona]);
                    }
                } else {
                    await client.query(`DELETE FROM tpry_rel_persona WHERE id_rel_persona = $1`, [pPer.id_rel_persona]);
                }
            }
        }

        // SPEC-022 §15 (SUP-20261230-02): Cierre automático de vigencias anteriores (F - 1 día) y validación anti-solapamiento
        const gruposPersonaTocados = new Set();
        for (const per of incomingPersonasMap.values()) {
            if (!per.id_equipo) continue;
            const rg = normalizarRolGrupoRelevo(per.rol_asignado);
            if (rg === 'CHOFER' && per.json_field?.id_rel_equipo) continue;
            gruposPersonaTocados.add(`${Number(per.id_equipo)}::${rg}`);
        }
        if (gruposPersonaTocados.size > 0) {
            await normalizarYValidarVigenciasRelevoPersona(client, idPry, gruposPersonaTocados);
        }

        // 6. Avanzar estado del proyecto si confirmar_ot = true
        await registrarHitoProceso(client, {
            id_proyecto: idPry,
            codigo_hito: 'PRIMER_RECURSO_ASIGNADO',
            id_user: userId || null,
            metadatos: { origen_guardado: 'guardarAsignacionOperacional' },
            soloSiNoExiste: true
        });
        if (confirmar_ot) {
            await client.query(`
                UPDATE tpry_proyecto 
                SET id_proyecto_estado = GREATEST(id_proyecto_estado, 5),
                    fecha_modificacion = NOW()
                WHERE id_proyecto = $1;
            `, [idPry]);
            await registrarHitoProceso(client, {
                id_proyecto: idPry,
                codigo_hito: 'ASIGNACION_CONFIRMADA_E5',
                estado_anterior: 4,
                estado_nuevo: 5,
                id_user: userId || null,
                soloSiNoExiste: true
            });
        }

        // 7. Purga definitiva de claves operativas zombis de json_field.ejecucion_v1 (SSOT Relacional) y persistencia de borradores ligeros sin equipo
        if (auxBorradorSinEquipo.length > 0) {
            await client.query(`
                UPDATE tpry_proyecto
                SET json_field = jsonb_set(
                    COALESCE(json_field, '{}'::jsonb),
                    '{ejecucion_v1}',
                    (COALESCE(json_field->'ejecucion_v1', '{}'::jsonb) 
                     - 'operador_id' - 'rigger_id' - 'chofer_id' - 'equipo_id' 
                     - 'tripulacion_asignada' - 'equipos_extra' - 'especialistas_terreno')
                    || jsonb_build_object('asignacion_confirmada', true, 'equipos_extra_borrador', $2::jsonb)
                )
                WHERE id_proyecto = $1;
            `, [idPry, JSON.stringify(auxBorradorSinEquipo)]);
        } else {
            await client.query(`
                UPDATE tpry_proyecto
                SET json_field = jsonb_set(
                    COALESCE(json_field, '{}'::jsonb),
                    '{ejecucion_v1}',
                    (COALESCE(json_field->'ejecucion_v1', '{}'::jsonb) 
                     - 'operador_id' - 'rigger_id' - 'chofer_id' - 'equipo_id' 
                     - 'tripulacion_asignada' - 'equipos_extra' - 'especialistas_terreno' - 'equipos_extra_borrador')
                    || '{"asignacion_confirmada": true}'::jsonb
                )
                WHERE id_proyecto = $1;
            `, [idPry]);
        }

        // 8. Sincronizar cabecera tpry_proyecto.fecha_plan_ini/fin desde asignaciones activas (SSOT Relacional)
        const rangoEqRes = await client.query(`
            SELECT MIN(fecha_plan_ini) AS min_ini,
                   MAX(COALESCE(fecha_plan_fin, fecha_plan_ini)) AS max_fin
            FROM tpry_rel_equipo
            WHERE id_proyecto = $1
              AND COALESCE(estado_real, 'PROGRAMADO') NOT IN ('CANCELADO', 'REEMPLAZADO')
              AND fecha_plan_ini IS NOT NULL
        `, [idPry]);
        let propIni = rangoEqRes.rows[0]?.min_ini || null;
        let propFin = rangoEqRes.rows[0]?.max_fin || null;

        if (!propIni) {
            const rangoPerRes = await client.query(`
                SELECT MIN(fecha_plan_ini) AS min_ini,
                       MAX(COALESCE(fecha_plan_fin, fecha_plan_ini)) AS max_fin
                FROM tpry_rel_persona
                WHERE id_proyecto = $1
                  AND COALESCE(estado_real, 'PROGRAMADO') NOT IN ('CANCELADO', 'REEMPLAZADO')
                  AND fecha_plan_ini IS NOT NULL
            `, [idPry]);
            propIni = rangoPerRes.rows[0]?.min_ini || fIniDefecto;
            propFin = rangoPerRes.rows[0]?.max_fin || fFinDefecto;
        }

        if (propIni) {
            const toYmd = (v) => {
                if (!v) return null;
                if (v instanceof Date) return v.toISOString().slice(0, 10);
                const m = String(v).trim().match(/^(\d{4}-\d{2}-\d{2})/);
                return m ? m[1] : null;
            };
            const iniYmd = toYmd(propIni);
            const finYmd = toYmd(propFin) || iniYmd;
            if (iniYmd) {
                await client.query(`
                    UPDATE tpry_proyecto
                    SET fecha_plan_ini = $2::date,
                        fecha_plan_fin = $3::date,
                        fecha_modificacion = NOW()
                    WHERE id_proyecto = $1;
                `, [idPry, iniYmd, finYmd]);
            }
        }

        await client.query('COMMIT');

        // Retornar resumen completo actualizado
        const resumen = await _obtenerResumenAsignacionesInterno(idPry, client);
        res.status(200).json({ success: true, message: 'Asignación operativa guardada exitosamente en base de datos relacional.', data: resumen });
    } catch (error) {
        await client.query('ROLLBACK');
        if (error.statusCode === 409) {
            return res.status(409).json({ error: error.message, codigo: error.codigo || 'SOLAPAMIENTO_VIGENCIA_PERSONA' });
        }
        console.error('Error al guardar asignación operativa transaccional:', error);
        res.status(500).json({ error: `Error interno al guardar asignación operativa: ${error.message}` });
    } finally {
        client.release();
    }
};

// Helper interno para estructurar resumen relacional con resolución determinista universal y self-healing
async function _obtenerResumenAsignacionesInterno(idPry, dbClient) {
    const client = dbClient || pool;

    const [eqRes, perRes, eqRelevoRes, perRelevoRes, tripsRes, repRes, proyRes] = await Promise.all([
        client.query(`
            SELECT re.*, e.patente, e.modelo, e.tipo_equipo, e.marca,
                   COALESCE(NULLIF(TRIM(COALESCE(e.marca, '') || ' ' || COALESCE(e.modelo, '')), ''), e.modelo, e.tipo_equipo, 'Equipo') AS equipo_nombre
            FROM tpry_rel_equipo re
            JOIN tequ_equipo e ON re.id_equipo = e.id_equipo
            WHERE re.id_proyecto = $1
              AND COALESCE(re.estado_real, 'PROGRAMADO') NOT IN ('CANCELADO', 'REEMPLAZADO')
              AND COALESCE(re.activo, true) = true
            ORDER BY re.seccion_asignacion ASC, re.id_rel_equipo ASC
        `, [idPry]),
        client.query(`
            SELECT rp.*, u.name_frst, u.apellido_pat, u.email, u.name_frst || ' ' || u.apellido_pat as nombre_completo
            FROM tpry_rel_persona rp
            JOIN tsec_users u ON rp.id_user = u.id_user
            WHERE rp.id_proyecto = $1
              AND COALESCE(rp.estado_real, 'PROGRAMADO') NOT IN ('CANCELADO', 'REEMPLAZADO')
              AND COALESCE(rp.activo, true) = true
            ORDER BY rp.orden_turno ASC, rp.id_rel_persona ASC
        `, [idPry]),
        client.query(`
            SELECT re.*, e.patente, e.modelo, e.tipo_equipo, e.marca,
                   to_char(re.fecha_plan_ini AT TIME ZONE 'America/Santiago', 'HH24:MI') AS hora_ini_cl,
                   to_char(re.fecha_plan_fin AT TIME ZONE 'America/Santiago', 'HH24:MI') AS hora_fin_cl,
                   COALESCE(NULLIF(TRIM(COALESCE(e.marca, '') || ' ' || COALESCE(e.modelo, '')), ''), e.modelo, e.tipo_equipo, 'Equipo') AS equipo_nombre
            FROM tpry_rel_equipo re
            JOIN tequ_equipo e ON re.id_equipo = e.id_equipo
            WHERE re.id_proyecto = $1
              AND COALESCE(re.estado_real, 'PROGRAMADO') != 'CANCELADO'
              AND COALESCE(re.activo, true) = true
              AND (
                COALESCE((re.json_field->>'es_relevo_maquina')::boolean, false) = true
                OR COALESCE(re.estado_real, 'PROGRAMADO') != 'REEMPLAZADO'
              )
            ORDER BY re.fecha_plan_ini ASC, re.id_rel_equipo ASC
        `, [idPry]),
        client.query(`
            SELECT rp.*, u.name_frst, u.apellido_pat, u.email, u.name_frst || ' ' || u.apellido_pat as nombre_completo
            FROM tpry_rel_persona rp
            JOIN tsec_users u ON rp.id_user = u.id_user
            WHERE rp.id_proyecto = $1
              AND COALESCE(rp.estado_real, 'PROGRAMADO') != 'CANCELADO'
              AND COALESCE(rp.activo, true) = true
            ORDER BY rp.fecha_plan_ini ASC, rp.orden_turno ASC, rp.id_rel_persona ASC
        `, [idPry]),
        client.query(`SELECT DISTINCT id_equipo, id_user_chofer, estado_trayecto FROM tequ_log_desplazamiento WHERE id_proyecto = $1`, [idPry]),
        client.query(`SELECT DISTINCT id_equipo, id_user_operador, id_user_rigger FROM tedp_reporte_avance WHERE id_proyecto = $1`, [idPry]),
        client.query(`SELECT json_field FROM tpry_proyecto WHERE id_proyecto = $1`, [idPry])
    ]);

    const equipos = eqRes.rows || [];
    const personas = perRes.rows || [];
    const trips = tripsRes.rows || [];
    const reports = repRes.rows || [];
    const proyRow = proyRes.rows[0] || {};
    const jsonField = typeof proyRow.json_field === 'string' ? JSON.parse(proyRow.json_field || '{}') : (proyRow.json_field || {});
    const ejecucionV1 = jsonField.ejecucion_v1 || {};
    const tripulacionJson = Array.isArray(ejecucionV1.tripulacion_asignada) ? ejecucionV1.tripulacion_asignada : [];

    const eqPrincipalesRows = equipos.filter(e => e.seccion_asignacion === 'PRINCIPAL');
    const eqAuxiliaresRows = equipos.filter(e => e.seccion_asignacion === 'TRASLADO_AUXILIAR');

    // Resolución de SOLO LECTURA para personas con id_equipo IS NULL (no persiste, no infiere).
    // Únicamente evidencia ejecutada e inequívoca: Report Diario (por rol) o viaje GPS como chofer, apuntando a UN solo equipo.
    // El vínculo definitivo se registra en tpry_rel_persona por el flujo de asignación o por migración auditada.
    for (const p of personas) {
        if (p.id_equipo) continue;
        const uid = Number(p.id_user);
        const rolU = String(p.rol_asignado || '').toUpperCase();
        const esRigger = rolU.includes('RIGGER') || rolU.includes('SENALERO') || rolU.includes('SEÑALERO');
        const eqsReport = [...new Set(reports
            .filter(r => r.id_equipo && (esRigger ? Number(r.id_user_rigger) === uid : Number(r.id_user_operador) === uid))
            .map(r => Number(r.id_equipo)))];
        const eqsViaje = [...new Set(trips.filter(t => t.id_equipo && Number(t.id_user_chofer) === uid).map(t => Number(t.id_equipo)))];
        let eqIdResuelto = null;
        if (eqsReport.length === 1) eqIdResuelto = eqsReport[0];
        else if (eqsReport.length === 0 && eqsViaje.length === 1) eqIdResuelto = eqsViaje[0];
        if (eqIdResuelto && equipos.some(e => Number(e.id_equipo) === eqIdResuelto)) {
            p.id_equipo = eqIdResuelto;
            p.id_equipo_fuente = eqsReport.length === 1 ? 'REPORT' : 'VIAJE_GPS';
        }
    }

    const tripEqSet = new Set(trips.map(t => Number(t.id_equipo)));
    const repEqSet = new Set(reports.map(r => Number(r.id_equipo)));
    const tripUserSet = new Set(trips.map(t => Number(t.id_user_chofer)));
    const repUserSet = new Set(reports.map(r => Number(r.id_user_operador)));

    const assignedUserIds = new Set();

    const equipos_principales = eqPrincipalesRows.map(eq => {
        const idEqNum = Number(eq.id_equipo);
        const personasDeEsteEq = personas.filter(p => Number(p.id_equipo) === idEqNum);
        
        // Titular: buscar orden 1 de operador/conductor/chofer, o primer operador/conductor/chofer
        let titular = personasDeEsteEq.find(p => p.orden_turno === 1 && (
            String(p.rol_asignado).toUpperCase().includes('OPERADOR') || 
            String(p.rol_asignado).toUpperCase().includes('CHOFER') || 
            String(p.rol_asignado).toUpperCase().includes('CONDUCTOR')
        ));
        if (!titular) {
            titular = personasDeEsteEq.find(p => (
                String(p.rol_asignado).toUpperCase().includes('OPERADOR') || 
                String(p.rol_asignado).toUpperCase().includes('CHOFER') || 
                String(p.rol_asignado).toUpperCase().includes('CONDUCTOR')
            ));
        }

        if (titular && titular.id_user) {
            assignedUserIds.add(Number(titular.id_user));
        }

        const relevos = personasDeEsteEq.filter(p => p !== titular && (
            String(p.rol_asignado).toUpperCase().includes('OPERADOR') || 
            String(p.rol_asignado).toUpperCase().includes('CHOFER')
        )).map(rel => {
            if (rel.id_user) assignedUserIds.add(Number(rel.id_user));
            return {
                id_user: rel.id_user,
                operador_id: rel.id_user,
                nombre_completo: rel.nombre_completo,
                fecha_ini: formatFechaYMD(rel.fecha_plan_ini),
                fecha_fin: formatFechaYMD(rel.fecha_plan_fin),
                orden_turno: rel.orden_turno || 2,
                es_titular: false,
                tiene_viaje: tripUserSet.has(Number(rel.id_user)),
                tiene_report: repUserSet.has(Number(rel.id_user))
            };
        });

        // SPEC-144: Si existen relevos, turnos_operadores incluye en posición 0 al titular
        // para mantener consistencia con el contrato de GestorOportunidades (Op 1 + Op 2..N)
        let turnosList = [];
        if (relevos.length > 0 && titular) {
            turnosList = [
                {
                    id_user: titular.id_user,
                    operador_id: titular.id_user,
                    nombre_completo: titular.nombre_completo,
                    fecha_ini: formatFechaYMD(titular.fecha_plan_ini || eq.fecha_plan_ini),
                    fecha_fin: formatFechaYMD(titular.fecha_plan_fin || eq.fecha_plan_fin),
                    orden_turno: 1,
                    es_titular: true,
                    tiene_viaje: tripUserSet.has(Number(titular.id_user)),
                    tiene_report: repUserSet.has(Number(titular.id_user))
                },
                ...relevos
            ];
        }

        const rigger = personasDeEsteEq.find(p => String(p.rol_asignado).toUpperCase().includes('RIGGER'));
        if (rigger && rigger.id_user) {
            assignedUserIds.add(Number(rigger.id_user));
        }

        return {
            id_rel_equipo: eq.id_rel_equipo,
            id_equipo: eq.id_equipo,
            equipo_asignado_id: eq.id_equipo,
            uid_linea_comercial: eq.uid_linea_comercial || null,
            rol_nodo: eq.rol_nodo || 'RAIZ',
            patente: eq.patente,
            modelo: eq.modelo,
            tipo_equipo: eq.tipo_equipo,
            rol_equipo: eq.rol_equipo,
            fecha_plan_ini: formatFechaYMD(eq.fecha_plan_ini),
            fecha_plan_fin: formatFechaYMD(eq.fecha_plan_fin),
            operador_asignado_id: (titular && titular.id_user) || null,
            operador_titular_nombre: (titular && titular.nombre_completo) || null,
            rigger_asignado_id: (rigger && rigger.id_user) || null,
            rigger_nombre: (rigger && rigger.nombre_completo) || null,
            turnos_operadores: turnosList,
            tiene_viaje_ejecutado: tripEqSet.has(idEqNum),
            tiene_report_ejecutado: repEqSet.has(idEqNum)
        };
    });

    const usedChoferRelPersonaIds = new Set();
    const esChoferActivo = (p) => {
        if (p.activo === false) return false;
        const rU = String(p.rol_asignado || '').toUpperCase();
        return rU.includes('CHOFER') || rU.includes('CONDUCTOR');
    };

    const equiposAuxiliaresConEq = eqAuxiliaresRows.map(e => {
        const idEqNum = Number(e.id_equipo);
        const eJf = (e.json_field && typeof e.json_field === 'object' && !Array.isArray(e.json_field)) ? e.json_field : {};
        const eIniYmd = formatFechaYMD(e.fecha_plan_ini);

        let choferMatch = personas.find(p =>
            !usedChoferRelPersonaIds.has(p.id_rel_persona) &&
            esChoferActivo(p) &&
            p.json_field &&
            Number(p.json_field.id_rel_equipo) === Number(e.id_rel_equipo)
        ) || null;

        if (!choferMatch) {
            choferMatch = personas.find(p =>
                !usedChoferRelPersonaIds.has(p.id_rel_persona) &&
                esChoferActivo(p) &&
                Number(p.id_equipo) === idEqNum &&
                eIniYmd && formatFechaYMD(p.fecha_plan_ini) === eIniYmd
            ) || null;
        }

        if (!choferMatch) {
            choferMatch = personas.find(p =>
                !usedChoferRelPersonaIds.has(p.id_rel_persona) &&
                esChoferActivo(p) &&
                Number(p.id_equipo) === idEqNum
            ) || null;
        }

        if (choferMatch) {
            usedChoferRelPersonaIds.add(choferMatch.id_rel_persona);
            if (choferMatch.id_user) assignedUserIds.add(Number(choferMatch.id_user));
        }

        return {
            id_rel_equipo: e.id_rel_equipo,
            id_equipo: e.id_equipo,
            rol_nodo: e.rol_nodo || 'APOYO_OPERATIVO',
            patente: e.patente,
            equipo_nombre: e.equipo_nombre || e.modelo || e.tipo_equipo || null,
            modelo: e.modelo,
            rol_equipo: e.rol_equipo,
            descripcion: e.rol_equipo,
            fecha_plan_ini: formatFechaYMD(e.fecha_plan_ini),
            fecha_plan_fin: formatFechaYMD(e.fecha_plan_fin),
            horas_plan: (e.horas_plan !== null && e.horas_plan !== undefined)
                ? Number(e.horas_plan)
                : (choferMatch?.horas_plan != null ? Number(choferMatch.horas_plan) : null),
            chofer_id: choferMatch ? choferMatch.id_user : (eJf.chofer_id || null),
            chofer_nombre: choferMatch ? choferMatch.nombre_completo : null,
            modalidad_traslado: eJf.modalidad_traslado || 'IDA_VUELTA',
            tipo: eJf.tipo || 'TRASLADOS',
            subcategoria: eJf.subcategoria || null,
            uid_linea_comercial: e.uid_linea_comercial || eJf.uid_linea_comercial || null,
            unidad: eJf.unidad || null,
            cantidad: eJf.cantidad ?? 1,
            valorUnitario: eJf.valor_unitario ?? null,
            is_linea_base: Boolean(eJf.is_linea_base),
            tiene_viaje_ejecutado: tripEqSet.has(idEqNum)
        };
    });

    const equiposAuxiliaresBorrador = Array.isArray(ejecucionV1.equipos_extra_borrador)
        ? ejecucionV1.equipos_extra_borrador.map(b => ({
            ...b,
            id_rel_equipo: null,
            id_equipo: null
        }))
        : [];

    const equipos_auxiliares = [...equiposAuxiliaresConEq, ...equiposAuxiliaresBorrador];

    // Especialistas de Terreno (Sección 3): Excluye rigurosamente a cualquier personal ya asignado a flota
    const especialistas = personas.filter(p => {
        const uid = Number(p.id_user);
        if (assignedUserIds.has(uid)) return false;

        const rolU = String(p.rol_asignado || '').toUpperCase();
        if ((rolU.includes('OPERADOR') || rolU.includes('CHOFER') || rolU.includes('CONDUCTOR')) && equipos.length > 0) {
            return false;
        }
        if (rolU.includes('RIGGER') && eqPrincipalesRows.length > 0) {
            return false;
        }

        return true;
    }).map(esp => ({
        id_rel_persona: esp.id_rel_persona,
        id_user: esp.id_user,
        nombre_completo: esp.nombre_completo,
        cargo: esp.rol_asignado,
        fecha_plan_ini: formatFechaYMD(esp.fecha_plan_ini),
        fecha_plan_fin: formatFechaYMD(esp.fecha_plan_fin)
    }));

    const esProyRental = esProyectoRental({ json_field: jsonField });

    const relevoEqRows = (eqRelevoRes.rows || []).filter(e => String(e.seccion_asignacion || 'PRINCIPAL').toUpperCase() === 'PRINCIPAL');
    const hayCadenaRelevo = relevoEqRows.length > 1 || relevoEqRows.some(e => Boolean(e.es_relevo_maquina || e.json_field?.es_relevo_maquina || e.estado_real === 'REEMPLAZADO'));
    const relevos_maquina = hayCadenaRelevo
        ? relevoEqRows.map(re => {
            const perRel = (perRelevoRes.rows || []).filter(p => Number(p.id_equipo) === Number(re.id_equipo));
            const opRel = perRel.find(p => String(p.rol_asignado || '').toUpperCase().includes('OPERADOR')) || perRel[0] || null;
            const jfRe = (re.json_field && typeof re.json_field === 'object') ? re.json_field : {};
            return {
                id_rel_equipo: re.id_rel_equipo,
                id_equipo: re.id_equipo,
                patente: re.patente,
                modelo: re.modelo,
                tipo_equipo: re.tipo_equipo,
                estado_real: re.estado_real || 'PROGRAMADO',
                es_relevo_maquina: Boolean(re.es_relevo_maquina || jfRe.es_relevo_maquina),
                motivo_asignacion: re.motivo_asignacion || jfRe.motivo_asignacion || 'TITULAR',
                id_rel_equipo_origen: re.id_rel_equipo_origen || jfRe.id_rel_equipo_origen || null,
                uid_linea_comercial: re.uid_linea_comercial || null,
                fecha_plan_ini: formatFechaYMD(re.fecha_plan_ini),
                fecha_plan_fin: formatFechaYMD(re.fecha_plan_fin),
                hora_ini_cl: re.hora_ini_cl || '08:00',
                hora_fin_cl: re.hora_fin_cl || '18:00',
                operador_asignado_id: opRel?.id_user || null,
                operador_titular_nombre: opRel?.nombre_completo || null
            };
        })
        : [];

    return {
        id_proyecto: idPry,
        es_rental: esProyRental,
        sin_operador: esProyRental,
        equipos_principales,
        equipos_auxiliares,
        especialistas,
        relevos_maquina,
        total_equipos: equipos.length,
        total_personas: personas.length
    };
}

// POST /api/proyectos/:id/asignaciones/relevo-equipo (SPEC-022 §14: Relevo Intradía o Multidía Máquina + Operador)
const registrarRelevoEquipo = async (req, res) => {
    const client = await pool.connect();
    try {
        const idPry = parseInt(req.params.id, 10);
        if (!idPry) return res.status(400).json({ error: 'ID de proyecto inválido.' });

        const {
            id_rel_equipo_origen,
            id_equipo_entrante,
            id_user_operador_entrante,
            id_user_rigger_entrante,
            fecha_corte,
            hora_corte,
            motivo_asignacion = 'RELEVO_MAQUINA',
            observaciones = null
        } = req.body || {};

        const relOrigenId = parseInt(id_rel_equipo_origen, 10);
        const eqEntranteId = parseInt(id_equipo_entrante, 10);
        const opEntranteId = id_user_operador_entrante ? parseInt(id_user_operador_entrante, 10) : null;
        const rigEntranteId = id_user_rigger_entrante ? parseInt(id_user_rigger_entrante, 10) : null;
        const fechaCorteStr = String(fecha_corte || '').trim();
        const horaCorteStr = String(hora_corte || '').trim().slice(0, 5);

        if (!relOrigenId || !eqEntranteId || !/^\d{4}-\d{2}-\d{2}$/.test(fechaCorteStr) || !/^\d{2}:\d{2}$/.test(horaCorteStr)) {
            return res.status(400).json({ error: 'id_rel_equipo_origen, id_equipo_entrante, fecha_corte (YYYY-MM-DD) y hora_corte (HH:MM) son obligatorios.' });
        }

        const userId = (req.user && req.user.id_user) || 1;
        const corteTs = `${fechaCorteStr} ${horaCorteStr}:00`;
        const motivoNorm = String(motivo_asignacion || 'RELEVO_MAQUINA').trim().toUpperCase().slice(0, 40);

        await client.query('BEGIN');

        const origenRes = await client.query(
            `SELECT re.*, e.patente, e.modelo, e.tipo_equipo
             FROM tpry_rel_equipo re
             JOIN tequ_equipo e ON re.id_equipo = e.id_equipo
             WHERE re.id_rel_equipo = $1 AND re.id_proyecto = $2`,
            [relOrigenId, idPry]
        );
        if (origenRes.rows.length === 0) {
            await client.query('ROLLBACK');
            return res.status(404).json({ error: 'Asignación de equipo saliente no encontrada en este proyecto.' });
        }
        const saliente = origenRes.rows[0];
        if (Number(saliente.id_equipo) === eqEntranteId) {
            await client.query('ROLLBACK');
            return res.status(400).json({ error: 'El equipo entrante debe ser distinto al equipo saliente.' });
        }

        const eqEntRes = await client.query(`SELECT id_equipo, patente, modelo, tipo_equipo FROM tequ_equipo WHERE id_equipo = $1`, [eqEntranteId]);
        if (eqEntRes.rows.length === 0) {
            await client.query('ROLLBACK');
            return res.status(404).json({ error: 'Equipo entrante no encontrado.' });
        }

        if (opEntranteId) {
            const opChk = await client.query(`SELECT activo FROM tsec_users WHERE id_user = $1`, [opEntranteId]);
            if (opChk.rows.length === 0 || opChk.rows[0].activo === false) {
                await client.query('ROLLBACK');
                return res.status(400).json({ error: 'El operador entrante no existe o está inactivo.' });
            }
        }

        const colCheck = await client.query(
            `SELECT column_name FROM information_schema.columns
             WHERE table_schema = current_schema() AND table_name = 'tpry_rel_equipo'
               AND column_name IN ('id_rel_equipo_origen', 'motivo_asignacion', 'es_relevo_maquina')`
        );
        const colsSet = new Set(colCheck.rows.map(r => r.column_name));
        const hasRelCols = colsSet.has('id_rel_equipo_origen') && colsSet.has('motivo_asignacion') && colsSet.has('es_relevo_maquina');

        const salienteJf = (saliente.json_field && typeof saliente.json_field === 'object' && !Array.isArray(saliente.json_field)) ? saliente.json_field : {};
        const salienteJfUpd = {
            ...salienteJf,
            es_relevo_maquina: true,
            motivo_asignacion: salienteJf.motivo_asignacion || 'TITULAR',
            hora_corte_relevo: corteTs
        };

        // 1. Marcar equipo saliente como REEMPLAZADO cortando exactamente en T_corte (soporte intradía)
        if (hasRelCols) {
            await client.query(
                `UPDATE tpry_rel_equipo
                 SET estado_real = 'REEMPLAZADO',
                     fecha_plan_fin = ($2::timestamp AT TIME ZONE 'America/Santiago'),
                     es_relevo_maquina = true,
                     json_field = $3::jsonb,
                     fecha_actualizacion = NOW()
                 WHERE id_rel_equipo = $1`,
                [relOrigenId, corteTs, JSON.stringify(salienteJfUpd)]
            );
        } else {
            await client.query(
                `UPDATE tpry_rel_equipo
                 SET estado_real = 'REEMPLAZADO',
                     fecha_plan_fin = ($2::timestamp AT TIME ZONE 'America/Santiago'),
                     json_field = $3::jsonb,
                     fecha_actualizacion = NOW()
                 WHERE id_rel_equipo = $1`,
                [relOrigenId, corteTs, JSON.stringify(salienteJfUpd)]
            );
        }

        // 2. Insertar equipo entrante heredando exactamente el mismo uid_linea_comercial
        const finOriginalTs = saliente.fecha_plan_fin || null;
        const entranteJf = {
            es_relevo_maquina: true,
            motivo_asignacion: motivoNorm,
            id_rel_equipo_origen: relOrigenId
        };
        let nuevoRelEqId;
        if (hasRelCols) {
            const insEq = await client.query(
                `INSERT INTO tpry_rel_equipo (
                    id_proyecto, id_equipo, rol_equipo, seccion_asignacion, genera_report_diario,
                    fecha_plan_ini, fecha_plan_fin, estado_real, id_user_creacion, uid_linea_comercial, rol_nodo,
                    id_rel_equipo_origen, motivo_asignacion, es_relevo_maquina, observaciones, json_field, activo
                 ) VALUES (
                    $1, $2, $3, 'PRINCIPAL', true,
                    ($4::timestamp AT TIME ZONE 'America/Santiago'),
                    GREATEST(COALESCE($5::timestamptz, ($4::timestamp AT TIME ZONE 'America/Santiago') + INTERVAL '3 hours'), ($4::timestamp AT TIME ZONE 'America/Santiago') + INTERVAL '1 hour'),
                    'PROGRAMADO', $6, $7, COALESCE($8, 'RAIZ'),
                    $9, $10, true, $11, $12::jsonb, true
                 ) RETURNING id_rel_equipo, fecha_plan_fin`,
                [idPry, eqEntranteId, saliente.rol_equipo || 'Grúa Principal', corteTs, finOriginalTs, userId, saliente.uid_linea_comercial || null, saliente.rol_nodo || 'RAIZ', relOrigenId, motivoNorm, observaciones, JSON.stringify(entranteJf)]
            );
            nuevoRelEqId = insEq.rows[0].id_rel_equipo;
        } else {
            const insEq = await client.query(
                `INSERT INTO tpry_rel_equipo (
                    id_proyecto, id_equipo, rol_equipo, seccion_asignacion, genera_report_diario,
                    fecha_plan_ini, fecha_plan_fin, estado_real, id_user_creacion, uid_linea_comercial, rol_nodo,
                    observaciones, json_field, activo
                 ) VALUES (
                    $1, $2, $3, 'PRINCIPAL', true,
                    ($4::timestamp AT TIME ZONE 'America/Santiago'),
                    GREATEST(COALESCE($5::timestamptz, ($4::timestamp AT TIME ZONE 'America/Santiago') + INTERVAL '3 hours'), ($4::timestamp AT TIME ZONE 'America/Santiago') + INTERVAL '1 hour'),
                    'PROGRAMADO', $6, $7, COALESCE($8, 'RAIZ'),
                    $9, $10::jsonb, true
                 ) RETURNING id_rel_equipo, fecha_plan_fin`,
                [idPry, eqEntranteId, saliente.rol_equipo || 'Grúa Principal', corteTs, finOriginalTs, userId, saliente.uid_linea_comercial || null, saliente.rol_nodo || 'RAIZ', observaciones, JSON.stringify(entranteJf)]
            );
            nuevoRelEqId = insEq.rows[0].id_rel_equipo;
        }

        // 3. Recortar operador saliente a T_corte en estado REEMPLAZADO e insertar operador entrante en eqEntranteId
        await client.query(
            `UPDATE tpry_rel_persona
             SET estado_real = 'REEMPLAZADO',
                 fecha_plan_fin = ($3::timestamp AT TIME ZONE 'America/Santiago'),
                 fecha_actualizacion = NOW()
             WHERE id_proyecto = $1 AND id_equipo = $2
               AND COALESCE(estado_real, 'PROGRAMADO') NOT IN ('CANCELADO', 'REEMPLAZADO')
               AND UPPER(COALESCE(rol_asignado, '')) LIKE '%OPERADOR%'`,
            [idPry, saliente.id_equipo, corteTs]
        );

        if (opEntranteId) {
            await client.query(
                `INSERT INTO tpry_rel_persona (
                    id_proyecto, id_user, id_equipo, rol_asignado, orden_turno,
                    fecha_plan_ini, fecha_plan_fin, estado_real, id_user_creacion, json_field, activo
                 ) VALUES (
                    $1, $2, $3, 'Operador Grúa', 1,
                    ($4::timestamp AT TIME ZONE 'America/Santiago'),
                    GREATEST(COALESCE($5::timestamptz, ($4::timestamp AT TIME ZONE 'America/Santiago') + INTERVAL '3 hours'), ($4::timestamp AT TIME ZONE 'America/Santiago') + INTERVAL '1 hour'),
                    'PROGRAMADO', $6, $7::jsonb, true
                 )`,
                [idPry, opEntranteId, eqEntranteId, corteTs, finOriginalTs, userId, JSON.stringify({ id_rel_equipo: nuevoRelEqId, es_relevo_maquina: true })]
            );
        }

        if (rigEntranteId) {
            await client.query(
                `INSERT INTO tpry_rel_persona (
                    id_proyecto, id_user, id_equipo, rol_asignado, orden_turno,
                    fecha_plan_ini, fecha_plan_fin, estado_real, id_user_creacion, json_field, activo
                 ) VALUES (
                    $1, $2, $3, 'Rigger', 1,
                    ($4::timestamp AT TIME ZONE 'America/Santiago'),
                    GREATEST(COALESCE($5::timestamptz, ($4::timestamp AT TIME ZONE 'America/Santiago') + INTERVAL '3 hours'), ($4::timestamp AT TIME ZONE 'America/Santiago') + INTERVAL '1 hour'),
                    'PROGRAMADO', $6, $7::jsonb, true
                 )`,
                [idPry, rigEntranteId, eqEntranteId, corteTs, finOriginalTs, userId, JSON.stringify({ id_rel_equipo: nuevoRelEqId, es_relevo_maquina: true })]
            );
        }

        await client.query('COMMIT');
        const resumen = await _obtenerResumenAsignacionesInterno(idPry, client);
        return res.status(200).json({
            success: true,
            message: 'Relevo de máquina y operador registrado exitosamente.',
            id_rel_equipo_entrante: nuevoRelEqId,
            data: resumen
        });
    } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        console.error('Error al registrar relevo de equipo:', error);
        return res.status(500).json({ error: `Error interno al registrar relevo de equipo: ${error.message}` });
    } finally {
        client.release();
    }
};

// GET /api/proyectos/:id/asignaciones/resumen (ENRIQUECIDO Y ESTRUCTURADO)
const getResumenAsignacionesProyecto = async (req, res) => {
    try {
        const { id } = req.params;
        const idPry = parseInt(id, 10);
        if (!idPry) return res.status(400).json({ error: 'ID de proyecto inválido.' });

        const resumen = await _obtenerResumenAsignacionesInterno(idPry);
        res.status(200).json(resumen);
    } catch (error) {
        console.error('Error al obtener resumen enriquecido de asignaciones:', error);
        res.status(500).json({ error: 'Error interno del servidor al obtener resumen de asignaciones.' });
    }
};

module.exports = {
    getAsignacionesPersona,
    crearAsignacionPersona,
    eliminarAsignacionPersona,
    getAsignacionesEquipo,
    crearAsignacionEquipo,
    eliminarAsignacionEquipo,
    guardarAsignacionOperativa,
    registrarRelevoEquipo,
    getResumenAsignacionesProyecto
};
