// The premium sport steering wheel's own parts (owner, 2026-11-09: "looks all fresh ... with the button widgets
// attached"). Our own design in the modern sport-wheel family, no real maker's shapes, names or layouts. cockpit.ts
// builds the wheel and calls these for what is new:
//   sportRimAt(a)   the rim's centreline with a flatter bottom (a D): the same as spec.ts rimAt wherever the rim is
//                   above y = -0.74 R, which is every degree from -47.7 to 227.7, so wherever the hands hold it
//                   (GRIP 32 and 148 degrees, +-16 under each hand) the path is spec.ts's exactly
//   addSportHub     a slim sculpted hub: a gloss-black six-sided surround (wide at the top, narrow at the chin, our
//                   own shape) round a Nappa centre pad edged in brushed metal; cockpit.ts puts the car's badge on it
//   addSportSpokes  sculpted gloss-black upper spokes (52 mm at the hub, the old wheel's height, so the dash and the
//                   paddles behind stay hidden as before) with brushed edges; under each a widget pod carrying a
//                   knurled rotary ring (32 mm across) round a 25 mm round colour display and a toggle; the twin lower legs and the
//                   chin at the flat bottom. The pods sit beside the hub's lower half, clear of the phone HUD's Clear
//                   Path, Thrust buttons and Thrust panel in the seat view (the review of 2026-11-10)
//   addSportCentre  the premium centre on that hub (2026-11-12): a pillowed cover in the car's trim, a machined bezel,
//                   a row of stitching, a gloss-carbon chevron, the badge in a raised machined cup with a ring and a
//                   line in the car's accent; addSimpleCentre the Brio's and the Vela E's simpler one (see below)
//   addDefaultSpokes the default sport wheel's three solid spokes (the GT and the Corsa, 2026-11-16): see below
//   addThumbPads    a gloss-black touch pad with bright icons and a brushed bezel on each upper spoke (every car's)
//   paddleTip       the bright brushed-aluminium pull face at the end of each (brushed) shift paddle
//   wheelDials      the two displays, drawn in code (canvas, as car-gauges.ts): the left one the handling profile,
//                   the right one the drive state (the OC Hypercar: the Thrust tank and its tune; the others the
//                   gear and TCS). Redrawn only when what they show changes. 256 px on high, 128 px on phones (the
//                   bold word or figure alone)
// Wheel frame (cockpit.ts wheelMount): x right, y up, z toward the driver, the hub's face at z = -0.001.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { Kit, latheGeo, roundRect, roundPoly, extrude } from './car-kit';
import { RIM_R, rimA } from './spec';
import { canvas, canvasTex, once } from './car-tex';

type Quality = 'phone' | 'high';
const FONT = 'Arial, Helvetica, sans-serif';

// ------------------------------------------------------------------------------------------------ the rim
// spec.ts rimAt flattens below fb by 0.16; the sport rim flattens the same stretch by 0.05 (a 2 mm sag across the
// bottom instead of 7 mm): only where y < fb, which is the bottom carbon section alone (it runs 225.8 to 314.2
// degrees, the corners at 227.7 and 312.3), so the grips and the joins are spec.ts's path to the micrometre
export function sportRimAt(a: number, out = new THREE.Vector3()) {
  let x = Math.cos(a) * RIM_R, y = Math.sin(a) * RIM_R;
  const fb = -RIM_R * 0.74, ft = RIM_R * 0.93;
  if (y < fb) { y = fb + (y - fb) * 0.05; x *= 1.04; }
  if (y > ft) y = ft + (y - ft) * 0.45;
  return out.set(x, y, 0);
}
// the OC Hypercar's luxury rim (after the owner's interior reference, 2026-11-23: a squared-off rim, flat across the top
// as well as the bottom): sportRimAt's top eased flat from 0.84 R (its own from 0.93 R) and widened 6 % into its
// corners, its crown 1 mm under sportRimAt's (a top flattened hard from 0.8 R came down 2.5 cm and hid the cluster's
// speed in the portrait seat view). Every degree the hands hold (GRIP 32 and 148, +-16, up to 0.74 R) is spec.ts's path
export function hyperRimAt(a: number, out = new THREE.Vector3()) {
  let x = Math.cos(a) * RIM_R, y = Math.sin(a) * RIM_R;
  const fb = -RIM_R * 0.74, ft = RIM_R * 0.84;
  if (y < fb) { y = fb + (y - fb) * 0.05; x *= 1.04; }
  if (y > ft) { x *= 1 + 0.06 * Math.min(1, (y - ft) / (0.16 * RIM_R)); y = ft + (y - ft) * 0.72; }
  return out.set(x, y, 0);
}
// the default sport wheel's rim (owner, 2026-11-16: "Make the default steering wheel circular as well too and not have
// a flat bottom"): a true circle, no flat bottom and no flattened top. Between -0.74 R and 0.93 R (every degree the hands
// hold) it is spec.ts rimAt's path exactly, so the grips and the hands do not move
export function roundRimAt(a: number, out = new THREE.Vector3()) {
  return out.set(Math.cos(a) * RIM_R, Math.sin(a) * RIM_R, 0);
}

