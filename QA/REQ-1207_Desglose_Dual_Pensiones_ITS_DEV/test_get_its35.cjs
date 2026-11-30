const { NodeSSH } = require('../../ejecucion/backend_remoto/node_modules/node-ssh');
const crypto = require('crypto');
const jwt = require('../../ejecucion/backend_remoto/node_modules/jsonwebtoken');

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

async function main() {
  const ssh = new NodeSSH();
  await ssh.connect({
    host: '138.255.103.18',
    port: 1295,
    username: 'root',
    password: process.env.SSH_PASSWORD || 'lgbl2025.'
  });

  const token = buildAuthToken({
    id_user: 3,
    email: 'jponce@arriendosanpablo.cl',
    name_frst: 'Jorge',
    apellido_pat: 'Ponce',
    id_empresa: 9,
    roles: ['Admin', 'COORD', 'GSP_PROG', 'GSP_CONTA', 'GSP_APROB', 'ADM_COM']
  });

  const curlCmd = `curl -s -f -H "Authorization: Bearer ${token}" "http://127.0.0.1:3006/api/operaciones/its/35"`;
  const res = await ssh.execCommand(curlCmd);
  if (res.code !== 0) {
    console.error('Error curl:', res.stderr || res.stdout);
    ssh.dispose();
    return;
  }

  const json = JSON.parse(res.stdout);
  console.log('Success:', json.success);
  console.log('Proyecto:', json.data?.proyecto?.codi_proyecto, json.data?.proyecto?.nombre_proyecto);
  console.log('CRM Pensiones:', JSON.stringify(json.data?.crm_pensiones, null, 2));
  console.log('Resumen Pensiones:', JSON.stringify(json.data?.resumen_pensiones, null, 2));
  console.log('Cantidad pensiones en costos:', json.data?.costos?.pensiones?.length);
  if (json.data?.costos?.pensiones?.length > 0) {
    console.log('Primeras 3 filas de pensiones:');
    console.log(JSON.stringify(json.data.costos.pensiones.slice(0, 3), null, 2));
    
    // Contar por persona y OC
    let sumGsp = 0;
    let sumMandante = 0;
    let sumEgreso = 0;
    const personas = {};
    const ocs = new Set();
    for (const p of json.data.costos.pensiones) {
      sumGsp += Number(p.monto_total_gsp || 0);
      sumMandante += Number(p.monto_total_cliente || 0);
      sumEgreso += Number(p.monto_egreso_terreno || 0);
      const name = p.nombre_personal || p.concepto || 'S/N';
      personas[name] = (personas[name] || 0) + 1;
      if (p.numero_oc) ocs.add(p.numero_oc);
    }
    console.log('Suma GSP:', sumGsp);
    console.log('Suma Mandante:', sumMandante);
    console.log('Suma Egreso:', sumEgreso);
    console.log('Personas distribucion:', personas);
    console.log('OCs detectadas:', Array.from(ocs));
  }

  ssh.dispose();
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
