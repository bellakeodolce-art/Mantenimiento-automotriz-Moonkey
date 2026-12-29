import { useEffect, useRef } from 'react';
import { AlertTriangle, CheckCircle2, Loader2, RefreshCw } from 'lucide-react';

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function focusablesIn(container) {
  return [...container.querySelectorAll(FOCUSABLE_SELECTOR)].filter((el) => el.getClientRects().length > 0);
}

// Atrapa el foco dentro del diálogo, bloquea el scroll del fondo, cierra con
// Escape y devuelve el foco al elemento que abrió el modal al cerrarlo.
function useFocusTrap(ref, { onClose, returnFocusRef } = {}) {
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    const container = ref.current;
    if (!container) return undefined;
    const previousActive = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    if (!container.contains(document.activeElement)) {
      const initial = container.querySelector('[data-autofocus]') || focusablesIn(container)[0];
      initial?.focus();
    }

    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current?.();
        return;
      }
      if (event.key !== 'Tab') return;
      const items = focusablesIn(container);
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (!container.contains(document.activeElement)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      } else if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown, true);

    return () => {
      document.removeEventListener('keydown', onKeyDown, true);
      document.body.style.overflow = previousOverflow;
      const trigger = returnFocusRef?.current || previousActive;
      if (trigger && document.contains(trigger) && typeof trigger.focus === 'function') {
        trigger.focus();
      }
    };
  }, [ref, returnFocusRef]);
}

export function Modal({ labelledBy, onClose, returnFocusRef, children }) {
  const ref = useRef(null);
  useFocusTrap(ref, { onClose, returnFocusRef });
  return (
    <div
      ref={ref}
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby={labelledBy}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose?.();
      }}
    >
      {children}
    </div>
  );
}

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
    <div className="loading-screen" role="status" aria-live="polite">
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
