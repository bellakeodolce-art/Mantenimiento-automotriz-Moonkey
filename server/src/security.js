const crypto = require('crypto');

const SECRET = process.env.AUTH_SECRET || 'jeep-service-editorial-secret';
const SESSION_TTL_MS = 1000 * 60 * 60 * 24;
const RESET_TTL_MS = 1000 * 60 * 15;
const sessions = new Map();
const resetCodes = new Map();
let sqlPoolProvider = null;

function enableSqlAuthPersistence(poolProvider) {
  sqlPoolProvider = typeof poolProvider === 'function' ? poolProvider : null;
}

function getSql() {
  // Se carga bajo demanda para evitar acoplar las pruebas unitarias al driver nativo de SQL Server.
  return require('./db').sql;
}

const SCRYPT_PREFIX = 'scrypt$';
const SCRYPT_KEY_LEN = 64;

function hashLegacySha256(value) {
  return crypto.createHash('sha256').update(`${SECRET}:${value}`).digest('hex');
}

function hashPassword(value) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(value), salt, SCRYPT_KEY_LEN).toString('hex');
  return `${SCRYPT_PREFIX}${salt}$${derived}`;
}

function needsRehash(hash) {
  return !hash || !String(hash).startsWith(SCRYPT_PREFIX);
}

function verifyPassword(value, hash) {
  if (!hash) return false;
  const stored = String(hash);
  if (stored.startsWith(SCRYPT_PREFIX)) {
    const parts = stored.split('$');
    if (parts.length !== 3 || !parts[1] || !parts[2]) return false;
    const expected = Buffer.from(parts[2], 'hex');
    if (expected.length !== SCRYPT_KEY_LEN) return false;
    const actual = crypto.scryptSync(String(value), parts[1], SCRYPT_KEY_LEN);
    return crypto.timingSafeEqual(expected, actual);
  }
  const expected = Buffer.from(stored, 'utf8');
  const actual = Buffer.from(hashLegacySha256(value), 'utf8');
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

function createToken(payload) {
  const now = Date.now();
  if (sessions.size > 2000) {
    for (const [k, s] of sessions) {
      if (now - s.createdAt > SESSION_TTL_MS) sessions.delete(k);
    }
  }
  const token = crypto.randomBytes(24).toString('hex');
  sessions.set(token, { ...payload, createdAt: now });
  return token;
}

function getSession(token) {
  if (!token) return null;
  const key = String(token);
  const session = sessions.get(key);
  if (!session) return null;
  if (Date.now() - session.createdAt > SESSION_TTL_MS) {
    sessions.delete(key);
    return null;
  }
  return session;
}

async function createTokenAsync(payload) {
  if (!sqlPoolProvider) return createToken(payload);
  const pool = await sqlPoolProvider();
  const sql = getSql();
  const now = Date.now();
  const token = crypto.randomBytes(24).toString('hex');
  await pool
    .request()
    .input('now', sql.BigInt, now)
    .input('token', sql.NVarChar(96), token)
    .input('role', sql.NVarChar(20), String(payload.role || 'cliente'))
    .input('userId', sql.Int, Number(payload.id))
    .input('nombre', sql.NVarChar(120), payload.nombre ? String(payload.nombre) : null)
    .input('expiresAt', sql.BigInt, now + SESSION_TTL_MS)
    .query(`
      DELETE FROM dbo.Sesiones WHERE ExpiresAt < @now;
      INSERT INTO dbo.Sesiones (Token, Role, UserId, Nombre, CreatedAt, ExpiresAt)
      VALUES (@token, @role, @userId, @nombre, @now, @expiresAt);
    `);
  return token;
}

async function getSessionAsync(token) {
  if (!sqlPoolProvider) return getSession(token);
  if (!token) return null;
  const pool = await sqlPoolProvider();
  const sql = getSql();
  const key = String(token);
  const result = await pool
    .request()
    .input('token', sql.NVarChar(96), key)
    .query('SELECT Role AS role, UserId AS id, Nombre AS nombre, CreatedAt AS createdAt, ExpiresAt AS expiresAt FROM dbo.Sesiones WHERE Token = @token');
  const row = result.recordset[0];
  if (!row) return null;
  if (Date.now() > Number(row.expiresAt)) {
    await pool.request().input('token', sql.NVarChar(96), key).query('DELETE FROM dbo.Sesiones WHERE Token = @token');
    return null;
  }
  return { role: row.role, id: Number(row.id), nombre: row.nombre, createdAt: Number(row.createdAt) };
}

async function revokeTokenAsync(token) {
  if (!sqlPoolProvider) return revokeToken(token);
  if (!token) return;
  const pool = await sqlPoolProvider();
  const sql = getSql();
  await pool.request().input('token', sql.NVarChar(96), String(token)).query('DELETE FROM dbo.Sesiones WHERE Token = @token');
}

function requireAuth(req, res, next) {
  if (sqlPoolProvider) {
    getSessionAsync(req.headers['x-auth-token'])
      .then((session) => {
        if (!session) return res.status(401).json({ error: 'Sesión no válida o expirada' });
        req.session = session;
        return next();
      })
      .catch(next);
    return;
  }
  const session = getSession(req.headers['x-auth-token']);
  if (!session) return res.status(401).json({ error: 'Sesión no válida o expirada' });
  req.session = session;
  return next();
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.session) return res.status(401).json({ error: 'Sesión no válida o expirada' });
    if (!roles.includes(req.session.role)) {
      return res.status(403).json({ error: 'No tienes permisos para realizar esta acción' });
    }
    return next();
  };
}

