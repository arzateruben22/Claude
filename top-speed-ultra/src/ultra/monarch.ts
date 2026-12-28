import * as T from 'three';
import { Kit, clamp, sstep, type V3 } from '../preview/car-kit';
import { buildShell, canY, DONOR, HOVER, MONARCH, PLATE, RAISE, ROOM, SEAT, SIDES } from './monarch-body';
import { buildCabin, doorCard, wheel, WHEEL } from './monarch-cabin';
import { LAMP, LEVELS, monarchMats, poolMaterial, type Level } from './monarch-mats';
export { DONOR, HOVER, MONARCH, RAISE, ROOM, SEAT }; export type { Level };
const shade = (p: V3, n: V3) => { let a = .6 + .4 * sstep(.15, .55, p.y); a *= 1 - .25 * sstep(-.2, -.8, n.y); return clamp(a, .15, 1); };
const cabinShade = (p: V3, n: V3) => (p.y < canY(p.x, p.z) - .02 && p.y > .5 && Math.abs(p.x) < .9 ? .4 + .6 * sstep(.55, 1.2, p.y) : shade(p, n));
export function buildMonarch(high: boolean, drive = false, parked = false) {
  const M = monarchMats(high), group = new T.Group(), frame = new T.Group(); group.name = MONARCH; frame.name = 'monarch-frame'; group.add(frame);
  group.userData.ownGround = true; group.userData.plateAt = [PLATE.y, PLATE.z + .0015, PLATE.tilt];
  const sh = buildShell(high); for (const s of SIDES) doorCard(s, sh, high);
  const k = new Kit(); k.ao = cabinShade; sh.body.pour(k); buildCabin(k, high); wheel(k, high, WHEEL()); for (const s of SIDES) sh.leaf[s].pour(k); void drive;
  const own = Object.fromEntries(Object.entries(M.lights).map(([n, m]) => [n, m.clone()])) as Record<keyof typeof M.lights, T.MeshBasicMaterial>;
  const mats: Record<string, T.Material> = { paint: M.paint, trim: M.trim, print: M.print, glass: M.glass, ...own, sigL: own.sig, sigR: own.sig };
  const built = k.build(mats, frame, { shadow: (id) => id === 'paint' || id === 'trim' });
  for (const n of ['sigL', 'sigR', 'reverse']) built[n].visible = false;
  const poolM = poolMaterial(), pool = new T.Mesh(new T.PlaneGeometry(5.4, 8.2).rotateX(-Math.PI / 2), poolM); pool.position.y = .012; pool.name = 'monarch-pool'; pool.renderOrder = 2; group.add(pool);
  let up = parked ? 0 : 1;
  const L = Object.fromEntries(Object.entries(LEVELS[parked ? 'off' : 'low']).map(([n, c]) => [n, c.clone()])) as typeof LEVELS['off'];
  const paint = () => { own.head.color.copy(L.head); own.tail.color.copy(L.tail); own.warm.color.copy(L.warm); own.brake.color.copy(L.tail); own.sig.color.copy(LAMP.amber); own.reverse.color.copy(LAMP.reverse); own.lift.color.copy(LAMP.lift).multiplyScalar(.012 + .988 * up); poolM.uniforms.k.value = up; poolM.uniforms.gap.value = HOVER.keel + HOVER.parked * (1 - up); };
  const me = { group, frame, light(l: Level) { for (const n of Object.keys(L) as (keyof typeof L)[]) L[n].copy(LEVELS[l][n]); paint(); }, float(a: number) { up = clamp(a, 0, 1); frame.position.y = HOVER.parked * (1 - up); paint(); }, dispose() {} };
  me.float(up); return me;
}
