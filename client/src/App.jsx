import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './auth.jsx';
import Login from './pages/Login.jsx';
import Recover from './pages/Recover.jsx';
import RegisterClient from './pages/RegisterClient.jsx';
import OwnerHome from './pages/OwnerHome.jsx';
import Oil from './pages/Oil.jsx';
import Expenses from './pages/Expenses.jsx';
import History from './pages/History.jsx';
import Process from './pages/Process.jsx';
import Quote from './pages/Quote.jsx';
import Chat from './pages/Chat.jsx';
import Inspection from './pages/Inspection.jsx';
import AdvisorHome from './pages/AdvisorHome.jsx';
import AdvisorOrders from './pages/AdvisorOrders.jsx';
import AdvisorVehicles from './pages/AdvisorVehicles.jsx';
import RegisterVehicle from './pages/RegisterVehicle.jsx';
import Billing from './pages/Billing.jsx';

function homeDe(perfil) {
  return perfil?.role === 'empleado' ? '/asesor' : '/inicio';
}

function InicioRedirect() {
  const { session, perfil } = useAuth();
  if (!session) return <Navigate to="/login" replace />;
  return <Navigate to={homeDe(perfil)} replace />;
}

function PublicOnly({ children }) {
  const { session, perfil } = useAuth();
  if (session) return <Navigate to={homeDe(perfil)} replace />;
  return children;
}

function RequiereSesion({ children }) {
  const { session } = useAuth();
  const location = useLocation();
  if (!session) {
    const destino = location.pathname.startsWith('/asesor') ? '/login?role=empleado' : '/login';
    return <Navigate to={destino} replace />;
  }
  return children;
}

function RequiereRol({ rol, children }) {
  const { session, perfil } = useAuth();
  if (!session) {
    return <Navigate to={rol === 'empleado' ? '/login?role=empleado' : '/login'} replace />;
  }
  if (perfil?.role !== rol) return <Navigate to={homeDe(perfil)} replace />;
  return children;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<InicioRedirect />} />

      <Route path="/login" element={<PublicOnly><Login /></PublicOnly>} />
      <Route path="/recuperar" element={<PublicOnly><Recover /></PublicOnly>} />
      <Route path="/registrar-cliente" element={<RegisterClient />} />

      <Route path="/inicio" element={<RequiereRol rol="cliente"><OwnerHome /></RequiereRol>} />
      <Route path="/aceite" element={<RequiereRol rol="cliente"><Oil /></RequiereRol>} />
      <Route path="/gastos" element={<RequiereRol rol="cliente"><Expenses /></RequiereRol>} />
      <Route path="/historial" element={<RequiereRol rol="cliente"><History /></RequiereRol>} />

      <Route path="/proceso/:ordenId" element={<RequiereSesion><Process /></RequiereSesion>} />
      <Route path="/cotizacion/:ordenId" element={<RequiereSesion><Quote /></RequiereSesion>} />
      <Route path="/chat/:ordenId" element={<RequiereSesion><Chat /></RequiereSesion>} />
      <Route path="/inspeccion/:ordenId" element={<RequiereSesion><Inspection /></RequiereSesion>} />

      <Route path="/asesor" element={<RequiereRol rol="empleado"><AdvisorHome /></RequiereRol>} />
      <Route path="/asesor/ordenes" element={<RequiereRol rol="empleado"><AdvisorOrders /></RequiereRol>} />
      <Route path="/asesor/vehiculos" element={<RequiereRol rol="empleado"><AdvisorVehicles /></RequiereRol>} />
      <Route path="/asesor/registrar-vehiculo" element={<RequiereRol rol="empleado"><RegisterVehicle /></RequiereRol>} />
      <Route path="/asesor/cobros" element={<RequiereRol rol="empleado"><Billing /></RequiereRol>} />

      <Route path="*" element={<InicioRedirect />} />
    </Routes>
  );
}
