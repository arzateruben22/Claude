// The security guard at the back door (owner, 2026-12-08 ~1:30 PM PT: "a security guard right there wearing a security
// shirt and make there an action to show ur ID and make a fake ID pop up showing generic information"; ref
// owner-refs/images/vv-doors-2026-12-08/back-door-security-guard-here.png, "right there" = beside the back door).
//   - One staff body from the people builder (guests/guest.ts staffGuest: his own person in a uniform), a
//     black tee and dark trousers, with "SECURITY" across the chest and the back: one small two-quad mesh on the chest
//     bone with a canvas texture (one extra draw call; nothing instanced to share). Outside the back door on the lot
//     side (layout.ts GUARD_AT), on duty while the bar is open, gone when it's closed.
//   - Idle stance facing the lot; turns to face you (and his head follows you) when you come within 7 m outside, and
//     greets you once per approach (a speech bubble, the staff path in speech.ts).
//   - "Show ID" (his sheet's first row, or the action pill near the door): he asks for it, a made-up ID card pops up
//     (IdCard below), you hand it over, he says you're good and you're waved in. The back door stays usable either way
//     (he never blocks it: the walk-in tests and the lot's walkers use it), so "waved in" is his line and the toast.
//   - The card is a game prop: invented issuer ("Orange Coast Resident Card"), no seal, no flag, no state, no real
//     licence layout; a made-up date of birth that makes you 21+, a made-up number, your character's name and a
//     snapshot of your avatar rendered once off screen.
import * as THREE from 'three';
import { ownTexture } from '../../../game/render/own-pixels';
import { buildPerson } from '../../people';
import type { Person, PersonOptions } from '../../people';
import { staffGuest } from '../../guests/guest';
import type { Frame } from '../../engine/frame';
import { withFillRim } from './look';
import { GUARD_AT, GUARD_MAIN } from './layout';
import { VV_SHUT } from './blackout';
import { hash32, mulberry } from '../../engine/sim/rng';

export const GUARD_NAME = 'Security';
/** within this of him (and outside) the action pill offers Show ID */
export const GUARD_NEAR_M = 3.2;
const FACE_M = 7;

/** the guard's options: a man of his own (guests/guest.ts) in a black tee and dark trousers (the uniform path the staff use) */
export function guardOptions(): PersonOptions {
  return staffGuest(4637, 'bar', { kind: 'tee', color: 0x111114, sleeve: 0.25, neck: 'crew', trousers: 0x1a1a1f }, 'm');
}

