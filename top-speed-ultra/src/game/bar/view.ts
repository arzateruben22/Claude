// Run the bar: the picture (sim.ts has the rules). Everything is boxes, drums and discs in five instanced pools, so the whole bar with its crowd is a
// handful of draw calls and no pictures are loaded; the pads' words are drawn on small canvases. Seen from above at an angle, neon at night.
import * as THREE from 'three';
import { Bar, DOOR, DOORS, PADS, PROPS, ROOMS, SPOTS, type Body, type Ev, type Guest, type Item, type PadDef, type Room } from './sim';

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
  // (owner, 2026-12-29: "switch to sodas and mocktails") a cola over ice with a straw; a glass soda bottle; the mocktail
  soda: { h: 0.27, draw: (v, x, y, z, a) => { v.drum.put(x, y + 0.11, z, 0.2, 0.2, 0.2, 0x5a1f10, a); v.box.put(x - 0.03, y + 0.215, z + 0.02, 0.08, 0.05, 0.08, 0xd9f1fb, a + 0.5); v.box.put(x + 0.05, y + 0.21, z - 0.03, 0.07, 0.05, 0.07, 0xc4e6f5, a); v.box.put(x + 0.03, y + 0.25, z + 0.04, 0.025, 0.13, 0.025, 0xff3b3b, a, 0, 0.2); } },
  wings: { h: 0.2, draw: (v, x, y, z, a) => { v.box.put(x, y + 0.05, z, 0.36, 0.09, 0.3, 0xe8362e, a); v.box.put(x, y + 0.13, z, 0.14, 0.1, 0.12, 0xc96a1c, a + 0.5, 0, -0.07); v.box.put(x, y + 0.13, z, 0.13, 0.1, 0.12, 0xe08a2c, a - 0.6, 0, 0.08, 0, 0.03); } },
  bottle: { h: 0.32, draw: (v, x, y, z, a) => { v.drum.put(x, y + 0.11, z, 0.18, 0.22, 0.18, 0x25b7d3, a); v.drum.put(x, y + 0.25, z, 0.08, 0.09, 0.08, 0x8fe3f2, a); v.drum.put(x, y + 0.305, z, 0.095, 0.03, 0.095, 0xff3b3b, a); v.drum.put(x, y + 0.11, z, 0.186, 0.07, 0.186, 0xffffff, a); } },
  pizza: { h: 0.13, draw: (v, x, y, z, a) => { v.box.put(x, y + 0.055, z, 0.46, 0.1, 0.46, 0xf4ead6, a); v.box.put(x, y + 0.11, z, 0.3, 0.012, 0.3, 0xe8362e, a); } },
  mocktail: { h: 0.3, draw: (v, x, y, z, a) => { v.drum.put(x, y + 0.13, z, 0.2, 0.22, 0.2, 0xff5fa2, a); v.drum.put(x, y + 0.06, z, 0.205, 0.1, 0.205, 0xffc93c, a); v.box.put(x, y + 0.26, z, 0.2, 0.03, 0.2, 0x25d0f0, a + 0.4); v.box.put(x, y + 0.29, z, 0.03, 0.1, 0.03, 0xffffff, a); } },
};
const TINT: Record<Item, number> = { soda: 0xff5a36, wings: 0xe8362e, bottle: 0x25b7d3, pizza: 0xff6b35, mocktail: 0xff3d9a };
const ink = (w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) => { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; draw(cv.getContext('2d')!); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
const SKIN = [0x7a4a2c, 0xc98a5e, 0xe8b68c, 0x9a6240, 0xf1c9a5], HAIR = [0x17120f, 0x3b2417, 0x6b3b1c, 0xd9b25a, 0x111418], TOPS = [0xff3d9a, 0x25d0f0, 0xffc93c, 0x7b5cff, 0x3ddc84, 0xff6b35, 0xf4f4f4, 0x2b6cff], PANTS = [0x1c2233, 0x2b3a5c, 0x15161a, 0x4a3b2a];
interface Fly { x: number; y: number; z: number; tx: number; ty: number; tz: number; t: number; dur: number; up: number; what: Item | 'cash'; follow?: boolean }
interface Bit { x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; c: number }
const WALL = 0x34235c, FLOOR: Record<Room, [number, number]> = { bar: [0x6b3d2b, 0x774632], kitchen: [0xb4c0d0, 0xc8d2e0], stage: [0x33215f, 0x3d2a75], vip: [0x74173b, 0x841d47], arcade: [0x14406b, 0x1a4d80], patio: [0xc99a62, 0xd8ab70] };
const NEON: Record<Room, number> = { bar: 0xff3d9a, kitchen: 0x3ddc84, stage: 0x7b5cff, vip: 0xffc93c, arcade: 0x25d0f0, patio: 0xff8a3c };

export class View {
  readonly scene = new THREE.Scene(); readonly camera = new THREE.PerspectiveCamera(30, 1, 1, 120);
  readonly box: Pool; readonly drum: Pool; readonly glow: Pool; readonly shade: Pool; /** light lying on the floor, added to it */ readonly beam: Pool; private readonly signs: THREE.Mesh[] = []; private readonly still: Pool; private readonly stillGlow: Pool;
  private flies: Fly[] = []; private bits: Bit[] = []; private pads = new Map<string, { mesh: THREE.Mesh; tex: THREE.CanvasTexture; c: CanvasRenderingContext2D; drawn: number; t: number }>();
  private readonly at = new THREE.Vector3(); private t = 0; private pop = new Map<string, number>(); private built = -1; private lean = { x: 0, z: 0, px: 0, pz: 0 }; private shake = 0; readonly yaw = Math.PI / 4; reduced = false;
  /** what the player's own body wears */
  me = { skin: 0x9a6240, hair: 0x111111, top: 0x16181d, pants: 0x20242e, trim: 0xff3d9a };
  constructor(readonly bar: Bar) {
    this.scene.background = new THREE.Color(0x120b26); this.scene.fog = new THREE.Fog(0x120b26, 58, 96);
    this.scene.add(new THREE.HemisphereLight(0xcfd8ff, 0x3a2050, 1.9)); const sun = new THREE.DirectionalLight(0xffe2c4, 2.2); sun.position.set(-5, 14, 7); this.scene.add(sun);
    const cube = new THREE.BoxGeometry(1, 1, 1), drum = new THREE.CylinderGeometry(0.5, 0.5, 1, 12), disc = new THREE.CircleGeometry(0.5, 20).rotateX(-Math.PI / 2);
    const lit = () => new THREE.MeshLambertMaterial(), flat = () => new THREE.MeshBasicMaterial({ toneMapped: false });
    this.still = new Pool(this.scene, cube, lit(), 2600); this.stillGlow = new Pool(this.scene, cube, flat(), 700); this.shade = new Pool(this.scene, disc, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.32, depthWrite: false }), 110);
    const soft = ink(64, 64, (c) => { const g = c.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, '#fff'); g.addColorStop(0.45, '#777'); g.addColorStop(1, '#000'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); });
    this.beam = new Pool(this.scene, new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: soft, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }), 90);
    this.box = new Pool(this.scene, cube, lit(), 2600); this.drum = new Pool(this.scene, drum, lit(), 700); this.glow = new Pool(this.scene, cube, flat(), 520); this.at.set(0, 0, 2);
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
    if (e.k === 'pay' && e.id === 'gold' && !this.reduced) for (let i = 0; i < 40; i++) this.bits.push({ x: e.x, y: 1.2, z: e.z, vx: (Math.random() - 0.5) * 6, vy: 4 + Math.random() * 4, vz: (Math.random() - 0.5) * 6, t: 0, c: i % 2 ? 0xffc93c : 0xfff1b8 });
    if (e.k === 'cash') for (let i = 0; i < Math.min(16, 3 + e.n! / 14); i++) fly(e.x + (i % 4) * 0.25 - 0.4, 0.3 + i * 0.05, e.z + (i % 3) * 0.25 - 0.2, e.tx!, 1.2, e.tz!, 'cash', 0.22 + i * 0.025, 1.2, true);
    if (e.k === 'pour') fly(b.x, 1.1, b.z, e.tx!, 0.05, e.tz!, 'cash', 0.22, 0.9);
    if (e.k === 'done') { this.pop.set(e.id!, 0); this.built = -1; if (!this.reduced) { this.shake = 0.25; for (let i = 0; i < 46; i++) this.bits.push({ x: e.x, y: 0.5, z: e.z, vx: (Math.random() - 0.5) * 7, vy: 4 + Math.random() * 5, vz: (Math.random() - 0.5) * 7, t: 0, c: TOPS[i % 7] }); } }
  }
  private scaleOf(id: string) { const p = PADS.find((q) => q.maker === id || q.counter === id || q.id === id), t = p && this.pop.get(p.id); if (t === undefined) return 1; const k = Math.min(1, t / 0.55); return k >= 1 ? 1 : 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2; }
  private sign(text: string, x: number, y: number, z: number, w: number, color: string, side = false) {
    const t = ink(512, 128, (c) => { c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '800 78px system-ui, sans-serif'; const k = Math.min(1, 470 / c.measureText(text).width); c.font = `800 ${Math.floor(78 * k)}px system-ui, sans-serif`; c.shadowColor = color; c.shadowBlur = 26; c.fillStyle = color; c.fillText(text, 256, 66); c.fillText(text, 256, 66); c.shadowBlur = 0; c.fillStyle = 'rgba(255,255,255,.82)'; c.fillText(text, 256, 66); });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w / 4), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false })); m.position.set(x, y, z); if (side) m.rotation.y = Math.PI / 2; this.scene.add(m); this.signs.push(m);
  }
  private build() {
    const b = this.bar, p = this.still, g = this.stillGlow, has = (id: string) => b.save.done.includes(id); this.built = b.rooms.size;
    for (const m of this.signs) { this.scene.remove(m); m.geometry.dispose(); const q = m.material as THREE.MeshBasicMaterial; q.map?.dispose(); q.dispose(); } this.signs.length = 0;
    // the block it stands on: walks, the street and the beach promenade, and the roofs next door
    p.put(0, -0.55, 0, 150, 0.4, 150, 0x1a1536); p.put(14.4, -0.2, 0, 10.8, 0.24, 90, 0x474f70); p.put(-28.4, -0.2, 0, 10.8, 0.24, 90, 0x8a7a68); p.put(25, -0.3, 0, 10.4, 0.2, 90, 0x23263a); p.put(-40, -0.32, 0, 12.4, 0.2, 90, 0xd6b27c); p.put(-54, -0.36, 0, 16, 0.2, 90, 0x1c5f86);
    for (let z = -44; z < 44; z += 4) { g.put(25, -0.19, z, 0.16, 0.02, 1.9, 0xffc93c); p.put(19.7, -0.06, z + 2, 0.3, 0.16, 3.9, 0x6b7396); p.put(14.4, -0.07, z, 10.6, 0.01, 0.06, 0x3b4260); p.put(-28.4, -0.07, z, 10.6, 0.01, 0.06, 0x776957); g.put(-46.2, -0.24, z + (z % 3), 0.3, 0.02, 3, 0x9fdcf2); }
    for (let i = 0; i < 9; i++) { const z = -40 + i * 10; p.put(19, 1.6, z, 0.14, 3.4, 0.14, 0x15131f); g.put(18.7, 3.3, z, 0.7, 0.14, 0.3, 0xffe2a8); this.palm(-33.2, z + 4, 1.25); }
    for (const [x, z, w, d, h, c] of [[0, -31, 40, 14, 3, 0x2b2350], [-14, 31.5, 26, 14, 0.6, 0x2b2350], [8, 31.5, 16, 14, 1, 0x3a2350], [38, -20, 14, 26, 4, 0x25305a], [38, 14, 14, 30, 3, 0x3a2350]]) { p.put(x, h / 2 - 0.3, z, w, h, d, c); g.put(x, h - 0.25, z + d / 2, w, 0.1, 0.1, 0x5b4a9c); p.put(x - w / 4, h + 0.2, z, 2, 1, 2, 0x4a4272); }
    for (const id of Object.keys(ROOMS) as Room[]) {
      const r = ROOMS[id], open = b.rooms.has(id), [c0, c1] = FLOOR[id], cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2;
      if (!open) {
        // not yet: the bare floor in the dark, crates, and tape across it
        p.put(cx, -0.12, cz, r.x1 - r.x0, 0.2, r.z1 - r.z0, 0x241d40); for (let i = 0; i < 5; i++) { const q = 0.7 + (i % 3) * 0.25; p.put(cx - 4 + i * 2, q / 2, cz - 3.4 + ((i * 7) % 5) * 1.6, q, q, q, i % 2 ? 0x4b3a5c : 0x3d3257, i); }
      } else {
        const plank = id === 'bar' || id === 'patio', step = id === 'stage' ? 2 : plank ? 1 : id === 'vip' ? 3.5 : 2;
        for (let x = r.x0; x < r.x1 - 0.01; x += step) for (let z = r.z0; z < r.z1 - 0.01; z += plank ? 7 : step) { const d = Math.min(plank ? 7 : step, r.z1 - z), w = Math.min(step, r.x1 - x); p.put(x + w / 2, -0.1, z + d / 2, w - 0.025, 0.2, d - 0.025, (Math.round((x - r.x0) / step) + Math.round((z - r.z0) / (plank ? 7 : step))) & 1 ? c0 : c1); }
      }
      // walls: tall only at the back, where nothing stands behind; every one with its room's neon along the top
      const lit = open ? NEON[id] : 0x4a3f78, wall = (side: 'x0' | 'x1' | 'z0' | 'z1', tall: number) => {
        const along = side[0] === 'z', at = r[side], cuts: [number, number][] = []; const a0 = along ? r.x0 : r.z0, a1 = along ? r.x1 : r.z1;
        if (open) for (const d of DOORS) if ((d.a === id || d.b === id) && b.rooms.has(d.a) && b.rooms.has(d.b) && d.side !== along && Math.abs(d.at[along ? 1 : 0] - at) < 0.1) { const m = d.at[along ? 0 : 1]; cuts.push([m - DOOR, m + DOOR]); }
        if (!along) for (const c of b.counters) if (Math.abs(c.def.x + c.def.dir * 0.8 - at) < 0.1 && c.def.z > r.z0 && c.def.z < r.z1) { cuts.push([c.def.z - 1.5, c.def.z + 1.5]); if (c.def.gate !== undefined) cuts.push([c.def.gate - 0.9, c.def.gate + 0.9]); }
        cuts.sort((q, w) => q[0] - w[0]); let from = a0; for (const [s, e] of [...cuts, [a1, a1]]) { const l = s - from, m = (s + from) / 2; if (l > 0.05) { const X = along ? m : at, Z = along ? at : m; p.put(X, tall / 2, Z, along ? l : 0.24, tall, along ? 0.24 : l, open ? WALL : 0x282046); g.put(X, tall + 0.04, Z, along ? l : 0.13, 0.09, along ? 0.13 : l, lit); } from = Math.max(from, e); }
      };
      wall('z0', id === 'vip' || id === 'patio' ? 2.8 : 0.75); wall('x0', id === 'kitchen' ? 2.8 : id === 'arcade' || id === 'patio' ? 0.5 : 0.75); if (id === 'stage' || id === 'arcade') wall('z1', 0.45); if (id === 'bar' || id === 'stage' || id === 'vip') wall('x1', 0.45);
    }
    // the ways in: a red carpet with brass posts; and the ropes the lines stand between
    for (const c of b.counters) { const d = c.def; if (d.gate !== undefined) { p.put(d.x + d.dir * 2, -0.045, d.gate, 3.4, 0.06, 1.5, 0xb01848); for (const o of [-0.95, 0.95]) p.put(d.x + d.dir * 3.4, 0.45, d.gate + o, 0.09, 0.9, 0.09, 0xf0c75e); } for (let i = 0; i < 4; i++) for (const o of [-0.66, 0.66]) { const x = d.x + d.dir * (2.2 + i * 1.6); p.put(x, 0.4, d.z + o, 0.07, 0.8, 0.07, 0xd8b25a); if (i < 3) p.put(x + d.dir * 0.8, 0.66, d.z + o, 1.6, 0.05, 0.05, 0x9d1f45); } }
    // the bar: its back shelves, its name, plants
    for (const [x0, n] of [[3.6, 10]]) { p.put(x0 + 2.2, 1.2, -6.8, 5, 0.07, 0.34, 0x8a5230); p.put(x0 + 2.2, 1.7, -6.8, 5, 0.07, 0.34, 0x8a5230); for (let i = 0; i < n; i++) for (const y of [1.38, 1.88]) if (x0 + i * 0.5 > 3.7) p.put(x0 + i * 0.5, y, -6.8, 0.16, 0.3, 0.16, TOPS[(i * 3 + (y > 1.5 ? 2 : 0)) % 8]); }
    this.sign("VEGA & VINNIE'S", -5.6, 2.7, -6.95, 5.6, '#ff3d9a'); for (const [x, z] of [[-8.3, 6.2], [8.2, 6.2]]) this.plant(x, z);
    if (b.rooms.has('kitchen')) { p.put(-19.2, 2.35, -6.3, 5.6, 0.5, 1, 0xd2d9e2); p.put(-19.2, 1.7, -6.85, 6.4, 1.3, 0.1, 0x9aa7b8); this.sign('WINGS', -22.85, 2.05, -2.6, 3, '#3ddc84', true); }
    if (b.rooms.has('stage')) { this.sign('DANCE', -8.86, 1.9, 13.6, 3.6, '#a58bff', true); for (const [x, z] of [[-8.2, 8], [8.2, 8], [-8.2, 20.2], [8.2, 20.2]]) { p.put(x, 0.9, z, 0.8, 1.8, 0.8, 0x0d0c14); g.put(x, 1.25, z + 0.41, 0.44, 0.44, 0.03, 0xff3d9a); g.put(x, 0.6, z + 0.41, 0.52, 0.52, 0.03, 0x7b5cff); } }
    if (b.rooms.has('arcade')) { this.sign('GAME ROOM', -14.6, 1.7, 7.15, 4.4, '#25d0f0'); this.plant(-22.2, 20.2); this.plant(-9.8, 8); }
    if (b.rooms.has('vip')) { this.sign('VIP', 2.2, 2.05, -20.85, 3.6, '#ffc93c'); this.plant(8.2, -20.2); this.plant(-8.2, -8); }
    if (b.rooms.has('patio')) { this.sign('BEACH BAR', -13, 2.05, -20.85, 4.4, '#ff8a3c'); p.put(-20.6, 2.5, -20.1, 2.8, 0.2, 2, 0xb98a4a); p.put(-20.6, 2.7, -20.1, 2, 0.24, 1.4, 0xd0a25c); }
    // strings of bulbs across the big rooms
    for (const [id, y] of [['bar', 3.3], ['patio', 3]] as [Room, number][]) if (b.rooms.has(id)) { const r = ROOMS[id]; for (let k = 0; k < 1; k++) for (let i = 0; i <= 12; i++) { const u = i / 12, sag = Math.sin(u * Math.PI) * 0.9; g.put(r.x0 + 0.4 + u * (r.x1 - r.x0 - 0.8), y - sag, r.z0 + 1.6 + k * 5.2, 0.13, 0.17, 0.13, [0xffe2a8, 0xffc98a][(i + k) % 2]); if (i < 12) { const w = (r.x1 - r.x0 - 0.8) / 12, s1 = Math.sin(((i + 1) / 12) * Math.PI) * 0.9; p.put(r.x0 + 0.4 + (u + 1 / 24) * (r.x1 - r.x0 - 0.8), y + 0.1 - (sag + s1) / 2, r.z0 + 1.6 + k * 5.2, w, 0.03 + Math.abs(s1 - sag) * 0.4, 0.03, 0x120c20); } } }
    if (has('neon')) { p.put(0, 4.2, -21.1, 9, 2, 0.2, 0x140c22); g.put(0, 3.22, -20.95, 8.8, 0.1, 0.06, 0xff3d9a); g.put(0, 5.18, -20.95, 8.8, 0.1, 0.06, 0x25d0f0); this.sign("VEGA & VINNIE'S", 0, 4.2, -20.92, 8, '#ff3d9a'); }
    for (const q of PROPS) if (b.rooms.has(q.room) && (!q.from || has(q.from))) this.prop(q);
    this.still.flush(); this.stillGlow.flush();
  }
  private plant(x: number, z: number) { const p = this.still; p.put(x, 0.25, z, 0.55, 0.5, 0.55, 0xd8d2ea); for (let i = 0; i < 5; i++) p.put(x + Math.sin(i * 1.3) * 0.16, 0.8 + (i % 3) * 0.14, z + Math.cos(i * 1.3) * 0.16, 0.16, 0.7, 0.3, i % 2 ? 0x2fa866 : 0x23854f, i * 1.3, 0.3); }
  private palm(x: number, z: number, k = 1) { const p = this.still; for (let i = 0; i < 5; i++) p.put(x + i * 0.07 * k, (0.35 + i * 0.7) * k, z, 0.3 * k, 0.72 * k, 0.3 * k, i % 2 ? 0x8a6238 : 0x9c7244, i * 0.3); for (let i = 0; i < 7; i++) { const a = i * 0.9; p.put(x + 0.3 * k + Math.sin(a) * 0.8 * k, (3.5 - (i % 2) * 0.12) * k, z + Math.cos(a) * 0.8 * k, 0.42 * k, 0.1 * k, 1.7 * k, i % 2 ? 0x37b56c : 0x2a9659, a); } }
  private prop(q: (typeof PROPS)[number]) {
    const p = this.still, g = this.stillGlow, { x, z } = q;
    if (q.id === 'table') { p.put(x, 0.5, z, 0.14, 1, 0.14, 0x1b1828); p.put(x, 1.02, z, 0.95, 0.08, 0.95, 0xe0a96a); g.put(x, 1.12, z, 0.12, 0.14, 0.12, 0xffb84d); }
    if (q.id === 'prep') { p.put(x, 0.5, z, q.w, 1, q.d, 0xdfe6ee); p.put(x, 1.04, z, q.w + 0.1, 0.08, q.d + 0.1, 0x8b9097); for (let i = 0; i < 4; i++) p.put(q.w > q.d ? x - 1.8 + i * 1.2 : x, 1.18, q.w > q.d ? z : z - 2.2 + i * 1.4, 0.4, 0.2, 0.4, [0xe8362e, 0x3ddc84, 0xffc93c, 0xff8a3c][i]); }
    if (q.id === 'dj') { p.put(x, 0.55, z, 0.9, 1.1, 3, 0x15131f); g.put(x + 0.47, 0.7, z, 0.04, 0.14, 2.7, 0x25d0f0); g.put(x + 0.47, 0.35, z, 0.04, 0.08, 2.7, 0xff3d9a); for (const o of [-0.8, 0.8]) p.put(x, 1.13, z + o, 0.6, 0.06, 0.6, 0x3a3650); }
    if (q.id === 'cabs') for (let i = 0; i < 3; i++) { const X = x - 1.4 + i * 1.4, c = [0xff3d9a, 0x25d0f0, 0xffc93c][i]; p.put(X, 0.9, z, 0.85, 1.8, 0.8, 0x1a1730); p.put(X, 0.85, z + 0.5, 0.8, 0.12, 0.3, c); g.put(X, 1.68, z + 0.42, 0.75, 0.2, 0.03, c); }
    if (q.id === 'pool') { p.put(x, 0.45, z, q.w - 0.3, 0.7, q.d - 0.3, 0x5a2c18); p.put(x, 0.84, z, q.w, 0.14, q.d, 0x7a3a22); p.put(x, 0.92, z, q.w - 0.3, 0.02, q.d - 0.3, 0x14966b); for (let i = 0; i < 7; i++) p.put(x - 1 + ((i * 5) % 7) * 0.33, 0.98, z - 0.45 + ((i * 3) % 5) * 0.22, 0.11, 0.11, 0.11, TOPS[i]); }
    if (q.id === 'sofa') { const a = q.w > q.d; p.put(x, 0.28, z, q.w, 0.5, q.d, 0xc71f55); p.put(a ? x : x - 0.4, 0.7, a ? z - 0.4 : z, a ? q.w : 0.25, 0.9, a ? 0.25 : q.d, 0xe52c68); }
    if (q.id === 'palm') this.palm(x, z, 0.85);
    if (q.id === 'fire') { for (let i = 0; i < 10; i++) p.put(x + Math.sin(i * 0.628) * 0.7, 0.18, z + Math.cos(i * 0.628) * 0.7, 0.42, 0.36, 0.3, i % 2 ? 0x6d6880 : 0x57526b, i * 0.628); }
    // the prize on its stand (our own Rovente, in blocks)
    if (q.id === 'car') { p.put(x, 0.12, z, 5, 0.24, 2.6, 0x15131f); g.put(x, 0.25, z + 1.31, 5, 0.06, 0.03, 0xffc93c); const c = 0xc4122f; p.put(x, 0.62, z, 4.3, 0.36, 1.8, c); p.put(x + 0.2, 0.92, z, 2, 0.36, 1.45, 0x14141c); p.put(x + 0.15, 1.12, z, 1.3, 0.07, 1.35, c); p.put(x - 1.95, 1.02, z, 0.3, 0.07, 1.8, 0x14141c); p.put(x + 1.6, 0.8, z, 1.1, 0.12, 1.7, c); for (const o of [-1.35, 1.4]) for (const w of [-0.86, 0.86]) p.put(x + o, 0.5, z + w, 0.72, 0.62, 0.24, 0x0d0c14); g.put(x + 2.16, 0.66, z - 0.6, 0.03, 0.09, 0.4, 0xfff1c8); g.put(x + 2.16, 0.66, z + 0.6, 0.03, 0.09, 0.4, 0xfff1c8); g.put(x - 2.16, 0.7, z, 0.03, 0.08, 1.6, 0xff2f3d); }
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
  private bubble(g: Guest, item: Item, y: number) { const c = this.camera, a = this.yaw; void c; this.glow.put(g.x, y, g.z, 0.74, 0.46, 0.05, 0xffffff, a); this.box.put(g.x, y, g.z, 0.02, 0.02, 0.02, 0xffffff, a); const n = g.want - g.got; for (let i = 0; i < n; i++) this.glow.put(g.x, y - 0.02, g.z, 0.14, 0.24, 0.04, TINT[item], a, 0, (i - (n - 1) / 2) * 0.2, 0, 0.04); }
  private drawPad(p: PadDef) {
    let q = this.pads.get(p.id); const left = this.bar.left(p);
    if (!q) {
      const cv = document.createElement('canvas'); cv.width = cv.height = 256; const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.4).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false })); mesh.position.set(p.x, 0.03, p.z); mesh.rotation.y = this.yaw; this.scene.add(mesh); q = { mesh, tex, c: cv.getContext('2d')!, drawn: -1, t: 0 }; this.pads.set(p.id, q);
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
      this.box.put(x, 0.5 * k, z - 0.6, 1.8 * k, 1 * k, 1 * k, item === 'soda' ? 0x7a3a22 : item === 'wings' ? 0xc3ccd8 : item === 'pizza' ? 0x9c3b24 : item === 'mocktail' ? 0xb98a4a : 0x2a1520); this.box.put(x, 1.03 * k, z - 0.6, 1.95 * k, 0.09, 1.1 * k, item === 'wings' ? 0x8b9097 : 0xe0a96a);
      if (item === 'soda') { this.drum.put(x, 1.4 * k, z - 0.85, 0.16, 0.7 * k, 0.16, 0xe8c15a); this.box.put(x, 1.72 * k, z - 0.78, 0.7, 0.14, 0.2, 0xe8c15a); for (const o of [-0.24, 0, 0.24]) this.glow.put(x + o, 1.92 * k, z - 0.78, 0.09, 0.3, 0.09, [0xff3d9a, 0xffc93c, 0x25d0f0][Math.round(o * 4) + 1]); }
      if (item === 'wings') { this.glow.put(x, 1.1 * k, z - 0.8, 1.2, 0.05, 0.5, 0xffa41f); this.box.put(x, 1.5 * k, z - 1.05, 1.8, 0.8 * k, 0.12, 0x9aa3b0); } if (item === 'bottle') { this.box.put(x, 1.6 * k, z - 1, 1.8, 1.2 * k, 0.2, 0x1b0e16); this.glow.put(x, 2.24 * k, z - 0.95, 1.8, 0.06, 0.24, 0xffc93c); }
      if (item === 'pizza') { this.box.put(x, 1.5 * k, z - 0.85, 1.7, 0.9 * k, 0.6, 0xb84a2c); this.glow.put(x, 1.42 * k, z - 0.54, 0.95, 0.42, 0.03, 0xffa41f); this.box.put(x, 2.05 * k, z - 0.9, 0.5, 0.3, 0.4, 0x7a2f1c); } if (item === 'mocktail') for (const o of [-0.5, 0, 0.5]) this.drum.put(x + o, 1.3 * k, z - 0.85, 0.2, 0.46, 0.2, [0xff5fa2, 0xffc93c, 0x25d0f0][o * 2 + 1]);
      for (let i = 0; i < m.stock; i++) ITEM[item].draw(this, x - 0.66 + (i % 5) * 0.33, 1.08 + Math.floor(i / 5) * ITEM[item].h, z - 0.3, 0);
    }
    for (const c of b.counters) {
      const { x, z, item, dir } = c.def, k = this.scaleOf(c.def.id), t = TINT[item]; this.box.put(x + 0.2 * dir, 0.5 * k, z, 0.9 * k, 1 * k, 2.6 * k, item === 'bottle' ? 0x35121f : item === 'mocktail' ? 0xb98a4a : 0x8a4526); this.box.put(x + 0.2 * dir, 1.03 * k, z, 1.1 * k, 0.1, 2.8 * k, item === 'bottle' ? 0xf0c75e : 0xf0b878); this.glow.put(x + 0.68 * dir, 0.35 * k, z, 0.04, 0.08, 2.5 * k, t); this.glow.put(x - 0.27 * dir, 0.35 * k, z, 0.04, 0.08, 2.5 * k, t);
      for (let i = 0; i < c.stock; i++) ITEM[item].draw(this, x + dir * (-0.08 + (i % 2) * 0.36), 1.08 + Math.floor(i / 8) * ITEM[item].h, z - 0.95 + Math.floor((i % 8) / 2) * 0.55, 0);
      const [mx, mz] = c.def.mat; this.glow.put(mx, 0.012, mz, 1.7, 0.02, 1.3, 0x1b6b46); const n = Math.min(60, Math.ceil(c.cash / 6)); for (let i = 0; i < n; i++) this.note(mx - 0.42 + (i % 3) * 0.42, 0.07 + Math.floor(i / 6) * 0.1, mz - 0.22 + (Math.floor(i / 3) % 2) * 0.44, 0);
    }
    const beat = this.t; this.person(y.x, y.z, y.face, y.moving, this.me, { arms: y.stack.length > 0, big: 1.14, beat }); this.stack(y, 1.02, true);
    for (const h of b.helpers) { this.person(h.x, h.z, h.face, h.moving, { skin: SKIN[h.id.length % 5], hair: HAIR[h.id.length % 4], top: h.id === 'cook' || h.id === 'chef' ? 0xffffff : h.id === 'host' ? 0x191320 : 0x0fa3b1, pants: 0x1c2233, trim: h.job === 'cash' ? 0x3ddc84 : 0xffc93c }, { arms: h.stack.length > 0, beat: beat + h.id.length }); this.stack(h, 0.92, false); }
    for (const g of b.guests) { const l = g.look, party = g.state === 'party' && !g.moving, dance = party && (SPOTS[g.spot].dance || (b.rush > 0 && g.id % 2 === 0)); if (g.gold) { this.person(g.x, g.z, g.face, g.moving, { skin: SKIN[l % 5], hair: 0xffe27a, top: 0xffc93c, pants: 0xe8a820, trim: 0xffffff }, { beat: beat + (l % 10), big: 1.15, dance: party ? beat * 8 : 0 }); this.beam.put(g.x, 0.03, g.z, 3, 1, 3, 0xa87a10); continue; }
      this.person(g.x, g.z, dance && SPOTS[g.spot].dance ? l % 6 : g.face, g.moving, { skin: SKIN[l % 5], hair: HAIR[(l >> 3) % 5], top: TOPS[(l >> 5) % 8], pants: PANTS[(l >> 8) % 4] }, { beat: beat + (l % 10), dance: dance ? beat * 8 + (l % 7) : 0 }); }
    for (const c of b.counters) if (c.line[0] && !c.line[0].moving) this.bubble(c.line[0], c.def.item, 2.15 + Math.sin(beat * 4) * 0.04);
    // things in the air
    for (const f of this.flies) { f.t += dt; const k = Math.min(1, f.t / f.dur), tx = f.follow ? y.x : f.tx, tz = f.follow ? y.z : f.tz, X = f.x + (tx - f.x) * k, Y = f.y + (f.ty - f.y) * k + Math.sin(k * Math.PI) * f.up, Z = f.z + (tz - f.z) * k; if (f.what === 'cash') this.note(X, Y, Z, k * 6); else ITEM[f.what].draw(this, X, Y, Z, k * 4); } this.flies = this.flies.filter((f) => f.t < f.dur);
    for (const p of this.bits) { p.t += dt; p.vy -= 13 * dt; p.x += p.vx * dt; p.y = Math.max(0.03, p.y + p.vy * dt); p.z += p.vz * dt; this.glow.put(p.x, p.y, p.z, 0.13, 0.05, 0.13, p.c, p.t * 9); } this.bits = this.bits.filter((p) => p.t < 1.5);
    this.lights(beat);
    const live = b.pads(); for (const p of live) this.drawPad(p); for (const [id, q] of this.pads) { if (!live.some((p) => p.id === id)) { this.scene.remove(q.mesh); q.mesh.geometry.dispose(); (q.mesh.material as THREE.Material).dispose(); q.tex.dispose(); this.pads.delete(id); continue; } q.t += dt; const can = b.purse.cash() >= b.left(live.find((p) => p.id === id)!); q.mesh.scale.setScalar(Math.min(1, q.t * 4) * (can && !this.reduced ? 1 + Math.sin(beat * 5) * 0.04 : 1)); }
    this.arrow(); for (const p of [this.box, this.drum, this.glow, this.shade, this.beam]) p.flush();
    const c = this.camera, d = c.aspect > 1 ? 33 : 41; this.at.lerp(V.set(y.x + 0.9, 0.4, y.z + 0.5), 1 - Math.exp(-dt * 6)); this.shake = Math.max(0, this.shake - dt); const j = this.shake * 0.5; c.position.set(this.at.x + Math.sin(this.yaw) * d * 0.68 + (j && (Math.random() - 0.5) * j), this.at.y + d * 0.74, this.at.z + Math.cos(this.yaw) * d * 0.68); c.lookAt(this.at);
  }
  /** the light in the rooms: lamps' pools, the dance floor's tiles, the disco ball and the lasers, the fire, the games' screens, and the traffic outside */
  private lights(t: number) {
    const b = this.bar, has = (id: string) => b.save.done.includes(id), calm = this.reduced, pool = (x: number, z: number, w: number, c: number) => this.beam.put(x, 0.02, z, w, 1, w, c);
    pool(-5.6, -3.6, 9, 0x5a2a0c); pool(5.5, 0.6, 10, 0x4a2010); pool(-2, 3, 11, 0x3a1024); for (const c of b.counters) pool(c.def.x + c.def.dir * 3.4, c.def.z, 7, 0x2a1c3c);
    if (b.rooms.has('kitchen')) pool(-18.6, -3.4, 10, 0x4a2c08); if (b.rooms.has('arcade')) { pool(-19, 10.4, 8, 0x5a2408); pool(-13.6, 12.6, 9, 0x0c3a5a); } if (b.rooms.has('vip')) { pool(-5, -17, 11, 0x5a3808); pool(4, -12, 10, 0x4a0c2c); if (has('neon')) pool(5.2, -17.6, 8, 0x6a4a18); }
    if (b.rooms.has('stage')) {
      const dj = has('dj'), beat = calm ? 0 : Math.floor(t * 2.07); for (let i = 0; i < 36; i++) { const x = i % 6, z = Math.floor(i / 6), on = calm ? (x + z) % 2 : dj ? (beat + x * 2 + z * 3) % 4 === 0 || (beat + x + z) % 5 === 0 : false; this.glow.put(-3.9 + x * 1.45, 0.012, 10.2 + z * 1.45, 1.36, 0.02, 1.36, on ? TOPS[(x + z + beat) % 6] : 0x2c1d58); }
      if (dj) { this.person(-8.3, 11, Math.PI / 2, false, { skin: SKIN[3], hair: 0x25d0f0, top: 0x111118, pants: 0x111118, trim: 0xff3d9a }, { beat: t, dance: calm ? 0 : t * 7 }); const a = calm ? 0 : t * 0.9; this.box.put(-0.3, 5.4, 13.8, 0.04, 2.2, 0.04, 0x8b84a8); [0.5, 0.82, 0.96, 0.82, 0.5].forEach((w, i) => { this.drum.put(-0.3, 3.55 + i * 0.19, 13.8, w, 0.19, w, i % 2 ? 0xffffff : 0xb9c6f0, a); for (let n = 0; n < 4; n++) this.glow.put(-0.3, 3.55 + i * 0.19, 13.8, 0.1, 0.1, 0.03, 0xffffff, a * 1.4 + n * 1.57 + i, 0, 0, 0, w / 2); }); for (let i = 0; i < 10; i++) { const q = a + i * 0.63, w = 2.2 + (i % 3) * 1.7; pool(-0.3 + Math.sin(q) * w, 13.8 + Math.cos(q) * w, 1.7, [0x8a1450, 0x0c5a78, 0x6a4c08, 0x3c1c9a][i % 4]); } }
      if (has('lights')) for (let i = 0; i < 6; i++) { const q = (calm ? 0.4 : Math.sin(t * 1.3 + i) * 0.9) + i * 1.05; this.glow.put(-0.3 + Math.sin(q) * 3.4, 2, 13.8 + Math.cos(q) * 3.4, 0.045, 0.045, 6.8, [0x3ddc84, 0xff3d9a, 0x25d0f0][i % 3], q, 0); }
    }
    if (has('games')) for (let i = 0; i < 3; i++) this.glow.put(-15 + i * 1.4, 1.28, 11.22, 0.66, 0.5, 0.03, TOPS[(i * 2 + (calm ? 0 : Math.floor(t * 3 + i))) % 6]);
    if (b.rooms.has('patio')) { for (let i = 0; i < 6; i++) { const h = 0.5 + (calm ? 0.2 : Math.abs(Math.sin(t * 7 + i * 1.9)) * 0.6); this.glow.put(-13.4 + Math.sin(i * 1.05) * 0.26, 0.2 + h / 2, -15.6 + Math.cos(i * 1.05) * 0.26, 0.24, h, 0.24, i % 2 ? 0xffb02e : 0xff6a1f, i); } pool(-13.4, -15.6, 9 + (calm ? 0 : Math.sin(t * 9) * 0.5), 0x8a3a08); pool(-20, -17, 8, 0x5a3c10); }
    // cars go by on the street, both ways
    for (let i = 0; i < 6; i++) { const up = i % 2 ? 1 : -1, z = (((i * 31 + (calm ? 0 : t * (9 + (i % 3) * 2))) % 100) - 50) * up, x = 25 + up * 2.5, c = TOPS[(i * 3 + 1) % 8]; this.box.put(x, 0.25, z, 1.8, 0.5, 4, c); this.box.put(x, 0.68, z - up * 0.2, 1.5, 0.42, 1.9, 0x14141c); for (const o of [-0.6, 0.6]) { this.glow.put(x + o, 0.3, z + up * 2.02, 0.36, 0.12, 0.03, 0xfff1c8); this.glow.put(x + o, 0.3, z - up * 2.02, 0.36, 0.1, 0.03, 0xff2f3d); } this.beam.put(x, -0.15, z + up * 4, 3.4, 1, 6, 0x6a5a34); }
  }
  private note(x: number, y: number, z: number, a: number) { this.box.put(x, y, z, 0.38, 0.09, 0.2, 0x35d07f, a); this.box.put(x, y, z, 0.1, 0.1, 0.21, 0xd9ffe8, a); }
  /** where to go next: a chevron on the floor from you to a pad you can pay for */
  private arrow() { const b = this.bar, p = b.pads().find((q) => b.purse.cash() >= b.left(q)); if (!p) return; const [wx, wz] = b.way(b.you, p.x, p.z), a = Math.atan2(wx - b.you.x, wz - b.you.z); if (Math.hypot(p.x - b.you.x, p.z - b.you.z) < 1.6) return; const o = 1.1 + (this.reduced ? 0 : Math.sin(this.t * 6) * 0.12); for (const s of [-1, 1]) this.glow.put(b.you.x, 0.05, b.you.z, 0.14, 0.03, 0.55, 0x7dffb0, a, 0, s * 0.16, 0, o); }
  dispose() {
    for (const m of this.signs) { m.geometry.dispose(); const q = m.material as THREE.MeshBasicMaterial; q.map?.dispose(); q.dispose(); } (this.beam.mesh.material as THREE.MeshBasicMaterial).map?.dispose();
    for (const p of [this.box, this.drum, this.glow, this.shade, this.beam, this.still, this.stillGlow]) { p.mesh.geometry.dispose(); (p.mesh.material as THREE.Material).dispose(); p.mesh.dispose(); } for (const q of this.pads.values()) { q.mesh.geometry.dispose(); (q.mesh.material as THREE.Material).dispose(); q.tex.dispose(); } this.pads.clear(); }
}
