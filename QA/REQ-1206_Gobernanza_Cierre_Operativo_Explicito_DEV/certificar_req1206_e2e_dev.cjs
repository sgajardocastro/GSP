const { NodeSSH } = require('../../ejecucion/backend_remoto/node_modules/node-ssh');
const crypto = require('crypto');
const jwt = require('../../ejecucion/backend_remoto/node_modules/jsonwebtoken');
const fs = require('fs');
const path = require('path');

const QA_DIR = __dirname;
const EVIDENCIA_JSON_PATH = path.join(QA_DIR, 'evidencia_e2e_req1206_dev.json');

const DEV_JWT_SECRET = 'una_clave_super_segura_para_firma_gsp';
const DEV_JWT_ENCRYPT_SECRET = 'otra_clave_distinta_para_cifrado_gsp';

function encryptToken(token, secret) {
  const cipher = crypto.createCipheriv(
    'aes-256-cbc',
    crypto.scryptSync(secret, 'salt', 32),
    Buffer.alloc(16, 0)
  );
  let encrypted = cipher.update(token, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  return encrypted;
}

function buildAuthToken(userPayload) {
  const signed = jwt.sign(userPayload, DEV_JWT_SECRET, { expiresIn: '24h' });
  return encryptToken(signed, DEV_JWT_ENCRYPT_SECRET);
}

const ssh = new NodeSSH();

async function runSqlJson(sql) {
  const trimmed = sql.trim().replace(/;+\s*$/, '');
  const isDml = /^(INSERT|UPDATE|DELETE)\b/i.test(trimmed);
  const wrapped = isDml
    ? `WITH t AS (${trimmed}) SELECT COALESCE(json_agg(t), '[]'::json) FROM t;`
    : `SELECT COALESCE(json_agg(t), '[]'::json) FROM (${trimmed}) t;`;
  const res = await ssh.execCommand('cd /tmp && sudo -u postgres psql -d postgres -t -A -v ON_ERROR_STOP=1', {
    stdin: wrapped
  });
  if (res.code !== 0) {
    throw new Error(`Error SQL (JSON): ${res.stderr || res.stdout}\nSQL: ${sql}`);
  }
  return JSON.parse((res.stdout || '[]').trim() || '[]');
}

async function runSqlExec(sql) {
  const res = await ssh.execCommand('cd /tmp && sudo -u postgres psql -d postgres -v ON_ERROR_STOP=1', {
    stdin: sql
  });
  if (res.code !== 0) {
    throw new Error(`Error SQL (EXEC): ${res.stderr || res.stdout}`);
  }
  return res.stdout;
}

async function callDevApi(method, apiPath, { token = null, body = null, headers = {} } = {}) {
  const payloadJson = JSON.stringify({
    method,
    url: `http://127.0.0.1:3006${apiPath}`,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body !== null ? { 'Content-Type': 'application/json' } : {}),
      ...headers
    },
    body: body !== null ? JSON.stringify(body) : null
  });
  const b64 = Buffer.from(payloadJson, 'utf8').toString('base64');
  const script = `
    const http = require('http');
    const reqCfg = JSON.parse(Buffer.from('${b64}', 'base64').toString('utf8'));
    const u = new URL(reqCfg.url);
    const req = http.request({
      hostname: u.hostname,
      port: u.port,
      path: u.pathname + u.search,
      method: reqCfg.method,
      headers: reqCfg.headers
    }, (resp) => {
      const chunks = [];
      resp.on('data', c => chunks.push(c));
      resp.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        let json = null;
        try { json = JSON.parse(text); } catch (_) {}
        console.log(JSON.stringify({ status: resp.statusCode, ok: resp.statusCode >= 200 && resp.statusCode < 300, json, rawText: json ? null : text.slice(0, 1000) }));
      });
    });
    req.on('error', e => { console.error(e); process.exit(1); });
    if (reqCfg.body) req.write(reqCfg.body);
    req.end();
  `;
  const cmd = `/home/nodeadmin/.nvm/versions/node/v16.20.2/bin/node -`;
  const res = await ssh.execCommand(cmd, { stdin: script });
  if (res.code !== 0) {
    throw new Error(`Error HTTP ${method} ${apiPath}: ${res.stderr || res.stdout}`);
  }
  return JSON.parse(res.stdout.trim());
}

async function extractPdfTextFromDevApi(apiPath, token) {
  const tmpPdf = `/tmp/qa_req1206_edp_${Date.now()}.pdf`;
  const tmpTxt = `${tmpPdf}.txt`;
  const curlCmd = `curl -s -f -H "Authorization: Bearer ${token}" "http://127.0.0.1:3006${apiPath}" -o ${tmpPdf} && pdftotext -layout ${tmpPdf} ${tmpTxt} && cat ${tmpTxt} && rm -f ${tmpPdf} ${tmpTxt}`;
  const res = await ssh.execCommand(curlCmd);
  if (res.code !== 0) {
    throw new Error(`Error extrayendo PDF ${apiPath}: ${res.stderr || res.stdout}`);
  }
  return res.stdout;
}

function assert(cond, msg) {
  if (!cond) {
    throw new Error(`ASERCION FALLIDA: ${msg}`);
  }
}