/** "SECURITY" in light grey on a transparent canvas (drawn once) */
function letteringTexture() {
  const t = ownTexture(256, 56, (g, w, h) => {
    g.fillStyle = '#ECECEC'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '900 40px "Arial Black", Arial, Helvetica, sans-serif';
    // (letter-spaced by hand: canvas letterSpacing isn't everywhere)
    const word = 'SECURITY', gap = 5;
    const ws = [...word].map((ch) => g.measureText(ch).width), total = ws.reduce((a, b) => a + b, 0) + gap * (word.length - 1);
    const k = Math.min(1, (w - 12) / total);
    g.save(); g.translate(w / 2, h / 2 + 2); g.scale(k, 1);
    let x = -total / 2;
    for (let i = 0; i < word.length; i++) { g.fillText(word[i], x + ws[i] / 2, 0); x += ws[i] + gap; }
    g.restore();
  });
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

export class Guard {
  p: Person;
  x: number; z: number; y = 0; heading: number;
  on = false;
  role = 'guard' as const;
  /** your ID has been checked tonight (this visit) */
  idShown = false;
  /** how many times he greeted you, asked, checked */
  greeted = 0; asked = 0; checked = 0;
  private baseYaw: number;
  private near = false;
  private letters: THREE.Mesh;
  private tex: THREE.Texture;
  readonly fill = { value: new THREE.Color(0, 0, 0) };
  private lod: 1 | 2 = 2;
  private _v = new THREE.Vector3();
  /** shut to players: he is at the door on your side of the building (the two are never in sight together) */
  private post(youX: number, youZ: number) {
    const main = this.F.toFrame(youX, youZ)[1] < 6; if (main === this.main) return;
    this.main = main; [this.x, this.z] = this.F.fromFrame(...(main ? GUARD_MAIN : GUARD_AT)); this.y = main ? 0.15 : 0;
    this.baseYaw = this.heading = this.F.yawFromFrame(0, main ? -1 : 1); this.near = false;
  }
  private main = false;
  constructor(private F: Frame, quality: 'phone' | 'high') {
    this.p = buildPerson({ ...guardOptions(), quality, lod: 2 });
    this.p.group.name = 'staff-guard'; this.p.group.userData.group = 'staff';
    [this.x, this.z] = F.fromFrame(GUARD_AT[0], GUARD_AT[1]);
    this.baseYaw = this.heading = F.yawFromFrame(0, 1);
    // the lettering: front and back quads in one mesh on the chest bone, across the chest a little under the collar
    const d = this.p.rig.dims, w = d.chestHalf * 2 * 0.86, h = w * (56 / 256);
    const yc = d.chestY + (d.shoulderY - d.chestY) * 0.42, zf = d.chestZ + 0.007, zb = -d.chestZ - 0.007;
    const chest = this.p.group.getObjectByName('chest');
    const oy = yc - d.chestY;
    const pos = new Float32Array([
      -w / 2, oy - h / 2, zf, w / 2, oy - h / 2, zf, w / 2, oy + h / 2, zf, -w / 2, oy + h / 2, zf,
      w / 2, oy - h / 2, zb, -w / 2, oy - h / 2, zb, -w / 2, oy + h / 2, zb, w / 2, oy + h / 2, zb,
    ]);
    const nrm = new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1]);
    const uv = new Float32Array([0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1]);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
    this.tex = letteringTexture();
    const m = new THREE.MeshLambertMaterial({ map: this.tex, emissive: 0xffffff, emissiveMap: this.tex, emissiveIntensity: 0.22, transparent: true, alphaTest: 0.35, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    withFillRim(m, this.fill);
    this.letters = new THREE.Mesh(g, m); this.letters.name = 'guard-security-lettering';
    this.letters.castShadow = false; this.letters.receiveShadow = false; this.letters.frustumCulled = false;
    (chest ?? this.p.group).add(this.letters);
    this.p.group.traverse((o) => { const mm = o as THREE.Mesh; if (mm.isMesh) { mm.castShadow = false; if (mm !== this.letters) withFillRim(mm.material as THREE.Material, this.fill); } });
    this.p.group.visible = false;
  }
  /** what the chest shows (the hooks) */
  get lettering() { return { word: 'SECURITY', front: true, back: true, mesh: this.letters.name, onChestBone: this.letters.parent?.name === 'chest' }; }
  get shirt() { return this.p.options.outfit[0]?.color ?? null; }
  /** once a frame: on duty with the clock, turn to you when you're close outside, greet once per approach */
  update(dt: number, s: { open: boolean; night: number; youX: number; youZ: number; youOutside: boolean; camX: number; camZ: number; say: (line: string) => void }) {
    this.on = s.open; if (VV_SHUT) this.post(s.youX, s.youZ);
    this.p.group.visible = this.on;
    if (!this.on) { this.near = false; return; }
    // (the lot's fill after dark, a little more: he stands in the back door's light)
    this.fill.value.setRGB(0.24 * s.night, 0.22 * s.night, 0.2 * s.night);
    const dx = s.youX - this.x, dz = s.youZ - this.z, d = Math.hypot(dx, dz);
    const close = s.youOutside && d < FACE_M;
    const want = close ? Math.atan2(dx, dz) : this.baseYaw;
    this.heading += Math.atan2(Math.sin(want - this.heading), Math.cos(want - this.heading)) * Math.min(1, dt * 3);
    if (close) this.p.lookAt(this._v.set(s.youX, this.y + 1.55, s.youZ)); else if (this.near) this.p.lookAt(null);
    if (close && !this.near && d < 4.5) { this.greeted++; s.say(VV_SHUT && this.checked ? 'Find that ID yet?' : this.idShown ? 'Welcome back.' : s.night > 0.3 ? 'Evening.' : 'Afternoon.'); }
    if (!close || d >= 4.5) { if (d > 6) this.near = false; } else this.near = true;
    // LOD by the camera's distance: LOD 1 close up, LOD 2 farther
    const cd = Math.hypot(s.camX - this.x, s.camZ - this.z), lod: 1 | 2 = cd < 12 ? 1 : 2;
    if (lod !== this.lod) {
      this.lod = lod; this.p.setLod(lod);
      this.p.group.traverse((o) => { const mm = o as THREE.Mesh; if (mm.isMesh) { mm.castShadow = false; if (mm !== this.letters) withFillRim(mm.material as THREE.Material, this.fill); } });
    }
    this.p.play('idle');
    this.p.group.position.set(this.x, this.y, this.z); this.p.group.rotation.y = this.heading;
    this.p.update(dt);
  }
  /** a tap's ray meets him (a standing cylinder, r 0.42, 0 to 1.95 m): the distance along the ray, or null */
  hit(ray: THREE.Ray, maxT: number): number | null {
    if (!this.on) return null;
    const ox = ray.origin.x - this.x, oz = ray.origin.z - this.z, dx = ray.direction.x, dz = ray.direction.z, R = 0.42;
    const a = dx * dx + dz * dz, b = 2 * (ox * dx + oz * dz), c = ox * ox + oz * oz - R * R;
    if (a < 1e-9) return null;
    const disc = b * b - 4 * a * c; if (disc < 0) return null;
    const t = (-b - Math.sqrt(disc)) / (2 * a); if (t < 0.2 || t > maxT) return null;
    const y = ray.origin.y + ray.direction.y * t;
    return y >= this.y && y <= this.y + 1.95 ? t : null;
  }
  dist(x: number, z: number) { return Math.hypot(x - this.x, z - this.z); }
  /** the guard faces a point now (Show ID) */
  face(x: number, z: number) { this.heading = Math.atan2(x - this.x, z - this.z); }
  dispose(scene: THREE.Scene) {
    scene.remove(this.p.group);
    this.letters.geometry.dispose(); (this.letters.material as THREE.Material).dispose(); this.tex.dispose();
    const sk = new Set<THREE.Skeleton>(); this.p.group.traverse((o) => { const m = o as THREE.SkinnedMesh; if (m.isSkinnedMesh && m.skeleton) sk.add(m.skeleton); });
    this.p.dispose(); for (const k of sk) k.dispose();
  }
}

// ------------------------------------------------------------------------------------------------ the ID card
export interface IdFields { name: string; born: string; age: number; idNo: string; height: string; eyes: string; issuer: string; issued: string; note: string; portrait: boolean }

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** the made-up details, from your character's name (the same every time for the same character) */
export function idFields(name: string, heightM: number, now: Date): Omit<IdFields, 'portrait'> {
  const r = mulberry(hash32('vv-id', name));
  const age = 24 + Math.floor(r() * 14);                       // 24 to 37: comfortably 21+
  const m = Math.floor(r() * 12), dd = 1 + Math.floor(r() * 28);
  // the birthday already passed this year, so the age above is exact
  const year = now.getFullYear() - age - (m > now.getMonth() || (m === now.getMonth() && dd > now.getDate()) ? 1 : 0);
  const digits = () => String(Math.floor(r() * 10));
  const idNo = `OCR ${Array.from({ length: 4 }, digits).join('')} ${Array.from({ length: 4 }, digits).join('')}`;
  const inches = Math.round(heightM / 0.0254), ft = Math.floor(inches / 12);
  const eyes = ['Brown', 'Dark brown', 'Hazel', 'Green', 'Blue', 'Grey'][Math.floor(r() * 6)];
  const iy = now.getFullYear() - 1 - Math.floor(r() * 3);
  return {
    name, age, born: `${dd} ${MONTHS[m]} ${year}`, idNo, height: `${ft}′ ${inches - ft * 12}″`, eyes,
    issuer: 'Orange Coast Resident Card', issued: `${MONTHS[Math.floor(r() * 12)]} ${iy}`,
    note: 'Game prop — not a real ID',
  };
}

/** a snapshot of a person's head and shoulders, rendered once off screen into a data URL (a fresh LOD 1 copy of the
 *  same options in a scene of its own, so the page's scene and your avatar aren't touched) */
export function portraitOf(renderer: THREE.WebGLRenderer, opts: PersonOptions, W = 120, H = 150): string | null {
  let p: Person | null = null;
  const rt = new THREE.WebGLRenderTarget(W, H, { samples: 4 }); rt.texture.colorSpace = THREE.SRGBColorSpace;
  const prevRT = renderer.getRenderTarget(), prevClear = renderer.getClearColor(new THREE.Color()), prevAlpha = renderer.getClearAlpha(), prevAuto = renderer.autoClear;
  try {
    p = buildPerson({ ...opts, quality: 'high', lod: 1 });
    p.play('idle'); p.update(0.016);
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xfff4e6, 0x3a3440, 2.2));
    const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(1.2, 2.4, 2.5); scene.add(key);
    scene.add(p.group); p.group.updateMatrixWorld(true);
    const e = p.eyes(new THREE.Vector3());
    const cam = new THREE.PerspectiveCamera(24, W / H, 0.05, 10);
    cam.position.set(e.x, e.y - 0.08, e.z + 1.35); cam.lookAt(e.x, e.y - 0.1, e.z); cam.updateMatrixWorld();
    renderer.setRenderTarget(rt); renderer.autoClear = true; renderer.setClearColor(0x9fb4c8, 1); renderer.clear();
    renderer.render(scene, cam);
    const buf = new Uint8Array(W * H * 4); renderer.readRenderTargetPixels(rt, 0, 0, W, H, buf);
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d')!, img = g.createImageData(W, H);
    for (let y = 0; y < H; y++) img.data.set(buf.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);
    g.putImageData(img, 0, 0);
    return cv.toDataURL('image/png');
  } catch { return null; }
  finally {
    renderer.setRenderTarget(prevRT); renderer.setClearColor(prevClear, prevAlpha); renderer.autoClear = prevAuto;
    rt.dispose();
    if (p) { const sk = new Set<THREE.Skeleton>(); p.group.traverse((o) => { const m = o as THREE.SkinnedMesh; if (m.isSkinnedMesh && m.skeleton) sk.add(m.skeleton); }); p.dispose(); for (const k of sk) k.dispose(); }
  }
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

