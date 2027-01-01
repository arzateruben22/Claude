// The heads-up display. It never re-renders: the game writes straight into these elements ten times a second.
//
// The condensed HUD (owner, 2026-10-22: "way too much going on on the hud interface, condense everything seamlessly";
// HUD_POV_SPEC sections 1, 2 and 4). On a phone every readout lives in one glass plate top left: line 1 the speed and
// the gear with the revs as a thin bar under them, line 2 the mode's numbers, with a
// route the guidance and destination lines. The compass is the ring round the round map (App.tsx draws the map), and
// the road's name is the plate's last line. The clock and the temperature leave the driving HUD for the pause screen (and, on
// a desktop, a caption over the map dial). On a desktop the plate is `display: contents` and its parts keep the
// reference layout: one column top left (`.hud-tl`: the navigation panel, the manoeuvre and the destination as one, then
// the numbers), the speed block bottom right.
//
// Nothing with words opens over the road (owner, 2026-12-27: "The message pop ups are a little distracting when playing, put those
// elsewhere"): every message of a drive is the last line of the top-left card (`.hud-msg`).
//
// The readouts sit in `.hud-read`, hidden from assistive tech (they change ten times a second); the ability button is
// outside it, so a screen reader and the keyboard reach it. The root carries what the CSS keys off: `data-view` (the
// camera in use), `data-live-cluster` (the car's own display shows the speed: the HUD drops its duplicate in the seat),
// `data-wake` (something worth a look: a desktop's Minimal HUD brings the map back for it) and `data-fast` (past FAST_ON mph, until under FAST_OFF: a phone's map steps aside).
//
// The new HUD (owner, 2026-11-23; one layout: hud-layout.css, and since 2026-12-22 one look, the Neon HUD, for Retro Low
// and Ultra: hud-neon.css with the speed's arc in NeonSpeed.tsx; scoped to .app[data-skin]): the round keys carry their icons (the ability's chosen by `data-abil`, JUMP's), the phone's second
// line reads "BEST" with the bare number (`data-n` on the Top value: the same data as Top), the plate's bottom edge is
// `--plate-b` on the root (a ResizeObserver, only when its size changes) so the Ultra skin's ABS | TCS switches
// (Assists, `assists`) hang under it whatever lines the plate holds.

import { feet } from './units';
import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { ESCAPE_METRES } from '../game/runHighlights';
import type { Hud as HudData } from '../game/Game';
import { OcMark } from './Mark';
import { Ico } from './Icons';
import { Assists, type AssistsProps } from './Assists';
import { NeonSpeed, type NeonHandle } from './NeonSpeed';
import { turns } from './messageLine';
import type { Notice, NoticeQueue } from './noticeQueue';

const countdown = (t: number) => (Math.ceil(t * 10) / 10).toFixed(1) + 's';

export interface HudHandle { set: (h: HudData) => void }

const miles = (m: number) => (m / 1609.344).toFixed(m < 1609 ? 2 : 1) + ' mi';
// how far to the next manoeuvre
const toGo = (m: number) => (m > 1609 ? miles(m) : Math.round(m * 3.281 / 10) * 10 + ' ft');
// the time to the destination at your pace
// below a walking pace there is no pace to time yet (Game.ts gives -1): say so rather than a bare dash (2026-11-11 review)
const eta = (s: number) => (s < 0 ? 'Timing…' : s < 60 ? 'Under 1 min' : s < 3600 ? `${Math.round(s / 60)} min` : `${Math.floor(s / 3600)} h ${String(Math.round(s / 60) % 60).padStart(2, '0')} min`);
const CARDINAL = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const REDUCED = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const TURN_MS = 1500, RADIO_MS = 2000;   // the police radio's words in the message line: a turn's time, and the least for all of them
const TIP_ICONS = ['road', 'focus', 'grip', 'flame', 'auto', 'loop'] as const;   // (a power-up's first-time words come with its icon: powerTips.ts)
const FAST_ON = 100, FAST_OFF = 90;   // mph: a phone's map goes past the first and comes back under the second
const WAKE_MS = 4000;      // a wake (a hard stop) brings the tucked map back this long
// a road's name too long for the message line, about 15 letters. It says less then: "The City
// Dr S", "S State College", "Santa Ana Cyn"
const SHORT: Record<string, string> = { Boulevard: 'Blvd', Avenue: 'Ave', Street: 'St', Road: 'Rd', Drive: 'Dr', Parkway: 'Pkwy' };
function chipName(road: string) {
  let n = road.replace(/^(North|East|South|West) /, (d) => d[0] + ' ')
    .replace(/ (Boulevard|Avenue|Street|Road|Drive|Parkway)(?=$| (?:North|East|South|West)$)/, (_, w: string) => ' ' + SHORT[w]);
  if (n.length > 15) n = n.replace(/ (North|East|South|West)$/, (d) => d.slice(0, 2));
  if (n.length > 15) n = n.replace(/^(.{11,}) (Blvd|Ave|St|Rd|Dr|Pkwy|Way|Lane|Place|Court|Circle)$/, '$1');
  if (n.length > 15) n = n.replace(/ Canyon\b/, ' Cyn');
  return n;
}

// the manoeuvre's arrow: straight on, or a fork to the right (mirrored for the left); styles.css shows the one data-turn names
function TurnArrow({ size, className }: { size: number; className?: string }) {
  return (
    <svg className={className} viewBox="0 0 32 32" width={size} height={size}>
      <path className="ahead" d="M16 28V6M9 13l7-7 7 7" />
      <path className="thru" d="M12 28V6" />
      <path className="fork" d="M12 28v-8c0-5 8-5 8-10V6M16 10l4-4 4 4" />
    </svg>
  );
}
// the destination card's icons: a map pin, a clock, a car
const ICONS = {
  pin: 'M8 14.5s-4.5-4.6-4.5-8a4.5 4.5 0 0 1 9 0c0 3.4-4.5 8-4.5 8zM8 8.2a1.7 1.7 0 1 0 0-3.4 1.7 1.7 0 0 0 0 3.4z',
  clock: 'M8 14.5a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM8 4.5V8l2.5 1.6',
  car: 'M2.5 11.5V8.4l1.6-3.6c.2-.5.7-.8 1.2-.8h5.4c.5 0 1 .3 1.2.8l1.6 3.6v3.1M2.5 8.5h11M2.5 11.5h2M11.5 11.5h2M5 11.5v1.5M11 11.5v1.5',
};
const Icon = ({ d }: { d: string }) => <svg viewBox="0 0 16 16" width="14" height="14"><path d={d} /></svg>;