// ------------------------------------------------------------------------------------------------ materials
// the rotary rings' knurl: a fine diamond cross-hatch round the ring (u runs round it, 24 repeats)
export function knurlMat(q: Quality) {
  return once('m.swKnurl' + q, () => {
    const n = q === 'high' ? 64 : 32, [c, g] = canvas(n, n);
    g.fillStyle = '#d4d8dd'; g.fillRect(0, 0, n, n);
    g.strokeStyle = '#4a4e55'; g.lineWidth = n / 10;
    for (const d of [-1, 1]) for (let k = -n; k <= 2 * n; k += n / 2) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k + d * n, n); g.stroke(); }
    const t = canvasTex(c, true, true);
    return new THREE.MeshStandardMaterial({ color: 0xffffff, map: t, metalness: 1, roughness: 0.34, envMapIntensity: 1.1, name: 'knurl' });
  });
}
// the thumb pads: one atlas, the left pad's face on the left half, the right pad's on the right (each half 3:2, the
// pad's own shape near enough: 45 x 29 mm). Bright icons on gloss black, lit a little at night (128 px on phones too:
// the icons must read at phone size)
// (hyper: the OC Hypercar's right pad after the owner's wheel.png, 2026-11-23: phone, microphone and menu in a row)
// ('scar': the Rossini Scarlatta's pads after the owner's wheel reference, 2026-11-30: four thin line icons a pad, no ring)
export function padMat(q: Quality, hyper: boolean | 'scar' = false) {
  return once('m.swPad2' + q + (hyper === 'scar' ? 's' : hyper ? 'h' : ''), () => {
    const h = q === 'high' ? 160 : 128, w = h * 3, [c, g] = canvas(w, h), s = h / 128;
    g.fillStyle = '#0a0b0e'; g.fillRect(0, 0, w, h);
    const icon = 'rgba(236,241,248,0.96)', faint = 'rgba(170,180,194,0.75)';
    g.lineCap = 'round'; g.lineJoin = 'round';
    for (const half of [0, 1]) {
      g.save(); g.translate(half * 1.5 * h + 0.25 * h, 0); g.scale(s, s);
      // a soft sheen across the top of the pad
      const gr = g.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, 'rgba(255,255,255,0.10)'); gr.addColorStop(0.45, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(-32, 0, 192, 128);
      if (hyper === 'scar') {
        // four line icons in a 2 x 2 grid. Left pad: back and forward chevrons, a target, a handset. Right pad: a
        // hexagon, a car, three sliders, a camera
        g.strokeStyle = icon; g.fillStyle = icon; g.lineWidth = 5;
        const at = (cx: number, cy: number, draw: () => void) => { g.save(); g.translate(cx, cy); draw(); g.restore(); };
        const X0 = 18, X1 = 110, Y0 = 38, Y1 = 92;
        if (!half) {
          at(X0, Y0, () => { g.beginPath(); g.moveTo(8, -14); g.lineTo(-8, 0); g.lineTo(8, 14); g.stroke(); });
          at(X1, Y0, () => { g.beginPath(); g.moveTo(-8, -14); g.lineTo(8, 0); g.lineTo(-8, 14); g.stroke(); });
          at(X0, Y1, () => { g.beginPath(); g.arc(0, 0, 13, 0, Math.PI * 2); g.moveTo(-19, 0); g.lineTo(19, 0); g.moveTo(0, -19); g.lineTo(0, 19); g.stroke(); });
          at(X1, Y1, () => { g.beginPath(); g.moveTo(-12, -12); g.quadraticCurveTo(-14, 12, 12, 14); g.stroke(); g.fillRect(-17, -17, 10, 10); g.fillRect(7, 9, 10, 10); });
        } else {
          at(X0, Y0, () => { g.beginPath(); for (let k = 0; k < 6; k++) { const a = Math.PI / 6 + (k * Math.PI) / 3; if (k) g.lineTo(Math.cos(a) * 15, Math.sin(a) * 15); else g.moveTo(Math.cos(a) * 15, Math.sin(a) * 15); } g.closePath(); g.stroke(); });
          at(X1, Y0, () => { g.beginPath(); g.moveTo(-20, 6); g.lineTo(-20, 0); g.lineTo(-10, -2); g.lineTo(-4, -10); g.lineTo(8, -10); g.lineTo(14, -2); g.lineTo(20, 0); g.lineTo(20, 6); g.closePath(); g.stroke(); });
          at(X0, Y1, () => { for (const [y, x] of [[-11, 6], [0, -6], [11, 2]]) { g.beginPath(); g.moveTo(-16, y); g.lineTo(16, y); g.stroke(); g.fillRect(x - 3, y - 6, 6, 12); } });
          at(X1, Y1, () => { g.beginPath(); g.roundRect(-18, -10, 26, 20, 3); g.moveTo(8, -3); g.lineTo(19, -9); g.lineTo(19, 9); g.lineTo(8, 3); g.stroke(); });
        }
        g.restore(); continue;
      }
      if (!(hyper && half)) { g.strokeStyle = faint; g.lineWidth = 4; g.beginPath(); g.arc(64, 64, 36, 0, Math.PI * 2); g.stroke(); }
      g.strokeStyle = icon; g.fillStyle = icon; g.lineWidth = 7;
      if (!half) {
        // left: the menu pad, four chevrons round a centre dot
        for (let k = 0; k < 4; k++) {
          g.save(); g.translate(64, 64); g.rotate((k * Math.PI) / 2); g.beginPath(); g.moveTo(-10, -44); g.lineTo(0, -54); g.lineTo(10, -44); g.stroke(); g.restore();
        }
        g.beginPath(); g.arc(64, 64, 9, 0, Math.PI * 2); g.fill();
      } else if (hyper) {
        // right (the hypercar's): three keys in a row, divided by fine lines: phone, microphone, menu
        g.strokeStyle = faint; g.lineWidth = 3; for (const x of [21, 107]) { g.beginPath(); g.moveTo(x, 34); g.lineTo(x, 94); g.stroke(); }
        g.strokeStyle = icon; g.lineWidth = 7;
        g.beginPath(); g.moveTo(-16, 46); g.quadraticCurveTo(-18, 84, 10, 86); g.stroke();
        g.fillRect(-22, 40, 12, 12); g.fillRect(4, 80, 12, 12);
        g.beginPath(); g.moveTo(56, 50); g.lineTo(56, 66); g.stroke(); g.beginPath(); g.moveTo(72, 50); g.lineTo(72, 66); g.stroke();
        g.beginPath(); g.arc(64, 50, 8, Math.PI, 0); g.stroke(); g.beginPath(); g.arc(64, 66, 8, 0, Math.PI); g.stroke();
        g.lineWidth = 5; g.beginPath(); g.arc(64, 64, 16, 0.15 * Math.PI, 0.85 * Math.PI); g.moveTo(64, 80); g.lineTo(64, 90); g.stroke();
        g.lineWidth = 7; for (const y of [50, 64, 78]) { g.beginPath(); g.moveTo(124, y); g.lineTo(152, y); g.stroke(); }
      } else {
        // right: the audio pad, plus over minus and a three-bar level between
        g.beginPath(); g.moveTo(64, 8); g.lineTo(64, 32); g.moveTo(52, 20); g.lineTo(76, 20); g.stroke();
        g.beginPath(); g.moveTo(52, 110); g.lineTo(76, 110); g.stroke();
        for (let k = 0; k < 3; k++) g.fillRect(47 + k * 13, 80 - (k + 1) * 11, 8, (k + 1) * 11);
      }
      g.restore();
    }
    const t = canvasTex(c, true);
    return new THREE.MeshPhysicalMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.32, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.04, name: 'pad' });
  });
}

