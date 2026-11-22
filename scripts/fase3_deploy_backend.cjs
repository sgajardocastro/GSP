// FASE 3/4: despliega backend fusionado + aplica backfill. Uso: node fase3_deploy_backend.cjs dev|prod [--sin-backfill]
const { NodeSSH } = require('../ejecucion/backend_remoto/node_modules/node-ssh');
const { execSync } = require('child_process');
const fs = require('fs'); const path = require('path');
const ENV = process.argv[2];
const CFG = {
  dev: { dir: '/home/nodeadmin/proyectos/lean-services-gsp', pm2: 10, port: 3006, schema: 'sch_leangsp' },
  prod: { dir: '/home/nodeadmin/proyectos/lean-services-gsp-prod', pm2: 13, port: 3016, schema: 'sch_leangsp_prod' },
}[ENV];
if (!CFG) { console.error('uso: dev|prod'); process.exit(1); }
const R = path.join(require('os').tmpdir(), 'gsp_merge', 'repo2');
const OUT = path.join(__dirname, '..', 'saneamiento_prod');
const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 12);
const ssh = new NodeSSH();
const run = async (c, label) => { const r = await ssh.execCommand(c); if (label) console.log(`[${label}] code=${r.code}\n${(r.stdout || '').trim()}${r.stderr ? '\n[stderr] ' + r.stderr.trim() : ''}`); return r; };
(async () => {
  // empaquetar src fusionado (sin .bak)
  const tgz = path.join(require('os').tmpdir(), 'gsp_merge', `merged_src_${stamp}.tgz`);
  execSync(`git -C "${R}" archive --format=tar.gz -o "${tgz}" HEAD src`);
  console.log('Paquete:', tgz, fs.statSync(tgz).size, 'bytes | commit', execSync(`git -C "${R}" log --oneline -1`, { encoding: 'utf8' }).trim());
  await ssh.connect({ host: '138.255.103.18', username: 'root', password: process.env.SSH_PASSWORD || 'lgbl2025.', port: 1295 });

  // 1. respaldo de src actual del ambiente
  await run(`cd ${CFG.dir} && tar -czf /home/nodeadmin/respaldos_deploy_src_${ENV}_${stamp}.tgz src 2>/dev/null || (mkdir -p /home/nodeadmin && tar -czf /home/nodeadmin/respaldos_deploy_src_${ENV}_${stamp}.tgz src); ls -la /home/nodeadmin/respaldos_deploy_src_${ENV}_${stamp}.tgz`, '1 respaldo src');

  // 2. subir y extraer sobre src (no borra archivos extra como .bak)
  await ssh.putFile(tgz, `/tmp/merged_src_${stamp}.tgz`);
  await run(`cd ${CFG.dir} && tar -xzf /tmp/merged_src_${stamp}.tgz && chown -R nodeadmin:nodeadmin src && rm -f /tmp/merged_src_${stamp}.tgz && find src -name '*.js' ! -name '*.bak*' | wc -l`, '2 extraer');

  // 3. chequeo de sintaxis en servidor con el MISMO node que usa PM2 (usuario nodeadmin)
  await run(`su - nodeadmin -c "node -v; which node"; node -v`, '3a versiones node (nodeadmin / root)');
  await ssh.execCommand(`cat << 'EOF' > /tmp/chk_${stamp}.sh\ncd ${CFG.dir}\nfor f in $(find src -name '*.js' ! -name '*.bak*' ! -path 'src/routes/proyectos.js'); do node --check "$f" 2>&1 | head -2; done | head -20\nEOF\nchmod 755 /tmp/chk_${stamp}.sh`);
  const chk = await run(`su - nodeadmin -c "bash /tmp/chk_${stamp}.sh"`, '3 sintaxis');
  if ((chk.stdout || '').split('\n').filter(l => l.trim() && !/^Now using node/.test(l)).length) { console.error('ERROR DE SINTAXIS: restaurando respaldo'); await run(`cd ${CFG.dir} && tar -xzf /home/nodeadmin/respaldos_deploy_src_${ENV}_${stamp}.tgz`, 'restaurar'); process.exit(1); }

  // 4. backfill
  if (!process.argv.includes('--sin-backfill')) {
    const reExacto = new RegExp(`^backfill_${CFG.schema}_\\d{8}\\.sql$`);
    const f = fs.readdirSync(OUT).filter(x => reExacto.test(x)).sort().pop();
    if (!f) throw new Error('No hay archivo de backfill para ' + CFG.schema);
    const contenido = fs.readFileSync(path.join(OUT, f), 'utf8');
    const otros = ['sch_leangsp_prod', 'sch_leangsp'].filter(s => s !== CFG.schema);
    if (!contenido.includes(`${CFG.schema}.tpry_rel_persona`) || (CFG.schema === 'sch_leangsp' && contenido.includes('sch_leangsp_prod'))) throw new Error(`BLOQUEADO: ${f} no corresponde exclusivamente al schema ${CFG.schema}`);
    console.log(`[4 backfill] archivo=${f} schema verificado=${CFG.schema} (excluye ${otros.join(',')})`);
    await ssh.putFile(path.join(OUT, f), `/tmp/${f}`);
    await run(`chmod 644 /tmp/${f}; su - postgres -c "psql -d postgres -v ON_ERROR_STOP=1 -f /tmp/${f}"`, '4 backfill ' + f);
  }

  // 5. recargar PM2 y esperar salud
  await run(`su - nodeadmin -c "pm2 reload ${CFG.pm2} --update-env" | tail -2`, '5 pm2 reload');
  let ok = false;
  for (let i = 0; i < 20 && !ok; i++) { await new Promise(r => setTimeout(r, 2000)); const h = await ssh.execCommand(`curl -s -o /dev/null -w '%{http_code}' -m 10 http://127.0.0.1:${CFG.port}/api/auth/roles`); ok = h.stdout.trim() === '200'; }
  console.log('[6 salud] /api/auth/roles 200 =', ok);
  await run(`su - nodeadmin -c "pm2 logs ${CFG.pm2} --lines 15 --nostream --err" 2>&1 | tail -15`, '7 log errores');
  ssh.dispose();
  if (!ok) process.exit(2);
})().catch(e => { console.error(e); process.exit(1); });
