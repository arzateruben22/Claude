// OC Halo: a floating coupe, a look on the Vela E (the donor and why: halo-body.ts). Offered, and in the build at all,
// only while its switch is on (rules.ts HALO). The body is halo-body.ts, the cabin seen from outside halo-cabin.ts, the materials halo-mats.ts,
// the surface tools surf.ts. Here: the parts merged into as few draws as they need, the lamps and their levels, the
// float (its height, the wells' glow, the light on the road), and the two doors: long front-hinged coach doors on a hinge
// that leans a little, so the leaf rises as it swings and clears a kerb although the parked car sits four centimetres
// off the ground. A door, not a lifting canopy side: the sill stays low and the whole side is open, so the driver stands
// up beside the seat, and the step's camera, which leaves the seat level and rises after the sill, has nothing over it.
import * as T from 'three';
import { Kit, clamp, sstep, type V3 } from '../preview/car-kit';
import { STEP_PATCH } from '../game/CabinStep';
import type { CarDoor } from '../preview/car-doors';
import { stepGround } from '../preview/step-ground';
import { bodySide, bodyTop, bodyUnder, shellSteps, boxes, canY, DONOR, DOOR_REAR, HALO, HOVER, LIFT, PLATE, ROOM, SEAT, SIDES, v } from './halo-body';
import { buildCabin, doorCard, YOKE, yoke } from './halo-cabin';
import { facing, gridGeo } from './surf';
import { haloMats, LAMP, LEVELS, mirrorMaterial, poolMaterial, tone, type Cell, type Level } from './halo-mats';
import { finish } from '../onfoot/engine/slices';
import { MIRROR_LAYER } from '../game/anaheim/Mirror';

export { DONOR, DOOR_REAR, HALO, HOVER, ROOM, SEAT };
export type { Level };
/** the doors' hinge: on the skin at the front shut line; how far they open and how far the hinge leans */
export const HINGE = { x: .994, y: .5, z: -.888 }, OPEN = 58 * Math.PI / 180, LEAN = 3.5 * Math.PI / 180;
const Q = new T.Quaternion(), AX = new T.Vector3();
/** the door's motion: `a` 0 shut .. 1 open; left: the driver's (-x) side */
export function coachPose(o: T.Object3D, a: number, left: boolean) {
  AX.set((left ? 1 : -1) * Math.sin(LEAN), Math.cos(LEAN), 0);
  o.quaternion.copy(Q.setFromAxisAngle(AX, (left ? -1 : 1) * OPEN * a));
}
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
// what the light can't reach: under the keel and in the wells; the cabin's foot
const shade = (p: V3, n: V3) => {
  let a = .72 + .28 * sstep(.15, .5, p.y);
  a *= 1 - .2 * sstep(-.2, -.8, n.y);
  if (p.y < .4) for (const L of LIFT) { const d = Math.hypot(p.x - L.at.x, p.z - L.at.z); if (d < L.r * 1.02 && p.y > bodyUnder(p.x, p.z) + .02) a *= .55; }
  return clamp(a, .15, 1);
};
/** some of a mesh's triangles, by their middles, over the same buffers (only the index is new) */
function part(m: T.Mesh, keep: (p: V3) => boolean) {
  const g = new T.BufferGeometry(), src = m.geometry, p = src.attributes.position, ix = src.index!.array, out: number[] = [], q = new T.Vector3(), r = new T.Vector3();
  for (const [n, a] of Object.entries(src.attributes)) g.setAttribute(n, a);
  for (let i = 0; i < ix.length; i += 3) { q.set(0, 0, 0); for (let j = 0; j < 3; j++) q.add(r.fromBufferAttribute(p, ix[i + j])); if (keep(q.multiplyScalar(1 / 3))) out.push(ix[i], ix[i + 1], ix[i + 2]); }
  g.setIndex(p.count > 65535 ? new T.Uint32BufferAttribute(out, 1) : new T.Uint16BufferAttribute(out, 1)); g.boundingSphere = src.boundingSphere?.clone() ?? null;
  return g;
}
const cabinShade = (p: V3, n: V3) => (p.y < canY(p.x, p.z) - .012 && Math.abs(p.x) < .84 && p.z > -1.3 && p.z < 1.85 && p.y > .28 ? .45 + .55 * sstep(.28, .9, p.y) : shade(p, n));