// ------------------------------------------------------------------------------------------------ the dials
export type DialKind = 'hyper' | 'std';
export interface WheelDials {
  left: THREE.MeshStandardMaterial; right: THREE.MeshStandardMaterial;
  // what each shows now and how many times each has been drawn (the suite reads these)
  shown: { left: string; right: string; draws: number };
  // draw what changed; values the same as last time draw nothing
  set(profile: string, gear: string, tcs: boolean, tank: number, tune: string): void;
}
const PROFILE_TEXT: Record<string, string> = { arcade: 'ARCADE', sport: 'SPORT', sim: 'SIM', custom: 'CUSTOM' };
// the two displays for one kind of car and accent colour (cached: the garage's cockpit shares the game's)
export function wheelDials(kind: DialKind, accent: number, q: Quality): WheelDials {
  return once('swDials' + kind + accent + q, () => {
    const high = q === 'high', n = high ? 256 : 128, R = n / 2, acc = '#' + accent.toString(16).padStart(6, '0');
    const mk = () => {
      const [c, g] = canvas(n, n), t = canvasTex(c, true);
      const m = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 1.3, roughness: 0.14, name: 'dial-display' });
      return { g, t, m };
    };
    const L = mk(), Rt = mk();
    // the face: a black glass disc with a ring in the car's accent (the phone build: the ring alone)
    const face = (g: CanvasRenderingContext2D) => {
      g.clearRect(0, 0, n, n);
      g.fillStyle = '#000000'; g.beginPath(); g.arc(R, R, R, 0, Math.PI * 2); g.fill();
      if (high) {
        const gr = g.createRadialGradient(R * 0.8, R * 0.6, 0, R, R, R); gr.addColorStop(0, 'rgba(60,80,110,0.28)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = gr; g.fillRect(0, 0, n, n);
      }
      g.strokeStyle = acc; g.lineWidth = n * (high ? 0.045 : 0.05); g.beginPath(); g.arc(R, R, R * 0.9, 0, Math.PI * 2); g.stroke();
      g.textAlign = 'center'; g.textBaseline = 'middle';
    };
    // a line of text centred at height y, shrunk to fit maxW (fractions of the face)
    const text = (g: CanvasRenderingContext2D, s: string, y: number, px: number, col: string, weight = 700, maxW = 0.74) => {
      g.fillStyle = col; g.font = `${weight} ${Math.round(px)}px ${FONT}`;
      const w = g.measureText(s).width, max = n * maxW; if (w > max) g.font = `${weight} ${Math.round((px * max) / w)}px ${FONT}`;
      g.fillText(s, R, y);
    };
    const drawLeft = (profile: string) => {
      const g = L.g; face(g);
      const word = PROFILE_TEXT[profile] ?? 'CUSTOM';
      if (high) {
        text(g, 'MODE', n * 0.29, n * 0.11, '#a9b3c0', 600);
        text(g, word, n * 0.52, n * 0.24, '#ffffff', 800, 0.78);
        // three positions, Arcade / Sport / Sim, the active one lit
        ['arcade', 'sport', 'sim'].forEach((p, k) => { g.fillStyle = p === profile ? acc : '#2a313b'; g.beginPath(); g.arc(R + (k - 1) * n * 0.12, n * 0.72, n * 0.035, 0, Math.PI * 2); g.fill(); });
      } else text(g, word, R + n * 0.02, n * 0.34, '#ffffff', 800, 0.8);
      L.t.needsUpdate = true;
      return word;
    };
    const drawRight = (gear: string, tcs: boolean, pct: number, tune: string) => {
      const g = Rt.g; face(g);
      if (kind === 'hyper') {
        // the Thrust tank: a 270-degree arc filled to the tank, the percentage, and the tune under it
        const a0 = Math.PI * 0.75, a1 = a0 + Math.PI * 1.5 * (pct / 100);
        g.lineCap = 'round'; g.lineWidth = n * (high ? 0.07 : 0.09);
        g.strokeStyle = '#132238'; g.beginPath(); g.arc(R, R, R * 0.68, a0, a0 + Math.PI * 1.5); g.stroke();
        if (pct > 0) { g.strokeStyle = pct < 25 ? '#ffb347' : acc; g.beginPath(); g.arc(R, R, R * 0.68, a0, a1); g.stroke(); }
        // (the label sits inside the arc's top, clear of it: the arc's inner edge is 0.3 n from the centre)
        text(g, String(pct), high ? n * 0.54 : R + n * 0.02, n * (high ? 0.25 : 0.38), '#ffffff', 800);
        if (high) { text(g, 'THRUST', n * 0.335, n * 0.072, '#a9bdd4', 600, 0.34); text(g, tune, n * 0.82, n * 0.095, acc, 800, 0.42); }
        return `${pct}|${tune}`;
      }
      // the others: the gear big, the traction control's state under it
      if (high) text(g, 'GEAR', n * 0.27, n * 0.1, '#a9b3c0', 600);
      text(g, gear, high ? n * 0.5 : R + n * 0.02, n * (high ? 0.38 : 0.56), '#ffffff', 800);
      if (high) text(g, tcs ? 'TCS ON' : 'TCS OFF', n * 0.75, n * 0.1, tcs ? acc : '#ff7a5c', 800);
      return `${gear}|${tcs ? 'TCS ON' : 'TCS OFF'}`;
    };
    const last = { profile: '', gear: '', tcs: true, pct: -1, tune: '' };
    const d: WheelDials = {
      left: L.m, right: Rt.m, shown: { left: '', right: '', draws: 0 },
      set(profile, gear, tcs, tank, tune) {
        if (profile !== last.profile) { last.profile = profile; d.shown.left = drawLeft(profile); d.shown.draws++; }
        // the tank in 2 % steps; the hypercar's dial ignores the gear, the others ignore the tank
        const pct = kind === 'hyper' ? Math.round(Math.max(0, Math.min(1, tank)) * 50) * 2 : 0;
        const tn = tune.indexOf('UNLEASH') >= 0 ? 'UNLEASHED' : 'RACE';
        const changed = kind === 'hyper' ? pct !== last.pct || tn !== last.tune : gear !== last.gear || tcs !== last.tcs || d.shown.right === '';
        if (changed) { last.gear = gear; last.tcs = tcs; last.pct = pct; last.tune = tn; Rt.t.needsUpdate = true; d.shown.right = drawRight(gear, tcs, pct, tn); d.shown.draws++; }
      },
    };
    d.set('sport', 'N', true, 1, 'UNLEASHED');
    return d;
  });
}

