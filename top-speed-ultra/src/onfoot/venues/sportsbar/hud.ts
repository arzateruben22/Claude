// The bar's HUD on top of Lot 57's (the module map's hud.ts row). Lot 57's Hud binds the element ids sportsbar.html
// carries (L17; P1b added the caption, the reply chips, the order and holding chip and the order sheet), so its toasts,
// hint, pause sheet, quality and clock controls, action buttons, crowd chip and order sheet work unchanged. BarHud
// adds the three-way view control (Lot 57's segView already passes a button's data-v, so data-v="overhead" arrives as
// onView('overhead')), the Ultra lock (an entitlement flag only: no price and no purchase path), and S2a's life-sim
// layer: the needs strip with the mood face, the needs panel, the action queue's icons, the TV chip and guide card
// with "Pick a side", the radial menu, the Cheer button, the tired prompt and the text size. Every need is shown with
// a word and a number, never by colour alone. S3b adds a person's card (the "i" in their menu), the pick list (More…
// and Introduce…), "People here" from the pause menu, and the sparks and puffs over heads: HTML in the HUD layer at a
// head's screen position, so they cost no draw calls.
// The seamless HUD (owner, 2026-12-08, owner-refs/images/vv-hud-2026-12-08/hud-reference-seamless.png; social first, no
// earning shown): one top row (Tonight with the clock, the Mood pill with the face and a dot for the lowest need, pause),
// My car and the view at the foot, the crowd and screens chips in Tonight's sheet, a person's menu as a bottom sheet
// (View profile replaces the "i"), and a chat bubble over the head of each person near you that you could talk to
// (pooled buttons in the HUD layer, placed as the sparks are).
// The settings sheet (owner, 2026-12-08 ~8 PM PT, owner-refs/images/vv-settings-2026-12-08/settings-menu-style.png): the
// pause sheet is "Settings" with a row card for each page (Camera & graphics, Game clock, Sound, Accessibility; then
// People here and About this place), each row's grey line the current values, each page with "‹ Settings" back.
// Lot 57's Hud still binds the controls by id (segView, segQ, segClock, day, hour, segMotion), now on those pages. The
// view at the foot is a 1st | 3rd switch: one tap each, the lit half aria-pressed; the top view is on the camera page.
import { Hud } from '../../engine/hud';
import type { BarView } from './views';
import { SHOWN, ShownNeed, band, needWord, NEED_LABEL, MoodLabel } from '../../engine/sim/needs';

