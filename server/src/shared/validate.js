const { z } = require('zod');
const { HttpError } = require('../utils');

function parseOrThrow(schema, input) {
  const result = schema.safeParse(input ?? {});
  if (!result.success) {
    const message = result.error.issues[0]?.message || 'Datos de entrada no válidos';
    throw new HttpError(400, message);
  }
  return result.data;
}

function requiredText(max, label) {
  return z
    .union([z.string(), z.number()], { error: `El campo "${label}" no es válido` })
    .transform((v) => String(v).trim())
    .refine((v) => v.length > 0, { message: `El campo "${label}" es obligatorio` })
    .refine((v) => v.length <= max, { message: `El campo "${label}" no puede superar ${max} caracteres` });
}

function optionalText(max, label) {
  return z
    .union([z.string(), z.number(), z.null()], { error: `El campo "${label}" no es válido` })
    .optional()
    .transform((v) => {
      if (v === null || v === undefined) return null;
      const s = String(v).trim();
      return s.length ? s : null;
    })
    .refine((v) => v === null || v.length <= max, {
      message: `El campo "${label}" no puede superar ${max} caracteres`,
    });
}

function requiredNumber({ min, max, integer = false, label }) {
  return z
    .any()
    .transform((v, ctx) => {
      if (v === undefined || v === null || v === '') {
        ctx.addIssue({ code: 'custom', message: `El campo "${label}" es obligatorio` });
        return z.NEVER;
      }
      const n = Number(v);
      if (!Number.isFinite(n)) {
        ctx.addIssue({ code: 'custom', message: `El campo "${label}" debe ser numérico` });
        return z.NEVER;
      }
      if (integer && !Number.isInteger(n)) {
        ctx.addIssue({ code: 'custom', message: `El campo "${label}" debe ser un número entero` });
        return z.NEVER;
      }
      if (min !== undefined && n < min) {
        ctx.addIssue({ code: 'custom', message: `El campo "${label}" debe ser mayor o igual a ${min}` });
        return z.NEVER;
      }
      if (max !== undefined && n > max) {
        ctx.addIssue({ code: 'custom', message: `El campo "${label}" no puede ser mayor a ${max}` });
        return z.NEVER;
      }
      return n;
    });
}

function optionalNumber({ min, max, integer = false, label }) {
  return z
    .any()
    .transform((v, ctx) => {
      if (v === undefined || v === null || v === '') return null;
      const n = Number(v);
      if (!Number.isFinite(n)) {
        ctx.addIssue({ code: 'custom', message: `El campo "${label}" debe ser numérico` });
        return z.NEVER;
      }
      if (integer && !Number.isInteger(n)) {
        ctx.addIssue({ code: 'custom', message: `El campo "${label}" debe ser un número entero` });
        return z.NEVER;
      }
      if (min !== undefined && n < min) {
        ctx.addIssue({ code: 'custom', message: `El campo "${label}" debe ser mayor o igual a ${min}` });
        return z.NEVER;
      }
      if (max !== undefined && n > max) {
        ctx.addIssue({ code: 'custom', message: `El campo "${label}" no puede ser mayor a ${max}` });
        return z.NEVER;
      }
      return n;
    });
}

module.exports = {
  z,
  parseOrThrow,
  requiredText,
  optionalText,
  requiredNumber,
  optionalNumber,
};