// ------------------------------------------------------------------------------------------------ the parts
// a rounded box from a to b in the wheel's plane (a leg): width w, depth d, centred at z
function leg(a: [number, number], b: [number, number], w: number, d: number, z: number) {
  const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
  const g = new RoundedBoxGeometry(w, len, d, 2, Math.min(w, d) * 0.45);
  g.rotateZ(Math.atan2(dy, dx) - Math.PI / 2); g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, z);
  return g;
}
// one rotary widget: a gloss boss, the knurled ring (side), its brushed top face, the display in the middle (the ring
// 32 mm across, the display 25 mm)
function rotary(wk: Kit, x: number, y: number, key: string, segs: number) {
  const rO = 0.016, rI = 0.0125, top = 0.0062;
  const boss = new THREE.CylinderGeometry(0.0192, 0.0198, 0.006, segs); boss.rotateX(Math.PI / 2); boss.translate(x, y, -0.004); wk.add('gloss', boss, null, 0.05);
  const side = latheGeo([[rO, -0.001], [rO, top - 0.0008], [rO - 0.0008, top]], segs, 'z', { uRepeat: 24, vScale: 0.004 });
  side.translate(x, y, 0); wk.add('swKnurl', side);
  const cap = latheGeo([[rO - 0.0008, top], [rI + 0.0006, top], [rI, top - 0.0006], [rI, top - 0.0022]], segs, 'z', { uRepeat: 1, vScale: 0.02 });
  cap.translate(x, y, 0); wk.add('alu', cap);
  const disp = new THREE.CircleGeometry(rI, segs); disp.translate(x, y, top - 0.0022); wk.add(key, disp);
}
// the widget pods' centres (the rotary's; the toggle sits inboard of it) and the hub's outline (x right, y up)
export const POD: [number, number] = [0.108, -0.054];
const HUB: [number, number][] = [[-0.044, -0.047], [0.044, -0.047], [0.077, -0.004], [0.066, 0.043], [-0.066, 0.043], [-0.077, -0.004]];
// the slim sculpted hub: the gloss-black surround, the Nappa centre pad a hair proud, a brushed edge between them
export function addSportHub(wk: Kit, o: { high: boolean }) {
  const cs = o.high ? 8 : 4, sc = (k: number) => HUB.map(([x, y]) => [x * k, y * k + 0.002 * (1 - k)] as [number, number]);
  const sur = extrude(roundPoly(HUB, 0.016), 0.03, 0.005, cs); sur.translate(0, 0, -0.034); wk.add('gloss', sur, null, 0.05);
  const pad = extrude(roundPoly(sc(0.84), 0.012), 0.005, 0.0018, cs); pad.translate(0, 0, -0.0062); wk.add('wheelNappa', pad);
  const edge = roundPoly(sc(0.89), 0.0138); edge.holes.push(roundPoly(sc(0.85), 0.012));
  const e = new THREE.ShapeGeometry(edge, cs); e.translate(0, 0, -0.0036); wk.add('alu', e, null, 0.02);
}
// The premium centre (owner, 2026-10-27: "make the center part of the steering wheel more stylish"; 2026-11-11: "make
// the center of the steering wheel more aesthetic looking"), our own design. Over the gloss surround of addSportHub:
//   'hubBezel'   a machined bezel: a brushed-metal frame following the hub's six-sided outline, chamfered on both edges
//   'hubCover'   the sculpted cover inside it: a pillowed pad (its edge rolls 2.4 mm down to the bezel) in the car's
//                trim (cockpit.ts: the GT soft-touch Nappa, the Corsa and the Hypercar Alcantara)
//   'hubStitch'  a single row of stitching round the cover, 5 mm in from its edge, in the trim's thread
//   'hubCarbon'  a gloss-carbon chevron inlay across the cover's lower part, its V pointing at the badge
//   'hubAccent'  a thin line along the chevron's top edges and a ring round the badge, in the car's accent (GT
//                cognac, Corsa yellow, Hypercar ice blue)
//   the medallion: a raised machined cup ('hubBezel') round a recessed badge disc ('badgeHub': the R, or the OC mark)
//                with a fine chrome bead and a dark machined ring ('hubGap') between it and the accent ring
// The Brio and the Vela E get addSimpleCentre: the medallion and the accent ring on their own Nappa hubs, the Brio a
// brushed bar either side of it, the Vela a brushed ring round it. Phone builds: fewer curve and bevel segments.
const ribbon = (pts: THREE.Vector2[], z: number, w: number) => {
  // a closed strip of stitching along pts (counter-clockwise), the thread's dashes along u (32 mm a repeat, as the rim's)
  const n = pts.length, pos: number[] = [], uv: number[] = [], idx: number[] = [];
  let len = 0;
  for (let i = 0; i <= n; i++) {
    const p = pts[i % n], a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n];
    const tx = b.x - a.x, ty = b.y - a.y, tl = Math.hypot(tx, ty) || 1, nx = ty / tl, ny = -tx / tl;
    if (i) len += p.distanceTo(pts[i - 1]);
    pos.push(p.x - nx * w / 2, p.y - ny * w / 2, z, p.x + nx * w / 2, p.y + ny * w / 2, z);
    uv.push(len / 0.032, 0, len / 0.032, 1);
    if (i) { const k = (i - 1) * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  g.computeVertexNormals();
  return g;
};
const shell = (shape: THREE.Shape, depth: number, bt: number, bs: number, bseg: number, cs: number) =>
  new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: bt, bevelSize: bs, bevelSegments: bseg, curveSegments: cs });
