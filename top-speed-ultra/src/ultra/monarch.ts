// OC Monarch: a floating luxury SUV, a look on the Vela E (the shape and why it stands higher: monarch-body.ts). In the
// owner's test build alone; offered nowhere. The body is monarch-body.ts, the cabin seen from outside monarch-cabin.ts, the
// materials monarch-mats.ts. Here, as in halo.ts: the parts merged into few draws, the lamps and their levels, the float, the
// driver's view of it (drawn RAISE lower: its people sit higher than the donor's eye), the wet street's mirror, and the doors:
// ordinary front-hinged ones, on a hinge that leans a little so the leaf's foot clears a kerb.
import * as T from 'three';
import { Kit, clamp, sstep, type V3 } from '../preview/car-kit';
import { STEP_PATCH } from '../game/CabinStep';
import type { CarDoor } from '../preview/car-doors';
import { stepGround } from '../preview/step-ground';
import { MIRROR_LAYER } from '../game/anaheim/Mirror';
import { bodySide, bodyUnder, buildShell, canY, DONOR, facing, gridGeo, HOVER, MONARCH, PLATE, RAISE, ROOM, SEAT, SIDES, v } from './monarch-body';
import { buildCabin, doorCard, wheel, WHEEL } from './monarch-cabin';
import { LAMP, LEVELS, mirrorMaterial, monarchMats, poolMaterial, FROM_SEAT, tone, type Cell, type Level } from './monarch-mats';
export { DONOR, HOVER, MONARCH, RAISE, ROOM, SEAT }; export type { Level };

/** the doors' hinge: on the skin at the front shut line; how far they open and how far the hinge leans */
export const HINGE = { x: .985, y: .8, z: -.912 }, OPEN = 60 * Math.PI / 180, LEAN = 2.5 * Math.PI / 180;
const Q = new T.Quaternion(), AX = new T.Vector3();
/** the door's motion: `a` 0 shut .. 1 open; left: the driver's (-x) side */
export function doorPose(o: T.Object3D, a: number, left: boolean) { AX.set((left ? 1 : -1) * Math.sin(LEAN), Math.cos(LEAN), 0); o.quaternion.copy(Q.setFromAxisAngle(AX, (left ? -1 : 1) * OPEN * a)); }
/** a kit that files some parts' keys under the palette (a draw saved on a phone) */
class Bin extends Kit {
  constructor(private to: Record<string, Cell>) { super(); }
  add(key: string, g: T.BufferGeometry, m?: T.Matrix4 | null, uv: 'keep' | number = 'keep') { const t = this.to[key]; if (!t) return super.add(key, g, m, uv); tone(this, t, g, m); return this; }
}
const shade = (p: V3, n: V3) => { let a = .6 + .4 * sstep(.15, .55, p.y); a *= 1 - .25 * sstep(-.2, -.8, n.y); return clamp(a, .15, 1); };
const cabinShade = (p: V3, n: V3) => (p.y < canY(p.x, p.z) - .02 && p.y > .5 && Math.abs(p.x) < .9 ? .4 + .6 * sstep(.55, 1.2, p.y) : shade(p, n));
/** some of a mesh's triangles, by their middles, over the same buffers (only the index is new) */
function part(m: T.Mesh, keep: (p: V3) => boolean) {
  const g = new T.BufferGeometry(), src = m.geometry, p = src.attributes.position, ix = src.index!.array, out: number[] = [], q = new T.Vector3(), r = new T.Vector3();
  for (const [n, a] of Object.entries(src.attributes)) g.setAttribute(n, a);
  for (let i = 0; i < ix.length; i += 3) { q.set(0, 0, 0); for (let j = 0; j < 3; j++) q.add(r.fromBufferAttribute(p, ix[i + j])); if (keep(q.multiplyScalar(1 / 3))) out.push(ix[i], ix[i + 1], ix[i + 2]); }
  g.setIndex(p.count > 65535 ? new T.Uint32BufferAttribute(out, 1) : new T.Uint16BufferAttribute(out, 1)); g.boundingSphere = src.boundingSphere?.clone() ?? null;
  return g;
}

