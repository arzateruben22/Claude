// Run the bar: the picture (sim.ts has the rules). Everything is boxes, drums and discs in five instanced pools, so the whole bar with its crowd is a
// handful of draw calls and no pictures are loaded; the pads' words are drawn on small canvases. Seen from above at an angle, neon at night.
import * as THREE from 'three';
import { Bar, DOORS, PADS, ROOMS, type Body, type Ev, type Guest, type Item, type PadDef, type Room } from './sim';

const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), SIDE = new THREE.Vector3(1, 0, 0), C = new THREE.Color();
class Pool {
  n = 0; readonly mesh: THREE.InstancedMesh;
  constructor(scene: THREE.Scene, geo: THREE.BufferGeometry, mat: THREE.Material, readonly max: number) { this.mesh = new THREE.InstancedMesh(geo, mat, max); this.mesh.frustumCulled = false; this.mesh.setColorAt(0, C.set(0)); scene.add(this.mesh); }
  put(x: number, y: number, z: number, w: number, h: number, d: number, color: number, yaw = 0, pitch = 0, px = 0, py = 0, pz = 0) {
    if (this.n >= this.max) return; Q.setFromAxisAngle(UP, yaw);
    // (px, py, pz): an offset in the body's own frame; pitch swings the piece about its top, as an arm or a leg does
    V.set(px, py, pz).applyQuaternion(Q); V.x += x; V.y += y; V.z += z;
    if (pitch) { Q2.setFromAxisAngle(SIDE, pitch); Q.multiply(Q2); S.set(0, -h / 2, 0).applyQuaternion(Q); V.y += h / 2; V.add(S); }
    this.mesh.setMatrixAt(this.n, M4.compose(V, Q, S.set(w, h, d))); this.mesh.setColorAt(this.n, C.set(color)); this.n++;
  }
  flush() { this.mesh.count = this.n; this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor!.needsUpdate = true; this.n = 0; }
}
const ITEM: Record<Item, { h: number; draw(v: View, x: number, y: number, z: number, yaw: number): void }> = {
  beer: { h: 0.27, draw: (v, x, y, z, a) => { v.drum.put(x, y + 0.12, z, 0.22, 0.2, 0.22, 0xffab1f, a); v.drum.put(x, y + 0.235, z, 0.23, 0.05, 0.23, 0xfff6e0, a); v.box.put(x, y + 0.13, z, 0.05, 0.13, 0.07, 0xffd98a, a, 0, 0.14); } },
  wings: { h: 0.2, draw: (v, x, y, z, a) => { v.box.put(x, y + 0.05, z, 0.36, 0.09, 0.3, 0xe8362e, a); v.box.put(x, y + 0.13, z, 0.14, 0.1, 0.12, 0xc96a1c, a + 0.5, 0, -0.07); v.box.put(x, y + 0.13, z, 0.13, 0.1, 0.12, 0xe08a2c, a - 0.6, 0, 0.08, 0, 0.03); } },
  bottle: { h: 0.32, draw: (v, x, y, z, a) => { v.drum.put(x, y + 0.11, z, 0.2, 0.22, 0.2, 0x0e7a4a, a); v.drum.put(x, y + 0.26, z, 0.08, 0.1, 0.08, 0xf5c451, a); v.box.put(x, y + 0.11, z, 0.12, 0.1, 0.02, 0xf5e6b8, a, 0, 0, 0, 0.1); } },
};
const SKIN = [0x7a4a2c, 0xc98a5e, 0xe8b68c, 0x9a6240, 0xf1c9a5], HAIR = [0x17120f, 0x3b2417, 0x6b3b1c, 0xd9b25a, 0x111418], TOPS = [0xff3d9a, 0x25d0f0, 0xffc93c, 0x7b5cff, 0x3ddc84, 0xff6b35, 0xf4f4f4, 0x2b6cff], PANTS = [0x1c2233, 0x2b3a5c, 0x15161a, 0x4a3b2a];
interface Fly { x: number; y: number; z: number; tx: number; ty: number; tz: number; t: number; dur: number; up: number; what: Item | 'cash'; follow?: boolean }
interface Bit { x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; c: number }
const WALL = 0x2a1c4a, FLOOR: Record<Room, [number, number]> = { bar: [0x5b3527, 0x663d2d], kitchen: [0xa9b4c4, 0xbcc6d4], stage: [0x31205e, 0x3b2872], vip: [0x6b1535, 0x7a1b3e] };

