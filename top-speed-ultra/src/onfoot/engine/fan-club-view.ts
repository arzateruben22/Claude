// What Chad's "Fan Club" looks and sounds like, the same at both walkable venues (the rules are engine/fan-club.ts):
//   - the HUD button (#fanBtn in each page, its glass in src/ui/chatGlass.css .cg-fan): shown only when the player is Chad
//     and the gate is open; the ring that drains while it runs and refills in the cooldown; the "Photos N" chip above it; F on
//     a keyboard;
//   - the speech bubbles over the fans' heads, the same glass as everyone's (chatGlass.css .cg-bubble): a pool of three (the
//     brief's "at most three on screen"; fewer while another glass box is up), kept off each other, the top bar and the button;
//   - the fans' raised phones (one small dark box each: one instanced mesh, one draw call, 12 triangles a phone), the
//     flashes and the lens glint's four-point sparkle (one point sprite each in one Points object: one draw call);
//   - the arm poses (a fan's phone up; Chad's hand to the sunglasses, to the lapel, a point) on the people builder's
//     bones, after the venue's own animation;
//   - the sounds, synthesized here (Web Audio, as engine/venue-music.ts): a soft chime for the glint and a shutter
//     click for a picture, at the venue's effects volume; nothing voiced, nothing downloaded;
//   - the lifetime picture count, one number in the profile ('tsu.profile' fanPhotos), for a later Driver page line.
// Made once; nothing here allocates in a frame.
import { pageAway, speaker, wake } from '../../game/audio/pageSound';
import * as THREE from 'three';
import { ownTexture } from '../../game/render/own-pixels';
import type { Person } from '../people';
import { holds } from '../blocky/grip';
import { sideInsets, BUBBLE_GAP, BUBBLE_TAIL } from '../../ui/chatGlass';

// ------------------------------------------------------------------------------------------------ the profile count
/** add pictures to the lifetime count (a number in the profile, nothing else); returns the new total */
export function addLifetimePhotos(k: number): number {
  if (!(k > 0)) return lifetimePhotos();
  try {
    const p = JSON.parse(localStorage.getItem('tsu.profile') ?? '{}') ?? {};
    const n = (typeof p.fanPhotos === 'number' && isFinite(p.fanPhotos) ? p.fanPhotos : 0) + Math.round(k);
    p.fanPhotos = n;
    localStorage.setItem('tsu.profile', JSON.stringify(p));
    return n;
  } catch { return 0; }
}
export function lifetimePhotos(): number {
  try { const p = JSON.parse(localStorage.getItem('tsu.profile') ?? '{}'); return typeof p?.fanPhotos === 'number' ? p.fanPhotos : 0; } catch { return 0; }
}

// ------------------------------------------------------------------------------------------------ the button
export class FanButton {
  readonly el: HTMLButtonElement | null;
  private chip: HTMLElement | null;
  private shown = false; private ringKind = ''; private ringStep = -1; private chipN = -1;
  onPress: () => void = () => {};
  constructor() {
    this.el = document.getElementById('fanBtn') as HTMLButtonElement | null;
    this.chip = document.getElementById('fanChip');
    this.el?.addEventListener('click', this.click);
    addEventListener('keydown', this.key);
  }
  private readonly click = (e: MouseEvent) => { e.preventDefault(); this.onPress(); };
  private readonly key = (e: KeyboardEvent) => {
    if (e.key !== 'f' && e.key !== 'F') return;
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target as HTMLElement | null;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    if (!this.shown) return;
    e.preventDefault(); this.onPress();
  };
  dispose() {
    this.el?.removeEventListener('click', this.click);
    removeEventListener('keydown', this.key);
    this.onPress = () => {};
  }
  get visible() { return this.shown; }
  show(on: boolean) {
    if (on === this.shown || !this.el) return;
    this.shown = on; this.el.classList.toggle('on', on);
    if (!on && this.chip) this.chip.classList.remove('on');
  }
  /** the ring: 'run' drains (k from 1 to 0), 'cool' refills (0 to 1), 'idle' full; written only when it changes a step */
  ring(kind: 'idle' | 'run' | 'cool', k: number) {
    const el = this.el; if (!el) return;
    const step = Math.round(Math.max(0, Math.min(1, k)) * 100);
    if (kind !== this.ringKind) {
      this.ringKind = kind; el.classList.toggle('run', kind === 'run'); el.classList.toggle('cool', kind === 'cool');
      el.setAttribute('aria-label', kind === 'run' ? "Fan Club (Chad's emote): running, press to wrap up" : kind === 'cool' ? "Fan Club (Chad's emote): cooling down" : "Fan Club (Chad's emote)");
      el.setAttribute('aria-disabled', String(kind === 'cool'));
    }
    if (step !== this.ringStep) { this.ringStep = step; el.style.setProperty('--fan-k', String(step / 100)); }
  }
  /** the chip over the button: this emote's pictures (null hides it) */
  photos(n: number | null) {
    const c = this.chip; if (!c) return;
    c.classList.toggle('on', n !== null && this.shown);
    if (n !== null && n !== this.chipN) { this.chipN = n; c.textContent = `Photos ${n}`; }
  }
  rect() { return this.el && this.shown ? this.el.getBoundingClientRect() : null; }
}