/** drive: the drive scene's body (the wheel a part of its own, turned by the driver). parked: the walking pages' (on its pads,
 *  every lamp off). Both keep the driver's door a leaf of its own; the showroom's opens both front ones */
export function buildMonarch(high: boolean, drive = false, parked = false) {
  const M = monarchMats(high), group = new T.Group(), frame = new T.Group(); group.name = MONARCH; frame.name = 'monarch-frame'; group.add(frame);
  group.userData.ownGround = true; group.userData.plateAt = [PLATE.y, PLATE.z + .0015, PLATE.tilt];
  const sh = buildShell(high); for (const s of SIDES) doorCard(s, sh, high);
  const k = new Kit(), to: Record<string, Cell> = high ? {} : { warm: 'glow' }, leaf = { [-1]: new Bin(to), 1: new Bin(to) } as Record<-1 | 1, Bin>;
  k.ao = cabinShade; sh.body.pour(k); buildCabin(k, high); if (!drive) wheel(k, high, WHEEL());
  for (const s of SIDES) { leaf[s].ao = shade; sh.leaf[s].pour(leaf[s]); }
  const live = drive || parked ? [-1] as const : SIDES; if (live.length === 1) leaf[1].pour(k);
  const own = Object.fromEntries(Object.entries(M.lights).map(([n, m]) => [n, m.clone()])) as Record<keyof typeof M.lights, T.MeshBasicMaterial>;
  if (parked) for (const m of Object.values(own)) m.userData.parked = true;
  const mats: Record<string, T.Material> = { paint: parked ? M.parkedPaint : M.paint, trim: M.trim, print: M.print, glass: M.glass, ...own, sigL: own.sig, sigR: own.sig }, cast = (id: string) => id === 'paint' || id === 'trim';
  const built = k.build(mats, frame, { shadow: cast });
  for (const n of Object.keys(own).concat('sigL', 'sigR', 'glass')) if (built[n]) built[n].receiveShadow = false;
  for (const n of ['sigL', 'sigR', 'reverse']) built[n].visible = false;
  let steering: T.Group | null = null;
  if (drive) { steering = new T.Group(); steering.name = 'monarch-wheel'; const h = new T.Group(), wk = new Kit(); WHEEL().decompose(h.position, h.quaternion, h.scale); wheel(wk, high, new T.Matrix4()); wk.build(mats, steering); h.add(steering); frame.add(h); }
  const hinges = live.map((s) => { const hinge = new T.Group(), g = new T.Group(); hinge.name = s < 0 ? 'left-coach-door' : 'right-coach-door'; hinge.position.set(s * HINGE.x, HINGE.y, HINGE.z); g.position.copy(hinge.position).negate(); leaf[s].build(mats, g, { shadow: cast }); hinge.add(g); frame.add(hinge); return hinge; });
  // from the seat: the body's own walls round the driver, over the same buffers, without its house and its low cabin (the seat
  // has a cockpit of its own); drawn RAISE lower, so the bonnet and the doors stand to the eye as they do to the driver up there
  let seat: T.Group | null = null, floor: T.Mesh | null = null; const twins: T.ShaderMaterial[] = [], wetHead = new T.Color();
  if (drive) {
    seat = new T.Group(); seat.name = 'monarch-from-seat'; seat.position.y = -RAISE;
    const pod = (p: V3) => p.y > 1.13 && Math.abs(p.x) > (p.y > 1.165 ? .926 : .9) && p.z < -.52 && p.z > -.8, outer = (p: V3) => p.y < 1.2 && (Math.abs(p.x) > .93 || p.y < .42 || p.z < -1.24 || p.z > 2.12);
    const show = (m: T.Mesh | undefined, at: T.Object3D, keep: (p: V3) => boolean) => { if (!m) return; const o = new T.Mesh(part(m, keep), m.material); o.name = m.name; o.castShadow = m.castShadow; o.receiveShadow = m.receiveShadow; if (m.name === 'paint') { o.onBeforeRender = () => { FROM_SEAT.value = 1; }; o.onAfterRender = () => { FROM_SEAT.value = 0; }; } at.add(o); };
    show(built.paint, seat, (p) => p.y < 1.25); show(built.trim, seat, (p) => outer(p) || pod(p));
    // (what the glass's foot stands on: a dark shelf from the bonnet's edge in under the dash's)
    let shelf: T.Mesh;
    { const w = new Kit(), rows = Array.from({ length: 11 }, (_, i) => { const z = -1.23 + .36 * i / 10; return Array.from({ length: 21 }, (_q, j) => v(-.86 + 1.72 * j / 20, 1.168 - .03 * sstep(-1.2, -.95, z), z)); }); tone(w, 'matt', facing(gridGeo(rows), v(0, 1, 0))); shelf = w.build(mats, seat).trim; }
    // (and a floor, just under the cockpit's own quilted one (preview/cockpit-monarch.ts FLOOR, .2) and on past it: the hull it is drawn from is under the road at this height, so the road showed through. It stays while the rest slides)
    { const w = new Kit(); w.ao = () => .35; tone(w, 'matt', new T.PlaneGeometry(1.72, 3).rotateX(-Math.PI / 2), new T.Matrix4().makeTranslation(0, .185 + RAISE, .42)); floor = w.build(mats, seat).trim; floor.name = 'monarch-floor'; }
    // (both face the driver as far as light goes: flat to the sky, the Retro sun drew a hard white pool on them)
    for (const m of [shelf, floor]) { const n = m.geometry.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 0, 1); }
    const lf = new T.Group(); hinges[0].traverse((o) => { if ((o as T.Mesh).isMesh && (o.name === 'paint' || o.name === 'trim')) show(o as T.Mesh, lf, (p) => p.y < 1.172 || (o.name === 'trim' && pod(p))); }); seat.userData.leaf = lf;
    // in the wet street's mirror (halo.ts): the body a dim violet under its lamps, drawn in that pass only
    const twin = (m: T.Mesh | undefined, c: T.Color | null) => { if (!m) return; const mat = mirrorMaterial(c); twins.push(mat); const o = new T.Mesh(m.geometry, mat); o.name = 'monarch-mirror'; o.layers.set(MIRROR_LAYER); o.userData.noAO = o.userData.retroSkip = o.userData.retroNoCast = true; m.parent!.add(o); };
    twin(built.paint, null); twin(built.head, wetHead); twin(built.tail, own.tail.color); twin(built.lift, own.lift.color); twin(hinges[0].getObjectByName('paint') as T.Mesh | undefined, null);
  }
  const poolM = poolMaterial(), ground = new T.Group(); ground.name = 'monarch-ground';
  const pool = new T.Mesh(new T.PlaneGeometry(5.6, 8.4).rotateX(-Math.PI / 2), poolM); pool.position.y = .012; pool.name = 'monarch-pool'; pool.renderOrder = 2; pool.userData.noAO = pool.userData.flat = pool.userData.retroNoCast = true; ground.add(pool);
  if (!drive) group.add(ground);
  let up = parked ? 0 : 1, brake = false, breath = 1, q = parked ? 0 : 1, drop = 0;
  const L = Object.fromEntries(Object.entries(LEVELS[parked ? 'off' : 'low']).map(([n, c]) => [n, c.clone()])) as typeof LEVELS['off'];
  const paint = () => {
    own.head.color.copy(L.head); wetHead.setRGB(.6, 1.35, 1.9).multiplyScalar(Math.min(1, L.head.g / LEVELS.low.head.g)); own.warm.color.copy(L.warm).multiplyScalar(breath);
    own.tail.color.copy(brake ? LAMP.brakeTail : L.tail); own.brake.color.copy(brake ? LAMP.brake : L.tail).multiplyScalar(brake ? 1 : .75 + .25 * (1 - q));
    own.sig.color.copy(LAMP.amber); own.reverse.color.copy(LAMP.reverse); own.lift.color.copy(LAMP.lift).multiplyScalar(.012 + .988 * up * (.94 + .06 * breath)); poolM.uniforms.k.value = up; poolM.uniforms.gap.value = HOVER.keel + HOVER.parked * (1 - up);
  };
  const door = driverDoor(ground, () => frame.position.y + drop, hinges[0], leaf[-1], poolM, (a) => { if (seat) { const u = RAISE * sstep(.15, 1, a); seat.position.y = u - RAISE; floor!.position.y = -u; } });
  if (seat) door.follow(seat.userData.leaf as T.Group, seat);
  const me = {
    group, door, steering, frame, ground, seat,
    doors(a: number) { hinges.forEach((h, i) => doorPose(h, a, i === 0)); },
    /** the switched lamps. `elapsed` (ms) drives the cabin's slow breath; without it, it holds */
    lamps(on: boolean, blink: number, rev: boolean, elapsed = Infinity) { if (parked) return; brake = on; breath = Number.isFinite(elapsed) ? .88 + .12 * Math.sin(elapsed / 1000 * Math.PI * 2 / 6) : 1; built.reverse.visible = rev; built.sigL.visible = blink < 0; built.sigR.visible = blink > 0; paint(); },
    /** off (parked and locked), parked (someone is in it), low, high */
    light(l: Level) { for (const n of Object.keys(L) as (keyof typeof L)[]) L[n].copy(LEVELS[l][n]); q = l === 'off' || l === 'parked' ? 0 : 1; paint(); },
    /** the same, blended, for the drive: `run` 0 someone sits in it parked .. 1 driving, `night` 0 day .. 1 the lamps at full, `gone` 0 .. 1 locked and dark */
    glow(run: number, night: number, gone: number) { for (const n of Object.keys(L) as (keyof typeof L)[]) L[n].copy(LEVELS.low[n]).lerp(LEVELS.high[n], night).lerp(LEVELS.parked[n], 1 - run).lerp(LEVELS.off[n], gone); q = run * (1 - gone); paint(); },
    /** the road under it: how wet, and the mist's clock (s; still: the same number every frame) */
    road(wet: number, t: number) { poolM.uniforms.wet.value = wet; poolM.uniforms.t.value = t; },
    /** 0 settled on its pads .. 1 floating. move false: the light alone (the caller moves the car itself) */
    float(a: number, move = true, bob = 0) { up = clamp(a, 0, 1); const y = HOVER.parked * (1 - up); drop = move ? 0 : y; frame.position.y = (move ? y : 0) + bob; paint(); },
    dispose() { for (const m of [...Object.values(own), ...twins]) m.dispose(); poolM.dispose(); seat?.removeFromParent(); pool.geometry.dispose(); ground.removeFromParent(); },
  };
  me.float(up); return me;
}
export type Monarch = ReturnType<typeof buildMonarch>;

