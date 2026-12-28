// The OC Halo's cabin as seen from outside (through the glass, and with the door open): the quiet white room of the
// brief's cockpit table in its low version. Cream seats with stitched ribs, two small seats behind and a shelf under the
// glass, a plain pale dash with one line of light from door to door, the open yoke, the clear pane. The driver's own
// cockpit is preview/cockpit-halo.ts; both stand where halo-body.ts ROOM has them.
import * as T from 'three';
import { Kit, clamp, mat, tubeGeo, type V3 } from '../preview/car-kit';
import { WHEEL_AT, WHEEL_TILT } from '../preview/spec';
import { facing, gridGeo, moved, two } from './surf';
import { gripAt, gripR, YOKE as YOKE_ARC } from './halo-parts';
import { bodySide, bodyTop, canX, canY, cardIn, cell as c, full, lin, pipe, rbox, ROOM, SIDES, sm, v, type Shell } from './halo-body';

const SX = .37;

function seat(k: Kit, x: number, at: V3, size: number, high: boolean, low = false) {
  // the middle's profile, cushion front over the hip and up the back to the headrest (y, z from the hip), and its width
  const mid: [number, number][] = [[-.05, -.42], [.0, -.415], [.025, -.36], [.012, -.2], [-.002, -.06], [.01, .03], [.075, .085], [.2, .125], [.34, .165], [.46, .196], [.545, .212], [.6, .214], [.66, .222], [.72, .242], [.745, .27]].slice(0, low ? 12 : 15) as [number, number][];
  const wid = [.215, .24, .25, .252, .248, .238, .24, .25, .25, .236, .205, .162, .15, .145, .11];
  const nu = high ? (low ? 26 : 46) : low ? 11 : 17, nv = high ? (low ? 26 : 34) : low ? 6 : 10, pt = (y: number, z: number, dx: number) => v(x + dx * size, at.y + y * size, at.z + z * size);
  const get = (t: number): [number, number, number] => { const s = t * (mid.length - 1), i = Math.min(mid.length - 2, Math.floor(s)), f = s - i, a = Math.max(0, i - 1), b = Math.min(mid.length - 1, i + 2), h = (p: number, q: number, r: number, w: number) => q + .5 * f * (r - p + f * (2 * p - 5 * q + 4 * r - w + f * (3 * (q - r) + w - p))); return [h(mid[a][0], mid[i][0], mid[i + 1][0], mid[b][0]), h(mid[a][1], mid[i][1], mid[i + 1][1], mid[b][1]), h(wid[a], wid[i], wid[i + 1], wid[b])]; };
  const inner = .6;
  const form = (ribbed: boolean) => lin(nu).map((t) => {
    const [y, z, w] = get(t), a = get(Math.max(0, t - .02)), b = get(Math.min(1, t + .02)), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ny = (b[1] - a[1]) / l, nz = -(b[0] - a[0]) / l, body = clamp(1 - Math.abs(t - .42) / .44, 0, 1);
    return lin(nv).map((q) => {
      const u = 2 * q - 1, e = Math.abs(u), wing = .075 * body ** .6 + .014, up = wing * sm(inner - .05, .88, e) * (1 - 1.1 * clamp((e - .86) / .14, 0, 1) ** 2);
      // stitched ribs running up the seat: soft rolls with a tight valley between them
      const rib = ribbed && e < inner && t > .05 && t < .77 ? .0105 * Math.sqrt(Math.abs(Math.sin((u / inner * 3.5 + .5) * Math.PI))) * sm(.05, .11, t) * sm(.77, .7, t) : 0;
      return pt(y + ny * (up + rib), z + nz * (up + rib), u * w);
    });
  }), rows = form(true);
  c(k, 'cream', facing(gridGeo(rows), v(0, 1, -1)));
  // (the back is one smooth shell: with the ribs' shape in it, it looked like a crumpled sheet from behind)
  const back = form(false).slice(Math.floor(nu * .32)).map((r) => r.map((p, j) => { const e = Math.abs(2 * j / nv - 1); return v(x + (p.x - x) * 1.02, p.y, p.z + (.05 + .055 * (1 - e ** 3)) * size); }));
  c(k, 'pale', facing(gridGeo(back), v(0, 0, 1)));
  for (const j of [0, nv]) { const e = rows.map((r) => r[j]); c(k, 'creamDark', tubeGeo(e, () => .0065, high ? 5 : 3)); const b = back.map((r) => r[j]), f = rows.slice(Math.floor(nu * .32)).map((r) => r[j]); c(k, 'cream', two(gridGeo([f, b]))); }
  { const f = rows[nu], b = back[back.length - 1]; c(k, 'cream', two(gridGeo([f, b]))); }
  // the seams across: under the shoulders and at the hip
  if (high) for (const t of [.775, .33, .06]) { const r = rows[Math.round(nu * t)].filter((_p, j) => Math.abs(2 * j / nv - 1) < inner + .02).map((p) => p.clone().add(v(0, .002, -.003))); c(k, 'creamDark', tubeGeo(r, () => .0024, 5)); }
  if (high) for (const s of SIDES) { const j = Math.round(nv * (1 + s * inner) / 2), r = rows.slice(Math.round(nu * .06), Math.round(nu * .78)).map((q) => q[j].clone().add(v(0, .002, -.002))); c(k, 'creamDark', tubeGeo(r, () => .0024, 5)); }
  c(k, 'pale', rbox(.44 * size, .12 * size, .42 * size, .04), mat(x, at.y - .085 * size, at.z - .2 * size));
  if (!low) for (const s of SIDES) c(k, 'alu', rbox(.02, .022, .5, .006, 1), mat(x + s * .19, ROOM.floor + .012, at.z - .17));
}
/** the yoke in its own frame (its hub at the origin, its face toward the driver): the cockpit's own (halo-parts.ts), so the
 *  fists close on its grips from outside too: two grips, each ending upward in a metal rest for the thumb, one wing between */