/** drive: the drive scene's body (the yoke a part of its own, turned by the driver). parked: the walking pages' (settled
 *  on its skids, every lamp off). Both keep the driver's door a leaf of its own; the showroom's opens both */
export const buildHalo = (high: boolean, drive = false, parked = false) => finish(haloSteps(high, drive, parked));
/** the same with places to leave it (onfoot/engine/slices.ts): the walk's own Halo is built while you drive up in the other */
export function* haloSteps(high: boolean, drive = false, parked = false) {
  const M = haloMats(high), group = new T.Group(), frame = new T.Group(); group.name = HALO; frame.name = 'halo-frame'; group.add(frame);
  group.userData.ownGround = true; group.userData.plateAt = [PLATE.y, PLATE.z + .0015, PLATE.tilt];
  yield;
  const sh = yield* shellSteps(high); for (const s of SIDES) doorCard(s, sh, high);
  const to: Record<string, { cell: Cell } | { key: string }> = high ? {} : { smoke: { key: 'glass' }, tailSlow: { key: 'tail' }, brake: { cell: 'rubyDark' } };
  const k = new Bin(to), leaf = { [-1]: new Bin(to), 1: new Bin(to) } as Record<-1 | 1, Bin>;
  k.ao = cabinShade; yield; sh.body.pour(k); yield; boxes(high); buildCabin(k, high);
  yield; boxes(high);
  for (const s of SIDES) { leaf[s].ao = shade; sh.leaf[s].pour(leaf[s]); }
  if (!drive) yoke(k, high, YOKE());
  const live = drive || parked ? [-1] as const : SIDES;
  if (live.length === 1) leaf[1].pour(k);
  // the white lamps as the wet street mirrors them: ice blue, as bright as they are lit
  const wetRing = new T.Color(), wetHead = new T.Color(), wet = (c: T.Color, of: 'ring' | 'head') => c.setRGB(.6, 1.35, 1.9).multiplyScalar(Math.min(1, L[of].g / LEVELS.low[of].g));
  // (each car's lamps are its own: a parked one beside a driven one, a showroom's)
  const own = Object.fromEntries(Object.entries(M.lights).map(([n, m]) => [n, m.clone()])) as Record<keyof typeof M.lights, T.MeshBasicMaterial>;
  if (parked) for (const m of Object.values(own)) m.userData.parked = true;
  const mats: Record<string, T.Material> = { paint: M.paint, trim: M.trim, print: M.print, glass: M.glass, smoke: M.smoke, ...own, sigL: own.sig, sigR: own.sig };
  const cast = (id: string) => id === 'paint' || id === 'trim', built = yield* k.buildSteps(mats, frame, { shadow: cast });
  for (const n of Object.keys(own).concat('sigL', 'sigR', 'glass', 'smoke')) if (built[n]) built[n].receiveShadow = false;
  for (const n of ['slow', 'head', 'tailSlow', 'brake', 'reverse']) if (built[n]) built[n].renderOrder = 1;
  for (const n of ['sigL', 'sigR', 'reverse']) if (built[n]) built[n].visible = false;
  let steering: T.Group | null = null;
  if (drive) {
    steering = new T.Group(); steering.name = 'halo-yoke'; const h = new T.Group(), wk = new Kit();
    YOKE().decompose(h.position, h.quaternion, h.scale); yoke(wk, high, new T.Matrix4()); wk.build(mats, steering); h.add(steering); frame.add(h);
  }
  const hinges = live.map((s) => {
    const hinge = new T.Group(), g = new T.Group();
    hinge.name = s < 0 ? 'left-coach-door' : 'right-coach-door'; hinge.position.set(s * HINGE.x, HINGE.y, HINGE.z); g.position.copy(hinge.position).negate();
    leaf[s].build(mats, g, { shadow: cast }); hinge.add(g); frame.add(hinge);
    return hinge;
  });
  // The drive's two other views of it (PlayerCar). From the seat: the body's own silver round the driver, its bonnet, fenders,
  // tail and door, over the same buffers, without its glass and its low cabin (the seat has preview/cockpit-halo.ts). It sits on
  // the sprung body, not on the bobbing shell, so the bonnet stays still against the dash.
  let seat: T.Group | null = null; const twins: T.ShaderMaterial[] = [];
  if (drive) {
    seat = new T.Group(); seat.name = 'halo-from-seat';
    const outer = (p: V3) => p.y < .97 && (Math.abs(p.x) > .86 || p.y < .28 || p.z < -1.5 || p.z > 2.08 || (p.z < -.8 && p.y > canY(p.x, p.z) - .004 && p.y < bodyTop(p.x, p.z) + .05));
    const show = (m: T.Mesh | undefined, to: T.Object3D, keep: (p: V3) => boolean) => { if (!m) return; const o = new T.Mesh(part(m, keep), m.material); o.name = m.name; o.castShadow = m.castShadow; o.receiveShadow = m.receiveShadow; to.add(o); };
    // (and both mirrors' own pods: the left one carries the live glass, and swings with the door)
    const pod = (p: V3) => p.y > .86 && Math.abs(p.x) > .862 && p.z < -.52 && p.z > -.8;
    show(built.paint, seat, () => true); show(built.trim, seat, (p) => outer(p) || pod(p));
    // (what the glass's foot stands on: a dark shelf from the bonnet's edge in under the dash's)
    { const w = new Kit(), rows = Array.from({ length: 13 }, (_, i) => { const z = -1.44 + .56 * i / 12; return Array.from({ length: 25 }, (_q, j) => { const x = -.78 + 1.56 * j / 24; return v(x, bodyTop(x, z) - .022 - .024 * sstep(-1.15, -.95, z), z); }); });
      tone(w, 'matt', facing(gridGeo(rows), v(0, 1, 0))); w.build(mats, seat); }
    const lf = new T.Group(); hinges[0].traverse((o) => { if ((o as T.Mesh).isMesh && (o.name === 'paint' || o.name === 'trim')) show(o as T.Mesh, lf, (p) => p.y < .845 || (o.name === 'trim' && pod(p))); });
    seat.userData.leaf = lf;
    // In the wet street's mirror (game/anaheim/Mirror.ts draws the lights of the street turned over about the road, and of the
    // cars their lamps alone): the whole body, a dim blue silver under its bright rings, drawn in that pass only (its white lamps in ice blue: that mirror hardly counts a white light).
    const twin = (m: T.Mesh | undefined, c: T.Color | null) => { if (!m) return; const mat = mirrorMaterial(c); twins.push(mat); const o = new T.Mesh(m.geometry, mat); o.name = 'halo-mirror'; o.layers.set(MIRROR_LAYER); o.userData.noAO = o.userData.retroSkip = o.userData.retroNoCast = true; m.parent!.add(o); };
    twin(built.paint, null); twin(built.ring, wetRing); twin(built.head, wetHead); twin(built.tail, own.tail.color); twin(built.lift, own.lift.color);
    twin(hinges[0].getObjectByName('paint') as T.Mesh | undefined, null);
  }
  // what lies on the road under it, whatever the body does: one sheet with its shadow, the wells' light and their
  // reflection (halo-mats.ts). The drive hangs it on the car's root, beside the sprung body (PlayerCar)
  const poolM = poolMaterial(), ground = new T.Group(); ground.name = 'halo-ground';
  const pool = new T.Mesh(new T.PlaneGeometry(5.4, 8.2).rotateX(-Math.PI / 2), poolM); pool.position.y = .012;
  pool.name = 'halo-pool'; pool.renderOrder = 2; pool.userData.noAO = pool.userData.flat = pool.userData.retroNoCast = true; ground.add(pool);
  if (!drive) group.add(ground);
  let up = parked ? 0 : 1, brake = false, breath = 1, q = parked ? 0 : 1, drop = 0;
  const L = Object.fromEntries(Object.entries(LEVELS[parked ? 'off' : 'low']).map(([n, c]) => [n, c.clone()])) as typeof LEVELS['off'];
  const paint = () => {
    own.ring.color.copy(L.ring); own.head.color.copy(L.head); wet(wetRing, 'ring'); wet(wetHead, 'head'); own.slow.color.copy(L.slow).multiplyScalar(breath); own.tailSlow.color.copy(L.tailSlow).multiplyScalar(breath);
    own.tail.color.copy(brake ? LAMP.brakeTail : L.tail); own.brake.color.copy(brake ? LAMP.brake : q > .5 ? LAMP.brakeOff : LEVELS.off.tail).multiplyScalar(brake ? 1 : .4 + .6 * q);
    own.sig.color.copy(LAMP.amber); own.reverse.color.copy(LAMP.reverse);
    own.lift.color.copy(LAMP.lift).multiplyScalar(.012 + .988 * up); poolM.uniforms.k.value = up; poolM.uniforms.gap.value = HOVER.keel + HOVER.parked * (1 - up);
  };
  const door = driverDoor(ground, () => frame.position.y + drop, hinges[0], leaf[-1], poolM);
  if (seat) { door.follow(seat.userData.leaf as T.Group, seat); }
  const me = {
    group, door, steering, frame, ground, seat,
    doors(a: number) { hinges.forEach((h, i) => coachPose(h, a, i === 0)); },
    /** as the Vespera's: the switched lamps. `elapsed` (ms) drives the slow light behind the panes; without it, it holds */
    lamps(on: boolean, blink: number, rev: boolean, elapsed = Infinity) {
      if (parked) return;
      brake = on; breath = Number.isFinite(elapsed) ? .8 + .2 * Math.sin(elapsed / 1000 * Math.PI * 2 / 5.5) : 1;
      built.reverse.visible = rev; built.sigL.visible = blink < 0; built.sigR.visible = blink > 0; paint();
    },
    /** off (parked and locked), parked (someone is in it), low, high */
    light(l: Level) { for (const n of Object.keys(L) as (keyof typeof L)[]) L[n].copy(LEVELS[l][n]); q = l === 'off' || l === 'parked' ? 0 : 1; paint(); },
    /** the same, blended, for the drive: `run` 0 someone sits in it parked .. 1 driving, `night` 0 day .. 1 the lamps at full, `gone` 0 .. 1 locked and dark */
    glow(run: number, night: number, gone: number) { for (const n of Object.keys(L) as (keyof typeof L)[]) L[n].copy(LEVELS.low[n]).lerp(LEVELS.high[n], night).lerp(LEVELS.parked[n], 1 - run).lerp(LEVELS.off[n], gone); q = run * (1 - gone); paint(); },
    /** the road under it: how wet, and the ripples' clock (s; still: the same number every frame) */
    road(wet: number, t: number) { poolM.uniforms.wet.value = wet; poolM.uniforms.t.value = t; },
    /** 0 settled on its skids .. 1 floating. move false: the light alone (the caller moves the car itself) */
    float(a: number, move = true, bob = 0) { up = clamp(a, 0, 1); const y = HOVER.parked + (HOVER.float - HOVER.parked) * up; drop = move ? 0 : y; frame.position.y = (move ? y : 0) + bob; paint(); },
    dispose() { for (const m of [...Object.values(own), ...twins]) m.dispose(); poolM.dispose(); seat?.removeFromParent(); pool.geometry.dispose(); ground.removeFromParent(); },
  };
  me.float(up);
  return me;
}
export type Halo = ReturnType<typeof buildHalo>;

