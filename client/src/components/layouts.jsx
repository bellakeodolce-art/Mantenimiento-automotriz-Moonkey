import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Car,
  ClipboardList,
  Droplet,
  HardHat,
  Home,
  LogOut,
  Mountain,
  Plus,
  ReceiptText,
  Warehouse,
  Wallet,
  Wrench,
} from 'lucide-react';
import { useAuth } from '../auth.jsx';
import { formatKm, nombreCorto } from '../utils.js';

function RolePill({ active }) {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const ir = async (rol) => {
    if (rol === active) return;
    if (active === 'cliente' && rol === 'empleado') {
      await logout();
      navigate('/login?role=empleado');
    } else if (active === 'empleado' && rol === 'cliente') {
      await logout();
      navigate('/login?role=cliente');
    }
  };
  return (
    <div className="role-pill" role="tablist" aria-label="Cambiar interfaz de rol">
      <button
        type="button"
        role="tab"
        aria-selected={active === 'cliente'}
        className={`role-tab ${active === 'cliente' ? 'active' : ''}`}
        onClick={() => ir('cliente')}
      >
        Dueño Jeep
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={active === 'empleado'}
        className={`role-tab ${active === 'empleado' ? 'active' : ''}`}
        onClick={() => ir('empleado')}
      >
        Asesor de servicio
      </button>
    </div>
  );
}

export function OwnerLayout({ children, showRolePill = false }) {
  const { perfil, selectedVehiculo, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const conPill = showRolePill || location.pathname === '/inicio';

  return (
    <div className="app-shell">
      <header className="top-header">
        <div className="header-row">
          <div className="brand">
            <div className="brand-icon" aria-hidden="true">
              <Mountain size={18} />
            </div>
            <div className="grow">
              <p className="brand-title">Jeep Service</p>
              <p className="brand-sub">
                {selectedVehiculo
                  ? `${nombreCorto(selectedVehiculo)} ${selectedVehiculo.anio} · ${formatKm(selectedVehiculo.kilometrajeActual)}`
                  : `Hola, ${perfil?.nombre?.split(' ')[0] || 'propietario'}`}
              </p>
            </div>
          </div>
          <div className="header-actions">
            <button
              type="button"
              className="icon-btn"
              aria-label="Registrar vehículo"
              title="Vincular vehículo con código"
              onClick={() => navigate('/registrar-cliente')}
            >
              <Plus size={19} />
            </button>
            <button type="button" className="icon-btn sm plain" aria-label="Cerrar sesión" title="Cerrar sesión" onClick={async () => { await logout(); navigate('/login'); }}>
              <LogOut size={17} />
            </button>
          </div>
        </div>
        {conPill ? <RolePill active="cliente" /> : null}
      </header>

      <main className="main">{children}</main>

      <nav className="bottom-nav" aria-label="Navegación principal">
        <NavLink to="/inicio" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
          <Home size={21} />
          <span>Inicio</span>
        </NavLink>
        <NavLink to="/aceite" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
          <Droplet size={21} />
          <span>Aceite</span>
        </NavLink>
        <NavLink to="/historial" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
          <Wrench size={21} />
          <span>Historial</span>
        </NavLink>
        <NavLink to="/gastos" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
          <Wallet size={21} />
          <span>Gastos</span>
        </NavLink>
      </nav>
    </div>
  );
}

export function AdvisorLayout({ children, rolePill = true, headerAction = true, title = 'Jeep Agencia · Bahía' }) {
  const { perfil, logout } = useAuth();
  const navigate = useNavigate();

  return (
    <div className="app-shell">
      <header className="top-header">
        <div className="header-row">
          <div className="brand">
            <div className="brand-icon" aria-hidden="true">
              <HardHat size={18} />
            </div>
            <div className="grow">
              <p className="brand-title small">{title}</p>
              <p className="brand-sub">Asesor: {perfil?.nombre || 'Carlos Méndez'}</p>
            </div>
          </div>
          <div className="header-actions">
            {headerAction ? (
              <button type="button" className="btn btn-primary btn-sm" onClick={() => navigate('/asesor/registrar-vehiculo')}>
                <Plus size={15} /> Nueva OS
              </button>
            ) : null}
            <button type="button" className="icon-btn sm plain" aria-label="Cerrar sesión" title="Cerrar sesión" onClick={async () => { await logout(); navigate('/login?role=empleado'); }}>
              <LogOut size={17} />
            </button>
          </div>
        </div>
        {rolePill ? <RolePill active="empleado" /> : null}
      </header>

      <main className="main">{children}</main>

      <nav className="bottom-nav" aria-label="Navegación de asesor">
        <NavLink to="/asesor" end className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
          <Warehouse size={21} />
          <span>Bahía</span>
        </NavLink>
        <NavLink to="/asesor/ordenes" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
          <ClipboardList size={21} />
          <span>Órdenes</span>
        </NavLink>
        <NavLink to="/asesor/vehiculos" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
          <Car size={21} />
          <span>Vehículos</span>
        </NavLink>
        <NavLink to="/asesor/cobros" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
          <ReceiptText size={21} />
          <span>Cobros</span>
        </NavLink>
      </nav>
    </div>
  );
}

export function SimpleHeader({ title, subtitle, backTo, icon, right }) {
  const navigate = useNavigate();
  return (
    <header className="top-header plain">
      <div className="header-row">
        <div className="brand">
          <button type="button" className="icon-btn sm" aria-label="Volver" onClick={() => (backTo ? navigate(backTo) : navigate(-1))}>
            <ArrowLeft size={16} />
          </button>
          <div className="grow">
            <p className="brand-title small">{title}</p>
            {subtitle ? <p className="brand-sub">{subtitle}</p> : null}
          </div>
        </div>
        {right || (icon ? <div className="brand-icon">{icon}</div> : null)}
      </div>
    </header>
  );
}
