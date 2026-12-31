// Speech bubbles over heads (owner, 2026-12-08: "make it where any text said pops up for everyone to see";
// owner-refs/DECISIONS.md). Every line said in the bar (yours, a guest's or a staff member's reply, a talking group's
// chatter near you) shows as a speech bubble over the speaker's head in the world: a drop of clear glass (owner, 2026-12-21,
// "Let's do G1 for the chat boxes"; its look is src/ui/chatGlass.css .cg-bubble) with the line (two lines at most, an ellipsis
// past them) and a tail down to the head, following the head's screen point every frame. It stays 3 s, longer for a longer
// line (to 5 s), and fades (no fade under reduced motion: the page's rule turns every transition off).
//   - One bubble a person (a new line replaces their last). (2026-12-29) One on the screen at a time, none
//     while other glass is up (`max`): each one blurs the live picture behind it. The guests' own chatter gives way first, the
//     oldest line of it, so a line said to you or by you is never pushed off by it.
//   - While a line waits on your answer (the talk panel, `only` 'talk') the panel alone has it: no bubbles.
//   - While a person has a bubble, their chat icon is down (social.ts's talkHeads skips them); bubbles sit over the chat
//     icons (#speech comes after #talk) and under the sheets.
//   - Kept between the top row and the pills at the foot (clamped), inside a notched phone's sides, and never on each other:
//     the nearer speaker keeps their place, a farther one moves up (or, with no room up, below) the one it would cover, 14 px
//     apart so the tail between them hangs free. (2026-12-22) A farther one never lies on a nearer speaker's face: it slides
//     aside as far as its tail still reaches its own speaker, or waits off. With no room over its own speaker's head it waits too:
//     never on their face.
//   - (2026-12-23) Never on a toast ("Guests are playing pool"): the toast's lower edge is the top row's while it is up, and a line
//     with no room left under it waits until it has gone.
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
import { B } from '../../people/body';
import type { Person } from '../../people';
import { sideInsets, BUBBLE_GAP, BUBBLE_TAIL } from '../../../ui/chatGlass';

/** the lines kept at once, and the bubbles on the screen at once (chatGlass.css, rule 5: at most three blurs) */
const POOL = 6;
export const SPEECH_MAX = 1;      // (owner, 2026-12-29: not "all over the place when there's multiple messages": one line on the screen at a time)
/** farther than this from the camera, metres, a bubble is the smaller, clearer one */
const FAR = 5;
/** a face, metres from the eyes: this far up, down and to each side */
const FACE = { up: 0.17, down: 0.2, side: 0.19 };
/** the top of a drawn head in the middle of it, hair or cap and all, in the head bone's own space (metres over the bone): the figure's
 *  highest point as it was built. Heads differ by 0.15 m from cropped to curly, and a tail over the eyes hangs in front of the head
 *  seen from the side at arm's length. Measured once a body */
const crowns = new WeakMap<Person, { bone: THREE.Object3D; y: number } | null>();
function crown(p: Person, out: THREE.Vector3) {
  let c = crowns.get(p);
  if (c === undefined) {
    let m: THREE.SkinnedMesh | null = null; p.group.traverse((o) => { if (!m && (o as THREE.SkinnedMesh).isSkinnedMesh && /^lod\d$/.test(o.name)) m = o as THREE.SkinnedMesh; });
    const s = m as THREE.SkinnedMesh | null, bone = s?.skeleton.bones[B.head];
    if (s && !s.geometry.boundingBox) s.geometry.computeBoundingBox();
    crowns.set(p, c = s && bone ? { bone, y: s.geometry.boundingBox!.max.y - p.rig.joints[B.head][1] + 0.02 } : null);
  }
  if (!c) return false;
  c.bone.updateWorldMatrix(true, false); out.set(0, c.y, 0).applyMatrix4(c.bone.matrixWorld); return true;
}
/** who's speaking: you, a guest (their id) or a staff body */
export type Speaker = { kind: 'you' } | { kind: 'npc'; id: number } | { kind: 'staff'; body: { x: number; y: number; z: number; p?: Person } };
export interface SpeechCtx {
  camera: THREE.Camera; canvas: HTMLCanvasElement;
  /** your own head as the camera (first person, no game view showing you) */
  firstPerson: () => boolean;
  /** a guest's head point (written into `out`), or false when they aren't drawn or here */
  npcHead: (id: number, out: THREE.Vector3) => boolean;
  /** a guest's body while it's drawn in full, or null for a flat card */
  npcBody: (id: number) => Person | null;
  /** your head point (the avatar's eyes, or your standing height) */
  youHead: (out: THREE.Vector3) => void;
  /** the walls stand between (x, z) and you (not in the overhead view) */
  walled: (x: number, z: number) => boolean;
  /** the top row's lower edge where a bubble's left is at x; the pills' upper edge at the foot */
  topBottom: (x: number) => number; footTop: () => number;
  /** the top of whatever sits over the pills in the middle (the reply chips, the caption on a wide screen), or 0 */
  lowTop: () => number;
  /** a toast is up: `topBottom` and `footTop` leave it room, and a line that finds none left waits for it */
  notice?: () => boolean;
}

