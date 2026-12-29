import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ClipboardCheck,
  ReceiptText,
  Save,
} from 'lucide-react';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { ErrorBox, Loading, SuccessBox } from '../components/ui.jsx';
import { vehiculoCorto } from '../utils.js';

const OPCIONES = [
  { value: 'Optimo', label: 'Óptimo', className: 'optimo' },
  { value: 'Precaucion', label: 'Precaución', className: 'precaucion' },
  { value: 'Urgente', label: 'Urgente', className: 'urgente' },
];

function normalizar(valor) {
  const s = String(valor || '').toLowerCase();
  if (s.includes('urgen')) return 'Urgente';
  if (s.includes('precauc')) return 'Precaucion';
  return 'Optimo';
}

export default function Inspection() {
  const { ordenId } = useParams();
  const navigate = useNavigate();
  const { isEmpleado } = useAuth();
  const [orden, setOrden] = useState(null);
  const [puntos, setPuntos] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const [accionError, setAccionError] = useState('');
  const [exito, setExito] = useState('');

  const cargar = useCallback(async () => {
    setCargando(true);
    setError('');
    try {
      const data = await api(`/taller/ordenes/${ordenId}`);
      setOrden(data);
      setPuntos((data.inspeccion || []).map((p) => ({ ...p, estado: normalizar(p.estado) })));
    } catch (err) {
      setError(err.message);
    } finally {
      setCargando(false);
    }
  }, [ordenId]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const conteos = useMemo(() => {
    return puntos.reduce(
      (acc, p) => {
        acc.total += 1;
        if (p.estado === 'Urgente') acc.urgente += 1;
        else if (p.estado === 'Precaucion') acc.precaucion += 1;
        else acc.optimo += 1;
        return acc;
      },
      { total: 0, optimo: 0, precaucion: 0, urgente: 0 },
    );
  }, [puntos]);

  const grupos = useMemo(() => {
    const map = new Map();
    puntos.forEach((p) => {
      const key = p.grupo || 'Revisión general';
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(p);
    });
    return Array.from(map.entries());
  }, [puntos]);

  const cambiarEstado = (id, estado) => {
    if (!isEmpleado) return;
    setExito('');
    setPuntos((prev) => prev.map((p) => (p.id === id ? { ...p, estado } : p)));
  };

  const guardar = async () => {
    setAccionError('');
    setExito('');
    if (!isEmpleado) return;
    setGuardando(true);
    try {
      const actualizada = await api(`/taller/ordenes/${ordenId}/inspeccion`, {
        method: 'PATCH',
        body: { puntos: puntos.map((p) => ({ id: p.id, estado: p.estado })) },
      });
      setOrden(actualizada);
      setPuntos((actualizada.inspeccion || []).map((p) => ({ ...p, estado: normalizar(p.estado) })));
      setExito(`Resultados registrados en ${actualizada.folio}. Ya puedes enviar la cotización al dueño.`);
    } catch (err) {
      setAccionError(err.message);
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="app-shell no-nav">
      <header className="top-header plain">
        <div className="header-row">
          <div className="brand">
            <button type="button" className="icon-btn sm" aria-label="Volver" onClick={() => navigate(isEmpleado ? '/asesor/ordenes' : `/proceso/${ordenId}`)}>
              <ArrowLeft size={16} />
            </button>
            <div>
              <p className="brand-title small">Inspección 4x4</p>
              <p className="brand-sub">{orden ? `${orden.folio} · ${vehiculoCorto(orden.vehiculo)}` : 'Revisión multipunto'}</p>
            </div>
          </div>
          <div className="brand-icon outline" aria-hidden="true">
            <ClipboardCheck size={17} />
          </div>
        </div>
      </header>

      <main className="main">
        {cargando ? <Loading label="Cargando inspección multipunto…" /> : error ? <ErrorBox message={error} onRetry={cargar} /> : orden ? (
          <>
            <article className="obsidian-hero enter">
              <div className="row between">
                <div className="stack" style={{ gap: 2 }}>
                  <span className="label-sm muted">Estado general 4x4</span>
                  <h1 className="h1 text-white" style={{ fontSize: 23 }}>{conteos.total} puntos revisados</h1>
                  <span className="body-sm muted">{orden.vehiculo.marca} {vehiculoCorto(orden.vehiculo)} · {orden.vehiculo.placa}</span>
                </div>
                <span className="badge glass">{orden.bahia || 'Bahía 1'}</span>
              </div>
              <div className="smart-summary" style={{ marginTop: 4 }}>
                <div className="sum-cell" style={{ background: 'rgba(255,255,255,0.1)', borderColor: 'rgba(255,255,255,0.18)', color: '#fff' }}>
                  <div className="sum-value">{conteos.optimo}</div>
                  <div className="sum-label" style={{ color: 'rgba(255,255,255,0.78)' }}>Óptimo</div>
                </div>
                <div className="sum-cell" style={{ background: 'rgba(255,255,255,0.1)', borderColor: 'rgba(255,255,255,0.18)', color: '#fff' }}>
                  <div className="sum-value">{conteos.precaucion}</div>
                  <div className="sum-label" style={{ color: 'rgba(255,255,255,0.78)' }}>Precaución</div>
                </div>
                <div className="sum-cell" style={{ background: 'rgba(255,255,255,0.1)', borderColor: 'rgba(255,255,255,0.18)', color: '#fff' }}>
                  <div className="sum-value">{conteos.urgente}</div>
                  <div className="sum-label" style={{ color: 'rgba(255,255,255,0.78)' }}>Urgente</div>
                </div>
                <div className="sum-cell" style={{ background: 'rgba(255,255,255,0.1)', borderColor: 'rgba(255,255,255,0.18)', color: '#fff' }}>
                  <div className="sum-value">{orden.porcentajeAvance}%</div>
                  <div className="sum-label" style={{ color: 'rgba(255,255,255,0.78)' }}>Avance</div>
                </div>
              </div>
            </article>

            {!isEmpleado ? (
              <div className="info-box">
                <ClipboardCheck size={16} style={{ flexShrink: 0, marginTop: 1 }} />
                <span>Vista de solo lectura. La inspección multipunto la actualiza tu asesor de servicio.</span>
              </div>
            ) : null}

            <section className="section enter enter-1">
              <div className="section-head">
                <h2 className="h2">Checklist multipunto</h2>
                <span className="mono-sm muted">{orden.folio}</span>
              </div>

              {grupos.map(([grupo, items]) => (
                <div className="inspection-group" key={grupo}>
                  <div className="inspection-group-head">
                    <span className="title">{grupo}</span>
                    <span className="mono-sm muted">{items.length} puntos</span>
                  </div>
                  {items.map((punto) => (
                    <div className="inspection-point" key={punto.id}>
                      <div className="stack" style={{ gap: 2 }}>
                        <span className="title">{punto.nombre}</span>
                        <span className="body-sm muted">{punto.detalle}</span>
                      </div>
                      <div className="segmented">
                        {OPCIONES.map((op) => (
                          <button
                            key={op.value}
                            type="button"
                            className={`${punto.estado === op.value ? `active ${op.className}` : ''}`}
                            onClick={() => cambiarEstado(punto.id, op.value)}
                            disabled={!isEmpleado}
                            aria-pressed={punto.estado === op.value}
                          >
                            {op.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              ))}
            </section>

            {exito ? (
              <SuccessBox title="Inspección guardada · SQL Server OK">{exito}</SuccessBox>
            ) : null}
            {accionError ? <ErrorBox message={accionError} /> : null}

            <section className="stack md">
              {isEmpleado ? (
                <>
                  <button type="button" className="btn btn-primary btn-lg btn-block" onClick={guardar} disabled={guardando}>
                    <Save size={17} /> {guardando ? 'Guardando inspección…' : 'Guardar inspección 4x4'}
                  </button>
                  <button type="button" className="btn btn-outline btn-block" onClick={() => navigate(`/cotizacion/${orden.id}`)}>
                    <ReceiptText size={16} /> Generar y ver cotización
                  </button>
                </>
              ) : (
                <button type="button" className="btn btn-primary btn-block" onClick={() => navigate(`/proceso/${orden.id}`)}>
                  Volver al proceso en bahía
                </button>
              )}
            </section>
          </>
        ) : null}
      </main>
    </div>
  );
}
