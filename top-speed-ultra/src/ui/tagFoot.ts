// Cops & Robbers while you walk (the Diamond Boulevard stash, the brief's step 7): the round's clock, the score and
// what matters on foot (the stash's distance, the Cop at the lot entrance), in one small strip over the walking page.
// Plain DOM with inline styles, because the game's stylesheets are off while a venue's page is up (progressVenue.ts
// does the same). The round itself is stepped by the game (Game.tagFootStep); this only shows it.
import { clock, money } from '../game/copsRobbers';

export interface TagFootView {
  you: number; rival: number; left: number; last: boolean; robber: boolean;
  /** metres to the stash (null: not for you now) */
  stash: number | null;
  /** the stash taken on this walk */
  took: boolean;
  /** the Cop: seconds until it reaches the lot entrance (0: there), and how long it has waited */
  copEta: number | null; door: number;
  /** the Cop took the bag at the entrance on this walk */
  lost: boolean;
  /** the round is over (its card shows back in the car) */
  over: boolean;
}
export interface TagFoot { update(v: TagFootView): void; dispose(): void; readonly el: HTMLElement }

const font = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const mono = 'ui-monospace, "SF Mono", Menlo, Consolas, monospace';

export function mountTagFoot(host: HTMLElement): TagFoot {
  const root = document.createElement('div');
  root.dataset.tagFoot = '';
  root.setAttribute('role', 'group'); root.setAttribute('aria-label', 'Cops & Robbers');
  Object.assign(root.style, {
    position: 'fixed', top: 'calc(10px + env(safe-area-inset-top))', right: 'max(10px, env(safe-area-inset-right))', zIndex: '2147483000',
    width: '172px', padding: '6px 8px 7px', borderRadius: '10px', pointerEvents: 'none', color: '#f6fbff', background: 'rgba(8,19,33,.94)',
    boxShadow: 'inset 0 0 0 1px #526072, inset 0 3px 0 #ffcf4a', font: `600 12px/1.2 ${font}`, display: 'grid', gap: '3px',
  } as Partial<CSSStyleDeclaration>);
  const row = (s: Partial<CSSStyleDeclaration> = {}) => { const e = document.createElement('div'); Object.assign(e.style, { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px', whiteSpace: 'nowrap' }, s); root.appendChild(e); return e; };
  const top = row(), score = row({ fontSize: '11px', color: '#d7e4f5' }), note = row({ justifyContent: 'flex-start', minHeight: '16px', font: `700 12px/1.15 ${mono}` });
  const role = document.createElement('span'), time = document.createElement('time');
  Object.assign(role.style, { font: `800 12.5px/1 ${font}`, letterSpacing: '.06em', textTransform: 'uppercase' });
  Object.assign(time.style, { padding: '2px 6px', borderRadius: '6px', font: `700 13px/1 ${mono}`, color: '#081321', background: '#e9f1fb' });
  top.append(role, time);
  host.appendChild(root);
  let last = '';
  return {
    el: root,
    update(v) {
      const side = v.robber ? '#ffcf4a' : '#5aa9ff';
      const status = v.over ? 'Time · back to your car'
        : v.lost ? 'Cop took the bag at the gate'
        : v.robber && v.copEta !== null && v.copEta <= 0 ? `Cop at the gate · ${Math.max(0, Math.ceil(5 - v.door))}`
        : v.took ? (v.robber && v.copEta !== null ? `+$500 · Cop in ${Math.ceil(v.copEta)} s` : 'Stash +$500 · +0:15')
        : v.stash !== null ? `Stash · ${Math.round(v.stash)} m`
        : v.robber && v.copEta !== null ? `Cop on the way · ${Math.ceil(v.copEta)} s` : '';
      const key = [v.robber, clock(v.left), v.last, Math.round(v.you), Math.round(v.rival), status].join('|');
      if (key === last) return;
      last = key;
      root.style.boxShadow = `inset 0 0 0 1px #526072, inset 0 3px 0 ${side}`;
      role.textContent = v.robber ? 'Robber · on foot' : 'Cop · on foot'; role.style.color = side;
      time.textContent = clock(v.left); time.style.background = v.last ? '#ffb02e' : '#e9f1fb';
      score.textContent = `You ${money(v.you)} · ${money(v.rival)} Rival`;
      note.textContent = status;
      note.style.color = v.lost || (v.robber && v.copEta !== null && v.copEta <= 0) ? '#ff8a3d' : v.took ? '#ffcf4a' : side;
    },
    dispose() { root.remove(); },
  };
}
