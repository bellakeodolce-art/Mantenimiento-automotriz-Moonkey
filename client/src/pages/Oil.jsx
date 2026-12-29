import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Droplet, Plus, Settings, ShieldCheck, X } from 'lucide-react';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { OwnerLayout } from '../components/layouts.jsx';
import { Badge, ErrorBox, Loading, Ring, SuccessBox } from '../components/ui.jsx';
import {
  estadoAceiteVisual,
  estadoRecordatorioVisual,
  formatDate,
  formatKm,
  modalidadRecordatorio,
  nombreCorto,
  todayISO,
  vehiculoCorto,
} from '../utils.js';

const PESO_ESTADO = { vencido: 0, proximo: 1, pendiente: 2, 'al-dia': 3 };

function icono(tipo) {
  const t = String(tipo || '').toLowerCase();
  if (t.includes('aceite')) return <Droplet size={19} />;
  if (t.includes('diferencial') || t.includes('transfer') || t.includes('llanta') || t.includes('rotación')) return <Settings size={19} />;
  return <ShieldCheck size={19} />;
}

export default function Oil() {
  const { perfil, vehiculos, selectedVehiculoId, selectedVehiculo } = useAuth();
  const [vehiculo, setVehiculo] = useState(selectedVehiculo);
  const [aceites, setAceites] = useState([]);
  const [recordatorios, setRecordatorios] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [mostrarForm, setMostrarForm] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [formError, setFormError] = useState('');
  const [exito, setExito] = useState('');
  const [form, setForm] = useState({
    fecha: todayISO(),
    kilometraje: '',
    tipoAceite: '',
    litros: '',
    costo: '',
    proximoKilometraje: '',
    proximaFecha: '',
    taller: '',
    notas: '',
  });

  const selId = selectedVehiculoId || vehiculos[0]?.id || null;

  const cargar = useCallback(async () => {
    if (!selId) {
      setCargando(false);
      return;
    }
    setCargando(true);
    setError('');
    try {
      const [detalle, listaAceites, recordatoriosPorVehiculo] = await Promise.all([
        api(`/vehiculos/${selId}`),
        api(`/aceites?vehiculoId=${selId}`),
        Promise.all(vehiculos.map((v) => api(`/recordatorios?vehiculoId=${v.id}`))),
      ]);
      setVehiculo(detalle);
      setAceites(listaAceites || []);
      setRecordatorios(recordatoriosPorVehiculo.flat());
    } catch (err) {
      setError(err.message);
    } finally {
      setCargando(false);
    }
  }, [selId, vehiculos]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  useEffect(() => {
    if (!selectedVehiculoId) return;
    const base = vehiculos.find((v) => v.id === selectedVehiculoId);
    if (base) setVehiculo(base);
  }, [selectedVehiculoId, vehiculos]);

  const ultimoAceite = aceites[0] || null;
  const kmActual = vehiculo?.kilometrajeActual ?? 0;
  const estado = estadoAceiteVisual(ultimoAceite, kmActual);

  const pendientes = useMemo(() => {
    return recordatorios
      .filter((r) => !r.completado)
      .sort((a, b) => {
        const p = (PESO_ESTADO[a.estado] ?? 9) - (PESO_ESTADO[b.estado] ?? 9);
        if (p !== 0) return p;
        return String(a.fechaProgramada || '9999').localeCompare(String(b.fechaProgramada || '9999'));
      });
  }, [recordatorios]);

  const abrirForm = () => {
    setForm({
      fecha: todayISO(),
      kilometraje: kmActual ? String(kmActual) : '',
      tipoAceite: vehiculo?.especificacionAceite || ultimoAceite?.tipoAceite || '5W-30 Sintético',
      litros: ultimoAceite?.litros ? String(ultimoAceite.litros) : '',
      costo: '',
      proximoKilometraje: kmActual ? String(Number(kmActual) + 6000) : '',
      proximaFecha: '',
      taller: '',
      notas: '',
    });
    setFormError('');
    setMostrarForm(true);
    setExito('');
  };

  const actualizar = (campo, valor) => setForm((f) => ({ ...f, [campo]: valor }));

  const guardarAceite = async (e) => {
    e.preventDefault();
    setFormError('');
    setExito('');
    if (!form.kilometraje || !form.tipoAceite) {
      setFormError('Indica el kilometraje y el tipo de aceite.');
      return;
    }
    setGuardando(true);
    try {
      const body = {
        vehiculoId: selId,
        fecha: form.fecha || todayISO(),
        kilometraje: Number(form.kilometraje),
        tipoAceite: form.tipoAceite.trim(),
        costo: form.costo === '' ? 0 : Number(form.costo),
        proximoKilometraje: form.proximoKilometraje === '' ? undefined : Number(form.proximoKilometraje),
        proximaFecha: form.proximaFecha || undefined,
        taller: form.taller.trim() || undefined,
        notas: form.notas.trim() || undefined,
      };
      if (form.litros !== '') body.litros = Number(form.litros);
      await api('/aceites', { method: 'POST', body });
      setMostrarForm(false);
      setExito('Cambio de aceite registrado correctamente en SQL Server.');
      await cargar();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setGuardando(false);
    }
  };

  const completarRecordatorio = async (id) => {
    try {
      await api(`/recordatorios/${id}/completar`, { method: 'PATCH', body: {} });
      await cargar();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <OwnerLayout>
      {cargando && !vehiculo ? (
        <Loading label="Cargando control de aceite…" />
      ) : (
        <>
          <section className="section enter">
            <h1 className="h1">Control de cambios de aceite</h1>

            {exito ? <SuccessBox title="Registro guardado">{exito}</SuccessBox> : null}
            {error ? <ErrorBox message={error} onRetry={cargar} /> : null}

            {ultimoAceite ? (
              <article className="obsidian-hero">
                <div className="row between">
                  <div className="stack" style={{ gap: 2 }}>
                    <h2 className="title-lg">Aceite {ultimoAceite.tipoAceite}</h2>
                    <p className="body-sm muted">
                      {vehiculo?.marca} {vehiculoCorto(vehiculo)} · {vehiculo?.placa}
                    </p>
                  </div>
                  <Ring value={estado.porcentaje} label={`${estado.porcentaje}%`} />
                </div>

                <div className="oil-panel">
                  <div>
                    <p className="label-sm muted">Último cambio</p>
                    <p className="mono-md">{formatKm(ultimoAceite.kilometraje)}</p>
                    <p className="body-sm muted">{formatDate(ultimoAceite.fecha)}</p>
                  </div>
                  <div>
                    <p className="label-sm muted">Próximo cambio</p>
                    <p className="mono-md">{formatKm(ultimoAceite.proximoKilometraje)}</p>
                    <p className="body-sm muted">{estado.texto}</p>
                  </div>
                </div>

                <div className="row between" style={{ borderTop: '1px solid rgba(255,255,255,0.2)', paddingTop: 10 }}>
                  <span className="mono-sm muted">{ultimoAceite.taller || ultimoAceite.notas || 'Jeep Service'}</span>
                  <button type="button" className="btn btn-white btn-sm" onClick={abrirForm}>
                    <Plus size={14} /> Registrar cambio
                  </button>
                </div>
              </article>
            ) : (
              <div className="card">
                <p className="title">Aún no hay cambios de aceite registrados</p>
                <p className="body-sm muted">Registra el primer cambio para calcular el próximo servicio de tu {nombreCorto(vehiculo)}.</p>
                <button type="button" className="btn btn-primary btn-block" onClick={abrirForm}>
                  <Plus size={15} /> Registrar primer cambio
                </button>
              </div>
            )}
          </section>

          {mostrarForm ? (
            <form className="card enter" onSubmit={guardarAceite} style={{ borderColor: 'var(--primary)', boxShadow: 'var(--shadow-md)' }}>
              <div className="row between">
                <h2 className="h2">Nuevo cambio de aceite</h2>
                <button type="button" className="icon-btn sm plain" aria-label="Cerrar formulario" onClick={() => setMostrarForm(false)}>
                  <X size={17} />
                </button>
              </div>
              <div className="grid-2">
                <label className="field">
                  <span className="field-label">Kilometraje</span>
                  <input className="input mono" type="number" inputMode="numeric" value={form.kilometraje} onChange={(e) => actualizar('kilometraje', e.target.value)} />
                </label>
                <label className="field">
                  <span className="field-label">Costo (MXN)</span>
                  <input className="input mono" type="number" inputMode="decimal" value={form.costo} onChange={(e) => actualizar('costo', e.target.value)} placeholder="2150" />
                </label>
                <label className="field">
                  <span className="field-label">Fecha</span>
                  <input className="input mono" type="date" value={form.fecha} onChange={(e) => actualizar('fecha', e.target.value)} />
                </label>
                <label className="field">
                  <span className="field-label">Tipo de aceite</span>
                  <input className="input" value={form.tipoAceite} onChange={(e) => actualizar('tipoAceite', e.target.value)} placeholder="10W-40 Alto Kilometraje" />
                </label>
                <label className="field">
                  <span className="field-label">Próximo kilometraje</span>
                  <input className="input mono" type="number" inputMode="numeric" value={form.proximoKilometraje} onChange={(e) => actualizar('proximoKilometraje', e.target.value)} />
                </label>
                <label className="field">
                  <span className="field-label">Próxima fecha</span>
                  <input className="input mono" type="date" value={form.proximaFecha} onChange={(e) => actualizar('proximaFecha', e.target.value)} />
                </label>
                <label className="field">
                  <span className="field-label">Litros (opcional)</span>
                  <input className="input mono" type="number" step="0.1" value={form.litros} onChange={(e) => actualizar('litros', e.target.value)} placeholder="4.5" />
                </label>
                <label className="field">
                  <span className="field-label">Taller / filtro</span>
                  <input className="input" value={form.taller} onChange={(e) => actualizar('taller', e.target.value)} placeholder="Filtro Mopar MO-090" />
                </label>
              </div>
              <label className="field">
                <span className="field-label">Notas (opcional)</span>
                <textarea className="textarea" value={form.notas} onChange={(e) => actualizar('notas', e.target.value)} placeholder="Aceite 10W-40 + filtro Mopar MO-090" />
              </label>
              {formError ? <ErrorBox message={formError} /> : null}
              <button type="submit" className="btn btn-primary btn-block" disabled={guardando}>
                <Check size={16} /> {guardando ? 'Guardando…' : 'Guardar cambio de aceite'}
              </button>
            </form>
          ) : null}

          <section className="section enter enter-1">
            <div className="section-head">
              <h2 className="h2">Recordatorios de servicios</h2>
              <span className="badge numeric">{pendientes.length}</span>
            </div>
            <div className="stack">
              {pendientes.map((r) => {
                const visual = estadoRecordatorioVisual(r);
                const toneIcon = visual.tone === 'error' ? 'error' : visual.tone === 'warning' ? 'warning' : 'neutral';
                return (
                  <article className={`reminder-item ${r.estado === 'vencido' ? 'vencido' : ''}`} key={r.id}>
                    <div className="row grow">
                      <div className={`icon-tile ${toneIcon}`}>{icono(r.tipo)}</div>
                      <div className="grow">
                        <h3 className="title">{r.tipo} · {nombreCorto({ modelo: r.vehiculo })}</h3>
                        <p className="mono-sm muted">
                          {modalidadRecordatorio(r)}
                          {r.estado === 'vencido' && r.kilometrajeProgramado !== null && r.kilometrajeActual > r.kilometrajeProgramado
                            ? ` · vencido por ${formatKm(r.kilometrajeActual - r.kilometrajeProgramado)}`
                            : ''}
                        </p>
                      </div>
                    </div>
                    <div className="stack" style={{ gap: 6, alignItems: 'flex-end' }}>
                      <Badge tone={visual.tone}>{visual.label}</Badge>
                      <button type="button" className="link" onClick={() => completarRecordatorio(r.id)} title="Marcar como completado">
                        <Check size={12} style={{ verticalAlign: '-2px' }} /> Completar
                      </button>
                    </div>
                  </article>
                );
              })}
              {!pendientes.length ? (
                <div className="card flat compact">
                  <p className="body-sm muted">No hay recordatorios pendientes para tus vehículos.</p>
                </div>
              ) : null}
            </div>
          </section>

          <div className="row" style={{ justifyContent: 'center' }}>
            <span className="mono-sm muted">Odómetro actual: {formatKm(kmActual)}</span>
          </div>
        </>
      )}
    </OwnerLayout>
  );
}
