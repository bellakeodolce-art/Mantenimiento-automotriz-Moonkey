import { AlertTriangle, CheckCircle2, Loader2, RefreshCw } from 'lucide-react';

export function Ring({ value, label, size = 56, stroke = 4.5, color = '#FFFFFF', track = 'rgba(255,255,255,0.16)' }) {
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const safe = Math.max(0, Math.min(100, Number(value) || 0));
  const offset = circumference - (safe / 100) * circumference;
  return (
    <div className="ring-wrap" style={{ width: size, height: size, flexBasis: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke={track} strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset 700ms cubic-bezier(0.16, 1, 0.3, 1)' }}
        />
      </svg>
      <span className="ring-label" style={{ color }}>{label ?? `${safe}%`}</span>
    </div>
  );
}

export function Badge({ tone = 'navy', children, glass = false, className = '' }) {
  return <span className={`badge ${glass ? 'glass' : tone} ${className}`}>{children}</span>;
}

export function Loading({ label = 'Cargando información…' }) {
  return (
    <div className="loading-screen">
      <Loader2 size={26} className="spin-icon" style={{ animation: 'spin 900ms linear infinite', color: 'var(--primary)' }} />
      <span>{label}</span>
    </div>
  );
}

export function ErrorBox({ message, onRetry }) {
  return (
    <div className="info-box error" role="alert">
      <AlertTriangle size={17} style={{ flexShrink: 0, marginTop: 1 }} />
      <div className="grow stack" style={{ gap: 6 }}>
        <span>{message || 'Ocurrió un problema al cargar la información.'}</span>
        {onRetry ? (
          <button type="button" className="btn btn-outline btn-sm" onClick={onRetry} style={{ alignSelf: 'flex-start' }}>
            <RefreshCw size={14} /> Reintentar
          </button>
        ) : null}
      </div>
    </div>
  );
}

export function SuccessBox({ title, children }) {
  return (
    <div className="toast" role="status">
      <CheckCircle2 size={19} />
      <div className="stack" style={{ gap: 2 }}>
        {title ? <span className="toast-title">{title}</span> : null}
        {children ? <span className="toast-sub">{children}</span> : null}
      </div>
    </div>
  );
}

export function EmptyState({ icon, title, text }) {
  return (
    <div className="card flat" style={{ alignItems: 'center', textAlign: 'center', padding: '24px 16px' }}>
      <div className="brand-icon outline" style={{ width: 44, height: 44, flexBasis: 44 }}>
        {icon}
      </div>
      <p className="title">{title}</p>
      {text ? <p className="body-sm muted">{text}</p> : null}
    </div>
  );
}

export function SkeletonList({ count = 3 }) {
  return (
    <div className="stack md">
      {Array.from({ length: count }).map((_, i) => (
        <div className="skeleton" key={i} />
      ))}
    </div>
  );
}
