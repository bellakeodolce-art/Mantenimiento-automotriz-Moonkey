const crypto = require('crypto');

const SECRET = process.env.AUTH_SECRET || 'jeep-service-editorial-secret';
const SESSION_TTL_MS = 1000 * 60 * 60 * 24;
const sessions = new Map();
const resetCodes = new Map();

function hashPassword(value) {
  return crypto.createHash('sha256').update(`${SECRET}:${value}`).digest('hex');
}

function verifyPassword(value, hash) {
  if (!hash) return false;
  const expected = Buffer.from(String(hash), 'utf8');
  const actual = Buffer.from(hashPassword(value), 'utf8');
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

function requireAuth(req, res, next) {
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
  resetCodes.set(String(identifier).toLowerCase(), { code, expiresAt: now + 15 * 60 * 1000 });
  return code;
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
  createToken,
  getSession,
  revokeToken,
  requireAuth,
  requireRole,
  createRateLimiter,
  createResetCode,
  verifyResetCode,
  clearResetCode,
};
