import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatDate,
  todayISO,
  formatoEntregaEstimada,
  formatNumber,
  formatKm,
  formatMoney,
  modalidadRecordatorio,
  estadoRecordatorioVisual,
  estadoAceiteVisual,
  tonoOrden,
  vehiculoCorto,
  nombreCorto,
  categoriaGasto,
  totalizar,
  claveCategoria,
} from '../src/utils.js';

test('formatDate y todayISO', () => {
  assert.equal(formatDate('2026-12-28'), '28 dic 2026');
  assert.equal(formatDate('2026-01-05', { withYear: false }), '05 ene');
  assert.equal(formatDate(null), '—');
  assert.match(todayISO(), /^\d{4}-\d{2}-\d{2}$/);
});

test('formatoEntregaEstimada distingue hoy, mañana y otra fecha', () => {
  const hoy = '2026-12-29';
  assert.equal(formatoEntregaEstimada({ entregaEstimada: '17:30', entregaEstimadaFecha: '2026-12-29' }, hoy), 'Hoy · 17:30 h');
  assert.equal(formatoEntregaEstimada({ entregaEstimada: '09:00', entregaEstimadaFecha: '2026-12-30' }, hoy), 'Mañana · 09:00 h');
  assert.equal(formatoEntregaEstimada({ entregaEstimada: '09:00', entregaEstimadaFecha: '2027-01-05' }, hoy), '05 ene 2027 · 09:00 h');
  assert.equal(formatoEntregaEstimada({ entregaEstimada: '17:30' }, hoy), '17:30 h');
  assert.equal(formatoEntregaEstimada({ entregaEstimada: '17:30:00' }, hoy), '17:30 h');
  assert.equal(formatoEntregaEstimada({ entregaEstimada: '17:30', entregaEstimadaFecha: 'fecha-mala' }, hoy), '17:30 h');
  assert.equal(formatoEntregaEstimada({}, hoy), 'Por confirmar');
  assert.equal(formatoEntregaEstimada(null, hoy), 'Por confirmar');
});

test('formatos numéricos y de moneda', () => {
  assert.equal(formatNumber(148200), '148,200');
  assert.equal(formatKm(148200), '148,200 km');
  assert.equal(formatKm(null), '—');
  assert.equal(formatMoney(2400), '$2,400 MXN');
  assert.equal(formatMoney(null), '$0 MXN');
});

test('nombres cortos de vehículo evitan año duplicado', () => {
  const v = { modelo: 'Cherokee XJ 4x4 1992', anio: 1992 };
  assert.equal(vehiculoCorto(v), 'Cherokee XJ 4x4 1992');
  assert.equal(nombreCorto(v), 'Cherokee XJ 4x4');
  assert.equal(vehiculoCorto(null), '');
  assert.equal(nombreCorto(null), '');
});

test('tonoOrden asigna tonos por estado', () => {
  assert.equal(tonoOrden('Pagado'), 'neutral');
  assert.equal(tonoOrden('Cotización'), 'warning');
  assert.equal(tonoOrden('Por cobrar'), 'error');
  assert.equal(tonoOrden('En proceso'), 'success');
  assert.equal(tonoOrden('Recibido'), 'primary');
});

test('recordatorios: modalidad y estado visual', () => {
  const rec = { kilometrajeProgramado: 154200, fechaProgramada: '2027-06-28', descripcion: 'Servicio', estado: 'proximo', completado: false };
  assert.equal(modalidadRecordatorio(rec), '154,200 km · 28 jun 2027');
  assert.deepEqual(estadoRecordatorioVisual(rec), { label: 'Próximo', tone: 'warning' });
  assert.deepEqual(estadoRecordatorioVisual({ estado: 'vencido', completado: false }), { label: 'Vencido', tone: 'error' });
  assert.deepEqual(estadoRecordatorioVisual({ estado: 'pendiente', completado: false }), { label: 'Al día', tone: 'success' });
  assert.deepEqual(estadoRecordatorioVisual({ completado: true }), { label: 'Completado', tone: 'neutral' });
  assert.equal(modalidadRecordatorio({ descripcion: 'Solo texto' }), 'Solo texto');
});

test('estadoAceiteVisual calcula avance y estados', () => {
  const alDia = estadoAceiteVisual({ kilometraje: 142000, proximoKilometraje: 154200 }, 148200);
  assert.equal(alDia.estado, 'al-dia');
  assert.equal(alDia.restante, 6000);
  assert.equal(alDia.porcentaje, 49);
  assert.equal(alDia.texto, 'Restan 6,000 km');

  const proximo = estadoAceiteVisual({ kilometraje: 142000, proximoKilometraje: 154200 }, 153900);
  assert.equal(proximo.estado, 'proximo');

  const vencido = estadoAceiteVisual({ kilometraje: 142000, proximoKilometraje: 154200 }, 154500);
  assert.equal(vencido.estado, 'vencido');
  assert.equal(vencido.porcentaje, 0);

  assert.equal(estadoAceiteVisual(null, 0).estado, 'sin-datos');
  assert.equal(estadoAceiteVisual({ kilometraje: 1000, proximoKilometraje: null }, 2000).estado, 'sin-datos');
});

test('categorías y totalización de gastos', () => {
  assert.equal(categoriaGasto({ categoria: 'Aceite', descripcion: 'Cambio' }), 'Aceite');
  assert.equal(categoriaGasto({ categoria: 'Reparación', descripcion: 'Lift 4x4' }), '4x4');
  assert.equal(categoriaGasto({ categoria: 'Reparación', descripcion: 'Frenos' }), 'Taller');
  assert.equal(categoriaGasto({ categoria: 'Otros', descripcion: 'Varios' }), 'Otros');
  assert.equal(claveCategoria('reparación'), 'Taller');
  assert.equal(claveCategoria('4x4'), '4x4');
  assert.equal(claveCategoria('Aceite'), 'Aceite');
  assert.equal(claveCategoria(''), 'Otro');
  assert.equal(totalizar([{ monto: 100 }, { total: 50 }, { costo: 25 }, {}]), 175);
  assert.equal(totalizar(null), 0);
});
