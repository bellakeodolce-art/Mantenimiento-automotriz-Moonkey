import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  BadgeCheck,
  Check,
  ClipboardCheck,
  MessageCircle,
  Mountain,
  ReceiptText,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { Badge, ErrorBox, Loading, Ring } from '../components/ui.jsx';
import { formatMoney, tonoOrden } from '../utils.js';

function iconoEtapa(estado) {
  if (estado === 'Completado') return <Check size={17} />;
  if (estado === 'Activo') return <Wrench size={16} />;
  return <ShieldCheck size={16} />;
}

export default function Process() {
  const { ordenId } = useParams();
  const navigate = useNavigate();
  const { isEmpleado } = useAuth();
  const [orden, setOrden] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');

  const cargar = useCallback(async () => {
    setCargando(true);
    setError('');
    try {
      const data = await api(`/taller/ordenes/${ordenId}`);
      setOrden(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setCargando(false);
    }
  }, [ordenId]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const volver = () => navigate(isEmpleado ? '/asesor' : '/inicio');

  return (
    <div className="app-shell no-nav">
      <header className="top-header plain">
        <div className="header-row">
          <div className="brand">
            <button type="button" className="icon-btn sm" aria-label="Volver" onClick={volver}>
              <ArrowLeft size={16} />
            </button>
            <div>
              <p className="brand-title small">Proceso en taller</p>
              <p className="brand-sub">{orden ? `${orden.folio} · ${orden.bahia || 'Bahía'}` : 'Orden de servicio'}</p>
            </div>
          </div>
          <div className="brand-icon outline" aria-hidden="true">
            <Wrench size={17} />
          </div>
        </div>
      </header>

      <main className="main">
        {cargando ? <Loading label="Consultando orden de servicio…" /> : error ? <ErrorBox message={error} onRetry={cargar} /> : orden ? (
          <>
            <article className="obsidian-hero enter">
              <div className="row between">
                <span className="badge glass mono">
                  <BadgeCheck size={13} /> Código {orden.codigoAcceso || '—'}
                </span>
                <Badge tone={tonoOrden(orden.estadoGeneral)}>{orden.estadoGeneral}</Badge>
              </div>
              <div className="stack" style={{ gap: 3 }}>
                <h1 className="h1 text-white" style={{ fontSize: 24 }}>{orden.vehiculo.marca} {orden.vehiculo.modelo}</h1>
                <p className="mono-sm muted">
                  {orden.vehiculo.anio} · {orden.vehiculo.color || 'Color no registrado'} · {orden.vehiculo.placa}
                </p>
                <p className="body-sm muted">{orden.descripcionTrabajo}</p>
              </div>

              <div className="row between" style={{ borderTop: '1px solid rgba(255,255,255,0.2)', paddingTop: 12 }}>
                <div className="row" style={{ gap: 10 }}>
                  <Ring value={orden.porcentajeAvance} label={`${orden.porcentajeAvance}%`} />
                  <div className="stack" style={{ gap: 1 }}>
                    <span className="label-sm muted">Avance general</span>
                    <span className="title">Etapa {orden.etapas.filter((e) => e.estado === 'Completado').length} de {orden.etapas.length}</span>
                  </div>
                </div>
                <div className="stack" style={{ gap: 1, textAlign: 'right' }}>
                  <span className="label-sm muted">Entrega estimada</span>
                  <span className="mono-md">{orden.entregaEstimada ? `${orden.entregaEstimada} h` : 'Por confirmar'}</span>
                  <span className="label-sm muted">Asesor: {orden.asesor?.nombre || 'Carlos Méndez'}</span>
                </div>
              </div>
            </article>

            <section className="section enter enter-1">
              <div className="section-head">
                <h2 className="h2">Etapas del servicio</h2>
                <span className="mono-sm muted">{orden.folio}</span>
              </div>
              <div className="timeline">
                {orden.etapas.map((etapa) => (
                  <div className={`timeline-item ${etapa.estado}`} key={etapa.id || etapa.numeroPaso}>
                    <div className="timeline-dot">{iconoEtapa(etapa.estado)}</div>
                    <div className="timeline-card">
                      <div className="row between top">
                        <h3 className="title">{etapa.numeroPaso}. {etapa.titulo}</h3>
                        {etapa.estado === 'Activo' ? (
                          <span className="badge primary">Activo</span>
                        ) : etapa.estado === 'Completado' ? (
                          <span className="mono-sm muted">{etapa.hora}</span>
                        ) : (
                          <span className="badge neutral">Pendiente</span>
                        )}
                      </div>
                      <p className="body-sm muted">{etapa.detalle}</p>
                      {etapa.estado === 'Activo' ? (
                        <span className="mono-sm muted" style={{ marginTop: 2 }}>En curso desde {etapa.hora || 'ahora'}</span>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="stack md enter enter-2">
              {isEmpleado ? (
                <button type="button" className="btn btn-outline btn-lg btn-block" onClick={() => navigate(`/inspeccion/${orden.id}`)}>
                  <ClipboardCheck size={17} /> Inspección 4x4 multipunto
                </button>
              ) : null}
              <button
                type="button"
                className="btn btn-primary btn-lg btn-block"
                onClick={() => navigate(`/cotizacion/${orden.id}`)}
              >
                <ReceiptText size={17} /> {orden.pago ? 'Ver recibo de pago' : `Revisar cotización (${formatMoney(orden.totalEstimado)})`}
              </button>
              <button
                type="button"
                className="btn btn-outline btn-block"
                onClick={() => navigate(`/chat/${orden.id}`)}
              >
                <MessageCircle size={16} /> {isEmpleado ? 'Chat con el cliente' : 'Consultar al asesor'}
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-block"
                onClick={() => navigate(isEmpleado ? '/asesor/ordenes' : '/inicio')}
              >
                <Mountain size={16} /> {isEmpleado ? 'Volver a órdenes' : 'Ir a mi garaje Jeep'}
              </button>
            </section>
          </>
        ) : null}
      </main>
    </div>
  );
}