interface Entry { on: boolean; sp: Speaker; key: string; name: string; text: string; t0: number; dur: number; w: number; h: number; dist: number; captioned: boolean; wait: number }
const yours = (e: Entry) => e.captioned || e.sp.kind === 'you';
const now = () => performance.now() / 1000;
/** how long a line stays: 3 s, a little longer for a longer one, 5 s at most */
export const speechSeconds = (text: string) => Math.min(5, 3 + Math.max(0, text.length - 28) * 0.03);

export class Speech {
  private els: HTMLElement[] = []; private nameEls: HTMLElement[] = []; private textEls: HTMLElement[] = [];
  private es: Entry[] = [];
  /** per pool slot: shown now, where (the box's left and top, the tail's x in it) */
  private shown = new Uint8Array(POOL); private bx = new Float32Array(POOL); private by = new Float32Array(POOL); private cx = new Float32Array(POOL);
  /** this frame's layout: slot order (nearest first), each one's head point on screen, the eyes' height there and the pixels a
   *  metre is (0: no face to keep clear, as yours) */
  private ord = new Int32Array(POOL); private hx = new Float32Array(POOL); private hy = new Float32Array(POOL); private ok = new Uint8Array(POOL);
  private ex = new Float32Array(POOL); private ey = new Float32Array(POOL); private pm = new Float32Array(POOL);
  /** their head is on the screen this frame, their bubble up or not (the chat icons keep off these faces) */
  private seen = new Uint8Array(POOL);
  private _v = new THREE.Vector3();
  private live: HTMLElement; private cap: HTMLElement;
  /** the caption's line: the slot of the last line said (its bubble up hides the caption strip) */
  private capSlot = -1; private capHidden = false;
  max = SPEECH_MAX;
  /** whose lines show: everyone's; only those said to you or by you (Chad's fans are over: their lines are the bubbles then); or
   *  only the one that waits on your answer (the talk panel is up) */
  only: 'all' | 'yours' | 'talk' = 'all';
  /** the bubbles on the screen now */
  up = 0;
  /** lines said (for the hooks) */
  said = 0;
  constructor(private c: SpeechCtx) {
    const host = document.getElementById('speech')!;
    for (let i = 0; i < POOL; i++) {
      const e = document.createElement('div'); e.className = 'say cg-bubble cg-glass';
      const b = document.createElement('b'), s = document.createElement('span'), t = document.createElement('i');
      b.className = 'cg-name'; s.className = 'cg-line'; t.className = 'cg-tail'; t.setAttribute('aria-hidden', 'true');
      e.append(b, s, t); host.append(e);
      this.els.push(e); this.nameEls.push(b); this.textEls.push(s);
      this.es.push({ on: false, sp: { kind: 'you' }, key: '', name: '', text: '', t0: 0, dur: 0, w: 0, h: 0, dist: 0, captioned: false, wait: 0 });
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
    for (let i = 0; i < POOL; i++) { const e = this.es[i]; if (e.on && ((key && e.key === key) || (sp.kind === 'staff' && e.sp.kind === 'staff' && e.sp.body === sp.body))) { k = i; break; } }
    if (k < 0) for (let i = 0; i < POOL; i++) if (!this.es[i].on) { k = i; break; }
    if (k < 0) { k = 0; for (let i = 1; i < POOL; i++) if (this.es[i].t0 < this.es[k].t0) k = i; }
    const e = this.es[k];
    e.on = true; e.sp = sp; e.key = key || this.keyOf(sp); e.name = name; e.text = text; e.t0 = this.heldAt >= 0 ? this.heldAt : now(); e.dur = speechSeconds(text); e.captioned = !!o.captioned; e.wait = 0;
    this.nameEls[k].textContent = name; this.textEls[k].textContent = text;
    this.els[k].setAttribute('data-who', e.key);
    // near or far as they are when they say it (yours in first person, low on the screen, is the smaller one too)
    e.dist = 0; const onScreen = this.head(e, k);
    this.els[k].classList.toggle('far', e.dist > FAR || (sp.kind === 'you' && this.c.firstPerson()));
    // measured once, when the text is set (never per frame)
    e.w = this.els[k].offsetWidth; e.h = this.els[k].offsetHeight;
    if (o.captioned) this.capSlot = k;
    this.said++;
    if (onScreen && o.announce) this.announce(`${name}: ${text}`);
    // a new line in a bubble already up is another width: placed again now, not a frame late (its tail hung off its edge)
    if (this.shown[k]) this.layout(this.showing);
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
  speaking(id: number) { const key = `n${id}`; for (let i = 0; i < POOL; i++) if (this.es[i].on && this.es[i].key === key) return true; return false; }
  /** every bubble down (a fast-forward, a set clock) */
  /** this speaker's line leaves with them (unless they have said another since) */
  drop(sp: Speaker, text: string) {
    const key = this.keyOf(sp);
    for (let i = 0; i < POOL; i++) { const e = this.es[i]; if (e.on && e.key === key && e.text === text) { e.on = false; if (this.capSlot === i) this.capSlot = -1; this.layout(this.showing); } }
  }
  clear() { for (let i = 0; i < POOL; i++) this.es[i].on = false; this.capSlot = -1; this.layout(false); }
  /** the head's screen point for slot k's speaker into hx/hy; false when it's off screen, behind the walls or not drawn */
  private head(e: Entry, k: number): boolean {
    const c = this.c, W = c.canvas.clientWidth, H = c.canvas.clientHeight, v = this._v;
    if (e.sp.kind === 'you' && c.firstPerson()) {
      // your own line in first person: low in the middle, over the pills and the chips; its tail points down at you
      const low = c.lowTop(), foot = c.footTop() || H;
      this.hx[k] = W / 2; this.hy[k] = Math.min(foot, low > 0 ? low : foot) - 6; this.pm[k] = 0; e.dist = 0;
      return true;
    }
    let body: Person | null = null;
    if (e.sp.kind === 'you') c.youHead(v);
    else if (e.sp.kind === 'npc') { if (!c.npcHead(e.sp.id, v)) return false; body = c.npcBody(e.sp.id); }
    else { const b = e.sp.body; if (b.p && b.p.group.visible) { b.p.eyes(v); body = b.p; } else v.set(b.x, b.y + 1.6, b.z); }
    if (e.sp.kind !== 'you' && c.walled(v.x, v.z)) return false;
    const cp = (c.camera as THREE.PerspectiveCamera).position;
    e.dist = Math.hypot(v.x - cp.x, v.z - cp.z);
    if (e.dist > 22) return false;
    const ex = v.x, ey = v.y, ez = v.z;
    if (!body || !crown(body, v)) v.y += 0.32;
    v.project(c.camera);
    if (v.z > 1 || v.z < -1) return false;
    const sx = (v.x * 0.5 + 0.5) * W, sy = (-v.y * 0.5 + 0.5) * H;
    if (sx < 0 || sx > W || sy < 0 || sy > H) return false;
    this.hx[k] = sx; this.hy[k] = sy;
    // (their face, for the farther bubbles to keep off; yours is turned away in third person)
    v.set(ex, ey, ez).project(c.camera); this.ex[k] = (v.x * 0.5 + 0.5) * W; this.ey[k] = (-v.y * 0.5 + 0.5) * H;
    this.pm[k] = e.sp.kind === 'you' ? 0 : (this.ey[k] - (-v.set(ex, ey + 0.32, ez).project(c.camera).y * 0.5 + 0.5) * H) / 0.32;
    return true;
  }
  /** does a box lie on the face of slot j's speaker? */
  private onFace(j: number, x: number, y: number, w: number, h: number) {
    const m = this.pm[j], fx = this.ex[j], fy = this.ey[j];
    return m > 0 && x < fx + FACE.side * m && fx - FACE.side * m < x + w && y < fy + FACE.down * m && fy - FACE.up * m < y + h;
  }
  /** does a chat icon with its tip at (x, y) lie on the face of someone speaking, nearer than `d` metres? (social.ts leaves it out) */
  onSpeaker(x: number, y: number, d: number) {
    for (let i = 0; i < POOL; i++) if (this.seen[i] && this.es[i].on && this.es[i].dist < d && this.onFace(i, x - 16, y - 31, 32, 31)) return true;
    return false;
  }
  /** of the first n slots in `ord` that still show, the one to give way: the guests' own chatter before a line said to you or
   *  by you, then the oldest */
  private least(n: number) {
    let o = -1;
    for (let j = 0; j < n; j++) {
      if (!this.ok[this.ord[j]]) continue;
      if (o < 0) { o = j; continue; }
      const a = this.es[this.ord[j]], b = this.es[this.ord[o]];
      if (yours(a) === yours(b) ? a.t0 < b.t0 : yours(b)) o = j;
    }
    return o;
  }
  /** once a frame (after the camera is placed): age the lines, place the bubbles; `show` false takes them all down
   *  (the pause, a full sheet) */
  frame(show: boolean) { this.showing = show; this.layout(show); }
  private showing = false; private lastT = 0;
  /** the upper edge of a bubble up now that this box would touch, or -1 (the fans' bubbles keep off these) */
  over(x: number, y: number, w: number, h: number) {
    for (let i = 0; i < POOL; i++) if (this.shown[i] && x < this.bx[i] + this.es[i].w + 4 && this.bx[i] < x + w + 4 && y < this.by[i] + this.es[i].h + BUBBLE_GAP - 2 && this.by[i] < y + h + BUBBLE_GAP - 2) return this.by[i];
    return -1;
  }
  private layout(show: boolean) {
    // (2026-12-08) the camera's matrices as placed this frame: the page places it just before this (position and lookAt),
    // and without this update the heads were projected through a world matrix that didn't match the frame drawn (with the conversation's
    // over-the-shoulder framing both bubbles sat at the screen's left edge, and yours was dropped)
    (this.c.camera as THREE.PerspectiveCamera).updateMatrixWorld();
    const c = this.c, W = c.canvas.clientWidth, t = this.heldAt >= 0 ? this.heldAt : now();
    // (while a toast is up the lines sit lower: never down onto the talk panel or the caption either)
    const low = c.notice?.() ? c.lowTop() : 0, foot = c.footTop() || c.canvas.clientHeight, bot = (low > 0 ? Math.min(low, foot) : foot) - 6;
    // age; the slots to place this frame: whose lines show now, up to the cap, then nearest first
    let n = 0;
    for (let i = 0; i < POOL; i++) {
      const e = this.es[i];
      if (e.on && t - e.t0 > e.dur) { e.on = false; if (this.capSlot === i) this.capSlot = -1; }
      this.ok[i] = 0; this.seen[i] = 0;
      if (!e.on || !show) continue;
      if (this.only === 'talk' ? i !== this.capSlot && !(e.sp.kind === 'you' && !c.firstPerson()) : this.only === 'yours' && !yours(e)) continue;
      if (!this.head(e, i)) continue;
      this.seen[i] = 1; if (this.only === 'talk') continue;      // (the panel has the line: no bubble beside it)
      this.ok[i] = 1; this.ord[n++] = i;
    }
    // the caption strip shows while its line has no bubble up (its speaker is off the screen, behind you or behind a wall): it
    // is a slab of glass itself then, so the bubbles keep to one fewer, in this same frame
    const strip = this.only !== 'talk' && this.cap.classList.contains('on');
    const cap = Math.max(0, this.max - (strip && !(this.capSlot >= 0 && this.ok[this.capSlot]) ? 1 : 0));
    // the cap: the guests' own chatter goes first, then the oldest
    while (n > cap) { const o = this.least(n); this.ok[this.ord[o]] = 0; this.ord[o] = this.ord[--n]; }
    // nearest first (an insertion sort over at most three)
    for (let i = 1; i < n; i++) { const a = this.ord[i]; let j = i - 1; while (j >= 0 && this.es[this.ord[j]].dist > this.es[a].dist) { this.ord[j + 1] = this.ord[j]; j--; } this.ord[j + 1] = a; }
    let placed = 0;
    const side = n ? sideInsets() : null, left = 8 + (side?.l ?? 0), right = W - 8 - (side?.r ?? 0);
    for (let q = 0; q < n; q++) {
      const k = this.ord[q], e = this.es[k], w = e.w, h = e.h;
      let x = Math.max(left, Math.min(right - w, this.hx[k] - w / 2));
      const top = c.topBottom(x) + 6;
      // no room for it between the top row and the foot (sideways, over the typing box and the keyboard): it waits
      if (bot - h < top) { this.ok[k] = 0; continue; }
      // the tail's tip at the head point: the box 10 px over it
      let y = this.hy[k] - 10 - h;
      y = Math.max(top, Math.min(bot - h, y));
      // off the face of whoever is talking with you, when they stand behind this one (yours, in third person): up over it
      const g = this.capSlot, guest = g >= 0 && g !== k && this.seen[g] && this.es[g].dist >= e.dist;
      if (guest && !(e.sp.kind === 'you' && c.firstPerson()) && this.onFace(g, x, y, w, h)) y = Math.max(top, Math.floor(this.ey[g] - FACE.up * this.pm[g] - h - 2));
      // clear of the bubbles already placed (nearer speakers): up over the one it would cover, else below it
      for (let tries = 0; tries < 4; tries++) {
        let hit = -1;
        for (let p = 0; p < q; p++) { const j = this.ord[p]; if (!this.ok[j]) continue; if (x < this.bx[j] + this.es[j].w + 4 && this.bx[j] < x + w + 4 && y < this.by[j] + this.es[j].h + BUBBLE_GAP - 2 && this.by[j] < y + h + BUBBLE_GAP - 2) { hit = j; break; } }
        if (hit < 0) break;
        const up = this.by[hit] - h - BUBBLE_GAP;
        y = up >= top ? up : this.by[hit] + this.es[hit].h + BUBBLE_GAP;
        if (y + h > bot) { y = -1; break; }
      }
      if (y < 0) { this.ok[k] = 0; continue; }
      // off a nearer speaker's face: aside, the shorter way, as far as the tail still reaches this one's head
      for (let p = 0; p < q; p++) {
        const j = this.ord[p]; if (!this.onFace(j, x, y, w, h)) continue;
        const f = FACE.side * this.pm[j] + 4, to = this.hx[k] < this.ex[j] ? this.ex[j] - f - w : this.ex[j] + f;
        if (to >= left && to <= right - w && this.hx[k] - to >= BUBBLE_TAIL && this.hx[k] - to <= w - BUBBLE_TAIL) x = to;
      }
      // the last check: still clear of every placed one, of every nearer speaker's face, your guest's, and their own (no room over their head:
      // it waits; the panel or the caption strip has the line)
      let clash = this.onFace(k, x, y, w, h) || (guest && this.onFace(g, x, y, w, h));
      for (let p = 0; p < q && !clash; p++) { const j = this.ord[p]; clash = this.onFace(j, x, y, w, h) || (!!this.ok[j] && x < this.bx[j] + this.es[j].w && this.bx[j] < x + w && y < this.by[j] + this.es[j].h && this.by[j] < y + h); }
      if (clash) { this.ok[k] = 0; continue; }
      const tail = Math.max(BUBBLE_TAIL, Math.min(w - BUBBLE_TAIL, this.hx[k] - x));
      const el = this.els[k];
      if (Math.abs(this.bx[k] - x) >= 1 || Math.abs(this.by[k] - y) >= 1 || !this.shown[k]) { this.bx[k] = x; this.by[k] = y; el.style.transform = `translate3d(${Math.round(x)}px,${Math.round(y)}px,0)`; }
      if (Math.abs(this.cx[k] - tail) >= 1) { this.cx[k] = tail; el.style.setProperty('--cx', `${Math.round(tail)}px`); }
      // the tail flips up when the bubble had to sit below the head
      const below = y > this.hy[k];
      if (below !== el.classList.contains('below')) el.classList.toggle('below', below);
      placed++;
    }
    // the caption strip: hidden while the bubble of its line is up. (Should that bubble have found no room after all, the strip
    // shows, and one more bubble gives way to it)
    const hide = this.capSlot >= 0 && !!this.ok[this.capSlot];
    if (strip && !hide) while (placed > Math.max(0, this.max - 1)) { this.ok[this.ord[this.least(n)]] = 0; placed--; }
    // a toast took a line's room: the line's clock waits with it (at most a line's own time), so it still shows once the toast is gone
    const dt = Math.min(0.25, Math.max(0, t - this.lastT)); this.lastT = t;
    if (show && c.notice?.()) for (let i = 0; i < POOL; i++) { const e = this.es[i]; if (e.on && this.seen[i] && !this.ok[i] && e.wait < 5) { e.wait += dt; e.t0 += dt; } }
    this.up = placed;
    for (let i = 0; i < POOL; i++) {
      const on = !!this.ok[i];
      if (on !== !!this.shown[i]) { this.shown[i] = on ? 1 : 0; this.els[i].classList.toggle('on', on); }
    }
    if (hide !== this.capHidden) { this.capHidden = hide; this.cap.classList.toggle('bubbled', hide); }
    return placed;
  }
  /** (the hooks) a speaker's face as this frame's layout has it, their bubble up or not */
  faceOf(key: string) { for (let i = 0; i < POOL; i++) if (this.es[i].on && this.es[i].key === key && this.seen[i]) return { x: Math.round(this.ex[i]), y: Math.round(this.ey[i]), m: +this.pm[i].toFixed(1) }; return null; }
  /** (2026-12-28) how far, in pixels, your talk's panel stands over the eyes or the mouth (17 cm under them, the whole of it) of whoever speaks to
   *  you from within 2.6 m; 0 when it is clear. A phone on its side and a shorter guest at arm's length: 6 to 26 */
  underPanel() {
    const low = this.c.lowTop(); let over = 0;
    if (low > 0) for (let i = 0; i < POOL; i++) if (this.es[i].on && this.seen[i] && this.pm[i] > 0 && this.es[i].dist < 2.6 && Math.abs(this.ex[i] - this.c.canvas.clientWidth / 2) < 180) over = Math.max(over, this.ey[i] + Math.max(8, 0.17 * this.pm[i]) + 6 - low);
    return over;
  }
  /** what shows now (the hooks): name, text and the box of each; how far its speaker is, where its tail hangs (px from the box's
   *  left), and the speaker's face as the layout has it (the eyes' screen point and the pixels a metre is there; null for yours) */
  report() {
    const out: { name: string; text: string; who: string; x: number; y: number; w: number; h: number; below: boolean; age: number; far: boolean; dist: number; tail: number; face: { x: number; y: number; m: number } | null }[] = [];
    const t = now();
    for (let i = 0; i < POOL; i++) {
      if (!this.shown[i]) continue;
      const e = this.es[i], el = this.els[i], r = el.getBoundingClientRect();
      out.push({ name: e.name, text: e.text, who: e.key, x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), below: el.classList.contains('below'), age: +(t - e.t0).toFixed(2),
        far: el.classList.contains('far'), dist: +e.dist.toFixed(2), tail: Math.round(this.cx[i]), face: this.pm[i] > 0 ? { x: Math.round(this.ex[i]), y: Math.round(this.ey[i]), m: +this.pm[i].toFixed(1) } : null });
    }
    // (2026-12-08, free text) every line up now, laid out or not, with when it was said (performance.now() ms): a slow
    // test browser's frame can take longer than a reply's delay, so a check reads the line's own time here
    const lines: { who: string; name: string; text: string; at: number }[] = [];
    for (let i = 0; i < POOL; i++) { const e = this.es[i]; if (e.on) lines.push({ who: e.key, name: e.name, text: e.text, at: Math.round(e.t0 * 1000) }); }
    return { shown: out, lines, live: this.live.textContent ?? '', heard: this.heard.slice(), held: this.heldAt >= 0, captionHidden: this.capHidden, max: this.max, said: this.said };
  }
}
