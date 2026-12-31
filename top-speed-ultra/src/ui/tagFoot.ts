// Cops & Robbers while you walk at Diamond Boulevard: the round's clock, the score and what matters on foot (the three
// splashes, the stash, the other side, the bag on the ground) in one small strip over the walking page; the SPLASH button
// for the right thumb; one line at a time; the paint at the edges of your view when you are splashed; the result.
// Plain DOM with inline styles, because the game's stylesheets are off while a venue's page is up (progressVenue.ts
// does the same). The round itself is Game.tagRoundFor's; this only shows it.
import { distanceUS, feet } from './units';
import { clock, money } from '../game/copsRobbers';

export interface TagFootView {
  you: number; rival: number; left: number; last: boolean; robber: boolean;
  /** metres to the stash (null: not for you now) */
  stash: number | null;
  /** the stash taken on this walk */
  took: boolean;
  /** the Cop at the lot entrance (only where it has no way in): seconds until it is there (0: there), and its wait */
  copEta: number | null; door: number;
  /** the Cop took the bag at the entrance on this walk */
  lost: boolean;
  /** the round is over */
  over: boolean;
  /** the paint: splashes on the bag holder, your tank (0..4), the other side in reach, the bag loose and who popped it */
  count: number; tank: number; fair: boolean; loose: boolean; byMe: boolean; onMe: number; slow: boolean;
  line: string;
  /** the way to the bag on the ground, or to the other side */
  to: { metres: number; turn: number } | null;
  /** the computer is out of its car (and where: footBot.ts FootPhase); `walking`: the round is played on foot */
  chase: boolean; walking: boolean; phase: string;
  result: null | { win: boolean; you: number; rival: number; text: string; streak: number; newBest: boolean };
}
export interface TagFoot { update(v: TagFootView): void; dispose(): void; readonly el: HTMLElement }

const font = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const mono = 'ui-monospace, "SF Mono", Menlo, Consolas, monospace';
const BLUE = '#5aa9ff', GOLD = '#ffcf4a';
const SPLAT = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'%3E%3Cpath d='M50 6c7 0 8 14 15 16s16-9 22-4-4 15-2 22 13 8 13 15-13 6-16 13 8 16 2 21-14-5-21-2-5 13-13 13-7-12-14-14-15 8-20 3 5-14 2-21S3 60 3 52s14-6 16-13-9-14-4-20 13 4 20 1S43 6 50 6z'/%3E%3Ccircle cx='92' cy='9' r='5'/%3E%3Ccircle cx='7' cy='88' r='6'/%3E%3C/svg%3E")`;   // (tag-hud.css's own)
// what the venue's own controls do in a round: the act key (Drive) moves 12 px over SPLASH, or left of it on its side;
// the view switch, the place plate, the second key and the first-visit hint step aside; the strip sits between Car and pause. Off again with the round.
const CSS = `
.tag-foot-live #viewBtn, .tag-foot-live #act2, .tag-foot-live #hint, .tag-foot-live #segView, .tag-foot-live #tc { display: none !important; }
.tag-foot-card #viewBtn { display: none !important; }
#car[data-run] { color: #e2eeff; background: #0c1b30; border: 2px solid #99c6ff; padding-inline: 12px; }
#car[data-run="Stash"], #car[data-run="Bag"] { color: #281900; background: #ffcf4a; border-color: #fff1a4; box-shadow: 0 3px 14px #25190066; }
#car[data-run]:not([data-run="Car"]) svg { display: none; }
#car[data-run]:not([data-run="Car"])::before { content: '$'; color: #ffcf4a; background: #362411; width: 19px; height: 19px; border-radius: 50%; font: 900 14px/19px ${font}; text-align: center; }
[data-tag-runner] { position: fixed; top: 0; left: 0; width: 26px; height: 16px; z-index: 2147481000; pointer-events: none; filter: drop-shadow(0 1px 3px #06101d) drop-shadow(0 0 4px currentColor); }
[data-tag-runner]::before { content: ''; display: block; background: currentColor; width: 100%; height: 100%; clip-path: polygon(0 0,50% 36%,100% 0,100% 43%,50% 100%,0 43%); }
.tag-foot-live #act { right: calc(22px + env(safe-area-inset-right)) !important; bottom: calc(140px + env(safe-area-inset-bottom)) !important; }
[data-tag-splash] { position: fixed; right: calc(18px + env(safe-area-inset-right)); bottom: calc(44px + env(safe-area-inset-bottom)); width: 84px; height: 84px; padding: 0; border: 0; border-radius: 50%; z-index: 2147483000;
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 1px; cursor: pointer; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-tap-highlight-color: transparent;
  font: 800 13.5px/1 ${font}; letter-spacing: .03em; text-transform: uppercase; color: var(--ink); box-shadow: 0 0 0 2px #06101dcc, 0 5px 14px #0007;
  background: radial-gradient(circle at 36% 26%, #ffffff4d, transparent 42%), radial-gradient(circle, var(--p) 0 62%, transparent 63%), conic-gradient(#fff var(--tank), #0b1626 0); }
[data-tag-splash][data-fair] { box-shadow: 0 0 0 3px #fff, 0 0 22px 6px var(--p); }
[data-tag-splash][data-empty] svg { opacity: .5; }
[data-tag-splash]:active { transform: scale(.93); }
[data-tag-splash]:focus-visible { outline: 3px solid #fff; outline-offset: 3px; }
@media (max-height: 500px) {
  .tag-foot-live #act { right: calc(114px + env(safe-area-inset-right)) !important; bottom: calc(34px + env(safe-area-inset-bottom)) !important; }
  [data-tag-splash] { bottom: calc(30px + env(safe-area-inset-bottom)); }
}`;

