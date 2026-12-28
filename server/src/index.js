require('dotenv').config({ quiet: true });
const express = require('express');
const cors = require('cors');
const { getPool } = require('./db');
const { asyncHandler } = require('./utils');

const vehiculosRouter = require('./routes/vehiculos');
const aceitesRouter = require('./routes/aceites');
const recordatoriosRouter = require('./routes/recordatorios');
const reparacionesRouter = require('./routes/reparaciones');
const gastosRouter = require('./routes/gastos');
const resumenRouter = require('./routes/resumen');
const authRouter = require('./routes/auth');
const tallerRouter = require('./routes/taller');

const app = express();
app.use(cors());
app.use(express.json());

app.get('/api/health', asyncHandler(async (req, res) => {
  const pool = await getPool();
  const result = await pool.request().query('SELECT DB_NAME() AS base, @@SERVERNAME AS servidor, SYSDATETIME() AS ahora');
  res.json({ ok: true, ...result.recordset[0] });
}));

app.use('/api/vehiculos', vehiculosRouter);
app.use('/api/aceites', aceitesRouter);
app.use('/api/recordatorios', recordatoriosRouter);
app.use('/api/reparaciones', reparacionesRouter);
app.use('/api/gastos', gastosRouter);
app.use('/api/resumen', resumenRouter);
app.use('/api/auth', authRouter);
app.use('/api/taller', tallerRouter);

app.use((req, res) => {
  res.status(404).json({ error: `Ruta no encontrada: ${req.method} ${req.originalUrl}` });
});

app.use((err, req, res, next) => {
  if (err.status) {
    return res.status(err.status).json({ error: err.message });
  }
  const sqlNumber = err.number || err.originalError?.info?.number;
  if (sqlNumber === 2627 || sqlNumber === 2601) {
    return res.status(409).json({ error: 'Ya existe un registro con esos datos (valor duplicado)' });
  }
  if (sqlNumber === 547) {
    return res.status(400).json({ error: 'Los datos no cumplen una restricción de integridad de la base de datos' });
  }
  console.error('[API]', err);
  return res.status(500).json({ error: 'Error interno del servidor' });
});

const PORT = Number(process.env.PORT) || 4000;
app.listen(PORT, '0.0.0.0', () => {
  console.log(`API de mantenimiento automotriz escuchando en http://localhost:${PORT}/api`);
});
