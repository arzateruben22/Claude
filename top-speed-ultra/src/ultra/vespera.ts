// OC Vespera. A replacement exterior in the Tempesta's local coordinates.
// The game owns the original steering pivots, spring animation, lights, brakes, displacements and seat cameras. No new
// car, physics or economy entry.
// (prize cars at full detail, 2026-12-21, owner-refs/briefs/prize-cars-2026-12-21.md build 1) The body is
// vespera-body.ts, the cabin vespera-cabin.ts, the materials vespera-mats.ts, the surface tools surf.ts. Here: the
// parts merged into as few draws as they need, the wheels, the lamps, and the two butterfly doors, which are the body's
// own panels on real hinges (the driver's one drives Get out and Drive on through preview/car-doors.ts's CarDoor).
import * as T from 'three';
import { Kit, clamp, mat, sstep, type V3 } from '../preview/car-kit';
import { shapeFor } from '../preview/car-shape';
import { addWheel } from '../preview/car-wheel';
import { STEP_PATCH } from '../game/CabinStep';
import type { CarDoor } from '../preview/car-doors';
import { stepGround } from '../preview/step-ground';
import { butterflyPose } from './door-pose';
import { gridGeo, two } from './surf';
import { bodySide, bodyTop, boxes, shellSteps, canY, DONOR, FACE_LAMP, SIDES, TAIL_LAMP, v } from './vespera-body';
import { buildCabin, doorCard, wheel, WHEEL } from './vespera-cabin';
import { tone, vesperaMats, type Cell } from './vespera-mats';
import { finish } from '../onfoot/engine/slices';

export { DONOR };
export const VESPERA = 'oc_vespera';
const A = shapeFor(DONOR).axle;
/** the doors' hinge line: at the foot of the A-pillar, clear of the front arch */
export const HINGE = { x: 0.86, y: 0.79, z: -0.8 };

/** a kit that files some parts' keys elsewhere: under the palette (a draw saved) or another key */
class Bin extends Kit {
  constructor(private to: Record<string, { cell: Cell } | { key: string }>) { super(); }
  add(key: string, g: T.BufferGeometry, m?: T.Matrix4 | null, uv: 'keep' | number = 'keep') {
    const t = this.to[key];
    if (!t) return super.add(key, g, m, uv);
    if ('key' in t) return super.add(t.key, g, m, uv);
    tone(this, t.cell, g, m); return this;
  }
}
// what the light can't reach: under the car, in the arches and the channels
const shade = (p: V3, n: V3) => {
  let a = 0.6 + 0.4 * sstep(0.06, 0.6, p.y);
  a *= 1 - 0.45 * sstep(-0.2, -0.7, n.y);
  for (const z of [A.zF, A.zR]) if (Math.abs(p.x) > 0.45 && Math.abs(p.x) < 0.94 && Math.hypot(p.z - z, p.y - A.r) < 0.39 && p.y > 0.4 && n.y < 0.3) a *= 0.35 + 0.65 * sstep(0.7, 0.4, p.y);
  return clamp(a, 0.15, 1);
};
const cabinShade = (p: V3, n: V3) => (p.y < canY(p.x, p.z) - 0.015 && Math.abs(p.x) < 0.8 && p.z > -1.05 && p.z < 0.75 ? 0.35 + 0.65 * sstep(0.15, 0.95, p.y) : shade(p, n));

// (lean: the drive scene on a phone, whose wheels are parts of their own: one draw each for what turns and what doesn't)
const WHEEL_KEYS = (high: boolean, lean = false) => ({ ...(lean ? { tyre: { cell: 'rubber' as Cell }, disc: { cell: 'steel' as Cell } } : {}), machined: high ? { key: 'champ' } : { cell: 'champagne' as Cell }, rimPaint: { cell: 'champDark' as Cell }, dark: { cell: 'matt' as Cell }, nut: { cell: 'champDark' as Cell }, chrome: { cell: 'chrome' as Cell }, caliper: { cell: 'caliper' as Cell } });
const TRACKS = [[A.zF, A.trackF, A.wF, true], [A.zR, A.trackR, A.wR, false]] as [number, number, number, boolean][];
/** one wheel in the drive scene: `hub` holds what does not turn, `spin` what does */
export function vesperaWheel(high: boolean, out: 1 | -1, front: boolean, hub: T.Group, spin: T.Group) {
  const M = vesperaMats(high), a = new Bin(WHEEL_KEYS(high, !high)), b = new Bin(WHEEL_KEYS(high, !high)), o = { shadow: (k: string) => k === (high ? 'tyre' : 'trim') };
  addWheel(a, { q: high ? 'high' : 'phone', front, style: 'turbine', w: front ? A.wF : A.wR, brand: 'oc', plain: !high }, new T.Matrix4(), out, b);
  a.build({ ...M, calText: undefined } as Record<string, T.Material | undefined>, hub, o); b.build(M as unknown as Record<string, T.Material>, spin, o);
}

