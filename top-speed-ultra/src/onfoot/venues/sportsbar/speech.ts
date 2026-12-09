// Speech bubbles over heads (owner, 2026-12-08: "make it where any text said pops up for everyone to see";
// owner-refs/DECISIONS.md). Every line said in the bar (yours, a guest's or a staff member's reply, a talking group's
// chatter near you) shows as a speech bubble over the speaker's head in the world: a rounded dark-glass card, the
// seamless HUD's, with the line (two lines at most, an ellipsis past them) and a tail down to the head, following the
// head's screen point every frame. It stays 3 s, longer for a longer line (to 5 s), and fades (no fade under reduced
// motion: the page's rule turns every transition off).
//   - One bubble a person (a new line replaces their last); at most 6 at once, 3 at Low; the oldest goes first.
//   - While a person has a bubble, their chat icon is down (social.ts's talkHeads skips them); bubbles sit over the chat
//     icons (#speech comes after #talk) and under the sheets.
//   - Kept between the top row and the pills at the foot (clamped), and never on each other: the nearer speaker keeps
//     their place, a farther one moves up (or, with no room up, below) the one it would cover, or waits off.
//   - A speaker off the screen, behind the camera or on the other side of the walls has no bubble: the caption strip
//     shows the line instead. A line whose bubble is up hides the caption strip (the caption still carries it for the
//     hooks), so nothing is shown twice; the caption comes back if the speaker goes off screen.
//   - Your own line in first person (your head is the camera) sits low in the middle, over the pills and the reply
//     chips, its tail pointing down at you; in third person and the overhead view, over your avatar's head.
//   - Kept in the overhead view too: the heads project from there as well, and who said what reads well from above.
//   - Screen readers: a polite live region gets "Name: line" for each line said to you or by you (or a staff
//     member's); the ambient chatter of groups near you is shown but not read out, so it can't flood the reader.
// Pooled DOM (made once), fixed scratch arrays, a bubble's style written only when it moves a pixel: no allocation a
// frame, and no draw calls. Single-player: "everyone" is everyone in the bar on your screen; nobody else sees it.
import * as THREE from 'three';

export const SPEECH_MAX = 6;
export const SPEECH_MAX_LOW = 3;
/** who's speaking: you, a guest (their id) or a staff body */
export type Speaker = { kind: 'you' } | { kind: 'npc'; id: number } | { kind: 'staff'; body: { x: number; y: number; z: number; p?: { eyes(out?: THREE.Vector3): THREE.Vector3; group: THREE.Object3D } } };
export interface SpeechCtx {
  camera: THREE.Camera; canvas: HTMLCanvasElement;
  /** your own head as the camera (first person, no game view showing you) */
  firstPerson: () => boolean;
  /** a guest's head point (written into `out`), or false when they aren't drawn or here */
  npcHead: (id: number, out: THREE.Vector3) => boolean;
  /** your head point (the avatar's eyes, or your standing height) */
  youHead: (out: THREE.Vector3) => void;
  /** the walls stand between (x, z) and you (not in the overhead view) */
  walled: (x: number, z: number) => boolean;
  topBottom: () => number; footTop: () => number;
  /** the top of whatever sits over the pills in the middle (the reply chips, the caption on a wide screen), or 0 */
  lowTop: () => number;
}

interface Entry { on: boolean; sp: Speaker; key: string; name: string; text: string; t0: number; dur: number; w: number; h: number; dist: number; captioned: boolean }
const now = () => performance.now() / 1000;
/** how long a line stays: 3 s, a little longer for a longer one, 5 s at most */
export const speechSeconds = (text: string) => Math.min(5, 3 + Math.max(0, text.length - 28) * 0.03);