/** the driver's leaf as the door system's CarDoor (as halo.ts's): Get out, Drive on, the bay's limit and the clipping checks
 *  read it. Its points are in the car's frame, the body's present height counted in */
function driverDoor(ground: T.Group, height: () => number, hinge: T.Group, leaf: Kit, road: T.ShaderMaterial, moved: (a: number) => void): CarDoor & { partner: CarDoor | null } {
  const pivot = hinge.position.clone(), pose = new T.Object3D(), followers: T.Object3D[] = [];
  const body = (p: V3, a: number) => { pose.position.copy(pivot); doorPose(pose, a, true); pose.updateMatrix(); return p.clone().sub(pivot).applyMatrix4(pose.matrix); };
  const at = (p: V3, a: number) => { const q = body(p, a); q.y += height(); return q; };
  let pts: { panel: V3[]; mirror: V3[] } | null = null;
  const samples = () => {
    if (pts) return pts;
    const seen = new Set<string>(), out = { panel: [] as V3[], mirror: [] as V3[] };
    for (const g of leaf.geometries()) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const q = new T.Vector3().fromBufferAttribute(p, i), key = q.toArray().map((x) => Math.round(x * 90)).join(); if (seen.has(key)) continue; seen.add(key); (q.y > 1.18 && q.x < -.93 && q.z < -.5 ? out.mirror : out.panel).push(q); } }
    return pts = out;
  };
  let amount = 0;
  const corner = v(-1.0, .53, .49);
  let stones: ReturnType<typeof stepGround> | null = null;
  const d: CarDoor & { partner: CarDoor | null } = {
    /** the donor's own door on the donor's body, which only the seat sees (PlayerCar): it moves with this one */
    partner: null,
    kind: 'swing', group: hinge.parent as T.Group, hinge, pivot, limit: 1, mirror: true,
    get amount() { return amount; },
    set(a: number) {
      a = clamp(a, 0, 1) * d.limit; if (a === amount) return;
      amount = a; doorPose(hinge, a, true); moved(a); for (const f of followers) doorPose(f, a, true); d.partner?.set(a);
    },
    lighten(k: number) {
      stones?.show(k); d.partner?.lighten(k);
      road.uniforms.shade.value = 1 - (1 - STEP_PATCH) * k;
    },
    ground() { if (!stones) { stones = stepGround(); ground.add(stones.group); } },
    state() { const p = body(corner, amount); return { kind: 'swing', amount: +(amount / (d.limit || 1)).toFixed(4), limit: +d.limit.toFixed(3), degrees: +(OPEN * amount * 180 / Math.PI).toFixed(2), rise: +(p.y - corner.y).toFixed(3), out: +(-p.x - Math.max(0, bodySide(p.z, clamp(p.y, .4, 1.05)))).toFixed(3), shown: amount > 1e-4, mirror: true }; },
    pointsAt(a) { return samples().panel.filter((_p, i) => i % 6 === 0).map((p) => at(p, a)); },
    surfaceAt(a) { return samples().panel.map((p) => at(p, a)); },
    denseAt(a) { return samples().panel.map((p) => at(p, a)); },
    mirrorAt(a) { return samples().mirror.map((p) => at(p, a)); },
    followCheck() { return d.partner?.followCheck() ?? { cut: 0, samples: 0, inside: 0, ahead: 0, where: [] }; },
    follow(obj, parent) { const f = new T.Group(); f.name = 'door-follow'; f.position.copy(pivot); obj.position.copy(pivot).negate(); f.add(obj); parent.add(f); followers.push(f); doorPose(f, amount, true); },
    /** the leaf against the body it belongs to (the donor's numbers in preview/car-doors.ts don't describe this one) */
    clearance() {
      const s = samples(), rest = [...s.panel, ...s.mirror], where: string[] = []; let inside = 0, mirrorInside = 0, roofMin = Infinity;
      for (let i = 1; i <= 20; i++) rest.forEach((r, n) => {
        const a = i / 20, p = body(r, a); if (p.distanceTo(r) < .02) return;
        const x = -p.x, side = p.y < 1.17 ? bodySide(p.z, p.y) : -1, can = canY(p.x, p.z), own = p.z > -.98 && p.z < .56 && x > .5 && p.y > .49;
        if (can > 0 && !own) roofMin = Math.min(roofMin, p.y - can);
        const under = p.y > bodyUnder(x, p.z) && ((p.y < 1.15 && x < side - .008) || (p.y > 1.172 && p.y < can - .02));
        if (!own && under) { inside++; if (n >= s.panel.length) mirrorInside++; if (where.length < 8) where.push(`${a} ${p.toArray().map((q) => q.toFixed(3)).join()} from ${r.toArray().map((q) => q.toFixed(3)).join()}`); }
      });
      return { inside, mirrorInside, where, roofClear: roofMin === Infinity ? null : +roofMin.toFixed(3), mirrorCarried: true, mirrorHits: 0, fixedMirrorHits: 0, samples: rest.length };
    },
    dispose() { d.lighten(0); stones?.dispose(); stones?.group.removeFromParent(); stones = null; d.partner?.dispose(); d.partner = null; for (const f of followers) { const o = f.children[0]; if (o) { o.position.set(0, 0, 0); f.parent?.add(o); } f.removeFromParent(); } followers.length = 0; amount = 0; doorPose(hinge, 0, true); },
  };
  return d;
}