// ------------------------------------------------------------------------------------------------ the bubbles
const BUBBLES = 3;
export class FanBubbles {
  private els: HTMLElement[] = []; private txt: HTMLElement[] = [];
  private head: (((out: THREE.Vector3) => boolean) | null)[] = [];
  private until = new Float64Array(BUBBLES); private key = new Int32Array(BUBBLES).fill(-1);
  private sx = new Float32Array(BUBBLES); private sy = new Float32Array(BUBBLES); private ok = new Uint8Array(BUBBLES);
  private last = new Float32Array(BUBBLES * 2).fill(-9999); private cx = new Float32Array(BUBBLES); private on = new Uint8Array(BUBBLES);
  private ord = [0, 1, 2];
  private _v = new THREE.Vector3();
  private t = 0;
  private cap = document.getElementById('caption');
  /** lines said, for the checks: the most on screen at once */
  maxShown = 0; said = 0;
  /** `topBottom`: the top bar's lower edge where a bubble's left is at x; `room`: how many of the three blurs the page's other
   *  glass leaves (chatGlass.css, rule 5) */
  constructor(private camera: THREE.Camera, private canvas: HTMLCanvasElement, private avoid: () => DOMRect | null, private topBottom: (x: number) => number, private room: () => number,
    /** the page's other bubbles: the upper edge of the one a box would touch, or -1 */
    private others?: (x: number, y: number, w: number, h: number) => number) {
    let box = document.getElementById('fanSays');
    if (!box) { box = document.createElement('div'); box.id = 'fanSays'; box.setAttribute('aria-hidden', 'true'); (document.getElementById('hud') ?? document.body).append(box); }
    for (let i = 0; i < BUBBLES; i++) {
      const d = document.createElement('div'); d.className = 'fanSay cg-bubble cg-glass far';
      const s = document.createElement('span'), t = document.createElement('i'); s.className = 'cg-line'; t.className = 'cg-tail'; d.append(s, t); box.append(d);
      this.els.push(d); this.txt.push(s); this.head.push(null);
    }
  }
  /** a line over someone's head: their key (a new line replaces theirs), the head point, how long */
  say(key: number, text: string, seconds: number, head: (out: THREE.Vector3) => boolean) {
    let i = this.key.indexOf(key);
    if (i < 0) { i = 0; for (let k = 1; k < BUBBLES; k++) if (this.until[k] < this.until[i]) i = k; }
    this.key[i] = key; this.until[i] = this.t + seconds; this.head[i] = head; this.txt[i].textContent = text; this.said++;
    this.last[i * 2] = -9999;
  }
  clear() { for (let i = 0; i < BUBBLES; i++) { this.until[i] = 0; this.key[i] = -1; this.head[i] = null; } this.update(0); }
  get shown() { let k = 0; for (let i = 0; i < BUBBLES; i++) if (this.on[i]) k++; return k; }
  rects() { const out: { x: number; y: number; w: number; h: number; text: string }[] = []; for (let i = 0; i < BUBBLES; i++) if (this.on[i]) { const b = this.els[i].getBoundingClientRect(); out.push({ x: b.x, y: b.y, w: b.width, h: b.height, text: this.txt[i].textContent ?? '' }); } return out; }
  update(dt: number) {
    this.t += dt;
    const W = this.canvas.clientWidth, H = this.canvas.clientHeight;
    for (let i = 0; i < BUBBLES; i++) {
      this.ok[i] = 0;
      if (this.until[i] <= this.t || !this.head[i]) continue;
      const v = this._v; if (!this.head[i]!(v)) continue;
      v.project(this.camera);
      if (v.z > 1 || v.x < -1.1 || v.x > 1.1 || v.y < -1.1 || v.y > 1.1) continue;
      this.sx[i] = (v.x + 1) / 2 * W; this.sy[i] = (1 - v.y) / 2 * H - 14; this.ok[i] = 1;
    }
    // the lowest on screen first (the nearest speaker, mostly): each one above moves up clear of those below it
    const o = this.ord; o.sort((a, b) => this.sy[b] - this.sy[a]);
    const btn = this.avoid(), room = this.room();
    const placed: number[] = [];
    // (the caption strip, when it stands on its own: a fan's bubble goes over it too, or waits)
    const cl = this.cap?.classList, cap = cl?.contains('on') && !cl.contains('bubbled') && this.ok.some((v) => v) ? this.cap!.getBoundingClientRect() : null;
    let k = 0;
    for (const i of o) {
      const el = this.els[i];
      if (!this.ok[i] || k >= room) { if (this.on[i]) { this.on[i] = 0; el.classList.remove('on'); } continue; }
      const w = el.offsetWidth || 160, h = el.offsetHeight || 34, side = sideInsets(), left = 8 + side.l;
      let x = Math.max(left, Math.min(W - w - 8 - side.r, this.sx[i] - w / 2)), y = this.sy[i] - h;
      let clear = false;
      for (let pass = 0; pass < 4; pass++) {
        let moved = false;
        for (const j of placed) {
          const jx = this.last[j * 2], jy = this.last[j * 2 + 1], jw = this.els[j].offsetWidth || 160, jh = this.els[j].offsetHeight || 34;
          if (x < jx + jw + 4 && x + w + 4 > jx && y < jy + jh + BUBBLE_GAP - 2 && y + h + BUBBLE_GAP - 2 > jy) { y = jy - h - BUBBLE_GAP; moved = true; }
        }
        const over = this.others?.(x, y, w, h) ?? -1;
        if (over >= 0) { y = over - h - BUBBLE_GAP; moved = true; }
        if (cap && x < cap.right + 4 && x + w + 4 > cap.left && y < cap.bottom + BUBBLE_GAP - 2 && y + h + BUBBLE_GAP - 2 > cap.top) { y = cap.top - h - BUBBLE_GAP; moved = true; }
        if (btn && x < btn.right + 6 && x + w > btn.left - 6 && y < btn.bottom + 6 && y + h > btn.top - 30) { x = Math.max(left, btn.left - w - 10); moved = true; }
        if (!moved) { clear = true; break; }
      }
      // no clear place found, or none under the top row: it waits
      if (!clear || y < this.topBottom(x) + 6) { if (this.on[i]) { this.on[i] = 0; el.classList.remove('on'); } continue; }
      if (Math.abs(x - this.last[i * 2]) > 0.5 || Math.abs(y - this.last[i * 2 + 1]) > 0.5) { el.style.transform = `translate(${x.toFixed(0)}px, ${y.toFixed(0)}px)`; }
      this.last[i * 2] = x; this.last[i * 2 + 1] = y;
      const cx = Math.max(BUBBLE_TAIL, Math.min(w - BUBBLE_TAIL, this.sx[i] - x));
      if (Math.abs(cx - this.cx[i]) >= 1) { this.cx[i] = cx; el.style.setProperty('--cx', `${cx.toFixed(0)}px`); }
      placed.push(i);
      if (!this.on[i]) { this.on[i] = 1; el.classList.add('on'); }
      k++;
    }
    if (k > this.maxShown) this.maxShown = k;
  }
}

