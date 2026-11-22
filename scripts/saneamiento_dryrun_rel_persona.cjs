// DRY-RUN SANEAMIENTO tpry_rel_persona.id_equipo  (SOLO LECTURA - NO ESCRIBE NADA EN BD)
// Reglas acordadas con usuario (2026-11-21):
//  R1 Manda el Report Diario (lo ejecutado) sobre la OT.
//  R2 OT vigente (max version) leida desde el PDF: patente <-> operador/chofer.
//  R3 Riggers: "ambos casos" -> vinculado si hay evidencia (report id_user_rigger / OT); si no, NULL = personal de faena.
//  R4 JSON solo como ultimo recurso y marcado como baja confianza. Sin reglas de adivinanza.
const { NodeSSH } = require('../ejecucion/backend_remoto/node_modules/node-ssh');
const fs = require('fs');
const path = require('path');
const ssh = new NodeSSH();
const OUT = path.join(__dirname, '..', 'saneamiento_prod');
if (!fs.existsSync(OUT)) fs.mkdirSync(OUT);

async function q(sqlText) {
  await ssh.execCommand(`cat << 'EOF' > /tmp/dr.sql\nSET search_path TO sch_leangsp_prod;\n\\pset tuples_only on\n\\pset format unaligned\n${sqlText}\nEOF`);
  const r = await ssh.execCommand('su - postgres -c "psql -d postgres -q -f /tmp/dr.sql"');
  if (r.stderr && /ERROR/.test(r.stderr)) throw new Error(r.stderr);
  const s = r.stdout, a = s.indexOf('['), b = s.lastIndexOf(']');
  if (a < 0 || b < 0) return [];
  return JSON.parse(s.substring(a, b + 1));
}
const normRut = s => String(s || '').replace(/[^0-9kK]/g, '').toUpperCase();
const normPat = s => String(s || '').replace(/[^0-9A-Za-z]/g, '').toUpperCase();
const normTxt = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z ]/g, ' ').replace(/\s+/g, ' ').trim();
const esRigger = r => /RIGGER|SENALERO|SEÑALERO/i.test(r || '');
const esEspecialista = r => /ESPECIALISTA|SUPERVISOR|PREVENCION/i.test(r || '');

// Parte una tabla de pdftotext -layout en bloques por fila (celdas multilinea centradas verticalmente)
function bloques(lines, hIdx, end) {
  const rowIdx = [];
  for (let i = hIdx + 1; i < end; i++) if (/^\s{0,6}\d{1,2}\s{2,}\S/.test(lines[i])) rowIdx.push(i);
  return rowIdx.map((ri, k) => ({
    ri,
    a: k === 0 ? hIdx + 1 : Math.floor((rowIdx[k - 1] + ri) / 2) + 1,
    b: k === rowIdx.length - 1 ? end - 1 : Math.floor((ri + rowIdx[k + 1]) / 2)
  }));
}
function parseOT(text) {
  const lines = text.split('\n');
  const secFlota = lines.findIndex(l => /FLOTA\s*&\s*CONVOY/i.test(l));
  const secTrip = lines.findIndex(l => /DOTACI[OÓ]N HUMANA/i.test(l));
  const secNext = lines.findIndex((l, i) => i > secTrip && /^\s*5\.\s/.test(l));
  // --- Flota ---
  const flota = [];
  const hIdx = lines.findIndex((l, i) => i > secFlota && /PATENTE/i.test(l) && /OPERADOR/i.test(l));
  if (hIdx >= 0) {
    const h = lines[hIdx];
    const cPat = h.search(/PATENTE/i), cSeg = h.search(/SEGMENTO/i), cOp = h.search(/OPERADOR/i);
    const end = secTrip > hIdx ? secTrip : lines.length;
    for (const bl of bloques(lines, hIdx, end)) {
      const row = lines[bl.ri] || '';
      let op = '', seg = '';
      for (let i = bl.a; i <= bl.b; i++) { const L = lines[i] || ''; seg += ' ' + L.substring(cSeg - 1, cOp - 1); op += ' ' + L.substring(cOp - 2); }
      flota.push({ patente_txt: row.substring(cPat - 2, cSeg - 1).replace(/\s+/g, ' ').trim(), segmento: seg.replace(/\s+/g, ' ').trim(), operador_txt: op.replace(/\s+/g, ' ').trim() });
    }
  }
  // --- Tripulacion ---
  const trip = [];
  const tIdx = lines.findIndex((l, i) => i > secTrip && /NOMBRE COMPLETO/i.test(l) && /RUT/i.test(l));
  if (secTrip >= 0 && tIdx >= 0) {
    const h = lines[tIdx];
    const cNom = h.search(/NOMBRE/i), cRut = h.search(/\bRUT\b/i), cRol = h.search(/ROL/i), cCon = h.search(/CONTACTO/i);
    const end = secNext > tIdx ? secNext : lines.length;
    for (const bl of bloques(lines, tIdx, end)) {
      let nom = '', rol = '';
      for (let i = bl.a; i <= bl.b; i++) { const L = lines[i] || ''; nom += ' ' + L.substring(cNom - 2, cRut - 1); rol += ' ' + L.substring(cRol - 2, cCon > 0 ? cCon - 1 : undefined); }
      const rutTxt = (lines[bl.ri] || '').substring(cRut - 2, cRol - 1).trim();
      trip.push({ nombre: nom.replace(/^\s*\d{1,2}\s+/, '').replace(/\s+/g, ' ').trim(), rut: /N\/A/i.test(rutTxt) ? '' : normRut(rutTxt), rol: rol.replace(/\s+/g, ' ').trim() });
    }
  }
  return { flota, trip };
}

