const express = require('express');
const { sql, getPool, withTransaction } = require('../db');
const { asyncHandler, forbidden, notFound, text, number, idParam, toNum } = require('../utils');
const { requireRole } = require('../security');
const { esEmpleado } = require('../authz');
const {
  obtenerOrdenCompleta,
  insertarEtapas,
  insertarInspeccionDefaults,
  generarFolio,
  generarCodigoAcceso,
} = require('../modules/ordenes/repository');

const router = express.Router();

const SELECT_VEHICULO = `
  SELECT
    v.Id AS id,
    v.Marca AS marca,
    v.Modelo AS modelo,
    v.Anio AS anio,
    v.Placa AS placa,
    v.Color AS color,
    v.VIN AS vin,
    v.ClienteId AS clienteId,
    v.EspecificacionAceite AS especificacionAceite,
    v.RegistradoPorEmpleadoId AS registradoPorEmpleadoId,
    c.NombreCompleto AS clienteNombre,
    c.Telefono AS clienteTelefono,
    c.Correo AS clienteCorreo,
    e.NombreCompleto AS registradoPor,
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
  LEFT JOIN dbo.Clientes c ON c.Id = v.ClienteId
  LEFT JOIN dbo.Empleados e ON e.Id = v.RegistradoPorEmpleadoId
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
    vin: body.vin ? text(body.vin, { max: 30, label: 'VIN' }) : null,
    clienteId:
      body.clienteId === undefined || body.clienteId === null || body.clienteId === ''
        ? null
        : number(body.clienteId, { integer: true, min: 1, label: 'cliente' }),
    especificacionAceite: text(body.especificacionAceite, { max: 80, label: 'especificación de aceite' }),
  };
}

router.get('/', asyncHandler(async (req, res) => {
  const pool = await getPool();
  const clienteId = esEmpleado(req) ? null : req.session.id;
  const result = await pool
    .request()
    .input('clienteId', sql.Int, clienteId)
    .query(`${SELECT_VEHICULO} WHERE (@clienteId IS NULL OR v.ClienteId = @clienteId) ORDER BY v.FechaRegistro DESC, v.Id DESC`);
  res.json(result.recordset.map(mapVehiculo));
}));

router.get('/:id', asyncHandler(async (req, res) => {
  const id = idParam(req.params.id);
  const pool = await getPool();
  const vehiculo = await obtenerVehiculo(pool, id);
  if (!vehiculo) notFound('Vehículo no encontrado');
  if (!esEmpleado(req) && vehiculo.clienteId !== req.session.id) {
    forbidden('No tienes permiso para acceder a este vehículo');
  }
  res.json(vehiculo);
}));

router.post('/alta-taller', requireRole('empleado'), asyncHandler(async (req, res) => {
  const body = req.body || {};
  const nombreDueno = text(body.nombreDueno, { required: true, max: 120, label: 'nombre del dueño' });
  const telefono = text(body.telefono, { required: true, max: 30, label: 'teléfono' });
  const correo = text(body.correo, { max: 120, label: 'correo' });
  const marca = text(body.marca, { max: 60, label: 'marca' }) || 'Jeep';
  const modelo = text(body.modelo, { required: true, max: 80, label: 'modelo' });
  const anio = number(body.anio, { required: true, integer: true, min: 1900, max: 2100, label: 'año' });
  const color = text(body.color, { max: 40, label: 'color' });
  const placa = text(body.placa, { required: true, max: 20, label: 'placas' });
  const vin = text(body.vin, { max: 30, label: 'VIN' });
  const kilometraje = number(body.kilometraje, { integer: true, min: 0, max: 9999999, label: 'kilometraje' }) ?? 0;
  const especificacionAceite = text(body.especificacionAceite, { max: 80, label: 'especificación de aceite' });
  const canalEnvio = body.canalEnvio === 'SMS' ? 'SMS' : 'WhatsApp';
  const bahia = text(body.bahia, { max: 20, label: 'bahía' }) || 'Bahía 1';
  const descripcionTrabajo = text(body.descripcionTrabajo, { required: true, max: 250, label: 'descripción del trabajo' });
  const totalEstimado = number(body.totalEstimado, { min: 0, max: 999999999, label: 'total estimado' }) ?? 0;

  const pool = await getPool();
  const resultado = await withTransaction(pool, async (tx) => {
    let empleadoId = req.session.id;
    if (!empleadoId) {
      const emp = await new sql.Request(tx).query('SELECT TOP 1 Id FROM dbo.Empleados WHERE Activo = 1 ORDER BY Id');
      empleadoId = emp.recordset[0]?.Id ?? null;
    }

    const clienteResult = await new sql.Request(tx)
      .input('telefono', sql.NVarChar(30), telefono)
      .query('SELECT Id, NombreCompleto FROM dbo.Clientes WHERE Telefono = @telefono');
    let clienteId;
    let clienteNombre;
    if (clienteResult.recordset[0]) {
      clienteId = clienteResult.recordset[0].Id;
      clienteNombre = clienteResult.recordset[0].NombreCompleto;
    } else {
      const nuevoCliente = await new sql.Request(tx)
        .input('nombre', sql.NVarChar(120), nombreDueno)
        .input('telefono', sql.NVarChar(30), telefono)
        .input('correo', sql.NVarChar(120), correo)
        .query(`
          INSERT INTO dbo.Clientes (NombreCompleto, Telefono, Correo, CuentaActiva)
          VALUES (@nombre, @telefono, @correo, 0);
          SELECT CAST(SCOPE_IDENTITY() AS INT) AS id;
        `);
      clienteId = nuevoCliente.recordset[0].id;
      clienteNombre = nombreDueno;
    }

    const nuevoVehiculo = await new sql.Request(tx)
      .input('marca', sql.NVarChar(60), marca)
      .input('modelo', sql.NVarChar(80), modelo)
      .input('anio', sql.SmallInt, anio)
      .input('placa', sql.NVarChar(20), placa)
      .input('color', sql.NVarChar(40), color)
      .input('vin', sql.NVarChar(30), vin)
      .input('km', sql.Int, kilometraje)
      .input('clienteId', sql.Int, clienteId)
      .input('empleadoId', sql.Int, empleadoId)
      .input('especificacionAceite', sql.NVarChar(80), especificacionAceite)
      .query(`
        INSERT INTO dbo.Vehiculos
          (Marca, Modelo, Anio, Placa, Color, VIN, KilometrajeActual, ClienteId, RegistradoPorEmpleadoId, EspecificacionAceite)
        VALUES
          (@marca, @modelo, @anio, @placa, @color, @vin, @km, @clienteId, @empleadoId, @especificacionAceite);
        SELECT CAST(SCOPE_IDENTITY() AS INT) AS id;
      `);
    const vehiculoId = nuevoVehiculo.recordset[0].id;

    const codigo = await generarCodigoAcceso(tx);
    await new sql.Request(tx)
      .input('vehiculoId', sql.Int, vehiculoId)
      .input('clienteId', sql.Int, clienteId)
      .input('codigo', sql.NVarChar(20), codigo)
      .input('canalEnvio', sql.NVarChar(15), canalEnvio)
      .query(`
        INSERT INTO dbo.CodigosAcceso (VehiculoId, ClienteId, Codigo, CanalEnvio, ExpiraEn)
        VALUES (@vehiculoId, @clienteId, @codigo, @canalEnvio, DATEADD(DAY, 7, SYSDATETIME()))
      `);

    const folio = await generarFolio(tx);
    const nuevaOrden = await new sql.Request(tx)
      .input('folio', sql.NVarChar(20), folio)
      .input('vehiculoId', sql.Int, vehiculoId)
      .input('empleadoId', sql.Int, empleadoId)
      .input('bahia', sql.NVarChar(20), bahia)
      .input('descripcion', sql.NVarChar(250), descripcionTrabajo)
      .input('total', sql.Decimal(12, 2), totalEstimado)
      .query(`
        INSERT INTO dbo.OrdenesServicio
          (Folio, VehiculoId, EmpleadoId, Bahia, DescripcionTrabajo, EstadoGeneral, PorcentajeAvance, TotalEstimado, CotizacionEstado, EntregaEstimada)
        VALUES
          (@folio, @vehiculoId, @empleadoId, @bahia, @descripcion, N'Cotización', 20, @total, N'Sin cotización', DATEADD(HOUR, 6, SYSDATETIME()));
        SELECT CAST(SCOPE_IDENTITY() AS INT) AS id;
      `);
    const ordenId = nuevaOrden.recordset[0].id;

    await insertarEtapas(tx, ordenId);
    await new sql.Request(tx)
      .input('ordenId', sql.Int, ordenId)
      .input('descripcion', sql.NVarChar(150), descripcionTrabajo)
      .input('monto', sql.Decimal(12, 2), totalEstimado)
      .query(`
        INSERT INTO dbo.CotizacionConceptos (OrdenId, Descripcion, Detalle, Monto, Requerido, Aprobado)
        VALUES (@ordenId, @descripcion, N'Servicio estimado · Requerido', @monto, 1, 1)
      `);
    await insertarInspeccionDefaults(tx, ordenId);

    return { codigo, folio, vehiculoId, clienteId, clienteNombre, ordenId };
  });

  const [vehiculo, orden] = await Promise.all([
    obtenerVehiculo(pool, resultado.vehiculoId),
    obtenerOrdenCompleta(pool, resultado.ordenId),
  ]);
  res.status(201).json({
    codigoGenerado: resultado.codigo,
    folioOrden: resultado.folio,
    vehiculoId: resultado.vehiculoId,
    clienteId: resultado.clienteId,
    clienteNombre: resultado.clienteNombre,
    telefonoDestino: telefono,
    canalEnvio,
    vehiculo,
    orden,
  });
}));

router.post('/', requireRole('empleado'), asyncHandler(async (req, res) => {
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
    .input('vin', sql.NVarChar(30), data.vin)
    .input('clienteId', sql.Int, data.clienteId)
    .input('especificacionAceite', sql.NVarChar(80), data.especificacionAceite)
    .query(`
      INSERT INTO dbo.Vehiculos (Marca, Modelo, Anio, Placa, Color, KilometrajeActual, Notas, VIN, ClienteId, EspecificacionAceite)
      OUTPUT INSERTED.Id AS id
      VALUES (@marca, @modelo, @anio, @placa, @color, @kilometrajeActual, @notas, @vin, @clienteId, @especificacionAceite)
    `);
  const creado = await obtenerVehiculo(pool, result.recordset[0].id);
  res.status(201).json(creado);
}));

router.put('/:id', requireRole('empleado'), asyncHandler(async (req, res) => {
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
    .input('vin', sql.NVarChar(30), data.vin)
    .input('clienteId', sql.Int, data.clienteId)
    .input('especificacionAceite', sql.NVarChar(80), data.especificacionAceite)
    .query(`
      UPDATE dbo.Vehiculos
      SET Marca = @marca, Modelo = @modelo, Anio = @anio, Placa = @placa,
          Color = @color, KilometrajeActual = @kilometrajeActual, Notas = @notas,
          VIN = @vin, ClienteId = @clienteId, EspecificacionAceite = @especificacionAceite
      WHERE Id = @id
    `);

  res.json(await obtenerVehiculo(pool, id));
}));

router.delete('/:id', requireRole('empleado'), asyncHandler(async (req, res) => {
  const id = idParam(req.params.id);
  const pool = await getPool();
  const result = await pool.request().input('id', sql.Int, id).query('DELETE FROM dbo.Vehiculos WHERE Id = @id');
  if (!result.rowsAffected[0]) notFound('Vehículo no encontrado');
  res.status(204).end();
}));

module.exports = router;
