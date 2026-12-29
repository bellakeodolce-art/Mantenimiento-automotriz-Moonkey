const { withTransaction } = require('../../db');
const { bad, notFound, conflict, forbidden, idParam } = require('../../utils');
const { parseOrThrow } = require('../../shared/validate');
const {
  crearOrdenSchema,
  actualizarOrdenSchema,
  actualizarEtapaSchema,
  actualizarCotizacionSchema,
  actualizarInspeccionSchema,
  enviarMensajeSchema,
  registrarPagoSchema,
} = require('./schema');
const defaultRepo = require('./repository');

const ORDEN_ESTADOS_COBRO = { 'Por cobrar': 0, 'Cotización': 1, Pagado: 2 };

function esEmpleadoSession(session) {
  return session?.role === 'empleado';
}

function normalizarEstadoInspeccion(value) {
  const s = String(value || '')
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  if (s === 'optimo') return 'Optimo';
  if (s === 'precaucion') return 'Precaucion';
  if (s === 'urgente') return 'Urgente';
  return null;
}

function fechaLocalISO(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function calcularCobros(ordenes, { cobradoHoy, recibosHoy }) {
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
  cuentas.sort((a, b) => (ORDEN_ESTADOS_COBRO[a.estadoCobro] ?? 3) - (ORDEN_ESTADOS_COBRO[b.estadoCobro] ?? 3));

  const porCobrar = cuentas
    .filter((c) => c.estadoCobro === 'Por cobrar')
    .reduce((acc, c) => acc + (c.totalEstimado || 0), 0);
  const metaDiaria = Math.max(9500, Math.round((cobradoHoy + porCobrar) * 1.15));
  const porcentajeMeta = metaDiaria > 0 ? Math.min(100, Math.round((cobradoHoy / metaDiaria) * 100)) : 0;

  return { cobradoHoy, metaDiaria, porcentajeMeta, porCobrar, recibosHoy, cuentas };
}

function calcularProgresoEtapas(etapas, actual) {
  const completadas = etapas.filter((e) => e.Estado === 'Completado').length;
  const nuevoAvance = completadas === 0 ? actual.porcentajeAvance : Math.round((completadas / 4) * 100);
  let nuevoEstado = actual.estadoGeneral;
  if (completadas === 4) nuevoEstado = actual.pago ? 'Entregado' : 'Por cobrar';
  else if (['Cotización', 'Por aprobar'].includes(nuevoEstado) && completadas >= 2) nuevoEstado = 'En proceso';
  return { nuevoAvance, nuevoEstado };
}

function asegurarAccesoOrden(orden, session) {
  if (!orden) notFound('Orden de servicio no encontrada');
  if (!esEmpleadoSession(session) && orden.vehiculo.clienteId !== session.id) {
    forbidden('No tienes permiso para acceder a esta orden de servicio');
  }
}

function createOrdenesService({ repo = defaultRepo, runInTransaction = withTransaction } = {}) {
  return {
    async obtenerPanel(pool) {
      const [ordenes, pagosHoy] = await Promise.all([
        repo.listarOrdenesCompletas(pool, { activas: true }),
        repo.obtenerPagosHoy(pool),
      ]);
      const porAprobar = ordenes.filter(
        (o) => o.estadoGeneral === 'Cotización' || o.cotizacionEstado === 'Por aprobar',
      ).length;
      return {
        fecha: fechaLocalISO(),
        stats: {
          enBahia: ordenes.length,
          porAprobar,
          listosHoy: pagosHoy.recibosHoy,
        },
        ordenes,
      };
    },

    async obtenerCobros(pool) {
      const [pagosHoy, ordenes] = await Promise.all([
        repo.obtenerPagosHoy(pool),
        repo.listarOrdenesCompletas(pool),
      ]);
      return {
        fecha: fechaLocalISO(),
        ...calcularCobros(ordenes, pagosHoy),
      };
    },

    async listarOrdenes(pool, session, query = {}) {
      const q = query.q ? String(query.q).trim() : null;
      const clienteIdQuery = query.clienteId ? idParam(query.clienteId, 'clienteId') : null;
      const clienteId = esEmpleadoSession(session) ? clienteIdQuery : session.id;
      const vehiculoId = query.vehiculoId ? idParam(query.vehiculoId, 'vehiculoId') : null;
      const activas = String(query.activas || '').toLowerCase() === 'true' || query.estado === 'activas';
      return repo.listarOrdenesCompletas(pool, { q, clienteId, vehiculoId, activas });
    },

    async obtenerOrden(pool, session, id) {
      const orden = await repo.obtenerOrdenCompleta(pool, id);
      asegurarAccesoOrden(orden, session);
      return orden;
    },

    async crearOrden(pool, session, body = {}) {
      const input = parseOrThrow(crearOrdenSchema, body);
      const { vehiculoId, bahia, descripcionTrabajo, totalEstimado, diagnostico, estadoGeneral, folio: folioSolicitado } = input;

      const ordenId = await runInTransaction(pool, async (tx) => {
        if (!(await repo.vehiculoExiste(tx, vehiculoId))) notFound('Vehículo no encontrado');
        const asesorId = session?.id || (await repo.primerEmpleadoActivo(tx));
        const folio = folioSolicitado || (await repo.generarFolio(tx));
        const nuevoId = await repo.crearOrdenBase(tx, {
          folio,
          vehiculoId,
          empleadoId: asesorId,
          bahia,
          descripcionTrabajo,
          estadoGeneral,
          totalEstimado,
          diagnostico,
        });
        await repo.insertarEtapas(tx, nuevoId);
        await repo.insertarConceptoInicial(tx, nuevoId, descripcionTrabajo, totalEstimado);
        await repo.insertarInspeccionDefaults(tx, nuevoId);
        return nuevoId;
      });

      return repo.obtenerOrdenCompleta(pool, ordenId);
    },

    async actualizarOrden(pool, id, body = {}) {
      const actual = await repo.obtenerOrdenCompleta(pool, id);
      if (!actual) notFound('Orden de servicio no encontrada');
      const input = parseOrThrow(actualizarOrdenSchema, body);

      const data = {
        estadoGeneral: input.estadoGeneral !== undefined ? input.estadoGeneral : actual.estadoGeneral,
        porcentajeAvance: input.porcentajeAvance !== undefined ? input.porcentajeAvance : actual.porcentajeAvance,
        bahia: input.bahia !== undefined ? input.bahia || actual.bahia : actual.bahia,
        descripcionTrabajo: input.descripcionTrabajo !== undefined ? input.descripcionTrabajo : actual.descripcionTrabajo,
        totalEstimado: input.totalEstimado !== undefined ? input.totalEstimado : actual.totalEstimado,
        cotizacionEstado: input.cotizacionEstado !== undefined ? input.cotizacionEstado : actual.cotizacionEstado,
        diagnostico: input.diagnostico !== undefined ? input.diagnostico : actual.diagnostico,
        evidenciaTexto: input.evidenciaTexto !== undefined ? input.evidenciaTexto : actual.evidenciaTexto,
      };

      await repo.actualizarOrden(pool, id, data);
      return repo.obtenerOrdenCompleta(pool, id);
    },

    async actualizarEtapa(pool, id, numeroRaw, body = {}) {
      const numero = Number(numeroRaw);
      if (!Number.isInteger(numero) || numero < 1 || numero > 4) bad('La etapa debe estar entre 1 y 4');
      const { estado } = parseOrThrow(actualizarEtapaSchema, body);

      const actual = await repo.obtenerOrdenCompleta(pool, id);
      if (!actual) notFound('Orden de servicio no encontrada');

      await runInTransaction(pool, async (tx) => {
        await repo.actualizarEstadoEtapa(tx, id, numero, estado);
        const etapas = await repo.listarEstadosEtapas(tx, id);
        if (estado === 'Completado' && numero < 4) {
          const siguiente = etapas.find((e) => Number(e.NumeroPaso) === numero + 1);
          if (siguiente && siguiente.Estado === 'Pendiente') {
            await repo.actualizarEstadoEtapa(tx, id, numero + 1, 'Activo');
          }
        }
        const { nuevoAvance, nuevoEstado } = calcularProgresoEtapas(etapas, actual);
        await repo.actualizarAvanceYEstado(tx, id, nuevoAvance, nuevoEstado);
      });

      return repo.obtenerOrdenCompleta(pool, id);
    },

    async actualizarCotizacion(pool, session, id, body = {}) {
      const { estado, aprobados } = parseOrThrow(actualizarCotizacionSchema, body);

      const actual = await repo.obtenerOrdenCompleta(pool, id);
      asegurarAccesoOrden(actual, session);
      if (!esEmpleadoSession(session) && !['Aprobada', 'Rechazada'].includes(estado)) {
        forbidden('El cliente solo puede aprobar o rechazar la cotización');
      }

      await runInTransaction(pool, async (tx) => {
        if (Array.isArray(aprobados)) {
          await repo.reiniciarAprobacionConceptos(tx, id);
          for (const rawId of aprobados) {
            const conceptoId = Number(rawId);
            if (!Number.isInteger(conceptoId)) continue;
            await repo.aprobarConcepto(tx, id, conceptoId);
          }
        }
        const estadoOrden =
          estado === 'Aprobada' && ['Cotización', 'Por aprobar', 'Sin cotización'].includes(actual.estadoGeneral)
            ? 'En proceso'
            : actual.estadoGeneral;
        await repo.actualizarCotizacionOrden(tx, id, estado, estadoOrden);
      });

      return repo.obtenerOrdenCompleta(pool, id);
    },

    async actualizarInspeccion(pool, id, body = {}) {
      const { puntos } = parseOrThrow(actualizarInspeccionSchema, body);
      const actual = await repo.obtenerOrdenCompleta(pool, id);
      if (!actual) notFound('Orden de servicio no encontrada');

      for (const punto of puntos) {
        const puntoId = Number(punto.id);
        const estado = normalizarEstadoInspeccion(punto.estado);
        if (!Number.isInteger(puntoId) || !estado) continue;
        await repo.actualizarEstadoPuntoInspeccion(pool, id, puntoId, estado);
      }

      return repo.obtenerOrdenCompleta(pool, id);
    },

    async listarMensajes(pool, session, id) {
      const orden = await repo.obtenerOrdenCompleta(pool, id);
      asegurarAccesoOrden(orden, session);
      return orden.mensajes;
    },

    async enviarMensaje(pool, session, id, body = {}) {
      const { texto } = parseOrThrow(enviarMensajeSchema, body);
      const emisor = esEmpleadoSession(session) ? 'asesor' : 'cliente';
      const owner = await repo.obtenerOwnerOrden(pool, id);
      if (!owner) notFound('Orden de servicio no encontrada');
      if (!esEmpleadoSession(session) && owner.ClienteId !== session.id) {
        forbidden('No tienes permiso para acceder a esta orden de servicio');
      }
      return repo.crearMensaje(pool, id, emisor, texto);
    },

    async registrarPago(pool, id, body = {}) {
      const orden = await repo.obtenerOrdenCompleta(pool, id);
      if (!orden) notFound('Orden de servicio no encontrada');
      if (orden.pago) conflict('La orden de servicio ya tiene un pago registrado');

      const input = parseOrThrow(registrarPagoSchema, body);
      const monto = input.monto ?? orden.totalEstimado;
      const metodo = input.metodo;
      const folio = `F-${Math.floor(1000 + Math.random() * 9000)}`;

      await runInTransaction(pool, async (tx) => {
        if (await repo.existePago(tx, id)) conflict('La orden de servicio ya tiene un pago registrado');
        await repo.registrarPagoYCompletarOrden(tx, orden, monto, metodo, folio);
      });

      return repo.obtenerOrdenCompleta(pool, id);
    },
  };
}

const ordenesService = createOrdenesService();

module.exports = {
  ...ordenesService,
  createOrdenesService,
  normalizarEstadoInspeccion,
  calcularCobros,
  calcularProgresoEtapas,
};
