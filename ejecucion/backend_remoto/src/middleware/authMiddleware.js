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
    return res.status(401).json({
      success: false,
      code: 'TOKEN_FALTANTE',
      message: 'Debes iniciar sesión para continuar.'
    });
  }

  const tokenParts = String(authHeader).trim().split(/\s+/);
  if (
    tokenParts.length !== 2 ||
    tokenParts[0].toLowerCase() !== 'bearer' ||
    !tokenParts[1] ||
    tokenParts[1] === 'null' ||
    tokenParts[1] === 'undefined'
  ) {
    return res.status(401).json({
      success: false,
      code: 'TOKEN_FALTANTE',
      message: 'Tu sesión no es válida. Inicia sesión nuevamente para continuar.'
    });
  }

  const encryptedToken = tokenParts[1];
  const decryptedToken = decryptToken(encryptedToken, jwtEncryptSecret);

  if (!decryptedToken) {
    return res.status(401).json({
      success: false,
      code: 'TOKEN_NO_DESCIFRABLE',
      message: 'Tu sesión ya no es válida. Inicia sesión nuevamente para continuar.'
    });
  }

  jwt.verify(decryptedToken, jwtSecret, async (err, decoded) => {
    if (err) {
      const code = err.name === 'TokenExpiredError' ? 'TOKEN_EXPIRADO' : 'TOKEN_FIRMA_INVALIDA';
      return res.status(401).json({
        success: false,
        code,
        message: 'Tu sesión ha expirado. Inicia sesión nuevamente para continuar.',
        error: err.message
      });
    }
    // Inyecta el usuario decodificado (con su id_empresa) en el request
    req.user = decoded;
    req.user._jwtVerified = true;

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
async function verificarUsuarioJwtRequest(req, dbConn, options) {
  const conn = dbConn || pool;
  const opts = options || {};
  const permitirQueryToken = Boolean(opts.permitirQueryToken);
  try {
    let idUser = null;

    // Solo confiar en req.user si ya fue verificado criptográficamente con jwt.verify
    if (req && req.user && req.user._jwtVerified === true && req.user.id_user) {
      idUser = Number(req.user.id_user);
    }

    if (!idUser) {
      let rawToken = null;
      const authHeader = req && req.headers ? req.headers.authorization : null;
      if (authHeader && typeof authHeader === 'string') {
        const parts = authHeader.trim().split(/\s+/);
        if (parts.length === 2 && parts[0].toLowerCase() === 'bearer' && parts[1]) {
          rawToken = parts[1].trim();
        }
      }
      if (!rawToken && permitirQueryToken && req && req.query && req.query.token) {
        rawToken = String(req.query.token).trim();
      }
      if (!rawToken || rawToken === 'null' || rawToken === 'undefined') {
        if (req) req._jwtAuthError = 'TOKEN_FALTANTE';
        return null;
      }

      const decrypted = decryptToken(rawToken, jwtEncryptSecret);
      const candidate = decrypted || (rawToken.split('.').length === 3 ? rawToken : null);
      if (!candidate) {
        if (req) req._jwtAuthError = 'TOKEN_NO_DESCIFRABLE';
        console.warn('[AUTH-JWT] TOKEN_NO_DESCIFRABLE (posible token de otro ambiente o corrupto)');
        return null;
      }

      let decoded = null;
      try {
        decoded = jwt.verify(candidate, jwtSecret);
      } catch (verifyErr) {
        if (req) {
          req._jwtAuthError = verifyErr && verifyErr.name === 'TokenExpiredError'
            ? 'TOKEN_EXPIRADO'
            : 'TOKEN_FIRMA_INVALIDA';
        }
        console.warn('[AUTH-JWT]', req ? req._jwtAuthError : 'TOKEN_INVALIDO', verifyErr ? verifyErr.message : '');
        return null;
      }
      if (!decoded || !decoded.id_user) {
        if (req) req._jwtAuthError = 'TOKEN_SIN_USUARIO';
        return null;
      }
      idUser = Number(decoded.id_user);
    }

    if (!idUser || Number.isNaN(idUser) || idUser <= 0) {
      if (req) req._jwtAuthError = 'TOKEN_SIN_USUARIO';
      return null;
    }

    const uRes = await conn.query(`
      SELECT u.id_user, u.email, u.name_frst, u.apellido_pat, COALESCE(u.activo, true) AS es_activo,
             ur.id_rol, r.name_rol
      FROM tsec_users u
      LEFT JOIN tsec_user_roles ur ON u.id_user = ur.id_user
      LEFT JOIN tsec_roles r ON ur.id_rol = r.id_rol AND (r.activo IS NULL OR r.activo = true)
      WHERE u.id_user = $1
    `, [idUser]);

    if (uRes.rows.length === 0) {
      if (req) req._jwtAuthError = 'USUARIO_NO_EXISTE';
      console.warn('[AUTH-JWT] USUARIO_NO_EXISTE id_user=' + idUser);
      return null;
    }
    const first = uRes.rows[0];
    if (!first.es_activo) {
      if (req) req._jwtAuthError = 'USUARIO_INACTIVO';
      console.warn('[AUTH-JWT] USUARIO_INACTIVO id_user=' + idUser);
      return null;
    }

    const nombre_usuario = `${first.name_frst || ''} ${first.apellido_pat || ''}`.trim() || first.email || `Usuario #${idUser}`;
    const rolesIds = [...new Set(uRes.rows.map(r => Number(r.id_rol)).filter(Boolean))];
    const rolesNames = [...new Set(uRes.rows.map(r => String(r.name_rol || '').toUpperCase()).filter(Boolean))];

    if (req) req._jwtAuthError = null;
    return {
      id_user: Number(first.id_user),
      email: String(first.email || '').trim().toLowerCase(),
      name_frst: first.name_frst || '',
      apellido_pat: first.apellido_pat || '',
      nombre_usuario,
      rolesIds,
      rolesNames
    };
  } catch (err) {
    if (req) req._jwtAuthError = 'ERROR_BD_AUTH';
    console.error('[AUTH-JWT] ERROR_BD_AUTH:', err ? err.message : err);
    return null;
  }
}

module.exports = {
  verifyToken,
  decryptToken,
  verificarUsuarioJwtRequest
};
