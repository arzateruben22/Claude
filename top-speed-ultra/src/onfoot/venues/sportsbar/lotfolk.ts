// People round Vega & Vinnie's lot (owner, 2026-12-08: "make there be npcs scattered there too"). Ambient only: they
// aren't guests of the bar's crowd (crowd.ts) and never go in. Two kinds:
//   - standers: one or two people at the aisle end of a stall (behind where a car's boot would be), the pair facing
//     each other and talking, a single one idling (waiting on a ride, looking at a phone);
//   - walkers: walk between the back door and an occupied stall on the walk grid,
//     pausing a few seconds at each end.
// How many follows the mode (Low 5, HD 10, Ultra 16) and the clock (a closed bar's lot has a third of them). Bodies
// are the crowd's own casting at LOD 2 (the nearest few at LOD 1 on HD and Ultra), built one a frame after the page is
// ready, kept out of the shadow maps as the crowd's are, with the avatar's outdoor fill after dark. Standers are
// colliders (you walk round them); walkers aren't (they step aside for nobody, as the crowd's arrivals).
// Nothing here is live and nobody is a real person: seeded from the day and hour.
import * as THREE from 'three';
import { buildPerson } from '../../people';
import type { Person, PersonOptions } from '../../people';
import { castSeeded, guestOf } from '../../guests/guest';
import type { Near } from '../../guests/wardrobe';
import type { Quality } from '../../engine/mats';
import type { Stall } from '../../engine/lot';
import type { P2 } from '../../engine/geom';
import { circ, Collider, distTo } from '../../engine/collide';
import { RADIUS } from '../../engine/walkgrid';
import { withFillRim } from './look';

interface Grid { path(ax: number, az: number, bx: number, bz: number, maxExpand?: number): P2[] | null; isFree(x: number, z: number): boolean; height(x: number, z: number): number; inRegion(x: number, z: number): boolean }
interface Folk {
  kind: 'stand' | 'walk'; p: Person | null; seed: number; slot: number;
  x: number; z: number; heading: number; talk: boolean;
  path: P2[] | null; pi: number; wait: number; speed: number; lod1: boolean;
  car?: P2; toCar?: boolean;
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
  private spots: { x: number; z: number; stallZ: number; face: number }[] = [];