async function main() {
  const startedAt = new Date().toISOString();
  console.log('=== [QA-REQ1206] CERTIFICACIÓN E2E ZERO-TRUST EN DEV (sch_leangsp / puerto 3006) ===');

  await ssh.connect({
    host: '138.255.103.18',
    port: 1295,
    username: 'root',
    password: process.env.SSH_PASSWORD || 'lgbl2025.'
  });
  console.log('Conectado via SSH a DEV 138.255.103.18:1295');

  // 0. Verificar salud DEV API y ambiente
  const health = await callDevApi('GET', '/api/auth/roles');
  assert(health.status === 200, `API DEV /api/auth/roles esperaba 200, obtuvo ${health.status}`);
  console.log(`Health API DEV 3006 -> HTTP ${health.status}`);

  // Construir tokens JWT reales para los actores de prueba
  const tokens = {
    jorgeAdmin: buildAuthToken({
      id_user: 3,
      email: 'jponce@arriendosanpablo.cl',
      name_frst: 'Jorge',
      apellido_pat: 'Ponce',
      id_empresa: 9,
      roles: ['Admin', 'COORD', 'GSP_PROG', 'GSP_CONTA', 'GSP_APROB', 'ADM_COM']
    }),
    yiaraPmo: buildAuthToken({
      id_user: 65,
      email: 'controlflota@arriendosanpablo.cl',
      name_frst: 'Yiara',
      apellido_pat: 'Mendoza',
      id_empresa: 9,
      roles: ['GSP_PROG', 'USR-CONSENT']
    }),
    maritzaConta: buildAuthToken({
      id_user: 61,
      email: 'mseguel@arriendosanpablo.cl',
      name_frst: 'Maritza',
      apellido_pat: 'Seguel',
      id_empresa: 9,
      roles: ['GSP_CONTA', 'USR-CONSENT']
    }),
    danielOperador: buildAuthToken({
      id_user: 8,
      email: 'danieldalexkoque@gmail.com',
      name_frst: 'DANIEL',
      apellido_pat: 'SEPULVEDA',
      id_empresa: 9,
      roles: ['GSP_EJEC', 'USR-CONSENT']
    })
  };

  // Sufijo corto unico por corrida para evitar colisiones si se re-ejecuta sin teardown
  const runTag = String(Date.now()).slice(-4);
  const evidencia = {
    requerimiento: 'REQ-1206',
    version: 'v2.0.10',
    ambiente: 'DEV (sch_leangsp / http://127.0.0.1:3006 / https://servidor.leanglobal.cl/lg-gsp-dev/)',
    fecha_ejecucion: startedAt,
    politica_datos: 'CERO_TEARDOWN (casos testigo vivos en DEV)',
    casos: {}
  };

  // =========================================================================
  // CASO TESTIGO 1: Arriendo Mensual con Retorno de Camión Auxiliar
  // =========================================================================
  console.log('\n--- CASO TESTIGO 1: Retorno Camión Auxiliar sin cierre de OT (INV-CIERRE-01 & 02) ---');
  const codC1 = `GSP-2611-921${runTag.slice(-2)}`;
  const tokenRetC1 = `vj-qa1206-c1-ret-${Date.now()}`;
  const jfC1 = {
    crm_v1: {
      moneda: 'CLP',
      obra_nombre: '[QA-REQ1206 - CASO 1] Arriendo Mensual con Retorno Camion Auxiliar',
      obra_direccion: 'Planta Industrial Mininco, Temuco',
      obra_ciudad: 'TEMUCO',
      distancia_km: 30,
      requiere_oc_hes: false,
      vendedor_email: 'jponce@arriendosanpablo.cl',
      vendedor_nombre: 'Jorge Ponce',
      lineas_servicio: [
        {
          id: 1,
          tipo: 'GRUAS TELESCOPICAS',
          subcategoria: 'LTM-1070',
          descripcion: 'Arriendo Mensual Grúa Telescópica 70 Ton',
          unidad: 'Horas',
          cantidad: 1,
          cantidad_horas: 8,
          pisoMinimo: 8,
          cantidad_dias: 20,
          valorUnitario: 95000,
          subtotal: 15200000
        }
      ]
    },
    ejecucion_v1: {
      viaje_iniciado: true,
      preparacion_salida: { preparacion_finalizada: true },
      subtab_activa: 'reports'
    }
  };

  const c1Ins = await runSqlJson(`
    INSERT INTO sch_leangsp.tpry_proyecto (
      nombre_proyecto, objetivo_proyecto, fecha_plan_ini, fecha_plan_fin, duracion_plan,
      id_usuario_creacion, id_usuario_jefe_proyecto, id_proyecto_estado, id_empresa, id_empresa_cliente,
      codi_proyecto, json_field, fecha_creacion, fecha_modificacion
    ) VALUES (
      '[QA-REQ1206 - CASO 1] Arriendo Mensual con Retorno Camión Auxiliar',
      'Certificación QA REQ-1206 Caso 1: Retorno individual camión auxiliar no cierra OT',
      '2026-11-01', '2026-11-30', 20,
      3, 3, 5, 9, 15,
      '${codC1}', '${JSON.stringify(jfC1).replace(/'/g, "''")}'::jsonb, NOW(), NOW()
    ) RETURNING id_proyecto, codi_proyecto, id_proyecto_estado
  `);
  const idC1 = Number(c1Ins[0].id_proyecto);

  await runSqlExec(`
    SET search_path TO sch_leangsp;
    UPDATE tequ_equipo SET estado = 'OPERATIVO' WHERE id_equipo = 40;
    UPDATE tequ_equipo SET estado = 'EN_RUTA' WHERE id_equipo = 80;

    INSERT INTO tpry_rel_equipo (id_proyecto, id_equipo, rol_equipo, fecha_plan_ini, fecha_plan_fin, estado_real, seccion_asignacion, genera_report_diario, activo, id_user_creacion)
    VALUES
      (${idC1}, 40, 'Grúa Principal', '2026-11-01 08:00:00-03', '2026-11-30 18:00:00-03', 'PROGRAMADO', 'PRINCIPAL', true, true, 3),
      (${idC1}, 80, 'Tractocamión Auxiliar', '2026-11-01 08:00:00-03', '2026-11-30 18:00:00-03', 'PROGRAMADO', 'APOYO', false, true, 3);

    INSERT INTO tpry_rel_persona (id_proyecto, id_user, rol_asignado, orden_turno, fecha_plan_ini, fecha_plan_fin, estado_real, id_equipo, activo, id_user_creacion)
    VALUES
      (${idC1}, 8, 'OPERADOR', 1, '2026-11-01 08:00:00-03', '2026-11-30 18:00:00-03', 'PROGRAMADO', 40, true, 3);

    INSERT INTO tequ_log_desplazamiento (
      id_proyecto, id_equipo, patente, tipo_trayecto, estado_trayecto,
      fecha_salida_faena, km_inicial, horometro_inicial, id_user_chofer, token_viaje, fecha_registro
    ) VALUES (
      ${idC1}, 80, 'LWTZ.16-6', 'RETORNO', 'EN_RUTA',
      NOW() - INTERVAL '2 hours', 105000, 4200, 8, '${tokenRetC1}', NOW()
    );
  `);

  const respLlegadaC1 = await callDevApi('POST', `/api/viajes/${tokenRetC1}/llegada`, {
    body: {
      km_final: 105125,
      horometro_final: 4206,
      pin_hash: '1234',
      obs_termino: 'Retorno de tractocamión auxiliar a patio central QA-REQ1206'
    }
  });
  assert(respLlegadaC1.status === 200, `Caso 1 llegada esperaba 200, obtuvo ${respLlegadaC1.status}: ${JSON.stringify(respLlegadaC1)}`);

  const bdC1After = await runSqlJson(`
    SELECT p.id_proyecto, p.codi_proyecto, p.id_proyecto_estado,
           p.json_field->'ejecucion_v1'->'ultimo_retorno_equipo' AS ultimo_retorno_equipo,
           (SELECT estado FROM sch_leangsp.tequ_equipo WHERE id_equipo = 80) AS estado_auxiliar,
           (SELECT estado FROM sch_leangsp.tequ_equipo WHERE id_equipo = 40) AS estado_grua_principal,
           (SELECT estado_trayecto FROM sch_leangsp.tequ_log_desplazamiento WHERE token_viaje = '${tokenRetC1}') AS estado_viaje
    FROM sch_leangsp.tpry_proyecto p WHERE p.id_proyecto = ${idC1}
  `);
  const apiProyC1Resp = await callDevApi('GET', '/api/proyectos', { token: tokens.jorgeAdmin });
  assert(apiProyC1Resp.status === 200, `GET /api/proyectos falló con ${apiProyC1Resp.status}`);
  const apiProyC1 = (apiProyC1Resp.json?.proyectos || []).find(x => Number(x.id_proyecto) === idC1);
  assert(apiProyC1 && Number(apiProyC1.id_proyecto_estado) === 5, `Caso 1 API /api/proyectos debía retornar estado 5, obtuvo ${apiProyC1?.id_proyecto_estado}`);
  assert(bdC1After[0].estado_auxiliar === 'DISPONIBLE', `Caso 1 equipo auxiliar 80 debía quedar DISPONIBLE, quedó ${bdC1After[0].estado_auxiliar}`);
  assert(bdC1After[0].estado_grua_principal === 'OPERATIVO', `Caso 1 grúa principal 40 debía seguir OPERATIVO, quedó ${bdC1After[0].estado_grua_principal}`);
  assert(Number(bdC1After[0].id_proyecto_estado) === 5, `Caso 1 BD id_proyecto_estado debía seguir en 5, quedó ${bdC1After[0].id_proyecto_estado}`);
  assert(Number(bdC1After[0].ultimo_retorno_equipo?.id_equipo) === 80, `Caso 1 ultimo_retorno_equipo.id_equipo debía ser 80`);

  evidencia.casos.caso1 = {
    id_proyecto: idC1,
    codi_proyecto: codC1,
    token_viaje_retorno: tokenRetC1,
    http_llegada_status: respLlegadaC1.status,
    api_proyectos_estado: apiProyC1.id_proyecto_estado,
    bd_caja_blanca: bdC1After[0],
    veredicto: 'PASA'
  };
  console.log(`CASO 1 PASA: OT ${idC1} (${codC1}) -> equipo auxiliar 80 = DISPONIBLE, grúa 40 = OPERATIVO, OT estado = 5.`);

  // =========================================================================
  // CASO TESTIGO 2: Fecha Plan Vencida + Cuota Reports + Borrador ITS
  // =========================================================================
  console.log('\n--- CASO TESTIGO 2: Vencimiento Fecha Plan + Cuota Reports + ITS Borrador/Revisión (INV-CIERRE-02) ---');
  const codC2 = `GSP-2611-922${runTag.slice(-2)}`;
  const jfC2 = {
    crm_v1: {
      moneda: 'CLP',
      obra_nombre: '[QA-REQ1206 - CASO 2] Fecha Vencida + Cuota Reports + ITS Borrador',
      obra_direccion: 'Camino Sur Km 14, Temuco',
      obra_ciudad: 'TEMUCO',
      distancia_km: 14,
      requiere_oc_hes: false,
      vendedor_email: 'jponce@arriendosanpablo.cl',
      vendedor_nombre: 'Jorge Ponce',
      lineas_servicio: [
        {
          id: 1,
          tipo: 'GRUAS TELESCOPICAS',
          subcategoria: 'LTM-1070',
          descripcion: 'Servicio Grúa 70 Ton (2 Días Plan)',
          unidad: 'Horas',
          cantidad: 1,
          cantidad_horas: 8,
          pisoMinimo: 8,
          cantidad_dias: 2,
          valorUnitario: 90000,
          subtotal: 1440000
        }
      ]
    },
    ejecucion_v1: {
      viaje_iniciado: true,
      preparacion_salida: { preparacion_finalizada: true },
      subtab_activa: 'reports'
    }
  };

  const c2Ins = await runSqlJson(`
    INSERT INTO sch_leangsp.tpry_proyecto (
      nombre_proyecto, objetivo_proyecto, fecha_plan_ini, fecha_plan_fin, duracion_plan,
      id_usuario_creacion, id_usuario_jefe_proyecto, id_proyecto_estado, id_empresa, id_empresa_cliente,
      codi_proyecto, json_field, fecha_creacion, fecha_modificacion
    ) VALUES (
      '[QA-REQ1206 - CASO 2] Fecha Vencida + Cuota Reports + ITS Borrador',
      'Certificación QA REQ-1206 Caso 2: Vencimiento de fecha planificada y cuota de reports no cierran OT',
      '2026-11-10', '2026-11-15', 2,
      3, 3, 5, 9, 15,
      '${codC2}', '${JSON.stringify(jfC2).replace(/'/g, "''")}'::jsonb, NOW(), NOW()
    ) RETURNING id_proyecto, codi_proyecto
  `);
  const idC2 = Number(c2Ins[0].id_proyecto);

  await runSqlExec(`
    SET search_path TO sch_leangsp;
    INSERT INTO tpry_rel_equipo (id_proyecto, id_equipo, rol_equipo, fecha_plan_ini, fecha_plan_fin, estado_real, seccion_asignacion, genera_report_diario, activo, id_user_creacion)
    VALUES (${idC2}, 41, 'Grúa Principal', '2026-11-10 08:00:00-03', '2026-11-15 18:00:00-03', 'PROGRAMADO', 'PRINCIPAL', true, true, 3);

    INSERT INTO tpry_rel_persona (id_proyecto, id_user, rol_asignado, orden_turno, fecha_plan_ini, fecha_plan_fin, estado_real, id_equipo, activo, id_user_creacion)
    VALUES (${idC2}, 8, 'OPERADOR', 1, '2026-11-10 08:00:00-03', '2026-11-15 18:00:00-03', 'PROGRAMADO', 41, true, 3);

    INSERT INTO tedp_reporte_avance (
      id_proyecto, id_equipo, id_user_operador, fecha_reporte, dia_correlativo, unidad_cobro,
      fecha_inicio_servicio, fecha_termino_servicio, horas_operadas, horas_facturables, horas_minimas, horas_colacion,
      estado_reporte, estado_jornada, id_user_validador, fecha_validacion, codigo_validacion_fes, token_report, fecha_registro
    ) VALUES
      (${idC2}, 41, 8, '2026-11-14', 1, 'HORA', '2026-11-14 08:00:00-03', '2026-11-14 18:00:00-03', 9, 9, 8, 1, 'VALIDADO_ANALISTA', 'CONCLUIDO', 65, NOW(), 'FES-QA1206-C2D1', 'REP-QA1206-C2-1', NOW()),
      (${idC2}, 41, 8, '2026-11-15', 2, 'HORA', '2026-11-15 08:00:00-03', '2026-11-15 18:00:00-03', 9, 9, 8, 1, 'VALIDADO_ANALISTA', 'CONCLUIDO', 65, NOW(), 'FES-QA1206-C2D2', 'REP-QA1206-C2-2', NOW());

    INSERT INTO tits_informe_termino (
      id_proyecto, folio_its, version, tipo_contexto, horas_minimas_pactadas, valor_hora_pactado,
      total_horas_report, total_ingresos_horas, total_ingresos_facturables, total_costos_operacionales, utilidad_bruta, margen_porcentaje,
      estado_its, id_user_elaborado, fecha_elaborado, fecha_creacion, fecha_actualizacion
    ) VALUES (
      ${idC2}, 'ITS-QA-${idC2}', 1, 'URBANO', 8, 90000,
      18, 1620000, 1620000, 320000, 1300000, 80.2,
      'BORRADOR', 65, NOW(), NOW(), NOW()
    );
  `);

  const c2EstadosItsCheck = [];
  for (const stIts of ['BORRADOR', 'EN_REVISION_OPERACIONES', 'EN_REVISION_CONTABILIDAD']) {
    await runSqlExec(`UPDATE sch_leangsp.tits_informe_termino SET estado_its = '${stIts}', fecha_actualizacion = NOW() WHERE id_proyecto = ${idC2};`);
    const prRes = await callDevApi('GET', '/api/proyectos', { token: tokens.yiaraPmo });
    const paRes = await callDevApi('GET', '/api/operaciones/report/pendientes-analista', { token: tokens.yiaraPmo });
    assert(prRes.status === 200 && paRes.status === 200, `Caso 2 (${stIts}) HTTP inesperado`);
    const otPr = (prRes.json?.proyectos || []).find(x => Number(x.id_proyecto) === idC2);
    const otLiq = (paRes.json?.data?.ots_liquidacion || []).find(x => Number(x.id_proyecto) === idC2);
    assert(otPr && Number(otPr.id_proyecto_estado) === 5, `Caso 2 (${stIts}) /api/proyectos debía retornar 5, obtuvo ${otPr?.id_proyecto_estado}`);
    assert(otLiq, `Caso 2 (${stIts}) debía aparecer en pendientes-analista.ots_liquidacion`);
    c2EstadosItsCheck.push({
      estado_its: stIts,
      api_proyectos_estado: otPr.id_proyecto_estado,
      presente_en_ots_liquidacion: true,
      estado_its_en_ots_liquidacion: otLiq.estado_its
    });
  }
  // Dejar ITS en BORRADOR como testigo vivo (mantiene 2 reports libres para captura UI modal emitir corte)
  await runSqlExec(`UPDATE sch_leangsp.tits_informe_termino SET estado_its = 'BORRADOR', fecha_actualizacion = NOW() WHERE id_proyecto = ${idC2};`);
  const bdC2Final = await runSqlJson(`
    SELECT p.id_proyecto, p.codi_proyecto, p.id_proyecto_estado, p.fecha_plan_fin::date, p.duracion_plan,
           (SELECT COUNT(*)::int FROM sch_leangsp.tedp_reporte_avance ra WHERE ra.id_proyecto = p.id_proyecto AND COALESCE(ra.estado_reporte,'')!='ANULADO') AS reports_cerrados,
           (SELECT estado_its FROM sch_leangsp.tits_informe_termino i WHERE i.id_proyecto = p.id_proyecto ORDER BY id_its DESC LIMIT 1) AS estado_its
    FROM sch_leangsp.tpry_proyecto p WHERE p.id_proyecto = ${idC2}
  `);

  evidencia.casos.caso2 = {
    id_proyecto: idC2,
    codi_proyecto: codC2,
    verificacion_estados_its: c2EstadosItsCheck,
    bd_caja_blanca: bdC2Final[0],
    veredicto: 'PASA'
  };
  console.log(`CASO 2 PASA: OT ${idC2} (${codC2}) -> fecha_plan_fin=${bdC2Final[0].fecha_plan_fin} (< hoy), reports=${bdC2Final[0].reports_cerrados}>=plan(${bdC2Final[0].duracion_plan}), ITS BORRADOR/REVISION -> Estado = 5 y visible en PMO.`);

  // =========================================================================
  // CASO TESTIGO 3: Facturación Completa EDP Mensual + Continuidad + Contabilidad/RRHH
  // =========================================================================
  console.log('\n--- CASO TESTIGO 3: EDP Mensual FACTURADO_CONFORME con OT Viva en Estado 5 + Impacto Contabilidad/RRHH (INV-CIERRE-04) ---');
  const codC3 = `GSP-2611-923${runTag.slice(-2)}`;
  const jfC3 = {
    crm_v1: {
      moneda: 'CLP',
      obra_nombre: '[QA-REQ1206 - CASO 3] Arriendo Mensual EDP Facturado y OT Activa',
      obra_direccion: 'Planta Celulosa Mininco, Angol',
      obra_ciudad: 'ANGOL',
      distancia_km: 25,
      regimen_operacional: 'RURAL',
      requiere_oc_hes: false,
      vendedor_email: 'jponce@arriendosanpablo.cl',
      vendedor_nombre: 'Jorge Ponce',
      lineas_servicio: [
        {
          id: 1,
          tipo: 'GRUAS TELESCOPICAS',
          subcategoria: 'LTM-1050',
          descripcion: 'Arriendo Mensual Grúa 50 Ton (Continuidad Operativa)',
          unidad: 'Horas',
          cantidad: 1,
          cantidad_horas: 8,
          pisoMinimo: 8,
          cantidad_dias: 10,
          valorUnitario: 85000,
          subtotal: 6800000
        }
      ]
    },
    ejecucion_v1: {
      viaje_iniciado: true,
      preparacion_salida: { preparacion_finalizada: true },
      subtab_activa: 'reports'
    }
  };

  const c3Ins = await runSqlJson(`
    INSERT INTO sch_leangsp.tpry_proyecto (
      nombre_proyecto, objetivo_proyecto, fecha_plan_ini, fecha_plan_fin, duracion_plan,
      id_usuario_creacion, id_usuario_jefe_proyecto, id_proyecto_estado, id_empresa, id_empresa_cliente,
      codi_proyecto, json_field, fecha_creacion, fecha_modificacion
    ) VALUES (
      '[QA-REQ1206 - CASO 3] Arriendo Mensual EDP Facturado y OT Activa',
      'Certificación QA REQ-1206 Caso 3: Facturación mensual completa mantiene OT viva en Estado 5',
      '2026-11-01', '2026-12-15', 20,
      3, 3, 5, 9, 15,
      '${codC3}', '${JSON.stringify(jfC3).replace(/'/g, "''")}'::jsonb, NOW(), NOW()
    ) RETURNING id_proyecto, codi_proyecto
  `);
  const idC3 = Number(c3Ins[0].id_proyecto);

  await runSqlExec(`
    SET search_path TO sch_leangsp;
    UPDATE tequ_equipo SET estado = 'OPERATIVO' WHERE id_equipo = 34;

    INSERT INTO tpry_rel_equipo (id_proyecto, id_equipo, rol_equipo, fecha_plan_ini, fecha_plan_fin, estado_real, seccion_asignacion, genera_report_diario, activo, id_user_creacion)
    VALUES (${idC3}, 34, 'Grúa Principal', '2026-11-01 08:00:00-03', '2026-12-15 18:00:00-03', 'PROGRAMADO', 'PRINCIPAL', true, true, 3);

    INSERT INTO tpry_rel_persona (id_proyecto, id_user, rol_asignado, orden_turno, fecha_plan_ini, fecha_plan_fin, estado_real, id_equipo, activo, id_user_creacion)
    VALUES
      (${idC3}, 8, 'OPERADOR', 1, '2026-11-01 08:00:00-03', '2026-12-15 18:00:00-03', 'PROGRAMADO', 34, true, 3),
      (${idC3}, 101, 'RIGGER', 2, '2026-11-01 08:00:00-03', '2026-12-15 18:00:00-03', 'PROGRAMADO', 34, true, 3);
  `);

  const c3RepsIns = await runSqlJson(`
    INSERT INTO sch_leangsp.tedp_reporte_avance (
      id_proyecto, id_equipo, id_user_operador, id_user_rigger, fecha_reporte, dia_correlativo, unidad_cobro,
      fecha_inicio_servicio, fecha_termino_servicio, horas_operadas, horas_facturables, horas_minimas, horas_colacion,
      estado_reporte, estado_jornada, id_user_validador, fecha_validacion, codigo_validacion_fes, token_report, fecha_registro
    ) VALUES
      (${idC3}, 34, 8, 101, '2026-11-26', 1, 'HORA', '2026-11-26 08:00:00-03', '2026-11-26 18:00:00-03', 9, 9, 8, 1, 'VALIDADO_ANALISTA', 'CONCLUIDO', 65, NOW(), 'FES-QA1206-C3D1', 'REP-QA1206-C3-1', NOW()),
      (${idC3}, 34, 8, 101, '2026-11-27', 2, 'HORA', '2026-11-27 08:00:00-03', '2026-11-27 18:00:00-03', 9, 9, 8, 1, 'VALIDADO_ANALISTA', 'CONCLUIDO', 65, NOW(), 'FES-QA1206-C3D2', 'REP-QA1206-C3-2', NOW())
    RETURNING id_reporte_avance, dia_correlativo
  `);
  const repIdsC3 = c3RepsIns.map(r => Number(r.id_reporte_avance));

  // 3.1 Emitir corte CIERRE_MENSUAL SIN enviar cerrar_ot_al_facturar
  const emitirC3 = await callDevApi('POST', '/api/operaciones/edp/emitir-corte', {
    token: tokens.yiaraPmo,
    body: {
      id_proyecto: idC3,
      tipo_emision: 'CIERRE_MENSUAL',
      naturaleza_edp: 'DE_COBRO',
      fecha_corte_inicio: '2026-11-26',
      fecha_corte_fin: '2026-11-27',
      reportes_ids: repIdsC3,
      observaciones: '[QA-REQ1206 - CASO 3] Corte mensual sin cierre operativo de OT'
    }
  });
  assert(emitirC3.status === 200 || emitirC3.status === 201, `Caso 3 emitir-corte esperaba 200/201, obtuvo ${emitirC3.status}: ${JSON.stringify(emitirC3)}`);
  const edpObjC3 = emitirC3.json?.data || emitirC3.json?.edp || emitirC3.json;
  const idEdpC3 = Number(edpObjC3?.id_edp);
  assert(idEdpC3 > 0, `Caso 3 no devolvió id_edp: ${JSON.stringify(emitirC3.json)}`);
  assert(edpObjC3.cerrar_ot_al_facturar === false, `Caso 3 cerrar_ot_al_facturar debía ser false por defecto, obtuvo ${edpObjC3.cerrar_ot_al_facturar}`);

  // 3.2 Firmar Paso 1 (Control de Gestión - Yiara)
  const fesUsers = await runSqlJson(`SELECT id_user, pass_hash_fes FROM sch_leangsp.tsec_users WHERE id_user IN (65, 61)`);
  const fesYiara = fesUsers.find(u => Number(u.id_user) === 65)?.pass_hash_fes;
  const fesMaritza = fesUsers.find(u => Number(u.id_user) === 61)?.pass_hash_fes;
  assert(fesYiara && fesMaritza, 'Faltan pass_hash_fes para usuarios 65/61 en sch_leangsp.tsec_users');

  const paso1C3 = await callDevApi('POST', '/api/operaciones/edp/firmar-paso', {
    token: tokens.yiaraPmo,
    body: {
      id_proyecto: idC3,
      id_edp: idEdpC3,
      id_user: 65,
      paso: 1,
      accion: 'FIRMAR',
      pass_fes: fesYiara,
      enviar_copia_cliente: false,
      observaciones: 'Visado Control de Gestión QA REQ-1206'
    }
  });
  assert(paso1C3.status === 200, `Caso 3 firmarPaso 1 falló (${paso1C3.status}): ${JSON.stringify(paso1C3)}`);

  // 3.3 Cargar Factura DTE Laudus (Contabilidad - Maritza)
  const netoEdpC3 = Number(edpObjC3.monto_neto || 1530000);
  const ivaEdpC3 = Number(edpObjC3.monto_iva || Math.round(netoEdpC3 * 0.19));
  const totalEdpC3 = Number(edpObjC3.monto_total || (netoEdpC3 + ivaEdpC3));
  const folioDteC3 = `991206${runTag.slice(-2)}`;

  const soporteC3 = await callDevApi('POST', '/api/operaciones/edp/soporte-documental', {
    token: tokens.maritzaConta,
    body: {
      id_proyecto: idC3,
      id_edp: idEdpC3,
      id_user: 61,
      declarar_facturado: true,
      factura: {
        folio_dte: folioDteC3,
        rut_emisor: '52.004.162-1',
        empresa_facturadora: 'Grúas San Pablo',
        cliente_receptor_rut: '91440000-7',
        cliente_receptor_nombre: 'FORESTAL MININCO S.A.',
        fecha_emision: '2026-11-30',
        monto_neto: netoEdpC3,
        monto_iva: ivaEdpC3,
        monto_total: totalEdpC3,
        modalidad_facturacion: 'CIERRE_TOTAL',
        formato_detectado: 'LAUDUS',
        observaciones: 'Factura DTE Laudus emitida QA REQ-1206'
      }
    }
  });
  assert(soporteC3.status === 200, `Caso 3 soporte-documental falló (${soporteC3.status}): ${JSON.stringify(soporteC3)}`);

  // 3.4 Firmar Paso 2 (Contabilidad - Maritza) -> FACTURADO_CONFORME
  const paso2C3 = await callDevApi('POST', '/api/operaciones/edp/firmar-paso', {
    token: tokens.maritzaConta,
    body: {
      id_proyecto: idC3,
      id_edp: idEdpC3,
      id_user: 61,
      paso: 2,
      accion: 'FIRMAR',
      pass_fes: fesMaritza,
      observaciones: 'Cierre conforme Factura Laudus QA REQ-1206'
    }
  });
  assert(paso2C3.status === 200, `Caso 3 firmarPaso 2 falló (${paso2C3.status}): ${JSON.stringify(paso2C3)}`);
  assert(paso2C3.json?.estado_edp === 'FACTURADO_CONFORME', `Caso 3 estado_edp debía ser FACTURADO_CONFORME, obtuvo ${paso2C3.json?.estado_edp}`);

  // 3.5 Verificar Caja Blanca BD + Perspectiva Contabilidad + RRHH + Pendientes PWA + PDF Text
  const bdC3After = await runSqlJson(`
    SELECT p.id_proyecto, p.codi_proyecto, p.id_proyecto_estado,
           e.id_edp, e.numero_edp, e.tipo_emision, e.estado_edp, e.cerrar_ot_al_facturar, e.monto_neto, e.folio_factura_erp,
           (SELECT COUNT(*)::int FROM sch_leangsp.tedp_reporte_avance ra WHERE ra.id_proyecto = p.id_proyecto AND ra.id_edp IS NULL AND COALESCE(ra.estado_reporte,'')!='ANULADO') AS reports_libres,
           (SELECT COUNT(*)::int FROM sch_leangsp.tedp_factura_dte d WHERE d.id_edp = e.id_edp) AS dtes_count
    FROM sch_leangsp.tpry_proyecto p
    JOIN sch_leangsp.tedp_estado_pago e ON e.id_proyecto = p.id_proyecto AND e.id_edp = ${idEdpC3}
    WHERE p.id_proyecto = ${idC3}
  `);
  assert(Number(bdC3After[0].id_proyecto_estado) === 5, `Caso 3 BD OT debía permanecer en Estado 5, quedó en ${bdC3After[0].id_proyecto_estado}`);
  assert(Number(bdC3After[0].reports_libres) === 0, `Caso 3 reports_libres debía ser 0, obtuvo ${bdC3After[0].reports_libres}`);
  assert(bdC3After[0].estado_edp === 'FACTURADO_CONFORME', `Caso 3 EDP estado debía ser FACTURADO_CONFORME`);
  assert(bdC3After[0].cerrar_ot_al_facturar === false, `Caso 3 cerrar_ot_al_facturar debía ser false`);
  assert(Number(bdC3After[0].dtes_count) >= 1, `Caso 3 tedp_factura_dte debía tener >=1 registro`);

  const contabResp = await callDevApi('GET', '/api/operaciones/edp/perspectiva-contabilidad', { token: tokens.maritzaConta });
  assert(contabResp.status === 200, `GET perspectiva-contabilidad falló (${contabResp.status})`);
  const procConta = (contabResp.json?.data?.procesos || contabResp.json?.procesos || []).find(x => Number(x.id_proyecto) === idC3);
  const detalleJornadasC3 = (contabResp.json?.data?.horas_personal?.detalle_jornadas || []).filter(j => String(j.codi_proyecto || j.orden) === codC3);
  const hojaServiciosC3 = (contabResp.json?.data?.servicios_sabana?.hoja_servicios || []).filter(s => String(s.orden) === codC3);
  assert(procConta && procConta.facturado === true && procConta.edp_estado === 'FACTURADO_CONFORME', `Caso 3 debe verse FACTURADO_CONFORME en perspectiva-contabilidad`);
  assert(detalleJornadasC3.length >= 2, `Caso 3 debe exponer >=2 jornadas en horas_personal.detalle_jornadas (obtuvo ${detalleJornadasC3.length})`);
  assert(hojaServiciosC3.length >= 2, `Caso 3 debe exponer >=2 filas en servicios_sabana.hoja_servicios (obtuvo ${hojaServiciosC3.length})`);

  const pwaPendResp = await callDevApi('GET', '/api/operaciones/report/usuario/pendientes?id_user=8', { token: tokens.danielOperador });
  assert(pwaPendResp.status === 200, `GET /api/operaciones/report/usuario/pendientes falló (${pwaPendResp.status})`);
  const pwaList = pwaPendResp.json?.pendientes || pwaPendResp.json?.data?.pendientes || [];
  const pwaC3 = pwaList.find(x => Number(x.id_proyecto) === idC3);
  assert(pwaC3, `Caso 3 debe seguir habilitado en pendientes-usuario para el operador 8 en PWA`);

  const pdfTextC3 = await extractPdfTextFromDevApi(`/api/operaciones/edp/${idEdpC3}/pdf`, tokens.maritzaConta);
  assert(pdfTextC3.includes(edpObjC3.numero_edp) || pdfTextC3.includes(codC3), `PDF EDP Caso 3 no contiene folio esperado (${edpObjC3.numero_edp} / ${codC3})`);

  evidencia.casos.caso3 = {
    id_proyecto: idC3,
    codi_proyecto: codC3,
    id_edp: idEdpC3,
    numero_edp: edpObjC3.numero_edp,
    folio_dte: folioDteC3,
    monto_neto_edp: netoEdpC3,
    monto_iva_edp: ivaEdpC3,
    monto_total_edp: totalEdpC3,
    emitir_corte_cerrar_ot_default: edpObjC3.cerrar_ot_al_facturar,
    paso1_status: paso1C3.status,
    soporte_dte_status: soporteC3.status,
    paso2_status: paso2C3.status,
    bd_caja_blanca: bdC3After[0],
    contabilidad_proceso: {
      facturado: procConta.facturado,
      edp_estado: procConta.edp_estado,
      monto_facturado_neto: procConta.monto_facturado_neto,
      factura_numero: procConta.factura_numero
    },
    rrhh_horas_personal_count: detalleJornadasC3.length,
    rrhh_horas_personal_sample: detalleJornadasC3[0],
    rrhh_hoja_servicios_count: hojaServiciosC3.length,
    rrhh_hoja_servicios_sample: hojaServiciosC3[0],
    pwa_pendientes_habilitada: true,
    pdf_extract_sample: pdfTextC3.slice(0, 1200),
    veredicto: 'PASA'
  };
  console.log(`CASO 3 PASA: OT ${idC3} (${codC3}) -> EDP ${edpObjC3.numero_edp} FACTURADO_CONFORME (DTE ${folioDteC3}), 0 reports libres, OT viva en Estado 5, RRHH=${detalleJornadasC3.length} jornadas, PWA habilitada.`);

  // =========================================================================
  // CASO TESTIGO 4: Cierre Operativo Explícito, Bloqueo 409, Reapertura & Cierre Final
  // =========================================================================
  console.log('\n--- CASO TESTIGO 4: Cierre Explícito, Bloqueo 409 Jornada Abierta, RBAC 403, Motivo 400, Reapertura 200 y Cierre Final (INV-CIERRE-03) ---');
  const codC4 = `GSP-2611-924${runTag.slice(-2)}`;
  const tokenRetC4 = `vj-qa1206-c4-ret-${Date.now()}`;
  const jfC4 = {
    crm_v1: {
      moneda: 'CLP',
      obra_nombre: '[QA-REQ1206 - CASO 4] Cierre Operativo Explicito, Bloqueo 409 y Reapertura',
      obra_direccion: 'Parque Industrial Norte, Lautaro',
      obra_ciudad: 'LAUTARO',
      distancia_km: 22,
      requiere_oc_hes: false,
      vendedor_email: 'jponce@arriendosanpablo.cl',
      vendedor_nombre: 'Jorge Ponce',
      lineas_servicio: [
        {
          id: 1,
          tipo: 'GRUAS TELESCOPICAS',
          subcategoria: 'LTM-1250',
          descripcion: 'Servicio Izaje Industrial Grúa 250 Ton',
          unidad: 'Horas',
          cantidad: 1,
          cantidad_horas: 8,
          pisoMinimo: 8,
          cantidad_dias: 1,
          valorUnitario: 180000,
          subtotal: 1440000
        }
      ]
    },
    ejecucion_v1: {
      viaje_iniciado: true,
      preparacion_salida: { preparacion_finalizada: true },
      subtab_activa: 'reports'
    }
  };

  const c4Ins = await runSqlJson(`
    INSERT INTO sch_leangsp.tpry_proyecto (
      nombre_proyecto, objetivo_proyecto, fecha_plan_ini, fecha_plan_fin, duracion_plan,
      id_usuario_creacion, id_usuario_jefe_proyecto, id_proyecto_estado, id_empresa, id_empresa_cliente,
      codi_proyecto, json_field, fecha_creacion, fecha_modificacion
    ) VALUES (
      '[QA-REQ1206 - CASO 4] Cierre Operativo Explícito, Bloqueo 409 y Reapertura',
      'Certificación QA REQ-1206 Caso 4: Bloqueo 409 jornada en curso, cierre explícito y reapertura',
      '2026-11-29', '2026-11-30', 1,
      3, 3, 5, 9, 15,
      '${codC4}', '${JSON.stringify(jfC4).replace(/'/g, "''")}'::jsonb, NOW(), NOW()
    ) RETURNING id_proyecto, codi_proyecto
  `);
  const idC4 = Number(c4Ins[0].id_proyecto);

  await runSqlExec(`
    SET search_path TO sch_leangsp;
    UPDATE tequ_equipo SET estado = 'OPERATIVO' WHERE id_equipo = 52;

    INSERT INTO tpry_rel_equipo (id_proyecto, id_equipo, rol_equipo, fecha_plan_ini, fecha_plan_fin, estado_real, seccion_asignacion, genera_report_diario, activo, id_user_creacion)
    VALUES (${idC4}, 52, 'Grúa Principal', '2026-11-29 08:00:00-03', '2026-11-30 18:00:00-03', 'PROGRAMADO', 'PRINCIPAL', true, true, 3);

    INSERT INTO tpry_rel_persona (id_proyecto, id_user, rol_asignado, orden_turno, fecha_plan_ini, fecha_plan_fin, estado_real, id_equipo, activo, id_user_creacion)
    VALUES (${idC4}, 8, 'OPERADOR', 1, '2026-11-29 08:00:00-03', '2026-11-30 18:00:00-03', 'PROGRAMADO', 52, true, 3);

    INSERT INTO tequ_log_desplazamiento (
      id_proyecto, id_equipo, patente, tipo_trayecto, estado_trayecto,
      fecha_salida_faena, km_inicial, horometro_inicial, id_user_chofer, token_viaje, fecha_registro
    ) VALUES (
      ${idC4}, 52, 'CPYW.52-2', 'RETORNO', 'EN_RUTA',
      NOW() - INTERVAL '1 hour', 75000, 3100, 8, '${tokenRetC4}', NOW()
    );
  `);

  const repAbiertaC4 = await runSqlJson(`
    INSERT INTO sch_leangsp.tedp_reporte_avance (
      id_proyecto, id_equipo, id_user_operador, fecha_reporte, dia_correlativo, unidad_cobro,
      fecha_inicio_servicio, horas_minimas, estado_reporte, estado_jornada, token_report, fecha_registro
    ) VALUES (
      ${idC4}, 52, 8, CURRENT_DATE, 1, 'HORA',
      NOW() - INTERVAL '2 hours', 8, 'JORNADA_EN_CURSO', 'JORNADA_EN_CURSO', 'REP-QA1206-C4-1', NOW()
    ) RETURNING id_reporte_avance
  `);
  const idRepC4 = Number(repAbiertaC4[0].id_reporte_avance);

  // 4.1 Intentar cierre con jornada abierta -> DEBE retornar 409 JORNADAS_ABIERTAS
  const cierreBloq = await callDevApi('POST', `/api/proyectos/${idC4}/cerrar-operacion`, {
    token: tokens.jorgeAdmin,
    body: {
      id_user: 3,
      fecha_desmovilizacion: '2026-11-30',
      observacion: 'Intento de cierre con jornada abierta'
    }
  });
  assert(cierreBloq.status === 409, `Caso 4.1 esperaba HTTP 409, obtuvo ${cierreBloq.status}: ${JSON.stringify(cierreBloq)}`);
  assert(cierreBloq.json?.codigo === 'JORNADAS_ABIERTAS', `Caso 4.1 código esperaba JORNADAS_ABIERTAS, obtuvo ${cierreBloq.json?.codigo}`);

  // 4.2 Cerrar la jornada y volver a invocar cerrar-operacion -> DEBE retornar 200 OK y pasar a Estado 6
  await runSqlExec(`
    UPDATE sch_leangsp.tedp_reporte_avance
    SET estado_reporte = 'VALIDADO_ANALISTA',
        estado_jornada = 'CONCLUIDO',
        fecha_termino_servicio = NOW(),
        horas_operadas = 8,
        horas_facturables = 8,
        horas_colacion = 1,
        id_user_validador = 65,
        fecha_validacion = NOW(),
        codigo_validacion_fes = 'FES-QA1206-C4D1'
    WHERE id_reporte_avance = ${idRepC4};
  `);

  const cierreOk1 = await callDevApi('POST', `/api/proyectos/${idC4}/cerrar-operacion`, {
    token: tokens.jorgeAdmin,
    body: {
      id_user: 3,
      fecha_desmovilizacion: '2026-11-30',
      observacion: 'Desmovilización conforme Caso Testigo 4 (Primer Cierre)'
    }
  });
  assert(cierreOk1.status === 200, `Caso 4.2 esperaba HTTP 200, obtuvo ${cierreOk1.status}: ${JSON.stringify(cierreOk1)}`);

  const bdC4PostCierre1 = await runSqlJson(`
    SELECT p.id_proyecto_estado,
           p.json_field->'ejecucion_v1'->'cierre_operativo' AS cierre_operativo,
           (SELECT estado_real FROM sch_leangsp.tpry_rel_equipo WHERE id_proyecto = p.id_proyecto AND id_equipo = 52 LIMIT 1) AS rel_eq_estado,
           (SELECT estado FROM sch_leangsp.tequ_equipo WHERE id_equipo = 52) AS eq_estado,
           (SELECT estado_trayecto FROM sch_leangsp.tequ_log_desplazamiento WHERE token_viaje = '${tokenRetC4}') AS viaje_estado
    FROM sch_leangsp.tpry_proyecto p WHERE p.id_proyecto = ${idC4}
  `);
  assert(Number(bdC4PostCierre1[0].id_proyecto_estado) === 6, `Caso 4.2 estado esperaba 6, obtuvo ${bdC4PostCierre1[0].id_proyecto_estado}`);
  assert(bdC4PostCierre1[0].cierre_operativo?.cerrado === true, `Caso 4.2 cierre_operativo.cerrado debía ser true`);
  assert(bdC4PostCierre1[0].rel_eq_estado === 'FINALIZADO', `Caso 4.2 rel_eq_estado debía ser FINALIZADO, obtuvo ${bdC4PostCierre1[0].rel_eq_estado}`);
  assert(bdC4PostCierre1[0].eq_estado === 'DISPONIBLE', `Caso 4.2 tequ_equipo 52 debía ser DISPONIBLE, obtuvo ${bdC4PostCierre1[0].eq_estado}`);
  assert(bdC4PostCierre1[0].viaje_estado === 'FINALIZADO', `Caso 4.2 viaje pendiente debía ser FINALIZADO, obtuvo ${bdC4PostCierre1[0].viaje_estado}`);

  // 4.3 Pruebas de reabrir-operacion: 403 Operador -> 400 Motivo Corto -> 200 Admin
  const reabrir403 = await callDevApi('POST', `/api/proyectos/${idC4}/reabrir-operacion`, {
    token: tokens.danielOperador,
    body: { id_user: 8, motivo: 'Intento de reapertura por operador sin permiso' }
  });
  assert(reabrir403.status === 403, `Caso 4.3a esperaba 403 Forbidden, obtuvo ${reabrir403.status}`);

  const reabrir400 = await callDevApi('POST', `/api/proyectos/${idC4}/reabrir-operacion`, {
    token: tokens.jorgeAdmin,
    body: { id_user: 3, motivo: 'corto' }
  });
  assert(reabrir400.status === 400, `Caso 4.3b esperaba 400 Bad Request, obtuvo ${reabrir400.status}`);

  const reabrir200 = await callDevApi('POST', `/api/proyectos/${idC4}/reabrir-operacion`, {
    token: tokens.jorgeAdmin,
    body: { id_user: 3, motivo: 'Reapertura excepcional por extensión de faena solicitada por mandante QA-REQ1206' }
  });
  assert(reabrir200.status === 200, `Caso 4.3c esperaba 200 OK, obtuvo ${reabrir200.status}: ${JSON.stringify(reabrir200)}`);

  const bdC4PostReabrir = await runSqlJson(`
    SELECT p.id_proyecto_estado,
           p.json_field->'ejecucion_v1'->'cierre_operativo' AS cierre_operativo,
           p.json_field->'ejecucion_v1'->'historial_reaperturas' AS historial_reaperturas,
           (SELECT estado_real FROM sch_leangsp.tpry_rel_equipo WHERE id_proyecto = p.id_proyecto AND id_equipo = 52 LIMIT 1) AS rel_eq_estado
    FROM sch_leangsp.tpry_proyecto p WHERE p.id_proyecto = ${idC4}
  `);
  assert(Number(bdC4PostReabrir[0].id_proyecto_estado) === 5, `Caso 4.3c debía volver a Estado 5, obtuvo ${bdC4PostReabrir[0].id_proyecto_estado}`);
  assert(bdC4PostReabrir[0].cierre_operativo?.cerrado === false, `Caso 4.3c cierre_operativo.cerrado debía quedar false`);
  assert(Array.isArray(bdC4PostReabrir[0].historial_reaperturas) && bdC4PostReabrir[0].historial_reaperturas.length === 1, `Caso 4.3c debía registrar 1 reapertura`);
  assert(bdC4PostReabrir[0].rel_eq_estado === 'PROGRAMADO', `Caso 4.3c rel_eq_estado debía volver a PROGRAMADO`);

  // 4.4 Segundo cierre definitivo para dejar Caso Testigo 4 vivo en Estado 6 con traza completa
  const cierreOkFinal = await callDevApi('POST', `/api/proyectos/${idC4}/cerrar-operacion`, {
    token: tokens.jorgeAdmin,
    body: {
      id_user: 3,
      fecha_desmovilizacion: '2026-11-30',
      observacion: 'Cierre operativo definitivo post-reapertura QA-REQ1206'
    }
  });
  assert(cierreOkFinal.status === 200, `Caso 4.4 cierre final esperaba 200, obtuvo ${cierreOkFinal.status}`);

  const bdC4Final = await runSqlJson(`
    SELECT p.id_proyecto, p.codi_proyecto, p.id_proyecto_estado,
           p.json_field->'ejecucion_v1'->'cierre_operativo' AS cierre_operativo,
           p.json_field->'ejecucion_v1'->'historial_reaperturas' AS historial_reaperturas,
           (SELECT estado_real FROM sch_leangsp.tpry_rel_equipo WHERE id_proyecto = p.id_proyecto AND id_equipo = 52 LIMIT 1) AS rel_eq_estado,
           (SELECT estado FROM sch_leangsp.tequ_equipo WHERE id_equipo = 52) AS eq_estado
    FROM sch_leangsp.tpry_proyecto p WHERE p.id_proyecto = ${idC4}
  `);
  assert(Number(bdC4Final[0].id_proyecto_estado) === 6, `Caso 4.4 estado final debía quedar en 6`);
  assert(bdC4Final[0].cierre_operativo?.cerrado === true, `Caso 4.4 cierre_operativo.cerrado debía quedar true`);

  evidencia.casos.caso4 = {
    id_proyecto: idC4,
    codi_proyecto: codC4,
    id_reporte_jornada_test: idRepC4,
    token_viaje_pendiente: tokenRetC4,
    paso_4_1_bloqueo_409: { status: cierreBloq.status, codigo: cierreBloq.json?.codigo, jornadas_abiertas: cierreBloq.json?.jornadas_abiertas?.length },
    paso_4_2_primer_cierre_200: { status: cierreOk1.status, bd: bdC4PostCierre1[0] },
    paso_4_3_reapertura_403_operador: { status: reabrir403.status },
    paso_4_3_reapertura_400_motivo_corto: { status: reabrir400.status },
    paso_4_3_reapertura_200_admin: { status: reabrir200.status, bd: bdC4PostReabrir[0] },
    paso_4_4_cierre_final_200: { status: cierreOkFinal.status, bd_final: bdC4Final[0] },
    veredicto: 'PASA'
  };
  console.log(`CASO 4 PASA: OT ${idC4} (${codC4}) -> 409 bloqueado, cierre 200 -> Est 6 + equipo 52 DISPONIBLE, reapertura 403/400/200 -> Est 5, cierre definitivo -> Est 6.`);

  // Guardar JSON con toda la evidencia y tokens de sesion UI para Puppeteer (sin persistir tokens en MD final)
  evidencia.ui_admin_token_dev = tokens.jorgeAdmin;
  fs.writeFileSync(EVIDENCIA_JSON_PATH, JSON.stringify(evidencia, null, 2), 'utf8');
  console.log(`\nEvidencia cruda guardada en: ${EVIDENCIA_JSON_PATH}`);

  ssh.dispose();
  console.log('=== SUITE E2E API + CAJA BLANCA COMPLETADA 100% PASA ===');
}

main().catch(err => {
  console.error('ERROR EN CERTIFICACIÓN E2E:', err);
  ssh.dispose();
  process.exit(1);
});
