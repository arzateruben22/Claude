// More: everything that has no tab of its own, in short groups (Apple's inset lists). The rows are App.tsx's own `moreItems`,
// so a row added there shows up here; a key this file doesn't know goes in the last group.
import type { ReactNode } from 'react';
import { NxIco } from './icons';

const GROUPS = [['bar', 'ride'], ['activities', 'map', 'homes'], ['profile', 'goals', 'cast'], ['store'], ['settings', 'feedback', 'loop', 'credits']];
export function MorePage({ items, onSettings, onCredits }: { items: { key: string; node: ReactNode }[]; onSettings: () => void; onCredits: () => void }) {
  const all = [...items, { key: 'settings', node: <button type="button" onClick={onSettings}><NxIco name="sliders" />Settings</button> },
    // (owner, 2026-12-28) the map's credit left the venues' Paused panel: the credits are one tap from More
    { key: 'credits', node: <button type="button" onClick={onCredits}><NxIco name="info" />Credits</button> }];
  const known = GROUPS.flat(), rest = all.filter((m) => !known.includes(m.key)).map((m) => m.key);
  return (
    <div className="mp-more" aria-label="More">
      <h2>More</h2>
      {GROUPS.map((keys, i) => {
        const rows = [...(i === GROUPS.length - 1 ? [...keys, ...rest] : keys)].map((k) => all.find((m) => m.key === k)).filter((m): m is { key: string; node: ReactNode } => !!m);
        return rows.length > 0 && <div className="nx-card" key={i}>{rows.map((m) => <div className="nx-row" data-row={m.key} key={m.key}>{m.node}</div>)}</div>;
      })}
    </div>
  );
}