(async () => {
  await ssh.connect({ host: '138.255.103.18', username: 'root', password: process.env.SSH_PASSWORD || 'lgbl2025.', port: 1295 });

  const relPer = await q(`SELECT json_agg(t) FROM (SELECT rp.id_rel_persona, rp.id_proyecto, rp.id_user, rp.rol_asignado, rp.id_equipo, rp.estado_real, rp.orden_turno, rp.fecha_plan_ini::date fpi, rp.fecha_plan_fin::date fpf FROM tpry_rel_persona rp ORDER BY 2,1) t;`);
  const relEq = await q(`SELECT json_agg(t) FROM (SELECT re.id_proyecto, re.id_equipo, re.rol_equipo, re.seccion_asignacion, e.patente FROM tpry_rel_equipo re LEFT JOIN tequ_equipo e ON e.id_equipo=re.id_equipo) t;`);
  const equipos = await q(`SELECT json_agg(t) FROM (SELECT id_equipo, patente FROM tequ_equipo) t;`);
  const users = await q(`SELECT json_agg(t) FROM (SELECT id_user, rut, name_frst, apellido_pat, apellido_mat FROM tsec_users) t;`);
  const reps = await q(`SELECT json_agg(t) FROM (SELECT id_proyecto, id_equipo, id_user_operador, id_user_rigger, fecha_reporte, estado_reporte FROM tedp_reporte_avance) t;`);
  const proys = await q(`SELECT json_agg(t) FROM (SELECT p.id_proyecto, p.codi_proyecto, p.nombre_proyecto,
      p.json_field->'crm_v1'->'lineas_servicio' lineas, p.json_field->'ejecucion_v1'->'tripulacion_asignada' trip,
      p.json_field->'ejecucion_v1'->'equipos_extra' extra, p.json_field->'ejecucion_v1'->>'operador_id' ej_op, p.json_field->'ejecucion_v1'->>'equipo_id' ej_eq,
      (SELECT v FROM jsonb_array_elements(p.json_field->'ejecucion_v1'->'ot_versiones') v ORDER BY (v->>'version')::int DESC LIMIT 1) ot
    FROM tpry_proyecto p) t;`);

  // Rutas de PDF de OT vigente
  const otRows = proys.filter(p => p.ot && p.ot.id_doc);
  const docIds = otRows.map(p => Number(p.ot.id_doc)).filter(Boolean);
  const files = await q(`SELECT json_agg(t) FROM (SELECT id_doc, path_doc, name_doc_interno FROM tfmg_file WHERE id_doc IN (${docIds.join(',') || 0})) t;`);
  const fileByDoc = new Map(files.map(f => [Number(f.id_doc), `/u05/LeanDocs/${f.path_doc}/${f.name_doc_interno}`]));
  const list = otRows.map(p => `${p.id_proyecto}|${fileByDoc.get(Number(p.ot.id_doc)) || ''}`).join('\n');
  await ssh.execCommand(`cat << 'EOF' > /tmp/ot_list.txt\n${list}\nEOF`);
  const dump = await ssh.execCommand(`while IFS='|' read pid f; do echo "@@@OT $pid $f"; if [ -f "$f" ]; then pdftotext -layout "$f" - 2>/dev/null; else echo "@@@MISSING"; fi; done < /tmp/ot_list.txt`);
  ssh.dispose();

  const otText = new Map();
  dump.stdout.split('@@@OT ').slice(1).forEach(chunk => {
    const nl = chunk.indexOf('\n');
    const [pid, f] = chunk.substring(0, nl).split(' ');
    otText.set(Number(pid), { file: f, text: chunk.substring(nl + 1), missing: chunk.includes('@@@MISSING') });
  });
  fs.writeFileSync(path.join(OUT, 'ot_textos_raw.txt'), dump.stdout);

  const eqByPat = new Map(equipos.map(e => [normPat(e.patente), Number(e.id_equipo)]));
  const patById = new Map(equipos.map(e => [Number(e.id_equipo), e.patente]));
  const userByRut = new Map(users.filter(u => u.rut).map(u => [normRut(u.rut), u]));
  const userById = new Map(users.map(u => [Number(u.id_user), u]));
  const fullName = u => u ? `${u.name_frst || ''} ${u.apellido_pat || ''} ${u.apellido_mat || ''}`.replace(/\s+/g, ' ').trim() : '';
  const nameInText = (u, txt) => {
    if (!u) return false;
    const T = ' ' + normTxt(txt) + ' ';
    const f = normTxt(u.name_frst).split(' ')[0], a = normTxt(u.apellido_pat).split(' ')[0];
    return f && a && T.includes(' ' + f + ' ') && T.includes(' ' + a + ' ');
  };

  // Parse OTs
  const otParsed = new Map();
  for (const [pid, o] of otText) {
    if (o.missing) { otParsed.set(pid, { missing: true, file: o.file }); continue; }
    const p = parseOT(o.text);
    p.file = o.file;
    p.flota.forEach(fl => {
      const n = normPat(fl.patente_txt);
      let id = eqByPat.get(n) || null;
      if (!id && n) { // contencion: patente conocida mas larga contenida en el texto
        let best = null;
        for (const [k, v] of eqByPat) if (k && k.length >= 4 && n.includes(k) && (!best || k.length > best[0].length)) best = [k, v];
        id = best ? best[1] : null;
      }
      fl.id_equipo = id;
    });
    const usuariosProyecto = relPer.filter(r => Number(r.id_proyecto) === pid).map(r => userById.get(Number(r.id_user))).filter(Boolean);
    p.trip.forEach(t => {
      let u = t.rut ? userByRut.get(t.rut) : null;
      if (!u) { const c = usuariosProyecto.filter(x => nameInText(x, t.nombre)); if (c.length === 1) u = c[0]; }
      if (!u) { const c = users.filter(x => nameInText(x, t.nombre)); if (c.length === 1) u = c[0]; else if (c.length > 1) t.ambiguo = c.length; }
      t.id_user = u ? Number(u.id_user) : null;
    });
    otParsed.set(pid, p);
  }

  const relEqByProj = new Map();
  relEq.forEach(r => { const k = Number(r.id_proyecto); if (!relEqByProj.has(k)) relEqByProj.set(k, []); relEqByProj.get(k).push(r); });
  const proyById = new Map(proys.map(p => [Number(p.id_proyecto), p]));

  const rows = [];
  for (const rp of relPer) {
    const pid = Number(rp.id_proyecto), uid = Number(rp.id_user);
    const pr = proyById.get(pid) || {};
    const u = userById.get(uid);
    const eqsProj = (relEqByProj.get(pid) || []).map(e => Number(e.id_equipo));
    const rig = esRigger(rp.rol_asignado);
    const esp = esEspecialista(rp.rol_asignado);

    // R1 Report
    const repEq = [...new Set(reps.filter(r => Number(r.id_proyecto) === pid && r.id_equipo &&
      (rig ? Number(r.id_user_rigger) === uid : Number(r.id_user_operador) === uid)).map(r => Number(r.id_equipo)))];
    // R2 OT
    const ot = otParsed.get(pid);
    let otEq = [];
    let otEnTrip = false;
    if (ot && !ot.missing) {
      otEq = [...new Set(ot.flota.filter(fl => nameInText(u, fl.operador_txt)).map(fl => fl.id_equipo).filter(Boolean))];
      otEnTrip = ot.trip.some(t => t.id_user === uid);
    }
    // R4 JSON (baja confianza)
    const jsonEq = new Set();
    (pr.lineas || []).forEach(l => {
      if (Number(l.operador_asignado_id) === uid && l.equipo_asignado_id) jsonEq.add(Number(l.equipo_asignado_id));
      (l.turnos_operadores || []).forEach(t => { if (Number(t.operador_id) === uid && (l.equipo_asignado_id)) jsonEq.add(Number(l.equipo_asignado_id)); });
    });
    (pr.trip || []).forEach(t => { if (Number(t.id_user) === uid && t.equipo_asignado_id) jsonEq.add(Number(t.equipo_asignado_id)); });
    (pr.extra || []).forEach(x => { if (x && Number(x.chofer_id) === uid && x.id_equipo) jsonEq.add(Number(x.id_equipo)); });
    if (Number(pr.ej_op) === uid && Number(pr.ej_eq)) jsonEq.add(Number(pr.ej_eq));
    const jEq = [...jsonEq];

    let propuesto = null, fuente = '', estado = '', nota = [];
    if (repEq.length === 1) { propuesto = repEq[0]; fuente = 'REPORT'; }
    else if (repEq.length > 1) { fuente = 'REPORT'; estado = 'MULTI_EQUIPO_REPORT'; nota.push('report con varios equipos: ' + repEq.map(e => patById.get(e)).join('/')); }
    else if (otEq.length === 1) { propuesto = otEq[0]; fuente = 'OT_PDF'; }
    else if (otEq.length > 1) { fuente = 'OT_PDF'; estado = 'MULTI_EQUIPO_OT'; nota.push('OT con varios equipos: ' + otEq.map(e => patById.get(e)).join('/')); }
    else if (jEq.length === 1) { propuesto = jEq[0]; fuente = 'JSON_BAJA_CONFIANZA'; }
    else if (jEq.length > 1) { fuente = 'JSON'; estado = 'MULTI_EQUIPO_JSON'; }

    if (!estado) {
      if (propuesto == null) estado = (rig || esp) ? 'FAENA_SIN_EQUIPO (NULL valido)' : 'SIN_EVIDENCIA';
      else if (!eqsProj.includes(propuesto)) estado = 'EQUIPO_NO_ESTA_EN_REL_EQUIPO';
      else estado = fuente === 'JSON_BAJA_CONFIANZA' ? 'REVISAR_JSON' : 'OK';
    }
    if (repEq.length === 1 && otEq.length === 1 && repEq[0] !== otEq[0]) nota.push(`CONFLICTO OT=${patById.get(otEq[0])} vs REPORT=${patById.get(repEq[0])} -> manda REPORT`);
    if (ot && !ot.missing && !otEnTrip) nota.push('persona NO figura en tripulacion de OT vigente');
    if (ot && ot.missing) nota.push('PDF OT no encontrado en disco');
    if (rp.id_equipo != null && propuesto != null && Number(rp.id_equipo) !== propuesto) nota.push(`ya tiene id_equipo=${patById.get(Number(rp.id_equipo))} distinto`);

    rows.push({
      id_rel_persona: rp.id_rel_persona, id_proyecto: pid, codi: pr.codi_proyecto, id_user: uid, persona: fullName(u), rol: rp.rol_asignado,
      estado_real: rp.estado_real, id_equipo_actual: rp.id_equipo, propuesto, patente_propuesta: propuesto ? patById.get(propuesto) : '',
      fuente, estado, report_eq: repEq.map(e => patById.get(e)).join('/'), ot_eq: otEq.map(e => patById.get(e)).join('/'),
      json_eq: jEq.map(e => patById.get(e)).join('/'), ot_version: pr.ot ? pr.ot.version : '', nota: nota.join(' | ')
    });
  }

  // Proyectos con OT pero sin rel_persona (decision cliente)
  const sinRel = proys.filter(p => p.ot && !relPer.some(r => Number(r.id_proyecto) === Number(p.id_proyecto))).map(p => {
    const o = otParsed.get(Number(p.id_proyecto)) || {};
    return { id_proyecto: p.id_proyecto, codi: p.codi_proyecto, nombre: p.nombre_proyecto, ot_version: p.ot.version,
      flota_ot: (o.flota || []).map(f => `${f.patente_txt}:${f.operador_txt.substring(0, 50)}`).join(' || '),
      tripulacion_ot: (o.trip || []).map(t => `${t.nombre} (${t.rol})${t.id_user ? '' : ' [RUT sin usuario]'}`).join(' || ') };
  });

  // Calidad del parser
  const parserQA = [...otParsed.entries()].map(([pid, o]) => ({ id_proyecto: pid, missing: !!o.missing, flota: o.flota ? o.flota.length : 0,
    flota_sin_equipo: o.flota ? o.flota.filter(f => !f.id_equipo).map(f => f.patente_txt).join('/') : '', trip: o.trip ? o.trip.length : 0,
    trip_sin_user: o.trip ? o.trip.filter(t => !t.id_user).map(t => t.nombre).join('/') : '' }));

  const csv = (arr) => { if (!arr.length) return ''; const k = Object.keys(arr[0]); return [k.join(';'), ...arr.map(r => k.map(x => String(r[x] ?? '').replace(/;/g, ',').replace(/\n/g, ' ')).join(';'))].join('\n'); };
  fs.writeFileSync(path.join(OUT, 'dryrun_rel_persona.csv'), '\ufeff' + csv(rows));
  fs.writeFileSync(path.join(OUT, 'proyectos_ot_sin_rel_persona.csv'), '\ufeff' + csv(sinRel));
  fs.writeFileSync(path.join(OUT, 'parser_ot_qa.csv'), '\ufeff' + csv(parserQA));
  fs.writeFileSync(path.join(OUT, 'dryrun_rel_persona.json'), JSON.stringify({ generado: new Date().toISOString(), rows, sinRel, parserQA }, null, 2));

  const cnt = {}; rows.forEach(r => { cnt[r.estado] = (cnt[r.estado] || 0) + 1; });
  const cf = {}; rows.forEach(r => { cf[r.fuente || '-'] = (cf[r.fuente || '-'] || 0) + 1; });
  console.log('TOTAL filas rel_persona:', rows.length);
  console.log('Por estado:', cnt);
  console.log('Por fuente:', cf);
  console.log('Conflictos OT vs REPORT:', rows.filter(r => r.nota.includes('CONFLICTO')).length);
  console.log('No figuran en tripulacion OT vigente:', rows.filter(r => r.nota.includes('NO figura')).length);
  console.log('PDF OT procesados:', otParsed.size, ' faltantes:', parserQA.filter(p => p.missing).length,
    ' con flota=0:', parserQA.filter(p => !p.missing && p.flota === 0).length,
    ' patentes no reconocidas:', parserQA.filter(p => p.flota_sin_equipo).length,
    ' RUT sin usuario:', parserQA.filter(p => p.trip_sin_user).length);
})().catch(e => { console.error(e); process.exit(1); });