/** the card on screen: a modal dialog (dark glass), focus kept inside, Escape or Close shuts it, "Hand it over" passes
 *  it to the guard. Reduced motion: no pop (the page's rule, and body.rm) */
export class IdCard {
  private el = document.getElementById('idCard')!;
  private body = document.getElementById('idBody')!;
  private give = document.getElementById('idGive') as HTMLButtonElement;
  private back: HTMLElement | null = null;
  open = false;
  fields: IdFields | null = null;
  onGive: () => void = () => {};
  onClose: (given: boolean) => void = () => {};
  constructor() {
    this.give.addEventListener('click', () => this.onGive());
    this.el.querySelector('[data-close]')!.addEventListener('click', () => this.close(false));
    this.el.addEventListener('click', (e) => { if (e.target === this.el) this.close(false); });
    // the focus trap and Escape (capture: before the page's other key handlers)
    addEventListener('keydown', (e) => {
      if (!this.open) return;
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); this.close(false); return; }
      if (e.key === 'Tab') {
        const f = [...this.el.querySelectorAll('button')] as HTMLElement[]; if (!f.length) return;
        const i = f.indexOf(document.activeElement as HTMLElement);
        e.preventDefault(); e.stopPropagation();
        f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus();
      }
    }, true);
  }
  show(f: IdFields, portrait: string | null) {
    this.fields = f;
    const pic = portrait ? `<img class="idpic" src="${portrait}" alt="Your photo">` : '<span class="idpic none" role="img" aria-label="No photo"></span>';
    this.body.innerHTML = `<div class="idtop"><span class="idmark" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M2 15c3-4 6-4 9 0s6 4 11-1" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><circle cx="17.5" cy="7" r="3" fill="currentColor"/></svg></span><span class="idiss">${esc(f.issuer)}</span></div>`
      + `<div class="idmain">${pic}<dl>`
      + `<dt>Name</dt><dd class="idname">${esc(f.name)}</dd>`
      + `<dt>Born</dt><dd>${esc(f.born)} <span class="idage">(${f.age})</span></dd>`
      + `<dt>Card no.</dt><dd>${esc(f.idNo)}</dd>`
      + `<dt>Height</dt><dd>${esc(f.height)}</dd><dt>Eyes</dt><dd>${esc(f.eyes)}</dd>`
      + `<dt>Issued</dt><dd>${esc(f.issued)}</dd>`
      + `</dl></div><p class="idnote">${esc(f.note)}</p>`;
    this.back = document.activeElement as HTMLElement | null;
    this.el.classList.add('on'); this.open = true; this.give.disabled = false;
    this.give.focus();
  }
  /** the wallet comes out, and there is nothing in it (owner, 2026-12-29); done() once you put it away */
  wallet(line: string, done: () => void) {
    const slot = '<i></i><i></i><i></i>';
    this.body.innerHTML = `<div class="wal" role="img" aria-label="Your wallet, open and empty"><div class="wal-l"><b>${slot}</b></div><div class="wal-r"><b>${slot}</b><em></em></div><svg class="wal-moth" viewBox="0 0 40 30" aria-hidden="true"><path d="M20 15C14 2 3 3 2 9s8 9 18 6zM20 15C26 2 37 3 38 9s-8 9-18 6zM20 15c-6 2-11 7-8 10s7-2 8-10zM20 15c6 2 11 7 8 10s-7-2-8-10z" fill="#d8cdb8"/><path d="M20 10v11" stroke="#6d6250" stroke-width="2.4" stroke-linecap="round"/></svg></div><p class="wal-say">${esc(line)}</p>`;
    document.getElementById('idTitle')!.textContent = 'Your wallet'; this.el.classList.add('empty');
    this.back = document.activeElement as HTMLElement | null; this.el.classList.add('on'); this.open = true;
    this.give.disabled = false; this.give.textContent = 'Put it away'; (this.el.querySelector('[data-close]') as HTMLElement).hidden = true; this.onGive = () => this.close(true); this.onClose = done; this.give.focus();
  }
  close(given: boolean) {
    if (!this.open) return;
    this.el.classList.remove('on'); this.open = false;
    (document.getElementById('view') ?? this.back)?.focus();
    this.onClose(given);
  }
  /** what the card shows (the hooks) */
  report() {
    const r = this.el.querySelector('.idc')?.getBoundingClientRect();
    return { open: this.open, role: this.el.getAttribute('role'), modal: this.el.getAttribute('aria-modal'), label: document.getElementById('idTitle')?.textContent ?? '', text: this.open ? (this.el.textContent ?? '').replace(/\s+/g, ' ').trim() : '', box: r ? [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)] : null, focusInside: this.el.contains(document.activeElement), fields: this.fields };
  }
  set giving(on: boolean) { this.give.disabled = on; }
}
