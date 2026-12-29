require('dotenv').config({ quiet: true });
const { sql, getPool } = require('../src/db');
const { hashPassword } = require('../src/security');

// Por defecto el seed es idempotente y no revierte cambios manuales.
// Con --restore además restaura credenciales/PIN, vehículos, historial
// de los 3 vehículos demo, órdenes, etapas, conceptos, inspecciones,
// mensajes y pagos (no toca datos de otros clientes/vehículos).
const RESTORE = process.argv.includes('--restore');

function isoDateFromNow(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d;
}

function dateTimeFromNow(days, hours, minutes = 0) {
  // DATETIME2 guarda la hora "de pared" del seed; construir el Date con
  // componentes UTC evita el desfase por zona horaria al persistir.
  const d = new Date();
  return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate() + days, hours, minutes));
}

function fixedDate(iso) {
  return new Date(`${iso}T12:00:00`);
}

async function ensureEmpleado(pool, { codigo, nombre, sucursal, correo, pin }) {
  const existe = await pool
    .request()
    .input('codigo', sql.NVarChar(20), codigo)
    .query('SELECT Id FROM dbo.Empleados WHERE CodigoEmpleado = @codigo');
  if (existe.recordset[0]) {
    const id = existe.recordset[0].Id;
    if (RESTORE) {
      await pool
        .request()
        .input('id', sql.Int, id)
        .input('nombre', sql.NVarChar(120), nombre)
        .input('sucursal', sql.NVarChar(80), sucursal)
        .input('correo', sql.NVarChar(120), correo)
        .input('pinHash', sql.NVarChar(256), hashPassword(pin))
        .query(`
          UPDATE dbo.Empleados
          SET NombreCompleto = @nombre, Sucursal = @sucursal, Correo = @correo,
              PinHash = @pinHash, Activo = 1
          WHERE Id = @id
        `);
    }
    return id;
  }
  const insert = await pool
    .request()
    .input('codigo', sql.NVarChar(20), codigo)
    .input('nombre', sql.NVarChar(120), nombre)
    .input('sucursal', sql.NVarChar(80), sucursal)
    .input('correo', sql.NVarChar(120), correo)
    .input('pinHash', sql.NVarChar(256), hashPassword(pin))
    .query(`
      INSERT INTO dbo.Empleados (CodigoEmpleado, NombreCompleto, Sucursal, Correo, PinHash, Activo)
      VALUES (@codigo, @nombre, @sucursal, @correo, @pinHash, 1);
      SELECT CAST(SCOPE_IDENTITY() AS INT) AS id;
    `);
  return insert.recordset[0].id;
}

async function ensureCliente(pool, { nombre, telefono, correo, password }) {
  const existe = await pool
    .request()
    .input('telefono', sql.NVarChar(30), telefono)
    .query('SELECT Id, PasswordHash FROM dbo.Clientes WHERE Telefono = @telefono');
  if (existe.recordset[0]) {
    const id = existe.recordset[0].Id;
    if (RESTORE) {
      await pool
        .request()
        .input('id', sql.Int, id)
        .input('nombre', sql.NVarChar(120), nombre)
        .input('correo', sql.NVarChar(120), correo)
        .input('hash', sql.NVarChar(256), hashPassword(password))
        .query(`
          UPDATE dbo.Clientes
          SET NombreCompleto = @nombre, Correo = @correo, PasswordHash = @hash, CuentaActiva = 1
          WHERE Id = @id
        `);
    }
    return id;
  }
  const insert = await pool
    .request()
    .input('nombre', sql.NVarChar(120), nombre)
    .input('telefono', sql.NVarChar(30), telefono)
    .input('correo', sql.NVarChar(120), correo)
    .input('hash', sql.NVarChar(256), hashPassword(password))
    .query(`
      INSERT INTO dbo.Clientes (NombreCompleto, Telefono, Correo, PasswordHash, CuentaActiva)
      VALUES (@nombre, @telefono, @correo, @hash, 1);
      SELECT CAST(SCOPE_IDENTITY() AS INT) AS id;
    `);
  return insert.recordset[0].id;
}