// ------------------------------------------------------------------------------------------------ phones, flashes, sparkle
const PHONES = 7, SPOTS = 8;
function starTexture() {
  const t = ownTexture(64, 64, (g) => {
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 30);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.18, 'rgba(255,250,235,0.9)'); gr.addColorStop(0.45, 'rgba(255,235,200,0.25)'); gr.addColorStop(1, 'rgba(255,230,200,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    // the four points
    g.fillStyle = 'rgba(255,255,255,0.95)';
    g.beginPath(); g.moveTo(32, 1); g.lineTo(35, 29); g.lineTo(63, 32); g.lineTo(35, 35); g.lineTo(32, 63); g.lineTo(29, 35); g.lineTo(1, 32); g.lineTo(29, 29); g.closePath(); g.fill();
  });
  t.colorSpace = THREE.SRGBColorSpace; return t;
}
export class FanFx {
  readonly root = new THREE.Group();
  private phones: THREE.InstancedMesh;
  private pts: THREE.Points;
  private pos: Float32Array; private col: Float32Array; private size: Float32Array;
  private life = new Float32Array(SPOTS); private dur = new Float32Array(SPOTS); private big = new Float32Array(SPOTS);
  private follow: (((out: THREE.Vector3) => boolean) | null)[] = new Array(SPOTS).fill(null);
  private _m = new THREE.Matrix4(); private _q = new THREE.Quaternion(); private _e = new THREE.Euler(); private _s = new THREE.Vector3(1, 1, 1); private _v = new THREE.Vector3();
  /** flashes and sparkles shown (for the checks) */
  flashes = 0; sparkles = 0;
  constructor() {
    this.root.name = 'fan-club';
    const mat = new THREE.MeshLambertMaterial({ color: 0x1d2026 });
    this.phones = new THREE.InstancedMesh(new THREE.BoxGeometry(0.085, 0.165, 0.014), mat, PHONES);
    this.phones.name = 'fan-phones'; this.phones.count = 0; this.phones.frustumCulled = false; this.phones.visible = false;
    this.root.add(this.phones);
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(SPOTS * 3); this.col = new Float32Array(SPOTS * 3); this.size = new Float32Array(SPOTS);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(this.col, 3)); g.setAttribute('size', new THREE.BufferAttribute(this.size, 1));
    const m = new THREE.ShaderMaterial({
      uniforms: { map: { value: starTexture() }, scale: { value: 600 } },
      vertexShader: 'attribute float size; attribute vec3 color; varying vec3 vC; uniform float scale; void main(){ vC = color; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = size * scale / max(0.2, -mv.z); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform sampler2D map; varying vec3 vC; void main(){ vec4 t = texture2D(map, gl_PointCoord); gl_FragColor = vec4(vC * t.rgb * t.a, 1.0); }',
      transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending,
    });
    this.pts = new THREE.Points(g, m); this.pts.name = 'fan-flashes'; this.pts.frustumCulled = false; this.pts.visible = false; this.pts.renderOrder = 7;
    this.root.add(this.pts);
  }
  /** the screen's height in pixels, for the points' size */
  setScale(viewH: number, fovDeg: number) { (this.pts.material as THREE.ShaderMaterial).uniforms.scale.value = viewH / (2 * Math.tan((fovDeg * Math.PI) / 360)); }
  /** a flash at a point that follows (a phone), or the sparkle (big, longer) */
  spot(at: (out: THREE.Vector3) => boolean, kind: 'flash' | 'sparkle') {
    let i = 0; for (let k = 1; k < SPOTS; k++) if (this.life[k] < this.life[i]) i = k;
    this.follow[i] = at; this.dur[i] = kind === 'flash' ? 0.32 : 0.7; this.life[i] = this.dur[i]; this.big[i] = kind === 'flash' ? 0.22 : 0.16;
    if (kind === 'flash') this.flashes++; else this.sparkles++;
  }
  /** this frame's phones: `hands` lists each raised phone's hand point and the way its holder faces */
  phonesAt(n: number, at: (i: number, out: THREE.Vector3) => number) {
    let k = 0;
    for (let i = 0; i < n && k < PHONES; i++) {
      const h = at(i, this._v);
      if (!Number.isFinite(h)) continue;
      this._e.set(-0.18, h, 0); this._q.setFromEuler(this._e);
      this._m.compose(this._v, this._q, this._s); this.phones.setMatrixAt(k++, this._m);
    }
    this.phones.count = k; this.phones.visible = k > 0;
    if (k) this.phones.instanceMatrix.needsUpdate = true;
  }
  get phonesUp() { return this.phones.visible ? this.phones.count : 0; }
  /** (for the checks) where the first raised phone is drawn, its size and whether it's in the scene */
  phoneProbe() {
    if (!this.phones.count) return null;
    this.phones.getMatrixAt(0, this._m); this._v.setFromMatrixPosition(this._m);
    let inScene = false; for (let o: THREE.Object3D | null = this.root; o; o = o.parent) if ((o as THREE.Scene).isScene) inScene = true;
    return { x: +this._v.x.toFixed(3), y: +this._v.y.toFixed(3), z: +this._v.z.toFixed(3), count: this.phones.count, visible: this.phones.visible && this.root.visible, inScene };
  }
  /** a flash or the sparkle is drawn now */
  get lit() { return this.pts.visible; }
  update(dt: number) {
    let any = false;
    for (let i = 0; i < SPOTS; i++) {
      if (this.life[i] <= 0) { this.col[i * 3] = this.col[i * 3 + 1] = this.col[i * 3 + 2] = 0; this.size[i] = 0; continue; }
      this.life[i] -= dt;
      const f = this.follow[i];
      if (!f || !f(this._v)) { this.life[i] = 0; continue; }
      const k = Math.max(0, this.life[i] / this.dur[i]), u = 1 - k;
      const flash = this.big[i] > 0.2;
      const b = flash ? Math.pow(k, 1.6) * 1.6 : Math.sin(Math.min(1, u * 1.4) * Math.PI) * 1.4;
      this.pos[i * 3] = this._v.x; this.pos[i * 3 + 1] = this._v.y; this.pos[i * 3 + 2] = this._v.z;
      this.col[i * 3] = b; this.col[i * 3 + 1] = b * (flash ? 0.98 : 0.95); this.col[i * 3 + 2] = b * (flash ? 0.94 : 0.85);
      this.size[i] = this.big[i] * (flash ? 0.7 + 0.6 * u : 0.5 + 0.9 * Math.sin(Math.min(1, u * 1.2) * Math.PI));
      any = true;
    }
    this.pts.visible = any;
    if (any) { const g = this.pts.geometry; (g.attributes.position as THREE.BufferAttribute).needsUpdate = true; (g.attributes.color as THREE.BufferAttribute).needsUpdate = true; (g.attributes.size as THREE.BufferAttribute).needsUpdate = true; }
  }
  clear() { this.life.fill(0); this.phones.count = 0; this.phones.visible = false; this.pts.visible = false; }
  dispose() { this.phones.geometry.dispose(); (this.phones.material as THREE.Material).dispose(); this.pts.geometry.dispose(); const m = this.pts.material as THREE.ShaderMaterial; m.uniforms.map.value.dispose(); m.dispose(); }
}