function revokeToken(token) {
  if (token) sessions.delete(String(token));
}

function createRateLimiter({ windowMs, max, keyGenerator, message }) {
  const hits = new Map();
  return (req, res, next) => {
    const now = Date.now();
    if (hits.size > 5000) {
      for (const [key, entry] of hits) {
        if (entry.resetAt <= now) hits.delete(key);
      }
    }
    const key = String(keyGenerator ? keyGenerator(req) : req.ip || 'unknown');
    let entry = hits.get(key);
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs };
      hits.set(key, entry);
    }
    entry.count += 1;
    if (entry.count > max) {
      res.setHeader('Retry-After', String(Math.max(1, Math.ceil((entry.resetAt - now) / 1000))));
      return res.status(429).json({ error: message || 'Demasiados intentos. Intenta de nuevo más tarde.' });
    }
    return next();
  };
}

function createResetCode(identifier) {
  const now = Date.now();
  if (resetCodes.size > 2000) {
    for (const [k, entry] of resetCodes) {
      if (entry.expiresAt < now) resetCodes.delete(k);
    }
  }
  const code = String(Math.floor(100000 + Math.random() * 900000));
  resetCodes.set(String(identifier).toLowerCase(), { code, expiresAt: now + RESET_TTL_MS });
  return code;
}

async function createResetCodeAsync(identifier) {
  if (!sqlPoolProvider) return createResetCode(identifier);
  const pool = await sqlPoolProvider();
  const sql = getSql();
  const key = String(identifier).toLowerCase();
  const code = String(Math.floor(100000 + Math.random() * 900000));
  const expiresAt = Date.now() + RESET_TTL_MS;
  await pool
    .request()
    .input('id', sql.NVarChar(120), key)
    .input('codigo', sql.NVarChar(10), code)
    .input('expiresAt', sql.BigInt, expiresAt)
    .query(`
      MERGE dbo.CodigosRecuperacion AS target
      USING (SELECT @id AS Identificador) AS src
      ON target.Identificador = src.Identificador
      WHEN MATCHED THEN UPDATE SET Codigo = @codigo, ExpiresAt = @expiresAt
      WHEN NOT MATCHED THEN INSERT (Identificador, Codigo, ExpiresAt) VALUES (@id, @codigo, @expiresAt);
    `);
  return code;
}

async function verifyResetCodeAsync(identifier, code) {
  if (!sqlPoolProvider) return verifyResetCode(identifier, code);
  const pool = await sqlPoolProvider();
  const sql = getSql();
  const key = String(identifier).toLowerCase();
  const result = await pool
    .request()
    .input('id', sql.NVarChar(120), key)
    .query('SELECT Codigo AS code, ExpiresAt AS expiresAt FROM dbo.CodigosRecuperacion WHERE Identificador = @id');
  const row = result.recordset[0];
  if (!row) return false;
  if (Date.now() > Number(row.expiresAt)) {
    await pool.request().input('id', sql.NVarChar(120), key).query('DELETE FROM dbo.CodigosRecuperacion WHERE Identificador = @id');
    return false;
  }
  return row.code === String(code).trim();
}

async function clearResetCodeAsync(identifier) {
  if (!sqlPoolProvider) return clearResetCode(identifier);
  const pool = await sqlPoolProvider();
  const sql = getSql();
  await pool
    .request()
    .input('id', sql.NVarChar(120), String(identifier).toLowerCase())
    .query('DELETE FROM dbo.CodigosRecuperacion WHERE Identificador = @id');
}

function verifyResetCode(identifier, code) {
  const entry = resetCodes.get(String(identifier).toLowerCase());
  if (!entry) return false;
  if (entry.expiresAt < Date.now()) {
    resetCodes.delete(String(identifier).toLowerCase());
    return false;
  }
  return entry.code === String(code).trim();
}

function clearResetCode(identifier) {
  resetCodes.delete(String(identifier).toLowerCase());
}

module.exports = {
  hashPassword,
  verifyPassword,
  needsRehash,
  enableSqlAuthPersistence,
  createToken,
  getSession,
  revokeToken,
  createTokenAsync,
  getSessionAsync,
  revokeTokenAsync,
  requireAuth,
  requireRole,
  createRateLimiter,
  createResetCode,
  verifyResetCode,
  clearResetCode,
  createResetCodeAsync,
  verifyResetCodeAsync,
  clearResetCodeAsync,
};
