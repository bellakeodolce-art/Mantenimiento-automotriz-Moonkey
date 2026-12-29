const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const {
  hashPassword,
  verifyPassword,
  needsRehash,
  createToken,
  getSession,
  revokeToken,
  requireAuth,
  requireRole,
  createRateLimiter,
  createResetCode,
  verifyResetCode,
  clearResetCode,
} = require('../src/security');

function mockRes() {
  return {
    statusCode: 200,
    body: null,
    headers: {},
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
    setHeader(name, value) {
      this.headers[String(name).toLowerCase()] = value;
    },
  };
}

test('hashPassword genera hashes scrypt únicos, verificables y rechaza valores distintos', () => {
  const hashA = hashPassword('jeep1234');
  const hashB = hashPassword('jeep1234');
  assert.match(hashA, /^scrypt\$[0-9a-f]{32}\$[0-9a-f]{128}$/);
  assert.notEqual(hashA, hashB);
  assert.equal(needsRehash(hashA), false);
  assert.equal(verifyPassword('jeep1234', hashA), true);
  assert.equal(verifyPassword('jeep1234', hashB), true);
  assert.equal(verifyPassword('incorrecta', hashA), false);
  assert.equal(verifyPassword('jeep1234', null), false);
  assert.equal(verifyPassword('jeep1234', 'scrypt$bad$short'), false);
});

test('verifyPassword mantiene compatibilidad con hashes SHA-256 heredados y marca needsRehash', () => {
  const secret = process.env.AUTH_SECRET || 'jeep-service-editorial-secret';
  const legacyHash = crypto.createHash('sha256').update(`${secret}:jeep1234`).digest('hex');
  assert.equal(needsRehash(legacyHash), true);
  assert.equal(verifyPassword('jeep1234', legacyHash), true);
  assert.equal(verifyPassword('otra', legacyHash), false);
});

test('sesiones: crear, consultar, expirar por token inválido y revocar', () => {
  const token = createToken({ role: 'cliente', id: 7, nombre: 'Prueba' });
  const session = getSession(token);
  assert.equal(session.role, 'cliente');
  assert.equal(session.id, 7);
  assert.equal(getSession('token-inexistente'), null);
  assert.equal(getSession(undefined), null);
  revokeToken(token);
  assert.equal(getSession(token), null);
});

test('requireAuth permite sesión válida y responde 401 sin token', () => {
  const token = createToken({ role: 'empleado', id: 1, nombre: 'Asesor' });
  const reqOk = { headers: { 'x-auth-token': token } };
  let nextCalled = false;
  requireAuth(reqOk, mockRes(), () => { nextCalled = true; });
  assert.equal(nextCalled, true);
  assert.equal(reqOk.session.id, 1);

  const res = mockRes();
  let nextInvalid = false;
  requireAuth({ headers: {} }, res, () => { nextInvalid = true; });
  assert.equal(nextInvalid, false);
  assert.equal(res.statusCode, 401);
  assert.match(res.body.error, /Sesión/);
  revokeToken(token);
});

test('requireRole permite roles autorizados y responde 401/403', () => {
  const middleware = requireRole('empleado');
  let nextCalled = false;
  middleware({ session: { role: 'empleado', id: 1 } }, mockRes(), () => { nextCalled = true; });
  assert.equal(nextCalled, true);

  const resForbidden = mockRes();
  let nextForbidden = false;
  middleware({ session: { role: 'cliente', id: 2 } }, resForbidden, () => { nextForbidden = true; });
  assert.equal(nextForbidden, false);
  assert.equal(resForbidden.statusCode, 403);

  const resUnauth = mockRes();
  middleware({}, resUnauth, () => {});
  assert.equal(resUnauth.statusCode, 401);
});

test('createRateLimiter bloquea tras el máximo con 429 y Retry-After', () => {
  const limiter = createRateLimiter({ windowMs: 10000, max: 2, message: 'Límite de prueba' });
  let allowed = 0;

  for (let i = 0; i < 2; i += 1) {
    limiter({ ip: '10.0.0.1' }, mockRes(), () => { allowed += 1; });
  }
  assert.equal(allowed, 2);

  const blocked = mockRes();
  let nextBlocked = false;
  limiter({ ip: '10.0.0.1' }, blocked, () => { nextBlocked = true; });
  assert.equal(nextBlocked, false);
  assert.equal(blocked.statusCode, 429);
  assert.equal(blocked.body.error, 'Límite de prueba');
  assert.ok(Number(blocked.headers['retry-after']) > 0);

  let otherAllowed = false;
  limiter({ ip: '10.0.0.2' }, mockRes(), () => { otherAllowed = true; });
  assert.equal(otherAllowed, true);
});

test('createRateLimiter usa keyGenerator personalizado', () => {
  const limiter = createRateLimiter({
    windowMs: 10000,
    max: 1,
    keyGenerator: (req) => `${req.ip}|${req.body?.identificador || ''}`,
  });
  let first = false;
  let second = false;
  limiter({ ip: '10.0.0.1', body: { identificador: 'cuenta-a' } }, mockRes(), () => { first = true; });
  limiter({ ip: '10.0.0.1', body: { identificador: 'cuenta-b' } }, mockRes(), () => { second = true; });
  assert.equal(first, true);
  assert.equal(second, true);
});

test('códigos de recuperación: se generan, verifican y limpian', () => {
  const code = createResetCode('Usuario@Ejemplo.com');
  assert.match(code, /^\d{6}$/);
  assert.equal(verifyResetCode('usuario@ejemplo.com', code), true);
  assert.equal(verifyResetCode('usuario@ejemplo.com', ` ${code} `), true);
  assert.equal(verifyResetCode('usuario@ejemplo.com', '000000'), false);
  assert.equal(verifyResetCode('otro@ejemplo.com', code), false);
  clearResetCode('usuario@ejemplo.com');
  assert.equal(verifyResetCode('usuario@ejemplo.com', code), false);
});
