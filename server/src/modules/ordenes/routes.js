const express = require('express');
const { getPool } = require('../../db');
const { asyncHandler, idParam } = require('../../utils');
const { requireRole } = require('../../security');
const ordenesService = require('./service');

const router = express.Router();

router.get('/panel', requireRole('empleado'), asyncHandler(async (req, res) => {
  res.json(await ordenesService.obtenerPanel(await getPool()));
}));

router.get('/cobros', requireRole('empleado'), asyncHandler(async (req, res) => {
  res.json(await ordenesService.obtenerCobros(await getPool()));
}));

router.get('/ordenes', asyncHandler(async (req, res) => {
  res.json(await ordenesService.listarOrdenes(await getPool(), req.session, req.query));
}));

router.get('/ordenes/:id', asyncHandler(async (req, res) => {
  res.json(await ordenesService.obtenerOrden(await getPool(), req.session, idParam(req.params.id)));
}));

router.post('/ordenes', requireRole('empleado'), asyncHandler(async (req, res) => {
  res.status(201).json(await ordenesService.crearOrden(await getPool(), req.session, req.body));
}));

router.patch('/ordenes/:id', requireRole('empleado'), asyncHandler(async (req, res) => {
  res.json(await ordenesService.actualizarOrden(await getPool(), idParam(req.params.id), req.body));
}));

router.patch('/ordenes/:id/etapas/:numero', requireRole('empleado'), asyncHandler(async (req, res) => {
  res.json(await ordenesService.actualizarEtapa(await getPool(), idParam(req.params.id), req.params.numero, req.body));
}));

router.patch('/ordenes/:id/cotizacion', asyncHandler(async (req, res) => {
  res.json(await ordenesService.actualizarCotizacion(await getPool(), req.session, idParam(req.params.id), req.body));
}));

router.patch('/ordenes/:id/inspeccion', requireRole('empleado'), asyncHandler(async (req, res) => {
  res.json(await ordenesService.actualizarInspeccion(await getPool(), idParam(req.params.id), req.body));
}));

router.get('/ordenes/:id/mensajes', asyncHandler(async (req, res) => {
  res.json(await ordenesService.listarMensajes(await getPool(), req.session, idParam(req.params.id)));
}));

router.post('/ordenes/:id/mensajes', asyncHandler(async (req, res) => {
  res.status(201).json(await ordenesService.enviarMensaje(await getPool(), req.session, idParam(req.params.id), req.body));
}));

router.post('/ordenes/:id/pago', requireRole('empleado'), asyncHandler(async (req, res) => {
  res.json(await ordenesService.registrarPago(await getPool(), idParam(req.params.id), req.body));
}));

module.exports = router;