async function ensureVehiculo(pool, data) {
  const existe = await pool
    .request()
    .input('placa', sql.NVarChar(20), data.placa)
    .query('SELECT Id FROM dbo.Vehiculos WHERE Placa = @placa');
  if (existe.recordset[0]) {
    const id = existe.recordset[0].Id;
    if (RESTORE) {
      await pool
        .request()
        .input('id', sql.Int, id)
        .input('marca', sql.NVarChar(60), data.marca)
        .input('modelo', sql.NVarChar(80), data.modelo)
        .input('anio', sql.SmallInt, data.anio)
        .input('color', sql.NVarChar(40), data.color)
        .input('vin', sql.NVarChar(30), data.vin)
        .input('km', sql.Int, data.kilometraje)
        .input('clienteId', sql.Int, data.clienteId)
        .input('empleadoId', sql.Int, data.empleadoId)
        .input('especificacion', sql.NVarChar(80), data.especificacionAceite)
        .query(`
          UPDATE dbo.Vehiculos
          SET Marca = @marca, Modelo = @modelo, Anio = @anio, Color = @color,
              VIN = @vin, KilometrajeActual = @km, ClienteId = @clienteId,
              RegistradoPorEmpleadoId = @empleadoId, EspecificacionAceite = @especificacion
          WHERE Id = @id
        `);
    } else {
      await pool
        .request()
        .input('id', sql.Int, id)
        .input('clienteId', sql.Int, data.clienteId)
        .input('vin', sql.NVarChar(30), data.vin)
        .input('especificacion', sql.NVarChar(80), data.especificacionAceite)
        .query(`
          UPDATE dbo.Vehiculos
          SET ClienteId = COALESCE(ClienteId, @clienteId),
              VIN = COALESCE(VIN, @vin),
              EspecificacionAceite = COALESCE(EspecificacionAceite, @especificacion)
          WHERE Id = @id
        `);
    }
    return id;
  }
  const insert = await pool
    .request()
    .input('marca', sql.NVarChar(60), data.marca)
    .input('modelo', sql.NVarChar(80), data.modelo)
    .input('anio', sql.SmallInt, data.anio)
    .input('placa', sql.NVarChar(20), data.placa)
    .input('color', sql.NVarChar(40), data.color)
    .input('vin', sql.NVarChar(30), data.vin)
    .input('km', sql.Int, data.kilometraje)
    .input('clienteId', sql.Int, data.clienteId)
    .input('empleadoId', sql.Int, data.empleadoId)
    .input('especificacion', sql.NVarChar(80), data.especificacionAceite)
    .query(`
      INSERT INTO dbo.Vehiculos
        (Marca, Modelo, Anio, Placa, Color, VIN, KilometrajeActual, ClienteId, RegistradoPorEmpleadoId, EspecificacionAceite, Notas)
      VALUES
        (@marca, @modelo, @anio, @placa, @color, @vin, @km, @clienteId, @empleadoId, @especificacion, N'Registrado en el flujo Jeep Service');
      SELECT CAST(SCOPE_IDENTITY() AS INT) AS id;
    `);
  return insert.recordset[0].id;
}

async function ensureCodigoAcceso(pool, vehiculoId, clienteId, codigo) {
  const existe = await pool.request().input('codigo', sql.NVarChar(20), codigo).query('SELECT Id FROM dbo.CodigosAcceso WHERE Codigo = @codigo');
  if (existe.recordset[0]) {
    await pool
      .request()
      .input('id', sql.Int, existe.recordset[0].Id)
      .input('vehiculoId', sql.Int, vehiculoId)
      .input('clienteId', sql.Int, clienteId)
      .query(`
        UPDATE dbo.CodigosAcceso
        SET VehiculoId = @vehiculoId, ClienteId = @clienteId, Usado = 0,
            ExpiraEn = DATEADD(DAY, 7, SYSDATETIME())
        WHERE Id = @id
      `);
    return;
  }
  await pool
    .request()
    .input('vehiculoId', sql.Int, vehiculoId)
    .input('clienteId', sql.Int, clienteId)
    .input('codigo', sql.NVarChar(20), codigo)
    .query(`
      INSERT INTO dbo.CodigosAcceso (VehiculoId, ClienteId, Codigo, CanalEnvio, ExpiraEn)
      VALUES (@vehiculoId, @clienteId, @codigo, N'WhatsApp', DATEADD(DAY, 7, SYSDATETIME()))
    `);
}

