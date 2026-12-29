import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle2, ReceiptText, Wallet, X } from 'lucide-react';
import { api } from '../api.js';
import { AdvisorLayout } from '../components/layouts.jsx';
import { Badge, ErrorBox, Loading } from '../components/ui.jsx';
import { formatDate, formatMoney, formatNumber, vehiculoCorto } from '../utils.js';

const METODOS = ['Efectivo', 'Transferencia', 'Tarjeta'];

export default function Billing() {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [cuentaCobro, setCuentaCobro] = useState(null);
  const [monto, setMonto] = useState('');
  const [metodo, setMetodo] = useState('Efectivo');
  const [pagando, setPagando] = useState(false);
  const [pagoError, setPagoError] = useState('');
  const [pagoExitoso, setPagoExitoso] = useState(null);
  const modalRef = useRef(null);
  const origenFocoRef = useRef(null);
  const pagandoRef = useRef(false);

  pagandoRef.current = pagando;

  const cargar = useCallback(async (silencioso = false) => {
    if (!silencioso) setCargando(true);
    setError('');
    try {
      const res = await api('/taller/cobros');
      setData(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    cargar();
  }, [cargar]);

  useEffect(() => {
    if (!cuentaCobro) return undefined;
    const sheet = modalRef.current;
    const overflowPrevio = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const enfocables = () => Array.from(
      sheet?.querySelectorAll('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [href], [tabindex]:not([tabindex="-1"])') || []
    ).filter((el) => el.offsetParent !== null);

    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (!pagandoRef.current) {
          setCuentaCobro(null);
          setPagoError('');
        }
        return;
      }
      if (e.key !== 'Tab') return;
      const items = enfocables();
      if (!items.length) {
        e.preventDefault();
        return;
      }
      const primero = items[0];
      const ultimo = items[items.length - 1];
      if (e.shiftKey && document.activeElement === primero) {
        e.preventDefault();
        ultimo.focus();
      } else if (!e.shiftKey && document.activeElement === ultimo) {
        e.preventDefault();
        primero.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = overflowPrevio;
      const origen = origenFocoRef.current;
      origenFocoRef.current = null;
      if (origen && origen.isConnected && typeof origen.focus === 'function') origen.focus();
    };
  }, [cuentaCobro]);

  const pagadaHoy = useMemo(() => {
    if (!data) return null;
    return (data.cuentas || []).find((c) => c.pago && c.pago.fecha === String(data.fecha || '').slice(0, 10)) || null;
  }, [data]);

  const abrirCobro = (cuenta) => {
    origenFocoRef.current = document.activeElement;
    setCuentaCobro(cuenta);
    setMonto(String(cuenta.totalEstimado ?? ''));
    setMetodo('Efectivo');
    setPagoError('');
  };

  const cerrarCobro = () => {
    if (pagando) return;
    setCuentaCobro(null);
    setPagoError('');
  };

  const confirmarPago = async (e) => {
    e.preventDefault();
    const valor = Number(monto);
    if (!valor || valor <= 0) {
      setPagoError('Ingresa un monto válido mayor a cero.');
      return;
    }
    setPagando(true);
    setPagoError('');
    try {
      const actualizada = await api(`/taller/ordenes/${cuentaCobro.id}/pago`, {
        method: 'POST',
        body: { monto: valor, metodo },
      });
      setPagoExitoso({
        folio: cuentaCobro.folio,
        cliente: cuentaCobro.vehiculo?.clienteNombre || 'Cliente',
        pagoFolio: actualizada?.pago?.folio || '—',
        monto: valor,
        metodo,
        hora: actualizada?.pago?.hora || '',
      });
      setCuentaCobro(null);
      await cargar(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setPagoError(err.message);
    } finally {
      setPagando(false);
    }
  };

  const toast = pagoExitoso || (pagadaHoy
    ? {
        folio: pagadaHoy.folio,
        cliente: pagadaHoy.vehiculo?.clienteNombre || 'Cliente',
        pagoFolio: pagadaHoy.pago.folio,
        monto: pagadaHoy.pago.monto,
        metodo: pagadaHoy.pago.metodo,
        hora: pagadaHoy.pago.hora,
      }
    : null);

  return (
    <AdvisorLayout title="Jeep Agencia · Cobros">
      {cargando && !data ? (
        <Loading label="Consultando caja y cuentas del día…" />
      ) : error && !data ? (
        <ErrorBox message={error} onRetry={() => cargar()} />
      ) : (
        <>
          {toast ? (
            <section className="section enter" style={{ paddingBottom: 0 }}>
              <div className="toast">
                <CheckCircle2 size={18} />
                <div className="grow">
                  <p className="toast-title">Pago registrado en SQL Server · Recibo enviado</p>
                  <p className="toast-sub">
                    Recibo {toast.pagoFolio} por {formatMoney(toast.monto)} ({toast.metodo}) de {toast.folio}. Comprobante digital enviado por WhatsApp a {toast.cliente}.
                  </p>
                </div>
              </div>
            </section>
          ) : null}

          {error ? <div style={{ padding: '12px 16px 0' }}><ErrorBox message={error} onRetry={() => cargar()} /></div> : null}

          <section className="section enter">
            <div className="section-head">
              <div className="stack" style={{ gap: 2 }}>
                <span className="label muted">Caja · {formatDate(data.fecha)}</span>
                <h1 className="h1">Cobros y recibos</h1>
              </div>
              <span className="badge numeric">{data.cuentas.length} cuentas</span>
            </div>

            <article className="obsidian-hero">
              <div className="row between">
                <span className="kpi-label">Cobrado hoy</span>
                <span className="mono-sm muted">SQL Server · {data.recibosHoy} recibos</span>
              </div>
              <p className="money-xl">
                ${formatNumber(data.cobradoHoy)} <span className="currency">MXN</span>
              </p>
              <div>
                <div className="progress-track hero-progress">
                  <div className="progress-bar" style={{ width: `${Math.max(3, data.porcentajeMeta)}%` }} />
                </div>
                <div className="row between" style={{ marginTop: 6 }}>
                  <span className="mono-sm muted">Meta diaria: {data.porcentajeMeta}% cobrado</span>
                  <span className="mono-sm muted">{formatMoney(data.metaDiaria)}</span>
                </div>
              </div>
            </article>

            <div className="grid-2">
              <article className="card compact">
                <span className="kpi-label muted">Por cobrar</span>
                <p className="money-lg" style={{ color: 'var(--error)' }}>{formatMoney(data.porCobrar)}</p>
                <span className="body-sm muted">Órdenes listas para pago</span>
              </article>
              <article className="card compact">
                <span className="kpi-label muted">Recibos emitidos</span>
                <p className="money-lg">{data.recibosHoy} <span style={{ fontFamily: 'var(--font-sans)', fontSize: 12, color: 'var(--on-surface-variant)' }}>hoy</span></p>
                <span className="body-sm muted">Pagos confirmados</span>
              </article>
            </div>
          </section>

          <section className="section enter enter-1">
            <div className="section-head">
              <div className="stack" style={{ gap: 2 }}>
                <h2 className="h2">Cuentas del día</h2>
                <span className="body-sm muted">Órdenes de servicio en bahía y cerradas</span>
              </div>
              <button type="button" className="link" onClick={() => cargar(true)}>Actualizar</button>
            </div>

            <div className="stack md">
              {data.cuentas.map((c) => {
                const cliente = c.vehiculo?.clienteNombre || 'Cliente';
                const auto = `${c.vehiculo?.marca || ''} ${vehiculoCorto(c.vehiculo)}`.trim();
                const accent = c.estadoCobro === 'Por cobrar' ? 'error' : c.estadoCobro === 'Cotización' ? 'warning' : 'neutral';
                const tone = c.estadoCobro === 'Por cobrar' ? 'error' : c.estadoCobro === 'Cotización' ? 'warning' : 'success';
                return (
                  <article className={`card card-action ${accent}`} key={c.id}>
                    <div className="row top between">
                      <div className="stack grow" style={{ gap: 2 }}>
                        <span className="mono-sm muted">{c.folio} · {c.bahia || 'Bahía'} · {auto}</span>
                        <h3 className="title-lg">{cliente}</h3>
                      </div>
                      <Badge tone={tone}>{c.estadoCobro}</Badge>
                    </div>
                    <p className="body-sm muted">{c.descripcionTrabajo}</p>
                    <hr className="divider" />
                    <div className="row between">
                      <div className="stack" style={{ gap: 0 }}>
                        <span className="mono-sm muted">Total</span>
                        <span className="money-lg" style={{ color: c.estadoCobro === 'Pagado' ? 'var(--tertiary)' : 'var(--on-surface)' }}>{formatMoney(c.totalEstimado)}</span>
                      </div>
                      {c.estadoCobro === 'Por cobrar' ? (
                        <button type="button" className="btn btn-primary btn-sm" onClick={() => abrirCobro(c)}>
                          <Wallet size={14} /> Registrar pago
                        </button>
                      ) : c.estadoCobro === 'Cotización' ? (
                        <button type="button" className="btn btn-outline btn-sm" onClick={() => navigate(`/cotizacion/${c.id}`)}>
                          <ReceiptText size={14} /> Ver cotización
                        </button>
                      ) : (
                        <div className="stack" style={{ gap: 3, alignItems: 'flex-end' }}>
                          <span className="mono-sm muted">Folio #{c.pago?.folio} · {c.pago?.hora || ''}</span>
                          <button type="button" className="btn btn-outline btn-sm" onClick={() => navigate(`/proceso/${c.id}`)}>
                            Ver proceso
                          </button>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
              {!data.cuentas.length ? (
                <div className="card flat compact">
                  <p className="body-sm muted">No hay cuentas registradas todavía.</p>
                </div>
              ) : null}
            </div>
          </section>

          {cuentaCobro ? (
            <div
              className="modal-backdrop"
              role="dialog"
              aria-modal="true"
              aria-label={`Registrar pago ${cuentaCobro.folio}`}
              onClick={(e) => {
                if (e.target === e.currentTarget) cerrarCobro();
              }}
            >
              <form className="modal-sheet" onSubmit={confirmarPago} noValidate ref={modalRef}>
                <div className="row between top">
                  <div className="stack" style={{ gap: 2 }}>
                    <span className="label muted">Registrar pago · {cuentaCobro.folio}</span>
                    <h2 className="h2">{cuentaCobro.vehiculo?.clienteNombre || 'Cliente'}</h2>
                    <span className="body-sm muted">
                      {vehiculoCorto(cuentaCobro.vehiculo)} · {cuentaCobro.descripcionTrabajo}
                    </span>
                  </div>
                  <button type="button" className="icon-btn sm plain" aria-label="Cerrar" onClick={cerrarCobro} disabled={pagando}>
                    <X size={17} />
                  </button>
                </div>

                <label className="field">
                  <span className="field-label">Monto a cobrar (MXN)</span>
                  <input
                    className="input mono"
                    type="number"
                    inputMode="decimal"
                    min="0.01"
                    step="0.01"
                    value={monto}
                    onChange={(e) => setMonto(e.target.value)}
                    autoFocus
                  />
                </label>
                <label className="field">
                  <span className="field-label">Método de pago</span>
                  <select className="select" value={metodo} onChange={(e) => setMetodo(e.target.value)}>
                    {METODOS.map((m) => (
                      <option key={m}>{m}</option>
                    ))}
                  </select>
                </label>

                <p className="body-sm muted">
                  Se registrará el pago en SQL Server, se emitirá un recibo digital y la orden pasará a <strong>Pagado</strong>. Se enviará el comprobante por WhatsApp al cliente.
                </p>

                {pagoError ? <ErrorBox message={pagoError} /> : null}

                <div className="grid-2">
                  <button type="button" className="btn btn-outline" onClick={cerrarCobro} disabled={pagando}>
                    Cancelar
                  </button>
                  <button type="submit" className="btn btn-primary" disabled={pagando}>
                    {pagando ? 'Registrando…' : 'Confirmar pago'}
                  </button>
                </div>
              </form>
            </div>
          ) : null}
        </>
      )}
    </AdvisorLayout>
  );
}