  /** cars: the parked cars' boxes now (a spot in or beside one is skipped; the fill changes with the hour) */
  constructor(private grid: Grid, stalls: Stall[], avoid: { x: number; z: number }[], private door: P2, private cars: () => Collider[] = () => []) {
    this.group.name = 'lot-folk'; this.group.userData.group = 'people';
    for (const s of stalls) {
      if (s.mine) continue;
      const sg = s.face === 0 ? 1 : -1, x = s.x, z = s.z + sg * (STALL_D / 2 + 0.75);
      if (!grid.inRegion(x, z)) continue;
      this.every.push({ x, z, stallZ: s.z, face: s.face === 0 ? Math.PI : 0 });
    }
    this.spots = this.clearOf(avoid);
  }
  private every: { x: number; z: number; stallZ: number; face: number }[] = [];
  private clearOf(avoid: { x: number; z: number }[]) { return this.every.filter(({ x, z }) => !avoid.some((a) => Math.hypot(a.x - x, a.z - z) < 5)); }
  /** where you get out, once you have parked: nobody stands within 5 m of it */
  keepClear(p: { x: number; z: number }) { this.spots = this.clearOf([p]); this.reseed(); }
  get count() { return this.folk.length; }
  /** the mode: how many and at which body quality (rebuilds the bodies) */
  setQuality(q: Quality) {
    if (q === this.q && this.folk.length) return;
    // a new mode: new bodies at its quality (the pool is emptied; the folk keep their places)
    this.q = q;
    this.releaseBodies();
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
    let slot = Math.floor(r() * 8);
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
  /** the people, by index: person i is always the same one (seeded from i, cast against those before them) */
  private cast: { opts: PersonOptions; near: Near }[] = [];
  private who(i: number) {
    while (this.cast.length <= i) { const opts = castSeeded(9173 + this.cast.length * 31, 'bar', this.cast.map((c) => c.near)); this.cast.push({ opts, near: { look: guestOf(opts)!, d: 3 } }); }
    return this.cast[i].opts;
  }
  /** how far a point is from the nearest walker's body (the ones who stand are colliders already) */
  clearance(x: number, z: number) { let d = Infinity; for (const f of this.folk) if (f.kind === 'walk') d = Math.min(d, Math.hypot(f.x - x, f.z - z) - 0.4); return d; }
  /** the bodies, by index: body i is always the same person */
  private pool: (Person | null)[] = [];
  private lod1: boolean[] = [];
  /** every body built (for the shoots and tests) */
  get ready() { return this.folk.every((f) => !!f.p); }
  // Resolve a return spot only after the clock's parked cars and standers are in
  // the grid. Keep it for the visit. An hour/quality change reseeds both groups.
  private parkedStop(f: Folk) {
    const cars = this.cars();
    let best: P2 | undefined, distance = Infinity;
    for (const { x, z, stallZ } of this.spots) {
      if (!this.grid.isFree(x, z) || this.folk.some((g) => g.car && g.car[0] === x && g.car[1] === z)) continue;
      if (!cars.some((c) => Math.abs(c.ax - x) < 0.5 && Math.abs(c.az - stallZ) < 1.1)) continue;
      const d = Math.hypot(x - f.x, z - f.z);
      if (d < distance) { best = [x, z]; distance = d; }
    }
    return best;
  }
  // The grid tests cell centres. Its straight shortcuts can graze a bumper, and
  // these walkers don't use the player's push-out. Shape only those corners, once
  // per leg, with the actual rotated boxes. The extra margin covers half a step.
  private clearBumpers(path: P2[]) {
    const out = [path[0]], cars = this.cars(), h = { d: 0, nx: 0, nz: 0 }, margin = RADIUS + 0.07;
    for (let i = 1; i < path.length; i++) {
      const [x0, z0] = path[i - 1], dx = path[i][0] - x0, dz = path[i][1] - z0;
      const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.12));
      for (let j = 1; j <= steps; j++) {
        let x = x0 + dx * j / steps, z = z0 + dz * j / steps, moved = false;
        for (const c of cars) {
          if (x < c.minx - margin || x > c.maxx + margin || z < c.minz - margin || z > c.maxz + margin) continue;
          if (distTo(c, x, z, h).d >= margin) continue;
          x += h.nx * (margin - h.d); z += h.nz * (margin - h.d); moved = true;
        }
        if (moved || j === steps) out.push([x, z]);
      }
    }
    return out;
  }
  private nextLeg(f: Folk, r: number) {
    // Very quiet hours can leave no spare car. Return to the original aisle in that case.
    f.car ??= this.parkedStop(f) ?? [f.x, f.z];
    const to: P2 = f.toCar ? f.car : [this.door[0] + (r - 0.5) * 2.4, this.door[1]];
    const p = this.grid.path(f.x, f.z, to[0], to[1], 60000);
    if (p && p.length > 1) { f.path = this.clearBumpers(p); f.pi = 1; f.toCar = !f.toCar; } else { f.path = null; f.wait = 4; }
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
        f.p = buildPerson({ ...this.who(i), quality: hi ? 'high' : 'phone', lod: 2 });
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
  private releaseBodies() {
    // Person.dispose releases the mesh materials and geometry. Every LOD of a
    // walker shares one skeleton, whose bone texture also needs releasing.
    const skeletons = new Set<THREE.Skeleton>();
    for (const b of this.pool) if (b) {
      this.group.remove(b.group);
      b.group.traverse((o) => { const m = o as THREE.SkinnedMesh; if (m.isSkinnedMesh && m.skeleton) skeletons.add(m.skeleton); });
      b.dispose();
    }
    for (const sk of skeletons) sk.dispose();
    this.pool = []; this.lod1 = [];
  }
  dispose() { this.releaseBodies(); this.folk = []; }
}