const $ = (id: string) => document.getElementById(id)!;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
export const ICONS: Record<string, string> = {
  hunger: '<path d="M7 3v8a2 2 0 0 0 2 2v8M5 3v6M9 3v6M17 3c-2 1-3 4-3 7h3v11"/>',
  thirst: '<path d="M6 4h12l-1.6 16H7.6zM7 9h10"/>',
  fun: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
  social: '<circle cx="8" cy="8" r="3"/><circle cx="16.5" cy="9" r="2.5"/><path d="M3 20c0-3 2.2-5 5-5s5 2 5 5M13.5 20c.3-2.5 1.6-4 3-4s2.7 1.5 3 4"/>',
  energy: '<path d="M13 2L5 14h6l-1 8 8-12h-6z"/>',
  drink: '<path d="M6 4h12l-1.6 16H7.6zM7 9h10"/>',
  food: '<path d="M3 11h18l-2 8H5zM7 11l1-4M12 11V6M17 11l-1-4"/>',
  watch: '<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M9 21h6M12 17v4"/>',
  dance: '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>',
  music: '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>',
  water: '<path d="M12 3c3 4.5 6 7.5 6 11a6 6 0 0 1-12 0c0-3.5 3-6.5 6-11z"/>',
  sit: '<path d="M6 21V11h12v10M6 15h12M8 11V4h8v7"/>',
  cheer: '<path d="M5 11l-2-7M19 11l2-7M8 21l4-9 4 9M12 12V8"/><circle cx="12" cy="5" r="2"/>',
  game: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.5"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>',
  // (owner, 2026-12-08: the seamless HUD) a person's sheet's rows, the chat bubble over heads, the sheet's close
  talk: '<path d="M4 11.5C4 7.4 7.6 4.5 12 4.5s8 2.9 8 7-3.6 7-8 7c-1 0-2-.1-2.9-.4L5 19.5l1.1-3.4C4.8 14.9 4 13.3 4 11.5z"/>',
  joke: '<circle cx="12" cy="12" r="9"/><path d="M8 14q4 4 8 0"/><path d="M9 9.5h.01M15 9.5h.01" stroke-width="3"/>',
  challenge: '<circle cx="11" cy="13" r="8"/><circle cx="11" cy="13" r="4"/><path d="M11 13l9-9M16 4h4v4"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4.5 21c.6-4 3.6-6.5 7.5-6.5s6.9 2.5 7.5 6.5"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  // (owner, 2026-12-08) Say something (free text) and Show ID
  say: '<path d="M4 11.5C4 7.4 7.6 4.5 12 4.5s8 2.9 8 7-3.6 7-8 7c-1 0-2-.1-2.9-.4L5 19.5l1.1-3.4C4.8 14.9 4 13.3 4 11.5z"/><path d="M8.5 10h7M8.5 13h4.5"/>',
  idcard: '<rect x="3" y="5.5" width="18" height="13" rx="2"/><circle cx="8.5" cy="11" r="2"/><path d="M5.8 15.5c.5-1.3 1.5-2 2.7-2s2.2.7 2.7 2M14 10h4M14 13h3"/>',
  join: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.6-5.6 6-5.6 1.5 0 2.8.4 3.9 1.2M18 13v7M14.5 16.5h7"/>',
  cheer2: '<path d="M7 11V5.5a1.5 1.5 0 0 1 3 0V10M10 9.5V4a1.5 1.5 0 0 1 3 0v6M13 9V5.5a1.5 1.5 0 0 1 3 0V11M16 10a1.5 1.5 0 0 1 3 0v3.5A7.5 7.5 0 0 1 11.5 21h-.5A6 6 0 0 1 5 15v-3.5a1.5 1.5 0 0 1 2-1.4"/>',
  toast: '<path d="M8 3h5l-.6 7.5a2 2 0 0 1-2 1.8h0a2 2 0 0 1-2-1.8zM10.5 12.3V20M8 20h5M14 6l7-2M16.5 9.5l4 1.5"/>',
  round: '<path d="M4 7h7l-.8 12H4.8zM13 7h7l-.8 12h-5.4zM4.5 11h6M13.5 11h6"/>',
  team: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
  heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
  wave: '<path d="M7 12V6.5a1.5 1.5 0 0 1 3 0V11M10 10V4.5a1.5 1.5 0 0 1 3 0V11M13 10.5V6a1.5 1.5 0 0 1 3 0v6l1.3-1.6a1.6 1.6 0 0 1 2.4 2.1L16 18a6 6 0 0 1-5 3h-.5A5.5 5.5 0 0 1 5 15.5V11a1.5 1.5 0 0 1 2-1.4"/>',
  more: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
  introduce: '<circle cx="7.5" cy="8" r="3"/><circle cx="16.5" cy="8" r="3"/><path d="M2.5 19c.4-3 2.4-5 5-5M21.5 19c-.4-3-2.4-5-5-5M10 17h4M12.5 15.5L14 17l-1.5 1.5"/>',
};
/** a person's sheet: each interaction's icon */
const ROW_ICON: Record<string, string> = { say: 'say', 'show-id': 'idcard', talk: 'talk', joke: 'joke', challenge: 'challenge', join: 'join', cheer: 'cheer2', 'high-five': 'wave', toast: 'toast', round: 'round', introduce: 'introduce', team: 'team', console: 'heart', goodbye: 'wave', more: 'more', card: 'user' };
const rowIcon = (key: string) => ROW_ICON[key] ?? 'talk';
/** at most this many chat bubbles over heads at once (fewer on Low: life.ts) */
export const TALK_MAX = 8;
export const svgIcon = (k: string, cls = 'ico') => `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[k] ?? ICONS.sit}</svg>`;
/** the mood face: a disc whose mouth follows the label */
export function moodFace(label: MoodLabel) {
  const mouth = { Elated: 'M7 13.5q5 6 10 0', Happy: 'M7.5 14q4.5 3.5 9 0', Fine: 'M8 15q4 1.5 8 0', Meh: 'M8 15.5h8', Low: 'M8 16.5q4-3 8 0' }[label];
  const fill = { Elated: '#C3F23A', Happy: '#9be06a', Fine: '#e8d48a', Meh: '#e8a868', Low: '#ff8a6a' }[label];
  return `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10.5" fill="${fill}" stroke="#141228" stroke-width="1.2"/><circle cx="8.6" cy="10" r="1.3" fill="#141228"/><circle cx="15.4" cy="10" r="1.3" fill="#141228"/><path d="${mouth}" fill="none" stroke="#141228" stroke-width="1.6" stroke-linecap="round"/></svg>`;
}

export interface RadialItem { label: string; key: string }
export interface GuideData { note: string; groups: { title: string; empty?: string; rows: { kickoff: string; home: string; away: string; homeCrest: string; awayCrest: string; score: string; state: string; featured: boolean }[] }[]; sides: { abbr: string; name: string; crest: string }[]; team: string | null }

