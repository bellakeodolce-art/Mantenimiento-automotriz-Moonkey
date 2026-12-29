const test = require('node:test');
const assert = require('node:assert/strict');
const {
  createOrdenesService,
  normalizarEstadoInspeccion,
  calcularCobros,
  calcularProgresoEtapas,
} = require('../src/modules/ordenes/service');

function ordenFixture(overrides = {}) {
  return {
    id: 1,
    folio: 'OS-8841',
    bahia: 'Bahía 1',
    descripcionTrabajo: 'Servicio 4x4',
    estadoGeneral: 'En proceso',
    porcentajeAvance: 50,
    totalEstimado: 2400,
    cotizacionEstado: 'Por aprobar',
    pago: null,
    vehiculo: { id: 10, clienteId: 7, placa: 'XJ-92-4X4' },
    mensajes: [{ id: 1, emisor: 'asesor', texto: 'Hola' }],
    ...overrides,
  };
}

function mockService(repoOverrides = {}) {
  const calls = [];
  const repo = {
    obtenerOrdenCompleta: async () => ordenFixture(),
    listarOrdenesCompletas: async (_pool, filters) => {
      calls.push(['listarOrdenesCompletas', filters]);
      return [ordenFixture()];
    },
    obtenerPagosHoy: async () => ({ cobradoHoy: 6550, recibosHoy: 1 }),
    actualizarEstadoEtapa: async (...args) => calls.push(['actualizarEstadoEtapa', ...args]),
    listarEstadosEtapas: async () => [
      { NumeroPaso: 1, Estado: 'Completado' },
      { NumeroPaso: 2, Estado: 'Completado' },
      { NumeroPaso: 3, Estado: 'Pendiente' },
      { NumeroPaso: 4, Estado: 'Pendiente' },
    ],
    actualizarAvanceYEstado: async (...args) => calls.push(['actualizarAvanceYEstado', ...args]),
    reiniciarAprobacionConceptos: async (...args) => calls.push(['reiniciarAprobacionConceptos', ...args]),
    aprobarConcepto: async (...args) => calls.push(['aprobarConcepto', ...args]),
    actualizarCotizacionOrden: async (...args) => calls.push(['actualizarCotizacionOrden', ...args]),
    obtenerOwnerOrden: async () => ({ Id: 1, ClienteId: 7 }),
    crearMensaje: async (_tx, _id, emisor, texto) => ({ id: 99, emisor, texto }),
    existePago: async () => false,
    registrarPagoYCompletarOrden: async (...args) => calls.push(['registrarPagoYCompletarOrden', ...args]),
    ...repoOverrides,
  };
  const service = createOrdenesService({
    repo,
    runInTransaction: async (pool, fn) => fn(pool),
  });
  return { service, calls };
}

test('normalizarEstadoInspeccion acepta variantes con o sin acento', () => {
  assert.equal(normalizarEstadoInspeccion('Óptimo'), 'Optimo');
  assert.equal(normalizarEstadoInspeccion('precaución'), 'Precaucion');
  assert.equal(normalizarEstadoInspeccion('URGENTE'), 'Urgente');
  assert.equal(normalizarEstadoInspeccion('otro'), null);
});

test('calcularProgresoEtapas calcula porcentaje y transición de estado', () => {
  const etapas4 = [1, 2, 3, 4].map((n) => ({ NumeroPaso: n, Estado: 'Completado' }));
  assert.deepEqual(
    calcularProgresoEtapas(etapas4, { porcentajeAvance: 50, estadoGeneral: 'En proceso', pago: null }),
    { nuevoAvance: 100, nuevoEstado: 'Por cobrar' },
  );
  assert.deepEqual(
    calcularProgresoEtapas(etapas4, { porcentajeAvance: 50, estadoGeneral: 'En proceso', pago: { id: 1 } }),
    { nuevoAvance: 100, nuevoEstado: 'Entregado' },
  );
  const etapas2 = [
    { NumeroPaso: 1, Estado: 'Completado' },
    { NumeroPaso: 2, Estado: 'Completado' },
    { NumeroPaso: 3, Estado: 'Pendiente' },
    { NumeroPaso: 4, Estado: 'Pendiente' },
  ];
  assert.deepEqual(
    calcularProgresoEtapas(etapas2, { porcentajeAvance: 20, estadoGeneral: 'Cotización', pago: null }),
    { nuevoAvance: 50, nuevoEstado: 'En proceso' },
  );
});