// ------------------------------------------------------------------------------------------------ arm poses
interface Arm { arm: THREE.Object3D | null; fore: THREE.Object3D | null; hand: THREE.Object3D | null; fing: THREE.Object3D | null; armL: THREE.Object3D | null; foreL: THREE.Object3D | null; head: THREE.Object3D | null }
const ARMS = new WeakMap<Person, Arm>();
const armsOf = (p: Person): Arm => {
  let a = ARMS.get(p);
  if (!a) { const f = (n: string) => p.group.getObjectByName(n) ?? null; a = { arm: f('armR'), fore: f('foreR'), hand: f('handR'), fing: f('fingR'), armL: f('armL'), foreL: f('foreL'), head: f('head') }; ARMS.set(p, a); }
  return a;
};
const _q = new THREE.Quaternion(), _t = new THREE.Quaternion(), _ax = new THREE.Vector3();
const DEG = Math.PI / 180;
/**
 * An arm raised on the people builder's bones (rest-frame axes, as lot57/npcs.ts armPose): the upper arm lowered from
 * the rest A-pose by `down` of its angle, lifted `lift` degrees forward and turned `twist` degrees in (toward the body's
 * midline), the elbow bent `elbow` degrees, all blended in by k.
 */
export function raiseArm(p: Person, side: 'R' | 'L', k: number, lift: number, elbow: number, twist: number) {
  if (k <= 0) return;
  const A = armsOf(p), arm = side === 'R' ? A.arm : A.armL, fore = side === 'R' ? A.fore : A.foreL;
  if (!arm || !fore) return;
  const a = p.rig.armAngle, s = side === 'R' ? 1 : -1;
  _t.setFromAxisAngle(_ax.set(0, 0, 1), s * (a - 10 * DEG) * 0.85).multiply(_q.setFromAxisAngle(_ax.set(1, 0, 0), -lift * DEG)).multiply(_q.setFromAxisAngle(_ax.set(0, 1, 0), -s * twist * DEG));
  arm.quaternion.slerp(_t, Math.min(1, k));
  _t.setFromAxisAngle(_ax.set(Math.cos(a), -s * Math.sin(a), 0), -elbow * DEG);
  fore.quaternion.slerp(_t, Math.min(1, k));
}
/** a fan's phone up in front of her face (the right hand) */
export function phonePose(p: Person, k: number) {
  if (k <= 0) return;
  const arm = armsOf(p);
  if (k > .3) holds(arm.hand, 'phone');
  // Look down at the screen as it comes up, then through it at the scene.
  const raised = Math.min(1,k);
  arm.head?.quaternion.multiply(_q.setFromAxisAngle(_ax.set(1,0,0), .16*Math.sin(Math.PI*raised)));
  raiseArm(p, 'R', raised, 78, 92, 22);
}
/** Chad's moves: the hand to the sunglasses (the rig's hand reaches the brow), to the lapel, a point at the fans */
export function chadPose(p: Person, move: 'glasses' | 'lapel' | 'point', k: number) {
  if (k > 0.3) holds(armsOf(p).hand, move === 'glasses' ? 'pinch' : move === 'lapel' ? 'stick' : 'point');
  if (move === 'glasses') raiseArm(p, 'R', k, 62, 148, 38);
  else if (move === 'lapel') raiseArm(p, 'R', k, 28, 108, 46);
  else raiseArm(p, 'R', k, 84, 8, 8);
}
/** the right hand's point (between the wrist and the fingers), into `out` */
export function handPoint(p: Person, out: THREE.Vector3) {
  const A = armsOf(p); if (!A.hand) return false;
  A.hand.updateWorldMatrix(true, false); out.setFromMatrixPosition(A.hand.matrixWorld);
  if (A.fing) { A.fing.updateWorldMatrix(false, false); _v2.setFromMatrixPosition(A.fing.matrixWorld); out.lerp(_v2, 0.5); }
  return true;
}
const _v2 = new THREE.Vector3();

