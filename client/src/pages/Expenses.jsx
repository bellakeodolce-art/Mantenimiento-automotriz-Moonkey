import { useCallback, useEffect, useMemo, useState } from 'react';
import { CircleDot, Droplet, Plus, Wallet, Wrench, X, Check, ReceiptText } from 'lucide-react';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { OwnerLayout } from '../components/layouts.jsx';
import { ErrorBox, Loading, SuccessBox } from '../components/ui.jsx';
import {
  categoriaGasto,
  claveCategoria,
  formatDate,
  formatMoney,
  nombreCorto,
  todayISO,
  totalizar,
} from '../utils.js';

const COLORES = { '4x4': '#8b1e24', Taller: '#224f39', Aceite: '#3a5a6b', Otro: '#7d716e' };

function iconoCategoria(cat) {
  if (cat === 'Aceite') return <Droplet size={18} />;
  if (cat === '4x4') return <CircleDot size={18} />;
  if (cat === 'Taller') return <Wrench size={18} />;
  return <ReceiptText size={18} />;
}

export default function Expenses() {
  const { perfil, vehiculos, selectedVehiculoId } = useAuth();
  const [gastos, setGastos] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [mostrarForm, setMostrarForm] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [formError, setFormError] = useState('');
  const [exito, setExito] = useState('');
  const [form, setForm] = useState({
    vehiculoId: selectedVehiculoId || vehiculos[0]?.id || '',
    fecha: todayISO(),
    descripcion: '',
    monto: '',
    categoria: '4x4',
  });

  const cargar = useCallback(async () => {
    if (!vehiculos.length) {
      setCargando(false);
      return;
    }
    setCargando(true);
    setError('');
    try {
      const resultados = await Promise.all(vehiculos.map((v) => api(`/gastos?vehiculoId=${v.id}`)));
      const items = resultados.flatMap((r) => r.items || []);
      items.sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)) || (b.id || 0) - (a.id || 0));
      setGastos(items);
    } catch (err) {
      setError(err.message);
    } finally {
      setCargando(false);
    }
  }, [vehiculos]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  useEffect(() => {
    if (selectedVehiculoId) setForm((f) => ({ ...f, vehiculoId: f.vehiculoId || selectedVehiculoId }));
  }, [selectedVehiculoId]);

  const total = useMemo(() => totalizar(gastos), [gastos]);

  const distribucion = useMemo(() => {
    const map = new Map();
    gastos.forEach((g) => {
      const cat = categoriaGasto(g);
      map.set(cat, (map.get(cat) || 0) + Number(g.monto || 0));
    });
    return Array.from(map.entries())
      .map(([categoria, monto]) => ({
        categoria,
        monto,
        porcentaje: total > 0 ? Math.round((monto / total) * 100) : 0,
        color: COLORES[categoria] || COLORES.Otro,
      }))
      .sort((a, b) => b.monto - a.monto);
  }, [gastos, total]);

  const actualizar = (campo, valor) => setForm((f) => ({ ...f, [campo]: valor }));

  const abrirForm = () => {
    setForm({
      vehiculoId: selectedVehiculoId || vehiculos[0]?.id || '',
      fecha: todayISO(),
      descripcion: '',
      monto: '',
      categoria: '4x4',
    });
    setFormError('');
    setExito('');
    setMostrarForm(true);
  };

  const guardarGasto = async (e) => {
    e.preventDefault();
    setFormError('');
    if (!form.descripcion.trim() || !form.monto || !form.vehiculoId) {
      setFormError('Indica el vehículo, concepto y monto del gasto.');
      return;
    }
    setGuardando(true);
    try {
      const categoriaApi = claveCategoria(form.categoria);
      await api('/gastos', {
        method: 'POST',
        body: {
          vehiculoId: Number(form.vehiculoId),
          fecha: form.fecha || todayISO(),
          descripcion: form.descripcion.trim(),
          monto: Number(form.monto),
          categoria: categoriaApi,
        },
      });
      setMostrarForm(false);
      setExito('Gasto registrado correctamente en SQL Server.');
      await cargar();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setGuardando(false);
    }
  };

  return (
    <OwnerLayout>
      {cargando && !gastos.length ? (
        <Loading label="Calculando gastos de mantenimiento…" />
      ) : (
        <>
          <section className="section enter">
            <div className="section-head">
              <div className="stack" style={{ gap: 2 }}>
                <span className="label muted">Control financiero</span>
                <h1 className="h1">Gastos de mantenimiento</h1>
              </div>
              <button type="button" className="icon-btn" aria-label="Agregar gasto" onClick={abrirForm}>
                <Plus size={19} />
              </button>
            </div>

            {exito ? <SuccessBox title="Gasto guardado">{exito}</SuccessBox> : null}
            {error ? <ErrorBox message={error} onRetry={cargar} /> : null}

            <article className="obsidian-hero">
              <div className="row between">
                <div className="stack" style={{ gap: 3 }}>
                  <span className="label-sm muted">Total acumulado {new Date().getFullYear()}</span>
                  <span className="h1 text-white" style={{ fontSize: 28 }}>{formatMoney(total)}</span>
                  <span className="body-sm muted">{vehiculos.length} vehículos Jeep en tu garaje</span>
                </div>
                <div style={{ width: 44, height: 44, borderRadius: 12, background: 'rgba(255,255,255,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <Wallet size={22} />
                </div>
              </div>
              <button type="button" className="btn btn-white btn-sm" style={{ alignSelf: 'flex-start' }} onClick={abrirForm}>
                <Plus size={14} /> Agregar gasto
              </button>
            </article>

            <div className="card flat compact">
              <div className="row between">
                <span className="label">Distribución por categoría</span>
                <span className="mono-sm muted">{gastos.length} movimientos</span>
              </div>
              <div style={{ display: 'flex', height: 10, borderRadius: 999, overflow: 'hidden', background: 'var(--surface-high)' }}>
                {distribucion.map((d) => (
                  <div key={d.categoria} title={`${d.categoria} ${d.porcentaje}%`} style={{ width: `${Math.max(2, d.porcentaje)}%`, background: d.color }} />
                ))}
              </div>
              <div className="row wrap" style={{ gap: '8px 14px' }}>
                {distribucion.map((d) => (
                  <span key={d.categoria} className="row" style={{ gap: 5 }}>
                    <span style={{ width: 8, height: 8, borderRadius: 999, background: d.color, display: 'inline-block' }} />
                    <span className="small">{d.categoria} <strong className="mono">{d.porcentaje}%</strong></span>
                  </span>
                ))}
              </div>
            </div>
          </section>

          {mostrarForm ? (
            <form className="card enter" onSubmit={guardarGasto} style={{ borderColor: 'var(--primary)', boxShadow: 'var(--shadow-md)' }}>
              <div className="row between">
                <h2 className="h2">Registrar gasto</h2>
                <button type="button" className="icon-btn sm plain" aria-label="Cerrar formulario" onClick={() => setMostrarForm(false)}>
                  <X size={17} />
                </button>
              </div>
              <label className="field">
                <span className="field-label">Vehículo</span>
                <select className="select" value={form.vehiculoId} onChange={(e) => actualizar('vehiculoId', e.target.value)}>
                  {vehiculos.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.marca} {v.modelo} · {v.placa}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span className="field-label">Concepto</span>
                <input className="input" value={form.descripcion} onChange={(e) => actualizar('descripcion', e.target.value)} placeholder="Suspensión y 4x4, aceite o servicio" />
              </label>
              <div className="grid-2">
                <label className="field">
                  <span className="field-label">Monto (MXN)</span>
                  <input className="input mono" type="number" inputMode="decimal" value={form.monto} onChange={(e) => actualizar('monto', e.target.value)} placeholder="1200" />
                </label>
                <label className="field">
                  <span className="field-label">Categoría</span>
                  <select className="select" value={form.categoria} onChange={(e) => actualizar('categoria', e.target.value)}>
                    <option value="4x4">Suspensión y 4x4</option>
                    <option value="Aceite">Aceite y filtros</option>
                    <option value="Taller">Taller</option>
                    <option value="Servicio">Servicios de agencia</option>
                    <option value="Otro">Otro</option>
                  </select>
                </label>
              </div>
              <label className="field">
                <span className="field-label">Fecha</span>
                <input className="input mono" type="date" value={form.fecha} onChange={(e) => actualizar('fecha', e.target.value)} />
              </label>
              {formError ? <ErrorBox message={formError} /> : null}
              <button type="submit" className="btn btn-primary btn-block" disabled={guardando}>
                <Check size={16} /> {guardando ? 'Guardando…' : 'Guardar gasto'}
              </button>
            </form>
          ) : null}

          <section className="section enter enter-1">
            <div className="section-head">
              <h2 className="h2">Movimientos recientes</h2>
              <span className="mono-sm muted">{gastos.length} registros</span>
            </div>
            <div className="stack">
              {gastos.map((g) => {
                const cat = categoriaGasto(g);
                return (
                  <article className="card compact interactive" key={`${g.origen}-${g.id}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <div className="icon-tile" style={{ width: 40, height: 40, flexBasis: 40, borderRadius: 9, background: 'var(--surface-low)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: COLORES[cat] || COLORES.Otro }}>
                      {iconoCategoria(cat)}
                    </div>
                    <div className="grow stack" style={{ gap: 2 }}>
                      <p className="title">{g.descripcion}</p>
                      <p className="mono-sm muted">{formatDate(g.fecha)} · {nombreCorto({ modelo: g.vehiculo })}</p>
                    </div>
                    <div className="stack" style={{ gap: 3, alignItems: 'flex-end' }}>
                      <span className="mono-md" style={{ fontWeight: 600 }}>{formatMoney(g.monto)}</span>
                      <span className="badge neutral">{cat}</span>
                    </div>
                  </article>
                );
              })}
              {!gastos.length ? (
                <div className="card flat compact">
                  <p className="body-sm muted">Aún no hay gastos registrados. Usa “Agregar gasto” para crear el primero.</p>
                </div>
              ) : null}
            </div>
          </section>

          <p className="small muted" style={{ textAlign: 'center' }}>
            {perfil?.nombre} · Gastos consolidados de {vehiculos.length} vehículos
          </p>
        </>
      )}
    </OwnerLayout>
  );
}