export class View {
  readonly scene = new THREE.Scene(); readonly camera = new THREE.PerspectiveCamera(30, 1, 1, 120);
  readonly box: Pool; readonly drum: Pool; readonly glow: Pool; readonly shade: Pool; private readonly still: Pool; private readonly stillGlow: Pool;
  private flies: Fly[] = []; private bits: Bit[] = []; private pads = new Map<string, { mesh: THREE.Mesh; tex: THREE.CanvasTexture; c: CanvasRenderingContext2D; drawn: number; t: number }>();
  private readonly at = new THREE.Vector3(); private t = 0; private pop = new Map<string, number>(); private built = -1; private lean = { x: 0, z: 0, px: 0, pz: 0 }; private shake = 0; readonly yaw = Math.PI / 4; reduced = false;
  /** what the player's own body wears */
  me = { skin: 0x9a6240, hair: 0x111111, top: 0x16181d, pants: 0x20242e, trim: 0xff3d9a };
  constructor(readonly bar: Bar) {
    this.scene.background = new THREE.Color(0x120b26); this.scene.fog = new THREE.Fog(0x120b26, 52, 84);
    this.scene.add(new THREE.HemisphereLight(0xcfd8ff, 0x3a2050, 1.9)); const sun = new THREE.DirectionalLight(0xffe2c4, 2.2); sun.position.set(-5, 14, 7); this.scene.add(sun);
    const cube = new THREE.BoxGeometry(1, 1, 1), drum = new THREE.CylinderGeometry(0.5, 0.5, 1, 12), disc = new THREE.CircleGeometry(0.5, 20).rotateX(-Math.PI / 2);
    const lit = () => new THREE.MeshLambertMaterial(), flat = () => new THREE.MeshBasicMaterial({ toneMapped: false });
    this.still = new Pool(this.scene, cube, lit(), 700); this.stillGlow = new Pool(this.scene, cube, flat(), 160); this.shade = new Pool(this.scene, disc, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.32, depthWrite: false }), 90);
    this.box = new Pool(this.scene, cube, lit(), 1500); this.drum = new Pool(this.scene, drum, lit(), 420); this.glow = new Pool(this.scene, cube, flat(), 260); this.at.set(0, 0, 2);
  }
  size(w: number, h: number) { this.camera.aspect = w / h; this.camera.fov = w > h ? 26 : 34; this.camera.updateProjectionMatrix(); }
  /** the thumb's direction on the screen as a direction on the floor */
  stick(x: number, y: number) { const c = Math.cos(this.yaw), s = Math.sin(this.yaw); return { x: x * c + y * s, z: -x * s + y * c }; }
  event(e: Ev) {
    const b = this.bar.you, fly = (x: number, y: number, z: number, tx: number, ty: number, tz: number, what: Fly['what'], dur = 0.3, up = 1, follow = false) => { if (this.flies.length < 90) this.flies.push({ x, y, z, tx, ty, tz, t: 0, dur, up, what, follow }); };
    if (e.k === 'pick') fly(e.x, 1.1, e.z, b.x, 1.2 + b.stack.length * 0.27, b.z, e.item!, 0.2, 0.7, true);
    if (e.k === 'drop') fly(b.x, 1.4 + b.stack.length * 0.25, b.z, e.x, 1.1, e.z, e.item!, 0.22, 0.8);
    if (e.k === 'serve') fly(e.x, 1.2, e.z, e.tx!, 1.1, e.tz!, e.item!, 0.22, 0.5);
    if (e.k === 'pay') for (let i = 0; i < Math.min(5, 1 + e.n! / 10); i++) fly(e.x, 1.2 + i * 0.1, e.z, e.tx! + (i % 2) * 0.4 - 0.2, 0.2, e.tz! + (i % 3) * 0.2, 'cash', 0.35 + i * 0.05, 1.6);
    if (e.k === 'cash') for (let i = 0; i < Math.min(16, 3 + e.n! / 14); i++) fly(e.x + (i % 4) * 0.25 - 0.4, 0.3 + i * 0.05, e.z + (i % 3) * 0.25 - 0.2, e.tx!, 1.2, e.tz!, 'cash', 0.22 + i * 0.025, 1.2, true);
    if (e.k === 'pour') fly(b.x, 1.1, b.z, e.tx!, 0.05, e.tz!, 'cash', 0.22, 0.9);
    if (e.k === 'done') { this.pop.set(e.id!, 0); this.built = -1; if (!this.reduced) { this.shake = 0.25; for (let i = 0; i < 46; i++) this.bits.push({ x: e.x, y: 0.5, z: e.z, vx: (Math.random() - 0.5) * 7, vy: 4 + Math.random() * 5, vz: (Math.random() - 0.5) * 7, t: 0, c: TOPS[i % 7] }); } }
  }
  private scaleOf(id: string) { const p = PADS.find((q) => q.maker === id || q.counter === id || q.id === id), t = p && this.pop.get(p.id); if (t === undefined) return 1; const k = Math.min(1, t / 0.55); return k >= 1 ? 1 : 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2; }
  private build() {
    const b = this.bar, p = this.still, g = this.stillGlow; this.built = b.rooms.size;
    for (const id of b.rooms) {
      const r = ROOMS[id], [c0, c1] = FLOOR[id], step = id === 'bar' ? 1 : 2;
      for (let x = r.x0; x < r.x1 - 0.01; x += step) for (let z = r.z0; z < r.z1 - 0.01; z += id === 'bar' ? 5 : step) { const d = Math.min(id === 'bar' ? 5 : step, r.z1 - z), w = Math.min(step, r.x1 - x); p.put(x + w / 2, -0.1, z + d / 2, w - 0.02, 0.2, d - 0.02, (Math.round(x + z / step) & 1) ? c0 : c1); }
      const gap = (side: 'x0' | 'x1' | 'z0' | 'z1') => DOORS.find((d) => b.rooms.has(d.a) && b.rooms.has(d.b) && (d.a === id || d.b === id) && (side[0] === 'x' ? Math.abs((d.r.x0 + d.r.x1) / 2 - r[side]) < 0.1 && d.r.x1 - d.r.x0 < 2.5 && d.b === 'kitchen' : d.b !== 'kitchen' && Math.abs((d.r.z0 + d.r.z1) / 2 - r[side]) < 0.1))?.r;
      const wall = (side: 'x0' | 'x1' | 'z0' | 'z1', tall: number, neon: number) => {
        const q = gap(side), along = side[0] === 'z', a0 = along ? r.x0 : r.z0, a1 = along ? r.x1 : r.z1, cuts = q ? [[a0, along ? q.x0 : q.z0], [along ? q.x1 : q.z1, a1]] : [[a0, a1]];
        for (const [s, e] of cuts) { const m = (s + e) / 2, l = e - s; if (l < 0.05) continue; const X = along ? m : r[side], Z = along ? r[side] : m; p.put(X, tall / 2, Z, along ? l + 0.2 : 0.22, tall, along ? 0.22 : l + 0.2, WALL); g.put(X, tall + 0.04, Z, along ? l + 0.2 : 0.12, 0.09, along ? 0.12 : l + 0.2, neon); }
      };
      const n0 = id === 'vip' ? 0xffc93c : id === 'kitchen' ? 0x3ddc84 : 0xff3d9a, n1 = id === 'stage' ? 0x7b5cff : 0x25d0f0;
      wall('z0', id === 'stage' || (b.rooms.has('vip') && id === 'bar') ? 0.7 : 2.3, n0); wall('x0', b.rooms.has('kitchen') && id === 'bar' ? 0.7 : 2.3, n1); wall('z1', 0.45, n1); if (id === 'kitchen') { /* its east side is the bar's own wall */ } else {
        // the street side: open where a counter stands
        const cs = b.counters.filter((c) => c.def.z > r.z0 && c.def.z < r.z1).map((c) => c.def.z).sort((q, w) => q - w); let s = r.z0; for (const z of [...cs, NaN]) { const e = Number.isNaN(z) ? r.z1 : z - 1.35; if (e - s > 0.05) { p.put(r.x1, 0.22, (s + e) / 2, 0.22, 0.45, e - s, WALL); g.put(r.x1, 0.49, (s + e) / 2, 0.12, 0.08, e - s, n0); } if (!Number.isNaN(z)) s = z + 1.35; }
      }
    }
    // the walk outside, where the lines stand
    const lo = b.rooms.has('vip') ? -15 : -5, hi = b.rooms.has('stage') ? 14 : 5; p.put(14, -0.16, (lo + hi) / 2, 16, 0.2, hi - lo + 2, 0x39415c); for (let z = lo; z < hi; z += 3) g.put(21.6, -0.04, z + 1.5, 0.12, 0.03, 1.6, 0xffc93c);
    for (const c of b.counters) for (let i = 0; i < 6; i++) for (const o of [-0.62, 0.62]) if (i % 2) { p.put(c.def.x + 1.5 + i * 0.95, 0.4, c.def.z + o, 0.07, 0.8, 0.07, 0xd8b25a); if (i < 5) p.put(c.def.x + 1.5 + (i + 1) * 0.95, 0.66, c.def.z + o, 1.9, 0.05, 0.05, 0x9d1f45); }
    // furniture: the back bar's shelves, the kitchen's hood, the DJ's booth and speakers, the VIP sofas
    for (let i = 0; i < 9; i++) for (const y of [1.25, 1.75]) if (!b.rooms.has('vip')) p.put(0.6 + i * 0.52, y, -4.72, 0.16, 0.3, 0.16, TOPS[(i * 3 + (y > 1.5 ? 2 : 0)) % 8]); if (!b.rooms.has('vip')) for (const y of [1.07, 1.57]) p.put(2.7, y, -4.72, 4.9, 0.06, 0.34, 0x7a4a2c);
    if (b.rooms.has('kitchen')) { p.put(-13, 2.2, -4.4, 5.4, 0.5, 1, 0xd2d9e2); p.put(-15.4, 0.5, 1.5, 0.9, 1, 4, 0xd2d9e2); p.put(-15.4, 1.04, 1.5, 1, 0.08, 4.1, 0x8b9097); }
    if (b.save.done.includes('dj')) { p.put(-3.4, 0.55, 12.9, 2.6, 1.1, 0.8, 0x15131f); g.put(-3.4, 0.75, 12.48, 2.3, 0.12, 0.04, 0x25d0f0); for (const o of [-1.9, 1.9]) { p.put(-3.4 + o, 0.9, 13, 0.8, 1.8, 0.8, 0x0d0c14); g.put(-3.4 + o, 1.25, 12.58, 0.42, 0.42, 0.04, 0xff3d9a); g.put(-3.4 + o, 0.6, 12.58, 0.5, 0.5, 0.04, 0x7b5cff); } }
    if (b.rooms.has('vip')) for (const z of [-11.4, -8.4]) { p.put(-5.3, 0.3, z, 0.9, 0.5, 2.2, 0xb01848); p.put(-5.75, 0.7, z, 0.25, 0.9, 2.2, 0xd1235a); }
    if (b.save.done.includes('neon')) { p.put(0, 3.1, -14.95, 6, 1.5, 0.15, 0x140c22); for (const y of [2.42, 3.78]) g.put(0, y, -14.85, 5.8, 0.09, 0.06, 0xff3d9a); for (let i = 0; i < 3; i++) g.put(-1.6 + i * 1.6, 3.1, -14.84, 0.9, 0.7, 0.05, [0x25d0f0, 0xffc93c, 0x25d0f0][i]); }
    this.still.flush(); this.stillGlow.flush();
  }
  private person(x: number, z: number, face: number, moving: boolean, w: { skin: number; hair: number; top: number; pants: number; trim?: number }, o: { arms?: boolean; dance?: number; big?: number; beat: number }) {
    const k = o.big ?? 1, b = this.box, sw = moving ? Math.sin(o.beat * 11) * 0.75 : 0, y = (moving ? Math.abs(Math.sin(o.beat * 11)) * 0.06 : 0) + (o.dance ? Math.abs(Math.sin(o.dance)) * 0.16 : 0), a = face + (o.dance ? Math.sin(o.dance * 0.5) * 0.5 : 0);
    this.shade.put(x, 0.012, z, 0.85 * k, 1, 0.85 * k, 0x000000);
    for (const s of [-1, 1]) { b.put(x, y + 0.27 * k, z, 0.2 * k, 0.54 * k, 0.22 * k, w.pants, a, sw * s, s * 0.12 * k); const arm = o.dance ? 2.5 + Math.sin(o.dance + s) * 0.5 : o.arms ? 1.35 : -sw * s; b.put(x, y + 0.83 * k, z, 0.16 * k, 0.52 * k, 0.18 * k, w.skin, a, arm === 0 ? 0 : -arm, s * 0.34 * k); }
    b.put(x, y + 0.82 * k, z, 0.5 * k, 0.58 * k, 0.3 * k, w.top, a); if (w.trim) this.glow.put(x, y + 0.62 * k, z, 0.52 * k, 0.05 * k, 0.32 * k, w.trim, a);
    b.put(x, y + 1.31 * k, z, 0.4 * k, 0.4 * k, 0.38 * k, w.skin, a); b.put(x, y + 1.5 * k, z, 0.45 * k, 0.16 * k, 0.44 * k, w.hair, a); b.put(x, y + 1.36 * k, z, 0.44 * k, 0.3 * k, 0.12 * k, w.hair, a, 0, 0, 0, -0.17 * k);
    for (const s of [-1, 1]) b.put(x, y + 1.33 * k, z, 0.055 * k, 0.08 * k, 0.02, 0x101018, a, 0, s * 0.09 * k, 0, 0.195 * k);
  }
  private stack(b: Body, y0: number, me: boolean) {
    const fx = Math.sin(b.face), fz = Math.cos(b.face), x = b.x + fx * 0.46, z = b.z + fz * 0.46; if (!b.stack.length) return;
    this.box.put(x, y0 - 0.03, z, 0.52, 0.05, 0.42, 0x23252e, b.face); let y = y0;
    b.stack.forEach((it, i) => { const k = me ? (i / 10) ** 1.6 : 0; ITEM[it].draw(this, x + this.lean.x * k, y, z + this.lean.z * k, b.face); y += ITEM[it].h; });
  }
  private bubble(g: Guest, item: Item, y: number) { const c = this.camera, a = this.yaw; void c; this.glow.put(g.x, y, g.z, 0.74, 0.46, 0.05, 0xffffff, a); this.box.put(g.x, y, g.z, 0.02, 0.02, 0.02, 0xffffff, a); const n = g.want - g.got; for (let i = 0; i < n; i++) this.glow.put(g.x, y - 0.02, g.z, 0.14, 0.24, 0.04, item === 'beer' ? 0xff9d0a : item === 'wings' ? 0xe8362e : 0x0e7a4a, a, 0, (i - (n - 1) / 2) * 0.2, 0, 0.04); }
  private drawPad(p: PadDef) {
    let q = this.pads.get(p.id); const left = this.bar.left(p);
    if (!q) {
      const cv = document.createElement('canvas'); cv.width = cv.height = 256; const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2.05, 2.05).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false })); mesh.position.set(p.x, 0.03, p.z); mesh.rotation.y = this.yaw; this.scene.add(mesh); q = { mesh, tex, c: cv.getContext('2d')!, drawn: -1, t: 0 }; this.pads.set(p.id, q);
    }
    if (q.drawn === left) return; q.drawn = left; const c = q.c, f = 1 - left / this.bar.cost(p); c.clearRect(0, 0, 256, 256); const round = (x: number, y: number, w: number, h: number, r: number) => { c.beginPath(); c.roundRect(x, y, w, h, r); };
    round(8, 8, 240, 240, 34); c.fillStyle = 'rgba(14,10,30,.78)'; c.fill(); c.save(); c.clip(); c.fillStyle = p.ride ? '#ff2f6d' : '#18c964'; c.fillRect(0, 256 - 256 * f, 256, 256 * f); c.restore(); round(12, 12, 232, 232, 30); c.lineWidth = 7; c.setLineDash([26, 16]); c.strokeStyle = p.ride ? '#ff5c93' : '#fff'; c.stroke(); c.setLineDash([]);
    c.textAlign = 'center'; c.fillStyle = '#fff'; const words = p.label.split(' '), rows: string[] = []; c.font = '700 33px system-ui, sans-serif'; for (const w of words) { const l = rows[rows.length - 1]; if (l && c.measureText(l + ' ' + w).width < 208) rows[rows.length - 1] = l + ' ' + w; else rows.push(w); }
    rows.forEach((l, i) => c.fillText(l, 128, 92 + (i - (rows.length - 1) / 2) * 36)); c.font = '800 54px system-ui, sans-serif'; c.fillStyle = '#7dffb0'; c.fillText('$' + left.toLocaleString('en-US'), 128, 198); q.tex.needsUpdate = true;
  }
  frame(dt: number) {
    const b = this.bar, y = b.you; this.t += dt; for (const [k, v] of this.pop) this.pop.set(k, v + dt); if (this.built < 0) this.build();
    // the stack leans back as you set off and swings forward as you stop
    const vx = dt > 0 ? (y.x - this.lean.px) / dt : 0, vz = dt > 0 ? (y.z - this.lean.pz) / dt : 0, e = 1 - Math.exp(-dt * 7); this.lean.px = y.x; this.lean.pz = y.z; this.lean.x += (-vx * 0.09 - this.lean.x) * e; this.lean.z += (-vz * 0.09 - this.lean.z) * e;
    for (const m of b.makers) {
      const { x, z, item } = m.def, k = this.scaleOf(m.def.id); if (k <= 0) continue;
      this.box.put(x, 0.5 * k, z - 0.6, 1.8 * k, 1 * k, 1 * k, item === 'beer' ? 0x7a3a22 : item === 'wings' ? 0xc3ccd8 : 0x2a1520); this.box.put(x, 1.03 * k, z - 0.6, 1.95 * k, 0.09, 1.1 * k, item === 'wings' ? 0x8b9097 : 0xe0a96a);
      if (item === 'beer') { this.drum.put(x, 1.4 * k, z - 0.85, 0.16, 0.7 * k, 0.16, 0xe8c15a); this.box.put(x, 1.72 * k, z - 0.78, 0.7, 0.14, 0.2, 0xe8c15a); for (const o of [-0.24, 0, 0.24]) this.glow.put(x + o, 1.92 * k, z - 0.78, 0.09, 0.3, 0.09, [0xff3d9a, 0xffc93c, 0x25d0f0][Math.round(o * 4) + 1]); }
      if (item === 'wings') { this.glow.put(x, 1.1 * k, z - 0.8, 1.2, 0.05, 0.5, 0xffa41f); this.box.put(x, 1.5 * k, z - 1.05, 1.8, 0.8 * k, 0.12, 0x9aa3b0); } if (item === 'bottle') { this.box.put(x, 1.6 * k, z - 1, 1.8, 1.2 * k, 0.2, 0x1b0e16); this.glow.put(x, 2.24 * k, z - 0.95, 1.8, 0.06, 0.24, 0xffc93c); }
      for (let i = 0; i < m.stock; i++) ITEM[item].draw(this, x - 0.66 + (i % 5) * 0.33, 1.08 + Math.floor(i / 5) * ITEM[item].h, z - 0.3, 0);
    }
    for (const c of b.counters) {
      const { x, z, item } = c.def, k = this.scaleOf(c.def.id); this.box.put(x + 0.2, 0.5 * k, z, 0.9 * k, 1 * k, 2.6 * k, item === 'bottle' ? 0x35121f : 0x8a4526); this.box.put(x + 0.2, 1.03 * k, z, 1.1 * k, 0.1, 2.8 * k, item === 'bottle' ? 0xf0c75e : 0xf0b878); this.glow.put(x + 0.68, 0.35 * k, z, 0.04, 0.08, 2.5 * k, item === 'beer' ? 0xffa41f : item === 'wings' ? 0xff4d3d : 0xffc93c);
      for (let i = 0; i < c.stock; i++) ITEM[item].draw(this, x - 0.08 + (i % 2) * 0.32, 1.08 + Math.floor(i / 8) * ITEM[item].h, z - 0.95 + Math.floor((i % 8) / 2) * 0.42, 0);
      const [mx, mz] = c.def.mat; this.glow.put(mx, 0.012, mz, 1.5, 0.02, 1.1, 0x164c33); const n = Math.min(60, Math.ceil(c.cash / 6)); for (let i = 0; i < n; i++) this.note(mx - 0.42 + (i % 3) * 0.42, 0.07 + Math.floor(i / 6) * 0.1, mz - 0.22 + (Math.floor(i / 3) % 2) * 0.44, 0);
    }
    const beat = this.t; this.person(y.x, y.z, y.face, y.moving, this.me, { arms: y.stack.length > 0, big: 1.14, beat }); this.stack(y, 1.02, true);
    for (const h of b.helpers) { this.person(h.x, h.z, h.face, h.moving, { skin: SKIN[h.id.length % 5], hair: HAIR[h.id.length % 4], top: h.id === 'cook' ? 0xffffff : h.id === 'host' ? 0x191320 : 0x0fa3b1, pants: 0x1c2233, trim: h.job === 'cash' ? 0x3ddc84 : 0xffc93c }, { arms: h.stack.length > 0, beat: beat + h.id.length }); this.stack(h, 0.92, false); }
    for (const g of b.guests) { const l = g.look, dance = g.state === 'party' && !g.moving; this.person(g.x, g.z, dance ? l % 6 : g.face, g.moving, { skin: SKIN[l % 5], hair: HAIR[(l >> 3) % 5], top: TOPS[(l >> 5) % 8], pants: PANTS[(l >> 8) % 4] }, { beat: beat + (l % 10), dance: dance ? beat * 8 + (l % 7) : 0 }); }
    for (const c of b.counters) if (c.line[0] && !c.line[0].moving) this.bubble(c.line[0], c.def.item, 2.15 + Math.sin(beat * 4) * 0.04);
    // things in the air
    for (const f of this.flies) { f.t += dt; const k = Math.min(1, f.t / f.dur), tx = f.follow ? y.x : f.tx, tz = f.follow ? y.z : f.tz, X = f.x + (tx - f.x) * k, Y = f.y + (f.ty - f.y) * k + Math.sin(k * Math.PI) * f.up, Z = f.z + (tz - f.z) * k; if (f.what === 'cash') this.note(X, Y, Z, k * 6); else ITEM[f.what].draw(this, X, Y, Z, k * 4); } this.flies = this.flies.filter((f) => f.t < f.dur);
    for (const p of this.bits) { p.t += dt; p.vy -= 13 * dt; p.x += p.vx * dt; p.y = Math.max(0.03, p.y + p.vy * dt); p.z += p.vz * dt; this.glow.put(p.x, p.y, p.z, 0.13, 0.05, 0.13, p.c, p.t * 9); } this.bits = this.bits.filter((p) => p.t < 1.5);
    // the dance floor's lights
    if (b.rooms.has('stage') && b.save.done.includes('dj')) for (let i = 0; i < 12; i++) { const on = this.reduced ? i % 2 : (Math.floor(beat * 2) + i * 5) % 3 === 0; this.glow.put(-1.4 + (i % 4) * 1.3, 0.012, 7.6 + Math.floor(i / 4) * 1.3, 1.2, 0.02, 1.2, on ? TOPS[(i + Math.floor(beat)) % 6] : 0x2a1c52); }
    const live = b.pads(); for (const p of live) this.drawPad(p); for (const [id, q] of this.pads) { if (!live.some((p) => p.id === id)) { this.scene.remove(q.mesh); q.mesh.geometry.dispose(); (q.mesh.material as THREE.Material).dispose(); q.tex.dispose(); this.pads.delete(id); continue; } q.t += dt; const can = b.purse.cash() >= b.left(live.find((p) => p.id === id)!); q.mesh.scale.setScalar(Math.min(1, q.t * 4) * (can && !this.reduced ? 1 + Math.sin(beat * 5) * 0.04 : 1)); }
    this.arrow(); for (const p of [this.box, this.drum, this.glow, this.shade]) p.flush();
    const c = this.camera, d = c.aspect > 1 ? 30 : 36; this.at.lerp(V.set(y.x + 0.9, 0.4, y.z + 0.5), 1 - Math.exp(-dt * 6)); this.shake = Math.max(0, this.shake - dt); const j = this.shake * 0.5; c.position.set(this.at.x + Math.sin(this.yaw) * d * 0.68 + (j && (Math.random() - 0.5) * j), this.at.y + d * 0.74, this.at.z + Math.cos(this.yaw) * d * 0.68); c.lookAt(this.at);
  }
  private note(x: number, y: number, z: number, a: number) { this.box.put(x, y, z, 0.38, 0.09, 0.2, 0x35d07f, a); this.box.put(x, y, z, 0.1, 0.1, 0.21, 0xd9ffe8, a); }
  /** where to go next: a chevron on the floor from you to a pad you can pay for */
  private arrow() { const b = this.bar, p = b.pads().find((q) => b.purse.cash() >= b.left(q)); if (!p) return; const [wx, wz] = b.way(b.you, p.x, p.z), a = Math.atan2(wx - b.you.x, wz - b.you.z); if (Math.hypot(p.x - b.you.x, p.z - b.you.z) < 1.6) return; const o = 1.1 + (this.reduced ? 0 : Math.sin(this.t * 6) * 0.12); for (const s of [-1, 1]) this.glow.put(b.you.x, 0.05, b.you.z, 0.14, 0.03, 0.55, 0x7dffb0, a, 0, s * 0.16, 0, o); }
  dispose() { for (const p of [this.box, this.drum, this.glow, this.shade, this.still, this.stillGlow]) { p.mesh.geometry.dispose(); (p.mesh.material as THREE.Material).dispose(); p.mesh.dispose(); } for (const q of this.pads.values()) { q.mesh.geometry.dispose(); (q.mesh.material as THREE.Material).dispose(); q.tex.dispose(); } this.pads.clear(); }
}
