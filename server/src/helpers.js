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

function estadoRecordatorio(r, hoy = hoyISO()) {
  if (r.completado) return 'completado';
  if ((r.fechaProgramada && r.fechaProgramada < hoy) || (r.kilometrajeProgramado != null && r.kilometrajeProgramado < r.kilometrajeActual)) {
    return 'vencido';
  }
  const limiteFecha = addDaysISO(hoy, 7);
  const limiteKm = (r.kilometrajeActual ?? 0) + 500;
  if ((r.fechaProgramada && r.fechaProgramada <= limiteFecha) || (r.kilometrajeProgramado != null && r.kilometrajeProgramado <= limiteKm)) {
    return 'proximo';
  }
  return 'pendiente';
}

function estadoAceite(a, hoy = hoyISO()) {
  if (!a.proximoKilometraje && !a.proximaFecha) return 'sin_programar';
  if ((a.proximaFecha && a.proximaFecha < hoy) || (a.proximoKilometraje != null && a.proximoKilometraje < a.kilometrajeActual)) {
    return 'vencido';
  }
  const limiteFecha = addDaysISO(hoy, 7);
  const limiteKm = (a.kilometrajeActual ?? 0) + 500;
  if ((a.proximaFecha && a.proximaFecha <= limiteFecha) || (a.proximoKilometraje != null && a.proximoKilometraje <= limiteKm)) {
    return 'proximo';
  }
  return 'pendiente';
}

const ORDEN_ESTADO = { vencido: 0, proximo: 1, pendiente: 2, sin_programar: 3, completado: 4 };

module.exports = { hoyISO, addDaysISO, estadoRecordatorio, estadoAceite, ORDEN_ESTADO };