export function yoke(k: Kit, high: boolean, m: T.Matrix4) {
  const put = (g: T.BufferGeometry) => g.applyMatrix4(m), H = YOKE_ARC.hold[1];
  const part = (cl: 'white' | 'alu', s: number, a0: number, a1: number, n: number, grow = 0) => { const as = lin(n).map((t) => a0 + (a1 - a0) * t); c(k, cl, put(tubeGeo(as.map((a) => { const p = gripAt(a); p.x *= s; return p; }), (i) => gripR(as[i]) + grow, high ? 14 : 7, { up: v(0, 0, 1) }))); };
  for (const s of SIDES) {
    part('white', s, -.6, H, high ? 30 : 12); part('alu', s, H - .012, YOKE_ARC.to, high ? 14 : 6, .0002); part('alu', s, YOKE_ARC.from, -.588, high ? 8 : 4, .0002);
    // the wing's arm in to the hub
    const e = gripAt(YOKE_ARC.wing); c(k, 'white', put(pipe([[s * (e.x - .002), e.y, 0], [s * .12, -.016, -.004], [s * .06, -.008, -.006], [0, -.006, -.006]], (t) => .008 + .003 * t, high ? 20 : 6, high ? 12 : 6, (t) => .019 - .003 * Math.sin(Math.PI * t) + .008 * t, v(0, 0, 1))));
  }
  c(k, 'pale', put(new T.CylinderGeometry(.026, .036, .2, high ? 20 : 8).rotateX(Math.PI / 2).translate(0, -.012, -.12)));
}
export const YOKE = () => mat(WHEEL_AT.x, WHEEL_AT.y, WHEEL_AT.z, WHEEL_TILT);

