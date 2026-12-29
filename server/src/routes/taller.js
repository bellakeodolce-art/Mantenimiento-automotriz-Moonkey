const express = require('express');
const { sql, getPool, withTransaction } = require('../db');
const {
  asyncHandler,
  bad,
  notFound,
  conflict,
  forbidden,
  text,
  number,
  idParam,
  toNum,
} = require('../utils');
const { requireRole } = require('../security');
const { esEmpleado } = require('../authz');

const router = express.Router();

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

function makeRequest(executor) {
  return executor instanceof sql.Transaction ? new sql.Request(executor) : executor.request();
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
    const inClause = (req) => bindIds(req, chunk);

    const makeReq = () => pool.request();
    const baseReq = makeReq();
    const etapasReq = makeReq();
    const conceptosReq = makeReq();
    const inspeccionReq = makeReq();
    const mensajesReq = makeReq();
    const pagosReq = makeReq();

    const baseList = inClause(baseReq);
    const etapasList = inClause(etapasReq);
    const conceptosList = inClause(conceptosReq);
    const inspeccionList = inClause(inspeccionReq);
    const mensajesList = inClause(mensajesReq);
    const pagosList = inClause(pagosReq);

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

async function obtenerOrdenCompleta(pool, id, requestFactory = null) {
  if (!requestFactory) {
    const [orden] = await cargarOrdenesPorIds(pool, [id]);
    return orden || null;
  }
  const baseResult = await requestFactory().input('id', sql.Int, id).query(`${SELECT_ORDEN} WHERE o.Id = @id`);
  const base = baseResult.recordset[0];
  if (!base) return null;

  const etapasResult = await requestFactory().input('id', sql.Int, id).query(`
    SELECT Id AS id, NumeroPaso AS numeroPaso, Titulo AS titulo, Detalle AS detalle, Estado AS estado,
           CONVERT(char(5), ActualizadoEn, 108) AS hora, CONVERT(char(10), ActualizadoEn, 23) AS fecha
    FROM dbo.EtapasProceso
    WHERE OrdenId = @id
    ORDER BY NumeroPaso ASC
  `);
  const conceptosResult = await requestFactory().input('id', sql.Int, id).query(`
    SELECT Id AS id, Descripcion AS descripcion, Detalle AS detalle, Monto AS monto,
           CAST(Requerido AS BIT) AS requerido, CAST(Aprobado AS BIT) AS aprobado
    FROM dbo.CotizacionConceptos
    WHERE OrdenId = @id
    ORDER BY Id ASC
  `);
  const inspeccionResult = await requestFactory().input('id', sql.Int, id).query(`
    SELECT Id AS id, Grupo AS grupo, Nombre AS nombre, Detalle AS detalle, Estado AS estado
    FROM dbo.InspeccionPuntos
    WHERE OrdenId = @id
    ORDER BY Id ASC
  `);
  const mensajesResult = await requestFactory().input('id', sql.Int, id).query(`
    SELECT Id AS id, Emisor AS emisor, Texto AS texto,
           CONVERT(char(5), CreadoEn, 108) AS hora, CONVERT(char(10), CreadoEn, 23) AS fecha
    FROM dbo.Mensajes
    WHERE OrdenId = @id
    ORDER BY CreadoEn ASC, Id ASC
  `);
  const pagoResult = await requestFactory().input('id', sql.Int, id).query(`
    SELECT TOP 1 Id AS id, Monto AS monto, Metodo AS metodo, Folio AS folio,
           CONVERT(char(10), CreadoEn, 23) AS fecha, CONVERT(char(5), CreadoEn, 108) AS hora
    FROM dbo.Pagos
    WHERE OrdenId = @id
    ORDER BY CreadoEn DESC, Id DESC
  `);

  return {
    ...mapOrden(base),
    etapas: etapasResult.recordset.map(mapEtapa),
    conceptos: conceptosResult.recordset.map(mapConcepto),
    inspeccion: inspeccionResult.recordset,
    mensajes: mensajesResult.recordset,
    pago: mapPago(pagoResult.recordset[0]),
  };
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
  const ids = result.recordset.map((r) => r.id);
  return cargarOrdenesPorIds(pool, ids);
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

function normalizarEstadoInspeccion(value) {
  const s = String(value || '')
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  if (s === 'optimo' || s === 'óptimo') return 'Optimo';
  if (s === 'precaucion' || s === 'precaución') return 'Precaucion';
  if (s === 'urgente') return 'Urgente';
  return null;
}

function horaLocalISO(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

router.get('/panel', requireRole('empleado'), asyncHandler(async (req, res) => {
  const pool = await getPool();
  const ordenes = await listarOrdenesCompletas(pool, { activas: true });
  const pagosHoy = await pool.request().query(`
    SELECT COUNT(*) AS listosHoy FROM dbo.Pagos
    WHERE CAST(CreadoEn AS DATE) = CAST(SYSDATETIME() AS DATE)
  `);
  const porAprobar = ordenes.filter(
    (o) => o.estadoGeneral === 'Cotización' || o.cotizacionEstado === 'Por aprobar',
  ).length;
  res.json({
    fecha: horaLocalISO(),
    stats: {
      enBahia: ordenes.length,
      porAprobar,
      listosHoy: Number(pagosHoy.recordset[0]?.listosHoy) || 0,
    },
    ordenes,
  });
}));

router.get('/cobros', requireRole('empleado'), asyncHandler(async (req, res) => {
  const pool = await getPool();
  const hoy = await pool.request().query(`
    SELECT ISNULL(SUM(Monto), 0) AS cobradoHoy, COUNT(*) AS recibosHoy
    FROM dbo.Pagos
    WHERE CAST(CreadoEn AS DATE) = CAST(SYSDATETIME() AS DATE)
  `);
  const cobradoHoy = toNum(hoy.recordset[0].cobradoHoy) || 0;
  const recibosHoy = Number(hoy.recordset[0].recibosHoy) || 0;

  const ordenes = await listarOrdenesCompletas(pool);
  const cuentas = ordenes.map((o) => {
    const estadoCobro = o.pago
      ? 'Pagado'
      : o.estadoGeneral === 'Cotización' || o.cotizacionEstado === 'Sin cotización'
        ? 'Cotización'
        : 'Por cobrar';
    return {
      id: o.id,
      folio: o.folio,
      bahia: o.bahia,
      descripcionTrabajo: o.descripcionTrabajo,
      totalEstimado: o.totalEstimado,
      estadoCobro,
      pago: o.pago,
      vehiculo: o.vehiculo,
    };
  });
  const ordenEstados = { 'Por cobrar': 0, 'Cotización': 1, Pagado: 2 };
  cuentas.sort((a, b) => (ordenEstados[a.estadoCobro] ?? 3) - (ordenEstados[b.estadoCobro] ?? 3));

  const porCobrar = cuentas
    .filter((c) => c.estadoCobro === 'Por cobrar')
    .reduce((acc, c) => acc + (c.totalEstimado || 0), 0);
  const metaDiaria = Math.max(9500, Math.round((cobradoHoy + porCobrar) * 1.15));
  const porcentajeMeta = metaDiaria > 0 ? Math.min(100, Math.round((cobradoHoy / metaDiaria) * 100)) : 0;

  res.json({
    fecha: horaLocalISO(),
    cobradoHoy,
    metaDiaria,
    porcentajeMeta,
    porCobrar,
    recibosHoy,
    cuentas,
  });
}));

router.get('/ordenes', asyncHandler(async (req, res) => {
  const pool = await getPool();
  const q = req.query.q ? String(req.query.q).trim() : null;
  const clienteIdQuery = req.query.clienteId ? idParam(req.query.clienteId, 'clienteId') : null;
  const clienteId = esEmpleado(req) ? clienteIdQuery : req.session.id;
  const vehiculoId = req.query.vehiculoId ? idParam(req.query.vehiculoId, 'vehiculoId') : null;
  const activas = String(req.query.activas || '').toLowerCase() === 'true' || req.query.estado === 'activas';
  const ordenes = await listarOrdenesCompletas(pool, { q, clienteId, vehiculoId, activas });
  res.json(ordenes);
}));

router.get('/ordenes/:id', asyncHandler(async (req, res) => {
  const id = idParam(req.params.id);
  const pool = await getPool();
  const orden = await obtenerOrdenCompleta(pool, id);
  if (!orden) notFound('Orden de servicio no encontrada');
  if (!esEmpleado(req) && orden.vehiculo.clienteId !== req.session.id) {
    forbidden('No tienes permiso para acceder a esta orden de servicio');
  }
  res.json(orden);
}));

router.post('/ordenes', requireRole('empleado'), asyncHandler(async (req, res) => {
  const body = req.body || {};
  const vehiculoId = number(body.vehiculoId, { required: true, integer: true, min: 1, label: 'vehículo' });
  const empleadoId = req.session.id;
  const bahia = text(body.bahia, { max: 20, label: 'bahía' }) || 'Bahía 1';
  const descripcionTrabajo = text(body.descripcionTrabajo, { required: true, max: 250, label: 'descripción del trabajo' });
  const totalEstimado = number(body.totalEstimado, { min: 0, max: 999999999, label: 'total estimado' }) || 0;
  const diagnostico = text(body.diagnostico, { max: 500, label: 'diagnóstico' });
  const estadoGeneral = text(body.estadoGeneral, { max: 30, label: 'estado' }) || 'En proceso';
  const pool = await getPool();

  const ordenId = await withTransaction(pool, async (tx) => {
    const vehiculo = await makeRequest(tx)
      .input('id', sql.Int, vehiculoId)
      .query('SELECT Id FROM dbo.Vehiculos WHERE Id = @id');
    if (!vehiculo.recordset[0]) notFound('Vehículo no encontrado');

    let asesorId = empleadoId;
    if (!asesorId) {
      const emp = await makeRequest(tx).query('SELECT TOP 1 Id FROM dbo.Empleados WHERE Activo = 1 ORDER BY Id');
      asesorId = emp.recordset[0]?.Id ?? null;
    }

    const folio = text(body.folio, { max: 20, label: 'folio' }) || (await generarFolio(tx));
    const insert = await makeRequest(tx)
      .input('folio', sql.NVarChar(20), folio)
      .input('vehiculoId', sql.Int, vehiculoId)
      .input('empleadoId', sql.Int, asesorId)
      .input('bahia', sql.NVarChar(20), bahia)
      .input('descripcion', sql.NVarChar(250), descripcionTrabajo)
      .input('estado', sql.NVarChar(30), estadoGeneral)
      .input('total', sql.Decimal(12, 2), totalEstimado)
      .input('diagnostico', sql.NVarChar(500), diagnostico)
      .query(`
        INSERT INTO dbo.OrdenesServicio
          (Folio, VehiculoId, EmpleadoId, Bahia, DescripcionTrabajo, EstadoGeneral, PorcentajeAvance, TotalEstimado, CotizacionEstado, Diagnostico, EvidenciaTexto, EntregaEstimada)
        VALUES
          (@folio, @vehiculoId, @empleadoId, @bahia, @descripcion, @estado, 25, @total, N'Por aprobar', @diagnostico, @diagnostico, DATEADD(HOUR, 6, SYSDATETIME()));
        SELECT CAST(SCOPE_IDENTITY() AS INT) AS id;
      `);
    const nuevoId = insert.recordset[0].id;

    await insertarEtapas(tx, nuevoId);
    await makeRequest(tx)
      .input('ordenId', sql.Int, nuevoId)
      .input('descripcion', sql.NVarChar(150), descripcionTrabajo)
      .input('monto', sql.Decimal(12, 2), totalEstimado)
      .query(`
        INSERT INTO dbo.CotizacionConceptos (OrdenId, Descripcion, Detalle, Monto, Requerido, Aprobado)
        VALUES (@ordenId, @descripcion, N'Servicio estimado · Requerido', @monto, 1, 1)
      `);
    await insertarInspeccionDefaults(tx, nuevoId);
    return nuevoId;
  });

  res.status(201).json(await obtenerOrdenCompleta(pool, ordenId));
}));

router.patch('/ordenes/:id', requireRole('empleado'), asyncHandler(async (req, res) => {
  const id = idParam(req.params.id);
  const body = req.body || {};
  const pool = await getPool();
  const actual = await obtenerOrdenCompleta(pool, id);
  if (!actual) notFound('Orden de servicio no encontrada');

  const estadoGeneral = body.estadoGeneral !== undefined ? text(body.estadoGeneral, { max: 30, label: 'estado' }) : actual.estadoGeneral;
  const porcentajeAvance = body.porcentajeAvance !== undefined
    ? number(body.porcentajeAvance, { required: true, integer: true, min: 0, max: 100, label: 'porcentaje de avance' })
    : actual.porcentajeAvance;
  const bahia = body.bahia !== undefined ? text(body.bahia, { max: 20, label: 'bahía' }) || actual.bahia : actual.bahia;
  const descripcionTrabajo = body.descripcionTrabajo !== undefined
    ? text(body.descripcionTrabajo, { required: true, max: 250, label: 'descripción' })
    : actual.descripcionTrabajo;
  const totalEstimado = body.totalEstimado !== undefined
    ? number(body.totalEstimado, { min: 0, max: 999999999, label: 'total estimado' })
    : actual.totalEstimado;
  const cotizacionEstado = body.cotizacionEstado !== undefined
    ? text(body.cotizacionEstado, { max: 20, label: 'estado de cotización' })
    : actual.cotizacionEstado;
  const diagnostico = body.diagnostico !== undefined ? text(body.diagnostico, { max: 500, label: 'diagnóstico' }) : actual.diagnostico;
  const evidenciaTexto = body.evidenciaTexto !== undefined ? text(body.evidenciaTexto, { max: 500, label: 'evidencia' }) : actual.evidenciaTexto;

  await pool
    .request()
    .input('id', sql.Int, id)
    .input('estado', sql.NVarChar(30), estadoGeneral)
    .input('avance', sql.Int, porcentajeAvance)
    .input('bahia', sql.NVarChar(20), bahia)
    .input('descripcion', sql.NVarChar(250), descripcionTrabajo)
    .input('total', sql.Decimal(12, 2), totalEstimado)
    .input('cotizacion', sql.NVarChar(20), cotizacionEstado)
    .input('diagnostico', sql.NVarChar(500), diagnostico)
    .input('evidencia', sql.NVarChar(500), evidenciaTexto)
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

  res.json(await obtenerOrdenCompleta(pool, id));
}));

router.patch('/ordenes/:id/etapas/:numero', requireRole('empleado'), asyncHandler(async (req, res) => {
  const id = idParam(req.params.id);
  const numero = Number(req.params.numero);
  if (!Number.isInteger(numero) || numero < 1 || numero > 4) bad('La etapa debe estar entre 1 y 4');
  const body = req.body || {};
  const estado = text(body.estado, { required: true, max: 20, label: 'estado de la etapa' });
  if (!['Completado', 'Activo', 'Pendiente'].includes(estado)) {
    bad('El estado de la etapa debe ser Completado, Activo o Pendiente');
  }
  const pool = await getPool();
  const actual = await obtenerOrdenCompleta(pool, id);
  if (!actual) notFound('Orden de servicio no encontrada');

  await withTransaction(pool, async (tx) => {
    await makeRequest(tx)
      .input('ordenId', sql.Int, id)
      .input('numero', sql.Int, numero)
      .input('estado', sql.NVarChar(20), estado)
      .query(`
        UPDATE dbo.EtapasProceso
        SET Estado = @estado, ActualizadoEn = SYSDATETIME()
        WHERE OrdenId = @ordenId AND NumeroPaso = @numero
      `);

    const etapasResult = await makeRequest(tx)
      .input('ordenId', sql.Int, id)
      .query('SELECT NumeroPaso, Estado FROM dbo.EtapasProceso WHERE OrdenId = @ordenId ORDER BY NumeroPaso');
    const etapas = etapasResult.recordset;

    if (estado === 'Completado' && numero < 4) {
      const siguiente = etapas.find((e) => Number(e.NumeroPaso) === numero + 1);
      if (siguiente && siguiente.Estado === 'Pendiente') {
        await makeRequest(tx)
          .input('ordenId', sql.Int, id)
          .input('numero', sql.Int, numero + 1)
          .query(`UPDATE dbo.EtapasProceso SET Estado = N'Activo', ActualizadoEn = SYSDATETIME() WHERE OrdenId = @ordenId AND NumeroPaso = @numero`);
      }
    }

    const completadas = etapas.filter((e) => e.Estado === 'Completado').length;
    let nuevoAvance = Math.round((completadas / 4) * 100);
    if (completadas === 0) nuevoAvance = actual.porcentajeAvance;
    let nuevoEstado = actual.estadoGeneral;
    if (completadas === 4) nuevoEstado = actual.pago ? 'Entregado' : 'Por cobrar';
    else if (['Cotización', 'Por aprobar'].includes(nuevoEstado) && completadas >= 2) nuevoEstado = 'En proceso';

    await makeRequest(tx)
      .input('ordenId', sql.Int, id)
      .input('avance', sql.Int, nuevoAvance)
      .input('estado', sql.NVarChar(30), nuevoEstado)
      .query('UPDATE dbo.OrdenesServicio SET PorcentajeAvance = @avance, EstadoGeneral = @estado WHERE Id = @ordenId');
  });

  res.json(await obtenerOrdenCompleta(pool, id));
}));

router.patch('/ordenes/:id/cotizacion', asyncHandler(async (req, res) => {
  const id = idParam(req.params.id);
  const body = req.body || {};
  const estado = text(body.estado, { required: true, max: 20, label: 'estado de cotización' });
  if (!['Sin cotización', 'Por aprobar', 'Aprobada', 'Rechazada'].includes(estado)) {
    bad('Estado de cotización no válido');
  }
  const pool = await getPool();
  const actual = await obtenerOrdenCompleta(pool, id);
  if (!actual) notFound('Orden de servicio no encontrada');
  if (!esEmpleado(req)) {
    if (actual.vehiculo.clienteId !== req.session.id) {
      forbidden('No tienes permiso para acceder a esta orden de servicio');
    }
    if (!['Aprobada', 'Rechazada'].includes(estado)) {
      forbidden('El cliente solo puede aprobar o rechazar la cotización');
    }
  }

  await withTransaction(pool, async (tx) => {
    if (Array.isArray(body.aprobados)) {
      await makeRequest(tx)
        .input('ordenId', sql.Int, id)
        .query('UPDATE dbo.CotizacionConceptos SET Aprobado = CASE WHEN Requerido = 1 THEN 1 ELSE 0 END WHERE OrdenId = @ordenId');
      for (const rawId of body.aprobados) {
        const conceptoId = Number(rawId);
        if (!Number.isInteger(conceptoId)) continue;
        await makeRequest(tx)
          .input('ordenId', sql.Int, id)
          .input('conceptoId', sql.Int, conceptoId)
          .query('UPDATE dbo.CotizacionConceptos SET Aprobado = 1 WHERE OrdenId = @ordenId AND Id = @conceptoId');
      }
    }

    const estadoOrden =
      estado === 'Aprobada' && ['Cotización', 'Por aprobar', 'Sin cotización'].includes(actual.estadoGeneral)
        ? 'En proceso'
        : actual.estadoGeneral;

    await makeRequest(tx)
      .input('id', sql.Int, id)
      .input('cotizacion', sql.NVarChar(20), estado)
      .input('estadoOrden', sql.NVarChar(30), estadoOrden)
      .query(`
        UPDATE dbo.OrdenesServicio
        SET CotizacionEstado = @cotizacion,
            EstadoGeneral = @estadoOrden,
            PorcentajeAvance = CASE WHEN @cotizacion = N'Aprobada' AND PorcentajeAvance < 25 THEN 25 ELSE PorcentajeAvance END
        WHERE Id = @id
      `);
  });

  res.json(await obtenerOrdenCompleta(pool, id));
}));

router.patch('/ordenes/:id/inspeccion', requireRole('empleado'), asyncHandler(async (req, res) => {
  const id = idParam(req.params.id);
  const body = req.body || {};
  if (!Array.isArray(body.puntos)) bad('Debes enviar el arreglo "puntos"');
  const pool = await getPool();
  const actual = await obtenerOrdenCompleta(pool, id);
  if (!actual) notFound('Orden de servicio no encontrada');

  for (const punto of body.puntos) {
    const puntoId = Number(punto.id);
    const estado = normalizarEstadoInspeccion(punto.estado);
    if (!Number.isInteger(puntoId) || !estado) continue;
    await pool
      .request()
      .input('ordenId', sql.Int, id)
      .input('puntoId', sql.Int, puntoId)
      .input('estado', sql.NVarChar(20), estado)
      .query('UPDATE dbo.InspeccionPuntos SET Estado = @estado WHERE OrdenId = @ordenId AND Id = @puntoId');
  }

  res.json(await obtenerOrdenCompleta(pool, id));
}));

router.get('/ordenes/:id/mensajes', asyncHandler(async (req, res) => {
  const id = idParam(req.params.id);
  const pool = await getPool();
  const orden = await obtenerOrdenCompleta(pool, id);
  if (!orden) notFound('Orden de servicio no encontrada');
  if (!esEmpleado(req) && orden.vehiculo.clienteId !== req.session.id) {
    forbidden('No tienes permiso para acceder a esta orden de servicio');
  }
  res.json(orden.mensajes);
}));

router.post('/ordenes/:id/mensajes', asyncHandler(async (req, res) => {
  const id = idParam(req.params.id);
  const body = req.body || {};
  const texto = text(body.texto, { required: true, max: 500, label: 'mensaje' });
  const emisor = esEmpleado(req) ? 'asesor' : 'cliente';
  const pool = await getPool();
  const existe = await pool
    .request()
    .input('id', sql.Int, id)
    .query(`
      SELECT o.Id, v.ClienteId
      FROM dbo.OrdenesServicio o
      INNER JOIN dbo.Vehiculos v ON v.Id = o.VehiculoId
      WHERE o.Id = @id
    `);
  const orden = existe.recordset[0];
  if (!orden) notFound('Orden de servicio no encontrada');
  if (!esEmpleado(req) && orden.ClienteId !== req.session.id) {
    forbidden('No tienes permiso para acceder a esta orden de servicio');
  }

  const insert = await pool
    .request()
    .input('ordenId', sql.Int, id)
    .input('emisor', sql.NVarChar(15), emisor)
    .input('texto', sql.NVarChar(500), texto)
    .query(`
      INSERT INTO dbo.Mensajes (OrdenId, Emisor, Texto)
      VALUES (@ordenId, @emisor, @texto);
      SELECT CAST(SCOPE_IDENTITY() AS INT) AS id;
    `);
  const mensaje = await pool
    .request()
    .input('id', sql.Int, insert.recordset[0].id)
    .query(`
      SELECT Id AS id, Emisor AS emisor, Texto AS texto,
             CONVERT(char(5), CreadoEn, 108) AS hora, CONVERT(char(10), CreadoEn, 23) AS fecha
      FROM dbo.Mensajes WHERE Id = @id
    `);
  res.status(201).json(mensaje.recordset[0]);
}));

router.post('/ordenes/:id/pago', requireRole('empleado'), asyncHandler(async (req, res) => {
  const id = idParam(req.params.id);
  const body = req.body || {};
  const pool = await getPool();
  const orden = await obtenerOrdenCompleta(pool, id);
  if (!orden) notFound('Orden de servicio no encontrada');
  if (orden.pago) conflict('La orden de servicio ya tiene un pago registrado');

  const monto = number(body.monto, { min: 0.01, max: 999999999, label: 'monto' }) ?? orden.totalEstimado;
  const metodo = text(body.metodo, { max: 40, label: 'método de pago' }) || 'Efectivo';
  const folio = `F-${Math.floor(1000 + Math.random() * 9000)}`;

  await withTransaction(pool, async (tx) => {
    const pagoExistente = await makeRequest(tx)
      .input('ordenId', sql.Int, id)
      .query('SELECT TOP 1 1 AS x FROM dbo.Pagos WHERE OrdenId = @ordenId');
    if (pagoExistente.recordset[0]) conflict('La orden de servicio ya tiene un pago registrado');

    await makeRequest(tx)
      .input('ordenId', sql.Int, id)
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

    await makeRequest(tx)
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
  });

  res.json(await obtenerOrdenCompleta(pool, id));
}));

module.exports = router;
module.exports.obtenerOrdenCompleta = obtenerOrdenCompleta;
module.exports.insertarEtapas = insertarEtapas;
module.exports.insertarInspeccionDefaults = insertarInspeccionDefaults;
module.exports.generarFolio = generarFolio;
module.exports.generarCodigoAcceso = generarCodigoAcceso;
