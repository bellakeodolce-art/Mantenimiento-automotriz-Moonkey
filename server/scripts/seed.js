require('dotenv').config({ quiet: true });
const { sql, getPool } = require('../src/db');

function pad(n) {
  return String(n).padStart(2, '0');
}
function iso(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
function sumarDias(dias) {
  const d = new Date();
  d.setDate(d.getDate() + dias);
  return iso(d);
}
function sumarMeses(meses) {
  const d = new Date();
  d.setMonth(d.getMonth() + meses);
  return iso(d);
}

async function main() {
  const pool = await getPool();

  const existentes = await pool.request().query('SELECT COUNT(*) AS total FROM dbo.Vehiculos');
  if (existentes.recordset[0].total > 0) {
    console.log('La base de datos ya tiene vehículos; no se insertan datos de ejemplo.');
    return;
  }

  const tx = new sql.Transaction(pool);
  await tx.begin();

  const exec = (query, params = []) => {
    const request = new sql.Request(tx);
    for (const [name, type, value] of params) request.input(name, type, value);
    return request.query(query);
  };

  try {
    const vehiculo1 = await exec(
      `INSERT INTO dbo.Vehiculos (Marca, Modelo, Anio, Placa, Color, KilometrajeActual, Notas)
       OUTPUT INSERTED.Id AS id
       VALUES (@marca, @modelo, @anio, @placa, @color, @km, @notas)`,
      [
        ['marca', sql.NVarChar(60), 'Toyota'],
        ['modelo', sql.NVarChar(80), 'Corolla'],
        ['anio', sql.SmallInt, 2020],
        ['placa', sql.NVarChar(20), 'ABC-123'],
        ['color', sql.NVarChar(40), 'Blanco perla'],
        ['km', sql.Int, 45200],
        ['notas', sql.NVarChar(500), 'Vehículo principal de la familia'],
      ],
    );
    const id1 = vehiculo1.recordset[0].id;

    const vehiculo2 = await exec(
      `INSERT INTO dbo.Vehiculos (Marca, Modelo, Anio, Placa, Color, KilometrajeActual, Notas)
       OUTPUT INSERTED.Id AS id
       VALUES (@marca, @modelo, @anio, @placa, @color, @km, @notas)`,
      [
        ['marca', sql.NVarChar(60), 'Mazda'],
        ['modelo', sql.NVarChar(80), 'CX-5'],
        ['anio', sql.SmallInt, 2022],
        ['placa', sql.NVarChar(20), 'XYZ-987'],
        ['color', sql.NVarChar(40), 'Rojo cristal'],
        ['km', sql.Int, 29600],
        ['notas', sql.NVarChar(500), 'SUV familiar'],
      ],
    );
    const id2 = vehiculo2.recordset[0].id;

    const aceite = (vehiculoId, fecha, km, tipo, litros, costo, proxKm, proxFecha, taller, notas) =>
      exec(
        `INSERT INTO dbo.CambiosAceite
           (VehiculoId, Fecha, Kilometraje, TipoAceite, Litros, Costo, ProximoKilometraje, ProximaFecha, Taller, Notas)
         VALUES (@vehiculoId, @fecha, @km, @tipo, @litros, @costo, @proxKm, @proxFecha, @taller, @notas)`,
        [
          ['vehiculoId', sql.Int, vehiculoId],
          ['fecha', sql.Date, new Date(`${fecha}T00:00:00Z`)],
          ['km', sql.Int, km],
          ['tipo', sql.NVarChar(60), tipo],
          ['litros', sql.Decimal(5, 2), litros],
          ['costo', sql.Decimal(12, 2), costo],
          ['proxKm', sql.Int, proxKm],
          ['proxFecha', sql.Date, proxFecha ? new Date(`${proxFecha}T00:00:00Z`) : null],
          ['taller', sql.NVarChar(100), taller],
          ['notas', sql.NVarChar(400), notas],
        ],
      );

    await aceite(id1, sumarMeses(-8), 37000, '5W-30', 4.5, 215000, 42000, sumarMeses(-1), 'Taller Los Pinos', 'Cambio de aceite y filtro');
    await aceite(id1, sumarMeses(-1), 42000, '5W-30', 4.5, 235000, 47000, sumarMeses(4), 'Taller Los Pinos', 'Aceite sintético + filtro');
    await aceite(id2, sumarMeses(-2), 25000, 'Sintético 5W-30', 4.8, 280000, 30000, sumarMeses(4), 'Concesionario Mazda', 'Incluye revisión de 25.000 km');

    const reparacion = (vehiculoId, fecha, descripcion, taller, km, costo) =>
      exec(
        `INSERT INTO dbo.Reparaciones (VehiculoId, Fecha, Descripcion, Taller, Kilometraje, Costo)
         VALUES (@vehiculoId, @fecha, @descripcion, @taller, @km, @costo)`,
        [
          ['vehiculoId', sql.Int, vehiculoId],
          ['fecha', sql.Date, new Date(`${fecha}T00:00:00Z`)],
          ['descripcion', sql.NVarChar(500), descripcion],
          ['taller', sql.NVarChar(100), taller],
          ['km', sql.Int, km],
          ['costo', sql.Decimal(12, 2), costo],
        ],
      );

    await reparacion(id1, sumarMeses(-3), 'Cambio de pastillas de freno delanteras', 'Frenos Express', 43000, 320000);
    await reparacion(id1, sumarMeses(-11), 'Alineación y balanceo', 'Llantas del Norte', 39500, 90000);
    await reparacion(id2, sumarMeses(-5), 'Cambio de batería', 'Autoeléctricos JV', 27000, 480000);

    const recordatorio = (vehiculoId, tipo, descripcion, fecha, km) =>
      exec(
        `INSERT INTO dbo.Recordatorios (VehiculoId, Tipo, Descripcion, FechaProgramada, KilometrajeProgramado)
         VALUES (@vehiculoId, @tipo, @descripcion, @fecha, @km)`,
        [
          ['vehiculoId', sql.Int, vehiculoId],
          ['tipo', sql.NVarChar(50), tipo],
          ['descripcion', sql.NVarChar(300), descripcion],
          ['fecha', sql.Date, fecha ? new Date(`${fecha}T00:00:00Z`) : null],
          ['km', sql.Int, km],
        ],
      );

    await recordatorio(id1, 'Cambio de aceite', 'Próximo cambio de aceite (5W-30)', sumarMeses(4), 47000);
    await recordatorio(id1, 'SOAT', 'Renovación del SOAT', sumarDias(-5), null);
    await recordatorio(id1, 'Tecnomecánica', 'Tecnomecánica anual', sumarDias(20), null);
    await recordatorio(id1, 'Revisión de frenos', 'Revisar pastillas y discos', null, 45500);
    await recordatorio(id2, 'Cambio de aceite', 'Próximo cambio de aceite (Sintético 5W-30)', sumarMeses(4), 30000);
    await recordatorio(id2, 'Revisión general', 'Revisión de 30.000 km', sumarDias(10), null);

    const gasto = (vehiculoId, fecha, categoria, descripcion, monto) =>
      exec(
        `INSERT INTO dbo.Gastos (VehiculoId, Fecha, Categoria, Descripcion, Monto)
         VALUES (@vehiculoId, @fecha, @categoria, @descripcion, @monto)`,
        [
          ['vehiculoId', sql.Int, vehiculoId],
          ['fecha', sql.Date, new Date(`${fecha}T00:00:00Z`)],
          ['categoria', sql.NVarChar(40), categoria],
          ['descripcion', sql.NVarChar(300), descripcion],
          ['monto', sql.Decimal(12, 2), monto],
        ],
      );

    await gasto(id1, sumarMeses(-2), 'Seguro', 'Seguro todo riesgo anual', 850000);
    await gasto(id1, sumarDias(-10), 'Lavado', 'Lavado y encerado', 25000);
    await gasto(id2, sumarMeses(-1), 'Impuestos', 'Impuesto vehicular', 620000);
    await gasto(id2, sumarDias(-21), 'Accesorios', 'Racks de techo', 180000);

    await tx.commit();
    console.log('Datos de ejemplo insertados: 2 vehículos, aceites, reparaciones, recordatorios y gastos.');
  } catch (err) {
    try {
      await tx.rollback();
    } catch {
      // sin acción
    }
    throw err;
  }
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('Error insertando datos de ejemplo:', err.message || err);
    process.exit(1);
  });