const MODE_LABEL: Record<string, string> = { free: 'Free Drive', survival: 'Pursuit' };

const HAZARD: Record<string, string> = { strip: 'Spikes', block: 'Roadblock', truck: 'Truck', wedge: 'Wedge', swat: 'SWAT wall', parked: 'Roadblock', cut: 'Braking', charge: 'Wrong way' };
type El = React.RefObject<HTMLElement>;

/** Unstoppable Heat's words, one after the other over the road: each slams in as the voice says it */
const sayWord = (e: HTMLElement | null, w: string) => { if (!e || (e.dataset.w ?? '') === w) return; e.dataset.w = w; for (const o of [...e.children]) if (o.className) o.remove(); else o.className = 'out'; if (w) { const b = document.createElement('b'); b.textContent = w; b.style.setProperty('--n', String(w.length)); e.append(b); } };
/** the thought bubble's cloud: eight round puffs, and two small ones down towards the car */
const Cloud = () => <>{[[42, 58, 25], [68, 36, 25], [102, 28, 27], [136, 36, 25], [160, 57, 25], [134, 72, 24], [100, 76, 25], [66, 73, 24], [100, 54, 34], [52, 107, 8], [36, 121, 4.5]].map(([x, y, r]) => <circle key={x + y * 200} cx={x} cy={y} r={r} />)}</>;

