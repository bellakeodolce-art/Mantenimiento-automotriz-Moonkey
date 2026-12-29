import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Car,
  CheckCircle2,
  Copy,
  MessageCircle,
  QrCode,
  Send,
  Smartphone,
} from 'lucide-react';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { Badge, ErrorBox, Loading } from '../components/ui.jsx';
import { formatKm, vehiculoCorto } from '../utils.js';

const MODELOS = [
  'Cherokee XJ 4x4',
  'Wrangler Rubicon',
  'Gladiator Mojave',
  'Grand Cherokee L',
  'Wagoneer',
  'Compass',
  'Renegade',
];

const inicial = {
  vin: '',
  modelo: '',
  anio: '',
  color: '',
  placa: '',
  kilometraje: '',
  especificacionAceite: '',
  nombreDueno: '',
  telefono: '',
  correo: '',
  canalEnvio: 'WhatsApp',
  bahia: 'Bahía 1',
  descripcionTrabajo: '',
  totalEstimado: '',
};

export default function RegisterVehicle() {
  const navigate = useNavigate();
  const { perfil } = useAuth();
  const vinRef = useRef(null);
  const [form, setForm] = useState(inicial);
  const [vehiculos, setVehiculos] = useState([]);
  const [activas, setActivas] = useState([]);
  const [resultado, setResultado] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const [formError, setFormError] = useState('');
  const [copiado, setCopiado] = useState(false);

  const cargarLista = useCallback(async () => {
    try {
      const [lista, ordenes] = await Promise.all([
        api('/vehiculos'),
        api('/taller/ordenes?activas=true'),
      ]);
      setVehiculos(lista || []);
      setActivas(ordenes || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    cargarLista();
  }, [cargarLista]);

  const actualizar = (campo, valor) => setForm((f) => ({ ...f, [campo]: valor }));

  const copiarCodigo = async () => {
    if (!resultado?.codigoGenerado) return;
    try {
      await navigator.clipboard.writeText(resultado.codigoGenerado);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 1800);
    } catch {
      setCopiado(false);
    }
  };

  const registrar = async (e) => {
    e.preventDefault();
    setFormError('');
    if (!form.modelo.trim() || !form.anio || !form.placa.trim() || !form.nombreDueno.trim() || !form.telefono.trim() || !form.descripcionTrabajo.trim()) {
      setFormError('Completa modelo, año, placas, datos del dueño y la descripción del trabajo.');
      return;
    }
    setGuardando(true);
    try {
      const data = await api('/vehiculos/alta-taller', {
        method: 'POST',
        body: {
          marca: 'Jeep',
          modelo: form.modelo.trim(),
          anio: Number(form.anio),
          color: form.color.trim(),
          placa: form.placa.trim().toUpperCase(),
          vin: form.vin.trim().toUpperCase(),
          kilometraje: form.kilometraje === '' ? 0 : Number(form.kilometraje),
          especificacionAceite: form.especificacionAceite.trim(),
          nombreDueno: form.nombreDueno.trim(),
          telefono: form.telefono.trim(),
          correo: form.correo.trim(),
          canalEnvio: form.canalEnvio,
          bahia: form.bahia,
          descripcionTrabajo: form.descripcionTrabajo.trim(),
          totalEstimado: form.totalEstimado === '' ? 0 : Number(form.totalEstimado),
          empleadoId: perfil?.id,
        },
      });
      setResultado(data);
      setForm({ ...inicial, canalEnvio: form.canalEnvio, bahia: form.bahia });
      await cargarLista();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setFormError(err.message);
    } finally {
      setGuardando(false);
    }
  };

  const activaPorVehiculo = new Map();
  activas.forEach((o) => activaPorVehiculo.set(o.vehiculo.id, o));

  return (
    <div className="app-shell no-nav">
      <header className="top-header plain">
        <div className="header-row">
          <div className="brand">
            <button type="button" className="icon-btn sm" aria-label="Volver" onClick={() => navigate('/asesor/vehiculos')}>
              <ArrowLeft size={16} />
            </button>
            <div>
              <p className="brand-title small">Registrar vehículo</p>
              <p className="brand-sub">Alta por Mecánico / Asesor · SQL Server</p>
            </div>
          </div>
          <button type="button" className="icon-btn" aria-label="Escanear VIN" title="Escanear código VIN" onClick={() => vinRef.current?.focus()}>
            <QrCode size={19} />
          </button>
        </div>
      </header>

      <main className="main">
        {cargando && !vehiculos.length ? (
          <Loading label="Preparando alta de vehículo…" />
        ) : (
          <>
            {resultado ? (
              <article className="card enter" style={{ borderColor: 'var(--tertiary)', boxShadow: 'var(--md, 0 10px 24px -10px rgba(34,79,57,0.35))' }}>
                <div className="row top">
                  <div className="brand-icon tertiary" aria-hidden="true">
                    <CheckCircle2 size={19} />
                  </div>
                  <div className="stack grow" style={{ gap: 2 }}>
                    <span className="label muted">Código generado para el cliente</span>
                    <h2 className="h2">Auto registrado · {resultado.folioOrden}</h2>
                  </div>
                </div>
                <div className="row between" style={{ background: 'var(--surface-low)', border: '1px dashed var(--tertiary)', borderRadius: 12, padding: '14px 12px' }}>
                  <span className="mono" style={{ fontSize: 26, fontWeight: 600, letterSpacing: 1, color: 'var(--tertiary)' }}>{resultado.codigoGenerado}</span>
                  <button type="button" className="btn btn-outline btn-sm" onClick={copiarCodigo}>
                    <Copy size={14} /> {copiado ? 'Copiado' : 'Copiar'}
                  </button>
                </div>
                <p className="body-sm muted">
                  Enviado por <strong>{resultado.canalEnvio}</strong> al <span className="mono">{resultado.telefonoDestino}</span>. Con este código{' '}
                  <strong>{String(resultado.clienteNombre || '').split(' ')[0]}</strong> podrá registrarse y ver el proceso de su{' '}
                  {vehiculoCorto(resultado.vehiculo)}.
                </p>
                <div className="grid-2">
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => navigate(`/proceso/${resultado.orden.id}`)}>
                    Ver proceso
                  </button>
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => navigate(`/cotizacion/${resultado.orden.id}`)}>
                    Ver cotización
                  </button>
                </div>
              </article>
            ) : null}

            <section className="section enter">
              <article className="card flat compact" style={{ borderStyle: 'dashed' }}>
                <div className="row between">
                  <div className="row top">
                    <div className="brand-icon outline" style={{ width: 38, height: 38, flexBasis: 38 }}>
                      <QrCode size={18} />
                    </div>
                    <div className="stack" style={{ gap: 1 }}>
                      <span className="title">Escanear código VIN</span>
                      <span className="body-sm muted">Completa modelo y año</span>
                    </div>
                  </div>
                  <span className="badge outline mono">17 caracteres</span>
                </div>
                <label className="field">
                  <span className="field-label">Número de serie (VIN)</span>
                  <div className="row">
                    <input
                      ref={vinRef}
                      className="input mono grow"
                      value={form.vin}
                      onChange={(e) => actualizar('vin', e.target.value.toUpperCase())}
                      placeholder="1J4FJ68S9NL214890"
                      maxLength={30}
                    />
                    <button type="button" className="btn btn-outline btn-sm" onClick={() => vinRef.current?.focus()}>
                      Escanear
                    </button>
                  </div>
                </label>
              </article>

              <form className="stack md" onSubmit={registrar} noValidate>
                <div className="card">
                  <div className="row between">
                    <h2 className="h2">Datos del vehículo</h2>
                    <Badge tone="neutral">Jeep</Badge>
                  </div>
                  <div className="grid-2">
                    <label className="field" style={{ gridColumn: '1 / -1' }}>
                      <span className="field-label">Modelo Jeep</span>
                      <input
                        className="input"
                        list="modelos-jeep"
                        value={form.modelo}
                        onChange={(e) => actualizar('modelo', e.target.value)}
                        placeholder="Cherokee XJ 4x4"
                      />
                      <datalist id="modelos-jeep">
                        {MODELOS.map((m) => (
                          <option key={m} value={m} />
                        ))}
                      </datalist>
                    </label>
                    <label className="field">
                      <span className="field-label">Año</span>
                      <input className="input mono" type="number" inputMode="numeric" value={form.anio} onChange={(e) => actualizar('anio', e.target.value)} placeholder="1992" />
                    </label>
                    <label className="field">
                      <span className="field-label">Color</span>
                      <input className="input" value={form.color} onChange={(e) => actualizar('color', e.target.value)} placeholder="Rojo Burdeos" />
                    </label>
                    <label className="field">
                      <span className="field-label">Placas</span>
                      <input className="input mono" value={form.placa} onChange={(e) => actualizar('placa', e.target.value)} placeholder="XJ-92-4X4" />
                    </label>
                    <label className="field">
                      <span className="field-label">Kilometraje de ingreso</span>
                      <input className="input mono" type="number" inputMode="numeric" value={form.kilometraje} onChange={(e) => actualizar('kilometraje', e.target.value)} placeholder="148200" />
                    </label>
                    <label className="field" style={{ gridColumn: '1 / -1' }}>
                      <span className="field-label">Especificación de aceite</span>
                      <input className="input" value={form.especificacionAceite} onChange={(e) => actualizar('especificacionAceite', e.target.value)} placeholder="10W-40 Alto Kilometraje" />
                    </label>
                  </div>
                </div>

                <div className="card">
                  <div className="stack" style={{ gap: 3 }}>
                    <h2 className="h2">Datos del dueño</h2>
                    <p className="body-sm muted">Enviaremos un código único para que el cliente active la app y vea el proceso de su auto.</p>
                  </div>
                  <label className="field">
                    <span className="field-label">Nombre del dueño</span>
                    <input className="input" value={form.nombreDueno} onChange={(e) => actualizar('nombreDueno', e.target.value)} placeholder="Roberto Vega Morales" />
                  </label>
                  <label className="field">
                    <span className="field-label">Teléfono del dueño (WhatsApp / SMS)</span>
                    <input className="input mono" value={form.telefono} onChange={(e) => actualizar('telefono', e.target.value)} placeholder="+52 55 4189 2210" inputMode="tel" />
                  </label>
                  <label className="field">
                    <span className="field-label">Correo (opcional)</span>
                    <input className="input" type="email" value={form.correo} onChange={(e) => actualizar('correo', e.target.value)} placeholder="cliente@correo.mx" autoCapitalize="none" />
                  </label>
                  <div className="field">
                    <span className="field-label">Enviar código de acceso por</span>
                    <div className="role-pill" role="tablist" aria-label="Canal de envío">
                      <button type="button" role="tab" aria-selected={form.canalEnvio === 'WhatsApp'} className={`role-tab ${form.canalEnvio === 'WhatsApp' ? 'active' : ''}`} onClick={() => actualizar('canalEnvio', 'WhatsApp')}>
                        <MessageCircle size={13} style={{ verticalAlign: '-2px', marginRight: 4 }} /> WhatsApp
                      </button>
                      <button type="button" role="tab" aria-selected={form.canalEnvio === 'SMS'} className={`role-tab ${form.canalEnvio === 'SMS' ? 'active' : ''}`} onClick={() => actualizar('canalEnvio', 'SMS')}>
                        <Smartphone size={13} style={{ verticalAlign: '-2px', marginRight: 4 }} /> SMS (Texto)
                      </button>
                    </div>
                  </div>
                </div>

                <div className="card">
                  <div className="stack" style={{ gap: 3 }}>
                    <h2 className="h2">Orden de servicio inicial</h2>
                    <p className="body-sm muted">Se crea la orden en bahía con etapas e inspección 4x4 predeterminadas.</p>
                  </div>
                  <div className="grid-2">
                    <label className="field">
                      <span className="field-label">Bahía</span>
                      <select className="select" value={form.bahia} onChange={(e) => actualizar('bahia', e.target.value)}>
                        <option>Bahía 1</option>
                        <option>Bahía 2</option>
                        <option>Bahía 3</option>
                        <option>Bahía 4</option>
                      </select>
                    </label>
                    <label className="field">
                      <span className="field-label">Total estimado (MXN)</span>
                      <input className="input mono" type="number" inputMode="decimal" value={form.totalEstimado} onChange={(e) => actualizar('totalEstimado', e.target.value)} placeholder="2400" />
                    </label>
                  </div>
                  <label className="field">
                    <span className="field-label">Descripción del trabajo</span>
                    <textarea className="textarea" value={form.descripcionTrabajo} onChange={(e) => actualizar('descripcionTrabajo', e.target.value)} placeholder="Servicio de diferenciales 4x4 y revisión de winch" />
                  </label>
                </div>

                {formError ? <ErrorBox message={formError} /> : null}

                <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={guardando}>
                  <Send size={17} /> {guardando ? 'Registrando y generando código…' : 'Registrar auto y enviar código'}
                </button>
              </form>
            </section>

            <section className="section enter enter-1">
              <div className="section-head">
                <h2 className="h2">Vehículos registrados ({vehiculos.length})</h2>
                <button type="button" className="link" onClick={() => navigate('/asesor/vehiculos')}>Ver todos</button>
              </div>
              <div className="stack">
                {vehiculos.slice(0, 4).map((v) => {
                  const activa = activaPorVehiculo.get(v.id);
                  return (
                    <article className="card compact" key={v.id}>
                      <div className="row top between">
                        <div className="row top grow">
                          <div style={{ width: 38, height: 38, borderRadius: 9, background: 'var(--surface-low)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--primary)', flexShrink: 0 }}>
                            <Car size={18} />
                          </div>
                          <div className="stack grow" style={{ gap: 1 }}>
                            <span className="title">{vehiculoCorto(v)}</span>
                            <span className="mono-sm muted">{v.placa} · {formatKm(v.kilometrajeActual)}</span>
                          </div>
                        </div>
                        {activa ? <Badge tone="success">En {activa.bahia}</Badge> : <Badge tone="neutral">Activo</Badge>}
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
