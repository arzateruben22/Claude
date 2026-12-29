// The passport card inside a venue (progress.ts): a small pill that opens to the venue's ladder, stamps, time and today's
// caps. Plain DOM with inline styles, because the game's stylesheets are switched off while a venue's page is up (they
// share class names). Honest labels: the crowd is simulated, and progress is saved on this device.
import { Progress, passportVenue, LADDER, REGULAR_SECS, LEGEND_SECS, MEMBERSHIPS, VENUE_POINTS, MARKETER } from '../game/progress';

export interface VenueCard { update(active: boolean): void; say(text: string): void; dispose(): void }

const css = (el: HTMLElement, s: Partial<CSSStyleDeclaration>) => { Object.assign(el.style, s); return el; };
const mk = (tag: string, s: Partial<CSSStyleDeclaration>, text = '') => { const e = document.createElement(tag); css(e, s); if (text) e.textContent = text; return e; };
const fmtMin = (secs: number) => { const m = Math.floor(secs / 60); return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`; };

export function mountVenueCard(host: HTMLElement, id: string, pr: Progress): VenueCard {
  const v = passportVenue(id)!;
  const font = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  // (owner, 2026-12-09: "Fix ... the passport logo / banner") a compact pill at the top left, just under the venue HUD's
  // top-left group (Vega & Vinnie's "Tonight", My car and the queue; Lot 57's Car and, where the pill would reach it,
  // the top centre's name and crowd chip), opening downward. It sat at the foot (104 px
  // up, over the HUD's My car, chat and view pills) where a thumb starts the movement stick: the stick's ring and knob
  // were drawn under it (a white half-circle behind the pill) and a thumb landing on it opened the card instead of
  // walking. Its top follows that group (placed every quarter second and on a resize); it steps aside while a venue
  // sheet (pause, settings, Tonight, a person's card) is up, as those sheets cover the top-left.
  const root = mk('div', { position: 'fixed', top: 'calc(66px + env(safe-area-inset-top))', left: 'max(12px, env(safe-area-inset-left))', display: 'flex', flexDirection: 'column', alignItems: 'flex-start', zIndex: '2147483000', fontFamily: font, color: '#eaf2ff', maxWidth: 'min(300px, calc(100vw - 24px))', pointerEvents: 'none' });
  root.style.width = 'min(300px, calc(100vw - 24px))';
  root.dataset.passport = id;
  const pill = mk('button', { pointerEvents: 'auto', alignSelf: 'flex-start', display: 'inline-flex', alignItems: 'center', gap: '7px', minHeight: '36px', padding: '4px 12px 4px 10px', border: '1px solid rgba(160,200,255,.45)', borderRadius: '18px', background: 'rgba(8,14,28,.82)', color: '#eaf2ff', font: `600 12.5px/1.2 ${font}`, cursor: 'pointer', backdropFilter: 'blur(6px)', boxShadow: '0 3px 10px rgba(0,0,0,.28)', whiteSpace: 'nowrap' });
  (pill as HTMLButtonElement).type = 'button'; pill.setAttribute('aria-expanded', 'false'); pill.dataset.passportPill = '';
  const panel = mk('div', { pointerEvents: 'auto', display: 'none', marginTop: '6px', padding: '12px', overflowY: 'auto', maxHeight: 'calc(100vh - 140px)', border: '1px solid rgba(160,200,255,.35)', borderRadius: '12px', background: 'rgba(8,14,28,.9)', backdropFilter: 'blur(8px)', font: `400 12.5px/1.45 ${font}` });
  panel.dataset.passportPanel = '';
  // (owner, 2026-12-09: "take the passport off" in Vega & Vinnie's, owner-refs/briefs/vv-loading-hud-2026-12-09.md) where
  // the venue's page has a Tonight sheet (Vega & Vinnie's; Lot 57 has none, so its pill stays) the pill is off the HUD
  // and the card opens from a "Passport" row in that sheet instead; progress keeps counting and the stamp messages still
  // show under the top-left group
  const tonightRows = host.querySelector<HTMLElement>('#tonightSheet .trows');
  // (owner, 2026-12-15, from an iPhone at Diamond Boulevard: "take off the passport visit as well too") Lot 57's pill is
  // off the HUD too: the card opens from a Passport button in its pause sheet, above Resume
  const pauseGo = tonightRows ? null : host.querySelector<HTMLElement>('#pause .go[data-close]');
  if (tonightRows || pauseGo) pill.style.display = 'none';
  let row: HTMLButtonElement | null = null, rowText: HTMLElement | null = null, rowSub: HTMLElement | null = null;
  const msg = mk('div', { pointerEvents: 'none', marginTop: '6px', padding: '7px 11px', borderRadius: '10px', background: 'rgba(30,111,216,.92)', color: '#fff', font: `600 12.5px/1.35 ${font}`, display: 'none' });
  msg.dataset.passportMsg = ''; msg.setAttribute('role', 'status');
  root.append(pill, msg, panel);
  host.appendChild(root);
  // under the venue HUD's top-left group (and its status line, when that shows up there), and out of the way of a sheet
  const place = () => {
    let top = 0, sheet = false;
    // (and under the top centre's column where the pill would reach it: Lot 57's name, hours and crowd chip)
    const pr = pill.getBoundingClientRect(), x0 = pr.width > 0 ? pr.left : 12, x1 = pr.width > 0 ? pr.right : 212;
    for (const e of host.querySelectorAll<HTMLElement>('#tl, #status2, #tc > *')) {
      const r = e.getBoundingClientRect(), cs = getComputedStyle(e);
      if (r.width < 1 || r.height < 1 || cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) < 0.05 || r.top > innerHeight * 0.4 || r.left > x1 + 4 || r.right < x0 - 4) continue;
      top = Math.max(top, r.bottom);
    }
    for (const e of host.querySelectorAll<HTMLElement>('.sheet')) { if (getComputedStyle(e).display !== 'none') { sheet = true; break; } }
    if (top > 0) { const t = `${Math.round(top + 8)}px`; if (root.style.top !== t) root.style.top = t; }
    const vis = sheet ? 'hidden' : '';
    if (root.style.visibility !== vis) root.style.visibility = vis;
    const mh = `calc(100vh - ${Math.round((top || 66) + 60)}px)`;
    if (panel.style.maxHeight !== mh) panel.style.maxHeight = mh;
  };
  const placeT = window.setInterval(place, 250);
  addEventListener('resize', place);
  // a sheet opening or closing is answered at once: until 2026-12-21 the card waited for the next quarter second, and on a
  // busy phone longer, so a stamp's message could sit over the pause sheet for a moment
  const sheets = new MutationObserver(place);
  for (const e of host.querySelectorAll('.sheet')) sheets.observe(e, { attributes: true, attributeFilter: ['class', 'style', 'hidden'] });
  place();
  // a tap on the card is not a tap on the venue behind it
  for (const t of ['pointerdown', 'pointerup', 'touchstart', 'mousedown', 'click', 'keydown']) root.addEventListener(t, (e) => e.stopPropagation());
  let open = false, idle = false, msgT = 0;
  pill.onclick = () => { open = !open; render(); };
  root.addEventListener('keydown', (e) => { if (e.key === 'Escape' && open) { open = false; render(); } });
  let close: HTMLButtonElement | null = null;
  if (tonightRows) {
    row = document.createElement('button'); row.type = 'button'; row.className = 'trow'; row.dataset.passportRow = ''; row.setAttribute('aria-haspopup', 'dialog');
    row.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="3" width="14" height="18" rx="2"/><circle cx="12" cy="10" r="3"/><path d="M8.5 16.5h7"/></svg><span class="rt"><span></span><small></small></span><span class="chev" aria-hidden="true">›</span>';
    rowText = row.querySelector('.rt > span'); rowSub = row.querySelector('.rt > small');
    tonightRows.append(row);
    // the Tonight sheet down (through its own Close, so the venue knows), then the card at the top left
    row.addEventListener('click', () => { (host.querySelector<HTMLElement>('#tonightSheet [data-close]'))?.click(); open = true; place(); render(); close?.focus(); });
  } else if (pauseGo) {
    row = document.createElement('button'); row.type = 'button'; row.className = 'go'; row.dataset.passportRow = ''; row.setAttribute('aria-haspopup', 'dialog');
    Object.assign(row.style, { background: 'transparent', color: 'var(--cream, #f3e6c4)', border: '2px solid currentColor', marginBottom: '8px' });
    row.innerHTML = '<span class="rt"><span></span> <small style="opacity:.75;font-weight:500"></small></span>';
    rowText = row.querySelector('.rt > span'); rowSub = row.querySelector('.rt > small');
    pauseGo.before(row);
    // Resume (through the sheet's own button, so the page unpauses), then the card at the top left
    row.addEventListener('click', () => { pauseGo.click(); open = true; place(); render(); close?.focus(); });
  }

  function render() {
    const p = pr.pass(id), st = pr.stampList(id), rung = p.rung;
    const found = st.spots.filter((x) => x.found).length + st.actions.filter((x) => x.found).length + (st.visit ? 1 : 0), total = st.spots.length + st.actions.length + 1;
    pill.textContent = '';
    const dot = mk('span', { width: '9px', height: '9px', borderRadius: '50%', background: idle ? '#8a96aa' : '#5eb8ff', boxShadow: idle ? 'none' : '0 0 8px #5eb8ff' });
    pill.append(dot, mk('span', {}, `Passport · ${LADDER[rung]}`), mk('span', { opacity: '.75', fontWeight: '500' }, `${found}/${total}`));
    pill.setAttribute('aria-expanded', String(open));
    if (rowText && rowSub) { rowText.textContent = `Passport · ${LADDER[rung]}`; rowSub.textContent = `${found} of ${total} stamps · saved on this device`; }
    panel.style.display = open ? 'block' : 'none';
    if (!open) return;
    panel.textContent = '';
    panel.append(mk('div', { font: `700 14px/1.3 ${font}`, marginBottom: '2px' }, v.name), mk('div', { opacity: '.7', marginBottom: '8px' }, `${v.note} · simulated crowd`));
    // the ladder
    const ladder = mk('div', { display: 'flex', gap: '4px', marginBottom: '8px' });
    for (let i = 1; i <= 3; i++) ladder.append(mk('div', { flex: '1', textAlign: 'center', padding: '5px 2px', borderRadius: '8px', font: `600 11px/1.2 ${font}`, background: rung >= i ? '#1e6fd8' : 'rgba(255,255,255,.08)', color: rung >= i ? '#fff' : '#9fb0c9' }, LADDER[i]));
    panel.append(ladder);
    // stamps
    const grid = mk('div', { display: 'flex', flexWrap: 'wrap', gap: '5px', marginBottom: '8px' });
    const stamp = (label: string, on: boolean) => mk('span', { padding: '3px 8px', borderRadius: '12px', border: `1px solid ${on ? '#5eb8ff' : 'rgba(255,255,255,.2)'}`, background: on ? 'rgba(94,184,255,.18)' : 'transparent', color: on ? '#eaf2ff' : '#8a96aa', font: `500 11.5px/1.3 ${font}` }, (on ? '✓ ' : '') + label);
    grid.append(stamp('First visit', st.visit));
    for (const x of st.spots) grid.append(stamp(x.label, x.found));
    for (const x of st.actions) grid.append(stamp(x.label, x.found));
    panel.append(grid);
    // time and the next rung
    const secs = p.seconds, goal = rung < 2 ? REGULAR_SECS : LEGEND_SECS, left = st.spots.filter((x) => !x.found).length;
    const next = rung >= 3 ? 'Local legend reached: the ' + v.legend.name + ' paint is yours' : rung < 2 ? `Regular: ${left ? `${left} more spot${left === 1 ? '' : 's'} and ` : ''}${fmtMin(Math.max(0, REGULAR_SECS - secs))} more here` : `Local legend: ${fmtMin(Math.max(0, LEGEND_SECS - secs))} more here`;
    panel.append(mk('div', { marginBottom: '4px' }, `Active time here: ${fmtMin(secs)}${rung < 3 ? ` of ${fmtMin(goal)}` : ''}`));
    const bar = mk('div', { height: '5px', borderRadius: '3px', background: 'rgba(255,255,255,.12)', overflow: 'hidden', marginBottom: '6px' });
    bar.append(mk('div', { height: '100%', width: `${Math.min(100, (secs / goal) * 100)}%`, background: '#5eb8ff' }));
    panel.append(bar, mk('div', { marginBottom: '8px' }, next));
    const t = pr.venueToday();
    panel.append(mk('div', { opacity: '.85' }, `Road Points from venues today: ${t.points.toFixed(1)} / ${VENUE_POINTS.perDay}`));
    if (id === 'stoppage' && pr.hasAccess('stoppage')) panel.append(mk('div', { opacity: '.85' }, `Marketer cash today: ${Math.floor(t.cash)} / ${MARKETER.perDay}`));
    if (MEMBERSHIPS[id] && !pr.hasAccess(id)) panel.append(mk('div', { opacity: '.85' }, 'Not a member yet'));
    panel.append(mk('div', { opacity: '.6', marginTop: '8px', fontSize: '11.5px' }, 'Only active time counts: walking, sitting, ordering, talking. Paused or idle time does not. Saved on this device.'));
    // opened from Tonight's row (no pill to tap again): a Close of its own
    // (made once and moved back in, so the button the player is pressing is never swapped out by the per-second redraw)
    if (row) {
      if (!close) {
        close = mk('button', { display: 'block', width: '100%', minHeight: '44px', marginTop: '10px', border: '0', borderRadius: '10px', background: '#eaf2ff', color: '#0a1222', font: `700 14px/1 ${font}`, cursor: 'pointer' }, 'Close') as HTMLButtonElement;
        close.type = 'button'; close.dataset.passportClose = '';
        close.onclick = () => { open = false; render(); };
      }
      panel.append(close);
    }
  }
  render();
  return {
    update(active) { if (idle === !active && !open) return; idle = !active; render(); },
    say(text) { msg.textContent = text; msg.style.display = 'block'; clearTimeout(msgT); msgT = window.setTimeout(() => { msg.style.display = 'none'; }, 4200); render(); },
    dispose() { clearTimeout(msgT); clearInterval(placeT); sheets.disconnect(); removeEventListener('resize', place); root.remove(); row?.remove(); },
  };
}
