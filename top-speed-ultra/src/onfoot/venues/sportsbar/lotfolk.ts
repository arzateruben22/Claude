// People round Vega & Vinnie's lot (owner, 2026-12-08: "make there be npcs scattered there too"). Ambient only: they
// aren't guests of the bar's crowd (crowd.ts) and never go in. Two kinds:
//   - standers: one or two people at the aisle end of a stall (behind where a car's boot would be), the pair facing
//     each other and talking, a single one idling (waiting on a ride, looking at a phone);
//   - walkers: walk the walk grid's paths between stalls' aisle ends and the front walk outside the door, pause a few
//     seconds at each end, and go on.
// How many follows the mode (Low 5, HD 10, Ultra 16) and the clock (a closed bar's lot has a third of them). Bodies
// are the crowd's own casting at LOD 2 (the nearest few at LOD 1 on HD and Ultra), built one a frame after the page is
// ready, kept out of the shadow maps as the crowd's are, with the avatar's outdoor fill after dark. Standers are
// colliders (you walk round them); walkers aren't (they step aside for nobody, as the crowd's arrivals).
// Nothing here is live and nobody is a real person: seeded from the day and hour.
import * as THREE from 'three';
import { buildPerson } from '../../people';
import type { Person } from '../../people';
import { crowdPerson, CROWD_CAST } from '../../cast';
import type { Quality } from '../../engine/mats';
import type { Stall } from '../../engine/lot';
import type { P2 } from '../../engine/geom';
import { circ, Collider } from '../../engine/collide';
import { apartFromSkin } from './dress';
import { withFillRim } from './look';

interface Grid { path(ax: number, az: number, bx: number, bz: number, maxExpand?: number): P2[] | null; isFree(x: number, z: number): boolean; height(x: number, z: number): number; inRegion(x: number, z: number): boolean }
interface Folk {
  kind: 'stand' | 'walk'; p: Person | null; seed: number; slot: number;
  x: number; z: number; heading: number; talk: boolean;
  path: P2[] | null; pi: number; wait: number; speed: number; lod1: boolean;
}

const COUNT: Record<Quality, number> = { low: 5, hd: 10, ultra: 16 };
const STALL_D = 5.5;
const rnd = (seed: number) => { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; }; };

export class LotFolk {
  group = new THREE.Group();
  colliders: Collider[] = [];
  private folk: Folk[] = [];
  private q: Quality = 'hd';
  private open = true;
  private seed = 1;
  private fill = { value: new THREE.Color(0, 0, 0) };
  /** the aisle-end spots: one per stall, on the aisle side, clear of the car and inside the walk area */
  private spots: { x: number; z: number; face: number }[] = [];

