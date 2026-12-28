// The OC Vespera's own cockpit: a gentleman's racer from another age (owner, 2026-12-21: "one looks old school with
// widgets and buttons"; owner-refs/briefs/prize-cars-2026-12-21.md). Walnut, oxblood leather, cream dials, chrome.
//
//   buildVesperaCockpit(o): Cockpit    the same shape cockpit.ts returns, so the game asks nothing new of it
//
// It stands in the Tempesta's shell (its glass, pillars, roof, doors' line and driver's frame: the car underneath is the
// Tempesta, and from the seat its bonnet and mirrors are what the driver sees), but every part inside is its own.
// WHAT MOVES, and what it reads (nothing is painted on):
//   speed 0 to 300 mph, revs 0 to 10 (red from 8.5, the engine's redline)   the car's own
//   fuel use      the power being asked of the engine, as a share of all it has
//   oil           the pump's pressure: it follows the revs, a moment behind
//   heat          the pursuit's heat, 0 to 5 (0 when nobody is after you)
//   clock         the game's clock; the drums under it all: the trip, the gear, the next turn (or the temperature), the station
//   radio needle  the station's frequency on the 88 to 108 scale; off, it rests at the left stop
//   switches      lamps, wipers, turn (three ways), TC, ABS, radio: each clicks over with the thing it names
//   wipers        sweep the glass when rain falls (parked with reduced motion)
//   the lever     walks its gate to the gear the box is in
//   the needles   swing round and back at start-up (wake; not with reduced motion)
// COST: all the solid fittings are one mesh (vespera-mats' palette), all that moves another (its corners placed on the
// CPU, only what moved), the dials one, the small windows one, the tell-tales one.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Kit, V3, v3, gridGeo, tubeGeo, latheGeo, extrude, roundRect, mat, clamp, sstep, lerp, between, bakeAO } from './car-kit';
import { bodyFor } from './car-body';
import { shapeFor } from './car-shape';
import { EYE, WHEEL_AT, WHEEL_TILT, RIM_R, THIN_RIM } from './spec';
import { dashReadout, type DashReadout } from './car-dash';
import { windscreenDust, once } from './car-tex';
import { CarMirror } from './car-mirror';
import { wiped } from '../game/render/own-pixels';
import { cabinFill, CABIN_FILL_NIGHT, CABIN_DAY_LEVEL } from './cabin-light';
import { loftX, loftZ, range, splitGrid, reflectMatrix, clean, type Cockpit, type CockpitOptions } from './cockpit';
import { cockpitMats, dialAngle, tone, DASH, DIALS, RADIO_FM, REDLINE, SHEET, WINDOW, type Cell, type DialFace } from '../ultra/vespera-mats';

const TILT = -0.28, SLOPE = Math.tan(-TILT);
/** the dash's walnut face: its z at a height, and a frame on it (x right, y up it, z out of it) */
const faceZ = (y: number) => -0.655 - (y - 0.745) * SLOPE;
const onFace = (x: number, y: number, o = 0, rz = 0) => mat(x, y, faceZ(y), TILT).multiply(mat(0, 0, o, 0, 0, rz));
const rbox = (w: number, h: number, d: number, r: number, seg = 2) => new RoundedBoxGeometry(w, h, d, seg, r);

/** parts that move, in one mesh: each keeps its corners at rest and is placed again only when it has moved */
class Movers {
  private parts: { p: Float32Array; n: Float32Array; at: number }[] = [];
  private geos: THREE.BufferGeometry[] = [];
  private count = 0;
  mesh!: THREE.Mesh;
  add(cells: [Cell, THREE.BufferGeometry][]) {
    const k = new Kit(); for (const [c, g] of cells) tone(k, c, g);
    const g = mergeGeometries(k.geometries(), false)!, p = g.attributes.position.array as Float32Array, n = g.attributes.normal.array as Float32Array;
    this.parts.push({ p: p.slice(), n: n.slice(), at: this.count }); this.count += p.length / 3; this.geos.push(g);
    return this.parts.length - 1;
  }
  build(m: THREE.Material) {
    const g = bakeAO(mergeGeometries(this.geos, false)!, null); this.geos = [];
    for (const k of ['position', 'normal']) (g.attributes[k] as THREE.BufferAttribute).setUsage(THREE.DynamicDrawUsage);
    this.mesh = new THREE.Mesh(g, m); this.mesh.name = 'movers'; this.mesh.frustumCulled = false; this.mesh.receiveShadow = true;
    return this.mesh;
  }
  private v = new THREE.Vector3();
  private nm = new THREE.Matrix3();
  private touch() { const a = this.mesh.geometry.attributes; a.position.needsUpdate = true; a.normal.needsUpdate = true; }
  set(i: number, m: THREE.Matrix4) {
    const { p, n, at } = this.parts[i], P = this.mesh.geometry.attributes.position.array as Float32Array, N = this.mesh.geometry.attributes.normal.array as Float32Array, v = this.v; this.nm.setFromMatrix4(m);
    for (let j = 0; j < p.length; j += 3) { v.set(p[j], p[j + 1], p[j + 2]).applyMatrix4(m).toArray(P, at * 3 + j); v.set(n[j], n[j + 1], n[j + 2]).applyMatrix3(this.nm).toArray(N, at * 3 + j); }
    this.touch();
  }
  /** a part's corners each through a function (the wipers, which lie along the glass) */
  bent(i: number, f: (v: V3) => void) {
    const { p } = this.parts[i], o = new Float32Array(p.length), v = this.v;
    for (let j = 0; j < p.length; j += 3) { v.set(p[j], p[j + 1], p[j + 2]); f(v); v.toArray(o, j); }
    return o;
  }
  /** a part between two such poses */
  blend(i: number, a: Float32Array, b: Float32Array, k: number) {
    const P = this.mesh.geometry.attributes.position.array as Float32Array, at = this.parts[i].at * 3;
    for (let j = 0; j < a.length; j++) P[at + j] = a[j] + (b[j] - a[j]) * k;
    this.touch();
  }
}

type Switch = 'LAMPS' | 'WIPERS' | 'TURN' | 'TC' | 'ABS' | 'RADIO';
const SWITCHES: Switch[] = ['LAMPS', 'WIPERS', 'TURN', 'TC', 'ABS', 'RADIO'];
// the tell-tales between the two big dials: where (from the driver's middle, on the face), dark and lit
const JEWELS = {
  left: [-0.0085, 0.807, 0x06200c, 0x3dff74], right: [0.0085, 0.807, 0x06200c, 0x3dff74],
  lamps: [-0.0085, 0.786, 0x06122c, 0x4aa0ff], redline: [0.0085, 0.786, 0x2a0505, 0xff3a22],
  tc: [-0.0085, 0.765, 0x2a1602, 0xffa81e], abs: [0.0085, 0.765, 0x2a1602, 0xffa81e],
} as const;
type Jewel = keyof typeof JEWELS;
// the gate: reverse and first, then two and two; each gear's column and row (row -1 away from the driver)
const SLOT: Record<string, [number, number]> = { R: [0, -1], 1: [0, 1], 2: [1, -1], 3: [1, 1], 4: [2, -1], 5: [2, 1], 6: [3, -1], 7: [3, 1] };
const COL = 0.0165, ROW = 0.0195, GATE_TILT = 0.42;
const SWEEP = 1.5;                                    // seconds of the start-up swing
const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));