// a thin straight bar from a to b in the wheel's plane (w wide, d deep, its face at z)
function bar(a: [number, number], b: [number, number], w: number, d: number, z: number) {
  const dx = b[0] - a[0], dy = b[1] - a[1], g = new THREE.BoxGeometry(Math.hypot(dx, dy), w, d);
  g.rotateZ(Math.atan2(dy, dx)); g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, z - d / 2);
  return g;
}
// the medallion at (0, y), its cup's top at z: a raised machined cup, the accent ring, a dark machined ring inside it
// (so the accent stands apart from a bright badge), a chrome bead and the badge disc, set 0.4 mm under the cup's lip
// (not 1.2: deeper, the lip shaded the OC mark grey)
function medallion(wk: Kit, y: number, z: number, segs: number, r = 1) {
  const cup = latheGeo([[0.0298 * r, z - 0.0024], [0.0296 * r, z - 0.0004], [0.0285 * r, z], [0.0268 * r, z], [0.0262 * r, z - 0.0009]], segs, 'z', { uRepeat: 1, vScale: 0.02 });
  cup.translate(0, y, 0); wk.add('hubBezel', cup);
  const ring = new THREE.RingGeometry(0.0245 * r, 0.0263 * r, segs, 1); ring.translate(0, y, z - 0.0008); wk.add('hubAccent', ring, null, 0.02);
  const gap = new THREE.RingGeometry(0.0234 * r, 0.0245 * r, segs, 1); gap.translate(0, y, z - 0.0008); wk.add('hubGap', gap, null, 0.02);
  const bead = new THREE.TorusGeometry(0.0229 * r, 0.0007, segs > 30 ? 6 : 4, segs); bead.translate(0, y, z - 0.0007); wk.add('chrome', bead, null, 0.02);
  const badge = new THREE.CircleGeometry(0.0222 * r, segs); badge.translate(0, y, z - 0.0004); wk.add('badgeHub', badge);
}
// The OC Hypercar's hub emblem (owner, 2026-11-23, control/hypercar/owner-ref-2026-11-23/wheel.png: "use that as the new
// logo for the center of the wheel"; the owner's own mark): a chrome three-pointed blade, a tall centre spike over a
// longer lower point, and two side blades sweeping out and up from its waist, like a stylised arrowhead. Half its outline
// (right side, x >= 0, top to bottom), in metres on the hub (63 mm tall, 52 mm across)
const BLADE: [number, number][] = [[0, 0.033], [0.0028, 0.012], [0.0044, 0.0005], [0.011, 0.0052], [0.0195, 0.0128], [0.0262, 0.0205], [0.0218, 0.0082], [0.0135, -0.0045], [0.0062, -0.0135], [0.0022, -0.0205], [0, -0.03]];
export function bladeShape(k = 1, dy = 0) {
  const pts = [...BLADE, ...BLADE.slice(1, -1).reverse().map(([x, y]) => [-x, y] as [number, number])];
  return new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x * k, y * k + dy)));
}
// the emblem's chrome: a polished blade whose picture shades each facet, bright along its ridges and dark in its flanks
// (a map, so the suite's "the badge has a picture" holds), metal, with a touch of its own light so it reads at night
export function bladeMat(q: Quality) {
  return once('m.blade' + q, () => {
    const n = q === 'high' ? 256 : 128, [c, g] = canvas(n, n);
    const gr = g.createLinearGradient(0, 0, n, 0);
    // (since the faceted blades, 2026-11-24: the facets' own light draws the crease, so the picture is a calm bright
    // sheen, darker toward the side blades' tips)
    gr.addColorStop(0, '#8a9099'); gr.addColorStop(0.35, '#e4e9ef'); gr.addColorStop(0.5, '#ffffff'); gr.addColorStop(0.65, '#e4e9ef'); gr.addColorStop(1, '#8a9099');
    g.fillStyle = gr; g.fillRect(0, 0, n, n);
    const t = canvasTex(c, true);
    return new THREE.MeshPhysicalMaterial({ color: 0xffffff, map: t, metalness: 0.9, roughness: 0.14, clearcoat: 1, clearcoatRoughness: 0.03, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.12, name: 'blade' });
  });
}
// (2026-11-24, the owner from his iPhone: "fix the center wheel design to look sharper": the bevelled extrusion read as a
// soft, broad bird. Now three slim faceted blades as wheel.png's: a tall centre spike, longer below, and two side blades
// sweeping out and up from its lower half, each a ridge raised along its middle with flat facets either side, so the
// light splits it bright and dark along a crisp crease)
// a blade along the ridge pts (x, y), w its half-width at each point, h its ridge's height over z0 at each point; flat
// facets between the ridge and each edge (non-indexed, so each facet keeps its own normal)
function facetBlade(pts: [number, number][], w: number[], h: number[], z0: number) {
  const pos: number[] = [];
  const P = pts.map(([x, y], i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], tx = b[0] - a[0], ty = b[1] - a[1], l = Math.hypot(tx, ty) || 1;
    const nx = -ty / l, ny = tx / l;
    return { r: [x, y, z0 + h[i]], L: [x + nx * w[i], y + ny * w[i], z0], R: [x - nx * w[i], y - ny * w[i], z0] };
  });
  const tri = (a: number[], b: number[], c: number[]) => pos.push(...a, ...b, ...c);
  for (let i = 0; i < P.length - 1; i++) {
    const p = P[i], q = P[i + 1];
    tri(p.L, q.r, q.L); tri(p.L, p.r, q.r);   // left facet (counter-clockwise seen from +z)
    tri(p.R, q.r, p.r); tri(p.R, q.R, q.r);   // right facet
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  const uv: number[] = []; for (let i = 0; i < pos.length; i += 3) uv.push(0.5 + pos[i] / 0.056, 0.5 + pos[i + 1] / 0.066);
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}
export function facetEmblem(dy: number, z0: number) {
  const gs: THREE.BufferGeometry[] = [];
  // the centre spike: 64 mm tall, widest (4.4 mm each side) a little below its waist
  const ys = [0.034, 0.024, 0.014, 0.006, 0.0, -0.008, -0.018, -0.026, -0.031];
  const cw = [0, 0.0011, 0.0021, 0.0032, 0.0044, 0.0036, 0.0022, 0.001, 0];
  gs.push(facetBlade(ys.map((y) => [0, y + dy]), cw, cw.map((w) => w * 0.55), z0));
  // the side blades: from the spike's flank below the waist, curving out and up to a point at 26 mm across
  for (const sd of [-1, 1]) {
    const n = 7, pts: [number, number][] = [], w: number[] = [];
    for (let k = 0; k <= n; k++) {
      const t = k / n, u = 1 - t;
      // a quadratic curve: root (3.5 mm, -7 mm), control (15 mm, 0), tip (27 mm, 21 mm)
      pts.push([sd * (u * u * 0.0035 + 2 * u * t * 0.015 + t * t * 0.027), u * u * -0.007 + 2 * u * t * 0.0 + t * t * 0.021 + dy]);
      w.push(0.0038 * Math.sin(Math.PI * Math.min(1, 0.35 + t * 0.65)) * (1 - 0.25 * t));
    }
    if (sd < 0) pts.reverse(), w.reverse();
    gs.push(facetBlade(pts, w, w.map((x) => x * 0.5), z0 + 0.0002));
  }
  return gs;
}
export function addSportCentre(wk: Kit, o: { high: boolean; emblem?: 'blade' | 'small' }) {
  const cs = o.high ? 8 : 4, segs = o.high ? 48 : 24, sc = (k: number) => HUB.map(([x, y]) => [x * k, y * k + 0.002 * (1 - k)] as [number, number]);
  if (o.emblem === 'small') {
    // the Rossini Scarlatta's (the owner's wheel reference, 2026-11-30: a plain dark leather shield with a small gold
    // emblem): the bezel with one flat chamfer an edge, the pillowed cover and its stitching as the hypercar's, and the
    // car's badge small in a low cup at the centre; no chevron, no accent ring
    const bz = roundPoly(sc(0.93), 0.0145); bz.holes.push(roundPoly(sc(0.86), 0.0125));
    const bg = shell(bz, 0.0022, 0.0009, 0.0006, 1, cs); bg.translate(0, 0, -0.0038); wk.add('hubBezel', bg);
    const gr = roundPoly(sc(0.865), 0.0126); gr.holes.push(roundPoly(sc(0.835), 0.0116));
    const gg = new THREE.ShapeGeometry(gr, cs); gg.translate(0, 0, -0.0012); wk.add('hubGap', gg, null, 0.02);
    const cv = shell(roundPoly(sc(0.83), 0.0115), 0.0012, 0.0028, 0.0024, o.high ? 3 : 1, cs); cv.translate(0, 0, -0.0034); wk.add('hubCover', cv);
    wk.add('hubStitch', ribbon(roundPoly(sc(0.785), 0.0105).getPoints(cs), 0.00075, 0.0013));
    const y = 0.004, z = 0.0022, r = 0.62;
    const cup = latheGeo([[0.0298 * r, z - 0.0018], [0.0296 * r, z - 0.0004], [0.0285 * r, z], [0.0268 * r, z], [0.0262 * r, z - 0.0007]], segs, 'z', { uRepeat: 1, vScale: 0.02 });
    cup.translate(0, y, 0); wk.add('hubBezel', cup);
    const badge = new THREE.CircleGeometry(0.0262 * r, segs); badge.translate(0, y, z - 0.0005); wk.add('badgeHub', badge);
    return;
  }
  if (o.emblem === 'blade') {
    // the hypercar's: the bezel, the pillowed leather cover and its stitching as the others', then the chrome blade on
    // the cover (a bevelled extrusion, its map spread over the blade's width), a dark recess outline round it, and an
    // ice-blue light along the hub's lower edge (the reference's glow under the hub); no medallion and no chevron
    // (the bezel's edges one flat chamfer each, so the light draws a crisp bright line round the hex; a dark gap ring
    // inside it parts it from the cover)
    const bz = roundPoly(sc(0.93), 0.0145); bz.holes.push(roundPoly(sc(0.86), 0.0125));
    const bg = shell(bz, 0.0022, 0.0009, 0.0006, 1, cs); bg.translate(0, 0, -0.0038); wk.add('hubBezel', bg);
    const gr = roundPoly(sc(0.865), 0.0126); gr.holes.push(roundPoly(sc(0.835), 0.0116));
    const gg = new THREE.ShapeGeometry(gr, cs); gg.translate(0, 0, -0.0012); wk.add('hubGap', gg, null, 0.02);
    const cv = shell(roundPoly(sc(0.83), 0.0115), 0.0012, 0.0028, 0.0024, o.high ? 3 : 1, cs); cv.translate(0, 0, -0.0034); wk.add('hubCover', cv);
    wk.add('hubStitch', ribbon(roundPoly(sc(0.785), 0.0105).getPoints(cs), 0.00075, 0.0013));
    const dy = 0.004;
    for (const g of facetEmblem(dy, 0.0014)) wk.add('badgeHub', g);
    // the light under the hub: a strip along the outline's lower edges, between the lower spoke and the side spokes
    const lo = sc(0.97), path: THREE.Vector2[] = [];
    for (const [a, b] of [[5, 0], [0, 1], [1, 2]] as [number, number][]) for (let k = a === 5 ? 0 : 1; k <= 6; k++) { const t = k / 6; path.push(new THREE.Vector2(lo[a][0] + (lo[b][0] - lo[a][0]) * t, lo[a][1] + (lo[b][1] - lo[a][1]) * t)); }
    const strip = ribbon(path, 0.0014, 0.0034); const ix = strip.index!.array as ArrayLike<number>;
    strip.setIndex(Array.from(ix).slice(0, ix.length - 6)); wk.add('hubAccent', strip, null, 0.02);
    return;
  }
  // the bezel: a brushed frame from 86 % to 93 % of the outline, 3.2 mm tall with chamfered edges, its face at -1.3 mm
  const bz = roundPoly(sc(0.93), 0.0145); bz.holes.push(roundPoly(sc(0.86), 0.0125));
  const bg = shell(bz, 0.0018, 0.0007, 0.0004, o.high ? 2 : 1, cs); bg.translate(0, 0, -0.0038); wk.add('hubBezel', bg);
  // the cover: pillowed, its flat face at +0.6 mm, the edge rolling down under the bezel
  const cv = shell(roundPoly(sc(0.83), 0.0115), 0.0012, 0.0028, 0.0024, o.high ? 3 : 1, cs); cv.translate(0, 0, -0.0034); wk.add('hubCover', cv);
  // the stitching round it
  wk.add('hubStitch', ribbon(roundPoly(sc(0.785), 0.0105).getPoints(cs), 0.00075, 0.0013));
  // the carbon chevron and its accent line
  const chev: [number, number][] = [[-0.033, -0.03475], [0.033, -0.03475], [0.0474, -0.016], [0, -0.0262], [-0.0474, -0.016]];
  const ch = shell(roundPoly(chev, 0.003), 0.0004, 0.0002, 0.0002, 1, cs); ch.translate(0, 0, 0.0008); wk.add('hubCarbon', ch);
  for (const sd of [-1, 1]) wk.add('hubAccent', bar([sd * 0.0462, -0.0153], [sd * 0.0012, -0.0252], 0.0011, 0.0005, 0.0017), null, 0.02);
  // the medallion, at the hub's centre (y 4 mm), its cup 2.2 mm proud of the cover
  medallion(wk, 0.004, 0.0028, segs);
}
export function addSimpleCentre(wk: Kit, o: { high: boolean; kind: 'brio' | 'vela' }) {
  const segs = o.high ? 48 : 24;
  // the hub's face is at z -2 mm and its centre 4 mm below the wheel's (cockpit.ts): the medallion there, its cup
  // standing 1.6 mm proud
  const y = -0.004;
  medallion(wk, y, -0.0004, segs);
  if (o.kind === 'brio') {
    // a brushed bar either side of the medallion, across the airbag cover
    for (const sd of [-1, 1]) { const b = new RoundedBoxGeometry(0.03, 0.0034, 0.0016, 1, 0.0007); b.translate(sd * 0.0495, y, -0.0016); wk.add('hubInsert', b, null, 0.02); }
  } else {
    // a brushed ring round it, 12 mm out
    const r = latheGeo([[0.0415, -0.0024], [0.0415, -0.0012], [0.0405, -0.0008], [0.0385, -0.0008], [0.0378, -0.0016]], segs, 'z', { uRepeat: 1, vScale: 0.02 });
    r.translate(0, y, 0); wk.add('hubInsert', r);
  }
}
// sculpted upper spokes (52 mm tall at the hub, 34 mm at the rim) with brushed edges, a widget pod under each with
// its rotary and toggle, the twin lower legs from the pods down into the flat bottom's corners, and the chin
// lower: 'carbon' (the OC Hypercar, after the owner's interior reference): one wide carbon lower spoke from the hub's
// foot into the flat bottom, a brushed V on its face, in place of the twin gloss legs and the chin
export function addSportSpokes(wk: Kit, o: { high: boolean; lower?: 'carbon' }) {
  const segs = o.high ? 40 : 20, cs = o.high ? 6 : 3;
  for (const sd of [-1, 1]) {
    const S = (pts: [number, number][]) => pts.map(([x, y]) => [sd * x, y] as [number, number]);
    // the upper spoke: from inside the hub's flank to inside the rim
    const sp = extrude(roundPoly(S([[0.058, -0.032], [0.168, -0.022], [0.168, 0.012], [0.058, 0.02]]), 0.006), 0.014, 0.003, cs);
    sp.translate(0, 0, -0.018); wk.add('gloss', sp, null, 0.05);
    // its brushed edges, along the top and the bottom, a hair proud of its face
    wk.add('alu', leg([sd * 0.08, 0.0172], [sd * 0.158, 0.0098], 0.0026, 0.002, -0.0034), null, 0.02);
    wk.add('alu', leg([sd * 0.08, -0.0293], [sd * 0.152, -0.0206], 0.0026, 0.002, -0.0034), null, 0.02);
    // the widget pod: a gloss plate joined to the spoke's underside, the rotary outboard and the toggle inboard
    const [px, py] = POD;
    const plate = extrude(roundPoly(S([[0.07, -0.078], [0.134, -0.074], [0.134, -0.03], [0.07, -0.034]]), 0.012), 0.012, 0.003, cs);
    plate.translate(0, 0, -0.016); wk.add('gloss', plate, null, 0.05);
    rotary(wk, sd * px, py, sd < 0 ? 'swDialL' : 'swDialR', segs);
    const tb = new RoundedBoxGeometry(0.011, 0.02, 0.004, 1, 0.0018); tb.translate(sd * 0.0795, py, -0.003); wk.add('anod', tb, null, 0.02);
    const tl = new RoundedBoxGeometry(0.0052, 0.011, 0.005, 1, 0.002); tl.rotateX(-0.45); tl.translate(sd * 0.0795, py + 0.004, 0.0015); wk.add('alu', tl, null, 0.02);
    // the lower leg, from under the pod down into the flat bottom's corner, with a brushed line down its face
    if (o.lower === 'carbon') continue;
    wk.add('gloss', leg([sd * 0.088, -0.07], [sd * 0.074, -0.126], 0.018, 0.012, -0.011), null, 0.05);
    wk.add('alu', leg([sd * 0.087, -0.082], [sd * 0.076, -0.12], 0.0028, 0.003, -0.0046), null, 0.02);
  }
  if (o.lower === 'carbon') {
    const lo = extrude(roundPoly([[-0.04, -0.044], [0.04, -0.044], [0.072, -0.129], [-0.072, -0.129]], 0.008), 0.013, 0.003, cs);
    lo.translate(0, 0, -0.017); wk.add('hubCarbon', lo);   // (gloss carbon, the hub's: the rim's top and bottom are the rim carbon since wheel.png)
    for (const sd of [-1, 1]) wk.add('alu', leg([sd * 0.05, -0.118], [sd * 0.006, -0.06], 0.0028, 0.002, -0.0034), null, 0.02);
    return;
  }
  // the chin: where the legs meet the flat bottom, a gloss bridge with a brushed bar across its face
  const chin = new RoundedBoxGeometry(0.17, 0.016, 0.012, 2, 0.005); chin.translate(0, -0.123, -0.011); wk.add('gloss', chin, null, 0.05);
  const bar = new RoundedBoxGeometry(0.05, 0.0034, 0.005, 1, 0.0014); bar.translate(0, -0.123, -0.0045); wk.add('alu', bar, null, 0.02);
}
// The Rossini Scarlatta's spokes (the owner's wheel reference, 2026-11-30: sculpted bronze spokes in a Y with open
// windows), our own shapes:
//   'spokeW'     (cockpit.ts: polished bronze on this car) a broad upper spoke each side, from the hub's flank out to
//                the rim, taller at the rim (it frames the touch pad cockpit.ts lays on it); a slim arc from its outer
//                end down the inside of the rim, tapering to the flat bottom's corner; twin blades from the hub's foot
//                down to the flat bottom's middle
//   'hubCarbon'  a carbon strip between the twin blades, and a carbon insert between each arc and the rim's lower corner
//   'hubAccent'  a lit line down the carbon strip (red on this car, as the line at 12 o'clock)
// at: the rim's path (cockpit.ts's, the squared-off hyperRimAt), so the arcs follow the rim this car has
export function addScarlattaSpokes(wk: Kit, o: { high: boolean; at: (a: number, out?: THREE.Vector3) => THREE.Vector3 }) {
  const cs = o.high ? 6 : 3, n = o.high ? 22 : 12;
  for (const sd of [-1, 1]) {
    const S = (pts: [number, number][]) => pts.map(([x, y]) => [sd * x, y] as [number, number]);
    const sp = extrude(roundPoly(S([[0.058, -0.03], [0.158, -0.047], [0.164, 0.021], [0.058, 0.023]]), 0.007), 0.014, 0.003, cs);
    sp.translate(0, 0, -0.018); wk.add('spokeW', sp);
    // the arc down the inside of the rim: a band w wide whose middle runs k of the way out to the rim's path, from a0
    // (under the upper spoke) to a1 (the flat bottom's corner), as a shape extruded toward the driver
    const band = (k0: number, k1: number, w0: number, w1: number, a0: number, a1: number) => {
      const out: THREE.Vector2[] = [], inn: THREE.Vector2[] = [];
      for (let i = 0; i <= n; i++) {
        const t = i / n, a = a0 + (a1 - a0) * t, p = o.at(a), r = Math.hypot(p.x, p.y) || 1, k = k0 + (k1 - k0) * t, w = (w0 + (w1 - w0) * t) / 2;
        const cx = (p.x / r) * (r - k), cy = (p.y / r) * (r - k);
        out.push(new THREE.Vector2(sd * (cx + (p.x / r) * w), cy + (p.y / r) * w)); inn.push(new THREE.Vector2(sd * (cx - (p.x / r) * w), cy - (p.y / r) * w));
      }
      const pts = [...out, ...inn.reverse()];
      return new THREE.Shape(sd > 0 ? pts : pts.reverse());
    };
    const inner = rimA(0) + 0.0005;   // the rim's own half-width: a band this far in lies along its inner edge
    const arc = extrude(band(inner + 0.018, inner + 0.014, 0.009, 0.005, -0.24, -0.86), 0.011, 0.0025, cs); arc.translate(0, 0, -0.017); wk.add('spokeW', arc);
    // (the carbon insert lies between that arc and the rim, from the window's middle down to its corner)
    const ins = extrude(band(inner + 0.006, inner + 0.005, 0.015, 0.012, -0.42, -0.86), 0.006, 0.0015, cs); ins.translate(0, 0, -0.017); wk.add('hubCarbon', ins);
    // a twin blade from the hub's foot to the flat bottom's middle
    wk.add('spokeW', leg([sd * 0.04, -0.043], [sd * 0.0135, -0.123], 0.0125, 0.012, -0.0115), null, 0.05);
  }
  const strip = extrude(roundPoly([[-0.03, -0.045], [0.03, -0.045], [0.0095, -0.124], [-0.0095, -0.124]], 0.004), 0.008, 0.002, cs);
  strip.translate(0, 0, -0.0175); wk.add('hubCarbon', strip);
  wk.add('hubAccent', bar([0, -0.082], [0, -0.119], 0.0026, 0.001, -0.0088), null, 0.02);
}
// The default sport wheel's spokes (owner, 2026-11-16: "the other cars have default sports steering wheel"; the Rossini GT
// and the Corsa): three solid spokes in brushed graphite metal ('spokeW', cockpit.ts), no widget pods, dials, chin or legs. The two side
// spokes run from inside the hub's flank to inside the rim (48 mm tall at the hub, 34 mm at the rim, the luxury
// wheel's height, so the dash and the paddles behind stay hidden as before) with a brushed edge along the bottom of
// each and a thumb pad on each (addThumbPads, cockpit.ts); the lower spoke, from the hub's foot to the round rim's bottom,
// is pierced by a rounded slot with a short bar in the car's accent ('hubAccent') over it
export function addDefaultSpokes(wk: Kit, o: { high: boolean }) {
  const cs = o.high ? 6 : 3;
  for (const sd of [-1, 1]) {
    const S = (pts: [number, number][]) => pts.map(([x, y]) => [sd * x, y] as [number, number]);
    const sp = extrude(roundPoly(S([[0.06, -0.03], [0.168, -0.021], [0.168, 0.013], [0.06, 0.018]]), 0.006), 0.014, 0.003, cs);
    sp.translate(0, 0, -0.018); wk.add('spokeW', sp);
    wk.add('alu', leg([sd * 0.096, -0.0268], [sd * 0.156, -0.0218], 0.0024, 0.002, -0.0034), null, 0.02);
  }
  // the lower spoke, 52 mm wide at the hub and 80 at the rim, its slot 20 by 30 mm; it runs down into the round rim's
  // bottom (centreline at -RIM_R, so it ends 6 mm inside the rim's 18.5 mm section)
  const lo = roundPoly([[-0.026, -0.058], [0.026, -0.058], [0.04, -0.172], [-0.04, -0.172]], 0.006);
  lo.holes.push(roundRect(0.02, 0.03, 0.0085, 0, -0.096));
  const lg = extrude(lo, 0.012, 0.0025, cs); lg.translate(0, 0, -0.016); wk.add('spokeW', lg);
  const bar = new RoundedBoxGeometry(0.03, 0.0032, 0.003, 1, 0.0012); bar.translate(0, -0.0745, -0.0035); wk.add('hubAccent', bar, null, 0.02);
}
// a thumb pad on each upper spoke: a gloss base, the pad's face (the atlas's left or right half) and a brushed bezel
// (k: the Scarlatta's pads are larger, as its reference's; 1 builds the others' exactly as before)
export function addThumbPads(wk: Kit, x: number, y: number, z: number, k = 1) {
  if (k !== 1) {
    for (const sd of [-1, 1]) {
      const base = new RoundedBoxGeometry(0.052 * k, 0.036 * k, 0.006, 2, 0.0038); base.translate(sd * x, y, z - 0.003); wk.add('gloss', base, null, 0.05);
      const face = new THREE.ShapeGeometry(roundRect(0.045 * k, 0.029 * k, 0.0075 * k), 4);
      const p = face.attributes.position, uv = face.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (0.5 + p.getX(i) / (0.045 * k)) / 2 + (sd > 0 ? 0.5 : 0), 0.5 + p.getY(i) / (0.029 * k));
      face.translate(sd * x, y, z + 0.0002); wk.add('swPad', face);
      const bz = roundRect(0.0492 * k, 0.0332 * k, 0.0094 * k); bz.holes.push(roundRect(0.0456 * k, 0.0296 * k, 0.0076 * k));
      const b = new THREE.ShapeGeometry(bz, 4); b.translate(sd * x, y, z + 0.0005); wk.add('alu', b, null, 0.02);
    }
    return;
  }
  for (const sd of [-1, 1]) {
    const base = new RoundedBoxGeometry(0.052, 0.036, 0.006, 2, 0.0038); base.translate(sd * x, y, z - 0.003); wk.add('gloss', base, null, 0.05);
    const face = new THREE.ShapeGeometry(roundRect(0.045, 0.029, 0.0075), 4);
    const p = face.attributes.position, uv = face.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, (0.5 + p.getX(i) / 0.045) / 2 + (sd > 0 ? 0.5 : 0), 0.5 + p.getY(i) / 0.029);
    }
    face.translate(sd * x, y, z + 0.0002); wk.add('swPad', face);
    const bz = roundRect(0.0492, 0.0332, 0.0094); bz.holes.push(roundRect(0.0456, 0.0296, 0.0076));
    const b = new THREE.ShapeGeometry(bz, 4); b.translate(sd * x, y, z + 0.0005); wk.add('alu', b, null, 0.02);
  }
}
// the brushed-aluminium pull face at the outer end of a shift paddle (in the paddle's own frame, right-hand side:
// cockpit.ts mirrors x for the left one), on its face toward the driver
export function paddleTip(sd: number) {
  const g = extrude(roundPoly([[0.096, -0.032], [0.129, -0.024], [0.136, 0.008], [0.122, 0.036], [0.096, 0.042]].map(([x, y]) => [sd * x, y] as [number, number]), 0.006), 0.0016, 0, 6);
  g.translate(0, 0, 0.0058);
  return g;
}
