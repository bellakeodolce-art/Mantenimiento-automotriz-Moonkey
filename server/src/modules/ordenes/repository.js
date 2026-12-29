const { sql } = require('../../db');
const { toNum } = require('../../utils');

const DEFAULT_ETAPAS = [
  { numero: 1, titulo: 'Recepción en bahía', detalle: 'Registro de VIN, color, kilometraje inicial y envío de código al dueño.' },
  { numero: 2, titulo: 'Diagnóstico 4x4', detalle: 'Inspección mecánica multipunto y revisión general.' },
  { numero: 3, titulo: 'Reparación en curso', detalle: 'Ejecución de los trabajos autorizados por el cliente.' },
  { numero: 4, titulo: 'Calidad y entrega', detalle: 'Prueba de ruta, lavado de cortesía y aviso de liberación.' },
];

const DEFAULT_INSPECCION = [
  { grupo: 'Tren motriz 4x4', nombre: 'Diferenciales Dana 30 / 35', detalle: 'Aceite 75W-140 degradado' },
  { grupo: 'Tren motriz 4x4', nombre: 'Transferencia NP231 4x4', detalle: 'Nivel ATF y retenes sin fugas' },
  { grupo: 'Tren motriz 4x4', nombre: 'Crucetas y flecha cardán', detalle: 'Requiere engrase preventivo' },
  { grupo: 'Suspensión, winch y frenos', nombre: 'Kit Suspensión Lift 3.5"', detalle: 'Amortiguadores Bilstein firmes' },
  { grupo: 'Suspensión, winch y frenos', nombre: 'Winch delantero y cable', detalle: 'Holgura leve en enrollado' },
  { grupo: 'Suspensión, winch y frenos', nombre: 'Frenos y llantas All-Terrain', detalle: 'Balatas al 75% · Presión 35 PSI' },
];

const SELECT_ORDEN = `
  SELECT
    o.Id AS id,
    o.Folio AS folio,
    o.Bahia AS bahia,
    o.DescripcionTrabajo AS descripcionTrabajo,
    o.EstadoGeneral AS estadoGeneral,
    o.PorcentajeAvance AS porcentajeAvance,
    o.TotalEstimado AS totalEstimado,
    o.CotizacionEstado AS cotizacionEstado,
    o.Diagnostico AS diagnostico,
    o.EvidenciaTexto AS evidenciaTexto,
    CONVERT(char(10), o.CreadoEn, 23) AS fechaCreacion,
    CONVERT(char(5), o.CreadoEn, 108) AS horaCreacion,
    CONVERT(char(5), o.EntregaEstimada, 108) AS entregaEstimada,
    CONVERT(char(10), o.EntregaEstimada, 23) AS entregaEstimadaFecha,
    v.Id AS vehiculoId,
    v.VIN AS vin,
    v.Marca AS marca,
    v.Modelo AS modelo,
    v.Anio AS anio,
    v.Color AS color,
    v.Placa AS placa,
    v.KilometrajeActual AS kilometrajeActual,
    v.ClienteId AS clienteId,
    c.NombreCompleto AS clienteNombre,
    c.Telefono AS clienteTelefono,
    c.Correo AS clienteCorreo,
    e.Id AS asesorId,
    e.NombreCompleto AS asesorNombre,
    e.CodigoEmpleado AS asesorCodigo,
    e.Sucursal AS asesorSucursal,
    (SELECT TOP 1 ca.Codigo FROM dbo.CodigosAcceso ca WHERE ca.VehiculoId = v.Id ORDER BY ca.CreadoEn DESC) AS codigoAcceso
  FROM dbo.OrdenesServicio o
  INNER JOIN dbo.Vehiculos v ON v.Id = o.VehiculoId
  LEFT JOIN dbo.Clientes c ON c.Id = v.ClienteId
  LEFT JOIN dbo.Empleados e ON e.Id = o.EmpleadoId
`;

function makeRequest(executor) {
  return executor instanceof sql.Transaction ? new sql.Request(executor) : executor.request();
}

function mapPago(row) {
  if (!row) return null;
  return { ...row, monto: toNum(row.monto) };
}