/** drive: the drive scene's body (its wheels are the car's own, vesperaWheel). parked: the walking pages' (the lamps off).
 *  Both keep the driver's door a leaf of its own; the showroom's opens both */
export const buildVespera = (high: boolean, drive = false, parked = false) => finish(vesperaSteps(high, drive, parked));
/** the same with places to leave it (onfoot/engine/slices.ts): the walk's own is built while you drive up in the other */
export function* vesperaSteps(high: boolean, drive = false, parked = false) {
  const M = vesperaMats(high), group = new T.Group(); group.name = VESPERA;
  group.userData.plateAt = [0.312, 2.2905, -0.06];
  yield;
  const sh = yield* shellSteps(high);
  for (const s of SIDES) doorCard(s, sh, high);
  const to: Record<string, { cell: Cell } | { key: string }> = { shell: { key: 'paint' }, ...(drive && !high ? { carbon: { cell: 'weave' as Cell } } : {}), ...(parked ? { ice: { cell: 'iceOff' as Cell }, tail: { cell: 'rubyDark' as Cell } } : {}) };
  const k = new Bin(to), leaf = { [-1]: new Bin(to), 1: new Bin(to) } as Record<-1 | 1, Bin>;
  k.ao = cabinShade;
  yield;
  sh.body.pour(k);
  yield; boxes(high);
  buildCabin(k, high);
  yield; boxes(high);
  for (const s of SIDES) { leaf[s].ao = shade; sh.leaf[s].pour(leaf[s]); }
  if (!drive) {
    wheel(k, high, WHEEL());
    const w = new Bin(WHEEL_KEYS(high));
    for (const [z, track, wd, front] of TRACKS) for (const s of SIDES) { yield; boxes(high); addWheel(w, { q: high ? 'high' : 'phone', front, style: 'turbine', w: wd, brand: 'oc', plain: !high }, mat(s * track, A.r, z), s); }
    w.pour(k);
  }
  // only the doors that open are parts of their own: the driver's everywhere, both in the showroom
  const live = drive || parked ? [-1] as const : SIDES;
  if (live.length === 1) leaf[1].pour(k);
  const tail = M.tail.clone();
  const mats = { ...M, tail } as unknown as Record<string, T.Material>, shadow = (id: string) => id === 'paint' || id === 'tyre' || id === 'carbon' || id === 'champ';
  yield;
  const built = yield* k.buildSteps(mats, group, { shadow });
  let steering: T.Group | null = null;
  if (drive) {
    // the rim the driver's hands turn, seen through the glass
    steering = new T.Group(); steering.name = 'vespera-wheel'; const h = new T.Group(), wk = new Kit();
    WHEEL().decompose(h.position, h.quaternion, h.scale); wheel(wk, high, new T.Matrix4()); wk.build(mats, steering); h.add(steering); group.add(h);
  }
  const hinges = live.map((s) => {
    const hinge = new T.Group(), g = new T.Group();
    hinge.name = s < 0 ? 'left-butterfly' : 'right-butterfly'; hinge.position.set(s * HINGE.x, HINGE.y, HINGE.z); g.position.copy(hinge.position).negate();
    leaf[s].build(mats, g, { shadow }); hinge.add(g); group.add(hinge);
    return hinge;
  });
  // the switched lamps: turn signals front and rear, the reversing lamp under the spine (hidden until lit: no draws)
  const lamp = (key: 'amber' | 'white', parts: (T.BufferGeometry | null)[]) => {
    const kk = new Kit(); for (const p of parts) if (p) kk.add(key, p);
    const m = kk.build(mats, group)[key]; m.visible = false; m.castShadow = false; return m;
  };
  const signals = parked ? [] : SIDES.map((s) => lamp('amber', [FACE_LAMP(high, s), TAIL_LAMP(high, s)]));
  const reverse = parked ? null : lamp('white', [two(gridGeo([0, 1].map((y) => [-1, 0, 1].map((x) => v(x * 0.11, 0.438 + y * 0.012, 2.322 - 0.012 * Math.abs(x))))))]);
  const lit = built.tail as T.Mesh | undefined, poly = lit?.geometry.getAttribute('position'), rgb = poly && new T.BufferAttribute(new Float32Array(poly.count * 3).fill(1), 3);
  if (lit && rgb) { lit.geometry.setAttribute('color', rgb); tail.vertexColors = true; tail.needsUpdate = true; }
  let last = -1;
  const door = driverDoor(group, hinges[0], leaf[-1]);
  return { group, door, steering,
    doors(up: number) { hinges.forEach((h, i) => butterflyPose(h, up, i === 0)); },
    lamps(brake: boolean, blink: number, rev: boolean, elapsed = Infinity) {
      if (parked || !poly || !rgb) return;
      reverse!.visible = rev; signals[0].visible = blink < 0; signals[1].visible = blink > 0;
      // (brakes: hotter and warmer; more of the running light's own crimson turns pink once the picture clips it)
      if (brake) tail.color.setRGB(M.tail.color.r * 2.9, M.tail.color.r * 0.16, M.tail.color.r * 0.06); else tail.color.copy(M.tail.color);
      const t = brake || blink || rev || elapsed < 0 || elapsed >= 900 ? -1 : elapsed / 900;
      if (t === last) return;
      last = t;
      for (let i = 0; i < poly.count; i++) {
        const flash = t < 0 ? 0 : Math.max(0, 1 - Math.abs(Math.abs(poly.getX(i)) - t) / .225) * Math.sin(t * Math.PI);
        rgb.setXYZ(i, 1 + flash, 1 + flash * 28, 1 + flash * 10);
      }
      rgb.needsUpdate = true;
    },
    dispose() { tail.dispose(); },
  };
}
export type Vespera = ReturnType<typeof buildVespera>;

