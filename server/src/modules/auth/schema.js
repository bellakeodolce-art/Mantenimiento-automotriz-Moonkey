const { z, requiredText } = require('../../shared/validate');

const roleSchema = z.any().transform((v) => (v === 'empleado' ? 'empleado' : 'cliente'));

const loginSchema = z.object({
  role: roleSchema,
  identificador: requiredText(120, 'usuario'),
  password: requiredText(120, 'contraseña'),
});

const activarPreviewSchema = z.object({
  codigo: requiredText(20, 'código de invitación'),
  telefono: requiredText(30, 'teléfono'),
});

const activarSchema = z.object({
  codigo: requiredText(20, 'código de invitación'),
  telefono: requiredText(30, 'teléfono'),
  password: requiredText(120, 'contraseña').refine((v) => v.length >= 6, {
    message: 'La contraseña debe tener al menos 6 caracteres',
  }),
});

const recuperarSchema = z.object({
  role: roleSchema,
  identificador: requiredText(120, 'correo o teléfono'),
});

const confirmarRecuperarSchema = z.object({
  role: roleSchema,
  identificador: requiredText(120, 'correo o teléfono'),
  codigo: requiredText(10, 'código'),
  password: requiredText(120, 'nueva contraseña').refine((v) => v.length >= 6, {
    message: 'La contraseña debe tener al menos 6 caracteres',
  }),
});

module.exports = {
  loginSchema,
  activarPreviewSchema,
  activarSchema,
  recuperarSchema,
  confirmarRecuperarSchema,
};
