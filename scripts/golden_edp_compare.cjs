// PRUEBA DE MONTOS: compara EDP de cada proyecto entre backend PROD (3016, BD PROD) y backend DEV (3006, BD DEV recien clonada de PROD)
// Solo GET a /edp/resumen (verificado sin escrituras). Uso: node golden_edp_compare.cjs [etiqueta]
const { NodeSSH } = require('../ejecucion/backend_remoto/node_modules/node-ssh');
const fs = require('fs'); const path = require('path');
const ssh = new NodeSSH();
const OUT = path.join(__dirname, '..', 'merge_backend', 'golden');
fs.mkdirSync(OUT, { recursive: true });
const tag = process.argv[2] || 'prod_vs_dev';
(async () => {
  await ssh.connect({ host: '138.255.103.18', username: 'root', password: process.env.SSH_PASSWORD || 'lgbl2025.', port: 1295 });
  const ids = (await ssh.execCommand(`su - postgres -c "psql -d postgres -t -A -c \\"SELECT DISTINCT id_proyecto FROM sch_leangsp_prod.tedp_reporte_avance ORDER BY 1\\""`)).stdout.split('\n').map(Number).filter(Boolean);
  console.log('Proyectos con reports:', ids.length);
  const script = `for id in ${ids.join(' ')}; do echo "@@@ $id"; curl -s -m 60 http://127.0.0.1:3016/api/operaciones/report/edp/resumen/$id; echo; echo "@@@DEV $id"; curl -s -m 60 http://127.0.0.1:3006/api/operaciones/report/edp/resumen/$id; echo; done`;
  const r = await ssh.execCommand(script);
  ssh.dispose();
  const res = {};
  r.stdout.split('\n@@@').forEach(ch => {
    ch = ch.replace(/^@@@/, '');
    const m = ch.match(/^(DEV )?\s*(\d+)\n([\s\S]*)$/); if (!m) return;
    const id = Number(m[2]); res[id] = res[id] || {};
    let j = null; try { j = JSON.parse(m[3].trim()); } catch { j = { _raw: m[3].trim().slice(0, 300) }; }
    res[id][m[1] ? 'dev' : 'prod'] = j;
  });
  fs.writeFileSync(path.join(OUT, `raw_${tag}.json`), JSON.stringify(res));
  const pick = j => { const d = j?.data || j || {}; const f = d.resumen_financiero || {}; return { ok: !j?._raw && j?.success !== false, total_neto: Number(f.total_neto ?? NaN), equipos: Number(f.monto_equipos_neto ?? f.subtotal_equipos_neto ?? NaN), flete: Number(f.monto_flete_neto ?? f.subtotal_fletes_neto ?? NaN), horas: Number(f.horas_facturables_totales ?? NaN), dias: Number(f.dias_totales ?? NaN), err: j?._raw || j?.error || j?.message || '' }; };
  const rows = [];
  for (const id of ids) {
    const p = pick(res[id]?.prod), d = pick(res[id]?.dev);
    const dif = (a, b) => (isNaN(a) && isNaN(b)) ? 0 : Math.round((b || 0) - (a || 0));
    rows.push({ id, prod_ok: p.ok, dev_ok: d.ok, prod_total: p.total_neto, dev_total: d.total_neto, dif_total: dif(p.total_neto, d.total_neto), prod_horas: p.horas, dev_horas: d.horas, prod_dias: p.dias, dev_dias: d.dias, err: (p.err || d.err || '').toString().slice(0, 80) });
  }
  const iguales = rows.filter(x => x.prod_ok && x.dev_ok && x.dif_total === 0);
  const difs = rows.filter(x => x.prod_ok && x.dev_ok && x.dif_total !== 0);
  const errs = rows.filter(x => !x.prod_ok || !x.dev_ok);
  console.log(`Iguales: ${iguales.length} | Con diferencia de monto: ${difs.length} | Error en alguno: ${errs.length}`);
  difs.forEach(x => console.log(`  P${x.id}: PROD=${x.prod_total} DEV=${x.dev_total} dif=${x.dif_total} | horas ${x.prod_horas}->${x.dev_horas} | dias ${x.prod_dias}->${x.dev_dias}`));
  errs.forEach(x => console.log(`  P${x.id}: ERROR prod_ok=${x.prod_ok} dev_ok=${x.dev_ok} ${x.err}`));
  const csv = ['id;prod_ok;dev_ok;prod_total;dev_total;dif_total;prod_horas;dev_horas;prod_dias;dev_dias;err', ...rows.map(x => Object.values(x).join(';'))].join('\n');
  fs.writeFileSync(path.join(OUT, `golden_${tag}.csv`), csv);
})().catch(e => { console.error(e); process.exit(1); });