export const HUD = forwardRef<HudHandle, { showFps: boolean; visible: boolean; chips: string[]; onAbility: () => void; onThrust: (on: boolean) => void; assists?: AssistsProps | null; onGear?: () => void; queue: NoticeQueue }>(function HUD({ showFps, visible, chips, onAbility, onThrust, assists = null, onGear, queue }, ref) {
  const root = useRef<HTMLDivElement>(null), plate = useRef<HTMLDivElement>(null);
  // the plate's bottom edge, for what hangs under it (the Ultra skin's ABS | TCS bar): only when its box changes
  useEffect(() => {
    const p = plate.current, R = root.current;
    if (!p || !R || typeof ResizeObserver !== 'function') return;
    // (repair, coordinating session) with a route the plate grows; where the bar would then reach into the open view
    // (the portrait rule: nothing from 22% to 70% of the height), it moves down to sit over the DRIFT chip instead
    const put = () => {
      const b = Math.round(p.getBoundingClientRect().bottom);
      (R.parentElement ?? R).style.setProperty('--plate-b', b > 0 ? `${b}px` : '0px');   // (on .app: a street prompt opens under the plate too)
      const low = b + 5 + 34 > innerHeight * 0.22;
      if ((R.dataset.assists === 'low') !== low) { if (low) R.dataset.assists = 'low'; else delete R.dataset.assists; }
    };
    const ro = new ResizeObserver(put); ro.observe(p); put();
    addEventListener('resize', put);
    return () => { ro.disconnect(); removeEventListener('resize', put); };
  }, [visible]);
  const speed = useRef<HTMLSpanElement>(null), gear = useRef<HTMLSpanElement>(null), bar = useRef<HTMLDivElement>(null);
  const k1 = useRef<HTMLElement>(null), v1 = useRef<HTMLElement>(null), k2 = useRef<HTMLElement>(null), v2 = useRef<HTMLElement>(null);
  const k3 = useRef<HTMLElement>(null), v3 = useRef<HTMLElement>(null), fps = useRef<HTMLSpanElement>(null), cam = useRef<HTMLSpanElement>(null);
  const big = useRef<HTMLDivElement>(null), road = useRef<HTMLSpanElement>(null), next = useRef<HTMLDivElement>(null);
  const modeEl = useRef<HTMLElement>(null);
  // THE MESSAGE LINE (messageLine.ts): the card's last line, always there and always as high. At rest the road's name; over it, one
  // at a time and in this order, the SWAT wall's count, an alert, WRONG WAY, the police radio, the other notices, a drift's figures
  const msg = useRef<HTMLDivElement>(null), msgText = useRef<HTMLSpanElement>(null), msgIco = useRef<HTMLSpanElement>(null);
  const line = useRef({ key: '', said: '', radio: [] as string[], radioAt: 0, id: 0, w: 0, parts: [] as string[], swat: '', pen: null as CanvasRenderingContext2D | null });
  // how a text falls into turns in it (the layout is read once per message)
  const fit = (text: string, icon = false) => {
    const el = msg.current, t = msgText.current; if (!el || !t) return [text];
    const L = line.current; L.pen ??= document.createElement('canvas').getContext('2d');
    const w = el.clientWidth - 12 - (icon ? 18 : 0); if (!L.pen || w < 40) return [text];     // (12: the red band's own edges, so a message fits with and without it)
    const cs = getComputedStyle(t); L.pen.font = `600 ${cs.fontSize} ${cs.fontFamily}`;
    return turns(text, w, (s) => L.pen!.measureText(s).width);
  };
  useEffect(() => {
    if (!visible) return;
    queue.pagesOf = (n: Notice) => { const L = line.current; L.id = n.id; L.parts = fit(n.text, !!n.icon); return L.parts.length; };
    return () => { queue.pagesOf = null; queue.yieldTo(0); line.current.key = ''; line.current.said = ''; line.current.radio = []; };
  }, [visible, queue]);
  const abil = useRef<HTMLButtonElement>(null), abilName = useRef<HTMLSpanElement>(null), tun = useRef<HTMLDivElement>(null);
  // the rev lights over the gear
  const revs = useRef<HTMLDivElement>(null);
  // the compass ring (its tape turns by --h) and the heading's cardinal; the clock caption (desktop)
  const tape = useRef<HTMLDivElement>(null), card = useRef<HTMLElement>(null), compass = useRef<HTMLDivElement>(null);
  const clock = useRef<HTMLElement>(null), temp = useRef<HTMLElement>(null), note = useRef<HTMLElement>(null);
  // the navigation line and the destination line (U2)
  const nav = useRef<HTMLDivElement>(null), navDist = useRef<HTMLElement>(null), navAct = useRef<HTMLSpanElement>(null), navTo = useRef<HTMLDivElement>(null);
  const exitKey = useRef<HTMLElement>(null), exitText = useRef<HTMLSpanElement>(null);
  // following the route: the lane hint's lanes beside the sign, and the AUTO tag beside the gear while Auto-drive drives
  const lanes = useRef<HTMLSpanElement>(null), autoTag = useRef<HTMLSpanElement>(null);
  // Pursuit's minimum speed by the speed (Game FLOOR_MPH): "MIN 150"; data-under while under it, data-off while it is off
  const floorTag = useRef<HTMLSpanElement>(null), floorNo = useRef<HTMLElement>(null);
  // and once more among the mode's numbers, for the seat of a car whose own display shows the mph: the speed and its tag are off the screen there (hud-neon.css)
  const seatMin = useRef<HTMLParagraphElement>(null), seatNo = useRef<HTMLElement>(null);
  // the Autopilot's row in the heat panel
  const thought = useRef<HTMLDivElement>(null);
  const word = useRef<HTMLDivElement>(null);
  const pilotEl = useRef<HTMLSpanElement>(null), pilotRing = useRef<HTMLElement>(null), pilotT = useRef<HTMLElement>(null), pilotGot = useRef<HTMLSpanElement>(null);
  // a pickup's use (owner's Sunday list, 2026-12-17): the screen's flash in the item's colour, and the key's ring and seconds
  const flash = useRef<HTMLDivElement>(null), lock = useRef<HTMLDivElement>(null), abilT = useRef<HTMLElement>(null);
  const dest = useRef<HTMLDivElement>(null), destRoad = useRef<HTMLElement>(null), destDist = useRef<HTMLElement>(null), destEta = useRef<HTMLElement>(null), traffic = useRef<HTMLElement>(null);
  // what the wake rules remember between calls (kept across re-renders)
  const st = useRef({ t: 0, bust: 0, filling: false, wakeUntil: 0, brakeS: 0, fast: false, held: false, flashN: undefined as number | undefined });
  // the OC Hypercar: its tune's chip (from the run itself, Game.hud: Unleashed in Free Drive, Race tune in the scored
  // modes); its own systems' strip (the tank, Ground Lock, the hop: a line of the speed readout, hidden in the seat view,
  // where the car's own cluster shows them) and its THRUST key (with the item key, a key of the controls)
  const tune = useRef<HTMLElement>(null), thr = useRef<HTMLDivElement>(null), thrPct = useRef<HTMLElement>(null), thrBar = useRef<HTMLElement>(null);
  // the drift readout (Physics.drift), in the message line: the slip angle, the chain's clock and its points, while a slide lasts
  const drift = useRef<HTMLSpanElement>(null), driftAng = useRef<HTMLElement>(null), driftP = useRef<HTMLElement>(null), driftT = useRef<HTMLElement>(null);
  const thrLock = useRef<HTMLElement>(null), thrHop = useRef<HTMLElement>(null), thrBtn = useRef<HTMLButtonElement>(null);
  // the score meter (bests.ts): a difficulty run's Fastest Minute, the live 60 s average against your best, or in Free Drive the drift readout
  const bm = useRef<HTMLDivElement>(null), bmKey = useRef<HTMLElement>(null), bmVal = useRef<HTMLElement>(null), bmSub = useRef<HTMLElement>(null), bmBest = useRef<HTMLElement>(null), bmFill = useRef<HTMLElement>(null);
  // Pursuit: the heat's five pips, the Busted bar and the siren's wash at the screen's edges (a unit within 60 m)
  const heat = useRef<HTMLDivElement>(null), heatLabel = useRef<HTMLElement>(null), heatPips = useRef<HTMLElement>(null), heatT = useRef<HTMLElement>(null), bust = useRef<HTMLElement>(null), bustT = useRef<HTMLElement>(null), siren = useRef<HTMLDivElement>(null);
  const rear = useRef<HTMLElement>(null), neon = useRef<NeonHandle>(null);   // the speed's arc, and the heat on .app (NeonSpeed.tsx, hud-neon.css)
  // (crazier, 2026-12-21) the next danger's lanes (red: closed)
  const haz = useRef<HTMLSpanElement>(null);
  const last: Record<string, string> = {};
  const put = (el: HTMLElement | null, key: string, text: string) => { if (el && last[key] !== text) { el.textContent = text; last[key] = text; } };
  // a line-2 slot: its key (the long form for a desktop plate, `data-s` the short one a phone shows) and its value
  const slot = (k: HTMLElement | null, v: HTMLElement | null, i: number, key: string, short: string, val: string) => {
    put(k, 'k' + i, key); put(v, 'v' + i, val);
    if (k && k.dataset.s !== short) k.dataset.s = short;
  };
  const attr = (el: HTMLElement | null, name: string, on: boolean) => { if (el && el.hasAttribute(name) !== on) el.toggleAttribute(name, on); };
  const data = (el: HTMLElement | null, name: string, v: string) => { if (el && el.dataset[name] !== v) el.dataset[name] = v; };
  useImperativeHandle(ref, () => ({
    set(h) {
      const now = performance.now(), s = st.current, dt = Math.min(0.5, Math.max(0, (now - (s.t || now)) / 1000));
      s.t = now;
      const R = root.current;
      put(speed.current, 'speed', String(h.speed)); neon.current?.set(h);
      put(gear.current, 'gear', h.gear + (h.auto ? '' : ' M'));
      if (bar.current) {
        const r = h.rpmFrac.toFixed(3);
        if (last.rpm !== r) { last.rpm = r; bar.current.style.setProperty('--r', r); }
        bar.current.classList.toggle('red', h.rpmFrac > 0.92); bar.current.classList.toggle('flash', h.rpmFrac > 0.95);
      }
      if (revs.current) {
        // eight lights from 55% of the redline, the last one at 90%; all of them flash at the limiter
        const lit = h.rpmFrac < 0.55 ? 0 : Math.min(8, Math.floor((h.rpmFrac - 0.55) / 0.05) + 1);
        if (last.revs !== String(lit)) { last.revs = String(lit); const kids = revs.current.children; for (let i = 0; i < kids.length; i++) kids[i].classList.toggle('on', i < lit); }
        revs.current.classList.toggle('flash', h.rpmFrac > 0.95);
      }
      // the camera in use and whether the car's own display shows the speed (the seat view drops the HUD's duplicate)
      data(R, 'view', h.view);
      attr(R, 'data-live-cluster', h.liveCluster);
      if (big.current) { data(big.current, 'mode', h.mode); attr(big.current, 'data-errand', h.mode === 'free' && !!h.errand); }
      if (h.mode === 'survival') {
        if (h.pursuit?.street) slot(k1.current, v1.current, 1, 'Distance', '', miles(h.distance));
        else slot(k1.current, v1.current, 1, 'Score', '', h.score.toLocaleString() + (h.combo > 1 ? ` ×${h.combo}` : ''));
        const pt = Math.floor(h.pursuit?.time ?? 0);
        slot(k2.current, v2.current, 2, 'Ahead', '', `${Math.floor(pt / 60)}:${String(pt % 60).padStart(2, '0')}`);
        slot(k3.current, v3.current, 3, 'Near misses', 'Near', String(h.nearMisses));
      } else {
        slot(k1.current, v1.current, 1, 'Distance', '', miles(h.distance));
        slot(k2.current, v2.current, 2, 'Top', 'Top', h.top + ' mph');
        data(v2.current, 'n', String(h.top));
        // a story errand (story.ts): its clock in the third slot (a phone shows it in place of Top)
        if (h.errand) { const t = Math.ceil(h.errand.left); slot(k3.current, v3.current, 3, 'Errand', 'Errand', `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`); }
        else slot(k3.current, v3.current, 3, '', '', '');
      }
      // a timed run is named for its difficulty (Easy, Medium, Extreme), not for the rules they share
      put(modeEl.current, 'modeLabel', MODE_LABEL[h.mode] ?? h.mode);
      // Pursuit's heat, the Busted bar and the siren's wash
      const pu = h.pursuit;
      if (heat.current) {
        heat.current.hidden = !pu;
        if (pu) {
          data(heat.current, 'heat', String(pu.heat)); attr(heat.current, 'data-six', pu.six);      // (Unstoppable Heat: no label, no pips, no number; the box keeps its warnings)
          if (heatPips.current && last.pips !== String(pu.heat)) { last.pips = String(pu.heat); const kids = heatPips.current.children; for (let i = 0; i < kids.length; i++) kids[i].classList.toggle('on', i < pu.heat); }
          put(heatLabel.current, 'heatLabel', pu.six ? '' : pu.heat >= 5 ? `Heat 5 · ${Math.floor(pu.held / 60)}:${String(Math.floor(pu.held % 60)).padStart(2, '0')}${pu.worth ? ` · x${pu.worth.toFixed(1)}` : ''}` : `Heat ${pu.heat}`);
          // the next pip fills with the heat's bar
          const fill = `${pu.heat}:${pu.bar.toFixed(2)}`;
          if (heatPips.current && last.heatBar !== fill) { last.heatBar = fill; const kids = heatPips.current.children; for (let i = 0; i < kids.length; i++) (kids[i] as HTMLElement).style.setProperty('--f', i === pu.heat ? pu.bar.toFixed(2) : '0'); }
          const hz = pu.haz, key = hz ? hz.lanes + (hz.left ? 'L' : '') : '';
          if (haz.current && last.haz !== key) { last.haz = key; haz.current.hidden = !key; const kids = haz.current.children; for (let i = 0; i < kids.length; i++) { const k = kids[i] as HTMLElement; k.hidden = i >= (hz?.lanes.length ?? 0); k.classList.toggle('on', hz?.lanes[i] === '1'); } }
          // One status rail. Never cover a street signal or a rolling block
          // with the gap hint. Bust time comes straight from the pace rule.
          const urgent = pu.left > 0 || pu.bust >= 1;
          const danger = pu.block > 0 || pu.street;
          const gap = !danger && !urgent && pu.heat < 5 && pu.escapeLeft > 0 && pu.bust <= 0.05;
          const escaping = gap && pu.escapeProgress > 0;
          const close = pu.near >= 0 && pu.near < 100;
          // (the floor: under it, its grace counts down before the meter fills)
          const graceOn = !urgent && !pu.street && pu.floorGrace >= 0;
          // (the meter also creeps up on flat tyres with a unit on you: that is no recovery)
          if (pu.bust !== s.bust) { s.filling = pu.bust > s.bust; s.bust = pu.bust; }
          const filling = s.filling && !urgent && !graceOn && pu.bust > 0.05;
          // (review, 2026-12-21: the floor's grace comes before a roadblock's line, which hid it)
          const info = pu.haz && !graceOn && !urgent ? `${HAZARD[pu.haz.kind]} · ${Math.max(0, Math.round(pu.haz.secs))} s`
            : pu.street ? pu.goal : graceOn ? `${pu.floor}+ mph!`
            : pu.idle ? 'Hiding: 0 points'
            : pu.losing >= 0 ? `Losing them: ${Math.ceil(pu.losing)} s`
            : pu.flat > 0 ? `Tires gone · ${Math.ceil(pu.flat)} s`
            : pu.nitro > 0 ? (pu.link > 1 ? `Nitro ×${pu.link}` : 'Nitro')
            : urgent ? `Hold ${pu.pace}+ mph`
            : escaping ? 'Losing tail'
            : pu.tail > 0 && pu.tail < 100 && pu.tail <= pu.near ? `Tail · ${feet(pu.tail)} ft`
            : close ? `${pu.cops} unit${pu.cops === 1 ? '' : 's'} ${feet(pu.near)} ft` : pu.six ? 'Unstoppable Heat' : pu.goal;
          put(heatT.current, 'heatT', info);
          // the Autopilot (pursuit/Drops.ts): the thin ring that runs down, one line, and the gems of its line
          attr(thought.current, 'data-on', pu.thought); sayWord(word.current, pu.word);
          const pl = pu.pilot, pe = pilotEl.current;
          if (pe) {
            if (pe.hidden === !!pl) pe.hidden = !pl;
            if (pl) {
              attr(pe, 'data-hand', pl.hand);
              put(pilotT.current, 'pilotT', pl.line);
              const k = (pl.hand ? 1 : pl.left).toFixed(2);
              if (last.pilotK !== k) { last.pilotK = k; pilotRing.current?.style.setProperty('--p', k); }
              if (last.pilotGot !== pl.got && pilotGot.current) {
                last.pilotGot = pl.got; pilotGot.current.hidden = !pl.got;
                const kids = pilotGot.current.children;
                for (let i = 0; i < kids.length; i++) { const c = pl.got[i] === 'g' ? 'g' : pl.got[i] === 's' ? 's' : ''; if (kids[i].className !== c) kids[i].className = c; }
              }
            }
          }
          attr(heat.current, 'data-block', pu.block > 0);
          attr(heat.current, 'data-bust', urgent || pu.bust > 0.05 || gap || graceOn);
          attr(heat.current, 'data-clear', !urgent && !graceOn && !filling); attr(heat.current, 'data-fill', filling);   // (too slow is a warning, not the green of a tail being lost)
          attr(heat.current, 'data-target', gap && !escaping);
          // (a phone's red strip says the minimum, and holding it clears the meter too: hud-neon.css leaves the box's own line
          // out while the strip is up. In the hypercar's seat the speed box and its strip are away: the line stays)
          const strip = pu.floorUnder && (graceOn || urgent) && !(h.liveCluster && (h.view === 'cockpit' || h.view === 'free'));
          attr(heat.current, 'data-min', strip);
          const guide = pu.bust >= 1 ? 'Busted'
            : urgent ? (danger && !strip ? `${pu.pace}+ mph · ${countdown(pu.left)}` : `Bust in ${countdown(pu.left)}`)
            : graceOn ? `Too slow · ${countdown(pu.floorGrace)}`
            : escaping ? `Escape in ${countdown(pu.escapeLeft)}`
            : gap ? `Open ${feet(ESCAPE_METRES)} ft gap` : filling ? 'Unit on you' : 'Recovering';
          put(bustT.current, 'bustT', guide);
          const b = (escaping ? pu.escapeProgress : pu.bust).toFixed(2);
          if (bust.current && last.bust !== b) { last.bust = b; bust.current.style.transform = `scaleX(${b})`; }
        }
      }
      if (siren.current) { const on = !!pu && pu.near >= 0 && pu.near < 60; attr(siren.current, 'data-on', on); const o = on ? Math.max(0.25 + 0.12 * pu!.heat, 1 - pu!.near / 60).toFixed(2) : '0'; if (last.siren !== o) { last.siren = o; siren.current.style.opacity = o; } }
      // the message line: who has it now (the queue is told, so nothing it holds runs out unread)
      {
        const L = line.current, wall = pu ? pu.wall : -1;
        if (!pu) { L.said = ''; L.radio = []; } else if (pu.said !== L.said) { L.said = pu.said; if (pu.said) { L.radio = fit(pu.said); L.radioAt = now; } }
        const each = Math.max(TURN_MS, RADIO_MS / Math.max(1, L.radio.length)), turn = Math.floor((now - L.radioAt) / each), talks = turn < L.radio.length;
        queue.yieldTo(wall >= 0 ? 2 : talks || h.wrongWay ? 1 : 0);
        const n = queue.current, alert = n?.prio === 'critical';
        const words = () => { if (n!.id !== L.id) { L.id = n!.id; L.parts = fit(n!.text, !!n!.icon); } const p = L.parts[queue.page] ?? L.parts[0]; return n!.count > 1 && L.parts.length < 2 && !n!.icon ? `${p} ×${n!.count}` : p; };
        let kind = 'road', text = '', key = 'road', icon = '';
        if (wall >= 0) {
          if (!L.swat) L.swat = fit('SWAT wall left, 5 s', true).length > 1 ? 'SWAT left ' : 'SWAT wall left, ';
          kind = 'swat'; text = `${L.swat}${wall >= 0.5 ? `${Math.round(wall)} s` : 'now'}`; key = kind; icon = 'swat';
        } else if (n && alert) { kind = 'alert'; text = words(); key = `n${n.id}:${queue.page}`; }
        else if (h.wrongWay) { kind = 'wrong'; text = 'Wrong way'; key = kind; }
        else if (talks) { kind = 'radio'; text = L.radio[turn]; key = 'r' + text; }
        else if (n) { kind = n.icon ? 'power' : n.prio; text = words(); key = `n${n.id}:${queue.page}`; icon = n.icon ?? ''; }
        else if (h.driftTime > 0) { kind = key = 'drift'; }
        if (wall < 0) L.swat = '';
        put(msgText.current, 'msg', text);
        // the road, at rest (whole if it fits, else the short form)
        const wide = msg.current?.clientWidth ?? 0, rd = h.road + '|' + wide;
        if (last.roadFor !== rd) { last.roadFor = rd; if (road.current) { const t = fit(h.road).length > 1 ? chipName(h.road) : h.road; road.current.textContent = t; road.current.setAttribute('aria-label', h.road); } }
        if (msg.current && L.key !== key) {
          const first = !L.key; L.key = key; data(msg.current, 'kind', kind);
          const c = n && kind === 'power' ? n.color ?? '' : ''; if (msg.current.style.getPropertyValue('--mc') !== c) msg.current.style.setProperty('--mc', c);
          if (msgIco.current) for (const i of msgIco.current.children) (i as HTMLElement).hidden = (i as HTMLElement).dataset.ico !== icon;
          // a soft change: 150 ms of opacity, nothing moves (none with reduced motion)
          if (!first && !REDUCED) for (const i of msg.current.children) i.animate?.([{ opacity: 0.3 }, { opacity: 1 }], { duration: 150, easing: 'linear' });
        }
      }
      // with a route the navigation line says what's next; with none, a story errand's exit and how far its sign is
      const navOn = !!h.next;
      const nx = h.next ? `${h.next} · ${toGo(h.nextDist)}` : h.errand ? `Errand: ${h.errand.exit} exit${h.errand.dist >= 0 ? ' · ' + toGo(h.errand.dist) : ''}` : '';
      put(next.current, 'next', nx);
      if (next.current) next.current.hidden = !nx || navOn;
      if (nav.current) { nav.current.hidden = !navOn; if (nav.current.dataset.turn !== h.turn) nav.current.dataset.turn = h.turn; }
      if (navOn) {
        put(navDist.current, 'navDist', toGo(h.nextDist)); put(navAct.current, 'navAct', h.navAct); put(navTo.current, 'navTo', h.navTo);
        // the next exit's sign, or (on a ramp, with no exits along it) the sign it was taken from, or the road you're on
        put(exitKey.current, 'exitKey', h.exitText ? (h.exitMine ? 'Your exit' : 'Next exit') : 'Now on');
        put(exitText.current, 'exitText', h.exitText || h.onSign || h.road);
        // the lane hint before a hand-off: one mark per lane, lit for the ones the route leaves from
        if (lanes.current && last.lanes !== h.lanes) {
          last.lanes = h.lanes; lanes.current.hidden = !h.lanes;
          const kids = lanes.current.children;
          for (let i = 0; i < kids.length; i++) { const k = kids[i] as HTMLElement; k.hidden = i >= h.lanes.length; k.classList.toggle('on', h.lanes[i] === '1'); }
        }
      }
      // Auto-drive: the tag beside the gear, and data-auto on the root for the plate's accent
      if (autoTag.current) autoTag.current.hidden = !h.autoOn;
      // the floor by the speed: shown through a Pursuit on the freeway; under it, it flashes (steady with reduced motion)
      const least = h.pursuit && !h.pursuit.street ? h.pursuit.floor : 0;
      for (let k = 0; k < 2; k++) {
        const el = k ? seatMin.current : floorTag.current; if (!el) continue;
        if (el.hidden === least > 0) el.hidden = !(least > 0);
        if (least > 0) {
          put(k ? seatNo.current : floorNo.current, k ? 'seatNo' : 'floorNo', String(least));
          attr(el, 'data-under', h.pursuit!.floorUnder);   // the exact speed (h.speed is rounded: 149.6 shows 150)
          attr(el, 'data-off', h.pursuit!.floorOff);
        }
      }
      attr(R, 'data-auto', h.autoOn);
      const destOn = !!h.dest;
      if (dest.current) dest.current.hidden = !destOn;
      if (destOn) {
        // on a phone the destination line leaves its road out when the manoeuvre's sign already names it
        attr(dest.current, 'data-same', h.dest === h.navTo && navOn);
        put(destRoad.current, 'destRoad', h.dest); put(destDist.current, 'destDist', miles(h.destDist));
        put(destEta.current, 'destEta', eta(h.eta)); put(traffic.current, 'traffic', h.traffic === 'None' ? 'No traffic' : `${h.traffic} traffic`);
      }
      // the compass ring: the N tick orbits the heading-up map; the heading's cardinal sits at twelve o'clock
      const hd = h.heading.toFixed(1);
      if (tape.current && last.hd !== hd) { last.hd = hd; tape.current.style.setProperty('--h', hd); }
      put(card.current, 'card', CARDINAL[Math.round(h.heading / 45) % 8]);
      attr(compass.current, 'data-north', h.heading < 20 || h.heading > 340);
      // the time the sky shows and the temperature, with where it comes from (desktop caption; the pause screen too)
      put(clock.current, 'clock', h.clock); put(temp.current, 'temp', `${h.tempF}°`); put(note.current, 'note', h.tempNote);
      put(fps.current, 'fps', h.fps + ' fps');
      if (tun.current) tun.current.style.setProperty('--t', h.tunnel.toFixed(3));
      if (abil.current) {
        // (2026-12-06) the key shows only with an item in hand (Pursuit's pickups: its icon and name; a tap or F uses it),
        // and while the effect just used runs out (its ring); otherwise it is hidden. No driver gives an ability.
        const b = abil.current, show = !!h.ability, held = h.abilityHeld, on = !held && h.abilityOn > 0;
        if (b.hidden === show) b.hidden = !show;
        if (show) {
          put(abilName.current, 'abil', h.ability);
          data(b, 'abil', h.ability);
          b.classList.toggle('on', on); b.classList.toggle('cool', false);
          b.style.setProperty('--p', String(on ? h.abilityOn : 1));
          const label = held ? `Use ${h.ability}` : `${h.ability} active`;
          if (b.getAttribute('aria-label') !== label) b.setAttribute('aria-label', label);
          // an item just taken: one 300 ms pulse (none with reduced motion)
          if (held && !s.held && !REDUCED) { b.classList.add('ready'); setTimeout(() => b.classList.remove('ready'), 300); }
        }
        s.held = held;
        // the ring round the key in the item's colour, and the seconds left inside it, while the effect runs
        const ac = h.abilityColor || '';
        if (b.style.getPropertyValue('--ac') !== ac) b.style.setProperty('--ac', ac);
        put(abilT.current, 'abilT', on ? Math.ceil(h.abilityLeft) + 's' : '');
      }
      // one flash per use, in the item's colour (none with reduced motion: the ring and the sting still say it)
      if (flash.current && h.abilityFlash !== s.flashN) {
        const first = s.flashN === undefined; s.flashN = h.abilityFlash;
        if (!first && !REDUCED && h.abilityFlash > 0) {
          const f = flash.current; f.style.setProperty('--fc', h.abilityColor || '#fff');
          f.classList.remove('go'); void f.offsetWidth; f.classList.add('go');
        }
      }
      // Locked In: the edges of the picture in its green while it lasts
      data(lock.current, 'lock', h.lock ? '1' : '');
      put(cam.current, 'cam', h.cam);
      // the drift readout: up while a slide counts and through the half second of grace that links one slide to the next
      // (Physics keeps the chain's clock running then)
      if (drift.current) {
        const up = h.driftTime > 0;
        if (drift.current.hidden === up) drift.current.hidden = !up;
        if (up) {
          const a = Math.abs(Math.round(h.driftAngle));
          put(driftAng.current, 'driftAng', String(a));
          put(driftT.current, 'driftT', h.driftTime.toFixed(1));
          put(driftP.current, 'driftP', h.bests.chain > 0 ? Math.round(h.bests.chain).toLocaleString('en-US') : '');
          data(drift.current, 'state', h.driftOn ? 'on' : 'link');
          data(drift.current, 'dir', h.driftAngle > 0 ? 'l' : 'r');
        }
      }
      const m = h.bests;
      if (bm.current) {
        bm.current.hidden = !m.kind;
        if (m.kind) {
          data(bm.current, 'kind', m.kind); attr(bm.current, 'data-eased', !m.counts);
          if (m.kind === 'minute') {
            // the window fills for 60 s; the figure is its average so far, then the live 60 s average
            const best = Math.max(m.best, m.runBest), shown = m.t > 0 ? m.avg : 0;
            put(bmKey.current, 'bmKey', '60 S'); put(bmVal.current, 'bmVal', m.t > 0 ? shown.toFixed(1) : '--');
            put(bmSub.current, 'bmSub', m.full ? 'mph' : `${Math.floor(m.t)}/60 s`);
            put(bmBest.current, 'bmBest', best > 0 ? `Best ${best.toFixed(1)}` : 'No best yet');
            attr(bm.current, 'data-up', m.full && best > 0 && m.avg >= best);
            const f = (m.t / 60).toFixed(3); if (bmFill.current && last.bmFill !== f) { last.bmFill = f; bmFill.current.style.transform = `scaleX(${f})`; }
          } else if (m.cleanMiles > 0.02 && !m.chain && !m.chainBest && !h.errand) {
            // A quiet drive has its own target. A live drift or a banked chain always takes this space back.
            const target = Math.floor(m.cleanMiles) + 1;
            put(bmKey.current, 'bmKey', 'Clean'); put(bmVal.current, 'bmVal', (Math.floor(m.cleanMiles * 100) / 100).toFixed(2));
            put(bmSub.current, 'bmSub', '');
            put(bmBest.current, 'bmBest', `Goal ${target} mi`);
            attr(bm.current, 'data-up', target > 1);
            const f = (m.cleanMiles % 1).toFixed(3);
            if (bmFill.current && last.bmFill !== f) { last.bmFill = f; bmFill.current.style.transform = `scaleX(${f})`; }
          } else {
            const best = Math.max(m.best, m.chainBest, m.chain);
            put(bmKey.current, 'bmKey', 'Drift'); put(bmVal.current, 'bmVal', Math.round(m.chain).toLocaleString('en-US'));
            put(bmSub.current, 'bmSub', `${Math.round(m.angle)}°`);
            put(bmBest.current, 'bmBest', best > 0 ? `Best ${Math.round(best).toLocaleString('en-US')}` : 'No best yet');
            attr(bm.current, 'data-up', m.chain > 0 && m.chain >= Math.max(m.best, m.chainBest) );
            const f = m.chain > 0 ? '1.000' : '0.000'; if (bmFill.current && last.bmFill !== f) { last.bmFill = f; bmFill.current.style.transform = `scaleX(${f})`; }
          }
        }
      }
      // what wakes the tucked Minimal HUD (App.tsx tucks; styles.css reads data-wake): a hard stop held 0.4 s above
      // 30 mph, and an exit coming up (the route's manoeuvre
      // within 800 m, the errand's sign within a mile), which keeps it up until it is passed
      s.brakeS = h.brake >= 0.5 && h.speed > 30 ? s.brakeS + dt : 0;
      if (s.brakeS >= 0.4) s.wakeUntil = now + WAKE_MS;
      const approach = (navOn && h.nextDist < 800) || (!!h.errand && h.errand.dist >= 0 && h.errand.dist < 1600);
      attr(R, 'data-wake', approach || now < s.wakeUntil);
      s.fast = h.speed > (s.fast ? FAST_OFF - 1 : FAST_ON);
      attr(R, 'data-fast', s.fast);
      if (tune.current) {
        const el = tune.current; put(el, 'tune', h.tune);
        el.style.display = h.tune ? '' : 'none'; el.className = h.tune === 'Unleashed' ? 'hot' : h.tune ? 'tune' : '';
      }
      // the root says THRUST is live (styles.css moves the ability's key beside it)
      attr(R, 'data-thrust', h.thrustLive);
      if (thr.current && thrBtn.current) {
        thr.current.hidden = !h.thrustLive; thrBtn.current.hidden = !h.thrustLive;
        if (h.thrustLive) {
          const pct = Math.round(h.tank * 100), tk = h.tank.toFixed(3);
          put(thrPct.current, 'thrPct', `${pct}%`);
          if (thrBar.current && last.thrBar !== tk) { last.thrBar = tk; thrBar.current.style.transform = `scaleX(${tk})`; }
          thr.current.classList.toggle('low', h.tank < 0.1);
          thrLock.current?.classList.toggle('on', h.groundLock);
          put(thrHop.current, 'thrHop', h.hop);
          // the phone's plate line shows the short word (styles: "READY" for "Hop ready"); the full text stays for readers and the desktop line
          if (thrHop.current && last.hopS !== h.hop) { last.hopS = h.hop; thrHop.current.dataset.short = h.hop.replace(/^Hop:?\s*/, ''); }
          thrHop.current?.classList.toggle('ready', h.hop === 'Hop ready');
          thrHop.current?.classList.toggle('warn', h.hop !== 'Hop ready' && h.hop !== 'Airborne');
          const b = thrBtn.current;
          if (last.thrP !== tk) { last.thrP = tk; b.style.setProperty('--p', tk); }
          b.classList.toggle('low', h.tank < 0.1);
          if (last.hopKey !== h.hop) { last.hopKey = h.hop; const w = (b.lastElementChild as HTMLElement).dataset; if (h.hop === 'Hop ready') delete w.hop; else w.hop = h.hop === 'Airborne' ? h.hop : h.hop === 'Hop: charging' ? 'Charging' : h.hop === 'Hop: tank low' ? 'Tank low' : 'No hop'; }   // (a phone in a Pursuit reads it on the key: hud-neon.css)
          if (last.thrAria !== String(pct)) { last.thrAria = String(pct); b.setAttribute('aria-label', `Thrust jump: tap to hop over the traffic ahead. Tank ${pct} %`); }
        }
      }
    },
  }));
  return (
    <div className="hud" ref={root} hidden={!visible}>
      <div className="hud-grip" ref={lock} aria-hidden="true" />
      <div className="hud-read" aria-hidden="true">
        <div className="tunnel" ref={tun} />
        {/* the compass, as the ring round the round map (styles.css places it on the map's box) */}
        <div className="hud-compass" ref={compass}>
          <div className="hud-tape" ref={tape}><i className="hud-n">N</i></div>
          <b className="hud-card" ref={card as El}>N</b>
        </div>
        {/* the time and the temperature: a caption over the map dial on a desktop; on a phone they are in the pause screen */}
        <div className="hud-clock"><b ref={clock as El} /><span><em ref={temp as El} /> · <i ref={note as El}>simulated</i></span></div>
        <div className="hud-plate" ref={plate}>
          {/* line 1: the speed and the gear, the revs as a slanted bar; on a desktop the speed block bottom right with the
              rev lights and the chips (handling profile, assists, the hypercar's tune) */}
          <div className="hud-speed"><NeonSpeed ref={neon} rear={rear as El} />
            <div className="hud-rpm"><div ref={bar} /></div>
            <div className="hud-main">
              <div className="hud-revs" ref={revs}>{[0, 1, 2, 3, 4, 5, 6, 7].map((k) => <i key={k} />)}</div>
              <div className="hud-row"><span className="hud-mph" ref={speed}>0</span><span className="hud-unit">mph</span><span className="hud-auto" ref={autoTag} hidden>AUTO</span><span className="hud-floor" ref={floorTag} hidden>Min <b ref={floorNo as El}>0</b></span><span className="hud-gear" ref={gear} onClick={onGear}>1</span></div>
              <div className="hud-chips">{chips.map((c) => <i key={c}>{c}</i>)}<i ref={tune} style={{ display: 'none' }} /></div>
              <span className="hud-cam" ref={cam} />
            </div>
          </div>
          {/* the OC Hypercar's systems as one slim line by the speed (chase and hood; the seat view has the car's own
              cluster): JUMP (THRUST is the jump only), the tank's bar with the hop's 40 % mark and its figure, Ground Lock's
              light, the hop */}
          <div className="hud-thr" ref={thr} hidden>
            <b>Jump</b>
            <span className="hud-thr-bar"><i ref={thrBar as React.RefObject<HTMLElement>} /><s /></span>
            <em ref={thrPct as React.RefObject<HTMLElement>}>100%</em>
            <span className="hud-lock" ref={thrLock as React.RefObject<HTMLElement>}>Lock</span>
            <span className="hud-hop" ref={thrHop as React.RefObject<HTMLElement>} />
          </div>
          {/* the top-left column on a desktop (styles.css): the navigation panel (the manoeuvre, then the destination,
              one panel) with the mode's numbers under it; on a phone it is `display: contents` and its parts are lines of
              the plate, in the order styles.css gives them */}
          <div className="hud-tl">
            {/* the guidance: the errand's exit (and, without a route card, the route's next manoeuvre) */}
            <div className="hud-next" ref={next} hidden />
            <div className="hud-navs">
              <div className="hud-nav" ref={nav} hidden>
                <TurnArrow size={40} className="hud-nav-arrow" />
                <div className="hud-nav-dist"><b ref={navDist as El} /><span ref={navAct} /></div>
                <div className="hud-nav-sign" ref={navTo} />
                <span className="hud-nav-lanes" ref={lanes} hidden>{[0, 1, 2, 3, 4, 5, 6].map((k) => <i key={k} hidden />)}</span>
                <div className="hud-nav-exit"><i ref={exitKey as El} /><span ref={exitText} /></div>
              </div>
              <div className="hud-dest" ref={dest} hidden>
                <small>Destination</small>
                <div className="dest-road"><Icon d={ICONS.pin} /><b ref={destRoad as El} /><em ref={destDist as El} /></div>
                <div className="dest-eta"><Icon d={ICONS.clock} /><b ref={destEta as El} /><em>at your pace</em></div>
                <div className="dest-traffic"><Icon d={ICONS.car} /><b ref={traffic as El} /><em>simulated</em></div>
              </div>
            </div>
            {/* line 2: the mode's numbers */}
            <div className="hud-stats" ref={big}>
              <OcMark size="sm" />
              <em className="hud-mode" ref={modeEl as El} />
              <div><b ref={k1 as El}>Distance</b><span ref={v1 as El}>0.00 mi</span></div>
              <div><b ref={k2 as El} /><span ref={v2 as El} /></div>
              <div><b ref={k3 as El} /><span ref={v3 as El} /></div>
              <p className="hud-seatmin" ref={seatMin} hidden><small>Min</small><strong><span ref={seatNo as El}>0</span><i> mph</i></strong></p>
              {/* a desktop's row for the 60 s average or the drift's best (a phone says a new best in the message line) */}
              <div className="hud-bests" ref={bm} hidden aria-hidden="true">
                <div className="bm-row"><b ref={bmKey as El} /><strong ref={bmVal as El} /><span ref={bmSub as El} /><em ref={bmBest as El} /></div>
                <i className="bm-bar"><s ref={bmFill as El} /></i>
              </div>
            </div>
            <div className="hud-msg" ref={msg} data-kind="road">
              <span className="hud-msg-ico" ref={msgIco}>
                <i data-ico="swat" hidden><svg viewBox="0 0 24 24"><path d="M12 2l8 3v6c0 5-3.4 9.2-8 11-4.6-1.8-8-6-8-11V5z" /></svg></i>
                {TIP_ICONS.map((k) => <i key={k} data-ico={k} hidden><Ico name={k} /></i>)}
              </span>
              <span className="hud-roadname" ref={road} />
              <span className="hud-msg-text" ref={msgText} />
              <span className="hud-drift" ref={drift} hidden>
                <b>Drift</b> <em><span ref={driftAng as El}>0</span>°</em> <span className="hud-drift-t"><span ref={driftT as El}>0.0</span> s</span> <span className="hud-drift-p" ref={driftP as El} />
              </span>
            </div>
          </div>
          {showFps && <span className="hud-fps" ref={fps}>-- fps</span>}
        </div>
        <div className="hud-word" ref={word} aria-hidden="true" />
        <div className="hud-thought" ref={thought} aria-hidden="true">
          <svg viewBox="0 0 200 128"><g className="shade"><Cloud /></g><g className="white"><Cloud /></g></svg><p>They've cut<br />my brakes!!</p></div>
        <div className="hud-heat" ref={heat} hidden aria-hidden="true">
          <b ref={heatLabel as El}>Heat</b><span className="heat-pips" ref={heatPips as El}><i /><i /><i /><i /><i /></span><em ref={heatT as El} />
          <span className="heat-haz" ref={haz} hidden>{[0, 1, 2, 3, 4, 5, 6].map((k) => <i key={k} hidden />)}</span>
          <span className="heat-pilot" ref={pilotEl} hidden><i ref={pilotRing as El} /><small ref={pilotT as El} /><span ref={pilotGot}><u /><u /><u /><u /><u /></span></span>
          <span className="heat-bust"><small ref={bustT as El}>Too slow</small><i><s ref={bust as El} /></i></span>
        </div>
        <i className="hud-rear" ref={rear} hidden />
      </div>
      <div className="hud-siren" ref={siren} aria-hidden="true" />
      <div className="hud-flash" ref={flash} aria-hidden="true" />
      {/* the item in hand (Pursuit's pickups; hidden with none) and the hypercar's THRUST: keys of the controls (on a phone they sit over the pedals, in
          the pedals' own style; on a desktop by the speed, or where the speed was in the seat view). Real buttons
          outside the hidden readouts, so a screen reader and the keyboard reach them */}
      <button type="button" className="hud-ability" ref={abil} onClick={onAbility} aria-keyshortcuts="F" hidden>
        <Ico name="road" /><Ico name="focus" /><Ico name="grip" /><span ref={abilName}>Ability</span><i className="hud-ring" aria-hidden="true" /><em className="hud-abil-t" ref={abilT as El} aria-hidden="true" />
      </button>
      {/* THRUST: a tap is a Thrust Hop, holding adds nothing (the bar along its foot is the tank; Left Shift and J too) */}
      <button type="button" className="hud-thrustbtn" ref={thrBtn} hidden aria-keyshortcuts="Shift J"
        onPointerDown={(e) => { e.preventDefault(); try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* fine */ } onThrust(true); }}
        onPointerUp={() => onThrust(false)} onPointerCancel={() => onThrust(false)} onContextMenu={(e) => e.preventDefault()}>
        <Ico name="jump" /><span>Jump</span>
      </button>
      {/* the Ultra skin's ABS | TCS switches (Assists.tsx): real buttons, after the keys in the tab order */}
      {assists && <Assists {...assists} />}
    </div>
  );
});
