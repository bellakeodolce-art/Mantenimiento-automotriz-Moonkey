import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Car,
  ChevronRight,
  CircleDot,
  Droplet,
  Plus,
  Settings,
  UserPlus,
  Wallet,
  Wrench,
} from 'lucide-react';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { OwnerLayout } from '../components/layouts.jsx';
import { Badge, ErrorBox, Loading, Ring } from '../components/ui.jsx';
import {
  estadoAceiteVisual,
  estadoRecordatorioVisual,
  formatDate,
  formatKm,
  formatMoney,
  formatNumber,
  modalidadRecordatorio,
  nombreCorto,
  totalizar,
} from '../utils.js';
import heroImg from '../assets/hero-cherokee.jpg';

const PESO_ESTADO = { vencido: 0, proximo: 1, pendiente: 2, 'al-dia': 3 };

function iconoRecordatorio(recordatorio) {
  const tipo = String(recordatorio.tipo || '').toLowerCase();
  if (tipo.includes('aceite')) return <Droplet size={19} />;
  if (tipo.includes('diferencial') || tipo.includes('transfer') || tipo.includes('llanta') || tipo.includes('rotación')) return <CircleDot size={19} />;
  if (tipo.includes('motor') || tipo.includes('afinación')) return <Settings size={19} />;
  return <Settings size={19} />;
}

