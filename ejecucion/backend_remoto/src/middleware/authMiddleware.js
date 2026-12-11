const jwt = require('jsonwebtoken');
const crypto = require('crypto');

const jwtSecret = process.env.JWT_SECRET || 'secret';
const jwtEncryptSecret = process.env.JWT_ENCRYPT_SECRET || 'encrypt-secret';

function decryptToken(encryptedToken, secret) {
  try {
    const decipher = crypto.createDecipheriv('aes-256-cbc', crypto.scryptSync(secret, 'salt', 32), Buffer.alloc(16, 0));
    let decrypted = decipher.update(encryptedToken, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    return decrypted;
  } catch (err) {
    return null;
  }
}

const pool = require('../config/postgresPool');

const verifyToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  if (!authHeader) {
    return res.status(403).json({ message: 'No se proveyó un token (Authorization Header faltante).' });
  }

  const tokenParts = authHeader.split(' ');
  if (tokenParts.length !== 2 || tokenParts[0] !== 'Bearer') {
    return res.status(403).json({ message: 'Formato de token inválido. Use: Bearer <token>' });
  }

  const encryptedToken = tokenParts[1];
  const decryptedToken = decryptToken(encryptedToken, jwtEncryptSecret);

  if (!decryptedToken) {
    return res.status(401).json({ message: 'Fallo al desencriptar el token.' });
  }

  jwt.verify(decryptedToken, jwtSecret, async (err, decoded) => {
    if (err) {
      return res.status(401).json({ message: 'Token expirado o inválido.', error: err.message });
    }
    // Inyecta el usuario decodificado (con su id_empresa) en el request
    req.user = decoded;

    // Asegurar que req.user.roles esté siempre disponible (fallback dinámico)
    if (!req.user.roles && req.user.id_user) {
      try {
        const { rows } = await pool.query(
          `SELECT r.name_rol 
           FROM tsec_user_roles ur 
           JOIN tsec_roles r ON ur.id_rol = r.id_rol 
           WHERE ur.id_user = $1 AND (r.activo IS NULL OR r.activo = true)`,
          [req.user.id_user]
        );
        req.user.roles = rows.map(r => r.name_rol);
      } catch (e) {
        req.user.roles = [];
      }
    }

    next();
  });
};

/**
 * Helper canónico compartido para verificar criptográficamente el JWT (AES + jwt.verify)
 * y resolver el usuario activo y sus roles desde PostgreSQL sin aceptar jwt.decode ni x-user-id.
 */
async function verificarUsuarioJwtRequest(req, dbConn = pool, options = {}) {
  const { permitirQueryToken = false } = options || {};
  try {
    let idUser = req.user?.id_user ? Number(req.user.id_user) : null;

    if (!idUser) {
      let rawToken = null;
      const authHeader = req.headers?.authorization;
      if (authHeader && typeof authHeader === 'string') {
        const parts = authHeader.trim().split(/\s+/);
        if (parts.length === 2 && parts[0].toLowerCase() === 'bearer' && parts[1]) {
          rawToken = parts[1].trim();
        }
      }
      if (!rawToken && permitirQueryToken && req.query?.token) {
        rawToken = String(req.query.token).trim();
      }
      if (!rawToken) return null;

      const decrypted = decryptToken(rawToken, jwtEncryptSecret);
      const candidate = decrypted || (rawToken.split('.').length === 3 ? rawToken : null);
      if (!candidate) return null;

      let decoded = null;
      try {
        decoded = jwt.verify(candidate, jwtSecret);
      } catch (_) {
        return null;
      }
      if (!decoded || !decoded.id_user) return null;
      idUser = Number(decoded.id_user);
    }

    if (!idUser || Number.isNaN(idUser) || idUser <= 0) return null;

    const uRes = await (dbConn || pool).query(`
      SELECT u.id_user, u.email, u.name_frst, u.apellido_pat,
             ur.id_rol, r.name_rol
      FROM tsec_users u
      LEFT JOIN tsec_user_roles ur ON u.id_user = ur.id_user
      LEFT JOIN tsec_roles r ON ur.id_rol = r.id_rol AND (r.activo IS NULL OR r.activo = true)
      WHERE u.id_user = $1 AND COALESCE(u.activo, true) = true
    `, [idUser]);

    if (uRes.rows.length === 0) return null;
    const first = uRes.rows[0];
    const nombre_usuario = `${first.name_frst || ''} ${first.apellido_pat || ''}`.trim() || first.email || `Usuario #${idUser}`;
    const rolesIds = [...new Set(uRes.rows.map(r => Number(r.id_rol)).filter(Boolean))];
    const rolesNames = [...new Set(uRes.rows.map(r => String(r.name_rol || '').toUpperCase()).filter(Boolean))];

    return {
      id_user: Number(first.id_user),
      email: String(first.email || '').trim().toLowerCase(),
      name_frst: first.name_frst || '',
      apellido_pat: first.apellido_pat || '',
      nombre_usuario,
      rolesIds,
      rolesNames
    };
  } catch (_) {
    return null;
  }
}

module.exports = {
  verifyToken,
  decryptToken,
  verificarUsuarioJwtRequest
};
