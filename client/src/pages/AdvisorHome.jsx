import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search } from 'lucide-react';
import { api } from '../api.js';
import { AdvisorLayout } from '../components/layouts.jsx';
import { Badge, ErrorBox, Loading } from '../components/ui.jsx';
import { formatDate, formatKm, formatMoney, tonoOrden, vehiculoCorto } from '../utils.js';

function faseOrden(o) {
  if (o.estadoGeneral === 'Pagado' || o.estadoGeneral === 'Entregado') return { key: 'pagado', label: o.estadoGeneral, tone: 'neutral', accent: 'neutral' };
  if (o.estadoGeneral === 'Por cobrar') return { key: 'cobrar', label: 'Por cobrar', tone: 'error', accent: 'error' };
  if (o.estadoGeneral === 'En proceso') return { key: 'proceso', label: 'En proceso', tone: 'success', accent: 'primary' };
  if (o.estadoGeneral === 'Cotización') return { key: 'cotizacion', label: 'Por aprobar', tone: 'warning', accent: 'warning' };
  return { key: 'otro', label: o.estadoGeneral, tone: tonoOrden(o.estadoGeneral), accent: 'primary' };
}

export default function AdvisorHome() {
  const navigate = useNavigate();
  const [panel, setPanel] = useState(null);
  const [busqueda, setBusqueda] = useState('');
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');

  const cargar = useCallback(async () => {
    setCargando(true);
    setError('');
    try {
      const data = await api('/taller/panel');
      setPanel(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const ordenes = useMemo(() => {
    const lista = panel?.ordenes || [];
    const q = busqueda.trim().toLowerCase();
    if (!q) return lista;
    return lista.filter((o) =>
      [o.folio, o.vehiculo?.placa, o.vehiculo?.modelo, o.vehiculo?.clienteNombre, o.descripcionTrabajo]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q)),
    );
  }, [panel, busqueda]);

  return (
    <AdvisorLayout>
      {cargando && !panel ? (
        <Loading label="Consultando bahía de servicio…" />
      ) : error && !panel ? (
        <ErrorBox message={error} onRetry={cargar} />
      ) : (
        <>
          <label className="field enter">
            <span className="field-label">Buscar orden, placa o cliente</span>
            <div className="search-box">
              <Search size={17} />
              <input
                className="input"
                type="search"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="OS-8841, XJ-92-4X4 o VIN"
              />
            </div>
          </label>

          <section className="obsidian-hero enter enter-1" aria-label="Resumen de bahía">
            <div className="hero-stats">
              <div className="hero-stat">
                <span className="kpi-label">En bahía</span>
                <span className="value">{panel?.stats?.enBahia ?? 0}</span>
              </div>
              <div className="hero-stat">
                <span className="kpi-label">Por aprobar</span>
                <span className="value">{panel?.stats?.porAprobar ?? 0}</span>
              </div>
              <div className="hero-stat">
                <span className="kpi-label">Listos hoy</span>
                <span className="value">{panel?.stats?.listosHoy ?? 0}</span>
              </div>
            </div>
            <div className="row between">
              <span className="mono-sm muted">Panel de bahía · Jeep Agencia</span>
              <button type="button" className="btn btn-white btn-sm" onClick={cargar}>
                Actualizar
              </button>
            </div>
          </section>

          <section className="section enter enter-2">
            <div className="section-head">
              <h1 className="h2">Órdenes de servicio activas</h1>
              <span className="mono-sm muted">Hoy · {formatDate(panel?.fecha || new Date().toISOString().slice(0, 10), { withYear: false })}</span>
            </div>

            {error ? <ErrorBox message={error} onRetry={cargar} /> : null}

            <div className="stack md">
              {ordenes.map((o) => {
                const fase = faseOrden(o);
                const accionTexto = fase.key === 'cotizacion' ? 'Enviar cotización' : fase.key === 'cobrar' ? 'Registrar pago' : phaseLabel(fase);
                const destino = fase.key === 'cotizacion' ? `/cotizacion/${o.id}` : fase.key === 'proceso' ? `/proceso/${o.id}` : fase.key === 'cobrar' ? '/asesor/cobros' : `/proceso/${o.id}`;
                return (
                  <article className={`card interactive card-action ${fase.accent}`} key={o.id}>
                    <div className="row top between">
                      <div className="stack grow" style={{ gap: 2 }}>
                        <p className="mono-sm muted">{o.folio} · {o.bahia || 'Bahía'}</p>
                        <h2 className="title-lg truncate">{o.vehiculo.marca} {vehiculoCorto(o.vehiculo)}</h2>
                        <p className="body-sm muted truncate">{o.vehiculo.clienteNombre || 'Cliente'} · Placa {o.vehiculo.placa}</p>
                      </div>
                      <Badge tone={fase.tone}>{fase.label}</Badge>
                    </div>
                    <p className="body-sm">{o.descripcionTrabajo} ({formatMoney(o.totalEstimado)})</p>
                    <hr className="divider" />
                    <div className="row between">
                      <span className="mono-sm muted">
                        {formatKm(o.vehiculo.kilometrajeActual)} · {o.porcentajeAvance}%
                      </span>
                      <button type="button" className="btn btn-primary btn-sm" onClick={() => navigate(destino)}>
                        {accionTexto}
                      </button>
                    </div>
                  </article>
                );
              })}
              {!ordenes.length ? (
                <div className="card flat compact">
                  <p className="body-sm muted">
                    {busqueda ? `Sin resultados para “${busqueda}”.` : 'No hay órdenes de servicio activas en bahía.'}
                  </p>
                </div>
              ) : null}
            </div>
          </section>
        </>
      )}
    </AdvisorLayout>
  );
}

function phaseLabel(fase) {
  if (fase.key === 'pagado') return 'Ver proceso';
  return 'Ver proceso';
}
