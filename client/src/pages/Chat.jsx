import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Headset,
  ReceiptText,
  Send,
  Car,
} from 'lucide-react';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { ErrorBox, Loading } from '../components/ui.jsx';
import { formatDate, formatMoney, vehiculoCorto } from '../utils.js';

export default function Chat() {
  const { ordenId } = useParams();
  const navigate = useNavigate();
  const { perfil, isEmpleado } = useAuth();
  const [orden, setOrden] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [envioError, setEnvioError] = useState('');
  const listaRef = useRef(null);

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

  useEffect(() => {
    if (listaRef.current) {
      listaRef.current.scrollTop = listaRef.current.scrollHeight;
    }
  }, [orden?.mensajes?.length]);

  const enviar = async (e, textoRapido) => {
    e?.preventDefault();
    const contenido = (textoRapido ?? texto).trim();
    if (!contenido || enviando) return;
    setEnviando(true);
    setEnvioError('');
    try {
      const mensaje = await api(`/taller/ordenes/${ordenId}/mensajes`, {
        method: 'POST',
        body: { texto: contenido, emisor: isEmpleado ? 'asesor' : 'cliente' },
      });
      setOrden((prev) => ({ ...prev, mensajes: [...(prev?.mensajes || []), mensaje] }));
      setTexto('');
    } catch (err) {
      setEnvioError(err.message);
    } finally {
      setEnviando(false);
    }
  };

  const asesorNombre = orden?.asesor?.nombre || 'Carlos Méndez';
  const primerNombreAsesor = asesorNombre.split(' ')[0];
  const clienteNombre = orden?.vehiculo?.clienteNombre || perfil?.nombre || 'Cliente';
  const primerNombreCliente = clienteNombre.split(' ')[0];
  const fechaChat = orden?.fechaCreacion ? formatDate(orden.fechaCreacion) : '';
  const mostrarBotonCotizacion = orden && !orden.pago && orden.cotizacionEstado !== 'Aprobada';

  return (
    <div className="app-shell no-nav">
      <header className="top-header plain" style={{ position: 'sticky' }}>
        <div className="header-row">
          <div className="brand">
            <button type="button" className="icon-btn sm" aria-label="Volver" onClick={() => navigate(isEmpleado ? '/asesor' : `/proceso/${ordenId}`)}>
              <ArrowLeft size={16} />
            </button>
            <div className="brand-icon" aria-hidden="true" style={{ width: 34, height: 34, flexBasis: 34 }}>
              <Headset size={17} />
            </div>
            <div className="grow">
              <p className="brand-title small">{isEmpleado ? clienteNombre : asesorNombre}</p>
              <p className="brand-sub">{isEmpleado ? 'Cliente · En línea' : `Asesor · ${orden?.bahia || 'Bahía'} · En línea`}</p>
            </div>
          </div>
        </div>
      </header>

      <main className="main tight" style={{ paddingBottom: 8 }}>
        {cargando ? <Loading label="Abriendo conversación…" /> : error ? <ErrorBox message={error} onRetry={cargar} /> : orden ? (
          <>
            <div className="card flat compact" style={{ gap: 10 }}>
              <div className="row between">
                <div className="row">
                  <span className="badge primary mono">{orden.folio} · {orden.porcentajeAvance}% avance</span>
                </div>
                <button type="button" className="link" onClick={() => navigate(`/proceso/${orden.id}`)}>
                  Ver proceso
                </button>
              </div>
              <div className="row between">
                <div className="row grow">
                  <div style={{ width: 34, height: 34, borderRadius: 9, background: 'var(--surface-low)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--primary)', flexShrink: 0 }}>
                    <Car size={17} />
                  </div>
                  <div className="grow stack" style={{ gap: 1 }}>
                    <span className="title">{orden.vehiculo.marca} {vehiculoCorto(orden.vehiculo)}</span>
                    <span className="mono-sm muted">{orden.vehiculo.placa} · {orden.descripcionTrabajo}</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="row" style={{ gap: 8 }}>
              <hr className="divider grow" />
              <span className="mono-sm muted">Hoy · {fechaChat}</span>
              <hr className="divider grow" />
            </div>

            <div className="chat-messages" ref={listaRef}>
              {(orden.mensajes || []).map((m, idx) => {
                const deAsesor = m.emisor === 'asesor';
                const propia = isEmpleado ? deAsesor : !deAsesor;
                const nombre = deAsesor ? primerNombreAsesor : primerNombreCliente;
                const esBotonIndex = deAsesor && idx === 1;
                return (
                  <div key={m.id || `${m.emisor}-${idx}`} className="stack" style={{ gap: 6 }}>
                    <div className={`bubble-wrap ${deAsesor ? 'asesor' : 'cliente'}`}>
                      <div className="bubble">{m.texto}</div>
                      <span className="bubble-meta">
                        {propia && m.emisor !== (isEmpleado ? 'asesor' : 'cliente') ? nombre : m.emisor === (isEmpleado ? 'asesor' : 'cliente') ? 'Tú' : nombre} · {m.hora || ''}
                      </span>
                    </div>
                    {esBotonIndex && mostrarBotonCotizacion ? (
                      <button
                        type="button"
                        className="btn btn-outline btn-sm btn-block"
                        style={{ alignSelf: 'stretch' }}
                        onClick={() => navigate(`/cotizacion/${orden.id}`)}
                      >
                        <ReceiptText size={15} /> Revisar cotización ({formatMoney(orden.totalEstimado)})
                      </button>
                    ) : null}
                  </div>
                );
              })}
              {!(orden.mensajes || []).length ? (
                <div className="info-box">
                  <Headset size={16} style={{ flexShrink: 0, marginTop: 1 }} />
                  <span>Inicia la conversación con tu {isEmpleado ? 'cliente' : 'asesor'} sobre el servicio de este vehículo.</span>
                </div>
              ) : null}
            </div>

            {mostrarBotonCotizacion && (orden.mensajes || []).length !== 2 ? (
              <button
                type="button"
                className="btn btn-outline btn-sm btn-block"
                onClick={() => navigate(`/cotizacion/${orden.id}`)}
              >
                <ReceiptText size={15} /> Revisar cotización ({formatMoney(orden.totalEstimado)})
              </button>
            ) : null}

            <div className="quick-chips" aria-label="Respuestas rápidas">
              {[
                orden.pago ? 'Gracias por el servicio' : 'Ya aprobé la cotización',
                '¿Revisaron el winch?',
                'Paso a las 17:30',
              ].map((rp) => (
                <button key={rp} type="button" className="quick-chip" onClick={() => setTexto(rp)}>
                  {rp}
                </button>
              ))}
            </div>

            {envioError ? <ErrorBox message={envioError} /> : null}

            <form className="chat-composer" onSubmit={(e) => enviar(e)}>
              <input
                className="input grow"
                value={texto}
                onChange={(e) => setTexto(e.target.value)}
                placeholder={isEmpleado ? 'Escribe al cliente…' : 'Escribe a tu asesor…'}
                maxLength={500}
              />
              <button type="submit" className="btn btn-primary btn-icon" aria-label="Enviar mensaje" disabled={enviando || !texto.trim()}>
                <Send size={17} />
              </button>
            </form>
          </>
        ) : null}
      </main>
    </div>
  );
}
