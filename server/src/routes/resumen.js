const express = require('express');
const { sql, getPool } = require('../db');
const { asyncHandler, toNum } = require('../utils');
const { hoyISO, estadoAceite, ORDEN_ESTADO } = require('../helpers');
const { listarRecordatorios } = require('./recordatorios');
const { esEmpleado } = require('../authz');

const router = express.Router();

function pad(n) {
  return String(n).padStart(2, '0');
}

function ultimosMeses(cantidad) {
  const ahora = new Date();
  const meses = [];
  for (let i = cantidad - 1; i >= 0; i--) {
    const d = new Date(ahora.getFullYear(), ahora.getMonth() - i, 1);
    meses.push(`${d.getFullYear()}-${pad(d.getMonth() + 1)}`);
  }
  return meses;
}

router.get('/', asyncHandler(async (req, res) => {
  const pool = await getPool();
  const hoy = hoyISO();
  const clienteId = esEmpleado(req) ? null : req.session.id;
  const request = () => pool.request().input('clienteId', sql.Int, clienteId);

  const meses = ultimosMeses(6);
  const [statsResult, porMesResult, porCategoriaResult, recordatorios, aceitesResult, ultimosGastosResult] = await Promise.all([
    request().query(`
      SELECT
        (SELECT COUNT(*) FROM dbo.Vehiculos v
          WHERE (@clienteId IS NULL OR v.ClienteId = @clienteId)) AS vehiculos,
        (SELECT ISNULL(SUM(g.Monto), 0) FROM dbo.vw_Gastos g
          INNER JOIN dbo.Vehiculos v ON v.Id = g.VehiculoId
          WHERE (@clienteId IS NULL OR v.ClienteId = @clienteId)) AS gastoTotal,
        (SELECT ISNULL(SUM(g.Monto), 0) FROM dbo.vw_Gastos g
          INNER JOIN dbo.Vehiculos v ON v.Id = g.VehiculoId
          WHERE (@clienteId IS NULL OR v.ClienteId = @clienteId)
            AND g.Fecha >= DATEFROMPARTS(YEAR(GETDATE()), MONTH(GETDATE()), 1)) AS gastoMes,
        (SELECT ISNULL(SUM(g.Monto), 0) FROM dbo.vw_Gastos g
          INNER JOIN dbo.Vehiculos v ON v.Id = g.VehiculoId
          WHERE (@clienteId IS NULL OR v.ClienteId = @clienteId)
            AND g.Categoria = N'Aceite') AS gastoAceite,
        (SELECT ISNULL(SUM(g.Monto), 0) FROM dbo.vw_Gastos g
          INNER JOIN dbo.Vehiculos v ON v.Id = g.VehiculoId
          WHERE (@clienteId IS NULL OR v.ClienteId = @clienteId)
            AND g.Categoria = N'Reparación') AS gastoReparaciones
    `),
    request().query(`
      SELECT CONVERT(char(7), g.Fecha, 126) AS mes, SUM(g.Monto) AS total
      FROM dbo.vw_Gastos g
      INNER JOIN dbo.Vehiculos v ON v.Id = g.VehiculoId
      WHERE (@clienteId IS NULL OR v.ClienteId = @clienteId)
        AND g.Fecha >= DATEADD(month, -5, DATEFROMPARTS(YEAR(GETDATE()), MONTH(GETDATE()), 1))
      GROUP BY CONVERT(char(7), g.Fecha, 126)
      ORDER BY mes
    `),
    request().query(`
      SELECT g.Categoria AS categoria, SUM(g.Monto) AS total
      FROM dbo.vw_Gastos g
      INNER JOIN dbo.Vehiculos v ON v.Id = g.VehiculoId
      WHERE (@clienteId IS NULL OR v.ClienteId = @clienteId)
      GROUP BY g.Categoria
      ORDER BY SUM(g.Monto) DESC
    `),
    listarRecordatorios(pool, null, clienteId),
    request().query(`
      SELECT
        v.Id AS vehiculoId,
        v.Marca + ' ' + v.Modelo AS vehiculo,
        v.Placa AS placa,
        v.KilometrajeActual AS kilometrajeActual,
        CONVERT(char(10), ua.Fecha, 23) AS ultimoAceiteFecha,
        ua.Kilometraje AS ultimoAceiteKm,
        ua.TipoAceite AS tipoAceite,
        ua.ProximoKilometraje AS proximoKilometraje,
        CONVERT(char(10), ua.ProximaFecha, 23) AS proximaFecha
      FROM dbo.Vehiculos v
      CROSS APPLY (
        SELECT TOP 1 c.Fecha, c.Kilometraje, c.TipoAceite, c.ProximoKilometraje, c.ProximaFecha
        FROM dbo.CambiosAceite c
        WHERE c.VehiculoId = v.Id
        ORDER BY c.Fecha DESC, c.Id DESC
      ) ua
      WHERE (@clienteId IS NULL OR v.ClienteId = @clienteId)
        AND (ua.ProximoKilometraje IS NOT NULL OR ua.ProximaFecha IS NOT NULL)
    `),
    request().query(`
      SELECT TOP 5
        g.Id AS id,
        g.VehiculoId AS vehiculoId,
        CONVERT(char(10), g.Fecha, 23) AS fecha,
        g.Categoria AS categoria,
        g.Descripcion AS descripcion,
        g.Monto AS monto,
        g.Origen AS origen,
        v.Marca + ' ' + v.Modelo AS vehiculo,
        v.Placa AS placa
      FROM dbo.vw_Gastos g
      INNER JOIN dbo.Vehiculos v ON v.Id = g.VehiculoId
      WHERE (@clienteId IS NULL OR v.ClienteId = @clienteId)
      ORDER BY g.Fecha DESC, g.Id DESC
    `),
  ]);

  const s = statsResult.recordset[0];
  const gastoTotal = toNum(s.gastoTotal);
  const gastoAceite = toNum(s.gastoAceite);
  const gastoReparaciones = toNum(s.gastoReparaciones);

  const totalesPorMes = new Map(porMesResult.recordset.map((r) => [r.mes, toNum(r.total)]));
  const gastosPorMes = meses.map((mes) => ({ mes, total: totalesPorMes.get(mes) ?? 0 }));
  const porCategoria = porCategoriaResult.recordset.map((r) => ({ categoria: r.categoria, total: toNum(r.total) }));

  const pendientes = recordatorios.filter((r) => !r.completado);
  const alertas = pendientes.filter((r) => r.estado === 'vencido' || r.estado === 'proximo').slice(0, 6);

  const proximosAceites = aceitesResult.recordset
    .map((row) => ({
      ...row,
      proximoKilometraje: toNum(row.proximoKilometraje),
      estado: estadoAceite(row, hoy),
    }))
    .sort((a, b) => ORDEN_ESTADO[a.estado] - ORDEN_ESTADO[b.estado]);

  const ultimosGastos = ultimosGastosResult.recordset.map((r) => ({ ...r, monto: toNum(r.monto) }));

  res.json({
    hoy,
    stats: {
      vehiculos: Number(s.vehiculos),
      gastoTotal,
      gastoMes: toNum(s.gastoMes),
      gastoAceite,
      gastoReparaciones,
      gastoOtros: gastoTotal - gastoAceite - gastoReparaciones,
      recordatoriosPendientes: pendientes.length,
      alertas: alertas.length,
    },
    gastosPorMes,
    porCategoria,
    alertas,
    proximosAceites,
    ultimosGastos,
  });
}));

module.exports = router;
