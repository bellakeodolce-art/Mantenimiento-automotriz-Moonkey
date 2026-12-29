const express = require('express');
const { sql, getPool } = require('../db');
const { asyncHandler, forbidden, notFound, text, number, dateOnly, idParam, toDate, toNum } = require('../utils');
const { esEmpleado, validarAccesoVehiculo } = require('../authz');

const router = express.Router();

const SELECT_ACEITE = `
  SELECT
    c.Id AS id,
    c.VehiculoId AS vehiculoId,
    CONVERT(char(10), c.Fecha, 23) AS fecha,
    c.Kilometraje AS kilometraje,
    c.TipoAceite AS tipoAceite,
    c.Litros AS litros,
    c.Costo AS costo,
    c.ProximoKilometraje AS proximoKilometraje,
    CONVERT(char(10), c.ProximaFecha, 23) AS proximaFecha,
    c.Taller AS taller,
    c.Notas AS notas,
    v.Marca + ' ' + v.Modelo AS vehiculo,
    v.Placa AS placa
  FROM dbo.CambiosAceite c
  INNER JOIN dbo.Vehiculos v ON v.Id = c.VehiculoId
`;

function mapAceite(row) {
  return {
    ...row,
    litros: toNum(row.litros),
    costo: toNum(row.costo),
    proximoKilometraje: toNum(row.proximoKilometraje),
  };
}

async function obtenerAceite(pool, id) {
  const result = await pool.request().input('id', sql.Int, id).query(`${SELECT_ACEITE} WHERE c.Id = @id`);
  return result.recordset[0] ? mapAceite(result.recordset[0]) : null;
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
      ${SELECT_ACEITE}
      WHERE (@vehiculoId IS NULL OR c.VehiculoId = @vehiculoId)
        AND (@clienteId IS NULL OR v.ClienteId = @clienteId)
      ORDER BY c.Fecha DESC, c.Id DESC
    `);
  res.json(result.recordset.map(mapAceite));
}));

router.post('/', asyncHandler(async (req, res) => {
  const body = req.body || {};
  const vehiculoId = number(body.vehiculoId, { required: true, integer: true, min: 1, label: 'vehículo' });
  const fecha = dateOnly(body.fecha, { required: true, label: 'fecha' });
  const kilometraje = number(body.kilometraje, { required: true, integer: true, min: 0, label: 'kilometraje' });
  const tipoAceite = text(body.tipoAceite, { required: true, max: 60, label: 'tipo de aceite' });
  const litros = number(body.litros, { min: 0.01, max: 100, label: 'litros' });
  const costo = number(body.costo, { min: 0, max: 999999999, label: 'costo' }) ?? 0;
  const proximoKilometraje = number(body.proximoKilometraje, {
    integer: true,
    min: kilometraje,
    max: 9999999,
    label: 'próximo kilometraje',
  });
  const proximaFecha = dateOnly(body.proximaFecha, { label: 'próxima fecha' });
  const taller = text(body.taller, { max: 100, label: 'taller' });
  const notas = text(body.notas, { max: 400, label: 'notas' });
  const descripcionRecordatorio =
    text(body.descripcionRecordatorio, { max: 300, label: 'descripción del recordatorio' }) ||
    `Próximo cambio de aceite (${tipoAceite})`;

  const pool = await getPool();
  await validarAccesoVehiculo(pool, vehiculoId, req);
  const tx = new sql.Transaction(pool);
  await tx.begin();

  try {
    const vehiculo = await new sql.Request(tx)
      .input('vehiculoId', sql.Int, vehiculoId)
      .query('SELECT Id FROM dbo.Vehiculos WHERE Id = @vehiculoId');
    if (!vehiculo.recordset[0]) notFound('Vehículo no encontrado');

    const insert = await new sql.Request(tx)
      .input('vehiculoId', sql.Int, vehiculoId)
      .input('fecha', sql.Date, toDate(fecha))
      .input('kilometraje', sql.Int, kilometraje)
      .input('tipoAceite', sql.NVarChar(60), tipoAceite)
      .input('litros', sql.Decimal(5, 2), litros)
      .input('costo', sql.Decimal(12, 2), costo)
      .input('proximoKilometraje', sql.Int, proximoKilometraje)
      .input('proximaFecha', sql.Date, toDate(proximaFecha))
      .input('taller', sql.NVarChar(100), taller)
      .input('notas', sql.NVarChar(400), notas)
      .query(`
        INSERT INTO dbo.CambiosAceite
          (VehiculoId, Fecha, Kilometraje, TipoAceite, Litros, Costo, ProximoKilometraje, ProximaFecha, Taller, Notas)
        VALUES
          (@vehiculoId, @fecha, @kilometraje, @tipoAceite, @litros, @costo, @proximoKilometraje, @proximaFecha, @taller, @notas);
        SELECT CAST(SCOPE_IDENTITY() AS INT) AS id;
      `);
    const nuevoId = insert.recordset[0].id;

    await new sql.Request(tx)
      .input('vehiculoId', sql.Int, vehiculoId)
      .input('kilometraje', sql.Int, kilometraje)
      .query(`
        UPDATE dbo.Vehiculos
        SET KilometrajeActual = CASE WHEN KilometrajeActual < @kilometraje THEN @kilometraje ELSE KilometrajeActual END
        WHERE Id = @vehiculoId
      `);

    await new sql.Request(tx)
      .input('vehiculoId', sql.Int, vehiculoId)
      .input('fecha', sql.Date, toDate(fecha))
      .query(`
        UPDATE dbo.Recordatorios
        SET Completado = 1, FechaCompletado = @fecha
        WHERE VehiculoId = @vehiculoId AND Completado = 0 AND Tipo = N'Cambio de aceite'
      `);

    if (proximoKilometraje !== null || proximaFecha !== null) {
      await new sql.Request(tx)
        .input('vehiculoId', sql.Int, vehiculoId)
        .input('descripcion', sql.NVarChar(300), descripcionRecordatorio)
        .input('fechaProgramada', sql.Date, toDate(proximaFecha))
        .input('kilometrajeProgramado', sql.Int, proximoKilometraje)
        .query(`
          INSERT INTO dbo.Recordatorios (VehiculoId, Tipo, Descripcion, FechaProgramada, KilometrajeProgramado)
          VALUES (@vehiculoId, N'Cambio de aceite', @descripcion, @fechaProgramada, @kilometrajeProgramado)
        `);
    }

    await tx.commit();
    res.status(201).json(await obtenerAceite(pool, nuevoId));
  } catch (err) {
    try {
      await tx.rollback();
    } catch {
      // la transacción ya fue revertida por el motor
    }
    throw err;
  }
}));

router.delete('/:id', asyncHandler(async (req, res) => {
  const id = idParam(req.params.id);
  const pool = await getPool();
  const registro = await pool
    .request()
    .input('id', sql.Int, id)
    .query(`
      SELECT c.Id, v.ClienteId
      FROM dbo.CambiosAceite c
      INNER JOIN dbo.Vehiculos v ON v.Id = c.VehiculoId
      WHERE c.Id = @id
    `);
  const actual = registro.recordset[0];
  if (!actual) notFound('Cambio de aceite no encontrado');
  if (!esEmpleado(req) && actual.ClienteId !== req.session.id) {
    forbidden('No tienes permiso sobre este cambio de aceite');
  }
  await pool.request().input('id', sql.Int, id).query('DELETE FROM dbo.CambiosAceite WHERE Id = @id');
  res.status(204).end();
}));

module.exports = router;
