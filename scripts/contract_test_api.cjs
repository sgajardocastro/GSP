// PRUEBA DE CONTRATO: toda llamada /api/... del frontend (fuente) y PWA debe existir como ruta en backend fusionado
const fs = require('fs'); const path = require('path');
const ROOT = path.join(__dirname, '..');
const R = process.env.SRC_DIR || path.join(require('os').tmpdir(), 'gsp_merge', 'repo2', 'src');
const walk = (d, ext, out = []) => { if (!fs.existsSync(d)) return out; for (const f of fs.readdirSync(d)) { if (f === 'node_modules' || f.startsWith('dist')) continue; const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p, ext, out); else if (ext.test(f)) out.push(p); } return out; };

// 1) Rutas backend: montajes en routes/index.js + routers
const idx = fs.readFileSync(path.join(R, 'routes/index.js'), 'utf8');
const vars = {}; for (const m of idx.matchAll(/const\s+(\w+)\s*=\s*require\(['"]\.\/([\w.\/-]+)['"]\)/g)) vars[m[1]] = m[2].replace(/\.js$/, '') + '.js';
const mounts = [];
for (const m of idx.matchAll(/app\.use\(\s*['"]([^'"]+)['"]\s*,\s*(?:require\(['"]\.\/([\w.\/-]+)['"]\)|(\w+))/g)) mounts.push({ base: m[1], file: m[2] ? m[2].replace(/\.js$/, '') + '.js' : vars[m[3]] });
const rutas = [];
const visit = (file, base, depth = 0) => {
  if (!file || depth > 3) return; const p = path.join(R, 'routes', file); if (!fs.existsSync(p)) return;
  const s = fs.readFileSync(p, 'utf8');
  for (const m of s.matchAll(/router\.(get|post|put|patch|delete|all)\(\s*['"`]([^'"`]+)['"`]/g)) rutas.push({ metodo: m[1].toUpperCase(), ruta: (base + (m[2] === '/' ? '' : m[2])).replace(/\/+/g, '/'), file });
  const sv = {}; for (const m of s.matchAll(/const\s+(\w+)\s*=\s*require\(['"]\.\/([\w.\/-]+)['"]\)/g)) sv[m[1]] = m[2].replace(/\.js$/, '') + '.js';
  for (const m of s.matchAll(/router\.use\(\s*['"`]([^'"`]+)['"`]\s*,\s*(?:require\(['"]\.\/([\w.\/-]+)['"]\)|(\w+))/g)) visit(m[2] ? m[2].replace(/\.js$/, '') + '.js' : sv[m[3]], base + m[1], depth + 1);
};
mounts.forEach(m => visit(m.file, m.base));
const toRe = r => new RegExp('^' + r.replace(/\/:[^/]+/g, '/[^/]+').replace(/\*/g, '.*') + '/?$');
const rutasRe = rutas.map(r => ({ ...r, re: toRe(r.ruta) }));
console.log('Rutas backend fusionado:', rutas.length, '| montajes:', mounts.length);

// 2) Llamadas frontend/pwa
const llamadas = new Map();
for (const app of ['ejecucion/frontend/src', 'ejecucion/pwa/src']) {
  for (const f of walk(path.join(ROOT, app), /\.(vue|js|ts)$/)) {
    const s = fs.readFileSync(f, 'utf8');
    for (const m of s.matchAll(/\b\w*(?:axios|Axios|api|Api|API|http|Http|client|Client|fetch|instance|request)\s*(?:\.(get|post|put|patch|delete))?\s*\(\s*([`'"])([^`'"]*?)\2/g)) {
      let u = m[3]; if (!u.includes('/')) continue;
      u = u.replace(/^\$\{[^}]+\}/, '').replace(/\$\{[^}]+\}/g, ':p').replace(/\?.*$/, '').replace(/^https?:\/\/[^/]+/, '').replace(/^.*?\/api\//, '/api/');
      if (/\.(svg|png|jpg|css|js)$/.test(u)) continue;
      if (!u.startsWith('/api/') && !/^\/[a-z]/i.test(u)) continue;
      if (!u.startsWith('/api/')) u = '/api' + u;
      const k = `${(m[1] || 'get').toUpperCase()} ${u}`;
      if (!llamadas.has(k)) llamadas.set(k, path.relative(ROOT, f).replace(/\\/g, '/'));
    }
  }
}
const faltan = [];
for (const [k, f] of llamadas) {
  const [met, u] = k.split(' ');
  const uu = u.replace(/:p/g, 'X').replace(/\/$/, '');
  const ok = rutasRe.some(r => (r.metodo === met || r.metodo === 'ALL') && r.re.test(uu)) || rutasRe.some(r => r.re.test(uu));
  if (!ok) faltan.push({ k, f });
}
console.log('Llamadas distintas en frontend+pwa:', llamadas.size, '| SIN ruta en backend:', faltan.length);
faltan.sort((a, b) => a.k.localeCompare(b.k)).forEach(x => console.log('  ' + x.k + '   <- ' + x.f));
fs.writeFileSync(path.join(ROOT, 'merge_backend', 'contrato_api.json'), JSON.stringify({ rutas, faltan }, null, 1));