function mapOrden(row) {
  return {
    id: row.id,
    folio: row.folio,
    bahia: row.bahia,
    descripcionTrabajo: row.descripcionTrabajo,
    estadoGeneral: row.estadoGeneral,
    porcentajeAvance: Number(row.porcentajeAvance) || 0,
    totalEstimado: toNum(row.totalEstimado),
    cotizacionEstado: row.cotizacionEstado,
    diagnostico: row.diagnostico,
    evidenciaTexto: row.evidenciaTexto,
    fechaCreacion: row.fechaCreacion,
    horaCreacion: row.horaCreacion,
    entregaEstimada: row.entregaEstimada,
    entregaEstimadaFecha: row.entregaEstimadaFecha,
    codigoAcceso: row.codigoAcceso,
    vehiculo: {
      id: row.vehiculoId,
      vin: row.vin,
      marca: row.marca,
      modelo: row.modelo,
      anio: row.anio,
      color: row.color,
      placa: row.placa,
      kilometrajeActual: row.kilometrajeActual,
      clienteId: row.clienteId,
      clienteNombre: row.clienteNombre,
      clienteTelefono: row.clienteTelefono,
      clienteCorreo: row.clienteCorreo,
    },
    asesor: row.asesorId
      ? {
          id: row.asesorId,
          nombre: row.asesorNombre,
          codigo: row.asesorCodigo,
          sucursal: row.asesorSucursal,
        }
      : null,
  };
}

function mapEtapa(row) {
  return { ...row, numeroPaso: Number(row.numeroPaso) };
}

function mapConcepto(row) {
  return {
    ...row,
    monto: toNum(row.monto),
    requerido: Boolean(row.requerido),
    aprobado: Boolean(row.aprobado),
  };
}

function groupByOrdenId(rows, mapper = (x) => x) {
  const map = new Map();
  for (const row of rows) {
    const key = row.ordenId;
    const { ordenId, ...rest } = row;
    let list = map.get(key);
    if (!list) {
      list = [];
      map.set(key, list);
    }
    list.push(mapper(rest));
  }
  return map;
}

function bindIds(req, ids) {
  ids.forEach((id, i) => req.input(`id${i}`, sql.Int, id));
  return ids.map((_, i) => `@id${i}`).join(', ');
}

async function cargarOrdenesPorIds(pool, ids) {
  if (!ids.length) return [];
  const ordenesMap = new Map();
  const CHUNK_SIZE = 500;

  for (let offset = 0; offset < ids.length; offset += CHUNK_SIZE) {
    const chunk = ids.slice(offset, offset + CHUNK_SIZE);
    const baseReq = pool.request();
    const etapasReq = pool.request();
    const conceptosReq = pool.request();
    const inspeccionReq = pool.request();
    const mensajesReq = pool.request();
    const pagosReq = pool.request();

    const baseList = bindIds(baseReq, chunk);
    const etapasList = bindIds(etapasReq, chunk);
    const conceptosList = bindIds(conceptosReq, chunk);
    const inspeccionList = bindIds(inspeccionReq, chunk);
    const mensajesList = bindIds(mensajesReq, chunk);
    const pagosList = bindIds(pagosReq, chunk);

    const [
      baseResult,
      etapasResult,
      conceptosResult,
      inspeccionResult,
      mensajesResult,
      pagosResult,
    ] = await Promise.all([
      baseReq.query(`${SELECT_ORDEN} WHERE o.Id IN (${baseList})`),
      etapasReq.query(`
        SELECT OrdenId AS ordenId, Id AS id, NumeroPaso AS numeroPaso, Titulo AS titulo,
               Detalle AS detalle, Estado AS estado,
               CONVERT(char(5), ActualizadoEn, 108) AS hora,
               CONVERT(char(10), ActualizadoEn, 23) AS fecha
        FROM dbo.EtapasProceso
        WHERE OrdenId IN (${etapasList})
        ORDER BY OrdenId ASC, NumeroPaso ASC
      `),
      conceptosReq.query(`
        SELECT OrdenId AS ordenId, Id AS id, Descripcion AS descripcion, Detalle AS detalle,
               Monto AS monto, CAST(Requerido AS BIT) AS requerido, CAST(Aprobado AS BIT) AS aprobado
        FROM dbo.CotizacionConceptos
        WHERE OrdenId IN (${conceptosList})
        ORDER BY OrdenId ASC, Id ASC
      `),
      inspeccionReq.query(`
        SELECT OrdenId AS ordenId, Id AS id, Grupo AS grupo, Nombre AS nombre,
               Detalle AS detalle, Estado AS estado
        FROM dbo.InspeccionPuntos
        WHERE OrdenId IN (${inspeccionList})
        ORDER BY OrdenId ASC, Id ASC
      `),
      mensajesReq.query(`
        SELECT OrdenId AS ordenId, Id AS id, Emisor AS emisor, Texto AS texto,
               CONVERT(char(5), CreadoEn, 108) AS hora,
               CONVERT(char(10), CreadoEn, 23) AS fecha
        FROM dbo.Mensajes
        WHERE OrdenId IN (${mensajesList})
        ORDER BY OrdenId ASC, CreadoEn ASC, Id ASC
      `),
      pagosReq.query(`
        SELECT ordenId, id, monto, metodo, folio, fecha, hora
        FROM (
          SELECT OrdenId AS ordenId, Id AS id, Monto AS monto, Metodo AS metodo, Folio AS folio,
                 CONVERT(char(10), CreadoEn, 23) AS fecha,
                 CONVERT(char(5), CreadoEn, 108) AS hora,
                 ROW_NUMBER() OVER (PARTITION BY OrdenId ORDER BY CreadoEn DESC, Id DESC) AS rn
          FROM dbo.Pagos
          WHERE OrdenId IN (${pagosList})
        ) p
        WHERE p.rn = 1
      `),
    ]);

    const etapasByOrden = groupByOrdenId(etapasResult.recordset, mapEtapa);
    const conceptosByOrden = groupByOrdenId(conceptosResult.recordset, mapConcepto);
    const inspeccionByOrden = groupByOrdenId(inspeccionResult.recordset);
    const mensajesByOrden = groupByOrdenId(mensajesResult.recordset);
    const pagoByOrden = new Map();
    for (const row of pagosResult.recordset) {
      const { ordenId, ...rest } = row;
      pagoByOrden.set(ordenId, mapPago(rest));
    }

    for (const base of baseResult.recordset) {
      ordenesMap.set(base.id, {
        ...mapOrden(base),
        etapas: etapasByOrden.get(base.id) || [],
        conceptos: conceptosByOrden.get(base.id) || [],
        inspeccion: inspeccionByOrden.get(base.id) || [],
        mensajes: mensajesByOrden.get(base.id) || [],
        pago: pagoByOrden.get(base.id) || null,
      });
    }
  }

  return ids.map((id) => ordenesMap.get(id)).filter(Boolean);
}

