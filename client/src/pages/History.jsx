import { useCallback, useEffect, useMemo, useState } from 'react';
import { Car, Wrench } from 'lucide-react';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { OwnerLayout } from '../components/layouts.jsx';
import { ErrorBox, Loading } from '../components/ui.jsx';
import { formatDate, formatKm, formatMoney, nombreCorto, totalizar, vehiculoCorto } from '../utils.js';

export default function History() {
  const { perfil, vehiculos } = useAuth();
  const [reparaciones, setReparaciones] = useState([]);
  const [detalles, setDetalles] = useState({});
  const [filtro, setFiltro] = useState('all');
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');

  const cargar = useCallback(async () => {
    if (!vehiculos.length) {
      setCargando(false);
      return;
    }
    setCargando(true);
    setError('');
    try {
      const [porVehiculo, vehiculosDetalle] = await Promise.all([
        Promise.all(vehiculos.map((v) => api(`/reparaciones?vehiculoId=${v.id}`))),
        Promise.all(vehiculos.map((v) => api(`/vehiculos/${v.id}`))),
      ]);
      const items = porVehiculo.flat();
      items.sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)) || (b.id || 0) - (a.id || 0));
      const map = {};
      vehiculosDetalle.forEach((v) => {
        map[v.id] = v;
      });
      setReparaciones(items);
      setDetalles(map);
    } catch (err) {
      setError(err.message);
    } finally {
      setCargando(false);
    }
  }, [vehiculos]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const filtradas = useMemo(() => {
    if (filtro === 'all') return reparaciones;
    return reparaciones.filter((r) => r.vehiculoId === filtro);
  }, [reparaciones, filtro]);

  const totalAll = useMemo(() => totalizar(reparaciones), [reparaciones]);
  const ultima = reparaciones[0] || null;
  const totalFiltrado = useMemo(() => totalizar(filtradas), [filtradas]);
  const kmReferencia = useMemo(() => {
    const conKm = filtradas.filter((r) => r.kilometraje !== null && r.kilometraje !== undefined);
    if (!conKm.length) return null;
    return Math.max(...conKm.map((r) => Number(r.kilometraje)));
  }, [filtradas]);

  const tabStyle = (activo) => ({
    padding: '7px 12px',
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
    <OwnerLayout>
      {cargando ? (
        <Loading label="Consultando bitácora de taller…" />
      ) : (
        <>
          <section className="section enter">
            <div className="stack" style={{ gap: 2 }}>
              <span className="label muted">Bitácora de taller 4x4</span>
              <div className="row between">
                <h1 className="h1">Historial de reparaciones</h1>
                <span className="badge numeric">{reparaciones.length}</span>
              </div>
            </div>

            {error ? <ErrorBox message={error} onRetry={cargar} /> : null}

            <article className="obsidian-hero">
              <div className="hero-stats" style={{ gridTemplateColumns: '1.3fr 1fr 1fr' }}>
                <div className="hero-stat">
                  <span className="kpi-label">Inversión en reparaciones</span>
                  <span className="value" style={{ fontSize: 23 }}>{formatMoney(totalAll)}</span>
                </div>
                <div className="hero-stat">
                  <span className="kpi-label">Último servicio</span>
                  <span className="value" style={{ fontSize: 20 }}>{ultima ? formatDate(ultima.fecha, { withYear: false }) : '—'}</span>
                </div>
                <div className="hero-stat">
                  <span className="kpi-label">Odómetro</span>
                  <span className="value" style={{ fontSize: 20 }}>{formatKm(kmReferencia)}</span>
                </div>
              </div>
            </article>

            <div className="vehicle-switcher" role="tablist" aria-label="Filtrar historial por vehículo">
              <button type="button" style={tabStyle(filtro === 'all')} onClick={() => setFiltro('all')}>
                Todos · {reparaciones.length}
              </button>
              {vehiculos.map((v) => (
                <button key={v.id} type="button" style={tabStyle(filtro === v.id)} onClick={() => setFiltro(v.id)}>
                  {nombreCorto(v)} {v.anio}
                </button>
              ))}
            </div>

            {filtro !== 'all' ? (
              <p className="mono-sm muted">Inversión filtrada: {formatMoney(totalFiltrado)} · {filtradas.length} registros</p>
            ) : null}
          </section>

          <section className="section enter enter-1">
            <div className="stack md">
              {filtradas.map((r) => {
                const detalle = detalles[r.vehiculoId];
                const esCherokee = String(r.vehiculo || '').toLowerCase().includes('cherokee');
                const nombreVehiculo = detalle ? `${detalle.marca} ${vehiculoCorto(detalle)}` : r.vehiculo;
                return (
                  <article className="card" key={r.id}>
                    <div className="row between">
                      <span className="mono-sm muted">
                        {esCherokee ? 'XJ 92' : nombreCorto({ modelo: r.vehiculo })} · {formatDate(r.fecha)}
                      </span>
                      <span className="badge success">Reparación</span>
                    </div>
                    <div className="row top between">
                      <div className="stack" style={{ gap: 4 }}>
                        <h2 className="title-lg">{r.descripcion}</h2>
                        <p className="body-sm muted">
                          {nombreVehiculo}
                          {detalle?.placa ? ` · ${detalle.placa}` : ''}
                        </p>
                      </div>
                      <span className="mono-md" style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{formatMoney(r.costo)}</span>
                    </div>
                    <hr className="divider" />
                    <div className="row between wrap">
                      <span className="mono-sm muted">{formatKm(r.kilometraje)}</span>
                      <span className="small muted">{r.taller || 'Jeep Heritage Taller'}</span>
                    </div>
                  </article>
                );
              })}

              {!filtradas.length ? (
                <div className="card flat compact" style={{ alignItems: 'center', textAlign: 'center' }}>
                  <Wrench size={24} className="muted" />
                  <p className="title">Sin reparaciones para este filtro</p>
                  <p className="body-sm muted">Los servicios que registre el taller aparecerán aquí automáticamente.</p>
                </div>
              ) : null}
            </div>
          </section>

          <p className="small muted" style={{ textAlign: 'center' }}>
            <Car size={13} style={{ verticalAlign: '-2px', marginRight: 4 }} />
            Bitácora sincronizada de {perfil?.nombre}
          </p>
        </>
      )}
    </OwnerLayout>
  );
}