export class Speech {
  private els: HTMLElement[] = []; private nameEls: HTMLElement[] = []; private textEls: HTMLElement[] = [];
  private es: Entry[] = [];
  /** per pool slot: shown now, where (the box's left and top, the tail's x in it) */
  private shown = new Uint8Array(SPEECH_MAX); private bx = new Float32Array(SPEECH_MAX); private by = new Float32Array(SPEECH_MAX); private cx = new Float32Array(SPEECH_MAX);
  /** this frame's layout: slot order (nearest first), each one's head point on screen */
  private ord = new Int32Array(SPEECH_MAX); private hx = new Float32Array(SPEECH_MAX); private hy = new Float32Array(SPEECH_MAX); private ok = new Uint8Array(SPEECH_MAX);
  private _v = new THREE.Vector3();
  private live: HTMLElement; private cap: HTMLElement;
  /** the caption's line: the slot of the last line said (its bubble up hides the caption strip) */
  private capSlot = -1; private capHidden = false;
  max = SPEECH_MAX;
  /** lines said (for the hooks) */
  said = 0;
  constructor(private c: SpeechCtx) {
    const host = document.getElementById('speech')!;
    for (let i = 0; i < SPEECH_MAX; i++) {
      const e = document.createElement('div'); e.className = 'say';
      const b = document.createElement('b'), s = document.createElement('span');
      e.append(b, s); host.append(e);
      this.els.push(e); this.nameEls.push(b); this.textEls.push(s);
      this.es.push({ on: false, sp: { kind: 'you' }, key: '', name: '', text: '', t0: 0, dur: 0, w: 0, h: 0, dist: 0, captioned: false });
    }
    this.live = document.getElementById('speechLive')!;
    this.cap = document.getElementById('caption')!;
  }
  private keyOf(sp: Speaker) { return sp.kind === 'you' ? 'you' : sp.kind === 'npc' ? `n${sp.id}` : `s${(sp.body as { role?: string }).role ?? ''}:${Math.round(sp.body.x * 10)}`; }
  /** a line said: its bubble (replacing the speaker's last, or the oldest); `announce` puts "Name: line" in the live
   *  region when the bubble is on screen now (when it isn't, the caption strip, a live region itself, reads it). Returns
   *  whether the bubble is on screen now */
  say(sp: Speaker, name: string, text: string, o: { announce?: boolean; captioned?: boolean } = {}): boolean {
    const key = sp.kind === 'staff' ? '' : this.keyOf(sp);
    let k = -1;
    for (let i = 0; i < SPEECH_MAX; i++) { const e = this.es[i]; if (e.on && ((key && e.key === key) || (sp.kind === 'staff' && e.sp.kind === 'staff' && e.sp.body === sp.body))) { k = i; break; } }
    if (k < 0) for (let i = 0; i < SPEECH_MAX; i++) if (!this.es[i].on) { k = i; break; }
    if (k < 0) { k = 0; for (let i = 1; i < SPEECH_MAX; i++) if (this.es[i].t0 < this.es[k].t0) k = i; }
    const e = this.es[k];
    e.on = true; e.sp = sp; e.key = key || this.keyOf(sp); e.name = name; e.text = text; e.t0 = this.heldAt >= 0 ? this.heldAt : now(); e.dur = speechSeconds(text); e.captioned = !!o.captioned;
    this.nameEls[k].textContent = name; this.textEls[k].textContent = text;
    this.els[k].setAttribute('data-who', e.key);
    // measured once, when the text is set (never per frame)
    this.els[k].classList.add('measure');
    e.w = this.els[k].offsetWidth; e.h = this.els[k].offsetHeight;
    this.els[k].classList.remove('measure');
    if (o.captioned) this.capSlot = k;
    this.said++;
    const onScreen = this.head(e, 0);
    if (onScreen && o.announce) this.announce(`${name}: ${text}`);
    return onScreen;
  }
  private announce(t: string) { this.live.textContent = ''; this.live.textContent = t; this.heard.push(t); if (this.heard.length > 20) this.heard.shift(); }
  /** what the live region was given, the last 20 (the hooks) */
  heard: string[] = [];
  /** (the checks) hold every line's clock: a slow test browser's frames take seconds, so a check holds the bubbles while
   *  it reads them, then lets them run out on their own time */
  private heldAt = -1;
  hold(on: boolean) {
    const t = now();
    if (on && this.heldAt < 0) this.heldAt = t;
    else if (!on && this.heldAt >= 0) { const d = t - this.heldAt; for (const e of this.es) e.t0 += d; this.heldAt = -1; }
    return this.heldAt >= 0;
  }
  /** a guest is speaking now (their chat icon stays down) */
  speaking(id: number) { const key = `n${id}`; for (let i = 0; i < SPEECH_MAX; i++) if (this.es[i].on && this.es[i].key === key) return true; return false; }
  /** every bubble down (a fast-forward, a set clock) */
  clear() { for (let i = 0; i < SPEECH_MAX; i++) this.es[i].on = false; this.capSlot = -1; this.layout(false); }
  /** the head's screen point for slot k's speaker into hx/hy; false when it's off screen, behind the walls or not drawn */
  private head(e: Entry, k: number): boolean {
    const c = this.c, W = c.canvas.clientWidth, H = c.canvas.clientHeight, v = this._v;
    if (e.sp.kind === 'you' && c.firstPerson()) {
      // your own line in first person: low in the middle, over the pills and the chips; its tail points down at you
      const low = c.lowTop(), foot = c.footTop() || H;
      this.hx[k] = W / 2; this.hy[k] = Math.min(foot, low > 0 ? low : foot) - 6; e.dist = 0;
      return true;
    }
    if (e.sp.kind === 'you') c.youHead(v);
    else if (e.sp.kind === 'npc') { if (!c.npcHead(e.sp.id, v)) return false; }
    else { const b = e.sp.body; if (b.p && b.p.group.visible) b.p.eyes(v); else v.set(b.x, b.y + 1.6, b.z); }
    if (e.sp.kind !== 'you' && c.walled(v.x, v.z)) return false;
    const cp = (c.camera as THREE.PerspectiveCamera).position;
    e.dist = Math.hypot(v.x - cp.x, v.z - cp.z);
    if (e.dist > 22) return false;
    v.y += 0.32; v.project(c.camera);
    if (v.z > 1 || v.z < -1) return false;
    const sx = (v.x * 0.5 + 0.5) * W, sy = (-v.y * 0.5 + 0.5) * H;
    if (sx < 0 || sx > W || sy < 0 || sy > H) return false;
    this.hx[k] = sx; this.hy[k] = sy;
    return true;
  }
  /** once a frame (after the camera is placed): age the lines, place the bubbles; `show` false takes them all down
   *  (the pause, a full sheet) */
  frame(show: boolean) { this.layout(show); }
  private layout(show: boolean) {
    // (2026-12-08) the camera's matrices as placed this frame: the page places it just before this (position and lookAt),
    // and without this update the heads were projected through a world matrix that didn't match the frame drawn (with the conversation's
    // over-the-shoulder framing both bubbles sat at the screen's left edge, and yours was dropped)
    (this.c.camera as THREE.PerspectiveCamera).updateMatrixWorld();
    const c = this.c, W = c.canvas.clientWidth, t = this.heldAt >= 0 ? this.heldAt : now();
    const top = c.topBottom() + 6, bot = (c.footTop() || c.canvas.clientHeight) - 6;
    // age; the slots to place this frame, newest first up to the cap, then nearest first
    let n = 0;
    for (let i = 0; i < SPEECH_MAX; i++) {
      const e = this.es[i];
      if (e.on && t - e.t0 > e.dur) { e.on = false; if (this.capSlot === i) this.capSlot = -1; }
      this.ok[i] = 0;
      if (!e.on || !show) continue;
      if (!this.head(e, i)) continue;
      this.ok[i] = 1; this.ord[n++] = i;
    }
    // the cap: the newest `max`
    while (n > this.max) { let o = 0; for (let j = 1; j < n; j++) if (this.es[this.ord[j]].t0 < this.es[this.ord[o]].t0) o = j; this.ok[this.ord[o]] = 0; this.ord[o] = this.ord[--n]; }
    // nearest first (an insertion sort over at most six)
    for (let i = 1; i < n; i++) { const a = this.ord[i]; let j = i - 1; while (j >= 0 && this.es[this.ord[j]].dist > this.es[a].dist) { this.ord[j + 1] = this.ord[j]; j--; } this.ord[j + 1] = a; }
    let placed = 0;
    for (let q = 0; q < n; q++) {
      const k = this.ord[q], e = this.es[k], w = e.w, h = e.h;
      const x = Math.max(8, Math.min(W - w - 8, this.hx[k] - w / 2));
      // the tail's tip at the head point: the box 10 px over it
      let y = this.hy[k] - 10 - h;
      y = Math.max(top, Math.min(bot - h, y));
      // clear of the bubbles already placed (nearer speakers): up over the one it would cover, else below it
      for (let tries = 0; tries < 4; tries++) {
        let hit = -1;
        for (let p = 0; p < q; p++) { const j = this.ord[p]; if (!this.ok[j]) continue; if (x < this.bx[j] + this.es[j].w + 4 && this.bx[j] < x + w + 4 && y < this.by[j] + this.es[j].h + 4 && this.by[j] < y + h + 4) { hit = j; break; } }
        if (hit < 0) break;
        const up = this.by[hit] - h - 6;
        y = up >= top ? up : this.by[hit] + this.es[hit].h + 6;
        if (y + h > bot) { y = -1; break; }
      }
      if (y < 0) { this.ok[k] = 0; continue; }
      // the last check: still clear of every placed one
      let clash = false;
      for (let p = 0; p < q && !clash; p++) { const j = this.ord[p]; if (this.ok[j] && x < this.bx[j] + this.es[j].w && this.bx[j] < x + w && y < this.by[j] + this.es[j].h && this.by[j] < y + h) clash = true; }
      if (clash) { this.ok[k] = 0; continue; }
      const tail = Math.max(14, Math.min(w - 14, this.hx[k] - x));
      const el = this.els[k];
      if (Math.abs(this.bx[k] - x) >= 1 || Math.abs(this.by[k] - y) >= 1 || !this.shown[k]) { this.bx[k] = x; this.by[k] = y; el.style.transform = `translate3d(${Math.round(x)}px,${Math.round(y)}px,0)`; }
      if (Math.abs(this.cx[k] - tail) >= 1) { this.cx[k] = tail; el.style.setProperty('--cx', `${Math.round(tail)}px`); }
      // the tail flips up when the bubble had to sit below the head
      const below = y > this.hy[k];
      if (below !== el.classList.contains('below')) el.classList.toggle('below', below);
      placed++;
    }
    for (let i = 0; i < SPEECH_MAX; i++) {
      const on = !!this.ok[i];
      if (on !== !!this.shown[i]) { this.shown[i] = on ? 1 : 0; this.els[i].classList.toggle('on', on); }
    }
    // the caption strip: hidden while the bubble of its line is up
    const hide = this.capSlot >= 0 && !!this.ok[this.capSlot];
    if (hide !== this.capHidden) { this.capHidden = hide; this.cap.classList.toggle('bubbled', hide); }
    return placed;
  }
  /** what shows now (the hooks): name, text and the box, nearest first */
  report() {
    const out: { name: string; text: string; who: string; x: number; y: number; w: number; h: number; below: boolean; age: number }[] = [];
    const t = now();
    for (let i = 0; i < SPEECH_MAX; i++) {
      if (!this.shown[i]) continue;
      const e = this.es[i], r = this.els[i].getBoundingClientRect();
      out.push({ name: e.name, text: e.text, who: e.key, x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), below: this.els[i].classList.contains('below'), age: +(t - e.t0).toFixed(2) });
    }
    // (2026-12-08, free text) every line up now, laid out or not, with when it was said (performance.now() ms): a slow
    // test browser's frame can take longer than a reply's delay, so a check reads the line's own time here
    const lines: { who: string; name: string; text: string; at: number }[] = [];
    for (let i = 0; i < SPEECH_MAX; i++) { const e = this.es[i]; if (e.on) lines.push({ who: e.key, name: e.name, text: e.text, at: Math.round(e.t0 * 1000) }); }
    return { shown: out, lines, live: this.live.textContent ?? '', heard: this.heard.slice(), held: this.heldAt >= 0, captionHidden: this.capHidden, max: this.max, said: this.said };
  }
}
