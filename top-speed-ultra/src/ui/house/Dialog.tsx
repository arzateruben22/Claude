// The house's two accessible building blocks: a modal dialog (focus moves in, Tab stays in, Escape and the backdrop
// close it, focus goes back to what opened it) and a tab list (arrow keys, Home and End; the selected tab is the one
// in the Tab order).
import { useEffect, useId, useRef, type KeyboardEvent as RKey, type ReactNode } from 'react';

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])';

export function Dialog({ label, className = '', onClose, children, fallbackFocus }: {
  label: string; className?: string; onClose: () => void; children: ReactNode;
  /** where focus goes on close when the opener is gone (a crate just opened, say) */
  fallbackFocus?: () => HTMLElement | null;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose); close.current = onClose;
  const fb = useRef(fallbackFocus); fb.current = fallbackFocus;
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const el = ref.current!;
    (el.querySelector<HTMLElement>('[data-autofocus]') ?? el).focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close.current(); return; }
      if (e.key !== 'Tab') return;
      const f = [...el.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((x) => x.offsetParent !== null || x === document.activeElement);
      if (!f.length) { e.preventDefault(); return; }
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === el)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    el.addEventListener('keydown', key);
    return () => {
      el.removeEventListener('keydown', key);
      const back = opener && opener.isConnected ? opener : fb.current?.() ?? null;
      back?.focus({ preventScroll: true });
    };
  }, []);
  return (
    <div className="h-dlg-back" onMouseDown={(e) => { if (e.target === e.currentTarget) close.current(); }}>
      <div ref={ref} className={'h-dlg ' + className} role="dialog" aria-modal="true" aria-label={label} tabIndex={-1}>
        {children}
      </div>
    </div>
  );
}

export interface TabDef<T extends string> { id: T; label: ReactNode; name?: string }
export function Tabs<T extends string>({ tabs, value, onChange, label, idBase, className = '' }: {
  tabs: readonly TabDef<T>[]; value: T; onChange: (t: T) => void; label: string; idBase: string; className?: string;
}) {
  const key = (e: RKey<HTMLDivElement>) => {
    const i = tabs.findIndex((t) => t.id === value);
    const to = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? (i + 1) % tabs.length : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? (i - 1 + tabs.length) % tabs.length : e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : -1;
    if (to < 0) return;
    e.preventDefault();
    onChange(tabs[to].id);
    requestAnimationFrame(() => document.getElementById(`${idBase}-tab-${tabs[to].id}`)?.focus());
  };
  return (
    <div className={'h-tabs ' + className} role="tablist" aria-label={label} onKeyDown={key}>
      {tabs.map((t) => (
        <button key={t.id} type="button" role="tab" id={`${idBase}-tab-${t.id}`} aria-controls={`${idBase}-panel-${t.id}`}
          aria-selected={t.id === value} tabIndex={t.id === value ? 0 : -1} aria-label={t.name} onClick={() => onChange(t.id)}>
          {t.label}
        </button>
      ))}
    </div>
  );
}
export function TabPanel({ idBase, id, children, className = '' }: { idBase: string; id: string; children: ReactNode; className?: string }) {
  return <div role="tabpanel" id={`${idBase}-panel-${id}`} aria-labelledby={`${idBase}-tab-${id}`} className={className}>{children}</div>;
}

export const useIdBase = () => useId().replace(/:/g, '');
