const crypto = require('crypto');

const SECRET = process.env.AUTH_SECRET || 'jeep-service-editorial-secret';
const sessions = new Map();
const resetCodes = new Map();

function hashPassword(value) {
  return crypto.createHash('sha256').update(`${SECRET}:${value}`).digest('hex');
}

function verifyPassword(value, hash) {
  if (!hash) return false;
  return hashPassword(value) === hash;
}

function createToken(payload) {
  const token = crypto.randomBytes(24).toString('hex');
  sessions.set(token, { ...payload, createdAt: Date.now() });
  return token;
}

function getSession(token) {
  if (!token) return null;
  return sessions.get(String(token)) || null;
}

function revokeToken(token) {
  if (token) sessions.delete(String(token));
}

function createResetCode(identifier) {
  const code = String(Math.floor(100000 + Math.random() * 900000));
  resetCodes.set(String(identifier).toLowerCase(), { code, expiresAt: Date.now() + 15 * 60 * 1000 });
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
  createResetCode,
  verifyResetCode,
  clearResetCode,
};
