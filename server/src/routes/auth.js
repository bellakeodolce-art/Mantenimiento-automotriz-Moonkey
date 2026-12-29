const express = require('express');
const { sql, getPool, withTransaction } = require('../db');
const { asyncHandler, bad, conflict, notFound, text } = require('../utils');
const {
  hashPassword,
  verifyPassword,
  needsRehash,
  createTokenAsync,
  getSessionAsync,
  revokeTokenAsync,
  createRateLimiter,
  createResetCodeAsync,
  verifyResetCodeAsync,
  clearResetCodeAsync,
} = require('../security');

const router = express.Router();

const WINDOW_MS = 15 * 60 * 1000;
const ipOf = (req) => req.ip || req.socket?.remoteAddress || 'unknown';
const bodyKey = (field) => (req) => String(req.body?.[field] || '').trim().toLowerCase();

const loginLimiter = createRateLimiter({
  windowMs: WINDOW_MS,
  max: 15,
  keyGenerator: (req) => `login|${ipOf(req)}|${bodyKey('identificador')(req)}`,
  message: 'Demasiados intentos de inicio de sesión. Intenta de nuevo en unos minutos.',
});
const activatePreviewLimiter = createRateLimiter({
  windowMs: WINDOW_MS,
  max: 20,
  keyGenerator: (req) => `activar-preview|${ipOf(req)}|${bodyKey('telefono')(req)}`,
});
const activateLimiter = createRateLimiter({
  windowMs: WINDOW_MS,
  max: 15,
  keyGenerator: (req) => `activar|${ipOf(req)}|${bodyKey('telefono')(req)}`,
  message: 'Demasiados intentos de activación. Intenta de nuevo en unos minutos.',
});
const recoverLimiter = createRateLimiter({
  windowMs: WINDOW_MS,
  max: 8,
  keyGenerator: (req) => `recuperar|${ipOf(req)}|${bodyKey('identificador')(req)}`,
  message: 'Demasiadas solicitudes de recuperación. Intenta de nuevo en unos minutos.',
});
const confirmRecoverLimiter = createRateLimiter({
  windowMs: WINDOW_MS,
  max: 10,
  keyGenerator: (req) => `recuperar-confirmar|${ipOf(req)}|${bodyKey('identificador')(req)}`,
  message: 'Demasiados intentos de verificación. Intenta de nuevo en unos minutos.',
});

async function vehiculosDeCliente(pool, clienteId) {
  const result = await pool
    .request()
    .input('clienteId', sql.Int, clienteId)
    .query(`
      SELECT v.Id AS id, v.Marca AS marca, v.Modelo AS modelo, v.Anio AS anio, v.Placa AS placa,
             v.Color AS color, v.KilometrajeActual AS kilometrajeActual, v.VIN AS vin,
             v.EspecificacionAceite AS especificacionAceite
      FROM dbo.Vehiculos v
      WHERE v.ClienteId = @clienteId
      ORDER BY v.Id
    `);
  return result.recordset;
}

async function buscarCliente(pool, identificador) {
  const result = await pool
    .request()
    .input('identificador', sql.NVarChar(120), identificador)
    .query(`
      SELECT DISTINCT c.Id, c.NombreCompleto, c.Telefono, c.Correo, c.PasswordHash, c.CuentaActiva
      FROM dbo.Clientes c
      LEFT JOIN dbo.Vehiculos v ON v.ClienteId = c.Id
      WHERE c.Correo = @identificador OR c.Telefono = @identificador OR v.Placa = @identificador
    `);
  return result.recordset[0] || null;
}

async function buscarEmpleado(pool, identificador) {
  const result = await pool
    .request()
    .input('identificador', sql.NVarChar(120), identificador)
    .query(`
      SELECT TOP 1 Id, CodigoEmpleado, NombreCompleto, Sucursal, Correo, PinHash
      FROM dbo.Empleados
      WHERE Activo = 1 AND (CodigoEmpleado = @identificador OR Correo = @identificador)
    `);
  return result.recordset[0] || null;
}

async function datosOrdenActual(pool, vehiculoId) {
  const result = await pool
    .request()
    .input('vehiculoId', sql.Int, vehiculoId)
    .query(`
      SELECT TOP 1
        o.Id AS id, o.Folio AS folio, o.Bahia AS bahia, o.DescripcionTrabajo AS descripcionTrabajo,
        o.EstadoGeneral AS estadoGeneral, o.PorcentajeAvance AS porcentajeAvance,
        o.TotalEstimado AS totalEstimado, o.CotizacionEstado AS cotizacionEstado,
        CONVERT(char(10), o.CreadoEn, 23) AS fechaCreacion
      FROM dbo.OrdenesServicio o
      WHERE o.VehiculoId = @vehiculoId
      ORDER BY o.CreadoEn DESC, o.Id DESC
    `);
  return result.recordset[0] || null;
}

