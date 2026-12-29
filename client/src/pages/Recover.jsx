import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Eye, EyeOff, KeyRound, Lock, Mail, Send, ShieldCheck } from 'lucide-react';
import { api } from '../api.js';
import { ErrorBox, SuccessBox } from '../components/ui.jsx';

export default function Recover() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [role, setRole] = useState(searchParams.get('role') === 'empleado' ? 'empleado' : 'cliente');
  const [paso, setPaso] = useState(1);
  const [identificador, setIdentificador] = useState('');
  const [codigo, setCodigo] = useState('');
  const [password, setPassword] = useState('');
  const [confirmar, setConfirmar] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [codigoDemo, setCodigoDemo] = useState('');
  const [error, setError] = useState('');
  const [exito, setExito] = useState('');
  const [cargando, setCargando] = useState(false);

  const cambiarRol = (nuevo) => {
    setRole(nuevo);
    setPaso(1);
    setError('');
    setExito('');
    setCodigoDemo('');
  };

  const enviarCodigo = async (e) => {
    e?.preventDefault();
    setError('');
    if (!identificador.trim()) {
      setError(role === 'empleado' ? 'Ingresa tu ID de empleado.' : 'Ingresa tu correo o teléfono registrado.');
      return;
    }
    setCargando(true);
    try {
      const data = await api('/auth/recuperar', {
        method: 'POST',
        body: { role, identificador: identificador.trim() },
      });
      setCodigoDemo(data.codigoDemo || '');
      setPaso(2);
      setExito(data.mensaje || 'Enviamos un código de verificación de 6 dígitos.');
    } catch (err) {
      setError(err.message);
    } finally {
      setCargando(false);
    }
  };

  const confirmarCambio = async (e) => {
    e.preventDefault();
    setError('');
    if (!codigo.trim()) {
      setError('Ingresa el código de 6 dígitos.');
      return;
    }
    if (password.length < 6) {
      setError('La nueva contraseña debe tener al menos 6 caracteres.');
      return;
    }
    if (password !== confirmar) {
      setError('Las contraseñas no coinciden.');
      return;
    }
    setCargando(true);
    try {
      const data = await api('/auth/recuperar/confirmar', {
        method: 'POST',
        body: { role, identificador: identificador.trim(), codigo: codigo.trim(), password },
      });
      setExito(data.mensaje || 'Contraseña actualizada correctamente.');
      setPaso(3);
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
            <button type="button" className="icon-btn sm" aria-label="Volver al inicio de sesión" onClick={() => navigate(`/login?role=${role}`)}>
              <ArrowLeft size={16} />
            </button>
            <div>
              <p className="brand-title small">Jeep Service</p>
              <p className="brand-sub">Recuperación de acceso</p>
            </div>
          </div>
          <span className="badge neutral">SQL Server Auth</span>
        </div>
      </header>

      <main className="main" style={{ paddingTop: 20 }}>
        <div className="stack" style={{ gap: 6 }}>
          <span className="badge outline" style={{ alignSelf: 'flex-start' }}>
            Paso {Math.min(paso, 2)} de 2
          </span>
          <h1 className="h1">Restablecer {role === 'empleado' ? 'PIN' : 'clave'}</h1>
          <p className="body-sm muted">
            {role === 'empleado'
              ? 'Confirma tu identidad de asesor para generar un nuevo PIN de acceso.'
              : 'Ingresa el correo o teléfono registrado con tu Cherokee XJ o Wrangler.'}
          </p>
        </div>

        <div className="role-pill" role="tablist" aria-label="Tipo de cuenta">
          <button type="button" role="tab" aria-selected={role === 'cliente'} className={`role-tab ${role === 'cliente' ? 'active' : ''}`} onClick={() => cambiarRol('cliente')}>
            Dueño Jeep
          </button>
          <button type="button" role="tab" aria-selected={role === 'empleado'} className={`role-tab ${role === 'empleado' ? 'active' : ''}`} onClick={() => cambiarRol('empleado')}>
            Empleado / Asesor
          </button>
        </div>

        {paso === 1 ? (
          <form className="card" onSubmit={enviarCodigo}>
            <div className="stack" style={{ gap: 4 }}>
              <h2 className="h3">Verificar identidad</h2>
              <p className="body-sm muted">
                {role === 'empleado'
                  ? 'Autorización de Jefe de Bahía · ingresa tu ID de empleado.'
                  : 'Recibirás un código de verificación en el canal registrado.'}
              </p>
            </div>
            <label className="field">
              <span className="field-label">{role === 'empleado' ? 'ID de Empleado' : 'Correo o teléfono'}</span>
              <span className="input-wrap">
                {role === 'empleado' ? <KeyRound size={17} /> : <Mail size={17} />}
                <input
                  className={`input ${role === 'empleado' ? 'mono' : ''}`}
                  value={identificador}
                  onChange={(e) => setIdentificador(e.target.value)}
                  placeholder={role === 'empleado' ? 'EMP-042' : 'roberto.vega@correo.mx o +52 55 4189 2210'}
                  autoCapitalize="none"
                />
              </span>
            </label>
            {error ? <ErrorBox message={error} /> : null}
            <button type="submit" className="btn btn-primary btn-block" disabled={cargando}>
              <Send size={16} /> {cargando ? 'Enviando…' : 'Enviar código de verificación'}
            </button>
          </form>
        ) : null}

        {paso === 2 ? (
          <form className="card" onSubmit={confirmarCambio}>
            {exito ? <SuccessBox title={exito}>{codigoDemo ? 'Código demo generado para pruebas locales.' : 'Revisa tu correo o mensajes.'}</SuccessBox> : null}
            {codigoDemo ? (
              <div className="demo-box">
                <div className="row between">
                  <span className="label muted">Código demo</span>
                  <span className="mono-md text-primary">{codigoDemo}</span>
                </div>
                <span className="small muted">Usa este código para completar el cambio en el entorno local.</span>
              </div>
            ) : null}
            <div className="stack" style={{ gap: 4 }}>
              <h2 className="h3">Nueva contraseña</h2>
              <p className="body-sm muted">
                Ingresa el código de 6 dígitos enviado a <strong>{identificador}</strong> y define tu nueva clave.
              </p>
            </div>
            <label className="field">
              <span className="field-label">Código de 6 dígitos</span>
              <input
                className="input mono"
                inputMode="numeric"
                maxLength={6}
                value={codigo}
                onChange={(e) => setCodigo(e.target.value.replace(/\D/g, ''))}
                placeholder="000000"
              />
            </label>
            <label className="field">
              <span className="field-label">Nueva contraseña</span>
              <span className="input-wrap">
                <Lock size={17} />
                <input
                  className="input"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Mínimo 6 caracteres"
                  style={{ paddingRight: 42 }}
                />
                <button type="button" className="btn-icon-right" aria-label="Mostrar u ocultar contraseña" onClick={() => setShowPassword((v) => !v)}>
                  {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </span>
            </label>
            <label className="field">
              <span className="field-label">Confirmar contraseña</span>
              <span className="input-wrap">
                <Lock size={17} />
                <input
                  className="input"
                  type={showPassword ? 'text' : 'password'}
                  value={confirmar}
                  onChange={(e) => setConfirmar(e.target.value)}
                  placeholder="Repite la contraseña"
                />
              </span>
            </label>
            {error ? <ErrorBox message={error} /> : null}
            <button type="submit" className="btn btn-primary btn-block" disabled={cargando}>
              <ShieldCheck size={16} /> {cargando ? 'Guardando…' : 'Guardar y volver al acceso'}
            </button>
            <button type="button" className="btn btn-ghost btn-block btn-sm" onClick={() => { setPaso(1); setError(''); setExito(''); }}>
              Corregir datos o reenviar código
            </button>
          </form>
        ) : null}

        {paso === 3 ? (
          <div className="card">
            <SuccessBox title="Contraseña actualizada">Ya puedes iniciar sesión con tu nueva contraseña.</SuccessBox>
            <button type="button" className="btn btn-primary btn-block" onClick={() => navigate(`/login?role=${role}`)}>
              Iniciar sesión
            </button>
          </div>
        ) : null}

        <p className="small muted" style={{ textAlign: 'center' }}>
          ¿Recordaste tu clave?{' '}
          <Link to={`/login?role=${role}`} className="link">
            Iniciar sesión
          </Link>
        </p>
      </main>
    </div>
  );
}
