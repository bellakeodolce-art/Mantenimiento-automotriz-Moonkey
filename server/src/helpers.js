function pad(n) {
  return String(n).padStart(2, '0');
}

function hoyISO(base = new Date()) {
  return `${base.getFullYear()}-${pad(base.getMonth() + 1)}-${pad(base.getDate())}`;
}

function addDaysISO(iso, days) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function evaluarEstado(fecha, km, kmActual, hoy) {
  if ((fecha && fecha < hoy) || (km != null && km < kmActual)) {
    return 'vencido';
  }
  const limiteFecha = addDaysISO(hoy, 7);
  const limiteKm = (kmActual ?? 0) + 500;
  if ((fecha && fecha <= limiteFecha) || (km != null && km <= limiteKm)) {
    return 'proximo';
  }
  return 'pendiente';
}

function estadoRecordatorio(r, hoy = hoyISO()) {
  if (r.completado) return 'completado';
  return evaluarEstado(r.fechaProgramada, r.kilometrajeProgramado, r.kilometrajeActual, hoy);
}

function estadoAceite(a, hoy = hoyISO()) {
  if (!a.proximoKilometraje && !a.proximaFecha) return 'sin_programar';
  return evaluarEstado(a.proximaFecha, a.proximoKilometraje, a.kilometrajeActual, hoy);
}

const ORDEN_ESTADO = { vencido: 0, proximo: 1, pendiente: 2, sin_programar: 3, completado: 4 };

module.exports = { hoyISO, estadoRecordatorio, estadoAceite, ORDEN_ESTADO };
