const test = require('node:test');
const assert = require('node:assert/strict');
const { HttpError, text, number, dateOnly, idParam, bool } = require('../src/utils');

test('text valida obligatoriedad, tipo y longitud', () => {
  assert.equal(text('  hola  '), 'hola');
  assert.equal(text(123), '123');
  assert.equal(text(''), null);
  assert.throws(() => text(undefined, { required: true, label: 'nombre' }), (err) => err instanceof HttpError && err.status === 400 && /nombre/.test(err.message));
  assert.throws(() => text('abcdef', { max: 3, label: 'campo' }), (err) => err.status === 400);
  assert.throws(() => text({}), (err) => err.status === 400);
});

test('number valida rango, enteros y obligatoriedad', () => {
  assert.equal(number('12.5'), 12.5);
  assert.equal(number(null), null);
  assert.throws(() => number('abc'), (err) => err.status === 400);
  assert.throws(() => number(1.5, { integer: true }), (err) => err.status === 400);
  assert.throws(() => number(-1, { min: 0 }), (err) => err.status === 400);
  assert.throws(() => number(11, { max: 10 }), (err) => err.status === 400);
  assert.throws(() => number(undefined, { required: true }), (err) => err.status === 400);
});

test('dateOnly acepta fechas ISO reales y rechaza inválidas', () => {
  assert.equal(dateOnly('2026-12-28'), '2026-12-28');
  assert.equal(dateOnly('2026-12-28T15:30:00Z'), '2026-12-28');
  assert.equal(dateOnly(''), null);
  assert.throws(() => dateOnly('28-12-2026'), (err) => err.status === 400);
  assert.throws(() => dateOnly('2026-02-30'), (err) => err.status === 400);
  assert.throws(() => dateOnly(null, { required: true }), (err) => err.status === 400);
});

test('idParam exige entero positivo', () => {
  assert.equal(idParam('42'), 42);
  assert.throws(() => idParam('0'), (err) => err.status === 400);
  assert.throws(() => idParam('1.5'), (err) => err.status === 400);
  assert.throws(() => idParam('abc', 'orden'), (err) => /orden/.test(err.message));
});

test('bool normaliza booleanos, números y cadenas', () => {
  assert.equal(bool(true), true);
  assert.equal(bool(false), false);
  assert.equal(bool(1), true);
  assert.equal(bool('0'), false);
  assert.equal(bool('true'), true);
  assert.equal(bool('false'), false);
  assert.equal(bool(''), null);
  assert.equal(bool('otro'), null);
});
