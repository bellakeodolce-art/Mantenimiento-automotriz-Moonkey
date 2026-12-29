import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ClipboardCheck, MessageCircle, ReceiptText, Search, Wrench } from 'lucide-react';
import { api } from '../api.js';
import { AdvisorLayout } from '../components/layouts.jsx';
import { Badge, ErrorBox, Loading } from '../components/ui.jsx';
import { formatDate, formatKm, formatMoney, tonoOrden, vehiculoCorto } from '../utils.js';

export default function AdvisorOrders() {
  const navigate = useNavigate();
  const [ordenes, setOrdenes] = useState([]);
  const [filtro, setFiltro] = useState('activas');
  const [busqueda, setBusqueda] = useState('');
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');

  const cargar = useCallback(async () => {
    setCargando(true);
    setError('');
    try {
      const data = await api('/taller/ordenes');
      setOrdenes(data || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const filtradas = useMemo(() => {
    let lista = ordenes;
    if (filtro === 'activas') lista = lista.filter((o) => !['Pagado', 'Entregado'].includes(o.estadoGeneral));
    if (filtro === 'cotizacion') lista = lista.filter((o) => o.estadoGeneral === 'Cotización');
    if (filtro === 'pagadas') lista = lista.filter((o) => ['Pagado', 'Entregado'].includes(o.estadoGeneral));
    const q = busqueda.trim().toLowerCase();
    if (q) {
      lista = lista.filter((o) =>
        [o.folio, o.vehiculo?.placa, o.vehiculo?.modelo, o.vehiculo?.clienteNombre, o.descripcionTrabajo]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(q)),
      );
    }
    return lista;
  }, [ordenes, filtro, busqueda]);

  const tabStyle = (activo) => ({
    padding: '7px 11px',
    borderRadius: 999,
    border: '1px solid',
    borderColor: activo ? 'var(--primary)' : 'var(--outline-variant)',
    background: activo ? 'var(--primary)' : 'var(--surface-lowest)',
    color: activo ? '#fff' : 'var(--on-surface-variant)',
    fontSize: 12,
    fontWeight: 600,
    whiteSpace: 'nowrap',
  });

  return (
    <AdvisorLayout>
      {cargando ? (
        <Loading label="Consultando órdenes de servicio…" />
      ) : (
        <>
          <section className="section enter">
            <div className="section-head">
              <div className="stack" style={{ gap: 2 }}>
                <span className="label muted">Bahía de servicio</span>
                <h1 className="h1">Órdenes de servicio</h1>
              </div>
              <span className="badge numeric">{ordenes.length}</span>
            </div>
            {error ? <ErrorBox message={error} onRetry={cargar} /> : null}
            <div className="search-box">
              <Search size={17} />
              <input
                className="input"
                type="search"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Buscar por folio, placa o cliente"
              />
            </div>
            <div className="vehicle-switcher">
              <button type="button" style={tabStyle(filtro === 'activas')} onClick={() => setFiltro('activas')}>Activas</button>
              <button type="button" style={tabStyle(filtro === 'cotizacion')} onClick={() => setFiltro('cotizacion')}>Por aprobar</button>
              <button type="button" style={tabStyle(filtro === 'pagadas')} onClick={() => setFiltro('pagadas')}>Pagadas</button>
              <button type="button" style={tabStyle(filtro === 'todas')} onClick={() => setFiltro('todas')}>Todas</button>
            </div>
          </section>

          <section className="section enter enter-1">
            <div className="stack md">
              {filtradas.map((o) => (
                <article className={`card card-action ${tonoOrden(o.estadoGeneral) === 'warning' ? 'warning' : tonoOrden(o.estadoGeneral) === 'error' ? 'error' : ['Pagado', 'Entregado'].includes(o.estadoGeneral) ? 'neutral' : 'primary'}`} key={o.id}>
                  <div className="row between top">
                    <div className="stack grow" style={{ gap: 2 }}>
                      <span className="mono-sm muted">{o.folio} · {o.bahia || 'Bahía'} · {formatDate(o.fechaCreacion)}</span>
                      <h2 className="title-lg">{o.vehiculo.marca} {vehiculoCorto(o.vehiculo)}</h2>
                      <span className="body-sm muted">{o.vehiculo.clienteNombre || 'Cliente'} · {o.vehiculo.placa}</span>
                    </div>
                    <Badge tone={tonoOrden(o.estadoGeneral)}>{o.estadoGeneral}</Badge>
                  </div>
                  <p className="body-sm">{o.descripcionTrabajo}</p>
                  <div className="row between">
                    <span className="mono-sm muted">{formatKm(o.vehiculo.kilometrajeActual)} · {o.porcentajeAvance}% · {formatMoney(o.totalEstimado)}</span>
                    <span className="mono-sm muted">{o.asesor?.nombre || 'Sin asesor'}</span>
                  </div>
                  <div className="progress-track">
                    <div className={`progress-bar ${['Pagado', 'Entregado'].includes(o.estadoGeneral) ? 'success' : ''}`} style={{ width: `${Math.max(4, o.porcentajeAvance)}%` }} />
                  </div>
                  <div className="grid-4" style={{ gap: 6 }}>
                    <button type="button" className="btn btn-outline btn-sm" onClick={() => navigate(`/proceso/${o.id}`)}>
                      <Wrench size={14} /> Proceso
                    </button>
                    <button type="button" className="btn btn-outline btn-sm" onClick={() => navigate(`/inspeccion/${o.id}`)}>
                      <ClipboardCheck size={14} /> Inspección
                    </button>
                    <button type="button" className="btn btn-outline btn-sm" onClick={() => navigate(`/cotizacion/${o.id}`)}>
                      <ReceiptText size={14} /> Cotización
                    </button>
                    <button type="button" className="btn btn-outline btn-sm" onClick={() => navigate(`/chat/${o.id}`)}>
                      <MessageCircle size={14} /> Chat
                    </button>
                  </div>
                </article>
              ))}
              {!filtradas.length ? (
                <div className="card flat compact">
                  <p className="body-sm muted">No hay órdenes que coincidan con el filtro seleccionado.</p>
                </div>
              ) : null}
            </div>
          </section>
        </>
      )}
    </AdvisorLayout>
  );
}