export function mountTagFoot(host: HTMLElement, press: (down: boolean) => void = () => {}, still = false): TagFoot {
  const box = document.createElement('div'), css = document.createElement('style');
  css.textContent = CSS; box.append(css); host.appendChild(box);
  const root = document.createElement('div');
  root.dataset.tagFoot = '';
  root.setAttribute('role', 'group'); root.setAttribute('aria-label', 'Cops & Robbers');
  Object.assign(root.style, {
    position: 'fixed', top: 'calc(10px + env(safe-area-inset-top))', right: 'calc(72px + env(safe-area-inset-right))', zIndex: '2147483000',
    width: '184px', padding: '6px 8px 7px', borderRadius: '10px', pointerEvents: 'none', color: '#f6fbff', background: 'rgba(8,19,33,.94)',
    boxShadow: 'inset 0 0 0 1px #526072, inset 0 3px 0 #ffcf4a', font: `600 12px/1.2 ${font}`, display: 'grid', gap: '4px', boxSizing: 'border-box',
  } as Partial<CSSStyleDeclaration>);
  const row = (s: Partial<CSSStyleDeclaration> = {}) => { const e = document.createElement('div'); Object.assign(e.style, { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px', whiteSpace: 'nowrap' }, s); root.appendChild(e); return e; };
  const top = row(), score = row({ fontSize: '11px', color: '#d7e4f5' }), mid = row({ minHeight: '16px' }), note = row({ justifyContent: 'flex-start', minHeight: '15px', font: `700 12px/1.15 ${mono}` });
  note.dataset.tagFootLine = ''; note.setAttribute('role', 'status');
  const role = document.createElement('span'), time = document.createElement('time');
  Object.assign(role.style, { font: `800 12.5px/1 ${font}`, letterSpacing: '.05em', textTransform: 'uppercase' });
  Object.assign(time.style, { padding: '2px 6px', borderRadius: '6px', font: `700 13px/1 ${mono}`, color: '#081321', background: '#e9f1fb' });
  top.append(role, time);
  // three drops of paint: the splashes on whoever has the bag
  const drops = document.createElement('span'); drops.setAttribute('role', 'img'); Object.assign(drops.style, { display: 'inline-flex', gap: '4px' });
  const drop = [0, 1, 2].map(() => { const i = document.createElement('i'); Object.assign(i.style, { width: '12px', height: '12px', borderRadius: '50% 50% 50% 50% / 60% 60% 40% 40%', boxShadow: `inset 0 0 0 1.5px ${BLUE}` }); drops.append(i); return i; });
  const to = document.createElement('span'), arrow = document.createElement('span'), far = document.createElement('span');
  Object.assign(to.style, { display: 'inline-flex', alignItems: 'center', gap: '4px', font: `700 13px/1 ${mono}` });
  arrow.innerHTML = '<svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" style="display:block"><path d="M12 1 22 22 12 17 2 22Z" fill="currentColor"/></svg>';
  to.append(arrow, far); mid.append(drops, to);
  box.appendChild(root);

  const key = document.createElement('button'); key.type = 'button'; key.dataset.tagSplash = ''; key.setAttribute('aria-label', 'Splash paint');
  key.innerHTML = '<svg viewBox="0 0 24 24" width="32" height="32" aria-hidden="true" style="display:block"><path d="M11 1.5c3.4 4.6 6.2 7.9 6.2 11.3a6.2 6.2 0 0 1-12.4 0C4.8 9.4 7.6 6.1 11 1.5z" fill="currentColor"/><circle cx="19.6" cy="18.4" r="2.6" fill="currentColor"/><circle cx="20" cy="6.5" r="1.7" fill="currentColor"/><circle cx="4" cy="21" r="1.7" fill="currentColor"/></svg><span>Splash</span>';
  let id: number | null = null;
  const up = (e: PointerEvent) => { if (id !== e.pointerId) return; id = null; press(false); };
  key.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); if (id !== null) return; id = e.pointerId; try { key.setPointerCapture(e.pointerId); } catch { /* fine */ } press(true); });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) key.addEventListener(n, up);
  key.addEventListener('contextmenu', (e) => e.preventDefault());
  // (a keyboard or a screen reader on the button itself: a click with no pointer behind it)
  key.addEventListener('click', (e) => { if (e.detail === 0) { press(true); press(false); } });
  key.style.display = 'none'; box.appendChild(key);

  // paint at the edges of your view for a second when you are splashed, never over the middle; none with reduced motion
  const paint = document.createElement('div'); paint.dataset.tagPaint = ''; paint.setAttribute('aria-hidden', 'true');
  Object.assign(paint.style, { position: 'fixed', inset: '0', overflow: 'hidden', pointerEvents: 'none', opacity: '0', zIndex: '2147482000' });
  for (const [side, y, w, turn] of [['left', 26, 22, 0], ['left', 41, 13, 60], ['left', 52, 22, 140], ['right', 22, 22, 200], ['right', 36, 12, 0], ['right', 46, 22, 300]] as const) {
    const i = document.createElement('i');
    Object.assign(i.style, { position: 'absolute', top: y + '%', [side]: w < 20 ? '1%' : '-5%', width: w + '%', maxWidth: '15vh', aspectRatio: '1', transform: `rotate(${turn}deg)`, webkitMask: `${SPLAT} center / contain no-repeat`, mask: `${SPLAT} center / contain no-repeat`,
      background: 'radial-gradient(circle at 38% 32%, #ffffffb0 0 5%, transparent 7%), radial-gradient(circle at 50% 50%, transparent 30%, #0003 72%), var(--p)' });
    paint.append(i);
  }
  box.appendChild(paint);

  const card = document.createElement('section'); card.dataset.tagFootResult = ''; card.setAttribute('role', 'status');
  Object.assign(card.style, { position: 'fixed', left: '50%', top: 'calc(108px + env(safe-area-inset-top))', transform: 'translateX(-50%)', width: 'min(322px, calc(100vw - 24px))', boxSizing: 'border-box', padding: '11px 13px 12px', borderRadius: '12px', pointerEvents: 'none', display: 'none', zIndex: '2147483000',
    color: '#f6fbff', background: 'linear-gradient(116deg, #10263bfa, #060d19f7 75%)', font: `600 13px/1.3 ${font}` } as Partial<CSSStyleDeclaration>);
  box.appendChild(card);

  let last = '', onMe = -1, cardT = 0;
  return {
    el: root,
    update(v) {
      if (v.onMe !== onMe) {
        if (onMe >= 0 && v.onMe > onMe && !still) { paint.style.setProperty('--p', v.robber ? '#2f8dff' : '#ffb51f'); paint.animate([{ opacity: 1, transform: 'scale(1.12)' }, { opacity: 1, transform: 'none', offset: 0.12 }, { opacity: 1, offset: 0.65 }, { opacity: 0, transform: 'translateY(2%)' }], { duration: 1050, easing: 'ease-in' }); }
        onMe = v.onMe;
      }
      const side = v.robber ? GOLD : BLUE;
      const running = !!host.querySelector('#car[data-running]');
      const drive = !!host.querySelector('#act.on[aria-label="Drive"]');
      const status = v.over ? 'Time'
        : v.lost ? 'Cop took the bag'
        : v.loose ? running ? 'Grab the bag' : 'Tap Bag to grab it'
        : v.robber && v.copEta !== null && v.copEta <= 0 ? `Cop at the gate · ${Math.max(0, Math.ceil(5 - v.door))}`
        : v.slow ? 'Splashed · slowed'
        : !v.robber && v.phase === 'car' ? (drive ? 'Tap Drive' : 'Back to your car')
        : v.took && v.robber ? (drive ? '+$500 · Tap Drive' : running ? '+$500 · Back to car' : '+$500 · Tap Car')
        : v.stash !== null ? `${running ? 'Stash' : 'Tap Stash'} · ${feet(v.stash)} ft`
        : v.robber && v.copEta !== null ? `Cop in ${Math.ceil(v.copEta)} s`
        : v.robber ? 'Back to your car' : v.walking ? '3 splashes pop the bag' : '';
      const live = !v.over && v.walking, tank = Math.round(v.tank * 25);
      if (key.style.getPropertyValue('--tank') !== tank + '%') key.style.setProperty('--tank', tank + '%');
      const next = [v.robber, clock(v.left), v.last, Math.round(v.you), Math.round(v.rival), status, v.count, v.loose, v.fair, v.tank < 1, live, v.to ? v.to.metres + '|' + v.to.turn.toFixed(1) : '', v.chase, !!v.result].join('|');
      if (next === last) return;
      last = next;
      host.classList.toggle('tag-foot-live', live);
      root.style.boxShadow = `inset 0 0 0 1px #526072, inset 0 3px 0 ${side}`;
      role.textContent = v.loose ? 'Bag loose' : v.robber ? 'Robber · Run' : 'Cop · Splash'; role.style.color = side;
      time.textContent = clock(v.left); time.style.background = v.last ? '#ffb02e' : '#e9f1fb';
      score.textContent = `You ${money(v.you)} · ${money(v.rival)} CPU`;
      mid.style.display = live ? 'flex' : 'none';
      drops.setAttribute('aria-label', `${v.count} of 3 splashes on ${v.robber ? 'you' : 'the Robber'}`);
      drop.forEach((d, i) => { d.style.background = i < v.count ? BLUE : 'transparent'; });
      to.style.visibility = v.to && (v.chase || v.loose) ? 'visible' : 'hidden'; to.style.color = v.loose || !v.robber ? GOLD : BLUE;
      if (v.to) { arrow.style.transform = `rotate(${v.to.turn}rad)`; far.textContent = (v.robber && !v.loose ? 'Cop ' : 'Bag ') + distanceUS(v.to.metres); }
      note.textContent = status;
      note.style.color = v.lost || v.slow || (v.robber && v.copEta !== null && v.copEta <= 0) ? '#ff8a3d' : v.took && v.robber ? GOLD : side;
      key.style.display = live ? 'flex' : 'none';
      key.toggleAttribute('data-fair', v.fair); key.toggleAttribute('data-empty', v.tank < 1);
      key.style.setProperty('--p', v.robber ? '#ffb51f' : '#1564d6'); key.style.setProperty('--ink', v.robber ? '#241500' : '#fff');
      if (v.result && !cardT) {
        const r = v.result, k = document.createElement('span'), h = document.createElement('h2'), p = document.createElement('p'), q = document.createElement('p');
        k.textContent = 'Cops & Robbers · vs the computer'; Object.assign(k.style, { color: '#9be6ff', font: `700 11px/1.2 ${mono}`, textTransform: 'uppercase' });
        h.textContent = r.win ? `You win ${money(r.you)} – ${money(r.rival)}` : `Lost by ${money(r.rival - r.you)}`; Object.assign(h.style, { margin: '4px 0 0', font: `italic 800 20px/1.15 ${font}`, textTransform: 'uppercase', color: r.win ? GOLD : '#fff' });
        p.textContent = [r.win ? `Streak ${r.streak}` : `${money(r.you)} – ${money(r.rival)}`, r.newBest ? 'New best' : '', r.text].filter(Boolean).join(' · '); q.textContent = 'Go again from your car';
        for (const e of [p, q]) Object.assign(e.style, { margin: '3px 0 0', fontSize: '12.5px', color: '#dce7fb' });
        card.replaceChildren(k, h, p, q); card.style.boxShadow = `inset 0 0 0 1px ${r.win ? '#c9a23a' : '#526882'}, inset 0 3px 0 ${r.win ? GOLD : BLUE}, 0 6px 16px #02061255`; card.style.display = 'block';
        host.classList.add('tag-foot-card');   // (your own eyes until the card goes)
        root.style.display = 'none';
        cardT = window.setTimeout(() => { card.style.display = 'none'; host.classList.remove('tag-foot-card'); }, 8000);   // (ignored for 8 s: just the walk again)
      }
    },
    dispose() { clearTimeout(cardT); press(false); host.classList.remove('tag-foot-live', 'tag-foot-card'); box.remove(); },
  };
}
