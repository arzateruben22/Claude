// The one notice on screen (notices.ts holds the queue; notices.css the look). The menu's own style
// (owner-refs/images/sunday-list-2026-12-17/menu-iphone-2026-12-17.png): a slanted dark glass card like the mode cards,
// the italic heavy title, a wide-tracked caps eyebrow, the ice-blue lit edge (red for an alert, mint for a reward).
// One place per screen: under the menu bar; in a drive between the instruments and the windscreen, never over the speed,
// the pedals, the steering or the heat rail (notices.css). A tap, the close button or Escape (with focus on it) dismisses
// it. It never takes focus; if focus was on it when it goes, focus goes back where it came from. The region is
// aria-live; an alert is role="alert". Its text content is the line as given (eyebrow and count are drawn by CSS).
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { LABEL, split, type NoticeQueue } from './notices';
import './notices.css';

export function Notices({ queue, place }: { queue: NoticeQueue; place: 'menu' | 'drive' }) {
  const [, rerender] = useState(0);
  useEffect(() => queue.subscribe(() => rerender((n) => n + 1)), [queue]);
  const n = queue.current;
  const box = useRef<HTMLDivElement>(null), from = useRef<HTMLElement | null>(null), focusedIn = useRef(false);
  // focus handling: remember where focus came from when it enters; when the notice goes (dismissed or timed out) with
  // focus on it, give focus back there
  const giveBack = () => { const f = from.current; focusedIn.current = false; from.current = null; if (f?.isConnected) f.focus(); };
  useEffect(() => {
    if (focusedIn.current && (!document.activeElement || document.activeElement === document.body)) giveBack();
    focusedIn.current = false; from.current = null;
  }, [n?.id]);
  const close = () => { if (!n) return; if (focusedIn.current) giveBack(); queue.dismiss(n.id); };
  const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && n?.dismissible) { e.stopPropagation(); e.preventDefault(); close(); } };
  const [title, detail] = n ? split(n.text) : ['', ''];
  return (
    <div className="toasts notices" data-place={place} aria-live="polite" aria-atomic="false">
      {n && (
        <div key={n.id} ref={box} className={`toast notice ${n.tone}`} data-prio={n.prio} role={n.prio === 'critical' ? 'alert' : 'status'}
          data-count={n.count > 1 ? `×${n.count}` : undefined} data-long={!detail && n.text.length > 60 ? '' : undefined}
          onFocus={(e) => { focusedIn.current = true; if (!from.current && e.relatedTarget instanceof HTMLElement && !box.current?.contains(e.relatedTarget)) from.current = e.relatedTarget; }}
          onBlur={(e) => { if (e.relatedTarget && !box.current?.contains(e.relatedTarget as Node)) focusedIn.current = false; }}
          onKeyDown={key} onClick={() => n.dismissible && close()}>
          <span className="notice-text" data-label={LABEL[n.prio]}>
            <b>{title}</b>{detail && <><span className="notice-sep"> · </span><span className="notice-detail">{detail}</span></>}
          </span>
          {n.dismissible && (
            <button type="button" className="notice-x" aria-label="Dismiss" onClick={(e) => { e.stopPropagation(); close(); }}>
              <svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M5 5l10 10M15 5L5 15" /></svg>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
