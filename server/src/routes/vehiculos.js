const express = require('express');
const { sql, getPool } = require('../db');
const { asyncHandler, bad, notFound, text, number, idParam, toNum } = require('../utils');

const router = express.Router();

const SELECT_VEHICULO = `
  SELECT
    v.Id AS id,
    v.Marca AS marca,
    v.Modelo AS modelo,
    v.Anio AS anio,
    v.Placa AS placa,
    v.Color AS color,
    v.KilometrajeActual AS kilometrajeActual,
    v.Notas AS notas,
    CONVERT(char(10), v.FechaRegistro, 23) AS fechaRegistro,
    ISNULL((SELECT SUM(g.Monto) FROM dbo.vw_Gastos g WHERE g.VehiculoId = v.Id), 0) AS totalGastado,
    (SELECT COUNT(*) FROM dbo.Recordatorios r WHERE r.VehiculoId = v.Id AND r.Completado = 0) AS recordatoriosPendientes,
    (SELECT COUNT(*) FROM dbo.CambiosAceite c WHERE c.VehiculoId = v.Id) AS totalCambiosAceite,
    (SELECT COUNT(*) FROM dbo.Reparaciones r WHERE r.VehiculoId = v.Id) AS totalReparaciones,
    CONVERT(char(10), ua.Fecha, 23) AS ultimoAceiteFecha,
    ua.Kilometraje AS ultimoAceiteKm,
    ua.TipoAceite AS ultimoAceiteTipo,
    ua.ProximoKilometraje AS proximoAceiteKm,
    CONVERT(char(10), ua.ProximaFecha, 23) AS proximoAceiteFecha
  FROM dbo.Vehiculos v
  OUTER APPLY (
    SELECT TOP 1 c.Fecha, c.Kilometraje, c.TipoAceite, c.ProximoKilometraje, c.ProximaFecha
    FROM dbo.CambiosAceite c
    WHERE c.VehiculoId = v.Id
    ORDER BY c.Fecha DESC, c.Id DESC
  ) ua
`;

function mapVehiculo(row) {
  return {
    ...row,
    totalGastado: toNum(row.totalGastado),
    ultimoAceiteKm: toNum(row.ultimoAceiteKm),
    proximoAceiteKm: toNum(row.proximoAceiteKm),
  };
}

async function obtenerVehiculo(pool, id) {
  const result = await pool.request().input('id', sql.Int, id).query(`${SELECT_VEHICULO} WHERE v.Id = @id`);
  return result.recordset[0] ? mapVehiculo(result.recordset[0]) : null;
}

function validarVehiculo(body) {
  return {
    marca: text(body.marca, { required: true, max: 60, label: 'marca' }),
    modelo: text(body.modelo, { required: true, max: 80, label: 'modelo' }),
    anio: number(body.anio, { required: true, integer: true, min: 1900, max: 2100, label: 'año' }),
    placa: text(body.placa, { required: true, max: 20, label: 'placa' }),
    color: text(body.color, { max: 40, label: 'color' }),
    kilometrajeActual:
      body.kilometrajeActual === undefined || body.kilometrajeActual === null || body.kilometrajeActual === ''
        ? 0
        : number(body.kilometrajeActual, { required: true, integer: true, min: 0, label: 'kilometraje actual' }),
    notas: text(body.notas, { max: 500, label: 'notas' }),
  };
}

router.get('/', asyncHandler(async (req, res) => {
  const pool = await getPool();
  const result = await pool.request().query(`${SELECT_VEHICULO} ORDER BY v.FechaRegistro DESC, v.Id DESC`);
  res.json(result.recordset.map(mapVehiculo));
}));

router.get('/:id', asyncHandler(async (req, res) => {
  const id = idParam(req.params.id);
  const pool = await getPool();
  const vehiculo = await obtenerVehiculo(pool, id);
  if (!vehiculo) notFound('Vehículo no encontrado');
  res.json(vehiculo);
}));

router.post('/', asyncHandler(async (req, res) => {
  const data = validarVehiculo(req.body || {});
  const pool = await getPool();
  const result = await pool
    .request()
    .input('marca', sql.NVarChar(60), data.marca)
    .input('modelo', sql.NVarChar(80), data.modelo)
    .input('anio', sql.SmallInt, data.anio)
    .input('placa', sql.NVarChar(20), data.placa)
    .input('color', sql.NVarChar(40), data.color)
    .input('kilometrajeActual', sql.Int, data.kilometrajeActual)
    .input('notas', sql.NVarChar(500), data.notas)
    .query(`
      INSERT INTO dbo.Vehiculos (Marca, Modelo, Anio, Placa, Color, KilometrajeActual, Notas)
      OUTPUT INSERTED.Id AS id
      VALUES (@marca, @modelo, @anio, @placa, @color, @kilometrajeActual, @notas)
    `);
  const creado = await obtenerVehiculo(pool, result.recordset[0].id);
  res.status(201).json(creado);
}));

router.put('/:id', asyncHandler(async (req, res) => {
  const id = idParam(req.params.id);
  const data = validarVehiculo(req.body || {});
  const pool = await getPool();
  const existente = await obtenerVehiculo(pool, id);
  if (!existente) notFound('Vehículo no encontrado');

  await pool
    .request()
    .input('id', sql.Int, id)
    .input('marca', sql.NVarChar(60), data.marca)
    .input('modelo', sql.NVarChar(80), data.modelo)
    .input('anio', sql.SmallInt, data.anio)
    .input('placa', sql.NVarChar(20), data.placa)
    .input('color', sql.NVarChar(40), data.color)
    .input('kilometrajeActual', sql.Int, data.kilometrajeActual)
    .input('notas', sql.NVarChar(500), data.notas)
    .query(`
      UPDATE dbo.Vehiculos
      SET Marca = @marca, Modelo = @modelo, Anio = @anio, Placa = @placa,
          Color = @color, KilometrajeActual = @kilometrajeActual, Notas = @notas
      WHERE Id = @id
    `);

  res.json(await obtenerVehiculo(pool, id));
}));

router.delete('/:id', asyncHandler(async (req, res) => {
  const id = idParam(req.params.id);
  const pool = await getPool();
  const result = await pool.request().input('id', sql.Int, id).query('DELETE FROM dbo.Vehiculos WHERE Id = @id');
  if (!result.rowsAffected[0]) notFound('Vehículo no encontrado');
  res.status(204).end();
}));

module.exports = router;
module.exports.obtenerVehiculo = obtenerVehiculo;