export class BarHud {
  readonly hud: Hud;
  onNeeds: () => void = () => {};
  onGuide: () => void = () => {};
  onCancel: (id: number) => void = () => {};
  onRadial: (key: string) => void = () => {};
  onRadialClose: () => void = () => {};
  onCheer: () => void = () => {};
  onSide: (team: string | null) => void = () => {};
  onLeave: () => void = () => {};
  onText: (size: 0 | 1 | 2) => void = () => {};
  onSheet: (open: boolean) => void = () => {};
  /** S3b: "People here" (the pause menu's button) */
  onPeople: () => void = () => {};
  /** (owner, 2026-12-08: the seamless HUD) "Tonight ›": its sheet (the crowd, the screens, People here, tonight's three) */
  onTonight: () => void = () => {};
  /** a chat bubble over a head was tapped: that person's id */
  onTalk: (id: number) => void = () => {};
  /** (owner, 2026-12-08: free text) the chat button at the foot */
  onChat: () => void = () => {};
  /** (owner, 2026-12-08 ~8 PM PT) the 1st | 3rd switch at the foot: the view a half asks for */
  onPersonView: (v: 'first' | 'third') => void = () => {};
  /** the Accessibility page's Hints: on or off */
  onHints: (on: boolean) => void = () => {};
  /** (2026-12-09) Accessibility's Faster inside: the stick's edge (Shift) is a brisk walk indoors */
  onPace: (on: boolean) => void = () => {};
  /** the settings sheet's page now ('main', 'cam', 'clock', 'sound', 'a11y', 'about') */
  settingsAt = 'main';
  private settingsFrom: HTMLElement | null = null;
  private onPick: ((key: string) => void) | null = null;
  private onPerson: ((id: number) => void) | null = null;
  private sparkEls: HTMLElement[] = []; private sparkI = 0;
  radialOpen = false; radialItems: RadialItem[] = [];
  /** the bottom edge of the top row (Tonight, Mood, pause), in CSS pixels */
  topBottom = 0;
  /** the top edge of the pills at the foot (My car, the view), in CSS pixels */
  footTop = 0;
  /** no "Tap a person to interact" bubble (the page's ?hint=0, and once you've opened a person's menu) */
  talkHintOff = false;
  private needsEl = $('needs'); private moodEl = $('mood'); private moodText = $('moodText'); private moodDot = $('moodDot');
  private lastNeeds = ''; private lastQueue = ''; private lastTv = '';
  /** the chat bubbles over heads: a pool of buttons, each with the id it shows and where it was put (no per-frame
   *  allocation: a bubble's style is written only when it moves by a pixel or changes person) */
  private talkEls: HTMLButtonElement[] = []; private talkId = new Int32Array(TALK_MAX).fill(-1); private talkX = new Float32Array(TALK_MAX); private talkY = new Float32Array(TALK_MAX); private talkN = 0;
  private hintEl = $('talkHint'); private capEl = $('caption'); private hintOn = false; private hintX = NaN; private hintY = NaN;
  constructor(hud: Hud) {
    this.hud = hud;
    // the Mood pill: the face, "Mood · Fine" and a dot for the lowest need (its words are in the pill's label)
    this.needsEl.innerHTML = '<span id="mood" aria-hidden="true"></span><span id="moodText">Mood</span><span id="moodDot" class="good" aria-hidden="true"></span>';
    this.moodEl = $('mood'); this.moodText = $('moodText'); this.moodDot = $('moodDot');
    // The top row's and the foot's edges, measured when the window or the text size changes (never per frame): the
    // toasts sit under the top row (sportsbar.html's #toast reads --tcb), menus and the chat bubbles stay between them
    const hudEl = $('hud');
    const mark = () => {
      let bottom = 0;
      // (My car is under Tonight since 2026-12-09: the toasts and the chat bubbles stay under it too)
      for (const id of ['tonight', 'needs', 'menu', 'car']) { const r = $(id).getBoundingClientRect(); if (r.height > 0) bottom = Math.max(bottom, r.bottom); }
      let foot = innerHeight;
      // (My car moved to the top left, 2026-12-09: the foot is the view switch and the chat button)
      for (const id of ['viewBtn', 'chatBtn']) { const r = $(id).getBoundingClientRect(); if (r.height > 0) foot = Math.min(foot, r.top); }
      this.topBottom = Math.round(bottom); this.footTop = Math.round(foot);
      if (bottom > 0) hudEl.style.setProperty('--tcb', `${this.topBottom}px`);
    };
    this.placeChips = mark;
    // the map credit: one line naming the map data on a phone; in full for the first 12 s of play on a bigger screen.
    // A tap (or Enter) shows it in full again for 12 s
    const credit = $('credit');
    let briefAt = 0;
    const brief = (on: boolean) => { credit.classList.toggle('brief', on); credit.setAttribute('aria-expanded', String(!on)); };
    const later = () => { clearTimeout(briefAt); briefAt = window.setTimeout(() => brief(true), 12000); };
    credit.addEventListener('click', () => { const on = !credit.classList.contains('brief'); brief(on); if (!on) later(); });
    credit.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); credit.click(); } });
    if (innerWidth <= 520 || innerHeight <= 480) brief(true); else later();
    let queued = false;
    const relayout = () => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; mark(); }); };
    if (typeof MutationObserver !== 'undefined') new MutationObserver(relayout).observe(hudEl, { attributes: true, attributeFilter: ['hidden'] });
    addEventListener('resize', relayout);
    // Tonight: its sheet; the crowd row (Lot 57's Hud opens the about sheet), the screens row and People here take
    // Tonight's sheet down first (without moving the focus: the next sheet has it)
    const quiet = () => { $('tonightSheet').classList.remove('on'); };
    $('tonight').addEventListener('click', () => this.onTonight());
    $('chatBtn').addEventListener('click', () => this.onChat());
    $('crowd').addEventListener('click', () => { quiet(); this.onSheet(false); });
    $('tonightPeople').addEventListener('click', () => { quiet(); this.onPeople(); });
    // the chat bubbles over heads
    const talk = $('talk');
    for (let i = 0; i < TALK_MAX; i++) {
      const b = document.createElement('button'); b.type = 'button'; b.tabIndex = -1;
      b.innerHTML = `<span class="bub">${svgIcon('talk', '')}</span>`;
      b.addEventListener('click', () => { const id = this.talkId[i]; if (id >= 0) this.onTalk(id); });
      talk.append(b); this.talkEls.push(b);
    }
    this.needsEl.addEventListener('click', () => this.onNeeds());
    // the 1st | 3rd switch: a capture listener on the HUD takes the tap before Lot 57's own listener on #viewBtn (which
    // steps through the views). (owner, 2026-12-09: "1st/3rd as one tap toggle") one tap anywhere on it flips first and
    // third person; from the top view it goes back to the person view you had (as V does)
    hudEl.addEventListener('click', (e) => {
      const t = e.target as HTMLElement, sw = $('viewBtn');
      if (!sw.contains(t)) return;
      e.stopPropagation();
      this.onPersonView(this.viewNow === 'overhead' ? this.personView : this.viewNow === 'first' ? 'third' : 'first');
    }, true);
    this.settingsInit();
    $('tvchip').addEventListener('click', () => { quiet(); this.onGuide(); });
    $('cheer').addEventListener('click', () => this.onCheer());
    $('queue').addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest('button') as HTMLButtonElement | null; if (b?.dataset.id) this.onCancel(Number(b.dataset.id)); });
    $('radial').addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest('button') as HTMLButtonElement | null; if (b?.classList.contains('x')) { this.closeRadial(); this.onRadialClose(); return; } if (b?.dataset.key) this.onRadial(b.dataset.key); });
    $('sides').addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest('button') as HTMLButtonElement | null; if (b) this.onSide(b.dataset.team || null); });
    $('tiredLeave').addEventListener('click', () => { this.sheet('tired', false); this.onLeave(); });
    $('segPace').addEventListener('click', (e) => { const p = (e.target as HTMLElement).dataset.p; if (p) this.onPace(p === 'on'); });
    $('segText').addEventListener('click', (e) => { const t = (e.target as HTMLElement).dataset.t; if (t !== undefined) this.onText(Number(t) as 0 | 1 | 2); });
    // S3b: the pick list's and People here's rows, the pause menu's People here
    $('pickList').addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest('button') as HTMLButtonElement | null; if (!b?.dataset.key) return; const f = this.onPick; this.sheet('pick', false); f?.(b.dataset.key); });
    $('peopleList').addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest('button') as HTMLButtonElement | null; if (!b?.dataset.id) return; const f = this.onPerson; this.sheet('peopleSheet', false); f?.(Number(b.dataset.id)); });
    $('peopleBtn').addEventListener('click', () => { this.hud.pause(false); this.onPeople(); });
    for (let i = 0; i < 8; i++) { const e = document.createElement('i'); e.className = 'spark'; $('sparks').append(e); this.sparkEls.push(e); }
    for (const id of ['needsSheet', 'guide', 'tired', 'card', 'pick', 'peopleSheet', 'tonightSheet']) {
      const el = $(id);
      el.querySelector('[data-close]')?.addEventListener('click', () => this.sheet(id, false));
      el.addEventListener('click', (e) => { if (e.target === el) this.sheet(id, false); });
    }
    addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      for (const id of ['needsSheet', 'guide', 'tired', 'card', 'pick', 'peopleSheet', 'tonightSheet']) if ($(id).classList.contains('on')) { e.stopPropagation(); this.sheet(id, false); return; }
      if (this.radialOpen) { e.stopPropagation(); this.closeRadial(); this.onRadialClose(); }
    }, true);
  }
  // ------------------------------------------------------------------------------------------------ S1's controls
  /** the view: the 1st | 3rd switch's lit half (neither in the top view) and the camera page's three buttons */
  /** the view the switch shows, and the person view to go back to from the top view */
  viewNow: BarView = 'first'; personView: 'first' | 'third' = 'first';
  private viewTagT = 0; private viewSet = false;
  setView(v: BarView) {
    $('hud').classList.toggle('ovh', v === 'overhead');
    const sw = $('viewBtn'), changed = this.viewSet && v !== this.viewNow;
    this.viewNow = v; if (v !== 'overhead') this.personView = v; this.viewSet = true;
    sw.dataset.view = v;
    for (const b of sw.querySelectorAll<HTMLElement>('[data-pv]')) b.dataset.on = String(b.dataset.pv === v);
    const name = (x: BarView) => (x === 'first' ? 'first person' : x === 'third' ? 'third person' : 'the top view');
    const next: BarView = v === 'overhead' ? this.personView : v === 'first' ? 'third' : 'first';
    sw.setAttribute('aria-label', `Camera: ${name(v)}. Tap for ${name(next)} (V)`);
    for (const b of $('segView').querySelectorAll('button')) b.setAttribute('aria-pressed', String((b as HTMLElement).dataset.v === v));
    // the view it switched to, for a moment (not on the page's first setting)
    if (changed) {
      const tag = $('viewTag');
      tag.textContent = v === 'first' ? '1st person' : v === 'third' ? '3rd person' : 'Top view';
      tag.dataset.n = String(Number(tag.dataset.n ?? 0) + 1);   // (how many times it has shown: the checks, whose frames outlast it)
      tag.classList.add('on'); clearTimeout(this.viewTagT);
      this.viewTagT = window.setTimeout(() => tag.classList.remove('on'), 1400);
    }
  }
  /** the view tag's words while it shows (the checks) */
  get viewTagText() { const t = $('viewTag'); return t.classList.contains('on') ? t.textContent ?? '' : ''; }
  /** the crowd row in Tonight's sheet: who's here is simulated (no level by the hour any more: the room is steady) */
  setCrowdOpen(open: boolean) { $('crowdText').textContent = open ? 'Simulated people' : 'Simulated people · Closed'; }
  // ------------------------------------------------------------------------------------------------ the settings sheet
  private settingsInit() {
    const pause = $('pause');
    // the sheet opens on its first page, with the grey lines up to date
    const pause0 = this.hud.pause.bind(this.hud);
    this.hud.pause = (on: boolean) => { if (on) this.settingsPage('main', false); pause0(on); if (on) this.refreshSettings(); };
    this.hud.escapePause = () => { if (this.settingsAt === 'main') return false; this.settingsPage('main'); return true; };
    pause.addEventListener('click', (e) => {
      const t = e.target as HTMLElement;
      const open = t.closest('[data-open]') as HTMLElement | null;
      if (open) { this.settingsFrom = open; this.settingsPage(open.dataset.open!); return; }
      if (t.closest('[data-back]')) this.settingsPage('main');
      const h = (t.closest('[data-h]') as HTMLElement | null)?.dataset.h;
      if (h) this.onHints(h === 'on');
    });
    // the grey lines and the sliders' fill follow every change (a button's aria-pressed, the day, the hour, a slider)
    if (typeof MutationObserver !== 'undefined') new MutationObserver(() => this.refreshSettings()).observe(pause, { subtree: true, attributes: true, attributeFilter: ['aria-pressed'], childList: true, characterData: true });
    pause.addEventListener('input', () => this.refreshSettings());
    pause.addEventListener('change', () => this.refreshSettings());
    this.refreshSettings();
  }
  /** show a page of the settings sheet; the focus goes to its back button (or, back on the first page, to the row that
   *  opened the page) */
  settingsPage(page: string, focus = true) {
    const pause = $('pause');
    let shown: HTMLElement | null = null;
    for (const el of pause.querySelectorAll<HTMLElement>('.spage')) { const on = el.dataset.page === page; el.hidden = !on; if (on) shown = el; }
    if (!shown) return;
    this.settingsAt = page;
    const h = shown.querySelector('h2'); if (h?.id) pause.setAttribute('aria-labelledby', h.id);
    shown.scrollTop = 0;
    if (!focus) return;
    if (page === 'main') { const from = this.settingsFrom; this.settingsFrom = null; (from && !from.hidden ? from : shown.querySelector('button') as HTMLElement | null)?.focus(); }
    else (shown.querySelector('[data-back]') as HTMLElement | null)?.focus();
  }
  /** the rows' grey lines from the controls' state, and each slider's percent and fill */
  refreshSettings() {
    const pressed = (id: string, attr: string) => ($(id).querySelector('button[aria-pressed="true"]') as HTMLElement | null)?.dataset[attr] ?? null;
    const view = pressed('segView', 'v'), q = pressed('segQ', 'q');
    const VIEW: Record<string, string> = { first: 'First person', third: 'Third person', overhead: 'Top view' }, Q: Record<string, string> = { low: 'Low', hd: 'HD', ultra: 'Ultra' };
    const set = (id: string, t: string) => { const el = $(id); if (el.textContent !== t) el.textContent = t; };
    set('subCam', `${VIEW[view ?? ''] ?? 'First person'} · ${Q[q ?? ''] ?? 'Low'}`);
    const day = $('day') as HTMLSelectElement, dayName = day.options[day.selectedIndex]?.text ?? '';
    set('subClock', `${dayName} · ${$('hourOut').textContent || '—'}${pressed('segClock', 'c') === 'live' ? ' · this device' : ''}`);
    const t = pressed('segText', 't'), m = pressed('segMotion', 'm');
    set('subA11y', `${['Small', 'Medium', 'Large'][Number(t ?? 1)] ?? 'Medium'} text · ${m === 'reduced' ? 'Reduced' : 'Full'} motion`);
    for (const el of $('pause').querySelectorAll<HTMLInputElement>('input[type=range]')) {
      const lo = Number(el.min) || 0, hi = Number(el.max) || 100, f = hi > lo ? (Number(el.value) - lo) / (hi - lo) : 0;
      const fill = `${(f * 100).toFixed(1)}%`; if (el.style.getPropertyValue('--fill') !== fill) el.style.setProperty('--fill', fill);
      if (el.id.startsWith('mix-')) { set('mixv-' + el.id.slice(4), `${Math.round(Number(el.value))}%`); el.setAttribute('aria-valuetext', `${Math.round(Number(el.value))}%`); }
      else if (el.id === 'hour') el.setAttribute('aria-valuetext', $('hourOut').textContent ?? '');
    }
  }
  /** the Accessibility page's Hints buttons */
  setPace(on: boolean) { for (const b of $('segPace').querySelectorAll('button')) b.setAttribute('aria-pressed', String(((b as HTMLElement).dataset.p === 'on') === on)); }
  setHints(on: boolean) { for (const b of $('segHints').querySelectorAll('button')) b.setAttribute('aria-pressed', String(((b as HTMLElement).dataset.h === 'on') === on)); }
  /** what the settings sheet shows (the hooks) */
  settingsState() {
    const rows = [...$('pause').querySelectorAll<HTMLElement>('.srow')].map((r) => { const b = r.getBoundingClientRect(); return { open: r.dataset.open ?? r.id, title: r.querySelector('.rtt')?.textContent ?? '', sub: r.querySelector('small')?.textContent ?? '', box: [Math.round(b.x), Math.round(b.y), Math.round(b.width), Math.round(b.height)] }; });
    const page = $('pause').querySelector<HTMLElement>('.spage:not([hidden])');
    const resume = ($('pause').querySelector('.resume') as HTMLElement).getBoundingClientRect();
    return { on: $('pause').classList.contains('on'), page: this.settingsAt, title: page?.querySelector('h2')?.textContent ?? '', back: !!page?.querySelector('[data-back]'), focus: (document.activeElement as HTMLElement | null)?.textContent?.trim().slice(0, 40) ?? '', rows, resume: [Math.round(resume.x), Math.round(resume.y), Math.round(resume.width), Math.round(resume.height)] };
  }
  /** the Ultra button: unlocked by the shared entitlement (S4 reads RS2's), owner mode or the test build */
  setUltra(unlocked: boolean) {
    const b = $('segQ').querySelector('[data-q="ultra"]') as HTMLButtonElement | null;
    if (!b) return;
    b.textContent = unlocked ? 'Ultra' : 'Ultra · locked';
    if (unlocked) b.removeAttribute('aria-disabled'); else b.setAttribute('aria-disabled', 'true');
    b.dataset.locked = unlocked ? '' : '1';
  }
  /** a sheet painted over the paused game while a slow switch builds behind it */
  busy(text: string | null) {
    const el = $('busy');
    if (text) { el.textContent = text; el.classList.add('on'); } else el.classList.remove('on');
  }
  // ------------------------------------------------------------------------------------------------ S2a
  sheet(id: string, on: boolean) {
    this.hud.sheet(id, on);
    // Lot 57's sheet() focuses the first button, which can scroll a tall panel to its foot: start it at the top
    if (on) { const p = $(id).querySelector('.panel') as HTMLElement | null; if (p) p.scrollTop = 0; }
    this.onSheet(this.anySheet());
  }
  anySheet() { return ['needsSheet', 'guide', 'tired', 'order', 'pause', 'about', 'card', 'pick', 'peopleSheet', 'tonightSheet'].some((id) => $(id).classList.contains('on')); }
  isOpen(id: string) { return $(id).classList.contains('on'); }
  /** the strip: each ring's fill and colour band, the low word under a ring under 30, the mood face and the emotion */
  setNeeds(n: Record<ShownNeed, number>, mood: { value: number; label: MoodLabel; emotion: string }) {
    const key = SHOWN.map((k) => Math.round(n[k])).join(',') + mood.label + mood.emotion;
    if (key === this.lastNeeds) return; this.lastNeeds = key;
    // the dot: the lowest need's band (good, fair, low), said in words in the pill's label, never by colour alone
    let lo = 100, loK: ShownNeed = SHOWN[0];
    for (const k of SHOWN) { const v = Math.max(0, Math.min(100, n[k])); if (v < lo) { lo = v; loK = k; } }
    const b = band(lo), word = b === 'good' ? 'all your needs are good' : `${NEED_LABEL[loK]} is ${b === 'low' ? 'low' : 'fair'} (${needWord(loK, lo)})`;
    this.moodDot.className = b;
    this.moodText.textContent = `Mood · ${mood.label}`;
    this.needsEl.setAttribute('aria-label', `Mood ${mood.label}, feeling ${mood.emotion.toLowerCase()}; ${word}. Your needs: ` + SHOWN.map((k) => `${NEED_LABEL[k]} ${Math.round(n[k])}, ${needWord(k, n[k])}`).join('; ') + '. Open the panel (Tab).');
    this.needsEl.title = b === 'good' ? 'Needs: all good' : `${NEED_LABEL[loK]}: ${needWord(loK, lo)}`;
    this.moodEl.innerHTML = moodFace(mood.label);
  }
  /** the needs panel's content (labelled bars with the word and the number, the moodlets, the tokens, tonight's three) */
  fillNeeds(d: { needs: Record<ShownNeed, number>; mood: { value: number; label: string; emotion: string }; moodlets: { label: string; value: number; left: number | null }[]; tokens: number; tokenNote: string; three: { text: string; done: boolean }[]; save: string }) {
    $('needRows').innerHTML = SHOWN.map((k) => { const v = d.needs[k], b = band(v); return `<div class="needrow">${svgIcon(k, '')}<span>${NEED_LABEL[k]}</span><span class="bar"><i class="${b}" style="width:${Math.round(v)}%"></i></span><span class="word">${needWord(k, v)}</span><span class="num">${Math.round(v)}</span></div>`; }).join('');
    $('moodLine').innerHTML = `<b>Mood ${Math.round(d.mood.value)} · ${esc(d.mood.label)}</b> · feeling ${esc(d.mood.emotion.toLowerCase())}`;
    $('moodlets').innerHTML = d.moodlets.length ? d.moodlets.map((m) => `<li><span>${esc(m.label)}</span><span>${m.value > 0 ? '+' : ''}${m.value.toFixed(0)}${m.left !== null ? ` · ${Math.ceil(m.left)} min` : ''}</span></li>`).join('') : '<li><span>Nothing in particular</span><span></span></li>';
    $('tokenLine').textContent = `${d.tokens} house tokens`;
    $('tokenNote').textContent = d.tokenNote;
    const three = d.three.map((g) => `<li class="${g.done ? 'done' : ''}">${esc(g.text)}${g.done ? ' · done' : ''}</li>`).join('');
    $('threeList').innerHTML = three; $('tonightThree').innerHTML = three; $('saveNote').textContent = d.save;
    $('pauseTokens').textContent = `${d.tokens} house tokens`; $('pauseTokenNote').textContent = d.tokenNote; $('pauseThree').innerHTML = three; $('pauseSave').textContent = d.save;
  }
  /** the queue's icons (up to 3, 40 px; tap one to cancel it) */
  setQueue(items: { id: number; icon: string; label: string; now: boolean }[]) {
    const key = items.map((i) => `${i.id}${i.now ? '*' : ''}`).join(',');
    if (key === this.lastQueue) return; this.lastQueue = key;
    $('queue').innerHTML = items.map((i, k) => `<button data-id="${i.id}" class="${i.now ? 'now' : ''}" aria-label="${esc(i.label)}: tap to cancel">${svgIcon(i.icon, '')}<i aria-hidden="true">${k + 1}</i></button>`).join('');
  }
  /** the screens chip's text; its "On now: " in its own span, which a portrait screen hides (S4's second repair) */
  setTv(text: string) {
    if (text === this.lastTv) return; this.lastTv = text;
    const el = $('tvText'), pre = 'On now: ';
    const suf = ' · simulated', parts: (Node | string)[] = [];
    let body = text;
    if (body.startsWith(pre)) { const s = document.createElement('span'); s.className = 'pre'; s.textContent = pre; parts.push(s); body = body.slice(pre.length); }
    if (body.endsWith(suf)) { const s = document.createElement('span'); s.className = 'suf'; s.textContent = suf; parts.push(body.slice(0, -suf.length), s); } else parts.push(body);
    el.replaceChildren(...parts);
  }
  /** lay out the crowd and screens chips again (a change of text size; resizes are watched) */
  placeChips: () => void = () => {};
  fillGuide(d: GuideData) {
    $('guideNote').textContent = d.note;
    $('guideList').innerHTML = d.groups.map((g) => `<h3>${esc(g.title)}</h3>` + (g.rows.length ? g.rows.map((r) => `<div class="fx${r.featured ? ' feat' : ''}"><span class="t">${r.kickoff}</span>${r.homeCrest}<span>${esc(r.home)} v ${esc(r.away)}${r.featured ? ' · featured' : ''}<br><small>${esc(r.state)}</small></span>${r.awayCrest}<span class="s">${esc(r.score)}</span></div>`).join('') : `<p class="small">${esc(g.empty ?? 'No fixtures today.')}</p>`)).join('');
    $('sides').innerHTML = d.sides.map((s) => `<button data-team="${s.abbr}" aria-pressed="${d.team === s.abbr}">${s.crest}${esc(s.name)}</button>`).join('') + `<button data-team="" aria-pressed="${d.team === null}">No side</button>`;
  }
  /** an object's menu round a point: up to 6 pills, clamped on screen and kept below the top row (so a menu opened
   *  high up, on the big screen, never covers it) and above the pills at the foot and the map credit; keys 1 to 6 pick.
   *  A person's menu (info = true) is a bottom sheet instead (owner, 2026-12-08: the seamless HUD): their name and a
   *  close X, a row with an icon for each thing to do (the first highlighted), and "View profile" (the card) last */
  radial(x: number, y: number, title: string, items: RadialItem[], info = false, profile = true) {
    const el = $('radial'), portrait = innerHeight > innerWidth, n = items.length;
    this.radialItems = items; this.radialOpen = true; this.talkHide();
    const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
    el.classList.toggle('ps', info);
    if (info) {
      el.innerHTML = `<div class="psheet"><div class="phead"><span class="pname">${esc(title)}</span><button class="x" aria-label="Close">${svgIcon('close', '')}</button></div><div class="prows">`
        + items.map((it, i) => `<button role="menuitem" class="prow${i === 0 ? ' lead' : ''}" data-key="${esc(it.key)}">${svgIcon(rowIcon(it.key), '')}<span>${esc(it.label)}</span>${coarse ? '' : `<kbd aria-hidden="true">${i + 1}</kbd>`}</button>`).join('')
        + (profile ? `<button role="menuitem" class="prow info" data-key="card" aria-label="View ${esc(title)}'s profile">${svgIcon('user', '')}<span>View profile</span></button>` : '') + '</div></div>';
      el.classList.add('on');
      (el.querySelector('button[role=menuitem]') as HTMLElement | null)?.focus();
      return;
    }
    const strip = $('needs').getBoundingClientRect(), credit = $('credit').getBoundingClientRect();
    const foot = Math.min(credit.height ? credit.top : innerHeight, this.footTop || innerHeight);
    const top = Math.max(strip.height ? strip.bottom : 0, this.topBottom) + 6, bottom = Math.min(innerHeight, foot) - 6, HALF = 34;
    // the ring's radius: the usual, or less on a screen too short for it between the top row and the foot
    const R = Math.max(56, Math.min(portrait ? 80 : 92, (bottom - top) / 2 - HALF));
    const cx = Math.max(R + 60, Math.min(innerWidth - R - 60, x)), cy = Math.max(top + R + HALF, Math.min(bottom - R - HALF, y));
    const ty = cy + (n > 1 ? 0 : -44);
    el.innerHTML = `<span class="hub" style="left:${cx}px;top:${cy}px"></span><span class="title" style="left:${cx}px;top:${ty}px">${esc(title)}</span>` + items.map((it, i) => {
      const a = -Math.PI / 2 + (n > 1 ? (i / n) * Math.PI * 2 : 0), px = cx + Math.cos(a) * R, py = cy + Math.sin(a) * R;
      return `<button role="menuitem" data-key="${esc(it.key)}" style="left:${px.toFixed(0)}px;top:${py.toFixed(0)}px">${esc(it.label)}${coarse ? '' : `<kbd>${i + 1}</kbd>`}</button>`;
    }).join('');
    el.classList.add('on');
    // measured: a pill that wraps to three lines is taller than the estimate; the whole ring moves down to clear the row
    let hi = Infinity; for (const b of el.querySelectorAll('button[role=menuitem]')) hi = Math.min(hi, b.getBoundingClientRect().top);
    if (hi < top) for (const c of el.children) { const e2 = c as HTMLElement; e2.style.top = `${parseFloat(e2.style.top) + (top - hi)}px`; }
    (el.querySelector('button[role=menuitem]') as HTMLElement | null)?.focus();
  }
  // ------------------------------------------------------------------------------------------------ the chat bubbles
  /** a chat bubble over a head, the k-th this frame, at a screen point (the head's top); written only on a change */
  talkAt(k: number, id: number, name: string, x: number, y: number) {
    const b = this.talkEls[k]; if (!b) return;
    if (this.talkId[k] !== id) { this.talkId[k] = id; b.setAttribute('aria-label', `Talk to ${name}`); }
    if (Math.abs(this.talkX[k] - x) >= 1 || Math.abs(this.talkY[k] - y) >= 1) { this.talkX[k] = x; this.talkY[k] = y; b.style.transform = `translate3d(${Math.round(x)}px,${Math.round(y)}px,0)`; }
    if (k >= this.talkN || !b.classList.contains('on')) b.classList.add('on');
  }
  /** this frame's bubbles were 0..n-1: the rest fade out; the hint goes under the nearest (bubble 0) */
  talkEnd(n: number) {
    for (let k = n; k < this.talkN; k++) { this.talkEls[k].classList.remove('on'); this.talkId[k] = -1; }
    this.talkN = n;
    const show = n > 0 && !this.talkHintOff && !this.hud.hintVisible && !this.capEl.classList.contains('on');
    if (show) {
      const w = this.hintEl.offsetWidth || 190, x0 = this.talkX[0], y0 = this.talkY[0] + 12;
      const left = Math.max(12, Math.min(innerWidth - w - 12, x0 - w / 2));
      if (!(Math.abs(left - this.hintX) < 1 && Math.abs(y0 - this.hintY) < 1)) {
        this.hintX = left; this.hintY = y0;
        this.hintEl.style.transform = `translate3d(${Math.round(left)}px,${Math.round(y0)}px,0)`;
        this.hintEl.style.setProperty('--cx', `${Math.round(Math.max(14, Math.min(w - 14, x0 - left)))}px`);
      }
    }
    if (show !== this.hintOn) { this.hintOn = show; this.hintEl.classList.toggle('on', show); }
  }
  /** every chat bubble down at once (a menu or a sheet opened) */
  talkHide() { this.talkEnd(0); }
  /** what the bubbles show now (the hooks) */
  talkShown() { const out: { id: number; label: string; x: number; y: number; box: number[] }[] = []; for (let k = 0; k < this.talkN; k++) { const b = this.talkEls[k], r = b.getBoundingClientRect(); out.push({ id: this.talkId[k], label: b.getAttribute('aria-label') ?? '', x: Math.round(this.talkX[k]), y: Math.round(this.talkY[k]), box: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)] }); } return { shown: out, hint: this.hintOn ? this.hintEl.textContent : null }; }
  // ------------------------------------------------------------------------------------------------ S3b
  /** a person's card: first name, relationship level and bar, "Getting along", team if known, the mood face, their last
   *  memory with you */
  card(d: { name: string; level: string; friendship: number | null; gettingAlong: boolean; team: string | null; mood: string; emotion: string; regular: boolean; memory: string | null }) {
    $('cardTitle').textContent = d.name;
    const f = d.friendship ?? 0, w = Math.round(Math.abs(f) / 2), left = f >= 0 ? 50 : 50 - w;
    $('cardBody').innerHTML = `<div class="cardTop"><span class="face">${moodFace(d.mood as MoodLabel)}</span><span><b>${esc(d.level)}</b>${d.gettingAlong ? ' <span class="chip">Getting along</span>' : ''}${d.regular ? ' <span class="chip dim">Regular</span>' : ''}<br><small>Mood: ${esc(d.mood)} · ${esc(d.emotion.toLowerCase())}</small></span></div>`
      + `<div class="relbar" role="img" aria-label="Friendship ${d.friendship === null ? 'none yet' : Math.round(f)} of 100"><i class="${f >= 0 ? 'pos' : 'neg'}" style="left:${left}%;width:${w}%"></i><s></s></div>`
      + `<p class="small">Friendship ${d.friendship === null ? '—' : Math.round(f)} of 100 · ${d.team ? `backs the ${esc(d.team)}` : 'team: ask them'}</p>`
      + `<p>${d.memory ? esc(d.memory) : 'Nothing yet'}</p>`;
    this.sheet('card', true);
  }
  /** a list to pick from (More…, Introduce…) */
  pick(title: string, items: RadialItem[], cb: (key: string) => void) {
    $('pickTitle').textContent = title; this.onPick = cb;
    $('pickList').innerHTML = items.map((it) => `<button data-key="${esc(it.key)}">${esc(it.label)}</button>`).join('');
    this.sheet('pick', true);
  }
  /** People here: everyone present you've met, by friendship */
  people(rows: { id: number; name: string; level: string; friendship: number; gettingAlong: boolean; regular: boolean }[], cb: (id: number) => void) {
    this.onPerson = cb;
    $('peopleList').innerHTML = rows.length ? rows.map((r) => `<button data-id="${r.id}"><b>${esc(r.name)}</b><span>${esc(r.level)}${r.gettingAlong ? ' · Getting along' : ''}${r.regular ? ' · Regular' : ''}</span></button>`).join('') : '<p class="small">Nobody you\'ve met is here yet. Tap people to talk.</p>';
    this.sheet('peopleSheet', true);
  }
  get pickItems() { return [...$('pickList').querySelectorAll('button')].map((b) => ({ key: (b as HTMLElement).dataset.key, label: b.textContent })); }
  /** a lime "+" rising over a head (good) or a coral "–" puff (bad), at a screen point; CSS animates it (reduced
   *  motion: it fades in place) */
  spark(x: number, y: number, good: boolean) {
    const e = this.sparkEls[this.sparkI++ % this.sparkEls.length];
    e.className = 'spark'; void e.offsetWidth;
    e.textContent = good ? '+' : '–'; e.style.left = `${Math.round(x)}px`; e.style.top = `${Math.round(y)}px`;
    e.className = `spark on ${good ? 'good' : 'bad'}`;
    // (reduced motion has no animation: the timer takes it down either way)
    const k = ++this.sparkSeq; e.dataset.seq = String(k);
    setTimeout(() => { if (e.dataset.seq === String(k)) e.classList.remove('on'); }, 1300);
    this.sparksShown++;
  }
  sparksShown = 0; private sparkSeq = 0;
  closeRadial() { this.radialOpen = false; this.radialItems = []; const el = $('radial'); el.classList.remove('on', 'ps'); el.innerHTML = ''; }
  /** the big Cheer button takes the action button's place for 8 s after a moment */
  cheer(on: boolean) { $('cheer').classList.toggle('on', on); if (on) { this.hud.act.classList.remove('on'); this.hud.act2.classList.remove('on'); } }
  get cheering() { return $('cheer').classList.contains('on'); }
  setText(size: 0 | 1 | 2) {
    document.documentElement.classList.remove('t0', 't1', 't2'); document.documentElement.classList.add('t' + size);
    requestAnimationFrame(() => this.placeChips());
    for (const b of $('segText').querySelectorAll('button')) b.setAttribute('aria-pressed', String((b as HTMLElement).dataset.t === String(size)));
  }
}