router.post('/login', loginLimiter, asyncHandler(async (req, res) => {
  const body = req.body || {};
  const role = body.role === 'empleado' ? 'empleado' : 'cliente';
  const identificador = text(body.identificador, { required: true, max: 120, label: 'usuario' });
  const password = text(body.password, { required: true, max: 120, label: 'contraseña' });
  const pool = await getPool();

  if (role === 'empleado') {
    const empleado = await buscarEmpleado(pool, identificador);
    if (!empleado || !verifyPassword(password, empleado.PinHash)) {
      return res.status(401).json({ error: 'Código o contraseña de asesor incorrectos' });
    }
    if (needsRehash(empleado.PinHash)) {
      await pool
        .request()
        .input('id', sql.Int, empleado.Id)
        .input('hash', sql.NVarChar(256), hashPassword(password))
        .query('UPDATE dbo.Empleados SET PinHash = @hash WHERE Id = @id');
    }
    const perfil = {
      id: empleado.Id,
      role: 'empleado',
      codigo: empleado.CodigoEmpleado,
      nombre: empleado.NombreCompleto,
      sucursal: empleado.Sucursal,
      correo: empleado.Correo,
    };
    const token = await createTokenAsync({ role: 'empleado', id: empleado.Id, nombre: empleado.NombreCompleto });
    return res.json({ token, perfil, vehiculos: [] });
  }

  const cliente = await buscarCliente(pool, identificador);
  if (!cliente || !cliente.CuentaActiva || !verifyPassword(password, cliente.PasswordHash)) {
    return res.status(401).json({ error: 'Correo, placa o contraseña incorrectos' });
  }
  if (needsRehash(cliente.PasswordHash)) {
    await pool
      .request()
      .input('id', sql.Int, cliente.Id)
      .input('hash', sql.NVarChar(256), hashPassword(password))
      .query('UPDATE dbo.Clientes SET PasswordHash = @hash WHERE Id = @id');
  }
  const vehiculos = await vehiculosDeCliente(pool, cliente.Id);
  const perfil = {
    id: cliente.Id,
    role: 'cliente',
    nombre: cliente.NombreCompleto,
    telefono: cliente.Telefono,
    correo: cliente.Correo,
    vehiculos: vehiculos.map((v) => ({ id: v.id, placa: v.placa })),
  };
  const token = await createTokenAsync({ role: 'cliente', id: cliente.Id, nombre: cliente.NombreCompleto });
  res.json({ token, perfil, vehiculos });
}));

router.post('/logout', asyncHandler(async (req, res) => {
  const token = req.headers['x-auth-token'];
  await revokeTokenAsync(token);
  res.json({ ok: true });
}));

router.get('/me', asyncHandler(async (req, res) => {
  const session = await getSessionAsync(req.headers['x-auth-token']);
  if (!session) return res.status(401).json({ error: 'Sesión no válida o expirada' });
  res.json({ perfil: session });
}));

router.post('/activar/preview', activatePreviewLimiter, asyncHandler(async (req, res) => {
  const body = req.body || {};
  const codigo = text(body.codigo, { required: true, max: 20, label: 'código de invitación' });
  const telefono = text(body.telefono, { required: true, max: 30, label: 'teléfono' });
  const pool = await getPool();

  const result = await pool
    .request()
    .input('codigo', sql.NVarChar(20), codigo.toUpperCase())
    .input('telefono', sql.NVarChar(30), telefono)
    .query(`
      SELECT ca.Id AS codigoId, ca.Codigo AS codigo, ca.Usado AS usado,
             c.Id AS clienteId, c.NombreCompleto AS clienteNombre, c.Correo AS clienteCorreo,
             v.Id AS vehiculoId, v.Marca AS marca, v.Modelo AS modelo, v.Anio AS anio,
             v.Color AS color, v.Placa AS placa, v.VIN AS vin, v.KilometrajeActual AS kilometrajeActual
      FROM dbo.CodigosAcceso ca
      INNER JOIN dbo.Clientes c ON c.Id = ca.ClienteId
      INNER JOIN dbo.Vehiculos v ON v.Id = ca.VehiculoId
      WHERE ca.Codigo = @codigo AND c.Telefono = @telefono
        AND ca.Usado = 0 AND ca.ExpiraEn >= SYSDATETIME()
    `);
  const row = result.recordset[0];
  if (!row) return res.status(404).json({ error: 'Código inválido, expirado o teléfono incorrecto' });
  const orden = await datosOrdenActual(pool, row.vehiculoId);
  res.json({
    codigo: row.codigo,
    cliente: { id: row.clienteId, nombre: row.clienteNombre, correo: row.clienteCorreo },
    vehiculo: {
      id: row.vehiculoId,
      marca: row.marca,
      modelo: row.modelo,
      anio: row.anio,
      color: row.color,
      placa: row.placa,
      vin: row.vin,
      kilometrajeActual: row.kilometrajeActual,
    },
    orden,
  });
}));

