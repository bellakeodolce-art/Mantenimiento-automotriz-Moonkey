const express = require('express');
const { sql, getPool } = require('../db');
const { asyncHandler, bad, forbidden, notFound, text, number, dateOnly, idParam, toDate } = require('../utils');
const { estadoRecordatorio, hoyISO, ORDEN_ESTADO } = require('../helpers');
const { esEmpleado, validarAccesoVehiculo } = require('../authz');

const router = express.Router();

const SELECT_RECORDATORIO = `
  SELECT
    r.Id AS id,
    r.VehiculoId AS vehiculoId,
    r.Tipo AS tipo,
    r.Descripcion AS descripcion,
    CONVERT(char(10), r.FechaProgramada, 23) AS fechaProgramada,
    r.KilometrajeProgramado AS kilometrajeProgramado,
    CAST(r.Completado AS BIT) AS completado,
    CONVERT(char(10), r.FechaCompletado, 23) AS fechaCompletado,
    v.Marca + ' ' + v.Modelo AS vehiculo,
    v.Placa AS placa,
    v.KilometrajeActual AS kilometrajeActual
  FROM dbo.Recordatorios r
  INNER JOIN dbo.Vehiculos v ON v.Id = r.VehiculoId
`;

function mapRecordatorio(row) {
  const base = {
    ...row,
    completado: Boolean(row.completado),
    kilometrajeProgramado: row.kilometrajeProgramado === null ? null : Number(row.kilometrajeProgramado),
  };
  return { ...base, estado: estadoRecordatorio(base) };
}

async function obtenerRecordatorio(pool, id) {
  const result = await pool.request().input('id', sql.Int, id).query(`${SELECT_RECORDATORIO} WHERE r.Id = @id`);
  return result.recordset[0] ? mapRecordatorio(result.recordset[0]) : null;
}

async function listarRecordatorios(pool, vehiculoId = null, clienteId = null) {
  const result = await pool
    .request()
    .input('vehiculoId', sql.Int, vehiculoId)
    .input('clienteId', sql.Int, clienteId)
    .query(`
      ${SELECT_RECORDATORIO}
      WHERE (@vehiculoId IS NULL OR r.VehiculoId = @vehiculoId)
        AND (@clienteId IS NULL OR v.ClienteId = @clienteId)
      ORDER BY r.FechaRegistro DESC, r.Id DESC
    `);
  return result.recordset.map(mapRecordatorio);
}

router.get('/', asyncHandler(async (req, res) => {
  const vehiculoId = req.query.vehiculoId ? idParam(req.query.vehiculoId, 'vehiculoId') : null;
  const estado = req.query.estado ? String(req.query.estado).toLowerCase() : null;
  const pool = await getPool();

  let items = await listarRecordatorios(pool, vehiculoId, esEmpleado(req) ? null : req.session.id);

  if (estado === 'pendientes') items = items.filter((r) => !r.completado);
  else if (estado === 'completados') items = items.filter((r) => r.completado);
  else if (estado === 'vencidos') items = items.filter((r) => r.estado === 'vencido');
  else if (estado === 'proximos') items = items.filter((r) => r.estado === 'proximo');
  else if (estado === 'alertas') items = items.filter((r) => r.estado === 'vencido' || r.estado === 'proximo');

  items.sort((a, b) => {
    const porEstado = ORDEN_ESTADO[a.estado] - ORDEN_ESTADO[b.estado];
    if (porEstado !== 0) return porEstado;
    const fechaA = a.fechaProgramada || '9999-12-31';
    const fechaB = b.fechaProgramada || '9999-12-31';
    if (fechaA !== fechaB) return fechaA < fechaB ? -1 : 1;
    return (a.kilometrajeProgramado ?? 99999999) - (b.kilometrajeProgramado ?? 99999999);
  });

  res.json(items);
}));