export function buildCabin(k: Kit, high: boolean) {
  const R = ROOM, D = R.dash;
  for (const s of SIDES) { seat(k, s * SX, v(0, .42, .1), 1, high); seat(k, s * .29, v(0, .5, .94), .74, high, true); }
  // the tub, closed: floor, sills, the sides behind the doors, the bulkheads
  c(k, 'floor', rbox(1.56, .02, 2.2, .008, 1), mat(0, R.floor - .01, .02));
  for (const s of SIDES) {
    c(k, 'white', rbox(.1, .115, 1.5, .03), mat(s * .85, R.floor + .03, -.2)); c(k, high ? 'sill' : 'alu', rbox(.05, .004, .9, .0015, 1), mat(s * .858, R.floor + .089, -.2));
    const wall = (z0: number, z1: number, n: number, x: (z: number) => number) => two(gridGeo(lin(n).map((t) => { const z = z0 + (z1 - z0) * t; return lin(3).map((q) => { const y = R.floor - .02 + (bodyTop(x(z), z) - .02 - R.floor) * q; return v(s * (x(z) + .03 * Math.sin(Math.PI * q)), y, z); }); })));
    c(k, 'pale', wall(.53, 1.4, high ? 12 : 4, (z) => Math.min(.83, canX(.86, z) - .005)));
    c(k, 'pale', wall(-1.05, -.63, high ? 6 : 2, () => .79));
  }
  // the shelf under the back glass, pale, with one bare metal strip across it; the wall behind the small seats
  {
    const y = (z: number) => .868 - .02 * (z - 1.2), zs = high ? 12 : 4, w = (z: number) => canX(.88, z) - .012;
    c(k, 'white', facing(gridGeo(lin(zs).map((t) => { const z = 1.2 + .58 * t; return lin(high ? 14 : 6).map((q) => v((2 * q - 1) * w(z), y(z), z)); })), v(0, 1, 0)));
    c(k, 'alu', pipe([[-w(1.23), y(1.23) + .003, 1.23], [0, y(1.23) + .003, 1.21], [w(1.23), y(1.23) + .003, 1.23]], .006, high ? 24 : 6, high ? 6 : 4));
    c(k, 'pale', two(gridGeo([[-1, -.5, 0, .5, 1].map((q) => v(q * w(1.2), y(1.2), 1.2)), [-1, -.5, 0, .5, 1].map((q) => v(q * .8, .3, 1.16))])));
  }
  // the dash: one soft white roll from door to door, the line of light in its face, a bare metal strip under it
  const nx = high ? 40 : 14, np = high ? 16 : 7, X = (t: number) => (2 * t - 1) * .775, bow = (x: number) => .055 * (x / .775) ** 2, zf = (x: number) => D.faceZ + bow(x);
  const prof: [number, number][] = [[.505, -.3], [.508, -.2], [.525, -.09], [.56, -.02], [.61, .016], [.67, .025], [.735, .018], [D.lineY - .006, .004], [D.lineY + .006, .004], [.836, -.004], [D.top - .003, -.03], [D.top, -.08], [D.top - .004, -.2], [D.top - .012, -.33]];
  const pr = lin(np).map((t) => { const s = t * (prof.length - 1), i = Math.min(prof.length - 2, Math.floor(s)), f = s - i; return [prof[i][0] + (prof[i + 1][0] - prof[i][0]) * f, prof[i][1] + (prof[i + 1][1] - prof[i][1]) * f] as [number, number]; });
  const fit = (p: V3) => { p.y = Math.min(p.y, Math.max(.74, canY(p.x, p.z) - .018)); return p; };
  c(k, 'white', facing(gridGeo(lin(nx).map((t) => { const x = X(t); return pr.map(([y, z]) => { const p = v(x, y, zf(x) + z); return p.y > .7 ? fit(p) : p; }); })), v(0, 1, 1)));
  k.add('slow', full(facing(gridGeo(lin(nx).map((t) => { const x = X(t); return [v(x, D.lineY - .0045, zf(x) + .0085), v(x, D.lineY + .0045, zf(x) + .0085)]; })), v(0, 0, 1))));
  c(k, 'alu', tubeGeo(lin(nx).map((t) => { const x = X(t); return v(x, D.lineY - .034, zf(x) + .012); }), () => .0035, high ? 6 : 4));
  // its two ends, closed: a cheek that rolls off the dash's edge and runs on to the pillar's trim (with the door open you look
  // straight at it: it was the open edge of a sheet, and a black hole behind), one seam round it and the line's own end
  for (const sd of SIDES) {
    const x = .775, z0 = zf(x), mid = { y: .7, z: z0 - .16 }, edge = pr.map(([y, z]) => { const p = v(x, y, z0 + z); return p.y > .7 ? fit(p) : p; });
    const at = (o: number, d: number) => edge.map((p) => { const dy = mid.y - p.y, dz = mid.z - p.z, l = Math.hypot(dy, dz); return v(sd * (x + o), p.y + dy / l * d, p.z + dz / l * d); });
    const roll = high ? [[0, 0], [.006, .0015], [.011, .006], [.0135, .013]] : [[0, 0], [.009, .004], [.0135, .013]];
    c(k, 'white', two(gridGeo([...roll.map(([o, d]) => at(o, d)), edge.map((p) => v(sd * (x + .0135), Math.min(p.y, .8) * .5 + .34, -1.0))])));
    if (high) c(k, 'creamDark', tubeGeo(at(.0142, .024).slice(2, -4), () => .0014, 5));
    k.add('slow', full(two(gridGeo([0, .02, .045, .07].map((d) => [-.0045, .0045].map((h) => v(sd * (x + (d ? .0148 : .004)), D.lineY + h, z0 + .006 - d)))))));
  }
  // the footwell, lined: the board under the pedals and the wall over it, up under the dash
  { const y0 = R.floor - .005, rows: [number, number][] = [[y0, -.76], [y0 + .012, -.82], [y0 + .06, -.89], [y0 + .13, -.95], [y0 + .19, -.975], [.56, -.985], [.62, -.985]];
    c(k, 'pale', two(gridGeo(rows.map(([y, z]) => lin(high ? 8 : 3).map((t) => v((2 * t - 1) * .79, y, z)))))); if (high) c(k, 'alu', pipe([[-.7, y0 + .165, -.957], [-.37, y0 + .165, -.957], [-.12, y0 + .165, -.957]], .003, 10, 5)); }
  // from the dash's front down to the glass's foot, so nothing shows behind it
  c(k, 'paleDark', two(gridGeo(lin(high ? 16 : 6).map((t) => { const x = X(t) * .94, z1 = zf(x) - .3; const a = fit(v(x, D.top - .012, z1)), z2 = Math.max(-1.3, z1 - .28), b = v(x, Math.max(.6, Math.min(.84, canY(x, z2) - .03)), z2); return [a, b, v(x, .35, z2 + .03)]; }))));
  // the clear pane that carries the digits, on one thin foot (its edge catches the light)
  { const [x, y, z] = R.pane.at, m = mat(x, y, z, R.pane.tilt); const w = R.pane.w / 2, h = R.pane.h / 2, q = .012; c(k, 'glassEdge', pipe([[-w + q, -h, 0], [0, -h, 0], [w - q, -h, 0], [w, -h + q, 0], [w, h - q, 0], [w - q, h, 0], [0, h, 0], [-w + q, h, 0], [-w, h - q, 0], [-w, -h + q, 0], [-w + q, -h, 0], [0, -h, 0]], .0024, high ? 48 : 18, 4).applyMatrix4(m)); c(k, 'alu', rbox(R.pane.w * .4, .012, .02, .004, 1), mat(x, y - R.pane.h / 2 - .008, z + .012)); }
  // the console: a low white bridge between the seats with one metal strip
  c(k, 'white', rbox(.2, .16, 1.05, .045), mat(0, R.floor + .08, .02)); c(k, 'alu', rbox(.012, .004, .8, .0015, 1), mat(0, R.floor + .1615, .0)); c(k, 'cream', rbox(.18, .05, .3, .022), mat(0, R.floor + .19, .2));
  for (const [x, w] of [[-.45, .05], [-.33, .045]]) c(k, 'alu', rbox(w, .1, .012, .005, 1), mat(x, R.floor + .11, -.86, -.5));
}