async function obtenerOrdenCompleta(pool, id) {
  const [orden] = await cargarOrdenesPorIds(pool, [id]);
  return orden || null;
}

async function listarOrdenesCompletas(pool, filters = {}) {
  const { q = null, clienteId = null, vehiculoId = null, activas = false } = filters;
  const result = await pool
    .request()
    .input('q', sql.NVarChar(120), q ? `%${q}%` : null)
    .input('clienteId', sql.Int, clienteId)
    .input('vehiculoId', sql.Int, vehiculoId)
    .input('activas', sql.Bit, activas ? 1 : 0)
    .query(`
      SELECT o.Id AS id
      FROM dbo.OrdenesServicio o
      INNER JOIN dbo.Vehiculos v ON v.Id = o.VehiculoId
      LEFT JOIN dbo.Clientes c ON c.Id = v.ClienteId
      WHERE (@clienteId IS NULL OR v.ClienteId = @clienteId)
        AND (@vehiculoId IS NULL OR o.VehiculoId = @vehiculoId)
        AND (@activas = 0 OR o.EstadoGeneral NOT IN (N'Pagado', N'Entregado'))
        AND (
          @q IS NULL OR o.Folio LIKE @q OR v.Placa LIKE @q
          OR v.Modelo LIKE @q OR c.NombreCompleto LIKE @q
          OR o.DescripcionTrabajo LIKE @q
        )
      ORDER BY CASE WHEN o.EstadoGeneral IN (N'Pagado', N'Entregado') THEN 1 ELSE 0 END,
               o.CreadoEn DESC, o.Id DESC
    `);
  return cargarOrdenesPorIds(pool, result.recordset.map((r) => r.id));
}

async function obtenerPagosHoy(pool) {
  const result = await pool.request().query(`
    SELECT ISNULL(SUM(Monto), 0) AS cobradoHoy, COUNT(*) AS recibosHoy
    FROM dbo.Pagos
    WHERE CAST(CreadoEn AS DATE) = CAST(SYSDATETIME() AS DATE)
  `);
  const row = result.recordset[0] || {};
  return {
    cobradoHoy: toNum(row.cobradoHoy) || 0,
    recibosHoy: Number(row.recibosHoy) || 0,
  };
}

