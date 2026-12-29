import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, getStoredSession, saveSession } from './api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(() => getStoredSession());
  const [selectedVehiculoId, setSelectedVehiculoIdState] = useState(() => {
    const stored = Number(localStorage.getItem('jeep_selected_vehicle') || 0);
    const sessionInicial = getStoredSession();
    if (sessionInicial?.vehiculos?.some((v) => v.id === stored)) return stored;
    return sessionInicial?.vehiculos?.[0]?.id ?? null;
  });

  useEffect(() => {
    if (session) {
      const valido = session.vehiculos?.some((v) => v.id === selectedVehiculoId);
      if (!valido) {
        const primero = session.vehiculos?.[0]?.id ?? null;
        setSelectedVehiculoIdState(primero);
        if (primero) localStorage.setItem('jeep_selected_vehicle', String(primero));
      }
    }
  }, [session, selectedVehiculoId]);

  const login = useCallback((data) => {
    const next = {
      token: data.token,
      perfil: data.perfil,
      vehiculos: data.vehiculos || [],
    };
    saveSession(next);
    setSession(next);
    const primero = next.vehiculos?.[0]?.id ?? null;
    setSelectedVehiculoIdState(primero);
    if (primero) localStorage.setItem('jeep_selected_vehicle', String(primero));
    else localStorage.removeItem('jeep_selected_vehicle');
    return next;
  }, []);

  const logout = useCallback(async () => {
    try {
      if (session?.token) await api('/auth/logout', { method: 'POST', token: session.token });
    } catch {
      // la sesión local se limpia de todas formas
    }
    saveSession(null);
    setSession(null);
    setSelectedVehiculoIdState(null);
    localStorage.removeItem('jeep_selected_vehicle');
  }, [session]);

  const setSelectedVehiculoId = useCallback((id) => {
    setSelectedVehiculoIdState(id);
    if (id) localStorage.setItem('jeep_selected_vehicle', String(id));
    else localStorage.removeItem('jeep_selected_vehicle');
  }, []);

  const value = useMemo(() => {
    const vehiculos = session?.vehiculos || [];
    const selectedVehiculo =
      vehiculos.find((v) => v.id === selectedVehiculoId) || vehiculos[0] || null;
    return {
      session,
      perfil: session?.perfil || null,
      vehiculos,
      selectedVehiculoId: selectedVehiculo?.id ?? null,
      selectedVehiculo,
      setSelectedVehiculoId,
      login,
      logout,
      isCliente: session?.perfil?.role === 'cliente',
      isEmpleado: session?.perfil?.role === 'empleado',
    };
  }, [session, selectedVehiculoId, setSelectedVehiculoId, login, logout]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth debe usarse dentro de AuthProvider');
  return ctx;
}
