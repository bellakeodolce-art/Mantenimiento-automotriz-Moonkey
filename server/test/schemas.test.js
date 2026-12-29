const test = require('node:test');
const assert = require('node:assert/strict');
const { parseOrThrow } = require('../src/shared/validate');
const {
  crearOrdenSchema,
  actualizarEtapaSchema,
  actualizarCotizacionSchema,
  registrarPagoSchema,
} = require('../src/modules/ordenes/schema');
const { loginSchema, activarSchema } = require('../src/modules/auth/schema');

test('crearOrdenSchema aplica valores por defecto y coerce números', () => {
  const data = parseOrThrow(crearOrdenSchema, {
    vehiculoId: '3',
    descripcionTrabajo: '  Ajuste de frenos  ',
    totalEstimado: '1500.5',
  });
  assert.equal(data.vehiculoId, 3);
  assert.equal(data.descripcionTrabajo, 'Ajuste de frenos');
  assert.equal(data.totalEstimado, 1500.5);
  assert.equal(data.bahia, 'Bahía 1');
  assert.equal(data.estadoGeneral, 'En proceso');
});

test('crearOrdenSchema rechaza datos inválidos con HttpError 400', () => {
  assert.throws(
    () => parseOrThrow(crearOrdenSchema, { vehiculoId: '0', descripcionTrabajo: '' }),
    (err) => err.status === 400,
  );
});

test('actualizarEtapaSchema y actualizarCotizacionSchema restringen valores permitidos', () => {
  assert.equal(parseOrThrow(actualizarEtapaSchema, { estado: 'Completado' }).estado, 'Completado');
  assert.throws(() => parseOrThrow(actualizarEtapaSchema, { estado: 'Desconocido' }), (err) => err.status === 400);
  assert.equal(parseOrThrow(actualizarCotizacionSchema, { estado: 'Aprobada' }).estado, 'Aprobada');
  assert.throws(() => parseOrThrow(actualizarCotizacionSchema, { estado: 'Invalida' }), (err) => err.status === 400);
});

test('registrarPagoSchema usa Efectivo por defecto y rechaza monto <= 0', () => {
  assert.deepEqual(parseOrThrow(registrarPagoSchema, { monto: '2400' }), { monto: 2400, metodo: 'Efectivo' });
  assert.throws(() => parseOrThrow(registrarPagoSchema, { monto: 0 }), (err) => err.status === 400);
});

test('loginSchema y activarSchema normalizan role y validan longitud mínima', () => {
  const login = parseOrThrow(loginSchema, { role: 'otro', identificador: ' user ', password: ' secret ' });
  assert.equal(login.role, 'cliente');
  assert.equal(login.identificador, 'user');
  assert.throws(
    () => parseOrThrow(activarSchema, { codigo: 'JEEP-8492', telefono: '5512345678', password: '123' }),
    (err) => err.status === 400 && /6 caracteres/.test(err.message),
  );
});