async function ensureAceite(pool, vehiculoId, data) {
  const existe = await pool
    .request()
    .input('vehiculoId', sql.Int, vehiculoId)
    .input('fecha', sql.Date, data.fecha)
    .input('km', sql.Int, data.kilometraje)
    .query('SELECT 1 AS x FROM dbo.CambiosAceite WHERE VehiculoId = @vehiculoId AND Fecha = @fecha AND Kilometraje = @km');
  if (existe.recordset[0]) return;
  await pool
    .request()
    .input('vehiculoId', sql.Int, vehiculoId)
    .input('fecha', sql.Date, data.fecha)
    .input('km', sql.Int, data.kilometraje)
    .input('tipo', sql.NVarChar(60), data.tipoAceite)
    .input('litros', sql.Decimal(5, 2), data.litros)
    .input('costo', sql.Decimal(12, 2), data.costo)
    .input('proxKm', sql.Int, data.proximoKilometraje)
    .input('proxFecha', sql.Date, data.proximaFecha)
    .input('taller', sql.NVarChar(100), data.taller)
    .input('notas', sql.NVarChar(400), data.notas)
    .query(`
      INSERT INTO dbo.CambiosAceite
        (VehiculoId, Fecha, Kilometraje, TipoAceite, Litros, Costo, ProximoKilometraje, ProximaFecha, Taller, Notas)
      VALUES
        (@vehiculoId, @fecha, @km, @tipo, @litros, @costo, @proxKm, @proxFecha, @taller, @notas)
    `);
}

async function ensureReparacion(pool, vehiculoId, data) {
  const existe = await pool
    .request()
    .input('vehiculoId', sql.Int, vehiculoId)
    .input('descripcion', sql.NVarChar(500), data.descripcion)
    .input('fecha', sql.Date, data.fecha)
    .query('SELECT 1 AS x FROM dbo.Reparaciones WHERE VehiculoId = @vehiculoId AND Descripcion = @descripcion AND Fecha = @fecha');
  if (existe.recordset[0]) return;
  await pool
    .request()
    .input('vehiculoId', sql.Int, vehiculoId)
    .input('fecha', sql.Date, data.fecha)
    .input('descripcion', sql.NVarChar(500), data.descripcion)
    .input('taller', sql.NVarChar(100), data.taller)
    .input('km', sql.Int, data.kilometraje)
    .input('costo', sql.Decimal(12, 2), data.costo)
    .query(`
      INSERT INTO dbo.Reparaciones (VehiculoId, Fecha, Descripcion, Taller, Kilometraje, Costo)
      VALUES (@vehiculoId, @fecha, @descripcion, @taller, @km, @costo)
    `);
}

async function ensureRecordatorio(pool, vehiculoId, data) {
  const existe = await pool
    .request()
    .input('vehiculoId', sql.Int, vehiculoId)
    .input('tipo', sql.NVarChar(50), data.tipo)
    .input('descripcion', sql.NVarChar(300), data.descripcion)
    .query('SELECT 1 AS x FROM dbo.Recordatorios WHERE VehiculoId = @vehiculoId AND Tipo = @tipo AND Descripcion = @descripcion');
  if (existe.recordset[0]) return;
  await pool
    .request()
    .input('vehiculoId', sql.Int, vehiculoId)
    .input('tipo', sql.NVarChar(50), data.tipo)
    .input('descripcion', sql.NVarChar(300), data.descripcion)
    .input('fecha', sql.Date, data.fechaProgramada)
    .input('km', sql.Int, data.kilometrajeProgramado)
    .query(`
      INSERT INTO dbo.Recordatorios (VehiculoId, Tipo, Descripcion, FechaProgramada, KilometrajeProgramado)
      VALUES (@vehiculoId, @tipo, @descripcion, @fecha, @km)
    `);
}