  /** cars: the parked cars' boxes now (a spot in or beside one is skipped; the fill changes with the hour) */
  constructor(private grid: Grid, stalls: Stall[], avoid: { x: number; z: number }[], private door: P2, private cars: () => { ax: number; az: number; hx: number; hz: number; c: number; s: number }[] = () => []) {
    this.group.name = 'lot-folk'; this.group.userData.group = 'people';
    for (const s of stalls) {
      if (s.mine) continue;
      const sg = s.face === 0 ? 1 : -1, x = s.x, z = s.z + sg * (STALL_D / 2 + 0.75);
      if (!grid.inRegion(x, z) || avoid.some((a) => Math.hypot(a.x - x, a.z - z) < 5)) continue;
      this.spots.push({ x, z, face: s.face === 0 ? Math.PI : 0 });
    }
  }
  get count() { return this.folk.length; }
  /** the mode: how many and at which body quality (rebuilds the bodies) */
  setQuality(q: Quality) {
    if (q === this.q && this.folk.length) return;
    // a new mode: new bodies at its quality (the pool is emptied; the folk keep their places)
    this.q = q;
    for (const b of this.pool) if (b) { this.group.remove(b.group); b.dispose(); }
    this.pool = []; this.lod1 = [];
    this.reseed();
  }
  /** the clock: open or not, how dark (the fill), and the day-and-hour seed (re-scatters on a new hour) */
  setClock(open: boolean, night: number, seed: number) {
    this.fill.value.setRGB(0.12 * night, 0.11 * night, 0.1 * night);
    if (open === this.open && seed === this.seed && this.folk.length) return;
    this.open = open; this.seed = seed; this.reseed();
  }
  private reseed() {
    // the bodies stay in the pool across a new hour or an opening (only the places and who walks change)
    this.folk = []; this.colliders = [];
    if (!this.spots.length) return;
    const r = rnd(this.seed * 7919 + 17), n = Math.max(1, Math.round(COUNT[this.q] * (this.open ? 1 : 0.34)));
    const used = new Set<number>(), cars = this.cars();
    // (2026-12-08, the test found one) a spot inside or within 0.45 m of a parked car's box (a pair stands 0.5 m either side)
    const inCar = (x: number, z: number) => cars.some((c) => { const dx = x - c.ax, dz = z - c.az, lx = dx * c.c - dz * c.s, lz = dx * c.s + dz * c.c; return Math.abs(lx) < c.hx + 0.45 && Math.abs(lz) < c.hz + 0.45; });
    const spot = () => { for (let k = 0; k < 60; k++) { const i = Math.floor(r() * this.spots.length); if (used.has(i)) continue; used.add(i); const s = this.spots[i]; if (inCar(s.x, s.z) || inCar(s.x - 0.5, s.z) || inCar(s.x + 0.5, s.z)) continue; return s; } return null; };
    let slot = Math.floor(r() * CROWD_CAST.length);
    while (this.folk.length < n) {
      const left = n - this.folk.length, walk = this.folk.filter((f) => f.kind === 'walk').length < Math.ceil(n * 0.4) && r() < 0.5;
      const s = spot(); if (!s) break;
      const mk = (kind: Folk['kind'], x: number, z: number, heading: number, talk: boolean): Folk => ({ kind, p: null, seed: Math.floor(r() * 1e6), slot: slot++, x, z, heading, talk, path: null, pi: 0, wait: r() * 6, speed: 1.1 + r() * 0.35, lod1: false });
      if (walk) { this.folk.push(mk('walk', s.x, s.z, s.face, false)); continue; }
      if (left >= 2 && r() < 0.6) {
        // a pair across the stall's end, a metre apart, facing each other
        const a = mk('stand', s.x - 0.5, s.z, Math.PI / 2, true), b = mk('stand', s.x + 0.5, s.z, -Math.PI / 2, true);
        this.folk.push(a, b);
      } else this.folk.push(mk('stand', s.x, s.z, s.face + (r() - 0.5) * 1.2, false));
    }
    for (const f of this.folk) if (f.kind === 'stand') this.colliders.push(circ(f.x, f.z, 0.3, 'person', true, true));
    this.folk.forEach((f, i) => { f.p = this.pool[i] ?? null; f.lod1 = this.lod1[i] ?? false; });
    this.pool.forEach((b, i) => { if (b) b.group.visible = i < this.folk.length; });
  }
  /** the bodies, by index: body i is always the same person (its look seeded from i) */
  private pool: (Person | null)[] = [];
  private lod1: boolean[] = [];
  /** every body built (for the shoots and tests) */
  get ready() { return this.folk.every((f) => !!f.p); }
  /** a walker's next leg: from where it is to the door's walk or another stall's end */
  private nextLeg(f: Folk, r: number) {
    const to: P2 = r < 0.4 ? [this.door[0] + (r - 0.2) * 6, this.door[1]] : (() => { const s = this.spots[Math.floor(r * 7919) % this.spots.length]; return [s.x, s.z] as P2; })();
    const p = this.grid.path(f.x, f.z, to[0], to[1], 60000);
    if (p && p.length > 1) { f.path = p; f.pi = 1; } else { f.path = null; f.wait = 4; }
  }
  /** once a frame: build a body (at most one), walk the walkers, play each body's clip */
  update(dt: number, camX: number, camZ: number) {
    let built = false;
    const hi = this.q !== 'low';
    for (let i = 0; i < this.folk.length; i++) {
      const f = this.folk[i];
      if (!f.p) {
        if (built) continue;
        built = true;
        f.p = buildPerson({ ...apartFromSkin(crowdPerson(9173 + i * 31, 5 + i)), quality: hi ? 'high' : 'phone', lod: 2 });
        this.pool[i] = f.p; this.lod1[i] = false;
        f.p.group.name = 'lot-npc';
        f.p.group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = false; m.receiveShadow = !m.userData.noShadow && !m.userData.noRecv; withFillRim(m.material as THREE.Material, this.fill); } });
        this.group.add(f.p.group);
      }
      if (f.kind === 'walk') {
        if (f.path) {
          let left = f.speed * dt;
          while (left > 0 && f.path) {
            const [tx, tz] = f.path[f.pi], dx = tx - f.x, dz = tz - f.z, d = Math.hypot(dx, dz);
            if (d <= left) { f.x = tx; f.z = tz; left -= d; if (++f.pi >= f.path.length) { f.path = null; f.wait = 3 + ((f.seed + f.slot * 13) % 9); } }
            else { f.x += (dx / d) * left; f.z += (dz / d) * left; left = 0; const want = Math.atan2(dx, dz); f.heading += Math.atan2(Math.sin(want - f.heading), Math.cos(want - f.heading)) * Math.min(1, dt * 8); }
          }
        } else if ((f.wait -= dt) <= 0) { f.seed = (f.seed * 1103515245 + 12345) >>> 0; this.nextLeg(f, (f.seed % 1000) / 1000); }
      }
      const p = f.p; if (!p) continue;
      // the nearest ones at LOD 1 on HD and Ultra (built once, the first time one comes near)
      const near = hi && Math.hypot(f.x - camX, f.z - camZ) < 22;
      if (near !== f.lod1) { p.setLod(near ? 1 : 2); f.lod1 = near; this.lod1[i] = near; p.group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = false; withFillRim(m.material as THREE.Material, this.fill); } }); }
      p.group.position.set(f.x, this.grid.height(f.x, f.z), f.z);
      p.group.rotation.y = f.heading;
      p.group.userData.floor = this.grid.height(f.x, f.z);
      p.play(f.path ? 'walk' : f.talk ? 'talk' : 'idle');
      // bodies past 60 m hold their pose (a few pixels tall)
      if (Math.hypot(f.x - camX, f.z - camZ) < 60) p.update(dt);
    }
  }
  /** (the walk-cycle check) the built walkers on a path now: their bodies and speeds */
  walkers() { return this.folk.filter((f) => f.kind === 'walk' && f.path && f.p).map((f) => ({ g: f.p!.group, speed: f.speed })); }
  /** for the hooks and the tests */
  report() { return this.folk.map((f) => ({ kind: f.kind, x: +f.x.toFixed(2), z: +f.z.toFixed(2), walking: !!f.path, built: !!f.p, lod: f.p ? f.p.stats().lod : null })); }
  dispose() { for (const b of this.pool) if (b) b.dispose(); this.pool = []; this.folk = []; }
}