async function vehiculoExiste(executor, vehiculoId) {
  const result = await makeRequest(executor)
    .input('id', sql.Int, vehiculoId)
    .query('SELECT Id FROM dbo.Vehiculos WHERE Id = @id');
  return Boolean(result.recordset[0]);
}

async function primerEmpleadoActivo(executor) {
  const result = await makeRequest(executor).query('SELECT TOP 1 Id FROM dbo.Empleados WHERE Activo = 1 ORDER BY Id');
  return result.recordset[0]?.Id ?? null;
}

async function crearOrdenBase(executor, data) {
  const result = await makeRequest(executor)
    .input('folio', sql.NVarChar(20), data.folio)
    .input('vehiculoId', sql.Int, data.vehiculoId)
    .input('empleadoId', sql.Int, data.empleadoId)
    .input('bahia', sql.NVarChar(20), data.bahia)
    .input('descripcion', sql.NVarChar(250), data.descripcionTrabajo)
    .input('estado', sql.NVarChar(30), data.estadoGeneral)
    .input('total', sql.Decimal(12, 2), data.totalEstimado)
    .input('diagnostico', sql.NVarChar(500), data.diagnostico)
    .query(`
      INSERT INTO dbo.OrdenesServicio
        (Folio, VehiculoId, EmpleadoId, Bahia, DescripcionTrabajo, EstadoGeneral, PorcentajeAvance, TotalEstimado, CotizacionEstado, Diagnostico, EvidenciaTexto, EntregaEstimada)
      VALUES
        (@folio, @vehiculoId, @empleadoId, @bahia, @descripcion, @estado, 25, @total, N'Por aprobar', @diagnostico, @diagnostico, DATEADD(HOUR, 6, SYSDATETIME()));
      SELECT CAST(SCOPE_IDENTITY() AS INT) AS id;
    `);
  return result.recordset[0].id;
}

async function insertarEtapas(executor, ordenId) {
  for (const etapa of DEFAULT_ETAPAS) {
    const estado = etapa.numero === 1 ? 'Completado' : etapa.numero === 2 ? 'Activo' : 'Pendiente';
    await makeRequest(executor)
      .input('ordenId', sql.Int, ordenId)
      .input('numero', sql.Int, etapa.numero)
      .input('titulo', sql.NVarChar(80), etapa.titulo)
      .input('detalle', sql.NVarChar(250), etapa.detalle)
      .input('estado', sql.NVarChar(20), estado)
      .query(`
        INSERT INTO dbo.EtapasProceso (OrdenId, NumeroPaso, Titulo, Detalle, Estado)
        VALUES (@ordenId, @numero, @titulo, @detalle, @estado)
      `);
  }
}

async function insertarConceptoInicial(executor, ordenId, descripcionTrabajo, totalEstimado) {
  await makeRequest(executor)
    .input('ordenId', sql.Int, ordenId)
    .input('descripcion', sql.NVarChar(150), descripcionTrabajo)
    .input('monto', sql.Decimal(12, 2), totalEstimado)
    .query(`
      INSERT INTO dbo.CotizacionConceptos (OrdenId, Descripcion, Detalle, Monto, Requerido, Aprobado)
      VALUES (@ordenId, @descripcion, N'Servicio estimado · Requerido', @monto, 1, 1)
    `);
}

async function insertarInspeccionDefaults(executor, ordenId) {
  for (const punto of DEFAULT_INSPECCION) {
    await makeRequest(executor)
      .input('ordenId', sql.Int, ordenId)
      .input('grupo', sql.NVarChar(80), punto.grupo)
      .input('nombre', sql.NVarChar(120), punto.nombre)
      .input('detalle', sql.NVarChar(250), punto.detalle)
      .query(`
        INSERT INTO dbo.InspeccionPuntos (OrdenId, Grupo, Nombre, Detalle, Estado)
        VALUES (@ordenId, @grupo, @nombre, @detalle, N'Optimo')
      `);
  }
}

async function actualizarOrden(executor, id, data) {
  await makeRequest(executor)
    .input('id', sql.Int, id)
    .input('estado', sql.NVarChar(30), data.estadoGeneral)
    .input('avance', sql.Int, data.porcentajeAvance)
    .input('bahia', sql.NVarChar(20), data.bahia)
    .input('descripcion', sql.NVarChar(250), data.descripcionTrabajo)
    .input('total', sql.Decimal(12, 2), data.totalEstimado)
    .input('cotizacion', sql.NVarChar(20), data.cotizacionEstado)
    .input('diagnostico', sql.NVarChar(500), data.diagnostico)
    .input('evidencia', sql.NVarChar(500), data.evidenciaTexto)
    .query(`
      UPDATE dbo.OrdenesServicio
      SET EstadoGeneral = @estado,
          PorcentajeAvance = @avance,
          Bahia = @bahia,
          DescripcionTrabajo = @descripcion,
          TotalEstimado = @total,
          CotizacionEstado = @cotizacion,
          Diagnostico = @diagnostico,
          EvidenciaTexto = @evidencia
      WHERE Id = @id
    `);
}

