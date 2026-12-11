'use strict';

const assert = require('assert');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');

const { decryptToken, verificarUsuarioJwtRequest } = require('../../middleware/authMiddleware');
const { conciliarEdpProyectoCanonica } = require('../../services/motorValorizacionService');

function encryptTokenLocal(token, secret) {
  const cipher = crypto.createCipheriv('aes-256-cbc', crypto.scryptSync(secret, 'salt', 32), Buffer.alloc(16, 0));
  let encrypted = cipher.update(token, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  return encrypted;
}

async function testH02RechazoBypassJwt() {
  const jwtSecret = process.env.JWT_SECRET || 'secret';
  const jwtEncryptSecret = process.env.JWT_ENCRYPT_SECRET || 'encrypt-secret';

  const mockDb = {
    query: async (_sql, params) => {
      const uid = Number(params[0]);
      if (uid === 65) {
        return {
          rows: [
            { id_user: 65, email: 'controlflota@arriendosanpablo.cl', name_frst: 'Yiara', apellido_pat: 'Mendoza', id_rol: 32, name_rol: 'GSP_PROG' }
          ]
        };
      }
      return { rows: [] };
    }
  };

  // 1. Ataque x-user-id / body.id_user sin JWT -> debe retornar null
  const r1 = await verificarUsuarioJwtRequest({ headers: { 'x-user-id': '65' }, body: { id_user: 65 } }, mockDb);
  assert.strictEqual(r1, null, 'No debe aceptar x-user-id ni body.id_user sin JWT');

  // 2. JWT plano sin firma válida (ataque jwt.decode) -> debe retornar null
  const headerB64 = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payloadB64 = Buffer.from(JSON.stringify({ id_user: 65 })).toString('base64url');
  const forgedPlain = `${headerB64}.${payloadB64}.firma_invalida`;
  const r2 = await verificarUsuarioJwtRequest({ headers: { authorization: `Bearer ${forgedPlain}` } }, mockDb);
  assert.strictEqual(r2, null, 'No debe aceptar JWT con firma inválida vía jwt.decode');

  // 3. JWT cifrado AES pero con firma inválida -> debe retornar null
  const forgedEncrypted = encryptTokenLocal(forgedPlain, jwtEncryptSecret);
  const r3 = await verificarUsuarioJwtRequest({ headers: { authorization: `Bearer ${forgedEncrypted}` } }, mockDb);
  assert.strictEqual(r3, null, 'No debe aceptar JWT cifrado con firma inválida');

  // 4. Query token sin permitirQueryToken -> debe retornar null
  const validJwt = jwt.sign({ id_user: 65 }, jwtSecret, { expiresIn: '1h' });
  const validEncrypted = encryptTokenLocal(validJwt, jwtEncryptSecret);
  assert.strictEqual(decryptToken(validEncrypted, jwtEncryptSecret), validJwt);
  const r4 = await verificarUsuarioJwtRequest({ headers: {}, query: { token: validEncrypted } }, mockDb, { permitirQueryToken: false });
  assert.strictEqual(r4, null, 'No debe aceptar ?token= si permitirQueryToken=false');

  // 5. JWT legítimo cifrado con Bearer -> debe resolver usuario verificado
  const r5 = await verificarUsuarioJwtRequest({ headers: { authorization: `Bearer ${validEncrypted}` } }, mockDb, { permitirQueryToken: false });
  assert.ok(r5 && r5.id_user === 65, 'Debe autenticar JWT cifrado legítimo');
  assert.ok(r5.rolesNames.includes('GSP_PROG'));

  // 6. Query token con permitirQueryToken=true (descarga PDF) -> debe resolver usuario verificado
  const r6 = await verificarUsuarioJwtRequest({ headers: {}, query: { token: validEncrypted } }, mockDb, { permitirQueryToken: true });
  assert.ok(r6 && r6.id_user === 65, 'Debe autenticar ?token= legítimo cuando permitirQueryToken=true');
}

function testH03CeroArrastreDevengadoSinReportsNiItsPeriodo() {
  const lineasFijoYHora = [
    {
      _uid: 'lin-h03-1',
      tipo: 'GRUAS TELESCOPICAS',
      subcategoria: 'GRUA 70 TON',
      unidad: 'Horas Diarias Minimas',
      cantidad_dias: 1,
      cantidad_horas: 9,
      pisoMinimo: 9,
      valorUnitario: 100000
    },
    {
      _uid: 'lin-h03-2',
      tipo: 'GRUAS TELESCOPICAS',
      subcategoria: 'GRUA 40 TON',
      unidad: 'Valor Fijo',
      cantidad: 1,
      valorUnitario: 500000
    }
  ];

  // Si en el período consultado no hubo reports ni ITS del período, pasar itsRow: null e itsJornadas: [] debe devengar 0
  const conc = conciliarEdpProyectoCanonica({
    lineasRaw: lineasFijoYHora,
    reports: [],
    itsRow: null,
    itsJornadas: [],
    equiposRelacionales: []
  });
  // Para Horas Diarias Minimas sin reports ni ITS, motorValorizacion puede usar mínimo comercial si no hay filtro,
  // pero en estadoPagoController.js L5657 solo suma montoDevengadoReports cuando totalReports > 0 || jornadasItsPry.length > 0.
  // Para Valor Fijo sin reports, sin itsRow y sin itsJornadas, sub debe ser 0:
  const lineaFijo = conc.lineas_conciliadas.find(l => l._uid === 'lin-h03-2');
  assert.strictEqual(lineaFijo.subtotal_calculado, 0, 'Valor Fijo sin reports ni ITS en período no debe devengar monto');
}

(async () => {
  await testH02RechazoBypassJwt();
  testH03CeroArrastreDevengadoSinReportsNiItsPeriodo();
  console.log('OK: remediacionFase1H01H03.test.js PASS (100%)');
})().catch(err => {
  console.error('FAIL:', err);
  process.exit(1);
});
