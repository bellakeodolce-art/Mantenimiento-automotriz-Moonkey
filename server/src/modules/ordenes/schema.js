const {
  z,
  requiredText,
  optionalText,
  requiredNumber,
  optionalNumber,
} = require('../../shared/validate');

const crearOrdenSchema = z.object({
  vehiculoId: requiredNumber({ integer: true, min: 1, label: 'vehículo' }),
  bahia: optionalText(20, 'bahía').transform((v) => v || 'Bahía 1'),
  descripcionTrabajo: requiredText(250, 'descripción del trabajo'),
  totalEstimado: optionalNumber({ min: 0, max: 999999999, label: 'total estimado' }).transform((v) => v ?? 0),
  diagnostico: optionalText(500, 'diagnóstico'),
  estadoGeneral: optionalText(30, 'estado').transform((v) => v || 'En proceso'),
  folio: optionalText(20, 'folio'),
});

const actualizarOrdenSchema = z.object({
  estadoGeneral: optionalText(30, 'estado').optional(),
  porcentajeAvance: requiredNumber({ integer: true, min: 0, max: 100, label: 'porcentaje de avance' }).optional(),
  bahia: optionalText(20, 'bahía').optional(),
  descripcionTrabajo: requiredText(250, 'descripción').optional(),
  totalEstimado: optionalNumber({ min: 0, max: 999999999, label: 'total estimado' }).optional(),
  cotizacionEstado: optionalText(20, 'estado de cotización').optional(),
  diagnostico: optionalText(500, 'diagnóstico').optional(),
  evidenciaTexto: optionalText(500, 'evidencia').optional(),
});

const actualizarEtapaSchema = z.object({
  estado: requiredText(20, 'estado de la etapa').refine(
    (v) => ['Completado', 'Activo', 'Pendiente'].includes(v),
    { message: 'El estado de la etapa debe ser Completado, Activo o Pendiente' },
  ),
});

const actualizarCotizacionSchema = z.object({
  estado: requiredText(20, 'estado de cotización').refine(
    (v) => ['Sin cotización', 'Por aprobar', 'Aprobada', 'Rechazada'].includes(v),
    { message: 'Estado de cotización no válido' },
  ),
  aprobados: z.array(z.any()).optional(),
});

const actualizarInspeccionSchema = z.object({
  puntos: z.array(z.object({ id: z.any(), estado: z.any() }), {
    error: 'Debes enviar el arreglo "puntos"',
  }),
});

const enviarMensajeSchema = z.object({
  texto: requiredText(500, 'mensaje'),
});

const registrarPagoSchema = z.object({
  monto: optionalNumber({ min: 0.01, max: 999999999, label: 'monto' }),
  metodo: optionalText(40, 'método de pago').transform((v) => v || 'Efectivo'),
});

module.exports = {
  crearOrdenSchema,
  actualizarOrdenSchema,
  actualizarEtapaSchema,
  actualizarCotizacionSchema,
  actualizarInspeccionSchema,
  enviarMensajeSchema,
  registrarPagoSchema,
};