/** the driver's leaf as the door system's CarDoor: Get out, Drive on, the bay's limit and the clipping checks read it.
 *  Its points are in the car's frame, the body's present height counted in */
function driverDoor(ground: T.Group, height: () => number, hinge: T.Group, leaf: Kit, road: T.ShaderMaterial): CarDoor & { partner: CarDoor | null } {
  const pivot = hinge.position.clone(), pose = new T.Object3D(), followers: T.Object3D[] = [];
  const body = (p: V3, a: number) => { pose.position.copy(pivot); coachPose(pose, a, true); pose.updateMatrix(); return p.clone().sub(pivot).applyMatrix4(pose.matrix); };
  const at = (p: V3, a: number) => { const q = body(p, a); q.y += height(); return q; };
  let pts: { panel: V3[]; mirror: V3[] } | null = null;
  const samples = () => {
    if (pts) return pts;
    const seen = new Set<string>(), out = { panel: [] as V3[], mirror: [] as V3[] };
    for (const g of leaf.geometries()) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const q = new T.Vector3().fromBufferAttribute(p, i), key = q.toArray().map((x) => Math.round(x * 90)).join(); if (seen.has(key)) continue; seen.add(key); (q.y > .84 && q.x < -.865 && q.z < -.5 ? out.mirror : out.panel).push(q); } }
    return pts = out;
  };
  let amount = 0;
  const corner = v(-.98, .4, .49);
  let stones: ReturnType<typeof stepGround> | null = null;
  const d: CarDoor & { partner: CarDoor | null } = {
    /** the donor's own door on the donor's body, which only the seat sees (PlayerCar): it moves with this one */
    partner: null,
    kind: 'swing', group: hinge.parent as T.Group, hinge, pivot, limit: 1, mirror: true,
    get amount() { return amount; },
    set(a: number) {
      a = clamp(a, 0, 1) * d.limit; if (a === amount) return;
      amount = a; coachPose(hinge, a, true); for (const f of followers) coachPose(f, a, true); d.partner?.set(a);
    },
    lighten(k: number, keep = STEP_PATCH) {
      stones?.show(k); d.partner?.lighten(k, keep);
      road.uniforms.shade.value = 1 - (1 - keep) * k;
    },
    ground() { if (!stones) { stones = stepGround(); ground.add(stones.group); } },
    state() { const p = body(corner, amount); return { kind: 'swing', amount: +(amount / (d.limit || 1)).toFixed(4), limit: +d.limit.toFixed(3), degrees: +(OPEN * amount * 180 / Math.PI).toFixed(2), rise: +(p.y - corner.y).toFixed(3), out: +(-p.x - Math.max(0, bodySide(p.z, clamp(p.y, .3, .8)))).toFixed(3), shown: amount > 1e-4, mirror: true }; },
    pointsAt(a) { return samples().panel.filter((_p, i) => i % 6 === 0).map((p) => at(p, a)); },
    surfaceAt(a) { return samples().panel.map((p) => at(p, a)); },
    denseAt(a) { return samples().panel.map((p) => at(p, a)); },
    mirrorAt(a) { return samples().mirror.map((p) => at(p, a)); },
    followCheck() { return d.partner?.followCheck() ?? { cut: 0, samples: 0, inside: 0, ahead: 0, where: [] }; },
    follow(obj, parent) { const f = new T.Group(); f.name = 'door-follow'; f.position.copy(pivot); obj.position.copy(pivot).negate(); f.add(obj); parent.add(f); followers.push(f); coachPose(f, amount, true); },
    /** the leaf against the body it belongs to (the donor's numbers in preview/car-doors.ts don't describe this one) */
    clearance() {
      const s = samples(), rest = [...s.panel, ...s.mirror], where: string[] = []; let inside = 0, mirrorInside = 0, roofMin = Infinity;
      for (let i = 1; i <= 20; i++) rest.forEach((r, n) => {
        const a = i / 20, p = body(r, a); if (p.distanceTo(r) < .02) return;
        const x = -p.x, top = bodyTop(x, p.z), can = canY(p.x, p.z), side = bodySide(p.z, p.y);
        // the doorway itself is the leaf's to move through
        const own = p.z > -.905 && p.z < .56 && x > .5 && p.y > .32;
        if (can > 0 && !own) roofMin = Math.min(roofMin, p.y - can);
        const under = p.y > bodyUnder(x, p.z) && ((p.y < top - .008 && x < side - .008) || p.y < can - .008);
        if (!own && under) { inside++; if (n >= s.panel.length) mirrorInside++; if (where.length < 8) where.push(`${a} ${p.toArray().map((q) => q.toFixed(3)).join()} from ${r.toArray().map((q) => q.toFixed(3)).join()}`); }
      });
      return { inside, mirrorInside, where, roofClear: roofMin === Infinity ? null : +roofMin.toFixed(3), mirrorCarried: true, mirrorHits: 0, fixedMirrorHits: 0, samples: rest.length };
    },
    dispose() { d.lighten(0); stones?.dispose(); stones?.group.removeFromParent(); stones = null; d.partner?.dispose(); d.partner = null; for (const f of followers) { const o = f.children[0]; if (o) { o.position.set(0, 0, 0); f.parent?.add(o); } f.removeFromParent(); } followers.length = 0; amount = 0; coachPose(hinge, 0, true); },
  };
  return d;
}
