const { sql } = require('./db');
const { forbidden, notFound } = require('./utils');

function esEmpleado(req) {
  return req.session?.role === 'empleado';
}

async function validarAccesoVehiculo(pool, vehiculoId, req) {
  const result = await pool
    .request()
    .input('vehiculoId', sql.Int, vehiculoId)
    .query('SELECT Id, ClienteId FROM dbo.Vehiculos WHERE Id = @vehiculoId');
  const vehiculo = result.recordset[0];
  if (!vehiculo) notFound('Vehículo no encontrado');
  if (!esEmpleado(req) && vehiculo.ClienteId !== req.session.id) {
    forbidden('No tienes permiso para acceder a este vehículo');
  }
  return vehiculo;
}

async function validarAccesoOrden(pool, ordenId, req) {
  const result = await pool
    .request()
    .input('ordenId', sql.Int, ordenId)
    .query(`
      SELECT o.Id, v.ClienteId
      FROM dbo.OrdenesServicio o
      INNER JOIN dbo.Vehiculos v ON v.Id = o.VehiculoId
      WHERE o.Id = @ordenId
    `);
  const orden = result.recordset[0];
  if (!orden) notFound('Orden de servicio no encontrada');
  if (!esEmpleado(req) && orden.ClienteId !== req.session.id) {
    forbidden('No tienes permiso para acceder a esta orden de servicio');
  }
  return orden;
}

module.exports = { esEmpleado, validarAccesoVehiculo, validarAccesoOrden };
