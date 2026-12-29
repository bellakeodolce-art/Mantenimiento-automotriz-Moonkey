class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const bad = (message) => { throw new HttpError(400, message); };
const notFound = (message = 'Recurso no encontrado') => { throw new HttpError(404, message); };
const conflict = (message) => { throw new HttpError(409, message); };
const forbidden = (message = 'No tienes permisos para realizar esta acción') => { throw new HttpError(403, message); };

function text(value, { required = false, max = 300, label = 'campo' } = {}) {
  if (value === undefined || value === null) {
    if (required) bad(`El campo "${label}" es obligatorio`);
    return null;
  }
  if (typeof value !== 'string' && typeof value !== 'number') bad(`El campo "${label}" no es válido`);
  const s = String(value).trim();
  if (!s) {
    if (required) bad(`El campo "${label}" es obligatorio`);
    return null;
  }
  if (s.length > max) bad(`El campo "${label}" no puede superar ${max} caracteres`);
  return s;
}

function number(value, { required = false, min, max, integer = false, label = 'campo' } = {}) {
  if (value === undefined || value === null || value === '') {
    if (required) bad(`El campo "${label}" es obligatorio`);
    return null;
  }
  const n = Number(value);
  if (!Number.isFinite(n)) bad(`El campo "${label}" debe ser numérico`);
  if (integer && !Number.isInteger(n)) bad(`El campo "${label}" debe ser un número entero`);
  if (min !== undefined && n < min) bad(`El campo "${label}" debe ser mayor o igual a ${min}`);
  if (max !== undefined && n > max) bad(`El campo "${label}" no puede ser mayor a ${max}`);
  return n;
}

function dateOnly(value, { required = false, label = 'fecha' } = {}) {
  if (value === undefined || value === null || value === '') {
    if (required) bad(`El campo "${label}" es obligatorio`);
    return null;
  }
  const s = String(value).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) bad(`El campo "${label}" debe tener formato YYYY-MM-DD`);
  const d = new Date(`${s}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s) bad(`El campo "${label}" no es una fecha válida`);
  return s;
}

function idParam(value, label = 'id') {
  const n = Number(value);
  if (!Number.isInteger(n) || n <= 0) bad(`El identificador (${label}) no es válido`);
  return n;
}

function toDate(value) {
  return value ? new Date(`${value}T00:00:00Z`) : null;
}

function toNum(value) {
  return value === null || value === undefined ? null : Number(value);
}

function bool(value) {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value === 'boolean') return value;
  if (value === 1 || value === '1' || value === 'true') return true;
  if (value === 0 || value === '0' || value === 'false') return false;
  return null;
}

module.exports = {
  HttpError,
  asyncHandler,
  bad,
  notFound,
  conflict,
  forbidden,
  text,
  number,
  dateOnly,
  idParam,
  toDate,
  toNum,
  bool,
};
