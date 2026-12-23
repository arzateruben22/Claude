import { useLayoutEffect, useRef, type KeyboardEvent, type ReactNode } from 'react';
import type { RoomId } from '../../game/house';

// Use the browser's modal focus boundary. A key pressed in the editor must
// never trigger a walk, pause or camera change in the scene underneath.
export function Dialog({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const opener = document.activeElement;
    const el = ref.current!;
    el.showModal();
    return () => {
      el.close();
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);
  return (
    <dialog className="h-dlg" ref={ref} role="dialog" aria-modal="true" aria-label="Decorate Orangewood Studio"
      onCancel={e => { e.preventDefault(); onClose(); }}
      onKeyDown={e => e.stopPropagation()}
      onClick={e => {
        if (e.target !== e.currentTarget) return;
        const r = e.currentTarget.getBoundingClientRect();
        if (e.clientX < r.left || e.clientY < r.top || e.clientX > r.right || e.clientY > r.bottom) onClose();
      }}>
      {children}
    </dialog>
  );
}

export function Tabs({ tabs, value, onChange, idBase }: {
  tabs: readonly { id: RoomId; name: string }[]; value: RoomId;
  onChange: (id: RoomId) => void; idBase: string;
}) {
  const key = (e: KeyboardEvent<HTMLDivElement>) => {
    const i = tabs.findIndex(t => t.id === value);
    const to = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? (i + 1) % tabs.length
      : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? (i - 1 + tabs.length) % tabs.length
      : e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : -1;
    if (to < 0) return;
    e.preventDefault();
    onChange(tabs[to].id);
    document.getElementById(idBase + '-' + tabs[to].id)?.focus();
  };
  return (
    <div className="h-tabs" role="tablist" aria-label="Room" onKeyDown={key}>
      {tabs.map(t =>
        <button key={t.id} type="button" role="tab" data-room={t.id} id={idBase + '-' + t.id}
          aria-controls={idBase + '-panel'} aria-selected={t.id === value} tabIndex={t.id === value ? 0 : -1}
          onClick={() => onChange(t.id)}>{t.name}</button>)}
    </div>
  );
}