test('calcularCobros ordena cuentas y calcula meta diaria', () => {
  const result = calcularCobros(
    [
      ordenFixture({ id: 1, folio: 'OS-1', estadoGeneral: 'Pagado', pago: { monto: 6550 }, totalEstimado: 6550 }),
      ordenFixture({ id: 2, folio: 'OS-2', estadoGeneral: 'Cotización', cotizacionEstado: 'Sin cotización', totalEstimado: 2850 }),
      ordenFixture({ id: 3, folio: 'OS-3', estadoGeneral: 'En proceso', cotizacionEstado: 'Por aprobar', totalEstimado: 2400 }),
    ],
    { cobradoHoy: 6550, recibosHoy: 1 },
  );
  assert.deepEqual(result.cuentas.map((c) => c.estadoCobro), ['Por cobrar', 'Cotización', 'Pagado']);
  assert.equal(result.porCobrar, 2400);
  assert.equal(result.metaDiaria, 10293);
  assert.equal(result.porcentajeMeta, 64);
});

test('listarOrdenes fuerza clienteId de la sesión para clientes', async () => {
  const { service, calls } = mockService();
  await service.listarOrdenes({}, { role: 'cliente', id: 7 }, { clienteId: '999', activas: 'true' });
  assert.deepEqual(calls[0], ['listarOrdenesCompletas', { q: null, clienteId: 7, vehiculoId: null, activas: true }]);
});

test('obtenerOrden bloquea acceso cruzado de otro cliente', async () => {
  const { service } = mockService();
  await assert.rejects(
    () => service.obtenerOrden({}, { role: 'cliente', id: 99 }, 1),
    (err) => err.status === 403,
  );
  const orden = await service.obtenerOrden({}, { role: 'cliente', id: 7 }, 1);
  assert.equal(orden.id, 1);
});

test('actualizarEtapa activa automáticamente la siguiente etapa pendiente', async () => {
  const { service, calls } = mockService();
  await service.actualizarEtapa({}, 1, 2, { estado: 'Completado' });
  assert.deepEqual(calls.find((c) => c[0] === 'actualizarEstadoEtapa' && c[3] === 3), ['actualizarEstadoEtapa', {}, 1, 3, 'Activo']);
  assert.deepEqual(calls.find((c) => c[0] === 'actualizarAvanceYEstado'), ['actualizarAvanceYEstado', {}, 1, 50, 'En proceso']);
});

test('actualizarCotizacion impide que cliente fije estado Sin cotización', async () => {
  const { service } = mockService();
  await assert.rejects(
    () => service.actualizarCotizacion({}, { role: 'cliente', id: 7 }, 1, { estado: 'Sin cotización' }),
    (err) => err.status === 403,
  );
});

test('enviarMensaje fuerza emisor según el rol de sesión', async () => {
  const { service } = mockService();
  const msgCliente = await service.enviarMensaje({}, { role: 'cliente', id: 7 }, 1, { texto: 'Gracias', emisor: 'asesor' });
  assert.equal(msgCliente.emisor, 'cliente');
  const msgAsesor = await service.enviarMensaje({}, { role: 'empleado', id: 1 }, 1, { texto: 'Listo', emisor: 'cliente' });
  assert.equal(msgAsesor.emisor, 'asesor');
});

test('registrarPago rechaza orden con pago existente (409)', async () => {
  const { service } = mockService({ existePago: async () => true });
  await assert.rejects(
    () => service.registrarPago({}, 1, { monto: 2400, metodo: 'Efectivo' }),
    (err) => err.status === 409,
  );
});
