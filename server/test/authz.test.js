const test = require('node:test');
const assert = require('node:assert/strict');
const { esEmpleado, validarAccesoVehiculo, validarAccesoOrden } = require('../src/authz');

function mockPool(recordset) {
  return {
    request() {
      return {
        input() {
          return this;
        },
        query() {
          return Promise.resolve({ recordset });
        },
      };
    },
  };
}

test('esEmpleado detecta el rol de la sesión', () => {
  assert.equal(esEmpleado({ session: { role: 'empleado' } }), true);
  assert.equal(esEmpleado({ session: { role: 'cliente' } }), false);
  assert.equal(esEmpleado({}), false);
});

test('validarAccesoVehiculo permite dueño y empleado, bloquea ajenos', async () => {
  const pool = mockPool([{ Id: 5, ClienteId: 1 }]);
  const vehiculo = await validarAccesoVehiculo(pool, 5, { session: { role: 'cliente', id: 1 } });
  assert.equal(vehiculo.ClienteId, 1);

  const empleado = await validarAccesoVehiculo(pool, 5, { session: { role: 'empleado', id: 9 } });
  assert.equal(empleado.Id, 5);

  await assert.rejects(
    () => validarAccesoVehiculo(pool, 5, { session: { role: 'cliente', id: 2 } }),
    (err) => err.status === 403
  );
});

test('validarAccesoVehiculo responde 404 si el vehículo no existe', async () => {
  await assert.rejects(
    () => validarAccesoVehiculo(mockPool([]), 999, { session: { role: 'cliente', id: 1 } }),
    (err) => err.status === 404
  );
});

test('validarAccesoOrden permite dueño y empleado, bloquea ajenos', async () => {
  const pool = mockPool([{ Id: 3, ClienteId: 1 }]);
  const orden = await validarAccesoOrden(pool, 3, { session: { role: 'cliente', id: 1 } });
  assert.equal(orden.Id, 3);

  const empleado = await validarAccesoOrden(pool, 3, { session: { role: 'empleado', id: 9 } });
  assert.equal(empleado.Id, 3);

  await assert.rejects(
    () => validarAccesoOrden(pool, 3, { session: { role: 'cliente', id: 2 } }),
    (err) => err.status === 403
  );
});

test('validarAccesoOrden responde 404 si la orden no existe', async () => {
  await assert.rejects(
    () => validarAccesoOrden(mockPool([]), 999, { session: { role: 'empleado', id: 9 } }),
    (err) => err.status === 404
  );
});
