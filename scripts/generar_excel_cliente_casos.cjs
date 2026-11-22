// Genera Excel para cliente: casos de asignacion equipo/persona a resolver (SOLO LECTURA PROD)
const ExcelJS = require('C:/Users/sgaja/.gemini/antigravity/brain/ea81152c-5c67-45db-8ea8-9c3b680d9e03/scratch/xl/node_modules/exceljs');
const { NodeSSH } = require('../ejecucion/backend_remoto/node_modules/node-ssh');
const fs = require('fs');
const path = require('path');
const ssh = new NodeSSH();
const OUT = path.join(__dirname, '..', 'saneamiento_prod');
const d = JSON.parse(fs.readFileSync(path.join(OUT, 'dryrun_rel_persona.json'), 'utf8'));

async function q(sqlText) {
  await ssh.execCommand(`cat << 'EOF' > /tmp/inf.sql\nSET search_path TO sch_leangsp_prod;\n\\pset tuples_only on\n\\pset format unaligned\n${sqlText}\nEOF`);
  const r = await ssh.execCommand('su - postgres -c "psql -d postgres -q -f /tmp/inf.sql"');
  const s = r.stdout, a = s.indexOf('['), b = s.lastIndexOf(']');
  return a < 0 ? [] : JSON.parse(s.substring(a, b + 1));
}
const fmt = x => { if (!x) return ''; const m = String(x).match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}-${m[2]}-${m[1]}` : String(x); };
const cap = s => String(s || '').replace(/\s+/g, ' ').trim();

(async () => {
  await ssh.connect({ host: '138.255.103.18', username: 'root', password: process.env.SSH_PASSWORD || 'lgbl2025.', port: 1295 });
  const proys = await q(`SELECT json_agg(t) FROM (SELECT p.id_proyecto, p.codi_proyecto, p.nombre_proyecto, COALESCE(e.razon_social, e.name_empresa, 'Interno') cliente,
     s.nombre_estado estado, p.json_field->'liquidacion_v1'->>'estado_financiero' fin,
     (SELECT v FROM jsonb_array_elements(p.json_field->'ejecucion_v1'->'ot_versiones') v ORDER BY (v->>'version')::int DESC LIMIT 1) ot
     FROM tpry_proyecto p LEFT JOIN tpar_empresas e ON e.id_empresa=p.id_empresa_cliente LEFT JOIN tpry_estado s ON s.id_proyecto_estado=p.id_proyecto_estado) t;`);
  const reps = await q(`SELECT json_agg(t) FROM (SELECT r.id_proyecto, r.id_user_operador, r.id_user_rigger, r.fecha_reporte, eq.patente,
     trim(coalesce(uo.name_frst,'')||' '||coalesce(uo.apellido_pat,'')) operador, trim(coalesce(ur.name_frst,'')||' '||coalesce(ur.apellido_pat,'')) rigger
     FROM tedp_reporte_avance r LEFT JOIN tequ_equipo eq ON eq.id_equipo=r.id_equipo LEFT JOIN tsec_users uo ON uo.id_user=r.id_user_operador LEFT JOIN tsec_users ur ON ur.id_user=r.id_user_rigger ORDER BY r.fecha_reporte) t;`);
  const relEq = await q(`SELECT json_agg(t) FROM (SELECT re.id_proyecto, eq.patente FROM tpry_rel_equipo re LEFT JOIN tequ_equipo eq ON eq.id_equipo=re.id_equipo) t;`);
  ssh.dispose();

  const P = new Map(proys.map(p => [Number(p.id_proyecto), p]));
  const pr = id => P.get(Number(id)) || {};
  const eqsOf = id => relEq.filter(r => Number(r.id_proyecto) === Number(id)).map(r => r.patente).join(', ') || 'Ninguno';
  const dePersona = r => x => Number(x.id_user_operador) === Number(r.id_user) || Number(x.id_user_rigger) === Number(r.id_user);
  const repTxt = (id, filtro) => {
    const rs = reps.filter(r => Number(r.id_proyecto) === Number(id)).filter(filtro || (() => true));
    if (!rs.length) return 'Sin Reports';
    // agrupar dias consecutivos por patente+operador
    const grupos = [];
    rs.forEach(r => {
      const k = `${r.patente || '?'}|${cap(r.operador)}|${cap(r.rigger)}`;
      const g = grupos[grupos.length - 1];
      if (g && g.k === k) { g.fin = r.fecha_reporte; g.n++; } else grupos.push({ k, ini: r.fecha_reporte, fin: r.fecha_reporte, n: 1, r });
    });
    return grupos.map(g => `${fmt(g.ini)}${g.n > 1 ? ' al ' + fmt(g.fin) + ` (${g.n} reports)` : ''}: ${g.r.patente || 'sin equipo'} · Operador: ${cap(g.r.operador) || '-'}${cap(g.r.rigger) ? ' · Rigger: ' + cap(g.r.rigger) : ''}`).join('\n');
  };
  const otVer = id => pr(id).ot ? `V${pr(id).ot.version}` : 'Sin OT';
  const otFecha = id => pr(id).ot ? fmt(pr(id).ot.fecha) : '';
  const otArch = id => pr(id).ot ? pr(id).ot.nombre_archivo : '';

  const rows = d.rows;
  const conflictos = rows.filter(r => r.nota.includes('CONFLICTO'));
  const multi = rows.filter(r => /MULTI_EQUIPO/.test(r.estado));
  const json = rows.filter(r => r.estado === 'REVISAR_JSON');
  const sinEv = rows.filter(r => r.estado === 'SIN_EVIDENCIA' && r.id_equipo_actual == null);
  const manual = rows.filter(r => r.id_equipo_actual != null);
  const faena = rows.filter(r => /FAENA_SIN_EQUIPO/.test(r.estado));
  const ok = rows.filter(r => r.estado === 'OK');

  // ---------- Estilos ----------
  const AZUL = 'FF1F3864', AZUL_CLARO = 'FFD9E2F3', AMARILLO = 'FFFFF2CC', GRIS = 'FFF2F2F2', ROJO = 'FFC00000';
  const borde = { top: { style: 'thin', color: { argb: 'FFBFBFBF' } }, left: { style: 'thin', color: { argb: 'FFBFBFBF' } }, bottom: { style: 'thin', color: { argb: 'FFBFBFBF' } }, right: { style: 'thin', color: { argb: 'FFBFBFBF' } } };
  const wb = new ExcelJS.Workbook();
  wb.creator = 'LeanGlobal'; wb.created = new Date();

  function hoja(nombre, titulo, situacion, opciones, cols, data, decision) {
    const ws = wb.addWorksheet(nombre, { views: [{ state: 'frozen', ySplit: 6 }], properties: { tabColor: { argb: AZUL } } });
    const nCols = cols.length;
    ws.mergeCells(1, 1, 1, nCols); ws.getCell(1, 1).value = titulo;
    ws.getCell(1, 1).font = { bold: true, size: 14, color: { argb: 'FFFFFFFF' } };
    ws.getCell(1, 1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: AZUL } };
    ws.getRow(1).height = 24;
    ws.mergeCells(2, 1, 2, nCols); ws.getCell(2, 1).value = 'Situación: ' + situacion;
    ws.mergeCells(3, 1, 3, nCols); ws.getCell(3, 1).value = 'Opciones: ' + opciones;
    ws.mergeCells(4, 1, 4, nCols); ws.getCell(4, 1).value = 'Complete las columnas amarillas. La columna "Decisión" tiene lista desplegable.';
    [2, 3].forEach(r => { ws.getCell(r, 1).alignment = { wrapText: true, vertical: 'top' }; ws.getRow(r).height = 34; });
    ws.getCell(4, 1).font = { italic: true, color: { argb: ROJO } };
    const hdr = ws.getRow(6);
    cols.forEach((c, i) => {
      ws.getColumn(i + 1).width = c.w;
      const cell = hdr.getCell(i + 1);
      cell.value = c.h;
      cell.font = { bold: true, color: { argb: c.edit ? 'FF000000' : 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: c.edit ? 'FFFFD966' : AZUL } };
      cell.alignment = { wrapText: true, vertical: 'middle', horizontal: 'center' };
      cell.border = borde;
    });
    hdr.height = 32;
    data.forEach((dr, idx) => {
      const row = ws.getRow(7 + idx);
      cols.forEach((c, i) => {
        const cell = row.getCell(i + 1);
        cell.value = c.edit ? '' : (dr[c.k] ?? '');
        cell.alignment = { wrapText: true, vertical: 'top' };
        cell.border = borde;
        if (c.edit) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: AMARILLO } };
        else if (idx % 2) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: GRIS } };
        if (c.bold) cell.font = { bold: true };
        if (c.k === 'decision' && decision) cell.dataValidation = { type: 'list', allowBlank: true, formulae: ['"' + decision.join(',') + '"'], showErrorMessage: true, errorTitle: 'Opción no válida', error: 'Seleccione una opción de la lista.' };
      });
      const maxLines = Math.max(1, ...cols.map(c => String(dr[c.k] ?? '').split('\n').length + Math.floor(String(dr[c.k] ?? '').length / Math.max(10, c.w * 1.1))));
      row.height = Math.min(300, 15 * maxLines);
    });
    ws.autoFilter = { from: { row: 6, column: 1 }, to: { row: 6 + data.length, column: nCols } };
    ws.pageSetup = { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, paperSize: 9 };
    return ws;
  }
  const svc = r => ({ codigo: pr(r.id_proyecto).codi_proyecto, obra: cap(pr(r.id_proyecto).nombre_proyecto), cliente: pr(r.id_proyecto).cliente, estado: [pr(r.id_proyecto).estado, pr(r.id_proyecto).fin].filter(Boolean).join(' / ') });
  const C_SVC = [{ h: 'Caso', k: 'caso', w: 7, bold: true }, { h: 'Código servicio', k: 'codigo', w: 16 }, { h: 'Obra / Servicio', k: 'obra', w: 28 }, { h: 'Cliente', k: 'cliente', w: 24 }, { h: 'Estado servicio', k: 'estado', w: 16 }];
  const C_OT = [{ h: 'OT vigente', k: 'otv', w: 9 }, { h: 'Fecha OT', k: 'otf', w: 11 }, { h: 'Archivo OT', k: 'ota', w: 30 }];
  const C_DEC = [{ h: 'Decisión', k: 'decision', w: 14, edit: true }, { h: 'Equipo / detalle (si aplica)', k: 'detalle', w: 22, edit: true }, { h: 'Observaciones', k: 'obs', w: 30, edit: true }];

  // ---------- Resumen ----------
  const wsR = wb.addWorksheet('Resumen', { properties: { tabColor: { argb: ROJO } } });
  wsR.getColumn(1).width = 8; wsR.getColumn(2).width = 60; wsR.getColumn(3).width = 14; wsR.getColumn(4).width = 18; wsR.getColumn(5).width = 22;
  const put = (r, c, v, st = {}) => { const cell = wsR.getCell(r, c); cell.value = v; Object.assign(cell, st); return cell; };
  wsR.mergeCells('A1:E1'); put(1, 1, 'Informe de Casos a Resolver — Asignación de Equipos y Personal', { font: { bold: true, size: 16, color: { argb: 'FFFFFFFF' } }, fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: AZUL } } });
  wsR.getRow(1).height = 28;
  wsR.mergeCells('A2:E2'); put(2, 1, 'Plataforma de Gestión de Operaciones · Grúas San Pablo · Elaborado por LeanGlobal', { font: { italic: true } });
  put(3, 1, 'Fecha:', { font: { bold: true } }); put(3, 2, fmt(new Date().toISOString()) + ' · Ambiente: Producción');
  wsR.mergeCells('A5:E5'); put(5, 1, 'Contexto', { font: { bold: true, size: 12, color: { argb: AZUL } } });
  wsR.mergeCells('A6:E6'); put(6, 1, 'La nueva versión de la plataforma necesita saber, para cada servicio, qué persona opera qué equipo. El sistema conoce los equipos y las personas de cada servicio por separado, pero en la mayoría de los servicios ya creados no está registrada la relación entre ellos. Para reconstruirla sin suponer nada, revisamos todos los servicios contra las siguientes fuentes, en este orden de prioridad (definido por Grúas San Pablo):', { alignment: { wrapText: true, vertical: 'top' } });
  wsR.getRow(6).height = 62;
  [['1', 'Report Diario de Izaje firmado (lo ejecutado en terreno). ESTA FUENTE MANDA.'], ['2', 'Orden de Trabajo (OT) vigente: última versión del PDF emitido.'], ['3', 'Planificación comercial del servicio: solo referencia, siempre sujeta a confirmación.']].forEach((x, i) => { put(7 + i, 1, x[0], { alignment: { horizontal: 'center' }, font: { bold: true } }); wsR.mergeCells(7 + i, 2, 7 + i, 5); put(7 + i, 2, x[1]); });
  wsR.mergeCells('A11:E11'); put(11, 1, 'Mientras no se resuelvan estos casos, no se modificará ningún dato de los servicios involucrados.', { font: { bold: true, color: { argb: ROJO } } });

  put(13, 1, 'Resumen general', { font: { bold: true, size: 12, color: { argb: AZUL } } });
  const resumen = [['Asignaciones revisadas', rows.length], ['Resueltas automáticamente con evidencia (Report u OT), ver hoja "Anexo Resueltas"', ok.length], ['Requieren decisión de Grúas San Pablo (hojas B a F)', conflictos.length + multi.length + json.length + sinEv.length + manual.length], ['Riggers sin equipo, quedan como personal de faena (hoja G, solo confirmar)', faena.length], ['Servicios con OT emitida y sin personal registrado (hoja A)', d.sinRel.length], ['OT vigentes leídas desde PDF', d.parserQA.length]];
  resumen.forEach((x, i) => { wsR.mergeCells(14 + i, 1, 14 + i, 2); put(14 + i, 1, x[0], { border: borde }); put(14 + i, 3, x[1], { font: { bold: true }, alignment: { horizontal: 'center' }, border: borde }); });

  const r0 = 21;
  put(r0, 1, 'Índice de casos', { font: { bold: true, size: 12, color: { argb: AZUL } } });
  ['Hoja', 'Tema', 'Cantidad', 'Urgencia', 'Recomendación'].forEach((h, i) => put(r0 + 1, i + 1, h, { font: { bold: true, color: { argb: 'FFFFFFFF' } }, fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: AZUL } }, border: borde, alignment: { wrapText: true } }));
  const idx = [
    ['A', 'Servicios con OT emitida y sin personal registrado', d.sinRel.length + ' servicios', 'ALTA (hay servicios en faena)', 'Cargar desde OT los activos'],
    ['B', 'La OT emitida no coincide con el Report Diario', conflictos.length, 'ALTA (documento entregado)', 'Registrar Report y reemitir OT'],
    ['C', 'Una persona aparece en más de un equipo', multi.length, 'Media', 'Registrar todos los equipos'],
    ['D', 'Asignación respaldada solo por la planificación comercial', json.length, 'Media', 'Confirmar o corregir'],
    ['E', 'Personas sin evidencia de participación', sinEv.length, 'Media', 'Marcar como reemplazada'],
    ['F', 'Modificación manual reciente que contradice la OT', manual.length, 'ALTA', 'Definir y, si se mantiene, reemitir OT'],
    ['G', 'Riggers sin equipo (personal de faena)', faena.length, 'Baja', 'Confirmar']];
  idx.forEach((x, i) => x.forEach((v, j) => put(r0 + 2 + i, j + 1, v, { border: borde, alignment: { wrapText: true, vertical: 'top', horizontal: j === 0 || j === 2 ? 'center' : 'left' }, font: j === 3 && /ALTA/.test(v) ? { bold: true, color: { argb: ROJO } } : {} })));
  const rf = r0 + 11;
  put(rf, 1, 'Validación Grúas San Pablo', { font: { bold: true, size: 12, color: { argb: AZUL } } });
  ['Nombre:', 'Cargo:', 'Fecha:', 'Firma:'].forEach((x, i) => { put(rf + 1 + i, 1, x, { font: { bold: true } }); wsR.mergeCells(rf + 1 + i, 2, rf + 1 + i, 4); put(rf + 1 + i, 2, '', { fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: AMARILLO } }, border: borde }); });

  // ---------- A ----------
  hoja('A - OT sin personal', 'Caso A — Servicios con OT emitida y sin personal registrado',
    'Existe una OT emitida con flota y tripulación, pero el sistema no tiene personas asignadas al servicio. Si "Equipos en el sistema" dice "Ninguno", la aplicación móvil del operador no muestra la grúa.',
    '1 = Cargar personal y equipos desde la OT vigente (recomendado para servicios en faena o en desplazamiento) · 2 = Cerrar como histórico sin cargar datos · 3 = Cargar con otra asignación (indicar en "detalle").',
    [...C_SVC, ...C_OT, { h: 'Flota según OT (patente → operador/chofer)', k: 'flota', w: 36 }, { h: 'Tripulación según OT', k: 'trip', w: 36 }, { h: 'Equipos en el sistema', k: 'eqs', w: 16 }, { h: 'Reports Diarios', k: 'reps', w: 44 }, ...C_DEC],
    d.sinRel.map((s, i) => ({ caso: 'A.' + (i + 1), ...svc(s), otv: otVer(s.id_proyecto), otf: otFecha(s.id_proyecto), ota: otArch(s.id_proyecto),
      flota: (s.flota_ot || 'Sin flota').split(' || ').map(x => cap(x).replace(/\s*\(.*$/, '').replace(':', ' → ')).join('\n'),
      trip: (s.tripulacion_ot || 'Sin tripulación').split(' || ').map(x => cap(x).replace('[RUT sin usuario]', '(no registrado como usuario)')).join('\n'),
      eqs: eqsOf(s.id_proyecto), reps: repTxt(s.id_proyecto) })),
    ['1 - Cargar desde OT', '2 - Cerrar histórico', '3 - Otra asignación']);

  // ---------- B ----------
  hoja('B - OT vs Report', 'Caso B — La OT emitida no coincide con el Report Diario',
    'La OT entregada indica un equipo, pero el Report Diario firmado muestra que la persona operó otro. Según la regla acordada, el sistema registrará lo del Report; así, la OT en poder del mandante queda con un equipo distinto al ejecutado.',
    '1 = Registrar según Report y reemitir la OT (recomendado si se factura con esa OT) · 2 = Registrar según Report sin reemitir OT · 3 = Revisar el Report (si está equivocado se corrige y se aplica la OT).',
    [...C_SVC, { h: 'Persona', k: 'persona', w: 26, bold: true }, { h: 'Rol', k: 'rol', w: 18 }, { h: 'Equipo en OT vigente', k: 'oteq', w: 14 }, { h: 'Equipo en Report', k: 'repeq', w: 14, bold: true }, ...C_OT, { h: 'Reports de la persona', k: 'reps', w: 50 }, ...C_DEC],
    conflictos.map((r, i) => ({ caso: 'B.' + (i + 1), ...svc(r), persona: r.persona, rol: r.rol, oteq: r.ot_eq, repeq: r.report_eq, otv: otVer(r.id_proyecto), otf: otFecha(r.id_proyecto), ota: otArch(r.id_proyecto), reps: repTxt(r.id_proyecto, dePersona(r)) })),
    ['1 - Report y reemitir OT', '2 - Report sin reemitir', '3 - Revisar Report']);

  // ---------- C ----------
  hoja('C - Varios equipos', 'Caso C — Una persona aparece en más de un equipo',
    'La OT, los Reports o la planificación muestran a la misma persona en dos o más equipos del mismo servicio (tractocamión y rampla, cambio de equipo o relevo).',
    '1 = Registrar a la persona en todos los equipos indicados, por turno o período (recomendado: refleja lo ocurrido) · 2 = Registrarla solo en el equipo principal (indicar cuál en "detalle").',
    [...C_SVC, { h: 'Persona', k: 'persona', w: 26, bold: true }, { h: 'Rol', k: 'rol', w: 18 }, { h: 'Equipos en OT', k: 'oteq', w: 18 }, { h: 'Equipos en Report', k: 'repeq', w: 18 }, { h: 'Equipos en planificación', k: 'jeq', w: 18 }, ...C_OT, { h: 'Reports de la persona', k: 'reps', w: 50 }, ...C_DEC],
    multi.map((r, i) => ({ caso: 'C.' + (i + 1), ...svc(r), persona: r.persona, rol: r.rol, oteq: (r.ot_eq || '-').split('/').join('\n'), repeq: (r.report_eq || '-').split('/').join('\n'), jeq: (r.json_eq || '-').split('/').join('\n'), otv: otVer(r.id_proyecto), otf: otFecha(r.id_proyecto), ota: otArch(r.id_proyecto), reps: repTxt(r.id_proyecto, dePersona(r)) })),
    ['1 - Todos los equipos', '2 - Solo principal']);

  // ---------- D ----------
  hoja('D - Solo planificación', 'Caso D — Asignación respaldada solo por la planificación comercial',
    'No hay Report Diario ni OT que vincule a la persona con un equipo; solo la planificación comercial lo sugiere. No se aplicará sin confirmación. Incluye operadores asignados a "camioneta arriendo" en movimientos internos entre sucursales.',
    '1 = Confirmar el equipo sugerido · 2 = Indicar otro equipo (en "detalle") · 3 = Sin equipo (personal de faena).',
    [...C_SVC, { h: 'Grupo', k: 'grupo', w: 20 }, { h: 'Persona', k: 'persona', w: 26, bold: true }, { h: 'Rol registrado', k: 'rol', w: 18 }, { h: 'Equipo sugerido', k: 'sug', w: 16, bold: true }, { h: 'Equipos del servicio', k: 'eqs', w: 18 }, ...C_OT, { h: 'Reports del servicio', k: 'reps', w: 44 }, ...C_DEC],
    json.sort((a, b) => (/camioneta/i.test(b.patente_propuesta) - /camioneta/i.test(a.patente_propuesta)) || a.id_proyecto - b.id_proyecto).map((r, i) => ({ caso: 'D.' + (i + 1), ...svc(r), grupo: /camioneta/i.test(r.patente_propuesta) ? 'Movimiento interno (camioneta)' : 'Servicio a cliente', persona: r.persona, rol: r.rol, sug: r.patente_propuesta, eqs: eqsOf(r.id_proyecto), otv: otVer(r.id_proyecto), otf: otFecha(r.id_proyecto), ota: otArch(r.id_proyecto), reps: repTxt(r.id_proyecto) })),
    ['1 - Confirmar', '2 - Otro equipo', '3 - Sin equipo']);

  // ---------- E ----------
  hoja('E - Sin evidencia', 'Caso E — Personas sin evidencia de participación',
    'La persona figura asignada al servicio, pero no aparece en la OT vigente ni en ningún Report Diario. Lo más probable es que haya sido reemplazada en una versión posterior de la OT. La columna "Reports del servicio" muestra quién operó.',
    '1 = Marcar como reemplazada: se conserva en el historial y deja de figurar como activa (recomendado) · 2 = Mantener activa e indicar su equipo (en "detalle").',
    [...C_SVC, { h: 'Persona', k: 'persona', w: 26, bold: true }, { h: 'Rol registrado', k: 'rol', w: 18 }, { h: 'Equipos del servicio', k: 'eqs', w: 20 }, ...C_OT, { h: 'Reports del servicio (quién operó)', k: 'reps', w: 52 }, ...C_DEC],
    sinEv.map((r, i) => ({ caso: 'E.' + (i + 1), ...svc(r), persona: r.persona, rol: r.rol, eqs: eqsOf(r.id_proyecto), otv: otVer(r.id_proyecto), otf: otFecha(r.id_proyecto), ota: otArch(r.id_proyecto), reps: repTxt(r.id_proyecto) })),
    ['1 - Reemplazada', '2 - Mantener activa']);

  // ---------- F ----------
  hoja('F - Modificación manual', 'Caso F — Modificación manual reciente que contradice la OT',
    'El ' + fmt(new Date().toISOString()) + ' se registró manualmente un equipo para esta persona. La OT vigente asigna ese equipo a otra persona y deja a esta sin equipo.',
    '1 = Mantener la modificación manual y reemitir la OT · 2 = Revertir y dejar a la persona sin equipo, según la OT · 3 = Otra asignación (indicar en "detalle").',
    [...C_SVC, { h: 'Persona', k: 'persona', w: 24, bold: true }, { h: 'Rol', k: 'rol', w: 16 }, { h: 'Equipo registrado manualmente', k: 'man', w: 16, bold: true }, { h: 'Qué dice la OT vigente', k: 'otdice', w: 44 }, ...C_OT, { h: 'Reports', k: 'reps', w: 24 }, ...C_DEC],
    manual.map((r, i) => ({ caso: 'F.' + (i + 1), ...svc(r), persona: r.persona, rol: r.rol, man: 'RKVZ-60-2', otdice: 'El chofer de RKVZ-60-2 es Hardy Cares Aguilera. ' + r.persona + ' figura en la tripulación sin equipo asignado.', otv: otVer(r.id_proyecto), otf: otFecha(r.id_proyecto), ota: otArch(r.id_proyecto), reps: repTxt(r.id_proyecto) })),
    ['1 - Mantener y reemitir OT', '2 - Revertir', '3 - Otra asignación']);

  // ---------- G ----------
  hoja('G - Riggers faena', 'Caso G — Riggers sin equipo (personal de faena)',
    'Riggers sin Report ni OT que los vincule a un equipo. Según la regla acordada, quedan como personal de faena del servicio, sin equipo. Solo se pide confirmar.',
    'Conforme = queda como personal de faena · Indicar equipo = escribir la patente en "detalle".',
    [...C_SVC, { h: 'Persona', k: 'persona', w: 26, bold: true }, { h: 'Equipos del servicio', k: 'eqs', w: 18 }, ...C_OT, { h: 'Reports del servicio', k: 'reps', w: 50 }, ...C_DEC],
    faena.map((r, i) => ({ caso: 'G.' + (i + 1), ...svc(r), persona: r.persona, eqs: eqsOf(r.id_proyecto), otv: otVer(r.id_proyecto), otf: otFecha(r.id_proyecto), ota: otArch(r.id_proyecto), reps: repTxt(r.id_proyecto) })),
    ['Conforme', 'Indicar equipo']);

  // ---------- Anexo ----------
  hoja('Anexo Resueltas', 'Anexo — Asignaciones resueltas automáticamente con evidencia',
    'Asignaciones con respaldo en Report Diario firmado u OT vigente. Se aplicarán salvo objeción.',
    'Dejar en blanco si está conforme · "Objetar" = indicar el motivo en Observaciones.',
    [...C_SVC, { h: 'Persona', k: 'persona', w: 26, bold: true }, { h: 'Rol', k: 'rol', w: 18 }, { h: 'Equipo asignado', k: 'eq', w: 16, bold: true }, { h: 'Fuente', k: 'fuente', w: 18 }, { h: 'OT vigente', k: 'otv', w: 9 }, ...C_DEC],
    ok.sort((a, b) => a.id_proyecto - b.id_proyecto).map((r, i) => ({ caso: 'R.' + (i + 1), ...svc(r), persona: r.persona, rol: r.rol, eq: r.patente_propuesta, fuente: r.fuente === 'REPORT' ? 'Report Diario' : 'OT vigente', otv: otVer(r.id_proyecto) })),
    ['Conforme', 'Objetar']);

  const file = path.join(OUT, `Informe_Casos_Asignacion_GSP_${new Date().toISOString().slice(0, 10)}.xlsx`);
  await wb.xlsx.writeFile(file);
  console.log('OK', file);
})().catch(e => { console.error(e); process.exit(1); });