/** the driver's leaf as the door system's CarDoor: Get out, Drive on, the bay's limit and the clipping checks read it */
function driverDoor(group: T.Group, hinge: T.Group, leaf: Kit): CarDoor & { partner: CarDoor | null } {
  const pivot = hinge.position.clone(), pose = new T.Object3D(), followers: T.Object3D[] = [];
  const at = (p: V3, a: number) => { pose.position.copy(pivot); butterflyPose(pose, a, true); pose.updateMatrix(); return p.clone().sub(pivot).applyMatrix4(pose.matrix); };
  let pts: { panel: V3[]; mirror: V3[] } | null = null;
  // every corner of the leaf's mesh, about one a centimetre; the mirror's (outside the skin, ahead of the glass) apart
  const samples = () => {
    if (pts) return pts;
    const seen = new Set<string>(), out = { panel: [] as V3[], mirror: [] as V3[] };
    for (const g of leaf.geometries()) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const q = new T.Vector3().fromBufferAttribute(p, i), key = q.toArray().map((x) => Math.round(x * 90)).join(); if (seen.has(key)) continue; seen.add(key); (q.x < -0.855 && q.y > 0.84 ? out.mirror : out.panel).push(q); } }
    return pts = out;
  };
  let amount = 0;
  const corner = v(-0.93, 0.2, 0.4);
  // the soft patch under the car (PlayerCar moves it onto this body, the walking pages build it there): eased for the step
  let patch: { m: T.MeshBasicMaterial; o: number } | null = null, stones: ReturnType<typeof stepGround> | null = null;
  const d: CarDoor & { partner: CarDoor | null } = {
    /** the donor's own door on the donor's body, which only the seat sees (PlayerCar): it moves with this one */
    partner: null,
    kind: 'butterfly', group, hinge, pivot, limit: 1, mirror: true,
    get amount() { return amount; },
    set(a: number) {
      a = clamp(a, 0, 1) * d.limit; if (a === amount) return;
      amount = a; butterflyPose(hinge, a, true); for (const f of followers) butterflyPose(f, a, true); d.partner?.set(a);
    },
    lighten(k: number, keep = STEP_PATCH) {
      stones?.show(k); d.partner?.lighten(k, keep);   // (the partner's: the ground as the seat sees it)
      // (the drive hangs the patch on this body, the walking pages beside it: atelier.ts parkedCoach)
      if (!patch) { const m = ((group.getObjectByName('contact-shadow') ?? group.parent?.getObjectByName('contact-shadow')) as T.Mesh | undefined)?.material as T.MeshBasicMaterial | undefined; if (!m) return; patch = { m, o: m.opacity }; }
      patch.m.opacity = patch.o * (1 - (1 - keep) * k);
    },
    ground() { if (!stones) { stones = stepGround(); group.add(stones.group); } },
    state() { const p = at(corner, amount); return { kind: 'butterfly', amount: +(amount / (d.limit || 1)).toFixed(4), limit: +d.limit.toFixed(3), degrees: +(1.165 * amount * 180 / Math.PI).toFixed(2), rise: +(p.y - corner.y).toFixed(3), out: +(-p.x - Math.max(0, bodySide(p.z, Math.min(p.y, 0.9)))).toFixed(3), shown: amount > 1e-4, mirror: true }; },
    pointsAt(a) { return samples().panel.filter((_p, i) => i % 6 === 0).map((p) => at(p, a)); },
    surfaceAt(a) { return samples().panel.map((p) => at(p, a)); },
    denseAt(a) { return samples().panel.map((p) => at(p, a)); },
    mirrorAt(a) { return samples().mirror.map((p) => at(p, a)); },
    // (what rides on the donor's own door, seen from the seat, is checked on that door)
    followCheck() { return d.partner?.followCheck() ?? { cut: 0, samples: 0, inside: 0, ahead: 0, where: [] }; },
    follow(obj, parent) { const f = new T.Group(); f.name = 'door-follow'; f.position.copy(pivot); obj.position.copy(pivot).negate(); f.add(obj); parent.add(f); followers.push(f); butterflyPose(f, amount, true); },
    /** the leaf against the body it belongs to (the donor's numbers in preview/car-doors.ts don't describe this one) */
    clearance() {
      const s = samples(), rest = [...s.panel, ...s.mirror], where: string[] = []; let inside = 0, mirrorInside = 0, roofMin = Infinity;
      for (let i = 1; i <= 20; i++) rest.forEach((r, n) => {
        const a = i / 20, p = at(r, a); if (p.distanceTo(r) < 0.03) return;
        const x = -p.x, top = Math.max(bodyTop(x, p.z), -1), can = canY(p.x, p.z), side = bodySide(p.z, p.y);
        // the doorway itself is the leaf's to move through
        const own = (p.z > -0.86 && p.z < 0.54 && x > 0.5 && p.y > 0.15 && p.y < 1.12) || p.distanceTo(pivot) < 0.16;
        if (can > 0 && !own) roofMin = Math.min(roofMin, p.y - can);
        const under = (p.y < top - 0.012 && x < side - 0.012) || (p.y < can - 0.012);
        if (!own && under) { inside++; if (n >= s.panel.length) mirrorInside++; if (where.length < 6) where.push(`${a} ${p.toArray().map((q) => q.toFixed(2)).join()} from ${r.toArray().map((q) => q.toFixed(2)).join()}`); }
      });
      return { inside, mirrorInside, where, roofClear: roofMin === Infinity ? null : +roofMin.toFixed(3), mirrorCarried: true, mirrorHits: 0, fixedMirrorHits: 0, samples: rest.length };
    },
    dispose() { d.lighten(0); stones?.dispose(); stones?.group.removeFromParent(); stones = null; d.partner?.dispose(); d.partner = null; for (const f of followers) { const o = f.children[0]; if (o) { o.position.set(0, 0, 0); f.parent?.add(o); } f.removeFromParent(); } followers.length = 0; amount = 0; butterflyPose(hinge, 0, true); },
  };
  return d;
}