async function ensureOrden(pool, data) {
  let ordenId;
  const existe = await pool.request().input('folio', sql.NVarChar(20), data.folio).query('SELECT Id FROM dbo.OrdenesServicio WHERE Folio = @folio');
  if (existe.recordset[0]) {
    ordenId = existe.recordset[0].Id;
    if (RESTORE) {
      await pool
        .request()
        .input('ordenId', sql.Int, ordenId)
        .input('bahia', sql.NVarChar(20), data.bahia)
        .input('descripcion', sql.NVarChar(250), data.descripcionTrabajo)
        .input('estado', sql.NVarChar(30), data.estadoGeneral)
        .input('avance', sql.Int, data.porcentajeAvance)
        .input('total', sql.Decimal(12, 2), data.totalEstimado)
        .input('cotizacion', sql.NVarChar(20), data.cotizacionEstado)
        .input('diagnostico', sql.NVarChar(500), data.diagnostico || null)
        .input('evidencia', sql.NVarChar(500), data.evidenciaTexto || null)
        .query(`
          UPDATE dbo.OrdenesServicio
          SET Bahia = @bahia, DescripcionTrabajo = @descripcion, EstadoGeneral = @estado,
              PorcentajeAvance = @avance, TotalEstimado = @total, CotizacionEstado = @cotizacion,
              Diagnostico = @diagnostico, EvidenciaTexto = @evidencia
          WHERE Id = @ordenId
        `);
    }
  } else {
    const insert = await pool
      .request()
      .input('folio', sql.NVarChar(20), data.folio)
      .input('vehiculoId', sql.Int, data.vehiculoId)
      .input('empleadoId', sql.Int, data.empleadoId)
      .input('bahia', sql.NVarChar(20), data.bahia)
      .input('descripcion', sql.NVarChar(250), data.descripcionTrabajo)
      .input('estado', sql.NVarChar(30), data.estadoGeneral)
      .input('avance', sql.Int, data.porcentajeAvance)
      .input('total', sql.Decimal(12, 2), data.totalEstimado)
      .input('cotizacion', sql.NVarChar(20), data.cotizacionEstado)
      .input('diagnostico', sql.NVarChar(500), data.diagnostico || null)
      .input('evidencia', sql.NVarChar(500), data.evidenciaTexto || null)
      .input('creado', sql.DateTime2, dateTimeFromNow(0, data.horaCreacion ?? 8, 30))
      .query(`
        INSERT INTO dbo.OrdenesServicio
          (Folio, VehiculoId, EmpleadoId, Bahia, DescripcionTrabajo, EstadoGeneral, PorcentajeAvance, TotalEstimado,
           CotizacionEstado, Diagnostico, EvidenciaTexto, EntregaEstimada, CreadoEn)
        VALUES
          (@folio, @vehiculoId, @empleadoId, @bahia, @descripcion, @estado, @avance, @total,
           @cotizacion, @diagnostico, @evidencia, DATEADD(HOUR, 6, @creado), @creado);
        SELECT CAST(SCOPE_IDENTITY() AS INT) AS id;
      `);
    ordenId = insert.recordset[0].id;
  }

  if (data.horaEntrega) {
    const [hh, mm] = data.horaEntrega.split(':').map(Number);
    await pool
      .request()
      .input('ordenId', sql.Int, ordenId)
      .input('entrega', sql.DateTime2, dateTimeFromNow(0, hh, mm || 0))
      .query('UPDATE dbo.OrdenesServicio SET EntregaEstimada = @entrega WHERE Id = @ordenId');
  }

  const etapas = await pool.request().input('ordenId', sql.Int, ordenId).query('SELECT COUNT(*) AS total FROM dbo.EtapasProceso WHERE OrdenId = @ordenId');
  if (!Number(etapas.recordset[0].total) || RESTORE) {
    if (RESTORE) {
      await pool.request().input('ordenId', sql.Int, ordenId).query('DELETE FROM dbo.EtapasProceso WHERE OrdenId = @ordenId');
    }
    for (const etapa of data.etapas) {
      await pool
        .request()
        .input('ordenId', sql.Int, ordenId)
        .input('numero', sql.Int, etapa.numeroPaso)
        .input('titulo', sql.NVarChar(80), etapa.titulo)
        .input('detalle', sql.NVarChar(250), etapa.detalle)
        .input('estado', sql.NVarChar(20), etapa.estado)
        .input('actualizado', sql.DateTime2, etapa.actualizadoEn)
        .query(`
          INSERT INTO dbo.EtapasProceso (OrdenId, NumeroPaso, Titulo, Detalle, Estado, ActualizadoEn)
          VALUES (@ordenId, @numero, @titulo, @detalle, @estado, @actualizado)
        `);
    }
  }

  const conceptos = await pool.request().input('ordenId', sql.Int, ordenId).query('SELECT COUNT(*) AS total FROM dbo.CotizacionConceptos WHERE OrdenId = @ordenId');
  if (!Number(conceptos.recordset[0].total) || RESTORE) {
    if (RESTORE) {
      await pool.request().input('ordenId', sql.Int, ordenId).query('DELETE FROM dbo.CotizacionConceptos WHERE OrdenId = @ordenId');
    }
    for (const c of data.conceptos) {
      await pool
        .request()
        .input('ordenId', sql.Int, ordenId)
        .input('descripcion', sql.NVarChar(150), c.descripcion)
        .input('detalle', sql.NVarChar(250), c.detalle)
        .input('monto', sql.Decimal(12, 2), c.monto)
        .input('requerido', sql.Bit, c.requerido ? 1 : 0)
        .input('aprobado', sql.Bit, c.aprobado ? 1 : 0)
        .query(`
          INSERT INTO dbo.CotizacionConceptos (OrdenId, Descripcion, Detalle, Monto, Requerido, Aprobado)
          VALUES (@ordenId, @descripcion, @detalle, @monto, @requerido, @aprobado)
        `);
    }
  }

  const puntos = await pool.request().input('ordenId', sql.Int, ordenId).query('SELECT COUNT(*) AS total FROM dbo.InspeccionPuntos WHERE OrdenId = @ordenId');
  if (!Number(puntos.recordset[0].total) || RESTORE) {
    if (RESTORE) {
      await pool.request().input('ordenId', sql.Int, ordenId).query('DELETE FROM dbo.InspeccionPuntos WHERE OrdenId = @ordenId');
    }
    for (const punto of data.inspeccion) {
      await pool
        .request()
        .input('ordenId', sql.Int, ordenId)
        .input('grupo', sql.NVarChar(80), punto.grupo)
        .input('nombre', sql.NVarChar(120), punto.nombre)
        .input('detalle', sql.NVarChar(250), punto.detalle)
        .input('estado', sql.NVarChar(20), punto.estado)
        .query(`
          INSERT INTO dbo.InspeccionPuntos (OrdenId, Grupo, Nombre, Detalle, Estado)
          VALUES (@ordenId, @grupo, @nombre, @detalle, @estado)
        `);
    }
  }

  if (RESTORE) {
    await pool.request().input('ordenId', sql.Int, ordenId).query('DELETE FROM dbo.Mensajes WHERE OrdenId = @ordenId');
  }

  const mensajes = await pool.request().input('ordenId', sql.Int, ordenId).query('SELECT COUNT(*) AS total FROM dbo.Mensajes WHERE OrdenId = @ordenId');
  if (!Number(mensajes.recordset[0].total) && data.mensajes?.length) {
    for (const m of data.mensajes) {
      await pool
        .request()
        .input('ordenId', sql.Int, ordenId)
        .input('emisor', sql.NVarChar(15), m.emisor)
        .input('texto', sql.NVarChar(500), m.texto)
        .input('creado', sql.DateTime2, m.creadoEn)
        .query(`
          INSERT INTO dbo.Mensajes (OrdenId, Emisor, Texto, CreadoEn)
          VALUES (@ordenId, @emisor, @texto, @creado)
        `);
    }
  }

  if (RESTORE) {
    await pool.request().input('ordenId', sql.Int, ordenId).query('DELETE FROM dbo.Pagos WHERE OrdenId = @ordenId');
  }

  if (data.pago) {
    const pago = RESTORE
      ? { recordset: [{ total: 0 }] }
      : await pool.request().input('ordenId', sql.Int, ordenId).query('SELECT COUNT(*) AS total FROM dbo.Pagos WHERE OrdenId = @ordenId');
    if (!Number(pago.recordset[0].total)) {
      await pool
        .request()
        .input('ordenId', sql.Int, ordenId)
        .input('monto', sql.Decimal(12, 2), data.pago.monto)
        .input('metodo', sql.NVarChar(40), data.pago.metodo)
        .input('folio', sql.NVarChar(20), data.pago.folio)
        .input('creado', sql.DateTime2, data.pago.creadoEn)
        .query(`
          INSERT INTO dbo.Pagos (OrdenId, Monto, Metodo, Folio, CreadoEn)
          VALUES (@ordenId, @monto, @metodo, @folio, @creado)
        `);
    }
  }
  return ordenId;
}