router.post('/activar', activateLimiter, asyncHandler(async (req, res) => {
  const body = req.body || {};
  const codigo = text(body.codigo, { required: true, max: 20, label: 'código de invitación' });
  const telefono = text(body.telefono, { required: true, max: 30, label: 'teléfono' });
  const password = text(body.password, { required: true, max: 120, label: 'contraseña' });
  if (password.length < 6) bad('La contraseña debe tener al menos 6 caracteres');
  const pool = await getPool();

  const result = await pool
    .request()
    .input('codigo', sql.NVarChar(20), codigo.toUpperCase())
    .input('telefono', sql.NVarChar(30), telefono)
    .query(`
      SELECT ca.Id AS codigoId, ca.ClienteId, ca.VehiculoId, c.NombreCompleto, c.Telefono, c.Correo
      FROM dbo.CodigosAcceso ca
      INNER JOIN dbo.Clientes c ON c.Id = ca.ClienteId
      WHERE ca.Codigo = @codigo AND c.Telefono = @telefono
        AND ca.Usado = 0 AND ca.ExpiraEn >= SYSDATETIME()
    `);
  const row = result.recordset[0];
  if (!row) notFound('Código inválido, expirado o teléfono incorrecto');

  await withTransaction(pool, async (tx) => {
    const actualizado = await new sql.Request(tx)
      .input('codigoId', sql.Int, row.codigoId)
      .query('UPDATE dbo.CodigosAcceso SET Usado = 1 WHERE Id = @codigoId AND Usado = 0');
    if (!actualizado.rowsAffected[0]) conflict('El código de invitación ya fue utilizado');
    await new sql.Request(tx)
      .input('clienteId', sql.Int, row.ClienteId)
      .input('passwordHash', sql.NVarChar(256), hashPassword(password))
      .query('UPDATE dbo.Clientes SET PasswordHash = @passwordHash, CuentaActiva = 1 WHERE Id = @clienteId');
  });

  const vehiculos = await vehiculosDeCliente(pool, row.ClienteId);
  const perfil = {
    id: row.ClienteId,
    role: 'cliente',
    nombre: row.NombreCompleto,
    telefono: row.Telefono,
    correo: row.Correo,
    vehiculos: vehiculos.map((v) => ({ id: v.id, placa: v.placa })),
  };
  const token = await createTokenAsync({ role: 'cliente', id: row.ClienteId, nombre: row.NombreCompleto });
  res.json({ token, perfil, vehiculos });
}));

router.post('/recuperar', recoverLimiter, asyncHandler(async (req, res) => {
  const body = req.body || {};
  const role = body.role === 'empleado' ? 'empleado' : 'cliente';
  const identificador = text(body.identificador, { required: true, max: 120, label: 'correo o teléfono' });
  const pool = await getPool();

  const existe = role === 'empleado' ? await buscarEmpleado(pool, identificador) : await buscarCliente(pool, identificador);
  if (!existe) notFound('No encontramos una cuenta con esos datos');

  const codigo = await createResetCodeAsync(identificador);
  res.json({
    ok: true,
    mensaje: 'Enviamos un código de verificación de 6 dígitos.',
    ...(process.env.NODE_ENV !== 'production' ? { codigoDemo: codigo } : {}),
  });
}));

router.post('/recuperar/confirmar', confirmRecoverLimiter, asyncHandler(async (req, res) => {
  const body = req.body || {};
  const role = body.role === 'empleado' ? 'empleado' : 'cliente';
  const identificador = text(body.identificador, { required: true, max: 120, label: 'correo o teléfono' });
  const codigo = text(body.codigo, { required: true, max: 10, label: 'código' });
  const password = text(body.password, { required: true, max: 120, label: 'nueva contraseña' });
  if (password.length < 6) bad('La contraseña debe tener al menos 6 caracteres');
  if (!(await verifyResetCodeAsync(identificador, codigo))) return res.status(400).json({ error: 'Código de verificación inválido o expirado' });

  const pool = await getPool();
  if (role === 'empleado') {
    const empleado = await buscarEmpleado(pool, identificador);
    if (!empleado) notFound('No encontramos una cuenta con esos datos');
    await pool
      .request()
      .input('id', sql.Int, empleado.Id)
      .input('hash', sql.NVarChar(256), hashPassword(password))
      .query('UPDATE dbo.Empleados SET PinHash = @hash WHERE Id = @id');
  } else {
    const cliente = await buscarCliente(pool, identificador);
    if (!cliente) notFound('No encontramos una cuenta con esos datos');
    await pool
      .request()
      .input('id', sql.Int, cliente.Id)
      .input('hash', sql.NVarChar(256), hashPassword(password))
      .query('UPDATE dbo.Clientes SET PasswordHash = @hash, CuentaActiva = 1 WHERE Id = @id');
  }
  await clearResetCodeAsync(identificador);
  res.json({ ok: true, mensaje: 'Contraseña actualizada correctamente.' });
}));

module.exports = router;
