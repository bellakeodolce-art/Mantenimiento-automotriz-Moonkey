const express = require('express');
const { sql, getPool } = require('../db');
const { asyncHandler, bad, forbidden, notFound, text, number, dateOnly, idParam, toDate, toNum } = require('../utils');
const { esEmpleado, validarAccesoVehiculo } = require('../authz');

const router = express.Router();

const FROM_GASTOS = `
  FROM dbo.vw_Gastos g
  INNER JOIN dbo.Vehiculos v ON v.Id = g.VehiculoId
  WHERE (@vehiculoId IS NULL OR g.VehiculoId = @vehiculoId)
    AND (@clienteId IS NULL OR v.ClienteId = @clienteId)
    AND (@categoria IS NULL OR g.Categoria = @categoria)
    AND (@desde IS NULL OR g.Fecha >= @desde)
    AND (@hasta IS NULL OR g.Fecha <= @hasta)
`;

const ORIGENES = {
  aceite: 'dbo.CambiosAceite',
  reparacion: 'dbo.Reparaciones',
  gasto: 'dbo.Gastos',
};

router.get('/', asyncHandler(async (req, res) => {
  const vehiculoId = req.query.vehiculoId ? idParam(req.query.vehiculoId, 'vehiculoId') : null;
  const categoria = req.query.categoria ? String(req.query.categoria) : null;
  const desde = req.query.desde ? dateOnly(req.query.desde, { label: 'desde' }) : null;
  const hasta = req.query.hasta ? dateOnly(req.query.hasta, { label: 'hasta' }) : null;
  const clienteId = esEmpleado(req) ? null : req.session.id;

  const pool = await getPool();
  const request = () =>
    pool
      .request()
      .input('vehiculoId', sql.Int, vehiculoId)
      .input('clienteId', sql.Int, clienteId)
      .input('categoria', sql.NVarChar(40), categoria)
      .input('desde', sql.Date, toDate(desde))
      .input('hasta', sql.Date, toDate(hasta));

  const itemsResult = await request().query(`
    SELECT
      g.Id AS id,
      g.VehiculoId AS vehiculoId,
      CONVERT(char(10), g.Fecha, 23) AS fecha,
      g.Categoria AS categoria,
      g.Descripcion AS descripcion,
      g.Monto AS monto,
      g.Origen AS origen,
      v.Marca + ' ' + v.Modelo AS vehiculo,
      v.Placa AS placa
    ${FROM_GASTOS}
    ORDER BY g.Fecha DESC, g.Id DESC
  `);

  const porCategoriaResult = await request().query(`
    SELECT g.Categoria AS categoria, SUM(g.Monto) AS total
    ${FROM_GASTOS}
    GROUP BY g.Categoria
    ORDER BY SUM(g.Monto) DESC
  `);

  const porMesResult = await pool
    .request()
    .input('vehiculoId', sql.Int, vehiculoId)
    .input('clienteId', sql.Int, clienteId)
    .input('desdeMes', sql.Date, toDate(addMonthsISO(hoyISO(), -5).slice(0, 8) + '01'))
    .query(`
      SELECT CONVERT(char(7), g.Fecha, 126) AS mes, SUM(g.Monto) AS total
      FROM dbo.vw_Gastos g
      INNER JOIN dbo.Vehiculos v ON v.Id = g.VehiculoId
      WHERE (@vehiculoId IS NULL OR g.VehiculoId = @vehiculoId)
        AND (@clienteId IS NULL OR v.ClienteId = @clienteId)
        AND g.Fecha >= @desdeMes
      GROUP BY CONVERT(char(7), g.Fecha, 126)
      ORDER BY mes
    `);

  const items = itemsResult.recordset.map((row) => ({ ...row, monto: toNum(row.monto) }));
  const porCategoria = porCategoriaResult.recordset.map((row) => ({ categoria: row.categoria, total: toNum(row.total) }));
  const porMes = porMesResult.recordset.map((row) => ({ mes: row.mes, total: toNum(row.total) }));
  const total = porCategoria.reduce((acc, item) => acc + item.total, 0);

  res.json({ items, total, porCategoria, porMes });
}));

router.post('/', asyncHandler(async (req, res) => {
  const body = req.body || {};
  const vehiculoId = number(body.vehiculoId, { required: true, integer: true, min: 1, label: 'vehículo' });
  const fecha = dateOnly(body.fecha, { required: true, label: 'fecha' });
  const categoria = text(body.categoria, { max: 40, label: 'categoría' }) || 'Otro';
  const descripcion = text(body.descripcion, { required: true, max: 300, label: 'descripción' });
  const monto = number(body.monto, { required: true, min: 0, max: 999999999, label: 'monto' });

  const pool = await getPool();
  await validarAccesoVehiculo(pool, vehiculoId, req);

  const insert = await pool
    .request()
    .input('vehiculoId', sql.Int, vehiculoId)
    .input('fecha', sql.Date, toDate(fecha))
    .input('categoria', sql.NVarChar(40), categoria)
    .input('descripcion', sql.NVarChar(300), descripcion)
    .input('monto', sql.Decimal(12, 2), monto)
    .query(`
      INSERT INTO dbo.Gastos (VehiculoId, Fecha, Categoria, Descripcion, Monto)
      VALUES (@vehiculoId, @fecha, @categoria, @descripcion, @monto);
      SELECT CAST(SCOPE_IDENTITY() AS INT) AS id;
    `);

  const creado = await pool
    .request()
    .input('id', sql.Int, insert.recordset[0].id)
    .query(`
      SELECT g.Id AS id, g.VehiculoId AS vehiculoId, CONVERT(char(10), g.Fecha, 23) AS fecha,
             g.Categoria AS categoria, g.Descripcion AS descripcion, g.Monto AS monto, g.Origen AS origen,
             v.Marca + ' ' + v.Modelo AS vehiculo, v.Placa AS placa
      FROM dbo.vw_Gastos g INNER JOIN dbo.Vehiculos v ON v.Id = g.VehiculoId
      WHERE g.Origen = N'gasto' AND g.Id = @id
    `);
  const row = creado.recordset[0];
  res.status(201).json({ ...row, monto: toNum(row.monto) });
}));

router.delete('/:origen/:id', asyncHandler(async (req, res) => {
  const origen = String(req.params.origen).toLowerCase();
  const tabla = ORIGENES[origen];
  if (!tabla) bad('Origen de gasto no válido (usa aceite, reparacion o gasto)');
  const id = idParam(req.params.id);

  const pool = await getPool();
  const registro = await pool
    .request()
    .input('id', sql.Int, id)
    .query(`
      SELECT g.Id, v.ClienteId
      FROM ${tabla} g
      INNER JOIN dbo.Vehiculos v ON v.Id = g.VehiculoId
      WHERE g.Id = @id
    `);
  const actual = registro.recordset[0];
  if (!actual) notFound('Gasto no encontrado');
  if (!esEmpleado(req) && actual.ClienteId !== req.session.id) {
    forbidden('No tienes permiso sobre este gasto');
  }
  await pool.request().input('id', sql.Int, id).query(`DELETE FROM ${tabla} WHERE Id = @id`);
  res.status(204).end();
}));

function pad(n) {
  return String(n).padStart(2, '0');
}

function hoyISO() {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function addMonthsISO(iso, months) {
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1 + months, 1));
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(d)}`;
}

module.exports = router;
