import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  BadgeCheck,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mountain,
  ShieldCheck,
  Store,
  User,
  Wrench,
} from 'lucide-react';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { ErrorBox } from '../components/ui.jsx';
import heroImg from '../assets/hero-cherokee.jpg';

export default function Login() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { login } = useAuth();
  const initialRole = searchParams.get('role') === 'empleado' ? 'empleado' : 'cliente';
  const [role, setRole] = useState(initialRole);
  const [identificador, setIdentificador] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(false);

  const cambiarRol = (nuevo) => {
    setRole(nuevo);
    setError('');
    setIdentificador('');
    setPassword('');
  };

  const usarDemo = (tipo) => {
    setError('');
    if (tipo === 'cliente') {
      setRole('cliente');
      setIdentificador('roberto.vega@correo.mx');
      setPassword('jeep1234');
    } else {
      setRole('empleado');
      setIdentificador('EMP-042');
      setPassword('1234');
    }
  };

  const enviar = async (e) => {
    e.preventDefault();
    setError('');
    if (!identificador.trim() || !password) {
      setError(role === 'empleado' ? 'Ingresa tu ID de empleado y PIN.' : 'Ingresa tu correo, placa o teléfono y contraseña.');
      return;
    }
    setCargando(true);
    try {
      const data = await api('/auth/login', {
        method: 'POST',
        body: { role, identificador: identificador.trim(), password },
      });
      login(data);
      navigate(role === 'empleado' ? '/asesor' : '/inicio', { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setCargando(false);
    }
  };

  return (
    <div className="app-shell login-shell">
      <div className="login-hero" style={{ backgroundImage: `url(${heroImg})` }}>
        <div className="row between">
          <div className="brand">
            <div className="brand-icon" style={{ background: 'rgba(255,255,255,0.16)', border: '1px solid rgba(255,255,255,0.3)' }}>
              <Mountain size={18} />
            </div>
            <div>
              <p className="brand-title text-white">Jeep Service</p>
              <p className="login-tag">SQL Server · 4x4 Heritage</p>
            </div>
          </div>
          <span className="badge glass">Cherokee XJ 1992</span>
        </div>
        <div>
          <p className="login-brand">Tu Jeep,<br />en buenas manos.</p>
          <p className="small" style={{ color: 'rgba(255,255,255,0.82)', marginTop: 6 }}>
            Mantenimiento, refacciones y seguimiento de bahía en tiempo real.
          </p>
        </div>
      </div>

      <div className="login-body">
        <div className="role-pill" role="tablist" aria-label="Tipo de acceso">
          <button type="button" role="tab" aria-selected={role === 'cliente'} className={`role-tab ${role === 'cliente' ? 'active' : ''}`} onClick={() => cambiarRol('cliente')}>
            Dueño Jeep
          </button>
          <button type="button" role="tab" aria-selected={role === 'empleado'} className={`role-tab ${role === 'empleado' ? 'active' : ''}`} onClick={() => cambiarRol('empleado')}>
            Empleado / Asesor
          </button>
        </div>

        <div className="stack" style={{ gap: 4 }}>
          <h1 className="h1">{role === 'empleado' ? 'Acceso de Empleado' : 'Acceso de Propietario'}</h1>
          <p className="body-sm muted">
            {role === 'empleado'
              ? 'Ingresa con tu número de empleado para gestionar órdenes de servicio.'
              : 'Consulta tu garaje, cambios de aceite y gastos registrados.'}
          </p>
        </div>

        <form className="stack md" onSubmit={enviar} noValidate>
          <label className="field">
            <span className="field-label">{role === 'empleado' ? 'ID de Empleado' : 'Correo o placa del vehículo'}</span>
            <span className="input-wrap">
              {role === 'empleado' ? <BadgeCheck size={17} /> : <User size={17} />}
              <input
                className={`input ${role === 'empleado' ? 'mono' : ''}`}
                value={identificador}
                onChange={(e) => setIdentificador(e.target.value)}
                placeholder={role === 'empleado' ? 'EMP-042' : 'roberto.vega@correo.mx o XJ-92-4X4'}
                autoComplete="username"
                autoCapitalize="none"
              />
            </span>
          </label>

          {role === 'empleado' ? (
            <label className="field">
              <span className="field-label">Sucursal / Agencia</span>
              <span className="input-wrap">
                <Store size={17} />
                <select className="input" defaultValue="norte" aria-label="Sucursal">
                  <option value="norte">Agencia Jeep Norte · Bahía 1-6</option>
                  <option value="sur">Agencia Jeep Sur · Taller 4x4</option>
                  <option value="centro">Agencia Jeep Centro · Exprés</option>
                </select>
              </span>
            </label>
          ) : null}

          <label className="field">
            <span className="field-label">{role === 'empleado' ? 'PIN de Asesor' : 'Contraseña'}</span>
            <span className="input-wrap">
              {role === 'empleado' ? <KeyRound size={17} /> : <Lock size={17} />}
              <input
                className={`input ${role === 'empleado' ? 'mono' : ''}`}
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={role === 'empleado' ? '••••' : '••••••••'}
                autoComplete="current-password"
                style={{ paddingRight: 42 }}
              />
              <button type="button" className="btn-icon-right" aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'} onClick={() => setShowPassword((v) => !v)}>
                {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </span>
          </label>

          <div className="checkbox-row">
            <label className="checkbox">
              <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
              Recordar sesión
            </label>
            <Link className="link" to={`/recuperar?role=${role}`}>
              {role === 'empleado' ? 'Restablecer PIN' : '¿Olvidaste tu clave?'}
            </Link>
          </div>

          {error ? <ErrorBox message={error} /> : null}

          <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={cargando}>
            {cargando ? 'Ingresando…' : role === 'empleado' ? 'Entrar a Bahía de Servicio' : 'Entrar como Dueño'}
            {!cargando ? <ArrowRight size={17} /> : null}
          </button>
        </form>

        {role === 'cliente' ? (
          <div className="divider-label">
            ¿Cliente nuevo?{' '}
            <Link to="/registrar-cliente" className="link" style={{ color: 'var(--primary)' }}>
              Registrar cliente
            </Link>
          </div>
        ) : (
          <div className="info-box">
            <ShieldCheck size={17} style={{ flexShrink: 0, marginTop: 1 }} />
            <span>
              <strong>Asesor demo:</strong> Carlos Méndez · Bahía 1. Usa EMP-042 con PIN 1234.
            </span>
          </div>
        )}

        <div className="demo-box">
          <div className="row between">
            <span className="label muted">Acceso demo</span>
            <span className="mono-sm muted">SQL Server local</span>
          </div>
          <div className="demo-row">
            <div className="stack" style={{ gap: 2 }}>
              <span className="label">Dueño · Roberto Vega</span>
              <span className="mono-sm muted">roberto.vega@correo.mx / jeep1234</span>
            </div>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => usarDemo('cliente')}>
              Usar
            </button>
          </div>
          <hr className="divider" />
          <div className="demo-row">
            <div className="stack" style={{ gap: 2 }}>
              <span className="label">Asesor · Carlos Méndez</span>
              <span className="mono-sm muted">EMP-042 / PIN 1234</span>
            </div>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => usarDemo('empleado')}>
              Usar
            </button>
          </div>
        </div>

        <div className="row" style={{ justifyContent: 'center', gap: 6 }}>
          <Wrench size={13} className="muted" />
          <span className="mono-sm muted">API SQL Server · Sesión protegida</span>
        </div>
        <p className="login-footer">Jeep Service · Cherokee Heritage Editorial</p>
      </div>
    </div>
  );
}