export default function OwnerHome() {
  const { perfil, vehiculos, selectedVehiculoId, setSelectedVehiculoId } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(true);

  const cargar = useCallback(async () => {
    if (!perfil?.id || !vehiculos.length) {
      setData({ orders: [], vehiculosDetalle: {}, aceites: [], recordatorios: [], gastos: [] });
      setCargando(false);
      return;
    }
    setCargando(true);
    setError('');
    try {
      const selId = selectedVehiculoId || vehiculos[0].id;
      const [orders, vehiculosDetalle, aceites, recordatoriosPorVehiculo, gastosPorVehiculo] = await Promise.all([
        api(`/taller/ordenes?clienteId=${perfil.id}`),
        Promise.all(vehiculos.map((v) => api(`/vehiculos/${v.id}`))),
        api(`/aceites?vehiculoId=${selId}`),
        Promise.all(vehiculos.map((v) => api(`/recordatorios?vehiculoId=${v.id}`))),
        Promise.all(vehiculos.map((v) => api(`/gastos?vehiculoId=${v.id}`))),
      ]);
      const detalleMap = {};
      vehiculosDetalle.forEach((v) => {
        detalleMap[v.id] = v;
      });
      const gastos = gastosPorVehiculo.flatMap((g) => g.items || []);
      gastos.sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));
      setData({
        orders: orders || [],
        vehiculosDetalle: detalleMap,
        aceites: aceites || [],
        recordatorios: recordatoriosPorVehiculo.flat(),
        gastos,
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setCargando(false);
    }
  }, [perfil?.id, vehiculos, selectedVehiculoId]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const selId = selectedVehiculoId || vehiculos[0]?.id || null;
  const vehiculoBase = vehiculos.find((v) => v.id === selId) || vehiculos[0] || null;
  const vehiculo = data?.vehiculosDetalle?.[selId] || vehiculoBase;
  const aceites = data?.aceites || [];
  const ultimoAceite = aceites[0] || null;
  const kmActual = vehiculo?.kilometrajeActual ?? vehiculoBase?.kilometrajeActual ?? 0;
  const aceiteEstado = estadoAceiteVisual(ultimoAceite, kmActual);

  const ordenes = data?.orders || [];
  const ordenVehiculo = useMemo(() => {
    const delVehiculo = ordenes.filter((o) => o.vehiculo.id === selId);
    const activa = delVehiculo.find((o) => !['Pagado', 'Entregado'].includes(o.estadoGeneral));
    return activa || delVehiculo[0] || null;
  }, [ordenes, selId]);

  const recordatorios = useMemo(() => {
    return (data?.recordatorios || [])
      .filter((r) => !r.completado)
      .sort((a, b) => {
        const p = (PESO_ESTADO[a.estado] ?? 9) - (PESO_ESTADO[b.estado] ?? 9);
        if (p !== 0) return p;
        return String(a.fechaProgramada || '9999').localeCompare(String(b.fechaProgramada || '9999'));
      });
  }, [data?.recordatorios]);

  const gastos = data?.gastos || [];
  const totalGastos = totalizar(gastos);
  const ultimoGasto = gastos[0] || null;

  const heroBadge =
    aceiteEstado.estado === 'vencido'
      ? { label: 'Vencido', tone: 'error' }
      : aceiteEstado.estado === 'proximo'
        ? { label: 'Próximo', tone: 'warning' }
        : aceiteEstado.estado === 'al-dia'
          ? { label: 'Al día', tone: 'success' }
          : { label: 'Sin datos', tone: 'neutral' };

  return (
    <OwnerLayout>
      {cargando && !data ? (
        <Loading label="Cargando tu garaje Jeep…" />
      ) : error && !data ? (
        <ErrorBox message={error} onRetry={cargar} />
      ) : (
        <>
          <section className="section enter">
            <div className="section-head">
              <h1 className="h1">Mi garaje</h1>
              <Link to="/registrar-cliente" className="btn btn-outline btn-sm">
                <Plus size={14} /> Registrar vehículo
              </Link>
            </div>

            <div className="vehicle-switcher" role="tablist" aria-label="Seleccionar vehículo">
              {vehiculos.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  role="tab"
                  aria-selected={v.id === selId}
                  className={`vehicle-chip ${v.id === selId ? 'active' : ''}`}
                  onClick={() => setSelectedVehiculoId(v.id)}
                >
                  <Car size={14} /> {nombreCorto(v)} {v.anio}
                </button>
              ))}
            </div>

            {vehiculo ? (
              <article className="vehicle-hero" style={{ backgroundImage: `url(${heroImg})` }}>
                <div className="hero-top">
                  <div className="stack" style={{ gap: 6, alignItems: 'flex-start' }}>
                    {ordenVehiculo && !['Pagado', 'Entregado'].includes(ordenVehiculo.estadoGeneral) ? (
                      <button
                        type="button"
                        className="hero-bay"
                        onClick={() => navigate(`/proceso/${ordenVehiculo.id}`)}
                      >
                        <Wrench size={13} /> {ordenVehiculo.bahia || 'Bahía'} · Avance {ordenVehiculo.porcentajeAvance}%
                      </button>
                    ) : null}
                  </div>
                  <Badge tone={heroBadge.tone}>{heroBadge.label}</Badge>
                </div>
                <div className="stack" style={{ gap: 3 }}>
                  <p className="hero-car">{vehiculo.marca} {nombreCorto(vehiculo)}</p>
                  <p className="hero-meta">
                    {vehiculo.anio} · {vehiculo.color || 'Color no registrado'} · {vehiculo.placa}
                  </p>
                  {ordenVehiculo && !['Pagado', 'Entregado'].includes(ordenVehiculo.estadoGeneral) ? (
                    <button
                      type="button"
                      className="hero-bay"
                      style={{ alignSelf: 'flex-start', marginTop: 4 }}
                      onClick={() => navigate(`/proceso/${ordenVehiculo.id}`)}
                    >
                      Ver proceso <ChevronRight size={13} />
                    </button>
                  ) : null}
                </div>
              </article>
            ) : null}

            {vehiculo ? (
              <article className="card flat compact">
                <div className="row between">
                  <div className="stack" style={{ gap: 2 }}>
                    <span className="label muted">Odómetro</span>
                    <span className="mono-md" style={{ fontSize: 17 }}>{formatKm(kmActual)}</span>
                  </div>
                  <div className="row" style={{ gap: 10 }}>
                    <div style={{ textAlign: 'right' }}>
                      <p className="label" style={{ color: 'var(--tertiary)' }}>{aceiteEstado.porcentaje}%</p>
                      <p className="small muted">vida del aceite</p>
                    </div>
                    <Ring value={aceiteEstado.porcentaje} size={48} stroke={4} color="var(--tertiary)" track="var(--surface-high)" label={`${aceiteEstado.porcentaje}%`} />
                  </div>
                </div>
                {aceiteEstado.estado === 'vencido' ? (
                  <div className="progress-track"><div className="progress-bar error" style={{ width: '100%' }} /></div>
                ) : (
                  <div className="progress-track"><div className={`progress-bar ${aceiteEstado.estado === 'proximo' ? 'warning' : 'success'}`} style={{ width: `${Math.max(4, aceiteEstado.porcentaje)}%` }} /></div>
                )}
              </article>
            ) : null}
          </section>

          <section className="obsidian-hero enter enter-1">
            <div className="row top between">
              <div className="row top" style={{ gap: 10 }}>
                <div style={{ width: 34, height: 34, borderRadius: 9, background: 'rgba(255,255,255,0.14)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <Droplet size={18} />
                </div>
                <div className="stack" style={{ gap: 2 }}>
                  <h2 className="title-lg">{ultimoAceite ? `Aceite ${ultimoAceite.tipoAceite}` : 'Sin cambios de aceite'}</h2>
                  <p className="body-sm muted">
                    {vehiculo?.especificacionAceite || ultimoAceite?.tipoAceite || 'Configura el aceite de tu Jeep'}
                    {ultimoAceite ? ` · ${ultimoAceite.taller || 'Jeep Service'}` : ''}
                  </p>
                </div>
              </div>
              <Ring value={aceiteEstado.porcentaje} label={`${aceiteEstado.porcentaje}%`} />
            </div>

            {ultimoAceite ? (
              <div className="oil-panel">
                <div>
                  <p className="label-sm muted">Último cambio</p>
                  <p className="mono-md">{formatKm(ultimoAceite.kilometraje)}</p>
                  <p className="body-sm muted">{formatDate(ultimoAceite.fecha)}</p>
                </div>
                <div>
                  <p className="label-sm muted">Próximo cambio</p>
                  <p className="mono-md">{formatKm(ultimoAceite.proximoKilometraje)}</p>
                  <p className="body-sm muted">{aceiteEstado.estado === 'vencido' ? aceiteEstado.texto : ultimoAceite.proximoKilometraje ? (aceiteEstado.restante > 0 ? `Restan ${formatNumber(aceiteEstado.restante)} km` : aceiteEstado.texto) : formatDate(ultimoAceite.proximaFecha)}</p>
                </div>
              </div>
            ) : (
              <p className="body-sm muted">Registra el primer cambio de aceite para llevar el control de mantenimiento.</p>
            )}

            <div className="row between" style={{ borderTop: '1px solid rgba(255,255,255,0.2)', paddingTop: 10 }}>
              <span className="mono-sm muted">{ultimoAceite ? ultimoAceite.taller || 'Filtro Mopar' : 'Jeep Service'}</span>
              <div className="row">
                <button type="button" className="btn btn-white btn-sm" onClick={() => navigate('/aceite')}>
                  <Plus size={14} /> Registrar aceite
                </button>
                <button type="button" className="btn btn-ghost btn-sm" style={{ color: '#fff' }} onClick={() => navigate('/historial')}>
                  Ver historial
                </button>
              </div>
            </div>
          </section>

          <section className="section enter enter-2">
            <div className="section-head">
              <h2 className="h2">Recordatorios de servicio</h2>
              <Link to="/aceite" className="link">Ver todos</Link>
            </div>
            <div className="stack">
              {recordatorios.slice(0, 3).map((r) => {
                const visual = estadoRecordatorioVisual(r);
                const toneIcon = visual.tone === 'error' ? 'error' : visual.tone === 'warning' ? 'warning' : 'neutral';
                const modelo = nombreCorto({ modelo: r.vehiculo });
                return (
                  <article className={`reminder-item ${r.estado === 'vencido' ? 'vencido' : ''}`} key={r.id}>
                    <div className="row grow">
                      <div className={`icon-tile ${toneIcon}`}>{iconoRecordatorio(r)}</div>
                      <div className="grow">
                        <h3 className="title">{r.tipo} · {modelo}</h3>
                        <p className="mono-sm muted">
                          {modalidadRecordatorio(r)}
                          {r.estado === 'vencido' && r.kilometrajeProgramado !== null && r.kilometrajeActual > r.kilometrajeProgramado
                            ? ` · vencido por ${formatKm(r.kilometrajeActual - r.kilometrajeProgramado)}`
                            : ''}
                        </p>
                      </div>
                    </div>
                    <Badge tone={visual.tone}>{visual.label}</Badge>
                  </article>
                );
              })}
              {!recordatorios.length ? (
                <div className="card flat compact">
                  <p className="body-sm muted">No tienes recordatorios pendientes. Todo tu Jeep está al día.</p>
                </div>
              ) : null}
            </div>
          </section>

          <section className="section enter enter-3">
            <div className="section-head">
              <h2 className="h2">Gastos de mantenimiento</h2>
              <Link to="/gastos" className="link">Detalle</Link>
            </div>
            <Link to="/gastos" className="card interactive" style={{ gap: 6 }}>
              <div className="row between">
                <div className="stack" style={{ gap: 3 }}>
                  <span className="label muted">Acumulado {new Date().getFullYear()} ({vehiculos.length} vehículos Jeep)</span>
                  <span className="h2 text-primary">{formatMoney(totalGastos)}</span>
                </div>
                <div style={{ width: 40, height: 40, borderRadius: 10, background: 'var(--surface-low)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--primary)' }}>
                  <Wallet size={20} />
                </div>
              </div>
              <div className="row between">
                <span className="mono-sm muted">
                  {ultimoGasto ? `Último cargo: ${formatMoney(ultimoGasto.monto)} · ${formatDate(ultimoGasto.fecha)}` : 'Sin movimientos registrados'}
                </span>
                <ChevronRight size={17} className="muted" />
              </div>
            </Link>
          </section>

          {error ? <ErrorBox message={error} onRetry={cargar} /> : null}
          <p className="small muted" style={{ textAlign: 'center' }}>
            <UserPlus size={13} style={{ verticalAlign: '-2px', marginRight: 4 }} />
            Hola {perfil?.nombre?.split(' ')[0]}, tu garaje está sincronizado con SQL Server.
          </p>
        </>
      )}
    </OwnerLayout>
  );
}
