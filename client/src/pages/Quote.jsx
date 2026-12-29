import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  BadgeCheck,
  Check,
  Clock,
  LineChart,
  ReceiptText,
  Wrench,
} from 'lucide-react';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { Badge, ErrorBox, Loading, SuccessBox } from '../components/ui.jsx';
import { formatDate, formatMoney, tonoOrden, vehiculoCorto } from '../utils.js';
import diagnosticoImg from '../assets/diagnostico-4x4.jpg';

export default function Quote() {
  const { ordenId } = useParams();
  const navigate = useNavigate();
  const { isEmpleado } = useAuth();
  const [orden, setOrden] = useState(null);
  const [seleccionados, setSeleccionados] = useState([]);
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
      setSeleccionados((data.conceptos || []).filter((c) => c.aprobado || c.requerido).map((c) => c.id));
    } catch (err) {
      setError(err.message);
    } finally {
      setCargando(false);
    }
  }, [ordenId]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const totalSeleccionado = useMemo(() => {
    if (!orden) return 0;
    return (orden.conceptos || [])
      .filter((c) => seleccionados.includes(c.id))
      .reduce((acc, c) => acc + Number(c.monto || 0), 0);
  }, [orden, seleccionados]);

  const yaAprobada = orden && (orden.cotizacionEstado === 'Aprobada' || orden.estadoGeneral === 'Pagado');

  const toggleConcepto = (concepto) => {
    if (concepto.requerido) return;
    setSeleccionados((prev) =>
      prev.includes(concepto.id) ? prev.filter((id) => id !== concepto.id) : [...prev, concepto.id],
    );
  };

  const aprobar = async () => {
    if (!orden) return;
    setAccionError('');
    if (!seleccionados.length) {
      setAccionError('Selecciona al menos un concepto para autorizar la cotización.');
      return;
    }
    setGuardando(true);
    try {
      const actualizada = await api(`/taller/ordenes/${orden.id}/cotizacion`, {
        method: 'PATCH',
        body: { estado: 'Aprobada', aprobados: seleccionados },
      });
      setOrden(actualizada);
      setExito(
        isEmpleado
          ? `La cotización de ${orden.vehiculo.modelo} quedó autorizada. El asesor en ${orden.bahia || 'bahía'} puede continuar el servicio.`
          : `El mecánico en ${orden.bahia || 'bahía'} recibió tu autorización para continuar con el servicio de tu ${orden.vehiculo.modelo}.`,
      );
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
            <button type="button" className="icon-btn sm" aria-label="Volver al proceso" onClick={() => navigate(`/proceso/${ordenId}`)}>
              <ArrowLeft size={16} />
            </button>
            <div>
              <p className="brand-title small">Aprobar cotización</p>
              <p className="brand-sub">{orden ? `${orden.folio} · ${orden.bahia || 'Bahía'}` : 'Orden de servicio'}</p>
            </div>
          </div>
          <div className="brand-icon outline" aria-hidden="true">
            <ReceiptText size={17} />
          </div>
        </div>
      </header>

      <main className="main">
        {cargando ? <Loading label="Consultando cotización…" /> : error ? <ErrorBox message={error} onRetry={cargar} /> : orden ? (
          <>
            <article className="obsidian-hero enter">
              <div className="row between top">
                <div className="stack" style={{ gap: 2 }}>
                  <span className="label-sm muted">Total estimado</span>
                  <span className="h1 text-white" style={{ fontSize: 30 }}>{formatMoney(orden.totalEstimado)}</span>
                  <span className="body-sm muted">{orden.descripcionTrabajo}</span>
                </div>
                <Badge tone={tonoOrden(orden.estadoGeneral)}>{orden.estadoGeneral}</Badge>
              </div>
              <div className="grid-2" style={{ borderTop: '1px solid rgba(255,255,255,0.2)', paddingTop: 10 }}>
                <div>
                  <p className="label-sm muted">Vehículo</p>
                  <p className="title">{vehiculoCorto(orden.vehiculo)}</p>
                  <p className="mono-sm muted">{orden.vehiculo.placa} · {orden.vehiculo.color}</p>
                </div>
                <div>
                  <p className="label-sm muted">Asesor técnico</p>
                  <p className="title">{orden.asesor?.nombre || 'Carlos Méndez'}</p>
                  <p className="mono-sm muted">{orden.asesor?.codigo || 'EMP-042'} · {orden.bahia || 'Bahía 1'}</p>
                </div>
              </div>
            </article>

            {exito || yaAprobada ? (
              <SuccessBox title="Cotización autorizada">
                {exito || `El mecánico en ${orden.bahia || 'bahía'} cuenta con tu autorización para continuar con el servicio de tu ${orden.vehiculo.modelo}.`}
              </SuccessBox>
            ) : null}

            {orden.pago ? (
              <div className="info-box success">
                <BadgeCheck size={17} style={{ flexShrink: 0, marginTop: 1 }} />
                <span>
                  <strong>Pago registrado · Folio {orden.pago.folio}</strong><br />
                  {formatMoney(orden.pago.monto)} · {orden.pago.metodo} · {formatDate(orden.pago.fecha)}
                </span>
              </div>
            ) : null}

            <section className="section enter enter-1">
              <div className="section-head">
                <h2 className="h2">Evidencia de diagnóstico</h2>
                <span className="mono-sm muted">1 foto · Registrado {orden.horaCreacion ? `${orden.horaCreacion} h` : 's/hora'}</span>
              </div>
              <div className="quote-image">
                <img src={diagnosticoImg} alt="Evidencia de diagnóstico 4x4" />
                <span className="caption">
                  <Wrench size={13} /> Diferencial Dana 30 · Cruceta
                </span>
              </div>
              <div className="card flat compact">
                <div className="row between">
                  <span className="mono-sm muted">{orden.bahia || 'Bahía 1'}</span>
                  <span className="mono-sm muted">{orden.vehiculo.vin ? `VIN ${orden.vehiculo.vin}` : orden.vehiculo.placa}</span>
                </div>
                <p className="body-sm">
                  {orden.evidenciaTexto || orden.diagnostico || 'El asesor técnico documentó el diagnóstico del vehículo para respaldar esta cotización.'}
                </p>
              </div>
            </section>

            <section className="section enter enter-2">
              <div className="section-head">
                <h2 className="h2">Desglose de conceptos</h2>
                <span className="label muted">IVA incluido</span>
              </div>
              <div className="card">
                {(orden.conceptos || []).map((c) => {
                  const activo = seleccionados.includes(c.id);
                  return (
                    <div className="quote-line" key={c.id}>
                      <button
                        type="button"
                        className={`quote-check ${activo ? 'checked' : ''}`}
                        aria-label={`${activo ? 'Quitar' : 'Incluir'} ${c.descripcion}`}
                        onClick={() => toggleConcepto(c)}
                        disabled={c.requerido}
                        title={c.requerido ? 'Concepto requerido' : 'Incluir o excluir concepto opcional'}
                      >
                        {activo ? <Check size={15} /> : null}
                      </button>
                      <div className="grow stack" style={{ gap: 2 }}>
                        <span className="title">{c.descripcion}</span>
                        <span className="body-sm muted">{c.detalle} · {c.requerido ? 'Requerido' : 'Opcional'}</span>
                      </div>
                      <span className="mono-md" style={{ fontWeight: 600 }}>{formatMoney(c.monto)}</span>
                    </div>
                  );
                })}
                {!orden.conceptos?.length ? (
                  <p className="body-sm muted">Todavía no hay conceptos capturados para esta cotización.</p>
                ) : (
                  <>
                    <hr className="divider" />
                    <div className="row between">
                      <span className="label muted">Total seleccionado</span>
                      <span className="mono-md" style={{ fontWeight: 600 }}>{formatMoney(totalSeleccionado)}</span>
                    </div>
                  </>
                )}
              </div>

              {accionError ? <ErrorBox message={accionError} /> : null}

              {!orden.pago ? (
                <button
                  type="button"
                  className="btn btn-primary btn-lg btn-block"
                  onClick={aprobar}
                  disabled={guardando || yaAprobada}
                >
                  <BadgeCheck size={18} />
                  {yaAprobada
                    ? 'Cotización aprobada'
                    : guardando
                      ? 'Autorizando…'
                      : `${isEmpleado ? 'Registrar aprobación del cliente' : 'Aprobar cotización'} (${formatMoney(totalSeleccionado)})`}
                </button>
              ) : null}

              {isEmpleado ? (
                <button type="button" className="btn btn-outline btn-block" onClick={() => navigate(`/proceso/${orden.id}`)}>
                  <LineChart size={16} /> Volver al proceso en bahía
                </button>
              ) : (
                <button type="button" className="btn btn-ghost btn-block" onClick={() => navigate(`/proceso/${orden.id}`)}>
                  <Clock size={16} /> Volver al proceso en bahía
                </button>
              )}
            </section>
          </>
        ) : null}
      </main>
    </div>
  );
}