export function buildVesperaCockpit(o: CockpitOptions = {}): Cockpit {
  const high = (o.quality ?? 'high') === 'high', id = o.car ?? 'rossini-corsa', P = shapeFor(id), B = bodyFor(id), D = P.cabinW, live = (o.mirrors ?? 'env') === 'live';
  const { body, wsPoint, wsXZ, WS, sgPoint, SG, MIRROR, mirrorGlassPlacement } = B, DX = WHEEL_AT.x;
  const group = new THREE.Group(); group.name = 'cockpit';
  const kit = new Kit(), dk = new Kit(), wk = new Kit(), ghost: THREE.BufferGeometry[] = [];
  const { m: own, win } = cockpitMats(high), mats: Record<string, THREE.Material> = { ...own };
  mats.dust = once('m.dust', () => new THREE.MeshBasicMaterial({ map: windscreenDust(1024, 512, 1.53, 1.05, [[0.705, 0.0], [1.365, 0.0]], 0.58), color: 0x6e665e, transparent: true, opacity: 0.13, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  const c = (cell: Cell, g: THREE.BufferGeometry, m?: THREE.Matrix4 | null, k = kit) => tone(k, cell, g, m);
  const seg = (hi: number, lo: number) => (high ? hi : lo);
  // a printed face or window: a plane (or a disc) showing one cell of its sheet
  const cell = (key: 'print' | 'live', g: THREE.BufferGeometry, [u0, v0, u1, v1]: readonly number[], m: THREE.Matrix4, k = kit) => {
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + (u1 - u0) * uv.getX(i), 1 - v1 + (v1 - v0) * uv.getY(i));
    k.add(key, g, m);
  };
  // the light the cabin's corners lose: low down, under the dash, the roof lit by bounce alone; the dash's face stands in the open
  kit.ao = dk.ao = (p, n) => {
    let a = 0.34 + 0.66 * sstep(0.18, 1.0, p.y);
    if (n.y > 0.4) a += 0.14 * n.y;
    if (p.z < -0.6 && p.z > -0.72 && p.y > 0.57 && p.y < 0.9 && n.z > 0.3) a = Math.max(a, 0.86);
    else if (p.z < -0.6 && p.y < 0.6) a *= 0.55;
    if (n.y < -0.5 && p.y > 1.0) a = 0.6;
    if (p.y < 0.3) a *= 0.75;
    return clamp(a, 0.15, 1);
  };
  wk.ao = (p) => clamp(0.88 + p.z * 4, 0.6, 1);

  // ---------------------------------------------------------------- the shell: windscreen, frit, dust (cockpit.ts's own rows)
  const NS = seg(30, 18), NT = seg(18, 10), wsLen = wsPoint(0, 0).distanceTo(wsPoint(0, 1)), wsT = (i: number) => (i === 1 ? Math.min(1 / NT, 0.025 / wsLen) : i / NT);
  const screen = (off: number) => {
    const g = gridGeo(range(0, NT, NT).map((i) => range(-1, 1, NS).map((s) => wsPoint(s, wsT(i), off))), { flip: true }), uv = g.attributes.uv;
    for (let i = 0; i <= NT; i++) for (let j = 0; j <= NS; j++) uv.setXY(i * (NS + 1) + j, j / NS, wsT(i));
    return g;
  };
  {
    const [clear, frit] = splitGrid(screen(-0.006), NT + 1, NS + 1, (i, j) => i === 0 || j === 0 || i === NT - 1 || j === NS - 1 || (i >= NT - 3 && Math.abs(j - NS / 2 - 1) <= 1));
    kit.add('glass', clear); kit.add('frit', frit); kit.add('dust', screen(-0.0075));
  }

  // ---------------------------------------------------------------- the dash: a leather roll over a flat walnut face
  const xs = range(-(D - 0.001), D - 0.001, seg(48, 26));
  const glassBase = (x: number): [number, number] => { const s = clamp(x / WS.xb, -1, 1), zb = wsXZ(s, 0)[1] + 0.012; return [zb, body.top(zb, Math.min(Math.abs(x), WS.xb - 0.005)) - 0.016]; };
  const topP = (x: number): [number, number][] => { const [zb, yb] = glassBase(x); return [[zb, yb], [zb + 0.06, Math.min(yb + 0.006, 0.85)], [-0.93, 0.855], [-0.81, 0.861], [-0.74, 0.862], [-0.702, 0.861], [-0.687, 0.8565], [-0.678, 0.848], [-0.676, 0.838], [-0.68, 0.83]]; };
  const Y0 = 0.574, LOWER: [number, number][] = [[faceZ(Y0) + 0.006, Y0 + 0.002], [faceZ(Y0) + 0.012, Y0 - 0.012], [-0.605, 0.54], [-0.64, 0.5], [-0.76, 0.45], [-0.96, 0.41]];
  const top = loftX(xs, topP, true); kit.add('dash', top); ghost.push(top);
  kit.add('walnut', loftX(xs, () => [[faceZ(0.836), 0.836], [faceZ(0.7), 0.7], [faceZ(Y0), Y0]], true), null, 0.42);
  kit.add('ox', loftX(xs, () => LOWER, true), null, 0.12);
  for (const sd of [-1, 1]) {
    const x = sd * (D - 0.001), sh = new THREE.Shape([...topP(x), [faceZ(Y0), Y0] as [number, number], ...LOWER.slice(1)].map(([z, y]) => new THREE.Vector2(z, y))), cap = new THREE.ShapeGeometry(sh, 1);
    cap.rotateY(-Math.PI / 2); cap.translate(x, 0, 0); kit.add('ox', cap, null, 0.12);
  }
  // the chrome beads over and under the walnut, and the slot that clears the glass
  for (const y of [0.832, Y0 + 0.004]) c('chrome', tubeGeo([-1, -0.5, 0, 0.5, 1].map((s) => v3(s * (D - 0.004), y, faceZ(y) + 0.002)), () => 0.0032, seg(8, 5)));
  { const rows = range(-0.62, 0.62, 24).map((x) => { const [zb, yb] = glassBase(x); return [v3(x, yb + 0.0025, zb + 0.03), v3(x, yb + 0.0035, zb + 0.048)]; }); c('black', gridGeo(rows, { flip: true })); }
  // the brow over the dials: it grows out of the roll. Its back and its two ends lie on the roll itself, a hair over it and as flat
  // as it is, so no seam shows: cut through the roll at a slant, they left a paler patch with a stepped edge beside each hand
  {
    const W = 0.2, over = 0.0004, tall = (q: number) => 0.036 * Math.pow(1 - Math.pow(Math.abs(q), 2.8), 2), rollY = (z: number) => (z < -0.81 ? lerp(0.855, 0.861, (z + 0.93) / 0.12) : 0.861);
    const rows = range(-1, 1, seg(40, 22)).map((t) => {      // (closer together towards the ends, where it turns into the roll)
      const q = t * (1.5 - 0.5 * t * t), y = 0.861 + tall(q), end = sstep(0.68, 1, Math.abs(q)), f = faceZ(y) + 0.003, z = -0.634, x = DX + q * W;
      const back = [[-0.86, 0], [-0.81, 0.12], [-0.745, 0.6], [-0.702, 1]].map(([zz, k]) => [zz, rollY(zz) + over + k * (tall(q) + 0.002 * (1 - end))]);
      const lip = [[-0.66, y + 0.004], [z - 0.004, y + 0.003], [z, y - 0.002], [z, y - 0.007], [z - 0.005, y - 0.011], [Math.min(f, z - 0.006), y - 0.011]];
      const roll = [[-0.687, 0.8565 + over], [-0.678 + over, 0.848 + over], [-0.676 + over, 0.838], [-0.676 + over, 0.836], [-0.68 + over, 0.83], [-0.684, 0.829]];
      return [...back, ...lip.map(([zz, yy], i) => [lerp(zz, roll[i][0], end), lerp(yy, roll[i][1], end)])].map(([zz, yy]) => v3(x, yy, zz));
    });
    const g = gridGeo(rows, { flip: true }), uv = g.attributes.uv, n = rows[0].length;
    // (and the roll's own grain runs on over it: across as the roll counts it, and from the glass back to where the brow begins)
    for (const [i, r] of rows.entries()) { const [a, b, e] = topP(r[0].x), from = Math.hypot(b[0] - a[0], b[1] - a[1]) + Math.hypot(e[0] - b[0], e[1] - b[1]) + Math.hypot(-0.86 - e[0], rollY(-0.86) - e[1]); for (let j = 0; j < n; j++) uv.setXY(i * n + j, uv.getX(i * n + j) + from, r[0].x + D - 0.001); }
    kit.add('dash', g);   // (not in the windscreen's ghost: its cut ends drew a box on the road)
    // its stitched edge
    if (high) for (const off of [0.012, 0.017]) c('champDark', tubeGeo(rows.slice(4, -4).map((r) => r[5].clone().add(v3(0, 0.0012, -off))), () => 0.0007, 4));
  }

  // ---------------------------------------------------------------- the dials
  const movers = new Movers(), needleOf = {} as Record<DialFace | 'minute', number>;
  const hand = (len: number, w: number, tail: number) => { const s = new THREE.Shape(); s.moveTo(-tail, -w * 1.3); s.lineTo(len * 0.9, -w * 0.42); s.lineTo(len, 0); s.lineTo(len * 0.9, w * 0.42); s.lineTo(-tail, w * 1.3); s.closePath(); return new THREE.ShapeGeometry(s, 1); };
  const at = {} as Record<DialFace, THREE.Matrix4>;
  for (const k of Object.keys(DIALS) as DialFace[]) {
    // (the dials whose tops reach the leather roll stand proud of the walnut, clear of it)
    const [x, y, r] = DASH[k], proud = y + r > 0.832 ? 0.0095 : 0, m = at[k] = onFace(x, y, proud), big = r > 0.04, n = big ? seg(64, 32) : seg(40, 18);
    cell('print', new THREE.CircleGeometry(r, n), SHEET[k], m.clone().multiply(mat(0, 0, 0.0015)));
    c('chrome', latheGeo([[r - 0.0012, 0.0008], [r + 0.0008, 0.0085], [r + 0.0032, 0.0112], [r + 0.0062, 0.0105], [r + 0.0082, 0.007], [r + 0.0092, -0.002 - proud]], n, 'z', { flip: true }), m);
    if (high) kit.add('gaugeGlass', new THREE.CircleGeometry(r + 0.001, n), m.clone().multiply(mat(0, 0, 0.0088)));
    c(k === 'clock' ? 'champDark' : 'black', latheGeo([[0, 0.0088], [r * 0.07, 0.0082], [r * 0.105, 0.0055], [r * 0.105, 0.0015]], big ? 20 : 12, 'z', { flip: true }), m);
    needleOf[k] = movers.add([[k === 'clock' ? 'black' : 'needle', k === 'clock' ? hand(r * 0.5, r * 0.05, r * 0.12) : hand(r * 0.86, r * (big ? 0.034 : 0.05), r * 0.2)]]);
    if (k === 'clock') needleOf.minute = movers.add([['black', hand(r * 0.8, r * 0.038, r * 0.14)]]);
  }
  // the small windows: the trip in the speed dial, the gear in the revs, the route between them, each in a chrome frame
  const pane = (k: keyof typeof WINDOW, w: number, h: number, m: THREE.Matrix4, frame: Cell = 'chrome') => { c(frame, extrude(roundRect(w + 0.0045, h + 0.0045, 0.002), 0.0022, 0.0007, 3), m); cell('live', new THREE.PlaneGeometry(w, h), WINDOW[k], m.clone().multiply(mat(0, 0, 0.0026))); };
  pane('trip', 0.03, 0.0075, at.speed.clone().multiply(mat(0, -0.038, 0.0015)));
  pane('gear', 0.0175, 0.0175, at.revs.clone().multiply(mat(0, -0.0275, 0.0015)));
  // the tell-tales: glass jewels in chrome cups, in pairs down the gap between the dials
  const jewelG: THREE.BufferGeometry[] = [], jewelAt: [Jewel, number, number][] = [];
  { let n = 0; for (const k of Object.keys(JEWELS) as Jewel[]) {
    const [x, y] = JEWELS[k], m = onFace(DX + x, y);
    c('chrome', latheGeo([[0.0044, 0.0022], [0.0052, 0.0038], [0.0064, 0.0026], [0.0066, -0.001]], seg(16, 10), 'z', { flip: true }), m);
    const g = k === 'left' || k === 'right' ? new THREE.ConeGeometry(0.0046, 0.002, 3).rotateX(Math.PI / 2).rotateZ(k === 'left' ? Math.PI / 2 : -Math.PI / 2).translate(0, 0, 0.0034) : new THREE.SphereGeometry(0.0045, seg(14, 9), 5, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2).scale(1, 1, 0.55).translate(0, 0, 0.0018);
    const j = (g.index ? g.toNonIndexed() : g).applyMatrix4(m), count = j.attributes.position.count; j.deleteAttribute('uv');
    if (k === 'left' || k === 'right') c('black', new THREE.CircleGeometry(0.0045, 12), m.clone().multiply(mat(0, 0, 0.0016)));
    j.setAttribute('color', new THREE.BufferAttribute(new Float32Array(count * 3), 3)); jewelG.push(j); jewelAt.push([k, n, count]); n += count;
  } }

  // ---------------------------------------------------------------- the radio, its knobs, the heater's
  const knob = (x: number, y: number, r: number) => {   // turned from the bar: a grooved skirt, a dished face
    const n = seg(36, 12), m = onFace(x, y);
    c('champDark', latheGeo([[r * 1.32, 0], [r * 1.3, 0.003], [r * 1.02, 0.0036]], n, 'z', { flip: true }), m);
    c('champagne', latheGeo([[0, 0.0148], [r * 0.5, 0.0152], [r * 0.84, 0.0168], [r * 0.95, 0.0158], [r, 0.0138], [r * 0.955, 0.0122], [r, 0.0106], [r * 0.955, 0.009], [r, 0.0074], [r, 0.0034]].reverse().map(([a, b]) => [a, b] as [number, number]), n, 'z', { flip: false }), m);
  };
  const [rx, ry] = DASH.radio, RW = 0.15, RH = 0.036;
  c('chrome', extrude(roundRect(RW + 0.02, RH + 0.02, 0.011), 0.007, 0.0025, 6), onFace(rx, ry, -0.001)); c('black', extrude(roundRect(RW + 0.009, RH + 0.009, 0.006), 0.002, 0.0006, 5), onFace(rx, ry, 0.0055));
  cell('print', new THREE.PlaneGeometry(RW, RH), SHEET.scale, onFace(rx, ry, 0.008));
  const tuner = movers.add([['needle', rbox(0.0019, RH * 0.94, 0.0022, 0.0006, 1)]]);
  const KY = 0.744; knob(rx - 0.061, KY, 0.0125); knob(rx + 0.061, KY, 0.0125); pane('station', 0.074, 0.0165, onFace(rx, 0.7545, 0.001)); pane('route', 0.06, 0.015, onFace(rx, 0.7325, 0.001));   // (what plays, and the next turn under it: clear of the column and the sleeves)
  const pointer = movers.add([['black', rbox(0.0016, 0.009, 0.0012, 0.0004, 1).translate(0, 0.007, 0.0166)]]);
  for (const x of [0.118, 0.16, 0.202]) knob(x, KY, 0.0108);
  // the vents: turned eyeballs, three blades each
  for (const [x, y] of [[0.16, 0.8], [0.7, 0.785], [-0.725, 0.7]] as const) {
    const m = onFace(x, y), r = 0.024, n = seg(36, 16);
    c('chrome', latheGeo([[r, -0.004], [r + 0.0015, 0.006], [r + 0.005, 0.0085], [r + 0.0085, 0.005], [r + 0.0095, -0.002]], n, 'z', { flip: true }), m); c('matt', new THREE.CircleGeometry(r + 0.001, n), m.clone().multiply(mat(0, 0, 0.0006)));
    for (const i of [-1, 0, 1]) c('champDark', rbox(2 * Math.sqrt(r * r - (i * 0.0125) ** 2) - 0.002, 0.0022, 0.009, 0.0009, 1), m.clone().multiply(mat(0, i * 0.0125, 0.003, 0.35)));
  }
  // the passenger's side: the glovebox let into the walnut, its latch, the car's name over it
  {
    const w = 0.4, h = 0.13, x0 = 0.46, y0 = 0.675, e = roundRect(w, h, 0.014).getPoints(6); e.push(e[0].clone());
    c('black', tubeGeo(e.map((q) => v3(q.x, q.y, 0.0006)), () => 0.0014, 4), onFace(x0, y0));
    c('chrome', extrude(roundRect(0.05, 0.013, 0.006), 0.006, 0.0018, 5), onFace(x0, y0 + 0.045)); c('black', new THREE.CylinderGeometry(0.0022, 0.0022, 0.002, 8).rotateX(Math.PI / 2), onFace(x0, y0 + 0.045, 0.0062));
    c('champagne', extrude(roundRect(0.138, 0.0385, 0.004), 0.004, 0.0012, 4), onFace(x0, 0.793)); cell('print', new THREE.PlaneGeometry(0.128, 0.032), SHEET.name, onFace(x0, 0.793, 0.0042));
    for (const s of [-1, 1]) c('chrome', new THREE.SphereGeometry(0.0016, 8, 5), onFace(x0 + s * 0.0665, 0.793, 0.0042));
  }

  // ---------------------------------------------------------------- the switches
  const levers = {} as Record<Switch, number>, stand = {} as Record<Switch, THREE.Matrix4>;
  SWITCHES.forEach((k, i) => {
    const x = DASH.switches[i], y = DASH.switchY; stand[k] = onFace(x, y, 0.006);
    c('chrome', latheGeo([[0.0036, 0.0074], [0.0052, 0.0074], [0.0062, 0.0056], [0.0092, 0.0036], [0.0098, -0.001]], seg(18, 8), 'z', { flip: true }), onFace(x, y));
    c('black', extrude(roundRect(0.039, 0.0125, 0.003), 0.0018, 0.0005, 3), onFace(x, y + 0.0265)); cell('print', new THREE.PlaneGeometry(0.036, 0.0086), [SHEET[k][0] + 0.008, SHEET[k][1] + 0.003, SHEET[k][2] - 0.008, SHEET[k][3] - 0.003], onFace(x, y + 0.0265, 0.0021));   // (inside its cell: the cream scale beside it bled in)
    const bat = latheGeo([[0.0021, 0], [0.003, 0.017], [0.0041, 0.0225], [0.0034, 0.0262], [0, 0.0274]], seg(12, 7), 'z', { flip: false });
    levers[k] = movers.add([['chrome', bat]]);
  });

  // ---------------------------------------------------------------- the tunnel, the gate and its lever
  const tunTop = (z: number) => lerp(0.575, 0.452, sstep(-0.52, -0.06, z)), tunL = (z: number) => lerp(-0.142, -0.104, sstep(-0.42, -0.2, z)), tunR = (z: number) => lerp(0.13, 0.104, sstep(-0.42, -0.2, z));
  const tz = range(-0.68, 0.42, seg(22, 12));
  kit.add('ox', loftZ(tz, (z) => { const y = tunTop(z), l = tunL(z), r = tunR(z); return [[l - 0.012, 0.12], [l, y - 0.05], [l + 0.005, y - 0.014], [l + 0.018, y], [r - 0.018, y], [r - 0.005, y - 0.014], [r, y - 0.05], [r + 0.012, 0.12]]; }, true), null, 0.12);
  kit.add('walnut', loftZ(tz.filter((z) => z > -0.44 && z < 0.2), (z) => [[tunL(z) + 0.03, tunTop(z) + 0.0025], [tunR(z) - 0.03, tunTop(z) + 0.0025]], true), null, 0.42);
  for (const e of [0, 1]) c('chrome', tubeGeo(tz.filter((z) => z > -0.44 && z < 0.2).map((z) => v3(e ? tunR(z) - 0.03 : tunL(z) + 0.03, tunTop(z) + 0.003, z)), () => 0.0019, 5));
  const [gx, gy, gz] = DASH.gate, gm = mat(gx, gy, gz, GATE_TILT), GW = 0.084, GD = 0.076;
  kit.add('ox', rbox(GW + 0.018, 0.16, GD + 0.018, 0.012, seg(3, 2)), gm.clone().multiply(mat(0, -0.0815, 0)), 0.12);
  {   // the plate, its open slots cut right through to the dark
    const sh = roundRect(GW, GD, 0.007), hole = new THREE.Path(), w = 0.0036, pts: [number, number][] = [], X = (i: number) => (i - 1.5) * COL;
    for (let i = 0; i < 4; i++) pts.push([X(i) - w, w], [X(i) - w, ROW + w], [X(i) + w, ROW + w], [X(i) + w, w]);
    for (let i = 3; i >= 0; i--) pts.push([X(i) + w, -w], [X(i) + w, -ROW - w], [X(i) - w, -ROW - w], [X(i) - w, -w]);
    pts.forEach(([x, y], i) => (i ? hole.lineTo(x, y) : hole.moveTo(x, y))); hole.closePath(); sh.holes.push(hole);
    const flat = new THREE.Matrix4().makeRotationX(-Math.PI / 2);
    c('chrome', extrude(sh, 0.0045, 0.001, 5), gm.clone().multiply(flat)); c('black', new THREE.PlaneGeometry(GW - 0.008, GD - 0.008), gm.clone().multiply(flat).multiply(mat(0, 0, 0.0006)));
    for (const [k, [i, r]] of Object.entries(SLOT)) cell('print', new THREE.PlaneGeometry(0.0082, 0.0092), SHEET[k as '1'], gm.clone().multiply(flat).multiply(mat(X(i), -r * 0.0302, 0.0048)));
    for (const x of [-1, 1]) for (const y of [-1, 1]) c('champDark', new THREE.CylinderGeometry(0.0022, 0.0022, 0.0012, 8), gm.clone().multiply(mat(x * (GW / 2 - 0.0055), 0.0048, y * (GD / 2 - 0.0055))));
  }
  const stick = movers.add([['chrome', new THREE.CylinderGeometry(0.0038, 0.0052, 0.142, seg(14, 7)).translate(0, 0.071, 0)], ['champagne', latheGeo([[0.006, 0.136], [0.0088, 0.139], [0.0088, 0.143], [0.006, 0.1455]], seg(18, 9), 'y', { flip: true })], ['ruby', new THREE.SphereGeometry(0.0172, seg(24, 12), seg(16, 8)).scale(1, 1.06, 1).translate(0, 0.16, 0)]]);
  // the fly-off handbrake, beside the passenger
  c('chrome', new THREE.CylinderGeometry(0.0055, 0.0065, 0.2, seg(12, 6)), between(v3(0.055, 0.46, 0.02), v3(0.055, 0.585, -0.17)).multiply(new THREE.Matrix4().makeScale(1, 5, 1)));
  c('oxDark', new THREE.CapsuleGeometry(0.0115, 0.07, 3, seg(12, 6)), mat(0.055, 0.567, -0.144, -0.99));

  // ---------------------------------------------------------------- the wheel: a thin wood rim, three drilled spokes, the horn button
  const wheel = new THREE.Group(); wheel.name = 'steering-wheel'; wheel.position.copy(WHEEL_AT); wheel.rotation.x = WHEEL_TILT; group.add(wheel);
  {
    const N = seg(96, 48), rimG = new THREE.TorusGeometry(RIM_R, THIN_RIM, seg(16, 9), N), uv = rimG.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 3, uv.getY(i) * 0.24);
    wk.add('rim', rimG);
    const w = (cell: Cell, g: THREE.BufferGeometry, m?: THREE.Matrix4) => c(cell, g, m, wk);
    // the metal hoop the wood is riveted to: its edge shows inside and outside the rim
    w('champagne', new THREE.TorusGeometry(RIM_R, THIN_RIM + 0.0007, seg(8, 5), N).scale(1, 1, 0.13));
    for (let i = 0, n = seg(24, 12); i < n; i++) { const a = (i + 0.5) / n * Math.PI * 2; w('champagne', new THREE.SphereGeometry(0.0021, 6, 4), mat(Math.cos(a) * RIM_R, Math.sin(a) * RIM_R, THIN_RIM - 0.0006, 0, 0, 0, v3(1, 1, 0.5))); }
    for (const a of [0, Math.PI, Math.PI * 1.5]) {
      const s = new THREE.Shape(); s.moveTo(0.026, -0.0155); s.lineTo(0.1, -0.0105); s.quadraticCurveTo(0.15, -0.0095, RIM_R - 0.004, -0.017); s.lineTo(RIM_R - 0.004, 0.017); s.quadraticCurveTo(0.15, 0.0095, 0.1, 0.0105); s.lineTo(0.026, 0.0155); s.closePath();
      for (const [x, r] of [[0.066, 0.0076], [0.092, 0.0066], [0.115, 0.0057], [0.1355, 0.0049]] as const) { const h = new THREE.Path(); h.absarc(x, 0, r, 0, Math.PI * 2, true); s.holes.push(h); }
      w('steel', new THREE.ExtrudeGeometry(s, { depth: 0.0026, bevelEnabled: true, bevelThickness: 0.0007, bevelSize: 0.0007, bevelSegments: 1, curveSegments: seg(12, 6) }).translate(0, 0, -0.0055), mat(0, 0, 0, 0, 0, a));
    }
    w('champDark', latheGeo([[0.0415, -0.0085], [0.0415, -0.0012], [0.0395, 0.0006], [0.031, 0.0014]].map(([a, b]) => [a, b] as [number, number]), seg(48, 22), 'z', { flip: false }));
    for (let i = 0; i < 6; i++) { const a = (i + 0.5) / 6 * Math.PI * 2; w('chrome', new THREE.CylinderGeometry(0.0024, 0.0024, 0.0022, 6).rotateX(Math.PI / 2), mat(Math.cos(a) * 0.0362, Math.sin(a) * 0.0362, 0.0018)); }
    w('chrome', latheGeo([[0.0308, 0.0008], [0.0308, 0.0075], [0.0282, 0.0098], [0.0248, 0.0088]], seg(48, 22), 'z', { flip: false }));
    w('black', latheGeo([[0.025, 0.0085], [0.0235, 0.0118], [0.0195, 0.0136]], seg(40, 20), 'z', { flip: false }));
    cell('print', new THREE.CircleGeometry(0.0197, seg(36, 18)), SHEET.horn, mat(0, 0, 0.0137), wk);
    // the column behind it
    c('black', new THREE.CylinderGeometry(0.024, 0.032, 0.22, seg(24, 12)).rotateX(Math.PI / 2), mat(WHEEL_AT.x, WHEEL_AT.y, WHEEL_AT.z, WHEEL_TILT).multiply(mat(0, 0, -0.125))); c('chrome', new THREE.CylinderGeometry(0.0335, 0.0335, 0.007, seg(28, 14)).rotateX(Math.PI / 2), mat(WHEEL_AT.x, WHEEL_AT.y, WHEEL_AT.z, WHEEL_TILT).multiply(mat(0, 0, -0.04)));
  }

  // ---------------------------------------------------------------- pillars, header, headliner, visors, rails (cockpit.ts's lines)
  const CENTRE = v3(-0.1, 0.85, -0.2), sgInner = (u: number, v: number, sd: 1 | -1, d = 0.006) => { const p = sgPoint(u, v, sd); p.x -= sd * d; return p; };
  for (const sd of [-1, 1] as const) kit.add('head', gridGeo(range(0, 1.02, seg(16, 10)).map((t) => {
    const pw = wsPoint(sd, Math.min(1, t), -0.006), ps = sgInner(0, Math.min(1, t), sd, 0.008), dir = CENTRE.clone().sub(pw.clone().lerp(ps, 0.5)).normalize(), across = pw.clone().sub(ps).normalize();
    return range(-0.12, 1.12, seg(10, 7)).map((u) => pw.clone().lerp(ps, clamp(u, 0, 1)).addScaledVector(dir, 0.008 + 0.03 * Math.sin(Math.PI * clamp(u, 0, 1)) + (u < 0 || u > 1 ? -0.004 : 0)).addScaledVector(across, u < 0 ? -u * 0.08 : u > 1 ? -(u - 1) * 0.08 : 0));
  }), { flip: sd > 0 }));
  {
    kit.add('head', gridGeo(range(-1.04, 1.04, seg(40, 20)).map((s) => {
      const sc = clamp(s, -1, 1), [hx, hz0] = wsXZ(sc, 1), hz = hz0 + 0.03, out = Math.abs(s - sc) * 0.6;
      return [wsPoint(sc, 0.955, -0.007), wsPoint(sc, 0.985, -0.016), wsPoint(sc, 1, -0.02), v3(hx * 0.99, body.top(hz, Math.abs(hx)) - 0.024, hz)].map((p) => p.add(v3(Math.sign(s) * out * 0.4, -out * 0.1, out * 0.4)));
    }), { flip: true }));
    const zBack = 0.565, NZ = seg(16, 8), NX = seg(24, 12);
    const edgeX = (z: number) => (z <= SG.ft[0] ? Math.abs(sgPoint(0, 1, 1).x) : z >= SG.rt[0] ? body.flankX(z, SG.rt[1] - (z - SG.rt[0]) * 0.25) - 0.01 : Math.abs(sgPoint((z - SG.ft[0]) / (SG.rt[0] - SG.ft[0]), 1, 1).x));
    kit.add('head', gridGeo(range(0, 1, NZ).map((w) => range(-1, 1, NX).map((s) => { const z = lerp(wsXZ(s, 1)[1] + 0.025, zBack, w), x = s * (edgeX(z) - 0.012); return v3(x, body.top(z, Math.abs(x)) - 0.024 - 0.004 * Math.sin(Math.PI * w), z); })), { flip: true }));
    for (const sd of [-1, 1] as const) {
      const xc = sd * 0.4, z0 = wsXZ(sd * 0.5, 1)[1] + 0.04, z1 = z0 + 0.175, y0 = body.top(z0, 0.4) - 0.037, y1 = body.top(z1, 0.4) - 0.037, Z = v3(0, y1 - y0, z1 - z0).normalize(), X = v3(1, 0, 0), Y = Z.clone().cross(X).normalize();
      const m = new THREE.Matrix4().makeBasis(X, Y, Z).setPosition(xc, (y0 + y1) / 2, (z0 + z1) / 2);
      kit.add('head', rbox(0.4, 0.02, 0.172, 0.0095, 3), m); c('chrome', new THREE.CylinderGeometry(0.0045, 0.0045, 0.06, 8).rotateZ(Math.PI / 2), m.clone().multiply(mat(sd * 0.215, 0.006, -0.06))); c('chrome', rbox(0.024, 0.012, 0.016, 0.004, 1), m.clone().multiply(mat(-sd * 0.215, 0.006, -0.05)));
      const rail = range(0, 1, seg(18, 10)).map((u) => { const p = sgInner(u, 1, sd, 0.016); p.y -= 0.012; return p; }); rail.push(v3(sd * (edgeX(zBack) - 0.018), body.top(zBack, edgeX(zBack)) - 0.05, zBack));
      kit.add('head', tubeGeo(rail, () => 0.017, seg(10, 6)));
    }
  }
  // the side glass, and the doors: oxblood leather, a walnut cap, an ivory armrest, a chrome pull, a turned winder
  const sill = (z: number) => lerp(SG.fb[1], SG.rb[1], clamp((z - SG.fb[0]) / (SG.rb[0] - SG.fb[0]), 0, 1)) - 0.004;
  for (const sd of [-1, 1] as const) {
    const K = sd < 0 ? dk : kit, flip = sd > 0, X = (x: number) => sd * x, nu = seg(22, 12), nv = seg(9, 5);
    const [clear, frit] = splitGrid(gridGeo(range(0, 1, nv).map((v) => range(0, 1, nu).map((u) => sgInner(u, v, sd))), { flip }), nv + 1, nu + 1, (i, j) => i === nv - 1 || j === 0 || j === nu - 1);
    K.add('sideGlass', clear); K.add('frit', frit);
    const zs = range(-0.94, 0.5, seg(26, 14)), arm = (z: number) => sstep(-0.62, -0.42, z) * (1 - sstep(0.22, 0.4, z));
    K.add('ox', loftZ(zs, (z) => { const a = arm(z); return [[X(0.866), 0.2], [X(0.862), 0.36], [X(0.858), 0.5], [X(0.85 - 0.02 * a), 0.545], [X(0.85 - 0.055 * a), 0.585]]; }, flip), null, 0.12);
    K.add('ivory', loftZ(zs, (z) => { const a = arm(z); return [[X(0.85 - 0.055 * a), 0.585], [X(0.85 - 0.068 * a), 0.618], [X(0.85 - 0.06 * a), 0.646], [X(0.856 - 0.03 * a), 0.664], [X(0.858), 0.676]]; }, flip), null, 0.12);
    K.add('ox', loftZ(zs, () => [[X(0.858), 0.676], [X(0.86), 0.73], [X(0.858), 0.765]], flip), null, 0.12);
    K.add('walnut', loftZ(zs, (z) => { const ys = sill(z), gx2 = body.canopyX(z, ys + 0.012) - 0.008; return [[X(0.858), 0.765], [X(0.848), 0.772], [X(0.844), 0.79], [X(0.843), ys - 0.03], [X(0.838), ys - 0.008], [X(Math.min(0.832, gx2 + 0.004)), ys + 0.003], [X(gx2 - 0.002), ys + 0.006]]; }, flip), null, 0.42);
    const t = (cell: Cell, g: THREE.BufferGeometry, m?: THREE.Matrix4) => c(cell, g, m, K);
    t('chrome', tubeGeo(zs.map((z) => v3(X(0.849), 0.766, z)), () => 0.0028, seg(6, 4)));
    t('chrome', tubeGeo([v3(X(0.852), 0.705, -0.66), v3(X(0.822), 0.703, -0.63), v3(X(0.816), 0.7, -0.56), v3(X(0.822), 0.697, -0.49), v3(X(0.852), 0.694, -0.46)], () => 0.0062, seg(10, 6)));
    { const m = mat(X(0.857), 0.44, -0.5, 0, -sd * Math.PI / 2); t('chrome', latheGeo([[0, 0.016], [0.014, 0.015], [0.018, 0.008], [0.019, 0]], seg(20, 10), 'z', { flip: false }), m); t('chrome', rbox(0.012, 0.075, 0.008, 0.003, 1), m.clone().multiply(mat(0.02, 0.03, 0.016, 0, 0, -0.6))); t('black', new THREE.SphereGeometry(0.011, 10, 7), m.clone().multiply(mat(0.042, 0.062, 0.03))); }
    t('champDark', latheGeo([[0, 0.002], [0.055, 0.002], [0.064, 0.004], [0.068, 0]], seg(32, 16), 'z', { flip: false }), mat(X(0.858), 0.4, -0.75, 0, -sd * Math.PI / 2));
  }

  // ---------------------------------------------------------------- behind the seats, the seats, the floor, the pedals
  {
    const z = 0.565, pts: [number, number][] = [[0.866, 0.2], [0.866, sill(z) - 0.01], ...range(body.canopyX(z, sill(z)) - 0.01, 0, 14).map((a) => [a, body.top(z, a) - 0.035] as [number, number])];
    const sh = new THREE.Shape([...pts, ...pts.slice(0, -1).reverse().map(([x, y]) => [-x, y])].map(([x, y]) => new THREE.Vector2(x, y))), hole = roundRect(0.86, 0.22, 0.05, 0, 1.065); sh.holes.push(hole);
    const g = new THREE.ShapeGeometry(sh, 4); g.rotateY(Math.PI); g.translate(0, 0, z); kit.add('ox', g, null, 0.12);
    const gl = new THREE.ShapeGeometry(hole, 4); gl.rotateY(Math.PI); gl.translate(0, 0, z + 0.006); kit.add('sideGlass', gl);
    const ring = new THREE.Shape(roundRect(0.9, 0.26, 0.07, 0, 1.065).getPoints(6)); ring.holes.push(new THREE.Path(hole.getPoints(6))); const rg = new THREE.ShapeGeometry(ring, 4); rg.rotateY(Math.PI); rg.translate(0, 0, z - 0.002); kit.add('frit', rg);
  }
  for (const cx of [-0.37, 0.37]) {
    // rolled bolsters round a fluted middle, piped in oxblood
    const us = range(-0.27, 0.27, seg(36, 12)), roll = (u: number) => { const a = Math.abs(u); return a > 0.13 ? 0.09 * Math.sin(Math.PI * clamp((a - 0.13) / 0.14, 0, 1) * 0.92) - (a > 0.25 ? 3 * (a - 0.25) : 0) : (high ? 0.006 * Math.abs(Math.sin(u / 0.26 * Math.PI * 6)) : 0); };
    const up = v3(0, Math.cos(0.38), Math.sin(0.38)), fwd = v3(0, Math.sin(0.38), -Math.cos(0.38)), base = v3(cx, 0.3, 0.28);
    const cush = range(-0.2, 0.28, seg(12, 7)).map((z) => { const f = sstep(-0.2, -0.12, z); return us.map((u) => v3(cx + u, 0.25 + 0.06 * f + roll(u) * f, z)); });
    const back = range(0, 0.8, seg(16, 9)).map((h) => { const hd = sstep(0.52, 0.6, h); return us.map((u) => base.clone().addScaledVector(up, h).add(v3(u * (1 - 0.42 * hd), 0, 0)).addScaledVector(fwd, roll(u) * (1 - 0.5 * hd) + 0.02 * Math.sin(Math.PI * h / 0.8))); });
    for (const g of [cush, back]) { kit.add('ivory', gridGeo(g, { flip: true }), null, 0.12); for (const q of [0.24, 0.76]) c('oxblood', tubeGeo(g.map((r) => r[Math.round(q * (us.length - 1))].clone().add(v3(0, 0.003, -0.002))), () => 0.0035, seg(6, 4))); }
    kit.add('ivory', rbox(0.54, 0.14, 0.06, 0.025, 3), mat(cx, 0.22, -0.2), 0.12);
    kit.add('ox', gridGeo(back.map((r) => [0, 0.25, 0.5, 0.75, 1].map((q) => r[Math.round(q * (us.length - 1))].clone().addScaledVector(fwd, -0.09))), { flip: false }), null, 0.12);
  }
  kit.add('carpet', new THREE.PlaneGeometry(1.74, 1.6).rotateX(-Math.PI / 2).translate(0, 0.12, -0.25)); kit.add('carpet', new THREE.PlaneGeometry(1.74, 0.42).rotateX(-0.85).translate(0, 0.27, -1.12));
  for (const [x, y, z, w, h] of [[-0.135, 0.184, -0.954, 0.06, 0.17], [-0.036, 0.234, -0.936, 0.075, 0.064], [0.092, 0.184, -0.936, 0.05, 0.17]] as const) {
    const m = mat(DX + x, y, z, -0.72), s = roundRect(w, h, 0.008), rows = Math.max(2, Math.round(h / 0.024));
    for (let i = 0; i < rows; i++) for (const q of [-0.26, 0.26]) { const o2 = new THREE.Path(); o2.absarc(q * w, (i - (rows - 1) / 2) * 0.022, 0.0052, 0, Math.PI * 2, true); s.holes.push(o2); }
    c('steel', extrude(s, 0.006, 0.001, seg(8, 4)), m);
  }
  c('black', new THREE.CylinderGeometry(0.007, 0.009, 1, 6), between(v3(DX - 0.036, 0.25, -0.96), v3(DX - 0.036, 0.5, -0.99)));

  // ---------------------------------------------------------------- the dash's faint ghost in the windscreen
  {
    const p0 = wsPoint(0, 0.3, -0.006), n = wsPoint(-0.8, 0.3, -0.006).sub(p0).cross(wsPoint(0, 0.7, -0.006).sub(p0)).normalize(); if (n.y < 0) n.negate();
    const src = mergeGeometries(ghost.map(clean))!, Q = src.attributes.position, N = src.attributes.normal, col = new Float32Array(Q.count * 3), d = n.dot(p0), keep: number[] = [], C = v3(0, 0, 0);
    for (let i = 0; i < Q.count; i++) { const k = 0.25 + 0.75 * Math.max(0, N.getY(i)); col[i * 3] = k; col[i * 3 + 1] = k * 0.93; col[i * 3 + 2] = k * 0.9; }
    src.setAttribute('color', new THREE.BufferAttribute(col, 3)); src.applyMatrix4(reflectMatrix(p0, n));
    for (let t = 0; t < Q.count; t += 3) {
      C.set(0, 0, 0); for (let k = 0; k < 3; k++) C.add(v3(Q.getX(t + k), Q.getY(t + k), Q.getZ(t + k)).multiplyScalar(1 / 3));
      const dir = C.clone().sub(EYE), den = n.dot(dir); if (Math.abs(den) < 1e-6) continue;
      const s = (d - n.dot(EYE)) / den; if (s <= 0 || s >= 1) continue;
      const hit = EYE.clone().addScaledVector(dir, s), tt = (hit.z - WS.zb) / (WS.zt - WS.zb);
      if (tt > 0.03 && tt < 0.95 && Math.abs(hit.x) < WS.xb + (WS.xt - WS.xb) * tt - 0.04) keep.push(t, t + 1, t + 2);
    }
    src.setIndex(keep);
    const gmat = new THREE.MeshBasicMaterial({ vertexColors: true, color: 0x2a2622, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }), gh = new THREE.Mesh(src, gmat);
    gh.name = 'windscreen-reflection'; gh.renderOrder = 3; group.add(gh); group.userData.ghost = { mesh: gh, mat: gmat, base: gmat.color.clone() };
  }

  // ---------------------------------------------------------------- the mirrors: chrome shells, where the Tempesta's hang
  const mirrors: CarMirror[] = [];
  const mount = wsPoint(live ? -0.36 : -0.05, 0.935, -0.008), inward = body.topNormal(mount.x, mount.z).negate(), mb = mount.clone().addScaledVector(inward, 0.03).add(v3(0, -0.034, 0.012));
  const nrm = EYE.clone().sub(mb).normalize().add((live ? v3(0, mb.y - 30 * Math.tan(2.5 * Math.PI / 180), 30) : v3(0, 0.75, 2.3)).sub(mb).normalize()).normalize();
  {
    const look = new THREE.Object3D(); look.position.copy(mb); look.lookAt(mb.clone().add(nrm)); look.updateMatrix();
    c('chrome', extrude(roundRect(0.262, 0.07, 0.016), 0.026, 0.006, 8).translate(0, 0, -0.03), look.matrix);
    c('chrome', new THREE.CylinderGeometry(0.0055, 0.0065, 1, 10), between(mount, mb.clone().addScaledVector(nrm, -0.03)));
    if (!live) kit.add('mirrorDim', new THREE.PlaneGeometry(0.248, 0.058), look.matrix);
    if (live) {
      const rv = new CarMirror(0.248, 0.058, { res: high ? [512, 128] : [192, 48], tint: 0xc4c4c4, every: 2, phase: 0, far: 400 });
      rv.position.copy(mb).addScaledVector(nrm, 0.0008); rv.lookAt(rv.position.clone().add(nrm)); rv.name = 'rear-view-mirror'; group.add(rv); mirrors.push(rv);
    }
  }

  // ---------------------------------------------------------------- build
  const casts = (k: string) => k === 'ox' || k === 'dash' || k === 'walnut';
  kit.build(mats, group, { shadow: casts });
  const door = new THREE.Group(); door.name = 'cockpit-door'; group.add(door); dk.build(mats, door, { shadow: (k) => k === 'ox' });
  wk.build(mats, wheel, { shadow: (k) => k === 'rim' });
  if (live) {
    const { p, q } = mirrorGlassPlacement(-1, 0.0052), dm = new CarMirror(MIRROR.glass[0], MIRROR.glass[1], { res: high ? [256, 112] : [128, 56], tint: 0xc9ccd2, every: 2, phase: 1, dim: 0.35, far: 400 });
    dm.position.copy(p); dm.quaternion.copy(q); dm.name = 'door-mirror-left'; door.add(dm); mirrors.push(dm);
  }
  for (const k of ['glass', 'sideGlass', 'gaugeGlass', 'dust']) for (const g of [group, door]) { const m = g.children.find((x) => x.name === k); if (m) { m.renderOrder = k === 'dust' ? 4 : 2; m.castShadow = false; } }
  // (the suite's names: the driver's display is the dials; the windscreen)
  { const d = group.getObjectByName('print'); if (d) d.name = 'cluster'; const w = group.getObjectByName('glass'); if (w) w.name = 'windscreen'; }
  const jewels = new THREE.Mesh(mergeGeometries(jewelG, false)!, mats.jewels), jc = jewels.geometry.attributes.color as THREE.BufferAttribute; jewels.name = 'tell-tales'; group.add(jewels);

  // ---------------------------------------------------------------- the wipers: two arms that lie along the outside of the glass
  const L = 0.56, blade = () => { const g = new THREE.BoxGeometry(L, 0.011, 0.007, seg(20, 12), 1, 1).translate(L / 2 + 0.02, 0, 0.004); return [['black', g], ['matt', new THREE.BoxGeometry(L * 0.55, 0.007, 0.005, seg(10, 6), 1, 1).translate(L * 0.275, 0, 0.011)]] as [Cell, THREE.BufferGeometry][]; };
  const wipers = [[-0.06, 0.5], [0.58, 0.42]].map(([x, up]) => ({ x, up, i: movers.add(blade()) }));
  group.add(movers.build(mats.trim));
  const hw = (t: number) => WS.xb + (WS.xt - WS.xb) * t;
  // k 0 parked along the glass's foot .. 1 upright: the poses are laid on the glass once, and a sweep goes from one to the next
  const POSES = 20, poses = wipers.map((w) => Array.from({ length: POSES + 1 }, (_, n) => { const k = n / POSES, a = Math.PI * (1 - 0.012 - w.up * k), ca = Math.cos(a), sa = Math.sin(a); return movers.bent(w.i, (v) => { const ax = w.x + v.x * ca - v.y * sa, t = clamp((0.014 + v.x * sa + v.y * ca * -1) / wsLen, 0, 0.94), h = v.z; wsPoint(clamp(ax / hw(t), -0.97, 0.97), t, 0.004 + h, v); }); }));
  const wipe = (k: number) => { const f = clamp(k, 0, 1) * POSES, n = Math.min(POSES - 1, Math.floor(f)); wipers.forEach((w, i) => movers.blend(w.i, poses[i][n], poses[i][n + 1], f - n)); };

  // ---------------------------------------------------------------- what it reads, and how each part follows it
  const dash = dashReadout(), pose = { speed: 0, revs: 0, fuel: 0, oil: 0, heat: 0, hour: 0, minute: 0, tuner: 0, wipe: 0, gx: 0, gz: 0 } as Record<string, number>, shownPose: Record<string, number> = {};
  const sw = {} as Record<Switch, number>, lit = {} as Record<Jewel, boolean>, day = { k: 1 };
  let sweep = 99, wipeT = -1, still = false, t = 0, winT = 1, flick = 0, was = wiped.n;
  const M1 = new THREE.Matrix4(), M2 = new THREE.Matrix4();
  const spin = (k: string, i: number, base: THREE.Matrix4, a: number, z = 0.0065) => { if (Math.abs((shownPose[k] ?? 99) - a) < 4e-4) return; shownPose[k] = a; movers.set(i, M1.copy(base).multiply(M2.makeRotationZ(-a)).multiply(M2.makeTranslation(0, 0, z))); };
  const place = () => {
    // at start-up every needle swings to its stop and falls back to what it reads
    const s = sweep < SWEEP ? sstep(0, 0.42, sweep / SWEEP) * (1 - sstep(0.5, 1, sweep / SWEEP)) : 0;
    for (const k of ['speed', 'revs', 'fuel', 'oil', 'heat'] as const) spin(k, needleOf[k], at[k], dialAngle(k, Math.max(s, clamp(pose[k], 0, 1.01))));
    spin('hour', needleOf.clock, at.clock, dialAngle('clock', pose.hour), 0.0048); spin('minute', needleOf.minute, at.clock, dialAngle('clock', pose.minute), 0.0058);
    if (Math.abs((shownPose.tuner ?? 99) - pose.tuner) > 2e-4) { shownPose.tuner = pose.tuner; movers.set(tuner, M1.copy(onFace(rx + (pose.tuner - 0.5) * RW, ry, 0.0096))); movers.set(pointer, M1.copy(onFace(rx + 0.061, KY, 0, -(pose.tuner - 0.5) * 4.6))); }
    for (const k of SWITCHES) if (Math.abs((shownPose[k] ?? 99) - sw[k]) > 1e-3) { shownPose[k] = sw[k]; movers.set(levers[k], M1.copy(stand[k]).multiply(k === 'TURN' ? M2.makeRotationY(sw[k] * 0.5) : M2.makeRotationX(-sw[k] * 0.46))); }
    if (Math.abs((shownPose.gx ?? 99) - pose.gx) + Math.abs((shownPose.gz ?? 99) - pose.gz) > 1e-4) {
      shownPose.gx = pose.gx; shownPose.gz = pose.gz;
      const y = v3(pose.gx, 0.058, pose.gz).normalize(), z = v3(0, -y.z, y.y).normalize(), x = y.clone().cross(z).normalize();
      movers.set(stick, M1.copy(gm).multiply(M2.makeBasis(x, y, x.clone().cross(y)).setPosition(0, -0.054, 0)));
    }
    if (Math.abs((shownPose.wipe ?? 99) - pose.wipe) > 1e-4) { shownPose.wipe = pose.wipe; wipe(pose.wipe); }
  };
  const col = new THREE.Color(), light = (force = false) => {
    const f = dash.rpmFrac, all = sweep < SWEEP * 0.5, flash = f >= 0.985 && Math.sin(t * 50) < 0;
    dash.redline = f >= 0.88 && !flash;
    const want: Record<Jewel, boolean> = { left: (dash.signal ?? 0) < 0 && !!dash.blink, right: (dash.signal ?? 0) > 0 && !!dash.blink, lamps: (dash.lamps ?? 0) > 0.02, redline: dash.redline, tc: !dash.tcs, abs: !dash.abs };
    let hit = false;
    for (const [k, n, count] of jewelAt) {
      const on = all || want[k]; if (!force && lit[k] === on) continue;
      lit[k] = on; hit = true; col.setHex(JEWELS[k][on ? 3 : 2]); if (on) col.multiplyScalar(1.7);
      for (let i = n; i < n + count; i++) jc.setXYZ(i, col.r, col.g, col.b);
    }
    if (hit) jc.needsUpdate = true;
  };
  const words = () => {
    const mi = dash.nextMi, arrow = dash.turn === 'left' ? '← ' : dash.turn === 'right' ? '→ ' : dash.turn === 'ahead' ? '↑ ' : '';
    win.set({ trip: Math.min(9999.9, Math.max(0, dash.tripMi)).toFixed(1).padStart(6, '0').replace('.', ''), gear: dash.gear, route: arrow ? `${arrow}${mi < 10 ? mi.toFixed(1) : Math.round(mi)} MI` : dash.tempF ? `${Math.round(dash.tempF)} °F` : '', station: dash.station ? `${dash.call ?? ''} ${dash.station.toFixed(1)}` : 'RADIO OFF' });
  };
  const tunerFor = () => (dash.station ? RADIO_FM(clamp(dash.station, 87.5, 108.5)) : 0.012);
  // the needles' own weight: each chases what it reads; `snap` puts it there
  const follow = (dt: number, snap: boolean) => {
    const to = (k: string, v: number, rate: number) => { pose[k] = snap ? v : damp(pose[k], v, rate, dt); };
    to('speed', Math.abs(dash.mph) / DIALS.speed.max, 14); to('revs', dash.rpm / 1000 / DIALS.revs.max + (snap || dash.rpm < 200 ? 0 : (Math.sin(t * 23) * 12 + Math.sin(t * 7.3) * 14) / 10000), 16);
    to('fuel', clamp(dash.kw / Math.max(1, dash.kwMax), 0, 1), 5); to('oil', dash.rpm > 200 ? 0.24 + 0.66 * clamp(dash.rpmFrac, 0, 1) : 0, 1.8); to('heat', clamp((dash.heat ?? 0) / 5, 0, 1), 3);
    const m = /(\d+):(\d+)/.exec(dash.clock); if (m) { const mn = +m[2]; pose.minute = mn / 60; pose.hour = ((+m[1] % 12) + mn / 60) / 12; }
    to('tuner', tunerFor(), 4.5);
    const wet = (dash.wet ?? 0) > 0.15, want: Record<Switch, number> = { LAMPS: (dash.lamps ?? 0) > 0.02 ? 1 : -1, WIPERS: wet ? 1 : -1, TURN: Math.sign(dash.signal ?? 0), TC: dash.tcs ? 1 : -1, ABS: dash.abs ? 1 : -1, RADIO: dash.station ? 1 : -1 };
    for (const k of SWITCHES) { const d = want[k] - (sw[k] ?? 0); sw[k] = snap || sw[k] === undefined || Math.abs(d) < 0.02 ? want[k] : sw[k] + Math.sign(d) * Math.min(Math.abs(d), dt * 16); }
    // the lever: out of its slot, across, and into the next one (dash.gear 'N': the middle of the gate)
    const slot = SLOT[dash.gear], tx = slot ? (slot[0] - 1.5) * COL : 0, tz2 = slot ? slot[1] * ROW : 0, step = snap ? 1 : dt * 0.34;
    const go = (k: 'gx' | 'gz', v: number) => { pose[k] += Math.sign(v - pose[k]) * Math.min(Math.abs(v - pose[k]), step); };
    if (Math.abs(pose.gx - tx) > 5e-4) { if (Math.abs(pose.gz) > 5e-4) go('gz', 0); else go('gx', tx); if (snap) pose.gx = tx; } else go('gz', tz2);
    if (snap) pose.gz = tz2;
    // the wipers: one sweep after another in rain, a pause between in mist; each sweep is finished before they park
    if (wipeT < 0 && wet && !still) wipeT = 0;
    if (wipeT >= 0) { wipeT += dt; const T1 = 1.5, rest = (dash.wet ?? 0) > 0.5 ? 0 : 2.6; pose.wipe = wipeT < T1 ? 0.5 - 0.5 * Math.cos(Math.PI * 2 * wipeT / T1) : 0; if (wipeT >= T1 + rest || (wipeT >= T1 && !wet)) wipeT = wet && !still ? 0 : -1; if (wipeT < 0) pose.wipe = 0; }
  };
  let first = true;
  const setHour = (k: number) => {   // 1 day .. 0 night: the bulbs behind the dials
    day.k = k; const n = 1 - sstep(0.08, 0.62, k);
    (mats.print as THREE.MeshStandardMaterial).emissiveIntensity = lerp(0, 1.0, n); (mats.live as THREE.MeshStandardMaterial).emissiveIntensity = lerp(0.12, 0.7, n);
  };
  const setInstruments = (s: Partial<DashReadout>) => { Object.assign(dash, s); };
  const update = (dt: number, held = false) => {
    if (held && !first) { pose.tuner = tunerFor(); sw.RADIO = dash.station ? 1 : -1; words(); light(); place(); return; }   // paused: everything stands where it was, but the radio, which can be tuned from the pause screen
    t += dt; if (sweep < SWEEP) sweep += dt;
    follow(dt, first); first = false; if (group.visible) { place(); light(); } flick += dt;   // (not seen from outside: nothing is placed)
    if ((winT += dt) >= (high ? 1 / 15 : 1 / 8) || was !== wiped.n) { winT = 0; was = wiped.n; words(); }   // (at once after a lost graphics context)
  };
  const wake = (reduced = false) => { still = reduced; sweep = reduced ? 99 : 0; if (reduced) { wipeT = -1; pose.wipe = 0; } };
  setHour(1); follow(0, true); place(); light(true);

  group.userData.materials = { ...mats, alu: mats.trim };   // (PlayerCar.trimMaterials: Ultra's probe lights the fittings)
  group.userData.cabinFillAt = EYE.clone().add(v3(0.12, -0.2, -0.62));
  group.userData.cabinFill = CABIN_FILL_NIGHT; group.userData.cabinTint = CABIN_FILL_NIGHT.color.clone().lerp(new THREE.Color(0xffab52), 0.55);
  group.userData.cabinDay = CABIN_DAY_LEVEL; group.userData.cabinDayK = 0.8;
  group.userData.dash = { main: win };
  /** (the suite) what every part shows now */
  group.userData.vespera = () => ({ knob: v3(pose.gx, 0.058, pose.gz).normalize().multiplyScalar(0.166).add(v3(0, -0.054, 0)).applyMatrix4(gm).toArray(),  needles: { speed: pose.speed * DIALS.speed.max, revs: pose.revs * DIALS.revs.max, fuel: pose.fuel, oil: pose.oil, heat: pose.heat * 5, hour: pose.hour * 12, minute: pose.minute * 60 }, sweeping: sweep < SWEEP, tuner: pose.tuner, switches: { ...sw }, wipe: pose.wipe, lever: [pose.gx / COL + 1.5, pose.gz / ROW], jewels: { ...lit }, windows: { ...win.shown }, glow: (mats.print as THREE.MeshStandardMaterial).emissiveIntensity, redline: REDLINE });
  cabinFill(group, new Set([mats.frit]));
  return { group, wheel, update, setInstruments, setHour, wake, mirrors, door, rearView: { at: mb.clone(), normal: nrm.clone(), w: 0.262, h: 0.07 } };
}