async function actualizarEstadoEtapa(executor, ordenId, numero, estado) {
  await makeRequest(executor)
    .input('ordenId', sql.Int, ordenId)
    .input('numero', sql.Int, numero)
    .input('estado', sql.NVarChar(20), estado)
    .query(`
      UPDATE dbo.EtapasProceso
      SET Estado = @estado, ActualizadoEn = SYSDATETIME()
      WHERE OrdenId = @ordenId AND NumeroPaso = @numero
    `);
}

async function listarEstadosEtapas(executor, ordenId) {
  const result = await makeRequest(executor)
    .input('ordenId', sql.Int, ordenId)
    .query('SELECT NumeroPaso, Estado FROM dbo.EtapasProceso WHERE OrdenId = @ordenId ORDER BY NumeroPaso');
  return result.recordset;
}

async function actualizarAvanceYEstado(executor, ordenId, avance, estado) {
  await makeRequest(executor)
    .input('ordenId', sql.Int, ordenId)
    .input('avance', sql.Int, avance)
    .input('estado', sql.NVarChar(30), estado)
    .query('UPDATE dbo.OrdenesServicio SET PorcentajeAvance = @avance, EstadoGeneral = @estado WHERE Id = @ordenId');
}

async function reiniciarAprobacionConceptos(executor, ordenId) {
  await makeRequest(executor)
    .input('ordenId', sql.Int, ordenId)
    .query('UPDATE dbo.CotizacionConceptos SET Aprobado = CASE WHEN Requerido = 1 THEN 1 ELSE 0 END WHERE OrdenId = @ordenId');
}

async function aprobarConcepto(executor, ordenId, conceptoId) {
  await makeRequest(executor)
    .input('ordenId', sql.Int, ordenId)
    .input('conceptoId', sql.Int, conceptoId)
    .query('UPDATE dbo.CotizacionConceptos SET Aprobado = 1 WHERE OrdenId = @ordenId AND Id = @conceptoId');
}

async function actualizarCotizacionOrden(executor, ordenId, cotizacionEstado, estadoOrden) {
  await makeRequest(executor)
    .input('id', sql.Int, ordenId)
    .input('cotizacion', sql.NVarChar(20), cotizacionEstado)
    .input('estadoOrden', sql.NVarChar(30), estadoOrden)
    .query(`
      UPDATE dbo.OrdenesServicio
      SET CotizacionEstado = @cotizacion,
          EstadoGeneral = @estadoOrden,
          PorcentajeAvance = CASE WHEN @cotizacion = N'Aprobada' AND PorcentajeAvance < 25 THEN 25 ELSE PorcentajeAvance END
      WHERE Id = @id
    `);
}

async function actualizarEstadoPuntoInspeccion(executor, ordenId, puntoId, estado) {
  await makeRequest(executor)
    .input('ordenId', sql.Int, ordenId)
    .input('puntoId', sql.Int, puntoId)
    .input('estado', sql.NVarChar(20), estado)
    .query('UPDATE dbo.InspeccionPuntos SET Estado = @estado WHERE OrdenId = @ordenId AND Id = @puntoId');
}

async function obtenerOwnerOrden(executor, ordenId) {
  const result = await makeRequest(executor)
    .input('id', sql.Int, ordenId)
    .query(`
      SELECT o.Id, v.ClienteId
      FROM dbo.OrdenesServicio o
      INNER JOIN dbo.Vehiculos v ON v.Id = o.VehiculoId
      WHERE o.Id = @id
    `);
  return result.recordset[0] || null;
}

async function crearMensaje(executor, ordenId, emisor, texto) {
  const insert = await makeRequest(executor)
    .input('ordenId', sql.Int, ordenId)
    .input('emisor', sql.NVarChar(15), emisor)
    .input('texto', sql.NVarChar(500), texto)
    .query(`
      INSERT INTO dbo.Mensajes (OrdenId, Emisor, Texto)
      VALUES (@ordenId, @emisor, @texto);
      SELECT CAST(SCOPE_IDENTITY() AS INT) AS id;
    `);
  const mensaje = await makeRequest(executor)
    .input('id', sql.Int, insert.recordset[0].id)
    .query(`
      SELECT Id AS id, Emisor AS emisor, Texto AS texto,
             CONVERT(char(5), CreadoEn, 108) AS hora, CONVERT(char(10), CreadoEn, 23) AS fecha
      FROM dbo.Mensajes WHERE Id = @id
    `);
  return mensaje.recordset[0];
}

