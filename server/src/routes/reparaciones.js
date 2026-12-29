const express = require('express');
const { sql, getPool } = require('../db');
const { asyncHandler, notFound, text, number, dateOnly, idParam, toDate, toNum } = require('../utils');
const { requireRole } = require('../security');
const { esEmpleado } = require('../authz');

const router = express.Router();

const SELECT_REPARACION = `
  SELECT
    r.Id AS id,
    r.VehiculoId AS vehiculoId,
    CONVERT(char(10), r.Fecha, 23) AS fecha,
    r.Descripcion AS descripcion,
    r.Taller AS taller,
    r.Kilometraje AS kilometraje,
    r.Costo AS costo,
    v.Marca + ' ' + v.Modelo AS vehiculo,
    v.Placa AS placa
  FROM dbo.Reparaciones r
  INNER JOIN dbo.Vehiculos v ON v.Id = r.VehiculoId
`;

function mapReparacion(row) {
  return { ...row, costo: toNum(row.costo) };
}

router.get('/', asyncHandler(async (req, res) => {
  const vehiculoId = req.query.vehiculoId ? idParam(req.query.vehiculoId, 'vehiculoId') : null;
  const clienteId = esEmpleado(req) ? null : req.session.id;
  const pool = await getPool();
  const result = await pool
    .request()
    .input('vehiculoId', sql.Int, vehiculoId)
    .input('clienteId', sql.Int, clienteId)
    .query(`
      ${SELECT_REPARACION}
      WHERE (@vehiculoId IS NULL OR r.VehiculoId = @vehiculoId)
        AND (@clienteId IS NULL OR v.ClienteId = @clienteId)
      ORDER BY r.Fecha DESC, r.Id DESC
    `);
  res.json(result.recordset.map(mapReparacion));
}));

router.post('/', requireRole('empleado'), asyncHandler(async (req, res) => {
  const body = req.body || {};
  const vehiculoId = number(body.vehiculoId, { required: true, integer: true, min: 1, label: 'vehículo' });
  const fecha = dateOnly(body.fecha, { required: true, label: 'fecha' });
  const descripcion = text(body.descripcion, { required: true, max: 500, label: 'descripción' });
  const taller = text(body.taller, { max: 100, label: 'taller' });
  const kilometraje = number(body.kilometraje, { integer: true, min: 0, max: 9999999, label: 'kilometraje' });
  const costo = number(body.costo, { min: 0, max: 999999999, label: 'costo' }) ?? 0;

  const pool = await getPool();
  const vehiculo = await pool
    .request()
    .input('vehiculoId', sql.Int, vehiculoId)
    .query('SELECT Id FROM dbo.Vehiculos WHERE Id = @vehiculoId');
  if (!vehiculo.recordset[0]) notFound('Vehículo no encontrado');

  const insert = await pool
    .request()
    .input('vehiculoId', sql.Int, vehiculoId)
    .input('fecha', sql.Date, toDate(fecha))
    .input('descripcion', sql.NVarChar(500), descripcion)
    .input('taller', sql.NVarChar(100), taller)
    .input('kilometraje', sql.Int, kilometraje)
    .input('costo', sql.Decimal(12, 2), costo)
    .query(`
      INSERT INTO dbo.Reparaciones (VehiculoId, Fecha, Descripcion, Taller, Kilometraje, Costo)
      VALUES (@vehiculoId, @fecha, @descripcion, @taller, @kilometraje, @costo);
      SELECT CAST(SCOPE_IDENTITY() AS INT) AS id;
    `);
  const nuevoId = insert.recordset[0].id;

  if (kilometraje !== null) {
    await pool
      .request()
      .input('vehiculoId', sql.Int, vehiculoId)
      .input('kilometraje', sql.Int, kilometraje)
      .query(`
        UPDATE dbo.Vehiculos
        SET KilometrajeActual = CASE WHEN KilometrajeActual < @kilometraje THEN @kilometraje ELSE KilometrajeActual END
        WHERE Id = @vehiculoId
      `);
  }

  const creado = await pool.request().input('id', sql.Int, nuevoId).query(`${SELECT_REPARACION} WHERE r.Id = @id`);
  res.status(201).json(mapReparacion(creado.recordset[0]));
}));

router.delete('/:id', requireRole('empleado'), asyncHandler(async (req, res) => {
  const id = idParam(req.params.id);
  const pool = await getPool();
  const result = await pool.request().input('id', sql.Int, id).query('DELETE FROM dbo.Reparaciones WHERE Id = @id');
  if (!result.rowsAffected[0]) notFound('Reparación no encontrada');
  res.status(204).end();
}));

module.exports = router;
