const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

function parseISODate(iso) {
  if (!iso) return null;
  const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d);
}

export function formatDate(iso, { withYear = true } = {}) {
  const date = parseISODate(iso);
  if (!date) return '—';
  const month = MESES[date.getMonth()];
  const day = String(date.getDate()).padStart(2, '0');
  return withYear ? `${day} ${month} ${date.getFullYear()}` : `${day} ${month}`;
}

function toISO(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function todayISO() {
  return toISO(new Date());
}

function siguienteISO(iso) {
  const date = parseISODate(iso);
  if (!date) return null;
  date.setDate(date.getDate() + 1);
  return toISO(date);
}

// entregaEstimada: "HH:MM"; entregaEstimadaFecha: "YYYY-MM-DD" (si viene).
// Sin fecha se muestra solo la hora; sin hora, que está por confirmar.
export function formatoEntregaEstimada(orden, hoy = todayISO()) {
  const hora = String(orden?.entregaEstimada || '').trim().slice(0, 5);
  if (!/^\d{2}:\d{2}$/.test(hora)) return 'Por confirmar';
  const fecha = String(orden?.entregaEstimadaFecha || '').slice(0, 10);
  if (fecha === hoy) return `Hoy · ${hora} h`;
  if (fecha === siguienteISO(hoy)) return `Mañana · ${hora} h`;
  if (fecha) {
    const fechaFmt = formatDate(fecha);
    if (fechaFmt !== '—') return `${fechaFmt} · ${hora} h`;
  }
  return `${hora} h`;
}

export function formatNumber(value) {
  const n = Number(value || 0);
  return new Intl.NumberFormat('es-MX', { maximumFractionDigits: 0 }).format(n);
}

export function formatKm(value) {
  if (value === null || value === undefined || value === '') return '—';
  return `${formatNumber(value)} km`;
}

export function formatMoney(value) {
  const n = Number(value || 0);
  return `$${formatNumber(n)} MXN`;
}

export function modalidadRecordatorio(recordatorio) {
  const partes = [];
  if (recordatorio.kilometrajeProgramado !== null && recordatorio.kilometrajeProgramado !== undefined) {
    partes.push(formatKm(recordatorio.kilometrajeProgramado));
  }
  if (recordatorio.fechaProgramada) partes.push(formatDate(recordatorio.fechaProgramada));
  return partes.join(' · ') || recordatorio.descripcion || 'Sin programación';
}

export function estadoRecordatorioVisual(recordatorio) {
  if (recordatorio.completado) return { label: 'Completado', tone: 'neutral' };
  if (recordatorio.estado === 'vencido') return { label: 'Vencido', tone: 'error' };
  if (recordatorio.estado === 'proximo') return { label: 'Próximo', tone: 'warning' };
  return { label: 'Al día', tone: 'success' };
}

export function estadoAceiteVisual(aceite, kmActual) {
  if (!aceite) return { estado: 'sin-datos', porcentaje: 0, restante: null, texto: 'Sin cambios registrados' };
  const actual = Number(kmActual || 0);
  const ultimo = Number(aceite.kilometraje || 0);
  const proximo = aceite.proximoKilometraje !== null && aceite.proximoKilometraje !== undefined ? Number(aceite.proximoKilometraje) : null;
  if (proximo === null) {
    return { estado: 'sin-datos', porcentaje: 0, restante: null, texto: 'Sin próximo kilometraje' };
  }
  const restante = proximo - actual;
  const intervalo = Math.max(1, proximo - ultimo);
  const porcentaje = Math.max(0, Math.min(100, Math.round((restante / intervalo) * 100)));
  if (restante <= 0) {
    return {
      estado: 'vencido',
      porcentaje: 0,
      restante,
      texto: `Vencido por ${formatNumber(Math.abs(restante))} km`,
    };
  }
  if (restante <= 500) {
    return {
      estado: 'proximo',
      porcentaje,
      restante,
      texto: `Restan ${formatNumber(restante)} km`,
    };
  }
  return {
    estado: 'al-dia',
    porcentaje,
    restante,
    texto: `Restan ${formatNumber(restante)} km`,
  };
}

export function tonoOrden(estado) {
  const s = String(estado || '').toLowerCase();
  if (s === 'pagado' || s === 'entregado') return 'neutral';
  if (s === 'cotización' || s === 'cotizacion') return 'warning';
  if (s === 'por cobrar') return 'error';
  if (s === 'en proceso') return 'success';
  return 'primary';
}

export function vehiculoCorto(v) {
  if (!v) return '';
  const modelo = String(v.modelo || '').replace(/\s*\d{4}$/, '');
  return `${modelo} ${v.anio}`.trim();
}

export function nombreCorto(v) {
  if (!v) return '';
  return String(v.modelo || '').replace(/\s*\d{4}$/, '').trim();
}

export function categoriaGasto(item) {
  const categoria = String(item?.categoria || '').toLowerCase();
  const descripcion = String(item?.descripcion || '').toLowerCase();
  if (categoria === 'aceite') return 'Aceite';
  if (categoria.includes('4x4') || /(lift|suspensi|diferencial|cruceta|winch|off-road|4x4)/.test(descripcion)) return '4x4';
  if (categoria.includes('repar') || categoria.includes('taller') || /(servicio|afinaci|frenos|llanta)/.test(descripcion)) return 'Taller';
  if (categoria.includes('servicio')) return 'Taller';
  return item?.categoria || 'Otro';
}

export function totalizar(items) {
  return (items || []).reduce((acc, item) => acc + Number(item.monto ?? item.total ?? item.costo ?? 0), 0);
}

export function claveCategoria(categoria) {
  const c = String(categoria || '').toLowerCase();
  if (c === 'aceite') return 'Aceite';
  if (c === '4x4') return '4x4';
  if (c === 'taller' || c === 'reparación' || c === 'reparacion') return 'Taller';
  return categoria || 'Otro';
}
