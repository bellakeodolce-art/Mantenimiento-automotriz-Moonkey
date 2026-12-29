import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Car, Plus, Search } from 'lucide-react';
import { api } from '../api.js';
import { AdvisorLayout } from '../components/layouts.jsx';
import { Badge, ErrorBox, Loading } from '../components/ui.jsx';
import { formatKm, formatMoney, vehiculoCorto } from '../utils.js';

export default function AdvisorVehicles() {
  const navigate = useNavigate();
  const [vehiculos, setVehiculos] = useState([]);
  const [ordenesActivas, setOrdenesActivas] = useState([]);
  const [busqueda, setBusqueda] = useState('');
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');

  const cargar = useCallback(async () => {
    setCargando(true);
    setError('');
    try {
      const [lista, activas] = await Promise.all([
        api('/vehiculos'),
        api('/taller/ordenes?activas=true'),
      ]);
      setVehiculos(lista || []);
      setOrdenesActivas(activas || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const activaPorVehiculo = useMemo(() => {
    const map = new Map();
    ordenesActivas.forEach((o) => map.set(o.vehiculo.id, o));
    return map;
  }, [ordenesActivas]);

  const filtrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    if (!q) return vehiculos;
    return vehiculos.filter((v) =>
      [v.marca, v.modelo, v.placa, v.clienteNombre, v.vin].filter(Boolean).some((x) => String(x).toLowerCase().includes(q)),
    );
  }, [vehiculos, busqueda]);

  return (
    <AdvisorLayout>
      {cargando ? (
        <Loading label="Consultando vehículos registrados…" />
      ) : (
        <>
          <section className="section enter">
            <div className="section-head">
              <div className="stack" style={{ gap: 2 }}>
                <span className="label muted">Alta por Mecánico / Asesor</span>
                <h1 className="h1">Vehículos registrados</h1>
              </div>
              <span className="badge numeric">{vehiculos.length}</span>
            </div>
            {error ? <ErrorBox message={error} onRetry={cargar} /> : null}
            <button type="button" className="btn btn-primary btn-block" onClick={() => navigate('/asesor/registrar-vehiculo')}>
              <Plus size={16} /> Registrar vehículo y generar código
            </button>
            <div className="search-box">
              <Search size={17} />
              <input
                className="input"
                type="search"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Buscar por modelo, placa, VIN o cliente"
              />
            </div>
          </section>

          <section className="section enter enter-1">
            <div className="stack md">
              {filtrados.map((v) => {
                const activa = activaPorVehiculo.get(v.id);
                return (
                  <article className="card compact" key={v.id}>
                    <div className="row top between">
                      <div className="row top grow">
                        <div style={{ width: 42, height: 42, borderRadius: 10, background: 'var(--surface-low)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--primary)', flexShrink: 0 }}>
                          <Car size={20} />
                        </div>
                        <div className="stack grow" style={{ gap: 2 }}>
                          <h2 className="title">{v.marca} {vehiculoCorto(v)}</h2>
                          <span className="mono-sm muted">{v.placa} · {formatKm(v.kilometrajeActual)}</span>
                          <span className="body-sm muted">{v.clienteNombre || 'Sin cliente vinculado'}{v.clienteTelefono ? ` · ${v.clienteTelefono}` : ''}</span>
                        </div>
                      </div>
                      {activa ? <Badge tone="success">En {activa.bahia || 'bahía'}</Badge> : <Badge tone="neutral">Activo</Badge>}
                    </div>
                    <hr className="divider" />
                    <div className="row between wrap">
                      <span className="mono-sm muted">{v.especificacionAceite || 'Sin aceite configurado'}</span>
                      <span className="mono-sm muted">Gastado: {formatMoney(v.totalGastado)}</span>
                    </div>
                    {activa ? (
                      <button type="button" className="btn btn-outline btn-sm" onClick={() => navigate(`/proceso/${activa.id}`)}>
                        Ver OS {activa.folio}
                      </button>
                    ) : null}
                  </article>
                );
              })}
              {!filtrados.length ? (
                <div className="card flat compact">
                  <p className="body-sm muted">{busqueda ? `Sin resultados para “${busqueda}”.` : 'Aún no hay vehículos registrados.'}</p>
                </div>
              ) : null}
            </div>
          </section>
        </>
      )}
    </AdvisorLayout>
  );
}