/** the inside of a door: its card follows the panel; an armrest, the light line running on from the dash, one pull */
export function doorCard(s: -1 | 1, sh: Shell, high: boolean) {
  const k = sh.leaf[s], p = sh.panel[s]; if (!p) return;
  const inn = cardIn;
  c(k, 'white', facing(moved(p, (q: V3) => v(-s * inn(q.y), q.y < .42 ? .006 : 0, 0))!, v(-s, 0, 0)));
  // the top, from the card's edge out to the glass
  const n = high ? 24 : 8, x = (z: number, y: number, o = 0) => s * (bodySide(z, y, high) - inn(y) - .004 - o), run = (y: (t: number) => number, o: number) => lin(n).map((t) => { const z = -.84 + 1.3 * t; return v(x(z, y(t), o), y(t), z); });
  c(k, 'pale', two(gridGeo(lin(n).map((t) => { const z = -.85 + 1.32 * t, yy = .775; return [v(x(z, yy, -.002), yy, z), v(s * (canX(.84, z) - .012), Math.min(.838, bodyTop(.82, z) - .01), z), v(s * (canX(.84, z) + .012), Math.min(.838, bodyTop(.82, z) - .012), z)]; }))));
  k.add('slow', full(two(gridGeo(lin(n).map((t) => { const z = -.83 + 1.27 * t, y = ROOM.dash.lineY - .06; return [v(x(z, y - .003, .001), y - .003, z), v(x(z, y + .003, .001), y + .003, z)]; })))));
  c(k, 'cream', tubeGeo(run((t) => .585 + .02 * t, .014).slice(Math.floor(n * .2)), (i) => .018 + .012 * Math.sin(Math.PI * i / (n * .8)), high ? 12 : 6, { rb: () => .04, up: v(0, 1, 0) }));
  c(k, 'alu', pipe([[x(-.5, .66, .004), .655, -.5], [x(-.44, .66, .03), .665, -.44], [x(-.36, .66, .03), .667, -.36], [x(-.3, .66, .004), .657, -.3]], .006, high ? 16 : 6, high ? 8 : 4));
}