async function resetDemoHistorial(pool, vehiculoIds) {
  await pool
    .request()
    .input('v1', sql.Int, vehiculoIds[0])
    .input('v2', sql.Int, vehiculoIds[1])
    .input('v3', sql.Int, vehiculoIds[2])
    .query(`
      DELETE FROM dbo.OrdenesServicio
      WHERE VehiculoId IN (@v1, @v2, @v3)
        AND Folio NOT IN (N'OS-8841', N'OS-8845', N'OS-8839');
      DELETE FROM dbo.CambiosAceite WHERE VehiculoId IN (@v1, @v2, @v3);
      DELETE FROM dbo.Reparaciones WHERE VehiculoId IN (@v1, @v2, @v3);
      DELETE FROM dbo.Recordatorios WHERE VehiculoId IN (@v1, @v2, @v3);
      DELETE FROM dbo.Gastos WHERE VehiculoId IN (@v1, @v2, @v3);
    `);
}

async function main() {
  const pool = await getPool();

  const carlosId = await ensureEmpleado(pool, {
    codigo: 'EMP-042',
    nombre: 'Carlos Méndez',
    sucursal: 'Agencia Jeep Norte',
    correo: 'carlos.mendez@jeep.com',
    pin: '1234',
  });
  const sofiaId = await ensureEmpleado(pool, {
    codigo: 'EMP-017',
    nombre: 'Sofía Torres',
    sucursal: 'Agencia Jeep Norte',
    correo: 'sofia.torres@jeep.com',
    pin: '1234',
  });

  const robertoId = await ensureCliente(pool, {
    nombre: 'Roberto Vega Morales',
    telefono: '+52 55 4189 2210',
    correo: 'roberto.vega@correo.mx',
    password: 'jeep1234',
  });
  const luisId = await ensureCliente(pool, {
    nombre: 'Luis Morales',
    telefono: '+52 55 7788 1204',
    correo: 'luis.morales@correo.mx',
    password: 'jeep1234',
  });

  const cherokeeId = await ensureVehiculo(pool, {
    marca: 'Jeep',
    modelo: 'Cherokee XJ 4x4',
    anio: 1992,
    placa: 'XJ-92-4X4',
    color: 'Rojo Burdeos',
    vin: '1J4FJ68S9NL214890',
    kilometraje: 148200,
    clienteId: robertoId,
    empleadoId: carlosId,
    especificacionAceite: '10W-40 Alto Kilometraje',
  });
  const wranglerId = await ensureVehiculo(pool, {
    marca: 'Jeep',
    modelo: 'Wrangler Rubicon 2023',
    anio: 2023,
    placa: 'JEP-804-B',
    color: 'Blanco',
    vin: '1C4JJXFG9PW512884',
    kilometraje: 28400,
    clienteId: robertoId,
    empleadoId: carlosId,
    especificacionAceite: '5W-30 Sintético',
  });
  const grandCherokeeId = await ensureVehiculo(pool, {
    marca: 'Jeep',
    modelo: 'Grand Cherokee L',
    anio: 2021,
    placa: 'JEP-903-C',
    color: 'Gris Granito',
    vin: '1C4RJKAG1M8120451',
    kilometraje: 45900,
    clienteId: luisId,
    empleadoId: sofiaId,
    especificacionAceite: '5W-30 Sintético',
  });

  if (RESTORE) {
    await resetDemoHistorial(pool, [cherokeeId, wranglerId, grandCherokeeId]);
  }
  await ensureCodigoAcceso(pool, cherokeeId, robertoId, 'JEEP-8492');

  await ensureAceite(pool, cherokeeId, {
    fecha: fixedDate('2026-09-18'),
    kilometraje: 144000,
    tipoAceite: '10W-40 Alto Kilometraje',
    litros: 4.5,
    costo: 2150,
    proximoKilometraje: 150000,
    proximaFecha: fixedDate('2027-03-18'),
    taller: 'Filtro Mopar MO-090',
    notas: 'Aceite 10W-40 + filtro Mopar MO-090',
  });
  await ensureAceite(pool, wranglerId, {
    fecha: fixedDate('2026-06-02'),
    kilometraje: 24000,
    tipoAceite: '5W-30 Sintético',
    litros: 5,
    costo: 0,
    proximoKilometraje: 28000,
    proximaFecha: fixedDate('2026-12-20'),
    taller: 'Servicio 20,000 km Rubicon',
    notas: 'Incluido en servicio de 20,000 km Rubicon',
  });

  await ensureReparacion(pool, cherokeeId, {
    fecha: fixedDate('2026-12-14'),
    descripcion: 'Ajuste de suspensión Lift 3.5" y bujes',
    taller: 'Asesor: Carlos Méndez',
    kilometraje: 147900,
    costo: 5800,
  });
  await ensureReparacion(pool, cherokeeId, {
    fecha: fixedDate('2026-09-18'),
    descripcion: 'Afinación motor 4.0L',
    taller: 'Jeep Heritage Taller',
    kilometraje: 144000,
    costo: 3950,
  });
  await ensureReparacion(pool, wranglerId, {
    fecha: fixedDate('2026-07-02'),
    descripcion: 'Servicio 20,000 km Rubicon',
    taller: 'Asesor: Sofía Torres',
    kilometraje: 20120,
    costo: 6550,
  });

  await ensureRecordatorio(pool, cherokeeId, {
    tipo: 'Diferenciales 4x4',
    descripcion: 'A los 150,000 km',
    fechaProgramada: isoDateFromNow(5),
    kilometrajeProgramado: 150000,
  });
  await ensureRecordatorio(pool, cherokeeId, {
    tipo: 'Transfer case NP242',
    descripcion: 'A los 160,000 km',
    fechaProgramada: isoDateFromNow(55),
    kilometrajeProgramado: 160000,
  });
  await ensureRecordatorio(pool, wranglerId, {
    tipo: 'Aceite',
    descripcion: 'Cambio de aceite 5W-30',
    fechaProgramada: null,
    kilometrajeProgramado: 28000,
  });
  await ensureRecordatorio(pool, wranglerId, {
    tipo: 'Rotación de llantas 33"',
    descripcion: 'Próxima rotación',
    fechaProgramada: isoDateFromNow(40),
    kilometrajeProgramado: 35000,
  });

  const inspeccionBase = [
    { grupo: 'Tren motriz 4x4', nombre: 'Diferenciales Dana 30 / 35', detalle: 'Aceite 75W-140 degradado', estado: 'Urgente' },
    { grupo: 'Tren motriz 4x4', nombre: 'Transferencia NP231 4x4', detalle: 'Nivel ATF y retenes sin fugas', estado: 'Optimo' },
    { grupo: 'Tren motriz 4x4', nombre: 'Crucetas y flecha cardán', detalle: 'Requiere engrase preventivo', estado: 'Precaucion' },
    { grupo: 'Suspensión, winch y frenos', nombre: 'Kit Suspensión Lift 3.5"', detalle: 'Amortiguadores Bilstein firmes', estado: 'Optimo' },
    { grupo: 'Suspensión, winch y frenos', nombre: 'Winch delantero y cable', detalle: 'Holgura leve en enrollado', estado: 'Precaucion' },
    { grupo: 'Suspensión, winch y frenos', nombre: 'Frenos y llantas All-Terrain', detalle: 'Balatas al 75% · Presión 35 PSI', estado: 'Optimo' },
  ];

  await ensureOrden(pool, {
    folio: 'OS-8841',
    vehiculoId: cherokeeId,
    empleadoId: carlosId,
    bahia: 'Bahía 1',
    descripcionTrabajo: 'Servicio de diferenciales 4x4 y revisión de winch',
    estadoGeneral: 'En proceso',
    porcentajeAvance: 65,
    totalEstimado: 2400,
    cotizacionEstado: 'Por aprobar',
    diagnostico: 'Se detectó aceite degradado en diferencial delantero y resequedad en cruceta derecha. Cable de winch con holgura leve.',
    evidenciaTexto: 'Se detectó aceite degradado en diferencial delantero y resequedad en cruceta derecha. Cable de winch con holgura leve.',
    horaCreacion: 8,
    horaEntrega: '17:30',
    etapas: [
      { numeroPaso: 1, titulo: 'Recepción en bahía', detalle: 'Registro de VIN, color, kilometraje (148,200 km) y envío de código al dueño.', estado: 'Completado', actualizadoEn: dateTimeFromNow(0, 9, 15) },
      { numeroPaso: 2, titulo: 'Diagnóstico 4x4', detalle: 'Inspección de diferenciales Dana 30/35, crucetas delanteras y cableado de winch.', estado: 'Completado', actualizadoEn: dateTimeFromNow(0, 10, 40) },
      { numeroPaso: 3, titulo: 'Reparación en curso', detalle: 'Cambio de aceite de diferenciales 75W-140, lubricación de crucetas y prueba de winch.', estado: 'Activo', actualizadoEn: dateTimeFromNow(0, 10, 45) },
      { numeroPaso: 4, titulo: 'Calidad y entrega', detalle: 'Prueba de ruta 4x4, lavado de cortesía y aviso por WhatsApp para entrega.', estado: 'Pendiente', actualizadoEn: dateTimeFromNow(0, 17, 30) },
    ],
    conceptos: [
      { descripcion: 'Aceite sintético 75W-140', detalle: 'Diferenciales Dana 30 / 35 · Requerido', monto: 1150, requerido: true, aprobado: true },
      { descripcion: 'Lubricación de crucetas 4x4', detalle: 'Mano de obra e inspección · Requerido', monto: 650, requerido: true, aprobado: true },
      { descripcion: 'Tensado y prueba de winch', detalle: 'Mantenimiento preventivo · Opcional', monto: 600, requerido: false, aprobado: true },
    ],
    inspeccion: inspeccionBase,
    mensajes: [
      { emisor: 'asesor', texto: 'Hola Roberto, ya ingresamos tu Cherokee XJ 1992 a Bahía 1. Terminamos el diagnóstico del diferencial delantero Dana 30 y las crucetas.', creadoEn: dateTimeFromNow(0, 10, 42) },
      { emisor: 'asesor', texto: 'Te comparto la foto de evidencia y la cotización por $2,400 MXN para cambio de aceite 75W-140 y ajuste de winch.', creadoEn: dateTimeFromNow(0, 10, 45) },
      { emisor: 'cliente', texto: '¡Excelente Carlos! ¿Si la apruebo ahorita queda lista hoy mismo antes de las 5:30 pm?', creadoEn: dateTimeFromNow(0, 10, 48) },
      { emisor: 'asesor', texto: 'Sí, sin problema. Tenemos el aceite Mopar 75W-140 en almacén y te la entregamos lavada a las 17:30.', creadoEn: dateTimeFromNow(0, 10, 50) },
    ],
  });

  await ensureOrden(pool, {
    folio: 'OS-8845',
    vehiculoId: wranglerId,
    empleadoId: sofiaId,
    bahia: 'Bahía 3',
    descripcionTrabajo: 'Cambio de aceite 5W-30 + filtro Mopar',
    estadoGeneral: 'Cotización',
    porcentajeAvance: 20,
    totalEstimado: 2850,
    cotizacionEstado: 'Sin cotización',
    diagnostico: 'Servicio de mantenimiento de 28,000 km. Aceite ligeramente vencido por 400 km.',
    evidenciaTexto: 'Cambio de aceite programado para Wrangler Rubicon 2023 con filtro Mopar original.',
    horaCreacion: 9,
    horaEntrega: '17:30',
    etapas: [
      { numeroPaso: 1, titulo: 'Recepción en bahía', detalle: 'Registro de VIN, color y kilometraje (28,400 km).', estado: 'Completado', actualizadoEn: dateTimeFromNow(0, 9, 10) },
      { numeroPaso: 2, titulo: 'Diagnóstico 4x4', detalle: 'Revisión de niveles, filtro y estado del aceite 5W-30.', estado: 'Activo', actualizadoEn: dateTimeFromNow(0, 9, 30) },
      { numeroPaso: 3, titulo: 'Reparación en curso', detalle: 'Cambio de aceite 5W-30 sintético y filtro Mopar.', estado: 'Pendiente', actualizadoEn: dateTimeFromNow(0, 11, 0) },
      { numeroPaso: 4, titulo: 'Calidad y entrega', detalle: 'Lavado de cortesía y aviso por WhatsApp.', estado: 'Pendiente', actualizadoEn: dateTimeFromNow(0, 17, 30) },
    ],
    conceptos: [
      { descripcion: 'Cambio de aceite 5W-30 + filtro Mopar', detalle: 'Servicio de mantenimiento · Requerido', monto: 2850, requerido: true, aprobado: true },
    ],
    inspeccion: inspeccionBase.map((p) => ({ ...p, estado: 'Optimo' })),
  });

  await ensureOrden(pool, {
    folio: 'OS-8839',
    vehiculoId: grandCherokeeId,
    empleadoId: sofiaId,
    bahia: 'Bahía 2',
    descripcionTrabajo: 'Servicio 30,000 km · Tarjeta terminación 4821',
    estadoGeneral: 'Pagado',
    porcentajeAvance: 100,
    totalEstimado: 6550,
    cotizacionEstado: 'Aprobada',
    diagnostico: 'Servicio completo de 30,000 km con revisión multipunto sin hallazgos urgentes.',
    evidenciaTexto: 'Servicio de 30,000 km completado. Pago con tarjeta terminación 4821.',
    horaCreacion: 7,
    horaEntrega: '12:00',
    etapas: [
      { numeroPaso: 1, titulo: 'Recepción en bahía', detalle: 'Registro de VIN, color y kilometraje (45,900 km).', estado: 'Completado', actualizadoEn: dateTimeFromNow(0, 7, 20) },
      { numeroPaso: 2, titulo: 'Diagnóstico 4x4', detalle: 'Inspección multipunto sin hallazgos urgentes.', estado: 'Completado', actualizadoEn: dateTimeFromNow(0, 8, 0) },
      { numeroPaso: 3, titulo: 'Reparación en curso', detalle: 'Servicio de 30,000 km completo.', estado: 'Completado', actualizadoEn: dateTimeFromNow(0, 10, 15) },
      { numeroPaso: 4, titulo: 'Calidad y entrega', detalle: 'Prueba de ruta y entrega al cliente.', estado: 'Completado', actualizadoEn: dateTimeFromNow(0, 11, 30) },
    ],
    conceptos: [
      { descripcion: 'Servicio 30,000 km', detalle: 'Incluye revisión multipunto y materiales · Requerido', monto: 6550, requerido: true, aprobado: true },
    ],
    inspeccion: inspeccionBase.map((p) => ({ ...p, estado: 'Optimo' })),
    pago: {
      monto: 6550,
      metodo: 'Tarjeta',
      folio: 'F-1042',
      creadoEn: dateTimeFromNow(0, 11, 45),
    },
  });

  console.log(`Seed demo Jeep Service aplicado${RESTORE ? ' (--restore: demo completa restaurada)' : ''}: 2 asesores, 2 clientes, 3 vehículos Jeep, órdenes OS-8841/OS-8845/OS-8839, aceites, reparaciones, recordatorios e inspecciones.`);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('Error aplicando seed demo:', err.message || err);
    process.exit(1);
  });