async function existePago(executor, ordenId) {
  const result = await makeRequest(executor)
    .input('ordenId', sql.Int, ordenId)
    .query('SELECT TOP 1 1 AS x FROM dbo.Pagos WHERE OrdenId = @ordenId');
  return Boolean(result.recordset[0]);
}

async function registrarPagoYCompletarOrden(executor, orden, monto, metodo, folio) {
  await makeRequest(executor)
    .input('ordenId', sql.Int, orden.id)
    .input('monto', sql.Decimal(12, 2), monto)
    .input('metodo', sql.NVarChar(40), metodo)
    .input('folio', sql.NVarChar(20), folio)
    .query(`
      INSERT INTO dbo.Pagos (OrdenId, Monto, Metodo, Folio)
      VALUES (@ordenId, @monto, @metodo, @folio);
      UPDATE dbo.OrdenesServicio
      SET EstadoGeneral = N'Pagado', PorcentajeAvance = 100, CotizacionEstado = N'Aprobada'
      WHERE Id = @ordenId;
      UPDATE dbo.EtapasProceso
      SET Estado = N'Completado', ActualizadoEn = SYSDATETIME()
      WHERE OrdenId = @ordenId;
    `);

  await makeRequest(executor)
    .input('vehiculoId', sql.Int, orden.vehiculo.id)
    .input('descripcion', sql.NVarChar(500), orden.descripcionTrabajo)
    .input('taller', sql.NVarChar(100), orden.asesor ? `Asesor: ${orden.asesor.nombre}` : 'Jeep Service')
    .input('km', sql.Int, orden.vehiculo.kilometrajeActual)
    .input('costo', sql.Decimal(12, 2), monto)
    .query(`
      IF NOT EXISTS (
        SELECT 1 FROM dbo.Reparaciones
        WHERE VehiculoId = @vehiculoId AND Descripcion = @descripcion AND Fecha = CAST(SYSDATETIME() AS DATE)
      )
      INSERT INTO dbo.Reparaciones (VehiculoId, Fecha, Descripcion, Taller, Kilometraje, Costo)
      VALUES (@vehiculoId, CAST(SYSDATETIME() AS DATE), @descripcion, @taller, @km, @costo)
    `);
}

async function generarFolio(executor) {
  for (let intento = 0; intento < 25; intento++) {
    const folio = `OS-${Math.floor(1000 + Math.random() * 9000)}`;
    const existe = await makeRequest(executor)
      .input('folio', sql.NVarChar(20), folio)
      .query('SELECT 1 AS x FROM dbo.OrdenesServicio WHERE Folio = @folio');
    if (!existe.recordset[0]) return folio;
  }
  return `OS-${Date.now().toString().slice(-4)}`;
}

async function generarCodigoAcceso(executor) {
  for (let intento = 0; intento < 25; intento++) {
    const codigo = `JEEP-${Math.floor(1000 + Math.random() * 9000)}`;
    const existe = await makeRequest(executor)
      .input('codigo', sql.NVarChar(20), codigo)
      .query('SELECT 1 AS x FROM dbo.CodigosAcceso WHERE Codigo = @codigo');
    if (!existe.recordset[0]) return codigo;
  }
  return `JEEP-${Date.now().toString().slice(-4)}`;
}

module.exports = {
  obtenerOrdenCompleta,
  listarOrdenesCompletas,
  obtenerPagosHoy,
  vehiculoExiste,
  primerEmpleadoActivo,
  crearOrdenBase,
  insertarEtapas,
  insertarConceptoInicial,
  insertarInspeccionDefaults,
  actualizarOrden,
  actualizarEstadoEtapa,
  listarEstadosEtapas,
  actualizarAvanceYEstado,
  reiniciarAprobacionConceptos,
  aprobarConcepto,
  actualizarCotizacionOrden,
  actualizarEstadoPuntoInspeccion,
  obtenerOwnerOrden,
  crearMensaje,
  existePago,
  registrarPagoYCompletarOrden,
  generarFolio,
  generarCodigoAcceso,
};
