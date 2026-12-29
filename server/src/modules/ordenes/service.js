const { withTransaction } = require('../../db');
const { bad, notFound, conflict, forbidden, text, number, idParam } = require('../../utils');
const defaultRepo = require('./repository');

const ESTADOS_ETAPA = new Set(['Completado', 'Activo', 'Pendiente']);
const ESTADOS_COTIZACION = new Set(['Sin cotización', 'Por aprobar', 'Aprobada', 'Rechazada']);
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
      const vehiculoId = number(body.vehiculoId, { required: true, integer: true, min: 1, label: 'vehículo' });
      const bahia = text(body.bahia, { max: 20, label: 'bahía' }) || 'Bahía 1';
      const descripcionTrabajo = text(body.descripcionTrabajo, { required: true, max: 250, label: 'descripción del trabajo' });
      const totalEstimado = number(body.totalEstimado, { min: 0, max: 999999999, label: 'total estimado' }) || 0;
      const diagnostico = text(body.diagnostico, { max: 500, label: 'diagnóstico' });
      const estadoGeneral = text(body.estadoGeneral, { max: 30, label: 'estado' }) || 'En proceso';
      const folioSolicitado = text(body.folio, { max: 20, label: 'folio' });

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

      const data = {
        estadoGeneral: body.estadoGeneral !== undefined ? text(body.estadoGeneral, { max: 30, label: 'estado' }) : actual.estadoGeneral,
        porcentajeAvance: body.porcentajeAvance !== undefined
          ? number(body.porcentajeAvance, { required: true, integer: true, min: 0, max: 100, label: 'porcentaje de avance' })
          : actual.porcentajeAvance,
        bahia: body.bahia !== undefined ? text(body.bahia, { max: 20, label: 'bahía' }) || actual.bahia : actual.bahia,
        descripcionTrabajo: body.descripcionTrabajo !== undefined
          ? text(body.descripcionTrabajo, { required: true, max: 250, label: 'descripción' })
          : actual.descripcionTrabajo,
        totalEstimado: body.totalEstimado !== undefined
          ? number(body.totalEstimado, { min: 0, max: 999999999, label: 'total estimado' })
          : actual.totalEstimado,
        cotizacionEstado: body.cotizacionEstado !== undefined
          ? text(body.cotizacionEstado, { max: 20, label: 'estado de cotización' })
          : actual.cotizacionEstado,
        diagnostico: body.diagnostico !== undefined ? text(body.diagnostico, { max: 500, label: 'diagnóstico' }) : actual.diagnostico,
        evidenciaTexto: body.evidenciaTexto !== undefined ? text(body.evidenciaTexto, { max: 500, label: 'evidencia' }) : actual.evidenciaTexto,
      };

      await repo.actualizarOrden(pool, id, data);
      return repo.obtenerOrdenCompleta(pool, id);
    },

    async actualizarEtapa(pool, id, numeroRaw, body = {}) {
      const numero = Number(numeroRaw);
      if (!Number.isInteger(numero) || numero < 1 || numero > 4) bad('La etapa debe estar entre 1 y 4');
      const estado = text(body.estado, { required: true, max: 20, label: 'estado de la etapa' });
      if (!ESTADOS_ETAPA.has(estado)) bad('El estado de la etapa debe ser Completado, Activo o Pendiente');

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
      const estado = text(body.estado, { required: true, max: 20, label: 'estado de cotización' });
      if (!ESTADOS_COTIZACION.has(estado)) bad('Estado de cotización no válido');

      const actual = await repo.obtenerOrdenCompleta(pool, id);
      asegurarAccesoOrden(actual, session);
      if (!esEmpleadoSession(session) && !['Aprobada', 'Rechazada'].includes(estado)) {
        forbidden('El cliente solo puede aprobar o rechazar la cotización');
      }

      await runInTransaction(pool, async (tx) => {
        if (Array.isArray(body.aprobados)) {
          await repo.reiniciarAprobacionConceptos(tx, id);
          for (const rawId of body.aprobados) {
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
      if (!Array.isArray(body.puntos)) bad('Debes enviar el arreglo "puntos"');
      const actual = await repo.obtenerOrdenCompleta(pool, id);
      if (!actual) notFound('Orden de servicio no encontrada');

      for (const punto of body.puntos) {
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
      const texto = text(body.texto, { required: true, max: 500, label: 'mensaje' });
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

      const monto = number(body.monto, { min: 0.01, max: 999999999, label: 'monto' }) ?? orden.totalEstimado;
      const metodo = text(body.metodo, { max: 40, label: 'método de pago' }) || 'Efectivo';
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
