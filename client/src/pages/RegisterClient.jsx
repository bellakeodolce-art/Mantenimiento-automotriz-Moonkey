import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Car,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Phone,
  ShieldCheck,
} from 'lucide-react';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { ErrorBox } from '../components/ui.jsx';
import { formatDate, formatKm, tonoOrden, vehiculoCorto } from '../utils.js';

export default function RegisterClient() {
  const navigate = useNavigate();
  const { login } = useAuth();
  const [codigo, setCodigo] = useState('');
  const [telefono, setTelefono] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(false);
  const [verificando, setVerificando] = useState(false);

  const usarDemo = () => {
    setCodigo('JEEP-8492');
    setTelefono('+52 55 4189 2210');
    setPreview(null);
    setError('');
  };

  const verificar = async (e) => {
    e?.preventDefault();
    setError('');
    if (!codigo.trim() || !telefono.trim()) {
      setError('Ingresa el código de invitación y el teléfono registrado.');
      return;
    }
    setVerificando(true);
    try {
      const data = await api('/auth/activar/preview', {
        method: 'POST',
        body: { codigo: codigo.trim(), telefono: telefono.trim() },
      });
      setPreview(data);
    } catch (err) {
      setPreview(null);
      setError(err.message);
    } finally {
      setVerificando(false);
    }
  };

  const registrar = async (e) => {
    e.preventDefault();
    setError('');
    if (!preview) {
      setError('Primero verifica tu código de invitación.');
      return;
    }
    if (password.length < 6) {
      setError('La contraseña debe tener al menos 6 caracteres.');
      return;
    }
    setCargando(true);
    try {
      const data = await api('/auth/activar', {
        method: 'POST',
        body: { codigo: codigo.trim(), telefono: telefono.trim(), password },
      });
      login(data);
      navigate(preview.orden?.id ? `/proceso/${preview.orden.id}` : '/inicio', { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setCargando(false);
    }
  };

  return (
    <div className="app-shell no-nav">
      <header className="top-header plain">
        <div className="header-row">
          <div className="brand">
            <button type="button" className="icon-btn sm" aria-label="Volver" onClick={() => navigate('/login')}>
              <ArrowLeft size={16} />
            </button>
            <div>
              <p className="brand-title small">Jeep Service</p>
              <p className="brand-sub">Alta en SQL Server · Cliente</p>
            </div>
          </div>
          <div className="brand-icon outline" aria-hidden="true">
            <BadgeCheck size={18} />
          </div>
        </div>
      </header>

      <main className="main" style={{ paddingTop: 20 }}>
        <div className="stack" style={{ gap: 6 }}>
          <h1 className="h1">Activar acceso</h1>
          <p className="body-sm muted">
            Ingresa el código que te envió tu mecánico por WhatsApp o SMS para vincular tu Jeep y ver el proceso en taller.
          </p>
        </div>

        <div className="demo-box">
          <div className="row between">
            <span className="label muted">Código demo de activación</span>
            <span className="mono-sm text-primary">JEEP-8492</span>
          </div>
          <div className="demo-row">
            <span className="mono-sm muted">+52 55 4189 2210 · Roberto Vega</span>
            <button type="button" className="btn btn-outline btn-sm" onClick={usarDemo}>
              Usar demo
            </button>
          </div>
        </div>

        {!preview ? (
          <form className="card" onSubmit={verificar}>
            <label className="field">
              <span className="field-label">Código de invitación (WhatsApp / SMS)</span>
              <input
                className="input mono"
                value={codigo}
                onChange={(e) => setCodigo(e.target.value.toUpperCase())}
                placeholder="JEEP-8492"
                autoCapitalize="characters"
              />
            </label>
            <label className="field">
              <span className="field-label">Teléfono registrado</span>
              <span className="input-wrap">
                <Phone size={17} />
                <input
                  className="input mono"
                  value={telefono}
                  onChange={(e) => setTelefono(e.target.value)}
                  placeholder="+52 55 4189 2210"
                  inputMode="tel"
                />
              </span>
            </label>
            {error ? <ErrorBox message={error} /> : null}
            <button type="submit" className="btn btn-primary btn-block" disabled={verificando}>
              <ShieldCheck size={16} /> {verificando ? 'Verificando código…' : 'Verificar código y ver vehículo'}
            </button>
          </form>
        ) : (
          <>
            <div className="card" style={{ borderColor: 'var(--tertiary)' }}>
              <div className="row between">
                <span className="label muted">Vehículo detectado</span>
                {preview.orden ? <span className={`badge ${tonoOrden(preview.orden.estadoGeneral)}`}>{preview.orden.estadoGeneral}</span> : <span className="badge success">Listo para activar</span>}
              </div>
              <div className="row top">
                <div className="icon-tile" style={{ width: 42, height: 42, flexBasis: 42, borderRadius: 10, background: 'var(--surface-low)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--primary)' }}>
                  <Car size={21} />
                </div>
                <div className="stack" style={{ gap: 2 }}>
                  <p className="title-lg">
                    {preview.vehiculo.marca} {vehiculoCorto(preview.vehiculo)}
                  </p>
                  <p className="mono-sm muted">
                    VIN {preview.vehiculo.vin || '—'} · {preview.vehiculo.color || 'Color no registrado'}
                  </p>
                  <p className="mono-sm muted">
                    Placa {preview.vehiculo.placa} · {formatKm(preview.vehiculo.kilometrajeActual)}
                  </p>
                </div>
              </div>
              {preview.orden ? (
                <div className="info-box">
                  <BadgeCheck size={17} style={{ flexShrink: 0, marginTop: 1 }} />
                  <span>
                    <strong>{preview.orden.folio} · {preview.orden.bahia} · {preview.orden.porcentajeAvance}%</strong>
                    <br />
                    {preview.orden.descripcionTrabajo}
                    {preview.orden.fechaCreacion ? ` · ${formatDate(preview.orden.fechaCreacion)}` : ''}
                  </span>
                </div>
              ) : null}
              <div className="row between">
                <span className="small muted">Dueño: {preview.cliente.nombre}</span>
                <button type="button" className="link" onClick={() => { setPreview(null); setError(''); }}>
                  Cambiar código
                </button>
              </div>
            </div>

            <form className="card" onSubmit={registrar}>
              <div className="stack" style={{ gap: 4 }}>
                <h2 className="h3">Crear tu contraseña</h2>
                <p className="body-sm muted">Con ella entrarás como Dueño Jeep y verás el proceso de tu vehículo.</p>
              </div>
              <label className="field">
                <span className="field-label">Contraseña</span>
                <span className="input-wrap">
                  <Lock size={17} />
                  <input
                    className="input"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Mínimo 6 caracteres"
                    autoComplete="new-password"
                    style={{ paddingRight: 42 }}
                  />
                  <button type="button" className="btn-icon-right" aria-label="Mostrar u ocultar contraseña" onClick={() => setShowPassword((v) => !v)}>
                    {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </span>
              </label>
              {error ? <ErrorBox message={error} /> : null}
              <button type="submit" className="btn btn-primary btn-block" disabled={cargando}>
                <CheckCircle2 size={16} /> {cargando ? 'Activando cuenta…' : 'Registrarme y ver proceso'}
                {!cargando ? <ArrowRight size={16} /> : null}
              </button>
            </form>
          </>
        )}

        <p className="small muted" style={{ textAlign: 'center' }}>
          ¿Ya tienes cuenta?{' '}
          <Link to="/login" className="link">
            Iniciar sesión
          </Link>
        </p>
      </main>
    </div>
  );
}