// ------------------------------------------------------------------------------------------------ the sounds
export class FanSound {
  private ctx: AudioContext | null = null;
  /** the venue's effects volume (0..1; 0 while paused or muted) */
  constructor(private volume: () => number) {}
  /** made on the press (a user gesture, so a phone lets it play) */
  wake() {
    if (this.ctx || typeof window === 'undefined') return;
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    try { this.ctx = new AC(); } catch { this.ctx = null; }
  }
  played = { chime: 0, shutter: 0 };
  private out(level: number) {
    const c = this.ctx, v = this.volume() * level; if (!c || v <= 0.001 || pageAway()) return null;
    if (c.state !== 'running') wake(c);
    const g = c.createGain(); g.gain.value = v; g.connect(speaker(c)); return g;
  }
  /** the lens glint: two soft bell partials, a fifth apart, a quick shimmer */
  chime() {
    this.played.chime++;
    const c = this.ctx, o = this.out(0.22); if (!c || !o) return;
    const t = c.currentTime;
    for (const [f, d, a] of [[1568, 0.9, 1], [2349, 0.7, 0.6], [3136, 0.45, 0.3]] as const) {
      const osc = c.createOscillator(), g = c.createGain();
      osc.type = 'sine'; osc.frequency.value = f;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a, t + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t + d);
      osc.connect(g); g.connect(o); osc.start(t); osc.stop(t + d + 0.05);
    }
  }
  /** a phone's shutter: a short filtered noise tick and a softer second one */
  shutter() {
    this.played.shutter++;
    const c = this.ctx, o = this.out(0.18); if (!c || !o) return;
    const t = c.currentTime, len = Math.floor(c.sampleRate * 0.06), buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    let s = 12345; for (let i = 0; i < len; i++) { s = (Math.imul(s, 1103515245) + 12345) >>> 0; d[i] = ((s / 4294967296) * 2 - 1) * Math.exp(-i / (len * 0.12)) + (i > len * 0.55 ? ((s % 997) / 997 - 0.5) * 0.6 * Math.exp(-(i - len * 0.55) / (len * 0.08)) : 0); }
    const src = c.createBufferSource(), bp = c.createBiquadFilter();
    src.buffer = buf; bp.type = 'bandpass'; bp.frequency.value = 3200; bp.Q.value = 0.9;
    src.connect(bp); bp.connect(o); src.start(t);
  }
  dispose() { void this.ctx?.close().catch(() => {}); this.ctx = null; }
}