router.post('/', asyncHandler(async (req, res) => {
  const body = req.body || {};
  const vehiculoId = number(body.vehiculoId, { required: true, integer: true, min: 1, label: 'vehículo' });
  const tipo = text(body.tipo, { required: true, max: 50, label: 'tipo' });
  const descripcion = text(body.descripcion, { max: 300, label: 'descripción' });
  const fechaProgramada = dateOnly(body.fechaProgramada, { label: 'fecha programada' });
  const kilometrajeProgramado = number(body.kilometrajeProgramado, {
    integer: true,
    min: 0,
    max: 9999999,
    label: 'kilometraje programado',
  });

  if (fechaProgramada === null && kilometrajeProgramado === null) {
    bad('Debes indicar una fecha programada o un kilometraje programado');
  }

  const pool = await getPool();
  await validarAccesoVehiculo(pool, vehiculoId, req);

  const insert = await pool
    .request()
    .input('vehiculoId', sql.Int, vehiculoId)
    .input('tipo', sql.NVarChar(50), tipo)
    .input('descripcion', sql.NVarChar(300), descripcion)
    .input('fechaProgramada', sql.Date, toDate(fechaProgramada))
    .input('kilometrajeProgramado', sql.Int, kilometrajeProgramado)
    .query(`
      INSERT INTO dbo.Recordatorios (VehiculoId, Tipo, Descripcion, FechaProgramada, KilometrajeProgramado)
      VALUES (@vehiculoId, @tipo, @descripcion, @fechaProgramada, @kilometrajeProgramado);
      SELECT CAST(SCOPE_IDENTITY() AS INT) AS id;
    `);

  res.status(201).json(await obtenerRecordatorio(pool, insert.recordset[0].id));
}));

router.patch('/:id/completar', asyncHandler(async (req, res) => {
  const id = idParam(req.params.id);
  const fecha = dateOnly((req.body || {}).fecha, { label: 'fecha de completado' }) || hoyISO();
  const pool = await getPool();
  const registro = await pool
    .request()
    .input('id', sql.Int, id)
    .query(`
      SELECT r.Id, v.ClienteId
      FROM dbo.Recordatorios r
      INNER JOIN dbo.Vehiculos v ON v.Id = r.VehiculoId
      WHERE r.Id = @id
    `);
  const actual = registro.recordset[0];
  if (!actual) notFound('Recordatorio no encontrado');
  if (!esEmpleado(req) && actual.ClienteId !== req.session.id) {
    forbidden('No tienes permiso sobre este recordatorio');
  }

  const result = await pool
    .request()
    .input('id', sql.Int, id)
    .input('fecha', sql.Date, toDate(fecha))
    .query('UPDATE dbo.Recordatorios SET Completado = 1, FechaCompletado = @fecha WHERE Id = @id');

  if (!result.rowsAffected[0]) notFound('Recordatorio no encontrado');
  res.json(await obtenerRecordatorio(pool, id));
}));

router.delete('/:id', asyncHandler(async (req, res) => {
  const id = idParam(req.params.id);
  const pool = await getPool();
  const registro = await pool
    .request()
    .input('id', sql.Int, id)
    .query(`
      SELECT r.Id, v.ClienteId
      FROM dbo.Recordatorios r
      INNER JOIN dbo.Vehiculos v ON v.Id = r.VehiculoId
      WHERE r.Id = @id
    `);
  const actual = registro.recordset[0];
  if (!actual) notFound('Recordatorio no encontrado');
  if (!esEmpleado(req) && actual.ClienteId !== req.session.id) {
    forbidden('No tienes permiso sobre este recordatorio');
  }
  await pool.request().input('id', sql.Int, id).query('DELETE FROM dbo.Recordatorios WHERE Id = @id');
  res.status(204).end();
}));

module.exports = router;
module.exports.obtenerRecordatorio = obtenerRecordatorio;
module.exports.listarRecordatorios = listarRecordatorios;
