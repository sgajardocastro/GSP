// Sincroniza v2.0.2 + REQ-1188 en tcfg_backlog, tcfg_releases y package.json de backend (DEV y PROD)
const { NodeSSH } = require('../ejecucion/backend_remoto/node_modules/node-ssh');
const ssh = new NodeSSH();

(async () => {
  await ssh.connect({
    host: '138.255.103.18',
    username: 'root',
    password: process.env.SSH_PASSWORD || 'lgbl2025.',
    port: 1295
  });

  for (const schema of ['sch_leangsp_prod', 'sch_leangsp']) {
    const sql = `
INSERT INTO ${schema}.tcfg_backlog (codigo_req, nombre_requerimiento, descripcion, prioridad, fecha_registro, fecha_implementacion, solicitado_por, estado, creado_por)
VALUES (
  'REQ-1188',
  'Optimización O(1) Flota Gantt, Hotfix Anexo Contrato RH y Modo Estructurador Clásico',
  'Pre-indexación O(P+R) en Flota Gantt (Torre.vue) con lookup O(1) por celda, fix targetDate y ruta /mantenimiento/flota/radar; fix cast json/jsonb en generarAnexoContratoRH; ocultamiento de modo Árbol Beta en GestorOportunidades.vue.',
  'Alta',
  CURRENT_DATE,
  CURRENT_DATE,
  'Sergio Gajardo',
  'Implementado',
  'Antigravity'
)
ON CONFLICT (codigo_req) DO UPDATE SET
  estado = 'Implementado',
  fecha_implementacion = CURRENT_DATE,
  updated_at = NOW();

INSERT INTO ${schema}.tcfg_releases (version, fecha_release, titulo, tipo_release, descripcion_impacto, requerimientos_asociados, publicado_por)
VALUES (
  'v2.0.2',
  CURRENT_DATE,
  'Optimización O(1) Flota Gantt, Hotfix Anexo Contrato RH y Modo Clásico Exclusivo',
  'Hotfix',
  'Eliminación de cuello de botella cúbico en Flota Gantt (Torre.vue), corrección SQL 42846 en generación de Anexos de Contrato RH y vista clásica exclusiva en Estructurador de Servicios.',
  '["REQ-1188"]'::jsonb,
  'DevOps'
)
ON CONFLICT (version) DO UPDATE SET
  titulo = EXCLUDED.titulo,
  descripcion_impacto = EXCLUDED.descripcion_impacto,
  requerimientos_asociados = EXCLUDED.requerimientos_asociados;

SELECT '${schema}' AS env, version, fecha_release FROM ${schema}.tcfg_releases ORDER BY id DESC LIMIT 1;
`;
    await ssh.execCommand(`cat << 'EOF' > /tmp/sync_v202_${schema}.sql\n${sql}\nEOF`);
    const r = await ssh.execCommand(`su - postgres -c "psql -d postgres -v ON_ERROR_STOP=1 -f /tmp/sync_v202_${schema}.sql" && rm -f /tmp/sync_v202_${schema}.sql`);
    console.log(r.stdout.trim());
    if (r.stderr) console.error(r.stderr);
  }

  // Sincronizar version 2.0.2 en package.json de los backends remotos
  for (const dir of ['/home/nodeadmin/proyectos/lean-services-gsp-prod', '/home/nodeadmin/proyectos/lean-services-gsp']) {
    await ssh.execCommand(`sed -i -E 's/"version": "[^"]+"/"version": "2.0.2"/' ${dir}/package.json && grep '"version"' ${dir}/package.json`);
  }

  // Verificar /api/backlog/version en ambos puertos
  const v = await ssh.execCommand(`for p in 3016 3006; do echo -n "puerto $p /backlog/version: "; curl -s -m 10 http://127.0.0.1:$p/api/backlog/version; echo; done`);
  console.log(v.stdout);

  ssh.dispose();
})().catch(e => {
  console.error(e);
  process.exit(1);
});
